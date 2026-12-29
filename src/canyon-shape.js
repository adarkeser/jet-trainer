// The shape of the grand canyon, the first part of the giant map. air(x, y, z) says how far a point
// is from the nearest rock: more than 0 in the air, less than 0 inside rock. Everything solid comes
// from this one function, so arches, caves and holes are as real as the walls. No drawing here.
//
// The numbers follow the jet: a 90 degree turn needs a radius of about 160 m at 600 km/h and 270 m
// at 830, and it is 16 m wide.
import { fbm, smoothstep, mulberry32 } from './noise.js';
import { clamp, mix, softMax, softMin, noise3, smoothLine, prepare, near, boxOf, tubeDistance, REACH } from './sdf.js';
import { ground, edge } from './forest-shape.js';
import { RIM, plateau, basin } from './layout.js';
import { pitAir, dugAir, dugNear } from './project-shape.js';
import { mouth } from './mountains-shape.js';

export const AREA = { x0: -2080, x1: 3200, z0: -10080, z1: 4800, y0: -20, y1: 620 }; // where the rock can have any shape

// The wall from the river up: how far out it is at each height. Cliffs of hard rock with slopes of
// softer rock between them, like the real one.
const WALL = [[0, 8], [26, 26], [40, 104], [84, 128], [98, 268], [150, 306], [162, 384], [200, 414], [212, 498], [246, 522]];
const SLOT = [[0, 44], [1, 110], [-1, 190], [2, 270], [6, 350], [22, 430], [48, 524]];

// The canyons. at: x, z, half width of the floor, how wide the wall's steps are, half width of the
// river, height of the floor over the main one.
export const PATHS = {
  main: {
    wall: WALL,
    rough: 1,
    at: [
      [0, 4240, 210, 1, 120, 0], [30, 3900, 130, 1, 60, 0], [130, 3500, 85, 1, 26, 0], [450, 3150, 120, 1, 26, 0], [640, 2750, 155, 1, 26, 0],
      [520, 2280, 85, 1, 26, 0], [180, 1900, 90, 1, 26, 0], [0, 1500, 240, 1, 40, 0], [-20, 1200, 300, 1, 60, 0], [-20, 900, 180, 1, 40, 0],
      [-10, 600, 80, 0.8, 24, 0], [0, 200, 74, 0.8, 24, 0], [0, -160, 70, 0.7, 24, 0], [190, -450, 60, 0.6, 24, 0], [600, -560, 56, 0.6, 24, 0],
      [835, -790, 60, 0.6, 24, 0], [600, -1020, 56, 0.6, 24, 0], [0, -1020, 54, 0.6, 24, 0], [-600, -1020, 56, 0.6, 24, 0], [-835, -1250, 60, 0.6, 24, 0],
      [-600, -1480, 56, 0.6, 24, 0], [0, -1480, 54, 0.6, 24, 0], [600, -1480, 56, 0.6, 24, 0], [835, -1710, 60, 0.6, 24, 0], [600, -1940, 56, 0.6, 24, 0],
      [60, -1950, 60, 0.7, 24, 0], [-330, -2090, 66, 0.8, 24, 0], [-360, -2420, 80, 0.9, 24, 0], [-90, -2720, 150, 1, 24, 0], [0, -3000, 230, 1, 24, 0],
      [0, -3300, 220, 1, 24, 0], [-20, -3620, 95, 1, 30, 0], [0, -3900, 190, 1, 110, 0], [0, -4180, 300, 1, 250, 0],
      [30, -4560, 130, 1, 70, 0], [110, -4860, 66, 0.8, 26, 0], [60, -5220, 90, 0.9, 26, 0], [-40, -5640, 200, 1, 26, 0],
      // Through the basin, and a short neck into the forest. The last ones are STREAM's in
      // src/forest-shape.js on the map, so the river meets itself.
      [40, -6100, 200, 1, 26, 0], [420, -6440, 200, 1, 26, 0], [1000, -6480, 200, 1, 26, 0], [1470, -6380, 110, 0.9, 26, 0],
      [1820, -6290, 66, 0.8, 26, 0], [2180, -6340, 74, 0.9, 26, 0], [2520, -6400, 150, 1, 26, 0], [2860, -6400, 200, 1, 26, 0], [3460, -6400, 200, 1, 26, 0], [3910, -6230, 200, 1, 26, 0],
    ],
  },
  // The straight way behind the first bend. In three places it is only wide enough for a jet on its side.
  slot: {
    wall: SLOT,
    rough: 0,
    at: [
      [70, 3640, 34, 1, 0, 0], [0, 3400, 20, 1, 0, 0], [-40, 3250, 17, 1, 0, 0], [-52, 3190, 9.2, 1, 0, 0], [-60, 3140, 9.2, 1, 0, 0], [-68, 3080, 17, 1, 0, 0],
      [-70, 2880, 19, 1, 0, 0], [-58, 2740, 17, 1, 0, 0], [-50, 2680, 8.8, 1, 0, 0], [-44, 2630, 8.8, 1, 0, 0], [-36, 2570, 17, 1, 0, 0], [-20, 2400, 20, 1, 0, 0],
      [-14, 2290, 17, 1, 0, 0], [-6, 2230, 8.4, 1, 0, 0], [2, 2180, 8.4, 1, 0, 0], [12, 2120, 17, 1, 0, 0], [60, 1950, 26, 1, 0, 0], [130, 1830, 34, 1, 0, 0],
    ],
  },
  // The long way back from the needles to the bowl, narrow and higher up.
  back: {
    wall: WALL,
    rough: 0.7,
    at: [
      [-60, -3060, 60, 0.5, 0, 26], [-430, -3030, 50, 0.5, 0, 40], [-900, -2850, 46, 0.5, 0, 60], [-1270, -2450, 48, 0.5, 0, 80], [-1420, -1900, 44, 0.5, 0, 90],
      [-1330, -1400, 46, 0.5, 0, 90], [-1500, -900, 46, 0.5, 0, 90], [-1530, -350, 46, 0.5, 0, 85], [-1330, 150, 46, 0.5, 0, 75], [-1280, 640, 48, 0.5, 0, 60],
      [-900, 1030, 50, 0.5, 0, 45], [-420, 1180, 60, 0.6, 0, 28], [-160, 1200, 60, 0.6, 0, 10],
    ],
  },
};

