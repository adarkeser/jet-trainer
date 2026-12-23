// The guns: tracers, overheat, hits on targets and dust on the ground.
import * as THREE from 'three';

export const GUN = {
  rate: 100, // rounds per second at full spin, like a real Vulcan
  firstRate: 0.35, // share of that rate for the first rounds
  spinUp: 0.22, // seconds to full rate
  spinDown: 0.9,
  muzzleSpeed: 1000, // m/s on top of the jet's own speed
  drop: 3, // bullet gravity, m/s², lighter than real for an arcade feel
  life: 1.6, // seconds, about 2 km of range
  damage: 2, // 50 hits per drone. A whole number: the host of a room rounds up
  spread: 0.0035, // radians
  heatPerShot: 1 / 600, // 6 seconds of fire to overheat
  dustEvery: 5, // rounds per puff of dust
  cool: 0.6, // heat lost per second when not firing
  overheatCool: 0.45,
};

// The scout helicopter's two miniguns, one on each side. They take turns and together fire as fast
// as the jet's. The rounds are slow and heavy on purpose, so the helicopter's own motion and gravity
// clearly move the place they hit away from the nose.
// A close range gun against soldiers: the rounds spread over a cone, so near by it sweeps a whole
// group and far away most of them miss.
export const SCOUT_GUN = {
  ...GUN, muzzleSpeed: 350, drop: 35, life: 2.6, tracer: 4, twin: true,
  cone: 1.5 * Math.PI / 180, // from the middle to the edge: 2.6 m at 100 m, 8 m at 300 m
  soldier: 5, // damage to a soldier near by: two rounds are enough. Everything else takes the usual damage
  close: 0.7, // s of flight, about 250 m: farther than this a soldier takes the usual damage too
};

// The attack helicopter's 30 mm chin gun: slow and heavy. In BF6 it is the gunner's. Flying
// alone, it fires where the nose points.
export const HELI_GUN = {
  rate: 10, firstRate: 1, spinUp: 0.1, spinDown: 0.1,
  muzzleSpeed: 800,
  drop: 5,
  life: 2.2,
  damage: 16, // 7 hits per drone
  spread: 0.007,
  heatPerShot: 1 / 60, // 6 seconds of fire to overheat
  dustEvery: 1,
  cool: 0.5,
  overheatCool: 0.4,
  tracer: 12,
  splash: 3, // m: the shells burst, so soldiers near the impact are hit too
};

// The sight that shows where rounds really go. time: s of flight it looks ahead. near: cosine of how
// close to the nose an enemy in the air must be to set the distance. ease: 1/s.
const SIGHT = { time: 1.1, near: Math.cos(8 * Math.PI / 180), ease: 20 };

const MAX_BULLETS = 400;
const TRACER_LENGTH = 7; // rounds are about 12 m apart, so the stream has short gaps
export const GUN_OFFSET = new THREE.Vector3(1.3, 0.35, -1.6); // right wing root, like an F-22
const Z = new THREE.Vector3(0, 0, 1);
const DIRT = new THREE.Color('#8c7b66');
const CONCRETE = new THREE.Color('#a8a49c');

const _p0 = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _from = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3(1, 1, 1);

export class Gun {
  constructor(scene, world) {
    this.spec = GUN;
    this.offset = GUN_OFFSET;
    this.groundHeight = world.groundHeight;
    this.buildingHit = world.buildingHit;
    this.wallHit = new THREE.Vector3();
    this.bullets = [];
    this.sightTime = 0.5; // s of flight to where the sight is
    this.heat = 0;
    this.overheated = false;
    this.cooldown = 0;
    this.firing = false;
    this.spin = 0; // barrels, 0 still to 1 full speed
    this.rounds = 0;

    this.tracers = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.16, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf6e').multiplyScalar(2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      MAX_BULLETS,
    );
    this.tracers.frustumCulled = false;
    this.tracers.count = 0;
    scene.add(this.tracers);

    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd38a').multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.flash.visible = false;
    scene.add(this.flash);

