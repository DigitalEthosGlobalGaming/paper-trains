/** Rain and the splashes it makes, kept over the sheets that are face up. */
import * as T from 'three';
import { ON_MAP, openMap } from './map.ts';

const HEIGHT = 7;
const rgb = (c: string) => `vec3(${new T.Color(c).toArray().map(v => v.toFixed(3)).join(', ')})`;
function seeds(count: number) {
  let x = 7;
  const next = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: count }, () => [next(), next(), next()]);
}
const uniforms = () => ({ uCentre: { value: new T.Vector3() }, uBox: { value: 40 }, uTime: { value: 0 }, uDrift: { value: new T.Vector2() }, uWind: { value: new T.Vector2() }, uAmount: { value: 0 }, uLight: { value: 1 }, uMap: { value: openMap } });
const HEAD = `uniform vec3 uCentre; uniform float uBox, uTime; uniform vec2 uWind, uDrift; varying float vShow; ${ON_MAP}
  // Things stay where they are on the table as the camera moves, wrapping round the edges of the box. The box mustn't
  // change size, or everything in it would jump somewhere else.
  vec2 spread(vec2 seed, vec2 drift) { return mod(seed * uBox + drift - uCentre.xz, uBox) - uBox * .5 + uCentre.xz; }`;
const END = `uniform float uAmount, uLight; varying float vShow;`;
function material(vertex: string, fragment: string) {
  const u = uniforms();
  return { u, m: new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `${HEAD}\n${vertex}`, fragmentShader: `${END}\n${fragment}` }) };
}
function drops(count: number, colour: string, fall: number, long: number) {
  const seed = new Float32Array(count * 6), end = new Float32Array(count * 2);
  seeds(count).forEach((s, i) => { for (let e = 0; e < 2; e++) { seed.set(s, (i * 2 + e) * 3); end[i * 2 + e] = e; } });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(seed, 3));
  g.setAttribute('aEnd', new T.BufferAttribute(end, 1));
  const { u, m } = material(`attribute float aEnd;
    void main() {
      float h = mod(position.y * ${HEIGHT}. - uTime * ${fall.toFixed(1)} * (.85 + position.x * .3), ${HEIGHT}.);
      vec2 at = spread(position.xz, uDrift);
      vShow = onMap(at);
      vec3 p = vec3(at.x, h, at.y) + vec3(uWind.x, ${(-fall * 0.5).toFixed(2)}, uWind.y) * aEnd * ${long.toFixed(3)};
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    }`, `void main() { if (vShow < .5) discard; gl_FragColor = vec4(${rgb(colour)} * uLight, uAmount);
      #include <colorspace_fragment>
    }`);
  const o = new T.LineSegments(g, m);
  o.frustumCulled = false; o.visible = false; o.renderOrder = 8;
  return { o, u };
}
/** Little rings that open and fade where drops land. */
function splashes(count: number) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1]), 3));
  g.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(seeds(count).flat()), 3));
  g.instanceCount = count;
  const { u, m } = material(`attribute vec3 aSeed; varying vec2 vAt; varying float vLife;
    void main() {
      float t = uTime * 1.7 + aSeed.z, turn = floor(t);
      vLife = fract(t);
      // Each one lands somewhere new every time round.
      vec2 at = spread(fract(aSeed.xy + turn * vec2(.618, .414)), vec2(0.));
      vShow = onMap(at);
      vAt = position.xz;
      float r = .03 + vLife * .1;
      gl_Position = projectionMatrix * viewMatrix * vec4(at.x + position.x * r, .045, at.y + position.z * r, 1.);
    }`, `varying vec2 vAt; varying float vLife; void main() { float d = length(vAt); if (vShow < .5 || d > 1. || d < .62) discard; gl_FragColor = vec4(${rgb('#e6eef6')} * uLight, uAmount * (1. - vLife));
      #include <colorspace_fragment>
    }`);
  const o = new T.Mesh(g, m);
  o.frustumCulled = false; o.visible = false; o.renderOrder = 7;
  return { o, u };
}
/** Each shower covers twice the width of the one before, with longer drops, for seeing from further off. */
const WIDTHS = [32, 64, 128, 256, 512], SPLASHED = 72;
export class Fall {
  readonly group = new T.Group();
  private showers = WIDTHS.map((w, i) => ({ ...drops(1600, '#cfe0f2', 11, 0.05 * 1.6 ** i), wide: w }));
  private rings = splashes(520);
  private t = 0;
  private drift = new T.Vector2();
  constructor() { this.group.add(...this.showers.map(s => s.o), this.rings.o); }
  /** Fewer drops and no splashes, for slower computers. */
  set light(v: boolean) { this.few = v; for (const s of this.showers) s.o.geometry.setDrawRange(0, v ? 1200 : Infinity); }
  private few = false;
  update(dt: number, cx: number, cz: number, distance: number, rain: number, wind: { x: number; z: number }, night: number) {
    this.t = (this.t + dt) % 3600;
    // Added up as it goes, since the wind changes. It wraps where every box does.
    this.drift.set((this.drift.x + wind.x * dt * 2.5) % WIDTHS[4], (this.drift.y + wind.z * dt * 2.5) % WIDTHS[4]);
    // The shower about as wide as the view shows, fading into the next as the camera pulls back.
    const level = Math.max(0, Math.min(WIDTHS.length - 1, Math.log2((distance * 2.2) / WIDTHS[0])));
    const set = (s: { o: T.Object3D; u: ReturnType<typeof uniforms> }, amount: number, wide: number) => {
      s.o.visible = amount > 0.01;
      const u = s.u;
      u.uCentre.value.set(cx, 0, cz); u.uBox.value = wide; u.uTime.value = this.t; u.uDrift.value.copy(this.drift);
      u.uWind.value.set(wind.x, wind.z); u.uAmount.value = amount; u.uLight.value = 1 - night * 0.45;
    };
    this.showers.forEach((s, i) => set(s, rain * 0.5 * Math.max(0, 1 - Math.abs(level - i)), s.wide));
    // Too small to see from far off.
    set(this.rings, rain * (this.few ? 0 : 0.3) * Math.max(0, Math.min(1, (70 - distance) / 25)), SPLASHED);
  }
}
