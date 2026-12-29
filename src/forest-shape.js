// The shape of the giant forest, the second part of the giant map: a valley as deep as the canyon,
// with trees up to 340 m. Near the canyon the trees are normal, then they grow the further you fly.
// Here are the ground, where every tree stands and how thick it is, and the special wood you can fly
// through. No drawing here.
//
// In this file the forest has its own coordinates: you come in at z -5560 and fly toward -z. What it
// exports takes and gives places on the map (src/layout.js).
//
// A jet turns with a radius of about 160 m at 600 km/h, so the big trunks stand about 180 m apart.
import { fbm, smoothstep, mulberry32 } from './noise.js';
import { plateau, toForest, fromForest } from './layout.js';
import { clamp, mix, softMin, noise3, smoothLine, near, prepare, boxOf, tubeDistance } from './sdf.js';

// The foot of the cliff between the plateau and the valley: z, for every x.
const EDGE = (x) => -5560 + 90 * Math.sin(x / 430) + (fbm(x / 340, 4.2, 3, 61) - 0.5) * 260;

// The stream from the canyon's lake. No trees stand in it, so it is the fast way through.
// x, z, half width of the open strip, unused, half width of the water, unused.
const STREAM = {
  at: [
    [110, -4860, 60, 1, 21, 0], [60, -5220, 60, 1, 21, 0], [0, -5560, 60, 1, 21, 0], [0, -5900, 60, 1, 24, 0], [0, -6500, 46, 1, 24, 0], [170, -6950, 52, 1, 22, 0], [270, -7430, 62, 1, 22, 0], [60, -7950, 62, 1, 20, 0], [-330, -8450, 58, 1, 20, 0],
    [-240, -8950, 70, 1, 22, 0], [40, -9450, 130, 1, 26, 0], [190, -9900, 66, 1, 22, 0], [-60, -10400, 58, 1, 22, 0], [-120, -10900, 130, 1, 80, 0], [0, -11250, 260, 1, 230, 0],
  ],
};

// From the lake the river goes on through the mouth of the valley into the land of giants
// (src/giants-shape.js), under the skeleton and up into the corner where the fjord will leave.
const RIVER = {
  at: [
    [0, -11250, 230, 1, 200, 0], [40, -11700, 90, 1, 44, 0], [90, -12150, 74, 1, 34, 0], [10, -12640, 110, 1, 70, 0], [-20, -12950, 230, 1, 205, 0], [-60, -13220, 190, 1, 150, 0],
    [-215, -13480, 60, 1, 24, 0], [-190, -13740, 56, 1, 20, 0], [40, -13960, 56, 1, 20, 0], [70, -14220, 56, 1, 20, 0], [30, -14560, 60, 1, 20, 0], [130, -14960, 66, 1, 22, 0],
    [430, -15330, 76, 1, 24, 0], [900, -15640, 90, 1, 28, 0], [1500, -15960, 120, 1, 50, 0], [2150, -16150, 170, 1, 130, 0],
  ],
};
// The corner valley, wider than its river.
const CORNER = { at: [[700, -15300, 420, 1, 0, 0], [1300, -15820, 330, 1, 0, 0], [2150, -16150, 230, 1, 0, 0], [2560, -16260, 170, 1, 0, 0]] };
// From there the water goes on as sea into the fjord (src/fjord-shape.js), which starts at x 3600.
const EXIT = {
  at: [[2150, -16150, 170, 1, 130, 0], [2550, -16250, 150, 1, 128, 0], [3100, -16150, 150, 1, 128, 0], [3700, -16000, 160, 1, 138, 0], [4300, -15740, 160, 1, 138, 0], [4900, -15560, 160, 1, 138, 0]],
};
const water = (x, z, open = true) => {
  const a = near(STREAM, x, z);
  if (z > -10700) return a;
  const b = near(RIVER, x, z);
  const best = a.off - a.w < b.off - b.w ? a : b;
  if (x < 1500 || open === CORNERED) return best;
  const c = near(EXIT, x, z);
  return c.off - c.w < best.off - best.w ? c : best;
};
const CORNERED = 'cornered'; // the land as it was before the fjord, for planting the giants' trees

