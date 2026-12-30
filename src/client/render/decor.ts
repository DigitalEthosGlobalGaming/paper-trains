/**
 * The decorations from the second set of concept art, made of named parts like the ones in crafted.ts, and the light
 * that decorations give after dark. Some stand on more than one square: a model is centred on its squares, with its
 * width along x.
 */
import type { DecorId } from '../../sim/data.ts';
import { cord, flat, stick, type Model, type Part } from './crafted.ts';
import { MOVE, type Colour, type Paper } from './paper.ts';

type V = [number, number, number];
const TAU = Math.PI * 2;
const box = (name: string, draw: (p: Paper) => void, pivot: V = [0, 0, 0], move?: number): Part => ({ name, pivot, draw, move });
const plate = (w: number, d: number): Part => box('base', p => { p.use('kraft').col('bed').box(w, 0.03, d).use('paper'); });
const ring = (k: number, r: number, y: number, x = 0, z = 0): V[] => Array.from({ length: k }, (_, i) => { const a = ((i + 0.5) / k) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; });

// ---- The street lantern

/** A wooden post with a navy foot, and a lantern hanging from each arm. */
const lantern = (v: number): Model => {
  const iron: Colour = v === 2 ? '#3f5a48' : 'navy';
  return [
    plate(0.7, 0.5),
    box('foot', p => { p.col(iron).box(0.17, 0.07, 0.17, 0, 0.03).box(0.12, 0.26, 0.12, 0, 0.1, 0, 0.85); p.col('wood').box(0.13, 0.03, 0.13, 0, 0.36); }),
    box('post', p => { p.col('wood').box(0.07, 0.82, 0.07, 0, 0.38); p.col(iron).box(0.09, 0.04, 0.09, 0, 1.2).stack(4, [[0.06, 1.23], [0.002, 1.34]]); }),
    box('arms', p => { p.col(iron).box(0.54, 0.035, 0.035, 0, 1.11); p.fine(() => { for (const s of [-1, 1]) stick(p, [s * 0.03, 0.96, 0], [s * 0.18, 1.11, 0], 0.022); }); }),
    ...[-1, 1].map(s => box(s < 0 ? 'lantern-left' : 'lantern-right', p => {
      const x = s * 0.25, y = v === 1 && s > 0 ? 0.8 : 0.86;
      p.col('ink').box(0.012, 1.11 - y - 0.19, 0.012, x, y + 0.19);
      p.lit(() => p.col('#ffd070').stack(4, [[0.065, y], [0.092, y + 0.14]], x, 0, 0));
      p.col(iron).stack(4, [[0.05, y - 0.03], [0.07, y]], x, 0, 0).stack(4, [[0.125, y + 0.14], [0.02, y + 0.21]], x, 0, 0);
    })),
  ];
};

// ---- The lantern string

const PAPER_LANTERNS: Colour[][] = [['#c2503a', '#e0a23a', '#efe3c4', '#c2503a', '#efe3c4'], ['#e0a23a', '#c2503a', '#e0a23a', '#c2503a', '#e0a23a'], ['#efe3c4', '#5c7b8a', '#e0a23a', '#c2503a', '#efe3c4']];
/** Two posts with a sagging cord of round paper lanterns between them, over three squares. */
const lanterns = (v: number): Model => {
  const at = (t: number): V => [-1.25 + 2.5 * t, 0.86 + 0.2 * t - Math.sin(t * Math.PI) * 0.17, 0];
  return [
    plate(0.4, 0.4),
    box('posts', p => {
      p.use('kraft').col('bed').box(0.4, 0.03, 0.4, -1.25).box(0.4, 0.03, 0.4, 1.25).use('paper');
      p.col('wood').box(0.07, 0.92, 0.07, -1.25, 0.03).box(0.07, 1.12, 0.07, 1.25, 0.03);
      p.col('woodD').box(0.09, 0.05, 0.09, -1.25, 0.9).box(0.09, 0.05, 0.09, 1.25, 1.1);
    }),
    box('cord', p => { p.col('liner'); cord(p, Array.from({ length: 13 }, (_, i) => at(i / 12)), 0.014); }),
    box('lanterns', p => PAPER_LANTERNS[v].forEach((c, i) => {
      const [x, y] = at((i + 1) / 6), r = 0.1 - (i % 2) * 0.01;
      p.col('ink').box(0.01, 0.05, 0.01, x, y - 0.05).box(0.08, 0.022, 0.08, x, y - 0.07);
      p.lit(() => p.col(c).stack(8, [[r * 0.45, y - 0.07 - r * 1.8], [r, y - 0.07 - r * 1.3], [r, y - 0.07 - r * 0.6], [r * 0.45, y - 0.07]], x, 0, 0));
      p.col('ink').box(0.07, 0.02, 0.07, x, y - 0.09 - r * 1.8);
    })),
  ];
};

// ---- The campfire

