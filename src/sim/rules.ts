/** What may be built, and what it costs. The server decides with these, and each screen uses the same ones to show the answer early. */
import { COSTS, DECOR, SHEET, TERRAIN, TRACK, type DecorId, type SignalKind, type StopKind } from './data.ts';
import { LOCKS } from './progress.ts';
import { back, cell, cellOf, going, goingDir, goingNode, hash, Heap, len, node, nx, ny, nz, step, turn } from './grid.ts';
import { FOREST, ROCK, WATER, type Ground } from './terrain.ts';
import { isPlatform, platformEnd, type Edge, type Signal, type Stop, type Track } from './track.ts';

export interface Board { track: Track; ground: Ground }
/** What a player has, for the things that have to be unlocked. */
export type Can = (lock: string) => boolean;
const all: Can = () => true;
export type Plan = { ok: true; cost: number; edges: Edge[]; signals: Signal[] } | { ok: false; why: string; at?: number };

export function squareCost(b: Board, n: number) {
  const x = nx(n), y = ny(n), z = nz(n), h = b.ground.high(x, y);
  if (z < h) return TRACK.tunnel;
  if (z > h) return TRACK.bridge + TRACK.step * (z - h);
  const k = b.ground.kind(x, y);
  return k === WATER ? TRACK.water : k === FOREST ? TRACK.forest : k === ROCK ? TRACK.rock : TRACK.flat;
}
export const edgeCost = (b: Board, a: number, z: number, d: number) => Math.round(((squareCost(b, a) + squareCost(b, z)) / 2) * len(d));
export const inTunnel = (g: Ground, n: number) => nz(n) < g.high(nx(n), ny(n));

/** Why track can't go at a place, if it can't. */
function badSquare(b: Board, n: number, d: number): string | undefined {
  const x = nx(n), y = ny(n), z = nz(n);
  if (!b.ground.open(x, y)) return 'That sheet is still face down';
  if (z > TRACK.top) return 'Too high';
  const h = b.ground.high(x, y);
  if (z < h && h - z < TRACK.clear) return 'A tunnel needs more hill over it';
  const o = b.track.cells.get(cellOf(n));
  if (o !== undefined) {
    const s = o > 0 ? b.track.stops.get(o) : undefined;
    if (s && isPlatform(s)) {
      const out = n === s.node ? back(s.dir) : n === platformEnd(s) ? s.dir : -1;
      if (out < 0) return 'Track joins a platform at its ends';
      if (turn(out, d) > 1) return 'Leave the platform in a straighter line';
    } else return 'There’s a building in the way';
  }
  if (b.track.stopAt.get(n)?.some(s => s.kind === 'depot') ) return 'That’s inside a depot';
}

/** Why one end of some new track needs something that hasn't been unlocked. */
function lockedSquare(b: Board, n: number, can: Can): string | undefined {
  const x = nx(n), y = ny(n), z = nz(n), h = b.ground.high(x, y);
  if (z < h && !can('tunnels')) return `${LOCKS.tunnels} to go through a hill`;
  if ((z > h || b.ground.kind(x, y) === WATER) && !can('bridges')) return `${LOCKS.bridges} to cross that`;
}
/** Which ways fast track runs out of a place, counting what's about to be laid. */
function fastOut(b: Board, fresh: Map<number, Edge>, n: number): { d: number; to: number }[] {
  const out: { d: number; to: number }[] = [];
  for (let d = 0; d < 8; d++) {
    const e = b.track.edgeAt(n, d);
    if (e && (e.fast || fresh.get(e.k)?.fast)) out.push({ d, to: e.a === n ? e.b : e.a });
  }
  for (const e of fresh.values()) {
    if (!e.fast || b.track.edges.has(e.k)) continue;
    if (e.a === n) out.push({ d: e.d, to: e.b });
    else if (e.b === n) out.push({ d: back(e.d), to: e.a });
  }
  return out;
}
/** A fast curve is wide: no piece of it may bend at both its ends. */
function tight(b: Board, fresh: Map<number, Edge>, n: number): boolean {
  const out = fastOut(b, fresh, n);
  return out.some(one => out.some(two => turn(one.d, two.d) === 3) && fastOut(b, fresh, one.to).some(on => turn(one.d, on.d) === 1));
}

/**
 * Checks some new track. `list` holds four numbers for each square laid: where from, which way, how much it climbs, and
 * what kind: 1 for wire over it, 2 for fast track, or both added.
 */
