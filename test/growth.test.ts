import { describe, expect, it } from 'vitest';
import { GROWTH } from '../src/sim/data.ts';
import { houses, stage, supplied } from '../src/sim/growth.ts';
import { cell } from '../src/sim/grid.ts';
import { Sim, type Town } from '../src/sim/sim.ts';

/** Feeds a town well for `n` minutes. */
function feed(s: Sim, t: Town, n: number) {
  for (let i = 0; i < n; i++) { t.got = 100; s.advance(s.now + 60); }
}

describe('towns that grow', () => {
  it('counts good minutes, and a poor one only holds things up', () => {
    const t = { buildings: [] } as unknown as Town;
    for (let i = 0; i < GROWTH.minutes - 1; i++) { t.got = GROWTH.need; expect(supplied(t)).toBe(false); }
    t.got = 0;
    expect(supplied(t)).toBe(false);
    expect(t.fed).toBe(GROWTH.minutes - 1);
    t.got = GROWTH.need;
    expect(supplied(t)).toBe(true);
  });
  it('builds houses on clear ground, keeps them through saving, and stops', () => {
    const s = Sim.fresh(1), t = [...s.towns.values()][0], were = t.buildings.length;
    const before = new Set(s.track.cells.keys()), laid = new Set(s.track.levels.keys());
    feed(s, t, 80);
    expect(stage(t)).toBe(1);
    expect(t.buildings.slice(were).every(b => b.id === 'cottage' || b.id === 'garden')).toBe(true);
    t.built = GROWTH.town.built;
    feed(s, t, 500);
    expect(stage(t)).toBe(3);
    expect(houses(t)).toBeGreaterThan(30);
    for (const id of ['terrace', 'chapel', 'townhall', 'townhouse', 'garden']) expect(t.buildings.some(b => b.id === id), id).toBe(true);
    console.log('grew to', houses(t));
    for (const b of t.buildings.slice(were)) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const c = cell(b.x + i, b.y + j);
      expect(before.has(c) || laid.has(c)).toBe(false);
      expect(s.track.cells.get(c)).toBe(-1 - t.id);
    }
    const back = Sim.load(JSON.parse(JSON.stringify(s.save())));
    const u = back.towns.get(t.id)!;
    expect(u.buildings).toEqual(t.buildings);
    expect(u.shelf.bread!.cap).toBe(t.shelf.bread!.cap);
    const b = u.buildings.at(-1)!;
    expect(back.track.cells.get(cell(b.x, b.y))).toBe(-1 - u.id);
  });
});