const flame = (p: Paper, x: number, z: number, w: number, h: number, c: Colour, yaw: number) => p.at(x, 0.07, z, () => p.lit(() => p.col(c).sideways([[-w, 0], [w, 0], [w * 1.15, h * 0.35], [w * 0.35, h * 0.62], [w * 0.45, h], [-w * 0.3, h * 0.6], [-w * 1.1, h * 0.36]], -0.008, 0.008)), yaw);
/** Logs stacked in a ring of stones, with flames of card that leap. */
const campfire = (v: number): Model => [
  plate(0.86, 0.86),
  box('stones', p => {
    const n = 9 + v;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + v, s = 0.065 + ((i * 7 + v) % 3) * 0.008; p.at(Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3, () => p.col(i % 3 ? 'grey' : 'greyD').stack(5, [[s, 0], [s * 0.9, s * 0.7], [s * 0.3, s * 1.1]]), i * 1.7); }
  }),
  box('logs', p => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + v * 0.6; p.col(i % 2 ? 'wood' : 'woodD'); stick(p, [Math.cos(a) * 0.24, 0.06, Math.sin(a) * 0.24], [-Math.cos(a) * 0.04, 0.17, -Math.sin(a) * 0.04], 0.065); } }),
  box('flames', p => {
    for (let i = 0; i < 3; i++) flame(p, 0, 0, 0.13, 0.5 - i * 0.03, '#c9502c', (i / 3) * Math.PI + v);
    for (let i = 0; i < 3; i++) flame(p, 0, 0, 0.085, 0.36, '#e88a2e', (i / 3) * Math.PI + 0.5 + v);
    for (let i = 0; i < 2; i++) flame(p, 0, 0, 0.05, 0.22, '#ffd35a', (i / 2) * Math.PI + 0.2);
  }, [0, 0.07, 0], MOVE.pulse + 0.2),
];

// ---- The market stall

const AWNINGS: [Colour, Colour][] = [['brick', 'bone'], ['#3f5a48', 'bone'], ['navy', 'cream']];
/** A little wooden stall under a striped awning, with a lit window and a lantern on its counter. Two squares each way. */
const stall = (v: number): Model => {
  const [a, b] = AWNINGS[v];
  return [
    plate(1.8, 1.8),
    box('walls', p => {
      p.col('wood').surf('planking', true).box(1.2, 0.5, 0.1, 0, 0.03, 0.3).box(0.1, 1.15, 0.8, -0.55, 0.03, -0.1).box(0.1, 1.15, 0.8, 0.55, 0.03, -0.1).box(1.2, 1.15, 0.08, 0, 0.03, -0.5);
      p.col('bone').box(0.12, 1.15, 0.12, -0.55, 0.03, 0.31).box(0.12, 1.15, 0.12, 0.55, 0.03, 0.31);
    }),
    box('window', p => { p.lit(() => p.col('#ffcc6a').box(0.9, 0.5, 0.012, 0, 0.56, -0.455)); p.col('woodD').box(0.94, 0.05, 0.03, 0, 0.53, -0.45); for (const x of [-0.22, 0.22]) p.box(0.03, 0.52, 0.02, x, 0.56, -0.44); }),
    box('counter', p => { p.col('board').box(1.3, 0.06, 0.3, 0, 0.53, 0.38); }),
    box('goods', p => p.fine(() => { (['brick', 'gold', 'leaf', 'brass'] as Colour[]).forEach((c, i) => { const x = -0.45 + i * 0.22 + v * 0.02; for (let k = 0; k < 3; k++) p.col(c).stack(6, [[0.035, 0.59], [0.045, 0.63], [0.02, 0.67]], x + (k - 1) * 0.05, 0, 0.38 + (k % 2) * 0.06); }); })),
    box('lamp', p => { const x = v === 1 ? -0.46 : 0.46; p.lit(() => p.col('#ffd070').stack(4, [[0.05, 0.62], [0.075, 0.74]], x, 0, 0.4)); p.col('navy').stack(4, [[0.065, 0.59], [0.055, 0.62]], x, 0, 0.4).stack(4, [[0.1, 0.74], [0.015, 0.81]], x, 0, 0.4); }),
    box('awning', p => {
      const n = 9, w = 1.44 / n;
      for (let i = 0; i < n; i++) {
        const x0 = -0.72 + i * w, x1 = x0 + w;
        p.col(i % 2 ? b : a);
        p.endways([[-0.62, 1.34], [-0.62, 1.3], [0.62, 1.04], [0.62, 1.08]], x0, x1);
        p.face([[x0, 1.06, 0.62], [x1, 1.06, 0.62], [x1, 0.99, 0.63], [x1 - w * 0.25, 0.945, 0.63], [x0 + w * 0.25, 0.945, 0.63], [x0, 0.99, 0.63]], [(x0 + x1) / 2, 1, 0]);
      }
    }),
    // A couple of crates or barrels stacked beside it.
    box('stock', p => { const s = v === 2 ? 1 : -1; if (v === 1) p.col('wood').drum(10, 0.12, 0.12, 0.3, s * 0.74, 0.03, 0.5).col('woodD').drum(10, 0.128, 0.128, 0.035, s * 0.74, 0.16, 0.5); else p.use('kraft').col('board').box(0.22, 0.22, 0.22, s * 0.74, 0.03, 0.5).col('liner').box(0.16, 0.16, 0.16, s * 0.76, 0.25, 0.48).use('paper'); }),
  ];
};

