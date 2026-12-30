/**
 * What a station's upgrades look like once they're built, and the scaffolding while one is going up. Each stands on the
 * platform, which runs along x from 0 to its length, and reaches over it without getting in the way of the lines.
 */
import { cord, crate, flat, stick, type Model, type Part } from './crafted.ts';
import { MOVE, type Paper } from './paper.ts';

export type UpgradeId = 'crane' | 'store' | 'hall' | 'grand';
/** The top of the platform's deck. */
const D = 0.16;
const part = (name: string, pivot: Part['pivot'], draw: (p: Paper) => void, move?: number): Part => ({ name, pivot, draw, move });
/** Where along the platform each one stands: the crane at the near end, the store at the far one, the hall between. */
const where = (what: UpgradeId, length: number) => (what === 'crane' ? 0.12 : what === 'store' ? length - 0.3 : length / 2);

/** Gilded arches the length of the platform, glazed at either end, with a little tower at each corner of the way. */
const grand = (length: number): Model => {
  const bays = [0.6, length * 0.27, length * 0.73, length - 0.7];
  const rib = (p: Paper, x: number) => {
    const at = (i: number): [number, number, number] => [x, 1.3 + Math.sin((i / 8) * Math.PI) * 0.95, -Math.cos((i / 8) * Math.PI) * 0.62];
    for (const z of [-0.62, 0.62]) p.col('navy').box(0.07, 1.14, 0.07, x, D, z).col('gold').box(0.11, 0.05, 0.11, x, 1.28, z);
    p.col('gold'); for (let i = 0; i < 8; i++) stick(p, at(i), at(i + 1), 0.05);
    p.stack(6, [[0.025, 0], [0.06, 0.06], [0.008, 0.17]], x, 2.24, 0);
  };
  return [
    part('ribs', [length / 2, D, 0], p => { for (const x of bays) rib(p, x); }),
    part('glass', [length / 2, 2, 0], p => {
      p.col('#a9cfd6'); for (const [a, b] of [[bays[0], bays[1]], [bays[2], bays[3]]]) for (const e of [-1, 1]) stick(p, [(a + b) / 2, 2.2, e * 0.12], [(a + b) / 2, 2.02, e * 0.42], b - a, 0.012);
      p.col('gold').box(bays[1] - bays[0], 0.035, 0.035, (bays[0] + bays[1]) / 2, 2.23, 0).box(bays[3] - bays[2], 0.035, 0.035, (bays[2] + bays[3]) / 2, 2.23, 0);
    }),
    part('banners', [length / 2, 1.2, 0], p => { p.col('brick'); for (const x of [bays[1], bays[2]]) for (const z of [-0.67, 0.67]) flat(p, [[x - 0.11, 1.22], [x + 0.11, 1.22], [x + 0.11, 0.82], [x, 0.9], [x - 0.11, 0.82]], z, 0.012); }),
  ];
};

/** A gantry over the end of the platform, with a crate on its hook. */
const crane = (x: number): Model => [
  part('gantry', [x, D, 0], p => {
    for (const z of [-0.53, 0.53]) p.col('brass').box(0.09, 1.42, 0.09, x, D, z).col('navy').box(0.17, 0.07, 0.17, x, D, z);
    p.col('brass').box(0.11, 0.13, 1.3, x, D + 1.4, 0);
    p.fine(() => { for (const s of [-1, 1]) stick(p, [x, D + 1.1, s * 0.53], [x, D + 1.4, s * 0.26], 0.04); });
    p.col('navy').box(0.19, 0.1, 0.18, x, D + 1.31, 0.16);
  }),
  part('load', [x, D + 1.3, 0.16], p => {
    p.col('ink').box(0.016, 0.46, 0.016, x, D + 0.85, 0.16);
    cord(p, [[x - 0.12, D + 0.72, 0.16], [x, D + 0.86, 0.16], [x + 0.12, D + 0.72, 0.16]], 0.014);
    crate(p, x, D + 0.47, 0.16, 0.25, 'board', 'woodD', 0.1);
  }, MOVE.bob),
];

