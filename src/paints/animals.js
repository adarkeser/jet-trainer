// Animals laid over the jet, so its parts become theirs: wings are wings, arms or fins, the nose is a head.
export default {
  // The mantle sits on the back behind the cockpit and eight arms run out over the wings, tails and nose.
  octopus: /* glsl */ `
    void arm(vec2 v, vec2 a, vec2 b, vec2 d, float w0, float w1, float len, float flip) {
      vec3 k = curve(v, a, b, d); float wd = mix(w0, w1, pow(k.y, 0.8)), e = k.x - wd, z = k.z * flip / wd;
      dark(0.35, soft(0.30, 0.0, e) * 0.8);
      vec3 skin = mix(#8e2414, #e2622c, soft(1.0, -0.8, z)); skin = mix(skin, #f2a65a, soft(0.62, 0.75, z) * 0.9);
      skin *= 0.86 + 0.3 * noise(v * 9.0); skin = mix(skin, #5d130f, step(0.80, noise(v * 5.0 + 3.0)) * step(z, 0.4) * 0.6);
      over(skin * (0.55 + 0.45 * soft(0.0, -0.35 * wd, e)), fill(e));
      float along = k.y * len / (wd * 0.62 + 0.03), i = fract(along) - 0.5; float cup = length(vec2(i * (wd * 0.62 + 0.03), (z - 0.66) * wd)) / wd;
      over(#ffe3bd, fill(e) * soft(0.27, 0.23, cup)); over(#a3402a, fill(e) * soft(0.13, 0.10, cup));
    }
    void paint() {
      float deep = fbm3(p * 0.5); C = mix(#0a2f3f, #0f5a63, deep); C *= 0.8 + 0.5 * pow(ridge(warp(p, 1.2, 1.2) * 0.55), 2.0);
      R = 0.45;
      if (fin) { arm(q, vec2(-0.4, 7.9), vec2(1.2, 3.9), vec2(3.0, 6.9), 0.42, 0.07, 4.6, 1.0); return; }
      if (belly) C = mix(C, #06202c, 0.4);
      vec2 v = q + (vec2(noise(p * 0.8), noise(p * 0.8 + 9.0)) - 0.5) * 0.25;
      arm(v, vec2(0.7, -1.2), vec2(1.35, -4.6), vec2(0.12, -8.9), 0.42, 0.05, 7.6, 1.0);
      arm(v, vec2(1.2, 3.2), vec2(3.6, 5.8), vec2(3.7, 9.1), 0.55, 0.07, 6.4, -1.0);
      arm(v, vec2(1.2, 2.2), vec2(5.4, 0.9), vec2(5.6, 4.6), 0.62, 0.06, 6.6, 1.0);
      arm(v, vec2(1.2, 0.8), vec2(4.6, -1.0), vec2(7.7, 3.7), 0.66, 0.07, 7.6, 1.0);
      if (belly) {
        vec3 a = slice(q - vec2(0, 1.6), 16.0); float web = length(q - vec2(0, 1.6)) - 1.75 - 0.25 * cos(atan(q.x, q.y - 1.6) * 8.0);
        over(mix(#f2a65a, #c0512b, soft(0.4, 1.7, length(q - vec2(0, 1.6)))), fill(web));
        float cup = tick(a.y, 0.24); over(#ffe3bd, fill(web) * fill(length(vec2(abs(a.x) - 0.09, cup)) - 0.07)); over(#2a0b0c, fill(ell(q - vec2(0, 1.6), vec2(0.2, 0.26))));
        return;
      }
      float bulb = smin(ell(q - vec2(0, 3.3), vec2(1.85, 3.5)), ell(q - vec2(0.45, -0.9), vec2(1.15, 1.0)), 0.9);
      dark(0.35, soft(0.4, 0.0, bulb) * 0.9);
      vec3 m = mix(#f0803c, #a42c17, soft(0.1, 1.9, q.x + fbm3(p * 1.4) * 0.8)); vec2 n = cells(p * 2.6).xy; m = mix(m, m * 0.62, soft(0.12, 0.02, n.x)); m = mix(m, #ffb064, soft(0.25, 0.0, n.y) * 0.7);
      over(m * (0.6 + 0.4 * soft(0.0, -0.5, bulb)), fill(bulb));
      vec2 o = q - vec2(1.12, -1.0); over(#5d130f, fill(ell(o, vec2(0.52, 0.46)))); over(#ffd27a, fill(ell(o, vec2(0.42, 0.36)))); over(#1b0d10, fill(rbox(o, vec2(0.30, 0.075), 0.07))); over(#fff6e0, fill(circ(o - vec2(-0.14, -0.15), 0.06)));
    }`,

  // Black with sunlight playing on its back. White eye patches fill the intake shoulders, white flanks reach up onto the wing roots.
  orca: /* glsl */ `
    void paint() {
      vec3 black = #0d1216, white = #eeeee8; float n = (noise(q * 1.3) - 0.5) * 0.10; R = 0.30; K = 0.5;
      float sun = pow(1.0 - cells(warp(p, 0.9, 1.1) * 1.25).x * 2.0, 9.0) * soft(0.42, 0.75, fbm3(p * 0.45)); C = black + #4d7f92 * sun * (belly ? 0.0 : 0.55);
      if (fin) { over(#5d6b72, line(curve(q, vec2(0.6, 5.0), vec2(1.0, 5.9), vec2(0.7, 6.9)).x, 0.014)); over(#5d6b72, line(curve(q, vec2(0.9, 5.2), vec2(1.3, 6.0), vec2(1.0, 6.9)).x, 0.010)); return; }
      if (stab) { if (belly) over(white, soft(0.45, 0.5, min(lead, trail) + n)); return; }
      float eye = ell(rot(q - vec2(1.38, -3.15), 0.32), vec2(0.40, 1.15) * (1.0 + 0.0 * q.x)) + n * 0.6; over(white, fill(eye));
      float flank = max(abs(q.x - (2.0 + 0.9 * sin((q.y - 1.6) * 0.62))) - 0.55 * soft(6.1, 3.4, q.y) * soft(0.9, 2.6, q.y), 0.0) - 0.02;
      if (top) {
        over(white, fill(flank + n * 0.8));
        float sd = abs(length((q - vec2(0.0, 0.9)) * vec2(1.0, 0.85)) - 1.25) - 0.30 * soft(-0.1, 1.5, q.y - 0.9 + q.x * 0.2); sd += (fbm3(q * 2.4) - 0.5) * 0.30; over(#8b979b, soft(0.07, -0.08, sd) * step(0.05, q.y) * 0.95);
        over(black, fill(ell(q - vec2(0.60, -6.95), vec2(0.07, 0.10)))); over(#5d6b72, line(ell(q - vec2(0.60, -6.95), vec2(0.10, 0.13)), 0.012)); over(#030405, fill(ell(q - vec2(0, -1.55), vec2(0.18, 0.07))));
        over(#dcdcd4, soft(0.0, 0.10, q.x - hullW(q.y) * 0.80 + n) * step(q.y, -7.2));
        if (wing) { over(#5d6b72, line(curve(q, vec2(5.2, 3.7), vec2(5.6, 3.0), vec2(6.4, 3.2)).x, 0.016)); over(#5d6b72, line(curve(q, vec2(5.0, 3.3), vec2(5.5, 2.6), vec2(6.3, 2.8)).x, 0.012)); }
      } else {
        float b = smin(ell(q - vec2(0, -6.0), vec2(1.3, 5.2)), ell(q - vec2(0, 0.5), vec2(0.75, 5.5)), 0.6); b = smin(b, flank, 0.5); over(white, fill(b + n)); if (wing) over(#aab2b3, 0.0);
      }
    }`,

  // Stripes grow out of the spine and wrap the wings from both edges. The face is on the nose.
  tiger: /* glsl */ `
    float stripe(float u, float v, float gap, float seed) { // u: along the row, v: 0 where it starts to 1 where it ends
      u += (fbm3(vec2(u * 0.9, v * 2.2) + seed) - 0.5) * 0.75; float i = floor(u / gap), f = (fract(u / gap) - 0.5) * gap; vec2 r = h2(vec2(i, seed));
      float reach = 0.62 + 0.42 * r.x, t = v / reach, wide = gap * (0.20 + 0.13 * r.y) * sqrt(sat(1.0 - t)) * soft(-0.05, 0.12, v + 0.05);
      float split = r.y > 0.45 ? gap * 0.10 * soft(0.55, 0.2, abs(t - 0.45)) : 0.0;
      return max(abs(f) - wide, split - abs(f));
    }
    void paint() {
      vec3 orange = #d96a14, gold = #eb9a36, cream = #f3e2c0, ink = #17100c; R = 0.75; K = 0.6; float fur = fbm(vec2(q.x * 14.0, q.y * 2.4));
      float d = 9.0;
      if (fin) { C = mix(orange, cream, soft(2.2, 3.5, q.x)); d = min(stripe(q.x + (q.y - 6.0) * 0.28, 0.12 + sat(lead / 3.6), 0.62, 3.0), stripe(q.x + 0.3 + (q.y - 6.0) * 0.2, 0.1 + sat(trail / 2.6), 0.62, 5.0)); if (q.x > 3.0) d = -1.0; }
      else if (body) {
        C = mix(orange, gold, soft(0.5, 1.9, q.x)); if (belly) C = mix(cream, gold, soft(0.9, 1.9, q.x));
        d = stripe(q.y + q.x * 0.35, top ? q.x / max(1.5, hullW(q.y)) * 0.95 : 1.0 - q.x / 2.2, 0.74, belly ? 7.0 : 1.0); if (q.y < -4.8) d = 9.0; if (top) d = min(d, abs(q.x) - 0.09 * soft(-1.7, -0.8, q.y));
        if (q.y < -4.4) { // the face
          vec3 f = mix(orange, gold, 0.35); f = mix(f, cream, soft(-8.55, -8.75, q.y + noise(q * 6.0) * 0.12)); f = mix(f, cream, fill(ell(rot(q - vec2(0.36, -7.95), 0.25), vec2(0.13, 0.42)))); if (belly) f = cream; C = f;
          for (int i = 0; i < 5; i++) { float k = float(i); vec3 a = curve(q, vec2(0.30 + 0.05 * k, -6.95 + k * 0.52), vec2(0.5 + 0.06 * k, -7.0 + k * 0.52), vec2(0.75 + 0.1 * k, -7.35 + k * 0.52)); d = min(d, a.x - 0.075 * sin(PI * sat(a.y * 0.9 + 0.05))); }
          d = min(d, min(seg(q, vec2(0.0, -7.75), vec2(0.0, -7.3)) - 0.03, seg(q, vec2(0.06, -7.62), vec2(0.16, -7.42)) - 0.025));
          if (top) { over(ink, fill(ell(rot(q - vec2(0.33, -8.05), -0.35), vec2(0.115, 0.20)))); over(#e8b32a, fill(ell(rot(q - vec2(0.33, -8.05), -0.35), vec2(0.075, 0.14)))); over(ink, fill(circ(q - vec2(0.325, -8.07), 0.045))); for (int i = 0; i < 3; i++) for (int j = 0; j < 2; j++) over(ink, fill(circ(q - vec2(0.13 + 0.05 * float(j), -9.0 + 0.09 * float(i)), 0.012))); }
          over(#c06a5c, soft(-9.38, -9.46, q.y)); over(ink, line(q.x, 0.012) * step(q.y, -9.0));
        }
      } else {
        C = mix(orange, gold, soft(0.2, 0.9, w)); if (belly) C = mix(cream, C, soft(0.5, 1.0, w) * 0.7); float len = lead + trail; float u = q.x + (q.y - 2.0) * (wing ? 0.12 : 0.05), g = wing ? 0.86 : 0.55;
        d = min(stripe(u, 0.08 + lead / len / 0.78, g, 11.0), stripe(u + g * 0.5, 0.08 + trail / len / 0.62, g, 17.0)); if (wingtip || tip < 0.35) d = min(d, 0.45 - tip - 0.1 * noise(q * 5.0)); C = mix(C, cream, soft(0.5, 0.0, lead) * 0.6);
      }
      C *= 0.82 + 0.36 * fur; over(ink * (0.7 + 0.8 * fur), fill(d - (fur - 0.5) * 0.05));
    }`,

  // Real wing order: small red feathers in front, a yellow band, then long blue ones to the rear edge.
  macaw: /* glsl */ `
    void lay(vec3 f, vec3 k, float len, float wide) { // one row of long feathers
      float inside = fill(-f.x); dark(0.42, soft(-0.22, 0.0, f.x) * (1.0 - inside));
      vec3 t = k * (0.80 + 0.32 * h1(f.z + 3.0)); t *= 1.0 - 0.38 * soft(0.55, 1.0, abs(f.y)); t *= 0.88 + 0.24 * step(0.5, fract((q.y + abs(f.y) * wide * 1.1) * 11.0)) * 0.6; t = mix(t, t * 0.35, line(f.y * wide * 0.5, 0.012)); t = mix(t, t * 1.35 + 0.02, soft(0.10, 0.0, f.x) * 0.6);
      over(t, inside);
    }
    void paint() {
      vec3 red = #c4150f, deep = #8c0d10, yellow = #f0b41c, green = #2c8a3e, blue = #1450b4, sky = #2f9bd8; R = 0.55; K = 0.45;
      vec4 z = scales(q, 0.24); vec3 small = mix(deep, red, 0.35 + 0.65 * z.w) * (0.62 + 0.5 * z.x) * (1.0 - 0.3 * line(z.y, 0.04)); C = small;
      if (fin) { C = mix(blue, sky, w) * 0.4; for (int i = 0; i < 6; i++) { float k = float(i); vec3 f = feathers(q.y * 0.55 - q.x * 0.25 + 9.0, -q.x, -3.75 + 0.0, 0.3, 0.8); } float u = q.y - q.x * 0.55; vec3 f = vec3(0); float wd = 0.42, n = floor(u / wd), a = fract(u / wd) * 2.0 - 1.0; vec3 t = mix(red, blue, soft(1.2, 2.2, q.x + h1(n) * 0.5)); t = mix(t, yellow, soft(0.16, 0.1, abs(q.x - 1.55 - h1(n) * 0.5))); C = t * (0.82 + 0.3 * h1(n + 5.0)) * (1.0 - 0.5 * soft(0.5, 1.0, abs(a))) * (0.9 + 0.12 * step(0.5, fract((q.x - abs(a) * 0.25) * 11.0))); over(C * 0.35, line(a * wd * 0.5, 0.013)); return; }
      if (body) {
        if (q.y < -7.1 + 0.0) { // white face with rows of tiny feathers, a hooked beak at the tip
          vec3 face = #efe6d8; face = mix(face, red, line(sin((q.y + q.x * 0.9) * 26.0 + noise(q * 4.0) * 2.0) * 0.02, 0.006) * 0.8); float edge = q.y + 7.25 + 0.35 * sin(q.x * 5.0); over(face, fill(edge) * soft(0.10, 0.14, q.x));
          if (top) { over(#f4d34a, fill(circ(q - vec2(0.36, -7.95), 0.10))); over(#0d0b0b, fill(circ(q - vec2(0.36, -7.95), 0.055))); }
          vec3 beak = top ? mix(#efe2c4, #b9a684, soft(-9.0, -8.6, q.y)) : #1a1718; over(beak, fill(q.y + 8.62 - q.x * 0.5)); over(#1a1718, fill(q.y + 9.35)); dark(0.5, line(q.y + 8.62 - q.x * 0.5, 0.02));
        }
        if (q.y > 2.6) { for (int i = 0; i < 5; i++) { float k = float(i); vec3 t = i < 2 ? blue : i < 4 ? sky : red; lay(feathers(q.x + k * 0.13, q.y, 8.6 - k * 1.25, 0.42, 0.9), t, 1.0, 0.42); } }
        return;
      }
      vec3 under = belly ? #a3761c : blue; C = under * 0.35; float t = te(q.x); float ch = wing ? t - le(q.x) : 1.0;
      if (wing) {
        lay(feathers(q.x - (t - q.y) * 0.10, q.y, t + 0.12, 0.46, 0.55), belly ? #c08a1e : mix(blue, #0a2f86, w), 1.0, 0.46);
        lay(feathers(q.x + 0.2 - (t - q.y) * 0.07, q.y, t - ch * 0.33, 0.40, 0.7), belly ? #d9a72c : mix(blue, sky, 0.55), 1.0, 0.40);
        lay(feathers(q.x + 0.1, q.y, t - ch * 0.50, 0.34, 0.8), belly ? yellow : green, 1.0, 0.34);
        lay(feathers(q.x, q.y, t - ch * 0.62, 0.30, 0.9), yellow, 1.0, 0.30);
        float e = q.y - (t - ch * 0.74) + 0.06 * abs(sin(q.x * 9.0)); dark(0.45, soft(0.15, 0.0, e)); over(small, fill(e));
      } else {
        for (int i = 0; i < 4; i++) { float k = float(i); lay(feathers(q.x + k * 0.17 - (q.y - 7.0) * 0.12, q.y, q.y + trail * 1.2 + 0.1 - k * 0.72, 0.40, 0.7), i < 1 ? blue : i < 2 ? sky : i < 3 ? yellow : red, 1.0, 0.40); }
      }
    }`,

  // The train opens across the wings: rows of eyes on a dark bronze fan that starts behind the cockpit.
  peacock: /* glsl */ `
    void eyeAt(vec2 v, float r) { // v: along the feather toward the edge is +y
      float d = ell(v, vec2(0.80, 1.0) * r); over(#8a6a1c, fill(d)); over(#2f8f4e, fill(ell(v, vec2(0.68, 0.86) * r))); over(#c07a28, fill(ell(v - vec2(0, 0.04) * r, vec2(0.55, 0.68) * r))); over(#12a6b8, fill(ell(v - vec2(0, 0.08) * r, vec2(0.42, 0.50) * r))); over(#12186a, fill(min(ell(v - vec2(0.13 * r, 0.14 * r), vec2(0.20, 0.27) * r), ell(v - vec2(-0.13 * r, 0.14 * r), vec2(0.20, 0.27) * r))));
      M = mix(M, 0.5, fill(d)); R = mix(R, 0.38, fill(d));
    }
    void paint() {
      vec4 z = scales(q, 0.17); vec3 neck = mix(#0a2580, #0f8fc4, z.w * 0.6 + 0.3 * z.x) * (0.55 + 0.7 * z.x); K = 0.4;
      if (body && (q.y < -0.9 + 0.5 * q.x || belly)) { C = belly ? mix(neck, #10321c * (0.6 + z.x), soft(-1.0, 2.0, q.y)) : neck; M = 0.4; R = 0.4;
        if (top) { over(#f0efe6, fill(max(ell(q - vec2(0.42, -7.95), vec2(0.16, 0.42)), -ell(q - vec2(0.36, -7.95), vec2(0.09, 0.16))))); over(#0c0c10, fill(circ(q - vec2(0.36, -7.95), 0.05))); over(#4a4a48, soft(-8.95, -9.0, q.y)); vec4 y = scales(q, 0.30); over(mix(#1e7a48, #c9a23a, y.w) * (0.35 + 0.9 * y.x), soft(-1.75, -1.7, q.y - 0.5 * q.x)); }
        return; }
      vec2 v = fin ? vec2(q.y - 5.4, q.x + 1.2) : q - vec2(0.0, -0.8); float a = atan(v.x, v.y), r = length(v);
      C = mix(#0a2a20, #3c4a14, noise(vec2(a * 46.0, r * 1.5))); C *= 0.7 + 0.6 * step(0.5, fract(r * 8.0 - abs(fract(a * 9.0) - 0.5) * 6.0)); C = mix(C, #0d5a52, 0.4 * soft(3.0, 8.0, r)); M = 0.3; R = 0.5; if (belly) C *= 0.5;
      for (int i = 0; i < 8; i++) {
        float k = float(i), rad = fin ? 1.9 + k * 1.30 : 1.7 + k * 1.52, sz = fin ? 0.42 + k * 0.04 : 0.34 + k * 0.062, st = PI / floor(PI * rad / (sz * 3.5)); float m = (floor(a / st + mod(k, 2.0) * 0.5) + 0.5 - mod(k, 2.0) * 0.5) * st;
        vec2 dir = vec2(sin(m), cos(m)), e = v - dir * rad; vec2 l = vec2(e.x * dir.y - e.y * dir.x, dot(e, dir));
        over(#c9b060, line(l.x, 0.013) * step(l.y, 0.0) * step(-0.95, l.y)); float fr = length(l) - sz * 1.35 + 0.06 * abs(fract(atan(l.x, l.y) * 6.0) - 0.5); dark(0.4, soft(0.12, 0.0, fr)); over(mix(#0f4a3c, #6a6a20, step(0.5, fract(atan(l.x, l.y) * 12.0))) * 0.8, fill(fr));
        eyeAt(l, sz);
      }
    }`,

  // Banded abdomen on the back, a furry chest behind the cockpit, eyes on the nose and glassy wings with real veins.
  hornet: /* glsl */ `
    void paint() {
      vec3 yel = #f2b318, ink = #14100c, rust = #7a3410; K = 0.5; R = 0.45; float n = noise(q * 3.0) - 0.5;
      if (fin) { C = mix(ink, rust, 0.25 * noise(q * 2.0)); float v = q.y - 5.9 - abs(q.x - 1.7) * 0.0 + q.x * -0.45; over(yel, fill(abs(v + 0.65) - 0.36 + 0.10 * sin(q.x * 5.0))); over(yel, fill(abs(v - 0.75) - 0.20)); return; }
      if (body) {
        C = yel; float s = q.y;
        if (s > 0.1) { float k = (s - 0.1) / 1.22, i = floor(k), f = fract(k) * 1.22; float cut = 0.50 + 0.18 * cos(q.x * 2.4) - 0.10 * soft(0.5, 0.0, q.x); C = mix(#ffcf3a, #e08a10, soft(0.4, 1.22, f)); over(ink, fill(f - cut)); over(ink, fill(circ(vec2(q.x - 0.95, f - 0.74), 0.11))); dark(0.45, soft(0.14, 0.0, f)); dark(1.35, soft(1.10, 1.2, f)); if (s > 6.4) C = ink; }
        else if (s > -4.5) { float fur = fbm(vec2(q.x * 16.0 + sin(s * 2.0), s * 3.4)); C = mix(ink, rust, fur * 0.8); over(yel * (0.6 + 0.7 * fur), soft(0.12, -0.05, abs(s + 0.75 + q.x * 0.2) - 0.42 + n * 0.3) * step(0.0, 1.0)); over(yel * (0.6 + 0.7 * fur), soft(0.1, -0.05, abs(s + 3.7 - q.x * 0.2) - 0.22 + n * 0.25)); }
        else { C = mix(yel, #e08a10, soft(-6.0, -4.5, s)); if (top) { over(ink, fill(abs(q.x) - 0.10 - 0.08 * sin(s * 3.0)));
            vec2 e = rot(q - vec2(0.42, -7.75), 0.16); float d = ell(e, vec2(0.24, 0.80)); over(#2b0f0a, fill(d)); float hx = cells(q * 26.0).x; over(#7d2a16, fill(d + 0.02) * soft(0.05, 0.16, hx)); over(#e9a08a, soft(0.0, -0.5, ell(e - vec2(-0.05, -0.32), vec2(0.07, 0.16)) * 6.0)); }
          over(ink, fill(s + 9.15 - 0.1 * abs(sin(q.x * 14.0)))); }
        return;
      }
      if (stab) { C = ink; over(yel, fill(abs(fract(tip / 0.9) - 0.5) * 0.9 - 0.20)); over(ink, fill(lead - 0.12)); return; }
      // wings: smoky amber glass, veins fan out from the shoulder
      C = mix(#c98a3a, #8fa3a0, soft(0.0, 0.8, w + 0.2 * noise(q * 0.8))); C = mix(C, #5a3517, soft(0.5, 0.0, lead) * 0.8); C *= 0.92 + 0.15 * noise(q * vec2(1.0, 2.4)); R = 0.22; M = 0.25; if (belly) C *= 0.8;
      float v = lead - 0.10; v = min(v, line(1.0, 0.0) + abs(lead - 0.42) - 0.012);
      v = min(v, curve(q, vec2(2.1, -1.2), vec2(4.5, 1.1), vec2(7.6, 3.9)).x - 0.030); v = min(v, curve(q, vec2(2.1, -0.4), vec2(4.2, 1.6), vec2(6.6, 4.6)).x - 0.026); v = min(v, curve(q, vec2(2.1, 0.5), vec2(3.7, 2.2), vec2(5.4, 4.9)).x - 0.024); v = min(v, curve(q, vec2(2.1, 1.7), vec2(3.2, 3.0), vec2(4.2, 5.2)).x - 0.022); v = min(v, curve(q, vec2(2.1, 3.0), vec2(2.6, 4.2), vec2(3.0, 5.5)).x - 0.020);
      v = min(v, cells(vec2(q.x * 0.95 + q.y * 0.25, q.y * 0.80 - q.x * 0.5) * 1.15).x * 0.85 - 0.012); over(#24130a, fill(v)); over(#3a1c0a, fill(rbox(rot(q - vec2(6.3, 1.78), -0.72), vec2(0.62, 0.13), 0.1)));
    }`,

  // Navy with white rings and dots that follow the front edges, a pale beak and a whip of a tail.
  ray: /* glsl */ `
    void paint() {
      vec3 deep = #0b1b38, blue = #1d4272, bone = #eef0ea; K = 0.4; R = 0.38; C = mix(deep, blue, 0.7 * fbm3(p * 0.55)); C += #4d7f92 * 0.22 * pow(1.0 - cells(warp(p, 1.2, 0.8) * 1.1).x * 2.0, 6.0);
      if (belly) { C = mix(bone, #b8c2c6, fbm3(p * 0.8)); if (wing) over(mix(deep, blue, 0.4), soft(0.55, 0.1, min(min(lead, trail), tip) + 0.25 * noise(q * 2.0))); if (stab) over(blue, soft(0.4, 0.1, min(lead, trail))); for (int i = 0; i < 5; i++) { float k = float(i); over(#4a5866, fill(curve(q, vec2(0.45, -3.0 + k * 0.5), vec2(0.9, -3.15 + k * 0.5), vec2(1.35, -2.75 + k * 0.5)).x - 0.05)); } over(#8b6a6a, line(curve(q, vec2(0.0, -6.4), vec2(0.35, -6.4), vec2(0.6, -6.9)).x, 0.03)); return; }
      // the spots sit on a grid that is bent to the wing: one axis along the front edge, one out from it
      vec2 g = fin ? vec2(q.x, q.y - q.x * 0.5) : wing ? vec2(q.x, lead / 0.75) : stab ? vec2(q.x + 9.0, lead) : vec2(q.x, q.y); float size = fin ? 0.55 : body ? 0.62 : mix(0.70, 1.02, w); if (wing) size = 0.86;
      float row = floor(g.y / size); vec2 u = vec2(g.x / size + 0.5 * mod(row, 2.0), g.y / size); vec2 i = floor(u), f = (fract(u) - 0.5 + (h2(i) - 0.5) * 0.22) * size; float r = size * (0.26 + 0.12 * h1(i + 3.0)); float d = length(f + 0.02 * (vec2(noise(q * 9.0), noise(q * 9.0 + 7.0)) - 0.5));
      if (q.y < -4.6 && !fin) { r *= 0.62; }
      float k = h1(i + 9.0); if (k < 0.55 && size > 0.7) { over(bone, line(d - r * 0.9, 0.055)); over(bone, fill(d - r * 0.28)); } else over(bone, fill(d - r * 0.72));
      if (wing) { over(deep, fill(0.16 - min(lead, trail) - 0.0) * 0.0); over(bone, fill(lead - 0.045)); }
      if (body) { over(mix(bone, #9fb0ba, soft(-8.2, -9.6, q.y)), fill(q.y + 8.35 - 0.25 * cos(q.x * 4.0))); over(#0a0d14, fill(circ(q - vec2(0.50, -7.75), 0.09))); over(bone, line(circ(q - vec2(0.50, -7.75), 0.13), 0.016)); if (q.x < 0.18 && q.y > 5.4) { C = fract(q.y * 2.0) < 0.5 ? deep : bone; } }
    }`,

  // Keeled plates march down the spine in rows, pebbles cover the flanks and the teeth close along the nose.
  croc: /* glsl */ `
    void paint() {
      vec3 moss = #56632c, dk = #232a15, tan = #b7a15c; K = 0.35; R = 0.6; float n = fbm3(p * 1.1); vec3 base = mix(moss, dk, soft(0.35, 0.75, n));
      if (belly) { vec2 g = q / vec2(0.52, 0.42); float row = floor(g.y); vec2 f = fract(vec2(g.x + 0.5 * mod(row, 2.0), g.y)) - 0.5; float d = rbox(f * vec2(0.52, 0.42), vec2(0.24, 0.19), 0.06); C = mix(#d8c78d, base, soft(0.3, 0.8, w + 0.2 * n)) * (0.78 + 0.25 * n); C *= relief(0.05 * soft(0.0, -0.06, d)); dark(0.45, fill(-d)); return; }
      // pebbles, larger toward the middle
      float sz = body ? 4.6 : mix(3.6, 5.6, w); vec4 v = cells((fin ? q.yx : q) * sz); float hgt = soft(0.0, 0.32, v.x) * 0.05; C = base * (0.72 + 0.5 * h1(v.zw)) * relief(hgt); dark(0.35, soft(0.06, 0.0, v.x));
      if (wing || stab || fin) { // bands and a row of tall plates at the rear edge
        C = mix(C, C * 0.4, soft(0.1, -0.1, sin(root * (fin ? 3.6 : 2.6) + n * 3.0) - 0.45)); float g = 0.62, a = fin ? q.x : q.x, f = (fract(a / g) - 0.5) * g; float d = max(abs(f) - 0.27 * soft(0.0, 0.62, trail + 0.02), trail - 0.62); C = mix(C, mix(#8a8a42, dk, soft(0.0, 0.7, 0.62 - trail)) * relief(0.10 * (0.27 - abs(f))), fill(d)); over(dk * 0.5, line(d, 0.02)); return; }
      if (q.y > -1.9) { // four columns of keeled plates
        float wide = 0.50 * mix(1.0, 0.8, soft(0.0, 6.5, q.y)), row = floor(q.y / 0.56), col = floor(q.x / wide); vec2 f = vec2(fract(q.x / wide) - 0.5, fract(q.y / 0.56) - 0.5) * vec2(wide, 0.56); float d = rbox(f, vec2(wide * 0.46, 0.255), 0.09); float keel = (0.20 - abs(f.x)) * 0.55 + (f.y + 0.28) * 0.16;
        vec3 t = mix(mix(#7f8040, moss, h1(vec2(col, row))), dk, 0.35 * n); over(t * relief(max(0.0, keel) + 0.05 * soft(0.0, -0.05, d)), fill(d) * step(q.x, wide * 4.0) * step(col, 3.0)); if (col < 4.0) dark(0.25, line(d, 0.028)); }
      if (q.y < -4.6) { float edge = hullW(q.y) - q.x, k = fract(q.y / 0.30) - 0.5; over(#1a0f0c, soft(0.20, 0.17, edge) * step(-9.3, q.y) * step(q.y, -6.0)); float t = max(abs(k) * 0.30 - 0.11 * (edge / 0.17), edge - 0.19); over(#efe6c4, fill(t) * step(-9.3, q.y) * step(q.y, -6.0));
        vec2 e = q - vec2(0.36, -7.55); over(dk, fill(ell(e, vec2(0.17, 0.24)))); over(#e8b421, fill(ell(e, vec2(0.115, 0.175)))); over(#0b0a06, fill(ell(e, vec2(0.022, 0.15)))); over(#0b0a06, fill(ell(q - vec2(0.13, -9.25), vec2(0.045, 0.075)))); }
    }`,

  // Each wing is a hand: a wrist on the front edge and long finger bones that stretch the skin to the rear edge.
  bat: /* glsl */ `
    float bone(vec2 a, vec2 b, vec2 d, float r) { vec3 k = curve(q, a, b, d); float knob = r * (1.0 + 0.7 * soft(0.06, 0.0, k.y) + 0.6 * soft(0.05, 0.0, abs(k.y - 0.42))) * (1.0 - 0.55 * k.y); return k.x - knob; }
    void paint() {
      vec3 brown = #3a2018, fur = #7c4a2a; K = 0.3; R = 0.6; float f = fbm(vec2(p.x * 15.0 + sin(p.y * 3.0) * 0.8, p.y * 3.2));
      if (body || fin) { C = mix(#24130f, fur, f * f * 1.7); if (body) { C = mix(C, C * 1.6 + 0.01, soft(1.2, 0.0, q.x) * 0.5);
          if (top) { vec2 e = rot(q - vec2(1.42, -3.55), 0.55); float ear = leaf(vec2(e.x, 0.95 - e.y), 2.0, 0.62); over(mix(#d98a72, #5a251c, soft(-0.24, 0.0, ear)) * (0.75 + 0.35 * step(0.5, fract(e.y * 5.0))), fill(ear)); over(fur * 0.7, line(ear, 0.05));
            over(#0c0706, fill(circ(q - vec2(0.34, -7.9), 0.10))); over(#ffdf9c, fill(circ(q - vec2(0.31, -7.95), 0.028))); over(#a8604e, fill(ell(q - vec2(0, -9.0), vec2(0.20, 0.42)))); over(#3a1510, fill(ell(q - vec2(0.09, -9.2), vec2(0.035, 0.09)))); } }
        if (fin) { float k = tick(q.x + (q.y - 5.0) * 0.2, 0.9); over(#160b09, fill(k - 0.05)); C = mix(C, #a35a44, soft(1.6, 0.0, trail) * 0.5); }
        return; }
      // skin: thin toward the rear edge, so the light comes through
      vec3 skin = mix(#1f0c10, #8f3324, soft(0.0, 1.0, c + 0.15 * (noise(q * 2.0) - 0.5))); if (belly) skin *= 0.7; C = skin * (0.86 + 0.25 * fbm3(q * vec2(5.0, 1.4)));
      float vein = cells(warp(q, 0.5, 0.35) * vec2(1.7, 1.2)).x; C = mix(C, #4c0f12, soft(0.05, 0.01, vein) * 0.75); vein = cells(warp(q, 0.4, 0.3) * 4.5).x; C = mix(C, #5c1614, soft(0.05, 0.01, vein) * 0.35);
      if (stab) { over(brown, fill(bone(vec2(2.0, 6.4), vec2(3.6, 7.2), vec2(3.4, 9.95), 0.11))); over(brown, fill(lead - 0.10)); return; }
      vec2 wrist = vec2(4.0, -0.35); float d = seg(q, vec2(2.0, -1.9), wrist) - 0.16; d = min(d, bone(wrist, vec2(6.6, 1.6), vec2(7.95, 3.7), 0.15)); d = min(d, bone(wrist, vec2(6.1, 1.9), vec2(6.75, 4.55), 0.13)); d = min(d, bone(wrist, vec2(5.0, 2.0), vec2(4.95, 5.0), 0.13)); d = min(d, bone(wrist, vec2(3.7, 2.0), vec2(3.0, 5.5), 0.12)); d = min(d, lead - 0.05);
      dark(0.35, soft(0.35, 0.0, d) * 0.8); over(mix(brown, #a8714e, soft(0.0, -0.10, d)), fill(d)); over(#e8d4b0, fill(leaf(rot(wrist + vec2(0.05, -0.02) - q, 0.5), 0.45, 0.16)));
    }`,

  // A tree frog asleep on a leaf: the wings are the leaf, the legs reach out to orange toes at the tips.
  treefrog: /* glsl */ `
    float leg(vec2 a, vec2 b, vec2 d, float r0, float r1) { vec3 k = curve(q, a, b, d); return k.x - mix(r0, r1, k.y); }
    void toes(vec2 at, float turn, float size) { for (int i = 0; i < 4; i++) { vec2 d = rot(vec2(0, 1), turn + (float(i) - 1.5) * 0.48) * size; float t = seg(q, at, at + d) - size * 0.13; t = min(t, circ(q - at - d, size * 0.22)); dark(0.4, soft(0.10, 0.0, t)); over(mix(#d64a0c, #ff9a2e, soft(0.0, -0.12 * size, t)), fill(t)); } }
    void paint() {
      vec3 green = #55b81e, lime = #a6e03a; K = 0.3; R = 0.35; float n = noise(q * 2.0);
      // the leaf
      vec2 v = fin ? vec2(q.y - 6.0 - (q.x) * 0.3, q.x) : vec2(q.x, q.y); float vein; C = mix(#0d4a2a, #1b6b34, fbm3(p * 0.9)); if (belly) C = mix(#3f8a4a, #6aa860, n) * 0.8;
      if (fin) vein = min(abs(v.x) - 0.03, tick(q.x - abs(v.x) * 0.8, 0.55) - 0.014); else vein = tick(q.x * 0.55 - (q.y) , 0.95) - 0.016; if (!body) { C *= 0.85 + 0.3 * fract(((fin ? q.x - abs(v.x) * 0.8 : q.x * 0.55 - q.y)) / (fin ? 0.55 : 0.95)); over(#7fbf6a, fill(vein) * 0.8); if (!fin) over(#7fbf6a, fill(min(lead, trail) - 0.04)); }
      if (fin) return;
      if (belly) { if (body) { C = mix(#f6efd2, #f0d27a, soft(0.6, 2.0, q.x)) * (0.9 + 0.15 * n); } return; }
      // back legs folded, front legs reaching to the wing tips
      float hind = min(leg(vec2(1.3, 5.6), vec2(4.4, 4.6), vec2(4.3, 3.0), 0.55, 0.36), leg(vec2(4.3, 3.0), vec2(4.0, 5.2), vec2(3.0, 6.6), 0.36, 0.2)); float shin = leg(vec2(2.4, 6.2), vec2(3.2, 7.6), vec2(3.3, 8.3), 0.24, 0.16); float arm = min(leg(vec2(1.4, -1.6), vec2(3.6, -0.7), vec2(4.6, 1.4), 0.50, 0.26), leg(vec2(4.6, 1.4), vec2(5.6, 1.5), vec2(6.5, 2.5), 0.26, 0.17));
      toes(vec2(6.55, 2.6), -0.75, 0.85); toes(vec2(3.3, 8.35), -0.25, 0.80);
      float limbs = min(min(hind, arm), shin); dark(0.35, soft(0.32, 0.0, limbs)); vec3 k = mix(green, lime, soft(-0.05, -0.4, limbs)); k = mix(k, #2553c0, soft(-0.10, -0.02, limbs) * step(0.5, fract((q.x + q.y) * 2.2))); over(k, fill(limbs)); over(#f4e98c, line(limbs, 0.018));
      if (body) { float edge = hullW(max(q.y, -9.0)) - q.x - 0.02; C = mix(green, lime, soft(1.5, 0.0, q.x) * (0.5 + 0.5 * n)); vec3 side_ = fract(q.y * 1.35 + q.x * 0.5) < 0.5 ? #2346b8 : #f2d33a; if (q.y > -4.3 && q.y < 6.8) over(side_, fill(edge - 0.40 - 0.10 * sin(q.y * 3.0))); over(#fbf4c4, line(edge - 0.40 - 0.10 * sin(q.y * 3.0), 0.030) * step(-4.3, q.y) * step(q.y, 6.8)); if (q.y < -4.3) over(#fbf4c4, line(edge - 0.10, 0.025));
        over(lime * 1.1, fill(circ(vec2(q.x - 0.75, q.y - 0.6), 0.09)) + fill(circ(vec2(q.x - 0.4, q.y - 2.9), 0.07)) + fill(circ(vec2(q.x - 1.1, q.y - 3.9), 0.08)));
        vec2 e = rot(q - vec2(0.50, -7.45), 0.12); float o = ell(e, vec2(0.23, 0.36)); over(#1a5a14, fill(o - 0.05)); over(mix(#ff3a1a, #a80c10, soft(0.0, 0.3, length(e))), fill(o)); over(#0d0608, fill(ell(e, vec2(0.045, 0.26)))); over(#ffffff, fill(circ(e - vec2(-0.08, -0.13), 0.04))); over(#1a5a14, fill(ell(q - vec2(0.10, -9.3), vec2(0.03, 0.05)))); }
    }`,

  // A polished shell. The seam of the wing covers runs down the back, and the metal turns from green to gold to violet toward the tips.
  beetle: /* glsl */ `
    vec3 shell(float t) { t = sat(t); vec3 k = mix(#06402c, #128a4a, soft(0.0, 0.25, t)); k = mix(k, #6fae2a, soft(0.22, 0.42, t)); k = mix(k, #d49a2c, soft(0.40, 0.60, t)); k = mix(k, #b2451c, soft(0.60, 0.80, t)); return mix(k, #5c1238, soft(0.80, 1.0, t)); }
    void paint() {
      M = 0.80; R = 0.30; K = 0.35; float dots = noise(q * 42.0); float t, h = 0.0;
      if (fin) { t = 0.15 + 0.75 * soft(0.36, 0.0, abs(c - 0.45)); h = 0.012 * sin(lead * 22.0); C = shell(t); }
      else if (wing) { t = 0.12 + 0.30 * w + 0.62 * soft(0.30, 0.0, abs(c - 0.52 + 0.05 * sin(q.x * 3.0))); h = 0.014 * cos(lead * 14.0) * soft(0.0, 0.3, lead); C = shell(t); }
      else if (stab) { t = 0.15 + 0.75 * soft(0.36, 0.0, abs(c - 0.5)); h = 0.012 * cos(lead * 16.0); C = shell(t); }
      else if (top && q.y > -1.15 - 0.35 * cos(q.x * 1.4)) { // wing covers, ribbed along
        t = 0.05 + 0.36 * pow(q.x / 2.08, 1.6) + 0.12 * soft(4.0, 7.4, q.y); h = 0.016 * cos(q.x * 24.0) * soft(0.0, 0.25, q.x); C = shell(t); float pit = circ(vec2(tick(q.x + 0.13, 0.262), tick(q.y, 0.13)), 0.022); dark(0.5, fill(pit)); dark(0.10, fill(q.x - 0.025)); dark(1.5, line(q.x - 0.05, 0.015)); float scut = tri(q, vec2(-0.5, -1.5), vec2(0.5, -1.5), vec2(0.0, -0.45)); over(shell(0.75), fill(scut)); dark(0.15, line(scut, 0.02)); dark(0.2, line(q.y + 1.15 + 0.35 * cos(q.x * 1.4), 0.03)); }
      else if (q.y > -4.7) { t = 0.30 - 0.25 * q.x / 2.0; C = shell(t); C *= 0.85 + 0.3 * dots; dark(1.4, line(hullW(q.y) - q.x - 0.14, 0.02)); dark(0.4, line(hullW(q.y) - q.x - 0.18, 0.015)); }
      else { t = 0.10 + 0.3 * soft(-4.7, -9.5, q.y); C = shell(t); dark(0.2, line(q.y + 4.7, 0.03)); if (top) { vec2 e = q - vec2(0.44, -7.6); over(#140a18, fill(ell(rot(e, 0.15), vec2(0.15, 0.48)))); } }
      if (belly) { C = mix(shell(0.55 + 0.35 * w), #2a1420, 0.35); if (body) { h = 0.03 * fract(q.y * 1.3); } }
      C *= relief(h) * (0.90 + 0.2 * dots); 
    }`,

  // The claws are the wings, the armoured tail is the back, and the two tailplanes are the tail fan.
  lobster: /* glsl */ `
    vec3 shell(float d, vec2 v) { vec3 k = mix(#7a0f0c, #e23a16, soft(0.05, -0.45, d)); k = mix(k, #ff8a3a, pow(sat(noise(v * 3.0) * 1.3 - 0.35), 2.0) * soft(-0.1, -0.5, d)); return mix(k, #3c0708, step(0.86, noise(v * 11.0)) * 0.6); }
    void part(float d) { dark(0.35, soft(0.22, 0.0, d)); over(shell(d, q), fill(d)); over(#2c0505, line(d, 0.022)); over(#ffb27a, line(d + 0.07, 0.016) * 0.7); }
    void paint() {
      R = 0.32; K = 0.3; C = mix(#0c3a4a, #1a6570, fbm3(p * 0.6)); C += #9fe0d0 * 0.14 * pow(1.0 - cells(warp(p, 1.1, 0.8)).x * 2.0, 5.0); if (belly) C *= 0.8;
      if (fin) { for (int i = 0; i < 3; i++) { float k = float(i); vec3 a = curve(q, vec2(-0.2, 5.0 + k * 0.9), vec2(1.6, 4.9 + k * 0.9), vec2(2.7 - k * 0.3, 6.5 + k * 0.45)); float j = a.x - mix(0.22, 0.05, a.y) - 0.04 * soft(0.05, 0.0, abs(a.y - 0.5)); part(j); } return; }
      if (stab) { vec3 a = slice((q - vec2(1.8, 5.8)) * vec2(1, -1), 16.0); float f = abs(a.x) - a.y * 0.17; part(max(f, a.y - 3.75)); over(#ffb27a, fill(max(abs(a.x) - 0.02, 3.3 - a.y))); return; }
      if (wing) {
        // arm, palm, and two fingers with teeth
        part(curve(q, vec2(1.6, -1.2), vec2(2.6, -0.3), vec2(3.0, 0.9)).x - 0.34); vec2 v = rot(q - vec2(3.75, 1.65), 0.66);
        float palm = ell(v, vec2(1.25, 1.02)), up = curve(v, vec2(0.5, -0.45), vec2(2.4, -1.25), vec2(3.75, 0.05)).x - 0.44 * soft(3.9, 1.2, v.x) - 0.03, dn = curve(v, vec2(0.5, 0.45), vec2(1.9, 1.35), vec2(3.25, 0.55)).x - 0.36 * soft(3.5, 1.2, v.x) - 0.03;
        up -= 0.07 * abs(fract(v.x * 3.2) - 0.5) * step(-0.35, v.y); float claw = min(smin(palm, up, 0.25), smin(palm, dn, 0.25)); part(claw); return;
      }
      float edge = q.x - hullW(q.y) * 0.97;
      if (q.y > 0.2) { float k = (q.y - 0.2 + 0.28 * cos(q.x * 1.3)) / 1.15, f = fract(k); C = shell(-0.5 * f, q) * mix(1.15, 0.72, f); dark(0.30, soft(0.16, 0.0, f)); over(#ffb27a, line((f - 0.93) * 1.15, 0.018) * 0.8); over(#2c0505, line((f - 0.985) * 1.15, 0.02)); dark(0.5, soft(0.3, 0.0, 1.95 - q.x) * 0.7); }
      else { C = shell(-0.4 + 0.15 * q.x, q); over(#2c0505, line(curve(q, vec2(0.0, -1.2), vec2(1.0, -1.2), vec2(1.9, -2.7)).x, 0.03)); over(#ffb27a, line(curve(q, vec2(0.0, -1.12), vec2(1.02, -1.12), vec2(1.95, -2.62)).x, 0.014)); over(#2c0505, line(q.x, 0.014) * step(-1.9, q.y));
        if (q.y < -4.5) { vec2 v = q; float hn = curve(q, vec2(0.5, -4.6), vec2(0.9, -7.4), vec2(0.25, -9.7)).x; over(#ffb27a, line(hn, 0.05)); over(#2c0505, line(hn - 0.07, 0.014)); if (top) { over(#e8a070, fill(circ(q - vec2(0.44, -7.7), 0.15))); over(#08080a, fill(circ(q - vec2(0.44, -7.75), 0.12))); over(#ffffff, fill(circ(q - vec2(0.40, -7.80), 0.03))); } } }
      if (belly) C = mix(C, #f0b08a, 0.45);
    }`,

  // The hood spreads from the cockpit over the wing roots with its mark in the middle of the back. Scales grow toward the edge.
  cobra: /* glsl */ `
    void paint() {
      vec3 coal = #15120f, gold = #c99a34, cream = #f0dfae; K = 0.3; R = 0.36; float s = q.y;
      vec2 v = fin ? vec2(q.y, -q.x) : q; float sz = 0.17; vec2 u = vec2(v.x + v.y, v.x - v.y) / (sz * 1.25); vec2 i = floor(u), f = fract(u) - 0.5; float d = max(abs(f.x), abs(f.y)); float rnd = h1(i);
      // gold bands sweep across, broken up scale by scale
      vec2 m = vec2((i.x + 0.5 + i.y + 0.5), (i.x - i.y)) * sz * 1.25 * 0.5; float band; if (fin) band = sin((m.y * -1.0) * 4.2 + m.x * 0.8); else if (wing) band = sin(m.x * 2.3 - m.y * 1.05 + 0.5); else band = sin(m.y * 2.9 + m.x * 1.1); float on = step(0.42, band + (rnd - 0.5) * 0.16);
      C = mix(coal * (0.8 + 0.9 * rnd), gold * (0.65 + 0.5 * rnd), on); C *= relief(0.05 * soft(0.5, 0.2, d)); dark(0.25, soft(0.42, 0.49, d));
      if (belly) { float k = fract(s * 2.6); vec3 plate = mix(cream, gold, 0.35 * noise(q * 2.0)) * (0.72 + 0.35 * k); if (body) { C = plate; float bar = sin(s * 1.9); over(coal * 1.4, soft(0.55, 0.62, bar)); dark(0.4, soft(0.08, 0.0, k)); } return; }
      if (stab || fin) return;
      // hood: ribs under the skin and a pale rim
      vec2 h = (q - vec2(0.0, 0.2)) * vec2(1.0, 0.92); float hood = ell(h - vec2(0.0, 0.3), vec2(4.1, 3.6)); if (s < 0.2 && s > -3.3) hood = min(hood, q.x - 4.1); 
      dark(0.55, soft(0.0, -2.2, hood) * 0.0); C = mix(C, C * 1.5 + gold * 0.05, soft(-0.2, -2.6, hood)); float rib = abs(fract(atan(h.x, 3.0 - h.y) * 7.0) - 0.5); dark(1.6, soft(0.10, 0.0, rib) * soft(0.0, -0.8, hood) * step(1.2, q.x) * 0.6);
      if (top) { // the mark: two rings joined by a curved bar
        float ring = length(q - vec2(0.88, 0.5)), bar = curve(q, vec2(0.0, 2.75), vec2(1.25, 2.6), vec2(1.45, 0.75)).x; float mark = min(bar - 0.17, abs(ring - 0.44) - 0.17); over(coal, fill(mark - 0.10)); over(cream, fill(mark)); over(coal, fill(ring - 0.19)); 
        if (s < -6.6) { vec4 z = scales(q, 0.34); C = mix(coal, gold, 0.35 + 0.3 * z.w) * (0.5 + 0.7 * z.x); vec2 e = q - vec2(0.42, -7.85); over(coal, fill(ell(e, vec2(0.15, 0.21)))); over(#f2c230, fill(ell(e, vec2(0.10, 0.155)))); over(#080605, fill(circ(e, 0.055))); over(coal, fill(ell(q - vec2(0.13, -9.2), vec2(0.03, 0.05)))); } }
    }`,

  // Almost black, and lit by its own lure at the tip of the nose. The mouth is the front of the wings.
  angler: /* glsl */ `
    void paint() {
      vec3 abyss = #070d14, skin = #2a2420; K = 0.25; R = 0.42; float n = fbm(p * 1.6); vec4 v = cells(p * 5.0); C = mix(abyss, skin, n) * (0.6 + 0.7 * soft(0.0, 0.3, v.x)) * relief(0.03 * soft(0.0, 0.3, v.x));
      vec2 lure = vec2(0.0, -9.5); float r = length(q - lure); vec3 cyan = #7df5e0;
      if (!fin) { C += (cyan * 0.55 * exp(-r * 0.62) + #1a6a78 * 0.12 * exp(-r * 0.16)) * (0.35 + 1.1 * n); }
      if (fin || stab || (wing && trail < 1.9)) { // spiny rays with torn skin between them
        float g = 0.46, u = fin ? q.y - q.x * 0.35 : q.x - (99.0 - trail) * 0.0, f = (fract(u / g) - 0.5) * g, i = floor(u / g), len = fin ? 9.0 : 1.75 - 0.5 * h1(i); float ray = max(abs(f) - 0.035, fin ? -1.0 : (stab ? -1.0 : trail - len)); C = mix(C, #0c1a24, 0.5); over(#7a5b48, fill(ray)); float dot_ = circ(vec2(f, (fin ? tip - 0.25 : trail - 0.16)), 0.06); over(cyan, fill(dot_)); G = max(G, fill(dot_)); C += cyan * 0.20 * soft(0.32, 0.0, dot_); }
      if (fin) return;
      if (wing || (body && q.y > -4.6 && q.y < 1.5)) { // the open mouth: a curve from the shoulder out along the wing
        float a = q.x, lip = q.y - (le(max(a, 2.08)) + 1.15 + 0.25 * sin(a * 1.1)); if (body) lip = q.y + 1.20 + 0.75 * sin((2.08 - a) * 0.75); float gum = abs(lip) - (belly ? 0.0 : 0.62 * soft(7.3, 5.0, a)); 
        if (top) { over(#3d0d12, fill(gum)); over(#120406, soft(0.0, -0.45, gum)); float g = 0.40, i = floor(a / g), f = (fract(a / g) - 0.5) * g, L = (0.55 + 0.75 * h1(vec2(i, 3.0))) * soft(7.3, 5.0, a), L2 = (0.5 + 0.7 * h1(vec2(i, 8.0))) * soft(7.3, 5.0, a); float hgt = lip + 0.62; float t1 = max(abs(f + (hgt * 0.10)) - 0.13 * (1.0 - hgt / L), -hgt - 0.05); float hg2 = 0.62 - lip; float f2 = (fract(a / g + 0.5) - 0.5) * g; float t2 = max(abs(f2 - hg2 * 0.08) - 0.13 * (1.0 - hg2 / L2), -hg2 - 0.05);
          float t = min(hgt < L ? t1 : 9.0, hg2 < L2 ? t2 : 9.0); if (gum < 0.05) { over(mix(#cfe6d8, #6b8f8a, soft(0.0, 0.7, min(hgt, hg2))), fill(t)); } over(#5a3a34, line(gum, 0.045)); } }
      if (stab) return;
      if (body && top) { vec2 e = q - vec2(0.62, -5.9); over(#0a0a0c, fill(circ(q - vec2(0.72, -5.55), 0.21))); over(#a8c8c0, fill(circ(q - vec2(0.72, -5.55), 0.15))); over(#0a0a0c, fill(circ(q - vec2(0.71, -5.58), 0.06))); 
        float stalk = curve(q, vec2(0.0, -7.2), vec2(0.0, -8.0), lure).x; over(#6b5648, line(stalk, 0.045)); }
      if (body) { float b = r - 0.42; over(#eafff8, fill(b)); G = max(G, soft(0.9, 0.0, r)); for (int i = 0; i < 8; i++) { float k = float(i); float o = circ(q - vec2(1.55 - 0.05 * k, 1.9 + k * 0.62), 0.085); C += cyan * 0.25 * soft(0.35, 0.0, o); over(cyan, fill(o)); G = max(G, fill(o)); } }
    }`,
};
