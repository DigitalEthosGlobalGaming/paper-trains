/** The wooden table the world lies on, and the things left lying about round it. */
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from '../../sim/grid.ts';
import { loadModel } from './loader.ts';
import { assetUrl, paperMaterial } from './paper.ts';

/** How far the table is below the paper. */
export const TABLE = -1.12;
const ODDS: [string, number][] = [['desk_clip', 3], ['desk_string', 5], ['desk_clip_red', 3], ['desk_scraps', 3.5], ['desk_button', 2], ['desk_pencil', 7], ['desk_punchings', 3.5], ['desk_eraser', 3], ['desk_pins', 3], ['desk_tape', 3.5], ['desk_crayon', 5], ['desk_plane', 5], ['desk_glue', 4.5], ['desk_boat', 5], ['desk_strips', 3.5], ['desk_ruler', 9]];

/** A loaded model as one shape, using the shared paper. */
export async function shape(id: string, lod = 1): Promise<T.BufferGeometry> {
  const [g] = (await loadModel(id)).slice(lod, lod + 1), parts: T.BufferGeometry[] = [];
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => {
    const m = o as T.Mesh;
    if (!m.isMesh) return;
    const x = m.geometry.clone().applyMatrix4(m.matrixWorld), c = x.getAttribute('color'), n = x.getAttribute('position').count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { rgb[i * 3] = c ? c.getX(i) : 1; rgb[i * 3 + 1] = c ? c.getY(i) : 1; rgb[i * 3 + 2] = c ? c.getZ(i) : 1; }
    const out = new T.BufferGeometry(), uv = x.getAttribute('uv'), plain = (a: T.BufferAttribute | T.InterleavedBufferAttribute, k: number) => { const f = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) f[i * k + q] = a.getComponent(i, q); return new T.BufferAttribute(f, k); };
    out.setAttribute('position', plain(x.getAttribute('position'), 3)); out.setAttribute('normal', plain(x.getAttribute('normal'), 3)); out.setAttribute('uv', uv ? plain(uv, 2) : new T.BufferAttribute(new Float32Array(n * 2), 2)); out.setAttribute('color', new T.BufferAttribute(rgb, 3));
    if (x.index) out.setIndex(x.index.clone()); else out.setIndex([...Array(n).keys()]);
    parts.push(out);
  });
  return mergeGeometries(parts)!;
}

export class Table {
  readonly group = new T.Group();
  private things: { mesh: T.Mesh; side: number; along: number; out: number }[] = [];
  private box: [number, number, number, number] = [0, 0, 64, 64];
  private drawn: [number, number, number, number] | undefined;
  constructor() {
    const map = new T.TextureLoader().load(assetUrl('textures/wood.jpg'));
    map.wrapS = map.wrapT = T.MirroredRepeatWrapping; map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.repeat.set(40, 64);
    const top = new T.Mesh(new T.PlaneGeometry(6400, 6400).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map, color: '#b9a390', roughness: 0.86 }));
    top.position.y = TABLE; top.rotation.y = 0.05; top.receiveShadow = true;
    this.group.add(top);
  }
  async load() {
    const shapes = await Promise.all(ODDS.map(([id]) => shape(id)));
    for (let side = 0; side < 4; side++) for (let i = 0; i < 9; i++) {
      const k = (side * 5 + i * 3) % ODDS.length, mesh = new T.Mesh(shapes[k], paperMaterial());
      mesh.castShadow = mesh.receiveShadow = true;
      // They're much bigger than the trains, as they would be.
      mesh.scale.setScalar(1.5 + hash(side, i, 7) * 0.5);
      mesh.rotation.y = hash(side, i, 3) * 6.28;
      this.group.add(mesh);
      this.things.push({ mesh, side, along: (i + 0.2 + hash(side, i, 4) * 0.6) / 9, out: ODDS[k][1] * 1.5 + 1.5 + hash(side, i, 5) * 9 });
    }
    this.drawn = undefined;
  }
  /** The world has grown, so everything shuffles outwards. */
  surround(box: [number, number, number, number]) { this.box = box; }
  update(dt: number) {
    if (!this.things.length) return;
    if (!this.drawn) this.drawn = [...this.box];
    else if (this.drawn.every((v, i) => Math.abs(v - this.box[i]) < 0.01)) { if (this.settled) return; this.settled = true; } else { this.settled = false; this.drawn = this.drawn.map((v, i) => v + (this.box[i] - v) * Math.min(1, dt * 1.8)) as typeof this.drawn; }
    const [x0, z0, x1, z1] = this.drawn;
    for (const { mesh, side, along, out } of this.things) mesh.position.set(side === 0 || side === 2 ? x0 + (x1 - x0) * along : side === 1 ? x1 + out : x0 - out, TABLE, side === 0 ? z1 + out : side === 2 ? z0 - out : z0 + (z1 - z0) * along);
  }
  private settled = false;
}
