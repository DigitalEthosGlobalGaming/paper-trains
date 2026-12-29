/**
 * Trees, bushes, rocks and the decorations players put down.
 *
 * Woods have thousands of these, so what grows is made with as few folds as will hold its shape: about two hundred
 * triangles close up, and a couple of dozen from far off. Decorations are lists of named parts, as in crafted.ts. To
 * animate one, give a part a `move`. The clock's hands and the fountain's water are parts of their own for that.
 */
import * as T from 'three';
import type { DecorId } from '../../sim/data.ts';
import { whole, type Model, type Part } from './crafted.ts';
import { MORE } from './decor.ts';
import { DECOR_MODELS, type Recipe } from './models.ts';
import { MOVE, Paper, type Colour } from './paper.ts';

type V = [number, number, number];
const TAU = Math.PI * 2;
/** A number from 0 to 1 that's always the same for the same pair, so that every tree of a kind comes out alike. */
const some = (i: number, k = 0) => { const x = Math.sin(i * 91.7 + k * 47.3) * 9871.3; return x - Math.floor(x); };

// ---- Bits of card

/**
 * A card with a wavy edge, centred on `c` and facing `n`. Only the front is drawn, so face it away from the middle of
 * whatever it's on.
 */
function scallop(p: Paper, c: V, n: V, r: number, lobes: number, colour: Colour, twist = 0) {
  const out = new T.Vector3(...n).normalize(), u = new T.Vector3(0, 1, 0).cross(out);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const v = out.clone().cross(u), mid = new T.Vector3(...c), behind = mid.clone().sub(out).toArray() as V;
  const at = (a: number, q: number) => mid.clone().addScaledVector(u, Math.cos(a) * r * q).addScaledVector(v, Math.sin(a) * r * q).toArray() as V;
  const step = TAU / lobes, inner: V[] = [];
  for (let i = 0; i < lobes; i++) inner.push(at(twist + i * step, 0.78));
  p.col(colour).face(inner, behind);
  for (let i = 0; i < lobes; i++) { const a = twist + i * step; p.face([inner[i], at(a + step * 0.22, 1.02), at(a + step * 0.78, 1.02), inner[(i + 1) % lobes]], behind); }
}
/** A trunk that narrows, with four flat sides and no ends. */
function trunk(p: Paper, x0: number, z0: number, y0: number, x1: number, z1: number, y1: number, r0: number, r1: number, colour: Colour, sides = 4) {
  const ring = (x: number, z: number, y: number, r: number): V[] => Array.from({ length: sides }, (_, i) => { const a = ((i + 0.5) / sides) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });
  p.col(colour).loft([ring(x0, z0, y0, r0), ring(x1, z1, y1, r1)], false);
}
/** The folded feet a card tree stands on. */
const feet = (p: Paper, r: number, h: number, colour: Colour) => { for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.4, x = Math.cos(a), z = Math.sin(a); p.col(colour).face([[x * r, 0, z * r], [x * 0.03, h, z * 0.03], [-z * 0.04, 0, x * 0.04]], [0, 0, 0]).face([[x * r, 0, z * r], [z * 0.04, 0, -x * 0.04], [x * 0.03, h, z * 0.03]], [0, 0, 0]); } };
/** A faceted lump: a ball of twenty faces, pushed about. `sink` hides its underside in the ground. */
const ICO = (() => {
  const g = new T.IcosahedronGeometry(1, 0).getAttribute('position');
  return Array.from({ length: g.count / 3 }, (_, i) => [0, 1, 2].map(k => [g.getX(i * 3 + k), g.getY(i * 3 + k), g.getZ(i * 3 + k)] as V));
})();
function lump(p: Paper, at: V, size: V, colour: Colour, seed: number, rough = 0.3, turn = 0) {
  const c = Math.cos(turn), s = Math.sin(turn);
  // The same corner has to move the same way on every face it's part of.
  const push = (v: V) => { const q = 1 - rough / 2 + rough * some(seed, Math.round(v[0] * 7) * 31 + Math.round(v[1] * 7) * 7 + Math.round(v[2] * 7)), x = v[0] * q * size[0], z = v[2] * q * size[2]; return [at[0] + x * c - z * s, Math.max(0, at[1] + v[1] * q * size[1]), at[2] + x * s + z * c] as V; };
  p.col(colour);
  for (const f of ICO) { const q = f.map(push); if (q.some(v => v[1] > 0.001)) p.face(q, at); }
}

// ---- What grows

