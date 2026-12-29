import { seeded, Sheet } from './material.ts';

/**
 * One recipe for each thing that can be heard, built from the things on the table: paper, card, wood and string. `gap` is the shortest time between two of the same, so a
 * busy yard sounds like trains and not like static. `peak` is how loud it is in the mix.
 */
export interface Recipe {
  gap: number;
  seconds: number;
  peak: number;
  /** How many different versions to make, so repeats don't sound like a machine. */
  takes: number;
  /** How far the speed of each playing may stray. None for tunes, which would go sour. */
  drift: number;
  make: (s: Sheet) => void;
}

const recipe = (
  gap: number,
  seconds: number,
  peak: number,
  make: Recipe['make'],
  { takes = 4, drift = 0.06 } = {},
): Recipe => ({ gap, seconds, peak, takes, drift, make });

/** For jingles: one take, always in tune. */
const tune = (gap: number, seconds: number, peak: number, make: Recipe['make']) =>
  recipe(gap, seconds, peak, make, { takes: 1, drift: 0 });

/** A wooden bar, like a toy xylophone. */
const bar = (s: Sheet, at: number, hz: number, level: number, length = 0.35) => {
  s.ring(at, level, [
    [hz, 1, length],
    [hz * 3.93, 0.22, length * 0.3],
  ]);
  s.hiss({ at, length: 0.008, level: level * 0.5, from: hz * 4 });
};

/** A folded paper bellows: one breath of the engine. */
const breath = (s: Sheet, from: number, to: number, length: number, level: number) => {
  s.hiss({ length, level, from: s.near(from, 0.1), to, attack: 0.006, q: 0.7 });
  s.hiss({ length: length * 0.6, level: level * 0.5, pass: 'low', from: 420, to: 160 });
  s.crumple({ length: length * 0.7, level: level * 0.35, rate: 160, low: 900, high: 3500, settle: 1.6 });
};

