import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './paper.ts';

const LODS = [0, 1, 2];

/** Removes texture links from a .glb. The page supplies the shared textures, so each file needn't load its own. */
function withoutTextures(glb: ArrayBuffer): ArrayBuffer {
  const jsonLength = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength)));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const m of json.materials) {
    delete m.normalTexture;
    delete m.pbrMetallicRoughness.baseColorTexture;
  }
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const head = new TextEncoder().encode(text);
  const rest = new Uint8Array(glb, 20 + jsonLength);
  const out = new Uint8Array(20 + head.length + rest.length);
  const header = [0x46546c67, 2, out.length, head.length, 0x4e4f534a];
  header.forEach((v, i) => new DataView(out.buffer).setUint32(i * 4, v, true));
  out.set(head, 20);
  out.set(rest, 20 + head.length);
  return out.buffer;
}

async function get(path: string) {
  const r = await fetch(assetUrl(path));
  if (!r.ok) throw new Error(`Couldn't load ${path}`);
  return r;
}

async function files(id: string): Promise<ArrayBuffer[]> {
  // Some hosts won't serve .glb files, so a build can pack each model as text instead.
  if (import.meta.env.VITE_MODELS === 'json') {
    const packed = (await (await get(`models/${id}.json`)).json()) as { lods: string[] };
    return packed.lods.map(s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer as ArrayBuffer);
  }
  return Promise.all(
    LODS.map(async l => withoutTextures(await (await get(`models/${id}_lod${l}.glb`)).arrayBuffer())),
  );
}

/** One model at its three detail levels. */
export async function loadModel(id: string): Promise<GLTF[]> {
  const loader = new GLTFLoader();
  return Promise.all((await files(id)).map(b => loader.parseAsync(b, '')));
}
