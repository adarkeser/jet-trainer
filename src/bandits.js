// Enemy jets for solo play. They fly with the same flight model as ours, so they bank, pull,
// lose speed and slide like a real player. They have no gun. Their missiles are in missiles.js.
//
// A pilot thinks about twice a second: it tries a couple of dozen stick moves in a short
// simulation of the next seconds, scores where each one ends up, and flies the best. Dodging,
// getting behind us and staying clear of the ground all come from that score.
import * as THREE from 'three';
import { FlightModel, FIGHTER_TUNING, aimInputs } from './flight.js';
import { EnemyJet } from './jet.js';
import { WORLD } from './world.js';

export const BANDITS = {
  count: 4,
  engage: 1, // how many come after us at once, the others patrol
  lull: 9, // s between one giving up our tail and the next coming
  notice: 3200, // m, how far they see us
  health: 100,
  radius: 6, // hitbox, m
  respawn: 9, // s
  ahead: 2.4, // s they look ahead
  tail: 4, // s one stays behind us. Then it flies past and gives us a turn
  calm: 20, // s before it comes after us again
};
// How good they are, picked in the menu.
// turn: their pitch rate, as a share of our fighter's. reaction: s, how late they see what we
// do. think: s between decisions. wary: they dodge when our nose is within this many degrees,
// closer than 1600 m. scared: s they keep dodging after a hit. tricks: rolls and Cobras.
export const LEVELS = {
  easy: { turn: 0.6, reaction: 0.8, think: 0.75, wary: 8, scared: 2, tricks: false },
  medium: { turn: 0.71, reaction: 0.62, think: 0.6, wary: 11, scared: 3.5, tricks: true },
  hard: { turn: 0.81, reaction: 0.48, think: 0.46, wary: 14, scared: 5, tricks: true },
};
const STEP = 0.12; // s per step while looking ahead
const STEPS = Math.round(BANDITS.ahead / STEP);
// Shared by all of them, set by setLevel. They set off a nose-down Cobra by accident while
// braking and aiming down, and hit the ground more often, so only we have it. Their afterburner
// never runs out, so it is a weaker one: ours can always leave them behind.
const TUNING = { ...FIGHTER_TUNING, cobraDown: false, cobraWindow: Infinity, boostSeconds: Infinity, burnerKmh: 1060, maxKmh: 1060, vneKmh: 1320, boostAccel: 55, boostEndAccel: 55, burnerDrag: 0, turnBleedFast: 0 };
const DEG = Math.PI / 180;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Stick moves to choose from. lift: pull toward this side, in degrees around the nose from
// straight up. steer: fly to a point. The rest are the tricks our own jet can do.
const TURNS = [];
for (let lift = 0; lift < 360; lift += 45) {
  for (const power of [2, -1]) TURNS.push({ lift, pull: 1, power });
}
for (const lift of [-80, 80]) TURNS.push({ lift, pull: 0.5, power: 1 });
const STEER = [2, 1, 0, -1].map((power) => ({ steer: true, power }));
const TRICKS = [{ barrel: 1, power: 2 }, { barrel: -1, power: 2 }, { cobra: true, power: -1 }];

// Turns a move into stick inputs for this moment. power: 2 burner, 1 throttle, 0 cruise, -1 brake.
function fly(move, fm, point, out) {
  out.throttle = Math.min(1, move.power);
  out.boost = move.power === 2;
  out.pitch = out.roll = out.yaw = 0;
  if (move.steer) {
    aimInputs(fm, _a.copy(point).sub(fm.position).normalize(), out);
  } else if (move.lift !== undefined) {
    // Roll until our up points to the wanted side, then pull.
    _a.set(0, 1, 0).addScaledVector(fm.fwd, -fm.fwd.y);
    if (_a.lengthSq() < 0.01) _a.copy(fm.up);
    _a.normalize().applyAxisAngle(fm.fwd, move.lift * DEG);
    const off = Math.atan2(_a.dot(fm.right), _a.dot(fm.up));
    out.roll = clamp(off * 2.2, -1, 1);
    out.pitch = move.pull * Math.max(0, Math.cos(off)) ** 2;
  } else if (move.barrel) {
    out.roll = move.barrel;
    out.pitch = 0.8;
  } else if (move.cobra) {
    out.pitch = 1;
  }
  return out;
}

