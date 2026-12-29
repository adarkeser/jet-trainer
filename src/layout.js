// Where the parts of the giant map are. From above, with z up and x to the LEFT, it is a loop:
//
//                  mountains
//        fjord                  grand canyon
//   land of giants  -  forest  -  abandoned project
//
// The well in the middle, near x 6000, z 1000, is not built yet.
// The canyon runs toward -z, turns left into the forest at the basin, and the forest runs toward +x.
// Everything between the parts is one high plateau. Nothing here needs three, threads use it too.
import { fbm, smoothstep } from './noise.js';

export const RIM = 520; // m, the height of the plateau

// The forest is described in its own coordinates (src/forest-shape.js), where you fly toward -z.
// On the map it is turned a quarter, so its -z is the map's +x.
const FOREST_AT = { x: -3040, z: -6400 };
export const toForest = (x, z) => [z - FOREST_AT.z, FOREST_AT.x - x];
export const fromForest = (x, z) => [FOREST_AT.x - z, FOREST_AT.z + x];
export const FOREST = { x0: 3200, x1: 9600, z0: -10000, z1: -2800 }; // drawn by src/forest.js, the rest by src/canyon.js
export const GIANTS = { x0: 9600, x1: 14000, z0: -10000, z1: -2800 }; // the land of giants, src/giants.js

export const FJORD = { x0: 9600, x1: 14400, z0: -2800, z1: 9600 }; // src/fjord.js
export const MOUNTAINS = { x0: -528, x1: 9600, z0: 4752, z1: 10800 }; // src/mountains.js

// Where the fjord meets the mountains, at x 9600: both give the ground this height there, so they
// fit. Water at height 0 between two cliffs. The glacier ends a little before, on the mountains' side.
export const MEET = { x: 9600, z: 7300, half: 250 };
export function meet(z) {
  const off = Math.abs(z - MEET.z) - MEET.half;
  const wall = smoothstep(0, 70, off) * 0.55 + smoothstep(95, 200, off) * 0.45;
  return -30 * (1 - smoothstep(-60, -10, off)) + 6 * smoothstep(-25, 0, off) * (1 - wall) + plateau(MEET.x, z) * wall;
}

// The open land between the canyon and the forest, where the abandoned project stands.
const BASIN = { x: 0, z: -6500, rx: 1500, rz: 1200 };
// m outside the foot of its walls, less than 0 inside.
export function basin(x, z) {
  const dx = x - BASIN.x;
  const dz = z - BASIN.z;
  const len = Math.hypot(dx / BASIN.rx, dz / BASIN.rz);
  const off = len < 0.05 ? -BASIN.rz : (Math.hypot(dx, dz) * (len - 1)) / len;
  return off + (fbm(x / 520, z / 520, 2, 71) - 0.5) * 320;
}

// The plateau: nearly flat, with table mountains far away on the horizon.
export function plateau(x, z) {
  const near = RIM + (fbm(x / 900, z / 900, 2, 5) - 0.5) * 22;
  const out = Math.max(-3700 - x, x - 14700, z - 11200, -10300 - z);
  if (out < 0) return near;
  const table = smoothstep(0.555, 0.59, fbm(x / 2600 + 3, z / 2600 - 8, 3, 21));
  const second = smoothstep(0.62, 0.65, fbm(x / 2600 + 3, z / 2600 - 8, 3, 21));
  return near + smoothstep(0, 1500, out) * (table * 210 + second * 170);
}

export const BOUNDS = { x0: -5200, x1: 17200, z0: -13300, z1: 13200 }; // where you may fly
export const RADAR_AREA = { x: 6000, z: 0, size: 27000 }; // what the radar draws

// Below the rim you only see from the canyon and the basin into the forest, or back, through the neck
// between them. Gives a test for boxes: can this one be seen from p?
const NECK = { x: 2000, z: -6310, half: 330 };
export function throughNeck(p) {
  if (p.y > RIM - 30 || Math.abs(p.x - NECK.x) < 450) return () => true;
  const side = Math.sign(p.x - NECK.x);
  return (min, max) => {
    const near = side < 0 ? min.x : max.x;
    if ((near - NECK.x) * side > -450) return true; // not wholly on the other side
    if (max.y > RIM + 40) return true;
    let low = Infinity;
    let high = -Infinity;
    for (const x of [min.x, max.x]) {
      for (const z of [min.z, max.z]) {
        const at = p.z + ((z - p.z) * (NECK.x - p.x)) / (x - p.x);
        low = Math.min(low, at);
        high = Math.max(high, at);
      }
    }
    return high > NECK.z - NECK.half && low < NECK.z + NECK.half;
  };
}
