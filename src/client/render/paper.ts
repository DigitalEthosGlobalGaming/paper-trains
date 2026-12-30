/**
 * Folds things out of card. A recipe draws flat faces, and each comes out with paper grain, a pale cut edge and a little
 * unevenness. One mesh can hold wheels that turn, arms that tip and cargo that fills up, all moved by the graphics card.
 */
import * as T from 'three';
import { SURFACE_MAP, SURFACE_MEANS, SURFACE_NORMAL, SURFACE_PARS, SURFACES, type Surface } from './surfaces.ts';

export const C = {
  grass: '#73935a', grassD: '#4f774f', margin: '#547d54',
  slate: '#435a7c', navy: '#31435f', teal: '#5c7b8a', brass: '#d29a36', cream: '#ddd2ba', kraft: '#b28e66', bed: '#c2a27c', board: '#b3916c',
  liner: '#cbb08b', tape: '#ddd3b6', wood: '#94704b', woodD: '#6f5138', grey: '#a3a5a7', greyD: '#85878a', bone: '#efe7d4', ink: '#1e1a22', soot: '#2c2830',
  cyan: '#5fe3ee', cyanD: '#27afc6', steel: '#aab0b6', leaf: '#6f9a58', leafD: '#547d45', brick: '#a34d2a', gold: '#e0b34e', rust: '#8c5236', water: '#39586f',
} as const;
export type Colour = keyof typeof C | `#${string}`;
const linear = new Map<string, [number, number, number]>();
export function rgb(c: Colour): [number, number, number] {
  let v = linear.get(c);
  if (!v) { const k = new T.Color((C as Record<string, string>)[c] ?? c); linear.set(c, (v = [k.r, k.g, k.b])); }
  return v;
}
/** How a part moves. Turning goes with the phase, and tipping rocks to and fro. */
export const MOVE = {
  none: 0, spinX: 1, spinY: 2, spinZ: 3, rockZ: 4, rockX: 5, bob: 6, arm: 7, slide: 8, crank: 9,
  /** Spins with the phase, and lets what hangs below the arm down by `on`. `load` is only there while it's down at all. */
  hoist: 11, load: 12,
  /** Add the angle: turned that far from how it's drawn when `on` is 0, and as drawn at 1. */
  swingY: 100, swingX: 200,
  /** Add the angle: as drawn when `on` is 0, and turned that far at 1. */
  outY: 300, outX: 400,
  /** Add how far, as a fraction: stretches up and down from the pivot with the phase. */
  pulse: 500,
  /** A clock hand on the face looking +z, +x, -z or -x (add 0 to 3). The phase is the hour, from 0 to 24. */
  hour: 600, minute: 610,
};
/** How far out from a wheel's middle its crank pin is. */
export const CRANK = 0.042;
type V = [number, number, number];
type Skin = 'paper' | 'kraft' | 'flute';
/** A swatch, and whether it takes the colour it's put on. */
export type Skinned = readonly [Surface, boolean?];
const WHITE: [number, number, number] = [1, 1, 1];
const PX = 330;
const chance = (a: number, b: number, c: number) => { const x = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return x - Math.floor(x); };

export class Paper {
  readonly detail: number;
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private c: number[] = [];
  private mv: number[] = []; private ex: number[] = [];
  private m = new T.Matrix4();
  private colour: [number, number, number] = rgb('cream');
  private own = 0;
  private glows = 0;
  private skin: Skin = 'paper';
  private move: [number, number, number, number] = [0, 0, 0, 0];
  private shown = 0;
  private bright = 1;
  private surface?: { id: number; wide: number; high: number; tinted: boolean };
  private sf: number[] = [];
  /** Set for a place that isn’t open yet: its colours go flat and nothing in it lights up. */
  dull = false;
  height = 0;
  constructor(detail = 0) { this.detail = detail; }

