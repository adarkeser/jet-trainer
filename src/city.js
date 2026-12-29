// The city: a grid of blocks around two wide avenues, tallest in the middle and made for flying
// through. planCity decides where everything stands and works out the shadows the towers throw.
// buildCity draws it. Every solid part is a plain box, so what you see is exactly what you hit.
import * as THREE from 'three';
import { SUN_DIR, v3, coloredMerge, mulberry32 } from './world.js';
import { duelPlaces } from './duel-city.js';

export const CITY = {
  r: 700, // m, footprint
  fall: 200, // m, how far the leveled ground blends into the hills
  avenue: 42, // half width of the two avenues that cross in the middle
  street: 22, // half width of the other streets
  block: 48, // half width of a block
  walk: 6, // sidewalk
};
const FIRST = CITY.avenue + CITY.block;
const PITCH = (CITY.block + CITY.street) * 2;
const EDGE = CITY.r - 30; // the paved ground ends here, inside the flat part
const SHADE = 2048; // pixels of the shadow picture, about 1 m each

const CURTAIN = 0; // all glass
const PUNCHED = 1; // small windows in a wall
const PIERS = 2; // tall stone piers with glass between them
const RIBBON = 3; // long rows of windows
const PLAIN = 4; // no windows

const WALLS = ['#c9c2b4', '#a9a59d', '#8d8f92', '#b59f86', '#dad6cc', '#8a6a58', '#5f6468'];
const LOW = ['#c7b79c', '#b98d6d', '#d8cfbf', '#a9715a', '#9fa3a0', '#cbbfa6'];

