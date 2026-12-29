/** Sheets of torn paper: grass with water cut out of it, hills of stacked card, trees, rocks, and the backs of sheets nobody has opened. */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { hash, noise } from '../../sim/grid.ts';
import { FOREST, GRASS, ROCK, WATER, type Land } from '../../sim/terrain.ts';
import { paperMaterial, rgb, type Colour } from './paper.ts';

/** How high one step of track height is on the board. */
export const STEP = 0.5;
const S = SHEET.size;
/** Fine squares to each grid square. */
const F = 2, N = S * F;
const GREENS: Colour[] = ['#73935a', '#7d9656', '#6b8f66', '#8a9455'];

export class Soup {
  p: number[] = []; n: number[] = []; u: number[] = []; c: number[] = [];
  /** A flat-shaded triangle. `v` is where each corner is on the trim texture, or nothing to lay the grain flat. */
  tri(a: number[], b: number[], c: number[], col: readonly number[], uv?: number[], shade = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    [a, b, c].forEach((q, i) => {
      this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz);
      if (uv) this.u.push(uv[i * 2], uv[i * 2 + 1]); else this.u.push(q[0] * 0.16, 0.06 + pong(q[2] * 0.16) * 0.32);
      this.c.push((col[0] / 0.7486) * shade, (col[1] / 0.7486) * shade, (col[2] / 0.7486) * shade);
    });
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: readonly number[], uv?: number[], shade = 1) {
    this.tri(a, b, c, col, uv && [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]], shade);
    this.tri(a, c, d, col, uv && [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]], shade);
  }
  mesh(material: T.Material, cast = true) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(this.c), 3));
    const m = new T.Mesh(g, material);
    m.castShadow = cast; m.receiveShadow = true;
    return m;
  }
}
/** The trim's sheet of paper doesn't repeat downwards, so the grain folds back on itself. */
const pong = (v: number) => { const m = ((v % 2) + 2) % 2; return m > 1 ? 2 - m : m; };

/**
 * Cuts a shape out of paper. `field` says how far inside the shape a fine corner is: above nothing is in. The outline goes
 * between corners, so it wanders like a tear.
 */