export function planTrack(b: Board, owner: number, list: number[], signals: [number, SignalKind][] = [], can: Can = all): Plan {
  const fresh = new Map<number, Edge>();
  const levels = new Map<number, number[]>();
  let cost = 0;
  const fail = (why: string, at?: number): Plan => ({ ok: false, why, at });
  if (list.length > 4 * 600) return fail('That’s a lot of track in one go');
  for (let i = 0; i + 3 < list.length; i += 4) {
    let a = list[i], d = list[i + 1], dz = list[i + 2];
    const wire = !!(list[i + 3] & 1), fast = !!(list[i + 3] & 2);
    if (fast && !can('fasttrack')) return fail(`${LOCKS.fasttrack} first`, a);
    if (nz(a) + dz < 0) return fail('Too low', a);
    let z = step(a, d, dz);
    if (d > 3) { [a, z] = [z, a]; d = back(d); dz = -dz; }
    const k = going(a, d);
    const there = b.track.edges.get(k);
    if (there) {
      if (there.dz !== dz) return fail('There’s track in the way', a);
      const stringing = wire && !there.wire, smoothing = fast && !there.fast;
      if ((stringing || smoothing) && !fresh.has(k)) { fresh.set(k, { ...there, block: undefined, wire: there.wire || wire, fast: there.fast || fast }); cost += (stringing ? TRACK.wire : 0) + (smoothing ? TRACK.fast : 0); }
      continue;
    }
    if (fresh.has(k)) continue;
    if (dz && !can('slopes')) return fail(`${LOCKS.slopes} to climb`, a);
    for (const [n, dir] of [[a, d], [z, back(d)]]) {
      const why = badSquare(b, n, dir) ?? lockedSquare(b, n, can);
      if (why) return fail(why, n);
      const c = cellOf(n);
      for (const l of [...(b.track.levels.get(c) ?? []), ...(levels.get(c) ?? [])])
        if (l !== nz(n) && Math.abs(l - nz(n)) < TRACK.clear) return fail('Too close to the track above or below', n);
      const l = levels.get(c);
      if (l) l.push(nz(n)); else levels.set(c, [nz(n)]);
      if (b.track.hasSignal(n) && b.track.degree(n) >= 2) return fail('Move the signal first', n);
    }
    const e: Edge = { k, a, b: z, d, dz, owner, wire, ...(fast ? { fast } : {}), cost: edgeCost(b, a, z, d) + (wire ? TRACK.wire : 0) + (fast ? TRACK.fast : 0) };
    for (const x of b.track.crossing(e)) if (x.dz || dz || nz(x.a) !== nz(a)) return fail('Slopes can’t cross', a);
    fresh.set(k, e);
    cost += e.cost;
  }
  for (const e of fresh.values()) if (e.fast && [e.a, e.b].some(n => tight(b, fresh, n) || fastOut(b, fresh, n).some(o => tight(b, fresh, o.to)))) return fail('Fast track needs a wider curve', e.a);
  const put: Signal[] = [];
  const count = (n: number) => {
    let c = 0;
    for (let d = 0; d < 8; d++) if (b.track.edgeAt(n, d) || fresh.has(d < 4 ? going(n, d) : -1)) c++;
    for (const e of fresh.values()) if (e.b === n && !b.track.edgeAt(n, back(e.d))) c++;
    return c;
  };
  for (const [at, kind] of signals) {
    if (b.track.signals.has(at)) continue;
    if (count(goingNode(at)) !== 2) return fail('Signals go on plain track, not junctions', goingNode(at));
    put.push({ at, kind, owner });
    cost += COSTS.signal[kind];
  }
  return { ok: true, cost, edges: [...fresh.values()], signals: put };
}

/** Checks one signal. A signal already there changes kind, or is taken away by `remove`. */
export function planSignal(b: Board, owner: number, at: number, kind: SignalKind): { cost: number } | string {
  const n = goingNode(at), t = b.track;
  if (!t.adj.has(n)) return 'Signals go beside track';
  if (t.degree(n) !== 2) return 'Signals go on plain track, not junctions';
  if (!t.edgeAt(n, goingDir(at))) return 'Point it along the track';
  if (t.insidePlatform(n)) return 'Signals go outside the platform';
  const e = t.edgeAt(n, goingDir(at))!;
  const others = t.adj.get(n)!.filter(x => x && x.owner !== owner && x.owner >= 0);
  if (others.length === 2 || (e.owner !== owner && others.length)) return 'That’s someone else’s track';
  const was = t.signals.get(at);
  if (was?.kind === kind) return 'That signal is already here';
  if (was && was.owner !== owner) return 'That’s someone else’s signal';
  return { cost: COSTS.signal[kind] - (was ? COSTS.signal[was.kind] : 0) };
}

