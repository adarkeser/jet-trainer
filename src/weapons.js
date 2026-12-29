// The guns: tracers, overheat, hits on targets and dust on the ground.
import * as THREE from 'three';
import { HitFlash } from './hit-flash.js';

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
  heatPerShot: 1 / 150, // 150 rounds, about 1.5 seconds of fire, to overheat
  dustEvery: 5, // rounds per puff of dust
  cool: 0.25, // heat lost per second when not firing
  overheatCool: 0.2, // the same after overheating: 5 seconds until it fires again
};

// The scout helicopter's two miniguns, one on each side. They take turns and together fire as fast
// as the jet's. The rounds are slow and heavy on purpose, so the helicopter's own motion and gravity
// clearly move the place they hit away from the nose.
// A close range gun against soldiers: the rounds spread over a cone, so near by it sweeps a whole
// group and far away most of them miss.
export const SCOUT_GUN = {
  ...GUN, muzzleSpeed: 350, drop: 35, life: 2.6, tracer: 4, twin: true,
  cool: 0.6, overheatCool: 0.45,
  cone: 1.5 * Math.PI / 180, // from the middle to the edge: 2.6 m at 100 m, 8 m at 300 m
  soldier: 5, // damage to a soldier near by: two rounds are enough. Everything else takes the usual damage
  close: 0.7, // s of flight, about 250 m: farther than this a soldier takes the usual damage too
};

// Wren's heavy rotary: the same rounds in a cone half as wide, so it reaches farther.
export const HEAVY_ROTARY = {
  ...SCOUT_GUN,
  cone: 0.75 * Math.PI / 180, // 1.3 m at 100 m, 4 m at 300 m
  // The streams of the two guns cross like an X, this many m ahead, in straight lines. The closer it is, the
  // sooner they are so far apart that both pass beside a target.
  cross: 60,
  // How they look, after a BF6 clip from Adar: thin needles in pairs, one from each gun, with long gaps. Only the
  // drawing: every round still flies and hits.
  shown: 5, // one pair in this many is drawn, so about 35 m apart
  needle: 0.0026, // thickness as a share of the distance, so they are as thin on the screen near by as far away
  glow: '#ffa898', bright: 5, // so bright that the middle turns white and only the glow round it is red
  flash: 0.22, // size of the light at the muzzle. The usual one hid the rounds from the pilot's seat
  grows: true,
  flashEvery: 3, // rounds that land per red flash, see hit-flash.js
  dustEvery: 0, // no dust: the gray balls hid the flash
};

// The attack helicopter's 30 mm gun: slow and heavy, a few shells and then a reload instead of heat.
// The shells spread, so far away many of them miss. Only a gunner fires it, see gunner.js.
export const HELI_GUN = {
  rate: 10, firstRate: 1, spinUp: 0.1, spinDown: 0.1,
  muzzleSpeed: 800,
  drop: 5,
  life: 2.2,
  damage: 16, // 7 hits per drone
  cone: 1 * Math.PI / 180, // from the middle to the edge: 1.7 m at 100 m, 9 m at 500 m. The miniguns' cone is wider
  magazine: 12,
  reload: 3, // seconds to fill an empty magazine
  refillDelay: 1.5, // after this long without firing, a part-empty one refills...
  refill: 0.25, // ...one shell every this many seconds
  heatPerShot: 0,
  dustEvery: 1,
  cool: 1,
  overheatCool: 1,
  tracer: 12,
  thick: 3, // times as thick as a usual tracer
  grows: true, // a tracer starts at the muzzle. Fired to the side, a full one would stick out behind the helicopter
  splash: 3, // m: the shells burst, so soldiers near the impact are hit too
};

// The sight that shows where rounds really go. time: s of flight it looks ahead. near: cosine of how
// close to the nose an enemy in the air must be to set the distance. ease: 1/s.
const SIGHT = { time: 1.1, near: Math.cos(8 * Math.PI / 180), ease: 20 };

// 1/s: how fast the air turns a round from where the nose pointed to where it really flies.
const ROUND_TURN = 6;
// How much of the aircraft's speed across its nose the rounds take along: 1 all of it, 0 none. The
// helicopters have their own number, gunDrift in heli-physics.js.
const GUN_DRIFT = 0.5;

const MAX_BULLETS = 400;
const TRACER_LENGTH = 7; // rounds are about 12 m apart, so the stream has short gaps
export const GUN_OFFSET = new THREE.Vector3(1.3, 0.35, -1.6); // right wing root, like an F-22
const Z = new THREE.Vector3(0, 0, 1);
const GLOW = '#ffcf6e';
const BRIGHT = 2.5;
const NEEDLE = [0.003, 0.4]; // m: never thinner or thicker than this
const THIN = new THREE.BoxGeometry(0.16, 0.16, 1);
const ROUND = new THREE.CylinderGeometry(0.08, 0.04, 1, 12).rotateX(Math.PI / 2); // for thick ones: a box shows its corners
const DIRT = new THREE.Color('#8c7b66');
const CONCRETE = new THREE.Color('#a8a49c');

