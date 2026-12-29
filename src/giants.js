// Draws the land of giants, the third world of the giant map, and answers what a jet hits in it.
// src/giants-shape.js has the bones, the trees and the ways through. The ground is the forest's
// (src/forest-shape.js), which goes on through the mouth of the valley.
import * as THREE from 'three';
import { smoothstep, mulberry32, SUN_DIR } from './world.js';
import { GIANTS, RIM } from './layout.js';
import { TREE, trunkField } from './forest-shape.js';
import { BONE_AREA, SKULLS, BLADES, giantTrees } from './giants-shape.js';
import { build } from './canyon-rock.js';
import { lit, BUMP } from './lit.js';
import { Ground, groundMaterial, addGround, addStream, addTrees, showTrees, addFerns, throughMouth } from './forest.js';

const FINE = 1100; // m, bones further away are drawn from their coarse surface
const TREES = 400; // m, up to here trees have all their branches
const LAND = 3200; // m, behind this the ground is one coarse piece
const INSIDE = 6600; // x. Below the rim you do not see this land before here

// ---- Light, worked out once: a picture of the ground from above ----
// r: sun between the bones and the trees, g: open sky, b: up to which height the mountains shade a
// spot, / 600. a: how near the bones are, their dust makes the ground pale.
const SPOT = { x: GIANTS.x0, z: -8800, w: 4000, d: 5200, step: 8 };
const picture = { value: null };
const f1 = (v) => v.toFixed(1);
const HEAD = /* glsl */ `
uniform sampler2D uGiants;
vec4 giantsSpot(vec2 q) { return texture2D(uGiants, (q - vec2(${f1(SPOT.x)}, ${f1(SPOT.z)})) / vec2(${f1(SPOT.w)}, ${f1(SPOT.d)})); }
float overHill(float b, float y) { return smoothstep(b * 600.0 - 34.0, b * 600.0 + 26.0, y + 8.0); }`;
export const shade = {
  uniforms: { uGiants: picture },
  old: true,
  plain: 5800,
  head: HEAD,
  // On the ground everything counts, on what stands up only the mountains.
  ground: '{ vec4 spot = giantsSpot(vFogWorld.xz); leafy *= vec2(spot.r * overHill(spot.b, vFogWorld.y), spot.g); }',
  soil: /* glsl */ `{
    float meadow = wFbm(p.xz * 0.0055 + 3.0);
    // Dry grass in the open, dark moss where it is damp.
    col = mix(col, mix(vec3(0.115, 0.115, 0.042), vec3(0.24, 0.215, 0.09), grit), smoothstep(0.46, 0.66, meadow) * 0.75 * (1.0 - bare) * (1.0 - smoothstep(150.0, 330.0, p.y)));
    float dust = giantsSpot(p.xz).a;
    dust = smoothstep(0.35, 0.8, dust * 0.85 + (wNoise(p.xz * 0.06) - 0.5) * 0.7 + (grit - 0.5) * 0.35) * (1.0 - bare);
    col = mix(col, mix(vec3(0.16, 0.14, 0.095), vec3(0.42, 0.38, 0.29), smoothstep(0.3, 0.75, grit)), dust * 0.8);
  }`,
  high: '{ vec4 spot = giantsSpot(vFogWorld.xz); leafy.x *= overHill(spot.b, vFogWorld.y); }',
};

