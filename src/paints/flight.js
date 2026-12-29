// Paint schemes that belong on aircraft: camouflage, war paint, bare metal and burns.
export default {
  // Hard-edged camouflage that breaks the jet into shards. The colours change place where two pieces of the jet meet, so the outline falls apart.
  splinter: /* glsl */ `
    float shard(vec2 v, float s) { float r = 0.0; vec2 a = rot(v, 0.42 + s), b = rot(v, -0.86 + s * 0.7), d = rot(v, 1.35 - s); float i = floor(a.x * 0.62 + 0.4 * floor(b.y * 0.5)), j = floor(b.x * 0.55 + 0.6 * floor(d.y * 0.45)), k = floor(d.x * 0.48); return h1(vec2(i * 3.0 + k, j * 5.0 + k * 2.0) + s * 19.0); }
    void paint() {
      K = 0.8; R = 0.7; vec2 v = fin ? vec2(q.y - 3.0, q.x * 1.1) : vec2(p.x, p.y); if (wing) v = rot(v, side * 0.35) + side * 3.0; if (stab) v = v * 1.3 + 7.0; vec3 a = #1d2a33, b = #4f7f8a, d = #a9c2c0, e = #e4e2d2, o = #e0662a; float s = shard(v, 0.0); C = s < 0.27 ? a : s < 0.52 ? b : s < 0.78 ? d : e; float s2 = shard(v * 1.25 + 9.0, 1.0); if (s2 > 0.955) C = o; if (belly) C = mix(C, d, 0.75);
      // small triangles where the shards meet
      vec2 g = rot(v, 0.42) / 0.62; vec2 i = floor(g), f = fract(g); if (h1(i + 21.0) > 0.86) { bool lo = f.x + f.y < 1.0; if (h1(i + 4.0) > 0.5 == lo) C = h1(i + 7.0) > 0.5 ? a : e; }
      if (body && q.y < -9.05) C = a; if (fin && tip < 0.42) C = o; if (wing && wingtip) C = mod(floor((q.x + q.y) / 0.3), 2.0) < 1.0 ? a : o; C *= 0.95 + 0.08 * noise(p * 5.0);
      if (body && !belly) { vec2 z = q - vec2(0.0, 6.0); float ln = min(abs(q.y - 3.2), abs(q.x - 1.35) + step(3.2, q.y) * 9.0 + step(q.y, -1.5) * 9.0) - 0.025; over(e, fill(ln) * 0.0); }
    }`,

  // A fighter from the forties: a shark's mouth on the nose, black and white bands, olive paint worn down to metal by boots and wind.
  warbird: /* glsl */ `
    void paint() {
      K = 0.9; R = 0.75; vec2 v = fin ? vec2(q.y, q.x) : p; vec3 olive = #4a5230, grey = #8e9a9c; C = olive * (0.84 + 0.3 * fbm(v * 0.9)); over(#6a6a44, 0.35 * soft(0.5, 0.75, fbm(v * 0.6 + 8.0))); if (belly) C = grey * (0.86 + 0.2 * fbm(v)); float e = fin ? min(lead, tip) : body ? 9.0 : lead;
      if (wing) { float b = (q.x - 4.55) / 0.42; if (b > 0.0 && b < 5.0) { C = mod(floor(b), 2.0) < 1.0 ? #ecebe2 : #17181a; C *= 0.92 + 0.12 * fbm(v * 2.0); } if (top && b < -0.6) { // a plain star of our own: eight points in a ring
          vec2 z = q - vec2(3.25, 1.75); float r = length(z); over(#e9e6d6, line(r - 0.86, 0.045)); over(#e9e6d6, fill(star(z, 0.76, 4.0, 0.34))); over(#b8281e, fill(r - 0.17)); } if (wingtip) C = #d8a81c * (0.9 + 0.15 * fbm(v * 3.0)); }
      if (fin) { if (rudder) C = mod(floor(q.x / 0.36), 2.0) < 1.0 ? #b8281e : #ecebe2; over(#d8a81c, fill(tip - 0.42)); vec2 z = vec2((finOut ? side : -side) * -(q.y - 5.45), 1.55 - q.x); vec2 a = vec2(abs(z.x), z.y); // a swallow with a letter
          float sw = min(curve(a, vec2(0.0, 0.0), vec2(0.42, -0.42), vec2(0.86, 0.02)).x - 0.13 * (1.0 - segT(a, vec2(0.0), vec2(0.86, 0.0))), leaf(vec2(z.x, 0.30 - z.y), 0.72, 0.24)); sw = min(sw, tri(a, vec2(0.0, 0.18), vec2(0.10, 0.18), vec2(0.24, 0.72))); over(#ecebe2, fill(sw)); }
      if (stab) { if (trail < 0.36) C = #b8281e * (0.9 + 0.15 * fbm(v * 3.0)); }
      if (body) { if (q.y > 5.0) { float b = (q.y - 5.0) / 0.42; if (b < 5.0) C = mod(floor(b), 2.0) < 1.0 ? #ecebe2 : #17181a; }
        if (q.y > -2.0 && top) { over(#17181a, fill(rbox(q - vec2(0.0, 0.6), vec2(0.0, 0.0), 0.0) + 99.0)); vec2 z = p - vec2(0.0, 1.9); float x = tick(p.x, 0.40), row = floor((q.y - 1.0) / 0.52); vec2 u = vec2(x, (fract((q.y - 1.0) / 0.52) - 0.5) * 0.52); if (row >= 0.0 && row < 3.0 && abs(p.x) < (row < 2.0 ? 1.4 : 0.6)) { float m = min(ell(u, vec2(0.055, 0.15)), tri(u, vec2(-0.09, 0.19), vec2(0.09, 0.19), vec2(0.0, 0.05))); over(#e8c23a, fill(m)); } }
        if (q.y < -5.4) { // the mouth runs round under the nose
          float hw = hullW(q.y), u = belly ? q.x + 0.0 : q.x; float t = (q.y + 9.35) / 3.0; float open_ = 0.44 * sin(PI * pow(sat(t), 0.55)); float d = belly ? (t > 0.0 && t < 1.0 ? -(open_ * 1.15 + (u - hw)) : 1.0) : (t > 0.0 && t < 1.0 ? (hw - u) - open_ * 0.52 : 1.0); if (belly) { d = t > 0.0 && t < 1.0 ? (hw - u) - open_ * 1.15 : 1.0; } over(#ecebe2, fill(d - 0.085)); over(#17181a, line(d - 0.09, 0.018)); over(#a81a18, fill(d)); float tk = abs(fract(q.y / 0.24) - 0.5) * 2.0; float th = d + 0.20 * tk; if (d < 0.0) over(#f6f3e8, fill(-(d + 0.21 * tk * soft(0.0, 0.25, open_)) )); if (top) { vec2 y = q - vec2(0.33, -7.62); y = rot(y, -0.45); over(#17181a, fill(ell(y, vec2(0.165, 0.27)))); over(#f6f3e8, fill(ell(y, vec2(0.125, 0.225)))); over(#b8281e, fill(circ(y - vec2(0.02, -0.05), 0.095))); over(#17181a, fill(circ(y - vec2(0.02, -0.05), 0.050))); } }
        if (q.y < -9.2) C = #b8281e; }
      // wear: metal shows at the front edges, by the canopy and round the panels
      float wr = noise(v * 7.0) * 0.55 + noise(v * 19.0) * 0.45; float at = max(soft(0.30, 0.0, e) * 0.55, body && top ? soft(0.16, 0.0, abs(q.x - 2.0)) * 0.30 + soft(0.9, 0.0, length(q - vec2(1.1, -2.4))) * 0.38 : 0.0); float chip = soft(0.73, 0.77, wr + at * 0.42); foil(#b9bcbd * (0.85 + 0.2 * noise(v * 12.0)), 0.35, chip * step(0.02, at)); vec2 st = vec2(v.x * 5.0, v.y * 0.5); over(#1a1712, 0.32 * soft(0.55, 0.85, fbm(st)) * (body ? 1.0 : 0.6));
    }`,

  // White winter paint, put on with a broom over the summer colours. It is thin, it streaks, and it is wearing off.
  whitewash: /* glsl */ `
    void paint() {
      K = 0.9; R = 0.85; vec2 v = fin ? vec2(q.y, q.x) : p; float f = fbm(warp(v, 1.6, 1.2) * 0.55); C = f < 0.47 ? #3c4a2e : #6a5636; if (belly) C = #7f9198; C *= 0.88 + 0.2 * fbm(v * 2.0); if (fin && tip < 0.62) C = #c8301e; if (wing && q.x > 6.35 && q.x < 7.1) C = #e8b81c;
      // broad strokes, each in its own direction
      float cov = 0.0; for (int i = 0; i < 3; i++) { float n = float(i); vec2 g = v / 1.9 + n * 7.7, id = floor(g), r = h2(id + n * 13.0); vec2 z = rot(fract(g) - 0.5, (r.x - 0.5) * 1.3 + (wing ? side * 0.4 : 0.0)); float br = noise(vec2(z.x * 34.0 + r.y * 50.0, z.y * 1.6 + n)); float ed = 0.66 - abs(z.x) - 0.12 * noise(vec2(z.y * 8.0, r.x * 9.0)); cov = max(cov, soft(0.0, 0.10, ed) * soft(0.18, 0.50, br + 0.25) * (0.75 + 0.25 * r.y)); }
      float edge = fin ? min(lead, tip) : body ? 9.0 : lead; float wr = noise(v * 3.0) * 0.6 + noise(v * 9.0) * 0.28 + noise(v * 27.0) * 0.12; cov *= 1.0 - soft(0.70, 0.76, wr + 0.34 * soft(0.7, 0.0, edge) + (body && top ? 0.26 * soft(0.35, 0.0, abs(q.x - 2.0)) + 0.16 * soft(4.5, 7.5, q.y) : 0.0)) * 0.95; cov *= 1.0 - 0.55 * soft(0.58, 0.72, fbm(vec2(v.x * 2.4, v.y * 0.35))); if (belly) cov *= 0.25; over(mix(#e9ebe8, #ffffff, noise(v * 3.0)), cov * 0.97);
      float ln = texture(uLines, vec2(mod(gl_FragCoord.x / uScale, 2048.0), gl_FragCoord.y / uScale) / 2048.0).r; 
      // snow blown into the corners, soot by the engines, and a number the broom went round
      if (body && top) { over(#2a2622, soft(5.6, 8.6, q.y) * 0.55 * fbm(vec2(p.x * 5.0, p.y * 0.8))); } if (wing && top) { vec2 z = p - vec2(side * 4.35, 2.45); float bx = box(z, vec2(1.02, 0.80)) + 0.10 * noise(p * 4.0); if (bx < 0.0) { C = f < 0.47 ? #3c4a2e : #6a5636; C *= 0.9 + 0.2 * fbm(v * 2.0); } vec2 u = vec2(abs(z.x) - 0.46, z.y); bool l = z.x < 0.0; float n0 = min(abs(box(u, vec2(0.24, 0.46))), 9.0); float seven_ = min(seg(u * vec2(1.0, 1.0), vec2(-0.26, -0.46), vec2(0.26, -0.46)), seg(vec2(z.x - 0.46, z.y), vec2(0.26, -0.46), vec2(-0.10, 0.48))); float dd = l ? n0 : seven_; over(#c8301e, line(dd, 0.085)); over(#f4f2ea, line(abs(dd) - 0.105, 0.020)); }
      if (body && q.y < -9.0) C = #c8301e;
    }`,

  // No paint at all: polished metal where every panel catches the sky in its own way. A red nose, red tips, and a dark strip against the glare.
  polished: /* glsl */ `
    void paint() {
      K = 1.15; vec2 v = fin ? vec2(q.y, q.x) : p; vec2 g = body ? vec2(1.02, 1.45) : vec2(1.30, 1.10); vec2 o = body ? vec2(q.x, q.y + 0.4) : fin ? vec2(q.y, q.x) : vec2(q.x, trail); vec2 i = floor(o / g); vec2 f = fract(o / g); i.x += 7.0 * floor(h1(i.yy + 3.0) * 2.0) * step(0.5, f.x); float t = h1(i + (fin ? 20.0 : wing ? 40.0 : stab ? 60.0 : 0.0)); vec3 m = mix(#a7adb3, #eef1f3, t); m = mix(m, #c9b89a, step(0.86, h1(i + 5.0)) * 0.55); m = mix(m, #8fa0b4, step(0.86, h1(i + 9.0)) * 0.5); float gr = h1(i + 11.0) > 0.5 ? noise(vec2(v.x * 70.0, v.y * 1.2)) : noise(vec2(v.x * 1.2, v.y * 70.0)); foil(m * (0.90 + 0.13 * gr), 0.10 + 0.22 * h1(i + 15.0), 1.0); C *= 0.95 + 0.08 * fbm(v * 1.4);
      float ed = min(min(f.x, 1.0 - f.x) * g.x, min(f.y, 1.0 - f.y) * g.y); dark(0.45, line(ed, 0.010)); vec2 rv = vec2(min(f.x, 1.0 - f.x) * g.x - 0.055, tick(o.y, 0.11)), rh = vec2(min(f.y, 1.0 - f.y) * g.y - 0.055, tick(o.x, 0.11)); float r0 = min(length(rv), length(rh)); dark(0.55, fill(r0 - 0.014)); over(#ffffff, fill(length(rv + 0.006) - 0.006) * 0.6);
      vec3 red = #c81e1a; if (fin) { float s = tip - 0.85; if (s < 0.0) { C = red; M = 0.1; R = 0.15; } over(#f4f1e6, line(s - 0.09, 0.05)); M *= 1.0 - line(s - 0.09, 0.05); if (q.y > 7.0 && rudder) { C = mod(floor((q.x + 0.1) / 0.42), 2.0) < 1.0 ? red : #f4f1e6; M = 0.05; R = 0.2; } }
      if (wing || stab) { float s = tip - (wing ? 1.05 : 0.65); if (s < 0.0) { C = red; M = 0.1; R = 0.15; } float w0 = line(s - 0.10, 0.055); over(#f4f1e6, w0); M *= 1.0 - w0; if (wing && top) { vec2 wk = vec2(q.x - 2.75, q.y); float bx = max(abs(wk.x) - 0.30, max(q.y - 4.9, -0.6 - q.y)); over(#17181a, line(bx, 0.022)); over(#17181a, fill(bx) * soft(0.45, 0.65, noise(v * 40.0)) * 0.55); } }
      if (body) { float s = q.y + 8.05; if (s < 0.0) { C = red; M = 0.1; R = 0.12; } float w0 = line(s - 0.10, 0.055); over(#f4f1e6, w0); M *= 1.0 - w0; if (top) { float gl = max(q.x - glassW(max(q.y, -7.1)) - 0.10 - 0.25 * hullW(q.y) * step(q.y, -7.0), max(q.y + 5.6, -8.0 - q.y)); gl = max(q.x - 0.62 * hullW(q.y), max(q.y + 6.6, -7.95 - q.y)); over(#1c2420, fill(gl)); if (gl < 0.0) { M = 0.0; R = 0.9; } vec2 z = p - vec2(0.0, 1.9); float hw = hullW(q.y); float bl = min(leaf(vec2(z.x, 2.6 - z.y), 4.8, 0.62), 9.0); vec2 a = vec2(q.x, z.y); bl = min(bl, min(tri(a, vec2(0.0, -0.6), vec2(1.62, 0.95), vec2(0.0, 0.45)), tri(a, vec2(0.0, 1.35), vec2(0.72, 2.25), vec2(0.0, 1.95)))); float w1 = fill(bl - 0.075); over(#f4f1e6, w1); over(red, fill(bl)); M *= 1.0 - w1; if (w1 > 0.5) R = 0.15; } float hot = soft(5.8, 8.8, q.y); if (hot > 0.0) { vec3 h = ramp(#d9b06a, #a05a7a, #3a5a9a, sat(hot * 1.1 + 0.2 * (fbm(v * 2.0) - 0.5))); C = mix(C, h, 0.55 * hot); } }
    }`,

  // Coming home from orbit: the front edges glow white hot, the tiles are scorched, and black streaks run back over everything.
  reentry: /* glsl */ `
    void paint() {
      K = 0.6; vec2 v = fin ? vec2(q.y, q.x) : p; float hot = fin ? lead : body ? (q.y + 9.75) * 0.55 + q.x * 0.0 : lead; if (body && q.y > -5.0) hot = 9.0; vec2 g = vec2(0.34), o = body ? v : rot(v, wing ? side * 0.72 : 0.0); vec2 i = floor(o / g), f = (fract(o / g) - 0.5) * g; float d = max(abs(f.x), abs(f.y)) - 0.160; float id = h1(i), id2 = h1(i + 7.0); vec3 tile = belly ? #1c1d20 : mix(#d9d8d2, #a8a69e, id); if (!belly && id2 > 0.93) tile = #2a2b2e; if (!belly && id2 < 0.05) tile = #f4f3ee; C = tile * (0.88 + 0.16 * noise(v * 6.0)); R = 0.8; dark(0.35, soft(-0.006, 0.004, d)); C *= relief(0.012 * soft(0.0, -0.02, d) + 0.010 * id);
      // soot carried back by the air
      vec2 st = body ? vec2(p.x * 3.2, p.y * 0.30) : vec2(q.x * 3.4, (q.y) * 0.32); float s1 = fbm(st + 3.0), s2 = fbm(st * vec2(2.3, 1.2) + 9.0); float amt = body ? soft(4.5, -7.0, q.y) : soft(5.0, 0.2, lead); over(#0e0c0c, sat(soft(0.62 - 0.36 * amt, 0.86 - 0.34 * amt, s1) * 0.92)); over(#4a2a18, soft(0.55, 0.75, s2) * 0.40 * amt); over(#c8c4ba, soft(0.70, 0.78, s2) * 0.35 * (1.0 - amt));
      float n = fbm(vec2((body ? p.x : q.x) * 2.6, hot * 0.7)); float h = hot + 0.75 * (n - 0.5); vec3 k = h < 0.35 ? mix(#fffbe6, #ffd45a, sat(h / 0.35)) : h < 0.9 ? mix(#ffd45a, #ff6a14, (h - 0.35) / 0.55) : mix(#ff6a14, #6a1206, sat((h - 0.9) / 0.9)); float a = soft(1.9, 0.75, h); over(k, a); G = max(G, soft(1.5, 0.25, h)); float jt = soft(-0.020, 0.004, d); if (h > 0.35 && h < 2.7) { over(#ff7a1c, jt * soft(2.7, 1.2, h) * 0.95); G = max(G, jt * soft(2.7, 1.2, h) * 0.9); }
      // sparks torn off
      vec2 e = vec2((body ? p.x : q.x) * 4.2, (body ? q.y : lead) * 0.9); vec4 c0 = cells(e); float sp = length((fract(e) - 0.5 - (h2(floor(e)) - 0.5) * 0.6) * vec2(0.24, 1.1)) ; float ok = step(0.72, h1(floor(e) + 5.0)) * (body ? soft(3.0, -4.0, q.y) : soft(3.6, 0.8, lead)); float sk = fill(length((fract(e) - 0.5 - (h2(floor(e)) - 0.5) * 0.6) * vec2(0.238, 0.16)) - 0.022) * ok; over(#ffb04a, sk); G = max(G, sk);
      if (body && top && q.y > -1.5) { vec2 z = p - vec2(0.0, 2.4); float r = length(z * vec2(1.0, 0.75)); } if (body && q.y > 6.6) { over(#17181b, soft(6.6, 7.4, q.y) * 0.8); }
    }`,
};
