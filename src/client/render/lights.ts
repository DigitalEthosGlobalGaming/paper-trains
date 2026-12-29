/**
 * After dark: lamplight round the stations and buildings, and the trains' headlights. How it's done follows the setting.
 *
 * Low lays flat pools and cones of light on the table. Medium lights whatever is really there, so light climbs walls and
 * follows the slope, however many lamps there are. High and Ultra also give the nearest trains real lamps, whose light
 * throws shadows. Real lamps cost a lot each, so there is a fixed handful, handed to whichever trains are closest.
 */
import * as T from 'three';

export type Tier = 'ultra' | 'high' | 'medium' | 'low';
/** `real` is how many trains get a real lamp, `cast` how many of those throw shadows, `map` how fine their shadows are. */
export const TIERS: Record<Tier, { real: number; cast: number; map: number; full: boolean; flat: boolean }> = {
  ultra: { real: 10, cast: 4, map: 1024, full: true, flat: false },
  high: { real: 6, cast: 2, map: 512, full: false, flat: false },
  medium: { real: 0, cast: 0, map: 0, full: false, flat: false },
  low: { real: 0, cast: 0, map: 0, full: false, flat: true },
};
/** How far a headlight reaches, and how wide it opens, either side of straight ahead. */
const REACH = 9, SPREAD = 0.53, DIP = 0.18;
const MOST = 600;
const FLAT = new T.Color('#ffb257'), LAMP = new T.Color('#ffab55'), HEAD = new T.Color('#ffdc9c');

interface Beam { id: number; x: number; y: number; z: number; dx: number; dy: number; dz: number; yaw: number; pitch: number; off: number; real: number }
interface Slot { spot: T.SpotLight; id: number; w: number }

function picture(w: number, h: number, shade: (u: number, v: number) => number) {
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = Math.round(255 * Math.max(0, Math.min(1, shade((i + 0.5) / w, (j + 0.5) / h))));
    data.set([a, a, a, 255], (j * w + i) * 4);
  }
  const t = new T.DataTexture(data, w, h);
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Each light is a box round all it can reach, and every point of the picture inside it works out what falls there. */
const VERTEX = /* glsl */ `
attribute vec4 aAt, aWay, aCol;
varying vec4 vAt, vWay, vCol;
void main() {
  vAt = aAt; vWay = aWay; vCol = aCol;
  float cone = step(.5, dot(aWay.xyz, aWay.xyz));
  vec3 middle = aAt.xyz + aWay.xyz * aAt.w * .5;
  gl_Position = projectionMatrix * viewMatrix * vec4(middle + position * aAt.w * mix(1., .56, cone), 1.);
}`;
const FRAGMENT = /* glsl */ `
uniform highp sampler2D uDepth; uniform mat4 uInverse; uniform vec2 uPixel, uSize; uniform vec3 uEye; uniform float uHaze;
varying vec4 vAt, vWay, vCol;
vec3 at(vec2 uv) {
  uv = (floor(uv / uPixel - .25) + .5) * uPixel;
  vec4 p = uInverse * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2. - 1., 1.);
  return p.xyz / p.w;
}
/** How much light reaches a spot in the air, before asking which way any surface there faces. */
float reach(vec3 q, bool cone) {
  vec3 to = q - vAt.xyz;
  float d = length(to), r = clamp(1. - d * d / (vAt.w * vAt.w), 0., 1.);
  if (!cone) return r * r;
  return r * sqrt(r) * smoothstep(${Math.cos(SPREAD).toFixed(4)}, ${Math.cos(SPREAD * 0.35).toFixed(4)}, dot(to / max(d, 1e-4), vWay.xyz)) * smoothstep(0., .35, d);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  bool cone = dot(vWay.xyz, vWay.xyz) > .5;
  vec3 p = at(uv);
  float lit = 0.;
  float near = reach(p, cone);
  if (near > 0. && vWay.w > 0.) {
    // The nearer neighbour on each side, so edges don't bend the surface.
    vec3 right = at(uv + vec2(uPixel.x, 0.)) - p, left = p - at(uv - vec2(uPixel.x, 0.));
    vec3 up = at(uv + vec2(0., uPixel.y)) - p, down = p - at(uv - vec2(0., uPixel.y));
    vec3 a = dot(right, right) < dot(left, left) ? right : left, b = dot(up, up) < dot(down, down) ? up : down;
    vec3 n = normalize(cross(a, b));
    if (dot(n, uEye - p) < 0.) n = -n;
    lit = near * smoothstep(-.08, .3, dot(n, normalize(vAt.xyz - p))) * vWay.w;
  }
  // What hangs in the air shows the shape of the light, more so in mist and rain.
  float haze = 0.;
  if (uHaze > 0.) {
    vec3 ray = p - uEye;
    float far = length(ray);
    ray /= far;
    vec3 middle = vAt.xyz + vWay.xyz * vAt.w * .5;
    float radius = vAt.w * (cone ? .56 : .8), mid = dot(middle - uEye, ray), off = dot(middle - uEye, middle - uEye) - mid * mid;
    if (off < radius * radius) {
      float half_ = sqrt(radius * radius - off), t0 = max(0., mid - half_), t1 = min(far, mid + half_);
      if (t1 > t0) {
        float step_ = (t1 - t0) / 12.;
        for (int i = 0; i < 12; i++) haze += reach(uEye + ray * (t0 + (float(i) + .5) * step_), cone);
        haze *= step_ * uHaze * vCol.a;
      }
    }
  }
  gl_FragColor = vec4(vCol.rgb * lit, haze);
}`;

