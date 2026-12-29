// What belongs to the look of each helicopter: where its wheels, solid parts, pilot and weapons are.
// How the two kinds fly and what they shoot is in heli-physics.js and helicopter.js.
// Nose is -Z, up is +Y, right is +X. Metres.
import * as THREE from 'three';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const all = (list) => list.map((p) => v(...p));
// Two mirrored points, right and left.
const both = (x, y, z) => [[x, y, z], [-x, y, z]];

// gear: where it stands. strike: what must never touch the ground or a wall: nose, belly, tail, fins, wing
// tips, rotor hub and blade tips. Without them it takes the ones of its kind, HELI_TYPES in heli-flight.js.
// eye: the pilot's, close enough to the windscreen to see the horizon. In the gunships with two seats in
// a row that is the front one: from the rear seat the frames hide it.
// pilot: the helmet, so we do not look at our own head from inside.
// muzzle: the gun, on the right if there are two. pod: the front of the right rocket pod.
// chase: how far up and back the outside camera is.
// turret: the gun that the gunner turns, see chin-gun.js.

// at: the joint the barrel turns round. from, to: two corners of a box round the whole gun. arms: pieces
// that reach higher than this only turn left and right.
// yaw, pitch: how far it turns, in degrees. Left and up are positive. Up is more than a real one: a
// helicopter flies with its nose down here, and the gunner must still reach the horizon.
const turret = (at, from, to, arms, yaw = [-95, 95], pitch = [-60, 30]) => ({
  at: v(...at), box: new THREE.Box3(v(...from), v(...to)), arms, yaw, pitch,
});
// Hornbill and its older version have theirs in the same place.
export const HORNBILL_TURRET = turret([0, -1.08, -4.7], [-0.5, -1.4, -6.7], [0.5, -0.75, -4.1], -0.95);

