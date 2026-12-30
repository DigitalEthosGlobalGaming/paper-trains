/** Names and models for the things beside the track and in towns, which are built in crafted.ts and town.ts. */
import { CRAFTED, VARIED, VERSIONS, whole } from './crafted.ts';
import type { BuildingId } from '../../sim/data.ts';
import type { Recipe } from './models.ts';
import { platform as partedPlatform, HOMES, STREETS, TOWN } from './town.ts';
import { closed as shut, VILLAGE, WIDE } from './village.ts';
import { upgraded } from './rare.ts';

export type Structure = 'depot' | 'coal' | 'diesel' | 'siding' | 'yard' | 'waypoint' | 'substation' | 'block' | 'chain' | 'priority';
const made = new Map<string, Recipe>();
const once = (name: string, make: () => Recipe) => { let r = made.get(name); if (!r) made.set(name, (r = make())); return { name, make: r }; };
/**
 * The model for one of them, under a name that's different for each look, for keeping drawn copies by. `v` is which of
 * the model's small variations: see `version` in crafted.ts.
 */
export function structure(id: Structure, v = 0): { name: string; make: Recipe } {
  if (id in VARIED) return once(`${id}${v % VERSIONS}+`, () => whole(VARIED[id as keyof typeof VARIED](v % VERSIONS)));
  return once(`${id}+`, () => whole(CRAFTED[id as keyof typeof CRAFTED]));
}
/** A town's building or an industry. `look` is the one the world gave it, `v` which small variation it is, and `closed` one not opened yet. */
export function building(id: BuildingId, look: number, v = 0, closed = false, level = 0): { name: string; make: Recipe } {
  // There are twice as many streets as the world has looks.
  const l = id === 'houses' ? (look + 3 * (v & 1)) % STREETS : id === 'cottage' ? (look + v) % HOMES : v % VERSIONS;
  const make = VILLAGE[id] ?? TOWN[id];
  const up = () => (level ? upgraded(make(l), WIDE.has(id) ? 3 : 2, level) : make(l));
  return once(`${id}${l}${closed ? '-shut' : ''}${level ? `-up${level}` : ''}+`, () => whole(closed ? shut(id, make(l), l) : up()));
}
export const platform = (length: number, v = 0) => once(`platform${length}.${v % VERSIONS}+`, () => whole(partedPlatform(length, v % VERSIONS)));
