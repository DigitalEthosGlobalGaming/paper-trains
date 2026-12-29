/**
 * What slopes do to a train. It climbs slower and burns more, and runs down faster and burns less. The server works
 * motion out with these, and screens use the same sums for the fuel gauge.
 */
import { len, nz } from './grid.ts';
import type { Path } from './sim.ts';

export const HILLS = {
  /** Speed lost on a slope of a step a square: this much for any train, and more the nearer it is to all it can pull. */
  drag: 0.3, weight: 0.2,
  /** Never slower than this share of its speed, so that no train is left on a hill for good. */
  slowest: 0.45,
  /** Speed gained going down. */
  push: 0.2,
  /** Extra fuel for each step climbed, and what's saved for each step down, in squares' worth. */
  burn: 1, coast: 0.65,
};

function at(p: Path, s: number) {
  const c = p.c;
  let lo = 0, hi = c.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s + 1e-6) lo = m; else hi = m - 1; }
  return lo;
}
const flat = new WeakMap<number[], boolean>();
/** Whether there's any slope on a path at all, which on most there isn't. */
export function sloped(p: Path) {
  let v = flat.get(p.n);
  if (v === undefined) flat.set(p.n, (v = p.n.every(n => nz(n) === nz(p.n[0]))));
  return !v;
}
/** How steeply a train with its front at `s` is climbing, in steps a square, from -1 to 1. It changes only as an end of the train reaches a new square. */
export function grade(p: Path, s: number, size: number) {
  if (!sloped(p)) return 0;
  const last = p.n.length - 1, head = Math.min(last, at(p, s) + 1), tail = at(p, Math.max(p.c[0], s - size));
  return Math.max(-1, Math.min(1, (nz(p.n[head]) - nz(p.n[tail])) / size));
}
/** The next place along that the grade could change, for a front now at `s`. */
export function nextGrade(p: Path, s: number, size: number) {
  const last = p.n.length - 1, head = at(p, s), tail = at(p, Math.max(p.c[0], s - size));
  const a = head < last ? p.c[head + 1] : Infinity, b = tail < last ? p.c[tail + 1] + size : Infinity;
  return Math.min(a, b);
}
/** What the slope multiplies top speed and pull by, for a train carrying `load` of what it can pull. */
export const slow = (g: number, load: number) => (g > 0 ? Math.max(HILLS.slowest, 1 - g * (HILLS.drag + HILLS.weight * Math.min(1.5, load))) : 1 - g * HILLS.push);

/** Squares' worth of fuel used by one square of track that climbs `dz` steps over its length `l`. */
const rate = (dz: number, l: number) => 1 + ((dz > 0 ? HILLS.burn : HILLS.coast) * dz) / l;

/** The rate of each segment of a sloped path, worked out once. Paths never change once made. */
const rates = new WeakMap<number[], Float64Array>();
function ratesOf(p: Path) {
  let r = rates.get(p.n);
  if (!r) {
    rates.set(p.n, (r = new Float64Array(p.d.length)));
    for (let i = 0; i < p.d.length; i++) r[i] = rate(nz(p.n[i + 1]) - nz(p.n[i]), len(p.d[i]));
  }
  return r;
}
/** Squares' worth of fuel used between two places on a path. */
export function effort(p: Path, from: number, to: number): number {
  if (to < from) return -effort(p, to, from);
  let sum = to - from;
  if (!sloped(p)) return sum;
  const r = ratesOf(p);
  for (let i = at(p, from); i < p.d.length && p.c[i] < to; i++) {
    const over = Math.min(to, p.c[i + 1]) - Math.max(from, p.c[i]);
    if (over > 0) sum += over * (r[i] - 1);
  }
  return sum;
}
/** How far along a path `fuel` squares' worth takes a train from `from`. */
export function reach(p: Path, from: number, fuel: number): number {
  if (!sloped(p)) return from + fuel;
  let s = from, left = fuel;
  const rs = ratesOf(p);
  for (let i = at(p, from); i < p.d.length; i++) {
    const far = p.c[i + 1] - s;
    if (far <= 0) continue;
    const r = rs[i];
    if (far * r >= left) return s + left / r;
    left -= far * r;
    s = p.c[i + 1];
  }
  return s + left;
}