export function stopCost(kind: StopKind, look?: DecorId): number {
  if (kind === 'decor') return DECOR[look ?? 'flowers'].cost;
  return (COSTS as unknown as Record<string, number>)[kind] ?? 0;
}
/** A square is level at any height, so a building may stand on a hill as well as anywhere. */
const flatAndFree = (b: Board, n: number): string | undefined => {
  const x = nx(n), y = ny(n);
  if (!b.ground.open(x, y)) return 'That sheet is still face down';
  if (nz(n) !== b.ground.high(x, y)) return 'It needs to sit on the ground';
  if (b.ground.kind(x, y) === WATER) return 'It needs dry ground';
  if (b.track.cells.has(cell(x, y))) return 'There’s something here already';
  if (b.track.levels.has(cell(x, y))) return 'There’s track here';
};
/** How many squares a decoration covers along x and y, facing `dir`. */
export function sizeOf(look: DecorId | undefined, dir: number): [number, number] {
  const [w, d] = (look && DECOR[look].size) || [1, 1];
  return dir & 2 ? [d, w] : [w, d];
}
/**
 * Why something that stands on ground can't have these squares, if it can't. `n` is the corner with the least x and y,
 * and every square has to be free and at its height. Anything that puts things on open ground asks here.
 */
export function squaresFree(b: Board, n: number, w = 1, d = 1): string | undefined {
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const bad = flatAndFree(b, node(nx(n) + i, ny(n) + j, nz(n))); if (bad) return bad; }
}
/** Checks a depot, fuel stop, siding, yard, waypoint or substation. `dir` is the way out, or the side to stand on. */
export function planStop(b: Board, kind: StopKind, n: number, dir: number, look?: DecorId): string | undefined {
  const x = nx(n), y = ny(n);
  if (kind === 'platform' || kind === 'gate') return 'Towns build those';
  if (kind === 'substation') return flatAndFree(b, n);
  if (kind === 'decor') {
    // Anything bigger than a square only turns by quarters.
    if (look && DECOR[look].size && dir & 1) return 'It can’t face that way';
    return squaresFree(b, n, ...sizeOf(look, dir));
  }
  if (kind === 'depot') {
    if (dir & 1) return 'It can’t face that way';
    const bad = flatAndFree(b, n);
    if (bad) return bad;
    const front = step(n, dir);
    if (b.ground.high(nx(front), ny(front)) !== nz(n)) return 'The doors need level ground in front';
    return badSquare(b, front, back(dir)) ?? (b.track.hasSignal(front) ? 'Move the signal first' : undefined)
      ?? ((b.track.levels.get(cellOf(front)) ?? []).some(z => z !== nz(n) && Math.abs(z - nz(n)) < TRACK.clear) ? 'The doors need open ground in front' : undefined);
  }
  if (!b.track.adj.has(n)) return 'Place it on track';
  if (b.track.cells.has(cellOf(n))) return 'There’s something here already';
  if (b.track.stopAt.has(n)) return 'There’s something here already';
  if (b.track.degree(n) > 2) return 'Place it on plain track, not a junction';
  if (kind === 'waypoint') return;
  if (nz(n) !== b.ground.high(x, y)) return 'It needs track on the ground';
  const s = step(n, dir);
  if (b.ground.high(nx(s), ny(s)) !== nz(n)) return 'It needs level ground beside the track';
  if (b.track.cells.has(cellOf(s)) || b.track.levels.has(cellOf(s))) return 'It needs a free square beside the track';
  if (!b.ground.open(nx(s), ny(s)) || b.ground.kind(nx(s), ny(s)) === WATER) return 'It needs dry ground beside the track';
}
/** The square a stop's building stands on, if it has one. */
export const standsOn = (s: { kind: StopKind; node: number; dir: number }) =>
  s.kind === 'waypoint' || s.kind === 'platform' || s.kind === 'gate' ? undefined
    : s.kind === 'depot' || s.kind === 'substation' || s.kind === 'decor' ? cellOf(s.node) : cellOf(step(s.node, s.dir));
