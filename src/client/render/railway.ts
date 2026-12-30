/**
 * Track on its gravel bed, stone bridges, the lever at a junction and the gate's arch, after the concept sheet. Cut card
 * in named layers, so that any of it can be moved later.
 */
import { hash, nx, ny } from '../../sim/grid.ts';
import type { SignalKind } from '../../sim/data.ts';
import { MOVE, rgb, type Paper } from './paper.ts';
import { SURFACES, type Surface } from './surfaces.ts';
import { CRAFTED, stick, whole, type Model, type Part } from './crafted.ts';
import type { Soup } from './ground.ts';

export type P3 = [number, number, number];
type Col = readonly number[];
/** What track is built into: flat card, or a face with one of the swatches on it, taking the colour given. */
export interface Bed extends Soup { skin(q: P3[], uv: [number, number][], swatch: number, col: Col, shade?: number): void }

/** A face in grey gravel or stone, its pattern laid at the world's scale. */
function laid(s: Bed, name: Surface, col: Col, q: P3[], uv: [number, number][], shade = 1) {
  const { id, wide, high } = SURFACES[name];
  s.skin(q, uv.map(([u, v]) => [u / wide, v / high]), id, col, shade);
}
const flat = (q: P3[]): [number, number][] => q.map(p => [p[0], p[2]]);

