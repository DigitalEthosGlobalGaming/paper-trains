/** The way a chosen train is going, as a length of string laid along the track ahead of it. */
import * as T from 'three';
import type { World } from '../state/world.ts';
import { sample, type Spot } from './way.ts';

/** How long each straight bit of string is, along the track. */
const BIT = 0.14;
/** Flat sides round it. It's small on screen, and the shading rounds them off. */
const SIDES = 10;
/** The tops of the sleepers, which it lies on. */
const BED = 0.08;

/**
 * Blue twine of three plies, worked out dot by dot so that it stays sharp however close you look. The plies wind round,
 * the grooves between them are dark and nick the outline, and fine hairs run along each one. From far off, where the
 * twist is too small to see, it settles to one blue.
 */
function twine(pitch: { value: number }) {
  const m = new T.MeshBasicMaterial();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uPitch: pitch, uDeep: { value: new T.Color('#193c58') }, uBlue: { value: new T.Color('#3d7599') }, uPale: { value: new T.Color('#74a9c4') } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCord; varying vec2 vCord; varying vec3 vOut; varying vec3 vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCord = aCord; vOut = normal; vEye = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPitch; uniform vec3 uDeep, uBlue, uPale; varying vec2 vCord; varying vec3 vOut; varying vec3 vEye;')
      .replace('#include <color_fragment>', `
        float along = vCord.x / uPitch, wind = vCord.y * 3.0 + along;
        float ply = abs(fract(wind) - 0.5) * 2.0;            // 0 on the middle of a ply, 1 in a groove
        float sharp = 1.0 - smoothstep(0.18, 0.6, fwidth(along));
        float groove = smoothstep(0.55, 1.0, ply) * sharp;
        vec3 n = normalize(vOut);
        if (dot(n, normalize(vEye)) < groove * 0.3) discard;  // the nicks in its outline
        float light = clamp(dot(n, normalize(vec3(-0.45, 0.82, 0.35))) * 0.5 + 0.5, 0.0, 1.0);
        float hair = sin((vCord.y * 15.0 + along * 1.6) * 6.2832) * (1.0 - smoothstep(0.02, 0.09, fwidth(along)));
        vec3 col = mix(uBlue, uPale, (1.0 - ply * ply) * 0.6 * sharp * smoothstep(0.45, 1.0, light) + max(hair, 0.0) * 0.14);
        col = mix(col, uDeep, clamp(groove * 0.85 + max(-hair, 0.0) * 0.14, 0.0, 1.0));
        diffuseColor.rgb = col * (0.5 + 0.68 * light);
      `);
  };
  return m;
}
const shade = () => {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 32;
  const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 32);
  l.addColorStop(0, '#0000'); l.addColorStop(0.5, '#000f'); l.addColorStop(1, '#0000');
  g.fillStyle = l; g.fillRect(0, 0, 4, 32);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping;
  return t;
};

