/** The recipe for everything made of card. Vehicles look along +x and are one square long. Buildings look along +z. */
import type { BuildingId, EngineId, GoodId, WagonId } from '../../sim/data.ts';
import { MOVE, type Colour, type Paper, type Skinned } from './paper.ts';

export type Recipe = (p: Paper) => void;
/** Top of the rails above the ground the track lies on. */
export const RAIL = 0.13;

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

/** Strings of little flags over a town that has plenty of everything. */
export const BUNTING = (length: number): Recipe => p => {
  const n = Math.round(length * 2.2);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; p.at(length * t, 1.36 - Math.sin(((t * 2) % 1) * Math.PI) * 0.18, s * 0.46, () => p.col((['brass', 'brick', 'bone', 'teal'] as const)[i % 4]).loft([[[-0.13, 0, 0], [0.13, 0, 0], [0, -0.22, 0]], [[-0.13, 0, 0.012], [0.13, 0, 0.012], [0, -0.22, 0.012]]])); }
  for (const x of [0, length / 2, length]) for (const s of [-1, 1]) p.col('wood').box(0.04, 1.4, 0.04, x, 0, s * 0.46);
};

// ---- Signs, markers and odds and ends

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
export const DECOR_MODELS: Record<'ferns' | 'reeds', Recipe> = {
  ferns: p => { bed(p); for (const [x, z, s] of [[-0.14, 0.04, 1], [0.15, -0.08, 0.8], [0.05, 0.17, 0.65]]) p.col('grass').stack(5, [[0.03, 0], [0.15 * s, 0.14 * s], [0.02, 0.34 * s]], x, 0.09, z); },
  reeds: p => { bed(p); for (const [x, z, h] of [[-0.12, 0, 0.55], [0.06, -0.12, 0.42], [0.13, 0.1, 0.5]]) p.col('grass').box(0.025, h, 0.025, x, 0.08, z).col('rust').box(0.055, 0.14, 0.055, x, h + 0.04, z); },
};
