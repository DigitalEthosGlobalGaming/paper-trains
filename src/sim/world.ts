/** Laying out sheets: where towns go, what they make, and what's waiting on the other side of the next one. */
import { BUILDINGS, SHEET, type BuildingId, type GoodId } from './data.ts';
import { hash } from './grid.ts';
import type { Rect, Shaped } from './terrain.ts';

export interface Placed { id: BuildingId; x: number; y: number; w: number; h: number; /** Which way the front looks: 0 down the screen, then clockwise. */ turn: number; look: number }
export interface TownPlan { name: string; x: number; y: number; along: 0 | 2; length: number; buildings: Placed[];
  /** An industry standing on its own, and what it takes to open it. */
  site?: BuildingId; need?: Partial<Record<GoodId, number>> }
export interface Sheet {
  sx: number;
  sy: number;
  open: boolean;
  biome: number;
  /** Before anything was dearer. */
  price: number;
  order: [GoodId, number][];
  paid: number;
  got: Partial<Record<GoodId, number>>;
  clear: Rect[];
  /** Ground that players have raised, lowered or levelled. */
  shaped?: Shaped;
  /** The oversized thing cut out as a hint. */
  hint: BuildingId;
  /** What's on it. Screens aren't told until it's open. */
  plan?: TownPlan[];
  /** A far-off land of its own kind: much water round one industry, a city, or somewhere rare. */
  land?: 'lake' | 'city' | 'rare';
}
export const GATE = { length: 8, inset: 3 };
const S = SHEET.size;

const FIRST = 'Thistle Cinder Oak Bram Hazel Fern Alder Moss Copper Willow Larch Rook Heather Marl Tansy Birch Sorrel Pebble Quill Wren Ash Bracken Clover Damson Elder Flint Gorse Harrow Ivy Juniper Kettle Linden Mallow Nettle Otter Primrose Rowan Sedge Teasel Umber Vetch Wicker Yarrow Barley Button Candle Dove Ember'.split(' ');
const LAST = 'ford moor ham ton bury wick field dale stead worth combe ley mere bridge by hurst'.split(' ');
export function townName(seed: number, used: Set<string>): string {
  for (let i = 0; ; i++) {
    const a = FIRST[Math.floor(hash(seed, i, 71) * FIRST.length)], b = LAST[Math.floor(hash(seed, i, 72) * LAST.length)];
    const n = a + b + (i > 60 ? ` ${i}` : '');
    if (!used.has(n) && a.at(-1) !== b[0]) return n;
  }
}

const GATES = 'Lantern Foxglove Pilgrim Drover Saddler Magpie Tollhouse Cobbler Weaver Kingfisher Postbox Tinker Almanac Bramley Chandler Dovecote Falconer Glover Harvest Inkwell Kestrel Ladder Marigold Nightjar Orchard Packhorse Quarry Ribbon Sexton Thimble Vintner Whistle Bellows Compass Heron Mason Pepper Sundial Tanner Windmill'.split(' ');
export function gateName(seed: number, used: (name: string) => boolean): string {
  for (let i = 0; ; i++) { const n = `${GATES[Math.floor(hash(seed, i, 73) * GATES.length)]} Gate${i > 120 ? ` ${i}` : ''}`; if (!used(n)) return n; }
}

