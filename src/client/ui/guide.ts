/** The first ten minutes: one paper note at a time, an arrow on the table, and a ghost of what to build. */
import * as T from 'three';
import { back, going, node, nx, ny, nz, step } from '../../sim/grid.ts';
import { findWay } from '../../sim/rules.ts';
import { isPlatform, platformEnd, type Stop } from '../../sim/track.ts';
import type { Game } from '../game.ts';
import { TrackView } from '../render/track.ts';
import { button, div, el, fill, pic, span } from './dom.ts';
import { picture } from './icons.ts';

const OVER = 99;
interface Step { title: string; text: string; picture: string; done(): boolean; /** Things to tick off, each with whether it's been done. */ list?: [string, () => boolean][]; at?(): { x: number; y: number; z: number } | undefined; ghost?(): number[] | undefined; button?: string }

export class Guide {
  readonly root = div('guide');
  private game: Game;
  private arrow = div('paper-arrow');
  private ghost?: T.Mesh;
  private ghosted = '';
  private at = 0;
  private steps: Step[];
  /** Comes up by itself once there are signals to learn, over whatever else the guide was saying. */
  private signals: Step;
  private shownStep?: Step;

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
    const stops = () => [...w.track.stops.values()].filter(s => s.owner === w.you), got = (g: 'passengers' | 'mail') => !!w.me?.got[g];
    const fed: [string, () => boolean][] = [
      ['Get the coal stop: deliver both passengers and mail. Mail rides in a mail van.', () => w.has('fuel') || (got('passengers') && got('mail'))],
      ['Put the coal stop on your line. You’ll find it under Structures.', () => stops().some(s => s.kind === 'fuel')],
      ['Add “Refuel at” to your train’s routine.', () => mine().some(t => t.routine.includes('refuel'))],
    ];
    this.steps = [
      { title: 'Lay some track', picture: 'track', text: 'Choose Track, then drag from Thistleford’s platform to Cindermoor’s.', done: () => { const e = ends(); return !!e && this.joined(e[0], e[1]); },
        at: () => { const e = ends(); return e && spot(game.tools.tool === 'track' && (game.tools as unknown as { from?: number }).from !== undefined ? e[1] : e[0]); },
        ghost: () => { const e = ends(); return e && findWay(w.board, e[0], [nx(e[1]), ny(e[1])], 0); } },
      { title: 'Make it a loop', picture: 'track', text: 'Trains can’t reverse, so give them a way back. Hold Shift and drag between the far ends of the two platforms. Shift keeps the new track separate.', done: circles,
        at: () => { const e = far(); return e && spot(game.tools.tool === 'track' && (game.tools as unknown as { from?: number }).from !== undefined ? e[0] : e[1]); },
        ghost: () => { const e = far(); return e && findWay(w.board, e[1], [nx(e[0]), ny(e[0])], 0, false, -1, true); } },
      { title: 'Build a depot', picture: 'depot', text: 'Trains are built in a depot. Choose Structures, and place one a few squares from your line.', done: () => !!depot(), at: () => { const e = ends(); return e && { x: (nx(e[0]) + nx(e[1])) / 2 - 3, y: 0.6, z: (ny(e[0]) + ny(e[1])) / 2 + 5 }; } },
      { title: 'Connect the depot', picture: 'track', text: 'Drag track from the depot’s doors to your line. Join at a slant, because trains can’t turn sharply.', done: () => { const d = depot(); return !!d && !!find(d.node, d.dir, plat(a()).map(s => s.id), true).way; }, at: () => { const d = depot(); return d && spot(step(d.node, d.dir)); } },
      { title: 'Buy a train', picture: 'steam1', text: 'Click the depot. Buy the little engine with one coach and one mail van.', done: () => mine().length > 0, at: () => { const d = depot(); return d && spot(d.node); } },
      { title: 'Give it a route', picture: 'passengers', text: 'Click your train and open its routine. Have it load and unload at both towns.', done: () => mine().some(t => t.on), at: () => { const t = mine()[0], m = t && game.scene.trains.middle(t.id); return m && { ...m, y: m.y + 1.6 }; } },
      { title: 'Watch it earn', picture: 'coin', text: 'You’re paid when cargo arrives. Longer and quicker trips pay more.', done: () => !!w.me?.done.includes('first:1') },
      { title: 'Fuel your train', picture: 'coalstop', text: 'A train that runs out of coal crawls at half speed. A coal stop fills it up again, and your first one comes full.', list: fed, done: () => fed.slice(1).every(([, is]) => is()) },
      { title: 'Open the coal pit', picture: 'coal', text: 'Sootwell Pit is closed until it has workers. Lay track to it and bring it passengers, then it digs coal your coal stop can be filled with.', done: () => ![...w.towns.values()].some(t => t.closed && t.name.startsWith('Sootwell')), at: () => { const t = town('Sootwell Pit'); return t && { x: t.x, y: 2.5, z: t.y }; } },
      { title: 'There’s more table', picture: 'arrow', text: 'The sheets around yours are face down. Click one to see what it costs to turn over.', done: () => false, button: 'Got it' },
    ];
    const signals = () => [...w.track.signals.values()].filter(s => s.owner === w.you).length;
    this.signals = {
      title: 'Two trains, one line', picture: 'block', list: [
        ['Choose Signals. Put one on the track going out, with the arrows pointing the way trains go.', () => signals() >= 1],
        ['Put one on the track coming back.', () => signals() >= 2],
        ['Add a third further round, so there’s always an empty stretch to move into.', () => signals() >= 3],
        ['Give your second train a route too.', () => mine().filter(t => t.on).length >= 2],
      ],
      text: 'Signals cut your track into stretches, and each holds one train. First give each direction its own track: where trains run both ways, hold Shift and drag a second one beside it.',
      done: () => this.signals.list!.every(([, is]) => is()),
    };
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
  /** The signal lesson is over, or isn't wanted. */
  private learnt() { this.taught = true; void this.game.world.order({ k: 'guide', step: this.at, signals: true }); }
  private taught = false;
  private current(): Step | undefined {
    const w = this.game.world;
    return !this.taught && w.me && !w.me.signalled && w.has('block') ? this.signals : this.steps[this.at];
  }
  refresh(): void {
    const s = this.current(), { game } = this, lesson = s === this.signals;
    this.shownStep = s;
    this.root.hidden = this.arrow.hidden = !s;
    if (!s) { this.show(undefined); return; }
    if (s.done()) {
      // Someone who already knows their signals is left alone, without a fanfare.
      const seen = this.root.dataset.key?.startsWith('signals');
      if (lesson) this.learnt(); else this.go(this.at + 1 >= this.steps.length ? OVER : this.at + 1);
      if (!lesson || seen) game.feel.play('done', 'tiny', undefined, { sound: 'done' });
      return this.refresh();
    }
    const ticks = s.list?.map(([, is]) => is()) ?? [];
    const skip = () => { if (lesson) this.learnt(); else this.go(OVER); this.refresh(); };
    fill(this.root, `${lesson ? 'signals' : this.at}:${ticks.map(Number).join('')}`, () => [pic(picture(s.picture), ''), div('words', span('title', s.title), span('text', s.text),
      s.list && el('ul', { className: 'todo' }, ...s.list.map(([text], i) => el('li', { className: ticks[i] ? 'done' : '' }, text))),
      div('row', span('count', lesson ? `${ticks.filter(Boolean).length} of ${ticks.length} done` : `${this.at + 1} of ${this.steps.length}`), button(s.button ?? (lesson ? 'Skip this' : 'Skip the guide'), skip, s.button ? 'btn main small' : 'link')))]);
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
  frame() { const p = this.shownStep?.at?.(); if (p && !this.arrow.hidden) { const [x, y] = this.game.scene.view.project(p.x, p.y, p.z); this.arrow.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; } }
}
export { going };