export const HELI_LOOKS = {
  bateleur: {
    gear: all([...both(1.02, -1.8, -2.6), [0, -1.8, 7.8]]),
    strike: all([[0, -0.71, -6.79], [0, -1.3, -6.3], [0, 2.87, 8.72], [-0.4, 0.8, 8.05], [-0.4, 3.56, 8.05], ...both(2.82, 0.1, -0.1),
      [0, 3.43, -0.55], ...both(7.2, 2.5, -0.55), [0, 2.5, -7.75], [0, 2.5, 6.65]]),
    eye: v(0, 0.7, -4.93), pilot: v(0, 0.66, -4.42), muzzle: v(0, -1.28, -6.4), pod: v(2.28, -0.45, -1.75), chase: v(0, 4.8, 13.2),
    turret: turret([0, -1.28, -4.55], [-0.45, -1.7, -6.6], [0.45, -0.8, -3.85], -1.1),
  },
  frogmouth: {
    gear: all([...both(0.88, -1.74, 1), [0, -1.74, -4.12]]),
    strike: all([[0, -0.44, -7.1], [0, -0.95, -5.4], [0, -0.2, 7.75], [0, 0.84, 9.09], ...both(1.55, 2.98, 8.6), ...both(1.95, -0.05, -1.5),
      [0, 2.49, -0.45], ...both(6.7, 2.2, -0.45), [0, 2.2, -6.9], [0, 2.2, 6.1]]),
    eye: v(0, 0.66, -4.58), pilot: v(0, 0.56, -4.4), muzzle: v(0, -0.9, -7.05), pod: v(1.44, -0.28, -2.5), chase: v(0, 4.8, 13.2),
    turret: turret([0, -0.9, -5.3], [-0.3, -1.2, -7.2], [0.3, -0.6, -4.45], -0.75),
  },
  marabou: {
    gear: all([...both(1.44, -2.32, 1.45), [0, -2.32, -4.75]]),
    strike: all([[0, -0.18, -8.35], [0, -1.45, -7.8], [0, 3.43, 9.72], [-0.36, 1.9, 9.55], [-0.36, 4.6, 9.55], [0, 3, 11.1], ...both(3.55, -0.6, -0.9),
      [0, 3.15, -0.75], ...both(8.5, 2.7, -0.75), [0, 2.7, -8.95], [0, 2.7, 7.75]]),
    size: 4.6,
    eye: v(0, 0.5, -6.1), pilot: v(0, 0.46, -5.52), muzzle: v(0, -1.39, -7.95), pod: v(2.58, -0.58, -1.7), chase: v(0, 5.4, 15),
    turret: turret([0, -1.39, -6.35], [-0.55, -1.8, -8.1], [0.55, -1, -5.8], -1.25),
  },
  skua: {
    gear: all([...both(1.16, -1.98, 0.9), [0, -1.98, -4.45]]),
    strike: all([[0, -0.43, -6.7], [0, -1.3, -5.35], [0, 3.67, 8.3], [0, 0.6, 8.1], ...both(3.78, -0.1, -0.9),
      [0, 4.36, -0.55], ...both(7.2, 2.6, -0.55), [0, 2.6, -7.4], [0, 2.6, 6.4]]),
    eye: v(-0.35, 0.78, -4), pilot: v(-0.35, 0.8, -3.45), muzzle: v(0.98, -0.82, -3.8), pod: v(2.72, -0.44, -1.6), chase: v(0, 5, 13.2),
    // On its right side, so the body is in the way to the left.
    turret: turret([0.98, -0.82, -1.45], [0.6, -1.2, -4], [1.4, -0.5, -0.8], -0.69, [-95, 6]),
  },
  gannet: {
    gear: all([...both(1.14, -1.86, 0.6), [0, -1.86, 7.66]]),
    strike: all([[0, -0.34, -9], [0, -1.2, -5.7], [0, 2.98, 8.2], [-0.34, 3.6, 8.02], [0, 0.52, 9], ...both(4.34, 0, 0),
      [0, 2.52, -0.75], ...both(7, 2.2, -0.75), [0, 2.2, -7.75], [0, 2.2, 6.25]]),
    eye: v(0, 0.58, -5.33), pilot: v(0, 0.6, -4.82), muzzle: v(0, -1.11, -5.66), pod: v(1.8, -0.48, -1.75), chase: v(0, 4.9, 14),
    turret: turret([0, -1.11, -4], [-0.55, -1.5, -5.9], [0.55, -0.75, -3.4], -1),
    tips: [v(-4.34, 0, 0.6), v(4.34, 0, 0.6)],
  },

  swallow: {
    gear: all([...both(1.16, -1.62, 1.15), [0, -1.62, -1.9]]),
    strike: all([[0, -0.16, -3.86], [0, -1.06, -2.6], [0, -0.6, 5.3], ...both(1.94, 0.15, 7.2), ...both(2.16, -0.46, 0.8),
      [0, 2.26, -0.05], ...both(4.45, 1.45, -0.05), [0, 1.45, -4.5], [0, 1.45, 4.4]]),
    eye: v(-0.36, 0.46, -1.14), pilot: v(-0.36, 0.4, -0.98), muzzle: v(1.24, -0.655, -1.15), pod: v(1.7, -0.665, -0.6), chase: v(0, 3.7, 10.4),
  },
  potoo: {
    gear: all([...both(1.12, -1.62, 1.65), [0, -1.62, -1.55]]),
    strike: all([[0, -0.45, -4.35], [0, -0.9, -2.2], [0, 2.1, 7], [0, -0.1, 5.4], ...both(1.82, -0.27, 0),
      [0, 1.64, 0.1], ...both(4.75, 1.5, 0.1), [0, 1.5, -4.6], [0, 1.5, 4.7]]),
    eye: v(0, 0.23, -2.08), pilot: v(0, 0.17, -1.92), muzzle: v(0, -0.8, -3.35), pod: v(1.3, -0.4, -0.5), chase: v(0, 3.7, 10.4),
  },
  stilt: {
    gear: all([...both(1.12, -1.89, -2.3), ...both(1.12, -1.89, 1.7)]),
    strike: all([[0, 0, -2.86], [0, -1.1, -2.2], [0, 0.3, 6.72], [0, -0.27, 6], [-0.26, 1.7, 5.7], [0, 2.24, 0.12],
      ...both(4.72, 2.1, 0.12), [0, 2.1, -4.55], [0, 2.1, 4.8]]),
    eye: v(-0.37, 0.49, -1.09), pilot: v(-0.37, 0.43, -0.93), muzzle: v(1.14, -0.6, -1.4), pod: v(1.14, -0.6, -0.9), chase: v(0, 3.5, 9.8),
  },
  lapwing: {
    gear: all([...both(1, -1.63, -2.2), ...both(1, -1.63, 1.4)]),
    strike: all([[0, -0.33, -3.95], [0, 1.82, 6.58], [0, -0.28, 6.07], [-0.27, 1.42, 5.62], ...both(1.46, -0.62, -0.7),
      [0, 2.85, -0.12], ...both(4.7, 1.75, -0.12), [0, 1.75, -4.8], [0, 1.75, 4.6]]),
    eye: v(-0.4, 0.46, -1.29), pilot: v(-0.4, 0.4, -1.13), muzzle: v(1.32, -0.62, -1.6), pod: v(1.32, -0.625, -1), chase: v(0, 3.7, 10),
  },
  hoopoe: {
    gear: all([...both(1.17, -1.62, 1.2), [0, -1.62, -1.72]]),
    // The rotors lean outward, so their tips are low at the sides.
    strike: all([[0, -0.41, -4.52], [0, -0.95, -2.3], [0, 1.52, 5.83], [0, -0.06, 5.15], ...both(1.93, -0.31, 0.57),
      [0, 2.04, 0], ...both(5, 0.9, 0), [0, 1.9, -4.6], [0, 1.9, 4.6]]),
    eye: v(0, 0.34, -1.88), pilot: v(0, 0.28, -1.72), muzzle: v(1.02, -0.635, -0.95), pod: v(1.5, -0.655, -0.45), chase: v(0, 3.6, 9.6),
  },

  heli1: { eye: v(0, 1.2, -3.4), pilot: v(0, 1.1, -3.2) }, // the first one, seen from its rear seat
};
