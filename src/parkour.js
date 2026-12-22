// Dusk parkour circuit: a continuous 7.2 km high-speed looping run over a twilight bay.
// 1) Three bridges to fly UNDER (giant suspension bridge, steel arch bridge, double-tier harbor bridge)
// 2) Sweeping 180-degree dusk skyscraper canyon with skybridges and a drift-friendly curve
// 3) Monumental hydro dam with a 940 m pitch-black tunnel and glowing red slalom pillars
// 4) Brutalist trench and stacked viaduct bridges curving smoothly back to the suspension bridge
import * as THREE from 'three';
import { WORLD, SUN_DIR } from './world.js';

export const PARKOUR_LOOK = {
  toneMapping: 'neutral',
  exposure: 1.02,
  sun: 2.35,
  ambient: 0.44,
  haze: '#383247',
  zenith: '#0c1528',
  hazeDensity: 0.00012,
  hazeFalloff: 0.0013,
  cloudOpacity: 0,
  bloom: 0.56,
};

const DUSK_SUN_DIR = SUN_DIR.clone();
const DUSK_GLOW = new THREE.Color('#ff8e53');
const DUSK_HORIZON = new THREE.Color('#8c4c4a');
const DARK_FOG = new THREE.Color('#030508');
const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
const c3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Procedural skyscraper facade: dark reflective glass with varied lit dusk office windows.
function skyscraperTextures() {
  if (typeof document === 'undefined') return { map: null, emissiveMap: null };
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  const glowCanvas = document.createElement('canvas');
  colorCanvas.width = glowCanvas.width = w;
  colorCanvas.height = glowCanvas.height = h;
  const ctx = colorCanvas.getContext('2d');
  const gctx = glowCanvas.getContext('2d');
  const rand = mulberry32(9021);

  ctx.fillStyle = '#151b26';
  ctx.fillRect(0, 0, w, h);
  gctx.fillStyle = '#000000';
  gctx.fillRect(0, 0, w, h);

  const cols = 16;
  const rows = 44;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const bandLit = rand() < 0.24 ? 0.54 : 0.16;
    ctx.fillStyle = r % 8 === 0 ? '#232a36' : '#1a212e';
    ctx.fillRect(0, y, w, rh * 0.34);

    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const lit = rand() < bandLit;
      ctx.fillStyle = lit ? '#46546a' : '#1d2738';
      ctx.fillRect(x + 2, y + rh * 0.36, cw - 4, rh * 0.56);
      if (lit) {
        const warm = rand() < 0.72;
        const b = 0.55 + rand() * 0.45;
        gctx.fillStyle = warm
          ? `rgb(${Math.round(255 * b)}, ${Math.round(196 * b)}, ${Math.round(118 * b)})`
          : `rgb(${Math.round(145 * b)}, ${Math.round(210 * b)}, ${Math.round(255 * b)})`;
        gctx.fillRect(x + 2.5, y + rh * 0.4, cw - 5, rh * 0.48);
      }
    }
  }

  const prep = (canvas, srgb) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: prep(colorCanvas, true), emissiveMap: prep(glowCanvas, true) };
}

