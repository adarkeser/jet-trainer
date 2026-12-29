// What the duel's city has and the island's city does not. Helicopters fight at 60 to 200 m, so that is where
// the places are: a base on a roof for each side, a hollow tower in the middle to dive into, and round it
// a fallen tower, a slot, open floors, four towers with bridges and a row of frames. Each has several ways out.
// The four tallest towers stand farther out here, so there is room round the hollow one.
// planCity in city.js builds everything else and calls this. All solid parts are plain boxes, like there.
// Places are in metres from the middle of the city. The height counts from the street.

// The two bases stand over the wide avenue, half a turn apart, and look down it at the hollow tower.
// in: which way the middle of the city is.
const BASES = [
  { x: -510, z: 0, in: 1, heading: -Math.PI / 2 },
  { x: 510, z: 0, in: -1, heading: Math.PI / 2 },
];
export const ROOF = { y: 150, thick: 26, x: 64, z: 140 }; // you can fly under it, along the avenue and beside its legs
const GUN = { x: -12, z: 54, h: 5 }; // from the pad. It stands back, so close under the edge of the roof it sees nobody

// The hollow tower: four walls round an open shaft. Each hole in a wall: across from its middle, width, bottom, top.
// No two holes face each other, so nobody shoots straight through: inside you have to turn.
export const HOLLOW = {
  half: 60, // m from its middle to the outside
  wall: 8,
  top: 300,
  gate: { wide: 84, high: 52 }, // at the street, on all four sides
  holes: {
    north: [[-20, 46, 78, 118], [20, 44, 172, 212], [-12, 42, 240, 276]],
    south: [[20, 46, 96, 136], [-20, 44, 196, 236]],
    west: [[0, 50, 74, 114], [-18, 44, 172, 212]],
    east: [[0, 50, 120, 162], [18, 42, 232, 270]],
  },
  // Broken floors along one wall: [wall, height]. They end your view up and down the shaft.
  ledges: [['north', 146], ['south', 166], ['west', 138], ['east', 98]],
  ledge: 27,
  core: { wide: 13, low: 92 }, // hangs in the middle, down to this height: circle it
};

// A tower that fell on two roofs, in the east. Hollow, and broken in the middle: fly in at an end, out at the
// break, through the floor, the roof or a side. x and y: the middle of the tunnel.
export const FALLEN = {
  x: 370, y: 138, inner: 17, wall: 4, roof: 117,
  parts: [[-262, -112], [-78, 124]], // from z to z
  // Openings: [which side, from z, to z]
  open: [['top', -205, -165], ['west', -150, -112], ['floor', -40, 0], ['east', 20, 60], ['top', 84, 124]],
};

// A slot between two walls in the north-east, with a step to the side where the street crosses it.
// Its second half has a window that looks straight into the fallen tower.
export const SLOT = {
  half: 17, thick: 15, top: 172,
  halves: [
    { from: 186, to: 278, z: -294, north: [[232, 42, 92, 130]], south: [] },
    { from: 322, to: 414, z: -310, north: [[350, 40, 74, 110]], south: [[370, 40, 118, 158]] },
  ],
  roofs: [[186, 226, -294, 142], [384, 414, -310, 128]], // from x, to x, z, height
};

// A building nobody finished, in the south-east: open floors with a quarter missing in each, one turn further
// every time, so you can climb through it like a staircase.
export const SITE = { x: 230, z: 230, half: 46, low: 54, step: 28, floors: 5 };

// Four towers round a crossing in the south-west, with bridges and a square with a hole hanging between them.
export const SISTERS = {
  x: -300, z: 300, apart: 70, wide: 44, tops: [215, 182, 236, 200],
  along: [[-1, 96], [-1, 166], [1, 110], [1, 180]], // bridges in x: which side, height
  across: [[-1, 82], [-1, 138], [1, 138]], // bridges in z
  deck: { y: 138, half: 29, hole: 15 },
};

// Frames over a street in the north-west, for speed: [x, off to the side, height of the middle].
export const FRAMES = { z: -300, half: 20, bar: 8, list: [[-424, 0, 96], [-366, -11, 120], [-308, 9, 144], [-250, -8, 126], [-192, 6, 100]] };

