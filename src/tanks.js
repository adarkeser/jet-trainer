// Loads the two tanks from models/tanks: Boar, heavy with a wedge-shaped turret, and Viper, low
// with a round one. Until they arrive, or if they cannot be loaded, a simple boxy tank is drawn.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Where each turret turns, as in models/tanks/tanks.py.
export const TANKS = { boar: [0, 1.62, 0.25], viper: [0, 1.4, -0.1] };

const url = (name) => new URL('../models/tanks/' + name, import.meta.url).href;

async function load(name) {
  const [gltf, map] = await Promise.all([new GLTFLoader().loadAsync(url(name + '.glb')), new THREE.TextureLoader().loadAsync(url(name + '.webp'))]);
  map.flipY = false; // glTF counts from the top
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(1.3, 1.3, 1.3), roughness: 0.82, metalness: 0.1, envMapIntensity: 0.6 });
  const part = (id) => gltf.scene.children.find((o) => o.name === id).geometry;
  return { material, Hull: part('hull'), Turret: part('turret') };
}

const files = new Map();
// Puts the real tanks into batches named boarHull, boarTurret, viperHull and viperTurret.
export function dressTanks(batches) {
  for (const name of Object.keys(TANKS)) {
    if (!files.has(name)) files.set(name, load(name));
    files.get(name).then((tank) => {
      for (const part of ['Hull', 'Turret']) {
        const batch = batches[name + part];
        batch.geometry = tank[part];
        batch.material = tank.material;
      }
    }, (e) => {
      files.delete(name); // try again next time
      console.warn(`The tank ${name} could not be loaded.`, e);
    });
  }
}