export class Strings {
  readonly mesh = new T.Group();
  /** How far along the string the plies take to go a third of the way round. */
  private pitch = { value: 0.2 };
  private cord = new T.Mesh(new T.BufferGeometry(), twine(this.pitch));
  private shadow = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide }));
  private was = '';
  private from = 0;
  private world: World;
  private a: Spot = { x: 0, y: 0, z: 0 };
  constructor(world: World) {
    this.world = world; this.mesh.visible = false;
    for (const m of [this.shadow, this.cord]) { m.frustumCulled = false; this.mesh.add(m); }
    this.shadow.renderOrder = 2;
  }

  /** Lays it for one train, whose front is `s` along its path, or takes it up again. `far` thickens it so it can still be seen. */
  show(id: number, s: number, far: number) {
    const t = this.world.trains.get(id);
    const end = t && !t.stored && t.path.c.length ? t.path.c[t.path.c.length - 1] : 0;
    if (!t || end - s < 0.3) { this.mesh.visible = false; return; }
    const thick = Math.round(Math.max(14, Math.min(40, far / 1.8))) / 100;
    // Made once for each way it takes, and then eaten up from the near end as it goes.
    const key = `${id} ${t.jumps} ${t.path.n.length} ${t.path.n[t.path.n.length - 1]} ${end} ${thick}`;
    if (key !== this.was || s < this.from) this.lay(key, id, s, end, thick * 0.46);
    const gone = Math.max(0, Math.floor((s - this.from) / BIT));
    this.cord.geometry.setDrawRange(gone * SIDES * 6, Infinity);
    this.shadow.geometry.setDrawRange(gone * 6, Infinity);
    this.mesh.visible = true;
  }
  private lay(key: string, id: number, from: number, end: number, r: number) {
    const t = this.world.trains.get(id)!, bits = Math.ceil((end - from) / BIT), points: number[][] = [], along: number[] = [];
    for (let i = 0; i <= bits; i++) {
      const at = Math.min(end, from + i * BIT), q = sample(t.path, at, this.a);
      points.push([q.x, q.y + BED, q.z]); along.push(at);
    }
    // Sideways at each point, from its neighbours, so the bits meet without gaps. It lies a little slack, as string does.
    const lie = points.map((q, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(bits, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const flat = Math.hypot(dx, dz) || 1, l = Math.hypot(flat, dy);
      const sx = -dz / flat, sz = dx / flat, d = along[i], w = Math.sin(d * 2.3) * 0.022 + Math.sin(d * 0.73 + 1) * 0.04;
      // Up from the string itself, which leans with the slope.
      const up = [(-dy * dx) / (flat * l), flat / l, (-dy * dz) / (flat * l)];
      return { x: q[0] + sx * w, y: q[1], z: q[2] + sz * w, sx, sz, up };
    });
    const p: number[] = [], n: number[] = [], cord: number[] = [], index: number[] = [], sp: number[] = [], suv: number[] = [];
    for (let i = 0; i <= bits; i++) {
      const q = lie[i];
      // Its far end is pinched shut.
      const wide = i === bits ? 0.15 : i === bits - 1 ? 0.75 : 1;
      for (let k = 0; k <= SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const nx = q.sx * c + q.up[0] * s, ny = q.up[1] * s, nz = q.sz * c + q.up[2] * s;
        p.push(q.x + nx * r * wide, q.y + r + ny * r * wide, q.z + nz * r * wide);
        n.push(nx, ny, nz); cord.push(along[i], k / SIDES);
      }
    }
    const ring = SIDES + 1;
    for (let i = 0; i < bits; i++) {
      for (let k = 0; k < SIDES; k++) { const a = i * ring + k, b = a + ring; index.push(a, b, a + 1, a + 1, b, b + 1); }
      // Its shadow falls a little to the side away from the sun.
      const side = (j: number, w: number) => [lie[j].x + lie[j].sx * w * r + r * 0.7, lie[j].y + 0.002, lie[j].z + lie[j].sz * w * r - r * 0.45];
      const quad = [side(i, -1.6), side(i + 1, -1.6), side(i + 1, 1.6), side(i, 1.6)], tex = [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]];
      for (const v of [0, 1, 2, 0, 2, 3]) { sp.push(...quad[v]); suv.push(...tex[v]); }
    }
    const fill = (m: T.Mesh, attributes: Record<string, [number[], number]>, order?: number[]) => {
      const g = new T.BufferGeometry();
      for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new T.Float32BufferAttribute(data, size));
      if (order) g.setIndex(order);
      m.geometry.dispose(); m.geometry = g;
    };
    fill(this.cord, { position: [p, 3], normal: [n, 3], aCord: [cord, 2] }, index);
    fill(this.shadow, { position: [sp, 3], uv: [suv, 2] });
    this.pitch.value = r * 2.8;
    (this.shadow.material as T.MeshBasicMaterial).map ??= shade();
    this.was = key;
    this.from = from;
  }
}
