/**
 * Little lives: paper peg people who walk from their houses to the platform, sheep in the fields by the farms and ducks
 * on the ponds. They're only to look at. They read the world and never change it, so chance and this screen's own clock
 * are fine here.
 */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { cell, hash, nx, ny, nz } from '../../sim/grid.ts';
import { GRASS, WATER } from '../../sim/terrain.ts';
import type { Town } from '../../sim/sim.ts';
import { sizeOf } from '../../sim/rules.ts';
import type { Stop } from '../../sim/track.ts';
import { decoration } from './scenery.ts';
import { SPOTS } from './visits.ts';
import type { World } from '../state/world.ts';
import type { Recipe } from './models.ts';
import { Batch, fold, rgb, type Paper } from './paper.ts';
import type { TrainView } from './trains.ts';
import { sample } from './way.ts';

const S = SHEET.size;
/** How far off, at usual detail, they're full size, and how far off the last of them has gone. */
const FULL = 58, GONE = 74;
const WALK = 0.3;
/** How many live in each kind of home. */
const FOLK: Record<string, number> = { houses: 3, cottage: 2, terrace: 3, townhouse: 3, shop: 1, inn: 2 };

const ball = (p: Paper, r: number, y: number, x = 0, z = 0) => p.stack(8, [[r * 0.55, -r], [r, -r * 0.35], [r, r * 0.35], [r * 0.55, r]], x, y, z);
/** A peg: a coat in the colour it's given, a round head, and now and then something on it. Looks along +x. */
const person = (hat: number): Recipe => p => {
  p.col('livery').drum(8, 0.052, 0.03, 0.14);
  p.col('liner').drum(8, 0.022, 0.022, 0.02, 0, 0.138);
  ball(p, 0.042, 0.196);
  p.col('ink').box(0.006, 0.01, 0.01, 0.04, 0.198, -0.016).box(0.006, 0.01, 0.01, 0.04, 0.198, 0.016);
  if (hat === 0) p.col('woodD').drum(8, 0.046, 0.03, 0.03, -0.006, 0.222);
  if (hat === 1) { p.col('ink').drum(10, 0.06, 0.06, 0.008, 0, 0.226); p.drum(8, 0.034, 0.03, 0.05, 0, 0.232); }
  if (hat === 2) p.col('rust').stack(8, [[0.047, 0], [0.04, 0.026], [0.012, 0.042]], -0.008, 0.21);
};
const sheepBody: Recipe = p => {
  p.col('ink'); for (const x of [-0.055, 0.055]) for (const z of [-0.035, 0.035]) p.box(0.018, 0.07, 0.018, x, 0, z);
  p.col('bone').tubeX(8, 0.055, 0.075, -0.11, -0.06, 0.11).tubeX(8, 0.075, 0.078, -0.06, 0.05, 0.11).tubeX(8, 0.078, 0.05, 0.05, 0.1, 0.11);
  ball(p, 0.022, 0.13, -0.116);
};
/** Its head, about the neck, so that it can be put down to graze. */
const sheepHead: Recipe = p => {
  p.col('soot').box(0.07, 0.052, 0.05, 0.035, -0.02, 0);
  p.box(0.016, 0.012, 0.04, 0.02, 0.018, -0.04).box(0.016, 0.012, 0.04, 0.02, 0.018, 0.04);
  p.col('bone'); ball(p, 0.026, 0.036, 0.012);
};
const duck = (body: 'bone' | 'wood', head: 'bone' | 'leafD'): Recipe => p => {
  p.col(body).tubeX(8, 0.012, 0.045, -0.085, -0.04, 0.03).tubeX(8, 0.045, 0.042, -0.04, 0.035, 0.022).tubeX(8, 0.042, 0.015, 0.035, 0.062, 0.02);
  p.col(head); ball(p, 0.028, 0.086, 0.048); p.drum(6, 0.014, 0.014, 0.04, 0.042, 0.04);
  p.col('brass').box(0.03, 0.012, 0.022, 0.083, 0.074, 0);
};
const MODELS = { person0: person(0), person1: person(1), person2: person(2), person3: person(3), sheep: sheepBody, head: sheepHead, duck: duck('bone', 'bone'), mallard: duck('wood', 'leafD') };
const COATS = ['#a34d2a', '#435a7c', '#4f774f', '#d29a36', '#5c7b8a', '#8c5236', '#85878a', '#efe7d4'].map(c => rgb(c as `#${string}`));