// ---- The bench with a flower bed

const flower = (p: Paper, x: number, y: number, z: number, c: Colour, r = 0.045) => { p.col('#5f7f48').box(0.012, y - 0.12, 0.012, x, 0.12, z); p.col(c).stack(5, [[r * 0.3, y - 0.01], [r, y + 0.015], [r * 0.4, y + 0.02]], x, 0, z); p.fine(() => p.col('gold').stack(5, [[r * 0.3, y + 0.015], [r * 0.2, y + 0.035]], x, 0, z)); };
const PETALS: Colour[][] = [['#b4473a', '#e0b34e', '#efe3c4'], ['#8a60b6', '#efe3c4', '#a98ac8'], ['#d29a36', '#c9603f', '#efe3c4']];
/** An iron-ended bench beside a round stone bed of flowers, over two squares. */
const seat = (v: number): Model => {
  const s = v === 1 ? -1 : 1, iron: Colour = v === 2 ? '#3f5a48' : 'navy';
  return [
    plate(1.8, 0.8),
    box('ends', p => { p.col(iron); for (const e of [-0.34, 0.34]) { const x = -s * 0.36 + e; p.box(0.05, 0.22, 0.05, x, 0.03, 0.12).box(0.05, 0.54, 0.05, x, 0.03, -0.14).box(0.05, 0.04, 0.34, x, 0.22, -0.01).box(0.06, 0.035, 0.28, x, 0.37, 0.02).box(0.04, 0.14, 0.04, x, 0.24, 0.13); } }),
    box('slats', p => { p.col('#b9915f'); for (const z of [-0.07, 0.02, 0.11]) p.box(0.7, 0.028, 0.07, -s * 0.36, 0.25, z); for (const y of [0.34, 0.43, 0.52]) p.box(0.7, 0.065, 0.024, -s * 0.36, y, -0.145); }),
    box('bed', p => { p.col('#b8ab92').surf('brick', true).drum(9, 0.27, 0.27, 0.14, s * 0.52, 0.03, 0); p.col('woodD').drum(9, 0.22, 0.22, 0.012, s * 0.52, 0.17); }),
    box('flowers', p => {
      for (let i = 0; i < 11; i++) { const a = i * 2.4 + v, q = i < 4 ? 0.06 : 0.16, x = s * 0.52 + Math.cos(a) * q, z = Math.sin(a) * q; flower(p, x, 0.25 + (i < 4 ? 0.07 : 0) + (i % 3) * 0.015, z, PETALS[v][i % 3]); }
      p.fine(() => { for (let i = 0; i < 9; i++) { const a = i * 0.7; p.col('leafD').stack(4, [[0.045, 0.17], [0.004, 0.27]], s * 0.52 + Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18); } });
    }),
  ];
};

// ---- The well

/** A stone well under a tiled roof, with a bucket on its rope. */
const well = (v: number): Model => {
  const tiles: Colour = v === 1 ? 'navy' : v === 2 ? '#3f5a48' : 'brick';
  return [
    plate(0.86, 0.86),
    box('wall', p => {
      p.col('#b8ab92').surf('brick', true).loft([ring(10, 0.29, 0.03), ring(10, 0.29, 0.34), ring(10, 0.31, 0.34), ring(10, 0.31, 0.4)], false);
      p.col('#a89a80').lining([ring(10, 0.21, 0.1), ring(10, 0.21, 0.4)]);
      for (let i = 0; i < 10; i++) { const o = ring(10, 0.31, 0.4), n = ring(10, 0.21, 0.4); p.col('bone').face([o[i], o[(i + 1) % 10], n[(i + 1) % 10], n[i]], [0, 0, 0]); }
      p.col('teal').drum(10, 0.21, 0.21, 0.012, 0, 0.2);
    }),
    box('posts', p => { p.col('wood'); for (const x of [-0.27, 0.27]) p.box(0.055, 0.6, 0.055, x, 0.34); }),
    box('windlass', p => { p.col('wood').tubeX(8, 0.04, 0.04, -0.27, 0.27, 0.74); p.col('liner').tubeX(8, 0.055, 0.055, -0.08, 0.08, 0.74); p.col('woodD'); cord(p, [[0.3, 0.74, 0], [0.36, 0.74, 0], [0.36, 0.64, 0], [0.42, 0.64, 0]], 0.022); }),
    box('bucket', p => { const y = v === 2 ? 0.36 : 0.45; p.col('liner').box(0.012, 0.74 - y - 0.14, 0.012, 0, y + 0.14); p.col('wood').drum(8, 0.065, 0.085, 0.12, 0, y); p.col('woodD').drum(8, 0.088, 0.088, 0.02, 0, y + 0.08); p.fine(() => { p.col('steel'); cord(p, [[-0.075, y + 0.11, 0], [0, y + 0.16, 0], [0.075, y + 0.11, 0]], 0.012); }); }),
    box('roof', p => { p.col(tiles).surf('corrugated', true); for (const e of [-1, 1]) p.endways([[0, 1.16], [0, 1.1], [e * 0.34, 0.88], [e * 0.34, 0.94]], -0.4, 0.4); p.col('woodD').box(0.82, 0.035, 0.05, 0, 1.14); }),
  ];
};

