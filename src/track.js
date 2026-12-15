import * as THREE from 'three';

// How other pilots' jets are drawn. Times are in seconds.
export const TRACK = {
  interval: 0.05, // how often a pilot sends a position
  maxWait: 0.2, // most extra delay used to cover an uneven network
  guess: 0.25, // how long a jet keeps flying on its last speed when updates stop
  warp: 0.1, // playback runs at most this much faster or slower to change the delay
  settle: 8, // how fast a wrong guess fades out, per second
};
const KEEP = 60; // positions remembered, 3 seconds

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const still = new THREE.Quaternion();

// One pilot's recent positions, each with the time it was true on that pilot's computer.
// The jet is drawn slightly in the past, sliding between two known positions, so uneven
// or lost updates do not show.
export class Track {
  samples = [];
  lags = [];
  time = null; // the pilot's time now on screen
  slip = new THREE.Vector3(); // correction after a wrong guess, fades to nothing
  turn = new THREE.Quaternion();
  pos = new THREE.Vector3();
  rot = new THREE.Quaternion();

  constructor(key) { this.key = key; }

  // The two computers' clocks differ. The lag includes that difference, so it cancels out.
  add(pose, now) {
    const time = pose[10];
    if (this.samples.length && time <= this.samples.at(-1).time) return;
    this.samples.push({
      time,
      pos: new THREE.Vector3().fromArray(pose),
      rot: new THREE.Quaternion().fromArray(pose, 3).normalize(),
      vel: new THREE.Vector3().fromArray(pose, 11),
    });
    this.lags.push(now - time);
    if (this.samples.length > KEEP) {
      this.samples.shift();
      this.lags.shift();
    }
    this.changed = true;
  }

  at(time, pos, rot) {
    const s = this.samples;
    let i = s.length - 1;
    while (i > 0 && s[i].time > time) i--;
    const a = s[i];
    const b = s[i + 1];
    const t = time - a.time;
    if (!b || t < 0) {
      pos.copy(a.pos).addScaledVector(a.vel, Math.max(-TRACK.guess, Math.min(TRACK.guess, t)));
      rot.copy(a.rot);
      return;
    }
    // A curve that matches both positions and both speeds, so turns stay round.
    const h = b.time - a.time;
    const u = t / h;
    const v = 1 - u;
    pos.copy(a.pos).multiplyScalar((1 + 2 * u) * v * v)
      .addScaledVector(a.vel, h * u * v * v)
      .addScaledVector(b.pos, u * u * (3 - 2 * u))
      .addScaledVector(b.vel, -h * u * u * v);
    rot.slerpQuaternions(a.rot, b.rot, u);
  }

  draw(now, position, quaternion) {
    const best = Math.min(...this.lags);
    const worst = Math.min(Math.max(...this.lags), best + TRACK.maxWait);
    const target = now - worst - TRACK.interval;
    const dt = this.time === null ? 0 : Math.max(0, now - this.now);
    this.now = now;
    const off = target - this.time - dt;
    if (this.time === null || dt > 0.5 || Math.abs(off) > 0.5) {
      // First frame, or our own tab was away: start from where the jet is now.
      this.time = target;
      this.slip.set(0, 0, 0);
      this.turn.identity();
    } else {
      // New positions can change where a guessed jet should have been. Keep it where it was
      // drawn and let the difference fade.
      if (this.changed) {
        this.at(this.time, _p, _q);
        this.slip.add(this.pos).sub(_p);
        this.turn.multiply(this.rot).multiply(_q.invert());
      }
      const most = dt * TRACK.warp;
      this.time += dt + Math.max(-most, Math.min(most, off * dt * 2));
    }
    this.changed = false;
    const fade = 1 - Math.exp(-dt * TRACK.settle);
    this.slip.multiplyScalar(1 - fade);
    this.turn.slerp(still, fade);
    this.at(this.time, this.pos, this.rot);
    position.copy(this.pos).add(this.slip);
    quaternion.multiplyQuaternions(this.turn, this.rot);
  }
}
