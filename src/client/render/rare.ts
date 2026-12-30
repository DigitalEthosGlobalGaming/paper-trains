/**
 * The rare goods and the places they come from, the two buildings only a city has, and what's added to an industry
 * that's been upgraded. Buildings are made like the ones in village.ts: front towards +z, on their own squares.
 */
import { cord, crate, stick, type Model, type Part } from './crafted.ts';
import type { Recipe } from './models.ts';
import { MOVE, type Colour, type Paper } from './paper.ts';
import { awning, doorway, fence, flue, G, heap, lot, part, shell, win } from './town.ts';

type V = [number, number, number];
const pick = <T>(list: T[], v: number) => list[v % list.length];
const SILKS: Colour[] = ['#c9507a', '#5fb8c4', '#e8c65a', '#8b6bb5'];
const GEMS: Colour[] = ['#7fe0ee', '#b79cf0', '#a9f0d8'];
/** A six-sided crystal with a point, leaning a little. */
const shard = (p: Paper, x: number, y: number, z: number, r: number, h: number, c: Colour, lean = 0, yaw = 0) => p.at(x, y, z, () => p.col(c).stack(6, [[r * 0.8, 0], [r, h * 0.7], [r * 0.05, h]]), yaw, lean);
const ingot = (p: Paper, x: number, y: number, z: number, s = 1, yaw = 0) => p.at(x, y, z, () => p.col('gold', 1.15).loft([
  [[-0.14 * s, 0, -0.07 * s], [0.14 * s, 0, -0.07 * s], [0.14 * s, 0, 0.07 * s], [-0.14 * s, 0, 0.07 * s]],
  [[-0.11 * s, 0.08 * s, -0.045 * s], [0.11 * s, 0.08 * s, -0.045 * s], [0.11 * s, 0.08 * s, 0.045 * s], [-0.11 * s, 0.08 * s, 0.045 * s]],
]), yaw);
/** A roll of cloth along x with a wooden core showing. */
const bolt = (p: Paper, x: number, y: number, z: number, long: number, r: number, c: Colour) => { p.col(c).tubeX(9, r, r, x - long / 2, x + long / 2, y, z); p.col('wood').tubeX(6, r * 0.35, r * 0.35, x - long / 2 - 0.03, x + long / 2 + 0.03, y, z); };

// ---- In the wagons, and for the pictures of them

/** What a hopper or boxcar is seen to carry. Gold and silk stand on the roof of the closed wagon, to be told apart. */
export const RARE_CARGO: Record<'gold' | 'silk' | 'crystal', Recipe> = {
  gold(p) { const at: [number, number, number][] = [[-0.24, 0.68, 0], [0.04, 0.68, 0.07], [0.04, 0.68, -0.09], [0.3, 0.68, 0], [-0.1, 0.76, 0], [0.17, 0.76, -0.01]]; at.forEach(([x, y, z], i) => p.piece(i / 6, () => ingot(p, x, y, z, 1.05))); },
  silk(p) { const at: [number, number][] = [[0.68, -0.1], [0.68, 0.1], [0.79, 0]]; at.forEach(([y, z], i) => p.piece(i / 3, () => { bolt(p, -0.17, y, z, 0.3, 0.075, SILKS[i]); bolt(p, 0.21, y, z, 0.3, 0.075, SILKS[(i + 2) % 4]); })); },
  crystal(p) {
    p.col('#5a5566').box(0.7, 0.05, 0.32, 0, 0.36);
    for (let i = 0; i < 12; i++) p.piece(i / 12, () => { const x = -0.29 + (i % 4) * 0.19, z = -0.11 + (Math.floor(i / 4) % 3) * 0.11; shard(p, x, 0.38 + (i % 3) * 0.02, z, 0.05 + (i % 2) * 0.015, 0.2 + ((i * 7) % 4) * 0.035, GEMS[i % 3], ((i % 5) - 2) * 0.18, i); });
  },
};
export const RARE_PICTURES: Record<'gold' | 'silk' | 'crystal', Recipe> = {
  gold: p => { ingot(p, -0.2, 0, 0, 2.3); ingot(p, 0.2, 0, 0.12, 2.3, 0.2); ingot(p, 0, 0.19, 0.04, 2.3, -0.1); },
  silk: p => { bolt(p, 0, 0.16, -0.14, 0.62, 0.16, SILKS[0]); bolt(p, 0, 0.16, 0.2, 0.62, 0.16, SILKS[1]); bolt(p, 0, 0.43, 0.02, 0.62, 0.16, SILKS[2]); },
  crystal: p => { shard(p, 0, 0, 0, 0.19, 0.85, GEMS[0]); shard(p, -0.24, 0, 0.1, 0.14, 0.55, GEMS[1], 0, 0.3); shard(p, 0.25, 0, 0.08, 0.13, 0.48, GEMS[2]); shard(p, 0.1, 0, 0.26, 0.09, 0.3, GEMS[1]); },
};

