// Materials for the giant map. Their light is worked out at load (aLight on the corners: sun, open
// sky) and, in the forest, from a picture of the leaves overhead. three's own lights only follow the jet.
import * as THREE from 'three';
import { SUN_DIR, mulberry32 } from './world.js';

// The sun and sky on the jet follow the place it is in. What stands still has its own light, so it
// takes the jet's share out again.
export const jetLight = { sun: { value: 1 }, sky: { value: 1 } };

// Smooth noise, by far the most used thing in these materials. Its random numbers are worked out once
// and kept in a picture: a pixel holds the four corners of one square, so a point needs one look at it
// and not four sums. It repeats after 256 squares.
const SIDE = 256;
const random = new Uint8Array(SIDE * SIDE);
{
  const rand = mulberry32(4711);
  for (let i = 0; i < random.length; i++) random[i] = Math.floor(rand() * 256);
}
const corner = (i, j) => random[(j & (SIDE - 1)) * SIDE + (i & (SIDE - 1))];
const corners = new Uint8Array(SIDE * SIDE * 4);
for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) corners.set([corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)], (j * SIDE + i) * 4);
export const noiseMap = { value: new THREE.DataTexture(corners, SIDE, SIDE) };
noiseMap.value.needsUpdate = true;
export const NOISE = /* glsl */ `
uniform highp sampler2D uNoise;
float wNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec4 c = texelFetch(uNoise, ivec2(i) & ${SIDE - 1}, 0);
  vec2 side = mix(c.xz, c.yw, u.x);
  return mix(side.x, side.y, u.y);
}
float wFbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * wNoise(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return s / 0.9375;
}`;
// The same noise for the jet's light, so it fits the spots around it.
export function noise(x, y) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = (x - i) ** 2 * (3 - 2 * (x - i));
  const v = (y - j) ** 2 * (3 - 2 * (y - j));
  const a = corner(i, j) + (corner(i + 1, j) - corner(i, j)) * u;
  const b = corner(i, j + 1) + (corner(i + 1, j + 1) - corner(i, j + 1)) * u;
  return (a + (b - a) * v) / 255;
}

// The leaves over the forest, filled in by src/forest.js. r: how closed they are, g: how high they
// reach (m over the river, / 600), b: sun over the mountains.
export const LEAVES = { x: 2400, z: -10000, w: 7200, d: 7200 };
export const leaves = { value: null };

const slant = [SUN_DIR.x / SUN_DIR.y, SUN_DIR.z / SUN_DIR.y].map((v) => v.toFixed(4)).join(', ');
const f1 = (v) => v.toFixed(1);
export const LEAF_LIGHT = /* glsl */ `
uniform sampler2D uLeaves;
// Sun and sky under the leaves. The gaps in them lie along the sun's way, so the spots of light on
// the ground, on the trunks and in the air belong together.
vec2 leafLight(vec3 p) {
  if (p.x < ${f1(LEAVES.x)} || p.x > ${f1(LEAVES.x + LEAVES.w)} || p.z > ${f1(LEAVES.z + LEAVES.d + 1500)}) return vec2(1.0);
  vec2 at = vec2(${f1(LEAVES.x)}, ${f1(LEAVES.z)}), size = vec2(${f1(LEAVES.w)}, ${f1(LEAVES.d)});
  vec3 here = texture2D(uLeaves, (p.xz - at) / size).rgb;
  float top = here.g * 600.0;
  vec2 q = p.xz + vec2(${slant}) * max(0.0, 170.0 - p.y);
  float closed = texture2D(uLeaves, (q - at) / size).r;
  float under = smoothstep(top, top * 0.55, p.y);
  float gap = smoothstep(0.52, 0.66, wNoise(q * 0.021) * 0.62 + wNoise(q * 0.067) * 0.38 + (1.0 - closed) * 0.45);
  float sunny = mix(1.0, mix(0.05, 1.0, gap), closed * under);
  float mountain = mix(here.b, 1.0, smoothstep(20.0, 420.0, p.y));
  float edge = smoothstep(${f1(LEAVES.x)}, ${f1(LEAVES.x + 160)}, p.x) * smoothstep(${f1(LEAVES.x + LEAVES.w)}, ${f1(LEAVES.x + LEAVES.w - 160)}, p.x);
  return mix(vec2(1.0), vec2(sunny * mountain, mix(1.0, 0.36, here.r * under)), edge);
}`;

