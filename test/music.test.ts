import { expect, it } from 'vitest';
import { bar, length, PIECES } from '../src/client/audio/score.ts';
it('every bar of every piece can be played', () => {
  for (const [k, p] of Object.entries(PIECES)) {
    for (let i = 0; i < length(p); i++) expect(bar(p, i, 1).length, `${k} ${i}`).toBeGreaterThan(0);
    for (const part of p.parts) for (const [s, l] of Object.entries(part.tune ?? {})) { expect(l.length, `${k} ${s}`).toBe(p.chords[s].length); for (const b of l) expect(b.split(/\s+/).length, `${k} ${b}`).toBe(p.beats * 2); }
  }
});
