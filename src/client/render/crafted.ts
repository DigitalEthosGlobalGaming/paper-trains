/**
 * The things players put up beside the track, each made of named parts. A part has a pivot: the point it would turn,
 * swing or slide about, in the model's own squares. To animate one, give it a `move` (see MOVE in paper.ts), or add a
 * new kind of move there. A part with a `parent` goes wherever its parent goes.
 *
 * So that copies don't all look alike, each of these comes in VERSIONS small variations, `v`. Signals and masts don't.
 *
 * As there, the track is towards -z of anything that stands beside it, and a depot's trains leave along +x.
 */
import { hash } from '../../sim/grid.ts';
import { MOVE, type Colour, type Paper } from './paper.ts';

type V = [number, number, number];
type Draw = (p: Paper) => void;
export interface Part { name: string; pivot: V; parent?: string; move?: number; draw: Draw }
export type Model = Part[];

/** How many small variations of a building there are. */
export const VERSIONS = 3;
/** Which variation stands at a place. It's always the same there, for every player and after loading a save. */
export const version = (x: number, y: number, of = VERSIONS) => Math.floor(hash(x, y, 71) * of) % of;

/** Folds a model's parts into the one shape that's drawn many times over. */
export const whole = (model: Model): Draw => p => {
  for (const part of model) {
    let by: Part | undefined = part;
    while (by && by.move === undefined) by = by.parent ? model.find(q => q.name === by!.parent) : undefined;
    p.use('paper');
    if (by) p.moving(by.move!, ...by.pivot, () => part.draw(p)); else part.draw(p);
  }
};

// ---- Bits of card

/** A square stick from one point to another. */
export function stick(p: Paper, a: V, b: V, w: number, h = w) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, [x, y, z] = d.map(v => v / l);
  // Two directions square to the stick.
  let ux = -z, uz = x;
  const u = Math.hypot(ux, uz);
  if (u < 1e-4) { ux = 1; uz = 0; } else { ux /= u; uz /= u; }
  const vx = y * uz, vy = z * ux - x * uz, vz = -y * ux;
  const ring = (c: V): V[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [c[0] + (ux * i * w + vx * j * h) / 2, c[1] + (vy * j * h) / 2, c[2] + (uz * i * w + vz * j * h) / 2]);
  p.loft([ring(a), ring(b)]);
}
/** A string of sticks through several points. */
export const cord = (p: Paper, pts: V[], w: number) => { for (let i = 1; i < pts.length; i++) stick(p, pts[i - 1], pts[i], w); };
/** A cut-out facing along z. Its corners must bulge outwards. */
export const flat = (p: Paper, pts: [number, number][], z: number, deep = 0.015) => { p.sideways(pts, z - deep / 2, z + deep / 2); };
/** The card a thing stands on, with its corrugated edge. */
export const base = (w: number, d: number, h = 0.04): Part => ({
  name: 'base', pivot: [0, 0, 0],
  draw: p => { p.use('kraft').col('bed').box(w, h, d, 0, 0, 0).use('paper'); },
});
export const crate = (p: Paper, x: number, y: number, z: number, s: number, c: Colour, trim: Colour, yaw = 0) => p.at(x, y, z, () => {
  p.use('kraft').col(c).box(s, s, s).use('paper');
  p.fine(() => {
    const e = s / 2 + 0.004, t = s * 0.11;
    p.col(trim);
    for (const side of [-1, 1]) {
      p.box(s, t, 0.008, 0, 0, side * e).box(s, t, 0.008, 0, s - t, side * e).box(0.008, t, s, side * e, 0, 0).box(0.008, t, s, side * e, s - t, 0);
      stick(p, [-s * 0.42, s * 0.12, side * e], [s * 0.42, s * 0.88, side * e], t * 0.8, 0.008);
      for (const k of [-1, 1]) { p.box(t, s, 0.008, k * (s - t) / 2, 0, side * e); p.box(0.008, s, t, side * e, 0, k * (s - t) / 2); }
    }
  });
}, yaw);

// ---- The depot