// ---- Where they come from

/** A rocky bank with a timbered way in and veins of gold, a cart of it on rails, and a washing trough. */
const goldmine = (v: number): Model => {
  const s = v === 1 ? -1 : 1, rock: Colour[] = ['#a58f6b', '#8f7b5c', '#b9a47e'];
  return [
    lot(3, 2),
    part('rock', [-s * 0.55, G, -0.4], p => {
      for (const [x, z, r, h, i] of [[-0.55, -0.42, 0.62, 0.95, 0], [-0.05, -0.55, 0.44, 0.7, 1], [-1.02, -0.3, 0.36, 0.55, 2], [0.32, -0.62, 0.28, 0.4, 0]] as number[][]) p.col(rock[(i + v) % 3]).stack(7, [[r, 0], [r * 0.82, h * 0.55], [r * 0.42, h]], s * x, G, z);
      p.col('gold', 1.2); for (const [x, y, z] of [[-0.82, 0.34, 0.02], [-0.3, 0.55, -0.04], [-1.12, 0.22, -0.02], [0.02, 0.3, -0.16], [-0.5, 0.8, -0.16]]) shard(p, s * x, G + y, z, 0.045, 0.11, 'gold', 0.5 * s, x * 9);
    }),
    part('mouth', [-s * 0.55, G, 0.16], p => {
      const x = -s * 0.55;
      p.col('soot').box(0.38, 0.4, 0.2, x, G, 0.1);
      p.col('wood'); for (const e of [-0.22, 0.22]) p.box(0.07, 0.46, 0.08, x + e, G, 0.21);
      p.box(0.58, 0.09, 0.11, x, G + 0.44, 0.21);
      p.col('brass').box(0.22, 0.13, 0.015, x, G + 0.55, 0.23);
    }),
    part('rails', [-s * 0.55, G, 0.6], p => { const x = -s * 0.55; p.col('woodD'); for (let i = 0; i < 5; i++) p.box(0.3, 0.02, 0.06, x, G, 0.28 + i * 0.13); p.col('slate'); for (const e of [-0.09, 0.09]) p.box(0.025, 0.028, 0.66, x + e, G + 0.015, 0.54); }),
    part('cart', [-s * 0.55, G + 0.1, 0.64], p => {
      const x = -s * 0.55;
      p.col('greyD').box(0.25, 0.14, 0.28, x, G + 0.08, 0.64);
      p.col('ink'); for (const z of [0.55, 0.73]) p.tubeX(8, 0.055, 0.055, x - 0.15, x + 0.15, G + 0.08, z);
      for (let i = 0; i < 5; i++) ingot(p, x - 0.07 + (i % 3) * 0.07, G + 0.22 + (i > 2 ? 0.05 : 0), 0.57 + (i % 2) * 0.12, 0.55, i);
    }, { move: MOVE.bob }),
    part('sluice', [s * 0.6, G, 0.15], p => {
      const x = s * 0.55;
      p.col('wood'); for (const [dx, h] of [[-0.42, 0.34], [0.42, 0.18]]) p.box(0.05, h, 0.24, x + s * dx, G, 0.2);
      p.col('board'); for (const z of [0.07, 0.33]) stick(p, [x - s * 0.48, G + 0.4, z], [x + s * 0.48, G + 0.22, z], 0.09, 0.03);
      p.col('water'); stick(p, [x - s * 0.48, G + 0.38, 0.2], [x + s * 0.48, G + 0.2, 0.2], 0.02, 0.24);
      p.col('water').drum(10, 0.18, 0.18, 0.05, x + s * 0.7, G, 0.2);
    }),
    part('hut', [s * 0.8, G, -0.5], p => { shell(p, 0.62, 0.42, 0.46, 0.24, 'board', pick<Colour>(['brick', 'navy', 'leafD'], v), ['planking', true], undefined, s * 0.82, -0.52); doorway(p, s * 0.72, -0.28, 'woodD', 0.14, 0.27); win(p, s * 0.97, G + 0.13, -0.288, 0.13, 0.13); flue(p, s * 0.95, G + 0.55, -0.6, 0.3); }),
    part('nuggets', [s * 0.3, G, 0.68], p => { heap(p, s * 0.2, 0.68, 9, 0.16, '#e0b34e', 0.055); crate(p, s * 0.95, G, 0.66, 0.22, 'board', 'woodD', 0.2); for (let i = 0; i < 3; i++) ingot(p, s * 0.95 - 0.04 + i * 0.04, G + 0.22 + (i % 2) * 0.04, 0.66, 0.6, i * 0.3); }),
  ];
};

