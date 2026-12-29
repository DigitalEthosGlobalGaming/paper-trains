/** Track: a strip of kraft card with sleepers and folded rails, carried on card arches or going into hills. Built in patches. */
import * as T from 'three';
import { LIVERIES } from '../../sim/data.ts';
import { back, DX, DY, hash, len, nx, ny, nz, step, turn } from '../../sim/grid.ts';
import { WATER } from '../../sim/terrain.ts';
import type { World } from '../state/world.ts';
import { Soup, STEP } from './ground.ts';
import { Batch, fold, paperMaterial, rgb } from './paper.ts';
import { MOUTH } from './models.ts';

const PATCH = 32;
const key = (n: number) => `${Math.floor(nx(n) / PATCH)},${Math.floor(ny(n) / PATCH)}`;
type P3 = [number, number, number];
interface Patch { near?: T.Mesh; far?: T.Mesh; nodes: Set<number>; cx: number; cz: number }
export const time = { value: 0 };

/** Paper that pops up when it's laid. */
function trackMaterial() {
  const m = paperMaterial().clone();
  m.side = T.DoubleSide;
  m.onBeforeCompile = s => {
    s.uniforms.uNow = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBorn; uniform float uNow;').replace('#include <begin_vertex>', `vec3 transformed = position;
      float age = uNow - aBorn.x;
      if (age < .45) { float t = clamp(age / .45, 0., 1.), b = t - 1., e = 1. + 2.9 * b * b * b + 1.9 * b * b; transformed.y = mix(aBorn.y - .16, position.y, e); if (age <= 0.) transformed.y = -4.; }`);
  };
  return m;
}
class Strip extends Soup {
  b: number[] = [];
  born = 0; base = 0;
  mark() { while (this.b.length < (this.p.length / 3) * 2) this.b.push(this.born, this.base); }
  bed(material: T.Material, cast: boolean) { this.mark(); const m = this.mesh(material, cast); m.geometry.setAttribute('aBorn', new T.BufferAttribute(new Float32Array(this.b), 2)); return m; }
}
/** Points along the curve from the middle of one square's side, round its centre, to another. `t` runs from 0 to 1. */
function curve(n: number, d0: number, y0: number, d1: number, y1: number) {
  const x = nx(n), z = ny(n), y = nz(n) * STEP;
  const a: P3 = [x + DX[d0] / 2, y0, z + DY[d0] / 2], b: P3 = [x + DX[d1] / 2, y1, z + DY[d1] / 2];
  return (t: number): P3 => { const p = (1 - t) ** 2, q = t * t, m = 1 - p - q; return [p * a[0] + m * x + q * b[0], p * a[1] + m * y + q * b[1], p * a[2] + m * z + q * b[2]]; };
}

export class TrackView {
  readonly group = new T.Group();
  private patches = new Map<string, Patch>();
  private stale = new Set<string>();
  private born = new Map<number, number>();
  private near = trackMaterial();
  private flat = trackMaterial();
  private mouths = new Batch(fold(MOUTH), 8);
  private mouthsAt = new Map<string, { x: number; y: number; z: number; yaw: number }[]>();
  private world: World;
  private overlay?: T.Mesh;
  private overlayMaterial = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  /** Track seen through the hills, while building. */
  private under = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthTest: false, depthWrite: false, side: T.DoubleSide });
  private tunnels?: T.Mesh;
  private known = new Set<number>();

  constructor(world: World) {
    this.world = world;
    this.group.add(this.mouths.mesh);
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
  /** Builds a few patches again, and shows the right detail for how far off the camera is. */
  update(cx: number, cz: number, distance: number, most = 3) {
    let n = 0;
    const order = [...this.stale].sort((a, b) => this.far(a, cx, cz) - this.far(b, cx, cz));
    for (const k of order) { if (n++ >= most) break; this.stale.delete(k); this.build(k); }
    const reach = Math.max(70, distance * 1.7);
    for (const p of this.patches.values()) {
      const off = Math.hypot(p.cx - cx, p.cz - cz) - PATCH * 0.7;
      const close = distance < 75 && off < 80;
      if (p.near) p.near.visible = close && off < reach;
      if (p.far) p.far.visible = !close && off < reach * 1.6;
    }
    if (n) this.setMouths();
  }
  get busy() { return this.stale.size > 0; }
  private far(k: string, cx: number, cz: number) { const [x, z] = k.split(',').map(Number); return Math.hypot((x + 0.5) * PATCH - cx, (z + 0.5) * PATCH - cz); }
  private setMouths() { this.mouths.clear(); for (const l of this.mouthsAt.values()) for (const m of l) this.mouths.push(m.x, m.y, m.z, m.yaw); this.mouths.done(); }

  private build(k: string) {
    const p = this.patches.get(k);
    if (!p) return;
    for (const m of [p.near, p.far]) if (m) { this.group.remove(m); m.geometry.dispose(); }
    p.near = p.far = undefined;
    const near = new Strip(), far = new Strip(), mouths: { x: number; y: number; z: number; yaw: number }[] = [];
    for (const n of p.nodes) { near.born = far.born = this.born.get(n) ?? -9; near.base = far.base = nz(n) * STEP; this.square(n, near, far, mouths); near.mark(); far.mark(); }
    this.mouthsAt.set(k, mouths);
    if (!near.p.length) return;
    p.near = near.bed(this.near, true);
    p.far = far.bed(this.flat, false);
    p.near.visible = p.far.visible = false;
    this.group.add(p.near, p.far);
  }

  private square(n: number, s: Strip, f: Strip, mouths: { x: number; y: number; z: number; yaw: number }[]) {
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
    const pairs: [number, number][] = [];
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) if (turn(back(out[i]), out[j]) <= 1) pairs.push([out[i], out[j]]);
    const joined = new Set(pairs.flat());
    pairs.forEach(([p, q], i) => this.piece(s, f, curve(n, p, ys[p], q, ys[q]), back(p) === q && Math.abs(ys[p] + ys[q] - 2 * y) < 0.01 ? 1 : 5, (len(p) + len(q)) / 2, i * 0.0025, raised, false));
    for (const d of out) if (!joined.has(d)) {
      // The end of a line. Track into a depot needs no buffers.
      const c = (k: number): P3 => [x + (DX[d] / 2) * (1 - k * (1 + 0.5 / len(d))), ys[d] + (y - ys[d]) * Math.min(1, k), z + (DY[d] / 2) * (1 - k * (1 + 0.5 / len(d)))];
      const shed = t.stopAt.get(n)?.some(q => q.kind === 'depot');
      this.piece(s, f, c, 1, len(d) / 2 + 0.25, 0, raised, !shed && out.length === 1);
    }
    if (raised) {
      // A leg down to whatever's below: card arches at the sides, on a folded pier.
      const low = wet ? -0.2 : h * STEP, col = rgb('board');
      const d = out[0], ang = Math.atan2(DY[d], DX[d]), c = Math.cos(ang), q = Math.sin(ang), top = y - 0.02;
      const at = (u: number, v: number, yy: number): P3 => [x + u * c - v * q, yy, z + u * q + v * c];
      if (top - low > 0.1 && !(t.levels.get(Math.floor(n / 16)) ?? []).some(l => l < nz(n))) for (const [r0, r1] of [[0.13, 0.13]]) {
        const w0 = 0.36, w1 = 0.3;
        for (const e of [-1, 1]) {
          s.quad(at(e * r0, -w0, low), at(e * r0, w0, low), at(e * r1, w1, top), at(e * r1, -w1, top), col, [0, 0.72, 0.4, 0.72, 0.4, 0.45, 0, 0.45], 0.9);
          s.quad(at(-r0, e * w0, low), at(r0, e * w0, low), at(r1, e * w1, top), at(-r1, e * w1, top), col, [0, 0.5, 0.2, 0.5, 0.2, 0.44, 0, 0.44], 0.8);
        }
      }
    }
    // Overhead wire, on a pole at every other square.
    for (const d of out) {
      const e = a[d]!;
      if (!e.wire || (e.owner < 0 && !this.world.powered.has(e.k)) || inside) continue;
      const live = this.world.powered.has(e.k), col = live ? rgb('cyan').map(v => v * 1.5) : rgb('ink'), l = len(d), ux = DX[d] / l, uz = DY[d] / l, r = 0.016;
      const p0: P3 = [x, y + 1.16, z], p1: P3 = [x + DX[d] / 2, ys[d] + 1.16, z + DY[d] / 2];
      s.quad([p0[0] - uz * r, p0[1], p0[2] + ux * r], [p0[0] + uz * r, p0[1], p0[2] - ux * r], [p1[0] + uz * r, p1[1], p1[2] - ux * r], [p1[0] - uz * r, p1[1], p1[2] + ux * r], col);
      s.quad([p0[0], p0[1] - r, p0[2]], [p0[0], p0[1] + r, p0[2]], [p1[0], p1[1] + r, p1[2]], [p1[0], p1[1] - r, p1[2]], col);
      if ((x + z) % 2 === 0 && d === out[0] && out.length === 2) {
        const px = x + uz * 0.56, pz = z - ux * 0.56, w = rgb('wood');
        for (const [ax, az] of [[0.035, 0], [0, 0.035]]) s.quad([px - ax, y, pz - az], [px + ax, y, pz + az], [px + ax, y + 1.3, pz + az], [px - ax, y + 1.3, pz - az], w);
        s.quad([px, y + 1.24, pz], [px, y + 1.19, pz], [x, y + 1.19, z], [x, y + 1.24, z], w);
      }
    }
    // A small tab in the owner's colour where their stretch begins.
    if (!inside && (nz(n) || true)) for (const d of out) {
      const e = a[d]!;
      if (e.owner < 0 || out.some(o => o !== d && a[o]!.owner === e.owner)) continue;
      const c = rgb(LIVERIES[this.world.livery(e.owner)] as `#${string}`), l = len(d), ux = DX[d] / l, uz = DY[d] / l, bx = x + ux * 0.3, bz = z + uz * 0.3, yy = y + (ys[d] - y) * 0.6 + 0.055;
      for (const e2 of [-1, 1]) { const q = (u: number, v: number): P3 => [bx + ux * u - uz * v * e2, yy, bz + uz * u + ux * v * e2]; s.quad(q(-0.12, 0.36), q(-0.12, 0.56), q(0.12, 0.56), q(0.12, 0.36), c, undefined, 1.05); }
    }
  }

  /** One curve's worth of bed, rails and sleepers. */
  private piece(s: Strip, f: Strip, at: (t: number) => P3, segs: number, length: number, lift: number, raised: boolean, stop: boolean) {
    const bed = rgb('bed'), edge = rgb('liner'), rail = rgb('#6d6a70'), dark = rgb('#4a4650'), wood = rgb('woodD');
    const w = 0.37, y0 = 0.045 + lift, deep = raised ? -0.2 : -0.02;
    const pts: { p: P3; s: [number, number]; u: number }[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = at(t), a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02)), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz);
      pts.push({ p, s: [-dz / l, dx / l], u: (t * length) * 0.32 + (Math.round(p[0] * 2) + Math.round(p[2] * 2)) * 0.13 });
    }
    const q = (k: number, v: number, y: number): P3 => { const { p, s: d } = pts[k]; return [p[0] + d[0] * v, p[1] + y, p[2] + d[1] * v]; };
    for (let i = 0; i < segs; i++) {
      const u0 = pts[i].u, u1 = pts[i + 1].u;
      for (const e of [-1, 1]) {
        // From the pale cut edge in to the middle.
        const a = q(i, e * w, y0), b = q(i + 1, e * w, y0), c = q(i + 1, 0, y0), d = q(i, 0, y0);
        const uv = [u0, 0.425, u1, 0.425, u1, 0.5, u0, 0.5];
        if (e > 0) s.quad(a, b, c, d, bed, uv); else s.quad(d, c, b, a, bed, [u0, 0.5, u1, 0.5, u1, 0.425, u0, 0.425]);
        s.quad(q(i, e * w, deep), q(i + 1, e * w, deep), b, a, raised ? bed : edge, [u0, 0.6, u1, 0.6, u1, 0.44, u0, 0.44], 0.82);
        for (const r of [e * 0.2]) {
          const rr = 0.022, y1 = y0 + 0.075;
          s.quad(q(i, r + rr, y1), q(i + 1, r + rr, y1), q(i + 1, r - rr, y1), q(i, r - rr, y1), rail);
          s.quad(q(i, r + rr, y0), q(i + 1, r + rr, y0), q(i + 1, r + rr, y1), q(i, r + rr, y1), dark);
          s.quad(q(i, r - rr, y1), q(i + 1, r - rr, y1), q(i + 1, r - rr, y0), q(i, r - rr, y0), dark);
        }
      }
      f.quad(q(i, w, 0.05 + lift), q(i + 1, w, 0.05 + lift), q(i + 1, -w, 0.05 + lift), q(i, -w, 0.05 + lift), bed);
      f.quad(q(i, 0.23, 0.07 + lift), q(i + 1, 0.23, 0.07 + lift), q(i + 1, -0.23, 0.07 + lift), q(i, -0.23, 0.07 + lift), wood, undefined, 0.9);
    }
    const many = Math.max(1, Math.round(length * 3));
    for (let i = 0; i < many; i++) {
      const t = (i + 0.5) / many, p = at(t), a = at(Math.max(0, t - 0.03)), b = at(Math.min(1, t + 0.03)), l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      const ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, slope = (b[1] - a[1]) / l, tilt = (hash(Math.round(p[0] * 64), Math.round(p[2] * 64), 5) - 0.5) * 0.05;
      const c = (u: number, v: number, y: number): P3 => [p[0] + ux * (u + v * tilt) - uz * v, p[1] + slope * u + y, p[2] + uz * (u + v * tilt) + ux * v];
      const y1 = y0 + 0.032, k = 0.055, m = 0.31, sh = 0.9 + hash(i, Math.round(p[0] * 8 + p[2] * 40), 6) * 0.2;
      s.quad(c(-k, m, y1), c(k, m, y1), c(k, -m, y1), c(-k, -m, y1), wood, undefined, sh);
      s.quad(c(-k, m, y0), c(k, m, y0), c(k, m, y1), c(-k, m, y1), wood, undefined, 0.7);
      s.quad(c(k, m, y0), c(k, -m, y0), c(k, -m, y1), c(k, m, y1), wood, undefined, 0.8);
      s.quad(c(-k, -m, y0), c(-k, m, y0), c(-k, m, y1), c(-k, -m, y1), wood, undefined, 0.8);
    }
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

  /** Lays coloured tape along the track. `colour` gives each piece its colour, or nothing for none. */
  tape(colour?: (k: number) => readonly number[] | undefined, width = 0.3) {
    if (this.overlay) { this.group.remove(this.overlay); this.overlay.geometry.dispose(); this.overlay = undefined; }
    if (!colour) return;
    const s = new Soup();
    for (const e of this.world.track.edges.values()) { const c = colour(e.k); if (c) line(s, e.a, e.d, e.dz, width, 0.15, c); }
    if (!s.p.length) return;
    this.overlay = s.mesh(this.overlayMaterial, false);
    this.overlay.receiveShadow = false;
    this.overlay.renderOrder = 3;
    this.group.add(this.overlay);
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
  static stretch(list: number[], ahead: boolean, behind: boolean): T.BufferGeometry {
    const s = new Soup(), c = rgb(ahead && behind ? 'teal' : ahead || behind ? 'gold' : 'brick');
    for (let i = 0; i + 2 < list.length; i += 3) line(s, list[i], list[i + 1], list[i + 2], 0.42, 0.18, c, true);
    // The arrows go on last, and face up like the line does, so they lie on top.
    for (let i = 3; i + 2 < list.length && (ahead || behind); i += 9) {
      const [n, d, dz] = list.slice(i, i + 3), k = (behind && (!ahead || i % 2 === 0) ? -1 : 1) / Math.hypot(DX[d], DY[d]), fx = DX[d] * k, fz = DY[d] * k;
      const x = nx(n) + DX[d] / 2, z = ny(n) + DY[d] / 2, y = (nz(n) + dz / 2) * STEP + 0.24, p = (f: number, side: number) => [x + fx * f - fz * side, y, z + fz * f + fx * side];
      for (const [grow, c] of [[1.3, rgb('cream')], [1, rgb('ink')]] as const) { const t = p(0.8 * grow, 0), l = p(-0.55 * grow, 0.62 * grow), r = p(-0.55 * grow, -0.62 * grow); s.quad(t, r, l, l, c); }
    }
    return s.mesh(new T.Material(), false).geometry;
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
