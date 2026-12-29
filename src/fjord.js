// Draws the fjord between the land of giants and the mountains, and answers what a jet hits in it.
// src/fjord-shape.js says what stands where. The cliffs and everything in the water come from a grid
// (canyon-rock.js), the mountains beside them are a height field that reaches a little under it.
import * as THREE from 'three';
import { smoothstep, mulberry32, SUN_DIR } from './world.js';
import { FJORD, RIM } from './layout.js';
import { land, band, shore, hillAt, CUTS, BAND, INNER, ROCK_AREA } from './fjord-shape.js';
import { smoothLine } from './sdf.js';
import { build, shaded } from './canyon-rock.js';
import { lit, BUMP, DRY_GROUND, FOREST_FLOOR } from './lit.js';
import { addTrees, showTrees } from './forest.js';

const STEP = 20; // m between two points of the height field
const CHUNK = 40; // steps, one piece of it
const FAR_STEP = 4; // steps, far away
const FINE = 1100; // m, rock further away is drawn from its coarse surface
const LAND_FINE = 1500; // m
const f1 = (v) => v.toFixed(1);

// ---- The look ----

const material = () => lit(new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: 0.5 }), {
  name: 'fjord',
  vertexHead: 'attribute float aIce;\nvarying float vIce;',
  vertex: 'vIce = aIce;',
  head: /* glsl */ `${BUMP}
${DRY_GROUND}
${FOREST_FLOOR}
float solidNoise(vec3 p) {
  float i = floor(p.z), f = fract(p.z);
  return mix(wNoise(p.xy + i * 17.3), wNoise(p.xy + (i + 1.0) * 17.3), f * f * (3.0 - 2.0 * f));
}
varying float vIce;
float relief, icy, wetness;`,
  colors: /* glsl */ `{
  vec3 p = vFogWorld;
  float far = length(vViewPosition);
  vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float steep = 1.0 - clamp(up.y, 0.0, 1.0);
  float close = 1.0 - smoothstep(200.0, 760.0, far);
  float near = 1.0 - smoothstep(60.0, 260.0, far);
  float slow = wNoise(p.xz * 0.0045 + 7.0);
  float mid = wNoise(p.xz * 0.021 + 3.0);
  // Further away the smaller patterns are thinner than a pixel or two, so they turn into their average.
  float middle = 1.0 - smoothstep(1500.0, 3000.0, far);
  float grit = 0.5;
  if (far < 1400.0) grit = mix(wNoise(p.xz * 0.42) * 0.55 + (far < 300.0 ? wNoise(p.xz * 1.5) * 0.45 : 0.225), 0.5, smoothstep(700.0, 1400.0, far));
  // Along the wall, for nearly every way it runs.
  // In the south and in the north the water runs another way.
  float along = p.z * mix(1.0, 0.85, smoothstep(-1000.0, -200.0, p.z)) + (p.x - 12240.0) * mix(0.83, -0.6, smoothstep(-1000.0, -200.0, p.z)) + (wNoise(vec2(p.z * 0.03 + p.x * 0.02, p.y * 0.02)) - 0.5) * 12.0;
  relief = 0.0;
  icy = 0.0;
  wetness = 0.0;
  vec3 col;
  // How far north: green, then gray, then white.
  float cold = clamp((p.z + (slow - 0.5) * 1500.0 - 900.0) / 5200.0, 0.0, 1.0);

  if (vIce > 0.5) {
    // Old snow, pressed until it is blue.
    float flute = solidNoise(vec3(p.x * 0.11, p.y * 0.021, p.z * 0.11));
    float layer = solidNoise(vec3(p.x * 0.012, p.y * 0.2 + mid * 2.0, p.z * 0.012));
    float fine = 0.5, chip = 0.5;
    if (close > 0.0) fine = mix(0.5, solidNoise(vec3(p.x * 0.5, p.y * 0.26, p.z * 0.5)), close);
    if (near > 0.0) chip = mix(0.5, solidNoise(vec3(p.z * 1.4, p.y * 1.1, p.x * 1.4)), near);
    vec3 deep = mix(vec3(0.115, 0.34, 0.43), vec3(0.34, 0.56, 0.63), flute);
    vec3 side = mix(deep, vec3(0.66, 0.76, 0.80), smoothstep(0.34, 0.72, flute * 0.5 + layer * 0.3 + fine * 0.2));
    side = mix(side, vec3(0.30, 0.36, 0.37), smoothstep(0.7, 0.8, layer) * 0.45); // dust of old summers
    side = mix(side, vec3(0.10, 0.42, 0.47), smoothstep(16.0, 1.0, p.y + (fine - 0.5) * 6.0) * 0.75);
    col = mix(side, vec3(0.84, 0.88, 0.90) * (0.9 + 0.14 * grit), smoothstep(0.52, 0.3, steep + (fine - 0.5) * 0.2));
    relief = flute * 1.8 + fine * 0.5 + chip * 0.35;
    icy = 1.0;
    wetness = smoothstep(0.35, 0.6, steep);
  } else {
    float slab = wNoise(vec2(along * 0.034, p.y * 0.006));
    float crack = wNoise(vec2(along * 0.15, p.y * 0.02)) * 0.62 + 0.19;
    if (close > 0.0) crack += (wNoise(vec2(along * 0.45, p.y * 0.07)) - 0.5) * 0.38 * close;
    float ledge = wNoise(vec2(along * 0.01, p.y * 0.085 + slab * 2.0));
    float fine = 0.5;
    if (near > 0.0) fine = mix(0.5, wNoise(vec2(along * 1.1 + p.y * 0.4, p.y * 0.8 - along * 0.3)), near);
    // Slopes that are not cliffs: broken rock that looks the same from every side.
    float cliff = smoothstep(0.5, 0.72, steep);
    // Snow lies lower and lower. First in the hollows and on ledges, at the end even on the cliffs.
    float line = mix(900.0, -260.0, smoothstep(0.05, 0.95, cold));
    float snow = smoothstep(-90.0, 90.0, p.y - line + (mid - 0.5) * 240.0 + (grit - 0.5) * 60.0);
    float rough = 0.5, beds = 0.5;
    if (cliff < 1.0 || snow > 0.0) {
      rough = solidNoise(vec3(p.x * 0.05, p.y * 0.035, p.z * 0.05)) * 0.55 + 0.225;
      if (middle > 0.0) rough += (solidNoise(vec3(p.z * 0.14, p.y * 0.1, p.x * 0.14)) - 0.5) * 0.45 * middle;
      beds = wNoise(vec2((p.x * 0.8 + p.z * 0.62) * 0.011, (p.y + (p.x - p.z) * 0.1) * 0.12));
    }
    if (cliff < 1.0) {
      slab = mix(solidNoise(p * 0.018 + 7.0), slab, cliff);
      crack = mix(rough, crack, cliff);
      ledge = mix(beds, ledge, cliff);
    }
    float bare = smoothstep(mix(0.3, 0.2, cold), mix(0.52, 0.36, cold), steep + (crack - 0.5) * 0.2 + (mid - 0.5) * 0.1);
    vec3 rock = mix(vec3(0.125, 0.122, 0.118), vec3(0.345, 0.335, 0.315), slab * 0.55 + crack * 0.45);
    rock = mix(rock, vec3(0.30, 0.235, 0.185), smoothstep(0.55, 0.8, wNoise(vec2(along * 0.013 + 5.0, p.y * 0.012))) * 0.5 * (1.0 - cold)); // rusty faces
    rock = mix(rock, vec3(0.92, 1.0, 1.1) * dot(rock, vec3(0.3, 0.55, 0.15)), 0.25 + 0.6 * cold); // gray toward the ice
    rock *= 0.74 + 0.3 * ledge + 0.26 * fine;
    rock *= mix(0.42, 1.0, smoothstep(0.2, 0.46, crack));
    // Black where water runs, green where it is damp and mild.
    float run = smoothstep(0.55, 0.76, wNoise(vec2(along * 0.07 + 31.0, p.y * 0.0045)) * 0.75 + crack * 0.25);
    rock = mix(rock, vec3(0.045, 0.046, 0.047), run * 0.62 * (1.0 - cold * 0.6));
    float moss = smoothstep(0.5, 0.74, mid * 0.45 + ledge * 0.4 + (1.0 - steep) * 0.45 + (fine - 0.5) * 0.2) * (1.0 - smoothstep(0.1, 0.5, cold));
    rock = mix(rock, mix(vec3(0.045, 0.062, 0.02), vec3(0.135, 0.15, 0.05), fine), moss * 0.75);
    relief = (crack * 2.2 + slab * 1.6 + ledge * 0.8 + fine * 0.6) * bare;
    // The ground: meadow and moss in the south, stones and dead grass, then snow.
    vec3 soil = mix(mix(vec3(0.05, 0.075, 0.02), vec3(0.15, 0.165, 0.055), grit * 0.6 + mid * 0.4), mix(vec3(0.13, 0.12, 0.095), vec3(0.25, 0.235, 0.19), grit), smoothstep(0.12, 0.5, cold + (mid - 0.5) * 0.3 + smoothstep(420.0, 760.0, p.y) * 0.35));
    relief += (grit * 0.6 + mid) * (1.0 - bare);
    col = mix(soil, rock, bare);
    float hold = up.y + (rough - 0.5) * 0.7 + (beds - 0.5) * 0.22 + (fine - 0.5) * 0.2;
    snow *= smoothstep(0.62 - 0.1 * cold, 0.7 - 0.1 * cold, hold);
    // Frozen water hangs on the walls: narrow at first, whole curtains at the end.
    float curtain = smoothstep(0.62, 0.8, steep) * smoothstep(0.02, 0.2, vLight.y);
    if (curtain > 0.0) {
      float hang = wNoise(vec2(along * 0.052 + 13.0, p.y * 0.0035)) * 0.72 + wNoise(vec2(along * 0.19, p.y * 0.012)) * 0.28;
      curtain *= smoothstep(0.03, 0.09, hang - mix(0.96, 0.47, smoothstep(0.3, 1.0, cold)));
      float pipe = 0.5;
      if (curtain > 0.0 && far < 1400.0) pipe = mix(wNoise(vec2(along * 0.8, p.y * 0.035)), 0.5, smoothstep(700.0, 1400.0, far));
      col = mix(col, mix(vec3(0.19, 0.42, 0.50), vec3(0.72, 0.80, 0.83), smoothstep(0.25, 0.7, pipe * 0.6 + slab * 0.4)), curtain * 0.92);
      relief = mix(relief, pipe * 1.6 + crack, curtain);
    }
    // Frost on whatever the wind reaches.
    col = mix(col, vec3(0.62, 0.66, 0.69), 0.34 * smoothstep(0.35, 0.9, cold) * smoothstep(0.42, 0.66, crack * 0.5 + fine * 0.2 + ledge * 0.3) * (1.0 - curtain));
    col = mix(col, vec3(0.80, 0.84, 0.87) * (0.88 + 0.2 * grit), snow);
    relief = mix(relief, grit * 0.35 + mid * 0.5, snow);
    icy = curtain * 0.8;
    wetness = curtain;
    // The tide: weed and wet black rock, then a pale line.
    float sea = p.y + (fine - 0.5) * 3.0 + (crack - 0.5) * 3.0;
    col = mix(col, vec3(0.20, 0.195, 0.175), smoothstep(13.0, 8.0, sea) * 0.5 * (1.0 - snow));
    col = mix(col, mix(vec3(0.022, 0.026, 0.018), vec3(0.05, 0.058, 0.055), cold), smoothstep(7.5, 4.0, sea) * 0.92);
    wetness = max(wetness, smoothstep(7.0, 3.0, sea) * 0.8);

    // At the southern end it is still the giants' valley.
    float valley = 1.0 - smoothstep(-2780.0, -1900.0, p.z + (mid - 0.5) * 300.0 * smoothstep(-2800.0, -2600.0, p.z));
    if (valley > 0.0) {
      float lump;
      vec3 g = forestFloor(p, grit, lump);
      float wild = wNoise(p.xz * 0.03) * 0.5 + wNoise(p.xz * 0.11) * 0.5;
      g = mix(g, mix(vec3(0.03, 0.05, 0.018), vec3(0.085, 0.11, 0.04), wild), smoothstep(90.0, 240.0, p.y) * 0.8);
      float stone = smoothstep(0.24, 0.42, steep + (wild - 0.5) * 0.2);
      float layer = wNoise(vec2((p.x + p.z) * 0.02, p.y * 0.12)) * 0.6 + wNoise(vec2((p.x - p.z) * 0.09, p.y * 0.3)) * 0.4;
      g = mix(g, mix(vec3(0.13, 0.105, 0.085), vec3(0.33, 0.25, 0.17), layer), stone);
      col = mix(col, g, valley);
    }
    // Far from the water it is the plateau, the same ground as round the canyon.
    float edge = min(min(p.x - ${f1(FJORD.x0)}, ${f1(FJORD.x1)} - p.x), ${f1(FJORD.z1)} - p.z);
    float flatland = 1.0 - smoothstep(20.0, 640.0, edge + (mid - 0.5) * 260.0);
    if (p.z < -1900.0) flatland = max(flatland, valley);
    flatland *= smoothstep(430.0, 500.0, p.y + (mid - 0.5) * 60.0) * (1.0 - smoothstep(0.3, 0.55, steep));
    if (flatland > 0.0) {
      float wide = wFbm(p.xz * 0.017 + 40.0);
      float bush;
      vec3 dry = dryGround(vec3(0.52, 0.375, 0.215), p, wide, bush);
      dry = mix(dry, vec3(0.105, 0.115, 0.055), bush * 0.72) * (0.84 + 0.32 * grit);
      col = mix(col, dry, flatland);
      relief = mix(relief, grit * 0.5 + bush * 1.3, flatland);
      icy *= 1.0 - flatland;
    }
  }
  diffuseColor.rgb = col;
}`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.3, wetness);',
  normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(160.0, 900.0, length(vViewPosition))), -vViewPosition);',
  // In the dark inside of the ice the light comes through the ice itself.
  after: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.30, 0.38) * icy * (1.0 - vLight.y) * 0.8;',
});

