// What the duel's city has and the island's city does not: a base for each side, a train station and a
// parking hall to fly through, a raised road round the middle, and a fallen tower across an avenue.
// planCity in city.js builds everything else and calls this. All solid parts are plain boxes, like there.
// Places are in metres from the middle of the city. The height counts from the street.

const LYING = 10; // added to a wall's style: the building lies on its side, along z

// The two bases, half a turn apart. in: which way the middle of the city is.
// pad: where you land to repair. gun: the roof the anti-air gun stands on.
const BASES = [
  { x: -510, z: 90, in: 1, heading: -Math.PI / 4 },
  { x: 510, z: -90, in: -1, heading: (3 * Math.PI) / 4 },
];
const PAD = { x: 0, z: -4 };
const GUN = { x: 37, z: 14, h: 11 }; // beside the way out, which goes over the corner toward the middle

export const RING = { at: 160, half: 9, y: 30, thick: 2 }; // the raised road: a square of streets, this high
export const HALL = { x0: -276, x1: -44, z: -230, half: 28 }; // the station
export const DECKS = { x: 90, z: 230, half: 45, hole: 15, floor: 13, floors: 4 }; // the parking hall

const CONCRETE = '#a9a59d';
const DARK = '#55585a';
const CARS = ['#d8dadb', '#1c1e20', '#8d9295', '#b3261e', '#24456e', '#e9e6de', '#c9a227'];

