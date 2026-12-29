// What both helicopters share whatever numbers they fly with: size, wheels, solid points, landing
// and crashing. How they move through the air is in heli-physics.js.
import * as THREE from 'three';

const DEG = Math.PI / 180;

// The same for both helicopters.
const SHARED = {
  hoverThrust: 1, // rotor push with W and S let go, in g: holds height when level
  ceiling: 1500, // the rotor loses push above this height
  landSlide: 22, // m/s: touching down faster than this along the ground is no landing: it scrapes and bounces (impact.js)
  landGrip: 11, // m/s2: how hard the wheels hold on to the ground with W and S let go. S presses them down, up to twice as hard. W takes the weight off, up to nothing
  landTilt: 0.8, // touching down tilted more than about 37 degrees is no landing either
};

const points = (list) => list.map((p) => new THREE.Vector3(...p));

// Hornbill and Wren. The others have their own points in heli-looks.js. gear: wheels or skids, where it stands on the ground (nose is -Z).
// restPitch: deg, how far nose up it sits on its wheels.
// strike: points that must never touch the ground or a wall: nose, tail, fins, wing tips, and the
// rotor hub and blade tips. size: m, for flying into a target or a building.
export const HELI_TYPES = {
  // Hornbill, the attack helicopter.
  heli: {
    restPitch: 5.7,
    size: 4,
    gear: points([[-1.1, -1.84, -2.55], [1.1, -1.84, -2.55], [0, -0.89, 7]]),
    strike: points([[0, -0.35, -7.15], [0, -1.1, -6.64], [0, 0.1, 8.3], [0, 3.6, 9.2], [-2.8, -0.1, -0.85], [2.8, -0.1, -0.85],
      [0, 2.6, -0.75], [-7.3, 2.5, -0.75], [7.3, 2.5, -0.75], [0, 2.5, -8.05], [0, 2.5, 6.55]]),
  },
  // Wren, the scout helicopter: small, light and quick.
  scout: {
    restPitch: 0,
    size: 2.6,
    gear: points([[-0.98, -1.565, -1.9], [0.98, -1.565, -1.9], [-0.98, -1.565, 1.15], [0.98, -1.565, 1.15]]),
    strike: points([[0, -0.25, -2.62], [0, -0.15, 5.2], [-0.88, 1.5, 5.15], [0.88, 1.5, 5.15], [-1.75, -0.66, -1.2], [1.75, -0.66, -1.2],
      [0, 1.82, -0.35], [-4.25, 1.72, -0.35], [4.25, 1.72, -0.35], [0, 1.72, -4.6], [0, 1.72, 3.9]]),
  },
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _rest = new THREE.Quaternion();
const _p = new THREE.Vector3();

export class HeliBody {
  constructor(type = 'heli') {
    this.isHeli = true;
    this.setType(type);
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.velDir = new THREE.Vector3(0, 0, -1);
    this.speed = 0; // m/s
    this.angVel = new THREE.Vector3(); // x pitch, y yaw, z roll (rad/s)
    this.collective = 0; // -1 down, 0 middle, 1 up
    this.thrust = this.tuning.hoverThrust; // rotor push in g, follows the collective
    this.daze = 0; // 0 to 1, how much a knock (impact.js) took from the controls
    this.shove = 0; // m/s2 along the nose from a propeller, see skills.js
    this.landed = false;
    this.rotor = 1; // rotor speed, 0 to 1
    // Same fields as the jet's FlightModel, so the HUD, guns and sound can read either.
    this.throttle = 0;
    this.boost = false;
    this.fuel = 1;
    this.dry = false;
    this.maneuver = '';
    this.drift = 0;
    this.lift = 1;
    this.turnEff = 1;
    this.g = 1;
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.right = new THREE.Vector3(1, 0, 0);
  }

  // look: this helicopter's own wheels and solid points (heli-looks.js), if it has them. Those stand level.
  setType(type, look) {
    this.type = HELI_TYPES[type] ? type : 'heli';
    const usual = HELI_TYPES[this.type];
    const { size = usual.size, gear, strike, restPitch = 0 } = look?.gear ? look : usual;
    Object.assign(this, { size, gear, strike });
    this.tuning = { ...SHARED, restPitch, landSink: 13 }; // landSink, m/s: coming down onto the wheels faster than this costs health
  }

  reset(position, heading, kmh = 0) {
    this.position.copy(position);
    this.quaternion.setFromAxisAngle(Y, heading);
    this.updateAxes();
    this.vel.copy(this.fwd).multiplyScalar(kmh / 3.6);
    this.speed = this.vel.length();
    this.velDir.copy(this.fwd);
    this.angVel.set(0, 0, 0);
    this.collective = 0;
    this.thrust = this.tuning.hoverThrust;
    this.throttle = 0;
    this.shove = 0;
    this.daze = 0;
    this.landed = false;
    this.g = 1;
  }

  updateAxes() {
    this.fwd.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(this.quaternion);
    this.right.set(1, 0, 0).applyQuaternion(this.quaternion);
  }

  get kmh() {
    return this.speed * 3.6;
  }

  // Vertical speed in m/s, up is positive.
  get climb() {
    return this.vel.y;
  }

  // Wheels against the ground. Returns 'landed' while it sits on its wheels, else null. A touchdown that
  // is too hard, fast or tilted for that, and water, is for impact.js.
  touchGround(dt, groundHeight) {
    let pen = -Infinity;
    let water = false;
    for (const w of this.gear) {
      _p.copy(w).applyQuaternion(this.quaternion).add(this.position);
      const h = groundHeight(_p.x, _p.z);
      const d = Math.max(h, 0) - _p.y;
      if (d > pen) {
        pen = d;
        water = h < 0;
      }
    }
    // A few centimetres of slack, so a heli settling on its wheels stays landed.
    if (pen <= -0.03) {
      this.landed = false;
      return null;
    }
    pen = Math.max(pen, 0);
    const v = this.vel;
    // The wheels hold on to the ground, also when it comes in too fast to land. Harder than any push of a
    // slightly tilted rotor, so it stops and stays.
    if (!water && this.up.y >= this.tuning.landTilt) {
      const load = Math.min(2, Math.max(0, 2 - this.thrust));
      const along = Math.hypot(v.x, v.z);
      const left = Math.max(0, along * Math.exp(-dt * load) - this.tuning.landGrip * load * dt);
      if (along > 0) {
        v.x *= left / along;
        v.z *= left / along;
      }
    }
    if (water || -v.y > this.tuning.landSink || Math.hypot(v.x, v.z) > this.tuning.landSlide || this.up.y < this.tuning.landTilt) {
      this.landed = false;
      return null;
    }
    this.landed = true;
    this.position.y += pen;
    if (v.y < 0) v.y = 0;
    // Settle on the wheels unless the collective is lifting it off: level out, nose a little up,
    // keep the heading.
    if (this.thrust < this.tuning.hoverThrust + 0.05) {
      const heading = Math.atan2(-this.fwd.x, -this.fwd.z);
      _rest.setFromAxisAngle(Y, heading).multiply(_q.setFromAxisAngle(X, this.tuning.restPitch * DEG));
      this.quaternion.slerp(_rest, 1 - Math.exp(-dt * 4));
      this.angVel.x *= Math.exp(-dt * 8);
      this.angVel.z *= Math.exp(-dt * 8);
      this.updateAxes();
      // Keep the lowest wheel on the ground while it settles, and hold it still once slow.
      this.position.y -= this.wheelHeight(groundHeight);
      if (Math.hypot(v.x, v.z) < 1.5) v.set(0, 0, 0);
    }
    this.speed = v.length();
    return 'landed';
  }

  // Height of the wheels above the ground under the heli.
  wheelHeight(groundHeight) {
    let min = Infinity;
    for (const w of this.gear) {
      _p.copy(w).applyQuaternion(this.quaternion).add(this.position);
      min = Math.min(min, _p.y - Math.max(groundHeight(_p.x, _p.z), 0));
    }
    return min;
  }
}
