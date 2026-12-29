/**
 * The engines, each made of named parts in the way crafted.ts makes the things beside the track. Wheels, side rods and
 * roof fans move; the cab, tender and roof arm are parts of their own, ready to.
 *
 * An engine looks along +x and takes one square of track. `livery` is the owner's colour.
 */
import type { EngineId } from '../../sim/data.ts';
import { stick, whole, type Model, type Part } from './crafted.ts';
import type { Recipe } from './models.ts';
import { CRANK, MOVE, type Colour, type Paper } from './paper.ts';

type V = [number, number, number];
export const SIDES = [-1, 1] as const;

// ---- Bits shared by them all

/** A pair of card disc wheels on one axle. `spokes` are what show it turning. */
export const axle = (name: string, x: number, r: number, z = 0.2): Part => ({
  name, pivot: [x, r, 0], move: MOVE.spinZ,
  draw: p => {
    for (const s of SIDES) {
      p.col('wood').tubeZ(10, r, r, s * z - 0.022, s * z + 0.022, r, x);
      p.fine(() => {
        p.col('liner').tubeZ(10, r * 0.78, r * 0.78, s * z + s * 0.018, s * z + s * 0.028, r, x);
        p.col('woodD').box(r * 1.5, r * 0.17, 0.008, x, r * 0.915, s * (z + 0.031)).box(r * 0.17, r * 1.5, 0.008, x, r * 0.25, s * (z + 0.031));
        p.col('bed').tubeZ(8, r * 0.26, r * 0.26, s * z + s * 0.028, s * z + s * 0.04, r, x);
      });
    }
  },
});
/** The rod that joins the driving wheels and goes round with them. It's drawn where it is with its pins to the fore. */
const rod = (s: 1 | -1, x0: number, x1: number, y: number, z = 0.247): Part => ({
  name: s < 0 ? 'rod-left' : 'rod-right', pivot: [x0, y, s * z], move: MOVE.crank,
  draw: p => p.fine(() => {
    p.col('liner').box(x1 - x0 + 0.04, 0.026, 0.012, (x0 + x1) / 2 + CRANK, y - 0.013, s * z);
    for (const x of [x0, x1]) p.col('bed').tubeZ(8, 0.022, 0.022, s * z - 0.01, s * z + 0.012, y, x + CRANK);
  }),
});
/** A buffer on each side of one end, reaching out to `to`. */
export const buffers = (p: Paper, from: number, to: number, y = 0.2) => p.fine(() => {
  const d = Math.sign(to - from);
  for (const z of [-0.14, 0.14]) {
    p.col('wood').tubeX(6, 0.022, 0.022, Math.min(from, to), Math.max(from, to), y, z);
    p.col('liner').tubeX(8, 0.045, 0.045, Math.min(to - d * 0.022, to), Math.max(to - d * 0.022, to), y, z);
  }
});
/** A thin gold line round a panel on a side. */
export const lining = (p: Paper, x0: number, x1: number, y0: number, y1: number, z: number) => p.fine(() => {
  p.col('gold');
  p.box(x1 - x0, 0.012, 0.006, (x0 + x1) / 2, y0, z).box(x1 - x0, 0.012, 0.006, (x0 + x1) / 2, y1 - 0.012, z);
  p.box(0.012, y1 - y0, 0.006, x0 + 0.006, y0, z).box(0.012, y1 - y0, 0.006, x1 - 0.006, y0, z);
});
/** A window that lights up after dark, with a kraft frame, on a side. */
export const window_ = (p: Paper, w: number, h: number, x: number, y: number, z: number) => {
  p.fine(() => p.col('liner').box(w + 0.026, h + 0.026, 0.008, x, y - 0.013, z));
  p.lit(() => p.col('bone').box(w, h, 0.014, x, y, z));
};
/** A window on an end or a sloping nose, given by its corners, which stand a little proud of what's behind. */
export const glass = (p: Paper, pts: V[], inside: V) => p.lit(() => p.col('bone').face(pts, inside));
/** A folded roof, curved from side to side. */
export const arched = (p: Paper, x0: number, x1: number, y: number, half: number, rise: number) => {
  p.endways([[-half, y], [half, y], [half * 0.74, y + rise * 0.7], [half * 0.3, y + rise], [-half * 0.3, y + rise], [-half * 0.74, y + rise * 0.7]], x0, x1);
};
/** A paper dome with a little knob. */
const dome = (p: Paper, x: number, y: number, r: number, h: number, c: Colour) => {
  p.col(c).stack(10, [[r, 0], [r, h * 0.55], [r * 0.76, h * 0.85], [r * 0.34, h]], x, y);
  p.fine(() => p.col('liner').drum(6, 0.018, 0.012, 0.03, x, y + h - 0.004));
};
/** A tall chimney with a gold band and a lip. */
const chimney = (p: Paper, x: number, y: number, top: number) => {
  p.col('livery').stack(10, [[0.082, 0], [0.058, 0.07], [0.056, top - y - 0.1]], x, y);
  p.col('brass').drum(10, 0.07, 0.07, 0.045, x, top - 0.11);
  p.col('navy').drum(10, 0.062, 0.082, 0.075, x, top - 0.065);
  p.col('soot').drum(10, 0.055, 0.055, 0.006, x, top + 0.006);
};

