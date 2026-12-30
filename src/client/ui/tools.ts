/** What the pointer does: laying track, placing signals and buildings, copying, clearing away, and choosing things to look at. */
import { added } from '../../sim/growth.ts';
import * as T from 'three';
import { COSTS, DECOR, DECOR_IDS, PAY, SHEET, TERRAIN, type DecorId, type SignalKind, type StopKind } from '../../sim/data.ts';
import { back, cell, cellOf, DX, DY, going, goingDir, goingNode, node, nx, ny, nz, step, turn } from '../../sim/grid.ts';
import { findWay, meets, planShape, planSignal, planStop, planTrack, sizeOf, squaresOf, standsOn, stopCost, type Shaping } from '../../sim/rules.ts';
import type { Command } from '../../sim/sim.ts';
import { canRemove, isPlatform, type Stop } from '../../sim/track.ts';
import type { Game } from '../game.ts';
import { STEP, Soup } from '../render/ground.ts';
import { CHEVRON, type Recipe } from '../render/models.ts';
import { decoration } from '../render/scenery.ts';
import { Batch, fold, rgb, type Colour } from '../render/paper.ts';
import { TrackView } from '../render/track.ts';
import { signalAt } from '../render/railway.ts';
import { Outline } from '../render/outline.ts';
import { version } from '../render/crafted.ts';
import { structure, type Structure } from '../render/structures.ts';
import { LIVERIES } from '../../sim/data.ts';

export type Tool = 'look' | 'track' | 'signals' | 'structures' | 'wires' | 'decor' | 'copy' | 'paste' | 'remove' | 'land';
export type Built = Exclude<StopKind, 'platform' | 'gate' | 'decor'>;
export const BUILT: [kind: Built, fuel: 'coal' | 'diesel' | undefined, name: string, picture: string, lock: string][] = [
  ['depot', undefined, 'Depot', 'depot', ''], ['fuel', 'coal', 'Coal stop', 'coalstop', 'fuel'], ['fuel', 'diesel', 'Diesel stop', 'dieselstop', 'fuel'], ['siding', undefined, 'Waiting siding', 'siding', 'siding'],
  ['yard', undefined, 'Storage yard', 'yard', 'yard'], ['waypoint', undefined, 'Waypoint', 'waypoint', 'waypoint'], ['substation', undefined, 'Substation', 'substation', 'substation'],
];
export const SHAPES: [Shaping, string, string][] = [['up', 'Raise', 'raise'], ['down', 'Lower', 'lower'], ['level', 'Level', 'level']];
export const KINDS: [SignalKind, string][] = [['block', 'Block signal'], ['chain', 'Chain signal'], ['priority', 'Priority signal']];
interface Layout { edges: [number, number, number, number, number, number][]; signals: [number, number, number, number, SignalKind][]; w: number; h: number }
export interface Hint { text: string; cost?: number; /** Money that would come back. */ gain?: number; bad?: boolean; at: { x: number; y: number; z: number } }

