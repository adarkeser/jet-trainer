// The gunner's sight in an attack helicopter: where the shells hit, how many are left, how far it can
// still turn, and what the helicopter around us does. Same ink as the pilot's (attack-hud.js), and sizes in
// pixels on a screen 1125 high.
import { cross, dot, hitMarks } from './helmet-hud.js';

const INK = '#74f2fa';
const WARN = '#ffb547';
const DEG = Math.PI / 180;
const MONO = "'B612 Mono', ui-monospace, monospace";
const FRAME = { w: 330, h: 200, corner: 34 }; // the four corners round the sight
const PLAN = { x: 0, y: 268, r: 40 }; // the helicopter from above, with the gun
const ROWS = { x: 250, y: 245, gap: 32.5 };

export function drawGunnerHud(hud, s) {
  const { ctx } = hud;
  const u = Math.max(0.62, Math.min(1.5, hud.h / 1125));
  const X = (v) => hud.w / 2 + v * u;
  const Y = (v) => hud.h / 2 + v * u;
  const { gunner, gun } = s;
  const write = (str, x, y, { size = 17, align = 'left', color = INK } = {}) => {
    ctx.font = `400 ${Math.max(11, Math.round(size * u))}px ${MONO}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, X(x), Y(y));
  };
  if (!gunner.riding) {
    hud.text(`Waiting for ${gunner.pilot}`, hud.w / 2, hud.h / 2 + 60, { size: 22, weight: 700, align: 'center', color: INK });
    return;
  }
  ctx.save();
  ctx.lineWidth = Math.max(1.3, 2 * u);
  ctx.strokeStyle = ctx.fillStyle = INK;

  const { w, h, corner } = FRAME;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      hud.line([X(a * w), Y(b * h)], [X(a * (w - corner)), Y(b * h)]);
      hud.line([X(a * w), Y(b * h)], [X(a * w), Y(b * (h - corner))]);
    }
  }

  // The helicopter from above, nose up, and how far the gun can go to each side.
  const { yaw, limits } = gunner;
  const [cx, cy, r] = [X(PLAN.x), Y(PLAN.y), PLAN.r * u];
  const up = (a) => -Math.PI / 2 - a; // left is positive, and on a canvas angles go the other way
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, up(limits[1] * DEG), up(limits[0] * DEG));
  ctx.stroke();
  ctx.globalAlpha = 1;
  hud.line([cx, cy - 11 * u], [cx, cy + 20 * u]);
  hud.line([cx - 9 * u, cy], [cx + 9 * u, cy]);
  hud.line([cx - 5 * u, cy + 20 * u], [cx + 5 * u, cy + 20 * u]);
  ctx.strokeStyle = gunner.atEdge ? WARN : INK;
  ctx.lineWidth = Math.max(2, 3.4 * u);
  hud.line([cx + Math.cos(up(yaw)) * r * 0.45, cy + Math.sin(up(yaw)) * r * 0.45], [cx + Math.cos(up(yaw)) * r, cy + Math.sin(up(yaw)) * r]);
  ctx.lineWidth = Math.max(1.3, 2 * u);
  ctx.strokeStyle = INK;

  const { x, y, gap } = ROWS;
  write(`${Math.round(s.fm.kmh)} KM/H`, -x, y, { align: 'right' });
  write(`${Math.max(0, Math.round(s.agl))} M`, -x, y + gap, { align: 'right' });
  write(gun.reloading ? '30MM RELOAD' : `30MM ${gun.ammo}/${gun.spec.magazine}`, x, y);
  if (gun.reloading) {
    ctx.fillStyle = WARN;
    ctx.fillRect(X(x), Y(y + 11), 120 * u * Math.min(1, gun.reloadT / gun.spec.reload), 2.5 * u);
  }
  if (gunner.atEdge) write('GUN LIMIT', x, y + gap, { color: WARN });

  // Where shells fired now will hit.
  const at = hud.project(s.camera, s.gunPoint);
  if (at) {
    ctx.strokeStyle = ctx.fillStyle = INK;
    ctx.globalAlpha = gun.reloading ? 0.4 : 1;
    cross(hud, at[0], at[1], 12 * u, 34 * u);
    dot(ctx, at[0], at[1], 1.6 * u);
  }
  ctx.restore();
  if (at) hitMarks(hud, s, at[0], at[1], u, INK);
}