function cut(soup: Soup, field: (i: number, j: number) => number, x0: number, z0: number, y: number, low: number, col: readonly number[], options: { blocks?: number; side?: readonly number[]; lip?: number; from?: number; to?: number; shade?: number } = {}) {
  const from = options.from ?? 0, to = options.to ?? N, W = to - from + 1, v = new Float32Array(W * W);
  for (let j = from; j <= to; j++) for (let i = from; i <= to; i++) v[(j - from) * W + i - from] = field(i, j);
  const at = (i: number, j: number) => v[(j - from) * W + i - from];
  const P = (i: number, j: number) => [x0 + i / F, y, z0 + j / F];
  const side = options.side ?? rgb('bone'), lip = options.lip ?? 0.05, k = options.shade ?? 1;
  const B = options.blocks ?? 0, whole = B ? new Uint8Array(Math.ceil((to - from) / B) ** 2) : undefined, bw = B ? Math.ceil((to - from) / B) : 0;
  if (whole) for (let bj = 0; bj < bw; bj++) for (let bi = 0; bi < bw; bi++) {
    let all = (bi + 1) * B <= to - from && (bj + 1) * B <= to - from;
    for (let j = 0; all && j <= B; j++) for (let i = 0; i <= B; i++) if (at(from + bi * B + i, from + bj * B + j) <= 0) { all = false; break; }
    if (!all) continue;
    whole[bj * bw + bi] = 1;
    const i0 = from + bi * B, j0 = from + bj * B;
    soup.quad(P(i0, j0), P(i0, j0 + B), P(i0 + B, j0 + B), P(i0 + B, j0), col, undefined, k);
  }
  for (let j = from; j < to; j++) for (let i = from; i < to; i++) {
    if (whole && whole[Math.floor((j - from) / B) * bw + Math.floor((i - from) / B)]) continue;
    const c = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], f = c.map(q => at(q[0], q[1]));
    if (f.every(q => q <= 0)) continue;
    if (f.every(q => q > 0)) { soup.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), col, undefined, k); continue; }
    // Walk round the square, keeping corners inside and the places the outline crosses its sides.
    const poly: number[][] = [], out: number[] = [];
    for (let e = 0; e < 4; e++) {
      const a = c[e], b = c[(e + 1) % 4], fa = f[e], fb = f[(e + 1) % 4];
      if (fa > 0) poly.push(P(a[0], a[1]));
      if (fa > 0 !== fb > 0) { const t = fa / (fa - fb); out.push(poly.length); poly.push(P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
    }
    for (let q = 1; q + 1 < poly.length; q++) soup.tri(poly[0], poly[q], poly[q + 1], col, undefined, k);
    // Down the torn edge, with a pale lip along the top.
    for (let q = 0; q < out.length; q += 2) {
      wall(soup, poly[out[q]], poly[out[q + 1]], low, side, col, lip, f, c, i, j, x0, z0);
    }
  }
}
function wall(soup: Soup, a: number[], b: number[], low: number, side: readonly number[], col: readonly number[], lip: number, f: number[], c: number[][], i: number, j: number, x0: number, z0: number) {
  // Which way is out: away from the corners that are inside.
  let ix = 0, iz = 0, n = 0;
  f.forEach((v, q) => { if (v > 0) { ix += x0 + c[q][0] / F; iz += z0 + c[q][1] / F; n++; } });
  ix = ix / n - (x0 + (i + 0.5) / F); iz = iz / n - (z0 + (j + 0.5) / F);
  const dx = b[0] - a[0], dz = b[2] - a[2];
  if (dz * ix - dx * iz < 0) [a, b] = [b, a];
  const y = a[1], m = y - lip;
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]), u = (a[0] + a[2]) * 0.4;
  soup.quad([a[0], m, a[2]], [b[0], m, b[2]], b, a, side, [u, 0.1, u + l * 0.4, 0.1, u + l * 0.4, 0.05, u, 0.05]);
  soup.quad([a[0], low, a[2]], [b[0], low, b[2]], [b[0], m, b[2]], [a[0], m, a[2]], col, [u, 0.3, u + l * 0.4, 0.3, u + l * 0.4, 0.1, u, 0.1], 0.78);
}

/** One value for each fine corner, smoothed from the grid squares round it and roughened a little. */
function smooth(land: Uint8Array, test: (v: number) => boolean, salt: number, sx: number, sy: number) {
  const g = (x: number, y: number) => Number(x >= 0 && y >= 0 && x < S && y < S && test(land[y * S + x]));
  return (i: number, j: number) => {
    // Track squares are centred on whole numbers.
    const x = i / F, y = j / F;
    let sum = 0, w = 0;
    for (let b = Math.floor(y - 1); b <= Math.ceil(y + 1); b++) for (let a = Math.floor(x - 1); a <= Math.ceil(x + 1); a++) { const k = Math.max(0, 1.25 - Math.hypot(a - x, b - y)); if (k) { sum += k * g(a, b); w += k; } }
    const fx = i + sx * N, fy = j + sy * N;
    return sum / w - 0.5 + (noise(fx * 0.7, fy * 0.7, salt) - 0.5) * 0.24 + (hash(fx, fy, salt) - 0.5) * 0.08;
  };
}

let sheen: T.MeshStandardMaterial | undefined;
const waterMaterial = () => (sheen ??= (() => { const m = paperMaterial().clone(); m.roughness = 0.42; m.normalScale = new T.Vector2(0.35, -0.35); return m; })());

