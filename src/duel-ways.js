// Ways through the duel's city for its bot: which places in the air are free, and how to get from one to
// another round the corners, under the raised road and through the station. No drawing, runs in Node.
import * as THREE from 'three';

const SIDE = 16; // m, a cell along the ground
const TALL = 14; // m, and upward
const LOW = 12; // m, the middle of the lowest cells above the street
const LAYERS = 23; // so up to 320 m: hovering high above the city is no place to hide
const ROOM = 8; // m, a cell is free when a ball of this radius fits in its middle
const MARGIN = 90; // m, keep this far from the edge of the map
const MOST = 5000; // cells looked at for one way, then it takes the best it has

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _hit = new THREE.Vector3();

const STEPS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
  if (x || y || z) STEPS.push({ x, y, z, far: Math.hypot(x * SIDE, y * TALL, z * SIDE) });
}

export class Ways {
  constructor(world) {
    this.world = world;
    const { x0, x1, z0, z1 } = world.bounds;
    this.x0 = x0 + MARGIN;
    this.z0 = z0 + MARGIN;
    this.y0 = world.bases[0].pad.y + LOW;
    this.nx = Math.floor((x1 - x0 - 2 * MARGIN) / SIDE);
    this.nz = Math.floor((z1 - z0 - 2 * MARGIN) / SIDE);
    const n = this.nx * this.nz * LAYERS;
    this.free = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.place(i, _a);
      this.free[i] = !world.insideBuilding(_a, ROOM) && _a.y - world.groundHeight(_a.x, _a.z) > 9 ? 1 : 0;
    }
    this.top = this.y0 + (LAYERS - 1) * TALL;
    this.cost = new Float32Array(n);
    this.from = new Int32Array(n);
    this.seen = new Int32Array(n); // the number of the search that reached this cell
    this.done = new Int32Array(n);
    this.search = 0;
  }

  place(i, out) {
    const layer = Math.floor(i / (this.nx * this.nz));
    const flat = i % (this.nx * this.nz);
    return out.set(this.x0 + ((flat % this.nx) + 0.5) * SIDE, this.y0 + layer * TALL, this.z0 + (Math.floor(flat / this.nx) + 0.5) * SIDE);
  }

  index(x, y, z) {
    return x < 0 || y < 0 || z < 0 || x >= this.nx || y >= LAYERS || z >= this.nz ? -1 : (y * this.nz + z) * this.nx + x;
  }

  // The free cell nearest to a place, or -1.
  near(p) {
    const x = Math.floor((p.x - this.x0) / SIDE);
    const y = Math.round((p.y - this.y0) / TALL);
    const z = Math.floor((p.z - this.z0) / SIDE);
    const inside = (v, n) => Math.min(n - 1, Math.max(0, v));
    let best = -1;
    let least = Infinity;
    for (let r = 0; r < 4 && best < 0; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const i = this.index(inside(x, this.nx) + dx, inside(y, LAYERS) + dy, inside(z, this.nz) + dz);
        if (i < 0 || !this.free[i]) continue;
        const far = this.place(i, _b).distanceToSquared(p);
        if (far < least) {
          least = far;
          best = i;
        }
      }
    }
    return best;
  }

  // Can a helicopter fly straight from one place to the other?
  clear(from, to, room = 7.5) {
    const n = Math.max(1, Math.ceil(from.distanceTo(to) / 5));
    for (let i = 1; i <= n; i++) {
      _a.lerpVectors(from, to, i / n);
      if (this.world.insideBuilding(_a, room) || _a.y - this.world.groundHeight(_a.x, _a.z) < 5) return false;
    }
    return true;
  }

  sight(from, to) {
    return !this.world.buildingHit(from, to, _hit);
  }

  // The way between two places as a list of points, or null. price(p) says how many times its length a step
  // there costs: more than 1 where it is better not to be.
  find(from, to, price) {
    const start = this.near(from);
    const end = this.near(to);
    if (start < 0 || end < 0) return null;
    const { nx, nz, cost, from: back, seen, done } = this;
    const id = ++this.search;
    const goal = this.place(end, new THREE.Vector3());
    const heap = [];
    const rank = [];
    const push = (i, r) => {
      let k = heap.length;
      heap.push(i);
      rank.push(r);
      while (k) {
        const up = (k - 1) >> 1;
        if (rank[up] <= r) break;
        heap[k] = heap[up];
        rank[k] = rank[up];
        k = up;
      }
      heap[k] = i;
      rank[k] = r;
    };
    const pop = () => {
      const top = heap[0];
      const i = heap.pop();
      const r = rank.pop();
      const n = heap.length;
      let k = 0;
      while (n) {
        let c = 2 * k + 1;
        if (c >= n) break;
        if (c + 1 < n && rank[c + 1] < rank[c]) c++;
        if (rank[c] >= r) break;
        heap[k] = heap[c];
        rank[k] = rank[c];
        k = c;
      }
      if (n) {
        heap[k] = i;
        rank[k] = r;
      }
      return top;
    };
    cost[start] = 0;
    back[start] = -1;
    seen[start] = id;
    push(start, 0);
    let last = start;
    let left = Infinity;
    for (let looked = 0; heap.length && looked < MOST; looked++) {
      const i = pop();
      if (done[i] === id) continue;
      done[i] = id;
      const away = this.place(i, _b).distanceTo(goal);
      if (away < left) {
        left = away;
        last = i;
      }
      if (i === end) break;
      const layer = Math.floor(i / (nx * nz));
      const row = Math.floor((i % (nx * nz)) / nx);
      const column = i % nx;
      for (const s of STEPS) {
        const j = this.index(column + s.x, layer + s.y, row + s.z);
        if (j < 0 || !this.free[j] || done[j] === id) continue;
        const c = cost[i] + s.far * (price ? price(this.place(j, _b), j) : 1);
        if (seen[j] === id && cost[j] <= c) continue;
        seen[j] = id;
        cost[j] = c;
        back[j] = i;
        push(j, c + this.place(j, _b).distanceTo(goal) * 1.5);
      }
    }
    const way = [];
    for (let i = last; i >= 0; i = back[i]) way.push(this.place(i, new THREE.Vector3()));
    return way.reverse();
  }
}
