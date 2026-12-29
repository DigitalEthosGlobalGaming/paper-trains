import { describe, expect, it } from 'vitest';
import { endOf, placeAt, speedAt, timeAt } from '../src/sim/motion.ts';
import { EVERYTHING } from '../src/sim/progress.ts';
import { compile } from '../src/sim/routine.ts';
import { Sim } from '../src/sim/sim.ts';
import { platformEnd } from '../src/sim/track.ts';
import { firstLine, game, going, lay, must, node, nodeOnLine, step, TWO } from './helpers.ts';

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
    expect(p.done).toContain('first:1');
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
  it('says which train it’s waiting for, until that one is out of the way', () => {
    const { s, p, depot } = firstLine();
    const [a, b] = [0, 1].map(() => (must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true }) as { id: number }).id).map(id => s.trains.get(id)!);
    s.advance(30);
    expect([b.state, b.behind]).toEqual(['signal', a.id]);
    must(s, p, { k: 'lift', train: a.id });
    s.advance(60);
    expect([b.state === 'signal', b.behind]).toEqual([false, undefined]);
  });
  it('brakes when it’s stopped, and carries on from there', () => {
    const { s, p, depot } = firstLine();
    const { id } = must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true }) as { id: number }, t = s.trains.get(id)!;
    while (speedAt(t.motion, s.now) < 2) s.advance(s.now + 0.1);
    const v = speedAt(t.motion, s.now), at = placeAt(t.motion, s.now);
    must(s, p, { k: 'run', trains: [id], on: false });
    s.advance(s.now + 5);
    expect(t.state).toBe('stopped');
    expect(placeAt(t.motion, s.now) - at).toBeLessThan(v * v);
    const c = Sim.load(JSON.parse(JSON.stringify(s.save())));
    for (const w of [s, c]) {
      const q = w.players.get(p.id)!, u = w.trains.get(id)!;
      w.advance(w.now + 5);
      expect(speedAt(u.motion, w.now)).toBe(0);
      must(w, q, { k: 'run', trains: [id], on: true });
      w.advance(w.now + 150);
      expect([u.flag, u.made > 0]).toEqual([undefined, true]);
    }
  });
  it('can be given a new routine while it stands on the line', () => {
    const { s, p, depot } = firstLine();
    const { id } = must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true }) as { id: number }, t = s.trains.get(id)!;
    while (speedAt(t.motion, s.now) < 2) s.advance(s.now + 0.1);
    must(s, p, { k: 'run', trains: [id], on: false });
    s.advance(s.now + 0.2);
    must(s, p, { k: 'routine', trains: [id], text: "go('Cindermoor')\nstop()" });
    must(s, p, { k: 'run', trains: [id], on: true });
    s.advance(s.now + 90);
    expect([t.flag, t.on, s.track.stops.get(t.here)?.name]).toEqual([undefined, false, 'Cindermoor']);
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
    const cut = [...s.track.edges.values()].filter(e => e.owner === p.id)[8];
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
    const t = [...s.trains.values()][0], under = t.path.n[Math.max(0, t.path.c.findIndex(c => c >= placeAt(t.motion, s.now)) - 1)];
    must(s, p, { k: 'remove', edges: [...s.track.edges.keys()], signals: [], stops: [] });
    expect(s.track.adj.has(under)).toBe(true);
  });
  it('is no use to a train without a loop, because trains don’t reverse', () => {
    const { s, p, a, b } = firstLine(false);
    const depot = (must(s, p, { k: 'stop', kind: 'depot', node: node(8, 22), dir: 0 }) as { id: number }).id;
    lay(s, p, step(node(8, 22), 0), a.node);
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('Cindermoor')\ngo('Thistleford')", on: true });
    s.advance(60);
    const t = [...s.trains.values()][0];
    expect([t.here, t.flag?.msg]).toEqual([b.id, expect.anything()]);
    expect(t.flag?.msg).toContain('Trains don\'t reverse');
    // A loop there lets it come home by itself. With none at home, that's as far as it gets.
    lay(s, p, platformEnd(b), step(a.node, 0));
    s.advance(200);
    expect(t.here).toBe(a.id);
    expect(t.flag?.msg).toContain('Cindermoor going forwards');
  });
});

