// The gorge map: a forest on a plateau, a cliff with a waterfall, and a river gorge with five
// bridges below it. src/gorge-shape.js has the land, src/gorge-bridges.js the bridges and the
// openings you have to fly through.
import * as THREE from 'three';
import { fbm, smoothstep, mulberry32, coloredMerge, cloudLayer, hazeGlsl, GLSL_NOISE, SUN_DIR, SUN_GLOW, DEFAULT_LOOK, v3, c3 } from './world.js';
import { buildGrid, centerX, crackHalf, rimHalf, CRACK, PLATEAU, RIVER_TOP, RIM_Z } from './gorge-shape.js';
import { buildBridges, Kit, START, GATES, FINISH_Z } from './gorge-bridges.js';
import { Gate, addTunnel } from './gorge-dam.js';
import { DAM_Z, TUNNEL, room, section, underground } from './gorge-tunnel.js';
import { HEAPS, ROOF, pileTop, roofAt } from './gorge-heaps.js';
import { Run } from './run.js';
import { touchLand, touchBox, nearLand, slopeOf } from './impact.js';

const GORGE_LOOK = { ...DEFAULT_LOOK, sun: 3.4, ambient: 0.75, haze: '#c9d3d6', zenith: '#3b6896', hazeDensity: 0.00013, hazeFalloff: 0.0009 };

// Sun and sky light in the gorge, worked out once at load. For each spot of ground: the height
// below which the walls shade it, and how much sky it sees.
const SHADE = { x0: -620, z0: -4300, w: 1240, d: 5700, cell: 10 };
function bakeShade(groundHeight) {
  const nx = SHADE.w / SHADE.cell;
  const nz = SHADE.d / SHADE.cell;
  const data = new Uint16Array(nx * nz * 2);
  const half = THREE.DataUtils.toHalfFloat;
  const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const x = SHADE.x0 + (ix + 0.5) * SHADE.cell;
      const z = SHADE.z0 + (iz + 0.5) * SHADE.cell;
      const h = groundHeight(x, z);
      let shade = -60;
      for (let t = 12; t < 760; t += 13) shade = Math.max(shade, groundHeight(x + SUN_DIR.x * t, z + SUN_DIR.z * t) - SUN_DIR.y * t);
      let hidden = 0;
      for (const [dx, dz] of dirs) {
        let m = 0;
        for (const d of [14, 40, 95, 210]) m = Math.max(m, (groundHeight(x + dx * d, z + dz * d) - h) / d);
        hidden += m / Math.hypot(1, m);
      }
      const i = (iz * nx + ix) * 2;
      data[i] = half(shade);
      data[i + 1] = half(1 - 0.68 * (hidden / dirs.length));
    }
  }
  const map = new THREE.DataTexture(data, nx, nz, THREE.RGFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// In the tunnel the sun and sky are turned down for the jet. Everything outside is turned up by
// the same amount, so the light at the end stays bright.
const outside = { value: 1 };

// Every material on this map gets the baked light. colors is GLSL that may change diffuseColor,
// normals may bend `normal`. The world position is vFogWorld, from the haze code in world.js.
function shaded(material, shade, { vertexHead = '', vertex = '', head = '', colors = '', normals = '', rough = '', uniforms = {} } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uShade: { value: shade }, uOutside: outside }, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uShade;\nuniform float uOutside;\n${GLSL_NOISE}\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colors}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normals}`)
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
{
  vec2 suv = (vFogWorld.xz - vec2(${SHADE.x0.toFixed(1)}, ${SHADE.z0.toFixed(1)})) / vec2(${SHADE.w.toFixed(1)}, ${SHADE.d.toFixed(1)});
  vec2 rim = smoothstep(vec2(0.0), vec2(0.04), suv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - suv);
  float inside = rim.x * rim.y;
  vec2 baked = texture2D(uShade, suv).rg;
  float sunny = mix(1.0, smoothstep(-5.0, 9.0, vFogWorld.y - baked.r), inside);
  float open = mix(1.0, mix(baked.g, 1.0, 0.6 * smoothstep(0.0, 240.0, vFogWorld.y)), inside);
  sunny *= uOutside;
  open *= uOutside;
  reflectedLight.directDiffuse *= sunny;
  reflectedLight.directSpecular *= sunny;
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open;
}`);
  };
  // three shares programs between materials whose onBeforeCompile reads the same, and here they all do.
  material.customProgramCacheKey = () => vertexHead + vertex + head + colors + normals + rough;
  return material;
}

const BUMP = /* glsl */ `
vec3 bumped(vec3 n, float height, vec3 viewPos) {
  vec3 dx = dFdx(viewPos), dy = dFdy(viewPos);
  vec3 rx = cross(dy, n), ry = cross(n, dx);
  float det = dot(dx, rx);
  vec3 grad = dFdx(height) * rx + dFdy(height) * ry;
  return normalize(n - grad * sign(det) / max(abs(det), 0.0001));
}`;