// How much the land has risen toward the mountains round the valley, 0 to 1. open: false gives the
// forest with a closed far end, as it was when the trees were planted.
function rise(x, z, open = true) {
  const off = Math.abs(x);
  if (!open) return Math.max(smoothstep(2250, 3420, off), smoothstep(-11500, -12380, z));
  if (z > -11200) return smoothstep(2250, 3420, off);
  // The valley closes to a narrow mouth, then opens again round the giants.
  const mouth = smoothstep(-11200, -12450, z);
  const wide = smoothstep(-12620, -13700, z);
  const w = mix(mix(2250, 540, mouth), 1720, wide);
  const long = mix(mix(1170, 820, mouth), 900, wide);
  const spur = (fbm(x / 430, z / 430, 3, 57) - 0.5) * 420 * mouth;
  const up = Math.max(smoothstep(w, w + long, off + spur), smoothstep(-15450, -16500, z + spur));
  const c = near(CORNER, x, z);
  const low = Math.min(up, smoothstep(0, 520, c.off - c.w + spur * 0.5));
  if (x < 1500 || open === CORNERED) return low;
  const e = near(EXIT, x, z);
  return Math.min(low, smoothstep(0, 440, e.off - e.w - 30 + spur * 0.3));
}

// Height of the ground. bed: with the stream cut into it.
function land(x, z, bed = true, open = true) {
  const s = open ? water(x, z, open) : near(STREAM, x, z);
  const start = smoothstep(-6260, -7000, z);
  const hills = 8 + (fbm(x / 420, z / 420, 3, 14) - 0.28) * 62 * start;
  const up = rise(x, z, open);
  const ridge = 1 - Math.abs(fbm(x / 900 + 7, z / 900, 4, 83) * 2 - 1);
  let h = mix(8, Math.max(8, hills), smoothstep(s.w, s.w + 190, s.off));
  h = mix(h, plateau(...fromForest(x, z)), up) + ridge * ridge * 190 * up * (1 - up) * smoothstep(-6260, -7400, z);
  return bed ? mix(h, -9, smoothstep(s.river + 34, s.river - 8, s.off)) : h;
}

// On the map: the ground, m before the foot of the cliff (less than 0 in the valley), and the stream
// (off: m from its middle, river: half its width).
export const ground = (x, z, bed) => land(...toForest(x, z), bed);
export const groundBefore = (x, z) => land(...toForest(x, z), true, CORNERED); // with the fjord still closed
export function edge(x, z) {
  const [a, b] = toForest(x, z);
  return b - EDGE(a);
}
export const stream = (x, z) => water(...toForest(x, z));

// ---- The trees ----

export const TREE = { tall: 340, base: 19 }; // m, a full grown one
// Thickness of a full grown trunk at a height and direction: roots at the foot, slim at the top.
// up: how far up the tree that is, 0 to 1.
export function trunk(y, a, up = clamp(y / TREE.tall, 0, 1)) {
  const root = Math.max(0, 0.5 + 0.5 * Math.cos(7 * a + 1.4 * Math.sin(2 * a) + 0.8 * Math.sin(a))) ** 3;
  return TREE.base * (0.1 + 0.9 * (1 - up) ** 0.85) + 7 * Math.exp(-y / 30) + root * 24 * Math.exp(-y / 19);
}

// Open places with light from above.
const GLADES = [[-900, -7150, 190], [1150, -8250, 230], [-1300, -10000, 220], [900, -10500, 180]];

// ---- The special wood ----

