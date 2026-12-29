/** The recipe for everything made of card. Vehicles look along +x and are one square long. Buildings look along +z. */
import type { BuildingId, DecorId, EngineId, GoodId, WagonId } from '../../sim/data.ts';
import { MOVE, type Colour, type Paper } from './paper.ts';

export type Recipe = (p: Paper) => void;
/** Top of the rails above the ground the track lies on. */
export const RAIL = 0.13;

const wheels = (p: Paper, xs: number[], r = 0.1, z = 0.2, c: Colour = 'ink', hub: Colour = 'liner') => {
  for (const x of xs) for (const s of [-1, 1]) p.moving(MOVE.spinZ, x, r, s * z, () => {
    p.col(c).tubeZ(8, r, r, s * z - 0.025, s * z + 0.025, r, x);
    p.fine(() => p.col(hub).box(r * 1.5, 0.035, 0.012, x, r - 0.0175, s * (z + 0.032)));
  });
};
const buffers = (p: Paper, x: number, y = 0.2) => p.fine(() => { for (const z of [-0.15, 0.15]) p.col('steel').tubeX(6, 0.035, 0.035, Math.min(x, x * 1.09), Math.max(x, x * 1.09), y, z); });

export const ENGINE_MODELS: Record<EngineId, Recipe> = {
  /** Short boiler, one tall chimney with a mustard band, open cab. */
  steam1(p) {
    wheels(p, [-0.24, 0.04, 0.3], 0.11);
    p.col('navy').box(0.92, 0.08, 0.46, 0, 0.13);
    p.col('slate').tubeX(8, 0.19, 0.19, -0.06, 0.4, 0.42);
    p.col('ink').tubeX(8, 0.17, 0.15, 0.4, 0.44, 0.42);
    p.fine(() => p.col('brass').tubeX(8, 0.197, 0.197, 0.1, 0.14, 0.42));
    p.col('ink').stack(8, [[0.07, 0], [0.07, 0.36], [0.11, 0.42], [0.11, 0.5]], 0.28, 0.56);
    p.col('brass').drum(8, 0.085, 0.085, 0.09, 0.28, 0.74);
    p.col('livery').box(0.36, 0.3, 0.5, -0.24, 0.21);
    for (const z of [-0.22, 0.22]) for (const x of [-0.4, -0.08]) p.col('livery').box(0.05, 0.34, 0.05, x, 0.5, z);
    p.col('navy').box(0.48, 0.05, 0.6, -0.24, 0.83, 0, 0.9);
    p.fine(() => { p.col('ink').box(0.14, 0.06, 0.4, -0.38, 0.51); p.col('brass').drum(8, 0.06, 0.02, 0.09, 0.04, 0.6); });
    buffers(p, 0.46); buffers(p, -0.46);
    p.lit(() => p.col('bone').box(0.04, 0.08, 0.08, 0.45, 0.46));
  },
  /** Long boiler, two domes and a tender of coal. */
  steam2(p) {
    wheels(p, [-0.36, -0.14, 0.06, 0.27], 0.12);
    p.col('navy').box(0.94, 0.09, 0.48, 0, 0.14);
    p.col('livery').tubeX(10, 0.21, 0.21, -0.1, 0.34, 0.46);
    p.col('ink').tubeX(10, 0.215, 0.2, 0.34, 0.46, 0.46);
    p.fine(() => { for (const x of [0.02, 0.2]) p.col('brass').tubeX(10, 0.217, 0.217, x, x + 0.03, 0.46); p.lit(() => p.col('bone').tubeX(8, 0.07, 0.06, 0.45, 0.49, 0.62)); });
    p.col('ink').stack(8, [[0.09, 0], [0.08, 0.24], [0.12, 0.3]], 0.36, 0.64);
    for (const x of [0.2, 0.04]) p.col('brass').stack(8, [[0.08, 0], [0.08, 0.1], [0.03, 0.16]], x, 0.64);
    p.col('livery').box(0.2, 0.52, 0.5, -0.19, 0.23);
    p.col('navy').box(0.28, 0.05, 0.6, -0.19, 0.75);
    p.fine(() => p.pane(0.12, 0.16, -0.19, 0.52, 0.255, 'ink').pane(0.12, 0.16, -0.19, 0.52, -0.255, 'ink'));
    p.col('livery').box(0.2, 0.32, 0.46, -0.38, 0.23);
    p.col('ink').box(0.17, 0.12, 0.38, -0.38, 0.55, 0, 0.6);
    p.col('brick').endways([[-0.22, 0.05], [0.22, 0.05], [0.18, 0.2], [-0.18, 0.2]], 0.44, 0.49);
  },
  /** A flat wedge for a nose, and ribbed sides. */
  diesel(p) {
    wheels(p, [-0.34, -0.2, 0.18, 0.32], 0.09);
    p.col('navy').box(0.94, 0.09, 0.48, 0, 0.13);
    p.col('livery').sideways([[-0.46, 0.22], [0.47, 0.22], [0.47, 0.4], [0.24, 0.76], [-0.46, 0.76]], -0.25, 0.25);
    p.col('navy').box(0.62, 0.06, 0.4, -0.14, 0.76, 0, 0.9);
    p.col('ink').face([[0.462, 0.43, -0.2], [0.462, 0.43, 0.2], [0.29, 0.7, 0.2], [0.29, 0.7, -0.2]], [0, 0.4, 0]);
    p.fine(() => {
      p.use('flute'); for (const s of [-1, 1]) p.col('cream').box(0.6, 0.2, 0.02, -0.12, 0.28, s * 0.255); p.use('paper');
      for (const s of [-1, 1]) p.pane(0.14, 0.13, 0.13, 0.54, s * 0.255, 'ink');
      p.col('bone').box(0.02, 0.07, 0.3, 0.475, 0.28);
    });
    p.col('ink').box(0.16, 0.08, 0.16, -0.26, 0.82);
    p.lit(() => p.col('bone').box(0.03, 0.07, 0.08, 0.485, 0.3));
  },
  /** A cab at each end, and fans on the roof. */
  diesel2(p) {
    wheels(p, [-0.36, -0.22, -0.08, 0.08, 0.22, 0.36], 0.09);
    p.col('navy').box(0.96, 0.11, 0.5, 0, 0.13);
    p.col('livery').box(0.5, 0.46, 0.44, 0, 0.24);
    for (const s of [-1, 1]) {
      p.col('livery').sideways([[s * 0.24, 0.24], [s * 0.47, 0.24], [s * 0.45, 0.62], [s * 0.38, 0.86], [s * 0.24, 0.86]], -0.25, 0.25);
      p.col('ink').box(0.03, 0.14, 0.38, s * 0.445, 0.62);
      p.fine(() => p.col('brass').box(0.02, 0.09, 0.46, s * 0.475, 0.26));
    }
    for (const x of [-0.12, 0.12]) { p.col('ink').drum(8, 0.1, 0.1, 0.05, x, 0.7); p.moving(MOVE.spinY, x, 0.75, 0, () => { p.col('steel').box(0.17, 0.02, 0.04, x, 0.755); p.box(0.04, 0.02, 0.17, x, 0.755); }); }
    p.fine(() => { p.use('flute'); for (const s of [-1, 1]) p.col('slate').box(0.42, 0.24, 0.02, 0, 0.32, s * 0.225); p.use('paper'); });
    p.lit(() => p.col('bone').box(0.03, 0.07, 0.08, 0.475, 0.42));
  },
  /** A streamlined fold with an arm up to the wire. */
  electric(p) {
    wheels(p, [-0.32, -0.18, 0.18, 0.32], 0.09);
    p.col('navy').box(0.9, 0.09, 0.46, 0, 0.13);
    p.col('livery').sideways([[-0.48, 0.24], [0.48, 0.24], [0.5, 0.34], [0.34, 0.68], [-0.34, 0.68], [-0.5, 0.34]], -0.25, 0.25);
    for (const s of [-1, 1]) p.col('ink').face([[s * 0.475, 0.4, -0.19], [s * 0.475, 0.4, 0.19], [s * 0.37, 0.63, 0.19], [s * 0.37, 0.63, -0.19]], [0, 0.4, 0]);
    p.fine(() => { for (const s of [-1, 1]) { p.col('cream').box(0.72, 0.05, 0.02, 0, 0.32, s * 0.257); for (const x of [-0.16, 0, 0.16]) p.pane(0.1, 0.12, x, 0.44, s * 0.257, 'ink'); } });
    p.col('navy').box(0.42, 0.05, 0.36, 0, 0.68);
    p.at(-0.12, 0.74, 0, () => p.col('steel').box(0.32, 0.03, 0.04, 0.14, 0), 0, 0.9);
    p.at(0.1, 0.99, 0, () => p.col('steel').box(0.24, 0.03, 0.04, -0.1, 0), 0, -0.9);
    p.col('ink').box(0.05, 0.03, 0.42, -0.02, 1.13);
    p.col('cyan', 1.9).box(0.07, 0.035, 0.08, -0.02, 1.155);
    p.lit(() => p.col('bone').box(0.03, 0.07, 0.08, 0.5, 0.28));
  },
};

