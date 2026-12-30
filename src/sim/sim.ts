/**
 * The whole game, with no clock, network or graphics. Things happen at exact moments in simulated time, taken in order
 * from a queue, and `advance` works through the ones that are due. How often a host calls it only decides how soon a
 * player's orders are heard: it never changes how fast trains run or what they earn.
 */
import {
  BRAKE, BUILDINGS, RARE, CITY, RARE_SITES, wantedAnyway, COSTS, DECOR, ENGINES, FUEL_STOP, GOODS, LIVERIES, LOAD, MAX_WAGONS, PAY, SHEET, START_MONEY, SUBSTATION, THINK, TOWN, ORDERS, PRIZES, BUILDS_WITH, SITES, siteNeed,
  TRACK, WAGONS, YARD, goodsFor, type BuildingId, type DecorId, type EngineId, type GoodId, type SignalKind, type StopKind, type WagonId,
} from './data.ts';
import { COST, key, newPast, remember, type Bucket } from './history.ts';
import { cottageSpot, houses, isCity, nextBuilding, prettySpots, supplied } from './growth.ts';
import { boost, earning, EVERYTHING, LOCKS, MILESTONE, MILESTONES, OLD_UNLOCKS, open, owns, reached, station, researchSeconds, QUEUE_MOST, FAST, BIG, packOpen, STATION_UPGRADES, type StationUpgrade, type Station, type Researching, type Tally } from './progress.ts';
import { effort, grade, nextGrade, reach, slow, sloped } from './hills.ts';
import { back, cell, cellOf, dist, going, goingNode, hash, Heap, len, node, nx, ny, nz, step } from './grid.ts';
import { endOf, placeAt, speedAt, still, timeAt, type Motion } from './motion.ts';
import { held, planShape, type Area, lockText, planSignal, planStop, planTrack, squaresOf, stopCost } from './rules.ts';
import { compile, goodNamed, guess, hasTime, NEAR, type Expr, type Program } from './routine.ts';
import { Ground, landOf } from './terrain.ts';
import { canRemove, isPlatform, platformEnd, Track, TOWN_OWNED, type Answer, type Ask, type Block, type Edge, type Signal, type Start, type Stop } from './track.ts';
import { chooseIndustries, GATE, gateAt, gateName, gateRects, planTown, SIDES, townName, townRect, type Placed, type Sheet, type TownPlan } from './world.ts';

/** An amount that drains or fills steadily, so nobody has to keep counting it. */
export interface Flow { n: number; t: number; r: number; cap: number }
export const flowAt = (f: Flow, t: number) => Math.max(0, Math.min(Math.max(f.cap, f.n), f.n + f.r * (t - f.t)));

/** A town's special order: `n` of a good by `till`. `got` have come, and `by` says who brought them. */
export interface Order { good: GoodId; n: number; got: number; by: Record<number, number>; till: number; bonus: number }
export interface Town {
  id: number; name: string; x: number; y: number; along: 0 | 2; length: number;
  sx: number; sy: number;
  buildings: Placed[];
  /** Whether each building is working. */
  runs: boolean[];
  stops: number[];
  /** What it wants, and what's waiting at the platform. */
  shelf: Partial<Record<GoodId, Flow>>;
  wait: Partial<Record<GoodId, Flow>>;
  /** Goods trains have brought this minute, what's carried over, and the good minutes towards the next house. */
  got?: number; spare?: number; fed?: number;
  /** Its special orders, and when it will next think of one. */
  orders?: Order[]; next?: number;
  /** An industry on its own. It's closed until what it needs has been brought. */
  site?: BuildingId; closed?: boolean; need?: Partial<Record<GoodId, number>>;
  /** Planks and stone brought to build with. */
  built?: number;
  /** What has been built at its station, and what's being brought for now. */
  upgrades?: StationUpgrade[]; building?: { what: StationUpgrade; got: Partial<Record<GoodId, number>> };
  ver: number;
}
export interface Lot { from: number; n: number; t: number }
export interface Car { kind: WagonId; good?: GoodId; n: number; lots: Lot[]; /** A larger one, which holds more. */ big?: boolean }
export type TrainState = 'stored' | 'moving' | 'signal' | 'loading' | 'unloading' | 'waiting' | 'refuelling' | 'thinking' | 'stopped' | 'flagged';
export interface Path { n: number[]; d: number[]; c: number[] }
export interface Train {
  id: number; owner: number; name: string; engine: EngineId; cars: Car[];
  routine: string;
  /** Whether the player has it running its routine. */
  on: boolean;
  state: TrainState;
  /** The stop it's standing at, or 0. Depots count, and a train in one takes up no track. */
  here: number;
  stored: boolean;
  path: Path;
  motion: Motion;
  /** Fraction of a tank when the front was at `fs`. */
  fuel: number; fs: number;
  flag?: { line: number; msg: string; jam?: boolean };
  line: number;
  made: number; spent: number;
  recent: number[];
  // Below here is the server's business.
  goal: number;
  /** How far along the path its signals let it go, as a place on the path. */
  ai: number;
  hold: boolean;
  /** Which train has the track it's waiting for. */
  behind?: number;
  /** A name it wants to go to, when every place by that name is taken. */
  full?: string;
  vm: Vm;
  since: number;
  /** Where the front was when the distance it had carried goods was last added up. */
  odo?: number;
}
export interface Vm { pc: number; ret: number; vars: Record<string, Value>; was: boolean[]; todo: number[]; t0: number; wake: number; /** How much was aboard when it began unloading. */ from?: number }
interface Live {
  prog?: Program;
  held: { block: Block; exit: number }[];
  waitOn?: Block;
  mver: number; vver: number;
  ask?: { q: Ask; version: number; memo: string };
  /** The answer took longer than a moment, so a moving train may be past the place it asked about. */
  late?: boolean;
  /** Places the journey it's on has to go through. */
  thru: number[];
  /** Waiting at a signal: its next look for another way, how long until the one after, and how often it's changed its mind. */
  wver: number; due?: boolean; patience: number; turns: number;
  memo: Map<string, Answer>;
  /** The track version the memo is about. */
  seen?: number;
  via: number[];
  /** Where on its path a moving train could turn off, if it's thinking of going somewhere else. */
  fork: number;
  /** Coming to a stand so that it can think again. */
  halt?: boolean;
}
export type Value = number | boolean | string | { town: number } | { stop: number };
export interface Player {
  id: number; name: string; livery: number; money: number; online: boolean;
  has: string[]; done: string[]; got: Partial<Record<GoodId, number>>;
  /** Prestige to spend on research. */
  points: number;
  research?: Researching;
  /** What's waiting to be researched after that, already paid for. */
  queue?: string[];
  /** Squares their trains have carried goods. */
  far: number;
  /** Money and deliveries for each minute, newest last. */
  income: number[]; moved: number[];
  /** Whether they've seen the guide through. */
  guided: number;
  /** Has had, or waved away, the lesson on signals. */
  signalled?: boolean;
  /** They've had a train before, so there are no more free ones. */
  begun?: boolean;
}
interface Undo { /** Ground that was shaped: each square, what it was set to before, if anything, and what it was set to. */ ground?: [x: number, y: number, before: number | null, set: number][]; edges?: number[]; signals?: number[]; stops?: number[]; back?: { edges: Edge[]; signals: Signal[] }; cost: number }

export type Command =
  | { k: 'build'; edges: number[]; signals?: [number, SignalKind][] }
  | { k: 'remove'; edges: number[]; signals: number[]; stops: number[] }
  | { k: 'signal'; at: number; kind: SignalKind }
  | { k: 'stop'; kind: StopKind; node: number; dir: number; fuel?: 'coal' | 'diesel'; look?: DecorId }
  | { k: 'rename'; what: 'stop' | 'train'; id: number; name: string }
  | { k: 'undo' }
  | ({ k: 'terrain' } & Area)
  | { k: 'buy'; depot: number; engine: EngineId; cars: WagonId[]; name?: string; routine?: string; on?: boolean; count?: number; big?: boolean }
  | { k: 'edit'; train: number; cars: WagonId[]; big?: boolean }
  | { k: 'upgrade'; town: number; what: StationUpgrade | '' }
  | { k: 'sell'; train: number }
  | { k: 'routine'; trains: number[]; text: string; /** Changed while it runs: carry on from where it was. */ keep?: boolean }
  | { k: 'run'; trains: number[]; on: boolean; restart?: boolean; /** A line of the routine to start at, counting from 1. */ from?: number }
  | { k: 'lift'; train: number }
  | { k: 'give'; sx: number; sy: number; money: number }
  | { k: 'guide'; step: number; signals?: boolean }
  | { k: 'research'; what: string }
  | { k: 'unqueue'; what: string }
  | { k: 'cheat'; money?: number; unlock?: boolean; points?: number; hurry?: boolean };

export type GameEvent =
  | { k: 'pay'; t: number; train: number; player: number; sum: number; good: GoodId; n: number; at: [number, number] }
  | { k: 'cargo'; t: number; train: number; good: GoodId; n: number; into: boolean; at: [number, number] }
  | { k: 'flip'; t: number; sx: number; sy: number }
  | { k: 'milestone'; t: number; player: number; id: string }
  | { k: 'researched'; t: number; player: number; what: string }
  | { k: 'upgraded'; t: number; town: number; what: StationUpgrade }
  | { k: 'jam'; t: number; trains: number[] }
  | { k: 'opened'; t: number; town: number }
  | { k: 'wanted'; t: number; town: number; good: GoodId; n: number }
  | { k: 'filled'; t: number; town: number; good: GoodId; shares: [player: number, sum: number][] }
  | { k: 'lift'; t: number; train: number; at: [number, number] };

/** What's new since a host last asked. */
export class News {
  /** Whether a place with a name has been taken away. */
  gone?: boolean;
  /** Minutes of history that have ended. */
  minutes: Bucket[] = [];
  edges = new Set<number>(); signals = new Set<number>(); stops = new Set<number>();
  towns = new Set<number>(); sheets = new Set<string>(); players = new Set<number>();
  /** 1 what it is, 2 its path, 4 its motion, 8 its cargo, 16 what it's doing. */
  trains = new Map<number, number>();
  events: GameEvent[] = [];
}
export const NEW = { info: 1, path: 2, motion: 4, cargo: 8, state: 16, all: 31 };

type Ev = { k: 'move' | 'vm' | 'way' | 'town' | 'minute' | 'upkeep' | 'research'; id: number; v: number };
const EPS = 1e-6;
/** How close to a signal a waiting train stops. */
const GAP = 0.18;
/** Signals are asked this many seconds before a train would have to brake, so good news reaches every screen in time. */
const AHEAD = 0.45;
/**
 * A train that has waited this many seconds at a signal looks for another way, then less and less often. The other way
 * has to be better by `by` squares, more each time it changes its mind, and it only does that so often in one journey,
 * so trains never dither between two ways. Each second it has waited counts as `second` squares against the way it's on.
 */
const PATIENCE = { first: 10, most: 60, by: 12, turns: 3, second: 2, limit: 240 };

/** The first train is on the house for someone who has spent their money on other things. */
export const isFree = (p: Player, engine: EngineId, wagons: number, count: number, cost: number) => !p.begun && cost > p.money && engine === 'steam1' && count === 1 && wagons <= ENGINES.steam1.pulls;

export class Planner {
  /** Whether it wants to hear which blocks are taken. */
  readonly remote: boolean = false;
  traffic(_busy: Map<number, number>) {}
  /**
   * Starts working out an answer. The plain planner does it right away, others may use threads. What it gives back is
   * asked every so often until there's an answer. A train has one question at a time, and a new one replaces the old.
   */
  ask(sim: Sim, _train: number, q: Ask): () => Answer | undefined { const a = sim.track.search(q); return () => a; }
  /** Told of every change to the track, so copies on other threads can keep up. */
  changed(_ops: TrackOp[]) {}
  reset(_sim: Sim) {}
}
export type TrackOp = ['e', Edge] | ['-e', number] | ['w', number, boolean] | ['s', Signal] | ['-s', number] | ['p', Stop] | ['-p', number] | ['.'];

export class Sim {
  seed: number;
  now = 0;
  track = new Track();
  ground = new Ground();
  sheets = new Map<string, Sheet>();
  towns = new Map<number, Town>();
  trains = new Map<number, Train>();
  players = new Map<number, Player>();
  news = new News();
  /** What has been made, used and carried: the minutes gone by, the one going, and each town's rates since it was last counted. */
  past = newPast();
  private minute: Bucket = {};
  private rates = new Map<number, { since: number; per: Bucket }>();
  private count_(k: string, n: number) { this.minute[k] = (this.minute[k] ?? 0) + n; }
  /** Adds what a town has made and used since this was last asked. Its rates only change when it's looked at again. */
  private counted(t: Town) {
    const r = this.rates.get(t.id);
    if (!r) return;
    const secs = this.now - r.since;
    r.since = this.now;
    if (secs > 0) for (const k in r.per) this.count_(k, r.per[k] * secs);
  }
  planner: Planner;
  private live = new Map<number, Live>();
  private queue = new Heap<Ev>();
  private nextId = 1;
  private opened = 0;
  private undos = new Map<number, Undo[]>();
  /** Track that's electrified and live. */
  powered = new Set<number>();
  private ops: TrackOp[] = [];
  /** Towns that make or want each good. */
  private makes = new Map<GoodId, Set<number>>();
  private wants = new Map<GoodId, Set<number>>();

  constructor(seed = 1, planner = new Planner()) {
    this.seed = seed;
    this.planner = planner;
  }

  // ---- The world

  static fresh(seed = 1, planner?: Planner) {
    const s = new Sim(seed, planner);
    const towns = [
      planTown('Thistleford', 10, 22, 0, 6, ['houses', 'post', 'houses'], 1),
      planTown('Cindermoor', 44, 37, 0, 6, ['houses'], 2),
      // Trains need coal, so its pit is there from the start and takes little to open.
      { ...planTown('Sootwell Pit', 40, 10, 0, 6, ['coalpit'], 3), site: 'coalpit' as const, need: { passengers: 40 } },
    ];
    const sheet: Sheet = { sx: 0, sy: 0, open: false, biome: 0, price: 0, order: [], paid: 0, got: {}, clear: [...towns.map(townRect), ...gateRects(0, 0), [16, 20, 30, 22]], hint: 'houses', plan: towns };
    s.sheets.set('0,0', sheet);
    s.unfold(sheet, true);
    s.queue.push(10, { k: 'upkeep', id: 0, v: 0 });
    s.queue.push(60, { k: 'minute', id: 0, v: 0 });
    return s;
  }
  id() { return this.nextId++; }
  sheet(sx: number, sy: number) { return this.sheets.get(`${sx},${sy}`); }
  /** What a face-down sheet asks for now. */
  asks(s: Sheet) {
    return {
      price: Math.round((s.price * SHEET.dearer ** this.opened) / 10) * 10,
      order: s.order.map(([g, n]) => [g, Math.round(n * SHEET.bigger ** this.opened)] as [GoodId, number]),
    };
  }
  get sheetsOpened() { return this.opened; }

  private unfold(s: Sheet, first = false) {
    s.open = true;
    if (!first) this.opened++;
    this.lay(s);
    for (const t of s.plan ?? []) this.addTown(t, s);
    s.plan = undefined;
    for (const [i, [dx, dy]] of SIDES.entries()) {
      const x = s.sx + dx, y = s.sy + dy;
      let o = this.sheet(x, y);
      if (!o) { o = this.draw(x, y); this.sheets.set(`${x},${y}`, o); }
      this.news.sheets.add(`${x},${y}`);
      if (!o.open) this.addGate(s, i, o);
    }
    // Gates that led here have done their job. Their track stays.
    for (const g of [...this.track.stops.values()]) if (g.kind === 'gate' && g.of === cell(s.sx, s.sy)) {
      this.track.removeStop(g.id);
      for (const [c, id] of this.track.cells) if (id === g.id) this.track.cells.delete(c);
      this.news.stops.add(g.id);
      this.op(['-p', g.id]);
    }
    this.news.sheets.add(`${s.sx},${s.sy}`);
    if (!first) { this.news.events.push({ k: 'flip', t: this.now, sx: s.sx, sy: s.sy }); for (const k of this.sheets.keys()) this.news.sheets.add(k); }
    this.settle();
  }

  private lay(s: Sheet) { this.ground.add(s.sx, s.sy, landOf(this.seed, s)); }
  /** Sets the height of some squares, or with nothing, puts them back as the sheet was made. */
  private shape(list: [x: number, y: number, high: number | null][]) {
    const changed = new Set<Sheet>(), S = SHEET.size;
    for (const [x, y, high] of list) {
      const s = this.sheet(Math.floor(x / S), Math.floor(y / S))!, at = (y - s.sy * S) * S + (x - s.sx * S);
      if (high === null) delete s.shaped?.[at]; else (s.shaped ??= {})[at] = high;
      changed.add(s);
    }
    for (const s of changed) { this.lay(s); this.news.sheets.add(`${s.sx},${s.sy}`); }
  }
  private shapedAt(x: number, y: number): number | null {
    const S = SHEET.size, sx = Math.floor(x / S), sy = Math.floor(y / S);
    return this.sheet(sx, sy)?.shaped?.[(y - sy * S) * S + (x - sx * S)] ?? null;
  }