export class Bandit {
  constructor(home, scene, jet) {
    this.home = home;
    this.fm = new FlightModel(TUNING);
    this.plane = scene && jet ? new EnemyJet(scene, jet) : null;
    this.stick = { pitch: 0, roll: 0, yaw: 0, throttle: 0, boost: false };
    this.move = STEER[1];
    this.way = new THREE.Vector3(); // next patrol point
    this.point = new THREE.Vector3(); // where a steer move is heading
    // What the gun, bombs, HUD and radar see.
    this.target = {
      kind: 'jet', pilot: this, pos: this.fm.position, vel: new THREE.Vector3(), radius: BANDITS.radius,
      health: 0, respawn: BANDITS.respawn, timer: 0, alive: false, mesh: this.plane ? this.plane.group : new THREE.Object3D(),
    };
  }

  // Is there a building here, or halfway back to the last step?
  blocked(p, half) {
    const { world } = this.home;
    return world.insideBuilding(p, 14) || world.insideBuilding(_c.copy(p).addScaledVector(this.home.ghost.velDir, -half), 14);
  }

  spawn(player) {
    const r = Math.random;
    const { world } = this.home;
    for (let i = 0; i < 40; i++) {
      _a.set((r() * 2 - 1) * (WORLD.bound - 900), 0, (r() * 2 - 1) * (WORLD.bound - 900));
      if (!player || _b.copy(_a).sub(player.position).setY(0).length() > 2600) break;
    }
    _a.y = clamp(Math.max(world.groundHeight(_a.x, _a.z), 0) + 400 + r() * 300, 500, 1200);
    this.fm.reset(_a, Math.atan2(_a.x, _a.z) + (r() - 0.5)); // roughly toward the middle
    this.nextWay();
    this.mode = 'patrol';
    this.tail = this.calm = this.scared = 0;
    this.health = BANDITS.health;
    this.wait = r() * this.home.level.think;
    this.move = STEER[1];
    this.target.health = BANDITS.health;
    this.target.alive = true;
    this.target.mesh.visible = true;
    this.plane?.reset(this.fm);
  }

  // Patrol from place to place, low enough to find and high enough to fight. Half the time the
  // way leads across our nose, so there is something to chase.
  nextWay(seen) {
    const r = Math.random;
    const { world } = this.home;
    const sites = world.sites || [];
    const site = sites.length && r() < 0.7 ? sites[Math.floor(r() * sites.length)] : null;
    let x = site ? site.x + (r() - 0.5) * 800 : (r() * 2 - 1) * (WORLD.bound - 1200);
    let z = site ? site.z + (r() - 0.5) * 800 : (r() * 2 - 1) * (WORLD.bound - 1200);
    if (seen && r() < 0.5) {
      const edge = WORLD.bound - 900;
      x = clamp(seen.pos.x + seen.dir.x * 1900 + (r() - 0.5) * 1400, -edge, edge);
      z = clamp(seen.pos.z + seen.dir.z * 1900 + (r() - 0.5) * 1400, -edge, edge);
    }
    this.way.set(x, clamp(Math.max(world.groundHeight(x, z), 0) + 350 + r() * 450, 450, 1300), z);
  }

