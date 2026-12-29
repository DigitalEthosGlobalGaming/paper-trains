/** Which sheets are face up, in a form the graphics card can ask, so that weather stays on the map. */
import * as T from 'three';
import { SHEET } from '../../sim/data.ts';

const WIDE = 64, data = new Uint8Array(WIDE * WIDE * 4);
export const openMap = new T.DataTexture(data, WIDE, WIDE);
export function markOpen(sheets: Iterable<{ sx: number; sy: number; open: boolean }>) {
  data.fill(0);
  for (const s of sheets) if (s.open) { const i = s.sx + WIDE / 2, j = s.sy + WIDE / 2; if (i >= 0 && j >= 0 && i < WIDE && j < WIDE) data[(j * WIDE + i) * 4] = 255; }
  openMap.needsUpdate = true;
}
/** `onMap(xz)`, for a shader with a `uMap` uniform holding `openMap`. */
export const ON_MAP = /* glsl */ `
uniform sampler2D uMap;
float onMap(vec2 at) { return texture2D(uMap, (floor((at + .5) / ${SHEET.size}.) + ${WIDE / 2}.5) / ${WIDE}.).r; }
`;
