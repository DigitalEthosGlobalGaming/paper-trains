import { describe, expect, it } from 'vitest';
import { effort, grade, reach, slow } from '../src/sim/hills.ts';
import { placeAt, speedAt } from '../src/sim/motion.ts';
import { nx, ny } from '../src/sim/grid.ts';
import { findWay } from '../src/sim/rules.ts';
import { platformEnd } from '../src/sim/track.ts';
import { game, lay, must, node, step, town, TWO } from './helpers.ts';

/** A line from one town to the other and back, optionally going up and over on the way out. */
function line(high: number) {
  const g = game(), { s, p } = g;
  const [a, b] = [town(s, 'Thistleford'), town(s, 'Cindermoor')].map(t => s.track.stops.get(t.stops[0])!);
  const from = platformEnd(a), mid: [number, number] = [Math.round((nx(from) + nx(b.node)) / 2), Math.round((ny(from) + ny(b.node)) / 2)];
  const up = findWay(s, from, mid, high, false, -1);
  if (!up) throw new Error('no way up');
  must(s, p, { k: 'build', edges: up });
  lay(s, p, node(mid[0], mid[1], high), b.node);
  lay(s, p, platformEnd(b), a.node);
  const depot = must(s, p, { k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 }) as { id: number };
  const buy = (cars: number) => s.trains.get((must(s, p, { k: 'buy', depot: depot.id, engine: 'steam1', cars: Array(cars).fill('coach'), routine: TWO, on: true }) as { id: number }).id)!;
  return { ...g, buy };
}

describe('slopes', () => {
  const up = { n: [node(0, 0, 0), node(1, 0, 1), node(2, 0, 2), node(3, 0, 2), node(4, 0, 1)], d: [0, 0, 0, 0], c: [0, 1, 2, 3, 4] };
  it('burn more going up and less coming down', () => {
    expect(effort(up, 0, 2)).toBeCloseTo(4);
    expect(effort(up, 2, 3)).toBeCloseTo(1);
    expect(effort(up, 3, 4)).toBeCloseTo(0.35);
    for (const need of [0.5, 2.5, 4.2, 5.3, 7]) expect(effort(up, 0.25, reach(up, 0.25, need))).toBeCloseTo(need);
  });
  it('slow a train going up, most when it’s full, and never stop it', () => {
    expect(grade(up, 1.5, 1)).toBeGreaterThan(0);
    expect(grade(up, 4, 1)).toBeLessThan(0);
    expect(slow(1, 1)).toBeLessThan(slow(1, 0.25));
    expect(slow(1, 9)).toBeGreaterThanOrEqual(0.45);
    expect(slow(-1, 1)).toBeGreaterThan(1);
  });
  it('change a train’s speed on the line and its fuel', () => {
    const flat = line(0), hill = line(3);
    expect([...hill.s.track.edges.values()].some(e => e.dz)).toBe(true);
    const a = flat.buy(4), b = hill.buy(4);
    let slowest = 9, quickest = 0, last = 1, rose = false;
    for (let i = 1; i <= 2000; i++) {
      hill.s.advance(i / 20); flat.s.advance(i / 20);
      const v = speedAt(b.motion, hill.s.now);
      quickest = Math.max(quickest, v);
      if (v > 0.5 && b.motion.m < slowest) slowest = b.motion.m;
      const f = hill.s.fuelAt(b, placeAt(b.motion, hill.s.now));
      if (f > last + 1e-9) rose = true;
      last = f;
    }
    expect(b.flag).toBeUndefined();
    expect(b.made).toBeGreaterThan(0);
    expect(slowest).toBeLessThan(2.6);
    expect(quickest).toBeGreaterThan(3);
    expect(rose).toBe(false);
    expect(a.made).toBeGreaterThanOrEqual(b.made);
  });
  it('gives the same result at any tick rate on a hill', () => {
    const run = (hz: number) => { const h = line(3), t = h.buy(6); for (let i = 1; i <= 200 * hz; i++) h.s.advance(i / hz); return [h.p.money, t.made, placeAt(t.motion, 200), h.s.fuelAt(t, placeAt(t.motion, 200))]; };
    const x = run(60);
    for (const hz of [5, 30]) run(hz).forEach((v, i) => expect(v).toBeCloseTo(x[i], 5));
  });
});