/** The bed's top and its sloping shoulders, grey paper rails, and card sleepers with their fixings. */
export function piece(s: Bed, f: Bed, at: (t: number) => P3, segs: number, length: number, lift: number, raised: boolean, fine: boolean, fast = false) {
  // Fast track lies on dark stone, with pale sleepers close together, bright rails and a red line along each edge.
  const gravel = rgb(fast ? '#6d6b72' : '#a19e97'), rail = rgb(fast ? '#e8e9ea' : '#b3b4b4'), web = rgb('#77767a'), card = rgb(fast ? '#e6dcc4' : '#b58a5e'), pin = rgb('#55504c'), line = rgb('#b4473a');
  const y0 = 0.045 + lift, top = raised ? 0.42 : 0.33;
  const pts: { p: P3; x: number; z: number }[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = at(t), a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02)), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    pts.push({ p, x: -dz / l, z: dx / l });
  }
  const q = (k: number, v: number, y: number): P3 => { const { p, x, z } = pts[k]; return [p[0] + x * v, p[1] + y, p[2] + z * v]; };
  for (let i = 0; i < segs; i++) {
    const d0 = (i / segs) * length, d1 = ((i + 1) / segs) * length;
    const bed = [q(i, top, y0), q(i + 1, top, y0), q(i + 1, -top, y0), q(i, -top, y0)];
    laid(s, 'gravel', gravel, bed, flat(bed));
    for (const e of [-1, 1]) {
      if (!raised) laid(s, 'gravel', gravel, [q(i, e * 0.47, -0.012), q(i + 1, e * 0.47, -0.012), q(i + 1, e * top, y0), q(i, e * top, y0)], [[d0, 0], [d1, 0], [d1, 0.16], [d0, 0.16]], 0.86);
      const r = e * 0.2, out = 0.024, y1 = y0 + 0.075;
      s.quad(q(i, r + out, y1), q(i + 1, r + out, y1), q(i + 1, r - out, y1), q(i, r - out, y1), rail);
      for (const k of [-1, 1]) s.quad(q(i, r + k * out, y0), q(i + 1, r + k * out, y0), q(i + 1, r + k * out, y1), q(i, r + k * out, y1), web);
      if (fast) s.quad(q(i, e * (top + 0.035), y0 + 0.004), q(i + 1, e * (top + 0.035), y0 + 0.004), q(i + 1, e * (top - 0.04), y0 + 0.004), q(i, e * (top - 0.04), y0 + 0.004), line);
    }
    // From far off: a grey bed with the sleepers run together.
    f.quad(q(i, 0.44, 0.05 + lift), q(i + 1, 0.44, 0.05 + lift), q(i + 1, -0.44, 0.05 + lift), q(i, -0.44, 0.05 + lift), gravel);
    f.quad(q(i, 0.25, 0.07 + lift), q(i + 1, 0.25, 0.07 + lift), q(i + 1, -0.25, 0.07 + lift), q(i, -0.25, 0.07 + lift), rgb(fast ? '#d8cfb8' : '#8d7358'));
    if (fast) for (const e of [-1, 1]) f.quad(q(i, e * 0.44, 0.072 + lift), q(i + 1, e * 0.44, 0.072 + lift), q(i + 1, e * 0.33, 0.072 + lift), q(i, e * 0.33, 0.072 + lift), line);
  }
  const many = Math.max(1, Math.round(length * (fast ? 4 : 3)));
  for (let i = 0; i < many; i++) {
    const t = (i + 0.5) / many, p = at(t), a = at(Math.max(0, t - 0.03)), b = at(Math.min(1, t + 0.03)), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l, slope = (b[1] - a[1]) / l;
    const c = (u: number, v: number, y: number): P3 => [p[0] + ux * u - uz * v, p[1] + slope * u + y, p[2] + uz * u + ux * v];
    const y1 = y0 + 0.032, k = 0.06, m = 0.31, sh = 0.93 + (((Math.round(p[0] * 16) * 7 + Math.round(p[2] * 16) * 13) % 5) + 5) % 5 * 0.035;
    s.quad(c(-k, m, y1), c(k, m, y1), c(k, -m, y1), c(-k, -m, y1), card, undefined, sh);
    s.quad(c(-k, m, y0), c(k, m, y0), c(k, m, y1), c(-k, m, y1), card, undefined, 0.68);
    s.quad(c(k, m, y0), c(k, -m, y0), c(k, -m, y1), c(k, m, y1), card, undefined, 0.78);
    s.quad(c(-k, -m, y0), c(-k, m, y0), c(-k, m, y1), c(-k, -m, y1), card, undefined, 0.78);
    s.quad(c(k, -m, y0), c(-k, -m, y0), c(-k, -m, y1), c(k, -m, y1), card, undefined, 0.68);
    // A dab of dark card either side of each rail, holding it down.
    if (fine) for (const v of [-0.248, -0.152, 0.152, 0.248]) s.quad(c(-0.022, v + 0.018, y1 + 0.003), c(0.022, v + 0.018, y1 + 0.003), c(0.022, v - 0.018, y1 + 0.003), c(-0.022, v - 0.018, y1 + 0.003), pin);
  }
}

const STONE = '#a7a6a2', TRIM = '#bd996f';
/** How deep the stonework hangs below the track at its crown, and how much deeper where an arch meets its pier. */
const CROWN = 0.1;
const rise = (height: number) => Math.max(0, Math.min(0.44, height - 0.2));

/**
 * The stone sides of a bridge along one curve: a parapet with a card coping, and below, half an arch each way from the
 * pier at the middle. `low` is the ground or water underneath. Without `arches`, something runs under here.
 */