/** A side of the shed: wall, corner posts and three arched windows. */
const side = (s: 1 | -1, arch: Colour): Part => ({
  name: s < 0 ? 'wall-left' : 'wall-right', pivot: [0, 0.04, s * 0.56],
  draw: p => {
    p.col('cream').surf('plaster', true).box(0.9, 0.96, 0.08, 0, 0.04, s * 0.56);
    p.col('navy'); for (const x of [-0.45, 0.45]) p.box(0.07, 0.98, 0.1, x, 0.04, s * 0.565);
    p.box(0.9, 0.09, 0.1, 0, 0.04, s * 0.565);
    for (const x of [-0.27, 0, 0.27]) {
      const z = s * 0.603;
      p.col(arch); flat(p, [[x - 0.09, 0.66], [x + 0.09, 0.66], [x + 0.075, 0.75], [x + 0.035, 0.79], [x - 0.035, 0.79], [x - 0.075, 0.75]], z);
      p.pane(0.13, 0.36, x, 0.34, z, 'slate', 0.014);
      p.fine(() => { p.col('bone').box(0.012, 0.36, 0.008, x, 0.34, s * 0.614).box(0.13, 0.012, 0.008, x, 0.52, s * 0.614); p.col('navy').box(0.17, 0.035, 0.025, x, 0.31, z); });
    }
  },
});
/** A barn door, hung on the front corner. It's drawn standing open, and swings shut when no train wants through. */
const door = (s: 1 | -1, open: number): Part => ({
  name: s < 0 ? 'door-left' : 'door-right', pivot: [0.49, 0.05, s * 0.5], move: MOVE.swingY + s * (Math.PI / 2 + open),
  draw: p => p.at(0.49, 0.05, s * 0.5, () => {
    p.col('wood').surf('planking', true).box(0.495, 0.88, 0.04, 0.248, 0, 0);
    p.col('woodD');
    for (const k of [-1, 1]) {
      const z = k * 0.024;
      for (const y of [0.02, 0.42, 0.82]) p.box(0.495, 0.05, 0.012, 0.248, y, z);
      p.fine(() => { p.box(0.045, 0.88, 0.012, 0.025, 0, z).box(0.045, 0.88, 0.012, 0.47, 0, z); stick(p, [0.04, 0.07, z], [0.455, 0.42, z], 0.04, 0.012); stick(p, [0.04, 0.82, z], [0.455, 0.47, z], 0.04, 0.012); });
    }
  }, -s * open),
});
const depot = (v: number): Model => [
  base(0.98, 1.34),
  side(-1, v === 1 ? 'bone' : v === 2 ? 'navy' : 'brick'), side(1, v === 1 ? 'bone' : v === 2 ? 'navy' : 'brick'),
  {
    name: 'wall-back', pivot: [-0.43, 0.04, 0],
    draw: p => {
      p.col('cream').surf('plaster', true).box(0.08, 0.96, 1.06, -0.42, 0.04).endways([[-0.6, 1], [0.6, 1], [0, 1.45]], -0.46, -0.38);
      p.col('ink').box(0.02, 0.92, 1.0, -0.37, 0.05);
      p.fine(() => { for (const z of [-0.22, 0.22]) p.pane(0.02, 0.24, -0.355, 0.5, z, 'slate', 0.2); });
    },
  },
  {
    name: 'gable-front', pivot: [0.44, 1, 0],
    draw: p => {
      // A wide arch over the track: trains pass under it.
      const at = (o: [number, number][], c: Colour, x0 = 0.4, x1 = 0.48) => p.col(c).endways(o, x0, x1);
      for (const s of [-1, 1]) {
        at([[s * 0.6, 0.96], [s * 0.4, 0.96], [s * 0.4, 1.17], [s * 0.6, 1.04]], 'cream');
        at([[s * 0.4, 1.06], [s * 0.2, 1.14], [s * 0.2, 1.3], [s * 0.4, 1.17]], 'cream');
        at([[s * 0.2, 1.14], [0, 1.16], [0, 1.45], [s * 0.2, 1.3]], 'cream');
        for (const [z0, y0, z1, y1] of [[0.5, 0.98, 0.4, 1.05], [0.4, 1.05, 0.2, 1.13], [0.2, 1.13, 0, 1.15]]) at([[s * z0, y0], [s * z1, y1], [s * z1, y1 + 0.04], [s * z0, y0 + 0.04]], 'navy', 0.47, 0.5);
        p.col('navy').box(0.1, 0.96, 0.1, 0.45, 0.04, s * 0.56);
      }
      p.col('bone').tubeX(10, 0.09, 0.09, 0.47, 0.495, 1.3);
      p.pane(0.02, 0.1, 0.5, 1.25, 0, 'slate', 0.1);
    },
  },
  {
    name: 'roof', pivot: [0, 1.52, 0],
    draw: p => {
      p.col('livery').surf('corrugated');
      for (const e of [-1, 1]) p.endways([[0, 1.54], [0, 1.45], [e * 0.72, 0.93], [e * 0.72, 1.02]], -0.54, 0.54);
      p.col('livery').box(1.1, 0.05, 0.09, 0, 1.51);
      p.fine(() => { p.col('bone'); for (const x of [-0.545, 0.545]) for (const e of [-1, 1]) stick(p, [x, 1.5, 0], [x, 0.975, e * 0.72], 0.014, 0.05); });
    },
  },
  door(-1, v === 1 ? 0.95 : 0.6), door(1, v === 2 ? 0.3 : 0.6),
  // A little louvred vent on the ridge, or a stovepipe through one slope.
  ...(v === 1 ? [{
    name: 'vent', pivot: [-0.1, 1.55, 0] as V,
    draw: (p: Paper) => { p.col('cream').box(0.24, 0.17, 0.2, -0.1, 1.5); p.col('navy').box(0.32, 0.04, 0.28, -0.1, 1.66).stack(4, [[0.19, 0], [0.01, 0.14]], -0.1, 1.7); p.fine(() => { p.col('ink'); for (const y of [1.56, 1.61]) p.box(0.16, 0.018, 0.212, -0.1, y); }); },
  }] : v === 2 ? [{
    name: 'stovepipe', pivot: [-0.18, 1.3, -0.3] as V,
    draw: (p: Paper) => { p.col('greyD').drum(8, 0.05, 0.05, 0.46, -0.18, 1.18, -0.3); p.col('slate').drum(8, 0.08, 0.08, 0.035, -0.18, 1.64, -0.3); },
  }] : []),
];

// ---- Fuel

