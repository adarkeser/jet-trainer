// Vapor over the wings in hard pulls, and the trails behind the wingtips.
// The cloud is a flow of soft puffs that always face the camera. Each is worn away by noise,
// lit by the sun on one side, and fades where it touches the jet, so no flat edges show.
import * as THREE from 'three';
import { SUN_DIR } from './world.js';

export const VAPOR = {
  // How much vapor there is, 0 to 1, is pull times speed. It follows slowly, so it builds up.
  from: 2.2, // g where a pull starts to count
  full: 10.5, // g that counts as a full pull
  speed: [[400, 0.04], [600, 0.2], [700, 0.34], [850, 0.6], [1060, 1]], // km/h and the share it allows
  build: 0.6, // s to get most of the way up
  fade: 0.4, // s to get most of the way down
  thick: 0.85, // opacity of the two thick clouds beside the cockpit
  mist: 0.2, // opacity of the thin mist over the wings and the back
  flow: 1.9, // how fast puffs travel back, trips per second
  trailFrom: 0.15, // amount of vapor where the wingtip trails start
  trailFull: 0.9,
  trailLife: 1.4, // s
  trailWidth: [0.05, 0.34], // m, at the wingtip and at the end
};

// Where the air breaks away on each jet, in meters from its middle (forward is -z).
// root: start of the thick cloud. edge: the wing's leading edge, from the body to the tip.
const SHAPES = {
  fighter: { root: [1.5, 0.42, -4.7], edge: [[2.3, -2.3], [7.6, 0.6]], chord: [6.2, 2.1], back: [-2.4, 4.5] },
  stealth: { root: [1.6, 0.42, -4.1], edge: [[2.3, -2.1], [7.6, 2.5]], chord: [7.2, 1.7], back: [-2.0, 4.5] },
  rook: { root: [1.0, 0.6, -2.6], edge: [[1.6, -1.6], [7.6, -0.4]], chord: [4.1, 2.1], back: [-1.8, 3] },
  cassowary: { root: [0.95, 0.35, -2.4], edge: [[1.6, -1.6], [7.5, -0.6]], chord: [4.0, 2.4], back: [-1.8, 2.5] },
  shoebill: { root: [1.5, 0.45, -3.2], edge: [[2, -1.2], [7, 2.4]], chord: [5.6, 1.9], back: [-2, 4.5] },
  caracara: { root: [1.3, 0.45, -2.6], edge: [[1.6, -0.6], [7.3, -1.8]], chord: [5.4, 2.0], back: [-1.8, 4.5] },
  fregata: { root: [1.1, 0.5, -2.8], edge: [[1.4, -2.1], [7.5, 1.1]], chord: [3.9, 1.3], back: [-2, 2.5] },
  ossifrage: { root: [1.0, 0.45, -3.6], edge: [[1.4, -2.9], [7.3, 4.6]], chord: [9.0, 1.8], back: [-1, 5.5] },
  attack: { root: [1.35, 0.45, -3.4], edge: [[2, -1.2], [6.5, 3.9]], chord: [6.4, 1.8], back: [-1, 5] },
};

// Soft cloud noise that repeats, made once. Two different layers in red and green.
let noise = null;
function noiseTexture() {
  if (noise) return noise;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const layer = (seed) => {
    const out = new Float32Array(size * size);
    let total = 0;
    for (let cells = 4, weight = 1; cells <= 64; cells *= 2, weight *= 0.55) {
      const grid = new Float32Array(cells * cells);
      for (let i = 0; i < grid.length; i++) {
        seed = (seed * 16807) % 2147483647;
        grid[i] = seed / 2147483647;
      }
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = (x / size) * cells;
          const v = (y / size) * cells;
          const i = Math.floor(u);
          const j = Math.floor(v);
          const s = (u - i) ** 2 * (3 - 2 * (u - i));
          const t = (v - j) ** 2 * (3 - 2 * (v - j));
          const at = (a, b) => grid[(b % cells) * cells + (a % cells)];
          out[y * size + x] += weight * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
        }
      }
      total += weight;
    }
    return out.map((v) => Math.min(1, Math.max(0, (v / total - 0.5) * 2 + 0.5)));
  };
  const a = layer(7);
  const b = layer(4242);
  for (let i = 0; i < size * size; i++) data.set([a[i] * 255, b[i] * 255, 0, 255], i * 4);
  noise = new THREE.DataTexture(data, size, size);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = noise.minFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

