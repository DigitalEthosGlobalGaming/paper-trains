/**
 * The painted paper: little plants and litter that lie about the map, the puffs, splashes and leaves that fly, and the
 * sheets of coloured paper the ground is made of. The pictures are in public/textures.
 */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';
import { assetUrl, breeze, maps, paperMaterial } from './paper.ts';

// ---- The sheet of cut-outs: eight across and six down.
const ACROSS = 8, DOWN = 6;
export const PIC = { grass: 0, flower: 6, fern: 12, reed: 14, clover: 16, leaves: 20, dirt: 24, pebbles: 28, puff: 32, splash: 36, leaf: 39 } as const;
let sheet: T.Texture | undefined;
function cutouts() {
  if (sheet) return sheet;
  sheet = new T.TextureLoader().load(assetUrl('textures/scatter.webp'));
  sheet.flipY = false; sheet.colorSpace = T.SRGBColorSpace; sheet.anisotropy = 4;
  return sheet;
}
/** Which way the camera is turned, so that standing cut-outs can face it. */
export const camYaw = { value: 0 };

function square(cell: number, stand: boolean) {
  const g = new T.PlaneGeometry(1, 1);
  if (stand) g.translate(0, 0.5 - 2 / 128, 0); else g.rotateX(-Math.PI / 2);
  const x = (cell % ACROSS) / ACROSS, y = Math.floor(cell / ACROSS) / DOWN, w = 1 / ACROSS, h = 1 / DOWN;
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array([x, y, x + w, y, x, y + h, x + w, y + h]), 2));
  return g;
}
let standing: T.MeshLambertMaterial | undefined, lying: T.MeshLambertMaterial | undefined;
/** A cut-out stood on its edge. It turns to face the camera, leans back a little, and bends in the wind. */
export function upright(cell: number): [T.BufferGeometry, T.Material] {
  if (!standing) {
    standing = new T.MeshLambertMaterial({ map: cutouts(), alphaTest: 0.5, side: T.DoubleSide });
    standing.onBeforeCompile = s => {
      s.uniforms.uBreeze = breeze; s.uniforms.uYaw = camYaw;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uBreeze; uniform float uYaw;').replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec2 at = instanceMatrix[3].xz;
    float flip = fract(at.x * 7.31 + at.y * 3.17) > .5 ? -1. : 1.;
    vec2 right = vec2(cos(uYaw), -sin(uYaw)), back = -vec2(sin(uYaw), cos(uYaw));
    float push = .6 + .4 * sin(uBreeze.z * 1.7 - dot(at, vec2(.55, .4)) + at.x * .31) + .15 * sin(uBreeze.z * 4.3 + at.x * 1.9 + at.y * 2.3);
    vec2 flat_ = right * position.x * flip + back * position.y * .45 + uBreeze.xy * push * position.y * position.y * .3;
    transformed = vec3(flat_.x, position.y * .89, flat_.y);
  }`);
      // Lit like the ground it stands on, whichever way it's turned.
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal;');
    };
    standing.customProgramCacheKey = () => 'upright';
  }
  return [square(cell, true), standing];
}
/** A cut-out lying on the table. */
export function flat(cell: number): [T.BufferGeometry, T.Material] {
  lying ??= new T.MeshLambertMaterial({ map: cutouts(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  return [square(cell, false), lying];
}

// ---- Cut-outs that fly, always face on.
const MOST = 700;
export class Flecks {
  readonly mesh: T.Mesh;
  private g = new T.InstancedBufferGeometry();
  private at = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private how = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private light = { value: new T.Color(1, 1, 1) };
  private n = 0;
  constructor() {
    this.g.setAttribute('position', new T.BufferAttribute(new Float32Array([-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0]), 3));
    this.g.setIndex([0, 2, 1, 2, 3, 1]);
    this.g.setAttribute('aAt', this.at.setUsage(T.DynamicDrawUsage));
    this.g.setAttribute('aHow', this.how.setUsage(T.DynamicDrawUsage));
    const m = new T.ShaderMaterial({
      uniforms: { uSheet: { value: cutouts() }, uLight: this.light },
      vertexShader: `attribute vec4 aAt, aHow; varying vec2 vUv; varying float vShade;
        void main() {
          float cell = aHow.x, c = cos(aHow.y), s = sin(aHow.y);
          vUv = (vec2(mod(cell, ${ACROSS}.), floor(cell / ${ACROSS}.)) + vec2(position.x + .5, .5 - position.y)) / vec2(${ACROSS}., ${DOWN}.);
          vShade = aHow.z;
          vec4 v = viewMatrix * vec4(aAt.xyz, 1.);
          v.xy += mat2(c, s, -s, c) * position.xy * aAt.w;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `uniform sampler2D uSheet; uniform vec3 uLight; varying vec2 vUv; varying float vShade;
        void main() {
          vec4 t = texture2D(uSheet, vUv);
          if (t.a < .5) discard;
          gl_FragColor = vec4(t.rgb * uLight * vShade, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.Mesh(this.g, m);
    this.mesh.frustumCulled = false;
  }
  daylight(night: number) { this.light.value.setRGB(0.92 - night * 0.62, 0.92 - night * 0.58, 0.92 - night * 0.42); }
  clear() { this.n = 0; }
  push(x: number, y: number, z: number, size: number, cell: number, turn = 0, shade = 1) {
    if (this.n >= MOST) return;
    this.at.setXYZW(this.n, x, y, z, size);
    this.how.setXYZW(this.n, cell, turn, shade, 0);
    this.n++;
  }
  done() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; this.at.needsUpdate = this.how.needsUpdate = true; }
}

// ---- The ground
/** The papers, one under another in one picture: four meadow greens, then kraft, sand, dark earth and stone. */
const PAPERS = 8, PX = 512;
const blank = () => { const t = new T.DataArrayTexture(new Uint8Array(PAPERS * 4).fill(128), 1, 1, PAPERS); t.needsUpdate = true; return t; };
const papers = { value: blank() as T.DataArrayTexture }, ready = { value: 0 };
/** Off for slower computers: one green, and no patches of earth. */
export const richGround = { value: 1 };
let asked = false;
function loadPapers() {
  if (asked) return;
  asked = true;
  const image = new Image();
  image.onload = () => {
    const c = document.createElement('canvas');
    c.width = PX; c.height = PX * PAPERS;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(image, 0, 0);
    const t = new T.DataArrayTexture(new Uint8Array(x.getImageData(0, 0, c.width, c.height).data.buffer), PX, PX, PAPERS);
    t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    papers.value = t; ready.value = 1;
  };
  image.src = assetUrl('textures/ground.webp');
}
const GROUND = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPapers; uniform sampler2D uPatches; uniform vec2 uOrigin; uniform float uReady, uRich, uHill;
varying vec3 vGround; varying float vUp;
float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }
vec3 paper(float n) { return texture(uPapers, vec3(vGround.xz / 6., n)).rgb; }
/** A paper's own colour, all over. */
vec3 plain(float n) { return textureLod(uPapers, vec3(.5, .5, n), 12.).rgb; }`;
const COVER = /* glsl */ `
if (uReady > 0. && vUp > .5) {
  if (uHill > 0.) {
    // Hills keep their own colours, and take the grain of card below and of stone on top.
    float n = vGround.y > 1.4 ? 7. : 4.;
    diffuseColor.rgb *= paper(n) / plain(n);
  } else {
    vec3 green = paper(0.);
    vec2 p = vGround.xz;
    // Torn edges: wide shapes, with a small ragged wobble.
    float rag = (wave(p * 1.7) - .5) * .1 + (wave(p * 5.) - .5) * .04;
    if (uRich > 0.) {
      green = mix(green, paper(1.), smoothstep(.6, .615, wave(p * .085) * .7 + wave(p * .23) * .3 + rag));
      green = mix(green, paper(2.), smoothstep(.66, .675, wave(p * .11 + 31.) * .7 + wave(p * .29 + 5.) * .3 + rag));
      green = mix(green, paper(3.), smoothstep(.68, .695, wave(p * .07 + 67.) * .7 + wave(p * .19 + 9.) * .3 + rag));
    }
    diffuseColor.rgb *= green / plain(0.);
    if (uRich > 0.) {
      vec4 m = texture2D(uPatches, (p - uOrigin) / ${SHEET.size}.);
      vec4 w = smoothstep(.42, .5, m + rag * 2.4 + (wave(p * .9) - .5) * .35) * step(.02, m);
      vec3 grain = sampledDiffuseColor.rgb / .7486;
      diffuseColor.rgb = mix(diffuseColor.rgb, paper(6.) * grain * 1.1, w.r * .6);
      diffuseColor.rgb = mix(diffuseColor.rgb, paper(5.) * grain * .62, w.g * .8);
      diffuseColor.rgb = mix(diffuseColor.rgb, paper(7.) * grain * .7, w.b * .65);
      diffuseColor.rgb = mix(diffuseColor.rgb, paper(4.) * grain * .85, w.a * .6);
    }
  }
}`;
/** The paper of a sheet's grass or hills. `patches` says where the forest floor, shores, stony ground and towns are. */
export function groundMaterial(patches: T.Texture | null, x: number, z: number) {
  paperMaterial();
  loadPapers();
  const m = new T.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, normalScale: new T.Vector2(0.9, -0.9), vertexColors: true, roughness: 0.95 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uPapers: papers, uReady: ready, uRich: richGround, uPatches: { value: patches }, uOrigin: { value: new T.Vector2(x, z) }, uHill: { value: patches ? 0 : 1 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position; vUp = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GROUND}`).replace('#include <color_fragment>', `#include <color_fragment>\n${COVER}`);
  };
  m.customProgramCacheKey = () => 'ground';
  return m;
}
