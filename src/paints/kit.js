// The drawing tools every skin in this folder uses, in GLSL. A skin is one function, paint(), that is run
// for every pixel of the stealth jet's picture and sets C, the colour. '#d8442c' in a skin becomes a linear colour.
//
// Where the pixel is, in metres:
//   p       x (right is +) and s (distance aft: nose tip -9.75, tail 9.98). On a fin: height and s.
//   q       the same with x always positive, so what is drawn with q is mirrored
//   side    1 on the right half, -1 on the left
//   top, belly, fin (finOut: its outer face), and on top and belly one of: body, wing, stab
//   w, c    on a wing, tail or fin: 0 root to 1 tip, and 0 front edge to 1 rear edge
//   lead, trail, tip, root   distance to that edge in metres (99 on the body)
//   flap, aileron, wingtip, rudder   the moving panels and the tip
// What a skin may set: C colour, M metal, R roughness, G glow, K how much of the panel lines shows.
export const KIT = /* glsl */ `
vec2 p, q;
float side, w, c, lead, trail, tip, root;
bool top, belly, fin, finOut, body, wing, stab, flap, aileron, wingtip, rudder;
vec3 C;
float M, R, G, K;
const float PI = 3.14159265;
const float E = 0.008;

// ---- the jet's outline
float le(float a) { return -2.45 + (a - 1.95) * 0.88; }
float te(float a) { return 5.75 - (a - 1.95) * 0.27; }
float hullW(float s) { // half the width of the body, seen from above
  float v = mix(0.03, 0.425, sat((s + 9.75) / 0.95));
  v = mix(v, 0.585, sat((s + 8.8) / 1.0)); v = mix(v, 0.78, sat((s + 7.8) / 1.2)); v = mix(v, 0.95, sat((s + 6.6) / 1.4));
  v = mix(v, 1.08, sat((s + 5.2) / 0.65)); v = mix(v, 1.30, sat((s + 4.55) / 0.25)); v = mix(v, 1.98, sat((s + 4.3) / 0.75));
  v = mix(v, 2.08, sat((s + 3.55) / 0.6)); return mix(v, 2.05, sat((s + 1.0) / 6.0));
}
float glassW(float s) { // half the width of the canopy glass, 0 where there is none
  float t = sat((s + 7.15) / 5.15); return s < -7.15 || s > -2.0 ? 0.0 : 0.535 * pow(sat(sin(PI * pow(t, 0.93))), 0.62);
}

// ---- numbers that look random
uvec2 pcg(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; return v ^ (v >> 16u); }
vec2 h2(vec2 i) { return vec2(pcg(uvec2(ivec2(floor(i)) + 32768))) / 4294967295.0; }
float h1(vec2 i) { return h2(i).x; }
float h1(float i) { return h2(vec2(i, 7.0)).x; }
float noise(vec2 v) {
  vec2 i = floor(v), f = v - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y);
}
float fbm(vec2 v) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(v); v = mat2(1.6, 1.2, -1.2, 1.6) * v + 11.3; a *= 0.5; } return s / 0.97; }
float fbm3(vec2 v) { return (noise(v) * 0.55 + noise(v * 2.1 + 5.0) * 0.29 + noise(v * 4.3 + 9.0) * 0.16); }
float ridge(vec2 v) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { float n = 1.0 - abs(noise(v) * 2.0 - 1.0); s += a * n * n; v = mat2(1.6, 1.2, -1.2, 1.6) * v + 7.7; a *= 0.5; } return s; }
vec2 warp(vec2 v, float size, float amount) { return v + (vec2(fbm3(v / size), fbm3(v / size + 31.7)) - 0.5) * amount; }
// Cells: distance to the nearest border, distance to the middle, and the cell's number for h1 or h2
vec4 cells(vec2 v) {
  vec2 n = floor(v), f = v - n, mg, mr; float md = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), r = g + h2(n + g) * 0.86 + 0.07 - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float b = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(i, j), r = g + h2(n + g) * 0.86 + 0.07 - f; if (dot(mr - r, mr - r) > 0.0001) b = min(b, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec4(b, sqrt(md), n + mg);
}

// ---- shapes: distance in metres, negative inside
vec2 rot(vec2 v, float a) { float k = cos(a), n = sin(a); return vec2(v.x * k + v.y * n, v.y * k - v.x * n); }
float circ(vec2 v, float r) { return length(v) - r; }
float box(vec2 v, vec2 b) { vec2 d = abs(v) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float rbox(vec2 v, vec2 b, float r) { return box(v, b - r) - r; }
float ell(vec2 v, vec2 r) { float k = length(v / r), m = length(v / (r * r)); return m < 1e-5 ? -min(r.x, r.y) : k * (k - 1.0) / m; }
float seg(vec2 v, vec2 a, vec2 b) { vec2 e = b - a; return length(v - a - e * sat(dot(v - a, e) / dot(e, e))); }
float segT(vec2 v, vec2 a, vec2 b) { vec2 e = b - a; return sat(dot(v - a, e) / dot(e, e)); }
float tri(vec2 v, vec2 a, vec2 b, vec2 d) {
  vec2 e0 = b - a, e1 = d - b, e2 = a - d, v0 = v - a, v1 = v - b, v2 = v - d;
  vec2 k0 = v0 - e0 * sat(dot(v0, e0) / dot(e0, e0)), k1 = v1 - e1 * sat(dot(v1, e1) / dot(e1, e1)), k2 = v2 - e2 * sat(dot(v2, e2) / dot(e2, e2));
  float o = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 m = min(min(vec2(dot(k0, k0), o * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(k1, k1), o * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(k2, k2), o * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(m.x) * sign(m.y);
}
float leaf(vec2 v, float len, float wide) { // from (0,0) along +y
  v = vec2(abs(v.x), abs(v.y - len * 0.5)); float h = len * 0.5, d = (h * h - wide * wide * 0.25) / wide, r = d + wide * 0.5;
  return (v.y * d > (v.x + d) * h - 0.0 && v.x * h < (v.y - h) * -d + 0.0 ? length(v - vec2(0, h)) : length(v + vec2(d, 0)) - r);
}
float ngon(vec2 v, float r, float n) { float a = atan(v.x, v.y), k = 2.0 * PI / n; return cos(floor(0.5 + a / k) * k - a) * length(v) - r; }
float star(vec2 v, float r, float n, float in_) { // points up (-y is forward: turn it with rot)
  float k = PI / n, a = mod(atan(v.x, v.y) + k, 2.0 * k) - k; vec2 u = length(v) * vec2(cos(a), abs(sin(a)));
  vec2 A = vec2(r, 0), B = in_ * r * vec2(cos(k), sin(k)), e = B - A; vec2 d = u - A; float t = sat(dot(d, e) / dot(e, e));
  return length(d - e * t) * sign(e.x * d.y - e.y * d.x) * -1.0;
}
float heart(vec2 v, float r) { v = vec2(abs(v.x), -v.y) / r; v.y += 0.55; float d = v.y + v.x > 1.0 ? length(v - vec2(0.25, 0.75)) - 0.35355 : sqrt(min(dot(v - vec2(0, 1), v - vec2(0, 1)), dot(v - 0.5 * max(v.x + v.y, 0.0), v - 0.5 * max(v.x + v.y, 0.0)))) * sign(v.x - v.y); return d * r; }
// Curve from a to d, pulled toward b. x: distance, y: how far along (0 to 1), z: distance with a sign for the side
vec3 curve(vec2 v, vec2 a, vec2 b, vec2 d) {
  float best = 1e9, at = 0.0, sgn = 1.0;
  vec2 last = a;
  for (int i = 1; i <= 16; i++) { float t = float(i) / 16.0; vec2 n = mix(mix(a, b, t), mix(b, d, t), t); vec2 e = n - last, r = v - last; float u = sat(dot(r, e) / dot(e, e)); float k = length(r - e * u); if (k < best) { best = k; at = (float(i) - 1.0 + u) / 16.0; sgn = sign(e.x * r.y - e.y * r.x); } last = n; }
  return vec3(best, at, best * sgn);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// n equal slices round the middle. x: across the slice, y: outward, z: which slice
vec3 slice(vec2 v, float n) { float k = 2.0 * PI / n, a = atan(v.x, -v.y), i = floor(a / k + 0.5); a -= i * k; return vec3(length(v) * vec2(sin(a), cos(a)), mod(i, n)); }
float tick(float v, float every) { return abs(fract(v / every - 0.5) - 0.5) * every; } // distance to the nearest line of a row

// ---- putting colour down
float fill(float d) { return smoothstep(E, -E, d); }
float line(float d, float wide) { return smoothstep(wide + E, wide - E, abs(d)); }
float soft(float a, float b, float v) { return smoothstep(a, b, v); }
void over(vec3 k, float a) { C = mix(C, k, sat(a)); }
void dark(float k, float a) { C *= mix(1.0, k, sat(a)); }  // k < 1 darkens, > 1 lightens
void foil(vec3 k, float rough, float a) { C = mix(C, k, sat(a)); M = mix(M, 1.0, sat(a)); R = mix(R, rough, sat(a)); }
// Light on a raised surface: h is its height in metres. Light comes from the front left.
float relief(float h) { vec2 g = vec2(dFdx(h) * side, dFdy(h)) / 0.01; return clamp(1.0 + dot(g, vec2(0.55, 0.83)), 0.25, 1.9); }
vec3 ramp(vec3 a, vec3 b, vec3 d, float t) { return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, d, t * 2.0 - 1.0); }
// Overlapping scales, the rounded end toward the tail. x: 0 at the rim to 1 in the middle of what shows, yz: place in the scale, w: number
vec4 scales(vec2 v, float size) {
  v /= size; float row = floor(v.y * 2.0);
  for (int i = 1; i >= -2; i--) { float r = row - float(i) , u = v.x + mod(r, 2.0) * 0.5, k = floor(u); vec2 m = vec2(u - k - 0.5, v.y - r * 0.5); float d = 0.56 - length(m); if (i == -2 || (false && d > 0.0)) break; }
  vec4 o = vec4(0);
  for (int i = 2; i >= 0; i--) { float r = row - float(i), u = v.x + mod(r, 2.0) * 0.5, k = floor(u); vec2 m = vec2(u - k - 0.5, v.y - r * 0.5); float d = 0.56 - length(m); if (d > 0.0) { o = vec4(sat(d / 0.4), m, h1(vec2(k, r))); break; } }
  return o;
}
// One row of long feathers on a wing. end: where the tips lie (s). Returns distance inside the feather's end (negative: outside), place across (-1 to 1), number
vec3 feathers(float a, float s, float end, float wide, float round_) {
  float i = floor(a / wide), u = (a / wide - i) * 2.0 - 1.0; end += (h1(vec2(i, wide * 91.0)) - 0.5) * wide * 0.35;
  return vec3(end - round_ * wide * (1.0 - sqrt(max(0.0, 1.0 - u * u * 0.94))) - s, u, i);
}
`;

