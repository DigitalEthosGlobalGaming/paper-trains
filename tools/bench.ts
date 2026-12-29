/**
 * Measures the server alone, as fast as it will go, and says which parts of it use the processor and the memory.
 *
 *   npm run bench                          the usual set of worlds, small to far past the design target
 *   npm run bench -- --quick               two small ones, to check that it works
 *   npm run bench -- --only 200x2500       one world. Add "smart" (200x1000smart) for trains that choose where to go
 *   npm run bench -- --only detour         trains whose line is blocked now and then, with another way round
 *   npm run bench -- --json FILE           keep the numbers
 *
 * A world is built, run for a while and saved, then each kind of measurement loads it in a process of its own, one after
 * another. Clean timings and profiled ones are separate runs, because watching slows things down.
 *
 * With more than about 5 trains to a town this map jams solid. Trains that wait cost almost nothing, so look at how many
 * are moving before comparing two worlds.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { cpus, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { PerformanceObserver } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { deflateRawSync } from 'node:zlib';
import { PROTOCOL } from '../src/net/protocol.ts';
import { Room, type Conn } from '../src/server/room.ts';
import type { ThreadedPlanner } from '../src/server/planner.ts';
import { pool } from '../src/server/threads.ts';
import type { GoodId } from '../src/sim/data.ts';
import { EVERYTHING } from '../src/sim/progress.ts';
import { going, nx, ny, nz, step } from '../src/sim/grid.ts';
import { findWay } from '../src/sim/rules.ts';
import { platformEnd, type Ask } from '../src/sim/track.ts';
import { firstLine, must, passing, TWO } from '../test/helpers.ts';
import { News, Sim, type SaveData } from '../src/sim/sim.ts';
import { stress } from './stress.ts';

const { values: v } = parseArgs({ options: {
  quick: { type: 'boolean' }, only: { type: 'string' }, json: { type: 'string' }, players: { type: 'string', default: '4' },
  warm: { type: 'string', default: '300' }, seconds: { type: 'string', default: '120' }, child: { type: 'string' },
} });
const HZ = 30;
interface Case { towns: number; trains: number; smart: boolean }
type Row = [name: string, share: number];

// ---- Which part of the server a function belongs to. The nearest one up the stack decides.
const PARTS: [string, RegExp][] = [
  ['Finding routes', /^track\.ts:(search|run|seg|offer)$/],
  // `busy` listed every busy block in the world until 0.3, and has only told other threads what changed since.
  ['Asking for routes', /^sim\.ts:(busy|question|puzzle)$/],
  ['Checking which places are taken', /^sim\.ts:(taken|called|nearest)$/],
  ['Live state of a watched train', /^(sim\.ts:(peek|ask|timed|aboard|pure|hasSeconds)|room\.ts:watchers)$/],
  ['Signals and blocks', /^sim\.ts:(extend|release|wakeBlock|poke|unwait|first|hold|jam|rehold|letGo)$/],
  ['Planning motion', /^(motion\.ts:.+|sim\.ts:(replan|plan|head|topSpeed|fuelAt|decideAt|endPoint|onMove))$/],
  ['Paths (joining and turning)', /^sim\.ts:(setPath|turnBack|arrive|store)$/],
  ['Towns and industry', /^sim\.ts:(updateTown|setFlows|flowAt|power|hasPower)$/],
  ['Loading and pay', /^sim\.ts:(handleCargo|addLot|fare|check|earn|fill|center)$/],
  ['Routines', /^(routine\.ts:.+|sim\.ts:(run|look|value|choose|distances|depart|known|think|starts|otherWay|otherWayIn|stay|onWake|recompile|rest|stopsOf|placeNamed|truth|townOf|canHandle|fail))$/],
  ['Track changes', /^(track\.ts:(settle|addEdge|removeEdge|crossing|setSignal|addStop)|sim\.ts:(settle|command))$/],
  ['Event queue and clock', /^sim\.ts:(advance|handle)$/],
  ['Writing messages (JSON)', /^bench\.ts:send$/],
  ['Working out what changed', /^room\.ts:(delta|train|sheet|split|flush|step|everything|put)$|^protocol\.ts:/],
];
/** The same for memory that's kept, where what it's for matters more than who asked. */
const KEPT: [string, RegExp][] = [
  ['Remembered stretches of track (route cache)', /^track\.ts:seg$/],
  ['Trains: their paths', /^sim\.ts:(setPath|turnBack)$/],
  ['Signal blocks', /^track\.ts:settle$/],
  ['Track squares', /^(track\.ts:(addEdge|setSignal|addStop)|rules\.ts:.+|sim\.ts:(putEdge|putSignal|op|remember|layPlatform|command))$/],
  ['Trains: routines and the rest', /^(routine\.ts:.+|motion\.ts:.+|sim\.ts:(newTrain|think|question|known|run|extend|rehold|replan|plan|handleCargo|addLot|tell|busy))$|^track\.ts:(search|run)$/],
  ['Towns, sheets and ground', /^(terrain\.ts:.+|world\.ts:.+|sim\.ts:(addTown|draw|unfold|updateTown|setFlows|index))$/],
];
interface Frame { functionName: string; url: string }
const nameOf = (f: Frame) => `${f.url.split('/').at(-1)}:${f.functionName.split('.').at(-1)}`;
function partOf(stack: Frame[], table: typeof PARTS): string {
  if (stack[0].functionName === '(garbage collector)') return 'Garbage collection';
  if (/^\((idle|program|root)\)$/.test(stack[0].functionName)) return '';
  // The profiler's own work isn't the server's.
  if (stack[0].url.startsWith('node:inspector') || nameOf(stack.find(f => f.url.startsWith('file')) ?? stack[0]) === 'bench.ts:ask') return '';
  let queue = false;
  for (const f of stack) {
    const n = nameOf(f);
    if (/^grid\.ts:(push|pop|peekKey)$/.test(n)) { queue = true; continue; }
    const p = table.find(x => x[1].test(n))?.[0];
    if (p) return queue && p !== 'Finding routes' ? 'Event queue and clock' : p;
  }
  return 'Other';
}
/** Adds up a profile by part, and by function. */
function share(add: (put: (stack: Frame[], n: number) => void) => void, table = PARTS) {
  const parts = new Map<string, number>(), fns = new Map<string, number>();
  let all = 0;
  add((stack, n) => {
    const p = n && partOf(stack, table);
    if (!p) return;
    all += n;
    parts.set(p, (parts.get(p) ?? 0) + n);
    const own = stack[0].url ? nameOf(stack[0]) : `${stack[0].functionName} < ${stack.find(f => f.url.startsWith('file')) ? nameOf(stack.find(f => f.url.startsWith('file'))!) : '?'}`;
    fns.set(own, (fns.get(own) ?? 0) + n);
  });
  const top = (m: Map<string, number>, k: number): Row[] => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, n]) => [a, n / all]);
  return { all, parts: top(parts, 20), fns: top(fns, 14) };
}
const inspector = new Session();
const ask = (m: string, p: object = {}) => { let out: any; inspector.post(m, p, (e: Error | null, r?: object) => { if (e) throw e; out = r; }); return out; };