export interface Growth { kind: 'tree' | 'pine' | 'rock' | 'tuft'; x: number; y: number; z: number; turn: number; size: number; look: number; at: number }
/** A sheet's paper, and where things grow on it. Squares' centres are at whole numbers, so a sheet begins half a square before. */
export function makeSheet(sx: number, sy: number, land: Land, biome: number): { group: T.Group; grows: Growth[] } {
  const X = sx * S - 0.5, Z = sy * S - 0.5, group = new T.Group(), soup = new Soup();
  const green = rgb(GREENS[biome & 3]), wet = smooth(land.kind, v => v === WATER, 11, sx, sy);
  const lift = 0.004 + (((sx * 3 + sy * 5) % 4) + 4) % 4 * 0.004;
  // Its torn border reaches a little past its squares and over its neighbours.
  const rag = (i: number, j: number) => { const e = Math.min(i, j, N - i, N - j) / F; return e + 0.42 + (noise((i + sx * N) * 0.35, (j + sy * N) * 0.35, 31) - 0.5) * 0.7 + (hash(i + sx * N, j + sy * N, 32) - 0.5) * 0.16; };
  let any = false;
  for (const k of land.kind) if (k === WATER) { any = true; break; }
  cut(soup, (i, j) => Math.min(rag(i, j), any ? -wet(i - 1, j - 1) : 1), X, Z, lift, -0.24, green, { blocks: 8, from: -4, to: N + 4, lip: 0.06, side: green.map(v => v * 1.07) });
  // A slightly lighter sheet of grass lies on the first here and there.
  cut(soup, (i, j) => Math.min(rag(i, j) - 1.6, any ? -wet(i - 1, j - 1) - 0.36 : 1, noise((i + sx * N) / 19, (j + sy * N) / 19, 41) - 0.6 + (hash(i + sx * N, j + sy * N, 42) - 0.5) * 0.03), X, Z, lift + 0.005, lift + 0.005, green, { shade: 1.06, lip: 0 });
  const paper = soup.mesh(paperMaterial());
  group.add(paper);
  if (any) {
    const w = new Soup(), shore = new Soup(), c = rgb('water');
    w.quad([X + 0.5, -0.2, Z + 0.5], [X + 0.5, -0.2, Z + S - 0.5], [X + S - 0.5, -0.2, Z + S - 0.5], [X + S - 0.5, -0.2, Z + 0.5], c);
    // The water is a sheet of its own laid under the grass, with a paler one between them that shows all round the shore.
    cut(shore, (i, j) => { const v = wet(i - 1, j - 1); return Math.min(0.26 - v, v + 0.42, rag(i, j)); }, X, Z, -0.115, -0.2, rgb('#7fa3ab'), { lip: 0.035, side: rgb('#dfe6dc') });
    group.add(shore.mesh(paperMaterial()));
    // Ripples are bits of tape.
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) if (land.kind[y * S + x] === WATER && hash(x + sx * S, y + sy * S, 51) > 0.8 && land.kind[y * S + x - 1] === WATER && land.kind[y * S + x + 1] === WATER) {
      const cx = X + 0.5 + x + hash(x, y, 52) * 0.5, cz = Z + 0.5 + y, l = 0.3 + hash(x, y, 53) * 0.4;
      w.quad([cx - l, -0.194, cz - 0.03], [cx - l * 0.8, -0.194, cz + 0.05], [cx + l * 0.9, -0.194, cz + 0.04], [cx + l, -0.194, cz - 0.03], rgb('#7f9fae'));
    }
    const m = w.mesh(waterMaterial(), false);
    group.add(m);
  }
  // Hills: cards stacked with torn edges, each a bit smaller than the one below.
  const tops = new Soup();
  for (const [need, base, col] of [[3, 0, '#93a566'], [6, 3, '#b9b98a']] as [number, number, Colour][]) {
    let some = false;
    for (const h of land.high) if (h >= need) { some = true; break; }
    if (!some) continue;
    const f = smooth(land.high, v => v >= need, 20 + need, sx, sy);
    for (let k = 0; k < 3; k++) {
      const y0 = (base + k) * STEP + (k ? 0 : lift), y1 = (base + k + 1) * STEP;
      const c = rgb(k === 2 ? col : (['#a98f68', '#9a9a6a'] as Colour[])[k]);
      cut(tops, (i, j) => f(i - 1, j - 1) - (k - 1) * 0.11, X, Z, y1, y0, c, { lip: 0.07, from: 0, to: N, blocks: k === 2 ? 4 : 0 });
    }
  }
  if (tops.p.length) group.add(tops.mesh(paperMaterial()));

  const grows: Growth[] = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = y * S + x, k = land.kind[at], gx = sx * S + x, gy = sy * S + y, r = hash(gx, gy, 61), h = land.high[at];
    const flat = !h || (x > 0 && y > 0 && x < S - 1 && y < S - 1 && land.high[at - 1] === h && land.high[at + 1] === h && land.high[at - S] === h && land.high[at + S] === h);
    if (!flat || k === WATER) continue;
    const put = (kind: Growth['kind'], size: number, wobble = 0.3) => grows.push({ kind, x: gx + (hash(gx, gy, 62) - 0.5) * 2 * wobble, z: gy + (hash(gx, gy, 63) - 0.5) * 2 * wobble, y: h * STEP, turn: hash(gx, gy, 64) * 6.28, size, look: Math.floor(hash(gx, gy, 65) * 4), at: (gx + 8192) * 16384 + gy + 8192 });
    if (k === FOREST) put(r > 0.45 ? 'pine' : 'tree', 0.75 + r * 0.45, 0.22);
    else if (k === ROCK) put('rock', 0.6 + r * 0.5);
    else if (k === GRASS && r > 0.9) put('tuft', 0.7 + hash(gx, gy, 66) * 0.6, 0.4);
    else if (h && r > 0.55) put('pine', 0.6 + r * 0.3);
  }
  return { group, grows };
}

