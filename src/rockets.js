// Unguided rockets for the helicopters and the stealth jet, fired left and right in turn. They leave a smoke trail, speed up while the motor burns and
// drop a little. They explode on impact with splash damage. The HUD aims with predict().
import * as THREE from 'three';
import { Explosion } from './jet.js';

export const ROCKETS = {
  interval: 0.13, // seconds between rockets while fire is held
  reload: 4, // seconds to fill empty pods
  refillDelay: 2, // after this long without firing, part-empty pods refill...
  refill: 0.5, // ...one rocket every this many seconds
  launchSpeed: 90, // m/s on top of the heli's own speed
  topSpeed: 480, // the motor speeds the rocket up to this, m/s
  burn: 900, // m/s² while it speeds up
  gravity: 5, // m/s², lighter than real for an arcade feel
  spread: 0.006, // radians
  life: 3.5, // seconds
  radius: 7, // blast radius, m
  damage: 48, // at the center: about four on a tank, any soldier in the blast dies
  blastSize: 0.35, // explosion size
};

const MAX_LIVE = 24;
const MAX_PUFFS = 1400;
const PUFF_GAP = 7; // m of flight between smoke puffs
const PUFF_LIFE = 1.3;

const _p0 = new THREE.Vector3();
const _prev = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const IDENTITY = new THREE.Quaternion();

// Smoke puffs share one instanced mesh; each fades on its own through an extra attribute.
function smokeMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#d9d6d0', transparent: true, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
  };
  return m;
}

function rocketMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 1.0, 8).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#3d4236', roughness: 0.6 }),
  );
  g.add(body);
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6).scale(1, 1, 3.5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc46b').multiplyScalar(3), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  flame.position.z = 0.8;
  g.add(flame);
  g.visible = false;
  return g;
}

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
    this.meshes = [];
    for (let i = 0; i < MAX_LIVE; i++) {
      const m = rocketMesh();
      scene.add(m);
      this.meshes.push(m);
    }
    this.live = []; // { mesh, p, v, life, trail }
    this.blasts = [0, 1, 2, 3, 4, 5].map(() => new Explosion(scene));
    this.nextBlast = 0;

    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    this.fade = new Float32Array(MAX_PUFFS);
    puffGeo.setAttribute('aFade', new THREE.InstancedBufferAttribute(this.fade, 1));
    this.smoke = new THREE.InstancedMesh(puffGeo, smokeMaterial(), MAX_PUFFS);
    this.smoke.frustumCulled = false;
    this.smoke.count = 0;
    scene.add(this.smoke);
    this.puffs = []; // { p, t, size }
    this.reset();
  }

  reset() {
    this.ammo = this.capacity;
    this.reloading = false;
    this.reloadT = 0;
    this.idle = 0;
    this.cool = 0;
    this.side = 1;
    for (const r of this.live) r.mesh.visible = false;
    this.live.length = 0;
    this.puffs.length = 0;
    this.smoke.count = 0;
    for (const b of this.blasts) b.stop();
  }

  // Front of a pod in world space. side is 1 for the right pod, -1 for the left, 0 between them.
  pod(fm, side, out) {
    return out.set(this.offset.x * side, this.offset.y, this.offset.z).applyQuaternion(fm.quaternion).add(fm.position);
  }

  // One physics step shared by real rockets and the aim prediction.
  static step(p, v, dt) {
    const s = v.length();
    if (s < ROCKETS.topSpeed && s > 0) v.multiplyScalar(Math.min(ROCKETS.topSpeed, s + ROCKETS.burn * dt) / s);
    v.y -= ROCKETS.gravity * dt;
    p.addScaledVector(v, dt);
  }

  launch(fm) {
    const mesh = this.meshes.find((m) => !m.visible);
    if (!mesh) return false;
    const r = { mesh, p: new THREE.Vector3(), v: new THREE.Vector3(), life: ROCKETS.life, trail: 0 };
    this.pod(fm, this.side, r.p);
    this.side = -this.side;
    _d.copy(fm.fwd);
    _d.x += (Math.random() - 0.5) * ROCKETS.spread * 2;
    _d.y += (Math.random() - 0.5) * ROCKETS.spread * 2;
    _d.z += (Math.random() - 0.5) * ROCKETS.spread * 2;
    r.v.copy(fm.vel || _v.copy(fm.velDir).multiplyScalar(fm.speed)).addScaledVector(_d.normalize(), ROCKETS.launchSpeed);
    mesh.visible = true;
    this.live.push(r);
    this.ammo--;
    return true;
  }

  puff(p, size) {
    if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
    this.puffs.push({ p: p.clone(), t: 0, size });
  }

  ground(p) {
    return Math.max(this.world.groundHeight(p.x, p.z, p.y), 0);
  }

  // Returns what happened this frame for score, sound and the controller.
  update(dt, fm, trigger) {
    const out = { shots: 0, hits: 0, kills: 0, booms: 0, killed: [], at: null }; // at: where the last one exploded
    const R = ROCKETS;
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
      Rockets.step(r.p, r.v, dt);
      r.life -= dt;
      // Smoke every few metres along the path.
      r.trail += r.p.distanceTo(_p0);
      while (r.trail > PUFF_GAP) {
        r.trail -= PUFF_GAP;
        this.puff(_v.copy(r.p).lerp(_p0, r.trail / Math.max(r.p.distanceTo(_p0), 0.001)), 0.5);
      }
      let at = null;
      const target = this.targets.hitTest(_p0, r.p);
      if (target) at = _hit.copy(target.pos);
      else if (this.world.buildingHit(_p0, r.p, _hit)) at = _hit;
      else if (r.p.y <= this.ground(r.p)) {
        r.p.y = this.ground(r.p);
        at = r.p;
      }
      if (at || r.life <= 0) {
        if (at) {
          this.explode(at, out);
          out.booms++;
          out.at = at.clone();
        }
        r.mesh.visible = false;
        continue;
      }
      r.mesh.position.copy(r.p);
      r.mesh.quaternion.copy(_q.setFromUnitVectors(Z, _d.copy(r.v).normalize().negate()));
      this.live[keep++] = r;
    }
    this.live.length = keep;

    // Smoke puffs grow and fade.
    let n = 0;
    let alive = 0;
    for (const puff of this.puffs) {
      puff.t += dt;
      if (puff.t >= PUFF_LIFE) continue;
      this.puffs[alive++] = puff;
    }
    this.puffs.length = alive;
    for (const puff of this.puffs) {
      const k = puff.t / PUFF_LIFE;
      _s.setScalar(puff.size + k * 2.6);
      _m.compose(puff.p, IDENTITY, _s);
      this.smoke.setMatrixAt(n, _m);
      this.fade[n] = 0.5 * (1 - k) * (1 - k);
      n++;
    }
    this.smoke.count = n;
    this.smoke.instanceMatrix.needsUpdate = true;
    this.smoke.geometry.attributes.aFade.needsUpdate = true;
    return out;
  }

  // Damages everything in the blast. A rocket that hurts anything counts as a hit.
  explode(at, out) {
    this.blasts[this.nextBlast++ % this.blasts.length].start(at, ROCKETS.blastSize);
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
    const dt = 0.02;
    let above = out.y - this.ground(out);
    for (let t = 0; t < ROCKETS.life; t += dt) {
      _prev.copy(out);
      Rockets.step(out, _v, dt);
      const now = out.y - this.ground(out);
      if (now <= 0) {
        out.lerpVectors(_prev, out, above / Math.max(above - now, 1e-6));
        out.y = this.ground(out);
        return out;
      }
      // In the gorge you aim at walls, not at the ground.
      if (this.world.run && this.world.buildingHit(_prev, out, _hit)) return out.copy(_hit);
      above = now;
    }
    return out;
  }
}