const SUN = `vec3(${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)})`;

// Share of the full cloud this speed allows.
function speedShare(kmh) {
  const s = VAPOR.speed;
  if (kmh <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i++) {
    const [v0, a0] = s[i - 1];
    const [v1, a1] = s[i];
    if (kmh <= v1) return a0 + ((a1 - a0) * (kmh - v0)) / (v1 - v0);
  }
  return s[s.length - 1][1];
}

export class WingVapor {
  amount = 0;

  // density: share of the puffs to draw, less for jets that are usually far away.
  constructor(type, density = 1) {
    const shape = SHAPES[type] ?? type; // the jets of fleet.js bring their own
    let seed = 91;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const start = [];
    const travel = [];
    const look = []; // size at birth, size at the end, opacity, phase
    const needs = []; // amount of vapor where this puff starts to show
    const add = (from, to, small, big, opacity, need) => {
      needs.push(need);
      start.push(...from);
      travel.push(...to);
      look.push(small, big, opacity, r());
    };
    const n = (count) => Math.round(count * density);
    for (const side of [-1, 1]) {
      const [x, y, z] = shape.root;
      for (let i = 0; i < n(34); i++) {
        add([side * (x + (r() - 0.5) * 0.35), y + r() * 0.25, z + r() * 0.5],
          [side * (0.75 + r() * 0.6), 0.75 + r() * 0.5, 5.4 + r() * 2.2], 0.32, 0.8 + r() * 0.4, VAPOR.thick, r() * 0.55);
      }
      for (let i = 0; i < n(40); i++) {
        const u = r() ** 1.3;
        const [[x0, z0], [x1, z1]] = shape.edge;
        const chord = shape.chord[0] + (shape.chord[1] - shape.chord[0]) * u;
        add([side * (x0 + (x1 - x0) * u), 0.42 + r() * 0.2, z0 + (z1 - z0) * u + r() * 0.5],
          [side * 0.25 * r(), 0.22 + r() * 0.3, chord * (0.65 + r() * 0.5)], 0.45, 1.25 + r() * 0.6, VAPOR.mist * (1 - 0.35 * u), 0.15 + u * 0.3 + r() * 0.3);
      }
    }
    for (let i = 0; i < n(14); i++) {
      add([(r() - 0.5) * 1.5, 1.15 + r() * 0.2, shape.back[0] + r() * 1.5], [(r() - 0.5) * 0.6, 0.2, shape.back[1]], 0.6, 1.4, VAPOR.mist * 0.8, 0.4 + r() * 0.3);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('start', new THREE.InstancedBufferAttribute(new Float32Array(start), 3));
    geo.setAttribute('travel', new THREE.InstancedBufferAttribute(new Float32Array(travel), 3));
    geo.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
    geo.setAttribute('need', new THREE.InstancedBufferAttribute(new Float32Array(needs), 1));
    geo.instanceCount = start.length / 3;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
    this.uniforms = { load: { value: 0 }, time: { value: 0 }, noise: { value: noiseTexture() } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float load, time;
        attribute vec3 start, travel;
        attribute vec4 look;
        attribute float need;
        varying vec2 vUv;
        varying vec3 vLocal;
        varying float vAlpha, vSeed, vAge;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          float age = fract(look.w + time * ${VAPOR.flow.toFixed(2)} * (0.8 + 0.4 * fract(look.w * 7.3)));
          // More vapor means more puffs, and each one longer, bigger and thicker.
          float reach = mix(0.35, 1.0, load);
          vec3 p = start;
          p.z += travel.z * age * reach;
          p.x += travel.x * age;
          p.y += travel.y * (1.0 - (1.0 - age) * (1.0 - age));
          float size = mix(look.x, look.y, sqrt(age)) * mix(0.6, 1.1, load);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          // Puffs stretch along the airflow as it is seen on screen, more as they age.
          vec2 wind = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xy;
          float seen = length(wind);
          wind = seen > 0.001 ? wind / seen : vec2(1.0, 0.0);
          float stretch = 1.0 + (0.5 + 0.9 * age) * seen;
          vec2 corner = (wind * position.x * stretch + vec2(-wind.y, wind.x) * position.y) * size;
          view.xy += corner;
          vUv = position.xy;
          vLocal = p + transpose(mat3(modelViewMatrix)) * vec3(corner, 0.0);
          vAlpha = look.z * smoothstep(0.0, 0.1, age) * pow(1.0 - age, 1.3) * smoothstep(need, need + 0.45, load) * mix(0.5, 1.0, load);
          vSeed = look.w;
          vAge = age;
          gl_Position = projectionMatrix * view;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        uniform sampler2D noise;
        varying vec2 vUv;
        varying vec3 vLocal;
        varying float vAlpha, vSeed, vAge;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float r2 = dot(vUv, vUv);
          if (r2 > 1.0) discard;
          vec2 at = vUv * 0.24 + vec2(vSeed * 7.1, vSeed * 3.7);
          float big = texture2D(noise, at + time * 0.05).r;
          float fine = texture2D(noise, at * 2.7 - time * 0.09).g;
          // Noise eats into the round puff, more as it ages.
          float body = (1.0 - r2) * 1.15 + (big * 0.65 + fine * 0.35 - 0.62) * mix(0.9, 1.5, vAge);
          float a = smoothstep(0.08, 0.85, body);
          // Fade where the puff meets the wing and the body, instead of a hard cut.
          float x = abs(vLocal.x);
          a *= smoothstep(-0.02, 0.42, vLocal.y - 0.27 + 0.06 * x);
          a *= smoothstep(0.95, 1.4, length(vec2(x / 1.2, (vLocal.y - 0.1) / 0.85)));
          a *= vAlpha;
          if (a < 0.004) discard;
          // Round shading from the sun, rougher with noise.
          vec3 n = normalize(vec3(vUv + (vec2(big, fine) - 0.5) * 0.9, sqrt(max(0.0, 1.0 - r2)) + 0.25));
          float lit = 0.5 + 0.5 * dot(n, normalize((viewMatrix * vec4(${SUN}, 0.0)).xyz));
          vec3 color = mix(vec3(0.42, 0.50, 0.60), vec3(0.93, 0.91, 0.88), smoothstep(0.15, 0.85, lit));
          gl_FragColor = vec4(color, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.group = new THREE.Group();
    this.group.add(this.mesh);
    this.warm = 24; // moves, not pictures, see Warmup in rocket-fx.js
  }

  update(fm, time) {
    const pull = THREE.MathUtils.clamp((fm.g - VAPOR.from) / (VAPOR.full - VAPOR.from), 0, 1);
    const want = pull * speedShare(fm.kmh);
    const dt = THREE.MathUtils.clamp(time - (this.time ?? time), 0, 0.1);
    this.time = time;
    this.amount += (want - this.amount) * (1 - Math.exp((-dt * 2) / (want > this.amount ? VAPOR.build : VAPOR.fade)));
    const load = this.amount;
    // Drawn fully see-through for the first frames, so the shader is ready before the first
    // hard pull and the game does not stutter there.
    this.group.visible = load > 0.01 || this.warm-- > 0;
    this.uniforms.load.value = load;
    this.uniforms.time.value = time;
  }
}

// A soft ribbon behind a wingtip. Every point remembers how hard we pulled when it was made,
// so the trail starts and ends where the pull did.
const POINTS = 90;
export class Trail {
  constructor(scene) {
    const n = POINTS * 2;
    this.points = Array.from({ length: POINTS }, () => ({ pos: new THREE.Vector3(), time: -9, strength: 0 }));
    this.now = 0;
    this.last = 0;
    const geo = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.along = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.info = new THREE.BufferAttribute(new Float32Array(n * 4), 4); // side, time, strength, meters flown
    geo.setAttribute('position', this.position);
    geo.setAttribute('along', this.along);
    geo.setAttribute('info', this.info);
    const index = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    this.uniforms = { now: { value: 0 }, noise: { value: noiseTexture() } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float now;
        attribute vec3 along;
        attribute vec4 info;
        varying vec3 vAt;
        varying float vAlpha;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          float age = clamp((now - info.y) / ${VAPOR.trailLife.toFixed(2)}, 0.0, 1.0);
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vec3 across = cross((modelViewMatrix * vec4(along, 0.0)).xyz, view.xyz);
          float width = mix(${VAPOR.trailWidth[0].toFixed(2)}, ${VAPOR.trailWidth[1].toFixed(2)}, sqrt(age));
          // Never thinner than about two pixels: far away it gets fainter instead of jagged.
          float least = -view.z * 0.0022;
          view.xyz += normalize(across + vec3(1e-6)) * info.x * max(width, least);
          vAlpha = info.z * pow(1.0 - age, 1.4) * min(1.0, width / least);
          vAt = vec3(info.x, info.w, age);
          gl_Position = projectionMatrix * view;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D noise;
        varying vec3 vAt;
        varying float vAlpha;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          float wisp = texture2D(noise, vec2(vAt.y * 0.045, vAt.x * 0.2)).r;
          float edge = 1.0 - vAt.x * vAt.x;
          float a = vAlpha * edge * edge * mix(1.0, smoothstep(0.2, 0.75, wisp) * 1.3, vAt.z);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.86, 0.88, 0.90), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.warm = 24; // same as the cloud above
    scene.add(this.mesh);
  }

  reset(p) {
    for (const q of this.points) {
      q.pos.copy(p);
      q.strength = 0;
    }
    this.mesh.visible = false;
  }

  push(p, amount, time) {
    const { points } = this;
    const strength = 0.5 * THREE.MathUtils.smoothstep(amount, VAPOR.trailFrom, VAPOR.trailFull);
    // The first point stays on the wingtip. A new one is left behind about 60 times a second,
    // so the trail has the same length on every screen.
    if (time - this.last >= 1 / 62) {
      const q = points.pop();
      q.pos.copy(p);
      points.unshift(q);
      this.last = time;
    }
    Object.assign(points[0], { time, strength });
    points[0].pos.copy(p);
    this.mesh.visible = points.some((q) => q.strength > 0.01) || this.warm-- > 0;
    this.uniforms.now.value = time;
    if (!this.mesh.visible) return;
    this.flown = (this.flown || 0) + points[0].pos.distanceTo(points[1].pos);
    let meters = this.flown;
    for (let i = 0; i < POINTS; i++) {
      const q = points[i];
      const a = points[Math.max(0, i - 1)].pos;
      const b = points[Math.min(POINTS - 1, i + 1)].pos;
      if (i) meters -= q.pos.distanceTo(a);
      for (const k of [0, 1]) {
        this.position.setXYZ(i * 2 + k, q.pos.x, q.pos.y, q.pos.z);
        this.along.setXYZ(i * 2 + k, a.x - b.x, a.y - b.y, a.z - b.z);
        this.info.setXYZW(i * 2 + k, k ? 1 : -1, q.time, q.strength, meters);
      }
    }
    this.position.needsUpdate = this.along.needsUpdate = this.info.needsUpdate = true;
  }

  hide() {
    for (const q of this.points) q.strength = 0;
    this.mesh.visible = false;
  }
}
