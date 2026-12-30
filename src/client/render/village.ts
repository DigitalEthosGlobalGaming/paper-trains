/**
 * The buildings a town fills up with as it grows, the stone quarry, and how an industry looks before it's opened.
 * They're made like the ones in town.ts: front towards +z, on their own squares, in a few small variations `v`.
 */
import { cord, crate, flat, stick, type Model, type Part } from './crafted.ts';
import { MOVE, type Colour, type Paper } from './paper.ts';
import { RARE_BUILDINGS } from './rare.ts';
import { awning, bushes, doorway, fence, flue, G, heap, lot, part, shell, win } from './town.ts';

type V = [number, number, number];
const pick = <T>(list: T[], v: number) => list[v % list.length];
const paving = (p: Paper, x: number, z: number, w: number, d: number, y = G) => p.use('kraft').col('liner').surf('cobbles', true).box(w, 0.012, d, x, y, z).use('paper');
const barrel = (p: Paper, x: number, z: number, r = 0.1, h = 0.23) => { p.col('wood').drum(8, r, r, h, x, G, z); p.col('ink').drum(8, r + 0.007, r + 0.007, 0.03, x, G + h * 0.55, z); };
const pine = (p: Paper, x: number, z: number, s: number) => { p.col('wood').drum(6, 0.045 * s, 0.045 * s, 0.16 * s, x, G, z); p.col('leafD').stack(6, [[0.24 * s, 0], [0.02, 0.5 * s]], x, G + 0.14 * s, z).stack(6, [[0.18 * s, 0], [0.02, 0.4 * s]], x, G + 0.4 * s, z); };
const round = (p: Paper, x: number, z: number, s: number, c: Colour = 'leaf') => { p.col('wood').box(0.06, 0.26 * s, 0.06, x, G, z); p.col(c).stack(7, [[0.08 * s, 0], [0.22 * s, 0.14 * s], [0.18 * s, 0.32 * s], [0.04 * s, 0.42 * s]], x, G + 0.22 * s, z); };

// ---- The village

/** Three narrow houses under one run of roofs. */
const terrace = (v: number): Model => {
  const sets: [Colour, Colour, Colour][][] = [
    [['cream', 'brick', 'leafD'], ['bone', 'navy', 'brick'], ['liner', 'brick', 'navy']],
    [['bone', 'leafD', 'brick'], ['cream', 'brass', 'teal'], ['board', 'leafD', 'navy']],
    [['cream', 'navy', 'brass'], ['liner', 'teal', 'brick'], ['bone', 'navy', 'leafD']],
  ];
  return [
    lot(2, 2),
    part('homes', [0, G, -0.12], p => {
      sets[v % 3].forEach(([walls, roof, door], i) => {
        const x = (i - 1) * 0.52, h = 0.62 + ((i + v) % 2) * 0.1, f = -0.12 + 0.3;
        shell(p, 0.5, h, 0.58, 0.28, walls, roof, ['plaster', true], undefined, x, -0.12);
        doorway(p, x - 0.11, f, door, 0.12, 0.27);
        win(p, x + 0.11, G + 0.11, f, 0.12, 0.15);
        for (const s of [-0.11, 0.11]) win(p, x + s, G + 0.3, -0.414, 0.11, 0.14, Math.PI);
        if (i !== 1) win(p, x + (i - 1) * 0.254, G + 0.25, -0.12, 0.14, 0.17, ((i - 1) * Math.PI) / 2);
        for (const s of [-0.11, 0.11]) win(p, x + s, G + 0.4, f, 0.11, 0.14);
        flue(p, x + 0.14, G + h + 0.16, -0.24, 0.24);
      });
    }),
    part('front', [0, G, 0.55], p => { paving(p, 0, 0.56, 1.66, 0.26); p.fine(() => { p.col('bone'); for (const x of [-0.82, -0.3, 0.22, 0.82]) p.box(0.04, 0.14, 0.04, x, G, 0.72); }); bushes(p, v === 1 ? [[-0.7, -0.66, 1.3], [0.66, -0.68, 1], [0.8, 0.44, 0.9]] : [[-0.8, 0.45, 1], [0.1, -0.7, 1.3], [0.74, -0.64, 0.9]]); }),
  ];
};