// Hollow fallen trees: x, y, z of the middle, length, thickness, how wide the inside is, direction, tilt.
export const LOGS = [
  { x: 560, z: -7280, long: 380, out: 47, in: 33, turn: 0.35 },
  { x: -760, z: -8230, long: 330, out: 40, in: 26, turn: -0.75 },
  { x: 700, z: -9180, long: 430, out: 46, in: 33, turn: -0.2, tilt: 0.17 }, // a ramp into the air
  { x: -620, z: -10250, long: 300, out: 37, in: 23, turn: 0.15 },
];
// Trees that fell against others, to go under or over.
export const LEANING = [
  { x: -20, z: -7960, long: 420, out: 15, turn: 1.35, tilt: 0.3 },
  { x: -240, z: -8730, long: 400, out: 17, turn: 1.8, tilt: -0.3 },
  { x: 0, z: -10190, long: 440, out: 16, turn: 1.2, tilt: 0.36 },
  { x: 980, z: -7700, long: 400, out: 16, turn: 0.4, tilt: 0.28 },
];
const GIANT = 470; // m, how tall the trees with a way through are
// The middle of the stream at some z, and the way it goes there.
function onStream(z) {
  const line = prepare(STREAM).line;
  const i = line.findIndex((p) => p[1] < z);
  const [a, b] = [line[i - 1], line[i]];
  return { x: a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]), z, turn: Math.atan2(a[0] - b[0], a[1] - b[1]) };
}
// Living giants with a way through the trunk. half: half width of the hole, from and to: its heights.
export const GATES = [
  { ...onStream(-7600), size: 2.6, half: 30, from: -20, to: 92 }, // over the stream
  { x: -640, z: -7560, size: 2.3, turn: -0.2, half: 7.2, from: 26, to: 150 }, // on your side
  { x: 690, z: -8480, size: 2.3, turn: 0.15, half: 7.2, from: 30, to: 150 },
  { ...onStream(-9000), size: 2.7, half: 28, from: -20, to: 96 },
  { x: 60, z: -10520, size: 2.4, turn: 0.2, half: 15, from: 20, to: 120 },
];
// The oldest tree. It stands on its roots, and there is room under it.
export const MOTHER = { x: 60, z: -9480, r: 74, tall: 505, legs: 8 }; // an even number, so every opening has one across from it
// Roots that came out of the ground and went back in, over the stream. Each has a thick end, a thin
// one and two smaller roots that split off. big: half of how wide it is.
export const LOOPS = [
  [-8200, 62, 0.1], [-8330, 54, -0.15], [-8460, 60, 0.1], [-8590, 52, -0.1], [-9790, 58, 0.12], [-9920, 52, 0], [-10050, 58, -0.12],
].map(([z, big, turn], i) => ({ ...onStream(z), big, seed: i, skew: turn + (i % 2) * Math.PI })).map((l) => ({ ...l, turn: l.turn + l.skew }));
// A broken trunk. The way goes in at the top and out at the side.
export const STUMP = { x: -1040, z: -9000, r: 84, tall: 190 };

// Fallen trees lie along the ground, a little sunk in, with the way through them free of earth.
for (const l of LOGS) {
  if (l.tilt !== undefined) continue;
  const at = (s) => land(l.x + Math.sin(l.turn) * s, l.z + Math.cos(l.turn) * s);
  const half = l.long / 2 + 60;
  l.tilt = Math.atan((at(half) - at(-half)) / (half * 2));
  l.y = -Infinity;
  for (let s = -half; s <= half; s += 10) l.y = Math.max(l.y, at(s) - Math.tan(l.tilt) * s + l.in + 1);
}
// Tilted trees lie on the ground with their low end, and on a broken trunk near the high one.
for (const l of [...LOGS, ...LEANING]) {
  if (l.y !== undefined) continue;
  const up = Math.sign(l.tilt);
  const at = (s) => [l.x + Math.sin(l.turn) * Math.cos(l.tilt) * s, l.z + Math.cos(l.turn) * Math.cos(l.tilt) * s];
  const [x, z] = at((-up * l.long) / 2);
  l.y = land(x, z) + Math.sin(Math.abs(l.tilt)) * (l.long / 2) + l.out * (l.in ? 0.9 : 0.3);
  const s = up * l.long * 0.34;
  const [px, pz] = at(s);
  l.prop = [px, l.y + Math.sin(l.tilt) * s - (l.in ? l.out - 4 : 2), pz, l.in ? 24 : 15];
}

