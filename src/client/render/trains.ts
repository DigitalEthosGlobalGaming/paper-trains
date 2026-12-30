/** Draws every train in view, worked out from its path and speed at the moment being drawn. */
import * as T from 'three';
import { ENGINES, ENGINE_IDS, LIVERIES, WAGON_IDS, GOOD_IDS, WAGONS, type EngineId, type GoodId, type WagonId } from '../../sim/data.ts';
import { going } from '../../sim/grid.ts';
import { placeAt, speedAt } from '../../sim/motion.ts';
import type { Block } from '../../sim/track.ts';
import { setting } from '../settings.ts';
import { PAPER_ENGINES } from './engines.ts';
import { BIG_WAGONS, looks, PAPER_WAGONS } from './wagons.ts';
import { whole } from './crafted.ts';
import type { Seen, World } from '../state/world.ts';
import type { Effects } from './effects.ts';
import { CARGO_MODELS, TROUBLE } from './models.ts';
import { Batch, fold, rgb, type Colour } from './paper.ts';
import { indexAt, sample, type Spot } from './way.ts';
import { Strings } from './string.ts';

const RIDE = 0.075;
export interface Drawn { id: number; x: number; y: number; z: number; yaw: number; s: number; v: number; hidden: boolean; /** Where its headlight is, and how steeply the engine is climbing. */ lx: number; ly: number; lz: number; pitch: number }
interface Memory extends Drawn { ox: number; oy: number; oz: number; os: number; jumps: number; puffed: number; at: number; tip: number }
const FADE = 0.16, LOST = 4;
/** Where the smoke comes out, along the engine and up. */
const STACK: Partial<Record<EngineId, [number, number]>> = { steam1: [0.28, 1.12], steam2: [0.36, 1.0], diesel: [-0.26, 0.95], diesel2: [-0.12, 0.85] };

/**
 * How much bigger than life trains are drawn, so that they can all be picked out from far off. It grows gently as the
 * camera pulls back.
 */
const bigness = (distance: number) => 1 + 1.5 * Math.min(1, Math.max(0, (distance - 60) / 200));

export class TrainView {
  readonly group = new T.Group();
  readonly drawn = new Map<number, Memory>();
  /** Blocks with a train in them or on its way, and signals a train has been let past. */
  busy = new Set<Block>();
  granted = new Set<number>();
  /** How often trains have used each piece of track lately. */
  readonly use = new Map<number, number>();
  selected = new Set<number>();
  hovered = 0;
  private string: Strings;
  private engines = {} as Record<EngineId, Batch[]>;
  private wagons = {} as Record<WagonId, Batch[]>;
  private larger = {} as Record<WagonId, Batch[]>;
  private cargo = {} as Record<GoodId, Batch[]>;
  private flags = new Batch(fold(TROUBLE), 8);
  private rings = new Batch(fold(p => { p.col('gold', 1.3).loft([[[0, 0, -0.001], [0.26, 0.4, 0], [-0.26, 0.4, 0]], [[0, 0, 0.05], [0.26, 0.4, 0.05], [-0.26, 0.4, 0.05]]]); }), 8);
  private all: Batch[] = [];
  private tints = LIVERIES.map(l => rgb(l as Colour));
  private world: World; private effects: Effects;
  private swept = 0;
  private a: Spot = { x: 0, y: 0, z: 0 }; private b: Spot = { x: 0, y: 0, z: 0 };
  /** How many were drawn, for the frame counter. */
  shown = 0;

  constructor(world: World, effects: Effects) {
    this.world = world; this.effects = effects;
    const two = (r: Parameters<typeof fold>[0]) => [new Batch(fold(r), 16), new Batch(fold(r, 1), 32, { shadow: false })];
    for (const id of ENGINE_IDS) this.engines[id] = two(whole(PAPER_ENGINES[id]));
    for (const id of WAGON_IDS) { this.wagons[id] = two(whole(PAPER_WAGONS[id])); this.larger[id] = two(whole(BIG_WAGONS[id])); }
    for (const id of GOOD_IDS) this.cargo[id] = two(CARGO_MODELS[id]);
    this.all = [...Object.values(this.engines).flat(), ...Object.values(this.wagons).flat(), ...Object.values(this.larger).flat(), ...Object.values(this.cargo).flat(), this.flags, this.rings];
    for (const b of this.all) this.group.add(b.mesh);
    this.string = new Strings(world);
    this.group.add(this.string.mesh);
    world.on('gone', t => this.drawn.delete(t.id));
  }
  size(t: Seen) { return 1 + t.cars.length; }
  /** The middle of a train as it's drawn. */
  middle(id: number): { x: number; y: number; z: number } | undefined {
    const t = this.world.trains.get(id), d = this.drawn.get(id);
    if (!t || !d) return;
    if (t.stored) { const s = this.world.track.stops.get(t.here); if (s) { sample(t.path, 0, this.a); return { ...this.a }; } }
    sample(t.path, d.s - this.size(t) / 2, this.a);
    return { x: this.a.x + d.ox, y: this.a.y, z: this.a.z + d.oz };
  }