// Layered rock on the walls, moss and grass where it is flat enough to hold soil.
function landMaterial(shade) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.4 });
  return shaded(m, shade, {
    // Wide patches change slowly, so they are worked out per vertex.
    vertexHead: `attribute float aRubble;\nvarying float vRubble;\nvarying float vWide;\n${GLSL_NOISE}`,
    vertex: 'vRubble = aRubble;\nvWide = wFbm((modelMatrix * vec4(position, 1.0)).xz * 0.009);',
    head: `${BUMP}\nvarying float vRubble;\nvarying float vWide;\nfloat relief, rocky;`,
    colors: /* glsl */ `{
  vec3 p = vFogWorld;
  vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float along = p.z + p.x * 0.83;
  float steep = 1.0 - clamp(up.y, 0.0, 1.0);
  float wide = vWide;
  float bend = wNoise(vec2(along * 0.011, p.y * 0.02)) * 26.0;
  float layer = wNoise(vec2(along * 0.012, (p.y + bend) * 0.13)) * 0.6 + wNoise(vec2(along * 0.05, (p.y + bend) * 0.42)) * 0.4;
  float crack = wNoise(vec2(along * 0.21, p.y * 0.028)) * 0.6 + wNoise(vec2(along * 0.6, p.y * 0.09)) * 0.4;
  float grit = mix(wNoise(p.xz * 0.55 + p.y * 0.4), wNoise(vec2(along * 0.4 + p.y * 0.3, p.y * 0.45 - along * 0.25)), smoothstep(0.4, 0.7, steep));
  // Small detail only up close. Farther away it would shimmer.
  float near = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));
  float chips = 0.0;
  if (near > 0.0) chips = near * (wNoise(vec2(along * 0.9 + p.y * 0.55, p.y * 0.75 - along * 0.4)) * 0.6 + wNoise(vec2(along * 1.9 - p.y * 1.3, p.y * 1.7 + along * 1.2)) * 0.4);
  relief = layer * 2.4 + crack * 2.0 + grit * 0.35 + chips * 0.55;
  rocky = smoothstep(0.2, 0.42, steep + (grit - 0.5) * 0.18 + (wide - 0.5) * 0.2);

  vec3 rock = mix(vec3(0.115, 0.108, 0.098), vec3(0.36, 0.325, 0.265), smoothstep(0.25, 0.75, layer));
  rock = mix(rock, vec3(0.30, 0.20, 0.125), 0.45 * smoothstep(0.55, 0.8, wNoise(vec2(along * 0.017, p.y * 0.012) + 7.0)));
  rock *= 0.55 + 0.75 * smoothstep(0.15, 0.6, crack);
  rock *= 1.0 + (chips - 0.5 * near) * 0.7;
  // Dark streaks where water runs down, and a wet foot by the river.
  float streak = smoothstep(0.6, 0.8, wNoise(vec2(along * 0.09, p.y * 0.006) + 31.0));
  rock *= 1.0 - 0.5 * streak;
  rock *= mix(0.42, 1.0, smoothstep(1.0, 9.0, p.y + (grit - 0.5) * 6.0));

  vec3 green = mix(vec3(0.042, 0.055, 0.03), vec3(0.115, 0.118, 0.06), smoothstep(0.3, 0.75, wide + (grit - 0.5) * 0.4));
  vec3 floorC = mix(vec3(0.05, 0.055, 0.03), vec3(0.10, 0.082, 0.05), grit); // needles under the trees
  green = mix(green, floorC, smoothstep(215.0, 238.0, p.y) * 0.6);
  // Loose gray stone, with no plants, on the rubble and at the foot of the walls.
  float loose = (1.0 - smoothstep(48.0, 74.0, p.y + (wide - 0.5) * 60.0));
  vec3 stones = mix(vec3(0.13, 0.125, 0.115), vec3(0.33, 0.31, 0.28), wNoise(p.xz * 0.28 + p.y * 0.2) * 0.6 + grit * 0.4);
  green = mix(green, stones, loose * 0.85);
  vec3 col = mix(green, rock, rocky);
  // Broken rock and concrete from the collapsed bridges.
  if (vRubble > 0.0) {
    // Seen from above on slopes, from the side on faces, so it never smears.
    vec2 q = steep < 0.62 ? p.xz : abs(up.x) > abs(up.z) ? p.zy : p.xy;
    float lump = wNoise(q * 0.17) * 0.45 + wNoise(q.yx * 0.43) * 0.33 + wNoise(q * 1.1) * 0.22;
    col = mix(col, mix(vec3(0.10, 0.097, 0.09), vec3(0.42, 0.40, 0.36), smoothstep(0.25, 0.72, lump)), vRubble);
    relief = mix(relief, lump * 5.0 + chips, vRubble);
    rocky = max(rocky, vRubble);
  }
  col = mix(col, vec3(0.62, 0.66, 0.70), smoothstep(560.0, 640.0, p.y + (wide - 0.5) * 220.0) * (1.0 - rocky * 0.6));
  col *= 0.85 + 0.3 * grit;
  diffuseColor.rgb = col;
}`,
    normals: 'normal = bumped(normal, relief * mix(0.25, 1.0, rocky) * (1.0 - smoothstep(120.0, 900.0, length(vViewPosition))), -vViewPosition);',
  });
}

function waterMaterial(shade, time) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, envMapIntensity: 1 });
  return shaded(m, shade, {
    uniforms: { uTime: time },
    vertexHead: 'attribute float aDepth;\nvarying float vDepth;',
    vertex: 'vDepth = aDepth;',
    head: /* glsl */ `${BUMP}
uniform float uTime;
varying float vDepth;
float ripple(vec2 p) {
  return wNoise(vec2(p.x * 0.09, p.y * 0.035 + uTime * 0.5)) * 0.6 + wNoise(vec2(p.x * 0.24, p.y * 0.12 + uTime * 0.9)) * 0.3
    + wNoise(p * 0.5 + vec2(uTime * 0.4, uTime * 1.2)) * 0.1;
}
float wave;`,
    colors: /* glsl */ `{
  wave = ripple(vFogWorld.xz);
  vec3 col = mix(vec3(0.035, 0.105, 0.095), vec3(0.012, 0.05, 0.055), smoothstep(1.0, 8.0, vDepth));
  float foam = (1.0 - smoothstep(0.2, 3.2, vDepth)) * smoothstep(0.42, 0.66, wave);
  foam += smoothstep(0.7, 0.84, wave) * 0.22; // small breaking waves
  diffuseColor.rgb = mix(col, vec3(0.6, 0.65, 0.64), clamp(foam, 0.0, 1.0));
}`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.35, smoothstep(150.0, 1800.0, length(vViewPosition)));',
    normals: 'normal = bumped(normal, wave * 1.5 * (1.0 - smoothstep(120.0, 1100.0, length(vViewPosition))), -vViewPosition);',
  });
}