const SOFT = /* glsl */ `{
  vec4 place = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    place = instanceMatrix * place;
  #endif
  vLeafy = leafLight((modelMatrix * place).xyz);
}`;

// A material with its light worked out before. colors is GLSL that may change diffuseColor, normals
// may bend `normal`. shadow: the color of the light where no sky is seen. The place in the world is vFogWorld. bare: no aLight on the corners. soft: the
// light under the leaves is worked out per corner, which is much cheaper.
export function lit(material, { name = '', head = '', colors = '', normals = '', rough = '', after = '', uniforms = {}, vertexHead = '', vertex = '', bare = false, soft = false, shadow = 'vec3(0.27, 0.18, 0.115)' } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uJetSun: jetLight.sun, uJetSky: jetLight.sky, uLeaves: leaves, uNoise: noiseMap }, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${bare ? '' : 'attribute vec2 aLight;'}\nvarying vec2 vLight;\n${soft ? `varying vec2 vLeafy;\n${NOISE}\n${LEAF_LIGHT}` : ''}\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLight = ${bare ? 'vec2(1.0)' : 'aLight'};\n${vertex}\n${soft ? SOFT : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uJetSun;\nuniform float uJetSky;\nvarying vec2 vLight;\n${NOISE}\n${soft ? 'varying vec2 vLeafy;' : LEAF_LIGHT}\nvec2 leafy;\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nleafy = ${soft ? 'vLeafy' : 'leafLight(vFogWorld)'};\n${colors}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normals}`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
{
  float sunny = vLight.x * leafy.x / uJetSun;
  // Red rock lights red rock and leaves light green: the less sky a place sees, the more color its light has.
  vec3 open = mix(${shadow}, vec3(1.0), vLight.y) * mix(vec3(0.10, 0.17, 0.05), vec3(1.0), leafy.y) / uJetSky;
  reflectedLight.directDiffuse *= sunny;
  reflectedLight.directSpecular *= sunny;
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
  ${after}
}`);
  };
  // three shares programs between materials whose onBeforeCompile reads the same, and here they all do.
  material.customProgramCacheKey = () => `lit${name}${bare}${soft}${vertexHead}${vertex}${head}${colors}${normals}${rough}${after}${shadow}`;
  return material;
}

// The canyon's layers of rock, from the river up. Its neighbours begin with them too.
export const LAYERS = /* glsl */ `
vec3 layerColor(float h) {
  vec3 c = mix(vec3(0.36, 0.27, 0.17), vec3(0.135, 0.092, 0.08), smoothstep(14.0, 30.0, h)); // sand, then the dark old rock
  c = mix(c, vec3(0.34, 0.27, 0.155), smoothstep(102.0, 109.0, h));
  c = mix(c, vec3(0.47, 0.165, 0.085), smoothstep(126.0, 132.0, h)); // the big red cliff
  c = mix(c, vec3(0.55, 0.245, 0.12), smoothstep(196.0, 203.0, h));
  c = mix(c, vec3(0.345, 0.125, 0.075), smoothstep(266.0, 272.0, h));
  c = mix(c, vec3(0.60, 0.315, 0.155), smoothstep(305.0, 310.0, h));
  c = mix(c, vec3(0.37, 0.12, 0.068), smoothstep(383.0, 389.0, h));
  c = mix(c, vec3(0.70, 0.55, 0.36), smoothstep(413.0, 418.0, h)); // the pale cliff under the rim
  return mix(c, vec3(0.52, 0.375, 0.215), smoothstep(494.0, 503.0, h));
}`;