const lineAlong = (l) => {
  const c = Math.cos(l.tilt) * (l.long / 2);
  return [-1, 1].map((s) => [l.x + Math.sin(l.turn) * c * s, l.y + Math.sin(l.tilt) * (l.long / 2) * s, l.z + Math.cos(l.turn) * c * s, l.out]);
};
const tube = (points, step = 24) => {
  const line = smoothLine(points, step);
  line.box = boxOf(line);
  return line;
};
for (const l of LOGS) {
  l.shell = tube(lineAlong(l), 1e3);
  const [a, b] = lineAlong(l);
  const more = (p, q) => [p[0] + (p[0] - q[0]) * 0.2, p[1] + (p[1] - q[1]) * 0.2, p[2] + (p[2] - q[2]) * 0.2, l.in];
  l.hole = tube([more(a, b), more(b, a)], 1e3);
}
for (const l of LEANING) {
  const [a, b] = lineAlong(l);
  a[3] = l.out;
  b[3] = l.out * 0.6;
  l.shell = tube([a, b], 1e3);
}
export const PROPS = [...LOGS, ...LEANING].filter((l) => l.prop).map(({ prop: [x, y, z, r] }) => tube([[x, -20, z, r * 1.9], [x, 22, z, r * 1.15], [x, y, z, r]], 15));
const legs = Array.from({ length: MOTHER.legs }, (_, i) => {
  const a = ((i + (i % 2) * 0.05) / MOTHER.legs) * Math.PI * 2 + 0.035; // the stream goes between two
  const far = 1 + 0.16 * Math.sin(i * 2.4);
  return tube([[44, 205, 24], [82, 140, 21], [128 * far, 82, 16], [160 * far, 30, 13], [182 * far, -14, 11]].map(([r, y, t]) => [MOTHER.x + Math.cos(a) * r, y, MOTHER.z + Math.sin(a) * r, t]), 20);
});
export const LIMBS = Array.from({ length: 6 }, (_, i) => {
  const a = i * 2.4 + 0.5;
  const y = 236 + i * 27;
  return tube([[30, y, 15], [90, y + 2, 11.5], [160, y + 26, 8], [215, y + 66, 4]].map(([r, h, t]) => [MOTHER.x + Math.cos(a) * r, h, MOTHER.z + Math.sin(a) * r, t]), 24);
});
for (const l of LOOPS) {
  const w = (k) => Math.sin(l.seed * 2.3 + k * 1.9); // no two the same
  // a: along the opening, y: height, b: out of its plane, r: thickness.
  const root = (points) => tube(points.map(([a, y, b, r]) => [
    l.x + (a * Math.cos(l.turn) + b * Math.sin(l.turn)), y, l.z + (b * Math.cos(l.turn) - a * Math.sin(l.turn)), r]), 14);
  const g = l.big;
  l.roots = [
    root([[-g * 1.22, -22, 8 * w(1), 17], [-g * 1.06, g * 0.42, 5 * w(2), 13], [-g * 0.62, g * 1.16, 7 * w(3), 10.5], [g * 0.06, g * (1.42 + 0.1 * w(4)), 9 * w(5), 9],
      [g * 0.66, g * 1.08, 6 * w(6), 7.8], [g * 1.02, g * 0.38, 8 * w(7), 7], [g * 1.2, -18, 12 * w(8), 8]]),
    root([[-g * 0.3, g * 1.36, 7 * w(3), 7], [g * 0.32, g * 1.5, 20, 5.4], [g * 0.95, g * 0.9, 38, 4.6], [g * 1.25, -14, 50, 5]]),
    root([[-g * 0.75, g * 1.0, 6 * w(3), 7], [-g * 1.0, g * 0.62, -20, 5.4], [-g * 1.3, -14, -36, 6]]),
  ];
  const boxes = l.roots.map((r) => r.box);
  l.box = boxes[0].map((_, i) => Math[i % 2 ? 'max' : 'min'](...boxes.map((b) => b[i])));
}
export const STUMP_WAY = tube([[STUMP.x, 330, STUMP.z + 300, 60], [STUMP.x, 205, STUMP.z + 120, 46], [STUMP.x, 114, STUMP.z - 20, 41], [STUMP.x, 66, STUMP.z - 130, 40], [STUMP.x, 52, STUMP.z - 230, 44]]);

