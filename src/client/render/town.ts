/**
 * The towns' buildings and platforms, made of named parts like the ones in crafted.ts.
 *
 * A building stands in the middle of its squares with its front towards +z. A platform runs along x from 0 to its length.
 * There are far more of these than anything players build, so small pieces go in `p.fine`, which is left out from afar.
 * Each comes in small variations, `v`: colours, and which side the odds and ends are on.
 */
import type { BuildingId } from '../../sim/data.ts';
import { base, cord, crate, flat, stick, type Model, type Part } from './crafted.ts';
import { MOVE, type Colour, type Paper, type Skinned } from './paper.ts';

type V = [number, number, number];
type Draw = (p: Paper) => void;
/** The top of the card a building stands on. */
export const G = 0.05;
export const part = (name: string, pivot: V, draw: Draw, more: Partial<Part> = {}): Part => ({ name, pivot, draw, ...more });
export const lot = (w: number, d: number) => base(w - 0.12, d - 0.12, G);
const noise = (i: number, k: number) => { const x = Math.sin(i * 91.7 + k * 47.3) * 9871.3; return x - Math.floor(x); };

// ---- Pieces that many buildings share

/** A single flat scrap facing +z, its middle at x, y. It's a sixth of the work of a box. */
const panel = (p: Paper, x: number, y: number, z: number, w: number, h: number) => { p.face([[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]], [x, y, z - 1]); };
/** A pale six-sided end of a log, facing along x or z. */
const end = (p: Paper, along: 'x' | 'z', at: number, way: number, y: number, c: number, r: number) => {
  const pts = Array.from({ length: 6 }, (_, i): V => { const a = ((i + 0.5) / 6) * Math.PI * 2, u = Math.sin(a) * r, v = Math.cos(a) * r; return along === 'x' ? [at, y + v, c + u] : [c + u, y + v, at]; });
  p.face(pts, along === 'x' ? [at - way, y, c] : [c, y, at - way]);
};

/** A window on a wall that faces the way `yaw` turns +z. It lights up after dark. */
export const win = (p: Paper, x: number, y: number, z: number, w = 0.15, h = 0.17, yaw = 0, frame: Colour = 'bone', shutters?: Colour) => p.at(x, y, z, () => {
  p.pane(w, h, 0, 0, 0, 'slate', 0.014);
  p.fine(() => {
    p.col(frame).box(w + 0.045, h + 0.045, 0.008, 0, -0.022, -0.004);
    panel(p, 0, h * 0.5, 0.012, 0.012, h);
    panel(p, 0, h * 0.5, 0.012, w, 0.012);
    if (shutters) { p.col(shutters); for (const s of [-1, 1]) panel(p, s * (w * 0.76 + 0.024), h * 0.5, 0.012, w * 0.46, h + 0.02); }
  });
}, yaw);
/** A door on a wall that faces +z, with a step. */
export const doorway = (p: Paper, x: number, z: number, c: Colour, w = 0.16, h = 0.31, y = G) => {
  p.col(c).box(w, h, 0.025, x, y, z);
  p.fine(() => { p.col('bone').box(w + 0.05, 0.03, 0.035, x, y + h, z); p.col('gold').box(0.022, 0.022, 0.012, x + w * 0.28, y + h * 0.48, z + 0.018); p.col('liner').box(w + 0.09, 0.035, 0.09, x, y, z + 0.05).box(w + 0.03, 0.035, 0.04, x, y + 0.035, z + 0.025); });
};
/** Walls and a folded roof with its ridge along x. */
export const shell = (p: Paper, w: number, h: number, d: number, roof: number, walls: Colour, tiles: Colour, wall: Skinned = ['plaster', true], tile?: Skinned, x = 0, z = 0) => {
  p.house(w, h, d, roof, walls, tiles, x, G, z, wall, tile);
  p.fine(() => p.col(tiles).box(w + 0.16, 0.035, 0.06, x, G + h + roof + 0.02, z));
};
/** A chimney with a lip, its foot at y. */
export const flue = (p: Paper, x: number, y: number, z: number, h: number, c: Colour = 'liner') => { p.col(c).box(0.12, h, 0.12, x, y, z); p.col('wood').box(0.15, 0.04, 0.15, x, y + h - 0.05, z); p.fine(() => p.col('ink').box(0.08, 0.02, 0.08, x, y + h - 0.01, z)); };
export const bushes = (p: Paper, list: [number, number, number][]) => p.fine(() => list.forEach(([x, z, s], i) => p.col(i % 2 ? 'leafD' : 'leaf').stack(6, [[0.08 * s, 0], [0.11 * s, 0.05 * s], [0.04 * s, 0.13 * s]], x, G, z)));
/** A striped awning sloping out from a wall that faces +z. */
export const awning = (p: Paper, x: number, y: number, z: number, w: number, deep = 0.17, stripe: Colour = 'brick') => {
  const n = Math.max(3, Math.round(w / 0.09)) | 1, s = w / n;
  for (let i = 0; i < n; i++) p.col(i % 2 ? 'bone' : stripe).loft([[[x - w / 2 + i * s, y, z], [x - w / 2 + (i + 1) * s, y, z], [x - w / 2 + (i + 1) * s, y - 0.09, z + deep], [x - w / 2 + i * s, y - 0.09, z + deep]], [[x - w / 2 + i * s, y + 0.018, z], [x - w / 2 + (i + 1) * s, y + 0.018, z], [x - w / 2 + (i + 1) * s, y - 0.072, z + deep], [x - w / 2 + i * s, y - 0.072, z + deep]]]);
};
/** A log lying along x or z, with pale ends. */
export const log = (p: Paper, along: 'x' | 'z', a: number, b: number, y: number, c: number, r = 0.055) => {
  p.col('wood');
  if (along === 'x') p.tubeX(6, r, r, a, b, y, c); else p.tubeZ(6, r, r, a, b, y, c);
  p.fine(() => { p.col('liner'); end(p, along, a - 0.004, -1, y, c, r * 0.66); end(p, along, b + 0.004, 1, y, c, r * 0.66); });
};
/** A short run of fence along x or z. */
export const fence = (p: Paper, x0: number, z0: number, x1: number, z1: number) => {
  const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(long / 0.3));
  p.col('wood');
  for (let i = 0; i <= n; i++) p.box(0.035, 0.2, 0.035, x0 + ((x1 - x0) * i) / n, G, z0 + ((z1 - z0) * i) / n);
  for (const y of [G + 0.08, G + 0.15]) stick(p, [x0, y, z0], [x1, y, z1], 0.014, 0.028);
};
export const heap = (p: Paper, x: number, z: number, n: number, spread: number, c: Colour, r = 0.075, y = G) => {
  for (let i = 0; i < n; i++) {
    const t = i / n, a = i * 2.4, q = Math.sqrt(t) * spread, s = r * (0.75 + noise(i, 1) * 0.5);
    p.at(x + Math.cos(a) * q, y + s * 0.4 + (1 - t) * spread * 0.55, z + Math.sin(a) * q * 0.8, () => p.col(c, 0.8 + noise(i, 2) * 0.45).stack(5, [[0.5 * s, -0.5 * s], [s, 0.1 * s], [0.45 * s, 0.9 * s]]), noise(i, 3) * 3, noise(i, 4) * 0.8);
  }
};

// ---- Homes

interface Home { roof: Colour; walls: Colour; door: Colour; shutters?: Colour }
/** A low cream cottage with a steep roof, shutters and bushes. */
const cottage = (p: Paper, x: number, z: number, h: Home, yaw = 0, mirror = 1) => p.at(x, 0, z, () => {
  shell(p, 0.82, 0.5, 0.64, 0.46, h.walls, h.roof);
  const f = 0.325;
  doorway(p, 0.04 * mirror, f, h.door);
  for (const s of [-0.26, 0.29]) win(p, s * mirror, G + 0.17, f, 0.13, 0.16, 0, 'wood', h.shutters);
  win(p, -0.415, G + 0.19, 0, 0.13, 0.16, -Math.PI / 2, 'wood', h.shutters); win(p, -0.415, G + 0.56, 0, 0.09, 0.1, -Math.PI / 2, 'wood');
  win(p, 0.415, G + 0.19, 0, 0.13, 0.16, Math.PI / 2, 'wood', h.shutters);
  flue(p, 0.22 * mirror, G + 0.72, -0.13, 0.36);
  bushes(p, [[-0.38 * mirror, 0.42, 1], [-0.27 * mirror, 0.44, 0.7], [0.4 * mirror, 0.42, 1.1], [0.47 * mirror, 0.3, 0.7]]);
}, yaw);
/** One tall, narrow town house with a gabled window in its roof. */
const tall = (p: Paper, x: number, z: number, h: Home) => {
  shell(p, 0.54, 0.86, 0.6, 0.36, h.walls, h.roof, ['plaster', true], undefined, x, z);
  const f = z + 0.305;
  doorway(p, x - 0.13, f, h.door, 0.13, 0.28);
  win(p, x + 0.12, G + 0.14, f, 0.12, 0.17);
  for (const y of [0.45, 0.67]) for (const s of [-0.12, 0.12]) win(p, x + s, G + y, f, 0.11, 0.14);
  // The window in the roof.
  p.col(h.walls).box(0.17, 0.17, 0.14, x, G + 0.93, z + 0.2);
  p.col(h.roof); for (const e of [-1, 1]) p.sideways([[x, G + 1.2], [x, G + 1.17], [x + e * 0.12, G + 1.08], [x + e * 0.12, G + 1.11]], z + 0.1, z + 0.31);
  p.col(h.walls).sideways([[x - 0.085, G + 1.1], [x + 0.085, G + 1.1], [x, G + 1.17]], z + 0.13, z + 0.27);
  win(p, x, G + 0.97, z + 0.273, 0.09, 0.11);
};
const pair = (p: Paper, x: number, z: number, a: Home, b: Home) => { tall(p, x - 0.28, z, a); tall(p, x + 0.28, z - 0.015, b); flue(p, x, G + 1.02, z - 0.08, 0.42, 'wood'); };

