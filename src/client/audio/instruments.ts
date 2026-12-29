import { seeded, type Random } from './material.ts';

/**
 * The band: plucked strings, wooden and metal bars, winds, bowed strings, brass and drums. Each one works a
 * note out as samples, so it is made once and then played like a recording. Nothing here touches Web Audio,
 * so it runs in tests too, and there are no sound files to download or license.
 */
export const INSTRUMENTS = [
  'guitar',
  'pizz',
  'bass',
  'marimba',
  'glock',
  'flute',
  'reed',
  'strings',
  'brass',
  'kick',
  'brush',
  'hat',
  'shaker',
  'timpani',
  'block',
] as const;
export type Instrument = (typeof INSTRUMENTS)[number];

/** The rate notes are worked out at. Plenty for these, and a third less to hold than 48 kHz. */
export const RATE = 32000;

const TABLE = 2048;
const tables = new Map<string, Float32Array>();

/** One cycle with these harmonics, the first being the note itself. Reading it is far cheaper than sines. */
function cycle(name: string, harmonics: number[]) {
  let table = tables.get(name);
  if (table) return table;
  table = new Float32Array(TABLE + 1);
  for (let h = 0; h < harmonics.length; h++)
    if (harmonics[h])
      for (let i = 0; i <= TABLE; i++)
        table[i] += harmonics[h] * Math.sin((2 * Math.PI * (h + 1) * i) / TABLE);
  tables.set(name, table);
  return table;
}

const read = (table: Float32Array, phase: number) => {
  const x = (phase - Math.floor(phase)) * TABLE;
  const i = x | 0;
  return table[i] + (table[i + 1] - table[i]) * (x - i);
};

export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** A string plucked and left to ring. `bright` is how hard the pick is. */
function string(data: Float32Array, hz: number, ring: number, bright: number, random: Random) {
  const period = RATE / hz;
  // The averaging in the loop adds half a sample of delay.
  const delay = period - 0.5;
  const whole = Math.floor(delay);
  const part = delay - whole;
  const line = new Float32Array(whole + 2);
  let soft = 0;
  for (let i = 0; i < line.length; i++) {
    soft += bright * (random() * 2 - 1 - soft);
    line[i] = soft;
  }
  const keep = Math.exp(-6.9 / (ring * hz));
  const out = new Float32Array(data.length);
  for (let n = 0; n < data.length; n++) {
    let v: number;
    if (n <= whole) v = line[n];
    else {
      const a = out[n - whole] * (1 - part) + out[n - whole - 1] * part;
      const b = out[n - whole - 1] * (1 - part) + (n > whole + 1 ? out[n - whole - 2] : 0) * part;
      v = (keep * (a + b)) / 2;
    }
    out[n] = v;
    data[n] += v;
  }
}

/** Struck partials, each dying away at its own speed: [times the note, level, seconds to ring]. */
function struck(data: Float32Array, hz: number, partials: [number, number, number][]) {
  for (const [times, level, ring] of partials) {
    const f = hz * times;
    if (f > RATE / 2.2) continue;
    const step = (2 * Math.PI * f) / RATE;
    const fade = Math.exp(-6.9 / (ring * RATE));
    let amp = level;
    for (let n = 0; n < data.length && amp > 0.0005; n++) {
      data[n] += amp * Math.sin(step * n);
      amp *= fade;
    }
  }
}

/** Noise through one band, for breath, brushes and beaters. */
function hiss(data: Float32Array, random: Random, level: number, low: number, high: number, ring: number) {
  const a = 1 - Math.exp((-2 * Math.PI * high) / RATE);
  const b = 1 - Math.exp((-2 * Math.PI * low) / RATE);
  let top = 0;
  let bottom = 0;
  const fade = Math.exp(-6.9 / (ring * RATE));
  let amp = level;
  for (let n = 0; n < data.length && amp > 0.0005; n++) {
    top += a * (random() * 2 - 1 - top);
    bottom += b * (top - bottom);
    data[n] += amp * (top - bottom);
    amp *= fade;
  }
}

/** A drum skin: a tone that drops as it settles. */
function skin(data: Float32Array, from: number, to: number, drop: number, ring: number, level = 1) {
  let phase = 0;
  for (let n = 0; n < data.length; n++) {
    const t = n / RATE;
    phase += (2 * Math.PI * (to + (from - to) * Math.exp(-t / drop))) / RATE;
    data[n] += level * Math.exp((-6.9 * t) / ring) * Math.sin(phase);
  }
}

interface Held {
  table: Float32Array;
  /** Voices, as cents away from the note. */
  voices: number[];
  attack: number;
  release: number;
  /** Depth and speed of the wobble, and how long before it starts. */
  vibrato: number;
}

/** A note that lasts as long as it is held: bowed or blown. */
function held(data: Float32Array, hz: number, seconds: number, h: Held, random: Random) {
  for (const cents of h.voices) {
    const base = (hz * 2 ** (cents / 1200)) / RATE;
    let phase = random();
    const wobble = 5 + random();
    for (let n = 0; n < data.length; n++) {
      const t = n / RATE;
      const depth = h.vibrato * Math.min(1, Math.max(0, (t - 0.18) / 0.3));
      phase += base * (1 + depth * Math.sin(2 * Math.PI * wobble * t));
      const rise = Math.min(1, t / h.attack);
      const fall = t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / h.release);
      data[n] += (rise * fall * read(h.table, phase)) / h.voices.length;
    }
  }
}