// duel: the city of the duel map, with its own places (duel-city.js). Without it nothing changes.
export function planCity(site, duel = false) {
  const rand = mulberry32(90210);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (a, b) => a + rand() * (b - a);
  const ground = site.h;
  const boxes = []; // { x, z, y0, y1, sx, sz, style, color, seed, base }
  const roofs = []; // gable roofs of the houses
  const masts = [];
  const lamps = []; // red lights on the highest tops
  const trees = [];
  const blocks = []; // { x, z, kind } for the ground
  const groups = []; // boxes per block, for quick hit tests
  let group;

  // y is counted from the street. base: where the window rows start counting.
  const box = (x, z, sx, sz, y0, y1, style = PLAIN, color = '#8d8f92', more = {}) => {
    const b = { x: site.x + x, z: site.z + z, y0: ground + y0 - (y0 ? 0 : 1), y1: ground + y1, sx, sz, style, color, seed: rand(), base: y0, solid: true, ...more };
    boxes.push(b);
    if (b.solid) group.push(b);
    return b;
  };
  const clutter = (x, z, sx, sz, y, big = 1) => {
    // Machine rooms and cooling boxes. Too small to hit.
    for (let i = 0, n = 2 + Math.floor(rand() * 4); i < n; i++) {
      const w = between(2.5, 6) * big;
      const d = between(2.5, 6) * big;
      if (w + 2 > sx || d + 2 > sz) continue;
      box(x + (rand() - 0.5) * (sx - w - 2), z + (rand() - 0.5) * (sz - d - 2), w, d, y, y + between(1.5, 4) * big, PLAIN, pick(['#7d8184', '#a3a5a4', '#6b6f73']), { solid: false });
    }
  };
  const mast = (x, z, y, h, r = 0.9) => {
    masts.push({ x: site.x + x, z: site.z + z, y: ground + y, h, r });
    group.push({ x: site.x + x, z: site.z + z, y0: ground + y, y1: ground + y + h, sx: r * 2, sz: r * 2, thin: true });
    lamps.push([site.x + x, ground + y + h, site.z + z]);
  };
  const corners = (x, z, sx, sz, y) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) lamps.push([site.x + x + a * (sx / 2 - 1), ground + y + 0.8, site.z + z + b * (sz / 2 - 1)]);
  };
  const crown = (x, z, sx, sz, y) => {
    box(x, z, sx * 0.55, sz * 0.55, y, y + between(7, 14), PLAIN, '#74787b');
    clutter(x, z, sx, sz, y, 1.2);
    if (rand() < 0.5) mast(x, z, y + 7, between(28, 60));
    else corners(x, z, sx, sz, y);
  };
  const podium = (x, z, w = 86, d = 86, h = between(9, 17)) => {
    box(x, z, w, d, 0, h, RIBBON, pick(WALLS));
    return h;
  };

  // The shapes a skyscraper can have.
  const shapes = {
    // Steps back as it rises.
    setback(x, z, w, h, style, color) {
      const cuts = [0, between(0.42, 0.55), between(0.68, 0.78), between(0.88, 0.94), 1];
      for (let i = 0; i < 4; i++) {
        const s = w * (1 - i * 0.17);
        box(x, z, s, s * 0.94, cuts[i] * h, cuts[i + 1] * h, style, color, { base: cuts[i] * h });
      }
      crown(x, z, w * 0.49, w * 0.46, h);
    },
    // Two tall slabs, one higher than the other.
    slabs(x, z, w, h, style, color) {
      box(x - w * 0.24, z, w * 0.46, w, 0, h, style, color);
      box(x + w * 0.24, z + w * 0.06, w * 0.5, w * 0.82, 0, h * between(0.74, 0.9), CURTAIN, '#5f6468');
      crown(x - w * 0.24, z, w * 0.46, w, h);
    },
    // Nine square tubes that stop at different heights.
    tubes(x, z, w, h, style, color) {
      const s = w / 3;
      const tall = [[0.62, 0.86, 0.62], [0.86, 1, 1], [0.5, 0.74, 0.62]];
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          box(x + (i - 1) * s, z + (j - 1) * s, s, s, 0, h * tall[i][j], style, color);
          clutter(x + (i - 1) * s, z + (j - 1) * s, s, s, h * tall[i][j]);
        }
      }
      mast(x, z, h, 62, 1.1);
      mast(x + s, z, h, 46, 0.9);
    },
    // A plus-shaped plan.
    cross(x, z, w, h, style, color) {
      box(x, z, w, w * 0.52, 0, h * 0.93, style, color);
      box(x, z, w * 0.52, w, 0, h, style, color);
      crown(x, z, w * 0.52, w * 0.52, h);
    },
    // Gets thinner in many small steps.
    taper(x, z, w, h, style, color) {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const s = w * (1 - 0.055 * i - 0.004 * i * i);
        box(x, z, s, s, (h * i) / n, (h * (i + 1)) / n, style, color, { base: (h * i) / n });
      }
      crown(x, z, w * 0.45, w * 0.45, h);
    },
    plain(x, z, w, h, style, color) {
      box(x, z, w, w * between(0.7, 1), 0, h, style, color);
      crown(x, z, w * 0.8, w * 0.62, h);
    },
  };

  // The landmarks, by block.
  const landmarks = {
    // The tallest: three wings around a core, each ending lower than the last.
    '-90,90': (x, z) => {
      const p = podium(x, z, 92, 92, 14);
      const steps = [[62, 0.36], [54, 0.55], [44, 0.71], [33, 0.85], [22, 1]];
      let y = p;
      for (const [w, t] of steps) {
        const top = 470 * t;
        box(x, z, w, w * 0.6, y, top, PIERS, '#d8d6d0', { base: y });
        box(x, z, w * 0.6, w, y, top - 9, CURTAIN, '#5f6468', { base: y });
        y = top - 9;
      }
      box(x, z, 9, 9, 460, 500, PLAIN, '#c9ccce');
      mast(x, z, 500, 70, 1.4);
    },
    '90,-90': (x, z) => shapes.tubes(x, z, 66, 430, CURTAIN, '#3d4347'),
    '-90,-90': (x, z) => {
      podium(x, z);
      shapes.taper(x, z, 62, 390, PIERS, '#c9c2b4');
    },
    '90,90': (x, z) => {
      podium(x, z);
      shapes.slabs(x, z, 64, 365, PIERS, '#b59f86');
    },
    // Twin towers on both sides of the avenue, joined by two bridges you can fly under and between.
    '230,-90': (x, z) => {
      podium(x, z - 6, 84, 78, 12);
      box(x, z, 52, 52, 0, 400, CURTAIN, '#8fa3ad');
      box(x, z, 40, 40, 400, 414, PLAIN, '#7d8184');
      mast(x, z, 414, 40);
      for (const y of [165, 300]) box(x, 0, 11, 128, y, y + 10, RIBBON, '#c4c8ca');
    },
    '230,90': (x, z) => {
      podium(x, z + 6, 84, 78, 12);
      box(x, z, 52, 52, 0, 400, CURTAIN, '#8fa3ad');
      box(x, z, 40, 40, 400, 414, PLAIN, '#7d8184');
      mast(x, z, 414, 40);
    },
    // The Eye: a tower that stands over the avenue, with a hole high up in it.
    '-370,-90': (x, z) => {
      for (const a of [-57, 57]) box(x, a, 40, 30, 0, 330, CURTAIN, '#6d8791');
      box(x, 0, 40, 84, 135, 172, CURTAIN, '#6d8791', { base: 135 });
      box(x, 0, 40, 84, 278, 330, CURTAIN, '#6d8791', { base: 278 });
      box(x, 0, 44, 148, 330, 336, PLAIN, '#d9dcdc');
      corners(x, 0, 44, 148, 336);
      clutter(x, 0, 40, 140, 336, 1.3);
      low(x, z - 16, 84, 60, 2);
    },
    '-370,90': (x, z) => low(x, z + 16, 84, 60, 2),
    // The gate over the avenue.
    '-90,510': (x, z) => {
      box(-57, z, 30, 46, 0, 118, PIERS, '#d4cbb8');
      box(57, z, 30, 46, 0, 118, PIERS, '#d4cbb8');
      box(0, z, 144, 46, 118, 152, RIBBON, '#d4cbb8', { base: 118 });
      corners(0, z, 144, 46, 152);
      low(x - 18, z, 56, 84, 2);
    },
    // Half built: floors, columns and a crane.
    '230,230': (x, z) => {
      const h = 188;
      box(x, z, 14, 14, 0, h + 10, PLAIN, '#b9b6ad');
      for (let y = 0; y < h; y += 8) box(x, z, 48, 44, y + 6.8, y + 7.6, PLAIN, '#aaa79e', { solid: false });
      for (const a of [-22, 0, 22]) for (const b of [-20, 20]) box(x + a, z + b, 1.6, 1.6, 0, h, PLAIN, '#9d9a92', { solid: false });
      box(x, z, 48.4, 44.4, 0, 92, CURTAIN, '#7f949c', { solid: false });
      group.push({ x: site.x + x, z: site.z + z, y0: ground, y1: ground + h, sx: 48, sz: 44, thin: true });
      const yellow = '#d9a02a';
      box(x + 31, z, 2.6, 2.6, 0, h + 42, PLAIN, yellow);
      box(x + 12, z, 74, 1.8, h + 36, h + 38.4, PLAIN, yellow);
      box(x + 45, z, 6, 3, h + 32, h + 37, PLAIN, '#8d8f92');
      lamps.push([site.x + x + 31, ground + h + 43, site.z + z]);
    },
    '-230,230': (x, z) => park(x, z),
    '370,-90': (x, z) => park(x, z),
    '-370,-370': (x, z) => park(x, z),
  };

  const tree = (x, z, h = between(7, 12)) => trees.push([site.x + x, ground - 0.2, site.z + z, h]);
  function park(x, z) {
    blocks.at(-1).kind = 2;
    for (let i = 0; i < 46; i++) {
      const a = between(-44, 44);
      const b = between(-44, 44);
      if (Math.abs(a) > 5 && Math.abs(b) > 5 && Math.hypot(a, b) > 15) tree(x + a, z + b, between(8, 15));
    }
  }
  // A lot full of low buildings: rows by columns.
  function low(x, z, w, d, n) {
    for (let i = 0; i < n; i++) {
      const s = d / n;
      const h = between(14, 38);
      const zz = z - d / 2 + s * (i + 0.5);
      box(x, zz, w - 3, s - 5, 0, h, rand() < 0.6 ? PUNCHED : RIBBON, pick(LOW), { flat: true });
      clutter(x, zz, w - 3, s - 5, h, 0.8);
    }
  }

  const part = () => {
    group = [];
    groups.push(group);
  };
  const places = duel ? duelPlaces({ box, clutter, corners, part, rand: mulberry32(1212), styles: { CURTAIN, PUNCHED, PIERS, RIBBON, PLAIN } }) : null;
  Object.assign(landmarks, places?.blocks);

  const lots = [];
  for (let i = 0; i < 5; i++) lots.push(-(FIRST + PITCH * i), FIRST + PITCH * i);
  for (const x of lots) {
    for (const z of lots) {
      const d = Math.hypot(x, z);
      if (d > EDGE - 35) continue;
      part();
      blocks.push({ x, z, kind: 0 });
      const ring = Math.max(Math.abs(x), Math.abs(z));
      const special = landmarks[`${x},${z}`];
      if (special) special(x, z);
      else if (x === 90 && z === 510) low(x + 18, z, 56, 84, 2);
      else if (ring <= 230) {
        const h = between(215, 330);
        const p = podium(x, z);
        const shape = pick(['setback', 'cross', 'taper', 'slabs', 'plain', 'setback']);
        shapes[shape](x + between(-8, 8), z + between(-8, 8), between(46, 60), h, pick([CURTAIN, CURTAIN, PIERS, PIERS, RIBBON]), pick(WALLS));
        clutter(x, z, 80, 80, p, 1.2);
      } else if (ring <= 370) {
        const tall = between(95, 205) * (d > 440 ? 0.7 : 1);
        if (rand() < 0.45) {
          podium(x, z, 82, 82);
          shapes[pick(['setback', 'plain', 'cross'])](x, z, between(40, 52), tall, pick([CURTAIN, PIERS, PUNCHED, RIBBON]), pick(WALLS));
        } else {
          for (const s of [-1, 1]) {
            const h = tall * between(0.5, 1);
            const w = between(32, 40);
            const dd = between(56, 82);
            const style = pick([CURTAIN, PUNCHED, PIERS, RIBBON]);
            box(x + s * 24, z, w, dd, 0, h, style, pick(WALLS));
            box(x + s * 24, z + dd * 0.1, w * 0.5, dd * 0.4, h, h + 6, PLAIN, '#7d8184');
            clutter(x + s * 24, z, w, dd, h);
          }
        }
      } else if (d < 545) {
        for (const a of [-1, 1]) {
          if (rand() < 0.3) {
            const h = between(45, 85);
            box(x + a * 24, z, 34, between(40, 70), 0, h, pick([PUNCHED, RIBBON, PUNCHED]), pick(LOW));
            clutter(x + a * 24, z, 34, 40, h);
          } else low(x + a * 24, z, 42, 88, 2 + Math.floor(rand() * 2));
        }
      } else {
        // Houses with gardens at the edge.
        blocks.at(-1).kind = 1;
        for (const a of [-32, 0, 32]) {
          for (const b of [-34, -11, 12, 35]) {
            if (rand() < 0.12) {
              tree(x + a, z + b);
              continue;
            }
            const sx = between(10, 14);
            const sz = between(12, 16);
            const h = between(5.5, 8);
            const color = pick(LOW);
            box(x + a, z + b, sx, sz, 0, h, PUNCHED, color);
            roofs.push({ x: site.x + x + a, y: ground + h, z: site.z + z + b, sx: sx + 1.4, sz: sz + 1, h: sx * 0.38, color: pick(['#7a3b2e', '#5d4a3f', '#8a4a35', '#55595c']) });
            group.at(-1).y1 += sx * 0.25; // most of the roof
            boxes.at(-1).wall = h;
            if (rand() < 0.5) tree(x + a + 9, z + b + 9, between(5, 9));
          }
        }
      }
    }
  }
  // Trees down the middle of both avenues, in rows with gaps. Tanks and guns stand in the gaps.
  const posts = []; // { x, z, heading, long }
  for (let k = 0, s = 62; s < EDGE - 40; k++, s += 17) {
    const gap = k % 7 > 3;
    for (const q of [-s, s]) {
      for (const [x, z] of [[0, q], [q, 0]]) {
        if (!gap) tree(x, z, between(6, 9));
        else if (k % 7 === 5) posts.push({ x: site.x + x, z: site.z + z, heading: x ? Math.PI / 2 : 0, long: 26 });
      }
    }
  }

  if (places) {
    places.rest();
    // No trees inside the fallen tower and its rubble.
    const low = boxes.filter((b) => b.solid && b.y0 < ground + 10);
    const free = trees.filter(([x, , z]) => !low.some((b) => Math.abs(x - b.x) < b.sx / 2 + 3 && Math.abs(z - b.z) < b.sz / 2 + 3));
    trees.splice(0, trees.length, ...free);
  }

  // Hit boxes, one set per block.
  const sets = [];
  const rooftops = [];
  for (const g of groups) {
    if (!g.length) continue;
    const set = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], boxes: [] };
    for (const b of g) {
      const hit = { min: [b.x - b.sx / 2, b.y0, b.z - b.sz / 2], max: [b.x + b.sx / 2, b.y1, b.z + b.sz / 2], flat: !!b.flat };
      set.boxes.push(hit);
      if (hit.flat) rooftops.push(hit);
      for (let a = 0; a < 3; a++) {
        set.min[a] = Math.min(set.min[a], hit.min[a]);
        set.max[a] = Math.max(set.max[a], hit.max[a]);
      }
    }
    sets.push(set);
  }
  const plan = { site, ground, boxes, roofs, masts, lamps, trees, posts, blocks, sets, rooftops, tallest: 580, skyline: { x: site.x, z: site.z, r: CITY.r + 80, top: 440 } };
  if (places) {
    const at = ([x, y, z]) => new THREE.Vector3(site.x + x, ground + y, site.z + z);
    plan.bases = places.bases.map(({ heading, pad, gun }) => ({ heading, pad: at(pad), gun: at(gun) }));
  }
  plan.shade = castShadows(plan);
  return plan;
}

