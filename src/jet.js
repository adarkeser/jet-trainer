// Jet model built in code (no downloaded assets), plus afterburner, wingtip trails and the crash effect.
// Nose is -Z, up is +Y, right is +X. About 18 m long, 13.6–14.8 m span.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { body } from './airframes.js';
import { dorsalMap, surfaceMap } from './livery.js';

export const COCKPIT_LAYER = 1; // pilot, seat, canopy: chase view only
export const COCKPIT_VIEW_LAYER = 2; // panel, HUD glass, frame: cockpit view only

// Where the cockpit camera sits, in jet space. The cockpit parts are placed around it.
export const EYE = new THREE.Vector3(0, 0.95, -3.4);

// Surface grain and finish stay fixed to the airframe.
function camoPaint() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.34, roughness: 0.32, envMapIntensity: 0.85 });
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

// Tapered surface with a NACA 00xx section. The span runs along +X from the root.
function wing({ rootChord, tipChord, span, rootLE, tipLE, thick = 0.05, tipThick = thick, rise = 0, breaks = [], n = 16 }) {
  const us = [];
  for (let i = 0; i <= n; i++) us.push((1 - Math.cos((Math.PI * i) / n)) / 2);
  const half = (u, t) => 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  const sections = [
    { x: 0, le: rootLE, c: rootChord, y: 0, t: thick },
    ...breaks.map(([x, le, end, y, t]) => ({ x, le, c: end - le, y, t })),
    { x: span, le: tipLE, c: tipChord, y: rise, t: tipThick },
  ];
  const pos = [];
  for (const s of sections) {
    for (let i = 0; i <= n; i++) pos.push(s.x, s.y + half(us[i], s.t) * s.c, s.le + us[i] * s.c);
    for (let i = n - 1; i >= 1; i--) pos.push(s.x, s.y - half(us[i], s.t) * s.c, s.le + us[i] * s.c);
  }
  const ring = 2 * n;
  const idx = [];
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < ring; i++) {
      const a = j * ring + i;
      const a1 = j * ring + (i + 1) % ring;
      idx.push(a, a1, a + ring, a1, a1 + ring, a + ring);
    }
  }
  const tip = sections.at(-1);
  const base = (sections.length - 1) * ring;
  const center = pos.length / 3;
  pos.push(tip.x, tip.y, tip.le + tip.c * 0.4);
  for (let i = 0; i < ring; i++) idx.push(center, base + i, base + ((i + 1) % ring));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = [];
  for (const section of sections) {
    for (let i = 0; i < ring; i++) uv.push(us[Math.min(i, ring - i)], section.c);
  }
  uv.push(0.4, tip.c);
  geo.userData = { span, rootLE, tipLE, rootChord, tipChord };
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Extra sections shape the wing roots, clipped tips and control surface breaks.
// Each intermediate section is [span position, leading z, trailing z, rise, thickness].
const FIGHTER_TIP = 7.4;
const WING = wing({ rootChord: 9.3, tipChord: 1.2, span: 5.9, rootLE: -3.75, tipLE: 1.32,
  thick: 0.095, tipThick: 0.068, rise: -0.16, breaks: [
    [1.35, -2.88, 5.23, 0.03, 0.079], [1.75, -2.65, 4.87, 0.02, 0.062],
    [4.94, 0.31, 3.08, -0.12, 0.052], [5.7, 1.02, 2.68, -0.15, 0.06],
  ] });
const DELTA = wing({ rootChord: 8.54, tipChord: 1.25, span: 5.9, rootLE: -2.67, tipLE: 4.13,
  thick: 0.092, tipThick: 0.073, rise: -0.12, breaks: [
    [0.85, -2.15, 5.83, 0.02, 0.073], [1.65, -1.37, 5.74, 0.015, 0.053],
    [1.7, -0.96, 5.73, 0.01, 0.052], [3.7, 1.28, 5.61, -0.04, 0.044],
    [3.74, 1.65, 5.42, -0.045, 0.044], [5.64, 3.85, 5.38, -0.11, 0.062],
  ] });
