// Lock-on missiles and the flares that fool them.
//
// Only rules here, no drawing or sound (missile-fx.js draws), so it runs in Node. To give another
// aircraft missiles, add it to CARRIERS by its name in roster.js. Every aircraft has flares.
//
// Online each pilot's own computer decides what their missiles hit, as with the gun. The others get
// a message at the launch and fly a copy that hurts nobody, so the one who is chased sees it come.
import * as THREE from 'three';

export const CARRIERS = ['avocet', 'wren'];
export const SEEKER = {
  range: 800, // m
  // It only locks on to what is inside a square around the nose, as you see it on screen. Half its
  // side, m per m of distance: 0.1 is about 6 degrees. The four marks of the sight are smaller by `marks`.
  box: 0.1,
  marks: 3,
  time: 1.1, // s inside the square until it is locked
  fade: 1.1, // s outside of it, or behind something, until a full lock is gone
};
export const AIM = 500; // m ahead of the nose where the sight is drawn
export const MISSILE = {
  count: 2,
  reload: 7, // s until one is back
  drop: 0.2, // s it falls before the motor lights
  // From a helicopter it leaves its pod forward like a rocket, m/s, with the motor on. It may hover or even fly
  // backward, and a missile that only falls would turn its nose down and lose the target.
  shove: 90,
  ahead: 60, // m/s it has forward at least
  burn: 2.4, // s
  push: 300, // m/s2
  top: 640, // m/s
  drag: 0.07, // 1/s, once the motor is out
  pull: 300, // m/s2 it can turn with. Too much for close shots across our nose, enough for nearly all others
  sight: 80, // degrees off its nose it can still see the target
  life: 10, // s
  fuse: 4, // m from the target's hitbox where it goes off
  damage: 75, // a jet has 100
};
export const FLARES = {
  count: 10,
  burn: 3.2, // s
  drag: 1.1, // 1/s, how fast they fall behind
  carry: 0.9, // s they fly along first, so you see your own beside you before the camera passes them
  wait: 12, // s until the next ones
  hide: 2.5, // s nothing can lock on to you after them
  late: 70, // m: a missile closer than this hits all the same
  // Enemies in solo play.
  enemyWait: 30, // so a second missile often gets through
  nerve: [0.9, 1.7], // s before the hit they let them go
  skill: { easy: 0.25, medium: 0.5, hard: 0.8 }, // how often they think of it in time
};
// Enemy jets that fire at us in solo play, per level. Only one missile chases us at a time.
export const FOES = {
  range: 800, // m, like ours
  near: 250, // m, closer than this leaves us no time for flares
  cone: 28, // degrees off their nose. Wide, because they are seldom behind us for long
  grace: 8, // s after we start before the first
  hold: 0.6, // s they stay locked before they fire
  // lock: s they need. It fades as fast when they lose us. wait: s between two missiles, all jets together.
  easy: { lock: 1.6, wait: 26 },
  medium: { lock: 1.2, wait: 18 },
  hard: { lock: 0.9, wait: 13 },
};
// Missile sites round the duel's city that nobody can break. They fire at whoever flies too high, so nobody
// can sit above the fight. Below that height they never do anything. Flares and cover work as always.
export const GUARDS = {
  height: 340, // m above the street
  lock: 2, // s up there until they are locked
  fade: 1.2, // s below it until a full lock is gone
  wait: 2.2, // s between two missiles, all sites together
  leave: 70, // m/s out of the tube
};
const AIR = new Set(['air', 'jet', 'heli']);
const MSG = { flares: 1, launch: 2, end: 3, lock: 4, guard: 5 };
const DEG = Math.PI / 180;
const STEP = 0.02; // s
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _way = new THREE.Vector3();

export class Missiles {
  // Set by the game: sends a message to the other pilots. Does nothing alone.
  tell = () => {};
  // Set by the game on the duel's map: { height (m above the sea), sites: where they stand }.
  guards = null;

