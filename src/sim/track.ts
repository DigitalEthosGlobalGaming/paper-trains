import type { SignalKind, StopKind, DecorId } from './data.ts';
import { back, cell, cellOf, going, goingDir, goingNode, Heap, len, node, nx, ny, nz, step, turn } from './grid.ts';

/** Track belonging to a town, which nobody can change. */
export const TOWN_OWNED = -1;
/** Whether a player may take a stop away: their own, and any decoration a town has put up. */
export const canRemove = (s: { owner: number; kind: string }, player: number) => s.owner === player || (s.owner === TOWN_OWNED && s.kind === 'decor');

export interface Edge {
  /** `going(a, d)`. Its name everywhere. */
  k: number;
  a: number;
  b: number;
  /** 0 to 3: the way from a to b. */
  d: number;
  /** Steps it climbs from a to b. */
  dz: number;
  owner: number;
  wire: boolean;
  /** Wide, smooth curves, and trains go faster on it. */
  fast?: boolean;
  /** What was paid, for refunds. */
  cost: number;
  block?: Block;
}
export interface Signal { at: number; kind: SignalKind; owner: number }
/** Somewhere a train can stop. A platform has two ends. Everything else is one place on the track. */
export interface Stop {
  id: number;
  kind: StopKind;
  name: string;
  owner: number;
  /** One end of a platform, or the place itself. */
  node: number;
  /** Which way the platform runs from `node`, which way out of a depot, or which side the building stands on. */
  dir: number;
  /** Longest train a platform takes. */
  length: number;
  /** The town or the sheet it belongs to. */
  of?: number;
  cost: number;
  /** For a decoration: which one. */
  look?: DecorId;
  /** For a fuel stop: what it holds, and how much. */
  fuel?: 'coal' | 'diesel';
  held?: number;
  /** For a yard. */
  lots?: { good: string; from: number; n: number; t: number }[];
}
export interface Block {
  id: number;
  edges: Edge[];
  /** Trains that are in it or have it reserved. More than one only when a signal was taken away under them. */
  holders: number[];
  waiters: number[];
}
export interface Seg { to: number; dir: number; len: number; dirs: number[]; blocks: Block[]; wired: boolean; platform: number }
/** Where a way starts, and which way it goes at each square. */
export interface Way { from: number; dirs: number[] }
export interface Start { node: number; dir: number; cost: number; /** Leaving a depot, so the only way is `dir`. */ fixed?: boolean }
export interface Ask {
  starts: Start[];
  /** Waypoints to go through first. */
  via: number[];
  /** Stops to look for. */
  targets: number[];
  length: number;
  wire: boolean;
  /** Give the way to the nearest, as well as how far they all are. */
  path: boolean;
  /** Who's asking. Its own blocks aren't in its way. */
  train: number;
  /** The way it's on, if it's waiting on it and would only leave it for one that's better by `by`. */
  now?: { dirs: number[]; by: number; /** The block that's holding it up, and how much that should count for. */ block: number; more: number };
}
/** No way at all, when a train asked for a better one, means that it should stay on the one it has. */
export interface Answer { found: [stop: number, distance: number][]; start: number; way?: Way; stop?: number }
/** A train in the way this far off counts for half as much as one close by, because it'll probably have gone. */
const FADE = 60;

export const platformEnd = (s: Stop) => node(nx(s.node) + s.length * [1, 0, 0, 0, -1][s.dir], ny(s.node) + (s.dir === 2 ? s.length : 0), nz(s.node));
export const isPlatform = (s: Stop) => s.kind === 'platform' || s.kind === 'gate';

/** All the track in the world, and everything on it. The server and every screen each keep one of these. */
export class Track {
  edges = new Map<number, Edge>();
  adj = new Map<number, (Edge | undefined)[]>();
  signals = new Map<number, Signal>();
  stops = new Map<number, Stop>();
  /** Squares with something standing on them. The number is a stop, or minus one more than a town. */
  cells = new Map<number, number>();
  /** Heights that have track at each square. */
  levels = new Map<number, number[]>();
  stopAt = new Map<number, Stop[]>();
  blocks = new Map<number, Block>();
  version = 0;
  private nextBlock = 1;
  private segs = new Map<number, Seg | null>();
  private segsAt = new Map<number, Set<number>>();
  private touched = new Set<number>();

  edgeAt(n: number, d: number) { return this.adj.get(n)?.[d]; }
  degree(n: number) { let c = 0; const a = this.adj.get(n); if (a) for (const e of a) if (e) c++; return c; }
  hasSignal(n: number) { return this.signalled.has(n); }
  private signalled = new Map<number, number>();
  /** How many signals and decorations each owner has standing. */
  signalsOf = new Map<number, number>(); decorOf = new Map<number, number>();
  private counted(of: Map<number, number>, owner: number, by: 1 | -1) { of.set(owner, (of.get(owner) ?? 0) + by); }
  /** Whether a train may leave `n` in direction `d`: a signal on one side only makes track one-way. */
  canPass(n: number, d: number) { return !this.signalled.has(n) || this.signals.has(going(n, d)); }