export function span(s: Bed, at: (t: number) => P3, length: number, low: number, arches: boolean) {
  const stone = rgb(STONE), trim = rgb(TRIM), half = length / 2, deep = arches ? rise(at(0.5)[1] - low) : 0;
  const stations = [0, 0.06, 0.14, 0.24, 0.36, 0.5, 0.64, 0.76, 0.86, 0.94, 1].map(t => {
    const p = at(t), a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02)), dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
    const u = Math.min(1, Math.max(0, (half - Math.abs(t - 0.5) * length) / (half - 0.13)));
    return { p, x: -dz / l, z: dx / l, d: t * length, bottom: Math.max(low, p[1] - CROWN - deep * (1 - Math.sqrt(1 - u * u))) };
  });
  type S = (typeof stations)[number];
  const q = (k: S, v: number, y: number): P3 => [k.p[0] + k.x * v, y, k.p[2] + k.z * v];
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = stations[i], b = stations[i + 1], ya = a.p[1] + 0.145, yb = b.p[1] + 0.145;
    for (const e of [-1, 1]) {
      const out = e * 0.44, inn = e * 0.385;
      laid(s, 'stone', stone, [q(a, out, a.bottom), q(b, out, b.bottom), q(b, out, yb), q(a, out, ya)], [[a.d, a.bottom], [b.d, b.bottom], [b.d, yb], [a.d, ya]], e > 0 ? 1 : 0.9);
      s.quad(q(a, inn, a.p[1] + 0.04), q(b, inn, b.p[1] + 0.04), q(b, inn, yb), q(a, inn, ya), stone, undefined, 0.8);
      s.quad(q(a, e * 0.46, ya), q(b, e * 0.46, yb), q(b, e * 0.37, yb), q(a, e * 0.37, ya), trim, undefined, 1.05);
      // The ring of card blocks round the arch.
      if (deep > 0.08) s.quad(q(a, e * 0.446, a.bottom), q(b, e * 0.446, b.bottom), q(b, e * 0.446, b.bottom + 0.05), q(a, e * 0.446, a.bottom + 0.05), trim, undefined, (i + Math.round(at(0.5)[0] + at(0.5)[2])) % 2 ? 0.93 : 1.08);
    }
    s.quad(q(a, 0.44, a.bottom), q(b, 0.44, b.bottom), q(b, -0.44, b.bottom), q(a, -0.44, a.bottom), stone, undefined, 0.62);
  }
}

/** A pier under one square of bridge: stone, with card corner stones, a plinth and a cap. `ang` is the way the track runs. */
export function pier(s: Bed, x: number, y: number, z: number, ang: number, low: number) {
  // Some stone is a shade darker or warmer, and the corner stones don't always start long.
  const pick = hash(Math.round(x), Math.round(z), 17), shift = pick > 0.5 ? 1 : 0;
  const stone = rgb(['#a7a6a2', '#9d9c99', '#aca89f'][Math.floor(pick * 2.999)] as `#${string}`), trim = rgb(TRIM), top = y - CROWN - rise(y - low);
  if (top - low < 0.04) return;
  const c = Math.cos(ang), n = Math.sin(ang), at = (u: number, v: number, yy: number): P3 => [x + u * c - v * n, yy, z + u * n + v * c];
  /** A block narrowing from one half size at the bottom to another at the top. */
  const block = (y0: number, y1: number, u0: number, v0: number, u1: number, v1: number, col: Col, stony: boolean) => {
    const corners = (u: number, v: number, yy: number) => [at(u, v, yy), at(-u, v, yy), at(-u, -v, yy), at(u, -v, yy)];
    const a = corners(u0, v0, y0), b = corners(u1, v1, y1);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, q = [a[i], a[j], b[j], b[i]], shade = i % 2 ? 0.86 : 1, wide = 2 * (i % 2 ? v0 : u0);
      if (stony) laid(s, 'stone', col, q, [[0, y0], [wide, y0], [wide, y1], [0, y1]], shade); else s.quad(q[0], q[1], q[2], q[3], col, undefined, shade);
    }
    s.quad(b[0], b[1], b[2], b[3], col, undefined, 1.05);
  };
  const plinth = Math.min(0.09, (top - low) / 3);
  block(low, low + plinth, 0.21, 0.54, 0.2, 0.53, trim, false);
  block(low + plinth, top, 0.18, 0.51, 0.14, 0.46, stone, true);
  block(top - 0.045, top, 0.17, 0.49, 0.17, 0.49, trim, false);
  // Corner stones, long and short by turns.
  for (let yy = low + plinth + 0.03, i = 0; yy + 0.06 < top - 0.05; yy += 0.11, i++) {
    const t = (yy - low - plinth) / Math.max(0.01, top - low - plinth), u = 0.182 - 0.04 * t, v = 0.512 - 0.05 * t, l = (i + shift) % 2 ? 0.07 : 0.12;
    for (const su of [-1, 1]) for (const sv of [-1, 1]) s.quad(at(su * u, sv * (v + 0.002), yy), at(su * (u - l), sv * (v + 0.002), yy), at(su * (u - l), sv * (v + 0.002), yy + 0.06), at(su * u, sv * (v + 0.002), yy + 0.06), trim);
  }
}

