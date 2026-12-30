/** Towns that grow: how well supplied a town has to be, and where its next house can go. */
import { GROWTH, type BuildingId } from './data.ts';
import { cell, hash } from './grid.ts';
import { held, type Board } from './rules.ts';
import { WATER } from './terrain.ts';
import type { Town } from './sim.ts';
import { gateRects, type Placed } from './world.ts';
import type { Rect } from './terrain.ts';

/** The kinds of building a town adds as it grows. */
const ADDED = new Set<BuildingId>(['cottage', 'terrace', 'shop', 'inn', 'townhouse', 'chapel', 'townhall', 'garden']);
export const added = (id: BuildingId) => ADDED.has(id);
/** A city is as built up as it gets, and doesn't grow. */
export const isCity = (t: Town) => t.buildings.some(b => b.id === 'tenement');
/** How many buildings a town has added. */
export const houses = (t: Town) => t.buildings.filter(b => added(b.id)).length;
/** The goods a minute that count as well supplied, with `n` buildings added. */
export const growNeed = (n: number) => Math.min(GROWTH.top, GROWTH.need + GROWTH.each * n);
/** The good minutes the next building takes. */
export const growMinutes = (n: number) => GROWTH.minutes + Math.floor(n / GROWTH.slower);
/** 1 for a hamlet, 2 for a village, 3 for a town. */
export function stage(t: Town) {
  const n = houses(t), built = t.built ?? 0;
  return n >= GROWTH.town.added && built >= GROWTH.town.built ? 3 : n >= GROWTH.village.added && built >= GROWTH.village.built ? 2 : 1;
}
/** What a town puts up next. */
export function nextBuilding(t: Town, seed: number): BuildingId {
  const n = houses(t), at = stage(t), roll = hash(n, seed + t.id, 41), count = (id: BuildingId) => t.buildings.filter(b => b.id === id).length;
  if (n % 6 === 4) return 'garden';
  if (at === 1) return 'cottage';
  if (at === 3 && !count('chapel')) return 'chapel';
  if (at === 3 && !count('townhall')) return 'townhall';
  const mix: [BuildingId, number][] = at === 2 ? [['cottage', 0.25], ['terrace', 0.35], ['shop', 0.2], ['inn', 0.2]] : [['townhouse', 0.55], ['terrace', 0.25], ['shop', 0.2]];
  let left = roll;
  for (const [id, share] of mix) if ((left -= share) < 0) return (id === 'inn' && count('inn') >= 2) || (id === 'shop' && count('shop') >= 4) ? 'terrace' : id;
  return mix[0][0];
}

/** Counts off a minute, and says whether the town is ready to build. A poor minute only holds things up. */
export function supplied(t: Town) {
  const n = houses(t), need = growNeed(n), got = t.got ?? 0, have = got + (t.spare ?? 0);
  t.got = 0;
  if (n >= GROWTH.most) { t.spare = 0; return false; }
  if (have >= need) { t.fed = Math.min(growMinutes(n), (t.fed ?? 0) + 1); t.spare = Math.min(2 * need, have - need); }
  else t.spare = got;
  return (t.fed ?? 0) >= growMinutes(n);
}

const PLATFORM_END = 6, REACH = 20;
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
 * A place for a town's next building: two squares by two of dry, level ground near the others, with room round it, so that
 * it never lands on anything anyone has built. A village and a town let their own buildings stand against each other, so
 * that they close up into streets. It keeps clear of the ends of the platforms and the ways to the gates.
 */
export function cottageSpot(b: Board, t: Town, level: number, seed: number, id: BuildingId = 'cottage'): Placed | undefined {
  const cx = Math.floor(t.x), cy = Math.floor(t.y), close = stage(t) > 1, found: [number, number, number][] = [];
  for (let y = cy - REACH; y <= cy + REACH; y++) for (let x = cx - REACH; x <= cx + REACH; x++) {
    // Near the middle, and near something already standing, with enough chance in it that no two towns look alike.
    let beside = REACH;
    for (const q of t.buildings) beside = Math.min(beside, Math.hypot(x + 1 - (q.x + q.w / 2), y + 1 - (q.y + q.h / 2)));
    found.push([Math.hypot(x + 1 - t.x, y + 1 - t.y) + 0.7 * beside + 6 * hash(x, y, seed + t.id), x, y]);
  }
  found.sort((a, c) => a[0] - c[0]);
  const fits = (x: number, y: number) => {
    if (inTheWay(t, x, y, 2)) return false;
    for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
      const inside = i >= 0 && i < 2 && j >= 0 && j < 2;
      if (held(b, x + i, y + j) && !(close && !inside && b.track.cells.get(cell(x + i, y + j)) === -1 - t.id)) return false;
      if (inside && (b.ground.kind(x + i, y + j) === WATER || b.ground.high(x + i, y + j) !== level)) return false;
    }
    return true;
  };
  const spot = found.find(([, x, y]) => fits(x, y));
  if (!spot) return;
  const [, x, y] = spot;
  const front = t.along ? (x < t.x ? 1 : 3) : y < t.y ? 0 : 2;
  return { id, x, y, w: 2, h: 2, turn: hash(x, y, seed + 7) < 0.25 ? (front + (hash(x, y, seed + 8) < 0.5 ? 1 : 3)) % 4 : front, look: Math.floor(hash(x, y, seed) * 8) };
}