  /** Decides what's on a sheet nobody has seen yet. */
  private draw(sx: number, sy: number): Sheet {
    const ring = Math.max(Math.abs(sx), Math.abs(sy)), at = sx * 977 + sy * 131 + this.seed * 7919;
    const count = new Map<BuildingId, number>();
    const used = new Set<string>();
    const tally = (l: { id: BuildingId }[]) => l.forEach(b => count.set(b.id, (count.get(b.id) ?? 0) + 1));
    for (const t of this.towns.values()) { tally(t.buildings); used.add(t.name); }
    for (const s of this.sheets.values()) for (const t of s.plan ?? []) { tally(t.buildings); used.add(t.name); }
    // A town or two, and a few industries standing on their own between them.
    let towns = ring > 2 && hash(at, 1) > 0.5 ? 2 : 1, sites = ring === 1 ? 1 + Number(hash(at, 2) > 0.4) : 2 + Number(hash(at, 2) > 0.5);
    // Further out, now and then, a land of its own kind.
    const roll = hash(at, 21), rare = ring >= 3 && roll < 0.22 ? this.rareSite(count, at) : undefined;
    const land = rare ? 'rare' as const : ring >= 2 && roll >= 0.22 && roll < 0.38 ? 'city' as const : ring >= 2 && roll >= 0.38 && roll < 0.54 ? 'lake' as const : undefined;
    if (land) { towns = land === 'city' ? 1 : 0; sites = land === 'city' ? 0 : 1; }
    const plan: TownPlan[] = [];
    const clear = gateRects(sx, sy);
    const S = SHEET.size;
    const trades = rare ? [rare] : chooseIndustries(ring, sites, count, at);
    const hint: BuildingId = land === 'city' ? 'tenement' : trades[0] ?? 'houses';
    for (let i = 0; i < towns + trades.length; i++) {
      const site = i < trades.length ? trades[i] : undefined;
      const city = !site && land === 'city';
      const ids: BuildingId[] = site ? [site] : city ? CITY : ['houses'];
      if (!site && !city && hash(at, i, 4) > 0.45) ids.push('post');
      if (!site && !city && hash(at, i, 5) > 0.6) ids.push('houses');
      const length = city ? 12 : site || ring < 2 ? [6, 8][Math.floor(hash(at, i, 6) * 2)] : [6, 8, 8, 12][Math.floor(hash(at, i, 6) * 4)];
      const along = hash(at, i, 7) > 0.5 ? 0 : 2;
      for (let tries = 0; tries < 80; tries++) {
        const x = sx * S + 9 + Math.floor(hash(at, i, 100 + tries) * (S - 18 - (along ? 0 : length))), y = sy * S + 9 + Math.floor(hash(at, i, 200 + tries) * (S - 18 - (along ? length : 0)));
        const name = townName(at + i * 31, used);
        const t: TownPlan = { ...planTown(site ? `${name} ${SITES[site]}` : name, x, y, along, length, ids, at + i), ...(site ? { site, need: siteNeed(site, ring) } : {}) };
        const r = townRect(t);
        if (r[0] < sx * S + 4 || r[1] < sy * S + 4 || r[0] + r[2] > sx * S + S - 4 || r[1] + r[3] > sy * S + S - 4) continue;
        if (clear.some(c => r[0] < c[0] + c[2] + 5 && c[0] < r[0] + r[2] + 5 && r[1] < c[1] + c[3] + 5 && c[1] < r[1] + r[3] + 5)) continue;
        plan.push(t);
        clear.push(r);
        used.add(name);
        used.add(t.name);
        break;
      }
    }
    // Orders only ask for what can already be made.
    const able = this.producible();
    const likely = [...able].filter(g => g !== 'passengers' && g !== 'mail' && !RARE.includes(g));
    const order: [GoodId, number][] = [];
    const a = likely[Math.floor(hash(at, 11) * likely.length)] ?? 'coal';
    order.push([a, SHEET.order]);
    if (ring > 1 && likely.length > 2) { const b = likely[Math.floor(hash(at, 12) * likely.length)]; if (b !== a) order.push([b, SHEET.order / 2]); }
    return { sx, sy, open: false, biome: Math.floor(hash(at, 13) * 4), price: SHEET.price * (1 + 0.25 * (ring - 1)), order, paid: 0, got: {}, clear, hint, plan, ...(land ? { land } : {}) };
  }
  /** The rare industry there's least of, among those that could be kept going with what's being made. */
  private rareSite(count: Map<BuildingId, number>, seed: number): BuildingId | undefined {
    const can = new Set<GoodId>(['passengers']);
    for (const [b, n] of count) if (n) for (const [g] of BUILDINGS[b].outputs) can.add(g);
    const fit = RARE_SITES.filter(id => BUILDINGS[id].inputs.every(([g]) => can.has(g)));
    return fit.sort((a, b) => (count.get(a) ?? 0) - (count.get(b) ?? 0) || hash(seed, a.length, 31) - hash(seed, b.length, 31))[0];
  }
  /** Goods that some town could be making if it were supplied. */
  producible(): Set<GoodId> {
    const out = new Set<GoodId>();
    for (let grew = true; grew; ) {
      grew = false;
      for (const t of this.towns.values()) for (const b of t.buildings) {
        const d = BUILDINGS[b.id];
        if (d.inputs.every(([g, , use]) => use !== 'needs' || out.has(g))) for (const [g] of d.outputs) if (!out.has(g)) { out.add(g); grew = true; }
      }
    }
    return out;
  }
  private putEdge(e: Edge) { this.track.addEdge(e); this.news.edges.add(e.k); this.op(['e', e]); }
  private op(o: TrackOp) { this.ops.push(o); }
  private layPlatform(s: Stop, extra: [number, number][] = []) {
    const step1 = s.dir === 0 ? [1, 0] : [0, 1];
    const x = nx(s.node), y = ny(s.node);
    for (let i = 0; i <= s.length; i++) {
      this.track.cells.set(cell(x + step1[0] * i, y + step1[1] * i), s.id);
      if (i < s.length) { const a = node(x + step1[0] * i, y + step1[1] * i); const k = going(a, s.dir); if (!this.track.edges.has(k)) this.putEdge({ k, a, b: step(a, s.dir), d: s.dir, dz: 0, owner: TOWN_OWNED, wire: true, cost: 0 }); }
    }
    for (const [ex, ey] of extra) this.track.cells.set(cell(ex, ey), s.id);
    this.addStop(s);
  }
  private addStop(s: Stop) { this.track.addStop(s); this.news.stops.add(s.id); this.op(['p', { ...s, lots: undefined }]); }
  private addGate(from: Sheet, side: number, to: Sheet) {
    const g = gateAt(from.sx, from.sy, side);
    const name = gateName(this.seed + cell(g.x, g.y), n => !!this.placeNamed(n));
    this.layPlatform({ id: this.id(), kind: 'gate', name, owner: TOWN_OWNED, node: node(g.x, g.y), dir: g.dir, length: GATE.length, of: cell(to.sx, to.sy), cost: 0 });
  }
  private addTown(p: TownPlan, s: { sx: number; sy: number }) {
    const t: Town = { id: this.id(), name: p.name, x: p.x + (p.along ? 1 : p.length / 2), y: p.y + (p.along ? p.length / 2 : 1), along: p.along, length: p.length, sx: s.sx, sy: s.sy, buildings: p.buildings, runs: [], stops: [], shelf: {}, wait: {}, ver: 0 };
    if (p.site) { t.site = p.site; if (p.need) { t.closed = true; t.need = p.need; } }
    for (const side of [0, 2]) {
      const n = p.along ? node(p.x + side, p.y) : node(p.x, p.y + side);
      const stop: Stop = { id: this.id(), kind: 'platform', name: p.name, owner: TOWN_OWNED, node: n, dir: p.along, length: p.length, of: t.id, cost: 0 };
      this.layPlatform(stop, side ? [] : Array.from({ length: p.length + 1 }, (_, i) => (p.along ? [p.x + 1, p.y + i] : [p.x + i, p.y + 1]) as [number, number]));
      t.stops.push(stop.id);
    }
    for (const b of p.buildings) for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) this.track.cells.set(cell(b.x + i, b.y + j), -1 - t.id);
    this.towns.set(t.id, t);
    this.setFlows(t);
    for (const g of Object.keys(t.wait) as GoodId[]) t.wait[g]!.n = t.wait[g]!.cap * 0.4;
    for (const g of Object.keys(t.shelf) as GoodId[]) t.shelf[g]!.n = 0;
    this.index(t);
    this.updateTown(t);
  }
  /** Takes down orders that have run out, and pins up a new one when it's time. */
  private ask(t: Town) {
    if (t.site) return;
    const now = this.now;
    if (t.orders?.some(o => o.till <= now)) { t.orders = t.orders.filter(o => o.till > now); this.news.towns.add(t.id); }
    const joined = t.stops.some(id => { const s = this.track.stops.get(id)!; return [s.node, platformEnd(s)].some(n => this.track.adj.get(n)?.some(e => e && e.owner >= 0)); });
    if (!joined) return;
    const roll = hash(this.seed + t.id, Math.floor(now), 11);
    t.next ??= now + ORDERS.first * (1 + roll);
    if (now < t.next) return;
    t.next = now + ORDERS.every * (0.8 + 0.4 * roll);
    if ((t.orders?.length ?? 0) >= ORDERS.most) return;
    // Something it wants, that another town makes, and that somebody has managed to carry before.
    const can = (Object.keys(t.shelf) as GoodId[]).filter(g => !t.orders?.some(o => o.good === g)
      && [...(this.makes.get(g) ?? [])].some(id => id !== t.id) && [...this.players.values()].some(p => (p.got[g] ?? 0) > 0));
    if (!can.length) return;
    const good = can[Math.floor(hash(this.seed + t.id, Math.floor(now), 12) * can.length)];
    const far = Math.min(...[...this.makes.get(good)!].filter(id => id !== t.id).map(id => { const m = this.towns.get(id)!; return dist(m.x, m.y, t.x, t.y); }));
    const n = ORDERS.sizes[Math.floor(hash(this.seed + t.id, Math.floor(now), 13) * ORDERS.sizes.length)];
    (t.orders ??= []).push({ good, n, got: 0, by: {}, till: now + ORDERS.lasts, bonus: Math.round((n * GOODS[good].value * Math.max(10, far)) / 10) });
    this.news.towns.add(t.id);
    this.news.events.push({ k: 'wanted', t: now, town: t.id, good, n });
  }
  /** Pays for a filled order, to each player for their share of it, and has the town put something up. */
  private thank(t: Town, o: Order) {
    t.orders = t.orders!.filter(x => x !== o);
    const shares: [number, number][] = [];
    for (const [id, n] of Object.entries(o.by)) {
      const p = this.players.get(Number(id)), sum = Math.round((o.bonus * n) / o.n);
      if (!p || !sum) continue;
      this.earn(p, sum);
      this.count_(key('pay', o.good), sum);
      shares.push([p.id, sum]);
    }
    const level = nz(this.track.stops.get(t.stops[0])!.node), seed = this.seed + Math.floor(this.now);
    prettySpots({ track: this.track, ground: this.ground }, t, level, seed, ORDERS.decor).forEach(([x, y], i) => {
      const at = node(x, y, level);
      if (planStop({ track: this.track, ground: this.ground }, 'decor', at, 0)) return;
      const look = PRIZES[Math.floor(hash(x, y, seed + i) * PRIZES.length)];
      const s: Stop = { id: this.id(), kind: 'decor', name: '', owner: TOWN_OWNED, node: at, dir: 0, length: 0, cost: 0, look };
      this.track.cells.set(cell(x, y), s.id);
      this.addStop(s);
    });
    this.news.towns.add(t.id);
    this.news.events.push({ k: 'filled', t: this.now, town: t.id, good: o.good, shares });
  }
  /** Opens a closed industry once everything it asked for has come. */
  private open(t: Town) {
    if (!t.closed || !(Object.keys(t.need!) as GoodId[]).every(g => t.shelf[g]!.n >= t.need![g]! - 0.5)) return;
    this.force(t);
    this.news.events.push({ k: 'opened', t: this.now, town: t.id });
  }
  private force(t: Town) {
    for (const g of Object.keys(t.shelf) as GoodId[]) this.wants.get(g)?.delete(t.id);
    t.closed = undefined;
    t.need = undefined;
    t.shelf = {};
    this.setFlows(t);
    for (const g of Object.keys(t.shelf) as GoodId[]) t.shelf[g]!.n = 0;
    this.index(t);
    this.updateTown(t);
  }
  /** After what a town wants has changed some other way than by its buildings. */
  private reshelve(t: Town) {
    this.counted(t);
    for (const g in t.shelf) { const x = t.shelf[g as GoodId]!; x.n = flowAt(x, this.now); x.t = this.now; x.r = 0; }
    this.setFlows(t);
    this.index(t);
    this.updateTown(t);
  }
  /** Puts up what a town has been waiting to build, once all of it has come. */
  private raised(t: Town) {
    const b = t.building;
    if (!b || (Object.entries(STATION_UPGRADES[b.what].bill) as [GoodId, number][]).some(([g, n]) => (b.got[g] ?? 0) < n)) return;
    (t.upgrades ??= []).push(b.what);
    t.building = undefined;
    this.news.events.push({ k: 'upgraded', t: this.now, town: t.id, what: b.what });
    this.reshelve(t);
  }
  /** Puts up a town's next building, if there's anywhere for it. Now and then a village or town rebuilds an old cottage instead. */
  private grow(t: Town) {
    const n = houses(t), what = nextBuilding(t, this.seed);
    const old = what !== 'garden' && what !== 'cottage' && n % 3 === 0 ? t.buildings.findIndex(b => b.id === 'cottage') : -1;
    if (old >= 0) {
      t.buildings[old] = { ...t.buildings[old], id: what };
    } else {
      const level = nz(this.track.stops.get(t.stops[0])!.node);
      const b = cottageSpot({ track: this.track, ground: this.ground }, t, level, this.seed, what);
      if (!b) return;
      t.buildings.push(b);
      for (let i = 0; i < b.w; i++) for (let j = 0; j < b.h; j++) this.track.cells.set(cell(b.x + i, b.y + j), -1 - t.id);
    }
    t.fed = 0;
    this.setFlows(t);
    this.index(t);
    this.updateTown(t);
  }
  private index(t: Town) {
    for (const [map, goods] of [[this.makes, t.wait], [this.wants, t.shelf]] as const)
      for (const g of Object.keys(goods) as GoodId[]) { let s = map.get(g); if (!s) map.set(g, (s = new Set())); s.add(t.id); }
  }
  /** Makes room for everything its buildings take and make. Adding a line to a building is enough to add a good. */
  private setFlows(t: Town) {
    // A closed industry only takes what will open it, and keeps it all.
    if (t.closed) {
      for (const g of Object.keys(t.need!) as GoodId[]) t.shelf[g] ??= { n: 0, t: this.now, r: 0, cap: t.need![g]! };
      return;
    }
    const inn: Partial<Record<GoodId, number>> = {}, out: Partial<Record<GoodId, number>> = {};
    for (const b of t.buildings) {
      const d = BUILDINGS[b.id];
      for (const [g, r, ] of d.outputs) out[g] = (out[g] ?? 0) + r;
    }
    for (const b of t.buildings) for (const [g, r] of BUILDINGS[b.id].inputs) if (!out[g] || wantedAnyway(g)) inn[g] = (inn[g] ?? 0) + r;
    // What's still to come for something being built is wanted on top of the usual.
    const left = owing(t), room = t.upgrades?.includes('store') ? 2 : 1;
    const all = new Set([...Object.keys(inn), ...Object.keys(left)] as GoodId[]);
    for (const g of Object.keys(t.shelf) as GoodId[]) if (!all.has(g)) { delete t.shelf[g]; this.wants.get(g)?.delete(t.id); }
    for (const g of all) { t.shelf[g] ??= { n: 0, t: this.now, r: 0, cap: 0 }; t.shelf[g]!.cap = Math.round((inn[g] ?? 0) * TOWN.shelf * room) + (left[g] ?? 0); }
    for (const g of Object.keys(out) as GoodId[]) { t.wait[g] ??= { n: 0, t: this.now, r: 0, cap: 0 }; t.wait[g]!.cap = Math.round(out[g]! * TOWN.waiting * room * output(t)); }
  }

  /** Works out what a town's buildings are doing, and when that will next change by itself. */
  private updateTown(t: Town) {
    const now = this.now, tiny = 1e-7;
    this.counted(t);
    if (t.closed) { t.runs = t.buildings.map(() => false); this.rates.delete(t.id); t.ver++; this.news.towns.add(t.id); return; }
    const wasPower = this.hasPower(t);
    for (const fs of [t.shelf, t.wait]) for (const g in fs) { const f = fs[g as GoodId]!; f.n = flowAt(f, now); f.t = now; f.r = 0; }
    // What the town makes itself comes straight from next door, for as long as it's being made or some is left. Its own post is all for somewhere else.
    const here = (g: GoodId) => g !== 'mail' && !t.shelf[g] && !!t.wait[g], used = (g: GoodId) => here(g) && t.buildings.some(b => BUILDINGS[b.id].inputs.some(x => x[0] === g && x[2] === 'needs'));
    const got = (g: GoodId) => (t.shelf[g] ? t.shelf[g]!.n > tiny : here(g) && (t.wait[g]!.n > tiny || t.buildings.some((b, i) => t.runs[i] && BUILDINGS[b.id].outputs.some(x => x[0] === g))));
    t.runs = t.buildings.map(() => false);
    // One building may wait on another, so go round until nothing more starts.
    for (let again = true; again; ) {
      again = false;
      t.buildings.forEach((b, i) => {
        const d = BUILDINGS[b.id];
        if (t.runs[i] || !d.inputs.every(([g, , use]) => use !== 'needs' || got(g))) return;
        if (d.outputs.length && !d.outputs.some(([g]) => t.wait[g]!.n < t.wait[g]!.cap - tiny || used(g))) return;
        t.runs[i] = again = true;
      });
    }
    const made: Partial<Record<GoodId, number>> = {}, took: Partial<Record<GoodId, number>> = {};
    t.buildings.forEach((b, i) => {
      const d = BUILDINGS[b.id], runs = t.runs[i];
      let boost = 1;
      for (const [g, r, use] of d.inputs) {
        if (!got(g)) continue;
        const f = t.shelf[g] ?? t.wait[g]!;
        if (use === 'boost' && runs) boost = TOWN.boost;
        if (use === 'wants' || runs) { f.r -= r / 60; took[g] = (took[g] ?? 0) + r / 60; }
      }
      if (runs) for (const [g, r] of d.outputs) { const by = (r / 60) * boost * output(t); t.wait[g]!.r += by; made[g] = (made[g] ?? 0) + by; }
    });
    // With nowhere to put more, only as much gets made as is being used, and with none left, only as much used as is made.
    for (const g in t.wait) {
      const x = g as GoodId, f = t.wait[x]!, m = made[x] ?? 0, u = t.shelf[x] ? 0 : took[x] ?? 0;
      if (f.n >= f.cap - tiny && m > u) made[x] = u;
      if (f.n <= tiny && u > m) took[x] = m;
    }
    const per: Bucket = {};
    for (const g in made) if (made[g as GoodId]) per[key('made', g)] = made[g as GoodId]!;
    for (const g in took) if (took[g as GoodId]) per[key('used', g)] = took[g as GoodId]!;
    this.rates.set(t.id, { since: now, per });
    let next = Infinity;
    for (const g in t.shelf) { const f = t.shelf[g as GoodId]!; if (f.r < 0) next = Math.min(next, f.n / -f.r); }
    for (const g in t.wait) { const f = t.wait[g as GoodId]!; if ((f.n >= f.cap - tiny && f.r > 0) || (f.n <= tiny && f.r < 0)) f.r = 0; if (f.r) next = Math.min(next, f.r > 0 ? (f.cap - f.n) / f.r : f.n / -f.r); }
    t.ver++;
    if (next < Infinity) this.queue.push(now + Math.max(next, 1e-3), { k: 'town', id: t.id, v: t.ver });
    this.news.towns.add(t.id);
    if (this.hasPower(t) !== wasPower) this.power();
  }
  hasPower(t: Town) { return t.buildings.some((b, i) => b.id === 'powerstation' && t.runs[i]); }
  /** Follows the wires out from every substation that's fed. */
  private power() {
    const on = new Set<number>();
    const reach: Edge[] = [];
    const add = (e?: Edge) => { if (e && e.wire && !on.has(e.k)) { on.add(e.k); reach.push(e); } };
    for (const s of this.track.stops.values()) {
      if (s.kind !== 'substation') continue;
      const x = nx(s.node), y = ny(s.node);
      if (![...this.towns.values()].some(t => this.hasPower(t) && dist(t.x, t.y, x, y) <= SUBSTATION.reach)) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++)
        for (const z of this.track.levels.get(cell(x + i, y + j)) ?? []) this.track.adj.get(node(x + i, y + j, z))?.forEach(add);
    }
    for (let i = 0; i < reach.length; i++) for (const n of [reach[i].a, reach[i].b]) this.track.adj.get(n)?.forEach(add);
    this.powered = on;
    for (const t of this.trains.values()) if (t.engine === 'electric' && !t.stored) this.replan(t);
  }

  // ---- Players

  join(name: string, livery?: number): Player {
    const worn = LIVERIES.map((_, l) => [...this.players.values()].filter(p => p.livery === l).length);
    const p: Player = { id: this.id(), name, livery: livery ?? worn.indexOf(Math.min(...worn)), money: START_MONEY, online: true, has: [], done: [], got: {}, points: 0, far: 0, income: [0], moved: [0], guided: 0 };
    this.players.set(p.id, p);
    this.news.players.add(p.id);
    return p;
  }
  private earn(p: Player, sum: number) { p.money += sum; p.income[p.income.length - 1] += sum; this.news.players.add(p.id); }
  private spend(p: Player, sum: number) { p.money -= sum; this.news.players.add(p.id); }
  /** How a player stands against the milestones. */
  tally(p: Player): Tally {
    return { got: p.got, trains: this.fleet.get(p.id) ?? 0, earning: earning(p.income), decor: this.track.decorOf.get(p.id) ?? 0, signals: this.track.signalsOf.get(p.id) ?? 0, far: p.far };
  }
  /** How many trains each player has. */
  private fleet = new Map<number, number>();
  private own(id: number, by: 1 | -1) { this.fleet.set(id, (this.fleet.get(id) ?? 0) + by); }
  /** The milestones each player has, to look up quickly. A list only ever grows. */
  private had = new WeakMap<string[], Set<string>>();
  /** Hands over whatever each newly reached milestone gives. */
  private check(p: Player, quiet = false) {
    const t = this.tally(p);
    let had = this.had.get(p.done);
    if (had?.size !== p.done.length) this.had.set(p.done, (had = new Set(p.done)));
    for (const m of MILESTONES) {
      if (had.has(m.id) || reached(m, t) < m.need) continue;
      this.award(p, m.id);
      if (!quiet) this.news.events.push({ k: 'milestone', t: this.now, player: p.id, id: m.id });
    }
  }
  private award(p: Player, id: string) {
    const m = MILESTONE[id];
    p.done.push(id);
    p.points += m.points;
    this.give(p, m.unlocks);
    this.news.players.add(p.id);
  }
  private give(p: Player, things: string[]) {
    let opened = false;
    for (const u of things) if (!p.has.includes(u)) { p.has.push(u); opened = true; }
    if (opened) this.mended(p);
  }
  private startResearch(p: Player, s: Station) {
    p.research = { what: s.id, from: this.now, till: this.now + researchSeconds(s) };
    this.queue.push(p.research.till, { k: 'research', id: p.id, v: 0 });
  }
  private finishResearch(p: Player, quiet = false) {
    const s = station(p.research!.what);
    delete p.research;
    this.news.players.add(p.id);
    if (!s) return;
    this.give(p, s.gives);
    // Upgrades reach the trains that are out on the table straight away.
    if (s.line === 'speed' || s.line === 'accel') for (const t of this.trains.values()) if (t.owner === p.id && !t.stored) { this.replan(t); this.poke(t.id); }
    if (!quiet) this.news.events.push({ k: 'researched', t: this.now, player: p.id, what: s.id });
    const next = p.queue?.shift();
    if (next) this.startResearch(p, station(next)!);
  }
  /** A routine that was waiting on something new can run now. */
  private mended(p: Player) { for (const t of this.trains.values()) if (t.owner === p.id && t.state === 'flagged') this.recompile(t); }
  /** Adds up how far a train has carried goods. Its cargo only changes while it stands, so this is called before it does. */
  private carried(t: Train) {
    if (t.stored) return;
    const s = this.head(t);
    if (t.odo !== undefined && s > t.odo && t.cars.some(c => c.n)) { this.players.get(t.owner)!.far += s - t.odo; this.news.players.add(t.owner); }
    t.odo = s;
  }

  // ---- Time

  /** Brings everything up to a moment. */
  advance(to: number) {
    for (let n = 0; this.queue.size && this.queue.peekKey() <= to; n++) {
      if (n > 2e6) throw new Error('The queue never empties');
      this.now = Math.max(this.now, this.queue.peekKey());
      this.handle(this.queue.pop()!);
    }
    this.now = Math.max(this.now, to);
  }
  private handle(e: Ev) {
    if (e.k === 'town') { const t = this.towns.get(e.id); if (t && t.ver === e.v) this.updateTown(t); return; }
    if (e.k === 'research') { const p = this.players.get(e.id); if (p?.research && p.research.till <= this.now + EPS) this.finishResearch(p); return; }
    if (e.k === 'upkeep') {
      const due = new Map<number, number>();
      for (const t of this.trains.values()) if (!t.stored) { const c = ENGINES[t.engine].upkeep / 6; due.set(t.owner, (due.get(t.owner) ?? 0) + c); t.spent += c; }
      for (const [id, sum] of due) { const p = this.players.get(id)!; const s = Math.min(p.money, sum); if (s > 0) { this.spend(p, s); p.income[p.income.length - 1] -= s; this.count_(COST, s); } }
      this.queue.push(this.now + 10, e);
      return;
    }
    if (e.k === 'minute') {
      for (const t of this.towns.values()) this.counted(t);
      const gone: Bucket = {};
      for (const k in this.minute) gone[k] = Math.round(this.minute[k] * 10) / 10;
      this.minute = {};
      remember(this.past, gone);
      this.news.minutes.push(gone);
      for (const p of this.players.values()) { p.income.push(0); p.moved.push(0); if (p.income.length > 90) { p.income.shift(); p.moved.shift(); } this.news.players.add(p.id); }
      for (const t of this.trains.values()) { t.recent.push(0); if (t.recent.length > 6) t.recent.shift(); this.tell(t, NEW.state); }
      for (const t of this.trains.values()) this.carried(t);
      for (const p of this.players.values()) this.check(p);
      for (const t of this.towns.values()) {
        if (t.site) continue;
        const before = t.fed ?? 0, ready = !isCity(t) && supplied(t);
        if (ready) this.grow(t);
        if ((t.fed ?? 0) !== before) this.news.towns.add(t.id);
        this.ask(t);
      }
      this.queue.push(this.now + 60, e);
      return;
    }
    const t = this.trains.get(e.id);
    if (!t) return;
    const l = this.live.get(t.id)!;
    if (e.k === 'move' && l.mver === e.v) this.onMove(t, l);
    else if (e.k === 'vm' && l.vver === e.v) this.onWake(t, l);
    else if (e.k === 'way' && l.wver === e.v) this.otherWay(t, l);
  }

  // ---- Trains on the track

  private tell(t: Train, what: number) { this.news.trains.set(t.id, (this.news.trains.get(t.id) ?? 0) | what); }
  private setState(t: Train, s: TrainState) { if (t.state !== s) { t.state = s; this.tell(t, NEW.state); } }
  size(t: Train) { return 1 + t.cars.length; }
  private head(t: Train) { return placeAt(t.motion, this.now); }
  fuelAt(t: Train, s: number) { const e = ENGINES[t.engine]; return e.fuel === 'wire' ? 1 : Math.max(0, t.fuel - effort(t.path, t.fs, s) / e.range); }
  /** What the slope it's on does to it. */
  private hill(t: Train, s: number) { const e = ENGINES[t.engine], n = Math.max(1, t.cars.length); return slow(grade(t.path, s, this.size(t)), n / e.pulls); }
  private topSpeed(t: Train, s: number) {
    const e = ENGINES[t.engine], n = Math.max(1, t.cars.length);
    const pull = n > e.pulls ? Math.sqrt(e.pulls / n) : 1;
    let ok: boolean;
    if (e.fuel === 'wire') { const i = Math.min(t.path.d.length - 1, this.indexAt(t, s)); ok = i >= 0 && this.powered.has(this.keyOf(t.path, i)); } else ok = this.fuelAt(t, s) > 1e-6;
    const smooth = this.fastAt(t.path, Math.min(t.path.d.length - 1, this.indexAt(t, s))) ? FAST : 1;
    return e.speed * boost(this.has(t.owner), 'speed') * pull * (ok ? 1 : 0.5) * this.hill(t, s) * smooth;
  }
  private has(owner: number) { return this.players.get(owner)?.has ?? []; }
  /** How much one of a player's wagons holds. */
  holds(owner: number, kind: WagonId, big?: boolean) { return holds(this.has(owner), kind, big); }
  private keyOf(p: Path, i: number) { const d = p.d[i]; return d < 4 ? going(p.n[i], d) : going(p.n[i + 1], back(d)); }
  private fastAt(p: Path, i: number) { return i >= 0 && !!this.track.edges.get(this.keyOf(p, i))?.fast; }
  /** Which square of its path a distance is in. */
  private indexAt(t: Train, s: number) {
    const c = t.path.c;
    let lo = 0, hi = c.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s + EPS) lo = m; else hi = m - 1; }
    return lo;
  }
  /** Where the front should stop at the end of this part of the way. */
  private endPoint(t: Train) {
    const end = t.path.c.at(-1)!;
    // With nowhere to go, a train at a stop stays just where it is.
    if (!t.goal) return t.here ? this.head(t) : end;
    const s = this.track.stops.get(t.goal);
    if (s && isPlatform(s)) return end - (s.length - this.size(t)) / 2;
    return s?.kind === 'depot' ? end + this.size(t) : end;
  }
  /** Plans the motion again from this moment, after anything that changes it. */
  private replan(t: Train) {
    if (t.stored) return;
    const l = this.live.get(t.id)!;
    const s = this.head(t), v = speedAt(t.motion, this.now);
    const end = t.ai >= t.path.n.length - 1;
    // One the player has stopped brakes right away.
    const brakes = !t.on && t.hold && t.state !== 'flagged' ? s + (v * v) / (2 * BRAKE) : Infinity;
    const x = Math.max(s, Math.min(brakes, end ? this.endPoint(t) : t.path.c[t.ai] - (t.ai ? GAP : 0)));
    const e = ENGINES[t.engine], n = Math.max(1, t.cars.length);
    const m: Motion = { t: this.now, s, v, a: ((e.accel * e.pulls) / (e.pulls + n * 0.6)) * this.hill(t, s) * boost(this.has(t.owner), 'accel'), b: BRAKE, m: this.topSpeed(t, s), x };
    const o = t.motion;
    // Nothing new to say if it's the same plan carried on.
    if (o.x !== m.x || o.m !== m.m || o.a !== m.a || (x > s && v === 0)) { t.motion = m; this.tell(t, NEW.motion); }
    this.plan(t, l);
  }
  /** Schedules the next moment this train needs attention. */
  private plan(t: Train, l: Live) {
    const s = this.head(t), m = t.motion;
    let mark = Infinity;
    const at = (x: number) => { if (x > s + EPS && x < mark) mark = x; };
    if (l.held.length) at(t.path.c[l.held[0].exit] + this.size(t));
    if (t.ai < t.path.n.length - 1 && !t.hold) at(this.decideAt(t));
    const e = ENGINES[t.engine];
    if (sloped(t.path)) {
      at(nextGrade(t.path, s, this.size(t)) + EPS * 4);
      // Running faster downhill can bring the moment to ask a signal up behind it. It asks straight away.
      if (t.ai < t.path.n.length - 1 && !t.hold && !l.waitOn && this.decideAt(t) <= s + EPS) at(s + 0.05);
    }
    // Where fast track starts or ends, the top speed changes.
    for (let i = this.indexAt(t, s) + 1; i < t.path.d.length && t.path.c[i] < m.x; i++) if (this.fastAt(t.path, i) !== this.fastAt(t.path, i - 1)) {
      at(t.path.c[i] + EPS);
      // Speeding up can bring the moment to ask a signal up behind it.
      if (t.ai < t.path.n.length - 1 && !t.hold && !l.waitOn && this.decideAt(t) <= s + EPS) at(s + 0.05);
      break;
    }
    if (e.fuel !== 'wire') {
      const f = this.fuelAt(t, s);
      if (f > 1e-6) at(reach(t.path, t.fs, t.fuel * e.range) + EPS * 2);
      for (const k of l.prog?.marks ?? []) at(reach(t.path, t.fs, (t.fuel - k / 100) * e.range) + EPS * 4);
    } else for (let i = this.indexAt(t, s) + 1; i < t.path.d.length && t.path.c[i] < m.x; i++) if (this.powered.has(this.keyOf(t.path, i)) !== this.powered.has(this.keyOf(t.path, i - 1))) { at(t.path.c[i] + EPS); break; }
    const when = Math.min(timeAt(m, mark), endOf(m));
    l.mver++;
    if (when > this.now || m.x - s > EPS) this.queue.push(Math.max(this.now, when), { k: 'move', id: t.id, v: l.mver });
  }
  private decideAt(t: Train) { const m = t.motion.m; return t.path.c[t.ai] - GAP - (m * m) / (2 * BRAKE) - m * AHEAD; }

  private onMove(t: Train, l: Live) {
    const s = this.head(t);
    let passed = false;
    while (l.held.length && s - this.size(t) >= t.path.c[l.held[0].exit] - EPS) {
      this.release(t, l, l.held.shift()!.block);
      passed = true;
    }
    if (passed && l.prog?.whens.length) this.look(t, l);
    if (t.ai < t.path.n.length - 1 && !t.hold && s >= this.decideAt(t) - EPS) this.extend(t, l);
    const m = t.motion;
    if (this.now >= endOf(m) - EPS && s >= m.x - EPS) {
      if (t.goal && t.ai >= t.path.n.length - 1 && s >= this.endPoint(t) - EPS) return this.arrive(t, l);
      if (l.halt) { l.halt = false; return this.run(t, l); }
      if (t.hold) { if (t.state === 'moving') this.setState(t, 'stopped'); if (l.prog?.whens.length || t.state !== 'flagged') this.settled(t, l); return; }
      if (l.waitOn) { if (t.state !== 'signal') { t.since = this.now; this.setState(t, 'signal'); this.jam(t); } if (!l.due && t.goal) this.otherWayIn(t, l, l.patience); return; }
    }
    const f = this.fuelAt(t, s);
    if (l.prog?.marks.length && l.prog.whens.length && l.prog.marks.some(k => Math.abs(f * 100 - k) < 0.02)) this.look(t, l);
    if (this.topSpeed(t, s) !== m.m) this.replan(t);
    else this.plan(t, l);
  }
  /** A held train has come to rest. If the player stopped it, say so. */
  private settled(t: Train, _l: Live) { if (!t.on && t.state !== 'flagged') this.setState(t, 'stopped'); }

  /** Asks for the next stretch of track. */
  private extend(t: Train, l: Live) {
    const p = t.path, end = p.n.length - 1;
    let moved = false;
    while (t.ai < end && !t.hold) {
      if (this.head(t) < this.decideAt(t) - EPS && moved) break;
      const want: { block: Block; exit: number }[] = [];
      let i = t.ai, more = true, clear = -1;
      while (more && i < end) {
        const e = this.track.edges.get(this.keyOf(p, i));
        if (!e?.block) { this.lost(t, l); return; }
        let j = i + 1;
        while (j < end && !this.track.hasSignal(p.n[j])) j++;
        want.push({ block: e.block, exit: j });
        // Past a chain signal, it needs somewhere beyond that the whole train fits, so that it never stops across a junction.
        if (this.track.signals.get(going(p.n[i], p.d[i]))?.kind === 'chain') clear = p.c[j];
        more = clear >= 0 && p.c[j] - clear < this.size(t);
        i = j;
      }
      const shut = want.find(w => w.block.holders.some(h => h !== t.id));
      this.unwait(l, t);
      if (shut) {
        l.waitOn = shut.block;
        shut.block.waiters.push(t.id);
        const who = shut.block.holders.find(h => h !== t.id);
        if (t.behind !== who) { t.behind = who; this.tell(t, NEW.state); }
        break;
      }
      for (const w of want) { if (!w.block.holders.includes(t.id)) this.hold(w.block, t); l.held.push(w); }
      t.ai = i;
      moved = true;
      if (t.behind) { t.behind = undefined; this.tell(t, NEW.state); }
      if (t.flag?.jam) { t.flag = undefined; this.tell(t, NEW.state); }
    }
    if (moved) { this.stay(l); if (t.state === 'signal' || t.state === 'stopped') this.setState(t, 'moving'); this.replan(t); }
  }
  private unwait(l: Live, t: Train) { if (l.waitOn) { l.waitOn.waiters = l.waitOn.waiters.filter(w => w !== t.id); l.waitOn = undefined; } }
  private hold(b: Block, t: Train) { b.holders.push(t.id); if (this.planner.remote) this.changed.add(b); }
  private release(t: Train, l: Live, b: Block) {
    if (l.held.some(h => h.block === b)) return;
    b.holders = b.holders.filter(h => h !== t.id);
    if (this.planner.remote) this.changed.add(b);
    if (!b.holders.length && b.waiters.length) this.wakeBlock(b);
  }
  private first(id: number) { const t = this.trains.get(id)!; return this.track.signals.get(going(t.path.n[t.ai], t.path.d[t.ai]))?.kind === 'priority' ? 0 : 1; }
  private wakeBlock(b: Block) {
    for (const id of [...b.waiters].sort((x, y) => this.first(x) - this.first(y) || this.trains.get(x)!.since - this.trains.get(y)!.since || x - y)) this.poke(id);
  }
  private poke(id: number) { const l = this.live.get(id); if (l) { l.mver++; this.queue.push(this.now, { k: 'move', id, v: l.mver }); } }
  /** Looks for another way after a while, if it's still waiting then. */
  private otherWayIn(t: Train, l: Live, after: number) { l.due = true; this.queue.push(this.now + after, { k: 'way', id: t.id, v: ++l.wver }); }
  /** It's moving again, so it doesn't need another way. */
  private stay(l: Live) { l.wver++; l.due = false; l.patience = PATIENCE.first; if (l.ask?.memo === 'way') l.ask = undefined; }
  private otherWay(t: Train, l: Live) {
    l.due = false;
    if (!t.on || t.hold || !t.goal || t.state !== 'signal' || !l.waitOn || l.turns >= PATIENCE.turns) return;
    const p = t.path;
    if (l.ask?.memo !== 'way') {
      const via = l.thru.filter(v => { const s = this.track.stops.get(v); return s && this.track.nodesOf(s).every(n => p.n.indexOf(n, t.ai) >= 0); });
      const goal = this.track.stops.get(t.goal), town = goal?.kind === 'platform' ? this.towns.get(goal.of!) : undefined;
      const waited = this.now - t.since;
      this.puzzle(t, l, {
        ...this.question(t, l, town?.stops ?? [t.goal], true), via,
        now: { dirs: p.d.slice(t.ai), by: PATIENCE.by * (1 + l.turns), block: l.waitOn.id, more: Math.min(PATIENCE.limit, waited * PATIENCE.second) },
      }, 'way');
      return this.otherWayIn(t, l, THINK);
    }
    let a: Answer | undefined;
    if (l.ask.version === this.track.version) { a = this.answers.get(t.id)?.(); if (!a) return this.otherWayIn(t, l, THINK); }
    l.ask = undefined;
    l.patience = Math.min(PATIENCE.most, l.patience * 2);
    if (!a?.way || a.way.from !== p.n[t.ai]) return this.otherWayIn(t, l, l.patience);
    l.turns++;
    this.move(t, { goal: a.stop! });
    const s = this.head(t);
    this.setPath(t, p.n.slice(0, t.ai + 1), p.d.slice(0, t.ai), a.way.dirs, s, p.c[0]);
    this.rehold(t, l, s);
    this.replan(t);
    this.extend(t, l);
    this.poke(t.id);
  }
  /** If trains wait on each other in a ring, they all say so. */
  private jam(t: Train) {
    const ring: Train[] = [];
    let at: Train | undefined = t;
    while (at && !ring.includes(at)) {
      ring.push(at);
      const b: Block | undefined = this.live.get(at.id)!.waitOn;
      const h: number | undefined = b?.holders.find(x => x !== at!.id);
      at = h === undefined ? undefined : this.trains.get(h);
      if (at && at.state !== 'signal') return;
    }
    if (at !== t || ring.length < 2) return;
    for (const r of ring) if (!r.flag) { r.flag = { line: r.line, msg: 'Stuck: this train and the ones around it are all waiting for each other. Lift one off the table to free them.', jam: true }; this.tell(r, NEW.state); }
    this.news.events.push({ k: 'jam', t: this.now, trains: ring.map(r => r.id) });
  }
  /** Its track went missing. Finds another way from where it can stop. */
  private lost(t: Train, l: Live) {
    const p = t.path;
    p.n.length = t.ai + 1; p.c.length = t.ai + 1; p.d.length = t.ai;
    this.move(t, { goal: 0 });
    this.tell(t, NEW.path);
    t.hold = true;
    this.replan(t);
    if (t.on && t.state !== 'flagged') this.rest(t, l, THINK);
  }

  private arrive(t: Train, l: Live) {
    const s = this.track.stops.get(t.goal);
    l.halt = false;
    if (t.state === 'flagged') { t.flag = undefined; this.setState(t, 'thinking'); }
    this.move(t, { here: s?.id ?? 0, goal: 0 });
    if (s?.kind === 'depot') this.store(t, l, s);
    if (l.prog?.whens.length) this.look(t, l, true);
    if (!t.on) return this.setState(t, t.stored ? 'stored' : 'stopped');
    this.run(t, l);
  }
  private store(t: Train, l: Live, depot: Stop) {
    this.carried(t);
    t.odo = 0;
    this.letGo(t, l);
    t.behind = undefined;
    this.move(t, { stored: true, here: depot.id });
    t.fuel = this.fuelAt(t, this.head(t));
    t.fs = 0;
    t.path = { n: [depot.node], d: [], c: [0] };
    t.ai = 0;
    t.motion = still(this.now, 0);
    this.tell(t, NEW.all);
  }
  private letGo(t: Train, l: Live) {
    this.unwait(l, t);
    const held = l.held;
    l.held = [];
    for (const h of held) this.release(t, l, h.block);
    l.mver++;
  }
  /** Trains used to be able to push. One saved while it was pushing is put the right way round, engine first, and thinks again. */
  private righted(t: Train) {
    const s = this.head(t), p = t.path, tail = Math.max(p.c[0], s - this.size(t));
    let hi = this.indexAt(t, s);
    if (p.c[hi] < s - EPS && hi < p.n.length - 1) hi++;
    const lo = this.indexAt(t, tail), n = p.n.slice(lo, hi + 1).reverse(), d = p.d.slice(lo, hi).reverse().map(back), c = [0];
    for (const x of d) c.push(c.at(-1)! + len(x));
    t.fuel = this.fuelAt(t, s);
    t.path = { n, d, c };
    t.fs = p.c[hi] - tail;
    t.odo = undefined;
    t.motion = still(this.now, t.fs);
    t.ai = n.length - 1;
    this.move(t, { goal: 0 });
    if (t.state === 'moving' || t.state === 'signal') t.state = t.on ? 'thinking' : 'stopped';
  }
  /** Joins more track on to a path, dropping what's behind the train. */
  private setPath(t: Train, n: number[], d: number[], dirs: number[], s: number, c0: number) {
    const c = [c0];
    for (const x of d) c.push(c.at(-1)! + len(x));
    // What's been burnt is settled up on the old path, since the new one forgets what's behind.
    const here = this.head(t);
    if (here > t.fs) { t.fuel = this.fuelAt(t, here); t.fs = here; }
    let at = n.at(-1)!;
    n = n.slice(); d = d.slice();
    for (const x of dirs) {
      const e = this.track.edgeAt(at, x);
      if (!e) break;
      at = step(at, x, e.a === at ? e.dz : -e.dz);
      n.push(at); d.push(x); c.push(c.at(-1)! + len(x));
    }
    let drop = 0;
    while (drop < c.length - 2 && c[drop + 1] <= s - this.size(t) + EPS) drop++;
    t.path = { n: n.slice(drop), d: d.slice(drop), c: c.slice(drop) };
    this.tell(t, NEW.path);
  }
  /** Works out from scratch which blocks a train is in, up to `to` along its path. */
  private rehold(t: Train, l: Live, to = this.head(t)) {
    const p = t.path, was = l.held, end = p.n.length - 1;
    const held: Live['held'] = [];
    let i = this.indexAt(t, Math.max(p.c[0], this.head(t) - this.size(t)));
    while (i < end && p.c[i] < to - EPS) {
      const e = this.track.edges.get(this.keyOf(p, i));
      let j = i + 1;
      while (j < end && !this.track.hasSignal(p.n[j])) j++;
      if (e?.block) held.push({ block: e.block, exit: j });
      i = j;
    }
    l.held = held;
    t.ai = held.length ? held.at(-1)!.exit : Math.min(i, end);
    for (const h of held) if (!h.block.holders.includes(t.id)) this.hold(h.block, t);
    for (const h of was) if (!held.some(x => x.block === h.block)) this.release(t, l, h.block);
    this.unwait(l, t);
  }

  /** After the track changes: blocks are worked out again, and trains whose way is gone look for another. */
  private settle() {
    this.op(['.']);
    this.planner.changed(this.ops);
    this.ops = [];
    const r = this.track.settle();
    if (!r) return;
    const ids = new Set<number>();
    for (const b of r.gone) for (const id of [...b.holders, ...b.waiters]) ids.add(id);
    for (const id of [...ids].sort((a, b) => a - b)) {
      const t = this.trains.get(id);
      if (!t || t.stored && !t.path.d.length) continue;
      const l = this.live.get(id)!;
      const far = t.motion.x;
      this.rehold(t, l, Math.max(this.head(t), Math.min(far, t.path.c.at(-1)!)));
      this.replan(t);
      this.poke(id);
    }
    for (const t of this.trains.values()) {
      const l = this.live.get(t.id)!, p = t.path;
      if (!t.stored || p.d.length)
        for (let i = t.ai; i < p.d.length; i++) {
          if (!r.nodes.has(p.n[i]) && !r.nodes.has(p.n[i + 1])) continue;
          if (!this.track.edgeAt(p.n[i], p.d[i]) || (i > 0 && !this.track.canPass(p.n[i], p.d[i]))) { this.lost(t, l); break; }
        }
      if (t.state === 'flagged' && !t.flag?.jam && t.on) this.rest(t, l, THINK);
    }
    this.power();
  }

  // ---- Routines

  private recompile(t: Train) {
    const l = this.live.get(t.id)!, p = this.players.get(t.owner)!;
    const { program, faults } = compile(t.routine, new Set(p.has));
    l.prog = program;
    if (!t.on) { t.flag = undefined; this.tell(t, NEW.state); return; }
    if (!program) return this.fail(t, l, faults[0].line, faults[0].msg);
    if (t.state === 'flagged') { t.flag = undefined; this.setState(t, 'thinking'); this.rest(t, l, THINK); }
  }
  /** Wakes the train's mind after a while. */
  private rest(t: Train, l: Live, after: number) { l.vver++; t.vm.wake = this.now + after; this.queue.push(t.vm.wake, { k: 'vm', id: t.id, v: l.vver }); }
  private fail(t: Train, l: Live, line: number, msg: string) {
    t.flag = { line, msg };
    t.line = line;
    t.hold = true;
    l.ask = undefined;
    l.memo.clear();
    l.vver++;
    this.setState(t, 'flagged');
    this.tell(t, NEW.state);
    if (!t.stored) this.replan(t);
  }
  /** Checks each `when`. One that has just become true is done as soon as it can be. */
  private look(t: Train, l: Live, arrived = false) {
    const prog = l.prog;
    if (!prog || !t.on || t.state === 'flagged') return;
    let fresh = false;
    prog.whens.forEach((w, i) => {
      let is = false;
      try { is = this.truth(this.value(t, l, w.e, true), t); } catch (e) { if (e instanceof Fail) return; throw e; }
      if (is && !t.vm.was[i] && !t.vm.todo.includes(i)) { t.vm.todo.push(i); fresh = true; }
      t.vm.was[i] = is;
    });
    t.vm.todo.sort((a, b) => a - b);
    if (!fresh || arrived || t.vm.ret >= 0) return;
    // Breaks off a journey. It'll be taken up again afterwards.
    if (t.state === 'moving' || t.state === 'signal') { this.move(t, { goal: 0 }); l.memo.clear(); this.rest(t, l, 0); t.hold = true; }
  }
  private onWake(t: Train, l: Live) {
    if (!t.on) return;
    if (t.state === 'flagged') { t.flag = undefined; this.setState(t, 'thinking'); }
    const op = l.prog?.steps[t.vm.pc]?.op;
    if (t.state === 'loading' || t.state === 'unloading') return this.handleCargo(t, l);
    if (t.state === 'waiting' && op === 'wait') return this.run(t, l, true);
    if (t.state === 'refuelling') { this.fill(t, l); return; }
    this.run(t, l);
  }

  /** Follows the routine until it reaches something that takes time. */
  private run(t: Train, l: Live, resumed = false) {
    const prog = l.prog;
    if (!prog) return this.recompile(t);
    const vm = t.vm;
    for (let n = 0; n < 400; n++) {
      if (vm.ret < 0 && vm.todo.length && !resumed) { vm.ret = vm.pc; vm.pc = prog.whens[vm.todo.shift()!].at; l.memo.clear(); vm.t0 = -1; }
      const s = prog.steps[vm.pc];
      if (t.line !== s.line) { t.line = s.line; this.tell(t, NEW.state); }
      const next = () => { vm.pc++; vm.t0 = -1; l.memo.clear(); };
      try {
        switch (s.op) {
          case 'jump': vm.pc = s.to; vm.t0 = -1; break;
          case 'back': vm.pc = vm.ret; vm.ret = -1; l.via = []; vm.t0 = -1; break;
          case 'test': if (this.truth(this.value(t, l, s.e), t)) next(); else { vm.pc = s.to; l.memo.clear(); } break;
          case 'let': vm.vars[s.name] = this.value(t, l, s.e); next(); break;
          case 'each': {
            const key = `#${vm.pc}`, all = this.listed(t, s.list), i = Number(vm.vars[key] ?? 0);
            if (i < all.length) { vm.vars[s.name] = all[i]; vm.vars[key] = i + 1; next(); }
            else { delete vm.vars[key]; vm.pc = s.to; vm.t0 = -1; l.memo.clear(); }
            break;
          }
          case 'through': l.via.push(this.nearest(t, this.stopsOf(this.value(t, l, s.e), t))); next(); break;
          case 'go': {
            const to = this.value(t, l, s.e);
            this.stopsOf(to, t);
            delete vm.vars['#gone'];
            if (!this.depart(t, l, to, s.line)) return;
            l.via = []; next(); break;
          }
          case 'refuel': {
            const p = this.value(t, l, s.e);
            const e = ENGINES[t.engine];
            if (e.fuel === 'wire') { next(); break; }
            const named = this.stopsOf(p, t).map(id => this.track.stops.get(id)!), stop = named[0];
            // A storage yard will do too, out of whatever fuel has been left there.
            const right = named.filter(x => (x.kind === 'fuel' && x.fuel === e.fuel) || (x.kind === 'yard' && x.owner === t.owner));
            if (!right.length) {
              if (stop.kind !== 'fuel') throw new Fail(`${stop.name} isn't a fuel stop.`);
              throw new Fail(`${stop.name} holds ${stop.fuel}, and this engine burns ${e.fuel}.`);
            }
            const stocked = right.filter(x => this.fuelIn(x, e.fuel) > 0);
            if (!this.depart(t, l, p, s.line, (stocked.length ? stocked : right).map(x => x.id))) return;
            this.setState(t, 'refuelling');
            return this.rest(t, l, LOAD.refuel);
          }
          case 'load': case 'unload':
            // What was to be done at a place that has gone is left too.
            if (vm.vars['#gone']) { next(); break; }
            if (vm.t0 < 0) { vm.t0 = this.now; this.canHandle(t, s.op, s.good, s.e); vm.from = this.aboard(t, s.good); }
            this.setState(t, s.op === 'load' ? 'loading' : 'unloading');
            return this.rest(t, l, LOAD.tick);
          case 'wait': {
            if (vm.vars['#gone']) { next(); break; }
            if (vm.t0 < 0) vm.t0 = this.now;
            const secs = s.until ? 0 : (s.e as { v: number }).v;
            if (s.until ? this.truth(this.value(t, l, s.e, true), t) : this.now >= vm.t0 + secs - EPS) { resumed = false; next(); break; }
            this.setState(t, t.stored ? 'stored' : 'waiting');
            t.state = 'waiting';
            return this.rest(t, l, s.until ? 1 : vm.t0 + secs - this.now);
          }
          case 'stop': vm.pc++; vm.t0 = -1; t.on = false; this.setState(t, t.stored ? 'stored' : 'stopped'); this.tell(t, NEW.state); return;
        }
      } catch (e) {
        if (e instanceof Need) return this.think(t, l, e.q, e.key);
        // Still being worked out on another thread. The train waits for it, so the world doesn't have to.
        if (e instanceof Late) { l.late = true; return this.rest(t, l, THINK); }
        if (e instanceof Halt) return this.stand(t, l);
        // Every place of that name has a train at it, or on the way. It waits for one to come free.
        if (e instanceof Full) {
          if (this.rolling(t)) { this.starts(t, l); return this.stand(t, l); }
          if (t.full !== e.name) { t.full = e.name; this.tell(t, NEW.state); }
          this.setState(t, 'waiting');
          return this.rest(t, l, 1);
        }
        if (e instanceof Gone && (s.op === 'go' || s.op === 'through' || s.op === 'refuel' || s.op === 'wait' || s.op === 'test')) {
          if (s.op === 'go') { vm.vars['#gone'] = 1; l.via = []; }
          if (s.op === 'test') { vm.pc = s.to; l.memo.clear(); } else next();
          continue;
        }
        if (e instanceof Fail) return this.fail(t, l, s.line, e.message);
        throw e;
      }
      resumed = false;
    }
    // Going through a list and finding nothing to do anywhere is no mistake. It looks again shortly.
    if (prog.steps.some(s => s.op === 'each')) { this.setState(t, 'waiting'); return this.rest(t, l, 1); }
    this.fail(t, l, t.line, vm.vars['#gone'] ? 'Every place this routine goes to has been removed.' : 'This loop does nothing that takes time.');
  }

  private rolling(t: Train) { return !t.stored && t.motion.x - this.head(t) > EPS; }
  /** Stops as soon as it can, then thinks again. */
  private stand(t: Train, l: Live) {
    const i = this.indexAt(t, l.fork);
    l.memo.clear();
    if (t.path.c[i] < this.head(t) + EPS) return this.rest(t, l, THINK);
    this.move(t, { goal: 0 });
    this.setPath(t, t.path.n.slice(0, i + 1), t.path.d.slice(0, i), [], this.head(t), t.path.c[0]);
    this.rehold(t, l, l.fork);
    l.halt = true;
    t.hold = true;
    this.replan(t);
  }
  /** Puts a question about routes to the planner, and waits a moment for the answer. */
  private think(t: Train, l: Live, q: Ask, key: string) {
    this.puzzle(t, l, q, key);
    l.late = false;
    if (t.state !== 'moving' && t.state !== 'signal') this.setState(t, 'thinking');
    this.rest(t, l, THINK);
  }
  private puzzle(t: Train, l: Live, q: Ask, key: string) {
    if (this.changed.size) this.busy();
    l.ask = { q, version: this.track.version, memo: key };
    this.answers.set(t.id, this.planner.ask(this, t.id, q));
  }
  private answers = new Map<number, () => Answer | undefined>();
  /** The answer to a question asked before, if the track is still the same. `now` is for those who can't wait for it. */
  private known(t: Train, l: Live, key: string, now = false): Answer | undefined {
    if (l.seen !== this.track.version) { l.memo.clear(); l.seen = this.track.version; }
    const a = l.ask;
    if (a?.memo === key) {
      if (a.version === this.track.version) {
        const got = this.answers.get(t.id)?.();
        if (!got) { if (now) return; throw new Late(); }
        l.memo.set(key, got);
      }
      l.ask = undefined;
      this.answers.delete(t.id);
    }
    return l.memo.get(key);
  }
  /** Blocks taken or left since other threads were last told. */
  private changed = new Set<Block>();
  /** Tells other threads which blocks are busy now: the train that has it, 0 for nobody, or -1 for more than one. */
  private busy() {
    const m = new Map<number, number>();
    for (const b of this.changed) if (this.track.blocks.get(b.id) === b) m.set(b.id, b.holders.length > 1 ? -1 : b.holders[0] ?? 0);
    this.changed.clear();
    this.planner.traffic(m);
  }
  /** The places a train could set off from: always ahead, because trains don't reverse. */
  private starts(t: Train, l: Live): Start[] {
    if (t.stored) { const s = this.track.stops.get(t.here)!; return [{ node: s.node, dir: s.dir, cost: 0, fixed: true }]; }
    const p = t.path, s = this.head(t), v = speedAt(t.motion, this.now);
    const moving = v > EPS || t.motion.x - s > EPS;
    let hi = this.indexAt(t, s);
    if (moving) {
      const need = s + (v * v) / (2 * BRAKE) + v * (THINK + 0.15);
      while (hi < t.ai && p.c[hi] < need) hi++;
      l.fork = p.c[hi];
    }
    if (!moving && p.c[hi] < s - EPS && hi < p.n.length - 1) hi++;
    // Still in the depot's doorway.
    if (!hi) return [{ node: p.n[0], dir: p.d[0], cost: 0, fixed: true }];
    return [{ node: p.n[hi], dir: p.d[hi - 1], cost: Math.max(0, p.c[hi] - s) }];
  }
  private question(t: Train, l: Live, targets: number[], path: boolean): Ask {
    return { starts: this.starts(t, l), via: path ? l.via : [], targets, length: this.size(t), wire: ENGINES[t.engine].fuel === 'wire', path, train: t.id };
  }
  /** How far each stop is by track. `now` skips the wait. */
  private distances(t: Train, l: Live, targets: number[], now = false): Map<number, number> {
    const key = 'd' + targets.join();
    let a = this.known(t, l, key, now);
    if (!a) {
      const q = this.question(t, l, targets, false);
      if (!now) throw new Need(q, key);
      a = this.track.search(q);
    }
    const m = new Map(a.found);
    if (t.here && targets.includes(t.here)) m.set(t.here, 0);
    return m;
  }

  /** Sets off for a place, or one of `only` if that's given. True when it's there already. */
  private depart(t: Train, l: Live, place: Value, _line: number, only?: number[]): boolean {
    let targets = only ?? this.stopsOf(place, t);
    if (!l.via.length && t.here && targets.includes(t.here) && !(t.motion.x - this.head(t) > EPS)) { this.found(t); return true; }
    // With more than one to choose from, it goes to the nearest that nobody else has.
    const all = targets.length;
    if (all > 1) {
      targets = targets.filter(id => !this.taken(t, id));
      if (!targets.length) throw new Full(this.nameOfPlace(place));
    }
    const key = 'p' + targets.join() + '/' + l.via.join();
    const a = this.known(t, l, key);
    if (!a) throw new Need(this.question(t, l, targets, true), key);
    if (l.late && this.rolling(t)) {
      // It has rolled on while it waited for the answer, and can't turn off there any more.
      const v = speedAt(t.motion, this.now);
      if (l.fork < this.head(t) + (v * v) / (2 * BRAKE)) { l.memo.clear(); throw new Need(this.question(t, l, targets, true), key); }
    }
    if (!a.way) {
      // The ones it can get to are taken.
      if (targets.length < all) throw new Full(this.nameOfPlace(place));
      if (this.rolling(t)) throw new Halt();
      const name = this.nameOf(place), stops = targets.map(i => this.track.stops.get(i)!);
      const most = Math.max(...stops.map(s => (isPlatform(s) ? s.length : 99)));
      if (most < this.size(t)) throw new Fail(`this train is ${this.size(t)} long. ${name}'s platform takes ${most}.`);
      if (ENGINES[t.engine].fuel !== 'wire' && this.track.joined(t.stored ? this.track.stops.get(t.here)!.node : t.path.n[this.indexAt(t, this.head(t))], stops.map(s => s.node))) throw new Fail(`it can't get to ${name} going forwards. Trains don't reverse, so lay track that loops round.`);
      throw new Fail(ENGINES[t.engine].fuel === 'wire' ? `no wired way forwards from here to ${name}.` : `no track from here to ${name}.`);
    }
    this.move(t, { here: 0 });
    t.hold = false;
    this.found(t);
    this.move(t, { goal: a.stop! });
    l.thru = l.via;
    l.turns = 0;
    this.stay(l);
    const leg = a.way;
    if (t.stored) {
      this.move(t, { stored: false });
      t.motion = still(this.now, 0);
      t.odo = 0;
      this.setPath(t, [leg.from], [], leg.dirs, 0, 0);
      t.ai = 0;
      l.held = [];
      this.tell(t, NEW.all);
      this.check(this.players.get(t.owner)!);
    } else {
      const s = this.head(t), p = t.path;
      const moving = speedAt(t.motion, this.now) > EPS || t.motion.x - s > EPS;
      let hi = moving ? this.indexAt(t, l.fork) : this.indexAt(t, s);
      if (!moving && p.c[hi] < s - EPS && hi < p.n.length - 1) hi++;
      if (p.n[hi] !== leg.from) { l.memo.clear(); throw new Need(this.question(t, l, targets, true), key); }
      const far = moving ? l.fork : s;
      this.setPath(t, p.n.slice(0, hi + 1), p.d.slice(0, hi), leg.dirs, s, p.c[0]);
      this.rehold(t, l, far);
    }
    this.setState(t, 'moving');
    this.replan(t);
    this.extend(t, l);
    this.poke(t.id);
    return false;
  }

  // ---- Readings

  /** Towns by name. Trains ask every time they set off, and towns are only ever added and keep their names. */
  private townNames = new Map<string, number>();
  private indexed = 0;
  /** The names of places that have been taken away, so that routines know to pass over them. */
  gone = new Set<string>();
  private lose(name: string) {
    this.gone.add(name.toLowerCase());
    if (this.gone.size > 500) this.gone.delete(this.gone.values().next().value!);
    this.news.gone = true;
  }
  /** Whether a name with nothing to it belonged to a place. The names things are given as they're built count too, for worlds saved before names were kept. */
  private wasRemoved(name: string) {
    const n = name.trim().toLowerCase();
    return this.gone.has(n) || /^(depot|coal stop|diesel stop|siding|yard|waypoint) \d+$| gate( \d+)?$/.test(n);
  }
  private placeNamed(name: string): { town: number } | { stop: number } | undefined {
    const n = name.trim().toLowerCase();
    if (this.indexed !== this.towns.size) { this.townNames.clear(); for (const t of this.towns.values()) { const k = t.name.toLowerCase(); if (!this.townNames.has(k)) this.townNames.set(k, t.id); } this.indexed = this.towns.size; }
    const town = this.townNames.get(n);
    if (town !== undefined) return { town };
    for (const s of this.track.stops.values()) if (s.kind !== 'platform' && s.kind !== 'substation' && s.kind !== 'decor' && s.name.toLowerCase() === n) return { stop: s.id };
  }
  private names() { return [...[...this.towns.values()].map(t => t.name), ...[...this.track.stops.values()].filter(s => s.kind !== 'platform' && s.kind !== 'decor').map(s => s.name)]; }
  private nameOf(v: Value) { return typeof v === 'object' ? ('town' in v ? this.towns.get(v.town)?.name : this.track.stops.get(v.stop)?.name) ?? 'somewhere that was removed' : String(v); }
  private found(t: Train) { if (t.full) { t.full = undefined; this.tell(t, NEW.state); } }
  private nameOfPlace(v: Value) { return typeof v === 'string' ? v : this.nameOf(v); }
  /**
   * How many trains on the track are at, or heading for, each stop. Kept as they come and go, since looking through every
   * train each time one set off was slow on big maps. So `here`, `goal` and `stored` are only changed through `move`.
   */
  private held = new Map<number, number>();
  private count(t: Train, by: 1 | -1) {
    if (t.stored) return;
    for (const id of [t.goal, t.here]) if (id) { const n = (this.held.get(id) ?? 0) + by; if (n) this.held.set(id, n); else this.held.delete(id); }
  }
  private move(t: Train, to: Partial<Pick<Train, 'here' | 'goal' | 'stored'>>) {
    this.count(t, -1);
    Object.assign(t, to);
    this.count(t, 1);
  }
  /** Whether a place for one train at a time has another train standing at it or heading for it. */
  private taken(t: Train, id: number) {
    const k = this.track.stops.get(id)?.kind;
    if (k !== 'siding' && k !== 'yard' && k !== 'fuel') return false;
    return (this.held.get(id) ?? 0) > (t.stored ? 0 : Number(t.goal === id) + Number(t.here === id));
  }
  /** Everything players have built with a name. Their own come first, and hide anyone else's of the same name. */
  private called(name: string, owner: number) {
    const n = name.trim().toLowerCase(), all = [...this.track.stops.values()].filter(s => s.kind !== 'platform' && s.kind !== 'substation' && s.name.toLowerCase() === n), own = all.filter(s => s.owner === owner);
    return (own.length ? own : all).map(s => s.id);
  }
  /** What `foreach` goes through: each name in its list, and for a name that several places share, each of them. */
  private listed(t: Train, names: string[]): Value[] {
    return names.flatMap((name): Value[] => {
      const p = this.placeNamed(name);
      if (!p && this.wasRemoved(name)) return [];
      if (p && 'town' in p) return [p];
      return this.stopsOf(name, t).map(stop => ({ stop }));
    });
  }
  private nearest(t: Train, ids: number[]) {
    if (ids.length < 2) return ids[0];
    const at = t.stored ? this.track.stops.get(t.here)!.node : t.path.n[this.indexAt(t, this.head(t))];
    const far = (id: number) => { const s = this.track.stops.get(id)!; return Math.hypot(nx(s.node) - nx(at), ny(s.node) - ny(at)); };
    return ids.reduce((a, b) => (far(b) < far(a) ? b : a));
  }
  private stopsOf(v: Value, t?: Train): number[] {
    if (typeof v === 'string') {
      const p = this.placeNamed(v);
      if (!p && this.wasRemoved(v)) throw new Gone(`${v} has gone.`);
      if (!p) throw new Fail(`there's no place called "${v}".${guess(v, this.names())}`);
      if (t && 'stop' in p) return this.called(v, t.owner);
      v = p;
    }
    if (typeof v !== 'object') throw new Fail('that isn\'t a place.');
    if ('town' in v) return this.towns.get(v.town)!.stops;
    if (!this.track.stops.has(v.stop)) throw new Gone('that place was removed.');
    return [v.stop];
  }
  private stopOf(v: Value) { return this.stopsOf(v)[0]; }
  private townOf(v: Value): Town | undefined { const s = this.track.stops.get(this.stopsOf(v)[0])!; return s.kind === 'platform' ? this.towns.get(s.of!) : undefined; }
  private truth(v: Value, t: Train): boolean {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    void t;
    throw new Fail('that isn\'t something that can be true or false.');
  }
  carries(t: Train, g: GoodId) { let n = 0; for (const c of t.cars) if (c.good === g) n += c.n; return n; }
  private fullness(t: Train) { let n = 0, room = 0; for (const c of t.cars) { n += c.n; room += this.holds(t.owner, c.kind, c.big); } return room ? (n / room) * 100 : 0; }

  /** The good a load or unload is about, while its "until" is being asked. */
  private only?: GoodId;
  private value(t: Train, l: Live, e: Expr, now = false): Value {
    switch (e.t) {
      case 'num': return e.u === 's' ? t.vm.t0 >= 0 && this.now - t.vm.t0 >= e.v - EPS : e.v;
      case 'str': return e.v;
      case 'name':
        if (e.v === 'full') {
          const g = this.only;
          // A wagon with something else in it has no room for this good either.
          return t.cars.every(c => (g && (c.kind !== GOODS[g].wagon || (c.n > 0 && c.good !== g))) || c.n >= this.holds(t.owner, c.kind, c.big));
        }
        if (e.v === 'empty') return this.aboard(t, this.only) === 0;
        if (e.v === 'cargo') return this.fullness(t);
        if (e.v === 'fuel') return this.fuelAt(t, this.head(t)) * 100;
        // Where the train is standing, unless the routine has given the word a meaning of its own.
        if (e.v === 'here' && t.vm.vars[e.v] === undefined) { const s = this.track.stops.get(t.here); return s?.kind === 'platform' ? { town: s.of! } : { stop: s?.id ?? 0 }; }
        if (t.vm.vars[e.v] === undefined) throw new Fail(`"${e.v}" hasn't been set yet.`);
        return t.vm.vars[e.v];
      case 'not': return !this.truth(this.value(t, l, e.a, now), t);
      case 'bin': {
        if (e.op === 'and') return this.truth(this.value(t, l, e.a, now), t) && this.truth(this.value(t, l, e.b, now), t);
        if (e.op === 'or') return this.truth(this.value(t, l, e.a, now), t) || this.truth(this.value(t, l, e.b, now), t);
        const a = this.value(t, l, e.a, now), b = this.value(t, l, e.b, now);
        if (e.op === '==' || e.op === '!=') {
          const place = (v: Value) => (typeof v === 'object' ? this.nameOf(v) : v);
          return (place(a) === place(b)) === (e.op === '==');
        }
        if (typeof a !== 'number' || typeof b !== 'number') throw new Fail('only numbers can be compared with < and >.');
        return e.op === '<' ? a < b : e.op === '>' ? a > b : e.op === '<=' ? a <= b : a >= b;
      }
      case 'call': {
        const good = (i: number) => {
          const v = this.value(t, l, e.args[i], now);
          return (typeof v === 'string' ? goodNamed(v) : undefined) ?? (() => { throw new Fail(e.args.length > 1 ? `${e.f} takes the place first, then the good, as in ${e.f}(spot, 'coal').` : `${e.f} needs the name of a good.`); })();
        };
        if (e.f === 'cargo') return this.carries(t, good(0));
        if (e.f === 'waiting' || e.f === 'wanted') {
          const at = this.value(t, l, e.args[0], now), g = good(1);
          // "here", between places, has nothing.
          if (typeof at === 'object' && 'stop' in at && !at.stop) return 0;
          const town = this.townOf(at);
          // Places that share a name are counted together.
          if (!town) return Math.floor(this.stopsOf(at, t).reduce((sum, id) => {
            const s = this.track.stops.get(id)!;
            if (s.kind === 'yard') return sum + (e.f === 'wanted' ? YARD.holds - (s.lots ?? []).reduce((a, x) => a + x.n, 0) : (s.lots ?? []).reduce((a, x) => a + (x.good === g ? x.n : 0), 0));
            if (s.kind === 'gate') return sum + (e.f === 'wanted' ? this.gateRoom(s, g) : 0);
            if (s.kind === 'fuel' && s.fuel === g) return sum + (e.f === 'wanted' ? FUEL_STOP.holds - (s.held ?? 0) : s.held ?? 0);
            return sum;
          }, 0));
          const f = (e.f === 'waiting' ? town.wait : town.shelf)[g];
          return !f ? 0 : e.f === 'waiting' ? Math.floor(flowAt(f, this.now)) : Math.max(0, Math.floor(f.cap - flowAt(f, this.now)));
        }
        return this.choose(t, l, e.f, e.args[0].t === 'str' ? e.args[0].v : String(this.value(t, l, e.args[0], now)), now);
      }
    }
  }
  /** Which places only matter for where people and post came from. */
  private home(t: Train, g: GoodId, town: number) { return (g === 'passengers' || g === 'mail') && t.cars.some(c => c.good === g && c.n) && t.cars.every(c => c.good !== g || c.lots.every(x => x.from === town)); }

  private choose(t: Train, l: Live, f: string, what: string, now: boolean): Value {
    const places: { v: Value; stops: number[]; score: number }[] = [];
    if ((NEAR as readonly string[]).includes(what)) {
      const burns = ENGINES[t.engine].fuel;
      for (const s of this.track.stops.values()) {
        if (s.kind !== what || (what !== 'siding' && s.owner !== t.owner && what !== 'fuel')) continue;
        if (what === 'fuel' && (s.fuel !== burns || !s.held)) continue;
        places.push({ v: { stop: s.id }, stops: [s.id], score: 0 });
      }
    } else {
      const g = goodNamed(what);
      if (!g) throw new Fail(`I don't know the good "${what}".`);
      const from = f === 'most_waiting' ? [this.makes.get(g)] : f === 'most_wanted' ? [this.wants.get(g)] : [this.makes.get(g), this.wants.get(g)];
      const ids = new Set<number>();
      for (const s of from) for (const id of s ?? []) ids.add(id);
      const loaded = this.carries(t, g) > 0;
      for (const id of [...ids].sort((a, b) => a - b)) {
        const town = this.towns.get(id)!;
        // People and post won't get off where they got on.
        if (f !== 'most_waiting' && loaded && this.home(t, g, id)) continue;
        const w = town.wait[g], s = town.shelf[g];
        const score = f === 'most_waiting' ? flowAt(w!, this.now) : f === 'most_wanted' ? 1 - flowAt(s!, this.now) / s!.cap : 0;
        places.push({ v: { town: id }, stops: town.stops, score });
      }
      if (f === 'closest') for (const s of this.track.stops.values()) if (s.kind === 'yard' && s.owner === t.owner && s.lots?.some(x => x.good === g)) places.push({ v: { stop: s.id }, stops: [s.id], score: 0 });
    }
    if ((NEAR as readonly string[]).includes(what) && what !== 'depot' && places.length > 1) {
      const free = places.filter(p => !this.taken(t, p.stops[0]));
      if (free.length) places.splice(0, places.length, ...free);
    }
    const d = this.distances(t, l, places.flatMap(p => p.stops), now);
    let best: Value | undefined, high = -1, near = Infinity;
    for (const p of places) {
      const far = Math.min(...p.stops.map(s => d.get(s) ?? Infinity));
      if (far === Infinity) continue;
      const score = Math.round(p.score * 1000) / 1000;
      if (score > high || (score === high && far < near)) [best, high, near] = [p.v, score, far];
    }
    if (best === undefined && places.length && !now && this.rolling(t)) throw new Halt();
    if (best === undefined) throw new Fail(places.length ? `no way forwards from here to anywhere with ${what}.` : `nowhere deals in ${what} yet.`);
    return best;
  }

  // ---- Cargo

  private canHandle(t: Train, op: 'load' | 'unload', good: GoodId | undefined, until: Expr) {
    const s = this.track.stops.get(t.here);
    const verb = op === 'load' ? 'load' : 'unload';
    if (!s || (s.kind !== 'platform' && s.kind !== 'yard' && !(op === 'unload' && (s.kind === 'gate' || s.kind === 'fuel')))) throw new Fail(`there's nothing to ${verb} here. Go to a station first.`);
    if (!t.cars.length) throw new Fail('this train has no wagons.');
    if (op === 'unload' && s.kind === 'yard' && (good === 'passengers' || (t.cars.some(c => c.n) && t.cars.every(c => !c.n || c.good === 'passengers')))) throw new Fail(`people won't wait in a storage yard. Take them to another town.`);
    if (good && !t.cars.some(c => c.kind === GOODS[good].wagon)) throw new Fail(`${GOODS[good].name.toLowerCase()} needs a ${WAGONS[GOODS[good].wagon].name.toLowerCase()}, and this train has none.`);
    if (op === 'load' && s.kind === 'platform' && !hasTime(until)) {
      const town = this.towns.get(s.of!)!;
      const fits = t.cars.flatMap(c => goodsFor(c.kind)).filter(g => !good || g === good);
      if (!town.closed && !fits.some(g => town.wait[g])) throw new Fail(`${town.name} makes nothing these wagons carry.`);
    }
  }
  private gateRoom(s: Stop, g: GoodId) {
    const sheet = [...this.sheets.values()].find(x => cell(x.sx, x.sy) === s.of);
    const want = sheet && this.asks(sheet).order.find(o => o[0] === g);
    return want ? Math.max(0, want[1] - (sheet.got[g] ?? 0)) : 0;
  }
  private center(t: Train): [number, number] {
    const p = t.path, i = this.indexAt(t, Math.max(p.c[0], this.head(t) - this.size(t) / 2));
    return [nx(p.n[i]) + 0.5, ny(p.n[i]) + 0.5];
  }
  private handleCargo(t: Train, l: Live) {
    const s = l.prog?.steps[t.vm.pc];
    const stop = this.track.stops.get(t.here);
    if (!s || !stop || (s.op !== 'load' && s.op !== 'unload')) return this.run(t, l);
    this.carried(t);
    const units = Math.round(LOAD.tick / LOAD.unit) * (stop.kind === 'platform' && this.towns.get(stop.of!)?.upgrades?.includes('crane') ? 2 : 1);
    let moved = 0, open = false;
    const town = stop.kind === 'platform' ? this.towns.get(stop.of!) : undefined;
    const shifted = new Map<GoodId, number>();
    if (s.op === 'load') {
      for (const c of t.cars) {
        const room = this.holds(t.owner, c.kind, c.big) - c.n;
        if (room <= 0) continue;
        const goods = c.n ? [c.good!] : goodsFor(c.kind);
        let best: GoodId | undefined, most = 1 - EPS;
        for (const g of goods) {
          if (s.good && g !== s.good) continue;
          const n = town ? (town.wait[g] ? flowAt(town.wait[g]!, this.now) : 0) : (stop.lots ?? []).reduce((a, x) => a + (x.good === g ? x.n : 0), 0);
          if (n >= most) [best, most] = [g, n + EPS];
        }
        if (!best) continue;
        const n = Math.min(room, units, Math.floor(most));
        c.good = best;
        if (town) {
          const f = town.wait[best]!;
          f.n = flowAt(f, this.now) - n;
          f.t = this.now;
          this.addLot(c, town.id, n, this.now);
        } else {
          let left = n;
          for (const lot of stop.lots!) if (lot.good === best && left) { const k = Math.min(left, lot.n); lot.n -= k; left -= k; this.addLot(c, lot.from, k, lot.t); }
          stop.lots = stop.lots!.filter(x => x.n > 0);
          this.news.stops.add(stop.id);
        }
        moved += n;
        shifted.set(best, (shifted.get(best) ?? 0) + n);
      }
    } else {
      const p = this.players.get(t.owner)!;
      let sum = 0, main: GoodId | undefined, count = 0;
      for (const c of t.cars) {
        if (!c.n || (s.good && c.good !== s.good)) continue;
        const g = c.good!;
        let budget = units;
        for (const lot of c.lots) {
          // A town with a special order up takes what it asked for even with its shelf full.
          const order = town?.orders?.find(o => o.good === g && o.till > this.now);
          const room = town ? (town.shelf[g] && !((g === 'passengers' || g === 'mail') && lot.from === town.id) ? Math.max(town.shelf[g]!.cap - flowAt(town.shelf[g]!, this.now), order ? order.n - order.got : 0) : 0)
            : stop.kind === 'gate' ? this.gateRoom(stop, g) : stop.kind === 'fuel' ? (stop.fuel === g ? FUEL_STOP.holds - (stop.held ?? 0) : 0)
            : stop.kind === 'yard' && g !== 'passengers' ? YARD.holds - (stop.lots ?? []).reduce((a, x) => a + x.n, 0) : 0;
          const n = Math.min(lot.n, budget, Math.floor(room + EPS));
          if (n <= 0) continue;
          open = true;
          lot.n -= n; c.n -= n; budget -= n; moved += n; count += n; main = g;
          shifted.set(g, (shifted.get(g) ?? 0) + n);
          if (town) {
            const f = town.shelf[g]!, spent = Math.min(n, owing(town)[g] ?? 0);
            if (spent) town.building!.got[g] = (town.building!.got[g] ?? 0) + spent;
            f.n = flowAt(f, this.now) + n - spent;
            f.cap -= spent;
            f.t = this.now;
            town.got = (town.got ?? 0) + n;
            if (!town.site && BUILDS_WITH.includes(g)) town.built = (town.built ?? 0) + n;
            if (town.closed) this.news.towns.add(town.id);
            const paid = Math.round(this.fare(g, n, lot, town) * (town.upgrades?.includes('grand') ? 1.5 : town.upgrades?.includes('hall') ? 1.25 : 1));
            sum += paid;
            this.count_(key('pay', g), paid);
            if (order) {
              const k = Math.min(n, order.n - order.got);
              order.got += k;
              order.by[p.id] = (order.by[p.id] ?? 0) + k;
              this.news.towns.add(town.id);
              if (order.got >= order.n) this.thank(town, order);
            }
          } else if (stop.kind === 'gate') {
            const sheet = [...this.sheets.values()].find(x => cell(x.sx, x.sy) === stop.of)!;
            sheet.got[g] = (sheet.got[g] ?? 0) + n;
            this.news.sheets.add(`${sheet.sx},${sheet.sy}`);
          } else if (stop.kind === 'fuel') { stop.held = (stop.held ?? 0) + n; this.news.stops.add(stop.id); }
          else {
            const same = (stop.lots ??= []).find(x => x.good === g && x.from === lot.from);
            if (same) { same.t = (same.t * same.n + lot.t * n) / (same.n + n); same.n += n; } else stop.lots.push({ good: g, from: lot.from, n, t: lot.t });
            this.news.stops.add(stop.id);
          }
          if (stop.kind !== 'yard') this.count_(key('sent', g), n);
          if (town || stop.kind === 'gate') { p.got[g] = (p.got[g] ?? 0) + n; p.moved[p.moved.length - 1] += n; }
        }
        c.lots = c.lots.filter(x => x.n > 0);
        if (!c.n) c.good = undefined;
      }
      if (sum) {
        this.earn(p, sum);
        t.made += sum;
        t.recent[t.recent.length - 1] += sum;
        this.news.events.push({ k: 'pay', t: this.now, train: t.id, player: p.id, sum, good: main!, n: count, at: this.center(t) });
      }
      if (moved && town?.closed) this.open(town);
      if (moved && town?.building) this.raised(town);
      if (moved) this.check(p);
      if (stop.kind === 'gate' && moved) this.maybeOpen([...this.sheets.values()].find(x => cell(x.sx, x.sy) === stop.of)!);
    }
    if (moved) {
      if (town) this.updateTown(town);
      this.tell(t, NEW.cargo);
      for (const [g, n] of shifted) this.news.events.push({ k: 'cargo', t: this.now, train: t.id, good: g, n, into: s.op === 'load', at: this.center(t) });
    }
    let done = false;
    // "load 'coal' until full" asks only about room for coal, whatever the other wagons hold.
    this.only = s.good;
    try { done = this.truth(this.value(t, l, s.e, true), t); } catch (e) { if (e instanceof Fail) return this.fail(t, l, s.line, e.message); throw e; }
    finally { this.only = undefined; }
    // A full shelf ends unloading too, and what's left stays aboard.
    if (done || (s.op === 'unload' && !open)) {
      t.vm.pc++;
      t.vm.t0 = -1;
      l.memo.clear();
      this.setState(t, 'thinking');
      if (l.prog?.whens.length) this.look(t, l, true);
      return this.run(t, l);
    }
    this.rest(t, l, moved ? LOAD.tick : 1);
  }
  private addLot(c: Car, from: number, n: number, at: number) {
    c.n += n;
    const same = c.lots.find(x => x.from === from);
    if (same) { same.t = (same.t * same.n + at * n) / (same.n + n); same.n += n; } else c.lots.push({ from, n, t: at });
  }
  /** What a delivery pays: further is better, and so is faster. It never pays less for being slow than the plain fare. */
  private fare(g: GoodId, n: number, lot: Lot, to: Town) {
    const from = this.towns.get(lot.from);
    if (!from) return 0;
    const far = dist(from.x, from.y, to.x, to.y), took = this.now - lot.t - far / PAY.brisk;
    const fresh = 1 + (PAY.fresh - 1) * Math.max(0, Math.min(1, 1 - took / GOODS[g].keeps));
    return (n * GOODS[g].value * far * fresh) / 10;
  }
  /** How much of a fuel there is to be had at a place. */
  private fuelIn(s: Stop, fuel: string) {
    if (s.kind === 'fuel') return s.fuel === fuel ? (s.held ?? 0) : 0;
    return (s.lots ?? []).reduce((a, x) => a + (x.good === fuel ? x.n : 0), 0);
  }
  private fill(t: Train, l: Live) {
    const s = this.track.stops.get(t.here), e = ENGINES[t.engine];
    if (s && e.fuel !== 'wire' && (s.kind === 'fuel' || s.kind === 'yard')) {
      const has = this.fuelAt(t, this.head(t));
      const want = Math.min(this.fuelIn(s, e.fuel), (1 - has) * e.tank);
      if (s.kind === 'fuel') s.held = Math.max(0, (s.held ?? 0) - want);
      else {
        let left = want;
        for (const lot of s.lots!) if (lot.good === e.fuel) { const n = Math.min(lot.n, left); lot.n -= n; left -= n; }
        s.lots = s.lots!.filter(x => x.n > 0.001);
      }
      t.fuel = Math.min(1, has + want / e.tank);
      t.fs = this.head(t);
      this.news.stops.add(s.id);
      this.tell(t, NEW.motion);
    }
    t.vm.pc++;
    t.vm.t0 = -1;
    this.setState(t, 'thinking');
    if (l.prog?.whens.length) this.look(t, l, true);
    this.run(t, l);
  }
  private maybeOpen(s: Sheet) {
    const a = this.asks(s);
    if (s.open || s.paid < a.price || a.order.some(([g, n]) => (s.got[g] ?? 0) < n)) return;
    this.unfold(s);
  }

  // ---- Orders from players

  /** Does what a player asked, or says why not. */
  command(who: number, c: Command): string | { id: number } | undefined {
    const p = this.players.get(who);
    if (!p) return 'Join first';
    const board = { track: this.track, ground: this.ground };
    const mine = (id: number) => { const t = this.trains.get(id); return t?.owner === who ? t : undefined; };
    const poor = 'Not enough money';
    switch (c.k) {
      case 'build': {
        for (const [, kind] of c.signals ?? []) if (!p.has.includes(kind)) return `${lockText(kind)} to unlock that signal`;
        const wire = c.edges.some((v, i) => i % 4 === 3 && v);
        if (wire && !p.has.includes('wire')) return `${lockText('wire')} to unlock wires`;
        const plan = planTrack(board, who, c.edges, c.signals, k => p.has.includes(k));
        if (!plan.ok) return plan.why;
        if (plan.cost > p.money) return poor;
        if (!plan.edges.length && !plan.signals.length) return;
        this.spend(p, plan.cost);
        const fresh: number[] = [];
        for (const e of plan.edges) {
          if (this.track.edges.has(e.k)) {
            if (e.wire) { this.track.setWire(e.k, true); this.op(['w', e.k, true]); }
            if (e.fast) { this.track.setFast(e.k); this.op(['e', this.track.edges.get(e.k)!]); }
            this.news.edges.add(e.k);
          } else { this.putEdge(e); fresh.push(e.k); }
        }
        for (const s of plan.signals) this.putSignal(s);
        this.remember(who, { edges: fresh, signals: plan.signals.map(s => s.at), cost: plan.cost });
        this.settle();
        if (plan.signals.length) this.check(p);
        return;
      }
      case 'signal': {
        if (!p.has.includes(c.kind)) return `${lockText(c.kind)} to unlock that signal`;
        const r = planSignal(board, who, c.at, c.kind);
        if (typeof r === 'string') return r;
        if (r.cost > p.money) return poor;
        this.spend(p, r.cost);
        this.putSignal({ at: c.at, kind: c.kind, owner: who });
        this.remember(who, { signals: [c.at], cost: r.cost });
        this.settle();
        this.check(p);
        return;
      }
      case 'stop': {
        const lock = c.kind === 'depot' ? '' : c.kind;
        if (lock && LOCKS[lock] && !p.has.includes(lock)) return `${lockText(lock)} to unlock that`;
        const look = c.kind === 'decor' ? c.look : undefined;
        if (c.kind === 'decor' && !(look && Object.hasOwn(DECOR, look))) return 'That made no sense';
        const pack = look && DECOR[look].pack;
        if (pack && !packOpen({ has: k => p.has.includes(k) }, pack)) return `${lockText(`pack_${pack}`)} to unlock that`;
        const why = planStop(board, c.kind, c.node, c.dir, look);
        if (why) return why;
        const cost = stopCost(c.kind, look);
        if (cost > p.money) return poor;
        this.spend(p, cost);
        const base = { depot: 'Depot', fuel: c.fuel === 'diesel' ? 'Diesel stop' : 'Coal stop', siding: 'Siding', yard: 'Yard', waypoint: 'Waypoint', substation: 'Substation', decor: look ? DECOR[look].name : '' }[c.kind as 'depot'];
        // Decorations have nothing to be called, since no train is ever sent to one.
        let name = '';
        if (!look) for (let i = 1; !name || this.placeNamed(name) || [...this.track.stops.values()].some(s => s.name === name); i++) name = `${base} ${i}`;
        const s: Stop = { id: this.id(), kind: c.kind, name, owner: who, node: c.node, dir: c.dir, length: 0, cost, ...(look ? { look } : {}) };
        if (c.kind === 'fuel') {
          s.fuel = c.fuel === 'diesel' ? 'diesel' : 'coal';
          s.held = [...this.track.stops.values()].some(x => x.kind === 'fuel' && x.owner === who) ? 0 : FUEL_STOP.first;
        }
        if (c.kind === 'yard') s.lots = [];
        for (const on of squaresOf(s)) this.track.cells.set(on, s.id);
        this.addStop(s);
        if (c.kind === 'depot') this.putEdge({ k: c.dir < 4 ? going(c.node, c.dir) : going(step(c.node, c.dir), back(c.dir)), a: c.dir < 4 ? c.node : step(c.node, c.dir), b: c.dir < 4 ? step(c.node, c.dir) : c.node, d: c.dir < 4 ? c.dir : back(c.dir), dz: 0, owner: who, wire: true, cost: 0 });
        this.remember(who, { stops: [s.id], cost });
        this.settle();
        if (look) this.check(p);
        return { id: s.id };
      }
      case 'terrain': {
        if (!p.has.includes('terraform')) return `${lockText('terraform')} to shape the ground`;
        const plan = planShape(board, c);
        if (!plan.ok) return plan.why;
        if (plan.cost > p.money) return poor;
        this.spend(p, plan.cost);
        const ground = plan.squares.map(([x, y, , high]): [number, number, number | null, number] => [x, y, this.shapedAt(x, y), high]);
        this.shape(plan.squares.map(([x, y, , high]) => [x, y, high]));
        this.remember(who, { ground, cost: plan.cost });
        return;
      }
      case 'remove': return this.remove(p, c.edges, c.signals, c.stops);
      case 'undo': return this.undo(p);
      case 'rename': {
        const name = c.name.replace(/['"#\n]/g, '').trim().slice(0, 24);
        if (!name) return 'It needs a name';
        if (c.what === 'train') { const t = mine(c.id); if (!t) return 'That isn’t your train'; t.name = name; this.tell(t, NEW.info); return; }
        const s = this.track.stops.get(c.id);
        if (!s || s.owner !== who || s.kind === 'decor') return 'That isn’t yours';
        // Things players built can share a name, and "go to" it picks whichever is best. Towns and gates keep theirs to themselves.
        const same = name.toLowerCase(), clash = [...this.towns.values()].some(x => x.name.toLowerCase() === same) || [...this.track.stops.values()].some(x => x !== s && x.name.toLowerCase() === same && (x.kind === 'gate' || x.kind === 'platform' || x.owner !== who));
        if (clash) return 'Something else has that name';
        // Routines that mention it follow along.
        const was = s.name;
        s.name = name;
        this.news.stops.add(s.id);
        // Others may still go by the old name, and then routines mean them.
        if (!this.called(was, who).some(i => this.track.stops.get(i)!.owner === who)) for (const t of this.trains.values()) if (t.owner === who && (t.routine.includes(`'${was}'`) || t.routine.includes(`"${was}"`))) {
          t.routine = t.routine.replaceAll(`'${was}'`, `'${name}'`).replaceAll(`"${was}"`, `"${name}"`);
          this.live.get(t.id)!.prog = compile(t.routine, new Set(p.has)).program;
          this.tell(t, NEW.info);
        }
        return;
      }
      case 'buy': {
        const s = this.track.stops.get(c.depot), e = ENGINES[c.engine];
        if (s?.kind !== 'depot' || s.owner !== who) return 'Choose one of your depots';
        if (!e || c.cars.length > MAX_WAGONS || c.cars.some(w => !WAGONS[w])) return 'That train can’t be built';
        if (LOCKS[c.engine] && !p.has.includes(c.engine)) return `${lockText(c.engine)} to unlock that engine`;
        const n = Math.max(1, Math.min(10, Math.floor(c.count ?? 1)));
        const no = c.big ? noBig(p, e.fuel) : undefined;
        if (no) return no;
        const cost = (e.cost + c.cars.reduce((a, w) => a + WAGONS[w].cost * (c.big ? 2 : 1), 0)) * n;
        const free = isFree(p, c.engine, c.cars.length, n, cost);
        if (cost > p.money && !free) return poor;
        if (!free) this.spend(p, cost);
        p.begun = true;
        this.news.players.add(who);
        let id = 0;
        for (let i = 0; i < n; i++) {
          const t = this.newTrain(who, s, c.engine, c.cars, n > 1 && c.name ? `${c.name} ${i + 1}` : c.name, c.routine ?? '', !!c.on);
          if (c.big) for (const car of t.cars) car.big = true;
          id = t.id;
        }
        this.check(p);
        return { id };
      }
      case 'edit': {
        const t = mine(c.train);
        if (!t) return 'That isn’t your train';
        if (!t.stored) return 'Bring it into a depot first';
        if (c.cars.length > MAX_WAGONS || c.cars.some(w => !WAGONS[w])) return 'That train can’t be built';
        // Wagons already on it are kept, with whatever they hold.
        const spare = t.cars.slice(), cars: Car[] = [], worth = (x: Car) => WAGONS[x.kind].cost * (x.big ? 2 : 1);
        const big = c.big ?? t.cars.some(x => x.big);
        const no = c.big && !t.cars.every(x => x.big) ? noBig(p, ENGINES[t.engine].fuel) : undefined;
        if (no) return no;
        let cost = 0;
        for (const kind of c.cars) {
          const i = spare.findIndex(x => x.kind === kind), was = i >= 0 ? spare.splice(i, 1)[0] : undefined;
          const car: Car = was ?? { kind, n: 0, lots: [] };
          if (was) cost -= worth(was);
          if (big) car.big = true; else delete car.big;
          cost += worth(car);
          cars.push(car);
        }
        // Wagons taken off, or made small again, give back part of what they cost.
        cost = Math.round(cost < 0 ? cost * PAY.refund : cost) - Math.round(spare.reduce((a, x) => a + worth(x), 0) * PAY.refund);
        if (cost > p.money) return poor;
        this.spend(p, cost);
        t.cars = cars;
        this.tell(t, NEW.info | NEW.cargo);
        return;
      }
      case 'sell': {
        const t = mine(c.train);
        if (!t) return 'That isn’t your train';
        if (!t.stored) return 'Bring it into a depot first';
        this.spend(p, -Math.round((ENGINES[t.engine].cost + t.cars.reduce((a, x) => a + WAGONS[x.kind].cost * (x.big ? 2 : 1), 0)) * PAY.refund));
        const l = this.live.get(t.id)!;
        this.letGo(t, l);
        this.count(t, -1);
        this.trains.delete(t.id);
        this.own(t.owner, -1);
        this.live.delete(t.id);
        this.news.trains.set(t.id, NEW.all);
        return;
      }
      case 'routine': {
        if (c.text.length > 8000) return 'That routine is too long';
        const list = c.trains.map(mine).filter(t => !!t);
        if (!list.length) return 'That isn’t your train';
        if (list.length > 1 && !p.has.includes('copy')) return `${lockText('copy')} to share a routine between trains`;
        for (const t of list) {
          const l = this.live.get(t.id)!;
          if (c.keep && t.on && !t.flag && l.prog && this.carryOn(t, l, c.text)) { this.tell(t, NEW.info); continue; }
          t.routine = c.text;
          this.restart(t, l);
          this.recompile(t);
          this.tell(t, NEW.info);
        }
        return;
      }
      case 'run': {
        const list = c.trains.map(mine).filter(t => !!t);
        if (!list.length) return 'That isn’t your train';
        for (const t of list) {
          const l = this.live.get(t.id)!;
          if (c.on) {
            if (t.on && !c.restart && !c.from) continue;
            t.on = true;
            t.flag = undefined;
            if (c.restart || c.from) this.restart(t, l);
            t.hold = false;
            this.recompile(t);
            if (c.from && l.prog) this.startAt(t, l, c.from);
            if (l.prog) {
              if (t.goal && !t.stored) { this.setState(t, 'moving'); this.replan(t); this.poke(t.id); } else { this.setState(t, 'thinking'); this.rest(t, l, 0); }
            }
          } else {
            t.on = false;
            t.flag = undefined;
            t.behind = undefined;
            t.hold = true;
            l.halt = false;
            l.vver++;
            l.ask = undefined;
            if (t.stored) this.setState(t, 'stored');
            else if (this.head(t) >= t.motion.x - EPS) this.setState(t, 'stopped');
            else this.replan(t);
          }
          this.tell(t, NEW.state);
        }
        return;
      }
      case 'lift': {
        const t = mine(c.train);
        if (!t) return 'That isn’t your train';
        if (t.stored) return 'It’s in a depot already';
        const at = this.center(t);
        const depots = [...this.track.stops.values()].filter(s => s.kind === 'depot' && s.owner === who).sort((a, b) => dist(nx(a.node), ny(a.node), ...at) - dist(nx(b.node), ny(b.node), ...at));
        if (!depots.length) return 'Build a depot to put it in';
        this.spend(p, Math.min(p.money, PAY.rescue));
        const l = this.live.get(t.id)!;
        t.on = false;
        t.flag = undefined;
        this.move(t, { goal: 0 });
        this.restart(t, l);
        this.store(t, l, depots[0]);
        this.setState(t, 'stored');
        this.news.events.push({ k: 'lift', t: this.now, train: t.id, at });
        return;
      }
      case 'give': {
        const s = this.sheet(c.sx, c.sy);
        if (!s || s.open) return 'That sheet is open already';
        const give = Math.min(Math.floor(c.money), Math.floor(p.money), this.asks(s).price - s.paid);
        if (!(give > 0)) return this.asks(s).price <= s.paid ? 'Its price is paid. It still needs its order' : poor;
        this.spend(p, give);
        s.paid += give;
        this.news.sheets.add(`${s.sx},${s.sy}`);
        this.maybeOpen(s);
        return;
      }
      case 'guide': if (c.signals) p.signalled = true; else p.guided = c.step; this.news.players.add(who); return;
      case 'upgrade': {
        const t = this.towns.get(c.town);
        if (!t || t.closed) return 'Nothing can be built there yet';
        if (!c.what) { t.building = undefined; this.reshelve(t); return; }
        if (!Object.hasOwn(STATION_UPGRADES, c.what)) return 'That made no sense';
        if (!p.has.includes(c.what)) return `${lockText(c.what)} first`;
        if (t.upgrades?.includes(c.what) || t.building?.what === c.what) return;
        const u = STATION_UPGRADES[c.what];
        if ((u.at === 'site') !== !!t.site) return 'That can’t be built there';
        if (u.after && !t.upgrades?.includes(u.after)) return `It needs ${u.after === 'machinery' ? '' : 'a '}${STATION_UPGRADES[u.after].name.toLowerCase()} first`;
        if (t.building) return `${t.name} is still waiting for its ${STATION_UPGRADES[t.building.what].name.toLowerCase()}`;
        t.building = { what: c.what, got: {} };
        this.reshelve(t);
        return;
      }
      case 'research': {
        const s = typeof c.what === 'string' ? station(c.what) : undefined;
        if (!s) return 'There’s nothing like that to research';
        if (owns(p.has, s)) return;
        if (p.research?.what === s.id || p.queue?.includes(s.id)) return;
        // What's being researched and what's waiting count as reached, since both will be by the time its turn comes.
        const coming = [p.research?.what, ...(p.queue ?? [])].flatMap(id => (id ? station(id)!.gives : []));
        if (!open([...p.has, ...coming], s)) return 'Reach the station before it first';
        if (p.research && (p.queue?.length ?? 0) >= QUEUE_MOST) return 'The queue is full';
        if (s.cost > p.points) return 'Not enough Prestige';
        p.points -= s.cost;
        if (p.research) (p.queue ??= []).push(s.id); else this.startResearch(p, s);
        this.news.players.add(who);
        return;
      }
      case 'unqueue': {
        const list = p.queue ?? [];
        if (!list.includes(c.what)) return;
        // Anything waiting that depended on it comes out too, and it's all paid back.
        const has = [...p.has, ...(p.research ? station(p.research.what)!.gives : [])], kept: string[] = [];
        for (const id of list) {
          const s = station(id)!;
          if (id !== c.what && open(has, s)) { kept.push(id); has.push(...s.gives); } else p.points += s.cost;
        }
        p.queue = kept;
        this.news.players.add(who);
        return;
      }
      case 'cheat':
        if (!this.cheats) return 'Cheats are off on this server';
        if (c.money) this.spend(p, -c.money);
        if (c.points) p.points += Math.floor(c.points);
        if (c.unlock) { this.give(p, EVERYTHING); for (const t of this.towns.values()) if (t.closed) this.force(t); }
        if (c.hurry && p.research) this.finishResearch(p);
        this.news.players.add(who);
        return;
    }
  }
  cheats = false;

  private putSignal(s: Signal) { this.track.setSignal(s); this.news.signals.add(s.at); this.op(['s', s]); }
  private remember(who: number, u: Undo) { let l = this.undos.get(who); if (!l) this.undos.set(who, (l = [])); l.push(u); if (l.length > 40) l.shift(); }
  /** Track a train is on, or can no longer stop short of. */
  private inUse(): Set<number> {
    const out = new Set<number>();
    for (const t of this.trains.values()) {
      if (t.stored) continue;
      const p = t.path;
      for (let i = this.indexAt(t, Math.max(p.c[0], this.head(t) - this.size(t))); i < p.d.length && p.c[i] < Math.max(t.motion.x, this.head(t)) + EPS; i++) out.add(this.keyOf(p, i));
    }
    return out;
  }
  private takeEdge(k: number) { this.track.removeEdge(k); this.news.edges.add(k); this.op(['-e', k]); }
  private takeSignal(at: number) { this.track.removeSignal(at); this.news.signals.add(at); this.op(['-s', at]); }
  private takeStop(s: Stop) {
    if (s.name && s.kind !== 'decor' && s.kind !== 'substation' && !isPlatform(s)) this.lose(s.name);
    // A train on its way there gives up on it and thinks again.
    for (const t of this.trains.values()) if (t.goal === s.id && !t.stored) {
      const l = this.live.get(t.id)!;
      this.move(t, { goal: 0 });
      t.hold = true;
      l.memo.clear();
      this.replan(t);
      if (t.on && t.state !== 'flagged') this.rest(t, l, 0);
    }
    for (const on of squaresOf(s)) this.track.cells.delete(on);
    this.track.removeStop(s.id);
    this.news.stops.add(s.id);
    this.op(['-p', s.id]);
    if (s.kind === 'depot') for (const e of this.track.adj.get(s.node) ?? []) if (e) this.takeEdge(e.k);
  }
  private remove(p: Player, edges: number[], signals: number[], stops: number[], full = false): string | undefined {
    const t = this.track, busy = this.inUse();
    const es: Edge[] = [], ss: Signal[] = [], ps: Stop[] = [];
    let why = 'There’s nothing of yours to remove here', back2 = 0;
    for (const id of stops) {
      const s = t.stops.get(id);
      if (!s || !canRemove(s, p.id)) { if (s) why = 'That isn’t yours'; continue; }
      if ([...this.trains.values()].some(x => x.here === id)) { why = 'There’s a train there'; continue; }
      if (s.kind === 'depot' && t.adj.get(s.node)?.some(e => e && busy.has(e.k))) { why = 'There’s a train there'; continue; }
      ps.push(s);
      back2 += s.cost;
    }
    const going2 = new Set<number>();
    for (const k of edges) {
      const e = t.edges.get(k);
      if (!e) continue;
      if (e.owner !== p.id) { why = e.owner < 0 ? 'That belongs to the town' : 'That’s someone else’s track'; continue; }
      if (busy.has(k)) { why = 'There’s a train on it'; continue; }
      if ([e.a, e.b].some(n => t.stopAt.get(n)?.some(s => s.kind === 'depot'))) { why = 'That’s part of the depot'; continue; }
      const held = [e.a, e.b].flatMap(n => t.stopAt.get(n) ?? []).find(s => !isPlatform(s) && !ps.includes(s) && s.owner !== p.id);
      if (held) { why = `Someone’s ${held.name} stands on it`; continue; }
      es.push(e);
      going2.add(k);
      back2 += e.cost;
    }
    // Anything that stood on the track goes with it.
    for (const e of es) for (const n of [e.a, e.b]) {
      for (const s of t.stopAt.get(n) ?? []) if (!isPlatform(s) && !ps.includes(s) && s.owner === p.id && s.kind !== 'depot') { if ([...this.trains.values()].some(x => x.here === s.id)) continue; ps.push(s); back2 += s.cost; }
      for (let d = 0; d < 8; d++) { const s = t.signals.get(going(n, d)); if (s && !ss.includes(s)) { ss.push(s); if (s.owner === p.id) back2 += COSTS.signal[s.kind]; } }
    }
    for (const at of signals) {
      const s = t.signals.get(at);
      if (!s || ss.includes(s)) continue;
      if (s.owner !== p.id) { why = 'That’s someone else’s signal'; continue; }
      ss.push(s);
      back2 += COSTS.signal[s.kind];
    }
    if (!es.length && !ss.length && !ps.length) return why;
    for (const s of ss) this.takeSignal(s.at);
    for (const s of ps) this.takeStop(s);
    for (const e of es) this.takeEdge(e.k);
    const sum = Math.round(back2 * PAY.refund);
    if (!full) { this.spend(p, -sum); if (!ps.length) this.remember(p.id, { back: { edges: es.map(e => ({ ...e, block: undefined })), signals: ss.filter(s => s.owner === p.id) }, cost: -sum }); }
    this.settle();
  }
  private undo(p: Player): string | undefined {
    const l = this.undos.get(p.id), u = l?.pop();
    if (!u) return 'Nothing to undo';
    if (u.ground) {
      // Someone may have shaped it again, or built on it. Then it stays.
      if (u.ground.some(([x, y, , set]) => this.shapedAt(x, y) !== set)) return 'The ground has changed since';
      for (const [x, y] of u.ground) { const why = held({ track: this.track, ground: this.ground }, x, y); if (why) { l!.push(u); return why; } }
      this.shape(u.ground.map(([x, y, before]) => [x, y, before]));
      this.spend(p, -u.cost);
      return;
    }
    if (u.back) {
      if (-u.cost > p.money) { l!.push(u); return 'Not enough money'; }
      const plan = planTrack({ track: this.track, ground: this.ground }, p.id, u.back.edges.flatMap(e => [e.a, e.d, e.dz, Number(e.wire) | (e.fast ? 2 : 0)]), u.back.signals.map(s => [s.at, s.kind]));
      if (!plan.ok) return plan.why;
      this.spend(p, -u.cost);
      for (const e of plan.edges) this.putEdge(e);
      for (const s of plan.signals) this.putSignal(s);
      this.settle();
      return;
    }
    const there = (u.edges ?? []).some(k => this.track.edges.has(k)) || (u.signals ?? []).some(k => this.track.signals.has(k)) || (u.stops ?? []).some(k => this.track.stops.has(k));
    if (!there) return this.undo(p);
    const busy = this.inUse();
    if ((u.edges ?? []).some(k => busy.has(k))) { l!.push(u); return 'There’s a train on it'; }
    const why = this.remove(p, u.edges ?? [], u.signals ?? [], u.stops ?? [], true);
    if (why) { l!.push(u); return why; }
    this.spend(p, -u.cost);
  }

  newTrain(owner: number, depot: Stop, engine: EngineId, cars: WagonId[], name: string | undefined, routine: string, on: boolean): Train {
    const id = this.id();
    const count = [...this.trains.values()].filter(t => t.owner === owner).length + 1;
    const t: Train = {
      id, owner, name: name?.replace(/['"#\n]/g, '').trim().slice(0, 24) || `Train ${count}`, engine, cars: cars.map(kind => ({ kind, n: 0, lots: [] })), routine, on: false, state: 'stored', here: depot.id, stored: true,
      path: { n: [depot.node], d: [], c: [0] }, motion: still(this.now, 0), fuel: 1, fs: 0, line: 0, made: 0, spent: 0, recent: [0], goal: 0, ai: 0, hold: false,
      vm: { pc: 0, ret: -1, vars: {}, was: [], todo: [], t0: -1, wake: 0 }, since: 0, odo: 0,
    };
    this.trains.set(id, t);
    this.own(owner, 1);
    const l: Live = { held: [], mver: 0, vver: 0, memo: new Map(), via: [], thru: [], fork: 0, wver: 0, patience: PATIENCE.first, turns: 0 };
    this.live.set(id, l);
    this.tell(t, NEW.all);
    if (on) { t.on = true; this.recompile(t); if (l.prog) { this.setState(t, 'thinking'); this.rest(t, l, 0); } }
    return t;
  }
  private restart(t: Train, l: Live) {
    t.vm = { pc: 0, ret: -1, vars: {}, was: [], todo: [], t0: -1, wake: 0 };
    t.line = 0;
    l.memo.clear();
    l.via = [];
    l.ask = undefined;
    l.vver++;
    if (t.goal && !t.stored) { this.move(t, { goal: 0 }); t.hold = true; this.replan(t); }
    if (t.on && t.state !== 'flagged' && !t.stored) { this.setState(t, 'thinking'); this.rest(t, l, THINK); } else if (t.on && t.state !== 'flagged') this.rest(t, l, THINK);
  }

  /** Swaps in a changed routine without losing the train's place. If the step it's on is still there it carries on with it, and if that step was changed it starts again from that line. */
  private carryOn(t: Train, l: Live, text: string): boolean {
    const old = l.prog!, program = compile(text, new Set(this.players.get(t.owner)!.has)).program;
    if (!program) return false;
    const was = t.routine.split('\n'), now = text.split('\n');
    let head = 0, tail = 0;
    while (head < was.length && head < now.length && was[head] === now[head]) head++;
    while (tail < was.length - head && tail < now.length - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
    /** Where a line of the old routine is in the new one, counting from 0. */
    const moved = (i: number) => {
      if (i < head) return i;
      if (i >= was.length - tail) return i - was.length + now.length;
      const same = now.map((s, j) => [s, j] as const).filter(([s, j]) => j >= head && j < now.length - tail && s.trim() === was[i].trim()).map(x => x[1]);
      return same.length ? same.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a)) : undefined;
    };
    const what = (s: object) => JSON.stringify(s, (k, v) => (k === 'line' || k === 'to' ? undefined : v));
    const find = (pc: number) => { const s = old.steps[pc], at = s && moved(s.line - 1); return at === undefined ? -1 : program.steps.findIndex(x => x.line === at + 1 && what(x) === what(s)); };
    const vm = t.vm, pc = find(vm.pc), from = old.steps[vm.pc]?.line ?? 1;
    t.routine = text;
    l.prog = program;
    l.memo.clear();
    if (pc < 0) {
      const at = moved(from - 1) ?? (was.length === now.length ? from - 1 : head);
      this.restart(t, l);
      this.startAt(t, l, at + 1);
      return true;
    }
    const vars: Vm['vars'] = {};
    for (const [k, v] of Object.entries(vm.vars)) if (k.startsWith('#')) { const j = find(Number(k.slice(1))); if (j >= 0) vars[`#${j}`] = v; } else vars[k] = v;
    vm.was = program.whens.map(w => { const i = old.whens.findIndex(o => what(o.e) === what(w.e)); return i >= 0 && !!vm.was[i]; });
    vm.ret = vm.ret < 0 ? -1 : Math.max(0, find(vm.ret));
    vm.todo = [];
    vm.vars = vars;
    vm.pc = pc;
    t.line = program.steps[pc].line;
    this.tell(t, NEW.state);
    return true;
  }
  /** Sends a freshly restarted routine to a line, with what the lines around it would have set up. */
  private startAt(t: Train, l: Live, line: number) {
    const steps = l.prog!.steps, at = steps.findIndex(s => s.line >= line && s.op !== 'jump' && s.op !== 'back');
    if (at <= 0) return;
    const vm = t.vm;
    const set = (name: string, v: () => Value | undefined) => {
      try { const x = v(); if (x !== undefined) vm.vars[name] = x; } catch (e) { if (!(e instanceof Fail || e instanceof Halt)) throw e; }
    };
    steps.forEach((s, i) => {
      if (i >= at) return;
      if (s.op === 'let') set(s.name, () => this.value(t, l, s.e, true));
      // Inside a list, it starts on the first of them.
      if (s.op === 'each' && at < s.to) { set(s.name, () => this.listed(t, s.list)[0]); vm.vars[`#${i}`] = 1; }
    });
    // Inside a `when`, it goes back to the top afterwards, as though that had been what it was doing.
    for (const w of l.prog!.whens) {
      const end = steps.findIndex((s, i) => i >= w.at && s.op === 'back');
      if (at >= w.at && at < end) vm.ret = end + 1;
    }
    vm.pc = at;
  }

  // ---- Watching

  /** How far through its step a train is, and whether each thing its routine asks is true right now. */
  peek(id: number): { line: number; part?: number; truths: [line: number, yes: boolean][] } | undefined {
    const t = this.trains.get(id), l = this.live.get(id);
    if (!t || !l?.prog) return;
    const prog = l.prog, truths: [number, boolean][] = [];
    const ask = (e: Expr, line: number) => {
      // Only what can be answered without looking for a way, which would change what the train does next.
      if (!pure(e) || (hasSeconds(e) && line !== t.line)) return;
      try { truths.push([line, this.truth(this.value(t, l, e, true), t)]); } catch (x) { if (!(x instanceof Fail)) throw x; }
    };
    let step: (typeof prog.steps)[number] | undefined;
    for (const s of prog.steps) {
      if (s.op === 'test' || (s.op === 'wait' && s.until)) ask(s.e, s.line);
      // (A loop's jump back shares a line with the step above it, so only the ones that take time count.)
      if (s.line === t.line && t.on && (s.op === 'wait' || s.op === 'refuel' || s.op === 'load' || s.op === 'unload')) step = s;
    }
    for (const w of prog.whens) ask(w.e, w.line);
    let part: number | undefined;
    const since = t.vm.t0 >= 0 ? this.now - t.vm.t0 : 0;
    const timed = (e: Expr): number => (e.t === 'num' && e.u === 's' ? since / Math.max(EPS, e.v) : e.t === 'bin' && e.op === 'or' ? Math.max(timed(e.a), timed(e.b)) : 0);
    if (step?.op === 'wait' && t.state === 'waiting' && !step.until && step.e.t === 'num') part = since / Math.max(EPS, step.e.v);
    else if (step?.op === 'refuel' && t.state === 'refuelling') part = 1 - (t.vm.wake - this.now) / LOAD.refuel;
    else if (step?.op === 'load' && t.state === 'loading') {
      const cars = t.cars.filter(c => !step.good || c.kind === GOODS[step.good].wagon), room = cars.reduce((a, c) => a + this.holds(t.owner, c.kind, c.big), 0);
      part = Math.max(room ? this.aboard(t, step.good) / room : 0, timed(step.e));
    } else if (step?.op === 'unload' && t.state === 'unloading') part = Math.max(t.vm.from ? 1 - this.aboard(t, step.good) / t.vm.from : 0, timed(step.e));
    return { line: t.line, ...(part === undefined ? {} : { part: Math.round(Math.max(0, Math.min(1, part)) * 100) / 100 }), truths };
  }
  private aboard(t: Train, good?: GoodId) { return t.cars.reduce((a, c) => a + (!good || c.good === good ? c.n : 0), 0); }

  // ---- Saving

  save() {
    const flat = <T,>(m: Map<unknown, T>) => [...m.values()];
    return {
      v: 1, gen: 1, gone: [...this.gone], seed: this.seed, now: this.now, nextId: this.nextId, opened: this.opened,
      sheets: flat(this.sheets), towns: flat(this.towns), players: flat(this.players),
      edges: flat(this.track.edges).map(e => [e.a, e.d, e.dz, e.owner, Number(e.wire) | (e.fast ? 2 : 0), e.cost]),
      signals: flat(this.track.signals), stops: flat(this.track.stops), cells: [...this.track.cells],
      trains: flat(this.trains).map(t => ({ ...t, motion: { ...t.motion, phases: undefined }, via: this.live.get(t.id)!.via, thru: this.live.get(t.id)!.thru })),
      undos: [...this.undos],
      past: this.past, minute: this.minute,
    };
  }
  static load(d: ReturnType<Sim['save']>, planner?: Planner): Sim {
    if (d?.v !== 1) throw new Error('This save is from another version of the game');
    d = structuredClone(d);
    // Until 0.31 everyone could climb, bridge, tunnel and place any decoration. Nobody loses that.
    if (!d.gen) for (const p of d.players) p.has = [...new Set([...(p.has ?? []), 'bridges', 'slopes', 'tunnels', 'pack_garden', 'pack_square', 'pack_evening', 'pack_fair', 'pack_country'])];
    const s = new Sim(d.seed, planner);
    s.now = d.now;
    s.nextId = d.nextId;
    s.opened = d.opened;
    // Saves from before the history was kept start it from here.
    s.past = d.past ?? newPast();
    s.gone = new Set(d.gone);
    s.minute = d.minute ?? {};
    for (const x of d.sheets) { s.sheets.set(`${x.sx},${x.sy}`, x); if (x.open) s.lay(x); }
    for (const [a, dir, dz, owner, wire, cost] of d.edges) { const e: Edge = { k: going(a, dir), a, b: step(a, dir, dz), d: dir, dz, owner, wire: !!(wire & 1), ...(wire & 2 ? { fast: true } : {}), cost }; s.track.addEdge(e); s.op(['e', e]); }
    for (const x of d.signals) { s.track.setSignal(x); s.op(['s', x]); }
    for (const x of d.stops) { s.track.addStop(x); s.op(['p', { ...x, lots: undefined }]); }
    for (const [c, v] of d.cells) s.track.cells.set(c, v);
    // Gates used to be called after a compass point.
    for (const g of d.stops) if (g.kind === 'gate' && /^(North|South|East|West) gate( \d+)?$/.test(g.name)) {
      const was = g.name;
      g.name = gateName(s.seed + cellOf(g.node), n => !!s.placeNamed(n) || d.towns.some(t => t.name === n));
      for (const t of d.trains) t.routine = t.routine.replace(new RegExp(`(['"])${was}\\1`, 'gi'), (_, q) => q + g.name + q);
    }
    const unclaimed = new Map<number, string[]>();
    for (const p of d.players) {
      p.online = false;
      p.begun ??= p.done.length > 0 || d.trains.some(t => t.owner === p.id);
      p.points ??= 0;
      p.far ??= 0;
      // Saves from when milestones had to be claimed may have some still waiting. They're handed over below.
      const old = p as Player & { waiting?: string[] };
      if (old.waiting) unclaimed.set(p.id, old.waiting);
      delete old.waiting;
      // Older saves counted milestones differently. What they unlocked stays, and the new ones are counted afresh below.
      for (const id of p.done) for (const u of OLD_UNLOCKS[id] ?? []) if (!p.has.includes(u)) p.has.push(u);
      p.done = p.done.filter(id => Object.hasOwn(MILESTONE, id));
      s.players.set(p.id, p);
    }
    for (const [k, v] of d.undos) s.undos.set(k, v);
    s.op(['.']);
    s.planner.changed(s.ops);
    s.ops = [];
    s.track.settle();
    for (const t of d.towns) { s.towns.set(t.id, t); s.setFlows(t); s.index(t); }
    for (const { via, thru, flip, legs, ...t } of d.trains as (typeof d.trains[number] & { flip?: boolean; legs?: unknown[] })[]) {
      s.trains.set(t.id, t);
      s.count(t, 1);
      s.own(t.owner, 1);
      if (!t.stored && flip) s.righted(t);
      // It was going somewhere to turn round, which it can't do any more.
      else if (!t.stored && legs?.length) { s.move(t, { goal: 0 }); t.hold = true; t.state = t.on ? 'thinking' : 'stopped'; }
      const l: Live = { held: [], mver: 0, vver: 0, memo: new Map(), via, thru: thru ?? [], fork: 0, wver: 0, patience: PATIENCE.first, turns: 0 };
      s.live.set(t.id, l);
      l.prog = compile(t.routine, new Set(s.players.get(t.owner)!.has)).program;
    }
    for (const t of s.towns.values()) s.updateTown(t);
    s.power();
    for (const t of s.trains.values()) {
      const l = s.live.get(t.id)!;
      if (!t.stored || t.path.d.length) { if (!t.stored) { s.rehold(t, l, Math.max(s.head(t), Math.min(t.motion.x, t.path.c.at(-1)!))); s.plan(t, l); s.poke(t.id); } }
      if (t.on && !['moving', 'signal'].includes(t.state)) { l.vver++; s.queue.push(Math.max(s.now, t.vm.wake || s.now), { k: 'vm', id: t.id, v: l.vver }); }
      else if (t.on && !t.goal) s.rest(t, l, THINK);
    }
    s.queue.push((Math.floor(s.now / 10) + 1) * 10, { k: 'upkeep', id: 0, v: 0 });
    s.queue.push((Math.floor(s.now / 60) + 1) * 60, { k: 'minute', id: 0, v: 0 });
    for (const p of s.players.values()) {
      for (const id of unclaimed.get(p.id) ?? []) if (Object.hasOwn(MILESTONE, id) && !p.done.includes(id)) s.award(p, id);
      s.check(p, true);
      if (p.research) s.queue.push(Math.max(s.now, p.research.till), { k: 'research', id: p.id, v: 0 });
    }
    s.news = new News();
    return s;
  }
  /** For tools and tests: whether any two trains share a block, which should never happen. */
  clashes() { return [...this.track.blocks.values()].filter(b => b.holders.length > 1); }
}
// Not errors, only ways out of a routine, and thrown so often that it's worth not noting where from.
/** Whether a question can be answered from what's lying about, without asking how far away anything is. */
function pure(e: Expr): boolean {
  if (e.t === 'not') return pure(e.a);
  if (e.t === 'bin') return pure(e.a) && pure(e.b);
  return e.t !== 'call' || e.f === 'cargo' || e.f === 'waiting' || e.f === 'wanted';
}
const hasSeconds = (e: Expr): boolean => (e.t === 'num' ? e.u === 's' : e.t === 'not' ? hasSeconds(e.a) : e.t === 'bin' ? hasSeconds(e.a) || hasSeconds(e.b) : false);
/** A wagon's room, with whatever its owner has researched. */
export const holds = (has: readonly string[], kind: WagonId, big = false) => Math.round(WAGONS[kind].holds * boost(has, 'load') * (big ? BIG : 1));
class Need { q: Ask; key: string; constructor(q: Ask, key: string) { this.q = q; this.key = key; } }
class Late {}
class Fail extends Error {}
/** A place that was there and has been taken away. A routine goes on without it. */
class Gone extends Fail {}
class Halt {}
/** What's still to be brought for whatever a town is building. */
export function owing(t: Town): Partial<Record<GoodId, number>> {
  const out: Partial<Record<GoodId, number>> = {}, b = t.building;
  if (b) for (const [g, n] of Object.entries(STATION_UPGRADES[b.what].bill) as [GoodId, number][]) if (n > (b.got[g] ?? 0)) out[g] = n - (b.got[g] ?? 0);
  return out;
}
/** How much more an upgraded industry makes. */
const output = (t: Town) => (t.upgrades?.includes('masterworks') ? 2 : t.upgrades?.includes('machinery') ? 1.5 : 1);
/** Why a player can't have larger wagons on an engine. */
function noBig(p: Player, fuel: string) {
  if (!p.has.includes('bigwagons')) return `${lockText('bigwagons')} first`;
  if (fuel === 'coal') return 'Steam engines can’t pull larger wagons';
}
class Full { name: string; constructor(name: string) { this.name = name; } }
export { TRACK, platformEnd, cellOf, nz, goingNode };
export type SaveData = ReturnType<Sim['save']>;