export const WAGON_MODELS: Record<WagonId, Recipe> = {
  coach(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('navy').box(0.9, 0.07, 0.44, 0, 0.12);
    p.col('livery').box(0.88, 0.17, 0.48, 0, 0.19);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) for (const s of [-1, 1]) p.col('livery').box(0.05, 0.22, 0.03, x, 0.36, s * 0.225);
    p.col('cream').endways([[-0.27, 0.57], [0.27, 0.57], [0.17, 0.67], [-0.17, 0.67]], -0.46, 0.46);
  },
  mailvan(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('navy').box(0.9, 0.07, 0.44, 0, 0.12);
    p.col('bone').box(0.88, 0.42, 0.46, 0, 0.19);
    p.col('livery').box(0.92, 0.05, 0.52, 0, 0.61);
    for (const s of [-1, 1]) {
      // The flap of an envelope, sealed with a red spot.
      p.col('cream').loft([[[-0.4, 0.58, s * 0.232], [0.4, 0.58, s * 0.232], [0, 0.34, s * 0.232]], [[-0.4, 0.58, s * 0.262], [0.4, 0.58, s * 0.262], [0, 0.34, s * 0.262]]]);
      p.fine(() => p.col('brick').tubeZ(6, 0.045, 0.045, Math.min(s * 0.26, s * 0.28), Math.max(s * 0.26, s * 0.28), 0.38));
    }
  },
  hopper(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('navy').box(0.9, 0.07, 0.4, 0, 0.12);
    const ring = (w: number, d: number, y: number): [number, number, number][] => [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d]];
    p.col('livery').loft([ring(0.3, 0.12, 0.19), ring(0.45, 0.27, 0.48)], false);
    p.col('ink', 1.4).lining([ring(0.27, 0.1, 0.24), ring(0.41, 0.235, 0.48)]);
    p.col('ink').box(0.56, 0.02, 0.2, 0, 0.23);
    p.col('kraft').box(0.92, 0.04, 0.04, 0, 0.47, 0.265).box(0.92, 0.04, 0.04, 0, 0.47, -0.265).box(0.04, 0.04, 0.5, 0.445, 0.47).box(0.04, 0.04, 0.5, -0.445, 0.47);
  },
  flat(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('livery').box(0.92, 0.07, 0.48, 0, 0.14);
    p.use('kraft').col('board').box(0.88, 0.03, 0.44, 0, 0.21).use('paper');
    for (const x of [-0.4, 0, 0.4]) for (const s of [-1, 1]) p.col('wood').box(0.04, 0.24, 0.04, x, 0.21, s * 0.23);
  },
  boxcar(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('navy').box(0.9, 0.07, 0.44, 0, 0.12);
    p.use('flute').col('board').box(0.88, 0.42, 0.46, 0, 0.19).use('paper');
    p.col('livery').endways([[-0.27, 0.6], [0.27, 0.6], [0, 0.7]], -0.46, 0.46);
    for (const s of [-1, 1]) p.use('kraft').col('kraft').box(0.34, 0.36, 0.03, -0.12, 0.21, s * 0.245).use('paper').col('ink').box(0.86, 0.025, 0.02, 0, 0.57, s * 0.242);
  },
  tanker(p) {
    wheels(p, [-0.3, 0.3], 0.09);
    p.col('livery').box(0.92, 0.07, 0.42, 0, 0.12);
    p.use('kraft').col('liner').tubeX(10, 0.2, 0.2, -0.42, 0.42, 0.41).use('paper');
    p.col('livery').drum(8, 0.08, 0.08, 0.07, 0, 0.59);
    p.fine(() => { for (const x of [-0.42, 0.42]) p.col('kraft').tubeX(10, 0.17, 0.17, x - 0.012, x + 0.012, 0.41); });
  },
};

