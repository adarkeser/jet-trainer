// The shape of the wild mountains, the top of the giant map: a high valley from the canyon's head to
// the fjord, three great peaks split by cracks, two bowls behind them, and a glacier that ends in the
// sea. No drawing here, and no three (it runs in threads).
//
// Most of it is a height for every place. What a height cannot say (cracks, tunnels, stones that got
// stuck, the glacier's front) is cut in or added after that.
import { fbm, smoothstep, mulberry32 } from './noise.js';
import { clamp, mix, softMax, softMin, noise3, smoothLine, near, boxOf, tubeDistance } from './sdf.js';
import { plateau, meet, MEET } from './layout.js';
import { column as canyonColumn, airAt as canyonAir } from './canyon-shape.js';

export const CELL = 12;
// A bit bigger than MOUNTAINS in layout.js, so it reaches under its neighbours.
export const ROCK_AREA = { x0: -576, x1: 9792, z0: 4704, z1: 10848, y0: -20, y1: 1708 };

// ---- Peaks ----
// x, z, height, how fast they fall off (m), which way their edges point.
const PEAKS = [
  [4430, 7540, 1650, 690, 0.5], [5960, 7430, 1520, 640, 1.9], [2400, 7400, 1470, 620, 2.7],
  [3700, 9980, 1330, 560, 0.2], [5000, 10080, 1400, 560, 1.2], [6550, 9900, 1480, 600, 2.2], [8350, 8600, 1500, 660, 0.9], [1050, 8950, 1230, 560, 1.6], [2250, 9980, 1200, 520, 2.9],
  [2700, 5720, 1130, 430, 0.7], [4300, 5690, 1230, 440, 1.5], [6050, 5700, 1290, 460, 2.4], [7700, 5860, 1200, 440, 0.1], [450, 7000, 1050, 520, 1.1], [9000, 6250, 980, 400, 1.7],
];
// Sharp ridges between them: from, to (x, z, height).
const RIDGES = [
  [2400, 7400, 1290, 3516, 7560, 1090], [3516, 7560, 1090, 4430, 7540, 1380], [4430, 7540, 1360, 5250, 7600, 1120], [5250, 7600, 1120, 5960, 7430, 1340],
  [4430, 7540, 1380, 3860, 8750, 1150], [3860, 8750, 1150, 3820, 9500, 1100], [3820, 9500, 1100, 3700, 9980, 1230], [3700, 9980, 1200, 5000, 10080, 1200],
  [5000, 10080, 1200, 6550, 9900, 1210], [6550, 9900, 1220, 7750, 9450, 1050], [7750, 9450, 1050, 8350, 8600, 1290], [2250, 9980, 1060, 3700, 9980, 1100], [1050, 8950, 1030, 2250, 9980, 990],
  [2700, 5720, 940, 4300, 5690, 960], [4300, 5690, 980, 6050, 5700, 1010], [6050, 5700, 1010, 7700, 5860, 950],
];

// ---- Valleys ----
// at: x, z, half width of the floor, unused, half width of the water, height of the floor.
export const VALLEYS = {
  // From the edge over the canyon to the fjord.
  high: { at: [
    [0, 4400, 60, 1, 15, 242], [0, 4700, 60, 1, 15, 242], [60, 5050, 74, 1, 16, 242], [300, 5450, 110, 1, 22, 242], [800, 5900, 210, 1, 130, 242], [1300, 6200, 180, 1, 40, 243], [1900, 6420, 190, 1, 0, 258],
    [2700, 6540, 200, 1, 0, 286], [3500, 6520, 210, 1, 0, 314], [4500, 6470, 270, 1, 0, 326], [5500, 6450, 240, 1, 0, 332], [6500, 6500, 240, 1, 0, 330],
    [7400, 6640, 250, 1, 0, 240], [8300, 6930, 255, 1, 0, 70], [9000, 7190, 250, 1, 0, -30], [9600, 7300, 250, 1, 0, -30], [10100, 7320, 250, 1, 0, -30],
  ] },
  // Behind the west peak: up from the lake to the first bowl.
  west: { at: [[1150, 6250, 120, 1, 0, 262], [820, 7000, 105, 1, 0, 372], [1150, 7850, 110, 1, 0, 490], [1750, 8600, 150, 1, 0, 575], [2500, 9000, 300, 1, 0, 604], [3200, 9080, 300, 1, 0, 606]] },
  // The second bowl, behind the highest peak.
  bowl: { at: [[4480, 9120, 330, 1, 0, 604], [5100, 9260, 330, 1, 0, 606]] },
  // From there round the middle peak and down to the glacier.
  east: { at: [[5100, 9260, 250, 1, 0, 606], [5950, 9080, 180, 1, 0, 640], [6700, 8700, 190, 1, 0, 640], [7150, 8050, 210, 1, 0, 575], [7350, 7350, 230, 1, 0, 430], [7400, 6640, 240, 1, 0, 300]] },
};
const side = (u) => (u <= 0 ? 0 : (u / 9.5) ** 1.72); // a glacier made them: flat below, then steeper and steeper

