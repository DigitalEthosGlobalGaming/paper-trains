import { describe, expect, it } from 'vitest';
import { key, newPast, remember, series } from '../src/sim/history.ts';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, must, TWO } from './helpers.ts';

const total = (s: Sim, k: string) => series(s.past, 'all').cols[k]?.reduce((a, b) => a + b, 0) ?? 0;

describe('the history', () => {
  it('counts what is made, carried and earned, and survives saving', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
    s.advance(600.5);
    const t = [...s.trains.values()][0];
    expect(total(s, key('made', 'passengers'))).toBeGreaterThan(0);
    expect(total(s, key('sent', 'passengers'))).toBeGreaterThan(0);
    expect(total(s, key('pay', 'passengers'))).toBeGreaterThan(t.made * 0.9);
    const back = Sim.load(JSON.parse(JSON.stringify(s.save())));
    expect(back.past).toEqual(s.past);
  });
  it('folds old minutes into tens and hours and stays small', () => {
    const p = newPast();
    for (let i = 0; i < 20000; i++) remember(p, { 'made:coal': 2 });
    expect([p.min.n, p.ten.n, p.hour.n]).toEqual([60, 60, 100]);
    expect(series(p, '10h').cols['made:coal'][0]).toBe(20);
    expect(series(p, '10m').each.length).toBe(10);
  });
  it('shows the stretch still going', () => {
    const p = newPast();
    for (let i = 0; i < 75; i++) remember(p, { 'made:coal': 1 });
    const x = series(p, '10h');
    expect(x.each).toEqual([10, 10, 10, 10, 10, 10, 10, 5]);
    expect(x.cols['made:coal'].reduce((a, b) => a + b, 0)).toBe(75);
  });
});