// Round holes through rock: x, y, z, radius along the way.
export const TUBES = {
  // From the bowl through the mountain, out behind the waterfall in the first bend of the necks.
  cave: [
    [-150, 170, 980, 46], [-330, 165, 860, 44], [-520, 160, 700, 46], [-650, 160, 480, 60], [-700, 160, 250, 74], [-700, 155, 20, 60],
    [-690, 150, -220, 48], [-690, 150, -460, 48], [-690, 150, -700, 50], [-690, 150, -900, 52], [-680, 150, -1010, 54],
  ],
  // Dive in from the plateau, and climb out to it.
  drop: [[-690, 640, 1010, 72], [-692, 500, 880, 60], [-696, 340, 700, 50], [-699, 220, 520, 48], [-700, 165, 330, 52]],
  climb: [[-698, 160, 90, 50], [-694, 185, -60, 46], [-690, 280, -230, 46], [-690, 420, -370, 54], [-690, 620, -540, 72]],
};
// Straight up, only for light.
const SHAFTS = [[-655, 480, 34], [-705, 215, 42], [-690, -640, 32]];

// Holes made after the rocks that stand in the canyon, so they go through them too.
const WINDOWS = [
  // Through the walls of the necks. Each one lets you skip a bend.
  [[-250, 175, -930, 40], [-180, 165, -1250, 34], [-130, 170, -1570, 40]],
  [[320, 190, -480, 40], [270, 170, -790, 33], [230, 170, -1110, 40]],
  [[130, 170, -1400, 40], [190, 160, -1710, 32], [240, 165, -2010, 40]],
  // Through the table rock in the bowl.
  [[-190, 205, 1290, 36], [-20, 200, 1200, 27], [150, 205, 1110, 36]],
];