  // Cost of flying this move for the next seconds. Lower is better.
  score(move, seen) {
    const { world, ghost, stick, path, flock } = this.home;
    const fm = ghost.copy(this.fm);
    const fight = this.mode !== 'patrol';
    const evade = this.mode === 'evade';
    let cost = 0;
    for (let i = 0; i < STEPS; i++) {
      if (move.steer) this.aimPoint(fight ? path[i] : null, fm);
      fm.update(STEP, fly(move, fm, this.point, stick));
      const p = fm.position;
      // Look at the ground halfway through the step too, or a sharp ridge slips between steps.
      const half = fm.speed * STEP * 0.5;
      const height = p.y - Math.max(world.groundHeight(p.x, p.z), world.groundHeight(p.x - fm.velDir.x * half, p.z - fm.velDir.z * half), 0);
      if (height < 8 || (height < (world.tallest || 160) && this.blocked(p, half))) return 1e4 - i * 100;
      cost += fight ? 6 * Math.exp(-height / 50) : 9 * Math.exp(-height / 60);
      // Very low is bad but not hopeless, or it would give up and brake instead of climbing out.
      if (height < 50) cost += 50 - height;
      // Between the towers there is no room to turn, so they wait for us above the city.
      const { skyline } = world;
      if (skyline && height < skyline.top) {
        const deep = 1 - smooth((Math.hypot(p.x - skyline.x, p.z - skyline.z) - skyline.r * 0.8) / (skyline.r * 0.5));
        cost += (deep * (skyline.top - height)) / 7;
      }
      if (p.y > 1500) cost += (p.y - 1500) / 40;
      const out = Math.max(Math.abs(p.x), Math.abs(p.z)) - (WORLD.bound - 500);
      if (out > 0) cost += out / 60;
      if (fm.kmh < 420) cost += (420 - fm.kmh) / 110;
      for (const o of flock) {
        if (o !== this && o.target.alive) {
          const d = p.distanceTo(_c.copy(o.fm.position).addScaledVector(o.fm.velDir, o.fm.speed * (i + 1) * STEP));
          if (d < 90) cost += (90 - d) / 15;
        }
      }
      if (!seen) continue;

      const foe = path[i];
      _b.copy(p).sub(foe.pos);
      const d = _b.length() || 1;
      _b.divideScalar(d); // from the player to us
      if (d < 90) cost += (90 - d) / 4;
      if (!fight) continue;
      const offHis = Math.acos(clamp(foe.dir.dot(_b), -1, 1)); // how far off his nose we are
      const offMine = Math.acos(clamp(-fm.fwd.dot(_b), -1, 1)); // how far off our nose he is
      const close = clamp((2300 - d) / 1300, 0, 1);
      cost += (evade ? 7 : 4) * close * Math.exp(-((offHis / (24 * DEG)) ** 2));
      // Behind him, pointing at him, at gun range.
      const behind = clamp((offHis - 70 * DEG) / (80 * DEG), 0, 1);
      cost -= (evade ? 1.5 : 3) * behind * Math.exp(-((offMine / (40 * DEG)) ** 2)) * clamp(1.4 - Math.abs(d - 380) / 700, 0, 1);
      if (!evade) cost += 0.5 * offMine + clamp((d - 450) / 900, 0, 3);
    }
    // Do not end up in a dive there is no way out of.
    const left = fm.position.y - Math.max(world.groundHeight(fm.position.x + fm.velDir.x * fm.speed * 1.5, fm.position.z + fm.velDir.z * fm.speed * 1.5), 0);
    const later = left + fm.velDir.y * fm.speed * 1.5;
    if (later < 60) cost += (60 - later) / 4;
    // Height this jet needs to pull out of the dive it is in. Slow turners need a lot.
    const level = Math.sqrt(Math.max(0, 1 - fm.velDir.y ** 2));
    const need = fm.velDir.y < 0 ? 60 + 1.3 * (1 - level) * fm.speed / (TUNING.pitchRate * DEG) : 0;
    const under = fm.position.y - Math.max(world.groundHeight(fm.position.x, fm.position.z), 0);
    if (under < need) cost += (need - under) / 3;
    if (!fight) {
      _a.copy(this.way).sub(fm.position).normalize();
      cost += 14 * (1 - fm.velDir.dot(_a)) + (move.steer ? 0 : 6) + Math.abs(move.power - (this.calm > 0 ? 2 : 1)) * 2; // overtake on the burner
    }
    return cost;
  }

