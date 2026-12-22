// The five bridges in the gorge. Three stand and you fly under them. Two have collapsed: rubble
// fills the gorge up to them, so you go through a hole in it and then dive for the next one.
// Everything solid here is also a box the jet can hit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRIDGES, CRACK, centerX } from './gorge-shape.js';
import { DAM_Z, TUNNEL, room } from './gorge-tunnel.js';
import { HEAPS, inHole } from './gorge-heaps.js';
import { buildDam } from './gorge-dam.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UNIT = V(1, 1, 1);

// Openings, in meters over the water. The run checks these too.
const ARCH = { half: 92, foot: 22, crown: 72 }; // concrete arch
const STONE = { deck: 62, depth: 11, arches: [[0, 54, 41]] }; // middle, width, crown
const TRUSS = { under: 25, half: 33 };
const archY = (a) => ARCH.foot + (ARCH.crown - ARCH.foot) * (1 - (a / ARCH.half) ** 2);

export class Kit {
  constructor() {
    this.parts = {}; // material name to geometries
    this.solids = [];
  }

  add(material, geometry, color, matrix) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.deleteAttribute('uv');
    if (matrix) g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    (this.parts[material] ||= []).push(g);
  }

  // One geometry per material.
  merged() {
    return Object.fromEntries(Object.entries(this.parts).map(([name, list]) => [name, mergeGeometries(list)]));
  }

  // A box you can crash into. q turns it.
  solid(center, size, q = new THREE.Quaternion()) {
    const half = size.clone().multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(center, q, UNIT);
    const box = new THREE.Box3(half.clone().negate(), half.clone()).applyMatrix4(m);
    this.solids.push({ center: center.clone(), half, inv: q.clone().invert(), min: box.min, max: box.max });
  }

  box(material, center, size, color, { q = new THREE.Quaternion(), solid = true } = {}) {
    this.add(material, new THREE.BoxGeometry(size.x, size.y, size.z), color, new THREE.Matrix4().compose(center, q, UNIT));
    if (solid) this.solid(center, size, q);
  }

  // A straight bar from a to b.
  beam(material, a, b, w, h, color, solid = false) {
    const d = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize());
    this.box(material, a.clone().add(b).multiplyScalar(0.5), V(w, h, d.length()), color, { q, solid });
  }

  // A steel box truss. frame places it: x runs along it, y is up. Its bottom middle is the origin.
  truss(frame, length, width, height, panels, color, bent = () => V(0, 0, 0)) {
    const step = length / panels;
    const at = (i, y, z) => {
      const x = -length / 2 + i * step;
      return V(x, y, z).add(bent(x / length, y, z)).applyMatrix4(frame);
    };
    const bar = (a, b, w) => this.beam('steel', a, b, w, w, color);
    for (const z of [-width / 2, width / 2]) {
      for (let i = 0; i <= panels; i++) {
        if (i > 0 && i < panels) bar(at(i, 0, z), at(i, height, z), 0.45);
        if (i === panels) continue;
        bar(at(i, 0, z), at(i + 1, 0, z), 0.95);
        if (i > 0 && i < panels - 1) bar(at(i, height, z), at(i + 1, height, z), 0.85);
        if (i < panels / 2) bar(at(i, 0, z), at(i + 1, height, z), i ? 0.5 : 0.85);
        else bar(at(i, height, z), at(i + 1, 0, z), i < panels - 1 ? 0.5 : 0.85);
      }
    }
    for (let i = 0; i <= panels; i++) {
      bar(at(i, 0, -width / 2), at(i, 0, width / 2), 0.6);
      if (i > 0 && i < panels) bar(at(i, height, -width / 2), at(i, height, width / 2), 0.4);
      if (i > 0 && i < panels - 1) bar(at(i, height, -width / 2), at(i + 1, height, width / 2), 0.3);
    }
    const q = new THREE.Quaternion().setFromRotationMatrix(frame);
    const mid = V(0, height / 2, 0).applyMatrix4(frame);
    this.solid(mid, V(length, height + 0.8, width + 0.8), q);
  }

  // The yellow diamonds river bridges carry over the opening boats should take. Two mean one way.
  marks(x, y, z) {
    const q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 4);
    for (const s of [-1, 1]) {
      this.box('sign', V(x + s * 5, y, z), V(5, 5, 0.3), '#f2b705', { q, solid: false });
      this.box('steel', V(x + s * 5, y, z - 0.25), V(5.7, 5.7, 0.2), '#20211f', { q, solid: false });
    }
  }
}

