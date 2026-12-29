// Turns a shape (src/canyon-shape.js, the special wood in src/forest-shape.js) into something to draw
// and to crash into. The shape is measured on a grid of points once at load. The drawn surface and the hits both come from those
// same numbers, so what you see is what you touch. No scene or materials here, and no three: most of
// it runs in background threads (src/rock-worker.js).
import { SUN, smoothstep } from './noise.js';
import { AREA, column, airAt } from './canyon-shape.js';
import { shadeOf } from './project-shape.js';
import { WOOD_AREA, woodColumn, woodAt, grain } from './forest-shape.js';
import { FOREST, RIM, plateau } from './layout.js';

const B = 16; // cells per block
const S = B + 1;
export const FAR = 60; // m, what a block without rock near it answers
const FINE = 500; // blocks keep whole numbers, this many to a meter, in half the memory

const SUN_DIR = SUN.map((v) => v / Math.hypot(...SUN));
class V {
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
}

export class Rock {
  // area: the box to measure. cell: m between two points. column(x, z) and airAt(column, y): the shape.
  // tall: a shape with a high box. Its light must not take the FAR of empty blocks for a real distance,
  // or a ray that travels far through empty air ends up in the shade.
  constructor({ area, cell, tall = false }) {
    this.area = area;
    this.tall = tall;
    this.cell = cell;
    const size = this.size = B * cell;
    const nx = this.nx = Math.ceil((area.x1 - area.x0) / size);
    const ny = this.ny = Math.ceil((area.y1 - area.y0) / size);
    const nz = this.nz = Math.ceil((area.z1 - area.z0) / size);
    this.blocks = new Array(nx * ny * nz);
  }

