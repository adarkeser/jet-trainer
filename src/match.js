// The lane game: two bases, one road, tanks that push along it and AA guns that hold it.
//
// Rules only. Nothing here draws, plays sound or reads the keyboard, so it can run without a
// screen: in a test, or later on the computer that hosts a 4v4. match-view.js draws it. Every
// pilot, ours too, flies on their own and only reports where they are (report) and what they hit
// (damage). The match always moves in steps of RULES.step, whatever the frame rate.
import * as THREE from 'three';
import { Bandit, Bandits, LEVELS } from './bandits.js';
import { BOMBS } from './bombs.js';
import { planRoad } from './road.js';

// Team 0 is ours, team 1 the enemy.
export const RULES = {
  step: 1 / 60, // s
  length: 12 * 60, // s. When time is up, the team that pushed farther wins
  arrive: 0.1, // share of a base one tank destroys when it gets there
  posts: [0.17, 0.34], // where a team's AA posts stand, as a share of the road from its base
  gunsPerPost: 3,
  wave: 32, // s between waves
  tanksPerWave: 4,
  tanksWhenOpen: 2, // once all of a team's posts are gone, so a won road leads to a won match
  respawn: 12, // s a shot down bot stays away
  wait: 4, // s before our own pilot may fly again
};
export const TANK = {
  health: 150, radius: 8, center: 3.2, speed: 18, gap: 20, // m between tanks in a column
  range: 300, stop: 130, // m: they shoot from the first and halt at the second, so a whole column gets to fight
  reload: 2.4, damage: 34, gunDamage: 7, // what a shell does to a tank and to an AA gun
};
export const AA = {
  health: 240, radius: 7, center: 3.6,
  range: 1500, // m, against aircraft
  shell: 850, // m/s
  rate: 7, // rounds per second in a burst
  burst: 1.6, pause: 1.3, // s
  spread: 0.013, // radians. A straight flight gets hit, a turning one mostly does not
  damage: 4,
  tankRange: 330, tankReload: 1.5, tankDamage: 26,
};
export const PILOT = {
  health: 100, radius: 5,
  mend: 6, mendAfter: 6, // health per second, once nothing has hit it for this many seconds
  armor: { heli: 2.2, scout: 1.5 }, // helicopters are slow and low, so a hit costs them this many times less
};
// Enemy fighters shoot when their nose is on you. aim: radians. The rest is per menu level.
const HUNTER = { range: 850, aim: 0.05, rate: 9, shell: 1000, spread: 0.008, damage: { easy: 3, medium: 4, hard: 5 } };
// height: m above the target. runUp: m of straight flight before the drop. miss: m/s of error on
// the bomb's speed, about five times that in metres on the ground.
const RAIDER = { height: 300, bombs: 2, reload: 14, runUp: 2100, miss: 2.5 };

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const spread = (v, amount) => {
  v.x += (Math.random() + Math.random() - 1) * amount * 1.4;
  v.y += (Math.random() + Math.random() - 1) * amount * 1.4;
  v.z += (Math.random() + Math.random() - 1) * amount * 1.4;
  return v.normalize();
};

// Where to aim so a shell of this speed meets something moving at vel. Returns the flight time.
function lead(from, pos, vel, speed, out) {
  let t = 0;
  for (let i = 0; i < 4; i++) {
    out.copy(pos).addScaledVector(vel, t);
    t = out.distanceTo(from) / speed;
  }
  return t;
}

// A bot attack pilot. It flies like the enemy jets, but from its own base to the next target on
// the road and back, and drops bombs instead of hunting.
class Raider extends Bandit {
  spawn() {
    super.spawn(null);
    const { match, team } = this.home;
    const at = team ? match.length - 200 : 200;
    match.place(at, _a);
    _a.y += 450;
    match.place(team ? at - 400 : at + 400, _b);
    this.fm.reset(_a, Math.atan2(_a.x - _b.x, _a.z - _b.z));
    this.calm = Infinity; // never one of those who chase
    this.prey = null;
    this.running = false;
    this.load = RAIDER.bombs;
    this.reload = 0;
    this.nextWay();
  }

