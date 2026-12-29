import { EVERYTHING, MILESTONES } from '../src/sim/progress.ts';
import { goodsFor, WAGON_IDS, type GoodId, type WagonId } from '../src/sim/data.ts';
import { back, dist, going, nx, ny, nz, step } from '../src/sim/grid.ts';
import { findWay, planStop } from '../src/sim/rules.ts';
import { Sim, type Planner, type Town } from '../src/sim/sim.ts';
import { platformEnd } from '../src/sim/track.ts';

/** Opens sheets until there are enough towns, joins them with two-way double track, and fills it with trains. */
export function stress(towns: number, trains: number, planner?: Planner): Sim {
  const s = Sim.fresh(7, planner);
  const p = s.join('Stress');
  p.money = 1e9;
  p.done.push(...MILESTONES.map(m => m.id)); p.has.push(...EVERYTHING);
  s.cheats = true;
  while (s.towns.size < towns) {
    const f = [...s.sheets.values()].filter(x => !x.open).sort((a, b) => Math.hypot(a.sx, a.sy) - Math.hypot(b.sx, b.sy))[0];
    // Opened directly: past about 200 sheets the price is too big a number to pay the last coin of.
    (s as unknown as { unfold(x: typeof f): void }).unfold(f);
  }
  const all = [...s.towns.values()];
  const rings = [0, 1].flatMap(side => groups(all, side).map(g => ring(s, p.id, g, side)).filter(r => !!r));
  // Signals go down last, when it's settled which lines cross.
  for (const r of rings) r.signal();
  const room = rings.map(r => Math.max(1, Math.floor(r.long / 8.5)));
  const total = room.reduce((a, b) => a + b, 0);
  let made = 0;
  rings.forEach((r, i) => {
    const want = Math.min(room[i], Math.ceil((trains * room[i]) / total));
    const deals: { a: Town; b: Town; g: GoodId; w: WagonId }[] = [];
    for (const a of r.towns) for (const b of r.towns) if (a !== b) for (const g of Object.keys(a.wait) as GoodId[]) if (b.shelf[g]) deals.push({ a, b, g, w: WAGON_IDS.find(w => goodsFor(w).includes(g))! });
    for (let k = 0; k < want && made < trains; k++, made++) {
      const { a, b, g, w } = deals[k % deals.length], n = 2;
      s.newTrain(p.id, s.track.stops.get(r.depot)!, k % 3 ? 'diesel' : 'steam2', Array(n).fill(w), undefined, `loop:\n    go('${a.name}')\n    load '${g}' until full or 8s\n    go('${b.name}')\n    unload until empty or 8s`, true);
    }
  });
  return s;
}
/** Neighbouring towns in fours, gathered differently for each platform. */
function groups(all: Town[], side: number): Town[][] {
  const left = [...all].sort((a, b) => (side ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y)), out: Town[][] = [];
  while (left.length > 1) {
    const g = [left.shift()!];
    while (g.length < 4 && left.length) {
      const last = g.at(-1)!;
      left.sort((a, b) => dist(a.x, a.y, last.x, last.y) - dist(b.x, b.y, last.x, last.y));
      if (dist(left[0].x, left[0].y, last.x, last.y) > 140) break;
      g.push(left.shift()!);
    }
    if (g.length > 1) out.push(g);
  }
  return out;
}
/** A one-way line through one platform of each town and back to the first, with signals along it. */
function ring(s: Sim, who: number, towns: Town[], side: number): { towns: Town[]; long: number; depot: number; signal(): void } | undefined {
  const t = s.track;
  const ends = towns.map(x => { const st = t.stops.get(x.stops[side])!; return { in: st.node, out: platformEnd(st), dir: st.dir }; });
  const way: number[] = [];
  for (let i = 0; i < ends.length; i++) {
    const from = ends[i], to = ends[(i + 1) % ends.length];
    // Come in through the far side of the platform, so nothing ever has to turn round.
    const list = findWay(s, from.out, [nx(to.in), ny(to.in)], 0, false, from.dir, true);
    if (!list || typeof s.command(who, { k: 'build', edges: list }) === 'string') return;
    const last = list.at(-3)!;
    if (Math.min((last - to.dir) & 7, (to.dir - last) & 7) > 1) return;
    way.push(...list);
  }
  let depot = 0;
  for (let i = way.length / 4 - 6; i > 6 && !depot; i--) {
    const n = way[i * 4], d = way[i * 4 + 1];
    if (nz(n) || d & 1 || way[(i - 1) * 4 + 1] !== d || t.degree(n) !== 2) continue;
    for (const from of [d, (d + 1) & 7, (d - 1) & 7]) {
      if (from & 1) continue;
      const at = step(n, back(from));
      if (!planStop(s, 'depot', at, from)) { const r = s.command(who, { k: 'stop', kind: 'depot', node: at, dir: from }); if (r && typeof r === 'object') depot = r.id; break; }
    }
    // Straight track has no free square behind it, so come in at a slant.
    if (!depot) for (const turn of [1, 7]) {
      const slant = (d + turn) & 7, mid = step(n, back(slant)), at = step(mid, back(d));
      if (planStop(s, 'depot', at, d)) continue;
      if (typeof s.command(who, { k: 'build', edges: [mid, slant, 0, 0] }) === 'string') continue;
      const r = s.command(who, { k: 'stop', kind: 'depot', node: at, dir: d });
      if (r && typeof r === 'object') depot = r.id;
      break;
    }
  }
  if (!depot) return;
  const out = { towns, depot, long: way.length / 4, signal };
  function signal() {
  const list: [number, 'block' | 'chain'][] = [];
  const edges = way.length / 4;
  // Where other lines cross or join, trains wait outside until they can get right through.
  const busy = (i: number) => {
    const j = ((i % edges) + edges) % edges, n = way[j * 4], d = way[j * 4 + 1], m = step(n, d, way[j * 4 + 2]);
    return t.crossing(t.edgeAt(n, d)!).length > 0 || t.degree(n) > 2 || t.degree(m) > 2;
  };
  /** Whether a signal is certain to go here. */
  const stops = (i: number) => { const j = i % edges, n = way[j * 4]; return t.degree(n) === 2 && !t.insidePlatform(n) && (t.stopAt.has(n) || busy(i) || busy(i - 1)); };
  let since = 9;
  for (let i = 0; i < edges; i++) {
    const n = way[i * 4], d = way[i * 4 + 1];
    since++;
    if (t.degree(n) !== 2 || t.insidePlatform(n)) continue;
    if (since >= 9 || t.stopAt.has(n) || busy(i) || busy(i - 1)) {
      let mixed = false;
      for (let j = i; !mixed && (j === i || !stops(j)) && j < i + 60; j++) mixed = busy(j);
      list.push([going(n, d), mixed ? 'chain' : 'block']);
      since = 0;
    }
  }
  const r = s.command(who, { k: 'build', edges: [], signals: list });
  if (typeof r === 'string') console.log('signals:', r);
  }
  return out;
}
