/** Sheets of torn paper: grass with water cut out of it, hills of stacked card, trees, rocks, and the backs of sheets nobody has opened. */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { hash, noise } from '../../sim/grid.ts';
import { FOREST, GRASS, ROCK, WATER, type Land } from '../../sim/terrain.ts';
import { groundMaterial, PIC } from './art.ts';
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
    if (uv) return this.piece(a, b, c, col, uv, shade);
    // The grain folds back every so often. A triangle that reaches over a fold is cut along it, or its two ends would
    // read nearly the same line of the paper and smear it out between them.
    for (const q of folded([a, b, c])) {
      const band = Math.floor((q.reduce((s, v) => s + v[2], 0) / q.length) * GRAIN), at = (v: number[]) => { const t = v[2] * GRAIN - band; return 0.06 + (band & 1 ? 1 - t : t) * 0.32; };
      for (let i = 1; i + 1 < q.length; i++) this.piece(q[0], q[i], q[i + 1], col, [q[0][0] * GRAIN, at(q[0]), q[i][0] * GRAIN, at(q[i]), q[i + 1][0] * GRAIN, at(q[i + 1])], shade);
    }
  }
  private piece(a: number[], b: number[], c: number[], col: readonly number[], uv: number[], shade: number) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    [a, b, c].forEach((q, i) => {
      this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz);
      this.u.push(uv[i * 2], uv[i * 2 + 1]);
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
/** How much of the trim texture one square of the table takes up. It doesn't repeat downwards, so the grain folds back. */
const GRAIN = 0.16;
/** Cuts a flat shape into the parts that lie between one fold of the grain and the next. */
export function folded(shape: number[][]): number[][][] {
  const z = shape.map(v => v[2] * GRAIN), first = Math.floor(Math.min(...z) + 1e-9), last = Math.ceil(Math.max(...z) - 1e-9);
  if (last - first <= 1) return [shape];
  const out: number[][][] = [];
  let rest = shape;
  for (let k = first + 1; k < last; k++) {
    const under: number[][] = [], over: number[][] = [];
    rest.forEach((p, i) => {
      const q = rest[(i + 1) % rest.length], d = p[2] - k / GRAIN, e = q[2] - k / GRAIN;
      if (d <= 0) under.push(p);
      if (d >= 0) over.push(p);
      if (d * e < 0) { const t = d / (d - e), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, k / GRAIN]; under.push(m); over.push(m); }
    });
    if (under.length > 2) out.push(under);
    rest = over;
  }
  if (rest.length > 2) out.push(rest);
  return out;
}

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
function smooth(land: Uint8Array, test: (v: number) => boolean, salt: number, sx: number, sy: number, shaped?: Uint8Array) {
  const g = (x: number, y: number) => Number(x >= 0 && y >= 0 && x < S && y < S && test(land[y * S + x]));
  return (i: number, j: number) => {
    // Track squares are centred on whole numbers.
    const x = i / F, y = j / F;
    let sum = 0, w = 0;
    for (let b = Math.floor(y - 1); b <= Math.ceil(y + 1); b++) for (let a = Math.floor(x - 1); a <= Math.ceil(x + 1); a++) { const k = Math.max(0, 1.25 - Math.hypot(a - x, b - y)); if (k) { sum += k * g(a, b); w += k; } }
    const fx = i + sx * N, fy = j + sy * N, v = sum / w - 0.5 + (noise(fx * 0.7, fy * 0.7, salt) - 0.5) * 0.24 + (hash(fx, fy, salt) - 0.5) * 0.08;
    return shaped ? kept(v, x, y) : v;
  };
  // A square someone has shaped is just as they left it, however small it is and whatever is round it: all inside the
  // shape, or cut clean out of it.
  function kept(v: number, x: number, y: number) {
    let out = false;
    for (let b = Math.ceil(y - 0.5); b <= Math.floor(y + 0.5); b++) for (let a = Math.ceil(x - 0.5); a <= Math.floor(x + 0.5); a++) {
      if (a < 0 || b < 0 || a >= S || b >= S || !shaped![b * S + a]) continue;
      const middle = a === x && b === y;
      if (test(land[b * S + a])) return Math.max(v, middle ? 0.3 : 0.04);
      if (middle) out = true;
    }
    return out ? Math.min(v, -0.3) : v;
  }
}

let sheen: T.MeshStandardMaterial | undefined;
const waterMaterial = () => (sheen ??= (() => { const m = paperMaterial().clone(); m.roughness = 0.42; m.normalScale = new T.Vector2(0.35, -0.35); return m; })());