  // Fills the rows from..to of blocks. Returns [place, numbers] pairs.
  // A shape with block(x0, z0, cell, S) makes all columns of a block at once, and each column says
  // between which heights there can be a surface (low, high). For land that is mostly a height, that is
  // much faster than guessing from the middle.
  measure(shape, from = 0, to = this.nz) {
    const { area, cell, size, nx, ny } = this;
    const found = [];
    let columns = new Array(S * S);
    for (let bz = from; bz < to; bz++) {
      for (let bx = 0; bx < nx; bx++) {
        const x0 = area.x0 + bx * size;
        const z0 = area.z0 + bz * size;
        const middle = shape.block ? null : shape.column(x0 + size / 2, z0 + size / 2);
        let ready = false;
        let bottom = Infinity;
        let top = -Infinity;
        if (shape.block) {
          columns = shape.block(x0, z0, cell, S);
          ready = true;
          for (const c of columns) {
            bottom = Math.min(bottom, c.low);
            top = Math.max(top, c.high);
          }
        }
        for (let by = 0; by < ny; by++) {
          const y0 = area.y0 + by * size;
          const key = (bz * ny + by) * nx + bx;
          const d = middle ? shape.airAt(middle, y0 + size / 2) : y0 > top ? Infinity : y0 + size < bottom ? -Infinity : 0;
          if (Math.abs(d) > size * 1.15) {
            found.push([key, Math.sign(d) * FAR]);
            continue;
          }
          if (!ready) {
            for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) columns[j * S + i] = shape.column(x0 + i * cell, z0 + j * cell);
            ready = true;
          }
          const v = new Int16Array(S * S * S);
          let low = Infinity;
          let high = -Infinity;
          for (let j = 0; j < S; j++) {
            for (let i = 0; i < S; i++) {
              const c = columns[j * S + i];
              for (let h = 0; h < S; h++) {
                const n = Math.min(FAR, Math.max(-FAR, shape.airAt(c, y0 + h * cell)));
                v[(j * S + h) * S + i] = Math.round(n * FINE);
                if (n < low) low = n;
                if (n > high) high = n;
              }
            }
          }
          found.push([key, low >= FAR ? FAR : high <= -FAR ? -FAR : v]);
        }
      }
    }
    return found;
  }

  take(found) {
    for (const [key, v] of found) this.blocks[key] = v;
    return this;
  }

  has(x, z) {
    return x >= this.area.x0 && x < this.area.x1 && z >= this.area.z0 && z < this.area.z1;
  }

  // m to the nearest rock, less than 0 inside it. Exact close to rock, never more than FAR.
  at(x, y, z) {
    if (y >= this.area.y0 + this.ny * this.size) return FAR;
    if (y < this.area.y0) return -FAR;
    const fx = (x - this.area.x0) / this.cell;
    const fy = (y - this.area.y0) / this.cell;
    const fz = (z - this.area.z0) / this.cell;
    const bx = Math.floor(fx / B);
    const by = Math.floor(fy / B);
    const bz = Math.floor(fz / B);
    if (bx < 0 || bz < 0 || bx >= this.nx || bz >= this.nz) return FAR;
    const v = this.blocks[(bz * this.ny + by) * this.nx + bx];
    if (typeof v === 'number') return v;
    const lx = fx - bx * B;
    const ly = fy - by * B;
    const lz = fz - bz * B;
    const i = Math.min(B - 1, Math.floor(lx));
    const h = Math.min(B - 1, Math.floor(ly));
    const j = Math.min(B - 1, Math.floor(lz));
    const tx = lx - i;
    const ty = ly - h;
    const tz = lz - j;
    const o = (j * S + h) * S + i;
    const p = o + S;
    const q = o + S * S;
    const r = q + S;
    const a = (v[o] + (v[o + 1] - v[o]) * tx) * (1 - ty) + (v[p] + (v[p + 1] - v[p]) * tx) * ty;
    const b = (v[q] + (v[q + 1] - v[q]) * tx) * (1 - ty) + (v[r] + (v[r + 1] - v[r]) * tx) * ty;
    return (a + (b - a) * tz) / FINE;
  }

  // The value at a grid point, for building the surface, in units of 1 / FINE m.
  point(i, h, j) {
    if (h < 0) return -FAR * FINE;
    const bx = Math.min(this.nx - 1, Math.floor(i / B));
    const by = Math.floor(h / B);
    const bz = Math.min(this.nz - 1, Math.floor(j / B));
    if (by >= this.ny) return FAR * FINE;
    const v = this.blocks[(bz * this.ny + by) * this.nx + bx];
    return typeof v === 'number' ? v * FINE : v[((j - bz * B) * S + h - by * B) * S + i - bx * B];
  }

  // The first ground under a point. Inside rock: the way up out of it.
  under(x, y, z) {
    let h = y;
    let d = this.at(x, h, z);
    if (d <= 0) {
      while (d <= 0 && h < this.area.y1 + 60) {
        h += 4;
        d = this.at(x, h, z);
      }
      return h - 2;
    }
    let before = h;
    while (d > 0 && h > this.area.y0) {
      before = h;
      h -= Math.max(1.5, d * 0.6);
      d = this.at(x, h, z);
    }
    for (let k = 0; k < 5; k++) {
      const m = (h + before) / 2;
      if (this.at(x, m, z) > 0) before = m;
      else h = m;
    }
    return (h + before) / 2;
  }

  normal(x, y, z, out) {
    const e = this.cell / 2;
    const nx = this.at(x + e, y, z) - this.at(x - e, y, z);
    const ny = this.at(x, y + e, z) - this.at(x, y - e, z);
    const nz = this.at(x, y, z + e) - this.at(x, y, z - e);
    const long = Math.hypot(nx, ny, nz);
    // Without a direction a corner would turn black, and the glow spreads that over the screen.
    return long > 1e-5 ? out.set(nx / long, ny / long, nz / long) : out.set(0, 1, 0);
  }

  // Sun (0 to 1) and open sky (0 to 1) at a spot of the surface. The sun does not move, so this is
  // worked out once.
  light(p, n) {
    let sun = 1;
    if (n.x * SUN_DIR[0] + n.y * SUN_DIR[1] + n.z * SUN_DIR[2] <= 0) sun = 0;
    for (let t = 14; sun > 0 && t < 1300; ) {
      const y = p.y + SUN_DIR[1] * t + n.y * 5;
      if (y > this.area.y1) break;
      const d = this.at(p.x + SUN_DIR[0] * t + n.x * 5, y, p.z + SUN_DIR[2] * t + n.z * 5);
      if (!this.tall || d < FAR - 0.5) sun = Math.min(sun, smoothstep(-0.02, 0.09, d / t + 0.01));
      t += Math.max(9, d * 0.9);
    }
    let sky = 0;
    for (const [dx, dy, dz] of SKY) {
      let open = 1;
      const face = dx * n.x + dy * n.y + dz * n.z;
      if (face < 0.05) continue;
      for (let t = 16; open > 0 && t < 520; ) {
        const y = p.y + dy * t + n.y * 5;
        if (y > this.area.y1) break;
        const d = this.at(p.x + dx * t + n.x * 5, y, p.z + dz * t + n.z * 5);
        if (!this.tall || d < FAR - 0.5) open = Math.min(open, smoothstep(-0.05, 0.35, d / t));
        t += Math.max(14, d);
      }
      sky += open * SKY_SHARE;
    }
    return [sun, Math.min(1, sky)];
  }
}
const SKY = [[0, 1, 0]];
for (let k = 0; k < 6; k++) SKY.push([Math.cos((k * Math.PI) / 3) * 0.8, 0.6, Math.sin((k * Math.PI) / 3) * 0.8]);
const SKY_SHARE = 1 / 4.6;