const fold = (f: (p: Paper) => void) => { const p = new Paper(1); f(p); return p.build(); };
/** Scalloped cards set round a ball, over a dark lump so that nothing shows through between them. */
function crown(p: Paper, y: number, r: number, tall: number, many: number, card: number, shades: Colour[], seed: number, core: Colour) {
  lump(p, [0, y, 0], [r * 0.78, tall * 0.78, r * 0.78], core, seed, 0.16);
  for (let i = 0; i < many; i++) {
    // Spread evenly over everything but the underside.
    const h = 1 - ((i + 0.5) / many) * 1.45, round = Math.sqrt(Math.max(0, 1 - h * h)), a = i * 2.4 + seed;
    const n: V = [Math.cos(a) * round, h, Math.sin(a) * round];
    scallop(p, [n[0] * r, y + n[1] * tall, n[2] * r], [n[0], n[1] + 0.25, n[2]], card * (0.86 + some(i, seed) * 0.28), 6, shades[h > 0.35 ? 2 : i % 3 === 0 ? 0 : 1], some(i, seed + 3) * 2);
  }
}
const GREENS: [shades: Colour[], core: Colour][] = [
  [['#6c8a52', '#7f9d60', '#92ae6e'], '#5d7a47'],
  [['#5f8150', '#73945b', '#86a768'], '#527044'],
  [['#768f50', '#8aa25c', '#9db36b'], '#667d45'],
];
const leafy = [[3, 0.42, 0.4, 0], [8, 0.37, 0.46, 0.06], [14, 0.46, 0.36, -0.05]].map(([seed, r, tall, lean], v) => fold(p => {
  trunk(p, 0, 0, 0, lean, 0, 0.72, 0.085, 0.055, 'wood');
  feet(p, 0.2, 0.2, 'wood');
  trunk(p, lean * 0.6, 0, 0.45, 0.2 + lean, 0.06, 0.85, 0.035, 0.02, 'wood', 3);
  trunk(p, lean * 0.7, 0, 0.5, -0.18 + lean, -0.05, 0.86, 0.035, 0.02, 'wood', 3);
  p.at(lean, 0, 0, () => crown(p, 1.02 + tall - 0.4, r, tall, 13, 0.2, GREENS[v][0], seed, GREENS[v][1]), v * 2.1);
}));
/** Tiers of card with a cut edge, one over another. `teeth` points for a pine, or waves for a broad tree. */
function tiers(p: Paper, l: { y: number; r: number; top: number; colour: Colour; under: Colour }[], teeth: number, soft: boolean) {
  l.forEach((t, k) => {
    const turn = k * 0.7, apex: V = [0, t.top, 0], mid: V = [0, t.y - 0.2, 0];
    const at = (a: number, r: number, y: number): V => [Math.cos(a + turn) * r, y, Math.sin(a + turn) * r];
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * TAU, b = ((i + 1) / teeth) * TAU, m = (a + b) / 2;
      const left = at(a, t.r * (soft ? 0.86 : 0.7), t.y + (soft ? 0.04 : 0.1)), right = at(b, t.r * (soft ? 0.86 : 0.7), t.y + (soft ? 0.04 : 0.1));
      p.col(t.colour).face([apex, left, right], mid);
      if (soft) p.face([left, at(a + (b - a) * 0.25, t.r, t.y - 0.015), at(a + (b - a) * 0.75, t.r, t.y - 0.015), right], mid);
      else p.face([left, at(m, t.r, t.y - 0.03), right], mid);
      // Its shaded underside, so that it's solid from a low camera.
      p.col(t.under).face([left, right, [0, t.y + 0.14, 0]], [0, t.y + 1, 0]);
    }
  });
}
const PINES: { y: number; r: number; top: number; colour: Colour; under: Colour }[][] = [
  [
    { y: 0.32, r: 0.52, top: 0.9, colour: '#52704a', under: '#415a3b' }, { y: 0.6, r: 0.43, top: 1.14, colour: '#5e7e52', under: '#415a3b' },
    { y: 0.88, r: 0.33, top: 1.38, colour: '#6a8a58', under: '#4a6641' }, { y: 1.16, r: 0.22, top: 1.66, colour: '#789861', under: '#557248' },
  ], [
    { y: 0.34, r: 0.46, top: 1.04, colour: '#47664a', under: '#37513a' }, { y: 0.72, r: 0.37, top: 1.42, colour: '#53744f', under: '#37513a' },
    { y: 1.1, r: 0.27, top: 1.82, colour: '#628257', under: '#445f41' },
  ], [
    { y: 0.28, r: 0.56, top: 0.8, colour: '#5c7748', under: '#48603a' }, { y: 0.5, r: 0.49, top: 1.0, colour: '#68834f', under: '#48603a' },
    { y: 0.72, r: 0.4, top: 1.2, colour: '#748f56', under: '#546c40' }, { y: 0.94, r: 0.31, top: 1.37, colour: '#7f9a5e', under: '#546c40' },
    { y: 1.14, r: 0.2, top: 1.54, colour: '#8aa466', under: '#60784a' },
  ],
];
const pine = PINES.map((l, v) => fold(p => {
  trunk(p, 0, 0, 0, 0, 0, 0.45, 0.075, 0.055, 'woodD');
  feet(p, 0.18, 0.18, 'woodD');
  tiers(p, l, v === 1 ? 10 : 9, false);
}));
/** Two ways an autumn tree can have turned. */
const autumn = (['#a8503a #cd9434 #b4582f #d6a23c', '#c07a32 #d6a23c #c88a34 #e0b34e'].map(c => c.split(' ') as Colour[])).map((c, v) => fold(p => {
  trunk(p, 0, 0, 0, 0, 0, 0.6, 0.085, 0.05, 'wood');
  feet(p, 0.2, 0.2, 'wood');
  tiers(p, [
    { y: 0.56, r: 0.5, top: 1.0, colour: c[0], under: '#7e3c2c' },
    { y: 0.77, r: 0.45, top: 1.17, colour: c[1], under: '#9c6f28' },
    { y: 0.98, r: 0.37, top: 1.33, colour: c[2], under: '#86422a' },
    { y: 1.18, r: 0.26, top: 1.52, colour: c[3], under: '#9c6f28' },
  ], 8 + v, true);
}));
const birch = ([
  [[0.27, 0.92, 0.05, 0.19], [-0.26, 1.02, -0.06, 0.2], [0.04, 1.42, 0, 0.23]],
  [[-0.25, 0.84, 0.04, 0.18], [0.24, 1.14, -0.05, 0.21], [-0.03, 1.46, 0.02, 0.2]],
] as [number, number, number, number][][]).map((clumps, v) => fold(p => {
  trunk(p, 0, 0, 0, 0.02, 0, 0.75, 0.065, 0.045, 'bone');
  trunk(p, 0.02, 0, 0.75, 0, 0, 1.3, 0.045, 0.02, 'bone');
  feet(p, 0.17, 0.16, 'bone');
  // The black nicks in its bark, front and back.
  for (const [y, x] of [[0.2, -0.02], [0.4, 0.025], [0.62, -0.01], [0.9, 0.02]]) for (const s of [-1, 1]) p.col('soot').face([[x - 0.035, y, s * 0.052], [x + 0.035, y + 0.008, s * 0.052], [x, y + 0.035, s * 0.052]], [x, y, 0]);
  clumps.forEach(([x, y, z, r], k) => {
    if (k < 2) trunk(p, 0.01, 0, y - 0.24, x, z, y, 0.028, 0.012, 'bone', 3);
    lump(p, [x, y, z], [r * 0.62, r * 0.55, r * 0.62], '#6f8d52', k + 11 + v * 5, 0.2);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + k; scallop(p, [x + Math.cos(a) * r * 0.55, y + (i & 1 ? 0.04 : -0.02), z + Math.sin(a) * r * 0.55], [Math.cos(a), 0.7, Math.sin(a)], r * 0.72, 5, i & 1 ? '#8cab68' : '#7f9d5f', i); }
    scallop(p, [x, y + r * 0.58, z], [0, 1, 0.01], r * 0.7, 5, '#9ab673', k);
  });
}));
function bushy(p: Paper, v: number) {
  const [shades, core] = GREENS[v], wide = v ? 1.12 : 1, tall = v ? 0.82 : 1;
  lump(p, [0, 0.08 * tall, 0], [0.3 * wide, 0.27 * tall, 0.3 * wide], core, 5 + v, 0.18);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + v, h = i < 5 ? 0.15 : i < 8 ? 0.55 : 1, round = Math.sqrt(1 - h * h * 0.8);
    const n: V = [Math.cos(a) * round, h, Math.sin(a) * round];
    scallop(p, [n[0] * 0.3 * wide, (0.07 + h * 0.25) * tall, n[2] * 0.3 * wide], [n[0], n[1] + 0.2, n[2]], 0.17 + some(i, 8 + v) * 0.04, 6, shades[h > 0.7 ? 2 : i % 2], i);
  }
}
const bush = [0, 1].map(v => fold(p => bushy(p, v)));
/** Flowering bushes in red and cream, or cream and gold. */
const bloom = ([['#b4473a', '#efe3c4'], ['#e0b34e', '#efe3c4']] as Colour[][]).map((petals, v) => fold(p => {
  bushy(p, v);
  const wide = v ? 1.12 : 1, tall = v ? 0.82 : 1;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + 1.2 + v, h = 0.25 + (i % 4) * 0.22, round = Math.sqrt(1 - h * h * 0.75), n: V = [Math.cos(a) * round, h, Math.sin(a) * round];
    const at: V = [n[0] * 0.37 * wide, (0.09 + h * 0.3) * tall, n[2] * 0.37 * wide], up: V = [n[0], n[1] + 0.5, n[2]], first = i % 2 === 0;
    scallop(p, at, up, 0.072, 5, petals[first ? 0 : 1], i);
    const d = new T.Vector3(...up).normalize().multiplyScalar(0.008);
    scallop(p, [at[0] + d.x, at[1] + d.y, at[2] + d.z], up, 0.024, 4, first ? 'gold' : '#b4473a');
  }
}));
/** Rocks: a few folded grey solids together, or one big one. */
const rocks: [V, V, Colour][][] = [
  [[[-0.2, 0.07, 0.05], [0.2, 0.17, 0.18], '#8e9296'], [[0.06, 0.13, -0.14], [0.21, 0.27, 0.2], '#a2998a'], [[0.24, 0.05, 0.1], [0.17, 0.13, 0.15], '#aaa398'], [[-0.01, 0.03, 0.23], [0.12, 0.09, 0.11], '#8e9296']],
  [[[-0.12, 0.1, -0.05], [0.25, 0.22, 0.22], '#999d9f'], [[0.2, 0.06, 0.1], [0.18, 0.14, 0.17], '#8a8d90'], [[0.02, 0.03, 0.24], [0.1, 0.08, 0.1], '#a9a294']],
  [[[0, 0.17, 0], [0.4, 0.37, 0.36], '#92969a']],
  [[[0.1, 0.09, -0.04], [0.23, 0.2, 0.2], '#a39b8c'], [[-0.2, 0.05, 0.08], [0.15, 0.12, 0.15], '#96999c']],
];
const rockFolds = rocks.map((l, k) => fold(p => l.forEach(([at, size, colour], i) => lump(p, at, size, colour, k * 7 + i + 2, 0.36, some(k, i) * 6))));