/** Brass gets brighter the harder it's blown, so it opens up after the note starts. */
function brass(data: Float32Array, hz: number, seconds: number, random: Random) {
  const dull = cycle('brass-dull', [1, 0.45, 0.2, 0.08]);
  const bright = cycle('brass-bright', [1, 0.8, 0.65, 0.5, 0.4, 0.3, 0.22, 0.16, 0.11, 0.08]);
  for (const cents of [-6, 5]) {
    const base = (hz * 2 ** (cents / 1200)) / RATE;
    let phase = random();
    for (let n = 0; n < data.length; n++) {
      const t = n / RATE;
      phase += base * (1 + 0.004 * Math.min(1, Math.max(0, t - 0.25)) * Math.sin(2 * Math.PI * 5.2 * t));
      const rise = Math.min(1, t / 0.045);
      const fall = t < seconds ? 1 : Math.max(0, 1 - (t - seconds) / 0.12);
      const open = Math.min(1, t / 0.09) * (0.55 + 0.45 * Math.exp(-t / 0.5));
      data[n] += 0.5 * rise * fall * ((1 - open) * read(dull, phase) + open * read(bright, phase));
    }
  }
}

/** Whether a note stops when the player lets go. The others ring on by themselves. */
export const sustains = (i: Instrument) => i === 'flute' || i === 'reed' || i === 'strings' || i === 'brass';

const DRUMS = new Set<Instrument>(['kick', 'brush', 'hat', 'shaker', 'block']);
export const unpitched = (i: Instrument) => DRUMS.has(i);

/** One note, loudest sample 1. `seconds` is how long it is held, for the instruments that are. */
export function renderNote(instrument: Instrument, midi: number, seconds: number): Float32Array<ArrayBuffer> {
  const random = seeded(midi * 31 + INSTRUMENTS.indexOf(instrument) * 977);
  const hz = hertz(midi);
  const lasting = {
    guitar: 2.2,
    pizz: 0.8,
    bass: 1.4,
    marimba: 1.1,
    glock: 1.8,
    flute: seconds + 0.12,
    reed: seconds + 0.1,
    strings: seconds + 0.4,
    brass: seconds + 0.12,
    kick: 0.35,
    brush: 0.22,
    hat: 0.08,
    shaker: 0.1,
    timpani: 1.3,
    block: 0.12,
  }[instrument];
  const data = new Float32Array(Math.ceil(lasting * RATE));
  switch (instrument) {
    case 'guitar':
      string(data, hz, 2.6, 0.55, random);
      struck(data, hz, [[1, 0.25, 1.2]]);
      break;
    case 'pizz':
      string(data, hz, 0.7, 0.35, random);
      struck(data, hz, [[1, 0.3, 0.4]]);
      break;
    case 'bass':
      struck(data, hz, [
        [1, 1, 1.5],
        [2, 0.35, 0.8],
        [3, 0.12, 0.4],
        [4, 0.05, 0.2],
      ]);
      hiss(data, random, 0.25, 200, 1200, 0.03);
      break;
    case 'marimba':
      struck(data, hz, [
        [1, 1, 1],
        [3.93, 0.25, 0.22],
        [9.2, 0.07, 0.07],
      ]);
      hiss(data, random, 0.12, 800, 4000, 0.015);
      break;
    case 'glock':
      struck(data, hz, [
        [1, 1, 1.8],
        [2.76, 0.3, 0.7],
        [5.4, 0.1, 0.25],
      ]);
      break;
    case 'flute':
      held(
        data,
        hz,
        seconds,
        {
          table: cycle('flute', [1, 0.22, 0.09, 0.03]),
          voices: [0],
          attack: 0.07,
          release: 0.12,
          vibrato: 0.006,
        },
        random,
      );
      hiss(data, random, 0.09, hz, hz * 3, lasting * 1.5);
      break;
    case 'reed':
      held(
        data,
        hz,
        seconds,
        {
          table: cycle('reed', [1, 0.12, 0.55, 0.1, 0.3, 0.06, 0.14, 0.03, 0.06]),
          voices: [-4, 4],
          attack: 0.045,
          release: 0.1,
          vibrato: 0.003,
        },
        random,
      );
      break;
    case 'strings':
      held(
        data,
        hz,
        seconds,
        {
          table: cycle('strings', [1, 0.5, 0.33, 0.22, 0.16, 0.11, 0.08, 0.05, 0.03]),
          voices: [-11, 0, 9],
          attack: Math.min(0.18, seconds / 2),
          release: 0.4,
          vibrato: 0.004,
        },
        random,
      );
      break;
    case 'brass':
      brass(data, hz, seconds, random);
      break;
    case 'kick':
      skin(data, 140, 52, 0.035, 0.3);
      hiss(data, random, 0.3, 500, 3000, 0.012);
      break;
    case 'brush':
      hiss(data, random, 1, 1200, 5200, 0.17);
      skin(data, 230, 180, 0.02, 0.09, 0.35);
      break;
    case 'hat':
      hiss(data, random, 1, 6000, 14000, 0.06);
      break;
    case 'shaker':
      hiss(data, random, 1, 3500, 9000, 0.09);
      for (let n = 0; n < data.length; n++) data[n] *= Math.min(1, n / (RATE * 0.02));
      break;
    case 'timpani':
      skin(data, hz * 1.12, hz, 0.06, 1.2);
      struck(data, hz, [
        [1.5, 0.3, 0.5],
        [1.99, 0.18, 0.35],
      ]);
      hiss(data, random, 0.35, 80, 700, 0.06);
      break;
    case 'block':
      struck(data, 880, [
        [1, 1, 0.08],
        [1.52, 0.6, 0.05],
      ]);
      break;
  }
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  // No click where the note ends.
  const tail = Math.min(data.length, Math.floor(RATE * 0.02));
  for (let n = 0; n < data.length; n++) data[n] /= top || 1;
  for (let n = 0; n < tail; n++) data[data.length - 1 - n] *= n / tail;
  return data;
}
