// The gun under an attack helicopter, as a part that turns. In the model files it is one piece with the
// body, so it is taken out of the body when a file arrives. Where each one sits is `turret` in heli-looks.js.
import * as THREE from 'three';

const WELD = 1000; // points closer than 1 mm belong together

// A new shape with only these triangles, and only the points they use.
function piece(geometry, list) {
  const spot = new Map();
  const index = list.map((i) => spot.get(i) ?? (spot.set(i, spot.size), spot.size - 1));
  const geo = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geometry.attributes)) {
    const [from, stride, offset] = a.isInterleavedBufferAttribute ? [a.data.array, a.data.stride, a.offset] : [a.array, a.itemSize, 0];
    const to = new from.constructor(spot.size * a.itemSize);
    for (const [i, k] of spot) for (let c = 0; c < a.itemSize; c++) to[k * a.itemSize + c] = from[i * stride + offset + c];
    geo.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
  }
  geo.setIndex(index);
  return geo;
}

// Takes the gun out of a body. meshes: the body's, each with matrixWorld set. Loose pieces that lie
// completely in the turret's box are the gun. Those reaching above `arms` hold it and only turn left and
// right, the rest also goes up and down.
// Returns { mount, barrel }, two lists of { geometry, material, matrix } in the helicopter's own space.
export function takeGun(meshes, { box, arms }) {
  const ids = new Map();
  const parent = [];
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const p = new THREE.Vector3();
  const near = []; // triangles with a corner in the box: [mesh, where in its index, one of its points]
  const tops = []; // by point: how high it is, and is it in the box
  meshes.forEach(({ geometry, matrixWorld }, m) => {
    const { position } = geometry.attributes;
    const index = geometry.index.array;
    const inside = new Uint8Array(position.count);
    for (let i = 0; i < position.count; i++) inside[i] = box.containsPoint(p.fromBufferAttribute(position, i).applyMatrix4(matrixWorld)) ? 1 : 0;
    const point = (i) => {
      p.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
      const key = `${Math.round(p.x * WELD)},${Math.round(p.y * WELD)},${Math.round(p.z * WELD)}`;
      let id = ids.get(key);
      if (id === undefined) {
        ids.set(key, id = parent.length);
        parent.push(id);
        tops.push([p.y, inside[i]]);
      }
      return id;
    };
    for (let i = 0; i < index.length; i += 3) {
      if (!inside[index[i]] && !inside[index[i + 1]] && !inside[index[i + 2]]) continue;
      const a = point(index[i]);
      parent[find(point(index[i + 1]))] = find(a);
      parent[find(point(index[i + 2]))] = find(a);
      near.push([m, i, a]);
    }
  });
  const pieces = new Map(); // by its first point: how high it reaches, and is all of it in the box
  tops.forEach(([y, inside], id) => {
    const root = find(id);
    const was = pieces.get(root) ?? { top: -Infinity, whole: true };
    pieces.set(root, { top: Math.max(was.top, y), whole: was.whole && !!inside });
  });

  const out = { mount: [], barrel: [] };
  meshes.forEach(({ geometry, material, matrixWorld }, m) => {
    const index = geometry.index.array;
    const lists = { mount: [], barrel: [] };
    const taken = new Set();
    for (const [mesh, i, a] of near) {
      if (mesh !== m) continue;
      const { top, whole } = pieces.get(find(a));
      if (!whole) continue;
      lists[top > arms ? 'mount' : 'barrel'].push(index[i], index[i + 1], index[i + 2]);
      taken.add(i);
    }
    if (!taken.size) return;
    for (const part of ['mount', 'barrel']) if (lists[part].length) out[part].push({ geometry: piece(geometry, lists[part]), material, matrix: matrixWorld.clone() });
    const rest = new index.constructor(index.length - taken.size * 3);
    let k = 0;
    for (let i = 0; i < index.length; i += 3) if (!taken.has(i)) for (let c = 0; c < 3; c++) rest[k++] = index[i + c];
    geometry.setIndex(new THREE.BufferAttribute(rest, 1));
  });
  return out;
}

const HIGHEST = 12 * Math.PI / 180; // the barrel on screen stops here, or it would come out through the nose

// Points the gun. yaw: left is positive, pitch: up is positive, radians. parts: { gunMount, gunBarrel }.
export function turnGun({ gunMount, gunBarrel }, yaw, pitch) {
  if (gunMount) gunMount.rotation.y = yaw;
  if (gunBarrel) gunBarrel.rotation.set(Math.min(pitch, HIGHEST), yaw, 0, 'YXZ');
}

const _local = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _dir = new THREE.Vector3();
const DEG = Math.PI / 180;
const clamp = (v, [a, b]) => Math.min(b * DEG, Math.max(a * DEG, v));

// The gun as the thing that fires: Gun in weapons.js takes it in place of an aircraft. Its middle is the
// joint the barrel turns round.
export class ChinGun {
  position = new THREE.Vector3();
  quaternion = new THREE.Quaternion();
  fwd = new THREE.Vector3(0, 0, -1);
  up = new THREE.Vector3(0, 1, 0);
  right = new THREE.Vector3(1, 0, 0);
  velDir = new THREE.Vector3(0, 0, -1);
  speed = 0;
  // The gun's computer takes out the helicopter's own motion, so the shells go where the gunner points.
  physics = { gunDrift: 0 };
  yaw = 0;
  pitch = 0;

  // spec: see helicopterSpec. Returns where the muzzle is, seen from the joint.
  setSpec({ turret, muzzle }) {
    this.turret = turret;
    return muzzle.clone().sub(turret.at);
  }

  // Points it along dir (in the world), as far as it can turn. Returns true when it could not get there.
  aim(position, quaternion, vel, dir) {
    const { at, yaw, pitch } = this.turret;
    _dir.copy(dir).applyQuaternion(_local.copy(quaternion).invert());
    const wantYaw = Math.atan2(-_dir.x, -_dir.z);
    const wantPitch = Math.asin(Math.min(1, Math.max(-1, _dir.y)));
    this.yaw = clamp(wantYaw, yaw);
    this.pitch = clamp(wantPitch, pitch);
    this.quaternion.copy(quaternion).multiply(_turn.setFromEuler(_euler.set(this.pitch, this.yaw, 0)));
    this.position.copy(at).applyQuaternion(quaternion).add(position);
    this.fwd.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(this.quaternion);
    this.right.set(1, 0, 0).applyQuaternion(this.quaternion);
    this.speed = vel.length();
    if (this.speed > 0.5) this.velDir.copy(vel).divideScalar(this.speed);
    else this.velDir.copy(this.fwd);
    return Math.abs(this.yaw - wantYaw) + Math.abs(this.pitch - wantPitch) > 1e-4;
  }
}