// ---- Little steam

const STEAM1: Model = [
  axle('wheels-back', -0.2, 0.11), axle('wheels-middle', 0.05, 0.11), axle('wheels-front', 0.3, 0.085),
  rod(-1, -0.2, 0.05, 0.11), rod(1, -0.2, 0.05, 0.11),
  {
    name: 'frame', pivot: [0, 0.17, 0],
    draw: p => {
      p.col('navy').box(0.88, 0.055, 0.34, -0.01, 0.15);
      p.col('brick').box(0.89, 0.04, 0.48, -0.01, 0.2);
      p.col('brick').box(0.05, 0.11, 0.48, 0.41, 0.13).box(0.05, 0.11, 0.48, -0.44, 0.13);
      buffers(p, 0.43, 0.5, 0.19); buffers(p, -0.46, -0.5, 0.19);
    },
  },
  {
    // The slats that sweep the line.
    name: 'guard', pivot: [0.44, 0.14, 0],
    draw: p => {
      p.col('brick');
      for (const z of [-0.18, -0.09, 0, 0.09, 0.18]) stick(p, [0.43, 0.15, z], [0.5, 0.025, z], 0.028);
      p.box(0.03, 0.028, 0.41, 0.492, 0.015);
    },
  },
  {
    name: 'boiler', pivot: [0.16, 0.43, 0],
    draw: p => {
      p.col('livery').tubeX(12, 0.17, 0.17, -0.1, 0.34, 0.43);
      p.col('livery').box(0.4, 0.09, 0.2, 0.12, 0.23);
      p.col('soot').tubeX(12, 0.178, 0.178, 0.33, 0.43, 0.43);
      p.col('navy').tubeX(12, 0.135, 0.115, 0.43, 0.455, 0.43);
      p.col('brass'); for (const x of [0.06, 0.23]) p.tubeX(12, 0.176, 0.176, x, x + 0.022, 0.43);
      p.fine(() => {
        p.col('brick').box(0.014, 0.09, 0.022, 0.462, 0.385).box(0.014, 0.022, 0.075, 0.462, 0.42);
        p.col('liner'); for (const s of SIDES) stick(p, [-0.08, 0.53, s * 0.182], [0.38, 0.53, s * 0.182], 0.014);
      });
    },
  },
  {
    name: 'tanks', pivot: [0.04, 0.24, 0],
    draw: p => {
      for (const s of SIDES) { p.col('livery').box(0.3, 0.2, 0.08, 0.01, 0.24, s * 0.195); lining(p, -0.12, 0.14, 0.265, 0.415, s * 0.238); }
      p.fine(() => { p.col('brass'); for (const s of SIDES) p.tubeZ(10, 0.06, 0.06, s * 0.21 - 0.006, s * 0.21 + 0.006, 0.22, 0.27); });
    },
  },
  {
    name: 'chimney', pivot: [0.28, 0.57, 0],
    draw: p => chimney(p, 0.28, 0.57, 1.06),
  },
  {
    name: 'domes', pivot: [0.09, 0.59, 0],
    draw: p => {
      dome(p, 0.09, 0.58, 0.082, 0.17, 'brick');
      p.fine(() => p.col('brass').drum(8, 0.024, 0.024, 0.11, -0.04, 0.58).drum(8, 0.034, 0.02, 0.03, -0.04, 0.69));
    },
  },
  {
    name: 'lamp', pivot: [0.42, 0.62, 0],
    draw: p => {
      p.col('brick').box(0.07, 0.09, 0.09, 0.41, 0.59);
      p.lit(() => p.col('bone').tubeX(8, 0.032, 0.032, 0.445, 0.456, 0.635));
    },
  },
  {
    // Open at the sides, with a wall ahead and behind.
    name: 'cab', pivot: [-0.27, 0.23, 0],
    draw: p => {
      p.col('livery').box(0.035, 0.58, 0.48, -0.115, 0.23).box(0.035, 0.28, 0.48, -0.43, 0.23);
      for (const s of SIDES) {
        p.col('livery').box(0.32, 0.23, 0.035, -0.27, 0.23, s * 0.232);
        lining(p, -0.4, -0.14, 0.255, 0.44, s * 0.253);
        p.col('liner').box(0.032, 0.36, 0.032, -0.43, 0.46, s * 0.232).box(0.032, 0.36, 0.032, -0.135, 0.46, s * 0.232);
        p.fine(() => p.col('liner').box(0.33, 0.022, 0.044, -0.27, 0.455, s * 0.234));
        glass(p, [[-0.095, 0.66, s * 0.07], [-0.095, 0.66, s * 0.19], [-0.095, 0.76, s * 0.19], [-0.095, 0.76, s * 0.07]], [-0.2, 0.7, s * 0.1]);
      }
      p.fine(() => { p.col('ink').box(0.08, 0.12, 0.22, -0.16, 0.3); p.col('wood').box(0.07, 0.09, 0.12, -0.38, 0.51, 0.1); });
    },
  },
  { name: 'roof', pivot: [-0.27, 0.81, 0], draw: p => { p.col('livery'); arched(p, -0.48, -0.07, 0.81, 0.29, 0.11); p.fine(() => p.col('navy').box(0.42, 0.018, 0.59, -0.275, 0.795)); } },
];