describe('signals', () => {
  it('split the line into blocks, one way or both ways', () => {
    const { s, p } = firstLine();
    p.has.push('block');
    const n = nodeOnLine(s, p, 6);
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
    expect(faults('when fuel < 20%:\n    wait(3s)')[0]).toContain('Have 5 trains to use it');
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

describe('changing a routine while it runs', () => {
  const start = () => {
    const f = firstLine(), id = (must(f.s, f.p, { k: 'buy', depot: f.depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true }) as { id: number }).id;
    f.s.advance(30);
    return { ...f, id, t: f.s.trains.get(id)! };
  };
  const change = (f: ReturnType<typeof start>, text: string) => must(f.s, f.p, { k: 'routine', trains: [f.id], text, keep: true });
  it('keeps its place when some other line changes', () => {
    const f = start(), { pc } = f.t.vm, on = TWO.split('\n')[f.t.line - 1];
    change(f, '# a note\n' + TWO);
    expect(f.t.vm.pc).toBe(pc);
    expect(f.t.routine.split('\n')[f.t.line - 1]).toBe(on);
    f.s.advance(200);
    expect(f.t.flag).toBeUndefined();
    expect(f.t.made).toBeGreaterThan(0);
  });
  it('starts again from the line it was on when that one changes', () => {
    const f = start(), lines = TWO.split('\n'), n = f.t.line - 1;
    lines[n] = lines[n].replace(/\S.*/, 'wait(500s)');
    change(f, lines.join('\n'));
    f.s.advance(120);
    expect(f.t.line).toBe(n + 1);
    expect(f.t.state).toBe('waiting');
  });
});

describe('refuelling from a storage yard', () => {
  it('takes what it burns from what has been left there', () => {
    const { s, p, depot } = firstLine();
    p.has.push('yard', 'fuel');
    const n = nodeOnLine(s, p, 6, true), id = (must(s, p, { k: 'stop', kind: 'yard', node: n.node, dir: n.side }) as { id: number }).id, yard = s.track.stops.get(id)!;
    yard.lots = [{ good: 'coal', n: 8, from: 0, at: 0 } as never];
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: `loop:\n    refuel('${yard.name}')\n    wait(500s)`, on: true });
    const t = [...s.trains.values()][0];
    t.fuel = 0.2;
    s.advance(200);
    expect(t.flag).toBeUndefined();
    expect(t.fuel).toBeGreaterThan(0.8);
    expect(yard.lots?.[0]?.n ?? 0).toBeLessThan(8);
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

describe('what towns want', () => {
  it('is never what they make, apart from people, and what they make feeds their own buildings', () => {
    for (let seed = 1; seed < 6; seed++) {
      const { s } = game(seed);
      for (let i = 0; i < 9; i++) { const f = [...s.sheets.values()].find(x => !x.open)!; f.paid = 1e9; for (const [g, n] of s.asks(f).order) f.got[g] = n * 9; (s as unknown as { maybeOpen(f: unknown): void }).maybeOpen(f); }
      s.advance(600);
      for (const t of s.towns.values()) {
        for (const g of Object.keys(t.shelf)) if (g !== 'passengers') expect(t.wait).not.toHaveProperty(g);
        t.buildings.forEach((b, i) => { if (b.id === 'mill' && t.buildings.some(x => x.id === 'farm') && t.wait.flour!.n < 100) expect(t.runs[i]).toBe(true); });
      }
    }
  });
  it('counts only the wagons for a good when told to load it until full', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach', 'mailvan'], routine: "go('Thistleford')\nload 'passengers' until full or 1000s\nunload 'passengers' until empty\nwait(1000s)", on: true });
    s.advance(60);
    const t = [...s.trains.values()][0];
    expect(t.cars[0].n).toBe(10);
    expect(t.cars[1].n).toBe(0);
    expect(t.line).toBeGreaterThan(2);
  });
  it('people stay on where they got on, and never wait in a storage yard', () => {
    const { s, p, depot } = firstLine();
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('Thistleford')\nload until full\nunload until empty\nwait(1000s)", on: true });
    s.advance(60);
    const t = [...s.trains.values()][0];
    expect(t.cars[0].n).toBe(10);
    expect(t.made).toBe(0);
    p.has.push('yard');
    const n = nodeOnLine(s, p, 6, true), yard = must(s, p, { k: 'stop', kind: 'yard', node: n.node, dir: n.side }) as { id: number };
    must(s, p, { k: 'routine', trains: [t.id], text: `go('${s.track.stops.get(yard.id)!.name}')\nunload until empty` });
    s.advance(120);
    expect(t.flag?.msg).toContain('won\'t wait in a storage yard');
    expect(t.cars[0].n).toBe(10);
  });
});

describe('getting started', () => {
  it('gives one free train to someone who has spent everything', () => {
    const { s, p, depot } = firstLine(), buy = (cars: 'coach'[]) => s.command(p.id, { k: 'buy', depot, engine: 'steam1', cars });
    p.money = 30;
    expect(buy(Array(5).fill('coach'))).toBeTypeOf('string');
    expect(buy(['coach', 'coach'])).toBeTypeOf('object');
    expect(p.money).toBe(30);
    expect(buy(['coach'])).toBe('Not enough money');
  });
  it('charges for the first train when there’s money for it', () => {
    const { s, p, depot } = firstLine();
    p.money = 1000;
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'] });
    expect(p.money).toBe(780);
    p.money = 0;
    expect(s.command(p.id, { k: 'buy', depot, engine: 'steam1', cars: ['coach'] })).toBe('Not enough money');
  });
  it('keeps new routine pieces back until they’ve been earned', () => {
    const { s, p, depot } = firstLine();
    expect(s.command(p.id, { k: 'research', what: 'waypoint' })).toBe('Not enough Prestige');
    p.got.passengers = 100;
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: TWO, on: true });
    expect(p.has).toContain('if');
    expect(p.has).not.toContain('block');
  });
});

describe('gates', () => {
  it('have names of their own, and old saves and their routines get them too', () => {
    const { s, p, depot } = firstLine();
    const gates = [...s.track.stops.values()].filter(x => x.kind === 'gate');
    expect(new Set(gates.map(g => g.name)).size).toBe(gates.length);
    for (const g of gates) expect(g.name).toMatch(/^[A-Z][a-z]+ Gate$/);
    gates[0].name = 'South gate';
    must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('South gate')" });
    const c = Sim.load(JSON.parse(JSON.stringify(s.save()))), g = c.track.stops.get(gates[0].id)!;
    expect(g.name).toMatch(/ Gate$/);
    expect([...c.trains.values()][0].routine).toBe(`go('${g.name}')`);
  });
});

describe('places with the same name', () => {
  /** Two sidings called the same, one close along the line and one further on. */
  const sidings = () => {
    const { s, p, depot } = firstLine();
    p.has.push(...EVERYTHING);
    const at = (skip: number) => { for (let k = skip; ; k++) { const n = nodeOnLine(s, p, k, true); const r = s.command(p.id, { k: 'stop', kind: 'siding', node: n.node, dir: n.side }); if (r && typeof r === 'object') return s.track.stops.get(r.id)!; } };
    const [a, b] = [at(8), at(40)];
    must(s, p, { k: 'rename', what: 'stop', id: a.id, name: 'Lay-by' });
    must(s, p, { k: 'rename', what: 'stop', id: b.id, name: 'Lay-by' });
    const buy = () => s.trains.get((must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "go('Lay-by')\nwait(500s)", on: true }) as { id: number }).id)!;
    return { s, p, a, b, buy };
  };
  it('can be given to things you build, but not to a town', () => {
    const { s, p, a } = sidings();
    expect(s.command(p.id, { k: 'rename', what: 'stop', id: a.id, name: 'Cindermoor' })).toBe('Something else has that name');
  });
  it('send each train to a different one, and make the next wait until one is free', () => {
    const { s, a, b, buy } = sidings();
    const one = buy();
    s.advance(60);
    const two = buy();
    s.advance(120);
    // The first to leave takes the nearest, and the next heads for the other, even if it's stuck behind.
    expect(new Set([one.here || one.goal, two.here || two.goal])).toEqual(new Set([a.id, b.id]));
    const three = buy();
    s.advance(180);
    expect([three.stored, three.state, three.full]).toEqual([true, 'waiting', 'Lay-by']);
  });
});

describe('watching a train', () => {
  it('says how far through a wait it is, and whether each if is true', () => {
    const { s, p, depot } = firstLine();
    p.has.push(...EVERYTHING);
    const id = (must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "if empty:\n    wait(10s)\nif fuel < 20%:\n    stop()", on: true }) as { id: number }).id;
    s.advance(5);
    const seen = s.peek(id)!;
    expect(seen.line).toBe(2);
    expect(seen.part).toBeCloseTo(0.5, 1);
    expect(seen.truths).toEqual([[1, true], [3, false]]);
  });
  it('fills as a train loads and empties', () => {
    const { s, p, depot } = firstLine();
    p.has.push(...EVERYTHING);
    const id = (must(s, p, { k: 'buy', depot, engine: 'steam1', cars: ['coach'], routine: "loop:\n    go('Thistleford')\n    unload until empty\n    load until full or 20s\n    go('Cindermoor')\n    unload until empty", on: true }) as { id: number }).id;
    const seen: Record<number, number[]> = {};
    for (let i = 1; i < 2400; i++) { s.advance(i / 5); const k = s.peek(id)!; if (k.part !== undefined) (seen[k.line] ??= []).push(k.part); }
    expect(Math.max(...seen[4])).toBeGreaterThan(0.6);
    expect(seen[6]).toBeDefined();
    expect(seen[6][0]).toBeLessThan(seen[6].at(-1)!);
  });
});