// Still water: x, z, half sizes, height.
export const LAKES = [
  { x: 4640, z: 6470, rx: 430, rz: 190, y: 316 },
  { x: 4760, z: 9170, rx: 300, rz: 210, y: 598 },
];
export const FIRST = 240; // m, the water of the first lake and of the river that leaves it over the canyon's edge

// ---- Ice ----
// How high the glacier's back is along the high valley, by x.
const BACK = [[5400, 318], [5700, 380], [6200, 440], [6800, 474], [7400, 460], [8000, 404], [8600, 336], [9000, 292], [9300, 268]];
const backAt = (x) => {
  if (x <= BACK[0][0]) return BACK[0][1] - (BACK[0][0] - x) * 0.5;
  for (let i = 1; i < BACK.length; i++) if (x <= BACK[i][0]) return mix(BACK[i - 1][1], BACK[i][1], (x - BACK[i - 1][0]) / (BACK[i][0] - BACK[i - 1][0]));
  return BACK.at(-1)[1];
};
export const FRONT = 9255; // x, where it breaks off into the sea

// Towers of ice where the glacier comes down the steep place: x, z, radius, height.
export const TOWERS = (() => {
  const rand = mulberry32(88);
  const list = [];
  for (let tries = 0; tries < 4000 && list.length < 17; tries++) {
    const [x, z] = [6960 + rand() * 640, 7120 + rand() * 1000];
    const n = near(VALLEYS.east, x, z);
    const r = 13 + rand() * 13;
    if (n.off > n.w + 40 || list.some((t) => Math.hypot(t.x - x, t.z - z) < 92 + r + t.r)) continue;
    list.push({ x, z, r, tall: 90 + rand() * 110, seed: rand() * 100 });
  }
  return list;
})();

// ---- Cracks ----
// at: x, z, half width, unused, unused, floor. wider: how much wider per metre up. The slits that need
// a jet on its side run straight along the grid the rock is measured on, or they would come out too thin.
export const CRACKS = {
  // Splits the highest peak like lightning, from the high valley to the second bowl.
  lightning: { wider: 0.035, rough: 5, at: [
    [4480, 6640, 90, 1, 0, 326], [4440, 6920, 40, 1, 0, 328], [4580, 7270, 32, 1, 0, 350], [4390, 7680, 31, 1, 0, 420], [4600, 8090, 31, 1, 0, 500], [4500, 8470, 34, 1, 0, 570], [4620, 8800, 80, 1, 0, 604],
  ] },
  // Through the ridge between the west peak and the highest one. Three places fit only a jet on its side.
  knife: { wider: 0, rough: 0, at: [
    [3516, 6640, 44, 1, 0, 330], [3516, 6900, 20, 1, 0, 345], [3516, 7010, 6.6, 1, 0, 352], [3516, 7120, 6.6, 1, 0, 360], [3516, 7230, 20, 1, 0, 372], [3516, 7480, 20, 1, 0, 410], [3516, 7590, 6.6, 1, 0, 430],
    [3516, 7700, 6.6, 1, 0, 450], [3516, 7810, 20, 1, 0, 470], [3516, 8060, 20, 1, 0, 520], [3516, 8170, 6.6, 1, 0, 540], [3516, 8270, 6.6, 1, 0, 555], [3516, 8380, 20, 1, 0, 575], [3516, 8700, 60, 1, 0, 604],
  ] },
};
// Through the middle peak, straight, but leaning over: you bank with it all the way.
export const BLADE = { from: [5780, 6620], to: [6260, 8860], floor: [440, 650], wide: 15.5, lean: 0.72, middle: 130 };
{
  const [dx, dz] = [BLADE.to[0] - BLADE.from[0], BLADE.to[1] - BLADE.from[1]];
  BLADE.long = Math.hypot(dx, dz);
  BLADE.dir = [dx / BLADE.long, dz / BLADE.long];
  BLADE.cos = 1 / Math.hypot(1, BLADE.lean);
}
// Stones that fell into the lightning and got stuck: x, y, z, radius.
export const STUCK = [[4470, 500, 7030, 44], [4560, 720, 7230, 46], [4490, 590, 7490, 42], [4392, 860, 7690, 50], [4490, 640, 7885, 42], [4590, 930, 8110, 52], [4555, 730, 8290, 42]];

