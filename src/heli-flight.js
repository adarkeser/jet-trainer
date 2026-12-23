// The first helicopter flight model. The newer one, without rules about angles, is heli-physics.js.
// M switches between them in flight.
// Arcade helicopter flight model in the Battlefield style, Helicopter Control Assist off.
// Only two things move the heli: the rotor, which pushes along the heli's up axis as hard as the
// collective (W and S) says, and gravity. With the collective in the middle the push holds the
// heli's weight, so a level heli hovers. The heli keeps its momentum: tilt the rotor and the push
// goes that way, roll past the side and it flings you sideways and down, S lets gravity win.
// W runs out of push at high speed, so the last of the speed comes from height: climb, then dive.
// At speed the flight path follows the nose like a dart, so nose down dives at the ground and
// nose up zooms up. Nothing levels the heli for you: it stays at whatever angle you leave it.
import * as THREE from 'three';

const DEG = Math.PI / 180;

// All feel numbers live here. They are guesses, not measured from BF6.
export const HELI = {
  gravity: 17, // m/s2, heavier than real (9.8). The rotor is that much stronger too, so a hover is the same, but every tilt, climb and fall picks up speed faster
  hoverThrust: 1, // rotor push with the collective in the middle, in g: holds height when level
  tiltGain: 2.2, // a small tilt pushes sideways as if it were this many times bigger, up to all of the rotor's push. Holding the heli up is not affected
  climbThrust: 4.6, // collective up (W): 3.6 g more than the weight, to start a climb or catch a fall fast
  climbMax: 130, // m/s: W's extra lift fades as the climb nears this, and grows (up to 1.6x) while falling
  climbRush: 1.05, // m/s of climb given up per m/s of forward speed: straight up climbs best, a small tilt still climbs a bit
  rushMax: 110, // m/s: W's extra push forward or sideways fades as the heli gets this fast in the direction of the push. The last bit of speed has to come from height
  steepLow: 12, // deg: with W held, a nose this little below the path does not pull the path down...
  steepHigh: 40, // ...and from here it dives fully and W hardly holds it up
  dropThrust: 0, // collective down (S): the rotor stops pushing and gravity takes over
  spool: 15, // how fast the push follows the collective (1/s)
  tiltLoss: 0.4, // tipped far over, the middle collective holds the heli up by up to this share less, so the fall really builds: starts at 25 degrees, full at 65. The sideways push stays whole
  bankLow: 30, // deg: banked more than this, W's extra lift starts to go...
  bankHigh: 60, // ...and from here W only pushes sideways, so gravity takes the heli down
  transLift: 0.08, // extra lift in forward flight, as a share of the hover push
  transLiftLowKmh: 40,
  transLiftHighKmh: 150,
  maxKmh: 560, // soft top speed: drag climbs steeply above it
  drag: 0.0009, // air drag, grows with speed squared: low, so a dive keeps building speed
  damp: 0.008, // light drag at any speed (1/s)
  inflowDamp: 0.15, // near a hover the rotor resists air flowing through its disc (1/s): climbing, sinking, or sliding while tilted. Gone in forward flight.
  sideDamp: 0.15, // near level a sideways slide fades out (1/s). Not in a bank: there the rotor pushes sideways on purpose, and on its side this would brake the fall
  weathervane: 2.5, // in a bank, at speed, the tail swings the nose into the turn (1/s). Never against a yaw: the nose stays where you put it
  turnFollow: 3, // at speed, while near level, the flight path swings round toward the nose's heading (1/s)
  diveFollow: 2, // at speed, when the nose points below the flight path, the path tips down toward it (1/s)
  zoomFollow: 1.6, // at speed, when the nose points above the path, the path tips up toward it (1/s)...
  zoomCost: 0.55, // ...but each radian it tips up costs this share of the speed: speed buys a climb, never free lift
  followLowKmh: 40, // both start here...
  followHighKmh: 150, // ...and are full here
  pitchRate: 80, // deg/s at full input
  rollRate: 120,
  yawRate: 90, // in a hover
  yawRateFast: 40, // at top speed
  pitchResponse: 4.5,
  rollResponse: 5,
  yawResponse: 3.5,
  ceiling: 1500, // the rotor loses push above this height
  landSink: 13, // m/s: coming down onto the wheels faster than this is a crash. S held from about 5 m still lands.
  landSlide: 22, // m/s: touching down faster than this along the ground is a crash
  landTilt: 0.8, // touching down tilted more than about 37 degrees is a crash
  restPitch: 5.7, // deg: on its wheels the heli sits a little nose up, on all three wheels
};

