// Jet model built in code (no downloaded assets), plus afterburner and the crash effect. Vapor is in vapor.js.
// Nose is -Z, up is +Y, right is +X. About 18 m long, 13.6 to 16 m span.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { body } from './airframes.js';
import { fighterBurner, updateBurner } from './afterburner.js';
import { dorsalMap, stabilatorMap, surfaceMap } from './livery.js';
import { loadStealth, paintWith } from './stealth.js';
import { craftMaterials, loadCraft, paintCraft, sortedParts } from './craft.js';
import { Trail, WingVapor } from './vapor.js';
import { STRIKE, buildStrike, loadStrike } from './strike.js';
import { FLEET, buildFleet, loadFleet } from './fleet.js';

export const COCKPIT_LAYER = 1; // pilot, seat, canopy: chase view only
export const COCKPIT_VIEW_LAYER = 2; // panel, HUD glass, frame: cockpit view only

// Where the cockpit camera sits, in jet space. The cockpit parts are placed around it.
export const EYE = new THREE.Vector3(0, 0.95, -3.4);

// Surface grain and finish stay fixed to the airframe.
function camoPaint(attack = false) {
  const m = new THREE.MeshStandardMaterial(attack
    ? { color: '#ffffff', metalness: 0.34, roughness: 0.32, envMapIntensity: 0.85 }
    : { color: '#e3e7ea', metalness: 0.09, roughness: 0.79, envMapIntensity: 0.45 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN; varying vec2 vPanel;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvObjN = normal; vPanel = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vObj;
varying vec3 vObjN; varying vec2 vPanel;
float camoHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float camoNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(camoHash(i), camoHash(i + vec2(1.0, 0.0)), u.x),
             mix(camoHash(i + vec2(0.0, 1.0)), camoHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec2 cp = vObj.xz * vec2(0.42, 0.26);
  float cn = camoNoise(cp) * 0.65 + camoNoise(cp * 2.3 + 7.1) * 0.35;
  vec3 camo = mix(vec3(0.19, 0.215, 0.245), vec3(0.36, 0.385, 0.40), smoothstep(0.32, 0.67, cn));
  camo *= 0.95 + 0.10 * camoNoise(cp * 24.0);
  camo = mix(camo, vec3(0.46, 0.49, 0.51), 1.0 - smoothstep(-0.7, 0.1, vObjN.y));
  float streak = camoNoise(vObj.xz * vec2(22.0, 1.4));
  camo *= 0.88 + 0.2 * streak;
  float seam = abs(fract(vObj.z * 0.45) - 0.5);
  if (vPanel.y > 0.5) {
    // Chord fraction keeps the hinge and edge tape parallel to the swept edges.
    float edge = min(vPanel.x, 1.0 - vPanel.x) * vPanel.y;
    camo = mix(vec3(0.50, 0.52, 0.53), camo, smoothstep(0.09, 0.12, edge));
    seam = abs(edge - 0.13);
    camo *= mix(0.51, 1.0, smoothstep(0.45, 1.55, vObj.x));
    camo *= mix(1.0, 0.81, smoothstep(0.77, 0.79, vPanel.x));
  }
  float panel = mix(0.57, 1.0, smoothstep(0.0, 0.009 + fwidth(seam) * 0.35, seam));
  diffuseColor.rgb *= camo * panel;
}`);
  };
  return m;
}

const PAINT = camoPaint();
const DARK = new THREE.MeshStandardMaterial({ color: '#2f3439', metalness: 0.5, roughness: 0.5 });
const METAL = new THREE.MeshStandardMaterial({ color: '#a8a6a1', metalness: 0.71, roughness: 0.35, side: THREE.DoubleSide });
const GLASS = new THREE.MeshPhysicalMaterial({
  color: '#3a5159', metalness: 0.48, roughness: 0.12, clearcoat: 1, transparent: true, opacity: 0.64, envMapIntensity: 1.5,
});
const STORE = new THREE.MeshStandardMaterial({ color: '#d9dcdc', metalness: 0.2, roughness: 0.45 });
const PILOT = new THREE.MeshStandardMaterial({ color: '#2a2e2a', roughness: 0.7 });

// Body of revolution with super-ellipse sections. Each station: [z, halfWidth, top, bottom, shape, yOffset].
// shape 2 is an ellipse, below 2 gives sharp chines, above 2 gives a boxy section.
function loft(stations, segs = 40, capEnd = false) {
  const pos = [];
  const idx = [];
  for (const [z, w, t, b, n, y0 = 0] of stations) {
    const e = 2 / n;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(w * Math.sign(c) * Math.pow(Math.abs(c), e), y0 + (s >= 0 ? t : b) * Math.sign(s) * Math.pow(Math.abs(s), e), z);
    }
  }
  for (let j = 0; j < stations.length - 1; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * segs + i;
      const a1 = j * segs + ((i + 1) % segs);
      idx.push(a, a1, a + segs, a1, a1 + segs, a + segs);
    }
  }
  if (capEnd) {
    const last = stations[stations.length - 1];
    const center = pos.length / 3;
    pos.push(0, last[5] || 0, last[0]);
    const base = (stations.length - 1) * segs;
    for (let i = 0; i < segs; i++) idx.push(center, base + i, base + ((i + 1) % segs));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Each section gives span, leading and trailing z, rise, thickness and optional hinge z.
// The skin and its moving panels sample the same NACA section and paint coordinates.
function foil(sections, { panel = false, capRoot = true } = {}) {
  const n = panel ? 6 : 16;
  const pos = [], uv = [], idx = [];
  const half = u => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  const cut = sections[0][5] != null;
  const ring = 2 * n + (cut ? 1 : 0);
  for (const [x, le, te, y, t, hinge] of sections) {
    const chord = te - le;
    const front = panel ? hinge : le;
    const back = panel ? te : hinge ?? te;
    for (let i = 0; i < ring; i++) {
      const k = Math.min(i, ring - i - (panel ? 1 : 0));
      const z = front + (back - front) * (1 - Math.cos(Math.PI * k / n)) / 2;
      const u = (z - le) / chord;
      pos.push(x, y + (i <= n ? 1 : -1) * half(u) * t * chord, z);
      uv.push(u, chord);
    }
  }
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < ring; i++) {
      const a = j * ring + i;
      const b = j * ring + (i + 1) % ring;
      idx.push(a, b, a + ring, b, b + ring, a + ring);
    }
  }
  // Close the end faces exposed when the panels swing apart.
  for (const j of [0, sections.length - 1]) {
    if (j === 0 && !capRoot) continue;
    const [x, le, te, y, , hinge] = sections[j];
    const mid = cut ? (hinge + (panel ? te : le)) / 2 : le + (te - le) * 0.4;
    const center = pos.length / 3;
    pos.push(x, y, mid);
    uv.push((mid - le) / (te - le), te - le);
    for (let i = 0; i < ring; i++) {
      const a = j * ring + i, b = j * ring + (i + 1) % ring;
      if (j) idx.push(center, a, b);
      else idx.push(center, b, a);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function wing({ rootChord, tipChord, span, rootLE, tipLE, thick = 0.05, tipThick = thick, rise = 0, breaks = [] }) {
  const geo = foil([[0, rootLE, rootLE + rootChord, 0, thick], ...breaks,
    [span, tipLE, tipLE + tipChord, rise, tipThick]], { capRoot: false });
  geo.userData = { span, rootLE, tipLE, rootChord, tipChord };
  return geo;
}

// Keep the root and tip fixed. Each pair of neighbouring hinge points defines one rigid panel.
function hingedWing(sections) {
  const first = sections.findIndex(s => s[5] != null);
  const last = sections.findLastIndex(s => s[5] != null);
  const cuts = sections.slice(first, last + 1);
  const plain = s => s.slice(0, 5);
  const root = sections[0], tip = sections.at(-1);
  const fixed = mergeGeometries([
    foil([...sections.slice(0, first), plain(cuts[0])]),
    foil(cuts),
    foil([plain(cuts.at(-1)), ...sections.slice(last + 1)]),
  ]);
  fixed.userData = { span: tip[0], rootLE: root[1], rootChord: root[2] - root[1],
    tipLE: tip[1], tipChord: tip[2] - tip[1],
    cuts: cuts.map(([x, front, back, , , z]) => ({ x, front, back, z })) };
  const hinge = s => new THREE.Vector3(s[0], s[3], s[5]);
  const panels = cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    const origin = hinge(start);
    return { origin, axis: hinge(end).sub(origin).normalize(), geometry: foil([start, end], { panel: true }) };
  });
  return { fixed, panels };
}

const FIGHTER_TIP = 8;
const WING = hingedWing([
  [0, -3.75, 5.55, 0, 0.095], [1.49, -2.88, 5.23, 0.03, 0.079],
  [1.93, -2.65, 4.87, 0.02, 0.062, 3.68], [4.26, -1.06, 3.82, -0.062, 0.056, 2.90],
  [6.38, 0.39, 2.87, -0.135, 0.055, 2.27],
  [6.85, 0.71, 2.68, -0.15, 0.06], [FIGHTER_TIP - 0.9, 0.88, 2.52, -0.16, 0.068],
]);
const DELTA = wing({ rootChord: 8.54, tipChord: 1.25, span: 5.9, rootLE: -2.67, tipLE: 4.13,
  thick: 0.092, tipThick: 0.073, rise: -0.12, breaks: [
    [0.85, -2.15, 5.83, 0.02, 0.073], [1.65, -1.37, 5.74, 0.015, 0.053],
    [1.7, -0.96, 5.73, 0.01, 0.052], [3.7, 1.28, 5.61, -0.04, 0.044],
    [3.74, 1.65, 5.42, -0.045, 0.044], [5.64, 3.85, 5.38, -0.11, 0.062],
  ] });
const CANARD = wing({ rootChord: 2.31, tipChord: 0.44, span: 2.54, rootLE: -1.18, tipLE: 0.56,
  thick: 0.075, tipThick: 0.15, rise: -0.25, breaks: [[2.33, 0.34, 1.05, -0.22, 0.10]] });
// The stabilator root sits flush against the flat outer face of the fin mount.
const TAIL_ROOT = 2.04;
const TAIL_PIVOT = 7.54;
const TAIL_AFT = TAIL_PIVOT + 1.86;
// The chase camera is closer to the tail, so keep its tips well inside the wings.
const STAB_SECTIONS = [
  [0, -1.92, TAIL_AFT - TAIL_PIVOT, 0, 0.064],
  [3.46 - TAIL_ROOT, -1.00, 2.44, -0.06, 0.054],
  [4.85 - TAIL_ROOT, 0.36, 1.48, -0.14, 0.072],
];
const STAB = foil(STAB_SECTIONS);
const FIN = hingedWing([
  [0, 2.63, 7.91, 0, 0.075], [0.65, 3.51, 7.91, 0, 0.059, 6.54],
  [2.93, 5.65, 7.75, 0, 0.054, 6.99], [3.46, 6.14, 7.67, 0, 0.056],
  [3.68, 6.34, 7.45, 0, 0.068],
]);
const TAIL = wing({ rootChord: 6.25, tipChord: 1.39, span: 3.58, rootLE: 2.24, tipLE: 7.04,
  thick: 0.078, breaks: [[0.64, 3.81, 8.28, 0, 0.06], [2.82, 6.44, 8.17, 0, 0.058],
    [3.14, 6.72, 8.53, 0, 0.063], [3.49, 6.99, 8.53, 0, 0.055]] });

const ATTACK_PAINT = camoPaint(true);
ATTACK_PAINT.color.setRGB(1.4, 1.44, 1.48);

function mappedPaint(map, attack, projection) {
  const material = camoPaint(attack);
  if (attack) material.color.copy(ATTACK_PAINT.color);
  material.map = map;
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = shader => {
    compile(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>',
      `#include <uv_vertex>\nvMapUv = ${projection};`);
  };
  material.customProgramCacheKey = () => projection;
  return material;
}

function markedPaint(surface, attack, tail = false) {
  return mappedPaint(surfaceMap(surface, attack, tail), attack, '(position.xz + vec2(0.0, 3.5)) / 12.0');
}

function part(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// A recessed opening with a rolled front edge and a swept outer wall.
function inlet(g, attack, paint) {
  const x = attack ? 1.29 : 1.66;
  const z = attack ? -4.25 : -4.15;
  const shell = loft([
    [0, 0.58, 0.51, 0.52, 3.4], [0.12, 0.62, 0.55, 0.55, 3.4],
    [0.62, 0.66, 0.59, 0.63, 3.6], [1.84, 0.62, 0.61, 0.67, 3],
    [3.8, 0.46, 0.54, 0.49, 2.4], [6.1, 0.13, 0.18, 0.16, 2],
  ], 40, true);
  const duct = loft([[0, 0.58, 0.51, 0.52, 3.4], [0.055, 0.52, 0.44, 0.45, 3.4],
    [0.52, 0.43, 0.38, 0.38, 3], [0.68, 0, 0, 0, 2]], 40);
  const inside = DARK.clone();
  inside.side = THREE.BackSide;
  for (const geo of [shell, duct]) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i), v = pos.getY(i), d = pos.getZ(i);
      const sweep = (attack ? 0.51 : 0.54) * u - 0.43 * v;
      pos.setXYZ(i, u + v * 0.24 - d * 0.116, v, d + sweep * Math.max(0, 1 - d / 2));
    }
    geo.computeVertexNormals();
    part(g, geo, geo === shell ? paint : inside, x, -0.24, z);
  }
}

