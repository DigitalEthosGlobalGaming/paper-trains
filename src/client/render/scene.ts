/** Everything on the table, drawn. */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { cell, nx, ny, nz } from '../../sim/grid.ts';
import { setting, onSetting } from '../settings.ts';
import type { World } from '../state/world.ts';
import { Effects } from './effects.ts';
import { Fall } from './fall.ts';
import { Glows } from './glows.ts';
import { makeBack, makeSheet, STEP } from './ground.ts';
import { Lens } from './lens.ts';
import { breeze, night, paperMaterial, rgb } from './paper.ts';
import { skyAt, type Sky } from './sky.ts';
import { PlaceView } from './places.ts';
import { shape, Table, TABLE } from './table.ts';
import { time, TrackView } from './track.ts';
import { TrainView } from './trains.ts';
import { View } from './view.ts';
import { Soup } from './ground.ts';

const colour = (c: string) => new T.Color(c);
const DAYLIGHT = colour('#fff0da'), LOW = colour('#ffa45c'), MOON = colour('#a9bcf2'), SKY = colour('#e3ebf6'), NIGHT_SKY = colour('#8194d2'), EARTH = colour('#a08870'), NIGHT_EARTH = colour('#433f63'), TABLETOP = colour('#3a2a20'), MIST = colour('#aeb8bd');
const S = SHEET.size, SUN = new T.Vector3(-17, 30, 11);
interface Level { pixels: number; shadow: number; lens: boolean; ao: boolean }
const LEVELS: Level[] = [
  { pixels: 1.75, shadow: 2048, lens: true, ao: true },
  { pixels: 1.25, shadow: 2048, lens: true, ao: false },
  { pixels: 1, shadow: 1024, lens: false, ao: false },
];
const backOut = (t: number) => { const b = t - 1; return 1 + 2.2 * b * b * b + 1.2 * b * b; };
import type { Growth } from './ground.ts';
interface SheetView { back?: T.Group; face?: T.Group; group: T.Group; open: boolean; flip: number; grows?: Growth[] }

export class Scene {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly view: View;
  readonly effects = new Effects();
  readonly trains: TrainView;
  readonly track: TrackView;
  readonly places: PlaceView;
  readonly table = new Table();
  /** Ghosts and markers that tools draw. */
  readonly marks = new T.Group();
  readonly world: World;
  private lens = new Lens();
  private sun = new T.DirectionalLight('#fff0da', 3.3);
  private fill = new T.HemisphereLight('#e3ebf6', '#a08870', 1.05);
  private glows = new Glows();
  private fall = new Fall();
  /** The time of day and the weather just now. Set `clock` to see another moment. */
  sky: Sky = skyAt(0, 0);
  clock?: number;
  private sheets = new Map<string, SheetView>();
  private level = 0;
  private pace = { n: 0, t: 0, calm: 0 };
  private size: [number, number, number] = [0, 0, 0];
  building = false;
  /** Most pixels to draw for each one on screen. Tests on machines with no graphics card turn it down. */
  most = Infinity;
  ms = 16;
  private off: () => void;