type Point = [x: number, y: number, z: number];
interface Walker {
  look: number; coat: number;
  /** The way from their door to where they stand on the platform. */
  way: Point[];
  /** Which point they're heading for, and where they are. */
  to: number; at: Point; yaw: number;
  home: boolean; back: boolean; wait: number; step: number;
  /** How big they're drawn, for stepping out of a door or onto a train. */
  size: number; boarding?: Point;
  /** Set while they're off to enjoy a decoration rather than catch a train. */
  visit?: { stop: number; key: string; yaw: number; sit: boolean };
}
/** How far from home someone will stroll to see something. */
const STROLL = 9;

export class LivesView {
  readonly group = new T.Group();
  private batches: Record<keyof typeof MODELS, Batch>;
  private clock = 0;
  private folk = new Map<string, Walker[]>();
  private ponds = new Map<string, [number, number][]>();
  /** Seats and standing places someone's already on their way to. */
  private taken = new Set<string>();
  private pretty: Stop[] = [];
  private world: World; private trains: TrainView;
  /** How far off things stay detailed: 1 is usual. */
  detail = 1;
  /** Whether a sheet is still turning over, so nothing stands on it yet. */
  waiting: (sx: number, sy: number) => boolean = () => false;

  constructor(world: World, trains: TrainView) {
    this.world = world; this.trains = trains;
    this.batches = Object.fromEntries(Object.entries(MODELS).map(([k, make]) => { const b = new Batch(fold(make), 16, { share: true }); this.group.add(b.mesh); return [k, b]; })) as Record<keyof typeof MODELS, Batch>;
    world.on('land', ({ sx, sy }) => this.ponds.delete(`${sx},${sy}`));
    world.on('sheet', ({ sheet, fresh }) => { if (fresh) this.ponds.delete(`${sheet.sx},${sheet.sy}`); });
  }

  update(dt: number, cx: number, cz: number, distance: number) {
    this.clock += dt;
    for (const b of Object.values(this.batches)) b.clear();
    const shown = Math.min(1, (GONE - distance / this.detail) / (GONE - FULL));
    if (shown > 0) {
      this.pretty.length = 0;
      for (const s of this.world.track.stops.values()) if (s.kind === 'decor' && s.look && SPOTS[s.look] && Math.abs(nx(s.node) - cx) < distance * 1.3 + 40 && Math.abs(ny(s.node) - cz) < distance * 1.3 + 40) this.pretty.push(s);
      const reach = Math.max(30, distance * 1.3), seen = (x: number, z: number, r = 0) => Math.abs(x - cx) < reach + r && Math.abs(z - cz) < reach + r;
      for (const t of this.world.towns.values()) if (seen(t.x, t.y, 10) && !this.waiting(t.sx, t.sy)) { this.people(t, dt, shown); this.sheep(t, shown); }
      for (const s of this.world.sheets.values()) if (s.open && seen((s.sx + 0.5) * S, (s.sy + 0.5) * S, S / 2) && !this.waiting(s.sx, s.sy)) this.ducks(s.sx, s.sy, seen, shown);
    }
    for (const b of Object.values(this.batches)) b.done();
  }

  // ---- People

