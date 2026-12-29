// Small tools for shapes that are described by distances (src/canyon-shape.js, src/forest-shape.js):
// noise, round joins, lines through points and tubes along them.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
// Like max and min, but round where the two meet. k: how wide the round part is.
export const softMax = (a, b, k) => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + h * h * k * 0.25;
};
export const softMin = (a, b, k) => -softMax(-a, -b, k);

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1640531);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - ix);
  const v = s(y - iy);
  const w = s(z - iz);
  const at = (i, j) => mix(hash3(ix, iy + i, iz + j), hash3(ix + 1, iy + i, iz + j), u);
  return mix(mix(at(0, 0), at(1, 0), v), mix(at(0, 1), at(1, 1), v), w);
}

// Round line through the points, with a value every few metres.
export function smoothLine(points, step) {
  const out = [];
  const n = points[0].length;
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    const cuts = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], n === 4 ? p2[2] - p1[2] : 0) / step));
    for (let c = 0; c < cuts; c++) {
      const t = c / cuts;
      out.push(p1.map((_, k) => {
        // Only the place is rounded. Widths go straight from one to the next, so they never overshoot.
        if (n === 6 ? k > 1 : k > 2) return mix(p1[k], p2[k], t * t * (3 - 2 * t));
        return 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      }));
    }
  }
  out.push([...points[points.length - 1]]);
  return out;
}

// Which bits of a path can be the nearest one, worked out once for every square of the map.
const SQUARE = 80;
export const REACH = 640;
export function prepare(path) {
  if (path.line) return path;
  path.line = smoothLine(path.at, 24);
  path.squares = new Map();
  return path;
}
const keyOf = (x, z) => (Math.floor(x / SQUARE) + 500) * 1000 + Math.floor(z / SQUARE) + 500;
function pieces(path, x, z) {
  const key = keyOf(x, z);
  let list = path.squares.get(key);
  if (list) return list;
  const cx = (Math.floor(x / SQUARE) + 0.5) * SQUARE;
  const cz = (Math.floor(z / SQUARE) + 0.5) * SQUARE;
  const { line } = path;
  const all = [];
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]];
    const t = clamp(((cx - a[0]) * (b[0] - a[0]) + (cz - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 0, 1);
    // What counts is the distance to the wall, so wide places win earlier.
    const d = Math.hypot(cx - mix(a[0], b[0], t), cz - mix(a[1], b[1], t)) - mix(a[2], b[2], t);
    all.push([d, i]);
    best = Math.min(best, d);
  }
  list = best > REACH ? [] : all.filter(([d]) => d < best + SQUARE * 1.5 + 12).map(([, i]) => i);
  path.squares.set(key, list);
  return list;
}

// The nearest place on a path: off (m from its middle), w (half width), k, river, floor and along
// (m from the start, roughly).
export function near(path, x, z) {
  prepare(path);
  const { line } = path;
  let best = Infinity;
  let out = null;
  for (const i of pieces(path, x, z)) {
    const a = line[i];
    const b = line[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    const off = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    const w = a[2] + (b[2] - a[2]) * t;
    if (off - w < best) {
      best = off - w;
      out = { off, w, k: a[3] + (b[3] - a[3]) * t, river: a[4] + (b[4] - a[4]) * t, floor: a[5] + (b[5] - a[5]) * t, along: (i + t) * 24 };
    }
  }
  return out || { off: 1e4, w: 0, k: 1, river: 0, floor: 0, along: 0 };
}

export const boxOf = (line) => line.reduce((b, [x, y, z, r]) => [Math.min(b[0], x - r), Math.max(b[1], x + r), Math.min(b[2], z - r), Math.max(b[3], z + r), Math.min(b[4], y - r), Math.max(b[5], y + r)],
  [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]);
// How deep inside a tube: more than 0 inside.
export function tubeDistance(line, x, y, z) {
  const b = line.box;
  const outside = Math.max(b[0] - x, x - b[1], b[2] - z, z - b[3], b[4] - y, y - b[5]);
  if (outside > 40) return -outside; // far away, but still true enough to know that a tube is coming
  let best = -Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const c = line[i + 1];
    const dx = c[0] - a[0];
    const dy = c[1] - a[1];
    const dz = c[2] - a[2];
    const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
    const d = a[3] + (c[3] - a[3]) * t - Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
    if (d > best) best = d;
  }
  return best;
}

