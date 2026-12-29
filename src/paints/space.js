// The night sky, and things that belong in it.
export default {
  // The planet is the back of the jet and its rings run out over both wings, a little tilted.
  saturn: /* glsl */ `
    void stars(vec2 v) { for (int m = 0; m < 2; m++) { float g = m == 0 ? 3.2 : 8.0; vec2 u = v * g, i = floor(u); float d = length(fract(u) - 0.5 - (h2(i) - 0.5) * 0.7) / g; float s = (m == 0 ? 0.030 : 0.014) * (0.4 + h1(i + 5.0)); float on = step(m == 0 ? 0.80 : 0.72, h1(i + 9.0)); float a = soft(s, s * 0.4, d) * on; over(mix(#ffdcb0, #cfe0ff, h1(i + 2.0)), a); G = max(G, a * 0.7); } }
    vec3 bands(float y, float n) { float t = y * 5.2 + 0.35 * n; float i = floor(t), f = soft(0.25, 0.75, fract(t)); vec3 a = mix(#e9c98c, #b8794a, h1(i + 3.0)), b = mix(#e9c98c, #b8794a, h1(i + 4.0)); return mix(a, b, f); }
    void paint() {
      K = 0.3; R = 0.55; vec2 v = fin ? q.yx : p; C = mix(#070a1a, #1d1a3c, fbm3(v * 0.35)); stars(v);
      if (fin) { vec2 u = vec2(q.y - 6.05, 1.75 - q.x); float moon = circ(u, 0.70); vec3 k = mix(#b8b2a8, #7c7a80, fbm(u * 3.0)); vec4 cr = cells(u * 3.0); k *= 0.8 + 0.3 * soft(0.12, 0.2, abs(cr.y - 0.28)); k *= soft(1.1, -0.5, dot(u, vec2(0.6, 0.55))); over(k, fill(moon)); return; }
      vec2 u = rot(p - vec2(0.0, 1.3), -0.20); vec2 e = vec2(u.x, u.y / 0.34); float r = length(e), a = atan(e.x, e.y); float planet = length(u) - 2.45; bool front = u.y > 0.0;
      float ring = step(3.15, r) * step(r, 8.6); float gr = noise(vec2(r * 5.0, 1.0)) * 0.6 + noise(vec2(r * 17.0, 4.0)) * 0.4; float gap = soft(0.05, 0.10, abs(r - 6.25)) * soft(0.02, 0.05, abs(r - 7.7)); vec3 rc = mix(#8a6a4a, #f0d9a8, gr); rc = mix(rc, #7f8fa0, soft(5.8, 8.4, r) * 0.5); float ra = ring * gap * (0.55 + 0.6 * gr) * soft(3.1, 3.5, r);
      vec2 n = u / 2.45; float nz = sqrt(max(0.0, 1.0 - dot(n, n))); float lat = u.y / 2.45 * 0.94 + nz * 0.34; vec3 pc = bands(lat * 1.0 + 3.0, fbm3(vec2(u.x * 1.2, lat * 9.0))); float light = sat(dot(vec3(n, nz), normalize(vec3(-0.55, -0.45, 0.65)))); pc *= 0.10 + 1.05 * light; float shadow = soft(0.14, 0.0, abs(u.y + 0.42 - 0.20 * nz) - 0.16); pc *= 1.0 - 0.6 * shadow;
      float behind = (front ? 0.0 : 1.0) * step(planet, 0.0);
      over(pc, fill(planet)); C += #e9b070 * 0.16 * soft(0.55, 0.0, planet) * step(0.0, planet); float sx = dot(u, normalize(vec2(0.77, 0.63))); float sh = step(0.0, sx) * soft(0.1, -0.2, abs(dot(e * vec2(1.0, 0.34), vec2(-0.63, 0.77))) - 2.2) ; over(rc * (1.0 - 0.75 * sh), ra * (1.0 - behind));
      if (belly) C *= 0.8;
    }`,

  // Totality: the black sun is on the back, its corona streams along the wings and the horizon burns at every edge.
  eclipse: /* glsl */ `
    void paint() {
      K = 0.2; R = 0.5; vec2 v = fin ? vec2(q.y - 6.0, 1.75 - q.x) : p - vec2(0.0, 1.1); float r = length(v), a = atan(v.x, v.y), R0 = fin ? 0.48 : 1.62;
      float edge = fin ? min(min(lead, trail), tip) : body ? 9.0 : min(trail, tip * 1.2); C = mix(#0a1026, #1b2347, fbm3(p * 0.4)); vec3 dusk = ramp(#ff9a3c, #b23a4e, #2a2050, sat(edge / 1.5)); over(dusk, soft(1.7, 0.0, edge) * 0.95);
      vec2 st = (fin ? q.yx : p) * 3.4, i = floor(st); float d = length(fract(st) - 0.5 - (h2(i) - 0.5) * 0.6); over(#dfe8ff, soft(0.07, 0.02, d) * step(0.84, h1(i + 3.0)) * soft(1.0, 2.0, edge));
      // streamers: long at the wings, short fore and aft
      float x = r / R0 - 1.0; float w2 = pow(abs(sin(a)), 3.0); float fil = 0.0; for (int m = 1; m < 5; m++) { float f = float(m); fil += (noise(vec2(a * 5.0 * f * f + 0.5 * sin(r * 0.8 + f), r * 0.22 + f * 7.0)) - 0.35) / f; } float reach = mix(0.55, 2.5, w2) * (0.8 + 0.4 * noise(vec2(a * 3.0, 2.0)));
      float glow = exp(-x / reach * 1.9) * (0.42 + 0.75 * sat(fil)) + 0.9 * exp(-x * 9.0); glow *= step(0.0, x); C += mix(#cfe0ff, #fff3dc, soft(0.6, 0.0, x)) * glow * 0.95; G = glow * 0.55;
      over(#020205, fill(r - R0)); if (r < R0) G = 0.0; over(#ff5a78, line(r - R0 - 0.012, 0.030) * soft(0.55, 0.8, noise(vec2(a * 6.0, 9.0)))); G = max(G, line(r - R0 - 0.012, 0.03) * 0.8);
      vec2 b = v - R0 * vec2(0.80, -0.60) * 1.01; float bead = length(b); float sp = exp(-bead * 5.0) + 0.5 * exp(-abs(b.x * 0.8 - b.y * 0.6) * 16.0 - bead * 1.4) + 0.5 * exp(-abs(b.x * 0.6 + b.y * 0.8) * 16.0 - bead * 1.4); C += vec3(1.0) * sp; G = max(G, sat(sp)); if (belly) { C *= 0.7; }
    }`,

  // A spiral with its core on the back. The arms wind out through the wings, blue at the edges, warm in the middle.
  galaxy: /* glsl */ `
    void paint() {
      K = 0.2; R = 0.45; vec2 v = fin ? vec2(q.y - 3.0, 4.6 - q.x) * 1.3 : (p - vec2(0.0, 1.4)) * vec2(0.90, 1.0); float r = length(v), a = atan(v.y, v.x); float n = fbm(v * 1.6), m = fbm(v * 4.0 + 7.0);
      float sp = a - 2.35 * log(r + 0.35) + (n - 0.5) * 0.9; float arm = pow(0.5 + 0.5 * cos(sp * 2.0), 2.2); float lane = pow(0.5 + 0.5 * cos(sp * 2.0 - 0.9), 7.0); float fade = exp(-r * 0.24); C = mix(#050714, #0f1230, n);
      vec3 col = mix(#ffcf8e, #8f7be0, soft(0.6, 3.4, r)); col = mix(col, #4d9cff, soft(2.8, 6.4, r)); C += col * arm * fade * (0.30 + 1.1 * m) * 1.05; C += #ff4f8a * pow(sat(noise(v * 2.4 + 3.0) * 1.5 - 0.65), 2.0) * arm * fade * 1.5; C *= 1.0 - 0.75 * lane * soft(0.5, 1.4, r) * (0.4 + 0.9 * m) * fade;
      float core = exp(-r * 1.55); C += #ffe2b0 * core * 1.3; G = sat(core * 1.0 + arm * fade * m * 0.55);
      for (int i = 0; i < 3; i++) { float g = i == 0 ? 2.1 : i == 1 ? 5.5 : 12.0; vec2 u = (fin ? q.yx : p) * g, k = floor(u); vec2 o = fract(u) - 0.5 - (h2(k) - 0.5) * 0.7; float d = length(o) / g, s = i == 0 ? 0.045 : i == 1 ? 0.018 : 0.010, on = step(i == 2 ? 0.80 - 0.35 * arm * fade : 0.80, h1(k + 4.0)); float b = soft(s, 0.0, d); if (i == 0) b = max(b, exp(-abs(o.x) * 60.0 - abs(o.y) * 9.0) + exp(-abs(o.y) * 60.0 - abs(o.x) * 9.0)); C += mix(#bcd4ff, #ffd9b0, h1(k + 6.0)) * b * on; G = max(G, b * on * 0.8); }
      if (belly) C *= 0.7;
    }`,

  // The tower stands on the back with its foot in the waves at the tail. Its beam sweeps out over both wings.
  lighthouse: /* glsl */ `
    void paint() {
      K = 0.3; R = 0.6; float X = fin ? q.y - 6.0 : p.x, up = fin ? q.x : body ? 7.4 - q.y : wing ? trail + 0.1 : trail * 0.9; C = mix(#1c3a5c, #0a1530, soft(0.0, 5.0, up)); C = mix(C, #060b1c, soft(4.5, 10.0, up));
      vec2 st = (fin ? q.yx : p) * 4.6, i = floor(st); float d = length(fract(st) - 0.5 - (h2(i) - 0.5) * 0.7); float on = step(0.80, h1(i + 3.0)); over(#e4ecff, soft(0.085, 0.03, d) * on); G = 0.5 * soft(0.085, 0.03, d) * on;
      vec3 warm = #ffe08a; if (!fin && !belly) { vec2 l = vec2(q.x, q.y + 0.70); float ang = l.y - l.x * 0.33, wd = 0.10 + l.x * 0.20; float beam = soft(wd, wd * 0.25, abs(ang)) * exp(-l.x * 0.13); beam *= 0.85 + 0.25 * fbm3(vec2(l.x * 0.8, ang * 3.0)); over(warm, beam * 0.88 * step(0.0, l.x)); G = max(G, beam * 0.7); C += warm * 0.30 * exp(-length(l) * 1.0); }
      // clouds drift under the beam
      if (!fin) { float cl = fbm(vec2(p.x * 0.55 + 4.0, p.y * 1.7)); over(#44587c, soft(0.56, 0.75, cl) * 0.45 * soft(1.2, 3.0, up)); }
      float sea = up - (fin ? 1.15 : stab ? 9.0 : 1.25) - 0.10 * sin(X * 2.2) - 0.06 * sin(X * 5.0); if (sea < 0.0 && !belly) { float k = fract((up + 0.10 * sin(X * 2.6 + floor(up * 4.0)) ) * 3.6); C = mix(#0e3350, #1c5a78, soft(0.3, 0.8, noise(vec2(X * 1.2, up * 5.0)))); over(#8fc0cc, soft(0.90, 0.96, k) * step(0.45, noise(vec2(X * 1.6, floor(up * 3.6) * 3.0)))); G *= 0.0; over(#dcebe6, line(sea, 0.03)); if (!fin && !stab) { float refl = soft(0.8, 0.0, abs(q.x - 4.6)) * soft(0.4, 0.9, noise(vec2(X * 2.0, up * 11.0))); over(warm, refl * 0.35); } }
      if (belly) { C = mix(#0a1f38, #16465f, fbm3(p * vec2(0.7, 1.6))); return; }
      if (fin) { // a small boat
        vec2 b = vec2(X, 1.55 - q.x); float hull = max(abs(b.x) - 0.62 + 0.55 * max(0.0, b.y - 0.10), abs(b.y - 0.30) - 0.20); float sail = min(tri(b, vec2(0.04, 0.02), vec2(0.04, -1.35), vec2(0.58, 0.02)), tri(b, vec2(-0.04, 0.02), vec2(-0.04, -1.15), vec2(-0.46, 0.02))); over(#e9dfc8, fill(sail)); over(#a8322a, fill(hull)); over(#e9dfc8, line(b.y - 0.14, 0.02) * fill(hull)); return; }
      if (body) { // rocks and tower
        float t = (q.y + 0.10) / 6.0; float wd = mix(0.42, 0.86, sat(t)); float tower = max(q.x - wd, max(-0.10 - q.y, q.y - 5.9)); float band = mod(floor(t * 6.0), 2.0); float shade_ = 1.12 - 0.75 * sat((p.x + wd) / (2.0 * wd)); vec3 k = band < 1.0 ? #efe8da : #b5251e; dark(0.4, soft(0.35, 0.0, tower)); over(k * shade_, fill(tower)); for (int m = 0; m < 3; m++) { float y = 1.0 + 1.9 * float(m); float win = max(abs(p.x) - 0.10, abs(q.y - y) - 0.17); over(warm, fill(win)); G = max(G, fill(win)); over(#3a1a14, line(win, 0.022)); }
        float gal = max(q.x - 0.62, abs(q.y + 0.17) - 0.09); over(#1a1c24, fill(gal)); float lamp = max(q.x - 0.34, abs(q.y + 0.68) - 0.44); over(warm * 1.1, fill(lamp)); if (lamp < 0.0) G = 1.0; over(#1a1c24, fill(max(tick(q.x + 0.1, 0.2) - 0.014, lamp))); over(#b5251e, fill(tri(q, vec2(-0.50, -1.10), vec2(0.50, -1.10), vec2(0.0, -1.62)))); over(#1a1c24, fill(circ(q - vec2(0.0, -1.66), 0.07)));
        float rock = 5.35 + 0.55 * noise(vec2(p.x * 2.2, 3.0)) + 0.12 * p.x * p.x - q.y; vec4 f = cells(p * 2.0); over(mix(#23262e, #596070, h1(f.zw)) * relief(0.10 * f.x), fill(rock)); over(#dcebe6, soft(0.62, 0.8, fbm(p * 3.0) + 0.35 * soft(6.3, 7.2, q.y)) * fill(rock)); }
    }`,

  // A space suit: gold visor at the nose, a metal neck ring, the life support pack on the back, gloves at the wing tips and boots at the tail.
  astronaut: /* glsl */ `
    void paint() {
      K = 0.25; R = 0.85; vec3 white = #e6e5df, grey = #8d9196, red = #c8301f, blue = #234f9a; float n = noise(p * 2.0); float quilt = 0.0; C = white * (0.95 + 0.07 * noise(p * 40.0));
      float fold = 0.0;
      if (fin) { C *= relief(0.05 * sin(q.x * 9.0 + 0.8 * sin(q.y * 2.0))); over(red, fill(abs(q.x - 2.75) - 0.22)); over(blue, fill(abs(q.x - 2.38) - 0.06)); vec2 v = vec2(q.y - 5.95, 1.35 - q.x); float pt = circ(v, 0.66); dark(0.5, soft(0.06, 0.0, pt)); over(#14204a, fill(pt)); over(#e8b23c, line(pt + 0.05, 0.035)); vec2 u = v - vec2(0.0, 0.18); float pl = circ(v - vec2(0.0, 0.62), 0.55); over(#3f8fc8, fill(max(pl, pt + 0.10))); float rk = min(leaf(vec2(v.x, 0.22 - v.y), 0.62, 0.20), tri(vec2(abs(v.x), v.y), vec2(0.06, 0.0), vec2(0.06, 0.22), vec2(0.20, 0.27))); over(white, fill(rk)); over(red, fill(circ(v - vec2(0.0, -0.10), 0.045))); over(#e8b23c, fill(tri(v, vec2(-0.06, 0.24), vec2(0.06, 0.24), vec2(0.0, 0.42)))); over(white, fill(star(v - vec2(0.33, -0.22), 0.08, 5.0, 0.45)) + fill(star(v - vec2(-0.34, -0.12), 0.06, 5.0, 0.45))); return; }
      if (body && q.y < -4.75) { // helmet: gold visor in a white shell
        float vis = max(q.y + 7.25 - 0.8 * q.x, 0.0) ; C = white; R = 0.35; float g = q.y + 7.45 - 0.55 * q.x * q.x; if (top) { over(#2a2c30, fill(g - 0.09)); foil(#e0a030, 0.10, fill(g)); } else foil(#e0a030, 0.12, fill(g + 0.3)); foil(#b9bec2, 0.30, fill(abs(q.y + 4.95) - 0.14)); dark(0.4, line(q.y + 4.95, 0.016) + line(abs(q.y + 4.95) - 0.15, 0.014)); foil(#7c8288, 0.35, fill(circ(vec2(tick(q.x, 0.24), q.y + 4.95), 0.035))); return; }
      if (body) { // soft suit, then the pack
        C *= relief(0.045 * sin(q.y * 7.0 + 1.2 * sin(q.x * 1.5))); if (belly) { over(grey, line(q.x, 0.05)); return; }
        float pack = rbox(q - vec2(0.0, 1.9), vec2(1.55, 3.55), 0.35); dark(0.35, soft(0.25, 0.0, pack)); over(#d5d6d2, fill(pack)); R = mix(R, 0.55, fill(pack)); over(grey, line(pack + 0.10, 0.014)); float seam = min(abs(q.y - 0.35), abs(q.y - 3.85)); over(grey, line(seam, 0.018) * fill(pack + 0.12)); 
        vec2 v = q - vec2(0.0, 2.1); float scr = rbox(v, vec2(0.62, 0.92), 0.10); over(#34383e, fill(scr)); for (int m = 0; m < 4; m++) { float f = float(m); vec2 u = vec2(q.x - 0.32, q.y - 1.45 - f * 0.42); foil(m == 0 ? #c8301f : m == 1 ? #e0a030 : #b9bec2, 0.35, fill(circ(u, 0.11))); over(#14161a, fill(box(rot(u, 0.6 + f), vec2(0.09, 0.016)))); over(white, line(box(vec2(q.x, u.y), vec2(0.10, 0.10)), 0.010)); }
        float tank = rbox(q - vec2(1.10, 2.1), vec2(0.30, 1.45), 0.29); foil(#c3c8cc, 0.28, fill(tank)); over(red, fill(tank) * fill(abs(q.y - 1.2) - 0.09)); over(#33383d, line(tank, 0.02)); vec3 hose = curve(q, vec2(1.05, 0.1), vec2(1.95, -2.2), vec2(0.72, -4.3)); float h = hose.x - 0.12; dark(0.4, soft(0.14, 0.0, h)); over(mix(#55606a, #a8b0b6, step(0.5, fract(hose.y * 34.0))) * (1.1 - hose.x * 3.0), fill(h)); over(red, fill(max(h - 0.03, abs(hose.y - 0.08) - 0.03))); float lat = rbox(q - vec2(0.0, -1.15), vec2(0.50, 0.24), 0.06); over(blue, fill(lat)); over(white, fill(lat) * fill(max(abs(q.y + 1.15) - 0.035, abs(p.x) - 0.36))); return; }
      float len = lead + trail; float o = wing ? q.x : q.x; // sleeves with rings of cloth, stripes and a glove
      C *= relief(0.050 * sin(root * (wing ? 7.5 : 10.0) + 0.9 * sin(q.y * 1.4))); 
      if (wing) { float jt = abs(q.x - 4.55) - 0.55; if (jt < 0.0) { C = #cfd0cb * relief(0.045 * sin(q.x * 34.0)); } over(grey, line(jt, 0.03)); over(red, fill(abs(q.x - 3.15) - 0.24)); over(red, fill(abs(q.x - 2.62) - 0.07)); foil(#b9bec2, 0.3, fill(abs(q.x - 6.05) - 0.13)); foil(blue, 0.45, fill(abs(q.x - 6.05) - 0.035)); float gl = 6.22 - q.x; if (gl < 0.0) { vec2 h = vec2(q.x, q.y); C = #d9dad5; float fg = tick(q.y + 0.05, 0.44); dark(0.35, line(fg, 0.028) * step(6.75, q.x)); vec4 k = cells(q * vec2(7.0, 7.0)); over(#5b6a78, fill(rbox(vec2(fract(q.x * 3.2) - 0.5, (fract((q.y + 0.05) / 0.44) - 0.5) * 1.4) / 3.2, vec2(0.11, 0.13), 0.05)) * step(6.8, q.x)); } }
      else { over(red, fill(abs(q.x - 2.75) - 0.12)); if (q.x > 3.25) { C = #c9cac6; float s = tick(q.y + 0.16 * abs(fract(q.x * 3.0) - 0.5), 0.26) - 0.07; over(#6d757c, fill(s)); } foil(#b9bec2, 0.3, fill(abs(q.x - 3.2) - 0.09)); }
    }`,

  // An old star map in ink and gold: the Swan flies down the back, Orion stands on the right wing and the Great Bear walks on the left.
  atlas: /* glsl */ `
    float best; void S(vec2 v, vec2 a, float m) { float d = min(star(v - a, 0.17 * m, 8.0, 0.45), circ(v - a, 0.055 * m)); best = min(best, d); }
    float L(vec2 v, vec2 a, vec2 b) { vec2 e = normalize(b - a) * 0.17; return seg(v, a + e, b - e); }
    void paint() {
      K = 0.2; R = 0.6; vec3 ink = #0c1d38, gold = #d9ad5a, cream = #efe3c4; float n = fbm(p * 1.1); C = mix(ink, #17355a, n); C = mix(C, #20405c, soft(0.45, 0.8, fbm(vec2(p.x * 0.5 + p.y * 0.35, p.y * 0.12 - p.x * 0.3) * 2.2)) * 0.7);
      best = 9.0; float ln = 9.0, grid = 9.0; vec2 v = fin ? vec2(q.y - 6.0, 1.75 - q.x) : p; 
      if (fin) { vec3 s = slice(v, 16.0); float r = length(v); float rose = min(max(abs(s.x) - 0.15 * (1.0 - s.y / (mod(s.z, 2.0) < 0.5 ? (mod(s.z, 4.0) < 0.5 ? 1.15 : 0.85) : 0.55)), 0.12 - s.y), abs(r - 0.62) - 0.012); foil(gold, 0.4, fill(rose)); over(ink, fill(max(max(abs(s.x) - 0.12 * (1.0 - s.y / 1.0), 0.12 - s.y), s.x)) * step(mod(s.z, 4.0), 0.5)); over(gold, line(r - 0.86, 0.02) + line(r - 0.93, 0.007) + fill(max(abs(r - 0.895) - 0.035, abs(slice(v, 72.0).x) - 0.006))); over(gold, line(min(min(lead, trail), min(tip - 0.1, root)) - 0.13, 0.016)); return; }
      float r = length(p - vec2(0.0, 1.2)); grid = tick(r, 1.55); vec3 s = slice(p - vec2(0.0, 1.2), 24.0); grid = min(grid, abs(s.x) + step(r, 1.0) * 9.0); over(gold, line(grid, 0.006) * 0.55); float ec = length((p - vec2(0.9, 1.6)) * vec2(1.0, 1.15)) - 5.6; over(gold, line(ec, 0.010) + line(ec - 0.16, 0.010) + fill(max(abs(ec - 0.08) - 0.08, abs(slice(p - vec2(0.9, 1.6), 90.0).x) - 0.007)));
      if (belly) { over(gold, line(hullW(q.y) - q.x - 0.15, 0.012) * (body ? 1.0 : 0.0)); return; }
      if (body || (q.x < 3.2 && wing && false)) { // the Swan
        vec2 a = vec2(0.0, 5.0), g = vec2(0.05, 2.7), z = vec2(-0.05, -1.2), l = vec2(1.45, 1.7), m = vec2(-1.45, 1.9), l2 = vec2(1.85, 0.6), m2 = vec2(-1.85, 0.9), e = vec2(-0.02, 0.7); S(v, a, 1.6); S(v, g, 1.3); S(v, z, 1.1); S(v, l, 1.0); S(v, m, 1.0); S(v, l2, 0.7); S(v, m2, 0.7); S(v, e, 0.7); ln = min(min(L(v, a, g), L(v, g, e)), min(L(v, e, z), min(L(v, g, l), min(L(v, g, m), min(L(v, l, l2), L(v, m, m2))))));
        float bird = min(curve(q, vec2(0.0, 5.4), vec2(0.9, 3.8), vec2(1.95, 0.9)).x, min(curve(q, vec2(1.95, 0.6), vec2(0.9, 1.1), vec2(0.30, 1.2)).x, curve(q, vec2(0.28, 1.2), vec2(0.10, -0.2), vec2(0.16, -1.1)).x)); bird = min(bird, curve(q, vec2(0.16, -1.1), vec2(0.18, -1.5), vec2(0.0, -1.75)).x); over(cream, line(bird, 0.013) * 0.75); for (int i = 0; i < 4; i++) { float f = float(i); over(cream, line(curve(q, vec2(0.45 + 0.35 * f, 1.35 - 0.12 * f), vec2(0.55 + 0.38 * f, 2.0 - 0.15 * f), vec2(0.62 + 0.33 * f, 3.5 - 0.6 * f)).x, 0.008) * 0.6); }
        if (q.y < -4.4) { float g2 = tick(q.y, 0.62); over(gold, line(hullW(q.y) - q.x - 0.10, 0.012)); foil(gold, 0.4, fill(q.y + 9.0)); vec2 b = q - vec2(0.42, -7.9); foil(gold, 0.4, fill(star(b, 0.20, 8.0, 0.4))); } }
      else if (wing && side > 0.0) { // Orion
        vec2 u = (v - vec2(4.75, 2.25)) ; vec2 bt = vec2(-0.80, -1.10), bl = vec2(0.62, -1.02), m1 = vec2(-0.30, 0.12), m2 = vec2(0.0, 0.0), m3 = vec2(0.30, -0.12), sa = vec2(-0.62, 1.55), ri = vec2(0.92, 1.35), hd = vec2(-0.02, -1.55), c1 = vec2(-1.35, -1.55), s1 = vec2(1.45, -0.55), s2 = vec2(1.60, 0.0), s3 = vec2(1.50, 0.55); S(u, bt, 1.5); S(u, bl, 1.1); S(u, m1, 1.0); S(u, m2, 1.0); S(u, m3, 1.0); S(u, sa, 1.1); S(u, ri, 1.7); S(u, hd, 0.7); S(u, c1, 0.7); S(u, s1, 0.7); S(u, s2, 0.8); S(u, s3, 0.7);
        ln = min(min(L(u, bt, bl), min(L(u, bt, m1), L(u, bl, m3))), min(min(L(u, m1, sa), L(u, m3, ri)), min(min(L(u, bt, hd), L(u, hd, bl)), min(L(u, bt, c1), min(L(u, bl, s2), min(L(u, s1, s2), L(u, s2, s3))))))); float fig = min(curve(u, vec2(-0.9, -1.2), vec2(-0.75, 0.0), vec2(-0.8, 1.7)).x, curve(u, vec2(0.75, -1.1), vec2(0.42, 0.0), vec2(1.1, 1.5)).x); fig = min(fig, min(abs(circ(u - vec2(-0.02, -1.42), 0.24)), curve(u, vec2(1.6, -0.9), vec2(2.05, 0.0), vec2(1.6, 0.95)).x)); fig = min(fig, curve(u, vec2(-0.42, 0.25), vec2(0.0, 0.18), vec2(0.42, 0.0)).x); over(cream, line(fig, 0.013) * 0.7); }
      else if (wing) { // the Great Bear
        vec2 u = vec2(-(v.x + 4.75), v.y - 2.55); vec2 a = vec2(0.75, -0.62), b = vec2(0.62, 0.32), c0 = vec2(-0.32, 0.30), d0 = vec2(-0.42, -0.40), e = vec2(-1.02, -0.62), f = vec2(-1.52, -0.72), g = vec2(-2.05, -0.30), h = vec2(1.55, -0.85), k = vec2(0.95, 1.25), l = vec2(-0.55, 1.35); S(u, a, 1.4); S(u, b, 1.1); S(u, c0, 1.0); S(u, d0, 0.9); S(u, e, 1.3); S(u, f, 1.1); S(u, g, 1.3); S(u, h, 0.7); S(u, k, 0.7); S(u, l, 0.7); ln = min(min(min(L(u, a, b), L(u, b, c0)), min(L(u, c0, d0), L(u, d0, a))), min(min(L(u, d0, e), L(u, e, f)), min(L(u, f, g), min(L(u, a, h), min(L(u, b, k), L(u, c0, l))))));
        float fig = min(curve(u, vec2(-2.15, -0.45), vec2(-0.6, -1.25), vec2(0.85, -0.95)).x, curve(u, vec2(0.85, -0.95), vec2(1.3, -1.35), vec2(1.95, -0.75)).x); fig = min(fig, min(curve(u, vec2(1.95, -0.75), vec2(1.5, -0.35), vec2(1.05, -0.1)).x, curve(u, vec2(1.05, -0.1), vec2(1.15, 0.7), vec2(1.15, 1.45)).x)); fig = min(fig, min(curve(u, vec2(0.72, 1.45), vec2(0.62, 0.6), vec2(-0.2, 0.55)).x, curve(u, vec2(-0.2, 0.55), vec2(-0.25, 1.1), vec2(-0.3, 1.5)).x)); fig = min(fig, min(curve(u, vec2(-0.75, 1.5), vec2(-0.8, 0.5), vec2(-1.2, 0.0)).x, curve(u, vec2(-1.2, 0.0), vec2(-1.6, -0.15), vec2(-2.15, -0.45)).x)); over(cream, line(fig, 0.013) * 0.7); }
      else { vec2 u = q - vec2(3.35, 7.9); S(u, vec2(0.0, 0.0), 1.4); S(u, vec2(0.75, 0.35), 0.8); S(u, vec2(-0.7, -0.6), 0.9); S(u, vec2(-0.55, 0.9), 0.8); ln = min(L(u, vec2(0), vec2(0.75, 0.35)), min(L(u, vec2(0), vec2(-0.7, -0.6)), L(u, vec2(0), vec2(-0.55, 0.9)))); }
      if (!body) { float e = min(min(lead, trail), min(tip + 0.03, root + 0.05)); over(gold, line(e - 0.13, 0.018) + line(e - 0.20, 0.007)); }
      over(cream, line(ln, 0.010) * 0.9); over(ink, fill(best - 0.035)); foil(#f3d38a, 0.35, fill(best)); G = 0.25 * fill(best);
    }`,

  // The nose is the head of the comet. A straight blue tail runs down the back and a wide golden one bends out over the wings.
  comet: /* glsl */ `
    void paint() {
      K = 0.2; R = 0.45; vec2 v = fin ? vec2(q.x * 0.6 + 1.7, q.y) : q; float z = v.y + 9.9; C = mix(#04060f, #0c1530, fbm3(p * 0.4)); vec2 st = (fin ? q.yx : p) * 5.0, i = floor(st); float d = length(fract(st) - 0.5 - (h2(i) - 0.5) * 0.7); float on = step(0.80, h1(i + 3.0)); C += #dfe8ff * soft(0.09, 0.02, d) * on; G = 0.6 * soft(0.09, 0.02, d) * on;
      float t = v.x / (z * 0.23 + 0.12); float fil = fbm(vec2(t * 9.0, z * 0.16)) * 0.6 + 0.6 * noise(vec2(t * 34.0, z * 0.25)); float ion = exp(-t * t * 1.25) * (0.35 + 0.95 * fil) * exp(-z * 0.055); vec3 blue = mix(#dff4ff, #2f7dff, soft(0.0, 7.0, z)); 
      float bendy = v.x - 0.022 * z * z * 1.0 - 0.15; float wd = 0.10 + z * 0.125; float u = bendy / wd; float dust = exp(-u * u * 0.9) * (0.40 + 0.85 * fbm(vec2(u * 6.0 + 3.0, z * 0.22))) * exp(-z * 0.030) * soft(0.8, 3.0, z); vec3 gold = mix(#fff0c8, #e8862e, soft(2.0, 14.0, z + 2.0 * abs(u)));
      C += gold * dust * 1.05 + blue * ion * 0.95; float head = exp(-length(vec2(v.x, z * 0.55)) * 1.5); if (!fin) C += #f2fbff * head * 1.4; G = max(G, sat(head * 1.2 + ion * 0.45 + dust * 0.35));
      vec2 g = vec2(u * 3.5, z * 0.9), k = floor(g); float sp = length((fract(g) - 0.5) * vec2(wd / 3.5, 1.0 / 0.9) - 0.0); float son = step(0.86, h1(k + 8.0)); C += #fff2cf * soft(0.035, 0.01, sp) * son * step(abs(u), 1.6); if (belly) C *= 0.75;
    }`,

  // A summer night with paper lanterns rising over a lake. The nearest hang on the back, the far ones are sparks at the wing tips.
  lantern: /* glsl */ `
    void lamp(vec2 v, float s, float tone) { // up is -y
      vec2 u = v / s; float wd = 0.36 + 0.10 * soft(0.55, -0.5, u.y); float d = max(abs(u.x) - wd + 0.20 * pow(abs(u.y) * 1.7, 5.0) * 0.4, abs(u.y) - 0.50) * s; C += #ff8a2a * 0.42 * exp(-max(d, 0.0) / s * 2.4) * (0.5 + 0.5 * tone); G = max(G, 0.35 * exp(-max(d, 0.0) / s * 3.0)); vec3 k = mix(#fff0a8, #ff8f26, soft(0.45, -0.35, u.y)); k = mix(k, #d8431a, soft(0.10, 0.48, -u.y - 0.05) * 0.8); k *= 0.92 + 0.14 * noise(u * 3.0 + tone * 9.0); k = mix(k, k * 0.62, line((abs(u.x) - 0.15) * s, 0.010 * s + 0.004)); over(k, fill(d)); G = mix(G, 0.85, fill(d)); over(#7a2410, line((u.y - 0.49) * s, 0.02 * s + 0.004) * fill(d - 0.004)); }
    void paint() {
      K = 0.2; R = 0.6; float X = fin ? q.y - 6.0 : p.x, up = fin ? q.x : body ? 8.0 - q.y : wing ? trail + 0.15 : trail; C = mix(#3a2a5c, #131a42, soft(0.6, 4.5, up)); C = mix(C, #080c24, soft(4.0, 11.0, up)); C = mix(C, #a8506a, soft(2.2, 0.8, up) * 0.55);
      vec2 st = (fin ? q.yx : p) * 5.0, i0 = floor(st); float sd = length(fract(st) - 0.5 - (h2(i0) - 0.5) * 0.7); C += #cfd8ff * soft(0.08, 0.02, sd) * step(0.82, h1(i0 + 3.0)) * soft(1.5, 3.0, up);
      float hill = 1.30 + 0.55 * fbm(vec2(X * 0.6 + 2.0, 1.0)) - 0.1; if (fin) hill *= 0.7; float lake = fin ? 0.55 : stab ? 9.0 : 0.95; if (stab) up = 0.6 + 0.12 * tip + 0.1 * lead; if (up < hill) C = mix(#1a1838, #2c2450, sat((hill - up) * 1.2)); 
      if (up < lake) { C = mix(#2a2450, #7a4668, soft(0.0, lake, up)); float rp = noise(vec2(X * 1.4, up * 16.0)); float k = noise(vec2(X * 1.8 + 3.0, 2.0)); over(#ff9a3a, soft(0.52, 0.8, rp) * soft(0.45, 0.75, k) * 0.8); G = 0.3 * soft(0.52, 0.8, rp) * soft(0.45, 0.75, k); }
      if (belly) { C = mix(#0c1030, #2a2450, fbm3(p * 0.5)); return; }
      if (fin) { lamp(vec2(q.y - 6.05, 1.75 - q.x), 1.25, 0.9); lamp(vec2(q.y - 5.45, 3.0 - q.x), 0.38, 0.5); lamp(vec2(q.y - 6.95, 2.75 - q.x), 0.42, 0.6); return; }
      for (int m = 0; m < 3; m++) { float f = float(m), g = m == 0 ? 0.80 : m == 1 ? 1.35 : 2.2; vec2 b = floor(p / g + f * 0.37); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 i = b + vec2(x, y), r = h2(i + f * 30.0); vec2 o = (i - f * 0.37 + 0.25 + 0.5 * r) * g; float far_ = abs(o.x), hgt = 0.0; float keep = far_ < 2.4 && o.y > -5.0 ? 0.0 : m == 0 ? 0.42 : m == 1 ? 0.55 : 0.0; if (h1(i + 11.0 + f) < keep && o.y < 6.0) { float sz = g * (0.26 + 0.16 * r.y) * mix(1.25, 0.55, sat(far_ / 7.0)); if (up > lake + 0.5) lamp(p - o, sz, r.x); } } }
      if (body) { lamp(vec2(p.x + 0.55, q.y - 1.3), 1.55, 0.8); lamp(vec2(p.x - 0.85, q.y - 3.3), 1.15, 0.6); lamp(vec2(p.x - 0.62, q.y + 0.95), 0.80, 0.7); lamp(vec2(p.x + 1.1, q.y - 3.9), 0.52, 0.4); lamp(vec2(p.x + 1.25, q.y + 1.0), 0.42, 0.5); lamp(vec2(p.x - 1.4, q.y - 0.9), 0.46, 0.5); lamp(vec2(p.x + 0.35, q.y + 1.75), 0.34, 0.3); }
    }`,
};
