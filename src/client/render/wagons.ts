/**
 * The wagons, made of named parts like the engines in engines.ts. All have the same length and wheels. Doors, the mail
 * flap, the tag and the tanker's lid are parts of their own, ready to move.
 *
 * So that a long train doesn't look copied, about half the wagons are turned end for end, and most carry one or two
 * small fittings. Those are the `extra` parts: each shows on wagons whose look (see `looks`) reaches its number.
 *
 * What a wagon carries is drawn over it (CARGO_MODELS in models.ts), so the insides keep to what that expects: deck,
 * sides and tank are where they were.
 */
import type { WagonId } from '../../sim/data.ts';
import { stick, whole, type Model, type Part } from './crafted.ts';
import { arched, axle, buffers, glass, lining, SIDES } from './engines.ts';
import type { Recipe } from './models.ts';
import { type Colour, type Paper } from './paper.ts';

/** A small fitting that only some wagons have. */
const extra = (name: string, at: number, pivot: Part['pivot'], draw: (p: Paper) => void): Part => ({ name, pivot, draw: p => p.piece(at, () => p.fine(() => draw(p))) });
/** How a wagon differs from its neighbours. It's worked out from the train and the place in it, so everyone sees the same. */
export function looks(train: number, car: number): { turned: boolean; fittings: number } {
  const h = Math.imul(train * 31 + car + 1, 2654435761) >>> 16;
  return { turned: (h & 1) === 1, fittings: 0.4 + ((h >> 1) & 3) * 0.2 };
}

/** Wheels, frame and buffers, the same under every wagon. `trim` is the beam along each side. */
const under = (trim: Colour | 'livery', dark: Colour = 'navy'): Part[] => [
  axle('wheels-back', -0.28, 0.085), axle('wheels-front', 0.28, 0.085),
  {
    name: 'frame', pivot: [0, 0.16, 0],
    draw: p => {
      p.col(dark).box(0.86, 0.04, 0.34, 0, 0.115);
      p.col(trim).box(0.9, 0.045, 0.46, 0, 0.148);
      buffers(p, 0.45, 0.502, 0.168); buffers(p, -0.45, -0.502, 0.168);
      // The plates that hold the axles.
      p.fine(() => { p.col(dark); for (const x of [-0.28, 0.28]) for (const s of SIDES) p.sideways([[x - 0.08, 0.15], [x + 0.08, 0.15], [x + 0.035, 0.07], [x - 0.035, 0.07]], s * 0.238 - 0.006, s * 0.238 + 0.006); });
    },
  },
];