// From far off.
/** A crown as two five-sided cones, on a three-sided trunk. */
const distant = (y: number, r: number, h: number, colour: Colour, lower: Colour, stem: Colour = 'wood') => fold(p => {
  trunk(p, 0, 0, 0, 0, 0, y, 0.08, 0.06, stem, 3);
  const at = (i: number): V => [Math.cos((i / 5) * TAU) * r, y + h * 0.3, Math.sin((i / 5) * TAU) * r];
  for (let i = 0; i < 5; i++) { p.col(colour).face([at(i), at(i + 1), [0, y + h, 0]], [0, y, 0]); p.col(lower).face([at(i), at(i + 1), [0, y - 0.04, 0]], [0, y + h, 0]); }
});
const cone = (p: Paper, sides: number, y: number, r: number, top: number, colour: Colour) => { const at = (i: number): V => [Math.cos((i / sides) * TAU) * r, y, Math.sin((i / sides) * TAU) * r]; p.col(colour); for (let i = 0; i < sides; i++) p.face([at(i), at(i + 1), [0, top, 0]], [0, y, 0]); };

export type Scrub = 'tree' | 'pine' | 'birch' | 'autumn' | 'bush' | 'bloom' | 'rock';
export interface Kindred { near: T.BufferGeometry[]; far: T.BufferGeometry[]; /** How far it bends in the wind. */ bend: number }
/** What grows, one set of shapes for each kind. */
export const SCENERY: Record<Scrub, Kindred> = {
  // One far shape for each near one, in its own colours.
  tree: { near: leafy, far: GREENS.map(([shades, core]) => distant(0.66, 0.5, 0.78, shades[1], core)), bend: 0.045 },
  pine: { near: pine, far: PINES.map(l => fold(p => { const top = l[l.length - 1].top; trunk(p, 0, 0, 0, 0, 0, 0.4, 0.07, 0.06, 'woodD', 3); cone(p, 6, 0.34, l[0].r * 0.87, top * 0.7, l[1].colour); cone(p, 6, top * 0.51, l[0].r * 0.58, top, l[l.length - 2].colour); })), bend: 0.036 },
  birch: { near: birch, far: [distant(0.82, 0.36, 0.78, '#8cab68', '#6f8d52', 'bone')], bend: 0.045 },
  autumn: { near: autumn, far: ([['#aa5136', '#d29a36'], ['#c58030', '#dba93f']] as Colour[][]).map(([low, high]) => fold(p => { trunk(p, 0, 0, 0, 0, 0, 0.6, 0.08, 0.06, 'wood', 3); cone(p, 6, 0.56, 0.47, 1.1, low); cone(p, 6, 0.95, 0.33, 1.52, high); })), bend: 0.045 },
  bush: { near: bush, far: [fold(p => cone(p, 5, 0.02, 0.4, 0.45, '#7c9a5e'))], bend: 0.09 },
  bloom: { near: bloom, far: [fold(p => cone(p, 5, 0.02, 0.4, 0.45, '#8e9262'))], bend: 0.09 },
  rock: { near: rockFolds, far: rocks.map((l, k) => fold(p => lump(p, l[0][0], [l[0][1][0] * 1.3, l[0][1][1], l[0][1][2] * 1.3], l[0][2], k * 7 + 2, 0.36))), bend: 0 },
};

