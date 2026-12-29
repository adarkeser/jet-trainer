// The abandoned project: a dam at the canyon's end, a city that was never finished in the basin and up
// its cliffs, and a mine behind it that goes down in one long spiral. Only shapes here, no drawing.
//
// Three kinds of things: straight pieces (THINGS, exact boxes and pipes, drawn by src/project.js), the
// dam (measured like rock, src/canyon-rock.js, because it is broken), and what is dug into the rock
// (pit and tunnels, used by src/canyon-shape.js).
import { smoothstep, mulberry32 } from './noise.js';
import { clamp, mix, softMax, noise3, smoothLine, near, prepare, boxOf, tubeDistance } from './sdf.js';
import { basin, plateau } from './layout.js';
import { air, PATHS } from './canyon-shape.js';

// ---- The dam: a thin wall bent against the water, with five ways past it ----

export const DAM = {
  x: 107, z: -5230, r: 330, top: 408, // its circle, and the height of the road on it
  breach: { x: 158, low: 168, lean: 0.12, half: 20, open: 0.15 }, // broken out from the top
  gates: [{ x: 74, half: 24, top: 64 }, { x: 138, half: 6.8, top: 76 }], // the second door is stuck: only on your side
  pipe: { x: -10, y: 262, r: 21 }, // where a water pipe went through
};
export const DAM_AREA = { x0: -260, x1: 460, z0: -5130, z1: -4890, y0: -20, y1: 460 };
export function damAir(x, y, z) {
  const D = DAM;
  const off = Math.max(DAM_AREA.x0 - x, x - DAM_AREA.x1, DAM_AREA.z0 - z, z - DAM_AREA.z1, y - D.top - 30);
  if (off > 60) return Math.max(90, off);
  const long = Math.hypot(x - D.x, z - D.z);
  const angle = Math.atan2(x - D.x, z - D.z);
  const up = clamp(y / D.top, 0, 1);
  // Upstream it is smooth. Downstream it has ribs, and it gets thicker toward the foot.
  const rib = Math.abs(((((angle * D.r) / 46) % 1) + 1.5) % 1 - 0.5) * 46;
  const back = mix(44, 9, up ** 0.8) + smoothstep(7, 4, rib) * mix(17, 3, up);
  let wall = Math.max(long - D.r - 9, D.r - back - long);
  const lip = Math.max(Math.abs(long - D.r) - 13, Math.abs(y - D.top + 5) - 6); // the road
  wall = Math.min(Math.max(wall, y - D.top + 4), lip);
  if (wall > 60) return wall;
  const rough = (noise3(x / 21, y / 21, z / 21) - 0.5) * 22 + (noise3(x / 8, y / 8, z / 8) - 0.5) * 7;
  const b = D.breach;
  const wide = b.half + Math.max(0, y - b.low) * b.open;
  const breach = Math.min(wide - Math.abs(x - b.x - (y - b.low) * b.lean), y - b.low + 26) + rough;
  let hole = breach;
  for (const g of D.gates) hole = Math.max(hole, Math.min(g.half - Math.abs(x - g.x), g.top - y));
  hole = Math.max(hole, D.pipe.r - Math.hypot(x - D.pipe.x, y - D.pipe.y));
  return Math.max(wall, hole);
}

// ---- The mine: a spiral road round the pit, one bench lower with every turn ----

export const PIT = { x: -160, z: -8950, foot: 135, floor: 34, bench: 46, step: 21, road: 20 };
const pitWide = (y) => PIT.foot + ((y - PIT.floor) / PIT.bench) * (PIT.step + PIT.road);
export const PIT_RIM = pitWide(520);
// More than 0 in the open pit.
export function pitAir(x, y, z) {
  const dx = x - PIT.x;
  const dz = z - PIT.z;
  const off = Math.hypot(dx, dz);
  if (off > PIT_RIM + 260) return -90;
  const turn = Math.atan2(dz, dx) / (Math.PI * 2);
  // Along the wall: `road` m flat, then `step` m of steep rock.
  const h = (y - PIT.floor) / PIT.bench - turn + 40;
  const k = Math.floor(h);
  const at = (n) => PIT.foot + (n - 40 + turn) * (PIT.step + PIT.road);
  const steep = (f) => PIT.step * f;
  const wall = at(k) + steep(h - k) + PIT.road * smoothstep(0, 0.06, h - k) - off;
  return Math.min(wall * 0.82, y - PIT.floor, 90);
}