// ---- The scarecrow

const straw = (p: Paper, x: number, y: number, z: number, dx: number, dy: number) => { p.col('gold', 1.1); for (const k of [-1, 0, 1]) stick(p, [x, y, z], [x + dx - dy * k * 0.5, y + dy + dx * k * 0.5, z + k * 0.012], 0.014); };
/** A coat on a pole with straw at its cuffs, and a hat. */
const scarecrow = (v: number): Model => {
  const coat: Colour = v === 1 ? 'navy' : v === 2 ? '#6b7f45' : 'brick', legs: Colour = v === 2 ? 'wood' : v === 1 ? 'brick' : '#6b7f45';
  return [
    plate(0.7, 0.6),
    box('mound', p => { p.col('liner').stack(8, [[0.2, 0.03], [0.14, 0.08], [0.04, 0.1]]); p.fine(() => { for (let i = 0; i < 6; i++) straw(p, Math.cos(i) * 0.14, 0.05, Math.sin(i) * 0.14, Math.cos(i) * 0.04, 0.09); }); }),
    box('pole', p => { p.col('wood').box(0.045, 0.45, 0.045, 0, 0.05); }),
    box('legs', p => { p.col(legs); for (const s of [-1, 1]) stick(p, [s * 0.04, 0.55, 0], [s * 0.11, 0.3, 0], 0.085, 0.07); p.fine(() => { for (const s of [-1, 1]) straw(p, s * 0.11, 0.3, 0, s * 0.02, -0.08); }); }),
    box('coat', p => { p.col(coat).loft([[[-0.12, 0.5, -0.07], [0.12, 0.5, -0.07], [0.12, 0.5, 0.07], [-0.12, 0.5, 0.07]], [[-0.1, 0.8, -0.055], [0.1, 0.8, -0.055], [0.1, 0.8, 0.055], [-0.1, 0.8, 0.055]]]); for (const s of [-1, 1]) stick(p, [s * 0.08, 0.75, 0], [s * 0.33, v === 2 && s > 0 ? 0.86 : 0.72, 0], 0.085, 0.075); p.fine(() => { p.col('liner').box(0.14, 0.02, 0.012, 0, 0.77, 0.062); for (const s of [-1, 1]) straw(p, s * 0.33, v === 2 && s > 0 ? 0.86 : 0.72, 0, s * 0.09, 0); }); }),
    box('head', p => { p.col('liner').stack(8, [[0.045, 0.8], [0.09, 0.85], [0.085, 0.93], [0.04, 0.97]]); p.fine(() => { p.col('ink').box(0.016, 0.016, 0.01, -0.03, 0.89, 0.085).box(0.016, 0.016, 0.01, 0.03, 0.89, 0.085); }); }),
    box('hat', p => { p.col('#c89a54').drum(12, 0.16, 0.16, 0.014, 0, 0.945).drum(10, 0.09, 0.07, 0.1, 0, 0.955); p.col('woodD').drum(10, 0.094, 0.09, 0.025, 0, 0.96); }),
  ];
};

// ---- The balloon

const ENVELOPES: Colour[][] = [['brick', 'gold', 'navy', 'cream'], ['#3f5a48', 'cream', 'brass', 'cream'], ['navy', 'brick', 'cream', 'teal']];
/** A striped hot air balloon, tied down by its basket. Three squares each way. */
const balloon = (v: number): Model => {
  const rings: [r: number, y: number][] = [[0.24, 1.02], [0.6, 1.42], [0.78, 1.86], [0.72, 2.26], [0.46, 2.58], [0.14, 2.72]];
  return [
    plate(2.7, 2.7),
    box('basket', p => { p.use('kraft').col('board').box(0.5, 0.36, 0.5, 0, 0.1, 0, 1.12).use('paper'); p.col('wood').box(0.62, 0.06, 0.62, 0, 0.44); p.fine(() => { p.col('woodD'); for (const y of [0.18, 0.28, 0.38]) p.box(0.56, 0.022, 0.56, 0, y); }); }),
    box('envelope', p => {
      const colours = ENVELOPES[v];
      for (let i = 0; i + 1 < rings.length; i++) {
        const a = ring(12, rings[i][0], rings[i][1]), b = ring(12, rings[i + 1][0], rings[i + 1][1]), mid: V = [0, (rings[i][1] + rings[i + 1][1]) / 2, 0];
        for (let k = 0; k < 12; k++) p.col(colours[k % colours.length]).face([a[k], a[(k + 1) % 12], b[(k + 1) % 12], b[k]], mid);
      }
      p.col('cream').face(ring(12, 0.14, 2.72), [0, 2, 0]);
      p.col('liner').loft([ring(12, 0.24, 0.95), ring(12, 0.25, 1.02)], false);
    }),
    box('rigging', p => { p.col('liner'); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { stick(p, [x * 0.26, 0.48, z * 0.26], [x * 0.17, 0.98, z * 0.17], 0.018); p.fine(() => stick(p, [x * 0.26, 0.48, z * 0.26], [x * 0.5, 1.6, z * 0.5], 0.012)); } }),
    box('tethers', p => { for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.col('wood').box(0.07, 0.16, 0.07, x * 1.05, 0.03, z * 1.05); p.col('liner'); cord(p, [[x * 0.28, 0.44, z * 0.28], [x * 0.66, 0.2, z * 0.66], [x * 1.05, 0.17, z * 1.05]], 0.02); } }),
  ];
};