// ---- Big steam, with its coal behind

const STEAM2: Model = [
  axle('tender-back', -0.41, 0.08), axle('tender-front', -0.245, 0.08),
  axle('wheels-back', -0.055, 0.105), axle('wheels-middle', 0.16, 0.105), axle('wheels-front', 0.355, 0.08),
  rod(-1, -0.055, 0.16, 0.105), rod(1, -0.055, 0.16, 0.105),
  {
    name: 'frame', pivot: [0.15, 0.17, 0],
    draw: p => {
      p.col('navy').box(0.63, 0.055, 0.34, 0.13, 0.17);
      p.col('brick').box(0.66, 0.035, 0.48, 0.13, 0.22);
      p.col('brick').box(0.05, 0.11, 0.48, 0.44, 0.15);
      buffers(p, 0.46, 0.505, 0.205);
      p.fine(() => { p.col('ink').box(0.08, 0.03, 0.05, -0.19, 0.19); for (const x of [-0.02, 0.17]) for (const s of SIDES) p.col('brick').box(0.13, 0.03, 0.02, x, 0.255, s * 0.23); });
    },
  },
  {
    name: 'cylinders', pivot: [0.38, 0.2, 0],
    draw: p => {
      for (const s of SIDES) {
        p.col('livery').tubeX(8, 0.056, 0.056, 0.3, 0.45, 0.205, s * 0.262);
        p.col('brass').tubeX(8, 0.06, 0.06, 0.425, 0.447, 0.205, s * 0.262);
        p.fine(() => p.col('liner').box(0.15, 0.018, 0.012, 0.23, 0.2, s * 0.266));
      }
    },
  },
  {
    name: 'boiler', pivot: [0.22, 0.47, 0],
    draw: p => {
      p.col('livery').tubeX(12, 0.19, 0.19, 0.02, 0.39, 0.47);
      p.col('livery').box(0.34, 0.09, 0.22, 0.2, 0.25);
      p.col('soot').tubeX(12, 0.2, 0.2, 0.38, 0.47, 0.47);
      p.col('navy').tubeX(12, 0.15, 0.128, 0.47, 0.495, 0.47);
      p.col('brass'); for (const x of [0.11, 0.27]) p.tubeX(12, 0.197, 0.197, x, x + 0.024, 0.47);
      p.col('brick').tubeX(12, 0.196, 0.196, 0.035, 0.06, 0.47);
      p.fine(() => {
        p.col('brick').box(0.014, 0.1, 0.022, 0.502, 0.42).box(0.014, 0.022, 0.085, 0.502, 0.46).box(0.05, 0.06, 0.04, 0.31, 0.27, 0.215).box(0.05, 0.06, 0.04, 0.31, 0.27, -0.215);
        p.col('liner'); for (const s of SIDES) stick(p, [0.03, 0.58, s * 0.202], [0.42, 0.58, s * 0.202], 0.014);
      });
    },
  },
  { name: 'chimney', pivot: [0.36, 0.64, 0], draw: p => chimney(p, 0.36, 0.64, 0.95) },
  { name: 'domes', pivot: [0.15, 0.65, 0], draw: p => { dome(p, 0.23, 0.645, 0.065, 0.14, 'brass'); dome(p, 0.09, 0.645, 0.077, 0.17, 'brass'); } },
  {
    name: 'lamp', pivot: [0.45, 0.68, 0],
    draw: p => {
      p.col('navy').box(0.06, 0.08, 0.08, 0.45, 0.65);
      p.lit(() => p.col('bone').tubeX(8, 0.03, 0.03, 0.48, 0.492, 0.69));
    },
  },
  {
    name: 'cab', pivot: [-0.07, 0.25, 0],
    draw: p => {
      p.col('livery').box(0.22, 0.54, 0.48, -0.07, 0.25);
      for (const s of SIDES) {
        window_(p, 0.052, 0.13, -0.11, 0.56, s * 0.243); window_(p, 0.052, 0.13, -0.025, 0.56, s * 0.243);
        lining(p, -0.165, 0.025, 0.28, 0.5, s * 0.244);
        glass(p, [[0.045, 0.66, s * 0.13], [0.045, 0.66, s * 0.22], [0.045, 0.75, s * 0.22], [0.045, 0.75, s * 0.13]], [-0.05, 0.7, s * 0.17]);
      }
    },
  },
  { name: 'roof', pivot: [-0.07, 0.79, 0], draw: p => { p.col('livery'); arched(p, -0.2, 0.08, 0.79, 0.28, 0.095); p.fine(() => p.col('navy').box(0.29, 0.018, 0.57, -0.06, 0.776)); } },
  {
    name: 'tender', pivot: [-0.33, 0.16, 0],
    draw: p => {
      p.col('navy').box(0.27, 0.05, 0.36, -0.335, 0.13);
      p.col('brick').box(0.29, 0.04, 0.48, -0.335, 0.175);
      p.col('livery').box(0.28, 0.27, 0.46, -0.335, 0.215);
      for (const s of SIDES) {
        p.col('livery').box(0.28, 0.07, 0.03, -0.335, 0.485, s * 0.225);
        p.col('brass').box(0.29, 0.024, 0.042, -0.335, 0.55, s * 0.225);
        lining(p, -0.45, -0.22, 0.25, 0.46, s * 0.234);
      }
      p.col('livery').box(0.03, 0.07, 0.46, -0.46, 0.485);
      buffers(p, -0.475, -0.505, 0.2);
    },
  },
  {
    name: 'coal', parent: 'tender', pivot: [-0.33, 0.52, 0],
    draw: p => {
      p.col('ink').box(0.23, 0.05, 0.4, -0.33, 0.48, 0, 0.92);
      for (let i = 0; i < 12; i++) p.fine(() => {
        const h = (k: number) => { const x = Math.sin(i * 91.7 + k * 47.3) * 9871.3; return x - Math.floor(x); }, r = 0.045 + h(5) * 0.022;
        p.at(-0.41 + (i % 3) * 0.075 + (h(1) - 0.5) * 0.03, 0.55 + h(4) * 0.035 + (i % 3 === 1 ? 0.025 : 0), -0.15 + Math.floor(i / 3) * 0.1, () => p.col('soot', 0.8 + h(6) * 0.5).stack(5, [[0.5 * r, -0.5 * r], [r, 0.1 * r], [0.45 * r, 0.9 * r]]), h(2) * 3, h(3) * 0.8);
      });
      // From far off, one heap.
      if (p.detail) p.col('soot').box(0.21, 0.09, 0.36, -0.33, 0.52, 0, 0.6);
    },
  },
];

