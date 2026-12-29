/** Short-lived bits of paper: steam, coins, cargo on the hop, scraps and sparks. */
import * as T from 'three';
import type { GoodId } from '../../sim/data.ts';
import { GOODS } from '../../sim/data.ts';
import { Flecks, PIC } from './art.ts';
import { COIN, SCRAP } from './models.ts';
import { Batch, fold, rgb, type Colour } from './paper.ts';

interface Bit {
  /** What it's made of: a folded thing, or a painted cut-out. */
  b: Batch | Flecks; cell: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; fall: number; drag: number;
  age: number; life: number; size: number; grow: number; spin: number; turn: number; tint: readonly number[]; land: number;
}
const MOST = 900;
export class Effects {
  readonly group = new T.Group();
  readonly flecks = new Flecks();
  private coins = new Batch(fold(COIN), 64);
  private scraps = new Batch(fold(SCRAP, 1), 64, { shadow: false });
  private bits: Bit[] = [];
  /** Carries the steam along. */
  wind = { x: 0, z: 0 };
  constructor() { this.group.add(this.flecks.mesh, this.coins.mesh, this.scraps.mesh); }
  private add(b: Batch | Flecks, o: Partial<Bit>) { if (this.bits.length < MOST) this.bits.push({ b, cell: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0, drag: 0, age: 0, life: 1, size: 1, grow: 1, spin: 0, turn: Math.random() * 6, tint: [0.6, 0.6, 0.6], land: -9, ...o }); }

  /** One cut-out cloud out of a chimney. */
  puff(x: number, y: number, z: number, size = 0.16, dark = false) {
    const r = () => Math.random() - 0.5;
    this.add(this.flecks, { cell: PIC.puff + (Math.random() < 0.8 ? 1 + Math.floor(Math.random() * 2) : 0), turn: r() * 0.7, x, y, z, vx: r() * 0.25, vy: 0.9 + Math.random() * 0.4, vz: r() * 0.25, drag: 1.1, life: 1.2 + Math.random() * 0.6, size: size * (dark ? 0.8 : 1), grow: 2.3, spin: r() * 0.8 });
  }
  /** A raindrop landing in water. */
  splash(x: number, z: number) { this.add(this.flecks, { cell: PIC.splash + Math.floor(Math.random() * 3), x, y: -0.1, z, turn: 0, life: 0.35, size: 0.2 + Math.random() * 0.12, grow: 1.7 }); }
  /** A leaf the wind has taken off a tree. */
  leaf(x: number, y: number, z: number) { this.add(this.flecks, { cell: PIC.leaf + Math.floor(Math.random() * 6), x, y, z, vy: -0.22 - Math.random() * 0.15, life: 3.5 + Math.random() * 2, size: 0.17 + Math.random() * 0.08, spin: (Math.random() - 0.5) * 4, land: 0.05 }); }
  /** Coins hopping off a train. */
  pay(x: number, y: number, z: number, count: number) {
    for (let i = 0; i < count; i++) { const a = Math.random() * 6.28, v = 0.5 + Math.random() * 0.9; this.add(this.coins, { x, y: y + 0.4, z, vx: Math.cos(a) * v, vy: 3.2 + Math.random() * 1.8, vz: Math.sin(a) * v, fall: 9.5, age: -i * 0.045, life: 0.95, size: 1, grow: 0.5, spin: 9 + Math.random() * 6, land: 0.16 }); }
  }
  /** Cargo jumping between a wagon and the platform. */
  hop(from: [number, number, number], to: [number, number, number], good: GoodId, count: number) {
    const tint = rgb(GOODS[good].colour as Colour);
    for (let i = 0; i < count; i++) {
      const t = 0.42, j = () => (Math.random() - 0.5) * 0.5;
      const x = from[0] + j(), z = from[2] + j(), tx = to[0] + j(), tz = to[2] + j();
      this.add(this.scraps, { x, y: from[1], z, vx: (tx - x) / t, vz: (tz - z) / t, vy: (to[1] - from[1]) / t + 0.5 * 12 * t, fall: 12, age: -i * 0.07, life: t, size: 1.5, grow: 1, spin: 6, tint });
    }
  }
  /** Scraps thrown up as something is built or taken away. */
  scrap(x: number, y: number, z: number, count: number, colours: Colour[], strength = 1) {
    for (let i = 0; i < count; i++) { const a = Math.random() * 6.28, v = (0.6 + Math.random() * 1.4) * strength; this.add(this.scraps, { x: x + Math.cos(a) * 0.3, y: y + 0.1, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: (2 + Math.random() * 2) * strength ** 0.5, vz: Math.sin(a) * v, fall: 7, drag: 1.4, life: 0.8 + Math.random() * 0.5, size: 0.8 + Math.random() * 0.8, grow: 0.7, spin: 4 + Math.random() * 8, tint: rgb(colours[i % colours.length]), land: 0.03 }); }
  }
  spark(x: number, y: number, z: number) { for (let i = 0; i < 3; i++) this.add(this.scraps, { x, y, z, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.2, vz: (Math.random() - 0.5) * 2, fall: 5, life: 0.22, size: 0.4, grow: 0.2, spin: 12, tint: rgb('cyan').map(v => v * 1.8) }); }
  /** A little fuel poured into a train. */
  pour(x: number, y: number, z: number, diesel: boolean) { this.add(this.scraps, { x: x + (Math.random() - 0.5) * 0.2, y: y + 1.3, z: z + (Math.random() - 0.5) * 0.2, vy: -0.6, fall: 6, life: 0.4, size: 0.8, spin: 5, tint: rgb(diesel ? 'brass' : 'ink') }); }

  clear() { this.bits.length = 0; }
  update(dt: number) {
    for (const b of [this.flecks, this.coins, this.scraps]) b.clear();
    let n = 0;
    for (const p of this.bits) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.bits[n++] = p;
      if (p.age < 0) continue;
      p.vy -= p.fall * dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= p.fall ? 1 : k; p.vz *= k;
      // Steam and leaves go with the wind, and splashes stay put.
      if (p.b === this.flecks && p.cell !== PIC.splash && (p.cell < PIC.splash || p.cell >= PIC.leaf)) { const w = Math.min(1, p.age * 1.5) * dt * (p.cell >= PIC.leaf ? 2.2 : 1.1); p.x += this.wind.x * w; p.z += this.wind.z * w; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.turn += p.spin * dt;
      if (p.land > -9 && p.y < p.land && p.vy < 0) { p.y = p.land; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.4; }
      const t = p.age / p.life, end = Math.min(1, (1 - t) * 4), s = p.size * (1 + (p.grow - 1) * t) * end;
      if (p.b === this.flecks) this.flecks.push(p.x, p.y, p.z, s * (p.cell < PIC.splash ? 1.5 : 1), p.cell, p.cell >= PIC.splash && p.cell < PIC.leaf ? 0 : p.turn);
      else (p.b as Batch).push(p.x, p.y, p.z, p.turn, p.tint, 0, 1, 1, 1, p.b === this.coins ? 0 : p.turn * 0.7, p.turn * 0.4, s);
    }
    this.bits.length = n;
    for (const b of [this.flecks, this.coins, this.scraps]) b.done();
  }
}