/** A shop with a wide window, a striped awning, its sign and produce set out. */
const shop = (v: number): Model => {
  const walls: Colour = pick<Colour>(['cream', 'bone', 'liner'], v), roof: Colour = pick<Colour>(['leafD', 'navy', 'brick'], v), stripe: Colour = pick<Colour>(['leafD', 'brick', 'navy'], v);
  return [
    lot(2, 2),
    part('shop', [0, G, -0.15], p => {
      shell(p, 1.22, 0.74, 0.86, 0.38, walls, roof, ['plaster', true], undefined, 0, -0.18);
      p.col(stripe).box(1.24, 0.09, 0.88, 0, G, -0.18);
      doorway(p, 0.34, 0.262, stripe, 0.18, 0.38);
      win(p, -0.19, G + 0.13, 0.262, 0.54, 0.28, 0, 'wood');
      for (const x of [-0.34, 0, 0.34]) win(p, x, G + 0.55, 0.262, 0.13, 0.12, 0, 'wood');
      win(p, -0.625, G + 0.25, -0.18, 0.18, 0.18, -Math.PI / 2);
      flue(p, v === 1 ? -0.34 : 0.34, G + 0.88, -0.32, 0.34);
    }),
    part('awning', [-0.19, G + 0.5, 0.26], p => awning(p, -0.19, G + 0.52, 0.26, 0.66, 0.2, stripe)),
    part('sign', [0.34, G + 0.58, 0.28], p => { p.col('wood').box(0.34, 0.13, 0.025, 0.34, G + 0.46, 0.28); p.col(pick<Colour>(['gold', 'bone', 'gold'], v)).drum(8, 0.04, 0.04, 0.012, 0.34, G + 0.5, 0.29); }),
    part('produce', [-0.2, G, 0.52], p => {
      for (let i = 0; i < 3; i++) {
        const x = -0.52 + i * 0.27;
        crate(p, x, G, 0.52, 0.17, 'board', 'woodD', (i - 1) * 0.08);
        p.fine(() => { const c = pick<Colour>(['brick', 'gold', 'leaf'], i + v); for (let k = 0; k < 4; k++) p.col(c).stack(5, [[0.03, 0], [0.042, 0.03], [0.015, 0.065]], x - 0.045 + (k % 2) * 0.09, G + 0.17, 0.48 + Math.floor(k / 2) * 0.08); });
      }
    }),
    part('yard', [0.6, G, 0.55], p => { if (v === 2) barrel(p, 0.66, 0.54); else bushes(p, [[0.68, 0.52, 1.1], [0.76, 0.38, 0.8]]); paving(p, 0.34, 0.6, 0.24, 0.6); }),
  ];
};

/** A two-storey inn with a hanging sign, a lantern, barrels and a table out front. */
const inn = (v: number): Model => {
  const walls: Colour = pick<Colour>(['bone', 'cream', 'cream'], v), roof: Colour = pick<Colour>(['brick', 'navy', 'leafD'], v), side = v === 1 ? -1 : 1;
  return [
    lot(2, 2),
    part('house', [0, G, -0.18], p => {
      shell(p, 1.3, 0.94, 0.86, 0.46, walls, roof, ['plaster', true], undefined, 0, -0.2);
      const f = 0.238;
      doorway(p, 0, f, 'woodD', 0.21, 0.38);
      for (const x of [-0.42, 0.42]) win(p, x, G + 0.14, f, 0.21, 0.2, 0, 'wood');
      for (const x of [-0.42, 0, 0.42]) win(p, x, G + 0.6, f, 0.14, 0.18, 0, 'wood', roof);
      // Its timbers.
      p.col('woodD').box(1.32, 0.04, 0.012, 0, G + 0.48, f);
      p.fine(() => { p.col('woodD'); for (const x of [-0.64, -0.21, 0.21, 0.64]) p.box(0.035, 0.45, 0.012, x, G + 0.5, f); });
      for (const s of [-1, 1]) win(p, s * 0.665, G + 0.55, -0.2, 0.15, 0.18, (s * Math.PI) / 2, 'wood');
      for (const s of [-1, 1]) flue(p, s * 0.45, G + 1.05, -0.3, 0.42);
    }),
    part('sign', [side * 0.66, G + 0.5, 0.36], p => { p.col('ink').box(0.022, 0.022, 0.28, side * 0.7, G + 0.56, 0.36); p.col(roof).box(0.025, 0.2, 0.18, side * 0.7, G + 0.32, 0.42); p.col('gold').box(0.03, 0.08, 0.08, side * 0.7, G + 0.38, 0.42); }),
    part('lantern', [-side * 0.19, G + 0.32, 0.26], p => { p.lit(() => p.col('#ffd070').box(0.07, 0.09, 0.05, -side * 0.19, G + 0.3, 0.27)); p.col('navy').box(0.1, 0.025, 0.07, -side * 0.19, G + 0.39, 0.27); }),
    part('yard', [0, G, 0.6], p => {
      paving(p, 0, 0.52, 1.4, 0.42);
      barrel(p, -side * 0.68, 0.42); barrel(p, -side * 0.5, 0.56, 0.085, 0.19);
      const x = side * 0.46;
      p.col('wood').box(0.05, 0.16, 0.05, x, G, 0.6).drum(9, 0.15, 0.15, 0.025, x, G + 0.16, 0.6);
      p.fine(() => { for (const s of [-1, 1]) p.col('woodD').drum(7, 0.06, 0.06, 0.11, x + s * 0.23, G, 0.62); p.col('brass').drum(6, 0.025, 0.025, 0.06, x + 0.04, G + 0.185, 0.58); });
    }),
  ];
};