function mountSurface(g, surface, material, x, y, cant = 0) {
  const fixed = part(g, surface.fixed, material, x, y, 0);
  fixed.rotation.z = cant;
  return surface.panels.map(({ geometry, origin, axis }) => {
    // A separate pivot leaves the vertices in the same space as the fixed skin for the livery.
    const pivot = new THREE.Group();
    pivot.position.copy(origin).applyQuaternion(fixed.quaternion).add(fixed.position);
    const panel = part(pivot, geometry, material, 0, 0, 0);
    panel.position.copy(origin).negate().applyQuaternion(fixed.quaternion);
    panel.rotation.z = cant;
    g.add(pivot);
    return { pivot, axis: axis.clone().applyQuaternion(fixed.quaternion) };
  });
}

function buildSide(g, attack, paint, wingPaint, finPaint, stabPaint) {
  inlet(g, attack, paint);
  const shoulder = wing({ rootChord: 6.6, tipChord: 0.48, span: attack ? 1.34 : 2.03,
    rootLE: attack ? -4.06 : -5.38, tipLE: attack ? -1.55 : -2.04, thick: 0.085, rise: -0.21 });
  part(g, shoulder, paint, 0.65, 0.31, 0);
  const stab = new THREE.Group();
  g.add(stab);
  const controls = { stab };
  if (attack) {
    part(g, DELTA, wingPaint, 0.9, -0.06, 0);
    stab.position.set(0.94, 0.44, -2.25);
    stab.add(new THREE.Mesh(CANARD, paint));
    const pivot = loft([[-4.08, 0.03, 0.03, 0.03, 2], [-3.52, 0.26, 0.19, 0.26, 2],
      [-1.74, 0.36, 0.3, 0.33, 2], [0.68, 0.23, 0.26, 0.22, 2]], 24, true);
    part(g, pivot, paint, 1.16, 0.45, 0);
    const rail = loft([[-1.55, 0.04, 0.035, 0.035, 3], [-1.4, 0.095, 0.1, 0.1, 4],
      [1.31, 0.095, 0.1, 0.1, 4], [1.48, 0.07, 0.055, 0.055, 3]], 12, true);
    const tipRail = part(g, rail, paint, 6.8, -0.18, 4.72);
    tipRail.scale.set(1.26, 1.24, 1.36);
    // Raised ridges run aft from the wing roots, one on either side of the fin.
    const ridge = loft([[3.72, 0.05, 0.06, 0.06, 2], [4.9, 0.26, 0.21, 0.22, 2],
      [6.9, 0.21, 0.16, 0.16, 2], [8.03, 0.035, 0.035, 0.035, 2]], 20, true);
    part(g, ridge, paint, 0.94, 0.28, -0.5);
    const blister = loft([[4.56, 0.025, 0.025, 0.025, 2], [5.24, 0.13, 0.085, 0.15, 2],
      [5.87, 0.11, 0.08, 0.13, 2], [6.33, 0.028, 0.025, 0.025, 2]], 16, true);
    for (const x of [2.39, 4.59]) part(g, blister, paint, x, -0.17, 0);
    for (const x of [2.4, 3.7]) part(g, new THREE.BoxGeometry(0.09, 0.42, 1.2), DARK, x, -0.32, x === 2.4 ? 0.8 : 1.9);
  } else {
    [controls.flap, controls.aileron] = mountSurface(g, WING, wingPaint, 0.9, 0.09);
    [controls.rudder] = mountSurface(g, FIN, finPaint, 1.62, 0.20, 1.085);
    part(g, FIN_MOUNT, paint, 0, 0, 0);
    stab.position.set(TAIL_ROOT, 0, TAIL_PIVOT);
    stab.add(new THREE.Mesh(STAB, stabPaint));
  }
  const nav = new THREE.MeshBasicMaterial({ color: g.scale.x < 0 ? '#ff3b30' : '#34ff7a' });
  part(g, new THREE.SphereGeometry(0.08, 8, 6), nav, attack ? 6.8 : FIGHTER_TIP, attack ? -0.18 : -0.07, attack ? 2.97 : 1.6);
  return controls;
}