// ---- The picnic table

/** A table and benches under a checked cloth, with a parasol furled beside it. Two squares each way. */
const picnic = (v: number): Model => {
  const check: Colour = v === 1 ? 'navy' : v === 2 ? '#3f5a48' : 'brick', s = v === 2 ? -1 : 1;
  return [
    plate(1.8, 1.6),
    box('trestles', p => { p.col('wood'); for (const x of [-0.46, 0.34]) { for (const e of [-1, 1]) stick(p, [x, 0.03, e * 0.46], [x, 0.44, e * 0.16], 0.065); p.box(0.07, 0.05, 1.04, x, 0.23).box(0.07, 0.05, 0.5, x, 0.42); } }),
    box('table', p => { p.col('#b9915f'); for (let i = 0; i < 4; i++) p.box(1.14, 0.035, 0.11, -0.06, 0.47, -0.18 + i * 0.12); }),
    box('benches', p => { p.col('#b9915f'); for (const e of [-1, 1]) p.box(1.14, 0.035, 0.18, -0.06, 0.28, e * 0.46); }),
    box('cloth', p => {
      const squares = (i: number, j: number) => p.col((i + j) % 2 ? 'bone' : check);
      for (let i = 0; i < 6; i++) { const x = -0.37 + i * 0.1; for (let j = 0; j < 5; j++) { squares(i, j); p.box(0.1, 0.012, 0.1, x, 0.506, -0.2 + j * 0.1); } for (const [e, j] of [[-1, -1], [1, 5]]) { squares(i, j); p.box(0.1, 0.11, 0.012, x, 0.4, e * 0.256); } }
    }),
    box('food', p => p.fine(() => { p.col('brass').stack(7, [[0.06, 0.52], [0.075, 0.56], [0.03, 0.59]], -0.2, 0, 0.02); p.col('bone').drum(8, 0.06, 0.06, 0.012, 0.08, 0.52, -0.06).col('brick').stack(5, [[0.022, 0.53], [0.012, 0.56]], 0.08, 0, -0.06); })),
    box('parasol', p => {
      const x = s * 0.72;
      p.col('greyD').drum(8, 0.11, 0.09, 0.05, x, 0.03, -0.42); p.col('wood').box(0.035, 1.3, 0.035, x, 0.08, -0.42);
      const hem = ring(8, 0.13, 0.66, x, -0.42), waist = ring(8, 0.1, 0.94, x, -0.42), tip: V = [x, 1.36, -0.42];
      for (let k = 0; k < 8; k++) { p.col(k % 2 ? 'bone' : v === 1 ? 'brick' : 'gold'); p.face([hem[k], hem[(k + 1) % 8], waist[(k + 1) % 8], waist[k]], [x, 0.8, -0.42]).face([waist[k], waist[(k + 1) % 8], tip], [x, 1, -0.42]); }
      p.col('wood').stack(6, [[0.025, 1.36], [0.035, 1.4], [0.004, 1.44]], x, 0, -0.42);
    }),
  ];
};

// ---- The garden

/** A stone bowl on a stem, with a bird on its rim. */
const birdbath = (v: number): Model => [
  plate(0.6, 0.6),
  box('stand', p => { p.col('#b8ab92').drum(9, 0.17, 0.12, 0.07, 0, 0.03).drum(8, 0.055, 0.045, 0.34, 0, 0.1).stack(10, [[0.07, 0.42], [0.22, 0.5], [0.23, 0.56]]); p.col('teal').drum(10, 0.19, 0.19, 0.012, 0, 0.555); }),
  box('bird', p => { const c: Colour = v === 1 ? 'brick' : v === 2 ? 'gold' : '#5c7b8a', x = v === 2 ? -0.17 : 0.17; p.col(c).tubeX(6, 0.02, 0.04, x - 0.07, x, 0.62).stack(6, [[0.022, 0.62], [0.032, 0.66], [0.012, 0.69]], x + 0.02, 0, 0); p.col('gold').box(0.03, 0.012, 0.012, x + 0.055, 0.66); }, [0.17, 0.57, 0], MOVE.bob),
];

