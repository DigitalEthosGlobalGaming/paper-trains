import { seeded, Sheet } from './material.ts';

/**
 * One recipe for each thing that can be heard, built from the things on the table: paper, card, string and
 * tape, with a spark for whatever runs on power. `gap` is the shortest time between two of the same, so fifty
 * Bolts firing at once sound like a volley and not like static. `peak` is how loud it is in the mix.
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

export const EFFECTS: Record<string, Recipe> = {
  // Towers, by what they shoot.

  /** A rubber band let go, and the flick of the card it threw. */
  bolt: recipe(0.07, 0.16, 0.3, s => {
    s.pluck(0, s.near(330, 0.1), 0.14, 0.8, 0.7);
    s.hiss({ length: 0.03, level: 0.9, from: 4200, to: 1800 });
    s.knock(0.004, s.near(620), 0.25, 0.04);
  }),
  /** The hollow thoomp of a cardboard tube. */
  mortar: recipe(0.15, 0.42, 0.55, s => {
    s.tone({ from: s.near(190), to: 62, length: 0.22, level: 0.9 });
    s.ring(0, 0.5, [
      [s.near(118), 1, 0.36],
      [s.near(236), 0.4, 0.2],
    ]);
    s.hiss({ length: 0.14, level: 0.8, pass: 'low', from: 900, to: 200 });
    s.crumple({ at: 0.01, length: 0.08, level: 0.35, rate: 250, low: 600, high: 2200 });
  }),
  /** The loudest thing on the board: a paper bag bursting, a wire snapping taut and the thud under it. */
  rail: recipe(0.2, 0.75, 0.85, s => {
    s.hiss({ length: 0.06, level: 1.6, pass: 'high', from: 2500, q: 0.7, attack: 0.0003 });
    s.tone({ from: 2400, to: 90, shape: 'saw', length: 0.2, level: 0.35 });
    s.pluck(0.004, s.near(82), 0.7, 0.9, 0.85);
    s.tone({ from: 120, to: 38, length: 0.55, level: 1.1 });
    s.crumple({ at: 0.03, length: 0.4, level: 0.6, rate: 260, low: 1200, high: 6000, settle: 1.8 });
  }),
  /** Cellophane crackling, with a glassy glint on it. */
  frost: recipe(0.18, 0.4, 0.22, s => {
    s.crumple({ length: 0.22, level: 1, rate: 420, low: 5000, high: 11000, settle: 1.4 });
    for (const [at, hz] of [
      [0, 2350],
      [0.035, 3140],
      [0.075, 3960],
    ])
      s.ring(at, 0.14, [[s.near(hz), 1, 0.26]]);
  }),
  /** Two party poppers, one just after the other. */
  flak: recipe(0.09, 0.19, 0.38, s => {
    for (const at of [0, s.near(0.055, 0.2)]) {
      s.hiss({ at, length: 0.05, level: 1.2, from: s.near(1800, 0.2), to: 600, attack: 0.0003 });
      s.knock(at, s.near(260, 0.15), 0.5, 0.05);
      s.crumple({ at: at + 0.012, length: 0.05, level: 0.45, rate: 200, low: 2500, high: 7000 });
    }
  }),
  /** A slurp up a paper straw. */
  siphon: recipe(0.25, 0.3, 0.2, s => {
    s.hiss({ length: 0.28, level: 1, from: 350, to: 2400, q: 6, attack: 0.09, ragged: 45 });
    s.tone({ from: s.near(260), to: 780, length: 0.26, level: 0.12, attack: 0.1 });
  }),
  /** A spark jumping: dry crackles and a short buzz. */
  arc: recipe(0.1, 0.18, 0.28, s => {
    s.crumple({ length: 0.13, level: 1.4, rate: 500, low: 2500, high: 9000 });
    s.tone({ from: s.near(130), to: 90, shape: 'saw', length: 0.12, level: 0.25 });
    s.hiss({ length: 0.02, level: 0.7, pass: 'high', from: 5000, attack: 0.0003 });
  }),
  /** A tight wire singing. */
  lance: recipe(0.16, 0.34, 0.26, s => {
    const hz = s.near(440, 0.03);
    s.pluck(0, hz, 0.32, 0.8, 0.9);
    s.pluck(0.006, hz * 1.503, 0.26, 0.5, 0.9);
    s.tone({ from: hz * 2, to: hz * 1.96, length: 0.24, level: 0.18, attack: 0.02 });
  }),
  /** A whoosh of flame with paper curling in it. */
  wildfire: recipe(0.25, 0.45, 0.3, s => {
    s.hiss({ length: 0.42, level: 1, from: 380, to: 1900, q: 1.2, attack: 0.1 });
    s.crumple({ at: 0.08, length: 0.33, level: 1, rate: 90, low: 1500, high: 5000 });
  }),

  // What happens to the board and the horde.

  /** A cardboard box stamped flat. */
  blast: recipe(0.09, 0.45, 0.45, s => {
    s.tone({ from: s.near(130), to: 42, length: 0.26, level: 0.9 });
    s.knock(0, s.near(150, 0.15), 0.6, 0.18);
    s.crumple({ length: 0.34, level: 1, rate: 300, low: 400, high: 3800, settle: 2 });
    s.hiss({ length: 0.22, level: 0.6, pass: 'low', from: 1400, to: 150 });
  }),
  /** Sparks hopping from one runner to the next. */
  chain: recipe(0.12, 0.22, 0.24, s => {
    for (let i = 0; i < 4; i++) {
      const at = i * 0.035;
      s.hiss({ at, length: 0.018, level: 1 - i * 0.15, pass: 'high', from: s.near(4500, 0.3) });
      s.ring(at, 0.2, [[s.near(1500 + i * 280), 1, 0.05]]);
    }
  }),
  /** Grass catching. */
  ignite: recipe(0.3, 0.6, 0.3, s => {
    s.hiss({ length: 0.5, level: 0.8, pass: 'low', from: 250, to: 1700, attack: 0.15 });
    s.crumple({ at: 0.1, length: 0.48, level: 1.2, rate: 70, low: 900, high: 4500 });
  }),
  /** Scissors, and the paper parting. */
  cut: recipe(0.2, 0.36, 0.45, s => {
    for (const [at, hz] of [
      [0, 2900],
      [0.075, 2300],
    ]) {
      s.ring(at, 0.35, [
        [hz, 1, 0.07],
        [hz * 1.47, 0.6, 0.05],
      ]);
      s.hiss({ at, length: 0.02, level: 1, pass: 'high', from: 3500 });
    }
    s.hiss({ at: 0.09, length: 0.22, level: 0.9, from: 1400, to: 4200, ragged: 130 });
  }),
  /** A paper runner crumpled up. */
  death: recipe(
    0.06,
    0.16,
    0.22,
    s => {
      s.crumple({ length: 0.12, level: 1, rate: 380, low: 900, high: s.near(5200, 0.25), settle: 1.6 });
      s.knock(0, s.near(240, 0.25), 0.18, 0.05);
    },
    { takes: 8, drift: 0.14 },
  ),
  /** Something heavy gets through, tears the card and two low strings sag, so losing lives is never missed. */
  leak: recipe(
    0.35,
    0.8,
    0.7,
    s => {
      s.tone({ from: 160, to: 42, length: 0.35, level: 1 });
      s.knock(0, 95, 0.7, 0.25);
      s.hiss({ at: 0.02, length: 0.34, level: 1.1, from: 2600, to: 700, ragged: 70 });
      s.pluck(0.04, 220, 0.45, 0.8, 0.8);
      s.pluck(0.2, 155.6, 0.6, 0.9, 0.8);
    },
    { drift: 0 },
  ),
  /** A crease being folded into something. */
  trait: recipe(0.3, 0.3, 0.2, s => {
    for (const at of [0, 0.11]) {
      s.hiss({ at, length: 0.09, level: 0.8, from: 900, to: 2600, attack: 0.04, ragged: 160 });
      s.knock(at + 0.08, s.near(at ? 480 : 360), 0.4, 0.06);
    }
  }),
  /** A card tower set down on the table and taped. */
  built: recipe(0.05, 0.3, 0.42, s => {
    s.knock(0, s.near(170), 0.9, 0.16);
    s.hiss({ length: 0.05, level: 0.5, pass: 'low', from: 1600, to: 500 });
    s.knock(s.near(0.07, 0.15), s.near(410), 0.4, 0.07);
    s.hiss({ at: 0.13, length: 0.12, level: 0.35, from: 3000, to: 4800, ragged: 120, attack: 0.02 });
  }),
  /** Tape peeled off and a couple of coins. */
  sold: recipe(0.05, 0.5, 0.32, s => {
    s.hiss({ length: 0.13, level: 0.8, from: 1800, to: 4500, ragged: 140, attack: 0.02 });
    for (const [at, hz] of [
      [0.12, 2090],
      [0.19, 2790],
    ])
      s.ring(at, 0.45, [
        [hz, 1, 0.26],
        [hz * 1.53, 0.5, 0.18],
      ]);
  }),
  /** A strip of tape pulled tight, then three rising notes. */
  upgraded: recipe(
    0.05,
    0.62,
    0.36,
    s => {
      s.hiss({ length: 0.1, level: 0.5, from: 1200, to: 4200, ragged: 130, attack: 0.02 });
      [523, 659, 784].forEach((hz, i) => bar(s, 0.08 + i * 0.07, hz, 0.6));
      s.ring(0.22, 0.12, [[1568, 1, 0.35]]);
    },
    { takes: 2, drift: 0 },
  ),
  /** A patch of rock cleared away: grit and a scrape of card. */
  rubble: recipe(0.15, 0.45, 0.4, s => {
    for (let i = 0; i < 6; i++) s.knock(s.random() * 0.25, 160 + s.random() * 420, 0.5, 0.06);
    s.crumple({ length: 0.4, level: 0.8, rate: 180, low: 500, high: 3000, settle: 1.5 });
  }),
  /** A wave on its way: three beats on a cardboard drum and a paper kazoo. */
  wave: tune(1, 1.1, 0.5, s => {
    for (const [at, level] of [
      [0, 0.7],
      [0.2, 0.7],
      [0.4, 1],
    ]) {
      s.tone({ at, from: 130, to: 70, length: 0.18, level });
      s.knock(at, 105, level * 0.6, 0.16);
    }
    for (const [hz, level] of [
      [147, 0.22],
      [148.6, 0.18],
      [221, 0.1],
    ]) {
      s.tone({ at: 0.4, from: hz * 0.96, to: hz, shape: 'saw', length: 0.65, level, attack: 0.06 });
      s.tone({ at: 0.4, from: hz * 4, length: 0.55, level: level * 0.2, attack: 0.08 });
    }
  }),
  /** The wave held off: a run up the toy xylophone. */
  cleared: tune(1, 0.85, 0.36, s => {
    [392, 523, 659, 784].forEach((hz, i) => bar(s, i * 0.09, hz, 0.6, 0.5));
  }),
  /** The xylophone, the strings and a handful of confetti. */
  won: tune(3, 2.2, 0.5, s => {
    [523, 659, 784, 1047, 784, 1047].forEach((hz, i) =>
      bar(s, [0, 0.14, 0.28, 0.42, 0.66, 0.8][i], hz, 0.6, 0.7),
    );
    for (const hz of [262, 330, 392]) s.pluck(0.8, hz, 1.3, 0.4, 0.6);
    s.crumple({ at: 0.8, length: 1.2, level: 0.5, rate: 110, low: 2500, high: 8000, settle: 1.5 });
  }),
  /** Slack strings stepping down, and the board screwed up. */
  lost: tune(3, 2.2, 0.5, s => {
    [220, 185, 147, 110].forEach((hz, i) => s.pluck(i * 0.28, hz, 1.2, 0.8, 0.55));
    s.tone({ at: 1.1, from: 70, to: 40, length: 0.8, level: 0.7 });
    s.crumple({ at: 1.1, length: 0.8, level: 0.7, rate: 200, low: 500, high: 3500, settle: 1.8 });
  }),
  // Opening a packet of stickers.

  /** A little more of a paper packet tearing. */
  rip: recipe(0.03, 0.14, 0.34, s => {
    s.hiss({ length: 0.09, level: 0.9, from: s.near(2200, 0.2), to: 4800, ragged: 190, attack: 0.004 });
    s.crumple({ length: 0.1, level: 0.7, rate: 500, low: 1800, high: 8000 });
  }),
  /** Card sliding out of an envelope. */
  slide: recipe(0.2, 0.4, 0.26, s => {
    s.hiss({ length: 0.32, level: 0.8, from: 700, to: 3600, attack: 0.12, ragged: 90 });
  }),
  /** A sticker turned over: three bright bars and a shake of confetti. */
  reveal: tune(0.3, 1.1, 0.42, s => {
    [659, 880, 1319].forEach((hz, i) => bar(s, i * 0.07, hz, 0.6, 0.6));
    s.crumple({ at: 0.1, length: 0.6, level: 0.4, rate: 130, low: 2500, high: 8000, settle: 1.5 });
  }),
  /** A palm coming down on a page. */
  slap: recipe(0.1, 0.35, 0.7, s => {
    s.hiss({ length: 0.04, level: 1.4, from: 3000, to: 900, attack: 0.0003 });
    s.knock(0, s.near(130), 1, 0.2);
    s.tone({ from: 160, to: 55, length: 0.2, level: 0.8 });
  }),

  /** A fingertip on card. */
  click: recipe(0.03, 0.06, 0.22, s => {
    s.knock(0, s.near(760, 0.08), 0.6, 0.035);
    s.hiss({ length: 0.012, level: 0.7, from: 3400, attack: 0.0003 });
  }),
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