// Colors above 1 are brighter than white, so High mode's bloom makes them glow.
function flameMat(color, opacity, boost = 2) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

// Join polygonal sections with flat faces. Each section runs counterclockwise
// when seen from behind. The aft edges can sweep back by different amounts.
function facets(rings, finishes) {
  const positions = [], colors = [];
  const count = rings[0].length;
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    const finish = finishes?.[i - 1];
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      const tint = finish && new THREE.Color(Array.isArray(finish) ? finish[j] : finish);
      for (const p of [a[j], a[k], b[j], a[k], b[k], b[j]]) {
        positions.push(...p);
        if (tint) colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  // A finish for each band leaves the last ring open. An extra finish caps it.
  if (!finishes || finishes.length === rings.length) {
    const end = rings.at(-1);
    const back = finishes && new THREE.Color(finishes.at(-1));
    for (let j = 0; j < count / 2 - 1; j++) {
      const k = count - 1 - j;
      positions.push(...end[j], ...end[j + 1], ...end[k], ...end[j + 1], ...end[k - 1], ...end[k]);
      if (back) for (let i = 0; i < 6; i++) colors.push(back.r, back.g, back.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colors.length) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// The high inner shoulder carries the fin. The outer edge continues all the way
// back to the stabilator's trailing edge, past the recessed exhaust.
const FIN_MOUNT = facets([
  [[1.90, 0.08, 3.3], [1.71, 0.29, 3.3], [1.30, 0.34, 3.3],
    [1.21, -0.21, 3.3], [1.68, -0.23, 3.3], [1.90, -0.07, 3.3]],
  [[TAIL_ROOT, 0.10, 5.52], [1.84, 0.35, 5.43], [1.35, 0.54, 5.25],
    [1.26, -0.51, 5.25], [1.84, -0.29, 5.43], [TAIL_ROOT, -0.10, 5.52]],
  [[TAIL_ROOT, 0.12, TAIL_PIVOT], [1.87, 0.31, 7.46], [1.37, 0.42, 7.34],
    [1.37, -0.53, 7.34], [1.87, -0.28, 7.46], [TAIL_ROOT, -0.12, TAIL_PIVOT]],
  [[TAIL_ROOT, 0.09, TAIL_AFT - 0.36], [1.87, 0.20, 8.76], [1.37, 0.31, 8.02],
    [1.37, -0.42, 8.02], [1.87, -0.18, 8.76], [TAIL_ROOT, -0.09, TAIL_AFT - 0.36]],
  [[TAIL_ROOT, 0.055, TAIL_AFT], [1.87, 0.085, TAIL_AFT - 0.24], [1.37, 0.065, 8.39],
    [1.37, -0.31, 8.39], [1.87, -0.105, TAIL_AFT - 0.24], [TAIL_ROOT, -0.055, TAIL_AFT]],
]);

const KEEL = facets([
  [[0.28, 0.47, 6.84], [0, 0.50, 6.84], [-0.28, 0.47, 6.84],
    [-0.26, -0.52, 6.84], [0, -0.63, 6.84], [0.26, -0.52, 6.84]],
  [[0.21, 0.37, 7.77], [0, 0.39, 7.80], [-0.21, 0.37, 7.77],
    [-0.22, -0.47, 7.77], [0, -0.54, 7.80], [0.22, -0.47, 7.77]],
  [[0.185, 0.21, 8.36], [0, 0.23, 8.49], [-0.185, 0.21, 8.36],
    [-0.185, -0.42, 8.36], [0, -0.49, 8.49], [0.185, -0.42, 8.36]],
]);

// Fold each upper and lower lip aft at the centre. The dark side walls sit
// between the keel and the fin mounts, leaving just the two plates exposed.
function nozzleSection(z, width, height, sweep, ridge) {
  return [[width, height, z], [0, height + ridge, z + sweep], [-width, height, z],
    [-width, -height, z], [0, -height - 0.025, z + sweep], [width, -height, z]];
}

const EXHAUST = new THREE.MeshStandardMaterial({
  vertexColors: true, metalness: 0.36, roughness: 0.66, envMapIntensity: 0.48,
});
const LIP = nozzleSection(0.59, 0.578, 0.26, 0.29, 0);
const NOZZLE = facets([
  nozzleSection(-0.53, 0.56, 0.42, 0, 0.09),
  nozzleSection(0, 0.64, 0.51, 0.10, 0.16),
  nozzleSection(0.08, 0.62, 0.43, 0.10, 0.11),
  nozzleSection(0.14, 0.60, 0.395, 0.10, 0.10),
  nozzleSection(0.58, 0.605, 0.35, 0.29, 0.052),
  LIP,
], [
  '#606972', '#30363d', '#15191d', '#888c8e',
  ['#414447', '#414447', '#202327', '#c2b49d', '#c2b49d', '#202327'],
]);

// The recessed walls stay in shade even when the sun is reflected off the lip.
const LINER = facets([LIP, nozzleSection(0.09, 0.54, 0.25, 0.04, 0)], ['#101218', '#06080c']);

function roundNozzle(engine) {
  const liner = new THREE.MeshStandardMaterial({ color: '#151519', side: THREE.DoubleSide });
  const lip = 0.76;
  part(engine, new THREE.CylinderGeometry(0.96, 1, 0.44, 32, 1, true).rotateX(Math.PI / 2), DARK, 0, 0, 0.22);
  const petals = new THREE.CylinderGeometry(lip, 1, 0.84, 20, 1, true).rotateX(Math.PI / 2).toNonIndexed();
  petals.computeVertexNormals();
  // Narrow dark gaps and a bright lip break up the exhaust silhouette.
  const vertices = petals.attributes.position;
  for (let i = 0; i < vertices.count; i += 6) {
    let x = 0, y = 0;
    for (let j = i; j < i + 6; j++) {
      x += vertices.getX(j);
      y += vertices.getY(j);
    }
    for (let j = i; j < i + 6; j++) {
      vertices.setX(j, vertices.getX(j) * 0.91 + x * 0.015);
      vertices.setY(j, vertices.getY(j) * 0.91 + y * 0.015);
    }
  }
  part(engine, petals, METAL, 0, 0, 0.85);
  part(engine, new THREE.CylinderGeometry(lip - 0.03, 0.97, 0.83, 40, 1, true).rotateX(Math.PI / 2), liner, 0, 0, 0.85);
  for (const z of [0.08, 0.35, 1.26]) {
    part(engine, new THREE.TorusGeometry(z > 1 ? lip - 0.01 : 0.99, 0.024, 6, 40), METAL, 0, 0, z);
  }
  part(engine, new THREE.CircleGeometry(0.98, 32), liner, 0, 0, 0.41);
}

export function roundBurner(engine) {
  const outerGeo = new THREE.CylinderGeometry(0.245, 0.42, 4.2, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.1);
  const innerGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.6, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.3);
  const glowGeo = new THREE.CircleGeometry(0.46, 20);
  const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({
    color: '#ff7a2e', transparent: true, fog: false,
  }));
  glow.position.z = 0.48;
  glow.scale.setScalar(1.76);
  engine.add(glow);

  const flame = new THREE.Group();
  flame.position.z = 1.24;
  flame.add(new THREE.Mesh(outerGeo, flameMat('#ff6817', 0.23)));
  flame.add(new THREE.Mesh(innerGeo, flameMat('#ffac48', 0.32)));
  for (const mesh of flame.children) {
    // Fade continuously along the plume, including at full boost.
    mesh.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vPlume;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlume = uv.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vPlume;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.0, 0.86, vPlume);');
    };
  }
  engine.add(flame);
  return { engine, glow, flame };
}