/** Mulberry trees in rows, lengths of dyed silk hung out to dry, and a little house with a sweeping roof. */
const silkfarm = (v: number): Model => {
  const s = v === 1 ? -1 : 1;
  return [
    lot(3, 2),
    part('house', [-s * 0.8, G, -0.42], p => {
      const x = -s * 0.8;
      shell(p, 0.9, 0.5, 0.6, 0.3, 'cream', pick<Colour>(['#8c3b46', 'navy', 'leafD'], v), ['plaster', true], undefined, x, -0.44);
      doorway(p, x, -0.138, 'brick', 0.18, 0.33); for (const e of [-0.29, 0.29]) win(p, x + e, G + 0.14, -0.138, 0.15, 0.17);
      p.col(pick<Colour>(['#8c3b46', 'navy', 'leafD'], v)); for (const e of [-1, 1]) stick(p, [x + e * 0.4, G + 0.53, -0.1], [x + e * 0.6, G + 0.64, -0.06], 0.07, 0.04);
      p.col('gold').box(0.3, 0.09, 0.015, x, G + 0.37, -0.13);
    }),
    part('trees', [s * 0.6, G, -0.5], p => {
      for (let i = 0; i < 6; i++) {
        const x = s * (0.02 + (i % 3) * 0.55), z = -0.68 + Math.floor(i / 3) * 0.4;
        p.col('wood').box(0.055, 0.22, 0.055, x, G, z);
        p.col(i % 2 ? 'leaf' : 'leafD').stack(7, [[0.1, 0], [0.22, 0.12], [0.18, 0.28], [0.05, 0.36]], x, G + 0.18, z);
        p.fine(() => { p.col('bone'); for (let k = 0; k < 4; k++) p.box(0.04, 0.03, 0.025, x + Math.cos(k * 1.7 + i) * 0.19, G + 0.29 + (k % 2) * 0.1, z + Math.sin(k * 1.7 + i) * 0.19); });
      }
    }),
    ...[0, 1].map(r => {
      const z = 0.22 + r * 0.36, x = s * (0.48 - r * 0.16);
      return part(`silk-${r + 1}`, [x, G + 0.66, z], p => {
        p.col('wood'); for (const e of [-0.72, 0.72]) p.box(0.045, 0.7, 0.045, x + e, G, z);
        p.box(1.5, 0.035, 0.035, x, G + 0.66, z);
        for (let i = 0; i < 4; i++) { const c = SILKS[(i + r + v) % 4], cx = x - 0.51 + i * 0.34, drop = 0.34 + ((i + r) % 3) * 0.08; p.col(c).box(0.24, drop, 0.012, cx, G + 0.66 - drop, z); p.col(c, 1.18).box(0.24, 0.05, 0.03, cx, G + 0.65, z); }
      }, { move: MOVE.rockX });
    }),
    part('baskets', [-s * 0.75, G, 0.45], p => {
      for (const [x, z, i] of [[-1.05, 0.42, 0], [-0.74, 0.54, 1], [-0.95, 0.68, 2]]) { p.col('liner').stack(9, [[0.09, 0], [0.13, 0.11]], s * x, G, z); p.col('wood').drum(9, 0.137, 0.137, 0.022, s * x, G + 0.1, z); for (let k = 0; k < 4; k++) p.col(i === 2 ? SILKS[k] : 'bone').stack(5, [[0.02, 0], [0.038, 0.03], [0.012, 0.07]], s * x - 0.045 + (k % 2) * 0.09, G + 0.1, z - 0.04 + Math.floor(k / 2) * 0.08); }
      bolt(p, -s * 0.5, G + 0.07, 0.7, 0.24, 0.07, SILKS[v % 4]);
    }),
    part('edge', [0, G, 0.82], p => p.fine(() => { fence(p, -1.38, 0.84, -0.3, 0.84); fence(p, 1.4, -0.84, 1.4, 0.3); })),
  ];
};