// The shadows, worked out once. Follow the sun's ray through a point down to street level: the
// picture holds, for every such ray, the height below which it is in shadow. So one look-up
// answers for the streets and for every wall.
function castShadows({ site, ground, boxes }) {
  const kx = SUN_DIR.x / SUN_DIR.y;
  const kz = SUN_DIR.z / SUN_DIR.y;
  const reach = 520;
  const x0 = site.x - CITY.r - Math.max(0, kx) * reach;
  const z0 = site.z - CITY.r - Math.max(0, kz) * reach;
  const size = CITY.r * 2 + Math.max(Math.abs(kx), Math.abs(kz)) * reach;
  const step = size / SHADE;
  const top = new Float32Array(SHADE * SHADE).fill(ground - 100);
  for (const b of boxes) {
    const lo = b.y0 - ground;
    const hi = b.y1 - ground;
    const ax = b.x - b.sx / 2;
    const bx = b.x + b.sx / 2;
    const az = b.z - b.sz / 2;
    const bz = b.z + b.sz / 2;
    const j0 = Math.max(0, Math.floor((az - Math.max(kz * lo, kz * hi) - z0) / step));
    const j1 = Math.min(SHADE - 1, Math.ceil((bz - Math.min(kz * lo, kz * hi) - z0) / step));
    for (let j = j0; j <= j1; j++) {
      const qz = z0 + (j + 0.5) * step;
      // Heights at which this row's rays are between the box's two z walls, then the same for x.
      const y0 = Math.max(lo, Math.min((az - qz) / kz, (bz - qz) / kz));
      const y1 = Math.min(hi, Math.max((az - qz) / kz, (bz - qz) / kz));
      if (y0 >= y1) continue;
      const i0 = Math.max(0, Math.ceil((ax - Math.max(kx * y0, kx * y1) - x0) / step - 0.5));
      const i1 = Math.min(SHADE - 1, Math.floor((bx - Math.min(kx * y0, kx * y1) - x0) / step - 0.5));
      for (let i = i0; i <= i1; i++) {
        const qx = x0 + (i + 0.5) * step;
        const out = Math.min(y1, Math.max((ax - qx) / kx, (bx - qx) / kx));
        if (out < Math.max(y0, Math.min((ax - qx) / kx, (bx - qx) / kx))) continue;
        const g = j * SHADE + i;
        if (ground + out > top[g]) top[g] = ground + out;
      }
    }
  }
  return {
    x0, z0, size, top,
    // Is this point in the sun? 0 or 1.
    sunAt(x, y, z) {
      const i = Math.floor((x - kx * (y - ground) - x0) / step);
      const j = Math.floor((z - kz * (y - ground) - z0) / step);
      return i < 0 || j < 0 || i >= SHADE || j >= SHADE || top[j * SHADE + i] < y + 2.5 ? 1 : 0;
    },
  };
}