  /** The colour for whatever comes next. `livery` takes the owner's. */
  col(c: Colour | 'livery', bright = 1) { this.surface = undefined; this.bright = bright; if (c === 'livery') { this.own = 1; this.colour = [0.6, 0.6, 0.6]; } else { this.own = 0; this.colour = rgb(c); }
    if (this.dull) { const [r, g, b] = this.colour, l = r * 0.3 + g * 0.6 + b * 0.1, k = (v: number, to: number) => v + (l * to - v) * 0.72; this.colour = [k(r, 1.07), k(g, 1), k(b, 0.9)]; }
    return this;
  }
  use(s: Skin) { this.skin = s; return this; }
  /**
   * Covers what comes next in brick, tiles or the like, until the next colour. It comes in the swatch's own colours, or
   * `tinted`, in the colour just chosen.
   */
  surf(name: Surface | undefined, tinted = false) { this.surface = name ? { ...SURFACES[name], tinted: tinted || this.own === 1 || this.dull } : undefined; return this; }
  /** Only drawn close up. */
  fine(f: () => void) { if (!this.detail) f(); return this; }
  at(x: number, y: number, z: number, f: () => void, yaw = 0, pitch = 0, roll = 0, s = 1) {
    const was = this.m.clone();
    this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(roll, yaw, pitch, 'YZX')), new T.Vector3(s, s, s)));
    f();
    this.m = was;
    return this;
  }
  moving(kind: number, x: number, y: number, z: number, f: () => void) {
    const was = this.move, v = new T.Vector3(x, y, z).applyMatrix4(this.m);
    this.move = [v.x, v.y, v.z, kind];
    f();
    this.move = was;
    return this;
  }
  /** Shown once the thing is more than this full, from 0 to 1. */
  piece(full: number, f: () => void) { const was = this.shown; this.shown = full; f(); this.shown = was; return this; }

  /** Whatever's drawn here shines after dark. */
  lit(f: () => void) { const was = this.glows; this.glows = this.dull ? 0 : 1; f(); this.glows = was; return this; }

  /** A flat cut-out. Corners go round it either way, and `middle` is a point on the inner side. */
  face(pts: V[], middle?: V) {
    let q = pts.map(v => new T.Vector3(...v).applyMatrix4(this.m));
    const n = new T.Vector3();
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    if (n.lengthSq() < 1e-12) return this;
    n.normalize();
    const mid = q.reduce((s, v) => s.add(v), new T.Vector3()).divideScalar(q.length);
    if (middle && n.dot(mid.clone().sub(new T.Vector3(...middle).applyMatrix4(this.m))) < 0) { n.negate(); q = q.reverse(); }
    const tint = (0.94 + chance(mid.x, mid.y, mid.z) * 0.13) * this.bright, off = chance(mid.z, mid.x, 3) * 2.7;
    const put = (v: T.Vector3, uu: number, vv: number) => {
      // Darker towards the ground and underneath, as if light had to find its way in.
      const shade = tint * (0.8 + 0.2 * Math.min(1, Math.max(0, v.y) / 0.5)) * (n.y < -0.5 ? 0.7 : 1);
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.u.push(uu, vv);
      // The paper grain darkens a colour, so it's made up for here. Swatches take it as it is, or bring their own.
      const s = this.surface, k = s ? 1 : 1 / 0.7486, col = s && !s.tinted ? WHITE : this.colour;
      this.c.push(col[0] * k * shade, col[1] * k * shade, col[2] * k * shade);
      if (s) this.sf.push((s.id + 1) * (s.tinted ? -1 : 1), uu, vv); else this.sf.push(0, 0, 0);
      this.mv.push(...this.move); this.ex.push(this.own, this.shown, this.glows);
      this.height = Math.max(this.height, v.y);
    };
    if (this.surface) {
      // Laid flat on the face: along it, then up it, or up the slope of a roof.
      const { wide, high } = this.surface, flat = Math.abs(n.y) > 0.95, t = flat ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0).cross(n).normalize(), up = n.clone().cross(t);
      for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) put(v, v.dot(t) / wide, v.dot(up) / high);
      return this;
    }
    if (this.skin === 'flute') {
      const t = new T.Vector3(0, 1, 0).cross(n); if (t.lengthSq() < 0.01) t.set(1, 0, 0); t.normalize();
      const hi = Math.max(...q.map(v => v.y)), lo = Math.min(...q.map(v => v.y));
      for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) put(v, (v.dot(t) * PX) / 1024, (778 + (118 * (hi - v.y)) / Math.max(0.05, hi - lo)) / 1024);
      return this;
    }
    const y0 = this.skin === 'kraft' ? 432 : 0, cap = this.skin === 'kraft' ? 318 : 404;
    if (this.detail) {
      const ax: ('x' | 'y' | 'z')[] = Math.abs(n.y) > 0.7 ? ['x', 'z'] : Math.abs(n.x) > 0.7 ? ['z', 'y'] : ['x', 'y'];
      for (let i = 1; i < q.length - 1; i++) for (const v of [q[0], q[i], q[i + 1]]) put(v, ((v[ax[0]] + off) * PX) / 1024, (y0 + 150 + (v[ax[1]] - mid[ax[1]]) * 0.3 * PX) / 1024);
      return this;
    }
    // A fan from the middle, so that every outer edge runs along the pale cut edge in the texture.
    let along = off * PX;
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length], l = a.distanceTo(b);
      if (l < 1e-6) return;
      const d = b.clone().sub(a).divideScalar(l), t = mid.clone().sub(a).dot(d);
      const far = Math.min(cap, mid.clone().sub(a).addScaledVector(d, -t).length() * PX);
      put(a, along / 1024, (y0 + 2) / 1024); put(b, (along + l * PX) / 1024, (y0 + 2) / 1024); put(mid, (along + t * PX) / 1024, (y0 + 2 + far) / 1024);
      along += l * PX;
    });
    return this;
  }
  /** Joins outlines into a solid, one ring after another, with a face at each end. */
  loft(rings: V[][], caps = true) {
    const all = rings.flat(), mid = [0, 1, 2].map(i => all.reduce((s, v) => s + v[i], 0) / all.length) as V;
    const centre = rings.map(r => [0, 1, 2].map(i => r.reduce((s, v) => s + v[i], 0) / r.length) as V);
    for (let i = 0; i + 1 < rings.length; i++) {
      const a = rings[i], b = rings[i + 1], m = [0, 1, 2].map(k => (centre[i][k] + centre[i + 1][k]) / 2) as V;
      for (let k = 0; k < a.length; k++) this.face([a[k], a[(k + 1) % a.length], b[(k + 1) % a.length], b[k]], m);
    }
    if (caps) { this.face(rings[0], mid); this.face(rings.at(-1)!, mid); }
    return this;
  }
  /** The inside of something hollow: the same rings, seen from within. */
  lining(rings: V[][]) {
    for (let i = 0; i + 1 < rings.length; i++) {
      const a = rings[i], b = rings[i + 1], all = [...a, ...b], c = [0, 1, 2].map(k => all.reduce((s, v) => s + v[k], 0) / all.length);
      for (let k = 0; k < a.length; k++) { const f = [a[k], a[(k + 1) % a.length], b[(k + 1) % a.length], b[k]]; this.face(f, [0, 1, 2].map(j => (f.reduce((s, v) => s + v[j], 0) / 4) * 2 - c[j]) as V); }
    }
    return this;
  }
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, top = 1) {
    const r = (s: number, yy: number): V[] => [[x - (w / 2) * s, yy, z - (d / 2) * s], [x + (w / 2) * s, yy, z - (d / 2) * s], [x + (w / 2) * s, yy, z + (d / 2) * s], [x - (w / 2) * s, yy, z + (d / 2) * s]];
    return this.loft([r(1, y), r(top, y + h)]);
  }
  /** An upright tube with `k` flat sides. */
  drum(k: number, r0: number, r1: number, h: number, x = 0, y = 0, z = 0) {
    const r = (q: number, yy: number) => ring(k).map(([a, b]) => [x + a * q, yy, z + b * q] as V);
    return this.loft([r(r0, y), r(Math.max(r1, 0.001), y + h)]);
  }
  /** Drums stacked on each other: radius and height, from the bottom. */
  stack(k: number, l: [number, number][], x = 0, y = 0, z = 0) { return this.loft(l.map(([q, yy]) => ring(k).map(([a, b]) => [x + a * q, y + yy, z + b * q] as V))); }
  /** A tube lying along x. */
  tubeX(k: number, r0: number, r1: number, x0: number, x1: number, y: number, z = 0) {
    const r = (q: number, x: number) => ring(k).map(([a, b]) => [x, y + a * q, z + b * q] as V);
    return this.loft([r(r0, x0), r(r1, x1)]);
  }
  tubeZ(k: number, r0: number, r1: number, z0: number, z1: number, y: number, x = 0) {
    const r = (q: number, z: number) => ring(k).map(([a, b]) => [x + a * q, y + b * q, z] as V);
    return this.loft([r(r0, z0), r(r1, z1)]);
  }
  /** A cut-out seen from the side, with some thickness. */
  sideways(o: [number, number][], z0: number, z1: number) { return this.loft([o.map(([x, y]) => [x, y, z0] as V), o.map(([x, y]) => [x, y, z1] as V)]); }
  /** A cut-out seen from the end. */
  endways(o: [number, number][], x0: number, x1: number) { return this.loft([o.map(([z, y]) => [x0, y, z] as V), o.map(([z, y]) => [x1, y, z] as V)]); }
  /** A gable house: walls, then a folded roof that hangs over a little. The ridge runs along x. */
  house(w: number, h: number, d: number, roof: number, walls: Colour, tiles: Colour | 'livery', x = 0, y = 0, z = 0, wall?: Skinned, tile?: Skinned) {
    this.col(walls).surf(wall?.[0], wall?.[1]).endways([[z - d / 2, y], [z + d / 2, y], [z + d / 2, y + h], [z, y + h + roof], [z - d / 2, y + h]], x - w / 2, x + w / 2);
    const o = 0.07, t = 0.05, s = roof / (d / 2);
    this.col(tiles).surf(tile?.[0], tile?.[1]);
    for (const e of [-1, 1]) this.endways([[z, y + h + roof + t], [z, y + h + roof], [z + e * (d / 2 + o), y + h - o * s], [z + e * (d / 2 + o), y + h - o * s + t]], x - w / 2 - o, x + w / 2 + o);
    return this;
  }
  /** A dark window or door on a wall, facing along z. */
  pane(w: number, h: number, x: number, y: number, z: number, c: Colour = 'navy', deep = 0.02) {
    // Glass is slate, and so are the little windows of cabs: those light up.
    if (c !== 'slate' && !(c === 'ink' && w <= 0.14)) return this.col(c).box(w, h, deep, x, y, z);
    return this.lit(() => this.col(c).box(w, h, deep, x, y, z));
  }
  get size() { return this.p.length / 3; }

  build(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    const set = (name: string, l: number[], k: number) => g.setAttribute(name, new T.BufferAttribute(new Float32Array(l), k));
    set('position', this.p, 3); set('normal', this.n, 3); set('uv', this.u, 2); set('color', this.c, 3); set('aSurf', this.sf, 3); set('aMove', this.mv, 4); set('aMore', this.ex, 3);
    g.userData.height = this.height;
    return g;
  }
}
const rings = new Map<number, [number, number][]>();
function ring(k: number) {
  let r = rings.get(k);
  if (!r) rings.set(k, (r = Array.from({ length: k }, (_, i) => { const a = ((i + 0.5) / k) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; })));
  return r;
}

