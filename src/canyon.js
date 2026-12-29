// The giant map (src/layout.js). Here is the grand canyon: look, river, waterfalls and plants.
// src/canyon-shape.js has the shape and every arch, cave and hole in it, src/canyon-rock.js turns
// that into triangles and hits. The second part, the forest, is src/forest.js.
import * as THREE from 'three';
import { fbm, smoothstep, mulberry32, coloredMerge, cloudLayer, SUN_DIR, DEFAULT_LOOK } from './world.js';
import { lit, jetLight, NOISE, BUMP, LAYERS, DRY_GROUND, FOREST_FLOOR } from './lit.js';
import { Forest, throughMouth } from './forest.js';
import { loadParts } from './parts.js';
import { Atmosphere } from './atmosphere.js';
import { slopeOf } from './impact.js';
import { build, prepare, sheet } from './canyon-rock.js';
import { AREA, START, lineOf } from './canyon-shape.js';
import { builtDistance } from './project-shape.js';
import { RIM, FOREST, plateau, BOUNDS, RADAR_AREA, throughNeck } from './layout.js';

const FOREST_FROM = 2360; // x, where the first trees can be
const REACH = { 1: 1100, 2: Infinity }; // m, up to where each of the rock's surfaces (STEPS) is drawn
// How much the leaves overhead have taken over the light at x, so the border does not show.
const underLeaves = (x) => smoothstep(2710, 3160, x);
const LOOK = { ...DEFAULT_LOOK, sun: 3.5, ambient: 0.7, haze: '#dccdbd', zenith: '#33689f', hazeDensity: 0.0001, hazeFalloff: 0.0011 };

// Layers of rock, each at its own height all over the map, so towers, arches and walls belong together.
function rockMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, envMapIntensity: 0.4 });
  return lit(m, {
    vertexHead: `varying vec2 vWide;\n${NOISE}`,
    vertex: 'vWide = vec2(wFbm(position.xz * 0.0042), wFbm(position.xz * 0.017 + 40.0));',
    head: /* glsl */ `${BUMP}
${DRY_GROUND}
${FOREST_FLOOR}
varying vec2 vWide;
float relief, steep;
${LAYERS}`,
    colors: /* glsl */ `{
  vec3 p = vFogWorld;
  vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
  steep = 1.0 - clamp(up.y, 0.0, 1.0);
  float far = length(vViewPosition);
  float along = p.z + p.x * 0.83 + (wNoise(vec2(p.z * 0.03 + p.x * 0.02, p.y * 0.022)) - 0.5) * 11.0;
  float h = p.y + (vWide.x - 0.5) * 34.0 + (wNoise(vec2(along * 0.02, p.y * 0.03)) - 0.5) * 7.0;
  float close = 1.0 - smoothstep(180.0, 700.0, far);
  float crack = wNoise(vec2(along * 0.13, p.y * 0.034)) * 0.6 + 0.2;
  if (close > 0.0) crack = mix(crack, crack - 0.2 + wNoise(vec2(along * 0.36, p.y * 0.13)) * 0.4, close);
  crack = mix(0.5, crack, 0.35 + 0.65 * vWide.y); // some faces are smoother
  float near = 1.0 - smoothstep(60.0, 260.0, far);
  // Further away the 2 m patterns are thinner than a pixel, so they turn into their average.
  float middle = 1.0 - smoothstep(700.0, 1700.0, far);
  float chips = 0.5;
  if (near > 0.0) chips = mix(0.5, wNoise(vec2(along * 0.8 + p.y * 0.5, p.y * 0.9 - along * 0.35)) * 0.6 + wNoise(vec2(along * 1.9 - p.y * 1.2, p.y * 1.8 + along)) * 0.4, near);
  float cliff = smoothstep(0.26, 0.52, steep + (crack - 0.5) * 0.16);
  vec3 col = vec3(0.0);
  relief = 0.0;

  if (cliff > 0.0) {
    // Thin beds. The finest ones fade before they could shimmer.
    float bed = wNoise(vec2(along * 0.006, h * 0.16)) * 0.6 + 0.2;
    if (middle > 0.0) bed += (wNoise(vec2(along * 0.018 + 9.0, h * 0.47)) - 0.5) * 0.4 * middle;
    float thin = 0.5;
    if (close > 0.0) thin = mix(0.5, wNoise(vec2(along * 0.05, h * 1.5)), close);
    vec3 rock = layerColor(h);
    rock *= 0.62 + 0.62 * bed;
    rock *= 0.8 + 0.4 * thin;
    rock *= 0.72 + 0.42 * smoothstep(0.12, 0.6, crack);
    rock *= 0.72 + 0.56 * chips;
    // Dark varnish where water runs down the cliffs.
    if (h > 120.0) {
      float streak = smoothstep(0.56, 0.8, wNoise(vec2(along * 0.075, p.y * 0.005) + 31.0)) * smoothstep(0.35, 0.65, crack + 0.1);
      rock = mix(rock, vec3(0.075, 0.05, 0.045), 0.55 * streak * smoothstep(120.0, 170.0, h));
    }
    col += rock * cliff;
    relief += (bed * 2.4 + thin * 0.55 + crack * 1.9 + chips * 0.8) * cliff;
  }
  if (cliff < 1.0) {
    // Loose ground: the color of the rock above it, with sand and dry bushes.
    float grit = 0.25 + chips * 0.5;
    if (middle > 0.0) grit += (wNoise(p.xz * 0.5) - 0.5) * 0.5 * middle;
    float bush;
    vec3 soil = dryGround(layerColor(h + 14.0), p, vWide.y, bush);
    bush *= 1.0 - smoothstep(0.18, 0.4, steep);
    bush *= smoothstep(6.0, 16.0, p.y) * smoothstep(0.1, 0.3, vLight.y); // nothing grows in the dark
    soil = mix(soil, vec3(0.105, 0.115, 0.055), bush * 0.72);
    soil *= 0.84 + 0.32 * grit;
    soil *= mix(0.5, 1.0, smoothstep(0.3, 4.0, p.y + (grit - 0.5) * 3.0)); // wet at the river
    float lump = grit * 0.5 + bush * 1.3;
    float valley = smoothstep(2110.0, 2610.0, p.x + (vWide.y - 0.5) * 500.0) * (1.0 - smoothstep(250.0, 480.0, p.y));
    if (valley > 0.0) {
      float leafLump;
      soil = mix(soil, forestFloor(p, grit, leafLump), valley);
      lump = mix(lump, leafLump, valley);
    }
    col += soil * (1.0 - cliff);
    relief += lump * (1.0 - cliff);
  }
  diffuseColor.rgb = col;
}`,
    normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(150.0, 1100.0, length(vViewPosition))), -vViewPosition);',
  });
}