const coal = (v: number): Model => [
  base(0.9, 0.9),
  {
    name: 'trestle', pivot: [0, 0.04, 0],
    draw: p => {
      p.col('wood');
      for (const x of [-1, 1]) for (const z of [-1, 1]) stick(p, [x * 0.35, 0.04, z * 0.31], [x * 0.26, 0.82, z * 0.23], 0.07);
      p.col('woodD');
      for (const s of [-1, 1]) {
        stick(p, [-0.31, 0.42, s * 0.275], [0.31, 0.42, s * 0.275], 0.04); stick(p, [s * 0.31, 0.42, -0.275], [s * 0.31, 0.42, 0.275], 0.04);
        p.fine(() => {
          stick(p, [-0.34, 0.08, s * 0.3], [0.31, 0.4, s * 0.275], 0.028); stick(p, [0.34, 0.08, s * 0.3], [-0.31, 0.4, s * 0.275], 0.028);
          stick(p, [s * 0.34, 0.08, -0.3], [s * 0.31, 0.4, 0.275], 0.028); stick(p, [s * 0.34, 0.08, 0.3], [s * 0.31, 0.4, -0.275], 0.028);
        });
      }
    },
  },
  {
    name: 'hopper', pivot: [0, 0.62, 0],
    draw: p => {
      const ring = (w: number, d: number, y: number): V[] => [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d]];
      p.use('kraft').col('board').loft([ring(0.15, 0.15, 0.6), ring(0.37, 0.33, 0.88)]);
      // Open at the top, with the coal inside.
      p.col('board'); for (const s of [-1, 1]) p.box(0.76, 0.22, 0.045, 0, 0.88, s * 0.33).box(0.045, 0.22, 0.62, s * 0.357, 0.88, 0);
      p.use('paper').col('ink').box(0.68, 0.02, 0.62, 0, 0.9);
      p.col('livery'); for (const s of [-1, 1]) p.box(0.8, 0.055, 0.06, 0, 1.085, s * 0.33).box(0.06, 0.055, 0.66, s * 0.36, 1.085, 0);
    },
  },
  {
    name: 'coal', parent: 'hopper', pivot: [0, 0.95, 0],
    draw: p => p.piece(0.02, () => {
      p.col('ink').box(0.66, 0.14, 0.58, 0, 0.9, 0, 0.92);
      for (let i = 0; i < 14; i++) {
        const h = (k: number) => { const x = Math.sin(i * 91.7 + k * 47.3) * 9871.3; return x - Math.floor(x); }, r = 0.07 + h(5) * 0.035;
        p.at(-0.24 + (i % 4) * 0.16 + (h(1) - 0.5) * 0.06, 1.04 + h(4) * 0.05 + (i > 11 ? 0.07 : 0), -0.19 + Math.floor(i / 4) * 0.125, () => p.col('soot', 0.8 + h(6) * 0.5).stack(5, [[0.5 * r, -0.5 * r], [r, 0.1 * r], [0.45 * r, 0.9 * r]]), h(2) * 3, h(3) * 0.8);
      }
    }),
  },
  {
    name: 'chute', pivot: [0, 0.74, -0.2], move: MOVE.swingX + 0.55,
    draw: p => {
      const from: V = [0, 0.74, -0.2], to: V = [0, 0.53, -0.63];
      p.col('slate'); stick(p, from, to, 0.2, 0.025);
      p.col('steel'); for (const s of [-1, 1]) stick(p, [s * 0.11, from[1] + 0.035, from[2]], [s * 0.11, to[1] + 0.035, to[2]], 0.025, 0.08);
      p.fine(() => { p.col('woodD').box(0.27, 0.035, 0.035, 0, 0.505, -0.64); });
    },
  },
  ...(v ? [{
    name: 'ladder', pivot: [(v === 1 ? -1 : 1) * 0.44, 0.04, 0] as V,
    draw: (p: Paper) => p.fine(() => {
      const s = v === 1 ? -1 : 1;
      p.col('liner'); for (const z of [-0.08, 0.1]) stick(p, [s * 0.45, 0.04, z], [s * 0.39, 1.12, z], 0.024);
      for (let i = 1; i < 8; i++) { const t = i / 8; p.box(0.018, 0.018, 0.18, s * (0.45 - 0.06 * t), 0.04 + 1.08 * t, 0.01); }
    }),
  }] : []),
  ...(v === 2 ? [{
    name: 'sacks', pivot: [-0.38, 0.04, 0.34] as V,
    draw: (p: Paper) => p.fine(() => { for (const [x, z] of [[-0.39, 0.34], [-0.4, 0.14]]) p.col('liner').stack(6, [[0.07, 0], [0.09, 0.09], [0.028, 0.17], [0.045, 0.21]], x, 0.04, z); }),
  }] : []),
];

