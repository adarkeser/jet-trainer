// The first fighter and attack jet, as they were on 2026-10-20 (commit a7a8d8d). Only the hangar
// shows them. Model only: no flames, cockpit or moving parts.
// Nose is -Z, up is +Y, right is +X.
import * as THREE from 'three';
import { COCKPIT_LAYER } from '../jet.js';

// Two-tone grey camo and panel lines, computed from object-space position so no UVs are needed.
function camoPaint() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.25, roughness: 0.52, envMapIntensity: 0.7 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvObjN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vObj;
varying vec3 vObjN;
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
  vec3 camo = cn < 0.43 ? vec3(0.25, 0.28, 0.31) : (cn < 0.6 ? vec3(0.38, 0.42, 0.46) : vec3(0.54, 0.58, 0.61));
  float under = smoothstep(0.15, -0.45, vObjN.y);
  camo = mix(camo, vec3(0.6, 0.63, 0.66), under);
  float lz = abs(fract(vObj.z * 0.42 + 0.25) - 0.5);
  float lx = abs(fract(vObj.x * 0.55 + 0.1) - 0.5);
  float panel = mix(0.86, 1.0, smoothstep(0.004, 0.012, min(lz, lx)));
  diffuseColor.rgb *= camo * panel;
}`);
  };
  return m;
}

let PAINT; // each jet built here gets its own
const DARK = new THREE.MeshStandardMaterial({ color: '#2f3439', metalness: 0.5, roughness: 0.5 });
const METAL = new THREE.MeshStandardMaterial({ color: '#6c6660', metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
const GLASS = new THREE.MeshPhysicalMaterial({
  color: '#d4b067', metalness: 0.9, roughness: 0.04, transparent: true, opacity: 0.6, envMapIntensity: 2.2,
});
const STORE = new THREE.MeshStandardMaterial({ color: '#d9dcdc', metalness: 0.2, roughness: 0.45 });
const PILOT = new THREE.MeshStandardMaterial({ color: '#2a2e2a', roughness: 0.7 });

// Body of revolution with super-ellipse sections. Each station: [z, halfWidth, top, bottom, shape, yOffset].
// shape 2 is an ellipse, below 2 gives sharp chines, above 2 gives a boxy section.
export function loft(stations, segs = 40, capEnd = false) {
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
function wing({ rootChord, tipChord, span, rootLE, tipLE, thick = 0.05, tipThick = thick, rise = 0, n = 12 }) {
  const us = [];
  for (let i = 0; i <= n; i++) us.push((1 - Math.cos((Math.PI * i) / n)) / 2);
  const half = (u, t) => 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  const sections = [
    { x: 0, le: rootLE, c: rootChord, y: 0, t: thick },
    { x: span, le: tipLE, c: tipChord, y: rise, t: tipThick },
  ];
  const pos = [];
  for (const s of sections) {
    for (let i = 0; i <= n; i++) pos.push(s.x, s.y + half(us[i], s.t) * s.c, s.le + us[i] * s.c);
    for (let i = n - 1; i >= 1; i--) pos.push(s.x, s.y - half(us[i], s.t) * s.c, s.le + us[i] * s.c);
  }
  const ring = 2 * n;
  const idx = [];
  for (let i = 0; i < ring; i++) {
    const a = i;
    const a1 = (i + 1) % ring;
    idx.push(a, a1, a + ring, a1, a1 + ring, a + ring);
  }
  const tip = sections[1];
  const center = pos.length / 3;
  pos.push(tip.x, tip.y, tip.le + tip.c * 0.4);
  for (let i = 0; i < ring; i++) idx.push(center, ring + i, ring + ((i + 1) % ring));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const FUSELAGE = loft([
  [-9.6, 0.02, 0.02, 0.02, 2, -0.12],
  [-9.1, 0.2, 0.15, 0.12, 1.6, -0.1],
  [-8.1, 0.42, 0.3, 0.22, 1.6, -0.06],
  [-6.6, 0.66, 0.47, 0.34, 1.7, -0.02],
  [-5.0, 0.84, 0.6, 0.42, 1.8, 0],
  [-3.5, 1.05, 0.64, 0.48, 1.9, 0],
  [-2.0, 1.55, 0.6, 0.54, 2.3, 0],
  [0.0, 1.85, 0.57, 0.58, 2.7, 0],
  [2.5, 1.9, 0.55, 0.57, 2.8, 0],
  [5.0, 1.72, 0.5, 0.54, 2.6, 0],
  [7.0, 1.45, 0.45, 0.5, 2.4, 0],
  [8.45, 1.28, 0.42, 0.46, 2.2, 0],
], 48, true);

const CANOPY = loft([
  [-6.9, 0.04, 0.02, 0.01, 2, 0.4],
  [-6.1, 0.33, 0.27, 0.01, 2.2, 0.44],
  [-5.1, 0.46, 0.43, 0.01, 2.2, 0.52],
  [-4.0, 0.48, 0.46, 0.01, 2.2, 0.57],
  [-3.0, 0.4, 0.36, 0.01, 2.2, 0.6],
  [-2.2, 0.06, 0.05, 0.01, 2, 0.6],
], 32);

const INTAKE = loft([
  [-3.3, 0.42, 0.34, 0.36, 5, -0.18],
  [-1.2, 0.46, 0.4, 0.4, 5, -0.2],
  [1.6, 0.28, 0.28, 0.3, 4, -0.12],
], 24);

const WING = wing({ rootChord: 8.0, tipChord: 1.5, span: 5.9, rootLE: -2.4, tipLE: 3.2, thick: 0.045, tipThick: 0.035, rise: -0.1 });
const LERX = wing({ rootChord: 4.6, tipChord: 1.0, span: 1.25, rootLE: -6.0, tipLE: -2.6, thick: 0.03 });
const STAB = wing({ rootChord: 2.8, tipChord: 1.0, span: 2.7, rootLE: -1.3, tipLE: 0.4, thick: 0.04 });
const FIN = wing({ rootChord: 3.4, tipChord: 1.2, span: 3.0, rootLE: 4.4, tipLE: 6.7, thick: 0.045 });

function missile() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 12).rotateX(Math.PI / 2), STORE));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 12).rotateX(-Math.PI / 2), STORE);
  nose.position.z = -1.52;
  g.add(nose);
  for (let k = 0; k < 4; k++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.32, 0.36), DARK);
    fin.position.z = 1.1;
    fin.rotation.z = (k * Math.PI) / 2 + Math.PI / 4;
    fin.translateY(0.15);
    g.add(fin);
  }
  return g;
}

// One side of the jet. The left side is the same group mirrored with scale.x = -1.
function buildSide(side) {
  const g = new THREE.Group();
  g.scale.x = side;

  const w = new THREE.Mesh(WING, PAINT);
  w.position.set(0.9, -0.08, 0);
  g.add(w);

  const lerx = new THREE.Mesh(LERX, PAINT);
  lerx.position.set(0.8, -0.04, 0);
  g.add(lerx);

  const intake = new THREE.Mesh(INTAKE, PAINT);
  intake.position.x = 1.55;
  g.add(intake);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.64).rotateY(Math.PI), DARK);
  mouth.position.set(1.55, -0.19, -3.28);
  g.add(mouth);

  const stab = new THREE.Group();
  stab.position.set(1.3, -0.02, 6.9);
  stab.add(new THREE.Mesh(STAB, PAINT));
  g.add(stab);

  const fin = new THREE.Mesh(FIN, PAINT);
  fin.position.set(1.05, 0.32, 0);
  fin.rotation.z = THREE.MathUtils.degToRad(64);
  g.add(fin);

  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 1.2), DARK);
  pylon.position.set(3.7, -0.27, 1.3);
  g.add(pylon);
  const m = missile();
  m.position.set(3.7, -0.5, 1.2);
  g.add(m);
  // Inner pylon, used by the attack jet's bombs.
  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 1.0), DARK);
  inner.position.set(2.4, -0.27, 0.8);
  inner.visible = false;
  g.add(inner);

  const nav = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 6),
    new THREE.MeshBasicMaterial({ color: side < 0 ? '#ff3b30' : '#34ff7a' }),
  );
  nav.position.set(6.8, -0.18, 4.0);
  g.add(nav);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 1.3, 14, 1, true).rotateX(Math.PI / 2), METAL);
  nozzle.position.set(0.72, -0.02, 9.0);
  g.add(nozzle);

  return { group: g, stab, missile: m, inner };
}

// attack: the same jet in greener paint, with pylons for bombs instead of missiles.
export function firstJet(attack) {
  PAINT = camoPaint();
  if (attack) PAINT.color.set('#c6d3b6');
  const g = new THREE.Group();
  g.add(new THREE.Mesh(FUSELAGE, PAINT));
  const canopy = new THREE.Mesh(CANOPY, GLASS);
  g.add(canopy);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), PILOT);
  helmet.position.set(0, 0.86, -4.75);
  g.add(helmet);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.2), DARK);
  seat.position.set(0, 0.7, -4.45);
  g.add(seat);
  // Cockpit parts live on their own layer so the cockpit camera can skip them.
  for (const part of [canopy, helmet, seat]) part.layers.set(COCKPIT_LAYER);

  const sides = [buildSide(-1), buildSide(1)];
  for (const s of sides) {
    g.add(s.group);
    s.missile.visible = !attack;
    s.inner.visible = attack;
  }

  g.traverse((o) => {
    if (o.isMesh && !o.material.isMeshBasicMaterial) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return g;
}