const coach: Model = [
  ...under('wood'),
  {
    name: 'body', pivot: [0, 0.2, 0],
    draw: p => {
      // Solid to the sills, then open between the posts so the passengers show.
      for (const s of SIDES) {
        p.col('livery').box(0.84, 0.17, 0.03, 0, 0.19, s * 0.22);
        for (const x of [-0.405, -0.25, -0.125, 0, 0.125, 0.25, 0.405]) p.col('livery').box(Math.abs(x) > 0.3 ? 0.06 : 0.026, 0.18, 0.03, x, 0.36, s * 0.22);
        p.col('livery').box(0.87, 0.045, 0.034, 0, 0.53, s * 0.22);
        p.col('gold').box(0.84, 0.016, 0.006, 0, 0.325, s * 0.238);
        lining(p, -0.4, 0.4, 0.205, 0.31, s * 0.238);
        p.fine(() => { p.col('liner'); for (let i = 0; i < 6; i++) p.box(0.108, 0.012, 0.012, -0.3125 + i * 0.125, 0.36, s * 0.238); });
      }
    },
  },
  {
    name: 'ends', pivot: [0, 0.2, 0],
    draw: p => {
      for (const e of SIDES) {
        p.col('livery').box(0.03, 0.385, 0.47, e * 0.42, 0.19);
        p.fine(() => {
          p.col('wood').box(0.012, 0.31, 0.15, e * 0.438, 0.2);
          glass(p, [[e * 0.447, 0.38, -0.045], [e * 0.447, 0.38, 0.045], [e * 0.447, 0.47, 0.045], [e * 0.447, 0.47, -0.045]], [0, 0.4, 0]);
        });
      }
    },
  },
  {
    name: 'steps', pivot: [0, 0.1, 0],
    draw: p => p.fine(() => { p.col('wood'); for (const x of [-0.41, 0.41]) for (const s of SIDES) p.box(0.09, 0.016, 0.05, x, 0.09, s * 0.255).box(0.012, 0.07, 0.012, x, 0.1, s * 0.25); p.tubeX(8, 0.035, 0.035, -0.12, 0.12, 0.09, 0.14); }),
  },
  {
    name: 'roof', pivot: [0, 0.57, 0],
    draw: p => {
      p.col('greyD'); arched(p, -0.46, 0.46, 0.572, 0.262, 0.11);
      p.fine(() => { p.col('slate'); for (const x of [-0.24, 0.24]) p.drum(8, 0.035, 0.028, 0.022, x, 0.678); });
    },
  },
  extra('hatch', 0.5, [0, 0.68, 0], p => { p.col('slate').box(0.12, 0.03, 0.14, 0.02, 0.67); }),
  extra('pipe', 0.9, [-0.36, 0.66, 0], p => { p.col('soot').drum(8, 0.022, 0.022, 0.085, -0.36, 0.65, 0.06); p.col('slate').drum(8, 0.038, 0.01, 0.025, -0.36, 0.73, 0.06); }),
];

const mailvan: Model = [
  ...under('brick', 'brick'),
  {
    name: 'body', pivot: [0, 0.2, 0],
    draw: p => {
      p.col('brick').box(0.86, 0.39, 0.45, 0, 0.19);
      for (const s of SIDES) {
        p.col('gold').box(0.86, 0.045, 0.006, 0, 0.34, s * 0.228);
        p.fine(() => { p.col('brick', 0.8); for (const x of [-0.42, 0.42]) p.box(0.026, 0.39, 0.012, x, 0.19, s * 0.23); p.col('liner').box(0.07, 0.045, 0.006, 0.35, 0.45, s * 0.229); });
      }
    },
  },
  ...SIDES.map((s): Part => ({
    name: s < 0 ? 'door-left' : 'door-right', pivot: [0.11, 0.56, s * 0.236],
    draw: p => {
      p.col('brick', 0.92).box(0.25, 0.34, 0.012, 0.11, 0.2, s * 0.232);
      p.fine(() => {
        p.col('wood').box(0.4, 0.018, 0.016, 0.11, 0.545, s * 0.24).box(0.4, 0.018, 0.016, 0.11, 0.2, s * 0.24).box(0.014, 0.07, 0.008, 0.17, 0.33, s * 0.242);
        p.col('brick', 0.75); for (const x of [-0.012, 0.232]) p.box(0.012, 0.34, 0.008, x, 0.2, s * 0.24);
      });
    },
  })),
  ...SIDES.map((s): Part => ({
    // An envelope, sealed with a red spot.
    name: s < 0 ? 'flap-left' : 'flap-right', pivot: [-0.22, 0.52, s * 0.236],
    draw: p => {
      p.col('cream').box(0.3, 0.2, 0.014, -0.22, 0.32, s * 0.234);
      p.col('bone').sideways([[-0.37, 0.52], [-0.07, 0.52], [-0.22, 0.4]], s * 0.246 - 0.005, s * 0.246 + 0.005);
      p.col('brick'); for (const x of [-0.37, -0.07]) stick(p, [x, 0.52, s * 0.253], [-0.22, 0.4, s * 0.253], 0.012, 0.006);
      p.fine(() => { for (const x of [-0.37, -0.07]) stick(p, [x, 0.32, s * 0.243], [-0.22 + (x < -0.22 ? -0.05 : 0.05), 0.43, s * 0.243], 0.009, 0.004); p.tubeZ(8, 0.026, 0.026, s * 0.255 - 0.005, s * 0.255 + 0.005, 0.4, -0.22); });
    },
  })),
  { name: 'roof', pivot: [0, 0.58, 0], draw: p => { p.col('livery'); arched(p, -0.46, 0.46, 0.575, 0.258, 0.12); } },
  extra('vents', 0.5, [0, 0.69, 0], p => { p.col('greyD'); for (const x of [-0.2, 0.2]) p.drum(8, 0.04, 0.03, 0.03, x, 0.686); }),
  extra('sack', 0.9, [0.38, 0.19, 0], p => { for (const s of SIDES) p.col('bed').stack(7, [[0.03, 0], [0.04, 0.045], [0.016, 0.08], [0.024, 0.095]], 0.36, 0.193, s * 0.248); }),
];

