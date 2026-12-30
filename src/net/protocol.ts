/** What a server and a screen say to each other. The same messages go over a socket, or to a worker in the same page. */
import type { Bucket, Past } from '../sim/history.ts';
import type { GameEvent, Command, Player, Town, Train, Path } from '../sim/sim.ts';
import type { Sheet } from '../sim/world.ts';
import type { Edge, Signal, Stop } from '../sim/track.ts';
import type { Motion } from '../sim/motion.ts';
import { len, step } from '../sim/grid.ts';
import type { EngineId, GoodId } from '../sim/data.ts';

export const PROTOCOL = 2;

export type WireEdge = [k: number, owner: number, dz: number, wire: number, cost: number];
/** A path as where it begins and a letter for each square after that. */
export interface WirePath { n: number; c: number; d: string }
export interface WireTrain {
  id: number;
  i?: { owner: number; name: string; engine: EngineId; cars: string[]; routine: string };
  p?: WirePath;
  m?: [t: number, s: number, v: number, a: number, b: number, m: number, x: number, fuel: number, fs: number, stored: number];
  g?: [GoodId | '', number][];
  s?: { on: boolean; state: Train['state']; here: number; line: number; flag?: Train['flag']; /** The train it's waiting for. */ behind?: number; full?: string; made: number; spent: number; recent: number };
}
export type WireSheet = Pick<Sheet, 'sx' | 'sy' | 'open' | 'biome' | 'paid' | 'got' | 'clear' | 'hint' | 'shaped' | 'land'> & { price: number; order: [GoodId, number][] };
export interface Delta {
  /** The moment all of this is true. */
  t: number;
  edges?: WireEdge[];
  noEdges?: number[];
  signals?: Signal[];
  noSignals?: number[];
  stops?: Stop[];
  noStops?: number[];
  towns?: Town[];
  sheets?: WireSheet[];
  players?: Player[];
  /** The whole history, for someone arriving, and then each minute as it ends. */
  past?: Past;
  minutes?: Bucket[];
  /** Names of places that have been taken away. */
  gone?: string[];
  trains?: WireTrain[];
  noTrains?: number[];
  powered?: number[];
  events?: GameEvent[];
}
export type ToServer =
  | { k: 'hello'; protocol: number; token: string; name: string; livery?: number; password?: string }
  | { k: 'do'; seq: number; c: Command }
  | { k: 'cursor'; x: number; y: number }
  | { k: 'ping'; x: number; y: number }
  | { k: 'chat'; text: string }
  /** Only a player on the same machine may change these. */
  | { k: 'rate'; hz: number }
  | { k: 'save' }
  | { k: 'pause'; on: boolean }
  | { k: 'guests'; cheats: boolean }
  /** Which train's routine is being looked at, or 0 for none. */
  | { k: 'watch'; train: number };
export type ToClient =
  | { k: 'welcome'; you: number; hz: number; seed: number; opened: number; cheats: boolean; world: string; state: Delta }
  | { k: 'refused'; why: string }
  | { k: 'tick'; d: Delta; done?: [seq: number, why: string | 0, id?: number][] }
  | { k: 'cursors'; l: [who: number, x: number, y: number][] }
  | { k: 'ping'; who: number; x: number; y: number }
  | { k: 'chat'; who: number; text: string }
  | { k: 'rate'; hz: number }
  | { k: 'saved'; data: unknown }
  /** The host let you use cheats, or stopped. */
  | { k: 'cheats'; on: boolean }
  /** How far through its step the watched train is, and which of its questions are true. */
  | { k: 'watched'; train: number; line: number; part?: number; truths: [line: number, yes: boolean][] };

