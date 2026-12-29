// 2D HUD drawn on its own canvas over the 3D scene.
import * as THREE from 'three';
import { TUNING } from './flight.js';
import { BOMBS } from './bombs.js';
import { SEE } from './targets.js';
import { SEEKER } from './missiles.js';
import { siteDistance } from './places.js';
import { Radar } from './radar.js';
import { drawHelmetHud } from './helmet-hud.js';
import { drawAttackHud } from './attack-hud.js';
import { drawGunnerHud } from './gunner-hud.js';

const INK = '#e2fbef';
const BEST = '#8effc7';
const GLASS_INK = '#c9f26a'; // HUD symbology on the cockpit glass
const GLASS_BEST = '#f4ffb8';
const WARN = '#ffb547';
const BOMB_AIM = '#f5d33c'; // the game's bomb aim aid, not jet symbology
const RKT_AIM = '#a6e86e'; // where the heli's rockets will hit, green like BF6's heli HUD
const RKT_SIZE = 1.6; // size of the rocket reticle: 1 was smaller than BF6's
const DANGER = '#ff5d4d';
const FRIEND = '#7fc4ff';
const FONT = "'B612', system-ui, sans-serif"; // Airbus's cockpit display typeface
const DEG = Math.PI / 180;
const PLACE_NAMES = { town: 'City', airfield: 'Airfield', base: 'Base', industrial: 'Industrial', village: 'Village', radar: 'Radar' };
const DRONE_NEAR = 500; // m, drones get a marker only this close
const PLACE_NEAR = 1000; // place pins hide once you are this close to the place's edge
const UP = new THREE.Vector3(0, 1, 0);
const GUN_DOTS = 14;
const HELMETS = { attack: drawAttackHud, scout: drawHelmetHud }; // the helicopters' symbols from the seat

const _v = new THREE.Vector3();
const _h = new THREE.Vector3();
const _r = new THREE.Vector3();
const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
const _t = new THREE.Vector3();

