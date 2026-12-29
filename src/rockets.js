// Unguided rockets for the helicopters and the stealth jet, fired left and right in turn. They leave a smoke trail, speed up while the motor burns and
// drop a little. They explode on impact with splash damage. The HUD aims with predict().
// How they look is in rocket-fx.js.
import * as THREE from 'three';
import { Explosion } from './explosion.js';
import { RocketFx } from './rocket-fx.js';

export const ROCKETS = {
  interval: 0.13, // seconds between rockets while fire is held
  reload: 4, // seconds to fill empty pods
  refillDelay: 2, // after this long without firing, part-empty pods refill...
  refill: 0.5, // ...one rocket every this many seconds
  launchSpeed: 90, // m/s on top of the heli's own speed
  topSpeed: 480, // the motor speeds the rocket up to this, m/s
  burn: 900, // m/s² while it speeds up
  fins: 4, // 1/s: once the motor is out, how fast the air turns it from where the nose pointed to where it really flies
  gravity: 5, // m/s², lighter than real for an arcade feel
  spread: 0.006, // radians
  life: 3.5, // seconds
  radius: 7, // blast radius, m
  damage: 48, // at the center: about four on a tank, any soldier in the blast dies
  blastSize: 0.35, // explosion size
};

const MAX_LIVE = 24;

const _p0 = new THREE.Vector3();
const _prev = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _face = new THREE.Vector3();
const _way = new THREE.Vector3();
const _hit = new THREE.Vector3();

export class Rockets {
  // offset: front of the right pod. capacity: rockets before a reload.
  setPods(offset, capacity) {
    this.offset = offset;
    this.capacity = capacity;
    this.reset();
  }

  constructor(scene, world, targets) {
    this.offset = new THREE.Vector3(2.32, -0.5, -1.75);
    this.capacity = 4;
    this.world = world;
    this.targets = targets;
    this.fx = new RocketFx(scene, MAX_LIVE);
    this.live = []; // { p, v, d, life }, d: where it points, and what the smoke needs
    this.blasts = [0, 1, 2, 3, 4, 5].map(() => new Explosion(scene));
    this.nextBlast = 0;
    this.reset();
  }

  reset() {
    this.ammo = this.capacity;
    this.reloading = false;
    this.reloadT = 0;
    this.idle = 0;
    this.cool = 0;
    this.side = 1;
    this.live.length = 0;
    this.fx.reset();
    for (const b of this.blasts) b.stop();
  }

  // Front of a pod in world space. side is 1 for the right pod, -1 for the left, 0 between them.
  pod(fm, side, out) {
    return out.set(this.offset.x * side, this.offset.y, this.offset.z).applyQuaternion(fm.quaternion).add(fm.position);
  }

  // One physics step shared by real rockets and the aim prediction.
  // d: where the rocket points. The motor pushes that way, not the way it happens to slide, or the
  // aircraft's own sideways speed would grow with it.
  static step(p, v, d, dt) {
    const s = v.length();
    const burning = s < ROCKETS.topSpeed - 1; // the slack keeps gravity from lighting it again
    if (burning) v.addScaledVector(d, Math.min(ROCKETS.burn * dt, ROCKETS.topSpeed - s));
    v.y -= ROCKETS.gravity * dt;
    p.addScaledVector(v, dt);
    // Turning while it burns would push it further off to the side.
    if (!burning) d.lerp(_way.copy(v).normalize(), 1 - Math.exp(-dt * ROCKETS.fins)).normalize();
  }

  launch(fm) {
    if (this.live.length >= MAX_LIVE) return false;
    const r = { p: new THREE.Vector3(), v: new THREE.Vector3(), d: new THREE.Vector3(), life: ROCKETS.life };
    this.pod(fm, this.side, r.p);
    this.side = -this.side;
    _d.copy(fm.fwd);
    _d.x += (Math.random() - 0.5) * ROCKETS.spread * 2;
    _d.y += (Math.random() - 0.5) * ROCKETS.spread * 2;
    _d.z += (Math.random() - 0.5) * ROCKETS.spread * 2;
    r.v.copy(fm.vel || _v.copy(fm.velDir).multiplyScalar(fm.speed));
    r.d.copy(_d.normalize());
    this.fx.launch(r, _d, r.v);
    r.v.addScaledVector(_d, ROCKETS.launchSpeed);
    this.live.push(r);
    this.ammo--;
    return true;
  }

  // The ground right under p, or null when p is well above it.
  near(p) {
    const ground = this.ground(p);
    return p.y - ground < 3 ? ground : null;
  }

