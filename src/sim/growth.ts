/** Towns that grow: how well supplied a town has to be, and where its next house can go. */
import { GROWTH, TRACK } from './data.ts';
import { cell, hash, node, nz } from './grid.ts';
import { held, type Board } from './rules.ts';
import { WATER } from './terrain.ts';
import type { Town } from './sim.ts';
import { gateRects, type Placed } from './world.ts';
import type { Rect } from './terrain.ts';

/** How many houses a town has added. */
export const houses = (t: Town) => t.buildings.filter(b => b.id === 'cottage').length;
/** The goods a minute that count as well supplied, with `n` houses added. */
export const growNeed = (n: number) => GROWTH.need + GROWTH.each * n;
/** The good minutes the next house takes. */
export const growMinutes = (n: number) => GROWTH.minutes + GROWTH.longer * n;

/** Counts off a minute, and says whether the town is ready to build. A poor minute only holds things up. */
export function supplied(t: Town) {
  const n = houses(t), need = growNeed(n), got = t.got ?? 0, have = got + (t.spare ?? 0);
  t.got = 0;
  if (n >= GROWTH.most) { t.spare = 0; return false; }
  if (have >= need) { t.fed = Math.min(growMinutes(n), (t.fed ?? 0) + 1); t.spare = Math.min(2 * need, have - need); }
  else t.spare = got;
  return (t.fed ?? 0) >= growMinutes(n);
}

const PLATFORM_END = 6, REACH = 14;
/** Whether a square of ground `size` wide is beside the platforms' ends or in a way to a gate, where nothing should go. */
function inTheWay(t: Town, x: number, y: number, size: number) {
  const px = t.along ? t.x - 1 : t.x - t.length / 2, py = t.along ? t.y - t.length / 2 : t.y - 1;
  const ends: Rect = t.along ? [px - 1, py - PLATFORM_END, 5, t.length + 2 * PLATFORM_END + 1] : [px - PLATFORM_END, py - 1, t.length + 2 * PLATFORM_END + 1, 5];
  return [ends, ...gateRects(t.sx, t.sy)].some(([rx, ry, w, h]) => x < rx + w && x + size > rx && y < ry + h && y + size > ry);
}
/** Free squares near a town for it to put something pretty on, a different few each time. */
export function prettySpots(b: Board, t: Town, level: number, seed: number, count: number): [number, number][] {
  const near: [number, number, number][] = [];
  for (const q of t.buildings) for (let y = q.y - 1; y <= q.y + q.h; y++) for (let x = q.x - 1; x <= q.x + q.w; x++)
    if (!held(b, x, y) && !inTheWay(t, x, y, 1) && b.ground.kind(x, y) !== WATER && b.ground.high(x, y) === level) near.push([hash(x, y, seed), x, y]);
  near.sort((a, c) => a[0] - c[0]);
  const out: [number, number][] = [];
  for (const [, x, y] of near) if (out.length < count && !out.some(([i, j]) => Math.abs(i - x) < 2 && Math.abs(j - y) < 2)) out.push([x, y]);
  return out;
}
/**
 * The nearest place for a house: two squares by two of dry, level ground with a clear square all round, so that it never
 * lands on anything anyone has built. It keeps clear of the ends of the platforms and the ways to the gates.
 */
export function cottageSpot(b: Board, t: Town, level: number, seed: number): Placed | undefined {
  const fits = (x: number, y: number) => {
    if (inTheWay(t, x, y, 2)) return false;
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
      if (held(b, x + i, y + j)) return false;
      const inside = i >= 0 && i < 2 && j >= 0 && j < 2;
      if (inside && (b.ground.kind(x + i, y + j) === WATER || b.ground.high(x + i, y + j) !== level)) return false;
    }
    return true;
  };
  // The nearest that fits, with a little chance mixed in. A square is only looked over if it would beat the best so far.
  const cx = Math.floor(t.x), cy = Math.floor(t.y);
  let spot: [x: number, y: number] | undefined, best = Infinity;
  for (let y = cy - REACH; y <= cy + REACH; y++) for (let x = cx - REACH; x <= cx + REACH; x++) {
    const far = Math.hypot(x + 1 - t.x, y + 1 - t.y);
    if (far >= best) continue;
    const score = far + 4 * hash(x, y, seed + t.id);
    if (score < best && fits(x, y)) { best = score; spot = [x, y]; }
  }
  if (!spot) return;
  const [x, y] = spot;
  return { id: 'cottage', x, y, w: 2, h: 2, turn: t.along ? (x < t.x ? 1 : 3) : y < t.y ? 0 : 2, look: Math.floor(hash(x, y, seed) * 8) };
}
