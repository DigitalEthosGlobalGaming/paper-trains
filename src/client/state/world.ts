/**
 * What this screen knows of the world. It mirrors the server's track, towns and trains, shows the player's own building
 * before the server has heard of it, and takes it back if the server says no.
 */
import { newPast, remember, type Past } from '../../sim/history.ts';
import { effort } from '../../sim/hills.ts';
import { COSTS, SHEET, type EngineId, type GoodId, type SignalKind, type StopKind, type WagonId, ENGINES } from '../../sim/data.ts';
import { back, cell, cellOf, cx, cy, going, nx, ny, step } from '../../sim/grid.ts';
import { endOf, still, type Motion } from '../../sim/motion.ts';
import { planShape, planSignal, planStop, planTrack, squaresOf, stopCost, type Plan } from '../../sim/rules.ts';
import { flowAt, holds, type Command, type GameEvent, type Path, type Player, type Town, type Train } from '../../sim/sim.ts';
import { Ground, landOf, type Land } from '../../sim/terrain.ts';
import { canRemove, isPlatform, Track, type Edge, type Signal, type Stop } from '../../sim/track.ts';
import { unpackEdge, unpackMotion, unpackPath, type Delta, type ToClient, type ToServer, type WireSheet, type WireTrain } from '../../net/protocol.ts';
import type { Link } from '../net/link.ts';
import { Playhead } from './playhead.ts';

interface Turn { t: number; path: Path; motion: Motion; fuel: number; fs: number; stored: boolean }
export interface Carriage { kind: WagonId; good?: GoodId; n: number; big?: boolean }
/** A train as this screen knows it. */
export interface Seen extends Turn {
  id: number; owner: number; name: string; engine: EngineId; cars: Carriage[]; routine: string;
  on: boolean; state: Train['state']; here: number; line: number; flag?: Train['flag']; behind?: number; full?: string; made: number; spent: number; recent: number;
  /** News that's true from a moment that hasn't been drawn yet. */
  next: Turn[];
  /** Counts up whenever what's drawn may have jumped, so the drawing can ease it. */
  jumps: number;
}
export interface Happenings {
  track: Set<number>;
  stop: Stop | { id: number };
  town: Town;
  /** A town has just built a house: its `i`th building. */
  grew: { town: Town; i: number };
  sheet: { sheet: WireSheet; fresh: boolean };
  /** The ground of an open sheet has been shaped, or put back. */
  land: { sx: number; sy: number };
  train: Seen;
  gone: Seen;
  players: undefined;
  event: GameEvent;
  /** The picture stopped for a while, and has skipped to the present. */
  resumed: undefined;
  power: undefined;
  /** Something the player did was refused, or done. */
  undone: { c: Command; why: string };
  chat: { who: number; text: string };
  cursor: { who: number; x: number; y: number };
  ping: { who: number; x: number; y: number };
  rate: number;
  saved: unknown;
  watched: undefined;
}
interface Pending {
  c: Command; cost: number; at: number;
  edges: Edge[]; signals: { s: Signal; was?: Signal }[]; stops: Stop[];
  /** Ground shaped early. */
  ground: [x: number, y: number, was: number, high: number][];
  /** Taken away early, and not yet confirmed. */
  gone: { edges: Map<number, Edge>; signals: Map<number, Signal>; stops: Map<number, Stop> };
  done(why?: string, id?: number): void;
}
const TEMP = 1e12;

export class World {
  you = 0;
  hz = 30;
  seed = 0;
  opened = 0;
  cheats = false;
  name = '';
  ready = false;
  track = new Track();
  ground = new Ground();
  sheets = new Map<string, WireSheet>();
  towns = new Map<number, Town>();
  trains = new Map<number, Seen>();
  players = new Map<number, Player>();
  past: Past = newPast();
  /** Names of places that have been taken away. */
  gone = new Set<string>();
  powered = new Set<number>();
  /** The moment being drawn. */
  now = 0;
  /** The newest moment the server has told of. */
  newest = 0;
  readonly clock = new Playhead();
  readonly link: Link;
  /** How the train whose routine is open is getting on. */
  watched?: Extract<ToClient, { k: 'watched' }>;
  private watching = 0;
  watch(train: number) { if (train !== this.watching) { this.watching = train; this.watched = undefined; this.say({ k: 'watch', train }); } }
  /** Milliseconds from an order to its answer. */
  trip = 0;
  private seq = 1;
  private pending = new Map<number, Pending>();
  private coming: GameEvent[] = [];
  private drawnAt = 0;
  private ears = new Map<string, ((x: any) => void)[]>();

