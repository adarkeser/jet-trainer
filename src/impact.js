// What happens when our aircraft touches something. Like in heli-physics.js there are no rules per angle:
// every solid point of the aircraft that meets a surface gets a push at that point. The push stops the
// point, so the same line of code makes a skid bounce, a wingtip throw the jet round and a nose stop dead.
// How much it hurts comes from three things only: which part it was, how fast it went INTO the surface
// (not along it), and how fast it rubbed along it.
// Only rules here, no drawing, sound or input, so it runs in Node.
import * as THREE from 'three';

// What each part can take.
// safe, deadly: m/s into the surface that cost nothing, and all 100 health. Between them it grows with the
//   energy, so with the square of the speed.
// rub: health for every m/s along the surface, once for a touch and again for every second of scraping.
// bounce: how much of the speed comes back. grip: how much the surface holds on to what slides over it.
export const PARTS = {
  // Skids and wheels are made for it. safe is the landing speed of the helicopter (landSink).
  gear: { safe: 25, deadly: 62, rub: 0.05, bounce: 0.15, grip: 0.16 },
  hull: { safe: 3, deadly: 36, rub: 0.12, bounce: 0.3, grip: 0.3 },
  // The jet, up to IMPACT.fast.from. Its wings are the weakest. Faster than that all of this costs more.
  wing: { safe: 2, deadly: 40, rub: 0.06, bounce: 0.35, grip: 0.12 },
  fin: { safe: 3, deadly: 42, rub: 0.05, bounce: 0.35, grip: 0.12 },
  nose: { safe: 4, deadly: 48, rub: 0.04, bounce: 0.35, grip: 0.1 },
  belly: { safe: 6, deadly: 55, rub: 0.03, bounce: 0.35, grip: 0.08 },
};
export const IMPACT = {
  // Rotor blades break and bend, so they do not stop the helicopter: they cost health and shove it away.
  blade: { hit: 16, wear: 32, shove: 50, kick: 1.4 }, // health at the first touch, health a second, m/s2, m/s from the spin
  // A jet is forgiving while it is slow and delicate when it is fast: from this speed on (km/h) everything
  // costs more, up to this many times as much at full.
  fast: { from: 650, full: 1060, times: 4 },
  water: 22, // health a second in the sea, on top of the rest
  daze: 1.7, // how fast the controls come back after a knock (1/s)
  spin: 3.2, // rad/s, no knock turns it faster than this
  step: 0.3, // m between two looks along the way
  forget: 0.6, // s after which the same touch counts as a new one
};

// How hard it is to turn, in m2 (inertia for every kg): pitch, yaw, roll. For a helicopter of size 4.
const JET_INERTIA = new THREE.Vector3(18, 26, 9);
const HELI_INERTIA = new THREE.Vector3(9, 10, 5);

