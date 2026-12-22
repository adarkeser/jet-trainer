// Follows a jet through a run of required openings. Miss one and you go back to just before it.
// No drawing or input here.
import * as THREE from 'three';

export class Run {
  // start: where the run begins. gates: in order, each with z (where it stands), open(x, y) and
  // from (where to restart after a miss), or along if you restart at the one before it.
  constructor(start, gates, finishZ) {
    this.start = start;
    this.gates = gates;
    this.finishZ = finishZ;
    this.last = new THREE.Vector3();
    this.restart();
  }

  restart() {
    this.next = 0;
    this.done = false;
    this.begin = true;
    this.fresh = true;
  }

  // The opening to go through next.
  get gate() {
    return this.gates[this.next];
  }

  // Where a crash or a miss puts you: position and heading.
  spawn() {
    if (this.next >= this.gates.length) this.restart();
    while (this.gates[this.next].along) this.next--;
    this.onSpawn?.(this.next);
    this.fresh = true; // the jump to the restart point is not a move through anything
    if (!this.begin) return this.gates[this.next].from;
    this.begin = false;
    return this.start;
  }

  // Call after every move. Returns 'through', 'missed', 'done' or null. The run flies toward -z.
  update(p) {
    const { last, fresh } = this;
    const gate = this.gates[this.next];
    let event = null;
    if (!gate) {
      if (!this.done && p.z < this.finishZ) {
        this.done = true;
        event = 'done';
      }
    } else if (!fresh && last.z > gate.z && p.z <= gate.z) {
      const t = (last.z - gate.z) / (last.z - p.z);
      const open = gate.open(last.x + (p.x - last.x) * t, last.y + (p.y - last.y) * t);
      if (open) this.next++;
      event = open ? 'through' : 'missed';
    }
    last.copy(p);
    this.fresh = false;
    return event;
  }
}