// ---- The mountains beside the water ----

class Heights {
  constructor() {
    const nx = this.nx = (FJORD.x1 - FJORD.x0) / STEP;
    const nz = this.nz = (FJORD.z1 - FJORD.z0) / STEP;
    const w = nx + 1;
    this.h = new Float32Array(w * (nz + 1));
    this.b = new Float32Array(w * (nz + 1)); // m outside the rim
    const put = (i, j) => {
      const x = FJORD.x0 + i * STEP;
      const z = FJORD.z0 + j * STEP;
      const u = shore(x, z);
      this.h[j * w + i] = land(x, z, u);
      this.b[j * w + i] = band(x, z, u);
    };
    for (let j = 0; j <= nz; j += 2) for (let i = 0; i <= nx; i += 2) put(i, j);
    // Far from the water and from the giants' slopes half of the points do.
    const calm = (o) => this.b[o] > 700;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        if (i % 2 === 0 && j % 2 === 0) continue;
        const [i0, i1, j0, j1] = [i - (i % 2), i + (i % 2), j - (j % 2), j + (j % 2)];
        const four = [j0 * w + i0, j0 * w + i1, j1 * w + i0, j1 * w + i1];
        if (i === 0 || i === nx || j <= 20 || j === nz || !four.every(calm)) put(i, j);
        else for (const a of [this.h, this.b]) a[j * w + i] = four.reduce((sum, o) => sum + a[o], 0) / 4;
      }
    }
  }

  spot(x, z) {
    const u = Math.min(this.nx - 1e-4, Math.max(0, (x - FJORD.x0) / STEP));
    const v = Math.min(this.nz - 1e-4, Math.max(0, (z - FJORD.z0) / STEP));
    const [i, j] = [Math.floor(u), Math.floor(v)];
    return [j * (this.nx + 1) + i, u - i, v - j];
  }

  // On the drawn triangles.
  at(x, z) {
    const [o, u, v] = this.spot(x, z);
    const w = this.nx + 1;
    const [a, b, c, d] = [this.h[o], this.h[o + 1], this.h[o + w], this.h[o + w + 1]];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  band(x, z) {
    const [o, u, v] = this.spot(x, z);
    const w = this.nx + 1;
    const { b } = this;
    return (b[o] * (1 - u) + b[o + 1] * u) * (1 - v) + (b[o + w] * (1 - u) + b[o + w + 1] * u) * v;
  }
}

