/** Rain and snow over whatever's in view. */
import * as T from 'three';

const HEIGHT = 14;
function shower(count: number, ends: number, colour: string, fall: number, long: number, size: number) {
  const seed = new Float32Array(count * ends * 3), end = new Float32Array(count * ends);
  let x = 7;
  const next = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) { const s = [next(), next(), next()]; for (let e = 0; e < ends; e++) { seed.set(s, (i * ends + e) * 3); end[i * ends + e] = e; } }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(seed, 3));
  g.setAttribute('aEnd', new T.BufferAttribute(end, 1));
  const uniforms = { uCentre: { value: new T.Vector3() }, uBox: { value: 40 }, uTime: { value: 0 }, uWind: { value: new T.Vector2() }, uAmount: { value: 0 }, uLight: { value: 1 } };
  const m = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float aEnd; uniform vec3 uCentre; uniform float uBox, uTime; uniform vec2 uWind;
      void main() {
        float h = mod(position.y * ${HEIGHT}. - uTime * ${fall.toFixed(1)} * (.85 + position.x * .3), ${HEIGHT}.);
        // Drops stay where they are on the table as the camera moves, wrapping round the edges of the box.
        vec2 at = mod(position.xz * uBox + uWind * uTime * ${(size ? 0.8 : 2.5).toFixed(1)} - uCentre.xz, uBox) - uBox * .5 + uCentre.xz;
        ${size ? 'at += vec2(sin(uTime * 1.3 + position.y * 40.), cos(uTime * 1.1 + position.x * 40.)) * .25;' : ''}
        vec3 p = vec3(at.x, h, at.y) + vec3(uWind.x, ${(-fall).toFixed(1)} * .5, uWind.y) * aEnd * ${long.toFixed(3)};
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        gl_PointSize = ${size.toFixed(1)};
      }`,
    fragmentShader: `uniform float uAmount, uLight; void main() { ${size ? 'if (length(gl_PointCoord - .5) > .5) discard;' : ''} gl_FragColor = vec4(vec3(${new T.Color(colour).toArray().map(v => v.toFixed(3)).join(', ')}) * uLight, uAmount);
      #include <colorspace_fragment>
    }`,
  });
  const o = ends === 2 ? new T.LineSegments(g, m) : new T.Points(g, m);
  o.frustumCulled = false; o.visible = false; o.renderOrder = 8;
  return { o, uniforms };
}
export class Fall {
  readonly group = new T.Group();
  private rain = shower(2200, 2, '#cfe0f2', 13, 0.07, 0);
  private snow = shower(1600, 1, '#ffffff', 1.6, 0, 3);
  private t = 0;
  constructor() { this.group.add(this.rain.o, this.snow.o); }
  update(dt: number, cx: number, cz: number, distance: number, rain: number, snow: number, wind: { x: number; z: number }, night: number) {
    this.t = (this.t + dt) % 3600;
    for (const [s, amount, most] of [[this.rain, rain, 0.55], [this.snow, snow, 0.9]] as const) {
      s.o.visible = amount > 0.01;
      const u = s.uniforms;
      u.uCentre.value.set(cx, 0, cz); u.uBox.value = Math.max(24, Math.min(70, distance * 1.5)); u.uTime.value = this.t;
      u.uWind.value.set(wind.x, wind.z); u.uAmount.value = amount * most; u.uLight.value = 1 - night * 0.45;
    }
  }
}