// The same rock, but something else (a distance like at) also takes light away.
export const shaded = (rock, shade) => Object.assign(Object.create(rock), { at: (x, y, z) => Math.min(rock.at(x, y, z), shade(x, y, z)) });

// The surface as triangles, in pieces of `per` blocks each side so the ones out of sight are skipped.
// Every cell that the surface crosses gets one corner, in the middle of the crossings (surface nets).
// skip(p): leave this corner out. shade: see shaded. more(p, n): more numbers for every corner.
// rows: which rows of pieces, for sharing the work. step: 2 or 4 makes a coarser surface for far away.
// Its pieces overlap a little, so no gap opens where a coarse one meets a fine one.
// plain(x, z): away from everything interesting, so no fine surface is made there.
export function skin(rock, { per = 2, skip = null, more = null, rows = null, step = 1, shade = null, plain = null } = {}) {
  const { area, cell, nx, ny, nz } = rock;
  const lamp = shade ? shaded(rock, shade) : rock;
  const list = [];
  const C = (per * B) / step;
  const pad = step > 1 ? 1 : 0;
  const W = C + 1 + pad * 2; // one more cell before the first, so pieces meet
  const off = 1 + pad;
  const p = new V();
  const n = new V();
  for (let bz = 0; bz < nz; bz += per) {
    if (rows && !rows.includes(bz / per)) continue;
    for (let bx = 0; bx < nx; bx += per) {
      const i0 = bx * B;
      const j0 = bz * B;
      if (plain && step === 1 && plain(area.x0 + (bx + per / 2) * rock.size, area.z0 + (bz + per / 2) * rock.size)) continue;
      const H = (ny * B) / step;
      const ids = new Int32Array(W * W * (H + 1)).fill(-1);
      const pos = [];
      const nor = [];
      const lit = [];
      const extra = [];
      const index = [];
      const v = new Float32Array(8);
      const idAt = (i, h, j) => ids[((j + off) * (H + 1) + h) * W + i + off];
      for (let j = -off; j < C + pad; j++) {
        for (let i = -off; i < C + pad; i++) {
          if (i0 + i * step < 0 || j0 + j * step < 0 || i0 + (i + 1) * step > nx * B || j0 + (j + 1) * step > nz * B) continue;
          for (let h = 0; h < H; h++) {
            // Whole blocks without a surface are skipped.
            if ((h * step) % B === 0) {
              const b = rock.blocks[(Math.floor((j0 + j * step) / B) * ny + (h * step) / B) * nx + Math.floor((i0 + i * step) / B)];
              if (typeof b === 'number') {
                h += B / step - 1;
                continue;
              }
            }
            let mask = 0;
            for (let c = 0; c < 8; c++) {
              v[c] = rock.point(i0 + (i + (c & 1)) * step, (h + ((c >> 1) & 1)) * step, j0 + (j + (c >> 2)) * step);
              if (v[c] > 0) mask |= 1 << c;
            }
            if (mask === 0 || mask === 255) continue;
            let sx = 0;
            let sy = 0;
            let sz = 0;
            let count = 0;
            for (let c = 0; c < 8; c++) {
              for (const bit of [1, 2, 4]) {
                if (c & bit) continue;
                const e = c | bit;
                if (v[c] > 0 === v[e] > 0) continue;
                const t = v[c] / (v[c] - v[e]);
                sx += (c & 1) + (bit === 1 ? t : 0);
                sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
                sz += (c >> 2) + (bit === 4 ? t : 0);
                count++;
              }
            }
            p.set(area.x0 + (i0 + (i + sx / count) * step) * cell, area.y0 + (h + sy / count) * step * cell, area.z0 + (j0 + (j + sz / count) * step) * cell);
            if (skip?.(p)) continue;
            ids[((j + off) * (H + 1) + h) * W + i + off] = pos.length / 3;
            rock.normal(p.x, p.y, p.z, n);
            pos.push(p.x, p.y, p.z);
            nor.push(n.x, n.y, n.z);
            if (more) extra.push(...more(p, n));
            lit.push(...lamp.light(p, n));
          }
        }
      }
      if (!pos.length) continue;
      // Each crossed edge of the grid makes one square between the four cells round it.
      const quad = (a, b, c, d, flip) => {
        if (a < 0 || b < 0 || c < 0 || d < 0) return;
        if (flip) index.push(a, b, c, a, c, d);
        else index.push(a, c, b, a, d, c);
      };
      const at = (i, h, j) => rock.point(i0 + i * step, h * step, j0 + j * step) > 0;
      for (let j = -pad; j < C + pad; j++) {
        for (let i = -pad; i < C + pad; i++) {
          if (i0 + (i + 1) * step > nx * B || j0 + (j + 1) * step > nz * B) continue;
          for (let h = 1; h < H; h++) {
            if (idAt(i, h, j) < 0) continue;
            const o = at(i, h, j);
            if (o !== at(i + 1, h, j)) quad(idAt(i, h - 1, j - 1), idAt(i, h, j - 1), idAt(i, h, j), idAt(i, h - 1, j), !o);
            if (o !== at(i, h + 1, j)) quad(idAt(i - 1, h, j - 1), idAt(i - 1, h, j), idAt(i, h, j), idAt(i, h, j - 1), !o);
            if (o !== at(i, h, j + 1)) quad(idAt(i - 1, h - 1, j), idAt(i, h - 1, j), idAt(i, h, j), idAt(i - 1, h, j), !o);
          }
        }
      }
      list.push({ bx, bz, step, position: new Float32Array(pos), normal: new Float32Array(nor), light: new Float32Array(lit), extra: new Float32Array(extra), index: new Uint32Array(index) });
    }
  }
  return list;
}

