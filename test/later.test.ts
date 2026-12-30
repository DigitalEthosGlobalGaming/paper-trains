import { describe, expect, it } from 'vitest';
import { STATION_UPGRADES } from '../src/sim/progress.ts';
import { findWay, planTrack } from '../src/sim/rules.ts';
import { node, nx, ny, step } from '../src/sim/grid.ts';
import { Sim } from '../src/sim/sim.ts';
import { platformEnd } from '../src/sim/track.ts';
import { firstLine, game, must, town, TWO } from './helpers.ts';

const locked = () => false;

describe('locked ground', () => {
  it('lets a new game reach the coal pit on flat ground, on many worlds', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = Sim.fresh(seed);
      const [a, b] = ['Thistleford', 'Sootwell Pit'].map(n => s.track.stops.get(town(s, n).stops[0])!);
      const out = findWay(s, platformEnd(a), [nx(b.node), ny(b.node)], 0, false, -1, false, locked);
      expect(out, `seed ${seed} there`).toBeDefined();
      const plan = planTrack(s, 1, out!, [], locked);
      expect(plan.ok, `seed ${seed}`).toBe(true);
      expect(findWay(s, platformEnd(b), [nx(a.node), ny(a.node)], 0, false, -1, true, locked), `seed ${seed} back`).toBeDefined();
    }
  });
  it('refuses a climb until slopes are researched', () => {
    const { s } = game();
    const list = [node(20, 20), 0, 1, 0];
    expect(planTrack(s, 1, list, [], locked)).toMatchObject({ ok: false, why: 'Research Slopes to climb' });
    expect(planTrack(s, 1, list, []).ok).toBe(true);
  });
});

describe('fast track', () => {
  const corner = (dirs: number[], kind: number) => { let at = node(20, 20); return dirs.flatMap(d => { const out = [at, d, 0, kind]; at = step(at, d); return out; }); };
  it('needs a wider curve', () => {
    const { s } = game();
    expect(planTrack(s, 1, corner([0, 0, 1, 2, 2], 0)).ok).toBe(true);
    expect(planTrack(s, 1, corner([0, 0, 1, 2, 2], 2))).toMatchObject({ ok: false, why: 'Fast track needs a wider curve' });
    expect(planTrack(s, 1, corner([0, 0, 1, 1, 2, 2], 2)).ok).toBe(true);
    const way = findWay(s, node(20, 20), [28, 28], 0, false, 0, false, undefined, true)!;
    expect(planTrack(s, 1, way).ok).toBe(true);
  });
  it('carries trains faster, and is still there after loading', () => {
    const best = (fast: boolean) => {
      const { s, p, depot } = firstLine();
      if (fast) for (const e of s.track.edges.values()) s.track.setFast(e.k);
      must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true });
      let top = 0;
      for (let i = 0; i < 600; i++) { s.advance(0.5); top = Math.max(top, [...s.trains.values()][0].motion.m); }
      return { top, s };
    };
    const a = best(false), b = best(true);
    expect(b.top).toBeCloseTo(a.top * 1.5);
    const back = Sim.load(JSON.parse(JSON.stringify(b.s.save())));
    expect([...back.track.edges.values()].every(e => e.fast)).toBe(true);
  });
});

describe('station upgrades and larger wagons', () => {
  it('builds a crane once everything on its bill has been delivered', () => {
    const { s, p, depot } = firstLine();
    const t = town(s, 'Cindermoor');
    expect(s.command(p.id, { k: 'upgrade', town: t.id, what: 'crane' })).toBeTypeOf('string');
    p.has.push('crane');
    must(s, p, { k: 'upgrade', town: t.id, what: 'crane' });
    expect(t.shelf.planks?.cap).toBe(STATION_UPGRADES.crane.bill.planks);
    t.building!.got = { planks: 30, tools: 10, stone: 19 };
    (s as any).reshelve(t);
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['flat'], routine: TWO, on: true });
    const train = [...s.trains.values()][0];
    const from = town(s, 'Thistleford');
    train.cars[0].good = 'stone';
    train.cars[0].n = 5;
    train.cars[0].lots = [{ from: from.id, n: 5, t: s.now }];
    s.advance(600);
    expect(t.upgrades).toEqual(['crane']);
    expect(t.building).toBeUndefined();
    expect(t.shelf.stone).toBeUndefined();
    expect(train.cars[0].n).toBe(4);
  });
  it('lets only diesel pull larger wagons, which hold more', () => {
    const { s, p, depot } = firstLine();
    p.has.push('bigwagons', 'diesel');
    expect(s.command(p.id, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], big: true })).toBe('Steam engines can’t pull larger wagons');
    must(s, p, { k: 'buy', depot, engine: 'diesel', cars: ['coach'], big: true });
    const t = [...s.trains.values()][0];
    expect(t.cars[0].big).toBe(true);
    expect(s.holds(p.id, 'coach', true)).toBeGreaterThan(s.holds(p.id, 'coach') * 1.5);
  });
});

describe('older worlds', () => {
  it('keep what they could already do', () => {
    const { s, p } = game();
    p.has = [];
    const d = JSON.parse(JSON.stringify(s.save()));
    expect(Sim.load(structuredClone(d)).players.get(p.id)!.has).toEqual([]);
    delete d.gen;
    expect(Sim.load(d).players.get(p.id)!.has).toContain('slopes');
  });
});