const GLSL_COVER = /* glsl */ `
// How much of a pixel is covered by a stripe that fills the share w of every unit. Exact at any
// distance, so far windows turn into an even tone and never flicker.
float cover(float x, float w) {
  float f = max(fwidth(x), 1e-4);
  float a = x - 0.5 * f;
  float b = x + 0.5 * f;
  return clamp((floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / f, 0.0, 1.0);
}
float cHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float cNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

export function buildCity(scene, plan, { lightAt, time }) {
  const { site, ground, shade } = plan;
  const half = new Uint16Array(shade.top.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(shade.top[i] - ground);
  const shadeMap = new THREE.DataTexture(half, SHADE, SHADE, THREE.RedFormat, THREE.HalfFloatType);
  shadeMap.needsUpdate = true;
  const uniforms = { cityShade: { value: shadeMap }, cityTime: time };

  // Gives a built-in material the towers' shadows and, if wanted, its own surface.
  const dress = (material, key, { head = '', vertex = '', begin = '', pars = '', color = '', rough = '', metal = '', glow = '' } = {}) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `varying vec3 vCity;\n${head}\n${shader.vertexShader}`
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${begin}`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
vec4 cityAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
cityAt = instanceMatrix * cityAt;
#endif
vCity = (modelMatrix * cityAt).xyz;
${vertex}`);
      shader.fragmentShader = `varying vec3 vCity;
