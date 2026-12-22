// All sounds, made in code. No audio files.
//
// Long sounds (engine, wind, gun, other jets) always run and only change in loudness and pitch.
// Sfx.fly sets them every frame from what the jet is doing. Short ones (explosions, hits) are
// started once. Everything outside goes through one filter, which muffles it in the cockpit.
import { GUN } from './weapons.js';

// Loudness of each part, 1 is as designed. ?tune in the address shows a slider for each.
export const MIX = { master: 1, engine: 1, rotor: 1, wind: 1, strain: 1, near: 1, gun: 1, jets: 1, blasts: 1 };

const SOUND = 343; // m/s
const JETS = 4; // other jets we can hear at once
const BLADES = 5; // of both helicopters
const CHOP = 19; // blades passing per second in the recording
const HEAR = 1500; // m, how far
const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const share = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const rand = (a, b) => a + Math.random() * (b - a);

// ---- recordings, drawn sample by sample when the sound starts

function record(ctx, seconds, channels, draw) {
  const buffer = ctx.createBuffer(channels, Math.round(seconds * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < channels; c++) draw(buffer.getChannelData(c), ctx.sampleRate, c);
  return buffer;
}

function normalize(data, peak) {
  let top = 0;
  for (const v of data) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < data.length; i++) data[i] *= peak / top;
}

const noise = (data) => {
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
};

// Noise that gets quieter toward the top, like air and engines. Plain noise sounds like TV static.
function soft(data, rate) {
  noise(data);
  let low = 0;
  const white = data.slice();
  // Twice around, so the end runs into the start without a click.
  for (let i = 0; i < data.length * 2; i++) {
    const k = i % data.length;
    low += (white[k] - low) * (260 * TAU / rate);
    data[k] = low;
  }
  normalize(data, 0.9);
}

// Air breaking away from the wings: low noise that beats unevenly, about a dozen times a second.
function buffet(data, rate) {
  const n = data.length;
  let low = 0;
  let beat = 0;
  let next = 0;
  let target = 0;
  for (let i = 0; i < n; i++) {
    if (i >= next) {
      target = rand(0.25, 1);
      next = i + rate * rand(0.03, 0.07);
    }
    beat += (target - beat) * (60 / rate);
    low += (Math.random() * 2 - 1 - low) * (900 / rate);
    // Fade both ends to silence, so the loop has no click.
    const edge = Math.min(1, i / (rate * 0.05), (n - i) / (rate * 0.05));
    data[i] = low * beat * edge;
  }
  normalize(data, 0.9);
}

// The gun: a loop of single shots at its full rate. They run together into one roar. Six
// barrels, each a little different, give it the rasp that repeats with every turn.
const BARRELS = 6;
function gunfire(data, rate) {
  const n = data.length;
  const gap = rate / GUN.rate;
  const barrels = Array.from({ length: BARRELS }, () => rand(0.72, 1.1));
  for (let k = 0; k < Math.round(n / gap); k++) {
    const at = Math.floor((k + rand(-0.04, 0.04)) * gap + n);
    const size = barrels[k % BARRELS] * rand(0.9, 1.08);
    let low = 0;
    for (let i = 0; i < rate * 0.03; i++) {
      const t = i / rate;
      const white = Math.random() * 2 - 1;
      low += (white - low) * 0.16;
      data[(at + i) % n] += size * (
        white * 0.75 * Math.exp(-t / 0.0011) // crack
        + low * 2.6 * Math.exp(-t / 0.0042) // blast
        + Math.sin(TAU * 95 * t) * 0.3 * Math.exp(-t / 0.008)); // thump
    }
  }
  for (let i = 0; i < n; i++) data[i] = Math.tanh(data[i] * 1.7); // grit
  normalize(data, 0.95);
}

