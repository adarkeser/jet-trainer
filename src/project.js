// Draws the abandoned project and answers hits. src/project-shape.js says where everything is.
import * as THREE from 'three';
import { lit, BUMP } from './lit.js';
import { build, shaded } from './canyon-rock.js';
import { RIM, throughNeck } from './layout.js';
import { smoothLine } from './sdf.js';
import { things, builtDistance, shadeOf, DAM, TUNNELS } from './project-shape.js';

const GRID = 27; // m, the light on a front is worked out about this often
const CHUNK = 520; // m, pieces are drawn together in squares of this size
const SMALL = 1500; // m, thin things are left out behind this
const DAM_FINE = 700; // m

// What the concrete, the windows and the rust look like. vFace: m along the front, m up, kind, a
// number of its own.
const LOOK = /* glsl */ `
float relief, glass;
vec3 concrete(vec2 f, float seed, float far, vec3 p) {
  float wide = wNoise(f * vec2(0.045, 0.03) + seed * 91.0);
  float fine = far < 500.0 ? wNoise(f * 0.7 + seed * 13.0) : 0.5;
  float drip = wNoise(vec2(f.x * 0.42 + seed * 37.0, f.y * 0.022)) * 0.7 + wNoise(vec2(f.x * 1.3, f.y * 0.05)) * 0.3;
  vec3 col = mix(vec3(0.27, 0.235, 0.195), vec3(0.47, 0.415, 0.335), wide * 0.75 + fine * 0.25);
  col *= mix(0.5, 1.08, smoothstep(0.3, 0.62, drip));
  // It was poured in layers.
  float line = (0.5 - abs(fract(f.y / 7.2) - 0.5)) * 7.2; // m to the nearest seam
  float px = max(fwidth(f.y), 0.001);
  float seam = (1.0 - smoothstep(0.12, 0.12 + px * 1.5, line)) * (1.0 - smoothstep(0.35, 1.4, px));
  col *= 1.0 - 0.3 * seam;
  relief = fine * 0.13 - seam * 0.5;
  return col;
}
vec3 rusty(vec2 f, float seed, float far, vec3 paint) {
  float worn = wNoise(f * 0.13 + seed * 57.0) * 0.6 + (far < 600.0 ? wNoise(f * 0.8 + seed * 7.0) : 0.5) * 0.4;
  vec3 rust = mix(vec3(0.12, 0.048, 0.025), vec3(0.33, 0.135, 0.055), worn);
  relief = worn * 0.3;
  return mix(rust, paint * (0.7 + 0.6 * worn), smoothstep(0.5, 0.6, worn));
}
vec3 front(vec2 f, float seed, float far, vec3 p) {
  vec3 wall = concrete(f, seed, far, p);
  // Some were painted once.
  float coat = fract(seed * 13.7);
  wall *= mix(vec3(1.0), coat < 0.2 ? vec3(0.72, 1.0, 0.96) : coat < 0.36 ? vec3(1.32, 0.76, 0.56) : coat < 0.5 ? vec3(1.24, 1.02, 0.6) : vec3(1.0), 0.75 * smoothstep(0.35, 0.6, wNoise(f * 0.05 + seed * 9.0)));
  // Three kinds of houses: single windows, long bands, tall slots.
  vec2 size = seed < 0.4 ? vec2(4.6, 3.6) : seed < 0.72 ? vec2(9.2, 3.6) : vec2(3.1, 7.2);
  vec2 hole = seed < 0.4 ? vec2(0.3, 0.29) : seed < 0.72 ? vec2(0.46, 0.25) : vec2(0.27, 0.42);
  vec2 c = f / size;
  vec2 id = floor(c);
  vec2 in2 = abs(fract(c) - 0.5);
  vec2 soft = clamp(fwidth(c), 0.001, 1.0);
  vec2 open = 1.0 - smoothstep(hole - soft * 0.6, hole + soft * 0.6, in2);
  float lost = smoothstep(0.35, 0.95, max(soft.x, soft.y)); // too far to see single windows
  float pane = mix(open.x * open.y, hole.x * hole.y * 4.0, lost);
  float who = wNoise(id * 7.31 + seed * 211.0);
  float whole = mix(step(0.62, who), 0.35, lost); // the rest is broken, and black
  vec3 dark = mix(vec3(0.012, 0.011, 0.011), vec3(0.09, 0.115, 0.12), whole);
  dark = mix(dark, vec3(0.2, 0.16, 0.115), mix(step(who, 0.2), 0.1, lost)); // boarded up
  glass = pane * whole * (1.0 - lost);
  relief -= pane * 0.9 * (1.0 - lost);
  // Whole floors fell out here and there.
  float gone = smoothstep(0.7, 0.76, wNoise(vec2(f.x * 0.021, floor(f.y / 14.4) * 0.77) + seed * 71.0));
  return mix(mix(wall, dark, pane), vec3(0.02, 0.017, 0.015), gone * smoothstep(0.1, 0.2, fract(f.y / 14.4)));
}`;