uniform sampler2D cityShade;
${GLSL_COVER}
${pars}
float citySun(vec3 p) {
  float up = p.y - ${ground.toFixed(3)};
  vec2 q = p.xz - ${`vec2(${(SUN_DIR.x / SUN_DIR.y).toFixed(5)}, ${(SUN_DIR.z / SUN_DIR.y).toFixed(5)})`} * up;
  vec2 t = (q - vec2(${shade.x0.toFixed(3)}, ${shade.z0.toFixed(3)})) * ${(SHADE / shade.size).toFixed(6)} - 0.5;
  ivec2 i = ivec2(floor(t));
  if (i.x < 0 || i.y < 0 || i.x > ${SHADE - 2} || i.y > ${SHADE - 2}) return 1.0;
  vec2 f = fract(t);
  float y = up + 2.5;
  vec4 lit = vec4(step(texelFetch(cityShade, i, 0).r, y), step(texelFetch(cityShade, i + ivec2(1, 0), 0).r, y),
    step(texelFetch(cityShade, i + ivec2(0, 1), 0).r, y), step(texelFetch(cityShade, i + ivec2(1, 1), 0).r, y));
  return mix(mix(lit.x, lit.y, f.x), mix(lit.z, lit.w, f.x), f.y);
}
${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float cityLit = citySun(vCity);
reflectedLight.directDiffuse *= cityLit;
reflectedLight.directSpecular *= cityLit;`);
    };
    material.customProgramCacheKey = () => 'city-' + key;
    return material;
  };

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const tint = new THREE.Color();
  const instances = (geometry, material, count) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
    mesh.count = count;
    scene.add(mesh);
    return mesh;
  };

  // Buildings. The windows are drawn by the shader, in metres, from the size of each box.
  const cube = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const style = new THREE.InstancedBufferAttribute(new Float32Array(plan.boxes.length * 4), 4);
  cube.setAttribute('aStyle', style);
  const walls = dress(new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 1.1 }), 'wall', {
    head: 'attribute vec4 aStyle;\nvarying vec4 vStyle;\nvarying vec3 vSpot;\nvarying vec3 vSize;\nvarying vec3 vFace;',
    vertex: `vStyle = aStyle;
vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vSpot = position * vSize;
vFace = normal;`,
    pars: 'varying vec4 vStyle;\nvarying vec3 vSpot;\nvarying vec3 vSize;\nvarying vec3 vFace;',
    color: `
float glass = 0.0;
float glowing = 0.0;
int kind = int(vStyle.x + 0.5);
bool lying = kind > 9; // a fallen tower, along z
if (lying) kind -= 10;
if (abs(vFace.y) > 0.5 && !lying) {
  // Roof: gravel with a paler edge.
  vec2 edge = 0.5 * vSize.xz - abs(vSpot.xz);
  float rim = 1.0 - smoothstep(0.7, 0.9 + fwidth(edge.x) + fwidth(edge.y), min(edge.x, edge.y));
  float grit = cNoise(vCity.xz * 0.22 + vStyle.y * 91.0);
  vec3 gravel = vec3(0.17, 0.165, 0.16) * (0.85 + 0.3 * grit);
  if (kind != ${PLAIN}) diffuseColor.rgb = mix(gravel, diffuseColor.rgb * 0.85, rim);
} else if (lying && abs(vFace.z) > 0.5) {
  diffuseColor.rgb *= 0.45; // where it broke
} else if (kind != ${PLAIN}) {
  bool side = abs(vFace.x) > 0.5;
  float wide = side ? vSize.z : vSize.x;
  float along = (side ? vSpot.z : vSpot.x) + 0.5 * wide;
  float up = vSpot.y + vStyle.z;
  float bay = kind == ${CURTAIN} ? 1.7 : kind == ${PUNCHED} ? 3.1 : kind == ${PIERS} ? 3.4 : 2.6;
  float U = along / wide * max(1.0, floor(wide / bay + 0.5));
  float V = up / (kind == ${PUNCHED} ? 3.3 : 3.9);
  if (lying) {
    U = (abs(vFace.y) > 0.5 ? vSpot.x : vSpot.y) / bay;
    V = (vSpot.z + 0.5 * vSize.z) / 3.9;
  }
  float spandrel = 0.0;
  if (kind == ${CURTAIN}) {
    glass = cover(U + 0.04, 0.92);
    spandrel = 1.0 - cover(V + 0.1, 0.8);
  } else if (kind == ${PUNCHED}) {
    glass = cover(U - 0.23, 0.54) * cover(V - 0.28, 0.52);
  } else if (kind == ${PIERS}) {
    glass = cover(U - 0.2, 0.6);
    spandrel = 1.0 - cover(V - 0.3, 0.68);
  } else {
    glass = cover(V - 0.32, 0.5) * cover(U + 0.04, 0.92);
  }
  // Every 14 floors or so a dark machine floor.
  float plant = cover(V / 14.0 + vStyle.y, 0.07) * step(60.0, vSize.y);
  float near = 1.0 - smoothstep(0.25, 0.7, max(fwidth(U), fwidth(V)));
  vec2 pane = vec2(floor(U), floor(V)) + floor(vStyle.y * 97.0);
  float dice = cHash(pane + (side ? 40.0 : 0.0));
  vec3 tone = vStyle.y < 0.3 ? vec3(0.26, 0.36, 0.44) : vStyle.y < 0.55 ? vec3(0.24, 0.38, 0.38) : vStyle.y < 0.75 ? vec3(0.40, 0.34, 0.27) : vec3(0.20, 0.23, 0.26);
  tone *= 1.0 + near * (dice - 0.5) * 0.45;
  // Some blinds are down, and a few rooms have a light on.
  tone = mix(tone, vec3(0.5, 0.48, 0.44), near * step(0.86, dice) * 0.55);
  glowing = glass * near * step(dice, 0.012);
  tone = mix(tone, tone * 0.55, spandrel);
  diffuseColor.rgb = mix(diffuseColor.rgb, tone * mix(vec3(1.0), diffuseColor.rgb * 1.6, kind == ${CURTAIN} ? 0.5 : 0.0), glass);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075), plant * 0.85);
  glass *= 1.0 - plant;
  // Less light reaches the bottom of the streets.
  diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 75.0, up);
}
diffuseColor.rgb *= vStyle.w;`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.14, glass);',
    metal: 'metalnessFactor = glass * 0.72;',
    glow: 'totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * glowing * 0.3;',
  });
  const towers = instances(cube, walls, plan.boxes.length);
  plan.boxes.forEach((b, i) => {
    towers.setMatrixAt(i, m.compose(p.set(b.x, b.y0, b.z), q.identity(), sc.set(b.sx, (b.wall ? ground + b.wall : b.y1) - b.y0, b.sz)));
    towers.setColorAt(i, tint.set(b.color));
    style.setXYZW(i, b.style, b.seed, b.base, 0.35 + 0.65 * lightAt(b.x, b.z));
  });
  towers.castShadow = towers.receiveShadow = true;

  // Gable roofs.
  const gable = new THREE.BufferGeometry();
  const [A, B, C, D, E, F] = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [0, 1, -0.5]];
  gable.setAttribute('position', new THREE.Float32BufferAttribute([A, B, C, E, D, F, B, E, F, B, F, C, D, A, C, D, C, F].flat(), 3));
  gable.computeVertexNormals();
  const tiles = instances(gable, dress(new THREE.MeshStandardMaterial({ roughness: 0.9 }), 'plain'), plan.roofs.length);
  plan.roofs.forEach((r, i) => {
    tiles.setMatrixAt(i, m.compose(p.set(r.x, r.y - 0.05, r.z), q.identity(), sc.set(r.sx, r.h, r.sz)));
    tiles.setColorAt(i, tint.set(r.color));
  });
  tiles.castShadow = true;

  const poles = instances(new THREE.CylinderGeometry(0.35, 1, 1, 8).translate(0, 0.5, 0), dress(new THREE.MeshStandardMaterial({ color: '#c9ccce', roughness: 0.5, metalness: 0.4 }), 'plain'), plan.masts.length);
  plan.masts.forEach((k, i) => poles.setMatrixAt(i, m.compose(p.set(k.x, k.y, k.z), q.identity(), sc.set(k.r, k.h, k.r))));
  const red = instances(new THREE.OctahedronGeometry(1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.12) }), plan.lamps.length);
  plan.lamps.forEach((l, i) => red.setMatrixAt(i, m.compose(p.set(...l), q.identity(), sc.set(1, 1, 1))));

  const treeGeo = coloredMerge([
    [new THREE.CylinderGeometry(0.03, 0.05, 0.4, 5).translate(0, 0.2, 0), '#4a3a2a'],
    [new THREE.IcosahedronGeometry(0.36, 1).scale(1, 0.95, 1).translate(0, 0.64, 0), '#ffffff'],
  ]);
  const grove = instances(treeGeo, dress(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), 'plain'), plan.trees.length);
  plan.trees.forEach(([x, y, z, h], i) => {
    grove.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i), sc.set(h, h, h)));
    const g = 0.8 + 0.4 * ((i * 0.618) % 1);
    grove.setColorAt(i, tint.setRGB(0.07 * g, 0.14 * g, 0.035 * g));
  });
  grove.castShadow = true;

  scene.add(streets(plan, dress, lightAt));
  traffic(plan, dress, instances);
  for (const mesh of [towers, tiles, poles, red, grove]) mesh.computeBoundingSphere();
}

// The ground: asphalt, lane lines, crossings, sidewalks, plazas, gardens and parks.
function streets({ site, ground, blocks }, dress, lightAt) {
  const kinds = new Uint8Array(100);
  const cell = (v) => (v < 0 ? 4 - (-v - FIRST) / PITCH : 5 + (v - FIRST) / PITCH);
  for (const b of blocks) kinds[cell(b.z) * 10 + cell(b.x)] = 80 + b.kind * 80;
  const kindMap = new THREE.DataTexture(kinds, 10, 10, THREE.RedFormat, THREE.UnsignedByteType);
  kindMap.unpackAlignment = 1;
  kindMap.needsUpdate = true;

  const geo = new THREE.PlaneGeometry(EDGE * 2, EDGE * 2, 40, 40).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  geo.setAttribute('aLight', new THREE.Float32BufferAttribute(Float32Array.from({ length: pos.count }, (_, i) => lightAt(site.x + pos.getX(i), site.z + pos.getZ(i))), 1));
  const material = new THREE.MeshStandardMaterial({ roughness: 0.93, envMapIntensity: 0.4, transparent: true, depthWrite: false });
  dress(material, 'street', {
    head: 'attribute float aLight;\nvarying float vLight;\nvarying vec2 vFlat;',
    vertex: 'vLight = aLight;\nvFlat = position.xz;',
    pars: /* glsl */ `varying float vLight;