export class Lights {
  readonly group = new T.Group();
  /** Drawn by the lens into a picture of its own, from the depth of everything else. */
  readonly volumes = new T.Scene();
  readonly material: T.ShaderMaterial;
  private geometry = new T.InstancedBufferGeometry();
  private at = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private way = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private col = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private lamps: T.InstancedMesh;
  private cones: T.InstancedMesh;
  private m = new T.Matrix4(); private q = new T.Quaternion(); private e = new T.Euler(); private p = new T.Vector3(); private s = new T.Vector3();
  private n = { volumes: 0, lamps: 0, cones: 0 };
  private slots: Slot[] = [];
  private beams: Beam[] = [];
  private dark = 0;
  tier: Tier = 'high';
  /** Set when the real lamps have changed, so that their shaders can be made ready before it gets dark. */
  cold = false;

  constructor() {
    const mesh = (g: T.BufferGeometry, map: T.Texture, colour: string) => {
      const m = new T.InstancedMesh(g.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, color: colour, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }), MOST);
      m.frustumCulled = false; m.count = 0; m.renderOrder = 3; m.visible = false;
      this.group.add(m);
      return m;
    };
    const round = picture(64, 64, (u, v) => (1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2)) ** 1.6);
    // A cone that leaves the lamp narrow, spreads, and dies away.
    const beam = picture(64, 64, (u, v) => { const half = 0.08 + u * 0.42; return Math.max(0, 1 - (Math.abs(v - 0.5) / half) ** 2) * (1 - u) ** 1.2 * Math.min(1, u * 9); });
    this.lamps = mesh(new T.PlaneGeometry(1, 1), round, '#ffffff');
    this.cones = mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), beam, '#ffe2a8');

    const box = new T.BoxGeometry(2, 2, 2);
    this.geometry.setIndex(box.index);
    this.geometry.setAttribute('position', box.getAttribute('position'));
    for (const [name, a] of [['aAt', this.at], ['aWay', this.way], ['aCol', this.col]] as const) this.geometry.setAttribute(name, a.setUsage(T.DynamicDrawUsage));
    this.material = new T.ShaderMaterial({
      uniforms: { uDepth: { value: null }, uInverse: { value: new T.Matrix4() }, uPixel: { value: new T.Vector2() }, uSize: { value: new T.Vector2() }, uEye: { value: new T.Vector3() }, uHaze: { value: 0 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      // Its far side, so that it still counts with the camera inside it.
      side: T.BackSide, depthTest: false, depthWrite: false, transparent: true,
      // The brightest light wins where they overlap, so a map full of lamps is lit and not washed out.
      blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    });
    const all = new T.Mesh(this.geometry, this.material);
    all.frustumCulled = false;
    this.volumes.add(all);
  }
  /** How many lights want drawing into the picture of light. */
  get count() { return this.n.volumes; }

  set(tier: Tier) {
    if (tier === this.tier && this.slots.length === TIERS[tier].real) return;
    this.tier = tier;
    for (const s of this.slots) { this.group.remove(s.spot, s.spot.target); s.spot.dispose(); }
    const { real, cast, map } = TIERS[tier];
    this.slots = Array.from({ length: real }, (_, i) => {
      const spot = new T.SpotLight(HEAD, 0, REACH, SPREAD, 0.65, 0);
      spot.visible = false;
      if (i < cast) {
        spot.castShadow = true;
        spot.shadow.mapSize.set(map, map);
        spot.shadow.camera.near = 0.45;
        spot.shadow.bias = -0.002; spot.shadow.normalBias = 0.025; spot.shadow.radius = 2;
        spot.shadow.autoUpdate = false; spot.shadow.needsUpdate = true;
      }
      this.group.add(spot, spot.target);
      return { spot, id: 0, w: 0 };
    });
    this.cold = real > 0;
  }
  /** Shows or hides the real lamps, giving back how they were. Shaders differ with them there. */
  show(on: boolean) { const was = this.slots[0]?.spot.visible ?? false; for (const s of this.slots) s.spot.visible = on; return was; }

  begin(night: number) {
    this.dark = night > 0.02 ? night : 0;
    this.n.volumes = this.n.lamps = this.n.cones = 0;
    this.beams.length = 0;
  }
  private volume(x: number, y: number, z: number, reach: number, dx: number, dy: number, dz: number, surface: number, c: T.Color, strength: number, haze: number) {
    if (this.n.volumes >= MOST) return;
    const i = this.n.volumes++;
    this.at.setXYZW(i, x, y, z, reach);
    this.way.setXYZW(i, dx, dy, dz, surface);
    this.col.setXYZW(i, c.r * strength, c.g * strength, c.b * strength, haze);
  }
  private flat(mesh: T.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, long: number, wide: number) {
    mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, -yaw, pitch, 'YZX')), this.s.set(long, 1, wide)));
  }
  /** A lamp at a height, lighting about `wide` squares of ground at `ground`, in a colour of its own if it has one. */
  lamp(x: number, ground: number, z: number, wide: number, height = 0.8, colour?: string, strength = 1) {
    if (!this.dark) return;
    let c = LAMP, flat = FLAT;
    if (colour) { let own = this.colours.get(colour); if (!own) this.colours.set(colour, (own = new T.Color(colour))); c = flat = own; }
    if (TIERS[this.tier].flat) {
      if (this.n.lamps >= MOST) return;
      this.lamps.setColorAt(this.n.lamps, this.shade.copy(flat).multiplyScalar(strength));
      this.flat(this.lamps, this.n.lamps++, x, ground, z, 0, 0, wide, wide);
    } else this.volume(x, ground + height, z, wide * 0.75 + height, 0, 0, 0, 1, c, this.dark * 0.5 * strength, 0.2);
  }
  private colours = new Map<string, T.Color>(); private shade = new T.Color();
  /** A headlight: where its lamp is, which way the engine points, and how steeply it's climbing. */
  beam(id: number, x: number, y: number, z: number, yaw: number, pitch: number) {
    if (!this.dark) return;
    if (TIERS[this.tier].flat) { if (this.n.cones < MOST) this.flat(this.cones, this.n.cones++, x + Math.cos(yaw) * 0.05, y - 0.25, z + Math.sin(yaw) * 0.05, yaw, pitch, 4.6, 2.4); return; }
    const a = pitch - DIP, c = Math.cos(a);
    this.beams.push({ id, x, y, z, dx: Math.cos(yaw) * c, dy: Math.sin(a), dz: Math.sin(yaw) * c, yaw, pitch, off: 0, real: 0 });
  }

  /** Hands the real lamps to the nearest trains, fading rather than jumping as they change hands. */
  private share(dt: number, cx: number, cz: number, distance: number) {
    const { cast, real } = TIERS[this.tier], held = new Set(this.slots.filter(s => s.id).map(s => s.id));
    // Too far off to tell a real lamp from a cheap one.
    const reach = distance < 100 ? 18 + distance * 0.6 : 0;
    for (const b of this.beams) b.off = Math.hypot(b.x - cx, b.z - cz) - (held.has(b.id) ? 3 : 0);
    const near = this.beams.filter(b => b.off < reach).sort((a, b) => a.off - b.off), by = new Map(this.beams.map(b => [b.id, b]));
    for (const [from, to] of [[0, cast], [cast, real]]) {
      const group = this.slots.slice(from, to), wanted = near.slice(from, to), ids = new Set(wanted.map(b => b.id));
      for (const s of group) {
        if (!s.id) continue;
        s.w = !by.has(s.id) ? 0 : Math.max(0, Math.min(1, s.w + (ids.has(s.id) ? dt : -dt) * 3));
        if (!s.w && !ids.has(s.id)) s.id = 0;
      }
      for (const b of wanted) {
        if (group.some(s => s.id === b.id)) continue;
        const free = group.find(s => !s.id);
        if (free) { free.id = b.id; free.w = 0.02; }
      }
    }
    for (const s of this.slots) {
      const b = s.id ? by.get(s.id) : undefined, spot = s.spot;
      spot.visible = this.dark > 0;
      spot.intensity = b ? s.w * this.dark * 6.5 : 0;
      if (spot.castShadow) {
        // From far off their shadows are too small to see, and drawing them isn't free.
        spot.shadow.intensity = Math.max(0, Math.min(1, (65 - distance) / 15));
        spot.shadow.autoUpdate = !!b && this.dark > 0 && distance < 65;
      }
      if (!b) continue;
      b.real = Math.min(1, b.real + s.w);
      // A touch above the lamp, so that the ground ahead catches it and what stands there throws a long shadow.
      spot.position.set(b.x, b.y + 0.22, b.z);
      spot.target.position.set(b.x + b.dx * 4, b.y + 0.22 + (b.dy - 0.03) * 4, b.z + b.dz * 4);
    }
  }

  end(dt: number, cx: number, cz: number, distance: number) {
    if (this.slots.length) { if (this.dark) this.share(dt, cx, cz, distance); else for (const s of this.slots) { s.spot.visible = false; s.id = 0; s.w = 0; } }
    for (const b of this.beams) this.volume(b.x, b.y, b.z, REACH, b.dx, b.dy, b.dz, 1 - b.real, HEAD, this.dark * 2, 1.2);
    for (const a of [this.at, this.way, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n.volumes * 4); a.needsUpdate = true; }
    this.geometry.instanceCount = this.n.volumes;
    for (const [m, n] of [[this.lamps, this.n.lamps], [this.cones, this.n.cones]] as const) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    (this.lamps.material as T.MeshBasicMaterial).opacity = this.dark * 0.55;
    (this.cones.material as T.MeshBasicMaterial).opacity = this.dark * 0.9;
  }
  dispose() { for (const s of this.slots) s.spot.dispose(); }
}
