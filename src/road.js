// The road between the two bases of the lane game. It finds its own way over the island: flat
// ground is cheap, slopes, water and buildings are not. The same island always gives the same road.
import * as THREE from 'three';
import { WORLD } from './world.js';

const GRID = 50; // m between the points it searches
const EASY = 0.13; // a slope tanks climb without a detour
const SPACING = 8; // m between the points of the finished road

// The ends: the airfield is ours, the military base theirs. off: how far from the middle of the
// place the road starts, so tanks do not come out of a building.
const ENDS = [{ kind: 'airfield', off: 260 }, { kind: 'base', off: 250 }];

export function planRoad(world) {
  const ends = ENDS.map(({ kind }) => world.sites.find((s) => s.kind === kind));
  const points = ends.map((s, i) => {
    const o = ends[1 - i];
    const d = Math.hypot(o.x - s.x, o.z - s.z);
    return [s.x + ((o.x - s.x) / d) * ENDS[i].off, s.z + ((o.z - s.z) / d) * ENDS[i].off];
  });
  const side = Math.floor((WORLD.bound * 2) / GRID) + 1;
  const xOf = (i) => (i % side) * GRID - WORLD.bound;
  const zOf = (i) => Math.floor(i / side) * GRID - WORLD.bound;
  const cellOf = ([x, z]) => Math.round((z + WORLD.bound) / GRID) * side + Math.round((x + WORLD.bound) / GRID);
  const probe = new THREE.Vector3();
  const blocked = new Map();
  const isBlocked = (i) => {
    if (!blocked.has(i)) {
      const h = world.groundHeight(xOf(i), zOf(i));
      blocked.set(i, h < 5 || world.insideBuilding(probe.set(xOf(i), h + 3, zOf(i)), 16));
    }
    return blocked.get(i);
  };

  // A* over the grid, 16 directions so it does not zigzag.
  const steps = [];
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) && Math.abs(dx * dz) !== 4 && !(dx * dz === 0 && Math.abs(dx + dz) === 2)) steps.push([dx, dz]);
  const start = cellOf(points[0]);
  const goal = cellOf(points[1]);
  const guess = (i) => Math.hypot(xOf(i) - xOf(goal), zOf(i) - zOf(goal));
  const cost = new Map([[start, 0]]);
  const from = new Map();
  const done = new Set();
  const heap = [[guess(start), start]];
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (heap[i][0] <= heap[k][0]) break;
        [heap[k], heap[i]] = [heap[i], heap[k]];
        i = k;
      }
    }
    return top;
  };
  while (heap.length) {
    const [, here] = pop();
    if (here === goal) break;
    if (done.has(here)) continue;
    done.add(here);
    const hx = here % side;
    const hz = Math.floor(here / side);
    const h = world.groundHeight(xOf(here), zOf(here));
    for (const [dx, dz] of steps) {
      if (hx + dx < 0 || hz + dz < 0 || hx + dx >= side || hz + dz >= side) continue;
      const next = here + dz * side + dx;
      if (done.has(next) || (next !== goal && isBlocked(next))) continue;
      const run = Math.hypot(dx, dz) * GRID;
      const mid = world.groundHeight((xOf(here) + xOf(next)) / 2, (zOf(here) + zOf(next)) / 2);
      if (mid < 4) continue;
      const end = world.groundHeight(xOf(next), zOf(next));
      const slope = Math.max(Math.abs(mid - h), Math.abs(end - mid)) / (run / 2);
      const c = cost.get(here) + run * (1 + (slope / EASY) ** 2);
      if (c < (cost.get(next) ?? Infinity)) {
        cost.set(next, c);
        from.set(next, here);
        push([c + guess(next), next]);
      }
    }
  }
  if (!from.has(goal)) throw new Error('No road between the two bases');
  const cells = [];
  for (let i = goal; i !== undefined; i = from.get(i)) cells.unshift(i);

  // Round the corners, then space the points evenly.
  const raw = cells.map((i) => new THREE.Vector3(xOf(i), 0, zOf(i)));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < raw.length - 1; i++) raw[i].multiplyScalar(2).add(raw[i - 1]).add(raw[i + 1]).divideScalar(4);
  }
  const curve = new THREE.CatmullRomCurve3(raw, false, 'centripetal');
  curve.arcLengthDivisions = raw.length * 12;
  const n = Math.round(curve.getLength() / SPACING);
  const path = curve.getSpacedPoints(n);
  for (const p of path) p.y = world.groundHeight(p.x, p.z);
  return new Road(path, curve.getLength());
}

class Road {
  constructor(points, length) {
    this.points = points;
    this.length = length;
  }

  // The point s metres from our base, on the ground.
  at(s, out) {
    const u = (s / this.length) * (this.points.length - 1);
    const i = Math.min(this.points.length - 2, Math.floor(u));
    return out.lerpVectors(this.points[i], this.points[i + 1], u - i);
  }

  // Level direction there, toward the enemy base.
  direction(s, out) {
    const u = (s / this.length) * (this.points.length - 1);
    const i = Math.max(1, Math.min(this.points.length - 3, Math.floor(u)));
    return out.subVectors(this.points[i + 2], this.points[i - 1]).setY(0).normalize();
  }
}
