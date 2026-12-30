/** Little pictures of the game's own models, for buttons and tags. They're photographed once when the game starts. */
import * as T from 'three';
import { BUILDING_IDS, DECOR_IDS, ENGINE_IDS, GOOD_IDS, WAGON_IDS, type GoodId } from '../../sim/data.ts';
import { ARROW, CARGO_MODELS, COIN, TROUBLE, type Recipe } from '../render/models.ts';
import { building, structure } from '../render/structures.ts';
import { RARE_PICTURES } from '../render/rare.ts';
import { upgrade } from '../render/upgrades.ts';
import { whole } from '../render/crafted.ts';
import { engineRecipe } from '../render/engines.ts';
import { wagonRecipe } from '../render/wagons.ts';
import { decoration } from '../render/scenery.ts';
import { Batch, fold, paperMaterial, rgb, type Colour, type Paper } from '../render/paper.ts';

const rail = (p: Paper) => {
  p.use('kraft').col('bed').box(1.5, 0.05, 0.74, 0, 0).use('paper');
  for (let i = 0; i < 5; i++) p.col('woodD').box(0.12, 0.05, 0.62, -0.6 + i * 0.3, 0.05);
  for (const z of [-0.2, 0.2]) p.col('greyD').box(1.5, 0.09, 0.05, 0, 0.09, z);
};
const people = (p: Paper) => { for (const [x, z, s, c] of [[-0.16, 0, 1, 'brick'], [0.17, 0.08, 0.82, 'teal']] as [number, number, number, Colour][]) { p.col(c).drum(7, 0.2 * s, 0.11 * s, 0.5 * s, x, 0, z); p.col('liner').stack(7, [[0.11 * s, 0], [0.17 * s, 0.13 * s], [0.1 * s, 0.29 * s]], x, 0.5 * s, z); } };
const mail = (p: Paper) => { p.col('bone').box(0.9, 0.6, 0.06); p.at(0, 0, 0.04, () => p.col('cream').loft([[[-0.44, 0.59, 0], [0.44, 0.59, 0], [0, 0.2, 0]], [[-0.44, 0.59, 0.04], [0.44, 0.59, 0.04], [0, 0.2, 0.04]]])); p.col('brick').tubeZ(8, 0.08, 0.08, 0.06, 0.11, 0.24); };
const PICTURES: Partial<Record<GoodId, Recipe>> = {
  passengers: people, mail, ...RARE_PICTURES,
  flour: p => { p.col('bone').stack(7, [[0.24, 0], [0.31, 0.2], [0.27, 0.5], [0.1, 0.6], [0.17, 0.74]]); p.col('gold').box(0.22, 0.2, 0.02, 0, 0.18, 0.29); },
  bread: p => { p.col('rust').loft([[[-0.42, 0.1, 0.2], [0.42, 0.1, 0.2], [0.5, 0.28, 0.2], [0.34, 0.5, 0.2], [-0.34, 0.5, 0.2], [-0.5, 0.28, 0.2]], [[-0.42, 0.1, -0.2], [0.42, 0.1, -0.2], [0.5, 0.28, -0.2], [0.34, 0.5, -0.2], [-0.34, 0.5, -0.2], [-0.5, 0.28, -0.2]]]); p.col('gold'); for (const x of [-0.24, 0, 0.24]) p.at(x, 0.5, 0, () => p.box(0.08, 0.05, 0.42), 0.35); },
  furniture: p => { p.col('brick'); for (const x of [-0.22, 0.22]) for (const z of [-0.2, 0.2]) p.box(0.09, 0.36, 0.09, x, 0, z); p.box(0.56, 0.09, 0.52, 0, 0.36); for (const x of [-0.22, 0.22]) p.box(0.09, 0.5, 0.09, x, 0.45, -0.2); p.col('brass').box(0.42, 0.13, 0.06, 0, 0.78, -0.2).box(0.42, 0.1, 0.06, 0, 0.56, -0.2); },
  tools: p => p.at(0, 0.1, 0, () => { p.col('wood').box(0.12, 0.75, 0.12); p.col('slate').box(0.58, 0.24, 0.24, 0, 0.6).col('steel').box(0.12, 0.26, 0.26, 0.28, 0.59); }, 0, -0.45),
  parts: p => { p.col('brass').tubeZ(10, 0.32, 0.32, -0.1, 0.1, 0.4); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; p.at(Math.cos(a) * 0.36, 0.4 + Math.sin(a) * 0.36, 0, () => p.box(0.14, 0.14, 0.2, 0, -0.07), 0, a); } p.col('navy').tubeZ(8, 0.12, 0.12, -0.12, 0.12, 0.4); },
  oil: p => { p.col('ink').drum(10, 0.32, 0.32, 0.72).col('steel').drum(10, 0.34, 0.34, 0.06, 0, 0.2).drum(10, 0.34, 0.34, 0.06, 0, 0.48); },
  diesel: p => { p.col('brass').drum(10, 0.32, 0.32, 0.72).col('navy').drum(10, 0.34, 0.34, 0.06, 0, 0.2).drum(10, 0.34, 0.34, 0.06, 0, 0.48); },
};
const wagonFor = (g: GoodId): Recipe => p => p.at(0, -0.2, 0, () => CARGO_MODELS[g](p));
/** A hill of cut card with a way through it. */
const tunnel = (p: Paper) => {
  p.col('leaf').stack(9, [[0.78, 0], [0.68, 0.36], [0.42, 0.62], [0.08, 0.74]], 0, 0, -0.22);
  p.col('liner').box(0.62, 0.52, 0.16, 0, 0, 0.5).col('soot').box(0.4, 0.4, 0.02, 0, 0, 0.59);
  p.col('woodD').box(0.72, 0.09, 0.2, 0, 0.5, 0.5);
  p.at(0, 0, 0.82, () => { for (const x of [-0.11, 0.11]) p.col('greyD').box(0.04, 0.05, 0.46, x, 0); });
};
// What a station can have built, as it stands on a short platform.
const built = (what: 'crane' | 'store' | 'hall' | 'grand'): Recipe => whole(upgrade(what, what === 'grand' ? 4 : 1.2));
const tools = (): Record<string, Recipe> => ({
  tunnel, crane: built('crane'), store: built('store'), hall: built('hall'), grand: built('grand'),
  ...Object.fromEntries(DECOR_IDS.map(id => [id, decoration(id).make])),
  track: rail,
  wire: p => { rail(p); p.col('wood').box(0.07, 1.2, 0.07, -0.3, 0, -0.5).box(0.07, 0.07, 0.6, -0.3, 1.1, -0.25); p.col('cyan', 1.5).box(1.5, 0.04, 0.05, 0, 1.06, 0); },
  bridge: p => { p.at(0, 0.7, 0, () => rail(p)); for (const x of [-0.5, 0.5]) p.use('kraft').col('board').box(0.18, 0.7, 0.6, x, 0).use('paper'); },
  routine: p => { for (const [i, c] of (['brick', 'gold', 'bone', 'navy'] as Colour[]).entries()) p.at(i % 2 * 0.1, 0.05 + i * 0.27, 0, () => p.col(c).box(1.1, 0.22, 0.14)); },
  copy: p => { p.col('bone').box(0.8, 0.05, 1.0, -0.1, 0, -0.1); p.at(0.12, 0.08, 0.12, () => { p.col('cream').box(0.8, 0.05, 1.0); p.at(0, 0.05, 0, () => rail(p), 0.5, 0, 0, 0.45); }); },
  structure: structure('depot').make, signals: structure('block').make, depot: structure('depot').make, coalstop: structure('coal').make, dieselstop: structure('diesel').make, siding: structure('siding').make, yard: structure('yard').make, waypoint: structure('waypoint').make, substation: structure('substation').make,
  flag: TROUBLE, coin: p => p.at(0, 0.3, 0, () => COIN(p), Math.PI / 2 + 0.3, 0, 0, 2), arrow: ARROW,
});
/** Painted pictures, for what the game has no model of: the tools that shape the ground. */
const PAINTED = import.meta.glob('./sprites/land-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urls = new Map<string, string>(Object.entries(PAINTED).map(([path, url]) => [path.slice(path.lastIndexOf('-') + 1, -5), url]));
export const picture = (name: string) => urls.get(name) ?? '';

export async function takePictures(tint: Colour = 'brass') {
  const size = 112, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false);
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50), sun = new T.DirectionalLight('#fff0da', 3.1);
  sun.position.set(-3, 6, 4);
  scene.add(sun, new T.HemisphereLight('#e9eff8', '#a08870', 1.7));
  paperMaterial();
  await new Promise<void>(res => { const done = () => { const m = paperMaterial(), ok = (t: T.Texture | null) => !!(t?.image as HTMLImageElement | undefined)?.complete; if (ok(m.map) && ok(m.normalMap)) res(); else setTimeout(done, 30); }; done(); });
  const shoot = (name: string, f: Recipe, yaw = -0.55, up = 0.5) => {
    const g = fold(f), b = new Batch(g, 1, { shadow: false });
    b.push(0, 0, 0, 0, rgb(tint), 0.7, 1, 1, 1); b.done();
    scene.add(b.mesh);
    // Turn round it and fit it to the frame.
    const dir = new T.Vector3(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)).multiplyScalar(20);
    camera.position.copy(dir); camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const p = g.getAttribute('position'), v = new T.Vector3(), box = new T.Box2();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(camera.matrixWorldInverse); box.expandByPoint(new T.Vector2(v.x, v.y)); }
    const c = box.getCenter(new T.Vector2()), s = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.54;
    camera.left = c.x - s; camera.right = c.x + s; camera.top = c.y + s; camera.bottom = c.y - s; camera.updateProjectionMatrix();
    r.render(scene, camera);
    urls.set(name, canvas.toDataURL('image/webp', 0.9));
    scene.remove(b.mesh); b.dispose(); g.dispose();
  };
  for (const g of GOOD_IDS) shoot(g, PICTURES[g] ?? wagonFor(g), 0.45, 0.42);
  for (const e of ENGINE_IDS) shoot(e, engineRecipe(e), 0.5, 0.42);
  for (const w of WAGON_IDS) shoot(w, wagonRecipe(w), 0.5, 0.42);
  for (const b of BUILDING_IDS) shoot(b, building(b, 0).make, 0.35, 0.45);
  for (const [k, f] of Object.entries(tools())) shoot(k, f, k === 'coin' ? 0.2 : 0.55, 0.45);
  for (const k of ['block', 'chain', 'priority'] as const) shoot(k, structure(k).make, 0.3, 0.3);
  r.dispose(); r.forceContextLoss();
}
