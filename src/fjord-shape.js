// The shape of the fjord, the way from the land of giants to the mountains: sea water at height 0
// between high cliffs, with stacks, arches, a sea cave, a hanging valley and a cleft, and toward the
// mountains more and more ice. No drawing here, and no three: threads use it too.
//
// You come from the giants at z -2800 and fly toward +z. At x 9600 it ends as meet() in
// src/layout.js says. Beside the cliffs the land is a height field (land), the cliffs and all that
// stands in the water are a shape measured on a grid (SHAPE).
import { fbm, smoothstep, mulberry32 } from './noise.js';
import { clamp, mix, softMax, softMin, noise3, smoothLine, near, boxOf, tubeDistance } from './sdf.js';
import { plateau, meet, FJORD } from './layout.js';
import { ground } from './forest-shape.js';
import { land as mountainLand } from './mountains-shape.js';

const CELL = 12;
export const ROCK_AREA = { x0: 9576, x1: 13800, z0: -2824, z1: 8120, y0: -24, y1: 936 };

// ---- The cuts into the land ----

// Walls: how far out, and how high as a share of the land's height there.
const CLIFF = [[0, 0], [5, 0.07], [14, 0.2], [26, 0.37], [58, 0.42], [76, 0.62], [112, 0.67], [138, 0.86], [190, 0.95], [236, 1]];
const HIGH = [[0, 0], [8, 0.16], [17, 0.42], [40, 0.5], [54, 0.86], [92, 1]];
const NARROW = [[0, 0], [1, 0.3], [-1, 0.45], [3, 0.7], [12, 0.9], [34, 1]];

// at: x, z, half width, how wide the wall's steps are, unused, height of the floor.
export const CUTS = {
  main: {
    wall: CLIFF, rim: 236, rough: 1,
    at: [
      [13200, -3700, 135, 1, 0, -40], [12960, -2700, 140, 1, 0, -40], [12560, -1750, 150, 1, 0, -40], [12240, -820, 185, 1, 0, -40], [12440, 200, 200, 1, 0, -40],
      [12900, 1100, 215, 1, 0, -40], [12960, 2000, 235, 1, 0, -40], [12420, 2850, 205, 1, 0, -40], [11930, 3700, 200, 1, 0, -40], [11900, 4700, 250, 1, 0, -40],
      [11830, 5620, 270, 1, 0, -40], [11280, 6500, 285, 1, 0, -40], [10460, 7030, 300, 0.9, 0, -40], [9600, 7300, 262, 0.7, 0, -40], [8900, 7380, 262, 0.7, 0, -40],
    ],
  },
  // High above the water, on the outer side: it cuts the second bend. Water falls out of both ends.
  hanging: {
    wall: HIGH, rim: 92, rough: 0.5,
    at: [
      [12900, 2240, 70, 1, 0, 200], [12860, 2620, 46, 1, 0, 262], [12740, 3150, 40, 1, 0, 292], [12590, 3750, 44, 1, 0, 300], [12560, 4350, 38, 1, 0, 296],
      [12420, 4900, 42, 1, 0, 276], [12130, 5330, 60, 1, 0, 226], [11990, 5480, 70, 1, 0, 200],
    ],
  },
  // The cleft on the inner side of the last bend. In three places it only fits a jet on its side.
  cleft: {
    wall: NARROW, rim: 34, rough: 0,
    at: [
      [11720, 4620, 44, 1, 0, -40], [11520, 4960, 26, 1, 0, -40], [11400, 5160, 19, 1, 0, -40], [11330, 5270, 8.8, 1, 0, -40], [11290, 5335, 8.8, 1, 0, -40], [11220, 5450, 20, 1, 0, -40],
      [11080, 5690, 21, 1, 0, -40], [11010, 5805, 8.6, 1, 0, -40], [10972, 5868, 8.6, 1, 0, -40], [10900, 5985, 20, 1, 0, -40], [10770, 6190, 20, 1, 0, -40], [10700, 6300, 8.6, 1, 0, -40], [10662, 6360, 8.6, 1, 0, -40],
      [10590, 6470, 22, 1, 0, -40], [10470, 6680, 44, 1, 0, -40],
    ],
  },
};

