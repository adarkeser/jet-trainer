// Draws the lane game and connects it to the rest: the gun, the bombs, the HUD and the radar.
// The rules are in match.js and know nothing about this file.
import * as THREE from 'three';
import { Match, RULES } from './match.js';
import { EnemyJet } from './jet.js';
import { Explosion } from './explosion.js';
import { bombGeometry, bombMaterial } from './bombs.js';
import { Targets, KIND_PARTS, PARTS, partGeometries, frame } from './targets.js';
import { dressTanks } from './tanks.js';

// Paint, multiplied over the vehicles' own colors. Ours lean blue, theirs red.
const TINT = [new THREE.Color(0.75, 1.05, 1.75), new THREE.Color(1.9, 0.8, 0.55)];
const GLOW = [new THREE.Color('#9fd0ff').multiplyScalar(2.2), new THREE.Color('#ff9a5c').multiplyScalar(2.5)];
const MOST = { tank: 160, aa: 12 };
const SHELLS = 500;
const TRACER = 12; // m
const TANK_SHELL = 600; // m/s, only for show: the hit is already decided
const ROAD = { width: 13, lift: 0.5, color: '#8a7a5e' };
const FRIEND_NEAR = { tank: 1500, aa: 1500, jet: 3000 }; // m, our own side is marked this close

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, TRACER);
const _one = new THREE.Vector3(1, 1, 1);
const Z = new THREE.Vector3(0, 0, 1);
const STILL = { pitch: 0, roll: 0, yaw: 0 };

export class Lane {
  list = []; // what we can shoot at
  marks = []; // what the HUD and radar show: the same, and our own side
  hitTest = Targets.prototype.hitTest;
  shown = new Map(); // unit id to how it is drawn
  wait = 0; // s until we may fly again