// Tunnels: from the pit under the plateau into the city, and one that comes down to it from the plateau.
export const TUNNELS = [
  [[-160, 84, -8800, 40], [-150, 90, -8560, 34], [-100, 96, -8330, 34], [-30, 100, -8110, 35], [-20, 98, -7900, 36], [-60, 92, -7680, 38], [-90, 90, -7540, 42]],
  [[600, 690, -8370, 74], [470, 545, -8310, 58], [350, 420, -8262, 46], [220, 296, -8205, 42], [105, 188, -8120, 43], [22, 120, -8010, 41], [-20, 98, -7890, 37]],
].map((t) => {
  const line = smoothLine(t, 30);
  line.box = boxOf(line);
  return line;
});
const MOUTH = { x: 455, z: -8305 }; // where the second one leaves the plateau
export function dugAir(x, y, z) {
  let d = -90;
  for (const t of TUNNELS) if (x > t.box[0] - 90 && x < t.box[1] + 90 && z > t.box[2] - 90 && z < t.box[3] + 90) d = Math.max(d, tubeDistance(t, x, y, z));
  return d;
}
export const dugNear = (x, z) => Math.hypot(x - PIT.x, z - PIT.z) < PIT_RIM + 260 || (x > -300 && x < 760 && z > -8950 && z < -7400);

// ---- Straight pieces ----
// c: middle, a: three directions, s: half sizes along them. r: a round pipe along the first one.
// kind: 0 raw concrete, 1 a front with windows, 2 rusty steel, 3 painted panels.

export const CONCRETE = 0, WINDOWS = 1, STEEL = 2, PAINT = 3;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((n) => n / l);
};