// ---- Built up

/** Two tall town houses, three floors each, with dormers and iron railings. */
const townhouse = (v: number): Model => {
  const pairs: [Colour, Colour][][] = [[['rust', 'navy'], ['cream', 'brick']], [['liner', 'teal'], ['brick', 'navy']], [['bone', 'navy'], ['board', 'leafD']]];
  return [
    lot(2, 2),
    part('homes', [0, G, -0.15], p => {
      pairs[v % 3].forEach(([walls, roof], i) => {
        const x = (i * 2 - 1) * 0.36, h = 1.18 + ((i + v) % 2) * 0.17, f = 0.172;
        shell(p, 0.7, h, 0.66, 0.34, walls, roof, walls === 'rust' || walls === 'brick' ? ['brick', true] : ['plaster', true], undefined, x, -0.16);
        p.col('bone').box(0.72, 0.035, 0.68, x, G + h - 0.03, -0.16).box(0.72, 0.035, 0.68, x, G + 0.45, -0.16);
        const door = i ? 0.17 : -0.17;
        doorway(p, x + door, f, i ? 'navy' : 'leafD', 0.15, 0.32, G + 0.05);
        win(p, x - door, G + 0.14, f, 0.17, 0.21);
        for (const y of [0.57, 0.89]) for (const s of [-0.17, 0.17]) win(p, x + s, G + y, f, 0.13, 0.19);
        for (const y of [0.16, 0.57, 0.89]) {
          for (const s of [-0.17, 0.17]) win(p, x + s, G + y, -0.494, 0.13, 0.19, Math.PI);
          for (const z of [-0.32, 0]) win(p, x + (i * 2 - 1) * 0.354, G + y, z, 0.12, 0.19, ((i * 2 - 1) * Math.PI) / 2);
        }
        // The window in the roof.
        p.col(walls).box(0.18, 0.18, 0.2, x, G + h + 0.07, 0.04);
        p.col(roof).box(0.23, 0.04, 0.24, x, G + h + 0.25, 0.04);
        win(p, x, G + h + 0.1, 0.142, 0.09, 0.11);
        flue(p, x + (i * 2 - 1) * 0.2, G + h + 0.12, -0.3, 0.36);
      });
    }),
    part('railings', [0, G, 0.45], p => { paving(p, 0, 0.44, 1.56, 0.5); p.fine(() => { p.col('ink'); for (const [a, b] of [[-0.74, -0.28], [-0.08, 0.08], [0.28, 0.74]]) { p.box(b - a, 0.016, 0.016, (a + b) / 2, G + 0.17, 0.66); for (let x = a; x <= b + 0.001; x += (b - a) / Math.max(1, Math.round((b - a) / 0.1))) p.box(0.016, 0.18, 0.016, x, G, 0.66); } }); bushes(p, [[-0.8, 0.45, 0.9], [0.8, 0.4, 1]]); }),
  ];
};