export const BUMP = /* glsl */ `
vec3 bumped(vec3 n, float height, vec3 viewPos) {
  vec3 dx = dFdx(viewPos), dy = dFdy(viewPos);
  vec3 rx = cross(dy, n), ry = cross(n, dx);
  float det = dot(dx, rx);
  vec3 grad = dFdx(height) * rx + dFdy(height) * ry;
  grad *= sign(det) / max(abs(det), 0.0001);
  return normalize(n - grad / (1.0 + 0.45 * length(grad))); // deep cracks must not turn the light round
}`;

// The plateau and every ledge in the canyon: the color of the rock above (from), with sand and dry
// bushes. It turns green toward the forest. wide: slow noise, wFbm(p.xz * 0.017 + 40.0).
export const DRY_GROUND = /* glsl */ `
vec3 dryGround(vec3 from, vec3 p, float wide, out float bush) {
  vec3 soil = mix(from, vec3(0.47, 0.32, 0.185), 0.62) * (0.72 + 0.5 * wide);
  vec2 away = max(abs(p.xz - vec2(6300.0, -6400.0)) - vec2(3300.0, 3300.0), 0.0);
  float green = 1.0 - smoothstep(0.0, 1500.0, length(away) + (wide - 0.5) * 900.0);
  bush = smoothstep(0.56 - green * 0.2, 0.72 - green * 0.2, wNoise(p.xz * 0.21) * 0.65 + wide * 0.42);
  soil = mix(soil, vec3(0.135, 0.14, 0.06), green * 0.8);
  // Gray and frosty round the mountains and the upper fjord.
  vec2 cold = max(abs(p.xz - vec2(7000.0, 7600.0)) - vec2(6400.0, 2600.0), 0.0);
  float snow = 0.0;
  if (length(cold) < 2550.0) { // further away there is never any
    float patchy = wNoise(p.xz * 0.0021) * 0.5 + wNoise(p.xz * 0.0068 + 9.0) * 0.3 + wNoise(p.xz * 0.027) * 0.2;
    float frost = 1.0 - smoothstep(0.0, 1700.0, length(cold) + (patchy - 0.5) * 1700.0);
    soil = mix(soil, vec3(0.235, 0.225, 0.2) * (0.7 + 0.6 * wide), frost * 0.85);
    snow = smoothstep(0.5, 0.62, frost * 0.5 + patchy * 0.35 + wNoise(p.xz * 0.05) * 0.12);
  }
  bush *= 1.0 - snow * 0.9;
  return mix(soil, vec3(0.8, 0.84, 0.9), snow);
}`;

// The ground of the forest: needles, moss and wet earth. Used by the canyon's rock too, where the
// valley begins.
export const FOREST_FLOOR = /* glsl */ `
vec3 forestFloor(vec3 p, float grit, out float lump) {
  float moss = wNoise(p.xz * 0.035) * 0.55 + wNoise(p.xz * 0.12 + 5.0) * 0.45;
  float twigs = wNoise(vec2(p.x * 0.9 + p.z * 0.4, p.z * 0.35 - p.x * 0.2));
  vec3 col = mix(vec3(0.07, 0.046, 0.024), vec3(0.165, 0.112, 0.052), grit * 0.6 + twigs * 0.4);
  float green = smoothstep(0.3, 0.52, moss + (grit - 0.5) * 0.2);
  col = mix(col, mix(vec3(0.035, 0.075, 0.014), vec3(0.12, 0.185, 0.034), grit * 0.7 + twigs * 0.3), green * 0.92);
  col = mix(vec3(0.05, 0.042, 0.03), col, smoothstep(0.5, 6.0, p.y + (grit - 0.5) * 3.0));
  lump = grit * 0.5 + twigs * 0.3 + green * 0.5;
  return col;
}`;
