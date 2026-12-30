/** Everything on the table, drawn. */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { FOREST, WATER } from '../../sim/terrain.ts';
import { cell, nx, ny, nz } from '../../sim/grid.ts';
import { auto, change, graphics, setting, onSetting } from '../settings.ts';
import type { World } from '../state/world.ts';
import { camYaw, richGround } from './art.ts';
import { Effects } from './effects.ts';
import { Fall } from './fall.ts';
import { markOpen } from './map.ts';
import { makeBack, makeSheet, STEP, tread } from './ground.ts';
import { Lens } from './lens.ts';
import { Lights, TIERS, type Tier } from './lights.ts';
import { breeze, night, paperMaterial, relief, rgb } from './paper.ts';
import { skyAt, type Forced, type Sky } from './sky.ts';
import { PlaceView } from './places.ts';
import { LivesView } from './lives.ts';
import { GLOWS } from './decor.ts';
import { sizeOf } from '../../sim/rules.ts';
import { Table, TABLE } from './table.ts';
import { time, TrackView } from './track.ts';
import { TrainView } from './trains.ts';
import { View } from './view.ts';
import { Soup } from './ground.ts';
import { SCENERY } from './scenery.ts';

const colour = (c: string) => new T.Color(c);
const DAYLIGHT = colour('#fff0da'), LOW = colour('#ff9a4e'), MOON = colour('#a9bcf2'), SKY = colour('#e3ebf6'), NIGHT_SKY = colour('#8194d2'), EARTH = colour('#a08870'), NIGHT_EARTH = colour('#433f63'), TABLETOP = colour('#3a2a20'), MIST = colour('#aeb8bd'), VEIL = colour('#dfe6e6');
const S = SHEET.size, SUN = new T.Vector3(-17, 30, 11), BACK = new T.Vector3(22, 16, -20);
/** The most pixels drawn for each one on screen at full resolution. Very dense screens gain nothing past this. */
const DENSE = 1.75;
const DETAIL: Record<string, number> = { ultra: 3.4, high: 1.7, medium: 1, low: 0.65 };
const backOut = (t: number) => { const b = t - 1; return 1 + 2.2 * b * b * b + 1.2 * b * b; };
import type { Growth } from './ground.ts';
interface SheetView { back?: T.Group; face?: T.Group; group: T.Group; open: boolean; flip: number; grows?: Growth[]; trodden?: T.DataTexture }