// The land is drawn in pieces, so what is behind the camera is skipped.
function addLand(scene, grid, material) {
  const { cols, rows, us, zs, mid, heights, rubble, hole } = grid;
  const loose = new THREE.BufferAttribute(rubble, 1);
  const pos = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) pos.set([mid[r] + us[c], heights[r * cols + c], zs[r]], (r * cols + c) * 3);
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      if (hole(r, c)) index.push(a, a, a, a, a, a);
      else index.push(a, a + cols, a + 1, a + cols, a + cols + 1, a + 1);
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  whole.setIndex(index);
  whole.computeVertexNormals();
  const v = new THREE.Vector3();
  const PIECE_ROWS = 45;
  const cuts = [0, Math.floor(cols * 0.18), Math.ceil(cols * 0.82), cols - 1];
  for (let r0 = 0; r0 < rows - 1; r0 += PIECE_ROWS) {
    for (let k = 0; k < 3; k++) {
      const list = [];
      const box = new THREE.Box3();
      for (let r = r0; r < Math.min(rows - 1, r0 + PIECE_ROWS); r++) {
        for (let i = (r * (cols - 1) + cuts[k]) * 6; i < (r * (cols - 1) + cuts[k + 1]) * 6; i++) {
          list.push(index[i]);
          box.expandByPoint(v.fromArray(pos, index[i] * 3));
        }
      }
      const piece = new THREE.BufferGeometry();
      piece.setAttribute('position', whole.attributes.position);
      piece.setAttribute('normal', whole.attributes.normal);
      piece.setAttribute('aRubble', loose);
      piece.setIndex(list);
      piece.boundingBox = box;
      piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(piece, material);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}

// Water only where the ground is under it: the river, the lake, and the river on the plateau.
function addWater(scene, grid, material) {
  const { cols, rows, us, zs, mid, heights } = grid;
  const pos = [];
  const depth = [];
  const index = [];
  for (const [level, from, to, reach] of [[0, -Infinity, RIM_Z - 60, Infinity], [RIVER_TOP, RIM_Z - 6, Infinity, 60]]) {
    for (let r = 0; r < rows - 1; r++) {
      if (zs[r] < from || zs[r + 1] > to) continue;
      for (let c = 0; c < cols - 1; c++) {
        if (Math.abs(us[c]) > reach) continue;
        const corners = [[r, c], [r + 1, c], [r, c + 1], [r + 1, c + 1]];
        if (corners.every(([i, j]) => heights[i * cols + j] > level)) continue;
        const n = depth.length;
        for (const [i, j] of corners) {
          pos.push(mid[i] + us[j], level, zs[i]);
          depth.push(level - heights[i * cols + j]);
        }
        index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => Number(i % 3 === 1)), 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(index);
  const sea = new THREE.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2);
  sea.setAttribute('aDepth', new THREE.Float32BufferAttribute([60, 60, 60, 60], 1));
  const far = new THREE.Mesh(sea, material);
  far.position.y = -1.2;
  for (const mesh of [new THREE.Mesh(geo, material), far]) {
    mesh.renderOrder = -1;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// The river goes over the edge and down the ledges.
function addWaterfall(scene, groundHeight, shade, time) {
  const pos = [];
  const run = [];
  const index = [];
  const across = 15;
  let length = 0;
  let last = RIVER_TOP + 0.3;
  let k = 0;
  let base = RIM_Z - 100;
  for (let z = RIM_Z + 8; z > RIM_Z - 130; z -= 2) {
    let high = -Infinity;
    for (let u = -14; u <= 14; u += 7) high = Math.max(high, groundHeight(centerX(z) + u, z));
    const y = Math.max(0.4, Math.min(last, high + 1.6));
    length += Math.hypot(2, last - y);
    last = y;
    const wide = 21 + 5 * smoothstep(PLATEAU, 0, y);
    for (let i = 0; i <= across; i++) {
      const u = (i / across) * 2 - 1;
      pos.push(centerX(z) + u * wide, y + (1 - u * u) * 2.2 - 1.4, z);
      run.push(u, length);
    }
    if (k) {
      for (let i = 0; i < across; i++) {
        const b = k * (across + 1) + i;
        const a = b - across - 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    k++;
    if (y <= 0.4) {
      base = z;
      break;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, transparent: true, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(geo, shaded(m, shade, {
    uniforms: { uTime: time },
    vertexHead: 'attribute vec2 aRun;\nvarying vec2 vRun;',
    vertex: 'vRun = aRun;',
    head: 'uniform float uTime;\nvarying vec2 vRun;',
    colors: /* glsl */ `{
  float s = vRun.y - uTime * 34.0;
  float veil = wNoise(vec2(vRun.x * 9.0, s * 0.035)) * 0.5 + wNoise(vec2(vRun.x * 26.0, s * 0.07)) * 0.32 + wNoise(vec2(vRun.x * 60.0, s * 0.2)) * 0.18;
  float side = 1.0 - smoothstep(0.55, 1.0, abs(vRun.x) + (veil - 0.5) * 0.7);
  diffuseColor.rgb = mix(vec3(0.42, 0.52, 0.53), vec3(0.9, 0.94, 0.95), smoothstep(0.3, 0.65, veil));
  diffuseColor.a = side * smoothstep(0.12, 0.5, veil + 0.1) * smoothstep(1.0, 20.0, vRun.y + veil * 8.0 - 4.0); // starts softly at the edge
}`,
  })));
  return base;
}

// Spray hanging where the waterfall lands.
function addSpray(scene, base, time, haze) {
  const rand = mulberry32(88);
  const count = 34;
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const at = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const low = i < 24;
    at.set([centerX(base) + (rand() - 0.5) * 70, low ? 3 + rand() * 24 : 30 + rand() * 120, base + (low ? 25 - rand() * 80 : 6 + rand() * 24), low ? 34 + rand() * 40 : 22 + rand() * 20], i * 4);
  }
  geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  geo.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: time, ...haze },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 aAt;
      uniform float uTime;
      varying vec2 vUv;
      varying float vFade;
      varying float vSeed;
      varying float vHigh;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vSeed = aAt.x + aAt.y;
        vWorld = aAt.xyz + vec3(sin(uTime * 0.3 + vSeed) * 4.0, sin(uTime * 0.23 + vSeed * 2.0) * 3.0, 0.0);
        vec4 mv = viewMatrix * vec4(vWorld, 1.0);
        vFade = smoothstep(15.0, 120.0, -mv.z);
        vec2 off = position.xy * aAt.w * 1.25;
        mv.xy += off;
        // Height of this corner over the water, to thin out before cutting into it.
        vHigh = vWorld.y + viewMatrix[1][0] * off.x + viewMatrix[1][1] * off.y;
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      uniform vec3 hazeColor;
      uniform float hazeDensity;
      uniform float hazeFalloff;
      varying vec2 vUv;
      varying float vFade;
      varying float vSeed;
      varying float vHigh;
      varying vec3 vWorld;
      ${GLSL_NOISE}
      ${hazeGlsl('hazeColor', 'hazeDensity', 'hazeFalloff')}
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vUv * 2.0 - 1.0;
        float a = (1.0 - smoothstep(0.15, 1.0, length(p))) * wFbm(p * 1.6 + vSeed + uTime * 0.08);
        gl_FragColor = vec4(hazeMix(vec3(0.62, 0.68, 0.70), vWorld), a * a * 0.62 * vFade * smoothstep(0.0, 16.0, vHigh));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
}

// Trees stand on the plateau, thick along the river. All of them are solid.
function addTrees(scene, groundHeight, shade) {
  const pine = coloredMerge([
    [new THREE.CylinderGeometry(0.018, 0.03, 0.4, 5).translate(0, 0.2, 0), '#5b4632'],
    [new THREE.ConeGeometry(0.2, 0.42, 8).translate(0, 0.36, 0), '#ffffff'],
    [new THREE.ConeGeometry(0.155, 0.36, 8).translate(0, 0.57, 0), '#ffffff'],
    [new THREE.ConeGeometry(0.1, 0.32, 8).translate(0, 0.79, 0), '#ffffff'],
  ]);
  const rand = mulberry32(2024);
  const cells = new Map(); // for hits: cell to trees
  const pieces = new Map(); // for drawing: piece to trees
  const CELL = 24;
  const plant = (x, z, high) => {
    const y = groundHeight(x, z);
    if (y < PLATEAU - 45 || y > 480) return;
    const slope = Math.hypot(groundHeight(x + 5, z) - groundHeight(x - 5, z), groundHeight(x, z + 5) - groundHeight(x, z - 5)) / 10;
    if (slope > 0.75) return;
    const tree = { x, y: y - 1, z, h: high, r: high * (0.85 + rand() * 0.35), turn: rand() * 6.28, tone: 0.75 + rand() * 0.5 };
    const cell = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(tree);
    const piece = `${Math.floor(z / 420)},${Math.floor(x / 700)}`;
    if (!pieces.has(piece)) pieces.set(piece, []);
    pieces.get(piece).push(tree);
  };
  // Along the river before the cliff.
  for (let i = 0; i < 3600; i++) {
    const z = RIM_Z + 10 + rand() * 1750;
    const side = rand() < 0.5 ? -1 : 1;
    plant(centerX(z) + side * (38 + rand() ** 1.3 * 145), z, 24 + rand() * 15);
  }
  // Along the top of the gorge, and thinner farther out.
  for (let i = 0; i < 7000; i++) {
    const z = 2900 - rand() * 6700;
    const side = rand() < 0.5 ? -1 : 1;
    const start = z < RIM_Z ? rimHalf(z, side) + 4 : 180;
    const out = rand() ** 1.7 * 800;
    const x = centerX(z) + side * (start + out);
    if (fbm(x / 260, z / 260, 2, 99) < 0.4 && out > 40) continue;
    plant(x, z, 20 + rand() * 15);
  }
  const material = shaded(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), shade);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tint = new THREE.Color();
  const meshes = [];
  for (const trees of pieces.values()) {
    const mesh = new THREE.InstancedMesh(pine, material, trees.length);
    trees.forEach((t, i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.turn);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.r, t.h, t.r)));
      mesh.setColorAt(i, tint.setRGB(0.05 * t.tone, 0.088 * t.tone, 0.046 * t.tone));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    meshes.push(mesh);
  }

  // Is a ball touching a tree? The thin outer branches do not count.
  function hits(p, radius) {
    if (p.y > PLATEAU + 300 || p.y < PLATEAU - 60) return false;
    const reach = radius + 6;
    for (let cx = Math.floor((p.x - reach) / CELL); cx <= Math.floor((p.x + reach) / CELL); cx++) {
      for (let cz = Math.floor((p.z - reach) / CELL); cz <= Math.floor((p.z + reach) / CELL); cz++) {
        const list = cells.get(`${cx},${cz}`);
        if (!list) continue;
        for (const t of list) {
          const up = (p.y - t.y) / t.h;
          if (up < 0 || p.y - radius > t.y + t.h) continue;
          const wide = up < 0.17 ? 0.4 : 0.14 * t.r * Math.max(0, 1 - up);
          if (Math.hypot(p.x - t.x, p.z - t.z) < wide + radius) return { x: t.x, z: t.z, wide };
        }
      }
    }
    return false;
  }
  return { hits, meshes };
}

// The rubble over the two holes. Closed on all sides. Its ends are inside the pile on the ground.
// Returns boulders for its near face, so it looks as loose as the rest.
function addRoofs(scene, material, solids) {
  const rand = mulberry32(41);
  const rocks = [];
  for (const h of Object.values(HEAPS)) {
    const reach = h.wide + 14;
    const cols = Math.ceil((reach * 2) / 2);
    const face = (x, y) => ROOF.front + (pileTop(h, x) - y) * ROOF.batter; // the near side leans back
    // One ring per step across: up the near side, over the top, down the far side, back under.
    const UP = 22;
    const OVER = 8;
    const ring = 2 * (UP + OVER);
    const pos = [];
    for (let c = 0; c <= cols; c++) {
      const x = h.x - reach + (c / cols) * reach * 2;
      const low = roofAt(h, x);
      const top = Math.max(low + 2, pileTop(h, x));
      const front = face(x, low);
      for (let k = 0; k < ring; k++) {
        let y;
        let z;
        if (k < UP) [y, z] = [low + ((top - low) * k) / UP, 0];
        else if (k < UP + OVER) [y, z] = [top, (k - UP) / OVER];
        else if (k < 2 * UP + OVER) [y, z] = [top - ((top - low) * (k - UP - OVER)) / UP, 1];
        else [y, z] = [low, 1 - (k - 2 * UP - OVER) / OVER];
        const from = k < UP + OVER ? face(x, Math.min(y, top)) : front;
        const at = z === 0 ? from : from + (-ROOF.back - from) * z;
        const lump = (fbm(x / 9 + at / 11, y / 9 + at / 13, 3, 64) - 0.5) * 2;
        const under = k === 0 || k >= 2 * UP + OVER;
        pos.push(x, y + (under ? Math.abs(lump) * 1.2 : lump * 2), h.z + at + (z === 0 ? lump * 5 : z === 1 ? lump * 4 : 0));
      }
    }
    const index = [];
    for (let c = 0; c < cols; c++) {
      for (let k = 0; k < ring; k++) {
        const a = c * ring + k;
        const b = c * ring + ((k + 1) % ring);
        index.push(a, a + ring, b, b, a + ring, b + ring);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('aRubble', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);

    // What the jet hits: upright slices, in three layers because the near side leans.
    for (let c = 0; c < cols; c++) {
      const x0 = h.x - reach + (c / cols) * reach * 2;
      const x1 = x0 + (reach * 2) / cols;
      const low = Math.max(roofAt(h, x0), roofAt(h, x1)) + 0.4;
      const top = Math.min(pileTop(h, x0), pileTop(h, x1));
      for (let k = 0; k < 3 && top > low; k++) {
        const y0 = low + ((top - low) * k) / 3;
        const y1 = low + ((top - low) * (k + 1)) / 3;
        const min = new THREE.Vector3(x0, y0, h.z - ROOF.back + 1);
        const max = new THREE.Vector3(x1, y1, h.z + face(x0, y1) - 1);
        solids.push({ center: min.clone().add(max).multiplyScalar(0.5), half: max.clone().sub(min).multiplyScalar(0.5), inv: new THREE.Quaternion(), min, max });
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = h.x + (rand() - 0.5) * reach * 2;
      const low = roofAt(h, x) + 12; // clear of the bridge across the hole
      const top = pileTop(h, x);
      if (top < low) continue;
      const y = low + rand() * (top - low);
      rocks.push({ at: new THREE.Vector3(x, y, h.z + face(x, y)), size: 1.8 + rand() ** 3 * 7 });
    }
  }
  return rocks;
}

// Boulders on the rubble and along the river, so the slopes read as loose rock. All solid.
function addBoulders(scene, groundHeight, shade, solids, extra) {
  const rand = mulberry32(77);
  const rocks = [...extra];
  const drop = (x, z, size) => {
    const y = groundHeight(x, z);
    const steep = Math.hypot(groundHeight(x + 4, z) - groundHeight(x - 4, z), groundHeight(x, z + 4) - groundHeight(x, z - 4)) / 8;
    if (y > -3 && y < 175 && steep < 1.9) rocks.push({ at: new THREE.Vector3(x, y + size * 0.12, z), size });
  };
  for (const h of Object.values(HEAPS)) {
    for (let i = 0; i < 380; i++) {
      const dz = 150 - rand() * 240;
      const x = h.x + (rand() - 0.5) * 190;
      const size = 1.6 + rand() ** 3 * 7;
      // Small ones on the way in and out of the hole, none in it.
      const near = Math.abs(x - h.x) < h.wide + 14;
      if (!(near && Math.abs(dz) < 32)) drop(x, h.z + dz, near && Math.abs(dz) < 60 ? Math.min(size, 2) : size);
    }
  }
  for (let i = 0; i < 420; i++) {
    const z = RIM_Z - 100 - rand() * 2350;
    drop(centerX(z) + (rand() < 0.5 ? -1 : 1) * (36 + rand() * 16), z, 1.2 + rand() ** 3 * 5);
  }
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // The same corner always moves the same way, so no gaps open up.
    const k = 0.45 + 0.9 * fbm(pos.getX(i) * 2 + 9, pos.getY(i) * 2 + pos.getZ(i) * 3 + 9, 2, 3);
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.8, pos.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  const material = shaded(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true, envMapIntensity: 0.4 }), shade, {
    colors: 'diffuseColor.rgb *= 0.65 + 0.6 * wFbm(vFogWorld.xz * 0.5 + vFogWorld.y * 0.4);',
  });
  const mesh = new THREE.InstancedMesh(geometry, material, rocks.length);
  const m = new THREE.Matrix4();
  const tint = new THREE.Color();
  rocks.forEach(({ at, size }, i) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
    mesh.setMatrixAt(i, m.compose(at, q, new THREE.Vector3(size * (0.8 + rand() * 0.5), size * (0.6 + rand() * 0.4), size)));
    const g = 0.2 + rand() * 0.17;
    mesh.setColorAt(i, tint.setRGB(g, g * 0.96, g * 0.88));
    const half = new THREE.Vector3(size, size, size).multiplyScalar(0.62);
    solids.push({ center: at, half, inv: new THREE.Quaternion(), min: at.clone().sub(half), max: at.clone().add(half) });
  });
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

// Concrete and stone with stains, joints and grime instead of flat color. Returns name to material.
function bridgeMaterials(shade) {
  const worn = /* glsl */ `
  vec3 p = vFogWorld;
  vec3 n = abs(inverseTransformDirection(normalize(vNormal), viewMatrix));
  vec2 face = n.y > 0.6 ? p.xz : vec2(n.x > n.z ? p.z : p.x, p.y);
  float blot = wFbm(face * 0.11);
  float drip = wNoise(vec2(face.x * 0.75, face.y * 0.05)) * (1.0 - step(0.6, n.y));`;
  const materials = {
    concrete: [{ roughness: 0.9 }, `{${worn}
  vec2 pour = abs(fract(face / vec2(7.0, 3.2)) - 0.5);
  float joint = 1.0 - 0.28 * max(smoothstep(0.487, 0.497, pour.x), smoothstep(0.475, 0.492, pour.y));
  diffuseColor.rgb *= (0.62 + 0.62 * blot) * joint * (1.0 - 0.45 * smoothstep(0.5, 0.85, drip));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.06, 0.035), 0.75 * (1.0 - smoothstep(1.0, 7.0, p.y)));
}`],
    stone: [{ roughness: 0.95 }, `{${worn}
  float row = floor(face.y / 1.5);
  vec2 cell = vec2(face.x / 2.9 + 0.5 * mod(row, 2.0), face.y / 1.5);
  vec2 edge = abs(fract(cell) - 0.5);
  float gap = max(smoothstep(0.455, 0.49, edge.x), smoothstep(0.42, 0.48, edge.y));
  diffuseColor.rgb *= (0.66 + 0.5 * wHash(floor(cell) + row * 0.37)) * (0.68 + 0.55 * blot) * (1.0 - 0.5 * gap);
  diffuseColor.rgb *= 1.0 - 0.4 * smoothstep(0.5, 0.85, drip);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.075, 0.03), 0.6 * smoothstep(0.55, 0.75, blot) + 0.3 * (1.0 - smoothstep(1.0, 9.0, p.y)));
}`],
    steel: [{ roughness: 0.65, metalness: 0.25 }, `{${worn}
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.07, 0.035), 0.75 * smoothstep(0.52, 0.7, blot)) * (0.75 + 0.45 * drip);
}`],
    // The doors move, so their stains stick to the metal instead of the world.
    door: [{ roughness: 0.6, metalness: 0.3 }, `{
  vec2 face = vLocal.xy;
  float blot = wFbm(face * 0.13);
  float run = wNoise(vec2(face.x * 0.8, face.y * 0.045));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.075, 0.035), 0.8 * smoothstep(0.5, 0.68, blot * 0.6 + run * 0.4)) * (0.7 + 0.5 * run);
}`, { vertexHead: 'varying vec3 vLocal;', vertex: 'vLocal = position;', head: 'varying vec3 vLocal;' }],
    red: [{ roughness: 0.45, emissive: '#7a0a04', emissiveIntensity: 0.9 }, ''],
  };
  const made = {};
  return (name) => {
    if (made[name]) return made[name];
    const [look, colors, more] = materials[name] || [];
    made[name] = look ? shaded(new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.5, ...look }), shade, { colors, ...more })
      // Lamps glow. Signs reflect well, so they stay bright in the shade.
      : name === 'lamp' ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.5) })
        : name === 'beacon' ? new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.25) }) : new THREE.MeshBasicMaterial({ vertexColors: true });
    return made[name];
  };
}