// ---- The material

export const assetUrl = (path: string) => new URL(path, document.baseURI).href;
const texture = (path: string, srgb: boolean) => {
  const t = new T.TextureLoader().load(assetUrl(path));
  t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
};
const MOVES = /* glsl */ `
attribute vec4 aMove; attribute vec3 aMore; attribute vec3 iTint; attribute vec4 iAnim; uniform float uTall;
mat3 aboutX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 aboutY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 aboutZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
mat3 paperTurn() {
  float k = aMove.w, a = iAnim.x, on = iAnim.y;
  if (k < .5) return mat3(1.);
  if (k > 10.5 && k < 12.5) return aboutY(a);
  if (k > 90. && k < 110.) return aboutY((k - 100.) * (1. - on));
  if (k > 190. && k < 210.) return aboutX((k - 200.) * (1. - on));
  if (k > 290. && k < 310.) return aboutY((k - 300.) * on);
  if (k > 390. && k < 410.) return aboutX((k - 400.) * on);
  if (k > 599.) {
    // Clockwise, seen from in front of the face.
    float minute = step(609.5, k), side = k - 600. - 10. * minute;
    float turn = (minute > .5 ? fract(a) : a / 12.) * 6.28318531;
    return side < .5 ? aboutZ(-turn) : side < 1.5 ? aboutX(-turn) : side < 2.5 ? aboutZ(turn) : aboutX(turn);
  }
  if (k < 1.5) return aboutX(a);
  if (k < 2.5) return aboutY(a);
  if (k < 3.5) return aboutZ(-a);
  if (k < 4.5) return aboutZ(sin(a) * .3 * on - .42 * (1. - on));
  if (k < 5.5) return aboutX(sin(a) * .3 * on + .42 * (1. - on));
  if (k > 6.5 && k < 7.5) return aboutZ((on * 2. - 1.) * .72);
  return mat3(1.);
}
vec3 paperMove(vec3 p) {
  float k = aMove.w;
  if (k > .5) {
    float y = p.y;
    p = paperTurn() * (p - aMove.xyz) + aMove.xyz;
    if (k > 10.5 && k < 12.5 && y < 1.2) p.y -= .5 * iAnim.y;
    if (k > 11.5 && k < 12.5 && iAnim.y < .03) p = vec3(0.);
    if (k > 499. && k < 502.) p.y = aMove.y + (p.y - aMove.y) * (1. + (k - 500.) * sin(iAnim.x * 5. + aMove.y * 17. + p.x * 9.));
    if (k > 5.5 && k < 6.5) p.y += sin(iAnim.x) * .07 * iAnim.y - .09 * (1. - iAnim.y);
    if (k > 7.5 && k < 8.5) p.x += sin(iAnim.x) * .16 * iAnim.y;
    // A rod on the wheels' crank pins: it goes round with them and stays level.
    if (k > 8.5 && k < 9.5) p.xy += vec2(cos(iAnim.x) - 1., -sin(iAnim.x)) * ${CRANK.toFixed(3)};
    if (k < 3.5) p.y -= .1 * (1. - iAnim.y);
  }
  if (aMore.y > iAnim.z) p = vec3(0.);
  // Popping up: low parts first, each going a little too far and settling.
  if (iAnim.w < 1.) {
    float t = clamp(iAnim.w * 1.7 - clamp(p.y / uTall, 0., 1.) * .7, 0., 1.);
    float b = t - 1., e = 1. + 2.7 * b * b * b + 1.7 * b * b;
    p = vec3(p.x * mix(.55, 1., min(e, 1.1)), p.y * e, p.z * mix(.55, 1., min(e, 1.1)));
    if (t <= 0.) p = vec3(0.);
  }
  return p;
}`;
/** How dark it is, from 0 to 1. */
export const night = { value: 0 };
/** The wind, for things that grow: which way and how hard along x and z, and the time it has been blowing. */
export const breeze = { value: new T.Vector3() };
function sway(m: T.Material, bend: number) {
  m.onBeforeCompile = s => {
    s.uniforms.uBreeze = breeze;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uBreeze;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  {
    vec2 at = instanceMatrix[3].xz;
    float push = .6 + .4 * sin(uBreeze.z * 1.7 - dot(at, vec2(.55, .4)) + at.x * .31) + .15 * sin(uBreeze.z * 4.3 + at.x * 1.9 + at.y * 2.3);
    // Into the plant's own directions, so every one leans the same way however it was turned.
    vec3 w = transpose(mat3(instanceMatrix)) * vec3(uBreeze.x, 0., uBreeze.y) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
    transformed += w * (push * position.y * position.y * ${bend.toFixed(3)});
  }
#endif`);
  };
  m.customProgramCacheKey = () => `sway${bend}`;
}
/** Materials for something that bends in the wind: more for a tuft of grass than for a tree. */
export function swaying(bend: number): { material: T.MeshStandardMaterial; depth: T.MeshDepthMaterial } {
  const material = paperMaterial().clone(), depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  sway(material, bend); sway(depth, bend);
  return { material, depth };
}
/** How strongly swatches stand out. Nothing, and it isn't worked out. */
export const relief = { value: 0.7 };
let surfaces: { uSurf: { value: T.Texture }; uSurfRelief: { value: T.Texture }; uRelief: typeof relief; uMean: { value: number[] } } | undefined;
export const swatches = () => {
  if (surfaces) return surfaces;
  const load = (path: string, srgb: boolean) => { const t = texture(path, srgb); t.flipY = true; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return { value: t }; };
  return (surfaces = { uSurf: load('textures/surfaces.webp', true), uSurfRelief: load('textures/surfaces_normal.webp', false), uRelief: relief, uMean: { value: SURFACE_MEANS } });
};
export const maps = { color: undefined as unknown as T.Texture, normal: undefined as unknown as T.Texture };
let paper: T.MeshStandardMaterial | undefined;
function weave(m: T.Material, tall: { value: number }, colour: boolean) {
  m.onBeforeCompile = s => {
    s.uniforms.uTall = tall;
    s.uniforms.uNight = night;
    // Not for lamp glass and the like, which have no grain to stand in for, and couldn't work out a relief.
    if (colour && (m as T.MeshStandardMaterial).normalMap) {
      Object.assign(s.uniforms, swatches());
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSurf; varying vec3 vSurf;').replace('#include <begin_vertex>', 'vSurf = aSurf;\n#include <begin_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE_PARS}`).replace('#include <map_fragment>', SURFACE_MAP).replace('#include <normal_fragment_maps>', SURFACE_NORMAL);
    }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${MOVES}`).replace('#include <begin_vertex>', 'vec3 transformed = paperMove(position);');
    if (colour) s.vertexShader = s.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = paperTurn() * normal;')
      .replace('#include <color_vertex>', 'vColor = vec4(color.rgb * mix(vec3(1.), iTint / vec3(.6), aMore.x), 1.);\nvGlow = aMore.z;')
      .replace('#include <common>', '#include <common>\nvarying float vGlow;');
    if (colour) s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1., .66, .28) * (vGlow * uNight * 1.5);');
  };
}
export function paperMaterial() {
  if (paper) return paper;
  maps.color = texture('textures/trim_color.jpg', true);
  maps.normal = texture('textures/trim_normal.jpg', false);
  return (paper = new T.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, normalScale: new T.Vector2(0.9, -0.9), vertexColors: true, roughness: 0.95 }));
}
const NO_TINT: [number, number, number] = [0.6, 0.6, 0.6];

/** Materials for batches that can share them, by height. */
const shared = new Map<number, { m: T.MeshStandardMaterial; d: T.MeshDepthMaterial }>();

/** Many copies of one thing, each with its own place, colour and state. */
export class Batch {
  readonly mesh: T.InstancedMesh;
  private cap: number;
  private mat: Float32Array; private tint: Float32Array; private anim: Float32Array;
  count = 0;
  constructor(g: T.BufferGeometry, cap = 16, options: { shadow?: boolean; material?: T.MeshStandardMaterial; share?: boolean } = {}) {
    this.cap = cap;
    // Switching material costs far more than drawing a few copies, so things of about the same height share one. The
    // height is only used to squash a thing as it pops up. Never change a shared material.
    const high = Math.max(0.3, g.userData.height || 1), tall = { value: options.share ? Math.ceil(high * 4) / 4 : high };
    const kept = options.share ? shared.get(tall.value) : undefined;
    const m = kept?.m ?? (options.material ?? paperMaterial()).clone();
    if (!kept) {
      weave(m, tall, true);
      m.customProgramCacheKey = () => (m.normalMap ? 'paper' : 'glass');
    }
    const geo = g.clone();
    this.mesh = new T.InstancedMesh(geo, m, cap);
    this.mat = this.mesh.instanceMatrix.array as Float32Array;
    this.tint = new Float32Array(cap * 3); this.anim = new Float32Array(cap * 4);
    this.wire();
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    if (options.shadow !== false) {
      this.mesh.castShadow = true;
      let d = kept?.d;
      if (!d) {
        d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
        weave(d, tall, false);
        d.customProgramCacheKey = () => 'paperdepth';
        if (options.share) shared.set(tall.value, { m, d });
      }
      this.mesh.customDepthMaterial = d;
    }
    this.mesh.receiveShadow = true;
  }
  private wire() {
    const g = this.mesh.geometry;
    const t = new T.InstancedBufferAttribute(this.tint, 3), a = new T.InstancedBufferAttribute(this.anim, 4);
    t.setUsage(T.DynamicDrawUsage); a.setUsage(T.DynamicDrawUsage); this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    g.setAttribute('iTint', t); g.setAttribute('iAnim', a);
  }
  private grow() {
    this.cap *= 2;
    const old = this.mesh.geometry, bigger = (a: Float32Array, k: number) => { const b = new Float32Array(this.cap * k); b.set(a); return b; };
    this.mat = bigger(this.mat, 16); this.tint = bigger(this.tint, 3); this.anim = bigger(this.anim, 4);
    this.mesh.geometry = this.mesh.geometry.clone();
    this.mesh.instanceMatrix = new T.InstancedBufferAttribute(this.mat, 16);
    this.wire();
    old.dispose();
  }
  clear() { this.count = 0; }
  /** Adds one. `yaw` is the way its +x looks on the board, `pitch` lifts its nose and `roll` leans it. */
  push(x: number, y: number, z: number, yaw = 0, tint: readonly number[] = NO_TINT, phase = 0, on = 1, full = 1, pop = 1, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    if (this.count >= this.cap) this.grow();
    const i = this.count++, m = this.mat, o = i * 16;
    const c = Math.cos(yaw), s = -Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // Yaw, then pitch, then roll.
    m[o] = c * cp * sx; m[o + 1] = sp * sx; m[o + 2] = -s * cp * sx; m[o + 3] = 0;
    m[o + 4] = (-c * sp * cr + s * sr) * sy; m[o + 5] = cp * cr * sy; m[o + 6] = (s * sp * cr + c * sr) * sy; m[o + 7] = 0;
    m[o + 8] = (c * sp * sr + s * cr) * sz; m[o + 9] = -cp * sr * sz; m[o + 10] = (-s * sp * sr + c * cr) * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.tint.set(tint as number[], i * 3);
    const a = i * 4; this.anim[a] = phase; this.anim[a + 1] = on; this.anim[a + 2] = full; this.anim[a + 3] = pop;
    return i;
  }
  animate(i: number, phase: number, on?: number, full?: number, pop?: number) {
    const a = i * 4;
    this.anim[a] = phase;
    if (on !== undefined) this.anim[a + 1] = on;
    if (full !== undefined) this.anim[a + 2] = full;
    if (pop !== undefined) this.anim[a + 3] = pop;
  }
  /** Sends this frame's copies to the graphics card. */
  done(only: 'all' | 'anim' = 'all') {
    const g = this.mesh.geometry, send = (a: T.BufferAttribute, k: number) => { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * k); a.needsUpdate = true; };
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    send(g.getAttribute('iAnim') as T.BufferAttribute, 4);
    if (only === 'anim') return;
    send(this.mesh.instanceMatrix, 16); send(g.getAttribute('iTint') as T.BufferAttribute, 3);
  }
  dispose() { this.mesh.geometry.dispose(); if (![...shared.values()].some(s => s.m === this.mesh.material)) (this.mesh.material as T.Material).dispose(); this.mesh.dispose(); }
}
/** Draws a recipe at one level of detail. */
export function fold(f: (p: Paper) => void, detail = 0) { const p = new Paper(detail); f(p); return p.build(); }
