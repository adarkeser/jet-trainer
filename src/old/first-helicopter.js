// The first attack helicopter, as it was before Hornbill (branch codex/helicopter-course, commit
// 07a371e). Only the hangar shows it. Model only: no cockpit inside and no blur on the blades.
// Tandem stepped canopy, radar dome over the rotor, stub wings with rocket pods and missile racks,
// chin gun, nose sensor turret, tail wheel and a scissor tail rotor on the left of the fin.
// Nose is -Z, up is +Y, right is +X. About 17.7 m long with the rotor, rotor 14.6 m across.
import * as THREE from 'three';
import { COCKPIT_LAYER } from '../jet.js';
import { loft } from './first-jets.js';

const ROTOR_CENTER = new THREE.Vector3(0, 2.38, -0.75);
const ROTOR_R = 7.3;
const TAIL_ROTOR_CENTER = new THREE.Vector3(-0.36, 2.05, 8.05);
const TAIL_ROTOR_R = 1.4;

// Flat army green with panel lines and a little grime, from object-space position (no UVs).
function heliPaint() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.18, roughness: 0.68, envMapIntensity: 0.55 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;\nvObjN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vObj;
varying vec3 vObjN;
float hHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hHash(i), hHash(i + vec2(1.0, 0.0)), u.x),
             mix(hHash(i + vec2(0.0, 1.0)), hHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec3 base = vec3(0.085, 0.095, 0.07); // linear: a dark grey-green, like Army aircraft green
  float n = hNoise(vObj.zy * vec2(1.6, 2.4) + vObj.x * 0.7) * 0.6 + hNoise(vObj.xz * 5.0) * 0.4;
  base *= 0.9 + 0.16 * n;
  // Oily grime low on the body and behind the engines.
  float grime = smoothstep(-0.2, -0.95, vObjN.y) * 0.25 + smoothstep(1.2, 2.6, vObj.z) * smoothstep(0.4, 1.0, vObj.y) * 0.18;
  base *= 1.0 - grime;
  float lz = abs(fract(vObj.z * 0.55 + 0.3) - 0.5);
  float ly = abs(fract(vObj.y * 1.3 + 0.2) - 0.5);
  float panel = mix(0.8, 1.0, smoothstep(0.006, 0.016, min(lz, ly)));
  diffuseColor.rgb *= base * panel;
}`);
  };
  return m;
}

const PAINT = heliPaint();
const DARK = new THREE.MeshStandardMaterial({ color: '#25282a', metalness: 0.4, roughness: 0.6 });
const BLADE = new THREE.MeshStandardMaterial({ color: '#1f2120', metalness: 0.2, roughness: 0.65, side: THREE.DoubleSide });
const SOOT = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 });
const STEEL = new THREE.MeshStandardMaterial({ color: '#5d5f5c', metalness: 0.8, roughness: 0.4 });
const TYRE = new THREE.MeshStandardMaterial({ color: '#161616', roughness: 0.9 });
const MISSILE = new THREE.MeshStandardMaterial({ color: '#4b5040', roughness: 0.6, metalness: 0.2 });
const SENSOR = new THREE.MeshPhysicalMaterial({ color: '#0d1418', metalness: 0.6, roughness: 0.08, envMapIntensity: 2 });
const GLASS = new THREE.MeshPhysicalMaterial({
  color: '#304248', metalness: 0.5, roughness: 0.05, transparent: true, opacity: 0.62, envMapIntensity: 2.2, flatShading: true, depthWrite: false,
});
const PILOT = new THREE.MeshStandardMaterial({ color: '#2b2f29', roughness: 0.75 });
const FRAME = new THREE.MeshStandardMaterial({ color: '#2a2d29', metalness: 0.3, roughness: 0.7 });

const FUSELAGE = loft([
  [-7.05, 0.18, 0.18, 0.22, 2.4, -0.25],
  [-6.75, 0.36, 0.34, 0.42, 3.0, -0.18],
  [-6.3, 0.46, 0.42, 0.6, 3.4, -0.12],
  [-5.5, 0.54, 0.38, 0.78, 3.6, -0.08],
  [-4.4, 0.6, 0.45, 0.88, 3.6, -0.04],
  [-3.6, 0.64, 0.62, 0.92, 3.6, 0],
  [-2.4, 0.7, 0.72, 0.95, 3.6, 0.02],
  [-1.2, 0.74, 0.9, 0.95, 3.6, 0.05],
  [0.4, 0.7, 0.88, 0.85, 3.4, 0.1],
  [1.5, 0.56, 0.72, 0.62, 3.2, 0.2],
  [2.6, 0.38, 0.48, 0.4, 3.0, 0.32],
  [5.0, 0.28, 0.34, 0.28, 3.0, 0.42],
  [7.2, 0.22, 0.28, 0.22, 3.0, 0.52],
  [8.45, 0.14, 0.2, 0.14, 3.0, 0.58],
], 40, true);

// Avionics bays along the lower sides, the Apache's deep "cheeks".
const SPONSON = loft([
  [-4.9, 0.05, 0.1, 0.1, 2.6, -0.35],
  [-4.4, 0.22, 0.32, 0.38, 3.2, -0.3],
  [-2.6, 0.3, 0.4, 0.45, 3.4, -0.28],
  [-0.4, 0.32, 0.42, 0.45, 3.4, -0.25],
  [1.0, 0.24, 0.32, 0.36, 3.2, -0.2],
  [1.6, 0.04, 0.06, 0.06, 2.6, -0.15],
], 24, true);

const NACELLE = loft([
  [-1.95, 0.3, 0.3, 0.3, 2.2],
  [-1.7, 0.4, 0.4, 0.4, 2.3],
  [-0.5, 0.44, 0.44, 0.44, 2.4],
  [0.9, 0.42, 0.42, 0.42, 2.4],
  [1.6, 0.34, 0.34, 0.34, 2.3],
], 24);

// Transmission fairing on top, under the rotor.
const PYLON = loft([
  [-2.3, 0.2, 0.12, 0.1, 2.4, 0.95],
  [-1.6, 0.42, 0.42, 0.2, 2.8, 1.0],
  [-0.2, 0.44, 0.48, 0.2, 3.0, 1.0],
  [1.0, 0.36, 0.3, 0.2, 2.8, 0.9],
  [2.0, 0.1, 0.06, 0.1, 2.4, 0.75],
], 28, true);

// Flat-paneled canopy. Each ring: z, then [x, y] for sill, shoulder and roof on the right side.
// The left side mirrors it and two points below the sill close the ring inside the body.
const GUNNER_RINGS = [
  [-6.45, [0.33, 0.18], [0.27, 0.27], [0.14, 0.3]],
  [-5.45, [0.5, 0.24], [0.46, 0.74], [0.3, 0.95]],
  [-4.4, [0.54, 0.3], [0.49, 0.78], [0.32, 1.0]],
];
const PILOT_RINGS = [
  [-4.42, [0.56, 0.5], [0.5, 0.98], [0.32, 1.01]],
  [-4.05, [0.58, 0.58], [0.52, 1.22], [0.34, 1.46]],
  [-2.75, [0.6, 0.66], [0.54, 1.26], [0.35, 1.5]],
  [-2.15, [0.5, 0.8], [0.42, 1.12], [0.26, 1.22]],
];

function ringPoints([z, sill, shoulder, roof]) {
  const pts = [sill, shoulder, roof, [-roof[0], roof[1]], [-shoulder[0], shoulder[1]], [-sill[0], sill[1]], [-sill[0] * 0.9, sill[1] - 0.3], [sill[0] * 0.9, sill[1] - 0.3]];
  return pts.map(([x, y]) => new THREE.Vector3(x, y, z));
}

function ringLoft(rings, capStart = true) {
  const rows = rings.map(ringPoints);
  const n = rows[0].length;
  const pos = [];
  const idx = [];
  for (const row of rows) for (const p of row) pos.push(p.x, p.y, p.z);
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const a1 = j * n + ((i + 1) % n);
      idx.push(a, a + n, a1, a1, a + n, a1 + n);
    }
  }
  if (capStart) for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i);
  const last = (rows.length - 1) * n;
  for (let i = 1; i < n - 1; i++) idx.push(last, last + i, last + i + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  return geo.toNonIndexed();
}

// A round bar between two points.
const _up = new THREE.Vector3(0, 1, 0);
function bar(a, b, r, mat, segs = 6) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), segs), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(_up, d.normalize());
  return m;
}

// Canopy frames: the arches at each ring and the rails along sill, shoulder and roof.
function canopyFrames(rings, mat) {
  const g = new THREE.Group();
  const rows = rings.map((r) => ringPoints(r).slice(0, 6));
  for (const row of rows) for (let i = 0; i < 5; i++) g.add(bar(row[i], row[i + 1], 0.017, mat));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < 6; i++) g.add(bar(rows[j][i], rows[j + 1][i], 0.015, mat));
  return g;
}

// Front face of a 19-tube rocket pod.
function podFaceTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3c4135';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#060606';
  const holes = [[0, 0]];
  for (let k = 0; k < 6; k++) holes.push([Math.cos((k * Math.PI) / 3) * 22, Math.sin((k * Math.PI) / 3) * 22]);
  for (let k = 0; k < 12; k++) holes.push([Math.cos((k * Math.PI) / 6) * 44, Math.sin((k * Math.PI) / 6) * 44]);
  for (const [x, y] of holes) {
    g.beginPath();
    g.arc(64 + x, 64 + y, 9, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function rocketPod() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 1.65, 18).rotateX(Math.PI / 2), PAINT);
  g.add(body);
  const faceMat = new THREE.MeshStandardMaterial({ map: podFaceTexture(), roughness: 0.8 });
  for (const s of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.212, 18), faceMat);
    face.position.z = s * 0.826;
    if (s < 0) face.rotation.y = Math.PI;
    g.add(face);
  }
  for (const z of [-0.55, 0.55]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.06, 18).rotateX(Math.PI / 2), DARK);
    band.position.z = z;
    g.add(band);
  }
  return g;
}

function missileRack() {
  const g = new THREE.Group();
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 1.45), DARK);
  rail.position.y = -0.1;
  g.add(rail);
  const bodyGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.45, 12).rotateX(Math.PI / 2);
  const noseGeo = new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2);
  const finGeo = new THREE.BoxGeometry(0.02, 0.26, 0.18);
  for (const x of [-0.13, 0.13]) {
    for (const y of [-0.06, -0.33]) {
      const m = new THREE.Group();
      m.position.set(x, y - 0.12, -0.05);
      m.add(new THREE.Mesh(bodyGeo, MISSILE));
      const nose = new THREE.Mesh(noseGeo, SENSOR);
      nose.position.z = -0.725;
      m.add(nose);
      for (let k = 0; k < 2; k++) {
        const fin = new THREE.Mesh(finGeo, DARK);
        fin.position.z = 0.55;
        fin.rotation.z = (k * Math.PI) / 2 + Math.PI / 4;
        m.add(fin);
      }
      g.add(m);
    }
  }
  return g;
}

// One stub wing with its two pylons, pointing along +X. The left one is mirrored.
function stubWing() {
  const g = new THREE.Group();
  const geo = loft([[0, 0.56, 0.085, 0.07, 2.0], [2.0, 0.5, 0.07, 0.06, 2.0]], 20, true).rotateY(Math.PI / 2);
  const wing = new THREE.Mesh(geo, PAINT);
  wing.position.set(0.62, 0.05, -0.7);
  g.add(wing);
  // Small rail on the wing tip.
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), DARK);
  tip.position.set(2.66, 0.05, -0.72);
  g.add(tip);
  for (const [x, store] of [[1.55, missileRack()], [2.35, rocketPod()]]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.8), DARK);
    pylon.position.set(x, -0.12, -0.75);
    g.add(pylon);
    store.position.set(x, x > 2 ? -0.48 : -0.22, -0.82);
    g.add(store);
  }
  return g;
}

// A rotor blade along +X, root at r0.
function bladeGeometry(r0, r1, chord, thick) {
  const len = r1 - r0;
  const geo = new THREE.BoxGeometry(len, thick, chord, 8, 1, 1).translate(r0 + len / 2, 0, 0);
  // Swept tip: pull the trailing edge of the last bit forward.
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const t = (x - (r1 - 0.45)) / 0.45;
    if (t > 0 && p.getZ(i) > 0) p.setZ(i, p.getZ(i) - chord * 0.55 * t);
  }
  geo.computeVertexNormals();
  return geo;
}

function mainRotor() {
  const spin = new THREE.Group();
  const bladeGeo = bladeGeometry(0.45, ROTOR_R, 0.53, 0.07);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group();
    arm.rotation.y = (k * Math.PI) / 2;
    const blade = new THREE.Mesh(bladeGeo, BLADE);
    blade.rotation.x = 0.03; // a little pitch
    blade.rotation.z = 0.025; // coning up
    arm.add(blade);
    spin.add(arm);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.3, 16), DARK);
  spin.add(hub);
  for (let k = 0; k < 4; k++) {
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.24), STEEL);
    grip.position.set(0.5, 0, 0);
    const holder = new THREE.Group();
    holder.rotation.y = (k * Math.PI) / 2;
    holder.add(grip);
    spin.add(holder);
  }
  return { spin };
}

function tailRotor() {
  const spin = new THREE.Group();
  const bladeGeo = bladeGeometry(0.16, TAIL_ROTOR_R, 0.25, 0.04).rotateX(Math.PI / 2);
  // Scissor layout: two pairs of blades 55 degrees apart.
  for (const a of [0, Math.PI, 0.96, Math.PI + 0.96]) {
    const arm = new THREE.Group();
    arm.rotation.y = a;
    arm.add(new THREE.Mesh(bladeGeo, BLADE));
    spin.add(arm);
  }
  spin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 12), DARK));
  // The rotor turns about the heli's sideways axis.
  const mount = new THREE.Group();
  mount.rotation.z = Math.PI / 2;
  mount.add(spin);
  return { mount, spin };
}

// Vertical fin, from a side outline (z, y), extruded sideways.
function fin() {
  const s = new THREE.Shape();
  s.moveTo(6.55, 0.75);
  s.lineTo(7.7, 2.62);
  s.lineTo(7.95, 2.78);
  s.lineTo(8.5, 2.78);
  s.lineTo(8.62, 2.5);
  s.lineTo(8.5, 0.62);
  s.lineTo(6.55, 0.75);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  geo.rotateY(-Math.PI / 2).translate(0.08, 0, 0);
  return geo;
}

function nightSensors(g) {
  // Sensor turret on the nose (the "TADS"): a drum with a sensor box either side.
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 18), DARK);
  drum.position.set(0, -0.38, -7.12);
  g.add(drum);
  for (const s of [-1, 1]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.52), DARK);
    box.position.set(s * 0.38, -0.38, -7.12);
    g.add(box);
    const window = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.3), SENSOR);
    window.position.set(s * 0.38, -0.38, -7.385);
    window.rotation.y = Math.PI;
    g.add(window);
  }
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), SENSOR);
  eye.position.set(0, -0.38, -7.425);
  eye.rotation.y = Math.PI;
  g.add(eye);
  // Night-vision turret above it.
  const pnvs = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), DARK);
  pnvs.position.set(0, 0.05, -6.92);
  g.add(pnvs);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), SENSOR);
  lens.position.set(0, 0.05, -7.092);
  lens.rotation.y = Math.PI;
  g.add(lens);
}

function chinGun(g) {
  // Two parts that turn, see src/chin-gun.js.
  const gunMount = new THREE.Group();
  const gunBarrel = new THREE.Group();
  gunMount.position.set(0, -1.08, -4.7);
  gunBarrel.position.copy(gunMount.position);
  g.add(gunMount, gunBarrel);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.24, 14), DARK);
  turret.position.set(0, 0.1, 0);
  gunMount.add(turret);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.95), DARK);
  body.position.set(0, 0.02, -0.35);
  gunBarrel.add(body);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.4, 10).rotateX(Math.PI / 2), STEEL);
  barrel.position.set(0, 0.02, -1.05);
  gunBarrel.add(barrel);
  return { gunMount, gunBarrel };
}

function landingGear(g) {
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.2, 18).rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    const axle = new THREE.Vector3(s * 1.05, -1.53, -2.7);
    const wheel = new THREE.Mesh(wheelGeo, TYRE);
    wheel.position.copy(axle);
    g.add(wheel);
    const hubcap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12).rotateZ(Math.PI / 2), STEEL);
    hubcap.position.copy(axle);
    g.add(hubcap);
    // Trailing arm forward to the axle, and a strut up into the body.
    g.add(bar(new THREE.Vector3(s * 0.88, -0.75, -1.9), axle.clone().add(new THREE.Vector3(-s * 0.12, 0, 0)), 0.07, STEEL));
    g.add(bar(new THREE.Vector3(s * 0.8, -0.55, -2.9), axle.clone().add(new THREE.Vector3(-s * 0.12, 0.05, 0)), 0.09, PAINT));
  }
  const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14).rotateZ(Math.PI / 2), TYRE);
  tw.position.set(0, -0.95, 7.3);
  g.add(tw);
  g.add(bar(new THREE.Vector3(0, 0.32, 7.05), new THREE.Vector3(0, -0.95, 7.3), 0.06, STEEL));
}

function engines(g) {
  for (const s of [-1, 1]) {
    const nac = new THREE.Mesh(NACELLE, PAINT);
    nac.position.set(s * 0.98, 0.62, 0);
    g.add(nac);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.31, 18), SOOT);
    intake.position.set(s * 0.98, 0.62, -1.94);
    intake.rotation.y = Math.PI;
    g.add(intake);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 2.6), PAINT);
    pylon.position.set(s * 0.68, 0.48, -0.2);
    g.add(pylon);
    // Exhaust: a short duct bent outward, black inside.
    const duct = new THREE.Group();
    duct.position.set(s * 1.1, 0.66, 1.75);
    duct.rotation.y = -s * 0.65;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.9, 16, 1, true).rotateX(Math.PI / 2), PAINT);
    duct.add(pipe);
    const soot = new THREE.Mesh(new THREE.CircleGeometry(0.27, 16), SOOT);
    soot.position.z = 0.3;
    duct.add(soot);
    g.add(duct);
  }
}

export function firstHelicopter() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(FUSELAGE, PAINT));
  for (const s of [-1, 1]) {
    const sp = new THREE.Mesh(SPONSON, PAINT);
    sp.position.x = s * 0.66;
    g.add(sp);
    const w = stubWing();
    w.scale.x = s;
    g.add(w);
  }
  g.add(new THREE.Mesh(PYLON, PAINT));
  engines(g);
  nightSensors(g);
  const gun = chinGun(g);
  landingGear(g);

  // Canopy glass (chase view only) and its frames (both views).
  const canopy = new THREE.Group();
  canopy.add(new THREE.Mesh(ringLoft(GUNNER_RINGS), GLASS));
  canopy.add(new THREE.Mesh(ringLoft(PILOT_RINGS), GLASS));
  canopy.traverse((o) => o.layers.set(COCKPIT_LAYER));
  g.add(canopy);
  g.add(canopyFrames(GUNNER_RINGS, FRAME));
  g.add(canopyFrames(PILOT_RINGS, FRAME));
  // Blast shield between the two seats.
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.26, 0.04), FRAME);
  shield.position.set(0, 0.6, -4.41);
  g.add(shield);

  // Crew. The gunner in front shows from the pilot's seat too, as in the game.
  const gunner = new THREE.Group();
  const gh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), PILOT);
  gh.position.set(0, 0.68, -4.95);
  const gs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.12), DARK);
  gs.position.set(0, 0.42, -4.7);
  gunner.add(gh, gs);
  g.add(gunner);
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), PILOT);
  pilot.position.set(0, 1.1, -3.2);
  pilot.layers.set(COCKPIT_LAYER);
  g.add(pilot);

  // Mast, rotor head and the radar dome on top.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.0, 12), DARK);
  mast.position.set(ROTOR_CENTER.x, 1.85, ROTOR_CENTER.z);
  g.add(mast);
  const domeProfile = [[0.0, 0], [0.22, 0], [0.3, 0.08], [0.62, 0.2], [0.66, 0.3], [0.6, 0.42], [0.35, 0.52], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x, y));
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domeProfile, 24), PAINT);
  dome.position.set(ROTOR_CENTER.x, ROTOR_CENTER.y + 0.42, ROTOR_CENTER.z);
  g.add(dome);
  const domeMast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 10), DARK);
  domeMast.position.set(ROTOR_CENTER.x, ROTOR_CENTER.y + 0.3, ROTOR_CENTER.z);
  g.add(domeMast);
  const rotor = mainRotor();
  rotor.spin.position.copy(ROTOR_CENTER);
  g.add(rotor.spin);

  // Tail: fin, stabilator and the tail rotor on the left of the fin.
  g.add(new THREE.Mesh(fin(), PAINT));
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.07, 0.85), PAINT);
  stab.position.set(0, 0.55, 7.95);
  g.add(stab);
  const tail = tailRotor();
  tail.mount.position.copy(TAIL_ROTOR_CENTER);
  g.add(tail.mount);
  const gearbox = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 10).rotateZ(Math.PI / 2), DARK);
  gearbox.position.set(-0.17, TAIL_ROTOR_CENTER.y, TAIL_ROTOR_CENTER.z);
  g.add(gearbox);

  // Antennas and lights.
  const ant = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.18), DARK);
  ant.position.set(0, 1.0, 2.2);
  ant.rotation.x = 0.4;
  g.add(ant);
  const navMat = (c) => new THREE.MeshBasicMaterial({ color: c });
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), navMat('#ff3b30'));
  navL.position.set(-2.72, 0.06, -0.3);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), navMat('#34ff7a'));
  navR.position.set(2.72, 0.06, -0.3);
  g.add(navL, navR);
  g.traverse((o) => {
    if (o.isMesh && !o.material.isMeshBasicMaterial && o.material !== GLASS) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group: g, rotor: rotor.spin, tail: tail.spin, ...gun };
}