const hopper: Model = [
  ...under('wood'),
  {
    name: 'tub', pivot: [0, 0.2, 0],
    draw: p => {
      const ring = (w: number, d: number, y: number): [number, number, number][] => [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d]];
      p.col('livery').loft([ring(0.25, 0.125, 0.19), ring(0.43, 0.255, 0.48)], false);
      p.use('kraft').col('board').lining([ring(0.17, 0.1, 0.23), ring(0.405, 0.232, 0.48)]).box(0.34, 0.02, 0.2, 0, 0.215).use('paper');
      p.col('wood').box(0.9, 0.045, 0.03, 0, 0.47, 0.255).box(0.9, 0.045, 0.03, 0, 0.47, -0.255).box(0.03, 0.045, 0.48, 0.435, 0.47).box(0.03, 0.045, 0.48, -0.435, 0.47);
    },
  },
  {
    name: 'ribs', parent: 'tub', pivot: [0, 0.2, 0],
    draw: p => {
      p.col('wood');
      for (const s of SIDES) {
        for (const x of [-0.41, 0.41]) stick(p, [x, 0.19, s * 0.235], [x, 0.48, s * 0.25], 0.028);
        p.fine(() => { for (const x of [-0.19, 0, 0.19]) stick(p, [x, 0.19, s * 0.128], [x, 0.48, s * 0.262], 0.022, 0.012); });
      }
    },
  },
  // A patch where it's been mended, and a lamp at one end.
  extra('patch', 0.5, [-0.1, 0.36, 0], p => { p.at(-0.095, 0.34, 0.203, () => p.col('bed').box(0.11, 0.09, 0.006), 0, 0, 0.43); }),
  extra('lantern', 0.7, [-0.44, 0.52, 0], p => { p.col('brick').box(0.035, 0.05, 0.035, -0.44, 0.515, 0.19); }),
];

const flat: Model = [
  ...under('livery', 'wood'),
  {
    name: 'deck', pivot: [0, 0.2, 0],
    draw: p => {
      p.use('kraft').col('board').box(0.9, 0.047, 0.47, 0, 0.193).use('paper');
      p.fine(() => { p.col('wood'); for (let i = -3; i <= 3; i++) p.box(0.008, 0.003, 0.46, i * 0.12, 0.239); });
      for (const x of [-0.445, 0.445]) p.col('wood').box(0.022, 0.075, 0.47, x, 0.235);
    },
  },
  {
    name: 'posts', pivot: [0, 0.24, 0],
    draw: p => { p.col('liner'); for (const x of [-0.41, -0.14, 0.14, 0.41]) for (const s of SIDES) p.box(0.032, 0.21, 0.026, x, 0.19, s * 0.243); },
  },
  { name: 'tank', pivot: [0, 0.09, 0], draw: p => p.fine(() => { p.col('wood').tubeX(8, 0.035, 0.035, -0.12, 0.12, 0.09, 0.14); }) },
  extra('brake', 0.5, [-0.45, 0.31, 0], p => { p.col('slate').box(0.012, 0.09, 0.012, -0.465, 0.24, 0.12).drum(10, 0.04, 0.04, 0.012, -0.465, 0.33, 0.12); }),
  extra('boards', 0.7, [0, 0.21, 0], p => { p.col('wood'); for (const s of SIDES) p.box(0.25, 0.04, 0.012, -0.275, 0.235, s * 0.262); }),
];

