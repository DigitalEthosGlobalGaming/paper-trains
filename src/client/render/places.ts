/** Towns, what's waiting at them, everything players build beside the track, and what grows between. */
import * as T from 'three';
import { flat, PIC, upright } from './art.ts';

/** The painted cut-outs stood in each planted decoration: which picture, where, and how big. */
const PLANTED: Partial<Record<DecorId, [cell: number, x: number, z: number, size: number][]>> = {
  flowers: [[PIC.flower, -0.17, -0.05, 0.42], [PIC.flower + 1, 0.18, -0.1, 0.4], [PIC.flower + 2, 0.02, 0.16, 0.44], [PIC.flower + 3, 0.16, 0.14, 0.36], [PIC.flower + 4, -0.14, 0.18, 0.34]],
  ferns: [[PIC.fern, -0.12, -0.04, 0.62], [PIC.fern + 1, 0.16, 0.08, 0.52], [PIC.fern, 0, 0.18, 0.4]],
  reeds: [[PIC.reed, -0.12, -0.02, 0.72], [PIC.reed + 1, 0.14, 0.04, 0.62], [PIC.reed, 0.02, 0.17, 0.5]],
};
import { BUILDINGS, FUEL_STOP, GOODS, LIVERIES, LOAD, SHEET, YARD, type BuildingId, type DecorId, type GoodId, type SignalKind } from '../../sim/data.ts';
import { cellOf, DX, DY, goingDir, goingNode, hash, nx, ny, nz, step } from '../../sim/grid.ts';
import type { Town } from '../../sim/sim.ts';
import type { Signal, Stop } from '../../sim/track.ts';
import type { World } from '../state/world.ts';
import type { Effects } from './effects.ts';
import { STEP, type Growth } from './ground.ts';
import { BARREL, BUILDING_MODELS, BUNTING, CARGO_MODELS, CRATE, DECOR_MODELS, DEPOT, FUEL, GATE_MODEL, PLATFORM, SIDING, SIGNALS, SUBSTATION_MODEL, WAYPOINT, YARD_MODEL, type Recipe } from './models.ts';
import { Batch, fold, paperMaterial, rgb, swaying, type Colour } from './paper.ts';
import type { TrainView } from './trains.ts';

const S = SHEET.size;
const SPEED: Partial<Record<BuildingId, number>> = { sawmill: 5, coalpit: 1.4, mill: 0.9, engineworks: 0.8, powerstation: 3, toolworks: 4.5, derrick: 1.5, forester: 5, farm: 1.6, steelworks: 0.9, bakery: 2, refinery: 5, furnitureworks: 1.2, ironmine: 1 };
/** Goods whose wagon only shows a tag, so platforms show boxes. */
const BOXED: Partial<Record<GoodId, 'crate' | 'barrel'>> = { flour: 'crate', bread: 'crate', furniture: 'crate', tools: 'crate', parts: 'crate', oil: 'barrel', diesel: 'barrel' };

export class PlaceView {
  readonly group = new T.Group();
  private batches = new Map<string, Batch>();
  private phases = new Map<string, { p: number; on: number }>();
  private arms = new Map<number, number>();
  /** When things were built, by name, so that they pop up. */
  private born = new Map<string, number>();
  private clock = 0;
  private tints = LIVERIES.map(l => rgb(l as Colour));
  private world: World; private trains: TrainView; private effects: Effects;
  private grows = new Map<string, Growth[]>();
  private growers: Record<Growth['kind'], T.InstancedMesh[]> = { tree: [], pine: [], rock: [], plant: [], litter: [] };
  /** How much of the small stuff to draw, from none to all of it. */
  set cover(v: number) { if (v !== this.share) { this.share = v; this.rough = true; } }
  private share = 1;
  private grown = { x: 1e9, z: 0, far: 0 };
  private rough = true;
  /** Signals that have just changed, for the sound of it. */
  flicked: [number, number][] = [];
  hidden = new Set<number>();