function drawLight(land, rock, trees) {
  const { step } = SPOT;
  const nx = SPOT.w / step;
  const nz = SPOT.d / step;
  const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  const [sx, sz, up] = [SUN_DIR.x / flat, SUN_DIR.z / flat, SUN_DIR.y / flat];
  const sun = new Float32Array(nx * nz).fill(1);
  // Bones: a ray from every spot toward the sun.
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = SPOT.x + (i + 0.5) * step;
      const z = SPOT.z + (j + 0.5) * step;
      const h = land.at(x, z) + 2;
      let s = 1;
      for (let t = 6; s > 0 && t < 1000; ) {
        const [px, py, pz] = [x + sx * t, h + up * t, z + sz * t];
        if (py > 480 || !rock.has(px, pz)) break;
        const d = rock.at(px, py, pz);
        s = Math.min(s, smoothstep(-0.02, 0.05, d / t));
        t += Math.max(7, d * 0.9);
      }
      sun[j * nx + i] = s;
    }
  }
  // Trees: their crowns as a pile of discs, each moved along the sun's way.
  for (const t of trees) {
    for (let k = 0; k < 13; k++) {
      const high = 0.04 + 0.075 * k;
      const r = TREE.tall * t.size * (high < 0.48 ? 0.035 : 0.2 * (1.04 - high) / 0.55 + 0.01);
      const away = (TREE.tall * t.size * high) / up;
      const [cx, cz] = [(t.x - sx * away - SPOT.x) / step - 0.5, (t.z - sz * away - SPOT.z) / step - 0.5];
      const n = Math.ceil(r / step) + 1;
      for (let j = Math.max(0, Math.floor(cz) - n); j <= Math.min(nz - 1, cz + n); j++) {
        for (let i = Math.max(0, Math.floor(cx) - n); i <= Math.min(nx - 1, cx + n); i++) {
          const o = j * nx + i;
          sun[o] = Math.min(sun[o], 0.12 + 0.88 * smoothstep(0.62, 1.12, (Math.hypot(i - cx, j - cz) * step) / (r + 5)));
        }
      }
    }
  }
  // Sky under the bones, and the mountains' shade, both on a rough grid.
  const G = 5;
  const wide = Math.ceil(nx / G) + 1;
  const deep = Math.ceil(nz / G) + 1;
  const rough = new Float32Array(wide * deep * 2);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < wide; i++) {
      const x = SPOT.x + i * G * step;
      const z = SPOT.z + j * G * step;
      const h = land.at(x, z);
      let hill = 0;
      for (let t = 40; t < 1250; t += 40) hill = Math.max(hill, land.at(x + sx * t, z + sz * t) - up * t);
      rough[(j * wide + i) * 2] = rock.has(x, z) && h < 300 ? rock.light(p.set(x, h + 3, z), n)[1] : 1;
      rough[(j * wide + i) * 2 + 1] = hill;
    }
  }
  const data = new Uint8Array(nx * nz * 4);
  const dust = (x, z) => (rock.has(x, z) ? 1 - smoothstep(0, 46, rock.at(x, land.at(x, z) + 4, z)) : 0);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [u, v] = [i / G, j / G];
      const [a, b] = [Math.floor(u), Math.floor(v)];
      const get = (k) => {
        const o = (b * wide + a) * 2 + k;
        const q = o + wide * 2;
        return (rough[o] * (1 - u + a) + rough[o + 2] * (u - a)) * (1 - v + b) + (rough[q] * (1 - u + a) + rough[q + 2] * (u - a)) * (v - b);
      };
      const o = j * nx + i;
      data.set([sun[o] * 255, get(0) * 255, Math.min(255, (get(1) / 600) * 255), 255 * dust(SPOT.x + (i + 0.5) * step, SPOT.z + (j + 0.5) * step)], o * 4);
    }
  }
  picture.value = new THREE.DataTexture(data, nx, nz);
  picture.value.magFilter = picture.value.minFilter = THREE.LinearFilter;
  picture.value.needsUpdate = true;
  return (x, z) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor((x - SPOT.x) / step)));
    const j = Math.min(nz - 1, Math.max(0, Math.floor((z - SPOT.z) / step)));
    return (data[(j * nx + i) * 4 + 2] / 255) * 600;
  };
}

// ---- Bones ----

