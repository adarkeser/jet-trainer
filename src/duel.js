// The rules of a duel: two scout helicopters, one city, first to five. Only rules here, no drawing, sound,
// input or network, so it runs in Node. The host of a room (or we, when we practise alone) runs it. The
// friend's computer has a copy that only reads what the host sends (pack and read).
// Pilot 0 is the host, or us. Pilot 1 is the friend, or the practice helicopter.
import * as THREE from 'three';

export const DUEL = {
  wins: 5, // rounds to win the match
  ready: 3, // s on the pad before a round starts
  after: 3.5, // s between a kill and the next round
  reveal: 60, // s into a round, from then on both see each other through walls
  away: 10, // s in the menu or a hidden tab that cost you the round
  health: 100,
  repairs: 2, // what you start a match with, and the most you can have
  repairEvery: 30, // s until one more comes back
  repairTime: 2, // s you must sit on your pad for one
  pad: 14, // m: this close to the middle of the pad counts
};

// The anti-air gun at each base. It only guards its base, so its reach is short.
export const FLAK = {
  health: 150, radius: 6, center: 3.6, // m, the middle of the gun above its roof
  range: 300, // m
  shell: 500, // m/s
  rate: 8, burst: 1.4, pause: 1.1, // rounds per second, s
  damage: 3,
  spread: 0.02, // radians
  react: 0.8, // s between seeing somebody and the first round
  hit: 4, // m, how close a shell must pass
};

const PHASES = ['wait', 'ready', 'fight', 'point', 'over'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Duel {
  constructor() {
    this.reset();
  }

  // Nobody to fight yet.
  reset() {
    this.phase = 'wait';
    this.round = 0;
    this.time = 0; // s in this phase
    this.wins = [0, 0];
    this.health = [DUEL.health, DUEL.health];
    this.repairs = [DUEL.repairs, DUEL.repairs];
    this.next = [0, 0]; // s already waited for the next repair
    this.guns = [FLAK.health, FLAK.health]; // by base, not by pilot
    this.away = [0, 0];
    this.winner = null; // of the last round, and at the end of the match
  }

  // Both are here: a new match.
  start() {
    const { round } = this;
    this.reset();
    this.nextRound(round + 1); // the number never goes back, so late messages of an older round are dropped
  }

  nextRound(number = this.round + 1) {
    this.round = number;
    this.enter('ready');
    this.health = [DUEL.health, DUEL.health];
    this.guns = [FLAK.health, FLAK.health];
    this.away = [0, 0];
    this.winner = null;
  }

  enter(phase) {
    this.phase = phase;
    this.time = 0;
  }

  // Which base is this pilot's. They change places every round.
  baseOf(pilot) {
    return (pilot + this.round + 1) % 2;
  }

  get fighting() { return this.phase === 'fight'; }
  get revealed() { return this.phase === 'fight' && this.time > DUEL.reveal; }

  // here: for both pilots, are they flying (not in the menu)?
  step(dt, here) {
    if (this.phase === 'wait') return;
    // Nobody waits on the pad for somebody who is not there.
    if (this.phase === 'ready' && !(here[0] && here[1])) this.time = 0;
    else this.time += dt;
    for (let i = 0; i < 2; i++) {
      if (this.phase === 'over' || this.repairs[i] >= DUEL.repairs) this.next[i] = 0;
      else if ((this.next[i] += dt) >= DUEL.repairEvery) {
        this.repairs[i]++;
        this.next[i] = 0;
      }
      if (!this.fighting) continue;
      this.away[i] = here[i] ? 0 : this.away[i] + dt;
      if (this.away[i] > DUEL.away) this.lose(i);
    }
    if (this.phase === 'ready' && this.time >= DUEL.ready) this.enter('fight');
    else if (this.phase === 'point' && this.time >= DUEL.after) this.nextRound();
  }

  // A shot, a shell of the gun, or something the pilot flew into.
  hurt(pilot, amount) {
    if (!this.fighting || !(amount > 0)) return;
    this.health[pilot] = Math.max(0, this.health[pilot] - amount);
    if (this.health[pilot] <= 0) this.lose(pilot);
  }

  lose(pilot) {
    if (!this.fighting) return;
    this.health[pilot] = 0;
    this.winner = 1 - pilot;
    this.wins[this.winner]++;
    this.enter(this.wins[this.winner] >= DUEL.wins ? 'over' : 'point');
  }

  // by: the pilot who shoots. Nobody can break the own gun.
  hurtGun(by, amount) {
    const base = this.baseOf(1 - by);
    if (this.fighting && amount > 0) this.guns[base] = Math.max(0, this.guns[base] - amount);
  }

  // This pilot sat on the pad long enough.
  repair(pilot) {
    if (!this.fighting || !this.repairs[pilot] || this.health[pilot] >= DUEL.health) return false;
    this.repairs[pilot]--;
    this.health[pilot] = DUEL.health;
    return true;
  }

  // For the friend's computer.
  pack() {
    const n = (v) => +v.toFixed(2);
    return [PHASES.indexOf(this.phase), this.round, n(this.time), this.winner ?? -1,
      ...this.wins, ...this.health.map(n), ...this.repairs, ...this.next.map(n), ...this.guns.map(n), ...this.away.map(n)];
  }

  static valid(d) {
    return Array.isArray(d) && d.length === 16 && d.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6) && !!PHASES[d[0]] && Number.isInteger(d[1]);
  }

  read(d) {
    this.phase = PHASES[d[0]];
    [, this.round, this.time] = d;
    this.winner = d[3] < 0 ? null : d[3];
    ['wins', 'health', 'repairs', 'next', 'guns', 'away'].forEach((name, i) => { this[name] = [d[4 + i * 2], d[5 + i * 2]]; });
  }
}

