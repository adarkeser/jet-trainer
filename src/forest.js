// Draws the giant forest, the second part of the giant map, and answers what a jet hits in it.
// src/forest-shape.js says where everything is. Trunks and special wood are solid, leaves are not.
// The land of giants (src/giants.js) uses the ground, the river and the trees from here too.
import * as THREE from 'three';
import { smoothstep, mulberry32, hazeGlsl, SUN_DIR } from './world.js';
import { TREE, WOOD_AREA, trees, trunk, trunkDistance, ground, edge, stream } from './forest-shape.js';
import { FOREST, RIM, plateau, fromForest, throughNeck } from './layout.js';
import { lit, leaves, noise, noiseMap, LEAVES, LEAF_LIGHT, NOISE, BUMP, DRY_GROUND, FOREST_FLOOR } from './lit.js';

const CELL = 20; // m between two points of the ground
const BLOCK = 480; // m, trees are drawn in squares of this size
const CLOSE = 400; // m, up to here trees have all their roots and branches
const PLAIN = 2300; // m, behind this a crown is only its core, in haze
const SIMPLE = 3500; // m, behind this a trunk has six sides
const NEAR_SMALL = 330; // m, up to here young trees have all their branches in the land of giants
const FAR_SMALL = 1500; // m, young trees are left out behind this

// ---- Ground ----

export class Ground {
  constructor(area = FOREST) {
    this.area = area;
    this.nx = (area.x1 - area.x0) / CELL;
    this.nz = (area.z1 - area.z0) / CELL;
    const w = this.nx + 1;
    this.h = new Float32Array(w * (this.nz + 1));
    for (let j = 0; j <= this.nz; j++) for (let i = 0; i < w; i++) this.h[j * w + i] = ground(area.x0 + i * CELL, this.z(j));
  }

  z(j) {
    return this.area.z0 + j * CELL;
  }

  // On the drawn triangles, so things stand on the ground you see.
  at(x, z) {
    const w = this.nx + 1;
    const fx = Math.min(this.nx - 1e-4, Math.max(0, (x - this.area.x0) / CELL));
    const fz = Math.min(this.nz - 1e-4, Math.max(0, (z - this.area.z0) / CELL));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const o = j * w + i;
    const [a, b, c, d] = [this.h[o], this.h[o + 1], this.h[o + w], this.h[o + w + 1]];
    return tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz);
  }
}

// shade: more GLSL for the light, see src/giants.js. The same goes for the other materials here.
export function groundMaterial(shade = null) {
  return lit(new THREE.MeshStandardMaterial({ roughness: 0.97, metalness: 0, envMapIntensity: 0.35 }), {
    name: 'floor',
    bare: true,
    head: `${BUMP}\n${DRY_GROUND}\n${FOREST_FLOOR}\nfloat lump;\n${shade?.head ?? ''}`,
    uniforms: shade?.uniforms,
    colors: /* glsl */ `${shade?.ground ?? ''}
{
  vec3 p = vFogWorld;
  float far = length(vViewPosition);
  float steep = 1.0 - clamp(inverseTransformDirection(normalize(vNormal), viewMatrix).y, 0.0, 1.0);
  // Far away the 2 m patterns are thinner than a pixel, so they turn into their average.
  float grit = 0.5;
  if (far < 1400.0) grit = mix(wNoise(p.xz * 0.42) * 0.55 + (far < 300.0 ? wNoise(p.xz * 1.5) * 0.45 : 0.225), 0.5, smoothstep(700.0, 1400.0, far));
  vec3 col = forestFloor(p, grit, lump);
  // Far up the sides the ground is seen through young trees.
  float wild = wNoise(p.xz * 0.03) * 0.5 + wNoise(p.xz * 0.11) * 0.5;
  col = mix(col, mix(vec3(0.03, 0.05, 0.018), vec3(0.085, 0.11, 0.04), wild), smoothstep(90.0, 240.0, p.y) * 0.8);
  float bare = smoothstep(0.24, 0.42, steep + (wild - 0.5) * 0.2);
  float layer = 0.5;
  if (bare > 0.0) {
    layer = wNoise(vec2((p.x + p.z) * 0.02, p.y * 0.12)) * 0.6 + wNoise(vec2((p.x - p.z) * 0.09, p.y * 0.3)) * 0.4;
    col = mix(col, mix(vec3(0.13, 0.105, 0.085), vec3(0.33, 0.25, 0.17), layer), bare);
  }
  // On top it becomes the plateau, with the same ground as the canyon's rock (rockMaterial).
  float top = smoothstep(430.0, 500.0, p.y + (wild - 0.5) * 60.0);
  if (top > 0.0) {
    float wide = wFbm(p.xz * 0.017 + 40.0);
    float bush;
    vec3 soil = dryGround(vec3(0.52, 0.375, 0.215), p, wide, bush);
    soil = mix(soil, vec3(0.105, 0.115, 0.055), bush * 0.72) * (0.84 + 0.32 * grit);
    col = mix(col, soil, top);
    bare *= 1.0 - top;
    lump = mix(lump, grit * 0.5 + bush * 1.3, top);
  }
  lump = mix(lump, layer * 2.0, bare);
  ${shade?.soil ?? ''}
  diffuseColor.rgb = col;
}`,
    normals: 'normal = bumped(normal, lump * (1.0 - smoothstep(120.0, 700.0, length(vViewPosition))), -vViewPosition);',
  });
}