  // Pick a target, then fly out to where the run at it starts.
  nextWay() {
    const { match, team } = this.home;
    if (!match) return;
    // Bandit calls this near a way point, which for us is the start of the run.
    if (this.prey?.alive && this.load > 0 && !this.running) {
      this.running = true;
      return;
    }
    this.running = false;
    this.prey = this.load > 0 ? match.nextTarget(team) : null;
    if (this.prey) {
      // Come in from our own side, a bit across the road.
      match.place(match.roadSpot(this.prey) + (team ? RAIDER.runUp : -RAIDER.runUp), this.way);
      this.way.x += (Math.random() - 0.5) * 700;
      this.way.z += (Math.random() - 0.5) * 700;
      _a.copy(this.way).sub(this.prey.pos).setY(0);
      this.way.copy(this.prey.pos).add(_a.setLength(Math.max(_a.length(), RAIDER.runUp * 0.75)));
      this.way.y = this.prey.pos.y;
    } else {
      // Away from the guns, over our own half, until the bombs are back.
      match.place(match.length * (team ? 1 - Math.random() * 0.12 : Math.random() * 0.12), this.way);
      this.way.x += (Math.random() - 0.5) * 900;
      this.way.z += (Math.random() - 0.5) * 900;
    }
    this.climb();
  }

  climb() {
    const { groundHeight } = this.home.match.world;
    this.way.y = Math.max(this.way.y, groundHeight(this.way.x, this.way.z), 0) + RAIDER.height;
  }

  update(dt) {
    const { match, team } = this.home;
    this.reload -= dt;
    if (this.load === 0 && this.reload <= 0) {
      this.load = RAIDER.bombs;
      this.nextWay();
    }
    if (this.load > 0 && !this.prey?.alive) this.nextWay();
    if (this.running) {
      this.way.copy(this.prey.pos);
      this.climb();
    }
    super.update(dt, null, false);
    if (!this.running) return;
    // Let go when the bomb would land on it, where it will be by then.
    const { fm, prey } = this;
    const g = 9.81 * BOMBS.gravity;
    const fall = fm.velDir.y * fm.speed - BOMBS.push;
    const t = (fall + Math.sqrt(Math.max(0, fall * fall + 2 * g * (fm.position.y - prey.pos.y)))) / g;
    _a.copy(fm.velDir).multiplyScalar(fm.speed * t).add(fm.position).sub(prey.pos).addScaledVector(prey.vel, -t);
    const side = Math.abs(_a.x * fm.velDir.z - _a.z * fm.velDir.x);
    const past = _a.x * fm.velDir.x + _a.z * fm.velDir.z;
    if (Math.abs(past) < 15 && side < 40) {
      for (let i = 0; i < this.load; i++) match.drop(fm, team, i * 0.12);
      this.load = 0;
      this.reload = RAIDER.reload;
    } else if (past < 60) return;
    // Bombs away, or flown past it: around again.
    this.prey = null;
    this.nextWay();
  }
}

export class Match {
  constructor(world, { level = 'medium', raiders = [1, 2], hunters = 1 } = {}) {
    this.world = world;
    this.level = LEVELS[level] ? level : 'medium';
    this.road = planRoad(world);
    this.length = this.road.length;
    this.crews = { raiders, hunters };
    this.reset();
  }

  reset() {
    this.time = 0;
    this.left = 0; // time not yet played, shorter than one step
    this.serial = 0;
    this.over = null; // { winner: 0, 1 or null } once it ends
    this.events = [];
    this.units = [];
    this.shells = [];
    this.bombs = [];
    this.base = [1, 1];
    this.front = [0, 0]; // farthest each team's tanks have been, as a share of the road
    this.pilots = [];
    this.nextWave = 3;
    this.player = this.pilot(0, null);
    this.player.alive = false;

    for (const team of [0, 1]) {
      RULES.posts.forEach((share, post) => {
        for (let i = 0; i < RULES.gunsPerPost; i++) this.units.push(this.gun(team, post, share, i));
      });
    }
    this.home = [0, 1].map((team) => {
      // Bandits brings the flying: a shared simulator for look-aheads, and crash checks.
      const crew = { count: team ? this.crews.hunters : 0, engage: 1 };
      const squad = new Bandits(null, this.world, { list: [], damage: (t) => this.down(t.pilot.entry) }, null, this.level, crew);
      squad.match = this;
      squad.team = team;
      for (let i = 0; i < this.crews.raiders[team]; i++) {
        const raider = new Raider(squad, null, null);
        raider.spawn();
        squad.flock.push(raider);
      }
      for (const bot of squad.flock) bot.entry = this.pilot(team, bot);
      return squad;
    });
  }