varying vec2 vFlat;
uniform sampler2D cityKind;
// Distance to the middle of the nearest street that runs across this axis, and its half width.
vec2 road(float v) {
  float a = abs(v);
  float k = floor((a - ${CITY.avenue + CITY.block * 2 - PITCH / 2 + CITY.street}.0) / ${PITCH}.0 + 0.5);
  float mid = ${CITY.avenue + CITY.block * 2 + CITY.street}.0 + max(k, 0.0) * ${PITCH}.0;
  return a < abs(a - mid) ? vec2(a, ${CITY.avenue}.0) : vec2(abs(a - mid), ${CITY.street}.0);
}
float below(float x, float edge) { float f = fwidth(x) + 1e-3; return 1.0 - smoothstep(edge - f, edge + f, x); }
// White lines along one road. d: distance from its middle. s: along it. off: distance past the crossing.
float lines(float d, float hw, float s, float off) {
  float lane = hw - ${CITY.walk}.0;
  float edge = below(abs(d - lane + 0.8), 0.12);
  float dash = cover(s / 9.0, 0.4) * (hw > 30.0 ? below(abs(d - 18.0), 0.13) + below(abs(d - 27.0), 0.13) : below(abs(d - 8.0), 0.12));
  float middle = hw > 30.0 ? 0.0 : below(abs(d - 0.3), 0.11);
  float zebra = below(abs(off - 5.0), 2.0) * cover(d / 1.3, 0.5) * below(d, lane - 1.0);
  return clamp((edge + dash + middle) * step(9.0, off) + zebra, 0.0, 1.0);
}`,
    color: /* glsl */ `
