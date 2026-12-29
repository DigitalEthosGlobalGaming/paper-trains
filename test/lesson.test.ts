import { describe, expect, it } from 'vitest';
import { going, node, nx, ny, step } from '../src/sim/grid.ts';
import { platformEnd, type Stop } from '../src/sim/track.ts';
import { findWay } from '../src/sim/rules.ts';
import { game, lay, must, town, TWO } from './helpers.ts';

/** What the guide tells a new player to do has to work: its loop, kept apart, then three signals round it, and two trains. */
describe('the signal lesson', () => {
  it('keeps two trains running round the guide’s loop', () => {
    const { s, p } = game();
    p.has.push('block');
    const [a, b] = ['Thistleford', 'Cindermoor'].map(n => s.track.stops.get(town(s, n).stops[0])!);
    // As the guide shows it: the two platform ends that face each other, then the other two.
    const ends = (x: Stop) => [x.node, node(nx(x.node) + (x.dir ? 0 : x.length), ny(x.node) + (x.dir ? x.length : 0))];
    const pairs = ends(a).flatMap(i => ends(b).map(j => [i, j]));
    const [near] = pairs.sort((u, v) => Math.hypot(nx(u[0]) - nx(u[1]), ny(u[0]) - ny(u[1])) - Math.hypot(nx(v[0]) - nx(v[1]), ny(v[0]) - ny(v[1])));
    const otherEnd = (x: Stop, n: number) => (n === x.node ? platformEnd(x) : x.node);
    lay(s, p, near[0], near[1]);
    const home = otherEnd(a, near[0]);
    must(s, p, { k: 'build', edges: findWay(s, otherEnd(b, near[1]), [nx(home), ny(home)], 0, false, -1, true)! });
    const depot = must(s, p, { k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 }) as { id: number };
    must(s, p, { k: 'buy', depot: depot.id, engine: 'steam1', cars: ['coach', 'mailvan'], routine: TWO, on: true });
    s.advance(100);
    const first = [...s.trains.values()][0];
    expect(first.made).toBeGreaterThan(0);
    // Signals go the way the first train is running, a third of the way round apart.
    const loop = first.path.n.map((n, i) => ({ n, d: first.path.d[i] })).filter(x => x.d !== undefined && s.track.degree(x.n) === 2 && !s.track.insidePlatform(x.n));
    for (const part of [0.1, 0.45, 0.8]) {
      let put = false;
      for (let i = Math.floor(loop.length * part); !put && i < loop.length; i++) put = typeof s.command(p.id, { k: 'signal', at: going(loop[i].n, loop[i].d), kind: 'block' }) !== 'string';
      expect(put).toBe(true);
    }
    must(s, p, { k: 'buy', depot: depot.id, engine: 'steam1', cars: ['coach'], routine: TWO, on: true });
    s.advance(700);
    const made = [...s.trains.values()].map(t => t.made);
    s.advance(1600);
    [...s.trains.values()].forEach((t, i) => { expect(t.flag).toBeUndefined(); expect(t.made).toBeGreaterThan(made[i]); });
  });
});