// Flat enough for sheet to draw it?
const flat = (rock, x, z) => !rock.has(x, z) || (rock.at(x, RIM - 60, z) < -20 && rock.at(x, plateau(x, z) - 11, z) < 0);
// The rock leaves its flat top to sheet, but only where sheet surely draws all round, so they overlap.
const OVERLAP = [[-32, -32], [32, -32], [-32, 32], [32, 32], [0, 0], [-32, 0], [32, 0], [0, -32], [0, 32]];
const plainRock = (rock) => (p) => p.y > RIM - 30 && Math.abs(p.y - plateau(p.x, p.z)) < 5 && p.x < rock.area.x1 - 50
  && OVERLAP.every(([x, z]) => flat(rock, p.x + x, p.z + z));

// The plateau away from the canyon is nearly flat, so it needs only a few big squares: 80 m near the
// canyon, 20 m along its edge (where they reach a little under the fine surface), and 200 m far away.
// areas: places that draw their own ground.
export function sheet(rock, areas = [FOREST]) {
  const pos = [];
  const index = [];
  const plain = (x, z) => flat(rock, x, z);
  const taken = (x, z) => areas.some((a) => x >= a.x0 && x < a.x1 && z >= a.z0 && z < a.z1);
  const add = (x, z, size) => {
    const o = pos.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) pos.push(x + i * size, plateau(x + i * size, z + j * size) - 0.35, z + j * size);
    index.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  };
  const cut = (x, z, size) => {
    let all = true;
    let any = false;
    for (let a = 0; a <= size; a += 20) {
      for (let b = 0; b <= size; b += 20) {
        if (plain(x + a, z + b)) any = true;
        else all = false;
      }
    }
    if (all) add(x, z, size);
    else if (any && size > 20) for (const i of [0, 1]) for (const j of [0, 1]) cut(x + (i * size) / 2, z + (j * size) / 2, size / 2);
  };
  const near = { x0: -2800, x1: 3200, z0: -10400, z1: 5200 };
  for (let x = near.x0; x < near.x1; x += 80) for (let z = near.z0; z < near.z1; z += 80) if (!taken(x + 40, z + 40)) cut(x, z, 80);
  // Next to finer ground the big squares are split, or the sky shows through where the heights differ.
  const touches = (r, x, z) => x <= r.x1 && x + 200 >= r.x0 && z <= r.z1 && z + 200 >= r.z0;
  for (let x = -12000; x < 24000; x += 200) {
    for (let z = -19600; z < 20000; z += 200) {
      if ((x >= near.x0 && x < near.x1 && z >= near.z0 && z < near.z1) || taken(x + 100, z + 100)) continue;
      const size = areas.some((a) => touches(a, x, z)) ? 20 : touches(near, x, z) ? 40 : 200;
      for (let i = 0; i < 200; i += size) for (let j = 0; j < 200; j += size) add(x + i, z + j, size);
    }
  }
  return { position: new Float32Array(pos), index: new Uint32Array(index) };
}