/** A stone chapel with a steeple, a tall window and a little yard. */
const chapel = (v: number): Model => {
  const stone: Colour = pick<Colour>(['#c3b8a0', '#b9b3a6', 'cream'], v), roof: Colour = pick<Colour>(['navy', 'greyD', 'brick'], v), s = v === 1 ? -1 : 1;
  const arch = (p: Paper, x: number, y: number, z: number, w: number, h: number) => {
    p.col('woodD'); flat(p, [[x - w / 2 - 0.025, y - 0.025], [x + w / 2 + 0.025, y - 0.025], [x + w / 2 + 0.025, y + h], [x, y + h + w * 0.75], [x - w / 2 - 0.025, y + h]], z, 0.008);
    p.lit(() => { p.col('#e8b04e'); flat(p, [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x, y + h + w * 0.62], [x - w / 2, y + h]], z + 0.007, 0.008); });
  };
  return [
    lot(2, 2),
    // Its roof runs front to back.
    part('nave', [s * 0.17, G, -0.15], p => p.at(s * 0.17, 0, -0.14, () => {
      shell(p, 1.22, 0.7, 0.78, 0.5, stone, roof, ['brick', true]);
      for (const z of [-1, 1]) for (const x of [-0.34, 0.08]) win(p, x, G + 0.22, z * 0.398, 0.11, 0.28, z > 0 ? 0 : Math.PI, 'wood');
    }, Math.PI / 2)),
    part('front', [s * 0.17, G, 0.47], p => { doorway(p, s * 0.17, 0.48, 'woodD', 0.2, 0.36); arch(p, s * 0.17, G + 0.52, 0.482, 0.17, 0.17); }),
    part('tower', [-s * 0.47, G, 0.28], p => {
      const x = -s * 0.47, z = 0.26;
      p.col(stone).surf('brick', true).box(0.42, 1.34, 0.42, x, G, z);
      p.col('bone').box(0.47, 0.05, 0.47, x, G + 1.34, z).box(0.45, 0.035, 0.45, x, G + 0.86, z);
      arch(p, x, G + 0.99, z + 0.214, 0.12, 0.15); arch(p, x, G + 0.34, z + 0.214, 0.1, 0.2);
      p.col(roof).stack(4, [[0.33, 0], [0.015, 0.82]], x, G + 1.39, z);
      p.col('gold').box(0.018, 0.17, 0.018, x, G + 2.19, z).box(0.09, 0.018, 0.018, x, G + 2.3, z);
    }),
    part('yard', [s * 0.3, G, 0.7], p => {
      paving(p, s * 0.17, 0.68, 0.24, 0.4);
      p.fine(() => { p.col('grey'); for (const [x, z] of [[0.62, 0.62], [0.78, 0.6], [0.72, 0.42]]) p.box(0.07, 0.12, 0.025, s * x, G, z); });
      bushes(p, [[-s * 0.8, 0.6, 1.2], [s * 0.82, -0.66, 1]]);
      pine(p, -s * 0.72, -0.62, v === 2 ? 1.15 : 0.85);
    }),
  ];
};

