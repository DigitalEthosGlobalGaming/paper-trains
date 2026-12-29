import { describe, expect, it } from 'vitest';
import { ThreadedPlanner, type Searcher, type ToSearcher } from '../src/server/planner.ts';
import { handle } from '../src/server/search-worker.ts';
import { MILESTONES } from '../src/sim/data.ts';
import { Sim, type SaveData } from '../src/sim/sim.ts';
import { going, node, step } from '../src/sim/grid.ts';
import { platformEnd, Track, type Answer, type Ask } from '../src/sim/track.ts';
import { stress } from '../tools/stress.ts';
import { firstLine, must, passing, TWO } from './helpers.ts';

/** A line that splits into two ways, 20 squares straight on or `more` longer round the side, and joins again. */
function fork(far = 0) {
  const t = new Track(), at = (x: number, y: number) => node(x, y);
  const lay = (n: number, d: number, k: number) => { for (let i = 0; i < k; i++) { const m = step(n, d), g = d < 4 ? going(n, d) : going(m, (d + 4) & 7); t.addEdge({ k: g, a: d < 4 ? n : m, b: d < 4 ? m : n, d: d & 3, dz: 0, owner: 1, wire: false, cost: 0 }); n = m; } return n; };
  const x = 10 + far;
  lay(at(0, 50), 0, x + 40);
  lay(lay(lay(at(x, 50), 1, 3), 0, 14), 7, 3);
  for (const n of [at(x + 1, 50), at(x + 19, 50), at(x + 1, 51)]) t.setSignal({ at: going(n, n === at(x + 1, 51) ? 1 : 0), kind: 'block', owner: 1 } as never);
  t.addStop({ id: 9, kind: 'siding', name: 'End', owner: 1, node: at(x + 40, 50), dir: 0, length: 1, cost: 0 } as never);
  t.settle();
  const straight = t.edgeAt(at(x + 5, 50), 0)!.block!;
  const q: Ask = { starts: [{ node: at(0, 50), dir: 0, cost: 0 }], via: [], targets: [9], length: 1, wire: false, path: true, train: 1 };
  return { t, q, straight, side: (a: Answer) => a.way!.dirs.includes(1) };
}

describe('routes', () => {
  it('go round a train that’s close, but not one that’s far away or the one asking', () => {
    const near = fork(), far = fork(700);
    expect(near.side(near.t.search(near.q))).toBe(false);
    near.straight.holders = [1]; far.straight.holders = [2];
    expect(near.side(near.t.search(near.q))).toBe(false);
    near.straight.holders = [2];
    expect(near.side(near.t.search(near.q))).toBe(true);
    expect(far.side(far.t.search(far.q))).toBe(false);
  });
  it('are only left for one that’s better by enough', () => {
    const { t, q, straight, side } = fork();
    const dirs = t.search(q).way!.dirs;
    const now = (by: number, more = 0) => t.search({ ...q, now: { dirs, by, block: straight.id, more } });
    expect(now(5).way).toBeUndefined();
    straight.holders = [2];
    expect(side(now(5))).toBe(true);
    expect(now(40).way).toBeUndefined();
    // The longer it has waited, the further round it will go.
    expect(side(now(40, 60))).toBe(true);
  });
});

/** Searchers that answer when they're told to, on real copies of the track. */
function slow(count: number) {
  const list = Array.from({ length: count }, () => {
    const track = new Track(), todo: ToSearcher[] = [];
    let hear = (_: { id: number; a: Answer }) => {}, fail = () => {};
    const s: Searcher = { post: m => todo.push(structuredClone(m)), listen: f => { hear = f; }, failed: f => { fail = f; } };
    return { s, track, todo, die: () => fail(), work: () => { while (todo.length) handle(todo.shift()!, m => hear(m), track); } };
  });
  return list;
}
const buy = (s: Sim, p: { id: number }, depot: number) => must(s, p as never, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'coach'], routine: TWO, on: true });

