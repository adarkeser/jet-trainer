// The tunnel through the mountain behind the dam. First a tall hall, then a flat slot that slowly
// twists half a turn to the right. It is too low for level wings once it tilts, so a jet has to
// roll along with it and comes out upside down.
// Only numbers here. src/gorge-dam.js draws it.
import { smoothstep } from './world.js';

export const DAM_Z = -3190; // front face of the dam, where the gate is
export const TUNNEL = {
  x: -15,
  hall: { halfW: 17, halfH: 27, y: 35 },
  climb: [DAM_Z - 80, 280], // it starts to climb here, gently over this many meters
  narrow: DAM_Z - 280, // the hall starts to close here...
  slot: DAM_Z - 430, // ...and is a flat slot from here
  halfW: 17,
  halfH: 7,
  twist: [DAM_Z - 460, DAM_Z - 880], // where it turns over
  end: DAM_Z - 930, // it opens in the cliff over the lake
  endY: 112,
};

// The shape of the opening at z: middle height, half sizes and how far it has turned (radians,
// to the right as you fly).
export function section(z, out = {}) {
  const { hall, climb, narrow, slot, halfW, halfH, twist, end, endY } = TUNNEL;
  const closing = smoothstep(narrow, slot, z);
  const [from, ease] = climb;
  const gone = Math.min(from - end, Math.max(0, from - z));
  const rise = gone < ease ? (gone * gone) / (2 * ease) : gone - ease / 2;
  out.y = hall.y + ((endY - hall.y) * rise) / (from - end - ease / 2);
  out.w = hall.halfW + (halfW - hall.halfW) * closing;
  out.h = hall.halfH + (halfH - hall.halfH) * closing;
  const t = Math.min(1, Math.max(0, (twist[0] - z) / (twist[0] - twist[1])));
  out.turn = Math.PI * (0.35 * t * t * (3 - 2 * t) + 0.65 * t); // gentle at both ends
  out.round = Math.min(5, out.h * 0.75);
  return out;
}

// How far a point is inside the walls: positive in the open, negative in the rock.
const _s = {};
export function room(p) {
  const s = section(p.z, _s);
  const dx = p.x - TUNNEL.x;
  const dy = p.y - s.y;
  const c = Math.cos(s.turn);
  const n = Math.sin(s.turn);
  const a = Math.abs(dx * c - dy * n) - (s.w - s.round); // along the slot: (cos, -sin)
  const b = Math.abs(dx * n + dy * c) - (s.h - s.round);
  return s.round - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0);
}

// Is this spot in the mountain around the tunnel, where the rules above count?
export const underground = (x, y, z) => z < DAM_Z && z > TUNNEL.end - 11 && Math.abs(x - TUNNEL.x) < 45 && y < 175;