const lean = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

// 1. A tall concrete arch with thin columns up to the road.
function arch(kit) {
  const { x, z } = BRIDGES.arch;
  const concrete = '#a9a599';
  const n = 28;
  for (const dz of [-5, 5]) {
    for (let i = 0; i < n; i++) {
      const a0 = -ARCH.half - 14 + ((ARCH.half + 14) * 2 * i) / n;
      const a1 = -ARCH.half - 14 + ((ARCH.half + 14) * 2 * (i + 1)) / n;
      const thick = (a) => 4 + 3 * (Math.abs(a) / ARCH.half) ** 2;
      const mid = (a) => V(x + a, archY(a) + thick(a) / 2, z + dz);
      const p0 = mid(a0);
      const p1 = mid(a1);
      const d = p1.clone().sub(p0);
      kit.box('concrete', p0.clone().add(p1).multiplyScalar(0.5), V(d.length() + 0.7, thick((a0 + a1) / 2), 4.2), concrete,
        { q: lean(0, 0, Math.atan2(d.y, d.x)) });
    }
  }
  const road = 84;
  for (let a = -112; a <= 112; a += 16) {
    const foot = Math.abs(a) < ARCH.half + 10 ? archY(a) + 3 : 20;
    for (const dz of [-5, 5]) if (road - foot > 5) kit.box('concrete', V(x + a, (road + foot) / 2, z + dz), V(2, road - foot, 2.2), concrete);
    kit.box('concrete', V(x + a, road - 0.8, z), V(2.6, 1.8, 13.6), concrete, { solid: false });
  }
  kit.box('concrete', V(x, road + 1, z), V(300, 2, 14.5), '#b4b0a4');
  for (const dz of [-7, 7]) kit.box('concrete', V(x, road + 2.8, z + dz), V(300, 1.6, 0.5), '#bdb9ad', { solid: false });
  kit.marks(x, road + 1, z + 7.6);
}

// The hole through a pile of rubble leans, and so does what lies across it. Turns x along the hole
// and y away from its middle line into a place.
function across(h) {
  const q = lean(0, 0, h.tilt);
  return { q, at: (along, up, z) => V(along, up, 0).applyQuaternion(q).add(V(h.x, h.y, h.z + z)) };
}

// Signs and work lamps on the edge of what lies across a hole, so you see which way it leans.
function markHole(kit, h, z, up) {
  const { q, at } = across(h);
  const turned = lean(0, 0, Math.PI / 4);
  for (const s of [-1, 1]) {
    kit.box('sign', at(s * 5.5, up, z), V(5, 5, 0.3), '#f2b705', { q: turned, solid: false });
    kit.box('steel', at(s * 5.5, up, z - 0.25), V(5.7, 5.7, 0.2), '#20211f', { q: turned, solid: false });
  }
  const reach = h.wide / Math.cos(h.tilt);
  for (let a = -reach + 2; a <= reach; a += 6) kit.box('lamp', at(a, h.half + 0.5, z), V(0.9, 0.7, 0.5), '#ffe2a8', { q, solid: false });
}

