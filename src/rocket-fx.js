// How rockets look: the rocket itself, the fire of its motor, and the smoke it leaves.
// The smoke is a row of soft blobs, each stretched along the piece of path it covers. Their
// thickness adds up to one smooth tube from any side, so no single puff can be seen. The graphics
// card moves and fades them, so a trail costs almost nothing here once it is laid.
import * as THREE from 'three';
import { SUN_DIR, v3, coloredMerge } from './world.js';

export const ROCKET_FX = {
  motor: 1.1, // s the motor burns bright and smokes fully
  thick: 2.7, // how solid fresh smoke looks
  drift: [1.3, 0.35, 0.7], // m/s, wind
  near: [2.5, 11], // m from the camera where smoke is gone, and where it is all there
  length: 1.8, // m, the rocket
};

// size: of the rocket, its fire and the flash at the pod. The rest is the smoke. life: s a trail lasts.
// width: m, radius of the trail at the nozzle and at the end of its life. amount: how much smoke there
// is. A thinner trail with the same amount looks more solid. coast: share of it once the motor is out.
// puffs: how many at the pod.
export const ROCKET_LOOKS = {
  heavy: { size: 1, life: 1.6, width: [0.1, 0.55], amount: 0.11, coast: 0.25, puffs: 5 },
  light: { size: 0.62, life: 0.9, width: [0.05, 0.26], amount: 0.01, coast: 0, puffs: 0 },
  missile: { size: 1, life: 4.2, width: [0.13, 1.5], amount: 1, coast: 0.4, puffs: 12 }, // and flares
};

const MAX_PUFFS = 3600;
const STRIDE = 16;
const STEP = [1.2, 3.6]; // m, the shortest and longest piece of trail one blob covers
const MAX_FIRES = 48;
const Z = new THREE.Vector3(0, 0, 1);

const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _size = new THREE.Vector3();

// Soft 3D noise that repeats, made once: broad lumps in red, fine ones in green.
let noise = null;
export function noiseTexture() {
  if (noise) return noise;
  const size = 32;
  const data = new Uint8Array(size ** 3 * 2);
  let seed = 77;
  for (let channel = 0; channel < 2; channel++) {
    const sum = new Float32Array(size ** 3);
    for (let cells = channel ? 8 : 4, weight = 1; cells <= 16; cells *= 2, weight *= 0.55) {
      const grid = Float32Array.from({ length: cells ** 3 }, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
      const at = (x, y, z) => grid[((z % cells) * cells + (y % cells)) * cells + (x % cells)];
      const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
      for (let i = 0; i < sum.length; i++) {
        const u = ((i % size) / size) * cells;
        const v = ((Math.floor(i / size) % size) / size) * cells;
        const w = (Math.floor(i / size / size) / size) * cells;
        const [x, y, z] = [Math.floor(u), Math.floor(v), Math.floor(w)];
        const plane = (k) => mix(mix(at(x, y, k), at(x + 1, y, k), u - x), mix(at(x, y + 1, k), at(x + 1, y + 1, k), u - x), v - y);
        sum[i] += weight * mix(plane(z), plane(z + 1), w - z);
      }
    }
    // Spread the values over the whole range, so the smoke has both holes and lumps.
    let low = Infinity;
    let high = -Infinity;
    for (const v of sum) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    sum.forEach((v, i) => { data[i * 2 + channel] = ((v - low) / (high - low)) * 255; });
  }
  noise = new THREE.Data3DTexture(data, size, size, size);
  noise.format = THREE.RGFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.unpackAlignment = 1;
  noise.needsUpdate = true;
  return noise;
}

// Both the smoke and the fire are soft ellipsoids. How much of one a line of sight passes
// through has an exact answer, so they look right from the side and from straight behind.
const BLOB = /* glsl */ `
  // off: from the middle to a point on the line of sight. r and a: radius and half length.
  // Gives the densest point on the line, the length inside, and how far off the middle it passes.
  vec3 through(vec3 off, vec3 ray, vec3 axis, float r, float a, out float inside, out float miss) {
    float ir = 1.0 / (r * r);
    float k = 1.0 / (a * a) - ir;
    float ra = dot(ray, axis);
    float oa = dot(off, axis);
    float dd = ir + k * ra * ra;
    float b = ir * dot(off, ray) + k * oa * ra;
    inside = inversesqrt(dd);
    miss = max(0.0, ir * dot(off, off) + k * oa * oa - b * b / dd);
    return off - ray * (b / dd);
  }`;

// Turns a flat card toward the camera, just big enough for the ellipsoid.
const CARD = /* glsl */ `
  vec3 card(vec3 middle, vec3 axis, float r, float a, vec2 corner) {
    vec3 ray = normalize(middle - cameraPosition);
    vec3 flat1 = axis - ray * dot(axis, ray);
    float s = length(flat1);
    flat1 = s > 0.01 ? flat1 / s : normalize(cross(ray, abs(ray.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    float along = sqrt(a * a * s * s + r * r * (1.0 - s * s));
    return (flat1 * corner.x * along + cross(ray, flat1) * corner.y * r) * 2.1;
  }`;

function quads(attributes) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, attribute] of Object.entries(attributes)) geo.setAttribute(name, attribute);
  geo.instanceCount = 0;
  return geo;
}

