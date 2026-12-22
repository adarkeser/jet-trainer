// The half-built dam that closes the gorge, its locked gate, and the tunnel behind it.
// A rocket on the red lock lets two counterweights drop. They drag the doors apart, but only a
// little: the gap is narrower than the wings, so you go through on your side.
import * as THREE from 'three';
import { DAM_Z, TUNNEL, section } from './gorge-tunnel.js';
import { GLSL_NOISE } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { hall, end, endY } = TUNNEL;
const X = TUNNEL.x;
const LOW = hall.y - hall.halfH; // bottom and top of the gate
const HIGH = hall.y + hall.halfH;
const HOLE = hall.halfW + 0.6; // half width of the hole in the dam

export const DOORS = {
  gap: 11.5, // m between the doors once open. The wings span 16.
  wait: 0.12, // s from the hit until the weights fall
  time: 1.05, // s until the doors hit their stops
};
const LOCK = { at: V(X, 42, DAM_Z + 7), radius: 7.5 };
const WEIGHT = { x: 33, from: 118, to: 78 };

// The parts that never move.
export function buildDam(kit) {
  const gray = ['#a9a69c', '#b2afa5', '#a19e94', '#adaa9f'];
  const deep = 30;
  const mid = DAM_Z - deep / 2;
  // Poured in blocks of different heights, because it is not finished.
  const block = 16.5;
  for (let i = 0; i < 11; i++) {
    for (const s of [-1, 1]) {
      const x = X + s * (HOLE + block * (i + 0.5));
      const top = 150 + [0, 14, 5, 22, 9, 28, 16, 30, 24, 34, 30][(i * 3 + (s > 0 ? 4 : 0)) % 11];
      kit.box('concrete', V(x, (top - 14) / 2, mid), V(block - 0.12, top + 14, deep - (i % 2) * 0.7), gray[(i + (s > 0 ? 1 : 0)) % 4]);
      if (i % 2) kit.box('concrete', V(x, top / 2 - 10, DAM_Z + 1.4), V(3.4, top - 4, 4), gray[2]);
      // Starter bars for the next pour.
      for (let k = 0; k < 6; k++) kit.box('steel', V(x - 6 + k * 2.4, top + 1.3, mid + 8), V(0.16, 2.8, 0.16), '#5d3524', { solid: false });
    }
  }
  kit.box('concrete', V(X, (HIGH + 0.6 + 168) / 2, mid), V(HOLE * 2, 168 - HIGH - 0.6, deep), gray[1]);
  kit.box('concrete', V(X, (LOW - 0.6 - 14) / 2, mid), V(HOLE * 2, LOW - 0.6 + 14, deep), gray[2]);

  // Rails the doors hang from and stand in, with striped edges.
  for (const y of [LOW - 1.6, HIGH + 1.6]) kit.box('steel', V(X, y, DAM_Z + 2.6), V(78, 2, 5), '#4c5154');
  for (let i = -19; i <= 19; i++) kit.box('sign', V(X + i * 2, HIGH + 1.6, DAM_Z + 5.2), V(1.98, 2, 0.12), i % 2 ? '#1e1f1d' : '#e0a80c', { solid: false });
  // Guides and pulleys for the counterweights.
  for (const s of [-1, 1]) {
    for (const dx of [-4.6, 4.6]) kit.beam('steel', V(X + s * WEIGHT.x + dx, 66, DAM_Z + 2), V(X + s * WEIGHT.x + dx, 137, DAM_Z + 2), 0.8, 1.4, '#4c5154');
    kit.box('steel', V(X + s * WEIGHT.x, 137, DAM_Z + 3), V(13, 2.6, 5), '#c8a43c');
    kit.box('concrete', V(X + s * WEIGHT.x, 68, DAM_Z + 3.4), V(13, 3, 7), gray[2]);
    for (let k = 0; k < 5; k++) kit.box('lamp', V(X + s * (HOLE + 3), LOW + 6 + k * 12, DAM_Z + 0.6), V(0.7, 1.1, 0.7), '#ffe2a8', { solid: false });
  }

  // Two tower cranes.
  const place = (x, y, z, rz, ry = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), V(1, 1, 1));
  for (const [dx, high, turn] of [[-72, 74, 0.5], [88, 58, -2.5]]) {
    const y = 172;
    kit.truss(place(X + dx + 2, y + high / 2, mid, Math.PI / 2), high, 4, 4, 11, '#d0a326');
    const jib = new THREE.Matrix4().makeTranslation(X + dx, y + high, mid).multiply(new THREE.Matrix4().makeRotationY(turn)).multiply(new THREE.Matrix4().makeTranslation(22, 0, 0));
    kit.truss(jib, 78, 3, 3.4, 13, '#d0a326');
    kit.box('concrete', V(-14, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(turn)).add(V(X + dx, y + high - 1, mid)), V(5, 5, 5), gray[0]);
  }

  // The concrete face round the way out, high in the cliff over the lake.
  const w = TUNNEL.halfW + 0.7;
  const h = TUNNEL.halfH + 0.7;
  const z = end - 5;
  const face = (x0, x1, y0, y1) => kit.box('concrete', V(X + (x0 + x1) / 2, (y0 + y1) / 2, z), V(x1 - x0, y1 - y0, 11), gray[0]);
  face(-50, -w, 56, 190);
  face(w, 50, 56, 190);
  face(-w, w, endY + h, 190);
  face(-w, w, 56, endY - h);
  // A collar round the opening, and ribs down the face.
  const collar = (x, y, sx, sy) => kit.box('concrete', V(X + x, y, end - 11.6), V(sx, sy, 2.4), gray[1]);
  for (const s of [-1, 1]) {
    collar(s * (w + 2.2), endY, 4.4, h * 2 + 8.8);
    collar(0, endY + s * (h + 2.2), w * 2, 4.4);
    for (const x of [32, 45]) kit.box('concrete', V(X + s * x, 123, end - 11.4), V(3, 134, 2.6), gray[2]);
  }
}