function addBridges(scene, geometries, paint) {
  for (const [name, geometry] of Object.entries(geometries)) {
    const mesh = new THREE.Mesh(geometry, paint(name));
    mesh.castShadow = mesh.receiveShadow = name !== 'lamp' && name !== 'sign';
    scene.add(mesh);
  }
}

export function createGorgeWorld(scene, renderer) {
  const look = { ...GORGE_LOOK };
  scene.fog = new THREE.Fog(look.haze, look.hazeDensity, look.hazeFalloff);
  const time = { value: 0 };
  const haze = {
    hazeColor: { value: new THREE.Color(look.haze) },
    hazeDensity: { value: look.hazeDensity },
    hazeFalloff: { value: look.hazeFalloff },
  };

  const hemi = new THREE.HemisphereLight('#c3d6e6', '#4d4a3c', look.ambient);
  const sun = new THREE.DirectionalLight('#ffe9c9', look.sun);
  // Real shadows only near the jet. The gorge walls' shade is baked.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 700 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);

  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { zenith: { value: new THREE.Color(look.zenith) }, hazeColor: haze.hazeColor },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith;
      uniform vec3 hazeColor;
      varying vec3 vDir;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0);
        vec3 col = mix(hazeColor, zenith, pow(up, 0.5));
        if (d.y < 0.0) col = hazeColor * mix(1.0, 0.85, min(-d.y * 4.0, 1.0));
        float sd = max(dot(d, ${v3(SUN_DIR)}), 0.0);
        col = mix(col, ${c3(SUN_GLOW)}, pow(sd, 8.0) * 0.55 * (1.0 - 0.6 * up));
        col += ${c3(SUN_GLOW)} * pow(sd, 90.0) * 0.5;
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.99965, 0.9998, sd) * 14.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(25000, 32, 16), skyMaterial);
  sky.renderOrder = -1;
  scene.add(sky);

  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMaterial));
  const below = new THREE.Mesh(new THREE.CircleGeometry(390, 48), new THREE.MeshBasicMaterial({ color: '#3b3d36' }));
  below.rotation.x = -Math.PI / 2;
  below.position.y = -36;
  envScene.add(below);
  let envTarget = null;
  function bakeEnvironment() {
    if (!renderer.isWebGLRenderer) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromScene(envScene, 0, 0.1, 1000);
    pmrem.dispose();
    if (envTarget) envTarget.dispose();
    envTarget = next;
    scene.environment = next.texture;
  }
  bakeEnvironment();

  const grid = buildGrid();
  const { groundHeight } = grid;
  const shade = bakeShade(groundHeight);
  const land = landMaterial(shade);
  addLand(scene, grid, land);
  addWater(scene, grid, waterMaterial(shade, time));
  const base = addWaterfall(scene, groundHeight, shade, time);
  addSpray(scene, base, time, haze);
  const trees = addTrees(scene, groundHeight, shade);
  const { geometries, solids } = buildBridges();
  const paint = bridgeMaterials(shade);
  addBridges(scene, geometries, paint);
  const gate = new Gate(scene, Kit, paint, solids);
  const tunnel = addTunnel(scene, time);
  addBoulders(scene, groundHeight, shade, solids, addRoofs(scene, land, solids));
  const clouds = cloudLayer(scene, mulberry32(1337), look, haze, () => 0);
  const fullClouds = clouds ? clouds.count : 0;

  // Boxes by 50 m of river, so a check only looks at the bridge it is near.
  const SLICE = 50;
  const slices = new Map();
  for (const s of solids) {
    for (let i = Math.floor(s.min.z / SLICE); i <= Math.floor(s.max.z / SLICE); i++) {
      if (!slices.has(i)) slices.set(i, []);
      slices.get(i).push(s);
    }
  }
  const _p = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _q = new THREE.Quaternion();

  // Is a ball touching a bridge, the dam or the tunnel's walls?
  function boxHit(p, radius) {
    if (underground(p.x, p.y, p.z) && p.z < DAM_Z - 1 && room(p) < radius) return true;
    for (let i = Math.floor((p.z - radius) / SLICE); i <= Math.floor((p.z + radius) / SLICE); i++) {
      for (const s of slices.get(i) || []) {
        if (p.x < s.min.x - radius || p.x > s.max.x + radius || p.y < s.min.y - radius || p.y > s.max.y + radius) continue;
        _p.copy(p).sub(s.center).applyQuaternion(s.inv);
        const dx = Math.max(Math.abs(_p.x) - s.half.x, 0);
        const dy = Math.max(Math.abs(_p.y) - s.half.y, 0);
        const dz = Math.max(Math.abs(_p.z) - s.half.z, 0);
        if (dx * dx + dy * dy + dz * dz < radius * radius) return true;
      }
    }
    return false;
  }
  const insideBuilding = (p, radius) => boxHit(p, radius) || trees.hits(p, radius);

  // The same ball against everything solid, with the way out of it. For impact.js.
  const _side = { n: new THREE.Vector3(), depth: 0 };
  const _c = new THREE.Vector3();
  const roomAt = (x, y, z) => room(_c.set(x, y, z));
  function touch(p, r, hit, near) {
    const land = touchLand(p, r, hit, (x, z) => groundHeight(x, z, p.y));
    if (!near) return land;
    _side.depth = land ? hit.depth : 0;
    let found = false;
    if (underground(p.x, p.y, p.z) && p.z < DAM_Z - 1 && r - room(p) > _side.depth) {
      found = true;
      _side.depth = r - room(p);
      slopeOf(roomAt, p, _side.n, 0.3);
    }
    for (let i = Math.floor((p.z - r) / SLICE); i <= Math.floor((p.z + r) / SLICE); i++) {
      for (const s of slices.get(i) || []) {
        if (p.x < s.min.x - r || p.x > s.max.x + r || p.y < s.min.y - r || p.y > s.max.y + r) continue;
        _p.copy(p).sub(s.center).applyQuaternion(s.inv);
        if (!touchBox(_p.x, _p.y, _p.z, s.half.x, s.half.y, s.half.z, r, _side)) continue;
        _side.n.applyQuaternion(_q.copy(s.inv).invert());
        found = true;
      }
    }
    // Trees only count for the middle of the aircraft, their branches are soft.
    const t = r > 1 && trees.hits(p, r);
    if (t) {
      const far = Math.max(0.01, Math.hypot(p.x - t.x, p.z - t.z));
      if (t.wide + r - far > _side.depth) {
        found = true;
        _side.depth = t.wide + r - far;
        _side.n.set((p.x - t.x) / far, 0, (p.z - t.z) / far);
      }
    }
    if (found) {
      hit.n.copy(_side.n);
      hit.depth = _side.depth;
      hit.water = false;
    }
    return land || found;
  }

  // Bullets: where p0 to p1 first hits a bridge, or null.
  function buildingHit(p0, p1, out) {
    let best = 2;
    const z0 = Math.floor(Math.min(p0.z, p1.z) / SLICE);
    const z1 = Math.floor(Math.max(p0.z, p1.z) / SLICE);
    for (const s of z0 === z1 ? slices.get(z0) || [] : solids) {
      if (Math.max(p0.z, p1.z) < s.min.z || Math.min(p0.z, p1.z) > s.max.z || Math.max(p0.x, p1.x) < s.min.x
        || Math.min(p0.x, p1.x) > s.max.x || Math.max(p0.y, p1.y) < s.min.y || Math.min(p0.y, p1.y) > s.max.y) continue;
      _p.copy(p0).sub(s.center).applyQuaternion(s.inv);
      _d.copy(p1).sub(p0).applyQuaternion(s.inv);
      let t0 = 0;
      let t1 = 1;
      for (const k of ['x', 'y', 'z']) {
        const speed = Math.abs(_d[k]) < 1e-9 ? 1e-9 : _d[k];
        const a = (-s.half[k] - _p[k]) / speed;
        const b = (s.half[k] - _p[k]) / speed;
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 <= t1 && t0 < best) best = t0;
    }
    if (best <= 1) return out.copy(p0).lerp(p1, best);
    return underground(p1.x, p1.y, p1.z) && p1.z < DAM_Z - 1 && room(p1) < 0 ? out.copy(p1) : null;
  }

  const TONE = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping };
  function setLook(next) {
    const before = renderer.toneMapping;
    Object.assign(look, next);
    renderer.toneMapping = TONE[look.toneMapping] ?? THREE.NeutralToneMapping;
    renderer.toneMappingExposure = look.exposure;
    sun.intensity = look.sun;
    hemi.intensity = look.ambient;
    scene.fog.color.set(look.haze);
    scene.fog.near = look.hazeDensity;
    scene.fog.far = look.hazeFalloff;
    haze.hazeColor.value.set(look.haze);
    haze.hazeDensity.value = look.hazeDensity;
    haze.hazeFalloff.value = look.hazeFalloff;
    skyMaterial.uniforms.zenith.value.set(look.zenith);
    if (clouds) clouds.material.uniforms.opacity.value = look.cloudOpacity;
    if (renderer.toneMapping !== before) scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }
  setLook(look);

  const run = new Run(START, GATES, FINISH_Z);
  const LOCKED = GATES.findIndex((g) => g.tip); // the opening behind the gate
  run.onSpawn = (next) => {
    if (next <= LOCKED) gate.reset();
  };
  let dark = 0;

  return {
    noTargets: true,
    run,
    lock: gate, // what rockets and bombs can break
    step: (dt) => gate.step(dt),
    // Keeps the outside camera from going through a wall of the crack or the tunnel, or the roof of
    // a hole in the rubble.
    keepInside(p) {
      for (const h of Object.values(HEAPS)) {
        const out = Math.max(0, p.z - h.z - 24, h.z - ROOF.back - p.z);
        if (out > 12 || Math.abs(p.x - h.x) > h.wide + 10 || p.y > roofAt(h, p.x) + 9) continue;
        p.y = Math.min(p.y, roofAt(h, p.x) - 3 + out);
      }
      const dz = Math.abs(p.z - CRACK.z);
      if (dz < CRACK.long && p.y < 95) {
        const x = centerX(p.z);
        const side = crackHalf(dz) - 1;
        p.x = Math.min(x + side, Math.max(x - side, p.x));
      }
      if (!underground(p.x, p.y, p.z)) return;
      const y = section(p.z).y;
      for (let i = 0; i < 4; i++) {
        const short = 1.9 - room(p);
        const far = Math.hypot(p.x - TUNNEL.x, p.y - y);
        if (short <= 0 || far < 0.01) return;
        const k = Math.max(0, 1 - short / far);
        p.x = TUNNEL.x + (p.x - TUNNEL.x) * k;
        p.y = y + (p.y - y) * k;
      }
    },
    spawn: START,
    groundHeight,
    slopeAt: (x, z) => Math.hypot(groundHeight(x + 15, z) - groundHeight(x - 15, z), groundHeight(x, z + 15) - groundHeight(x, z - 15)) / 30,
    town: null,
    sites: [],
    rooftops: [],
    insideBuilding,
    touch,
    nearSolid: (p, reach) => nearLand(p, reach, (x, z) => groundHeight(x, z, p.y)) || insideBuilding(p, reach) || (underground(p.x, p.y, p.z) && room(p) < reach),
    buildingHit,
    sun,
    look,
    setLook,
    bakeEnvironment,
    // Trees are solid, so both modes draw all of them.
    setDetail(high) {
      if (clouds) clouds.count = Math.round(fullClouds * (high ? 1 : 0.6));
    },
    update(camera, focus) {
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - time.value);
      time.value = now;
      // Eyes get used to the dark in the tunnel, and the light outside is too bright for a moment.
      const deep = underground(focus.x, focus.y, focus.z)
        ? smoothstep(DAM_Z, DAM_Z - 70, focus.z) * smoothstep(TUNNEL.end, TUNNEL.end + 40, focus.z) : 0;
      dark += (deep - dark) * (1 - Math.exp(-dt * 3));
      const light = 1 - 0.86 * deep;
      outside.value = 1 / light;
      sun.intensity = look.sun * light;
      hemi.intensity = look.ambient * light;
      scene.environmentIntensity = light;
      renderer.toneMappingExposure = look.exposure * (1 + 0.4 * dark);
      tunnel.uJet.value.copy(focus);
      tunnel.uOpen.value = gate.open;
      sky.position.copy(camera.position);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(SUN_DIR, 300);
    },
  };
}