// ---- Diesel: one cab, ribbed sides and a red roof

const DIESEL: Model = [
  axle('wheels-1', -0.34, 0.082), axle('wheels-2', -0.17, 0.082), axle('wheels-3', 0.17, 0.082), axle('wheels-4', 0.34, 0.082),
  {
    name: 'frame', pivot: [0, 0.14, 0],
    draw: p => {
      p.col('navy').box(0.9, 0.055, 0.34, 0, 0.14);
      p.col('brick').box(0.04, 0.09, 0.48, 0.455, 0.13).box(0.04, 0.09, 0.48, -0.455, 0.13);
      p.col('wood').box(0.14, 0.11, 0.38, 0, 0.04);
      buffers(p, 0.47, 0.505, 0.175); buffers(p, -0.47, -0.505, 0.175);
    },
  },
  {
    name: 'body', pivot: [-0.17, 0.2, 0],
    draw: p => {
      p.col('livery').box(0.6, 0.46, 0.44, -0.17, 0.195);
      p.use('flute'); for (const s of SIDES) p.col('livery', 1.12).box(0.57, 0.24, 0.012, -0.17, 0.23, s * 0.224); p.use('paper');
      for (const s of SIDES) {
        p.col('brass').box(0.6, 0.11, 0.012, -0.17, 0.52, s * 0.224);
        p.fine(() => {
          p.col('wood').box(0.19, 0.075, 0.008, -0.33, 0.537, s * 0.233);
          p.col('woodD'); for (let i = 0; i < 4; i++) p.box(0.17, 0.007, 0.004, -0.33, 0.55 + i * 0.015, s * 0.238);
          p.col('gold').box(0.6, 0.016, 0.006, -0.17, 0.49, s * 0.232);
          p.col('wood').box(0.08, 0.07, 0.008, -0.01, 0.54, s * 0.233);
        });
      }
    },
  },
  {
    name: 'roof', pivot: [-0.17, 0.655, 0],
    draw: p => {
      p.col('brick').endways([[-0.235, 0.65], [0.235, 0.65], [0.17, 0.75], [-0.17, 0.75]], -0.475, 0.13);
      p.fine(() => { p.col('brick', 0.8).box(0.2, 0.03, 0.2, -0.02, 0.75); });
    },
  },
  { name: 'exhaust', parent: 'roof', pivot: [-0.26, 0.75, 0], draw: p => { p.col('wood').drum(10, 0.075, 0.075, 0.03, -0.26, 0.75); p.col('soot').drum(10, 0.05, 0.05, 0.006, -0.26, 0.78); } },
  {
    // A wedge of a nose with the windows leaning back.
    name: 'cab', pivot: [0.29, 0.2, 0],
    draw: p => {
      p.col('livery').sideways([[0.13, 0.195], [0.45, 0.195], [0.485, 0.37], [0.43, 0.47], [0.34, 0.73], [0.27, 0.79], [0.13, 0.79]], -0.25, 0.25);
      for (const s of SIDES) {
        glass(p, [[0.432, 0.505, s * 0.03], [0.432, 0.505, s * 0.21], [0.364, 0.7, s * 0.21], [0.364, 0.7, s * 0.03]], [0.2, 0.5, s * 0.1]);
        window_(p, 0.085, 0.12, 0.24, 0.55, s * 0.253);
        p.lit(() => p.col('bone').box(0.012, 0.04, 0.05, 0.48, 0.265, s * 0.15));
        p.fine(() => {
          p.col('gold'); stick(p, [0.487, 0.37, s * 0.245], [0.49, 0.29, 0], 0.012, 0.03); stick(p, [0.487, 0.37, s * 0.245], [0.13, 0.37, s * 0.258], 0.01, 0.028);
          p.col('liner'); stick(p, [0.19, 0.24, s * 0.262], [0.19, 0.62, s * 0.262], 0.012); stick(p, [0.3, 0.24, s * 0.262], [0.3, 0.5, s * 0.262], 0.012);
        });
      }
      p.fine(() => { p.col('brick').box(0.05, 0.05, 0.3, 0.35, 0.715); p.lit(() => { for (const z of [-0.07, 0.07]) p.col('bone').box(0.012, 0.028, 0.04, 0.378, 0.73, z); }); });
    },
  },
];

