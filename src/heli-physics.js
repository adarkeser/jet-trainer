// How the helicopters fly: only fundamentals, no rules about angles. Three things push
// the helicopter, the same way at every angle and speed:
//   gravity: always straight down
//   the rotor: along the helicopter's up axis, as hard as W and S say
//   the air: slips past the nose, pushes hard on the side and the belly
// Gannet has a fourth for a moment: its propeller, along the nose (`shove`, see skills.js).
// Speed in a dive, momentum in a bank, the climb from a pull-up and the top speed all come out of
// those three. If something feels wrong, change one of the numbers in PHYSICS. Do not add an
// "if the nose is this low" rule: the first model (deleted, in git before 2026-12-25) grew into that.
// One exception, asked for by Adar: S may only ever push toward the floor, see `down` below.
// How it lands, its size and its solid points are shared with heli-flight.js.
import * as THREE from 'three';
import { HeliBody } from './heli-flight.js';

const DEG = Math.PI / 180;
const STEP = 1 / 120; // s: longer frames are cut into pieces, so it flies the same at any frame rate

// Numbers of the attack helicopter (Hornbill).
export const PHYSICS = {
  gravity: 36, // m/s2. Heavier than real (9.8), and the rotor is that much stronger too: everything picks up speed faster
  power: 3.1, // the rotor's push with W held, in g. In the middle it is 1 (holds the weight)
  sink: 1.1, // with S held the rotor lets go and pushes down this hard, in g, so S ends a climb as quickly as W ends a fall. Only toward the floor: none on its side or upside down
  sinkMax: 40, // m/s: the push down fades as the helicopter already sinks, and is gone at this speed. Gravity goes on alone
  climbMax: 0, // m/s: with W held, the push up beyond the weight fades as the helicopter already climbs, and is gone at this speed. The first moment and the push along the ground stay. 0 is no limit
  swing: 1.75, // the rotor pushes this many times harder along the ground than up. An arcade number, the same at every angle
  washout: 260, // m/s: the faster air already runs through the rotor, the less it pushes. At this speed nothing is left
  spool: 11, // how fast the push follows W and S (1/s)
  airNose: 0.0013, // air drag along the nose (1/m). Lower means faster dives, and a higher top speed
  airSide: 0.005, // on the side: how soon a sideways slide turns into flying where the nose points
  airBelly: 0.006, // on the belly and the top: bends the path when you pull up or push down at speed, and limits the climb
  tail: 0.2, // the tail fin turns the nose into the wind (1/s at 100 m/s of side wind)
  pitchRate: 62, // deg/s with the stick held all the way
  rollRate: 85,
  yawRate: 75,
  pitchWeight: 3.8, // how fast a turn builds up and stops (1/s). Lower feels heavier
  rollWeight: 2.9,
  yawWeight: 3,
  mouse: 1800, // how fast the mouse must move (counts a second) for a turn well on its way to full (76%). Slow movements stay slow
  gunDrift: 0.5, // how much of a slide or a climb the gun's rounds take along: 1 all of it, 0 they go exactly where the nose points
  landSink: 25.5, // m/s: coming down onto the wheels faster than this costs health. S held from about 5 m still lands
};

// The scout (Wren) is lighter: it answers and turns quicker. Its rotor had 3.5 g
// and no limit on the climb, but then it shot up too fast for a duel.
export const PHYSICS_TYPES = {
  heli: PHYSICS,
  scout: { ...PHYSICS, power: 2.9, climbMax: 50, sink: 1.5, spool: 13, pitchRate: 72, rollRate: 105, yawRate: 95, pitchWeight: 4.5, rollWeight: 3.4, yawWeight: 3.5 },
};

// Helicopters that fly differently from the rest of their kind, by their name in roster.js.
export const PHYSICS_CRAFTS = {
  // Hollow: little weight for its rotor, so it is quick in every direction, and the wind blows through
  // its open tail, so it can fly one way and keep its nose on something else.
  stilt: {
    ...PHYSICS_TYPES.scout,
    power: 4.6, climbMax: 0, sink: 2.2, sinkMax: 50, spool: 20,
    swing: 2.1, washout: 300, airNose: 0.0007, // these three make the top speed
    airSide: 0.0025, tail: 0.03, // the open frame
    pitchRate: 90, rollRate: 155, yawRate: 140, pitchWeight: 7, rollWeight: 7, yawWeight: 7,
    landSink: 31, // S pushes it down harder, so this keeps the usual landing from about 5 m
  },
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _acc = new THREE.Vector3();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class HeliPhysicsModel extends HeliBody {
  // id: its name in roster.js, for those with numbers of their own.
  setType(type, look, id) {
    super.setType(type, look);
    this.own = Object.hasOwn(PHYSICS_CRAFTS, id ?? '') ? PHYSICS_CRAFTS[id] : null;
    Object.defineProperty(this.tuning, 'landSink', { get: () => this.physics.landSink });
  }

  // The object itself, so the ?tune sliders reach it.
  get physics() {
    return this.own ?? PHYSICS_TYPES[this.type];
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
    // After a knock (impact.js) it keeps spinning for a moment before the stick gets it back.
    const hold = dt * (1 - 0.8 * this.daze);
    av.x += (input.pitch * P.pitchRate * DEG - av.x) * (1 - Math.exp(-hold * P.pitchWeight));
    av.y += (input.yaw * P.yawRate * DEG - av.y) * (1 - Math.exp(-hold * P.yawWeight));
    av.z += (input.roll * P.rollRate * DEG - av.z) * (1 - Math.exp(-hold * P.rollWeight));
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
    const target = c >= 0 ? 1 + c * (P.power - 1) : 1 + c * (1 + P.sink);
    this.thrust += (target - this.thrust) * (1 - Math.exp(-dt * P.spool));
    const thin = 1 - 0.6 * clamp((this.position.y - this.tuning.ceiling) / 250, 0, 1);
    const through = v.dot(this.up);
    const push = Math.max(this.thrust, 0) * P.gravity * thin * clamp(1 - through / P.washout, 0, 2);
    const acc = _acc.set(this.up.x * push * P.swing, this.up.y * push, this.up.z * push * P.swing);

    // Holding W does not climb faster and faster. Squared, so the first moment keeps its strength.
    if (P.climbMax && this.thrust > 1 && this.up.y > 0) {
      acc.y -= this.up.y * push * (1 - 1 / this.thrust) * clamp(v.y / P.climbMax, 0, 1) ** 2;
    }

    // S pushes straight down, at full strength when level and not at all from the side to upside
    // down. Pushing along the rotor's axis instead would lift it when upside down.
    const down = Math.max(-this.thrust, 0) * P.gravity * thin * Math.max(this.up.y, 0);
    acc.y -= down * clamp(1 + v.y / P.sinkMax, 0, 1);

    acc.addScaledVector(this.fwd, this.shove);

    // The air, on each side of the body. Side and belly do not add up: sliding fast sideways must
    // not slow the fall.
    const ahead = v.dot(this.fwd);
    const slide = v.dot(this.right);
    const speed = v.length();
    acc.addScaledVector(this.fwd, -P.airNose * speed * ahead);
    acc.addScaledVector(this.right, -P.airSide * Math.hypot(ahead, slide) * slide);
    acc.addScaledVector(this.up, -P.airBelly * Math.hypot(ahead, through) * through);

    // What the crew feels: everything but gravity, along the helicopter's up axis.
    this.g += (acc.dot(this.up) / P.gravity - this.g) * (1 - Math.exp(-dt * 6));

    acc.y -= P.gravity;
    v.addScaledVector(acc, dt);
    this.position.addScaledVector(v, dt);
  }
}