const diesel = (v: number): Model => {
  /** The pump and its hose swap sides. */
  const m = v === 1 ? -1 : 1;
  return [
  base(0.9, 0.9),
  {
    name: 'stand', pivot: [0, 0.04, 0.16],
    draw: p => {
      p.col('wood');
      for (const x of [-0.24, 0.24]) {
        for (const z of [-1, 1]) stick(p, [x, 0.04, 0.16 + z * 0.22], [x, 0.66, 0.16 + z * 0.12], 0.065);
        p.box(0.09, 0.055, 0.36, x, 0.6, 0.16);
        p.fine(() => { stick(p, [x, 0.12, -0.02], [x, 0.56, 0.3], 0.028); stick(p, [x, 0.12, 0.34], [x, 0.56, 0.02], 0.028); });
      }
      p.col('woodD'); stick(p, [-0.24, 0.34, 0.31], [0.24, 0.34, 0.31], 0.035);
    },
  },
  {
    name: 'tank', pivot: [0, 0.89, 0.16],
    draw: p => {
      p.use('kraft').col('grey').tubeX(12, 0.245, 0.245, -0.36, 0.36, 0.89, 0.16).use('paper');
      p.col('greyD').tubeX(12, 0.2, 0.245, -0.41, -0.36, 0.89, 0.16).tubeX(12, 0.245, 0.2, 0.36, 0.41, 0.89, 0.16);
      p.col('livery'); for (const x of [-0.22, 0.22]) p.tubeX(12, 0.256, 0.256, x - 0.055, x + 0.055, 0.89, 0.16);
      // A gold ring for as long as there's fuel in it.
      p.piece(0.02, () => p.col('gold').tubeX(12, 0.253, 0.253, -0.045, 0.045, 0.89, 0.16));
    },
  },
  { name: 'filler-cap', parent: 'tank', pivot: [-0.08, 1.13, 0.16], draw: p => { p.col('greyD').drum(8, 0.065, 0.065, 0.055, -0.08, 1.11, 0.16); p.col('steel').drum(8, 0.078, 0.078, 0.022, -0.08, 1.165, 0.16); } },
  {
    name: 'pump', pivot: [m * 0.24, 0.04, -0.27],
    draw: p => {
      p.col('greyD').box(0.24, 0.07, 0.2, m * 0.24, 0.04, -0.27);
      p.col('grey').box(0.18, 0.46, 0.14, m * 0.24, 0.11, -0.27);
      p.col('navy').box(0.21, 0.05, 0.17, m * 0.24, 0.57, -0.27);
      p.pane(0.12, 0.11, m * 0.24, 0.4, -0.345, 'bone', 0.012);
      p.fine(() => { p.col('ink').box(0.012, 0.055, 0.008, m * 0.24, 0.45, -0.354).box(0.1, 0.03, 0.008, m * 0.24, 0.3, -0.345); p.col('steel'); cord(p, [[m * 0.24, 0.66, -0.27], [m * 0.24, 0.66, 0.12]], 0.03); p.box(0.03, 0.06, 0.03, m * 0.24, 0.6, -0.27); });
    },
  },
  {
    name: 'hose', pivot: [m * 0.34, 0.34, -0.27], move: MOVE.outX - 0.6,
    draw: p => { p.col('ink'); cord(p, ([[0.33, 0.34, -0.27], [0.4, 0.22, -0.3], [0.42, 0.12, -0.39], [0.37, 0.14, -0.47], [0.31, 0.3, -0.5], [0.29, 0.5, -0.5]] as V[]).map(([x, y, z]): V => [m * x, y, z]), 0.028); },
  },
  {
    name: 'nozzle', parent: 'hose', pivot: [m * 0.29, 0.52, -0.5],
    draw: p => { p.col('brass'); stick(p, [m * 0.29, 0.46, -0.49], [m * 0.29, 0.55, -0.52], 0.055); stick(p, [m * 0.29, 0.55, -0.52], [m * 0.25, 0.56, -0.64], 0.03); },
  },
  ...(v ? [{
    name: 'barrel', pivot: [-m * 0.36, 0.04, -0.26] as V,
    draw: (p: Paper) => { p.col(v === 1 ? 'navy' : 'rust').drum(8, 0.085, 0.085, 0.24, -m * 0.31, 0.04, -0.28); p.col('brass').drum(8, 0.092, 0.092, 0.035, -m * 0.31, 0.14, -0.28); },
  }] : []),
  ];
};

// ---- The waiting siding

const siding = (v: number): Model => [
  base(0.96, 0.78),
  {
    name: 'track', pivot: [0, 0.04, 0],
    draw: p => {
      p.col('wood'); for (let i = 0; i < 6; i++) p.box(0.085, 0.03, 0.56, -0.36 + i * 0.15, 0.04, -0.05);
      p.col('steel'); for (const z of [-0.22, 0.12]) p.box(0.94, 0.055, 0.035, 0, 0.07, z);
    },
  },
  {
    name: 'buffer', pivot: [-0.24, 0.07, -0.05],
    draw: p => {
      p.col('wood');
      for (const z of [-0.22, 0.12]) { p.box(0.075, 0.34, 0.075, -0.25, 0.07, z); stick(p, [-0.46, 0.09, z], [-0.27, 0.31, z], 0.06); }
      p.col('woodD').box(0.11, 0.11, 0.56, -0.24, 0.36, -0.05);
      p.col('brick'); for (const z of [-0.22, 0.12]) p.box(0.04, 0.085, 0.085, -0.175, 0.37, z);
      p.fine(() => { p.col('bone'); for (const z of [-0.14, -0.05, 0.04]) p.box(0.115, 0.115, 0.035, -0.24, 0.3575, z); });
    },
  },
  {
    name: 'sign', pivot: [v === 1 ? 0.04 : 0.33, 0.04, 0.27],
    draw: p => p.at(v === 1 ? -0.29 : 0, 0, 0, () => {
      p.col('wood').box(0.055, 0.66, 0.055, 0.33, 0.04, 0.27);
      p.col('livery').box(0.36, 0.2, 0.04, 0.33, 0.66, 0.27);
      p.col('bone').box(0.29, 0.13, 0.052, 0.33, 0.695, 0.27);
      p.fine(() => { p.col('ink'); for (const x of [0.25, 0.31, 0.39]) p.box(0.04, 0.02, 0.056, x, 0.75, 0.27); p.col('woodD').box(0.075, 0.035, 0.075, 0.33, 0.86, 0.27); });
    }),
  },
  // Spare sleepers, or a lamp on the buffer beam.
  ...(v === 1 ? [{
    name: 'spares', pivot: [0.32, 0.04, 0.27] as V,
    draw: (p: Paper) => p.fine(() => { for (let i = 0; i < 3; i++) p.col(i % 2 ? 'wood' : 'woodD').box(0.26, 0.035, 0.09, 0.3 + (i % 2) * 0.02, 0.04 + i * 0.037, 0.29); }),
  }] : v === 2 ? [{
    name: 'lamp', pivot: [-0.24, 0.47, 0.18] as V,
    draw: (p: Paper) => { p.col('navy').box(0.075, 0.025, 0.075, -0.24, 0.47, 0.18).box(0.085, 0.025, 0.085, -0.24, 0.565, 0.18); p.lit(() => p.col('gold').box(0.055, 0.07, 0.055, -0.24, 0.495, 0.18)); },
  }] : []),
];