describe('route threads', () => {
  it('know what the world knows about traffic, after track changes too', () => {
    const [w] = slow(1), planner = new ThreadedPlanner([w.s]), s = stress(12, 40, planner);
    const ask = planner.ask.bind(planner);
    let n = 0;
    planner.ask = (sim, id, q) => { const here = sim.track.search(q), get = ask(sim, id, q); w.work(); return () => { const a = get(); expect(a).toEqual(here); n++; return a; }; };
    for (let i = 1; i < 600; i++) s.advance(i / 5);
    expect(n).toBeGreaterThan(50);
    expect([...s.trains.values()].reduce((a, t) => a + t.made, 0)).toBeGreaterThan(0);
  });
  it('can be late, and the train waits and then goes', () => {
    const [w] = slow(1), { s: from, p, depot } = firstLine();
    const s = Sim.load(from.save(), new ThreadedPlanner([w.s]));
    buy(s, p, depot);
    const t = [...s.trains.values()][0];
    s.advance(20);
    expect(t.stored).toBe(true);
    w.work();
    s.advance(21);
    expect([t.state, t.stored]).toEqual(['moving', false]);
    // Every answer from here on is three seconds late.
    for (let i = 22; i < 300; i++) { s.advance(i); if (i % 3 === 0) w.work(); }
    expect(t.flag).toBeUndefined();
    expect(t.made).toBeGreaterThan(0);
  });
  it('can stop working without leaving a train behind', () => {
    for (const how of ['dies', 'goes quiet'] as const) {
      let clock = 0;
      const [a, b] = slow(2), { s: from, p, depot } = firstLine();
      const s = Sim.load(from.save() as SaveData, new ThreadedPlanner([a.s, b.s], () => clock));
      buy(s, p, depot);
      const t = [...s.trains.values()][0];
      s.advance(1);
      expect(t.stored).toBe(true);
      if (how === 'dies') { a.die(); b.work(); s.advance(2); expect(t.stored).toBe(false); b.die(); }
      for (let i = 2; i < 200; i++) { clock += 1000; s.advance(i); }
      expect(t.flag).toBeUndefined();
      expect(t.made).toBeGreaterThan(0);
    }
  });
});

describe('waiting at a signal', () => {
  /** A train on its way to where the line splits, with something in the way on both sides. */
  const stuck = () => {
    const { s, p, a, b, depot } = firstLine();
    for (const m of MILESTONES) p.has.push(...m.unlocks);
    const { straight, other } = passing(s, p, platformEnd(a), b.id);
    const id = (buy(s, p, depot) as { id: number }).id, t = s.trains.get(id)!;
    const goes = (l: number[]) => l.every(n => t.path.n.includes(n));
    const block = (l: number[]) => s.track.edgeAt(l[1], s.track.adj.get(l[1])!.findIndex(e => e && l.includes(e.a) && l.includes(e.b)))!.block!;
    while (!(t.state === 'moving' && goes(straight) && t.goal === b.id)) { s.advance(s.now + 0.1); if (s.now > 90) throw new Error('never set off'); }
    block(straight).holders.push(999);
    const live = (s as unknown as { live: Map<number, { turns: number }> }).live.get(id)!;
    return { s, t, live, goes, straight, other, block };
  };
  it('makes a train go round after a while', () => {
    const { s, t, live, goes, other } = stuck();
    for (let i = 0; t.state !== 'signal' && i < 300; i++) s.advance(s.now + 0.1);
    s.advance(s.now + 9);
    expect(goes(other)).toBe(false);
    s.advance(s.now + 2);
    expect([goes(other), t.state, live.turns]).toEqual([true, 'moving', 1]);
    s.advance(s.now + 60);
    expect(t.made).toBeGreaterThan(0);
  });
  it('doesn’t make it change its mind over and over', () => {
    const { s, t, live, straight, other, block } = stuck();
    block(other).holders.push(998);
    let ways = 0, was = t.path.n.join();
    for (let i = 0; i < 1200; i++) { s.advance(s.now + 0.5); const is = t.path.n.join(); if (is !== was) ways++; was = is; }
    expect([t.state, live.turns >= 1 && live.turns <= 3, ways <= 3]).toEqual(['signal', true, true]);
    for (const l of [straight, other]) { const b = block(l); b.holders = []; (s as unknown as { wakeBlock(b: unknown): void }).wakeBlock(b); }
    s.advance(s.now + 60);
    expect(t.made).toBeGreaterThan(0);
  });
});