const CANARD = wing({ rootChord: 2.31, tipChord: 0.44, span: 2.54, rootLE: -1.18, tipLE: 0.56,
  thick: 0.075, tipThick: 0.15, rise: -0.25, breaks: [[2.33, 0.34, 1.05, -0.22, 0.10]] });
const STAB = wing({ rootChord: 3.98, tipChord: 0.87, span: 3.76, rootLE: -1.96, tipLE: 0.39,
  rise: -0.28, breaks: [[2.96, -0.08, 1.61, -0.24, 0.055]] });
const FIN = wing({ rootChord: 5.22, tipChord: 1.14, span: 3.68, rootLE: 2.63, tipLE: 6.17,
  thick: 0.075, breaks: [[0.75, 3.63, 7.85, 0, 0.058], [3.42, 5.86, 7.58, 0, 0.055]] });
const TAIL = wing({ rootChord: 6.25, tipChord: 1.39, span: 3.58, rootLE: 2.24, tipLE: 7.04,
  thick: 0.078, breaks: [[0.64, 3.81, 8.28, 0, 0.06], [2.82, 6.44, 8.17, 0, 0.058],
    [3.14, 6.72, 8.53, 0, 0.063], [3.49, 6.99, 8.53, 0, 0.055]] });

const ATTACK_PAINT = camoPaint();
ATTACK_PAINT.color.setRGB(1.4, 1.44, 1.48);

function mappedPaint(map, attack, projection) {
  const material = camoPaint();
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

function buildSide(g, attack, paint, wingPaint, finPaint) {
  const mainWing = part(g, attack ? DELTA : WING, wingPaint, 0.9, attack ? -0.06 : 0.09, 0);
  if (!attack) mainWing.scale.x = (FIGHTER_TIP - 0.9) / WING.userData.span;
  inlet(g, attack, paint);
  const shoulder = wing({ rootChord: 6.6, tipChord: 0.48, span: attack ? 1.34 : 2.03,
    rootLE: attack ? -4.06 : -5.38, tipLE: attack ? -1.55 : -2.04, thick: 0.085, rise: -0.21 });
  part(g, shoulder, paint, 0.65, 0.31, 0);
  const stab = new THREE.Group();
  stab.position.set(...(attack ? [0.94, 0.44, -2.25] : [1.29, 0.06, 7.28]));
  stab.add(new THREE.Mesh(attack ? CANARD : STAB, paint));
  g.add(stab);
  if (attack) {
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
    part(g, FIN, finPaint, 1.48, 0.28, 0).rotation.z = 1.085;
    const fillet = loft([[2.45, 0.055, 0.05, 0.05, 2], [4.22, 0.36, 0.4, 0.24, 2],
      [6.25, 0.33, 0.32, 0.26, 2], [8.18, 0.05, 0.04, 0.05, 2]], 24, true);
    part(g, fillet, paint, 1.55, 0.33, 0);
  }
  const nav = new THREE.MeshBasicMaterial({ color: g.scale.x < 0 ? '#ff3b30' : '#34ff7a' });
  part(g, new THREE.SphereGeometry(0.08, 8, 6), nav, attack ? 6.8 : FIGHTER_TIP, attack ? -0.18 : -0.07, attack ? 2.97 : 1.6);
  return stab;
}

// Colors above 1 are brighter than white, so High mode's bloom makes them glow.
function flameMat(color, opacity, boost = 2) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}

