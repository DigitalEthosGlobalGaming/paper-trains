/** The square grid, its eight directions, and how places on it are packed into numbers. */
export const DX = [1, 1, 0, -1, -1, -1, 0, 1];
export const DY = [0, 1, 1, 1, 0, -1, -1, -1];
export const DIAG = Math.SQRT2;
export const len = (d: number) => (d & 1 ? DIAG : 1);
export const back = (d: number) => (d + 4) & 7;
/** How far apart two headings are, in eighths of a turn. */
export const turn = (a: number, b: number) => { const t = (a - b) & 7; return t > 4 ? 8 - t : t; };

const OFF = 8192, SPAN = 16384;
/** A place track can go: a square and a height. Fits in 32 bits. */
export const node = (x: number, y: number, z = 0) => ((x + OFF) * SPAN + (y + OFF)) * 16 + z;
export const nx = (n: number) => Math.floor(n / (SPAN * 16)) - OFF;
export const ny = (n: number) => (Math.floor(n / 16) % SPAN) - OFF;
export const nz = (n: number) => n % 16;
export const step = (n: number, d: number, dz = 0) => n + (DX[d] * SPAN + DY[d]) * 16 + dz;
/** A square, whatever its height. */
export const cell = (x: number, y: number) => (x + OFF) * SPAN + (y + OFF);
export const cellOf = (n: number) => Math.floor(n / 16);
export const cx = (c: number) => Math.floor(c / SPAN) - OFF;
export const cy = (c: number) => (c % SPAN) - OFF;
/** Leaving a place in a direction. */
export const going = (n: number, d: number) => n * 8 + d;
export const goingNode = (g: number) => Math.floor(g / 8);
export const goingDir = (g: number) => g % 8;

/** A repeatable number from 0 to 1 for a place. */
export function hash(x: number, y = 0, salt = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function noise(x: number, y: number, salt: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - ix), fy = s(y - iy);
  const a = hash(ix, iy, salt), b = hash(ix + 1, iy, salt), c = hash(ix, iy + 1, salt), d = hash(ix + 1, iy + 1, salt);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);

/** Smallest first. Ties keep the order they went in, so results never depend on chance. */
export class Heap<T> {
  private k: number[] = [];
  private q: number[] = [];
  private v: T[] = [];
  private n = 0;
  get size() { return this.v.length; }
  peekKey() { return this.k[0]; }
  clear() { this.k = []; this.q = []; this.v = []; }
  push(key: number, value: T) {
    const { k, q, v } = this;
    const seq = this.n++;
    let i = v.length;
    k.push(key); q.push(seq); v.push(value);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && q[p] < seq)) break;
      k[i] = k[p]; q[i] = q[p]; v[i] = v[p];
      i = p;
    }
    k[i] = key; q[i] = seq; v[i] = value;
  }
  pop(): T | undefined {
    const { k, q, v } = this;
    if (!v.length) return undefined;
    const top = v[0];
    const key = k.pop()!, seq = q.pop()!, value = v.pop()!;
    const n = v.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && (k[c + 1] < k[c] || (k[c + 1] === k[c] && q[c + 1] < q[c]))) c++;
        if (key < k[c] || (key === k[c] && seq < q[c])) break;
        k[i] = k[c]; q[i] = q[c]; v[i] = v[c];
        i = c;
      }
      k[i] = key; q[i] = seq; v[i] = value;
    }
    return top;
  }
}