/** A wooden arch grown over with roses, over two squares. */
const arbour = (v: number): Model => {
  const rose: Colour = ['#b4473a', '#efe3c4', '#c9708a'][v] as Colour;
  const at = (t: number): V => [-0.62 * Math.cos(t * Math.PI), 0.62 + 0.46 * Math.sin(t * Math.PI), 0];
  return [
    plate(1.8, 0.7),
    box('frame', p => { p.col('bone'); for (const z of [-0.17, 0.17]) { for (const x of [-0.62, 0.62]) p.box(0.05, 0.6, 0.05, x, 0.03, z); for (let i = 0; i < 8; i++) { const [x0, y0] = at(i / 8), [x1, y1] = at((i + 1) / 8); stick(p, [x0, y0, z], [x1, y1, z], 0.045); } } for (let i = 0; i <= 8; i += 2) { const [x, y] = at(i / 8); p.box(0.04, 0.025, 0.38, x, y - 0.012); } }),
    box('leaves', p => { for (let i = 0; i < 26; i++) { const t = i / 25, side = i % 3 === 0 ? 0 : i % 3 === 1 ? 0.18 : -0.18; const [x, y] = i < 6 ? [(i % 2 ? 0.63 : -0.63), 0.14 + i * 0.09] : at(t); p.col(i % 2 ? 'leaf' : 'leafD').stack(5, [[0.04, y - 0.05], [0.09, y], [0.02, y + 0.07]], x, 0, side); if (i % 2 === v % 2) p.col(rose).stack(5, [[0.012, y + 0.02], [0.045, y + 0.06], [0.012, y + 0.085]], x, 0, side + 0.03); } }),
  ];
};

// ---- The town square

const flag = (v: number): Model => {
  const c: Colour = ['brick', 'navy', 'gold'][v] as Colour;
  return [
    plate(0.5, 0.5),
    box('pole', p => { p.col('#b8ab92').drum(8, 0.16, 0.13, 0.09, 0, 0.03); p.col('bone').box(0.035, 1.3, 0.035, 0, 0.12); p.col('gold').stack(6, [[0.012, 1.42], [0.04, 1.46], [0.008, 1.5]]); }),
    box('cloth', p => { p.col(c); flat(p, [[0.02, 1.04], [0.52, 1.07], [0.4, 1.2], [0.52, 1.33], [0.02, 1.38]], 0, 0.014); p.col('cream'); flat(p, [[0.02, 1.17], [0.3, 1.18], [0.3, 1.25], [0.02, 1.25]], 0.008, 0.004); }, [0, 1.2, 0], MOVE.rockX),
  ];
};

const sundial = (v: number): Model => [
  plate(0.7, 0.7),
  box('paving', p => { p.col('liner').surf('cobbles', true).drum(10, 0.32, 0.32, 0.015, 0, 0.03); }),
  box('plinth', p => { p.col('#b8ab92').box(0.2, 0.08, 0.2, 0, 0.04).box(0.12, 0.3, 0.12, 0, 0.12, 0, 0.85).drum(12, 0.18, 0.18, 0.035, 0, 0.42); p.col(v === 1 ? 'gold' : 'brass').drum(12, 0.13, 0.13, 0.008, 0, 0.455); }),
  box('gnomon', p => { p.col(v === 2 ? 'ink' : 'navy').sideways([[-0.11, 0.46], [0.08, 0.46], [0.08, 0.6]], -0.01, 0.01); }),
];

// ---- The evening

/** An iron basket of coals on three legs. */
const brazier = (v: number): Model => [
  plate(0.6, 0.6),
  box('legs', p => { p.col('ink'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + v; stick(p, [Math.cos(a) * 0.19, 0.03, Math.sin(a) * 0.19], [Math.cos(a) * 0.08, 0.34, Math.sin(a) * 0.08], 0.03); } }),
  box('basket', p => { p.col('ink').stack(9, [[0.09, 0.3], [0.19, 0.46]]); p.col('greyD').drum(9, 0.2, 0.2, 0.025, 0, 0.45); p.lit(() => p.col('#d9602c').stack(7, [[0.15, 0.47], [0.08, 0.53], [0.01, 0.55]])); }),
  box('flames', p => { for (let i = 0; i < 3; i++) flame(p, 0, 0, 0.07, 0.26, '#e88a2e', (i / 3) * Math.PI + v); }, [0, 0.5, 0], MOVE.pulse + 0.22),
].map(q => (q.name === 'flames' ? { ...q, draw: (p: Paper) => p.at(0, 0.44, 0, () => q.draw(p)) } : q));

/** A canvas tent with its flaps tied back. */
const tent = (v: number): Model => {
  const canvas: Colour = ['cream', '#8a9a5f', '#c9955a'][v] as Colour, trim: Colour = ['brick', 'bone', 'navy'][v] as Colour;
  return [
    plate(1.8, 1.8),
    box('cloth', p => { p.col(canvas); for (const s of [-1, 1]) p.face([[s * 0.72, 0.05, -0.62], [s * 0.72, 0.05, 0.42], [0, 1.02, 0.42], [0, 1.02, -0.62]], [0, 0.2, 0]); p.face([[-0.72, 0.05, -0.62], [0.72, 0.05, -0.62], [0, 1.02, -0.62]], [0, 0.3, 0]); p.col('soot').face([[-0.42, 0.04, 0.36], [0.42, 0.04, 0.36], [0, 0.6, 0.36]], [0, 0.3, 0]); p.col(trim); for (const s of [-1, 1]) p.face([[s * 0.72, 0.05, 0.43], [s * 0.3, 0.05, 0.5], [0, 1.02, 0.43]], [0, 0.3, 0]); }),
    box('poles', p => { p.col('wood').box(0.04, 1.1, 0.04, 0, 0.03, 0.44).box(0.04, 1.1, 0.04, 0, 0.03, -0.64); p.col(trim); flat(p, [[0.02, 1.08], [0.24, 1.14], [0.02, 1.2]], 0.44, 0.012); }),
    box('pegs', p => p.fine(() => { p.col('liner'); for (const s of [-1, 1]) for (const z of [-0.6, 0.42]) stick(p, [s * 0.36, 0.53, z], [s * 0.86, 0.04, z], 0.012); })),
  ];
};