  ground(p) {
    return Math.max(this.world.groundHeight(p.x, p.z, p.y), 0);
  }

  // Returns what happened this frame for score, sound and the controller.
  update(dt, fm, trigger) {
    const out = { shots: 0, hits: 0, kills: 0, booms: 0, killed: [], at: null }; // at: where the last one exploded
    const R = ROCKETS;
    this.fx.tick(dt);
    this.cool -= dt;
    if (trigger && this.ammo > 0 && !this.reloading) {
      this.idle = 0;
      if (this.cool <= 0 && this.launch(fm)) {
        this.cool = R.interval;
        out.shots++;
      }
    } else {
      this.idle += dt;
    }
    // Empty pods reload in one go; part-empty ones top up after a pause in firing.
    if (this.ammo === 0 && !this.reloading) {
      this.reloading = true;
      this.reloadT = 0;
    }
    if (this.reloading) {
      this.reloadT += dt;
      if (this.reloadT >= R.reload) {
        this.ammo = this.capacity;
        this.reloading = false;
      }
    } else if (this.ammo < this.capacity && this.idle > R.refillDelay) {
      this.reloadT += dt;
      if (this.reloadT >= R.refill) {
        this.ammo++;
        this.reloadT = 0;
      }
    } else {
      this.reloadT = 0;
    }

    for (const b of this.blasts) b.update(dt);
    let keep = 0;
    for (const r of this.live) {
      _p0.copy(r.p);
      Rockets.step(r.p, r.v, r.d, dt);
      r.life -= dt;
      let at = null;
      const target = this.targets.hitTest(_p0, r.p);
      if (target) at = _hit.copy(target.pos);
      else if (this.world.buildingHit(_p0, r.p, _hit)) at = _hit;
      else if (r.p.y <= this.ground(r.p)) {
        r.p.y = this.ground(r.p);
        at = r.p;
      }
      if (at) r.p.copy(at);
      this.fx.trail(r, dt);
      if (at || r.life <= 0) {
        if (at) {
          this.explode(at, out);
          out.booms++;
          out.at = at.clone();
        }
        continue;
      }
      this.live[keep++] = r;
    }
    this.live.length = keep;

    this.fx.draw(this.live, dt);
    return out;
  }

  // Damages everything in the blast. A rocket that hurts anything counts as a hit.
  explode(at, out) {
    this.blasts[this.nextBlast++ % this.blasts.length].start(at, ROCKETS.blastSize, this.near(at));
    let hit = false;
    for (const t of this.targets.list) {
      if (!t.alive) continue;
      const d = t.pos.distanceTo(at);
      const reach = ROCKETS.radius + t.radius * 0.5;
      if (d >= reach) continue;
      hit = true;
      if (this.targets.damage(t, ROCKETS.damage * Math.pow(1 - d / reach, 0.6))) {
        out.kills++;
        out.killed.push(t.kind);
      }
    }
    if (hit) out.hits++;
  }

  // Where a rocket fired now would hit, for the HUD reticle: the ground, or the end of its flight.
  // The ground crossing is placed between the last two steps, so the reticle slides smoothly
  // instead of jumping a whole step (up to about 10 m) at a time.
  predict(fm, out) {
    this.pod(fm, 0, out);
    _v.copy(fm.vel || _d.copy(fm.velDir).multiplyScalar(fm.speed)).addScaledVector(fm.fwd, ROCKETS.launchSpeed);
    _face.copy(fm.fwd);
    const dt = 0.02;
    // Between rock walls the line itself is checked, like for a real rocket. Heights alone made the
    // reticle flicker there: inside a wall the ground is its top, a step before it still its foot.
    const { run, tight } = this.world;
    const ground = (p) => (tight ? 0 : this.ground(p)); // rock is a wall there too, only water is left
    let above = out.y - ground(out);
    for (let t = 0; t < ROCKETS.life; t += dt) {
      _prev.copy(out);
      Rockets.step(out, _v, _face, dt);
      // In the gorge and the canyon you aim at walls, not at the ground.
      if (tight && this.world.buildingHit(_prev, out, _hit)) return out.copy(_hit);
      const now = out.y - ground(out);
      if (now <= 0) {
        out.lerpVectors(_prev, out, above / Math.max(above - now, 1e-6));
        out.y = ground(out);
        return out;
      }
      if (run && this.world.buildingHit(_prev, out, _hit)) return out.copy(_hit);
      above = now;
    }
    return out;
  }
}