const boxcar: Model = [
  ...under('leafD', 'leafD'),
  {
    name: 'body', pivot: [0, 0.2, 0],
    draw: p => {
      p.use('flute').col('board').box(0.86, 0.39, 0.45, 0, 0.19).use('paper');
      p.col('leafD');
      for (const s of SIDES) { for (const x of [-0.425, 0.425]) p.box(0.034, 0.4, 0.02, x, 0.19, s * 0.228); p.box(0.88, 0.028, 0.018, 0, 0.555, s * 0.228).box(0.88, 0.028, 0.018, 0, 0.19, s * 0.228); }
    },
  },
  ...SIDES.map((s): Part => ({
    name: s < 0 ? 'door-left' : 'door-right', pivot: [-0.12, 0.55, s * 0.236],
    draw: p => {
      p.col('leaf').box(0.3, 0.34, 0.016, -0.12, 0.205, s * 0.232);
      p.fine(() => {
        p.col('leafD'); for (let i = -2; i <= 2; i++) p.box(0.008, 0.34, 0.004, -0.12 + i * 0.055, 0.205, s * 0.242);
        p.col('wood').box(0.44, 0.016, 0.012, -0.1, 0.548, s * 0.242).box(0.36, 0.014, 0.012, -0.12, 0.2, s * 0.242);
      });
    },
  })),
  ...SIDES.map((s): Part => ({
    // A blank tag on a loop of string. What's aboard is written on a bigger one that covers it.
    name: s < 0 ? 'tag-left' : 'tag-right', pivot: [0.22, 0.53, s * 0.24],
    draw: p => {
      p.col('liner').sideways([[0.17, 0.32], [0.27, 0.32], [0.27, 0.44], [0.245, 0.47], [0.195, 0.47], [0.17, 0.44]], s * 0.24 - 0.004, s * 0.24 + 0.004);
      p.fine(() => { p.col('bone'); stick(p, [0.22, 0.455, s * 0.247], [0.205, 0.55, s * 0.242], 0.007); stick(p, [0.22, 0.455, s * 0.247], [0.235, 0.55, s * 0.242], 0.007); });
    },
  })),
  {
    name: 'roof', pivot: [0, 0.6, 0],
    draw: p => {
      p.col('livery').endways([[-0.262, 0.58], [0.262, 0.58], [0.262, 0.6], [0, 0.7], [-0.262, 0.6]], -0.465, 0.465);
      p.fine(() => { p.col('liner'); for (let i = -3; i <= 3; i++) for (const s of SIDES) stick(p, [i * 0.135, 0.703, 0], [i * 0.135, 0.603, s * 0.264], 0.016, 0.008); });
    },
  },
  extra('hatch', 0.5, [-0.2, 0.7, 0], p => { p.col('wood').box(0.13, 0.03, 0.14, -0.2, 0.69); }),
  extra('vent', 0.9, [0.3, 0.7, 0], p => { p.col('greyD').drum(8, 0.035, 0.035, 0.05, 0.3, 0.68).drum(8, 0.055, 0.02, 0.025, 0.3, 0.73); }),
];