vec2 rx = road(vFlat.x);
vec2 rz = road(vFlat.y);
float inX = below(rx.x, rx.y - ${CITY.walk}.0);
float inZ = below(rz.x, rz.y - ${CITY.walk}.0);
float walkX = below(rx.x, rx.y);
float walkZ = below(rz.x, rz.y);
float grain = 0.92 + 0.16 * cNoise(vFlat * 1.7);
float patchy = 0.82 + 0.36 * cNoise(vFlat / 19.0);
vec3 asphalt = vec3(0.092, 0.087, 0.080) * grain * patchy;
vec3 slab = vec3(0.32, 0.30, 0.265) * (0.92 + 0.08 * cover(vFlat.x / 2.5, 0.94) * cover(vFlat.y / 2.5, 0.94)) * grain;
vec2 where = vec2(vFlat.x < 0.0 ? 4.0 - floor((-vFlat.x - ${CITY.avenue}.0) / ${PITCH}.0) : 5.0 + floor((vFlat.x - ${CITY.avenue}.0) / ${PITCH}.0),
  vFlat.y < 0.0 ? 4.0 - floor((-vFlat.y - ${CITY.avenue}.0) / ${PITCH}.0) : 5.0 + floor((vFlat.y - ${CITY.avenue}.0) / ${PITCH}.0));