    this.puffs = [];
    const puffMat = new THREE.MeshLambertMaterial({ color: '#8c7b66', transparent: true, depthWrite: false });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), puffMat.clone());
      m.visible = false;
      scene.add(m);
      this.puffs.push({ mesh: m, t: 0 });
    }
    this.nextPuff = 0;
  }

  // Each aircraft brings its own gun. offset: where the muzzle is.
  setSpec(spec, offset) {
    this.spec = spec;
    this.offset = offset;
    this.clear();
  }

  // side: for two guns, 1 right, -1 left and 0 the middle, where the sight looks from.
  muzzle(fm, out, side = 1) {
    out.copy(this.offset);
    if (this.spec.twin) out.x *= side;
    return out.applyQuaternion(fm.quaternion).add(fm.position);
  }

  fire(fm, age) {
    const GUN = this.spec;
    const b = this.bullets.length >= MAX_BULLETS ? this.bullets.shift() : { p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 };
    _d.copy(fm.fwd);
    if (GUN.cone) {
      // Anywhere in a round cone, a bit denser in the middle.
      const out = Math.tan(GUN.cone) * Math.random() ** 0.6;
      const turn = Math.random() * Math.PI * 2;
      _d.addScaledVector(fm.right, out * Math.cos(turn)).addScaledVector(fm.up, out * Math.sin(turn));
    } else {
      _d.x += (Math.random() - 0.5) * GUN.spread * 2;
      _d.y += (Math.random() - 0.5) * GUN.spread * 2;
      _d.z += (Math.random() - 0.5) * GUN.spread * 2;
    }
    _d.normalize();
    b.v.copy(fm.velDir).multiplyScalar(fm.speed).addScaledVector(_d, GUN.muzzleSpeed);
    this.muzzle(fm, b.p, this.rounds % 2 ? 1 : -1).addScaledVector(b.v, age);
    b.life = GUN.life - age;
    b.number = this.rounds++;
    this.bullets.push(b);
  }

  // Where rounds fired now will go, for the sight: an enemy in the air close to the nose, else the
  // ground, else as far as they fly in SIGHT.time. Not where the nose points: the aircraft's own
  // speed carries them along and gravity pulls them down.
  predict(fm, out, list = [], dt = 0) {
    const { muzzleSpeed, drop } = this.spec;
    const from = this.muzzle(fm, _from, 0);
    const v = _v.copy(fm.velDir).multiplyScalar(fm.speed).addScaledVector(fm.fwd, muzzleSpeed);
    const at = (t) => {
      out.copy(from).addScaledVector(v, t);
      out.y -= 0.5 * drop * t * t;
      return out;
    };
    const height = (t) => at(t).y - Math.max(this.groundHeight(out.x, out.z, out.y), 0);
    let time = SIGHT.time;
    let above = height(0);
    for (let t = 0.02; t < SIGHT.time; t += 0.02) {
      const now = height(t);
      if (now <= 0) {
        time = t - 0.02 + (0.02 * Math.max(0, above)) / Math.max(above - now, 1e-6);
        break;
      }
      above = now;
    }
    for (const t of list) {
      if (!t.alive || t.friend || (t.kind !== 'air' && t.kind !== 'jet')) continue;
      const far = _p0.copy(t.pos).sub(from).length();
      if (far < time * v.length() && _p0.dot(fm.fwd) > far * SIGHT.near) time = far / v.length();
    }
    // The distance changes at once when the sight crosses a ridge. The sight slides there instead.
    this.sightTime += (time - this.sightTime) * (1 - Math.exp(-dt * SIGHT.ease));
    if (!dt) this.sightTime = time;
    return at(this.sightTime);
  }

  puff(p, color = DIRT) {
    const puff = this.puffs[this.nextPuff++ % this.puffs.length];
    puff.mesh.material.color.copy(color);
    puff.mesh.position.copy(p);
    puff.mesh.visible = true;
    puff.t = 0;
  }

  // Returns what happened this frame so the HUD and sound can react. at: where the last kill was.
  update(dt, fm, trigger, targets) {
    const GUN = this.spec;
    const out = { shots: 0, hits: 0, kills: 0, killed: [], at: null };
    this.cooldown -= dt;
    this.firing = trigger && !this.overheated;
    this.spin = this.firing ? Math.min(1, this.spin + dt / GUN.spinUp) : Math.max(0, this.spin - dt / GUN.spinDown);
    if (this.firing) {
      while (this.cooldown <= 0) {
        this.fire(fm, -this.cooldown - dt); // the loop below moves it through this frame
        this.cooldown += 1 / (GUN.rate * (GUN.firstRate + (1 - GUN.firstRate) * this.spin));
        out.shots++;
        this.heat += GUN.heatPerShot;
        if (this.heat >= 1) {
          this.heat = 1;
          this.overheated = true;
          break;
        }
      }
    } else {
      this.cooldown = Math.max(this.cooldown, 0);
      this.heat = Math.max(0, this.heat - dt * (this.overheated ? GUN.overheatCool : GUN.cool));
      if (this.overheated && this.heat === 0) this.overheated = false;
    }

    this.flash.visible = this.firing;
    if (this.firing) {
      this.muzzle(fm, this.flash.position, Math.random() < 0.5 ? 1 : -1).addScaledVector(fm.fwd, 0.8);
      this.flash.scale.setScalar(0.6 + Math.random() * 0.8);
    }

    let alive = 0;
    for (const b of this.bullets) {
      _p0.copy(b.p);
      b.v.y -= GUN.drop * dt;
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      const hit = targets.hitTest(_p0, b.p);
      if (hit) {
        out.hits++;
        const close = GUN.soldier && hit.kind === 'soldier' && GUN.life - b.life < GUN.close;
        if (targets.damage(hit, close ? GUN.soldier : GUN.damage)) {
          out.kills++;
          out.killed.push(hit.kind);
          out.at = hit.pos.clone();
        }
        continue;
      }
      if (this.buildingHit(_p0, b.p, this.wallHit)) {
        if (b.number % GUN.dustEvery === 0) this.puff(this.wallHit, CONCRETE);
        if (GUN.splash) this.splash(this.wallHit, targets, out);
        continue;
      }
      const ground = Math.max(this.groundHeight(b.p.x, b.p.z, b.p.y), 0);
      if (b.p.y < ground) {
        b.p.y = ground;
        if (b.number % GUN.dustEvery === 0) this.puff(b.p);
        if (GUN.splash) this.splash(b.p, targets, out);
        continue;
      }
      if (b.life <= 0) continue;
      this.bullets[alive++] = b;
    }
    this.bullets.length = alive;

    _s.z = GUN.tracer || TRACER_LENGTH;
    for (let i = 0; i < alive; i++) {
      const b = this.bullets[i];
      _d.copy(b.v).normalize();
      _q.setFromUnitVectors(Z, _d);
      _p0.copy(b.p).addScaledVector(_d, -_s.z / 2);
      _m.compose(_p0, _q, _s);
      this.tracers.setMatrixAt(i, _m);
    }
    this.tracers.count = alive;
    this.tracers.instanceMatrix.needsUpdate = true;

    for (const puff of this.puffs) {
      if (!puff.mesh.visible) continue;
      puff.t += dt;
      puff.mesh.scale.setScalar(1.5 + puff.t * 9);
      puff.mesh.material.opacity = Math.max(0, 0.7 * (1 - puff.t / 1.2));
      if (puff.t > 1.2) puff.mesh.visible = false;
    }
    return out;
  }

  // Shells that burst: soldiers near the impact are hit too.
  splash(at, targets, out) {
    const { splash, damage } = this.spec;
    for (const t of targets.list) {
      if (!t.alive || t.kind !== 'soldier' || t.pos.distanceToSquared(at) > splash * splash) continue;
      out.hits++;
      if (targets.damage(t, damage)) {
        out.kills++;
        out.killed.push(t.kind);
        out.at = t.pos.clone();
      }
    }
  }

  clear() {
    this.bullets.length = 0;
    this.tracers.count = 0;
    this.flash.visible = false;
    this.heat = 0;
    this.spin = 0;
    this.overheated = false;
  }
}