// Tables of rock left standing. rx, rz: half sizes at the foot, turn: which way the long side points.
const TABLES = [
  { x: -20, z: 1200, rx: 168, rz: 112, turn: 0.5, top: 352, lean: 0.2 },
  { x: 626, z: 2770, rx: 46, rz: 165, turn: -0.16, top: 372, lean: 0.2 }, // the fork
];

// Walls across the canyon with one long hole in each, turned a little more every time.
export const RIBS = [[560, 0, 19], [390, 25, 16], [225, 50, 14], [65, 75, 12], [-90, 90, 10.5]].map(([z, deg, narrow], i) => (
  { z, turn: (deg * Math.PI) / 180, narrow, long: 52, x: [-6, 6, -10, 8, 0][i], y: [150, 168, 150, 172, 160][i], top: 318 - i * 6, thick: 9 }));

// The great arch before the last lake, with a small hole high up in it.
export const ARCH = { z: -3640, x: -20, top: 436, thick: 34, wide: 84, high: 235, eye: { x: 38, y: 372, r: 15 } };

// One huge slab that fell and leans on the wall. Under it is a gap.
export const SLAB = { x: 330, y: 122, z: 2075, long: 190, half: 40, thick: 17, tilt: 0.62, turn: -0.75 };

// The needles: thin towers of rock in the wide part.
export const NEEDLES = (() => {
  const rand = mulberry32(12);
  const list = [];
  for (let tries = 0; tries < 6000 && list.length < 34; tries++) {
    const z = -2700 - rand() * 760;
    const x = (rand() - 0.5) * 560;
    const r = 9 + rand() * 11;
    const wide = near(PATHS.main, x, z);
    if (wide.off > wide.w + 30) continue;
    if (list.some((n) => Math.hypot(n.x - x, n.z - z) < 82 + n.r + r)) continue;
    list.push({ x, z, r, top: 150 + rand() * 190, seed: rand() * 100 });
  }
  return list;
})();

// A wall's line for one spot: how far out and how high each corner is. The floor lifts the bottom
// of the wall and leaves the rim where it is.
const lineAt = (wall, k, floor) => {
  const out = new Float64Array(wall.length * 2);
  wall.forEach(([u, h], i) => {
    out[i * 2] = u * k;
    out[i * 2 + 1] = h + floor * (1 - h / RIM);
  });
  return out;
};