const RED: Home = { roof: 'brick', walls: 'cream', door: 'brick', shutters: 'leafD' };
const SAGE: Home = { roof: 'leafD', walls: 'bone', door: 'navy', shutters: 'brick' };
const SLATE: Home = { roof: 'navy', walls: 'cream', door: 'leafD', shutters: 'slate' };
const GOLD: Home = { roof: 'brass', walls: 'bone', door: 'teal', shutters: 'leafD' };
const NAVY: Home = { roof: 'navy', walls: 'cream', door: 'navy' };
const GREEN: Home = { roof: 'leaf', walls: 'board', door: 'brass' };
const BRICK: Home = { roof: 'brick', walls: 'liner', door: 'leafD' };
const TEAL: Home = { roof: 'teal', walls: 'bone', door: 'brick' };
/** A town's newer homes come one at a time, each on its own plot. */
const HOUSES = [RED, SAGE, SLATE, GOLD, NAVY, GREEN, BRICK, TEAL];
export const HOMES = HOUSES.length;
const newHouse = (look: number): Model => [
  lot(2, 2),
  part('home', [0, G, -0.1], p => { cottage(p, 0, -0.1, HOUSES[look % HOMES], 0, look % 2 ? -1 : 1); p.fine(() => p.use('kraft').col('liner').surf('cobbles', true).box(0.24, 0.012, 0.6, look % 2 ? -0.04 : 0.04, G, 0.56).use('paper')); }),
];

/** Six streets of the same two kinds of home, so that a town doesn't look copied. */
export const STREETS = 6;
const streets: Draw[] = [
  p => { cottage(p, -1.3, -0.1, RED); pair(p, 0, -0.3, NAVY, GREEN); cottage(p, 1.32, -0.05, SAGE, -0.12, -1); },
  p => { pair(p, -1.14, -0.3, BRICK, NAVY); cottage(p, 0.26, -0.05, SLATE, 0.1); cottage(p, 1.34, -0.2, GOLD, -0.18, -1); },
  p => { cottage(p, -1.34, -0.15, GOLD, 0.16); cottage(p, -0.24, -0.02, RED, -0.06, -1); pair(p, 1.12, -0.32, GREEN, TEAL); },
  p => { cottage(p, -1.3, -0.04, SLATE, 0.08, -1); pair(p, 0.02, -0.34, TEAL, BRICK); cottage(p, 1.32, -0.12, RED); },
  p => { pair(p, -1.14, -0.3, GREEN, BRICK); cottage(p, 0.22, -0.18, GOLD, -0.1, -1); cottage(p, 1.34, 0, SAGE, 0.14); },
  p => { cottage(p, -1.32, -0.12, SAGE, -0.14); cottage(p, -0.24, -0.16, SLATE, 0.04, -1); pair(p, 1.12, -0.3, NAVY, BRICK); },
];
const houses = (look: number): Model => [
  lot(4, 2),
  part('street', [0, G, 0.6], p => { p.use('kraft').col('liner').surf('cobbles', true).box(3.7, 0.012, 0.24, 0, G, 0.66).use('paper'); bushes(p, [[-1.8, -0.6, 1.3], [1.8, -0.55, 1], [0.7, -0.75, 1.2], [-0.62, 0.05, 0.8]]); }),
  part('homes', [0, G, -0.2], streets[look % STREETS]),
];

/** A shop with an envelope on its roof and a red pillar box. */
const post = (v: number): Model => [
  lot(2, 2),
  part('shop', [0.15, G, -0.15], p => {
    shell(p, 1.14, 0.62, 0.84, 0.44, 'cream', 'brass', ['plaster', true], undefined, 0.18, -0.2);
    p.col('brass').box(1.16, 0.1, 0.86, 0.18, G, -0.2);
    const f = 0.228;
    doorway(p, 0.18, f, 'brass', 0.19, 0.4);
    for (const x of [-0.19, 0.55]) win(p, x, G + 0.2, f, 0.22, 0.24, 0, 'brass');
    win(p, 0.755, G + 0.22, -0.2, 0.2, 0.2, Math.PI / 2, 'brass');
  }),
  // Leant back against the roof.
  part('envelope', [0.18, 0.98, 0.14], p => p.at(0.18, 0.79, 0.2, () => {
    p.col('bone').box(0.66, 0.42, 0.035, 0, 0);
    p.col('cream'); flat(p, [[-0.32, 0.41], [0.32, 0.41], [0, 0.17]], 0.027, 0.018);
    p.fine(() => { p.col('liner'); for (const s of [-1, 1]) stick(p, [s * 0.32, 0.01, 0.025], [s * 0.06, 0.23, 0.025], 0.012); cord(p, [[-0.32, 0.41, 0.04], [0, 0.17, 0.04], [0.32, 0.41, 0.04]], 0.012); });
  }, 0, 0, -0.6)),
  part('pillar-box', [v === 1 ? 0.7 : -0.62, G, 0.5], p => p.at(v === 1 ? 1.34 : 0, 0, v === 1 ? 0.08 : 0, () => {
    p.col('ink').drum(10, 0.14, 0.14, 0.09, -0.62, G, 0.42);
    p.col('brick').drum(10, 0.12, 0.12, 0.4, -0.62, G + 0.09, 0.42).drum(10, 0.145, 0.145, 0.04, -0.62, G + 0.49, 0.42).drum(10, 0.13, 0.04, 0.07, -0.62, G + 0.53, 0.42);
    p.col('ink').box(0.12, 0.028, 0.02, -0.62, G + 0.39, 0.54);
    p.fine(() => p.col('bone').box(0.07, 0.09, 0.016, -0.62, G + 0.24, 0.538));
  })),
  ...(v === 1 ? [part('parcels', [-0.62, G, 0.1], p => { crate(p, -0.62, G, 0.2, 0.2, 'board', 'woodD', 0.12); crate(p, -0.66, G, -0.04, 0.17, 'kraft', 'bone', -0.2); p.fine(() => crate(p, -0.63, G + 0.2, 0.18, 0.14, 'liner', 'woodD', 0.35)); })]
    : v === 2 ? [part('mail-bags', [0.7, G, 0.55], p => { for (const [x, z] of [[0.66, 0.5], [0.46, 0.6]]) p.col('liner').stack(6, [[0.09, 0], [0.12, 0.11], [0.035, 0.21], [0.06, 0.26]], x, G, z); })] : []),
];

// ---- The land

/** A red barn with white-barred doors, fences, and rows of golden sheaves that sway. */
const farm = (v: number): Model => {
  const rows: Part[] = [0, 1, 2, 3].map(r => part(`crop-row-${r + 1}`, [0.72, G, -0.55 + r * 0.38], p => {
    const z = -0.55 + r * 0.38;
    p.use('kraft').col('kraft').surf('soil', true).box(1.3, 0.015, 0.19, 0.72, G, z).use('paper');
    for (let i = 0; i < 6; i++) {
      const x = 0.2 + i * 0.21, h = 0.24 + noise(i, r) * 0.08;
      p.col(i % 2 ? 'gold' : 'brass').stack(4, [[0.05, 0], [0.03, h * 0.45], [0.085, h]], x, G, z);
      p.fine(() => { p.col('gold', 1.15); for (const e of [-1, 1]) p.face([[x, G + h * 0.85, z], [x + e * 0.11, G + h + 0.07, z + 0.01], [x + e * 0.02, G + h + 0.04, z + 0.01]], [x, G + h, z - 1]); });
    }
  }, { move: MOVE.rockX }));
  return [
    lot(3, 2),
    part('barn', [-0.75, G, -0.15], p => {
      const x = -0.76, wall: [number, number][] = [[x - 0.52, G], [x + 0.52, G], [x + 0.52, G + 0.64], [x + 0.36, G + 0.98], [x, G + 1.13], [x - 0.36, G + 0.98], [x - 0.52, G + 0.64]];
      p.col('brick').surf('planking', true).sideways(wall, -0.72, 0.32);
      p.col('brick'); for (const e of [-1, 1]) p.sideways([[x + e * 0.6, G + 0.6], [x + e * 0.6, G + 0.67], [x + e * 0.38, G + 1.06], [x + e * 0.36, G + 1.0]], -0.8, 0.4).sideways([[x + e * 0.36, G + 1.0], [x + e * 0.38, G + 1.06], [x, G + 1.23], [x, G + 1.16]], -0.8, 0.4);
      p.fine(() => { p.col('bone'); for (const z of [-0.805, 0.405]) for (const e of [-1, 1]) { stick(p, [x + e * 0.6, G + 0.635, z], [x + e * 0.37, G + 1.035, z], 0.035, 0.02); stick(p, [x + e * 0.37, G + 1.035, z], [x, G + 1.2, z], 0.035, 0.02); } });
      win(p, x, G + 0.72, 0.33, 0.13, 0.13); win(p, x + 0.525, G + 0.24, -0.4, 0.13, 0.14, Math.PI / 2); win(p, x + 0.525, G + 0.24, 0, 0.13, 0.14, Math.PI / 2);
    }),
    // The dark inside, seen when the doors swing out while the farm's at work.
    part('barn-way', [-0.76, G, 0.32], p => p.col('soot').box(0.45, 0.49, 0.004, -0.76, G, 0.321)),
    part('barn-door-left', [-0.99, G, 0.33], p => barnDoor(p, -0.875), { move: MOVE.outY - 1.5 }),
    part('barn-door-right', [-0.53, G, 0.33], p => barnDoor(p, -0.645), { move: MOVE.outY + 1.5 }),
    part('fence', [0, G, 0.8], p => p.fine(() => { fence(p, -1.38, 0.82, -0.12, 0.82); fence(p, 0.18, 0.84, 1.4, 0.84); fence(p, 1.4, -0.82, 1.4, 0.84); fence(p, -1.38, 0.3, -1.38, 0.82); fence(p, -0.1, -0.82, 1.4, -0.82); })),
    ...rows,
    ...(v === 1 ? [part('hay-bales', [-0.9, G, 0.58], p => { for (const [x, y, z, a] of [[-1.05, 0, 0.56, 0.15], [-0.74, 0, 0.6, -0.1], [-0.9, 0.17, 0.58, 0.05]]) p.at(x, G + y, z, () => { p.col('gold').box(0.28, 0.17, 0.2); p.fine(() => { p.col('wood'); for (const e of [-0.07, 0.07]) p.box(0.018, 0.176, 0.206, e, 0); }); }, a); })]
      : v === 2 ? [
        part('weathervane', [-0.76, G + 1.23, -0.2], p => { p.col('ink').box(0.022, 0.24, 0.022, -0.76, G + 1.2, -0.2); p.col('brass'); flat(p, [[-0.9, G + 1.37], [-0.68, G + 1.37], [-0.62, G + 1.42], [-0.68, G + 1.47], [-0.9, G + 1.47], [-0.84, G + 1.42]], -0.2, 0.02); }),
        part('trough', [-0.82, G, 0.6], p => { p.col('woodD').box(0.56, 0.11, 0.2, -0.82, G, 0.6); p.col('teal').box(0.48, 0.012, 0.13, -0.82, G + 0.11, 0.6); }),
      ] : []),
  ];
};
const barnDoor = (p: Paper, x: number) => {
  p.col('bone').box(0.225, 0.5, 0.02, x, G, 0.33);
  p.col('brick').box(0.18, 0.455, 0.028, x, G + 0.022, 0.332);
  p.fine(() => { p.col('bone'); stick(p, [x - 0.085, G + 0.03, 0.35], [x + 0.085, G + 0.47, 0.35], 0.022, 0.012); stick(p, [x - 0.085, G + 0.47, 0.35], [x + 0.085, G + 0.03, 0.35], 0.022, 0.012); });
};

