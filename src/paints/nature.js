// Places and plants. Most are one picture across the whole jet, with the sky at the nose and the ground at the tail.
export default {
  // Hot rock under a black crust. The heat sits between the engines, so the cracks glow on the back and close toward the tips.
  lava: /* glsl */ `
    void paint() {
      K = 0.35; R = 0.8; vec2 v = fin ? vec2(q.y - 6.0, q.x + 2.0) : q; float hot = fin ? soft(3.4, -0.2, q.x) : soft(7.4, 0.6, length((q - vec2(0.0, 3.4)) * vec2(1.0, 0.72))); hot = sat(hot + (fbm3(p * 0.7) - 0.5) * 0.7);
      vec2 u = warp(p, 0.8, 0.55); vec4 a = cells(u * 0.95), b = cells(u * 2.7 + 7.0); float n = fbm(p * 3.0); float rope = sin(length(u - vec2(0.0, 9.0)) * 22.0 + n * 9.0);
      vec3 rock = mix(#0d0b0c, #3b3230, n * n * 1.3); C = rock * relief(0.012 * rope + 0.05 * soft(0.0, 0.2, a.x) + 0.03 * soft(0.0, 0.15, b.x)); C = mix(C, #5b534e * n, soft(0.55, 0.0, hot) * 0.35);
      float wide = 0.015 + 0.16 * hot * hot, crack = soft(wide, 0.0, a.x) * soft(0.05, 0.35, hot); crack = max(crack, soft(0.10 * hot, 0.0, b.x) * soft(0.35, 0.7, hot) * 0.85); float t = sat(crack * (0.55 + 0.75 * hot));
      float pool = soft(0.84, 1.02, hot + 0.40 * (n - 0.5)); t = max(t, pool * (0.65 + 0.4 * noise(u * 5.0)));
      C += #ff3a08 * 0.30 * soft(wide * 3.5, 0.0, a.x) * hot; over(ramp(#7a0a02, #ff5a0a, #ffe07a, t), soft(0.02, 0.35, t)); G = soft(0.10, 0.8, t);
    }`,

  // A river of ice comes down the back with its dark stripes of stone, cracks open on the wings and the rear edges break into the sea.
  glacier: /* glsl */ `
    void paint() {
      K = 0.35; R = 0.45; vec3 snow = #eef3f4, ice = #a9d3de, deep = #2f8fae, sea = #0a2c42, rock = #3c3a3a; float n = fbm(p * 1.4);
      if (fin) { // a peak, lit from the left
        float ridge_ = (q.y - 6.0 - 0.25 * sin(q.x * 3.0) + 0.5 * (noise(q * 2.5) - 0.5)); float h = q.x; C = ridge_ < 0.0 ? snow : mix(#6fa6bf, #3f7391, n); float rk = fbm(vec2(q.y * 4.0 + q.x * 2.0, q.x * 1.6)); over(ridge_ < 0.0 ? #8b8784 : rock, soft(0.52, 0.60, rk + 0.18 - 0.09 * h)); over(sea, soft(0.25, 0.2, q.x)); return; }
      float x = abs(p.x + 0.35 * sin(p.y * 0.5)), flow = body ? 1.0 : 0.0; C = mix(snow, ice, soft(0.35, 0.75, n)) * (0.9 + 0.12 * noise(vec2(p.x * 9.0, p.y * 0.8)));
      float str = noise(vec2((p.x + 0.35 * sin(p.y * 0.5)) * 3.2, p.y * 0.12)); if (body) { over(rock, soft(0.62, 0.70, str + 0.12 * (fbm(p * 5.0) - 0.5)) * 0.8); C = mix(C, deep * 1.4, soft(0.3, 0.12, str) * 0.35); }
      // crevasses lie across the flow
      float away = body ? 0.0 : wing ? w : 0.5 + 0.5 * w; vec2 g = warp(q, 0.9, 0.55); float k = g.y * 0.82 - g.x * 0.42 * (body ? -0.8 : 1.0), gap = 0.42, i = floor(k / gap), f = (fract(k / gap) - 0.5) * gap; float open_ = (0.015 + 0.09 * away) * soft(0.35, 0.62, noise(vec2(g.x * 0.9 + i * 3.7, i * 1.3))) ; float cr = abs(f) - open_; over(mix(deep, #0d5578, soft(0.0, -0.05, cr)), fill(cr) * step(0.012, open_)); dark(1.12, line(f + open_ + 0.02, 0.015) * step(0.012, open_));
      if (!body) { // floes drift apart
        float edge = min(trail, tip * 1.3), br = soft(2.3, 0.2, edge); vec4 v = cells(warp(q, 0.5, 0.2) * 1.55); float d = v.x - 0.02 - 0.36 * br * br; if (br > 0.0) { over(mix(sea, deep, 0.35 * soft(0.12, 0.0, -d) + 0.15 * n), soft(0.012, -0.012, d) * step(0.02, br)); over(deep * 1.25, soft(0.05, 0.0, abs(d + 0.025)) * step(0.05, br) * 0.8); if (h1(v.zw) < br * 0.55 - 0.1) over(sea, 1.0); } R = mix(0.45, 0.2, fill(d) * br); }
      if (belly) { C = mix(sea, deep, n * 0.6); C += ice * 0.2 * pow(1.0 - cells(warp(p, 1.0, 0.8)).x * 2.0, 5.0); }
    }`,

  // Green curtains hang across both wings over snowy mountains that stand along the rear edge.
  aurora: /* glsl */ `
    float hills(float x, float rough, float seed) { return fbm(vec2(x * rough + seed, seed)) + 0.35 * abs(fract(x * rough * 0.9 + seed) - 0.5); }
    void paint() {
      K = 0.25; R = 0.5; float X = fin ? (q.y - 6.0) + side * 20.0 : p.x, up = fin ? q.x : body ? 7.6 - q.y : wing ? trail : 0.55 + trail * 1.1;  // up: height over the ground
      float y = fin ? 3.6 - q.x : p.y; C = mix(#0a1230, #1c2f5c, soft(5.0, 0.0, up)); C = mix(C, #050914, soft(3.0, 9.0, up));
      vec2 st = (fin ? q.yx : p) * 6.0; vec2 i = floor(st); float star_ = circ(fract(st) - 0.5 - (h2(i) - 0.5) * 0.7, 0.045 + 0.09 * pow(h1(i + 8.0), 4.0)); float on = step(0.72, h1(i + 3.0)); over(#dfe9ff, soft(0.05, -0.02, star_) * on); G = 0.6 * soft(0.05, -0.02, star_) * on;
      for (int m = 0; m < 3; m++) { float f = float(m); float x = X + f * 2.7; float base = fin ? 1.1 + f * 0.75 + 0.45 * sin(x * 1.6 + f) : 1.35 + f * 1.55 + 0.55 * sin(x * 0.75 + f * 2.0) + 0.28 * sin(x * 1.9 + f); float h = up - base, tall = fin ? 1.5 : 2.3 + 0.6 * f; float ray = 0.45 + 0.75 * fbm3(vec2(x * 5.0 + 0.6 * sin(up * 0.7), f * 7.0)); float t = soft(-0.06, 0.10, h) * exp(-max(h, 0.0) / tall * 2.1) * ray * (0.6 + 0.6 * noise(vec2(x * 0.5, f))); vec3 k = mix(#38ff9c, #12b8a0, soft(0.0, tall * 0.4, h)); k = mix(k, #8a3cc8, soft(tall * 0.35, tall * 1.0, h)); C += k * t * 0.85; G = max(G, t * 0.55); }
      float a = hills(X, 0.75, 3.0) * 1.9 - 0.35, b = hills(X, 1.5, 11.0) * 0.95 - 0.20; if (fin) { a *= 0.65; b *= 0.7; } if (body) { a *= 0.9; b += 0.1; }
      if (up < a) { float cap = a - up; C = mix(#8fb6c4, #22394e, soft(0.0, 0.6, cap + 0.5 * (fbm(vec2(X * 5.0, up * 3.0)) - 0.4))) * 0.75; C += #1f7a5a * 0.25 * soft(0.5, 0.0, cap); G = 0.0; }
      // pines in front
      if (up < b + 0.55) { float g = 0.23; for (int m = 0; m < 2; m++) { float f = float(m), j = floor(X / g + f * 0.5), x = (fract(X / g + f * 0.5) - 0.5) * g, h = b * 0.6 + 0.22 + 0.32 * h1(vec2(j, f + 4.0)); float t = h - up; float wd = 0.10 * sat(t / 0.4) * (0.55 + 0.45 * fract(t * 9.0)); if (t > 0.0 && abs(x) < wd) { C = #050a10; G = 0.0; } } if (up < b * 0.6 + 0.12) { C = #0a141c; G = 0.0; } }
      if (belly) { C *= 0.65; }
    }`,

  // The storm sits on the back. It is lit from inside, and its bolts run along the wings to the tips.
  storm: /* glsl */ `
    float bolt(vec2 v, vec2 a, vec2 b, float seed, float rough) { vec2 e = b - a; float t = segT(v, a, b); vec2 n = normalize(vec2(-e.y, e.x)); float len = length(e); float z = t * len; float off = (abs(fract(z * 0.9 + seed) - 0.5) * 2.0 - 0.5) * 0.55 + (abs(fract(z * 2.7 + seed * 3.0) - 0.5) * 2.0 - 0.5) * 0.24 + (noise(vec2(z * 9.0, seed)) - 0.5) * 0.14; off *= rough * sin(PI * sat(t * 0.96 + 0.02)); return length(v - a - e * t - n * off); }
    void paint() {
      K = 0.25; R = 0.7; vec3 night = #0b1322, mid = #33435c, pale = #a9b7c6; vec2 v = fin ? vec2(q.y, 5.0 - q.x) : p; float r = fin ? 0.4 + q.x * 0.3 : length((q - vec2(0.0, 1.5)) * vec2(0.62, 0.42));
      vec2 u = v + vec2(fbm3(v * 0.9), fbm3(v * 0.9 + 9.0)) * 0.9; float big = fbm(u * 0.75), puff = 0.0; for (int i = 0; i < 3; i++) { float f = float(i); vec4 k = cells(u * (0.8 + f * 0.9) + f * 5.0); puff += (0.72 - k.y) / (1.0 + f * 1.1); }
      float cloud = sat(big * 1.35 + puff * 0.45 - r * 0.42 + 0.25); C = mix(night, mix(mid, pale, soft(0.45, 1.0, cloud)), soft(0.12, 0.65, cloud)) * relief(0.24 * puff);
      float edge = body || fin ? 1.0 : soft(0.15, 0.75, 1.0 - cloud); // rain below the cloud
      if (!body && !fin) { float rain = noise(vec2(q.x * 26.0 + q.y * 5.0, q.y * 0.9)); C += #6f8aa6 * 0.16 * soft(0.62, 0.9, rain) * edge; }
      float d = 9.0, h = 9.0; if (fin) { d = bolt(q, vec2(3.7, 6.9), vec2(-0.2, 5.6), 2.0 + side, 0.75); h = bolt(q, vec2(2.0, 6.3), vec2(0.5, 7.7), 5.0, 0.6) + 0.012; }
      else { d = bolt(q, vec2(1.0, 0.4), vec2(7.95, 3.6), 1.3 + side * 0.4, 1.0); h = min(bolt(q, vec2(3.3, 1.3), vec2(4.9, 5.0), 4.0 + side, 0.8), min(bolt(q, vec2(5.3, 2.4), vec2(6.6, 4.7), 7.0, 0.6), bolt(q, vec2(1.9, 0.7), vec2(4.3, 0.1), 8.0 + side, 0.6))) + 0.014; h = min(h, bolt(q, vec2(1.3, 5.0), vec2(4.8, 8.6), 9.0 + side, 0.9) + 0.004); }
      float l = min(d, h); if (belly) l += 0.0; float glow = exp(-l * 1.6) * 0.75 + exp(-l * 7.0); C += mix(#5a6cff, #a9c4ff, 0.4) * glow * (0.10 + 0.55 * cloud); float inside = exp(-length((q - vec2(0.5, 2.0)) * vec2(0.9, 0.5)) * 1.1) * (fin ? 0.0 : 1.0); C += #7f95ff * inside * 0.35 * soft(0.3, 0.9, cloud);
      over(#eef3ff, soft(0.055, 0.02, l)); G = max(soft(0.10, 0.02, l), glow * 0.22);
    }`,

  // After the old Japanese prints: a wave rears up on each wing, its foam reaching like claws, with a snowy mountain far off on the back.
  wave: /* glsl */ `
    vec3 paper(float n) { return mix(#e9dcbc, #cdbf9f, n); }
    float claws(vec2 v, float d, float size, float seed) { // foam: fingers along an edge
      float o = 9.0; vec4 k = cells(v / size + seed); o = (k.y - 0.44) * size; float o2 = (cells(v / size * 2.1 + seed + 4.0).y - 0.42) * size * 0.5; return min(max(o, d - size * 0.75), max(o2, d - size * 1.15)); }
    void waveAt(vec2 v, float r) { // v: centre of the curl, forward is -y, it breaks toward +x
      vec3 ink = #14284c, blue = #23508c, pale = #7fa9c0, foam = #f3ecd8; vec2 z = v / r; float outer = length(z - vec2(-0.25, 0.45)) - 1.45, inner = length(z - vec2(0.52, 0.10)) - 0.92; float body_ = max(outer, -inner); float low = 0.95 - z.y + 0.18 * sin(z.x * 2.6); body_ = min(body_, max(low, abs(z.x) - 4.0)); 
      float in_ = fill(body_ * r); vec3 s = vec3(0); float band = length(z - vec2(0.52, 0.10)) + 0.05 * sin(atan(z.x - 0.52, z.y) * 5.0); float st = abs(fract(band * 4.3) - 0.5); vec3 k = mix(ink, blue, soft(0.10, 0.16, st)); k = mix(k, pale, soft(0.40, 0.44, st)); over(k, in_); over(ink, line(body_ * r, 0.028));
      float hook = max(outer, -inner), lip = abs(inner) * r; if (z.y < 0.75) { // foam only along the inside of the curl, with fingers
        float reach = soft(0.75, 0.0, z.y); vec4 k1 = cells(v / (0.21 * r) + 2.0), k2 = cells(v / (0.11 * r) + 5.0); float f1 = max((k1.y - 0.46) * 0.21 * r, abs(inner + 0.02) * r - 0.17 * r * reach), f2 = max((k2.y - 0.40) * 0.11 * r, abs(inner + 0.06) * r - 0.26 * r * reach); float f = min(f1, f2); f = max(f, (outer - 0.03) * r); over(ink, fill(f - 0.020)); over(foam, fill(f));
        float cap = max(abs(outer) * r - 0.05 * r, (0.25 - length(z - vec2(-0.25, 0.45))) * r); over(foam, fill(max(cap, -z.x * 0.0 + (z.y - 0.2) * r))); }
      vec4 sp = cells(v / (0.24 * r) + 9.0); float dr = (sp.y - 0.11) * 0.24 * r; over(foam, fill(dr) * step(-0.62, inner) * step(inner, -0.12) * step(z.y, 0.5) * step(0.35, h1(sp.zw))); over(ink, line(dr, 0.010) * step(-0.62, inner) * step(inner, -0.12) * step(z.y, 0.5) * step(0.35, h1(sp.zw)));
    }
    void paint() {
      K = 0.3; R = 0.8; float n = fbm(vec2(p.x * 1.5, p.y * 7.0)); C = paper(n * 0.7); C = mix(C, #a9b3a6, soft(1.5, -7.5, p.y) * 0.75 * (fin ? 0.0 : 1.0)); if (belly) C = mix(#23508c, #14284c, soft(0.4, 0.6, fract(p.y * 1.1 + 0.25 * sin(p.x * 2.2)))); 
      if (belly) { over(#7fa9c0, line((fract(p.y * 1.1 + 0.25 * sin(p.x * 2.2)) - 0.8) * 0.9, 0.05)); return; }
      if (fin) { waveAt(vec2(q.y - 6.1, 1.75 - q.x) * vec2(1.0, 1.0), 0.95); return; }
      if (body) { // the far mountain, then low swell toward the tail
        if (q.y < -4.6) C = mix(#23508c, C, soft(-9.6, -7.0, q.y)); vec2 v = vec2(p.x, q.y - 1.0); float m = v.y - 2.3 + 0.0; float slope = abs(v.x) * (1.0 + 0.12 * abs(v.x)) * 1.25 - 0.22 - (v.y + 0.25) ; float mt = max(slope, v.y - 2.5); over(#3b5f8e, fill(mt)); float snow = v.y + 0.0 - 0.72 + 0.26 * abs(fract(v.x * 2.6) - 0.5) * 2.0; over(#f3ecd8, fill(max(mt, snow))); over(#14284c, line(slope, 0.022) * step(v.y, 2.5)); over(#c8553a, fill(circ(vec2(p.x - 0.95, q.y + 1.35), 0.42)));
        float sw = q.y - 3.3 - 0.22 * sin(p.x * 2.4 + 1.0); if (sw > 0.0) { float st = fract(sw * 1.25 + 0.10 * sin(p.x * 4.0)); C = mix(#23508c, #14284c, soft(0.45, 0.5, st)); over(#7fa9c0, line((st - 0.82) * 0.8, 0.055)); } over(#f3ecd8, line(sw, 0.05)); return; }
      if (stab) { float sw = lead - 0.2; float st = fract((q.y - 0.2 * q.x) * 1.25 + 0.12 * sin(p.x * 3.4)); C = mix(#23508c, #14284c, soft(0.45, 0.5, st)); over(#7fa9c0, line((st - 0.82) * 0.8, 0.055)); float f = claws(q, trail - 0.05, 0.34, 6.0); over(#14284c, fill(f - 0.02)); over(#f3ecd8, fill(f)); return; }
      float sea = trail - 1.15 - 0.2 * sin(p.x * 2.0); float st = fract((q.y - 0.1 * q.x) * 1.25 + 0.12 * sin(p.x * 3.4)); vec3 k = mix(#23508c, #14284c, soft(0.45, 0.5, st)); k = mix(k, #7fa9c0, line((st - 0.82) * 0.8, 0.055)); over(k, fill(sea)); 
      waveAt(vec2(q.x - 4.05, q.y - 2.25), 1.75);
    }`,

  // One old branch grows up from the tail, forks over the wings and flowers. Loose petals blow back along the jet.
  blossom: /* glsl */ `
    float limbs(vec2 v, bool f) {
      if (f) { vec3 k = curve(v, vec2(-0.3, 7.4), vec2(1.2, 6.9), vec2(2.4, 5.7)); float d = k.x - mix(0.11, 0.03, k.y); k = curve(v, vec2(1.1, 6.75), vec2(1.7, 6.9), vec2(2.7, 6.9)); d = min(d, k.x - mix(0.06, 0.02, k.y)); k = curve(v, vec2(0.6, 7.0), vec2(0.9, 6.1), vec2(1.3, 5.2)); return min(d, k.x - mix(0.05, 0.02, k.y)); }
      vec3 k = curve(v, vec2(0.25, 7.5), vec2(-0.55, 4.6), vec2(0.5, 1.6)); float d = k.x - mix(0.34, 0.20, k.y); k = curve(v, vec2(0.45, 1.8), vec2(1.2, -0.2), vec2(0.7, -4.2)); d = min(d, k.x - mix(0.20, 0.04, k.y));
      k = curve(v, vec2(0.1, 3.3), vec2(2.6, 3.4), vec2(6.9, 3.2)); d = min(d, k.x - mix(0.18, 0.03, k.y)); k = curve(v, vec2(2.9, 3.35), vec2(3.7, 2.2), vec2(4.6, 0.7)); d = min(d, k.x - mix(0.09, 0.025, k.y));
      k = curve(v, vec2(0.2, 4.6), vec2(-1.7, 3.4), vec2(-4.4, 3.3)); d = min(d, k.x - mix(0.18, 0.05, k.y)); k = curve(v, vec2(-4.2, 3.3), vec2(-5.6, 3.2), vec2(-7.0, 3.9)); d = min(d, k.x - mix(0.06, 0.02, k.y)); k = curve(v, vec2(-2.4, 3.3), vec2(-2.9, 1.6), vec2(-4.2, 0.3)); d = min(d, k.x - mix(0.09, 0.025, k.y)); k = curve(v, vec2(-0.1, 2.6), vec2(-1.4, 1.4), vec2(-1.5, -1.6)); d = min(d, k.x - mix(0.12, 0.03, k.y));
      k = curve(v, vec2(0.4, 6.4), vec2(2.4, 6.9), vec2(4.3, 8.6)); d = min(d, k.x - mix(0.12, 0.03, k.y)); k = curve(v, vec2(0.0, 6.6), vec2(-2.2, 7.0), vec2(-4.0, 9.0)); return min(d, k.x - mix(0.12, 0.03, k.y)); }
    void flower(vec2 v, float r, float turn, float tone) { vec3 s = slice(rot(v, turn), 5.0); float d = length(vec2(s.x, s.y - r * 0.56)) - r * 0.42; d = max(d, r * 0.10 - length(vec2(s.x, s.y - r * 1.02))); dark(0.72, soft(0.05, 0.0, d) * 0.7); over(mix(#f8dfe2, #e98aa4, tone) * (0.85 + 0.2 * soft(0.0, r, s.y)), fill(d)); over(#d95a7e, line(s.x, 0.008) * fill(d) * soft(0.6 * r, 0.1 * r, s.y)); over(#c23a62, fill(circ(v, r * 0.13))); over(#f2c14a, fill(circ(vec2(s.x, s.y - r * 0.30), r * 0.05))); }
    void paint() {
      K = 0.35; R = 0.7; vec2 v = fin ? q : p; vec3 sky = mix(#244a58, #6d9a9c, soft(0.25, 0.8, fbm3(v * 0.4))); C = belly ? #3d6a74 : sky; if (belly) { vec2 g = p * 1.5, i = floor(g); vec2 u = rot((fract(g) - 0.5) / 1.5 - (h2(i) - 0.5) * 0.4, h1(i) * 6.0); if (h1(i + 4.0) > 0.45) over(#e98aa4, fill(leaf(u + vec2(0, 0.09), 0.18, 0.10))); return; }
      float d = limbs(v, fin); float bark = fbm(v * vec2(7.0, 7.0)); dark(0.6, soft(0.16, 0.0, d)); over(mix(#1c1210, #5a3c30, bark) * (0.75 + 0.5 * soft(0.0, -0.15, d)), fill(d - 0.03 + 0.03 * (bark - 0.5)));
      for (int m = 0; m < 2; m++) { float f = float(m), g = m == 0 ? 0.50 : 0.36; vec2 b = floor(v / g + f * 0.5); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = b + vec2(x, y), r = h2(i + f * 40.0); vec2 o = (i + 0.2 + 0.6 * r - f * 0.5) * g; float near_ = limbs(o, fin), cl = noise(o * 0.9 + 3.0); if (near_ < 0.02 + 0.50 * soft(0.50, 0.80, cl) && h1(i + 3.0) > 0.18) flower(v - o, g * (0.44 + 0.20 * r.x), r.y * 6.0, 0.15 + 0.7 * h1(i + 7.0)); } }
      vec2 g = vec2(v.x * 1.1, v.y * 0.75), i = floor(g); vec2 u = rot((fract(g) - 0.5 - (h2(i + 2.0) - 0.5) * 0.7) / vec2(1.1, 0.75), 1.0 + h1(i) * 2.0); if (h1(i + 6.0) > 0.62) over(#ee9fb3, fill(leaf(u + vec2(0, 0.08), 0.17, 0.10)));
    }`,

  // Seen from above: a sea turtle swims on the back, coral grows in from the rear edges and small fish keep to the wings.
  reef: /* glsl */ `
    void paint() {
      K = 0.3; R = 0.35; float n = fbm3(p * 0.6); C = mix(#1a9aa6, #7fd6cc, soft(0.35, 0.8, n)); if (fin) C = mix(#0f6f86, #35b0b4, w + 0.3 * n); float ca = pow(1.0 - cells(warp(p, 0.9, 0.7) * 1.3).x * 2.0, 7.0); C += #e6fff2 * 0.30 * ca;
      if (belly) { C = mix(#0f5f78, #1a8c9a, n); C += #bff0e8 * 0.2 * ca; return; }
      // coral
      float shore = fin ? q.x : body ? 9.0 : min(trail, tip * 1.4 + 0.2); vec2 v = fin ? q.yx : p; float deep = 1.25 + 0.7 * noise(v * 1.1) - shore + (fin ? 0.2 : 0.0); 
      if (deep > -0.4) { dark(0.55, soft(-0.35, 0.0, deep)); for (int m = 0; m < 2; m++) { float f = float(m), g = m == 0 ? 0.95 : 0.62; vec4 k = cells(v / g + f * 7.0); float id = h1(k.zw + f * 9.0); float d = (k.y - 0.40 - 0.12 * id) * g; vec2 dir = vec2(0); if (deep + (id - 0.5) * 0.5 > 0.15 + 0.1 * f && d < 0.02) { vec3 col = id < 0.2 ? #e8563a : id < 0.4 ? #f0a63a : id < 0.6 ? #c14a86 : id < 0.8 ? #7a5ab8 : #e9c9a0; float tex = id < 0.4 ? soft(0.25, 0.32, abs(fract(fbm3(v * 3.0) * 6.0) - 0.5)) : id < 0.7 ? soft(0.10, 0.2, cells(v * 9.0).y - 0.05) : soft(0.0, 0.18, cells(v * 6.0).x); dark(0.5, soft(0.10, 0.0, d)); over(col * (0.55 + 0.6 * tex) * (0.75 + 0.35 * soft(0.0, -0.2, d)), fill(d)); } } }
      if (wing || fin) { // a shoal
        vec2 z = fin ? vec2(q.y * 1.0, 3.5 - q.x) : q; vec2 h = rot(z, fin ? 0.0 : -0.35); vec2 g = vec2(0.62, 0.95), i = floor(vec2(h.x / g.x, h.y / g.y + 0.5 * mod(floor(h.x / g.x), 2.0))); vec2 u = vec2((fract(h.x / g.x) - 0.5) * g.x, (fract(h.y / g.y + 0.5 * mod(floor(h.x / g.x), 2.0)) - 0.5) * g.y) - (h2(i) - 0.5) * vec2(0.16, 0.36); float gate = noise(i * 0.45 + 2.0); if (gate > 0.40 && shore > 1.7) { u /= 0.8 + 0.4 * h1(i + 5.0); float fish = min(ell(u, vec2(0.075, 0.23)), tri(vec2(abs(u.x), u.y), vec2(0.0, 0.17), vec2(0.0, 0.26), vec2(0.105, 0.36))); vec3 col = gate > 0.62 ? #ffc637 : #f4f6ee; over(#0b4f60, soft(0.03, 0.0, ell(u - vec2(0.05, 0.08), vec2(0.09, 0.26))) * 0.4); over(col, fill(fish)); over(#173a56, fill(fish) * (fill(abs(u.y + 0.03) - 0.028) + fill(abs(u.y - 0.09) - 0.022))); } }
      if (fin || stab) return;
      // the turtle
      vec2 c0 = q - vec2(0.0, 1.9); float shell = ell(c0 - vec2(0.0, 0.10 * c0.x), vec2(1.62, 2.25)); float ff = max(ell(rot(q - vec2(2.75, 0.45), -0.72), vec2(1.95, 0.50)), 0.0 - 9.0); vec3 fl = curve(q, vec2(1.0, 0.4), vec2(3.0, -0.9), vec2(4.35, 1.9)); float flip = fl.x - mix(0.46, 0.10, pow(fl.y, 1.3)); vec3 bk = curve(q, vec2(0.9, 3.7), vec2(1.7, 4.4), vec2(2.1, 5.3)); float back_ = bk.x - mix(0.32, 0.12, bk.y); float head = ell(q - vec2(0.0, -1.05), vec2(0.46, 0.74)); float skin = min(min(flip, back_), min(head, tri(q, vec2(-0.2, 4.0), vec2(0.2, 4.0), vec2(0.0, 4.6)))); 
      dark(0.45, soft(0.45, 0.0, min(skin, shell)) * 0.8); vec4 sk = cells(q * 5.2); over(mix(#d9cf9a, #4b5a34, soft(0.05, 0.13, sk.x)), fill(skin)); over(#26301e, line(skin, 0.02));
      over(#e6d9a4, fill(shell)); vec3 col = #2c1c10; float gap = 9.0; { float i = floor((c0.y + 0.55) / 0.98 + 0.5); float cy = i * 0.98 - 0.55 + 0.0; vec2 u = vec2(c0.x, c0.y - (i * 0.98 - 0.55)); float hx = max(abs(u.y) - 0.46, abs(u.x) * 0.80 + abs(u.y) * 0.45 - 0.60); float lat; { float j = floor(c0.y / 1.12 + 0.5); lat = max(abs(c0.y - j * 1.12) - 0.53, -(abs(u.x) * 0.80 + abs(u.y) * 0.45 - 0.66)); } gap = min(hx, lat); vec2 gc = hx < lat ? u : vec2(c0.x - 1.15, c0.y - floor(c0.y / 1.12 + 0.5) * 1.12); float a = atan(gc.x, gc.y); float ray = 0.5 + 0.5 * sin(a * 11.0 + 3.0 * noise(gc * 3.0)); col = mix(#4a2a12, #c98a3a, ray * soft(0.0, 0.5, length(gc))); }
      float inner = shell + 0.24; over(col * (0.8 + 0.3 * noise(q * 9.0)), fill(max(gap + 0.02, inner))); float rim = max(shell + 0.03, -(inner - 0.03)); float ang = atan(c0.x, c0.y) * 7.0; over(mix(#6b4520, #a8743a, step(0.5, fract(ang))), fill(max(rim, 0.06 - abs(fract(ang) - 0.0)))); 
      over(#101010, fill(circ(q - vec2(0.24, -1.35), 0.07))); over(#26301e, line(shell, 0.03));
    }`,

  // From above it is a red cap with white flakes, from below you see the gills. The stem is the nose, with a torn skirt behind the cockpit.
  mushroom: /* glsl */ `
    void paint() {
      K = 0.25; R = 0.35; vec2 v = q - vec2(0.0, 2.2); float r = length(v * vec2(0.92, 1.0)); vec3 cream = #efe4cc, red = #c01c12;
      if (fin) { // fern fronds in moss
        C = mix(#16301a, #2f5a26, fbm(p * 2.2)); R = 0.9; for (int i = 0; i < 3; i++) { float f = float(i); vec3 k = curve(q, vec2(-0.1, 5.4 + f * 0.75), vec2(1.6, 5.2 + f * 0.8), vec2(2.9 - 0.35 * f, 6.3 + f * 0.55)); float y = k.y * 3.2, side_ = sign(k.z), l = fract(y / 0.17 - abs(k.z) * 2.4) - 0.5; float len = 0.46 * soft(1.02, 0.3, k.y) * soft(-0.05, 0.12, k.y); float fr = max(abs(l) * 0.17 - 0.058 * (1.0 - k.x / max(len, 0.01)), k.x - len); dark(0.5, soft(0.10, 0.0, fr)); over(mix(#5f9a34, #a5cf57, h1(f + 2.0)) * (0.8 + 0.4 * k.y), fill(min(fr, k.x - 0.018))); } return; }
      if (belly) { float a = atan(v.x, v.y), n = 120.0; float f = abs(fract(a * n / (2.0 * PI)) - 0.5), f2 = abs(fract(a * n * 2.0 / (2.0 * PI)) - 0.5); C = cream * (0.55 + 0.75 * soft(0.05, 0.4, r > 3.6 ? f2 : f)); C = mix(C, #c9a98a, soft(3.0, 0.6, r) * 0.5); if (!body && min(min(lead, trail), tip + 0.05) < 0.16) C = red; if (q.y < -3.6 || r < 0.9) { C = cream * (0.8 + 0.25 * fbm(vec2(q.x * 12.0, q.y * 1.2))); } return; }
      if (body && q.y < -3.75 + 0.35 * noise(vec2(q.x * 6.0, 1.0))) { C = cream * (0.72 + 0.36 * fbm(vec2(q.x * 13.0, q.y * 1.1))); R = 0.85; float k = q.y + 5.4 + 0.18 * sin(q.x * 16.0) * 0.6; dark(0.5, soft(0.35, 0.0, k) * step(0.0, k)); if (k < 0.0 && q.y > -6.4) { C = #f7efdc * (0.78 + 0.3 * step(0.5, fract(atan(q.x, q.y + 8.5) * 26.0))); } over(#6a4b30, soft(-8.2, -9.6, q.y + 0.6 * noise(q * 5.0))); over(#6a4b30, fill(cells(q * 3.4).y * 0.3 - 0.06) * step(q.y, -7.0)); return; }
      C = mix(#e23a16, red, soft(0.5, 3.5, r)); C = mix(C, #7e0d0c, soft(4.5, 7.0, r)); C *= 0.93 + 0.12 * noise(v * vec2(2.0, 2.0)); float rad = fract(atan(v.x, v.y) * 26.0 / PI); if (!body) C *= 1.0 - 0.25 * soft(0.35, 0.5, abs(rad - 0.5)) * soft(1.2, 0.2, min(lead, trail));
      for (int m = 0; m < 2; m++) { float f = float(m), g = m == 0 ? 1.12 : 0.58; vec4 k = cells(warp(v, 0.35, 0.16) / g + 3.0 + f * 11.0); float id = h1(k.zw + f); float sz = (0.17 + 0.17 * id) * g * mix(1.25, 0.8, sat(r / 6.0)); float d = k.y * g - sz + 0.05 * (noise(v * 9.0) - 0.5); if (m == 0 || id > 0.55) { dark(0.35, soft(0.10, 0.0, d - 0.01)); over(#f4ecd8 * (0.82 + 0.22 * soft(0.0, -0.16, d)), fill(d)); R = mix(R, 0.9, fill(d)); C *= mix(1.0, relief(0.10 * soft(0.0, -0.12, d)), fill(d)); } }
      if (!body) { float e = min(trail, tip * 1.2 + 0.05); over(cream, fill(e - 0.07 - 0.05 * noise(q * 7.0))); }
    }`,

  // The seed head turns on the back in its real spiral and two rings of petals reach out along the wings.
  sunflower: /* glsl */ `
    void petals(vec2 v, float n, float off, float r0, float r1, float wide, vec3 a, vec3 b) { vec3 s = slice(rot(v, off), n); float rn = h1(vec2(s.z, n)); float len = (r1 - r0) * (0.86 + 0.28 * rn); vec2 u = vec2(s.x + 0.10 * (rn - 0.5) * (s.y - r0), s.y - r0); float d = leaf(u, len, wide); dark(0.45, soft(0.22, 0.0, d)); vec3 k = mix(b, a, soft(0.1, 0.8, u.y / len)) * (0.88 + 0.16 * h1(s.z + 4.0)); k *= 0.86 + 0.2 * step(0.5, fract(abs(u.x) * 13.0 / wide * 0.55)); k = mix(k, k * 0.6, line(u.x, 0.012)); over(k, fill(d)); }
    void paint() {
      K = 0.25; R = 0.6; vec3 gold = #f7b615, amber = #d8740c, green = #2f6a2a; vec2 v = q - vec2(0.0, 1.7); float r = length(v);
      if (fin) { C = mix(#24592a, #4e8a3a, fbm3(p * 1.5)); float m = q.y - 5.6 - q.x * 0.45; float vein = min(abs(m) - 0.025, tick(q.x - abs(m) * 0.75, 0.5) - 0.012); over(#a3c770, fill(vein)); C *= relief(0.05 * sin((q.x - abs(m) * 0.75) * 12.5)); vec2 l = rot(q - vec2(2.1, 6.55), 0.5); float bug = circ(l, 0.24); dark(0.4, soft(0.08, 0.0, bug - 0.02)); over(#c9201a, fill(bug)); over(#120c0c, fill(max(bug, l.y + 0.13)) + fill(bug) * (line(l.x, 0.014) + fill(circ(vec2(abs(l.x) - 0.12, l.y - 0.0), 0.045)) + fill(circ(vec2(abs(l.x) - 0.09, l.y - 0.13), 0.04)))); return; }
      C = mix(#8fc4dc, #cfe5ea, fbm3(p * 0.45)); if (body && q.y < -3.4) { C = mix(green, #6fa03c, fbm(vec2(q.x * 11.0, q.y * 1.3))); }
      petals(v, 11.0, 0.14, 0.6, 7.6, 1.55, green * 1.3, green * 0.8); 
      petals(v, 19.0, 0.08, 1.2, 6.6, 1.10, gold * 0.95, amber * 0.8); petals(v, 21.0, 0.0, 1.0, 5.7, 1.02, gold, amber); petals(v, 23.0, 0.21, 1.0, 4.3, 0.80, #ffcb35, amber);
      if (belly) C *= mix(vec3(1.0), #b9c77a, 0.6) * 0.8;
      float disc = r - 1.86; dark(0.35, soft(0.35, 0.0, disc)); vec3 seed = #1d0f08; if (disc < 0.05) { // sunflower spiral: the nearest seeds of n * golden angle
        float best = 9.0, id = 0.0, c0 = 0.0605; float n0 = pow(r / c0, 2.0); for (int i = -36; i <= 36; i++) { float n = floor(n0) + float(i); if (n < 0.0) continue; float a = n * 2.39996323; vec2 o = c0 * sqrt(n) * vec2(sin(a), cos(a)); float d = length(v - o); if (d < best) { best = d; id = n; } }
        float t = sat(r / 1.86); vec3 k = mix(#5a6a22, #3a1c0c, soft(0.12, 0.45, t)); k = mix(k, #c06a14, soft(0.78, 0.95, t)); over(mix(seed, k * (0.75 + 0.6 * h1(id)), soft(0.058, 0.030, best)), fill(disc)); C *= mix(1.0, relief(0.05 * soft(0.055, 0.0, best)), fill(disc)); C *= mix(1.0, 0.65 + 0.5 * soft(0.2, 0.9, t), fill(disc)); }
    }`,

  // A canyon from the air. The river runs down the back and the layers of rock climb out over the wings to the pines at the tips.
  canyon: /* glsl */ `
    float ground(vec2 v) { float x = v.x + 0.55 * sin(v.y * 0.62) + 0.25 * sin(v.y * 1.7 + 1.0); float side_ = ridge(v * 0.42 + 3.0); return sat((abs(x) - 0.20) / 7.0) * 1.05 + 0.20 * (fbm(v * 0.55) - 0.5) * sat(abs(x)) + 0.16 * (0.55 - side_) * sat(abs(x) * 0.8); }
    vec3 layer(float i) { float m = mod(i, 9.0); return m < 1.0 ? #7a3324 : m < 2.0 ? #c2603a : m < 3.0 ? #e39a62 : m < 4.0 ? #a8452c : m < 5.0 ? #eac79a : m < 6.0 ? #c9774a : m < 7.0 ? #8c3a30 : m < 8.0 ? #d98a55 : #b5563a; }
    void paint() {
      K = 0.3; R = 0.9; float n = fbm(p * 3.0);
      if (fin) { float h = q.x * 2.6 + 0.35 * noise(vec2(q.y * 1.2, 1.0)) + 0.12 * n; float i = floor(h), f = fract(h); C = layer(i + 2.0) * (0.8 + 0.3 * f) * (0.86 + 0.28 * noise(vec2(q.y * 9.0, h * 0.5))); dark(0.5, soft(0.10, 0.0, f)); vec2 v = q - vec2(1.9, 6.0); float arch = max(ell(v - vec2(0.0, 0.0), vec2(0.62, 0.72)), -v.x - 0.62); over(#8fc3d6, fill(arch)); over(#f6e6c0, fill(max(arch, circ(v - vec2(0.2, 0.1), 0.17)))); dark(0.5, line(arch, 0.04)); return; }
      vec2 v = p; float h = ground(v) * 13.0 + 0.35 * (n - 0.5); float i = floor(h), f = h - i; float sh = ground(v + vec2(0.16, 0.24)) * 13.0; // light from the front left
      C = layer(i) * (0.86 + 0.25 * f) * (0.88 + 0.25 * n); dark(0.42, soft(0.18, 0.0, f)); dark(1.25, soft(0.86, 1.0, f) * 0.7); C *= clamp(1.0 + (sh - h) * -0.55, 0.45, 1.5);
      float x = abs(v.x + 0.55 * sin(v.y * 0.62) + 0.25 * sin(v.y * 1.7 + 1.0)); float river = x - 0.26 - 0.05 * sin(v.y * 3.0); over(#d9c08c, fill(river - 0.12)); over(mix(#1c6f74, #55b3a4, noise(vec2(x * 9.0, v.y * 1.6))), fill(river)); over(#e8f4ea, soft(0.68, 0.8, noise(vec2(v.x * 12.0, v.y * 2.5))) * fill(river) * 0.7); R = mix(R, 0.2, fill(river));
      float up = soft(8.6, 10.4, h); if (up > 0.0) { vec4 k = cells(p * 4.6); float t = (k.y - 0.42) / 4.6; over(#b98d5a, up * 0.6); dark(0.5, fill(t - 0.02) * step(1.0 - up, h1(k.zw) + 0.1)); over(mix(#27451f, #5d7d36, soft(0.4, 0.0, k.y)), fill(t) * step(1.0 - up, h1(k.zw) + 0.1)); }
      if (belly) C *= 0.8;
    }`,
};