function material(name, vertexHead, vertex, extra = '') {
  return lit(new THREE.MeshStandardMaterial({ roughness: 0.93, metalness: 0, envMapIntensity: 0.45 }), {
    name,
    vertexHead: `varying vec4 vFace;\n${vertexHead}`,
    vertex,
    head: `${BUMP}\nvarying vec4 vFace;\n${LOOK}`,
    colors: /* glsl */ `{
  vec3 p = vFogWorld;
  float far = length(vViewPosition);
  vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float kind = floor(vFace.z + 0.5), seed = vFace.w;
  vec2 f = vFace.xy;
  glass = 0.0;
  vec3 col;
  if (kind < 0.5) col = concrete(f, seed, far, p);
  else if (kind < 1.5) col = up.y > 0.6 ? concrete(f, seed, far, p) : front(f, seed, far, p);
  else if (kind < 2.5) col = rusty(f, seed, far, mix(vec3(0.42, 0.27, 0.06), vec3(0.2, 0.21, 0.2), step(0.45, seed)));
  else {
    vec3 paint = seed < 0.4 ? vec3(0.13, 0.27, 0.25) : seed < 0.75 ? vec3(0.42, 0.12, 0.07) : vec3(0.46, 0.33, 0.12);
    float edge = max(abs(fract(f.x / 6.0) - 0.5), abs(fract(f.y / 7.2) - 0.5));
    col = mix(concrete(f, seed, far, p), rusty(f, seed, far, paint), 0.82) * (1.0 - 0.45 * smoothstep(0.47, 0.49, edge) * (1.0 - smoothstep(200.0, 700.0, far)));
  }
  ${extra}
  // Sand lies on everything flat and blew up against the feet. Green climbs where it is wet.
  float drift = wNoise(p.xz * 0.06) * 0.6 + wNoise(p.xz * 0.23) * 0.4;
  float sand = smoothstep(0.55, 0.85, up.y) * (0.35 + 0.6 * drift);
  sand = max(sand, smoothstep(52.0, 12.0, p.y + (drift - 0.5) * 40.0) * 0.6);
  col = mix(col, vec3(0.42, 0.3, 0.185) * (0.75 + 0.5 * drift), sand);
  float leaves = wNoise(vec2(f.x * 0.06 + seed * 17.0, f.y * 0.022)) * 0.7 + wNoise(f * 0.24) * 0.3;
  float climb = smoothstep(0.56, 0.68, leaves + 0.16 * smoothstep(150.0, 20.0, p.y) - 0.1) * step(0.35, fract(seed * 7.7)) * smoothstep(0.02, 0.2, vLight.y);
  col = mix(col, mix(vec3(0.045, 0.065, 0.02), vec3(0.12, 0.15, 0.045), wNoise(f * 0.9)), climb * 0.85);
  glass *= 1.0 - climb;
  diffuseColor.rgb = col;
}`,
    rough: 'roughnessFactor = mix(roughnessFactor, 0.16, glass);',
    normals: 'normal = bumped(normal, relief * (1.0 - smoothstep(90.0, 420.0, length(vViewPosition))), -vViewPosition);',
  });
}