  // ---- making things

  pilot(team, bot) {
    const p = {
      id: ++this.serial, kind: 'jet', team, bot, alive: true, health: PILOT.health, radius: PILOT.radius, calm: 9, timer: 0, cool: 0,
      pos: bot ? bot.fm.position : new THREE.Vector3(),
      vel: new THREE.Vector3(),
      quat: bot ? bot.fm.quaternion : new THREE.Quaternion(),
      fwd: bot ? bot.fm.fwd : new THREE.Vector3(0, 0, -1),
    };
    p.lastPos = p.pos.clone(); // one step ago, for drawing in between
    p.lastQuat = p.quat.clone();
    this.pilots.push(p);
    return p;
  }

  gun(team, post, share, i) {
    const s = this.length * (team ? 1 - share : share);
    const pos = new THREE.Vector3();
    // Beside the road, on the flattest spot around, clear of buildings.
    let best = Infinity;
    const dir = this.road.direction(s, new THREE.Vector3());
    for (let along = -30; along <= 30; along += 10) {
      for (let side = 18; side <= 58; side += 8) {
        const x = along + (i - 1) * 45;
        const w = side * (i % 2 ? -1 : 1);
        this.place(s, _a);
        _a.x += dir.x * x - dir.z * w;
        _a.z += dir.z * x + dir.x * w;
        const h = this.world.groundHeight(_a.x, _a.z);
        if (h < 4 || this.world.insideBuilding(_b.set(_a.x, h + 3, _a.z), 9)) continue;
        const cost = this.world.slopeAt(_a.x, _a.z) + side / 400;
        if (cost < best) {
          best = cost;
          pos.set(_a.x, h, _a.z);
        }
      }
    }
    return {
      id: ++this.serial, kind: 'aa', team, post, s, alive: true, health: AA.health, radius: AA.radius,
      ground: pos.y, pos: pos.setY(pos.y + AA.center), vel: new THREE.Vector3(), yaw: 0, pitch: 0.3,
      cool: Math.random(), burst: 0, foe: null, look: Math.random() * 0.4, tankCool: 0,
    };
  }

  wave() {
    for (const team of [0, 1]) {
      const open = !this.units.some((u) => u.kind === 'aa' && u.alive && u.team === team);
      for (let i = 0; i < (open ? RULES.tanksWhenOpen : RULES.tanksPerWave); i++) {
        const t = {
          id: ++this.serial, kind: 'tank', team, alive: true, health: TANK.health, radius: TANK.radius,
          gone: -i * TANK.gap, // m driven from its own base. Below zero it has not left yet
          pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, turret: 0, cool: Math.random() * TANK.reload, foe: null,
        };
        this.drive(t);
        this.units.push(t);
      }
    }
  }

  // ---- the road

  // A point on the ground, s metres along the road from our base.
  place(s, out) {
    return this.road.at(clamp(s, 0, this.length), out);
  }

  roadSpot(unit) {
    return unit.kind === 'aa' ? unit.s : unit.team ? this.length - unit.gone : unit.gone;
  }

  drive(t) {
    const s = this.roadSpot(t);
    this.place(s, t.pos);
    const way = this.road.direction(clamp(s, 0, this.length), _c).multiplyScalar(t.team ? -1 : 1);
    t.heading = Math.atan2(-way.x, -way.z);
    t.ground = t.pos.y;
    // Keep to the right, so columns pass each other's wrecks and tracks.
    t.pos.x -= way.z * 5;
    t.pos.z += way.x * 5;
    t.ground = Math.max(this.world.groundHeight(t.pos.x, t.pos.z), 0);
    t.pos.y = t.ground + TANK.center;
  }

  // What a team's bombers go for: enemy tanks past the middle first, then in turn the leading
  // tanks and the gun post that blocks our own.
  nextTarget(team) {
    const foes = this.units.filter((u) => u.alive && u.team !== team);
    const tanks = foes.filter((u) => u.kind === 'tank' && u.gone > 400).sort((a, b) => b.gone - a.gone);
    const guns = foes.filter((u) => u.kind === 'aa');
    const outer = Math.max(...guns.map((u) => u.post));
    const post = guns.filter((u) => u.post === outer);
    if (tanks.length && (!post.length || tanks[0].gone > this.length * 0.58 || Math.random() < 0.5)) return tanks[Math.min(1, tanks.length - 1)];
    return post[Math.floor(Math.random() * post.length)] || null;
  }

