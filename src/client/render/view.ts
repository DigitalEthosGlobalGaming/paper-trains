/** The camera over the table, how it moves, and what's under the pointer. */
import * as T from 'three';
import { TRACK } from '../../sim/data.ts';
import type { Ground } from '../../sim/terrain.ts';
import { setting } from '../settings.ts';
import { STEP } from './ground.ts';

export const NEAR = 7, FAR = 420;
/** Zoomed out past this it's the map view: track is flat strips with no rails. It's the same on every graphics setting. */
export const MAP_VIEW = 105;
const ray = new T.Raycaster(), hit = new T.Vector3(), crate = new T.Box3(), flat = new T.Plane(new T.Vector3(0, 1, 0), 0);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class View {
  readonly camera = new T.PerspectiveCamera(30, 1, 0.5, 1400);
  /** Where it's looking, from how far, and from which side. The first of each is where it's going, and the second where it is. */
  x = 28; z = 32; far = 46; yaw = 0.32; tip = 0;
  cx = 28; cz = 32; cfar = 46; cyaw = 0.32; ctip = 0;
  /** Which way keys are pushing it: right, away, and turning. */
  push: [number, number, number] = [0, 0, 0];
  /** What it can look at, so it's never lost off the table. */
  bounds: [number, number, number, number] = [0, 0, 64, 64];
  follow?: () => { x: number; z: number } | undefined;
  /** While following: how fast the camera is moving, where its mark was last, and whether it has caught up yet. */
  private weight = { vx: 0, vz: 0, x: 0, z: 0, on: false, near: false };
  /** How shaken it is, 0 to 1. It always settles. */
  trauma = 0;
  private clock = 0;
  private flight?: { t: number; for: number; from: [number, number, number]; to: [number, number, number]; hop: number };
  private canvas: HTMLElement;
  constructor(canvas: HTMLElement) { this.canvas = canvas; }

  resize(w: number, h: number) { this.measure(); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  shake(by: number) { this.trauma = Math.min(1, this.trauma + by); }
  /** Glides somewhere, pulling back on the way if it's far. */
  fly(x: number, z: number, far = this.far, seconds = 1.1) {
    this.follow = undefined;
    const d = Math.hypot(x - this.cx, z - this.cz);
    if (setting<boolean>('calm') || d > 900) { this.x = this.cx = x; this.z = this.cz = z; this.far = this.cfar = far; this.flight = undefined; return; }
    this.flight = { t: 0, for: seconds, from: [this.cx, this.cz, this.cfar], to: [x, z, far], hop: Math.max(0, d * 0.9 - Math.min(far, this.cfar)) * 0.5 };
  }
  get flying() { return !!this.flight; }
  halt() { if (this.flight) { this.flight = undefined; this.x = this.cx; this.z = this.cz; this.far = this.cfar; } }
  /** Slides so that the spot under the pointer stays under it. */
  drag(px0: number, py0: number, px1: number, py1: number) {
    const a = this.floor(px0, py0), b = this.floor(px1, py1);
    if (!a || !b) return;
    this.halt(); this.follow = undefined;
    const dx = a[0] - b[0], dz = a[1] - b[1], most = this.cfar * 0.7, k = Math.min(1, most / (Math.hypot(dx, dz) || 1));
    this.x += dx * k; this.z += dz * k; this.cx += dx * k; this.cz += dz * k;
    this.keep(); this.place();
  }
  turn(dx: number, dy: number) { this.yaw += dx; this.tip = Math.max(-0.42, Math.min(0.42, this.tip + dy)); }
  zoom(by: number, px?: number, py?: number) {
    this.halt();
    const was = this.far;
    this.far = Math.max(NEAR, Math.min(FAR, this.far * by));
    // Towards the pointer when coming in, and straight back when leaving.
    if (px !== undefined && by < 1 && !this.follow) { const p = this.floor(px, py!); if (p) { const k = 1 - this.far / was; this.x += (p[0] - this.x) * k; this.z += (p[1] - this.z) * k; this.keep(); } }
  }
  private keep() {
    const [a, b, c, d] = this.bounds;
    this.x = Math.max(a, Math.min(c, this.x)); this.z = Math.max(b, Math.min(d, this.z));
    this.cx = Math.max(a - 8, Math.min(c + 8, this.cx)); this.cz = Math.max(b - 8, Math.min(d + 8, this.cz));
  }
  update(dt: number) {
    this.clock += dt;
    const [r, u, w] = this.push;
    if (r || u) {
      this.halt(); this.follow = undefined;
      const v = this.cfar * 0.75 * dt * (setting('panSpeed') / 100), s = Math.sin(this.cyaw), c = Math.cos(this.cyaw);
      this.x += (r * c - u * s) * v; this.z += (-r * s - u * c) * v;
    }
    if (w) this.yaw += w * dt * 1.6;
    const f = this.follow?.();
    if (f) { this.x = f.x; this.z = f.z; } else if (this.follow) this.follow = undefined;
    this.keep();
    if (!f || this.flight) this.weight.on = false;
    if (this.flight) {
      const l = this.flight;
      l.t = Math.min(1, l.t + dt / l.for);
      const e = l.t < 0.5 ? 4 * l.t ** 3 : 1 - (-2 * l.t + 2) ** 3 / 2, m = (i: number) => l.from[i] + (l.to[i] - l.from[i]) * e;
      this.x = this.cx = m(0); this.z = this.cz = m(1); this.far = this.cfar = Math.min(FAR, m(2) + Math.sin(Math.PI * e) * l.hop);
      if (l.t >= 1) this.flight = undefined;
    } else {
      if (f) this.trail(dt);
      else { const k = ease(14, dt); this.cx += (this.x - this.cx) * k; this.cz += (this.z - this.cz) * k; }
      this.cfar += (this.far - this.cfar) * ease(11, dt);
    }
    this.cyaw += (this.yaw - this.cyaw) * ease(12, dt); this.ctip += (this.tip - this.ctip) * ease(12, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.place();
  }
  /**
   * The camera has some weight to it: it's pulled after what it follows as if on a damped spring, so it gets going late,
   * trails a little and settles softly. Worked out exactly for the time passed, so it's the same at any frame rate.
   */
  private trail(dt: number) {
    const s = this.weight;
    if (!s.on) Object.assign(s, { vx: 0, vz: 0, x: this.x, z: this.z, on: true, near: false });
    if (dt <= 0) return;
    const w = setting<boolean>('calm') ? 9 : 4.5, decay = Math.exp(-w * dt);
    const one = (c: number, v: number, was: number, now: number): [number, number] => {
      const u = (now - was) / dt;
      // How far it is from where it would sit, steadily behind something moving like this.
      const e = c - was + (2 * u) / w, de = v - u, k = de + w * e;
      return [now - (2 * u) / w + (e + k * dt) * decay, u + (de - w * k * dt) * decay];
    };
    [this.cx, s.vx] = one(this.cx, s.vx, s.x, this.x);
    [this.cz, s.vz] = one(this.cz, s.vz, s.z, this.z);
    s.x = this.x; s.z = this.z;
    // However fast it goes, it stays well inside the picture, once the camera has first reached it.
    const off = Math.hypot(this.cx - this.x, this.cz - this.z), most = this.cfar * 0.08;
    if (off <= most) s.near = true;
    else if (s.near) { this.cx = this.x + ((this.cx - this.x) * most) / off; this.cz = this.z + ((this.cz - this.z) * most) / off; }
  }
  private place() {
    // It looks across the table up close, and down on it from far away.
    const k = Math.min(1, Math.max(0, Math.log(this.cfar / NEAR) / Math.log(FAR / NEAR)));
    const tilt = Math.max(0.06, Math.min(1.24, 1.0 - 0.62 * k ** 1.4 + this.ctip)), out = Math.sin(tilt) * this.cfar;
    const { camera } = this;
    camera.position.set(this.cx + Math.sin(this.cyaw) * out, Math.cos(tilt) * this.cfar + 0.4, this.cz + Math.cos(this.cyaw) * out);
    camera.lookAt(this.cx, 0.4, this.cz);
    const s = this.trauma ** 2 * (setting('shake') / 100);
    if (s > 0.0005) {
      const t = this.clock, w = (a: number, b: number) => (Math.sin(t * a) + Math.sin(t * b + 1.3)) / 2, m = this.cfar * 0.012 * s;
      camera.translateX(w(41, 67) * m); camera.translateY(w(53, 79) * m); camera.rotateZ(w(37, 61) * 0.012 * s);
    }
    camera.near = Math.max(0.5, this.cfar * 0.12); camera.far = this.cfar * 4 + 260;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  /** Where the picture sits in the window. Kept, because asking the page for it for every tag is slow. */
  private box = { left: 0, top: 0, width: 1, height: 1 };
  measure() { this.box = this.canvas.getBoundingClientRect(); }

  private aim(px: number, py: number) {
    const r = this.box;
    ray.setFromCamera(new T.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), this.camera);
    return ray.ray;
  }
  private floor(px: number, py: number): [number, number] | undefined { return this.aim(px, py).intersectPlane(flat, hit) ? [hit.x, hit.z] : undefined; }
  /** The spot on the land under the pointer, with its height. */
  pick(px: number, py: number, ground: Ground): { x: number; z: number; y: number } | undefined {
    const r = this.aim(px, py);
    if (r.direction.y > -0.02) return;
    const top = (r.origin.y - TRACK.top * STEP) / -r.direction.y, end = r.origin.y / -r.direction.y;
    for (let i = 0; i <= 40; i++) { r.at(top + ((end - top) * i) / 40, hit); const h = ground.high(Math.round(hit.x), Math.round(hit.z)) * STEP; if (hit.y <= h + 0.02) return { x: hit.x, z: hit.z, y: h }; }
    r.at(end, hit);
    return { x: hit.x, z: hit.z, y: 0 };
  }
  /** Where the pointer's line of sight crosses a height. */
  level(px: number, py: number, y: number): [number, number] | undefined { return this.aim(px, py).intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), hit) ? [hit.x, hit.z] : undefined; }
  /** How far along the line of sight under the pointer a box is, if it's on it at all. */
  hits(px: number, py: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number | undefined {
    const r = this.aim(px, py);
    crate.min.set(x0, y0, z0); crate.max.set(x1, y1, z1);
    return r.intersectBox(crate, hit) ? hit.distanceTo(r.origin) : undefined;
  }
  /** Screen position of a place on the board, and whether it's in front of the camera. */
  project(x: number, y: number, z: number): [number, number, boolean] {
    const r = this.box, p = hit.set(x, y, z).project(this.camera);
    return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height, p.z < 1];
  }
}