// Curved sheets follow the swept leading edges. Noise moves aft through
// the density envelope while load factor controls how much mist forms.
function wingMist(attack) {
  const geo = new THREE.PlaneGeometry(1, 1, 20, 16);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const x = 1.05 + u * 5.3;
    const front = attack ? -3.1 + u * 6.5 : -3.8 + u * 4.2;
    const length = (attack ? 8.9 : 8.5) - u * 5.6;
    const y = 0.22 + (1 - u) * (0.64 + 0.57 * Math.sin(v * Math.PI)) + 0.13 * v;
    position.setXYZ(i, x, y, front + length * v);
  }
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      uniform float strength, time;
      varying vec2 vUv;
      #include <logdepthbuf_pars_fragment>
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float mist(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vec2(vUv.x * 8.0, vUv.y * 5.0 - time * 4.5);
        float n = mist(p) * 0.58 + mist(p*2.4) * 0.28 + mist(p*5.3) * 0.14;
        vec2 edge = smoothstep(vec2(0), vec2(0.27,0.19), vUv)
                  * (1.0 - smoothstep(vec2(0.43,0.28),vec2(1),vUv));
        gl_FragColor = vec4(0.69,0.82,0.94, strength * edge.x * edge.y * smoothstep(0.14,0.84,n));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass = true;
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const sheet = part(group, geo, material, 0, 0, 0);
    sheet.scale.x = side;
    sheet.layers.set(COCKPIT_LAYER);
  }
  return { group, uniforms: material.uniforms };
}