  constructor(canvas: HTMLCanvasElement, world: World) {
    this.world = world;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.NoToneMapping;
    this.renderer.info.autoReset = false;
    this.view = new View(canvas);
    this.trains = new TrainView(world, this.effects);
    this.track = new TrackView(world);
    this.places = new PlaceView(world, this.trains, this.effects);
    this.places.waiting = (sx, sy) => this.flipping(sx, sy);
    this.scene.background = new T.Color('#3a2a20');
    this.scene.fog = new T.Fog('#3a2a20', 400, 1200);
    const { sun, fill } = this;
    sun.castShadow = true; sun.shadow.radius = 3; sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0004;
    this.scene.add(fill, sun, sun.target, this.table.group, this.track.group, this.places.group, this.trains.group, this.effects.group, this.glows.group, this.fall.group, this.marks);
    this.off = onSetting(() => { const g = setting<string>('graphics'); this.level = g === 'low' ? 2 : g === 'medium' ? 1 : g === 'high' ? 0 : this.level; this.size[0] = 0; });
    world.on('sheet', ({ sheet, fresh }) => this.sheet(`${sheet.sx},${sheet.sy}`, fresh));
    world.on('track', nodes => {
      // Platforms on a sheet that's still turning over wait until it has landed.
      const now: number[] = [];
      for (const n of nodes) if (this.flipping(Math.floor(nx(n) / S), Math.floor(ny(n) / S))) this.later.add(n); else now.push(n);
      if (now.length) this.track.touch(now);
    });
    world.on('power', () => this.track.touch(world.track.adj.keys(), false));
  }
  /** Draws a world that has just been joined. */
  begin() {
    for (const k of this.world.sheets.keys()) this.sheet(k, false);
    this.track.touch(this.world.track.adj.keys(), false);
    this.track.update(28, 30, 40, 9999);
    void this.table.load();
    void Promise.all([shape('tree_card', 1), shape('tree_pine', 1), Promise.all(['a', 'b', 'c', 'd'].map(k => shape(`rock_${k}`, 1)))]).then(([tree, pine, rocks]) => {
      // They're made twice as big as a square here.
      const fit = (g: T.BufferGeometry, wide: number) => { g.computeBoundingBox(); const b = g.boundingBox!, s = wide / Math.max(b.max.x - b.min.x, b.max.z - b.min.z); g.translate(-(b.max.x + b.min.x) / 2, -b.min.y, -(b.max.z + b.min.z) / 2); return g.scale(s, s, s); };
      this.places.seed('tree', [fit(tree, 1.15)], blob); this.places.seed('pine', [fit(pine, 1.05)], blob); this.places.seed('rock', rocks.map(r => fit(r, 0.85)));
    });
    this.places.seed('tuft', [0, 1].map(k => { const s = new Soup(); for (let i = 0; i < 6; i++) { const a = i * 1.05 + k, r = 0.05 + (i % 3) * 0.03, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.16 + ((i * 7 + k * 3) % 5) * 0.035, w = 0.028, c = rgb(i % 2 ? '#5f8148' : '#86a45e'); for (const f of [1, -1]) s.tri([x - w * f, 0, z], [x + w * f, 0, z], [x + Math.cos(a) * 0.1, h, z + Math.sin(a) * 0.1], c); } return s.mesh(paperMaterial()).geometry; }));
  }
  private sheet(k: string, fresh: boolean) {
    const w = this.world, s = w.sheets.get(k)!;
    let v = this.sheets.get(k);
    if (!v) { this.sheets.set(k, (v = { group: new T.Group(), open: false, flip: 1 })); this.scene.add(v.group); }
    if (s.open && !v.open) {
      v.open = true;
      const land = w.ground.land(s.sx, s.sy)!, { group, grows } = makeSheet(s.sx, s.sy, land, s.biome);
      v.face = group; v.group.add(group);
      if (fresh) { v.flip = 0; v.grows = grows; } else this.places.plant(k, grows);
      if (!fresh && v.back) { v.group.remove(v.back); v.back = undefined; }
      this.board();
    } else if (!s.open && !v.back) { v.back = makeBack(s.sx, s.sy); v.group.add(v.back); this.board(); }
  }
  private later = new Set<number>();
  private slab?: T.InstancedMesh;
  /** Sets the camera's limits, moves the clutter out and lays thick card under every sheet. */
  private board() {
    const l = [...this.world.sheets.values()], x0 = Math.min(...l.map(s => s.sx)) * S, z0 = Math.min(...l.map(s => s.sy)) * S, x1 = (Math.max(...l.map(s => s.sx)) + 1) * S, z1 = (Math.max(...l.map(s => s.sy)) + 1) * S;
    this.view.bounds = [x0, z0, x1, z1];
    this.table.surround([x0, z0, x1, z1]);
    if (this.slab) { this.scene.remove(this.slab); this.slab.geometry.dispose(); this.slab.dispose(); }
    const s = new Soup(), green = rgb('margin'), kraft = rgb('kraft'), h = S / 2 + 0.55, y0 = TABLE, y1 = -0.24;
    s.quad([-h, y1, -h], [-h, y1, h], [h, y1, h], [h, y1, -h], green, undefined, 0.85);
    // Its sides are corrugated.
    const uv = [0, 0.875, 9, 0.875, 9, 0.765, 0, 0.765];
    s.quad([-h, y0, h], [h, y0, h], [h, y1, h], [-h, y1, h], kraft, uv); s.quad([h, y0, -h], [-h, y0, -h], [-h, y1, -h], [h, y1, -h], kraft, uv);
    s.quad([h, y0, h], [h, y0, -h], [h, y1, -h], [h, y1, h], kraft, uv); s.quad([-h, y0, -h], [-h, y0, h], [-h, y1, h], [-h, y1, -h], kraft, uv);
    this.slab = new T.InstancedMesh(s.mesh(paperMaterial()).geometry, paperMaterial(), l.length);
    const m = new T.Matrix4();
    l.forEach((q, i) => this.slab!.setMatrixAt(i, m.makeTranslation((q.sx + 0.5) * S - 0.5, 0, (q.sy + 0.5) * S - 0.5)));
    this.slab.castShadow = this.slab.receiveShadow = true;
    this.slab.frustumCulled = false;
    this.scene.add(this.slab);
  }
  /** A sheet turns over like the page of a pop-up book. */
  private unfold(dt: number) {
    for (const [k, v] of this.sheets) {
      if (v.flip < 1) {
        v.flip = Math.min(1, v.flip + dt / 1.5);
        const [sx] = k.split(',').map(Number), t = v.flip, a = Math.PI * (1 - (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)), x = (sx + 0.5) * S - 0.5;
        // Swung about its near edge, lifting in the middle.
        const turn = new T.Matrix4().makeTranslation(x, Math.sin(a) * S * 0.24, 0).multiply(new T.Matrix4().makeRotationZ(a)).multiply(new T.Matrix4().makeTranslation(-x, 0, 0));
        if (v.back) { const b = a - Math.PI, m = new T.Matrix4().makeTranslation(x, Math.sin(a) * S * 0.24 - 0.12, 0).multiply(new T.Matrix4().makeRotationZ(b)).multiply(new T.Matrix4().makeTranslation(-x, 0, 0)); v.back.matrixAutoUpdate = false; v.back.matrix.copy(m); v.back.visible = a > Math.PI / 2; }
        if (v.face) { v.face.matrixAutoUpdate = false; v.face.matrix.copy(turn); v.face.visible = a <= Math.PI / 2; if (t >= 1) { v.face.matrix.identity(); if (v.grows) { this.places.plant(k, v.grows, true); v.grows = undefined; } if (v.back) { v.group.remove(v.back); v.back = undefined; } } }
      }
    }
  }
  /** Whether a sheet is still turning over. */
  flipping(sx: number, sy: number) { const v = this.sheets.get(`${sx},${sy}`); return !!v && v.flip < 1; }