const points = (list) => list.map((p) => new THREE.Vector3(...p));

// The two helicopters. gear: wheels or skids, where it stands on the ground (nose is -Z).
// strike: points that must never touch the ground or a wall: nose, tail, fins, wing tips, and the
// rotor hub and blade tips. size: m, for flying into a target or a building.
export const HELI_TYPES = {
  // Hornbill, the attack helicopter. HELI is tuned for it.
  heli: {
    tuning: HELI,
    size: 4,
    gear: points([[-1.1, -1.84, -2.55], [1.1, -1.84, -2.55], [0, -0.89, 7]]),
    strike: points([[0, -0.35, -7.15], [0, -1.1, -6.64], [0, 0.1, 8.3], [0, 3.6, 9.2], [-2.8, -0.1, -0.85], [2.8, -0.1, -0.85],
      [0, 2.6, -0.75], [-7.3, 2.5, -0.75], [7.3, 2.5, -0.75], [0, 2.5, -8.05], [0, 2.5, 6.55]]),
  },
  // Wren, the scout helicopter: small, light and quick, but slower flat out.
  scout: {
    tuning: {
      ...HELI,
      climbThrust: 5.8, climbMax: 150, spool: 19, maxKmh: 520, drag: 0.0011,
      pitchRate: 100, rollRate: 155, yawRate: 120, yawRateFast: 58,
      pitchResponse: 6, rollResponse: 6.8, yawResponse: 4.8,
      restPitch: 0,
    },
    size: 2.6,
    gear: points([[-0.98, -1.565, -1.9], [0.98, -1.565, -1.9], [-0.98, -1.565, 1.15], [0.98, -1.565, 1.15]]),
    strike: points([[0, -0.25, -2.62], [0, -0.3, 6], [-0.83, 1.4, 6], [0.83, 1.4, 6], [-1.75, -0.66, -1.2], [1.75, -0.66, -1.2],
      [0, 2.07, -0.35], [-4.25, 1.97, -0.35], [4.25, 1.97, -0.35], [0, 1.97, -4.6], [0, 1.97, 3.9]]),
  },
};

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _rest = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _p = new THREE.Vector3();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const smoothstep = (a, b, x) => smooth((x - a) / (b - a));

export class HeliFlightModel {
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

  setType(type) {
    this.type = HELI_TYPES[type] ? type : 'heli';
    Object.assign(this, HELI_TYPES[this.type]); // tuning, gear, strike, size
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
    this.landed = false;
    this.g = 1;
  }