  /** How much bigger than life trains are being drawn. */
  private big = 1;
  /** How many vehicles of a train of `n` are drawn. Bigger than life, a long one shows fewer, so it covers about the same track. */
  private show(n: number) { return this.big > 1 ? Math.max(Math.min(n, 2), Math.round(n / this.big)) : n; }
  /** How far off things stay detailed: 1 is usual. */
  detail = 1;
  /** Trains that should be getting somewhere and haven't moved for a minute. */
  readonly stuck = new Set<number>();
  private stood = new Map<number, { x: number; z: number; since: number }>();
  /** Draws every train afresh where it is, without sliding there from where it was. */
  settle() { this.fresh = true; }
  private fresh = false;
  private watch(t: Seen, x: number, z: number, now: number) {
    // Waiting, loading and being stopped are all meant. Waiting for a full place to come free isn't, much.
    const trying = t.on && !t.stored && (t.state === 'moving' || t.state === 'signal' || t.state === 'thinking' || (t.state === 'waiting' && !!t.full));
    const was = this.stood.get(t.id);
    if (!trying || !was || now < was.since || Math.hypot(x - was.x, z - was.z) > 0.2) { this.stood.set(t.id, { x, z, since: now }); this.stuck.delete(t.id); }
    else if (now - was.since > 60) this.stuck.add(t.id);
  }
  update(dt: number, cx: number, cz: number, distance: number, building: boolean) {
    const { world: w } = this, now = w.now, steam = setting<boolean>('smoke');
    const reach = Math.max(34, distance * 1.45), big = this.big = bigness(distance), plain = distance > 42 * this.detail ? 1 : 0;
    for (const b of this.all) b.clear();
    this.shown = 0;
    // Forgotten here, so that they're all known again before anything next asks where one is.
    if (this.fresh) { this.fresh = false; this.drawn.clear(); }
    const fade = Math.exp(-dt / FADE);
    for (const t of w.trains.values()) {
      let m = this.drawn.get(t.id);
      const was = m && { x: m.x, y: m.y, z: m.z, s: m.s };
      w.catchUp(t);
      const told = placeAt(t.motion, now), v = speedAt(t.motion, now);
      if (m) m.os *= fade;
      let s = told + (m?.os ?? 0);
      sample(t.path, s, this.a);
      if (!m) this.drawn.set(t.id, (m = { id: t.id, x: this.a.x, y: this.a.y, z: this.a.z, yaw: 0, s, v, hidden: t.stored, ox: 0, oy: 0, oz: 0, os: 0, jumps: t.jumps, puffed: 0, at: now, tip: 0, lx: this.a.x, ly: this.a.y + 0.5, lz: this.a.z, pitch: 0 }));
      m.ox *= fade; m.oy *= fade; m.oz *= fade;
      if (m.jumps !== t.jumps && was) {
        // News changed where it should be. Carry on from where it was drawn, and slide over.
        m.jumps = t.jumps;
        m.os = 0; s = told; sample(t.path, s, this.a);
        const step = m.v * dt, dx = was.x - this.a.x, dz = was.z - this.a.z, off = Math.hypot(dx, dz);
        if (!t.stored && !m.hidden && off > step * 1.6 + 0.03 && off < LOST) {
          // Along the rails if it was somewhere on them, so that it never cuts a corner across the grass.
          const along = this.nearest(t.path, was.x, was.z, told);
          if (along !== undefined) { m.ox = m.oy = m.oz = 0; m.os = along - told; m.os -= Math.sign(m.os) * Math.min(Math.abs(m.os), step); s = told + m.os; sample(t.path, s, this.a); }
          else { const k = (off - step) / off; m.ox = dx * k; m.oy = (was.y - this.a.y) * k; m.oz = dz * k; }
        } else if (off >= LOST) m.ox = m.oy = m.oz = 0;
      }
      m.x = this.a.x + m.ox; m.y = this.a.y + m.oy; m.z = this.a.z + m.oz; m.s = s; m.v = v; m.hidden = t.stored;
      this.watch(t, m.x, m.z, now);
      if (t.stored) continue;
      if (Math.abs(m.x - cx) > reach + 12 || Math.abs(m.z - cz) > reach + 12) continue;
      this.shown++;
      this.draw(t, m, big, plain, steam && distance < 80 * this.detail, dt, building);
    }
    for (const b of this.all) b.done();
    const [chosen] = this.selected, m = this.drawn.get(chosen);
    this.string.show(chosen, m?.s ?? 0, distance);
    if ((this.swept -= dt) <= 0) { this.swept = 0.15; this.sweep(); }
  }

