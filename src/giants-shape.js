// The shape of the land of giants. A giant crawled down to the water, drank, and never got up again. It
// lies with its chin in the lake, its ribs stand over the river, and the forest grew over it. Others
// came after it and died looking at it.
// Here are the bones, as distances, and the ways through them. No drawing here, and no three.
//
// The big one looks toward the forest (-x on the map). A skull is described in its own coordinates:
// f forward, u up, s to the side, in m, and then put on the map with a size and a turn.
import { smoothstep, mulberry32 } from './noise.js';
import { clamp, mix, softMin, softMax, noise3, smoothLine, boxOf, tubeDistance } from './sdf.js';
import { ground, groundBefore } from './forest-shape.js';

export const BONE_AREA = { x0: 9600, x1: 13440, z0: -8416, z1: -4096, y0: -20, y1: 556 };
const AWAY = 170; // m, further away than this only counts as far
const MID = -6400; // z, the valley's middle

const tube = (points, step = 20) => {
  const line = smoothLine(points, step);
  line.box = boxOf(line);
  return line;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// ---- Pieces: { box, d(x, y, z), grain } with d in m, less than 0 inside the bone ----
// grain(x, y, z): the place in the bone, m across, m across, m along it. Splits follow it.

const pieces = [];
const add = (box, d, grain) => pieces.push({ box, d, grain });
// Along the nearest of some tubes.
function along(lines) {
  const all = lines.map((l, n) => {
    const [a, b] = [l[0], l[l.length - 1]];
    const way = [0, 1, 2].map((i) => Math.abs(b[i] - a[i]));
    const least = way.indexOf(Math.min(...way));
    let far = n * 150;
    return l.map((p, i) => {
      const q = l[i ? i - 1 : 0];
      const o = l[i ? i : 1];
      const d = [0, 1, 2].map((k) => o[k] - (i ? q[k] : p[k]));
      const long = Math.hypot(...d) || 1;
      if (i) far += long;
      const t = d.map((v) => v / long);
      const s = [0, 1, 2].map((k) => (k === least ? 1 : 0) - t[least] * t[k]);
      const w = Math.hypot(...s) || 1;
      const u = s.map((v) => v / w);
      return { p, t, u, v: [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], far };
    });
  }).flat();
  return (x, y, z) => {
    let best = all[0];
    let near = Infinity;
    for (const a of all) {
      const d = Math.hypot(x - a.p[0], y - a.p[1], z - a.p[2]) - a.p[3];
      if (d < near) [near, best] = [d, a];
    }
    const o = [x - best.p[0], y - best.p[1], z - best.p[2]];
    const dot = (a) => a[0] * o[0] + a[1] * o[1] + a[2] * o[2];
    return [dot(best.u), dot(best.v), best.far + dot(best.t)];
  };
}
// A group of tubes that melt into each other. k: how wide the joint is.
// more: another shape that belongs to it, { box, d }.
function limb(lines, k = 10, rough = 2.5, more = null) {
  const boxes = [...lines, ...(more ? [more] : [])].map((l) => l.box);
  const box = boxes[0].map((_, i) => Math[i % 2 ? 'max' : 'min'](...boxes.map((b) => b[i])));
  add(box, (x, y, z) => {
    let d = AWAY;
    for (const l of lines) d = softMin(d, -tubeDistance(l, x, y, z), k);
    if (more) d = softMin(d, more.d(x, y, z), k);
    return d < 26 ? d + (noise3(x / 13, y / 13, z / 13) - 0.5) * rough : d;
  }, along(lines.length === 3 ? [lines[0]] : lines)); // the knobs of a long bone follow its shaft
}
// A long bone from a to b: thin in the middle, a double knob at each end. bend moves the middle.
function longBone(a, b, r, { bend = [0, 0, 0], head = 1.75, foot = 1.6 } = {}) {
  const at = (t) => {
    const p = between(a, b, t);
    const k = Math.sin(Math.PI * t);
    return p.map((v, i) => v + bend[i] * k);
  };
  const d = sub(b, a);
  const flat = Math.hypot(d[0], d[2]) || 1;
  const across = [-d[2] / flat, 0, d[0] / flat];
  const knob = (t, s, size) => {
    const p = at(t);
    return p.map((v, i) => v + across[i] * s * r * 0.75).concat(size);
  };
  return [
    tube([[...at(0), r * head * 0.8], [...at(0.1), r * 1.25], [...at(0.28), r], [...at(0.7), r * 0.92], [...at(0.9), r * 1.2], [...at(1), r * foot * 0.8]]),
    tube([knob(0.0, -1, r * head * 0.72), knob(0.0, 1, r * head * 0.72)], 1e3),
    tube([knob(1, -1, r * foot * 0.72), knob(1, 1, r * foot * 0.72)], 1e3),
  ];
}

// ---- The skull ----

const ellipsoid = (x, y, z, a, b, c) => {
  const k = Math.hypot(x / a, y / b, z / c);
  const g = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return g < 1e-9 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
};
// Ways through it: in at an eye or at the nose, out where the head broke open.
export const SKULL_WAYS = {
  right: tube([[330, 18, 92, 46], [230, 12, 72, 37], [140, 8, 56, 30], [40, 24, 40, 34], [-70, 66, 34, 46], [-170, 116, 40, 56], [-260, 170, 48, 74]]),
  left: tube([[330, 14, -96, 46], [230, 10, -74, 37], [140, 8, -57, 30], [40, 20, -46, 36], [-50, 26, -78, 42], [-110, 28, -146, 46], [-170, 34, -230, 62]]),
};
const NOSE = tube([[250, -44, 0, 34], [150, -36, 0, 34], [60, -14, 0, 34], [0, 10, 0, 34]]);
const BROW = tube([[78, 34, -112, 15], [122, 50, -66, 21], [134, 44, 0, 17], [122, 50, 66, 21], [78, 34, 112, 15]]);
const CHEEKS = [-1, 1].map((s) => tube([[112, -34, s * 78, 21], [84, -40, s * 112, 15], [30, -30, s * 137, 11], [-34, -22, s * 122, 15]]));
const JAW = [
  tube([[-22, -44, -112, 13], [-26, -110, -106, 17], [6, -178, -92, 21], [92, -206, -66, 21], [152, -212, -26, 24], [152, -212, 26, 24], [92, -206, 66, 21], [6, -178, 92, 21], [-26, -110, 106, 17], [-22, -44, 112, 13]]),
];
const TUSKS = [-1, 1].map((s) => tube([[136, -200, s * 50, 16], [172, -168, s * 62, 12.5], [184, -130, s * 72, 9], [178, -102, s * 76, 5]], 14));
// Teeth along both jaws. Some are gone.
const teeth = [];
for (let i = 0; i < 12; i++) {
  const a = (i / 11 - 0.5) * 2.5;
  const [f, s] = [48 + Math.cos(a) * 108, Math.sin(a) * 78];
  if (![3, 8].includes(i)) teeth.push(tube([[f - 6, -82, s, 10], [f, -112, s, 9], [f + 2, -126 - 4 * Math.sin(i * 2.3), s, 7]], 1e3));
  if (![2, 5, 6, 10].includes(i)) teeth.push(tube([[f - 8, -198, s * 0.86, 10.5], [f - 6, -178, s * 0.86, 9], [f - 5, -166 - 5 * Math.sin(i * 1.7), s * 0.86, 7]], 1e3));
}
teeth.box = teeth.map((t) => t.box).reduce((a, b) => a.map((v, i) => Math[i % 2 ? 'max' : 'min'](v, b[i])));

function skullAt(f, u, s, { jaw = true } = {}) {
  const near = Math.hypot(f, u + 40, s);
  if (near > 460) return near - 300;
  const lump = (noise3(f / 60, u / 60, s / 60) - 0.5) * 12;
  let d = ellipsoid(f + 46, u - 36, s, 156, 126, 124) + lump * 0.6;
  d = softMin(d, ellipsoid(f - 62, u + 26, s, 92, 84, 100), 40); // the face
  d = softMin(d, Math.max(ellipsoid(f - 66, u + 66, s, 92, 58, 80), -100 - u), 22); // the upper jaw, flat below
  d = softMin(d, -tubeDistance(BROW, f, u, s), 22);
  for (const c of CHEEKS) d = softMin(d, -tubeDistance(c, f, u, s), 12);
  // Hollow temples behind the brow, so it does not look like a ball.
  for (const k of [-1, 1]) d = softMax(d, -ellipsoid(f - 34, u - 18, s - k * 142, 62, 52, 36), 18);
  // Inside it is empty.
  d = softMax(d, -ellipsoid(f + 48, u - 36, s, 118, 92, 92), 12);
  const cut = (noise3(f / 26, u / 26, s / 26) - 0.5) * 13;
  d = softMax(d, tubeDistance(SKULL_WAYS.right, f, u, s) + (f < -60 ? cut * 1.6 : 0), 9);
  d = softMax(d, tubeDistance(SKULL_WAYS.left, f, u, s) + (f < -30 ? cut * 1.6 : 0), 9);
  // The nose: two slits that meet above, high and only as wide as a jet on its side.
  if (f > -10) {
    const wide = 7 + 2.5 * clamp((-u - 40) / 40, 0, 1);
    const slit = Math.min(wide - Math.abs(s), 42 - Math.abs(u + 40 - clamp(150 - f, 0, 140) * 0.24));
    d = softMax(d, slit, 3);
  }
  // Cracks from the holes over the crown.
  const crack = Math.abs(s - 34 - 26 * Math.sin(f / 34) - 9 * Math.sin(f / 11)) - 3.5;
  if (u > 90) d = Math.max(d, Math.min(-crack, 5));
  if (jaw) for (const l of JAW) d = Math.min(d, -tubeDistance(l, f, u, s));
  if (jaw) for (const l of TUSKS) d = softMin(d, -tubeDistance(l, f, u, s), 8);
  const b = teeth.box;
  const out = Math.max(b[0] - f, f - b[1], b[2] - s, s - b[3], b[4] - u, u - b[5]);
  if (out > 30) d = Math.min(d, out);
  else for (const t of teeth) if (jaw || t[0][1] > -150) d = softMin(d, -tubeDistance(t, f, u, s), 2);
  return d + lump * 0.25;
}

// Puts a skull on the map. yaw: where it looks (0 is -x), nod: up, roll: to the side.
function place({ x, y, z, size = 1, yaw = 0, nod = 0, roll = 0 }) {
  const [cy, sy, cn, sn, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(nod), Math.sin(nod), Math.cos(roll), Math.sin(roll)];
  // The three axes on the map.
  const f = [-cy * cn, sn, sy * cn];
  const u0 = [cy * sn, cn, -sy * sn];
  const s0 = [f[1] * u0[2] - f[2] * u0[1], f[2] * u0[0] - f[0] * u0[2], f[0] * u0[1] - f[1] * u0[0]];
  const u = u0.map((v, i) => v * cr + s0[i] * sr);
  const s = s0.map((v, i) => v * cr - u0[i] * sr);
  const dot = (a, dx, dy, dz) => (a[0] * dx + a[1] * dy + a[2] * dz) / size;
  return {
    size,
    to: (px, py, pz) => [dot(f, px - x, py - y, pz - z), dot(u, px - x, py - y, pz - z), dot(s, px - x, py - y, pz - z)],
    from: (a, b, c) => [x + (f[0] * a + u[0] * b + s[0] * c) * size, y + (f[1] * a + u[1] * b + s[1] * c) * size, z + (f[2] * a + u[2] * b + s[2] * c) * size],
  };
}
export const SKULLS = {
  main: place({ x: 10330, y: 226, z: MID, nod: 0.03 }),
  cliff: place({ x: 12080, y: 196, z: -4650, size: 0.92, yaw: -0.62, nod: -0.05, roll: 0.24 }), // half in the slope
  bowl: place({ x: 10860, y: 92, z: -7700, size: 0.85, yaw: 0.45, nod: -0.12, roll: 1.4 }), // rolled on its side
};
for (const [name, at] of Object.entries(SKULLS)) {
  const reach = 260 * at.size;
  const [x, y, z] = at.from(0, -40, 0);
  add([x - reach, x + reach, z - reach, z + reach, y - reach, y + reach], (px, py, pz) => {
    const [f, u, s] = at.to(px, py, pz);
    return skullAt(f, u, s, { jaw: name === 'main' }) * at.size;
  }, (px, py, pz) => at.to(px, py, pz).map((_, i, q) => q[[0, 2, 1][i]] * at.size));
}

// ---- The big one's back ----

// The middle of the spine: x, height, z.
const SPINE = tube([[10478, 206, MID, 1], [10600, 214, MID + 14, 1], [10740, 243, MID + 38, 1], [10920, 266, MID + 68, 1], [11120, 262, MID + 84, 1], [11320, 234, MID + 72, 1], [11500, 200, MID + 36, 1], [11680, 180, MID - 4, 1], [11870, 184, MID - 16, 1]], 6);
const spineAt = (x) => {
  const i = Math.max(1, SPINE.findIndex((p) => p[0] >= x));
  return between(SPINE[i - 1], SPINE[i], clamp((x - SPINE[i - 1][0]) / (SPINE[i][0] - SPINE[i - 1][0]), 0, 1));
};
// One vertebra round a point: a drum, a spike up and back, and two short arms. dir: along the spine.
function vertebra([x, y, z], dir, size, high, roll = 0) {
  const long = Math.hypot(...dir);
  const [dx, dy, dz] = dir.map((v) => v / long);
  const flat = Math.hypot(dx, dz) || 1;
  const side = [-dz / flat, 0, dx / flat];
  const up = [side[1] * dz - side[2] * dy, side[2] * dx - side[0] * dz, side[0] * dy - side[1] * dx];
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const reach = (high + 14) * size;
  const p = (a, b, w) => [0, 1, 2].map((i) => [x, y, z][i] + [dx, dy, dz][i] * a + (up[i] * c + side[i] * s) * b + (side[i] * c - up[i] * s) * w);
  limb([
    tube([[...p(-15 * size, 0, 0), 22 * size], [...p(0, 0, 0), 18 * size], [...p(15 * size, 0, 0), 22 * size]], 1e3),
    tube([[...p(3, 6 * size, -44 * size), 7.5 * size], [...p(0, 4 * size, 0), 11 * size], [...p(3, 6 * size, 44 * size), 7.5 * size]], 1e3),
  ], 8, 2.5, {
    // The spike is a plate, thin to the sides and leaning back.
    box: [x - reach, x + reach, z - reach, z + reach, y - reach, y + reach],
    d(px, py, pz) {
      const q = [px - x, py - y, pz - z];
      const a = q[0] * dx + q[1] * dy + q[2] * dz;
      const u = up[0] * q[0] + up[1] * q[1] + up[2] * q[2];
      const v = side[0] * q[0] + side[1] * q[1] + side[2] * q[2];
      const b = (u * c + v * s) / size;
      const w = v * c - u * s;
      const t = clamp(b / high, 0, 1);
      const over = Math.max(-b, b - high + 5 * (1 - Math.abs(a / 14 - 1))) * size;
      const wide = Math.abs(a - 30 * t * t * size) - mix(17, 9.5, t) * size;
      const thick = Math.abs(w) - mix(7.5, 4.6, t) * size;
      return Math.hypot(Math.max(over, 0), Math.max(wide, 0), Math.max(thick, 0)) + Math.min(0, Math.max(over, wide, thick)) - 1.5;
    },
  });
}
// Three are gone between the ribs and the pelvis. They lie on the ground below, and the gap is a way
// up out of the giant.
const LOST = [11548, 11668];
for (let x = 10500; x < 11860; x += 44) {
  if (x > LOST[0] && x < LOST[1]) continue;
  const at = spineAt(x);
  const chest = smoothstep(10640, 10800, x) * (1 - smoothstep(11300, 11480, x));
  vertebra(at, sub(spineAt(x + 10), spineAt(x - 10)), 0.86 + 0.16 * chest, 58 + 34 * chest);
}
vertebra([11590, ground(11590, MID + 96) + 14, MID + 96], [0.5, 0.1, 0.9], 1, 70, 1.2);
vertebra([11668, ground(11668, MID - 92) + 12, MID - 92], [0.9, 0.05, -0.5], 1.05, 74, 2.2);
vertebra([11622, ground(11622, MID + 176) + 10, MID + 176], [0.2, -0.1, 1], 0.95, 66, -0.9);

// ---- The ribs ----

// Eleven pairs, 62 m apart. lean moves the foot along x. cut: broken at this share of its length.
export const RIBS = Array.from({ length: 11 }, (_, i) => ({ x: 10790 + i * 62, wide: 104 + 54 * Math.sin((Math.PI * (i + 1.6)) / 13.5) }));
const BROKEN = { '1,4': 0.52, '-1,7': 0.6, '1,8': 0.34, '-1,10': 0.45, '1,10': 0.7 };
const GONE = ['1,6'];
// Two pairs of ribs fell against each other. Between them only a jet on its side fits.
const LEAN = { '-1,2': 13.1, '-1,3': -13.3, '1,1': 13.1, '1,2': -13.1 };
export function ribLine(i, side) {
  const rib = RIBS[i];
  const [, y, z] = spineAt(rib.x);
  const w = rib.wide;
  const rand = mulberry32(i * 7 + (side > 0 ? 3 : 90));
  const sweep = -26 + rand() * 12;
  const lean = LEAN[`${side},${i}`] ?? (rand() - 0.5) * 10;
  const k = LEAN[`${side},${i}`] ? 0 : 1;
  const foot = MID + (z - MID) * 0.55; // the feet follow the back less than the back bends
  return [
    [rib.x, y - 2, z + side * 12, 12],
    [rib.x + 4 + lean * 0.3, y + 13, z + side * w * 0.42, 12],
    [rib.x + sweep * 0.3 * k + lean * 0.85, y * 0.88, mix(z, foot, 0.4) + side * w * 0.88, 11.5],
    [rib.x + sweep * 0.7 * k + lean, y * 0.52, foot + side * w * 1.1, 11],
    [rib.x + sweep * k + lean, y * 0.2, foot + side * w * 1.02, 10],
    [rib.x + sweep * k + lean, -26, foot + side * w * 0.88, 9.5],
  ];
}
for (let i = 0; i < RIBS.length; i++) {
  for (const side of [-1, 1]) {
    const name = `${side},${i}`;
    if (GONE.includes(name)) continue;
    let line = smoothLine(ribLine(i, side), 16);
    if (BROKEN[name]) {
      const n = Math.round(line.length * BROKEN[name]);
      const end = line[n - 1];
      line = line.slice(0, n);
      line.push([end[0] + 4, end[1] - 10, end[2], 3]); // a splinter
    }
    line.box = boxOf(line);
    limb([line], 1, 3);
  }
}
// The ones that fell in lie across the inside, high at one end. One over the river, one further in.
const fallen = (points) => limb([tube(points)], 1, 3);
fallen([[10960, 8, MID - 104, 9], [10978, 62, MID - 24, 11], [11000, 110, MID + 74, 11], [11012, 140, MID + 168, 10]]);
fallen([[11300, 10, MID - 104, 9], [11284, 58, MID - 30, 11], [11270, 92, MID + 46, 11.5], [11262, 112, MID + 128, 10]]);
fallen([[11200, 6, MID + 330, 9], [11240, 26, MID + 250, 11], [11310, 30, MID + 190, 11], [11384, 12, MID + 168, 9]]);

// The shoulder blades, thin plates that lie over the ribs with air under them.
export const BLADES = [-1, 1].map((s) => ({ x: 10880, y: 281, z: MID + 60 + s * 172, s }));
for (const b of BLADES) {
  const [c, k] = [Math.cos(0.62), Math.sin(0.62) * b.s];
  add([b.x - 120, b.x + 120, b.z - 110, b.z + 110, b.y - 90, b.y + 90], (x, y, z) => {
    const [a, h, w] = [x - b.x, y - b.y, z - b.z];
    const across = w * c - h * k;
    const over = h * c + w * k + ((across / 90) ** 2 + (a / 120) ** 2) * 14; // a little bent
    if (Math.hypot(a, across, over) > 260) return Math.hypot(a, across, over) - 130;
    // Three-sided: wide in front, a point behind.
    const edge = Math.max(-a - 88, a * 0.55 + Math.abs(across + b.s * 6) * 0.84 - 62, Math.abs(across) - 88);
    let d = softMax(Math.abs(over) - 8.5, edge + (noise3(x / 24, y / 24, z / 24) - 0.5) * 14, 8);
    d = softMin(d, Math.max(Math.hypot(across + b.s * 8, over - 12) - 10, Math.abs(a + 20) - 66), 10); // the ridge
    return Math.max(d, 21 - Math.hypot(a + 8, across - b.s * 34)) + (noise3(x / 13, y / 13, z / 13) - 0.5) * 2; // a hole
  }, (x, y, z) => [y - b.y, z - b.z, x - b.x]);
}

// ---- The pelvis: a ring to fly through, with a wing on each side ----

export const PELVIS = { x: 11930, y: 142, z: MID - 18 };
{
  const p = PELVIS;
  add([p.x - 120, p.x + 120, p.z - 210, p.z + 210, p.y - 175, p.y + 175], (x, y, z) => {
    const [a, h, w] = [x - p.x, y - p.y, z - p.z];
    const far = Math.hypot(a, h, w);
    if (far > 420) return far - 240;
    const round = Math.hypot(h * 1.06, w * 0.9);
    let d = Math.hypot(a + h * 0.22, round - 80) - 22;
    for (const s of [-1, 1]) {
      // The wings stand up and open to the front.
      const [px, py, pz] = [a + 18 + Math.abs(w) * 0.18, h - 74, w - s * 118];
      const lean = pz * 0.94 - s * py * 0.34;
      const up = py * 0.94 + s * pz * 0.34;
      // A fan with a worn edge, bent like a bowl. One of them has a hole.
      const worn = 1 + (noise3(up / 34 + s * 5, lean / 34, 3) - 0.5) * 0.5 - 0.2 * smoothstep(20, 80, s * lean - up);
      const bent = px + ((lean / 80) ** 2 + (up / 90) ** 2) * 15;
      const plate = Math.max(ellipsoid(bent, up, lean, 12, 86 * worn, 82 * worn), -78 - up);
      d = softMin(d, s > 0 ? Math.max(plate, 15 + 5 * Math.sin(Math.atan2(lean, up) * 3) - Math.hypot(up - 14, lean + 8)) : plate, 16);
      d = softMin(d, ellipsoid(a - 6, h + 40, w - s * 104, 34, 34, 32), 14); // where the leg goes in
    }
    return d + (noise3(x / 15, y / 15, z / 15) - 0.5) * 5;
  }, (x, y, z) => [x - p.x, 30 * Math.atan2(y - p.y, Math.abs(z - p.z)), Math.hypot(y - p.y, z - p.z)]);
}

// ---- Legs and arms ----

const at = (x, y, z) => [x, y, MID + z];
export const LEGS = {
  // One knee is still up: thigh and shin make a gate higher than most towers.
  hip: at(11940, 108, 96), knee: at(12240, 352, 296), ankle: at(12520, 6, 392),
  // The other leg lies behind it, broken at the shin.
  hip2: at(11940, 100, -132), knee2: at(12330, 62, -330), ankle2: at(12700, 14, -430),
};
{
  const l = LEGS;
  limb(longBone(l.hip, l.knee, 21, { bend: [-14, 22, 10] }), 12, 4);
  limb(longBone(between(l.knee, l.ankle, 0.05), l.ankle, 18, { bend: [18, 0, 10], head: 1.9 }), 12, 4);
  limb(longBone(between(l.knee, l.ankle, 0.1).map((v, i) => v + [34, 0, 34][i]), l.ankle.map((v, i) => v + [30, 0, 40][i]), 9, { bend: [36, 6, 30], head: 1.4 }), 8, 3);
  limb([tube([[...l.knee.map((v, i) => v + [-30, 26, -14][i]), 24], [...l.knee.map((v, i) => v + [-22, 40, -6][i]), 20]], 1e3)], 8, 5); // the kneecap
  limb(longBone(l.hip2, l.knee2, 21, { bend: [0, 10, -12] }), 12, 4);
  limb(longBone(at(12372, 54, -352), at(12560, 30, -408), 17, { foot: 0.9 }), 12, 4);
  limb(longBone(at(12626, 20, -372), at(12800, 18, -470), 16, { head: 0.8 }), 12, 4);
  limb(longBone(at(12384, 40, -406), at(12780, 24, -532), 9, { bend: [0, 16, 0], head: 1.3 }), 8, 3);
  // Feet: a heel and toes.
  for (const [x, z, a] of [[12560, 430, 0.5], [12860, -520, 0.25]]) {
    limb([tube([[x - 20, 6, MID + z, 34], [x + 40, 22, MID + z, 26]], 1e3)], 8, 5);
    for (let i = 0; i < 5; i++) {
      const b = a + (i - 2) * 0.2;
      const long = 150 - Math.abs(i - 1.5) * 14;
      limb([tube([[x + 50 * Math.cos(b), 26, MID + z + 50 * Math.sin(b), 13], [x + long * 0.7 * Math.cos(b), 34 + 4 * i, MID + z + long * 0.7 * Math.sin(b), 9.5], [x + long * Math.cos(b), 12, MID + z + long * Math.sin(b), 11], [x + long * 1.25 * Math.cos(b), -6, MID + z + long * 1.25 * Math.sin(b), 9]])], 6, 3);
    }
  }
}
export const ARMS = {
  // The right hand reached the water.
  shoulder: at(10800, 196, 296), elbow: at(10470, 112, 470), wrist: at(10090, 74, 470),
  // The left arm still holds the body up: an arch under the elbow.
  shoulder2: at(10810, 200, -176), elbow2: at(10900, 208, -470), wrist2: at(10560, 10, -560),
};
{
  const a = ARMS;
  limb(longBone(a.shoulder, a.elbow, 18, { bend: [6, 8, 16] }), 12, 4);
  limb(longBone(a.shoulder2, a.elbow2, 18, { bend: [-10, 16, 0] }), 12, 4);
  // Two bones in each lower arm, with a gap between them.
  limb(longBone(a.elbow, a.wrist, 13, { bend: [0, 10, -26] }), 10, 3);
  limb(longBone(a.elbow.map((v, i) => v + [-6, 4, 30][i]), a.wrist.map((v, i) => v + [0, 2, 26][i]), 11, { bend: [0, 4, 30] }), 10, 3);
  limb(longBone(a.elbow2, a.wrist2, 13, { bend: [-8, 12, 16] }), 10, 3);
  limb(longBone(a.elbow2.map((v, i) => v + [-4, -8, -32][i]), a.wrist2.map((v, i) => v + [4, 0, -28][i]), 11, { bend: [-14, 16, -24] }), 10, 3);
}
// Collar bones, from the neck to the shoulders.
limb([tube([[10700, 176, MID + 24, 11], [10680, 196, MID + 110, 9], [10784, 200, MID + 280, 12]])], 6, 3);
limb([tube([[10700, 176, MID - 8, 11], [10676, 190, MID - 80, 9], [10794, 204, MID - 160, 12]])], 6, 3);

// Fingers that claw into the lake's bed. Between them are gates. knuckles: the arch in front of each.
export const FINGERS = [-1.5, -0.5, 0.5, 1.5].map((k, i) => {
  const { wrist } = ARMS;
  const long = [0.92, 1.04, 1, 0.8][i];
  const p = (f, y, s) => [wrist[0] - f * long - 16, y, wrist[2] + 12 + k * s];
  return { root: p(20, 78, 14), knuckle: p(140, 122 + 12 * Math.sin(i * 2), 55), middle: p(232, 104, 64), tip: p(268, -14, 66) };
});
for (const f of FINGERS) {
  limb([tube([[...f.root, 12], [...between(f.root, f.knuckle, 0.5), 9], [...f.knuckle, 13.5]])], 6, 3);
  limb([tube([[...f.knuckle.map((v, i) => v + [-12, 2, 0][i]), 12], [...between(f.knuckle, f.middle, 0.55).map((v, i) => v + [0, 9, 0][i]), 9], [...f.middle, 11.5]])], 6, 3);
  limb([tube([[...f.middle.map((v, i) => v + [-8, -6, 0][i]), 11], [...between(f.middle, f.tip, 0.5).map((v, i) => v + [-14, 4, 0][i]), 8.5], [...f.tip, 6.5]])], 6, 3);
}
limb([tube([[10076, 70, MID + 440, 12], [10010, 82, MID + 372, 9], [9950, 74, MID + 330, 11], [9902, 40, MID + 316, 9], [9884, -16, MID + 318, 7]])], 6, 3); // the thumb

// ---- What is left of the others ----

// One sank to its shoulders on the far side. Its hand still points up.
export const REACHING = { x: 12330, z: -7560 };
{
  const { x, z } = REACHING;
  const g = ground(x, z);
  limb(longBone([x - 18.4, g - 60, z], [x - 18, g + 176, z + 6], 13, { bend: [-1, 0, 0] }), 10, 3);
  limb(longBone([x + 18.4, g - 60, z + 4], [x + 18, g + 176, z + 8], 12.5, { bend: [1, 0, 0] }), 10, 3);
  limb([tube([[x - 26, g + 196, z + 6, 20], [x, g + 204, z + 6, 22], [x + 26, g + 196, z + 8, 20]], 1e3)], 10, 6);
  for (let i = 0; i < 4; i++) {
    const k = i - 1.5;
    const high = [0.9, 1.05, 1, 0.82][i];
    const curl = 40 + 14 * Math.sin(i * 1.9);
    limb([tube([[x + k * 16, g + 206, z + 6, 11], [x + k * 40, g + 206 + 74 * high, z - 6, 11], [x + k * 58, g + 206 + 134 * high, z + 4, 9.5], [x + k * 64, g + 206 + 166 * high, z + curl, 8.5], [x + k * 62, g + 206 + 150 * high, z + curl + 38, 6]])], 6, 3);
  }
  limb([tube([[x - 34, g + 190, z, 12], [x - 84, g + 214, z + 22, 10], [x - 118, g + 250, z + 52, 9], [x - 120, g + 276, z + 84, 6]])], 6, 3);
}
// Another lay down at the foot of the other slope. Only one side of its ribs is still out of the earth.
export const ROW = Array.from({ length: 6 }, (_, i) => ({ x: 11240 + i * 64, z: -4790 + i * 17 + 10 * Math.sin(i * 2) }));
ROW.forEach(({ x, z }, i) => {
  const g = ground(x, z);
  const high = [96, 128, 146, 150, 130, 92][i];
  const line = smoothLine([[x, g - 30, z + 130, 13], [x + 4, g + high * 0.72, z + 112, 12.5], [x + 8, g + high, z + 30, 11.5], [x + 4, g + high * 0.78, z - 62, 10.5], [x - 4, g - 24, z - 104, 9.5]], 16);
  const cut = i === 1 ? line.slice(0, Math.round(line.length * 0.62)) : line;
  cut.box = boxOf(cut);
  limb([cut], 1, 3);
});
// A jaw at the valley's mouth, standing in the lake's shore like a gate.
export const GATE = { x: 9790, z: -6860 };
{
  const { x, z } = GATE;
  const g = Math.min(ground(x, z - 80), ground(x, z + 80));
  limb([tube([[x + 46, g - 24, z - 98, 17], [x + 26, g + 60, z - 96, 17], [x, g + 128, z - 62, 19], [x - 12, g + 148, z, 21], [x, g + 128, z + 62, 19], [x + 26, g + 60, z + 96, 17], [x + 46, g - 24, z + 98, 17]])], 6, 4);
  for (let i = 0; i < 9; i++) {
    if (i === 3 || i === 6) continue;
    const a = (i / 8 - 0.5) * 2.1;
    limb([tube([[x - 4, g + 26 + Math.cos(a) * 112, z + Math.sin(a) * 78, 10], [x - 26, g + 30 + Math.cos(a) * 98, z + Math.sin(a) * 76, 8], [x - 44, g + 32 + Math.cos(a) * 92, z + Math.sin(a) * 75, 5]], 1e3)], 5, 2);
  }
}

// ---- All bones together ----

const outside = (b, x, z) => Math.max(b[0] - x, x - b[1], b[2] - z, z - b[3]);
export const boneColumn = (x, z) => ({ x, z, near: pieces.filter((p) => outside(p.box, x, z) < AWAY) });
export function boneAt({ x, z, near }, y) {
  let air = AWAY;
  for (const { box, d } of near) {
    const far = Math.max(outside(box, x, z), box[4] - y, y - box[5]);
    air = Math.min(air, far > 40 ? far : d(x, y, z));
  }
  return air;
}
// Where a corner of the surface is in its bone.
function boneGrain({ x, y, z }) {
  let best = null;
  let near = Infinity;
  for (const p of pieces) {
    if (outside(p.box, x, z) > 12 || p.box[4] - y > 12 || y - p.box[5] > 12) continue;
    const d = p.d(x, y, z);
    if (d < near) [near, best] = [d, p];
  }
  return best ? best.grain(x, y, z) : [x, z, y];
}
export const SHAPE = { area: BONE_AREA, cell: 6, column: boneColumn, airAt: boneAt, skin: () => ({ more: boneGrain }) };

// ---- The trees ----

// The biggest of the whole map, few and far apart. The first ones grow through the big one.
export const HEART = { x: 11069, z: MID - 46, size: 1.24, turn: 0.4, tone: 0.45 }; // in the chest, up past the spine
let planted = null;
export function giantTrees() {
  if (planted) return planted;
  const rand = mulberry32(901);
  const list = [];
  const put = (t) => list.push({ turn: rand() * 6.28, tone: rand(), ...t, y: groundBefore(t.x, t.z) - 1.5 - 6 * t.size });
  put(HEART);
  put({ x: 11770, z: MID + 112, size: 1.02 }); // between the lost vertebrae and the pelvis
  put({ x: 12140, z: MID + 70, size: 1.1 }); // behind the pelvis
  const kept = [];
  for (const line of Object.values(WAYS)) for (const p of smoothLine(line.map((q) => [...q, 1]), 60)) if (p[1] < 480) kept.push([p[0], p[2], 74]);
  const free = (x, z, room) => list.every((t) => Math.hypot(t.x - x, t.z - z) > (room + (room < 40 && !t.small ? 60 : t.room ?? 200)) / 2) && kept.every(([kx, kz, r]) => Math.hypot(kx - x, kz - z) > r + room * 0.12);
  const steep = (x, z) => { const h = groundBefore(x, z); return Math.hypot(groundBefore(x + 14, z) - h, groundBefore(x, z + 14) - h) / 14; };
  let group = null;
  for (let tries = 0; tries < 17000; tries++) {
    const small = tries > 3200;
    let x = mix(9640, 13500, rand());
    let z = mix(-8500, -3750, rand());
    const k = rand();
    if (small) {
      // Young trees stand in groups.
      if (!group || tries % 14 === 0) group = [x, z];
      const [a, r] = [rand() * 6.28, 130 * rand()];
      [x, z] = [group[0] + Math.cos(a) * r, group[1] + Math.sin(a) * r];
      if (x < 9610) continue;
    }
    // Giants in the open, normal trees toward the slopes, young ones everywhere.
    const h = groundBefore(x, z);
    const slope = smoothstep(40, 220, h);
    const size = small ? 0.04 + 0.17 * k * k : mix(0.95 + 0.62 * k, 0.3 + 0.35 * k, slope);
    const room = small ? 15 + 90 * size : 60 + 210 * size;
    if (h < 3 || h > 430 || steep(x, z) > 0.8 || !free(x, z, room)) continue;
    const bone = boneAt(boneColumn(x, z), h + (small ? 10 : 90));
    if (bone < (small ? 12 : 30 + 34 * size)) continue;
    put({ x, z, size, room, small, wide: small ? 1.25 : 0.85 + 0.4 * rand() });
  }
  // Planted by the land as it was before the fjord, or every tree would move. The few that stood where
  // the water leaves now are taken out.
  return planted = list.filter((t) => Math.abs(ground(t.x, t.z) - groundBefore(t.x, t.z)) < 1.5);
}

// ---- Ways through, as points a jet can follow. Trees leave them free, and the tests fly them. ----

const through = (at, points) => points.map((p) => at.from(...p));
const F = (i, j) => (FINGERS[i].knuckle[2] + FINGERS[j].knuckle[2]) / 2;
const rib = (i, side, t) => { const l = smoothLine(ribLine(i, side), 16); return l[Math.round((l.length - 1) * t)]; };
const gap = (i, j, side, t) => between(rib(i, side, t), rib(j, side, t), 0.5);
export const WAYS = {
  rightEye: through(SKULLS.main, [[620, -20, 170], [420, 14, 112], [230, 12, 72], [140, 8, 56], [40, 24, 40], [-70, 66, 34], [-170, 116, 40], [-300, 190, 50], [-460, 250, 60]]),
  leftEye: through(SKULLS.main, [[620, -10, -170], [420, 12, -118], [230, 10, -74], [140, 8, -57], [40, 20, -46], [-50, 26, -78], [-110, 28, -146], [-200, 38, -270], [-300, 50, -420]]),
  mouth: [...through(SKULLS.main, [[600, -120, 0], [380, -146, 0], [200, -148, 0], [60, -146, 0], [-90, -140, 4]]), at(10540, 86, 10), at(10680, 88, 30)],
  chest: [at(10560, 84, 14), at(10700, 86, 26), at(10800, 88, 60), at(10900, 72, 84), at(10980, 60, 94), at(11070, 62, 86), at(11160, 62, 90), at(11270, 58, 102), at(11400, 66, 80), at(11540, 76, 40), at(11680, 84, 10)],
  ring: [at(11600, 78, 20), at(11720, 104, 4), at(11830, 132, -16), at(11930, 142, -18), at(12030, 150, -24), at(12180, 160, -110), at(12330, 180, -190)],
  climb: [at(11380, 66, 80), at(11470, 86, 34), at(11560, 142, 14), at(11610, 210, 8), at(11660, 290, 0), at(11740, 380, -10)],
  knee: [at(12220, 110, -120), at(12250, 130, 100), at(12250, 130, 280), at(12240, 130, 460), at(12200, 130, 680)],
  arm: [at(10440, 90, -340), at(10620, 94, -330), at(10850, 100, -310), at(11080, 96, -300), at(11260, 100, -330)],
  fingers1: [[9500, 80, F(0, 1)], [9760, 56, F(0, 1)], [9900, 56, F(0, 1)], [10020, 40, F(0, 1) - 60], [10180, 40, F(0, 1) - 150]],
  fingers2: [[9500, 80, F(1, 2)], [9760, 56, F(1, 2)], [9900, 56, F(1, 2)], [10040, 34, F(1, 2)], [10240, 60, F(1, 2) + 10]],
  fingers3: [[9500, 80, F(2, 3)], [9760, 56, F(2, 3)], [9900, 56, F(2, 3)], [10040, 40, F(2, 3) + 50], [10220, 60, F(2, 3) + 150]],
  blade: [at(10580, 236, 240), at(10700, 248, 196), at(10800, 252, 198), at(10880, 254, 208), at(10970, 252, 216), at(11100, 240, 262), at(11240, 230, 350)],
  cliffEye: through(SKULLS.cliff, [[760, -20, 230], [420, 14, 112], [230, 12, 72], [140, 8, 56], [40, 24, 40], [-70, 66, 34], [-170, 116, 40], [-300, 200, 50], [-440, 330, 60]]),
  row: [[11060, 0, -4830], ...ROW.map(({ x, z }) => [x, 0, z]), [11760, 0, -4690]].map(([x, , z]) => [x, ground(x, z) + 62, z]),
  gate: [[9500, 70, GATE.z - 90], [9660, 60, GATE.z - 20], [GATE.x + 10, 58, GATE.z], [9960, 70, GATE.z - 30], [10140, 90, GATE.z - 120]],
};
// Only for a jet on its side: the middle of each slit, and which way it goes.
export const SLITS = {
  ribsLeft: (() => { const [x, y, z] = gap(2, 3, -1, 0.66); return [[x, y, z - 240], [x, y, z - 90], [x, y, z], [x, y, z + 90]]; })(),
  ribsRight: (() => { const [x, y, z] = gap(1, 2, 1, 0.66); return [[x, y, z + 240], [x, y, z + 90], [x, y, z], [x, y, z - 90]]; })(),
  nose: through(SKULLS.main, [[600, -60, 0], [320, -44, 0], [180, -36, 0], [60, -10, 0], [-40, 40, 6], [-170, 116, 38], [-300, 190, 50], [-460, 250, 60]]),
  reaching: [-260, -90, 0, 90, 260].map((d) => [REACHING.x, ground(REACHING.x, REACHING.z) + 74, REACHING.z + 4 + d]),
};