const lumps = (p: Paper, c: Colour, seed: number, r = 0.075) => {
  p.col(c).box(0.7, 0.06, 0.32, 0, 0.36);
  for (let i = 0; i < 15; i++) p.piece(i / 15, () => {
    const h = (k: number) => { const x = Math.sin((i + seed) * 91.7 + k * 47.3) * 9871.3; return x - Math.floor(x); };
    p.at(-0.33 + (i % 5) * 0.165 + (h(1) - 0.5) * 0.05, 0.42 + (i > 9 ? 0.06 : 0) + h(4) * 0.03, -0.14 + (Math.floor(i / 5) % 3) * 0.14, () => p.stack(5, [[0.5 * r, -0.5 * r], [r, 0.1 * r], [0.45 * r, 0.9 * r]]), h(2) * 3, h(3) * 0.8);
  });
};
/** What a wagon has in it, to be drawn over the wagon. Platforms and yards stack the same things. */
export const CARGO_MODELS: Record<GoodId, Recipe> = {
  passengers(p) {
    const c: Colour[] = ['brick', 'teal', 'brass', 'leaf', 'slate', 'bone'];
    for (let i = 0; i < 10; i++) p.piece(i / 10, () => {
      const x = -0.34 + (i % 5) * 0.17, z = i < 5 ? 0.11 : -0.11;
      p.col(c[(i * 5) % 6]).drum(6, 0.055, 0.035, 0.2, x, 0.21, z); p.col('liner').stack(6, [[0.03, 0], [0.05, 0.04], [0.03, 0.09]], x, 0.41, z);
    });
  },
  mail(p) { for (let i = 0; i < 8; i++) p.piece(i / 8, () => p.at(-0.27 + (i % 4) * 0.18, 0.2 + Math.floor(i / 4) * 0.09, 0, () => { p.col(i % 3 ? 'bone' : 'cream').box(0.16, 0.08, 0.36); p.col('brick').box(0.03, 0.01, 0.03, 0, 0.08, 0.06); }, (i % 3) * 0.12)); },
  coal: p => lumps(p, 'ink', 1),
  ore: p => lumps(p, 'rust', 2),
  grain(p) {
    p.col('gold').loft([[[-0.38, 0.38, -0.2], [0.38, 0.38, -0.2], [0.38, 0.38, 0.2], [-0.38, 0.38, 0.2]], [[-0.2, 0.55, -0.05], [0.2, 0.55, -0.05], [0.2, 0.55, 0.05], [-0.2, 0.55, 0.05]]]);
    p.fine(() => { for (let i = 0; i < 14; i++) { const h = (k: number) => { const x = Math.sin(i * 77.7 + k * 13.3) * 4871.3; return x - Math.floor(x); }; p.at(-0.3 + h(1) * 0.6, 0.45 + h(2) * 0.08, -0.13 + h(3) * 0.26, () => p.col(i % 2 ? 'brass' : 'bone').box(0.05, 0.01, 0.035), h(4) * 6, h(5)); } });
  },
  logs(p) { const at: [number, number][] = [[-0.14, 0.31], [0, 0.31], [0.14, 0.31], [-0.07, 0.43], [0.07, 0.43], [0, 0.55]]; at.forEach(([z, y], i) => p.piece(i / 6, () => { p.use('kraft').col('wood').tubeX(7, 0.068, 0.068, -0.38, 0.38 - (i % 2) * 0.04, y, z).use('paper'); p.fine(() => { for (const x of [-0.385, 0.386 - (i % 2) * 0.04]) p.col('liner').tubeX(7, 0.045, 0.045, x - 0.008, x + 0.008, y, z); }); })); },
  planks(p) { for (let i = 0; i < 9; i++) p.piece(i / 9, () => p.use('kraft').col(i % 2 ? 'liner' : 'bed').box(0.8, 0.055, 0.12, (i % 3) * 0.02 - 0.02, 0.245 + Math.floor(i / 3) * 0.065, -0.135 + (i % 3) * 0.135).use('paper')); },
  steel(p) { const beam = (y: number, z: number) => p.col('steel').box(0.78, 0.025, 0.12, 0, y, z).box(0.78, 0.07, 0.03, 0, y + 0.025, z).box(0.78, 0.025, 0.12, 0, y + 0.095, z); [[0.245, -0.14], [0.245, 0], [0.245, 0.14], [0.37, -0.07], [0.37, 0.07]].forEach(([y, z], i) => p.piece(i / 5, () => { beam(y, z); })); },
  flour: p => doorTag(p, 'bone', q => q.col('cream').box(0.12, 0.15, 0.02, 0, -0.07).col('kraft').box(0.07, 0.03, 0.022, 0, 0.08)),
  bread: p => doorTag(p, 'gold', q => q.col('rust').sideways([[-0.09, -0.05], [0.09, -0.05], [0.1, 0.02], [0.05, 0.07], [-0.05, 0.07], [-0.1, 0.02]], -0.01, 0.01)),
  furniture: p => doorTag(p, 'cream', q => q.col('brick').box(0.03, 0.17, 0.02, -0.06, -0.08).box(0.13, 0.03, 0.02, 0, -0.01).box(0.03, 0.08, 0.02, 0.05, -0.08)),
  tools: p => doorTag(p, 'bone', q => q.col('slate').box(0.15, 0.06, 0.02, 0, 0.03).col('wood').box(0.035, 0.12, 0.02, 0, -0.09)),
  parts: p => doorTag(p, 'brass', q => q.col('navy').tubeZ(8, 0.08, 0.08, -0.01, 0.01, 0).col('brass').tubeZ(6, 0.03, 0.03, -0.012, 0.012, 0)),
  oil: p => { p.col('ink').tubeX(10, 0.21, 0.21, -0.28, 0.28, 0.41); p.fine(() => p.col('steel').drum(6, 0.03, 0.001, 0.08, 0, 0.66)); },
  diesel: p => { p.col('brass').tubeX(10, 0.21, 0.21, -0.28, 0.28, 0.41); p.fine(() => p.col('steel').drum(6, 0.03, 0.001, 0.08, 0, 0.66)); },
};
function doorTag(p: Paper, c: Colour, cut: (p: Paper) => void) {
  for (const s of [-1, 1]) p.at(0.22, 0.41, s * 0.255, () => { p.col(c).box(0.26, 0.26, 0.015, 0, -0.13); p.at(0, 0, 0.012, () => cut(p)); }, s < 0 ? Math.PI : 0);
}
/** Goods stood on a platform, for the ones that are only a tag when they're in a wagon. */
export const CRATE: Recipe = p => { p.use('kraft').col('board').box(0.3, 0.24, 0.28, 0, 0).use('paper').col('tape').box(0.31, 0.02, 0.06, 0, 0.235).box(0.31, 0.24, 0.05, 0, 0.002); };
export const BARREL: Recipe = p => { p.use('kraft').col('liner').drum(8, 0.13, 0.13, 0.3).use('paper').col('livery').drum(8, 0.138, 0.138, 0.08, 0, 0.11); };

// ---- Towns

const chimney = (p: Paper, x: number, z: number, y: number, h: number, r = 0.09, band: Colour = 'brass') => { p.col('greyD').drum(8, r * 1.2, r, h, x, y, z); p.col(band).drum(8, r * 1.25, r * 1.25, 0.08, x, y + h - 0.12, z); };
const yard = (p: Paper, w: number, d: number, c: Colour = 'bed') => { p.use('kraft').col(c).box(w - 0.12, 0.05, d - 0.12, 0, 0, 0, 0.99).use('paper'); };
const cottage = (p: Paper, look: number, x: number, z: number, roof: Colour, yaw = 0) => p.at(x, 0.03, z, () => {
  const [w, h, d, r] = [[0.9, 0.55, 0.72, 0.42], [0.74, 0.85, 0.7, 0.36], [1.02, 0.5, 0.66, 0.5]][look];
  p.house(w, h, d, r, look === 1 ? 'bone' : 'cream', roof);
  p.pane(0.16, 0.3, w * 0.2, 0.02, d / 2, 'wood'); p.pane(0.16, 0.16, -w * 0.22, 0.2, d / 2, 'slate');
  if (look === 1) p.pane(0.14, 0.15, w * 0.2, 0.52, d / 2, 'slate').pane(0.14, 0.15, -w * 0.22, 0.52, d / 2, 'slate');
  p.fine(() => { p.pane(0.2, 0.03, -w * 0.22, 0.17, d / 2 + 0.02, 'bone', 0.05); p.col('brick').box(0.13, 0.32, 0.13, -w * 0.25, h + r * 0.45, -d * 0.12).col('ink').box(0.09, 0.03, 0.09, -w * 0.25, h + r * 0.45 + 0.32, -d * 0.12); });
}, yaw);
const bush = (p: Paper, x: number, z: number, s = 1) => p.col('leafD').stack(6, [[0.1 * s, 0], [0.17 * s, 0.09 * s], [0.06 * s, 0.24 * s]], x, 0.03, z);