function addLand(scene, high, mat) {
  const w = high.nx + 1;
  const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  const [sx, sz, up] = [SUN_DIR.x / flat, SUN_DIR.z / flat, SUN_DIR.y / flat];
  const n = new THREE.Vector3();
  const get = (i, j) => high.h[Math.min(high.nz, Math.max(0, j)) * w + Math.min(high.nx, Math.max(0, i))];
  // Light from the sky, worked out as Rock.light in canyon-rock.js does, but only every few steps.
  const SKY = 4;
  const rays = [[0, 1, 0], ...[0, 1, 2, 3, 4, 5].map((k) => [Math.cos((k * Math.PI) / 3) * 0.8, 0.6, Math.sin((k * Math.PI) / 3) * 0.8])];
  const sky = [];
  const skyAt = (i, j) => {
    const key = j * w + i;
    if (sky[key] !== undefined) return sky[key];
    const [x, z] = [FJORD.x0 + i * STEP, FJORD.z0 + j * STEP];
    const h = get(i, j) + 5;
    let sum = 0;
    for (const [dx, dy, dz] of rays) {
      let open = 1;
      for (let t = 16; open > 0 && t < 520;) {
        const d = (h + dy * t - hillAt(x + dx * t, z + dz * t)) * 0.6;
        open = Math.min(open, smoothstep(-0.05, 0.35, d / t));
        t += Math.max(14, d);
      }
      sum += open / 4.6;
    }
    // The land next door has none of this.
    const edge = Math.min(FJORD.x1 - x, FJORD.z1 - z, z - FJORD.z0, x - FJORD.x0);
    return sky[key] = 1 + (Math.min(1, sum) - 1) * smoothstep(0, 600, edge);
  };
  const skyNear = (i, j) => {
    const [a, b] = [Math.min(high.nx - SKY, Math.floor(i / SKY) * SKY), Math.min(high.nz - SKY, Math.floor(j / SKY) * SKY)];
    const [u, v] = [(i - a) / SKY, (j - b) / SKY];
    return (skyAt(a, b) * (1 - u) + skyAt(a + SKY, b) * u) * (1 - v) + (skyAt(a, b + SKY) * (1 - u) + skyAt(a + SKY, b + SKY) * u) * v;
  };
  const light = new Map();
  const lightAt = (i, j) => {
    const key = j * w + i;
    if (light.has(key)) return light.get(key);
    n.set(get(i - 1, j) - get(i + 1, j), 2 * STEP, get(i, j - 1) - get(i, j + 1)).normalize();
    let sun = smoothstep(-0.02, 0.1, n.dot(SUN_DIR));
    const [x, z, h] = [FJORD.x0 + i * STEP, FJORD.z0 + j * STEP, get(i, j)];
    for (let t = 60; sun > 0 && t < 2000 && h + up * t < 1700; t += 40 + t * 0.12) sun = Math.min(sun, smoothstep(-0.02, 0.09, ((h + 6 + up * t - hillAt(x + sx * t, z + sz * t)) * 0.52) / t + 0.01));
    const out = [n.x, n.y, n.z, sun, skyNear(i, j) * (0.7 + 0.3 * n.y)];
    light.set(key, out);
    return out;
  };
  const pieces = [];
  const make = (i0, j0, step) => {
    const [i1, j1] = [Math.min(high.nx, i0 + CHUNK), Math.min(high.nz, j0 + CHUNK)];
    const pos = [];
    const nor = [];
    const lights = [];
    const index = [];
    const ids = new Map();
    const corner = (i, j, drop = 0) => {
      const key = (j * w + i) * 2 + (drop ? 1 : 0);
      if (ids.has(key)) return ids.get(key);
      const o = j * w + i;
      const l = lightAt(i, j);
      // A little under the rock's own surface where both are drawn.
      const sink = high.b[o] < BAND + 12 && j > 0 && i > 0 ? (step > 1 ? 5 : 2.5) : 0;
      ids.set(key, pos.length / 3);
      pos.push(FJORD.x0 + i * STEP, high.h[o] - sink - drop, FJORD.z0 + j * STEP);
      nor.push(l[0], l[1], l[2]);
      lights.push(l[3], l[4]);
      return pos.length / 3 - 1;
    };
    const open = (i, j) => high.b[j * w + i] > INNER || j <= 2;
    const put = (i, j, size) => {
      const [a, b] = [Math.min(i1, i + size), Math.min(j1, j + size)];
      if (!(open(i, j) && open(a, j) && open(i, b) && open(a, b))) {
        // At the rim smaller squares, or a gap opens to the rock.
        if (size > 2) for (const [di, dj] of [[0, 0], [2, 0], [0, 2], [2, 2]]) if (i + di < i1 && j + dj < j1) put(i + di, j + dj, 2);
        return;
      }
      const [p, q, r, s] = [corner(i, j), corner(a, j), corner(i, b), corner(a, b)];
      index.push(p, r, q, q, r, s);
      if (step === 1) return;
      // A skirt, so no gap opens beside a finer piece.
      for (const [edge, m, k] of [[i === i0, [i, b], [i, j]], [a === i1, [a, j], [a, b]], [j === j0, [i, j], [a, j]], [b === j1, [a, b], [i, b]]]) {
        if (!edge) continue;
        const [c, d, e, f] = [corner(...m), corner(...k), corner(...m, 45), corner(...k, 45)];
        index.push(c, e, d, d, e, f, c, d, e, d, f, e);
      }
    };
    for (let j = j0; j < j1; j += step) for (let i = i0; i < i1; i += step) put(i, j, step);
    if (!index.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(lights, 2));
    g.setAttribute('aIce', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1));
    g.setIndex(index);
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = step === 1;
    scene.add(mesh);
    return mesh;
  };
  for (let j = 0; j < high.nz; j += CHUNK) {
    for (let i = 0; i < high.nx; i += CHUNK) {
      const fine = make(i, j, 1);
      if (!fine) continue;
      const coarse = make(i, j, FAR_STEP);
      const box = fine.geometry.boundingBox.clone();
      if (coarse) box.union(coarse.geometry.boundingBox);
      pieces.push({ box, fine, coarse });
    }
  }
  return pieces;
}