/** Lays a town out: two platforms either side of an island, with buildings above and below. */
export function planTown(name: string, x: number, y: number, along: 0 | 2, length: number, ids: BuildingId[], seed: number): TownPlan {
  if (ids.includes('tenement')) return planCity(name, x, y, along, length, ids, seed);
  const buildings: Placed[] = [];
  // Rows above and below the platforms, filled from the middle.
  const rows = [{ v: -4, u: 0, turn: 0 }, { v: 5, u: 0, turn: 2 }];
  const at = [0, 0];
  const houses = ids.filter(i => i === 'houses').length;
  const order = [...ids].sort((a, b) => Number(a === 'houses') - Number(b === 'houses'));
  order.forEach((id, i) => {
    const [w, h] = BUILDINGS[id].size;
    const r = at[0] <= at[1] ? 0 : 1;
    const u = at[r];
    at[r] += w + 1;
    const v = r ? rows[1].v : rows[0].v + (2 - h);
    const start = Math.floor((length - 5) / 2) - (houses > 2 ? 2 : 0);
    const [px, py, pw, ph] = along === 0 ? [x + start + u, y + v, w, h] : [x + v, y + start + u, h, w];
    buildings.push({ id, x: px, y: py, w: pw, h: ph, turn: along === 0 ? (r ? 2 : 0) : r ? 1 : 3, look: Math.floor(hash(seed, i, 5) * 3) });
  });
  return { name, x, y, along, length, buildings };
}
/** A city is several streets deep on both sides of its station: the first listed stand nearest the middle. */
function planCity(name: string, x: number, y: number, along: 0 | 2, length: number, ids: BuildingId[], seed: number): TownPlan {
  const spots: [number, number, number, number][] = [];
  // Four streets, two a side, each set a little off the last so that nothing lines up like a chessboard.
  [-4, 5, -7, 8].forEach((v, row) => {
    for (let c = 0; c < 6; c++) {
      // In pairs that share a wall, with an alley between one pair and the next.
      const u = Math.floor(length / 2) - 7 + c * 2 + Math.floor(c / 2) + Math.floor(hash(seed, row, 41) * 2);
      spots.push([Math.abs(u + 1 - length / 2) + (row > 1 ? 4 : 0) + 3 * hash(seed, row * 8 + c, 43), u, v, row]);
    }
  });
  spots.sort((a, b) => a[0] - b[0]);
  const buildings = ids.map((id, i): Placed => {
    const [, u, v, row] = spots[i], [w, h] = BUILDINGS[id].size, far = row % 2;
    const [px, py, pw, ph] = along === 0 ? [x + u, y + v, w, h] : [x + v, y + u, h, w];
    return { id, x: px, y: py, w: pw, h: ph, turn: along === 0 ? (far ? 2 : 0) : far ? 1 : 3, look: Math.floor(hash(seed, i, 5) * 3) };
  });
  return { name, x, y, along, length, buildings };
}
/** Ground a town needs kept flat. */
export function townRect(t: TownPlan): Rect {
  let x0 = t.x - 3, y0 = t.y - 3, x1 = t.x + 3, y1 = t.y + 3;
  if (t.along === 0) x1 += t.length; else y1 += t.length;
  for (const b of t.buildings) { x0 = Math.min(x0, b.x - 1); y0 = Math.min(y0, b.y - 1); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
/** Where the gate stands on each side of a sheet: right, down, left, up. */
export function gateAt(sx: number, sy: number, side: number): { x: number; y: number; dir: 0 | 2 } {
  const mid = S / 2 - GATE.length / 2, far = S - 1 - GATE.inset;
  const [x, y, dir] = [[far, mid, 2], [mid, far, 0], [GATE.inset, mid, 2], [mid, GATE.inset, 0]][side];
  return { x: sx * S + x, y: sy * S + y, dir: dir as 0 | 2 };
}
export const SIDES: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export function gateRects(sx: number, sy: number): Rect[] {
  return SIDES.map((_, i) => { const g = gateAt(sx, sy, i); return g.dir ? [g.x - 1, g.y - 3, 3, GATE.length + 7] : [g.x - 3, g.y - 1, GATE.length + 7, 3]; });
}

/** Chooses industries for a sheet: ones that can be supplied by what's around already, rarest first. */
export function chooseIndustries(ring: number, count: number, made: Map<BuildingId, number>, seed: number): BuildingId[] {
  const out: BuildingId[] = [];
  const have = new Map(made);
  const goods = () => { const s = new Set<GoodId>(); for (const [b, n] of have) if (n) for (const [g] of BUILDINGS[b].outputs) s.add(g); return s; };
  for (let i = 0; i < count; i++) {
    const can = goods();
    let best: BuildingId = 'forester', most = -1;
    for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
      const b = BUILDINGS[id];
      if (id === 'houses' || id === 'cottage' || id === 'post' || b.ring > ring || out.includes(id)) continue;
      if (b.inputs.some(([g, , use]) => use === 'needs' && !can.has(g))) continue;
      const score = (0.5 + hash(seed, i, BUILDINGS[id].name.length * 7 + b.ring)) / (1 + (have.get(id) ?? 0) * 1.6) + b.ring * 0.08;
      if (score > most) [best, most] = [id, score];
    }
    out.push(best);
    have.set(best, (have.get(best) ?? 0) + 1);
  }
  return out;
}