const _aim = new THREE.Vector3();
const _way = new THREE.Vector3();
const _gap = new THREE.Vector3();
const _hit = new THREE.Vector3();

// One anti-air gun. Both computers run both guns, but only the one it shoots at counts the hits, on its own
// true position. So nothing about shells goes over the network.
export class Flak {
  constructor(world, base) {
    this.world = world;
    this.pos = base.gun.clone().setY(base.gun.y + FLAK.center);
    this.rest = base.heading;
    this.shells = [];
    this.reset();
  }

  reset() {
    this.shells.length = 0;
    this.yaw = this.rest;
    this.pitch = 0.3;
    this.seen = 0; // s it has watched somebody
    this.look = 0;
    this.burst = FLAK.burst;
    this.cool = 0;
    this.sees = false;
  }

  // foe: { pos, vel } or null when there is nobody to shoot at. alive: the gun still stands.
  // Returns { shots, hits } of this frame.
  update(dt, foe, alive) {
    const out = { shots: 0, hits: 0 };
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.15;
      this.sees = !!foe && alive && foe.pos.distanceTo(this.pos) < FLAK.range && !this.world.buildingHit(this.pos, foe.pos, _hit);
    }
    if (this.sees && foe && alive) {
      this.seen += dt;
      // Where the helicopter will be when a shell gets there.
      const t = foe.pos.distanceTo(this.pos) / FLAK.shell;
      _aim.copy(foe.pos).addScaledVector(foe.vel, t).sub(this.pos).normalize();
      this.yaw = Math.atan2(-_aim.x, -_aim.z);
      this.pitch = clamp(Math.asin(clamp(_aim.y, -1, 1)), -0.3, 1.45);
      if (this.seen > FLAK.react) {
        this.burst -= dt;
        if (this.burst < -FLAK.pause) this.burst = FLAK.burst;
        this.cool -= dt;
        while (this.burst > 0 && this.cool <= 0) {
          this.cool += 1 / FLAK.rate;
          this.fire();
          out.shots++;
        }
        this.cool = Math.max(this.cool, 0);
      }
    } else {
      this.seen = 0;
      this.burst = FLAK.burst;
      this.cool = 0;
    }

    let keep = 0;
    for (const s of this.shells) {
      _gap.copy(s.p);
      s.p.addScaledVector(s.v, dt);
      s.life -= dt;
      if (s.life <= 0 || this.world.buildingHit(_gap, s.p, _hit)) continue;
      if (foe) {
        // The nearest it came in this frame, with the helicopter moving too.
        _way.copy(s.v).sub(foe.vel).multiplyScalar(dt);
        _gap.copy(s.p).sub(foe.pos);
        const u = clamp(_gap.dot(_way) / (_way.lengthSq() || 1), 0, 1);
        if (_gap.addScaledVector(_way, -u).lengthSq() < FLAK.hit ** 2) {
          out.hits++;
          continue;
        }
      }
      this.shells[keep++] = s;
    }
    this.shells.length = keep;
    return out;
  }

  fire() {
    const wide = () => (Math.random() - 0.5) * 2 * FLAK.spread;
    const v = _aim.clone().add(_way.set(wide(), wide(), wide())).normalize();
    this.shells.push({ p: this.pos.clone().addScaledVector(v, 6), v: v.multiplyScalar(FLAK.shell), life: (FLAK.range * 1.2) / FLAK.shell });
  }
}