// 2. A concrete road bridge, two roads side by side. The near one broke, and a piece of it leans
// across the hole in the rubble below.
function fallen(kit) {
  const h = HEAPS.fallen;
  const { x, z } = BRIDGES.fallen;
  const { road } = h;
  const concrete = '#9d988c';
  const deck = (center, length, q) => {
    const m = new THREE.Matrix4().compose(center, q, UNIT);
    const put = (px, py, pz, sx, sy, sz, c) => kit.box('concrete', V(px, py, pz).applyMatrix4(m), V(sx, sy, sz), c, { q, solid: false });
    put(0, 0, 0, length, 1.1, 14, '#a8a397');
    put(0, -3.4, 0, length - 1.5, 5.8, 7.6, concrete);
    for (const s of [-1, 1]) put(0, 1.2, s * 6.7, length - 3, 1.4, 0.5, '#b3afa3');
    kit.solid(V(0, -2.4, 0).applyMatrix4(m), V(length, 8.6, 14), q);
    // Bent steel sticking out of both broken ends.
    for (let i = 0; i < 9; i++) {
      for (const end of [-1, 1]) {
        const a = V((end * length) / 2 - end, -0.3 - (i % 3) * 2.2, -5.5 + i * 1.4);
        const b = a.clone().add(V(end * (2.5 + ((i * 7) % 5) * 0.7), -1.4 - ((i * 5) % 4) * 0.6, ((i * 3) % 5) * 0.4 - 0.8));
        kit.beam('steel', a.applyMatrix4(m), b.applyMatrix4(m), 0.22, 0.22, '#5d3524');
      }
    }
  };
  deck(V(x, road, z - 8), 300, lean(0, 0, 0));
  deck(V(x - 96, road, z + 8), 108, lean(0, 0, -0.02)); // broken, from the left wall
  deck(V(x + 118, road - 1, z + 8), 84, lean(0, 0, 0.05)); // and from the right
  for (const [px, side] of [[-74, 0], [-22, -8], [30, -8], [84, 0]]) {
    kit.box('concrete', V(x + px, road - 27, z + side), V(6, 44, side ? 9 : 24), concrete);
    kit.box('concrete', V(x + px, road - 7.2, z + side), V(8.5, 3, side ? 12 : 28), concrete, { solid: false });
  }
  // The piece across the hole, with its underside on the edge of it.
  const { q, at } = across(h);
  deck(at(6, h.half + 6.7, 15), 84, q);
  markHole(kit, h, 22.4, h.half + 3.6);
  // Smaller pieces on the slope in front.
  deck(V(h.x - 46, 104, z + 82), 34, lean(0.7, 0.5, 0.3));
  deck(V(h.x + 52, 122, z + 74), 28, lean(0.6, -0.7, 0.25));
}

