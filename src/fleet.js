// Loads the ten stealth jets made in Blender (models/fleet). Each is one .glb with its pictures inside.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { COCKPIT_LAYER, COCKPIT_VIEW_LAYER, EYE, pick, roundBurner, tips } from './jet.js';
import { WingVapor } from './vapor.js';

// Numbers are in the model's own meters: x to the right, y up, z to the back.
// scale: makes them all about as big as the first stealth jet, because everything you fly here has the same hitbox.
// engines: where each flame starts. size: how wide it is. tip: where the wingtip trails start.
// edge: the wing's leading edge from the body to the tip, for the vapor. chord: how deep the wing is there.
export const FLEET = {
  shrike: { scale: 1.08, engines: [[1.72, 0.42, 4.6]], size: 0.4, tip: [7.05, -0.1, 2.75], edge: [[2.3, -2.4], [6.8, 2]], chord: [7, 1.2] },
  nightjar: { scale: 0.74, engines: [[2.65, 0.4, 0.8]], size: 0.42, tip: [11.85, 0, 3.15], edge: [[2.5, -3.6], [11, 2.1]], chord: [5, 2.2] },
  condor: { scale: 0.86, engines: [[0, 0.5, 3.9], [1.42, 0.5, 3.9]], size: 0.36, tip: [9.55, -0.25, 3.95], edge: [[2.6, -5], [9.2, 3]], chord: [9, 1.6] },
  raven: { scale: 1.14, engines: [[0.98, 0.3, 2.7]], size: 0.36, tip: [6.85, 0, 4.25], edge: [[2.3, -4.4], [6.6, 3.4]], chord: [6.5, 1] },
  swift: { scale: 0.88, engines: [[1.97, 0.02, 9.1]], size: 0.52, tip: [5.75, -0.05, 7.9], edge: [[1.7, -1.6], [5.4, 6.4]], chord: [9.5, 1.8] },
  avocet: { scale: 1.05, engines: [[1.06, 0.03, 7.2]], size: 0.4, tip: [7.55, 0.17, -1.55], edge: [[2.7, 0.4], [7.2, -2.4]], chord: [4, 1.4] },
  heron: { scale: 1, engines: [[0.83, 0.01, 8]], size: 0.58, tip: [7.1, -0.1, 5.45], edge: [[2.3, -0.9], [6.8, 4.5]], chord: [7, 1.2] },
  petrel: { scale: 1, engines: [[0, 0.42, 1.2]], size: 0.45, tip: [8, 1.5, 1.35], edge: [[1.8, -5.9], [7.5, 0.3]], chord: [7, 1.6] },
  kite: { scale: 1.25, engines: [[0, 0.4, 2.9]], size: 0.38, tip: [5.65, -0.87, 3.15], edge: [[1.9, -1.8], [5.3, 2.2]], chord: [4, 1.6] },
  kingfisher: { scale: 1.25, engines: [[0, 0, 5.8]], size: 0.76, tip: [5.5, -0.08, 2.6], edge: [[2.1, -1.4], [5.2, 1.6]], chord: [5, 1.2] },
};

// Raise this when the files change, browsers keep the old ones.
const VERSION = 1;
const url = (name) => new URL(`../models/fleet/${name}.glb?v=${VERSION}`, import.meta.url).href;

// Lamps, screens and the fire inside the engines. The names come from models/fleet/parts.py.
const GLOW = { red: '#ff2a1c', green: '#2cff72', screen: '#3fd9a0', strip: '#b4d98a', fire: '#ff8a3c', ember: '#c2451a', hot: '#5c1d08' };
// Canopies: color and how solid they are.
const GLASS = { gold: ['#8f5c14', 0.8], amber: ['#7a4210', 0.82], smoke: ['#3a4146', 0.62] };