export const BUILDING_MODELS: Record<BuildingId, (look: number) => Recipe> = {
  houses: look => p => {
    yard(p, 4, 2, 'leaf');
    const roofs: Colour[] = [['brick', 'teal', 'brass'], ['slate', 'brick', 'teal'], ['brass', 'slate', 'brick']][look] as Colour[];
    cottage(p, look, -1.3, -0.35, roofs[0]); cottage(p, (look + 1) % 3, 0, -0.45, roofs[1]); cottage(p, (look + 2) % 3, 1.3, -0.3, roofs[2]);
    p.use('kraft').col('bed').box(3.5, 0.02, 0.26, 0, 0.045, 0.55).use('paper');
    p.fine(() => { bush(p, -1.7, 0.2); bush(p, 0.7, 0.2, 0.8); bush(p, 1.78, 0.3, 0.9); for (let i = 0; i < 9; i++) p.col('bone').box(0.04, 0.14, 0.03, -1.7 + i * 0.16, 0.04, 0.8); p.box(1.4, 0.03, 0.02, -1.06, 0.11, 0.8); });
  },
  /** A red pillar box and a big envelope. */
  post: () => p => {
    yard(p, 2, 2);
    p.house(1.3, 0.8, 0.9, 0.4, 'cream', 'brick', -0.1, 0.04, -0.35);
    p.pane(0.24, 0.42, 0.12, 0.05, 0.11, 'navy'); p.pane(0.2, 0.2, -0.45, 0.32, 0.11, 'slate');
    p.at(-0.1, 1.12, 0.16, () => { p.col('bone').box(0.72, 0.46, 0.05, 0, 0); p.at(0, 0, 0.03, () => p.col('cream').loft([[[-0.35, 0.45, 0], [0.35, 0.45, 0], [0, 0.18, 0]], [[-0.35, 0.45, 0.03], [0.35, 0.45, 0.03], [0, 0.18, 0.03]]])); p.col('brick').tubeZ(8, 0.06, 0.06, 0.05, 0.08, 0.2); }, 0, 0, -0.1);
    p.col('brick').drum(8, 0.17, 0.17, 0.52, 0.62, 0.04, 0.5); p.stack(8, [[0.21, 0], [0.21, 0.06], [0.05, 0.16]], 0.62, 0.56, 0.5); p.col('ink').box(0.2, 0.04, 0.02, 0.62, 0.42, 0.67);
  },
  /** A turning wheel on a headframe. */
  coalpit: () => p => {
    yard(p, 2, 2, 'greyD');
    for (const [x, z] of [[-0.4, -0.35], [0.4, -0.35], [-0.4, 0.35], [0.4, 0.35]]) p.at(x, 0.03, z, () => p.col('navy').box(0.1, 1.72, 0.1), 0, x > 0 ? 0.16 : -0.16, z > 0 ? -0.12 : 0.12);
    p.col('slate').box(0.6, 0.08, 0.5, 0, 1.62); p.box(0.8, 0.06, 0.66, 0, 0.8);
    p.moving(MOVE.spinZ, 0, 2.0, 0, () => { p.col('brass').tubeZ(10, 0.44, 0.44, -0.06, 0.06, 2.0); p.col('navy').box(0.8, 0.1, 0.16, 0, 1.95).box(0.1, 0.8, 0.16, 0, 1.6); });
    p.house(0.7, 0.45, 0.55, 0.25, 'board', 'navy', -0.55, 0.04, 0.6);
    for (const [x, z, s] of [[0.62, 0.62, 1], [0.35, 0.75, 0.7], [0.7, 0.3, 0.7]]) p.col('ink').stack(6, [[0.24 * s, 0], [0.2 * s, 0.14 * s], [0.03, 0.34 * s]], x, 0.04, z);
  },
  /** A stack of rolled logs, and a saw horse. */
  forester: () => p => {
    yard(p, 2, 2, 'leafD');
    [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([c, r]) => { p.use('kraft').col('wood').tubeX(8, 0.19, 0.19, -0.75, 0.5, 0.23 + r * 0.33, -0.7 + c * 0.38).use('paper').col('liner').tubeX(8, 0.13, 0.13, 0.5, 0.515, 0.23 + r * 0.33, -0.7 + c * 0.38); });
    p.at(0.1, 0.04, 0.68, () => { for (const x of [-0.35, 0.35]) for (const s of [-1, 1]) p.at(x, 0, 0, () => p.col('wood').box(0.07, 0.6, 0.06), 0, 0, s * 0.5); p.use('kraft').col('wood').tubeX(7, 0.09, 0.09, -0.55, 0.55, 0.5).use('paper'); });
    p.moving(MOVE.slide, 0.1, 0.7, 0.68, () => { p.col('steel').box(0.7, 0.13, 0.025, 0.1, 0.52, 0.68); p.col('brick').box(0.12, 0.2, 0.06, 0.48, 0.52, 0.68); });
    p.col('leafD').stack(6, [[0.3, 0], [0.02, 0.8]], 0.74, 0.3, -0.6); p.stack(6, [[0.24, 0], [0.02, 0.6]], 0.74, 0.7, -0.6); p.col('wood').drum(6, 0.07, 0.07, 0.3, 0.74, 0.03, -0.6);
  },
  /** A great turning blade. */
  sawmill: () => p => {
    yard(p, 2, 2);
    p.house(1.5, 0.75, 0.95, 0.42, 'board', 'teal', 0, 0.04, -0.4);
    p.pane(0.5, 0.5, 0.35, 0.05, 0.08, 'ink');
    p.moving(MOVE.spinZ, -0.35, 0.72, 0.3, () => { p.col('steel').tubeZ(12, 0.56, 0.56, 0.27, 0.32, 0.72, -0.35); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; p.at(-0.35 + Math.cos(a) * 0.56, 0.72 + Math.sin(a) * 0.56, 0.295, () => p.box(0.16, 0.1, 0.05, 0, -0.05), 0, a + 0.6); } p.col('brick').tubeZ(8, 0.14, 0.14, 0.25, 0.36, 0.72, -0.35); });
    p.use('kraft').col('liner'); for (let i = 0; i < 4; i++) p.box(0.7, 0.07, 0.42, 0.52, 0.05 + i * 0.085, 0.62); p.use('paper');
  },
  /** A barn, and strips of fringed gold. */
  farm: () => p => {
    yard(p, 3, 2, 'leaf');
    p.at(-0.85, 0.04, -0.25, () => { p.col('brick').endways([[-0.5, 0], [0.5, 0], [0.5, 0.6], [0.3, 0.95], [0, 1.1], [-0.3, 0.95], [-0.5, 0.6]], -0.5, 0.5); p.col('bone').box(0.36, 0.5, 0.03, 0, 0, 0.515); p.col('brick').box(0.28, 0.42, 0.03, 0, 0.02, 0.53); p.col('navy'); for (const e of [-1, 1]) p.endways([[e * 0.55, 0.6], [e * 0.55, 0.65], [e * 0.3, 1.02], [e * 0.3, 0.96]], -0.55, 0.55).endways([[e * 0.3, 0.96], [e * 0.3, 1.02], [0, 1.17], [0, 1.1]], -0.55, 0.55); }, 0);
    p.moving(MOVE.rockX, 0.55, 0.05, 0, () => { for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) p.col(i % 2 ? 'gold' : 'brass').stack(3, [[0.11, 0], [0.09, 0.2], [0.0, 0.34 + ((i * 7 + r * 3) % 4) * 0.03]], 0.12 + i * 0.22, 0.04, -0.72 + r * 0.36); });
    p.fine(() => { for (let r = 0; r < 5; r++) p.use('kraft').col('kraft').box(1.42, 0.015, 0.2, 0.67, 0.045, -0.72 + r * 0.36).use('paper'); });
  },
  /** Four sails. */
  mill: () => p => {
    yard(p, 2, 2, 'leaf');
    p.col('bone').stack(8, [[0.56, 0], [0.4, 1.25]], 0, 0.04, -0.1); p.col('brick').stack(8, [[0.46, 0], [0.3, 0.26], [0.03, 0.46]], 0, 1.29, -0.1);
    p.pane(0.24, 0.42, 0, 0.05, 0.42, 'wood', 0.1); p.pane(0.16, 0.16, 0, 0.75, 0.34, 'slate', 0.1);
    p.moving(MOVE.spinZ, 0, 1.4, 0.46, () => { for (let i = 0; i < 4; i++) p.at(0, 1.4, 0.46, () => { p.col('wood').box(0.05, 0.95, 0.05, 0, 0); p.use('flute').col('cream').box(0.24, 0.74, 0.02, 0.13, 0.18).use('paper'); }, 0, (i * Math.PI) / 2); p.col('brass').tubeZ(8, 0.09, 0.09, 0.36, 0.55, 1.4); });
    for (const [x, z] of [[0.65, 0.55], [0.45, 0.72], [-0.65, 0.6]]) p.col('cream').stack(6, [[0.12, 0], [0.15, 0.12], [0.06, 0.26]], x, 0.04, z);
  },
  /** An oven chimney, and a loaf for a sign. */
  bakery: () => p => {
    yard(p, 2, 2);
    p.house(1.3, 0.72, 1, 0.45, 'liner', 'brass', -0.15, 0.04, -0.25);
    p.pane(0.5, 0.34, -0.3, 0.24, 0.26, 'ink'); p.pane(0.22, 0.46, 0.25, 0.05, 0.26, 'wood');
    p.use('flute'); for (let i = 0; i < 5; i++) p.at(-0.5 + i * 0.1 - 0.0, 0.62, 0.36, () => p.col(i % 2 ? 'brick' : 'bone').box(0.1, 0.02, 0.24), 0, 0, 0.45); p.use('paper');
    p.col('brick').stack(8, [[0.26, 0], [0.24, 0.9], [0.15, 1.1], [0.15, 1.6]], 0.68, 0.04, -0.45); p.col('ink').drum(8, 0.18, 0.18, 0.09, 0.68, 1.64, -0.45);
    p.moving(MOVE.bob, -0.15, 1.3, 0, () => { p.col('wood').box(0.05, 0.22, 0.05, -0.15, 1.18, 0.02); p.col('rust').sideways([[-0.38, 1.4], [0.38, 1.4], [0.44, 1.52], [0.3, 1.72], [-0.3, 1.72], [-0.44, 1.52]].map(([x, y]) => [x - 0.15, y]), -0.12, 0.14); p.col('gold'); for (const x of [-0.2, 0, 0.2]) p.box(0.06, 0.04, 0.28, x - 0.15, 1.7, 0.01); });
  },
  /** A cart track going into a hill of card. */
  ironmine: () => p => {
    yard(p, 2, 2, 'greyD');
    p.col('grey').stack(7, [[0.95, 0], [0.86, 0.3]], -0.05, 0.03, -0.15); p.col('greyD').stack(7, [[0.76, 0], [0.66, 0.3]], -0.1, 0.33, -0.22); p.col('grey').stack(7, [[0.5, 0], [0.38, 0.3]], -0.1, 0.63, -0.3); p.col('rust').stack(6, [[0.24, 0], [0.12, 0.22]], -0.12, 0.93, -0.32);
    p.col('wood').box(0.1, 0.52, 0.12, -0.28, 0.04, 0.72).box(0.1, 0.52, 0.12, 0.28, 0.04, 0.72).box(0.72, 0.1, 0.14, 0, 0.56, 0.72); p.col('ink').box(0.48, 0.5, 0.06, 0, 0.05, 0.7);
    p.col('ink').box(0.03, 0.02, 0.3, -0.1, 0.05, 0.84).box(0.03, 0.02, 0.3, 0.1, 0.05, 0.84);
    p.moving(MOVE.slide, 0.55, 0.1, 0.75, () => { p.col('slate').box(0.34, 0.2, 0.26, 0.62, 0.13, 0.72); p.col('rust').stack(5, [[0.13, 0], [0.04, 0.13]], 0.62, 0.32, 0.72); p.col('ink'); for (const x of [0.52, 0.72]) p.tubeZ(6, 0.06, 0.06, 0.58, 0.86, 0.1, x); });
  },
  /** Two chimneys, and a ladle that tips. */
  steelworks: () => p => {
    yard(p, 3, 2, 'greyD');
    p.col('slate').box(1.5, 0.8, 1.2, -0.5, 0.04, -0.2);
    p.col('navy'); for (let i = 0; i < 3; i++) p.sideways([[-1.25 + i * 0.5, 0.84], [-0.75 + i * 0.5, 0.84], [-1.25 + i * 0.5, 1.12]], -0.8, 0.4);
    for (const x of [-0.75, -0.25]) chimney(p, x, -0.55, 0.8, 1.35, 0.14, 'brick');
    p.pane(0.5, 0.5, -0.7, 0.05, 0.41, 'ink'); p.col('gold', 2).box(0.36, 0.3, 0.03, -0.7, 0.06, 0.42);
    p.col('navy').box(0.1, 1.15, 0.1, 0.55, 0.04, 0.5).box(0.1, 1.15, 0.1, 1.25, 0.04, 0.5).box(0.86, 0.1, 0.12, 0.9, 1.15, 0.5);
    p.moving(MOVE.rockZ, 0.9, 0.95, 0.5, () => { p.col('ink').box(0.05, 0.3, 0.05, 0.9, 0.9, 0.5); p.col('greyD').stack(8, [[0.2, 0], [0.29, 0.42]], 0.9, 0.5, 0.5); p.col('gold', 2).drum(8, 0.23, 0.23, 0.02, 0.9, 0.92, 0.5); });
    p.col('steel'); for (let i = 0; i < 3; i++) p.box(0.8, 0.08, 0.12, 0.9, 0.05 + i * 0.09, -0.4 + i * 0.03);
  },
  /** A giant chair on the roof. */
  furnitureworks: () => p => {
    yard(p, 2, 2);
    p.col('cream').box(1.55, 0.75, 1.15, 0, 0.04, -0.25); p.col('teal').box(1.65, 0.08, 1.25, 0, 0.79, -0.25);
    p.pane(0.6, 0.5, 0.3, 0.05, 0.33, 'wood'); p.pane(0.3, 0.22, -0.4, 0.35, 0.33, 'slate');
    p.moving(MOVE.rockX, 0, 0.87, -0.25, () => { p.col('brick'); for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.02]) p.box(0.09, 0.45, 0.09, x, 0.87, z); p.box(0.76, 0.09, 0.66, 0, 1.3, -0.24); for (const x of [-0.3, 0.3]) p.box(0.09, 0.72, 0.09, x, 1.39, -0.5); p.col('brass').box(0.6, 0.12, 0.07, 0, 1.92, -0.5).box(0.6, 0.12, 0.07, 0, 1.65, -0.5); });
    p.use('kraft').col('liner'); for (let i = 0; i < 3; i++) p.box(0.6, 0.06, 0.3, -0.5, 0.05 + i * 0.075, 0.68); p.use('paper');
  },
  /** A giant hammer that taps. */
  toolworks: () => p => {
    yard(p, 2, 2, 'greyD');
    p.house(1.1, 0.7, 1.3, 0.3, 'board', 'slate', -0.35, 0.04, -0.1);
    p.pane(0.4, 0.44, -0.35, 0.05, 0.56, 'ink');
    p.col('ink').stack(4, [[0.3, 0], [0.18, 0.18], [0.32, 0.36]], 0.58, 0.04, 0.45);
    p.moving(MOVE.rockZ, -0.3, 1.2, 0.45, () => { p.col('wood').box(1.0, 0.1, 0.1, 0.12, 1.18, 0.45); p.col('steel').box(0.26, 0.55, 0.3, 0.6, 0.92, 0.45); p.col('brick').box(0.28, 0.08, 0.32, 0.6, 1.2, 0.45); });
    p.col('navy').box(0.12, 1.2, 0.12, -0.3, 0.04, 0.45);
  },
  /** A nodding pump. */
  derrick: () => p => {
    yard(p, 2, 2, 'greyD');
    p.at(-0.05, 0.04, 0, () => { for (const x of [-0.24, 0.24]) p.at(x, 0, 0, () => p.col('navy').box(0.1, 1.15, 0.34), 0, x > 0 ? 0.2 : -0.2); p.col('slate').box(1.5, 0.1, 0.6, 0, 0); });
    p.moving(MOVE.rockZ, -0.05, 1.2, 0, () => { p.col('brass').box(1.5, 0.14, 0.16, -0.02, 1.13); p.col('ink').sideways([[0.68, 0.92], [0.86, 1.0], [0.92, 1.22], [0.84, 1.44], [0.68, 1.46]], -0.12, 0.12); p.col('brick').box(0.3, 0.34, 0.3, -0.66, 0.95); });
    p.col('ink').box(0.03, 0.9, 0.03, 0.8, 0.04); p.col('steel').drum(8, 0.13, 0.13, 0.14, 0.8, 0.04);
    p.col('ink').drum(10, 0.28, 0.28, 0.5, -0.5, 0.04, 0.68).col('brass').drum(10, 0.29, 0.29, 0.08, -0.5, 0.28, 0.68);
  },
  /** A cluster of tubes. */
  refinery: () => p => {
    yard(p, 3, 2, 'greyD');
    for (const [x, z, r, h, c] of [[-1.05, -0.4, 0.3, 1.5, 'liner'], [-0.4, -0.5, 0.24, 1.95, 'bone'], [0.15, -0.45, 0.28, 1.25, 'liner'], [-0.75, 0.3, 0.2, 1.05, 'bone']] as [number, number, number, number, Colour][]) { p.use('kraft').col(c).drum(10, r, r, h, x, 0.04, z).use('paper').col('ink').drum(10, r + 0.02, r + 0.02, 0.1, x, 0.04 + h * 0.6, z).col('brick').stack(10, [[r + 0.02, 0], [r * 0.5, 0.12]], x, 0.04 + h, z); }
    p.col('steel').box(1.4, 0.07, 0.07, -0.45, 0.95, -0.2).box(0.07, 0.07, 0.7, -0.75, 0.85, 0);
    p.col('bone').tubeX(10, 0.36, 0.36, 0.45, 1.3, 0.46, 0.35); p.col('brass').tubeX(10, 0.37, 0.37, 0.75, 1.0, 0.46, 0.35); p.col('navy').box(0.1, 0.2, 0.6, 0.6, 0.04, 0.35).box(0.1, 0.2, 0.6, 1.15, 0.04, 0.35);
    p.moving(MOVE.bob, 0.9, 1.4, -0.5, () => { p.col('ink').drum(8, 0.09, 0.09, 1.2, 0.95, 0.1, -0.5); p.col('gold', 2).stack(6, [[0.1, 0], [0.14, 0.12], [0.0, 0.38]], 0.95, 1.32, -0.5); });
  },
  /** An arched shed with a turning cog. */
  engineworks: () => p => {
    yard(p, 3, 2);
    const arch = (r: number, h: number): [number, number][] => [[-r, 0], [r, 0], ...Array.from({ length: 7 }, (_, i) => { const a = (Math.PI * i) / 6; return [r * Math.cos(a), h + r * 0.62 * Math.sin(a)] as [number, number]; })];
    p.at(-0.35, 0.04, -0.1, () => { p.use('flute').col('teal').sideways(arch(0.95, 0.6), -0.7, 0.7).use('paper'); p.col('cream').sideways(arch(0.99, 0.6), 0.66, 0.74); p.col('ink').sideways(arch(0.62, 0.36), 0.7, 0.76); p.col('livery'); });
    p.col('brass').at(-0.35, 0.1, 0.7, () => p.box(0.5, 0.36, 0.3, 0, 0));
    p.moving(MOVE.spinZ, 1.02, 0.85, 0.2, () => { p.col('brass').tubeZ(12, 0.46, 0.46, 0.12, 0.28, 0.85, 1.02); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; p.at(1.02 + Math.cos(a) * 0.5, 0.85 + Math.sin(a) * 0.5, 0.2, () => p.box(0.18, 0.18, 0.16, 0, -0.09), 0, a); } p.col('navy').tubeZ(8, 0.16, 0.16, 0.08, 0.33, 0.85, 1.02); });
    p.col('navy').box(0.16, 0.9, 0.14, 1.02, 0.04, 0.02);
  },
  /** A wide folded cooling tower. */
  powerstation: () => p => {
    yard(p, 3, 2, 'greyD');
    p.col('cream').stack(12, [[0.82, 0], [0.62, 0.7], [0.54, 1.2], [0.6, 1.6]], -0.62, 0.04, -0.05); p.col('brick').stack(12, [[0.6, 0], [0.62, 0.12]], -0.62, 1.4, -0.05); p.col('ink').drum(12, 0.52, 0.52, 0.02, -0.62, 1.63, -0.05);
    p.col('slate').box(1.0, 0.75, 1.0, 0.8, 0.04, -0.25); p.col('navy').box(1.1, 0.08, 1.1, 0.8, 0.79, -0.25);
    chimney(p, 1.1, -0.5, 0.87, 0.75, 0.12);
    p.moving(MOVE.spinZ, 0.75, 0.42, 0.3, () => { p.col('steel').tubeZ(8, 0.26, 0.26, 0.27, 0.33, 0.42, 0.75); p.col('cyan', 1.8).box(0.44, 0.06, 0.09, 0.75, 0.39, 0.3).box(0.06, 0.44, 0.09, 0.75, 0.2, 0.3); });
    p.col('ink').stack(6, [[0.26, 0], [0.04, 0.26]], 1.1, 0.04, 0.65);
  },
};