// Every surface is made twice: fine for close, coarse for further away. A third one was not faster, and
// the river is narrower than its cells.
export const STEPS = [1, 2];

// The shapes that get measured.
const _g = new V();
export const SHAPES = {
  canyon: { area: AREA, cell: 10, column, airAt, skin: (rock) => ({ skip: plainRock(rock), shade: shadeOf }), weight: (z) => (z < -7650 || z > -5300 ? (z < -9000 ? 1.7 : 1) : z > -5700 ? 1.7 : 4.2) }, // the city's shadows take longer
  wood: {
    area: WOOD_AREA,
    cell: 6,
    column: woodColumn,
    airAt: woodAt,
    skin: () => ({
      more(p) {
        grain(p.x, p.y, p.z, _g);
        return [_g.x, _g.y, _g.z];
      },
    }),
  },
};

// Shapes in files of their own, each with a SHAPE like the ones above. Loaded only when needed.
const MORE = { giants: './giants-shape.js', dam: './project-shape.js', fjord: './fjord-shape.js', mountains: './mountains-shape.js' };
export const shapeOf = async (name) => SHAPES[name] ?? (await import(MORE[name])).SHAPE;

// Background threads that all shapes share. A free one takes the next piece of the first shape in
// line, so no core waits. They end when nothing is left to do.
const pool = { threads: [], line: [], shapes: 0 };
function hand(thread) {
  // One piece in hand and one waiting, so a busy page does not hold the threads up.
  while (thread.jobs.length < 2 && pool.line.length) {
    let first = 0;
    pool.line.forEach((job, i) => { if (job.turn < pool.line[first].turn) first = i; });
    const [job] = pool.line.splice(first, 1);
    thread.jobs.push(job);
    thread.postMessage(job.message);
  }
}
function ask(turn, message) {
  if (!pool.threads.length) {
    const count = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 2));
    pool.threads = Array.from({ length: count }, () => {
      const thread = new Worker(new URL('./rock-worker.js', import.meta.url), { type: 'module' });
      thread.jobs = [];
      thread.onmessage = (e) => {
        const job = thread.jobs.shift();
        if (e.data.error) job.failed(new Error(e.data.error));
        else job.done(e.data);
        hand(thread);
      };
      thread.onerror = (e) => {
        for (const job of thread.jobs.splice(0)) job.failed(new Error(e.message || 'A background thread could not start'));
        hand(thread);
      };
      return thread;
    });
  }
  return new Promise((done, failed) => {
    pool.line.push({ turn, message, done, failed });
    const free = pool.threads.reduce((a, b) => (b.jobs.length < a.jobs.length ? b : a));
    hand(free);
  });
}