// Old bone: brown and gray, split along the grain, black where rain runs down and green on top.
function boneMaterial() {
  return lit(new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0, envMapIntensity: 0.35 }), {
    name: 'bone',
    uniforms: shade.uniforms,
    head: `${BUMP}\n${HEAD}\n${/* glsl */ `
varying vec3 vGrain;
float relief;
float solidNoise(vec3 p) {
  float i = floor(p.z), f = fract(p.z);
  return mix(wNoise(p.xy + i * 17.3), wNoise(p.xy + (i + 1.0) * 17.3), f * f * (3.0 - 2.0 * f));
}`}`,
    vertexHead: 'attribute vec3 aGrain;\nvarying vec3 vGrain;',
    vertex: 'vGrain = aGrain;',
    colors: /* glsl */ `${shade.high}
{
  vec3 p = vFogWorld, g = vGrain;
  float far = length(vViewPosition);
  float up = inverseTransformDirection(normalize(vNormal), viewMatrix).y;
  float close = 1.0 - smoothstep(180.0, 620.0, far);
  float big = solidNoise(p * 0.018);
  float mid = solidNoise(p * 0.07 + 5.0);
  // Fibres along the bone.
  float fibre = solidNoise(vec3(g.z * 0.03, g.xy * 0.42));
  float fine = 0.5;
  if (close > 0.0) fine = mix(0.5, solidNoise(vec3(g.z * 0.09, g.xy * 1.35)), close);
  float pits = 0.5;
  if (far < 210.0) pits = mix(0.5, solidNoise(p * 1.45), 1.0 - smoothstep(80.0, 210.0, far));
  // Splits: narrow, along the fibres, and only in some places.
  float place = smoothstep(0.52, 0.7, solidNoise(vec3(g.z * 0.022, g.xy * 0.05) + 9.0));
  float split = 1.0 - smoothstep(0.0, 0.055, abs(solidNoise(vec3(g.z * 0.004, g.xy * 0.2) + 31.0) - 0.5) + (fine - 0.5) * 0.03);
  split *= place;
  vec3 col = mix(vec3(0.53, 0.495, 0.43), vec3(0.73, 0.71, 0.64), smoothstep(0.25, 0.75, big * 0.6 + fibre * 0.4));
  col = mix(col, vec3(0.52, 0.53, 0.5), smoothstep(0.45, 0.8, mid) * 0.4);
  col *= 0.82 + 0.2 * fine + 0.16 * pits;
  // Where the skin of the bone is gone the inside is brown and full of holes.
  float open = smoothstep(0.62, 0.72, solidNoise(p * 0.034 + 60.0) * 0.6 + mid * 0.2 + fibre * 0.2 + (fine - 0.5) * 0.16);
  col = mix(col, vec3(0.29, 0.225, 0.15) * (0.6 + 0.8 * pits), open * 0.7);
  float rain = smoothstep(0.5, 0.78, wNoise(vec2(p.x * 0.13 + p.z * 0.15, p.y * 0.012 + 4.0)) * 0.72 + mid * 0.28) * (1.0 - smoothstep(0.25, 0.8, abs(up)));
  col = mix(col, vec3(0.15, 0.14, 0.115), rain * 0.5);
  col = mix(col, vec3(0.055, 0.043, 0.03), split * 0.85 * (0.3 + 0.7 * close));
  // Dirt and damp in every hollow and near the ground.
  col *= mix(vec3(0.62, 0.6, 0.57), vec3(1.0), smoothstep(0.04, 0.45, vLight.y));
  float low = 1.0 - smoothstep(4.0, 52.0, p.y + (mid - 0.5) * 40.0);
  col = mix(col, vec3(0.12, 0.1, 0.058) * (0.7 + 0.6 * fine), low * 0.75);
  float moss = smoothstep(0.5, 0.72, up * 0.6 + big * 0.36 + (fine - 0.5) * 0.3 + (pits - 0.5) * 0.25 + low * 0.3 + 0.03);
  col = mix(col, mix(vec3(0.045, 0.066, 0.018), vec3(0.15, 0.175, 0.055), fine * 0.5 + pits * 0.5), moss * 0.92);
  relief = fine * 0.35 + fibre * 0.4 + mid * 1.1 + pits * (0.3 + open) - split * 1.7 - open * 1.2 + moss * 0.9;
  diffuseColor.rgb = col;
}`,
    normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(130.0, 620.0, length(vViewPosition))) * smoothstep(0.02, 0.3, dot(normal, normalize(vViewPosition))), -vViewPosition);',
  });
}

function addBones(scene, parts) {
  const material = boneMaterial();
  const pieces = new Map(); // the fine and the coarse surface of each piece
  for (const part of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setAttribute('aGrain', new THREE.BufferAttribute(part.extra, 3));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = part.step === 1;
    scene.add(mesh);
    const key = `${part.bx},${part.bz}`;
    if (!pieces.has(key)) pieces.set(key, { box: new THREE.Box3() });
    pieces.get(key).box.union(g.boundingBox);
    pieces.get(key)[part.step === 1 ? 'fine' : 'coarse'] = mesh;
  }
  return [...pieces.values()];
}