  addEdge(e: Edge) {
    this.edges.set(e.k, e);
    for (const [n, d] of [[e.a, e.d], [e.b, back(e.d)]]) {
      let a = this.adj.get(n);
      if (!a) {
        this.adj.set(n, (a = new Array(8).fill(undefined)));
        const c = cellOf(n), l = this.levels.get(c);
        if (l) l.push(nz(n)); else this.levels.set(c, [nz(n)]);
      }
      a[d] = e;
      this.touched.add(n);
    }
  }
  removeEdge(k: number) {
    const e = this.edges.get(k);
    if (!e) return;
    this.edges.delete(k);
    for (const [n, d] of [[e.a, e.d], [e.b, back(e.d)]]) {
      const a = this.adj.get(n)!;
      a[d] = undefined;
      this.touched.add(n);
      if (a.every(x => !x)) {
        this.adj.delete(n);
        const c = cellOf(n), l = this.levels.get(c)!.filter(z => z !== nz(n));
        if (l.length) this.levels.set(c, l); else this.levels.delete(c);
      }
    }
    if (e.block) this.orphans.add(e.block);
    // What it crossed may no longer be joined through it.
    for (const x of this.crossing(e)) { this.touched.add(x.a); }
  }
  setWire(k: number, on: boolean) {
    const e = this.edges.get(k);
    if (e) { e.wire = on; this.touched.add(e.a); this.touched.add(e.b); }
  }
  setFast(k: number) {
    const e = this.edges.get(k);
    if (e) { e.fast = true; this.touched.add(e.a); this.touched.add(e.b); }
  }
  setSignal(s: Signal) {
    const n = goingNode(s.at);
    const was = this.signals.get(s.at);
    if (was) this.counted(this.signalsOf, was.owner, -1);
    else this.signalled.set(n, (this.signalled.get(n) ?? 0) + 1);
    this.counted(this.signalsOf, s.owner, 1);
    this.signals.set(s.at, s);
    this.touched.add(n);
  }
  removeSignal(at: number) {
    const was = this.signals.get(at);
    if (!was) return;
    this.signals.delete(at);
    this.counted(this.signalsOf, was.owner, -1);
    const n = goingNode(at), left = this.signalled.get(n)! - 1;
    if (left) this.signalled.set(n, left); else this.signalled.delete(n);
    this.touched.add(n);
  }
  addStop(s: Stop) {
    const was = this.stops.get(s.id);
    if (was?.kind === 'decor') this.counted(this.decorOf, was.owner, -1);
    if (s.kind === 'decor') this.counted(this.decorOf, s.owner, 1);
    this.stops.set(s.id, s);
    for (const n of this.nodesOf(s)) {
      const l = this.stopAt.get(n);
      if (l) l.push(s); else this.stopAt.set(n, [s]);
      this.touched.add(n);
    }
  }
  removeStop(id: number) {
    const s = this.stops.get(id);
    if (!s) return;
    this.stops.delete(id);
    if (s.kind === 'decor') this.counted(this.decorOf, s.owner, -1);
    for (const n of this.nodesOf(s)) {
      const l = this.stopAt.get(n)!.filter(x => x.id !== id);
      if (l.length) this.stopAt.set(n, l); else this.stopAt.delete(n);
      this.touched.add(n);
    }
  }
  nodesOf(s: Stop) { return s.kind === 'substation' || s.kind === 'decor' ? [] : isPlatform(s) ? [s.node, platformEnd(s)] : [s.node]; }
  /** The platform whose track runs through a place, not counting its ends. */
  insidePlatform(n: number) {
    const o = this.cells.get(cellOf(n));
    const s = o !== undefined && o > 0 ? this.stops.get(o) : undefined;
    return s && isPlatform(s) && nz(n) === nz(s.node) && n !== s.node && n !== platformEnd(s) ? s : undefined;
  }

  /** Diagonals that cross this one in the middle of a square, at about the same height. */
  crossing(e: { a: number; d: number; dz: number }): Edge[] {
    if (!(e.d & 1)) return [];
    const x = nx(e.a), y = ny(e.a);
    const [ox, od] = e.d === 1 ? [x + 1, 3] : [x - 1, 1];
    const out: Edge[] = [];
    for (const z of this.levels.get(cell(ox, y)) ?? []) {
      const o = this.edgeAt(node(ox, y, z), od);
      if (o && Math.abs(z + o.dz / 2 - nz(e.a) - e.dz / 2) < 3) out.push(o);
    }
    return out;
  }