// ---- The fairground

/** A turning roundabout of painted horses under a striped roof. */
const carousel = (v: number): Model => {
  const [a, b]: [Colour, Colour] = [['brick', 'cream'], ['navy', 'gold'], ['#3f5a48', 'bone']][v] as [Colour, Colour];
  const spin = (name: string, draw: (p: Paper) => void) => box(name, draw, [0, 0, 0], MOVE.spinY);
  return [
    plate(2.7, 2.7),
    box('step', p => { p.col('wood').drum(14, 1.24, 1.2, 0.1, 0, 0.03); p.col('gold').drum(14, 1.21, 1.21, 0.02, 0, 0.11); }),
    spin('floor', p => { p.col('board').drum(14, 1.08, 1.08, 0.035, 0, 0.13); p.col(a).drum(10, 0.16, 0.16, 1.3, 0, 0.16); p.col('gold').drum(10, 0.18, 0.18, 0.06, 0, 0.6); }),
    spin('horses', p => { for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU, x = Math.cos(t) * 0.74, z = Math.sin(t) * 0.74, y = 0.4 + (i % 2) * 0.12, c: Colour = i % 3 === 0 ? 'bone' : i % 3 === 1 ? '#8c5236' : '#85878a'; p.col('gold').box(0.028, 1.28, 0.028, x, 0.16, z); p.at(x, y, z, () => { p.col(c).box(0.28, 0.12, 0.09, 0, 0).box(0.07, 0.16, 0.07, 0.13, 0.08).box(0.12, 0.07, 0.065, 0.18, 0.21); for (const lx of [-0.11, 0.1]) p.box(0.035, 0.14, 0.05, lx, -0.13); p.col(a).box(0.1, 0.025, 0.1, -0.01, 0.12); }, -t - Math.PI / 2); } }),
    spin('roof', p => { const n = 12, rim = ring(n, 1.2, 1.46), tip: V = [0, 2.06, 0]; for (let i = 0; i < n; i++) { p.col(i % 2 ? b : a).face([rim[i], rim[(i + 1) % n], tip], [0, 1.4, 0]); p.face([rim[i], rim[(i + 1) % n], [(rim[i][0] + rim[(i + 1) % n][0]) / 2, 1.34, (rim[i][2] + rim[(i + 1) % n][2]) / 2]], [0, 1.4, 0]); } p.col('gold').stack(8, [[0.03, 2.02], [0.09, 2.12], [0.01, 2.22]]); p.lit(() => { for (let i = 0; i < n; i++) p.col('#ffd070').box(0.05, 0.05, 0.05, rim[i][0], 1.43, rim[i][2]); }); }),
  ];
};

/** A handcart of sweets under a little awning. */
const cart = (v: number): Model => {
  const paint: Colour = ['#c2503a', '#5c7b8a', '#6b7f45'][v] as Colour;
  return [
    plate(1.7, 0.8),
    box('body', p => { p.col(paint).box(0.86, 0.28, 0.44, 0, 0.25); p.col('cream').box(0.92, 0.05, 0.5, 0, 0.53); p.col('wood'); for (const z of [-0.18, 0.18]) stick(p, [0.4, 0.45, z], [0.74, 0.42, z], 0.035); p.box(0.04, 0.23, 0.04, 0.34, 0.03, 0.16).box(0.04, 0.23, 0.04, 0.34, 0.03, -0.16); }),
    box('wheels', p => { for (const z of [-0.25, 0.25]) { p.col('woodD').tubeZ(10, 0.19, 0.19, z - 0.02, z + 0.02, 0.22, -0.2); p.col('gold').tubeZ(8, 0.05, 0.05, z - 0.03, z + 0.03, 0.22, -0.2); } }),
    box('sweets', p => { (['brick', 'gold', '#c9708a', 'leaf', 'bone'] as Colour[]).forEach((c, i) => p.col(c).stack(7, [[0.055, 0.58], [0.07, 0.63], [0.03, 0.69]], -0.32 + i * 0.16, 0, ((i + v) % 2) * 0.12 - 0.06)); }),
    box('awning', p => { p.col('wood'); for (const x of [-0.42, 0.42]) p.box(0.03, 0.55, 0.03, x, 0.56, -0.2); for (let i = 0; i < 7; i++) { p.col(i % 2 ? 'bone' : paint); p.endways([[-0.26, 1.16], [-0.26, 1.12], [0.3, 1.02], [0.3, 1.06]], -0.49 + i * 0.14, -0.35 + i * 0.14); } }),
  ];
};

