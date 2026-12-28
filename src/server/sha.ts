/** SHA-256, small and synchronous, so it works the same in a worker and in Node. */
const K = new Uint32Array(64), H = new Uint32Array(8);
{
  let n = 0;
  const frac = (x: number) => ((x - Math.floor(x)) * 4294967296) >>> 0;
  for (let p = 2; n < 64; p++) {
    let prime = true;
    for (let i = 2; i * i <= p; i++) if (p % i === 0) { prime = false; break; }
    if (!prime) continue;
    if (n < 8) H[n] = frac(Math.sqrt(p));
    K[n++] = frac(Math.cbrt(p));
  }
}
export function sha256(text: string): string {
  const b = new TextEncoder().encode(text), size = ((b.length + 72) >> 6) << 6, d = new DataView(new ArrayBuffer(size));
  b.forEach((v, i) => d.setUint8(i, v));
  d.setUint8(b.length, 128);
  d.setUint32(size - 4, b.length * 8);
  const h = H.slice(), w = new Uint32Array(64), r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < size; o += 64) {
    for (let i = 0; i < 64; i++)
      w[i] = i < 16 ? d.getUint32(o + i * 4) : w[i - 16] + w[i - 7] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10));
    let [a, c, e, f] = [h[0], h[1], h[2], h[3]], [s, t, u, v] = [h[4], h[5], h[6], h[7]];
    for (let i = 0; i < 64; i++) {
      const x = (v + (r(s, 6) ^ r(s, 11) ^ r(s, 25)) + ((s & t) ^ (~s & u)) + K[i] + w[i]) | 0;
      const y = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & e) ^ (c & e))) | 0;
      v = u; u = t; t = s; s = (f + x) | 0; f = e; e = c; c = a; a = (x + y) | 0;
    }
    [a, c, e, f, s, t, u, v].forEach((x, i) => { h[i] += x; });
  }
  return [...h].map(x => x.toString(16).padStart(8, '0')).join('');
}
