// Enemy scout helicopters in the city. They fly with the same flight model as our scout, along the
// streets between the towers. They never shoot. When we aim at one or hit it, it speeds up and turns
// into streets where a building stands between us.
import * as THREE from 'three';
import { HeliPhysicsModel, PHYSICS_TYPES } from './heli-physics.js';
import { loadCraft, craftMaterials, sortedParts } from './craft.js';
import { CITY } from './city.js';

export const ENEMY_HELIS = {
  count: 5,
  health: 80, // a jet has 100
  radius: 5, // hitbox, m
  respawn: 10, // s
  cruise: 34, // m/s
  flee: 58,
  corner: [16, 23], // m/s through a corner, calm and fleeing
  brake: 12, // m/s2, before a corner
  low: 35, // m above the street
  high: 150,
  right: 7, // m, how far right of the middle of the street they fly, so two can pass
  see: 750, // m: closer than this they notice a nose that points at them
  wary: 11, // degrees off our nose
  scared: 6, // s they keep fleeing
  hover: 0.2, // chance to stop at a crossing and look around
  draw: 3000, // m
};
const DEG = Math.PI / 180;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _want = new THREE.Vector3();
const _up = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _turn = new THREE.Matrix4();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Their own copy of the scout's numbers, so the ?tune sliders only change ours.
const NUMBERS = { ...PHYSICS_TYPES.scout };
class EnemyModel extends HeliPhysicsModel {
  get physics() {
    return NUMBERS;
  }
}

// The crossings of the city's streets, and which of them are joined by a street.
function streetMap({ x, z }) {
  const lines = [0];
  for (let at = CITY.avenue + CITY.block * 2 + CITY.street; at < CITY.r - 60; at += (CITY.block + CITY.street) * 2) lines.push(at, -at);
  lines.sort((a, b) => a - b);
  const nodes = new Map();
  lines.forEach((dx, i) => lines.forEach((dz, j) => {
    if (Math.hypot(dx, dz) < CITY.r - 60) nodes.set(`${i},${j}`, { x: x + dx, z: z + dz, i, j, next: [] });
  }));
  for (const n of nodes.values()) {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const o = nodes.get(`${n.i + di},${n.j + dj}`);
      if (o) n.next.push(o);
    }
  }
  return [...nodes.values()];
}

// Flies one helicopter along the streets. home: what it knows of the city, see EnemyHelis. right: m from the
// middle of the street, if not the usual.
export class StreetPilot {
  constructor(home) {
    this.home = home;
    this.fm = new EnemyModel('scout');
    this.stick = { pitch: 0, roll: 0, yaw: 0, collective: 0 };
    this.angle = Math.random() * 6; // of the rotor
    this.way = []; // crossings: the one behind us, the one ahead and the one after that, each { node, y }
    // What the guns, rockets, HUD and radar see.
    this.target = {
      kind: 'heli', pos: this.fm.position, vel: this.fm.vel, radius: ENEMY_HELIS.radius, health: 0,
      respawn: ENEMY_HELIS.respawn, timer: 0, alive: false, mesh: new THREE.Object3D(),
    };
  }

  spawn(player) {
    const { nodes, ground } = this.home;
    let node;
    for (let i = 0; i < 60; i++) {
      node = nodes[Math.floor(Math.random() * nodes.length)];
      const y = ground + 60 + Math.random() * 60;
      this.way = [{ node, y }];
      if (this.home.crowded(this, node) || (player && _a.set(node.x, y, node.z).distanceTo(player.position) < 450)) continue;
      if (this.home.clear(node, y, node, y)) break;
    }
    this.plan(player);
    this.plan(player);
    const [from, to] = this.way;
    this.fm.reset(this.lane(from, to, 0, _a), Math.atan2(from.node.x - to.node.x, from.node.z - to.node.z));
    this.health = this.target.health = ENEMY_HELIS.health;
    this.target.alive = true;
    this.target.mesh.visible = true;
    this.scared = this.wait = 0;
    this.look = Math.random() * 0.25;
  }

  // Adds the next crossing. Calm, it mostly goes straight on. Fleeing, it wants a building between us.
  plan(player) {
    const last = this.way.at(-1);
    const before = this.way.at(-2);
    let best = null;
    let most = -Infinity;
    for (const node of last.node.next) {
      const back = before?.node === node;
      const straight = before && !back && node.i - last.node.i === last.node.i - before.node.i && node.j - last.node.j === last.node.j - before.node.j;
      let y;
      let open = false;
      // The bridges and holes between towers are only at some heights, so try a few.
      for (let i = 0; i < 5 && !open; i++) {
        y = clamp(last.y + (Math.random() - 0.5) * (i < 3 ? 60 : 160), this.home.ground + ENEMY_HELIS.low, this.home.ground + ENEMY_HELIS.high);
        open = this.home.clear(last.node, last.y, node, y);
      }
      if (!open) continue;
      let score = Math.random() * 3 + (straight ? 1 : 0) - (back ? 8 : 0) - (this.home.crowded(this, node) ? 5 : 0);
      if (player && this.scared > 0) {
        _a.set(node.x, y, node.z);
        if (this.home.world.buildingHit(player.position, _a, _b)) score += 5;
        score += clamp(_a.distanceTo(player.position) / 200, 0, 3);
      }
      if (score > most) {
        most = score;
        best = { node, y };
      }
    }
    this.way.push(best || before || last);
  }