// tools: what planCity builds with. styles: its wall styles.
// Returns the blocks to replace, by place, and rest, which builds what stands on the streets.
export function duelPlaces({ box, clutter, corners, part, rand, styles }) {
  const { CURTAIN, PIERS, RIBBON, PLAIN } = styles;
  const between = (a, b) => a + rand() * (b - a);
  const ghost = { solid: false };

  function base({ x, z, in: way }) {
    const b = (dx, dz, sx, sz, y0, y1, style, color, more) => box(x + dx * way, z + dz * way, sx, sz, y0, y1, style, color, more);
    b(-4, 36, 78, 18, 0, 15, RIBBON, '#9fa3a0');
    clutter(x - 4 * way, z + 36 * way, 78, 18, 15);
    b(-40, 0, 12, 50, 0, 20, RIBBON, '#b98d6d');
    b(GUN.x, GUN.z, 13, 13, 0, GUN.h, PLAIN, CONCRETE);
    b(-27, 17, 5, 9, 0, 4, PLAIN, '#6b6f4e'); // crates and tanks beside the pad
    b(-27, -22, 7, 5, 0, 3, PLAIN, '#6b6f4e');
  }

  // A long hall over a street, open at both ends, at the sides and through two holes in its roof.
  function station() {
    const { x0, x1, z, half } = HALL;
    const mid = (x0 + x1) / 2;
    const wall = '#b59f86';
    const street = (x) => Math.abs(x + 160) < 25; // the street that runs through
    for (const s of [-1, 1]) {
      const at = z + s * half;
      for (let x = x0 + 26; x < x1 - 20; x += 22.5) if (!street(x)) box(x, at, 5, 3, 0, 21, PLAIN, wall);
      box(mid, at, x1 - x0, 3, 21, 29, PIERS, wall, { base: 21 });
      box(mid, at - s * 5.5, x1 - x0, 14, 29, 31, PLAIN, DARK);
      // The ends, with an opening 40 m wide.
      for (const x of [x0, x1]) box(x, z + s * 25, 5, 10, 0, 29, PIERS, wall);
      // A train and its platform on each side of the street.
      for (const [a, b] of [[x0 + 14, -190], [-130, x1 - 14]]) {
        box((a + b) / 2, z + s * 19, b - a, 8, 0, 1.2, PLAIN, CONCRETE);
        if (s > 0 === a < -160) for (let x = a + 12; x < b - 8; x += 23) box(x, z + s * 11.5, 22, 3.2, 0.7, 4.4, RIBBON, '#8a2f2a', { base: 0.7 });
      }
    }
    for (const x of [x0, x1]) box(x, z, 5, 60, 29, 44, PIERS, wall, { base: 29 });
    // The high middle of the roof, with a hole on both sides of the street.
    for (const [a, b] of [[x0, -250], [-222, -98], [-70, x1]]) box((a + b) / 2, z, b - a, 32, 36, 38, PLAIN, '#6d8791');
    for (const x of [x0 + 24, -224, -188, -132, -96, x1 - 24]) for (const s of [-1, 1]) box(x, z + s * 15.2, 1.6, 1.6, 31, 36, PLAIN, DARK, ghost);
    corners(x0, z, 5, 60, 44);
    corners(x1, z, 5, 60, 44);
  }

  // Open floors on columns, round a shaft you can climb.
  function parking() {
    const { x, z, half, hole, floor, floors } = DECKS;
    const strip = (half - hole) / 2;
    for (let i = 1; i <= floors; i++) {
      const y = i * floor;
      for (const s of [-1, 1]) {
        box(x + s * (hole + strip), z, strip * 2, half * 2, y - 1, y, PLAIN, CONCRETE);
        box(x, z + s * (hole + strip), hole * 2, strip * 2, y - 1, y, PLAIN, CONCRETE);
        box(x + s * half, z, 0.6, half * 2, y, y + 1.1, PLAIN, '#d9a02a');
        box(x, z + s * half, half * 2, 0.6, y, y + 1.1, PLAIN, '#d9a02a');
      }
      for (let k = 0; k < 16; k++) {
        const a = between(-half + 5, half - 5);
        box(x + (k % 2 ? 1 : -1) * (half - 5), z + a, 4.5, 1.9, y, y + 1.4, PLAIN, CARS[k % CARS.length], ghost);
      }
    }
    for (const a of [-half + 2, -hole - 1, hole + 1, half - 2]) {
      for (const b of [-half + 2, -hole - 1, hole + 1, half - 2]) box(x + a, z + b, 1.8, 1.8, 0, floors * floor - 1, PLAIN, '#8f8d86');
    }
    box(x - half - 1, z - half - 1, 9, 9, 0, floors * floor + 9, PIERS, '#8a6a58');
  }

  // What is left standing of the tower that fell.
  function stump() {
    box(82, 92, 32, 50, 0, 62, PIERS, '#b59f86');
    box(106, 84, 16, 34, 0, 47, PIERS, '#b59f86');
    box(104, 109, 20, 16, 0, 73, PIERS, '#b59f86');
    box(82, 84, 10, 10, 62, 80, PLAIN, '#8f8d86');
  }

  const rubble = (x, z, wide, deep, high, n) => {
    for (let i = 0; i < n; i++) {
      const w = between(3, 9);
      box(x + between(-0.5, 0.5) * (wide - w), z + between(-0.5, 0.5) * (deep - w), w, between(3, 9), 0, between(0.35, 1) * high, PLAIN, ['#8f8d86', '#a9a59d', '#7d7468'][i % 3]);
    }
  };

  return {
    blocks: {
      [`${BASES[0].x},${BASES[0].z}`]: () => base(BASES[0]),
      [`${BASES[1].x},${BASES[1].z}`]: () => base(BASES[1]),
      '-230,-230': station,
      '-90,-230': () => {}, // the other half of the station
      '90,230': parking,
      '90,90': stump,
    },
    // part() starts a new group of boxes, so that a hit test can skip far ones.
    rest() {
      // The fallen tower. Over it, through the gap in the middle, or under the piece that leans on its neighbour.
      part();
      box(90, 36, 48, 58, 0, 42, PIERS + LYING, '#b59f86');
      box(91, 46, 34, 38, 42, 47, PIERS + LYING, '#b59f86');
      box(90, -30, 44, 28, 17, 55, PIERS + LYING, '#b59f86', { base: 0 });
      box(90, -50, 34, 12, 21, 49, PIERS + LYING, '#b59f86', { base: 0 }); // it gets thinner toward its top
      // Floors and beams stick out where it broke.
      for (const [s, z, w, y0, y1] of [[-1, 7, 48, 0, 42], [1, -16, 44, 17, 55]]) {
        for (let i = 0; i < 16; i++) {
          const long = between(1.5, 5);
          const y = between(y0, y1 - 4);
          box(90 + between(-0.5, 0.5) * (w - 9), z + (s * long) / 2, between(1, 9), long, y, y + between(0.8, 4), PLAIN, i % 3 ? '#8f8d86' : DARK, { base: 0 });
        }
      }
      box(76, -50, 14, 12, 0, 17, PLAIN, '#8f8d86');
      box(105, -51, 15, 10, 0, 17, PLAIN, '#8f8d86');
      rubble(90, -4, 60, 16, 5, 12);
      rubble(57, 30, 14, 60, 9, 10);
      rubble(123, 28, 14, 60, 8, 10);

      // The raised road.
      const { at, half, y, thick } = RING;
      const top = y + thick;
      for (const s of [-1, 1]) {
        for (const alongX of [true, false]) {
          part();
          const long = alongX ? at + half : at - half; // the corners belong to one of them
          const put = (u, v, su, sv, y0, y1, color, more) => (alongX ? box(u, s * at + v, su, sv, y0, y1, PLAIN, color, more) : box(s * at + v, u, sv, su, y0, y1, PLAIN, color, more));
          put(0, 0, long * 2, half * 2, y, top, '#4a4b4c');
          put(0, s * half, long * 2, 0.6, top, top + 1.1, CONCRETE);
          put(0, -s * half, (at - half) * 2, 0.6, top, top + 1.1, CONCRETE);
          for (const u of [-at, -100, -58, 58, 100, at]) if (alongX || Math.abs(u) < at) put(u, 0, 2.4, 2.4, 0, y, CONCRETE);
          for (let u = -at + 14; u < at - 10; u += 12) put(u, 0, 4, 0.25, top, top + 0.06, '#d9d9d2', ghost);
        }
      }
    },
    bases: BASES.map(({ x, z, in: way, heading }) => ({
      heading,
      pad: [x + PAD.x * way, 0, z + PAD.z * way],
      gun: [x + GUN.x * way, GUN.h, z + GUN.z * way],
    })),
  };
}