function buildModel(attack) {
  const g = new THREE.Group();
  const paint = attack ? ATTACK_PAINT : PAINT;
  const wingPaint = markedPaint(attack ? DELTA : WING.fixed, attack);
  const finPaint = markedPaint(attack ? TAIL : FIN.fixed, attack, true);
  const stabPaint = attack ? null : mappedPaint(stabilatorMap(STAB_SECTIONS), false, '(position.xz + vec2(0.25, 2.25)) / 5.0');
  const markings = dorsalMap(attack);
  const skin = mappedPaint(markings, attack, 'position.xz / vec2(5.0, 20.0) + 0.5');
  const hull = body(attack);
  part(g, hull, skin, 0, 0, 0).layers.set(COCKPIT_LAYER);
  // Keep the existing cockpit eye and panel clearance with a lowered interior coaming.
  const nose = hull.clone();
  const positions = nose.attributes.position;
  const indices = nose.index.array;
  let end = 0;
  while (end < indices.length && positions.getZ(indices[end]) < EYE.z - 1.4) end += 3;
  nose.setDrawRange(0, end);
  const coaming = part(g, nose, skin, 0, 0, 0);
  coaming.scale.y = 0.65;
  coaming.layers.set(COCKPIT_VIEW_LAYER);
  if (attack) {
    const spine = loft([
      [-3.36, 0.31, 0.21, 0.23, 2, 0.91], [-2.64, 0.49, 0.34, 0.29, 2.4, 0.98],
      [-1.17, 0.54, 0.36, 0.24, 2.5, 1.01], [0.86, 0.48, 0.32, 0.24, 2.4, 1.01],
      [2.6, 0.38, 0.28, 0.24, 2, 0.97], [5.45, 0.20, 0.2, 0.2, 2, 0.91],
    ], 32, true);
    part(g, spine, skin, 0, 0, 0).layers.set(COCKPIT_LAYER);
    const tailRoot = loft([
      [1.6, 0.12, 0.18, 0.12, 2], [3.45, 0.38, 0.48, 0.21, 1.5],
      [5.8, 0.45, 0.56, 0.3, 1.38], [7.7, 0.29, 0.43, 0.27, 1.42],
      [8.36, 0.045, 0.07, 0.18, 2],
    ], 32, true);
    part(g, tailRoot, paint, 0, 0.88, 0);
    const fin = new THREE.Group();
    fin.position.y = 0.87;
    fin.scale.y = 0.8;
    g.add(fin);
    part(fin, TAIL, finPaint, 0, 0, 0).rotation.z = Math.PI / 2;
    const blade = wing({ rootChord: 0.66, tipChord: 0.19, span: 0.48, rootLE: 0, tipLE: 0.54, thick: 0.12 });
    part(g, blade, paint, 0, 1.28, -0.75).rotation.z = Math.PI / 2;
    const cap = loft([[6.54, 0.012, 0.015, 0.015, 2], [6.95, 0.12, 0.10, 0.1, 2],
      [8.4, 0.1, 0.09, 0.09, 2], [8.66, 0.04, 0.04, 0.04, 2]], 16, true);
    part(fin, cap, DARK, 0, 2.79, -0.2);
    const tip = wing({ rootChord: 1.33, tipChord: 0.62, span: 0.65, rootLE: 7.0, tipLE: 7.84 });
    part(fin, tip, DARK, 0, 3.47, 0).rotation.z = Math.PI / 2;
  }
  const glass = [
    [-6.96, 0.08, 0.07, 0.1, 2, 0.54], [-6.55, 0.39, 0.34, 0.16, 2, 0.58],
    [-6.04, 0.53, 0.56, 0.18, 2, 0.61], [-5.46, 0.62, 0.72, 0.17, 2.1, 0.64],
    [-4.87, 0.65, 0.76, 0.17, 2.15, 0.66], [-4.27, 0.63, 0.71, 0.17, 2, 0.69],
    [-3.76, 0.55, 0.59, 0.18, 2, 0.71], [-3.28, 0.39, 0.43, 0.15, 2, 0.76],
    [-2.83, 0.09, 0.22, 0.14, 2, 0.79],
  ];
  for (const section of glass) section[0] += attack ? 0.33 : -0.29;
  const glazing = GLASS.clone();
  glazing.opacity = attack ? 0.36 : 0.67;
  const canopy = part(g, loft(glass, 48), glazing, 0, 0, 0);
  const band = glass[3];
  const frame = part(g, loft([-0.04, 0.04].map(d =>
    [band[0] + d, 0.635, 0.745, 0.18, 2.1, 0.64]), 48), METAL, 0, 0, 0);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 16), new THREE.MeshStandardMaterial({
    color: '#989886', roughness: 0.42,
  }));
  helmet.position.set(0, 1.085, -4.75);
  g.add(helmet);
  const headrest = part(g, new THREE.BoxGeometry(0.44, 0.32, 0.18), PILOT, 0, 1.08, -4.28);
  const visor = part(g, new THREE.SphereGeometry(0.186, 20, 12), DARK, 0, 1.11, -4.814);
  visor.scale.y = 0.55;
  const harness = new THREE.MeshStandardMaterial({ color: '#948160', roughness: 0.8 });
  for (const side of [-1, 1]) {
    const strap = part(g, new THREE.BoxGeometry(0.063, 0.32, 0.075), harness, side * 0.16, 0.93, -4.86);
    strap.rotation.x = 0.5;
    const arm = part(g, new THREE.SphereGeometry(0.096, 12, 8), PILOT, side * 0.265, 0.9, -4.86);
    arm.scale.z = 2.24;
    arm.rotation.x = -0.43;
    const brace = part(g, new THREE.BoxGeometry(0.074, 0.072, 0.7), METAL, side * 0.285, 1, -4.02);
    brace.rotation.x = 0.24;
    for (const detail of [strap, arm, brace]) detail.layers.set(COCKPIT_LAYER);
  }
  const torso = part(g, new THREE.SphereGeometry(0.23, 16, 12), PILOT, 0, 0.85, -4.74);
  torso.scale.set(1.23, 1.15, 0.83);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.2), DARK);
  seat.position.set(0, 0.91, -4.45);
  g.add(seat);
  const rim = part(g, loft(glass.map(([z, w, , , n, y]) =>
    [z, w + 0.045, 0.15, 0.18, n, y])), DARK, 0, 0, 0);
  // Cockpit parts live on their own layer so the cockpit camera can skip them.
  for (const part of [canopy, frame, rim, helmet, headrest, visor, torso, seat]) part.layers.set(COCKPIT_LAYER);

  const sides = [-1, 1].map(side => {
    const half = new THREE.Group();
    half.scale.x = side;
    g.add(half);
    return buildSide(half, attack, paint, wingPaint, finPaint, stabPaint);
  });

  if (!attack) part(g, KEEL, paint, 0, 0, 0);
  const engines = [];
  for (const x of attack ? [0] : [-0.78, 0.78]) {
    const engine = new THREE.Group();
    engine.position.set(x, attack ? -0.02 : -0.07, attack ? 8.4 : 7.42);
    g.add(engine);
    if (attack) {
      engine.scale.set(0.82, 0.82, 1);
      roundNozzle(engine);
      engines.push(roundBurner(engine));
    } else {
      part(engine, NOZZLE, EXHAUST, 0, 0, 0);
      engines.push(fighterBurner(engine, LINER));
    }
  }

  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, -0.5, 4);
  g.add(strobe);

  g.traverse((o) => {
    if (o.isMesh && !(o.material.blending === THREE.AdditiveBlending) && !o.material.isMeshBasicMaterial && !o.material.isShaderMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const mist = new WingVapor(attack ? 'attack' : 'fighter');
  mist.mesh.layers.set(COCKPIT_LAYER); // our own cloud would only blind us in the cockpit
  g.add(mist.group);
  return { group: g, attack, sides, engines, strobe, mist };
}

// The stealth jet from Blender, with the same moving parts as the fighter above.
const STEALTH_ENGINE = new THREE.Vector3(0.79, -0.07, 7.42);

// Join meshes of plain colours into one, with the colours stored per vertex.
function joined({ meshes }) {
  return mergeGeometries(meshes.map(({ geometry, material }) => {
    const geo = geometry.clone();
    geo.deleteAttribute('uv');
    const { r, g, b } = material.color;
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [r, g, b][i % 3]), 3));
    return geo;
  }));
}