  // A point on the right side of the street, t m after the first crossing.
  lane(from, to, t, out) {
    const dx = to.node.x - from.node.x;
    const dz = to.node.z - from.node.z;
    const length = Math.hypot(dx, dz) || 1;
    const k = t / length;
    const side = (this.home.right ?? ENEMY_HELIS.right) / length;
    return out.set(from.node.x + dx * k - dz * side, from.y + (to.y - from.y) * clamp(k, 0, 1), from.node.z + dz * k + dx * side);
  }

  // Did we notice the player's nose on us, or a hit?
  watch(player) {
    const hurt = this.target.health < this.health;
    this.health = this.target.health;
    let seen = hurt;
    if (player && !seen) {
      _a.copy(this.fm.position).sub(player.position);
      const d = _a.length();
      seen = d < ENEMY_HELIS.see && player.fwd.angleTo(_a) < ENEMY_HELIS.wary * DEG
        && !this.home.world.buildingHit(player.position, this.fm.position, _b);
    }
    if (!seen) return;
    const calm = this.scared <= 0;
    this.scared = ENEMY_HELIS.scared;
    this.wait = 0;
    if (!calm) return;
    // What it had planned after the next crossing no longer counts, unless it is too late to brake
    // for another corner there.
    const { node } = this.way[1];
    const brake = 30 + Math.max(this.fm.vel.lengthSq() - ENEMY_HELIS.corner[1] ** 2, 0) / (2 * ENEMY_HELIS.brake);
    if (Math.hypot(node.x - this.fm.position.x, node.z - this.fm.position.z) < brake) return;
    this.way.length = 2;
    this.plan(player);
  }

  update(dt, player) {
    const { fm } = this;
    this.scared -= dt;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.25;
      this.watch(player);
    }
    const E = ENEMY_HELIS;
    const flee = this.scared > 0;
    let [from, to, after] = this.way;
    const length = Math.hypot(to.node.x - from.node.x, to.node.z - from.node.z) || 1;
    const along = ((fm.position.x - from.node.x) * (to.node.x - from.node.x) + (fm.position.z - from.node.z) * (to.node.z - from.node.z)) / length;
    const speed = Math.hypot(fm.vel.x, fm.vel.z);
    const left = length - along;

    // Aim a little ahead on the path, past the corner when it is near.
    const ahead = clamp(speed * 0.75, 9, 30);
    if (left < ahead) this.lane(to, after, ahead - left, _want);
    else this.lane(from, to, along + ahead, _want);
    if (left < 4) {
      this.way.shift();
      this.plan(player);
      if (!flee && Math.random() < E.hover) this.wait = 2 + Math.random() * 3;
    }

    // How fast: brake for a corner, and for a stop.
    const dot = ((to.node.x - from.node.x) * (after.node.x - to.node.x) + (to.node.z - from.node.z) * (after.node.z - to.node.z)) / length;
    const slow = dot > 1 ? Infinity : dot > -1 ? E.corner[flee || speed > E.cruise + 4 ? 1 : 0] : 10; // straight on, a corner, or back again
    let fast = Math.min(flee ? E.flee : E.cruise, Math.sqrt(slow * slow + 2 * E.brake * Math.max(left - 16, 0)));
    _want.sub(fm.position);
    // Finish the turn first. Speeding up with the old direction still in it ends in a wall.
    const across = Math.abs(fm.vel.x * _want.z - fm.vel.z * _want.x) / (Math.hypot(_want.x, _want.z) || 1);
    fast = Math.min(fast, Math.max(fast - Math.max(across - (flee ? 1 : 6), 0) * 3, E.corner[0]));
    this.wait -= dt;
    if (this.wait > 0) fast = 0;
    // Two at the same crossing: one passes over the other.
    for (const o of this.home.flock) {
      const gap = o === this || !o.target.alive ? Infinity : o.fm.position.distanceTo(fm.position);
      if (gap < 32) _want.y += (fm.position.y > o.fm.position.y ? 0.8 : -0.8) * (32 - gap);
    }
    this.steer(_want, fast, flee);
    fm.update(dt, this.stick);
    this.target.mesh.position.copy(fm.position);
    this.target.mesh.quaternion.copy(fm.quaternion);
    this.angle += dt * Math.PI * 6.2;
  }

  // Moves the sticks so the helicopter picks up this speed toward this point. Only the rotor and
  // gravity move it, so it has to lean into everything, like ours.
  steer(to, fast, flee) {
    const { fm, stick } = this;
    const P = NUMBERS;
    const flat = Math.hypot(to.x, to.z) || 1;
    const most = flee ? 38 : 28; // m/s2
    const pull = _a.set((to.x / flat) * fast - fm.vel.x, 0, (to.z / flat) * fast - fm.vel.z).multiplyScalar(1.9);
    if (pull.length() > most) pull.setLength(most);
    const rise = clamp((clamp(to.y * 1.1, -14, 14) - fm.vel.y) * 2.4, -20, 24);
    _up.set(pull.x / P.swing, P.gravity + rise, pull.z / P.swing);
    const push = _up.length() / P.gravity / clamp(1 - fm.vel.dot(fm.up) / P.washout, 0.5, 2);
    _up.normalize();
    stick.collective = clamp(push > 1 ? (push - 1) / (P.power - 1) : (push - 1) / (1 + P.sink), -1, 1);

    const lean = _b.crossVectors(fm.up, _up);
    const quick = flee ? 3.8 : 3.2;
    stick.pitch = clamp((lean.dot(fm.right) * quick) / (P.pitchRate * DEG), -1, 1);
    stick.roll = clamp((lean.dot(fm.fwd) * quick) / (P.rollRate * DEG), -1, 1);
    // The nose goes where it flies. While it hovers it looks around.
    if (fast) {
      const off = Math.atan2(fm.fwd.x * to.z - fm.fwd.z * to.x, fm.fwd.x * to.x + fm.fwd.z * to.z);
      stick.yaw = clamp((off * 2.4) / (P.yawRate * DEG), -1, 1);
    } else stick.yaw = 0.35;
  }
}