// All straight pieces as triangles, in chunks. lamp gives the light at a corner.
function chunks(lamp, rock) {
  const map = new Map();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const sides = [[0, 1, 2], [0, -1, 2], [1, 1, 0], [1, -1, 0], [2, 1, 0], [2, -1, 0]];
  for (const t of things()) {
    const small = [...t.s].sort((a, b) => a - b)[1] < 4.2;
    const key = `${Math.floor(t.c[0] / CHUNK)},${Math.floor(t.c[2] / CHUNK)},${small}`;
    if (!map.has(key)) map.set(key, { small, pos: [], nor: [], light: [], face: [], index: [] });
    const m = map.get(key);
    const corner = (v, w, u, up) => {
      m.pos.push(p.x, p.y, p.z);
      m.nor.push(n.x, n.y, n.z);
      m.light.push(...lamp.light(p, n));
      m.face.push(u, up, t.kind, t.seed);
    };
    if (t.r) {
      const around = t.r > 8 ? 16 : 8;
      const long = Math.max(1, Math.round((t.s[0] * 2) / GRID));
      const from = m.pos.length / 3;
      for (let i = 0; i <= long; i++) {
        for (let j = 0; j <= around; j++) {
          const a = (j / around) * Math.PI * 2;
          n.set(...[0, 1, 2].map((k) => t.a[1][k] * Math.cos(a) + t.a[2][k] * Math.sin(a)));
          p.set(...[0, 1, 2].map((k) => t.c[k] + t.a[0][k] * t.s[0] * ((i / long) * 2 - 1))).addScaledVector(n, t.r);
          corner(0, 0, a * t.r, (i / long) * t.s[0] * 2);
          if (i && j) {
            const q = from + i * (around + 1) + j;
            m.index.push(q - around - 2, q - 1, q - around - 1, q - 1, q, q - around - 1);
          }
        }
      }
      for (const s of [-1, 1]) { // the ends
        const o = m.pos.length / 3;
        n.set(...t.a[0].map((v) => v * s));
        for (let j = 0; j < around; j++) {
          const a = (j / around) * Math.PI * 2;
          p.set(...[0, 1, 2].map((k) => t.c[k] + t.a[0][k] * t.s[0] * s + (t.a[1][k] * Math.cos(a) + t.a[2][k] * Math.sin(a)) * t.r));
          corner(0, 0, Math.cos(a) * t.r, Math.sin(a) * t.r);
          if (j > 1) m.index.push(...(s > 0 ? [o, o + j - 1, o + j] : [o, o + j, o + j - 1]));
        }
      }
      continue;
    }
    for (const [axis, s, other] of sides) {
      // v goes across the front, w up it.
      const third = 3 - axis - other;
      let [v, w] = [other, third];
      if (Math.abs(t.a[v][1]) > Math.abs(t.a[w][1])) [v, w] = [w, v];
      const [nv, nw] = [v, w].map((k) => Math.max(1, Math.round((t.s[k] * 2) / GRID)));
      n.set(...t.a[axis].map((q) => q * s));
      const from = m.pos.length / 3;
      const at = (i, j) => p.set(...[0, 1, 2].map((k) => t.c[k] + t.a[axis][k] * t.s[axis] * s + t.a[v][k] * t.s[v] * ((i / nv) * 2 - 1) + t.a[w][k] * t.s[w] * ((j / nw) * 2 - 1)));
      // Fronts that are wholly in the ground are left out. A bridge has only its corners there.
      let seen = false;
      for (let j = 0; j <= nw && !seen; j++) for (let i = 0; i <= nv && !seen; i++) seen = at(i, j).y >= -4 && rock.at(p.x, p.y, p.z) >= -4;
      if (!seen) continue;
      const flip = n.dot(new THREE.Vector3(...t.a[v]).cross(new THREE.Vector3(...t.a[w]))) < 0;
      const low = t.a[w][1] < 0;
      for (let j = 0; j <= nw; j++) {
        for (let i = 0; i <= nv; i++) {
          at(i, j);
          const high = (low ? 1 - j / nw : j / nw) * t.s[w] * 2;
          corner(0, 0, (i / nv) * t.s[v] * 2, high);
          if (i && j) {
            const q = from + j * (nv + 1) + i;
            const [a, b, c, d] = [q - nv - 2, q - nv - 1, q - 1, q];
            m.index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, c, b, d]));
          }
        }
      }
    }
  }
  // Every triangle must look the way its normal says, or it is a hole.
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  for (const m of map.values()) {
    for (let i = 0; i < m.index.length; i += 3) {
      const [x, y, z] = m.index.slice(i, i + 3);
      a.fromArray(m.pos, x * 3);
      b.fromArray(m.pos, y * 3).sub(a);
      c.fromArray(m.pos, z * 3).sub(a);
      if (b.cross(c).dot(n.fromArray(m.nor, x * 3)) < 0) [m.index[i + 1], m.index[i + 2]] = [z, y];
    }
  }
  return [...map.values()];
}