  private orphans = new Set<Block>();
  /**
   * Works out the blocks again around whatever changed, and forgets ways that went through it. Returns the blocks that
   * are gone and the places touched, or nothing if nothing changed.
   */
  settle(): { gone: Block[]; nodes: Set<number> } | undefined {
    if (!this.touched.size) return;
    const nodes = this.touched;
    this.touched = new Set();
    this.version++;
    for (const n of nodes) {
      const s = this.segsAt.get(n);
      if (s) { for (const g of s) this.segs.delete(g); this.segsAt.delete(n); }
    }
    const gone = this.orphans;
    this.orphans = new Set();
    const loose = new Set<Edge>();
    for (const n of nodes)
      for (const e of this.adj.get(n) ?? []) {
        if (!e) continue;
        loose.add(e);
        if (e.block) gone.add(e.block);
        for (const x of this.crossing(e)) { loose.add(x); if (x.block) gone.add(x.block); }
      }
    for (const b of gone) {
      this.blocks.delete(b.id);
      for (const e of b.edges) if (this.edges.get(e.k) === e) loose.add(e);
    }
    for (const e of loose) e.block = undefined;
    const list = [...loose].sort((a, b) => a.k - b.k);
    for (const first of list) {
      if (first.block) continue;
      const block: Block = { id: this.nextBlock++, edges: [first], holders: [], waiters: [] };
      this.blocks.set(block.id, block);
      first.block = block;
      for (let i = 0; i < block.edges.length; i++) {
        const e = block.edges[i];
        const reach = (o?: Edge) => { if (o && !o.block) { o.block = block; block.edges.push(o); } };
        for (const n of [e.a, e.b]) if (!this.signalled.has(n)) for (const o of this.adj.get(n)!) reach(o);
        for (const o of this.crossing(e)) reach(o);
      }
    }
    // Ways remember their blocks, so any through a new block are out of date too.
    for (const e of list) for (const n of [e.a, e.b]) {
      const s = this.segsAt.get(n);
      if (s) { for (const g of s) this.segs.delete(g); this.segsAt.delete(n); }
    }
    return { gone: [...gone], nodes };
  }

  /** The track from a place to the next junction, signal, stop or dead end. */
  seg(g: number): Seg | undefined {
    const known = this.segs.get(g);
    if (known !== undefined) return known ?? undefined;
    const first = goingNode(g);
    let n = first, d = goingDir(g);
    let e = this.edgeAt(n, d);
    const been = [first];
    let out: Seg | null = null;
    if (e) {
      out = { to: n, dir: d, len: 0, dirs: [], blocks: [], wired: true, platform: 0 };
      for (;;) {
        out.dirs.push(d);
        out.len += len(d);
        if (!e!.wire) out.wired = false;
        if (out.blocks.at(-1) !== e!.block && e!.block) out.blocks.push(e!.block);
        n = step(n, d, e!.a === n ? e!.dz : -e!.dz);
        been.push(n);
        if (n === first || this.signalled.has(n) || this.stopAt.has(n)) break;
        const a = this.adj.get(n)!;
        let next = -1, count = 0;
        for (let i = 0; i < 8; i++) if (a[i] && i !== back(d)) { count++; next = i; }
        if (count !== 1 || turn(next, d) > 1) break;
        d = next;
        e = a[d];
      }
      out.to = n;
      out.dir = d;
      for (const s of this.stopAt.get(first) ?? [])
        if (isPlatform(s) && out.dirs.length === s.length && out.to === (first === s.node ? platformEnd(s) : s.node)) out.platform = s.id;
    }
    this.segs.set(g, out);
    for (const at of been) {
      let s = this.segsAt.get(at);
      if (!s) this.segsAt.set(at, (s = new Set()));
      s.add(g);
    }
    return out ?? undefined;
  }

  /** Finds the nearest of some stops, or how far away they all are. */
  search(q: Ask): Answer {
    const most = q.now ? this.along(q) - q.now.by : Infinity;
    if (!q.via.length) return this.run(q, 0, most);
    let ask: Ask = q;
    const way: Way = { from: 0, dirs: [] };
    let start = 0, far = 0;
    const hops = [...q.via.map(v => [v]), q.targets];
    for (let i = 0; i < hops.length; i++) {
      const last = i === hops.length - 1;
      const a = this.run({ ...ask, via: [], targets: hops[i], path: true }, far, most);
      if (!a.way) return { found: [], start: 0 };
      if (i === 0) { start = a.start; way.from = a.way.from; }
      way.dirs.push(...a.way.dirs);
      far += a.found[0][1];
      if (last) return { found: [[a.stop!, far]], start, way, stop: a.stop };
      const s = this.stops.get(hops[i][0])!;
      ask = { ...q, starts: [{ node: s.node, dir: way.dirs.at(-1)!, cost: 0 }] };
    }
    return { found: [], start: 0 };
  }