  update(dt: number) {
    time.value += dt;
    const { view: v, world: w } = this;
    w.advance();
    v.update(dt);
    this.unfold(dt);
    this.table.update(dt);
    if (this.later.size) { const l = [...this.later].filter(n => !this.flipping(Math.floor(nx(n) / S), Math.floor(ny(n) / S))); if (l.length) { for (const n of l) this.later.delete(n); this.track.touch(l); } }
    this.track.update(v.cx, v.cz, v.cfar);
    this.trains.update(dt, v.cx, v.cz, v.cfar, this.building);
    this.places.update(dt, v.cx, v.cz, v.cfar);
    this.weather(dt);
    this.effects.update(dt);
    // Sheets out of sight aren't drawn.
    const reach = Math.max(50, v.cfar * 1.5) + S * 0.6;
    for (const [k, s] of this.sheets) { const [x, z] = k.split(',').map(Number); s.group.visible = Math.abs((x + 0.5) * S - v.cx) < reach && Math.abs((z + 0.5) * S - v.cz) < reach; }
  }
  /** The light, the wind and what's falling, for this moment. */
  private weather(dt: number) {
    const { world: w, view: v, sun, fill } = this;
    const sky = (this.sky = skyAt(this.clock ?? w.now, w.seed, setting<boolean>('daynight'), setting<boolean>('weather')));
    const { cloud, rain, mist, snow, dusk } = sky, dark = sky.night, blow = setting<boolean>('wind') ? sky.wind : { x: 0, z: 0 };
    night.value = dark;
    // Night is blue and soft, but never so dark that the track is hard to follow.
    sun.color.copy(DAYLIGHT).lerp(LOW, dusk * (1 - dark)).lerp(MOON, dark);
    sun.intensity = (3.3 - dark * 2.25) * (1 - cloud * 0.4 * (1 - dark));
    fill.color.copy(SKY).lerp(NIGHT_SKY, dark); fill.groundColor.copy(EARTH).lerp(NIGHT_EARTH, dark);
    fill.intensity = 1.05 - dark * 0.2 + cloud * 0.1;
    (this.scene.background as T.Color).copy(TABLETOP).multiplyScalar(1 - dark * 0.6);
    const fog = this.scene.fog as T.Fog;
    fog.color.copy(TABLETOP).lerp(MIST, Math.max(mist, rain * 0.45, snow * 0.6)).multiplyScalar(1 - dark * 0.7);
    const thick = Math.max(mist, rain * 0.35, snow * 0.45);
    fog.near = (v.cfar * 2.2 + 120) * (1 - thick) + v.cfar * 0.75 * thick;
    fog.far = (v.cfar * 3.6 + 360) * (1 - thick) + v.cfar * 2.4 * thick;
    breeze.value.set(blow.x, blow.z, time.value % 3600);
    this.effects.wind.x = blow.x; this.effects.wind.z = blow.z;
    const clouds = this.lens.clouds;
    clouds.strength = setting<boolean>('clouds') ? (0.7 + cloud * 0.3) * (1 - dark * 0.8) * (1 - mist) : 0;
    clouds.drift.x += sky.wind.x * dt * 0.045; clouds.drift.y += sky.wind.z * dt * 0.045;
    this.fall.update(dt, v.cx, v.cz, v.cfar, rain, snow, sky.wind, dark);
    this.lights(dark);
  }
  /** Lamplight round the stations and buildings, and a beam ahead of every train. */
  private lights(dark: number) {
    const { glows: g, world: w, view: v } = this, reach = Math.max(40, v.cfar * 1.4) + 8, seen = (x: number, z: number) => Math.abs(x - v.cx) < reach && Math.abs(z - v.cz) < reach;
    g.begin(dark);
    if (g.group.visible && v.cfar < 210) {
      for (const t of w.towns.values()) {
        if (!seen(t.x, t.y) || this.flipping(t.sx, t.sy)) continue;
        for (const u of [-0.2, t.length + 0.2]) g.lamp(t.along ? t.x : t.x - t.length / 2 + u, 0.21, t.along ? t.y - t.length / 2 + u : t.y, 2.6);
        for (const b of t.buildings) g.lamp(b.x + (b.w - 1) / 2, 0.09, b.y + (b.h - 1) / 2, Math.max(b.w, b.h) * 1.25);
      }
      for (const s of w.track.stops.values()) if (s.kind === 'depot' && seen(nx(s.node), ny(s.node))) g.lamp(nx(s.node), nz(s.node) * STEP + 0.2, ny(s.node), 2.4);
      for (const m of this.trains.drawn.values()) if (!m.hidden && w.trains.has(m.id) && seen(m.x, m.z)) g.beam(m.x + Math.cos(m.yaw) * 0.05, m.y + 0.13, m.z + Math.sin(m.yaw) * 0.05, m.yaw);
    }
    g.end();
  }
  draw(dt: number) {
    const { renderer: r, view: v } = this, l = LEVELS[this.level], canvas = r.domElement, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const px = Math.min(devicePixelRatio, l.pixels, this.most);
    if (this.size[0] !== w || this.size[1] !== h || this.size[2] !== px) {
      this.size = [w, h, px];
      r.setPixelRatio(px); r.setSize(w, h, false); this.lens.resize(Math.round(w * px), Math.round(h * px)); v.resize(w, h);
      if (this.sun.shadow.mapSize.x !== l.shadow) { this.sun.shadow.mapSize.set(l.shadow, l.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    }
    // The shadow picture covers what's in view, moving in whole pixels so that edges don't crawl.
    const reach = Math.min(190, Math.max(12, Math.ceil((v.cfar * 0.66) / 6) * 6)), step = (reach * 2) / l.shadow, c = this.sun.shadow.camera;
    const x = Math.round(v.cx / step) * step, z = Math.round((v.cz - v.cfar * 0.06) / step) * step;
    this.sun.target.position.set(x, 0, z); // It sits lower as the day ends, so shadows stretch.
    this.sun.position.set(SUN.x, SUN.y - this.sky.dusk * (1 - this.sky.night) * 15, SUN.z).multiplyScalar(1 + reach / 22).add(this.sun.target.position);
    if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 90 + reach * 7; c.updateProjectionMatrix(); }
    this.sun.castShadow = v.cfar < 260;
    r.info.reset();
    this.lens.render(r, this.scene, v.camera, setting<boolean>('blur') ? Math.min(0.75, 30 / v.cfar) : 0, { lens: l.lens, grade: true, ao: l.ao && v.cfar < 120, miniature: l.lens && setting<boolean>('blur') });
    this.pacing(dt);
  }
  /** Steps the quality down if frames keep coming late. */
  private pacing(dt: number) {
    this.ms += (dt * 1000 - this.ms) * 0.05;
    if (setting<string>('graphics') !== 'auto' || dt > 0.1 || document.hidden) return;
    const p = this.pace;
    p.n++; p.t += dt;
    if (p.n < 100) return;
    const mean = p.t / p.n;
    p.n = p.t = 0;
    if (mean > 0.026 && this.level < 2) { this.level++; this.size[0] = 0; }
  }
  get quality() { return this.level; }
  /** Makes everything on a sheet pop up, low parts first and nearest the fold first. */
  popSheet(sx: number, sy: number, after: number) {
    for (const t of this.world.towns.values()) if (t.sx === sx && t.sy === sy) { this.places.pop(`p${t.id}`, after); t.buildings.forEach((_, i) => this.places.pop(`b${t.id}.${i}`, after + 0.12 + i * 0.13)); }
    for (const s of this.world.track.stops.values()) if (s.kind === 'gate' && Math.floor(nx(s.node) / S) === sx && Math.floor(ny(s.node) / S) === sy) this.places.pop(`sgate${s.node}`, after + 0.5);
  }
  dispose() { this.off(); this.renderer.dispose(); }
}
/** A tree from far off: a folded lump the same size and colour as the real one, with a tenth of the folds. */
function blob(g: T.BufferGeometry) {
  g.computeBoundingBox();
  const b = g.boundingBox!, r = b.max.x * 0.96, h = b.max.y, c = g.getAttribute('color'), p = g.getAttribute('position'), mean = [0, 0, 0], s = new Soup();
  let n = 0;
  for (let i = 0; i < c.count; i++) if (p.getY(i) > h * 0.3) { n++; mean[0] += c.getX(i); mean[1] += c.getY(i); mean[2] += c.getZ(i); }
  const at = (k: number, w: number, y: number) => [Math.cos(k * 1.2566) * r * w, h * y, Math.sin(k * 1.2566) * r * w] as [number, number, number], col = (v: number) => mean.map(m => (m / n) * v);
  for (let k = 0; k < 5; k++) { s.quad(at(k + 1, 0.8, 0.06), at(k, 0.8, 0.06), at(k + 0.5, 1, 0.45), at(k + 1.5, 1, 0.45), col(0.62)); s.tri(at(k + 1.5, 1, 0.45), at(k + 0.5, 1, 0.45), [0, h, 0], col(0.84)); }
  return s.mesh(paperMaterial()).geometry;
}
export { backOut, cell };