// Measures a shape and makes its surface: { rock, parts }. In a browser the threads do the work.
const ready = new Map();
let turns = 0;
// Starts on shapes that are needed soon, the first ones first.
export function prepare(names) {
  if (typeof Worker === 'undefined') return;
  for (const name of names) {
    const made = make(name);
    made.catch(() => {}); // build reports it
    ready.set(name, made);
  }
}

export function build(name) {
  const made = ready.get(name) ?? make(name);
  ready.delete(name);
  return made;
}

async function make(name) {
  const turn = turns++;
  pool.shapes++;
  try {
    const shape = await shapeOf(name);
    const rock = new Rock(shape);
    if (typeof Worker === 'undefined') {
      rock.take(rock.measure(shape));
      return { rock, parts: (shape.steps ?? STEPS).flatMap((step) => skin(rock, { ...shape.skin(rock), step })) };
    }
    await Promise.all(Array.from({ length: rock.nz }, (_, row) => ask(turn, { name, measure: row }).then((found) => rock.take(found))));
    // Then the surface, a stretch at a time, all with about as much rock. A thread gets only the
    // blocks it can see from there: copying the whole canyon to every thread takes seconds.
    const level = rock.nx * rock.ny;
    const rows = Math.ceil(rock.nz / 2);
    const load = Array.from({ length: rows }, (_, r) => rock.blocks.slice(r * 2 * level, (r + 1) * 2 * level).filter((v) => typeof v !== 'number').length * (shape.weight?.(rock.area.z0 + r * 2 * rock.size) ?? 1));
    const fair = Math.max(load.reduce((sum, n) => sum + n, 0) / 16, 60);
    const jobs = [];
    for (let row = 0; row < rows; ) {
      const mine = [];
      for (let done = 0; row < rows && (!mine.length || done + load[row] / 2 < fair); row++) {
        done += load[row];
        mine.push(row);
      }
      const from = Math.max(0, mine[0] * 2 - Math.ceil(420 / rock.size)) * level;
      const to = (mine.at(-1) * 2 + 2 + Math.ceil(760 / rock.size)) * level; // the sun is on this side
      jobs.push(ask(turn, { name, skin: mine, from, blocks: rock.blocks.slice(from, to) }));
    }
    const parts = (await Promise.all(jobs)).flat();
    return { rock, parts };
  } finally {
    if (!--pool.shapes) for (const thread of pool.threads.splice(0)) thread.terminate();
  }
}