export const HEAD = /* glsl */ `
precision highp float;
precision highp int;
uniform sampler2D uLines;
uniform float uScale;
uniform int uPart;
out vec4 result;
#define sat(v) clamp(v, 0.0, 1.0)
`;

export const MAIN = /* glsl */ `
void main() {
  vec2 at = gl_FragCoord.xy / uScale;
  side = at.x < 2048.0 ? 1.0 : -1.0;
  vec2 u = vec2(mod(at.x, 2048.0), at.y);
  top = u.x < 820.0; fin = u.x >= 1640.0; belly = !top && !fin; finOut = fin && u.y >= 600.0;
  w = c = 0.0; lead = trail = tip = root = 99.0; body = wing = stab = flap = aileron = wingtip = rudder = false;
  if (fin) {
    q = vec2((u.x - 1640.0) / 100.0, (u.y - (finOut ? 600.0 : 0.0)) / 100.0 + 2.8); p = q;
    float a = 3.55 + q.x * 0.74, b = 7.95 - max(0.0, q.x - 0.55) * 0.1;
    w = q.x / 3.62; c = (q.y - a) / (b - a); lead = (q.y - a) * 0.80; trail = b - q.y; root = q.x; tip = 3.62 - q.x;
    rudder = q.x > 0.55 && q.x < 2.95 && q.y > 6.62 + (q.x - 0.55) * 0.15;
  } else {
    q = vec2((u.x - (top ? 0.0 : 820.0)) / 100.0 - 0.05, u.y / 100.0 - 10.2); p = vec2(q.x * side, q.y);
    float a = q.x, b = te(a);
    body = a < 2.08; wing = !body && q.y < b + 0.05; stab = !body && !wing;
    if (wing) {
      w = (a - 2.08) / 5.92; c = (q.y - le(a)) / (b - le(a)); lead = (q.y - le(a)) * 0.75; trail = (b - q.y) * 0.965; root = a - 2.08; tip = 8.0 - a;
      float hinge = a < 4.75 ? mix(0.79, 0.76, (a - 2.12) / 2.63) : mix(0.76, 0.70, (a - 4.75) / 2.4);
      flap = a < 4.75 && c > hinge; aileron = a > 4.75 && a < 7.15 && c > hinge; wingtip = a > 7.15;
    }
    if (stab) {
      float f = 5.55 + (a - 2.06) * 0.88, r = a < 3.42 ? 9.30 + (a - 2.06) * 0.5 : 9.98 - (a - 3.42) * 0.824;
      w = (a - 2.06) / 2.89; c = (q.y - f) / (r - f); lead = (q.y - f) * 0.75; trail = (r - q.y) * (a < 3.42 ? 0.894 : 0.772); root = a - 2.06; tip = 4.95 - a;
    }
  }
  C = vec3(0.3); M = 0.05; R = 0.62; G = 0.0; K = 0.8;
  paint();
  float l = texture(uLines, vec2(u.x, u.y) / 2048.0).r; l = l * l * 1.6;
  if (uPart == 0) result = vec4(clamp(C, 0.0, 0.86) * mix(1.0, l, l < 0.16 ? 1.0 : K), 1.0);
  else result = vec4(G, clamp(R, 0.05, 1.0), clamp(M, 0.0, 1.0), 1.0);
}`;

const linear = (h) => { const v = parseInt(h, 16) / 255; return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).toFixed(5); };
export const colours = (glsl) => glsl.replace(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})\b/gi, (_, r, g, b) => `vec3(${linear(r)}, ${linear(g)}, ${linear(b)})`);