/** Every square a stop's building covers. Big decorations have several, starting from their corner. */
export function squaresOf(s: { kind: StopKind; node: number; dir: number; look?: DecorId }): number[] {
  const first = standsOn(s);
  if (first === undefined) return [];
  const [w, d] = sizeOf(s.kind === 'decor' ? s.look : undefined, s.dir), out: number[] = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push(cell(nx(s.node) + i, ny(s.node) + j));
  return w * d > 1 ? out : [first];
}

export type Shaping = 'up' | 'down' | 'level';
export interface Area { x: number; y: number; w: number; h: number; how: Shaping; /** The height to level to. */ to?: number }
export type Shape = { ok: true; cost: number; squares: [x: number, y: number, was: number, high: number][] } | { ok: false; why: string; at?: [number, number] };
/** Why a square of ground has to stay as it is, if it does. Nothing that stands on it or runs through it is ever disturbed. */
export function held(b: Board, x: number, y: number): string | undefined {
  if (!b.ground.open(x, y)) return 'That sheet is still face down';
  const S = SHEET.size, i = ((x % S) + S) % S, j = ((y % S) + S) % S;
  // Hills are cut out sheet by sheet, so they stop short of the edges.
  if (!i || !j || i === S - 1 || j === S - 1) return 'That’s the edge of the sheet';
  const o = b.track.cells.get(cell(x, y));
  if (o !== undefined) return o < 0 ? 'There’s a town there' : 'There’s a building there';
  if (b.track.levels.has(cell(x, y))) return 'There’s track there';
}
/**
 * Checks some shaping of the ground: up or down a step, or level with a height. Squares that would stay as they are cost
 * nothing and don't matter. Water that's raised or levelled is filled in.
 */
export function planShape(b: Board, a: Area): Shape {
  if (a.w < 1 || a.h < 1 || a.w > TERRAIN.most || a.h > TERRAIN.most) return { ok: false, why: 'That’s too much ground in one go' };
  const squares: (Shape & { ok: true })['squares'] = [];
  let cost = 0;
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    const was = b.ground.high(x, y), wet = b.ground.kind(x, y) === WATER;
    const high = a.how === 'level' ? a.to ?? 0 : a.how === 'up' ? (wet ? 0 : Math.min(TRACK.top, was + 1)) : Math.max(0, was - 1);
    const fills = wet && a.how !== 'down';
    if (b.ground.open(x, y) && high === was && !fills) continue;
    const why = held(b, x, y);
    if (why) return { ok: false, why, at: [x, y] };
    squares.push([x, y, was, high]);
    cost += Math.abs(high - was) * TERRAIN.step + (fills ? TERRAIN.fill : 0);
  }
  if (!squares.length) return { ok: false, why: a.how === 'up' ? 'That’s as high as it goes' : a.how === 'down' ? 'It can’t go any lower' : 'It’s level already' };
  return { ok: true, cost, squares };
}

export const lockText = (what: string) => LOCKS[what] ?? '';

/**
 * Finds a good way to lay track between two places: cheap, smooth, and going under hills and over water by itself.
 * `up` is how high the far end should be. Existing track is free to follow, unless it should keep
 * `apart`. Gives a list for `planTrack`.
 */
