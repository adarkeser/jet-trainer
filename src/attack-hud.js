// The attack helicopter's HUD from the pilot's seat, after BF6's attack helicopter. A small cross
// stays on the nose. A tall I shows where the rockets hit. The 30 mm gun is the gunner's.
// All sizes are in pixels on a screen 1125 high, measured on BF6.
import * as THREE from 'three';
import { cross, dot, hitMarks } from './helmet-hud.js';

const INK = '#74f2fa';
const DARK = 'rgba(8, 40, 46, 0.9)';
const WARN = '#ffb547';
const DEG = Math.PI / 180;
const MONO = "'B612 Mono', ui-monospace, monospace";
const UP = new THREE.Vector3(0, 1, 0);

const HEADING = { y: -287, perDeg: 4.65, half: 60 }; // the strip over the sight
const HORIZON = { half: 462, dash: 19.5, fade: [165, 210], top: -212, bottom: 190 }; // it stays between the strip and the box
// Height above the ground. The lower half of the scale is finer: that is where you fight.
const HEIGHT = { x: 285, half: 176, low: 300, high: 1500 };
const HEIGHT_TICKS = [[0, 14], [50, 5], [100, 9], [150, 5], [200, 9], [250, 5], [300, 14], [900, 9], [1500, 12]]; // m, half width
const BOX = { w: 88, top: 213, bottom: 267, zero: 235 }; // stick and yaw
const ROWS = { x: 251, y: 232, gap: 32.5 }; // the lines of text on both sides of the box
const ROCKET = { half: 26, bar: 14, gap: 2.5 }; // BF6's is 46 and 25, which was huge here

const _flat = new THREE.Vector3();
const _side = new THREE.Vector3();
const _dir = new THREE.Vector3();