// 3. An old stone bridge with one arch over the river.
function viaduct(kit) {
  const { x, z } = BRIDGES.viaduct;
  const { deck, depth, arches } = STONE;
  const stone = '#a89a82';
  const shape = new THREE.Shape();
  shape.moveTo(-130, -14);
  const top = (mid, width, crown, a) => {
    const r = width / 2;
    const spring = crown - r * 0.8;
    return spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - ((a - mid) / r) ** 2));
  };
  for (const [mid, width, crown] of arches) {
    shape.lineTo(mid - width / 2, -14);
    for (let i = 0; i <= 28; i++) {
      const a = mid - (width / 2) * Math.cos((i / 28) * Math.PI);
      shape.lineTo(a, top(mid, width, crown, a));
    }
    shape.lineTo(mid + width / 2, -14);
  }
  shape.lineTo(130, -14);
  shape.lineTo(130, deck);
  shape.lineTo(-130, deck);
  shape.closePath();
  const body = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  kit.add('stone', body, stone, new THREE.Matrix4().makeTranslation(x, 0, z - depth / 2));
  // The boxes that stop the jet: piers, and slices that follow each arch.
  let from = -130;
  for (const [mid, width, crown] of [...arches, [130, 0, 0]]) {
    const to = mid - width / 2;
    kit.solid(V(x + (from + to) / 2, (deck - 14) / 2, z), V(to - from, deck + 14, depth));
    const n = Math.ceil(width / 3);
    for (let i = 0; i < n; i++) {
      const a = mid - width / 2 + ((i + 0.5) * width) / n;
      const y = top(mid, width, crown, a);
      kit.solid(V(x + a, (deck + y) / 2, z), V(width / n, deck - y, depth));
    }
    from = mid + width / 2;
  }
  // Rings of paler stone round the arches, pointed pier feet, and a wall along the road.
  for (const [mid, width, crown] of arches) {
    for (let i = 0; i < 26; i++) {
      const a0 = mid - (width / 2) * Math.cos((i / 26) * Math.PI);
      const a1 = mid - (width / 2) * Math.cos(((i + 1) / 26) * Math.PI);
      const p0 = V(x + a0, top(mid, width, crown, a0) + 1, z);
      const p1 = V(x + a1, top(mid, width, crown, a1) + 1, z);
      const d = p1.clone().sub(p0);
      kit.box('stone', p0.add(p1).multiplyScalar(0.5), V(d.length() + 0.25, 2.2, depth + 0.8), i % 2 ? '#c9bb9f' : '#bcae93',
        { q: lean(0, 0, Math.atan2(d.y, d.x)), solid: false });
    }
  }
  for (const a of [-33, 33]) {
    for (const s of [-1, 1]) {
      kit.box('stone', V(x + a, 4, z + (s * depth) / 2), V(12, 30, 12), stone, { q: lean(0, Math.PI / 4, 0) });
      kit.box('stone', V(x + a, (deck + 12) / 2, z + s * (depth / 2 + 0.8)), V(9, deck - 14, 1.8), '#867b69', { solid: false });
    }
  }
  kit.box('stone', V(x, deck + 0.4, z), V(260, 1.3, depth + 2.6), '#a1947e');
  for (const s of [-1, 1]) kit.box('stone', V(x, deck + 1.9, z + s * (depth / 2 + 0.7)), V(260, 1.9, 0.9), '#978b77', { solid: false });
  kit.marks(x, 52, z + depth / 2 + 0.7);
}

// 4. A steel railway bridge. It still hangs across the gorge, bent. Another span lies on the rubble
// and holds it up over the hole.
function wreck(kit) {
  const h = HEAPS.wreck;
  const { x, z } = BRIDGES.wreck;
  const { road } = h;
  const rust = '#6e3f2a';
  const place = (cx, cy, cz, q) => new THREE.Matrix4().compose(V(cx, cy, cz), q, UNIT);
  kit.truss(place(x - 84, road + 3, z, lean(0, 0, -0.06)), 100, 9, 11, 9, rust);
  kit.truss(place(x + 3, road - 1, z, lean(0, 0, 0.02)), 76, 9, 11, 7, rust);
  kit.truss(place(x + 90, road + 4, z, lean(0, 0, 0.08)), 100, 9, 11, 9, rust);
  for (const px of [-36, 40]) kit.box('stone', V(x + px, road - 21, z), V(9, 40, 13), '#85796a');
  const { q, at } = across(h);
  const p = at(0, h.half + 0.4, 15);
  kit.truss(place(p.x, p.y, p.z, q), 74, 9, 11, 7, '#7a4a30');
  markHole(kit, h, 21.2, h.half + 5);
  kit.truss(place(h.x + 50, 100, z + 74, lean(0.75, -0.6, 0.3)), 44, 9, 11, 4, rust);
}

