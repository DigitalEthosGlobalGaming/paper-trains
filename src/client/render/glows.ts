/** After dark: pools of lamplight lying on the table, and the beam in front of each train. */
import * as T from 'three';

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
const MOST = 600;
export class Glows {
  readonly group = new T.Group();
  private lamps: T.InstancedMesh;
  private beams: T.InstancedMesh;
  private n = { lamps: 0, beams: 0 };
  private m = new T.Matrix4(); private q = new T.Quaternion(); private p = new T.Vector3(); private s = new T.Vector3(); private up = new T.Vector3(0, 1, 0);

  constructor() {
    const mesh = (g: T.BufferGeometry, map: T.Texture, colour: string) => {
      const m = new T.InstancedMesh(g.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, color: colour, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), MOST);
      m.frustumCulled = false; m.count = 0; m.renderOrder = 3;
      this.group.add(m);
      return m;
    };
    const round = picture(64, 64, (u, v) => (1 - Math.min(1, Math.hypot(u - 0.5, v - 0.5) * 2)) ** 1.6);
    // A cone that leaves the lamp narrow, spreads, and dies away.
    const beam = picture(64, 64, (u, v) => { const half = 0.08 + u * 0.42; return Math.max(0, 1 - (Math.abs(v - 0.5) / half) ** 2) * (1 - u) ** 1.2 * Math.min(1, u * 9); });
    this.lamps = mesh(new T.PlaneGeometry(1, 1), round, '#ffb257');
    this.beams = mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), beam, '#ffe2a8');
  }
  begin(night: number) {
    this.n.lamps = this.n.beams = 0;
    this.group.visible = night > 0.02;
    (this.lamps.material as T.MeshBasicMaterial).opacity = night * 0.55;
    (this.beams.material as T.MeshBasicMaterial).opacity = night * 0.9;
  }
  private put(mesh: T.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, long: number, wide: number) {
    mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(this.up, -yaw), this.s.set(long, 1, wide)));
  }
  lamp(x: number, y: number, z: number, wide: number) { if (this.n.lamps < MOST) this.put(this.lamps, this.n.lamps++, x, y, z, 0, wide, wide); }
  /** From the front of a train, along the way it's looking. */
  beam(x: number, y: number, z: number, yaw: number) { if (this.n.beams < MOST) this.put(this.beams, this.n.beams++, x, y, z, yaw, 4.6, 2.4); }
  end() { for (const [m, n] of [[this.lamps, this.n.lamps], [this.beams, this.n.beams]] as const) { m.count = n; m.instanceMatrix.needsUpdate = true; } }
}
