// The scout helicopter's HUD from the pilot's seat, after BF6's scout helicopter. A small cross
// stays on the nose. A bigger sight shows where the shots really go: a wide open cross for the
// guns, an I for the rockets. With missiles four marks move with the nose, as in the jets. All sizes are in pixels on a screen 1125 high, measured on BF6.
const INK = '#f6f3c8';
const WARN = '#ffb547';
const DANGER = '#ff5d4d';
const DEG = Math.PI / 180;
const MONO = "'B612 Mono', ui-monospace, monospace";

const HEADING = { y: -268, perDeg: 4.45, half: 56 }; // the strip over the sight
const HEIGHT = { x: 278, bottom: 170, tick: 31, metres: 50, ticks: 11 }; // the scale on the right
const BOX = { y: 229, w: 84, h: 27 }; // stick and yaw, half sizes
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// A cross with an open middle, from r0 to r1.
export function cross(hud, x, y, r0, r1) {
  for (const [a, b] of SIDES) hud.line([x + a * r0, y + b * r0], [x + a * r1, y + b * r1]);
}

export function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawHelmetHud(hud, s) {
  const { ctx } = hud;
  const u = Math.max(0.62, Math.min(1.5, hud.h / 1125));
  const cx = hud.w / 2;
  const cy = hud.h / 2;
  const X = (v) => cx + v * u;
  const Y = (v) => cy + v * u;
  const write = (str, x, y, { size = 20, align = 'left', color = INK, alpha = 1 } = {}) => {
    ctx.globalAlpha = alpha;
    ctx.font = `400 ${Math.max(11, Math.round(size * u))}px ${MONO}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, X(x), Y(y));
    ctx.globalAlpha = 1;
  };
  ctx.save();
  ctx.lineWidth = Math.max(1.3, 2 * u);
  ctx.strokeStyle = ctx.fillStyle = INK;

  heading(hud, s, u, X, Y, write);
  height(hud, s, u, X, Y, write);
  controls(hud, s, u, X, Y, write);

  const kmh = Math.round(s.fm.kmh);
  const climb = s.heli.climb;
  const sinking = !s.heli.landed && climb < -6 && s.agl < 60;
  write(`${kmh} KM/H`, -240, 221, { align: 'right' });
  write(s.heli.landed ? 'LANDED' : Math.abs(climb) < 0.5 ? 'LEVEL' : `${climb > 0 ? 'CLIMB' : 'SINK'} ${Math.abs(climb).toFixed(0)} M/S`,
    -240, 252, { align: 'right', color: sinking ? WARN : INK });
  weapons(s, u, X, Y, write, ctx);
  sights(hud, s, u, X, Y);
  ctx.restore();
}

function heading(hud, s, u, X, Y, write) {
  const { ctx } = hud;
  const { y, perDeg, half } = HEADING;
  const { fwd } = s.fm;
  const now = Math.atan2(fwd.x, -fwd.z) / DEG;
  for (let i = Math.ceil((now - half) / 7.5); i * 7.5 <= now + half; i++) {
    const x = (i * 7.5 - now) * perDeg;
    hud.line([X(x), Y(y - (i % 2 ? 3 : 7))], [X(x), Y(y + (i % 2 ? 3 : 7))]);
    if (i % 4 === 0) write(String((((i * 7.5) % 360) + 360) % 360), x, y + 27, { align: 'center' });
  }
  for (let i = Math.ceil((now - half) / 3.75); i * 3.75 <= now + half; i++) dot(ctx, X((i * 3.75 - now) * perDeg), Y(y + 51), 1.1 * u);
  hud.line([X(-9), Y(y - 32)], [X(0), Y(y - 23)]);
  hud.line([X(9), Y(y - 32)], [X(0), Y(y - 23)]);
}

// Height above the ground. The bar grows from the bottom, one tick is 50 m.
function height(hud, s, u, X, Y, write) {
  const { x, bottom, tick, metres, ticks } = HEIGHT;
  const agl = Math.max(0, s.agl);
  const top = bottom - Math.min(agl / metres, ticks - 1) * tick;
  for (let i = 0; i < ticks; i++) {
    const y = bottom - i * tick;
    if (y < top || i === 0) hud.line([X(x - 6), Y(y)], [X(x + 6), Y(y)]);
  }
  hud.line([X(x), Y(bottom)], [X(x), Y(top)]);
  hud.line([X(x - 6), Y(top)], [X(x + 6), Y(top)]);
  hud.line([X(x + 35), Y(top - 10)], [X(x + 26), Y(top)]);
  hud.line([X(x + 35), Y(top + 10)], [X(x + 26), Y(top)]);
  write(String(Math.round(agl)), x - 30, top, { align: 'right' });
}

// The box under the sight: the dot is the stick (pitch and roll), the ball on top is the yaw.
function controls(hud, s, u, X, Y, write) {
  const { ctx } = hud;
  const { y, w, h } = BOX;
  const { pitch, roll, yaw } = s.cmd;
  ctx.strokeRect(X(-w), Y(y - h), 2 * w * u, 2 * h * u);
  ctx.strokeRect(X(-25), Y(y - 10), 50 * u, 20 * u);
  hud.line([X(-w), Y(y)], [X(-w + 9), Y(y)]);
  hud.line([X(w), Y(y)], [X(w - 9), Y(y)]);
  hud.line([X(0), Y(y + h)], [X(0), Y(y + h - 8)]);
  hud.line([X(-10), Y(y - h)], [X(-10), Y(y - h - 15)]);
  hud.line([X(10), Y(y - h)], [X(10), Y(y - h - 15)]);
  ctx.fillStyle = INK;
  dot(ctx, X(roll * (w - 6)), Y(y - pitch * (h - 6)), 5.5 * u);
  dot(ctx, X(yaw * (w - 6)), Y(y - h - 8), 5.5 * u);
  write(`G${s.fm.g.toFixed(1)}`, -w - 24, y - 17, { align: 'right' });
}

// The weapons on the right with an arrow at the one in use, and a bar for heat or reloading.
function weapons(s, u, X, Y, write, ctx) {
  const { gun, rockets: r, missiles: m } = s;
  const list = [
    [`${s.heli.gunShort} ${gun.overheated ? 'HOT' : 'READY'}`, !r.selected && !m.selected, gun.heat, gun.overheated ? DANGER : gun.heat > 0.75 ? WARN : INK],
    [`${r.short} RKT ` + (r.reloading ? 'RELOAD' : `${r.ammo}/${r.capacity}`), r.selected, r.reloading ? r.reload : 0, WARN],
  ];
  if (m.carried) list.push([m.ammo ? `MISSILE ${m.ammo}/${m.capacity}` : 'MISSILE RELOAD', m.selected, 0, INK]);
  write(s.flares.left ? `FLARES ${Math.ceil(s.flares.left)}` : 'FLARES READY', 240, 221 + list.length * 38, { alpha: s.flares.left ? 0.6 : 1 });
  list.forEach(([name, on, share, color], i) => {
    const y = 221 + i * 38;
    write(name, 240, y, { alpha: on ? 1 : 0.6 });
    if (on) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(X(224), Y(y - 6));
      ctx.lineTo(X(232), Y(y));
      ctx.lineTo(X(224), Y(y + 6));
      ctx.closePath();
      ctx.fill();
    }
    if (share > 0.01) {
      ctx.fillStyle = color;
      ctx.fillRect(X(240), Y(y + 14), 130 * u * share, 3 * u);
    }
  });
}

function sights(hud, s, u, X, Y) {
  const { ctx } = hud;
  const nose = hud.dirPoint(s.camera, s.fm.fwd);
  if (nose) {
    cross(hud, nose[0], nose[1], 6 * u, 18 * u);
    dot(ctx, nose[0], nose[1], 1.5 * u);
  }
  const at = hud.project(s.camera, s.gunPoint);
  if (!at) return;
  const [x, y] = at;
  const r = s.rockets;
  ctx.save();
  ctx.lineWidth = Math.max(1.6, 2.6 * u);
  if (s.missiles.selected) hud.missileSight(s, x, y);
  else if (r.selected) {
    // The middle of the I is where the rocket hits.
    ctx.globalAlpha = r.reloading ? 0.4 : 1;
    hud.line([x, y - 29 * u], [x, y + 29 * u]);
    for (const side of [-29, 29]) hud.line([x - 16 * u, y + side * u], [x + 16 * u, y + side * u]);
  } else {
    ctx.strokeStyle = s.gun.overheated ? DANGER : s.gun.heat > 0.75 ? WARN : INK;
    cross(hud, x, y, 27 * u, 39 * u);
  }
  ctx.restore();
  hitMarks(hud, s, x, y, u, INK);
}

// Hits and kills at the sight. below: how far under it the message is.
export function hitMarks(hud, s, x, y, u, ink, below = 62) {
  const { ctx } = hud;
  const kill = s.killAge < 0.35;
  if (s.hitAge < 0.15 || kill) {
    ctx.save();
    ctx.strokeStyle = kill ? DANGER : ink;
    ctx.lineWidth = (kill ? 3 : 2.2) * u;
    const [r0, r1] = kill ? [9, 24] : [9, 18];
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) hud.line([x + a * r0 * u, y + b * r0 * u], [x + a * r1 * u, y + b * r1 * u]);
    ctx.restore();
  }
  if (s.killAge < 1.6) hud.text(s.killText || 'Target destroyed', x, y + below * u, { size: 16, weight: 700, align: 'center', color: DANGER });
}