const tanker: Model = [
  ...under('livery', 'wood'),
  {
    name: 'cradle', pivot: [0, 0.2, 0],
    draw: p => { p.col('wood'); for (const x of [-0.33, 0.33]) p.endways([[-0.19, 0.19], [0.19, 0.19], [0.16, 0.3], [-0.16, 0.3]], x - 0.025, x + 0.025); },
  },
  {
    name: 'tank', pivot: [0, 0.41, 0],
    draw: p => {
      p.col('grey').tubeX(14, 0.2, 0.2, -0.42, 0.42, 0.41);
      // A pale stripe down each side, and a hoop near each end.
      p.col('cream'); for (const x of [-0.285, 0.285]) p.tubeX(14, 0.204, 0.204, x - 0.022, x + 0.022, 0.41);
      for (const z of SIDES) p.box(0.84, 0.06, 0.012, 0, 0.38, z * 0.198);
      p.col('greyD').tubeX(14, 0.16, 0.2, -0.445, -0.42, 0.41).tubeX(14, 0.2, 0.16, 0.42, 0.445, 0.41);
    },
  },
  { name: 'straps', parent: 'tank', pivot: [0, 0.41, 0], draw: p => { p.col('wood'); for (const x of [-0.34, 0.34]) p.tubeX(14, 0.212, 0.212, x - 0.018, x + 0.018, 0.41); } },
  {
    name: 'ladder', pivot: [0, 0.2, 0.22],
    draw: p => p.fine(() => {
      p.col('liner');
      for (const s of SIDES) {
        for (const x of [-0.035, 0.035]) stick(p, [x, 0.19, s * 0.235], [x, 0.62, s * 0.12], 0.012);
        for (let i = 0; i < 4; i++) p.box(0.07, 0.01, 0.01, 0, 0.27 + i * 0.09, s * (0.212 - i * 0.022));
      }
    }),
  },
  {
    name: 'walkway', pivot: [0, 0.61, 0],
    draw: p => {
      p.col('wood').box(0.22, 0.018, 0.22, 0, 0.6);
      p.fine(() => { p.col('liner'); for (const x of [-0.1, 0.1]) for (const s of SIDES) p.box(0.01, 0.075, 0.01, x, 0.615, s * 0.1); for (const s of SIDES) p.box(0.21, 0.01, 0.01, 0, 0.685, s * 0.1); });
    },
  },
  extra('pipe', 0.5, [0, 0.24, 0], p => { p.col('greyD'); for (const s of SIDES) p.tubeX(6, 0.016, 0.016, -0.24, 0.24, 0.215, s * 0.2); }),
  extra('plate', 0.7, [-0.16, 0.45, 0], p => { p.col('brick'); for (const s of SIDES) p.box(0.09, 0.06, 0.01, -0.17, 0.43, s * 0.204); }),
  { name: 'lid', parent: 'walkway', pivot: [-0.06, 0.66, 0], draw: p => { p.col('livery').drum(10, 0.07, 0.07, 0.04, 0, 0.615); p.col('liner').drum(10, 0.082, 0.082, 0.016, 0, 0.655); } },
];

export const PAPER_WAGONS: Record<WagonId, Model> = { coach, mailvan, hopper, flat, boxcar, tanker };

// ---- The larger ones