const _p0 = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _from = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3(1, 1, 1);

// The part of the aircraft's own speed its rounds take along: all of it along the nose, a share across.
function carried(fm, out) {
  out.copy(fm.velDir).multiplyScalar(fm.speed);
  const share = fm.physics?.gunDrift ?? GUN_DRIFT;
  const ahead = out.dot(fm.fwd);
  return out.multiplyScalar(share).addScaledVector(fm.fwd, ahead * (1 - share));
}

export class Gun {
  constructor(scene, world) {
    this.scene = scene;
    this.spec = GUN;
    this.offset = GUN_OFFSET;
    this.groundHeight = world.groundHeight;
    this.buildingHit = world.buildingHit;
    this.wallHit = new THREE.Vector3();
    this.bullets = [];
    this.sightTime = 0.5; // s of flight to where the sight is
    this.heat = 0;
    this.overheated = false;
    this.ammo = 0; // only for a gun with a magazine, see HELI_GUN
    this.reloading = false;
    this.reloadT = 0;
    this.idle = 0; // s since the last round
    this.cooldown = 0;
    this.firing = false;
    this.spin = 0; // barrels, 0 still to 1 full speed
    this.unseen = 0; // m: tracers show only this far from the muzzle, for a camera right beside it
    this.aboard = false; // the camera sits on this gun, see `slip`
    this.rounds = 0;

    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(GLOW).multiplyScalar(BRIGHT), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.needle = { value: 0 }; // 0: as thick as the shape is, else see `needle` in HEAVY_ROTARY
    glow.onBeforeCompile = (shader) => {
      shader.uniforms.needle = this.needle;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float needle;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (needle > 0.0) {
            float away = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, position.z, 1.0)).xyz);
            transformed.xy = sign(position.xy) * 0.5 * clamp(away * needle, ${NEEDLE[0].toFixed(3)}, ${NEEDLE[1].toFixed(3)});
          }`);
    };
    glow.customProgramCacheKey = () => 'tracer';
    this.tracers = new THREE.InstancedMesh(THIN, glow, MAX_BULLETS);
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
    this.tracers.geometry = spec.thick ? ROUND : THIN;
    this.tracers.material.color.set(spec.glow || GLOW).multiplyScalar(spec.bright || BRIGHT);
    this.needle.value = spec.needle || 0;
    if (spec.flashEvery) this.hits ??= new HitFlash(this.scene);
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
    const b = this.bullets.length >= MAX_BULLETS ? this.bullets.shift() : { p: new THREE.Vector3(), v: new THREE.Vector3(), d: new THREE.Vector3(), life: 0 };
    const side = this.rounds % 2 ? 1 : -1;
    _d.copy(fm.fwd);
    if (GUN.cross) _d.addScaledVector(fm.right, (-side * this.offset.x) / GUN.cross);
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
    carried(fm, b.v).addScaledVector(_d, GUN.muzzleSpeed);
    b.d.copy(_d); // where it points: the nose at first
    this.muzzle(fm, b.p, side).addScaledVector(b.v, age);
    b.life = GUN.life - age;
    b.number = this.rounds++;
    b.reach = 0;
    if (this.aboard) {
      (b.from ??= new THREE.Vector3()).copy(fm.position);
      const far = this.sightTime * GUN.muzzleSpeed;
      const wall = this.buildingHit(b.p, _v.copy(b.p).addScaledVector(_d, far), this.wallHit);
      b.reach = Math.max(wall ? this.wallHit.distanceTo(b.p) : far, 1);
    }
    this.bullets.push(b);
  }

  // Seen from the gun itself. While a shell flies, the helicopter moves on, and the stream would hang beside
  // the middle of the view. So a shell is drawn leaving from the middle and slides to its real path until it
  // lands. Only the drawing: it hits the same place.
  slip(b, fm, flown, out) {
    if (!this.aboard || flown >= b.reach) return;
    out.addScaledVector(_v.copy(fm.position).sub(b.from), 1 - flown / b.reach);
  }

  // Where rounds fired now will go, for the sight: an enemy in the air close to the nose, else the
  // ground, else as far as they fly in SIGHT.time. Not where the nose points: the aircraft's own
  // speed carries them along and gravity pulls them down.
  predict(fm, out, list = [], dt = 0) {
    const { muzzleSpeed, drop } = this.spec;
    const from = this.muzzle(fm, _from, 0);
    const v = carried(fm, _v).addScaledVector(fm.fwd, muzzleSpeed);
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
      if (!t.alive || t.friend || !['air', 'jet', 'heli'].includes(t.kind)) continue;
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

  // A round landed at p, on the target t or on nothing that moves.
  land(b, p, t) {
    if (this.spec.flashEvery && b.number % this.spec.flashEvery === 0) this.hits.start(p, t?.vel);
  }

  // Returns what happened this frame so the HUD and sound can react. at: where the last kill was. struck: the kind of the last target hit.
  update(dt, fm, trigger, targets) {
    const GUN = this.spec;
    const out = { shots: 0, hits: 0, kills: 0, killed: [], at: null, struck: null };
    this.cooldown -= dt;
    this.firing = trigger && !this.overheated && !this.reloading;
    this.spin = this.firing ? Math.min(1, this.spin + dt / GUN.spinUp) : Math.max(0, this.spin - dt / GUN.spinDown);
    if (this.firing) {
      this.idle = this.reloadT = 0;
      while (this.cooldown <= 0) {
        this.fire(fm, -this.cooldown - dt); // the loop below moves it through this frame
        this.cooldown += 1 / (GUN.rate * (GUN.firstRate + (1 - GUN.firstRate) * this.spin));
        out.shots++;
        if (GUN.magazine && --this.ammo <= 0) {
          this.reloading = true;
          this.reloadT = 0;
          break;
        }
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
      if (GUN.magazine) this.load(dt);
    }

    this.flash.visible = this.firing && !this.unseen;
    if (this.firing) {
      this.muzzle(fm, this.flash.position, Math.random() < 0.5 ? 1 : -1).addScaledVector(fm.fwd, 0.8);
      this.flash.scale.setScalar((0.6 + Math.random() * 0.8) * (GUN.flash || 1));
    }

    this.hits?.update(dt); // before new ones start, so they begin at age 0
    let alive = 0;
    for (const b of this.bullets) {
      _p0.copy(b.p);
      b.v.y -= GUN.drop * dt;
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      const hit = targets.hitTest(_p0, b.p);
      if (hit) {
        out.hits++;
        out.struck = hit.kind;
        // Where the round came closest to the middle of the target, and halfway in from there.
        _d.copy(b.p).sub(_p0);
        const u = Math.min(1, Math.max(0, _v.copy(hit.pos).sub(_p0).dot(_d) / (_d.lengthSq() || 1)));
        this.land(b, _p0.addScaledVector(_d, u).lerp(hit.pos, 0.5), hit);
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
        this.land(b, this.wallHit);
        if (GUN.splash) this.splash(this.wallHit, targets, out);
        continue;
      }
      const ground = Math.max(this.groundHeight(b.p.x, b.p.z, b.p.y), 0);
      if (b.p.y < ground) {
        b.p.y = ground;
        if (b.number % GUN.dustEvery === 0) this.puff(b.p);
        this.land(b, b.p);
        if (GUN.splash) this.splash(b.p, targets, out);
        continue;
      }
      if (b.life <= 0) continue;
      this.bullets[alive++] = b;
    }
    this.bullets.length = alive;

    _s.set(GUN.thick || 1, GUN.thick || 1, GUN.tracer || TRACER_LENGTH);
    const turn = 1 - Math.exp(-dt * ROUND_TURN);
    let drawn = 0;
    for (let i = 0; i < alive; i++) {
      const b = this.bullets[i];
      // The two rounds of a pair leave one after the other. The first is drawn a bit back, so they fly side by side.
      const back = GUN.shown && b.number % 2 === 0 ? GUN.muzzleSpeed / GUN.rate : 0;
      const flown = (GUN.life - b.life) * GUN.muzzleSpeed - back;
      const seen = flown >= this.unseen && !(GUN.shown && (b.number >> 1) % GUN.shown);
      if (GUN.grows) _s.z = Math.min(GUN.tracer, Math.max(0.1, flown));
      _d.copy(b.d.lerp(_d.copy(b.v).normalize(), turn).normalize());
      _q.setFromUnitVectors(Z, _d);
      _p0.copy(b.p).addScaledVector(_d, -_s.z / 2 - back);
      this.slip(b, fm, flown, _p0);
      _m.compose(_p0, _q, _s);
      if (seen) this.tracers.setMatrixAt(drawn++, _m);
    }
    this.tracers.count = drawn;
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

  // An empty magazine fills in one go, a part-empty one shell by shell after a pause, like the rockets.
  load(dt) {
    const { magazine, reload, refillDelay, refill } = this.spec;
    this.idle += dt;
    if (!this.reloading && (this.ammo >= magazine || this.idle < refillDelay)) return;
    this.reloadT += dt;
    if (this.reloadT < (this.reloading ? reload : refill)) return;
    this.ammo = this.reloading ? magazine : this.ammo + 1;
    this.reloading = false;
    this.reloadT = 0;
  }

  // Shells that burst: soldiers near the impact are hit too.
  splash(at, targets, out) {
    const { splash, damage } = this.spec;
    for (const t of targets.list) {
      if (!t.alive || t.kind !== 'soldier' || t.pos.distanceToSquared(at) > splash * splash) continue;
      out.hits++;
      out.struck = t.kind;
      if (targets.damage(t, damage)) {
        out.kills++;
        out.killed.push(t.kind);
        out.at = t.pos.clone();
      }
    }
  }

  clear() {
    this.bullets.length = 0;
    this.hits?.clear();
    this.tracers.count = 0;
    this.flash.visible = false;
    this.heat = 0;
    this.spin = 0;
    this.overheated = false;
    this.ammo = this.spec?.magazine || 0;
    this.reloading = false;
    this.reloadT = this.idle = 0;
  }
}