  /** How far along a path a spot is, if it's on it and not far from `s`. */
  private nearest(p: Seen['path'], x: number, z: number, s: number): number | undefined {
    const far = (at: number) => { sample(p, at, this.a); return Math.hypot(this.a.x - x, this.a.z - z); };
    let best = s, least = 9;
    for (let d = -LOST * 1.5; d <= LOST * 1.5; d += 0.25) { const at = s + d; if (at < 0) continue; const f = far(at); if (f < least) { least = f; best = at; } }
    for (let h = 0.125; h > 0.005; h /= 2) for (const at of [best - h, best + h]) { const f = far(at); if (f < least) { least = f; best = at; } }
    return least < 0.12 ? best : undefined;
  }

  private draw(t: Seen, m: Memory, big: number, plain: number, steam: boolean, dt: number, building: boolean) {
    const { a, b, world: w } = this, n = this.size(t), tint = this.tints[w.livery(t.owner)], p = t.path;
    const dry = w.fuelOf(t, m.s) <= 0 && ENGINES[t.engine].fuel !== 'wire', roll = m.s / 0.1;
    let last = NaN, tight = 0;
    // The wagons left out are picked evenly along the train.
    const show = this.show(n);
    for (let k = 0; k < show; k++) {
      const car = !k ? -1 : show === n ? k - 1 : Math.floor(((k - 0.5) * (n - 1)) / (show - 1)), at = m.s - (k + 0.5) * big;
      if (at < -0.45) continue;
      let yaw = this.pose(p, at, m, 0.31 * big);
      const y = a.y + RIDE, pitch = Math.atan2(b.y, 0.62);
      if (!Number.isNaN(last)) { let d = yaw - last; if (d > Math.PI) d -= 6.283; if (d < -Math.PI) d += 6.283; tight += (d - tight) * 0.6; }
      last = yaw;
      const lean = -tight * Math.min(1, m.v / 4) * 0.28;
      const x = a.x, z = a.z;
      if (car < 0) {
        m.yaw = yaw;
        this.lamp(m, yaw, pitch, big);
        const beat = m.v > 0.05 ? Math.sin(m.s * 5) * 0.012 : Math.sin(w.now * 2.6 + t.id) * 0.005, sag = dry ? 0.88 : 1;
        // Leaning back as it pulls away, and forward as it stops.
        const pull = Math.max(-1, Math.min(1, (m.v - (m.at || m.v)) / Math.max(dt, 0.004) / 3)); m.at = m.v; m.tip += (pull * 0.035 - m.tip) * Math.min(1, dt * 7);
        this.engines[t.engine][plain].push(x, y, z, yaw, tint, roll, 1, 1, 1, pitch + m.tip + (dry ? -0.05 : 0), lean, big, (sag + beat) * big, big);
        this.smoke(t, m, x, y, z, yaw, dry, steam, dt);
        if (t.state === 'flagged' || this.stuck.has(t.id)) this.flags.push(x, y + 0.75 * big, z, 0, tint, w.now * 2.4, 1, 1, 1, 0, 0, big);
        if (this.selected.has(t.id) || this.hovered === t.id) this.rings.push(x, y + (1.5 + Math.sin(w.now * 4) * 0.08) * big, z, -0.3 + Math.sin(w.now * 1.7) * 0.4, tint, 0, 1, 1, 1, 0, 0, (this.selected.has(t.id) ? 1 : 0.7) * big);
      } else {
        const c = t.cars[car];
        // Turned end for end, its wheels and leaning go the other way round too, and so does what's in it.
        const like = looks(t.id, car), e = like.turned ? -1 : 1, face = e < 0 ? yaw + Math.PI : yaw;
        const large = !!c.big;
        (large ? this.larger : this.wagons)[c.kind][plain].push(x, y, z, face, tint, e * roll, 1, like.fittings, 1, e * pitch, e * lean, big);
        // A larger wagon's load is heaped higher, without lifting off its deck.
        const heap = !large ? 1 : c.kind === 'tanker' ? 1.2 : 1.3;
        if (c.good && c.n > 0) this.cargo[c.good][plain].push(x, y - (large && c.kind === 'flat' ? 0.07 * big : 0), z, face, tint, 0, 1, Math.min(1, c.n / this.world.holds(t.owner, c.kind, c.big)), 1, e * pitch, e * lean, big, big * heap, big);
      }
      yaw = 0;
    }
    void building;
  }
  /** From the engine's middle in `a`, out to the lamp on its nose, up or down with the slope. */
  private lamp(m: Memory, yaw: number, pitch: number, big: number) {
    const out = 0.66 * big * Math.cos(pitch);
    m.pitch = pitch; m.lx = this.a.x + Math.cos(yaw) * out; m.ly = this.a.y + RIDE + (0.46 + 0.66 * Math.sin(pitch)) * big; m.lz = this.a.z + Math.sin(yaw) * out;
  }
  /** Puts a carriage's middle in `a`, and the way it climbs in `b`. Gives the way it looks. */
  private pose(p: Seen['path'], s: number, m: Memory, half: number) {
    const { a, b } = this;
    sample(p, s + half, a); sample(p, s - half, b);
    let dx = a.x - b.x, dz = a.z - b.z;
    const dy = a.y - b.y;
    if (Math.abs(dx) + Math.abs(dz) < 1e-3) { const i = Math.min(p.n.length - 2, indexAt(p, Math.max(0, s))); if (i >= 0) { sample(p, p.c[i + 1], a); sample(p, p.c[i], b); dx = a.x - b.x; dz = a.z - b.z; sample(p, s, a); sample(p, s, b); } }
    a.x = (a.x + b.x) / 2 + m.ox; a.y = (a.y + b.y) / 2 + m.oy; a.z = (a.z + b.z) / 2 + m.oz; b.y = dy;
    return Math.atan2(dz, dx);
  }
  private smoke(t: Seen, m: Memory, x: number, y: number, z: number, yaw: number, dry: boolean, steam: boolean, dt: number) {
    const st = STACK[t.engine], c = Math.cos(yaw), s = Math.sin(yaw);
    if (t.state === 'refuelling' && Math.random() < dt * 14) this.effects.pour(x, y, z, ENGINES[t.engine].fuel === 'diesel');
    if (t.engine === 'electric') { if (steam && m.v > 1 && Math.random() < dt * 2.5) this.effects.spark(x - 0.02 * c, y + 1.17, z - 0.02 * s); return; }
    if (!steam || dry || !st || (!m.v && !t.on)) return;
    // A puff for each beat of the wheels, or a slow one while it waits.
    const small = t.engine === 'diesel' || t.engine === 'diesel2';
    m.puffed += m.v > 0.1 ? (m.v * dt) / (small ? 0.9 : 0.5) : dt * 0.7;
    if (m.puffed < 1) return;
    m.puffed = 0;
    this.effects.puff(x + c * st[0], y + st[1], z + s * st[0], small ? 0.09 : t.engine === 'steam2' ? 0.17 : 0.14, small);
  }

