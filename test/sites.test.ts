import { describe, expect, it } from 'vitest';
import { SITES } from '../src/sim/data.ts';
import { Sim } from '../src/sim/sim.ts';
import { game, lay, must, town, step } from './helpers.ts';
import { platformEnd } from '../src/sim/track.ts';

describe('industries', () => {
  it('start closed, open when what they ask for is brought, and then make it', () => {
    const { s, p } = game();
    const home = town(s, 'Thistleford'), pit = town(s, 'Sootwell Pit');
    expect(town(s, 'Cindermoor').wait.coal).toBeUndefined();
    expect([pit.closed, pit.wait.coal, pit.shelf.passengers?.cap]).toEqual([true, undefined, 40]);
    const [a, b] = [home, pit].map(t => s.track.stops.get(t.stops[0])!);
    lay(s, p, platformEnd(a), b.node);
    lay(s, p, platformEnd(b), a.node);
    const depot = must(s, p, { k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 }) as { id: number };
    must(s, p, { k: 'buy', depot: depot.id, engine: 'steam1', cars: ['coach', 'coach'], routine: "loop:\n    go('Thistleford')\n    load until full or 30s\n    go('Sootwell Pit')\n    unload until empty", on: true });
    s.advance(900);
    expect([...s.trains.values()][0].flag).toBeUndefined();
    expect(pit.closed).toBeUndefined();
    expect(pit.wait.coal!.cap).toBeGreaterThan(0);
    const back = Sim.load(JSON.parse(JSON.stringify(s.save())));
    expect(back.towns.get(pit.id)!.closed).toBeUndefined();
  });
  it('stand on the sheets further out, with towns that make no raw goods', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = Sim.fresh(seed);
      const plans = [...s.sheets.values()].flatMap(x => x.plan ?? []);
      expect(plans.filter(t => t.site).length).toBeGreaterThan(0);
      expect(plans.filter(t => !t.site).length).toBeGreaterThan(0);
      for (const t of plans) {
        expect(t.buildings.every(b => (t.site ? b.id === t.site : b.id === 'houses' || b.id === 'post'))).toBe(true);
        if (t.site) expect(t.name.endsWith(SITES[t.site]!)).toBe(true);
      }
    }
  });
});