export const WOOD_AREA = { x0: 3776, x1: 8000, z0: -7840, z1: -4960, y0: -20, y1: 556 }; // on the map
const AWAY = 150; // m
const outside = (box, x, z) => Math.max(box[0] - x, x - box[1], box[2] - z, z - box[3]);
// What is near a spot. Anything farther away than AWAY is left out.
export function woodColumn(mapX, mapZ) {
  const [x, z] = toForest(mapX, mapZ);
  const by = (list, reach) => list.filter((o) => Math.hypot(o.x - x, o.z - z) < reach + AWAY);
  return {
    x,
    z,
    logs: LOGS.filter((l) => outside(l.shell.box, x, z) < AWAY),
    leaning: LEANING.filter((l) => outside(l.shell.box, x, z) < AWAY),
    props: PROPS.filter((l) => outside(l.box, x, z) < AWAY),
    gates: by(GATES, 130),
    loops: LOOPS.filter((l) => outside(l.box, x, z) < AWAY),
    mother: by([MOTHER], 330)[0],
    stump: by([STUMP], 130)[0],
  };
}

// m to the nearest special wood, less than 0 inside it.
export function woodAt({ x, z, logs, leaning, props, gates, loops, mother, stump }, y) {
  let air = AWAY;
  const rough = (scale, size) => (noise3(x / scale, y / scale, z / scale) - 0.5) * size;
  for (const l of logs) {
    let d = -tubeDistance(l.shell, x, y, z);
    if (d > 60) {
      air = Math.min(air, d);
      continue;
    }
    // Cut off with broken ends, not round ones.
    const [a, b] = l.shell;
    const along = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / l.long;
    d = Math.max(d + rough(15, 5), Math.abs(along - l.long / 2) - l.long / 2 + 8 + rough(13, 34));
    air = Math.min(air, Math.max(d, tubeDistance(l.hole, x, y, z)));
  }
  for (const l of leaning) {
    const d = -tubeDistance(l.shell, x, y, z);
    air = Math.min(air, d < 30 ? d + rough(13, 3) : d);
  }
  for (const l of props) {
    const d = -tubeDistance(l, x, y, z);
    air = Math.min(air, d < 30 ? d + rough(13, 6) : d);
  }
  for (const g of gates) {
    const dx = x - g.x;
    const dz = z - g.z;
    const off = Math.hypot(dx, dz);
    let d = off - g.size * trunk(Math.max(0, y / g.size), Math.atan2(dz, dx) - g.turn, clamp(y / GIANT, 0, 1));
    if (y > GIANT) d = Math.max(d, y - GIANT);
    if (d < 40 && y < g.to + 60) {
      const side = Math.abs(dx * Math.cos(g.turn) - dz * Math.sin(g.turn));
      // A hole with a round top and, if it is off the ground, a round bottom.
      const high = Math.max(y - (g.to - g.half), g.from + g.half - y, 0);
      d = Math.max(d + rough(16, 4), g.half - Math.hypot(side, high));
    }
    air = Math.min(air, d);
  }
  if (mother) {
    const m = mother;
    const dx = x - m.x;
    const dz = z - m.z;
    const off = Math.hypot(dx, dz);
    if (off < 330) {
      const a = Math.atan2(dz, dx);
      const fold = Math.sin(9 * a + y / 90) * 4 + Math.sin(17 * a - y / 60) * 2;
      let d = Math.max(off - m.r * (0.16 + 0.84 * (1 - clamp((y - 100) / (m.tall - 100), 0, 1)) ** 0.8) - fold, y - m.tall, 128 - y - 0.0016 * (off - 40) ** 2);
      for (const l of legs) d = softMin(d, -tubeDistance(l, x, y, z), 26);
      for (const l of LIMBS) d = softMin(d, -tubeDistance(l, x, y, z), 14);
      air = Math.min(air, d < 30 ? d + rough(17, 5) : d);
    } else air = Math.min(air, off - 250);
  }
  for (const l of loops) {
    let d = AWAY;
    for (const r of l.roots) d = softMin(d, -tubeDistance(r, x, y, z), 7);
    air = Math.min(air, d < 30 ? d + rough(11, 3) : d);
  }
  if (stump) {
    const s = stump;
    const dx = x - s.x;
    const dz = z - s.z;
    const a = Math.atan2(dz, dx);
    let d = Math.max(Math.hypot(dx, dz) - s.r * 0.86 - 9 * Math.exp(-y / 40) - (trunk(y / 3, a) - trunk(y / 3, 0.45)) * 1.6,
      y - s.tall - 26 * Math.sin(3 * a + 1) - 14 * Math.sin(8 * a));
    if (d < 40) d = Math.max(d + rough(16, 6), tubeDistance(STUMP_WAY, x, y, z) + rough(20, 4));
    air = Math.min(air, d);
  }
  return air;
}

