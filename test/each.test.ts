import { describe, expect, it } from 'vitest';
import { compile, readLine, writeLine, type Line } from '../src/sim/routine.ts';
import { firstLine, must, nodeOnLine, dig } from './helpers.ts';

/** A first line with three coal stops along it, all called "coal", holding this much. */
function coalLine(held: number[]) {
  const g = firstLine(), { s, p } = g;
  p.has.push('fuel', 'if', 'each');
  dig(s, 'Cindermoor');
  const stops = [5, 25, 45].map((from, i) => {
    const n = nodeOnLine(s, p, from, true), { id } = must(s, p, { k: 'stop', kind: 'fuel', node: n.node, dir: n.side }) as { id: number };
    must(s, p, { k: 'rename', what: 'stop', id, name: 'coal' });
    const stop = s.track.stops.get(id)!;
    stop.held = held[i];
    return stop;
  });
  const buy = (routine: string) => {
    const { id } = must(s, p, { k: 'buy', depot: g.depot, engine: 'steam1', cars: ['hopper'], routine, on: true }) as { id: number }, t = s.trains.get(id)!;
    const car = t.cars[0];
    car.good = 'coal'; car.n = 8; car.lots = [{ from: [...s.towns.keys()][0], n: 8, t: 0 }];
    return t;
  };
  return { ...g, stops, buy };
}
const TOP = "loop:\n    foreach 'coal' as spot:\n        if waiting(spot, 'coal') < 55:\n            go(spot)\n            unload 'coal' until empty or 30s\n";

describe('foreach', () => {
  it('reads and writes both ways of listing places', () => {
    for (const s of ["foreach 'coal' as spot:", "    foreach ['coal 1', 'coal 2'] as spot:  # both"]) expect(writeLine(readLine(s) as Line)).toBe(s);
    expect(typeof readLine('foreach coal as spot:')).toBe('string');
    expect(compile("foreach 'a' as x:\n    go(x)", new Set()).faults[0].lock).toBe('each');
  });
  it('goes to whichever place of a shared name is low, and no other', () => {
    for (const low of [0, 1, 2]) {
      const held = [60, 60, 60];
      held[low] = 10;
      const { s, stops, buy } = coalLine(held), t = buy(TOP);
      s.advance(120);
      expect(t.flag).toBeUndefined();
      expect(stops.map(x => x.held)).toEqual(held.map((n, i) => (i === low ? 18 : n)));
    }
  });
  it('waits, without complaint, while none of them is low', () => {
    const { s, buy } = coalLine([60, 60, 60]), t = buy(TOP);
    s.advance(60);
    expect(t.flag).toBeUndefined();
    expect(t.state).toBe('waiting');
  });
  it('goes through a written list in order', () => {
    const { s, stops, buy } = coalLine([0, 0, 0]);
    stops.forEach((x, i) => { x.name = `coal ${i + 1}`; });
    const t = buy("foreach ['coal 1', 'coal 2'] as spot:\n    go(spot)\n    unload 'coal' until empty or 2s\nstop()");
    s.advance(200);
    expect(t.flag).toBeUndefined();
    expect(t.here).toBe(stops[1].id);
  });
});

describe('a supply run over several coal stops', () => {
  it('tops up each one that’s low while it has coal left', () => {
    const { s, p, stops, buy } = coalLine([50, 60, 52]);
    p.has.push('siding');
    const n = nodeOnLine(s, p, 15, true), side = must(s, p, { k: 'stop', kind: 'siding', node: n.node, dir: n.side }) as { id: number };
    must(s, p, { k: 'rename', what: 'stop', id: side.id, name: 'Siding 1' });
    const t = buy(`loop:
    if cargo < 80%:
        go('Cindermoor')
        load 'coal' until full or 30s
    else:
        go('Siding 1')
        wait(1m)
    foreach 'coal' as spot:
        if waiting(spot, 'coal') < 55 and cargo('coal') > 0:
            go(spot)
            unload 'coal' until empty or 30s
            refuel(spot)`);
    for (let i = 1; i <= 600; i++) s.advance(i);
    expect(t.flag).toBeUndefined();
    for (const x of stops) expect(x.held).toBeGreaterThanOrEqual(55);
  });
});

describe('running from a line', () => {
  it('starts where it’s told', () => {
    const { s, p, b, buy } = coalLine([60, 60, 60]), t = buy("wait(500s)\ngo('Cindermoor')\nstop()");
    s.advance(2);
    must(s, p, { k: 'run', trains: [t.id], on: true, restart: true, from: 2 });
    s.advance(120);
    expect(s.track.stops.get(t.here)!.of).toBe(b.of);
  });
  it('starts inside a list on the first place in it', () => {
    const { s, p, stops, buy } = coalLine([60, 60, 60]), t = buy(TOP);
    s.advance(5);
    must(s, p, { k: 'run', trains: [t.id], on: true, restart: true, from: 4 });
    s.advance(120);
    expect(t.flag).toBeUndefined();
    expect(t.here).toBe(stops[0].id);
  });
});