  constructor(link: Link) { this.link = link; }
  on<K extends keyof Happenings>(k: K, f: (x: Happenings[K]) => void) { let l = this.ears.get(k); if (!l) this.ears.set(k, (l = [])); l.push(f); }
  private tell<K extends keyof Happenings>(k: K, x: Happenings[K]) { for (const f of this.ears.get(k) ?? []) f(x); }

  get me() { return this.players.get(this.you)!; }
  /** Money, less what's been spent on orders the server hasn't answered. */
  get money() { let m = this.me?.money ?? 0; for (const p of this.pending.values()) m -= p.cost; return m; }
  get board() { return { track: this.track, ground: this.ground }; }
  has(what: string) { return this.me?.has.includes(what) ?? false; }
  mine(t: { owner: number }) { return t.owner === this.you; }
  /** How much one of a player's wagons holds. */
  /** Whether a player has come across a good: carried it, or had somewhere open that makes it. */
  seenGood(g: GoodId) { return !!this.me.got[g] || [...this.towns.values()].some(t => !!t.wait[g] || !!t.shelf[g]); }
  holds(owner: number, kind: WagonId, big?: boolean) { return holds(this.players.get(owner)?.has ?? [], kind, big); }
  sheet(sx: number, sy: number) { return this.sheets.get(`${sx},${sy}`); }
  livery(owner: number) { return this.players.get(owner)?.livery ?? 0; }
  say(m: ToServer) { this.link.send(m); }

  /** Handles a message. Returns whether it was understood. */
  hear(m: ToClient) {
    switch (m.k) {
      case 'welcome':
        this.you = m.you; this.hz = m.hz; this.seed = m.seed; this.opened = m.opened; this.cheats = m.cheats; this.name = m.world;
        this.clock.arrive(m.state.t, performance.now() / 1000);
        this.now = m.state.t;
        this.take(m.state, true);
        this.ready = true;
        return;
      case 'tick': {
        if (!this.ready) return;
        this.clock.arrive(m.d.t, performance.now() / 1000);
        this.take(m.d, false);
        for (const [seq, why, id] of m.done ?? []) this.settle(seq, why || undefined, id);
        return;
      }
      case 'cursors': for (const [who, x, y] of m.l) if (who !== this.you) this.tell('cursor', { who, x, y }); return;
      case 'ping': return this.tell('ping', m);
      case 'chat': return this.tell('chat', m);
      case 'rate': this.hz = m.hz; this.clock.reset(); return this.tell('rate', m.hz);
      case 'saved': return this.tell('saved', m.data);
      case 'cheats': this.cheats = m.on; return;
      case 'watched': this.watched = m; return this.tell('watched', undefined);
    }
  }

  // ---- News

  private cells(s: Stop, on: boolean) {
    const t = this.track, l: number[] = [];
    if (isPlatform(s)) {
      const x = nx(s.node), y = ny(s.node), a = s.dir === 0;
      const town = s.kind === 'platform' ? this.towns.get(s.of!) : undefined;
      for (let i = 0; i <= s.length; i++) {
        l.push(cell(x + (a ? i : 0), y + (a ? 0 : i)));
        // The island between a town's platforms.
        if (town?.stops[0] === s.id) l.push(cell(x + (a ? i : 1), y + (a ? 1 : i)));
      }
    } else l.push(...squaresOf(s));
    for (const c of l) if (on) t.cells.set(c, s.id); else if (t.cells.get(c) === s.id) t.cells.delete(c);
  }
  private putStop(s: Stop) { if (this.track.stops.has(s.id)) { Object.assign(this.track.stops.get(s.id)!, s); } else { this.track.addStop(s); } this.cells(s, true); }
  private dropStop(id: number) { const s = this.track.stops.get(id); if (s) { this.cells(s, false); this.track.removeStop(id); this.tell('stop', { id }); } }