export class Tools {
  tool: Tool = 'look';
  kind: SignalKind = 'block';
  built = 0;
  /** Which decoration. */
  decor = 0;
  /** What shaping the ground does. */
  how: Shaping = 'up';
  /** The height being levelled to: that of the square the drag began on. */
  private to = 0;
  /** How many steps above the ground new track ends. */
  up = 0;
  /** Whether new track is the fast kind. */
  fast = false;
  hint?: Hint;
  /** What's under the pointer, when only looking. */
  over: { train?: number; stop?: number; town?: number; gate?: number; sheet?: string; /** Its name in routines. */ place?: string } = {};
  private game: Game;
  private marks: T.Group;
  private from?: number;
  private heading = -1;
  private dragged = false;
  private corner?: [number, number];
  private spun?: number; private turned?: number;
  /** How many sides round from the nearest one something beside the track has been turned. */
  private sides = 0;
  private at?: { x: number; z: number; y: number };
  private last: [number, number] = [0, 0];
  private stale = true;
  private looked = 0;
  private plan?: Command;
  private lay?: Layout;
  private ghost?: T.Mesh;
  private ghostMaterial = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, depthTest: false, depthWrite: false, side: T.DoubleSide });
  private models = new Map<string, Batch>();
  private square = new Outline();
  private seen = '';

  constructor(game: Game) {
    this.game = game;
    this.marks = game.scene.marks;
    this.marks.add(this.square.mesh);
    game.world.on('track', () => { this.stale = true; });
  }
  pick(t: Tool) {
    // The way decorations face is remembered while you're off doing something else.
    if (this.tool === 'decor') this.turned = this.spun;
    this.tool = t; this.from = undefined; this.heading = -1; this.corner = undefined; this.spun = t === 'decor' ? this.turned : undefined; this.sides = 0; this.stale = true; this.plan = undefined; this.seen = '';
    this.game.scene.building = t !== 'look';
    this.game.scene.track.xray(t !== 'look');
    this.game.overlay();
    this.clear();
  }
  get structure() { return BUILT[this.built]; }
  /** Backs out one step. Says whether there was anything to back out of. */
  cancel() {
    if (this.from !== undefined || this.corner) { this.from = undefined; this.corner = undefined; this.heading = -1; this.stale = true; return true; }
    if (this.tool === 'look') return false;
    this.pick('look');
    return true;
  }
  /** Whether what's being placed can be turned. */
  get turns() { return this.tool === 'structures' || this.tool === 'decor' || this.tool === 'paste' || this.tool === 'signals'; }
  /** The next kind of signal or structure. */
  next(by: number) {
    if (this.tool === 'signals') { const l = KINDS.filter(([k]) => this.game.world.has(k)); if (l.length) this.kind = l[(l.findIndex(([k]) => k === this.kind) + by + l.length) % l.length][0]; }
    else if (this.tool === 'decor') {
      // Stepping through them passes over packs you haven't got.
      const has = (i: number) => DECOR[DECOR_IDS[i]].pack === 'starter' || this.game.unlocked(`pack_${DECOR[DECOR_IDS[i]].pack}`), n = DECOR_IDS.length;
      let i = (((this.decor + by) % n) + n) % n;
      while (!has(i)) i = (i + (by < 0 ? n - 1 : 1)) % n;
      this.decor = i;
    }
    else if (this.tool === 'land') this.how = SHAPES[(SHAPES.findIndex(([h]) => h === this.how) + by + SHAPES.length) % SHAPES.length][0];
    else if (this.tool === 'structures') { this.built = (this.built + by + BUILT.length) % BUILT.length; this.spun = undefined; this.sides = 0; }
    this.stale = true;
  }
  /** Looks again, after something about the tool was changed from outside. */
  stale_() { this.stale = true; }
  raise(by: number) {
    if (this.tool === 'land') { this.how = by > 0 ? 'up' : 'down'; this.stale = true; return; }
    this.up = Math.max(0, Math.min(6, this.up + by)); this.stale = true; }
  /** Turns what's being placed one way, or back the other. */
  spin(by = 1) {
    if (this.tool === 'signals') this.sides ^= 1;
    else if (this.tool === 'paste' && this.lay) for (let i = 0; i < (by < 0 ? 3 : 1); i++) this.lay = turned(this.lay);
    else if (this.tool === 'structures' && this.structure[0] !== 'depot') this.sides += by;
    else this.spun = ((this.spun ?? this.shown) + 2 * by) & 7;
    this.stale = true;
  }
  private shown = 0;

  // ---- The pointer
  move(px: number, py: number) { this.last = [px, py]; this.stale = true; }
  /** A press. Returns whether the tool wants it, or it should move the camera. */
  down(px: number, py: number): boolean {
    this.move(px, py); this.update();
    if (this.tool === 'look' || !this.at) return false;
    const x = Math.round(this.at.x), z = Math.round(this.at.z);
    this.dragged = false;
    if (this.tool === 'track' || this.tool === 'wires') { if (this.from === undefined) { this.from = this.begin(x, z); this.heading = -1; this.stale = true; this.game.feel.play('tick', 'tiny', undefined, { sound: 'tick' }); } return true; }
    if (this.tool === 'remove' || this.tool === 'copy' || this.tool === 'land') { this.corner = [x, z]; this.to = this.game.world.ground.high(x, z); this.stale = true; return true; }
    return true;
  }
  up_(px: number, py: number) {
    this.move(px, py); this.update();
    const c = this.plan, { game } = this;
    if (this.tool === 'track' || this.tool === 'wires') {
      if (this.from === undefined || !this.dragged) return;
      if (!c) { if (this.hint?.bad) this.refuse(this.hint.text); return; }
      const l = (c as Command & { k: 'build' }).edges, i = l.length - 4, end = step(l[i], l[i + 1], l[i + 2]);
      this.game.build(c);
      // Carry on from where it ended.
      this.from = game.world.track.degree(end) > 1 ? undefined : end; this.heading = l[i + 1]; this.dragged = false; this.plan = undefined; this.stale = true;
      return;
    }
    if (this.tool === 'copy') {
      const l = this.lay_();
      this.corner = undefined;
      if (l) { this.lay = l; this.pick('paste'); game.toast('Copied'); } else this.refuse('There’s no track in there to copy');
      return;
    }
    if (this.tool === 'land') {
      this.corner = undefined; this.stale = true;
      if (c) game.build(c); else if (this.hint?.bad) this.refuse(this.hint.text);
      return;
    }
    if (this.tool === 'remove') { this.corner = undefined; this.stale = true; if (c) game.build(c); else this.refuse(this.hint?.text ?? 'There’s nothing of yours there'); return; }
    // Decorations keep the way you turned them, for the next one.
    if (c) { game.build(c); if (this.tool !== 'decor') this.spun = undefined; this.stale = true; } else if (this.hint?.bad) this.refuse(this.hint.text);
  }
  private refuse(why: string) { this.game.no(why); }
  private begin(x: number, z: number) {
    const w = this.game.world, l = w.track.levels.get(cell(x, z)), want = w.ground.high(x, z) + this.up;
    return node(x, z, l?.length ? l.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : Math.min(6, want));
  }

  /** Works out what the tool would do here, once for each time something moved. */
  update() {
    const { game } = this, w = game.world;
    const was = this.at;
    this.at = game.scene.view.pick(this.last[0], this.last[1], w.ground);
    // The table may have moved under a still pointer, and so may a train.
    if (!was !== !this.at || (was && this.at && Math.hypot(was.x - this.at.x, was.z - this.at.z) > 0.02) || (this.tool === 'look' && performance.now() - this.looked > 120)) this.stale = true;
    if (!this.stale) return;
    this.looked = performance.now();
    this.stale = false;
    this.hint = undefined; this.plan = undefined;
    this.square.hide();
    game.scene.places.unlight();
    for (const b of this.models.values()) { b.clear(); }
    const at = this.at;
    if (!at) { this.shape(); return this.flush(); }
    const x = Math.round(at.x), z = Math.round(at.z);
    if (this.tool === 'look') this.look();
    else if (this.tool === 'track' || this.tool === 'wires') this.track(x, z);
    else if (this.tool === 'signals') this.signal(at);
    else if (this.tool === 'structures' || this.tool === 'decor') this.place(at, x, z);
    else if (this.tool === 'paste') this.paste(x, z);
    else if (this.tool === 'land') this.shapeLand(x, z);
    else this.area(x, z);
    this.flush();
  }
  private flush() { for (const b of this.models.values()) b.done(); }
  private clear() { this.shape(); this.square.hide(); this.hint = undefined; this.game.scene.places.unlight(); for (const b of this.models.values()) b.clear(); this.flush(); }
  private shape(g?: T.BufferGeometry, material: T.Material = this.ghostMaterial) {
    if (this.ghost) { this.marks.remove(this.ghost); this.ghost.geometry.dispose(); this.ghost = undefined; }
    if (g) { this.ghost = new T.Mesh(g, material); this.ghost.renderOrder = 5; this.marks.add(this.ghost); }
  }
  /** A see-before-you-buy copy of something that stands beside the track. */
  private stand(kind: Built, at: number, fuel?: 'coal' | 'diesel') { const { name, make } = structure((kind === 'fuel' ? fuel ?? 'coal' : kind) as Structure, version(nx(at), ny(at))); return this.model(name, make); }
  private model(name: string, r: Recipe) { let b = this.models.get(name); if (!b) { this.models.set(name, (b = new Batch(fold(r), 2))); this.marks.add(b.mesh); if (name === 'way') { (b.mesh.material as T.Material).transparent = true; b.mesh.renderOrder = 7; } } return b; }
  private box(x: number, y: number, z: number, sx = 1, sz = 1) { this.square.show(x, y, z, sx, sz, this.tool === 'remove' ? 'remove' : 'place'); }

  private look() {
    const { game } = this, w = game.world, v = game.scene.view, over: Tools['over'] = {};
    this.shape();
    const t = game.picking ? 0 : game.scene.trains.pick(this.last[0], this.last[1], (x, y, z) => v.project(x, y, z), v.camera.projectionMatrix.elements[5] * innerHeight / 2 / v.cfar);
    if (t) over.train = t;
    else if (this.at) {
      const x = Math.round(this.at.x), z = Math.round(this.at.z), here = w.track.stopAt.get(node(x, z, w.ground.high(x, z)))?.[0];
      const near = w.track.cells.get(cell(x, z)), s = near !== undefined && near > 0 ? w.track.stops.get(near) : undefined;
      // Towns and gates go by what's drawn under the pointer, so the land between their buildings picks nothing.
      const solid = this.solid();
      if (s && s.kind !== 'platform' && s.kind !== 'gate') over.stop = s.id;
      else if (solid?.town) over.town = solid.town;
      else if (solid?.gate) { const g = solid.gate, [a, b] = [Math.floor(g.of! / 16384) - 8192, (g.of! % 16384) - 8192]; over.gate = g.id; over.sheet = `${a},${b}`; over.place = g.name; }
      else if (here && !isPlatform(here)) over.stop = here.id;
      else { const k = `${Math.floor(x / SHEET.size)},${Math.floor(z / SHEET.size)}`, q = w.sheets.get(k); if (q && !q.open) over.sheet = k; }
    }
    over.place ??= over.town ? w.towns.get(over.town)?.name : over.stop ? w.track.stops.get(over.stop)?.name : undefined;
    if (game.picking) this.aim(over);
    else {
      // Whatever a click would choose is lit, gently.
      const g = game.scene.places.glow;
      g.soft = true; g.colour = 'gold';
      if (over.town) g.towns.add(over.town); else if (over.stop ?? over.gate) g.stops.add((over.stop ?? over.gate)!);
    }
    document.body.classList.toggle('can-pick', game.picking && !!over.place);
    this.over = over;
    game.scene.trains.hovered = over.train ?? 0;
  }

  /** The town building, station or gate the pointer is on, taking the nearest if there's more than one. */
  private solid(): { town?: number; gate?: Stop } | undefined {
    const { world: w, scene } = this.game, [px, py] = this.last, at = this.at!;
    let best: { town?: number; gate?: Stop } | undefined, least = Infinity;
    const box = (x0: number, z0: number, x1: number, z1: number, high: number, what: { town?: number; gate?: Stop }, base = 0) => { const d = scene.view.hits(px, py, x0, base - 0.1, z0, x1, base + high, z1); if (d !== undefined && d < least) { least = d; best = what; } };
    for (const t of w.towns.values()) {
      if (Math.abs(t.x - at.x) > 24 || Math.abs(t.y - at.z) > 24) continue;
      for (const b of t.buildings) box(b.x - 0.4, b.y - 0.4, b.x + b.w - 0.6, b.y + b.h - 0.6, b.id === 'houses' || added(b.id) ? 0.9 : 1.3, { town: t.id });
      // The station down the middle, between its two platforms.
      const x = t.along ? t.x : t.x - t.length / 2, z = t.along ? t.y - t.length / 2 : t.y;
      if (t.along) box(x - 0.5, z - 0.2, x + 0.5, z + t.length + 0.2, 1, { town: t.id }); else box(x - 0.2, z - 0.5, x + t.length + 0.2, z + 0.5, 1, { town: t.id });
    }
    for (const g of w.track.stops.values()) {
      if (g.kind !== 'gate') continue;
      const x = nx(g.node), z = ny(g.node);
      if (g.dir) box(x - 0.8, z, x + 0.8, z + g.length, 1.65, { gate: g }); else box(x, z - 0.8, x + g.length, z + 0.8, 1.65, { gate: g });
    }
    return best;
  }

  /** While a place is being chosen for a routine: finds the one under the pointer, or close to it, and lights it up. */
  private aim(over: Tools['over']) {
    const { world: w, scene } = this.game, ok = new Set(this.game.places().map(p => p.name)), glow = scene.places.glow;
    const spots = [...[...w.towns.values()].map(t => ({ name: t.name, town: t.id, stop: 0, x: t.x, z: t.y, y: [0, 3.3] })), ...[...w.track.stops.values()].filter(s => !isPlatform(s) || s.kind === 'gate').map(s => ({ name: s.name, town: 0, stop: s.id, x: nx(s.node) + (s.dir ? 0 : s.length / 2), z: ny(s.node) + (s.dir ? s.length / 2 : 0), y: [nz(s.node) * STEP, nz(s.node) * STEP + 2] }))].filter(s => ok.has(s.name));
    let best = spots.find(s => s.name === over.place), least = 46;
    if (!best) for (const s of spots) for (const y of s.y) { const [px, py, on] = scene.view.project(s.x, y, s.z), d = Math.hypot(px - this.last[0], py - this.last[1]); if (on && d < least) { least = d; best = s; } }
    over.place = best?.name;
    if (!best) return;
    glow.colour = 'gold';
    if (best.town) glow.towns.add(best.town); else glow.stops.add(best.stop);
  }

  private track(x: number, z: number) {
    const { game } = this, w = game.world, wire = this.tool === 'wires';
    const high = w.ground.high(x, z), l = w.track.levels.get(cell(x, z)), up = Math.min(6, high + this.up), y = (l?.[0] ?? up) * STEP;
    this.box(x, y, z);
    if (this.from === undefined) { this.shape(); if (this.up) this.hint = { text: `${this.up} up`, at: { x, y: y + 0.6, z } }; this.dragged = false; return; }
    const fx = nx(this.from), fz = ny(this.from);
    if (fx === x && fz === z) { this.shape(); return; }
    this.dragged = true;
    const apart = this.game.shift, fast = this.fast && !wire && w.has('fasttrack'), can = (k: string) => w.has(k), key = `${this.from},${x},${z},${this.up},${apart},${fast},${w.track.version}`;
    if (key !== this.seen) {
      this.seen = key;
      // The way may start in a new direction if the old one leads nowhere good.
      this.found = findWay(w.board, this.from, [x, z], up, wire, this.heading, apart, can, fast) ?? (this.heading >= 0 ? findWay(w.board, this.from, [x, z], up, wire, -1, apart, can, fast) : undefined);
      if (this.found && this.heading >= 0 && this.found.length / 4 > Math.max(Math.abs(fx - x), Math.abs(fz - z)) * 1.6 + 4) this.found = findWay(w.board, this.from, [x, z], up, wire, -1, apart, can, fast) ?? this.found;
    }
    const list = this.found;
    if (!list) { this.shape(); this.hint = { text: 'There’s no way to lay track there', bad: true, at: { x, y: y + 0.6, z } }; return; }
    const plan = planTrack(w.board, w.you, list, [], k => w.has(k)), poor = plan.ok && plan.cost > w.money;
    this.shape(TrackView.ghost(list, plan.ok && !poor));
    if (!plan.ok) { this.hint = { text: plan.why, bad: true, at: { x, y: y + 0.6, z } }; return; }
    let bridge = 0, tunnel = 0;
    for (const e of plan.edges) { const h = w.ground.high(nx(e.b), ny(e.b)); if (nz(e.b) > h) bridge++; else if (nz(e.b) < h) tunnel++; }
    const e = list.length - 4, square = !wire && !meets(w.board, step(list[e], list[e + 1], list[e + 2]), list[e + 1]);
    this.hint = { text: poor ? 'Not enough money' : [square && 'Too sharp for trains to turn here', bridge && `${bridge} on bridges`, tunnel && `${tunnel} in tunnels`].filter(Boolean).join(', '), cost: plan.cost, bad: poor, at: { x, y: y + 0.6, z } };
    if (!poor && plan.edges.length) this.plan = { k: 'build', edges: list };
    else if (!poor) this.hint = { text: wire ? 'That’s wired already' : 'There’s track here already', at: { x, y: y + 0.6, z }, bad: true };
  }
  private found?: number[];

  /** The nearest place on the track to the pointer. */
  private nearest(at: { x: number; z: number }, ok: (n: number) => boolean) {
    const w = this.game.world, px = Math.round(at.x), pz = Math.round(at.z);
    let best = -1, least = 1.6;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of w.track.levels.get(cell(px + i, pz + j)) ?? []) {
      const n = node(px + i, pz + j, l), d = Math.hypot(px + i - at.x, pz + j - at.z) - (l === w.ground.high(px + i, pz + j) + this.up ? 0.01 : 0);
      if (d < least && ok(n)) { least = d; best = n; }
    }
    return best;
  }
  private signal(at: { x: number; z: number; y: number }) {
    const w = this.game.world, n = this.nearest(at, q => w.track.degree(q) === 2);
    if (n < 0) { this.shape(); this.hint = undefined; return; }
    const x = nx(n), z = ny(n), y = nz(n) * STEP, ways = w.track.adj.get(n)!.map((e, d) => (e ? d : -1)).filter(d => d >= 0);
    // It stands on the right of the trains it's for, so which side the pointer is on says which way it looks.
    const side = (d: number) => (at.x - x) * -DY[d] + (at.z - z) * DX[d], order = ways.sort((a, b) => side(b) - side(a)), d = order[this.sides & 1], other = order[1 - (this.sides & 1)];
    const r = planSignal(w.board, w.you, going(n, d), this.kind), lock = !w.has(this.kind);
    const cost = typeof r === 'string' ? 0 : r.cost, bad = lock || typeof r === 'string' || cost > w.money;
    const yaw = Math.atan2(DY[d], DX[d]) + Math.PI / 2;
    this.model(signalAt(this.kind, n).name, signalAt(this.kind, n).make).push(x + Math.cos(yaw) * 0.5, y + 0.05, z + Math.sin(yaw) * 0.5, yaw, rgb((bad ? 'brick' : LIVERIES[w.livery(w.you)]) as Colour), 0, 1, 1, 1);
    const { list, ahead, behind } = this.stretch(n, d, other);
    this.shape(this.game.scene.track.stretch(list, ahead, behind), this.game.scene.track.paint);
    // One every third square, by turns each way where trains can go both ways.
    if (ahead || behind) for (let i = list.length > 3 ? 3 : 0; i < list.length; i += 9) {
      const [m, q, dz] = list.slice(i, i + 3), turned = behind && (!ahead || i % 2 === 0);
      this.model('way', CHEVRON).push(nx(m) + DX[q] / 2, (nz(m) + dz / 2) * STEP + 0.17, ny(m) + DY[q] / 2, Math.atan2(DY[q], DX[q]) + (turned ? Math.PI : 0));
    }
    const says = ahead && behind ? 'Trains can go both ways' : ahead ? 'One way, along the arrows' : behind ? 'One way, against this signal' : 'Signals here point against each other, so nothing gets through';
    this.hint = { text: lock ? this.game.lockText(this.kind) : typeof r === 'string' ? `${r}. ${says}` : cost > w.money ? 'Not enough money' : says, cost: cost || undefined, bad, at: { x, y: y + 1.5, z } };
    if (!bad) this.plan = { k: 'signal', at: going(n, d), kind: this.kind };
  }
  /** The plain track either side of a signal, up to the next junctions, and which ways trains could go along it with that signal there. */
  private stretch(n: number, d: number, other: number) {
    const t = this.game.world.track, list: number[] = [];
    let ahead = true, behind = t.signals.has(going(n, other));
    const follow = (from: number, dir: number, put: (a: number, d: number, dz: number, b: number) => void) => {
      const seen = new Set([n]);
      for (let a = from, q = dir; ; ) {
        const e = t.edgeAt(a, q);
        if (!e) return;
        const dz = e.a === a ? e.dz : -e.dz, b = step(a, q, dz);
        put(a, q, dz, b);
        if (seen.has(b) || t.degree(b) !== 2) return;
        seen.add(b);
        const next = t.adj.get(b)!.findIndex((x, i) => x && i !== back(q));
        // `on` is whether trains going this way may pass, and `off` the other way.
        const on = t.signals.has(going(b, next)), off = t.signals.has(going(b, back(q)));
        if (on !== off) { if ((dir === d) === on) behind = false; else ahead = false; }
        a = b; q = next;
      }
    };
    follow(n, d, (a, q, dz) => list.push(a, q, dz));
    const before: number[][] = [];
    follow(n, other, (_a, q, dz, b) => before.unshift([b, back(q), -dz]));
    return { list: [...before.flat(), ...list], ahead, behind };
  }
  private place(at: { x: number; z: number; y: number }, x: number, z: number) {
    const look: DecorId | undefined = this.tool === 'decor' ? DECOR_IDS[this.decor] : undefined;
    const w = this.game.world, [kind, fuel, name, , lock]: [Built | 'decor', 'coal' | 'diesel' | undefined, string, string, string] = look ? ['decor', undefined, look, '', ''] : this.structure, me = LIVERIES[w.livery(w.you)] as Colour;
    this.shape();
    let n = node(x, z, w.ground.high(x, z)), d = this.spun ?? 0;
    // Something bigger than a square is held by its middle.
    const [wide, deep] = sizeOf(look, d);
    if (look) n = node(x - ((wide - 1) >> 1), z - ((deep - 1) >> 1), w.ground.high(x, z));
    if (kind === 'depot') {
      // Its doors open on to track that's beside it, if there is any.
      if (this.spun === undefined) { const near = [0, 2, 4, 6].filter(q => w.track.adj.has(step(n, q))); d = near.find(q => (w.track.adj.get(step(n, q)) ?? []).some((e, i) => e && turn(q, i) <= 1)) ?? near[0] ?? this.shown; }
    } else if (kind !== 'substation' && kind !== 'decor') {
      const m = this.nearest(at, q => w.track.degree(q) > 0 && !w.track.insidePlatform(q));
      if (m < 0) { this.hint = { text: 'Place it on track', bad: true, at: { x, y: at.y + 0.8, z } }; this.stand(kind as Built, n, fuel).push(x, at.y, z, 0, rgb('brick'), 0, 1, 1, 1); return; }
      n = m;
      const free = [0, 1, 2, 3, 4, 5, 6, 7].filter(q => !planStop(w.board, kind, n, q));
      const lean = (q: number) => (DX[q] * (at.x - nx(n)) + DY[q] * (at.z - ny(n))) / Math.hypot(DX[q], DY[q]) - (q & 1 ? 0.12 : 0);
      d = free.slice().sort((a, b) => lean(b) - lean(a))[0] ?? 2;
      if (this.sides && free.length) d = free[(((free.indexOf(d) + this.sides) % free.length) + free.length) % free.length];
    }
    this.shown = d;
    const why = !this.game.unlocked(lock) ? this.game.lockText(lock) : planStop(w.board, kind, n, d, look), cost = stopCost(kind, look), poor = cost > w.money, bad = !!why || poor;
    const c = standsOn({ kind, node: n, dir: d }), mx = (wide - 1) / 2, mz = (deep - 1) / 2, bx = (c === undefined ? nx(n) : Math.floor(c / 16384) - 8192) + mx, bz = (c === undefined ? ny(n) : (c % 16384) - 8192) + mz, y = nz(n) * STEP;
    const yaw = Math.atan2(DY[d], DX[d]) - (kind === 'depot' || kind === 'decor' ? 0 : kind === 'substation' || kind === 'waypoint' ? Math.atan2(DY[d], DX[d]) : Math.PI / 2);
    (look ? this.model(decoration(look, n).name, decoration(look, n).make) : this.stand(kind as Built, n, fuel)).push(kind === 'waypoint' ? bx + 0.52 : bx, y + 0.03, kind === 'waypoint' ? bz - 0.52 : bz, yaw, rgb(bad ? 'brick' : me), 0, 1, 1, 1);
    this.box(bx, y, bz, wide, deep);
    this.hint = { text: why ?? (poor ? 'Not enough money' : ''), cost, bad, at: { x: bx, y: y + 1.8, z: bz } };
    if (!bad) this.plan = { k: 'stop', kind, node: n, dir: d, fuel, ...(look ? { look } : {}) };
  }

  // ---- The ground
  private shapeLand(x: number, z: number) {
    const w = this.game.world, most = TERRAIN.most - 1;
    const [a, b] = this.corner ?? [x, z];
    // A drag stops growing at the most that can be shaped in one go.
    const c = a + Math.max(-most, Math.min(most, x - a)), d = b + Math.max(-most, Math.min(most, z - b));
    const area = { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a) + 1, h: Math.abs(d - b) + 1, how: this.how, ...(this.how === 'level' ? { to: this.corner ? this.to : w.ground.high(x, z) } : {}) };
    const locked = !w.has('terraform'), plan = planShape(w.board, area), poor = plan.ok && plan.cost > w.money, bad = locked || !plan.ok || poor;
    this.box(area.x + (area.w - 1) / 2, (area.how === 'level' && this.corner ? this.to : w.ground.high(x, z)) * STEP, area.y + (area.h - 1) / 2, area.w, area.h);
    // Each square that would change is shown as the block that would be added or cut away.
    const soup = new Soup(), colour = rgb(bad ? 'brick' : LIVERIES[w.livery(w.you)] as Colour);
    if (plan.ok) for (const [sx, sy, was, high] of plan.squares) {
      const y = high * STEP + 0.05, low = was * STEP + 0.05, p = (i: number, j: number, q: number) => [sx + i * 0.4, q, sy + j * 0.4];
      soup.quad(p(-1, -1, y), p(-1, 1, y), p(1, 1, y), p(1, -1, y), colour);
      if (was !== high) for (const [i, j, k, l] of [[-1, 1, 1, 1], [1, 1, 1, -1]]) soup.quad(p(i, j, low), p(k, l, low), p(k, l, y), p(i, j, y), colour, undefined, 0.7);
    }
    else if (plan.at) { const [sx, sy] = plan.at, y = w.ground.high(sx, sy) * STEP + 0.07, p = (i: number, j: number) => [sx + i * 0.45, y, sy + j * 0.45]; soup.quad(p(-1, -1), p(-1, 1), p(1, 1), p(1, -1), rgb('brick')); }
    this.shape(soup.p.length ? soup.mesh(this.ghostMaterial, false).geometry : undefined);
    // Levelling one square with itself is only the start of a drag.
    const idle = !plan.ok && !locked && this.how === 'level' && !this.corner;
    const text = locked ? this.game.lockText('terraform') : idle ? 'Drag from the height you want' : !plan.ok ? plan.why : poor ? 'Not enough money' : '';
    this.hint = { text, cost: plan.ok ? plan.cost : undefined, bad: bad && !idle, at: { x, y: w.ground.high(x, z) * STEP + 1, z } };
    if (!bad) this.plan = { k: 'terrain', ...area };
  }

  // ---- Areas
  private rect(x: number, z: number): [number, number, number, number] { const [a, b] = this.corner ?? [x, z]; return [Math.min(a, x), Math.min(b, z), Math.max(a, x), Math.max(b, z)]; }
  private area(x: number, z: number) {
    const w = this.game.world, r = this.rect(x, z), one = !this.corner || (r[0] === r[2] && r[1] === r[3]), inside = (n: number) => { const a = nx(n), b = ny(n); return a >= r[0] && a <= r[2] && b >= r[1] && b <= r[3]; };
    this.box((r[0] + r[2]) / 2, one ? this.at!.y : 0.02, (r[1] + r[3]) / 2, r[2] - r[0] + 1, r[3] - r[1] + 1);
    if (this.tool === 'copy') { this.shape(); this.hint = { text: this.corner ? `${r[2] - r[0] + 1} by ${r[3] - r[1] + 1}` : 'Drag over what you want to copy', at: { x, y: 0.8, z } }; return; }
    const edges: number[] = [], signals: number[] = [], stops: number[] = [];
    let sum = 0;
    if (one) {
      const o = w.track.cells.get(cell(x, z)), s = o !== undefined && o > 0 ? w.track.stops.get(o) : [...(w.track.levels.get(cell(x, z)) ?? [])].map(l => w.track.stopAt.get(node(x, z, l))?.find(q => q.kind === 'waypoint')).find(Boolean);
      if (s && !isPlatform(s) && canRemove(s, w.you)) { stops.push(s.id); sum += s.cost; }
      else {
        const n = this.nearest(this.at!, () => true), sign = this.signalNear();
        // A signal goes before the track it stands on.
        if (sign !== undefined) { signals.push(sign); sum += COSTS.signal[w.track.signals.get(sign)!.kind]; }
        else if (n >= 0) {
          {
            let best: number | undefined, least = 9;
            w.track.adj.get(n)!.forEach((e, d) => { if (!e) return; const q = Math.hypot(nx(n) + DX[d] / 2 - this.at!.x, ny(n) + DY[d] / 2 - this.at!.z); if (q < least && e.owner === w.you) { least = q; best = e.k; } });
            if (best !== undefined) { edges.push(best); sum += w.track.edges.get(best)!.cost; }
          }
        }
      }
    } else {
      for (const e of w.track.edges.values()) if (e.owner === w.you && inside(e.a) && inside(e.b)) { edges.push(e.k); sum += e.cost; }
      for (const s of w.track.signals.values()) if (s.owner === w.you && inside(goingNode(s.at))) { signals.push(s.at); sum += COSTS.signal[s.kind]; }
      for (const s of w.track.stops.values()) if (canRemove(s, w.you) && (inside(s.node) || (s.kind === 'decor' && squaresOf(s).some(c => inside(node(Math.floor(c / 16384) - 8192, (c % 16384) - 8192, 0)))))) { stops.push(s.id); sum += s.cost; }
    }
    if (!edges.length && !signals.length && !stops.length) { this.shape(); this.hint = this.corner && !one ? { text: 'There’s nothing of yours there', bad: true, at: { x, y: 0.9, z } } : undefined; return; }
    this.shape(TrackView.ghost(edges.slice(0, 1500).flatMap(k => { const e = w.track.edges.get(k)!; return [e.a, e.d, e.dz, 0]; }), false));
    const { glow } = this.game.scene.places, single = edges.length + signals.length + stops.length === 1;
    if (single && signals.length) { const k = signals[0], n = goingNode(k), yaw = Math.atan2(DY[goingDir(k)], DX[goingDir(k)]) + Math.PI / 2; this.box(nx(n) + Math.cos(yaw) * 0.5, nz(n) * STEP, ny(n) + Math.sin(yaw) * 0.5, 0.6, 0.6); }
    glow.colour = 'brick';
    for (const i of stops.slice(0, 200)) glow.stops.add(i);
    for (const i of signals.slice(0, 400)) glow.signals.add(i);
    this.hint = { text: '', gain: Math.round(sum * PAY.refund), at: { x, y: 0.9 + this.at!.y, z } };
    this.plan = { k: 'remove', edges, signals, stops };
  }
  /** The player's own signal nearest the pointer, going by where its post stands or by the whole of it on the screen. */
  private signalNear() {
    const w = this.game.world, v = this.game.scene.view, at = this.at!;
    let best: number | undefined, least = 0.62;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const l of w.track.levels.get(cell(Math.round(at.x) + i, Math.round(at.z) + j)) ?? []) for (let d = 0; d < 8; d++) {
      const n = node(Math.round(at.x) + i, Math.round(at.z) + j, l), k = going(n, d);
      if (w.track.signals.get(k)?.owner !== w.you) continue;
      const yaw = Math.atan2(DY[d], DX[d]) + Math.PI / 2, x = nx(n) + Math.cos(yaw) * 0.5, z = ny(n) + Math.sin(yaw) * 0.5, y = nz(n) * STEP;
      const [ax, ay] = v.project(x, y, z), [bx, by] = v.project(x, y + 1, z), tall = Math.max(1, Math.hypot(bx - ax, by - ay)), t = Math.max(0, Math.min(1, ((this.last[0] - ax) * (bx - ax) + (this.last[1] - ay) * (by - ay)) / tall ** 2));
      const far = Math.min(Math.hypot(x - at.x, z - at.z), (Math.hypot(this.last[0] - ax - (bx - ax) * t, this.last[1] - ay - (by - ay) * t) / tall) * 1.6);
      if (far < least) { least = far; best = k; }
    }
    return best;
  }
  private lay_(): Layout | undefined {
    const w = this.game.world, [x, z] = [Math.round(this.at!.x), Math.round(this.at!.z)], r = this.rect(x, z), inside = (n: number) => nx(n) >= r[0] && nx(n) <= r[2] && ny(n) >= r[1] && ny(n) <= r[3];
    const edges: Layout['edges'] = [], signals: Layout['signals'] = [];
    for (const e of w.track.edges.values()) if (e.owner >= 0 && inside(e.a) && inside(e.b)) edges.push([nx(e.a) - r[0], ny(e.a) - r[1], nz(e.a), e.d, e.dz, Number(e.wire) | (e.fast ? 2 : 0)]);
    for (const s of w.track.signals.values()) { const n = goingNode(s.at); if (inside(n)) signals.push([nx(n) - r[0], ny(n) - r[1], nz(n), goingDir(s.at), s.kind]); }
    return edges.length ? { edges, signals, w: r[2] - r[0] + 1, h: r[3] - r[1] + 1 } : undefined;
  }
  private paste(x: number, z: number) {
    const w = this.game.world, l = this.lay;
    if (!l) return;
    const ox = x - Math.floor(l.w / 2), oz = z - Math.floor(l.h / 2), wires = w.has('wire');
    const edges = l.edges.flatMap(([a, b, c, d, dz, wire]) => [node(ox + a, oz + b, c), d, dz, wire & ((wires ? 1 : 0) | (w.has('fasttrack') ? 2 : 0))]);
    const signals = l.signals.filter(s => w.has(s[4])).map(([a, b, c, d, kind]) => [going(node(ox + a, oz + b, c), d), kind] as [number, SignalKind]);
    const plan = planTrack(w.board, w.you, edges, signals, k => w.has(k)), poor = plan.ok && plan.cost > w.money, bad = !plan.ok || poor;
    this.shape(TrackView.ghost(edges, !bad));
    for (const [k, kind] of signals.slice(0, 200)) { const n = goingNode(k), yaw = Math.atan2(DY[goingDir(k)], DX[goingDir(k)]) + Math.PI / 2; this.model(structure(kind).name, structure(kind).make).push(nx(n) + Math.cos(yaw) * 0.5, nz(n) * STEP + 0.05, ny(n) + Math.sin(yaw) * 0.5, yaw, rgb(bad ? 'brick' : 'bone'), 0, 1, 1, 1); }
    this.hint = { text: plan.ok ? (poor ? 'Not enough money' : '') : plan.why, cost: plan.ok ? plan.cost : undefined, bad, at: { x, y: 1.2, z } };
    if (!bad) this.plan = { k: 'build', edges, signals };
  }
}
/** A quarter turn to the right. */
function turned(l: Layout): Layout {
  const t = (x: number, z: number): [number, number] => [l.h - 1 - z, x];
  return {
    w: l.h, h: l.w,
    edges: l.edges.map(([x, z, y, d, dz, w]) => { const [a, b] = t(x, z), q = (d + 2) & 7; if (q < 4) return [a, b, y, q, dz, w]; return [a + DX[q], b + DY[q], y + dz, back(q), -dz, w]; }),
    signals: l.signals.map(([x, z, y, d, k]) => [...t(x, z), y, (d + 2) & 7, k] as Layout['signals'][number]),
  };
}
export { cellOf };
export type { Stop };
