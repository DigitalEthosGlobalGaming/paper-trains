import { describe, expect, it } from 'vitest';
import { BUILDINGS, RARE_SITES } from '../src/sim/data.ts';
import { STATION_UPGRADES } from '../src/sim/progress.ts';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, game, must, town } from './helpers.ts';

describe('far-off lands', () => {
  it('turn up further out, each with what its kind should have', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = Sim.fresh(seed) as any;
      for (const [sx, sy] of [[2, 0], [3, 1], [0, 3], [-3, -2], [4, 0]]) {
        // Sheets nearer in come first, so the trades they make are there to build on.
        for (const [x, y] of [[1, 0], [1, 1], [2, 1], [2, -1], [-2, 0], [0, 2]]) if (!s.sheet(x, y)) s.sheets.set(`${x},${y}`, s.draw(x, y));
        const sheet = s.draw(sx, sy), plan = sheet.plan;
        if (!sheet.land) continue;
        seen.add(sheet.land);
        if (sheet.land === 'city') expect(plan.map((t: any) => t.buildings.filter((b: any) => b.id === 'tenement').length)).toEqual([10]);
        else expect(plan.length).toBeLessThanOrEqual(1);
        if (sheet.land === 'rare' && plan[0]) expect(RARE_SITES).toContain(plan[0].site);
        for (const t of plan) seen.add(t.site ?? 'town');
      }
    }
    expect([...seen].filter(x => ['lake', 'city', 'rare'].includes(x)).sort()).toEqual(['city', 'lake', 'rare']);
    expect(RARE_SITES.every(id => BUILDINGS[id].ring === 99)).toBe(true);
    expect(game().s.sheets.size).toBeGreaterThan(0);
  }, 60000);
});

describe('industry upgrades', () => {
  it('go on industries only, in order, and make more', () => {
    const { s, p } = firstLine();
    const pit = town(s, 'Sootwell Pit') as any, home = town(s, 'Thistleford');
    (s as any).force(pit);
    p.has.push('machinery', 'masterworks', 'crane');
    expect(s.command(p.id, { k: 'upgrade', town: home.id, what: 'machinery' })).toBe('That can’t be built there');
    expect(s.command(p.id, { k: 'upgrade', town: pit.id, what: 'crane' })).toBe('That can’t be built there');
    expect(s.command(p.id, { k: 'upgrade', town: pit.id, what: 'masterworks' })).toBe('It needs machinery first');
    must(s, p, { k: 'upgrade', town: pit.id, what: 'machinery' });
    const before = pit.wait.coal.cap;
    pit.building.got = { ...STATION_UPGRADES.machinery.bill };
    (s as any).raised(pit);
    expect(pit.upgrades).toEqual(['machinery']);
    expect(pit.wait.coal.cap).toBe(Math.round(before * 1.5));
  });
});