/** An eight-sided tower with a red cap and four latticed sails. */
const mill = (v: number): Model => [
  lot(2, 2),
  part('tower', [0, G, -0.1], p => {
    p.col('cream').stack(8, [[0.56, 0], [0.5, 0.46]], 0, G, -0.1);
    p.col('wood').stack(8, [[0.54, 0], [0.54, 0.05]], 0, G + 0.45, -0.1);
    p.col('kraft').stack(8, [[0.48, 0], [0.34, 0.86]], 0, G + 0.49, -0.1);
    doorway(p, 0, 0.42, 'wood', 0.2, 0.34);
    win(p, 0, G + 0.72, 0.315, 0.11, 0.13, 0, 'wood');
    for (const s of [-1, 1]) win(p, s * 0.41, G + 0.72, -0.1, 0.11, 0.13, (s * Math.PI) / 2, 'wood');
  }),
  part('cap', [0, 1.39, -0.1], p => { p.col('wood').stack(8, [[0.39, 0], [0.39, 0.05]], 0, 1.39, -0.1); p.col(v === 1 ? 'teal' : v === 2 ? 'navy' : 'brick').stack(8, [[0.42, 0], [0.34, 0.24], [0.16, 0.42], [0.02, 0.47]], 0, 1.43, -0.1); p.col('wood').tubeZ(6, 0.06, 0.06, 0.2, 0.45, 1.45); }),
  part('sails', [0, 1.45, 0.46], p => {
    for (let i = 0; i < 4; i++) p.at(0, 1.45, 0.47, () => {
      p.col('wood').box(0.04, 0.98, 0.035, 0, 0);
      p.col('cream').box(0.22, 0.68, 0.014, 0.12, 0.27, -0.004);
      p.fine(() => { p.col('wood').box(0.018, 0.7, 0.026, 0.235, 0.26).box(0.014, 0.68, 0.026, 0.128, 0.27); for (let k = 0; k < 6; k++) p.box(0.23, 0.018, 0.026, 0.12, 0.26 + k * 0.136); });
    }, 0, Math.PI / 4 + (i * Math.PI) / 2);
    p.col('brass').tubeZ(8, 0.085, 0.085, 0.45, 0.54, 1.45);
  }, { move: MOVE.spinZ }),
  part('sacks', [v === 1 ? -0.6 : 0.6, G, 0.6], p => p.fine(() => { for (const [x, z] of v === 1 ? [[-0.62, 0.56], [-0.45, 0.72], [-0.66, 0.38]] : v === 2 ? [[0.62, 0.56], [-0.62, 0.6]] : [[0.62, 0.56], [0.45, 0.72], [-0.66, 0.6]]) p.col('liner').stack(6, [[0.09, 0], [0.12, 0.1], [0.035, 0.2], [0.06, 0.25]], x, G, z); })),
  ...(v === 2 ? [part('cart-wheel', [0.66, G, 0.3], p => p.at(0.68, G + 0.19, 0.3, () => { p.col('wood').tubeX(10, 0.19, 0.19, -0.025, 0.025, 0, 0); p.col('woodD').tubeX(8, 0.05, 0.05, -0.045, 0.045, 0, 0); p.fine(() => { p.col('liner').tubeX(10, 0.13, 0.13, -0.028, 0.028, 0, 0); p.col('wood'); for (const a of [0, 1.57]) p.at(0, 0, 0, () => p.box(0.062, 0.26, 0.03, 0, -0.13), 0, 0, a); }); }, 0, 0, 0.25))] : []),
];

/** A cottage bakery: an oven and tall chimney at its side, a striped awning, and a loaf on the roof. */
const bakery = (v: number): Model => [
  lot(2, 2),
  part('shop', [0.1, G, -0.1], p => {
    shell(p, 1.12, 0.66, 0.88, 0.52, 'cream', v === 1 ? 'rust' : 'brick', ['plaster', true], undefined, 0.14, -0.14);
    p.col('brass').box(1.14, 0.09, 0.9, 0.14, G, -0.14);
    doorway(p, -0.16, 0.31, v === 1 ? 'leafD' : v === 2 ? 'navy' : 'wood', 0.2, 0.38);
    win(p, 0.37, G + 0.18, 0.31, 0.34, 0.24, 0, 'wood');
    win(p, 0.705, G + 0.22, -0.14, 0.18, 0.18, Math.PI / 2);
  }),
  part('awning', [0.37, G + 0.53, 0.31], p => awning(p, 0.37, G + 0.55, 0.3, 0.46, 0.17, v === 2 ? 'leafD' : v === 1 ? 'navy' : 'brick')),
  part('chimney', [-0.66, G, 0], p => {
    p.col('liner').box(0.3, 0.55, 0.42, -0.62, G, -0.02).box(0.2, 1.02, 0.22, -0.64, G + 0.55, -0.1);
    p.col('wood').box(0.25, 0.06, 0.27, -0.64, G + 1.56, -0.1).box(0.33, 0.05, 0.45, -0.62, G + 0.55, -0.02);
    p.col('ink').box(0.17, 0.02, 0.19, -0.64, G + 1.62, -0.1);
  }),
  part('oven', [-0.62, G, 0.2], p => {
    p.col('ink'); flat(p, [[-0.71, G + 0.2], [-0.53, G + 0.2], [-0.53, G + 0.32], [-0.58, G + 0.38], [-0.66, G + 0.38], [-0.71, G + 0.32]], 0.198, 0.012);
    p.lit(() => p.col('gold').box(0.12, 0.05, 0.012, -0.62, G + 0.205, 0.206));
    p.col('wood').box(0.28, 0.035, 0.08, -0.62, G + 0.165, 0.22);
  }),
  part('loaf', [0.14, 1.15, 0.2], p => p.at(0.14, 1.1, 0.24, () => {
    p.col('wood'); flat(p, [[-0.34, -0.12], [0.34, -0.12], [0.38, 0.02], [0.24, 0.15], [-0.24, 0.15], [-0.38, 0.02]], 0, 0.05);
    p.col('gold'); flat(p, [[-0.31, -0.095], [0.31, -0.095], [0.345, 0.015], [0.22, 0.125], [-0.22, 0.125], [-0.345, 0.015]], 0.03, 0.03);
    p.col('bone'); for (const x of [-0.16, 0, 0.16]) stick(p, [x - 0.05, -0.05, 0.05], [x + 0.05, 0.08, 0.05], 0.035, 0.014);
  }, 0, 0, -0.55), { move: MOVE.bob }),
  ...(v === 1 ? [part('barrel', [0.66, G, 0.55], p => { p.col('wood').drum(10, 0.11, 0.11, 0.27, 0.66, G, 0.55); p.col('woodD').drum(10, 0.117, 0.117, 0.035, 0.66, G + 0.05, 0.55).drum(10, 0.117, 0.117, 0.035, 0.66, G + 0.19, 0.55); })]
    : v === 2 ? [part('flour-sacks', [0.6, G, 0.55], p => { for (const [x, z] of [[0.68, 0.5], [0.46, 0.62], [0.72, 0.72]]) p.col('bone').stack(6, [[0.08, 0], [0.11, 0.09], [0.03, 0.18], [0.055, 0.22]], x, G, z); })] : []),
];