/** Two poles with little flags strung between them, over three squares. */
const bunting = (v: number): Model => {
  const flags: Colour[] = [['brick', 'gold', 'teal', 'cream'], ['navy', 'cream', 'brick', 'cream'], ['leaf', 'gold', '#c9708a', 'bone']][v] as Colour[];
  const at = (t: number): V => [-1.3 + 2.6 * t, 1.02 - Math.sin(t * Math.PI) * 0.2, 0];
  return [
    plate(0.4, 0.4),
    box('posts', p => { for (const x of [-1.3, 1.3]) { p.use('kraft').col('bed').box(0.4, 0.03, 0.4, x).use('paper'); p.col('wood').box(0.055, 1.02, 0.055, x, 0.03); p.col('gold').stack(6, [[0.02, 1.05], [0.045, 1.09], [0.01, 1.13]], x, 0, 0); } }),
    box('cord', p => { p.col('liner'); cord(p, Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.012); }),
    box('flags', p => { for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12, [x, y] = at(t); p.col(flags[i % 4]); flat(p, [[x - 0.085, y], [x + 0.085, y], [x, y - 0.19]], 0, 0.01); } }, [0, 1.02, 0], MOVE.rockX),
  ].map(q => (q.name === 'flags' ? { ...q, move: undefined } : q));
};

// ---- The country

const hay = (v: number): Model => [
  plate(0.86, 0.86),
  box('bales', p => { const at: [number, number, number, number][] = v === 1 ? [[-0.16, 0.03, -0.12, 0.3], [0.18, 0.03, 0.14, -0.2]] : [[-0.19, 0.03, 0, 0.08], [0.2, 0.03, 0.04, -0.1], [0, 0.23, 0.02, v ? 1.5 : 0.04]]; for (const [x, y, z, yaw] of at) p.at(x, y, z, () => { p.col('gold').box(0.36, 0.2, 0.26); p.col('wood'); for (const e of [-0.09, 0.09]) p.box(0.022, 0.206, 0.266, e, 0); }, yaw); p.fine(() => { for (let i = 0; i < 6; i++) straw(p, Math.cos(i * 2) * 0.33, 0.05, Math.sin(i * 2) * 0.3, Math.cos(i) * 0.07, 0.03); }); }),
];

/** Painted hives on stands, with bees about them. */
const beehive = (v: number): Model => [
  plate(0.86, 0.7),
  box('hives', p => { for (const [i, x] of [-0.2, 0.22].entries()) { const c: Colour = (['cream', '#8fa9b8', '#d9a35a'] as Colour[])[(i + v) % 3], z = i ? -0.06 : 0.04; p.col('woodD').box(0.24, 0.09, 0.22, x, 0.03, z); p.col(c).box(0.28, 0.14, 0.26, x, 0.12, z).box(0.26, 0.13, 0.24, x, 0.27, z); p.col('wood').box(0.34, 0.04, 0.32, x, 0.4, z).stack(4, [[0.2, 0.44], [0.02, 0.52]], x, 0, z); p.col('ink').box(0.1, 0.022, 0.008, x, 0.14, z + 0.134); } }),
  box('bees', p => p.fine(() => { for (let i = 0; i < 5; i++) { const x = Math.cos(i * 2.3 + v) * 0.3, y = 0.3 + (i % 3) * 0.11, z = 0.2 + Math.sin(i * 1.7) * 0.12; p.col('gold').box(0.035, 0.022, 0.022, x, y, z); p.col('ink').box(0.01, 0.026, 0.026, x, y - 0.002, z); } }), [0, 0.4, 0], MOVE.bob),
];

/** Each one's versions. */
export const MORE: Partial<Record<DecorId, Model[]>> = Object.fromEntries(Object.entries({ lantern, lanterns, campfire, stall, seat, well, scarecrow, balloon, picnic, birdbath, arbour, flag, sundial, brazier, tent, carousel, cart, bunting, hay, beehive }).map(([id, make]) => [id, [0, 1, 2].map(make)]));

// ---- Light after dark

/**
 * The light a decoration gives: its colour, how many squares of ground it covers, how high it hangs, how strong it is,
 * and whether it flickers. `spots` are where it comes from, on the model before it's turned. A decoration that gives
 * light only needs a line here.
 */
export interface Glow { colour: string; wide: number; height: number; strength: number; flicker?: boolean; spots?: [x: number, z: number][] }
export const GLOWS: Partial<Record<DecorId, Glow>> = {
  lamp: { colour: '#ffab55', wide: 4.2, height: 1.1, strength: 3.6 },
  lantern: { colour: '#ffc46b', wide: 4.6, height: 1.0, strength: 3.2 },
  lanterns: { colour: '#ff9455', wide: 3.0, height: 0.7, strength: 2.4, spots: [[-0.65, 0], [0.65, 0]] },
  campfire: { colour: '#ff6a28', wide: 3.6, height: 0.45, strength: 3.6, flicker: true },
  stall: { colour: '#ffc870', wide: 3.4, height: 0.7, strength: 2.6, spots: [[0, 0.45]] },
  brazier: { colour: '#ff7a30', wide: 3.0, height: 0.6, strength: 3.0, flicker: true },
  carousel: { colour: '#ffc870', wide: 4.4, height: 1.2, strength: 2.4 },
};