function cpuParts(work: () => void) {
  ask('Profiler.enable'); ask('Profiler.setSamplingInterval', { interval: 200 }); ask('Profiler.start');
  work();
  const { profile } = ask('Profiler.stop');
  const nodes = new Map<number, any>(profile.nodes.map((n: any) => [n.id, n])), up = new Map<number, number>();
  for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const stackOf = (id: number) => { const stack: Frame[] = []; for (let k: number | undefined = id; k !== undefined; k = up.get(k)) stack.push(nodes.get(k).callFrame); return stack; };
  // Samples say which line they fell on. One line in the route finder belongs to the list of busy blocks, and is as dear as the list.
  const files = new Map<string, string[]>(), lines = new Map<string, number>();
  const lineAt = (url: string, n: number) => { if (!url.startsWith('file:')) return ''; let f = files.get(url); if (!f) files.set(url, (f = readFileSync(fileURLToPath(url), 'utf8').split('\n'))); return f[n - 1]?.trim() ?? ''; };
  const out = share(put => {
    for (const n of profile.nodes) {
      const stack = stackOf(n.id);
      let rest: number = n.hitCount;
      if (partOf(stack, PARTS)) for (const { line, ticks } of n.positionTicks ?? []) {
        const text = lineAt(n.callFrame.url, line), k = `${nameOf(n.callFrame)}:${line}  ${text.slice(0, 100)}`;
        if (text) lines.set(k, (lines.get(k) ?? 0) + ticks);
        if (/new Set\(q\.busy\)/.test(text)) { put([{ functionName: 'busy', url: 'sim.ts' }], ticks); rest -= ticks; }
      }
      put(stack, rest);
    }
  });
  return { ...out, lines: [...lines].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]): Row => [k, n / out.all]) };
}
/** What was allocated. With `kept`, only what's still in use at the end. */
function heapParts(work: () => void, kept = false) {
  ask('HeapProfiler.enable');
  ask('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: !kept, includeObjectsCollectedByMinorGC: !kept });
  work();
  const { profile } = ask('HeapProfiler.stopSampling');
  return share(put => { const walk = (n: any, over: Frame[]) => { const stack = [n.callFrame, ...over]; put(stack, n.selfSize); for (const c of n.children) walk(c, stack); }; walk(profile.head, []); }, kept ? KEPT : PARTS);
}

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc') as () => void;
const MB = 1024 * 1024, heap = () => { gc(); return process.memoryUsage().heapUsed / MB; };
const breathe = () => new Promise(r => setImmediate(r));
const q = (l: number[], p: number) => l[Math.floor((l.length - 1) * p)];
/** How long something takes: the middle of a few goes. */
const time = (f: () => unknown, times = 5) => { const l: number[] = []; for (let i = 0; i < times; i++) { const t = performance.now(); f(); l.push(performance.now() - t); } return q(l.sort((a, b) => a - b), 0.5); };

function build(c: Case): Sim {
  const s = stress(c.towns, c.trains);
  if (!c.smart) return s;
  // Choosing by what's waiting and wanted asks how far away every town that deals in it is.
  const by = new Map<string, number[]>(), who = [...s.players.keys()][0];
  for (const t of s.trains.values()) { const g = /load '(\w+)'/.exec(t.routine)![1] as GoodId; by.set(g, [...(by.get(g) ?? []), t.id]); }
  for (const [g, trains] of by) s.command(who, { k: 'routine', trains, text: `loop:\n    go(most_waiting('${g}'))\n    load '${g}' until full or 8s\n    go(most_wanted('${g}'))\n    unload until empty or 8s` });
  return s;
}
function seat(sim: Sim, players: number, planner?: ThreadedPlanner) {
  const room = new Room({ hz: HZ, world: 'Bench', cheats: true, planner });
  room.sim = sim;
  const got = { bytes: 0, first: 0, sample: [] as string[], keep: false };
  for (let i = 0; i < players; i++) {
    const conn: Conn = { send: function send(_m, text) { const t = text(); got.bytes += t.length; if (!i && got.keep) got.sample.push(t); }, close() {} };
    room.receive(conn, { k: 'hello', protocol: PROTOCOL, token: `bench-player-${i}`.padEnd(24, 'x'), name: `Bench ${i}` });
    if (!i) got.first = got.bytes;
  }
  got.bytes = 0;
  return { room, got };
}
const states = (s: Sim) => { const o: Record<string, number> = {}; for (const t of s.trains.values()) o[t.state] = (o[t.state] ?? 0) + 1; return o; };
/** Runs steps flat out. The queue of finished rubbish-collection notes is let through now and then. */
async function flat(step: () => void, seconds: number) {
  const steps: number[] = [];
  let pauses = 0, worst = 0;
  const see = new PerformanceObserver(l => { for (const e of l.getEntries()) { pauses += e.duration; worst = Math.max(worst, e.duration); } });
  see.observe({ entryTypes: ['gc'] });
  let total = 0;
  for (let i = 0; i < seconds * HZ; i++) {
    const t = performance.now();
    step();
    const took = performance.now() - t;
    steps.push(took);
    total += took;
    if (i % 300 === 299) await breathe();
  }
  await breathe(); await breathe();
  see.disconnect();
  steps.sort((a, b) => a - b);
  return { speed: (seconds * 1000) / total, mean: total / steps.length, p50: q(steps, 0.5), p99: q(steps, 0.99), worst: q(steps, 1), gc: pauses / total, gcWorst: worst };
}

const quietly = (sim: Sim) => { sim.advance(sim.now + 1 / HZ); sim.news = new News(); };
/** Builds a world and runs it until trains have spread out. */
function prepare(c: Case, file: string) {
  let t0 = performance.now();
  const sim = build(c), built = performance.now() - t0;
  t0 = performance.now();
  for (let i = 0; i < Number(v.warm) * HZ; i++) quietly(sim);
  writeFileSync(file, JSON.stringify(sim.save()));
  return { built, warmed: performance.now() - t0 };
}
/** Runs on a little after loading, unless other threads are to answer: they'd have no chance to while this goes flat out. */
const load = (file: string, planner?: ThreadedPlanner) => { const s = Sim.load(JSON.parse(readFileSync(file, 'utf8')) as SaveData, planner); s.cheats = true; if (!planner) for (let i = 0; i < 20 * HZ; i++) quietly(s); return s; };

async function measure(c: Case, file: string) {
  const seconds = Number(v.seconds), players = Number(v.players);
  const empty = heap();
  const sim = load(file);
  const atStart = states(sim);
  // The game on its own, then as a server with people watching.
  const alone = await flat(() => quietly(sim), seconds);
  const used = heap() - empty, rss = process.memoryUsage().rss / MB;
  const { room, got } = seat(sim, players);
  let ms = 0;
  room.advance(ms);
  const step = () => room.advance((ms += 1000 / HZ));
  const served = await flat(step, seconds);
  const each = got.bytes / players / seconds / 1024;
  got.keep = true;
  for (let i = 0; i < 10 * HZ; i++) step();
  got.keep = false;
  const packed = got.sample.reduce((a, t) => a + deflateRawSync(t).length, 0) / got.sample.reduce((a, t) => a + t.length, 0);
  const zip = time(() => got.sample.forEach(t => deflateRawSync(t)), 3) / (10 * HZ);
  const watched = watching(room, sim, step);
  const wasTrains = states(sim);
  inspector.connect();
  const many = (n: number) => () => { for (let i = 0; i < n * HZ; i++) step(); };
  // The engine folds this into whatever calls it, which would hide what it costs. A call through a proxy is left alone.
  const open = Sim.prototype as unknown as { busy: (t: unknown) => number[] };
  if (open.busy) open.busy = new Proxy(open.busy, {});
  const also = Sim.prototype as unknown as { taken?: (t: unknown) => unknown };
  if (also.taken) also.taken = new Proxy(also.taken, {});
  // Long enough for a steady picture, however little there is to do.
  const cpu = cpuParts(() => { const t = performance.now(); do many(10)(); while (performance.now() - t < 3000); });
  const made = heapParts(many(Math.min(30, seconds)));
  inspector.disconnect();
  // Things that happen now and then, all in one go, while everyone waits.
  const save = room.save(), text = JSON.stringify(save);
  const who = [...sim.players.keys()][0];
  sim.players.get(who)!.money = 1e12;
  // One short branch off a line in the middle of the map, laid and taken up again.
  const mid = [...sim.towns.values()][0];
  const from = [...sim.track.adj.keys()].filter(n => sim.track.degree(n) === 2 && !nz(n) && !sim.track.insidePlatform(n)).sort((a, b) => Math.hypot(nx(a) - mid.x, ny(a) - mid.y) - Math.hypot(nx(b) - mid.x, ny(b) - mid.y));
  const edits: number[] = [];
  for (const n of from) {
    if (edits.length >= 9) break;
    const way = findWay(sim.track ? { track: sim.track, ground: sim.ground } : sim, n, [nx(n) + 3, ny(n) + 3], 0);
    if (!way?.length || way.length > 24) continue;
    const before = sim.track.edges.size, t = performance.now(), r = sim.command(who, { k: 'build', edges: way }), took = performance.now() - t;
    if (typeof r === 'string' || sim.track.edges.size === before) continue;
    edits.push(took);
    sim.command(who, { k: 'undo' });
  }
  return {
    ...c, squares: sim.track.edges.size, blocks: sim.track.blocks.size, sheets: sim.sheetsOpened + 1, made: sim.trains.size,
    states: atStart, statesEnd: wasTrains, clashes: sim.clashes().length, alone, served, players,
    kb: each, watched, packed, zip, cpu, garbage: { ...made, all: made.all / MB / Math.min(30, seconds) }, used, rss,
    once: { save: time(() => JSON.stringify(room.save()), 3), saveMB: text.length / MB, load: time(() => Sim.load(JSON.parse(text).sim), 1), join: time(() => seat(sim, 1), 3), joinMB: got.first / MB, edit: edits.length ? q(edits.sort((a, b) => a - b), 0.5) : null, editWorst: edits.at(-1) ?? null },
  };
}
interface Inside { live: Map<number, { turns: number }>; otherWay?: (t: unknown, l: { turns: number }) => void }
/** Counts the questions about routes, how long in game time each answer took, and the trains that changed their minds. */
function watch(sim: Sim) {
  const w = { asked: 0, looks: 0, turned: 0, waits: [] as number[] };
  const p = sim.planner, ask = p.ask.bind(p);
  p.ask = (s, train, q) => {
    const from = s.now, get = ask(s, train, q);
    let got = false;
    if ((q as { now?: unknown }).now) w.looks++; else w.asked++;
    return () => { const a = get(); if (a && !got) { got = true; w.waits.push(s.now - from); } return a!; };
  };
  const inside = sim as unknown as Inside, was = inside.otherWay;
  if (was) inside.otherWay = function (this: Sim, t, l) { const n = l.turns; was.call(this, t, l); if (l.turns > n) w.turned++; };
  return w;
}
const FARE = 300;
/** Has every player open one train's routine for a minute of game, and says what that adds. Before 0.6 there was nothing to open. */
function watching(room: Room, sim: Sim, step: () => void) {
  const seats = [...(room as unknown as { seats: Map<Conn, { conn: Conn; player: number }> }).seats.values()];
  const peek = (sim as unknown as { peek?: (id: number) => unknown }).peek?.bind(sim), owner = [...sim.players.keys()][0];
  const out = [...sim.trains.values()].filter(t => t.on && !t.stored), was = seats.map(s => ({ player: s.player, send: s.conn.send }));
  let bytes = 0;
  if (peek) seats.forEach((s, i) => {
    const send = s.conn.send;
    s.player = owner;
    s.conn.send = (m, text) => { if ((m.k as string) === 'watched') bytes += text().length; send(m, text); };
    room.receive(s.conn, { k: 'watch', train: out[(i * 97) % out.length].id } as never);
  });
  for (let i = 0; i < 60 * HZ; i++) step();
  if (!peek) return undefined;
  seats.forEach((s, i) => { room.receive(s.conn, { k: 'watch', train: 0 } as never); s.player = was[i].player; s.conn.send = was[i].send; });
  const t0 = performance.now();
  for (const t of out) peek(t.id);
  return { kb: bytes / seats.length / 60 / 1024, us: ((performance.now() - t0) * 1000) / out.length };
}
/** How trains get on, rather than how fast it runs. No threads, so it's the same every time. */
function fare(c: Case | undefined, file: string, shut: number) {
  const sim = c ? load(file) : undefined, d = sim ? undefined : detour(shut), s = sim ?? d!.sim;
  const seconds = d ? 3600 : FARE, w = watch(s), trains = [...s.trains.values()], made = () => trains.reduce((a, t) => a + t.made, 0), was = made();
  const mean: Record<string, number> = {};
  let longest = 0;
  for (let i = 1; i <= seconds; i++) {
    d?.each(i);
    for (let k = 0; k < 10; k++) s.advance(s.now + 0.1);
    s.news = new News();
    for (const t of trains) { mean[t.state] = (mean[t.state] ?? 0) + 1 / trains.length / seconds; if (t.state === 'signal' && !t.flag?.jam) longest = Math.max(longest, s.now - t.since); }
  }
  return { ...w, waits: undefined, seconds, mean, longest, jammed: trains.filter(t => t.flag?.jam).length, earned: made() - was, clashes: s.clashes().length, trains: trains.length };
}
/** The first two towns, joined both ways, with a second way round part of the line out. Now and then something blocks the main way for `shut` seconds, and then it's clear for a minute. */
function detour(shut: number) {
  const { s, p, a, b } = firstLine(false);
  // Back again by a line of its own, or trains would meet head on.
  const home = findWay(s, platformEnd(b), [nx(a.node), ny(a.node)], 0, false, 0, true);
  if (!home) throw new Error('No way back');
  must(s, p, { k: 'build', edges: home });
  const depot = (must(s, p, { k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 }) as { id: number }).id;
  p.has.push(...EVERYTHING);
  const { straight: l } = passing(s, p, platformEnd(a), b.id);
  // Signals along the rest, so that all four trains can be out at once.
  for (const [x, y] of [[a, b], [b, a]]) {
    const way = s.track.search({ starts: [{ node: platformEnd(x), dir: 0, cost: 0 }], via: [], targets: [y.id], length: 1, wire: false, path: true, train: 0, busy: [] } as Ask).way!;
    let n = way.from, since = 0;
    const signals: [number, 'block'][] = [];
    way.dirs.forEach((dir, i) => {
      if (s.track.hasSignal(n)) since = 0;
      else if (++since >= 9 && i < way.dirs.length - 9 && s.track.degree(n) === 2 && !s.track.insidePlatform(n) && !l.includes(n) && !s.track.stopAt.has(n)) { signals.push([going(n, dir), 'block']); since = 0; }
      n = step(n, dir);
    });
    must(s, p, { k: 'build', edges: [], signals });
  }
  for (let i = 0; i < 4; i++) { must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true }); for (let k = 0; k < 200; k++) s.advance(s.now + 0.1); }
  const block = s.track.adj.get(l[1])!.find(e => e && l.includes(e.a) && l.includes(e.b))!.block!, ghost = 1e9;
  return { sim: s, each(i: number) { if (i % (shut + 60) < shut && !block.holders.length) block.holders.push(ghost); if (i % (shut + 60) >= shut && block.holders.includes(ghost)) { block.holders = block.holders.filter(h => h !== ghost); (s as unknown as { wakeBlock(b: unknown): void }).wakeBlock(block); } } };
}
/** What the memory in use is for, by which code asked for it. The whole life of a world is watched. */
function memory(c: Case) {
  inspector.connect();
  let sim: Sim;
  const r = heapParts(() => { sim = build(c); for (let i = 0; i < Number(v.warm) * HZ; i++) quietly(sim); gc(); }, true);
  return { ...r, all: r.all / MB, trains: sim!.trains.size };
}
/** At real speed, just as the server runs it, with and without threads for routes. */
async function paced(file: string, threads: number) {
  const planner = threads ? pool(threads) : undefined;
  const sim = load(file, planner);
  const { room } = seat(sim, Number(v.players), planner);
  gc();
  // Time for the threads to have read the whole track.
  await new Promise(r => setTimeout(r, 2000));
  const w = watch(sim);
  let steps: number[] = [], cpu = process.cpuUsage(), t0 = 0, from = 0;
  const run = (ms: number) => {
    steps = []; w.waits.length = 0; cpu = process.cpuUsage(); from = sim.now; room.dropped = 0;
    if (planner) planner.early = planner.late = 0;
    t0 = performance.now();
    return new Promise<void>(done => { const beat = () => { const t = performance.now(), was = sim.now; room.advance(t); if (sim.now > was) steps.push(performance.now() - t); if (t - t0 > ms) done(); else setTimeout(beat, 400 / HZ); }; beat(); });
  };
  // Settles down first, then counts.
  await run(6000);
  await run(12000);
  const real = (performance.now() - t0) / 1000, use = process.cpuUsage(cpu);
  const main = steps.reduce((a, b) => a + b, 0) / 1000 / real;
  steps.sort((a, b) => a - b);
  w.waits.sort((a, b) => a - b);
  return { threads, main, asked: w.waits.length, wait: w.waits.reduce((a, b) => a + b, 0) / (w.waits.length || 1), longest: w.waits.at(-1) ?? 0, speed: (sim.now - from) / real, dropped: room.dropped, core: (use.user + use.system) / 1e6 / real, p50: q(steps, 0.5), p99: q(steps, 0.99), worst: q(steps, 1), early: planner?.early ?? 0, late: planner?.late ?? 0 };
}

