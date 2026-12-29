import { findWay } from '../src/sim/rules.ts';
import { going, node, nx, ny, step, back } from '../src/sim/grid.ts';
import { Sim, type Command, type Player } from '../src/sim/sim.ts';
import { platformEnd } from '../src/sim/track.ts';

export function game(seed = 1) {
  const s = Sim.fresh(seed);
  const p = s.join('Tester');
  p.money = 1e6;
  return { s, p };
}
export const must = (s: Sim, p: Player, c: Command) => { const r = s.command(p.id, c); if (typeof r === 'string') throw new Error(`${c.k}: ${r}`); return r; };
export const town = (s: Sim, name: string) => [...s.towns.values()].find(t => t.name === name)!;
export function lay(s: Sim, p: Player, from: number, to: number, heading = -1) {
  const way = findWay(s, from, [nx(to), ny(to)], 0, false, heading);
  if (!way) throw new Error('no way');
  must(s, p, { k: 'build', edges: way });
}
/** Track from Thistleford's right end to Cindermoor's left end, a loop round at each end, and a depot off to the side. */
export function firstLine(round = true) {
  const g = game();
  const { s, p } = g;
  const [a, b] = [town(s, 'Thistleford'), town(s, 'Cindermoor')].map(t => s.track.stops.get(t.stops[0])!);
  lay(s, p, platformEnd(a), b.node);
  if (!round) return { ...g, a, b, depot: 0 };
  lay(s, p, platformEnd(b), a.node);
  const depot = must(s, p, { k: 'stop', kind: 'depot', node: step(a.node, 4), dir: 0 }) as { id: number };
  return { ...g, a, b, depot: depot.id };
}
export const TWO = "loop:\n    go('Thistleford')\n    load until full or 20s\n    go('Cindermoor')\n    unload until empty\n    load until full or 20s\n    go('Thistleford')\n    unload until empty";
export { going, node, step, back };
import { nz } from '../src/sim/grid.ts';
import { planStop } from '../src/sim/rules.ts';
/** A plain place some way along the first line, and the ways out of it. */
export function nodeOnLine(s: Sim, p: Player, from: number, roomy = false) {
  const nodes = [...s.track.adj.keys()].filter(n => s.track.degree(n) === 2 && !s.track.cells.has(Math.floor(n / 16)) && s.track.adj.get(n)!.every(e => !e || e.owner === p.id) && nz(n) === 0);
  for (const n of nodes.slice(from)) {
    const dirs = [0, 1, 2, 3, 4, 5, 6, 7].filter(d => s.track.edgeAt(n, d));
    const side = [0, 2, 4, 6].find(d => !planStop(s, 'siding', n, d));
    if (!roomy || side !== undefined) return { node: n, dirs, side: side ?? 0 };
  }
  throw new Error('no place');
}