// The grain of the wood at a place: across, along and across again, in m. Bark is long along the trunk.
export function grain(mapX, y, mapZ, out) {
  const [x, z] = toForest(mapX, mapZ);
  let best = Infinity;
  const take = (d, line) => {
    if (d >= best) return;
    best = d;
    if (!line) out.set(x, y, z);
    else {
      // The nearest piece of the line, and the way sideways from it, which stays level.
      let near = Infinity;
      let before = 0;
      const end = line[line.length - 1];
      const flat = Math.hypot(end[0] - line[0][0], end[2] - line[0][2]) || 1;
      const [sx, sz] = [(line[0][2] - end[2]) / flat, (end[0] - line[0][0]) / flat];
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i];
        const b = line[i + 1];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const [ux, uy, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long, (b[2] - a[2]) / long];
        const t = clamp((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz, 0, long);
        const [ox, oy, oz] = [x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t];
        const off = Math.hypot(ox, oy, oz);
        if (off < near) {
          near = off;
          out.set(ox * sx + oz * sz, before + t, ox * -sz * uy + oy * (sz * ux - sx * uz) + oz * sx * uy);
        }
        before += long;
      }
    }
  };
  for (const l of [...LOGS, ...LEANING]) take(Math.abs(tubeDistance(l.shell, x, y, z)), l.shell);
  for (const l of LIMBS) take(Math.abs(tubeDistance(l, x, y, z)), l);
  if (y < 150) for (const l of legs) take(Math.abs(tubeDistance(l, x, y, z)), l);
  for (const l of LOOPS) for (const r of l.roots) take(Math.abs(tubeDistance(r, x, y, z)), r);
  for (const g of GATES) take(Math.max(0, Math.hypot(x - g.x, z - g.z) - 60), null);
  if (y >= 150) take(Math.max(0, Math.hypot(x - MOTHER.x, z - MOTHER.z) - 90), null);
  take(Math.max(0, Math.hypot(x - STUMP.x, z - STUMP.z) - 90), null);
  return out;
}

// ---- Where the trees stand ----