/** A columned hall with a clock tower and a flag. */
const townhall = (v: number): Model => {
  const walls: Colour = pick<Colour>(['cream', 'bone', '#d9c3a0'], v), roof: Colour = pick<Colour>(['navy', 'teal', 'brick'], v), flag: Colour = pick<Colour>(['brick', 'gold', 'navy'], v);
  return [
    lot(2, 2),
    part('hall', [0, G, -0.22], p => {
      shell(p, 1.6, 0.86, 0.82, 0.36, walls, roof, ['plaster', true], undefined, 0, -0.26);
      p.col('bone').box(1.66, 0.06, 0.88, 0, G + 0.82, -0.26).box(1.62, 0.08, 0.84, 0, G, -0.26);
      for (const x of [-0.62, 0.62]) for (const y of [0.16, 0.52]) win(p, x, G + y, 0.152, 0.17, 0.21);
      for (const s of [-1, 1]) for (const z of [-0.44, -0.08]) win(p, s * 0.805, G + 0.3, z, 0.16, 0.28, (s * Math.PI) / 2);
    }),
    part('portico', [0, G, 0.3], p => {
      p.col('liner').box(0.94, 0.07, 0.42, 0, G, 0.34).box(1.06, 0.035, 0.52, 0, G, 0.36);
      doorway(p, 0, 0.155, 'woodD', 0.22, 0.42, G + 0.07);
      p.col('bone'); for (const x of [-0.38, -0.17, 0.17, 0.38]) p.drum(8, 0.045, 0.038, 0.62, x, G + 0.07, 0.46);
      p.col('bone').box(0.94, 0.08, 0.42, 0, G + 0.69, 0.34);
      p.col(walls).sideways([[-0.47, G + 0.77], [0.47, G + 0.77], [0, G + 1.03]], 0.14, 0.55);
      p.col(roof); for (const e of [-1, 1]) p.sideways([[0, G + 1.09], [0, G + 1.03], [e * 0.52, G + 0.76], [e * 0.52, G + 0.82]], 0.12, 0.57);
    }),
    part('tower', [0, G + 1.1, -0.26], p => {
      p.col(walls).box(0.46, 0.5, 0.46, 0, G + 1.06, -0.26);
      p.col('bone').box(0.52, 0.045, 0.52, 0, G + 1.56, -0.26);
      p.col('woodD').tubeZ(12, 0.15, 0.15, -0.035, -0.02, G + 1.35, 0);
      p.lit(() => p.col('#f3e7c4').tubeZ(12, 0.125, 0.125, -0.022, -0.012, G + 1.35, 0));
      p.col('ink'); stick(p, [0, G + 1.35, -0.005], [0, G + 1.45, -0.005], 0.018, 0.008); stick(p, [0, G + 1.35, -0.005], [0.07, G + 1.35, -0.005], 0.018, 0.008);
      p.col(roof).stack(8, [[0.3, 0], [0.24, 0.13], [0.09, 0.27], [0.015, 0.31]], 0, G + 1.6, -0.26);
      p.col('wood').box(0.02, 0.36, 0.02, 0, G + 1.9, -0.26);
    }),
    part('flag', [0, G + 2.2, -0.26], p => { p.col(flag); flat(p, [[0.01, G + 2.13], [0.24, G + 2.15], [0.18, G + 2.2], [0.24, G + 2.25], [0.01, G + 2.25]], -0.26, 0.012); }, { move: MOVE.rockX }),
    part('square', [0, G, 0.7], p => { paving(p, 0, 0.7, 1.7, 0.26); bushes(p, [[-0.76, 0.42, 1.2], [0.76, 0.42, 1.2]]); }),
  ];
};

/** A little green to break up the streets: paths, trees, a bench and flowers. */
const garden = (v: number): Model => [
  lot(2, 2),
  part('lawn', [0, G, 0], p => {
    p.col('grass').box(1.72, 0.008, 1.72, 0, G, 0);
    if (v === 1) { paving(p, 0, 0, 0.26, 1.72, G + 0.004); paving(p, 0, 0, 1.72, 0.26, G + 0.005); }
    else p.use('kraft').col('liner').surf('cobbles', true).drum(12, 0.5, 0.5, 0.014, v === 2 ? 0.18 : -0.1, G, 0.08).use('paper').col('grass').drum(10, 0.3, 0.3, 0.018, v === 2 ? 0.18 : -0.1, G, 0.08);
  }),
  part('trees', [0, G, -0.5], p => {
    if (v === 0) { round(p, -0.55, -0.5, 1.5); round(p, 0.5, -0.6, 1.1, 'leafD'); pine(p, 0.62, 0.5, 0.9); }
    else if (v === 1) { round(p, -0.52, -0.52, 1.2); round(p, 0.52, -0.52, 1.2); round(p, -0.52, 0.52, 1, 'leafD'); round(p, 0.52, 0.52, 1, 'leafD'); }
    else { pine(p, -0.62, -0.55, 1.3); pine(p, -0.3, -0.64, 0.9); round(p, -0.6, 0.45, 1.3); }
  }),
  part('bench', [0, G, 0.6], p => {
    const [x, z] = v === 1 ? [0.5, -0.18] : v === 2 ? [0.55, -0.45] : [-0.4, 0.62];
    p.col('navy'); for (const e of [-0.18, 0.18]) p.box(0.03, 0.12, 0.13, x + e, G, z);
    p.col('wood').box(0.46, 0.028, 0.15, x, G + 0.11, z).box(0.46, 0.09, 0.025, x, G + 0.19, z - 0.07);
  }),
  part('flowers', [0, G, 0], p => {
    const at: [number, number][] = v === 1 ? [[0, 0]] : v === 2 ? [[0.18, 0.08], [0.62, 0.6]] : [[-0.1, 0.08], [-0.66, 0.05]];
    at.forEach(([x, z], k) => {
      p.col('#b8ab92').drum(9, 0.17, 0.17, 0.07, x, G, z);
      for (let i = 0; i < 6; i++) p.col(pick<Colour>(['#b4473a', 'gold', 'bone'], i + k + v)).stack(5, [[0.012, 0], [0.045, 0.03], [0.02, 0.055]], x + Math.cos(i * 1.25) * 0.09 * Math.min(1, i), G + 0.08, z + Math.sin(i * 1.25) * 0.09 * Math.min(1, i));
    });
  }),
];