/** The island between a town's tracks, with a striped awning. It runs along x from 0 to `length`. */
export const PLATFORM = (length: number): Recipe => p => {
  const mid = length / 2;
  p.use('kraft').col('liner').box(length + 0.7, 0.16, 1.12, mid, 0, 0).use('paper');
  p.fine(() => { for (const s of [-1, 1]) p.col('bone').box(length + 0.66, 0.012, 0.05, mid, 0.16, s * 0.5); });
  const w = Math.min(length - 0.6, 5);
  for (const x of [mid - w / 2 + 0.2, mid, mid + w / 2 - 0.2]) p.col('navy').box(0.08, 0.82, 0.08, x, 0.16, 0);
  // A lamp at each end.
  for (const x of [-0.2, length + 0.2]) { p.col('navy').box(0.05, 0.62, 0.05, x, 0.16, 0); p.lit(() => p.col('bone').box(0.11, 0.12, 0.11, x, 0.78, 0)); p.col('navy').box(0.15, 0.03, 0.15, x, 0.9, 0); }
  const n = Math.round(w / 0.4) | 1, step = w / n;
  for (let i = 0; i < n; i++) { p.col(i % 2 ? 'bone' : 'brick'); const x0 = mid - w / 2 + i * step, x1 = x0 + step; for (const s of [-1, 1]) p.endways([[0, 1.14], [0, 1.1], [s * 0.42, 0.95], [s * 0.42, 0.99]], x0, x1).endways([[s * 0.41, 0.86], [s * 0.43, 0.86], [s * 0.43, 0.98], [s * 0.41, 0.98]], x0, x1); }
};
/** One end of a gate: an arch over the track at the sheet's edge. It stands across x. */
export const GATE_MODEL = (length: number): Recipe => p => {
  p.use('kraft').col('liner').box(length + 0.4, 0.14, 0.42, length / 2, 0, 0.72).use('paper');
  for (const x of [0.4, length - 0.4]) { for (const s of [-1, 1]) p.col('navy').box(0.16, 1.3, 0.16, x, 0, s * 0.62); p.col('slate').box(0.2, 0.26, 1.5, x, 1.3); p.col('brass').box(0.22, 0.06, 1.56, x, 1.56); }
  // The string the flags hang from, in short straight lengths that sag with them.
  const sag = (t: number): [number, number] => [0.4 + (length - 0.8) * t, 1.42 - Math.sin(t * Math.PI) * 0.16];
  p.fine(() => { for (let i = 0; i < 12; i++) { const [x0, y0] = sag(i / 12), [x1, y1] = sag((i + 1) / 12); p.col('ink').loft([[[x0, y0 - 0.01, 0.62], [x1, y1 - 0.01, 0.62], [x1, y1 + 0.015, 0.62], [x0, y0 + 0.015, 0.62]], [[x0, y0 - 0.01, 0.635], [x1, y1 - 0.01, 0.635], [x1, y1 + 0.015, 0.635], [x0, y0 + 0.015, 0.635]]]); } });
  p.fine(() => { for (let i = 0; i < 9; i++) p.at(0.4 + ((length - 0.8) * (i + 0.5)) / 9, 1.42 - Math.sin(((i + 0.5) / 9) * Math.PI) * 0.16, 0.62, () => p.col(i % 2 ? 'brass' : 'bone').loft([[[-0.12, 0, 0], [0.12, 0, 0], [0, -0.2, 0]], [[-0.12, 0, 0.015], [0.12, 0, 0.015], [0, -0.2, 0.015]]])); });
};
export const BUNTING = (length: number): Recipe => p => {
  const n = Math.round(length * 2.2);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; p.at(length * t, 1.36 - Math.sin(((t * 2) % 1) * Math.PI) * 0.18, s * 0.46, () => p.col((['brass', 'brick', 'bone', 'teal'] as const)[i % 4]).loft([[[-0.13, 0, 0], [0.13, 0, 0], [0, -0.22, 0]], [[-0.13, 0, 0.012], [0.13, 0, 0.012], [0, -0.22, 0.012]]])); }
  for (const x of [0, length / 2, length]) for (const s of [-1, 1]) p.col('wood').box(0.04, 1.4, 0.04, x, 0, s * 0.46);
};