// The whole land from far away, in squares of 80 m.
function addFarLand(scene, land, material) {
  const w = land.nx + 1;
  const pos = [];
  const index = [];
  const STEP = 4;
  const across = land.nx / STEP + 1;
  for (let j = 0; j <= land.nz; j += STEP) {
    for (let i = 0; i <= land.nx; i += STEP) {
      const o = pos.length / 3;
      pos.push(land.area.x0 + i * 20, land.h[j * w + i], land.z(j));
      if (i && j) index.push(o - across - 1, o - 1, o - across, o - across, o - 1, o);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  scene.add(mesh);
  return mesh;
}

// Young trees that took root on the bones, on the brow, the shoulder blades and along the back.
function onBones(rock) {
  const rand = mulberry32(77);
  const list = [];
  const p = new THREE.Vector3();
  const spots = [...Object.values(SKULLS).map((s) => [...s.from(-50, 100, 0), 130 * s.size]), ...BLADES.map((b) => [b.x, b.y, b.z, 95]),
    ...[10560, 10700, 10900, 11100, 11300, 11460].map((x) => [x, 300, -6340, 60])];
  for (let tries = 0; tries < 900 && list.length < 60; tries++) {
    const [x, , z, r] = spots[tries % spots.length];
    const a = rand() * 6.28;
    const far = Math.sqrt(rand()) * r;
    const [px, pz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
    const y = rock.under(px, 540, pz);
    if (y < 90 || rock.normal(px, y, pz, p).y < 0.72) continue;
    if (list.some((t) => Math.hypot(t.x - px, t.z - pz) < 17)) continue;
    list.push({ x: px, y: y - 2, z: pz, size: 0.045 + 0.075 * rand() ** 2, turn: rand() * 6.28, tone: rand(), small: true });
  }
  return list;
}

export async function create({ scene, water, forest }) {
  const bones = await build('giants');
  const { rock } = bones;
  const land = new Ground(GIANTS);
  const trees = [...giantTrees(), ...onBones(rock)];
  const trunks = trunkField(trees);
  const hillShade = drawLight(land, rock, trees);
  const floor = groundMaterial(shade);
  const near = addGround(scene, land, floor);
  const far = addFarLand(scene, land, floor);
  const river = addStream(scene, land, water, 200, 576);
  const pieces = addBones(scene, bones.parts);
  const blocks = addTrees(scene, forest.needles, trees, shade);
  const ferns = addFerns(scene, forest.fernLeaf, land);
  let lush = true;
  let reach = TREES;

  const inside = (x, z) => x >= GIANTS.x0 && x < GIANTS.x1 && z >= GIANTS.z0 && z < GIANTS.z1;
  const _p = new THREE.Vector3();
  const box = new THREE.Box3(new THREE.Vector3(GIANTS.x0, 0, GIANTS.z0), new THREE.Vector3(GIANTS.x1, RIM, GIANTS.z1));
  return {
    area: GIANTS,
    start: { position: new THREE.Vector3(8950, 130, -6330), heading: -Math.PI / 2 },
    distance(x, y, z) {
      if (x < GIANTS.x0 - 40) return Infinity;
      const own = inside(x, z);
      const d = Math.min(own ? y - land.at(x, z) : Infinity, trunks(x, y, z));
      return own && rock.has(x, z) ? Math.min(d, rock.at(x, y, z)) : d;
    },
    ground(x, z, y) {
      if (!inside(x, z)) return -Infinity;
      return Math.max(land.at(x, z), rock.has(x, z) ? rock.under(x, Math.min(y, BONE_AREA.y1), z) : -Infinity);
    },
    light(x, y, z) {
      if (!inside(x, z)) return null;
      const [sun, sky] = rock.has(x, z) && y < BONE_AREA.y1 ? rock.light(_p.set(x, y, z), SUN_DIR) : [1, 1];
      const hill = hillShade(x, z);
      return [sun * (0.1 + 0.9 * smoothstep(hill - 26, hill + 34, y)), sky];
    },
    mist(p) {
      return 0.5 * smoothstep(8500, 9700, p.x) * smoothstep(14200, 13300, p.x) * (1 - smoothstep(2300, 3300, Math.abs(p.z + 6200))) * (1 - smoothstep(170, 470, p.y));
    },
    setDetail(high) {
      lush = high;
      reach = high ? TREES : TREES * 0.55;
    },
    update(camera) {
      const p = camera.position;
      const away = box.distanceToPoint(p);
      // Not from behind the forest, and not from behind the fjord's first bend.
      const seen = (p.x > INSIDE && p.z < -700) || p.y > RIM - 20;
      const mouth = throughMouth(p);
      const can = (b) => seen && mouth(b.min, b.max);
      const here = seen && away < LAND;
      for (const mesh of near) mesh.visible = here;
      far.visible = seen && !here;
      river.visible = seen && away < 6000;
      for (const { box: b, fine, coarse } of pieces) {
        const d = can(b) ? b.distanceToPoint(p) : Infinity;
        const close = d < FINE;
        if (fine) fine.visible = close || (!coarse && d < 9000);
        if (coarse) coarse.visible = !(close && fine) && d < 9000;
      }
      showTrees(blocks, p, (min, max) => seen && mouth(min, max), reach, shade.plain);
      ferns.visible = lush && seen && p.x > GIANTS.x0 - 250 && p.z < GIANTS.z1 + 60 && p.y < 420;
    },
  };
}