function plan() {
  const list = [];
  const rand = mulberry32(1977);
  const add = (t) => list.push({ seed: rand(), ...t });
  // Upright: x, z its middle, w and d half sizes, from y0 to y1, turned round.
  const block = (x, z, w, d, y0, y1, turn = 0, kind = WINDOWS, more = {}) => add({
    c: [x, (y0 + y1) / 2, z], a: [[Math.cos(turn), 0, -Math.sin(turn)], [0, 1, 0], [Math.sin(turn), 0, Math.cos(turn)]], s: [w, (y1 - y0) / 2, d], kind, ...more,
  });
  // From one point to another, w wide and h high (half sizes).
  const beam = (p, q, w, h, kind = CONCRETE, roll = 0) => {
    const d = unit(q.map((v, i) => v - p[i]));
    let side = Math.abs(d[1]) > 0.98 ? [1, 0, 0] : unit(cross([0, 1, 0], d));
    let up = cross(d, side);
    if (roll) [side, up] = [side.map((v, i) => v * Math.cos(roll) + up[i] * Math.sin(roll)), up.map((v, i) => v * Math.cos(roll) - side[i] * Math.sin(roll))];
    add({ c: p.map((v, i) => (v + q[i]) / 2), a: [d, up, side], s: [Math.hypot(...q.map((v, i) => v - p[i])) / 2, h, w], kind });
  };
  const pipe = (p, q, r, kind = STEEL) => {
    beam(p, q, r, r, kind);
    list.at(-1).r = r;
  };
  // A mast with a long arm, half fallen or not.
  const crane = (x, y, z, high, turn, drop = 0, arm = 95) => {
    const [cx, cz] = [Math.cos(turn), Math.sin(turn)];
    beam([x, y, z], [x, y + high, z], 2.6, 2.6, STEEL);
    beam([x - cx * 30, y + high - 3, z - cz * 30], [x + cx * arm, y + high - 3 - drop, z + cz * arm], 1.7, 2.2, STEEL);
    beam([x, y + high, z], [x, y + high + 17, z], 1.2, 1.2, STEEL);
    beam([x, y + high + 16, z], [x + cx * arm * 0.7, y + high - drop * 0.7, z + cz * arm * 0.7], 0.5, 0.5, STEEL);
    block(x - cx * 26, z - cz * 26, 5, 4, y + high - 12, y + high - 4, -turn, CONCRETE);
  };

  // -- Bridges in the canyon, more and more of them toward the dam --
  // The railway: whole, on tall legs.
  beam([-460, 372, -4300], [470, 372, -4345], 10, 5);
  for (let i = 0; i < 7; i++) {
    const [x, z] = [-352 + i * 118, -4305.5 - i * 5.7];
    block(x, z, 7, 10, -14, 368, 0.05, CONCRETE);
    block(x, z, 10, 13, 356, 368, 0.05, CONCRETE);
  }
  // The road bridge: its middle fell and leans across the way.
  beam([-330, 296, -4520], [-104, 292, -4530], 14, 5);
  beam([112, 292, -4538], [345, 296, -4545], 14, 5);
  block(-112, -4529, 8, 12, -14, 290, 0.04, CONCRETE);
  block(124, -4538, 8, 12, -14, 290, 0.04, CONCRETE);
  beam([-98, 272, -4531], [92, 30, -4540], 14, 5, CONCRETE, 0.16);
  pipe([-104, 299, -4522], [112, 299, -4527], 1.6);
  // Water pipes, in two heights and not level.
  pipe([-240, 246, -4680], [330, 176, -4672], 9);
  pipe([-240, 226, -4702], [330, 156, -4694], 9);
  beam([-110, 88, -4752], [236, 104, -4776], 9, 4, STEEL);
  for (const x of [14, 186]) block(x, -4761 - (x - 28) * 0.07, 5, 6, -14, 92, 0.07, STEEL);
  // On and round the dam.
  for (const [a, h] of [[-0.42, 24], [0.02, 30], [0.62, 24]]) block(DAM.x + Math.sin(a) * DAM.r, DAM.z + Math.cos(a) * DAM.r, 9, 9, 398, 408 + h, a, CONCRETE);
  crane(DAM.x + Math.sin(0.44) * 316, 404, DAM.z + Math.cos(0.44) * 316, 58, 2.5, 34, 104);
  // Steel bars stick out of the break.
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1;
    const y = 176 + i * 8.6 + rand() * 5;
    const x = DAM.breach.x + (y - DAM.breach.low) * DAM.breach.lean + s * (DAM.breach.half + (y - DAM.breach.low) * DAM.breach.open);
    const z = DAM.z + Math.sqrt(DAM.r ** 2 - (x - DAM.x) ** 2) - 2 - rand() * 12;
    beam([x + s * 9, y + 1, z], [x - s * (3 + rand() * 5), y - 2 - rand() * 4, z + (rand() - 0.5) * 6], 0.28, 0.28, STEEL);
  }
  // Pieces of the breach lie below it.
  for (const [x, z, s, t] of [[232, -5010, 26, 0.5], [196, -5046, 19, 1.4], [262, -5062, 15, 2.2], [170, -5090, 12, 0.2]]) {
    const turn = t;
    add({ c: [x, s * 0.7, z], a: [unit([Math.cos(turn), 0.42, Math.sin(turn)]), unit(cross(unit(cross([Math.cos(turn), 0.42, Math.sin(turn)], [0, 1, 0])), unit([Math.cos(turn), 0.42, Math.sin(turn)]))), unit(cross([Math.cos(turn), 0.42, Math.sin(turn)], [0, 1, 0]))], s: [s * 1.5, s, s * 0.55], kind: CONCRETE });
  }

  // -- The city. Its avenue points from the dam's mouth at the Ring --
  const O = [-40, -5850];
  const F = unit([-340, 0, -1290]);
  const R = [-F[2], 0, F[0]]; // to the right of the avenue, which is the map's +x
  const turn = Math.atan2(-F[0], -F[2]);
  const spot = (a, b) => [O[0] + R[0] * a + F[0] * b, O[1] + R[2] * a + F[2] * b];
  const point = (a, y, b) => {
    const [x, z] = spot(a, b);
    return [x, y, z];
  };
  const put = (a, b, w, d, y0, y1, kind, more) => {
    const [x, z] = spot(a, b);
    block(x, z, w, d, y0, y1, turn, kind, more);
  };
  const FOOT = -14;
  const flow = prepare(PATHS.main);
  const river = (x, z) => near(flow, x, z).off;
  const RING = { a: 0, b: 1330, y: 246, r: 232, hole: 150, half: 38 };

  const kinds = {
    // A plain slab, sometimes with steps.
    slab(a, b, high) {
      const wide = rand() < 0.5;
      put(a, b, wide ? 48 : 24, wide ? 22 : 47, FOOT, high, WINDOWS);
      if (rand() < 0.6) put(a + (wide ? 18 : 0), b + (wide ? 0 : 20), wide ? 20 : 17, wide ? 15 : 18, high, high + 16 + rand() * 20, CONCRETE);
      if (rand() < 0.5) put(a - (wide ? 30 : 0), b, 9, 9, high, high + 9, STEEL);
    },
    // On legs: you can fly under it.
    legs(a, b, high) {
      const under = 62;
      for (const i of [-1, 1]) for (const j of [-1, 1]) put(a + i * 42, b + j * 42, 6, 6, FOOT, under + 4, CONCRETE);
      put(a, b, 50, 50, under, under + 9, CONCRETE);
      put(a, b, 44, 44, under + 9, high, WINDOWS);
      put(a, b, 16, 16, high, high + 22, CONCRETE);
    },
    // Two towers and the bridges between them.
    twins(a, b, high) {
      put(a - 37, b, 16, 34, FOOT, high, WINDOWS);
      put(a + 37, b, 16, 34, FOOT, high - 38, WINDOWS);
      for (const y of [96, 188]) if (y < high - 60) put(a, b + (y === 96 ? 14 : -14), 22, 8, y, y + 14, PAINT);
    },
    // Only the skeleton stands. The bays are 40 m wide and 44 high.
    frame(a, b, high) {
      const n = Math.max(3, Math.round(high / 50));
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
        const top = (n - (rand() < 0.35 ? 1 : 0)) * 50 + (rand() < 0.3 ? 16 : 0);
        put(a + i * 45, b + j * 45, 3, 3, FOOT, i || j ? top : (n - 1) * 50, CONCRETE);
      }
      for (let k = 1; k <= n; k++) {
        for (const i of [-1, 1]) for (const j of [-1, 1]) {
          if (k > 1 && rand() < 0.42) { // only the edge beams of this field were made
            beam(point(a + i * 45, k * 50, b), point(a + i * 45, k * 50, b + j * 45), 2, 2.5);
            beam(point(a, k * 50, b + j * 45), point(a + i * 45, k * 50, b + j * 45), 2, 2.5);
          } else put(a + i * 23, b + j * 23, 25, 25, k * 50 - 3, k * 50 + 2.5, CONCRETE);
        }
      }
      put(a, b, 13, 13, FOOT, 50, WINDOWS);
      const [x, z] = spot(a + 45, b + 45);
      if (rand() < 0.75) crane(x, n * 50 - 60, z, 118, rand() * 6.28, rand() < 0.4 ? 40 : 0);
    },
    // One wide house with a square way through it.
    door(a, b, high) {
      put(a, b, 52, 20, 118, high, WINDOWS);
      put(a - 40, b, 12, 20, FOOT, 118, WINDOWS);
      put(a + 40, b, 12, 20, FOOT, 118, WINDOWS);
    },
    // Three storeys and a tank: somewhere to breathe.
    low(a, b) {
      put(a - 20, b + 8, 24, 34, FOOT, 38 + rand() * 18, PAINT);
      const [x, z] = spot(a + 28, b - 14);
      pipe([x, FOOT, z], [x, 52, z], 15, STEEL);
    },
  };
  const LOTS = 170; // m from one house to the next: 104 for the house, 66 for the street
  for (let i = -8; i <= 6; i++) {
    for (let j = -1; j <= 11; j++) {
      const a = Math.sign(i + 0.5) * 104 + (i < 0 ? i + 1 : i) * LOTS;
      const b = 40 + j * LOTS;
      const [x, z] = spot(a, b);
      const pick = rand();
      const grow = rand();
      if (basin(x, z) > -150 || river(x, z) < 128 || (x > 900 && Math.abs(z + 6430) < 260)) continue;
      if (Math.hypot(x + 90, z + 7540) < 190) continue; // the tunnel's mouth
      if (Math.abs(a) < 380 && Math.abs(b - RING.b) < 150) continue;
      const inner = 1 - clamp(Math.hypot(a, b - 800) / 1300, 0, 1);
      const high = Math.abs(a) < 130 ? 84 + grow * 90 : 96 + inner * 140 + grow * 120; // low along the avenue, so the Ring shows
      const kind = pick < 0.27 ? 'slab' : pick < 0.45 ? 'legs' : pick < 0.6 ? 'frame' : pick < 0.73 ? 'twins' : pick < 0.84 ? 'door' : pick < 0.93 ? 'low' : null;
      if (kind) kinds[kind](a, b, high);
    }
  }

  // The Ring: the project's great house, never closed at the top.
  const parts = 26;
  for (let k = 0; k < parts; k++) {
    const t = ((k + 0.5) / parts) * Math.PI * 2;
    if (Math.abs(t - Math.PI / 2 + 0.28) < 0.36) continue; // the gap
    const mid = (RING.r + RING.hole) / 2;
    const long = Math.tan(Math.PI / parts) * RING.r + 1;
    const out = [R[0] * Math.cos(t), Math.sin(t), R[2] * Math.cos(t)];
    const round = [-R[0] * Math.sin(t), Math.cos(t), -R[2] * Math.sin(t)];
    add({ c: point(RING.a + Math.cos(t) * mid, RING.y + Math.sin(t) * mid, RING.b), a: [round, out, F.map((v) => -v)], s: [long, (RING.r - RING.hole) / 2, RING.half], kind: WINDOWS });
  }
  for (const s of [-1, 1]) {
    put(s * 88, RING.b, 15, 50, FOOT, 66, CONCRETE);
    put(s * 176, RING.b, 16, 44, FOOT, 140, CONCRETE);
  }
  crane(...point(RING.a + 128, RING.y + 170, RING.b), 76, turn + 2.4, 26, 120);
  // A crane fell through it, so the hole is really two.
  beam(point(-132, 140, RING.b - 26), point(112, 356, RING.b + 34), 4.4, 4.4, STEEL);
  beam(point(-104, 172, RING.b - 16), point(-84, 106, RING.b + 6), 1.5, 1.5, STEEL);

  // Bridges over the avenue. You go over, under or between them.
  for (const [b, y, tilt] of [[295, 128, 0], [465, 84, 0], [635, 196, 0], [805, 118, 46], [975, 164, 0]]) {
    beam(point(-64, y + tilt, b - 20), point(64, y - tilt, b + 20), 9, 7, tilt ? CONCRETE : PAINT);
  }

  // The high road: out of the cliff in the north, through the city, and it breaks off twice.
  const road = [[-660, 150, -330], [-520, 142, -120], [-362, 132, 60], [-359, 122, 300], [-359, 118, 560], [-359, 114, 830], [-359, 112, 1100], [-330, 108, 1330], [-240, 104, 1560]];
  const way = smoothLine(road.map((p) => [...p, 1]), 62);
  way.forEach((p, i) => {
    if (!i || i === 7 || i === 15 || i === 16) return;
    const q = way[i - 1];
    beam(point(q[0], q[1], q[2]), point(p[0], p[1], p[2]), 13, 3.5, CONCRETE, i === 6 ? 0.12 : 0);
    const [x, z] = spot(p[0], p[2]);
    if (i % 2 === 0) block(x, z, 4, 7, FOOT, p[1] - 2, turn, CONCRETE);
  });

  // -- The city in the cliffs: houses on the ledges, and long ones that stick out over the basin --
  for (let k = 0; k < 74; k++) {
    const deg = k < 58 ? 128 + (k * 5.1) % 118 + rand() * 4 : 262 + rand() * 40;
    const angle = (deg * Math.PI) / 180;
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    const long = k % 4 === 0;
    const y = long ? 130 + rand() * 250 : [104, 118, 268, 288, 384, 398][k % 6];
    let s = 700;
    while (s < 1900 && air(dx * s, y + 6, -6500 + dz * s) > 0) s += 8;
    if (s >= 1900 || (Math.abs(dx * s + 60) < 150 && dz < 0 && y < 190)) continue; // not in the tunnel's mouth
    const at = (d) => [dx * (s + d), -6500 + dz * (s + d)];
    const face = Math.PI / 2 - angle;
    if (long) {
      const out = 80 + rand() * 90;
      const [x, z] = at(30 - out / 2);
      block(x, z, 15 + rand() * 7, out / 2 + 34, y, y + 28 + rand() * 12, face, k % 8 ? WINDOWS : PAINT);
      const [px, pz] = at(-out * 0.45);
      const [qx, qz] = at(26);
      beam([px, y + 2, pz], [qx, y - out * 0.55, qz], 3, 3);
    } else {
      const [x, z] = at(2);
      const w = 22 + rand() * 24;
      block(x, z, w, 22 + rand() * 8, y - 30, y + 20 + rand() * 34, face, WINDOWS);
      const [x2, z2] = at(16);
      block(x2, z2, w * 0.6, 18, y + 20, y + 62 + rand() * 40, face, rand() < 0.3 ? PAINT : WINDOWS);
    }
  }

  // -- The mine --
  // The digger's wheel lies against the first bench, big enough to fly through.
  const wheel = { x: PIT.x + 104, y: 90, z: PIT.z - 44, r: 58, n: 18 };
  const lean = unit([0.55, 0.3, 0.78]);
  const u = unit(cross([0, 1, 0], lean));
  const v = cross(lean, u);
  for (let k = 0; k < wheel.n; k++) {
    const t = (k / wheel.n) * Math.PI * 2;
    const dir = u.map((n, i) => n * Math.cos(t) + v[i] * Math.sin(t));
    const next = u.map((n, i) => -n * Math.sin(t) + v[i] * Math.cos(t));
    const c = [wheel.x, wheel.y, wheel.z].map((n, i) => n + dir[i] * wheel.r);
    add({ c, a: [next, dir, lean], s: [Math.tan(Math.PI / wheel.n) * wheel.r + 1.5, 4, 6], kind: STEEL });
    if (k % 2 === 0) add({ c: c.map((n, i) => n + dir[i] * 9), a: [next, dir, lean], s: [5, 7, 8], kind: STEEL });
  }
  block(PIT.x + 88, PIT.z + 62, 32, 18, PIT.floor + 14, PIT.floor + 40, 0.6, STEEL);
  block(PIT.x + 88, PIT.z + 62, 38, 25, PIT.floor - 4, PIT.floor + 14, 0.6, STEEL);
  beam([PIT.x + 84, PIT.floor + 34, PIT.z + 56], [wheel.x - 14, 128, wheel.z + 34], 3.5, 5, STEEL);
  beam([PIT.x + 92, PIT.floor + 38, PIT.z + 66], [PIT.x + 96, PIT.floor + 100, PIT.z + 72], 2.5, 2.5, STEEL);
  beam([PIT.x + 96, PIT.floor + 99, PIT.z + 72], [wheel.x - 14, 130, wheel.z + 34], 0.8, 0.8, STEEL);
  // Belts from the pit up to the rim. They cross the spiral.
  const belt = (from, to, angle, low, high) => {
    const p = [PIT.x + Math.cos(angle) * from, low, PIT.z + Math.sin(angle) * from];
    const q = [PIT.x + Math.cos(angle + 0.25) * to, high, PIT.z + Math.sin(angle + 0.25) * to];
    beam(p, q, 6, 4.5, STEEL);
    block(q[0], q[2], 15, 13, 505, high + 14, -angle - 0.25, PAINT);
    for (const t of [0.3, 0.62, 0.9]) {
      const m = p.map((n, i) => mix(n, q[i], t));
      beam([m[0], m[1] - (t < 0.5 ? 90 : 74), m[2]], m, 2.4, 2.4, STEEL);
    }
  };
  belt(70, PIT_RIM + 30, 0.5, 66, 540);
  belt(210, PIT_RIM + 26, 3.3, 190, 536);
  // The winding tower on the rim shows from far where the mine is.
  const T = [MOUTH.x, MOUTH.z];
  const ground = plateau(...T);
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) beam([T[0] + i * 94, ground - 12, T[1] + j * 94], [T[0] + i * 26, ground + 150, T[1] + j * 26], 4.4, 4.4, STEEL);
  block(T[0], T[1], 32, 32, ground + 148, ground + 166, 0, STEEL);
  for (const s of [-1, 1]) block(T[0], T[1] + s * 90, 88, 2.5, ground + 4, ground + 10, 0, STEEL);
  for (const [a, w, h] of [[1.9, 30, 34], [2.25, 22, 52], [2.6, 34, 28]]) block(PIT.x + Math.cos(a) * (PIT_RIM + 95), PIT.z + Math.sin(a) * (PIT_RIM + 95), w, 20, 500, plateau(PIT.x, PIT.z) + h, a, a > 2.5 ? PAINT : WINDOWS);
  return list;
}