  // ---- what pilots report

  // Where our own jet is, or null while it is down.
  report(fm) {
    const p = this.player;
    if (!fm) {
      if (p.alive) this.down(p);
      return;
    }
    if (!p.alive) {
      p.alive = true;
      p.health = PILOT.health;
      p.calm = 9;
    }
    p.pos.copy(fm.position);
    p.fwd.copy(fm.fwd);
    p.quat.copy(fm.quaternion);
    p.vel.copy(fm.velDir).multiplyScalar(fm.speed);
    p.speed = fm.speed;
    p.armor = PILOT.armor[fm.type] || 1;
  }

  // Returns true when this destroys it.
  damage(unit, amount) {
    if (!unit.alive || this.over) return false;
    unit.health -= amount / (unit.armor || 1);
    unit.calm = 0;
    if (unit.bot) unit.bot.target.health = unit.health; // so it knows it was hit, and dodges
    if (unit === this.player) this.events.push({ type: 'hurt', amount });
    if (unit.health > 0) return false;
    this.down(unit);
    return true;
  }

  down(unit) {
    if (!unit?.alive) return;
    unit.alive = false;
    unit.health = 0;
    unit.timer = RULES.respawn;
    if (unit.bot) Object.assign(unit.bot.target, { alive: false, timer: RULES.respawn }); // Bandits brings it back
    this.events.push({ type: 'down', unit, pos: unit.pos.clone() });
    if (unit.kind === 'aa' && !this.units.some((u) => u.alive && u.kind === 'aa' && u.team === unit.team && u.post === unit.post)) {
      this.events.push({ type: 'post', team: unit.team });
    }
  }

  drop(fm, team, delay = 0) {
    const p = fm.position.clone().addScaledVector(fm.velDir, fm.speed * delay);
    const v = fm.velDir.clone().multiplyScalar(fm.speed).addScaledVector(UP, -BOMBS.push);
    v.x += (Math.random() * 2 - 1) * RAIDER.miss;
    v.z += (Math.random() * 2 - 1) * RAIDER.miss;
    this.bombs.push({ id: ++this.serial, team, p, v });
  }

  shoot(from, dir, speed, unit, damage, life) {
    this.shells.push({ p: from.clone(), v: dir.clone().multiplyScalar(speed), team: unit.team, damage, life });
  }

  // ---- time

  // Plays this much time in whole steps. Returns how far into the next step we are, 0 to 1.
  advance(dt) {
    this.left += dt;
    while (this.left >= RULES.step) {
      this.left -= RULES.step;
      if (!this.over) this.step(RULES.step);
    }
    return this.left / RULES.step;
  }

  // What happened since the last call, for sound and pictures.
  takeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  step(dt) {
    this.time += dt;
    this.nextWave -= dt;
    if (this.nextWave <= 0) {
      this.nextWave += RULES.wave;
      this.wave();
    }
    this.stepPilots(dt);
    this.stepTanks(dt);
    this.stepGuns(dt);
    this.stepShells(dt);
    this.stepBombs(dt);
    this.units = this.units.filter((u) => u.alive || u.kind === 'aa');
    this.judge();
  }

  stepPilots(dt) {
    const { player } = this;
    for (const p of this.pilots) {
      p.calm += dt;
      p.timer -= dt;
      if (p.alive && p.calm > PILOT.mendAfter) {
        p.health = Math.min(PILOT.health, p.health + PILOT.mend * dt);
        if (p.bot) p.bot.target.health = p.bot.health = p.health;
      }
    }
    // The hunters are after us, the raiders do not care.
    this.seen ??= { position: player.pos, fwd: player.fwd, speed: 0 };
    this.seen.position = player.pos;
    this.seen.fwd = player.fwd;
    this.seen.speed = player.speed;
    for (const p of this.pilots) {
      p.lastPos.copy(p.pos);
      p.lastQuat.copy(p.quat);
    }
    for (const squad of this.home) {
      squad.update(dt, squad.team && player.alive ? this.seen : null);
      for (const bot of squad.flock) {
        const p = bot.entry;
        // Bandits decides when a shot down jet is back.
        if (!p.alive && bot.target.alive) {
          p.alive = true;
          p.health = PILOT.health;
          p.calm = 9;
          p.lastPos.copy(p.pos);
          p.lastQuat.copy(p.quat);
          p.back = true; // the view must not slide it across the map
        }
        p.vel.copy(bot.target.vel);
        if (p.alive && squad.team && !(bot instanceof Raider)) this.hunt(p, dt);
      }
    }
  }