// size: 1 is full grown. leaves: only the crown is drawn, the trunk is special wood.
let planted = null;
export const trees = () => planted ??= plant().filter((t) => {
  if (t.leaves || t.z > -11150) return true;
  // In the opened mouth: only where a tree can stand now, on the ground as it is now.
  const h = land(t.x, t.z);
  t.y = h - 1.5 - 6 * t.size;
  const s = water(t.x, t.z);
  return h > 3 && s.off > s.w + 24 * t.size + 14 && Math.hypot(land(t.x + 12, t.z) - h, land(t.x, t.z + 12) - h) / 12 < 0.95;
}).map((t) => {
  const [x, z] = fromForest(t.x, t.z);
  return { ...t, x, z, turn: t.turn - Math.PI / 2 };
});
function plant() {
  const rand = mulberry32(77);
  const list = [];
  const CELL = 60;
  const cells = new Map();
  const free = (x, z, room) => {
    const n = Math.ceil((room + 200) / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = cx - n; i <= cx + n; i++) {
      for (let j = cz - n; j <= cz + n; j++) {
        for (const t of cells.get(i * 1000 + j) || []) if (Math.hypot(t.x - x, t.z - z) < (room + t.room) / 2) return false;
      }
    }
    return true;
  };
  // Every way through the special wood stays open at both ends.
  const kept = [];
  for (const l of [...LOGS, ...LEANING]) {
    for (let s = -0.5 - 170 / l.long; s <= 0.5 + 170 / l.long; s += 0.1) kept.push([l.x + Math.sin(l.turn) * l.long * s, l.z + Math.cos(l.turn) * l.long * s, l.out + 26]);
  }
  for (const g of GATES) for (let s = -260; s <= 260; s += 40) kept.push([g.x + Math.sin(g.turn) * s, g.z + Math.cos(g.turn) * s, Math.max(48, 110 - Math.abs(s) * 0.6)]);
  for (const l of LOOPS) kept.push([l.x, l.z, l.big + 30]);
  for (const [x, , z, r] of STUMP_WAY) kept.push([x, z, r + 60]);
  kept.push([MOTHER.x, MOTHER.z, 330], [STUMP.x, STUMP.z, 170], ...GLADES);
  // The trees are planted by the ground as it was with a closed far end, because the random numbers are
  // taken in turn: another ground there would move every tree of the forest.
  const closed = (x, z) => land(x, z, true, false);
  const add = (t) => {
    list.push(t);
    const key = Math.floor(t.x / CELL) * 1000 + Math.floor(t.z / CELL);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(t);
  };
  const tryOne = (small) => {
    const x = mix(-3560, 3560, rand());
    const z = mix(-12360, -5640, rand());
    if (z > EDGE(x) - 70) return;
    const up = rise(x, z, false);
    let size = (0.09 + 0.91 * smoothstep(-5900, -7650, z)) * (0.66 + 0.42 * rand()) * (1 - 0.62 * up);
    if (small) size = Math.min(size, 0.05 + 0.09 * rand());
    const s = near(STREAM, x, z);
    const wide = 24 * size;
    if (s.off < s.w + wide + (small ? 0 : 14)) return;
    if (kept.some(([kx, kz, r]) => Math.hypot(kx - x, kz - z) < r + wide)) return;
    const room = small ? 22 : 30 + 122 * size;
    if (!free(x, z, room)) return;
    const h = closed(x, z);
    if (h < 3 || Math.hypot(closed(x + 12, z) - h, closed(x, z + 12) - h) / 12 > 0.95) return;
    add({ x, y: h - 1.5 - 6 * size, z, size, turn: rand() * Math.PI * 2, tone: rand(), room, small });
  };
  for (let i = 0; i < 26000; i++) tryOne(false);
  for (let i = 0; i < 9000; i++) tryOne(true); // young ones between the giants, to show how big those are
  for (const g of GATES) list.push({ x: g.x, y: 0, z: g.z, size: (GIANT + 14) / TREE.tall, wide: 1.25, turn: g.turn, tone: 0.5, leaves: true });
  list.push({ x: MOTHER.x, y: -10, z: MOTHER.z, size: 1.6, wide: 1.35, turn: 1, tone: 0.35, leaves: true });
  for (const l of LIMBS) {
    const [x, y, z] = l[l.length - 1];
    list.push({ x, y: y - 82, z, size: 0.34, wide: 2.6, turn: x, tone: 0.4, leaves: true }); // flat clouds of leaves
  }
  return list;
}

const HIT = 48;
// m to the nearest trunk of a list of trees, at most 40. Leaves and thin branches are not solid.
export function trunkField(list) {
  const around = new Map(); // the trees that can be near, for every square of HIT m
  for (const t of list) {
    if (t.leaves) continue;
    const reach = 52 * t.size + 40;
    for (let i = Math.floor((t.x - reach) / HIT); i <= Math.floor((t.x + reach) / HIT); i++) {
      for (let j = Math.floor((t.z - reach) / HIT); j <= Math.floor((t.z + reach) / HIT); j++) {
        const key = i * 1000 + j;
        if (!around.has(key)) around.set(key, []);
        around.get(key).push(t);
      }
    }
  }
  return (x, y, z) => {
    let best = 40;
    for (const t of around.get(Math.floor(x / HIT) * 1000 + Math.floor(z / HIT)) || []) {
      const h = (y - t.y) / t.size;
      if (h < -5) continue;
      if (h > TREE.tall) {
        best = Math.min(best, Math.hypot(y - t.y - t.size * TREE.tall, x - t.x, z - t.z));
        continue;
      }
      const d = Math.hypot(x - t.x, z - t.z);
      if (d > 52 * t.size + best) continue;
      best = Math.min(best, d - t.size * trunk(Math.max(0, h), Math.atan2(z - t.z, x - t.x) + t.turn));
    }
    return best;
  };
}
let field = null;
export const trunkDistance = (x, y, z) => (field ??= trunkField(trees()))(x, y, z);

export const streamLine = () => prepare(STREAM).line.map(([x, z]) => fromForest(x, z));