/** An open timber shed over a saw bench, with a great blade and stacks of planks. */
const sawmill = (v: number): Model => {
  const stack = (p: Paper, x: number, z: number, n: number, w: number) => { for (let i = 0; i < n; i++) p.col(i % 2 ? 'liner' : 'board').box(w, 0.055, 0.34, x + (i % 2) * 0.02, G + i * 0.062, z); };
  return [
    lot(2, 2),
    part('frame', [0, G, -0.25], p => {
      p.col('wood');
      for (const x of [-0.74, 0.74]) { for (const z of [-0.7, 0.14]) p.box(0.085, 0.92, 0.085, x, G, z); p.box(0.07, 0.07, 0.94, x, G + 0.9, -0.28); }
      for (const z of [-0.7, 0.14]) p.box(1.56, 0.07, 0.07, 0, G + 0.9, z);
      p.fine(() => { p.col('wood'); for (const x of [-0.74, 0.74]) { p.box(0.045, 0.34, 0.045, x, G + 0.94, -0.28); for (const s of [-1, 1]) stick(p, [x, G + 0.66, -0.28 + s * 0.42], [x, G + 0.9, -0.28 + s * 0.2], 0.04); } });
    }),
    part('roof', [0, 1.35, -0.28], p => {
      p.col(v === 1 ? 'brick' : v === 2 ? 'leafD' : 'board').surf('boards', true); for (const e of [-1, 1]) p.endways([[-0.28, G + 1.34], [-0.28, G + 1.28], [-0.28 + e * 0.6, G + 0.92], [-0.28 + e * 0.6, G + 0.98]], -0.86, 0.86);
      p.col('wood').box(1.76, 0.05, 0.07, 0, G + 1.32, -0.28);
    }),
    part('bench', [-0.3, G, 0.3], p => { p.col('wood'); for (const x of [-0.72, 0.02]) p.box(0.07, 0.34, 0.3, x, G, 0.3); p.col('liner').box(0.92, 0.06, 0.4, -0.35, G + 0.34, 0.3); }),
    part('blade', [-0.35, 0.68, 0.34], p => {
      p.col('steel').tubeZ(12, 0.4, 0.4, 0.3, 0.34, 0.68, -0.35);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; p.at(-0.35 + Math.cos(a) * 0.4, 0.68 + Math.sin(a) * 0.4, 0.32, () => flat(p, [[-0.06, -0.01], [0.07, -0.01], [-0.045, 0.085]], 0, 0.035), 0, a - Math.PI / 2); }
      p.col('greyD').tubeZ(8, 0.12, 0.12, 0.28, 0.37, 0.68, -0.35);
      p.fine(() => { p.col('ink'); for (const a of [0, 2.1, 4.2]) stick(p, [-0.35 + Math.cos(a) * 0.14, 0.68 + Math.sin(a) * 0.14, 0.355], [-0.35 + Math.cos(a) * 0.3, 0.68 + Math.sin(a) * 0.3, 0.355], 0.025, 0.01); });
    }, { move: MOVE.spinZ }),
    part('planks', [0.55, G, 0.45], p => { stack(p, 0.56, 0.52, v === 1 ? 6 : 4, 0.66); stack(p, v === 2 ? -0.48 : 0.5, -0.4, v === 1 ? 3 : 6, 0.5); stack(p, v === 2 ? 0.5 : -0.48, -0.5, 3, 0.56); p.fine(() => { p.col('liner'); for (const [x, z, a] of [[0.1, 0.72, 0.5], [0.2, 0.74, -0.2], [-0.02, 0.78, 0.15]]) p.at(x, G, z, () => p.box(0.55, 0.025, 0.07), a); }); }),
  ];
};

/** A cabin of rolled paper logs, tied piles, and a saw horse with a saw at work. */
const forester = (v: number): Model => {
  const cx = -0.15, cz = -0.32, hw = 0.46, hd = 0.34, top = G + 0.66;
  return [
    lot(2, 2),
    part('cabin', [cx, G, cz], p => {
      if (p.detail) p.col('wood').box(hw * 2, 0.66, hd * 2, cx, G, cz);
      else {
        p.col('woodD').box(hw * 2 - 0.1, 0.66, hd * 2 - 0.1, cx, G, cz);
        for (let i = 0; i < 6; i++) { for (const s of [-1, 1]) log(p, 'x', cx - hw - 0.07, cx + hw + 0.07, G + 0.055 + i * 0.11, cz + s * (hd - 0.02)); for (const s of [-1, 1]) log(p, 'z', cz - hd - 0.07, cz + hd + 0.07, G + 0.1 + i * 0.105, cx + s * (hw - 0.02)); }
      }
      p.col('wood'); for (const s of [-1, 1]) p.endways([[cz - hd, top], [cz + hd, top], [cz, top + 0.36]], cx + s * (hw - 0.05), cx + s * (hw + 0.01));
      doorway(p, cx + 0.19, cz + hd + 0.035, 'wood', 0.19, 0.38);
      win(p, cx - 0.2, G + 0.24, cz + hd + 0.038, 0.14, 0.15, 0, 'liner');
      win(p, cx - hw - 0.04, G + 0.26, cz, 0.14, 0.15, -Math.PI / 2, 'liner');
    }),
    part('roof', [cx, top + 0.4, cz], p => {
      p.col(v === 2 ? 'leafD' : 'board').surf('boards', true); for (const e of [-1, 1]) p.endways([[cz, top + 0.45], [cz, top + 0.39], [cz + e * (hd + 0.13), top - 0.08], [cz + e * (hd + 0.13), top - 0.02]], cx - hw - 0.13, cx + hw + 0.13);
      p.col('wood').box(hw * 2 + 0.3, 0.045, 0.07, cx, top + 0.43, cz);
      flue(p, cx + (v === 1 ? -0.24 : 0.24), top + 0.2, cz - 0.16, 0.34, 'wood');
    }),
    part('log-pile', [-0.55, G, 0.45], p => {
      for (const [z, y] of [[0.3, 0], [0.42, 0], [0.54, 0], [0.36, 1], [0.48, 1], [0.42, 2]]) log(p, 'x', -0.84, -0.34, G + 0.06 + y * 0.1, z, 0.062);
      for (const [z, y] of [[0.64, 0], [0.76, 0], [0.7, 1]]) log(p, 'x', -0.28, 0.2, G + 0.06 + y * 0.1, z, 0.062);
    }),
    part('saw-horse', [0.56, G, 0.42], p => {
      p.col('wood'); for (const x of [0.34, 0.76]) for (const s of [-1, 1]) stick(p, [x, G, 0.42 + s * 0.14], [x, G + 0.34, 0.42 - s * 0.07], 0.045);
      log(p, 'x', 0.24, 0.86, G + 0.33, 0.42, 0.075);
    }),
    part('saw', [0.55, 0.52, 0.42], p => {
      p.col('steel').box(0.34, 0.07, 0.016, 0.55, G + 0.39, 0.42);
      p.col('brick'); cord(p, [[0.38, G + 0.43, 0.42], [0.42, G + 0.58, 0.42], [0.68, G + 0.58, 0.42], [0.72, G + 0.43, 0.42]], 0.028);
    }, { move: MOVE.slide }),
    part('pines', [0.68, G, -0.5], p => { p.col('leafD'); for (const [x, z, s] of v === 1 ? [[0.66, -0.56, 0.8], [0.66, -0.1, 1]] : v === 2 ? [[0.66, -0.56, 1], [0.68, -0.14, 0.75], [-0.76, -0.66, 0.85]] : [[0.66, -0.56, 1], [0.66, -0.1, 0.7]]) { p.col('wood').drum(6, 0.045, 0.045, 0.16, x, G, z); p.col('leafD').stack(6, [[0.24 * s, 0], [0.02, 0.5 * s]], x, G + 0.14, z).stack(6, [[0.18 * s, 0], [0.02, 0.4 * s]], x, G + 0.14 + 0.26 * s, z); } }),
  ];
};

// ---- Under the ground

/** A tall timber headframe with a great winding wheel, over a heap of black coal. */
const coalpit = (v: number): Model => {
  /** Where the winch stands, and the middle of the heap. */
  const [wx, wz] = v === 1 ? [-0.7, -0.55] : [-0.7, 0.4], hx = v === 2 ? 0.52 : v === 1 ? 0.02 : 0.34;
  return [
  lot(2, 2),
  part('headframe', [0, G, 0], p => {
    p.col('wood');
    const at = (x: number, z: number, t: number): V => [x * (0.44 - 0.2 * t), G + 1.5 * t, z * (0.4 - 0.18 * t)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) stick(p, at(x, z, 0), at(x, z, 1), 0.07);
    for (const t of [0.34, 0.68, 1]) for (const s of [-1, 1]) { stick(p, at(-1, s, t), at(1, s, t), 0.038); stick(p, at(s, -1, t), at(s, 1, t), 0.038); }
    p.fine(() => { p.col('woodD'); for (const [a, b] of [[0, 0.34], [0.34, 0.68], [0.68, 1]]) for (const s of [-1, 1]) { stick(p, at(-1, s, a), at(1, s, b), 0.024); stick(p, at(s, 1, a), at(s, -1, b), 0.024); } });
  }),
  part('deck', [0, G + 1.5, 0], p => {
    p.col('woodD').box(0.66, 0.05, 0.56, 0, G + 1.5);
    p.col('wood'); for (const z of [-0.12, 0.12]) p.box(0.09, 0.42, 0.05, 0, G + 1.55, z);
    p.fine(() => { p.col('wood'); for (const x of [-0.31, 0, 0.31]) for (const z of [-0.26, 0.26]) p.box(0.025, 0.17, 0.025, x, G + 1.55, z); for (const z of [-0.26, 0.26]) p.box(0.66, 0.02, 0.02, 0, G + 1.72, z); });
  }),
  part('wheel', [0, 2.02, 0], p => {
    for (const z of [-0.055, 0.055]) {
      p.col('wood');
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2; stick(p, [Math.cos(a) * 0.34, 2.02 + Math.sin(a) * 0.34, z], [Math.cos(b) * 0.34, 2.02 + Math.sin(b) * 0.34, z], 0.05, 0.035); }
      p.col('woodD'); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI, c = Math.cos(a) * 0.33, s = Math.sin(a) * 0.33; stick(p, [-c, 2.02 - s, z], [c, 2.02 + s, z], 0.035, 0.025); }
    }
    p.col('slate').tubeZ(8, 0.07, 0.07, -0.1, 0.1, 2.02);
  }, { move: MOVE.spinZ }),
  part('back-struts', [0.6, G, -0.1], p => { p.col('wood'); for (const z of [-0.26, 0.18]) stick(p, [0.2, G + 1.42, z * 0.8], [0.84, G, z], 0.065); p.col('navy'); for (const z of [-0.26, 0.18]) p.box(0.14, 0.07, 0.12, 0.83, G, z); p.fine(() => { p.col('ink'); cord(p, [[0.33, 2.04, 0], [0.7, 0.3, 0.1]], 0.012); cord(p, [[-0.33, 2.0, 0], [-0.33, G + 1.55, 0]], 0.012); }); }),
  part('winch', [wx, G, wz], p => { p.col('navy'); for (const z of [-0.1, 0.12]) p.box(0.16, 0.18, 0.04, wx, G, wz + z); p.col('wood').tubeZ(10, 0.11, 0.11, wz - 0.08, wz + 0.1, G + 0.17, wx); p.col('slate').tubeZ(8, 0.035, 0.035, wz - 0.13, wz + 0.16, G + 0.17, wx); }),
  part('coal-heap', [hx, G, 0.62], p => { p.col('soot').stack(7, [[0.3, 0], [0.04, 0.2]], hx, G, 0.6); heap(p, hx, 0.6, p.detail ? 6 : 16, 0.32, 'soot', p.detail ? 0.12 : 0.09); }),
  ...(v === 2 ? [part('hut', [-0.64, G, -0.58], p => { shell(p, 0.4, 0.3, 0.34, 0.18, 'board', 'brick', ['planking', true], undefined, -0.66, -0.6); p.col('ink').box(0.11, 0.2, 0.012, -0.66, G, -0.425); })]
    : v === 1 ? [part('barrels', [-0.66, G, 0.5], p => { for (const [x, z] of [[-0.72, 0.46], [-0.52, 0.62]]) { p.col('wood').drum(8, 0.095, 0.095, 0.23, x, G, z); p.col('ink').drum(8, 0.101, 0.101, 0.03, x, G + 0.1, z); } })] : []),
  ];
};

