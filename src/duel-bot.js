// The bot of the scout duel. It flies the same helicopter with the same gun and rockets as we do, only
// through the sticks. It knows no more than a pilot: it must see us, or hear us shoot, and remembers where
// we were. Then it comes from a side we are not looking at, shoots while it slides sideways, hides while
// its gun cools and goes home to repair. No drawing here, so whole fights run in Node.
import * as THREE from 'three';
import { HeliPhysicsModel, PHYSICS_TYPES } from './heli-physics.js';
import { helicopterSpec } from './helicopter.js';
import { Gun } from './weapons.js';
import { Rockets, ROCKETS } from './rockets.js';
import { Impact } from './impact.js';
import { Ways } from './duel-ways.js';
import { DUEL, FLAK } from './duel.js';
import { SPOTS } from './duel-city.js';

const DEG = Math.PI / 180;
// react: s until it understands what it sees. error: degrees its aim wanders off. follow: s its idea of our
// speed is behind. burst, rest: s of fire and between. speed: m/s through the city. think: s between two
// decisions. rockets: it uses them on our anti-air gun. sniper: on us too. dodge: degrees, how close our nose must point at it before it gets out of the way.
export const SKILLS = {
  easy: { react: 0.9, error: 3.4, follow: 0.55, burst: 0.25, rest: 0.9, speed: 38, think: 0.45, dodge: 4, rockets: false, sniper: false },
  medium: { react: 0.55, error: 2.5, follow: 0.38, burst: 0.3, rest: 0.6, speed: 50, think: 0.3, dodge: 7, rockets: true, sniper: false },
  hard: { react: 0.3, error: 1.6, follow: 0.24, burst: 0.4, rest: 0.4, speed: 62, think: 0.2, dodge: 10, rockets: true, sniper: true },
};
const BOT = {
  see: 650, // m
  hear: 420, // m, our gun
  shoot: 260, // m, farther away the rounds spread too much
  tooClose: 55, // m
  fight: 5.5, // s, the longest it stays in one attack
  weak: 45, // health below which it wants to repair
  forget: 14, // s
};
// Its own copy of the scout's numbers, so the ?tune sliders only change ours.
const NUMBERS = { ...PHYSICS_TYPES.scout };
class BotModel extends HeliPhysicsModel {
  get physics() { return NUMBERS; }
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const between = (a, b) => a + Math.random() * (b - a);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _up = new THREE.Vector3();
const _want = new THREE.Vector3();
const _before = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _try = new THREE.Vector3();
const AHEAD = 2.4; // s it looks ahead for walls
const STEP = 0.1;
const ROOM = 7; // m around it that must be free
const PULL = 36; // m/s2, the hardest it speeds up or brakes along the ground
const TILT = 60; // m/s3, how fast that push changes at most
const TURN = 3.8; // 1/s, how hard it turns toward the tilt it wants
const LAG = 4; // 1/s, how fast the helicopter answers the stick
const LEAD = 0.35; // s it thinks ahead when it straightens up, or it shoots past the speed it wants
const TURNS = [0, 25, -25, 55, -55, 90, -90, 135, -135, 180].map((d) => d * DEG);

export class DuelBot {
  // game: { hurt(amount) our health, scrape(amount) its own, hurtGun(amount) the gun at our base }
  constructor(scene, world, game) {
    this.world = world;
    this.game = game;
    this.ways = new Ways(world);
    this.fm = new BotModel('scout');
    this.under = (x, z) => world.groundHeight(x, z, this.fm.position.y);
    this.impact = new Impact(world);
    this.stick = { pitch: 0, roll: 0, yaw: 0, collective: 0 };
    this.target = { kind: 'heli', heli: 'scout', name: 'Bot', pos: this.fm.position, vel: this.fm.vel, radius: 4.5, alive: false, mesh: new THREE.Object3D() };
    this.angle = 0; // of the rotor
    const spec = helicopterSpec('wren');
    this.prey = { list: [], hitTest: (a, b) => this.touched(a, b), damage: (t, amount) => this.land(t, amount) };
    this.gun = new Gun(scene ?? new THREE.Scene(), world);
    this.gun.setSpec(spec.gun, spec.muzzle);
    this.rockets = new Rockets(scene ?? new THREE.Scene(), world, this.prey);
    this.rockets.setPods(spec.pod, spec.rockets, spec.rocket);
    this.known = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: Infinity };
    this.goal = new THREE.Vector3();
    this.push = { x: 0, z: 0 }; // m/s2 along the ground, from its tilt
    this.turn = { x: 0, z: 0 }; // m/s3, how that changes
    this.wobble = new THREE.Vector3();
    this.lastDir = new THREE.Vector3();
    this.setLevel('medium');
  }