  // Steer moves go to the patrol point, or just behind the player.
  aimPoint(foe, fm) {
    if (!foe) {
      // Turn level toward the next point, at most 60 degrees at a time. Aiming straight at a
      // point behind would flip the jet over and dive.
      _a.copy(this.way).sub(fm.position);
      const flat = Math.hypot(_a.x, _a.z) || 1;
      const now = Math.atan2(fm.velDir.x, -fm.velDir.z);
      const off = Math.atan2(_a.x, -_a.z) - now;
      const turn = now + clamp(Math.atan2(Math.sin(off), Math.cos(off)), -60 * DEG, 60 * DEG);
      this.point.set(Math.sin(turn), clamp(_a.y / flat, -0.3, 0.4), -Math.cos(turn));
      return this.point.multiplyScalar(1000).add(fm.position);
    }
    const d = fm.position.distanceTo(foe.pos);
    return this.point.copy(foe.pos).addScaledVector(foe.dir, d > 1200 ? foe.speed * 0.8 : -Math.min(260, d * 0.5));
  }

  // Had our tail long enough: overtake on one side and fly on ahead, where we can chase it.
  passBy(seen) {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.tail = 0;
    this.calm = BANDITS.calm;
    this.home.lull = BANDITS.lull;
    this.mode = 'patrol';
    _b.crossVectors(seen.dir, _c.set(0, 1, 0)).normalize();
    this.way.copy(seen.pos).addScaledVector(seen.dir, 2600).addScaledVector(_b, side * 260);
    const edge = WORLD.bound - 900;
    this.way.x = clamp(this.way.x, -edge, edge);
    this.way.z = clamp(this.way.z, -edge, edge);
    this.way.y = clamp(this.way.y, Math.max(this.home.world.groundHeight(this.way.x, this.way.z), 0) + 250, 1300);
  }

  think(seen, engaged) {
    const { fm } = this;
    const { level } = this.home;
    this.mode = 'patrol';
    if (seen) {
      _b.copy(fm.position).sub(seen.pos);
      const d = _b.length() || 1;
      const off = Math.acos(clamp(seen.dir.dot(_b) / d, -1, 1));
      // While it lets us catch up, only a real threat makes it dodge: our nose nearly on it, or a hit.
      const hurt = this.target.health < this.health;
      this.health = this.target.health;
      if (hurt) {
        this.calm = 0;
        this.scared = level.scared;
      }
      if (d < 2300 && this.scared > 0) this.mode = 'evade';
      else if (d < 1600 && off < (this.calm > 0 ? Math.min(9, level.wary) : level.wary) * DEG) this.mode = 'evade';
      else if (engaged) this.mode = 'hunt';
      if (this.mode === 'hunt' && off > 110 * DEG && d < 800) this.tail += level.think;
      if (this.tail > BANDITS.tail) this.passBy(seen);
      this.range = d;
    }
    if (this.mode === 'patrol' && fm.position.distanceTo(this.way) < 600) this.nextWay(seen);
    const moves = level.tricks && this.mode === 'evade' && this.range < 800 ? [...STEER, ...TURNS, ...TRICKS] : [...STEER, ...TURNS];
    // A small bonus for going on as before, so it commits to a move instead of twitching.
    // No braking when slow already: below the best turning speed a jet can hardly pull up.
    const slow = fm.kmh < (this.mode === 'patrol' ? 700 : 500);
    let best = slow && this.move.power < 0 ? Infinity : this.score(this.move, seen);
    if (best < Infinity) best -= Math.abs(best) * 0.08 + 0.4;
    for (const move of moves) {
      if (move === this.move || (slow && move.power < 0) || (move.cobra && fm.kmh < FIGHTER_TUNING.cobraStart)) continue;
      const cost = this.score(move, seen);
      if (cost < best) {
        best = cost;
        this.move = move;
      }
    }
  }