// ---- Holes ----
// x, y, z, radius along the way.
export const HOLES = {
  window: [[3080, 770, 9080, 110], [3480, 785, 9120, 74], [3850, 800, 9160, 58], [4150, 785, 9185, 68], [4480, 760, 9200, 110]], // between the two bowls
  eye: [[3020, 985, 7240, 40], [3010, 985, 7420, 24], [3000, 985, 7570, 21], [2990, 985, 7720, 24], [2985, 985, 7900, 40]], // high in the ridge, small
  // Under the ice, from the crevasse to the sea, with a second way in from above.
  under: [[8300, 262, 6752, 50], [8470, 236, 6796, 54], [8640, 202, 6920, 54], [8820, 164, 7080, 50], [9000, 128, 7195, 49], [9200, 98, 7270, 54], [9420, 86, 7298, 68]],
  down: [[8180, 500, 7290, 66], [8330, 392, 7260, 50], [8530, 280, 7215, 46], [8760, 186, 7170, 46], [9000, 128, 7195, 48]],
};
// The long crevasse in the glacier's back. It runs along the grid too.
export const CREVASSE = { wider: 0.02, rough: 0, at: [
  [7120, 6744, 46, 1, 0, 452], [7300, 6744, 38, 1, 0, 408], [7600, 6744, 22, 1, 0, 306], [7720, 6744, 6.6, 1, 0, 286], [7830, 6744, 6.6, 1, 0, 276], [7940, 6744, 20, 1, 0, 262], [8060, 6744, 30, 1, 0, 236], [8240, 6752, 46, 1, 0, 218], [8370, 6772, 50, 1, 0, 210],
] };
const holes = Object.entries(HOLES).map(([name, points]) => {
  const line = smoothLine(points, 40);
  line.box = boxOf(line);
  line.ice = name === 'under' || name === 'down';
  return line;
});

// ---- The height of the land ----

const LOW = 470;
function peaks(x, z) {
  const wx = x + (fbm(x / 380, z / 380, 3, 401) - 0.5) * 250;
  const wz = z + (fbm(x / 380, z / 380, 3, 455) - 0.5) * 250;
  // Hollow flanks: steep under the top, wide at the foot.
  let h = 0;
  for (const [px, pz, top, wide, turn] of PEAKS) {
    const [dx, dz] = [wx - px, wz - pz];
    const d = Math.hypot(dx, dz);
    if (d > wide * 4) continue;
    const a = Math.atan2(dz, dx) + turn;
    const edge = Math.abs(Math.cos(a * 2)) * 0.62 + Math.abs(Math.cos(a * 1.5 + 1)) * 0.38; // four edges with faces between them
    h = Math.max(h, (top - LOW) * Math.exp((-d * (1.3 - 0.55 * edge)) / wide));
  }
  for (const [ax, az, ah, bx, bz, bh] of RIDGES) {
    const [ex, ez] = [bx - ax, bz - az];
    const t = clamp(((wx - ax) * ex + (wz - az) * ez) / (ex * ex + ez * ez), 0, 1);
    const d = Math.hypot(wx - ax - ex * t, wz - az - ez * t);
    if (d < 1500) h = Math.max(h, (mix(ah, bh, t) - LOW) * Math.exp(-d / 400));
  }
  return LOW + h;
}

