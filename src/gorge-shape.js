// The shape of the gorge map: a forest plateau that ends at a cliff, and the gorge below it.
// Only numbers and heights here, no drawing, so it also runs without a browser.
import { fbm, smoothstep } from './world.js';
import { DAM_Z, TUNNEL, underground } from './gorge-tunnel.js';
import { HEAPS, rubbleAt } from './gorge-heaps.js';

export const PLATEAU = 250; // m above the river in the gorge
export const RIVER_TOP = PLATEAU - 5; // the river on the plateau, before it falls
export const RIM_Z = 1000; // where the ground ends. The run flies toward -z.
export const EXTENT = 4700;

// Where the bridges stand, x at the river. Rubble fills the gorge under the two collapsed ones.
export const BRIDGES = {
  arch: { z: 580, x: 0 },
  fallen: { z: HEAPS.fallen.z, x: HEAPS.fallen.river },
  viaduct: { z: -380, x: -5 },
  wreck: { z: HEAPS.wreck.z, x: HEAPS.wreck.river },
  truss: { z: -1230, x: -15 },
};

// Where the gorge closes to a crack, at the tip of a bend. Too narrow for level wings.
// How wide the crack is on each side, dz from its middle: a little wider at both ends.
export const crackHalf = (dz) => CRACK.half + 3 * (dz / CRACK.long) ** 2;
export const CRACK = { z: -1950, x: 28, long: 110, half: 5.6, top: 128 };

// The river's middle line. It runs straight at every stop, so each bridge crosses it squarely.
const STOPS = [
  [5200, 0], [3100, -60], [2450, 0], [1980, 55], [1450, -25], [RIM_Z, 0],
  ...Object.values(BRIDGES).map((b) => [b.z, b.x]),
  [-1300, -15], [CRACK.z, CRACK.x], [-2390, TUNNEL.x], [-5200, TUNNEL.x],
];
export function centerX(z) {
  if (z >= STOPS[0][0]) return STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) {
    const [z1, x1] = STOPS[i];
    if (z >= z1) {
      const [z0, x0] = STOPS[i - 1];
      return x0 + (x1 - x0) * smoothstep(0, 1, (z0 - z) / (z0 - z1));
    }
  }
  return STOPS[STOPS.length - 1][1];
}

// Half the width of the gorge at the top.
export function rimHalf(z, side) {
  return 130 + (fbm(z / 150, side * 40, 3, 5) - 0.5) * 56 + (fbm(z / 36, side * 40 + 9, 2, 6) - 0.5) * 18;
}

// The wall goes down in cliffs with ledges between them. at and run are meters in from the rim.
const CLIFFS = [
  { at: 0, run: 9, share: 0.29 },
  { at: 21, run: 9, share: 0.27 },
  { at: 42, run: 10, share: 0.25 },
  { at: 60, run: 27, share: 0.19 }, // loose rock at the foot
];

// Lowers land of height h by how far in from the edge of the gorge it is.
function carve(h, x, z, inward) {
  if (inward <= 0) return h;
  let down = 0;
  CLIFFS.forEach((c, i) => {
    const at = c.at + (i ? (fbm(x / 70 + i * 13, z / 70, 2, 21 + i) - 0.5) * 26 : 0);
    down += c.share * smoothstep(at, at + c.run, inward);
  });
  return h * (1 - down) - 9 * smoothstep(86, 100, inward);
}

function landAt(x, z) {
  const u = x - centerX(z);
  const a = Math.abs(u);
  const side = u < 0 ? -1 : 1;

  const hills = (fbm(x / 420, z / 420, 4, 7) - 0.5) * 60 * smoothstep(35, 260, a);
  const ridge = 1 - Math.abs(fbm(x / 1300 + 9, z / 1300 - 4, 5, 31) * 2 - 1);
  const mountains = smoothstep(420, 1900, a) * (ridge * ridge * 620 + 40);
  // The mountain the tunnel goes through.
  const middle = (DAM_Z + TUNNEL.end) / 2;
  const bump = (1 - smoothstep(230, 620, Math.abs(z - middle))) * (1 - smoothstep(250, 900, a)) * (150 + 260 * fbm(x / 240, z / 240, 4, 91));
  let h = PLATEAU + hills + mountains + bump;
  if (z > RIM_Z - 40) h -= 10 * (1 - smoothstep(17, 33, a + (fbm(z / 40, side * 7, 2, 77) - 0.5) * 12)); // river bed

  // How far in from the edge of the gorge this point is.
  const sideIn = rimHalf(z, side) - a;
  const headIn = RIM_Z - z + (fbm(x / 60, 3, 3, 14) - 0.5) * 26 * smoothstep(10, 40, a);
  const k = 26; // rounds the corner where the walls meet the head cliff
  const mix = Math.min(1, Math.max(0, 0.5 + (headIn - sideIn) / (2 * k)));
  const inward = headIn + (sideIn - headIn) * mix - k * mix * (1 - mix);
  const whole = h;
  h = carve(h, x, z, inward);

  // The crack: rock from wall to wall with a narrow way through.
  const dz = Math.abs(z - CRACK.z);
  if (dz < CRACK.long + 14) {
    const half = crackHalf(dz);
    const top = CRACK.top + (fbm(x / 34, z / 34, 3, 44) - 0.5) * 60 + 34 * smoothstep(35, 100, a);
    h = Math.max(h, top * (1 - smoothstep(CRACK.long, CRACK.long + 13, dz)) * smoothstep(half, half + 3, a));
  }

  // Behind the dam the gorge is over and the mountain starts.
  if (z < DAM_Z - 4) h = Math.max(h, Math.min(whole, 140 + (DAM_Z - 4 - z) * 1.5));

  // Then the land ends at a lake. The tunnel comes out in the middle of that cliff.
  const { end } = TUNNEL;
  h = carve(h, x, z, end + 45 - z + (fbm(x / 130, 8, 3, 15) - 0.5) * 70 * smoothstep(50, 160, a));
  const face = 1 - smoothstep(34, 52, a);
  if (face > 0 && z < end + 60) {
    const flat = z > end ? Math.max(h, 180) : Math.min(h, 74 + (z - end) * 1.4);
    h += (Math.max(flat, -9) - h) * face;
  }

  // The land ends in the sea well outside the run.
  const edge = smoothstep(4250, 4680, Math.hypot(x, z));
  return h * (1 - edge) - 60 * edge;
}