// ---- The quarry

/** Stepped faces of cut stone, a lifting frame with a block on its rope, and stacks ready to go. */
const quarry = (v: number): Model => {
  const rock: Colour[] = ['#a9a49a', '#98938a', '#b8b1a2'], s = v === 1 ? -1 : 1;
  const block = (p: Paper, x: number, y: number, z: number, w = 0.24, yaw = 0) => p.at(x, y, z, () => { p.col(pick(rock, Math.round(x * 7 + z * 11 + 20))).box(w, 0.15, 0.18, 0, 0); }, yaw);
  return [
    lot(3, 2),
    part('faces', [0, G, -0.55], p => {
      // Three steps cut into the hill, each in uneven slabs.
      for (const [step, z, d, h] of [[0, -0.66, 0.46, 0.9], [1, -0.34, 0.22, 0.56], [2, -0.14, 0.2, 0.26]]) {
        let x = -1.34;
        for (let i = 0; x < 1.3; i++) {
          const w = 0.34 + ((i * 7 + step * 3 + v) % 4) * 0.08, wide = Math.min(w, 1.34 - x), tall = h * (0.8 + ((i * 5 + step + v * 2) % 4) * 0.09) * (i === 0 || x + w >= 1.3 ? 0.75 : 1);
          p.col(rock[(i + step) % 3]).box(wide - 0.015, tall, d, x + wide / 2, G, z);
          p.fine(() => p.col('#cdc6b4').box(wide - 0.06, 0.012, d - 0.04, x + wide / 2, G + tall, z));
          x += w;
        }
      }
      p.fine(() => { p.col('leafD'); for (const [x, y] of [[-1.05, 0.72], [0.2, 0.8], [1.1, 0.62]]) p.stack(6, [[0.09, 0], [0.11, 0.05], [0.03, 0.12]], x, G + y, -0.72); });
    }),
    part('frame', [s * 0.55, G, 0.2], p => {
      const x = s * 0.55;
      p.col('wood'); for (const z of [0.22, 0.62]) { stick(p, [x - 0.32, G, z], [x, G + 1.2, 0.42], 0.06); stick(p, [x + 0.32, G, z], [x, G + 1.2, 0.42], 0.06); }
      p.col('woodD').box(0.1, 0.1, 0.16, x, G + 1.15, 0.42);
      p.col('greyD').tubeZ(10, 0.09, 0.09, 0.39, 0.45, G + 1.14, x);
    }),
    part('lifted', [s * 0.55, G + 1.1, 0.42], p => {
      const x = s * 0.55;
      p.col('ink').box(0.016, 0.55, 0.016, x, G + 0.56, 0.42);
      p.fine(() => { p.col('ink'); cord(p, [[x - 0.12, G + 0.44, 0.42], [x, G + 0.57, 0.42], [x + 0.12, G + 0.44, 0.42]], 0.014); });
      p.at(x, G + 0.3, 0.42, () => p.col('#e4ddca').box(0.3, 0.15, 0.2), 0.15);
    }, { move: MOVE.bob }),
    part('stacks', [-s * 0.6, G, 0.55], p => {
      const x = -s * 0.75;
      block(p, x, G, 0.56); block(p, x + 0.26, G, 0.56, 0.24, 0.05); block(p, x + 0.13, G + 0.15, 0.56, 0.24, -0.06); block(p, x + 0.6, G, 0.66, 0.2, 0.4);
      if (v === 2) block(p, x + 0.13, G + 0.3, 0.56, 0.2, 0.1);
      heap(p, -s * 0.05, 0.36, p.detail ? 4 : 11, 0.19, '#a9a49a', p.detail ? 0.08 : 0.055);
    }),
    part('hut', [-s * 1.08, G, 0.14], p => { shell(p, 0.42, 0.34, 0.36, 0.18, 'board', pick<Colour>(['brick', 'navy', 'leafD'], v), ['planking', true], undefined, -s * 1.1, 0.14); p.col('ink').box(0.12, 0.23, 0.012, -s * 1.1, G, 0.322); }),
    part('cart', [s * 1.0, G, 0.7], p => {
      p.col('wood'); for (let i = 0; i < 5; i++) p.box(0.055, 0.02, 0.24, s * 0.6 + i * 0.17 * s, G, 0.72);
      p.col('slate'); for (const z of [0.65, 0.79]) p.box(0.86, 0.028, 0.022, s * 0.94, G + 0.018, z);
      p.col('woodD').box(0.36, 0.09, 0.22, s * 0.96, G + 0.1, 0.72);
      p.col('ink'); for (const e of [-0.11, 0.11]) p.tubeZ(8, 0.055, 0.055, 0.62, 0.82, G + 0.085, s * 0.96 + e);
      block(p, s * 0.96, G + 0.19, 0.72, 0.26);
    }),
  ];
};

