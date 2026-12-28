/** Builds a world of many towns and trains, runs it with nobody watching, and says how long each step took. */
import type { Planner } from '../src/sim/sim.ts';
import { stress } from './stress.ts';

const arg = (k: string, d: number) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : Number(process.argv[i + 1]); };
const towns = arg('towns', 200), trains = arg('trains', 2500), seconds = arg('seconds', 120), hz = arg('hz', 30), threads = arg('threads', 0);
let planner: Planner | undefined;
if (threads) planner = await (await import('../src/server/threads.ts')).pool(threads);
let t0 = performance.now();
const s = stress(towns, trains, planner);
console.log(`Built ${s.towns.size} towns, ${s.track.edges.size} squares of track, ${s.track.blocks.size} blocks, ${s.trains.size} trains in ${((performance.now() - t0) / 1000).toFixed(1)}s`);
const steps: number[] = [];
let sent = 0;
for (let i = 1; i <= seconds * hz; i++) {
  t0 = performance.now();
  s.advance(i / hz);
  steps.push(performance.now() - t0);
  sent += s.news.trains.size;
  s.news.trains.clear(); s.news.towns.clear(); s.news.events = [];
  if (threads) await new Promise(r => setTimeout(r, 1));
}
const late = steps.slice(-Math.floor(steps.length / 2)).sort((a, b) => a - b);
const q = (p: number) => late[Math.floor((late.length - 1) * p)].toFixed(2);
console.log(`Step at ${hz} Hz has ${(1000 / hz).toFixed(1)} ms. Took: middle ${q(0.5)} ms, 95% ${q(0.95)} ms, 99% ${q(0.99)} ms, worst ${q(1)} ms`);
const states: Record<string, number> = {};
for (const t of s.trains.values()) states[t.state] = (states[t.state] ?? 0) + 1;
console.log('Trains:', states, `updates a second: ${(sent / seconds).toFixed(0)}`);
const flags: Record<string, number> = {};
for (const t of s.trains.values()) if (t.flag) flags[t.flag.msg] = (flags[t.flag.msg] ?? 0) + 1;
console.log('Flags:', Object.entries(flags).sort((a, b) => b[1] - a[1]).slice(0, 6));
if (planner) console.log('Routes found by other threads in time:', (planner as unknown as { early: number }).early, 'late:', (planner as unknown as { late: number }).late);
const p = [...s.players.values()][0];
console.log(`Earned ${Math.round([...s.trains.values()].reduce((a, t) => a + t.made, 0)).toLocaleString('en')}. Blocks shared by two trains: ${s.clashes().length}. Goods moved:`, Object.fromEntries(Object.entries(p.got).map(([k, v]) => [k, Math.round(v!)])));
process.exit(0);