  // Take over from the other helicopter model in the middle of a flight.
  takeOver(from) {
    this.position.copy(from.position);
    this.quaternion.copy(from.quaternion);
    this.vel.copy(from.vel);
    this.velDir.copy(from.velDir);
    this.angVel.copy(from.angVel);
    for (const k of ['speed', 'thrust', 'collective', 'throttle', 'landed', 'g']) this[k] = from[k];
    this.updateAxes();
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

  update(dt, input) {
    const H = this.tuning;
    const v = this.vel;
    const av = this.angVel;
    const hSpeed = Math.hypot(v.x, v.z);

    // Rotation: commands become target rates, actual rates chase them. Yaw loses authority at speed.
    const yawRate = H.yawRate + (H.yawRateFast - H.yawRate) * smoothstep(60, H.maxKmh, this.kmh);
    av.x += (input.pitch * H.pitchRate * DEG - av.x) * (1 - Math.exp(-dt * H.pitchResponse));
    av.y += (input.yaw * yawRate * DEG - av.y) * (1 - Math.exp(-dt * H.yawResponse));
    av.z += (input.roll * H.rollRate * DEG - av.z) * (1 - Math.exp(-dt * H.rollResponse));

    // Weathervane: in a bank the tail fin swings the nose into the turn. It only helps toward the
    // low side. Near level it would pull the nose back after every yaw.
    const vf = v.dot(this.fwd);
    const vr = v.dot(this.right);
    const slip = Math.atan2(vr, vf);
    const banked = smoothstep(0.1, 0.5, -this.right.y * Math.sign(slip));
    const vane = clamp(H.weathervane * banked * slip * smoothstep(12, 45, Math.hypot(vf, vr)), -2.5, 2.5);

    this.quaternion.multiply(_q.setFromAxisAngle(X, av.x * dt));
    this.quaternion.multiply(_q.setFromAxisAngle(Y, -(av.y + vane) * dt));
    // Yawing with the nose down would also bank the heli and leave the rotor pushing the old way.
    // This takes that bank out, so the push turns with the nose. Not when far from level.
    const nose = clamp(this.fwd.y, -0.95, 0.95);
    const untip = (nose / Math.sqrt(1 - nose * nose)) * av.y * Math.max(this.up.y, 0) * smoothstep(0.1, 0.5, this.up.y);
    this.quaternion.multiply(_q.setFromAxisAngle(Z, -(av.z - untip) * dt));
    this.quaternion.normalize();
    this.updateAxes();

    // Collective: W pushes harder than the weight, the middle holds it, S lets go of it. Keys give
    // full up or down, a stick anything between.
    const c = clamp(input.collective ?? input.throttle ?? 0, -1, 1);
    this.collective = c;
    this.throttle = Math.abs(c) < 0.1 ? 0 : Math.sign(c);
    const target = c >= 0 ? H.hoverThrust + c * (H.climbThrust - H.hoverThrust) : H.hoverThrust + c * (H.hoverThrust - H.dropThrust);
    this.thrust += (target - this.thrust) * (1 - Math.exp(-dt * H.spool));

    // Rotor push along the heli's up axis, a little stronger in forward flight (translational
    // lift), weaker in the thin air above the ceiling.
    const transLift = 1 + H.transLift * smoothstep(H.transLiftLowKmh / 3.6, H.transLiftHighKmh / 3.6, hSpeed);
    const over = clamp((this.position.y - H.ceiling) / 250, 0, 1);
    // W's extra lift gives way to forward speed, but not all of it: at a small tilt it still climbs.
    // With the nose well down it is nearly gone, so a dive is a dive.
    const more = Math.max(this.thrust - H.hoverThrust, 0);
    const steep = smoothstep(H.steepLow * DEG, H.steepHigh * DEG, -Math.asin(clamp(this.fwd.y, -1, 1)));
    const side = Math.abs(this.right.y); // sine of the bank
    const upright = 1 - smoothstep(Math.sin(H.bankLow * DEG), Math.sin(H.bankHigh * DEG), side);
    const lift = more * upright * (1 - 0.85 * steep) * clamp(1 - (v.y * Math.sign(this.up.y) + H.climbRush * hSpeed) / H.climbMax, 0, 1.6);
    const lean = Math.hypot(this.up.x, this.up.z); // sine of the tilt
    // Near level all speed counts against W's push. On its side only speed in the direction of the
    // push does: flying fast ahead does not weaken a push to the side.
    const along = lean > 1e-4 ? Math.max((v.x * this.up.x + v.z * this.up.z) / lean, 0) : hSpeed;
    const ahead = more * clamp(1 - (along + (hSpeed - along) * upright) / H.rushMax, 0, 1);
    const push = Math.min(this.thrust, H.hoverThrust);
    const hold = push * (1 - H.tiltLoss * (1 - smoothstep(0.42, 0.91, this.up.y)));
    const air = transLift * (1 - 0.6 * over) * H.gravity;
    const tilt = Math.atan2(lean, this.up.y);
    const gain = lean > 1e-4 ? Math.max(Math.sin(Math.min(tilt * H.tiltGain, Math.PI / 2)), lean) / lean : 1;
    const acc = _a.copy(this.up).multiplyScalar((push + ahead) * gain * air);
    acc.y = this.up.y * (hold + lift) * air - H.gravity;

    // Drag: grows with speed squared and climbs steeply past the top speed. Near a hover the rotor
    // also resists air flowing through its disc (climbing, sinking, or sliding while tilted); in
    // forward flight it does not, so dives and falls keep their speed. A sideways slide fades out.
    const speed = v.length();
    const vmax = H.maxKmh / 3.6;
    const wall = 1 + 4 * smoothstep(0.9 * vmax, 1.15 * vmax, speed);
    acc.addScaledVector(v, -(H.drag * speed * wall + H.damp));
    const axial = v.dot(this.up);
    const edgewise = Math.sqrt(Math.max(speed * speed - axial * axial, 0));
    acc.addScaledVector(this.up, -axial * H.inflowDamp * (1 - smoothstep(10, 40, edgewise)));
    acc.addScaledVector(this.right, -vr * H.sideDamp * (1 - smoothstep(0.2, 0.6, side)));
    v.addScaledVector(acc, dt);

    // The fuselage at speed. Neither part ever turns a fall or a slide into forward flight: only
    // the rotor holds the heli up, so with the rotor facing sideways it slides that way and drops.
    const sp = v.length();
    const follow = smoothstep(H.followLowKmh / 3.6, H.followHighKmh / 3.6, sp);
    if (follow > 0 && v.dot(this.fwd) > 0) {
      // Turning: while the heli is near level, the path swings round (about the vertical) toward
      // the nose's heading, so yawing, or pulling round in a bank, carries the heli round.
      // How wings-level and upright the heli is: 1 level (any pitch), 0 on its side or inverted.
      const level = (1 - this.right.y * this.right.y) * smoothstep(0, 0.2, this.up.y);
      let turn = Math.atan2(-this.fwd.x, -this.fwd.z) - Math.atan2(-v.x, -v.z);
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      v.applyAxisAngle(Y, turn * Math.min(1, H.turnFollow * follow * level * dt));
      // Diving and pulling up, in the vertical plane and only while near level. Nose below the
      // path: the path tips down toward it for free, so nose down dives and gravity builds speed.
      // Nose above the path: the path tips up toward it but pays for it in speed, so the speed
      // from a dive buys a pull-out or a climb, and nothing glides for long on S.
      const pathPitch = Math.asin(clamp(v.y / sp, -1, 1));
      const nosePitch = Math.asin(clamp(this.fwd.y, -1, 1));
      const h = Math.hypot(v.x, v.z);
      // A bank must fall, so there the pull up is gone early.
      // W holds the path up until the nose is well down.
      const rate = nosePitch < pathPitch ? H.diveFollow * level * (1 - Math.max(c, 0) * (1 - steep)) : H.zoomFollow * level ** 4;
      const tip = (nosePitch - pathPitch) * Math.min(1, rate * follow * dt);
      if (h > 1e-3 && tip !== 0) {
        const s = tip > 0 ? sp * Math.max(0, 1 - H.zoomCost * tip) : sp;
        const k = (s * Math.cos(pathPitch + tip)) / h;
        v.x *= k;
        v.z *= k;
        v.y = s * Math.sin(pathPitch + tip);
      }
    }

    this.speed = v.length();
    if (this.speed > 0.5) this.velDir.copy(v).divideScalar(this.speed);
    else this.velDir.copy(this.fwd);
    this.position.addScaledVector(v, dt);

    // Load factor felt by the crew: everything but gravity, along the heli's up axis.
    const gNow = ((acc.y + H.gravity) * this.up.y + acc.x * this.up.x + acc.z * this.up.z) / H.gravity;
    this.g += (gNow - this.g) * (1 - Math.exp(-dt * 6));
  }

  // Wheels against the ground. Returns 'crash' for a hard or tilted touchdown, 'landed' while it
  // sits on its wheels, or null in the air. Water is never a landing.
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
    if (water || -v.y > this.tuning.landSink || Math.hypot(v.x, v.z) > this.tuning.landSlide || this.up.y < this.tuning.landTilt) return 'crash';
    this.landed = true;
    this.position.y += pen;
    if (v.y < 0) v.y = 0;
    const grip = Math.exp(-dt * 2.5);
    v.x *= grip;
    v.z *= grip;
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
