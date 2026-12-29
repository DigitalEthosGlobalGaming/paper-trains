import * as T from 'three';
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
uniform highp sampler2D uDepth; uniform mat4 uProjection, uInverse; uniform vec2 uPixel; varying vec2 vUv;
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
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.399 + turn;
    vec3 v = at(vUv + vec2(cos(a), sin(a)) * reach * ((float(i) + .5) / 12.)) - p;
    float d = max(length(v), 1e-4);
    shut += max(0., dot(n, v / d) - .12) * (1. - smoothstep(RADIUS * .7, RADIUS * 1.6, d));
  }
  gl_FragColor = vec4(1. - clamp(shut / 12. * 2.2, 0., .6), -p.z, 0., 1.);
}`;
const FINAL = /* glsl */ `
uniform sampler2D uSharp, uSoft, uShut; uniform float uBlur, uLens, uGrade, uAo, uEdge; uniform vec2 uPixel;
uniform highp sampler2D uDepth; uniform mat4 uToWorld; uniform float uCloud; uniform vec2 uDrift;
varying vec2 vUv;
float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }
/** How far under a cloud this bit of the table is. */
float clouded() {
  float d = texture2D(uDepth, vUv).r;
  if (d >= 1.) return 0.;
  vec4 p = uToWorld * vec4(vec3(vUv, d) * 2. - 1., 1.);
  vec2 q = p.xz / p.w * .055 - uDrift;
  return smoothstep(.5, .72, wave(q) * .65 + wave(q * 2.3 + 7.) * .35);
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
  if (uAo > 0.) c *= mix(shade(), 1., off);
  if (uCloud > 0.) c *= 1. - clouded() * uCloud * vec3(.42, .37, .28);
  if (uLens > 0.) c += max(soft - .8, 0.) * vec3(.55, .6, .65);       // glow around anything bright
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
  private blur = quad(BLUR, { uImage: { value: null }, uStep: { value: new T.Vector2() } });
  private shading = quad(SHUT, {
    uDepth: { value: this.image.depthTexture },
    uProjection: { value: new T.Matrix4() },
    uInverse: { value: new T.Matrix4() },
    uPixel: { value: new T.Vector2() },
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
    uDepth: { value: this.image.depthTexture },
    uToWorld: { value: new T.Matrix4() },
    uCloud: { value: 0 },
    uDrift: { value: new T.Vector2() },
    uPixel: { value: new T.Vector2() },
  });

  resize(w: number, h: number) {
    this.image.setSize(w, h);
    for (const t of this.small) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.shut.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
    uniforms(this.shading).uPixel.value.set(1 / w, 1 / h);
    uniforms(this.final).uPixel.value.set(1 / w, 1 / h);
  }
  /** How strong cloud shadows are, and how far the clouds have drifted. */
  readonly clouds = { strength: 0, drift: new T.Vector2() };
  /** `blur` is how out of focus the top and bottom are, 0 to 1. */
  render(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, blur: number, finish: Finish) {
    const last = uniforms(this.final);
    last.uBlur.value = finish.lens ? blur : 0;
    last.uLens.value = Number(finish.lens);
    last.uGrade.value = Number(finish.grade);
    last.uAo.value = Number(finish.ao);
    last.uEdge.value = Number(finish.miniature);
    r.setRenderTarget(this.image);
    r.render(scene, camera);
    last.uCloud.value = this.clouds.strength;
    last.uDrift.value.copy(this.clouds.drift);
    last.uToWorld.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    if (finish.ao) {
      const u = uniforms(this.shading);
      u.uProjection.value.copy(camera.projectionMatrix);
      u.uInverse.value.copy(camera.projectionMatrixInverse);
      r.setRenderTarget(this.shut);
      this.shading.render(r);
    }
    if (finish.lens || finish.miniature) {
      const [a, b] = this.small;
      this.pass(r, this.image, a, 1.6, 0);
      this.pass(r, a, b, 0, 1.6);
      this.pass(r, b, a, 1, 1);
    }
    r.setRenderTarget(null);
    this.final.render(r);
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