// The rotor: every blade slaps the air as it passes. A low thump and a soft whoosh, over and over.
// Each blade is a little different, so it beats like a machine and not like a tone.
function rotor(data, rate) {
  const n = data.length;
  const air = new Float32Array(n);
  soft(air, rate);
  const gap = rate / CHOP;
  const blades = Array.from({ length: BLADES }, () => rand(0.82, 1.05));
  for (let k = 0; k < Math.round(n / gap); k++) {
    const size = blades[k % BLADES];
    for (let i = 0; i < gap * 1.6; i++) {
      const t = i / rate;
      const at = (Math.floor(k * gap) + i) % n;
      const rise = Math.min(1, t / 0.004);
      data[at] += size * rise * (Math.sin(TAU * (62 * t - 90 * t * t)) * 0.8 * Math.exp(-t / 0.02) + air[at] * 0.9 * Math.exp(-t / 0.016));
    }
  }
  for (let i = 0; i < n; i++) data[i] = Math.tanh(data[i] * 1.3) + air[i] * 0.05;
  normalize(data, 0.9);
}

// One round of the 30 mm gun.
function cannon(data, rate) {
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const white = Math.random() * 2 - 1;
    low += (white - low) * 0.09;
    data[i] = white * 0.6 * Math.exp(-t / 0.002) + low * 3 * Math.exp(-t / 0.022) + Math.sin(TAU * (105 * t - 180 * t * t)) * 0.9 * Math.exp(-t / 0.035);
    data[i] = Math.tanh(data[i] * 1.6) * Math.min(1, (data.length - i) / (rate * 0.02));
  }
  normalize(data, 0.95);
}

function explosion(data, rate) {
  let a = 0;
  let b = 0;
  let c = 0;
  let turn = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const white = Math.random() * 2 - 1;
    a += (white - a) * clamp((90 + 2600 * Math.exp(-t / 0.12)) * TAU / rate, 0, 1); // darker as it grows
    b += (white - b) * (120 * TAU / rate);
    c += (b - c) * (120 * TAU / rate);
    turn += TAU * (30 + 45 * Math.exp(-t / 0.09)) / rate;
    const debris = Math.random() < 14 / rate * Math.exp(-t / 0.7) ? rand(-1, 1) : 0;
    data[i] = white * 0.7 * Math.exp(-t / 0.012) + a * 2.2 * Math.exp(-t / 0.3)
      + Math.sin(turn) * 0.8 * Math.exp(-t / 0.38) + c * 9 * Math.exp(-t / 0.95) * (1 - Math.exp(-t / 0.05)) + debris * 0.35;
    data[i] = Math.tanh(data[i] * 1.3) * Math.min(1, (data.length - i) / (rate * 0.3));
  }
  normalize(data, 0.95);
}

