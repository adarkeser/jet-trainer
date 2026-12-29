// The missile sites round the duel's city. Nobody can break them. They leave everybody alone who stays low,
// and lock on to whoever flies too high. The rules are in missiles.js (GUARDS), here is where they stand and
// how they look.
import * as THREE from 'three';
import { coloredMerge } from './world.js';

const SITES = 8;
const RING = 700; // m from the middle of the city. The ground is flat there, and no building stands on it
const TUBES = 4.6; // m above the ground, where the tubes turn

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _d = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

// Where the missiles start. middle: of the city, { x, z }.
export function guardSites(middle, groundHeight) {
  return Array.from({ length: SITES }, (_, i) => {
    const turn = ((i + 0.5) / SITES) * Math.PI * 2;
    const x = middle.x + Math.cos(turn) * RING;
    const z = middle.z + Math.sin(turn) * RING;
    return new THREE.Vector3(x, groundHeight(x, z) + TUBES, z);
  });
}

const box = (w, h, d, x, y, z, color) => [new THREE.BoxGeometry(w, h, d).translate(x, y, z), color];

function baseGeometry() {
  return coloredMerge([
    box(13, 2, 13, 0, -0.6, 0, '#85847d'), // a concrete slab, sunk in so a slope shows no gap
    box(6.4, 1.2, 6.4, 0, 1, 0, '#4c5248'),
    [new THREE.CylinderGeometry(1.5, 2.1, 2.6, 16).translate(0, 2.7, 0), '#5a6154'],
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(1.1, 0.5, 1.1, a * 3.9, 0.65, b * 3.9, '#2f322d'))),
    ...[-1, 1].map((a) => box(5, 0.35, 0.7, a * 3.4, 1.2, 0, '#3c4039')),
  ]);
}

// Six tubes on a frame, with a flat radar over them. Nose is -Z.
function headGeometry() {
  const parts = [
    box(0.6, 1.7, 2.6, -2.5, 0, 0.5, '#5a6154'), box(0.6, 1.7, 2.6, 2.5, 0, 0.5, '#5a6154'),
    box(4.8, 2.9, 4.4, 0, 0, 0.3, '#59614f'),
    box(3.4, 1.7, 0.35, 0, 2.6, 0.6, '#3a3f3b'), box(3, 1.35, 0.1, 0, 2.6, 0.4, '#22282b'), box(0.5, 0.9, 0.5, 0, 1.7, 0.8, '#3a3f3b'),
  ];
  for (const x of [-1.5, 0, 1.5]) {
    for (const y of [-0.7, 0.7]) {
      parts.push([new THREE.CylinderGeometry(0.56, 0.56, 6.2, 14).rotateX(Math.PI / 2).translate(x, y, -0.2), '#6d7461']);
      parts.push([new THREE.CylinderGeometry(0.45, 0.45, 0.1, 14).rotateX(Math.PI / 2).translate(x, y, -3.3), '#c9c4b0']);
    }
  }
  return coloredMerge(parts);
}

export class GuardView {
  constructor(scene, sites) {
    this.sites = sites;
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 });
    this.lamp = new THREE.MeshBasicMaterial();
    const lamps = new THREE.BoxGeometry(0.7, 0.5, 0.7).translate(0, 3.75, 0.6);
    [this.bases, this.heads, this.lamps] = [[baseGeometry(), paint], [headGeometry(), paint], [lamps, this.lamp]].map(([geo, material]) => {
      const mesh = new THREE.InstancedMesh(geo, material, sites.length);
      mesh.castShadow = mesh.receiveShadow = material === paint;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
    sites.forEach((p, i) => this.bases.setMatrixAt(i, _m.makeTranslation(p.x, p.y - TUBES, p.z)));
    this.aims = sites.map((p) => ({ yaw: Math.atan2(p.x, p.z) + Math.PI, pitch: 0.5 }));
    this.watch = 0;
  }

  // pos: us. watched: how far they are with their lock, 0 to 1. middle: of the city, where they look when all is quiet.
  update(dt, pos, watched, middle) {
    const ease = 1 - Math.exp(-dt * (watched > 0 ? 5 : 0.8));
    this.sites.forEach((p, i) => {
      _d.copy(watched > 0 ? pos : middle).sub(p);
      const aim = this.aims[i];
      const yaw = Math.atan2(-_d.x, -_d.z);
      aim.yaw += Math.atan2(Math.sin(yaw - aim.yaw), Math.cos(yaw - aim.yaw)) * ease;
      aim.pitch += ((watched > 0 ? Math.atan2(_d.y, Math.hypot(_d.x, _d.z)) : 0.45) - aim.pitch) * ease;
      _m.compose(p, _q.setFromEuler(_e.set(aim.pitch, aim.yaw, 0)), ONE);
      this.heads.setMatrixAt(i, _m);
      this.lamps.setMatrixAt(i, _m);
    });
    this.heads.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
    this.watch += dt;
    const blink = watched >= 1 || (watched > 0 && this.watch % 0.4 < 0.2);
    this.lamp.color.setRGB(blink ? 5 : 0.25, blink ? 0.35 : 0.05, blink ? 0.2 : 0.03);
  }
}
