// Loads the stealth jet made in Blender (models/stealth). Its scripts are in the same folder.
import * as THREE from 'three';
import { knownSkin } from './skins.js';
import { drawSkin, isDrawn, throwAway, undress, wear } from './paintshop.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = (name) => new URL('../models/stealth/' + name, import.meta.url).href;

// The left half of a picture is the right side of the jet. The gray paint is the same on both
// sides, so its picture has only one half and repeats.
const pictures = new Map();
export function loadSkin(name) {
  const id = knownSkin(name);
  if (!pictures.has(id)) {
    pictures.set(id, new THREE.TextureLoader().loadAsync(url(id + '.webp')).then((map) => {
      map.flipY = false; // glTF counts from the top
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      if (id === 'gray') {
        map.wrapS = THREE.RepeatWrapping;
        map.repeat.x = 2;
      }
      return map;
    }, (e) => {
      pictures.delete(id); // try again next time
      throw e;
    }));
  }
  return pictures.get(id);
}

// Put a paint on a material. A newer choice wins over one that is still loading or being drawn.
export async function paintWith(material, name) {
  const id = material.userData.skin = knownSkin(name);
  try {
    const wanted = () => material.userData.skin === id;
    if (isDrawn(id)) {
      const pictures = await drawSkin(id, wanted);
      if (pictures) wanted() ? wear(material, pictures) : throwAway(pictures);
      return;
    }
    const map = await loadSkin(id);
    if (!wanted()) return;
    undress(material);
    material.map = map;
  } catch (e) {
    console.warn('This paint could not be loaded.', e);
  }
}

// Returns the named meshes and the skin texture, or null when a file cannot be loaded.
export async function loadStealth() {
  try {
    const [gltf, map] = await Promise.all([
      new GLTFLoader().loadAsync(url('stealth.glb')),
      loadSkin('gray'),
    ]);
    return stealthParts(gltf.scene, map);
  } catch (e) {
    console.warn('The stealth jet could not be loaded, so the older model is used.', e);
    return null;
  }
}

export function stealthParts(root, map) {
  const parts = { map };
  // A part with several materials arrives as a group of meshes.
  for (const node of [...root.children]) {
    const meshes = node.isMesh ? [node] : node.children;
    parts[node.name] = { meshes, position: node.position, axis: node.userData.axis };
  }
  return parts;
}