/** A dark hump of rock with a cave in it, crystals as tall as a person growing all about, and a lantern. */
const crystalcave = (v: number): Model => {
  const s = v === 1 ? -1 : 1, rock: Colour[] = ['#6d6878', '#5a5566', '#817b8c'];
  const cluster = (p: Paper, x: number, z: number, big: number, i: number, y = G) => {
    shard(p, x, y, z, 0.075 * big, 0.46 * big, GEMS[i % 3]); shard(p, x - 0.1 * big, y, z + 0.04, 0.05 * big, 0.3 * big, GEMS[(i + 1) % 3], 0, 0.4); shard(p, x + 0.1 * big, y, z + 0.05, 0.045 * big, 0.24 * big, GEMS[(i + 2) % 3]);
  };
  return [
    lot(3, 2),
    part('hump', [0, G, -0.4], p => {
      for (const [x, z, r, h, i] of [[0, -0.38, 0.7, 1.02, 0], [-0.62, -0.44, 0.52, 0.66, 1], [0.66, -0.46, 0.5, 0.74, 2], [1.08, -0.3, 0.3, 0.42, 1], [-1.08, -0.32, 0.3, 0.36, 0]] as number[][]) p.col(rock[(i + v) % 3]).stack(7, [[r, 0], [r * 0.8, h * 0.56], [r * 0.34, h]], s * x, G, z);
    }),
    part('cave', [0, G, 0.26], p => { p.col('soot').sideways([[-0.34, G], [0.34, G], [0.29, G + 0.34], [0.1, G + 0.5], [-0.14, G + 0.48], [-0.31, G + 0.3]], 0.1, 0.3); p.col(rock[2]); stick(p, [-0.38, G, 0.3], [-0.27, G + 0.4, 0.3], 0.11, 0.09); stick(p, [-0.27, G + 0.4, 0.3], [0.06, G + 0.55, 0.3], 0.11, 0.09); stick(p, [0.06, G + 0.55, 0.3], [0.38, G, 0.3], 0.11, 0.09); }),
    part('glow', [0, G, 0.28], p => cluster(p, 0.04, 0.33, 0.55, v)),
    part('crystals', [0, G, 0], p => { cluster(p, s * -0.86, 0.24, 1.35, 0); cluster(p, s * 0.82, 0.08, 1.05, 1); cluster(p, s * -0.36, -0.2, 0.9, 2, G + 0.7); cluster(p, s * 0.52, -0.3, 0.75, 0, G + 0.58); cluster(p, s * 1.14, 0.55, 0.6, 2); }),
    part('lantern', [s * 0.48, G + 0.34, 0.45], p => { const x = s * 0.48; p.col('wood').box(0.04, 0.46, 0.04, x, G, 0.45).box(0.16, 0.03, 0.03, x - s * 0.06, G + 0.44, 0.45); p.lit(() => p.col('#ffd070').box(0.075, 0.09, 0.075, x - s * 0.12, G + 0.3, 0.45)); p.col('ink').box(0.09, 0.022, 0.09, x - s * 0.12, G + 0.39, 0.45); }),
    part('haul', [-s * 0.4, G, 0.68], p => { crate(p, -s * 0.55, G, 0.68, 0.24, 'board', 'woodD', 0.15); for (let i = 0; i < 4; i++) shard(p, -s * 0.55 - 0.06 + i * 0.04, G + 0.2, 0.68 + (i % 2) * 0.06 - 0.03, 0.03, 0.14, GEMS[i % 3], (i - 1.5) * 0.2); crate(p, -s * 0.24, G, 0.74, 0.18, 'kraft', 'woodD', -0.2); p.col('wood'); stick(p, [-s * 1.0, G + 0.02, 0.62], [-s * 1.2, G + 0.34, 0.6], 0.035); p.col('greyD').box(0.2, 0.05, 0.05, -s * 1.2, G + 0.32, 0.6); }),
  ];
};

