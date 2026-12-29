import { describe, expect, it } from 'vitest';
import { endOf, placeAt, speedAt, timeAt } from '../src/sim/motion.ts';
import { compile } from '../src/sim/routine.ts';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, game, going, must, nodeOnLine, TWO } from './helpers.ts';

describe('motion', () => {
  const m = { t: 2, s: 5, v: 0, a: 1.5, b: 2, m: 4, x: 45 };
  it('starts, cruises and stops where it should', () => {
    expect(placeAt({ ...m }, 2)).toBe(5);
    expect(placeAt({ ...m }, endOf({ ...m }))).toBeCloseTo(45);
    expect(speedAt({ ...m }, endOf({ ...m }) - 5)).toBeCloseTo(4);
    for (const s of [5.1, 9, 20, 41, 44.9]) expect(placeAt({ ...m }, timeAt({ ...m }, s))).toBeCloseTo(s);
  });
  it('slows down from too fast, and always stops in time', () => {
    const f = { ...m, v: 8 };
    expect(speedAt(f, 8)).toBeCloseTo(4);
    const g = { ...m, v: 6, x: 6 };
    expect(placeAt(g, endOf(g))).toBeCloseTo(6);
  });
});

describe('a first line', () => {
  it('runs a train between two towns and pays', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
    const before = p.money;
    s.advance(180);
    const t = [...s.trains.values()][0];
    expect(t.flag).toBeUndefined();
    expect(p.done).toContain('first');
    expect(t.made).toBeGreaterThan(100);
    expect(p.money).toBeGreaterThan(before);
  });
  it('gives the same result at any tick rate', () => {
    const run = (hz: number) => {
      const { s, p, depot } = firstLine();
      must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
      for (let i = 1; i <= 240 * hz; i++) s.advance(i / hz);
      const t = [...s.trains.values()][0];
      return [p.money, t.made, placeAt(t.motion, 240)];
    };
    const a = run(60);
    for (const hz of [5, 30]) run(hz).forEach((v, i) => expect(v).toBeCloseTo(a[i], 6));
  });
  it('lets one train at a time on track with no signals', () => {
    const { s, p, depot } = firstLine();
    for (let i = 0; i < 2; i++) must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true });
    for (let i = 1; i < 120; i++) { s.advance(i); expect(s.clashes()).toEqual([]); }
    const [a, b] = [...s.trains.values()];
    expect(a.made).toBeGreaterThan(0);
    expect(b.made).toBe(0);
    expect(b.state).toBe('signal');
  });
  it('carries on after being saved in the middle', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
    s.advance(71.3);
    const c = Sim.load(JSON.parse(JSON.stringify(s.save())));
    s.advance(400);
    c.advance(400);
    const [x, y] = [s, c].map(g => [...g.trains.values()][0]);
    expect(y.flag).toBeUndefined();
    expect(y.made).toBeGreaterThan(x.made * 0.9);
    expect(y.made).toBeLessThan(x.made * 1.1);
  });
  it('raises a flag for a missing way, and drops it once it is mended', () => {
    const { s, p, depot } = firstLine();
    const cut = [...s.track.edges.values()].filter(e => e.owner === p.id)[14];
    must(s, p, { k: 'remove', edges: [cut.k], signals: [], stops: [] });
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('Cindermoor')\nload until full or 5s\ngo('Thistleford')\nunload until empty", on: true });
    s.advance(5);
    const t = [...s.trains.values()][0];
    expect(t.flag).toEqual({ line: 1, msg: 'no track from here to Cindermoor.' });
    must(s, p, { k: 'undo' });
    s.advance(60);
    expect(t.flag).toBeUndefined();
    expect(t.state).not.toBe('flagged');
  });
  it('refuses to pull track from under a train', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('Cindermoor')", on: true });
    s.advance(4);
    expect(s.command(p.id, { k: 'remove', edges: [...s.track.edges.keys()], signals: [], stops: [] })).toBeTypeOf('string');
  });
});