// ---- Decorations

const box = (name: string, draw: (p: Paper) => void, pivot: V = [0, 0, 0]): Part => ({ name, pivot, draw });
/** A square stick between two points in a plane facing x. */
const slat = (p: Paper, x: number, w: number, z0: number, y0: number, z1: number, y1: number, t: number) => {
  const l = Math.hypot(z1 - z0, y1 - y0) || 1, a = (-(y1 - y0) / l) * t / 2, b = ((z1 - z0) / l) * t / 2;
  p.endways([[z0 - a, y0 - b], [z1 - a, y1 - b], [z1 + a, y1 + b], [z0 + a, y0 + b]], x - w / 2, x + w / 2);
};
const plate = (w: number, d: number): Part => box('base', p => { p.use('kraft').col('bed').box(w, 0.03, d).use('paper'); });

/** Benches come in three woods, with iron ends in navy or dark green. */
const bench = (seat: Colour, iron: Colour): Model => [
  plate(0.86, 0.5),
  box('ends', p => {
    p.col(iron);
    for (const x of [-0.34, 0.34]) {
      slat(p, x, 0.05, 0.14, 0.02, 0.1, 0.22, 0.05); slat(p, x, 0.05, -0.16, 0.02, -0.09, 0.22, 0.05); slat(p, x, 0.05, -0.09, 0.2, -0.17, 0.5, 0.05);
      p.box(0.05, 0.05, 0.32, x, 0.18, 0);
      slat(p, x, 0.055, -0.13, 0.33, 0.14, 0.33, 0.035); slat(p, x, 0.055, 0.13, 0.33, 0.1, 0.22, 0.035);
    }
  }),
  box('seat', p => { p.col(seat); for (const z of [-0.055, 0.035, 0.125]) p.box(0.72, 0.03, 0.075, 0, 0.23, z); }),
  box('back', p => { p.col(seat); for (const y of [0.3, 0.39]) slat(p, 0, 0.72, -0.103 - (y - 0.3) * 0.27, y, -0.123 - (y - 0.3) * 0.27, y + 0.07, 0.025); }),
];

