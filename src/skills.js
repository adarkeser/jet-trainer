// What one aircraft can do that the others cannot, on one key (X). Only rules and numbers here, no
// drawing or sound, so it runs in Node. To give another aircraft a skill, add it to SKILLS by its name
// in roster.js.
//
// Dash: the propeller in the tail throws the helicopter toward its nose, wherever that points. It is a
// push like the rotor's (`shove` in heli-physics.js), so the speed stays until the air takes it.
export const SKILLS = {
  gannet: {
    name: 'Dash',
    kick: 130, // m/s that one dash adds, before the air takes some
    time: 0.8, // s it lasts. Strongest at the start, then it fades
    wait: 6, // s from the end of a dash until the next one
  },
};

export class Skill {
  constructor() {
    this.set(null);
  }

  // The aircraft changed.
  set(id) {
    this.spec = Object.hasOwn(SKILLS, id ?? '') ? SKILLS[id] : null;
    this.reset();
  }

  reset() {
    this.age = Infinity; // s since it was used
  }

  get active() {
    return !!this.spec && this.age < this.spec.time;
  }

  // How hard it works right now, 0 to 1.
  get power() {
    return this.active ? 1 - this.age / this.spec.time : 0;
  }

  // s until it can be used again.
  get left() {
    return this.spec ? Math.max(0, this.spec.time + this.spec.wait - this.age) : 0;
  }

  // True when it starts. Not on the ground: that fast along the ground is a crash.
  use(fm) {
    if (!this.spec || this.left > 0 || fm.landed) return false;
    this.age = 0;
    return true;
  }

  // Moves on by one frame and returns the push along the nose for it, in m/s2. It is the average over
  // the frame, so a dash is the same at any frame rate.
  update(dt) {
    if (!this.spec || !(dt > 0)) return 0;
    const { kick, time } = this.spec;
    const done = (age) => {
      const t = Math.min(1, age / time);
      return kick * t * (2 - t);
    };
    const before = this.age;
    this.age += dt;
    return before < time ? (done(this.age) - done(before)) / dt : 0;
  }
}