// ---- The storage yard

const CRATES: [x: number, y: number, z: number, s: number, c: Colour, trim: Colour, yaw: number][] = [
  [-0.31, 0.04, 0.02, 0.22, 'board', 'woodD', 0.05],
  [0.31, 0.04, 0.16, 0.22, 'brass', 'woodD', -0.12],
  [-0.31, 0.04, 0.27, 0.23, 'liner', 'woodD', -0.08],
  [0.29, 0.04, -0.2, 0.2, 'brick', 'soot', 0.14],
  [-0.3, 0.27, 0.14, 0.2, 'board', 'woodD', -0.18],
  [-0.05, 0.04, 0.3, 0.2, 'brass', 'woodD', 0.1],
  [0.31, 0.26, 0.15, 0.17, 'liner', 'woodD', 0.2],
  [-0.3, 0.04, -0.24, 0.19, 'board', 'woodD', 0.22],
];
const yard = (v: number): Model => [
  base(0.96, 0.96),
  {
    name: 'tower', pivot: [-0.02, 0.04, 0.06],
    draw: p => {
      p.col('wood');
      for (const x of [-0.15, 0.11]) for (const z of [-0.07, 0.19]) p.box(0.06, 0.66, 0.06, x, 0.04, z);
      p.box(0.4, 0.07, 0.4, -0.02, 0.7, 0.06);
      p.fine(() => { p.col('woodD'); for (const z of [-0.07, 0.19]) { stick(p, [-0.14, 0.5, z], [-0.04, 0.69, z], 0.03); stick(p, [0.1, 0.5, z], [0, 0.69, z], 0.03); } });
    },
  },
  // The crane swings about the middle of its turntable while a train is being dealt with.
  { name: 'crane', move: MOVE.spinY, pivot: [-0.02, 0.77, 0.06], draw: p => { p.col('woodD').drum(10, 0.15, 0.15, 0.05, -0.02, 0.77, 0.06); p.col('wood').drum(10, 0.11, 0.11, 0.035, -0.02, 0.82, 0.06); } },
  {
    name: 'cab', parent: 'crane', pivot: [-0.12, 0.85, 0.06],
    draw: p => {
      p.col('livery').box(0.24, 0.17, 0.22, -0.13, 0.855, 0.06);
      p.col('woodD').box(0.27, 0.03, 0.25, -0.13, 1.025, 0.06);
      p.fine(() => { for (const s of [-1, 1]) p.pane(0.09, 0.08, -0.08, 0.91, 0.06 + s * 0.113, 'slate', 0.008); });
    },
  },
  {
    name: 'arm', parent: 'crane', pivot: [0.02, 0.9, 0.06],
    draw: p => {
      p.col('wood');
      for (const z of [0, 0.12]) stick(p, [0.0, 0.88, z], [0.46, 1.34, 0.06], 0.045);
      p.col('woodD'); stick(p, [-0.14, 1.04, 0.06], [-0.04, 1.3, 0.06], 0.045); stick(p, [-0.04, 1.3, 0.06], [0.46, 1.34, 0.06], 0.025);
      p.col('brass').tubeZ(8, 0.045, 0.045, 0.035, 0.085, 1.33, 0.46);
      p.fine(() => { p.col('wood'); stick(p, [0.1, 0.98, 0.03], [0.2, 1.18, 0.05], 0.022); stick(p, [0.2, 1.18, 0.05], [0.28, 1.16, 0.05], 0.022); stick(p, [-0.04, 1.3, 0.06], [-0.2, 1.05, 0.06], 0.018); });
    },
  },
  // Hung from the arm, it goes round with the crane, so it has the crane's pivot.
  { name: 'cable', parent: 'arm', move: MOVE.hoist, pivot: [-0.02, 0.77, 0.06], draw: p => { p.col('ink').box(0.014, 0.42, 0.014, 0.49, 0.91, 0.06); } },
  {
    name: 'hook', parent: 'cable', pivot: [0.49, 0.91, 0.06],
    draw: p => {
      p.col('brass').box(0.07, 0.08, 0.05, 0.49, 0.83, 0.06);
      p.col('steel'); cord(p, [[0.49, 0.83, 0.06], [0.49, 0.77, 0.06], [0.53, 0.74, 0.06], [0.55, 0.78, 0.06]], 0.022);
    },
  },
  { name: 'load', parent: 'hook', move: MOVE.load, pivot: [-0.02, 0.77, 0.06], draw: p => { crate(p, 0.53, 0.57, 0.06, 0.17, 'brass', 'woodD', 0.1); } },
  {
    name: 'pallet', pivot: [0.05, 0.04, -0.3],
    draw: p => {
      p.col('wood'); for (const x of [-0.09, 0.05, 0.19]) p.box(0.045, 0.035, 0.24, x, 0.04, -0.3);
      p.col('liner'); for (const z of [-0.39, -0.3, -0.21]) p.box(0.34, 0.022, 0.07, 0.05, 0.075, z);
    },
  },
  // Crates turn up one at a time as the yard fills.
  ...CRATES.map(([at, y, z, s, c, trim, turn], i): Part => {
    // Mirrored for one, and in the other colours swapped round.
    const x = v === 1 ? -at : at, yaw = v === 1 ? -turn : turn;
    const colour: Colour = v === 2 && c !== 'brick' ? (c === 'board' ? 'liner' : c === 'liner' ? 'brass' : 'board') : c;
    return { name: `crate-${i + 1}`, pivot: [x, y, z], draw: p => p.piece(0.04 + i * 0.11, () => { crate(p, x, y, z, s, colour, trim, yaw); }) };
  }),
];