// Returns { name, meshes } or null when the file cannot be loaded.
export async function loadFleet(name) {
  try {
    const gltf = await new GLTFLoader().loadAsync(url(name));
    const meshes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const id = o.material.name;
      if (GLOW[id]) o.material = new THREE.MeshBasicMaterial({ color: GLOW[id] });
      else if (GLASS[id]) {
        const [color, opacity] = GLASS[id];
        // Nightjar and Raven have dark windows with nothing behind them.
        const solid = name === 'nightjar' || name === 'raven';
        o.material = new THREE.MeshPhysicalMaterial({ color, metalness: 0.75, roughness: 0.05, clearcoat: 1, envMapIntensity: 1.5, transparent: !solid, opacity: solid ? 1 : opacity, depthWrite: solid });
      } else if (id === 'skin') {
        for (const map of [o.material.map, o.material.normalMap, o.material.roughnessMap]) if (map) map.anisotropy = 8;
      }
      meshes.push({ id, geometry: o.geometry.applyMatrix4(o.matrixWorld), material: o.material }); // small parts have a place of their own
    });
    return { name, meshes };
  } catch (e) {
    console.warn(`The jet ${name} could not be loaded.`, e);
    return null;
  }
}

// From the cockpit only a low nose shows. The whole nose is pressed down, canopy included, so it has no hole.
function lowNose(geometry, body, scale) {
  const nose = pick(geometry, (x, z) => body(x, z) && z < (EYE.z - 1.4) / scale);
  const { position } = nose.attributes;
  const knee = 0.22 / scale;
  for (let i = 0; i < position.count; i++) position.setY(i, Math.min(position.getY(i), knee + (position.getY(i) - knee) * 0.12));
  return nose;
}
const HOOD = new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.9 });

export function buildFleet({ name, meshes }) {
  const { scale, engines: burners, size, tip, edge, chord } = FLEET[name];
  const g = new THREE.Group();
  const craft = new THREE.Group();
  craft.scale.setScalar(scale);
  g.add(craft);
  const add = (geometry, material, layer = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial && !material.transparent;
    mesh.layers.set(layer);
    craft.add(mesh);
    return mesh;
  };
  // The body around the pilot is hidden in the cockpit view. The wings and tail stay.
  const body = (x, z) => Math.abs(x) < 1.5 / scale && z < 5.5 / scale;
  for (const { id, geometry, material } of meshes) {
    if (GLASS[id]) add(lowNose(geometry, body, scale), HOOD, COCKPIT_VIEW_LAYER);
    if (id !== 'skin') {
      add(geometry, material, ['burnt', 'fire', 'ember', 'hot', 'red', 'green'].includes(id) ? 0 : COCKPIT_LAYER);
      continue;
    }
    add(pick(geometry, body), material, COCKPIT_LAYER);
    add(pick(geometry, (x, z) => !body(x, z)), material);
    add(lowNose(geometry, body, scale), material, COCKPIT_VIEW_LAYER);
  }
  // These jets are one smooth skin, so nothing on them moves yet. The game still turns a tail for each side.
  const sides = [-1, 1].map(() => ({ stab: new THREE.Group() }));
  const engines = burners.flatMap(([x, y, z]) => (x ? [-x, x] : [0]).map((at) => {
    const engine = new THREE.Group();
    engine.position.set(at, y, z);
    engine.scale.set(size, size, 0.7);
    craft.add(engine);
    return roundBurner(engine);
  }));
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  strobe.position.set(0, -0.85, 1.5);
  craft.add(strobe);
  const at = (v) => v.map((n) => n * scale);
  const mist = new WingVapor({ root: [edge[0][0] * scale * 0.7, 0.45, edge[0][1] * scale - 1], edge: edge.map(at), chord: at(chord), back: [-1.8, 4.5] });
  mist.mesh.layers.set(COCKPIT_LAYER);
  g.add(mist.group);
  return { group: g, attack: true, sides, engines, strobe, mist, tips: tips(...at(tip)) };
}
