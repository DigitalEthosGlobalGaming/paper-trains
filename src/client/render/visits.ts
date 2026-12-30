/**
 * What townspeople do at each decoration: where they stand or sit, and which way they face. Places are on the model
 * before it's turned, measured from its middle. They're only looks, like the people themselves.
 */
import type { DecorId } from '../../sim/data.ts';

/** `face` is the way they look, as turns of a circle from +x towards +z. `y` is how high their seat is. */
export interface Spot { x: number; z: number; face: number; y?: number }
const FRONT = 0.25, BACK = 0.75;
/** `n` places evenly round the middle, all looking in. */
const round = (n: number, r: number, from = 0.125): Spot[] => Array.from({ length: n }, (_, i) => { const t = from + i / n; return { x: Math.cos(t * Math.PI * 2) * r, z: Math.sin(t * Math.PI * 2) * r, face: (t + 0.5) % 1 }; });
/** Stood in front of it, looking at it. */
const before = (z: number, ...x: number[]): Spot[] => x.map(x => ({ x, z, face: BACK }));

/** `v` is which version of the model is showing, for those whose seats move about. */
export const SPOTS: Partial<Record<DecorId, (v: number) => Spot[]>> = {
  bench: () => [{ x: -0.18, z: 0.03, face: FRONT, y: 0.22 }, { x: 0.18, z: 0.03, face: FRONT, y: 0.22 }],
  seat: v => { const x = v === 1 ? 0.36 : -0.36; return [{ x: x - 0.17, z: 0.02, face: FRONT, y: 0.24 }, { x: x + 0.17, z: 0.02, face: FRONT, y: 0.24 }]; },
  picnic: () => [{ x: -0.3, z: 0.46, face: BACK, y: 0.28 }, { x: 0.18, z: 0.46, face: BACK, y: 0.28 }, { x: -0.3, z: -0.46, face: FRONT, y: 0.28 }, { x: 0.18, z: -0.46, face: FRONT, y: 0.28 }],
  campfire: () => round(4, 0.5), brazier: () => round(3, 0.42),
  stall: () => before(0.8, -0.28, 0.25), cart: () => before(0.48, -0.25, 0.15),
  fountain: () => round(3, 0.62), birdbath: () => before(0.42, 0), sundial: () => before(0.44, -0.1), statue: () => before(0.55, -0.2, 0.2), well: () => round(2, 0.48), flag: () => before(0.4, 0.1),
  bandstand: () => before(0.82, -0.35, 0, 0.35), clock: () => before(0.6, -0.15, 0.2),
  carousel: () => round(6, 1.42, 0.08), balloon: () => round(4, 1.25), tent: () => before(0.82, -0.3, 0.3),
  flowers: () => before(0.45, 0), reeds: () => before(0.45, 0), scarecrow: () => before(0.45, 0), beehive: () => before(0.55, 0),
  arbour: () => [{ x: -0.16, z: 0, face: 0 }, { x: 0.16, z: 0, face: 0.5 }], lanterns: () => before(0.32, -0.4, 0.4), bunting: () => before(0.32, -0.45, 0.45), hay: () => before(0.45, 0),
};