// The ground without ice, and the top of the ice (or a very low number).
export function land(x, z) {
  const flat = plateau(x, z);
  const out = Math.min(x + 528, z - 5120, 10790 - z, 9590 - x);
  let h = flat;
  if (out > 0) {
    let raw = peaks(x, z);
    const rib = 1 - Math.abs(fbm(x / 360, z / 360, 5, 417) * 2 - 1); // sharp ribs and gullies
    raw += (rib - 0.68) * (150 + 260 * smoothstep(600, 1000, raw));
    h = mix(flat, raw, smoothstep(0, 560, out));
  }
  const bay = (fbm(x / 170, z / 170, 3, 463) - 0.5) * 2;
  let ice = -1e3;
  const n = near(VALLEYS.high, x, z);
  let u = n.off - n.w;
  if (u < 520) {
    const calm = smoothstep(4700, 5400, z) * (1 - smoothstep(9000, 9300, x));
    h = softMin(h, n.floor + side(u + bay * 60 * calm * smoothstep(-20, 120, u)) + (u < 0 ? bay * 4 * calm : 0), 40);
    if (n.river > 0) h = Math.min(h, FIRST - 8 + Math.max(0, n.off - n.river) * 0.5);
    if (x > 5300) ice = backAt(x) + 16 * (1 - (n.off / 300) ** 2) + bay * 9;
  }
  for (const name of ['west', 'bowl', 'east']) {
    const v = near(VALLEYS[name], x, z);
    u = v.off - v.w;
    if (u > 520) continue;
    h = softMin(h, v.floor + side(u + bay * 60 * smoothstep(-20, 120, u)) + (u < 0 ? bay * 6 : 0), 40);
    // Ice comes from the upper bowl and hangs down to the glacier.
    if (name === 'east') ice = softMax(ice, v.floor + 66 * smoothstep(5500, 6300, x) + bay * 16 - 12 + 60 * smoothstep(8200, 6900, z), 30);
  }
  for (const l of LAKES) {
    const off = Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz);
    if (off < 1.5) h = Math.min(h, l.y - 9 + smoothstep(0.86, 1.4, off) * 60);
  }
  if (x > 9260) {
    const k = smoothstep(9260, 9560, x);
    h = mix(h, meet(z), k);
  }
  return [h, ice];
}

// ---- Columns ----

// The front breaks off in tall blocks.
const edgeOf = (x, y, z) => {
  const row = Math.floor((z + (noise3(z / 60, y / 80, 5) - 0.5) * 24) / 31);
  const step = Math.floor((y + 60 * noise3(row, 4, 4)) / 74);
  return FRONT + (noise3(z / 70, y / 120, 3) - 0.5) * 60 + (noise3(row, step, 7) - 0.5) * 58 + (noise3(z / 17, y / 30, 8) - 0.5) * 14;
};