  constructor(world, fx = null) {
    this.world = world;
    this.fx = fx;
    this.offset = new THREE.Vector3(1.1, -1.1, -1.5); // the right one of the two, under the body
    this.self = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), alive: false, radius: 6 }; // us, for missiles that chase us
    this.time = 0;
    this.serial = 0;
    this.clear();
  }

  // Also takes away what is in the air. For a new room.
  clear() {
    this.live = [];
    this.flares = [];
    this.lockers = new Map(); // slot: how far that pilot's lock on us is, and until when that counts
    this.fx?.reset();
    this.reset();
  }

  // A new life. What is in the air flies on.
  reset() {
    this.ammo = MISSILE.count;
    this.reloadT = 0;
    this.side = 1;
    this.held = false;
    this.flareLeft = 0; // s until we have flares again
    this.foe = null; // the enemy jet that is locking on to us
    this.foeLock = 0; // 1 is locked, and it fires a moment later
    this.foeHold = 0;
    this.foeWait = FOES.grace;
    this.foeLook = 0;
    this.foeSees = false;
    this.guardLock = 0; // 1 is locked
    this.guardWait = 0;
    this.lose();
  }

  lose() {
    this.target = null;
    this.key = undefined;
    this.progress = 0; // fills up inside the square and drains outside of it
    this.locked = false; // from full until it is empty again
    this.sees = false;
    this.inside = false; // is the target in the square now?
    this.look = 0;
    if (this.told != null) this.tell([MSG.lock, -1]);
    this.told = null;
  }

  // m to the nearest missile that chases us, or null.
  get threat() {
    let near = null;
    for (const m of this.live) {
      if (m.t === this.self && !m.flare) near = Math.min(near ?? Infinity, m.p.distanceTo(this.self.pos));
    }
    return near;
  }

  // What the others do to us: 0 nothing, 1 somebody is locking on, 2 somebody is locked on.
  get watched() {
    let most = this.foe ? (this.foeLock >= 1 ? 2 : 1) : 0;
    if (this.guardLock > 0) most = Math.max(most, this.guardLock >= 1 ? 2 : 1);
    for (const { until, stage } of this.lockers.values()) if (until > this.time) most = Math.max(most, stage);
    return most;
  }

  ground(p) {
    return Math.max(this.world.groundHeight(p.x, p.z, p.y), 0);
  }

  // Nothing solid between two points?
  clearLine(from, to) {
    if (this.world.buildingHit(from, to, _hit)) return false;
    if (this.world.tight) return true; // the rock counts as a building there
    const steps = Math.ceil(from.distanceTo(to) / 50);
    for (let i = 1; i < steps; i++) {
      _way.copy(from).lerp(to, i / steps);
      if (_way.y < this.ground(_way)) return false;
    }
    return true;
  }

  // Can it be locked at all?
  fair(t) {
    return t.alive && !t.friend && AIR.has(t.kind) && !(t.hideUntil > this.time);
  }

  // Where a target is in the square: 0 in the middle, 1 at its edge, Infinity out of range or behind.
  // Measured from the eye, so the square on screen is exactly the one that counts.
  place(fm, t, { eye, up }) {
    if (t.pos.distanceTo(fm.position) > SEEKER.range) return Infinity;
    _a.copy(fm.position).addScaledVector(fm.fwd, AIM).sub(eye).normalize();
    _b.crossVectors(_a, up).normalize();
    _c.crossVectors(_b, _a);
    _way.copy(t.pos).sub(eye);
    const ahead = _way.dot(_a);
    return ahead < 1 ? Infinity : Math.max(Math.abs(_way.dot(_b)), Math.abs(_way.dot(_c))) / ahead / SEEKER.box;
  }

  seek(dt, fm, list, view) {
    if (this.target && (this.target.key !== this.key || !this.fair(this.target))) this.lose();
    this.look -= dt;
    const look = this.look <= 0; // walls and hills are slow to check, so not every frame
    if (look) this.look = 0.1;
    this.inside = false;
    if (this.target) {
      if (look) this.sees = this.clearLine(fm.position, this.target.pos);
      this.inside = this.sees && this.place(fm, this.target, view) <= 1;
      this.progress = Math.min(1, this.progress + (this.inside ? dt / SEEKER.time : -dt / SEEKER.fade));
      if (this.progress >= 1) this.locked = true;
      if (this.progress <= 0) this.lose();
    }
    if (!look) return;
    // Nothing in the square, or only what is left of an older try: take the one nearest to the middle.
    if (!this.inside && !this.locked) {
      const near = list.filter((t) => t !== this.target && this.fair(t)).map((t) => [this.place(fm, t, view), t])
        .filter(([at]) => at <= 1).sort((a, b) => a[0] - b[0]);
      const next = near.find(([, t]) => this.clearLine(fm.position, t.pos))?.[1];
      if (next) {
        this.lose();
        this.look = 0.1;
        this.target = next;
        this.key = next.key;
        this.sees = true;
      }
    }
    if (this.target && this.target.slot != null) this.tell([MSG.lock, this.told = this.target.slot, this.locked ? 2 : 1]);
  }

  add(p, v, d, t, more) {
    const m = { p: p.clone(), v: v.clone(), d: d.clone(), t, target: t, key: t?.key, flare: null, clock: 0, lit: false, burn: MISSILE.burn, wide: 2.1, ...more };
    this.live.push(m);
    return m;
  }

  // How it leaves an aircraft. heli: from a helicopter. carry: the aircraft's own speed.
  leave(m, heli, carry, up) {
    m.v.copy(carry);
    if (!heli) return void m.v.addScaledVector(up, -7);
    m.v.addScaledVector(m.d, Math.max(MISSILE.shove, MISSILE.ahead - carry.dot(m.d)));
    m.clock = MISSILE.drop;
  }

  launch(fm, carry) {
    _b.copy(this.offset);
    _b.x *= this.side;
    this.side = -this.side;
    _b.applyQuaternion(fm.quaternion).add(fm.position);
    const [low, high] = FLARES.nerve;
    const m = this.add(_b, carry, fm.fwd, this.target, { own: true, id: ++this.serial % 1000, nerve: low + Math.random() * (high - low) });
    this.leave(m, fm.isHeli, carry, fm.up);
    this.ammo--;
    if (this.target.slot != null) this.tell([MSG.launch, m.id, this.target.slot]);
  }

  // Our own flares. False while there are none.
  drop() {
    if (this.flareLeft > 0 || !this.self.alive) return false;
    this.flareLeft = FLARES.wait;
    this.scatter(this.self);
    this.tell([MSG.flares]);
    return true;
  }

  // Flares fall out of an aircraft to both sides. Every missile that chases it goes for one of them.
  scatter(owner) {
    owner.hideUntil = this.time + FLARES.hide;
    if (this.target === owner) this.lose();
    const vel = owner.vel;
    _a.copy(vel);
    if (_a.lengthSq() < 1) _a.set(0, 0, -1);
    _b.crossVectors(_a.normalize(), _c.set(0, 1, 0));
    if (_b.lengthSq() < 0.01) _b.set(1, 0, 0);
    _b.normalize();
    const fresh = Array.from({ length: FLARES.count }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2) / (FLARES.count / 2); // the later ones go wider
      const v = vel.clone().multiplyScalar(1.1 - row * 0.1).addScaledVector(_b, side * (8 + 16 * row + Math.random() * 4));
      v.y += 4 - Math.random() * 9;
      const pos = owner.pos.clone().addScaledVector(_b, side * 1.2);
      return { pos, p: pos, vel: v, v, d: v.clone().normalize(), clock: 0, radius: 2, alive: true, wide: 0.8, burn: FLARES.burn * (0.8 + Math.random() * 0.2), tail: 0 };
    });
    this.flares.push(...fresh);
    for (const f of fresh) this.fx?.flare(f);
    for (const m of this.live) {
      if (m.t !== owner || m.p.distanceTo(owner.pos) < FLARES.late) continue;
      m.flare = fresh[Math.floor(Math.random() * fresh.length)];
      m.t = null;
    }
  }

  // Enemies in solo play see our missile and may let their flares go just in time.
  defend(m, skill) {
    const { t } = m;
    if (!m.own || m.asked || !t || t.slot != null || t.kind === 'air') return;
    if (t.pilot) t.pilot.scared = Math.max(t.pilot.scared, 1); // it turns hard while it is chased
    const left = m.p.distanceTo(t.pos) / Math.max(100, _a.copy(m.v).sub(t.vel).length());
    if (!m.lit || left > m.nerve) return;
    m.asked = true;
    if ((t.flaresAt ?? 0) > this.time || Math.random() > skill) return;
    t.flaresAt = this.time + FLARES.enemyWait;
    this.scatter(t);
  }

  // The enemy jets look for a shot. foes: their targets, as in bandits.js.
  hunt(dt, foes, skill) {
    const { self } = this;
    const { lock, wait } = FOES[skill] ?? FOES.medium;
    this.foeWait -= dt;
    const free = self.alive && this.foeWait <= 0 && !(self.hideUntil > this.time) && !this.live.some((m) => m.foe);
    const aims = (t) => {
      if (!t.alive) return false;
      const d = _a.copy(self.pos).sub(t.pos).length();
      return d < FOES.range && d > FOES.near && _a.dot(t.pilot.fm.fwd) / d > Math.cos(FOES.cone * DEG);
    };
    if (!free || !this.foe?.alive) {
      this.foe = null;
      this.foeLock = this.foeHold = 0;
    }
    this.foeLook -= dt;
    if (free && this.foeLook <= 0) {
      this.foeLook = 0.15;
      this.foe ??= foes.find((t) => aims(t) && this.clearLine(t.pos, self.pos)) ?? null;
      this.foeSees = !!this.foe && this.clearLine(this.foe.pos, self.pos);
    }
    if (!this.foe) return;
    // Like our own lock: it drains when they lose us, and goes on from there when they find us again.
    const holds = this.foeSees && aims(this.foe);
    this.foeLock = Math.min(1, this.foeLock + (holds ? dt : -dt) / lock);
    this.foeHold = this.foeLock >= 1 ? this.foeHold + dt : 0;
    if (this.foeLock <= 0) this.foe = null;
    if (this.foeHold < FOES.hold) return;
    const { pos, vel, pilot } = this.foe;
    this.add(pos, vel, pilot.fm.fwd, self, { foe: true });
    this.foe = null;
    this.foeLock = this.foeHold = 0;
    this.foeWait = wait;
  }

  // Too high over the city?
  get tooHigh() {
    return !!this.guards && this.self.alive && this.self.pos.y > this.guards.height;
  }

  // The sites on the border look for somebody who flies too high. Each computer does this for its own pilot.
  guard(dt) {
    const { self, guards } = this;
    if (!guards) return;
    const holds = this.tooHigh && !(self.hideUntil > this.time);
    this.guardLock = clamp(this.guardLock + (holds ? dt / GUARDS.lock : -dt / GUARDS.fade), 0, 1);
    this.guardWait -= dt;
    if (!holds || this.guardLock < 1 || this.guardWait > 0) return;
    // The nearest one with nothing in the way.
    const near = guards.sites.map((p, i) => [p.distanceToSquared(self.pos), i]).sort((a, b) => a[0] - b[0]);
    const from = near.find(([, i]) => this.clearLine(guards.sites[i], self.pos))?.[1];
    this.guardWait = from === undefined ? 0.3 : GUARDS.wait;
    if (from === undefined) return;
    const m = this.fromSite(from, self, { foe: true, site: true, id: ++this.serial % 1000 });
    this.tell([MSG.guard, m.id, from]);
  }

  fromSite(i, target, more) {
    const p = this.guards.sites[i];
    _a.copy(target.pos).sub(p).normalize();
    const m = this.add(p, _b.copy(_a).multiplyScalar(GUARDS.leave), _a, target, more);
    m.clock = MISSILE.drop; // the motor is on at once
    return m;
  }

  // One small step. Returns what it ran into: a target, a flare or true for a wall or the ground.
  fly(m, dt) {
    const M = MISSILE;
    m.clock += dt;
    _way.copy(m.p); // where the step began
    if (m.clock < M.drop) m.v.y -= 9.8 * dt;
    else {
      if (!m.lit) {
        m.lit = true;
        this.fx?.launch(m);
      }
      let speed = m.v.length();
      if (m.clock < M.drop + M.burn) speed = Math.max(speed, Math.min(M.top, speed + M.push * dt));
      else speed *= Math.exp(-M.drag * dt);
      _a.copy(m.v).normalize();
      if (m.t && (!(m.t.alive || m.t.shown) || m.t.key !== m.key)) m.t = null;
      const goal = m.flare ?? m.t;
      if (goal) {
        _b.copy(goal.pos).sub(m.p);
        const d = _b.length() || 1;
        // Out of its sight: it flies straight on and never finds it again.
        if (_a.dot(_b) / d < Math.cos(M.sight * DEG)) m.t = m.flare = null;
        else {
          // Aim where the target will be.
          const time = Math.min(3, d / Math.max(120, speed - goal.vel.dot(_b) / d));
          _b.addScaledVector(goal.vel, time).normalize();
          const off = _a.angleTo(_b);
          const most = (M.pull / speed) * dt;
          if (off > 1e-4) _a.applyAxisAngle(_c.crossVectors(_a, _b).normalize(), Math.min(off, most));
        }
      }
      m.v.copy(_a).multiplyScalar(speed);
      m.d.lerp(_a, 1 - Math.exp(-dt * 12)).normalize();
    }
    m.p.addScaledVector(m.v, dt);

    const goal = m.flare ?? m.t;
    if (goal && m.lit) {
      _a.copy(m.p).sub(_way);
      const u = Math.min(1, Math.max(0, _b.copy(goal.pos).sub(_way).dot(_a) / (_a.lengthSq() || 1)));
      if (_b.copy(_way).addScaledVector(_a, u).distanceTo(goal.pos) < goal.radius + (m.flare ? 0 : M.fuse)) {
        m.p.copy(_b);
        return goal;
      }
    }
    if (this.world.buildingHit(_way, m.p, _hit)) {
      m.p.copy(_hit);
      return true;
    }
    const ground = this.ground(m.p);
    if (m.p.y > ground) return null;
    m.p.y = ground;
    return true;
  }

  explode(p, out) {
    out.booms++;
    out.at = p.clone();
    const ground = this.ground(p);
    this.fx?.explode(p, p.y - ground < 8 ? ground : null);
  }

  // Once a frame, after our aircraft moved. prey: what we can hit. selected: missiles are the weapon
  // in hand. skill: how good the enemies are, a name in FLARES.skill. foes: enemy jets that may fire at us.
  // view: the camera's place (eye) and its up, for the square of the sight.
  // hurt: the damage we took.
  // Returns what happened, for score, sound and the controller.
  update(dt, fm, { prey, alive, selected, trigger, skill, foes = [], view = { eye: fm.position, up: fm.up } }) {
    const out = { shots: 0, hits: 0, kills: 0, booms: 0, killed: [], at: null, hurt: 0 };
    const { self } = this;
    this.time += dt;
    self.alive = alive;
    self.pos.copy(fm.position);
    if (fm.vel) self.vel.copy(fm.vel);
    else self.vel.copy(fm.velDir).multiplyScalar(fm.speed);
    this.fx?.tick(dt);
    this.flareLeft = Math.max(0, this.flareLeft - dt);

    if (this.ammo < MISSILE.count) {
      this.reloadT += dt;
      if (this.reloadT >= MISSILE.reload) {
        this.ammo++;
        this.reloadT = 0;
      }
    } else this.reloadT = 0;

    if (selected && alive && this.ammo > 0) this.seek(dt, fm, prey.list, view);
    else if (this.target) this.lose();
    // One press, one missile.
    if (trigger && !this.held && this.locked) {
      this.launch(fm, self.vel);
      out.shots++;
    }
    this.held = trigger;

    this.hunt(dt, foes, skill);
    this.guard(dt);

    for (const f of this.flares) {
      f.clock += dt;
      f.alive = f.clock < f.burn;
      f.v.multiplyScalar(Math.exp(-FLARES.drag * Math.min(1, f.clock / FLARES.carry) * dt));
      f.v.y -= 9.8 * dt;
      f.p.addScaledVector(f.v, dt);
      f.d.copy(f.v).normalize();
      if (f.p.y < this.ground(f.p)) f.alive = false;
      this.fx?.trail(f, dt);
    }
    this.flares = this.flares.filter((f) => f.alive);

    this.live = this.live.filter((m) => {
      this.defend(m, FLARES.skill[skill] ?? FLARES.skill.medium);
      if (m.flare && !m.flare.alive) m.flare = null; // burnt out, it flies straight on
      let struck = null;
      const steps = Math.max(1, Math.ceil(dt / STEP));
      for (let i = 0; i < steps && !struck; i++) struck = this.fly(m, dt / steps);
      if (m.lit) this.fx?.trail(m, dt);
      const target = struck && struck === m.t ? struck : null;
      if (target && !m.own && !m.foe) {
        // Only a copy. Whether it really hit comes from the one who fired it.
        m.t = null;
        m.clock = Math.max(m.clock, MISSILE.life - 0.6);
        return true;
      }
      if (!struck && m.clock < MISSILE.life) return true;
      if (struck) this.explode(m.p, out);
      if (target && m.foe) out.hurt += MISSILE.damage;
      else if (target) {
        out.hits++;
        if (prey.damage(target, MISSILE.damage)) {
          out.kills++;
          out.killed.push(target.kind);
        }
      }
      if (m.site) this.tell([MSG.end, m.id, target ? 1 : 0, -1]); // -1: us
      if (m.own && m.target.slot != null) this.tell([MSG.end, m.id, target ? 1 : 0, m.target.slot]);
      return false;
    });
    this.fx?.draw(this.live, this.flares, dt);
    return out;
  }

  // A message from another pilot. me: our own slot. players: the others, as in players.js.
  // Returns 'hit' when their missile hit us, 'flares' when flares went off, else nothing.
  hear(from, [type, a, b, c], me, players) {
    const pilot = (slot) => (slot === me ? this.self : players.find((t) => t.slot === slot && (t.alive || t.shown)));
    if (type === MSG.flares) {
      const owner = pilot(from);
      if (owner) this.scatter(owner);
      return owner ? 'flares' : undefined;
    }
    if (type === MSG.lock) {
      if (a === me) this.lockers.set(from, { until: this.time + 0.6, stage: b });
      else this.lockers.delete(from);
    } else if (type === MSG.launch) {
      const shooter = pilot(from);
      const target = pilot(b);
      if (!shooter?.mesh || !target) return undefined;
      _a.set(0, 0, -1).applyQuaternion(shooter.mesh.quaternion);
      const m = this.add(shooter.pos, shooter.vel, _a, target, { from, id: a });
      if (shooter.heli) this.leave(m, true, shooter.vel);
    } else if (type === MSG.guard) {
      const target = pilot(from);
      if (target && this.guards?.sites[b]) this.fromSite(b, target, { from, id: a });
    } else if (type === MSG.end) {
      this.live = this.live.filter((x) => x.from !== from || x.id !== a); // our copy may be gone already
      const target = b ? pilot(c < 0 ? from : c) : null;
      if (target) this.explode(target.pos, { booms: 0 });
      return target === this.self ? 'hit' : undefined;
    }
    return undefined;
  }
}