// ---- What players build

export const DEPOT: Recipe = p => {
  // Trains leave along +x.
  p.col('navy').box(0.98, 0.05, 1.3, 0, 0);
  for (const s of [-1, 1]) p.col('cream').box(0.94, 0.95, 0.08, 0, 0.05, s * 0.56);
  p.col('cream').box(0.08, 0.95, 1.1, -0.43, 0.05);
  p.col('ink').box(0.03, 0.9, 1.02, -0.36, 0.05);
  p.col('livery'); for (const e of [-1, 1]) p.endways([[0, 1.52], [0, 1.44], [e * 0.7, 0.94], [e * 0.7, 1.02]], -0.52, 0.52);
  p.col('bone').endways([[-0.58, 1.0], [0.58, 1.0], [0, 1.42]], 0.42, 0.46);
  p.col('navy').tubeX(8, 0.12, 0.12, 0.45, 0.49, 1.14);
  for (const s of [-1, 1]) p.at(0.47, 0.05, s * 0.55, () => p.col('livery').box(0.42, 0.88, 0.05, 0.21, 0), s * 0.5);
};
export const FUEL: Record<'coal' | 'diesel', Recipe> = {
  /** A hopper and a chute. The track is towards -z. */
  coal(p) {
    p.col('navy').box(0.88, 0.06, 0.88, 0, 0);
    for (const x of [-0.32, 0.32]) for (const z of [-0.3, 0.3]) p.col('navy').box(0.09, 0.7, 0.09, x, 0.05, z);
    p.col('livery').loft([[[-0.2, 0.62, -0.2], [0.2, 0.62, -0.2], [0.2, 0.62, 0.2], [-0.2, 0.62, 0.2]], [[-0.42, 1.0, -0.4], [0.42, 1.0, -0.4], [0.42, 1.0, 0.4], [-0.42, 1.0, 0.4]], [[-0.42, 1.2, -0.4], [0.42, 1.2, -0.4], [0.42, 1.2, 0.4], [-0.42, 1.2, 0.4]]]);
    p.piece(0.02, () => p.col('ink').stack(7, [[0.36, 0], [0.26, 0.1], [0.04, 0.24]], 0, 1.18));
    p.at(0, 0.72, -0.3, () => p.col('steel').box(0.24, 0.04, 0.6, 0, 0, -0.2), 0, 0, -0.55);
  },
  diesel(p) {
    p.col('navy').box(0.88, 0.06, 0.88, 0, 0);
    for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.3]) p.col('navy').box(0.08, 0.5, 0.08, x, 0.05, z);
    p.use('kraft').col('liner').tubeX(10, 0.32, 0.32, -0.42, 0.42, 0.82).use('paper');
    p.col('livery').tubeX(10, 0.335, 0.335, -0.14, 0.14, 0.82);
    p.piece(0.02, () => p.col('brass').tubeX(10, 0.33, 0.33, 0.2, 0.34, 0.82));
    p.at(0.25, 0.4, -0.42, () => { p.col('ink').box(0.05, 0.5, 0.05); p.box(0.05, 0.05, 0.3, 0, 0.45, -0.12); });
  },
};
/** A buffer stop and a numbered post. */
export const SIDING: Recipe = p => { p.col('navy').box(0.8, 0.05, 0.5, 0, 0); p.col('brick').box(0.6, 0.12, 0.1, 0, 0.3, -0.1); for (const x of [-0.22, 0.22]) p.col('wood').box(0.08, 0.42, 0.1, x, 0.04, -0.08); p.col('wood').box(0.06, 0.9, 0.06, 0.3, 0.04, 0.15); p.col('livery').box(0.34, 0.26, 0.05, 0.3, 0.78, 0.15); p.col('bone').box(0.24, 0.17, 0.02, 0.3, 0.825, 0.115); };
/** Pallets under a crane's arm. */
export const YARD_MODEL: Recipe = p => {
  p.col('navy').box(0.94, 0.05, 0.94, 0, 0); p.use('kraft').col('board').box(0.5, 0.06, 0.5, 0.16, 0.05, 0.12).use('paper');
  p.col('livery').box(0.16, 1.3, 0.16, -0.34, 0.05, 0.3);
  p.moving(MOVE.spinY, -0.34, 1.3, 0.3, () => { p.col('livery').box(0.9, 0.1, 0.12, -0.05, 1.32, 0.3); p.col('brick').box(0.2, 0.2, 0.2, -0.44, 1.24, 0.3); p.col('ink').box(0.025, 0.4, 0.025, 0.32, 0.93, 0.3).box(0.12, 0.05, 0.12, 0.32, 0.9, 0.3); });
  for (let i = 0; i < 4; i++) p.piece(i / 4, () => p.use('kraft').col('board').box(0.22, 0.2, 0.22, 0.05 + (i % 2) * 0.24, 0.11 + Math.floor(i / 2) * 0.2, 0.12).use('paper'));
};
/** A flag on a pin. */
export const WAYPOINT: Recipe = p => { p.col('steel').box(0.03, 1.1, 0.03, 0, 0); p.col('livery').stack(8, [[0.02, 0], [0.09, 0.04], [0.09, 0.1], [0.02, 0.14]], 0, 1.08); p.moving(MOVE.rockX, 0, 0.9, 0, () => p.col('livery').loft([[[0.02, 1.04, 0], [0.02, 0.7, 0], [0.5, 0.87, 0]], [[0.02, 1.04, 0.02], [0.02, 0.7, 0.02], [0.5, 0.87, 0.02]]])); };
/** A cabinet with a cyan coil. */
export const SUBSTATION_MODEL: Recipe = p => {
  p.col('navy').box(0.94, 0.06, 0.94, 0, 0); p.col('livery').box(0.6, 0.62, 0.5, -0.1, 0.06, 0.05); p.col('navy').box(0.68, 0.06, 0.58, -0.1, 0.68, 0.05);
  p.moving(MOVE.bob, -0.1, 0.9, 0, () => { for (let i = 0; i < 4; i++) p.col(i % 2 ? 'cyanD' : 'cyan', 1.7).drum(8, 0.15 - i * 0.02, 0.15 - i * 0.02, 0.07, -0.1, 0.76 + i * 0.09, 0.05); });
  p.col('wood').box(0.08, 1.35, 0.08, 0.34, 0.05, 0); p.box(0.08, 0.06, 0.6, 0.34, 1.22, 0); p.col('bone'); for (const z of [-0.24, 0, 0.24]) p.drum(6, 0.04, 0.03, 0.09, 0.34, 1.28, z);
  p.fine(() => p.col('gold').loft([[[0, 0.5, 0.31], [-0.14, 0.32, 0.31], [-0.07, 0.32, 0.31]], [[0, 0.5, 0.325], [-0.14, 0.32, 0.325], [-0.07, 0.32, 0.325]]]));
};
/** A post at the side of the track with an arm across it. It's read from -x, by trains going along +x. */
export const SIGNALS: Record<'block' | 'chain' | 'priority', Recipe> = Object.fromEntries((['block', 'chain', 'priority'] as const).map(kind => [kind, (p: Paper) => {
  p.col('livery').box(0.13, 0.06, 0.13, 0, 0); p.col('bone').box(0.055, kind === 'block' ? 0.92 : 1.12, 0.055, 0, 0.05); p.col('livery').drum(6, 0.05, 0.01, 0.09, 0, kind === 'block' ? 0.97 : 1.17);
  // The arm turns about the post, facing the driver.
  const arm = (y: number, c: Colour, l = 0.44) => p.at(0, 0, 0, () => p.moving(MOVE.arm, 0, y, 0, () => { p.col(c).box(l, 0.12, 0.03, l / 2 - 0.05, y - 0.06, 0.05); p.col('bone').box(0.06, 0.122, 0.032, l * 0.55, y - 0.06, 0.05); }));
  arm(0.84, 'brick');
  if (kind === 'chain') arm(1.04, 'navy');
  if (kind === 'priority') { arm(0.84, 'brick'); p.col('brass').loft([[[0.03, 1.18, 0], [0.03, 0.96, 0], [0.34, 1.07, 0]], [[0.03, 1.18, 0.02], [0.03, 0.96, 0.02], [0.34, 1.07, 0.02]]]); }
}])) as Record<'block' | 'chain' | 'priority', Recipe>;
/** A flag on a toothpick, for a train that needs help. */
export const TROUBLE: Recipe = p => { p.col('liner').box(0.03, 0.95, 0.03, 0, 0); p.moving(MOVE.rockX, 0, 0.7, 0, () => p.col('brick').box(0.52, 0.36, 0.025, 0.27, 0.56)); };
/** What a train is from far away: an arrow of flat card along +x, one square to a wagon. */
export const ARROW: Recipe = p => { p.col('livery').loft([[[0.5, 0, 0], [-0.1, 0, 0.62], [-0.1, 0, -0.62]], [[0.5, 0.2, 0], [-0.1, 0.2, 0.62], [-0.1, 0.2, -0.62]]]); };
/** Which way trains go, while a signal is being placed: a folded chevron of card lying on the sleepers, looking along +x. */
export const CHEVRON: Recipe = p => {
  for (const s of [-1, 1]) p.col('navy', s > 0 ? 1.15 : 0.9).loft([[[0.2, 0, 0], [0.04, 0, 0], [-0.16, 0, s * 0.25], [0, 0, s * 0.25]], [[0.2, 0.07, 0], [0.04, 0.07, 0], [-0.16, 0.025, s * 0.25], [0, 0.025, s * 0.25]]]);
};
export const DASH: Recipe = p => { p.col('livery').box(1, 0.16, 0.5, 0, 0); };
export const PIN: Recipe = p => { p.col('steel').box(0.05, 1.2, 0.05, 0, 0); p.col('livery').stack(8, [[0.05, 0], [0.24, 0.12], [0.2, 0.36], [0.28, 0.44], [0.28, 0.54]], 0, 1.1); };
export const PUFF: Recipe = p => { p.col('bone').stack(6, [[0.3, -0.42], [0.5, 0.05], [0.28, 0.45]]); };
export const COIN: Recipe = p => { p.col('gold', 1.25).tubeX(10, 0.16, 0.16, -0.025, 0.025, 0); p.col('brass').tubeX(10, 0.1, 0.1, -0.035, 0.035, 0); };
export const SCRAP: Recipe = p => { p.col('livery').box(0.16, 0.012, 0.1); };
/** A tunnel's mouth. Trains go in along +x. */
export const MOUTH: Recipe = p => {
  const o = [[-0.62, 0], [-0.62, 0.85], [-0.38, 1.24], [0.38, 1.24], [0.62, 0.85], [0.62, 0]], i = [[-0.42, 0], [-0.42, 0.78], [-0.26, 1.04], [0.26, 1.04], [0.42, 0.78], [0.42, 0]];
  p.use('kraft').col('board');
  for (let k = 0; k < 5; k++) p.loft([[o[k], o[k + 1], i[k + 1], i[k]].map(([z, y]) => [-0.32, y, z] as [number, number, number]), [o[k], o[k + 1], i[k + 1], i[k]].map(([z, y]) => [0.5, y, z] as [number, number, number])]);
  p.use('paper').col('soot', 0.35).face(i.map(([z, y]) => [0.12, y, z] as [number, number, number]), [1, 0.5, 0]);
  p.col('livery');
};