export function findWay(b: Board, from: number, to: [number, number], up: number, wire = false, heading = -1, apart = false, can: Can = all, fast = false): number[] | undefined {
  const [tx, ty] = to;
  const ends = b.track.levels.get(cell(tx, ty));
  const goal = ends?.length && !ends.includes(up) ? ends[0] : up;
  if (nx(from) === tx && ny(from) === ty) return [];
  const heap = new Heap<number>();
  const cost = new Map<number, number>(), prev = new Map<number, number>(), closed = new Set<number>();
  const least = TRACK.flat;
  const guess = (n: number) => {
    const ax = Math.abs(nx(n) - tx), ay = Math.abs(ny(n) - ty);
    return (Math.max(ax, ay) + 0.4142 * Math.min(ax, ay)) * least;
  };
  const free = new Map<number, number>();
  const price = (n: number, d: number) => {
    const g = going(n, d);
    let p = free.get(g);
    if (p === undefined) {
      p = squareCost(b, n);
      if (badSquare(b, n, d) || lockedSquare(b, n, can)) p = Infinity;
      else {
        const ls = b.track.levels.get(cellOf(n));
        if (ls) for (const l of ls) if (l !== nz(n) && Math.abs(l - nz(n)) < TRACK.clear) p = Infinity;
      }
      free.set(g, p);
    }
    return p;
  };
  const push = (g: number, c: number, p: number, n: number) => {
    if (c >= (cost.get(g) ?? Infinity)) return;
    cost.set(g, c);
    prev.set(g, p);
    heap.push(c + guess(n) * (apart ? 1.6 : 1.05), g);
  };
  // A state is a place and the way it was entered.
  const out = b.track.adj.get(from);
  const open = [0, 1, 2, 3, 4, 5, 6, 7].filter(d => {
    if (heading >= 0) return turn(d, heading) <= 1;
    // Carry on from the end of a line, or branch off smoothly.
    if (!out || !out.some(Boolean)) return true;
    return out.some((e, i) => e && turn(back(i), d) <= 1);
  });
  const crosses = (a: number, d: number, dz: number) => {
    const e = d > 3 ? { a: step(a, d, dz), d: back(d), dz: -dz } : { a, d, dz };
    return b.track.crossing(e).some(x => x.dz || dz || nz(x.a) !== nz(e.a));
  };
  let tries = 0;
  const expand = (n: number, dirs: number[], c: number, g: number, last: number) => {
    for (const d of dirs)
      for (let dz = -1; dz <= 1; dz++) {
        const z = nz(n) + dz;
        if (z < 0 || z > TRACK.top || (dz && !can('slopes'))) continue;
        const m = step(n, d, dz);
        const e = b.track.edgeAt(n, d);
        let add: number;
        if (e) {
          if (apart || (e.a === n ? e.dz : -e.dz) !== dz) continue;
          add = 0.5;
        } else {
          const p = price(n, d) + price(m, back(d));
          if (p === Infinity || crosses(n, d, dz)) continue;
          // Kept apart, it may only cross other lines squarely, and never curves on to them.
          if (apart && ((b.track.adj.has(m) && !(nx(m) === tx && ny(m) === ty) && b.track.adj.get(m)!.some((x, i) => x && turn(i, d) !== 2)) || (n !== from && b.track.adj.has(n) && last !== d))) continue;
          if (b.track.hasSignal(m) || (b.track.hasSignal(n) && n !== from)) continue;
          add = (p / 2) * len(d) + (b.track.adj.has(m) && !(nx(m) === tx && ny(m) === ty) ? 10 : 0);
        }
        add += last >= 0 && last !== d ? 3 : 0;
        push(going(m, d), c + add + Math.abs(dz) * 2, g, m);
      }
  };
  expand(from, open, 0, -1, heading);
  const trace = (g: number) => {
    const list: number[] = [];
    for (let k = g; k !== -1; k = prev.get(k)!) {
      const dir = goingDir(k), m = goingNode(k), p = prev.get(k)!, was = p === -1 ? from : goingNode(p);
      list.unshift(was, dir, nz(m) - nz(was), (wire ? 1 : 0) | (fast ? 2 : 0));
    }
    return list;
  };
  // Where the line ends on other track, a train should be able to carry on along it. Meeting it square on is a last resort.
  let square: number[] | undefined, most = 60000;
  while (heap.size && tries++ < most) {
    const g = heap.pop()!;
    if (closed.has(g)) continue;
    closed.add(g);
    const n = goingNode(g), d = goingDir(g);
    if (nx(n) === tx && ny(n) === ty && nz(n) === goal) {
      // Running through a platform to its far end adds nothing, so look for a way in from outside first.
      if (meets(b, n, d) && !(prev.get(g) !== -1 && b.track.edgeAt(n, back(d)))) return trace(g);
      if (!square) { square = trace(g); most = tries + 12000; }
      continue;
    }
    // Fast track goes straight for a square after each bend.
    const before = prev.get(g)!, bent = fast && (before === -1 ? heading >= 0 && heading !== d : goingDir(before) !== d);
    expand(n, bent ? [d] : [d, (d + 1) & 7, (d - 1) & 7], cost.get(g)!, g, d);
  }
  return square;
}
/** Whether a train arriving somewhere, going that way, could carry on along the track that's there. */
export function meets(b: Board, n: number, d: number) {
  const l = b.track.adj.get(n);
  // The track it arrives by may be there already.
  return !l?.some(Boolean) || l.some((e, i) => e && i !== back(d) && turn(i, d) <= 1) || !l.some((e, i) => e && i !== back(d));
}
export { hash };