/** The lever beside a junction, on the side the branch doesn't leave from. `side` points away from the track. */
export function lever(s: Bed, x: number, y: number, z: number, sx: number, sz: number) {
  const ux = -sz, uz = sx;
  const at = (u: number, v: number, yy: number): P3 => [x + sx * v + ux * u, y + yy, z + sz * v + uz * u];
  const box = (u: number, v: number, y0: number, y1: number, du: number, dv: number, col: Col, lean = 0) => {
    const ring = (yy: number, o: number) => [at(u - du + o, v - dv, yy), at(u + du + o, v - dv, yy), at(u + du + o, v + dv, yy), at(u - du + o, v + dv, yy)];
    const a = ring(y0, 0), b = ring(y1, lean);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(a[i], a[j], b[j], b[i], col, undefined, i % 2 ? 0.82 : 1); }
    s.quad(b[0], b[1], b[2], b[3], col, undefined, 1.06);
  };
  box(0, 0.6, 0, 0.05, 0.11, 0.07, rgb('#b58a5e'));
  box(0, 0.6, 0.05, 0.27, 0.016, 0.016, rgb('#8d7358'), 0.11);
  box(0.11, 0.6, 0.25, 0.3, 0.032, 0.032, rgb('bone'));
}

/** One end of a gate: a card arch over the track, with a blank cream panel on each face for the order to fill. */
function arch(name: string, x: number, look: number): Model {
  const mirrored = (p: Paper, draw: (s: number) => void) => { for (const s of [-1, 1]) draw(s); };
  return [
    { name: `${name}-posts`, pivot: [x, 0, 0], draw: p => mirrored(p, s => {
      const z = s * 0.66;
      p.col('liner').box(0.34, 0.07, 0.34, x, 0, z);
      p.col('navy').box(0.27, 0.27, 0.27, x, 0.07, z);
      p.col('liner').box(0.3, 0.035, 0.3, x, 0.34, z);
      p.col('brick').box(0.22, 0.72, 0.22, x, 0.375, z);
      p.fine(() => { for (const f of [-1, 1]) { p.col('cream').box(0.012, 0.42, 0.11, x + f * 0.113, 0.53, z); p.box(0.11, 0.42, 0.012, x, 0.53, z + f * 0.113); } });
      p.col('liner').box(0.27, 0.035, 0.27, x, 1.095, z);
      p.col('navy').box(0.24, 0.24, 0.24, x, 1.13, z);
    }) },
    { name: `${name}-curve`, pivot: [x, 1.2, 0], draw: p => {
      // The underside, stepped round in short straight pieces.
      const z = (t: number) => -0.55 + t * 1.1, under = (t: number) => 1.02 + 0.3 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
      for (let i = 0; i < 8; i++) {
        const a = i / 8, b = (i + 1) / 8, face = (f: number) => [[x + f, under(a), z(a)], [x + f, under(b), z(b)], [x + f, 1.37, z(b)], [x + f, 1.37, z(a)]] as P3[];
        p.col('navy').loft([face(-0.075), face(0.075)]);
        p.col('liner').loft([-0.085, 0.085].map(f => [[x + f, under(a) - 0.025, z(a)], [x + f, under(b) - 0.025, z(b)], [x + f, under(b) + 0.015, z(b)], [x + f, under(a) + 0.015, z(a)]] as P3[]));
      }
    } },
    { name: `${name}-board`, pivot: [x, 1.5, 0], draw: p => {
      p.col('liner').box(0.24, 0.045, 1.62, x, 1.37, 0);
      p.col('brick').box(0.18, 0.3, 1.5, x, 1.415, 0);
      p.col('cream').box(0.205, 0.22, 1.08, x, 1.455, 0);
      p.col('liner').box(0.26, 0.045, 1.66, x, 1.715, 0);
      mirrored(p, s => {
        p.col('navy').box(0.24, 0.32, 0.22, x, 1.4, s * 0.7); p.box(0.29, 0.07, 0.27, x, 1.76, s * 0.7);
        // The caps are flat, stepped, or topped with a ball.
        if (look === 1) p.box(0.19, 0.055, 0.17, x, 1.83, s * 0.7);
        if (look === 2) p.col('brass').stack(6, [[0.035, 0], [0.07, 0.05], [0.015, 0.11]], x, 1.83, s * 0.7); p.col('cream').box(0.252, 0.14, 0.09, x, 1.49, s * 0.7); });
      p.fine(() => p.col('liner').loft([-0.11, 0.11].map(f => [[x + f, 1.415, -0.09], [x + f, 1.415, 0.09], [x + f, 1.3, 0.05], [x + f, 1.3, -0.05]] as P3[])));
    } },
  ];
}
/** A gate: its platform, an arch at each end, and flags strung between them. It stands across x. */
export const gate = (length: number, look = 0): Model => [
  { name: 'platform', pivot: [0, 0, 0], draw: p => {
    const mid = length / 2;
    p.use('kraft').col('liner').box(length + 0.4, 0.1, 0.5, mid, 0, 0.74).use('paper');
    p.col('grey').surf('gravel', true).box(length + 0.36, 0.04, 0.42, mid, 0.1, 0.76);
    p.col('cream').box(length + 0.38, 0.045, 0.05, mid, 0.1, 0.52);
  } },
  ...arch('near', 0.4, look), ...arch('far', length - 0.4, look),
  { name: 'flags', move: MOVE.rockX, pivot: [length / 2, 1.3, 0.8], draw: p => {
    const sag = (t: number): [number, number] => [0.55 + (length - 1.1) * t, 1.28 - Math.sin(t * Math.PI) * 0.14];
    p.fine(() => {
      for (let i = 0; i < 12; i++) { const [x0, y0] = sag(i / 12), [x1, y1] = sag((i + 1) / 12); p.col('ink').loft([0.8, 0.815].map(z => [[x0, y0 - 0.01, z], [x1, y1 - 0.01, z], [x1, y1 + 0.012, z], [x0, y0 + 0.012, z]] as P3[])); }
      for (let i = 0; i < 9; i++) { const [x, y] = sag((i + 0.5) / 9); p.col(([['brass', 'bone'], ['brick', 'bone'], ['teal', 'brass']] as const)[look][i % 2]).loft([0.8, 0.815].map(z => [[x - 0.11, y, z], [x + 0.11, y, z], [x, y - 0.19, z]] as P3[])); }
    });
  } },
];
/** One bar of the order on a gate's board, a square long from its left end, seen from either face. It takes its colour. */
export const BAR = (p: Paper) => { p.col('livery').box(0.012, 0.078, 1, 0, 0, 0.5); };
/** Where the bars go: how far along the gate each arch is, how high each bar sits, and how long a full one is. */
export const BOARD = { at: (length: number) => [0.4, length - 0.4], face: 0.108, rows: [1.572, 1.476], wide: 1.0 };