  /** Works out which blocks are taken, from where trains are and how far each has been told it can go. */
  private sweep() {
    const { track } = this.world, now = this.world.now;
    this.busy.clear(); this.granted.clear();
    for (const t of this.world.trains.values()) {
      if (t.stored) continue;
      const p = t.path, s = placeAt(t.motion, now), n = p.d.length, from = Math.min(n - 1, indexAt(p, Math.max(0, s - this.size(t)))), head = indexAt(p, s), to = Math.min(n - 1, indexAt(p, t.motion.x));
      for (let i = Math.max(0, from); i <= to; i++) {
        const d = p.d[i], k = d < 4 ? going(p.n[i], d) : going(p.n[i + 1], (d + 4) & 7), b = track.edges.get(k)?.block;
        if (b) this.busy.add(b);
        if (i > head) this.granted.add(going(p.n[i], d));
        if (i === head) this.use.set(k, (this.use.get(k) ?? 0) + 0.15);
      }
    }
  }
  /** Lets the record of busy track fade, about ten minutes at a time. */
  forget(dt: number) {
    // Once a second is plenty for something that fades over minutes, and the record can be long.
    if ((this.faded += dt) < 1) return;
    const k = Math.exp(-this.faded / 400);
    this.faded = 0;
    for (const [e, v] of this.use) if (v * k < 0.02) this.use.delete(e); else this.use.set(e, v * k);
  }
  private faded = 0;

  /** The train nearest the pointer, among those drawn close to it. */
  pick(px: number, py: number, project: (x: number, y: number, z: number) => [number, number, boolean], scale: number): number {
    let best = 0, least = Math.max(15, 0.62 * this.big * scale);
    for (const t of this.world.trains.values()) {
      const m = this.drawn.get(t.id);
      if (!m || m.hidden) continue;
      const [hx, hy, ok] = project(m.x, m.y + 0.5, m.z);
      if (!ok || Math.hypot(hx - px, hy - py) > (this.size(t) + 1.5) * this.big * scale + 20) continue;
      for (let k = 0; k < this.show(this.size(t)); k++) { sample(t.path, m.s - (k + 0.5) * this.big, this.a); const [x, y] = project(this.a.x + m.ox, this.a.y + 0.45, this.a.z + m.oz), d = Math.hypot(x - px, y - py); if (d < least) { least = d; best = t.id; } }
    }
    return best;
  }
}