// ---- Only in a city

/** A tall block of homes, four floors of windows, with washing strung beside it. */
const tenement = (v: number): Model => {
  const walls: Colour = pick<Colour>(['#b5653f', 'liner', '#8d9aa6'], v), roof: Colour = pick<Colour>(['navy', 'brick', 'soot'], v);
  return [
    lot(2, 2),
    part('block', [0, G, -0.18], p => {
      shell(p, 1.34, 1.72, 0.92, 0.3, walls, roof, ['brick', true], undefined, 0, -0.22);
      const f = 0.245, b = -0.686;
      p.col('bone'); for (const y of [0.45, 0.87, 1.29, 1.68]) p.box(1.38, 0.035, 0.95, 0, G + y, -0.22);
      doorway(p, 0, f, 'leafD', 0.2, 0.36);
      for (let floor = 0; floor < 4; floor++) {
        for (const x of [-0.48, -0.19, 0.19, 0.48]) { if (floor || Math.abs(x) > 0.3) win(p, x, G + 0.15 + floor * 0.42, f, 0.14, 0.19); win(p, x, G + 0.15 + floor * 0.42, b, 0.14, 0.19, Math.PI); }
        for (const e of [-1, 1]) for (const z of [-0.44, 0]) win(p, e * 0.675, G + 0.15 + floor * 0.42, z, 0.14, 0.19, (e * Math.PI) / 2);
      }
      for (const x of [-0.42, 0.14, 0.44]) flue(p, x, G + 1.88, -0.34, 0.3);
    }),
    part('balconies', [0, G + 0.9, 0.3], p => { for (const [x, y] of [[-0.335, 0.53], [0.335, 0.95]]) { p.col('soot').box(0.46, 0.025, 0.13, x, G + y, 0.31).box(0.46, 0.018, 0.018, x, G + y + 0.13, 0.37); for (let i = 0; i <= 5; i++) p.box(0.012, 0.13, 0.012, x - 0.22 + i * 0.088, G + y, 0.37); p.col('brick').box(0.09, 0.07, 0.08, x + 0.14, G + y + 0.02, 0.31); p.col('leaf').stack(5, [[0.05, 0], [0.02, 0.07]], x + 0.14, G + y + 0.09, 0.31); } }),
    part('washing', [0, G + 0.6, 0.66], p => { p.col('wood'); for (const x of [-0.82, -0.26]) p.box(0.03, 0.6, 0.03, x, G, 0.68); p.col('liner'); cord(p, [[-0.82, G + 0.57, 0.68], [-0.54, G + 0.52, 0.68], [-0.26, G + 0.57, 0.68]], 0.01); for (const [x, c, w] of [[-0.69, 'bone', 0.14], [-0.52, 'brick', 0.1], [-0.39, 'teal', 0.12]] as [number, Colour, number][]) p.col(c).box(w, 0.17, 0.008, x, G + 0.36, 0.68); }, { move: MOVE.rockX }),
  ];
};