const LAMP_POST: Model = [
  box('foot', p => { p.col('navy').stack(8, [[0.13, 0], [0.13, 0.05], [0.08, 0.09], [0.065, 0.2], [0.035, 0.24]]); }),
  box('post', p => { p.col('navy').drum(6, 0.035, 0.026, 0.72, 0, 0.23); p.box(0.3, 0.025, 0.025, 0, 0.74).drum(6, 0.045, 0.045, 0.04, 0, 0.93); }),
  box('lantern', p => {
    p.lit(() => p.col('#e8c46a').stack(4, [[0.085, 0.97], [0.135, 1.16]]));
    p.col('navy').drum(4, 0.075, 0.095, 0.025, 0, 0.955);
    for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * TAU, x = Math.cos(a), z = Math.sin(a); p.fine(() => p.loft([[[x * 0.078, 0.975, z * 0.078], [x * 0.092, 0.975, z * 0.092], [x * 0.093, 0.975, z * 0.08]], [[x * 0.13, 1.16, z * 0.13], [x * 0.145, 1.16, z * 0.145], [x * 0.146, 1.16, z * 0.132]]])); }
  }),
  box('cap', p => { p.col('navy').stack(4, [[0.18, 1.16], [0.17, 1.185], [0.05, 1.27], [0.02, 1.28], [0.035, 1.31], [0.004, 1.34]]); }),
];

