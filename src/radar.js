// Round radar in the corner, after BF6's: our jet in the middle, whatever we look at on top.
import * as THREE from 'three';
import { WORLD } from './world.js';

export const RADAR = {
  range: 3000, // m from the middle to the edge, one ring per kilometre (the gun reaches about 2)
  sweep: 2.8, // seconds per turn of the sweep
  turn: 7, // fastest it may rotate, rad/s. Only a flip over the top gets this fast
};

const BACK = 'rgba(15, 23, 25, 0.66)';
const LINE = 'rgba(178, 203, 180, 0.34)';
const SWEEP = '142, 178, 128';
const OWN = '#f4fbf2';
const OTHER = '#ff5d4d';
const MAP = 256; // pixels across the whole island

// A jet from above, nose up, right half only. Mirrored when drawn.
const JET = [[0, -8], [1.4, -3], [7, 2.6], [7, 4.2], [1.7, 3.2], [1.6, 5], [3.8, 7], [3.8, 8], [0, 7]];

const _f = new THREE.Vector3();
const _u = new THREE.Vector3();

// Compass heading in radians, 0 is north (-Z), clockwise.
const headingOf = (v) => Math.atan2(v.x, -v.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// The island seen from above, dim and lit from one side. Drawn once, then only rotated.
function drawMap(groundHeight) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAP;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(MAP, MAP);
  const step = WORLD.size / MAP;
  for (let j = 0; j < MAP; j++) {
    for (let i = 0; i < MAP; i++) {
      const x = (i + 0.5) * step - WORLD.size / 2;
      const z = (j + 0.5) * step - WORLD.size / 2;
      const h = groundHeight(x, z);
      if (h <= 0) continue; // the sea stays see-through
      const slope = (groundHeight(x + step, z + step) - groundHeight(x - step, z - step)) / step;
      const light = Math.max(0, Math.min(1, 0.45 + slope * 0.45));
      image.data.set([66 + light * 48, 84 + light * 52, 76 + light * 42, 84], (j * MAP + i) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export class Radar {
  heading = null;

  // Where the camera looks, level with the ground. Its up vector keeps this steady when it
  // looks almost straight up or down.
  follow(camera, dt) {
    const e = camera.matrixWorld.elements;
    _f.set(-e[8], -e[9], -e[10]);
    _u.set(e[4], e[5], e[6]);
    const want = headingOf(_f.addScaledVector(_u, -_f.y));
    if (this.heading === null) this.heading = want;
    const most = RADAR.turn * dt;
    this.heading = wrap(this.heading + Math.max(-most, Math.min(most, wrap(want - this.heading))));
  }

  jet(ctx, x, y, angle, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);
    ctx.beginPath();
    JET.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    for (let i = JET.length - 2; i > 0; i--) ctx.lineTo(-JET[i][0], JET[i][1]);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  // x, y: the middle on screen. R: size in pixels.
  draw(ctx, x, y, R, { dt, time, camera, fm, targetList, groundHeight }) {
    this.follow(camera, dt);
    this.map ??= drawMap(groundHeight);
    const me = fm.position;
    const turn = Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, turn);
    ctx.fillStyle = BACK;
    ctx.fill();
    ctx.clip();
    // The island turns under us.
    ctx.save();
    ctx.rotate(-this.heading);
    ctx.scale(R / RADAR.range, R / RADAR.range);
    ctx.drawImage(this.map, -WORLD.size / 2 - me.x, -WORLD.size / 2 - me.z, WORLD.size, WORLD.size);
    ctx.restore();
    // The sweep: brightest at its leading edge, gone a quarter turn behind it.
    ctx.save();
    ctx.rotate((time / RADAR.sweep) * turn % turn);
    if (!this.trail) {
      this.trail = ctx.createConicGradient(0, 0, 0);
      this.trail.addColorStop(0, `rgba(${SWEEP}, 0)`);
      this.trail.addColorStop(0.75, `rgba(${SWEEP}, 0)`);
      this.trail.addColorStop(1, `rgba(${SWEEP}, 0.5)`);
    }
    ctx.fillStyle = this.trail;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const rings = RADAR.range / 1000;
    const inner = R * 0.1;
    for (const r of [inner, ...Array.from({ length: rings }, (_, i) => ((i + 1) / rings) * R)]) {
      ctx.moveTo(r, 0);
      ctx.arc(0, 0, r, 0, turn);
    }
    for (let i = 0; i < 8; i++) {
      const c = Math.cos((i * turn) / 8);
      const s = Math.sin((i * turn) / 8);
      ctx.moveTo(c * inner, s * inner);
      ctx.lineTo(c * R, s * R);
    }
    ctx.stroke();

    // Other aircraft, pointing the way they fly. Pilots out of range wait at the edge, dimmed,
    // so you always know which way to go. Drones out of range are left out.
    const icon = R / 110;
    const cos = Math.cos(this.heading);
    const sin = Math.sin(this.heading);
    for (const t of targetList) {
      if (!t.alive || t.kind !== 'air') continue;
      const dx = t.pos.x - me.x;
      const dz = t.pos.z - me.z;
      const far = Math.hypot(dx, dz) / RADAR.range;
      const pilot = t.slot != null;
      if (far > 1 && !pilot) continue;
      const k = R / RADAR.range / Math.max(1, far);
      _f.set(0, 0, -1).applyQuaternion(t.mesh.quaternion);
      ctx.globalAlpha = far > 1 ? 0.75 : 1;
      this.jet(ctx, (dx * cos + dz * sin) * k, (dz * cos - dx * sin) * k, headingOf(_f) - this.heading, icon * (pilot ? 1 : 0.7), OTHER);
    }
    ctx.globalAlpha = 1;
    this.jet(ctx, 0, 0, headingOf(fm.fwd) - this.heading, icon * 0.9, OWN);
    ctx.restore();
  }
}