  // An enemy fighter with its nose on us opens fire.
  hunt(p, dt) {
    p.cool -= dt;
    const { player } = this;
    if (!player.alive || p.pos.distanceTo(player.pos) > HUNTER.range) return;
    // Shells also carry the jet's own speed.
    const speed = HUNTER.shell + p.vel.length();
    lead(p.pos, player.pos, player.vel, speed, _a);
    _a.sub(p.pos).normalize();
    if (_a.angleTo(p.fwd) > HUNTER.aim || p.cool > 0) return;
    p.cool = 1 / HUNTER.rate;
    this.shoot(_b.copy(p.fwd).multiplyScalar(9).add(p.pos), spread(_a, HUNTER.spread), speed, p, HUNTER.damage[this.level], HUNTER.range * 1.3 / speed);
  }

  stepTanks(dt) {
    const tanks = this.units.filter((u) => u.kind === 'tank');
    const guns = this.units.filter((u) => u.kind === 'aa' && u.alive);
    for (const t of tanks) {
      t.vel.set(0, 0, 0);
      if (!t.alive) continue;
      // The nearest enemy on the road, tanks before guns.
      const s = this.roadSpot(t);
      t.foe = null;
      let near = TANK.range;
      for (const o of tanks) {
        const d = o.team !== t.team && o.alive ? Math.abs(this.roadSpot(o) - s) : Infinity;
        if (d < near && o.gone > 0) {
          near = d;
          t.foe = o;
        }
      }
      let held = near < TANK.stop;
      for (const g of guns) {
        const d = g.team !== t.team ? Math.abs(g.s - s) : Infinity;
        if (d >= TANK.range) continue;
        if (d < TANK.stop) held = true;
        if (!t.foe) t.foe = g;
      }
      // Leave room behind the tank in front.
      const blocked = tanks.some((o) => o !== t && o.team === t.team && o.alive && o.gone > t.gone && o.gone - t.gone < TANK.gap - 1);
      if (!held && !blocked) {
        t.gone += TANK.speed * dt;
        this.drive(t);
        t.vel.set(-Math.sin(t.heading), 0, -Math.cos(t.heading)).multiplyScalar(TANK.speed);
        if (t.gone > 0) this.front[t.team] = Math.max(this.front[t.team], t.gone / this.length);
        if (t.gone >= this.length) {
          this.base[1 - t.team] = Math.max(0, this.base[1 - t.team] - RULES.arrive);
          t.alive = false;
          this.events.push({ type: 'arrive', team: t.team, pos: t.pos.clone() });
          continue;
        }
      }
      t.cool -= dt;
      if (t.foe && t.gone > 0) {
        t.turret = Math.atan2(-(t.foe.pos.x - t.pos.x), -(t.foe.pos.z - t.pos.z)) - t.heading;
        if (t.cool <= 0) {
          t.cool = TANK.reload * (0.8 + Math.random() * 0.4);
          this.events.push({ type: 'shot', team: t.team, from: t.pos.clone(), to: t.foe.pos.clone() });
          this.damage(t.foe, t.foe.kind === 'aa' ? TANK.gunDamage : TANK.damage);
        }
      } else t.turret *= 1 - dt;
    }
  }

  // Can this gun see the point, or is there a hill between?
  clear(from, to) {
    for (let i = 1; i < 14; i++) {
      _c.lerpVectors(from, to, i / 14);
      if (this.world.groundHeight(_c.x, _c.z) > _c.y) return false;
    }
    return true;
  }

