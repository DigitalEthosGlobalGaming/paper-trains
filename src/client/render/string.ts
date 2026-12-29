/** The way a chosen train is going, as a length of string laid along the track ahead of it. */
import * as T from 'three';
import type { World } from '../state/world.ts';
import { sample, type Spot } from './way.ts';

/** How long each straight bit of string is, along the track. */
const BIT = 0.2;
/** Just above the rails. */
const LIFT = 0.17;

export class Strings {
  readonly mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#c8382a', transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }));
  private was = '';
  private from = 0;
  private world: World;
  private a: Spot = { x: 0, y: 0, z: 0 };
  constructor(world: World) { this.world = world; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; }

  /** Red, so it shows against the card whoever's train it is. Lays it for one train, whose front is `s` along its path, or takes it up again. `far` thickens it so it can still be seen. */
  show(id: number, s: number, far: number) {
    const t = this.world.trains.get(id);
    const end = t && !t.stored && t.path.c.length ? t.path.c[t.path.c.length - 1] : 0;
    if (!t || end - s < 0.3) { this.mesh.visible = false; return; }
    const wide = Math.round(Math.max(5, Math.min(24, far / 6))) / 100;
    // Made once for each way it takes, and then eaten up from the near end as it goes.
    const key = `${id} ${t.jumps} ${t.path.n.length} ${t.path.n[t.path.n.length - 1]} ${end} ${wide}`;
    if (key !== this.was || s < this.from) this.lay(key, id, s, end, wide / 2);
    this.mesh.geometry.setDrawRange(Math.max(0, Math.floor((s - this.from) / BIT)) * 6, Infinity);
    this.mesh.visible = true;
  }
  private lay(key: string, id: number, from: number, end: number, half: number) {
    const t = this.world.trains.get(id)!, bits = Math.ceil((end - from) / BIT), points: number[][] = [];
    for (let i = 0; i <= bits; i++) {
      const at = Math.min(end, from + i * BIT), q = sample(t.path, at, this.a);
      points.push([q.x, q.y + LIFT, q.z]);
    }
    const p: number[] = [];
    // Each point's sideways, from its neighbours, so the bits meet without gaps. A little wander makes it string, not tape.
    const edge = points.map((q, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(bits, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
      const sx = -dz / l, sz = dx / l, w = Math.sin((from + i * BIT) * 2.3) * 0.018;
      return [[q[0] + sx * (w + half), q[1], q[2] + sz * (w + half)], [q[0] + sx * (w - half), q[1], q[2] + sz * (w - half)]];
    });
    for (let i = 0; i < bits; i++) { const [a, b] = edge[i], [c, d] = edge[i + 1]; p.push(...a, ...b, ...c, ...b, ...d, ...c); }
    this.mesh.geometry.dispose();
    this.mesh.geometry = new T.BufferGeometry();
    this.mesh.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3));
    this.was = key;
    this.from = from;
  }
}