export function packPath(p: Path): WirePath {
  let d = '';
  for (let i = 0; i < p.d.length; i++) d += String.fromCharCode(48 + p.d[i] + 8 * (p.n[i + 1] - step(p.n[i], p.d[i]) + 1));
  return { n: p.n[0], c: p.c[0], d };
}
export function unpackPath(w: WirePath): Path {
  const out: Path = { n: [w.n], c: [w.c], d: [] };
  let n = w.n, c = w.c;
  for (let i = 0; i < w.d.length; i++) {
    const v = w.d.charCodeAt(i) - 48, d = v & 7;
    n = step(n, d, (v >> 3) - 1);
    c += len(d);
    out.n.push(n); out.c.push(c); out.d.push(d);
  }
  return out;
}
export const packEdge = (e: Edge): WireEdge => [e.k, e.owner, e.dz, Number(e.wire) | (e.fast ? 2 : 0), e.cost];
export function unpackEdge([k, owner, dz, wire, cost]: WireEdge): Edge {
  const a = Math.floor(k / 8), d = k % 8;
  return { k, a, b: step(a, d, dz), d, dz, owner, wire: !!(wire & 1), ...(wire & 2 ? { fast: true } : {}), cost };
}
export const unpackMotion = (m: NonNullable<WireTrain['m']>): Motion => ({ t: m[0], s: m[1], v: m[2], a: m[3], b: m[4], m: m[5], x: m[6] });

// ---- Checking what comes in. Nothing a player sends is trusted to be the right shape.
const num = (v: unknown, lo = -1e15, hi = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v: unknown, lo = 0, hi = 2 ** 53): v is number => num(v, lo, hi) && Number.isInteger(v);
const ints = (v: unknown, max: number): v is number[] => Array.isArray(v) && v.length <= max && v.every(x => int(x, -1));
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const strs = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every(x => str(x, 20));
const KINDS = ['block', 'chain', 'priority'];
/** One of something's own names, and never one it was born with, such as "constructor". */
export function goodCommand(c: any): c is Command {
  if (!c || typeof c !== 'object') return false;
  switch (c.k) {
    case 'build':
      return ints(c.edges, 2400) && c.edges.length % 4 === 0 && c.edges.every((v: number, i: number) => (i % 4 === 0 ? int(v, 0, 2 ** 33) : i % 4 === 1 ? int(v, 0, 7) : i % 4 === 2 ? int(v, -1, 1) : int(v, 0, 3)))
        && (c.signals === undefined || (Array.isArray(c.signals) && c.signals.length <= 600 && c.signals.every((s: any) => Array.isArray(s) && int(s[0]) && KINDS.includes(s[1]))));
    case 'remove': return ints(c.edges, 4000) && ints(c.signals, 4000) && ints(c.stops, 400);
    case 'signal': return int(c.at) && KINDS.includes(c.kind);
    case 'stop': return ['depot', 'fuel', 'siding', 'yard', 'waypoint', 'substation', 'decor'].includes(c.kind) && int(c.node, 0, 2 ** 33) && int(c.dir, 0, 7) && (c.fuel === undefined || c.fuel === 'coal' || c.fuel === 'diesel') && (c.look === undefined || str(c.look, 12));
    case 'rename': return (c.what === 'stop' || c.what === 'train') && int(c.id) && str(c.name, 60);
    case 'undo': return true;
    case 'terrain': return int(c.x, -1e5, 1e5) && int(c.y, -1e5, 1e5) && int(c.w, 1, 64) && int(c.h, 1, 64) && ['up', 'down', 'level'].includes(c.how) && (c.to === undefined || int(c.to, 0, 6));
    case 'buy': return int(c.depot) && str(c.engine, 12) && strs(c.cars, 20) && (c.name === undefined || str(c.name, 60)) && (c.routine === undefined || str(c.routine, 8000)) && (c.count === undefined || int(c.count, 1, 10)) && (c.big === undefined || typeof c.big === 'boolean');
    case 'edit': return int(c.train) && strs(c.cars, 20) && (c.big === undefined || typeof c.big === 'boolean');
    case 'upgrade': return int(c.town) && str(c.what, 12);
    case 'sell': case 'lift': return int(c.train);
    case 'routine': return ints(c.trains, 3000) && str(c.text, 8001);
    case 'run': return ints(c.trains, 3000) && typeof c.on === 'boolean';
    case 'give': return int(c.sx, -200, 200) && int(c.sy, -200, 200) && num(c.money, 0, 1e12);
    case 'guide': return int(c.step, 0, 100) && (c.signals === undefined || typeof c.signals === 'boolean');
    case 'research': case 'unqueue': return str(c.what, 20);
    case 'cheat': return (c.money === undefined || num(c.money, 0, 1e9)) && (c.points === undefined || num(c.points, 0, 1e6)) && (c.hurry === undefined || typeof c.hurry === 'boolean');
  }
  return false;
}
export const tidyName = (s: unknown) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20) : '') || 'Player';