if (v.child) {
  const { mode, c, threads, shut, file } = JSON.parse(v.child);
  const out = mode === 'prepare' ? prepare(c, file) : mode === 'fare' ? fare(c, file, shut) : mode === 'memory' ? memory(c) : mode === 'paced' ? await paced(file, threads) : await measure(c, file);
  process.stdout.write('\n@@' + JSON.stringify(out) + '\n', () => process.exit(0));
} else {
  const usual = v.quick ? ['24x150', '50x250'] : ['24x120', '100x500', '200x1000', '200x1000smart', '200x2500', '400x2000', '800x4000', '1600x8000'];
  const cases = (v.only ? v.only.split(',').filter(x => x !== 'detour') : usual).map(s => { const m = /^(\d+)x(\d+)(smart)?$/.exec(s); if (!m) throw new Error(`Not a world: ${s}`); return { towns: +m[1], trains: +m[2], smart: !!m[3] }; });
  const child = (o: object) => {
    const args = [fileURLToPath(import.meta.url), '--child', JSON.stringify(o), '--players', v.players!, '--warm', v.warm!, '--seconds', v.seconds!];
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1e9 });
    const line = r.stdout.split('\n').find(l => l.startsWith('@@'));
    if (!line) throw new Error(`${JSON.stringify(o)} failed: ${r.stderr.slice(-2000)}`);
    return JSON.parse(line.slice(2));
  };
  const pc = (x: number) => (x * 100).toFixed(1) + '%', f = (x: number | null, d = 2) => (x === null ? '-' : x.toFixed(d));
  const list = (rows: Row[]) => rows.map(([n, x]) => `    ${pc(x).padStart(6)}  ${n}`).join('\n');
  console.log(`${cpus()[0].model}, ${(totalmem() / 2 ** 30).toFixed(0)} GB, Node ${process.version}. A step at ${HZ} Hz has ${(1000 / HZ).toFixed(1)} ms.`);
  const fared = (g: any) => `Over ${g.seconds}s of game: ${pc(g.mean.moving ?? 0)} moving, ${pc(g.mean.signal ?? 0)} at signals, ${pc(g.mean.thinking ?? 0)} thinking, ${g.jammed} jammed. Earned ${Math.round(g.earned).toLocaleString('en')}. ${g.asked} routes asked for, ${g.looks} looks for another way, ${g.turned} changed. Longest at a signal ${f(g.longest, 0)}s`;
  const all: object[] = [];
  if (!v.only || v.only.split(',').includes('detour')) for (const shut of [60, 300]) { const g = child({ mode: 'fare', shut }); all.push({ detour: g, shut }); console.log(`\n== Four trains and another way round, with the main way blocked for ${shut}s, then clear for 60s\n  ${fared(g)}`); }
  const dir = mkdtempSync(join(tmpdir(), 'paper-trains-bench-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  for (const c of cases) {
    const file = join(dir, `${c.towns}x${c.trains}${c.smart}.json`), b = child({ mode: 'prepare', c, file });
    const r = { ...child({ mode: 'measure', c, file }), ...b }, p = [0, 3].map(threads => child({ mode: 'paced', file, threads }));
    // This has to watch the world being built, which takes minutes for the very large ones.
    const g = child({ mode: 'fare', c, file });
    const m = c.towns <= 400 ? child({ mode: 'memory', c }) : undefined;
    rmSync(file);
    all.push({ ...r, memory: m, paced: p, fare: g });
    console.log(`\n== ${c.towns} towns, ${r.made} trains${c.smart ? ' that choose where to go' : ''} (${r.squares} squares of track, ${r.blocks} blocks, ${r.sheets} sheets; built in ${f(r.built / 1000, 1)}s)`);
    console.log(`  Trains: ${JSON.stringify(r.states)}${r.clashes ? `  CLASHES: ${r.clashes}` : ''}`);
    for (const [n, x] of [['Game alone ', r.alone], [`+ ${r.players} players`, r.served]] as const) console.log(`  ${n}: ${f(x.speed, 0)}x real speed. Step: mean ${f(x.mean)} ms, middle ${f(x.p50)}, 99% ${f(x.p99)}, worst ${f(x.worst)}. Garbage collection ${pc(x.gc)}, longest ${f(x.gcWorst, 1)} ms`);
    for (const x of p) console.log(`  Real speed, ${x.threads} route threads: ${f(x.speed)}x, ${pc(x.core)} of a core (${pc(x.main)} on the main thread), step 99% ${f(x.p99)} ms, worst ${f(x.worst)}, dropped ${f(x.dropped, 1)}s, routes answered after ${f(x.wait)}s of game time on average, longest ${f(x.longest)}s, in time ${x.early}, late ${x.late}`);
    console.log(`  ${fared(g)}`);
    console.log(`  Each player: ${f(r.kb, 0)} KB/s, ${f(r.kb * r.packed, 0)} KB/s compressed`);
    if (r.watched) console.log(`  A routine open on every screen adds ${f(r.watched.kb, 2)} KB/s each, ${f(r.watched.us, 1)} microseconds a look`);
    console.log(`  In one go: save ${f(r.once.save, 0)} ms (${f(r.once.saveMB, 1)} MB), someone joining ${f(r.once.join, 0)} ms (${f(r.once.joinMB, 1)} MB), one track edit ${f(r.once.edit, 1)} ms, worst ${f(r.once.editWorst, 1)}, load ${f(r.once.load, 0)} ms`);
    console.log(`  Memory: ${f(r.used, 0)} MB in use by the world, ${f(r.rss, 0)} MB process. Garbage made: ${f(r.garbage.all, 1)} MB for each second of game`);
    console.log(`  Processor by part:\n${list(r.cpu.parts)}\n  Busiest lines:\n${list(r.cpu.lines)}`);
    console.log(`  Garbage by part:\n${list(r.garbage.parts.slice(0, 8))}${m ? `\n  Memory kept, by what it's for:\n${list(m.parts)}` : ''}`);
  }
  if (v.json) writeFileSync(v.json, JSON.stringify(all, null, 1));
}