/** A grand store: tall windows, awnings all along, a green dome on top and a jewel on the sign. */
const emporium = (v: number): Model => {
  const walls: Colour = pick<Colour>(['cream', 'bone', '#d9c4c0'], v), trim: Colour = pick<Colour>(['#3f6d68', 'navy', '#8c3b46'], v);
  return [
    lot(2, 2),
    part('store', [0, G, -0.18], p => {
      p.col(walls).surf('plaster', true).box(1.5, 0.98, 0.94, 0, G, -0.22);
      p.col('gold'); for (const y of [0.5, 0.98]) p.box(1.56, 0.05, 1.0, 0, G + y, -0.22);
      p.col(trim).box(1.42, 0.12, 0.86, 0, G + 1.03, -0.22);
      p.col(walls); for (const x of [-0.72, -0.26, 0.26, 0.72]) p.box(0.08, 0.98, 0.05, x, G, 0.26);
      for (const x of [-0.49, 0.49]) { win(p, x, G + 0.09, 0.256, 0.34, 0.3, 0, 'gold'); win(p, x, G + 0.64, 0.256, 0.24, 0.26, 0, 'gold'); }
      doorway(p, 0, 0.256, trim, 0.28, 0.4); win(p, 0, G + 0.64, 0.256, 0.3, 0.26, 0, 'gold');
      for (const e of [-1, 1]) for (const z of [-0.45, 0.0]) { win(p, e * 0.755, G + 0.12, z, 0.2, 0.26, (e * Math.PI) / 2); win(p, e * 0.755, G + 0.64, z, 0.2, 0.24, (e * Math.PI) / 2); }
    }),
    part('dome', [0, G + 1.15, -0.22], p => { p.col(walls).drum(12, 0.34, 0.34, 0.16, 0, G + 1.15, -0.22); p.col(trim).stack(12, [[0.37, 0], [0.32, 0.17], [0.2, 0.3], [0.04, 0.37]], 0, G + 1.31, -0.22); p.col('gold').stack(6, [[0.03, 0], [0.07, 0.07], [0.012, 0.2]], 0, G + 1.66, -0.22); p.lit(() => { p.col('#ffd070'); for (let i = 0; i < 6; i++) p.box(0.05, 0.08, 0.05, Math.cos(i * 1.047) * 0.34, G + 1.19, -0.22 + Math.sin(i * 1.047) * 0.34); }); for (const x of [-0.64, 0.64]) p.col('gold').stack(6, [[0.06, 0], [0.09, 0.09], [0.015, 0.2]], x, G + 1.15, 0.14); }),
    part('awnings', [0, G + 0.46, 0.28], p => { for (const x of [-0.49, 0.49]) awning(p, x, G + 0.49, 0.28, 0.42, 0.2, trim); }),
    part('sign', [0, G + 1.08, 0.24], p => { p.col('bone').box(0.54, 0.22, 0.04, 0, G + 1.0, 0.24); shard(p, 0, G + 1.11, 0.275, 0.055, 0.09, '#7fe0ee'); p.at(0, G + 1.11, 0.275, () => p.col('#7fe0ee').stack(6, [[0.055, 0], [0.004, 0.07]]), 0, 0, Math.PI); p.col('gold'); for (const x of [-0.18, 0.18]) ingot(p, x, G + 1.08, 0.27, 0.6); }),
    part('front', [0, G, 0.6], p => { p.use('kraft').col('liner').surf('cobbles', true).box(1.66, 0.012, 0.42, 0, G, 0.56).use('paper'); for (const x of [-0.24, 0.24]) { p.col('gold').box(0.028, 0.46, 0.028, x, G, 0.66); p.lit(() => p.col('#ffd070').box(0.07, 0.08, 0.07, x, G + 0.46, 0.66)); } for (const x of [-0.72, 0.72]) { p.col(trim).drum(8, 0.07, 0.09, 0.12, x, G, 0.62); p.col('leafD').stack(7, [[0.07, 0], [0.1, 0.1], [0.02, 0.28]], x, G + 0.12, 0.62); } }),
  ];
};