// Dark reflective dusk water with warm sunset glitter.
function duskWaterMaterial(time) {
  return new THREE.ShaderMaterial({
    uniforms: {
      time,
      hazeColor: { value: new THREE.Color(PARKOUR_LOOK.haze) },
      hazeDensity: { value: PARKOUR_LOOK.hazeDensity },
      hazeFalloff: { value: PARKOUR_LOOK.hazeFalloff },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 hazeColor;
      uniform float hazeDensity;
      uniform float hazeFalloff;
      varying vec3 vWPos;
      #include <logdepthbuf_pars_fragment>
      float h2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vn(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x),
                   mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      vec3 hazeMix(vec3 col, vec3 wp) {
        vec3 ray = wp - cameraPosition;
        float dist = length(ray);
        vec3 dir = ray / max(dist, 0.001);
        float bdh = hazeFalloff * ray.y;
        float k = abs(bdh) > 0.0001 ? (1.0 - exp(-bdh)) / bdh : 1.0;
        float amount = hazeDensity * exp(-hazeFalloff * max(cameraPosition.y, 0.0)) * dist * k;
        float f = 1.0 - exp(-amount);
        float glow = pow(max(dot(dir, ${v3(DUSK_SUN_DIR)}), 0.0), 8.0) * 0.55;
        return mix(col, mix(hazeColor, ${c3(DUSK_GLOW)}, glow), f);
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vWPos.xz * 0.045;
        float t = time * 0.45;
        float w1 = vn(p + vec2(t, t * 0.6)) - vn(p - vec2(t * 0.5, t * 0.8));
        float w2 = vn(p * 2.4 - vec2(t * 1.1, -t * 0.7)) - 0.5;
        vec3 N = normalize(vec3(w1 * 0.14 + w2 * 0.07, 1.0, w2 * 0.12 - w1 * 0.06));
        vec3 V = normalize(cameraPosition - vWPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 deep = vec3(0.025, 0.04, 0.068);
        vec3 skyRefl = mix(vec3(0.11, 0.13, 0.22), vec3(0.46, 0.25, 0.24), clamp(fresnel * 1.2, 0.0, 1.0));
        vec3 col = mix(deep, skyRefl, 0.22 + 0.72 * fresnel);
        vec3 H = normalize(${v3(DUSK_SUN_DIR)} + V);
        float spec = pow(max(dot(N, H), 0.0), 160.0);
        col += ${c3(DUSK_GLOW)} * spec * 1.8;
        col = hazeMix(col, vWPos);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// Dusk sky dome: deep indigo overhead, dusty violet mid-sky, warm sunset horizon glow.
function duskSkyMaterial(zenithColor, hazeColor) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: zenithColor.clone() },
      hazeColor: { value: hazeColor.clone() },
    },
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
        vec3 band = mix(${c3(DUSK_HORIZON)}, hazeColor, smoothstep(0.0, 0.14, up));
        vec3 col = mix(band, zenith, pow(up, 0.45));
        if (d.y < 0.0) col = hazeColor * mix(0.85, 0.35, min(-d.y * 5.0, 1.0));
        float sd = max(dot(d, ${v3(DUSK_SUN_DIR)}), 0.0);
        col = mix(col, ${c3(DUSK_GLOW)}, pow(sd, 5.0) * 0.65 * (1.0 - 0.55 * up));
        col += ${c3(DUSK_GLOW)} * pow(sd, 64.0) * 0.7;
        col += vec3(1.0, 0.86, 0.68) * smoothstep(0.9994, 0.99975, sd) * 11.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _lp = new THREE.Vector3();
const _l0 = new THREE.Vector3();
const _l1 = new THREE.Vector3();

function makeOBB(cx, cy, cz, sx, sy, sz, yaw = 0, pitch = 0, roll = 0) {
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  const hasTilt = Math.abs(pitch) > 1e-5 || Math.abs(roll) > 1e-5;
  const hasYaw = Math.abs(yaw) > 1e-5;
  let invQ = null;
  let minX = cx - hx;
  let maxX = cx + hx;
  let minY = cy - hy;
  let maxY = cy + hy;
  let minZ = cz - hz;
  let maxZ = cz + hz;

  if (hasTilt) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    invQ = q.clone().invert();
    minX = minY = minZ = Infinity;
    maxX = maxY = maxZ = -Infinity;
    for (const dx of [-hx, hx]) {
      for (const dy of [-hy, hy]) {
        for (const dz of [-hz, hz]) {
          _p.set(dx, dy, dz).applyQuaternion(q);
          minX = Math.min(minX, cx + _p.x); maxX = Math.max(maxX, cx + _p.x);
          minY = Math.min(minY, cy + _p.y); maxY = Math.max(maxY, cy + _p.y);
          minZ = Math.min(minZ, cz + _p.z); maxZ = Math.max(maxZ, cz + _p.z);
        }
      }
    }
  } else if (hasYaw) {
    const c = Math.abs(Math.cos(yaw));
    const s = Math.abs(Math.sin(yaw));
    const ex = c * hx + s * hz;
    const ez = s * hx + c * hz;
    minX = cx - ex; maxX = cx + ex;
    minZ = cz - ez; maxZ = cz + ez;
  }

  return {
    cx, cy, cz, hx, hy, hz,
    yaw, hasYaw, hasTilt,
    cosY: hasYaw ? Math.cos(yaw) : 1,
    sinY: hasYaw ? Math.sin(yaw) : 0,
    invQ,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  };
}

function toLocal(p, b, out) {
  const dx = p.x - b.cx;
  const dy = p.y - b.cy;
  const dz = p.z - b.cz;
  if (b.hasTilt) return out.set(dx, dy, dz).applyQuaternion(b.invQ);
  if (b.hasYaw) return out.set(dx * b.cosY - dz * b.sinY, dy, dx * b.sinY + dz * b.cosY);
  return out.set(dx, dy, dz);
}

function sphereHitsOBB(p, r, b) {
  if (p.x < b.min[0] - r || p.x > b.max[0] + r || p.y < b.min[1] - r || p.y > b.max[1] + r || p.z < b.min[2] - r || p.z > b.max[2] + r) {
    return false;
  }
  toLocal(p, b, _lp);
  const dx = Math.max(-b.hx - _lp.x, 0, _lp.x - b.hx);
  const dy = Math.max(-b.hy - _lp.y, 0, _lp.y - b.hy);
  const dz = Math.max(-b.hz - _lp.z, 0, _lp.z - b.hz);
  return dx * dx + dy * dy + dz * dz < r * r;
}

function segmentHitsOBB(p0, p1, b) {
  toLocal(p0, b, _l0);
  toLocal(p1, b, _l1);
  let tmin = 0;
  let tmax = 1;
  const h = [b.hx, b.hy, b.hz];
  for (let a = 0; a < 3; a++) {
    const o = a === 0 ? _l0.x : a === 1 ? _l0.y : _l0.z;
    const d = (a === 0 ? _l1.x : a === 1 ? _l1.y : _l1.z) - o;
    if (Math.abs(d) < 1e-9) {
      if (o < -h[a] || o > h[a]) return -1;
      continue;
    }
    let t1 = (-h[a] - o) / d;
    let t2 = (h[a] - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

// Continuous racetrack centerline parameters:
// West straight (x = 0, z = +1100 -> -360): 3 bridges to fly UNDER.
// North semicircle (center (680, -360), R = 680): sweeping dusk skyscraper canyon.
// East straight (x = 1360, z = -360 -> +1100): hydro dam + 940 m pitch-black tunnel with slalom pillars.
// South semicircle (center (680, +1100), R = 680): brutalist concrete trench + stacked viaducts back to start.
export const LOOP = {
  cx: 680,
  R: 680,
  zNorth: -360,
  zSouth: 1100,
};

// Sample a point and tangent heading along the continuous closed loop (s in [0, totalLen)).
export function sampleLoop(s) {
  const straight = LOOP.zSouth - LOOP.zNorth; // 1460
  const arc = Math.PI * LOOP.R; // 2136.28
  const total = 2 * straight + 2 * arc;
  let d = ((s % total) + total) % total;

  if (d < straight) {
    // West straight northbound (-Z)
    return { x: 0, z: LOOP.zSouth - d, fx: 0, fz: -1, yaw: 0, zone: 'bridges' };
  }
  d -= straight;
  if (d < arc) {
    // North semicircle: angle a goes PI -> 0
    const a = Math.PI - (d / arc) * Math.PI;
    const fx = Math.sin(a);
    const fz = Math.cos(a);
    return {
      x: LOOP.cx + LOOP.R * Math.cos(a),
      z: LOOP.zNorth - LOOP.R * Math.sin(a),
      fx, fz,
      yaw: Math.atan2(-fx, -fz),
      zone: 'city',
    };
  }
  d -= arc;
  if (d < straight) {
    // East straight southbound (+Z)
    return { x: LOOP.cx * 2, z: LOOP.zNorth + d, fx: 0, fz: 1, yaw: Math.PI, zone: 'tunnel' };
  }
  d -= straight;
  // South semicircle: angle b goes 0 -> PI
  const b = (d / arc) * Math.PI;
  const fx = -Math.sin(b);
  const fz = Math.cos(b);
  return {
    x: LOOP.cx + LOOP.R * Math.cos(b),
    z: LOOP.zSouth + LOOP.R * Math.sin(b),
    fx, fz,
    yaw: Math.atan2(-fx, -fz),
    zone: 'viaducts',
  };
}

export function createParkourWorld(scene, renderer) {
  const look = { ...PARKOUR_LOOK };
  scene.fog = new THREE.Fog(look.haze, look.hazeDensity, look.hazeFalloff);
  const time = { value: 0 };

  const hemi = new THREE.HemisphereLight('#7887b4', '#1d1c26', look.ambient);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffb57e', look.sun);
  sun.position.copy(DUSK_SUN_DIR).multiplyScalar(1000);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 700 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const skyMaterial = duskSkyMaterial(new THREE.Color(look.zenith), new THREE.Color(look.haze));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(25000, 32, 16), skyMaterial);
  sky.renderOrder = -1;
  scene.add(sky);

  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMaterial));
  const envFloor = new THREE.Mesh(new THREE.CircleGeometry(390, 48), new THREE.MeshBasicMaterial({ color: '#141720' }));
  envFloor.rotation.x = -Math.PI / 2;
  envFloor.position.y = -36;
  envScene.add(envFloor);
  let envTarget = null;
  function bakeEnvironment() {
    if (!renderer || !renderer.isWebGLRenderer) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromScene(envScene, 0, 0.1, 1000);
    pmrem.dispose();
    if (envTarget) envTarget.dispose();
    envTarget = next;
    scene.environment = next.texture;
  }
  bakeEnvironment();

  const waterMat = duskWaterMaterial(time);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000).rotateX(-Math.PI / 2), waterMat);
  water.renderOrder = -1;
  scene.add(water);

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0.06, envMapIntensity: 0.35 });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, metalness: 0.04, envMapIntensity: 0.04 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.68, envMapIntensity: 0.85 });
  const facadeTex = skyscraperTextures();
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#c9d7ea',
    map: facadeTex.map,
    emissive: '#ffcf8a',
    emissiveMap: facadeTex.emissiveMap,
    emissiveIntensity: 1.25,
    roughness: 0.24,
    metalness: 0.72,
    envMapIntensity: 1.0,
  });

  const glowMat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), fog: false });
  const glowAmber = glowMat(2.2, 1.15, 0.25);
  const glowRed = glowMat(2.9, 0.22, 0.12);
  const glowCyan = glowMat(0.22, 1.95, 2.55);
  const glowWhite = glowMat(2.3, 2.2, 2.0);

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);

  function makeBatch(geo, mat, max, shadows = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.count = 0;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  const batches = {
    concrete: makeBatch(unitBox, concreteMat, 1400, true),
    dark: makeBatch(unitBox, darkConcreteMat, 700, false),
    steel: makeBatch(unitBox, steelMat, 1100, true),
    cable: makeBatch(unitCyl, steelMat, 600, false),
    amber: makeBatch(unitBox, glowAmber, 900, false),
    red: makeBatch(unitBox, glowRed, 900, false),
    cyan: makeBatch(unitBox, glowCyan, 900, false),
    white: makeBatch(unitBox, glowWhite, 300, false),
  };

  const sets = [];
  let activeSet = null;
  function beginZone() {
    activeSet = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], boxes: [] };
    sets.push(activeSet);
    return activeSet;
  }

  function addCollider(cx, cy, cz, sx, sy, sz, yaw = 0, pitch = 0, roll = 0) {
    const obb = makeOBB(cx, cy, cz, sx, sy, sz, yaw, pitch, roll);
    activeSet.boxes.push(obb);
    for (let a = 0; a < 3; a++) {
      activeSet.min[a] = Math.min(activeSet.min[a], obb.min[a]);
      activeSet.max[a] = Math.max(activeSet.max[a], obb.max[a]);
    }
  }

  function putBox(batch, cx, cy, cz, sx, sy, sz, { yaw = 0, pitch = 0, roll = 0, color = null, solid = true } = {}) {
    _e.set(pitch, yaw, roll, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(cx, cy, cz), _q, _s.set(sx, sy, sz));
    const idx = batch.count++;
    batch.setMatrixAt(idx, _m);
    if (color) batch.setColorAt(idx, _c.set(color));
    if (solid) addCollider(cx, cy, cz, sx, sy, sz, yaw, pitch, roll);
  }

  function putStanding(batch, cx, baseY, cz, sx, sy, sz, opts = {}) {
    putBox(batch, cx, baseY + sy * 0.5, cz, sx, sy, sz, opts);
  }

  const _up = new THREE.Vector3(0, 1, 0);
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  function putBeam(batch, p0, p1, diameter, color = '#475161') {
    _a.set(p0[0], p0[1], p0[2]);
    _b.set(p1[0], p1[1], p1[2]);
    const len = _a.distanceTo(_b);
    if (len < 0.1) return;
    _dir.subVectors(_b, _a).divideScalar(len);
    _q.setFromUnitVectors(_up, _dir);
    _p.addVectors(_a, _b).multiplyScalar(0.5);
    _m.compose(_p, _q, _s.set(diameter, len, diameter));
    const idx = batch.count++;
    batch.setMatrixAt(idx, _m);
    if (color) batch.setColorAt(idx, _c.set(color));
  }

  const glassGroup = new THREE.Group();
  scene.add(glassGroup);
  function addGlassTower(cx, baseY, cz, sx, sy, sz, yaw = 0) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    const uv = g.attributes.uv;
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(nrm.getX(i));
      const ny = Math.abs(nrm.getY(i));
      if (ny > 0.5) {
        uv.setXY(i, 0, 0);
      } else {
        const horiz = nx > 0.5 ? pos.getZ(i) : pos.getX(i);
        const vert = pos.getY(i);
        uv.setXY(i, horiz / 36, (vert + sy * 0.5) / 88);
      }
    }
    const mesh = new THREE.Mesh(g, glassMat);
    mesh.position.set(cx, baseY + sy * 0.5, cz);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    glassGroup.add(mesh);
    addCollider(cx, baseY + sy * 0.5, cz, sx, sy, sz, yaw, 0, 0);

    putStanding(batches.concrete, cx, baseY + sy, cz, sx * 0.94, 3.5, sz * 0.94, { yaw, color: '#2b313d' });
    if (sy > 210) {
      putStanding(batches.concrete, cx, baseY + sy + 3.5, cz, sx * 0.44, 11, sz * 0.44, { yaw, color: '#232833' });
      putBox(batches.red, cx, baseY + sy + 16.5, cz, 3.4, 3.4, 3.4, { solid: false });
    }
  }

  const darkZones = [];
  const tunnelLights = [];

  // ============================================================================
  // STRETCH 1: THREE HUGE BRIDGES TO FLY UNDER (x = 0, z = 760, 260, -240)
  // Crossing perpendicular East-West over the dark twilight bay!
  // ============================================================================
  beginZone();
  {
    // --- BRIDGE 1 (z = 760): Giant Golden-Gate / Bosphorus Style Suspension Bridge ---
    // Clear span between twin 265 m H-pylons: x = -210..+210 (420 m wide!), deck at y = 76 m (72 m under-clearance!).
    const bz1 = 760;
    const deckY1 = 76;
    const spanW1 = 1160;
    putBox(batches.concrete, 0, deckY1, bz1, spanW1, 7, 30, { color: '#3b414e' });
    for (const side of [-1, 1]) {
      putBox(batches.steel, 0, deckY1 + 2.5, bz1 + side * 15.5, spanW1, 8, 2.2, { color: '#4d5768' });
      putBox(batches.amber, 0, deckY1 + 6, bz1 + side * 14, spanW1 - 40, 1.1, 1.1, { solid: false });
    }
    // Glowing cyan under-deck strip marking the fast low-skim water channel!
    putBox(batches.cyan, 0, deckY1 - 4.2, bz1 + 15.5, 220, 1.8, 1.4, { solid: false });
    putBox(batches.cyan, 0, deckY1 - 4.2, bz1 - 15.5, 220, 1.8, 1.4, { solid: false });
    // Street lamps along the upper road deck.
    for (let lx = -520; lx <= 520; lx += 65) {
      putBox(batches.amber, lx, deckY1 + 12, bz1 + 13, 2.4, 1.2, 2.4, { solid: false });
      putBox(batches.amber, lx, deckY1 + 12, bz1 - 13, 2.4, 1.2, 2.4, { solid: false });
    }

    // Twin monumental H-pylons at x = -210 and x = +210 (legs sit at bz1 +/- 20 so the deck threads right through them).
    for (const px of [-210, 210]) {
      putStanding(batches.concrete, px, -4, bz1, 26, 22, 66, { color: '#2b303a' });
      for (const side of [-1, 1]) {
        putStanding(batches.steel, px, 18, bz1 + side * 20, 14, 248, 12, { color: '#5c6678' });
        putBox(batches.red, px, 270, bz1 + side * 20, 3.8, 4.8, 3.8, { solid: false });
      }
      // Cross-struts on each H-pylon (high above the deck + one below).
      putBox(batches.steel, px, 152, bz1, 12, 10, 42, { color: '#505a6a' });
      putBox(batches.steel, px, 246, bz1, 12, 12, 42, { color: '#505a6a' });
      putBox(batches.amber, px, 146, bz1 + 26.5, 10, 1.4, 1.0, { solid: false });
    }
    // End concrete approach piers at x = +/- 500.
    for (const px of [-500, 500]) {
      putStanding(batches.concrete, px, -4, bz1, 24, deckY1 + 2, 36, { color: '#2e333e' });
    }

    // Sweeping parabolic main suspension cables + vertical hangers (visual framing, non-solid).
    const suspY = (x) => {
      const ax = Math.abs(x);
      if (ax <= 210) {
        const u = ax / 210;
        return 92 + 166 * u * u;
      }
      const t = Math.min(1, (ax - 210) / 310);
      return 258 - 178 * t * t;
    };
    const cableSteps = 26;
    for (const side of [-1, 1]) {
      const cz = bz1 + side * 19;
      for (let i = 0; i < cableSteps; i++) {
        const x0 = -520 + (1040 * i) / cableSteps;
        const x1 = -520 + (1040 * (i + 1)) / cableSteps;
        const y0 = suspY(x0);
        const y1 = suspY(x1);
        putBeam(batches.cable, [x0, y0, cz], [x1, y1, cz], 2.2, '#4c5666');
        if (Math.abs(Math.abs(x0) - 210) > 18 && y0 > deckY1 + 10) {
          putBeam(batches.cable, [x0, deckY1 + 4, cz], [x0, y0, cz], 0.65, '#464f5e');
        }
      }
    }

    // --- BRIDGE 2 (z = 260): Monumental Steel Arch Bridge (angled 8 deg for dynamic sightline!) ---
    // Fly UNDER the 64 m deck over water, OR thread THROUGH the glowing 154 m steel arch above the deck!
    const bz2 = 260;
    const deckY2 = 64;
    const ang2 = 0.13;
    const cos2 = Math.cos(ang2);
    const sin2 = Math.sin(ang2);
    const b2pos = (lx, lz) => [lx * cos2 + lz * sin2, bz2 - lx * sin2 + lz * cos2];

    putBox(batches.concrete, 0, deckY2, bz2, 920, 6.5, 24, { yaw: ang2, color: '#393f4b' });
    putBox(batches.cyan, 0, deckY2 - 4, bz2 + 12.6, 200, 1.6, 1.2, { yaw: ang2, solid: false });
    putBox(batches.amber, 0, deckY2 + 5, bz2, 860, 1.1, 1.1, { yaw: ang2, solid: false });
    // Heavy concrete arch abutment piers at lx = +/- 168 (320 m wide center opening!).
    for (const lx of [-168, 168, -360, 360]) {
      const [px, pz] = b2pos(lx, 0);
      putStanding(batches.concrete, px, -4, pz, 22, deckY2 + 4, 34, { yaw: ang2, color: '#2f3541' });
    }
    // Twin soaring parabolic steel arch ribs rising to y = 158 m!
    const archSteps = 16;
    for (const side of [-1, 1]) {
      for (let i = 0; i < archSteps; i++) {
        const u0 = -1 + (2 * i) / archSteps;
        const u1 = -1 + (2 * (i + 1)) / archSteps;
        const x0 = u0 * 164;
        const x1 = u1 * 164;
        const y0 = 18 + 140 * (1 - u0 * u0);
        const y1 = 18 + 140 * (1 - u1 * u1);
        const [wx0, wz0] = b2pos(x0, side * 14);
        const [wx1, wz1] = b2pos(x1, side * 14);
        putBeam(batches.cable, [wx0, y0, wz0], [wx1, y1, wz1], 4.2, '#626d80');
        // Vertical suspender hangers between arch and deck.
        if (y0 > deckY2 + 10) {
          putBeam(batches.cable, [wx0, deckY2 + 3, wz0], [wx0, y0, wz0], 0.8, '#4a5464');
        }
        // Subtle glowing cyan arch crown lights.
        if (i % 2 === 0 && y0 > deckY2 + 20) {
          putBox(batches.cyan, wx0, y0 - 2.5, wz0, 2.2, 1.4, 2.2, { solid: false });
        }
      }
    }

    // --- BRIDGE 3 (z = -240): Double-Tier Harbor Bridge entering the Skyscraper City ---
    // Main fast line: BETWEEN lower deck (y=44) and upper deck (y=108). Hero line: UNDER the 44 m lower deck!
    const bz3 = -240;
    putBox(batches.concrete, 0, 44, bz3, 860, 5.5, 22, { color: '#373d49' });
    putBox(batches.concrete, 0, 108, bz3, 860, 7.5, 26, { color: '#414856' });
    putBox(batches.cyan, 0, 103.5, bz3 + 13.5, 210, 1.8, 1.2, { solid: false });
    putBox(batches.amber, 0, 40.5, bz3 + 11.5, 210, 1.5, 1.2, { solid: false });
    putBox(batches.amber, 0, 114, bz3, 820, 1.1, 1.1, { solid: false });
    // Massive flanking piers at x = +/- 126 (230 m wide clear center channel!).
    for (const px of [-126, 126, -280, 280]) {
      putStanding(batches.concrete, px, -4, bz3, 22, 114, 32, { color: '#2d333f' });
      putBox(batches.cyan, px + (px < 0 ? 11.6 : -11.6), 76, bz3 + 16.5, 1.4, 58, 1.2, { solid: false });
    }
  }

  // ============================================================================
  // STRETCH 2: SWEEPING 180-DEGREE DUSK SKYSCRAPER CANYON (North Semicircle)
  // Center (680, -360), R = 680 m -> clear curved avenue 164 m wide (r = 598..762 m)
  // ============================================================================
  beginZone();
  {
    const rand = mulberry32(5512);
    const cx = LOOP.cx;
    const cz = LOOP.zNorth;
    const R = LOOP.R;

    // Curved concrete waterfront embankments & glowing amber edge strips tracing the entire 180-deg curve.
    const bankSteps = 22;
    for (let i = 0; i < bankSteps; i++) {
      const a = Math.PI - ((i + 0.5) / bankSteps) * Math.PI;
      const yaw = a - Math.PI;
      const segIn = (Math.PI * 575) / bankSteps + 6;
      const segOut = (Math.PI * 785) / bankSteps + 6;

      // Inner seawall platform (r = 490..595)
      putStanding(batches.concrete, cx + Math.cos(a) * 542, -4, cz - Math.sin(a) * 542, 106, 16, segIn, { yaw, color: '#262b35' });
      // Outer seawall platform (r = 765..920)
      putStanding(batches.concrete, cx + Math.cos(a) * 842, -4, cz - Math.sin(a) * 842, 156, 16, segOut, { yaw, color: '#262b35' });
      // Continuous glowing amber canal edge lights leading your eye smoothly around the whole curve!
      putBox(batches.amber, cx + Math.cos(a) * 596, 13, cz - Math.sin(a) * 596, 1.5, 1.4, segIn * 0.92, { yaw, solid: false });
      putBox(batches.amber, cx + Math.cos(a) * 764, 13, cz - Math.sin(a) * 764, 1.5, 1.4, segOut * 0.92, { yaw, solid: false });
    }

    // Inner-ring front skyscrapers (outer edge at r <= 594 m, well clear of the 164 m canyon).
    const innerCount = 16;
    for (let i = 0; i < innerCount; i++) {
      const a = Math.PI - ((i + 0.5) / innerCount) * Math.PI;
      const yaw = a - Math.PI;
      const w = 58 + rand() * 18;
      const d = 66 + rand() * 18;
      const h = 215 + rand() * 175;
      const r = 592 - w * 0.5 - rand() * 10;
      addGlassTower(cx + Math.cos(a) * r, 12, cz - Math.sin(a) * r, w, h, d, yaw);
    }

    // Inner-city backdrop skyline cluster (filling the downtown peninsula inside the curve!).
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * 0.92 - (i / 11) * Math.PI * 0.84;
      const r = 415 + (i % 3) * 42;
      addGlassTower(cx + Math.cos(a) * r, 12, cz - Math.sin(a) * r, 68, 250 + rand() * 165, 68, a - Math.PI);
    }

    // Outer-ring front skyscrapers (inner edge at r >= 766 m, forming a towering curved canyon wall!).
    const outerCount = 20;
    for (let i = 0; i < outerCount; i++) {
      const a = Math.PI - ((i + 0.5) / outerCount) * Math.PI;
      const yaw = a - Math.PI;
      const w = 62 + rand() * 20;
      const d = 72 + rand() * 18;
      const h = 230 + rand() * 190;
      const r = 768 + w * 0.5 + rand() * 10;
      addGlassTower(cx + Math.cos(a) * r, 12, cz - Math.sin(a) * r, w, h, d, yaw);
    }
    // Outer skyline backdrop towers for deep dusk silhouette.
    for (let i = 0; i < 14; i++) {
      const a = Math.PI - ((i + 0.5) / 14) * Math.PI;
      const r = 900 + rand() * 45;
      addGlassTower(cx + Math.cos(a) * r, 12, cz - Math.sin(a) * r, 78, 220 + rand() * 160, 78, a - Math.PI);
    }

    // 4 Staggered High-Speed Skybridges crossing radially across the curved canyon!
    // Wide open below (y = 14..78 m) AND open sky above so you can skim under or hop over at 850+ km/h.
    const bridges = [
      { a: Math.PI * 0.86, y: 90, h: 12, d: 20, hint: 'under' },
      { a: Math.PI * 0.64, y: 132, h: 13, d: 22, hint: 'under' },
      { a: Math.PI * 0.38, y: 86, h: 12, d: 20, hint: 'under' },
      { a: Math.PI * 0.14, y: 126, h: 13, d: 22, hint: 'under' },
    ];
    for (const sb of bridges) {
      const yaw = sb.a - Math.PI;
      const bx = cx + Math.cos(sb.a) * R;
      const bz = cz - Math.sin(sb.a) * R;
      putBox(batches.steel, bx, sb.y, bz, 184, sb.h, sb.d, { yaw, color: '#3b4454' });
      const gy = sb.hint === 'over' ? sb.y + sb.h * 0.5 + 1.2 : sb.y - sb.h * 0.5 - 1.2;
      putBox(batches.cyan, bx, gy, bz, 158, 1.8, sb.d + 1.6, { yaw, solid: false });
      putBox(batches.amber, bx, sb.y, bz, 168, 2.2, sb.d + 1.2, { yaw, solid: false });
    }

    // Optional Cool-Hard "Hero Line": Glowing Twin-Tower Knife-Edge Gate tucked on the inside of the apex!
    // Main 130 m canyon stays wide open at r = 640..762; daring pilots can roll knife-edge through r = 602..634!
    {
      const a = Math.PI * 0.5;
      const bx = cx + Math.cos(a) * 638;
      const bz = cz - Math.sin(a) * 638;
      putStanding(batches.steel, bx, 12, bz, 12, 240, 26, { color: '#343c4b' });
      putBox(batches.cyan, bx, 120, bz - 14, 2.0, 190, 1.6, { solid: false });
      putBox(batches.cyan, bx, 120, bz + 14, 2.0, 190, 1.6, { solid: false });
    }
  }

  // ============================================================================
  // STRETCH 3: MONUMENTAL HYDRO DAM + 940 M PITCH-BLACK TUNNEL WITH SLALOM PILLARS
  // East Straight: x = 1360, z = -180..+760 heading South (+Z)
  // ============================================================================
  beginZone();
  {
    const tx = LOOP.cx * 2; // 1360
    const zIn = -180;
    const zOut = 760;
    const zMid = (zIn + zOut) * 0.5; // 290
    const tLen = zOut - zIn; // 940
    const halfW = 72; // 144 m clear width!
    const floorY = 18;
    const ceilY = 114; // 96 m clear height!
    const damColor = '#3d424b';
    const damButtress = '#2f343e';
    const darkWall = '#090c11';
    const darkRib = '#121721';

    // Monumental North Intake Hydro Dam Face at z = -180 (spanning x = 900..1820, height 340 m).
    // Split cleanly around the 144 m wide x 96 m tall dark tunnel mouth (x = 1288..1432, y = 18..114).
    putStanding(batches.concrete, 1094, -4, zIn - 24, 388, 344, 52, { color: damColor }); // West dam wing
    putStanding(batches.concrete, 1626, -4, zIn - 24, 388, 344, 52, { color: damColor }); // East dam wing
    putStanding(batches.concrete, tx, ceilY, zIn - 24, halfW * 2, 226, 52, { color: damColor }); // Lintel above portal
    putStanding(batches.concrete, tx, -4, zIn - 24, halfW * 2, floorY + 4, 52, { color: damColor }); // Sill below portal

    // Heavy brutalist buttresses across the front face of the dam (skipping the portal opening).
    for (let bx = 940; bx <= 1780; bx += 70) {
      if (bx > tx - halfW - 18 && bx < tx + halfW + 18) continue;
      putStanding(batches.concrete, bx, -4, zIn - 60, 16, 330, 32, { color: damButtress });
    }
    // Dam crest warning lights at y = 342 m.
    for (let bx = 930; bx <= 1790; bx += 85) {
      putBox(batches.red, bx, 344, zIn - 48, 3.6, 3.6, 3.6, { solid: false });
    }
    // Sweeping concrete intake funnel walls + blazing red entrance portal frame!
    putStanding(batches.concrete, tx - halfW - 14, 14, zIn - 70, 14, 106, 52, { yaw: -0.24, color: '#2b303a' });
    putStanding(batches.concrete, tx + halfW + 14, 14, zIn - 70, 14, 106, 52, { yaw: 0.24, color: '#2b303a' });
    putBox(batches.red, tx, ceilY + 1, zIn - 51, halfW * 2 + 8, 3.2, 2.6, { solid: false });
    putBox(batches.red, tx - halfW - 1, 66, zIn - 51, 3.2, 98, 2.6, { solid: false });
    putBox(batches.red, tx + halfW + 1, 66, zIn - 51, 3.2, 98, 2.6, { solid: false });

    // 940 m Enclosed Pitch-Black Concrete Bore (x = 1288..1432, y = 18..114, z = -180..+760).
    putBox(batches.dark, tx, floorY - 5, zMid, halfW * 2 + 32, 10, tLen, { color: darkWall });  // floor (top y = 18)
    putBox(batches.dark, tx, ceilY + 10, zMid, halfW * 2 + 32, 20, tLen, { color: darkWall });  // ceiling (bottom y = 114)
    putBox(batches.dark, tx - halfW - 10, 66, zMid, 20, 100, tLen, { color: darkWall });        // west wall (inner x = 1288)
    putBox(batches.dark, tx + halfW + 10, 66, zMid, 20, 100, tLen, { color: darkWall });        // east wall (inner x = 1432)
    // Massive concrete/mountain roof sitting cleanly above the tunnel ceiling (visual scale from outside).
    putStanding(batches.concrete, tx, ceilY + 22, zMid, 520, 205, tLen - 20, { color: '#282d36' });

    // Heavy structural dark ribs + pulsing red ceiling & wall lights every 72 m down the 940 m dark hall!
    for (let rz = zIn + 40; rz <= zOut - 40; rz += 72) {
      putBox(batches.dark, tx, ceilY - 2.5, rz, halfW * 2, 5, 7, { color: darkRib, solid: false });
      putBox(batches.dark, tx - halfW + 2, 66, rz, 4, 96, 7, { color: darkRib, solid: false });
      putBox(batches.dark, tx + halfW - 2, 66, rz, 4, 96, 7, { color: darkRib, solid: false });
      putBox(batches.red, tx, ceilY - 1.2, rz, 86, 1.3, 1.6, { solid: false });
      putBox(batches.red, tx - halfW + 4.5, 62, rz, 1.4, 30, 1.4, { solid: false });
      putBox(batches.red, tx + halfW - 4.5, 62, rz, 1.4, 30, 1.4, { solid: false });
      // Subtle amber floor guide strips along left and right fast lanes.
      putBox(batches.amber, tx - 36, floorY + 0.8, rz, 2.0, 0.8, 22, { solid: false });
      putBox(batches.amber, tx + 36, floorY + 0.8, rz, 2.0, 0.8, 22, { solid: false });
      tunnelLights.push(new THREE.Vector3(tx, ceilY - 12, rz));
    }

    // 3 COLOSSAL CENTRAL SLALOM PILLARS down the middle of the pitch-black hall!
    // 260 m clean entry from the dam mouth, then 240 m between pillars (64 m wide clear lanes on BOTH left and right!).
    for (const pz of [80, 320, 560]) {
      putStanding(batches.dark, tx, floorY, pz, 16, ceilY - floorY, 22, { color: '#141923' });
      // Glowing vertical red/amber edge strips on both sides of each pillar so you read them cleanly in the dark!
      for (const sx of [-8.6, 8.6]) {
        putBox(batches.red, tx + sx, 66, pz - 11.4, 1.6, 92, 1.4, { solid: false });
        putBox(batches.amber, tx + sx, 66, pz + 11.4, 1.4, 92, 1.2, { solid: false });
      }
      putBox(batches.red, tx, 66, pz - 11.6, 14, 3.0, 1.4, { solid: false });
    }

    // Monumental South Discharge Wall framing the exit arch cleanly at z = +760!
    putStanding(batches.concrete, 1140, -4, zOut + 22, 296, 335, 48, { color: damColor });
    putStanding(batches.concrete, 1580, -4, zOut + 22, 296, 335, 48, { color: damColor });
    putStanding(batches.concrete, tx, ceilY, zOut + 22, halfW * 2, 217, 48, { color: damColor });
    putStanding(batches.concrete, tx, -4, zOut + 22, halfW * 2, floorY + 4, 48, { color: damColor });
    putBox(batches.white, tx, ceilY + 1, zOut + 47, halfW * 2 + 8, 2.8, 2.2, { solid: false });

    // Dynamic pitch-black darkness volume covering the entire 940 m tunnel!
    darkZones.push({ minX: tx - halfW - 10, maxX: tx + halfW + 10, minY: 12, maxY: 122, minZ: zIn, maxZ: zOut, pad: 65, maxDark: 1 });
  }

  // ============================================================================
  // STRETCH 4: BRUTALIST TRENCH & STACKED VIADUCT BRIDGES (South Semicircle)
  // Center (680, +1100), R = 680 m -> sweeping smoothly 180 deg back to Bridge 1!
  // ============================================================================
  beginZone();
  {
    const cx = LOOP.cx;
    const cz = LOOP.zSouth;
    const R = LOOP.R;

    // Towering brutalist angled monolith buttress fins flanking the outside of the sweep (r = 815 m).
    const finCount = 15;
    for (let i = 0; i < finCount; i++) {
      const b = ((i + 0.5) / finCount) * Math.PI;
      const yaw = -b;
      const fx = cx + Math.cos(b) * 818;
      const fz = cz + Math.sin(b) * 818;
      const h = 155 + (i % 3) * 45;
      putStanding(batches.concrete, fx, -4, fz, 54, h, 26, { yaw, color: i % 2 ? '#343a45' : '#2d323c' });
      putBox(batches.amber, cx + Math.cos(b) * 789, h * 0.55, cz + Math.sin(b) * 789, 2.0, h * 0.72, 2.0, { yaw, solid: false });
    }

    // 3 Massive Brutalist Viaduct Bridges crossing radially over the sweeping bay (fly UNDER at 850 km/h!).
    const viaducts = [
      { b: Math.PI * 0.22, decks: [84], span: 440 },
      { b: Math.PI * 0.50, decks: [64, 126], span: 460 }, // Double-deck brutalist highway interchange!
      { b: Math.PI * 0.78, decks: [74], span: 440 },
    ];
    for (const v of viaducts) {
      const yaw = -v.b;
      const vx = cx + Math.cos(v.b) * R;
      const vz = cz + Math.sin(v.b) * R;
      const maxDeck = Math.max(...v.decks);
      for (const dy of v.decks) {
        putBox(batches.concrete, vx, dy, vz, v.span, 7.5, 28, { yaw, color: '#3b414e' });
        putBox(batches.cyan, vx, dy - 4.4, vz, 200, 1.8, 30, { yaw, solid: false });
        putBox(batches.amber, vx, dy + 4.8, vz, v.span - 24, 1.2, 1.2, { yaw, solid: false });
      }
      // Massive concrete piers flanking the 210 m wide clear sweeping channel!
      for (const dr of [-122, 122]) {
        const px = cx + Math.cos(v.b) * (R + dr);
        const pz = cz + Math.sin(v.b) * (R + dr);
        putStanding(batches.concrete, px, -4, pz, 22, maxDeck + 6, 32, { yaw, color: '#2b303a' });
        putBox(batches.cyan, cx + Math.cos(v.b) * (R + dr + (dr < 0 ? 12 : -12)), maxDeck * 0.5, cz + Math.sin(v.b) * (R + dr + (dr < 0 ? 12 : -12)), 1.6, maxDeck * 0.75, 1.6, { yaw, solid: false });
      }
    }

    // Optional Side-Quest Landmark (completely outside the main loop at x = 1170, z = 1860):
    // Huge open-through Brutalist Cooling Tower for anyone who wants to peel off and pull a Cobra climb!
    const tx = 1170;
    const tz = 1860;
    const rMid = 132;
    const topY = 310;
    const segs = 28;
    const segW = (2 * Math.PI * rMid) / segs + 1.8;
    putStanding(batches.concrete, tx, -4, tz, 300, 20, 300, { color: '#272c36' });
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const isPortal = Math.abs(Math.sin(a)) > 0.90; // open arches on BOTH North and South sides!
      const baseY = isPortal ? 112 : 16;
      const yaw = Math.atan2(Math.cos(a), Math.sin(a));
      putStanding(batches.concrete, tx + Math.cos(a) * rMid, baseY, tz + Math.sin(a) * rMid, segW, topY - baseY, 12, { yaw, color: i % 2 ? '#3c424e' : '#353b46' });
      putBox(batches.cyan, tx + Math.cos(a) * (rMid - 6), topY - 2, tz + Math.sin(a) * (rMid - 6), segW * 0.7, 2.2, 2.2, { yaw, solid: false });
    }
  }

  // ============================================================================
  // CONTINUOUS GLOWING COURSE RIBBON (water-skimming guide buoys around entire 7.2 km loop!)
  // Gives crystal-clear 1 km sightlines so you always feel the continuous flow.
  // ============================================================================
  {
    const straight = LOOP.zSouth - LOOP.zNorth;
    const arc = Math.PI * LOOP.R;
    const total = 2 * straight + 2 * arc;
    const spacing = 85;
    for (let s = 0; s < total; s += spacing) {
      const pt = sampleLoop(s);
      // Skip water markers inside the enclosed concrete tunnel (tunnel already has glowing lane strips).
      if (pt.zone === 'tunnel' && pt.z > -195 && pt.z < 775) continue;
      const batch = pt.zone === 'bridges' ? batches.cyan : pt.zone === 'city' ? batches.amber : batches.cyan;
      putBox(batch, pt.x, 4.5, pt.z, 2.4, 1.2, 24, { yaw: pt.yaw, solid: false });
    }
  }

  // Distant dark silhouette islands around the horizon so the dusk bay feels huge.
  {
    const rand = mulberry32(7712);
    const farMat = new THREE.MeshBasicMaterial({ color: '#1b1d2b' });
    const farMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), farMat, 40);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2 + rand() * 0.12;
      const dist = 3900 + rand() * 1400;
      const r = 460 + rand() * 580;
      const h = 190 + rand() * 360;
      _m.compose(_p.set(LOOP.cx + Math.cos(a) * dist, h * 0.45 - 20, 370 + Math.sin(a) * dist), _q.setFromAxisAngle(_up, rand() * 6.28), _s.set(r, h, r));
      farMesh.setMatrixAt(i, _m);
    }
    farMesh.instanceMatrix.needsUpdate = true;
    scene.add(farMesh);
  }

  for (const mesh of Object.values(batches)) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  // 3 local moving PointLights that snap to the 3 nearest ceiling lights inside the dark tunnel!
  const localLights = [
    new THREE.PointLight('#ff4824', 0, 240, 1.5),
    new THREE.PointLight('#ff9b42', 0, 240, 1.5),
    new THREE.PointLight('#ff4824', 0, 240, 1.5),
  ];
  for (const pl of localLights) scene.add(pl);

  // Subtle landmark pins (shown in HUD only when > 1 km away).
  const sites = [
    { kind: '1 Bridges', x: 0, z: 760, h: 255, r: 120 },
    { kind: '2 Skyline Curve', x: 680, z: -1040, h: 240, r: 140 },
    { kind: '3 Dark Tunnel', x: 1360, z: -180, h: 160, r: 120 },
    { kind: '4 Viaduct Sweep', x: 680, z: 1780, h: 140, r: 140 },
  ];

  const TONE = {
    neutral: THREE.NeutralToneMapping,
    agx: THREE.AgXToneMapping,
    aces: THREE.ACESFilmicToneMapping,
  };

  let curDark = 0;
  const baseHaze = new THREE.Color(look.haze);
  const tmpFog = new THREE.Color();

  function setLook(next) {
    const toneBefore = renderer ? renderer.toneMapping : null;
    Object.assign(look, next);
    baseHaze.set(look.haze);
    if (renderer) {
      renderer.toneMapping = TONE[look.toneMapping] ?? THREE.NeutralToneMapping;
      renderer.toneMappingExposure = look.exposure;
    }
    sun.intensity = look.sun;
    hemi.intensity = look.ambient;
    scene.fog.color.copy(baseHaze);
    scene.fog.near = look.hazeDensity;
    scene.fog.far = look.hazeFalloff;
    waterMat.uniforms.hazeColor.value.copy(baseHaze);
    waterMat.uniforms.hazeDensity.value = look.hazeDensity;
    waterMat.uniforms.hazeFalloff.value = look.hazeFalloff;
    skyMaterial.uniforms.zenith.value.set(look.zenith);
    skyMaterial.uniforms.hazeColor.value.copy(baseHaze);
    if (renderer && renderer.toneMapping !== toneBefore) {
      scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    }
  }
  setLook(look);

  function groundHeight() {
    return WORLD.seaFloor;
  }

  function slopeAt() {
    return 0;
  }

  function buildingHit(p0, p1, out) {
    let best = 2;
    const minX = Math.min(p0.x, p1.x);
    const maxX = Math.max(p0.x, p1.x);
    const minY = Math.min(p0.y, p1.y);
    const maxY = Math.max(p0.y, p1.y);
    const minZ = Math.min(p0.z, p1.z);
    const maxZ = Math.max(p0.z, p1.z);
    for (const set of sets) {
      if (maxX < set.min[0] || minX > set.max[0] || maxY < set.min[1] || minY > set.max[1] || maxZ < set.min[2] || minZ > set.max[2]) {
        continue;
      }
      for (const b of set.boxes) {
        if (maxX < b.min[0] || minX > b.max[0] || maxY < b.min[1] || minY > b.max[1] || maxZ < b.min[2] || minZ > b.max[2]) continue;
        const t = segmentHitsOBB(p0, p1, b);
        if (t >= 0 && t < best) best = t;
      }
    }
    return best <= 1 ? out.copy(p0).lerp(p1, best) : null;
  }

  function insideBuilding(p, radius) {
    for (const set of sets) {
      if (p.x < set.min[0] - radius || p.x > set.max[0] + radius
        || p.y < set.min[1] - radius || p.y > set.max[1] + radius
        || p.z < set.min[2] - radius || p.z > set.max[2] + radius) continue;
      for (const b of set.boxes) {
        if (sphereHitsOBB(p, radius, b)) return true;
      }
    }
    return false;
  }

  function darknessAt(p) {
    let best = 0;
    for (const z of darkZones) {
      const dx = Math.max(z.minX - p.x, 0, p.x - z.maxX);
      const dy = Math.max(z.minY - p.y, 0, p.y - z.maxY);
      const dz = Math.max(z.minZ - p.z, 0, p.z - z.maxZ);
      const dist = Math.hypot(dx, dy, dz);
      const factor = (1 - smoothstep(0, z.pad, dist)) * (z.maxDark ?? 1);
      if (factor > best) best = factor;
    }
    return best;
  }

  const nearestIdx = [-1, -1, -1];
  const nearestDist = [Infinity, Infinity, Infinity];

  return {
    name: 'parkour',
    noTargets: true,
    spawn: { position: new THREE.Vector3(0, 46, 1180), heading: 0 },
    groundHeight,
    slopeAt,
    town: null,
    buildingHit,
    insideBuilding,
    rooftops: [],
    sites,
    sun,
    look,
    setLook,
    bakeEnvironment,
    setDetail() {},
    update(camera, focus) {
      time.value = performance.now() / 1000;
      sky.position.copy(camera.position);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(DUSK_SUN_DIR, 300);

      const wantDark = Math.max(darknessAt(focus), darknessAt(camera.position) * 0.85);
      curDark += (wantDark - curDark) * 0.14;
      sun.intensity = look.sun * (1 - curDark * 0.96);
      hemi.intensity = look.ambient * (1 - curDark * 0.92);
      if ('environmentIntensity' in scene) scene.environmentIntensity = 1 - curDark * 0.9;
      tmpFog.copy(baseHaze).lerp(DARK_FOG, curDark);
      scene.fog.color.copy(tmpFog);
      waterMat.uniforms.hazeColor.value.copy(tmpFog);

      if (curDark > 0.03) {
        nearestDist[0] = nearestDist[1] = nearestDist[2] = Infinity;
        nearestIdx[0] = nearestIdx[1] = nearestIdx[2] = -1;
        for (let i = 0; i < tunnelLights.length; i++) {
          const d2 = focus.distanceToSquared(tunnelLights[i]);
          if (d2 < nearestDist[0]) {
            nearestDist[2] = nearestDist[1]; nearestIdx[2] = nearestIdx[1];
            nearestDist[1] = nearestDist[0]; nearestIdx[1] = nearestIdx[0];
            nearestDist[0] = d2; nearestIdx[0] = i;
          } else if (d2 < nearestDist[1]) {
            nearestDist[2] = nearestDist[1]; nearestIdx[2] = nearestIdx[1];
            nearestDist[1] = d2; nearestIdx[1] = i;
          } else if (d2 < nearestDist[2]) {
            nearestDist[2] = d2; nearestIdx[2] = i;
          }
        }
        const power = curDark * 980;
        for (let k = 0; k < 3; k++) {
          const idx = nearestIdx[k];
          if (idx >= 0) {
            localLights[k].position.copy(tunnelLights[idx]);
            localLights[k].intensity = power;
          } else {
            localLights[k].intensity = 0;
          }
        }
      } else {
        for (let k = 0; k < 3; k++) localLights[k].intensity = 0;
      }
    },
  };
}