export class Scene {
  readonly renderer: T.WebGLRenderer;
  readonly scene = new T.Scene();
  readonly view: View;
  readonly effects = new Effects();
  readonly trains: TrainView;
  readonly track: TrackView;
  readonly places: PlaceView;
  readonly lives: LivesView;
  readonly table = new Table();
  /** Ghosts and markers that tools draw. */
  readonly marks = new T.Group();
  readonly world: World;
  private lens = new Lens();
  private sun = new T.DirectionalLight('#fff0da', 3.3);
  private fill = new T.HemisphereLight('#e3ebf6', '#a08870', 1.05);
  private lamps = new Lights();
  /** A faint cool light from across the table, which gives the sides away from the sun some shape. */
  private back = new T.DirectionalLight('#b9cdf2', 0);
  private fall = new Fall();
  /** The time of day and the weather just now. */
  sky: Sky = skyAt(0, 0);
  /** Picked on the cheat card. */
  readonly force: Forced = {};
  private sheets = new Map<string, SheetView>();
  private pace = { n: 0, t: 0, calm: 0 };
  private size: [number, number, number] = [0, 0, 0];
  building = false;
  /** Most pixels to draw for each one on screen. Tests on machines with no graphics card turn it down. */
  most = Infinity;
  ms = 16;
  /** Whether slow frames count towards automatic quality. Not for a picture that's drawn slowly on purpose. */
  paced = true;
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
    this.places.seed(SCENERY);
    this.lives = new LivesView(world, this.trains);
    this.lives.waiting = (sx, sy) => this.flipping(sx, sy);
    this.scene.background = new T.Color('#3a2a20');
    this.scene.fog = new T.Fog('#3a2a20', 400, 1200);
    const { sun, fill } = this;
    sun.castShadow = true; sun.shadow.radius = 3; sun.shadow.normalBias = 0.04; sun.shadow.bias = -0.0004;
    this.scene.add(fill, sun, sun.target, this.table.group, this.track.group, this.places.group, this.lives.group, this.trains.group, this.effects.group, this.lamps.group, this.back, this.fall.group, this.marks);
    this.off = onSetting(() => { const g = graphics(), far = DETAIL[g.detail]; this.track.detail = this.trains.detail = this.places.detail = this.lives.detail = far; this.fall.light = g.wfx === 'low'; this.places.cover = g.plants === 'off' ? 0 : g.plants === 'low' ? 0.45 : 1; richGround.value = g.detail === 'low' ? 0 : 1; relief.value = g.detail === 'low' ? 0 : 0.7; this.lens.mist.layers = g.wfx === 'low' ? 4 : 10; this.lens.taps = g.ao === 'low' ? 6 : g.ao === 'ultra' ? 24 : 12; this.lens.fine = g.ao === 'ultra'; this.lamps.set(g.lights as Tier); this.lens.sharp = TIERS[g.lights as Tier].full; this.lens.bloom = g.glow && (g.lights === 'high' || g.lights === 'ultra'); this.back.visible = g.lights === 'high' || g.lights === 'ultra'; this.size[0] = 0; });
    world.on('sheet', ({ sheet, fresh }) => this.sheet(`${sheet.sx},${sheet.sy}`, fresh));
    world.on('land', ({ sx, sy }) => this.reshape(sx, sy));
    world.on('track', nodes => {
      // Platforms on a sheet that's still turning over wait until it has landed.
      const now: number[] = [];
      for (const n of nodes) if (this.flipping(Math.floor(nx(n) / S), Math.floor(ny(n) / S))) this.later.add(n); else now.push(n);
      if (now.length) this.track.touch(now);
    });
    world.on('town', t => { const v = this.sheets.get(`${t.sx},${t.sy}`); if (v?.trodden) tread(v.trodden, t.sx, t.sy, t.buildings); });
    world.on('power', () => this.track.touch(world.track.adj.keys(), false));
  }
  /** Draws a world that has just been joined. */
  begin() {
    for (const k of this.world.sheets.keys()) this.sheet(k, false);
    this.track.touch(this.world.track.adj.keys(), false);
    this.track.update(28, 30, 40, 9999);
    void this.table.load();
  }
  private sheet(k: string, fresh: boolean) {
    const w = this.world, s = w.sheets.get(k)!;
    let v = this.sheets.get(k);
    if (!v) { this.sheets.set(k, (v = { group: new T.Group(), open: false, flip: 1 })); this.scene.add(v.group); }
    if (s.open && !v.open) {
      v.open = true;
      const land = w.ground.land(s.sx, s.sy)!, { group, grows, trodden } = makeSheet(s.sx, s.sy, land, s.biome);
      v.face = group; v.group.add(group);
      v.trodden = trodden;
      for (const t of w.towns.values()) if (t.sx === s.sx && t.sy === s.sy) tread(trodden, s.sx, s.sy, t.buildings);
      if (fresh) { v.flip = 0; v.grows = grows; } else this.places.plant(k, grows);
      if (!fresh && v.back) { v.group.remove(v.back); v.back = undefined; }
      this.board();
    } else if (!s.open && !v.back) { v.back = makeBack(s.sx, s.sy); v.group.add(v.back); this.board(); }
  }
  /** Cuts a sheet's paper again, after its ground has been shaped. */
  private reshape(sx: number, sy: number) {
    const w = this.world, k = `${sx},${sy}`, v = this.sheets.get(k), s = w.sheets.get(k);
    if (!v?.face || !s) return;
    v.group.remove(v.face);
    // Its ground papers are its own. The rest are shared with everything else.
    v.face.traverse(o => { const m = o as T.Mesh; if (!m.isMesh) return; m.geometry.dispose(); const paper = m.material as T.Material; if (paper.customProgramCacheKey() === 'ground') paper.dispose(); });
    v.trodden?.dispose();
    const { group, grows, trodden } = makeSheet(sx, sy, w.ground.land(sx, sy)!, s.biome);
    v.face = group; v.trodden = trodden; v.group.add(group);
    for (const t of w.towns.values()) if (t.sx === sx && t.sy === sy) tread(trodden, sx, sy, t.buildings);
    // Still turning over, so its plants wait until it has landed.
    if (v.flip < 1) v.grows = grows; else this.places.plant(k, grows);
  }
  private later = new Set<number>();
  private slab?: T.InstancedMesh;
  /** Sets the camera's limits, moves the clutter out and lays thick card under every sheet. */
  private board() {
    const l = [...this.world.sheets.values()], x0 = Math.min(...l.map(s => s.sx)) * S, z0 = Math.min(...l.map(s => s.sy)) * S, x1 = (Math.max(...l.map(s => s.sx)) + 1) * S, z1 = (Math.max(...l.map(s => s.sy)) + 1) * S;
    this.view.bounds = [x0, z0, x1, z1];
    markOpen(this.world.sheets.values());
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
  /** Finishes whatever was part way through, after time away. */
  settle() {
    this.effects.clear();
    this.trains.settle();
    for (const v of this.sheets.values()) if (v.flip < 1) v.flip = 0.9999;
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
    this.lives.update(dt, v.cx, v.cz, v.cfar);
    this.weather(dt);
    this.effects.update(dt);
    // Sheets out of sight aren't drawn.
    const reach = Math.max(50, v.cfar * 1.5) + S * 0.6;
    for (const [k, s] of this.sheets) { const [x, z] = k.split(',').map(Number); s.group.visible = Math.abs((x + 0.5) * S - v.cx) < reach && Math.abs((z + 0.5) * S - v.cz) < reach; }
  }
  /** The light, the wind and what's falling, for this moment. */
  private weather(dt: number) {
    const { world: w, view: v, sun, fill } = this;
    const sky = (this.sky = skyAt(w.now, w.seed, setting<boolean>('daynight'), graphics().wfx !== 'off', this.force));
    const none = graphics().wfx === 'off', { cloud, dusk } = sky, rain = none ? 0 : sky.rain, mist = none ? 0 : sky.mist, dark = sky.night, blow = setting<boolean>('wind') ? sky.wind : { x: 0, z: 0 };
    night.value = dark;
    // Night is blue and soft, but never so dark that the track is hard to follow.
    sun.color.copy(DAYLIGHT).lerp(LOW, dusk * (1 - dark)).lerp(MOON, dark);
    sun.intensity = (3.3 - dark * 2.25) * (1 - cloud * 0.4 * (1 - dark));
    fill.color.copy(SKY).lerp(NIGHT_SKY, dark); fill.groundColor.copy(EARTH).lerp(NIGHT_EARTH, dark);
    fill.intensity = 1.05 - dark * 0.2 + cloud * 0.1;
    (this.scene.background as T.Color).copy(TABLETOP).multiplyScalar(1 - dark * 0.6);
    const fog = this.scene.fog as T.Fog;
    fog.color.copy(TABLETOP).lerp(MIST, Math.max(mist, rain * 0.45)).multiplyScalar(1 - dark * 0.7);
    const thick = Math.max(mist * 0.6, rain * 0.35);
    fog.near = (v.cfar * 2.2 + 120) * (1 - thick) + v.cfar * 0.75 * thick;
    fog.far = (v.cfar * 3.6 + 360) * (1 - thick) + v.cfar * 2.4 * thick;
    // Thinner close to, where there are things to be read through it.
    this.lens.mist.amount = mist * (0.55 + 0.45 * Math.max(0, Math.min(1, (v.cfar - 25) / 75)));
    this.lens.mist.colour.copy(VEIL).multiplyScalar(1 - dark * 0.75);
    breeze.value.set(blow.x, blow.z, time.value % 3600);
    this.effects.wind.x = blow.x; this.effects.wind.z = blow.z;
    const clouds = this.lens.clouds;
    clouds.strength = setting<boolean>('clouds') ? (0.7 + cloud * 0.3) * (1 - dark * 0.8) * (1 - mist) : 0;
    clouds.drift.x += sky.wind.x * dt * 0.045; clouds.drift.y += sky.wind.z * dt * 0.045;
    // Paper soaks up rain quickly enough, and dries slowly.
    const soak = this.lens.wet;
    this.lens.wet = rain > soak ? Math.min(rain, soak + dt / 20) : Math.max(rain, soak - dt / 60);
    this.fall.update(dt, v.cx, v.cz, v.cfar, rain, sky.wind, dark);
    this.lights(dt, dark);
    // Only where it was asked for, and it goes warm as the sun gets low on the other side.
    if (this.back.visible) { this.back.intensity = 0.34 - dark * 0.12 + dusk * (1 - dark) * 0.2; this.back.position.copy(BACK).add(this.sun.target.position); this.back.target = this.sun.target; fill.intensity -= 0.1; }
    this.lens.haze = dark * (0.045 + mist * 0.13 + rain * 0.08);
    camYaw.value = v.cyaw;
    this.effects.flecks.daylight(dark);
    this.litter(dt, graphics().wfx === 'high' ? rain : 0, Math.hypot(blow.x, blow.z));
  }
  /** Splashes on water while it rains, and leaves off the trees when it blows. */
  private litter(dt: number, rain: number, wind: number) {
    const { view: v, world: w } = this;
    if (v.cfar > 75) return;
    const spot = (kind: number) => {
      const x = v.cx + (Math.random() - 0.5) * v.cfar * 1.4, z = v.cz + (Math.random() - 0.5) * v.cfar * 1.1, gx = Math.round(x), gz = Math.round(z), sx = Math.floor(gx / S), sy = Math.floor(gz / S), land = w.ground.land(sx, sy);
      return land && !this.flipping(sx, sy) && land.kind[(gz - sy * S) * S + gx - sx * S] === kind ? [x, z] : undefined;
    };
    // Tried often, since most spots are dry land.
    for (let n = rain * dt * 900; n > 0; n--) { if (n < 1 && Math.random() > n) break; const p = spot(WATER); if (p) this.effects.splash(p[0], p[1]); }
    for (let n = Math.max(0, wind - 0.25) * dt * 90; n > 0; n--) { if (n < 1 && Math.random() > n) break; const p = spot(FOREST); if (p) this.effects.leaf(p[0], 0.7 + Math.random() * 0.6, p[1]); }
  }
  /** Lamplight round the stations and buildings, and a beam ahead of every train. */
  private lights(dt: number, dark: number) {
    const { lamps: l, world: w, view: v } = this, reach = Math.max(40, v.cfar * 1.4) + 8, seen = (x: number, z: number) => Math.abs(x - v.cx) < reach && Math.abs(z - v.cz) < reach;
    l.begin(dark);
    if (dark > 0.02 && v.cfar < 210) {
      for (const t of w.towns.values()) {
        if (!seen(t.x, t.y) || this.flipping(t.sx, t.sy)) continue;
        for (const u of [-0.2, t.length + 0.2]) l.lamp(t.along ? t.x : t.x - t.length / 2 + u, 0.21, t.along ? t.y - t.length / 2 + u : t.y, 2.6, 0.7);
        if (!t.closed) for (const b of t.buildings) l.lamp(b.x + (b.w - 1) / 2, 0.09, b.y + (b.h - 1) / 2, Math.max(b.w, b.h) * 1.25, 0.6);
      }
      for (const s of w.track.stops.values()) if (s.kind === 'depot' && seen(nx(s.node), ny(s.node))) l.lamp(nx(s.node), nz(s.node) * STEP + 0.2, ny(s.node), 2.4);
      for (const s of w.track.stops.values()) {
        const g = s.kind === 'decor' && s.look ? GLOWS[s.look] : undefined;
        if (!g || !seen(nx(s.node), ny(s.node))) continue;
        const [wide, deep] = sizeOf(s.look, s.dir), x = nx(s.node) + (wide - 1) / 2, z = ny(s.node) + (deep - 1) / 2, a = (s.dir * Math.PI) / 4, c = Math.cos(a), n = Math.sin(a);
        // A fire is never quite steady.
        const f = g.flicker && !setting<boolean>('calm') ? 1 + 0.09 * Math.sin(w.now * 11 + s.id) + 0.06 * Math.sin(w.now * 23 + s.id * 3) : 1;
        for (const [u, v] of g.spots ?? [[0, 0]]) l.lamp(x + u * c - v * n, nz(s.node) * STEP + 0.09, z + u * n + v * c, g.wide * (0.9 + 0.1 * f), g.height, g.colour, g.strength * f);
      }
      for (const m of this.trains.drawn.values()) if (!m.hidden && w.trains.has(m.id) && seen(m.x, m.z)) l.beam(m.id, m.lx, m.ly, m.lz, m.yaw, m.pitch);
    }
    l.end(dt, v.cx, v.cz, v.cfar);
  }
  draw(dt: number) {
    const { renderer: r, view: v } = this, g = graphics(), shadow = g.shadows === 'low' ? 1024 : g.shadows === 'ultra' ? 4096 : 2048, canvas = r.domElement, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const px = Math.min(devicePixelRatio, DENSE, this.most) * (g.res / 100);
    if (this.size[0] !== w || this.size[1] !== h || this.size[2] !== px) {
      this.size = [w, h, px];
      r.setPixelRatio(px); r.setSize(w, h, false); this.lens.resize(Math.round(w * px), Math.round(h * px)); v.resize(w, h);
      if (this.sun.shadow.mapSize.x !== shadow) { this.sun.shadow.mapSize.set(shadow, shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    }
    // The shadow picture covers what's in view, moving in whole pixels so that edges don't crawl.
    const reach = Math.min(190, Math.max(12, Math.ceil((v.cfar * 0.66) / 6) * 6)), step = (reach * 2) / shadow, c = this.sun.shadow.camera;
    const x = Math.round(v.cx / step) * step, z = Math.round((v.cz - v.cfar * 0.06) / step) * step;
    this.sun.target.position.set(x, 0, z); // It sits lower as the day ends, so shadows stretch.
    this.sun.position.set(SUN.x, SUN.y - this.sky.dusk * (1 - this.sky.night) * 15, SUN.z).multiplyScalar(1 + reach / 22).add(this.sun.target.position);
    if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 90 + reach * 7; c.updateProjectionMatrix(); }
    this.sun.castShadow = g.shadows !== 'off' && v.cfar < 260;
    r.info.reset();
    if (this.lamps.cold) this.warm();
    this.lens.lights = this.lamps;
    this.lens.render(r, this.scene, v.camera, setting<boolean>('blur') ? Math.min(0.75, 30 / v.cfar) : 0, { lens: g.glow, grade: true, ao: g.ao !== 'off' && v.cfar < 120, miniature: g.glow && setting<boolean>('blur') });
    this.pacing(dt);
  }
  /** Makes the shaders for the real lamps ready ahead of time, so that the first dusk doesn't stutter. */
  private warm() {
    this.lamps.cold = false;
    const was = this.lamps.show(true);
    this.lens.aim(this.renderer);
    void this.renderer.compileAsync(this.scene, this.view.camera).catch(() => {});
    this.renderer.setRenderTarget(null);
    this.lamps.show(was);
  }
  /** Steps the quality down if frames keep coming late. */
  private pacing(dt: number) {
    this.ms += (dt * 1000 - this.ms) * 0.05;
    if (!this.paced || setting<string>('graphics') !== 'auto' || dt > 0.1 || document.hidden) return;
    const p = this.pace;
    p.n++; p.t += dt;
    if (p.n < 100) return;
    const mean = p.t / p.n;
    p.n = p.t = 0;
    // Saying so again gets the new quality taken up.
    if (mean > 0.026 && auto.level < 2) { auto.level++; change('graphics', 'auto'); }
  }
  get quality() { return auto.level; }
  /** Makes everything on a sheet pop up, low parts first and nearest the fold first. */
  popSheet(sx: number, sy: number, after: number) {
    for (const t of this.world.towns.values()) if (t.sx === sx && t.sy === sy) { this.places.pop(`p${t.id}`, after); t.buildings.forEach((_, i) => this.places.pop(`b${t.id}.${i}`, after + 0.12 + i * 0.13)); }
    for (const s of this.world.track.stops.values()) if (s.kind === 'gate' && Math.floor(nx(s.node) / S) === sx && Math.floor(ny(s.node) / S) === sy) this.places.pop(`sgate${s.node}`, after + 0.5);
  }
  dispose() { this.off(); this.lamps.dispose(); this.renderer.dispose(); }
}
export { backOut, cell };
