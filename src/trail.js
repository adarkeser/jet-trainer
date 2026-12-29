// Remembers the way flown on maps full of rock, so a crash puts you back a little before it and not
// at the start. No drawing or input here.
import * as THREE from 'three';

const EVERY = 0.25; // s between two places
const KEEP = 160; // the last 40 s
const BACK = 3; // s before the crash, at least
const AHEAD = 480; // m that should be free in front of the new start
const ENOUGH = 230; // m, less than this is never a new start
const LOOK = 4; // s to look back for AHEAD before taking less
const TURNS = [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5, 0.75, -0.75, 1, -1];
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

export class Trail {
  constructor(world) {
    this.world = world;
    this.clear();
  }

  clear() {
    this.list = [];
    this.wait = 0;
  }

  note(dt, fm) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = EVERY;
    this.list.push({ position: fm.position.clone(), heading: Math.atan2(-fm.velDir.x, -fm.velDir.z) });
    if (this.list.length > KEEP) this.list.shift();
  }

  // m of free air level ahead of a place, at most AHEAD.
  free(position, heading) {
    _d.set(-Math.sin(heading), 0, -Math.cos(heading));
    for (let s = 0; s <= AHEAD; s += 12) {
      _p.copy(position).addScaledVector(_d, s);
      if (this.world.insideBuilding(_p, 11) || _p.y < Math.max(this.world.groundHeight(_p.x, _p.z, _p.y), 0) + 10) return s;
    }
    return AHEAD;
  }

  // A new flight starts level, so look for the last place with free air in front of it, turned a little
  // if needed. Between trees that is rare, so after a while the best place so far is good enough.
  // null: none.
  back() {
    this.list.length = Math.max(0, this.list.length - BACK / EVERY);
    let best = null;
    let most = ENOUGH;
    for (let looked = 0; this.list.length && !(best && looked > LOOK / EVERY); looked++) {
      const at = this.list.pop();
      for (const turn of TURNS) {
        const heading = at.heading + turn;
        const free = this.free(at.position, heading);
        if (free > most) {
          most = free;
          best = { position: at.position, heading };
        }
        if (free >= AHEAD) return best;
      }
    }
    return best;
  }
}
