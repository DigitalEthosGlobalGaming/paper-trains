/** Plays the opening the way a sensible beginner might, and says how long each thing took. Then it prices steady lines. */
import { ENGINES, GOODS, WAGONS, type EngineId, type GoodId, type WagonId } from '../src/sim/data.ts';
import { MILESTONE, needText } from '../src/sim/progress.ts';
import { going, node, nx, ny } from '../src/sim/grid.ts';
import { findWay } from '../src/sim/rules.ts';
import { Sim, type Command } from '../src/sim/sim.ts';
import { writeFileSync } from 'node:fs';
import { Room } from '../src/server/room.ts';

const out = process.argv[2];
const sim = Sim.fresh(1), me = sim.join('Bot', 0), board = { track: sim.track, ground: sim.ground };
const clock = () => `${String(Math.floor(sim.now / 60)).padStart(3)}:${String(Math.floor(sim.now % 60)).padStart(2, '0')}`;
const log = (s: string) => console.log(`${clock()}  ${String(Math.round(me.money)).padStart(6)}  ${s}`);
const go = (c: Command) => { const r = sim.command(me.id, c); if (typeof r === 'string') { log(`!! ${c.k}: ${r}`); return undefined; } return r ?? {}; };
const done = new Set<string>();
const run = (seconds: number) => { const to = sim.now + seconds; while (sim.now < to) { sim.advance(Math.min(to, sim.now + 1)); for (const m of me.waiting) if (!done.has(m)) { done.add(m); log(`** ${needText(MILESTONE[m], false)}`); } sim.command(me.id, { k: 'claim' }); } };
const until = (what: string, f: () => boolean, most = 3600) => { const to = sim.now + most; while (!f() && sim.now < to) run(1); log(f() ? what : `gave up waiting: ${what}`); return f(); };
const lay = (a: [number, number], b: [number, number], heading = -1, apart = false) => { const e = findWay(board, node(...a), b, 0, false, heading, apart); if (!e) return log(`!! no way ${a} ${b}`); go({ k: 'build', edges: e }); };
const depot = (x: number, y: number, d: number) => (go({ k: 'stop', kind: 'depot', node: node(x, y), dir: d }) as { id: number }).id;
const buy = (d: number, engine: EngineId, cars: WagonId[], name: string, routine: string) => (go({ k: 'buy', depot: d, engine, cars, name, routine, on: true }) as { id: number } | undefined)?.id;
const price = (e: EngineId, c: WagonId[]) => ENGINES[e].cost + c.reduce((a, w) => a + WAGONS[w].cost, 0);
const near = (x: number, y: number) => { let b = 0, m = 1e9; for (const n of sim.track.adj.keys()) { const q = Math.hypot(nx(n) - x, ny(n) - y); if (q < m && sim.track.degree(n) === 2 && !sim.track.insidePlatform(n)) { m = q; b = n; } } return [nx(b), ny(b)] as [number, number]; };
const flags = () => { for (const t of sim.trains.values()) if (t.flag) log(`!! ${t.name} flagged: ${t.flag.msg}`); };

