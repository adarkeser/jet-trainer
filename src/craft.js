// Loads our own aircraft made in Blender (models/craft): Rook, the attack jet, Hornbill, the
// attack helicopter, and Wren, the scout helicopter. Their scripts are in the same folder.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { knownPaint } from './skins.js';
import { takeGun, turnGun } from './chin-gun.js';
import { HORNBILL_TURRET } from './heli-looks.js';

// Raise this when the files change. Browsers keep old ones, and a new shape with an old picture looks broken.
const VERSION = 2;
const url = (name) => new URL(`../models/craft/${name}?v=${VERSION}`, import.meta.url).href;

const pictures = new Map();
function loadPaint(craft, id) {
  const file = `${craft}-${id}.webp`;
  if (!pictures.has(file)) {
    pictures.set(file, new THREE.TextureLoader().loadAsync(url(file)).then((map) => {
      map.flipY = false; // glTF counts from the top
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      return map;
    }, (e) => {
      pictures.delete(file); // try again next time
      throw e;
    }));
  }
  return pictures.get(file);
}

// Put a paint on a material. A newer choice wins over one that is still loading.
export async function paintCraft(material, craft, name) {
  const id = material.userData.skin = knownPaint(name);
  try {
    const map = await loadPaint(craft, id);
    if (material.userData.skin === id) material.map = map;
  } catch (e) {
    console.warn('This paint could not be loaded.', e);
  }
}

// Returns the parts of one aircraft, or null when a file cannot be loaded.
export async function loadCraft(craft) {
  try {
    const [gltf, map] = await Promise.all([new GLTFLoader().loadAsync(url(craft + '.glb')), loadPaint(craft, 'standard')]);
    return craftParts(gltf.scene, map, craft);
  } catch (e) {
    console.warn(`The model ${craft} could not be loaded.`, e);
    return null;
  }
}

export function craftParts(root, map, craft) {
  const parts = {};
  // A part with several materials arrives as a group of meshes.
  for (const node of root.children) {
    parts[node.name] = { meshes: node.isMesh ? [node] : node.children, position: node.position, axis: node.userData.axis };
  }
  if (craft.endsWith('hornbill')) splitGun(parts, HORNBILL_TURRET);
  return { craft, map, parts };
}

// The gun under the nose becomes two parts of its own.
function splitGun(parts, turret) {
  parts.hull.meshes.forEach((mesh) => mesh.updateWorldMatrix(true, false));
  const { mount, barrel } = takeGun(parts.hull.meshes, turret);
  for (const [name, pieces] of [['gunMount', mount], ['gunBarrel', barrel]]) {
    const meshes = pieces.map(({ geometry, material, matrix }) => ({ material, geometry: geometry.applyMatrix4(matrix).translate(-turret.at.x, -turret.at.y, -turret.at.z) }));
    parts[name] = { meshes, position: turret.at };
  }
}

export function craftMaterials(map) {
  return {
    paint: new THREE.MeshStandardMaterial({ map, color: new THREE.Color(1.25, 1.25, 1.25), metalness: 0.09, roughness: 0.68, envMapIntensity: 0.6 }),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.6, envMapIntensity: 0.5, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#33464c', metalness: 0.5, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.55, envMapIntensity: 1.6, depthWrite: false }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}

// Sort a part's meshes into at most four, one per material above. Plain colours go in the vertices.
export function sortedParts({ meshes }) {
  const kinds = {};
  for (const { geometry, material } of meshes) {
    const kind = { skin: 'paint', glass: 'glass', red: 'light', green: 'light' }[material.name] || 'plain';
    const geo = geometry.clone();
    if (kind !== 'paint') {
      geo.deleteAttribute('uv');
      const { r, g, b } = material.color;
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).map((_, i) => [r, g, b][i % 3]), 3));
    }
    (kinds[kind] ??= []).push(geo);
  }
  return Object.entries(kinds).map(([kind, geos]) => [kind, geos.length > 1 ? mergeGeometries(geos) : geos[0]]);
}

// A helicopter with its two turning parts. It has the hooks a flight model needs: sync and setSkin.
export class Rotorcraft {
  constructor({ craft, map, parts }) {
    this.craft = craft;
    this.group = new THREE.Group();
    this.materials = craftMaterials(map);
    this.angle = 0;
    for (const [name, p] of Object.entries(parts)) {
      const joint = new THREE.Group();
      joint.position.copy(p.position);
      for (const [kind, geo] of sortedParts(p)) {
        const mesh = new THREE.Mesh(geo, this.materials[kind]);
        mesh.castShadow = mesh.receiveShadow = kind === 'paint' || kind === 'plain';
        joint.add(mesh);
      }
      this[name] = joint; // hull, rotor, tail, gunMount, gunBarrel
      this.group.add(joint);
    }
    this.blades = [this.rotor];
  }

  setSkin(name) {
    paintCraft(this.materials.paint, this.craft, name);
  }

  // speed: 1 is normal flight. The rotor turns slower than a real one, so the blades do not flicker.
  spin(dt, speed = 1) {
    this.angle += dt * Math.PI * 6.2 * speed;
    this.rotor.rotation.y = this.angle;
    this.tail.rotation.x = this.angle * 1.7;
  }

  turnGun(yaw, pitch) { turnGun(this, yaw, pitch); }

  sync(fm, cmd, dt = 1 / 60) {
    this.group.position.copy(fm.position);
    this.group.quaternion.copy(fm.quaternion);
    this.spin(dt, fm.rotor ?? 1);
  }
}
