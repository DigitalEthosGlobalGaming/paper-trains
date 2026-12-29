import { describe, expect, it } from 'vitest';
import { Soup } from '../src/client/render/ground.ts';

describe('the grain of the paper', () => {
  it('is never stretched, however big the piece', () => {
    const s = new Soup();
    s.quad([-30, 0, -21], [-30, 0, 23], [30, 0, 23], [30, 0, -21], [1, 1, 1]);
    // On a flat piece, a step down the table is always the same step down the texture.
    for (let i = 0; i < s.u.length; i += 6) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const dz = Math.abs(s.p[(i / 2 + a) * 3 + 2] - s.p[(i / 2 + b) * 3 + 2]), dv = Math.abs(s.u[i + a * 2 + 1] - s.u[i + b * 2 + 1]);
      expect(dv).toBeCloseTo(dz * 0.16 * 0.32, 6);
    }
  });
});