const f = (n) => n.toFixed(4);

function smokeMaterial() {
  const X = ROCKET_FX;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: {
      now: { value: 0 }, noise: { value: noiseTexture() },
      fogColor: { value: new THREE.Color() }, fogNear: { value: 0 }, fogFar: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float now;
      attribute vec4 place, path, push, look;
      varying vec3 vOff, vWorld, vAxis;
      varying vec4 vBlob; // radius, half length, thickness, age 0 to 1
      varying float vHot;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #include <fog_pars_vertex>
      ${CARD}
      void main() {
        float age = now - place.w;
        float life = path.w;
        if (age < 0.0 || age >= life) {
          gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
          return;
        }
        float u = age / life;
        float len = length(path.xyz);
        vec3 axis = len > 0.01 ? path.xyz / len : vec3(0.0); // no axis: a round puff
        // Hot gas swells at once behind the nozzle, then the air mixes in slowly.
        float r = mix(look.x, look.y, 0.2 * (1.0 - exp(-age * 16.0)) + 0.8 * pow(u, 0.62));
        float whole = 0.62 * len;
        float a = max(whole, 0.75 * r);
        float share = len > 0.01 ? whole / a : 1.0;

        vec3 middle = place.xyz + push.xyz * (1.0 - exp(-3.0 * age)) / 3.0;
        middle += vec3(${X.drift.map(f).join(', ')}) * age;
        if (len > 0.01) {
          // The rocket spins, so the smoke starts as a loose corkscrew. Later the air bends it.
          vec3 side = normalize(cross(axis, abs(axis.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 up = cross(side, axis);
          float m = push.w;
          float loose = min(1.0, look.y / 1.2); // a thin trail bends less, or it looks like a wavy line
          float turn = 0.22 * loose * (1.0 - exp(-age * 5.0));
          float bend = 1.1 * loose * u;
          middle += side * (turn * sin(m * 0.31) + bend * (sin(m * 0.083) + 0.5 * sin(m * 0.19 + 1.3)));
          middle += up * (turn * cos(m * 0.31) + bend * (cos(m * 0.067) + 0.5 * sin(m * 0.171)));
        }
        // Far away it never gets thinner than a pixel, only fainter.
        float least = distance(middle, cameraPosition) * 0.0008;
        float thin = min(1.0, r / least);
        r = max(r, least);
        a = max(a, least);

        vOff = card(middle, axis, r, a, position.xy);
        vWorld = middle + vOff;
        vAxis = axis;
        vec4 view = viewMatrix * vec4(vWorld, 1.0);
        float depth = -(viewMatrix * vec4(middle, 1.0)).z;
        float shown = smoothstep(${f(X.near[0])}, ${f(X.near[1])}, depth) * thin;
        shown *= smoothstep(0.0, 0.02, age) * pow(1.0 - u, 1.25);
        // The same smoke in a wider tube is thinner.
        vBlob = vec4(r, a, look.z * share * shown * ${f(X.thick * 0.4)} / (r * r), u);
        vHot = look.w * exp(-age * 90.0);
        #ifdef USE_FOG
          vFogDepth = depth;
          vFogWorld = vWorld;
        #endif
        gl_Position = shown > 0.003 ? projectionMatrix * view : vec4(0.0, 0.0, 2.0, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float now;
      uniform sampler3D noise;
      varying vec3 vOff, vWorld, vAxis;
      varying vec4 vBlob;
      varying float vHot;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      ${BLOB}
      const vec3 SUN = ${v3(SUN_DIR)};

      // Smoke at a point: a round tube with lumps. Old smoke has more holes.
      float smoke(vec3 at, vec3 world, out float lumps) {
        vec3 out1 = at - vAxis * dot(at, vAxis);
        float tube = exp(-dot(out1, out1) / (vBlob.x * vBlob.x));
        vec3 p = world - vec3(${X.drift.map(f).join(', ')}) * now;
        float broad = texture(noise, p * 0.15).r;
        float fine = texture(noise, p * 0.47 + broad * 0.12).g;
        lumps = mix(fine, broad, 0.35 + 0.3 * vBlob.w);
        float edge = 0.38 + 0.2 * vBlob.w;
        return smoothstep(edge, edge + 0.3 + 0.25 * vBlob.w, tube * 0.62 + lumps * 0.6);
      }

      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray = normalize(vWorld - cameraPosition);
        float inside, miss;
        vec3 at = through(vOff, ray, vAxis, vBlob.x, vBlob.y, inside, miss);
        if (miss > 4.4) discard;
        vec3 world = vWorld - vOff + at;
        float bump, behind;
        float here = smoke(at, world, bump);
        float depth = vBlob.z * inside * max(0.0, exp(-miss) - 0.0123) * here * 1.6;
        float alpha = 1.0 - exp(-depth);
        if (alpha < 0.004) discard;
        // Light: look a little toward the sun and see how much smoke is in the way.
        vec3 step1 = SUN * vBlob.x * 0.75;
        float shade = smoke(at + step1, world + step1, behind);
        // Lumps that stand out toward the sun are bright, the creases between them dark.
        float lit = exp(-1.7 * shade) * 1.1 - 0.04 + 1.05 * (bump - behind) + 0.4 * (bump - 0.55);
        lit = clamp(lit + 0.2 * vBlob.w, 0.0, 1.0);
        vec3 color = mix(vec3(0.235, 0.265, 0.31), vec3(0.93, 0.88, 0.81), lit);
        // Thin smoke in front of the sun lights up.
        color += vec3(0.42, 0.33, 0.22) * pow(max(dot(ray, SUN), 0.0), 6.0) * (1.0 - 0.7 * alpha);
        color = mix(color, vec3(1.5, 0.66, 0.13), min(0.8, vHot * (0.4 + 0.6 * here)));
        gl_FragColor = vec4(color, alpha);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// The motor's fire: a white core with bright knots, an orange plume and a glow around both.
function fireMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { now: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 place, back; // nozzle and size, direction of the fire and power
      varying vec3 vOff, vWorld, vAxis;
      varying float vSize, vPower, vWide;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      ${CARD}
      void main() {
        if (back.w <= 0.0) {
          gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
          return;
        }
        vSize = place.w;
        vPower = back.w;
        vAxis = back.xyz;
        vec3 middle = place.xyz + vAxis * 0.85 * vSize;
        // From far away the glow keeps a few pixels, so you can follow the rocket.
        vWide = max(0.36 * vSize, distance(middle, cameraPosition) * 0.0022);
        vOff = card(middle, vAxis, vWide * 1.25, max(1.05 * vSize, vWide * 1.25), position.xy);
        vWorld = middle + vOff;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float now;
      varying vec3 vOff, vWorld, vAxis;
      varying float vSize, vPower, vWide;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${BLOB}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray = normalize(vWorld - cameraPosition);
        float flick = 1.0 + 0.12 * sin(now * 143.0 + vWorld.x) + 0.08 * sin(now * 91.0);
        float inside, miss;
        // The core sits at the nozzle, the plume reaches further back.
        vec3 at = through(vOff + vAxis * 0.58 * vSize, ray, vAxis, 0.05 * vSize, 0.4 * vSize, inside, miss);
        float knots = 0.62 + 0.38 * cos(dot(at, vAxis) / vSize * 21.0);
        float core = exp(-miss) * min(inside / (0.055 * vSize), 3.0) * mix(knots, 1.0, smoothstep(0.6, 1.0, abs(dot(ray, vAxis))));
        at = through(vOff + vAxis * 0.12 * vSize, ray, vAxis, 0.125 * vSize, 0.72 * vSize, inside, miss);
        float plume = exp(-miss) * min(inside / (0.125 * vSize), 2.5) * flick;
        at = through(vOff + vAxis * 0.5 * vSize, ray, vAxis, vWide * 0.8, max(0.55 * vSize, vWide * 0.8), inside, miss);
        float glow = max(0.0, exp(-miss) - 0.03);
        float alpha = 1.0 - exp(-vPower * (2.6 * core + 1.5 * plume + 0.38 * glow));
        if (alpha < 0.004) discard;
        vec3 color = mix(vec3(1.35, 0.42, 0.07), vec3(2.6, 1.15, 0.24), 1.0 - exp(-1.4 * plume));
        color = mix(color, vec3(5.0, 4.1, 2.7), 1.0 - exp(-1.5 * core));
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// An unguided 70 mm rocket, drawn a bit larger than real so it can be seen. Nose is -Z.
function rocketGeometry() {
  const L = ROCKET_FX.length;
  const r = 0.056;
  const tube = (r0, r1, from, to, color) => [
    new THREE.CylinderGeometry(r0, r1, to - from, 14).rotateX(-Math.PI / 2).translate(0, 0, (from + to) / 2), color,
  ];
  const nose = -L / 2;
  const tail = L / 2;
  const parts = [
    // Warhead: a rounded nose with a bare metal fuze and the yellow band that marks a live one.
    [new THREE.LatheGeometry([[0.001, 0], [0.014, 0.004], [0.021, 0.05], [0.026, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 14).rotateX(Math.PI / 2).translate(0, 0, nose), '#a9adab'],
    [new THREE.LatheGeometry([[0.026, 0.1], [0.04, 0.17], [0.05, 0.26], [r, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)), 14).rotateX(Math.PI / 2).translate(0, 0, nose), '#3f4a33'],
    tube(r, r, nose + 0.36, nose + 0.4, '#d2a21f'),
    tube(r, r, nose + 0.4, nose + 0.56, '#3f4a33'),
    tube(r * 0.93, r * 0.93, nose + 0.56, nose + 0.585, '#1f2220'),
    // Motor: pale tube with two dark bands.
    tube(r, r, nose + 0.585, nose + 0.66, '#cfcfc6'),
    tube(r * 1.01, r * 1.01, nose + 0.66, nose + 0.69, '#5b3a22'),
    tube(r, r, nose + 0.69, tail - 0.3, '#cfcfc6'),
    tube(r * 1.01, r * 1.01, tail - 0.3, tail - 0.27, '#2a2d2b'),
    tube(r, r * 0.8, tail - 0.27, tail - 0.1, '#6d706c'),
    // Nozzle, open at the back.
    [new THREE.CylinderGeometry(0.026, 0.044, 0.1, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, tail - 0.05), '#231f1c'],
    [new THREE.CircleGeometry(0.045, 14).translate(0, 0, tail - 0.1), '#231f1c'],
  ];
  // Four swept fins with a slight twist, which makes it spin.
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Shape([[0.04, tail - 0.3], [0.2, tail - 0.17], [0.2, tail - 0.04], [0.04, tail - 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    parts.push([
      new THREE.ExtrudeGeometry(fin, { depth: 0.008, bevelEnabled: false }).translate(0, 0, -0.004)
        .rotateX(Math.PI / 2).rotateZ((i * Math.PI) / 2 + Math.PI / 4), '#8d908a',
    ]);
  }
  return coloredMerge(parts);
}

// The graphics driver only builds a shader when something is really drawn with it, and that
// froze the first shot for two frames. So right after loading, and whenever the materials
// change, each effect is drawn once for a few frames with a copy that has no size.
export class Warmup {
  constructor(meshes) {
    this.meshes = meshes;
    this.left = 0;
    this.seen = -1;
  }

  needed() {
    const version = this.meshes.reduce((sum, mesh) => sum + mesh.material.version, 0);
    if (version !== this.seen) {
      this.seen = version;
      this.left = 24; // moves, not pictures: with a frame limit only every 4th or 8th one is drawn
    }
    return this.left-- > 0;
  }

  show() {
    for (const mesh of this.meshes) {
      if (mesh.visible) continue;
      mesh.visible = true;
      // Zeros in the lists mean no size, or smoke that is already gone.
      if (mesh.isInstancedMesh) {
        mesh.setMatrixAt(0, _m.makeScale(0, 0, 0));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.count = 1;
      } else mesh.geometry.instanceCount = 1;
    }
  }
}

export class RocketFx {
  // body, length: another shape than the rocket's, see missile-fx.js. spin: rad/s. look: in ROCKET_LOOKS.
  constructor(scene, max, { body = rocketGeometry(), length = ROCKET_FX.length, spin = 21, fire = 1.5, look = 'heavy' } = {}) {
    Object.assign(this, { bodyLength: length, spin, fire1: fire });
    this.setLook(look);
    this.body = new THREE.InstancedMesh(
      body,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }),
      max,
    );

    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX_PUFFS * STRIDE), STRIDE);
    this.data.setUsage(THREE.DynamicDrawUsage);
    const part = (at) => new THREE.InterleavedBufferAttribute(this.data, 4, at);
    this.smoke = new THREE.Mesh(quads({ place: part(0), path: part(4), push: part(8), look: part(12) }), smokeMaterial());

    this.firePlace = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRES * 4), 4);
    this.fireBack = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FIRES * 4), 4);
    this.fire = new THREE.Mesh(quads({ place: this.firePlace, back: this.fireBack }), fireMaterial());
    this.fire.renderOrder = 1; // over its own smoke

    this.flashes = []; // { p, v, d, t }: the burst of fire when a rocket leaves
    for (const mesh of [this.body, this.smoke, this.fire]) {
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    this.warm = new Warmup([this.body, this.smoke, this.fire]);
    this.reset();
  }

  setLook(name) {
    this.look = ROCKET_LOOKS[name];
    this.length = this.bodyLength * this.look.size;
    this.fireSize = this.fire1 * this.look.size;
  }

  reset() {
    this.now = 0;
    this.next = 0;
    this.used = 0;
    this.last = 0; // when the last smoke is gone
    this.fresh = 0; // blobs the graphics card does not have yet
    this.flashes.length = 0;
    this.body.count = 0;
    this.smoke.geometry.instanceCount = 0;
    this.fire.geometry.instanceCount = 0;
  }

  puff(p, birth, path, life, push, meters, r0, r1, strength, hot) {
    const i = this.next;
    this.next = (i + 1) % MAX_PUFFS;
    this.used = Math.max(this.used, i + 1);
    this.data.array.set([
      p.x, p.y, p.z, birth, path ? path.x : 0, path ? path.y : 0, path ? path.z : 0, life,
      push ? push.x : 0, push ? push.y : 0, push ? push.z : 0, meters, r0, r1, strength, hot,
    ], i * STRIDE);
    this.fresh++;
    this.last = Math.max(this.last, birth + life);
  }

  // Smoke starts here.
  begin(r) {
    r.age = 0;
    r.meters = Math.random() * 500; // so every trail bends its own way
    r.from = r.p.clone();
    r.fromAge = 0;
  }

  // Fire and smoke at the pod. carry: the speed of the aircraft.
  launch(r, dir, carry) {
    this.begin(r);
    this.flashes.push({ p: r.p.clone(), v: carry.clone(), d: dir.clone(), t: 0 });
    const { puffs, size, amount } = this.look;
    for (let i = 0; i < puffs; i++) {
      _v.randomDirection().multiplyScalar(4 + Math.random() * 5).addScaledVector(dir, -6 - Math.random() * 26).addScaledVector(carry, 0.75);
      this.puff(r.p, this.now, null, 0.45 + Math.random() * 0.75, _v, 0, 0.15 * size, (0.7 + Math.random() * 0.5) * size, 0.55 * Math.sqrt(amount), 0.6);
    }
  }

  // Lays smoke from where the last piece ended to where the nozzle is now. tail: m from the middle
  // back to the nozzle, half its length without it.
  trail(r, dt) {
    r.age += dt;
    const nozzle = _v.copy(r.p).addScaledVector(r.d, -(r.tail ?? this.length / 2));
    const path = _d.copy(nozzle).sub(r.from);
    // It starts at the pod, half a rocket ahead of its own nozzle.
    if (path.dot(r.v) <= 0) return;
    const length = path.length();
    if (length < STEP[0]) return;
    const n = Math.ceil(length / STEP[1]);
    path.divideScalar(n);
    const { life, width, amount, coast } = this.look;
    const motor = this.motor(r);
    const wide = r.wide ?? 1; // a thicker trail needs more smoke, or it gets thin
    for (let i = 0; i < n; i++) {
      r.from.addScaledVector(path, 0.5);
      const age = r.fromAge + ((r.age - r.fromAge) * (i + 0.5)) / n;
      r.meters += length / n;
      this.puff(r.from, this.now - (r.age - age), path, life * (0.9 + 0.1 * Math.sin(r.meters * 0.21)), null, r.meters,
        width[0] * wide, width[1] * wide, amount * (coast + (1 - coast) * motor) * wide ** 1.7, motor);
      r.from.addScaledVector(path, 0.5);
    }
    r.fromAge = r.age;
  }

  // How hard the motor burns, 1 to 0. burn: s, for one that burns longer.
  motor(r) {
    const time = r.burn ?? ROCKET_FX.motor;
    return 1 - THREE.MathUtils.smoothstep(r.age, time * 0.8, time * 1.2);
  }

  tick(dt) {
    this.now += dt;
  }

  // Call once a frame, after every rocket has moved. flares: burning things without a body.
  draw(live, dt, flares = []) {
    let fires = 0;
    const burn = (p, d, size, power) => {
      if (fires >= MAX_FIRES || power < 0.01) return;
      this.firePlace.setXYZW(fires, p.x, p.y, p.z, size);
      this.fireBack.setXYZW(fires++, -d.x, -d.y, -d.z, power);
    };
    let n = 0;
    _size.setScalar(this.look.size);
    for (const r of live) {
      _d.copy(r.d);
      _q.setFromUnitVectors(Z, _v.copy(_d).negate()).multiply(_spin.setFromAxisAngle(Z, (r.age || 0) * this.spin));
      this.body.setMatrixAt(n++, _m.compose(r.p, _q, _size));
      if (r.from) burn(_v.copy(r.p).addScaledVector(_d, -this.length / 2), _d, this.fireSize, this.motor(r));
    }
    for (const r of flares) burn(r.p, r.d, 1.9 + 0.5 * Math.sin(r.age * 37 + r.meters), this.motor(r));
    this.body.count = n;
    if (n) this.body.instanceMatrix.needsUpdate = true;

    let keep = 0;
    for (const s of this.flashes) {
      s.t += dt;
      if (s.t > 0.09) continue;
      s.p.addScaledVector(s.v, dt);
      burn(s.p, s.d, 2.4 * this.look.size, 1 - s.t / 0.09);
      this.flashes[keep++] = s;
    }
    this.flashes.length = keep;
    if (fires) this.firePlace.needsUpdate = this.fireBack.needsUpdate = true;
    this.fire.geometry.instanceCount = fires;

    // Nothing in the air: start the clock and the list again, so numbers stay small.
    const smoking = this.now < this.last;
    if (!smoking && !live.length && !flares.length) {
      if (this.used) this.reset();
      this.now = 0;
    }
    this.smoke.geometry.instanceCount = smoking ? this.used : 0;
    this.smoke.material.uniforms.now.value = this.now;
    this.fire.material.uniforms.now.value = this.now;
    this.body.visible = n > 0;
    this.fire.visible = fires > 0;
    this.smoke.visible = smoking;
    this.send();
    if (this.warm.needed()) {
      if (!fires) this.fireBack.setXYZW(0, 0, 0, 1, 0);
      this.fireBack.needsUpdate = true;
      this.warm.show();
    }
  }

  // New blobs lie side by side in the list, so they go over in one piece, or two at its end.
  // One piece per blob made the driver copy the whole list each time.
  send() {
    if (!this.fresh) return;
    const from = this.next - Math.min(this.fresh, MAX_PUFFS);
    if (from >= 0) this.data.addUpdateRange(from * STRIDE, (this.next - from) * STRIDE);
    else {
      this.data.addUpdateRange((from + MAX_PUFFS) * STRIDE, -from * STRIDE);
      if (this.next) this.data.addUpdateRange(0, this.next * STRIDE);
    }
    this.data.needsUpdate = true;
    this.fresh = 0;
  }
}