const FOUNTAIN: Model = [
  box('base', p => { p.use('kraft').col('bed').drum(12, 0.5, 0.5, 0.03).use('paper'); }),
  box('basin', p => {
    const wall = (r: number, y: number) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r] as V; });
    p.col('grey').loft([wall(0.46, 0.03), wall(0.46, 0.17), wall(0.48, 0.17), wall(0.48, 0.21)], false);
    p.lining([wall(0.39, 0.08), wall(0.39, 0.21)]);
    for (let i = 0; i < 8; i++) p.col('bone').face([wall(0.48, 0.21)[i], wall(0.48, 0.21)[(i + 1) % 8], wall(0.39, 0.21)[(i + 1) % 8], wall(0.39, 0.21)[i]], [0, 0, 0]);
    p.fine(() => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; p.at(Math.cos(a) * 0.427, 0.065, Math.sin(a) * 0.427, () => p.col('cream').box(0.012, 0.07, 0.2), -a); } });
  }),
  box('pool', p => { p.col('#8fb6c4').drum(8, 0.39, 0.39, 0.02, 0, 0.14); }, [0, 0.16, 0]),
  box('column', p => { p.col('grey').stack(8, [[0.13, 0.08], [0.09, 0.2], [0.06, 0.3], [0.09, 0.38]]).col('bone').stack(10, [[0.07, 0.38], [0.22, 0.43], [0.23, 0.47]]).col('grey').stack(8, [[0.05, 0.47], [0.04, 0.57], [0.06, 0.62]]).col('bone').stack(10, [[0.05, 0.62], [0.12, 0.65], [0.125, 0.68]]); }),
  box('bowl-water', p => { p.col('#a9cbd4').drum(10, 0.2, 0.2, 0.012, 0, 0.47).drum(10, 0.1, 0.1, 0.012, 0, 0.68); }, [0, 0.47, 0]),
  box('falls', p => {
    // Curled ribbons of paper, spilling from the lower bowl.
    p.col('#b9d8df');
    for (let i = 0; i < 4; i++) p.at(0, 0, 0, () => { slat(p, 0, 0.07, 0.2, 0.48, 0.29, 0.46, 0.014); slat(p, 0, 0.065, 0.29, 0.46, 0.33, 0.34, 0.014); slat(p, 0, 0.055, 0.33, 0.34, 0.31, 0.17, 0.014); }, (i / 4) * TAU + 0.4);
  }, [0, 0.48, 0]),
  box('jet', p => {
    p.col('#cfe4e8').drum(6, 0.022, 0.012, 0.17, 0, 0.68);
    for (let i = 0; i < 5; i++) p.at(0, 0, 0, () => { slat(p, 0, 0.035, 0.005, 0.83, 0.07, 0.89, 0.012); slat(p, 0, 0.035, 0.07, 0.89, 0.13, 0.82, 0.012); }, (i / 5) * TAU);
  }, [0, 0.68, 0]),
];

// The water never quite stands still.
for (const [name, far] of [['bowl-water', 0.03], ['falls', 0.07], ['jet', 0.28]] as const) FOUNTAIN.find(q => q.name === name)!.move = MOVE.pulse + far;

const eight = (r: number, y: number) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r] as V; });
const bandstand = (roof: Colour): Model => [
  box('base', p => { p.use('kraft').col('bed').loft([eight(0.52, 0), eight(0.52, 0.03)]).use('paper'); }),
  box('floor', p => { p.col('#d8c9a4').loft([eight(0.43, 0.03), eight(0.43, 0.17)]); p.col('wood').loft([eight(0.4, 0.17), eight(0.4, 0.185)]); }),
  box('steps', p => { p.col('wood').box(0.24, 0.06, 0.08, 0, 0.03, 0.47).box(0.22, 0.06, 0.05, 0, 0.09, 0.44); }),
  box('posts', p => {
    p.col('bone');
    for (const [x, , z] of eight(0.37, 0)) p.box(0.035, 0.47, 0.035, x, 0.18, z);
    const top = eight(0.37, 0.6);
    for (let i = 0; i < 8; i++) { const a = top[i], b = top[(i + 1) % 8], x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2; p.at(x, 0.58, z, () => p.box(0.29, 0.07, 0.022), Math.atan2(x, z)); }
  }),
  box('rails', p => {
    const at = eight(0.37, 0);
    // All round but the front, where the steps are.
    for (let i = 0; i < 8; i++) {
      if (i === 0 || i === 7) continue;
      const a = at[i], b = at[i + 1 === 8 ? 0 : i + 1], x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2;
      p.at(x, 0, z, () => { p.col('bone').box(0.27, 0.025, 0.025, 0, 0.31); p.fine(() => { for (const u of [-0.08, -0.027, 0.027, 0.08]) p.box(0.016, 0.13, 0.014, u, 0.18); }); }, Math.atan2(x, z));
    }
  }),
  box('roof', p => { p.col(roof).loft([eight(0.51, 0.645), eight(0.5, 0.67), eight(0.035, 0.92)]); p.col('bone').loft([eight(0.45, 0.63), eight(0.45, 0.65)]); }, [0, 0.66, 0]),
  box('finial', p => { p.col('gold').stack(6, [[0.035, 0.91], [0.045, 0.95], [0.004, 1.04]]); }),
];

