/**
 * The time of day, the weather and the wind. All of it follows from the world's clock and seed, so everyone at one table
 * sees the same, and none of it changes how anything runs.
 */
import { hash } from '../../sim/grid.ts';

/** Seconds in a day and a night. */
export const DAY = 720;
/** Seconds each spell of weather lasts, and takes to turn into the next. */
export const SPELL = 150, TURN = 20;
export type Weather = 'clear' | 'cloudy' | 'rain' | 'mist' | 'snow';
export interface Sky {
  /** 0 in full day, 1 in the middle of the night. */
  night: number;
  /** Low warm light, as the sun comes up or goes down. */
  dusk: number;
  /** How much of each sort of weather there is, from 0 to 1. */
  cloud: number; rain: number; mist: number; snow: number;
  /** How hard it blows, and which way, in squares a second. */
  wind: { x: number; z: number; strength: number };
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A new world starts in clear weather. */
export function spell(n: number, seed: number): Weather {
  if (n <= 0) return 'clear';
  const r = hash(n, seed & 0xffff, 91);
  return r < 0.56 ? 'clear' : r < 0.74 ? 'cloudy' : r < 0.88 ? 'rain' : r < 0.95 ? 'mist' : 'snow';
}
export function skyAt(now: number, seed: number, cycle = true, weather = true): Sky {
  // The morning is a third of the way from dawn, so a new world has a good long day ahead of it.
  const d = cycle ? (((now / DAY + 0.14) % 1) + 1) % 1 : 0.3;
  // Day until .62, evening, night from .72 to .93, then dawn.
  const night = d < 0.5 ? 1 - smooth(-0.07, 0.05, d) : smooth(0.62, 0.74, d) * (1 - smooth(0.93, 1.05, d));
  const dusk = Math.max(0, 1 - Math.abs(d - 0.65) / 0.08, 1 - Math.min(d, 1 - d) / 0.08);
  const n = Math.floor(Math.max(0, now) / SPELL), k = weather ? smooth(SPELL - TURN, SPELL, Math.max(0, now) - n * SPELL) : 0;
  const a = weather ? spell(n, seed) : 'clear', b = weather ? spell(n + 1, seed) : 'clear';
  const of = (w: Weather) => Number(a === w) * (1 - k) + Number(b === w) * k;
  const rain = of('rain'), snow = of('snow'), mist = of('mist'), cloud = clamp(of('cloudy') + rain + snow * 0.8 + mist * 0.5);
  const turn = 0.6 + Math.sin(now / 97) * 0.7 + hash(seed & 0xffff, 1, 92) * 6, strength = clamp(0.5 + Math.sin(now / 31) * 0.18 + Math.sin(now / 13) * 0.08 + rain * 0.4 + cloud * 0.1);
  return { night, dusk, cloud, rain, mist, snow, wind: { x: Math.cos(turn) * strength, z: Math.sin(turn) * strength, strength } };
}
