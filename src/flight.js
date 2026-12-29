// Arcade flight model in the Battlefield style: throttle has three states
// (afterburner, cruise, air brake) and turn rate peaks in a speed band.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const KMH = 1 / 3.6;

// All feel numbers live here. They are guesses, not measured from BF6 yet.
export const TUNING = {
  stallKmh: 170,
  minKmh: 230, // air brake target
  cruiseKmh: 600, // no throttle input
  fastKmh: 830, // throttle up target
  burnerKmh: 1060, // only the afterburner gets past this. Without it the air slows the jet down again
  maxKmh: 1600, // afterburner target
  vneKmh: 1750,
  sweetLowKmh: 490, // best turn band
  sweetHighKmh: 685,
  boostAccel: 75, // m/s², afterburner, at cruise speed...
  boostEndAccel: 25, // ...and close to its top speed. A full one just gets there from cruise
  boostSeconds: 6, // a full afterburner lasts this long...
  boostRefill: 12, // ...and takes this long to come back while it is off
  boostRelight: 0.15, // after running dry it lights again from this share, once the key was let go
  throttleAccel: 28, // throttle up
  brakeDecel: 42,
  settleAccel: 5, // drift back to cruise when slower, weaker than gravity in a climb
  overspeedDrag: 6, // drift back to cruise when faster, weaker than gravity in a dive
  burnerDrag: 30, // m/s² more of that at the top speed, from nothing at burnerKmh
  pitchRate: 57, // deg/s at best speed
  rollRate: 190,
  yawRate: 30,
  pitchResponse: 4.6, // response rates in 1/s, lower means more inertia
  rollResponse: 6.2,
  slowRollFraction: 0.32, // fraction of full roll rate at stall speed
  slideRollLoss: 0.28, // roll lost in a full slide (a Cobra, or the attack jet's Split)
  vectorPitchResponse: 11,
  yawResponse: 5,
  climbLoss: 0.85, // how much gravity trades speed for height
  turnBleed: 12, // m/s² lost while pulling up or pushing down as hard as the jet can...
  turnBleedFast: 13, // ...and this much more at the top speed, from nothing at burnerKmh. Straight flight is the way to get fast
  ceiling: 1700,
  vectorPitch: 124, // deg/s at full Cobra
  splitYaw: 45, // deg/s, the attack jet's Split: brake, burner and yaw together
  slideYawResponse: 22,
  slideFollow: 0.14, // how quickly travel turns toward the nose in a slide, per second
  slideDrag: 36, // extra m/s² lost broadside
  slideRecovery: 0.36, // seconds for grip to return by 63%
  cobraStart: 700, // km/h, brake + hard pitch up or down without burner
  cobraFull: 880,
  cobraDown: true, // pushing the nose down works too
  cobraWindow: 0.45, // s after the brake goes on in which the pull has to start. Later the brake only slows.
  // 0.4 for the player, because a key needs about 0.05 to count as a pull
  cobraPull: 0.3, // how much stick counts as pulling for that
};

