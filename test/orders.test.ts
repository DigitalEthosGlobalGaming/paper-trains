import { describe, expect, it } from 'vitest';
import { canRemove, TOWN_OWNED } from '../src/sim/track.ts';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, must, TWO } from './helpers.ts';

describe('special orders', () => {
  it('are pinned up, filled by trains, paid for, and put something up that can be taken away', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
    const seen = new Set<string>();
    let paid = 0, saved: Sim | undefined;
    for (let i = 0; i < 3600; i++) {
      s.advance(s.now + 1);
      for (const e of s.news.events.splice(0)) {
        if (e.k === 'wanted') { seen.add('wanted'); if (!saved) { saved = Sim.load(JSON.parse(JSON.stringify(s.save()))); expect(saved.towns.get(e.town)!.orders).toEqual(s.towns.get(e.town)!.orders); } }
        if (e.k === 'filled') { seen.add('filled'); paid += e.shares.reduce((a, x) => a + x[1], 0); }
      }
      for (const t of s.towns.values()) expect((t.orders ?? []).length).toBeLessThanOrEqual(2);
    }
    expect([...seen]).toEqual(['wanted', 'filled']);
    expect(paid).toBeGreaterThan(0);
    const put = [...s.track.stops.values()].filter(x => x.kind === 'decor' && x.owner === TOWN_OWNED);
    expect(put.length).toBeGreaterThan(0);
    expect(canRemove(put[0], p.id)).toBe(true);
    must(s, p, { k: 'remove', edges: [], signals: [], stops: [put[0].id] });
    expect(s.track.stops.has(put[0].id)).toBe(false);
  });
});
