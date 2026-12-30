import { describe, expect, it } from 'vitest';
import { going } from '../src/sim/grid.ts';
import { boost, earning, researchSeconds, scale, STATION, upgradeCost } from '../src/sim/progress.ts';
import { Sim } from '../src/sim/sim.ts';
import { firstLine, must, node, TWO } from './helpers.ts';

/** A first line with one train on it. */
function running() {
  const line = firstLine();
  must(line.s, line.p, { k: 'buy', depot: line.depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });
  return line;
}

describe('milestones', () => {
  it('ask for more level by level, and the top speed costs half as much again each time', () => {
    expect([1, 2, 3, 4, 5, 6].map(scale)).toEqual([100, 500, 600, 1100, 1700, 2800]);
    expect([1, 2, 3, 4].map(l => upgradeCost('speed', l))).toEqual([2, 3, 5, 7]);
  });
  it('take the takings from the last five whole minutes', () => {
    expect(earning([9000, 0, 0, 0])).toBe(0);
    expect(earning([9000, 100, 200, 300, 400, 500, 9000])).toBe(300);
  });
  it('give Prestige and things as soon as they’re reached', () => {
    const { s, p, depot } = running();
    s.advance(180);
    expect(p.done).toContain('first:1');
    expect(p.points).toBeGreaterThan(0);
    expect(p.far).toBeGreaterThan(0);
    expect(p.has).not.toContain('block');
    p.money = 10000;
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'] });
    expect(p.has).toContain('block');
  });
  it('count the decorations that are standing', () => {
    const { s, p } = firstLine();
    p.money = 1000;
    let placed = 0;
    for (let x = 2; placed < 5 && x < 60; x++) if (typeof s.command(p.id, { k: 'stop', kind: 'decor', node: node(x, 6), dir: 0, look: 'flowers' }) !== 'string') placed++;
    expect(placed).toBe(5);
    expect(s.tally(p).decor).toBe(5);
    expect(p.done).toContain('decor:1');
  });
});