/** Things that are only there to look nice. The plants have painted cut-outs stood in them as well. */
const bed = (p: Paper) => { p.use('kraft').col('board').drum(9, 0.4, 0.36, 0.07).use('paper'); p.col('woodD').drum(9, 0.32, 0.3, 0.03, 0, 0.07); };
export const DECOR_MODELS: Record<DecorId, Recipe> = {
  flowers: p => { bed(p); for (const [x, z, c] of [[-0.16, -0.08, 'brick'], [0.14, -0.14, 'gold'], [0.02, 0.16, 'bone']] as [number, number, Colour][]) p.col('grass').box(0.025, 0.16, 0.025, x, 0.08, z).col(c).drum(6, 0.07, 0.04, 0.05, x, 0.23, z); },
  ferns: p => { bed(p); for (const [x, z, s] of [[-0.14, 0.04, 1], [0.15, -0.08, 0.8], [0.05, 0.17, 0.65]]) p.col('grass').stack(5, [[0.03, 0], [0.15 * s, 0.14 * s], [0.02, 0.34 * s]], x, 0.09, z); },
  reeds: p => { bed(p); for (const [x, z, h] of [[-0.12, 0, 0.55], [0.06, -0.12, 0.42], [0.13, 0.1, 0.5]]) p.col('grass').box(0.025, h, 0.025, x, 0.08, z).col('rust').box(0.055, 0.14, 0.055, x, h + 0.04, z); },
  bench: p => { for (const x of [-0.3, 0.3]) p.col('ink').box(0.05, 0.2, 0.28, x, 0, 0).box(0.05, 0.3, 0.05, x, 0.2, -0.12); p.col('wood').box(0.76, 0.05, 0.1, 0, 0.2, -0.04).box(0.76, 0.05, 0.1, 0, 0.2, 0.09).box(0.76, 0.1, 0.04, 0, 0.34, -0.14); },
  lamp: p => { p.col('navy').drum(8, 0.1, 0.07, 0.08); p.box(0.05, 0.95, 0.05, 0, 0.08); p.lit(() => p.col('gold').drum(6, 0.08, 0.11, 0.18, 0, 1.03)); p.col('navy').drum(6, 0.15, 0.02, 0.09, 0, 1.21); },
};