/** Parts lifted up, to make room underneath. */
const raised = (parts: Part[], by: number): Part[] => parts.map(q => ({ ...q, draw: (p: Paper) => p.at(0, by, 0, () => q.draw(p)) }));
const named = (m: Model, ...names: string[]) => m.filter(q => names.includes(q.name) || names.some(n => q.name.startsWith(n + '-')));
const without = (m: Model, ...names: string[]) => { const gone = named(m, ...names); return m.filter(q => !gone.includes(q)); };
const bigger: Record<WagonId, Model> = {
  // A second deck of windows.
  coach: [...without(coach, 'roof', 'hatch', 'pipe'), { name: 'upper', pivot: [0, 0.6, 0], draw: p => {
    for (const s of SIDES) { p.col('livery').box(0.87, 0.04, 0.45, 0, 0.56, 0); for (const x of [-0.41, -0.21, 0, 0.21, 0.41]) p.box(0.04, 0.13, 0.03, x, 0.6, s * 0.21); p.col('slate').box(0.8, 0.11, 0.008, 0, 0.605, s * 0.19); p.col('gold').box(0.86, 0.016, 0.006, 0, 0.6, s * 0.232); }
    p.col('livery'); for (const e of SIDES) p.box(0.04, 0.14, 0.44, e * 0.41, 0.59);
  } }, ...raised(named(coach, 'roof', 'hatch'), 0.17)],
  // Taller vans, with a lit row under the roof.
  mailvan: [...without(mailvan, 'roof', 'vents'), { name: 'upper', pivot: [0, 0.6, 0], draw: p => { p.col('brick').box(0.86, 0.16, 0.45, 0, 0.575); for (const s of SIDES) { p.col('gold').box(0.86, 0.02, 0.006, 0, 0.59, s * 0.228); p.col('bone'); for (const x of [-0.25, 0, 0.25]) p.box(0.14, 0.07, 0.006, x, 0.63, s * 0.229); } } }, ...raised(named(mailvan, 'roof', 'vents'), 0.16)],
  // Boards all round the top, holding a fuller load.
  hopper: [...hopper, { name: 'boards', pivot: [0, 0.55, 0], draw: p => { p.col('livery'); for (const s of SIDES) { p.box(0.9, 0.13, 0.022, 0, 0.51, s * 0.262); p.box(0.022, 0.13, 0.5, s * 0.44, 0.51); } p.col('wood').box(0.93, 0.03, 0.035, 0, 0.64, 0.262).box(0.93, 0.03, 0.035, 0, 0.64, -0.262).box(0.035, 0.03, 0.53, 0.44, 0.64).box(0.035, 0.03, 0.53, -0.44, 0.64); for (const x of [-0.3, 0, 0.3]) for (const s of SIDES) p.box(0.03, 0.16, 0.018, x, 0.49, s * 0.278); } }],
  // Tall stakes with rails along them.
  flat: [...flat, { name: 'stakes', pivot: [0, 0.4, 0], draw: p => { for (const s of SIDES) { p.col('wood'); for (const x of [-0.41, -0.14, 0.14, 0.41]) p.box(0.032, 0.24, 0.026, x, 0.39, s * 0.243); p.col('livery'); for (const y of [0.45, 0.59]) p.box(0.87, 0.03, 0.018, 0, y, s * 0.262); } } }],
  boxcar: [...without(boxcar, 'roof', 'hatch', 'vent'), { name: 'upper', pivot: [0, 0.6, 0], draw: p => { p.use('flute').col('board').box(0.86, 0.17, 0.45, 0, 0.575).use('paper'); p.col('leafD'); for (const s of SIDES) { for (const x of [-0.425, 0, 0.425]) p.box(0.034, 0.17, 0.02, x, 0.575, s * 0.228); p.box(0.88, 0.028, 0.018, 0, 0.73, s * 0.228); } } }, ...raised(named(boxcar, 'roof', 'hatch', 'vent'), 0.17)],
  // A fatter tank.
  tanker: [...without(tanker, 'tank', 'straps', 'ladder', 'walkway', 'lid', 'plate'), { name: 'tank', pivot: [0, 0.46, 0], draw: p => {
    p.col('grey').tubeX(14, 0.262, 0.262, -0.43, 0.43, 0.47);
    p.col('cream'); for (const x of [-0.285, 0.285]) p.tubeX(14, 0.267, 0.267, x - 0.022, x + 0.022, 0.47);
    p.col('wood'); for (const x of [-0.36, 0, 0.36]) p.tubeX(14, 0.274, 0.274, x - 0.02, x + 0.02, 0.47);
    p.col('greyD').tubeX(14, 0.21, 0.262, -0.46, -0.43, 0.47).tubeX(14, 0.262, 0.21, 0.43, 0.46, 0.47);
  } }, ...raised(named(tanker, 'walkway', 'lid'), 0.125)],
};
/** Each with two more axles and a gold line along the frame, so it's known at a glance. */
export const BIG_WAGONS = Object.fromEntries(Object.entries(bigger).map(([id, m]) => [id, [...m, axle('wheels-back-2', -0.11, 0.072), axle('wheels-front-2', 0.11, 0.072), { name: 'gilt', pivot: [0, 0.17, 0], draw: (p: Paper) => p.col('gold').box(0.905, 0.022, 0.468, 0, 0.158) } as Part]])) as Record<WagonId, Model>;

export const wagonRecipe = (id: WagonId): Recipe => whole(PAPER_WAGONS[id]);