  /** A spot on a town's platform: `u` along it and `v` across. */
  private deck(t: Town, u: number, v: number, y: number): Point {
    return t.along ? [t.x - v, y, t.y - t.length / 2 + u] : [t.x - t.length / 2 + u, y, t.y + v];
  }
  /** Where someone living `n`th in a house or a row of them walks, and where they end up. */
  private way(t: Town, b: Town['buildings'][number], n: number): Point[] {
    const a = (b.turn * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a), mx = b.x + (b.w - 1) / 2, mz = b.y + (b.h - 1) / 2;
    const house = (x: number, z: number, y = 0.06): Point => [mx + x * c - z * s, y, mz + x * s + z * c];
    // A new house stands alone, and its path to the street is shorter.
    const row = b.id === 'houses', door = (row ? [-1.3, 0, 1.3][n % 3] : 0) + (Math.random() - 0.5) * 0.2, lane = row ? 0.66 : 0.56, end = row ? 1.75 : 0.85;
    // Which side of the platform the house is on, and how far along the platform it's level with.
    const side = (t.along ? t.x - mx : mz - t.y) < 0 ? -1 : 1, level = t.along ? mz - (t.y - t.length / 2) : mx - (t.x - t.length / 2);
    const cross = Math.max(0.1, Math.min(t.length - 0.1, level + (Math.random() - 0.5) * 1.4)), [ex, , ez] = this.deck(t, cross, side * 0.9, 0);
    const street = Math.max(-end, Math.min(end, (ex - mx) * c + (ez - mz) * s));
    const along = Math.max(0, Math.min(t.length, cross + (Math.random() - 0.5) * 2));
    return [house(door, 0.34), house(door, lane), house(street, lane + 0.02), this.deck(t, cross, side * 0.66, 0.02), this.deck(t, cross, side * 0.5, 0.16), this.deck(t, along, side * (0.34 + Math.random() * 0.14), 0.16)];
  }
  private people(t: Town, dt: number, shown: number) {
    t.buildings.forEach((b, i) => {
      const many = FOLK[b.id];
      if (!many) return;
      const key = `${t.id}.${i}.${b.x}.${b.y}`;
      let list = this.folk.get(key);
      if (!list) this.folk.set(key, (list = []));
      while (list.length < many) {
        const way = this.way(t, b, list.length), seed = hash(b.x, b.y, 90 + list.length);
        list.push({ look: Math.floor(hash(b.y, b.x, 40 + list.length) * 4), coat: Math.floor(seed * COATS.length), way, to: 1, at: [...way[0]], yaw: 0, home: true, back: false, wait: Math.random() * 14, step: seed * 6, size: 0 });
      }
      list.forEach((w, n) => {
        this.walk(t, w, dt, () => this.way(t, b, n));
        if (w.home) return;
        const s = 1.15 * shown * w.size, moving = w.wait <= 0 || !!w.boarding;
        // Hopping along like a peg moved by hand, or shifting about while they wait. Sat down, they keep still.
        const sat = !moving && w.visit?.sit;
        const hop = moving ? Math.abs(Math.sin(w.step)) * 0.022 : 0, roll = moving ? Math.sin(w.step) * 0.13 : Math.sin(this.clock * 0.9 + w.step) * (sat ? 0.015 : 0.03);
        this.batches[`person${w.look}` as 'person0'].push(w.at[0], w.at[1] + hop, w.at[2], w.yaw, COATS[w.coat], 0, 1, 1, 1, 0, roll, s);
      });
    });
  }
  private walk(t: Town, w: Walker, dt: number, again: () => Point[]) {
    if (w.home) {
      if ((w.wait -= dt) > 0) return;
      w.way = again(); w.home = false; w.back = false; w.to = 1;
      // Half the time, if there's something nice nearby with room, that's where they go.
      if (Math.random() < 0.5) this.visit(t, w);
      w.at = [...w.way[0]]; w.size = 0; w.wait = 0;
    }
    // It's been taken away, so back they go.
    if (w.visit && !w.back && !this.world.track.stops.has(w.visit.stop)) { w.back = true; w.to = Math.min(w.to, w.way.length - 1) - 1; w.wait = 0; }
    if (w.boarding) {
      // Up to the carriage, getting small as they step in.
      w.size -= dt * 1.4;
      if (this.head(w, w.boarding, dt)) w.size = Math.max(0, w.size - dt * 4);
      if (w.size <= 0) this.goHome(w);
      return;
    }
    w.size = Math.min(1, w.size + dt * 3);
    const last = w.way.length - 1;
    if (!w.back && w.to > last) {
      if (w.visit) {
        w.yaw = w.visit.yaw;
        if ((w.wait -= dt) <= 0) { w.back = true; w.to = last - 1; w.wait = 0; }
        return;
      }
      // On the platform, looking at the line until a train with coaches stands there.
      const coach = this.coach(w.at);
      if (coach && Math.random() < dt * 1.5) w.boarding = coach;
      else if ((w.wait -= dt) <= 0) { w.back = true; w.to = last - 1; w.wait = 0; }
      return;
    }
    if (w.wait > 0) { w.wait -= dt; return; }
    // At the edge of the line, they let a train go by.
    const crossing = !w.visit && (w.back ? w.to === 2 : w.to === 3);
    if (crossing) {
      const a = w.way[2], e = w.way[3], far = (p: Point) => Math.hypot(w.at[0] - p[0], w.at[2] - p[2]);
      if (far(w.back ? e : a) < 0.05 && this.near((a[0] + e[0]) / 2, (a[2] + e[2]) / 2, Math.max(1.1, far(w.back ? a : e) / 2 + 0.6))) { w.wait = 0.4; return; }
    }
    if (!this.head(w, w.way[w.to], dt)) return;
    w.to += w.back ? -1 : 1;
    if (w.back && w.to < 0) this.goHome(w);
    else if (!w.back && w.to > last && w.visit) w.wait = 20 + Math.random() * 35;
    else if (!w.back && w.to > last) { w.wait = 12 + Math.random() * 25; const line = w.way[last]; w.yaw = t.along ? (line[0] < t.x ? Math.PI : 0) : (line[2] < t.y ? -Math.PI / 2 : Math.PI / 2); }
  }
  /** Sends them to a free place at a decoration they can walk straight to from their front path. */
  private visit(t: Town, w: Walker) {
    const [door, lane] = w.way, choices: (Walker['visit'] & { spot: Point; up: Point })[] = [];
    for (const s of this.pretty) {
      const look = s.look!, [wide, deep] = sizeOf(look, s.dir), mx = nx(s.node) + (wide - 1) / 2, mz = ny(s.node) + (deep - 1) / 2;
      if (Math.abs(mx - lane[0]) > STROLL || Math.abs(mz - lane[2]) > STROLL || nz(s.node)) continue;
      const a = (s.dir * Math.PI) / 4, c = Math.cos(a), n = Math.sin(a), at = (x: number, z: number, y: number): Point => [mx + x * c - z * n, y, mz + x * n + z * c];
      const v = Number(decoration(look, s.node).name.split('+')[1] ?? 0);
      SPOTS[look]!(v).forEach((p, i) => {
        const key = `${s.id}.${i}`;
        if (this.taken.has(key)) return;
        const spot = at(p.x, p.z, p.y ?? 0.05), face = a + p.face * Math.PI * 2;
        // The last step is taken on the ground, just short of the seat or the place.
        const up = at(p.x + Math.cos(p.face * Math.PI * 2) * (p.y ? 0.2 : 0), p.z + Math.sin(p.face * Math.PI * 2) * (p.y ? 0.2 : 0), 0.05);
        if (this.clear(lane, up, s.id, door)) choices.push({ stop: s.id, key, yaw: face, sit: !!p.y, spot, up });
      });
    }
    if (!choices.length) return;
    const { spot, up, ...visit } = choices[Math.floor(Math.random() * choices.length)];
    this.taken.add(visit.key);
    w.visit = visit; w.way = [door, lane, up, spot];
  }
  /** Whether the straight way between two places crosses no track, water, hill or anything built. */
  private clear(a: Point, b: Point, stop: number, home: Point) {
    const w = this.world, d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(d / 0.3), own = w.track.cells.get(cell(Math.round(home[0]), Math.round(home[2])));
    for (let i = 1; i <= n; i++) {
      const x = Math.round(a[0] + ((b[0] - a[0]) * i) / n), y = Math.round(a[2] + ((b[2] - a[2]) * i) / n), at = cell(x, y), on = w.track.cells.get(at);
      if (w.track.levels.has(at) || w.ground.kind(x, y) === WATER || w.ground.high(x, y) || (on !== undefined && on !== stop && on !== own)) return false;
    }
    return true;
  }
  private goHome(w: Walker) { if (w.visit) this.taken.delete(w.visit.key); w.visit = undefined; w.home = true; w.boarding = undefined; w.wait = 4 + Math.random() * 18; }
  /** Takes a step towards a spot, and says whether it's there. */
  private head(w: Walker, p: Point, dt: number) {
    const dx = p[0] - w.at[0], dz = p[2] - w.at[2], l = Math.hypot(dx, dz), step = WALK * dt;
    w.step += dt * 13;
    if (l <= step) { w.at = [p[0], p[1], p[2]]; return true; }
    w.at[0] += (dx / l) * step; w.at[2] += (dz / l) * step; w.at[1] += (p[1] - w.at[1]) * Math.min(1, step / l);
    w.yaw = Math.atan2(dz, dx);
    return false;
  }
  /** Whether any of a train is within `r` of a spot. */
  private near(x: number, z: number, r: number) {
    for (const m of this.trains.drawn.values()) {
      const t = this.world.trains.get(m.id);
      if (!t || m.hidden || Math.abs(m.x - x) > 12 || Math.abs(m.z - z) > 12) continue;
      const long = this.trains.size(t);
      // Moving, it matters a little in front of it too.
      for (let k = m.v > 0.05 ? -1.5 : 0; k <= long; k += 0.5) { sample(t.path, m.s - k, this.spot); if (Math.hypot(this.spot.x - x, this.spot.z - z) < r) return true; }
    }
    return false;
  }
  private spot = { x: 0, y: 0, z: 0 };
  /** A coach standing beside someone on a platform, if there is one. */
  private coach(at: Point): Point | undefined {
    for (const m of this.trains.drawn.values()) {
      const t = this.world.trains.get(m.id);
      if (!t || m.hidden || m.v > 0.05 || Math.abs(m.x - at[0]) > 10 || Math.abs(m.z - at[2]) > 10) continue;
      for (let k = 0; k < t.cars.length; k++) {
        if (t.cars[k].kind !== 'coach') continue;
        sample(t.path, m.s - k - 1.5, this.spot);
        const dx = this.spot.x - at[0], dz = this.spot.z - at[2], l = Math.hypot(dx, dz);
        // To the deck's edge, not down onto the line.
        if (l < 1.3) return [at[0] + dx * 0.4, 0.16, at[2] + dz * 0.4];
      }
    }
  }