describe('research', () => {
  it('has to be reached in order and paid for', () => {
    const { s, p } = firstLine();
    expect(s.command(p.id, { k: 'research', what: 'speed1' })).toBe('Not enough Prestige');
    p.points = 100;
    expect(s.command(p.id, { k: 'research', what: 'speed2' })).toBeTypeOf('string');
    must(s, p, { k: 'research', what: 'speed1' });
    expect(p.points).toBe(100 - STATION.speed1.cost);
    s.advance(researchSeconds(STATION.speed1) - 1);
    expect(boost(p.has, 'speed')).toBe(1);
    s.advance(researchSeconds(STATION.speed1));
    expect(boost(p.has, 'speed')).toBeCloseTo(1.05);
    expect(p.research).toBeUndefined();
    must(s, p, { k: 'research', what: 'speed1' });
    expect(p.points).toBe(100 - STATION.speed1.cost);
  });
  it('lines up what’s next, and gives the Prestige back for what’s taken out', () => {
    const { s, p } = firstLine();
    p.points = 100;
    must(s, p, { k: 'research', what: 'speed1' });
    must(s, p, { k: 'research', what: 'speed2' });
    must(s, p, { k: 'research', what: 'speed3' });
    must(s, p, { k: 'research', what: 'accel1' });
    must(s, p, { k: 'unqueue', what: 'speed2' });
    expect(p.queue).toEqual(['accel1']);
    expect(p.points).toBe(100 - STATION.speed1.cost - STATION.accel1.cost);
    s.advance(researchSeconds(STATION.speed1) + 1);
    expect(p.research?.what).toBe('accel1');
    expect(p.queue).toEqual([]);
    expect(researchSeconds(STATION.speed2)).toBeGreaterThan(researchSeconds(STATION.speed1) * 1.5);
  });
  it('speeds up trains that are already out, the same at any tick rate', () => {
    const run = (hz: number, upgrade: boolean) => {
      const { s, p } = running();
      p.points = 1000;
      const queue = upgrade ? ['speed1', 'speed2', 'speed3', 'accel1', 'load1'] : [];
      for (let i = 1; i <= 600 * hz; i++) {
        s.advance(i / hz);
        if (i % hz === 0 && !p.research && queue.length) must(s, p, { k: 'research', what: queue.shift()! });
      }
      return { money: p.money, far: p.far, motion: [...s.trains.values()][0].motion };
    };
    expect(run(60, true)).toEqual(run(7, true));
    expect(run(60, true).far).toBeGreaterThan(run(60, false).far);
  });
  it('unlocks chain signals with the tenth signal, and lets older saves keep them', () => {
    const { s, p } = firstLine();
    p.has.push('block');
    p.money = 10000;
    let placed = 0;
    for (const k of s.track.edges.keys()) {
      if (placed === 10) break;
      expect(p.has).not.toContain('chain');
      const e = s.track.edges.get(k)!;
      if (typeof s.command(p.id, { k: 'signal', at: going(e.a, e.d), kind: 'block' }) !== 'string') placed++;
    }
    expect(placed).toBe(10);
    expect(p.done).toContain('signals:1');
    expect(p.has).toContain('chain');
    const d = JSON.parse(JSON.stringify(s.save()));
    for (const q of d.players) q.done = q.done.filter((id: string) => id !== 'signals:1');
    expect(Sim.load(d).players.get(p.id)!.has).toContain('chain');
  });
  it('gets an unclaimed milestone from an older save, once', () => {
    const { s, p } = firstLine();
    const d = JSON.parse(JSON.stringify(s.save()));
    for (const q of d.players) q.waiting = ['trains:1'];
    const back = Sim.load(d), q = back.players.get(p.id)!;
    expect(q.has).toContain('block');
    expect(q.points).toBe(1);
    expect(Sim.load(JSON.parse(JSON.stringify(back.save()))).players.get(p.id)!.points).toBe(1);
  });
  it('gives a first train with a coach and a mail van both goods for the coal stop', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'mailvan'], routine: TWO, on: true });
    s.advance(240);
    expect(p.got.passengers).toBeGreaterThan(0);
    expect(p.got.mail).toBeGreaterThan(0);
    expect(p.has).toContain('fuel');
  });
  it('carries on after a save', () => {
    const { s, p } = firstLine();
    p.points = 10;
    must(s, p, { k: 'research', what: 'waypoint' });
    s.advance(10);
    const c = Sim.load(JSON.parse(JSON.stringify(s.save()))), q = c.players.get(p.id)!;
    c.advance(researchSeconds(STATION.waypoint) + 1);
    expect(q.has).toContain('waypoint');
    expect(q.points).toBe(10 - STATION.waypoint.cost);
  });
  it('lets an older save keep everything it had', () => {
    const { s, p } = running();
    s.advance(120);
    const d = JSON.parse(JSON.stringify(s.save()));
    for (const q of d.players) { delete q.points; delete q.far; q.has = []; q.done = ['first', 'pass100', 'steel1000']; q.got.passengers = 150; }
    const back = Sim.load(d).players.get(p.id)!;
    for (const k of ['fuel', 'block', 'diesel', 'let', 'while', 'if']) expect(back.has).toContain(k);
    expect(back.done).toContain('first:1');
    expect(back.done).not.toContain('pass100');
    expect(back.points).toBeGreaterThan(0);
  });
});

describe('research past the end of a line', () => {
  it('carries on in smaller steps, at a rising price, up to a ceiling', async () => {
    const { station, boost, researchSeconds, shown, UPGRADES } = await import('../src/sim/progress.ts');
    const has = (u: string, n: number) => Array.from({ length: n }, (_, i) => `${u}${i + 1}`);
    expect(boost(has('speed', 10), 'speed')).toBeCloseTo(1.5);
    expect(boost(has('speed', 11), 'speed')).toBeCloseTo(1.525);
    expect(boost(has('speed', 500), 'speed')).toBeCloseTo(1.75);
    expect(boost(has('load', 500), 'load')).toBeCloseTo(2.3);
    const a = station('speed11')!, b = station('speed12')!;
    expect(a.cost).toBeGreaterThan(station('speed10')!.cost);
    expect(b.cost).toBeGreaterThan(a.cost);
    expect(researchSeconds(station('speed40')!)).toBe(7200);
    expect(station('speed0')).toBeUndefined();
    expect(station('constructor')).toBeUndefined();
    expect(shown(has('accel', 9)).some(s => s.id === 'accel10')).toBe(true);
    expect(UPGRADES.accel.levels).toBe(8);
  });
});
