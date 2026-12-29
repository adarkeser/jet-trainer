// Draws the wild mountains and answers hits. src/mountains-shape.js has their shape.
import * as THREE from 'three';
import { mulberry32, fbm, smoothstep, coloredMerge, SUN_DIR } from './world.js';
import { NOISE, lit, BUMP, LAYERS, DRY_GROUND } from './lit.js';
import { build } from './canyon-rock.js';
import { MOUNTAINS, FJORD, RIM } from './layout.js';
import { near, smoothLine } from './sdf.js';
import { addFalls } from './canyon.js';
import { ROCK_AREA, VALLEYS, LAKES, FIRST, FRONT, land } from './mountains-shape.js';

const REACH = { 1: 950, 2: 4200, 4: Infinity }; // m, up to where each surface is drawn

function rockMaterial() {
  return lit(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: 0.6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), {
    name: 'mountain',
    shadow: 'vec3(0.17, 0.2, 0.26)',
    // slow and wide are wider than the triangles, so the corners are enough for them.
    vertexHead: `attribute float aIce;\nvarying float vIce;\nvarying vec2 vWide;\n${NOISE}`,
    vertex: 'vIce = aIce;\nvWide = vec2(wFbm(position.xz * 0.0031), wNoise(position.xz * 0.017 + 40.0));',
    head: /* glsl */ `${BUMP}
${LAYERS}
${DRY_GROUND}
varying float vIce;
varying vec2 vWide;
float solidNoise(vec3 p) {
  float i = floor(p.z), f = fract(p.z);
  return mix(wNoise(p.xy + i * 17.3), wNoise(p.xy + (i + 1.0) * 17.3), f * f * (3.0 - 2.0 * f));
}
float relief, wet, deep;`,
    colors: /* glsl */ `{
  vec3 p = vFogWorld;
  vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float far = length(vViewPosition);
  float close = 1.0 - smoothstep(260.0, 1100.0, far);
  float near = 1.0 - smoothstep(70.0, 320.0, far);
  // Further away the 6 m patterns are thinner than two pixels, so they turn into their average.
  float middle = 1.0 - smoothstep(1700.0, 3200.0, far);
  float ice = smoothstep(0.35, 0.65, vIce);
  float slow = vWide.x, wide = vWide.y;
  float along = p.x * 0.8 + p.z * 0.62 + (wNoise(vec2(p.z * 0.012 - p.x * 0.01, p.y * 0.011)) - 0.5) * 40.0;
  // The beds lie at a slant, and every massif has its own.
  float h = p.y + along * 0.16 + (slow - 0.5) * 160.0;
  float bed = 0.5, crack = 0.5;
  if (ice < 1.0) {
    bed = wNoise(vec2(along * 0.004, h * 0.052)) * 0.55 + 0.225;
    crack = wNoise(vec2(along * 0.055, p.y * 0.012)) * 0.55 + 0.225;
    if (middle > 0.0) {
      bed += (wNoise(vec2(along * 0.011 + 9.0, h * 0.17)) - 0.5) * 0.45 * middle;
      crack += (wNoise(vec2(along * 0.16 + p.y * 0.03, p.y * 0.03)) - 0.5) * 0.45 * middle;
    }
  }
  // These look the same from every side, so no face is smeared.
  float mid = solidNoise(vec3(p.x * 0.062, h * 0.03, p.z * 0.062)) * 0.55 + 0.225;
  if (middle > 0.0) mid += (solidNoise(vec3(p.z * 0.15, h * 0.11, p.x * 0.15)) - 0.5) * 0.45 * middle;
  float fine = 0.5, chips = 0.5;
  if (close > 0.0) fine = mix(0.5, solidNoise(vec3(p.x * 0.36, h * 0.085, p.z * 0.36)), close);
  if (near > 0.0) chips = mix(0.5, solidNoise(vec3(p.z * 0.95, h * 0.36, p.x * 0.95)), near);
  float steep = 1.0 - clamp(up.y, 0.0, 1.0);

  vec3 rock = mix(vec3(0.105, 0.108, 0.12), vec3(0.33, 0.315, 0.3), smoothstep(0.22, 0.78, bed * 0.62 + crack * 0.38));
  rock = mix(rock, vec3(0.31, 0.225, 0.15), 0.55 * smoothstep(0.55, 0.75, wNoise(vec2(along * 0.0035 + 3.0, h * 0.012)))); // rusty beds
  rock *= 0.42 + 0.36 * smoothstep(0.15, 0.6, crack) + 0.5 * mid + 0.26 * fine + 0.3 * (chips - 0.5);
  // Toward the fjord it turns into the fjord's gray walls with their frozen curtains.
  float joint = smoothstep(8700.0, 9560.0, p.x + (wide - 0.5) * 300.0);
  rock = mix(rock, vec3(0.92, 1.0, 1.1) * dot(rock, vec3(0.3, 0.55, 0.15)) * 0.86, 0.85 * joint);
  // The red layers of the canyon end here.
  float red = 1.0 - smoothstep(700.0, 2300.0, length(p.xz - vec2(-100.0, 4500.0)) + (slow - 0.5) * 900.0);
  if (red > 0.0) rock = mix(rock, layerColor(p.y + (wide - 0.5) * 24.0) * (0.55 + 0.5 * bed + 0.35 * fine), red * 0.92);

  // Scree and meadows low down.
  float grass = (1.0 - smoothstep(6600.0, 7600.0, p.x)) * smoothstep(560.0, 380.0, p.y + (wide - 0.5) * 190.0) * smoothstep(0.42, 0.2, steep + (fine - 0.5) * 0.2);
  vec3 scree = vec3(0.24, 0.232, 0.215) * (0.62 + 0.5 * wide + 0.36 * chips);
  float soft = smoothstep(0.5, 0.3, steep + (crack - 0.5) * 0.2);
  vec3 col = mix(rock, scree, soft * 0.85);
  if (grass > 0.0) {
    vec3 meadow = mix(vec3(0.085, 0.095, 0.04), vec3(0.23, 0.2, 0.095), wNoise(p.xz * 0.06) * 0.6 + fine * 0.4);
    col = mix(col, meadow, grass * smoothstep(0.3, 0.52, wide * 0.6 + slow * 0.55));
  }

  // Snow lies on everything that is not too steep, and in thin lines along the beds of the cliffs.
  float high = max(smoothstep(330.0, 760.0, p.y + (slow - 0.5) * 420.0), joint);
  float hold = up.y + (bed - 0.5) * 0.2 + (mid - 0.5) * 0.5 + (crack - 0.5) * 0.2 + (fine - 0.5) * 0.24 + (chips - 0.5) * 0.12;
  float snow = smoothstep(0.66 - 0.2 * high, 0.74 - 0.2 * high, hold) * smoothstep(0.22, 0.5, high + (wide - 0.5) * 0.3 + (mid - 0.5) * 0.3);
  snow *= 1.0 - red * 0.8;
  float drift = 0.5;
  if (snow > 0.0 || ice > 0.0) drift = wNoise(vec2(p.x * 0.05 + p.z * 0.02, p.z * 0.16 - p.x * 0.04));
  vec3 white = vec3(0.86, 0.89, 0.93) * (0.9 + 0.1 * drift);

  // Frozen waterfalls hang on shaded cliffs.
  float hang = smoothstep(0.55, 0.75, steep) * high * (1.0 - red);
  if (hang > 0.0) hang *= smoothstep(0.66, 0.78, wNoise(vec2(along * 0.021 + 70.0, p.y * 0.0032)));
  if (joint > 0.0 && steep > 0.62) {
    float run = p.z * 0.85 - (p.x - 12240.0) * 0.6 + (wNoise(vec2(p.z * 0.03 + p.x * 0.02, p.y * 0.02)) - 0.5) * 12.0; // the same curtains as in fjord.js
    float falls = wNoise(vec2(run * 0.052 + 13.0, p.y * 0.0035)) * 0.72 + wNoise(vec2(run * 0.19, p.y * 0.012)) * 0.28;
    hang = max(hang, smoothstep(0.03, 0.09, falls - mix(0.8, 0.47, joint)) * smoothstep(0.62, 0.8, steep) * joint);
  }
  if (hang > 0.0) {
    float curtain = 0.5;
    if (middle > 0.0) curtain = mix(0.5, wNoise(vec2(along * 0.34, p.y * 0.02)) * 0.6 + wNoise(vec2(along * 0.95, p.y * 0.05)) * 0.4, middle);
    col = mix(col, mix(vec3(0.27, 0.47, 0.58), vec3(0.8, 0.88, 0.92), curtain), hang * 0.85);
  }

  float cover = snow * (1.0 - ice);
  col = mix(col, white, cover);
  // At the border it becomes the plateau's ground.
  float border = 1.0 - smoothstep(60.0, 420.0, min(min(p.x + 560.0, p.z - 4752.0), 10800.0 - p.z) + (wide - 0.5) * 160.0);
  border *= smoothstep(0.75, 0.92, up.y) * step(470.0, p.y);
  if (border > 0.0) {
    float bush;
    vec3 soil = dryGround(layerColor(p.y + 14.0), p, wFbm(p.xz * 0.017 + 40.0), bush);
    col = mix(col, mix(soil, vec3(0.105, 0.115, 0.055), bush * 0.72), border);
  }
  wet = hang;
  deep = 0.0;
  float bumps = (bed * 3.0 + crack * 3.0 + mid * 3.4 + fine * 1.3 + chips * 0.7) * mix(1.0, 0.25, soft);
  relief = mix(bumps, drift * 0.5, cover);
  if (ice > 0.0) {
    // The glacier: snow and dirt on its back, blue and layered where it is broken open.
    float year = wNoise(vec2(along * 0.006, p.y * 0.14 + wide * 3.0)) * 0.6 + wNoise(vec2(along * 0.02, p.y * 0.42)) * 0.4;
    // Upright gashes, and between them a white weathered crust. Where a block just broke off it is blue.
    float split = 1.0 - smoothstep(0.2, 0.36, solidNoise(vec3(p.x * 0.12, p.y * 0.013, p.z * 0.12)));
    if (close > 0.0) split = max(split, (1.0 - smoothstep(0.17, 0.33, solidNoise(vec3(p.z * 0.31, p.y * 0.045, p.x * 0.31)))) * 0.7 * close);
    float crust = solidNoise(vec3(p.x * 0.034, p.y * 0.017, p.z * 0.034)) * 0.6 + mid * 0.25 + fine * 0.15;
    vec3 blue = mix(vec3(0.16, 0.42, 0.56), vec3(0.8, 0.87, 0.9), smoothstep(0.3, 0.62, crust + (year - 0.5) * 0.3));
    blue *= 0.86 + 0.22 * year;
    blue = mix(blue, blue * vec3(0.5, 0.78, 0.9), smoothstep(0.75, 0.2, vLight.y)); // deep inside only blue is left
    blue = mix(blue, vec3(0.035, 0.2, 0.33), split * 0.75);
    float flow = wNoise(vec2(p.z * 0.018 + (slow - 0.5) * 7.0, p.x * 0.0022));
    float gape = wNoise(vec2(p.x * 0.05 + wide * 1.6, p.z * 0.006 + slow * 4.0)); // small crevasses across it
    vec3 back = mix(white, vec3(0.6, 0.74, 0.82), smoothstep(0.4, 0.7, drift) * 0.5);
    back = mix(back, vec3(0.1, 0.33, 0.46), (1.0 - smoothstep(0.17, 0.25, gape)) * 0.85);
    back = mix(back, vec3(0.27, 0.28, 0.3), smoothstep(0.7, 0.82, flow) * 0.55 * (0.5 + 0.5 * fine) * smoothstep(0.9, 0.97, up.y) * (1.0 - smoothstep(9050.0, 9150.0, p.x))); // stones it carries
    float open = smoothstep(0.86, 0.62, up.y + (fine - 0.5) * 0.12);
    open = max(open, 1.0 - smoothstep(0.35, 0.6, vLight.y)); // no snow falls into the tunnel
    open = max(open, smoothstep(9190.0, 9225.0, p.x) * smoothstep(262.0, 246.0, p.y)); // or stays on the front
    vec3 frozen = mix(back, blue, open);
    col = mix(col, frozen, ice);
    wet = max(ice * open, hang);
    deep = ice * open;
    relief = mix(relief, year * 1.2 + mid * 2.6 + fine * 1.4 + chips * 0.6 - split * 3.0, deep);
    relief = mix(relief, smoothstep(0.17, 0.27, gape) * 2.0 + drift * 0.4, ice * (1.0 - open));
  }
  col *= mix(0.62, 1.0, smoothstep(0.0, 5.0, p.y + 1.0)); // wet at the sea
  diffuseColor.rgb = col;
}`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.3, wet);',
    normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(260.0, 1500.0, length(vViewPosition))), -vViewPosition);',
    // Light comes through the ice, so a cave in it is never black.
    after: 'reflectedLight.indirectDiffuse += deep * diffuseColor.rgb * vec3(0.24, 0.35, 0.4) * (1.0 - 0.75 * vLight.y);',
  });
}