// The grid follows the river: rows across it, columns along it, close together near the walls.
function spaced(points) {
  const out = [points[0][0]];
  for (let i = 1; i < points.length; i++) {
    const [to, step] = points[i];
    const from = out[out.length - 1];
    const n = Math.max(1, Math.round(Math.abs(to - from) / step));
    for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n);
  }
  return out;
}

export function buildGrid() {
  const { fallen, wreck } = BRIDGES;
  const zs = spaced([[-EXTENT], [TUNNEL.end - 160, 40], [TUNNEL.end + 70, 6], [DAM_Z - 60, 16], [DAM_Z + 10, 4], [CRACK.z - 170, 12],
    [CRACK.z + 170, 5], [wreck.z - 110, 9], [wreck.z + 165, 5], [fallen.z - 110, 9],
    [fallen.z + 165, 5], [RIM_Z - 110, 9], [RIM_Z + 24, 4], [2700, 12], [EXTENT, 90]]);
  const half = spaced([[0], [4, 2], [11, 1], [35, 3], [179, 4]]);
  for (let step = 4; half[half.length - 1] < EXTENT + 200; step = Math.min(85, step * 1.16)) half.push(half[half.length - 1] + step);
  const us = [...half.slice(1).reverse().map((v) => -v), ...half];
  const mid = zs.map(centerX);
  const cols = us.length;
  const rows = zs.length;
  const heights = new Float32Array(cols * rows);
  const rubble = new Float32Array(cols * rows); // 1 where the ground is loose rubble
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = mid[r] + us[c];
      const land = landAt(x, zs[r]);
      const heap = rubbleAt(x, zs[r]);
      heights[r * cols + c] = Math.max(land, heap);
      rubble[r * cols + c] = smoothstep(-5, 1, heap - land);
    }
  }

  // The two ends of the tunnel are holes in the land. The dam and a concrete face cover the edges.
  const hole = (r, c) => {
    if (Math.max(Math.abs(us[c]), Math.abs(us[c + 1])) > 24) return false;
    if (![DAM_Z - 8, TUNNEL.end].some((z) => zs[r + 1] > z - 12 && zs[r] < z + 12)) return false;
    const i = r * cols + c;
    const four = [heights[i], heights[i + 1], heights[i + cols], heights[i + cols + 1]];
    return Math.max(...four) - Math.min(...four) > 40; // only the steep step itself
  };

  // Which cell a coordinate falls in, looked up per meter.
  const index = (list, lo, hi) => {
    const table = new Uint16Array(Math.ceil(hi - lo) + 2);
    for (let i = 0, k = 0; i < table.length; i++) {
      while (k < list.length - 2 && list[k + 1] <= lo + i) k++;
      table[i] = k;
    }
    return (v) => {
      let k = table[Math.floor(v - lo)];
      while (k < list.length - 2 && list[k + 1] <= v) k++;
      return k;
    };
  };
  const u0 = us[0];
  const u1 = us[cols - 1];
  const rowOf = index(zs, zs[0], zs[rows - 1]);
  const colOf = index(us, u0, u1);

  // Height on the drawn triangles themselves, so what you hit is what you see.
  // With a height y given, a spot in the tunnel has no ground: its walls are checked apart.
  function groundHeight(x, z, y) {
    if (y !== undefined && underground(x, y, z)) return -60;
    if (!(z > zs[0] && z < zs[rows - 1])) return -60;
    const r = rowOf(z);
    const tz = (z - zs[r]) / (zs[r + 1] - zs[r]);
    const u = x - (mid[r] + (mid[r + 1] - mid[r]) * tz);
    if (!(u > u0 && u < u1)) return -60;
    const c = colOf(u);
    const tx = (u - us[c]) / (us[c + 1] - us[c]);
    const i = r * cols + c;
    const h00 = heights[i];
    const h10 = heights[i + 1];
    const h01 = heights[i + cols];
    const h11 = heights[i + cols + 1];
    let h;
    if (tx + tz <= 1) h = h00 + (h10 - h00) * tx + (h01 - h00) * tz;
    else h = h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
    // The river on the plateau is solid too.
    return z > RIM_Z - 6 && Math.abs(u) < 34 ? Math.max(h, RIVER_TOP) : h;
  }
  return { zs, us, mid, cols, rows, heights, rubble, hole, groundHeight };
}