  constructor(scene, world, jet, level) {
    this.world = world;
    this.jet = jet;
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.match = new Match(world, { level });
    this.group.add(this.road());

    const geos = partGeometries();
    this.batches = {};
    for (const [kind, most] of Object.entries(MOST)) {
      for (const name of KIND_PARTS[kind]) {
        const b = this.batch(geos[name], PARTS[name].mat, most);
        b.castShadow = true;
        b.receiveShadow = PARTS[name].receive;
        this.batches[name] = b;
      }
    }
    dressTanks(this.batches);
    this.tracers = this.batch(new THREE.BoxGeometry(0.22, 0.22, 1),
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), SHELLS);
    this.bombs = this.batch(bombGeometry(), bombMaterial, 16);
    this.tankShells = [];
    this.blasts = Array.from({ length: 10 }, () => new Explosion(this.group));
    this.nextBlast = 0;
    this.planes = []; // one per bot, kept between matches
    this.sync(0);
  }

  batch(geometry, material, most) {
    const b = new THREE.InstancedMesh(geometry, material, most);
    b.setColorAt(0, TINT[0]); // makes room for a color per vehicle
    b.frustumCulled = false; // they are spread along the whole road
    b.count = 0;
    this.group.add(b);
    return b;
  }

  // A dirt strip laid over the ground.
  road() {
    const { points } = this.match.road;
    const across = [-1, -0.5, 0, 0.5, 1];
    const pos = [];
    const index = [];
    points.forEach((p, i) => {
      _d.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]).setY(0).normalize();
      for (const u of across) {
        const x = p.x - _d.z * u * ROAD.width / 2;
        const z = p.z + _d.x * u * ROAD.width / 2;
        pos.push(x, this.world.groundHeight(x, z) + ROAD.lift, z);
      }
      if (!i) return;
      const n = across.length;
      for (let k = 0; k < n - 1; k++) {
        const a = (i - 1) * n + k;
        index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: ROAD.color, side: THREE.DoubleSide }));
  }

  // Where we start: over the airfield, facing up the road. low: for a helicopter.
  spawn(low = false) {
    const position = this.match.place(150, new THREE.Vector3());
    const ahead = this.match.place(1300, new THREE.Vector3()).sub(position);
    position.y = Math.max(position.y, 0) + (low ? 90 : 420);
    return { position, heading: Math.atan2(-ahead.x, -ahead.z) };
  }

  setLevel(level) {
    this.match.level = level;
    for (const squad of this.match.home) squad.setLevel(level);
  }

  // A new match on the same road.
  restart() {
    this.match.reset();
    this.shown.clear();
    this.tankShells.length = 0;
    this.wait = 0;
    for (const plane of this.planes) plane.id = 0; // ids start over
    this.sync(0);
  }

  get over() {
    return this.match.over;
  }

  // Our gun and bombs call this, like they do for the practice targets.
  damage(t, amount) {
    return this.match.damage(t.unit, amount);
  }

  // Our jet is lost. It stays away for a few seconds. shot: by the enemy, not by a crash.
  lost(shot) {
    this.shot = shot;
    this.wait = RULES.wait;
  }

  // fm: our flight model, or null while we are down. Returns what happened, for the sounds.
  update(dt, fm) {
    this.wait = Math.max(0, this.wait - dt);
    for (const b of this.blasts) b.update(dt);
    this.match.report(fm);
    const part = this.match.advance(dt);
    const events = this.match.takeEvents();
    for (const e of events) {
      if (e.type === 'down' && e.unit !== this.match.player) this.blast(e.pos, e.unit.kind === 'jet' ? 1 : 0.8);
      else if (e.type === 'blast') this.blast(e.pos, 2.4);
      else if (e.type === 'arrive') this.blast(e.pos, 3);
      else if (e.type === 'shot') this.tankShells.push({ p: e.from, d: e.to.sub(e.from), t: 0, team: e.team });
    }
    this.sync(dt, part);
    return events;
  }

  blast(pos, size) {
    const ground = Math.max(this.world.groundHeight(pos.x, pos.z), 0);
    this.blasts[this.nextBlast++ % this.blasts.length].start(pos, size, pos.y - ground < 8 ? ground : null);
  }

  // Put everything where the match has it. part: how far we are into the next step of the rules.
  sync(dt, part = 0) {
    const { match, batches } = this;
    const ahead = part * RULES.step;
    for (const b of Object.values(batches)) b.count = 0;
    const seen = new Set();
    this.list.length = this.marks.length = 0;

    for (const u of match.units) {
      if (!u.alive || (u.kind === 'tank' && u.gone < 0)) continue;
      seen.add(u.id);
      let t = this.shown.get(u.id);
      if (!t) {
        t = { unit: u, kind: u.kind, friend: u.team === 0, radius: u.radius, mesh: frame(u.kind, u.team ? 'viper' : 'boar'), pos: u.pos, vel: u.vel };
        this.shown.set(u.id, t);
      }
      t.alive = true;
      const { mesh } = t;
      mesh.position.set(u.pos.x, u.ground - 0.1, u.pos.z);
      if (u.kind === 'tank') {
        mesh.rotation.y = u.heading;
        mesh.userData.turret.rotation.y = u.turret;
      } else {
        mesh.userData.mount.rotation.y = u.yaw;
        mesh.userData.pivot.rotation.x = u.pitch;
      }
      mesh.updateMatrixWorld(true);
      for (const [name, node] of mesh.userData.parts) {
        const b = batches[name];
        if (b.count >= b.instanceMatrix.count) continue;
        b.setColorAt(b.count, TINT[u.team]);
        b.setMatrixAt(b.count++, node.matrixWorld);
      }
      this.show(t);
    }
    for (const b of Object.values(batches)) b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = true;

    this.syncPlanes(part, seen);
    // Forget what is gone. Its marker object may still be held by the gun for this frame.
    for (const [id, t] of this.shown) {
      if (seen.has(id)) continue;
      t.alive = false;
      this.shown.delete(id);
    }
    this.syncShells(dt, ahead);
  }

  show(t) {
    if (!t.friend) this.list.push(t);
    if (!t.friend || t.pos.distanceToSquared(this.match.player.pos) < FRIEND_NEAR[t.kind] ** 2) this.marks.push(t);
  }

  syncPlanes(part, seen) {
    const bots = this.match.pilots.filter((p) => p.bot);
    bots.forEach((p, i) => {
      // Drawn between the last two steps, so it moves smoothly on fast screens too.
      const plane = this.planes[i] ??= {
        jet: new EnemyJet(this.group, this.jet, p.team ? undefined : '#ffffff'), pos: new THREE.Vector3(), quat: new THREE.Quaternion(),
      };
      if (!p.alive) {
        if (plane.id) plane.jet.hide();
        plane.id = 0;
        return;
      }
      seen.add(p.id);
      const { fm } = p.bot;
      plane.pos.lerpVectors(p.lastPos, p.pos, part);
      plane.quat.slerpQuaternions(p.lastQuat, p.quat, part);
      const drawn = Object.create(fm, { position: { value: plane.pos }, quaternion: { value: plane.quat } });
      if (plane.id !== p.id || p.back) {
        plane.jet.reset(drawn);
        plane.id = p.id;
        p.back = false;
      } else plane.jet.sync(drawn, p.bot.stick || STILL);
      let t = this.shown.get(p.id);
      if (!t) {
        t = { unit: p, kind: 'jet', friend: p.team === 0, radius: p.radius + 1, mesh: plane.jet.group, pos: plane.pos, vel: p.vel };
        this.shown.set(p.id, t);
      }
      t.alive = true;
      this.show(t);
    });
  }

  syncShells(dt, ahead) {
    const { tracers, bombs, match } = this;
    let n = 0;
    const put = (p, dir, team) => {
      if (n >= SHELLS) return;
      _q.setFromUnitVectors(Z, dir);
      tracers.setColorAt(n, GLOW[team]);
      tracers.setMatrixAt(n++, _m.compose(p, _q, _s));
    };
    for (const b of match.shells) put(_p.copy(b.p).addScaledVector(b.v, ahead), _d.copy(b.v).normalize(), b.team);
    this.tankShells = this.tankShells.filter((b) => {
      b.t += dt * TANK_SHELL;
      const far = b.d.length();
      if (b.t >= far) return false;
      put(_p.copy(b.p).addScaledVector(b.d, b.t / far), _d.copy(b.d).divideScalar(far), b.team);
      return true;
    });
    tracers.count = n;
    tracers.instanceMatrix.needsUpdate = tracers.instanceColor.needsUpdate = true;

    bombs.count = Math.min(match.bombs.length, 16);
    for (let i = 0; i < bombs.count; i++) {
      const b = match.bombs[i];
      bombs.setColorAt(i, bombMaterial.color); // plain
      bombs.setMatrixAt(i, _m.compose(b.p, _q.setFromUnitVectors(Z, _d.copy(b.v).normalize()), _one));
    }
    bombs.instanceMatrix.needsUpdate = bombs.instanceColor.needsUpdate = true;
  }

  // For the HUD: the road from our base (0) to theirs (1), and who is where on it.
  summary() {
    const { match } = this;
    return {
      left: Math.max(0, RULES.length - match.time),
      base: match.base,
      health: match.player.health,
      wait: this.wait,
      shot: this.shot,
      over: match.over,
      units: match.units.filter((u) => u.kind === 'aa' || (u.alive && u.gone > 0))
        .map((u) => ({ kind: u.kind, team: u.team, alive: u.alive, at: match.roadSpot(u) / match.length })),
    };
  }
}