// Round ways through rock: x, y, z, radius.
export const TUBES = {
  // A sea cave through the headland inside the first bend, with a hall in the middle.
  cave: [[12330, 66, -260, 66], [12265, 64, 80, 50], [12215, 62, 480, 44], [12195, 66, 900, 46], [12200, 78, 1250, 84], [12210, 82, 1480, 104], [12215, 74, 1720, 78], [12225, 62, 2060, 46], [12245, 62, 2480, 48], [12300, 66, 2860, 62]],
  // From the hall up to the light: climb out, or dive in.
  chimney: [[12206, 90, 1420, 62], [12170, 176, 1240, 46], [12110, 330, 1010, 46], [12040, 500, 770, 50], [11965, 690, 510, 66], [11900, 850, 290, 90]],
};
const tubes = Object.values(TUBES).map((t) => Object.assign(smoothLine(t, 60), {}));
for (const t of tubes) t.box = boxOf(t);

// m outside the water of the main way, also far away from it (near only knows what is close).
const spine = smoothLine(CUTS.main.at, 240);
export function shore(x, z) {
  let best = Infinity;
  for (let i = 0; i < spine.length - 1; i++) {
    const [a, b] = [spine[i], spine[i + 1]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - a[2] - (b[2] - a[2]) * t);
  }
  return best;
}

// The land as if nothing was cut into it: the plateau, with mountains beside the water.
export function land(x, z, u = shore(x, z)) {
  const flat = plateau(x, z);
  if (x <= FJORD.x0 || x >= FJORD.x1 || z >= FJORD.z1) return flat;
  if (z <= FJORD.z0) return ground(x, z);
  const border = Math.min(x - FJORD.x0, FJORD.x1 - x, FJORD.z1 - z, z - FJORD.z0 + 200);
  let h = flat;
  if (u < 1700 && border > 0) {
    const wx = x + (fbm(x / 380, z / 380, 2, 401) - 0.5) * 220;
    const wz = z + (fbm(x / 380, z / 380, 2, 455) - 0.5) * 220;
    const big = fbm(wx / 760 + 4, wz / 760, 2, 91);
    const ridge = 1 - Math.abs(fbm(wx / 520, wz / 520, 4, 37) * 2 - 1);
    const rib = 1 - Math.abs(fbm(x / 300, z / 300, 5, 417) * 2 - 1); // sharp ribs and gullies, as in the mountains
    const up = smoothstep(150, 640, u) * (1 - smoothstep(700, 1500, u)) * smoothstep(0, 620, border);
    const tall = smoothstep(0.3, 0.66, big);
    h += up * (90 + 330 * tall + (ridge * ridge - 0.45) * 250);
    h += up * (rib - 0.7) * (170 + 230 * tall) * smoothstep(-1200, 2600, z + 900 * tall);
  }
  return z < -1900 ? mix(ground(x, z), h, smoothstep(FJORD.z0 + 120, -1900, z)) : h;
}

// ---- What stands in the water ----

// A wall of rock across the way, the door: a big arch, an eye high up, and a slit for a jet on its side.
export const DOOR = { x: 12515, z: -1640, turn: -0.4, thick: 26, top: 262, arch: { a: -42, wide: 60, high: 150 }, eye: { a: 42, y: 190, r: 23 }, slit: { a: 98, half: 9.6, y0: 0, y1: 176 } };
const doorAt = (x, z) => {
  const [dx, dz] = [x - DOOR.x, z - DOOR.z];
  return [dx * Math.cos(DOOR.turn) - dz * Math.sin(DOOR.turn), dx * Math.sin(DOOR.turn) + dz * Math.cos(DOOR.turn)];
};
const fromDoor = (a, y, b) => [DOOR.x + a * Math.cos(DOOR.turn) + b * Math.sin(DOOR.turn), y, DOOR.z - a * Math.sin(DOOR.turn) + b * Math.cos(DOOR.turn)];