  // ---- Sheep

  private sheep(t: Town, shown: number) {
    const w = this.world;
    for (const b of t.buildings) {
      if (b.id !== 'farm' || t.closed) continue;
      // The squares round the farm that are open grass, the ones furthest from the line first.
      const field: [number, number, number][] = [];
      for (let x = b.x - 1; x <= b.x + b.w; x++) for (let y = b.y - 1; y <= b.y + b.h; y++) {
        if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) continue;
        const at = cell(x, y);
        if (w.ground.kind(x, y) !== GRASS || w.ground.high(x, y) || w.track.cells.has(at) || w.track.levels.has(at)) continue;
        field.push([x, y, Math.abs(t.along ? x - t.x : y - t.y) + hash(x, y, 91) * 1.5]);
      }
      field.sort((p, q) => q[2] - p[2]);
      for (let i = 0; i < Math.min(field.length, 3 + Math.floor(hash(b.x, b.y, 92) * 3)); i++) {
        const [gx, gy] = field[i], r = (n: number) => hash(gx, gy, 93 + n);
        // Mostly still. Now and then a few steps to one side and, later, back again.
        const t0 = this.clock * (0.05 + r(0) * 0.03) + r(1), part = t0 % 1, going = part < 0.1 ? part / 0.1 : part < 0.5 ? 1 : part < 0.6 ? 1 - (part - 0.5) / 0.1 : 0;
        const turn = r(2) * 6.283, walking = (part < 0.1) || (part >= 0.5 && part < 0.6), yaw = turn + (part >= 0.5 ? Math.PI : 0);
        const x = gx + (r(3) - 0.5) * 0.5 + Math.cos(turn) * going * 0.28, z = gy + (r(4) - 0.5) * 0.5 + Math.sin(turn) * going * 0.28;
        const s = (0.9 + r(5) * 0.25) * shown, y = walking ? Math.abs(Math.sin(this.clock * 9 + i)) * 0.012 : 0;
        this.batches.sheep.push(x, y, z, yaw, undefined, 0, 1, 1, 1, 0, 0, s);
        // Head down to graze for most of the time it stands.
        const down = walking ? 0 : Math.max(0, Math.min(1, Math.sin(this.clock * (0.35 + r(6) * 0.2) + r(7) * 6) * 3 + 1));
        this.batches.head.push(x + Math.cos(yaw) * 0.095 * s, y + (0.14 - down * 0.075) * s, z + Math.sin(yaw) * 0.095 * s, yaw, undefined, 0, 1, 1, 1, -down * (0.75 + Math.sin(this.clock * 6 + i * 2) * 0.08), 0, s);
      }
    }
  }

  // ---- Ducks

  /** The squares of a sheet with water all round them, where a few ducks live. */
  private pond(sx: number, sy: number) {
    const key = `${sx},${sy}`;
    let l = this.ponds.get(key);
    if (l) return l;
    const g = this.world.ground, wet = (x: number, y: number) => g.kind(x, y) === WATER, all: [number, number][] = [];
    for (let y = sy * S + 1; y < sy * S + S - 1; y++) for (let x = sx * S + 1; x < sx * S + S - 1; x++) if (wet(x, y) && wet(x - 1, y) && wet(x + 1, y) && wet(x, y - 1) && wet(x, y + 1)) all.push([x, y]);
    // Spread out, and no more than a handful to a sheet.
    all.sort((a, b) => hash(a[0], a[1], 95) - hash(b[0], b[1], 95));
    l = [];
    for (const p of all) { if (l.length >= 6) break; if (l.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > 2.5)) l.push(p); }
    if (g.land(sx, sy)) this.ponds.set(key, l);
    return l;
  }
  private ducks(sx: number, sy: number, seen: (x: number, z: number) => boolean, shown: number) {
    for (const [x, y] of this.pond(sx, sy)) {
      const at = cell(x, y);
      if (!seen(x, y) || this.world.track.cells.has(at) || this.world.track.levels.has(at)) continue;
      const r = (n: number) => hash(x, y, 96 + n), way = r(0) > 0.5 ? 1 : -1, a = this.clock * (0.22 + r(1) * 0.16) * way + r(2) * 6.283;
      const kind = r(3) > 0.5 ? this.batches.mallard : this.batches.duck, chicks = r(4) > 0.65 ? 3 : 0;
      // Round and round, wandering in and out, with any ducklings behind.
      for (let i = 0; i <= chicks; i++) {
        const b = a - i * 0.55 * way, q = 0.2 + Math.sin(b * 2.3 + r(5) * 6) * 0.07;
        const px = x + Math.cos(b) * q, pz = y + Math.sin(b) * q, ahead = b + 0.05 * way, q2 = 0.2 + Math.sin(ahead * 2.3 + r(5) * 6) * 0.07;
        const yaw = Math.atan2(y + Math.sin(ahead) * q2 - pz, x + Math.cos(ahead) * q2 - px);
        kind.push(px, -0.196 + Math.sin(this.clock * 3 + i * 2 + x) * 0.004, pz, yaw, undefined, 0, 1, 1, 1, 0, Math.sin(this.clock * 2.4 + i) * 0.05, (i ? 0.7 : 1.4) * shown);
      }
    }
  }
}