export function addGround(scene, land, material) {
  const w = land.nx + 1;
  const pos = new Float32Array(land.h.length * 3);
  for (let j = 0; j <= land.nz; j++) for (let i = 0; i < w; i++) pos.set([land.area.x0 + i * CELL, land.h[j * w + i], land.z(j)], (j * w + i) * 3);
  const index = [];
  for (let j = 0; j < land.nz; j++) {
    for (let i = 0; i < land.nx; i++) {
      const a = j * w + i;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  whole.setIndex(index);
  whole.computeVertexNormals();
  const SIDE = 45;
  const meshes = [];
  const v = new THREE.Vector3();
  for (let j0 = 0; j0 < land.nz; j0 += SIDE) {
    for (let i0 = 0; i0 < land.nx; i0 += SIDE) {
      const list = [];
      const box = new THREE.Box3();
      for (let j = j0; j < Math.min(land.nz, j0 + SIDE); j++) {
        for (let n = (j * land.nx + i0) * 6; n < (j * land.nx + Math.min(land.nx, i0 + SIDE)) * 6; n++) {
          list.push(index[n]);
          box.expandByPoint(v.fromArray(pos, index[n] * 3));
        }
      }
      const piece = new THREE.BufferGeometry();
      piece.setAttribute('position', whole.attributes.position);
      piece.setAttribute('normal', whole.attributes.normal);
      piece.setIndex(list);
      piece.boundingBox = box;
      piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(piece, material);
      mesh.receiveShadow = true;
      scene.add(mesh);
      meshes.push(mesh);
    }
  }
  return meshes;
}

// The canyon's surface ends up to 10 m before the border. This strip lies just under it there.
function addSeam(scene, land, material) {
  const w = land.nx + 1;
  const pos = [];
  const index = [];
  for (let j = 0; j <= land.nz; j++) {
    const z = land.z(j);
    pos.push(FOREST.x0 - 24, ground(FOREST.x0 - 24, z) - 1.2, z, FOREST.x0, land.h[j * w], z);
    if (j) index.push(j * 2 - 2, j * 2, j * 2 - 1, j * 2 - 1, j * 2, j * 2 + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, material));
}

// from, to: the rows (12.5 m each) that can have water.
export function addStream(scene, land, material, from = 200, to = 376) {
  const { area } = land;
  const pos = [];
  const depth = [];
  const index = [];
  const STEP = 12.5;
  const ids = new Map();
  const corner = (i, j) => {
    const key = i * 8192 + j;
    if (!ids.has(key)) {
      const x = area.x0 + i * STEP;
      const z = area.z0 + j * STEP;
      ids.set(key, depth.length);
      pos.push(x, 0, z);
      depth.push(Math.max(0, -land.at(x, z)));
    }
    return ids.get(key);
  };
  for (let j = from; j < to; j++) {
    for (let i = 0; i < (area.x1 - area.x0) / STEP; i++) {
      const x = area.x0 + (i + 0.5) * STEP;
      const z = area.z0 + (j + 0.5) * STEP;
      const s = stream(x, z);
      if (s.off > s.river + 34) continue;
      const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
      index.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => Number(i % 3 === 1)), 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(new Float32Array(depth.length * 2).fill(1), 2));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// ---- Trees ----

const BARK = /* glsl */ `
float grainNoise(vec3 p) {
  float i = floor(p.z), f = fract(p.z);
  return mix(wNoise(p.xy + i * 17.3), wNoise(p.xy + (i + 1.0) * 17.3), f * f * (3.0 - 2.0 * f));
}
// g: place in the wood in m, y along the trunk.
vec3 bark(vec3 g, vec3 p, float up, float far, out float relief) {
  float close = 1.0 - smoothstep(150.0, 520.0, far);
  float ridge = grainNoise(vec3(g.xz * 0.36, g.y * 0.022)) * 0.65 + 0.175;
  if (close > 0.0) ridge = mix(ridge, ridge - 0.175 + grainNoise(vec3(g.xz * 0.95, g.y * 0.06)) * 0.35, close);
  float fine = 0.5;
  if (far < 160.0) fine = mix(0.5, grainNoise(vec3(g.xz * 2.6, g.y * 0.3)), 1.0 - smoothstep(60.0, 160.0, far));
  float deep = smoothstep(0.3, 0.62, ridge + (fine - 0.5) * 0.22);
  float old = wNoise(vec2(g.y * 0.018 + 3.0, g.x * 0.03 + g.z * 0.05));
  vec3 col = mix(vec3(0.045, 0.022, 0.016), mix(vec3(0.27, 0.115, 0.06), vec3(0.30, 0.215, 0.16), smoothstep(0.4, 0.75, old)), deep);
  col *= 0.78 + 0.44 * fine;
  float moss = smoothstep(0.45, 0.75, wNoise(p.xz * 0.09 + p.y * 0.05) + up * 0.7 + 0.32 * (1.0 - smoothstep(8.0, 95.0, p.y)) - 0.15 + (ridge - 0.5) * 0.35 + (fine - 0.5) * 0.3);
  col = mix(col, mix(vec3(0.045, 0.07, 0.016), vec3(0.13, 0.17, 0.04), fine * 0.6 + ridge * 0.5), moss * 0.85);
  relief = deep * 1.5 + fine * 0.35;
  return col;
}`;

export const barkMaterial = (grain, soft = false, shade = null) => lit(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }), {
  name: 'bark',
  bare: !grain, // special wood has its own light, for the dark inside
  soft,
  vertexHead: `varying vec3 vGrain;\nvarying float vCore;\n${grain ? 'attribute vec3 aGrain;' : 'attribute float aCore;'}`,
  vertex: grain ? 'vGrain = aGrain; vCore = 0.0;' : `vCore = aCore;
if (aCore > 0.5) {
  // Close up the core goes back into the trunk, far away it stands for the whole crown.
  float away = distance(cameraPosition.xz, instanceMatrix[3].xz);
  transformed.xz *= smoothstep(120.0, 300.0, away) + 0.5 * smoothstep(${((shade?.plain ?? PLAIN) * 0.65).toFixed(1)}, ${(shade?.plain ?? PLAIN).toFixed(1)}, away);
}
vGrain = position * length(instanceMatrix[1].xyz) + instanceMatrix[3].xyz * vec3(0.0, 0.37, 0.0);`,
  head: `${BUMP}\n${BARK}\nvarying vec3 vGrain;\nvarying float vCore;\nfloat relief;\n${shade?.head ?? ''}`,
  uniforms: shade?.uniforms,
  colors: `${shade?.high ?? ''}\n` + 'if (vCore > 0.5) { diffuseColor.rgb = mix(vec3(0.02, 0.034, 0.011), vec3(0.042, 0.075, 0.022), smoothstep(700.0, 2100.0, length(vViewPosition))) * (0.5 + wNoise(vFogWorld.xz * 0.16 + vFogWorld.y * 0.22)); relief = 0.0; } else diffuseColor.rgb = bark(vGrain, vFogWorld, inverseTransformDirection(normalize(vNormal), viewMatrix).y, length(vViewPosition), relief);',
  // Calmer where the trunk turns away, or its edge flickers white.
  normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(110.0, 480.0, length(vViewPosition))) * smoothstep(0.02, 0.4, dot(normal, normalize(vViewPosition))), -vViewPosition);',
});

