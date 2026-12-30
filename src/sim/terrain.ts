import { SHEET } from './data.ts';
import { cell, noise } from './grid.ts';

export const GRASS = 0, WATER = 1, FOREST = 2, ROCK = 3;
/** A rectangle kept flat and open: x, y, width, height. */
export type Rect = [number, number, number, number];
export interface Land { kind: Uint8Array; high: Uint8Array; /** Squares a player has shaped. */ shaped?: Uint8Array }
/** What players have done to a sheet's ground: the height of each square they've shaped, by its place on the sheet. */
export type Shaped = Record<number, number>;
const S = SHEET.size;

/** The land on one sheet. The same seed and clear spots always give the same land, so it's never sent or saved. */
export type Kind = 'lake' | 'city' | 'rare';
export function makeLand(seed: number, sx: number, sy: number, clear: Rect[], biome: number, land?: Kind): Land {
  const kind = new Uint8Array(S * S), high = new Uint8Array(S * S);
  const wet = land === 'lake' ? 0.53 : [0.27, 0.2, 0.34, 0.24][biome & 3], hilly = land === 'rare' ? 0.56 : [0.67, 0.6, 0.73, 0.64][biome & 3], woody = [0.6, 0.64, 0.6, 0.5][biome & 3];
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = sx * S + i, y = sy * S + j;
      const at = j * S + i;
      const edge = Math.min(i, j, S - 1 - i, S - 1 - j);
      let near = 99;
      for (const [rx, ry, rw, rh] of clear)
        near = Math.min(near, Math.max(rx - x, x - (rx + rw - 1), ry - y, y - (ry + rh - 1)));
      const h = noise(x / 13, y / 13, seed) * 0.7 + noise(x / 5, y / 5, seed + 1) * 0.3;
      const w = noise(x / 15, y / 15, seed + 2) * 0.75 + noise(x / 6, y / 6, seed + 3) * 0.25;
      const calm = near < 3 ? 0 : Math.min(1, (near - 2) / 4) * Math.min(1, edge / 4);
      if (near <= 1) continue;
      if (h * calm > hilly) high[at] = h * calm > hilly + 0.11 ? 6 : 3;
      else if (w < wet * calm) kind[at] = WATER;
      else {
        const f = noise(x / 7, y / 7, seed + 4) * 0.6 + noise(x / 2.5, y / 2.5, seed + 5) * 0.4;
        if (f > woody) kind[at] = FOREST;
        else if (noise(x / 3, y / 3, seed + 6) > 0.86) kind[at] = ROCK;
      }
    }
  // No lone squares of hill or water, which would look like mistakes.
  for (const [grid, test] of [[high, (v: number) => v > 0], [kind, (v: number) => v === WATER]] as const) {
    const was = grid.slice();
    for (let j = 1; j < S - 1; j++)
      for (let i = 1; i < S - 1; i++) {
        const at = j * S + i;
        if (!test(was[at])) continue;
        const n = Number(test(was[at - 1])) + Number(test(was[at + 1])) + Number(test(was[at - S])) + Number(test(was[at + S]));
        if (n < 2) grid[at] = 0;
      }
  }
  return { kind, high };
}

/** A sheet's land as it is now: what it was made with, and then whatever has been done to it. Shaped water is dry. */
export function landOf(seed: number, s: { sx: number; sy: number; clear: Rect[]; biome: number; shaped?: Shaped; land?: Kind }): Land {
  const l = makeLand(seed, s.sx, s.sy, s.clear, s.biome, s.land);
  if (!s.shaped) return l;
  l.shaped = new Uint8Array(S * S);
  for (const [k, h] of Object.entries(s.shaped)) {
    const at = Number(k);
    l.shaped[at] = 1; l.high[at] = h;
    if (l.kind[at] === WATER) l.kind[at] = GRASS;
  }
  return l;
}

/** The land that's face up. */
export class Ground {
  private sheets = new Map<number, Land>();
  static key(sx: number, sy: number) { return cell(sx, sy); }
  add(sx: number, sy: number, land: Land) { this.sheets.set(Ground.key(sx, sy), land); }
  land(sx: number, sy: number) { return this.sheets.get(Ground.key(sx, sy)); }
  private at(x: number, y: number): [Land, number] | undefined {
    const sx = Math.floor(x / S), sy = Math.floor(y / S);
    const l = this.sheets.get(Ground.key(sx, sy));
    return l && [l, (y - sy * S) * S + (x - sx * S)];
  }
  open(x: number, y: number) { return this.sheets.has(Ground.key(Math.floor(x / S), Math.floor(y / S))); }
  kind(x: number, y: number) { const a = this.at(x, y); return a ? a[0].kind[a[1]] : -1; }
  high(x: number, y: number) { const a = this.at(x, y); return a ? a[0].high[a[1]] : 0; }
}