function details(c) {
  const { x, z } = c;
  const { h, ice } = c;
  c.low = h - 14;
  c.high = Math.max(h, x < FRONT + 60 ? ice : -1e3) + 14;
  for (const name of ['lightning', 'knife']) {
    const n = near(CRACKS[name], x, z);
    const { wider } = CRACKS[name];
    if (n.off - n.w > wider * 1300 + 60) continue;
    c.cracks.push({ n, wider, rough: CRACKS[name].rough });
    c.low = Math.min(c.low, n.floor - 14);
  }
  const b = BLADE;
  const along = (x - b.from[0]) * b.dir[0] + (z - b.from[1]) * b.dir[1];
  const across = (x - b.from[0]) * b.dir[1] - (z - b.from[1]) * b.dir[0];
  if (along > -90 && along < b.long + 90 && across > -260 && across < 980) {
    const floor = mix(b.floor[0], b.floor[1], clamp(along / b.long, 0, 1));
    c.blade = { along, across, floor };
    c.low = Math.min(c.low, Math.max(floor, floor + b.middle + across / b.lean - 60) - 14);
  }
  if (x > 7060 && x < 8500 && Math.abs(z - 6744) < 90) {
    c.crevasse = near(CREVASSE, x, z);
    c.low = Math.min(c.low, c.crevasse.floor - 14);
  }
  for (const line of holes) {
    const [x0, x1, z0, z1, y0] = line.box;
    if (x < x0 - 40 || x > x1 + 40 || z < z0 - 40 || z > z1 + 40) continue;
    c.holes.push(line);
    c.low = Math.min(c.low, y0 - 14);
  }
  for (const t of TOWERS) {
    const off = Math.hypot(x - t.x, z - t.z);
    if (off > t.r + 70) continue;
    c.towers.push({ t, off });
    c.high = Math.max(c.high, ice + t.tall + 14);
  }
  if (z < 5190) {
    c.canyon = canyonColumn(x, z);
    c.low = Math.min(c.low, -30);
    c.high = Math.max(c.high, 545);
  }
}

// All columns of one block at once: the slope comes from the neighbours. S x S columns, cell m apart.
// Each one says between which heights there can be a surface.
export function block(x0, z0, cell, S) {
  const w = S + 2;
  const land2 = new Array(w * w);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) land2[j * w + i] = land(x0 + (i - 1) * cell, z0 + (j - 1) * cell);
  const list = new Array(S * S);
  for (let j = 0; j < S; j++) {
    for (let i = 0; i < S; i++) {
      const o = (j + 1) * w + i + 1;
      const tilt = (k) => 1 / Math.hypot(1, (land2[o + 1][k] - land2[o - 1][k]) / (2 * cell), (land2[o + w][k] - land2[o - w][k]) / (2 * cell));
      const c = { x: x0 + i * cell, z: z0 + j * cell, h: land2[o][0], cos: tilt(0), ice: land2[o][1], iceCos: Math.max(0.5, tilt(1)), cracks: [], holes: [], towers: [], canyon: null, blade: null, crevasse: null };
      details(c);
      list[j * S + i] = c;
    }
  }
  return list;
}
const E = 6;
export const column = (x, z) => block(x, z, E, 1)[0];

function lump(x, y, z, r, s) { // m to a broken stone
  const d = Math.hypot(x, y * 1.15, z) - r;
  return d > 40 ? d - 10 : d + (noise3(x / 17 + s, y / 15, z / 17) - 0.5) * 17;
}