/** The underside of a sheet that's still face down: brown card, with creases where it will fold. */
export function makeBack(sx: number, sy: number): T.Group {
  const X = sx * S - 0.5, Z = sy * S - 0.5, soup = new Soup(), g = new T.Group();
  const rag = (i: number, j: number) => { const e = Math.min(i, j, N - i, N - j) / F; return e - 0.9 + (noise((i + sx * N) * 0.4, (j + sy * N) * 0.4, 33) - 0.5) * 0.5 + (hash(i + sx * N, j + sy * N, 34) - 0.5) * 0.12; };
  cut(soup, rag, X, Z, -0.05, -0.24, rgb('kraft'), { blocks: 8, lip: 0.05, side: rgb('tape'), shade: 0.8 });
  const c = rgb('kraft');
  for (const t of [1 / 3, 2 / 3]) for (const across of [0, 1]) {
    const q = S * t, a = 1.6, b = S - 1.6;
    if (across) soup.quad([X + a, -0.045, Z + q - 0.05], [X + a, -0.045, Z + q + 0.05], [X + b, -0.045, Z + q + 0.05], [X + b, -0.045, Z + q - 0.05], c, undefined, 0.55);
    else soup.quad([X + q - 0.05, -0.045, Z + a], [X + q - 0.05, -0.045, Z + b], [X + q + 0.05, -0.045, Z + b], [X + q + 0.05, -0.045, Z + a], c, undefined, 0.55);
  }
  // Held down with a strip of tape at each corner.
  for (const [cx, cz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = X + (cx ? S - 2.4 : 2.4), z = Z + (cz ? S - 2.4 : 2.4), s = cx === cz ? 1 : -1, d = 1.7, w = 0.45;
    const p = (u: number, v: number) => [x + u * 0.707 + v * 0.707, -0.035, z - s * u * 0.707 + s * v * 0.707];
    const q = [p(-d, -w), p(-d, w), p(d, w), p(d, -w)];
    if (s > 0) soup.quad(q[0], q[1], q[2], q[3], rgb('tape')); else soup.quad(q[3], q[2], q[1], q[0], rgb('tape'));
  }
  g.add(soup.mesh(paperMaterial()));
  return g;
}
