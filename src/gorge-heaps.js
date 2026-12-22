// The two collapsed bridges: rubble from wall to wall, piled up to a bridge high above it, with one
// hole through. Only numbers and heights here. The ground under the hole is part of the land, the
// roof over it is a mass of its own (addRoofs in src/gorge.js).
import { fbm, smoothstep } from './world.js';

// river: where the river runs. The hole: its middle (x, y), how it leans (tilt, positive is up to
// the right), how far it goes to each side (wide) and from its middle line to roof or floor (half).
// road: height of the bridge on top.
export const HEAPS = {
  fallen: { z: 0, river: 45, x: 48, y: 120, tilt: 0.8, wide: 16, half: 5.2, road: 205 },
  wreck: { z: -860, river: -50, x: -57, y: 106, tilt: -0.1, wide: 16, half: 5.5, road: 192 },
};
export const ROOF = { back: 14, front: 3, batter: 0.2 }; // how deep the roof is along z, in meters

// The middle line of the hole, and how far up or down from it the roof and floor are.
const line = (h, x) => h.y + (x - h.x) * Math.tan(h.tilt);
const gap = (h) => h.half / Math.cos(h.tilt);
export const roofAt = (h, x) => line(h, x) + gap(h) + 1.6; // the fallen bridge under it is lower
export const pileTop = (h, x) => h.road - 15 + (fbm(x / 17, h.z + 3, 3, 63) - 0.5) * 22;
export const inHole = (h, x, y) => Math.abs(x - h.x) < h.wide + 14 && Math.abs(y - line(h, x)) < gap(h);

// Rubble height at a spot, or -Infinity where there is none.
export function rubbleAt(x, z) {
  for (const h of Object.values(HEAPS)) {
    const dz = z - h.z;
    if (dz > 190 || dz < -130) continue;
    const out = Math.max(0, Math.abs(dz) - 13); // flat for a little on top
    const pile = pileTop(h, x);
    const slope = pile - out * (dz > 0 ? 1.25 : 2); // steeper on the far side
    if (slope < -20) continue;
    // The way to the hole is cut into the pile. It falls slower than the pile, so it ends on it.
    const d = x - h.x;
    const side = Math.abs(d) - h.wide;
    const floor = line(h, h.x + Math.max(-h.wide, Math.min(h.wide, d))) - gap(h) - out * (dz > 0 ? 0.35 : 1.15);
    const cut = side > 0 ? floor + side * (4.5 + out * 0.02) : floor;
    const near = (1 - smoothstep(2, 14, side)) * (1 - smoothstep(9, 45, out));
    const rough = (fbm(x / 26, z / 26, 3, 61) - 0.5) * 22 + (fbm(x / 9, z / 9, 2, 62) - 0.5) * 9;
    return Math.min(slope, cut) + rough * (1 - 0.88 * near) * smoothstep(-6, 20, slope) - 0.8 - 3 * (1 - near);
  }
  return -Infinity;
}