describe('signals', () => {
  it('split the line into blocks, one way or both ways', () => {
    const { s, p } = firstLine();
    p.has.push('block');
    const n = nodeOnLine(s, p, 12);
    const blocks = s.track.blocks.size;
    const [d] = n.dirs;
    must(s, p, { k: 'signal', at: going(n.node, d), kind: 'block' });
    expect(s.track.blocks.size).toBe(blocks + 1);
    expect(s.track.canPass(n.node, d)).toBe(true);
    expect(s.track.canPass(n.node, n.dirs[1])).toBe(false);
    must(s, p, { k: 'signal', at: going(n.node, n.dirs[1]), kind: 'block' });
    expect(s.track.canPass(n.node, n.dirs[1])).toBe(true);
  });
});

describe('routines', () => {
  const faults = (t: string, has: string[] = []) => compile(t, new Set(has)).faults.map(f => `Line ${f.line}: ${f.msg}`);
  it('explains what it can’t read', () => {
    expect(faults('go(\'A\')\n\nwait(5s)\nlod until full')).toEqual(['Line 4: I don\'t know "lod". Did you mean "load"?']);
    expect(faults('when fuel < 20%:\n    wait(3s)')[0]).toContain('Deliver 200 planks, then pick it up from Research');
    expect(faults('loop:\ngo(\'A\')')[0]).toContain('nothing indented');
    expect(faults('go(closest(\'passengrs\'))', ['closest'])[0]).toContain('Did you mean "passengers"');
  });
  it('reads the example in the design', () => {
    const { program, faults } = compile(`when fuel < 20%:\n    refuel(closest('fuel'))\n\nloop:\n    go(closest('passengers'))\n    load until full or 30s\n    go(most_wanted('passengers'))\n    unload until empty`);
    expect(faults).toEqual([]);
    expect(program!.marks).toEqual([20]);
  });
  it('stops a loop that never pauses', () => {
    const { s, p, depot } = firstLine();
    p.has.push('let');
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: 'loop:\n    let a = 1', on: true });
    s.advance(1);
    expect([...s.trains.values()][0].flag?.msg).toBe('This loop does nothing that takes time.');
  });
  it('runs the design’s example, refuelling when it’s low', () => {
    const { s, p, depot } = firstLine();
    p.has.push('closest', 'most', 'when', 'fuel');
    const n = nodeOnLine(s, p, 10, true);
    const stop = must(s, p, { k: 'stop', kind: 'fuel', node: n.node, dir: n.side }) as { id: number };
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: `when fuel < 20%:\n    refuel(closest('fuel'))\nloop:\n    go(closest('passengers'))\n    load until full or 30s\n    go(most_wanted('passengers'))\n    unload until empty`, on: true });
    const t = [...s.trains.values()][0];
    s.advance(20);
    t.fuel = 0.25; t.fs = placeAt(t.motion, s.now);
    s.advance(400);
    expect(t.flag).toBeUndefined();
    expect(t.made).toBeGreaterThan(200);
    expect(s.track.stops.get(stop.id)!.held).toBeLessThan(60);
  });
});

describe('sheets', () => {
  it('open once the price and the order are in', () => {
    const { s, p } = game();
    const f = s.sheet(1, 0)!;
    must(s, p, { k: 'give', sx: 1, sy: 0, money: 1e5 });
    expect(f.open).toBe(false);
    for (const [g, n] of s.asks(f).order) f.got[g] = n;
    f.paid -= 10;
    const price = s.asks(s.sheet(0, 1)!).price;
    must(s, p, { k: 'give', sx: 1, sy: 0, money: 10 });
    expect(f.open).toBe(true);
    expect(s.asks(s.sheet(0, 1)!).price).toBeGreaterThan(price);
    expect(s.sheet(2, 0)).toBeDefined();
    expect(s.towns.size).toBeGreaterThan(2);
  });
});