export class EnemyHelis {
  constructor(scene, world, targets, count = ENEMY_HELIS.count) {
    const { x, z } = world.skyline;
    this.count = count;
    this.world = world;
    this.targets = targets;
    this.ground = Math.max(world.groundHeight(x, z), 0);
    this.nodes = streetMap(world.skyline);
    this.crashes = 0;
    this.flock = [];
    for (let i = 0; i < count; i++) {
      const scout = new StreetPilot(this);
      this.flock.push(scout);
      scout.spawn(null);
      targets.list.push(scout.target);
    }
    this.batches = []; // { mesh, name } once the model is here
    if (scene) loadCraft('wren').then((craft) => craft && this.dress(scene, craft));
  }

  // One draw for each part and material, however many there are.
  dress(scene, { map, parts }) {
    const materials = craftMaterials(map);
    materials.paint.color.set('#d8bd95').multiplyScalar(1.25); // a warmer paint than ours, like the enemy jets
    for (const [name, part] of Object.entries(parts)) {
      for (const [kind, geometry] of sortedParts(part)) {
        const mesh = new THREE.InstancedMesh(geometry, materials[kind], this.count);
        mesh.castShadow = mesh.receiveShadow = kind === 'paint' || kind === 'plain';
        mesh.frustumCulled = false;
        mesh.count = 0;
        scene.add(mesh);
        this.batches.push({ mesh, name, at: part.position });
      }
    }
  }

  // Can a helicopter fly this street, at these heights?
  clear(a, ya, b, yb) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(length / 6));
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      _b.set(a.x + (b.x - a.x) * k, ya + (yb - ya) * k, a.z + (b.z - a.z) * k);
      if (this.world.insideBuilding(_b, 15)) return false;
    }
    return true;
  }

  // Is another one at this crossing, or on its way there?
  crowded(me, node) {
    return this.flock.some((o) => o !== me && o.target.alive && o.way.slice(0, 2).some((w) => w.node === node));
  }

  // player: our flight model, or null when we are down.
  update(dt, player) {
    for (const scout of this.flock) {
      const t = scout.target;
      if (!t.alive) {
        t.timer -= dt;
        if (t.timer <= 0) scout.spawn(player);
        continue;
      }
      scout.update(dt, player);
      const p = scout.fm.position;
      if (p.y - Math.max(this.world.groundHeight(p.x, p.z), 0) < 1.5 || this.world.insideBuilding(p, 3)) {
        this.crashes++;
        this.targets.damage(t, Infinity);
      }
    }
    this.draw(player);
  }

  draw(player) {
    for (const { mesh, name, at } of this.batches) {
      let n = 0;
      for (const { target, angle } of this.flock) {
        if (!target.alive || (player && target.pos.distanceToSquared(player.position) > ENEMY_HELIS.draw ** 2)) continue;
        target.mesh.updateMatrix();
        _m.copy(target.mesh.matrix).multiply(_turn.makeTranslation(at.x, at.y, at.z));
        if (name === 'rotor') _m.multiply(_turn.makeRotationY(angle));
        if (name === 'tail') _m.multiply(_turn.makeRotationX(angle * 1.7));
        mesh.setMatrixAt(n++, _m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