/** A faceted hill of card with a timbered mouth, and a cart of rusty ore on its rails. */
const ironmine = (v: number): Model => {
  /** Rings of the hill: how high, how wide and deep, and where its middle is. */
  const rings: [number, number, number, number, number][] = [[0, 0.86, 0.66, -0.06, -0.2], [0.34, 0.8, 0.6, -0.08, -0.22], [0.72, 0.6, 0.46, -0.1, -0.28], [1.02, 0.36, 0.28, -0.06, -0.3], [1.16, 0.1, 0.08, -0.08, -0.3]];
  const ring = (i: number): V[] => {
    const [y, rx, rz, x, z] = rings[i];
    return Array.from({ length: 9 }, (_, k) => {
      const a = (k / 9) * Math.PI * 2 + (i % 2) * 0.2 + v * 0.23, j = 0.86 + noise(k + i * 11, 6 + v * 5) * 0.28;
      // The front is cut back to a flat face round the mouth.
      return [x + Math.cos(a) * rx * j, G + y + (i ? (noise(k + v * 13, i) - 0.5) * 0.1 : 0), Math.min(0.34, z + Math.sin(a) * rz * j)] as V;
    });
  };
  return [
    lot(2, 2),
    part('hill', [-0.08, G, -0.22], p => {
      for (let i = 0; i < rings.length - 1; i++) {
        const a = ring(i), b = ring(i + 1);
        // Brown card below, with moss creeping down from the top.
        for (let k = 0; k < a.length; k++) { const j = (k + 1) % a.length, moss = i === 3 || (i === 2 && (k + v) % 3 !== 0) || (i === 1 && (k + v * 2) % 4 === 1); p.col(moss ? (k % 2 ? 'leaf' : 'grass') : i % 2 ? 'kraft' : 'rust').face([a[k], a[j], b[j], b[k]], [-0.08, G + 0.3, -0.22]); }
      }
      p.col('leaf').face(ring(4), [-0.08, G, -0.3]);
      p.fine(() => { for (const [x, z, s] of v === 1 ? [[-0.72, 0.42, 1.2], [-0.76, 0.16, 0.7], [0.66, 0.22, 1]] : v === 2 ? [[0.62, 0.34, 1.1], [0.78, 0.14, 0.8], [-0.66, 0.26, 0.8]] : [[-0.62, 0.3, 1], [0.66, 0.2, 0.8], [0.8, -0.3, 1.1]]) p.col('kraft').stack(6, [[0.09 * s, 0], [0.11 * s, 0.07 * s], [0.03, 0.14 * s]], x, G, z); });
    }),
    part('mouth', [-0.14, G, 0.36], p => {
      p.col('kraft'); flat(p, [[-0.5, G], [0.22, G], [0.18, G + 0.66], [-0.14, G + 0.8], [-0.46, G + 0.66]], 0.34, 0.03);
      p.col('ink'); flat(p, [[-0.36, G], [0.08, G], [0.08, G + 0.52], [-0.36, G + 0.52]], 0.37, 0.04);
      p.col('wood').box(0.085, 0.56, 0.13, -0.38, G, 0.42).box(0.085, 0.56, 0.13, 0.1, G, 0.42).box(0.66, 0.09, 0.16, -0.14, G + 0.55, 0.42);
      p.fine(() => { p.col('woodD'); stick(p, [-0.34, G + 0.4, 0.45], [-0.22, G + 0.55, 0.45], 0.035); stick(p, [0.06, G + 0.4, 0.45], [-0.06, G + 0.55, 0.45], 0.035); });
    }),
    part('rails', [0.2, G, 0.68], p => {
      p.col('wood'); for (let i = 0; i < 7; i++) p.box(0.06, 0.022, 0.26, -0.3 + i * 0.19, G, 0.68);
      p.col('slate'); for (const z of [0.6, 0.76]) p.box(1.28, 0.03, 0.025, 0.27, G + 0.02, z);
    }),
    part('cart', [0.45, 0.22, 0.68], p => {
      p.col('greyD').loft([[[0.3, G + 0.12, 0.6], [0.6, G + 0.12, 0.6], [0.6, G + 0.12, 0.76], [0.3, G + 0.12, 0.76]], [[0.24, G + 0.3, 0.55], [0.66, G + 0.3, 0.55], [0.66, G + 0.3, 0.81], [0.24, G + 0.3, 0.81]]]);
      p.col('steel').box(0.45, 0.028, 0.28, 0.45, G + 0.29, 0.68);
      p.col('ink'); for (const x of [0.34, 0.56]) p.tubeZ(8, 0.06, 0.06, 0.56, 0.8, G + 0.09, x);
      heap(p, 0.45, 0.68, p.detail ? 4 : 10, 0.13, 'rust', p.detail ? 0.09 : 0.065, G + 0.29);
    }, { move: MOVE.slide }),
  ];
};

// ---- Works

const chimney = (p: Paper, x: number, z: number, y: number, h: number, r: number, c: Colour, band: Colour) => {
  p.col(c).drum(10, r * 1.12, r * 0.9, h, x, y, z);
  p.col(band).drum(10, r * 1.02, r * 1.02, 0.07, x, y + h - 0.22, z);
  p.col('ink').drum(10, r * 0.7, r * 0.7, 0.012, x, y + h, z);
};

/** A grey hall with two tall chimneys, a red lean-to, and a glowing ladle on its staging. */
const steelworks = (v: number): Model => [
  lot(3, 2),
  part('hall', [-0.28, G, -0.2], p => {
    p.col('grey').box(1.14, 0.86, 1.0, -0.3, G, -0.14).sideways([[-0.87, G + 0.86], [0.27, G + 0.86], [-0.3, G + 1.12]], -0.64, 0.36);
    p.col('steel').surf('corrugated', true); for (const e of [-1, 1]) p.sideways([[-0.3, G + 1.18], [-0.3, G + 1.12], [-0.3 + e * 0.66, G + 0.82], [-0.3 + e * 0.66, G + 0.88]], -0.72, 0.44);
    for (const x of [-0.56, -0.3, -0.04]) win(p, x, G + 0.58, 0.365, 0.16, 0.16, 0, 'bone');
    win(p, -0.3, G + 0.89, 0.368, 0.13, 0.09);
  }),
  part('vent', [-0.3, 1.2, -0.1], p => { p.col('grey').box(0.34, 0.12, 0.5, -0.3, G + 1.1, -0.1); p.col('steel').box(0.42, 0.035, 0.58, -0.3, G + 1.22, -0.1); }),
  part('lean-to', [-1.05, G, 0.3], p => {
    p.col(v === 1 ? 'navy' : v === 2 ? 'rust' : 'brick').box(0.5, 0.5, 0.74, -1.1, G, 0.3);
    p.col('greyD').surf('corrugated', true).loft([[[-1.4, G + 0.5, -0.1], [-0.82, G + 0.66, -0.1], [-0.82, G + 0.66, 0.72], [-1.4, G + 0.5, 0.72]], [[-1.4, G + 0.55, -0.1], [-0.82, G + 0.71, -0.1], [-0.82, G + 0.71, 0.72], [-1.4, G + 0.55, 0.72]]]);
    p.col(v === 1 ? 'bone' : 'navy'); for (const x of [-1.22, -0.98]) p.box(0.18, 0.34, 0.022, x, G, 0.68);
  }),
  part('chimneys', [-0.5, G, -0.55], p => { for (const x of [-0.75, -0.25]) chimney(p, x, -0.64, G, 2.12, 0.11, 'greyD', v === 2 ? 'cream' : 'brick'); }),
  part('staging', [0.9, G, 0.3], p => {
    p.col('slate'); for (const x of [0.42, 1.34]) for (const z of [0.1, 0.66]) p.box(0.055, 0.44, 0.055, x, G, z);
    p.col('wood').box(1.04, 0.06, 0.72, 0.88, G + 0.44, 0.38);
    p.fine(() => { p.col('wood'); for (const x of [0.38, 0.7, 1.06, 1.38]) p.box(0.025, 0.17, 0.025, x, G + 0.5, 0.72); p.box(1.04, 0.022, 0.022, 0.88, G + 0.66, 0.72).box(0.022, 0.022, 0.7, 1.39, G + 0.66, 0.38); p.col('slate'); stick(p, [0.42, G, 0.66], [1.34, G + 0.44, 0.66], 0.025); });
    p.col('navy'); for (const z of [0.2, 0.8]) p.box(0.06, 0.55, 0.05, 0.9, G + 0.5, z - 0.02);
  }),
  part('ladle', [0.9, 1.02, 0.48], p => p.at(0.9, 1.02, 0.48, () => {
    p.col('greyD').stack(10, [[0.17, -0.26], [0.25, 0.13]]);
    p.col('slate').stack(10, [[0.27, 0.09], [0.27, 0.15]]);
    p.lit(() => { p.col('gold', 2).drum(10, 0.2, 0.2, 0.02, 0, 0.14); p.col('brick', 1.8).drum(8, 0.09, 0.09, 0.012, 0.03, 0.158, 0.02); });
    p.col('navy').tubeZ(8, 0.05, 0.05, -0.31, 0.31, 0);
  }, 0, -0.45), { move: MOVE.rockZ }),
  part('ingots', [0.75, G, -0.5], p => { p.col('steel'); for (let i = 0; i < 3; i++) p.box(0.6 - i * 0.08, 0.075, 0.13, 0.78, G + i * 0.082, -0.45 + i * 0.03); p.col('navy'); p.fine(() => cord(p, [[0.3, G + 0.12, -0.3], [0.3, G + 0.12, 0.05]], 0.07)); }),
  ...(v ? [part('yard-goods', [v === 1 ? 1.3 : -0.3, G, 0.7], p => { if (v === 1) { crate(p, 1.24, G, -0.14, 0.2, 'board', 'woodD', 0.14); crate(p, 1.3, G, -0.72, 0.18, 'liner', 'woodD', -0.2); } else for (const x of [-0.44, -0.2]) { p.col('ink').drum(8, 0.1, 0.1, 0.25, x, G, 0.66); p.col('brass').drum(8, 0.107, 0.107, 0.035, x, G + 0.11, 0.66); } })] : []),
];