let planned = null;
export const things = () => planned ??= plan();

// ---- Distance to the straight pieces ----

const HIT = 64; // m, squares of the map that know what is near
const FAR = 48; // m, further away it only says "far"
const BUILT = { x0: -2000, x1: 1700, z0: -9800, z1: -4200 }; // everything stands in here
const WIDE = 4; // squares
let around = null;
let empty = null;
function gather() {
  around = new Map();
  for (const t of things()) {
    const reach = [0, 2].map((i) => Math.abs(t.a[0][i]) * t.s[0] + Math.abs(t.a[1][i]) * t.s[1] + Math.abs(t.a[2][i]) * t.s[2] + FAR);
    const up = Math.abs(t.a[0][1]) * t.s[0] + Math.abs(t.a[1][1]) * t.s[1] + Math.abs(t.a[2][1]) * t.s[2] + FAR;
    t.low = t.c[1] - up;
    t.high = t.c[1] + up;
    for (let i = Math.floor((t.c[0] - reach[0]) / HIT); i <= Math.floor((t.c[0] + reach[0]) / HIT); i++) {
      for (let j = Math.floor((t.c[2] - reach[1]) / HIT); j <= Math.floor((t.c[2] + reach[1]) / HIT); j++) {
        const key = i * 1000 + j;
        if (!around.has(key)) around.set(key, []);
        around.get(key).push(t);
      }
    }
  }
  // Light rays cross much empty air. For every square: how far it is to the next square with
  // something near it, and how high the things reach in the squares round it.
  const top = new Map([...around].map(([key, list]) => [key, Math.max(...list.map((t) => t.high - FAR))]));
  empty = new Map();
  for (let i = Math.floor(BUILT.x0 / HIT); i <= Math.floor(BUILT.x1 / HIT); i++) {
    for (let j = Math.floor(BUILT.z0 / HIT); j <= Math.floor(BUILT.z1 / HIT); j++) {
      let ring = WIDE + 1;
      let high = -Infinity;
      for (let a = -WIDE; a <= WIDE; a++) {
        for (let b = -WIDE; b <= WIDE; b++) {
          const h = top.get((i + a) * 1000 + j + b);
          if (h === undefined) continue;
          ring = Math.min(ring, Math.max(Math.abs(a), Math.abs(b)));
          high = Math.max(high, h);
        }
      }
      empty.set(i * 1000 + j, { beside: FAR + (ring - 1) * HIT, high });
    }
  }
}

