/**
 * What the sound effects are made of: paper, card, string, tape and a little electricity. Each one writes
 * samples into a sheet, so a sound is worked out once and then played like a recording. Nothing here touches
 * Web Audio, so it runs in tests too.
 */

export type Random = () => number;

/** A small seeded generator, so each take of a sound is different and can be made again. */
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pass = 'low' | 'high' | 'band';

export interface Hiss {
  at?: number;
  length: number;
  level: number;
  pass?: Pass;
  /** What the noise is filtered to in hertz, and where that slides. */
  from: number;
  to?: number;
  /** How narrow the filter is. */
  q?: number;
  attack?: number;
  /** Stick and slip, in catches a second: what makes tearing tape sound ragged. */
  ragged?: number;
}

export interface Crumple {
  at?: number;
  length: number;
  level: number;
  /** Creases a second. */
  rate: number;
  /** The pitch range of the creases. */
  low: number;
  high: number;
  /** Above 1 they come mostly at the start, as when something is crushed. */
  settle?: number;
}

export interface Tone {
  at?: number;
  length: number;
  level: number;
  from: number;
  to?: number;
  shape?: 'sine' | 'triangle' | 'saw';
  attack?: number;
}

export class Sheet {
  readonly data: Float32Array;
  readonly rate: number;
  readonly random: Random;

  constructor(rate: number, seconds: number, random: Random) {
    this.rate = rate;
    this.data = new Float32Array(Math.ceil(rate * seconds));
    this.random = random;
  }

  /** A little off, so no two takes match. */
  near(value: number, spread = 0.06) {
    return value * (1 - spread + this.random() * spread * 2);
  }

  /** Adds `sample(seconds since at, how far through)` for `length` seconds. */
  private add(at: number, length: number, sample: (t: number, p: number) => number) {
    const start = Math.max(0, Math.round(at * this.rate));
    const count = Math.round(length * this.rate);
    for (let i = 0; i < count && start + i < this.data.length; i++)
      this.data[start + i] += sample(i / this.rate, i / count);
  }

  /** Filtered noise: air, paper sliding, tape. */
  hiss(h: Hiss) {
    const filter = biquad(this.rate, h.pass ?? 'band', h.q ?? 0.9);
    const attack = h.attack ?? 0.002;
    let n = 0;
    let grip = 1;
    let until = 0;
    this.add(h.at ?? 0, h.length, (t, p) => {
      if (n++ % 32 === 0) filter.tune(h.from * ((h.to ?? h.from) / h.from) ** p);
      if (h.ragged && t >= until) {
        grip = 0.1 + this.random() * 0.9;
        until = t + (0.4 + this.random() * 1.2) / h.ragged;
      }
      const fade = Math.min(1, t / attack) * (1 - p) ** 2;
      return filter.run(this.random() * 2 - 1) * h.level * fade * grip;
    });
  }

  /** Lots of tiny creases giving way: crumpling, rustling and crackling. */
  crumple(c: Crumple) {
    const total = Math.round(c.rate * c.length);
    for (let i = 0; i < total; i++) {
      const when = this.random() ** (c.settle ?? 1);
      this.hiss({
        at: (c.at ?? 0) + when * c.length,
        length: 0.002 + this.random() * 0.008,
        level: c.level * this.random() ** 2 * (1 - when * 0.6),
        from: c.low * (c.high / c.low) ** this.random(),
        q: 1.5,
        attack: 0.0003,
      });
    }
  }

  /** A struck object ringing at several pitches at once. `modes` are [hertz, loudness, seconds]. */
  ring(at: number, level: number, modes: [number, number, number][]) {
    for (const [hz, share, decay] of modes) {
      const pitch = this.near(hz, 0.015);
      this.add(at, decay, (t, p) => {
        const fade = Math.min(1, t / 0.0008) * Math.exp(-5 * p) * (1 - p);
        return Math.sin(2 * Math.PI * pitch * t) * level * share * fade;
      });
    }
  }

  /** A flat piece of card or wood being knocked. `size` is its lowest pitch. */
  knock(at: number, size: number, level: number, length = 0.12) {
    this.ring(at, level, [
      [size, 1, length],
      [size * 2.31, 0.55, length * 0.6],
      [size * 3.87, 0.3, length * 0.4],
    ]);
    this.hiss({ at, length: 0.012, level: level * 0.9, from: size * 9, pass: 'low', q: 0.7 });
  }

  /** A plucked string or rubber band (Karplus and Strong's method). Higher `bright` is more wiry. */
  pluck(at: number, hz: number, length: number, level: number, bright = 0.5) {
    const loop = new Float32Array(Math.max(2, Math.round(this.rate / hz)));
    let soft = 0;
    for (let i = 0; i < loop.length; i++) {
      soft += (this.random() * 2 - 1 - soft) * (0.25 + bright * 0.75);
      loop[i] = soft;
    }
    // Loses 60 dB over the length, whatever the pitch.
    const keep = 0.001 ** (1 / (hz * length));
    let i = 0;
    this.add(at, length, (_, p) => {
      const out = loop[i];
      loop[i] = keep * (out * (0.5 + bright * 0.45) + loop[(i + 1) % loop.length] * (0.5 - bright * 0.45));
      i = (i + 1) % loop.length;
      return out * level * (1 - p ** 4);
    });
  }

  /** A pitched sound that can slide: thumps, hums and buzzes. */
  tone(o: Tone) {
    let turns = 0;
    const attack = o.attack ?? 0.003;
    this.add(o.at ?? 0, o.length, (t, p) => {
      turns += (o.from * ((o.to ?? o.from) / o.from) ** p) / this.rate;
      const x = turns % 1;
      const wave =
        o.shape === 'saw'
          ? 2 * x - 1
          : o.shape === 'triangle'
            ? 1 - 4 * Math.abs(x - 0.5)
            : Math.sin(2 * Math.PI * x);
      return wave * o.level * Math.min(1, t / attack) * (1 - p) ** 2;
    });
  }

  /** A few quick reflections, as off a table top, so nothing sounds like it's inside your head. */
  table(amount = 0.18) {
    const dry = this.data.slice();
    for (const [seconds, share] of [
      [0.011, 1],
      [0.019, 0.7],
      [0.031, 0.5],
    ]) {
      const late = Math.round(seconds * this.rate);
      let soft = 0;
      for (let i = late; i < dry.length; i++) {
        soft += (dry[i - late] - soft) * 0.45;
        this.data[i] += soft * amount * share;
      }
    }
  }

  /** Sets the loudest point to `peak`, and ends on silence. */
  finish(peak: number) {
    const fade = Math.round(this.rate * 0.008);
    let top = 0;
    for (const v of this.data) top = Math.max(top, Math.abs(v));
    const gain = top ? peak / top : 0;
    for (let i = 0; i < this.data.length; i++)
      this.data[i] *= gain * Math.min(1, (this.data.length - 1 - i) / fade);
    return this.data;
  }
}

/** A second-order filter, from Robert Bristow-Johnson's cookbook. */
function biquad(rate: number, pass: Pass, q: number) {
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return {
    tune(hz: number) {
      const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
      const cos = Math.cos(w);
      const alpha = Math.sin(w) / (2 * q);
      const a0 = 1 + alpha;
      const [n0, n1, n2] =
        pass === 'low'
          ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2]
          : pass === 'high'
            ? [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2]
            : [alpha, 0, -alpha];
      b0 = n0 / a0;
      b1 = n1 / a0;
      b2 = n2 / a0;
      a1 = (-2 * cos) / a0;
      a2 = (1 - alpha) / a0;
    },
    run(x: number) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    },
  };
}