  constructor(world: World, trains: TrainView, effects: Effects) {
    this.scatter();
    this.world = world; this.trains = trains; this.effects = effects;
    world.on('track', () => { this.rough = true; });
    world.on('stop', () => { this.rough = true; });
  }
  /** Things lit up because they're about to be chosen, or taken away. */
  readonly glow = { soft: false, colour: 'gold' as 'gold' | 'brick', stops: new Set<number>(), signals: new Set<number>(), towns: new Set<number>() };
  unlight() { this.glow.stops.clear(); this.glow.signals.clear(); this.glow.towns.clear(); this.glow.soft = false; }
  /** While this is set, whatever's drawn is a layer of light over the real thing. */
  private lit?: T.MeshStandardMaterial;
  private lights = Object.fromEntries((['gold', 'brick'] as const).map(k => { const c = new T.Color().setRGB(...(rgb(k) as [number, number, number])); return [k, new T.MeshStandardMaterial({ vertexColors: true, color: '#000', emissive: c, emissiveIntensity: 1.25, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })]; })) as Record<'gold' | 'brick', T.MeshStandardMaterial>;
  private batch(name: string, make: () => Recipe): Batch {
    if (this.lit) {
      const k = `${name}*${this.glow.colour}`;
      let b = this.batches.get(k);
      if (!b) { this.batches.set(k, (b = new Batch(fold(make()), 2, { shadow: false, material: this.lit }))); b.mesh.receiveShadow = false; b.mesh.renderOrder = 2; this.group.add(b.mesh); }
      (b.mesh.material as T.Material).opacity = this.glow.soft ? 0.3 + 0.05 * Math.sin(this.clock * 4) : 0.56 + 0.18 * Math.sin(this.clock * 7);
      return b;
    }
    let b = this.batches.get(name);
    if (!b) { this.batches.set(name, (b = new Batch(fold(make()), 8))); this.group.add(b.mesh); }
    return b;
  }
  /** Something has just been put up. */
  pop(name: string, after = 0) { this.born.set(name, this.clock + after); }
  /** Folds something flat that has just been taken away. */
  fold(s: Stop) { this.leaving.push({ s: { ...s }, t: 0 }); }
  private leaving: { s: Stop; t: number }[] = [];
  private flat?: number;
  private popped(name: string, seconds = 0.85) {
    if (this.flat !== undefined) return this.flat;
    const at = this.born.get(name);
    if (at === undefined) return 1;
    const t = (this.clock - at) / seconds;
    if (t >= 1) { this.born.delete(name); return 1; }
    return Math.max(0, t);
  }
  private phase(name: string, on: boolean, speed: number, dt: number) {
    let p = this.phases.get(name);
    if (!p) this.phases.set(name, (p = { p: hash(name.length * 7, name.charCodeAt(name.length - 1), 3) * 6, on: Number(on) }));
    p.on += (Number(on) - p.on) * Math.min(1, dt * 3);
    p.p += dt * speed * p.on;
    return p;
  }

