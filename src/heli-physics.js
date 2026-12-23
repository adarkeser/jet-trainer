// The second helicopter flight model: only fundamentals, no rules about angles. Three things push
// the helicopter, the same way at every angle and speed:
//   gravity: always straight down
//   the rotor: along the helicopter's up axis, as hard as W and S say
//   the air: slips past the nose, pushes hard on the side and the belly
// Speed in a dive, momentum in a bank, the climb from a pull-up and the top speed all come out of
// those three. If something feels wrong, change one of the numbers in PHYSICS. Do not add an
// "if the nose is this low" rule: that is what heli-flight.js grew into.
// How it lands, its size and its solid points are shared with heli-flight.js.
import * as THREE from 'three';
import { HeliFlightModel, HELI_TYPES } from './heli-flight.js';

const DEG = Math.PI / 180;
const STEP = 1 / 120; // s: longer frames are cut into pieces, so it flies the same at any frame rate

// Numbers of the attack helicopter (Hornbill).
export const PHYSICS = {
  gravity: 26, // m/s2. Heavier than real (9.8), and the rotor is that much stronger too: everything picks up speed faster
  power: 4.8, // the rotor's push with W held, in g. In the middle it is 1 (holds the weight), with S it is 0
  swing: 1.75, // the rotor pushes this many times harder along the ground than up. An arcade number, the same at every angle
  washout: 260, // m/s: the faster air already runs through the rotor, the less it pushes. At this speed nothing is left
  spool: 11, // how fast the push follows W and S (1/s)
  airNose: 0.0013, // air drag along the nose (1/m). Lower means faster dives, and a higher top speed
  airSide: 0.0075, // on the side: how soon a sideways slide turns into flying where the nose points
  airBelly: 0.0145, // on the belly and the top: bends the path when you pull up or push down at speed, and limits the climb
  tail: 0.2, // the tail fin turns the nose into the wind (1/s at 100 m/s of side wind)
  pitchRate: 62, // deg/s with the stick held all the way
  rollRate: 85,
  yawRate: 75,
  pitchWeight: 3.8, // how fast a turn builds up and stops (1/s). Lower feels heavier
  rollWeight: 2.9,
  yawWeight: 3,
  mouse: 1800, // how fast the mouse must move (counts a second) for a turn well on its way to full (76%). Slow movements stay slow
  landSink: 16.5, // m/s: coming down onto the wheels faster than this is a crash. S held from about 5 m still lands
};

// The scout (Wren) is lighter: a stronger rotor for its weight, and it turns quicker.
export const PHYSICS_TYPES = {
  heli: PHYSICS,
  scout: { ...PHYSICS, power: 5.4, spool: 13, pitchRate: 72, rollRate: 105, yawRate: 95, pitchWeight: 4.5, rollWeight: 3.4, yawWeight: 3.5 },
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _acc = new THREE.Vector3();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class HeliPhysicsModel extends HeliFlightModel {
  setType(type) {
    super.setType(type);
    this.physics = PHYSICS_TYPES[this.type]; // the object itself, so the ?tune sliders reach it
    // The rest of the landing limits and the ceiling stay those of the first model.
    const { hoverThrust, ceiling, landSlide, landTilt, restPitch } = HELI_TYPES[this.type].tuning;
    this.tuning = { hoverThrust, ceiling, landSlide, landTilt, restPitch, landSink: this.physics.landSink };
  }

  update(dt, input) {
    const c = clamp(input.collective ?? input.throttle ?? 0, -1, 1);
    this.collective = c;
    this.throttle = Math.abs(c) < 0.1 ? 0 : Math.sign(c);
    const pieces = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    for (let i = 0; i < pieces; i++) this.advance(dt / pieces, input, c);

    this.speed = this.vel.length();
    if (this.speed > 0.5) this.velDir.copy(this.vel).divideScalar(this.speed);
    else this.velDir.copy(this.fwd);
  }

  advance(dt, input, c) {
    const P = this.physics;
    const v = this.vel;
    const av = this.angVel;

    // Turning. The stick asks for a turn rate and the helicopter's weight makes it get there slowly.
    av.x += (input.pitch * P.pitchRate * DEG - av.x) * (1 - Math.exp(-dt * P.pitchWeight));
    av.y += (input.yaw * P.yawRate * DEG - av.y) * (1 - Math.exp(-dt * P.yawWeight));
    av.z += (input.roll * P.rollRate * DEG - av.z) * (1 - Math.exp(-dt * P.rollWeight));
    // Wind from the side on the tail fin: the nose swings into it.
    const wind = (P.tail * v.dot(this.right)) / 100;
    // The pilot's hand helps the feet: a yaw with the nose down also takes the rotor's push round.
    // Without it the nose turns and the helicopter keeps going the old way.
    const together = av.y * this.fwd.y * Math.max(this.up.y, 0);
    this.quaternion.multiply(_q.setFromAxisAngle(X, av.x * dt));
    this.quaternion.multiply(_q.setFromAxisAngle(Y, -(av.y + wind) * dt));
    this.quaternion.multiply(_q.setFromAxisAngle(Z, -(av.z - together) * dt));
    this.quaternion.normalize();
    this.updateAxes();

    // The rotor. It loses push as air already runs through it, and gains some when it falls into
    // the air. That one line limits the climb, the top speed and a slide in a bank.
    const target = c >= 0 ? 1 + c * (P.power - 1) : 1 + c;
    this.thrust += (target - this.thrust) * (1 - Math.exp(-dt * P.spool));
    const thin = 1 - 0.6 * clamp((this.position.y - this.tuning.ceiling) / 250, 0, 1);
    const through = v.dot(this.up);
    const push = this.thrust * P.gravity * thin * clamp(1 - through / P.washout, 0, 2);
    const acc = _acc.set(this.up.x * push * P.swing, this.up.y * push, this.up.z * push * P.swing);

    // The air, on each side of the body.
    const speed = v.length();
    acc.addScaledVector(this.fwd, -P.airNose * speed * v.dot(this.fwd));
    acc.addScaledVector(this.right, -P.airSide * speed * v.dot(this.right));
    acc.addScaledVector(this.up, -P.airBelly * speed * through);

    // What the crew feels: everything but gravity, along the helicopter's up axis.
    this.g += (acc.dot(this.up) / P.gravity - this.g) * (1 - Math.exp(-dt * 6));

    acc.y -= P.gravity;
    v.addScaledVector(acc, dt);
    this.position.addScaledVector(v, dt);
  }
}