  /** Whether track joins two places at all, never mind which way a train would face. */
  joined(from: number, to: Iterable<number>) {
    const want = new Set(to), seen = new Set([from]), todo = [from];
    while (todo.length) {
      const n = todo.pop()!;
      if (want.has(n)) return true;
      for (const e of this.adj.get(n) ?? []) if (e) { const o = e.a === n ? e.b : e.a; if (!seen.has(o)) { seen.add(o); todo.push(o); } }
    }
    return false;
  }

  /** What trains in the way add to a stretch that starts this far off. */
  private traffic(q: Ask, seg: Seg, far: number) {
    let more = 0;
    for (const b of seg.blocks) {
      if (b.holders.length && b.holders.some(h => h !== q.train)) more += ((14 + seg.len * 0.4) * FADE) / (FADE + far);
      if (b.id === q.now?.block) more += q.now.more;
    }
    return more;
  }
  /** What the way a train is already on would cost now, counted just as a new one is. */
  private along(q: Ask) {
    const { dirs } = q.now!;
    let n = q.starts[0].node, c = q.starts[0].cost;
    for (let i = 0; i < dirs.length; ) {
      const g = going(n, dirs[i]), seg = this.seg(g);
      if (!seg) return Infinity;
      i += seg.dirs.length;
      c += seg.len + (seg.platform && i < dirs.length ? 15 : 0) + this.traffic(q, seg, c);
      n = seg.to;
    }
    return c;
  }

  /** `before` is how far it'll have come already, and nothing that costs more than `most` altogether is any use. */
  private run(q: Ask, before = 0, most = Infinity): Answer {
    const heap = new Heap<number>();
    const cost = new Map<number, number>();
    const from = new Map<number, number>();
    const startOf = new Map<number, number>();
    const done = new Set<number>();
    // Where each target counts as reached: running the length of a platform, or arriving anywhere else.
    const ends = new Map<number, number>(), spots = new Map<number, number>();
    for (const id of q.targets) {
      const s = this.stops.get(id);
      if (!s || s.kind === 'substation') continue;
      if (isPlatform(s)) {
        if (s.length < q.length) continue;
        ends.set(going(s.node, s.dir), id);
        ends.set(going(platformEnd(s), back(s.dir)), id);
      } else spots.set(s.node, id);
    }
    const left = new Set([...ends.values(), ...spots.values()]);
    const answer: Answer = { found: [], start: 0 };
    if (!left.size) return answer;
    const offer = (g: number, c: number, prev: number, start: number) => {
      const seg = this.seg(g);
      if (!seg || done.has(g) || (q.wire && !seg.wired)) return;
      let total = c + seg.len;
      if (seg.platform && !ends.has(g)) total += 15;
      // Only asked of track the search has reached. Listing every busy block in the world first used to cost more than searching.
      if (q.path) total += this.traffic(q, seg, before + c);
      if (before + total > most || total >= (cost.get(g) ?? Infinity)) return;
      cost.set(g, total);
      if (prev >= 0) from.set(g, prev); else from.delete(g);
      startOf.set(g, start);
      heap.push(total, g);
    };
    q.starts.forEach((s, i) => {
      if (s.fixed) return offer(going(s.node, s.dir), s.cost, -1, i);
      for (let t = -1; t <= 1; t++) {
        const d = (s.dir + t) & 7;
        if (this.edgeAt(s.node, d) && this.canPass(s.node, d)) offer(going(s.node, d), s.cost, -1, i);
      }
    });
    while (heap.size) {
      const at = heap.peekKey();
      const g = heap.pop()!;
      if (done.has(g) || at !== cost.get(g)) continue;
      done.add(g);
      const seg = this.seg(g)!;
      const hit = ends.get(g) ?? spots.get(seg.to);
      if (hit !== undefined && left.delete(hit)) {
        answer.found.push([hit, at]);
        if (q.path && !answer.way) {
          answer.stop = hit;
          answer.start = startOf.get(g)!;
          const chain: number[] = [];
          for (let k: number | undefined = g; k !== undefined; k = from.get(k)) chain.push(k);
          chain.reverse();
          answer.way = { from: goingNode(chain[0]), dirs: chain.flatMap(k => this.seg(k)!.dirs) };
          return answer;
        }
        if (!left.size) return answer;
      }
      const n = seg.to, a = this.adj.get(n)!;
      for (let t = -1; t <= 1; t++) {
        const d = (seg.dir + t) & 7;
        if (a[d] && this.canPass(n, d)) offer(going(n, d), at, g, startOf.get(g)!);
      }
      // Trains never go backwards, so the end of a line is the end of the way.
    }
    return answer;
  }
}