export const VILLAGE: Record<string, (v: number) => Model> = { terrace, shop, inn, townhouse, chapel, townhall, garden, quarry, ...RARE_BUILDINGS };

// ---- Not open yet

/** The places that stand on three squares by two. The rest stand on two by two. */
export const WIDE = new Set(['farm', 'quarry', 'goldmine', 'silkfarm', 'crystalcave', 'steelworks', 'refinery', 'engineworks', 'powerstation']);

/**
 * An industry that hasn't been opened: still and faded, fenced off, its gate boarded, with a padlock on a sign that can
 * be read from across the map.
 */
export const closed = (id: string, model: Model, v: number): Model => {
  const x = (WIDE.has(id) ? 3 : 2) / 2 - 0.08, z = 0.92;
  const faded = model.map((q): Part => ({ ...q, move: undefined, draw: p => { p.dull = true; q.draw(p); p.dull = false; } }));
  return [
    ...faded,
    part('closed-fence', [0, G, z], p => { fence(p, -x, z, -0.3, z); fence(p, 0.3, z, x, z); fence(p, -x, -z, x, -z); fence(p, -x, -z, -x, z); fence(p, x, -z, x, z); }),
    part('closed-gate', [0, G, z], p => {
      // A striped barrier across the way in, and boards under it.
      p.col('bone').box(0.66, 0.13, 0.05, 0, G + 0.2, z);
      p.col('brick'); for (let i = 0; i < 3; i++) p.box(0.11, 0.136, 0.056, -0.22 + i * 0.22, G + 0.197, z);
      p.col('woodD'); stick(p, [-0.32, G + 0.02, z], [0.32, G + 0.18, z], 0.05, 0.025);
    }),
    // It stands well clear of the roofs round it and reads from either side, whichever way the place is turned.
    part('closed-sign', [v === 1 ? 0.45 : -0.45, G, z], p => {
      const s = v === 1 ? 0.45 : -0.45, y = G + 0.56;
      p.col('wood').box(0.08, 0.62, 0.08, s, G, z - 0.02);
      for (const way of [1, -1]) p.at(s, y, z - 0.02, () => {
        p.col('cream'); flat(p, [[-0.48, 0], [0.48, 0], [0.48, 0.92], [-0.48, 0.92]], 0.022, 0.044);
        p.col('brick'); flat(p, [[-0.41, 0.07], [0.41, 0.07], [0.41, 0.85], [-0.41, 0.85]], 0.05, 0.014);
        // The padlock.
        p.col('gold').box(0.44, 0.32, 0.016, 0, 0.14, 0.064);
        p.col('cream'); cord(p, [[-0.13, 0.46, 0.066], [-0.13, 0.66, 0.066], [-0.07, 0.73, 0.066], [0.07, 0.73, 0.066], [0.13, 0.66, 0.066], [0.13, 0.46, 0.066]], 0.075);
        p.col('ink').box(0.075, 0.075, 0.006, 0, 0.3, 0.076).box(0.038, 0.11, 0.006, 0, 0.19, 0.076);
      }, way > 0 ? 0 : Math.PI);
    }),
  ];
};