// A trunk of a full grown tree, exactly the shape that trunkDistance checks. With it comes a dark core
// for the crown: it hides the branches behind it, so far fewer layers of leaves are drawn.
function trunkGeometry(rings, around, kind = '') {
  const pos = [];
  const index = [];
  const leaf = [];
  for (const y of rings) {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const r = trunk(Math.max(0, y), a);
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      leaf.push(0);
    }
  }
  const base = pos.length / 3;
  const N = around > 20 ? 14 : 7;
  const CORE = kind === 'bare' ? [] : kind === 'young' ? [[0.1, 0.02], [0.13, 0.42], [0.36, 0.33], [0.62, 0.19], [0.93, 0.02]]
    : kind === 'old' ? [[0.45, 0.02], [0.47, 0.16], [0.6, 0.27], [0.75, 0.26], [0.88, 0.16], [0.94, 0.02]] : [[0.6, 0.02], [0.475, 0.56], [0.53, 0.58], [0.68, 0.44], [0.83, 0.28], [0.955, 0.03]]; // height, reach
  CORE.forEach(([y, r], k) => {
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) / N) * Math.PI * 2;
      const lump = 1 + 0.16 * Math.sin((i % N) * 2.6 + k * 2.1);
      pos.push(Math.cos(a) * r * CROWN * lump, TREE.tall * y, Math.sin(a) * r * CROWN * lump);
      leaf.push(1);
      if (k && i < N) {
        const c = base + k * (N + 1) + i;
        const d = c - N - 1;
        index.push(d, c, d + 1, d + 1, c, c + 1);
      }
    }
  });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < around; i++) {
      const a = k * (around + 1) + i;
      const b = a + around + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCore', new THREE.Float32BufferAttribute(leaf, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const CROWN = 80; // m, how far the lowest branches of a full grown tree reach
// Branches as bent strips with a picture of needles. cross: a second strip through each, so they
// have some thickness from every side.
function crownGeometry(count, { long = 1, wide = 1, parts = 2, seed = 3, old = false, young = false } = {}) {
  const rand = mulberry32(seed);
  const pos = [];
  const uv = [];
  const nor = [];
  const index = [];
  const out = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = (i + rand()) / count; // 0 at the lowest branch, 1 at the top
    let y = TREE.tall * (0.49 + 0.5 * t ** 0.95);
    let a = i * 2.39996 + rand() * 0.7;
    let l = long * ((CROWN - (CROWN - 13) * t ** 1.3) * (0.7 + 0.5 * rand()) * smoothstep(-0.12, 0.14, t));
    if (old) {
      // Very old trees: no cone any more but clouds of branches with air between them, and a broken top.
      const cloud = Math.floor(t * 7.5);
      const c = cloud * 2.4 + (i % 3) * 2.2;
      a = c + (rand() - 0.5) * 1.5;
      y = TREE.tall * (0.4 + 0.075 * (cloud + 0.42 * rand() + 0.24 * (i % 3)));
      l = long * CROWN * (0.5 + 0.5 * Math.sin(Math.PI * (0.22 + 0.7 * t))) * (0.62 + 0.42 * rand()) * (0.78 + 0.26 * Math.sin(c * 5.3));
    }
    if (young) {
      y = TREE.tall * (0.1 + 0.89 * t); // branches down to the ground
      l = CROWN * (1.02 - 0.88 * t) * (0.7 + 0.45 * rand());
    }
    const lean = 0.2 - 0.36 * t + (rand() - 0.5) * 0.3;
    out.set(Math.cos(a), 0, Math.sin(a));
    side.set(-Math.sin(a), 0, Math.cos(a));
    const roll = (rand() - 0.5) * 0.9;
    for (const turn of [roll + 0.25, roll + 1.55]) {
      const from = pos.length / 3;
      for (let k = 0; k <= parts; k++) {
        const u = k / parts;
        // Out from the trunk, first up a little and then down with its weight.
        const drop = -l * (lean * u + 0.3 * u * u) + l * 0.12 * Math.sin(u * Math.PI);
        for (const s of [-1, 1]) {
          p.copy(out).multiplyScalar(3 + u * l).addScaledVector(side, s * l * 0.36 * wide * Math.cos(turn));
          pos.push(p.x, y + drop + s * l * 0.36 * wide * Math.sin(turn), p.z);
          uv.push(u, s * 0.5 + 0.5);
          n.copy(out).multiplyScalar(0.55).addScaledVector(up, 0.8).addScaledVector(side, s * 0.25).normalize();
          nor.push(n.x, n.y, n.z);
        }
      }
      for (let k = 0; k < parts; k++) {
        const o = from + k * 2;
        index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// One branch with needles, drawn once. fern: a softer leaf for the plants on the ground.
export function branchPicture(fern) {
  if (typeof document === 'undefined') return null; // headless tests
  const W = fern ? 512 : 1024;
  const c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d');
  const rand = mulberry32(fern ? 5 : 8);
  g.lineCap = 'round';
  const mid = W / 2;
  const stroke = (x0, y0, x1, y1, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const green = (light) => `hsl(${(fern ? 84 : 92) + rand() * 26}, ${30 + rand() * 18}%, ${light + rand() * 13}%)`;
  // A stem with twigs on both sides. deep: the twigs are small branches with needles themselves, so
  // a branch of 80 m looks like a hundred small ones.
  const frond = (x, y, a, long, half, deep) => {
    const n = deep ? 26 : Math.max(5, Math.round(long / (fern ? 5 : 5.5)));
    stroke(x, y, x + Math.cos(a) * long, y + Math.sin(a) * long, deep ? long * 0.013 : Math.max(1.4, long * 0.02), fern ? '#48521f' : '#3e2c1c');
    for (let i = 0; i < n; i++) {
      const t = (i + 0.6) / n;
      const s = i % 2 ? 1 : -1;
      const w = half * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8))) * (1 - t * 0.35) * (0.7 + rand() * 0.45);
      const [tx, ty] = [x + Math.cos(a) * long * t, y + Math.sin(a) * long * t];
      const b = a + s * (1.05 - t * 0.45 + (rand() - 0.5) * 0.35);
      if (deep) frond(tx, ty, b, w, w * 0.27, false);
      else stroke(tx, ty, tx + Math.cos(b) * w, ty + Math.sin(b) * w, fern ? 6 : 5, green(13 + 14 * t));
    }
  };
  if (fern) for (let i = 0; i < 3; i++) frond(4, mid, (i - 1) * 0.16, W * 0.95, W * 0.4, i === 1);
  else frond(0, mid, 0, W * 0.97, W * 0.47, true);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

const LEAF_ALPHA = /* glsl */ `{
  // Small pictures of thin needles lose them, so far away they get thicker again.
  vec2 fine = fwidth(vMapUv) * 700.0;
  diffuseColor.a *= 1.0 + 0.5 * clamp(log2(max(fine.x, fine.y)), 0.0, 5.0);
}`;
function leafMaterial(map, shade = null) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
  return lit(m, {
    name: 'leaf',
    bare: true,
    soft: true,
    // Leaves right at the camera are left out, or they hide the jet.
    head: shade?.head,
    uniforms: shade?.uniforms,
    colors: `${shade?.high ?? ''}\n${LEAF_ALPHA}\ndiffuseColor.a *= smoothstep(14.0, 62.0, length(vViewPosition));`,
    // Both sides of a branch take the light of the crown and not of the flat strip.
    normals: 'normal = normalize(vNormal);',
    // Sun from behind shines through.
    after: `float through = pow(max(dot(normalize((viewMatrix * vec4(${SUN_DIR.toArray().map((v) => v.toFixed(4)).join(', ')}, 0.0)).xyz), -normalize(vViewPosition)), 0.0), 3.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.5, 1.6, 0.6) * through * leafy.x;`,
  });
}

// The trees of a list, in blocks. showTrees picks how each block is drawn.
export function addTrees(scene, leafMap, list = trees(), shade = null) {
  const trunkMaterial = barkMaterial(false, false, shade);
  const farTrunk = barkMaterial(false, true, shade);
  const crownMaterial = leafMaterial(leafMap, shade);
  // Few triangles more for the big ones where there are only a few.
  const old = Boolean(shade?.old);
  const shapes = {
    close: { bark: trunkMaterial, trunk: trunkGeometry([-14, 0, 5, 11, 19, 30, 46, 70, 105, 160, 230, 300, TREE.tall], 49, old ? 'old' : ''), crown: crownGeometry(old ? 150 : 118, { old }) },
    far: { bark: farTrunk, trunk: trunkGeometry([-14, 0, 12, 34, 110, 240, TREE.tall], 12, old ? 'old' : ''), crown: crownGeometry(old ? 96 : 64, { long: 1.04, wide: old ? 1.3 : 1.2, parts: 1, old }) },
    small: { bark: farTrunk, trunk: trunkGeometry([0, 26, 240], 6, old ? 'young' : ''), crown: crownGeometry(old ? 34 : 26, { long: 0.95, wide: 1.6, parts: 1, seed: 6, young: old }) },
    // Young trees some way off. Only where there are thousands of them.
    tiny: old && { bark: farTrunk, trunk: trunkGeometry([0, 240], 4, 'bare'), crown: crownGeometry(15, { long: 1.02, wide: 2.3, parts: 1, seed: 9, young: true }) },
  };
  const blocks = new Map();
  for (const t of list) {
    const small = t.size < 0.26;
    const key = `${Math.floor(t.x / BLOCK)},${Math.floor(t.z / BLOCK)},${small}`;
    if (!blocks.has(key)) blocks.set(key, { small, list: [], box: new THREE.Box3() });
    const b = blocks.get(key);
    b.list.push(t);
    b.box.expandByPoint(new THREE.Vector3(t.x, t.y, t.z)).expandByPoint(new THREE.Vector3(t.x, t.y + TREE.tall * t.size, t.z));
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  const draw = (geometry, material, list, crown) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((t, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.turn);
      const w = t.size * (crown ? t.wide ?? 1 : 1);
      mesh.setMatrixAt(i, m.compose(at.set(t.x, t.y, t.z), q, scale.set(w, t.size, w)));
      if (crown) mesh.setColorAt(i, tint.setRGB(0.72 + 0.5 * t.tone, 0.86 + 0.32 * t.tone, 0.7 + 0.2 * t.tone));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  };
  const all = [...blocks.values()].map((b) => {
    const wood = b.list.filter((t) => !t.leaves);
    const make = (shape) => [
      ...(wood.length ? [draw(shape.trunk, shape.bark, wood, false)] : []),
      draw(shape.crown, crownMaterial, b.list, true),
    ];
    return b.small ? { ...b, small: make(shapes.small), tiny: old ? make(shapes.tiny) : null } : { ...b, small: null, close: make(shapes.close), far: make(shapes.far), simple: draw(shapes.small.trunk, farTrunk, wood.length ? wood : b.list, false) };
  });
  all.leafy = crownMaterial;
  return all;
}

// The same as throughNeck, for the mouth between the forest and the land of giants.
const MOUTH = { x: 9420, z: -6440, half: 1260 };
export function throughMouth(p) {
  if (p.y > RIM - 60 || Math.abs(p.x - MOUTH.x) < 350) return () => true;
  const side = Math.sign(p.x - MOUTH.x);
  // From the fjord (src/fjord.js) and the ways round it nothing on this side can be seen.
  if (side > 0 && p.z > -2300) return (min, max) => max.x > MOUTH.x;
  return (min, max) => {
    // Behind that many rows of trees nothing is left to see.
    if (side > 0 && max.x < 7300) return false;
    if (((side < 0 ? min.x : max.x) - MOUTH.x) * side > -300 || max.y > RIM - 20) return true;
    let low = Infinity;
    let high = -Infinity;
    for (const x of [min.x, max.x]) {
      for (const z of [min.z, max.z]) {
        const at = p.z + ((z - p.z) * (MOUTH.x - p.x)) / (x - p.x);
        low = Math.min(low, at);
        high = Math.max(high, at);
      }
    }
    return high > MOUTH.z - MOUTH.half && low < MOUTH.z + MOUTH.half;
  };
}

// seen(min, max): can a box be seen from p? reach: up to where trees have all their branches.
export function showTrees(blocks, p, seen, reach, plain = PLAIN) {
  for (const b of blocks) {
    const hidden = !seen(b.box.min, b.box.max);
    const d = hidden ? Infinity : b.box.distanceToPoint(p);
    if (b.small) {
      for (const mesh of b.small) mesh.visible = d < (b.tiny ? NEAR_SMALL : FAR_SMALL);
      if (b.tiny) for (const mesh of b.tiny) mesh.visible = d >= NEAR_SMALL && d < FAR_SMALL;
    }
    else {
      for (const mesh of b.close) mesh.visible = d < reach;
      for (const mesh of b.far) mesh.visible = d >= reach && d < Math.max(SIMPLE, plain) && (d < plain || mesh.material !== blocks.leafy);
      b.simple.visible = d >= Math.max(SIMPLE, plain) && !hidden;
    }
  }
}

function addWood(scene, parts) {
  const material = barkMaterial(true);
  const meshes = [];
  for (const part of parts) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setAttribute('aGrain', new THREE.BufferAttribute(part.extra, 3));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    scene.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

// ---- Small things round the camera. The same few hundred move along with it, so they cost the same
// everywhere. ----

function texture(data, w, h, format) {
  const t = new THREE.DataTexture(data, w, h, format, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function addFerns(scene, map, land) {
  const { area } = land;
  const heights = texture(Uint16Array.from(land.h, (h) => THREE.DataUtils.toHalfFloat(h)), land.nx + 1, land.nz + 1, THREE.RedFormat);
  const SIDE = 56;
  const STEP = 8.5;
  const leaf = new THREE.PlaneGeometry(1, 0.55, 2, 1).translate(0.5, 0, 0).rotateX(-Math.PI / 2);
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const g = leaf.clone().rotateZ(0.75 - (i % 2) * 0.3).rotateY((i / 6) * Math.PI * 2 + (i % 3) * 0.2);
    // The tips hang down.
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const r = Math.hypot(p.getX(k), p.getZ(k));
      p.setY(k, p.getY(k) - r * r * 0.75);
    }
    parts.push(g);
  }
  const g = new THREE.InstancedBufferGeometry();
  const count = parts[0].attributes.position.count;
  for (const name of ['position', 'uv']) g.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((x) => [...x.attributes[name].array]), name === 'uv' ? 2 : 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(parts.flatMap((x) => Array.from({ length: count }, (_, k) => [x.attributes.position.getX(k) * 0.4, 1, x.attributes.position.getZ(k) * 0.4]).flat()), 3));
  g.setIndex(parts.flatMap((x, i) => [...x.index.array].map((v) => v + i * count)));
  const cell = new Float32Array(SIDE * SIDE * 2);
  for (let i = 0; i < SIDE * SIDE; i++) cell.set([i % SIDE, Math.floor(i / SIDE)], i * 2);
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  g.instanceCount = SIDE * SIDE;
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
  const reach = (SIDE * STEP) / 2;
  const mesh = new THREE.Mesh(g, lit(m, {
    name: 'fern',
    bare: true,
    soft: true,
    uniforms: { uHeights: { value: heights } },
    vertexHead: /* glsl */ `attribute vec2 aCell;
uniform sampler2D uHeights;
float cellHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}`,
    vertex: /* glsl */ `{
  vec2 base = floor(cameraPosition.xz / ${STEP.toFixed(1)}) - ${(SIDE / 2).toFixed(1)};
  vec2 id = base + mod(aCell - base, ${SIDE.toFixed(1)});
  float a = cellHash(id), b = cellHash(id + 71.3), c = cellHash(id + 19.7);
  vec2 spot = (id + vec2(a, b)) * ${STEP.toFixed(1)};
  vec2 at = (spot - vec2(${area.x0.toFixed(1)}, ${area.z0.toFixed(1)})) / vec2(${(area.x1 - area.x0).toFixed(1)}, ${(area.z1 - area.z0).toFixed(1)});
  float h = texture2D(uHeights, at).r;
  float size = (3.2 + 6.8 * c * c) * smoothstep(${reach.toFixed(1)}, ${(reach * 0.7).toFixed(1)}, distance(spot, cameraPosition.xz));
  size *= step(4.0, h) * step(h, 260.0) * step(0.2, b) * step(0.003, at.x) * step(at.x, 1.0);
  float turn = a * 6.28;
  mat2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  transformed.xz = r * transformed.xz * size + spot;
  transformed.y = transformed.y * size + h;
}`,
    colors: LEAF_ALPHA,
    normals: 'normal = normalize(vNormal);',
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

// Seeds and dust in the air. They are what shows the speed between the far trunks.
function addDust(scene, haze) {
  const COUNT = 900;
  const BOX = 150;
  const rand = mulberry32(31);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: COUNT * 3 }, () => rand() * BOX), 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uLeaves: leaves, uNoise: noiseMap, uTime: { value: 0 }, uShow: { value: 0 }, uHigh: { value: 1000 }, ...haze },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uTime;
      uniform float uHigh;
      varying vec3 vWorld;
      varying float vFade;
      void main() {
        vec3 drift = vec3(uTime * 1.4, -uTime * 0.5, uTime * 0.8) + 2.0 * sin(uTime * 0.6 + position.yzx);
        vWorld = cameraPosition + mod(position + drift - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        vec4 mv = viewMatrix * vec4(vWorld, 1.0);
        float d = length(mv.xyz);
        vFade = smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX * 0.3).toFixed(1)}, d) * smoothstep(3.0, 10.0, d);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uHigh * 0.11 / d, 1.0, 7.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uShow;
      varying vec3 vWorld;
      varying float vFade;
      ${NOISE}
      ${LEAF_LIGHT}
      void main() {
        #include <logdepthbuf_fragment>
        float round = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * (0.14 + 0.8 * leafLight(vWorld).x), round * vFade * uShow * 0.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  scene.add(points);
  return m;
}

// Beams of sun through the gaps in the leaves, each one a strip that turns to the camera.
function addBeams(scene, forest) {
  const rand = mulberry32(404);
  const at = [];
  for (let tries = 0; tries < 90000 && at.length < 420 * 4; tries++) {
    const [x, z] = fromForest((rand() - 0.5) * 5200, -6500 - rand() * 5000);
    const h = forest.ground(x, z);
    if (h > 130) continue;
    const [sun] = forest.light(x, h + 4, z, true);
    const [cover] = forest.leaf(x, z);
    if (cover < 0.5 || sun < 0.86) continue;
    at.push(x, h, z, 9 + rand() * 13);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.instanceCount = at.length / 4;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uNoise: noiseMap, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aAt;
      varying vec2 vPos;
      varying float vFade;
      varying float vSeed;
      void main() {
        vec3 sun = vec3(${SUN_DIR.toArray().map((v) => v.toFixed(4)).join(', ')});
        vec3 p = aAt.xyz + sun * position.y * 400.0;
        vec3 side = normalize(cross(sun, cameraPosition - p));
        p += side * position.x * aAt.w;
        vPos = position.xy;
        vSeed = aAt.x;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        // Out of the way when we fly through, and gone in the mist far away.
        float d = distance(cameraPosition, aAt.xyz + sun * clamp(dot(cameraPosition - aAt.xyz, sun), 0.0, 400.0));
        vFade = smoothstep(18.0, 110.0, d) * smoothstep(1500.0, 500.0, d);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      varying vec2 vPos;
      varying float vFade;
      varying float vSeed;
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        float across = 1.0 - vPos.x * vPos.x;
        float streaks = 0.45 + 0.8 * wNoise(vec2(vPos.x * 3.0 + vSeed, uTime * 0.12 + vPos.y * 1.5));
        float a = across * across * streaks * smoothstep(0.0, 0.08, vPos.y) * smoothstep(1.0, 0.45, vPos.y) * vFade;
        gl_FragColor = vec4(vec3(1.0, 0.84, 0.52), a * 0.17);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  return mesh;
}

export class Forest {
  constructor(scene, { wood, water, time, haze }) {
    this.time = time;
    this.wood = wood.rock;
    this.land = new Ground();
    this.coverLeaves();
    const floor = groundMaterial();
    this.floor = addGround(scene, this.land, floor);
    addSeam(scene, this.land, floor);
    addStream(scene, this.land, water);
    const needles = this.needles = branchPicture(false);
    this.blocks = addTrees(scene, needles);
    this.special = addWood(scene, wood.parts);
    for (const mesh of [...this.floor, ...this.special]) mesh.geometry.computeBoundingBox();
    this.fernLeaf = branchPicture(true);
    this.ferns = addFerns(scene, this.fernLeaf, this.land);
    this.dust = addDust(scene, haze);
    this.beamMesh = addBeams(scene, this);
    this.beams = this.beamMesh.material;
  }

  // The picture of the leaves for the shaders, and the same numbers for the jet.
  coverLeaves() {
    const STEP = 30;
    const nx = LEAVES.w / STEP;
    const nz = LEAVES.d / STEP;
    const cover = new Float32Array(nx * nz);
    const top = new Float32Array(nx * nz);
    for (const t of trees()) {
      if (t.small) continue;
      const r = CROWN * 0.98 * t.size * (t.wide ?? 1);
      const reach = Math.max(r * 1.5, STEP * 1.2);
      const high = t.y + TREE.tall * t.size;
      const [ci, cj] = [(t.x - LEAVES.x) / STEP - 0.5, (t.z - LEAVES.z) / STEP - 0.5];
      const n = Math.ceil(reach / STEP);
      for (let j = Math.max(0, Math.floor(cj) - n); j <= Math.min(nz - 1, Math.ceil(cj) + n); j++) {
        for (let i = Math.max(0, Math.floor(ci) - n); i <= Math.min(nx - 1, Math.ceil(ci) + n); i++) {
          const share = 1 - smoothstep(0.35, 1, (Math.hypot(i - ci, j - cj) * STEP) / reach);
          const o = j * nx + i;
          cover[o] = 1 - (1 - cover[o]) * (1 - 0.92 * share);
          top[o] = Math.max(top[o], high * Math.min(1, share * 3));
        }
      }
    }
    // The shade of the cliff and the mountains round the valley.
    const height = new Float32Array(nx * nz);
    const spot = (i, j) => [LEAVES.x + (i + 0.5) * STEP, LEAVES.z + (j + 0.5) * STEP];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const [x, z] = spot(i, j);
        height[j * nx + i] = edge(x, z) > 120 ? plateau(x, z) : x < FOREST.x0 ? ground(x, z) : this.land.at(x, z);
      }
    }
    const data = new Uint16Array(nx * nz * 4);
    const half = THREE.DataUtils.toHalfFloat;
    const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const o = j * nx + i;
        let sun = 1;
        for (let s = 2; s < 34 && sun > 0; s++) {
          const x = Math.round(i + (SUN_DIR.x / flat) * s);
          const z = Math.round(j + (SUN_DIR.z / flat) * s);
          const up = height[o] + (SUN_DIR.y / flat) * s * STEP;
          const h = x < 0 || x >= nx || z < 0 || z >= nz ? RIM : height[z * nx + x];
          sun = Math.min(sun, smoothstep(-30, 30, up - h));
        }
        data.set([half(cover[o]), half(Math.max(1, top[o]) / 600), half(sun), half(1)], o * 4);
      }
    }
    leaves.value = texture(data, nx, nz, THREE.RGBAFormat);
    // At the borders the light goes on as it is.
    this.leafGrid = { nx, nz, STEP, cover, top };
  }

  // How closed the leaves are over a spot, and how high they reach.
  leaf(x, z) {
    const { nx, nz, STEP, cover, top } = this.leafGrid;
    const i = Math.floor((x - LEAVES.x) / STEP);
    const j = Math.floor((z - LEAVES.z) / STEP);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return [0, 1];
    return [cover[j * nx + i], Math.max(1, top[j * nx + i])];
  }

  // Sun and sky at a place, like leafLight in src/lit.js.
  light(x, y, z) {
    const [here, top] = this.leaf(x, z);
    const s = Math.max(0, 170 - y) / SUN_DIR.y;
    const [qx, qz] = [x + SUN_DIR.x * s, z + SUN_DIR.z * s];
    const [closed] = this.leaf(qx, qz);
    const under = 1 - smoothstep(top * 0.55, top, y);
    const gap = smoothstep(0.52, 0.66, noise(qx * 0.021, qz * 0.021) * 0.62 + noise(qx * 0.067, qz * 0.067) * 0.38 + (1 - closed) * 0.45);
    return [1 + (0.05 + 0.95 * gap - 1) * closed * under, 1 - 0.64 * here * under];
  }

  // How deep in the forest's air a camera is, 0 to 1.
  mist(p) {
    const inside = smoothstep(2460, 3960, p.x) * (1 - smoothstep(2500, 3400, Math.abs(p.z + 6400))) * smoothstep(9560, 8560, p.x);
    return inside * (1 - smoothstep(190, 430, p.y));
  }

  has(x, z) {
    return x >= FOREST.x0 && x < FOREST.x1 && z >= FOREST.z0 && z < FOREST.z1;
  }

  ground(x, z) {
    return this.land.at(x, z);
  }

  // m to the nearest trunk or special wood.
  distance(x, y, z) {
    const d = trunkDistance(x, y, z);
    return this.wood.has(x, z) && y > WOOD_AREA.y0 ? Math.min(d, this.wood.at(x, y, z)) : d;
  }

  woodUnder(x, y, z) {
    return this.wood.has(x, z) ? this.wood.under(x, Math.min(y, WOOD_AREA.y1), z) : -Infinity;
  }

  setDetail(high) {
    this.lush = high;
    this.reach = high ? CLOSE : CLOSE * 0.55;
  }

  update(camera) {
    const p = camera.position;
    const [neck, mouth] = [throughNeck(p), throughMouth(p)];
    showTrees(this.blocks, p, (min, max) => neck(min, max) && mouth(min, max), this.reach ?? CLOSE);
    for (const mesh of this.special) {
      const { min, max } = mesh.geometry.boundingBox;
      mesh.visible = neck(min, max) && mouth(min, max);
    }
    for (const mesh of this.floor) mesh.visible = p.x < 10300 || mouth(mesh.geometry.boundingBox.min, mesh.geometry.boundingBox.max);
    const inside = this.mist(p);
    this.dust.uniforms.uTime.value = this.beams.uniforms.uTime.value = this.time.value;
    this.ferns.visible = this.lush && p.x > FOREST.x0 - 250 && p.x < FOREST.x1 + 250 && p.y < 500;
    this.beamMesh.visible = p.x > FOREST.x0 - 1500 && p.x < FOREST.x1 + 1000 && p.y < 900;
    this.dust.uniforms.uShow.value = inside;
    this.dust.uniforms.uHigh.value = typeof innerHeight === 'undefined' ? 1000 : innerHeight * Math.min(devicePixelRatio, 2);
  }
}