/** The little engine on the plinth was painted more than one colour. */
const statue = (paint: Colour): Model => [
  box('base', p => { p.use('kraft').col('bed').box(0.86, 0.03, 0.62).use('paper'); }),
  box('plinth', p => { p.col('greyD').box(0.7, 0.07, 0.46, 0, 0.03).col('grey').box(0.56, 0.28, 0.33, 0, 0.1).col('greyD').box(0.67, 0.065, 0.43, 0, 0.38); p.fine(() => { for (const s of [-1, 1]) p.col('greyD').box(0.36, 0.15, 0.012, 0, 0.165, s * 0.168); }); }),
  box('engine', p => {
    p.col(paint).box(0.56, 0.05, 0.2, 0, 0.5);
    p.col('cream').box(0.2, 0.2, 0.22, -0.16, 0.55).tubeX(8, 0.085, 0.085, -0.06, 0.2, 0.635);
    p.col(paint).tubeX(8, 0.09, 0.09, 0.2, 0.26, 0.635).box(0.25, 0.045, 0.27, -0.17, 0.75).drum(8, 0.035, 0.035, 0.1, 0.17, 0.71).drum(8, 0.05, 0.05, 0.035, 0.17, 0.8);
    p.col('gold').tubeX(8, 0.035, 0.035, 0.26, 0.272, 0.635).drum(8, 0.04, 0.025, 0.05, 0.04, 0.715);
    for (const s of [-1, 1]) {
      p.fine(() => { p.pane(0.09, 0.07, -0.16, 0.65, s * 0.112, 'ink', 0.008); p.col('gold').box(0.4, 0.014, 0.012, 0.02, 0.505, s * 0.135); });
      for (const [x, r] of [[-0.17, 0.065], [0.02, 0.065], [0.18, 0.05]]) p.col('#b9854a').tubeZ(8, r, r, s * 0.1, s * 0.128, 0.45 + r, x);
    }
    // The cowcatcher.
    p.col('gold').sideways([[0.28, 0.45], [0.36, 0.45], [0.28, 0.54]], -0.09, 0.09);
  }, [0, 0.45, 0]),
];

/** One square of fence, so that a row of them joins up. */
const fence = (v: number): Model => [
  box('base', p => { p.use('kraft').col('bed').box(1, 0.025, 0.16).use('paper'); }),
  box('rails', p => { p.col('cream').box(1, 0.04, 0.022, 0, 0.12, -0.022).box(1, 0.04, 0.022, 0, 0.29, -0.022); }),
  box('pickets', p => { p.col('bone'); for (let i = 0; i < 8; i++) { const x = -0.4375 + i * 0.125; p.sideways([[x - 0.034, 0.02], [x + 0.034, 0.02], [x + 0.034, 0.39], [x, 0.45], [x - 0.034, 0.39]], -0.012, 0.012); } }),
  box('grass', p => p.fine(() => { for (let i = 0; i < 14; i++) { const x = -0.46 + i * 0.07; p.col(i & 1 ? '#7f9d60' : '#6c8a52').face([[x - 0.045, 0.02, 0.022], [x + 0.045, 0.02, 0.022], [x + (some(i, v * 5) - 0.5) * 0.06, 0.06 + some(i, 2 + v * 7) * 0.08, 0.035]], [x, 0, -1]); } })),
];

/** Three mixes of flowers. */
const BLOOMS: Colour[][] = [
  ['#efe3c4', '#b4473a', '#d29a36', '#b4473a', '#efe3c4', '#c9603f'],
  ['#d29a36', '#efe3c4', '#e0b34e', '#d29a36', '#c9603f', '#efe3c4'],
  ['#8a60b6', '#efe3c4', '#b4473a', '#a98ac8', '#efe3c4', '#8a60b6'],
];
const planter = (v: number): Model => [
  box('base', p => { p.use('kraft').col('bed').box(0.9, 0.025, 0.62).use('paper'); }),
  box('planter', p => { p.use('kraft').col('board'); for (const s of [-1, 1]) p.box(0.76, 0.14, 0.05, 0, 0.025, s * 0.2).box(0.05, 0.14, 0.35, s * 0.355, 0.025); p.use('paper').col('woodD').box(0.66, 0.11, 0.35, 0, 0.025); }),
  box('flowers', p => {
    for (let i = 0; i < 12; i++) {
      const x = -0.27 + (i % 4) * 0.18 + (some(i, v * 9) - 0.5) * 0.06, z = -0.11 + Math.floor(i / 4) * 0.11 + (some(i, 2) - 0.5) * 0.04, h = 0.25 + some(i, 3 + v) * 0.1 - Math.floor(i / 4) * 0.02, c = BLOOMS[v][(i * 5 + 1) % 6];
      p.col('#5f7f48').box(0.016, h - 0.12, 0.016, x, 0.13, z);
      p.fine(() => { for (const s of [-1, 1]) p.face([[x, 0.14, z + 0.01], [x + s * 0.07, 0.22, z + 0.02], [x + s * 0.015, 0.2, z + 0.01]], [x, 0.18, z - 1]); });
      // Tulips stand closed, and daisies lie open.
      if (i % 3 === 2 - v) { scallop(p, [x, h + 0.02, z + 0.02], [0, 0.8, 0.6], 0.065, 6, '#efe3c4', i); scallop(p, [x, h + 0.027, z + 0.026], [0, 0.8, 0.6], 0.022, 4, 'gold'); }
      else p.col(c).stack(5, [[0.025, h - 0.005], [0.058, h + 0.045], [0.05, h + 0.095], [0.004, h + 0.065]], x, 0, z);
    }
  }, [0, 0.13, 0]),
];