// Giant icebergs. a: across, b: along, both half sizes. turn: which way b points. tube: a way through
// in its own coordinates (a, y, b, radius).
export const BERGS = [
  { name: 'table', x: 12015, z: 4230, a: 96, b: 160, top: 142, turn: 0.05, tube: [[-20, 56, -230, 44], [-8, 54, -90, 35], [22, 56, 60, 34], [4, 56, 230, 44]] },
  { name: 'arch', x: 11640, z: 5900, a: 150, b: 42, top: 188, turn: -0.42, arch: { a: 22, wide: 62, high: 128 }, peak: { a: -105, y: 70 } },
  { name: 'split', x: 10660, z: 6900, a: 150, b: 120, top: 172, turn: -1.02, slit: { a: 18, half: 8.2, lean: 0.24 } },
];
export const inBerg = (g, a, y, b) => [g.x + a * Math.cos(g.turn) + b * Math.sin(g.turn), y, g.z - a * Math.sin(g.turn) + b * Math.cos(g.turn)];
for (const g of BERGS) {
  if (!g.tube) continue;
  g.line = smoothLine(g.tube.map(([a, y, b, r]) => [...inBerg(g, a, y, b), r]), 24);
  g.line.box = boxOf(g.line);
}

// ---- Ways through, as points a jet can follow. What stands in the water leaves them free. ----


const cutLine = (name, over, from = 0, to = Infinity) => CUTS[name].at.slice(from, to).map(([x, z, , , , floor]) => [x, Math.max(0, floor) + over, z]);
const [T, A, S] = BERGS;
export const WAYS = {
  main: [[13130, 150, -3500], [12960, 120, -2700], [12700, 110, -2060], fromDoor(-42, 74, -150), fromDoor(-42, 70, 0), fromDoor(-42, 74, 150), [12250, 90, -900], [12390, 92, 100], [12800, 96, 900], [12990, 100, 1700], [12780, 100, 2450],
    [12200, 96, 3150], [11790, 110, 3800], [11730, 110, 4350], [11830, 104, 5050], inBerg(A, 22, 70, -260), inBerg(A, 22, 62, 0), inBerg(A, 22, 74, 240), [11080, 100, 6480], [10500, 110, 6780], [10050, 110, 7060], [9640, 110, 7280]],
  eye: [fromDoor(60, 176, -520), fromDoor(44, 188, -200), fromDoor(42, 190, 0), fromDoor(36, 186, 200), fromDoor(-10, 160, 480)],
  cave: [[12380, 84, -900], [12350, 70, -480], ...TUBES.cave.slice(0, 5).map(([x, y, z]) => [x, y, z]), [12210, 74, 1480], ...TUBES.cave.slice(6).map(([x, y, z]) => [x, y, z]), [12200, 84, 3160], [12010, 110, 3500]],
  chimney: [[12350, 70, -480], ...TUBES.cave.slice(0, 4).map(([x, y, z]) => [x, y, z]), [12200, 74, 1190], [12206, 80, 1420], [12215, 74, 1720]],
  hanging: [[12900, 120, 1300], [12950, 230, 1800], ...cutLine('hanging', 62), [11880, 240, 5700], [11780, 170, 6050]],
  table: [inBerg(T, -20, 80, -620), inBerg(T, -20, 58, -300), ...T.tube.map(([a, y, b]) => inBerg(T, a, y, b)), inBerg(T, 0, 60, 330), inBerg(T, 0, 90, 620)],
};
// Dive in from above or climb out to the sky.
export const CLIMBS = {
  out: [[12225, 62, 2060], [12215, 70, 1720], [12206, 88, 1430], ...TUBES.chimney.slice(1).map(([x, y, z]) => [x, y, z]), [11830, 980, 80], [11770, 1080, -200]],
};
// Only for a jet on its side.
export const SLITS = {
  door: [-420, -200, -90, 0, 90, 200, 420].map((b) => fromDoor(98 - Math.max(0, Math.abs(b) - 200) * 0.2, 80, b)),
  cleft: [[11800, 90, 3900], [11760, 90, 4300], ...cutLine('cleft', 90), [10330, 90, 6900]],
  split: [-480, -240, -120, 0, 120, 240, 480].map((b) => inBerg(S, 18, 74, b)),
};
const kept = [...Object.values(WAYS), ...Object.values(SLITS)].flatMap((w) => smoothLine(w.map((p) => [...p, 1]), 40)).filter((p) => p[1] < 330);

