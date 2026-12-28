/** Where a train is drawn along its path. It rounds each corner on the same curve as the track. */
import { DX, DY, len, nx, ny, nz } from '../../sim/grid.ts';
import type { Path } from '../../sim/sim.ts';
import { STEP } from './ground.ts';

export interface Spot { x: number; y: number; z: number }
export function indexAt(p: Path, s: number) {
  const c = p.c;
  let lo = 0, hi = c.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= s) lo = m; else hi = m - 1; }
  return lo;
}
/** The place a distance along a path, with the height of the ground the track lies on. */
export function sample(p: Path, s: number, out: Spot): Spot {
  const last = p.n.length - 1;
  if (s <= 0 || !last) { const n = p.n[0]; out.x = nx(n); out.z = ny(n); out.y = nz(n) * STEP; return out; }
  if (s >= p.c[last]) { const n = p.n[last]; out.x = nx(n); out.z = ny(n); out.y = nz(n) * STEP; return out; }
  const i = indexAt(p, s), f = (s - p.c[i]) / len(p.d[i]);
  const j = f < 0.5 ? i : i + 1, u = f < 0.5 ? 0.5 + f : f - 0.5;
  const n = p.n[j], x = nx(n), z = ny(n), y = nz(n) * STEP;
  const has0 = j > 0, has1 = j < last;
  if (!has0 || !has1) {
    // The first or last half of the way is straight.
    const e = has1 ? j : j - 1, a = p.n[e], b = p.n[e + 1], q = has1 ? f : f;
    out.x = nx(a) + (nx(b) - nx(a)) * q; out.z = ny(a) + (ny(b) - ny(a)) * q; out.y = (nz(a) + (nz(b) - nz(a)) * q) * STEP;
    return out;
  }
  const d0 = p.d[j - 1], d1 = p.d[j], a = (1 - u) * (1 - u), c = u * u, m = 1 - a - c;
  const ya = (y + nz(p.n[j - 1]) * STEP) / 2, yb = (y + nz(p.n[j + 1]) * STEP) / 2;
  out.x = a * (x - DX[d0] / 2) + m * x + c * (x + DX[d1] / 2);
  out.z = a * (z - DY[d0] / 2) + m * z + c * (z + DY[d1] / 2);
  out.y = a * ya + m * y + c * yb;
  return out;
}
