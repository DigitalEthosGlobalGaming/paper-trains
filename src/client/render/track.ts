/** Track: a strip of kraft card with sleepers and folded rails, carried on card arches or going into hills. Built in patches. */
import * as T from 'three';
import { MAP_VIEW } from './view.ts';
import { LIVERIES } from '../../sim/data.ts';
import { back, DX, DY, hash, len, nx, ny, nz, step, turn } from '../../sim/grid.ts';
import { WATER } from '../../sim/terrain.ts';
import type { World } from '../state/world.ts';
import { Soup, STEP } from './ground.ts';
import { Batch, fold, paperMaterial, rgb, swatches } from './paper.ts';
import { SURFACE_MAP, SURFACE_NORMAL, SURFACE_PARS } from './surfaces.ts';
import * as railway from './railway.ts';
import { graphics } from '../settings.ts';
import { MOUTH } from './models.ts';
import { CRAFTED, whole } from './crafted.ts';

const PATCH = 32;
const key = (n: number) => `${Math.floor(nx(n) / PATCH)},${Math.floor(ny(n) / PATCH)}`;
type P3 = [number, number, number];
interface Patch { near?: T.Mesh; far?: T.Mesh; nodes: Set<number>; cx: number; cz: number; masts?: Mast[] }
/** A pole beside the track, holding the wire up. */
interface Mast { x: number; y: number; z: number; yaw: number; live: boolean; born: number }
export const time = { value: 0 };