where = clamp(where, 0.0, 9.0);
float type = texelFetch(cityKind, ivec2(where), 0).r * 255.0 / 80.0;
vec3 grass = vec3(0.085, 0.125, 0.040) * (0.75 + 0.5 * cNoise(vFlat * 0.16) * grain);
vec2 middle = vFlat - (vec2(where) - 4.5) * ${PITCH}.0 - sign(vFlat) * ${(FIRST - PITCH / 2).toFixed(1)};
float path = max(below(min(abs(middle.x), abs(middle.y)), 2.2), below(abs(length(middle) - 14.0), 1.6));
vec3 lot = type > 2.5 ? mix(grass, vec3(0.34, 0.30, 0.23), path) : type > 1.5 ? grass : slab * 0.86;
if (type > 2.5) lot = mix(lot, vec3(0.03, 0.09, 0.11), below(length(middle), 11.0));
if (type < 0.5) lot = grass;
vec3 floorTone = mix(lot, slab, max(walkX, walkZ));
floorTone = mix(floorTone, asphalt, max(inX, inZ));
float cross = inX * inZ;
float white = lines(rx.x, rx.y, vFlat.y, rz.x - rz.y + ${CITY.walk}.0) * inX * (1.0 - inZ) + lines(rz.x, rz.y, vFlat.x, rx.x - rx.y + ${CITY.walk}.0) * inZ * (1.0 - inX);
floorTone = mix(floorTone, vec3(0.55), white * 0.8);
// A green strip down the middle of the avenues.
float strip = below(min(rx.y > 30.0 ? rx.x + (1.0 - step(14.0, rz.x - rz.y)) * 99.0 : 99.0, rz.y > 30.0 ? rz.x + (1.0 - step(14.0, rx.x - rx.y)) * 99.0 : 99.0), 4.0);
floorTone = mix(floorTone, grass, strip);
diffuseColor.rgb = floorTone * (0.45 + 0.55 * vLight);
float ragged = length(vFlat) + (cNoise(vFlat / 26.0) - 0.5) * 46.0;
diffuseColor.a = 1.0 - smoothstep(${EDGE - 34}.0, ${EDGE - 6}.0, ragged);
roughnessFactorCity = mix(0.95, 0.8, max(inX, inZ));`,
    rough: 'roughnessFactor = roughnessFactorCity;',
  });
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader) => {
    compile(shader);
    shader.uniforms.cityKind = { value: kindMap };
    shader.fragmentShader = 'float roughnessFactorCity = 0.9;\n' + shader.fragmentShader;
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(site.x, ground + 0.3, site.z);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1; // under flames, smoke and glass
  return mesh;
}

// Cars that drive along every street, moved by the graphics card.
function traffic({ site, ground, bases }, dress, instances) {
  const rand = mulberry32(77);
  const cars = [];
  const mids = [0];
  for (let k = 0; k < 4; k++) mids.push(CITY.avenue + CITY.block * 2 + CITY.street + PITCH * k, -(CITY.avenue + CITY.block * 2 + CITY.street + PITCH * k));
  for (const mid of mids) {
    const long = Math.sqrt(Math.max(0, (EDGE - 45) ** 2 - mid * mid));
    if (long < 80) continue;
    for (const lane of mid ? [4.3, 11.5] : [13.5, 22.5, 31]) {
      for (const way of [-1, 1]) {
        for (const across of [false, true]) {
          if (bases && across && !mid) continue; // the fallen tower lies there
          const speed = 9 + rand() * 7;
          for (let s = rand() * 50; s < long * 2; s += 22 + rand() * 75) cars.push({ mid, lane, way, across, long, s, speed });
        }
      }
    }
  }
  const body = coloredMerge([
    [new THREE.BoxGeometry(1.9, 0.75, 4.5).translate(0, 0.7, 0), '#ffffff'],
    [new THREE.BoxGeometry(1.65, 0.6, 2.3).translate(0, 1.32, 0.2), '#15191c'],
  ]);
  const run = new THREE.InstancedBufferAttribute(new Float32Array(cars.length * 3), 3);
  body.setAttribute('aRun', run);
  const material = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 }), 'car', {
    head: 'attribute vec3 aRun;\nuniform float cityTime;',
    begin: 'transformed.z -= mod(aRun.x + cityTime * aRun.y, 2.0 * aRun.z) - aRun.z;',
  });
  const mesh = instances(body, material, cars.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  const paints = ['#d8dadb', '#1c1e20', '#8d9295', '#b3261e', '#24456e', '#e9e6de', '#c9a227', '#5b5f63'];
  cars.forEach((c, i) => {
    // Forward is -z in a car. They keep to the right.
    const side = c.lane * c.way;
    p.set(c.across ? 0 : c.mid + side, 0, c.across ? c.mid + side : 0).add({ x: site.x, y: ground + 0.3, z: site.z });
    const turn = c.across ? (c.way > 0 ? -Math.PI / 2 : Math.PI / 2) : (c.way > 0 ? 0 : Math.PI);
    mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn), one));
    mesh.setColorAt(i, tint.set(paints[Math.floor(rand() * paints.length)]));
    run.setXYZ(i, c.s, c.speed, c.long);
  });
  mesh.frustumCulled = false; // the graphics card moves them
}