// Distance to that line, in the plane across the canyon. More than 0 in the open.
function wallDistance(line, u, y) {
  const n = line.length;
  const y0 = line[1];
  const last = line[n - 2];
  const top = line[n - 1];
  let best = Infinity;
  let edge = 0;
  for (let i = 0; i < n - 2; i += 2) {
    const ax = line[i];
    const ay = line[i + 1];
    const dx = line[i + 2] - ax;
    const dy = line[i + 3] - ay;
    const t = clamp(((u - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const d = (u - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
    if (d < best) best = d;
    if (y > ay && y <= ay + dy) edge = ax + (dx * (y - ay)) / dy;
  }
  // The flat floor before the wall. Over the rim it goes on straight up, where the plateau takes over.
  if (y > top) edge = last;
  const low = Math.max(0, u - line[0]) ** 2 + (y - y0) ** 2;
  const high = (u - last) ** 2 + Math.max(0, top - y) ** 2;
  best = Math.sqrt(Math.min(best, low, high));
  return y > y0 && u < edge ? best : -best;
}

const tubes = [...Object.values(TUBES).map((t) => smoothLine(t, 30))];
const windows = WINDOWS.map((t) => smoothLine(t, 30));
for (const t of [...tubes, ...windows]) t.box = boxOf(t);

// Steps in the rock of tables and needles at the same heights as in the walls.
const ledge = (y) => {
  for (let i = 0; i < WALL.length - 1; i++) {
    if (y <= WALL[i + 1][1]) return mix(WALL[i][0], WALL[i + 1][0], clamp((y - WALL[i][1]) / (WALL[i + 1][1] - WALL[i][1]), 0, 1));
  }
  return WALL[WALL.length - 1][0];
};

// Everything about a spot of the map that does not change with height.
export function column(x, z) {
  const c = { x, z, paths: [], plateau: plateau(x, z), solids: [] };
  // Points and bays in the walls, bigger higher up.
  const spur = (fbm(x / 210, z / 210, 3, 31) - 0.5) * 2;
  const small = (fbm(x / 62, z / 62, 2, 77) - 0.5) * 2;
  for (const path of Object.values(PATHS)) {
    const n = near(path, x, z);
    if (n.off - n.w < REACH) c.paths.push({ n, wall: path.wall, line: lineAt(path.wall, n.k, n.floor), rough: path.rough, spur, small });
  }
  if (z > 4200) c.mouth = mouth(x, z); // the high valley comes in over the canyon's first lake
  // The forest's valley: a cliff on this side, and its ground is the canyon's floor.
  const out = edge(x, z);
  if (out < REACH) {
    const n = { off: out, w: 0, k: 1, river: 0, floor: (ground(x, z, false) - WALL[0][1]) / (1 - WALL[0][1] / RIM) };
    c.paths.push({ n, wall: WALL, line: lineAt(WALL, 1, n.floor), rough: 1.5, spur, small });
  }
  // The basin. Its floor rises a little toward the walls.
  const around = basin(x, z);
  if (around < REACH) {
    const n = { off: around, w: 0, k: 1, river: 0, floor: 16 * smoothstep(-900, -100, around) + 14 * fbm(x / 260, z / 260, 2, 44) };
    c.paths.push({ n, wall: WALL, line: lineAt(WALL, 1, n.floor), rough: 1.5, spur, small });
  }
  for (const t of TABLES) {
    const cos = Math.cos(t.turn);
    const sin = Math.sin(t.turn);
    const a = (x - t.x) * cos - (z - t.z) * sin;
    const b = (x - t.x) * sin + (z - t.z) * cos;
    const len = Math.hypot(a / t.rx, b / t.rz);
    const off = len < 1e-3 ? 0 : (Math.hypot(a, b) * (len - 1)) / len; // m outside the foot
    if (off < 90) c.solids.push({ table: t, off: off + small * 22 + spur * 14 });
  }
  for (const s of NEEDLES) {
    const off = Math.hypot(x - s.x, z - s.z);
    if (off < s.r + 70) c.solids.push({ needle: s, off });
  }
  return c;
}

// The distance to rock at height y over a column.
export function airAt(c, y) {
  const { x, z } = c;
  let air = y - c.plateau;
  for (const { n, line, rough, spur, small } of c.paths) {
    const high = clamp((y - 20) / 380, 0, 1);
    // The bends of the necks keep their walls, so the bays are smaller there.
    const u = n.off - n.w - rough * (spur * (10 + 46 * high) * n.k + small * (4 + 9 * high));
    let d = wallDistance(line, u, y);
    if (n.river > 0) { // the river's bed
      const bed = Math.min(n.river + 9 - n.off, 40) * 0.5;
      d = softMax(d, Math.min(bed, y + 9), 6);
    }
    air = softMax(air, Math.min(d, 90), 14);
  }
  if (c.mouth) air = softMax(air, Math.min((y - c.mouth.h) * c.mouth.cos, 90), 10);
  if (x < -100 && x > -900 && z > -1250 && z < 1300) {
    for (const t of tubes) {
      const d = tubeDistance(t, x, y, z);
      air = softMax(air, d > -20 ? d + (noise3(x / 34, y / 34, z / 34) - 0.5) * 9 : d, 16);
    }
    for (const [sx, sz, r] of SHAFTS) {
      const off = Math.hypot(x - sx, z - sz);
      if (y > 150) air = softMax(air, r - off + (off < r + 20 ? (noise3(x / 26, y / 40, z / 26) - 0.5) * 8 : 0), 14);
    }
  }
  if (Math.abs(air) < 14) { // broken rock, only where the surface is
    const calm = c.paths.some((p) => p.wall === SLOT && p.n.off - p.n.w < 60) ? 0 : 1;
    if (calm) air += (noise3(x / 31, y / 19, z / 31) - 0.5) * (y < 60 && z < -5000 ? 1.5 : 7);
  }
  if (z < -7400 && dugNear(x, z)) { // the mine and its tunnel
    const rough = Math.abs(air) < 14 ? 0 : (noise3(x / 24, y / 24, z / 24) - 0.5) * 5;
    air = softMax(air, pitAir(x, y, z) + rough, 5);
    air = softMax(air, dugAir(x, y, z) + rough * 0.6, 8);
  }
  for (const s of c.solids) {
    let d;
    if (s.table) {
      const { table: t } = s;
      const slim = ledge(y) * t.lean;
      d = Math.max((s.off + slim) * 0.93, y - t.top - s.off * 0.03);
      if (Math.abs(d) < 14) d += (noise3(x / 31, y / 19, z / 31) - 0.5) * 6;
    } else {
      const { needle: n } = s;
      // Hard layers stick out, and a hard cap sits on top.
      const layer = noise3(n.seed, y / 23, 0) * 5 - 2.5;
      const foot = 30 * Math.exp(-(y - 8) / 34);
      // Broken sides, so they look split off the wall and not turned on a lathe.
      const side = (noise3(x / 13 + n.seed, y / 70, z / 13) - 0.5) * 11 + (noise3(x / 24, y / 30, z / 24) - 0.5) * 7;
      d = Math.max(s.off - n.r * mix(1.45, 0.78, clamp(y / n.top, 0, 1)) - foot - layer + side, y - n.top + (x - n.x) * 0.5 * Math.sin(n.seed) + (z - n.z) * 0.5 * Math.cos(n.seed));
    }
    air = softMin(air, d, 12);
  }
  if (z > -110 && z < 580 && Math.abs(x) < 330) {
    for (const r of RIBS) {
      const a = Math.abs(z - r.z);
      if (a > 60) continue;
      const thick = r.thick + Math.max(0, 60 - y) * 0.12;
      const wall = Math.max(a - thick, y - r.top - 14 * Math.sin(x / 47 + r.z));
      const p = (x - r.x) * Math.cos(r.turn) + (y - r.y) * Math.sin(r.turn);
      const q = (y - r.y) * Math.cos(r.turn) - (x - r.x) * Math.sin(r.turn);
      const hole = Math.min((1 - Math.hypot(p / r.long, q / r.narrow)) * r.narrow, 40);
      air = softMin(air, Math.max(wall, hole), 5);
    }
  }
  if (Math.abs(z - ARCH.z) < 90 && Math.abs(x - ARCH.x) < 420) {
    const wall = Math.max(Math.abs(z - ARCH.z) - ARCH.thick - (noise3(x / 40, y / 24, 9) - 0.5) * 12, y - ARCH.top + ((x - ARCH.x) / 60) ** 2);
    const below = y < 60 ? Math.abs(x - ARCH.x) / ARCH.wide : Math.hypot((x - ARCH.x) / ARCH.wide, (y - 60) / ARCH.high);
    const hole = Math.max((1 - below) * ARCH.wide, ARCH.eye.r - Math.hypot(x - ARCH.eye.x, y - ARCH.eye.y));
    air = softMin(air, Math.max(wall, hole), 8);
  }
  if (Math.hypot(x - SLAB.x, z - SLAB.z) < 260) {
    const s = SLAB;
    const cx = (x - s.x) * Math.cos(s.turn) - (z - s.z) * Math.sin(s.turn);
    const cz = (x - s.x) * Math.sin(s.turn) + (z - s.z) * Math.cos(s.turn);
    const a = cx * Math.cos(s.tilt) + (y - s.y) * Math.sin(s.tilt);
    const b = (y - s.y) * Math.cos(s.tilt) - cx * Math.sin(s.tilt);
    const rough = (noise3(x / 28, y / 28, z / 28) - 0.5) * 6;
    air = softMin(air, Math.max(Math.abs(a) - s.long, Math.abs(b) - s.thick, Math.abs(cz) - s.half) + rough, 6);
  }
  for (const t of windows) {
    air = softMax(air, tubeDistance(t, x, y, z), 8);
  }
  return air;
}

export const air = (x, y, z) => airAt(column(x, z), y);

// Ways through the canyon, for testing: lines of points a jet can follow.
export const lineOf = (name) => prepare(PATHS[name]).line;
export const tubeLines = tubes;
export const windowLines = windows;

export const START = { x: 0, y: 660, z: 4790 };