/** Paper that pops up when it's laid. */
function trackMaterial() {
  const m = paperMaterial().clone();
  m.side = T.DoubleSide;
  m.onBeforeCompile = s => {
    s.uniforms.uNow = time;
    // Gravel and stone come from the same swatches as the buildings.
    Object.assign(s.uniforms, swatches());
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf;').replace('#include <begin_vertex>', 'vSurf = aSurf;\n#include <begin_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE_PARS}`).replace('#include <map_fragment>', SURFACE_MAP).replace('#include <normal_fragment_maps>', SURFACE_NORMAL);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBorn; uniform float uNow;').replace('#include <begin_vertex>', `vec3 transformed = position;
      float age = uNow - aBorn.x;
      if (age < .45) { float t = clamp(age / .45, 0., 1.), b = t - 1., e = 1. + 2.9 * b * b * b + 1.9 * b * b; transformed.y = mix(aBorn.y - .16, position.y, e); if (age <= 0.) transformed.y = -4.; }`);
  };
  return m;
}
class Strip extends Soup {
  b: number[] = [];
  private sf: number[] = [];
  born = 0; base = 0;
  mark() { while (this.b.length < (this.p.length / 3) * 2) this.b.push(this.born, this.base); }
  private plain() { while (this.sf.length < this.p.length) this.sf.push(0); }
  /** A four-cornered face with one of the swatches on it, in the colour given. `uv` is in repeats of the swatch. */
  skin(q: P3[], uv: [number, number][], swatch: number, col: readonly number[], shade = 1) {
    this.plain();
    // The paper grain is made up for in every colour, and a swatch has no grain.
    const c = col.map(v => v * 0.7486);
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
      const before = this.p.length;
      this.tri(q[i], q[j], q[k], c, [0.2, 0.2, 0.2, 0.2, 0.2, 0.2], shade);
      if (this.p.length > before) for (const v of [i, j, k]) this.sf.push(-(swatch + 1), uv[v][0], uv[v][1]);
    }
  }
  bed(material: T.Material, cast: boolean) {
    this.mark(); this.plain();
    const m = this.mesh(material, cast);
    m.geometry.setAttribute('aBorn', new T.BufferAttribute(new Float32Array(this.b), 2)); m.geometry.setAttribute('aSurf', new T.BufferAttribute(new Float32Array(this.sf), 3));
    return m;
  }
}
/** Points along the curve from the middle of one square's side, round its centre, to another. `t` runs from 0 to 1. */
function curve(n: number, d0: number, y0: number, d1: number, y1: number) {
  const x = nx(n), z = ny(n), y = nz(n) * STEP;
  const a: P3 = [x + DX[d0] / 2, y0, z + DY[d0] / 2], b: P3 = [x + DX[d1] / 2, y1, z + DY[d1] / 2];
  return (t: number): P3 => { const p = (1 - t) ** 2, q = t * t, m = 1 - p - q; return [p * a[0] + m * x + q * b[0], p * a[1] + m * y + q * b[1], p * a[2] + m * z + q * b[2]]; };
}

/**
 * The curves of track that cross one square: one for every pair of ways a train can take through it, and a stub for any
 * way that leads nowhere. `p` and `q` are the ways each half belongs to.
 */
function curves(n: number, out: number[], ys: number[]) {
  const x = nx(n), z = ny(n), y = nz(n) * STEP, pairs: [number, number][] = [];
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (turn(back(out[i]), out[j]) <= 1) pairs.push([out[i], out[j]]);
  const joined = new Set(pairs.flat());
  const all = pairs.map(([p, q], i) => ({ p, q, end: false, at: curve(n, p, ys[p], q, ys[q]), segs: back(p) === q && Math.abs(ys[p] + ys[q] - 2 * y) < 0.01 ? 1 : 5, length: (len(p) + len(q)) / 2, lift: i * 0.0025 }));
  for (const d of out) if (!joined.has(d)) {
    const at = (k: number): P3 => [x + (DX[d] / 2) * (1 - k * (1 + 0.5 / len(d))), ys[d] + (y - ys[d]) * Math.min(1, k), z + (DY[d] / 2) * (1 - k * (1 + 0.5 / len(d)))];
    all.push({ p: d, q: d, end: true, at, segs: 1, length: len(d) / 2 + 0.25, lift: 0 });
  }
  return all;
}

export class TrackView {
  readonly group = new T.Group();
  private patches = new Map<string, Patch>();
  private stale = new Set<string>();
  private born = new Map<number, number>();
  private near = trackMaterial();
  private flat = trackMaterial();
  private mouths = new Batch(fold(MOUTH), 8);
  /** The poles, live and not, close up and from further off. */
  private masts = [true, false].map(live => [0, 1].map(detail => new Batch(fold(whole(live ? CRAFTED.mastLive : CRAFTED.mastDead), detail), 16)));
  /** Set when the poles to be drawn have changed, or some are still popping up. */
  private rising = true;
  /** Whether the smallest bits of track are drawn. */
  private fine = graphics().detail !== 'low';
  private seenMasts = '';
  private mouthsAt = new Map<string, { x: number; y: number; z: number; yaw: number }[]>();
  private world: World;
  private overlay?: T.Mesh;
  /** Coloured paper laid on the track. */
  readonly paint = Object.assign(paperMaterial().clone(), { side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  /** Track seen through the hills, while building. */
  private under = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthTest: false, depthWrite: false, side: T.DoubleSide });
  private tunnels?: T.Mesh;
  private known = new Set<number>();

  constructor(world: World) {
    this.world = world;
    this.group.add(this.mouths.mesh);
    for (const pair of this.masts) for (const b of pair) this.group.add(b.mesh);
  }
  /** Marks places to be drawn again. New track pops up in the order it was laid. */
  touch(nodes: Iterable<number>, fresh = true) {
    const t = this.world.track, first = time.value + 0.01, list: number[] = [];
    for (const n of nodes) {
      for (let d = -1; d < 8; d++) { const m = d < 0 ? n : t.edgeAt(n, d) ? step(n, d) : n; this.stale.add(key(m)); }
      if (t.adj.has(n)) { if (!this.known.has(n)) { this.known.add(n); list.push(n); } } else { this.known.delete(n); this.born.delete(n); const p = this.patches.get(key(n)); p?.nodes.delete(n); }
    }
    if (fresh) list.forEach((n, i) => this.born.set(n, first + Math.min(0.55, i * 0.022)));
    for (const n of list) { const k = key(n); let p = this.patches.get(k); if (!p) this.patches.set(k, (p = { nodes: new Set(), cx: (Math.floor(nx(n) / PATCH) + 0.5) * PATCH, cz: (Math.floor(ny(n) / PATCH) + 0.5) * PATCH })); p.nodes.add(n); }
  }
  /** Whether the last drawing marked where each player's track begins. */
  private shared = false;
  /** Builds a few patches again, and shows the right detail for how far off the camera is. */
  /** How far off things stay detailed: 1 is usual. */
  detail = 1;
  update(cx: number, cz: number, distance: number, most = 3) {
    let n = 0;
    if (this.world.players.size > 1 !== this.shared) { this.shared = !this.shared; for (const k of this.patches.keys()) this.stale.add(k); }
    const fine = graphics().detail !== 'low';
    if (fine !== this.fine) { this.fine = fine; for (const k of this.patches.keys()) this.stale.add(k); }
    const order = [...this.stale].sort((a, b) => this.far(a, cx, cz) - this.far(b, cx, cz));
    for (const k of order) { if (n++ >= most) break; this.stale.delete(k); this.build(k); }
    const reach = Math.max(70, distance * 1.7);
    for (const p of this.patches.values()) {
      const off = Math.hypot(p.cx - cx, p.cz - cz) - PATCH * 0.7;
      // Rails stay until the map view, all the way across the picture, so they go as the trains turn into arrows.
      const close = distance <= MAP_VIEW && off < reach;
      if (p.near) p.near.visible = close;
      if (p.far) p.far.visible = !close && off < reach * 1.6;
    }
    if (n) this.setMouths();
    this.setMasts(!!n, distance / this.detail > 45);
  }
  get busy() { return this.stale.size > 0; }
  private far(k: string, cx: number, cz: number) { const [x, z] = k.split(',').map(Number); return Math.hypot((x + 0.5) * PATCH - cx, (z + 0.5) * PATCH - cz); }
  private setMouths() { this.mouths.clear(); for (const l of this.mouthsAt.values()) for (const m of l) this.mouths.push(m.x, m.y, m.z, m.yaw); this.mouths.done(); }

  /** Only poles in patches that are showing close up are drawn. */
  private setMasts(changed: boolean, far: boolean) {
    let seen = far ? 'far' : 'near';
    for (const [k, p] of this.patches) if (p.near?.visible && p.masts?.length) seen += `;${k}`;
    if (!changed && !this.rising && seen === this.seenMasts) return;
    this.seenMasts = seen; this.rising = false;
    for (const pair of this.masts) for (const b of pair) b.clear();
    for (const p of this.patches.values()) if (p.near?.visible) for (const m of p.masts ?? []) {
      const pop = Math.min(1, Math.max(0, (time.value - m.born) / 0.45));
      if (pop < 1) this.rising = true;
      this.masts[m.live ? 0 : 1][far ? 1 : 0].push(m.x, m.y, m.z, m.yaw, undefined, 0, 1, 1, pop);
    }
    for (const pair of this.masts) for (const b of pair) b.done();
  }

  private build(k: string) {
    const p = this.patches.get(k);
    if (!p) return;
    for (const m of [p.near, p.far]) if (m) { this.group.remove(m); m.geometry.dispose(); }
    p.near = p.far = undefined;
    const near = new Strip(), far = new Strip(), mouths: { x: number; y: number; z: number; yaw: number }[] = [];
    const masts: Mast[] = [];
    for (const n of p.nodes) { near.born = far.born = this.born.get(n) ?? -9; near.base = far.base = nz(n) * STEP; this.square(n, near, far, mouths, masts); near.mark(); far.mark(); }
    p.masts = masts;
    this.rising ||= masts.length > 0;
    this.mouthsAt.set(k, mouths);
    if (!near.p.length) return;
    p.near = near.bed(this.near, true);
    p.far = far.bed(this.flat, false);
    p.near.visible = p.far.visible = false;
    this.group.add(p.near, p.far);
  }

  private square(n: number, s: Strip, f: Strip, mouths: { x: number; y: number; z: number; yaw: number }[], masts: Mast[]) {
    const { track: t, ground: g } = this.world, a = t.adj.get(n);
    if (!a) return;
    const x = nx(n), z = ny(n), y = nz(n) * STEP, h = g.high(x, z), inside = nz(n) < h;
    const out: number[] = [], ys: number[] = [];
    for (let d = 0; d < 8; d++) {
      const e = a[d];
      if (!e) continue;
      out.push(d);
      const dz = e.a === n ? e.dz : -e.dz;
      ys[d] = (nz(n) + dz / 2) * STEP;
      const m = step(n, d, dz), under = nz(m) < g.high(nx(m), ny(m));
      if (!inside && under) mouths.push({ x: x + DX[d] / 2, y: ys[d], z: z + DY[d] / 2, yaw: Math.atan2(DY[d], DX[d]) });
    }
    if (inside && !out.some(d => { const e = a[d]!, m = e.a === n ? e.b : e.a; return nz(m) >= g.high(nx(m), ny(m)); })) return;
    const wet = g.kind(x, z) === WATER && !h, up = y - h * STEP, raised = !inside && (up > 0.05 || wet);
    // The end of a line into a depot needs no buffers.
    const shed = t.stopAt.get(n)?.some(q => q.kind === 'depot');
    const low = wet ? -0.2 : h * STEP, under = (t.levels.get(Math.floor(n / 16)) ?? []).some(l => l < nz(n)), all = curves(n, out, ys);
    for (const c of all) {
      const fast = [c.p, c.q].every(d => a[d]!.fast);
      this.piece(s, f, c.at, c.segs, c.length, c.lift, raised, c.end && !shed && out.length === 1, fast);
      // Parapets and arches, where only one line crosses. More would wall each other off.
      if (raised && all.length === 1) railway.span(s, c.at, c.length, low, !under);
    }
    if (raised && !under) railway.pier(s, x, y, z, Math.atan2(DY[out[0]], DX[out[0]]), low);
    if (!raised && !inside && out.length === 3) this.lever(s, n, out);
    // Overhead wire, on a pole at every other square.
    for (const d of out) {
      const e = a[d]!;
      if (!e.wire || (e.owner < 0 && !this.world.powered.has(e.k)) || inside) continue;
      const live = this.world.powered.has(e.k), col = live ? rgb('cyan').map(v => v * 1.5) : rgb('ink'), l = len(d), ux = DX[d] / l, uz = DY[d] / l, r = 0.016;
      const p0: P3 = [x, y + 1.16, z], p1: P3 = [x + DX[d] / 2, ys[d] + 1.16, z + DY[d] / 2];
      s.quad([p0[0] - uz * r, p0[1], p0[2] + ux * r], [p0[0] + uz * r, p0[1], p0[2] - ux * r], [p1[0] + uz * r, p1[1], p1[2] - ux * r], [p1[0] - uz * r, p1[1], p1[2] + ux * r], col);
      s.quad([p0[0], p0[1] - r, p0[2]], [p0[0], p0[1] + r, p0[2]], [p1[0], p1[1] + r, p1[2]], [p1[0], p1[1] - r, p1[2]], col);
      if ((x + z) % 2 === 0 && d === out[0] && out.length === 2) {
        const px = x + uz * 0.56, pz = z - ux * 0.56;
        masts.push({ x: px, y, z: pz, yaw: Math.atan2(z - pz, x - px), live, born: s.born });
      }
    }
    // A small tab in the owner's colour where their stretch begins.
    // With only one player there's nobody to tell apart.
    if (!inside && this.world.players.size > 1) for (const d of out) {
      const e = a[d]!;
      if (e.owner < 0 || out.some(o => o !== d && a[o]!.owner === e.owner)) continue;
      const c = rgb(LIVERIES[this.world.livery(e.owner)] as `#${string}`), l = len(d), ux = DX[d] / l, uz = DY[d] / l, bx = x + ux * 0.3, bz = z + uz * 0.3, yy = y + (ys[d] - y) * 0.6 + 0.055;
      for (const e2 of [-1, 1]) { const q = (u: number, v: number): P3 => [bx + ux * u - uz * v * e2, yy, bz + uz * u + ux * v * e2]; s.quad(q(-0.12, 0.36), q(-0.12, 0.56), q(0.12, 0.56), q(0.12, 0.36), c, undefined, 1.05); }
    }
  }

  /** Beside a junction, across the line from where it branches off. */
  private lever(s: Strip, n: number, out: number[]) {
    const main = out.find(d => out.includes(back(d)));
    if (main === undefined) return;
    const branch = out.find(d => d !== main && d !== back(main))!, l = len(main), sx = -DY[main] / l, sz = DX[main] / l;
    const away = DX[branch] * sx + DY[branch] * sz > 0 ? -1 : 1;
    railway.lever(s, nx(n), nz(n) * STEP, ny(n), sx * away, sz * away);
  }

  /** One curve's worth of bed, rails and sleepers. */
  private piece(s: Strip, f: Strip, at: (t: number) => P3, segs: number, length: number, lift: number, raised: boolean, stop: boolean, fast = false) {
    railway.piece(s, f, at, segs, length, lift, raised, this.fine, fast);
    if (stop) {
      const p = at(1), a = at(0.9), l = Math.hypot(p[0] - a[0], p[2] - a[2]), ux = (p[0] - a[0]) / l, uz = (p[2] - a[2]) / l;
      const c = (u: number, v: number, y: number): P3 => [p[0] + ux * u - uz * v, p[1] + y, p[2] + uz * u + ux * v];
      const slab = (u0: number, u1: number, v0: number, v1: number, a0: number, a1: number, col: readonly number[]) => {
        s.quad(c(u0, v1, a1), c(u1, v1, a1), c(u1, v0, a1), c(u0, v0, a1), col); s.quad(c(u0, v0, a0), c(u0, v1, a0), c(u0, v1, a1), c(u0, v0, a1), col, undefined, 0.95);
        s.quad(c(u1, v1, a0), c(u1, v0, a0), c(u1, v0, a1), c(u1, v1, a1), col, undefined, 0.8); s.quad(c(u0, v1, a0), c(u1, v1, a0), c(u1, v1, a1), c(u0, v1, a1), col, undefined, 0.85); s.quad(c(u1, v0, a0), c(u0, v0, a0), c(u0, v0, a1), c(u1, v0, a1), col, undefined, 0.85);
      };
      slab(-0.08, 0, -0.24, -0.16, 0.05, 0.36, rgb('wood')); slab(-0.08, 0, 0.16, 0.24, 0.05, 0.36, rgb('wood')); slab(-0.14, -0.07, -0.32, 0.32, 0.27, 0.4, rgb('brick'));
    }
  }

  // ---- Things drawn over the track

  /**
   * Colours the track itself: the sleepers in coloured paper, and a paler strip of it between the rails. `colour` gives
   * each piece its colour, or nothing for none.
   */
  tape(colour?: (k: number) => readonly number[] | undefined) {
    if (this.overlay) { this.group.remove(this.overlay); this.overlay.geometry.dispose(); this.overlay = undefined; }
    if (!colour) return;
    const s = this.painted(colour, this.world.track.edges.values());
    if (!s.p.length) return;
    this.overlay = s.mesh(this.paint, false);
    this.group.add(this.overlay);
  }
  private painted(colour: (k: number) => readonly number[] | undefined, edges: Iterable<{ a: number; b: number }>) {
    const s = new Soup(), t = this.world.track, bed = rgb('bed'), nodes = new Set<number>();
    for (const e of edges) { nodes.add(e.a); nodes.add(e.b); }
    for (const n of nodes) {
      const a = t.adj.get(n);
      if (!a) continue;
      const out: number[] = [], ys: number[] = [];
      for (let d = 0; d < 8; d++) { const e = a[d]; if (e) { out.push(d); ys[d] = (nz(n) + (e.a === n ? e.dz : -e.dz) / 2) * STEP; } }
      for (const c of curves(n, out, ys)) {
        const cp = colour(a[c.p]!.k), cq = colour(a[c.q]!.k);
        if (!cp && !cq) continue;
        // Where the colour changes, each side stops a little short with a rounded end, so the two can't be mistaken.
        const parts = c.end || (cp && cq && cp.every((v, i) => v === cq[i])) ? [{ from: 0, to: 1, col: cp!, cut: -1 }] : [{ from: 0, to: 0.5, col: cp, cut: 1 }, { from: 0.5, to: 1, col: cq, cut: 0 }];
        const at = c.at, side = (u: number): [P3, number, number] => {
          const p = at(u), q = at(Math.max(0, u - 0.02)), r = at(Math.min(1, u + 0.02)), dx = r[0] - q[0], dz = r[2] - q[2], l = Math.hypot(dx, dz) || 1;
          return [p, -dz / l, dx / l];
        };
        for (const part of parts) {
          if (!part.col) continue;
          // How far a spot is from where this part gives way to the other colour.
          const left = (u: number) => (part.cut < 0 ? 1 : Math.abs(u - 0.5) * c.length);
          const span = part.to - part.from, stops = Array.from({ length: 9 }, (_, i) => part.from + (span * i) / 8);
          if (part.cut >= 0) for (const d of [0.05, 0.06, 0.08, 0.11, 0.15, 0.2]) stops.push(0.5 + ((part.cut ? -1 : 1) * d) / c.length);
          const us = stops.filter(u => u >= part.from - 1e-6 && u <= part.to + 1e-6 && left(u) >= 0.05 - 1e-6).sort((x, y) => x - y);
          const wide = (u: number) => 0.17 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, (left(u) - 0.05) / 0.15)) ** 2));
          const soft = bed.map((v, i) => v + (part.col![i] - v) * 0.65), y = 0.082 + c.lift;
          for (let i = 0; i + 1 < us.length; i++) {
            const [p0, x0, z0] = side(us[i]), [p1, x1, z1] = side(us[i + 1]), w0 = wide(us[i]), w1 = wide(us[i + 1]);
            s.quad([p0[0] + x0 * w0, p0[1] + y, p0[2] + z0 * w0], [p1[0] + x1 * w1, p1[1] + y, p1[2] + z1 * w1], [p1[0] - x1 * w1, p1[1] + y, p1[2] - z1 * w1], [p0[0] - x0 * w0, p0[1] + y, p0[2] - z0 * w0], soft);
          }
          // Over the sleepers, just where they lie.
          const many = Math.max(1, Math.round(c.length * 3));
          for (let i = 0; i < many; i++) {
            const u = (i + 0.5) / many;
            if (u < part.from || u >= part.to || left(u) < 0.09) continue;
            const [p] = side(u), q = at(Math.max(0, u - 0.03)), r = at(Math.min(1, u + 0.03)), l = Math.hypot(r[0] - q[0], r[2] - q[2]);
            const ux = (r[0] - q[0]) / l, uz = (r[2] - q[2]) / l, slope = (r[1] - q[1]) / l, tilt = (hash(Math.round(p[0] * 64), Math.round(p[2] * 64), 5) - 0.5) * 0.05;
            const corner = (along: number, v: number): P3 => [p[0] + ux * (along + v * tilt) - uz * v, p[1] + slope * along + 0.087 + c.lift, p[2] + uz * (along + v * tilt) + ux * v];
            const k = 0.075, m = 0.33;
            s.quad(corner(-k, m), corner(k, m), corner(k, -m), corner(-k, -m), part.col);
          }
        }
      }
    }
    return s;
  }

  /** Shows what's inside the hills. */
  xray(on: boolean) {
    if (this.tunnels) { this.group.remove(this.tunnels); this.tunnels.geometry.dispose(); this.tunnels = undefined; }
    if (!on) return;
    const s = new Soup(), g = this.world.ground;
    for (const e of this.world.track.edges.values()) if ([e.a, e.b].some(n => nz(n) < g.high(nx(n), ny(n)))) line(s, e.a, e.d, e.dz, 0.32, 0.1, rgb('bone'), true);
    if (!s.p.length) return;
    this.tunnels = s.mesh(this.under, false);
    this.tunnels.renderOrder = 4;
    this.group.add(this.tunnels);
  }
  /** A stretch of track lit up in a colour for the ways trains can go along it, from three numbers a square. */
  /** The same paint on the stretch a new signal would govern, from three numbers a square. */
  stretch(list: number[], ahead: boolean, behind: boolean): T.BufferGeometry {
    const c = rgb(ahead && behind ? 'teal' : ahead || behind ? 'gold' : 'brick'), edges = [];
    for (let i = 0; i + 2 < list.length; i += 3) { const e = this.world.track.edgeAt(list[i], list[i + 1]); if (e) edges.push(e); }
    const mine = new Set(edges.map(e => e.k));
    return this.painted(k => (mine.has(k) ? c : undefined), edges).mesh(this.paint, false).geometry;
  }
  /** The shape of track that hasn't been laid yet, from four numbers a square. */
  static ghost(list: number[], good: boolean): T.BufferGeometry {
    const s = new Soup(), c = rgb(good ? 'bone' : 'brick');
    for (let i = 0; i + 3 < list.length; i += 4) line(s, list[i], list[i + 1], list[i + 2], 0.36, 0.17, c, true);
    return s.mesh(new T.Material(), false).geometry;
  }
}
function line(s: Soup, a: number, d: number, dz: number, w: number, lift: number, c: readonly number[], dashed = false) {
  const l = len(d), ux = DX[d] / l, uz = DY[d] / l, x = nx(a), z = ny(a), y = nz(a) * STEP + lift, rise = dz * STEP;
  const q = (t: number, v: number): P3 => [x + DX[d] * t - uz * v, y + rise * t, z + DY[d] * t + ux * v];
  for (const [t0, t1] of dashed ? [[0.04, 0.46], [0.54, 0.96]] : [[-0.02, 1.02]]) s.quad(q(t0, w), q(t1, w), q(t1, -w), q(t0, -w), c.map(v => v * 0.7486));
}
