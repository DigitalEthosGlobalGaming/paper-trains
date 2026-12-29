/** Joins a real server with many screens at once, all building and running trains, and checks they end up agreeing.
 *  node tools/crowd.ts --players 4 --lag 100 --tick 30 --seconds 15 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { slowed, socketLink } from '../src/client/net/link.ts';
import { World } from '../src/client/state/world.ts';
import { PROTOCOL } from '../src/net/protocol.ts';
import { node, nx, ny } from '../src/sim/grid.ts';
import { placeAt } from '../src/sim/motion.ts';
import { findWay } from '../src/sim/rules.ts';

const { values: v } = parseArgs({ options: { players: { type: 'string', default: '4' }, lag: { type: 'string', default: '100' }, tick: { type: 'string', default: '30' }, seconds: { type: 'string', default: '15' }, port: { type: 'string', default: '8799' } } });
const many = Number(v.players), lag = Number(v.lag), seconds = Number(v.seconds), wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const server = spawn(join(import.meta.dirname, '../node_modules/bun/bin/bun.exe'), [join(import.meta.dirname, '../src/server/main.ts'), '--port', v.port!, '--host', '127.0.0.1', '--tick', v.tick!, '--cheats', '--seed', '1', '--save', join(mkdtempSync(join(tmpdir(), 'crowd-')), 'world.json')], { stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => server.kill());
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${v.port}/status`); break; } catch { await wait(100); } }

let heard = 0;
const middle = (l: number[], p: number) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] ?? 0;
const began = performance.now();
const all = await Promise.all(Array.from({ length: many }, async (_, i) => {
  const raw = socketLink(`ws://127.0.0.1:${v.port}/play`), link = lag ? slowed(raw, lag) : raw, w = new World(link);
  link.hear = m => { w.hear(m); }; const hear = raw.hear; raw.hear = m => { heard += JSON.stringify(m).length; hear(m); };
  w.say({ k: 'hello', protocol: PROTOCOL, token: `crowd-player-${i}`.padEnd(24, 'x'), name: `Player ${i + 1}` });
  while (!w.you) await wait(10);
  return w;
}));
console.log(`${many} joined in ${(performance.now() - began).toFixed(0)} ms`);

const trips: number[] = [], no = new Map<string, number>();
const say = async (w: World, c: Parameters<World['order']>[0]) => { const t = performance.now(), r = await w.order(c); trips.push(performance.now() - t); if (r.why) no.set(r.why, (no.get(r.why) ?? 0) + 1); return r; };
await say(all[0], { k: 'cheat', money: 1e6, unlock: true });
for (const w of all.slice(1)) await say(w, { k: 'cheat', money: 1e6, unlock: true });
await say(all[0], { k: 'build', edges: findWay(all[0].board, node(16, 24), [44, 37], 0, false, 0)! });
await wait(lag + 300);
await say(all[0], { k: 'build', edges: findWay(all[0].board, node(50, 37), [10, 24], 0)! });
await wait(lag + 300);
const depot = await say(all[0], { k: 'stop', kind: 'depot', node: node(20, 34), dir: 0 });
const on = [...all[0].track.adj.keys()].filter(n => all[0].track.degree(n) === 2).sort((a, b) => Math.hypot(nx(a) - 33, ny(a) - 37) - Math.hypot(nx(b) - 33, ny(b) - 37))[0];
await say(all[0], { k: 'build', edges: findWay(all[0].board, node(21, 34), [nx(on), ny(on)], 0, false, 0)! });
await say(all[0], { k: 'buy', depot: depot.id!, engine: 'steam2', cars: ['coach'], name: 'Tilly', routine: "loop:\n    go('Cindermoor')\n    wait(1s)\n    go('Thistleford')\n    wait(1s)", on: true });

// How evenly a train moves on one screen: each frame's step against the one before.
const eye = all.at(-1)!;
let last = NaN, was = NaN, frames = 0, jumps = 0, worst = 0, backwards = 0, ago = performance.now(), seen = -1;
const film = setInterval(() => {
  eye.advance(); const t = [...eye.trains.values()][0], at = performance.now(), dt = (at - ago) / 1000; ago = at;
  if (!t) return;
  eye.catchUp(t);
  if (t.stored) return;
  const s = placeAt(t.motion, eye.now), fast = (s - last) / dt; last = s;
  if (t.jumps !== seen) { if (seen >= 0) jumps++; seen = t.jumps; was = NaN; return; }
  if (!Number.isNaN(was) && dt < 0.05) { frames++; if (fast < -0.05) backwards++; worst = Math.max(worst, Math.abs(fast - was)); }
  was = fast;
}, 16);

const until = performance.now() + seconds * 1000;
heard = 0;
await Promise.all(all.map(async (w, i) => {
  let k = 0;
  while (performance.now() < until) {
    w.say({ k: 'cursor', x: 30 + Math.sin(k / 9 + i) * 20, y: 30 + Math.cos(k / 9 + i) * 20 });
    if (k++ % 12 === i % 12) {
      const x = 4 + ((i * 7 + k * 3) % 54), y = 44 + ((i * 5 + k) % 16), way = findWay(w.board, node(x, y), [x + 4, y], 0, false, 0);
      if (way?.length) void say(w, { k: 'build', edges: way }).then(r => { if (!r.why && k % 3 === 0) void say(w, { k: 'remove', edges: way.flatMap((n, j) => (j % 4 ? [] : [w.track.edgeAt(n, way[j + 1])?.k ?? 0])), signals: [], stops: [] }); });
    }
    await wait(90 + Math.random() * 20);
  }
}));
const rate = heard / seconds / many / 1024;
clearInterval(film);
await wait(1500 + lag * 3);
for (const w of all) w.advance();
const key = (w: World) => JSON.stringify([[...w.track.edges.keys()].sort(), [...w.track.stops.keys()].sort(), [...w.trains.keys()].sort(), [...w.players.values()].filter(p => p.online).length]);

const agree = all.every(w => key(w) === key(all[0]));
console.log(`orders ${trips.length}, answered in ${middle(trips, 0.5).toFixed(0)} ms, 95% under ${middle(trips, 0.95).toFixed(0)} ms; refused: ${JSON.stringify(Object.fromEntries(no))}`);
console.log(`${rate.toFixed(1)} KB/s to each player; ${all[0].track.edges.size} pieces of track`);
console.log(`train on screen: ${frames} frames, ${jumps} corrections, ${backwards} backwards, largest change of speed between frames ${worst.toFixed(2)} squares/s`);
console.log(agree ? 'every screen agrees' : 'SCREENS DISAGREE');
process.exit(agree ? 0 : 1);
