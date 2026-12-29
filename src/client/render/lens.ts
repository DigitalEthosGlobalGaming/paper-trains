import * as T from 'three';
import type { Lights } from './lights.ts';
import { ON_MAP, openMap } from './map.ts';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const BLUR = /* glsl */ `
uniform sampler2D uImage; uniform vec2 uStep; varying vec2 vUv;
void main() {
  vec4 c = texture2D(uImage, vUv) * .227;
  c += (texture2D(uImage, vUv + uStep * 1.38) + texture2D(uImage, vUv - uStep * 1.38)) * .316;
  c += (texture2D(uImage, vUv + uStep * 3.23) + texture2D(uImage, vUv - uStep * 3.23)) * .0703;
  gl_FragColor = min(c, vec4(4.));
}`;
/** How much of each point is shut in by what's around it, worked out from depth alone. Red is light left. */
const SHUT = /* glsl */ `
// Depth needs every bit it has, and samplers give fewer unless asked.
uniform highp sampler2D uDepth; uniform mat4 uProjection, uInverse; uniform vec2 uPixel; uniform int uTaps; varying vec2 vUv;
const float RADIUS = .9;
vec3 at(vec2 uv) {
  // Exactly on a pixel of the depth picture. This half size picture asks right on the line between two, and
  // without the nudge rounding picks either one in turn, which stripes the ground.
  uv = (floor(uv / uPixel - .25) + .5) * uPixel;
  vec4 p = uInverse * vec4(vec3(uv, texture2D(uDepth, uv).r) * 2. - 1., 1.);
  return p.xyz / p.w;
}
void main() {
  vec3 p = at(vUv);
  if (texture2D(uDepth, vUv).r >= 1.) { gl_FragColor = vec4(1., -p.z, 0., 1.); return; }
  // The nearer neighbour on each side, so edges don't bend the surface.
  vec3 right = at(vUv + vec2(uPixel.x, 0.)) - p, left = p - at(vUv - vec2(uPixel.x, 0.));
  vec3 up = at(vUv + vec2(0., uPixel.y)) - p, down = p - at(vUv - vec2(0., uPixel.y));
  vec3 n = normalize(cross(abs(right.z) < abs(left.z) ? right : left, abs(up.z) < abs(down.z) ? up : down));
  vec2 reach = vec2(uProjection[0][0], uProjection[1][1]) * RADIUS * .5 / -p.z;
  float turn = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .0058)))) * 6.283;
  float shut = 0.;
  for (int i = 0; i < 24; i++) {
    if (i >= uTaps) break;
    float a = float(i) * 2.399 + turn;
    vec3 v = at(vUv + vec2(cos(a), sin(a)) * reach * ((float(i) + .5) / float(uTaps))) - p;
    float d = max(length(v), 1e-4);
    shut += max(0., dot(n, v / d) - .12) * (1. - smoothstep(RADIUS * .7, RADIUS * 1.6, d));
  }
  gl_FragColor = vec4(1. - clamp(shut / float(uTaps) * 2.2, 0., .6), -p.z, 0., 1.);
}`;
const FINAL = /* glsl */ `${ON_MAP}
uniform sampler2D uSharp, uSoft, uShut; uniform float uBlur, uLens, uGrade, uAo, uEdge; uniform vec2 uPixel;
uniform sampler2D uLit, uBloom; uniform float uHasLit, uHasBloom;
uniform highp sampler2D uDepth; uniform mat4 uToWorld; uniform float uCloud, uWet, uMist; uniform vec3 uMistColour, uEye; uniform vec2 uDrift; uniform int uLayers;
varying vec2 vUv;
float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }
/** How high the mist stands. */
const float DEEP = 1.9;
/** Mist at a spot in the air: banks of different heights, thick low down and ragged on top. */
float misty(vec3 q) {
  vec2 m = q.xz * .075 - uDrift * 1.8;
  float n = wave(m) * .65 + wave(m * 2.3 + 11.) * .35;
  float top = .25 + DEEP * .75 * smoothstep(.4, .72, n);
  return (.12 + .88 * smoothstep(.42, .6, n)) * (1. - smoothstep(top * .55, top, q.y));
}
/**
 * Walks the line of sight down through the layer the mist lies in, so that tall things stand out of it, and banks pass
 * in front of one another as the camera moves. Higher parts are lit, which gives the banks their shape.
 */
vec3 mist(vec3 c, vec3 p) {
  if (p.y >= DEEP) return c;
  vec3 ray = p - uEye;
  float from = clamp((DEEP - uEye.y) / min(ray.y, -.001), 0., 1.);
  float step = length(ray) * (1. - from) / float(uLayers), through = 1.;
  vec3 seen = vec3(0.);
  for (int i = 0; i < 10; i++) {
    if (i >= uLayers) break;
    vec3 q = uEye + ray * mix(from, 1., (float(i) + .5) / float(uLayers));
    float a = 1. - exp(-misty(q) * min(step, 1.4) * .28 * uMist);
    seen += through * a * uMistColour * (.82 + .3 * clamp(q.y / DEEP, 0., 1.));
    through *= 1. - a;
  }
  return c * through + seen;
}
/** What the weather does to whatever is on the map: cloud shadow, rain that has soaked in, and banks of mist. */
vec3 outside(vec3 c) {
  float d = texture2D(uDepth, vUv).r;
  if (d >= 1.) return c;
  vec4 h = uToWorld * vec4(vec3(vUv, d) * 2. - 1., 1.);
  vec3 p = h.xyz / h.w;
  if (p.y < -.4 || onMap(p.xz) < .5) return c;
  vec2 q = p.xz * .055 - uDrift;
  c *= 1. - smoothstep(.5, .72, wave(q) * .65 + wave(q * 2.3 + 7.) * .35) * uCloud * vec3(.42, .37, .28);
  // Damp comes up in blots that join up, and dries back the same way.
  float blot = wave(p.xz * .55) * .6 + wave(p.xz * 1.9 + 3.) * .4, from = 1. - uWet * 1.3;
  if (uWet > 0.) c *= 1. - smoothstep(from, from + .22, blot) * min(1., uWet * 3.) * vec3(.17, .15, .11);
  if (uMist > 0.) c = mist(c, p);
  return c;
}
/** Smooths the grain out of the shading without letting it cross from one thing to another. */
float shade() {
  float here = texture2D(uShut, vUv).g, sum = 0., total = 0.;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 s = texture2D(uShut, vUv + vec2(x, y) * uPixel * 2.5).rg;
      float w = exp(-abs(s.g - here) * 3.);
      sum += s.r * w;
      total += w;
    }
  return sum / total;
}
void main() {
  vec3 sharp = texture2D(uSharp, vUv).rgb, soft = texture2D(uSoft, vUv).rgb;
  float off = smoothstep(.32, .64, abs(vUv.y - .47)) * uBlur;
  // A hint of a miniature: the board stays in focus, and only the far corners and edges go soft.
  if (uEdge > 0.) {
    float rim = smoothstep(.4, .7, length((vUv - vec2(.5, .48)) * vec2(.92, 1.25)));
    off = max(off, rim * uEdge * .6);
  }
  vec3 c = mix(sharp, soft, off);
  // Lamplight brings up the colour of whatever it falls on, and hangs a little in the air.
  if (uHasLit > 0.) { vec4 l = texture2D(uLit, vUv); c += l.rgb / (1. + l.rgb * .8) * (c * 3.2 + .009) + vec3(1., .8, .52) * l.a; }
  if (uAo > 0.) c *= mix(shade(), 1., off);
  if (uCloud > 0. || uWet > 0. || uMist > 0.) c = outside(c);
  // glow around anything bright
  if (uHasBloom > 0.) c += texture2D(uBloom, vUv).rgb * .5;
  else if (uLens > 0.) c += max(soft - .8, 0.) * vec3(.55, .6, .65);
  float light = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(light), c, 1.02);
  if (uGrade > 0.) {
    // Cool shadows, warm light and a little more punch.
    c *= mix(vec3(.95, .98, 1.06), vec3(1.05, 1.01, .95), smoothstep(.05, .6, light));
    c = max(mix(vec3(light), c, 1.08), 0.);
    c = pow(c / .18, vec3(1.07)) * .18;
    // A soft shoulder for the brightest parts. All three colours are scaled alike, so cyan stays cyan.
    float most = max(c.r, max(c.g, c.b));
    if (most > .75) c *= (.75 + .35 * (1. - exp(-(most - .75) / .35))) / most;
  }
  if (uLens > 0.) {
    vec2 v = (vUv - .5) * vec2(1., .9);
    c *= 1. - smoothstep(.12, .62, dot(v, v)) * .6;      // darker corners
  }
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

/** Only what is brighter than paper in daylight goes on to glow. */
const BRIGHT = /* glsl */ `
uniform sampler2D uImage, uLit; uniform vec2 uStep; uniform float uHasLit; varying vec2 vUv;
vec3 one(vec2 uv) { vec3 c = texture2D(uImage, uv).rgb; float most = max(c.r, max(c.g, c.b)); return c * max(0., most - .72) / max(most, 1e-4); }
void main() {
  vec3 c = one(vUv + uStep) + one(vUv - uStep) + one(vUv + uStep * vec2(1., -1.)) + one(vUv + uStep * vec2(-1., 1.));
  gl_FragColor = vec4(min(c * .25, vec3(3.)), 1.);
}`;
/** Nine points in a tent, which keeps halos round however far they're spread. */
const SPREAD = /* glsl */ `
uniform sampler2D uImage; uniform vec2 uStep; uniform float uWeight; varying vec2 vUv;
void main() {
  vec3 c = texture2D(uImage, vUv).rgb * 4.;
  c += (texture2D(uImage, vUv + vec2(uStep.x, 0.)).rgb + texture2D(uImage, vUv - vec2(uStep.x, 0.)).rgb + texture2D(uImage, vUv + vec2(0., uStep.y)).rgb + texture2D(uImage, vUv - vec2(0., uStep.y)).rgb) * 2.;
  c += texture2D(uImage, vUv + uStep).rgb + texture2D(uImage, vUv - uStep).rgb + texture2D(uImage, vUv + uStep * vec2(1., -1.)).rgb + texture2D(uImage, vUv + uStep * vec2(-1., 1.)).rgb;
  gl_FragColor = vec4(c / 16. * uWeight, 1.);
}`;

export interface Finish {
  /** Blur, glow and darker corners. */
  lens: boolean;
  /** Colour grading and tone mapping. */
  grade: boolean;
  /** Shading where things meet. */
  ao: boolean;
  /** Soft all round the edges, like a close up photo of something tiny. */
  miniature: boolean;
}

/**
 * Everything done to the picture after it's drawn. Chiefly it makes the scene look like a photo of a tabletop:
 * sharp across the board, a little soft at the very top and bottom.
 */
export class Lens {
  private image = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1, T.FloatType),
  });
  private small = [0, 1].map(
    () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }),
  );
  private shut = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  /** The light falling from lamps, and the halos round bright things, each size half the one before. */
  private lit = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  private halo = [0, 1, 2, 3, 4].map(() => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }));
  private bright = quad(BRIGHT, { uImage: { value: null }, uLit: { value: null }, uHasLit: { value: 0 }, uStep: { value: new T.Vector2() } });
  private spread = quad(SPREAD, { uImage: { value: null }, uWeight: { value: 1 }, uStep: { value: new T.Vector2() } });
  lights?: Lights;
  /** How much hangs in the air for lamplight to show on. */
  haze = 0;
  /** Whether lamplight and shading are worked out for every pixel rather than every other one. */
  sharp = false; fine = false;
  bloom = false;
  private at = [1, 1];
  private blur = quad(BLUR, { uImage: { value: null }, uStep: { value: new T.Vector2() } });
  private shading = quad(SHUT, {
    uDepth: { value: this.image.depthTexture },
    uProjection: { value: new T.Matrix4() },
    uInverse: { value: new T.Matrix4() },
    uPixel: { value: new T.Vector2() },
    uTaps: { value: 12 },
  });
  private final = quad(FINAL, {
    uSharp: { value: this.image.texture },
    uSoft: { value: this.small[0].texture },
    uShut: { value: this.shut.texture },
    uBlur: { value: 1 },
    uEdge: { value: 0 },
    uLens: { value: 1 },
    uGrade: { value: 1 },
    uAo: { value: 0 },
    uLit: { value: this.lit.texture },
    uBloom: { value: this.halo[0].texture },
    uHasLit: { value: 0 },
    uHasBloom: { value: 0 },
    uDepth: { value: this.image.depthTexture },
    uToWorld: { value: new T.Matrix4() },
    uCloud: { value: 0 },
    uWet: { value: 0 },
    uMist: { value: 0 },
    uMistColour: { value: new T.Color() },
    uEye: { value: new T.Vector3() },
    uLayers: { value: 10 },
    uMap: { value: openMap },
    uDrift: { value: new T.Vector2() },
    uPixel: { value: new T.Vector2() },
  });

  resize(w: number, h: number) {
    this.image.setSize(w, h);
    for (const t of this.small) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.at = [w, h];
    this.halo.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
    uniforms(this.shading).uPixel.value.set(1 / w, 1 / h);
    uniforms(this.final).uPixel.value.set(1 / w, 1 / h);
  }
  /** How strong cloud shadows are, and how far the clouds have drifted. */
  readonly clouds = { strength: 0, drift: new T.Vector2() };
  /** How damp the map is, from 0 to 1. */
  wet = 0;
  readonly mist = { amount: 0, colour: new T.Color(), layers: 10 };
  /** How many places round each point are looked at for shading. */
  taps = 12;
  /** `blur` is how out of focus the top and bottom are, 0 to 1. */
  render(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, blur: number, finish: Finish) {
    const last = uniforms(this.final);
    last.uBlur.value = finish.lens ? blur : 0;
    last.uLens.value = Number(finish.lens);
    last.uGrade.value = Number(finish.grade);
    last.uAo.value = Number(finish.ao);
    last.uEdge.value = Number(finish.miniature);
    const [w, h] = this.at, shut = this.fine ? 0 : 1, part = this.sharp ? 0 : 1;
    this.size(this.shut, w >> shut, h >> shut);
    this.size(this.lit, w >> part, h >> part);
    r.setRenderTarget(this.image);
    r.render(scene, camera);
    last.uCloud.value = this.clouds.strength;
    last.uWet.value = this.wet;
    last.uMist.value = this.mist.amount;
    last.uMistColour.value.copy(this.mist.colour);
    last.uLayers.value = this.mist.layers;
    last.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    last.uDrift.value.copy(this.clouds.drift);
    last.uToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    if (finish.ao) {
      const u = uniforms(this.shading);
      u.uTaps.value = this.taps;
      u.uProjection.value.copy(camera.projectionMatrix);
      u.uInverse.value.copy(camera.projectionMatrixInverse);
      r.setRenderTarget(this.shut);
      this.shading.render(r);
    }
    const lamps = this.lights, lit = !!lamps?.count;
    last.uHasLit.value = Number(lit);
    if (lit) {
      const u = lamps.material.uniforms;
      u.uDepth.value = this.image.depthTexture;
      u.uInverse.value.copy(last.uToWorld.value);
      u.uEye.value.copy(last.uEye.value);
      u.uPixel.value.set(1 / w, 1 / h);
      u.uSize.value.set(this.lit.width, this.lit.height);
      u.uHaze.value = this.haze;
      r.setRenderTarget(this.lit);
      const colour = r.getClearColor(this.was), alpha = r.getClearAlpha();
      r.setClearColor(0x000000, 0); r.clear(); r.render(lamps.volumes, camera); r.setClearColor(colour, alpha);
    }
    // Halos only show up against the dark.
    last.uHasBloom.value = Number(this.bloom && finish.lens);
    if (this.bloom && finish.lens) this.halos(r);
    if (finish.lens || finish.miniature) {
      const [a, b] = this.small;
      this.pass(r, this.image, a, 1.6, 0);
      this.pass(r, a, b, 0, 1.6);
      this.pass(r, b, a, 1, 1);
    }
    r.setRenderTarget(null);
    this.final.render(r);
  }
  private was = new T.Color();
  private size(t: T.WebGLRenderTarget, w: number, h: number) { w = Math.max(1, w); h = Math.max(1, h); if (t.width !== w || t.height !== h) t.setSize(w, h); }
  /** Points the renderer where the scene is drawn, for making its shaders. */
  aim(r: T.WebGLRenderer) { r.setRenderTarget(this.image); }
  /** Takes what's bright, halves it again and again, then adds each size back onto the one above. */
  private halos(r: T.WebGLRenderer) {
    const b = uniforms(this.bright), s = uniforms(this.spread), l = this.halo;
    b.uImage.value = this.image.texture;
    b.uStep.value.set(0.5 / l[0].width, 0.5 / l[0].height);
    r.setRenderTarget(l[0]);
    this.bright.render(r);
    const step = (from: T.WebGLRenderTarget, to: T.WebGLRenderTarget, weight: number) => {
      s.uImage.value = from.texture; s.uWeight.value = weight; s.uStep.value.set(1 / from.width, 1 / from.height);
      r.setRenderTarget(to);
      this.spread.render(r);
    };
    for (let i = 1; i < l.length; i++) step(l[i - 1], l[i], 1);
    const clear = r.autoClear;
    r.autoClear = false;
    this.spread.material.blending = T.AdditiveBlending;
    for (let i = l.length - 1; i > 0; i--) step(l[i], l[i - 1], 0.75);
    this.spread.material.blending = T.NormalBlending;
    r.autoClear = clear;
  }
  private pass(r: T.WebGLRenderer, from: T.WebGLRenderTarget, to: T.WebGLRenderTarget, x: number, y: number) {
    const u = uniforms(this.blur);
    u.uImage.value = from.texture;
    u.uStep.value.set(x / to.width, y / to.height);
    r.setRenderTarget(to);
    this.blur.render(r);
  }
}
const uniforms = (q: FullScreenQuad) => (q.material as T.ShaderMaterial).uniforms;
const quad = (fragmentShader: string, uniforms: Record<string, T.IUniform>) =>
  new FullScreenQuad(
    new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false }),
  );