export function tips(span, y, z) {
  return [-span, span].map(x => new THREE.Vector3(x, y, z));
}

function buildStealth(parts) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ map: parts.map, color: new THREE.Color(1.25, 1.25, 1.25), metalness: 0.09, roughness: 0.72, envMapIntensity: 0.55 });
  const gray = paint.clone(); // other jets start from this one, whatever paint we fly
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.62, envMapIntensity: 0.5, side: THREE.DoubleSide });
  const glass = GLASS.clone();
  glass.color.set('#6b4a16');
  glass.metalness = 0.62;
  glass.roughness = 0.07;
  glass.opacity = 0.74;
  const still = [];
  const add = (geometry, material, layer = 0) => {
    still.push({ geometry, material: material === paint ? gray : material, matrix: new THREE.Matrix4() });
    const mesh = part(g, geometry, material, 0, 0, 0);
    mesh.layers.set(layer);
    return mesh;
  };
  const hull = parts.hull.meshes[0].geometry;
  add(hull, paint, COCKPIT_LAYER);
  add(parts.skin.meshes[0].geometry, paint);
  add(joined(parts.outside), plain);
  add(joined(parts.inside), plain, COCKPIT_LAYER);
  add(parts.canopy.meshes[0].geometry, glass, COCKPIT_LAYER);

  // From the cockpit only a lowered nose shows, as on the other jets.
  const nose = hull.clone();
  const { position } = hull.attributes;
  const from = hull.index.array;
  const front = [];
  for (let i = 0; i < from.length; i += 3) {
    if (position.getZ(from[i]) < EYE.z - 1.4) front.push(from[i], from[i + 1], from[i + 2]);
  }
  nose.setIndex(front);
  const coaming = part(g, nose, paint, 0, 0, 0);
  coaming.scale.y = 0.65;
  coaming.layers.set(COCKPIT_VIEW_LAYER);

  const sides = [-1, 1].map((side) => {
    const half = new THREE.Group();
    half.scale.x = side;
    g.add(half);
    const joint = (name) => {
      const { meshes, position: at, axis } = parts[name];
      const pivot = new THREE.Group();
      pivot.position.copy(at);
      let { geometry } = meshes[0];
      if (side < 0) { // the left side has its own half of the picture
        geometry = geometry.clone();
        const { uv } = geometry.attributes;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + 0.5);
      }
      part(pivot, geometry, paint, 0, 0, 0);
      half.add(pivot);
      return { pivot, axis: new THREE.Vector3(...axis) };
    };
    return { stab: joint('stab').pivot, flap: joint('flap'), aileron: joint('aileron'), rudder: joint('rudder') };
  });

  // The walls inside the outlet glow with the burner. They get darker toward the inside.
  const liner = parts.liner.meshes[0].geometry.clone().translate(-STEALTH_ENGINE.x, -STEALTH_ENGINE.y, -STEALTH_ENGINE.z);
  const walls = liner.attributes.position;
  const shade = new Float32Array(walls.count * 3);
  const rim = new THREE.Color('#1a1b1f');
  const deep = new THREE.Color('#06080c');
  const tone = new THREE.Color();
  for (let i = 0; i < walls.count; i++) {
    tone.lerpColors(deep, rim, THREE.MathUtils.smoothstep(walls.getZ(i), 0.1, 0.8)).toArray(shade, i * 3);
  }
  liner.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const engines = [-1, 1].map((side) => {
    const engine = new THREE.Group();
    engine.position.copy(STEALTH_ENGINE);
    engine.position.x *= side;
    g.add(engine);
    return fighterBurner(engine, liner);
  });

  part(g, joined({ meshes: parts.lights.meshes.map(({ geometry, material }) => ({
    geometry, material: { color: new THREE.Color(material.name === 'red' ? '#ff3b30' : '#34ff7a') },
  })) }), new THREE.MeshBasicMaterial({ vertexColors: true }), 0, 0, 0);
  const strobe = part(g, new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, -0.65, 4);
  g.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = o.receiveShadow = true;
  });
  const mist = new WingVapor('stealth');
  mist.mesh.layers.set(COCKPIT_LAYER);
  g.add(mist.group);
  return { group: g, attack: false, sides, engines, strobe, mist, still, paint, gray, vapor: 'stealth', tips: tips(7.97, -0.067, 3.75) };
}