// ---- The waypoint

const waypoint = (v: number): Model => [
  { name: 'foot', pivot: [0, 0, 0], draw: p => { p.use('kraft').col('bed').drum(10, 0.14, 0.14, 0.035).use('paper'); p.col('wood').drum(10, 0.075, 0.06, 0.035, 0, 0.035); } },
  {
    name: 'pole', pivot: [0, 0.07, 0],
    draw: p => {
      p.col('liner').drum(8, 0.028, 0.028, 1.09, 0, 0.06);
      p.col('brass').drum(8, 0.048, 0.048, 0.028, 0, 1.14);
      p.col('livery').stack(8, [[0.025, 0], [0.055, 0.04], [0.055, 0.075], [0.025, 0.11]], 0, 1.165);
    },
  },
  {
    name: 'flag', pivot: [0, 0.9, 0], move: MOVE.rockX,
    draw: p => {
      p.col('livery'); flat(p, [[0.02, 0.68], [0.42, 0.82], [0.42, 1.0], [0.02, 1.14]], 0, 0.018);
      p.col('gold'); flat(p, [[0.42, 0.82], [0.62, 0.91], [0.42, 1.0]], 0, 0.018);
      p.box(0.075, 0.47, 0.06, 0.015, 0.675, 0);
      // The badge: a shield, a diamond or a roundel.
      if (v === 0) {
        p.col('gold'); flat(p, [[0.15, 0.99], [0.29, 0.99], [0.29, 0.9], [0.22, 0.82], [0.15, 0.9]], 0, 0.032);
        p.col('bone'); flat(p, [[0.172, 0.97], [0.268, 0.97], [0.268, 0.907], [0.22, 0.852], [0.172, 0.907]], 0, 0.042);
      } else {
        const badge = (r: number): [number, number][] => Array.from({ length: v === 1 ? 4 : 10 }, (_, i) => { const a = (i / (v === 1 ? 4 : 10)) * Math.PI * 2; return [0.22 + Math.sin(a) * r * (v === 1 ? 1.2 : 1), 0.91 + Math.cos(a) * r * (v === 1 ? 1.2 : 1)]; });
        p.col('gold'); flat(p, badge(0.085), 0, 0.032);
        p.col('bone'); flat(p, badge(0.056), 0, 0.042);
      }
    },
  },
];

// ---- The substation