/** A plant stands and litter lies flat. For those two, `look` is which cut-out, and `rank` which go first when there are fewer. */
export interface Growth { /** For trees, rocks and bushes: a fixed draw from 0 to 1, for which sort it turns out to be. */ vary?: number; kind: 'tree' | 'pine' | 'rock' | 'bush' | 'plant' | 'litter'; x: number; y: number; z: number; turn: number; size: number; look: number; at: number; rank?: number }
/** A sheet's paper, and where things grow on it. Squares' centres are at whole numbers, so a sheet begins half a square before. */
export function makeSheet(sx: number, sy: number, land: Land, biome: number): { group: T.Group; grows: Growth[]; trodden: T.DataTexture } {
  const X = sx * S - 0.5, Z = sy * S - 0.5, group = new T.Group(), soup = new Soup();
  const green = rgb(GREENS[biome & 3]), wet = smooth(land.kind, v => v === WATER, 11, sx, sy, land.shaped);
  const lift = 0.004 + (((sx * 3 + sy * 5) % 4) + 4) % 4 * 0.004;
  // Its torn border reaches a little past its squares and over its neighbours.
  const rag = (i: number, j: number) => { const e = Math.min(i, j, N - i, N - j) / F; return e + 0.42 + (noise((i + sx * N) * 0.35, (j + sy * N) * 0.35, 31) - 0.5) * 0.7 + (hash(i + sx * N, j + sy * N, 32) - 0.5) * 0.16; };
  let any = false;
  for (const k of land.kind) if (k === WATER) { any = true; break; }
  cut(soup, (i, j) => Math.min(rag(i, j), any ? -wet(i - 1, j - 1) : 1), X, Z, lift, -0.24, green, { blocks: 8, from: -4, to: N + 4, lip: 0.06, side: green.map(v => v * 1.07) });
  // A slightly lighter sheet of grass lies on the first here and there.
  cut(soup, (i, j) => Math.min(rag(i, j) - 1.6, any ? -wet(i - 1, j - 1) - 0.36 : 1, noise((i + sx * N) / 19, (j + sy * N) / 19, 41) - 0.6 + (hash(i + sx * N, j + sy * N, 42) - 0.5) * 0.03), X, Z, lift + 0.005, lift + 0.005, green, { shade: 1.06, lip: 0 });
  const trodden = patches(land, sx, sy), paper = soup.mesh(groundMaterial(trodden, X, Z));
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
  // Hills: a card for each step of height, with torn edges. Every third one up is a little smaller than the one below.
  const tops = new Soup();
  let highest = 0;
  for (const h of land.high) if (h > highest) highest = h;
  for (let step = 0; step < highest; step++) {
    const base = step < 3 ? 0 : 3, k = step - base, f = smooth(land.high, v => v > step, 23 + base, sx, sy, land.shaped);
    const y0 = step * STEP + (step ? 0 : lift), y1 = (step + 1) * STEP;
    const c = rgb(k === 2 || step === highest - 1 ? (['#93a566', '#b9b98a'] as Colour[])[base / 3] : (['#a98f68', '#9a9a6a'] as Colour[])[k]);
    cut(tops, (i, j) => f(i - 1, j - 1) - (k - 1) * 0.11, X, Z, y1, y0, c, { lip: 0.07, from: 0, to: N, blocks: k === 2 ? 4 : 0 });
    // Ground that's been shaped to stop part way up a tier is grassed over too.
    if (land.shaped && k < 2 && land.high.includes(step + 1)) {
      const top = smooth(land.high, v => v === step + 1, 23 + base, sx, sy, land.shaped);
      cut(tops, (i, j) => top(i - 1, j - 1) - (k - 1) * 0.11 - 0.03, X, Z, y1 + 0.004, y1, rgb((['#93a566', '#b9b98a'] as Colour[])[base / 3]), { lip: 0, side: c, from: 0, to: N });
    }
  }
  if (tops.p.length) group.add(tops.mesh(groundMaterial(null, X, Z)));

  const grows: Growth[] = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = y * S + x, k = land.kind[at], gx = sx * S + x, gy = sy * S + y, r = hash(gx, gy, 61), h = land.high[at];
    const flat = !h || !!land.shaped?.[at] || (x > 0 && y > 0 && x < S - 1 && y < S - 1 && land.high[at - 1] === h && land.high[at + 1] === h && land.high[at - S] === h && land.high[at + S] === h);
    if (!flat || k === WATER) continue;
    const put = (kind: Growth['kind'], size: number, wobble = 0.3) => grows.push({ kind, x: gx + (hash(gx, gy, 62) - 0.5) * 2 * wobble, z: gy + (hash(gx, gy, 63) - 0.5) * 2 * wobble, y: h * STEP, turn: hash(gx, gy, 64) * 6.28, size, look: Math.floor(hash(gx, gy, 65) * 4), vary: hash(gx, gy, 66), at: (gx + 8192) * 16384 + gy + 8192 });
    if (k === FOREST) put(r > 0.45 ? 'pine' : 'tree', 0.75 + r * 0.45, 0.22);
    else if (k === ROCK) put('rock', 0.6 + r * 0.5);
    else if (h && r > 0.55) put('pine', 0.6 + r * 0.3);
    // A bush here and there, mostly round the edges of woods.
    if (k === GRASS && !h && hash(gx, gy, 67) > (beside(land, x, y, FOREST) ? 0.88 : 0.992)) put('bush', 0.7 + r * 0.4, 0.22);
    scatter(grows, land, x, y, gx, gy);
  }
  return { group, grows, trodden };
}