// Rook, the attack jet from Blender (models/craft).
const ROOK_ENGINE = new THREE.Vector3(1.28, 0.62, 4.95);

// Only the triangles whose middle passes the test.
export function pick(geometry, test) {
  const { position } = geometry.attributes;
  const from = geometry.index.array;
  const keep = [];
  for (let i = 0; i < from.length; i += 3) {
    const [a, b, c] = [from[i], from[i + 1], from[i + 2]];
    const mid = (axis) => (position[axis](a) + position[axis](b) + position[axis](c)) / 3;
    if (test(mid('getX'), mid('getZ'), mid('getY'))) keep.push(a, b, c);
  }
  const out = geometry.clone();
  out.setIndex(keep);
  return out;
}

function buildRook({ parts, map }) {
  const g = new THREE.Group();
  const materials = craftMaterials(map);
  const { paint } = materials;
  // The body around the pilot is hidden in the cockpit view. Wings, engines and tail stay.
  const body = (x, z) => Math.abs(x) < 1.02 && z < 5.5;
  for (const [kind, geo] of sortedParts(parts.hull)) {
    part(g, pick(geo, body), materials[kind], 0, 0, 0).layers.set(COCKPIT_LAYER);
    part(g, pick(geo, (x, z) => !body(x, z)), materials[kind], 0, 0, 0);
    if (kind !== 'paint') continue;
    // From the cockpit only a lowered nose shows, as on the other jets.
    const coaming = part(g, pick(geo, (x, z) => body(x, z) && z < EYE.z - 1.4), paint, 0, 0, 0);
    coaming.scale.y = 0.65;
    coaming.layers.set(COCKPIT_VIEW_LAYER);
  }
  const sides = [-1, 1].map((side) => {
    const half = new THREE.Group();
    half.scale.x = side;
    g.add(half);
    const joint = (name) => {
      const right = parts[name + '_R'];
      const pivot = new THREE.Group();
      pivot.position.copy(right.position);
      let { geometry } = parts[name + (side < 0 ? '_L' : '_R')].meshes[0];
      if (side < 0) { // the group mirrors it again, so it ends up as it was made
        geometry = geometry.clone().scale(-1, 1, 1);
        const index = geometry.index.array;
        for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      }
      part(pivot, geometry, paint, 0, 0, 0);
      half.add(pivot);
      return { pivot, axis: new THREE.Vector3(...right.axis) };
    };
    return { stab: joint('stab').pivot, flap: joint('flap'), aileron: joint('aileron'), rudder: joint('rudder') };
  });
  const engines = [-1, 1].map((side) => {
    const engine = new THREE.Group();
    engine.position.copy(ROOK_ENGINE);
    engine.position.x *= side;
    engine.scale.set(0.42, 0.42, 0.7);
    g.add(engine);
    return roundBurner(engine);
  });
  const strobe = part(g, new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, -0.75, 3);
  g.traverse((o) => {
    if (o.isMesh && (o.material === paint || o.material === materials.plain)) o.castShadow = o.receiveShadow = true;
  });
  const mist = new WingVapor('rook');
  mist.mesh.layers.set(COCKPIT_LAYER);
  g.add(mist.group);
  return { group: g, attack: true, craft: 'rook', sides, engines, strobe, mist, paint, bombY: -0.8, tips: tips(7.95, 0.03, 1.2) };
}

// The very first jets (src/old). Nothing on them moves.
async function firstModel(attack) {
  const { firstJet } = await import('./old/first-jets.js');
  const g = firstJet(attack);
  const engines = [-0.72, 0.72].map((x) => {
    const engine = new THREE.Group();
    engine.position.set(x, -0.02, 9.1);
    engine.scale.set(0.55, 0.55, 0.8);
    g.add(engine);
    return roundBurner(engine);
  });
  // The body would hide the view from the cockpit.
  g.children[0].layers.set(COCKPIT_LAYER);
  const strobe = part(g, new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0, -0.75, 4);
  const mist = new WingVapor('fighter');
  mist.mesh.layers.set(COCKPIT_LAYER);
  g.add(mist.group);
  return { group: g, attack: true, sides: [], engines, strobe, mist, tips: tips(6.8, -0.18, 4.6) };
}

// The model of one jet of the roster (roster.js), or null when its files cannot be loaded.
export async function loadJet(id) {
  let model = null;
  if (id === 'stealth') {
    const parts = await loadStealth();
    model = parts && buildStealth(parts);
  } else if (id === 'rook') {
    const parts = await loadCraft('rook');
    model = parts && buildRook(parts);
  } else if (Object.hasOwn(STRIKE, id)) {
    const parts = await loadStrike(id);
    model = parts && buildStrike(parts);
  } else if (Object.hasOwn(FLEET, id)) {
    const parts = await loadFleet(id);
    model = parts && buildFleet(parts);
  } else if (id === 'fighter1' || id === 'attack1') model = await firstModel(id === 'attack1');
  else model = buildModel(id === 'attack2');
  if (model) model.id = id;
  return model;
}
// The one built in code, for when files do not arrive.
export function plainJet(type) {
  return Object.assign(buildModel(type === 'attack'), { id: type === 'attack' ? 'attack2' : 'fighter2' });
}

// Cockpit seen from the pilot's seat: a dark panel under the HUD with a button block and a
// small green screen, the HUD glass on two posts, and the canopy sills.
function buttonPanelTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 200;
  const g = c.getContext('2d');
  g.fillStyle = '#16181a';
  g.fillRect(0, 0, c.width, c.height);
  const labels = [['NAV', 'COM1', 'COM2', 'IFF', 'LIST'], ['A-A', 'A-G', 'RTN', 'SEQ', '+/-']];
  labels.forEach((row, r) => row.forEach((label, i) => {
    const x = 18 + i * 98;
    const y = 18 + r * 92;
    g.fillStyle = '#2a2e32';
    g.fillRect(x, y, 80, 70);
    g.strokeStyle = '#4a5055';
    g.lineWidth = 3;
    g.strokeRect(x + 1.5, y + 1.5, 77, 67);
    g.fillStyle = '#c9cfd2';
    g.font = 'bold 20px B612, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x + 40, y + 35);
  }));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PANEL_KEYS = new THREE.MeshStandardMaterial({ color: '#4a5055', roughness: 0.7 });