// The distance to anything solid at height y.
export function airAt(c, y) {
  const { x, z } = c;
  // Rock.
  let air = (y - c.h) * c.cos;
  const wild = (1 - smoothstep(9330, 9560, x)) * smoothstep(5080, 5250, z);
  if (Math.abs(air) < 26 && wild > 0) {
    // Broken faces, only where it is steep. Meadows and lake shores stay smooth.
    const steep = 1 - smoothstep(0.62, 0.9, c.cos);
    if (steep > 0) air += ((noise3(x / 46, y / 30, z / 46) - 0.5) * 22 + (noise3(x / 21, y / 13, z / 21) - 0.5) * 10) * steep * wild;
  }
  for (const { n, wider, rough } of c.cracks) {
    const up = y - n.floor;
    let d = n.w + wider * Math.max(0, up) - n.off;
    if (rough && d > -30 && d < 30) d += (noise3(x / 38, y / 60, z / 38) - 0.5) * 2 * rough;
    air = softMax(air, Math.min(d, up, 70), 6);
  }
  if (c.blade) {
    const b = BLADE;
    const { along, across, floor } = c.blade;
    const pinch = 4.5 * (smoothstep(560, 640, along) * smoothstep(820, 740, along) + smoothstep(1430, 1510, along) * smoothstep(1690, 1610, along));
    const d = Math.min(b.wide - pinch - Math.abs(across - (y - floor - b.middle) * b.lean) * b.cos, y - floor, along + 60, b.long + 60 - along, 70);
    air = softMax(air, d, 6);
  }
  // Ice lies on the rock, up to where it breaks off.
  let ice = 1e3;
  if (x < FRONT + 90 && c.ice > 0) {
    ice = (y - c.ice) * c.iceCos;
    if (ice < 40 && x > 6300 && ice > -26) ice += (noise3(x / 30, y / 40, z / 30) - 0.5) * 7;
    for (const { t, off } of c.towers) {
      const top = c.ice + t.tall + ((x - t.x) * Math.sin(t.seed) + (z - t.z) * Math.cos(t.seed)) * 0.9;
      const r = t.r * mix(1.35, 0.72, clamp((y - c.ice) / t.tall, 0, 1));
      // Blocks with flat broken sides, not candles.
      const a = Math.atan2(z - t.z, x - t.x) + t.seed + Math.floor(y / 47) * 0.35;
      const five = off * Math.cos(((a / 1.2566) - Math.round(a / 1.2566)) * 1.2566);
      ice = softMin(ice, Math.max(five - r + (noise3(x / 15 + t.seed, y / 26, z / 15) - 0.5) * 9, y - top), 10);
    }
    if (x > FRONT - 120) ice = Math.max(ice, x - edgeOf(x, y, z));
    if (c.crevasse) {
      const n = c.crevasse;
      ice = softMax(ice, Math.min(n.w + 0.02 * Math.max(0, y - n.floor) - n.off, y - n.floor, 60), 5);
    }
  }
  for (const line of c.holes) {
    const d = tubeDistance(line, x, y, z);
    const r = d > -20 && d < 30 ? d + (noise3(x / 32, y / 32, z / 32) - 0.5) * 7 : d;
    if (!line.ice || y < c.h + 30) air = softMax(air, r, 10);
    if (line.ice) ice = softMax(ice, r, 10);
  }
  for (const [sx, sy, sz, r] of STUCK) if (Math.abs(x - sx) < r + 60 && Math.abs(z - sz) < r + 60) air = softMin(air, lump(x - sx, y - sy, z - sz, r, sx), 5);
  air = Math.min(air, ice);
  if (c.canyon) air = mix(canyonAir(c.canyon, y), air, smoothstep(5060, 5180, z));
  return air;
}
export const air = (x, y, z) => airAt(column(x, z), y);

// Where the canyon's rock has to give way to the high valley (src/canyon-shape.js).
export function mouth(x, z) {
  const n = near(VALLEYS.high, x, z);
  if (n.off - n.w > 420) return null;
  const slope = (1.72 / 9.5) * (Math.max(0, n.off - n.w) / 9.5) ** 0.72;
  let h = n.floor + side(n.off - n.w);
  h = Math.min(h, FIRST - 8 + Math.max(0, n.off - n.river) * 0.5);
  return { h, cos: 1 / Math.hypot(1, slope) };
}

// Away from every way through, only the coarse surface is made.
export function plain(x, z) {
  for (const p of [...Object.values(VALLEYS), ...Object.values(CRACKS)]) {
    const n = near(p, x, z);
    if (n.off - n.w < 330) return false;
  }
  const b = BLADE;
  const across = (x - b.from[0]) * b.dir[1] - (z - b.from[1]) * b.dir[0];
  if (Math.abs(across) < 300 && z > 6500 && z < 9000) return false;
  return !holes.some((l) => x > l.box[0] - 200 && x < l.box[1] + 200 && z > l.box[2] - 200 && z < l.box[3] + 200);
}

export const SHAPE = {
  area: ROCK_AREA,
  cell: CELL,
  tall: true,
  steps: [1, 2, 4],
  block,
  column,
  airAt,
  skin: () => ({
    plain,
    // How much of this spot is ice.
    more(p) {
      if (p.x < 5400 || p.x > FRONT + 70) return [0];
      const [h, ice] = land(p.x, p.z);
      return [ice > h && p.y > h + 2 ? 1 : 0]; // over the rock there is only ice
    },
  }),
};