// Towers of rock in the southern half: hard ones left standing in the sea. Blocks of ice in the north.
export const STACKS = [];
export const BLOCKS = [];
{
  const rand = mulberry32(2207);
  const free = (x, z, room) => kept.every((p) => Math.hypot(p[0] - x, p[2] - z) > room)
    && Math.abs(doorAt(x, z)[1]) > 230 - (Math.abs(x - DOOR.x) > 400 ? 1e4 : 0)
    && BERGS.every((g) => Math.hypot(g.x - x, g.z - z) > Math.max(g.a, g.b) + room + 40);
  for (let tries = 0; tries < 9000 && STACKS.length < 24; tries++) {
    const [a, b] = [Math.floor(rand() * (spine.length - 1)), rand()];
    const p = spine[a];
    const q = spine[a + 1];
    const side = (rand() * 2 - 1) * (p[2] + 10);
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    const l = Math.hypot(dx, dz);
    const [x, z] = [p[0] + dx * b - (dz / l) * side, p[1] + dz * b + (dx / l) * side];
    const r = 13 + 21 * rand() ** 1.6;
    if (z < -1300 || z > 3350 || !free(x, z, r + 34) || STACKS.some((s) => Math.hypot(s.x - x, s.z - z) < 92 + r + s.r)) continue;
    STACKS.push({ x, z, r, top: 90 + r * 5 + rand() * 90, seed: rand() * 100 });
  }
  for (let tries = 0; tries < 9000 && BLOCKS.length < 34; tries++) {
    const a = Math.floor(rand() * (spine.length - 1));
    const p = spine[a];
    const q = spine[a + 1];
    const b = rand();
    const side = (rand() * 2 - 1) * (p[2] - 20);
    const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
    const l = Math.hypot(dx, dz);
    const [x, z] = [p[0] + dx * b - (dz / l) * side, p[1] + dz * b + (dx / l) * side];
    const s = 13 + 26 * rand() ** 2;
    if (z < 3500 + rand() * 900 || x < 9680 || !free(x, z, s * 1.4 + 30) || BLOCKS.some((o) => Math.hypot(o.x - x, o.z - z) < 78 + s + o.a)) continue;
    BLOCKS.push({ x, z, a: s, b: s * (0.8 + 0.7 * rand()), top: 10 + s * (0.5 + 1.5 * rand()), turn: rand() * 6.28, tip: (rand() - 0.5) * 0.5, tip2: (rand() - 0.5) * 0.4 });
  }
}

// ---- The distance to all of it ----