/** A stack of ribbed cyan insulators on a stem. The stem reaches down inside the box, so it can pump up and down. */
const insulators = (p: Paper, x: number, y: number, z: number) => {
  if (p.detail) return void p.col('cyan', 1.6).box(0.085, 0.31, 0.085, x, y - 0.14, z);
  p.col('steel').box(0.022, 0.32, 0.022, x, y - 0.14, z);
  p.col('cyanD', 1.5).drum(8, 0.028, 0.028, 0.11, x, y + 0.035, z);
  for (let i = 0; i < 3; i++) p.col('cyan', 1.6).drum(8, 0.052 - i * 0.006, 0.047 - i * 0.006, 0.02, x, y + 0.04 + i * 0.037, z);
  p.col('steel').box(0.025, 0.035, 0.025, x, y + 0.145, z);
};
const substation = (v: number): Model => [
  base(0.96, 0.96),
  {
    name: 'fence', pivot: [0, 0.04, 0],
    draw: p => {
      p.col('wood');
      for (const [x, z] of [[-0.43, -0.43], [0, -0.43], [0.43, -0.43], [0.43, 0], [0.43, 0.43], [0.08, 0.43], [-0.22, 0.43], [-0.43, 0.43], [-0.43, 0]]) p.box(0.045, 0.27, 0.045, x, 0.04, z);
      const rail = (y: number) => { p.box(0.86, 0.028, 0.025, 0, y, -0.43).box(0.025, 0.028, 0.86, 0.43, y, 0).box(0.025, 0.028, 0.86, -0.43, y, 0).box(0.36, 0.028, 0.025, 0.25, y, 0.43).box(0.21, 0.028, 0.025, -0.33, y, 0.43); };
      rail(0.23);
      p.fine(() => rail(0.12));
    },
  },
  {
    name: 'gate', pivot: [v === 1 ? 0.08 : -0.22, 0.04, 0.43],
    draw: p => p.at(v === 1 ? 0.08 : -0.22, 0.04, 0.43, () => {
      const k = v === 1 ? -1 : 1;
      p.col('wood'); p.box(0.28, 0.028, 0.022, k * 0.14, 0.19, 0).box(0.28, 0.028, 0.022, k * 0.14, 0.08, 0).box(0.028, 0.2, 0.024, k * 0.27, 0.04, 0);
      p.fine(() => stick(p, [k * 0.01, 0.09, 0], [k * 0.27, 0.2, 0], 0.022));
    }, v === 1 ? 0.35 : v === 2 ? -0.08 : -0.35),
  },
  ...(v ? [{
    name: 'warning', pivot: [v === 1 ? -0.33 : 0.25, 0.2, 0.445] as V,
    draw: (p: Paper) => p.fine(() => { const x = v === 1 ? -0.33 : 0.25; p.col('gold').box(0.13, 0.11, 0.012, x, 0.14, 0.45); p.col('ink').face([[x, 0.235, 0.458], [x - 0.032, 0.165, 0.458], [x + 0.032, 0.165, 0.458]], [x, 0.19, 0]); }),
  }] : []),
  {
    name: 'transformer', pivot: [-0.18, 0.04, -0.02],
    draw: p => {
      p.col('greyD').box(0.34, 0.05, 0.42, -0.18, 0.04, -0.02);
      p.col('livery').surf('rivets').box(0.3, 0.34, 0.36, -0.18, 0.09, -0.02);
      p.col('grey').box(0.33, 0.035, 0.39, -0.18, 0.43, -0.02);
      p.fine(() => p.col('bone').box(0.11, 0.15, 0.012, -0.18, 0.19, 0.165));
      p.fine(() => p.col('gold').face([[-0.18, 0.32, 0.174], [-0.225, 0.24, 0.174], [-0.175, 0.24, 0.174]], [-0.18, 0.28, 0]));
    },
  },
  {
    name: 'cooler', pivot: [0.19, 0.04, 0.1],
    draw: p => {
      p.col('greyD').box(0.3, 0.05, 0.36, 0.19, 0.04, 0.1);
      p.col('grey').box(0.24, 0.27, 0.26, 0.19, 0.09, 0.08);
      p.col('greyD').box(0.27, 0.03, 0.29, 0.19, 0.36, 0.08);
      p.col('liner'); for (let i = 0; i < 6; i++) p.box(0.018, 0.25, 0.08, 0.09 + i * 0.04, 0.09, 0.25);
    },
  },
  {
    // These pump while there's power on the wires nearby, and sink when there's none.
    name: 'insulators', move: MOVE.bob, pivot: [0, 0.5, 0],
    draw: p => { for (const [x, z] of [[-0.25, -0.1], [-0.11, -0.02], [-0.22, 0.08]]) insulators(p, x, 0.47, z); for (const x of [0.13, 0.26]) insulators(p, x, 0.4, 0.07); },
  },
  {
    name: 'gantry', pivot: [0, 0.04, -0.31],
    draw: p => {
      p.col('steel'); for (const x of [-0.34, 0.34]) p.box(0.045, 0.96, 0.045, x, 0.04, -0.31);
      p.box(0.76, 0.045, 0.045, 0, 0.98, -0.31);
      for (const x of [-0.22, 0, 0.22]) { p.col('cyanD', 1.5).drum(8, 0.03, 0.03, 0.075, x, 1.025, -0.31); p.col('cyan', 1.6).drum(8, 0.045, 0.045, 0.02, x, 1.045, -0.31); }
      p.fine(() => { p.col('ink'); cord(p, [[-0.22, 1.1, -0.31], [-0.24, 0.86, -0.22], [-0.25, 0.64, -0.1]], 0.012); cord(p, [[0, 1.1, -0.31], [-0.06, 0.84, -0.2], [-0.11, 0.64, -0.02]], 0.012); cord(p, [[0.22, 1.1, -0.31], [0.15, 0.8, -0.14], [0.13, 0.57, 0.07]], 0.012); });
    },
  },
];

// ---- The pole that carries the wire. The track is towards +x, 0.56 of a square away, and the wire is 1.16 up.

/** `live` wires have cyan insulators. */
const mast = (live: boolean): Model => {
  const bead = (p: Paper, x: number, y: number, z: number) => { for (let i = 0; i < 3; i++) p.col(live ? 'cyan' : 'bone', live ? 1.6 : 1).box(0.022, 0.075, 0.075, x + i * 0.033, y - 0.0375, z); };
  return [
    { name: 'foot', pivot: [0, 0, 0], draw: p => { p.col('slate').box(0.17, 0.025, 0.17); p.col('navy').box(0.11, 0.15, 0.11, 0, 0.025, 0, 0.82); } },
    {
      name: 'post', pivot: [0, 0.17, 0],
      draw: p => {
        p.col('steel');
        if (p.detail) p.box(0.07, 1.16, 0.07, 0, 0.17);
        else {
          for (const x of [-0.033, 0.033]) for (const z of [-0.033, 0.033]) stick(p, [x, 0.17, z], [x, 1.33, z], 0.018);
          p.col('greyD'); for (let i = 0; i < 6; i++) { const y = 0.19 + i * 0.185, s = i % 2 ? 1 : -1; for (const z of [-0.033, 0.033]) stick(p, [-0.033 * s, y, z], [0.033 * s, y + 0.185, z], 0.01); }
        }
        p.col('slate').box(0.1, 0.05, 0.1, 0, 1.33);
      },
    },
    { name: 'arm', pivot: [0.04, 1.25, 0], draw: p => { p.col('slate'); stick(p, [0.03, 1.25, 0], [0.64, 1.25, 0], 0.028); bead(p, 0.085, 1.25, 0); } },
    { name: 'brace', parent: 'arm', pivot: [0.04, 1.03, 0], draw: p => { p.col('slate'); stick(p, [0.03, 1.03, 0], [0.4, 1.245, 0], 0.022); p.fine(() => bead(p, 0.075, 1.065, 0)); } },
    { name: 'wire-holder', parent: 'arm', pivot: [0.56, 1.25, 0], draw: p => { p.col('steel').box(0.018, 0.09, 0.018, 0.56, 1.16, 0); for (let i = 0; i < 2; i++) p.col(live ? 'cyan' : 'bone', live ? 1.6 : 1).box(0.065, 0.018, 0.065, 0.56, 1.18 + i * 0.03, 0); } },
  ];
};