/** A cream workshop with a giant armchair rocking on its roof. */
const furnitureworks = (v: number): Model => {
  /** The chair's two colours. */
  const [body, seat]: [Colour, Colour] = v === 1 ? ['leafD', 'leaf'] : v === 2 ? ['brick', 'rust'] : ['brass', 'gold'];
  return [
  lot(2, 2),
  part('workshop', [0, G, -0.15], p => {
    shell(p, 1.36, 0.72, 1.0, 0.42, 'cream', 'brick', ['plaster', true], undefined, -0.02, -0.18);
    doorway(p, -0.08, 0.325, 'board', 0.2, 0.4);
    p.col('ink').box(0.34, 0.42, 0.015, 0.42, G, 0.322);
    p.col('liner').box(0.22, 0.2, 0.03, 0.42, G, 0.33);
    for (const x of [-0.5]) win(p, x, G + 0.22, 0.325, 0.22, 0.22, 0, 'brass');
    for (const z of [-0.42, -0.02]) win(p, -0.705, G + 0.26, z, 0.17, 0.2, -Math.PI / 2, 'brass');
  }),
  part('canopy', [0.42, G + 0.55, 0.325], p => p.col('board').surf('boards', true).loft([[[0.2, G + 0.55, 0.3], [0.66, G + 0.55, 0.3], [0.66, G + 0.45, 0.52], [0.2, G + 0.45, 0.52]], [[0.2, G + 0.58, 0.3], [0.66, G + 0.58, 0.3], [0.66, G + 0.48, 0.52], [0.2, G + 0.48, 0.52]]])),
  part('armchair', [0, 1.16, -0.18], p => p.at(0.02, 1.13, -0.14, () => {
    p.col('wood'); for (const x of [-0.24, 0.24]) for (const z of [-0.14, 0.17]) p.box(0.06, 0.13, 0.06, x, 0, z);
    p.col(body).box(0.6, 0.15, 0.44, 0, 0.11);
    p.col(seat).box(0.4, 0.09, 0.34, 0, 0.26, 0.05);
    p.col(body); flat(p, [[-0.23, 0.26], [0.23, 0.26], [0.26, 0.7], [0.16, 0.82], [-0.16, 0.82], [-0.26, 0.7]], -0.17, 0.11);
    p.col(seat); flat(p, [[-0.17, 0.34], [0.17, 0.34], [0.19, 0.66], [0.12, 0.74], [-0.12, 0.74], [-0.19, 0.66]], -0.105, 0.03);
    for (const s of [-1, 1]) { p.col(body).box(0.11, 0.2, 0.42, s * 0.28, 0.26, 0.01); p.col(seat).tubeZ(8, 0.075, 0.075, -0.19, 0.24, 0.47, s * 0.29); }
  }, 0.3), { move: MOVE.rockX }),
  part('timber', [-0.55, G, 0.65], p => p.fine(() => { for (let i = 0; i < 3; i++) p.col(i % 2 ? 'board' : 'liner').box(0.55, 0.05, 0.26, -0.52, G + i * 0.056, 0.66); })),
  ...(v === 1 ? [part('crate', [0.7, G, 0.66], p => { crate(p, 0.68, G, 0.66, 0.22, 'board', 'woodD', 0.2); })]
    : v === 2 ? [part('stool', [0.68, G, 0.66], p => { p.col('wood'); for (const x of [0.6, 0.76]) for (const z of [0.58, 0.74]) p.box(0.035, 0.2, 0.035, x, G, z); p.col('liner').box(0.23, 0.045, 0.23, 0.68, G + 0.2, 0.66); })] : []),
  ];
};

/** A navy workshop whose giant hammer taps an anvil on its roof. */
const toolworks = (v: number): Model => [
  lot(2, 2),
  part('workshop', [0, G, -0.15], p => {
    shell(p, 1.34, 0.7, 1.04, 0.4, v === 1 ? 'teal' : v === 2 ? 'slate' : 'navy', 'brick', ['plaster', true], undefined, -0.04, -0.2);
    p.col('bone').box(1.36, 0.09, 1.06, -0.04, G, -0.2);
    for (const x of [-0.5, -0.19]) win(p, x, G + 0.24, 0.325, 0.18, 0.18);
    for (const z of [-0.42, -0.02]) win(p, -0.715, G + 0.24, z, 0.18, 0.18, -Math.PI / 2);
    p.col('ink').box(0.42, 0.5, 0.015, 0.34, G, 0.322);
    p.col('bone'); for (const x of [0.11, 0.57]) p.box(0.04, 0.52, 0.05, x, G, 0.33);
  }),
  part('shutter', [0.34, G + 0.52, 0.34], p => { p.col('grey').surf('corrugated', true).box(0.5, 0.17, 0.05, 0.34, G + 0.42, 0.34); }),
  part('anvil', [0.34, 1.0, 0.3], p => {
    p.col('wood').box(0.3, 0.2, 0.26, 0.34, 0.82, 0.24);
    p.col('slate').box(0.2, 0.05, 0.2, 0.34, 1.02, 0.28).box(0.11, 0.07, 0.11, 0.34, 1.07, 0.28).box(0.32, 0.08, 0.17, 0.33, 1.13, 0.28);
    p.col('slate'); flat(p, [[0.49, 1.14], [0.62, 1.19], [0.49, 1.21]], 0.28, 0.1);
  }),
  part('post', [-0.38, 0.9, 0.28], p => { p.col('navy').box(0.11, 0.6, 0.11, -0.42, 0.85, 0.28); }),
  part('hammer', [-0.42, 1.44, 0.28], p => {
    p.col('brass'); stick(p, [-0.52, 1.44, 0.3], [0.3, 1.52, 0.3], 0.1, 0.085);
    p.col('wood'); stick(p, [-0.54, 1.437, 0.3], [-0.3, 1.46, 0.3], 0.115, 0.1);
    p.col('steel').box(0.17, 0.34, 0.2, 0.36, 1.32, 0.3);
    p.col('greyD').box(0.19, 0.06, 0.22, 0.36, 1.3, 0.3);
    p.col('steel'); flat(p, [[0.3, 1.66], [0.44, 1.66], [0.2, 1.76], [0.18, 1.73]], 0.3, 0.09);
  }, { move: MOVE.rockZ }),
  part('crates', [v === 1 ? -0.5 : 0.6, G, 0.6], p => p.at(v === 1 ? -0.98 : 0, 0, v === 1 ? 0.06 : 0, () => { crate(p, 0.42, G, 0.58, 0.19, 'board', 'woodD', 0.1); crate(p, 0.63, G, 0.56, 0.19, 'liner', 'woodD', -0.15); if (v !== 2) p.fine(() => crate(p, 0.52, G + 0.19, 0.57, 0.17, 'board', 'woodD', 0.25)); })),
  ...(v === 2 ? [part('barrel', [-0.55, G, 0.62], p => { p.col('wood').drum(10, 0.11, 0.11, 0.27, -0.55, G, 0.62); p.col('ink').drum(10, 0.117, 0.117, 0.035, -0.55, G + 0.12, 0.62); })] : []),
];