  // ---- Growing things
  plant(k: string, l: Growth[], fresh = false) { this.grows.set(k, l); this.rough = true; if (fresh) this.sprouting.set(k, this.clock); }
  /** Woods on a sheet that has just landed spring up in a wave from its fold. */
  private sprouting = new Map<string, number>();
  /** Whether a sheet is still turning over, so nothing stands on it yet. */
  waiting: (sx: number, sy: number) => boolean = () => false;
  /** The models trees and rocks are made of, once they've loaded. */
  seed(kind: 'tree' | 'pine' | 'rock', geometries: T.BufferGeometry[], simpler?: (g: T.BufferGeometry) => T.BufferGeometry) {
    const bend = { tree: 0.05, pine: 0.038, rock: 0 }[kind], wind = bend ? swaying(bend) : undefined;
    for (const g of geometries) { const m = new T.InstancedMesh(g, wind?.material ?? paperMaterial(), 256); if (wind) m.customDepthMaterial = wind.depth; m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.userData = { near: g, far: simpler?.(g) ?? g }; this.growers[kind].push(m); this.group.add(m); }
    this.rough = true;
  }
  /** The cut-outs that stand and lie about. */
  private scatter() {
    for (const [kind, first, many, make] of [['plant', PIC.grass, PIC.leaves, upright], ['litter', PIC.leaves, PIC.puff - PIC.leaves, flat]] as const)
      for (let i = 0; i < many; i++) { const [g, material] = make(first + i), m = new T.InstancedMesh(g, material, 64); m.count = 0; m.receiveShadow = true; m.frustumCulled = false; m.userData = { near: g, far: g }; this.growers[kind].push(m); this.group.add(m); }
  }
  private regrow(cx: number, cz: number, distance: number) {
    const w = this.world, reach = Math.max(40, distance * 1.35) + 14, n = new Map<T.InstancedMesh, number>(), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), p = new T.Vector3(), z = new T.Vector3();
    for (const l of Object.values(this.growers)) for (const x of l) { n.set(x, 0); x.geometry = distance / this.fine > 52 ? x.userData.far : x.userData.near; }
    const near = (x: number, y: number) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (w.track.levels.has((x + i) * 16384 + y + j) || w.track.cells.has((x + i) * 16384 + y + j)) return Math.abs(i) + Math.abs(j) < 1 ? 2 : 1; return 0; };
    for (const [k, l] of this.grows) {
      const [sx, sy] = k.split(',').map(Number);
      if (Math.abs((sx + 0.5) * S - cx) > reach + S / 2 || Math.abs((sy + 0.5) * S - cz) > reach + S / 2) continue;
      const since = this.sprouting.has(k) ? this.clock - this.sprouting.get(k)! : 9;
      for (const g of l) {
        if (Math.abs(g.x - cx) > reach || Math.abs(g.z - cz) > reach) continue;
        if (g.kind === 'rock' && distance > 190 * this.fine) continue;
        const small = g.kind === 'plant' || g.kind === 'litter';
        // Grass, reeds and ferns are seen from further than flowers and what has fallen.
        if (small && (g.rank! > this.share || distance > (g.kind === 'plant' && g.look < PIC.clover && (g.look < PIC.flower || g.look >= PIC.fern) ? 90 : 62) * this.fine)) continue;
        const beside = near(Math.floor(g.at / 16384), g.at % 16384);
        // Track clears its own square, and trees beside it are pruned.
        if (beside === 2 || w.track.levels.has(g.at) || w.track.cells.has(g.at)) continue;
        const all = this.growers[g.kind];
        if (!all.length) continue;
        const mesh = all[(g.kind === 'litter' ? g.look - PIC.leaves : g.look) % all.length], i = n.get(mesh)!;
        if (i >= mesh.instanceMatrix.count) { const bigger = new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 32), 16); (bigger.array as Float32Array).set(mesh.instanceMatrix.array); mesh.instanceMatrix = bigger; }
        let s = g.size * (beside ? 0.72 : 1);
        if (since < 1.2) { const t = Math.min(1, Math.max(0, (since - Math.abs(g.x - (sx + 0.5) * S) / S * 1.3) / 0.45)); if (!t) continue; s *= 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; }
        m.compose(p.set(g.x, g.y, g.z), q.setFromAxisAngle(up, g.kind === 'plant' ? 0 : g.turn), z.set(s, s, s));
        mesh.setMatrixAt(i, m);
        n.set(mesh, i + 1);
      }
    }
    for (const [mesh, count] of n) { mesh.count = count; mesh.visible = count > 0; mesh.instanceMatrix.needsUpdate = true; }
  }

  /** How far off things stay detailed: 1 is usual. */
  set detail(v: number) { if (v !== this.fine) { this.fine = v; this.rough = true; } }
  private fine = 1;
  update(dt: number, cx: number, cz: number, distance: number) {
    this.clock += dt;
    const lod = distance / this.fine;
    const g = this.grown;
    for (const [k, at] of this.sprouting) { this.rough = true; if (this.clock - at > 1.3) this.sprouting.delete(k); }
    if (this.rough || Math.hypot(cx - g.x, cz - g.z) > 9 || distance > g.far * 1.12 || distance < g.far * 0.6) { this.rough = false; this.grown = { x: cx, z: cz, far: distance }; this.regrow(cx, cz, distance); }
    const { world: w } = this, reach = Math.max(40, distance * 1.4) + 8, seen = (x: number, z: number, r = 0) => Math.abs(x - cx) < reach + r && Math.abs(z - cz) < reach + r;
    for (const b of this.batches.values()) b.clear();
    for (const m of this.planted.values()) m.count = 0;
    for (const t of w.towns.values()) if (seen(t.x, t.y, 10) && !this.waiting(t.sx, t.sy)) this.town(t, dt, lod);
    for (const s of w.track.stops.values()) if (s.kind !== 'platform' && seen(nx(s.node), ny(s.node), 6) && !(s.kind === 'gate' && this.waiting(Math.floor(nx(s.node) / S), Math.floor(ny(s.node) / S)))) this.stop(s, dt, lod);
    for (const l of this.leaving) { l.t += dt / 0.28; this.flat = Math.max(0.01, 0.42 * (1 - l.t) ** 2); if (l.t < 1) this.stop(l.s, dt, lod); this.flat = undefined; }
    if (this.leaving.length) this.leaving = this.leaving.filter(l => l.t < 1);
    this.flicked.length = 0;
    if (lod < 130) for (const s of w.track.signals.values()) { const n = goingNode(s.at); if (seen(nx(n), ny(n))) this.signal(s, dt); }
    this.lit = this.lights[this.glow.colour];
    for (const i of this.glow.towns) { const t = w.towns.get(i); if (t) this.town(t, 0, 999); }
    for (const i of this.glow.stops) { const s = w.track.stops.get(i); if (s) this.stop(s, 0, lod); }
    for (const i of this.glow.signals) { const s = w.track.signals.get(i); if (s) this.signal(s, 0); }
    this.lit = undefined;
    for (const s of w.sheets.values()) if (!s.open && seen((s.sx + 0.5) * S, (s.sy + 0.5) * S, S / 2)) {
      // What's on the other side, cut out and laid flat.
      this.batch(`${s.hint}0`, () => BUILDING_MODELS[s.hint](0)).push((s.sx + 0.5) * S - 0.5, 0.02, (s.sy + 0.5) * S + 5, 0, this.tints[0], 0, 1, 1, 1, 0, -Math.PI / 2, 6.5, 6.5, 0.25);
    }
    for (const b of this.batches.values()) b.done();
    for (const m of this.planted.values()) m.instanceMatrix.needsUpdate = true;
  }

  private planted = new Map<number, T.InstancedMesh>();
  private sprig(cell: number, x: number, y: number, z: number, size: number) {
    let m = this.planted.get(cell);
    if (!m || m.count >= m.instanceMatrix.count) {
      const [g, material] = upright(cell), bigger = new T.InstancedMesh(g, material, m ? m.instanceMatrix.count * 2 : 64);
      if (m) { (bigger.instanceMatrix.array as Float32Array).set(m.instanceMatrix.array); bigger.count = m.count; this.group.remove(m); m.dispose(); } else bigger.count = 0;
      bigger.receiveShadow = true; bigger.frustumCulled = false;
      this.planted.set(cell, (m = bigger)); this.group.add(m);
    }
    m.setMatrixAt(m.count++, this.matrix.makeScale(size, size, size).setPosition(x, y, z));
  }
  private matrix = new T.Matrix4();

  private town(t: Town, dt: number, distance: number) {
    const w = this.world;
    t.buildings.forEach((b, i) => {
      const name = `b${t.id}.${i}`, look = b.id === 'houses' ? b.look : 0, on = t.runs[i] ?? true;
      const p = this.phase(name, on, SPEED[b.id] ?? 1, dt);
      this.batch(b.id + look, () => BUILDING_MODELS[b.id](look)).push(b.x + (b.w - 1) / 2, 0, b.y + (b.h - 1) / 2, (b.turn * Math.PI) / 2, this.tints[0], p.p, p.on, 1, this.popped(name, 1.1));
      if (on && distance < 90 && Math.random() < dt * 1.3) this.fume(b.id, b.x + (b.w - 1) / 2, b.y + (b.h - 1) / 2, b.turn);
    });
    // The island between the platforms runs along x, or down the board.
    const x0 = t.along ? t.x : t.x - t.length / 2, z0 = t.along ? t.y - t.length / 2 : t.y, yaw = t.along ? Math.PI / 2 : 0, up = this.popped(`p${t.id}`, 1.1);
    this.batch(`platform${t.length}`, () => PLATFORM(t.length)).push(x0, 0, z0, yaw, this.tints[0], 0, 1, 1, up);
    const shelves = Object.keys(t.shelf) as GoodId[];
    if (shelves.length && shelves.every(g => { const f = w.flow(t, 'shelf', g); return f.n > f.cap * 0.25; })) this.batch(`bunting${t.length}`, () => BUNTING(t.length)).push(x0, 0.16, z0, yaw, this.tints[0], 0, 1, 1, up);
    if (distance > 120) return;
    // Goods pile up in the open, in a row from one end.
    const goods = Object.keys(t.wait) as GoodId[];
    let slot = 0;
    for (const g of goods) {
      const f = w.flow(t, 'wait', g), full = f.cap ? f.n / f.cap : 0;
      const many = Math.max(1, Math.floor((t.length + 0.4) / goods.length / 0.95));
      for (let k = 0; k < many; k++, slot++) {
        const part = Math.min(1, Math.max(0, full * many - k));
        if (part <= 0.01) continue;
        const u = -0.05 + slot * 0.95 + 0.3, v = 0.0, x = x0 + (t.along ? v : u), z = z0 + (t.along ? u : v), box = BOXED[g];
        if (box) { const n = Math.ceil(part * 6); for (let j = 0; j < n; j++) { const a = -0.3 + (j % 3) * 0.3, y = 0.16 + Math.floor(j / 3) * 0.24; this.batch(box, () => (box === 'crate' ? CRATE : BARREL)).push(x + (t.along ? 0 : a) + (box === 'barrel' ? 0 : 0), y, z + (t.along ? a : 0), yaw + hash(j, slot, 4) * 0.3, rgb(GOODS[g].colour as Colour), 0, 1, 1, 1); } }
        else this.batch(`pile${g}`, () => CARGO_MODELS[g]).push(x, g === 'coal' || g === 'ore' || g === 'grain' ? -0.17 : -0.04, z, yaw, this.tints[0], 0, 1, part, 1, 0, 0, 0.86);
      }
    }
  }
  private fume(b: BuildingId, x: number, z: number, turn: number) {
    const at: Partial<Record<BuildingId, [number, number, number]>> = { steelworks: [-0.5, 2.3, -0.55], bakery: [0.68, 1.8, -0.45], powerstation: [-0.62, 1.8, -0.05], refinery: [-0.4, 2.2, -0.5], engineworks: [-0.35, 1.4, -0.1] };
    const p = at[b];
    if (!p) return;
    const a = (turn * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    this.effects.puff(x + p[0] * c - p[2] * s, p[1], z + p[0] * s + p[2] * c, b === 'powerstation' ? 0.34 : 0.16);
  }

  private stop(s: Stop, dt: number, distance: number) {
    if (this.hidden.has(s.id)) return;
    const w = this.world, tint = this.tints[w.livery(s.owner)], name = `s${s.kind}${s.node}`, up = this.popped(name);
    const x = nx(s.node), z = ny(s.node), y = nz(s.node) * STEP;
    if (s.kind === 'gate') { this.batch(`gate${s.length}`, () => GATE_MODEL(s.length)).push(x, 0, z, s.dir ? Math.PI / 2 : 0, tint, 0, 1, 1, up); return; }
    const c = step(s.node, s.dir), sx = nx(c), sz = ny(c), yaw = Math.atan2(DY[s.dir], DX[s.dir]), here = this.trains;
    // Buildings beside the track look back at it: their -z side is the track's.
    const facing = yaw - Math.PI / 2;
    switch (s.kind) {
      case 'decor': {
        const look = s.look ?? 'flowers';
        this.batch(look, () => DECOR_MODELS[look]).push(x, y, z, yaw, tint, 0, 1, 1, up);
        // Lit up to be chosen, it's only the folded part that glows.
        if (!this.lit) for (const [cell, dx, dz, size] of PLANTED[look] ?? []) this.sprig(cell, x + dx, y + 0.08, z + dz, size * up);
        return;
      }
      case 'depot': this.batch('depot', () => DEPOT).push(x, 0, z, yaw, tint, 0, 1, 1, up); return;
      case 'fuel': { const f = (s.held ?? 0) / FUEL_STOP.holds; this.batch(`fuel${s.fuel}`, () => FUEL[s.fuel ?? 'coal']).push(sx, y, sz, facing, tint, 0, 1, f, up); return; }
      case 'siding': this.batch('siding', () => SIDING).push(sx, y, sz, facing, tint, 0, 1, 1, up); return;
      case 'yard': { const n = (s.lots ?? []).reduce((a, l) => a + l.n, 0), p = this.phase(name, distance < 60 && [...here.drawn.keys()].some(id => w.trains.get(id)?.here === s.id), 1.2, dt); this.batch('yard', () => YARD_MODEL).push(sx, y, sz, facing, tint, Math.sin(p.p) * 0.9, 1, n ? Math.max(0.05, n / YARD.holds) : 0, up); return; }
      case 'waypoint': this.batch('waypoint', () => WAYPOINT).push(x + 0.52 * (s.dir & 1 ? 0.7 : 1), y, z - 0.52, 0, tint, this.clock * 2, 1, 1, up); return;
      case 'substation': { let live = false; for (let i = -2; i <= 2 && !live; i++) for (let j = -2; j <= 2; j++) for (const l of w.track.levels.get(cellOf(s.node) + i * 16384 + j) ?? []) for (const e of w.track.adj.get((cellOf(s.node) + i * 16384 + j) * 16 + l) ?? []) if (e && w.powered.has(e.k)) live = true; const p = this.phase(name, live, 5, dt); this.batch('substation', () => SUBSTATION_MODEL).push(x, 0, z, 0, tint, p.p, p.on, 1, up); }
    }
  }
  private signal(s: Signal, dt: number) {
    const w = this.world, n = goingNode(s.at), d = goingDir(s.at), b = w.track.edgeAt(n, d)?.block;
    const go = !b || !this.trains.busy.has(b) || this.trains.granted.has(s.at) ? 1 : 0;
    let a = this.arms.get(s.at);
    if (a === undefined) a = go;
    const was = a;
    a += Math.sign(go - a) * Math.min(Math.abs(go - a), dt * 5);
    if (was !== a && (was === 0 || was === 1)) this.flicked.push([nx(n), ny(n)]);
    this.arms.set(s.at, a);
    const yaw = Math.atan2(DY[d], DX[d]) + Math.PI / 2, out = 0.5;
    // The arm bounces a little as it lands.
    const show = a <= 0 || a >= 1 ? a : a + Math.sin(a * Math.PI * 2) * 0.06;
    this.batch(`signal${s.kind}`, () => SIGNALS[s.kind as SignalKind]).push(nx(n) + Math.cos(yaw) * out, nz(n) * STEP, ny(n) + Math.sin(yaw) * out, yaw, this.tints[w.livery(s.owner)], 0, show, 1, this.popped(`g${s.at}`, 0.6));
  }
}
export { BUILDINGS, LOAD };
