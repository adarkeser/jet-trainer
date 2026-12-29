// Loads the five strike jets made in Blender (models/strike): Cassowary, Shoebill, Caracara, Fregata and Ossifrage.
// Each is one .glb (shape) and three pictures: colour, roughness with metal, and the depth of every seam.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, EYE, pick, roundBurner, tips } from './jet.js';
import { WingVapor } from './vapor.js';

// engines: middle of each burner (x, y, z) and its size. tip: where the wingtip trails start. glass: colour and how solid it is.
export const STRIKE = {
  cassowary: { engines: [[1.26, 1.11, 4.5]], size: 0.42, tip: [7.95, -0.05, 1.6], glass: ['#4b5554', 0.42] },
  shoebill: { engines: [[1.42, 0, 6.6]], size: 0.5, tip: [7.3, 0.05, 4.4], glass: ['#4b5554', 0.42] },
  caracara: { engines: [[0.78, 0.04, 7.2]], size: 0.47, tip: [7.8, 0.04, -0.2], glass: ['#8a5c22', 0.5] },
  fregata: { engines: [[0, 0.04, 4.55]], size: 0.6, tip: [8, -0.18, 2.5], glass: ['#4b5554', 0.42] },
  ossifrage: { engines: [[0, 0.04, 7.95]], size: 0.65, tip: [7.55, -0.22, 6.2], glass: ['#4b5554', 0.42] },
};

// Raise this when the files change. Browsers keep old ones, and a new shape with an old picture looks broken.
const VERSION = 2;
const url = (name) => new URL(`../models/strike/${name}?v=${VERSION}`, import.meta.url).href;

async function picture(name, color) {
  const map = await new THREE.TextureLoader().loadAsync(url(name + '.webp'));
  map.flipY = false; // glTF counts from the top
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Lamps and screens. The numbers match GLOWS in models/strike/form.py.
const GLOW = { red: '#ff2a1c', green: '#2cff72', screen: '#3fd9a0', strip: '#b4d98a', fire: '#ff8a3c', ember: '#c2451a', clear: '#fff4e2' };

// Returns { parts, materials } or null when a file cannot be loaded. parts: name -> { meshes, position, axis }.
export async function loadStrike(name) {
  try {
    const [gltf, map, finish, depth] = await Promise.all([
      new GLTFLoader().loadAsync(url(name + '.glb')), picture(name, true), picture(name + '-finish'), picture(name + '-depth'),
    ]);
    const skin = new THREE.MeshStandardMaterial({ map, roughnessMap: finish, metalnessMap: finish, normalMap: depth, roughness: 1, metalness: 1 });
    const glass = new THREE.MeshPhysicalMaterial({ color: STRIKE[name].glass[0], metalness: 0.6, roughness: 0.04, clearcoat: 1, transparent: true, opacity: STRIKE[name].glass[1], envMapIntensity: 1.5, depthWrite: false });
    const glow = {};
    const materialOf = ({ name: id }) => {
      if (id === 'skin') return skin;
      if (id === 'glass') return glass;
      return glow[id] ??= new THREE.MeshBasicMaterial({ color: GLOW[id] ?? '#ffffff' });
    };
    const parts = {};
    // A part with several materials arrives as a group of meshes.
    for (const node of [...gltf.scene.children]) {
      const meshes = node.isMesh ? [node] : [...node.children];
      for (const mesh of meshes) mesh.material = materialOf(mesh.material);
      parts[node.name] = { meshes, position: node.position, axis: node.userData.axis };
    }
    return { name, parts, skin, glass };
  } catch (e) {
    console.warn(`The jet ${name} could not be loaded.`, e);
    return null;
  }
}

// The jet you fly in place of Rook, with the same moving parts.
export function buildStrike({ name, parts, skin }) {
  const { engines: burners, size, tip } = STRIKE[name];
  const g = new THREE.Group();
  const add = (parent, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = material === skin;
    parent.add(mesh);
    return mesh;
  };
  // The body around the pilot is hidden in the cockpit view. Wings, engines and tail stay.
  const body = (x, z) => Math.abs(x) < 1.15 && z < 5.5;
  const joints = ['stab', 'flap', 'aileron', 'rudder'];
  for (const [key, { meshes, position }] of Object.entries(parts)) {
    if (joints.includes(key.slice(0, -2))) continue;
    for (const { geometry, material } of meshes) {
      if (key !== 'hull') {
        add(g, geometry, material).position.copy(position); // the canards stand still
        continue;
      }
      add(g, pick(geometry, body), material).layers.set(COCKPIT_LAYER);
      add(g, pick(geometry, (x, z) => !body(x, z)), material);
      if (material !== skin) continue;
      // From the cockpit only a lowered nose shows, as on the other jets. The canopy's hoops and the
      // model's own dashboard would hide targets.
      const nose = add(g, pick(geometry, (x, z, y) => body(x, z) && z < EYE.z - 1.4 && y < (z > -6.6 ? 0.4 : 0.6)), material);
      nose.scale.y = 0.65;
      nose.layers.set(COCKPIT_VIEW_LAYER);
    }
  }
  const sides = [-1, 1].map((side) => {
    const half = new THREE.Group();
    half.scale.x = side;
    g.add(half);
    const joint = (key) => {
      const pivot = new THREE.Group();
      half.add(pivot);
      const right = parts[key + '_R'];
      const own = parts[key + (side < 0 ? '_L' : '_R')];
      if (right) pivot.position.copy(right.position);
      if (own) {
        let { geometry } = own.meshes[0];
        if (side < 0) { // the group mirrors it again, so it ends up as it was made
          geometry = geometry.clone().scale(-1, 1, 1);
          const index = geometry.index.array;
          for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
        }
        add(pivot, geometry, skin);
      }
      return { pivot, axis: new THREE.Vector3(...(right?.axis ?? [1, 0, 0])) };
    };
    return { stab: joint('stab').pivot, flap: joint('flap'), aileron: joint('aileron'), rudder: joint('rudder') };
  });
  const engines = burners.flatMap(([x, y, z]) => (x ? [-x, x] : [0]).map((at) => {
    const engine = new THREE.Group();
    engine.position.set(at, y, z);
    engine.scale.set(size, size, 0.7);
    g.add(engine);
    return roundBurner(engine);
  }));
  const strobe = add(g, new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, -0.85, 3);
  const mist = new WingVapor(name);
  mist.mesh.layers.set(COCKPIT_LAYER);
  g.add(mist.group);
  return { group: g, attack: true, sides, engines, strobe, mist, stores: true, tips: tips(...tip) };
}