/** A nodding pump on a lattice post, with its horse's head over the well. */
const derrick = (v: number): Model => [
  lot(2, 2),
  part('skid', [0.1, G, 0], p => { p.col('slate').box(1.36, 0.07, 0.5, 0.18, G, 0); }),
  part('samson-post', [0, G, 0], p => {
    p.col('wood');
    const at = (x: number, z: number, t: number): V => [x * (0.3 - 0.22 * t), G + 0.07 + 1.04 * t, z * (0.22 - 0.15 * t)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) stick(p, at(x, z, 0), at(x, z, 1), 0.06);
    for (const t of [0.4, 0.74]) for (const s of [-1, 1]) { stick(p, at(-1, s, t), at(1, s, t), 0.034); stick(p, at(s, -1, t), at(s, 1, t), 0.034); }
    p.fine(() => { p.col('woodD'); for (const [a, b] of [[0, 0.4], [0.4, 0.74]]) for (const s of [-1, 1]) stick(p, at(-s, 1, a), at(s, 1, b), 0.022); });
    p.col('slate').box(0.22, 0.07, 0.24, 0, G + 1.1);
  }),
  part('walking-beam', [0, 1.24, 0], p => {
    p.col('greyD').box(1.34, 0.11, 0.13, -0.04, 1.2);
    p.col('slate').tubeZ(8, 0.06, 0.06, -0.14, 0.14, 1.23);
    p.col('wood'); flat(p, [[-0.66, 0.92], [-0.84, 1.0], [-0.9, 1.22], [-0.84, 1.44], [-0.66, 1.52], [-0.6, 1.3], [-0.6, 1.14]], 0, 0.15);
    p.col('wood'); for (const z of [-0.12, 0.12]) stick(p, [0.56, 1.22, z], [0.6, 0.66, z], 0.045);
  }, { move: MOVE.rockZ }),
  part('gearbox', [0.62, G, 0], p => {
    p.col(v === 1 ? 'brick' : v === 2 ? 'teal' : 'rust').box(0.36, 0.36, 0.3, 0.66, G + 0.07, 0);
    p.col('wood').tubeZ(10, 0.19, 0.19, -0.2, -0.16, G + 0.45, 0.6).tubeZ(10, 0.19, 0.19, 0.16, 0.2, G + 0.45, 0.6);
    p.col('ink').tubeZ(8, 0.05, 0.05, -0.23, 0.23, G + 0.45, 0.6);
  }),
  part('polish-rod', [-0.82, 1.0, 0], p => { p.col('ink').box(0.018, 0.82, 0.018, -0.82, 0.22, 0); p.col('steel').box(0.09, 0.05, 0.09, -0.82, 0.5); }),
  part('wellhead', [-0.82, G, 0], p => { p.col('slate').box(0.22, 0.05, 0.2, -0.82, G).box(0.09, 0.22, 0.09, -0.82, G); p.col('greyD'); cord(p, [[-0.82, G + 0.14, 0], [-0.82, G + 0.14, 0.4], [-0.5, G + 0.14, 0.52], [-0.5, G, 0.52]], 0.055); }),
  part('barrels', [v === 1 ? 0.4 : -0.3, G, 0.66], p => { for (const [x, z] of v === 1 ? [[0.34, 0.66], [0.62, 0.62], [0.5, -0.62]] : v === 2 ? [[-0.24, 0.66], [0.04, 0.7], [-0.1, -0.66]] : [[-0.24, 0.66], [0.04, 0.7]]) { p.col('ink').drum(10, 0.12, 0.12, 0.3, x, G, z); p.col(v === 2 ? 'bone' : 'brass').drum(10, 0.127, 0.127, 0.045, x, G + 0.13, z); } }),
];

/** Paper tubes of several heights, joined by pipes, with a flame on its stack. */
const refinery = (v: number): Model => {
  const tank = (p: Paper, x: number, z: number, r: number, h: number, c: Colour, deck: number) => {
    p.use('kraft').col(c).drum(10, r, r, h, x, G, z).use('paper');
    p.col(c).drum(10, r, r * 0.45, r * 0.55, x, G + h, z);
    p.col('greyD').drum(10, r + 0.012, r + 0.012, 0.05, x, G + h - 0.14, z);
    p.col('slate').drum(10, r + 0.07, r + 0.07, 0.035, x, G + h * deck, z);
    p.fine(() => { p.col('slate'); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.box(0.018, 0.11, 0.018, x + Math.cos(a) * (r + 0.055), G + h * deck + 0.03, z + Math.sin(a) * (r + 0.055)); } });
  };
  const pipe = (p: Paper, pts: V[], w = 0.065) => { p.col('grey'); cord(p, pts, w); p.fine(() => { p.col('greyD'); for (const [x, y, z] of pts.slice(1, -1)) p.box(w * 1.35, w * 1.35, w * 1.35, x, y - w * 0.67, z); }); };
  return [
    lot(3, 2),
    part('columns', [-0.4, G, -0.45], p => { tank(p, -1.0, -0.34, 0.24, 1.42, 'grey', 0.62); tank(p, -0.4, -0.5, 0.22, 1.72, 'greyD', 0.7); tank(p, 0.3, -0.34, 0.3, 1.02, v === 2 ? 'bone' : 'cream', 0.55); }),
    part('small-tanks', [-0.3, G, 0.3], p => { tank(p, -1.12, 0.34, 0.17, 0.72, 'grey', 0.8); tank(p, -0.5, 0.3, 0.24, 0.94, v === 1 ? 'teal' : v === 2 ? 'rust' : 'navy', 0.6); }),
    part('pipes', [0, 0.5, 0], p => {
      pipe(p, [[-0.4, 2.0, -0.5], [-0.4, 2.14, -0.5], [-0.1, 2.14, -0.42], [0.06, 1.2, -0.38]]);
      pipe(p, [[-1.0, 1.58, -0.34], [-1.0, 1.72, -0.34], [-0.66, 1.72, -0.42], [-0.6, 1.2, -0.48]]);
      pipe(p, [[-0.5, 1.12, 0.3], [-0.5, 1.26, 0.3], [-0.16, 1.26, 0.22], [-0.16, 0.3, 0.22]]);
      pipe(p, [[0.3, 0.3, -0.06], [0.3, 0.3, 0.45], [1.1, 0.3, 0.45], [1.1, G, 0.45]], 0.11);
      pipe(p, [[-1.12, 0.45, 0.5], [-1.12, 0.3, 0.66], [-0.2, 0.3, 0.66], [-0.2, G, 0.66]]);
    }),
    // Up one of the small tanks, or the front column.
    part('ladder', v === 1 ? [-1.12, G, 0.53] : v === 2 ? [0.3, G, -0.02] : [-0.5, G, 0.56], p => p.fine(() => {
      const [x, z, h] = v === 1 ? [-1.12, 0.535, 0.62] : v === 2 ? [0.3, -0.02, 0.9] : [-0.5, 0.565, 0.68];
      p.col('steel'); for (const s of [-0.07, 0.07]) p.box(0.018, h, 0.018, x + s, G, z); for (let i = 1; i < h / 0.082; i++) p.box(0.14, 0.014, 0.014, x, G + i * 0.082, z);
    })),
    part('flare-stack', [0.98, G, -0.45], p => { p.col('navy').drum(10, 0.17, 0.17, 0.42, 0.98, G, -0.45); p.col('grey').drum(8, 0.055, 0.045, 1.14, 0.98, G + 0.42, -0.45); p.col('greyD').drum(8, 0.075, 0.075, 0.07, 0.98, G + 1.52, -0.45); }),
    part('flame', [0.98, 1.68, -0.45], p => p.lit(() => { p.col('brick', 1.9).stack(6, [[0.05, 0], [0.11, 0.12], [0.0, 0.38]], 0.98, 1.64, -0.45); p.col('gold', 2.2).stack(6, [[0.04, 0], [0.066, 0.09], [0.0, 0.24]], 0.98, 1.66, -0.4); }), { move: MOVE.bob }),
  ];
};

/** A long shed under an arched red roof, with a giant cog turning over its doors. */
const engineworks = (v: number): Model => {
  /** The end of the shed: walls with a shallow barrel over them. */
  const arch = (r: number, h: number, rise: number): [number, number][] => [[-r, G], [r, G], ...Array.from({ length: 7 }, (_, i) => { const a = (Math.PI * i) / 6; return [r * Math.cos(a), G + h + rise * Math.sin(a)] as [number, number]; })];
  const cog = (p: Paper, x: number, y: number, z: number, r: number) => {
    p.col('brass');
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2; stick(p, [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z], [x + Math.cos(b) * r * 0.8, y + Math.sin(b) * r * 0.8, z], r * 0.3, 0.08); p.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z, () => p.box(r * 0.2, r * 0.24, 0.07, 0, -r * 0.12), 0, a); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI, c = Math.cos(a) * r * 0.78, s = Math.sin(a) * r * 0.78; stick(p, [x - c, y - s, z], [x + c, y + s, z], r * 0.15, 0.05); }
    p.col('wood').tubeZ(8, r * 0.24, r * 0.24, z - 0.05, z + 0.07, y, x);
  };
  return [
    lot(3, 2),
    part('shed', [-0.15, G, -0.1], p => p.at(-0.18, 0, -0.1, () => {
      p.col('cream').surf('plaster', true).sideways(arch(0.94, 0.66, 0.5), -0.68, 0.68);
      p.col('brick').box(1.9, 0.13, 1.38, 0, G, 0);
      for (const z of [-0.4, 0, 0.4]) for (const s of [-1, 1]) win(p, s * 0.945, G + 0.27, z, 0.19, 0.3, (s * Math.PI) / 2, 'wood');
      for (const x of [-0.66, 0.66]) win(p, x, G + 0.27, 0.69, 0.19, 0.3, 0, 'wood');
    })),
    part('roof', [-0.18, 1.2, -0.1], p => p.at(-0.18, 0, -0.1, () => {
      p.col(v === 1 ? 'teal' : v === 2 ? 'slate' : 'brick').surf('corrugated', true);
      const rim = (r: number, rise: number, i: number): [number, number] => { const a = (Math.PI * i) / 6; return [r * Math.cos(a), G + 0.65 + rise * Math.sin(a)]; };
      for (let i = 0; i < 6; i++) p.sideways([rim(1.01, 0.56, i), rim(1.01, 0.56, i + 1), rim(0.94, 0.5, i + 1), rim(0.94, 0.5, i)], -0.75, 0.74);
    })),
    part('doorway', [-0.18, G, 0.6], p => { p.col('ink').box(0.74, 0.62, 0.02, -0.18, G, 0.582); p.col('slate').box(0.96, 0.055, 0.07, -0.18, G + 0.63, 0.6); p.col('greyD').box(0.3, 0.24, 0.04, -0.18, G, 0.59); }),
    part('door-left', [-0.55, G, 0.62], p => shedDoor(p, -0.55, v === 2 ? 'board' : 'bone')),
    part('door-right', [0.19, G, 0.62], p => shedDoor(p, 0.19, v === 2 ? 'board' : 'bone')),
    part('cog', [0.32, 1.06, 0.7], p => cog(p, 0.32, 1.06, 0.69, 0.34), { move: MOVE.spinZ }),
    part('yard-goods', [1.15, G, 0.3], p => { if (v === 1) { for (const z of [0.4, 0.16]) { p.col('ink').drum(8, 0.1, 0.1, 0.26, 1.14, G, z); p.col('brass').drum(8, 0.107, 0.107, 0.035, 1.14, G + 0.12, z); } } else crate(p, 1.12, G, 0.36, 0.22, 'board', 'woodD', 0.12); crate(p, 1.18, G, v === 2 ? 0.08 : -0.1, 0.24, 'liner', 'woodD', -0.08); if (v === 2) p.fine(() => crate(p, 1.16, G + 0.24, 0.1, 0.18, 'board', 'woodD', 0.3)); p.fine(() => { p.col('steel'); for (let i = 0; i < 3; i++) p.box(0.1, 0.05, 0.6, 1.06 + i * 0.12, G, -0.55); }); }),
  ];
};
const shedDoor = (p: Paper, x: number, c: Colour) => {
  p.col(c).surf('planking', true).box(0.28, 0.61, 0.035, x, G, 0.71);
  p.fine(() => { p.col('wood'); for (const y of [0.02, 0.55]) p.box(0.28, 0.03, 0.012, x, G + y, 0.733); stick(p, [x - 0.12, G + 0.05, 0.733], [x + 0.12, G + 0.55, 0.733], 0.028, 0.01); });
};