// ---- Signals. No two need be quite alike: the arms, lamps and pennant stay, and what's round them varies.

/** A ladder leaning on the post from behind it, or from its far side. */
const ladder = (side: boolean): Part => ({
  name: 'ladder', pivot: [0, 0, 0],
  draw: p => p.fine(() => {
    // (how far out from the post, how far across)
    const at = (out: number, y: number, across: number): P3 => (side ? [-out, y, across] : [across, y, -out]);
    p.col('liner'); for (const x of [-0.052, 0.052]) stick(p, at(0.17, 0.04, x), at(0.045, 0.72, x), 0.018);
    for (let i = 1; i < 7; i++) { const t = i / 7, out = 0.17 - t * 0.125, y = 0.04 + t * 0.68; stick(p, at(out, y, -0.052), at(out, y, 0.052), 0.013); }
  }),
});
/** A little railed stand at the top of the ladder. */
const stand = (side: boolean): Part => ({
  name: 'stand', pivot: [0, 0.68, 0],
  draw: p => p.fine(() => {
    const at = (out: number, y: number, across: number): P3 => (side ? [-out, y, across] : [across, y, -out]);
    const slab = (y: number) => [at(0.02, y, -0.085), at(0.13, y, -0.085), at(0.13, y, 0.085), at(0.02, y, 0.085)];
    p.col('liner').loft([slab(0.69), slab(0.71)]);
    for (const x of [-0.078, 0.078]) stick(p, at(0.122, 0.71, x), at(0.122, 0.81, x), 0.012);
    stick(p, at(0.122, 0.81, -0.085), at(0.122, 0.81, 0.085), 0.014);
  }),
});
/** The priority signal's flag, on top of its post. */
const flag: Part = {
  name: 'pennant', pivot: [0, 1.29, 0],
  draw: p => {
    p.col('wood').box(0.018, 0.27, 0.018, 0, 1.27).col('brass').box(0.035, 0.035, 0.035, 0, 1.53);
    p.col('gold').loft([-0.009, 0.009].map(z => [[0.008, 1.38, z], [0.2, 1.39, z], [0.2, 1.51, z], [0.008, 1.52, z]] as P3[]));
    p.col('brick').loft([-0.01, 0.01].map(z => [[0.2, 1.39, z], [0.31, 1.385, z], [0.255, 1.45, z], [0.2, 1.45, z]] as P3[]));
    p.loft([-0.01, 0.01].map(z => [[0.2, 1.45, z], [0.255, 1.45, z], [0.31, 1.515, z], [0.2, 1.51, z]] as P3[]));
  },
};
const LOOKS = 5;
function signal(kind: SignalKind, look: number): Model {
  // Which side of the post the ladder is on, if there is one, and whether it has a stand.
  const [side, rail] = [[false, true], [true, true], [null, false], [false, false], [true, false]][look] as [boolean | null, boolean];
  const parts = CRAFTED[kind].filter(q => q.name !== 'ladder' && !(kind === 'priority' && q.name === 'pennant'));
  if (kind === 'priority') parts.push(flag);
  if (side !== null) parts.push(ladder(side));
  if (side !== null && rail) parts.push(stand(side));
  // A collar of card round the post, or a second step to its foot.
  if (look === 2) parts.push({ name: 'collar', pivot: [0, 0.4, 0], draw: p => { p.col('livery').box(0.085, 0.05, 0.085, 0, 0.4); } });
  if (look === 3 || look === 1) parts.push({ name: 'step', pivot: [0, 0, 0], draw: p => { p.use('kraft').col('bed').box(0.22, 0.025, 0.22).use('paper'); } });
  return parts;
}
const made = new Map<string, ReturnType<typeof whole>>();
/** The signal that stands at one place on the track. It's picked by the place, so everyone sees the same one. */
export function signalAt(kind: SignalKind, node: number): { name: string; make: ReturnType<typeof whole> } {
  const look = Math.floor(hash(nx(node), ny(node), 9) * LOOKS), name = `${kind}+${look}`;
  let make = made.get(name);
  if (!make) made.set(name, (make = whole(signal(kind, look))));
  return { name, make };
}
