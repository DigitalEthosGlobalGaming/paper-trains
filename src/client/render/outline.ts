/**
 * The frame that marks where something will go, or what's about to be taken away: strips of cut card lying round it.
 * Kraft card with a line to cut along for putting down, and red card with warning stripes and a cross for taking away.
 */
import * as T from 'three';
import { Soup } from './ground.ts';

export type OutlineKind = 'place' | 'remove';
/** How wide the strips are and how thick the card is, whatever size the frame. */
const WIDE = 0.14, THICK = 0.07;

/**
 * The face of the card is public/textures/cardboard.webp, which repeats along the strip. Swapping that file changes it.
 * Round it goes a picture drawn once: the face on top, and the corrugated cut edge along the bottom quarter.
 */
function card(kind: OutlineKind): T.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d')!, red = kind === 'remove', face = red ? '#c4432f' : '#dcb574';
  const t = new T.CanvasTexture(c), paper = new Image();
  t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 4;
  const paint = () => {
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = face; g.fillRect(0, 0, 128, 48);
  if (paper.complete && paper.naturalWidth) {
    // Lightened for putting down, so it shows against the track, and dyed for taking away.
    g.drawImage(paper, 0, 0, 128, 48);
    g.globalCompositeOperation = red ? 'multiply' : 'screen'; g.fillStyle = red ? '#d8503a' : '#3a3020'; g.fillRect(0, 0, 128, 48);
    g.globalCompositeOperation = 'source-over';
  }
  if (red) { g.fillStyle = '#f4ecd9'; for (let x = -64; x < 192; x += 32) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 14, 40); g.lineTo(x + 46, 8); g.lineTo(x + 32, 8); g.fill(); } }
  else { g.strokeStyle = '#7a5530'; g.lineWidth = 3; g.setLineDash([11, 5]); g.beginPath(); g.moveTo(0, 24); g.lineTo(128, 24); g.stroke(); g.setLineDash([]); }
  g.fillStyle = '#4a2e18'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 44, 128, 4);
  // The edge: two liners with the wave between them.
  g.fillStyle = '#5b3c22'; g.fillRect(0, 48, 128, 16);
  g.strokeStyle = face; g.lineWidth = 3; g.beginPath();
  for (let x = 0; x <= 128; x++) g.lineTo(x, 56 + Math.sin((x / 16) * Math.PI * 2) * 5);
  g.stroke(); g.fillStyle = face; g.fillRect(0, 48, 128, 3); g.fillRect(0, 61, 128, 3);
  t.needsUpdate = true;
  };
  paper.onload = paint;
  paper.src = `${import.meta.env.BASE_URL}textures/cardboard.webp`;
  paint();
  return t;
}

export class Outline {
  readonly mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide }));
  private cards: Partial<Record<OutlineKind, T.CanvasTexture>> = {};
  private was = '';
  constructor() { this.mesh.renderOrder = 6; this.mesh.visible = false; this.mesh.frustumCulled = false; }

  /** Frames a patch `sx` by `sz` squares with its middle at x, z. */
  show(x: number, y: number, z: number, sx: number, sz: number, kind: OutlineKind) {
    const key = `${sx} ${sz} ${kind}`;
    if (key !== this.was) this.cut(key, sx, sz, kind);
    this.mesh.position.set(x, y + 0.04, z);
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
  private cut(key: string, sx: number, sz: number, kind: OutlineKind) {
    this.was = key;
    const p: number[] = [], uv: number[] = [];
    const quad = (q: number[][], t: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...q[i]); uv.push(...t[i]); } };
    // v runs up the picture: the face is the top three quarters, the cut edge the rest.
    const FACE = [0.26, 0.99], EDGE = [0.01, 0.24];
    const out = [[-sx / 2, -sz / 2], [sx / 2, -sz / 2], [sx / 2, sz / 2], [-sx / 2, sz / 2]];
    const inner = out.map(([a, b]) => [a - Math.sign(a) * WIDE, b - Math.sign(b) * WIDE]);
    const strips = [0, 1, 2, 3].map(a => { const b = (a + 1) % 4; return { a: out[a], b: out[b], c: inner[b], d: inner[a], long: Math.hypot(out[b][0] - out[a][0], out[b][1] - out[a][1]) * 1.6 }; });
    // Edges first, then faces, since nothing here is sorted by depth.
    for (const s of strips) for (const [a, b] of [[s.a, s.b], [s.d, s.c]]) quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], THICK, b[1]], [a[0], THICK, a[1]]], [[0, EDGE[0]], [s.long, EDGE[0]], [s.long, EDGE[1]], [0, EDGE[1]]]);
    for (const s of strips) quad([[s.a[0], THICK, s.a[1]], [s.b[0], THICK, s.b[1]], [s.c[0], THICK, s.c[1]], [s.d[0], THICK, s.d[1]]], [[0, FACE[1]], [s.long, FACE[1]], [s.long, FACE[0]], [0, FACE[0]]]);
    // A cross of tape over a single thing that's about to go.
    if (kind === 'remove' && sx <= 1 && sz <= 1) for (const way of [1, -1]) {
      const a = [-sx / 2 + WIDE, (-sz / 2 + WIDE) * way], b = [sx / 2 - WIDE, (sz / 2 - WIDE) * way], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * 0.045, nz = ((b[0] - a[0]) / l) * 0.045;
      quad([[a[0] + nx, THICK, a[1] + nz], [b[0] + nx, THICK, b[1] + nz], [b[0] - nx, THICK, b[1] - nz], [a[0] - nx, THICK, a[1] - nz]], [[0, 0.93], [0.1, 0.93], [0.1, 0.9], [0, 0.9]]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    const m = this.mesh.material;
    m.map = this.cards[kind] ??= card(kind);
    m.needsUpdate = true;
  }
}