// ---- Signals. The arm faces the driver, towards +z, and everything else stands behind it.

export type Signalling = 'block' | 'chain' | 'priority';
/** A semaphore arm with its coloured glasses. It's turned about the post by MOVE.arm. */
const semaphore = (name: string, y: number, colour: Colour, tail: boolean): Part => ({
  name, move: MOVE.arm, pivot: [0, y, 0],
  draw: p => {
    const z = 0.055;
    p.col(colour);
    if (tail) { flat(p, [[-0.03, y - 0.05], [0.37, y - 0.062], [0.37, y + 0.062], [-0.03, y + 0.05]], z, 0.03); flat(p, [[0.37, y - 0.062], [0.47, y - 0.062], [0.37, y]], z, 0.03); flat(p, [[0.37, y], [0.47, y + 0.062], [0.37, y + 0.062]], z, 0.03); }
    else { flat(p, [[-0.03, y - 0.05], [0.39, y - 0.06], [0.39, y + 0.06], [-0.03, y + 0.05]], z, 0.03); flat(p, [[0.39, y - 0.06], [0.47, y], [0.39, y + 0.06]], z, 0.03); }
    // The white chevron, or for a chain signal a bar.
    p.col('bone');
    if (tail) { flat(p, [[0.24, y - 0.058], [0.29, y - 0.059], [0.34, y], [0.29, y]], z, 0.036); flat(p, [[0.29, y], [0.34, y], [0.29, y + 0.059], [0.24, y + 0.058]], z, 0.036); }
    else flat(p, [[0.27, y - 0.057], [0.33, y - 0.058], [0.33, y + 0.058], [0.27, y + 0.057]], z, 0.036);
    p.col('navy').tubeZ(8, 0.072, 0.072, 0.035, 0.07, y, -0.07);
    p.lit(() => p.col('brick').tubeZ(8, 0.032, 0.032, 0.062, 0.082, y + 0.022, -0.085));
    p.fine(() => { p.col('teal').tubeZ(8, 0.026, 0.026, 0.062, 0.078, y - 0.034, -0.062); p.col('steel').tubeZ(6, 0.016, 0.016, 0.06, 0.085, y, 0); });
  },
});
const signal = (kind: Signalling): Model => {
  const top = kind === 'block' ? 1.0 : 1.2;
  const parts: Model = [
    { name: 'foot', pivot: [0, 0, 0], draw: p => { p.col('livery').box(0.15, 0.045, 0.15); p.col('navy').box(0.1, 0.17, 0.1, 0, 0.045, 0, 0.85); } },
    { name: 'post', pivot: [0, 0.2, 0], draw: p => { p.col('wood').box(0.062, top - 0.2, 0.062, 0, 0.2); } },
    { name: 'finial', pivot: [0, top, 0], draw: p => { p.col('livery').box(0.092, 0.035, 0.092, 0, top).stack(4, [[0.066, 0], [0.004, 0.085]], 0, top + 0.035); } },
    {
      name: 'ladder', pivot: [0, 0.04, -0.17],
      draw: p => p.fine(() => {
        p.col('liner'); for (const x of [-0.052, 0.052]) stick(p, [x, 0.04, -0.17], [x, 0.76, -0.052], 0.018);
        for (let i = 1; i < 7; i++) { const t = i / 7; p.box(0.1, 0.014, 0.014, 0, 0.04 + t * 0.72, -0.17 + t * 0.118); }
      }),
    },
    { name: 'counterweight', pivot: [0, 0.46, 0], draw: p => p.fine(() => { p.col('steel'); stick(p, [0, 0.46, 0.04], [-0.17, 0.46, 0.04], 0.016); p.col('grey').box(0.07, 0.065, 0.055, -0.19, 0.427, 0.04); }) },
    semaphore('arm', 0.84, 'brick', true),
  ];
  if (kind === 'chain') parts.push(semaphore('upper-arm', 1.07, 'navy', false));
  if (kind === 'priority') parts.push({ name: 'pennant', pivot: [0, 1.07, 0], draw: p => { p.col('gold'); flat(p, [[0.03, 0.96], [0.36, 1.07], [0.03, 1.18]], 0, 0.022); } });
  return parts;
};

/** The ones that come in variations. */
export const VARIED = { depot, coal, diesel, siding, yard, waypoint, substation };
export const CRAFTED = {
  block: signal('block'), chain: signal('chain'), priority: signal('priority'),
  mastLive: mast(true), mastDead: mast(false),
};