  stepGuns(dt) {
    for (const g of this.units) {
      if (g.kind !== 'aa' || !g.alive) continue;
      g.look -= dt;
      if (g.look <= 0) {
        g.look = 0.4;
        g.foe = null;
        let near = AA.range;
        for (const p of this.pilots) {
          const d = p.team !== g.team && p.alive ? p.pos.distanceTo(g.pos) : Infinity;
          if (d < near && this.clear(g.pos, p.pos)) {
            near = d;
            g.foe = p;
          }
        }
      }
      // Tanks in reach get shells between the bursts at aircraft.
      g.tankCool -= dt;
      if (g.tankCool <= 0) {
        const tank = this.units.find((u) => u.kind === 'tank' && u.alive && u.team !== g.team && u.gone > 0 && Math.abs(this.roadSpot(u) - g.s) < AA.tankRange);
        if (tank) {
          g.tankCool = AA.tankReload * (0.8 + Math.random() * 0.4);
          this.events.push({ type: 'shot', team: g.team, from: g.pos.clone(), to: tank.pos.clone() });
          this.damage(tank, AA.tankDamage);
          if (!g.foe) this.point(g, _a.copy(tank.pos).sub(g.pos).normalize());
        }
      }
      if (!g.foe?.alive) continue;
      lead(g.pos, g.foe.pos, g.foe.vel, AA.shell, _a);
      _a.sub(g.pos).normalize();
      this.point(g, _a);
      g.burst -= dt;
      if (g.burst < -AA.pause) g.burst = AA.burst * (0.8 + Math.random() * 0.4);
      g.cool -= dt;
      if (g.burst > 0 && g.cool <= 0 && _a.y > -0.1) {
        g.cool = 1 / AA.rate;
        this.shoot(_b.copy(_a).multiplyScalar(7).add(g.pos), spread(_a, AA.spread), AA.shell, g, AA.damage, AA.range * 1.15 / AA.shell);
      }
    }
  }

  point(g, dir) {
    g.yaw = Math.atan2(-dir.x, -dir.z);
    g.pitch = clamp(Math.asin(clamp(dir.y, -1, 1)), 0, 1.4);
  }

  stepShells(dt) {
    let keep = 0;
    for (const b of this.shells) {
      _a.copy(b.p);
      b.p.addScaledVector(b.v, dt);
      b.life -= dt;
      if (b.life <= 0) continue;
      let hit = false;
      for (const p of this.pilots) {
        if (!p.alive || p.team === b.team) continue;
        // The nearest the shell came to it in this step, with the jet moving too.
        _b.copy(b.v).sub(p.vel).multiplyScalar(dt);
        _c.copy(b.p).sub(p.pos);
        const u = clamp(_c.dot(_b) / (_b.lengthSq() || 1), 0, 1);
        if (_c.addScaledVector(_b, -u).lengthSq() < p.radius * p.radius) {
          this.damage(p, b.damage);
          hit = true;
          break;
        }
      }
      if (!hit) this.shells[keep++] = b;
    }
    this.shells.length = keep;
  }

  stepBombs(dt) {
    const g = 9.81 * BOMBS.gravity;
    let keep = 0;
    for (const b of this.bombs) {
      b.v.y -= g * dt;
      b.p.addScaledVector(b.v, dt);
      const ground = Math.max(this.world.groundHeight(b.p.x, b.p.z), 0);
      if (b.p.y > ground + 2) {
        this.bombs[keep++] = b;
        continue;
      }
      b.p.y = ground;
      this.events.push({ type: 'blast', pos: b.p.clone() });
      for (const u of this.units) {
        const d = u.alive && u.team !== b.team ? u.pos.distanceTo(b.p) : Infinity;
        if (d < BOMBS.radius) this.damage(u, BOMBS.damage * (1 - d / BOMBS.radius) ** 0.6);
      }
    }
    this.bombs.length = keep;
  }

  judge() {
    if (this.over) return;
    const [ours, theirs] = this.base;
    if (ours > 0.001 && theirs > 0.001 && this.time < RULES.length) return;
    let winner = ours <= 0.001 ? 1 : theirs <= 0.001 ? 0 : null;
    if (winner === null) {
      // Time is up: the more damaged base loses, then the shorter push.
      const lead = (1 - theirs + this.front[0]) - (1 - ours + this.front[1]);
      winner = Math.abs(lead) < 0.01 ? null : lead > 0 ? 0 : 1;
    }
    this.over = { winner };
    this.events.push({ type: 'over', winner });
  }
}