// The echo of open country: no walls close by, a few far slopes, then a long dark tail.
function echo(data, rate) {
  let low = 0;
  const slopes = [0.11, 0.19, 0.31, 0.46, 0.7].map((t) => [t * rand(0.93, 1.07), rand(0.4, 1)]);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    low += (Math.random() * 2 - 1 - low) * clamp((500 + 5000 * Math.exp(-t / 0.35)) * TAU / rate, 0, 1);
    let size = 0.35 * Math.exp(-t / 0.55);
    for (const [at, loud] of slopes) if (t > at) size += loud * Math.exp(-at / 0.5) * Math.exp(-(t - at) / 0.05);
    data[i] = low * size * Math.min(1, t / 0.02);
  }
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.spool = 0; // how fast the engine turns. It lags behind the throttle
    this.jammed = false;
    this.lastHit = -1;
  }

  // Must be called from a click, browsers only allow audio after a user gesture.
  start(context) {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    try {
      this.ctx = context || new AudioContext();
    } catch {
      return;
    }
    const { ctx } = this;
    const limit = ctx.createDynamicsCompressor(); // nothing may clip
    limit.threshold.value = -5;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.08;
    limit.connect(this.gain(0.8, ctx.destination)); // a compressor raises its output a little
    this.master = this.gain(this.enabled ? MIX.master : 0, limit);
    // Keeps loud moments together, and lets the gun push the engine down for a moment.
    const press = ctx.createDynamicsCompressor();
    press.threshold.value = -16;
    press.ratio.value = 5;
    press.attack.value = 0.004;
    press.release.value = 0.2;
    press.connect(this.master);
    this.inside = this.gain(1, press); // heard in the cockpit as it is
    this.view = this.filter('lowpass', 18000, 0.4, press);
    this.outside = this.gain(1, this.view);
    const hills = ctx.createConvolver();
    hills.buffer = record(ctx, 2.4, 2, echo);
    hills.connect(this.view);
    this.echo = this.gain(0.5, hills);

    this.noise = record(ctx, 5, 2, noise);
    this.blasts = [0, 1, 2].map(() => record(ctx, 3.2, 2, explosion));
    const air = record(ctx, 5, 2, soft);
    const flutter = record(ctx, 5, 2, buffet);

    // Our engine: a deep rumble, the roar and the whine of the turbine.
    this.rumble = this.layer(this.noise, 'lowpass', 95, 0.7);
    this.roar = this.layer(air, 'bandpass', 330, 0.45);
    const whine = this.gain(0, this.inside);
    this.whine = { gain: whine, tones: [[1, 'triangle', 0.5], [1.0015, 'triangle', 0.4], [2.31, 'sine', 0.22]].map(([ratio, type, loud]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.connect(this.gain(loud, whine));
      o.start();
      return { ratio, o };
    }) };

    // The air: rushing over the canopy, breaking away in hard pulls, thrown back by the ground.
    this.wind = this.layer(air, 'bandpass', 500, 0.5);
    this.strain = this.layer(flutter, 'lowpass', 420, 0.5, this.inside);
    this.near = this.layer(air, 'bandpass', 420, 0.55);
    this.near.gain.connect(this.echo);

    this.guns = this.layer(record(ctx, 1.2, 2, gunfire), 'lowpass', 9000, 0.3);
    this.guns.gain.connect(this.echo);
    this.kick = this.gain(0, this.inside); // the same shots, felt through the floor
    this.guns.source.connect(this.filter('lowpass', 170, 0.8, this.kick));
    const motor = ctx.createOscillator();
    motor.type = 'sawtooth';
    this.motor = { o: motor, gain: this.gain(0, this.outside) };
    motor.connect(this.filter('bandpass', 1300, 0.6, this.motor.gain));
    motor.start();

    // A helicopter. The loop holds whole turns of the rotor, so its end meets its start.
    const chop = record(ctx, BLADES * 4 / CHOP, 2, rotor);
    this.chop = this.layer(chop, 'lowpass', 500, 0.5);
    this.beat = this.gain(0, this.inside); // the same blades, felt through the seat
    this.chop.source.connect(this.filter('lowpass', 110, 0.7, this.beat));
    this.shot = record(ctx, 0.22, 2, cannon);

    const voices = (count, buffer) => Array.from({ length: count }, () => {
      const pan = ctx.createStereoPanner();
      pan.connect(this.outside);
      return { ...this.layer(buffer, 'lowpass', 3000, 0.4, pan), pan, jet: null, distance: 0 };
    });
    this.voices = voices(JETS, air);
    this.rotors = voices(2, chop);
  }

  // ---- building blocks

  gain(value, to) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  }

  filter(type, frequency, q, to) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  }

  // A recording that plays forever, silent until fly gives it a loudness.
  layer(buffer, type, frequency, q, to = this.outside) {
    const gain = this.gain(0, to);
    const filter = this.filter(type, frequency, q, gain);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    source.start(0, Math.random() * buffer.duration); // so layers from one recording differ
    return { gain, filter, source };
  }

  // Slide a value to its new place. time: seconds for most of the way.
  slide(param, value, time) {
    param.setTargetAtTime(value, this.ctx.currentTime, time);
  }

  // Play a recording once.
  once(buffer, { loud, delay = 0, pitch = 1, type = 'lowpass', from = 18000, to = from, fade = 0, pan = 0, echo = 0, out = this.outside }) {
    const { ctx } = this;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + delay;
    const length = fade || buffer.duration / pitch;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    side.connect(out);
    if (echo) side.connect(this.gain(echo, this.echo));
    const g = this.gain(0, side);
    g.gain.setValueAtTime(loud, t);
    if (fade) g.gain.exponentialRampToValueAtTime(0.001, t + fade);
    const f = this.filter(type, from, 0.5, g);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = pitch;
    src.connect(f);
    src.start(t, fade ? Math.random() * Math.max(0, buffer.duration - fade) : 0);
    src.stop(t + length);
  }

  tone(type, from, to, loud, fade, delay = 0) {
    const { ctx } = this;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime + delay;
    const g = this.gain(0, this.inside);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + fade);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + fade);
    o.connect(g);
    o.start(t);
    o.stop(t + fade);
  }

  // ---- on and off

  pause() {
    if (this.ctx) this.ctx.suspend();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? MIX.master : 0;
  }

  // ---- the long sounds, once per frame

  // fm: our flight model. alive: false after a crash. heavy: the attack jet, with its bigger,
  // slower turbines. cockpit: the first-person view. near: 0 to 1, how close the ground or a
  // wall is. heli: { small } when we fly a helicopter. gun: its firing, spin and overheated. jets: the others in the air. camera: our ears.
  fly(dt, { fm, alive, heavy, heli, cockpit, near, gun, jets, camera }) {
    const { ctx } = this;
    if (!ctx) return;
    const on = alive ? 1 : 0;
    // A helicopter at 400 km/h rushes as loudly as a jet at 1000.
    const pace = fm.kmh * (heli ? 2.5 : 1);
    const fast = pace / 1000;
    const push = !alive ? 0 : heli ? 0.6 : fm.boost ? 1 : fm.throttle > 0 ? 0.8 : fm.throttle < 0 ? 0.22 : 0.55;
    this.spool += (push - this.spool) * (1 - Math.exp(-dt * (push > this.spool ? 2.6 : 1.9)));
    const { spool } = this;

    this.slide(this.view.frequency, cockpit ? 1100 : 18000, 0.05);
    this.slide(this.outside.gain, cockpit ? 0.8 : 1, 0.05);

    // Engine. A fast jet leaves its own noise behind, so the wind takes over from the roar.
    const deep = heavy ? 0.78 : 1;
    const engine = heli ? 0 : MIX.engine * on;
    this.slide(this.rumble.gain.gain, engine * (0.35 + 0.8 * spool), 0.12);
    this.slide(this.roar.gain.gain, engine * (0.06 + 0.27 * spool ** 1.5), 0.12);
    this.slide(this.roar.filter.frequency, (190 + 330 * spool) * deep, 0.15);
    this.slide(this.whine.gain.gain, (heli ? MIX.rotor * on * 0.7 : engine) * (cockpit ? 0.02 : 0.009) * (0.4 + spool), 0.15);
    for (const { o, ratio } of this.whine.tones) this.slide(o.frequency, (900 + 1500 * spool) * ratio * (heavy ? 0.6 : heli ? (heli.small ? 0.95 : 0.7) : 1), 0.12);

    // Rotor. The harder it pushes, the louder and brighter the blades slap.
    const load = heli ? share(fm.thrust, 0, 3) : 0;
    const blades = heli ? MIX.rotor * on : 0;
    this.slide(this.chop.gain.gain, blades * (0.11 + 0.17 * load), 0.08);
    this.slide(this.chop.filter.frequency, 320 + 900 * load + 1.6 * fm.kmh, 0.08);
    this.slide(this.beat.gain, blades * (cockpit ? 0.2 : 0.07) * (0.5 + load), 0.08);
    this.slide(this.chop.source.playbackRate, (heli?.small ? 1.4 : 1) * (0.97 + 0.08 * load), 0.15);

    // Wind grows with the square of the speed, and more when the jet is not pointing where it goes.
    const slip = Math.min(1, fm.drift * 1.2 + Math.abs(fm.angVel.z) * 0.08);
    const brake = fm.throttle < 0 && !fm.boost ? 1 : 0;
    const rush = MIX.wind * on * fast * fast;
    this.slide(this.wind.gain.gain, rush * (0.07 + 0.2 * slip + 0.06 * brake), 0.09);
    this.slide(this.wind.filter.frequency, 260 + 420 * fast - 120 * slip * fast, 0.1);

    // The airframe shakes in a hard pull, close to a stall, and with the brakes out.
    const pull = heli ? share(Math.abs(fm.g), 1.8, 4) * share(fm.kmh, 60, 220) * 0.7 : share(Math.abs(fm.g), 3.5, 10) * share(fm.kmh, 250, 700);
    const shake = Math.max(pull, 1 - fm.lift, fm.drift * 0.8, brake * 0.45 * share(fm.kmh, 300, 900));
    this.slide(this.strain.gain.gain, MIX.strain * on * shake * (cockpit ? 1.2 : 0.85), 0.07);
    this.slide(this.strain.source.playbackRate, 0.8 + 0.5 * fast, 0.1);

    // Ground and walls throw the noise back. Quick, so a pillar gives one hard whoosh.
    this.slide(this.near.gain.gain, MIX.near * on * near ** 1.5 * share(pace, 150, 900) * 0.6, 0.035);
    this.slide(this.near.filter.frequency, 320 + 380 * near * fast, 0.04);

    this.shoot(gun, alive, heavy, cockpit);
    this.listen(dt, jets.filter((j) => !j.heli), camera, this.voices);
    this.listen(dt, jets.filter((j) => j.heli), camera, this.rotors);
  }

  // One roar while the trigger is held, then the echo and the barrels running down.
  shoot({ firing, spin, overheated, spec }, alive, heavy, cockpit) {
    const roar = spec.rate === GUN.rate; // the 30 mm gun has a sound per round, see cannon
    firing = firing && alive && roar;
    if (!roar) spin = 0;
    const loud = MIX.gun * (firing ? 1 : 0);
    const turn = GUN.firstRate + (1 - GUN.firstRate) * spin;
    this.slide(this.guns.gain.gain, loud * 0.5, firing ? 0.004 : 0.014);
    this.slide(this.kick.gain, loud * (cockpit ? 0.45 : 0.15), firing ? 0.004 : 0.02);
    if (firing) {
      this.slide(this.guns.source.playbackRate, turn, 0.01);
      this.slide(this.guns.filter.frequency, heavy ? 5200 : 9000, 0.01);
    }
    this.slide(this.motor.o.frequency, 60 + 560 * spin, 0.03);
    this.slide(this.motor.gain.gain, MIX.gun * (alive ? 1 : 0) * 0.085 * spin, 0.03);
    if (overheated && !this.jammed) this.once(this.noise, { loud: 0.16 * MIX.gun, type: 'highpass', from: 5200, to: 2200, fade: 1.1, out: this.inside });
    this.jammed = overheated;
  }

  // Other jets: louder and brighter when close, to the left or right, and higher in pitch while
  // they come closer than while they leave.
  listen(dt, jets, camera, voices) {
    const ears = camera.matrixWorld.elements;
    const close = [];
    for (const jet of jets) {
      const d = Math.hypot(jet.pos.x - ears[12], jet.pos.y - ears[13], jet.pos.z - ears[14]);
      if (jet.alive && d < HEAR) close.push([d, jet]);
    }
    close.sort((a, b) => a[0] - b[0]).length = Math.min(close.length, voices.length);
    for (const v of voices) {
      if (close.some(([, jet]) => jet === v.jet)) continue;
      v.jet = null;
      this.slide(v.gain.gain, 0, 0.12);
    }
    for (const [d, jet] of close) {
      let v = voices.find((x) => x.jet === jet);
      if (!v) {
        v = voices.find((x) => !x.jet);
        v.jet = jet;
        v.distance = d;
      }
      const leaving = dt > 0 ? clamp((d - v.distance) / dt, -250, 600) : 0; // m/s
      v.distance = d;
      const side = ((jet.pos.x - ears[12]) * ears[0] + (jet.pos.y - ears[13]) * ears[1] + (jet.pos.z - ears[14]) * ears[2]) / Math.max(d, 1);
      this.slide(v.source.playbackRate, clamp(SOUND / (SOUND + leaving), 0.5, 2), 0.06);
      this.slide(v.pan.pan, clamp(side, -1, 1) * 0.85, 0.05);
      this.slide(v.filter.frequency, 250 + 9000 / (1 + (d / 110) ** 1.3), 0.05);
      this.slide(v.gain.gain, MIX.jets * 1.1 / (1 + (d / 75) ** 1.4) * (1 - (d / HEAR) ** 2), 0.05);
    }
  }

  // ---- the short sounds

  // Our round landed. A kill also explodes, at that distance in meters.
  hit(kill, distance = 0) {
    if (!this.ctx) return;
    if (kill) {
      this.tone('square', 900, 700, 0.07, 0.22);
      this.boom(1, distance);
    } else if (this.ctx.currentTime - this.lastHit > 0.065) {
      // The gun lands a hundred rounds a second. One tick for a few of them is enough.
      this.lastHit = this.ctx.currentTime;
      this.tone('square', 1900, 1700, 0.055, 0.045);
    }
  }

  // One short tone per bomb kill, a beat apart so you can count them: a high tick for a soldier,
  // a lower, longer one for a vehicle or drone.
  kills(kinds) {
    kinds.slice(0, 16).forEach((kind, i) => {
      if (kind === 'soldier') this.tone('square', 1500, 1500, 0.05, 0.07, i * 0.09);
      else this.tone('square', 760, 760, 0.075, 0.2, i * 0.09);
    });
  }

  // The rack lets go: a clunk, then air.
  drop() {
    if (!this.ctx) return;
    this.tone('sine', 130, 55, 0.4, 0.12);
    this.once(this.noise, { loud: 0.3, from: 1500, to: 200, fade: 0.35 });
  }

  // One round of the 30 mm gun.
  cannon() {
    if (!this.ctx) return;
    this.once(this.shot, { loud: 0.5 * MIX.gun, pitch: rand(0.94, 1.06), echo: 0.25 });
  }

  // A rocket leaves its pod: a kick, then a rush that moves away.
  rocket() {
    if (!this.ctx) return;
    this.tone('sine', 150, 60, 0.3, 0.1);
    this.once(this.noise, { loud: 0.45, from: 3800, to: 260, fade: 0.55, echo: 0.2 });
  }

  // size: 1 for a jet or a bomb, less for a small one. Far ones are late, dull and quiet.
  boom(size = 1, distance = 0) {
    if (!this.ctx) return;
    const loud = MIX.blasts * size / (1 + (distance / 320) ** 1.5);
    if (loud < 0.02) return;
    this.once(this.blasts[Math.floor(Math.random() * this.blasts.length)], {
      loud, delay: Math.min(1.5, distance / SOUND), pitch: rand(0.82, 1.12) * (1.25 - 0.25 * size),
      from: 400 + 15000 / (1 + distance / 130), echo: 0.35,
    });
  }

  // Something hit our own jet: metal, and a knock through the seat.
  hurt() {
    if (!this.ctx) return;
    this.once(this.noise, { loud: 0.5, type: 'bandpass', from: 3200, to: 900, fade: 0.1, out: this.inside });
    this.tone('triangle', rand(380, 560), 190, 0.22, 0.14);
    this.tone('sine', 120, 45, 0.6, 0.16);
  }
}
