/**
 * How a train moves between two moments of news. It speeds up, holds its speed, and brakes to stop at `x`, all as plain
 * arithmetic, so the server never nudges trains along and a screen can work out where one is at any instant by itself.
 */
export interface Motion {
  /** When this began, how far along its way the front was, and how fast it was going. */
  t: number; s: number; v: number;
  /** Speeding up, braking, and top speed. */
  a: number; b: number; m: number;
  /** Where it will stop if nothing changes. */
  x: number;
  phases?: Phase[];
}
type Phase = [t: number, s: number, v: number, a: number];
const EPS = 1e-9;

function solve(p: Motion): Phase[] {
  if (p.phases) return p.phases;
  const out: Phase[] = [];
  let { t, s, v } = p;
  const add = (a: number, dt: number) => {
    if (dt <= EPS) return;
    out.push([t, s, v, a]);
    s += v * dt + (a * dt * dt) / 2;
    v = Math.max(0, v + a * dt);
    t += dt;
  };
  const d = p.x - s;
  if (d > EPS) {
    if (v > 0 && (v * v) / (2 * p.b) >= d) add(-(v * v) / (2 * d), (2 * d) / v);
    else {
      if (v > p.m) add(-p.b, (v - p.m) / p.b);
      const left = p.x - s;
      const top = Math.min(Math.max(p.m, v), Math.sqrt((2 * p.a * p.b * left + p.b * v * v) / (p.a + p.b)));
      add(p.a, (top - v) / p.a);
      add(0, (p.x - s - (v * v) / (2 * p.b)) / v);
      add(-p.b, v / p.b);
    }
  }
  out.push([t, p.x > p.s ? p.x : p.s, 0, 0]);
  return (p.phases = out);
}
/** When it comes to rest. */
export const endOf = (p: Motion) => solve(p).at(-1)![0];
function phase(p: Motion, t: number): Phase {
  const l = solve(p);
  let i = l.length - 1;
  while (i > 0 && l[i][0] > t) i--;
  return l[i];
}
export function placeAt(p: Motion, t: number): number {
  const [t0, s, v, a] = phase(p, t);
  const dt = Math.max(0, t - t0);
  return s + v * dt + (a * dt * dt) / 2;
}
export function speedAt(p: Motion, t: number): number {
  const [t0, , v, a] = phase(p, t);
  return Math.max(0, v + a * Math.max(0, t - t0));
}
/** When the front gets to `s`, or never. */
export function timeAt(p: Motion, s: number): number {
  const l = solve(p);
  if (s <= p.s) return p.t;
  if (s > l.at(-1)![1] + 1e-7) return Infinity;
  for (let i = 0; i < l.length - 1; i++) {
    const [t0, s0, v, a] = l[i];
    if (s > l[i + 1][1] && i < l.length - 2) continue;
    const d = s - s0;
    if (Math.abs(a) < EPS) return t0 + d / v;
    const r = Math.sqrt(Math.max(0, v * v + 2 * a * d));
    return Math.min(l[i + 1][0], t0 + (2 * d) / (v + r));
  }
  return l.at(-1)![0];
}
export const still = (t: number, s: number): Motion => ({ t, s, v: 0, a: 1, b: 1, m: 1, x: s });