// Red toward the edges, clear in the middle. Painted once, small, then stretched.
function redEdge() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 56, 64, 64, 90);
  g.addColorStop(0, 'rgba(255, 60, 40, 0)');
  g.addColorStop(1, 'rgba(255, 60, 40, 0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

export class Hud {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.ink = INK;
    this.best = BEST;
    this.k = 1; // text scale
    this.alpha = 1; // opacity of the flight symbols
    this.L = null;
    this.radar = new Radar();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth;
    this.h = innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  project(camera, point) {
    _v.copy(point).project(camera);
    if (_v.z > 1 || _v.z < -1) return null;
    return [(_v.x + 1) * 0.5 * this.w, (1 - _v.y) * 0.5 * this.h];
  }

  dirPoint(camera, dir) {
    return this.project(camera, _t.copy(camera.position).addScaledVector(dir, 2000));
  }

  line(a, b) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  text(str, x, y, { size = 14, weight = 500, align = 'left', color = this.ink, base = 'middle' } = {}) {
    const ctx = this.ctx;
    ctx.font = `${weight} ${Math.round(size * this.k)}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = base;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  // Where the flight symbology goes: the whole screen in chase view, or inside the projected
  // HUD glass in cockpit view (returns the glass outline on screen for clipping).
  layout(s) {
    let poly = null;
    if (s.cameraMode === 'cockpit' && s.glass && !s.crashed) {
      poly = s.glass.map((p) => this.project(s.camera, p));
      if (poly.some((q) => !q)) poly = null;
    }
    if (!poly) {
      this.L = { cx: this.w / 2, cy: this.h / 2, tapeOff: Math.min(this.w * 0.27, 380), tapeH: 320, headY: 54, headHalf: 50, headPpd: 4, glass: false, k: 1 };
      this.ink = INK;
      this.best = BEST;
      return null;
    }
    const xs = poly.map((q) => q[0]);
    const ys = poly.map((q) => q[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const gw = maxX - minX;
    const gh = maxY - minY;
    this.L = {
      cx: (minX + maxX) / 2,
      cy: minY + gh * 0.5,
      tapeOff: gw * 0.3,
      tapeH: Math.min(320, gh * 0.55),
      // Heading strip near the bottom of the glass, like a real HUD.
      headY: maxY - gh * 0.24,
      headHalf: 30,
      headPpd: (gw * 0.2) / 30,
      glass: true,
      k: Math.min(0.85, Math.max(0.68, gh / 420)),
      minX, maxX, minY, maxY,
    };
    this.ink = GLASS_INK;
    this.best = GLASS_BEST;
    return poly;
  }

  draw(s) {
    const ctx = this.ctx;
    this.time += s.dt;
    ctx.clearRect(0, 0, this.w, this.h);
    const poly = this.layout(s);
    const helmet = s.gunner ? drawGunnerHud : s.cameraMode === 'cockpit' ? HELMETS[s.heli?.helmet] : null; // draws its own symbols
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 4;
    ctx.strokeStyle = this.ink;
    this.places(s);
    this.targets(s);
    this.bombCircle(s);
    this.lockBox(s);
    this.incoming(s);

    ctx.save();
    if (poly) {
      // On the glass the symbols glow a little and stop at the glass edge.
      ctx.beginPath();
      poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.clip();
      // Thinner, smaller and see-through on the glass so the view stays clear.
      ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
      ctx.shadowBlur = 2;
      ctx.lineWidth = 1.1;
      this.k = this.L.k;
      this.alpha = 0.72;
      ctx.globalAlpha = this.alpha;
    }
    // Looking away from the glass in cockpit view (free look): no flight symbols at all.
    const offGlass = s.cameraMode === 'cockpit' && s.glass && !s.crashed && !poly;
    if (helmet) {
      if (!s.crashed) helmet(this, s);
    } else if (!s.crashed && !offGlass) {
      if (poly) this.ladder(s);
      this.markers(s);
      this.gunHud(s);
    }
    if (!offGlass && !helmet) {
      this.speedTape(s);
      if (poly) this.altTape(s);
      this.headingTape(s);
    }
    if (poly) this.glassStatus(s);
    this.k = 1;
    this.alpha = 1;
    ctx.restore();

    ctx.strokeStyle = this.ink;
    if (s.duel) this.duel(s);
    else this.score(s);
    if (s.lane) this.lane(s);
    if (s.health !== null && s.health < 100 && !s.crashed) this.text(`HP ${Math.ceil(s.health)}`, this.w - 28, 76, { size: 16, weight: 700, align: 'right', color: s.health < 35 ? DANGER : INK });
    this.hurt(s);
    if (s.stats) this.statsPanel(s.stats, s.duel ? 146 : s.room?.active ? 122 : s.lane || s.health < 100 ? 98 : 74);
    if (s.toast) this.text(s.toast, this.w / 2, 104, { size: 15, weight: 700, align: 'center', color: WARN });
    this.info(s, helmet);
    if (!helmet) this.inputs(s);
    const R = Math.max(70, Math.min(124, Math.min(this.w, this.h) * 0.13));
    this.radar.draw(ctx, this.w - 28 - R, this.h - 28 - R, R, { ...s, time: this.time });
    this.warnings(s);
    ctx.restore();
  }

  // First person only, on the glass.
  ladder(s) {
    const { ctx } = this;
    const cam = s.camera;
    const fwd = s.fm.fwd;
    _h.set(fwd.x, 0, fwd.z);
    if (_h.lengthSq() < 1e-4) _h.set(-s.fm.up.x, 0, -s.fm.up.z).multiplyScalar(Math.sign(fwd.y));
    if (_h.lengthSq() < 1e-6) return;
    _h.normalize();
    _r.crossVectors(_h, UP).normalize();
    const R = 2000;
    for (let p = -80; p <= 80; p += 10) {
      const pr = p * DEG;
      _d.copy(_h).multiplyScalar(Math.cos(pr)).addScaledVector(UP, Math.sin(pr));
      _c.copy(cam.position).addScaledVector(_d, R);
      const gap = R * Math.tan((p === 0 ? 4 : 3) * DEG);
      const len = R * Math.tan((p === 0 ? 24 : 8) * DEG);
      const pts = [gap, len, -gap, -len].map((o) => this.project(cam, _v.copy(_c).addScaledVector(_r, o)));
      if (pts.some((q) => !q)) continue;
      ctx.globalAlpha = (p === 0 ? 0.9 : 0.7) * this.alpha;
      ctx.setLineDash(p < 0 ? [7, 5] : []);
      this.line(pts[0], pts[1]);
      this.line(pts[2], pts[3]);
      if (p !== 0) {
        for (const [inner, outer] of [[pts[0], pts[1]], [pts[2], pts[3]]]) {
          const dx = outer[0] - inner[0];
          const dy = outer[1] - inner[1];
          const l = Math.hypot(dx, dy) || 1;
          this.text(String(Math.abs(p)), outer[0] + (dx / l) * 16, outer[1] + (dy / l) * 16, { size: 13, align: 'center' });
        }
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = this.alpha;
  }

  // Look and turn: the point the jet is flying to.
  markers(s) {
    const { ctx } = this;
    if (s.aimDir) {
      const aim = this.dirPoint(s.camera, s.aimDir);
      if (aim) {
        ctx.globalAlpha = (0.85) * this.alpha;
        ctx.beginPath();
        ctx.arc(aim[0], aim[1], 20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(aim[0], aim[1], 1.8, 0, Math.PI * 2);
        ctx.fillStyle = this.ink;
        ctx.fill();
        ctx.globalAlpha = this.alpha;
      }
    }
  }

  // Bomb aim: a thin yellow ring lying on the ground where a bomb dropped now would land,
  // seen in perspective (round from above, a flat oval from a shallow dive) and draped over
  // the terrain. It is the game helping you, not jet symbology, so it is never clipped to the
  // HUD glass. It is at least the blast size, and grows with distance so it never gets tiny.
  bombCircle(s) {
    const b = s.bombs;
    if (!b || !b.selected || !b.impact || s.crashed) return;
    const cam = s.camera;
    const dist = _v.copy(b.impact).sub(cam.position).length();
    const pxPerM = (this.h / 2) / Math.tan((cam.fov * DEG) / 2) / Math.max(dist, 1);
    const R = Math.max(BOMBS.radius, (this.h * 0.04) / pxPerM);
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = BOMB_AIM;
    ctx.lineWidth = 1.8;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 3;
    ctx.beginPath();
    let open = false;
    const n = 64;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = b.impact.x + Math.cos(a) * R;
      const z = b.impact.z + Math.sin(a) * R;
      const y = Math.max(s.groundHeight(x, z), 0) + 0.5;
      const p = this.project(cam, _c.set(x, y, z));
      if (!p) {
        open = false; // part of the ring is behind the camera: break the line there
        continue;
      }
      if (open) ctx.lineTo(p[0], p[1]);
      else ctx.moveTo(p[0], p[1]);
      open = true;
    }
    ctx.stroke();
    ctx.restore();
  }

  // Chase view sight, after BF6: a ring of dots with nothing in the middle. The dots fill one
  // by one, clockwise, as the gun heats up. All full means overheated. Returns its radius.
  dotSight(s, x, y) {
    const { ctx } = this;
    const R = Math.max(14.5, Math.min(26.5, this.h * 0.0238));
    const { heat, overheated } = s.gun;
    ctx.save();
    ctx.fillStyle = overheated ? DANGER : heat > 0.75 ? WARN : this.ink;
    for (let i = 0; i < GUN_DOTS; i++) {
      const a = (i / GUN_DOTS) * Math.PI * 2;
      const full = Math.max(0, Math.min(1, heat * GUN_DOTS - i));
      ctx.globalAlpha = 0.65 + 0.35 * full;
      ctx.beginPath();
      ctx.arc(x + Math.sin(a) * R, y - Math.cos(a) * R, 1.6 + 0.8 * full, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return R;
  }

  // Which way the jet slides, as pixels on screen away from the nose. The first degrees move
  // it fully, then it slows down and never passes the limit, so a drift cannot throw it off
  // the glass.
  slide(s, limit) {
    const { camera, fm } = s;
    _d.copy(fm.velDir).addScaledVector(fm.fwd, -fm.velDir.dot(fm.fwd));
    const m = camera.matrixWorld.elements;
    const x = _d.x * m[0] + _d.y * m[1] + _d.z * m[2];
    const y = _d.x * m[4] + _d.y * m[5] + _d.z * m[6];
    const size = Math.hypot(x, y);
    if (size < 1e-5) return [0, 0];
    const far = fm.velDir.angleTo(fm.fwd) * (this.h / 2) / Math.tan((camera.fov * DEG) / 2);
    const k = (limit * Math.tanh(far / limit)) / size;
    return [x * k, -y * k];
  }

  // First person, after BF6: a gapped cross with a dot that stays on the nose, and a circle
  // with a dot that moves toward where the jet is really going. Together in straight flight,
  // apart in a hard turn. The circle fills piece by piece as the gun heats up.
  glassSight(s, x, y) {
    const { ctx } = this;
    const R = 13;
    const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const dot = (px, py) => {
      ctx.beginPath();
      ctx.arc(px, py, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = this.ink;
      ctx.fill();
    };
    const [dx, dy] = this.slide(s, this.L.tapeH * 0.45);
    const cx = x + dx;
    const cy = y + dy;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.4;
    for (const [a, b] of sides) {
      this.line([x + a * 5, y + b * 5], [x + a * 11, y + b * 11]);
      this.line([cx + a * R, cy + b * R], [cx + a * (R + 2.5), cy + b * (R + 2.5)]);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    dot(x, y);
    dot(cx, cy);
    const { heat, overheated } = s.gun;
    ctx.strokeStyle = overheated ? DANGER : heat > 0.75 ? WARN : this.ink;
    ctx.lineWidth = 3;
    const piece = (Math.PI * 2) / GUN_DOTS;
    for (let i = 0; i < Math.round(heat * GUN_DOTS); i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, R, i * piece - Math.PI / 2 + 0.07, (i + 1) * piece - Math.PI / 2 - 0.07);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Red at the edges for a moment when something hits us.
  hurt(s) {
    if (s.hurtAge >= 0.4 || s.crashed) return;
    const { ctx } = this;
    ctx.save();
    ctx.shadowBlur = 0; // blurring the whole screen every frame is very slow
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 1 - s.hurtAge / 0.4;
    this.redEdge ??= redEdge();
    ctx.drawImage(this.redEdge, 0, 0, this.w, this.h);
    ctx.restore();
  }

  // Four small T marks round a place, like BF6's jet sight. half: from the middle to their outer ends.
  marks(x, y, half) {
    const at = half * 0.74; // where the bar of the T sits
    const bar = half * 0.16;
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      this.line([x + a * at, y + b * at], [x + a * half, y + b * half]);
      this.line([x + a * (at - bar), y + b * (at + bar)], [x + a * (at + bar), y + b * (at - bar)]);
    }
  }

  // What our missiles are locking on to: the marks close in on it while the lock builds up, open again
  // while it drains, and are red once it is there. Drawn over the world, so the cockpit glass does not cut it.
  lockBox(s) {
    const m = s.missiles;
    if (!m?.selected || !m.target || s.crashed) return;
    const p = this.project(s.camera, m.target.pos);
    if (!p) return;
    const { ctx } = this;
    const [x, y] = p;
    const r = 15 + 17 * (1 - m.lock);
    const color = m.locked ? DANGER : BEST; // orange is only for those who lock on to us
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (!m.inside) ctx.globalAlpha = 0.6; // it is draining
    this.marks(x, y, r);
    this.text(m.locked ? 'Locked' : 'Locking', x, y + r + 12, { size: 13, weight: 700, align: 'center', color });
    ctx.restore();
  }

  // Missiles that chase us: a red ring on each, or an arrow around the middle toward it.
  incoming(s) {
    if (s.crashed) return;
    const { ctx } = this;
    for (const pos of s.missiles?.incoming || []) {
      const p = this.project(s.camera, pos);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = DANGER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (p && p[0] > 20 && p[0] < this.w - 20 && p[1] > 20 && p[1] < this.h - 20) {
        ctx.arc(p[0], p[1], 9, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        _v.copy(pos).applyMatrix4(s.camera.matrixWorldInverse);
        // Behind us is at the bottom, whether it comes from a bit above or below.
        const ang = Math.atan2(_v.z > 0 ? _v.z + Math.abs(_v.y) : -_v.y, _v.x);
        const R = Math.min(this.w, this.h) * 0.32;
        ctx.translate(this.w / 2 + Math.cos(ang) * R, this.h / 2 + Math.sin(ang) * R);
        ctx.rotate(ang);
        ctx.moveTo(18, 0);
        ctx.lineTo(-9, -13);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-9, 13);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // With missiles in hand, after BF6: four marks that move with the nose. A target locks inside a square
  // 3 times as big (SEEKER).
  missileSight(s, x, y) {
    const { ctx } = this;
    ctx.save();
    ctx.lineWidth = this.L.glass ? 1.5 : 1.8;
    ctx.globalAlpha = this.L.glass ? 0.95 : this.alpha;
    this.marks(x, y, SEEKER.box / SEEKER.marks / Math.tan((s.camera.fov * DEG) / 2) * this.h / 2);
    ctx.restore();
  }

  // The sight, hit markers and kill messages.
  gunHud(s) {
    const { ctx } = this;
    const g = this.project(s.camera, s.gunPoint);
    if (!g) return;
    if (s.rockets?.selected) {
      this.rocketHud(s, g);
      return;
    }
    const [x, y] = g;
    if (s.bombs && s.bombs.selected) {
      // No gun reticle with bombs selected; the bomb circle is drawn over the world instead.
      if (s.killAge < 1.6) this.text(s.killText || 'Target destroyed', x, y + 46, { size: 16, weight: 700, align: 'center', color: DANGER });
      return;
    }
    const glass = this.L.glass;
    let R = 0;
    if (s.missiles?.selected) {
      this.missileSight(s, x, y);
      R = 20;
    } else if (glass) this.glassSight(s, x, y);
    else R = this.dotSight(s, x, y);

    const kill = s.killAge < 0.35;
    if (s.hitAge < 0.15 || kill) {
      ctx.save();
      ctx.strokeStyle = kill ? DANGER : this.ink;
      ctx.lineWidth = kill ? 2.6 : 2;
      const r0 = glass ? (kill ? 14 : 11) : R * (kill ? 0.3 : 0.35);
      const r1 = glass ? (kill ? 26 : 19) : R * (kill ? 0.95 : 0.75);
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        this.line([x + dx * r0 * 0.7, y + dy * r0 * 0.7], [x + dx * r1 * 0.7, y + dy * r1 * 0.7]);
      }
      ctx.restore();
    }
    if (s.killAge < 1.6) this.text(s.killText || 'Target destroyed', x, y + (s.missiles?.selected ? 64 : glass ? 46 : R + 20), { size: 16, weight: 700, align: 'center', color: DANGER });
  }

  // Rockets, drawn like BF6's heli HUD: two green split bars, one each side of where a rocket
  // fired now would hit. The rockets left show as ticks under them, or a bar while the pods reload.
  rocketHud(s, g) {
    const { ctx } = this;
    const r = s.rockets;
    const [x, y] = g;
    const k = this.L.glass ? RKT_SIZE / 2 : RKT_SIZE; // smaller on the cockpit glass
    ctx.save();
    ctx.lineWidth = 3;
    ctx.strokeStyle = RKT_AIM;
    ctx.globalAlpha = (r.reloading ? 0.45 : 1) * this.alpha;
    this.splitBar(x - 15 * k, y, k);
    this.splitBar(x + 15 * k, y, k);
    ctx.restore();
    // Hits and kills flash a small cross between the bars.
    const kill = s.killAge < 0.35;
    if (s.hitAge < 0.15 || kill) {
      ctx.save();
      ctx.strokeStyle = kill ? DANGER : this.ink;
      ctx.lineWidth = kill ? 2.6 : 2;
      for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) this.line([x + dx * 3 * k, y + dy * 3 * k], [x + dx * 9 * k, y + dy * 9 * k]);
      ctx.restore();
    }
    const step = 8 * k;
    const bw = Math.max(36, step * r.capacity);
    const by = y + 22 * k;
    if (r.reloading) {
      ctx.globalAlpha = 0.5 * this.alpha;
      ctx.strokeRect(x - bw / 2, by - 2.5, bw, 5);
      ctx.globalAlpha = this.alpha;
      ctx.fillStyle = WARN;
      ctx.fillRect(x - bw / 2, by - 2.5, bw * r.reload, 5);
      if (s.killAge >= 1.6) this.text('Reloading', x, by + 16, { size: 14, weight: 600, align: 'center', color: WARN });
    } else {
      ctx.save();
      ctx.strokeStyle = RKT_AIM;
      for (let i = 0; i < r.capacity; i++) {
        ctx.globalAlpha = (i < r.ammo ? 0.95 : 0.25) * this.alpha;
        const tx = x + step * (i - (r.capacity - 1) / 2);
        this.line([tx, by - 3 * k], [tx, by + 3 * k]);
      }
      ctx.restore();
    }
    if (s.killAge < 1.6) this.text(s.killText || 'Target destroyed', x, by + 28, { size: 16, weight: 700, align: 'center', color: DANGER });
  }

  // A vertical bar broken in the middle, centred on x, y, k times the base size.
  splitBar(x, y, k = 1) {
    this.line([x, y - 10.5 * k], [x, y - 2.5 * k]);
    this.line([x, y + 2.5 * k], [x, y + 10.5 * k]);
  }

  // A pin over each place, seen from afar so you can find the fights. It fades out as you
  // close in, where the units themselves take over.
  places(s) {
    if (!s.sites) return;
    const { ctx } = this;
    const me = s.fm.position;
    for (const site of s.sites) {
      const near = siteDistance(site, me.x, me.z);
      if (near < PLACE_NEAR) continue;
      const p = this.project(s.camera, _c.set(site.x, site.h + 25, site.z));
      if (!p) continue;
      const [x, y] = p;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (near - PLACE_NEAR) / 300) * 0.85;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x - 5, y - 9);
      ctx.closePath();
      ctx.fill();
      const km = Math.hypot(site.x - me.x, site.z - me.z) / 1000;
      this.text(`${PLACE_NAMES[site.kind] || site.kind}  ${km.toFixed(1)} km`, x, y - 20, { size: 12, weight: 600, align: 'center', color: INK });
      ctx.restore();
    }
  }

  // Spotted target markers, with arrows at the edge for targets off screen.
  targets(s) {
    const { ctx } = this;
    const cam = s.camera;
    // Edge arrows only for the nearest few targets, or a full island of them rings the screen.
    // Enemy jets within 3 km always get one.
    const farDrone = (t) => t.kind === 'air' && t.slot == null && t.pos.distanceTo(s.fm.position) > DRONE_NEAR;
    const arrows = new Set(s.targetList.filter((t) => t.alive && !t.friend && t.kind !== 'soldier' && !farDrone(t))
      .sort((a, b) => a.pos.distanceToSquared(s.fm.position) - b.pos.distanceToSquared(s.fm.position)).slice(0, 6));
    for (const t of s.targetList) {
      if (t.alive && !t.friend && t.kind === 'jet' && t.pos.distanceTo(s.fm.position) < 3000) arrows.add(t);
    }
    for (const t of s.targetList) {
      if (!t.alive || farDrone(t)) continue;
      const dist = t.pos.distanceTo(s.fm.position);
      const soldier = t.kind === 'soldier';
      // Only nearby soldiers and pilots get markers, and vehicles within drawing range,
      // so the screen stays readable.
      if ((soldier || t.kind === 'air') && dist > 2000 && !arrows.has(t)) continue;
      if (dist > SEE && !arrows.has(t) && t.kind !== 'jet' && !(t.kind === 'heli' && dist < 3000)) continue;
      const p = this.project(cam, t.pos);
      const onScreen = p && p[0] > 20 && p[0] < this.w - 20 && p[1] > 20 && p[1] < this.h - 20;
      ctx.save();
      const color = t.friend ? FRIEND : DANGER;
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      if (onScreen) {
        const [x, y] = p;
        const yy = y - 16;
        if (t.kind === 'jet') this.radar.jet(ctx, x, yy, 0, 0.95, color);
        else if (t.kind === 'heli') this.radar.heli(ctx, x, yy, 0, 0.95, color);
        else {
          ctx.beginPath();
          if (t.kind === 'air') {
            ctx.moveTo(x, yy - 6); ctx.lineTo(x + 6, yy); ctx.lineTo(x, yy + 6); ctx.lineTo(x - 6, yy);
          } else {
            const r = soldier ? 2.5 : 4.5; // ground targets get a square, soldiers a small one
            ctx.rect(x - r, yy - r, r * 2, r * 2);
          }
          ctx.closePath();
          ctx.fill();
        }
        if (!soldier && !t.friend) this.text((t.name ? t.name + '  ' : '') + Math.round(dist) + ' m', x, yy - 16, { size: 12, align: 'center', color: DANGER });
      } else if (arrows.has(t)) {
        _v.copy(t.pos).applyMatrix4(cam.matrixWorldInverse);
        const ang = Math.atan2(-_v.y, _v.x);
        const rx = this.w / 2 - 40;
        const ry = this.h / 2 - 40;
        const x = this.w / 2 + Math.cos(ang) * rx;
        const y = this.h / 2 + Math.sin(ang) * ry;
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.globalAlpha = (0.85) * this.alpha;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  statsPanel(st, top) {
    const { ctx } = this;
    const mb = (v) => (v == null ? 'n/a' : `${Math.round(v)} MB`);
    const lines = [
      [`${Math.round(st.fps)} fps`, `frame ${st.frameMs.toFixed(1)} ms, worst ${st.worstMs.toFixed(1)} ms`],
      ['CPU (page)', `${st.cpuMs.toFixed(1)} ms per frame`],
      ['GPU', st.gpuMs == null ? 'timing not available here' : `${st.gpuMs.toFixed(1)} ms per frame`],
      ['JS memory', st.heapMb == null ? 'n/a in this browser' : `${mb(st.heapMb)} of ${mb(st.heapLimitMb)}`],
      ['Draw calls', `${st.calls ?? 0}, ${((st.triangles ?? 0) / 1e6).toFixed(2)} M triangles`],
      ['GPU objects', `${st.geometries ?? 0} meshes, ${st.textures ?? 0} textures, ${st.programs ?? 0} shaders`],
      ['Resolution', `${(st.pixelRatio ?? 1).toFixed(2)}x`],
    ];
    const x = this.w - 28;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(6, 14, 12, 0.6)';
    ctx.fillRect(x - 372, top, 372 + 10, lines.length * 19 + 12);
    lines.forEach(([label, value], i) => {
      const y = top + 16 + i * 19;
      this.text(label, x - 364, y, { size: 13, weight: 700 });
      this.text(value, x, y, { size: 13, align: 'right' });
    });
    ctx.restore();
  }

  score(s) {
    if (s.room?.active) {
      // One row per pilot, ours in bold.
      const { pilots, id } = s.room;
      let y = 30;
      pilots.forEach((p, i) => {
        if (!p) return;
        const weight = i === id ? 700 : 400;
        this.text(String(p.score), this.w - 28, y, { size: 16, weight, align: 'right' });
        this.text(p.seat === null ? p.name : `${p.name}, gunner`, this.w - 64, y, { size: 16, weight, align: 'right' });
        y += 23;
      });
      this.text('HP ' + (pilots[s.room.seat ?? id]?.hp ?? 0), this.w - 28, y + 3, { size: 13, align: 'right' });
      return;
    }
    const sc = s.score;
    const acc = sc.shots ? Math.round((100 * sc.hits) / sc.shots) : 0;
    this.text(`Kills ${sc.kills}`, this.w - 28, 30, { size: 17, weight: 700, align: 'right' });
    this.text(`Hits ${sc.hits}     Accuracy ${acc}%`, this.w - 28, 52, { size: 13, align: 'right' });
  }

  // The duel, both views. Top right: kills, our health and the repairs left, one square each. The pad
  // has a pin, and what happens in the match is in warnings.
  duel(s) {
    const { ctx } = this;
    const d = s.duel;
    const x = this.w - 28;
    d.names.forEach((name, i) => {
      const y = 30 + i * 23;
      this.text(String(d.wins[i]), x, y, { size: 16, weight: 700, align: 'right', color: i ? DANGER : FRIEND });
      this.text(name, x - 24, y, { size: 16, weight: i ? 400 : 700, align: 'right', color: INK });
    });
    if (d.phase === 'wait') return;
    this.text(`HP ${Math.ceil(d.health)}`, x, 82, { size: 18, weight: 700, align: 'right', color: d.health < 35 ? DANGER : INK });
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = this.best;
    for (let i = 0; i < 2; i++) ctx[i < d.repairs ? 'fillRect' : 'strokeRect'](x - 10 - i * 16, 101, 10, 10);
    ctx.restore();
    this.text(d.repairs < 2 ? `Repairs, next in ${Math.ceil(d.next)}` : 'Repairs', x - 36, 107, { size: 13, align: 'right', color: INK });
    // The pin, bright when we need it.
    const p = this.project(s.camera, _c.copy(d.pad).setY(d.pad.y + 8));
    if (!p || s.crashed || d.phase !== 'fight' || d.overPad) return;
    ctx.save();
    ctx.globalAlpha = d.health < 100 && d.repairs ? 1 : 0.5;
    ctx.fillStyle = FRIEND;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 6, p[1] - 10); ctx.lineTo(p[0] - 6, p[1] - 10);
    ctx.closePath();
    ctx.fill();
    this.text(`Repair  ${Math.round(d.pad.distanceTo(s.fm.position))} m`, p[0], p[1] - 21, { size: 12, weight: 600, align: 'center', color: FRIEND });
    ctx.restore();
  }

  // The words in the middle of the duel. Returns true when nothing else belongs there.
  duelWords(s, cx, cy) {
    const d = s.duel;
    const { ctx } = this;
    const [, them] = d.names;
    const big = (str, color = INK) => this.text(str, cx, cy - 90, { size: 44, weight: 700, align: 'center', color });
    const small = (str, color = INK) => this.text(str, cx, cy - 48, { size: 18, align: 'center', color });
    if (d.phase === 'wait') {
      if (!d.online) return false; // the practice starts by itself
      big('Waiting');
      small(`${them === 'Your friend' ? 'Your friend is' : `${them} is`} not flying yet`);
      return false;
    }
    if (d.phase === 'ready') {
      big(d.absent ? 'Waiting' : String(Math.max(1, Math.ceil(3 - d.time))));
      small(d.absent ? `${them} is not flying yet` : `Against ${them}, first to 5`);
      return true;
    }
    if (d.phase === 'over') {
      big(d.won ? 'You won the match' : `${them} won the match`, d.won ? BEST : DANGER);
      small(`${d.wins[0]} : ${d.wins[1]}     Press ${s.keyNames.respawn} for a new match`);
      return true;
    }
    if (d.back !== null || s.crashed) {
      big(s.shot ? 'Shot down' : 'Crashed', DANGER);
      small(`${d.wins[0]} : ${d.wins[1]}     Back in ${Math.max(1, Math.ceil(d.back ?? 1))}`);
      return true;
    }
    if (d.time < 1.2) big('Go');
    else if (d.kill) small(`${them} is down     ${d.wins[0]} : ${d.wins[1]}`, BEST);
    else if (d.away) small(`${them} is away and loses a life in ${d.away}`, WARN);
    else if (d.revealed && d.since < 63) small('You see each other through walls now', WARN);
    if (d.repairing > 0) {
      ctx.strokeStyle = this.ink;
      ctx.strokeRect(cx - 70, cy + 84, 140, 8);
      ctx.fillStyle = BEST;
      ctx.fillRect(cx - 70, cy + 84, 140 * Math.min(1, d.repairing), 8);
      this.text('Repairing', cx, cy + 106, { size: 16, weight: 700, align: 'center', color: BEST });
    } else if (d.overPad && d.health < 100) {
      this.text(d.repairs ? 'Land here to repair' : `No repairs left, next in ${Math.ceil(d.next)}`, cx, cy + 100, { size: 16, weight: 700, align: 'center', color: d.repairs ? BEST : WARN });
    }
    return false;
  }

  // The lane game, both views: the road from our base (left) to theirs, with the gun posts as
  // squares and the tanks as ticks. Below it the time left. Our health is under the score.
  lane(s) {
    const { ctx } = this;
    const { left, base, units, health } = s.lane;
    const x = 28;
    const y = 96;
    const w = Math.min(300, this.w * 0.3);
    const colors = [FRIEND, DANGER];
    ctx.save();
    ctx.shadowBlur = 0; // up to a hundred small marks
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 0.5;
    this.line([x, y], [x + w, y]);
    ctx.globalAlpha = 1;
    for (const u of units) {
      const ux = x + u.at * w;
      const up = u.team ? 1 : -1;
      ctx.fillStyle = ctx.strokeStyle = colors[u.team];
      if (u.kind === 'tank') this.line([ux, y + up * 2], [ux, y + up * 8]);
    }
    // One square per post, hollow once its guns are gone.
    const posts = new Map();
    for (const u of units) if (u.kind === 'aa') posts.set(u.at, { team: u.team, alive: u.alive || posts.get(u.at)?.alive });
    for (const [at, p] of posts) {
      ctx.fillStyle = ctx.strokeStyle = colors[p.team];
      ctx[p.alive ? 'fillRect' : 'strokeRect'](x + at * w - 4, y - 4, 8, 8);
    }
    const share = (v) => `${Math.round(v * 100)}%`;
    this.text(`Our base ${share(base[0])}`, x, y + 22, { size: 13, color: FRIEND });
    this.text(`Enemy base ${share(base[1])}`, x + w, y + 22, { size: 13, align: 'right', color: DANGER });
    const sec = Math.ceil(left);
    this.text(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, x + w / 2, y + 22, { size: 14, weight: 700, align: 'center', color: INK });
    this.text(`HP ${Math.ceil(health)}`, this.w - 28, 76, { size: 16, weight: 700, align: 'right', color: health < 35 ? DANGER : INK });
    ctx.restore();
  }

  valueBox(x, y, w, str, color, align) {
    const { ctx } = this;
    const k = this.k;
    w *= k;
    ctx.fillStyle = this.L.glass ? 'rgba(6, 18, 14, 0.3)' : 'rgba(6, 18, 14, 0.55)';
    ctx.fillRect(x, y - 15 * k, w, 30 * k);
    ctx.strokeStyle = color;
    ctx.strokeRect(x, y - 15 * k, w, 30 * k);
    ctx.strokeStyle = this.ink;
    this.text(str, align === 'right' ? x + w - 8 * k : x + 8 * k, y + 1, { size: 19, weight: 700, align, color });
  }

  speedTape(s) {
    const { ctx } = this;
    const T = TUNING;
    const kmh = s.fm.kmh;
    const { cx, cy, tapeOff, tapeH: H } = this.L;
    const x = cx - tapeOff;
    const ppu = 1.4;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 70, cy - H / 2, 90, H);
    ctx.clip();
    const yOf = (v) => cy + (kmh - v) * ppu;
    if (!s.heli) {
      ctx.fillStyle = this.best;
      ctx.globalAlpha = (0.85) * this.alpha;
      ctx.fillRect(x + 3, yOf(T.sweetHighKmh), 4, yOf(T.sweetLowKmh) - yOf(T.sweetHighKmh));
      ctx.globalAlpha = this.alpha;
    }
    this.line([x, cy - H / 2], [x, cy + H / 2]);
    const span = H / 2 / ppu;
    for (let v = Math.floor((kmh - span) / 10) * 10; v <= kmh + span; v += 10) {
      if (v < 0) continue;
      const major = v % 50 === 0;
      this.line([x - (major ? 12 : 6), yOf(v)], [x, yOf(v)]);
      if (major) this.text(String(v), x - 17, yOf(v), { size: 13, align: 'right' });
    }
    ctx.restore();
    const best = !s.heli && kmh >= T.sweetLowKmh && kmh <= T.sweetHighKmh;
    this.valueBox(x - 88 * this.k, cy, 70, String(Math.round(kmh)), best ? this.best : this.ink, 'right');
    this.text('km/h', x - 26 * this.k, cy + 28 * this.k, { size: 12, align: 'right' });
    if (!this.L.glass && !s.heli) this.text('Best turn', x + 12, yOf(T.sweetLowKmh) - 4, { size: 12, color: this.best, base: 'bottom' });
  }

  // First person only.
  altTape(s) {
    const { ctx } = this;
    const alt = s.fm.position.y;
    const { cx, cy, tapeOff, tapeH: H } = this.L;
    const x = cx + tapeOff;
    const ppu = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 10, cy - H / 2, 80, H);
    ctx.clip();
    const yOf = (v) => cy + (alt - v) * ppu;
    this.line([x, cy - H / 2], [x, cy + H / 2]);
    const span = H / 2 / ppu;
    for (let v = Math.floor((alt - span) / 10) * 10; v <= alt + span; v += 10) {
      const major = v % 50 === 0;
      this.line([x, yOf(v)], [x + (major ? 12 : 6), yOf(v)]);
      if (major) this.text(String(v), x + 17, yOf(v), { size: 13 });
    }
    ctx.restore();
    this.valueBox(x + 18 * this.k, cy, 70, String(Math.round(alt)), alt > TUNING.ceiling ? WARN : this.ink, 'left');
    this.text('m', x + 26 * this.k, cy + 28 * this.k, { size: 12 });
  }

  headingTape(s) {
    const fwd = s.fm.fwd;
    let hdg = Math.atan2(fwd.x, -fwd.z) / DEG;
    if (hdg < 0) hdg += 360;
    const cx = this.L.cx;
    const y = this.L.headY;
    const ppd = this.L.headPpd;
    const half = this.L.headHalf;
    for (let d = Math.floor((hdg - half) / 5) * 5; d <= hdg + half; d += 5) {
      const x = cx + (d - hdg) * ppd;
      const dd = ((d % 360) + 360) % 360;
      const major = dd % 10 === 0;
      this.line([x, y], [x, y + (major ? 10 : 5)]);
      if (major) {
        const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
        const label = names[dd] ?? String(dd / 10).padStart(2, '0');
        this.text(label, x, y - 10, { size: 13, align: 'center' });
      }
    }
    this.line([cx, y + 14], [cx - 6, y + 22]);
    this.line([cx, y + 14], [cx + 6, y + 22]);
    this.text(String(Math.round(hdg) % 360).padStart(3, '0'), cx, y + 34, { size: 16, weight: 700, align: 'center' });
  }

  // Short status lines on the HUD glass, like a real HUD: Mach, G and throttle on the left,
  // gun state and height above ground on the right.
  glassStatus(s) {
    const { cx, minY, maxY, tapeOff } = this.L;
    const fm = s.fm;
    const y = minY + (maxY - minY) * 0.64;
    const thr = fm.maneuver || (fm.boost ? `AB ${Math.ceil(fm.fuel * TUNING.boostSeconds)}` : fm.throttle > 0 ? 'MIL' : fm.throttle < 0 ? 'BRK' : 'CRZ');
    const wpn = s.bombs && s.bombs.selected ? `BOMB ${s.bombs.ammo}` : s.missiles?.selected ? `MSL ${s.missiles.ammo}` : 'GUN';
    const left = [`M ${(fm.kmh / 1225).toFixed(2)}`, `G ${fm.g.toFixed(1)}`, thr, wpn];
    const gun = s.gun.overheated ? 'GUN OVHT' : s.gun.heat > 0.75 ? 'GUN HOT' : '';
    const right = [`AL ${Math.max(0, Math.round(s.agl))}`, `TURN ${Math.round(fm.turnEff * 100)}`, s.flares.left ? `FLR ${Math.ceil(s.flares.left)}` : 'FLR RDY', gun].filter(Boolean);
    const font = { size: 12, weight: 700 };
    left.forEach((t, i) => this.text(t, cx - tapeOff + 14, y + i * 15, { ...font, color: i === 2 && fm.boost ? WARN : this.ink }));
    right.forEach((t, i) => this.text(t, cx + tapeOff - 8, y + i * 15, { ...font, align: 'right', color: t.startsWith('GUN ') ? WARN : this.ink }));
  }

  info(s, helmet) {
    const fm = s.fm;
    const x = 28;
    let y = this.h - 132;
    if (this.L.glass || helmet) {
      // Flight numbers are on the glass or in the helmet in cockpit view; keep only the top-left lines.
      if (s.gunner) {
        this.text(`${s.gunner.pilot}'s gunner`, 28, 30, { size: 17, weight: 700, color: INK });
        this.text(`${s.keyNames.fire} fire     ${s.keyNames.zoom} zoom     ${s.keyNames.camera} camera     ${s.keyNames.menu} settings`, 28, 52, { size: 13, color: INK });
        return;
      }
      this.text(s.presetName, 28, 30, { size: 17, weight: 700, color: INK });
      this.text(`${s.keyNames.fire} fire     ${s.keyNames.menu} settings     ${s.keyNames.camera} camera     ${s.keyNames.respawn} respawn`, 28, 52, { size: 13, color: INK });
      return;
    }
    if (s.heli) {
      this.heliInfo(s, x, y);
      return;
    }
    const thr = fm.maneuver || (fm.boost ? 'Afterburner' : fm.dry && s.cmd.boost ? 'Afterburner empty' : fm.throttle > 0 ? 'Throttle up' : fm.throttle < 0 ? 'Air brake' : 'Cruise');
    this.text(thr, x, y, { size: 22, weight: 700, color: fm.boost ? WARN : this.ink });
    y += 28;
    this.text(`G ${fm.g.toFixed(1)}`, x, y, { size: 16 });
    y += 22;
    const eff = Math.round(fm.turnEff * 100);
    this.text(`Turn rate ${eff}%`, x, y, { size: 16, color: eff >= 98 ? this.best : this.ink });
    y += 22;
    this.text(`Camera: ${s.cameraMode === 'chase' ? 'chase' : 'cockpit'}`, x, y, { size: 14 });
    const r = s.rockets;
    const wpn = s.bombs?.selected ? `Bombs ${s.bombs.ammo}/${s.bombs.capacity}`
      : s.missiles?.selected ? (s.missiles.ammo ? `Missiles ${s.missiles.ammo}/${s.missiles.capacity}` : 'Missiles, reloading')
      : !r?.selected ? 'Machine gun' : r.reloading ? `${r.name}, reloading` : `${r.name} ${r.ammo}/${r.capacity}`;
    this.text(`Weapon: ${wpn}   (1 gun, 2 ${s.bombs ? 'bombs' : r ? 'rockets' : 'missiles'})`, x, y - 96, { size: 14, weight: 700 });
    this.flares(s, x, y - 118);

    this.text(s.presetName, 28, 30, { size: 17, weight: 700 });
    this.text(`${s.keyNames.fire} fire     ${s.keyNames.menu} settings     ${s.keyNames.camera} camera     ${s.keyNames.respawn} respawn`, 28, 52, { size: 13 });
  }

  flares({ flares: { left }, keyNames }, x, y) {
    this.text(left ? `Flares in ${Math.ceil(left)}` : `Flares ready   (${keyNames.flares})`, x, y, { size: 14, weight: 700, color: left ? this.ink : this.best });
  }

  // Bottom left in a helicopter: climb or sink rate, height of the wheels, G and the weapon.
  heliInfo(s, x, y) {
    const { landed, climb, gunName } = s.heli;
    const text = landed ? 'Landed' : Math.abs(climb) < 0.5 ? 'Level' : `${climb > 0 ? 'Climb' : 'Sink'} ${Math.abs(climb).toFixed(1)} m/s`;
    this.text(text, x, y, { size: 22, weight: 700, color: !landed && climb < -6 && s.agl < 60 ? WARN : this.ink });
    this.text(`Height ${Math.max(0, Math.round(s.agl))} m`, x, y + 28, { size: 16 });
    this.text(`G ${s.fm.g.toFixed(1)}`, x, y + 50, { size: 16 });
    this.text(`Camera: ${s.cameraMode === 'chase' ? 'chase' : 'cockpit'}`, x, y + 72, { size: 14 });
    const r = s.rockets;
    const m = s.missiles;
    const weapon = m.selected ? (m.ammo ? `Lock-on missiles ${m.ammo}/${m.capacity}` : 'Lock-on missiles, reloading') : !r.selected ? gunName : r.reloading ? `${r.name}, reloading` : `${r.name} ${r.ammo}/${r.capacity}`;
    const { crewed, gunner } = s.heli;
    this.text(crewed ? `${weapon}   (${gunner ? `${gunner} at the gun` : 'no gunner'})` : `Weapon: ${weapon}   (1 gun, 2 rockets${m.carried ? ', 3 missiles' : ''})`, x, y - 24, { size: 14, weight: 700 });
    this.flares(s, x, y - (s.skill ? 68 : 46));
    if (s.skill) {
      const { name, active, left } = s.skill;
      this.text(active ? name : left ? `${name} in ${Math.ceil(left)}` : `${name} ready   (${s.keyNames.skill})`, x, y - 46, { size: 14, weight: 700, color: active ? WARN : left ? this.ink : this.best });
    }
    this.text(s.presetName, 28, 30, { size: 17, weight: 700 });
    this.text(`${s.keyNames.fire} fire     ${s.keyNames.menu} settings     ${s.keyNames.camera} camera     ${s.keyNames.respawn} respawn`, 28, 52, { size: 13 });
  }

  inputs(s) {
    const { ctx } = this;
    const cmd = s.cmd;
    const cx = this.w / 2;
    const by = this.h - 74;
    // Stick box: roll left/right, pitch up/down.
    const bx = cx - 70;
    const r = 30;
    ctx.globalAlpha = (0.5) * this.alpha;
    ctx.strokeRect(bx - r, by - r, r * 2, r * 2);
    this.line([bx - r, by], [bx + r, by]);
    this.line([bx, by - r], [bx, by + r]);
    ctx.globalAlpha = this.alpha;
    ctx.beginPath();
    ctx.arc(bx + cmd.roll * r, by - cmd.pitch * r, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = this.ink;
    ctx.fill();
    this.text('Pitch and roll', bx, by + r + 14, { size: 12, align: 'center' });

    // Yaw bar.
    const yx = cx + 30;
    const yw = 46;
    ctx.globalAlpha = (0.5) * this.alpha;
    ctx.strokeRect(yx - yw, by - 5, yw * 2, 10);
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = this.ink;
    ctx.fillRect(Math.min(yx, yx + cmd.yaw * yw), by - 5, Math.abs(cmd.yaw * yw), 10);
    this.line([yx, by - 9], [yx, by + 9]);
    this.text('Yaw', yx, by + r + 14, { size: 12, align: 'center' });

    // Throttle state.
    const tx = cx + 110;
    ctx.globalAlpha = (0.5) * this.alpha;
    ctx.strokeRect(tx - 5, by - r, 10, r * 2);
    ctx.globalAlpha = this.alpha;
    const { boost, fuel, dry } = s.fm;
    ctx.fillStyle = boost ? WARN : this.ink;
    if (s.heli) {
      // Up or down from the middle, as far as the stick says.
      const c = cmd.collective;
      ctx.fillRect(tx - 5, c > 0 ? by - r * c : by, 10, r * Math.abs(c));
    } else if (boost) ctx.fillRect(tx - 5, by - r, 10, r);
    if (!s.heli && (cmd.throttle < 0 || (!boost && cmd.throttle > 0))) ctx.fillRect(tx - 5, cmd.throttle > 0 ? by - r * 0.6 : by, 10, r * 0.6);
    this.line([tx - 9, by], [tx + 9, by]);
    this.text('Throttle', tx, by + r + 14, { size: 12, align: 'center' });
    if (s.heli) return;

    // Afterburner left. Red after it ran out, until it can light again.
    const ax = cx + 172;
    ctx.globalAlpha = 0.5 * this.alpha;
    ctx.strokeRect(ax - 5, by - r, 10, r * 2);
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = dry ? DANGER : boost ? WARN : this.ink;
    ctx.fillRect(ax - 5, by + r - r * 2 * fuel, 10, r * 2 * fuel);
    this.text('Burner', ax, by + r + 14, { size: 12, align: 'center' });
  }

  warnings(s) {
    const cx = this.w / 2;
    const cy = this.h / 2;
    if (s.duel && this.duelWords(s, cx, cy)) return;
    if (s.lane?.over) {
      const { winner } = s.lane.over;
      this.text(winner === null ? 'Draw' : winner ? 'You lost' : 'You won', cx, cy - 20, { size: 44, weight: 700, align: 'center' });
      this.text(`Press ${s.keyNames.respawn} for a new match`, cx, cy + 22, { size: 18, align: 'center' });
      return;
    }
    if (s.crashed) {
      this.text(s.lane?.shot || s.shot ? 'Shot down' : 'Crashed', cx, cy - 20, { size: 44, weight: 700, align: 'center' });
      this.text(s.lane?.wait > 0 ? `Fly again in ${Math.ceil(s.lane.wait)}` : s.restarts ? '' : `Press ${s.keyNames.respawn} to fly again`, cx, cy + 22, { size: 18, align: 'center' });
      return;
    }
    let y = cy + 120;
    for (const [msg, level] of s.warnings) {
      const blink = level === 'danger' && Math.sin(this.time * 16) < 0;
      this.ctx.globalAlpha = (blink ? 0.35 : 1) * this.alpha;
      this.text(msg, cx, y, { size: 26, weight: 700, align: 'center', color: level === 'danger' ? DANGER : WARN });
      y += 32;
    }
    this.ctx.globalAlpha = this.alpha;
  }
}