function addRock(scene, rock, parts, material, areas) {
  const pieces = new Map(); // the surfaces of each piece, the finest first
  for (const part of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
    for (let i = 0; i < part.light.length; i++) {
      const k = underLeaves(part.position[(i >> 1) * 3]);
      part.light[i] += (1 - part.light[i]) * k;
    }
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = part.step === 1;
    scene.add(mesh);
    const key = `${part.bx},${part.bz}`;
    if (!pieces.has(key)) pieces.set(key, { box: new THREE.Box3(), levels: [] });
    g.computeBoundingBox();
    pieces.get(key).box.union(g.boundingBox);
    pieces.get(key).levels.push({ mesh, reach: REACH[part.step] });
  }
  const { position, index } = sheet(rock, areas);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  const normal = new Float32Array(position.length);
  const light = new Float32Array((position.length / 3) * 2).fill(1);
  const n = new THREE.Vector3();
  for (let i = 0; i < position.length; i += 3) {
    const [x, , z] = [position[i], 0, position[i + 2]];
    n.set(plateau(x - 20, z) - plateau(x + 20, z), 40, plateau(x, z - 20) - plateau(x, z + 20)).normalize().toArray(normal, i);
    light[(i / 3) * 2] = smoothstep(-0.05, 0.1, n.dot(SUN_DIR));
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('aLight', new THREE.BufferAttribute(light, 2));
  const land = new THREE.Mesh(g, material);
  land.receiveShadow = true;
  scene.add(land);
  for (const p of pieces.values()) {
    p.levels.sort((a, b) => a.reach - b.reach);
    p.levels.at(-1).reach = Infinity; // some have no surface at the coarsest
  }
  return [...pieces.values()];
}

// The river lies at height 0. Drawn only where the bed is under it.
function addRiver(scene, rock, time) {
  const STEP = 20;
  const pos = [];
  const light = [];
  const depth = [];
  const index = [];
  const n = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const ids = new Map();
  const corner = (i, j) => {
    const key = i * 4096 + j;
    if (ids.has(key)) return ids.get(key);
    const x = AREA.x0 + i * STEP;
    const z = AREA.z0 + j * STEP;
    ids.set(key, depth.length);
    pos.push(x, 0, z);
    const k = underLeaves(x);
    light.push(...rock.light(p.set(x, 0, z), n).map((v) => v + (1 - v) * k));
    depth.push(Math.max(0, rock.at(x, 0, z)));
    return depth.length - 1;
  };
  const wet = (i, j) => rock.at(AREA.x0 + i * STEP, 0, AREA.z0 + j * STEP) > -14;
  for (let i = 0; i < (AREA.x1 - AREA.x0) / STEP; i++) {
    for (let j = 0; j < (AREA.z1 - AREA.z0) / STEP; j++) {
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
  const m = lit(new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0, envMapIntensity: 1 }), {
    uniforms: { uTime: time },
    vertexHead: 'attribute float aDepth;\nvarying float vDepth;',
    vertex: 'vDepth = aDepth;',
    head: /* glsl */ `${BUMP}
uniform float uTime;
varying float vDepth;
float wave;`,
    colors: /* glsl */ `{
  vec2 q = vFogWorld.xz;
  wave = wNoise(q * 0.07 + uTime * vec2(0.2, 0.45)) * 0.55 + wNoise(q * 0.19 - uTime * vec2(0.3, -0.5)) * 0.3 + wNoise(q * 0.5 + uTime * vec2(0.5, 0.9)) * 0.15;
  vec3 col = mix(vec3(0.05, 0.16, 0.125), vec3(0.012, 0.085, 0.085), smoothstep(1.0, 7.0, vDepth));
  float foam = (1.0 - smoothstep(0.0, 2.2, vDepth)) * smoothstep(0.42, 0.64, wave) * 0.7;
  diffuseColor.rgb = mix(col, vec3(0.6, 0.58, 0.52), clamp(foam, 0.0, 1.0));
}`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.38, smoothstep(150.0, 1800.0, length(vViewPosition)));',
    normals: 'normal = bumped(normal, wave * 1.4 * (1.0 - smoothstep(120.0, 1100.0, length(vViewPosition))), -vViewPosition);',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return m;
}

// Water that comes over the rim and falls from step to step. It starts at x, z and runs toward dx, dz.
export const FALLS = [
  { x: 0, z: 4740, dx: 0, dz: -1, wide: 17, top: 239 }, // the river from the high valley
  { x: -1130, z: -1262, dx: 1, dz: 0, wide: 20 },
  { x: -690, z: -760, dx: 0, dz: -1, wide: 24 }, // in front of the cave's mouth
];
// top: where it starts to fall. from: look for the ground from this height down. foot: the water it falls into.
export function addFalls(scene, rock, time, list = FALLS, shadow = undefined) {
  const pos = [];
  const run = [];
  const light = [];
  const index = [];
  const feet = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const across = 10;
  for (const f of list) {
    const { top = RIM - 12, from: sky = AREA.y1, foot = 0 } = f;
    let last = Infinity;
    let length = 0;
    let rows = 0;
    const from = pos.length / 3;
    for (let s = 0; s < 420; s += 2) {
      const x = f.x + f.dx * s;
      const z = f.z + f.dz * s;
      let high = -Infinity;
      for (const o of [-0.7, 0, 0.7]) high = Math.max(high, rock.under(x + f.dz * f.wide * o, sky, z + f.dx * f.wide * o));
      if (last === Infinity) {
        if (high > top - (f.top ? 13 : 2)) continue; // still on the flat above
        last = top;
      }
      const y = Math.max(foot + 0.5, Math.min(last, high + 2));
      length += Math.hypot(2, last - y);
      last = y;
      n.set(f.dx * 0.8, 0.6, f.dz * 0.8);
      const l = rock.light(p.set(x, y + 3, z), n);
      for (let i = 0; i <= across; i++) {
        const u = (i / across) * 2 - 1;
        const wide = f.wide * (1 + 0.5 * (1 - y / top));
        pos.push(x + f.dz * u * wide, y + (1 - u * u) * 2.4 - 1.6, z + f.dx * u * wide);
        run.push(u, length);
        light.push(...l);
      }
      if (rows) {
        for (let i = 0; i < across; i++) {
          const b = from + rows * (across + 1) + i;
          const a = b - across - 1;
          index.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      rows++;
      if (y <= foot + 0.5) {
        feet.push([x, z, f.wide]);
        break;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, lit(new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true, side: THREE.DoubleSide, depthWrite: false }), {
    shadow,
    uniforms: { uTime: time },
    vertexHead: 'attribute vec2 aRun;\nvarying vec2 vRun;',
    vertex: 'vRun = aRun;',
    head: 'uniform float uTime;\nvarying vec2 vRun;',
    colors: /* glsl */ `{
  float s = vRun.y - uTime * 38.0;
  float veil = wNoise(vec2(vRun.x * 7.0, s * 0.03)) * 0.5 + wNoise(vec2(vRun.x * 22.0, s * 0.065)) * 0.32 + wNoise(vec2(vRun.x * 52.0, s * 0.18)) * 0.18;
  float side = 1.0 - smoothstep(0.5, 1.0, abs(vRun.x) + (veil - 0.5) * 0.8);
  diffuseColor.rgb = mix(vec3(0.5, 0.58, 0.58), vec3(0.93, 0.95, 0.95), smoothstep(0.3, 0.65, veil));
  diffuseColor.a = side * smoothstep(0.14, 0.52, veil + 0.08) * smoothstep(1.0, 20.0, vRun.y + veil * 8.0 - 4.0);
}`,
  })));
  return feet;
}

// Bushes and small trees near the rim, on the ledges and by the river. They show how big it all is.
// Lower than the jet's belly at the height where the ground gets you, so they are not solid.
function addPlants(scene, rock) {
  const shape = coloredMerge([
    [new THREE.CylinderGeometry(0.05, 0.08, 0.3, 4).translate(0, 0.12, 0), '#5a4633'],
    [new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.8, 1).translate(0.05, 0.5, 0), '#ffffff'],
    [new THREE.IcosahedronGeometry(0.28, 0).translate(-0.2, 0.68, 0.12), '#ffffff'],
  ]);
  const rand = mulberry32(606);
  const groups = new Map();
  const at = new THREE.Vector3();
  const n = new THREE.Vector3();
  const lines = [lineOf('main'), lineOf('back')];
  for (let tries = 0, planted = 0; tries < 60000 && planted < 9000; tries++) {
    const line = lines[rand() < 0.72 ? 0 : 1];
    const [cx, cz, w] = line[Math.floor(rand() * line.length)];
    const reach = w + rand() * (rand() < 0.4 ? 60 : 420);
    const a = rand() * Math.PI * 2;
    const x = cx + Math.cos(a) * reach;
    const z = cz + Math.sin(a) * reach;
    if (!rock.has(x, z)) continue;
    const y = rock.under(x, AREA.y1, z);
    if (y < 5 || rock.normal(x, y, z, n).y < 0.86) continue;
    if (fbm(x / 120, z / 120, 2, 9) < (y < 40 ? 0.42 : 0.5)) continue;
    if (builtDistance(x, y + 3, z) < 4) continue; // not in a house
    const size = y < 40 ? 6 + rand() * 6 : 3 + rand() * 4.5;
    const key = `${Math.floor(x / 640)},${Math.floor(z / 640)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ x, y: y - 0.5, z, size, turn: rand() * 6.28, tone: 0.7 + rand() * 0.6, green: y < 40 ? 1 : 0, light: rock.light(at.set(x, y + 2, z), n.set(0, 1, 0)) });
    planted++;
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tint = new THREE.Color();
  const material = lit(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { name: 'plant' });
  const meshes = [];
  for (const plants of groups.values()) {
    const g = shape.clone();
    g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(plants.flatMap((t) => t.light)), 2));
    const mesh = new THREE.InstancedMesh(g, material, plants.length);
    plants.forEach((t, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.turn);
      mesh.setMatrixAt(i, m.compose(at.set(t.x, t.y, t.z), q, n.set(t.size, t.size * (0.8 + 0.4 * t.tone), t.size)));
      mesh.setColorAt(i, tint.setRGB((t.green ? 0.12 : 0.13) * t.tone, (t.green ? 0.19 : 0.135) * t.tone, 0.055 * t.tone));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

export async function createCanyonWorld(scene, renderer) {
  const air = new Atmosphere(scene, renderer, { ...LOOK }, '#6b4a34');
  const { time } = air;
  prepare(['canyon', 'wood', 'dam', 'giants', 'fjord', 'mountains']); // in the order they are needed
  const [canyon, wood] = [await build('canyon'), await build('wood')];
  const { rock } = canyon;
  const water = addRiver(scene, rock, time);
  addFalls(scene, rock, time);
  const plants = addPlants(scene, rock);
  const forest = new Forest(scene, { wood, water, time, haze: air.haze });
  const parts = await loadParts({ scene, rock, water, time, haze: air.haze, forest, renderer });
  const areas = parts.map((p) => p.area).filter(Boolean);
  const pieces = addRock(scene, rock, canyon.parts, rockMaterial(), [FOREST, ...areas]);
  const owned = (x, z) => areas.some((a) => x >= a.x0 && x < a.x1 && z >= a.z0 && z < a.z1);
  const clouds = cloudLayer(scene, mulberry32(1337), air.look, air.haze, () => 0);
  if (clouds) clouds.count = Math.round(clouds.count * 0.5); // a dry place
  const fullClouds = clouds ? clouds.count : 0;
  function setLook(next) {
    air.setLook(next);
    if (clouds) clouds.material.uniforms.opacity.value = air.look.cloudOpacity;
  }
  setLook({});

  // m to the nearest solid thing, less than 0 inside it. Only true up to about 40 m.
  const solid = (x, y, z) => {
    let d = rock.has(x, z) ? rock.at(x, y, z) : forest.has(x, z) ? y - forest.ground(x, z) : owned(x, z) ? Infinity : y - plateau(x, z);
    if (x > FOREST_FROM) d = Math.min(d, forest.distance(x, y, z));
    for (const p of parts) if (p.distance) d = Math.min(d, p.distance(x, y, z));
    return d;
  };
  // The first ground under a height, or the highest ground without one.
  const groundHeight = (x, z, y = AREA.y1) => {
    let h = -Infinity;
    if (rock.has(x, z)) h = rock.under(x, Math.min(y, AREA.y1), z);
    else if (forest.has(x, z)) h = Math.max(forest.ground(x, z), y < AREA.y1 ? forest.woodUnder(x, y, z) : -Infinity);
    else if (!owned(x, z)) h = plateau(x, z);
    for (const p of parts) if (p.ground) h = Math.max(h, p.ground(x, z, y));
    return h;
  };
  const hit = (p, radius) => solid(p.x, p.y, p.z) < radius;
  const _n = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const now = { sun: 1, sky: 1, eyes: 1, mist: 0, cold: 0 };

  // ?start=forest, project, giants, fjord or mountains begins there, to try a part without flying down the canyon first.
  const start = typeof location !== 'undefined' && new URLSearchParams(location.search).get('start');
  const spawn = {
    forest: { position: new THREE.Vector3(1960, 110, -6300), heading: -1.7 },
  }[start] ?? parts.find((p) => p.name === start)?.start ?? { position: new THREE.Vector3(START.x, START.y, START.z), heading: 0 };

  return {
    noTargets: true,
    // Made for flying close: the wings are solid, nothing shouts "pull up", and a crash puts you
    // back a little before it.
    tight: true,
    spawn,
    bounds: BOUNDS,
    mapArea: RADAR_AREA,
    rock,
    solid,
    groundHeight,
    slopeAt: (x, z) => Math.hypot(groundHeight(x + 15, z) - groundHeight(x - 15, z), groundHeight(x, z + 15) - groundHeight(x, z - 15)) / 30,
    town: null,
    sites: [],
    rooftops: [],
    insideBuilding: hit,
    // A ball against everything solid, with the way out of it. For impact.js.
    touch(p, r, out, near) {
      out.water = p.y - r < 0;
      const d = near ? solid(p.x, p.y, p.z) : Infinity;
      if (d >= r && !out.water) return false;
      if (d < r) {
        out.water = false;
        out.depth = r - d;
        slopeOf(solid, p, out.n);
      } else {
        out.depth = r - p.y;
        out.n.set(0, 1, 0);
      }
      return true;
    },
    nearSolid: (p, reach) => p.y < reach || hit(p, reach),
    // Where a line from p0 to p1 goes into something, or null.
    buildingHit(p0, p1, out) {
      const long = p0.distanceTo(p1);
      for (let s = 0; ;) {
        _p.copy(p0).lerp(p1, long ? s / long : 1);
        const d = solid(_p.x, _p.y, _p.z);
        if (d <= 0) return out.copy(_p);
        if (s >= long) return null;
        s = Math.min(long, s + Math.max(1, d * 0.7));
      }
    },
    // Keeps the outside camera out of everything solid.
    keepInside(p) {
      for (let i = 0; i < 6; i++) {
        const d = solid(p.x, p.y, p.z);
        if (d > 2.5) return;
        const e = 4;
        _n.set(solid(p.x + e, p.y, p.z) - solid(p.x - e, p.y, p.z), solid(p.x, p.y + e, p.z) - solid(p.x, p.y - e, p.z), solid(p.x, p.y, p.z + e) - solid(p.x, p.y, p.z - e));
        if (_n.lengthSq() < 1e-6) return;
        p.addScaledVector(_n.normalize(), 3 - d);
      }
    },
    sun: air.sun,
    look: air.look,
    setLook,
    bakeEnvironment: () => air.bake(),
    setDetail(high) {
      for (const mesh of plants) mesh.count = Math.round(mesh.instanceMatrix.count * (high ? 1 : 0.5));
      forest.setDetail(high);
      for (const p of parts) p.setDetail?.(high);
      if (clouds) clouds.count = Math.round(fullClouds * (high ? 1 : 0.6));
    },
    update(camera, focus) {
      const t = performance.now() / 1000;
      const dt = Math.min(0.1, t - time.value);
      time.value = t;
      // The light where the jet is: shade behind a wall, dark in the cave, spots of sun under leaves.
      let [sun, sky] = [1, 1];
      if (rock.has(focus.x, focus.z) && focus.y < AREA.y1) [sun, sky] = rock.light(_p.copy(focus), _n.copy(SUN_DIR));
      if (focus.x > FOREST_FROM) {
        const [a, b] = forest.light(focus.x, focus.y, focus.z);
        sun *= a;
        sky *= b;
      }
      for (const p of parts) {
        const l = p.light?.(focus.x, focus.y, focus.z);
        if (l) [sun, sky] = [sun * l[0], sky * l[1]];
      }
      const k = 1 - Math.exp(-dt * 9);
      now.sun += (Math.max(0.03, sun) - now.sun) * k;
      now.sky += (Math.max(0.16, sky) - now.sky) * k;
      now.eyes += (1 + 0.9 * (1 - smoothstep(0.1, 0.62, sky)) - now.eyes) * (1 - Math.exp(-dt * 2.5));
      jetLight.sun.value = now.sun;
      jetLight.sky.value = now.sky;
      air.shine(now.sun, now.sky, now.eyes);
      const mist = parts.reduce((most, p) => Math.max(most, p.mist?.(camera.position) ?? 0), forest.mist(camera.position));
      now.mist += (mist - now.mist) * (1 - Math.exp(-dt * 2));
      const cold = parts.reduce((most, p) => Math.max(most, p.cold?.(camera.position) ?? 0), 0);
      now.cold += (cold - now.cold) * (1 - Math.exp(-dt * 1.5));
      air.mist(now.mist, now.cold);
      air.follow(camera, focus);
      const [neck, mouth] = [throughNeck(camera.position), throughMouth(camera.position)];
      const seen = (min, max) => neck(min, max) && mouth(min, max);
      for (const { box, levels } of pieces) {
        const d = box.distanceToPoint(camera.position);
        const show = seen(box.min, box.max) && levels.find((l) => d < l.reach);
        for (const l of levels) l.mesh.visible = l === show;
      }
      forest.update(camera);
      for (const p of parts) p.update?.(camera, focus);
    },
  };
}