export const RARE_BUILDINGS: Record<string, (v: number) => Model> = { goldmine, silkfarm, crystalcave, tenement, emporium };

// ---- Upgraded industries

/**
 * An industry with its upgrades built on. `level` 1 is machinery: a boiler and a turning flywheel by the front corner.
 * Level 2 is masterworks too: a tall brick chimney at the back, a gilded arch over the way in and a flag on it.
 */
export const upgraded = (model: Model, wide: number, level: number): Model => {
  const x = wide / 2 - 0.3, z = 0.66;
  const machinery: Part[] = [
    part('engine', [x, G, z], p => {
      p.col('slate').box(0.5, 0.06, 0.34, x, G, z);
      p.col('brick').tubeX(10, 0.12, 0.12, x - 0.18, x + 0.1, G + 0.2, z);
      p.col('gold'); for (const u of [-0.14, 0.04]) p.tubeX(10, 0.126, 0.126, x + u - 0.012, x + u + 0.012, G + 0.2, z);
      p.col('ink').drum(8, 0.035, 0.035, 0.34, x - 0.1, G + 0.28, z).drum(8, 0.055, 0.055, 0.04, x - 0.1, G + 0.6, z);
      p.col('brass').stack(8, [[0.055, 0], [0.04, 0.06], [0.008, 0.09]], x + 0.03, G + 0.3, z);
    }),
    part('flywheel', [x + 0.17, G + 0.21, z], p => {
      const cx = x + 0.17, cy = G + 0.21;
      p.col('ink'); for (let i = 0; i < 10; i++) { const a = i * 0.6283, b = a + 0.6283; stick(p, [cx, cy + Math.sin(a) * 0.16, z + Math.cos(a) * 0.16], [cx, cy + Math.sin(b) * 0.16, z + Math.cos(b) * 0.16], 0.038, 0.05); }
      p.col('gold'); for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * 0.15, n = Math.sin(a) * 0.15; stick(p, [cx, cy - n, z - c], [cx, cy + n, z + c], 0.022); }
    }, { move: MOVE.spinX }),
  ];
  const masterworks: Part[] = [
    part('stack', [-wide / 2 + 0.2, G, -0.72], p => {
      const cx = -wide / 2 + 0.2, cz = -0.74;
      p.col('brick').surf('brick', true).stack(8, [[0.13, 0], [0.085, 1.85]], cx, G, cz);
      p.col('gold').drum(8, 0.11, 0.11, 0.05, cx, G + 1.55, cz).drum(8, 0.11, 0.11, 0.06, cx, G + 1.84, cz);
      p.col('ink').drum(8, 0.06, 0.06, 0.02, cx, G + 1.9, cz);
    }),
    part('arch', [0, G, 0.88], p => {
      p.col('gold'); for (const u of [-0.34, 0.34]) { p.box(0.06, 0.78, 0.06, u, G, 0.88); p.stack(6, [[0.025, 0], [0.055, 0.05], [0.008, 0.12]], u, G + 0.78, 0.88); }
      p.col('navy').box(0.74, 0.17, 0.04, 0, G + 0.6, 0.88);
      p.col('gold').box(0.66, 0.02, 0.05, 0, G + 0.625, 0.88).box(0.66, 0.02, 0.05, 0, G + 0.725, 0.88);
      for (let i = 0; i < 5; i++) p.col(i === 2 ? 'bone' : 'gold').stack(4, [[0.001, -0.035], [0.035, 0], [0.001, 0.035]], -0.2 + i * 0.1, G + 0.685, 0.905);
    }),
    part('pennant', [0, G + 1.0, 0.88], p => { p.col('wood').box(0.02, 0.34, 0.02, 0, G + 0.77, 0.88); p.col('brick').loft([[[0.01, G + 0.95, 0.875], [0.3, G + 1.03, 0.875], [0.01, G + 1.11, 0.875]], [[0.01, G + 0.95, 0.885], [0.3, G + 1.03, 0.885], [0.01, G + 1.11, 0.885]]]); }, { move: MOVE.rockX }),
  ];
  return [...model, ...machinery, ...(level > 1 ? masterworks : [])];
};
