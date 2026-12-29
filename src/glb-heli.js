// The helicopters whose .glb holds everything, pictures included: the gunships (models/gunships) and the
// scouts (models/scouts). Each has the paint it came with. The other two are in craft.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { takeGun, turnGun } from './chin-gun.js';
import { HELI_LOOKS } from './heli-looks.js';

const FOLDER = {
  bateleur: 'gunships', frogmouth: 'gunships', marabou: 'gunships', skua: 'gunships', gannet: 'gunships',
  swallow: 'scouts', potoo: 'scouts', stilt: 'scouts', lapwing: 'scouts', hoopoe: 'scouts',
};
export const isGlbHeli = (id) => Object.hasOwn(FOLDER, id);

// Raise this when the files change. Browsers keep old ones.
const VERSION = 5;
// How fast each part turns next to the main rotor. The second rotor turns the other way.
const TURN = { rotor: 1, rotor2: -1, tail: 4.6, prop: 5.2 };

// What a hard working propeller looks like: a pale, see-through disc, densest toward the tips.
let blur = null;
function blurDisc(radius) {
  if (!blur) {
    const size = 128;
    const data = new Uint8Array(size * size * 4).fill(255);
    for (let i = 0; i < size * size; i++) {
      const x = ((i % size) + 0.5) / size * 2 - 1;
      const y = (Math.floor(i / size) + 0.5) / size * 2 - 1;
      const r = Math.hypot(x, y);
      const streak = 0.8 + 0.2 * Math.sin(Math.atan2(y, x) * 5);
      data[i * 4 + 3] = 255 * streak * THREE.MathUtils.smoothstep(r, 0.12, 0.8) * (1 - THREE.MathUtils.smoothstep(r, 0.9, 1));
    }
    blur = new THREE.DataTexture(data, size, size);
    blur.magFilter = blur.minFilter = THREE.LinearFilter;
    blur.needsUpdate = true;
  }
  const material = new THREE.MeshBasicMaterial({ map: blur, color: '#dfe6e8', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  return new THREE.Mesh(new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2), material);
}

const UP = [0, 1, 0]; // a gunship's parts turn round their own middle line, a scout's round the axis in the file

// Makes the gun under the nose two parts of their own, gunMount and gunBarrel.
export function splitGun(scene, turret) {
  if (!turret) return;
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.children.find((part) => part.name === 'hull')?.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const [name, pieces] of Object.entries(takeGun(meshes, turret))) {
    const joint = new THREE.Group();
    joint.name = name === 'mount' ? 'gunMount' : 'gunBarrel';
    joint.position.copy(turret.at);
    for (const { geometry, material, matrix } of pieces) {
      const mesh = new THREE.Mesh(geometry, material);
      matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.position.sub(turret.at);
      mesh.castShadow = mesh.receiveShadow = true;
      joint.add(mesh);
    }
    scene.add(joint);
  }
}

// Returns the scene of the file, ready to be copied, or null when it cannot be loaded.
export async function loadGlbHeli(id) {
  try {
    const { scene } = await new GLTFLoader().loadAsync(new URL(`../models/${FOLDER[id]}/${id}.glb?v=${VERSION}`, import.meta.url).href);
    let glass;
    scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const { material } = mesh;
      if (material.name === 'glass') {
        mesh.material = glass ??= new THREE.MeshPhysicalMaterial({
          name: 'glass', color: material.color, metalness: 0.5, roughness: 0.04, clearcoat: 1, transparent: true,
          opacity: FOLDER[id] === 'scouts' ? material.opacity : 0.34, envMapIntensity: 1.4, depthWrite: false,
        });
        return;
      }
      for (const map of [material.map, material.normalMap]) if (map) map.anisotropy = 8;
      mesh.castShadow = mesh.receiveShadow = true;
    });
    splitGun(scene, HELI_LOOKS[id].turret);
    return scene;
  } catch (e) {
    console.warn(`The helicopter ${id} could not be loaded.`, e);
    return null;
  }
}

// One helicopter from a loaded file. Copies share shapes and pictures.
export class GlbHeli {
  constructor(scene) {
    this.group = scene.clone();
    this.turning = [];
    for (const part of this.group.children) {
      const name = part.name.replace(/_\d+$/, ''); // the loader adds a number to a name that is used twice
      if (TURN[name]) this.turning.push({ part, speed: TURN[name], axis: new THREE.Vector3(...(part.userData.axis ?? UP)).normalize() });
    }
    this.gun = Object.fromEntries(this.group.children.filter((part) => part.name.startsWith('gun')).map((part) => [part.name, part]));
    this.blades = this.turning.filter(({ part }) => part.name.startsWith('rotor')).map(({ part }) => part);
  }

  // Shows how hard the propeller pushes, 0 to 1.
  setEffort(effort) {
    const prop = this.turning.find(({ part }) => part.name.startsWith('prop'))?.part;
    if (!prop) return;
    if (!this.disc) {
      // How far the blades reach from the middle of the propeller. The mesh may sit deeper inside the part.
      const box = new THREE.Box3();
      prop.updateWorldMatrix(true, true);
      const inside = prop.matrixWorld.clone().invert();
      prop.traverse((mesh) => {
        if (!mesh.isMesh) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        box.union(new THREE.Box3().copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld).applyMatrix4(inside));
      });
      this.disc = blurDisc(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z));
      prop.add(this.disc);
    }
    this.disc.material.opacity = 0.42 * effort;
  }

  turnGun(yaw, pitch) { turnGun(this.gun, yaw, pitch); }

  setSkin() {} // it has one paint

  // speed: 1 is normal flight. The same rate as the other helicopters.
  spin(dt, speed = 1) {
    for (const { part, speed: ratio, axis } of this.turning) part.rotateOnAxis(axis, dt * Math.PI * 6.2 * speed * ratio);
  }
}