function addCliffs(scene, parts, mat) {
  const pieces = new Map();
  for (const part of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    const { normal } = part;
    for (let i = 0; i < normal.length; i += 3) if (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) < 0.3) normal.set([0, 1, 0], i); // or the picture gets black squares
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setAttribute('aIce', new THREE.BufferAttribute(part.extra, 1));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = part.step === 1;
    scene.add(mesh);
    const key = `${part.bx},${part.bz}`;
    if (!pieces.has(key)) pieces.set(key, { box: new THREE.Box3() });
    pieces.get(key).box.union(g.boundingBox);
    pieces.get(key)[part.step === 1 ? 'fine' : 'coarse'] = mesh;
  }
  return [...pieces.values()];
}

// ---- Water ----

function addSea(scene, rock, high, lamp, material) {
  const pos = [];
  const light = [];
  const depth = [];
  const index = [];
  const ids = new Map();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3(0, 1, 0);
  const corner = (x, z) => {
    const key = x * 1e5 + z;
    if (ids.has(key)) return ids.get(key);
    ids.set(key, depth.length);
    pos.push(x, 0, z);
    // At the border as light and as deep as the giants' lake.
    const far = smoothstep(FJORD.z0, FJORD.z0 + 900, z);
    const l = lamp.light(p.set(x, 1, z), n);
    light.push(1 + (l[0] - 1) * far, 1 + (l[1] - 1) * far);
    depth.push(Math.max(0, z < FJORD.z0 + 60 ? -high.at(x, z) : rock.at(x, 0, z)));
    return depth.length - 1;
  };
  const wet = (x, z) => rock.at(Math.max(ROCK_AREA.x0 + 1, x), 0, z) > -14;
  for (let x = FJORD.x0; x < ROCK_AREA.x1 - STEP; x += STEP) {
    for (let z = FJORD.z0; z < ROCK_AREA.z1 - STEP; z += STEP) {
      if (!(wet(x, z) || wet(x + STEP, z) || wet(x, z + STEP) || wet(x + STEP, z + STEP))) continue;
      const [a, b, c, d] = [corner(x, z), corner(x + STEP, z), corner(x, z + STEP), corner(x + STEP, z + STEP)];
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => Number(i % 3 === 1)), 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Water over the rim, falling from step to step. at: which place on a cut, side: over its left or
// right wall. Two come out of the hanging valley.
const FALLS = [
  { cut: 'main', at: 0.105, side: 1, wide: 15 }, { cut: 'main', at: 0.27, side: -1, wide: 20 }, { cut: 'main', at: 0.4, side: 1, wide: 14 }, { cut: 'main', at: 0.455, side: 1, wide: 11 },
  { x: 12840, z: 2830, dx: -0.6, dz: -0.8, wide: 17, top: 280 }, { x: 12270, z: 5203, dx: -0.74, dz: 0.67, wide: 15, top: 248 },
];
function addFalls(scene, rock, lamp, time) {
  const pos = [];
  const run = [];
  const light = [];
  const index = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const across = 8;
  for (const f of FALLS) {
    let { x, z, dx, dz, top } = f;
    if (f.cut) {
      const line = smoothLine(CUTS[f.cut].at, 60);
      const i = Math.round(f.at * (line.length - 2));
      const [a, b] = [line[i], line[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      [dx, dz] = [((b[1] - a[1]) / l) * f.side, (-(b[0] - a[0]) / l) * f.side]; // toward the water
      const out = a[2] + CUTS[f.cut].rim + 30;
      [x, z] = [a[0] - dx * out, a[1] - dz * out];
      top = rock.under(x, 930, z);
    }
    let last = Infinity;
    let length = 0;
    let rows = 0;
    const from = pos.length / 3;
    for (let s = 0; s < 420; s += 2.5) {
      const [cx, cz] = [x + dx * s, z + dz * s];
      let ground = -Infinity;
      for (const o of [-0.7, 0, 0.7]) ground = Math.max(ground, rock.under(cx - dz * f.wide * o, top + 20, cz + dx * f.wide * o));
      if (last === Infinity) {
        if (ground > top - 16) continue;
        last = top - 8;
      }
      const y = Math.max(0.5, Math.min(last, ground + 1.8));
      length += Math.hypot(2.5, last - y);
      last = y;
      const l = lamp.light(p.set(cx, y + 3, cz), n.set(dx * 0.8, 0.6, dz * 0.8));
      const wide = f.wide * (1 + 0.6 * (1 - y / top));
      for (let i = 0; i <= across; i++) {
        const u = (i / across) * 2 - 1;
        pos.push(cx - dz * u * wide, y + (1 - u * u) * 2.2 - 1.4, cz + dx * u * wide);
        run.push(u, length);
        light.push(...l);
      }
      if (rows++) for (let i = 0; i < across; i++) {
        const b = from + (rows - 1) * (across + 1) + i;
        const a = b - across - 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
      if (y <= 0.5) break;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const normal = g.attributes.normal.array;
  for (let i = 0; i < normal.length; i += 3) if (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) < 0.3) normal.set([0, 1, 0], i);
  const mesh = new THREE.Mesh(g, lit(new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true, side: THREE.DoubleSide, depthWrite: false }), {
    name: 'fjord fall',
    uniforms: { uTime: time },
    vertexHead: 'attribute vec2 aRun;\nvarying vec2 vRun;',
    vertex: 'vRun = aRun;',
    head: 'uniform float uTime;\nvarying vec2 vRun;',
    colors: /* glsl */ `{
  float s = vRun.y - uTime * 36.0;
  float veil = wNoise(vec2(vRun.x * 5.0, s * 0.03)) * 0.5 + wNoise(vec2(vRun.x * 17.0, s * 0.065)) * 0.32 + wNoise(vec2(vRun.x * 40.0, s * 0.18)) * 0.18;
  float side = 1.0 - smoothstep(0.45, 1.0, abs(vRun.x) + (veil - 0.5) * 0.9);
  diffuseColor.rgb = mix(vec3(0.46, 0.55, 0.57), vec3(0.92, 0.95, 0.96), smoothstep(0.3, 0.65, veil));
  diffuseColor.a = side * smoothstep(0.16, 0.54, veil + 0.08) * smoothstep(1.0, 20.0, vRun.y + veil * 8.0 - 4.0);
}`,
  }));
  scene.add(mesh);
  return mesh;
}

// Flat square plates of ice on the water. Lower than any jet flies, so they are not solid.
function addFloes(scene, rock, lamp) {
  const rand = mulberry32(640);
  const line = smoothLine(CUTS.main.at, 60).filter((p) => p[1] > 3000 && p[0] > 9700);
  const list = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3(0, 1, 0);
  for (let tries = 0; tries < 4000 && list.length < 620; tries++) {
    const spot = line[Math.floor(rand() * line.length)];
    const a = rand() * 6.28;
    const r = Math.sqrt(rand()) * spot[2];
    const [x, z] = [spot[0] + Math.cos(a) * r, spot[1] + Math.sin(a) * r];
    const size = 3 + 15 * rand() ** 3;
    if (rand() > smoothstep(2900, 6400, z + (9600 < x && x < 10900 ? 2600 : 0)) || rock.at(x, 1, z) < size + 2) continue;
    if (list.some((o) => Math.hypot(o.x - x, o.z - z) < (o.size + size) * 0.95)) continue;
    list.push({ x, z, size, turn: rand() * 6.28, wide: 0.6 + 0.4 * rand(), sun: lamp.light(p.set(x, 3, z), n)[0] });
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 1, 2), lit(new THREE.MeshLambertMaterial(), { name: 'floe', bare: true, colors: 'diffuseColor.rgb *= 0.86 + 0.2 * wNoise(vFogWorld.xz * 0.5);' }), list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const tint = new THREE.Color();
  list.forEach((f, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, f.turn);
    mesh.setMatrixAt(i, m.compose(p.set(f.x, 0.3, f.z), q, s.set(f.size, 1.3 + f.size * 0.08, f.size * f.wide)));
    const l = 0.55 + 0.35 * f.sun;
    mesh.setColorAt(i, tint.setRGB(l * 0.92, l, l * 1.06));
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

// Pines on the ledges and slopes, fewer and smaller toward the ice.
function pines(rock, high, lamp) {
  const rand = mulberry32(319);
  const list = [];
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  let group = [0, 0];
  for (let tries = 0; tries < 60000 && list.length < 2400; tries++) {
    if (tries % 16 === 0) group = [FJORD.x0 + 2100 + rand() * 2400, FJORD.z0 + 10 + rand() ** 1.3 * 6200];
    const [a, r] = [rand() * 6.28, 150 * rand()];
    const [x, z] = [group[0] + Math.cos(a) * r, group[1] + Math.sin(a) * r];
    if (z < FJORD.z0 + 8 || x > FJORD.x1 - 10) continue;
    const b = high.band(x, z);
    if (b > 420) continue;
    const y = b < BAND && rock.has(x, z) ? rock.under(x, 930, z) : high.at(x, z);
    const north = smoothstep(200, 3600, z);
    if (y < 7 || y > 640 - 330 * north || rand() < north * 0.8) continue;
    if (b < BAND && rock.has(x, z)) rock.normal(x, y, z, n);
    else n.set(high.at(x - 12, z) - high.at(x + 12, z), 24, high.at(x, z - 12) - high.at(x, z + 12)).normalize();
    if (n.y < 0.76 || list.some((t) => Math.abs(t.x - x) < 15 && Math.abs(t.z - z) < 15)) continue;
    const size = (0.05 + 0.1 * rand() ** 1.6) * (1 - 0.45 * north);
    const sun = lamp.light(p.set(x, y + 14, z), n.set(0, 1, 0))[0];
    list.push({ x, y: y - 1.5 - 5 * size, z, size, turn: rand() * 6.28, tone: 0.55 * rand() - 0.95 * (1 - sun), small: true, wide: 0.95 });
  }
  return list;
}

// ---- What can be seen from where ----

// The fjord bends, so below the rim only the stretch before and behind you is in sight. Which
// stretches see each other is worked out once: a straight line between them that stays in the air.
function sights() {
  const line = smoothLine(CUTS.main.at, 300);
  const inside = (x, z) => shore(x, z) < CUTS.main.rim + 40;
  const spots = line.slice(0, -1).map((a, i) => {
    const b = line[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ox, oz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return [-1, -0.5, 0, 0.5, 1].map((s) => [a[0] + ox * s * (a[2] + 190), a[1] + oz * s * (a[2] + 190)]);
  });
  const see = spots.map((a, i) => spots.map((b, j) => {
    if (Math.abs(i - j) < 4) return true;
    return a.some(([ax, az]) => b.some(([bx, bz]) => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 90);
      for (let k = 1; k < n; k++) if (!inside(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
      return true;
    }));
  }));
  const at = (x, z) => {
    let best = Infinity;
    let k = 0;
    line.forEach((p, i) => {
      const d = Math.hypot(p[0] - x, p[1] - z);
      if (i < line.length - 1 && d < best) {
        best = d;
        k = i;
      }
    });
    return k;
  };
  return { see, at, line };
}

export async function create({ scene, water, time, forest }) {
  const { rock, parts } = await build('fjord');
  const lamp = shaded(rock, (x, y, z) => (y - hillAt(x, z)) * 0.7);
  const high = new Heights();
  const mat = material();
  const cliffs = addCliffs(scene, parts, mat);
  const hills = addLand(scene, high, mat);
  const sea = addSea(scene, rock, high, lamp, water);
  const falls = addFalls(scene, rock, lamp, time);
  const floes = addFloes(scene, rock, lamp);
  const wood = forest?.needles !== undefined ? addTrees(scene, forest.needles, pines(rock, high, lamp)) : [];
  const { see, at } = sights();
  for (const c of cliffs) {
    // All the stretches a piece belongs to.
    const { min, max } = c.box;
    c.at = [...new Set([0, 0.5, 1].flatMap((a) => [0, 0.5, 1].map((b) => at(min.x + (max.x - min.x) * a, min.z + (max.z - min.z) * b))))];
  }
  let lush = true;

  const own = (x, z) => x >= FJORD.x0 && x < FJORD.x1 && z >= FJORD.z0 && z < FJORD.z1;
  const cut = (x, z) => rock.has(x, z) && high.band(x, z) < BAND;
  const _p = new THREE.Vector3();
  const _box = new THREE.Box3(new THREE.Vector3(FJORD.x0, 0, FJORD.z0), new THREE.Vector3(FJORD.x1, 950, FJORD.z1));
  const all = () => true;
  return {
    area: FJORD,
    start: { position: new THREE.Vector3(13190, 150, -3950), heading: Math.PI + 0.2 },
    rock,
    distance(x, y, z) {
      if (!own(x, z)) return Infinity;
      if (cut(x, z)) return rock.at(x, y, z);
      const over = y - high.at(x, z);
      return over < -24 && rock.has(x, z) ? rock.at(x, y, z) : over * 0.8;
    },
    ground(x, z, y) {
      if (!own(x, z)) return -Infinity;
      const h = high.at(x, z);
      if (cut(x, z)) return rock.under(x, Math.min(y, ROCK_AREA.y1 - 1), z);
      return y < h - 24 && rock.has(x, z) && rock.at(x, y, z) > 0 ? rock.under(x, y, z) : h;
    },
    light(x, y, z) {
      if (!own(x, z)) return null;
      return y < ROCK_AREA.y1 && rock.has(x, z) ? lamp.light(_p.set(x, y, z), SUN_DIR) : [1, 1];
    },
    setDetail(value) {
      lush = value;
    },
    update(camera) {
      const p = camera.position;
      const away = _box.distanceToPoint(p);
      // Below the rim you see this place only from its own water, and from the giants' corner.
      const low = p.y < RIM - 40;
      const here = !low || away < 1500 || (p.x > 12000 && p.z < FJORD.z0 && p.z > -5600);
      const inside = low && p.y < 430 && own(p.x, p.z) && high.band(p.x, p.z) < 0 && shore(p.x, p.z) < CUTS.main.rim - 40;
      const from = inside ? see[at(p.x, p.z)] : null;
      const seen = from ? (c) => c.at.some((k) => from[k]) : all;
      for (const c of cliffs) {
        const show = here && seen(c);
        const near = show && c.box.distanceToPoint(p) < FINE;
        if (c.fine) c.fine.visible = near || (show && !c.coarse);
        if (c.coarse) c.coarse.visible = show && !(near && c.fine);
      }
      for (const c of hills) {
        // From the water only the tops that look over the rim can be seen.
        const show = here && !(inside && c.box.distanceToPoint(p) > 2600);
        const near = show && c.box.distanceToPoint(p) < LAND_FINE;
        c.fine.visible = near || (show && !c.coarse);
        if (c.coarse) c.coarse.visible = show && !near;
      }
      sea.visible = here && away < 7000;
      falls.visible = here && away < 3000;
      floes.visible = lush && here && p.distanceTo(floes.boundingSphere.center) < floes.boundingSphere.radius + 1600;
      if (wood.length) showTrees(wood, p, () => here && away < 1500, 400);
    },
  };
}