  setLevel(name) {
    this.skill = SKILLS[name] ?? SKILLS.medium;
  }

  // On its pad, for a new round. base: its own. foeGun: { pos, alive } of ours.
  spawn(base, foeGun) {
    const { fm } = this;
    this.base = base;
    this.foeGun = foeGun;
    fm.reset(base.pad, base.heading);
    fm.position.y -= fm.wheelHeight(this.under);
    this.target.alive = this.target.mesh.visible = true;
    this.gun.clear();
    this.rockets.reset();
    this.impact.reset();
    this.known.age = Infinity;
    this.way = null;
    this.guarded = new Map(); // which cells our gun can see
    this.enter('hunt');
    this.watched = this.timer = this.burst = this.rest = this.startled = this.stuck = this.calm = 0;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.sees = false;
    this.show();
  }

  enter(mode) {
    this.mode = mode;
    this.modeAge = 0;
    this.way = null;
    this.planAge = Infinity;
    this.checkAge = this.timer = 0; // look for a way at once
  }

  // ---- what its shots do

  touched(a, b) {
    for (const t of this.prey.list) {
      _a.copy(b).sub(a);
      const u = clamp(_b.copy(t.pos).sub(a).dot(_a) / (_a.lengthSq() || 1), 0, 1);
      if (_a.multiplyScalar(u).add(a).distanceToSquared(t.pos) < t.radius ** 2) return t;
    }
    return null;
  }

  land(t, amount) {
    if (t === this.foeGun) this.game.hurtGun(amount);
    else this.game.hurt(amount);
    return false;
  }

  // ---- every frame

  // foe: { pos, vel, fwd, radius, firing } or null when we are down. state: { health, repairs, revealed }.
  update(dt, foe, state) {
    const { fm, skill } = this;
    this.modeAge += dt;
    this.planAge += dt;
    this.startled -= dt;
    this.calm -= dt;
    if (state.health < (this.health ?? state.health) - 0.01) this.startled = 1.2; // somebody hit it
    this.health = state.health;
    this.prey.list.length = 0;
    if (foe) this.prey.list.push(foe);
    if (this.foeGun.alive) this.prey.list.push(this.foeGun);

    this.feel(dt);
    this.watch(dt, foe, state);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = skill.think * between(0.8, 1.2);
      this.decide(foe, state);
    }
    let trigger = false;
    let salvo = false;
    if (this.mode === 'attack' || this.mode === 'siege') ({ trigger, salvo } = this.fight(dt, foe));
    else this.travel(dt);