console.log(' time   money');
log('starts');
lay([16, 22], [44, 37], 0); lay([50, 37], [10, 22]);
log('track laid, with a loop at each end');
const d1 = depot(20, 34, 0); lay([21, 34], near(33, 34), 0);
const fuel = 'coalstop';
void fuel;
const pass = "loop:\n    go('Thistleford')\n    unload until empty\n    load until full or 20s\n    go('Cindermoor')\n    unload until empty\n    load until full or 20s";
const t1 = buy(d1, 'steam1', ['coach', 'coach'], 'First', pass)!;
log('first train running');
until('first delivery', () => done.has('first:1'));
flags();
until('a fuel stop', () => me.money >= 125);
{ const [x, y] = near(28, 28); const d = [0, 2, 4, 6].find(q => typeof sim.command(me.id, { k: 'stop', kind: 'fuel', node: node(x, y), dir: q, fuel: 'coal' }) !== 'string'); log(d === undefined ? '!! no room for fuel' : 'coal stop placed'); }
const stop = [...sim.track.stops.values()].find(s => s.kind === 'fuel')!;
go({ k: 'routine', trains: [t1], text: pass + `\n    refuel('${stop.name}')` });
// The second platform of each town gets its own line.
until('money for a second line', () => me.money >= 300 + price('steam1', ['hopper', 'hopper', 'hopper']) + 440);
lay([50, 39], [36, 60], -1, true); lay([28, 60], [44, 39], -1, true);
const d2 = depot(58, 48, 2); lay([58, 49], [36, 60], 2);
buy(d2, 'steam1', ['hopper', 'hopper', 'hopper'], 'Coal', `loop:\n    go('Cindermoor')\n    load 'coal' until full\n    go('${[...sim.track.stops.values()].find(q => q.kind === 'gate' && q.dir === 0 && ny(q.node) > 40)!.name}')\n    unload until empty`);
flags();
log('coal train running');
const s = sim.sheet(0, 1)!;
until('the south sheet has its coal', () => (s.got.coal ?? 0) >= sim.asks(s).order[0][1]);
flags();
until('the south sheet is paid for', () => me.money >= sim.asks(s).price - s.paid);
go({ k: 'give', sx: 0, sy: 1, money: 1e6 });
log(`south sheet open: ${s.open}. ${[...sim.towns.values()].filter(t => t.sy === 1).map(t => `${t.name}: ${t.buildings.map(b => b.id)}`)}`);
run(300);
flags();
for (const t of sim.trains.values()) log(`${t.name} made ${Math.round(t.made)}, cost ${Math.round(t.spent)}, in the last few minutes ${Math.round(t.recent.reduce((a, b) => a + b, 0))}, fuel ${Math.round(t.fuel * 100)}%`);

// ---- Steady lines: one train, going to and fro full one way.
console.log('\nA minute\'s profit of one full train going back empty, and minutes to pay for itself\n');
const rows: string[] = [];
for (const [g, e, n] of [['passengers', 'steam1', 3], ['coal', 'steam1', 4], ['logs', 'steam1', 4], ['planks', 'steam2', 6], ['bread', 'steam2', 6], ['steel', 'steam2', 6], ['furniture', 'diesel', 7], ['tools', 'diesel', 7], ['diesel', 'diesel2', 10], ['parts', 'electric', 10]] as [GoodId, EngineId, number][]) {
  const good = GOODS[g], en = ENGINES[e], w = good.wagon, cells: string[] = [];
  for (const dist of [32, 64, 128, 256]) {
    const slow = n > en.pulls ? Math.sqrt(en.pulls / n) : 1, speed = en.speed * slow, trip = dist / speed + 4, held = n * WAGONS[w].holds, load = WAGONS[w].holds * 0.22 * 2, round = trip * 2 + load + 6;
    // The same sum as the game's: the plain fare, more if it's quick.
    const brisk = dist / 2.2, late = Math.max(0, trip - brisk), fresh = 1 + 0.5 * Math.max(0, 1 - late / good.keeps);
    const pay = held * good.value * (dist / 10) * fresh, minute = (pay / round) * 60 - en.upkeep;
    cells.push(`${String(Math.round(minute)).padStart(5)} (${(price(e, Array(n).fill(w)) / minute).toFixed(1)})`);
  }
  rows.push(`${good.name.padEnd(14)}${en.name.padEnd(14)}${String(n).padStart(2)} wagons  ${cells.join('  ')}`);
}
console.log(`${''.padEnd(41)}${['32', '64', '128', '256'].map(x => `${x} squares`.padStart(12)).join('')}`);
console.log(rows.join('\n'));
if (out) { const r = new Room({ hz: 30, world: 'Bot' }, undefined); r.sim = sim; writeFileSync(out, JSON.stringify(r.save())); }
void going;