export function drawAttackHud(hud, s) {
  const { ctx } = hud;
  const u = Math.max(0.62, Math.min(1.5, hud.h / 1125));
  const X = (v) => hud.w / 2 + v * u;
  const Y = (v) => hud.h / 2 + v * u;
  const write = (str, x, y, { size = 17, align = 'left', color = INK } = {}) => {
    ctx.font = `400 ${Math.max(11, Math.round(size * u))}px ${MONO}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, X(x), Y(y));
  };
  const pen = { hud, ctx, s, u, X, Y, write };
  ctx.save();
  ctx.lineWidth = Math.max(1.3, 2 * u);
  ctx.strokeStyle = ctx.fillStyle = INK;
  horizon(pen);
  heading(pen);
  height(pen);
  controls(pen);
  flight(pen);
  weapons(pen);
  sights(pen);
  ctx.restore();
}

// A dashed line on the real horizon, ahead of the nose. It leaves when the nose is far above or below.
function horizon({ hud, ctx, s, u, X, Y }) {
  const nose = hud.dirPoint(s.camera, s.fm.fwd);
  _flat.set(s.fm.fwd.x, 0, s.fm.fwd.z);
  if (!nose || _flat.lengthSq() < 1e-4) return;
  _flat.normalize();
  _side.crossVectors(_flat, UP);
  const at = hud.dirPoint(s.camera, _flat);
  const next = hud.dirPoint(s.camera, _dir.copy(_flat).addScaledVector(_side, 0.05).normalize());
  if (!at || !next) return;
  const [near, far] = HORIZON.fade;
  const off = Math.hypot(at[0] - nose[0], at[1] - nose[1]) / u;
  if (off >= far) return;
  const long = Math.hypot(next[0] - at[0], next[1] - at[1]) || 1;
  const k = (HORIZON.half * u) / long;
  const dx = (next[0] - at[0]) * k;
  const dy = (next[1] - at[1]) * k;
  const { half, top, bottom } = HORIZON;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X(-half), Y(top), 2 * half * u, (bottom - top) * u);
  ctx.clip();
  ctx.globalAlpha *= Math.min(1, (far - off) / (far - near));
  ctx.setLineDash([HORIZON.dash * u, HORIZON.dash * u]);
  // From the middle out, so the dashes stay the same on both sides.
  ctx.lineDashOffset = (HORIZON.dash / 2) * u;
  hud.line(at, [at[0] + dx, at[1] + dy]);
  hud.line(at, [at[0] - dx, at[1] - dy]);
  ctx.restore();
}

function triangle(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

function heading({ hud, ctx, s, u, X, Y, write }) {
  const { y, perDeg, half } = HEADING;
  const { fwd, position: me } = s.fm;
  const now = Math.atan2(fwd.x, -fwd.z) / DEG;
  const w = half * perDeg;
  triangle(ctx, [[X(-10), Y(y - 15)], [X(10), Y(y - 15)], [X(0), Y(y - 5)]]);
  hud.line([X(-w), Y(y)], [X(w), Y(y)]);
  ctx.save();
  // Numbers slide out under the ends of the strip.
  ctx.beginPath();
  ctx.rect(X(-w - 9), Y(y - 2), (2 * w + 18) * u, 80 * u);
  ctx.clip();
  for (let i = Math.ceil((now - half - 5) / 7.5); i * 7.5 <= now + half + 5; i++) {
    const x = (i * 7.5 - now) * perDeg;
    if (Math.abs(x) <= w) hud.line([X(x), Y(y)], [X(x), Y(y + (i % 2 ? 6 : 12))]);
    if (i % 4 === 0) write(String((((i * 7.5) % 360) + 360) % 360), x, y + 34, { size: 20, align: 'center' });
  }
  ctx.fillStyle = INK;
  ctx.globalAlpha *= 0.8;
  for (let i = Math.ceil((now - half) / 3.75); i * 3.75 <= now + half; i++) dot(ctx, X((i * 3.75 - now) * perDeg), Y(y + 60), 1.1 * u);
  ctx.restore();
  // A diamond in the direction of each place on the map.
  for (const site of s.sites ?? []) {
    const to = Math.atan2(site.x - me.x, -(site.z - me.z)) / DEG;
    const x = ((((to - now) % 360) + 540) % 360 - 180) * perDeg;
    if (Math.abs(x) > w) continue;
    ctx.fillStyle = INK;
    triangle(ctx, [[X(x - 8), Y(y + 60)], [X(x), Y(y + 52)], [X(x + 8), Y(y + 60)], [X(x), Y(y + 68)]]);
    ctx.fillStyle = DARK;
    triangle(ctx, [[X(x - 3.5), Y(y + 58)], [X(x + 3.5), Y(y + 58)], [X(x), Y(y + 64)]]);
  }
}

function height({ hud, ctx, s, X, Y, u, write }) {
  const { x, half, low, high } = HEIGHT;
  const at = (m) => (m < low ? half - (half * m) / low : -half * Math.min(1, (m - low) / (high - low)));
  hud.line([X(x), Y(-half)], [X(x), Y(half)]);
  for (const [m, w] of HEIGHT_TICKS) hud.line([X(x - w), Y(at(m))], [X(x + w), Y(at(m))]);
  const agl = Math.max(0, s.agl);
  const y = at(agl);
  ctx.fillStyle = INK;
  triangle(ctx, [[X(x - 35), Y(y - 10)], [X(x - 23), Y(y)], [X(x - 35), Y(y + 10)]]);
  ctx.strokeRect(X(x + 20), Y(y - 13), 72 * u, 26 * u);
  write(String(Math.round(agl)), x + 56, y + 1, { align: 'center' });
}

// The box under the sight: the dot is the stick (pitch and roll), the ball on top is the yaw.
function controls({ hud, ctx, s, u, X, Y, write }) {
  const { w, top, bottom, zero } = BOX;
  const { pitch, roll, yaw } = s.cmd;
  ctx.strokeRect(X(-w), Y(top), 2 * w * u, (bottom - top) * u);
  ctx.strokeRect(X(-26), Y(zero - 11), 52 * u, 22 * u);
  hud.line([X(-w), Y(zero)], [X(-w + 9), Y(zero)]);
  hud.line([X(w), Y(zero)], [X(w - 9), Y(zero)]);
  hud.line([X(0), Y(top)], [X(0), Y(zero - 11)]);
  hud.line([X(0), Y(bottom)], [X(0), Y(bottom - 9)]);
  for (const side of [-11, 11]) hud.line([X(side), Y(top)], [X(side), Y(top - 18)]);
  ctx.fillStyle = INK;
  const reach = pitch > 0 ? zero - top - 6 : bottom - zero - 6;
  dot(ctx, X(roll * (w - 7)), Y(zero - pitch * reach), 6 * u);
  dot(ctx, X(yaw * (w - 7)), Y(top - 9), 6 * u);
  write(`G${s.fm.g.toFixed(1)}`, -w - 26, top + 10, { align: 'right' });
}

function flight({ ctx, s, u, X, Y, write }) {
  const { x, y, gap } = ROWS;
  const { landed, climb } = s.heli;
  const sinking = !landed && climb < -6 && s.agl < 60;
  write(`${Math.round(s.fm.kmh)} KM/H`, -x, y, { align: 'right' });
  write(landed ? 'LANDED' : Math.abs(climb) < 0.5 ? 'LEVEL' : `${climb > 0 ? 'CLIMB' : 'SINK'} ${Math.abs(climb).toFixed(0)} M/S`,
    -x, y + gap, { align: 'right', color: sinking ? WARN : INK });
  if (!s.skill) return;
  // What this helicopter can do on X, with a bar while it gets ready again.
  const { name, active, left, ready } = s.skill;
  const row = y + 2 * gap;
  write(`${name.toUpperCase()} ${active ? 'ON' : left ? Math.ceil(left) : 'RDY'}`, -x, row, { align: 'right', color: active ? WARN : INK });
  if (left) {
    const w = 90 * ready;
    ctx.fillStyle = active ? WARN : INK;
    ctx.fillRect(X(-x - w), Y(row + 11), w * u, 2.5 * u);
  }
}

// The rockets with a thin bar for reloading, and who sits at the gun.
function weapons({ ctx, s, u, X, Y, write }) {
  const { x, y, gap } = ROWS;
  const { rockets: r } = s;
  write(r.reloading ? `${r.short} RELOAD` : `${r.short} RKT ${r.ammo}/${r.capacity}`, x, y);
  if (r.reloading) {
    ctx.fillStyle = WARN;
    ctx.fillRect(X(x), Y(y + 11), 120 * u * r.reload, 2.5 * u);
  }
  write(s.heli.gunner ? `30MM ${s.heli.gunner.toUpperCase()}` : 'NO GUNNER', x, y + gap);
  write(s.flares.left ? `FLR ${Math.ceil(s.flares.left)}` : 'FLR RDY', x, y + 2 * gap);
}

function sights({ hud, ctx, s, u }) {
  const nose = hud.dirPoint(s.camera, s.fm.fwd);
  if (nose) {
    cross(hud, nose[0], nose[1], 7 * u, 18 * u);
    dot(ctx, nose[0], nose[1], 1.6 * u);
  }
  const at = hud.project(s.camera, s.gunPoint);
  if (!at) return;
  const [x, y] = at;
  const r = s.rockets;
  ctx.save();
  ctx.lineWidth = Math.max(1.4, 2.2 * u);
  // The middle of the I is where the rocket hits.
  const { half, bar, gap } = ROCKET;
  ctx.globalAlpha *= r.reloading ? 0.4 : 1;
  hud.line([x, y - (half - gap) * u], [x, y + (half - gap) * u]);
  for (const end of [-half, half]) {
    for (const side of [-1, 1]) hud.line([x + side * gap * u, y + end * u], [x + side * bar * u, y + end * u]);
  }
  ctx.restore();
  hitMarks(hud, s, x, y, u, INK, 48);
}