function buildModel(attack) {
  const g = new THREE.Group();
  const paint = attack ? ATTACK_PAINT : PAINT;
  const wingPaint = markedPaint(attack ? DELTA : WING, attack);
  const finPaint = markedPaint(attack ? TAIL : FIN, attack, true);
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

  const stabs = [-1, 1].map(side => {
    const half = new THREE.Group();
    half.scale.x = side;
    g.add(half);
    return buildSide(half, attack, paint, wingPaint, finPaint);
  });

  const outerGeo = new THREE.CylinderGeometry(0.245, 0.42, 4.2, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 2.1);
  const innerGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.6, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.3);
  const glowGeo = new THREE.CircleGeometry(0.46, 20);
  const flames = [];
  const glows = [];
  const liner = new THREE.MeshStandardMaterial({ color: '#151519', side: THREE.DoubleSide });
  const radius = attack ? 0.82 : 0.76;
  const lip = attack ? 0.76 : 0.83;
  for (const x of attack ? [0] : [-0.845, 0.845]) {
    const engine = new THREE.Group();
    engine.position.set(x, -0.02, 8.4);
    engine.scale.set(radius, radius, 1);
    g.add(engine);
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
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: '#ff7a2e', transparent: true, fog: false }));
    glow.position.z = 0.48;
    glow.scale.setScalar(1.76);
    engine.add(glow);
    glows.push(glow);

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
    flames.push(flame);
  }

  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, -0.5, 4);
  g.add(strobe);

  g.traverse((o) => {
    if (o.isMesh && !(o.material.blending === THREE.AdditiveBlending) && !o.material.isMeshBasicMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  const mist = wingMist(attack);
  g.add(mist.group);
  return { group: g, stabs, flames, glows, strobe, mist };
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

class Trail {
  constructor(scene, n = 90) {
    this.n = n;
    this.positions = new Float32Array(n * 3);
    const colors = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      colors.set([1, 1, 1, Math.pow(1 - i / n, 1.5)], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    this.attr = new THREE.BufferAttribute(this.positions, 3);
    geo.setAttribute('position', this.attr);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    this.material = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
    this.line = new THREE.Line(geo, this.material);
    this.line.frustumCulled = false;
    scene.add(this.line);
  }

  reset(p) {
    for (let i = 0; i < this.n; i++) this.positions.set([p.x, p.y, p.z], i * 3);
    this.attr.needsUpdate = true;
    this.material.opacity = 0;
  }

  push(p, opacity) {
    this.positions.copyWithin(3, 0, (this.n - 1) * 3);
    this.positions[0] = p.x;
    this.positions[1] = p.y;
    this.positions[2] = p.z;
    this.attr.needsUpdate = true;
    this.material.opacity += (opacity - this.material.opacity) * 0.15;
  }
}

const _p = new THREE.Vector3();
const tips = (span, y, z) => [-span, span].map(x => new THREE.Vector3(x, y, z));

export class Jet {
  constructor(scene) {
    this.group = new THREE.Group();
    this.models = { fighter: buildModel(false), attack: buildModel(true) };
    this.models.fighter.tips = tips(FIGHTER_TIP, -0.07, 2.52);
    this.models.attack.tips = tips(6.8, -0.18, 6.73);
    this.group.add(this.models.fighter.group, this.models.attack.group);
    this.bombsOnWings = [];
    this.setType('fighter');
    this.flame = 0.4;
    this.trails = [new Trail(scene), new Trail(scene)];
    scene.add(this.group);
    const cockpit = buildCockpit();
    this.group.add(cockpit.group);
    this.glassLocal = cockpit.glass;
    this.glassWorld = cockpit.glass.map((p) => p.clone());
    this.display = cockpit.display;
  }

  // The attack jet carries up to four bombs under the wings, outer pylons first.
  mountBombs(geometry, material) {
    const spots = [[-3.7, -0.62, 1.1], [3.7, -0.62, 1.1], [-2.4, -0.62, 0.7], [2.4, -0.62, 0.7]];
    for (const [x, y, z] of spots) {
      const b = new THREE.Mesh(geometry, material);
      b.position.set(x, y, z);
      b.castShadow = true;
      b.visible = false;
      this.group.add(b);
      this.bombsOnWings.push(b);
    }
  }

  setType(type) {
    const attack = type === 'attack';
    this.type = type;
    this.models.fighter.group.visible = !attack;
    this.models.attack.group.visible = attack;
    this.model = attack ? this.models.attack : this.models.fighter;
    this.setBombCount(attack ? this.bombsOnWings.length : 0);
  }

  // Show as many bombs on the wings as are left (they drop alternating sides).
  setBombCount(n) {
    const count = this.type === 'attack' ? n : 0;
    this.bombsOnWings.forEach((b, i) => (b.visible = i < count));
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
    g.updateMatrixWorld();

    this.model.stabs[0].rotation.x = -cmd.pitch * 0.3 + cmd.roll * 0.2;
    this.model.stabs[1].rotation.x = -cmd.pitch * 0.3 - cmd.roll * 0.2;

    const target = fm.boost ? 1 : fm.throttle > 0 ? 0.62 : fm.throttle < 0 ? 0.12 : 0.4;
    this.flame += (target - this.flame) * 0.12;
    for (const f of this.model.flames) {
      f.scale.set(1.68, 1.68, 0.72 * this.flame ** 1.6 * (0.92 + Math.random() * 0.08));
      const intensity = THREE.MathUtils.smoothstep(this.flame, 0.62, 0.94);
      f.visible = intensity > 0;
      f.children[0].material.opacity = 0.23 * intensity;
      f.children[1].material.opacity = 0.32 * intensity;
    }
    for (const glow of this.model.glows) glow.material.opacity = 0.985 * THREE.MathUtils.smoothstep(this.flame, 0.52, 1);
    this.model.strobe.visible = performance.now() % 1400 < 90;

    const mist = this.model.mist;
    const load = THREE.MathUtils.smoothstep(fm.g, 1.85, 5.2);
    mist.group.visible = load > 0.01;
    mist.uniforms.strength.value = load * 0.96;
    mist.uniforms.time.value = performance.now() * 0.001;
    const vapor = THREE.MathUtils.smoothstep(fm.g, 4.5, 8);
    this.trails.forEach((t, i) => t.push(_p.copy(this.model.tips[i]).applyMatrix4(g.matrixWorld), vapor * 0.8));
  }

  reset(fm) {
    this.group.visible = true;
    this.sync(fm, { pitch: 0, roll: 0 });
    this.trails.forEach((t, i) => t.reset(_p.copy(this.model.tips[i]).applyMatrix4(this.group.matrixWorld)));
  }

  hide() {
    this.group.visible = false;
    this.trails.forEach((t) => (t.material.opacity = 0));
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
let enemyParts = null;
function stillParts(model) {
  if (enemyParts) return enemyParts;
  const tint = new THREE.Color(ENEMY_TINT);
  const moving = new Set([...model.stabs, ...model.flames, ...model.glows, model.strobe, model.mist.group]);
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
  visit(model.group);
  const paints = new Map();
  const paint = (m) => {
    if (m !== PAINT && !m.map) return m;
    if (!paints.has(m)) paints.set(m, copyMaterial(m, tint));
    return paints.get(m);
  };
  enemyParts = {
    paint,
    list: [
      ...whole.map((p) => ({ ...p, material: paint(p.material) })),
      ...[...loose].map(([m, geos]) => ({ geometry: mergeGeometries(geos), material: paint(m), matrix: new THREE.Matrix4() })),
    ],
  };
  return enemyParts;
}

// An enemy fighter: our model in a warmer paint, with its own burner, vapor and wingtip trails.
const ENEMY_TINT = '#d8bd95';
export class EnemyJet {
  constructor(scene, jet) {
    const source = jet.models.fighter;
    const { list, paint } = stillParts(source);
    this.group = new THREE.Group();
    for (const { geometry, material, matrix } of list) {
      const mesh = part(this.group, geometry, material, 0, 0, 0);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(matrix);
      mesh.castShadow = mesh.receiveShadow = true;
    }
    const stabs = source.stabs.map((s) => {
      const half = new THREE.Group();
      half.scale.copy(s.parent.scale);
      const stab = s.clone(true);
      stab.traverse((o) => { if (o.isMesh) o.material = paint(o.material); });
      half.add(stab);
      this.group.add(half);
      return stab;
    });
    const glows = [];
    const flames = source.flames.map((f, i) => {
      const engine = new THREE.Group();
      engine.position.copy(f.parent.position);
      engine.scale.copy(f.parent.scale);
      const glow = source.glows[i].clone();
      glow.material = glow.material.clone();
      const flame = f.clone(true);
      for (const mesh of flame.children) mesh.material = copyMaterial(mesh.material);
      engine.add(glow, flame);
      this.group.add(engine);
      glows.push(glow);
      return flame;
    });
    const strobe = source.strobe.clone();
    const mist = wingMist(false);
    for (const sheet of mist.group.children) sheet.layers.set(0); // seen from our cockpit too
    this.group.add(strobe, mist.group);
    this.model = { stabs, flames, glows, strobe, mist, tips: source.tips };
    this.flame = 0.4;
    this.trails = [new Trail(scene), new Trail(scene)];
    scene.add(this.group);
  }
}
for (const k of ['sync', 'reset', 'hide']) EnemyJet.prototype[k] = Jet.prototype[k];

export class Explosion {
  constructor(scene) {
    this.group = new THREE.Group();
    this.fire = new THREE.Mesh(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb35c').multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.smoke = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshLambertMaterial({ color: '#4a4642', transparent: true, depthWrite: false }),
    );
    this.group.add(this.smoke, this.fire);
    this.group.visible = false;
    this.t = 0;
    scene.add(this.group);
  }

  start(pos, size = 1) {
    this.group.position.copy(pos);
    this.group.scale.setScalar(size);
    this.t = 0;
    this.group.visible = true;
    this.update(0);
  }

  stop() {
    this.group.visible = false;
  }

  update(dt) {
    if (!this.group.visible) return;
    this.t += dt;
    const t = this.t;
    this.fire.scale.setScalar(4 + Math.min(t, 0.9) * 50);
    this.fire.material.opacity = Math.max(0, 1 - t / 0.9);
    this.smoke.scale.setScalar(3 + Math.min(t, 3) * 14);
    this.smoke.position.y = t * 6;
    this.smoke.material.opacity = 0.75 * Math.max(0, 1 - t / 5);
  }
}