export const DECKS = { x: 90, z: 230, half: 45, hole: 15, floor: 13, floors: 4 }; // the parking hall

// Where to look for somebody: [x, height, z], free air in or beside each place.
export const SPOTS = [
  [0, 130, 90], [FALLEN.x, FALLEN.y, -95], [FALLEN.x + 50, FALLEN.y, 40], [300, 110, -302],
  [SITE.x - 70, 120, SITE.z - 70], [SISTERS.x, 115, SISTERS.z], [-337, 130, FRAMES.z],
];

const LYING = 10; // added to a wall's style: the building lies on its side, along z
const CONCRETE = '#a9a59d';
const DARK = '#55585a';
const EDGE = '#e6d9b8'; // round every hole, so you find them at speed
const CARS = ['#d8dadb', '#1c1e20', '#8d9295', '#b3261e', '#24456e', '#e9e6de', '#c9a227'];

// tools: what planCity builds with. styles: its wall styles. landmarks: the special towers it has.
// Returns the blocks to replace, by place, and rest, which builds what stands on the streets.
export function duelPlaces({ box, clutter, corners, part, rand, styles, landmarks }) {
  const { CURTAIN, PIERS, RIBBON, PUNCHED, PLAIN } = styles;
  const between = (a, b) => a + rand() * (b - a);
  const ghost = { solid: false };
  const none = () => {};

  // A roof over the avenue on two legs.
  function base({ x, z, in: way }) {
    part();
    const b = (dx, dz, sx, sz, y0, y1, style, color, more) => box(x + dx * way, z + dz * way, sx, sz, y0, y1, style, color, more);
    const low = ROOF.y - ROOF.thick;
    for (const s of [-1, 1]) b(0, s * 57, 40, 24, 0, low, PIERS, '#d4cbb8');
    b(0, 0, ROOF.x, ROOF.z, low, ROOF.y, RIBBON, '#d4cbb8', { base: low });
    b(GUN.x, GUN.z, 13, 13, ROOF.y, ROOF.y + GUN.h, PLAIN, CONCRETE);
    // Machine rooms at the other end: something to hide behind while you repair.
    b(-8, -54, 34, 16, ROOF.y, ROOF.y + 9, PLAIN, '#8f8d86');
    b(20, -38, 8, 8, ROOF.y, ROOF.y + 5, PLAIN, '#6b6f4e');
    corners(x, z, ROOF.x, ROOF.z, ROOF.y);
  }

  // A wall with holes, from u to u and from y to y. put(u, su, y0, y1, style, color, more) builds a piece of it.
  // A hole: its middle, width, bottom, top.
  function pierced(put, [from, to], [low, high], open, color) {
    const levels = [...new Set([low, high, ...open.flatMap(([, , a, b]) => [a, b])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < levels.length; i++) {
      const [y0, y1] = [levels[i], levels[i + 1]];
      let at = from;
      const gaps = open.filter(([, , a, b]) => a <= y0 && b >= y1).sort((a, b) => a[0] - b[0]);
      for (const [u, w] of [...gaps, [to, 0]]) {
        const end = u - w / 2;
        if (end - at > 0.1) put((at + end) / 2, end - at, y0, y1, CURTAIN, color, { base: 0, seed: 0.37 }); // one seed, so the pieces look like one wall
        at = u + w / 2;
      }
    }
  }
  // The light edge of a hole. put as above, a little thicker than the wall.
  function rim(put, [u, w, y0, y1]) {
    for (const s of [-1, 1]) put(u + s * (w / 2 + 0.6), 2.4, y0 - 1.8, y1 + 1.8, PLAIN, EDGE, { ...ghost, base: 0 });
    for (const y of [y0 - 1.8, y1 - 0.6]) put(u, w, y, y + 2.4, PLAIN, EDGE, { ...ghost, base: 0 });
  }

  function hollow() {
    part();
    const { half, wall, top, gate, holes, ledges, ledge, core } = HOLLOW;
    const inner = half - wall;
    // u runs along the wall, v from the middle outward. The north and south walls own the corners.
    const on = {
      north: (u, v, su, sv, ...rest) => box(u, -v, su, sv, ...rest),
      south: (u, v, su, sv, ...rest) => box(u, v, su, sv, ...rest),
      west: (u, v, su, sv, ...rest) => box(-v, u, sv, su, ...rest),
      east: (u, v, su, sv, ...rest) => box(v, u, sv, su, ...rest),
    };
    for (const side of Object.keys(on)) {
      const put = on[side];
      const reach = side === 'north' || side === 'south' ? half : inner;
      pierced((u, su, ...rest) => put(u, half - wall / 2, su, wall, ...rest), [-reach, reach], [0, top], [[0, gate.wide, 0, gate.high], ...holes[side]], '#6d8791');
      for (const hole of holes[side]) rim((u, su, ...rest) => put(u, half - wall / 2, su, wall + 1.6, ...rest), hole);
    }
    for (const [side, y] of ledges) {
      on[side](0, inner - ledge / 2, inner * 2, ledge, y, y + 3, PLAIN, CONCRETE);
      on[side](0, inner - ledge - 0.3, inner * 2, 0.7, y - 0.6, y + 3.6, PLAIN, '#d9a02a', ghost);
      for (let i = 0; i < 5; i++) on[side](between(-44, 44), inner - between(4, 20), between(2, 6), between(2, 5), y + 3, y + between(4, 6.5), PLAIN, DARK, ghost);
    }
    // The core and the beams it hangs from.
    box(0, 0, core.wide, core.wide, core.low, top - 6, PIERS, '#b59f86', { base: core.low });
    box(0, 0, core.wide + 2, core.wide + 2, core.low - 2, core.low, PLAIN, '#d9a02a');
    box(0, 0, inner * 2, 5, top - 6, top, PLAIN, DARK);
    box(0, 0, 5, inner * 2, top - 6, top, PLAIN, DARK);
    corners(0, 0, half * 2, half * 2, top);
  }

  function fallen() {
    const { x, y, inner, wall, parts, open } = FALLEN;
    const out = inner + wall;
    const stone = '#b59f86';
    // side: [middle in x, size in x, bottom, top]
    const sides = {
      floor: [x, out * 2, y - out, y - inner],
      top: [x, out * 2, y + inner, y + out],
      west: [x - inner - wall / 2, wall, y - inner, y + inner],
      east: [x + inner + wall / 2, wall, y - inner, y + inner],
    };
    for (const [from, to] of parts) {
      part();
      for (const [name, [u, su, y0, y1]] of Object.entries(sides)) {
        let at = from;
        const gaps = open.filter(([side, a, b]) => side === name && a >= from && b <= to).map(([, a, b]) => [a, b]);
        for (const [a, b] of [...gaps, [to, to]]) {
          if (a - at > 0.1) box(u, (at + a) / 2, su, a - at, y0, y1, PIERS + LYING, stone, { base: 0, seed: 0.6 });
          at = b;
        }
        for (const [a, b] of gaps) for (const e of [a, b]) if (e > from && e < to) box(u, e, su + 0.8, 1.6, y0 - 0.4, y1 + 0.4, PLAIN, EDGE, { ...ghost, base: 0 });
      }
      // Torn floors at the ends. They hang along the walls and leave the middle free.
      for (const [e, s] of [[from, -1], [to, 1]]) {
        for (let i = 0; i < 14; i++) {
          const long = between(2, 8);
          const edge = i % 4;
          const u = edge < 2 ? between(-inner, inner) : (edge === 2 ? -1 : 1) * between(inner, out - 1);
          const v = edge < 2 ? (edge ? -1 : 1) * between(inner + 0.5, out - 1) : between(-inner, inner);
          box(x + u, e + (s * long) / 2, between(1, edge < 2 ? 9 : 2), long, y + v - 0.7, y + v + 0.7, PLAIN, i % 3 ? '#8f8d86' : DARK, { ...ghost, base: 0 });
        }
      }
    }
  }

  // The roofs the fallen tower lies on.
  function carrier(x, z) {
    box(x, z, 76, 66, 0, FALLEN.roof, PUNCHED, '#c9c2b4');
    for (const s of [-1, 1]) clutter(x + s * 30, z, 14, 60, FALLEN.roof);
  }

  function slot() {
    const { half, thick, top, halves, roofs } = SLOT;
    for (const { from, to, z, north, south } of halves) {
      part();
      for (const [s, open] of [[-1, north], [1, south]]) {
        const v = z + s * (half + thick / 2);
        pierced((u, su, ...more) => box(u, v, su, thick, ...more), [from, to], [0, top], open, '#7f949c');
        for (const hole of open) rim((u, su, ...more) => box(u, v, su, thick + 1.6, ...more), hole);
      }
      corners((from + to) / 2, z, to - from, (half + thick) * 2, top);
    }
    part();
    for (const [from, to, z, y] of roofs) box((from + to) / 2, z, to - from, half * 2, y, y + 5, RIBBON, '#c4c8ca', { base: y });
    box(300, -302, 46, 12, 150, 160, RIBBON, '#c4c8ca', { base: 150 }); // from one half to the other
  }

  function site() {
    const { x, z, half, low, step, floors } = SITE;
    const q = half / 2;
    const quarters = [[-q, -q], [q, -q], [q, q], [-q, q]]; // in a circle
    box(x, z, half * 2, half * 2, 0, low, RIBBON, '#9fa3a0');
    const top = low + step * floors;
    box(x, z, 9, 9, low, top + 8, PLAIN, '#b9b6ad');
    for (const a of [-half + 2, 0, half - 2]) for (const b of [-half + 2, 0, half - 2]) if (a || b) box(x + a, z + b, 2.4, 2.4, low, top, PLAIN, '#9d9a92');
    for (let i = 1; i <= floors; i++) {
      const y = low + step * i;
      quarters.forEach(([a, b], k) => {
        if (k === i % 4 || (i === 3 && k === 1)) return;
        box(x + a, z + b, half, half, y - 1, y + 1, PLAIN, CONCRETE);
        box(x + a, z + b + Math.sign(b) * q, half, 0.5, y + 1, y + 2.2, PLAIN, '#d9a02a', ghost);
        box(x + a + Math.sign(a) * q, z + b, 0.5, half, y + 1, y + 2.2, PLAIN, '#d9a02a', ghost);
      });
      // One closed wall on each floor, to hide behind.
      const [a, b] = quarters[(i + 2) % 4];
      if (i % 2) box(x + a, z + Math.sign(b) * (half - 0.6), half - 4, 1.2, y - step + 1, y - 1, PLAIN, '#7f949c');
      else box(x + Math.sign(a) * (half - 0.6), z + b, 1.2, half - 4, y - step + 1, y - 1, PLAIN, '#7f949c');
    }
    const yellow = '#d9a02a'; // the crane
    box(x + half + 5, z + half - 8, 3, 3, 0, top + 46, PLAIN, yellow);
    box(x + 14, z + half - 8, 96, 2.2, top + 38, top + 41, PLAIN, yellow);
    box(x + half + 16, z + half - 8, 9, 4, top + 32, top + 38, PLAIN, '#8d8f92');
    corners(x, z, half * 2, half * 2, top);
  }

  function sisters() {
    part();
    const { x, z, apart, wide, along, across, deck, tops } = SISTERS;
    const looks = [[CURTAIN, '#6d8791'], [PIERS, '#c9c2b4'], [PIERS, '#b59f86'], [CURTAIN, '#8fa3ad']];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
      box(x + a * apart, z + b * apart, wide, wide, 0, tops[i], ...looks[i]);
      box(x + a * apart, z + b * apart, 78, 78, 0, 12, RIBBON, '#a9a59d');
      clutter(x + a * apart, z + b * apart, wide, wide, tops[i]);
      corners(x + a * apart, z + b * apart, wide, wide, tops[i]);
    });
    part();
    const long = apart * 2 - wide;
    for (const [s, y] of along) box(x, z + s * apart, long, 11, y - 5, y + 5, RIBBON, '#c4c8ca', { base: y });
    for (const [s, y] of across) box(x + s * apart, z, 11, long, y - 5, y + 5, RIBBON, '#c4c8ca', { base: y });
    // The square in the middle, and the two arms that carry it.
    const { half, hole, y } = deck;
    const strip = half - hole;
    for (const s of [-1, 1]) {
      box(x + s * (hole + strip / 2), z, strip, half * 2, y - 2, y + 2, PLAIN, CONCRETE);
      box(x, z + s * (hole + strip / 2), hole * 2, strip, y - 2, y + 2, PLAIN, CONCRETE);
      box(x + s * (half + apart - 5) / 2, z, apart - half - 5, 7, y - 2, y + 2, PLAIN, DARK);
      box(x + s * half, z, 0.6, half * 2, y + 2, y + 3.4, PLAIN, '#d9a02a', ghost);
      box(x, z + s * half, half * 2, 0.6, y + 2, y + 3.4, PLAIN, '#d9a02a', ghost);
    }
  }

  function frames() {
    part();
    const { z, half, bar, list } = FRAMES;
    const out = half + bar;
    for (const [x, off, y] of list) {
      for (const s of [-1, 1]) {
        box(x, z + off + s * (half + bar / 2), 8, bar, 0, y + out, PIERS, '#d4cbb8');
        box(x, z + off, 8, half * 2, y + s * (half + bar / 2) - bar / 2, y + s * (half + bar / 2) + bar / 2, PLAIN, '#d4cbb8');
        box(x, z + off + s * (half + 0.4), 9, 1.4, y - half, y + half, PLAIN, '#d9a02a', ghost);
        box(x, z + off, 9, half * 2, y + s * (half + 0.4) - 0.7, y + s * (half + 0.4) + 0.7, PLAIN, '#d9a02a', ghost);
      }
      corners(x, z + off, 8, out * 2, y + out);
    }
  }

  // The four lots beside it stay low, so there is air round the tower.
  function lowLot(x, z) {
    const h = between(26, 58);
    box(x + Math.sign(x) * 10, z + Math.sign(z) * 10, 66, 66, 0, h, rand() < 0.5 ? PUNCHED : RIBBON, ['#c9c2b4', '#a9a59d', '#b98d6d'][Math.floor(rand() * 3)]);
    clutter(x + Math.sign(x) * 10, z + Math.sign(z) * 10, 66, 66, h, 1.3);
  }

  // The Eye again, but its hole starts lower, so from the roof you look through it at the hollow tower.
  function eye(x) {
    for (const a of [-57, 57]) box(x, a, 40, 30, 0, 330, CURTAIN, '#6d8791');
    box(x, 0, 40, 84, 92, 125, CURTAIN, '#6d8791', { base: 92 });
    box(x, 0, 40, 84, 278, 330, CURTAIN, '#6d8791', { base: 278 });
    box(x, 0, 44, 148, 330, 336, PLAIN, '#d9dcdc');
    corners(x, 0, 44, 148, 336);
    baseLot(x, -90);
  }

  // Beside a base's legs.
  function baseLot(x, z) {
    for (const a of [-1, 1]) {
      const h = between(20, 46);
      box(x + a * 24, z + Math.sign(z) * 16, 40, 52, 0, h, RIBBON, a > 0 ? '#9fa3a0' : '#b98d6d');
      clutter(x + a * 24, z + Math.sign(z) * 16, 40, 52, h);
    }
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

  return {
    blocks: {
      '-90,-90': lowLot,
      '-90,90': lowLot,
      '90,-90': lowLot,
      '90,90': lowLot,
      '-230,-230': landmarks['-90,90'], // the tallest four, one street farther out
      '230,-230': landmarks['90,-90'],
      '-230,90': landmarks['-90,-90'],
      '-90,-230': landmarks['90,90'],
      '-370,-90': eye,
      '-510,-90': baseLot,
      '-510,90': baseLot,
      '510,-90': baseLot,
      '510,90': baseLot,
      '90,230': parking,
      '370,-230': carrier,
      '370,90': carrier,
      '230,-370': lowLot, // beside the slot
      '370,-370': lowLot,
      '230,230': site,
      '-370,230': none, // the four towers bring their own ground floors
      '-230,230': none,
      '-370,370': none,
      '-230,370': none,
      '-370,-230': lowLot, // beside the frames
      '-230,-370': lowLot,
    },
    // part() starts a new group of boxes, so that a hit test can skip far ones.
    rest() {
      BASES.forEach(base);
      hollow();
      fallen();
      slot();
      sisters();
      frames();
    },
    bases: BASES.map(({ x, z, in: way, heading }) => ({
      heading,
      pad: [x, ROOF.y, z],
      gun: [x + GUN.x * way, ROOF.y + GUN.h, z + GUN.z * way],
      roof: { x: ROOF.x / 2, z: ROOF.z / 2 },
    })),
  };
}