function addRock(scene, parts) {
  const material = rockMaterial();
  const pieces = new Map();
  for (const part of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setAttribute('aIce', new THREE.BufferAttribute(part.extra, 1));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = part.step === 1;
    scene.add(mesh);
    const key = `${part.bx},${part.bz}`;
    if (!pieces.has(key)) pieces.set(key, { box: new THREE.Box3(), levels: [] });
    pieces.get(key).box.union(g.boundingBox);
    pieces.get(key).levels.push({ mesh, reach: REACH[part.step] });
  }
  for (const p of pieces.values()) {
    p.levels.sort((a, b) => a.reach - b.reach);
    p.levels.at(-1).reach = Infinity;
  }
  return [...pieces.values()];
}

// Still water at a height, where the ground is under it. area: x0, x1, z0, z1.
function addWater(scene, rock, water, y, [x0, x1, z0, z1]) {
  const STEP = 20;
  const pos = [];
  const light = [];
  const depth = [];
  const index = [];
  const ids = new Map();
  const n = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  // Not over an edge: the bed has to be close under it.
  const wet = (i, j) => rock.at(x0 + i * STEP, y, z0 + j * STEP) > -12 && (y < 1 || rock.at(x0 + i * STEP, y - 22, z0 + j * STEP) < 4);
  const corner = (i, j) => {
    const key = i * 4096 + j;
    if (!ids.has(key)) {
      ids.set(key, depth.length);
      pos.push(x0 + i * STEP, y, z0 + j * STEP);
      light.push(...rock.light(p.set(x0 + i * STEP, y, z0 + j * STEP), n));
      depth.push(Math.max(0, rock.at(x0 + i * STEP, y, z0 + j * STEP)));
    }
    return ids.get(key);
  };
  for (let i = 0; i < (x1 - x0) / STEP; i++) {
    for (let j = 0; j < (z1 - z0) / STEP; j++) {
      if (!(wet(i, j) || wet(i + 1, j) || wet(i, j + 1) || wet(i + 1, j + 1))) continue;
      const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => Number(i % 3 === 1)), 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, water);
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// The brook from the upper lake down to the first one, laid on the ground.
function addBrook(scene, rock, water) {
  const line = smoothLine([[4230, 0, 6440, 1], [3900, 0, 6560, 1], [3500, 0, 6480, 1], [3050, 0, 6580, 1], [2600, 0, 6480, 1], [2150, 0, 6500, 1], [1750, 0, 6330, 1], [1400, 0, 6260, 1], [1130, 0, 6080, 1]], 14);
  const [pos, light, depth, index] = [[], [], [], []];
  const n = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  let last = Infinity;
  line.forEach(([x, , z], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const [sx, sz] = [-(b[2] - a[2]) / len, (b[0] - a[0]) / len];
    let high = 0;
    for (const o of [-9, 0, 9]) high = Math.max(high, rock.under(x + sx * o, 460, z + sz * o));
    last = Math.max(FIRST, Math.min(last, high + 0.9));
    const l = rock.light(p.set(x, last + 2, z), n);
    for (const [o, d] of [[-13, 0], [0, 3], [13, 0]]) {
      pos.push(x + sx * o, last - Math.abs(o) * 0.05, z + sz * o);
      light.push(...l);
      depth.push(d);
    }
    if (i) for (const k of [0, 1]) index.push(i * 3 + k - 3, i * 3 + k - 2, i * 3 + k, i * 3 + k, i * 3 + k - 2, i * 3 + k + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => Number(i % 3 === 1)), 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, water);
  scene.add(mesh);
  return mesh;
}

// Pines in the valleys, up to where it gets too cold. They show how big everything is.
function addPines(scene, rock) {
  const cone = (r, h, y) => new THREE.ConeGeometry(r, h, 6, 1, true).translate(0, y, 0);
  const shape = coloredMerge([[cone(0.27, 0.62, 0.42), '#ffffff'], [cone(0.19, 0.5, 0.75), '#ffffff'], [new THREE.CylinderGeometry(0.03, 0.045, 0.2, 4).translate(0, 0.05, 0), '#5a4a3a']]);
  const rand = mulberry32(515);
  const groups = new Map();
  const n = new THREE.Vector3();
  const at = new THREE.Vector3();
  const line = [...VALLEYS.high.at.slice(2, 11), ...VALLEYS.west.at.slice(0, 3)];
  for (let tries = 0, planted = 0; tries < 40000 && planted < 5200; tries++) {
    const k = Math.floor(rand() * (line.length - 1));
    const t = rand();
    const [a, b] = [line[k], line[k + 1]];
    if (Math.abs(a[0] - b[0]) > 1500) continue;
    const x = a[0] + (b[0] - a[0]) * t + (rand() - 0.5) * 900;
    const z = a[1] + (b[1] - a[1]) * t + (rand() - 0.5) * 900;
    if (!rock.has(x, z) || z < 4900) continue;
    if (fbm(x / 150, z / 150, 2, 19) < 0.5) continue;
    const [h, ice] = land(x, z);
    if (h < 246 || ice > h - 4 || h > 520 + 130 * fbm(x / 300, z / 300, 2, 7)) continue;
    const v = near(VALLEYS.high, x, z);
    if (v.off < v.w * 0.35) continue;
    if (LAKES.some((l) => Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) < 1.03 && h < l.y + 3)) continue;
    const y = rock.under(x, h + 40, z);
    if (rock.normal(x, y, z, n).y < 0.7) continue;
    const size = 11 + rand() * 13;
    const key = `${Math.floor(x / 800)},${Math.floor(z / 800)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ x, y: y - 1, z, size, turn: rand() * 6.28, tone: rand(), light: rock.light(at.set(x, y + 4, z), n.set(0, 1, 0)) });
    planted++;
  }
  const material = lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { name: 'pine', shadow: 'vec3(0.17, 0.2, 0.26)' });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const color = new THREE.Color();
  return [...groups.values()].map((list) => {
    const g = shape.clone();
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((t) => t.light)), 2));
    const mesh = new THREE.InstancedMesh(g, material, list.length);
    list.forEach((t, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.turn);
      mesh.setMatrixAt(i, m.compose(at.set(t.x, t.y, t.z), q, n.setScalar(t.size)));
      const frost = smoothstep(330, 560, t.y) * 0.3 * t.tone;
      mesh.setColorAt(i, color.setRGB(0.035 + 0.03 * t.tone + frost, 0.062 + 0.035 * t.tone + frost, 0.032 + frost * 1.1));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  });
}

export async function create({ scene, water, time }) {
  const { rock, parts } = await build('mountains');
  const pieces = addRock(scene, parts);
  const [a, b] = LAKES;
  const waters = [
    addWater(scene, rock, water, FIRST, [-60, 1500, 4520, 6500]),
    ...[a, b].map((l) => addWater(scene, rock, water, l.y, [l.x - l.rx * 1.5, l.x + l.rx * 1.5, l.z - l.rz * 1.6, l.z + l.rz * 1.6])),
    addWater(scene, rock, water, 0, [9160, 9600, 6900, 7700]),
    addBrook(scene, rock, water),
  ];
  addFalls(scene, rock, time, FALLS, 'vec3(0.62, 0.72, 0.85)'); // white in the shade too
  const pines = addPines(scene, rock);

  const box = new THREE.Box3(new THREE.Vector3(MOUNTAINS.x0, 0, MOUNTAINS.z0), new THREE.Vector3(MOUNTAINS.x1, 1620, MOUNTAINS.z1));
  const _p = new THREE.Vector3();
  const inside = (x, z) => x >= MOUNTAINS.x0 && x < MOUNTAINS.x1 && z >= MOUNTAINS.z0 && z < MOUNTAINS.z1;
  return {
    area: MOUNTAINS,
    start: { position: new THREE.Vector3(1500, 520, 6230), heading: -1.66 },
    distance: (x, y, z) => (inside(x, z) ? rock.at(x, y, z) : Infinity),
    ground: (x, z, y) => (inside(x, z) ? rock.under(x, Math.min(y, ROCK_AREA.y1), z) : -Infinity),
    light: (x, y, z) => (inside(x, z) && y < 1650 ? rock.light(_p.set(x, y, z), SUN_DIR) : null),
    setDetail(high) {
      for (const mesh of pines) mesh.count = Math.round(mesh.instanceMatrix.count * (high ? 1 : 0.5));
    },
    // The air is clear and blue here.
    cold: (p) => 1 - smoothstep(0, 2600, box.distanceToPoint(p)),
    update(camera) {
      const p = camera.position;
      const away = box.distanceToPoint(p);
      // Deep in the other valleys their walls hide even the peaks.
      const narrow = p.x > MOUNTAINS.x1 && p.z > FJORD.z0 && p.z < 3300; // the fjord's walls are close
      const hidden = away > (narrow ? 1500 : 3000) && p.y < RIM - 60 && (1640 - p.y) / away < (RIM - p.y) / (narrow ? 700 : 1800);
      for (const { box: b2, levels } of pieces) {
        const d = b2.distanceToPoint(p);
        const show = !hidden && levels.find((l) => d < l.reach);
        for (const l of levels) l.mesh.visible = l === show;
      }
      for (const mesh of waters) mesh.visible = !hidden && away < 9000;
      for (const mesh of pines) mesh.visible = !hidden && mesh.boundingSphere.distanceToPoint(p) < 2600;
    },
  };
}

// Water from the snow above, into the lake of the second bowl and into the valley.
const FALLS = [
  { x: 4300, z: 9960, dx: 0, dz: -1, wide: 17, top: 930, from: 1700, foot: 598 },
  { x: 5150, z: 10010, dx: 0, dz: -1, wide: 13, top: 980, from: 1700, foot: 598 },
  { x: 2950, z: 7300, dx: 0, dz: -1, wide: 15, top: 720, from: 1700, foot: 290 },
  { x: 5120, z: 7260, dx: 0, dz: -1, wide: 15, top: 760, from: 1700, foot: 322 },
];