// The tunnel's inside, lit by its lamps, by daylight at both ends and a little by the jet.
export function addTunnel(scene, time) {
  const around = 56;
  const pos = [];
  const lamp = [];
  const index = [];
  const s = {};
  const rows = [];
  for (let z = DAM_Z + 0.5; z > end - 10; z -= 3.5) rows.push(z);
  rows.push(end - 10);
  rows.forEach((z, r) => {
    section(z, s);
    const c = Math.cos(s.turn);
    const n = Math.sin(s.turn);
    for (let i = 0; i <= around; i++) {
      // Walk round a rounded box.
      const t = (i / around) * Math.PI * 2;
      const kx = Math.cos(t);
      const ky = Math.sin(t);
      const reach = Math.max(Math.abs(kx), Math.abs(ky));
      const bx = (kx / reach) * s.w;
      const by = (ky / reach) * s.h;
      const qx = Math.max(Math.abs(bx) - (s.w - s.round), 0);
      const qy = Math.max(Math.abs(by) - (s.h - s.round), 0);
      const q = Math.hypot(qx, qy);
      const k = q > s.round ? s.round / q : 1;
      const a = Math.sign(bx) * (Math.min(Math.abs(bx), s.w - s.round) + qx * k);
      const b = Math.sign(by) * (Math.min(Math.abs(by), s.h - s.round) + qy * k);
      pos.push(X + a * c + b * n, s.y - a * n + b * c, z);
      lamp.push(Math.hypot(a - s.w, b), Math.hypot(a + s.w, b)); // to the right and the left line of lamps
      if (r && i < around) {
        const v = r * (around + 1) + i;
        const u = v - around - 1;
        index.push(u, u + 1, v, v, u + 1, v + 1); // seen from inside
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aLamp', new THREE.Float32BufferAttribute(lamp, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const uniforms = { uTime: time, uJet: { value: V(0, 0, 0) }, uOpen: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aLamp;
      varying vec2 vLamp;
      varying vec3 vWorld;
      varying vec3 vN;
      void main() {
        vLamp = aLamp;
        vWorld = position;
        vN = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uJet;
      uniform float uOpen;
      varying vec2 vLamp;
      varying vec3 vWorld;
      varying vec3 vN;
      ${GLSL_NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vN);
        float along = ${DAM_Z.toFixed(1)} - vWorld.z;
        float side = abs(n.y) > 0.7 ? vWorld.x : vWorld.y;
        // Rings of concrete with a steel rib at every third joint.
        float ring = abs(fract(along / 4.0) - 0.5) * 4.0;
        float rib = 1.0 - smoothstep(0.28, 0.4, abs(fract(along / 12.0) - 0.5) * 12.0);
        float grime = wFbm(vec2(side * 0.16, along * 0.05));
        vec3 col = vec3(0.25, 0.24, 0.225) * (0.45 + 0.95 * grime);
        col *= 1.0 - 0.45 * smoothstep(1.86, 1.95, ring);
        col *= 1.0 - 0.35 * smoothstep(0.55, 0.8, wNoise(vec2(side * 0.9, along * 0.06)));
        col = mix(col, vec3(0.22, 0.17, 0.12), rib * 0.8);

        float spot = 0.4 + 0.6 * pow(0.5 + 0.5 * cos(along / 12.0 * 6.28318), 2.0);
        vec3 light = vec3(0.028, 0.032, 0.04);
        light += vec3(0.12, 1.0, 0.42) * exp(-vLamp.x / 3.2) * spot * 1.5;
        light += vec3(1.0, 0.13, 0.08) * exp(-vLamp.y / 3.2) * spot * 1.7;
        // Daylight falls in at the far end, and through the gap between the doors.
        light += vec3(0.95, 1.0, 1.05) * exp(-(vWorld.z - ${end.toFixed(1)}) / 42.0) * 1.3;
        light += vec3(0.95, 1.0, 1.05) * exp(-max(along, 0.0) / 60.0) * (0.12 + 0.5 * uOpen);
        vec3 to = uJet - vWorld;
        light += vec3(1.0, 0.86, 0.68) * 0.4 * max(dot(n, normalize(to)), 0.0) / (1.0 + dot(to, to) / 150.0);
        gl_FragColor = vec4(col * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  scene.add(new THREE.Mesh(geometry, material));

  // The lamps: green along the right wing, red along the left, all the way through the turn.
  const bulbs = [];
  for (let z = DAM_Z - 12; z > end - 4; z -= 12) bulbs.push(z);
  for (const [sign, color] of [[1, new THREE.Color(0.35, 3.2, 1.2)], [-1, new THREE.Color(3.4, 0.4, 0.25)]]) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 1.1, 3.4), new THREE.MeshBasicMaterial({ color, fog: false }), bulbs.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    bulbs.forEach((z, i) => {
      section(z, s);
      q.setFromAxisAngle(V(0, 0, 1), -s.turn);
      mesh.setMatrixAt(i, m.compose(V(sign * (s.w - 0.3), 0, 0).applyQuaternion(q).add(V(X, s.y, z)), q, V(1, 1, 1)));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  return uniforms;
}

// The lock, the counterweights and the two doors. Rockets and bombs use it as their target list.
export class Gate {
  // paint(kind): a material from src/gorge.js. solids: the list of boxes a jet can hit.
  constructor(scene, Kit, paint, solids) {
    this.lock = { kind: 'lock', pos: LOCK.at.clone(), radius: LOCK.radius, alive: true, hp: 30 };
    this.list = [this.lock];
    this.groups = [];
    const part = (build) => {
      const kit = new Kit();
      build(kit);
      const group = new THREE.Group();
      for (const [name, geometry] of Object.entries(kit.merged())) {
        const mesh = new THREE.Mesh(geometry, paint(name));
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
      }
      scene.add(group);
      const boxes = kit.solids.map((s) => ({ s, home: s.center.clone(), min: s.min.clone(), max: s.max.clone() }));
      solids.push(...kit.solids);
      return { group, boxes };
    };
    // Built closed. Each door is wider than its half, so no light shows round the edges.
    this.doors = [-1, 1].map((side) => part((kit) => {
      const w = HOLE + 2;
      const x = X + (side * w) / 2;
      const h = HIGH - LOW + 1;
      kit.box('door', V(x, hall.y, DAM_Z + 2.2), V(w - 0.1, h, 1.6), '#5b6a72');
      for (let i = 0; i <= 8; i++) kit.box('door', V(x, LOW + (i * (h - 2)) / 8 + 0.5, DAM_Z + 3.6), V(w - 0.1, 1, 1.5), '#6b7b83', { solid: false });
      for (let i = 0; i < 4; i++) kit.box('door', V(X + side * (1 + i * 5.6), hall.y, DAM_Z + 3.4), V(1, h, 1.2), '#54626a', { solid: false });
      // Yellow and black along the edge you fly past.
      for (let i = 0; i < 18; i++) kit.box('sign', V(X + side * 0.75, LOW + 1.5 + i * 3.05, DAM_Z + 4.5), V(1.4, 3.02, 0.12), i % 2 ? '#1e1f1d' : '#e0a80c', { solid: false });
    }));
    this.weights = [-1, 1].map((side) => part((kit) => {
      const x = X + side * WEIGHT.x;
      kit.box('concrete', V(x, WEIGHT.from, DAM_Z + 4), V(8, 13, 5), '#b5b1a5');
      for (const y of [-4, 4]) kit.box('sign', V(x, WEIGHT.from + y, DAM_Z + 6.55), V(8, 1.4, 0.12), '#c23b22', { solid: false });
      kit.beam('steel', V(x, WEIGHT.from + 6, DAM_Z + 4), V(x, WEIGHT.from + 60, DAM_Z + 4), 0.4, 0.4, '#2b2d2c');
    }));
    this.bolt = part((kit) => {
      const drum = new THREE.CylinderGeometry(4.2, 4.2, 3.4, 20).rotateX(Math.PI / 2);
      kit.add('red', drum, '#c4170c', new THREE.Matrix4().makeTranslation(LOCK.at.x, LOCK.at.y, DAM_Z + 6));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        kit.box('beacon', V(LOCK.at.x + Math.cos(a) * 5.1, LOCK.at.y + Math.sin(a) * 5.1, DAM_Z + 6.4), V(1, 1, 1), '#ff3018', { solid: false });
      }
      for (const dy of [-1.7, 1.7]) kit.box('red', V(LOCK.at.x, LOCK.at.y + dy, DAM_Z + 5.4), V(17, 1.7, 1.6), '#8f1a10', { solid: false });
    });
    this.reset();
  }

  reset() {
    this.lock.alive = true;
    this.t = -1; // seconds since the hit
    this.open = 0;
    this.bolt.group.visible = true;
    this.pose(0);
  }

  hitTest(p0, p1) {
    if (!this.lock.alive) return null;
    const d = p1.clone().sub(p0);
    const t = Math.min(1, Math.max(0, this.lock.pos.clone().sub(p0).dot(d) / Math.max(d.lengthSq(), 1e-9)));
    return p0.clone().addScaledVector(d, t).distanceTo(this.lock.pos) < this.lock.radius ? this.lock : null;
  }

  damage(t) {
    if (!t.alive) return false;
    t.alive = false;
    this.t = 0;
    this.bolt.group.visible = false;
    return true;
  }

  move(part, x, y) {
    part.group.position.set(x, y, 0);
    for (const { s, home, min, max } of part.boxes) {
      s.center.set(home.x + x, home.y + y, home.z);
      s.min.set(min.x + x, min.y + y, min.z);
      s.max.set(max.x + x, max.y + y, max.z);
    }
  }

  pose(open) {
    this.open = open;
    this.doors.forEach((d, i) => this.move(d, (i ? 1 : -1) * open * (DOORS.gap / 2), 0));
    this.weights.forEach((w) => this.move(w, 0, -open * (WEIGHT.from - WEIGHT.to)));
  }

  // Returns the loud moments: { at, loud }.
  step(dt) {
    if (this.t < 0) return [];
    const before = this.t;
    this.t += dt;
    const { wait, time } = DOORS;
    const k = Math.min(1, Math.max(0, (this.t - wait) / time));
    // Falling weights speed up, then everything stops dead and shakes.
    const after = this.t - wait - time;
    this.pose(k < 1 ? k ** 1.7 : 1 - 0.035 * Math.abs(Math.sin(after * 22)) * Math.exp(-after * 6));
    return before < wait + time && this.t >= wait + time ? [-1, 1].map((s) => ({ at: V(X + s * WEIGHT.x, WEIGHT.to, DAM_Z), loud: 0.8 })) : [];
  }
}