// The two jets. The fighter uses TUNING as written; the attack jet is slower, heavier and turns
// wider, and carries bombs.
export const FIGHTER_TUNING = { ...TUNING };
export const JET_TYPES = {
  fighter: { name: 'Fighter', summary: 'Fast and agile. Machine gun on 1, two heavy rockets on 2.', tuning: {} },
  attack: {
    name: 'Attack jet',
    summary: 'Slower and heavier, turns wider. Machine gun on 1, bombs on 2.',
    tuning: {
      vectorPitch: 0, // no Cobra, it has the Split instead
      cruiseKmh: 520, fastKmh: 715, burnerKmh: 900, maxKmh: 1360, sweetLowKmh: 425, sweetHighKmh: 595,
      pitchRate: 46, rollRate: 150, yawRate: 26, boostAccel: 60, boostEndAccel: 21, throttleAccel: 22,
    },
  },
  // The helicopters fly with their own model (heli-flight.js). They are here for the menu.
  heli: { name: 'Attack helicopter', summary: 'Hovers and lands. You fire four heavy rockets. A friend can sit in front and fire the 30 mm gun.', tuning: {} },
  scout: { name: 'Scout helicopter', summary: 'Small and quick. Twin miniguns on 1 (Wren has a heavy rotary that spreads less), two heavy rockets on 2 (Wren has six light ones). Wren also has lock-on missiles on 3.', tuning: {} },
};
// Single jets that fly differently from the rest of their kind, by their name in roster.js.
export const JET_CRAFTS = {
  // A needle: by far the fastest in a straight line, and heavy to pitch. Turning throws the speed away.
  swift: {
    fastKmh: 1000, burnerKmh: 1250, maxKmh: 2400, vneKmh: 2600,
    boostAccel: 110, boostEndAccel: 45, boostSeconds: 8, // reaches the top from cruise in about 7 s
    burnerDrag: 15, // keeps its speed longer after the burner
    pitchRate: 38, pitchResponse: 3.2,
    turnBleedFast: 40,
  },
};
export function applyJetType(type, id) {
  Object.assign(TUNING, FIGHTER_TUNING, (JET_TYPES[type] || JET_TYPES.fighter).tuning, JET_CRAFTS[id]);
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _inv = new THREE.Quaternion();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const smoothstep = (a, b, x) => smooth((x - a) / (b - a));

export function turnEfficiency(kmh, T = TUNING) {
  if (kmh < T.sweetLowKmh) return 0.3 + 0.7 * smoothstep(T.stallKmh, T.sweetLowKmh, kmh);
  if (kmh > T.sweetHighKmh) return 1 - 0.45 * smoothstep(T.sweetHighKmh, T.burnerKmh, kmh);
  return 1;
}

export class FlightModel {
  // Our jet uses TUNING, which changes with the jet picked in the menu. Enemies bring their own.
  constructor(tuning = TUNING) {
    this.tuning = tuning;
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.velDir = new THREE.Vector3(0, 0, -1);
    this.speed = tuning.cruiseKmh * KMH; // m/s
    this.angVel = new THREE.Vector3(); // x pitch, y yaw, z roll (rad/s)
    this.throttle = 0;
    this.boost = false;
    this.fuel = 1; // afterburner left, 0 to 1
    this.dry = false; // ran out, and is not ready to light again
    this.maneuver = '';
    this.brakeFor = 0; // s the brake has been on
    this.cobraReady = false; // the pull began before the brake or soon after it
    this.drift = 0; // how much grip is lost, 0 to 1
    this.daze = 0; // 0 to 1, how much a knock (impact.js) took from the controls
    this.lift = 1;
    this.turnEff = 1;
    this.g = 1;
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.up = new THREE.Vector3(0, 1, 0);
    this.right = new THREE.Vector3(1, 0, 0);
  }

  reset(position, heading) {
    this.position.copy(position);
    this.quaternion.setFromAxisAngle(Y, heading);
    this.updateAxes();
    this.velDir.copy(this.fwd);
    this.speed = this.tuning.cruiseKmh * KMH;
    this.angVel.set(0, 0, 0);
    this.throttle = 0;
    this.boost = false;
    this.fuel = 1;
    this.dry = false;
    this.maneuver = '';
    this.brakeFor = 0;
    this.cobraReady = false;
    this.drift = 0;
    this.daze = 0;
    this.g = 1;
  }

  // Take over another jet's exact flying state.
  copy(o) {
    for (const k of ['position', 'quaternion', 'velDir', 'angVel', 'fwd', 'up', 'right']) this[k].copy(o[k]);
    for (const k of ['speed', 'throttle', 'boost', 'fuel', 'dry', 'maneuver', 'brakeFor', 'cobraReady', 'drift', 'daze', 'lift', 'turnEff', 'g']) this[k] = o[k];
    return this;
  }

  updateAxes() {
    this.fwd.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(this.quaternion);
    this.right.set(1, 0, 0).applyQuaternion(this.quaternion);
  }

  get kmh() {
    return this.speed * 3.6;
  }

  update(dt, input) {
    const T = this.tuning;
    const kmh = this.kmh;
    this.turnEff = turnEfficiency(kmh, T);
    this.lift = smoothstep(T.stallKmh * 0.75, T.stallKmh * 1.15, kmh);
    const eff = this.turnEff;

    this.throttle = Math.sign(input.throttle);
    // The afterburner runs out. After that the key has to be let go, so it does not stutter.
    if (this.dry && !input.boost && this.fuel >= T.boostRelight) this.dry = false;
    this.boost = !!input.boost && !this.dry;
    this.fuel = clamp(this.fuel + (this.boost ? -dt / T.boostSeconds : dt / T.boostRefill), 0, 1);
    if (this.fuel === 0) this.dry = true;
    const braking = this.throttle < 0;
    const fighter = T.vectorPitch > 0;
    const split = braking && this.boost && !fighter && Math.abs(input.yaw) > 0.05;
    const pull = T.cobraDown ? Math.abs(input.pitch) : input.pitch;
    // Braking first and pitching later is a normal turn at falling speed. Letting go of the pull ends the chance
    // too, until the brake is pressed again.
    this.brakeFor = braking ? this.brakeFor + dt : 0;
    this.cobraReady = braking && pull > T.cobraPull && (this.cobraReady || this.brakeFor <= T.cobraWindow);
    const cobra = this.cobraReady && !this.boost && fighter
      ? smoothstep(T.cobraStart, T.cobraFull, kmh) * smoothstep(0.6, 1, pull) : 0;
    this.maneuver = split ? 'Split' : cobra > 0.1 ? 'Cobra' : '';
    const gripLoss = split ? 0.65 * Math.abs(input.yaw) : cobra;
    const response = gripLoss > this.drift ? 0.035 : T.slideRecovery;
    this.drift += (gripLoss - this.drift) * (1 - Math.exp(-dt / response));
    if (this.drift < 0.0001) this.drift = 0;

    // Use airspeed separately from turn efficiency so fast dives still feel crisp.
    const airflow = smoothstep(T.stallKmh, T.sweetLowKmh, kmh);
    const rollAuthority = T.slowRollFraction + (1 - T.slowRollFraction) * airflow;
    const roll = T.rollRate * rollAuthority * (1 - T.slideRollLoss * this.drift)
      * (kmh > T.sweetHighKmh ? 0.5 + 0.5 * eff : 1);
    const pitchRate = T.pitchRate * eff;
    const pitch = pitchRate + (T.vectorPitch - pitchRate) * cobra;
    const yaw = split ? T.splitYaw : T.yawRate * eff;
    // Only a Cobra changes pitch response.
    const quick = Math.max(gripLoss, this.drift);
    const basePitch = T.pitchResponse * (0.65 + 0.35 * airflow);
    const pitchResponse = basePitch + (T.vectorPitchResponse - basePitch) * cobra;
    const rollResponse = T.rollResponse * (0.65 + 0.35 * airflow) * (1 - 0.2 * this.drift);
    const yawResponse = T.yawResponse + (T.slideYawResponse - T.yawResponse) * quick;
    const av = this.angVel;
    // After a knock it keeps spinning for a moment before the stick gets it back, see also follow below.
    const hold = dt * (1 - 0.8 * this.daze);
    av.x += (input.pitch * pitch * DEG - av.x) * (1 - Math.exp(-hold * pitchResponse));
    av.y += (input.yaw * yaw * DEG - av.y) * (1 - Math.exp(-hold * yawResponse));
    // Slightly stronger damping on release limits overshoot after a full roll.
    const damping = Math.abs(input.roll * roll * DEG) < Math.abs(av.z) ? 1.25 : 1;
    av.z += (input.roll * roll * DEG - av.z) * (1 - Math.exp(-hold * rollResponse * damping));
    this.quaternion.multiply(_q.setFromAxisAngle(X, av.x * dt));
    this.quaternion.multiply(_q.setFromAxisAngle(Y, -av.y * dt));
    this.quaternion.multiply(_q.setFromAxisAngle(Z, -av.z * dt));
    this.quaternion.normalize();
    this.updateAxes();

    // In a Split the burner powers the slide instead of accelerating through the brake.
    const accelerating = this.boost && !split;
    let target = T.cruiseKmh * KMH;
    if (accelerating) target = T.maxKmh * KMH;
    else if (this.throttle > 0) target = T.fastKmh * KMH;
    else if (this.throttle < 0) target = T.minKmh * KMH;
    const diff = target - this.speed;
    // The faster it already is, the less the burner adds.
    const fast = clamp((kmh - T.cruiseKmh) / (T.maxKmh - T.cruiseKmh), 0, 1);
    const push = accelerating ? T.boostAccel + (T.boostEndAccel - T.boostAccel) * fast : this.throttle > 0 ? T.throttleAccel : T.settleAccel;
    const thick = kmh > T.burnerKmh && T.burnerDrag ? (T.burnerDrag * (kmh - T.burnerKmh)) / (T.maxKmh - T.burnerKmh) : 0;
    const rate = diff > 0 ? push : (braking && !accelerating ? T.brakeDecel : T.overspeedDrag + thick);
    this.speed += clamp(diff, -rate * dt, rate * dt);

    // Energy: climbing costs speed, diving adds it, hard pulls bleed it.
    this.speed -= 9.81 * T.climbLoss * this.velDir.y * dt;
    const turn = Math.abs(av.x) / (T.pitchRate * DEG);
    // Fast, the jet cannot turn as quickly any more, but a full pull costs just as much. More than 1 is a Cobra.
    const hard = kmh > T.sweetHighKmh ? Math.min(turn / eff, 1) : Math.min(turn, 1);
    const extra = T.turnBleedFast * clamp((kmh - T.burnerKmh) / (T.maxKmh - T.burnerKmh || 1), 0, 1);
    this.speed -= (hard * (T.turnBleed + extra) + Math.max(turn - 1, 0) * T.turnBleed) * dt;

    // Above the ceiling the engine loses air and the nose falls.
    const over = clamp((this.position.y - T.ceiling) / 150, 0, 1);
    this.speed -= over * 60 * dt;

    const follow = (0.6 + 5 * this.lift) * (1 - 0.85 * this.daze);
    if (this.drift > 0) {
      // Let the nose swing ahead. Restore grip progressively near broadside
      // so sustained input carves a turn without flipping the velocity vector.
      const angle = this.velDir.angleTo(this.fwd);
      const slip = Math.sin(angle);
      const loose = this.drift * (1 - smoothstep(72 * DEG, 105 * DEG, angle));
      const tracking = follow + (T.slideFollow - follow) * loose;
      const step = Math.min(angle * (1 - Math.exp(-tracking * dt)), 150 * DEG * dt);
      if (angle > 1e-7) {
        _q.setFromUnitVectors(this.velDir, this.fwd);
        this.velDir.applyQuaternion(_qi.identity().slerp(_q, step / angle)).normalize();
      }
      // Drag fades at low speed. Gravity still pulls the jet down in a slide.
      this.speed -= T.slideDrag * slip * slip * this.drift * this.lift * dt;
    } else {
      this.velDir.lerp(this.fwd, 1 - Math.exp(-dt * follow)).normalize();
    }
    _v.copy(this.velDir).multiplyScalar(this.speed);
    const lostLift = this.drift * (1 - Math.max(0, this.fwd.dot(this.velDir)));
    const lift = this.lift * (1 - lostLift);
    _v.y -= ((1 - lift) * 9.81 + over * 40) * dt;
    this.speed = clamp(_v.length(), 15, T.vneKmh * KMH);
    this.velDir.copy(_v).normalize();

    // Stall: the nose drops toward the flight path.
    const sink = Math.max(1 - this.lift, over);
    if (sink > 0) {
      _q.setFromUnitVectors(this.fwd, this.velDir);
      _qi.identity().slerp(_q, Math.min(1, sink * dt * 2.5));
      this.quaternion.premultiply(_qi).normalize();
      this.updateAxes();
    }

    this.position.addScaledVector(this.velDir, this.speed * dt);

    const gNow = this.up.y + (av.x * this.speed / 9.81) * 0.55;
    this.g += (gNow - this.g) * (1 - Math.exp(-dt * 6));
  }
}

// "Look and turn": turns an aim direction into stick commands.
export function aimInputs(fm, aimDir, out) {
  _inv.copy(fm.quaternion).invert();
  _v.copy(aimDir).applyQuaternion(_inv); // aim in jet space, nose is -Z
  const fz = -_v.z;
  const off = Math.acos(clamp(fz, -1, 1));
  const pitchErr = Math.atan2(_v.y, fz);
  const yawErr = Math.atan2(_v.x, fz);
  const rollToward = Math.atan2(_v.x, _v.y); // bank that puts the aim point overhead
  const bank = Math.atan2(-fm.right.y, fm.up.y);
  // Far off target: roll toward it and pull. Close: level the wings and fine tune.
  const w = smoothstep(3 * DEG, 12 * DEG, off);
  out.roll = clamp((rollToward * w - bank * (1 - w)) * 2.2, -1, 1);
  let pitch = pitchErr * 3.5;
  if (pitch < 0 && off > 15 * DEG) pitch *= 0.3;
  out.pitch = clamp(pitch, -1, 1);
  out.yaw = clamp(yawErr * 2.5, -1, 1) * (1 - 0.7 * w);
  return out;
}