const point = (part, x, y, z, r = 0.2) => ({ part, at: new THREE.Vector3(x, y, z), r });
// The jet's solid points, a little smaller than it looks. All jets share them, like their hitbox.
const JET_POINTS = [
  point('belly', 0, 0, 0, 1.3),
  point('nose', 0, 0, -8.5),
  point('belly', 0, -0.9, -4.5), point('belly', 0, -0.9, 5),
  point('wing', 7.3, 0, 3), point('wing', -7.3, 0, 3), point('wing', 4.2, 0, 1.5), point('wing', -4.2, 0, 1.5),
  point('fin', 2.9, 2.9, 6), point('fin', -2.9, 2.9, 6),
];
// A helicopter brings its own. The last four of its strike points are always the blade tips.
function heliPoints(fm) {
  const blades = fm.strike.length - 4;
  return [
    point('hull', 0, 0, 0, fm.size * 0.3),
    ...fm.gear.map((p) => point('gear', p.x, p.y, p.z, 0)),
    ...fm.strike.map((p, i) => point(i < blades ? 'hull' : 'blade', p.x, p.y, p.z, 0.2)),
  ];
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const _p = new THREE.Vector3();
const _r = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _t = new THREE.Vector3();
const _a = new THREE.Vector3();
const _J = new THREE.Vector3();
const _out = new THREE.Vector3();
const _from = new THREE.Vector3();
const _exit = new THREE.Vector3();

export class Impact {
  constructor(world) {
    this.world = world;
    this.hit = { n: new THREE.Vector3(), depth: 0, water: false }; // filled by world.touch
    this.at = new THREE.Vector3(); // where it touched, for sparks and sound
    this.n = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.fresh = 0; // health the running touch has already cost
    this.bladeAge = 9;
  }

  // How many times more a touch costs at this speed.
  setBrittle(fm) {
    const { from, full, times } = IMPACT.fast;
    this.brittle = fm.isHeli ? 1 : 1 + (times - 1) * clamp((fm.speed * 3.6 - from) / (full - from), 0, 1);
  }

  // Health for one touch of a part.
  cost(part, into, along, safe = PARTS[part].safe) {
    const P = PARTS[part];
    const hard = into <= safe ? 0 : (100 * (into ** 2 - safe ** 2)) / (P.deadly ** 2 - safe ** 2);
    return (hard + P.rub * Math.max(0, along - 8)) * this.brittle; // moving slowly along something is harmless
  }

  // Call after the aircraft moved from `before`. Changes its position, speed and spin where it touched
  // something. Returns { damage, into, along, part } for the hardest touch, or null when it flew free.
  update(dt, fm, before) {
    this.fresh = Math.max(0, this.fresh - (Math.max(this.fresh, 1) * dt) / IMPACT.forget);
    this.bladeAge += dt;
    fm.daze = fm.daze < 0.01 ? 0 : fm.daze * Math.exp(-dt * IMPACT.daze);
    if (!(dt > 0)) return null;

    const { world } = this;
    if (this.owner !== fm || this.gear !== fm.gear) {
      this.owner = fm;
      this.gear = fm.gear;
      this.points = fm.isHeli ? heliPoints(fm) : JET_POINTS;
      this.reach = Math.max(...this.points.map((p) => p.at.length() + p.r)) + 0.5;
      this.inertia = fm.isHeli ? HELI_INERTIA.clone().multiplyScalar((fm.size / 4) ** 2) : JET_INERTIA;
    }
    _from.copy(before);
    _out.copy(fm.position);
    const steps = Math.min(64, Math.max(1, Math.ceil(_from.distanceTo(_out) / IMPACT.step)));
    if (!world.nearSolid(_out, this.reach + _from.distanceTo(_out))) return null;

    this.setBrittle(fm);
    const h = dt / steps;
    if (fm.isHeli) _v.copy(fm.vel);
    else _v.copy(fm.velDir).multiplyScalar(fm.speed);
    _w.set(fm.angVel.x, -fm.angVel.y, -fm.angVel.z); // in the aircraft's own axes
    const spin = _w.length();
    const report = { damage: 0, into: 0, along: 0, part: null };
    let touched = false;
    const pos = fm.position;
    for (let i = 1; i <= steps; i++) {
      if (touched) pos.addScaledVector(_v, h);
      else pos.lerpVectors(_from, _out, i / steps);
      if (this.touch(fm, h, report)) touched = true;
    }
    if (!touched) {
      pos.copy(_out);
      return null;
    }

    if (!fm.isHeli && report.part) this.fins(fm);
    // Hand the new speed and spin back.
    if (_w.length() > Math.max(IMPACT.spin, spin)) _w.setLength(Math.max(IMPACT.spin, spin));
    fm.angVel.set(_w.x, -_w.y, -_w.z);
    fm.speed = _v.length();
    if (fm.speed > 0.5) fm.velDir.copy(_v).divideScalar(fm.speed);
    if (fm.isHeli) fm.vel.copy(_v);
    if (report.part) {
      const knock = report.damage / 50 + Math.max(0, _w.length() - spin) * 0.2;
      fm.daze = clamp(fm.daze + knock, 0, 1);
    }
    return report;
  }

  // Everything that touches at this one place. Changes the position, _v and _w.
  touch(fm, h, report) {
    const { world, hit } = this;
    const pos = fm.position;
    const near = world.insideBuilding(pos, this.reach);
    let touched = false;
    let sea = false;
    // One point at a time, the one going in fastest first. Its push changes what the others do.
    for (let round = 0; round < 5; round++) {
      let worst = null;
      let fastest = 0;
      let first = 0.01;
      let deepest = 0;
      for (const p of this.points) {
        _r.copy(p.at).applyQuaternion(fm.quaternion);
        _p.copy(pos).add(_r);
        if (!world.touch(_p, p.r, hit, near)) continue;
        // How fast this point goes into the surface: the speed plus what the spin adds out here.
        _a.copy(_w).cross(p.at).applyQuaternion(fm.quaternion).add(_v);
        const into = -_a.dot(hit.n);
        if (p.part === 'blade') {
          if (round === 0) this.blade(fm, p, h, into, report);
          touched = true;
          continue;
        }
        if (p.part === 'gear' && this.softLanding(fm, _p)) continue; // touchGround takes care of it
        touched = true;
        sea ||= hit.water;
        if (hit.depth > deepest) {
          deepest = hit.depth;
          _exit.copy(hit.n);
        }
        // The wheels go first when both touch: they are lower, and made for it.
        const rank = into + (p.part === 'gear' && into > 0.01 ? 3 : 0);
        if (rank > first) {
          first = rank;
          fastest = into;
          worst = p;
          this.n.copy(hit.n);
          this.at.copy(_p);
          this.wet = hit.water;
        }
      }
      if (worst) this.push(fm, worst, fastest, report);
      if (deepest > 0) pos.addScaledVector(_exit, Math.min(deepest, 0.6));
      if (!worst) break;
    }
    if (sea) report.damage += IMPACT.water * h;
    return touched;
  }

  // Wheels coming down gently on land: that is a landing, see touchGround in heli-flight.js.
  softLanding(fm, p) {
    const T = fm.tuning;
    if (this.hit.water || this.hit.n.y < 0.7 || fm.up.y < T.landTilt || -_v.y > T.landSink || Math.hypot(_v.x, _v.z) > T.landSlide) return false;
    const ground = this.world.groundHeight(p.x, p.z, fm.position.y);
    return ground >= 0 && Math.abs(ground - p.y) < 1.5;
  }

  // Health this touch costs on top of what it already cost, so leaning on a wall is not a new crash
  // in every frame.
  charge(amount, report) {
    const more = Math.max(0, amount - this.fresh);
    this.fresh = Math.max(this.fresh, amount);
    report.damage += more;
  }

  // Stops a point at the surface: a push at that point, which moves and turns the whole aircraft.
  push(fm, p, into, report) {
    const n = this.n;
    // Wheels only help when they are under us.
    const part = p.part === 'gear' && (this.wet || n.dot(fm.up) < 0.6) ? 'hull' : p.part;
    const P = PARTS[part];
    _q.copy(fm.quaternion).invert();
    _a.copy(_w).cross(p.at).applyQuaternion(fm.quaternion).add(_v);
    _t.copy(_a).addScaledVector(n, into); // the part of it along the surface
    const along = _t.length();
    this.charge(this.cost(part, into, along, part === 'gear' ? fm.tuning.landSink : undefined), report);
    if (into > report.into || !report.part) Object.assign(report, { into, part });
    report.along = Math.max(report.along, along);

    const pushed = (into * (1 + (into > 2 ? P.bounce : 0))) / this.give(p.at, _J.copy(n).applyQuaternion(_q));
    let rubbed = 0;
    if (along > 0.01) {
      _t.divideScalar(along);
      rubbed = Math.min(P.grip * (this.wet ? 1.5 : 1) * pushed, along / this.give(p.at, _J.copy(_t).applyQuaternion(_q)));
    }
    _J.copy(n).multiplyScalar(pushed).addScaledVector(_t, -rubbed);
    this.shove(p.at, _J);
  }

  // A touch behind the middle, like a wingtip's, turns the nose into the wall, and the jet would grind along
  // it until it breaks. The tail fins hold the nose in the air that flows by, so it swings along the wall
  // and a little away from it instead. Roll stays as wild as it was.
  fins(fm) {
    const { n } = this;
    _t.copy(fm.fwd).cross(n);
    const side = _t.length();
    if (side < 0.2) return; // straight into it
    _t.divideScalar(side);
    _q.copy(fm.quaternion).invert();
    _t.applyQuaternion(_q); // the axis that turns the nose away
    const wanted = 0.25 + 3 * Math.max(0, -fm.fwd.dot(n));
    const turning = _w.dot(_t);
    if (turning < wanted) _w.addScaledVector(_t, wanted - turning);
  }

  // How easily a point moves when pushed along dir (both in the aircraft's axes). Far from the middle
  // the aircraft turns away instead of stopping, so there it gives more.
  give(at, dir) {
    _a.copy(at).cross(dir);
    return 1 + _a.x ** 2 / this.inertia.x + _a.y ** 2 / this.inertia.y + _a.z ** 2 / this.inertia.z;
  }

  // Push at a point, in m/s for the whole aircraft. push: in the world's axes.
  shove(at, push) {
    _v.add(push);
    _a.copy(push).applyQuaternion(_q);
    _a.crossVectors(at, _a);
    _w.x += _a.x / this.inertia.x;
    _w.y += _a.y / this.inertia.y;
    _w.z += _a.z / this.inertia.z;
  }

  blade(fm, p, h, into, report) {
    const B = IMPACT.blade;
    const first = this.bladeAge > 0.35;
    this.bladeAge = 0;
    report.damage += (first ? B.hit : 0) + B.wear * h;
    report.part ??= 'blade';
    if (first) report.into = Math.max(report.into, 12);
    this.at.copy(_p);
    this.n.copy(this.hit.n);
    _q.copy(fm.quaternion).invert();
    // Away from the wall, at the blade's own place, so the helicopter also tips.
    _J.copy(this.hit.n).multiplyScalar(Math.min(B.shove * h, Math.max(0, into) + 0.5));
    // The blade stops against the wall and the helicopter takes its spin.
    if (first) _J.addScaledVector(_t.copy(fm.up).cross(_r).normalize(), B.kick);
    this.shove(p.at, _J);
  }

  // A crash with another machine, which counts as a ball. them: { pos, vel }. air: it can be pushed away too.
  // Returns the speed into it and the health it costs.
  bump(fm, them, distance, air) {
    this.n.copy(fm.position).sub(them.pos);
    if (this.n.lengthSq() < 0.01) this.n.set(0, 1, 0);
    this.n.normalize();
    if (fm.isHeli) _v.copy(fm.vel);
    else _v.copy(fm.velDir).multiplyScalar(fm.speed);
    _a.copy(_v);
    if (them.vel) _a.sub(them.vel);
    const into = Math.max(0, -_a.dot(this.n));
    this.at.copy(fm.position).addScaledVector(this.n, -Math.min(distance, 4));
    const report = { damage: 0, into, along: 0, part: fm.isHeli ? 'hull' : 'nose' };
    this.setBrittle(fm);
    this.charge(this.cost(report.part, into, 0), report);
    _v.addScaledVector(this.n, into * (air ? 0.65 : 1.3));
    fm.position.addScaledVector(this.n, Math.max(0, distance - fm.position.distanceTo(them.pos)));
    fm.speed = _v.length();
    if (fm.speed > 0.5) fm.velDir.copy(_v).divideScalar(fm.speed);
    if (fm.isHeli) fm.vel.copy(_v);
    fm.daze = clamp(fm.daze + report.damage / 35, 0, 1);
    return report;
  }
}

// ---- for the maps: every map has touch(p, r, hit, near). It says whether a ball touches something solid
// and fills hit with the direction out of it (n), how deep it is (depth) and whether it is water.
// near: false when no building, bridge or rock is close, to skip looking for them.

// Land and sea given by a height.
export function touchLand(p, r, hit, height) {
  const h = height(p.x, p.z);
  const top = Math.max(h, 0);
  if (p.y - r >= top) return false;
  hit.water = h < 0;
  if (hit.water) hit.n.set(0, 1, 0);
  else {
    const e = 1.2;
    hit.n.set(height(p.x - e, p.z) - height(p.x + e, p.z), 2 * e, height(p.x, p.z - e) - height(p.x, p.z + e)).normalize();
  }
  hit.depth = (top - p.y) * hit.n.y + r;
  return hit.depth > 0;
}

// A box, with p already in its own axes and half its size. Keeps the deepest: call it for every box with
// hit.depth starting at 0. Returns true when this one is the deepest so far, with hit.n in the box's axes.
export function touchBox(x, y, z, hx, hy, hz, r, hit) {
  const dx = Math.abs(x) - hx;
  const dy = Math.abs(y) - hy;
  const dz = Math.abs(z) - hz;
  if (dx >= r || dy >= r || dz >= r) return false;
  if (dx <= 0 && dy <= 0 && dz <= 0) {
    // Inside: out through the nearest side.
    const depth = r - Math.max(dx, dy, dz);
    if (depth <= hit.depth) return false;
    hit.depth = depth;
    if (dx >= dy && dx >= dz) hit.n.set(Math.sign(x) || 1, 0, 0);
    else if (dy >= dz) hit.n.set(0, Math.sign(y) || 1, 0);
    else hit.n.set(0, 0, Math.sign(z) || 1);
    return true;
  }
  const ox = Math.max(dx, 0) * (Math.sign(x) || 1);
  const oy = Math.max(dy, 0) * (Math.sign(y) || 1);
  const oz = Math.max(dz, 0) * (Math.sign(z) || 1);
  const far = Math.hypot(ox, oy, oz);
  if (r - far <= hit.depth) return false;
  hit.depth = r - far;
  hit.n.set(ox / far, oy / far, oz / far);
  return true;
}

// Is the ground, or the sea, less than reach away? Looks at a few places around, for slopes beside us.
export function nearLand(p, reach, height) {
  for (let x = -1; x <= 1; x++) {
    for (let z = -1; z <= 1; z++) if (p.y - reach < Math.max(height(p.x + x * reach, p.z + z * reach), 0)) return true;
  }
  return false;
}

// The way out of something that is only known as a distance (m to the nearest wall, less than 0 inside).
export function slopeOf(distance, p, n, e = 0.8) {
  n.set(
    distance(p.x + e, p.y, p.z) - distance(p.x - e, p.y, p.z),
    distance(p.x, p.y + e, p.z) - distance(p.x, p.y - e, p.z),
    distance(p.x, p.y, p.z + e) - distance(p.x, p.y, p.z - e),
  );
  return n.lengthSq() < 1e-9 ? n.set(0, 1, 0) : n.normalize();
}
