/** The first ten minutes: one paper note at a time, an arrow on the table, and a ghost of what to build. */
import * as T from 'three';
import { back, going, node, nx, ny, nz, step } from '../../sim/grid.ts';
import { findWay } from '../../sim/rules.ts';
import { isPlatform, platformEnd, type Stop } from '../../sim/track.ts';
import type { Game } from '../game.ts';
import { TrackView } from '../render/track.ts';
import { button, div, fill, pic, span } from './dom.ts';
import { picture } from './icons.ts';

const OVER = 99;
interface Step { title: string; text: string; picture: string; done(): boolean; at?(): { x: number; y: number; z: number } | undefined; ghost?(): number[] | undefined; button?: string }

export class Guide {
  readonly root = div('guide');
  private game: Game;
  private arrow = div('paper-arrow');
  private ghost?: T.Mesh;
  private ghosted = '';
  private at = 0;
  private steps: Step[];

  constructor(game: Game) {
    this.game = game;
    const w = game.world, town = (n: string) => [...w.towns.values()].find(t => t.name === n), a = () => town('Thistleford'), b = () => town('Cindermoor');
    const plat = (t = a()) => t?.stops.map(i => w.track.stops.get(i)!) ?? [], mine = () => [...w.trains.values()].filter(t => w.mine(t)), depot = () => [...w.track.stops.values()].find(s => s.kind === 'depot' && s.owner === w.you);
    const spot = (n: number) => ({ x: nx(n), y: nz(n) * 0.5 + 1, z: ny(n) });
    /** The ends of the two platforms that face each other. */
    const ends = () => {
      const e = (s: Stop) => [s.node, node(nx(s.node) + (s.dir ? 0 : s.length), ny(s.node) + (s.dir ? s.length : 0))];
      let best: [number, number] | undefined, least = 1e9;
      for (const p of plat(a()).flatMap(e)) for (const q of plat(b()).flatMap(e)) { const d = Math.hypot(nx(p) - nx(q), ny(p) - ny(q)); if (d < least) { least = d; best = [p, q]; } }
      return best;
    };
    /** The other ends of the same two platforms. */
    const far = () => { const e = ends(); return e && (e.map(n => { const s = w.track.stopAt.get(n)!.find(isPlatform)!; return n === s.node ? platformEnd(s) : s.node; }) as [number, number]); };
    const find = (node: number, dir: number, targets: number[], fixed = false) => w.track.search({ starts: [{ node, dir, cost: 0, fixed }], via: [], targets, length: 3, wire: false, path: true, train: 0 });
    /** Whether a train leaving one town forwards gets to the other, and then back again, still going forwards. */
    const circles = () => {
      const [x, y] = [a()?.stops ?? [], b()?.stops ?? []];
      for (const s of plat(a())) for (const [n, d] of [[platformEnd(s), s.dir], [s.node, back(s.dir)]]) {
        const out = find(n, d, y), q = out.way && w.track.stops.get(out.stop!)!;
        if (q && find(out.way!.dirs.at(-1) === q.dir ? platformEnd(q) : q.node, out.way!.dirs.at(-1)!, x).way) return true;
      }
      return false;
    };
    this.steps = [
      { title: 'Lay some track', picture: 'track', text: 'Choose Track, then drag from Thistleford’s platform to Cindermoor’s.', done: () => { const e = ends(); return !!e && this.joined(e[0], e[1]); },
        at: () => { const e = ends(); return e && spot(game.tools.tool === 'track' && (game.tools as unknown as { from?: number }).from !== undefined ? e[1] : e[0]); },
        ghost: () => { const e = ends(); return e && findWay(w.board, e[0], [nx(e[1]), ny(e[1])], 0); } },
      { title: 'Loop it round', picture: 'track', text: 'Trains only go forwards, so they need a way to come back. Drag from the far end of Cindermoor’s platform to the far end of Thistleford’s.', done: circles,
        at: () => { const e = far(); return e && spot(game.tools.tool === 'track' && (game.tools as unknown as { from?: number }).from !== undefined ? e[0] : e[1]); },
        ghost: () => { const e = far(); return e && findWay(w.board, e[1], [nx(e[0]), ny(e[0])], 0); } },
      { title: 'Give it a home', picture: 'depot', text: 'Trains are put together in a depot. Choose Structures, and place one a few squares from the line.', done: () => !!depot(), at: () => { const e = ends(); return e && { x: (nx(e[0]) + nx(e[1])) / 2 - 3, y: 0.6, z: (ny(e[0]) + ny(e[1])) / 2 + 5 }; } },
      { title: 'Join them up', picture: 'track', text: 'Drag track from the depot’s doors on to your line. Trains can’t take sharp corners, so come in at a slant.', done: () => { const d = depot(); return !!d && !!find(d.node, d.dir, plat(a()).map(s => s.id), true).way; }, at: () => { const d = depot(); return d && spot(step(d.node, d.dir)); } },
      { title: 'Buy a train', picture: 'steam1', text: 'Click the depot. Pick the little engine and two coaches.', done: () => mine().length > 0, at: () => { const d = depot(); return d && spot(d.node); } },
      { title: 'Tell it where to go', picture: 'passengers', text: 'Click your train, then click the routine on its card to open the routine editor.', done: () => mine().some(t => t.on), at: () => { const t = mine()[0], m = t && game.scene.trains.middle(t.id); return m && { ...m, y: m.y + 1.6 }; } },
      { title: 'Watch it earn', picture: 'coin', text: 'People pay when they arrive. Quick trips over a long way pay best.', done: () => !!w.me && (w.me.done.includes('first:1') || w.me.waiting.includes('first:1')) },
      { title: 'Keep it fed', picture: 'coalstop', text: 'An empty engine only goes at half speed. Carry mail in a mail van too, then claim the milestone for a coal stop. Place it beside your line, then add a Refuel card.', done: () => [...w.track.stops.values()].some(s => s.kind === 'fuel' && s.owner === w.you) && mine().some(t => t.routine.includes('refuel')) },
      { title: 'There’s more table', picture: 'arrow', text: 'The sheets around yours are face down. Click one to see what it costs to turn over. A second train earns signals, so that two can share a line. Claim milestones as they come.', done: () => false, button: 'Got it' },
    ];
    this.at = w.me?.guided ?? 0;
    // Someone joining a world that's well under way doesn't need the first steps.
    if (this.at === 0 && w.opened > 0) this.at = OVER;
    game.tags.root.append(this.arrow);
    this.refresh();
  }
  private joined(a: number, b: number) {
    const t = this.game.world.track, seen = new Set([a]), todo = [a];
    while (todo.length) { const n = todo.pop()!; if (n === b) return true; for (let d = 0; d < 8; d++) { const e = t.edgeAt(n, d); if (!e) continue; const o = e.a === n ? e.b : e.a; if (!seen.has(o)) { seen.add(o); todo.push(o); } } }
    return false;
  }
  private go(n: number) { this.at = n; void this.game.world.order({ k: 'guide', step: n }); }
  refresh(): void {
    const s = this.steps[this.at], { game } = this;
    this.root.hidden = this.arrow.hidden = !s;
    if (!s) { this.show(undefined); return; }
    if (s.done()) { this.go(this.at + 1 >= this.steps.length ? OVER : this.at + 1); game.feel.play('done', 'tiny', undefined, { sound: 'done' }); return this.refresh(); }
    fill(this.root, String(this.at), () => [pic(picture(s.picture), ''), div('words', span('title', s.title), span('text', s.text), div('row', span('count', `${this.at + 1} of ${this.steps.length}`), button(s.button ?? 'Skip the guide', () => { this.go(OVER); this.refresh(); }, s.button ? 'btn main small' : 'link')))]);
    const p = s.at?.();
    this.arrow.hidden = !p;
    if (p) { const [x, y] = game.scene.view.project(p.x, p.y, p.z); this.arrow.style.transform = `translate3d(${x}px,${y}px,0)`; }
    this.show(s);
  }
  private show(s?: Step) {
    const w = this.game.world, k = s?.ghost ? `${this.at}:${w.track.version}` : '';
    if (k === this.ghosted) return;
    this.ghosted = k;
    if (this.ghost) { this.game.scene.marks.remove(this.ghost); this.ghost.geometry.dispose(); this.ghost = undefined; }
    const l = s?.ghost?.();
    if (!l) return;
    this.ghost = new T.Mesh(TrackView.ghost(l, true), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide }));
    this.ghost.renderOrder = 4;
    this.game.scene.marks.add(this.ghost);
  }
  /** The arrow has to keep up with the camera. */
  frame() { const p = this.steps[this.at]?.at?.(); if (p && !this.arrow.hidden) { const [x, y] = this.game.scene.view.project(p.x, p.y, p.z); this.arrow.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; } }
}
export { going };