// ---- Heavy diesel: a cab at each end and two fans

/** One of the cabs: `e` is which end. */
const end = (e: 1 | -1): Part => ({
  name: e > 0 ? 'cab-front' : 'cab-back', pivot: [e * 0.36, 0.18, 0],
  draw: p => {
    const at = (o: [number, number][]) => o.map(([x, y]) => [e * x, y] as [number, number]);
    p.col('livery').sideways(at([[0.25, 0.175], [0.45, 0.175], [0.49, 0.36], [0.45, 0.47], [0.39, 0.69], [0.32, 0.76], [0.25, 0.76]]), -0.25, 0.25);
    for (const s of SIDES) {
      glass(p, [[e * 0.452, 0.49, s * 0.03], [e * 0.452, 0.49, s * 0.21], [e * 0.404, 0.67, s * 0.21], [e * 0.404, 0.67, s * 0.03]], [e * 0.2, 0.5, s * 0.1]);
      window_(p, 0.065, 0.11, e * 0.33, 0.54, s * 0.253);
      p.lit(() => p.col('bone').box(0.012, 0.04, 0.05, e * 0.48, 0.25, s * 0.15));
      p.fine(() => {
        p.col('gold'); stick(p, [e * 0.494, 0.38, s * 0.245], [e * 0.496, 0.33, 0], 0.012, 0.03);
        p.col('liner'); stick(p, [e * 0.27, 0.23, s * 0.262], [e * 0.27, 0.6, s * 0.262], 0.012);
      });
    }
  },
});
const fan = (name: string, x: number): Part[] => [
  { name: `${name}-ring`, pivot: [x, 0.76, 0], draw: p => { p.col('wood').drum(12, 0.108, 0.108, 0.035, x, 0.76); p.col('woodD').drum(12, 0.084, 0.084, 0.006, x, 0.795); } },
  { name, pivot: [x, 0.81, 0], move: MOVE.spinY, draw: p => { p.col('liner').box(0.165, 0.012, 0.03, x, 0.803).box(0.03, 0.012, 0.165, x, 0.803); p.col('bed').drum(8, 0.028, 0.028, 0.022, x, 0.803); } },
];
const HEAVY: Model = [
  ...[-0.37, -0.23, -0.09, 0.09, 0.23, 0.37].map((x, i) => axle(`wheels-${i + 1}`, x, 0.066)),
  {
    name: 'frame', pivot: [0, 0.12, 0],
    draw: p => {
      p.col('navy').box(0.92, 0.065, 0.34, 0, 0.115);
      p.col('brick').box(0.04, 0.085, 0.48, 0.455, 0.105).box(0.04, 0.085, 0.48, -0.455, 0.105);
      p.fine(() => { p.col('navy'); for (const x of [-0.23, 0.23]) for (const s of SIDES) p.box(0.3, 0.035, 0.02, x, 0.085, s * 0.225); });
      buffers(p, 0.47, 0.505, 0.15); buffers(p, -0.47, -0.505, 0.15);
    },
  },
  {
    name: 'body', pivot: [0, 0.18, 0],
    draw: p => {
      p.col('livery').box(0.52, 0.52, 0.45, 0, 0.175);
      p.col('livery').endways([[-0.225, 0.69], [0.225, 0.69], [0.15, 0.76], [-0.15, 0.76]], -0.33, 0.33);
      p.use('flute'); for (const s of SIDES) p.col('livery', 1.12).box(0.5, 0.2, 0.012, 0, 0.3, s * 0.229); p.use('paper');
      for (const s of SIDES) {
        p.col('brass').box(0.5, 0.035, 0.012, 0, 0.255, s * 0.232).box(0.5, 0.035, 0.012, 0, 0.51, s * 0.232);
        p.fine(() => {
          for (const x of [-0.12, 0.12]) {
            p.col('wood').box(0.14, 0.09, 0.008, x, 0.575, s * 0.231);
            p.col('woodD'); for (let i = 0; i < 6; i++) p.box(0.008, 0.075, 0.004, x - 0.05 + i * 0.02, 0.583, s * 0.236);
          }
        });
      }
    },
  },
  end(1), end(-1),
  ...fan('fan-front', 0.125), ...fan('fan-back', -0.125),
];