/** Which squares of a sheet are next to, or are, a kind of land. */
const beside = (land: Land, x: number, y: number, k: number) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => x + a >= 0 && y + b >= 0 && x + a < S && y + b < S && land.kind[(y + b) * S + x + a] === k);
/** One value a square for the shader: forest floor, shore, stony ground, and the trodden ground round a town. */
function patches(land: Land, sx: number, sy: number) {
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const at = y * S + x, k = land.kind[at];
    data[at * 4] = k === FOREST ? 215 : 0;
    data[at * 4 + 1] = k !== WATER && beside(land, x, y, WATER) ? 230 : 0;
    data[at * 4 + 2] = k === ROCK ? 230 : beside(land, x, y, ROCK) ? 90 : 0;
  }
  const t = new T.DataTexture(data, S, S);
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** Wears the ground round a town's buildings down to card. */
export function tread(t: T.DataTexture, sx: number, sy: number, buildings: { x: number; y: number; w: number; h: number }[]) {
  const data = t.image.data as Uint8Array;
  for (const b of buildings) for (let y = b.y - 1; y < b.y + b.h + 1; y++) for (let x = b.x - 1; x < b.x + b.w + 1; x++) { const i = x - sx * S, j = y - sy * S; if (i >= 0 && j >= 0 && i < S && j < S) data[(j * S + i) * 4 + 3] = 215; }
  t.needsUpdate = true;
}
/** The small things on one square: grass, flowers in drifts, ferns by the woods, reeds by the water, and what has fallen. */
function scatter(grows: Growth[], land: Land, x: number, y: number, gx: number, gy: number) {
  const at = y * S + x, k = land.kind[at], h = land.high[at], roll = (n: number) => hash(gx, gy, 70 + n);
  const put = (kind: 'plant' | 'litter', look: number, size: number, n: number) => grows.push({ kind, look, size: size * (0.8 + roll(n + 1) * 0.4), x: gx + (roll(n + 2) - 0.5) * 0.8, z: gy + (roll(n + 3) - 0.5) * 0.8, y: h * STEP + (kind === 'litter' ? 0.035 + roll(n + 4) * 0.008 : 0), turn: roll(n + 5) * 6.28, at: (gx + 8192) * 16384 + gy + 8192, rank: roll(n + 6) });
  const pick = (from: number, many: number, n: number) => from + Math.floor(roll(n) * many);
  if (k === FOREST) {
    if (roll(0) > 0.88) put('plant', pick(PIC.fern, 2, 1), 0.6, 2);
    if (roll(10) > 0.7) put('litter', pick(PIC.leaves, 4, 11), 0.75, 12);
    return;
  }
  if (k === ROCK) { if (roll(0) > 0.5) put('litter', pick(PIC.pebbles, 4, 1), 0.65, 2); return; }
  const wet = !h && beside(land, x, y, WATER), wood = !h && beside(land, x, y, FOREST), stony = !h && beside(land, x, y, ROCK);
  if (roll(20) > 0.78) put('plant', pick(PIC.grass, 6, 21), 0.55, 22);
  if (h) return;
  if (wet && roll(30) > 0.55) put('plant', pick(PIC.reed, 2, 31), 0.72, 32);
  if (wood && roll(40) > 0.7) put('plant', pick(PIC.fern, 2, 41), 0.55, 42);
  // Flowers come in drifts, mostly of one colour each.
  if (!wet && noise(gx / 6, gy / 6, 81) > 0.66 && roll(50) > 0.5) put('plant', PIC.flower + (roll(51) > 0.8 ? Math.floor(roll(52) * 6) : Math.floor(hash(Math.floor(gx / 11), Math.floor(gy / 11), 82) * 6)), 0.55, 53);
  if (noise(gx / 4, gy / 4, 83) > 0.7 && roll(60) > 0.6) put('plant', pick(PIC.clover, 4, 61), 0.5, 62);
  if (wood && roll(70) > 0.78) put('litter', pick(PIC.leaves, 4, 71), 0.7, 72);
  else if ((stony || wet) && roll(70) > 0.82) put('litter', pick(PIC.pebbles, 4, 71), 0.55, 72);
  else if (stony && roll(70) < 0.04) put('litter', pick(PIC.dirt, 4, 71), 0.6, 72);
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