export async function create({ scene, rock }) {
  const dam = await build('dam');
  const lamp = shaded(rock, shadeOf);
  const fronts = material('front', 'attribute vec4 aFace;', 'vFace = aFace;');
  const wall = material('dam', '', `{
  vec2 off = position.xz - vec2(${DAM.x.toFixed(1)}, ${DAM.z.toFixed(1)});
  vFace = vec4(atan(off.x, off.y) * ${DAM.r.toFixed(1)} + 500.0, position.y + 20.0, 0.0, 0.31);
}`, /* glsl */ `{
    // Below the old water it is pale with lime, down to a clear line. Black streaks under the holes.
    float wet = step(${DAM.r.toFixed(1)}, length(p.xz - vec2(${DAM.x.toFixed(1)}, ${DAM.z.toFixed(1)})));
    float line = 336.0 + wNoise(vec2(f.x * 0.05, 3.0)) * 3.0;
    col = mix(col, vec3(0.56, 0.53, 0.46) * (0.72 + 0.4 * wNoise(f * vec2(0.09, 0.4))), wet * 0.72 * smoothstep(line + 1.5, line - 1.5, p.y) * smoothstep(20.0, 150.0, p.y));
    float broken = smoothstep(0.35, 0.8, 1.0 - abs(dot(normalize(p.xz - vec2(${DAM.x.toFixed(1)}, ${DAM.z.toFixed(1)})), up.xz)));
    col = mix(col, vec3(0.3, 0.25, 0.2) * (0.6 + 0.7 * wNoise(f * 0.5 + p.y)), broken * 0.8);
  }`);

  const meshes = [];
  const add = (geometry, mat, more) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.receiveShadow = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    scene.add(mesh);
    meshes.push({ mesh, box: geometry.boundingBox, from: 0, to: Infinity, ...more });
  };
  for (const c of chunks(lamp, rock)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3));
    g.setAttribute('aLight', new THREE.Float32BufferAttribute(c.light, 2));
    g.setAttribute('aFace', new THREE.Float32BufferAttribute(c.face, 4));
    g.setIndex(c.index);
    add(g, fronts, c.small ? { to: SMALL } : {});
  }
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const part of dam.parts) {
    const g = new THREE.BufferGeometry();
    for (let i = 0; i < part.position.length; i += 3) part.light.set(lamp.light(p.fromArray(part.position, i), n.fromArray(part.normal, i)), (i / 3) * 2);
    g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
    g.setAttribute('aLight', new THREE.BufferAttribute(part.light, 2));
    g.setIndex(new THREE.BufferAttribute(part.index, 1));
    add(g, wall, part.step === 1 ? { to: DAM_FINE, dam: true } : { from: DAM_FINE, dam: true });
  }
  const middle = new THREE.Vector3(DAM.x, 200, DAM.z + DAM.r);

  // Old lamps along the roof of the tunnels. They show where the next bend goes.
  const spots = [];
  for (const line of TUNNELS) {
    const way = smoothLine(line, 6);
    let since = 0;
    for (let i = 1; i < way.length; i++) {
      since += Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1], way[i][2] - way[i - 1][2]);
      if (since < 46) continue;
      const [x, , z] = way[i];
      let y = way[i][1];
      while (y < way[i][1] + 80 && rock.at(x, y, z) > 1) y += 0.5;
      if (y >= way[i][1] + 80 || rock.light(p.set(x, y - 4, z), n.set(0, -1, 0))[1] > 0.35) continue; // under the sky
      since = 0;
      spots.push([x, y - 0.6, z, Math.atan2(way[i][0] - way[i - 1][0], way[i][2] - way[i - 1][2])]);
    }
  }
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.7, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.75), fog: false }), spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, y, z, turn], i) => lamps.setMatrixAt(i, m4.makeRotationY(turn).setPosition(x, y, z)));
  scene.add(lamps);
  meshes.push({ mesh: lamps, box: new THREE.Box3(new THREE.Vector3(-200, 60, -8900), new THREE.Vector3(600, 700, -7500)), from: 0, to: 2500 });

  // For the jet's light: only what the project itself takes away. The rock's shade comes from the canyon.
  const only = shaded({ ...rock, at: () => 90, light: rock.light, area: rock.area }, shadeOf);
  const distance = (x, y, z) => Math.min(builtDistance(x, y, z), dam.rock.has(x, z) ? dam.rock.at(x, y, z) : 48);
  return {
    start: { position: new THREE.Vector3(-50, 300, -3800), heading: 0 }, // before the bridges
    distance,
    ground(x, z, y) {
      if (z > -4200 || z < -9800 || x < -2000 || x > 1700) return -Infinity;
      let h = Math.min(y, 700);
      let d = distance(x, h, z);
      if (d <= 0) { // inside: the way up out of it
        while (d <= 0 && h < 720) d = distance(x, h += 3, z);
        return h - 1.5;
      }
      while (h > -10) {
        h -= Math.max(1, d * 0.98);
        d = distance(x, h, z);
        if (d <= 0) return h;
      }
      return -Infinity;
    },
    light(x, y, z) {
      if (z > -4200 || z < -9800 || x < -2000 || x > 1900 || y > 560) return null;
      return only.light(p.set(x, y, z), n.set(-0.66, 0.51, 0.54));
    },
    update(camera) {
      const at = camera.position;
      const seen = throughNeck(at);
      const deep = at.y < RIM - 30 && at.z > -3500; // the canyon's bends hide it
      const toDam = Math.max(0, at.distanceTo(middle) - 250);
      for (const m of meshes) {
        const d = m.dam ? toDam : m.box.distanceToPoint(at);
        m.mesh.visible = !deep && d >= m.from && d < m.to && seen(m.box.min, m.box.max);
      }
    },
  };
}