// ---- Electric: a folded nose and an arm up to the wire

/** The shape of the electric's body: how far along, half as wide, and how high its roof is there. */
const NOSE: [number, number, number][] = [[-0.475, 0.22, 0.66], [-0.42, 0.25, 0.72], [0.18, 0.25, 0.72], [0.32, 0.235, 0.66], [0.44, 0.19, 0.48], [0.5, 0.13, 0.32]];
const ELECTRIC: Model = [
  axle('wheels-1', -0.33, 0.082), axle('wheels-2', -0.16, 0.082), axle('wheels-3', 0.16, 0.082), axle('wheels-4', 0.33, 0.082),
  {
    name: 'frame', pivot: [0, 0.14, 0],
    draw: p => {
      p.col('navy').box(0.88, 0.055, 0.34, 0, 0.14);
      p.col('wood').box(0.14, 0.1, 0.38, 0, 0.05);
      buffers(p, -0.46, -0.505, 0.18);
      p.fine(() => p.col('wood').box(0.05, 0.04, 0.06, 0.48, 0.14));
    },
  },
  {
    name: 'body', pivot: [0, 0.19, 0],
    draw: p => {
      p.col('livery').loft(NOSE.map(([x, w, top]) => { const y = top - Math.min(0.09, (top - 0.2) * 0.5); return [[x, 0.19, -w], [x, 0.19, w], [x, y, w], [x, top, w - 0.065], [x, top, -w + 0.065], [x, y, -w]] as V[]; }));
      for (const s of SIDES) {
        // Two stripes that run back from the nose.
        const stripe = (c: Colour, y: number, low: number) => {
          p.col(c);
          const line: V[] = [[-0.47, y, s * 0.228], [-0.42, y, s * 0.256], [0.18, y, s * 0.256], [0.32, y - 0.035, s * 0.241], [0.44, low + 0.02, s * 0.196], [0.497, low, s * 0.14]];
          for (let i = 1; i < line.length; i++) stick(p, line[i - 1], line[i], 0.01, 0.038);
        };
        stripe('brick', 0.42, 0.29); p.fine(() => stripe('gold', 0.375, 0.25));
        for (const x of [-0.31, -0.19, 0.11]) window_(p, x > 0 ? 0.075 : 0.06, 0.1, x, 0.5, s * 0.253);
        p.fine(() => {
          p.col('wood').box(0.16, 0.09, 0.006, -0.04, 0.5, s * 0.253);
          p.col('liner'); for (const x of [-0.4, 0.21]) stick(p, [x, 0.24, s * 0.262], [x, 0.6, s * 0.262], 0.012);
        });
        // The windscreen leans with the nose.
        glass(p, [[0.343, 0.637, s * 0.012], [0.343, 0.637, s * 0.155], [0.427, 0.51, s * 0.135], [0.427, 0.51, s * 0.012]], [0.2, 0.4, s * 0.05]);
        p.lit(() => p.col('bone').box(0.012, 0.035, 0.05, 0.502, 0.245, s * 0.085));
      }
    },
  },
  {
    name: 'insulators', pivot: [0, 0.72, 0],
    draw: p => {
      for (const x of [-0.26, -0.1, 0.08]) for (const z of [-0.11, 0.11]) p.col('cyan', 1.3).drum(8, 0.022, 0.016, 0.05, x, 0.72, z);
      p.col('wood').box(0.4, 0.014, 0.014, -0.09, 0.768, -0.11).box(0.4, 0.014, 0.014, -0.09, 0.768, 0.11);
      p.col('brick', 0.9).box(0.14, 0.03, 0.22, 0.12, 0.72);
    },
  },
  {
    name: 'arm-lower', pivot: [-0.2, 0.77, 0],
    draw: p => {
      p.col('wood').box(0.14, 0.03, 0.18, -0.19, 0.72);
      p.col('liner'); for (const s of SIDES) stick(p, [-0.22, 0.75, s * 0.075], [0.05, 0.95, s * 0.03], 0.02);
      p.fine(() => stick(p, [-0.22, 0.79, 0], [0.01, 0.94, 0], 0.012));
    },
  },
  {
    name: 'arm-upper', parent: 'arm-lower', pivot: [0.05, 0.95, 0],
    draw: p => {
      p.col('liner'); for (const s of SIDES) stick(p, [0.05, 0.95, s * 0.03], [-0.04, 1.13, s * 0.1], 0.018);
      p.col('bed').tubeZ(6, 0.02, 0.02, -0.055, 0.055, 0.95, 0.05);
    },
  },
  {
    // The strip that slides along the wire.
    name: 'contact', parent: 'arm-upper', pivot: [-0.04, 1.13, 0],
    draw: p => {
      p.col('wood').box(0.035, 0.022, 0.42, -0.04, 1.125);
      p.col('cyan', 1.9).box(0.06, 0.026, 0.1, -0.04, 1.147);
      p.fine(() => { p.col('wood'); for (const s of SIDES) stick(p, [-0.04, 1.135, s * 0.2], [-0.04, 1.09, s * 0.245], 0.016); });
    },
  },
];

export const PAPER_ENGINES: Record<EngineId, Model> = { steam1: STEAM1, steam2: STEAM2, diesel: DIESEL, diesel2: HEAVY, electric: ELECTRIC };

export const engineRecipe = (id: EngineId): Recipe => whole(PAPER_ENGINES[id]);
