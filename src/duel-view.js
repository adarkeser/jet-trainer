// Connects the duel (the rules are in duel.js) to the rest: the friend or the bot, the two
// bases, the anti-air guns, what the HUD shows and what goes over the network.
import * as THREE from 'three';
import { Duel, Flak, DUEL, FLAK } from './duel.js';
import { EnemyHelis } from './enemy-helis.js';
import { DuelBot } from './duel-bot.js';
import { Explosion } from './explosion.js';
import { Gun } from './weapons.js';
import { Rockets } from './rockets.js';
import { helicopterSpec } from './helicopter.js';
import { PHYSICS_TYPES } from './heli-physics.js';
import { Targets, PARTS, partGeometries, frame } from './targets.js';

const OURS = new THREE.Color('#7fc4ff');
const THEIRS = new THREE.Color('#ff5d4d');
const SEEN_FOR = 0.7; // s the marker of the enemy stays after you lost sight
const SHELLS = 80;
const TRACER = 9; // m
// What a guest tells the host.
const SAY = { hurt: 0, repair: 1, gun: 2, again: 3 };

const _a = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, TRACER);
const Z = new THREE.Vector3(0, 0, 1);

// The painted square you land on, seen from above.
function padPicture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4b4c4a';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { // worn concrete
    ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '20,20,18' : '150,148,140'}, 0.06)`;
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 26, 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = ctx.fillStyle = '#d8d3c4';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(256, 256, 205, 0, 7);
  ctx.stroke();
  ctx.fillRect(168, 150, 40, 212); // an H
  ctx.fillRect(304, 150, 40, 212);
  ctx.fillRect(200, 236, 112, 40);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// The gun, the pad and its lamps at one end of the city. They change colour when the sides change.
class Base {
  constructor(scene, base, geos, map) {
    this.pad = base.pad;
    const lamp = this.lamps = new THREE.MeshBasicMaterial();
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.95, envMapIntensity: 0.4 }));
    slab.position.copy(base.pad).y += 0.06;
    slab.receiveShadow = true;
    scene.add(slab);
    const bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.35, 0.5), lamp, 16);
    for (let i = 0; i < 16; i++) {
      const u = -13 + ((i % 4) * 26) / 4;
      const [x, z] = [[u, -13], [13, u], [-u, 13], [-13, -u]][Math.floor(i / 4)];
      bulbs.setMatrixAt(i, _m.makeTranslation(base.pad.x + x, base.pad.y + 0.2, base.pad.z + z));
    }
    scene.add(bulbs);

    this.gun = frame('aa');
    this.gun.position.copy(base.gun);
    this.paint = PARTS.aaBase.mat.clone();
    for (const [name, node] of this.gun.userData.parts) {
      const mesh = new THREE.Mesh(geos[name], name === 'aaBarrels' ? PARTS[name].mat : this.paint);
      mesh.castShadow = true;
      node.add(mesh);
    }
    scene.add(this.gun);
  }

  show(flak, alive, ours) {
    this.gun.visible = alive;
    this.gun.userData.mount.rotation.y = flak.yaw;
    this.gun.userData.pivot.rotation.x = flak.pitch;
    this.lamps.color.copy(ours ? OURS : THEIRS).multiplyScalar(1.6);
    this.paint.color.setRGB(...(ours ? [0.75, 1.05, 1.75] : [1.9, 0.8, 0.55]));
  }
}

// The friend's shots, only to look at. Their own computer decides what they hit.
class Shots {
  constructor(scene, world, us) {
    const stop = { list: [], hitTest: (a, b) => (us.alive && distanceTo(us.pos, a, b) < 3 ? us : null), damage: () => false };
    this.stop = stop;
    this.gun = new Gun(scene, world);
    this.rockets = new Rockets(scene, world, stop);
    this.mount = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), vel: new THREE.Vector3(), velDir: new THREE.Vector3(0, 0, -1),
      fwd: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), speed: 0, physics: PHYSICS_TYPES.scout };
    this.count = null;
  }

  // foe: their entry in players.js, or null. sign: the last number of their pose, see `sign` below.
  update(dt, foe, sign) {
    const { mount } = this;
    if (foe) {
      if (this.craft !== foe.craft) {
        this.craft = foe.craft;
        const spec = helicopterSpec(foe.craft);
        this.gun.setSpec(spec.gun, spec.muzzle);
        this.rockets.setPods(spec.pod, 99, spec.rocket);
      }
      mount.position.copy(foe.pos);
      mount.quaternion.copy(foe.mesh.quaternion);
      mount.vel.copy(foe.vel);
      mount.speed = foe.vel.length();
      if (mount.speed > 0.5) mount.velDir.copy(foe.vel).divideScalar(mount.speed);
      mount.fwd.set(0, 0, -1).applyQuaternion(mount.quaternion);
      mount.up.set(0, 1, 0).applyQuaternion(mount.quaternion);
      mount.right.set(1, 0, 0).applyQuaternion(mount.quaternion);
    }
    if (!this.craft) return { firing: false, launched: 0, booms: 0 };
    const firing = !!foe && sign % 2 === 1;
    const fired = Math.floor(sign / 2);
    const launched = foe && this.count !== null ? Math.min((fired - this.count + 512) % 512, 4) : 0;
    if (foe) this.count = fired;
    for (let i = 0; i < launched; i++) this.rockets.launch(mount);
    this.gun.heat = 0; // their own computer knows when it is too hot
    this.gun.update(dt, mount, firing, this.stop);
    const { booms, at } = this.rockets.update(dt, mount, false);
    return { firing, launched, booms, at };
  }
}

function distanceTo(p, a, b) {
  _a.copy(b).sub(a);
  const u = Math.min(1, Math.max(0, ((p.x - a.x) * _a.x + (p.y - a.y) * _a.y + (p.z - a.z) * _a.z) / (_a.lengthSq() || 1)));
  return _a.multiplyScalar(u).add(a).distanceTo(p);
}

export class DuelGame {
  duel = new Duel();
  list = []; // what we can shoot at
  marks = []; // what the HUD and the radar show of it
  hitTest = Targets.prototype.hitTest;
  events = [];
  match = 0; // the one we have started
  lives = [0, 0]; // the ones we have started, see life in duel.js
  waited = 0; // s we have sat on the pad
  fired = 0; // rockets so far, for the friend's picture
  debt = 0; // health we lost and have not told the host yet
  gunDebt = 0; // the same for what we did to their gun
  knocked = 0; // s, just after we flew into something
  spotted = 0; // s the marker of the enemy still shows

  // level: how good the bot is, SKILLS in duel-bot.js.
  constructor(scene, world, level) {
    this.world = world;
    this.scene = scene;
    this.flaks = world.bases.map((base) => new Flak(world, base));
    this.us = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, -1), radius: 4.5, firing: false, alive: false };
    this.guns = this.flaks.map((flak) => ({ kind: 'aa', gun: true, pos: flak.pos, vel: new THREE.Vector3(), radius: FLAK.radius, alive: false }));
    this.range = new THREE.Group(); // the bot, when we are alone
    if (scene) scene.add(this.range);
    this.bot = new DuelBot(scene && this.range, world, {
      hurt: (amount) => this.duel.shot(0, amount),
      scrape: (amount) => this.duel.hurt(1, amount),
      hurtGun: (amount) => this.duel.hurtGun(1, amount),
    });
    this.bot.setLevel(level);
    // Only its picture comes from the island's scouts.
    this.practice = new EnemyHelis(scene && this.range, world, { list: [], damage() {} }, 1);
    this.practice.flock[0] = this.bot;
    if (!scene) return;
    const geos = partGeometries();
    const map = padPicture();
    this.bases = world.bases.map((base) => new Base(scene, base, geos, map));
    this.tracers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a5c').multiplyScalar(2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), SHELLS);
    this.tracers.frustumCulled = false;
    this.tracers.count = 0;
    scene.add(this.tracers);
    this.shots = new Shots(scene, world, this.us);
    this.blasts = [0, 1, 2].map(() => new Explosion(scene));
  }

  // room.js and players.js arrive later than the map.
  connect(room, players) {
    this.room = room;
    this.players = players;
    room.duel = this;
  }

  get online() { return this.room.active; }
  get me() { return this.online ? this.room.id : 0; }
  get hosts() { return !this.online || this.room.id === 0; }

  // Sits still on the pad until the match starts.
  get holding() { return this.duel.phase === 'ready'; }
  get over() { return this.duel.phase === 'over'; }

  start() {
    const { pad, heading } = this.world.bases[this.duel.baseOf(this.me)];
    return { position: pad.clone(), heading };
  }

  // A room opened, closed, or we came back to it.
  reset() {
    this.duel.reset();
    this.match = 0;
    this.clear();
  }

  clear() {
    this.waited = this.debt = this.gunDebt = this.spotted = this.knocked = 0;
    for (const flak of this.flaks) flak.reset();
  }

  // Our gun and rockets call this.
  damage(t, amount) {
    const { duel, me } = this;
    if (t.gun) {
      if (!t.alive || !duel.fighting) return false;
      duel.hurtGun(me, amount);
      if (!this.hosts) this.gunDebt += amount;
      t.alive = duel.guns[duel.baseOf(1 - me)] > 0;
      if (!t.alive) this.blast(t.pos, 0.8);
      return !t.alive;
    }
    if (this.online) return this.players.damage(t, amount);
    duel.shot(1, amount);
    return !duel.health[1];
  }

  // We flew into something, or a shell of their gun hit us. Returns true when that was the end.
  knock(amount) {
    const { duel, me } = this;
    if (!duel.fighting) return false;
    if (!this.hosts) this.debt += amount; // the host decides, and until it answers we guess
    if (this.hosts) duel.hurt(me, amount);
    else duel.health[me] = Math.max(0, duel.health[me] - amount);
    this.knocked = 0.3;
    return duel.health[me] <= 0;
  }

  // Our helicopter is gone, for whatever reason.
  lost() {
    if (!this.hosts) this.debt += 1000; // the host drops it when it already knows
    else this.knock(1000);
  }

  // Another match after the last one.
  again() {
    if (this.hosts) this.duel.start();
    else this.say(SAY.again, 0);
  }

  // ---- the network, called by room.js

  // Everything carries the number of the life it is about: ours, or theirs for their gun, which stands again when
  // they come back.
  say(what, value) {
    const { duel, me } = this;
    this.room.tellHost({ duel: [what, what === SAY.again ? duel.match : duel.life[what === SAY.gun ? 1 - me : me], +value.toFixed(2)] });
  }

  heard(slot, msg) {
    if (!Array.isArray(msg) || msg.length !== 3 || !msg.every(Number.isFinite)) return;
    const [what, number, value] = msg;
    const { duel } = this;
    if (number !== (what === SAY.again ? duel.match : duel.life[what === SAY.gun ? 1 - slot : slot])) return; // too late
    if (what === SAY.hurt) duel.hurt(slot, value);
    else if (what === SAY.repair) duel.repair(slot);
    else if (what === SAY.gun) duel.hurtGun(slot, value);
    else if (what === SAY.again && this.over) duel.start();
    this.mirror();
  }

  // The friend's rounds, or ours, landed on the other helicopter. Only on the host.
  shot(to, amount) {
    this.duel.shot(to, amount);
    this.mirror();
  }

  // The room's own health and score follow the duel, so a pilot who is down disappears for the other.
  mirror() {
    for (let i = 0; i < 2; i++) {
      const p = this.room.pilots[i];
      if (!p) continue;
      p.hp = Math.ceil(this.duel.health[i]);
      p.score = this.duel.wins[i];
    }
  }

  pack() { return this.duel.pack(); }

  read(data) {
    if (Duel.valid(data)) this.duel.read(data);
  }

  // The last number of our pose: is the gun firing, and how many rockets have left.
  sign(firing) {
    return (this.fired % 512) * 2 + (firing ? 1 : 0);
  }

  // ---- every frame

  // here: we are flying and not in the menu.
  // Returns what happened: [{ type }], for the sounds and for main.js.
  update(dt, { fm, alive, here, firing = false }) {
    const { duel, us, events } = this;
    here ||= !this.online; // alone nobody waits for us
    events.length = 0;
    us.pos.copy(fm.position);
    us.vel.copy(fm.vel);
    us.alive = alive;
    us.fwd.copy(fm.fwd);
    us.firing = firing;
    this.knocked -= dt;

    if (this.hosts) {
      const friend = this.online ? this.room.pilots[1] : null;
      const there = !this.online || !!friend?.pose?.[8];
      if (this.online && !friend) {
        if (duel.phase !== 'wait') duel.reset();
      } else if (duel.phase === 'wait' && here && there) duel.start();
      const before = duel.match;
      duel.step(dt, [here, there]);
      if (duel.match !== before || this.online) this.mirror();
    }
    if (duel.phase === 'wait') this.match = 0;
    else {
      if (duel.match !== this.match) {
        this.match = duel.match;
        this.clear();
        this.lives = [-1, -1];
      }
      if (duel.life[this.me] !== this.lives[this.me]) this.begin();
      if (!this.online && duel.life[1] !== this.lives[1]) {
        this.bot.spawn(this.world.bases[duel.baseOf(1)], this.guns[duel.baseOf(0)]);
        this.sat = 0;
      }
      this.lives = [...duel.life];
    }

    const foe = this.foe(dt);
    this.shoot(dt, foe, alive);
    this.repair(dt, fm, alive);
    // Health that went down without us knowing why: their shots.
    const health = duel.health[this.me];
    if (health < (this.known ?? health) - 0.01 && this.knocked <= 0) events.push({ type: 'hurt' });
    this.known = health;
    if (health <= 0 && alive && duel.phase !== 'wait') events.push({ type: 'dead' });
    if (!this.hosts) {
      if (this.debt > 0) this.say(SAY.hurt, this.debt);
      if (this.gunDebt > 0) this.say(SAY.gun, this.gunDebt);
      this.debt = this.gunDebt = 0;
    }
    this.aim(dt, foe);
    this.draw(dt, foe);
    return events;
  }

  // Back on our own pad. The other one just flies on.
  begin() {
    this.waited = this.debt = this.knocked = 0;
    this.known = DUEL.health;
    this.events.push({ type: 'spawn' });
  }

  // The one we fight, as { pos, vel, alive, mesh ... }, or null.
  foe(dt) {
    const { duel, bot, practice } = this;
    this.range.visible = !this.online;
    if (this.online) {
      const t = this.players.list.find((p) => p.slot === 1 - this.me);
      if (!t?.alive) return null;
      t.kind = 'heli';
      return t;
    }
    const { target } = bot;
    if (target.alive && duel.health[1] <= 0) {
      target.alive = false; // it comes back in a moment
      this.blast(target.pos, 1);
    }
    if (target.alive && (duel.fighting || duel.over)) {
      const { firing, launched, booms, at } = bot.update(dt, this.us.alive && duel.fighting ? this.us : null, { health: duel.health[1], repairs: duel.repairs[1], revealed: duel.revealed });
      if (firing) this.events.push({ type: 'fire', distance: target.pos.distanceTo(this.us.pos) });
      if (launched) this.events.push({ type: 'launch', loud: bot.rockets.kind.loud });
      if (booms) this.events.push({ type: 'boom', size: bot.rockets.kind.boom, distance: at.distanceTo(this.us.pos) });
      // It repairs like we do.
      const { pad } = this.world.bases[duel.baseOf(1)];
      this.sat = bot.fm.landed && Math.hypot(target.pos.x - pad.x, target.pos.z - pad.z) < DUEL.pad && duel.health[1] < DUEL.health && duel.repairs[1] ? this.sat + dt : 0;
      if (this.sat >= DUEL.repairTime && duel.repair(1)) this.sat = 0;
    } else if (!target.alive) bot.settle(dt);
    practice.draw(null);
    return target.alive ? target : null;
  }

  // Both anti-air guns.
  shoot(dt, foe, alive) {
    const { duel, us, me } = this;
    this.flaks.forEach((flak, base) => {
      const atUs = duel.baseOf(me) !== base;
      const target = !duel.fighting ? null : atUs ? (alive ? us : null) : foe;
      const { shots, hits } = flak.update(dt, target, duel.guns[base] > 0);
      if (shots) this.events.push({ type: 'flak', distance: flak.pos.distanceTo(us.pos) });
      if (!hits) return;
      if (atUs) {
        this.knock(hits * FLAK.damage);
        this.events.push({ type: 'hurt' });
      } else if (!this.online) duel.hurt(1, hits * FLAK.damage);
    });
    const gun = this.guns[duel.baseOf(1 - me)];
    this.guns.forEach((t, base) => {
      const up = duel.phase !== 'wait' && duel.guns[base] > 0;
      if (t.alive && !up && duel.fighting) this.blast(t.pos, 0.8);
      t.alive = up;
    });
    this.list.length = 0;
    if (foe) this.list.push(foe);
    if (gun.alive) this.list.push(gun);
  }

  // Sitting on our own pad brings the health back, for one repair.
  repair(dt, fm, alive) {
    const { duel, me } = this;
    const { pad } = this.world.bases[duel.baseOf(me)];
    this.overPad = Math.hypot(fm.position.x - pad.x, fm.position.z - pad.z) < DUEL.pad && fm.position.y > pad.y - 2;
    const can = duel.fighting && alive && fm.landed && this.overPad && duel.repairs[me] > 0 && duel.health[me] < DUEL.health;
    if (!can) {
      this.waited = 0;
      return;
    }
    this.waited += dt;
    if (this.waited < DUEL.repairTime) return;
    this.waited = -1; // the host needs a moment to answer
    if (this.hosts) duel.repair(me);
    else this.say(SAY.repair, 0);
    this.events.push({ type: 'repaired' });
  }

  // Do we know where they are? When we see them, when they shoot, and always when nobody died for long.
  aim(dt, foe) {
    this.spotted -= dt;
    this.look = (this.look ?? 0) - dt;
    if (foe && this.look <= 0) {
      this.look = 0.12;
      if (this.duel.revealed || foe.firing || !this.world.buildingHit(this.us.pos, foe.pos, _a)) this.spotted = SEEN_FOR;
    }
    this.marks.length = 0;
    if (foe && this.spotted > 0) this.marks.push(foe);
    const gun = this.guns[this.duel.baseOf(1 - this.me)];
    if (gun.alive) this.marks.push(gun);
  }

  blast(pos, size) {
    this.nextBlast = ((this.nextBlast ?? 0) + 1) % 3;
    this.blasts?.[this.nextBlast].start(pos, size, null);
    this.events.push({ type: 'boom', distance: pos.distanceTo(this.us.pos) });
  }

  draw(dt, foe) {
    if (!this.scene) return;
    const { duel, me, tracers } = this;
    for (const b of this.blasts) b.update(dt);
    this.bases.forEach((base, i) => base.show(this.flaks[i], duel.guns[i] > 0, duel.baseOf(me) === i));
    let n = 0;
    for (const flak of this.flaks) {
      for (const s of flak.shells) {
        if (n >= SHELLS) break;
        _q.setFromUnitVectors(Z, _a.copy(s.v).normalize());
        tracers.setMatrixAt(n++, _m.compose(s.p, _q, _s));
      }
    }
    tracers.count = n;
    tracers.instanceMatrix.needsUpdate = true;
    if (!this.online) return;
    const pose = this.room.pilots[1 - me]?.pose;
    const { firing, launched, booms, at } = this.shots.update(dt, foe, foe ? pose?.[14] ?? 0 : 0);
    if (foe) foe.firing = firing || launched > 0;
    if (foe && firing) this.events.push({ type: 'fire', distance: foe.pos.distanceTo(this.us.pos) });
    if (launched) this.events.push({ type: 'launch', loud: this.shots.rockets.kind.loud });
    if (booms) this.events.push({ type: 'boom', size: this.shots.rockets.kind.boom, distance: at.distanceTo(this.us.pos) });
  }

  // For the HUD. Pilots in the order we, they.
  summary() {
    const { duel, me } = this;
    const pair = (list) => [list[me], list[1 - me]];
    const { pad } = this.world.bases[duel.baseOf(me)];
    const them = this.online ? this.room.pilots[1 - me]?.name ?? 'Your friend' : 'Bot';
    return {
      online: this.online, phase: duel.phase, match: duel.match, time: duel.time, since: duel.since,
      back: duel.fighting && duel.health[me] <= 0 ? Math.max(0, DUEL.back - duel.down[me]) : null, // s until we fly again
      kill: duel.fighting && duel.health[1 - me] <= 0, // they are down
      wins: pair(duel.wins), health: duel.health[me], repairs: duel.repairs[me], next: DUEL.repairEvery - duel.next[me],
      names: [this.online ? this.room.name : 'You', them],
      won: duel.winner === me, away: duel.away[1 - me] > 1 ? Math.ceil(DUEL.away - duel.away[1 - me]) : 0,
      absent: this.online && duel.phase === 'ready' && duel.time === 0,
      repairing: Math.max(0, this.waited) / DUEL.repairTime,
      overPad: this.overPad, pad, revealed: duel.revealed,
    };
  }
}