function buildCockpit() {
  const g = new THREE.Group();
  if (typeof document === 'undefined') return { group: g, glass: [], display: null };
  const dark = new THREE.MeshStandardMaterial({ color: '#1b1e21', roughness: 0.85, metalness: 0.2 });
  const E = EYE;

  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.42), dark);
  shield.position.set(0, E.y - 0.47, E.z - 0.78);
  g.add(shield);

  const buttons = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.22),
    new THREE.MeshStandardMaterial({ map: buttonPanelTexture(), roughness: 0.8 }),
  );
  buttons.position.set(-0.1, E.y - 0.47, E.z - 0.567);
  g.add(buttons);

  // The small green screen shows live flight data.
  const screen = document.createElement('canvas');
  screen.width = 320;
  screen.height = 200;
  const screenTex = new THREE.CanvasTexture(screen);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  display.position.set(0.31, E.y - 0.46, E.z - 0.566);
  g.add(display);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.38, 0.022), dark);
    post.position.set(side * 0.237, E.y - 0.13, E.z - 0.78);
    post.rotation.x = -0.1;
    g.add(post);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.5), dark);
    sill.position.set(side * 0.5, E.y - 0.36, E.z - 0.15);
    g.add(sill);
  }

  // Floor, walls and seat. The jet's own body is hidden in this view, so without them you
  // would look straight through it.
  const tubMat = new THREE.MeshStandardMaterial({ color: '#25292c', roughness: 0.9, metalness: 0.1, side: THREE.BackSide });
  const box = (w, h, d, x, y, z, material = dark) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, E.y + y, E.z + z);
    g.add(mesh);
    return mesh;
  };
  const tub = box(1.04, 0.62, 1.88, 0, -0.71, 0, tubMat); // open at the top
  tub.geometry.setIndex([...tub.geometry.index.array].filter((_, i) => Math.floor(i / 6) !== 2));
  box(1.04, 0.72, 0.06, 0, -0.62, 0.92); // behind the seat
  for (const side of [-1, 1]) {
    box(0.2, 0.3, 1.6, side * 0.41, -0.7, 0.05); // side consoles
    for (let i = 0; i < 3; i++) box(0.13, 0.012, 0.2, side * 0.41, -0.545, -0.5 + i * 0.27, tubMat).material = PANEL_KEYS;
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 4, 12), PILOT);
    thigh.position.set(side * 0.13, E.y - 0.66, E.z - 0.12);
    thigh.rotation.x = Math.PI / 2 - 0.12;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.36, 4, 12), PILOT);
    shin.position.set(side * 0.14, E.y - 0.82, E.z - 0.5);
    shin.rotation.x = 0.55;
    g.add(thigh, shin);
  }
  box(0.44, 0.12, 0.6, 0, -0.84, 0.16, PILOT); // seat
  box(0.44, 0.62, 0.1, 0, -0.55, 0.5, PILOT);
  box(0.035, 0.3, 0.035, 0, -0.74, -0.34).rotation.x = -0.15; // stick between the knees
  box(0.05, 0.11, 0.05, 0, -0.56, -0.36).rotation.x = -0.15;

  // HUD glass: a faint pane with a thin frame and a curved top. The HUD is drawn only inside it.
  const outline = new THREE.Shape();
  // Top stays put; the glass reaches further down.
  outline.moveTo(-0.23, -0.27);
  outline.lineTo(0.23, -0.27);
  outline.lineTo(0.23, 0.09);
  outline.quadraticCurveTo(0, 0.21, -0.23, 0.09);
  outline.lineTo(-0.23, -0.27);
  const pts = outline.getPoints(16);
  const glassGroup = new THREE.Group();
  // Centered a little above eye level, so the gun reticle sits mid-glass with room above.
  glassGroup.position.set(0, E.y + 0.04, E.z - 0.78);
  glassGroup.rotation.x = -0.1;
  glassGroup.add(new THREE.Mesh(
    new THREE.ShapeGeometry(outline, 16),
    new THREE.MeshBasicMaterial({ color: '#a8d8cc', transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }),
  ));
  glassGroup.add(new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: '#c9d1d0', transparent: true, opacity: 0.55 }),
  ));
  g.add(glassGroup);
  const glass = pts.map((p) => new THREE.Vector3(p.x, p.y, 0).applyMatrix4(
    new THREE.Matrix4().compose(glassGroup.position, new THREE.Quaternion().setFromEuler(glassGroup.rotation), new THREE.Vector3(1, 1, 1)),
  ));

  g.traverse((o) => o.layers.set(COCKPIT_VIEW_LAYER));
  return { group: g, glass, display: { canvas: screen, texture: screenTex } };
}

// Put a paint on a jet's model, if it has more than one.
export function paintJet({ paint, craft }, name) {
  if (!paint) return;
  if (craft) paintCraft(paint, craft, name);
  else paintWith(paint, name);
}

const _p = new THREE.Vector3();

export class Jet {
  // stock: the fighter the enemy jets are copies of, see loadJet. We start in it.
  constructor(scene, stock = plainJet('fighter')) {
    this.group = new THREE.Group();
    this.stock = stock;
    stock.tips ??= tips(FIGHTER_TIP, -0.07, 2.52);
    this.bombsOnWings = [];
    this.setModel('fighter', stock);
    this.flame = 0.4;
    this.trails = [new Trail(scene), new Trail(scene)];
    scene.add(this.group);
    const cockpit = buildCockpit();
    this.group.add(cockpit.group);
    this.glassLocal = cockpit.glass;
    this.glassWorld = cockpit.glass.map((p) => p.clone());
    this.display = cockpit.display;
  }

  // Fly this model. type: fighter or attack.
  setModel(type, model) {
    model.tips ??= type === 'attack' ? tips(6.8, -0.18, 6.73) : tips(FIGHTER_TIP, -0.07, 2.52);
    this.model?.group.removeFromParent();
    this.type = type;
    this.model = model;
    this.group.add(model.group);
    for (const b of this.bombsOnWings) b.position.y = model.bombY ?? -0.62;
    this.setBombCount(this.bombsOnWings.length);
  }

  // The attack jet carries up to four bombs under the wings, outer pylons first.
  mountBombs(geometry, material) {
    for (const [x, z] of [[-3.7, 1.1], [3.7, 1.1], [-2.4, 0.7], [2.4, 0.7]]) {
      const b = new THREE.Mesh(geometry, material);
      b.position.set(x, this.model.bombY ?? -0.62, z);
      b.castShadow = true;
      b.visible = false;
      this.group.add(b);
      this.bombsOnWings.push(b);
    }
  }

  // Show as many bombs on the wings as are left (they drop alternating sides).
  setBombCount(n) {
    const count = this.type === 'attack' && !this.model.stores ? n : 0; // the strike jets carry their own
    this.bombsOnWings.forEach((b, i) => (b.visible = i < count));
  }

  // Our own paint. The jets with one paint only keep it.
  setSkin(name) {
    paintJet(this.model, name);
  }

  // HUD glass outline in world space, for clipping the HUD in cockpit view.
  glassPoints() {
    this.group.updateMatrixWorld();
    this.glassLocal.forEach((p, i) => this.glassWorld[i].copy(p).applyMatrix4(this.group.matrixWorld));
    return this.glassWorld;
  }

  // Draw lines of text on the small green cockpit screen.
  setDisplay(lines) {
    if (!this.display) return;
    const { canvas, texture } = this.display;
    const g = canvas.getContext('2d');
    g.fillStyle = '#020702';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#7dff6a';
    g.font = 'bold 30px "B612 Mono", monospace';
    g.textBaseline = 'top';
    lines.slice(0, 5).forEach((l, i) => g.fillText(l, 14, 12 + i * 37));
    texture.needsUpdate = true;
  }