    _before.copy(fm.position);
    fm.update(dt, this.stick);
    const touch = this.impact.update(dt, fm, _before);
    fm.touchGround(dt, this.under);
    if (touch?.damage) this.game.scrape(touch.damage);
    const shots = this.gun.update(dt, fm, trigger, this.prey);
    const { shots: launched, booms, at } = this.rockets.update(dt, fm, salvo);
    this.target.firing = shots.shots > 0 || launched > 0;
    this.angle += dt * Math.PI * 6.2;
    this.show();
    return { firing: shots.shots > 0, launched, booms, at };
  }

  // Where its tilt pushes it, and how that is changing.
  feel(dt) {
    const { fm, push, turn } = this;
    const k = (NUMBERS.gravity * NUMBERS.swing) / Math.max(0.5, fm.up.y);
    const x = fm.up.x * k;
    const z = fm.up.z * k;
    if (dt > 0) {
      turn.x = clamp((x - push.x) / dt, -TILT, TILT);
      turn.z = clamp((z - push.z) / dt, -TILT, TILT);
    }
    push.x = x;
    push.z = z;
  }

  // What is in the air flies on after it is gone.
  settle(dt) {
    this.target.firing = false;
    this.gun.update(dt, this.fm, false, this.prey);
    this.rockets.update(dt, this.fm, false);
  }

  show() {
    this.target.mesh.position.copy(this.fm.position);
    this.target.mesh.quaternion.copy(this.fm.quaternion);
  }

  // Looks for us and remembers.
  watch(dt, foe, { revealed }) {
    const { known, fm, skill } = this;
    known.age += dt;
    if (!foe) {
      this.sees = false;
      known.age = Infinity;
      return;
    }
    this.look = (this.look ?? 0) - dt;
    if (this.look <= 0) {
      this.look = 0.1;
      const far = foe.pos.distanceTo(fm.position);
      this.inSight = far < BOT.see && this.ways.sight(fm.position, foe.pos);
      this.noticed = this.inSight || revealed || (foe.firing && far < BOT.hear);
    }
    this.watched = this.noticed ? Math.min(this.watched + dt, 2) : Math.max(0, this.watched - dt * 0.5);
    this.sees = this.inSight && this.watched > skill.react;
    if (!this.noticed || this.watched < skill.react) {
      // It guesses that we fly on for a moment.
      if (known.age < 2) known.pos.addScaledVector(known.vel, dt);
      return;
    }
    if (known.age > 1) known.vel.copy(foe.vel);
    known.vel.lerp(foe.vel, 1 - Math.exp(-dt / skill.follow));
    known.pos.copy(foe.pos);
    known.age = 0;
    (this.foeFwd ??= new THREE.Vector3()).copy(foe.fwd);
  }

  // Does our nose point at it?
  threatened(foe) {
    if (!foe || !this.inSight) return false;
    _a.copy(this.fm.position).sub(foe.pos);
    return _a.length() < 400 && foe.fwd.angleTo(_a) < this.skill.dodge * DEG;
  }

  decide(foe, { health, repairs }) {
    const { mode, known, fm, gun, skill } = this;
    const far = known.pos.distanceTo(fm.position);
    const fresh = known.age < BOT.forget;
    const threat = this.threatened(foe);
    const hot = gun.overheated || gun.heat > 0.8;

    if (mode === 'repair') {
      if (health < DUEL.health - 1 && repairs) return this.plan();
      return this.enter('hunt');
    }
    if (health < BOT.weak && repairs && mode !== 'attack') return this.enter('repair');
    if (mode === 'attack') {
      const facing = this.off ?? 0;
      const lost = known.age > 0.8;
      if (health < BOT.weak && repairs) return this.enter('repair');
      if (lost || (hot && !(skill.sniper && this.salvoReady()))) return this.enter(hot ? 'hide' : 'hunt');
      // Outgunned: we point at it and it does not point at us.
      if ((threat || this.startled > 0.9) && facing > 20) return this.enter('hide');
      if (this.modeAge > BOT.fight || far < BOT.tooClose) return this.enter(Math.random() < 0.5 ? 'hide' : 'hunt');
      return undefined;
    }
    if (mode === 'siege') {
      if (!this.foeGun.alive || this.modeAge > 9 || threat || this.startled > 0) return this.enter('hide');
      return undefined;
    }
    if (mode === 'hide') {
      const rested = gun.heat < 0.15 && !gun.overheated && this.modeAge > 1.2;
      if ((rested && this.startled <= 0) || this.modeAge > 7) return this.enter('hunt');
      if (this.sees && !hot && far < 170 && !threat && this.calm <= 0) return this.enter('attack');
      return this.plan();
    }
    // Hunting.
    if (this.sees && !hot && this.calm <= 0 && far < BOT.shoot && far > BOT.tooClose && fm.position.y > this.world.street + 14) return this.enter('attack');
    if (threat && this.startled > 0) return this.enter('hide');
    if (fresh && skill.rockets && this.foeGun.alive && known.pos.distanceTo(this.foeGun.pos) < 170 && !this.rockets.reloading) {
      const from = fm.position.distanceTo(this.foeGun.pos);
      if (from > FLAK.range + 15 && from < 560 && this.ways.sight(fm.position, this.foeGun.pos)) return this.enter('siege');
    }
    return this.plan();
  }

  salvoReady() {
    return this.skill.rockets && !this.rockets.reloading && this.rockets.ammo > 0;
  }

  // ---- where to go

  // Chooses a place that suits the mode and finds the way there.
  plan() {
    const { fm, known, ways, mode, goal } = this;
    const fresh = known.age < BOT.forget;
    const there = fm.position.distanceTo(goal) < 24;
    const hold = mode === 'hunt' ? (fresh ? 1.6 : 12) : 4; // s
    // A plan holds for a while, or it would turn round all the time.
    if (this.way && !there && this.planAge < hold && !this.stuckNow()) return;
    this.planAge = 0;
    if (mode === 'repair') goal.copy(this.base.pad).setY(this.base.pad.y + 26);
    else this.choose(mode, fresh);
    const seen = new Map();
    this.way = ways.find(fm.position, goal, (p, i) => {
      let c = 1;
      if (this.guards(p, i)) c += 4;
      if (fresh && p.distanceToSquared(known.pos) < 380 ** 2) {
        // Better behind a building than in front of our nose.
        const k = i >> 1; // two cells share one look
        let open = seen.get(k);
        if (open === undefined) seen.set(k, open = ways.sight(known.pos, p));
        if (open) c += mode === 'hunt' ? 1.2 : 2.5;
      }
      return c;
    });
  }

  stuckNow() {
    return this.stuck > 1.5;
  }

  // Can our anti-air gun hit it at this place?
  guards(p, i) {
    if (!this.foeGun.alive || p.distanceToSquared(this.foeGun.pos) > (FLAK.range + 12) ** 2) return false;
    let open = this.guarded.get(i);
    if (open === undefined) this.guarded.set(i, open = this.ways.sight(this.foeGun.pos, p));
    return open;
  }

  choose(mode, fresh) {
    const { fm, known, ways, goal, foeGun } = this;
    let best = -Infinity;
    const besieges = mode === 'hunt' && fresh && this.skill.rockets && foeGun.alive && known.pos.distanceTo(foeGun.pos) < 170;
    const speed = known.vel.length();
    for (let k = 0; k < 40; k++) {
      const turn = Math.random() * Math.PI * 2;
      if (mode === 'hide') {
        // Close by, with a building between us.
        _a.copy(fm.position);
        const r = between(40, 190);
        _a.x += Math.cos(turn) * r;
        _a.z += Math.sin(turn) * r;
        _a.y = clamp(_a.y + between(-50, 25), ways.y0, ways.y0 + 190);
      } else if (besieges) {
        _a.copy(foeGun.pos);
        const r = between(FLAK.range + 30, 500);
        _a.x += Math.cos(turn) * r;
        _a.z += Math.sin(turn) * r;
        _a.y = ways.y0 + between(40, 170);
      } else if (fresh) {
        // Round us, where we will be in a moment.
        _a.copy(known.pos).addScaledVector(known.vel, 1);
        const r = between(80, 200);
        _a.x += Math.cos(turn) * r;
        _a.z += Math.sin(turn) * r;
        _a.y = clamp(known.pos.y + between(-15, 50), ways.y0, ways.top);
      } else {
        // It has no idea: it searches the places, and between the middle of the city and our base.
        const { x0, x1, z0, z1 } = this.world.bounds;
        const spot = k % 3 ? SPOTS[Math.floor(Math.random() * SPOTS.length)] : null;
        if (spot) _a.set((x0 + x1) / 2 + spot[0], this.world.street + spot[1], (z0 + z1) / 2 + spot[2]);
        else _a.set((x0 + x1) / 2, ways.y0 + between(30, 180), (z0 + z1) / 2).lerp(_b.copy(foeGun.pos).setY(_a.y), between(-0.2, 0.6));
        const wide = spot ? 30 : 190;
        _a.x += between(-wide, wide);
        _a.z += between(-wide, wide);
      }
      const i = ways.near(_a);
      if (i < 0) continue;
      ways.place(i, _a);
      let score = Math.random() * 0.6 - _a.distanceTo(fm.position) / (mode === 'hide' ? 110 : fresh ? 260 : 900); // lost, it goes far too
      if (this.guards(_a, i)) score -= 4;
      if (fresh && !besieges) {
        const open = ways.sight(_a, known.pos);
        if (mode === 'hide') score += open ? -4 : 2;
        else {
          score += open ? 1.6 : 0;
          // Behind our back is best, in front of our nose worst.
          _b.copy(_a).sub(known.pos).normalize();
          if (this.foeFwd) score -= 1.8 * _b.dot(this.foeFwd);
          if (speed > 25) score -= 0.5 * _b.dot(known.vel) / speed;
          score += clamp((_a.y - known.pos.y) / 40, -0.5, 0.6);
        }
      } else if (besieges) score += ways.sight(_a, foeGun.pos) ? 3 : 0;
      if (score > best) {
        best = score;
        goal.copy(_a);
      }
    }
  }

  // ---- flying

  // Follows the way, or lands on the pad at its end.
  travel(dt) {
    const { fm, way, ways, stick, skill, base } = this;
    if (this.mode === 'repair') {
      _a.copy(base.pad).sub(fm.position);
      const flat = Math.hypot(_a.x, _a.z);
      if (fm.landed && flat < DUEL.pad - 2) {
        Object.assign(stick, { pitch: 0, roll: 0, yaw: 0, collective: 0 });
        this.stuck = 0;
        return;
      }
      if (flat < 34 && _a.y > -60) {
        // Down onto it: first over the middle, then lower.
        const down = flat > 7 ? clamp((-_a.y - 14) * -0.6, -8, 8) : _a.y < -9 ? -9 : -3.5;
        _want.set(_a.x, 0, _a.z).multiplyScalar(0.8);
        if (_want.length() > 14) _want.setLength(14);
        this.steer(_want.setY(down), null);
        return;
      }
    }
    if (!way?.length) {
      this.steer(this.safe(_want.set(0, 0, 0)), this.known.age < BOT.forget ? this.known.pos : null);
      return;
    }
    // The farthest point of the way it can fly to in a straight line.
    this.aheadAge = (this.aheadAge ?? 0) - dt;
    if (this.aheadAge <= 0 || this.aheadWay !== way) {
      this.aheadAge = 0.1;
      this.aheadWay = way;
      let near = 0;
      let least = Infinity;
      for (let i = 0; i < Math.min(way.length, 8); i++) {
        const d = way[i].distanceToSquared(fm.position);
        if (d < least) {
          least = d;
          near = i;
        }
      }
      way.splice(0, near);
      this.next = Math.min(1, way.length - 1);
      for (let i = Math.min(way.length - 1, 9); i > 0; i--) {
        if (!ways.clear(fm.position, way[i])) continue;
        this.next = i;
        break;
      }
    }
    const to = way[Math.min(this.next, way.length - 1)];
    const after = way[Math.min(this.next + 3, way.length - 1)];
    _want.copy(to).sub(fm.position);
    const far = _want.length();
    const last = to === way.at(-1);
    // Slow enough for the corner after that point.
    _a.copy(after).sub(to);
    const bend = last || _a.lengthSq() < 1 ? 1 : _a.normalize().dot(_b.copy(_want).normalize());
    const corner = last ? 6 : 15 + 30 * Math.max(0, bend);
    let fast = Math.min(this.startled > 0 || this.mode !== 'hunt' ? skill.speed * 1.2 : skill.speed, Math.sqrt(corner ** 2 + 2 * 15 * Math.max(0, far - 8)));
    // Speed that does not go toward the point ends in a wall, so it gets rid of that first.
    _b.copy(_want).normalize();
    const across = _a.copy(fm.vel).addScaledVector(_b, -fm.vel.dot(_b)).length();
    fast = Math.max(10, fast - Math.max(0, across - 6) * 1.8);
    if (far > 0.1) _want.multiplyScalar(fast / far);
    this.stuck = fm.vel.length() < 4 && !last ? this.stuck + dt : 0;
    // It keeps an eye on us when it is slow enough to look around.
    this.steer(this.safe(_want), this.known.age < 3 && (fm.speed < 26 || this.sees) ? this.known.pos : null);
  }

  // Would it hit something if it flew on like this?
  blocked(seconds) {
    const { fm, world } = this;
    for (let t = 0.3; t <= seconds; t += 0.3) {
      _a.copy(fm.position).addScaledVector(fm.vel, t);
      if (world.insideBuilding(_a, 6.5) || _a.y - world.groundHeight(_a.x, _a.z) < 6) return true;
    }
    return false;
  }

  // How long it stays clear of walls when it now changes its speed to this one, up to the look ahead.
  // late: s until it starts to change it.
  clearFor(speed, late = 0) {
    const { fm, world } = this;
    const p = _a.copy(fm.position);
    const v = _b.copy(fm.vel);
    // Along the ground the push comes from the tilt, and the tilt takes time to change.
    let { x: ax, z: az } = this.push;
    let { x: jx, z: jz } = this.turn;
    const answer = 1 - Math.exp(-LAG * STEP);
    for (let t = STEP; t <= AHEAD; t += STEP) {
      let x = (speed.x - v.x - ax * LEAD) * 1.9;
      let z = (speed.z - v.z - az * LEAD) * 1.9;
      const pull = Math.max(1, Math.hypot(x, z) / (PULL * 0.8)); // a bit worse than it is, to be safe
      x = (x / pull - ax) * TURN;
      z = (z / pull - az) * TURN;
      const most = Math.max(1, Math.hypot(x, z) / TILT);
      if (t > late) {
        jx += (x / most - jx) * answer;
        jz += (z / most - jz) * answer;
      }
      ax += jx * STEP;
      az += jz * STEP;
      v.x += ax * STEP;
      v.z += az * STEP;
      v.y += clamp((speed.y - v.y) * 2.2, -20, 26) * STEP;
      p.addScaledVector(v, STEP);
      if (world.insideBuilding(p, this.room) || p.y - world.groundHeight(p.x, p.z) < 6) return t;
    }
    // Already too close to a wall: good is what gets away from it.
    return this.room < ROOM && world.insideBuilding(p, ROOM) ? AHEAD - 0.4 : AHEAD + STEP;
  }

  // How much room it asks for: less when it is already close to a wall, or no way would do.
  measure() {
    const p = this.fm.position;
    this.room = [ROOM, 5.5, 4].find((r) => !this.world.insideBuilding(p, r)) ?? 2.5;
  }

  // The speed nearest to the wanted one that does not end in a wall.
  safe(speed) {
    this.checkAge = (this.checkAge ?? 0) - 1;
    if (this.checkAge > 0) {
      if (!this.detour) return speed;
      return speed.copy(this.detour);
    }
    this.checkAge = 3; // frames, one look is good for a moment
    this.detour = null;
    this.measure();
    if (this.clearFor(speed) > AHEAD) return speed;
    const flat = Math.max(16, Math.hypot(speed.x, speed.z));
    const heading = Math.atan2(speed.z, speed.x);
    let best = -Infinity;
    const pick = (this.pick ??= new THREE.Vector3());
    for (const turn of TURNS) for (const share of turn ? [0.45, 1] : [0, 0.45, 1]) for (const rise of [0, 14, -9]) {
      _try.set(Math.cos(heading + turn) * flat * share, clamp(speed.y + rise, -14, 18), Math.sin(heading + turn) * flat * share);
      const score = Math.min(this.clearFor(_try), AHEAD) * 100 - _try.distanceTo(speed);
      if (score <= best) continue;
      best = score;
      pick.copy(_try);
    }
    this.detour = pick;
    return speed.copy(pick);
  }

  // Sticks for a speed. face: a place the nose turns to, or null for where it flies.
  steer(speed, face) {
    const { fm, stick } = this;
    const pull = _a.set(speed.x - fm.vel.x - this.push.x * LEAD, 0, speed.z - fm.vel.z - this.push.z * LEAD).multiplyScalar(1.9);
    if (pull.length() > PULL) pull.setLength(PULL);
    const rise = clamp((speed.y - fm.vel.y) * 2.4, -22, 30);
    // Sinking and turning at once would tip it nearly on its side, and it shoots past. So it sinks less then.
    const push = pull.length() / NUMBERS.swing;
    _up.set(pull.x / NUMBERS.swing, Math.max(NUMBERS.gravity + rise, push * 1.1), pull.z / NUMBERS.swing);
    this.lift(_up.length() / NUMBERS.gravity);
    _up.normalize();
    const tip = _b.crossVectors(fm.up, _up);
    stick.pitch = clamp((tip.dot(fm.right) * 3.8) / (NUMBERS.pitchRate * DEG), -1, 1);
    stick.roll = clamp((tip.dot(fm.fwd) * 3.8) / (NUMBERS.rollRate * DEG), -1, 1);
    if (face) _dir.copy(face).sub(fm.position);
    else _dir.copy(speed);
    const flat = Math.hypot(_dir.x, _dir.z);
    const off = flat < 1 ? 0 : Math.atan2(fm.fwd.x * _dir.z - fm.fwd.z * _dir.x, fm.fwd.x * _dir.x + fm.fwd.z * _dir.z);
    stick.yaw = clamp((off * 2.6) / (NUMBERS.yawRate * DEG), -1, 1);
  }

  // The collective for this much push, in g.
  lift(push) {
    push /= clamp(1 - this.fm.vel.dot(this.fm.up) / NUMBERS.washout, 0.5, 2);
    this.stick.collective = clamp(push > 1 ? (push - 1) / (NUMBERS.power - 1) : (push - 1) / (1 + NUMBERS.sink), -1, 1);
  }

  // Points the nose where the shots must go and slides from side to side meanwhile. A helicopter that
  // points its nose down speeds up, so an attack is always a run toward us.
  fight(dt, foe) {
    const { fm, known, skill, stick, gun, rockets, wobble } = this;
    const siege = this.mode === 'siege';
    const at = siege ? this.foeGun.pos : known.pos;
    const vel = siege ? _b.set(0, 0, 0) : _b.copy(known.vel);
    const rocket = siege || (skill.sniper && this.salvoReady() && (gun.overheated || gun.heat > 0.6 || fm.position.distanceTo(at) > 150));
    const far = at.distanceTo(fm.position);

    // Where to point: their way and ours until the shots arrive, and the drop.
    const { launchSpeed, topSpeed, burn } = rockets.kind;
    const pace = rocket ? topSpeed : gun.spec.muzzleSpeed;
    // A rocket starts slowly, so it needs a moment more.
    const t = far / pace + (rocket ? (topSpeed - launchSpeed) ** 2 / (2 * burn * topSpeed) : 0);
    const carry = rocket ? 0.9 : NUMBERS.gunDrift;
    _dir.copy(at).addScaledVector(vel, t).addScaledVector(fm.vel, -t * carry).sub(fm.position);
    _dir.y += 0.5 * (rocket ? ROCKETS.gravity : gun.spec.drop) * t * t;
    _dir.normalize();
    // A hand is never still. The longer it looks at us, the better it aims, so the first burst is a warning.
    const nerves = siege ? 0.25 : 2 - 1.2 * clamp(this.modeAge / 2.5, 0, 1);
    const wide = skill.error * DEG * nerves;
    const drift = 1 - Math.exp(-dt * 1.4);
    this.aimAge = (this.aimAge ?? 0) - dt;
    if (this.aimAge <= 0) {
      this.aimAge = between(0.35, 0.9);
      (this.wander ??= new THREE.Vector3()).set(between(-1, 1), between(-1, 1), between(-1, 1));
    }
    wobble.lerp(this.wander, drift * 2);
    _dir.addScaledVector(wobble, wide * 1.5).normalize();

    const x = _dir.dot(fm.right);
    const y = _dir.dot(fm.up);
    const z = _dir.dot(fm.fwd);
    this.off = Math.acos(clamp(z, -1, 1)) / DEG;
    // Turn along with the target, or the nose always comes a bit late.
    const swing = _a.copy(_dir).sub(this.lastDir).divideScalar(Math.max(dt, 1e-3));
    if (swing.length() > 2) swing.set(0, 0, 0);
    this.lastDir.copy(_dir);
    stick.pitch = clamp((Math.atan2(y, z) * 4.5 + swing.dot(fm.up) * 0.9) / (NUMBERS.pitchRate * DEG), -1, 1);
    stick.yaw = clamp((Math.atan2(x, z) * 4.5 + swing.dot(fm.right) * 0.9) / (NUMBERS.yawRate * DEG), -1, 1);

    // Sideways, changing the side at odd moments and before a wall.
    this.slideAge = (this.slideAge ?? 0) - dt;
    const wall = this.blocked(1.6);
    if (this.slideAge <= 0 || (wall && this.slideAge < 0.7)) {
      this.slideAge = between(0.9, 2.2);
      this.side = -this.side;
    }
    const slide = siege ? 0 : this.side * (skill.speed * 0.4);
    const across = Math.hypot(fm.right.x, fm.right.z) || 1;
    const now = (fm.vel.x * fm.right.x + fm.vel.z * fm.right.z) / across;
    const bank = Math.atan(clamp((slide - now) * 1.6, -26, 26) / (NUMBERS.gravity * NUMBERS.swing));
    stick.roll = clamp(((bank + Math.asin(clamp(fm.right.y, -1, 1))) * 4) / (NUMBERS.rollRate * DEG), -1, 1);
    // A little above us, never down into the street, and never up where the sites on the border fire.
    const height = Math.min(Math.max(at.y + (siege ? 0 : 14), this.world.street + 20), this.world.guards.height - 25) - fm.position.y;
    const rise = clamp((clamp(height, -12, 14) - fm.vel.y) * 2.4, -20, 28);
    this.lift((1 + rise / NUMBERS.gravity) / Math.max(0.45, fm.up.y));

    // Out of here while it still can. It then flies clear before the next attack.
    this.measure();
    if (this.clearFor(_want.set(0, 2, 0), 0.3) <= AHEAD || fm.speed > skill.speed * 1.3) {
      this.enter(gun.heat > 0.5 ? 'hide' : 'hunt');
      this.calm = 0.9;
    }
    // The trigger: short bursts, and it stops before the gun jams.
    const on = this.sees || siege;
    const lined = this.off < (rocket ? 1.6 : 2.6);
    let trigger = false;
    if (!rocket) {
      this.rest -= dt;
      if (this.burst > 0) {
        this.burst -= dt;
        trigger = on && this.off < 5 && gun.heat < 0.93;
        if (this.burst <= 0) this.rest = skill.rest * between(0.7, 1.3);
      } else if (on && lined && this.rest <= 0 && far < BOT.shoot * 1.1) this.burst = skill.burst * between(0.7, 1.4);
    }
    return { trigger, salvo: rocket && on && lined && far > 45 && (siege || far < 330) };
  }
}