/** A loft on stilts, stacked with what's waiting to go. */
const store = (x: number): Model => [
  part('stilts', [x, D, 0], p => { p.col('woodD'); for (const u of [-0.3, 0.3]) for (const z of [-0.5, 0.5]) p.box(0.06, 0.94, 0.06, x + u, D, z); }),
  part('loft', [x, D + 0.95, 0], p => {
    p.col('wood').box(0.74, 0.06, 1.14, x, D + 0.92);
    p.use('flute').col('board').box(0.66, 0.38, 0.9, x, D + 0.98).use('paper');
    p.col('brick'); for (const e of [-1, 1]) p.endways([[0, D + 1.64], [0, D + 1.58], [e * 0.6, D + 1.33], [e * 0.6, D + 1.39]], x - 0.4, x + 0.4);
    p.col('ink').box(0.012, 0.24, 0.26, x + 0.336, D + 0.99);
    p.fine(() => { crate(p, x, D + 0.98, 0.52, 0.14, 'kraft', 'bone', 0.2); crate(p, x + 0.19, D + 0.98, 0.5, 0.11, 'liner', 'woodD', -0.2); });
  }),
];

/** A station house raised over the middle of the roof, with a clock and a flag. */
const hall = (x: number): Model => [
  part('house', [x, 1.2, 0], p => {
    p.col('cream').box(0.82, 0.5, 0.5, x, 1.14);
    p.col('bone').box(0.88, 0.05, 0.56, x, 1.14).box(0.88, 0.045, 0.56, x, 1.62);
    p.lit(() => { p.col('#ffd070'); for (const u of [-0.27, 0.27]) for (const z of [-0.256, 0.256]) p.box(0.13, 0.2, 0.008, x + u, 1.29, z); });
    p.col('navy'); for (const e of [-1, 1]) p.endways([[0, 1.96], [0, 1.9], [e * 0.34, 1.65], [e * 0.34, 1.71]], x - 0.48, x + 0.48);
  }),
  part('clock', [x, 1.45, 0], p => {
    for (const s of [-1, 1]) {
      p.col('woodD').tubeZ(12, 0.14, 0.14, s * 0.255 - 0.012, s * 0.255 + 0.012, 1.43, x);
      p.lit(() => p.col('#f3e7c4').tubeZ(12, 0.115, 0.115, s * 0.27 - 0.005, s * 0.27 + 0.005, 1.43, x));
      p.col('ink'); stick(p, [x, 1.43, s * 0.278], [x, 1.52, s * 0.278], 0.018, 0.006); stick(p, [x, 1.43, s * 0.278], [x + 0.06, 1.43, s * 0.278], 0.018, 0.006);
    }
    p.col('wood').box(0.022, 0.42, 0.022, x, 1.93);
  }),
  part('flag', [x, 2.24, 0], p => { p.col('brick'); flat(p, [[x + 0.01, 2.17], [x + 0.28, 2.19], [x + 0.21, 2.25], [x + 0.28, 2.31], [x + 0.01, 2.31]], 0, 0.012); }, MOVE.rockX),
];

export const upgrade = (what: UpgradeId, length: number): Model => (what === 'grand' ? grand(length) : ({ crane, store, hall })[what](where(what, length)));

/** Poles, planks and a stack of timber where the next one's being put up. */
export const scaffold = (what: UpgradeId, length: number): Model => {
  const x = where(what, length), w = what === 'hall' ? 0.55 : 0.3;
  return [
    part('poles', [x, D, 0], p => {
      p.col('liner'); for (const u of [-w, w]) for (const z of [-0.52, 0.52]) p.box(0.04, 1.45, 0.04, x + u, D, z);
      for (const y of [1.14, 1.55]) for (const z of [-0.52, 0.52]) p.box(w * 2 + 0.06, 0.025, 0.025, x, y, z);
      p.col('wood'); for (const z of [-0.52, 0.52]) stick(p, [x - w, D, z], [x + w, 1.14, z], 0.024);
      p.col('board').box(w * 2 + 0.1, 0.035, 0.24, x, 1.17, -0.4);
      p.col('gold').box(0.22, 0.14, 0.012, x, 1.3, 0.54); p.col('ink'); stick(p, [x - 0.07, 1.32, 0.548], [x + 0.07, 1.42, 0.548], 0.022, 0.006);
    }),
  ];
};