/** A clock face and its two hands, on the side of the tower turned `yaw` round. */
function face(side: string, yaw: number): Part[] {
  const y = 0.99, out = 0.16, c: V = [Math.sin(yaw) * out, y, Math.cos(yaw) * out];
  // Drawn at twelve, and turned about the middle of the face to tell the time.
  const way = ((Math.round(yaw / (TAU / 4)) % 4) + 4) % 4;
  const hand = (name: string, move: number, long: number, wide: number, z: number): Part => ({ ...box(`${name}-${side}`, p => p.at(0, 0, 0, () => p.at(0, y, out + z, () => p.col('ink').box(wide, long, 0.008, 0, -0.008)), yaw), c), move: move + way });
  return [
    box(`dial-${side}`, p => p.at(0, 0, 0, () => { p.col('wood').tubeZ(12, 0.112, 0.112, out - 0.02, out, y); p.lit(() => p.col('bone').tubeZ(12, 0.092, 0.092, out, out + 0.008, y)); }, yaw), c),
    hand('hour-hand', MOVE.hour, 0.055, 0.018, 0.014), hand('minute-hand', MOVE.minute, 0.08, 0.012, 0.022),
  ];
}
const clock = (roof: Colour): Model => [
  box('base', p => { p.use('kraft').col('bed').box(0.62, 0.03, 0.62).use('paper'); }),
  box('foot', p => {
    p.col('#e4d6b4').box(0.32, 0.5, 0.32, 0, 0.09);
    p.col('brick'); for (const x of [-0.16, 0.16]) for (const z of [-0.16, 0.16]) p.box(0.065, 0.56, 0.065, x, 0.03, z);
    p.box(0.4, 0.06, 0.4, 0, 0.03);
  }),
  box('door', p => { p.col('wood').sideways([[-0.085, 0.09], [0.085, 0.09], [0.085, 0.3], [0.045, 0.36], [-0.045, 0.36], [-0.085, 0.3]], 0.155, 0.168); p.col('soot').sideways([[-0.06, 0.09], [0.06, 0.09], [0.06, 0.29], [0.03, 0.33], [-0.03, 0.33], [-0.06, 0.29]], 0.16, 0.174); }),
  box('belt', p => { p.col('brick').box(0.42, 0.075, 0.42, 0, 0.58); p.col('#e4d6b4').box(0.31, 0.48, 0.31, 0, 0.655); p.col('brick'); for (const x of [-0.155, 0.155]) for (const z of [-0.155, 0.155]) p.box(0.05, 0.48, 0.05, x, 0.655, z); p.box(0.38, 0.05, 0.38, 0, 1.135); }),
  ...face('front', 0), ...face('right', TAU / 4), ...face('back', TAU / 2), ...face('left', -TAU / 4),
  box('roof', p => { p.col(roof).stack(4, [[0.31, 1.185], [0.005, 1.55]]); }, [0, 1.185, 0]),
  box('finial', p => { p.col('gold').stack(6, [[0.018, 1.52], [0.032, 1.57], [0.004, 1.63]]); }),
];

// ---- Which look is showing

const each = (...l: Model[]) => l.map(whole);
/** The few versions of each. Which one a square gets follows from where it is, so it's the same for everyone, always. */
const NEW: Partial<Record<DecorId, Recipe[]>> = {
  flowers: each(planter(0), planter(1), planter(2)), bench: each(bench('#a67c50', 'navy'), bench('#94704b', '#3f5a48'), bench('#b9915f', 'navy')), lamp: each(LAMP_POST), fence: each(fence(0), fence(1)),
  ...Object.fromEntries(Object.entries(MORE).map(([id, l]) => [id, each(...l)])),
  fountain: each(FOUNTAIN), statue: each(statue('navy'), statue('#3f5a48'), statue('#8a3f2e')), bandstand: each(bandstand('brick'), bandstand('#3f5a48')), clock: each(clock('brick'), clock('navy'), clock('#3f5a48')),
};
/**
 * The model for a decoration on a square, under a name that's different for each look. Ferns and reeds have only the
 * one, and so do the decorations that arrived along with these.
 */
export const decoration = (id: DecorId, node = 0): { name: string; make: Recipe; parted: boolean } => {
  const l = NEW[id], parted = !!l;
  if (!l) return { name: id, make: DECOR_MODELS[id as keyof typeof DECOR_MODELS], parted };
  // Neighbouring squares are mixed up, so that a row doesn't repeat in step.
  const v = Math.floor(some(node % 100003, 4) * l.length) % l.length;
  return { name: `${id}+${v}`, make: l[v], parted };
};