// 5. A low steel bridge the builders put up for their trucks. The smallest gap.
function truss(kit) {
  const { x, z } = BRIDGES.truss;
  const { under, half } = TRUSS;
  const paint = '#c8a43c'; // faded yellow, easy to see from above
  const frame = (cx) => new THREE.Matrix4().makeTranslation(cx, under + 0.5, z);
  kit.truss(frame(x), half * 2 + 7, 9, 10, 8, paint);
  for (const s of [-1, 1]) kit.truss(frame(x + s * (half + 3.5 + 32)), 64, 9, 10, 7, paint);
  kit.box('concrete', V(x, under + 1.2, z), V(200, 0.7, 8), '#77736a', { solid: false });
  for (const s of [-1, 1]) {
    const px = x + s * (half + 3.5);
    kit.box('concrete', V(px, -2, z), V(11, 15, 17), '#a19c90');
    for (const dx of [-3, 3]) for (const dz of [-5, 5]) kit.beam('steel', V(px + dx, 5, z + dz), V(px + dx, under, z + dz), 1, 1, paint);
    for (const dz of [-5, 5]) {
      kit.beam('steel', V(px - 3, 5, z + dz), V(px + 3, under, z + dz), 0.5, 0.5, paint);
      kit.beam('steel', V(px + 3, 5, z + dz), V(px - 3, under, z + dz), 0.5, 0.5, paint);
    }
    kit.solid(V(px, under / 2 + 2, z), V(7.5, under, 11.5));
  }
  kit.marks(x, under + 6, z + 5.4);
  // Work lamps along the lower edge, so the gap shows in the shade.
  for (let a = -28; a <= 28; a += 8) kit.box('lamp', V(x + a, under - 0.5, z + 4.9), V(0.9, 0.7, 0.5), '#ffe2a8', { solid: false });
}

export function buildBridges() {
  const kit = new Kit();
  [arch, fallen, viaduct, wreck, truss, buildDam].forEach((build) => build(kit));
  return { geometries: kit.merged(), solids: kit.solids };
}

// A place above the river, pointing at the river a little ahead, or at z = to.
function over({ z, y, to = z - 260 }) {
  const x = centerX(z);
  return { position: V(x, y, z), heading: Math.atan2(x - centerX(to), z - to) };
}

// What the run asks for, in order: cross z inside the opening. from is where you restart when
// you miss it: far enough back to see it and set up, already flying. miss: what to say then. tip:
// what to say when it is next. along: there is no room to restart in front of it, so you fly the
// one before it again too.
const UNDER = 'Go under the bridge';
const HOLE = 'Go through the hole in the rubble';
export const GATES = [
  { z: BRIDGES.arch.z, open: (x, y) => Math.abs(x - BRIDGES.arch.x) < ARCH.half && y < archY(x - BRIDGES.arch.x), from: { z: 1540, y: 280 }, miss: UNDER },
  { z: HEAPS.fallen.z, open: (x, y) => inHole(HEAPS.fallen, x, y), from: { z: 640, y: 125 }, miss: HOLE },
  { z: BRIDGES.viaduct.z, open: (x, y) => Math.abs(x - BRIDGES.viaduct.x) < 95 && y < STONE.deck, along: true, miss: UNDER },
  { z: HEAPS.wreck.z, open: (x, y) => inHole(HEAPS.wreck, x, y), from: { z: -300, y: 108 }, miss: HOLE },
  { z: BRIDGES.truss.z, open: (x, y) => Math.abs(x - BRIDGES.truss.x) < 90 && y < TRUSS.under, along: true, miss: UNDER },
  // At the far end, so a crash anywhere in the crack puts you back in front of it.
  { z: CRACK.z - CRACK.long, open: (x, y) => Math.abs(x - centerX(CRACK.z - CRACK.long)) < 20 && y < 112, from: { z: -1420, y: 45 }, miss: 'Go through the crack' },
  { z: DAM_Z - 34, open: (x, y) => room({ x, y, z: DAM_Z - 34 }) > 0, from: { z: -2130, y: 45, to: DAM_Z }, miss: 'Go through the gate', tip: 'Hit the red lock with a rocket.' },
  { z: TUNNEL.end - 12, open: (x, y) => Math.abs(x - TUNNEL.x) < 40 && y > 60 && y < 160, from: { z: DAM_Z - 36, y: 35 }, miss: 'Go through the tunnel' },
].map((g) => (g.from ? { ...g, from: over(g.from) } : g));
export const START = over({ z: 2150, y: 282 });
export const FINISH_Z = TUNNEL.end - 330;