export const EFFECTS: Record<string, Recipe> = {
  // Trains.

  /** Little steam: a soft folded-paper chuff. */
  chuff: recipe(0.05, 0.16, 0.2, s => breath(s, 1500, 520, 0.13, 0.9), { takes: 6, drift: 0.1 }),
  /** Big steam: slower and rounder, with some chest to it. */
  chuffBig: recipe(0.05, 0.24, 0.26, s => { breath(s, 1050, 320, 0.2, 1); s.tone({ from: 92, to: 60, length: 0.12, level: 0.35 }); }, { takes: 6, drift: 0.08 }),
  /** Diesels putter: card flicked by a slow fan. */
  putter: recipe(0.04, 0.1, 0.17, s => { s.knock(0, s.near(118), 0.8, 0.07); s.hiss({ length: 0.05, level: 0.4, pass: 'low', from: 700, to: 200 }); }, { takes: 5 }),
  /** Electric: a taut string stroked, and hardly there. */
  whirr: recipe(0.1, 0.3, 0.09, s => { for (const hz of [311, 467, 623]) s.tone({ from: s.near(hz, 0.01), length: 0.28, level: 0.3, shape: 'triangle', attack: 0.09 }); s.hiss({ length: 0.26, level: 0.2, from: 2600, attack: 0.09 }); }, { takes: 4, drift: 0.02 }),
  /** Two card wheels over a joint in the rail. */
  clack: recipe(0.04, 0.14, 0.13, s => { s.knock(0, s.near(520, 0.1), 0.6, 0.03); s.knock(0.06, s.near(440, 0.1), 0.45, 0.03); }, { takes: 6 }),
  /** A wooden whistle: two pipes a little out with each other, and the breath through them. */
  whistle: recipe(1.2, 0.75, 0.2, s => {
    for (const [hz, level] of [[587, 0.5], [740, 0.42], [881, 0.2]]) { s.tone({ from: hz * 0.97, to: hz, length: 0.68, level, attack: 0.05 }); s.tone({ from: hz * 2, length: 0.5, level: level * 0.12, attack: 0.08 }); }
    s.hiss({ length: 0.6, level: 0.22, from: 1800, to: 1500, attack: 0.05 });
  }, { takes: 3, drift: 0.03 }),
  /** A diesel's horn, blown through a cardboard tube. */
  horn: recipe(1.2, 0.7, 0.2, s => { for (const hz of [233, 294, 349]) s.tone({ from: hz * 0.98, to: hz, length: 0.6, level: 0.34, shape: 'triangle', attack: 0.05 }); s.hiss({ length: 0.5, level: 0.15, from: 900, attack: 0.05 }); }, { takes: 2, drift: 0.02 }),
  /** Card pieces hopping on to a wagon. */
  cargo: recipe(0.09, 0.22, 0.2, s => { for (let i = 0; i < 3; i++) s.knock(i * 0.055 + s.random() * 0.02, s.near(260 + i * 40, 0.2), 0.5, 0.05); s.hiss({ length: 0.1, level: 0.25, from: 1700, ragged: 80 }); }),
  /** Fuel rattling into a tin. */
  pour: recipe(0.18, 0.3, 0.16, s => { for (let i = 0; i < 9; i++) s.knock(s.random() * 0.22, 300 + s.random() * 700, 0.3, 0.03); }),
  /** Air let out as a train stops. */
  sigh: recipe(0.3, 0.5, 0.13, s => { s.hiss({ length: 0.45, level: 0.8, from: 3800, to: 900, attack: 0.03, q: 0.6 }); }),

  // Money, signals and trouble.

  /** A rubber stamp: ink pad, thump, and the paper under it. */
  stamp: recipe(0.1, 0.26, 0.42, s => { s.knock(0, s.near(150), 1, 0.12); s.tone({ from: 130, to: 62, length: 0.12, level: 0.7 }); s.hiss({ at: 0.004, length: 0.05, level: 0.6, from: 1300, to: 500 }); s.hiss({ at: 0.09, length: 0.05, level: 0.18, from: 2600, ragged: 160 }); }),
  /** The same stamp, and a coin of card or two. */
  coins: recipe(0.12, 0.42, 0.34, s => { s.knock(0, s.near(150), 0.7, 0.1); [1047, 1319, 1568].forEach((hz, i) => bar(s, 0.05 + i * 0.055, hz, 0.3, 0.2)); }, { takes: 3, drift: 0.02 }),
  /** A signal arm dropping on its peg. */
  flick: recipe(0.06, 0.1, 0.15, s => { s.pluck(0, s.near(520, 0.08), 0.07, 0.6, 0.8); s.knock(0.03, s.near(700), 0.5, 0.03); }),
  /** A flag going up over a train in trouble: a drooping string. */
  flag: recipe(0.8, 0.6, 0.32, s => { s.pluck(0, 262, 0.4, 0.8, 0.6); s.pluck(0.15, 208, 0.45, 0.8, 0.5); s.crumple({ length: 0.12, level: 0.4, rate: 300, low: 900, high: 4000 }); }, { takes: 2, drift: 0 }),
  /** No. Two dull knuckles on card. */
  no: recipe(0.18, 0.22, 0.32, s => { s.knock(0, 170, 0.9, 0.07); s.knock(0.09, 140, 0.9, 0.09); }, { takes: 2, drift: 0.02 }),

  // Building.

  /** A small detent as the shape under the pointer grows by a square. */
  tick: recipe(0.03, 0.04, 0.1, s => { s.knock(0, s.near(900, 0.06), 0.5, 0.02); }),
  /** Strips of card pressed down one after the other. */
  lay: recipe(0.08, 0.42, 0.4, s => { for (let i = 0; i < 5; i++) s.knock(i * 0.045, s.near(210 + i * 34), 0.5, 0.05); s.hiss({ length: 0.22, level: 0.4, from: 900, to: 2600, ragged: 110, attack: 0.02 }); s.knock(0.24, 150, 0.8, 0.1); }),
  /** Something unfolding and standing up. */
  build: recipe(0.1, 0.62, 0.46, s => { s.crumple({ length: 0.3, level: 0.9, rate: 230, low: 900, high: 5500, settle: 0.8 }); s.hiss({ length: 0.24, level: 0.6, from: 600, to: 3200, attack: 0.05, ragged: 70 }); s.knock(0.3, 175, 0.9, 0.14); [523, 784].forEach((hz, i) => bar(s, 0.33 + i * 0.07, hz, 0.35, 0.25)); }, { takes: 3, drift: 0.02 }),
  /** Folded flat and swept off the table. */
  remove: recipe(0.1, 0.5, 0.34, s => { s.knock(0, s.near(240), 0.7, 0.06); s.crumple({ length: 0.16, level: 0.9, rate: 320, low: 700, high: 4200 }); s.hiss({ at: 0.13, length: 0.3, level: 0.7, from: 900, to: 4200, attack: 0.08, ragged: 60 }); }),

  // The big moments.

  /** A whole sheet turning over: a long unfolding rustle, and a boom as it lands. */
  sheet: recipe(1, 2.6, 0.7, s => {
    s.hiss({ length: 1.5, level: 0.8, from: 380, to: 2400, attack: 0.5, ragged: 34 });
    s.crumple({ length: 1.6, level: 0.8, rate: 150, low: 600, high: 5200, settle: 0.9 });
    s.tone({ at: 1.42, from: 96, to: 38, length: 0.6, level: 1.3 }); s.knock(1.42, 88, 1, 0.3);
    [392, 523, 659, 784, 1047].forEach((hz, i) => bar(s, 1.55 + i * 0.1, hz, 0.42, 0.55));
  }, { takes: 1, drift: 0 }),
  /** A sticker pressed into the book. */
  sticker: tune(0.6, 1.5, 0.5, s => {
    s.hiss({ length: 0.09, level: 0.9, from: 2200, to: 4800, ragged: 190, attack: 0.004 });
    s.knock(0.3, 130, 1, 0.2); s.tone({ at: 0.3, from: 160, to: 55, length: 0.2, level: 0.8 });
    [659, 880, 1109, 1319].forEach((hz, i) => bar(s, 0.42 + i * 0.09, hz, 0.55, 0.6));
    s.crumple({ at: 0.45, length: 0.7, level: 0.35, rate: 120, low: 2500, high: 8000, settle: 1.5 });
  }),
  /** A step of the guide done. */
  done: tune(0.3, 0.6, 0.3, s => { [523, 659, 784].forEach((hz, i) => bar(s, i * 0.07, hz, 0.6, 0.35)); }),

  // Cards and people.

  /** A card sliding on to the table, or off it. */
  open: recipe(0.08, 0.2, 0.2, s => { s.hiss({ length: 0.15, level: 0.8, from: 900, to: 3000, attack: 0.03, ragged: 90 }); s.knock(0.13, 300, 0.3, 0.05); }),
  ping: recipe(0.2, 0.7, 0.3, s => { bar(s, 0, 988, 0.7, 0.5); bar(s, 0.11, 1319, 0.6, 0.5); }, { takes: 1, drift: 0 }),
  chat: recipe(0.2, 0.2, 0.22, s => { s.knock(0, 420, 0.6, 0.06); s.knock(0.07, 560, 0.5, 0.06); }, { takes: 2 }),
  /** A fingertip on card. */
  click: recipe(0.03, 0.06, 0.2, s => { s.knock(0, s.near(760, 0.08), 0.6, 0.035); s.hiss({ length: 0.012, level: 0.7, from: 3400, attack: 0.0003 }); }),
};

/** One take of a sound, as samples at `rate`. The same name, rate and take always give the same sound. */
export function render(name: string, rate: number, take = 0) {
  const r = EFFECTS[name];
  let seed = take + 1;
  for (const c of name) seed = Math.imul(seed, 31) + c.charCodeAt(0);
  const sheet = new Sheet(rate, r.seconds, seeded(seed));
  r.make(sheet);
  sheet.table();
  return sheet.finish(r.peak);
}