  private take(d: Delta, first: boolean) {
    const t = this.track;
    this.newest = d.t;
    for (const id of d.noStops ?? []) { this.dropStop(id); for (const p of this.pending.values()) p.gone.stops.delete(id); }
    for (const at of d.noSignals ?? []) { t.removeSignal(at); for (const p of this.pending.values()) p.gone.signals.delete(at); }
    for (const k of d.noEdges ?? []) { t.removeEdge(k); for (const p of this.pending.values()) p.gone.edges.delete(k); }
    for (const s of d.sheets ?? []) {
      const was = this.sheet(s.sx, s.sy), fresh = s.open && !was?.open;
      this.sheets.set(`${s.sx},${s.sy}`, s);
      if (fresh) { this.ground.add(s.sx, s.sy, this.landOf(s)); if (!first) this.opened++; }
      else if (s.open) this.relay(s.sx, s.sy);
      this.tell('sheet', { sheet: s, fresh: fresh && !first });
    }
    for (const x of d.towns ?? []) {
      const known = this.towns.get(x.id);
      this.towns.set(x.id, x);
      const had = known?.buildings.length ?? 0;
      for (const b of x.buildings.slice(had)) for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) t.cells.set(cell(b.x + i, b.y + j), -1 - x.id);
      this.tell('town', x);
      // New buildings, and old ones rebuilt as something else.
      if (known) for (let i = 0; i < x.buildings.length; i++) if (i >= had || known.buildings[i].id !== x.buildings[i].id) this.tell('grew', { town: x, i });
    }
    for (const w of d.edges ?? []) {
      const e = unpackEdge(w), was = t.edges.get(e.k);
      if (was && was.dz === e.dz) { Object.assign(was, { owner: e.owner, cost: e.cost }); if (was.wire !== e.wire) t.setWire(e.k, e.wire); if (e.fast && !was.fast) t.setFast(e.k); for (const p of this.pending.values()) p.edges = p.edges.filter(x => x.k !== e.k); }
      else { if (was) t.removeEdge(e.k); t.addEdge(e); }
    }
    for (const s of d.signals ?? []) { t.setSignal(s); for (const p of this.pending.values()) p.signals = p.signals.filter(x => x.s.at !== s.at); }
    for (const s of d.stops ?? []) {
      // The real thing takes the place of the one shown early.
      for (const p of this.pending.values()) for (const x of p.stops) if (x.node === s.node && x.kind === s.kind) { this.dropStop(x.id); p.stops = p.stops.filter(y => y !== x); }
      this.putStop(s);
      this.tell('stop', s);
    }
    this.join();
    for (const p of d.players ?? []) this.players.set(p.id, p);
    if (d.players) this.tell('players', undefined);
    if (d.past) this.past = d.past;
    for (const m of d.minutes ?? []) remember(this.past, m);
    if (d.gone) this.gone = new Set(d.gone);
    if (d.powered) { this.powered = new Set(d.powered); this.tell('power', undefined); }
    for (const w of d.trains ?? []) this.train(w, first);
    for (const id of d.noTrains ?? []) { const x = this.trains.get(id); if (x) { this.trains.delete(id); this.tell('gone', x); } }
    if (d.events) this.coming.push(...d.events);
  }
  /** A sheet's land as the server has it, with this player's own shaping that it hasn't answered on top. */
  private landOf(s: WireSheet): Land {
    const shaped = { ...s.shaped };
    let any = !!s.shaped;
    for (const p of this.pending.values()) for (const [x, y, , high] of p.ground) if (Math.floor(x / SHEET.size) === s.sx && Math.floor(y / SHEET.size) === s.sy) { shaped[(y - s.sy * SHEET.size) * SHEET.size + x - s.sx * SHEET.size] = high; any = true; }
    return landOf(this.seed, any ? { ...s, shaped } : s);
  }
  /** Lays a sheet's land again, and says so if that changed anything. */
  private relay(sx: number, sy: number) {
    const s = this.sheet(sx, sy), was = this.ground.land(sx, sy);
    if (!s || !was) return;
    const land = this.landOf(s), same = (a?: Uint8Array, b?: Uint8Array) => (a && b ? a.every((v, i) => v === b[i]) : a === b);
    if (same(was.high, land.high) && same(was.kind, land.kind) && same(was.shaped, land.shaped)) return;
    this.ground.add(sx, sy, land);
    this.tell('land', { sx, sy });
  }
  /** Lays again every sheet with one of these squares on it. */
  private relayAt(squares: Pending['ground']) {
    for (const k of new Set(squares.map(([x, y]) => `${Math.floor(x / SHEET.size)},${Math.floor(y / SHEET.size)}`))) { const [sx, sy] = k.split(',').map(Number); this.relay(sx, sy); }
  }
  private join() { const r = this.track.settle(); if (r) this.tell('track', r.nodes); }

  private train(w: WireTrain, first: boolean) {
    let t = this.trains.get(w.id);
    if (!t) {
      if (!w.i || !w.p || !w.m) return;
      t = { id: w.id, owner: 0, name: '', engine: 'steam1', cars: [], routine: '', on: false, state: 'stored', here: 0, line: 0, made: 0, spent: 0, recent: 0, next: [], jumps: 0, t: 0, path: { n: [], d: [], c: [] }, motion: still(0, 0), fuel: 1, fs: 0, stored: true };
      this.trains.set(w.id, t);
      first = true;
    }
    if (w.i) { t.owner = w.i.owner; t.name = w.i.name; t.engine = w.i.engine; t.routine = w.i.routine; t.cars = w.i.cars.map((s, i) => { const big = s.endsWith('+'), kind = (big ? s.slice(0, -1) : s) as WagonId, was = t!.cars[i]; return was?.kind === kind && !!was.big === big ? was : { kind, n: was?.kind === kind ? was.n : 0, good: was?.kind === kind ? was.good : undefined, ...(big ? { big } : {}) }; }); }
    if (w.g) w.g.forEach(([g, n], i) => { const c = t!.cars[i]; if (c) { c.good = g || undefined; c.n = n; } });
    if (w.m) {
      const last = t.next.at(-1) ?? t;
      const turn: Turn = { t: w.m[0], path: w.p ? unpackPath(w.p) : last.path, motion: unpackMotion(w.m), fuel: w.m[7], fs: w.m[8], stored: !!w.m[9] };
      if (first) Object.assign(t, turn); else t.next.push(turn);
    }
    if (w.s) { t.on = w.s.on; t.state = w.s.state; t.here = w.s.here; t.line = w.s.line; t.flag = w.s.flag; t.behind = w.s.behind; t.full = w.s.full; t.made = w.s.made; t.spent = w.s.spent; t.recent = w.s.recent; }
    this.tell('train', t);
  }

  /** Moves the drawn moment on, and lets out whatever has come due. */
  advance() {
    if (!this.ready) return;
    const at = performance.now() / 1000, away = this.drawnAt > 0 && at - this.drawnAt > 1;
    this.drawnAt = at;
    this.now = this.clock.advance(at);
    if (away) {
      // What happened meanwhile isn't acted out. Only the news worth reading is kept.
      this.coming = this.coming.filter(e => e.t > this.now || e.k === 'milestone' || e.k === 'researched' || e.k === 'jam' || e.k === 'filled' || e.k === 'opened' || e.k === 'upgraded');
      this.tell('resumed', undefined);
    }
    if (this.coming.length) {
      const due = this.coming.filter(e => e.t <= this.now + 0.02);
      if (due.length) { this.coming = this.coming.filter(e => e.t > this.now + 0.02); for (const e of due) this.tell('event', e); }
    }
  }
  /** Brings one train's news up to the moment being drawn. */
  catchUp(t: Seen) {
    while (t.next.length && t.next[0].t <= this.now + 1e-4) { const n = t.next.shift()!; Object.assign(t, n); t.jumps++; }
  }
  fuelOf(t: Seen, s: number) { const e = ENGINES[t.engine]; return e.fuel === 'wire' ? 1 : Math.max(0, t.fuel - effort(t.path, t.fs, s) / e.range); }
  flow(town: Town, what: 'shelf' | 'wait', g: GoodId) { const f = town[what][g]; return f ? { n: flowAt(f, this.now), cap: f.cap } : { n: 0, cap: 0 }; }
  moving(t: Seen) { return !t.stored && this.now < endOf(t.motion); }

  // ---- Orders

  /** Sends an order. What it will do to the track shows at once. Answers with why it was refused, or nothing. */
  order(c: Command): Promise<{ why?: string; id?: number }> {
    return new Promise(res => {
      const seq = this.seq++;
      const p: Pending = { c, cost: 0, at: performance.now(), edges: [], signals: [], stops: [], ground: [], gone: { edges: new Map(), signals: new Map(), stops: new Map() }, done: (why, id) => res({ why, id }) };
      const why = this.guess(c, p, seq);
      if (why) { res({ why }); this.tell('undone', { c, why }); return; }
      this.pending.set(seq, p);
      this.relayAt(p.ground);
      this.join();
      this.say({ k: 'do', seq, c });
      if (p.cost) this.tell('players', undefined);
    });
  }
  /** Plays an order out here first. */
  private guess(c: Command, p: Pending, seq: number): string | undefined {
    const t = this.track, poor = 'Not enough money';
    if (c.k === 'build') {
      const plan: Plan = planTrack(this.board, this.you, c.edges, c.signals, k => this.has(k));
      if (!plan.ok) return plan.why;
      if (plan.cost > this.money) return poor;
      p.cost = plan.cost;
      for (const e of plan.edges) if (t.edges.has(e.k)) { if (e.wire) t.setWire(e.k, true); if (e.fast) t.setFast(e.k); } else { t.addEdge(e); p.edges.push(e); }
      for (const s of plan.signals) { t.setSignal(s); p.signals.push({ s }); }
    } else if (c.k === 'signal') {
      const r = planSignal(this.board, this.you, c.at, c.kind);
      if (typeof r === 'string') return r;
      if (r.cost > this.money) return poor;
      p.cost = r.cost;
      const s = { at: c.at, kind: c.kind, owner: this.you };
      p.signals.push({ s, was: t.signals.get(c.at) });
      t.setSignal(s);
    } else if (c.k === 'stop') {
      const why = planStop(this.board, c.kind, c.node, c.dir, c.look);
      if (why) return why;
      p.cost = stopCost(c.kind, c.look);
      if (p.cost > this.money) return poor;
      const s: Stop = { id: TEMP + seq, kind: c.kind, name: '', owner: this.you, node: c.node, dir: c.dir, length: 0, cost: p.cost, fuel: c.fuel, look: c.look, held: 0 };
      this.putStop(s);
      p.stops.push(s);
      if (c.kind === 'depot') {
        const out = step(c.node, c.dir), [a, d] = c.dir < 4 ? [c.node, c.dir] : [out, back(c.dir)], k = going(a, d);
        if (!t.edges.has(k)) { const e: Edge = { k, a, b: step(a, d), d, dz: 0, owner: this.you, wire: true, cost: 0 }; t.addEdge(e); p.edges.push(e); }
      }
      this.tell('stop', s);
    } else if (c.k === 'terrain') {
      if (!this.has('terraform')) return; // The server says why.
      const plan = planShape(this.board, c);
      if (!plan.ok) return plan.why;
      if (plan.cost > this.money) return poor;
      p.cost = plan.cost;
      p.ground = plan.squares;
    } else if (c.k === 'remove') {
      const stops = c.stops.map(i => t.stops.get(i)).filter(s => s && canRemove(s, this.you)) as Stop[];
      if (stops.some(s => s.kind === 'depot' || [...this.trains.values()].some(x => x.here === s.id))) return; // The server knows best.
      for (const k of c.edges) {
        const e = t.edges.get(k);
        if (!e || e.owner !== this.you || [e.a, e.b].some(n => t.stopAt.has(n))) continue;
        p.gone.edges.set(k, e);
        for (const n of [e.a, e.b]) for (let d = 0; d < 8; d++) { const s = t.signals.get(going(n, d)); if (s) p.gone.signals.set(s.at, s); }
      }
      for (const at of c.signals) { const s = t.signals.get(at); if (s && s.owner === this.you) p.gone.signals.set(at, s); }
      for (const s of stops) p.gone.stops.set(s.id, s);
      for (const at of p.gone.signals.keys()) t.removeSignal(at);
      for (const s of stops) this.dropStop(s.id);
      for (const k of p.gone.edges.keys()) t.removeEdge(k);
    }
  }
  /** The server's answer to an order. Anything that was only a guess is put right. */
  private settle(seq: number, why?: string, id?: number) {
    const p = this.pending.get(seq);
    if (!p) return;
    this.pending.delete(seq);
    this.trip = this.trip ? this.trip * 0.7 + (performance.now() - p.at) * 0.3 : performance.now() - p.at;
    const t = this.track;
    for (const e of p.edges) if (t.edges.get(e.k) === e) t.removeEdge(e.k);
    for (const { s, was } of p.signals) if (t.signals.get(s.at) === s) { t.removeSignal(s.at); if (was) t.setSignal(was); }
    for (const s of p.stops) this.dropStop(s.id);
    for (const s of p.gone.stops.values()) if (!t.stops.has(s.id)) { this.putStop(s); this.tell('stop', s); }
    for (const e of p.gone.edges.values()) if (!t.edges.has(e.k)) t.addEdge({ ...e, block: undefined });
    for (const s of p.gone.signals.values()) if (!t.signals.has(s.at)) t.setSignal(s);
    this.relayAt(p.ground);
    this.join();
    if (p.cost) this.tell('players', undefined);
    if (why) this.tell('undone', { c: p.c, why });
    p.done(why, id);
  }
  get waiting() { return this.pending.size; }
}
export const signalCost = (k: SignalKind) => COSTS.signal[k];
export const S = SHEET.size;
export { cellOf, cx, cy };
export type { StopKind };