  sync(fm, cmd) {
    const g = this.group;
    g.position.copy(fm.position);
    g.quaternion.copy(fm.quaternion);
    const { pitch, roll, yaw = 0 } = cmd;
    const { sides, engines } = this.model;
    for (let i = 0; i < sides.length; i++) {
      const { stab, flap, aileron, rudder } = sides[i];
      const side = i === 0 ? -1 : 1;
      stab.rotation.x = -pitch * 0.3 - side * roll * 0.2;
      if (!rudder) continue; // the older attack jet has canards only
      // Roll raises the trailing edge on the descending wing. Both rudders steer the same way.
      flap.pivot.quaternion.setFromAxisAngle(flap.axis, -pitch * 0.17 - side * roll * 0.23);
      aileron.pivot.quaternion.setFromAxisAngle(aileron.axis, -side * roll * 0.42);
      rudder.pivot.quaternion.setFromAxisAngle(rudder.axis, side * yaw * 0.44);
    }

    const now = performance.now() * 0.001;
    const dt = this.lastSync == null ? 1 / 60 : Math.min(0.1, now - this.lastSync);
    this.lastSync = now;
    const target = fm.boost ? 1 : fm.throttle > 0 ? 0.62 : fm.throttle < 0 ? 0.12 : 0.4;
    this.flame += (target - this.flame) * (this.model.attack ? 0.12 : 1 - Math.exp(-8 * dt));
    const intensity = THREE.MathUtils.smoothstep(this.flame, 0.62, 0.94);
    if (!this.model.attack) {
      for (const burner of engines) updateBurner(burner, this.flame, intensity, now);
    } else {
      for (const { flame: f, glow } of engines) {
        glow.material.opacity = 0.985 * THREE.MathUtils.smoothstep(this.flame, 0.52, 1);
        f.scale.set(1.68, 1.68, 0.72 * this.flame ** 1.6 * (0.92 + Math.random() * 0.08));
        f.visible = intensity > 0;
        f.children[0].material.opacity = 0.23 * intensity;
        f.children[1].material.opacity = 0.32 * intensity;
      }
    }
    this.model.strobe.visible = now % 1.4 < 0.09;
    g.updateMatrixWorld();

    const { mist } = this.model;
    mist.update(fm, now);
    this.trails.forEach((t, i) => t.push(_p.copy(this.model.tips[i]).applyMatrix4(g.matrixWorld), mist.amount, now));
  }

  reset(fm) {
    this.group.visible = true;
    this.model.mist.amount = 0;
    this.flame = 0.4;
    this.sync(fm, { pitch: 0, roll: 0 });
    this.trails.forEach((t, i) => t.reset(_p.copy(this.model.tips[i]).applyMatrix4(this.group.matrixWorld)));
  }

  hide() {
    this.group.visible = false;
    this.model.mist.amount = 0;
    this.trails.forEach((t) => t.hide());
  }
}

// A copy of a material that keeps its shader changes.
function copyMaterial(m, tint) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile;
  if (Object.hasOwn(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
  if (tint) c.color.multiply(tint);
  return c;
}

// The still parts of the fighter, merged by material so an enemy is cheap to draw. Painted
// parts with markings stay whole, because their markings are placed by position.
const botParts = new Map(); // by paint
function stillParts(model, color) {
  if (botParts.has(color)) return botParts.get(color);
  const tint = new THREE.Color(color);
  const moving = new Set([model.strobe, model.mist.group]);
  for (const { engine } of model.engines) moving.add(engine);
  for (const { stab, flap, aileron, rudder } of model.sides) {
    moving.add(stab).add(flap.pivot).add(aileron.pivot).add(rudder.pivot);
  }
  const inverse = new THREE.Matrix4();
  model.group.updateWorldMatrix(true, true);
  inverse.copy(model.group.matrixWorld).invert();
  const whole = [];
  const loose = new Map();
  const visit = (o) => {
    if (moving.has(o)) return;
    const m = o.material;
    // Skip the nose copy made for the cockpit view, and the tiny wingtip lights.
    if (o.isMesh && !o.layers.isEnabled(COCKPIT_VIEW_LAYER) && !m.isMeshBasicMaterial) {
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld);
      if (m.map) whole.push({ geometry: o.geometry, material: m, matrix });
      else {
        const key = m === PAINT || m.transparent || m.side === THREE.DoubleSide ? m : DARK;
        const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(matrix);
        const { position, normal, uv } = geo.attributes;
        const clean = new THREE.BufferGeometry();
        const flip = matrix.determinant() < 0; // the mirrored left side
        for (const [name, a, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) {
          const out = new Float32Array(position.count * size);
          if (a) {
            for (let i = 0; i < position.count; i++) {
              const from = flip ? i - (i % 3) + (2 - (i % 3)) : i;
              for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(from, k);
            }
          }
          clean.setAttribute(name, new THREE.BufferAttribute(out, size));
        }
        if (!loose.has(key)) loose.set(key, []);
        loose.get(key).push(clean);
      }
    }
    o.children.forEach(visit);
  };
  if (!model.still) visit(model.group);
  const paints = new Map();
  const paint = (m) => {
    if (m === model.paint && m) m = model.gray;
    if (m !== PAINT && !m.map) return m;
    if (!paints.has(m)) paints.set(m, copyMaterial(m, tint));
    return paints.get(m);
  };
  const parts = {
    paint,
    list: model.still ? model.still.map((p) => ({ ...p, material: paint(p.material) })) : [
      ...whole.map((p) => ({ ...p, material: paint(p.material) })),
      ...[...loose].map(([m, geos]) => ({ geometry: mergeGeometries(geos), material: paint(m), matrix: new THREE.Matrix4() })),
    ],
  };
  botParts.set(color, parts);
  return parts;
}

// An enemy fighter: our model in a warmer paint, with its own burner, vapor and wingtip trails.
const ENEMY_TINT = '#d8bd95';
export class EnemyJet {
  constructor(scene, jet, color = ENEMY_TINT) {
    const source = jet.stock;
    const { list, paint } = stillParts(source, color);
    this.group = new THREE.Group();
    for (const { geometry, material, matrix } of list) {
      const mesh = part(this.group, geometry, material, 0, 0, 0);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrix);
      mesh.castShadow = mesh.receiveShadow = true;
    }
    const sides = source.sides.map(({ stab, flap, aileron, rudder }) => {
      const half = new THREE.Group();
      half.scale.copy(stab.parent.scale);
      this.group.add(half);
      const copy = pivot => {
        const joint = pivot.clone();
        joint.traverse(o => { if (o.isMesh) o.material = paint(o.material); });
        half.add(joint);
        return joint;
      };
      const panel = p => ({ pivot: copy(p.pivot), axis: p.axis });
      return { stab: copy(stab), flap: panel(flap), aileron: panel(aileron), rudder: panel(rudder) };
    });
    const engines = source.engines.map(src => {
      const engine = src.engine.clone();
      const glow = engine.children[src.engine.children.indexOf(src.glow)];
      const flame = engine.children[src.engine.children.indexOf(src.flame)];
      glow.material = glow.material.clone();
      flame.material = flame.material.clone();
      this.group.add(engine);
      return { engine, glow, flame };
    });
    const strobe = source.strobe.clone();
    const mist = new WingVapor(source.vapor || 'fighter', 0.6); // seen from our cockpit too
    this.group.add(strobe, mist.group);
    this.model = { attack: false, sides, engines, strobe, mist, tips: source.tips };
    this.flame = 0.4;
    this.trails = [new Trail(scene), new Trail(scene)];
    scene.add(this.group);
  }
}
for (const k of ['sync', 'reset', 'hide']) EnemyJet.prototype[k] = Jet.prototype[k];