/** A wide cooling tower, a flat-roofed hall with a turning fan, and a tall red chimney. */
const powerstation = (v: number): Model => [
  lot(3, 2),
  part('cooling-tower', [-0.62, G, -0.05], p => {
    p.col('cream').stack(14, [[0.7, 0], [0.58, 0.4], [0.5, 0.95], [0.51, 1.3], [0.58, 1.62]], -0.62, G + 0.14, -0.05);
    p.col('slate'); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, b = ((i + 1) / 14) * Math.PI * 2; stick(p, [-0.62 + Math.cos(a) * 0.72, G, -0.05 + Math.sin(a) * 0.72], [-0.62 + Math.cos(b) * 0.69, G + 0.16, -0.05 + Math.sin(b) * 0.69], 0.04); p.fine(() => stick(p, [-0.62 + Math.cos(b) * 0.72, G, -0.05 + Math.sin(b) * 0.72], [-0.62 + Math.cos(a) * 0.69, G + 0.16, -0.05 + Math.sin(a) * 0.69], 0.04)); }
    p.col('ink').drum(14, 0.54, 0.54, 0.012, -0.62, G + 1.76, -0.05);
  }),
  part('hall', [0.7, G, -0.1], p => {
    p.col(v === 1 ? 'liner' : v === 2 ? 'bone' : 'cream').box(0.92, 0.72, 0.86, 0.74, G, -0.2);
    p.col('grey').box(0.98, 0.07, 0.92, 0.74, G + 0.72, -0.2);
    p.col(v === 1 ? 'brick' : 'bone').box(0.56, 0.4, 0.4, 0.56, G, 0.42); p.col('grey').box(0.62, 0.055, 0.46, 0.56, G + 0.4, 0.42);
    for (const x of [0.4, 0.6, 0.8, 1.0]) win(p, x, G + 0.52, 0.235, 0.1, 0.11);
    for (const x of [0.41, 0.56, 0.71]) win(p, x, G + 0.19, 0.625, 0.09, 0.11);
    for (const z of [-0.42, -0.2, 0.02]) win(p, 1.205, G + 0.46, z, 0.11, 0.13, Math.PI / 2);
    p.fine(() => { p.col('grey').box(0.22, 0.09, 0.2, 0.55, G + 0.79, -0.3).box(0.16, 0.07, 0.16, 1.02, G + 0.79, 0.02); });
  }),
  part('chimney', [1.02, G, -0.45], p => chimney(p, 1.02, -0.48, G + 0.72, 1.06, 0.095, v === 2 ? 'greyD' : 'brick', v === 2 ? 'brick' : 'cream')),
  part('fan', [1.02, 0.34, 0.25], p => {
    p.col('steel').tubeZ(10, 0.2, 0.2, 0.22, 0.26, 0.34, 1.02);
    p.col('cyan', 1.8).box(0.34, 0.055, 0.035, 1.02, 0.313, 0.28).box(0.055, 0.34, 0.035, 1.02, 0.17, 0.28);
  }, { move: MOVE.spinZ }),
  part('pipes', [0.1, G, 0.6], p => { p.col('grey'); cord(p, [[-0.05, G, 0.6], [-0.05, G + 0.22, 0.6], [0.22, G + 0.22, 0.56], [0.22, G + 0.22, 0.35]], 0.08); }),
];

export const TOWN: Record<BuildingId, (v: number) => Model> = { houses, cottage: newHouse, quarry: ironmine, goldmine: ironmine, silkfarm: newHouse, crystalcave: ironmine, tenement: newHouse, emporium: newHouse, terrace: newHouse, shop: newHouse, inn: newHouse, townhouse: newHouse, chapel: newHouse, townhall: newHouse, garden: newHouse, post, farm, mill, bakery, sawmill, forester, coalpit, ironmine, steelworks, furnitureworks, toolworks, derrick, refinery, engineworks, powerstation };

// ---- The platform

/** The island between a town's tracks. Goods are stacked down the middle of it, so that's left clear. */
export const platform = (length: number, v = 0): Model => {
  const mid = length / 2, w = Math.min(length - 0.6, 5), x0 = mid - w / 2;
  const posts = [x0 + 0.2, mid, x0 + w - 0.2];
  return [
    part('deck', [mid, 0, 0], p => {
      p.use('kraft').col('board').box(length + 0.7, 0.14, 1.1, mid, 0, 0).use('paper');
      p.col('liner').surf('boards', true).box(length + 0.72, 0.025, 1.12, mid, 0.135, 0);
      p.fine(() => { p.col('bone'); for (const s of [-1, 1]) p.box(length + 0.68, 0.008, 0.035, mid, 0.158, s * 0.52); p.col('wood'); for (let x = -0.3; x <= length + 0.3; x += 0.5) for (const s of [-1, 1]) p.box(0.035, 0.13, 0.015, x, 0, s * 0.558); });
    }),
    part('posts', [mid, 0.16, 0], p => {
      p.col('wood'); for (const x of posts) p.box(0.065, 0.84, 0.065, x, 0.16, 0);
      p.box(w, 0.045, 0.045, mid, 0.97, 0);
      p.fine(() => { p.col('wood'); for (const x of posts) for (const s of [-1, 1]) { stick(p, [x, 0.76, 0], [x + s * 0.2, 0.98, 0], 0.035); stick(p, [x, 0.78, 0], [x, 0.99, s * 0.24], 0.035); } });
    }),
    part('canopy', [mid, 1.1, 0], p => {
      const n = Math.round(w / 0.36) | 1, step = w / n;
      for (let i = 0; i < n; i++) {
        p.col(i % 2 ? 'bone' : v === 1 ? 'leafD' : v === 2 ? 'navy' : 'brick');
        const a = x0 + i * step, b = a + step;
        for (const s of [-1, 1]) {
          p.endways([[0, 1.16], [0, 1.12], [s * 0.44, 0.97], [s * 0.44, 1.01]], a, b);
          // The scalloped edge that hangs from it.
          p.face([[a, 0.99, s * 0.445], [b, 0.99, s * 0.445], [b, 0.94, s * 0.445], [b - step * 0.25, 0.895, s * 0.445], [a + step * 0.25, 0.895, s * 0.445], [a, 0.94, s * 0.445]], [a + step / 2, 0.95, 0]);
        }
      }
    }),
    part('benches', [mid, 0.16, 0], p => p.fine(() => {
      for (const x of [(posts[0] + posts[1]) / 2, (posts[1] + posts[2]) / 2]) for (const s of [-1, 1]) {
        p.col('woodD'); for (const e of [-0.17, 0.17]) p.box(0.035, 0.1, 0.12, x + e, 0.16, s * 0.37);
        p.col('wood').box(0.44, 0.028, 0.14, x, 0.26, s * 0.38).box(0.44, 0.09, 0.025, x, 0.33, s * 0.31);
      }
    })),
    part('signs', [mid, 0.6, 0], p => p.fine(() => {
      for (const x of [x0 - 0.08, x0 + w + 0.08]) { p.col('wood').box(0.035, 0.4, 0.035, x, 0.16, -0.34).box(0.035, 0.4, 0.035, x, 0.16, 0.34); p.col('liner').box(0.035, 0.22, 0.76, x, 0.48, 0); p.col('bone').box(0.045, 0.15, 0.64, x, 0.515, 0); }
    })),
    // A lamp at each end.
    ...[-0.22, length + 0.22].map((x, i) => part(`lamp-${i + 1}`, [x, 0.16, 0], p => { p.col('navy').box(0.05, 0.62, 0.05, x, 0.16, 0); p.lit(() => p.col('bone').box(0.11, 0.12, 0.11, x, 0.78, 0)); p.col('navy').box(0.16, 0.035, 0.16, x, 0.9, 0); })),
  ];
};
