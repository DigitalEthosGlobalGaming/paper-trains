/**
 * Brick, boards, tiles and the like for buildings: sixteen swatches of cut card in public/textures/surfaces.webp, four
 * across and four down, with their relief in surfaces_normal.webp. Each is 224 pixels in a cell of 256, wrapped round
 * the edges, so that neighbours never show through when zoomed out.
 */
/** In the order they sit in the picture, with how much wall or roof one repeat covers, and how bright it is on average. */
const ALL = [
  ['brick', 0.31, 0.39, 0.317], ['plaster', 0.45, 0.45, 0.705], ['boards', 0.45, 0.41, 0.256], ['planking', 0.42, 0.45, 0.25],
  ['stone', 0.49, 0.49, 0.35], ['corrugated', 0.43, 0.39, 0.155], ['scallops', 0.43, 0.41, 0.128], ['slate', 0.42, 0.41, 0.049],
  ['shingles', 0.42, 0.41, 0.27], ['thatch', 0.45, 0.4, 0.306], ['cobbles', 0.47, 0.47, 0.271], ['paving', 0.47, 0.36, 0.317],
  ['gravel', 0.47, 0.47, 0.23], ['soil', 0.45, 0.45, 0.219], ['darkbrick', 0.3, 0.39, 0.111], ['rivets', 0.49, 0.49, 0.209],
] as const;
export type Surface = (typeof ALL)[number][0];
export const SURFACES = Object.fromEntries(ALL.map(([name, wide, high], id) => [name, { id, wide, high }])) as Record<Surface, { id: number; wide: number; high: number }>;
export const SURFACE_MEANS = ALL.map(s => s[3]);

export const SURFACE_PARS = /* glsl */ `
uniform sampler2D uSurf, uSurfRelief; uniform float uRelief; uniform float uMean[16];
varying vec3 vSurf;
/** Where in the picture this spot of a swatch is. */
vec2 swatch(float id, vec2 at) { return (vec2(mod(id, 4.), 3. - floor(id / 4.)) + (16. + fract(at) * 224.) / 256.) / 4.; }`;
/** In place of the paper grain, where a face has a swatch. A negative number takes only its light and shade, keeping the colour. */
export const SURFACE_MAP = /* glsl */ `
if (vSurf.x != 0.) {
  float id = floor(abs(vSurf.x) + .5) - 1.;
  vec4 s = textureGrad(uSurf, swatch(id, vSurf.yz), dFdx(vSurf.yz) * .21875, dFdy(vSurf.yz) * .21875);
  diffuseColor.rgb *= vSurf.x < 0. ? vec3(mix(1., dot(s.rgb, vec3(.2126, .7152, .0722)) / uMean[int(id)], .65)) : s.rgb;
} else {
#include <map_fragment>
}`;
export const SURFACE_NORMAL = /* glsl */ `
if (vSurf.x != 0.) {
  normal = nonPerturbedNormal;
  if (uRelief > 0.) {
    float id = floor(abs(vSurf.x) + .5) - 1.;
    vec3 n = textureGrad(uSurfRelief, swatch(id, vSurf.yz), dFdx(vSurf.yz) * .21875, dFdy(vSurf.yz) * .21875).xyz * 2. - 1.;
    n.xy *= uRelief;
    normal = normalize(getTangentFrame(-vViewPosition, nonPerturbedNormal, vSurf.yz) * n);
  }
} else {
#include <normal_fragment_maps>
}`;