function thingDistance(t, x, y, z) {
  const [dx, dy, dz] = [x - t.c[0], y - t.c[1], z - t.c[2]];
  const [a, b, c] = t.a;
  const p = Math.abs(dx * a[0] + dy * a[1] + dz * a[2]) - t.s[0];
  const v = dx * b[0] + dy * b[1] + dz * b[2];
  const w = dx * c[0] + dy * c[1] + dz * c[2];
  if (t.r) {
    const q = Math.hypot(v, w) - t.r;
    return p > 0 && q > 0 ? Math.hypot(p, q) : Math.max(p, q);
  }
  const q = Math.abs(v) - t.s[1];
  const r = Math.abs(w) - t.s[2];
  const most = Math.max(p, q, r);
  return most <= 0 ? most : Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(r, 0));
}

// m to the nearest straight piece. From 48 m on it only says that nothing is nearer than that.
export function builtDistance(x, y, z) {
  const out = Math.max(BUILT.x0 - x, x - BUILT.x1, BUILT.z0 - z, z - BUILT.z1);
  if (out > 0) return Math.max(FAR, out);
  if (!around) gather();
  let best = FAR;
  for (const t of around.get(Math.floor(x / HIT) * 1000 + Math.floor(z / HIT)) || []) {
    if (y < t.low || y > t.high) continue;
    const d = thingDistance(t, x, y, z);
    if (d < best) best = d;
  }
  if (best < FAR) return best;
  const e = empty.get(Math.floor(x / HIT) * 1000 + Math.floor(z / HIT));
  return Math.max(FAR, e.beside, Math.min(y - e.high, WIDE * HIT));
}

// Everything that throws a shadow on the rock.
export const shadeOf = (x, y, z) => Math.min(builtDistance(x, y, z), damAir(x, y, z));

export const SHAPE = { area: DAM_AREA, cell: 5, column: (x, z) => ({ x, z }), airAt: (c, y) => damAir(c.x, y, c.z), skin: () => ({}) };