const lineAt = (cut, n, top) => {
  const out = new Float64Array(cut.wall.length * 2);
  cut.wall.forEach(([u, s], i) => {
    out[i * 2] = u * n.k;
    out[i * 2 + 1] = n.floor + s * (Math.max(top, n.floor + 20) + 2 - n.floor);
  });
  return out;
};
// Distance to a wall's line, in the plane across the way. More than 0 in the open.
function wallDistance(line, u, y) {
  const n = line.length;
  const last = line[n - 2];
  const top = line[n - 1];
  let best = Infinity;
  let edge = 0;
  for (let i = 0; i < n - 2; i += 2) {
    const [ax, ay] = [line[i], line[i + 1]];
    const dx = line[i + 2] - ax;
    const dy = line[i + 3] - ay;
    const t = clamp(((u - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    best = Math.min(best, (u - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
    if (y > ay && y <= ay + dy) edge = ax + (dx * (y - ay)) / dy;
  }
  if (y > top) edge = last;
  best = Math.sqrt(Math.min(best, Math.max(0, u - line[0]) ** 2 + (y - line[1]) ** 2, (u - last) ** 2 + Math.max(0, top - y) ** 2));
  return y > line[1] && u < edge ? best : -best;
}

// m outside the rim of the nearest cut. Up to BAND the surface comes from the grid, from there on
// from the height field, which begins a little earlier under it.
export const BAND = 130;
export const INNER = 62;
export function band(x, z, u = shore(x, z)) {
  let d = u - CUTS.main.rim;
  for (const name of ['hanging', 'cleft']) {
    const n = near(CUTS[name], x, z);
    d = Math.min(d, n.off - n.w - CUTS[name].rim);
  }
  // Where the chimney comes out.
  return Math.min(d, Math.hypot(x - 11958, z - 490) - 130);
}

export function column(x, z) {
  const u = shore(x, z);
  const c = { x, z, land: land(x, z, u), cuts: [], solids: [], tubes: [], band: band(x, z, u) };
  const spur = (fbm(x / 230, z / 230, 3, 31) - 0.5) * 2;
  const small = (fbm(x / 60, z / 60, 2, 77) - 0.5) * 2;
  for (const cut of Object.values(CUTS)) {
    const n = near(cut, x, z);
    if (n.off - n.w < 600) c.cuts.push({ u0: n.off - n.w, k: n.k, rough: cut.rough, line: lineAt(cut, n, c.land), spur, small });
  }
  for (const t of tubes) {
    if (x < t.box[0] - 190 || x > t.box[1] + 190 || z < t.box[2] - 190 || z > t.box[3] + 190) continue;
    // Only the pieces close by.
    const some = [];
    for (let i = 0; i < t.length - 1; i++) {
      const [a, b] = [t[i], t[i + 1]];
      if (Math.hypot(x - (a[0] + b[0]) / 2, z - (a[2] + b[2]) / 2) < Math.max(a[3], b[3]) + 230) some.push(a, b);
    }
    if (some.length) c.tubes.push(some);
  }
  for (const s of STACKS) if (Math.hypot(x - s.x, z - s.z) < s.r * 1.4 + 230) c.solids.push({ stack: s, off: Math.hypot(x - s.x, z - s.z) });
  for (const [list, reach] of [[BLOCKS, 230], [BERGS, 230]]) {
    for (const g of list) {
      const [dx, dz] = [x - g.x, z - g.z];
      if (Math.hypot(dx, dz) > Math.hypot(g.a, g.b) + reach) continue;
      c.solids.push({ ice: g, a: dx * Math.cos(g.turn) - dz * Math.sin(g.turn), b: dx * Math.sin(g.turn) + dz * Math.cos(g.turn) });
    }
  }
  const [a, b] = doorAt(x, z);
  if (Math.abs(b) < 260 && Math.abs(a) < 480) c.door = [a, b];
  return c;
}

// Ice: fluted sides, a notch at the water, and flat faces where it broke.
function iceDistance({ ice: g, a, b }, x, y, z) {
  const big = Boolean(g.name);
  const tilt = big ? (a * 0.05 + b * 0.02) : a * g.tip + b * g.tip2;
  const lean = big ? 0.06 : 0.1;
  const flute = big ? (noise3(a / 17, y / 90, b / 17) - 0.5) * 11 + (noise3(a / 46, y / 46, b / 46) - 0.5) * 18 : 0;
  const notch = 5 * Math.exp(-(((y - 3) / 5) ** 2));
  let d = softMax(softMax(Math.abs(a) - g.a + y * lean, Math.abs(b) - g.b + y * lean, 8) + flute + notch, y - g.top - tilt - (big ? (noise3(a / 38, 3, b / 38) - 0.5) * 16 : 0), 6);
  if (!big) return Math.max(d, (Math.abs(a) + Math.abs(b)) * 0.74 - (g.a + g.b) * 0.62); // broken corners
  if (g.peak) d = softMin(d, softMax(Math.hypot(a - g.peak.a, b) - 52 + (y - 60) * 0.22 + flute, y - g.top - g.peak.y, 8), 24);
  if (g.arch) {
    const w = Math.abs(a - g.arch.a);
    d = softMax(d, y < 50 ? g.arch.wide - w : (1 - Math.hypot(w / g.arch.wide, (y - 50) / (g.arch.high - 50))) * g.arch.wide, 10);
  }
  if (g.slit) d = softMax(d, (g.slit.half - Math.abs(a - g.slit.a - (y - 74) * g.slit.lean)) * 0.97, 5);
  if (g.line) d = softMax(d, tubeDistance(g.line, x, y, z), 9);
  return d;
}

// A jet may meet land here, so in the first 120 m both are the same ground (see land).
export function airAt(c, y) {
  const { x, z } = c;
  const over = y - c.land;
  // Away from the cuts the height field is the land. Here only what shades the sky is needed.
  if (c.band > BAND + 150 && !c.tubes.length) return over < -115 ? -1e4 : 1e4;
  let air = over * 0.8;
  const high = clamp((y - 10) / 420, 0, 1);
  for (const { u0, k, rough, line, spur, small } of c.cuts) {
    const u = u0 - rough * (spur * (8 + 42 * high) * k + small * (4 + 9 * high));
    air = softMax(air, wallDistance(line, u, y), 12);
  }
  for (const t of c.tubes) {
    const d = inTube(t, x, y, z);
    air = softMax(air, d > -20 ? d + (noise3(x / 30, y / 30, z / 30) - 0.5) * 8 : d, 14);
  }
  const calm = c.cuts.some((p) => p.rough === 0 && p.u0 < 60);
  if (Math.abs(air) < 14 && !calm) {
    // Granite: tall slabs, split along the wall.
    const out = z > -2790 ? 1 : 0;
    air += out * ((noise3(x / 26, y / 64, z / 26) - 0.5) * 9 + (noise3(x / 11, y / 30, z / 11) - 0.5) * 3) * smoothstep(-2, 12, y + 4) * smoothstep(-2790, -2500, z);
  }
  // At both ends the ground fits what comes next.
  if (z < -2600) air = mix((y - c.land) * 0.7, air, smoothstep(-2770, -2600, z));
  if (x < 9860) air = mix(air, (y - meet(z) - (x < 9598 ? -3 : 0)) * 0.3, smoothstep(9860, 9612, x));
  for (const s of c.solids) {
    let d;
    if (s.stack) {
      const n = s.stack;
      if (s.off > n.r * 1.5 + 90) d = s.off - n.r * 1.5 - 30;
      else {
        const up = clamp(y / n.top, 0, 1);
        const foot = 14 * Math.exp(-Math.max(0, y) / 16) - 5 * Math.exp(-(((y - 6) / 6) ** 2));
        const side = (noise3(x / 13 + n.seed, y / 60, z / 13) - 0.5) * 11 + (noise3(x / 30, y / 34, z / 30) - 0.5) * 12;
        d = Math.max(s.off - n.r * mix(1.3, 0.74, up) - foot + side, y - n.top + (x - n.x) * 0.4 * Math.sin(n.seed) + (z - n.z) * 0.4 * Math.cos(n.seed));
      }
    } else d = iceDistance(s, x, y, z);
    air = softMin(air, d, 5);
  }
  if (c.door) {
    const [a, b] = c.door;
    const D = DOOR;
    const rough = Math.abs(b) < 60 ? (noise3(x / 28, y / 36, z / 28) - 0.5) * 12 : 0;
    const wall = Math.max(Math.abs(b) - D.thick - Math.max(0, 70 - y) * 0.12, y - D.top - 22 * Math.sin(a / 60) - (a / 34) ** 2 * 0.6) + rough;
    const w = Math.abs(a - D.arch.a);
    const arch = y < 80 ? D.arch.wide - w : (1 - Math.hypot(w / D.arch.wide, (y - 80) / (D.arch.high - 80))) * D.arch.wide;
    const eye = D.eye.r - Math.hypot(a - D.eye.a, y - D.eye.y);
    const slit = Math.min(D.slit.half - Math.abs(a - D.slit.a), D.slit.y1 - y);
    air = softMin(air, softMax(softMax(wall, Math.min(arch, 90), 8), Math.max(eye, slit), 4), 10);
  }
  return air;
}

// How deep inside the pieces of a tube, given as pairs of ends.
function inTube(some, x, y, z) {
  let best = -Infinity;
  for (let i = 0; i < some.length; i += 2) {
    const [a, b] = [some[i], some[i + 1]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    const d = a[3] + (b[3] - a[3]) * t - Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
    if (d > best) best = d;
  }
  return best;
}

// How much a corner belongs to the ice.
export function iceAt(x, y, z) {
  let d = 20;
  for (const g of [...BLOCKS, ...BERGS]) {
    const [dx, dz] = [x - g.x, z - g.z];
    if (Math.hypot(dx, dz) > Math.hypot(g.a, g.b) + 40) continue;
    d = Math.min(d, iceDistance({ ice: g, a: dx * Math.cos(g.turn) - dz * Math.sin(g.turn), b: dx * Math.sin(g.turn) + dz * Math.cos(g.turn) }, x, y, z));
  }
  return d < 7 ? 1 : 0;
}

// The land beside the cliffs takes sun away too, also the mountains behind the border, because the sun
// stands there. A rough picture of them is enough.
const ROUGH = 64;
const WEST = FJORD.x0 - 30 * ROUGH;
let hills = null;
export function hillAt(x, z) {
  const nx = Math.ceil((FJORD.x1 - WEST) / ROUGH) + 1;
  const nz = Math.ceil((FJORD.z1 - FJORD.z0) / ROUGH) + 1;
  if (!hills) {
    hills = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const [px, pz] = [WEST + i * ROUGH, FJORD.z0 + j * ROUGH];
        let h = -200;
        if (px < FJORD.x0) h = pz > 4700 ? Math.max(...mountainLand(px, pz)) : plateau(px, pz);
        else if (band(px, pz) > 40) h = land(px, pz);
        hills[j * nx + i] = h;
      }
    }
  }
  const u = clamp((x - WEST) / ROUGH, 0, nx - 1.001);
  const v = clamp((z - FJORD.z0) / ROUGH, 0, nz - 1.001);
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const o = j * nx + i;
  return mix(mix(hills[o], hills[o + 1], u - i), mix(hills[o + nx], hills[o + nx + 1], u - i), v - j);
}

export const SHAPE = {
  area: ROCK_AREA,
  cell: CELL,
  tall: true,
  column,
  airAt,
  skin: () => ({
    // Outside the band only the caves are real.
    skip: (p) => p.x < 9580 || (band(p.x, p.z) > BAND && (p.y > land(p.x, p.z) - 40 || tubes.every((t) => tubeDistance(t, p.x, p.y, p.z) < -20))),
    shade: (x, y, z) => (y - hillAt(x, z)) * (x < FJORD.x0 ? 0.6 : 0.7),
    more: (p) => [iceAt(p.x, p.y, p.z)],
  }),
};