  update(dt, seen, engaged) {
    const { fm, stick, target } = this;
    this.wait -= dt;
    this.calm -= dt;
    this.scared -= dt;
    if (this.wait <= 0) {
      const { world, level } = this.home;
      const low = fm.position.y - Math.max(world.groundHeight(fm.position.x, fm.position.z), 0) < 160;
      this.wait = (low ? Math.min(1, 0.18 / level.think) : 1) * level.think * (0.8 + Math.random() * 0.4); // low down, think faster
      this.think(seen, engaged);
    }
    if (this.move.steer) this.aimPoint(this.mode === 'patrol' ? null : seen, fm);
    // A trick is over once it has done its work.
    if (this.move.cobra && fm.kmh < 480) this.move = TURNS[0];
    fm.update(dt, fly(this.move, fm, this.point, stick));
    target.vel.copy(fm.velDir).multiplyScalar(fm.speed);
    if (this.plane) this.plane.sync(fm, stick);
    else target.mesh.position.copy(fm.position);
  }
}

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export class Bandits {
  // crew: how many there are and how many come after us at once.
  constructor(scene, world, targets, jet, level, crew = BANDITS) {
    this.world = world;
    this.crew = crew;
    this.targets = targets;
    this.setLevel(level);
    this.ghost = new FlightModel(TUNING); // flies the what-ifs
    this.stick = { pitch: 0, roll: 0, yaw: 0, throttle: 0, boost: false };
    this.path = Array.from({ length: STEPS }, () => ({ pos: new THREE.Vector3(), dir: new THREE.Vector3(), speed: 0 }));
    this.history = [];
    this.lull = 4;
    this.flock = Array.from({ length: crew.count }, () => new Bandit(this, scene, jet));
    for (const b of this.flock) {
      b.spawn(null);
      targets.list.push(b.target);
    }
  }

  setLevel(name) {
    this.level = LEVELS[name] || LEVELS.medium;
    TUNING.pitchRate = FIGHTER_TUNING.pitchRate * this.level.turn;
  }

  // Where the player was a moment ago, and where that turn leads over the next seconds.
  watch(dt, player) {
    const { history } = this;
    for (const h of history) h.age += dt;
    if (!player) {
      history.length = 0;
      return null;
    }
    history.push({ age: 0, pos: player.position.clone(), dir: player.fwd.clone(), speed: player.speed });
    while (history.length > 2 && history[1].age >= this.level.reaction + 0.15) history.shift();
    const seen = history.findLast((h) => h.age >= this.level.reaction) || history[0];
    const before = history[0];
    const gap = before.age - seen.age;
    const turn = _a.crossVectors(before.dir, seen.dir);
    const rate = gap > 0.05 ? Math.asin(Math.min(1, turn.length())) / gap : 0;
    if (rate > 0.01) turn.normalize();
    const dir = _b.copy(seen.dir);
    const pos = _c.copy(seen.pos).addScaledVector(dir, seen.speed * seen.age);
    for (const step of this.path) {
      if (rate > 0.01) dir.applyAxisAngle(turn, rate * STEP);
      pos.addScaledVector(dir, seen.speed * STEP);
      step.pos.copy(pos);
      step.dir.copy(dir);
      step.speed = seen.speed;
    }
    return seen;
  }

  // player: our flight model, or null when we are down.
  update(dt, player) {
    const seen = this.watch(dt, player);
    const { world } = this;
    this.lull -= dt;
    const near = seen && this.lull <= 0 ? this.flock.filter((b) => b.target.alive && b.calm <= 0)
      .map((b) => [b.fm.position.distanceTo(seen.pos), b]).filter(([d]) => d < BANDITS.notice)
      .sort((a, b) => a[0] - b[0]).slice(0, this.crew.engage).map(([, b]) => b) : [];
    for (const b of this.flock) {
      const t = b.target;
      if (!t.alive) {
        if (b.flying) b.plane?.hide();
        b.flying = false;
        t.timer -= dt;
        if (t.timer <= 0) b.spawn(player);
        continue;
      }
      b.flying = true;
      b.update(dt, seen, near.includes(b));
      const p = b.fm.position;
      if (p.y - Math.max(world.groundHeight(p.x, p.z), 0) < 2 || world.insideBuilding(p, 3.5)) {
        this.crashes = (this.crashes || 0) + 1;
        this.targets.damage(t, Infinity);
      }
    }
  }
}
