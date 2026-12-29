// Figures out of stories: each part of the jet is a part of the figure, its armour or its ship.
export default {
  // Laced armour. The back is the breastplate, the wings are shoulder guards whose cords fade from red to white, the nose is the helmet.
  samurai: /* glsl */ `
    void lace(float u, float v, float row, vec3 cord) { // u: along a row, v: down it
      float r = v / row, f = fract(r) * row, i = floor(r); float k = (fract(u / 0.085) - 0.5) * 0.085; 
      vec3 silk = cord * (0.70 + 0.30 * h1(vec2(floor(u / 0.085), i))) * (0.75 + 0.25 * step(0.5, fract(f * 13.0 + abs(k) * 12.0))); silk *= relief(0.5 * sqrt(max(0.0, 0.0018 - k * k))); C = silk; M = 0.0; R = 0.75;
      float plate = f - row * 0.66; float j = (fract(u / 0.17) - 0.5) * 0.17; vec3 lac = #15110f * (1.0 + 0.8 * soft(0.08, 0.0, abs(j + 0.03))); lac *= relief(0.35 * sqrt(max(0.0, 0.0072 - j * j)));
      over(lac, fill(-plate)); R = mix(R, 0.25, fill(-plate)); foil(#c8922c, 0.35, line(plate - row * 0.30, 0.020)); over(cord, fill(circ(vec2(j, plate - row * 0.11), 0.022))); dark(0.35, soft(0.12, 0.0, f)); 
    }
    void paint() {
      vec3 red = #b8141c, gold = #d6a03a, black = #14100f; K = 0.25;
      if (fin) { C = #ece4d2 * (0.95 + 0.06 * noise(q * 30.0)); over(black, fill(abs(q.x - 0.42) - 0.09)); over(black, fill(abs(q.x - 0.70) - 0.05)); over(black, fill(q.x - 0.2)); over(black, fill(2.92 - q.x) );
        vec2 v = q - vec2(1.78, 6.0); float ring = abs(length(v) - 0.72) - 0.07; vec3 s3 = slice(rot(v, -PI * 0.5), 3.0); float petal = leaf(vec2(s3.x, s3.y - 0.04), 0.56, 0.42); over(red, fill(min(ring, petal))); over(#ece4d2, line(s3.x, 0.014) * fill(petal)); return; }
      if (body && q.y > -4.3) { lace(q.x, q.y + 4.4 + (top ? 0.10 * q.x : 0.0), 0.66, belly ? #22305c : red);
        if (top && q.x < 0.20) { over(black, 1.0); R = 0.25; foil(gold, 0.35, line(q.x - 0.185, 0.016)); if (q.y > -1.7) { float t = tick(q.y, 0.66); foil(gold, 0.35, fill(ngon(vec2(q.x, t), 0.10, 6.0))); } else over(black, 1.0); } return; }
      if (body) { C = black; R = 0.22; float a = atan(q.x, (q.y + 9.9) * 0.55); float rib = tick(a, 0.17); foil(gold, 0.35, fill(rib * (q.y + 9.9) * 0.5 - 0.013) * step(q.y, -4.6)); foil(gold, 0.35, fill(abs(q.y + 4.42) - 0.09));
        float horn = max(circ(q - vec2(0.0, -8.35), 0.62), -circ(q - vec2(0.0, -8.62), 0.60)); if (top) foil(#f0c050, 0.25, fill(horn)); if (top) foil(gold, 0.3, fill(circ(q - vec2(0.0, -7.85), 0.10))); foil(gold, 0.35, soft(-9.35, -9.45, q.y)); return; }
      float at = wing ? w : w * 0.9; vec3 dye = mix(red, #ef7a24, soft(0.35, 0.62, at)); dye = mix(dye, #f0dcae, soft(0.62, 0.88, at)); if (belly) dye = mix(#22305c, #c9d2d8, soft(0.4, 0.9, at));
      lace(q.y, root + 0.05, wing ? 0.80 : 0.58, dye);
      float e = min(lead - 0.17, trail - 0.10); if (e < 0.0) { C = #3a1a12; R = 0.5; M = 0.0; float z = lead < 0.17 ? lead : trail; foil(gold, 0.35, fill(abs(e + 0.02) - 0.02)); foil(gold, 0.35, fill(circ(vec2(tick(q.x, 0.42), e + 0.10), 0.030))); }
    }`,

  // Gothic plate: fluted steel fans out over the wings, overlapping hoops cover the back, the visor is the nose. A painted shield on each wing.
  knight: /* glsl */ `
    void steel(float h, float v) { C = #a9b2b8 * (0.80 + 0.28 * v + 0.10 * noise(vec2(p.x * 3.0, p.y * 40.0))); C *= relief(h); M = 0.88; R = 0.30 + 0.12 * noise(p * 2.0); }
    void trim(float d) { dark(0.35, line(d, 0.075)); foil(#cf9a34, 0.32, line(d, 0.052)); }
    void rivet(vec2 v) { float d = circ(v, 0.042); dark(0.3, soft(0.03, 0.0, d)); foil(#e6bd62, 0.3, fill(d)); }
    void paint() {
      vec3 red = #a3151d, blue = #173a86, gold = #e0ab3c; K = 0.3;
      if (fin) { // a pennon with a sun
        C = red * (0.85 + 0.2 * noise(vec2(q.x * 1.5, q.y * 1.2))); R = 0.8; vec2 v = q - vec2(1.75, 6.05); float sun = min(circ(v, 0.30), star(rot(v, 0.2), 0.74, 12.0, 0.52)); over(#f3c04a, fill(sun)); over(red, line(circ(v, 0.34), 0.022)); float b = min(min(lead, trail), min(tip - 0.1, root + 0.1)); over(#f3c04a, line(b - 0.16, 0.045)); return; }
      if (body && q.y > -1.9) { float bow = q.y + 1.9 - 0.42 * cos(q.x * 0.9) + 0.42; float k = bow / 0.98, f = fract(k); steel(0.20 * f * 0.5, f); dark(0.22, soft(0.10, 0.0, f)); trim((f - 0.90) * 0.98); rivet(vec2(tick(q.x, 0.66), (f - 0.72) * 0.98)); if (top) { dark(0.55, line(q.x, 0.03)); } return; }
      if (body) { if (q.y > -4.55) { steel(0.05 * cos(q.x * 9.0), 0.6); trim(q.y + 2.05 + 0.0 * q.x); trim(q.y + 4.42); rivet(vec2(q.x - 1.55, q.y + 3.0)); rivet(vec2(q.x - 0.95, q.y + 2.4)); }
        else { steel(0.35 * abs(q.x), 0.5); trim(q.x - 0.0); float slit = rbox(rot(q - vec2(0.42, -7.7), 0.16), vec2(0.060, 0.42), 0.05); dark(0.3, soft(0.06, 0.0, slit)); over(#050506, fill(slit)); M *= 1.0 - fill(slit); if (top) { vec2 g = vec2(q.x - 0.10 - 0.0, q.y); vec2 v = vec2((fract(q.x / 0.11) - 0.5) * 0.11, (fract(q.y / 0.13) - 0.5) * 0.13); float on = step(-9.1, q.y) * step(q.y, -8.45) * step(0.08, q.x); over(#060607, fill(circ(v, 0.028)) * on); } } return; }
      // flutes run from the root and open toward the rear edge
      vec2 hub = wing ? vec2(1.0, -3.4) : vec2(1.2, 4.6); vec2 v = q - hub; float a = atan(v.x, v.y), n = wing ? 26.0 : 22.0, f = fract(a * n / PI) - 0.5; steel(0.055 * length(v) * 0.35 * (0.25 - f * f) * 4.0, 0.55); dark(0.45, soft(0.40, 0.5, abs(f)) * 0.7);
      float e = min(lead, min(trail, tip + 0.02)); if (e < 0.20) steel(0.0, 0.8); trim(e - 0.20); rivet(vec2(tick(q.x, 0.55), e - 0.09));
      if (wing) { float seam = root - 0.02; trim(length(q - vec2(1.2, 1.2)) - 2.15); vec2 u = q - vec2(4.55, 2.55); float sh = max(max(abs(u.x) - 0.82, -u.y - 0.95), max(length(u - vec2(-0.95, -0.25)) - 1.77, length(u - vec2(0.95, -0.25)) - 1.77)); dark(0.25, soft(0.22, 0.0, sh)); 
        vec2 z = vec2(p.x - side * 4.55, u.y); vec3 k = z.x * (z.y + 0.05) > 0.0 ? red : blue; float cross_ = min(box(u - vec2(sign(u.x) * 0.40, (u.y + 0.05 > 0.0 ? 0.38 : -0.50)), vec2(0.05, 0.22)), box(u - vec2(sign(u.x) * 0.40, (u.y + 0.05 > 0.0 ? 0.33 : -0.55)), vec2(0.18, 0.05))); if (fill(sh) > 0.0) { over(k * (0.9 + 0.2 * noise(q * 3.0)), fill(sh)); M *= 1.0 - fill(sh); R = mix(R, 0.55, fill(sh)); } over(gold, fill(sh + 0.02) * fill(min(abs(u.x), abs(u.y + 0.05)) - 0.055)); over(gold, fill(sh) * fill(cross_)); trim(sh); }
    }`,

  // A striped headcloth over the back, falcon wings inlaid with stone and gold, and a winged sun behind the cockpit.
  pharaoh: /* glsl */ `
    void gold(float a) { foil(#e2ac3e * (0.88 + 0.2 * noise(p * 5.0)), 0.30, a); }
    void inlay(vec3 f, vec3 k, float wide) { float in_ = fill(-f.x), rim = min(f.x, (1.0 - abs(f.y)) * wide * 0.5); dark(0.4, soft(-0.14, 0.0, f.x) * (1.0 - in_)); if (in_ > 0.0) { C = mix(C, k * (0.75 + 0.5 * noise(q * 7.0 + f.z)), in_); M = 0.0; R = 0.25; gold(in_ * fill(rim - 0.030)); gold(in_ * line(f.y * wide * 0.5, 0.010) * step(0.12, f.x)); } }
    void paint() {
      vec3 lapis = #14307e, teal = #1c9a94, red = #a92a1c, sand = #d9b36a; K = 0.25;
      if (fin) { C = #0f1c3e; R = 0.4; gold(line(min(min(lead, trail), min(tip - 0.1, root)) - 0.13, 0.04)); vec2 v = vec2(q.y - 5.95, 1.85 - q.x); // an ankh
        float loop_ = abs(ell(v - vec2(0.0, -0.52), vec2(0.30, 0.44))) - 0.075; float an = min(loop_, min(box(v - vec2(0, 0.52), vec2(0.08 + 0.05 * v.y, 0.56)), box(v - vec2(0, 0.06), vec2(0.50, 0.07 + 0.08 * abs(v.x))))); gold(fill(an)); return; }
      if (body) {
        float k = q.y + 0.30 * q.x * q.x * 0.5 - 0.1 * q.x; float f = fract(k / 0.52); C = lapis; R = 0.35; gold(step(0.5, f)); dark(0.45, soft(0.06, 0.0, abs(f - 0.5)) + soft(0.94, 1.0, f)); C *= relief(0.05 * sin(f * 2.0 * PI * 2.0) * 0.5);
        if (belly) { if (q.x < 0.75) { C = sand * (0.85 + 0.2 * fbm(q * 3.0)); M = 0.0; R = 0.8; float g = tick(q.y, 0.9); dark(0.5, line(q.x - 0.72, 0.03)); dark(0.5, line(g, 0.018)); vec2 c2 = vec2(q.x - 0.36, (fract(q.y / 0.9) - 0.5) * 0.9); float id = floor(h1(floor(q.y / 0.9)) * 4.0); float d = id < 1.0 ? abs(ell(c2, vec2(0.22, 0.10))) - 0.025 : id < 2.0 ? tick(c2.y + 0.05 * abs(fract(c2.x * 6.0) - 0.5) * 2.0, 0.18) - 0.022 + 9.0 * step(0.27, abs(c2.x)) : id < 3.0 ? min(circ(c2 - vec2(0, -0.1), 0.10), box(c2 - vec2(0, 0.12), vec2(0.2, 0.03))) : min(abs(circ(c2, 0.17)) - 0.02, circ(c2, 0.05)); dark(0.45, fill(d)); } return; }
        if (q.y < -4.6) { gold(1.0); dark(0.35, line(q.y + 4.66, 0.03)); vec2 e = rot(q - vec2(0.36, -7.95), 0.10); float o = ell(e, vec2(0.115, 0.25)); vec3 kohl = #101a3a; float brow = curve(q, vec2(0.24, -8.45), vec2(0.62, -8.2), vec2(0.60, -7.3)).x - 0.030; float tail = min(curve(q, vec2(0.36, -7.72), vec2(0.40, -7.4), vec2(0.48, -7.05)).x - 0.032, curve(q, vec2(0.30, -7.76), vec2(0.16, -7.5), vec2(0.22, -7.32)).x - 0.022); float m = min(min(abs(o) - 0.030, brow), tail); over(#f4ecd8, fill(o)); over(kohl, fill(circ(e, 0.085))); over(kohl, fill(m)); M *= 1.0 - fill(min(m, o)); }
        // the winged sun
        float d = circ(q - vec2(0.0, 0.6), 0.62); for (int i = 2; i >= 0; i--) { float k2 = float(i); float ln = 1.95 - 0.38 * (2.0 - k2) * 0.0 - 0.45 * k2 * 0.0, yy = q.y - 0.45 - k2 * 0.26 + 0.10 * q.x; float bar = max(abs(yy) - 0.16, max(q.x - (1.98 - k2 * 0.22), 0.5 - q.x)); float cell = tick(q.x, 0.20); if (fill(bar) > 0.0) { C = mix(C, i == 0 ? red : i == 1 ? teal : lapis * 1.3, fill(bar)); M *= 1.0 - fill(bar); } gold(max(line(bar, 0.022), fill(bar) * fill(cell - 0.012))); }
        dark(0.4, soft(0.14, 0.0, d)); over(red * 1.2, fill(d)); M *= 1.0 - fill(d); R = mix(R, 0.2, fill(d)); gold(line(d, 0.055)); return; }
      C = lapis * 0.5; float t = wing ? te(q.x) : q.y + trail * 1.15, ch = wing ? t - le(q.x) : 3.4 * (1.0 - 0.55 * w);
      inlay(feathers(q.x - (t - q.y) * 0.08, q.y, t + 0.10, 0.50, 0.45), belly ? lapis : mix(lapis, #0c1c52, w), 0.50);
      inlay(feathers(q.x + 0.2, q.y, t - ch * 0.36, 0.42, 0.6), teal, 0.42); inlay(feathers(q.x + 0.1, q.y, t - ch * 0.54, 0.36, 0.7), red, 0.36); inlay(feathers(q.x, q.y, t - ch * 0.68, 0.30, 0.8), lapis * 1.4, 0.30); inlay(feathers(q.x + 0.07, q.y, t - ch * 0.80, 0.26, 0.8), teal, 0.26);
      gold(fill(lead - 0.24)); dark(0.4, line(lead - 0.25, 0.022)); over(red, fill(circ(vec2(tick(q.x, 0.55), lead - 0.12), 0.055))); 
    }`,

  // Clinker planks along the hull, shields hung along the wing roots, a striped sail on each wing and a carved head at the bow.
  longship: /* glsl */ `
    vec3 wood(vec2 v, float seed) { float g = fbm(vec2(v.x * 9.0 + seed * 7.0, v.y * 0.7 + seed)); vec3 k = mix(#4a2c17, #8a5a2e, g); return k * (0.86 + 0.24 * h1(seed)) * (0.92 + 0.12 * step(0.5, fract(v.x * 40.0 + g * 8.0))); }
    void paint() {
      vec3 red = #a8201a, cloth = #e8dcc0, gold = #d19a34; K = 0.2; R = 0.75;
      if (fin) { // a raven banner
        C = red * (0.86 + 0.2 * noise(vec2(q.x, q.y * 1.7))) * (0.95 + 0.07 * step(0.5, fract(q.y * 40.0))); float dir = finOut ? 1.0 : -1.0; vec2 v = vec2((q.y - 6.0), 1.75 - q.x); float bird = min(ell(rot(v, 0.25), vec2(0.62, 0.22)), circ(v - vec2(-0.66, -0.26), 0.17)); bird = min(bird, tri(v, vec2(-0.78, -0.36), vec2(-1.08, -0.16), vec2(-0.74, -0.16))); bird = min(bird, tri(v, vec2(-0.35, -0.12), vec2(0.35, 0.0), vec2(0.42, -1.05))); bird = min(bird, tri(v, vec2(0.45, 0.08), vec2(1.15, 0.42), vec2(0.95, 0.02))); float cut = tick(v.x * 0.9 + v.y * 0.35, 0.19) - 0.012; over(#14100e, fill(bird)); over(red, fill(cut) * fill(tri(v, vec2(0.0, -0.25), vec2(0.40, -0.25), vec2(0.42, -1.05)))); over(cloth, fill(circ(v - vec2(-0.70, -0.30), 0.030))); over(gold, line(min(min(lead, trail), min(tip, root)) - 0.14, 0.03)); float fr = tick(q.x, 0.24); return; }
      if (body) { // strakes follow the sides of the hull
        float u = q.x / hullW(q.y) * 2.05; float n = u / 0.36, i = floor(n), f = fract(n); C = wood(vec2(q.x, q.y + i * 3.1), i + floor((q.y + i * 1.7) / 3.4)); C *= relief(0.030 * f); dark(0.22, soft(0.10, 0.0, f)); dark(1.35, soft(0.92, 1.0, f) * 0.6); dark(0.3, line((fract((q.y + i * 1.7) / 3.4) - 0.0) * 3.4, 0.014)); float nail = circ(vec2((f - 0.16) * 0.36, tick(q.y + i * 0.1, 0.34)), 0.017); over(#1a1512, fill(nail));
        if (belly) { dark(0.55, 1.0); return; }
        if (q.y < -7.3) { float sp = length(q - vec2(0.30, -7.75)); float swirl = abs(fract(sp * 7.0 - atan(q.x - 0.30, q.y + 7.75) / (2.0 * PI)) - 0.5) / 7.0; dark(0.25, fill(swirl - 0.018) * step(sp, 0.42)); over(gold, fill(circ(q - vec2(0.30, -7.75), 0.055))); float jaw = hullW(q.y) - q.x; if (q.y > -9.4 && q.y < -8.25) { over(#2a0f0c, fill(jaw - 0.13)); float k = (fract(q.y / 0.17) - 0.5) * 0.17; over(cloth, fill(max(abs(k) - 0.07 * (1.0 - jaw / 0.13), jaw - 0.12))); } over(red, line(jaw - 0.16, 0.022) * step(q.y, -8.2)); }
        if (q.y > 6.5) over(gold, line(q.x - 0.19, 0.02)); return; }
      if (stab) { // sea, cut by the oars
        C = mix(#123c4a, #2a7480, fbm3(p * 1.2)); float f = pow(ridge(vec2(p.x * 0.8, p.y * 1.6)), 3.0); over(#dfe9e4, soft(0.25, 0.5, f)); for (int i = 0; i < 3; i++) { float k = float(i); vec2 a = vec2(2.0, 6.3 + k * 0.85), b = vec2(3.2 + k * 0.1, 7.7 + k * 0.75); float oar = min(seg(q, a, b) - 0.035, ell(rot(q - b, -0.7), vec2(0.10, 0.34))); dark(0.4, soft(0.12, 0.0, oar)); over(#a87442, fill(oar)); } return; }
      // the sail: broad stripes, seams and wind in the cloth
      float f = floor((root + 0.25) / 0.86); C = mod(f, 2.0) < 1.0 ? cloth : red; if (belly) C *= 0.72; float fold = sin(q.x * 2.4 + 0.9 * sin(q.y * 0.55) ) * 0.10 + 0.05 * sin(q.y * 1.7 + q.x); C *= relief(fold); C *= 0.95 + 0.06 * step(0.5, fract(q.x * 38.0)) + 0.08 * noise(q * 2.2); dark(0.55, line(tick(q.y - 0.3, 1.45), 0.014)); dark(0.4, fill(max(tick(q.x, 0.11) - 0.012, abs(tick(q.y - 0.3, 1.45) - 0.06) - 0.02)));
      float e = min(lead, trail) - 0.09; over(#6b4a26 * (0.7 + 0.6 * step(0.5, fract((q.x + q.y) * 7.0))), fill(abs(e) - 0.055)); 
      if (top) { float k = (q.y + 1.15) / 1.06, i = floor(k); vec2 v = vec2(q.x - 2.42 - 0.06 * mod(i, 2.0), (fract(k) - 0.5) * 1.06); float d = circ(v, 0.60); if (i >= 0.0 && i < 6.0) { dark(0.3, soft(0.20, 0.0, d)); vec3 a = mod(i, 3.0) < 1.0 ? #1f4e6e : mod(i, 3.0) < 2.0 ? #d6a232 : #2a2320, b = mod(i, 3.0) < 1.0 ? cloth : mod(i, 3.0) < 2.0 ? red : cloth; vec3 s = slice(v, mod(i, 2.0) < 1.0 ? 8.0 : 4.0); vec3 face = mod(s.z, 2.0) < 1.0 ? a : b; face *= 0.8 + 0.3 * fbm(vec2(v.x * 9.0, v.y * 1.5)); over(face, fill(d)); over(#51402c, fill(d) * fill(-d - 0.07)); foil(#8d9294, 0.4, fill(circ(v, 0.17))); dark(0.4, line(circ(v, 0.18), 0.018)); } }
    }`,

  // One long dragon flies through the whole jet: its tail starts at the right wing tip and its head comes out behind the cockpit.
  dragon: /* glsl */ `
    vec3 bend(vec2 v) { // x: distance, y: how far along 0 to 4, z: which side
      vec3 best = vec3(9.0); vec3 k = curve(v, vec2(7.4, 3.5), vec2(4.2, -0.6), vec2(1.7, 3.1)); best = k; k = curve(v, vec2(1.7, 3.1), vec2(-0.3, 6.1), vec2(-3.0, 4.2)); if (k.x < best.x) best = k + vec3(0, 1, 0); k = curve(v, vec2(-3.0, 4.2), vec2(-6.9, 1.9), vec2(-3.9, 0.7)); if (k.x < best.x) best = k + vec3(0, 2, 0); k = curve(v, vec2(-3.9, 0.7), vec2(-1.7, 0.0), vec2(-0.1, -1.5)); if (k.x < best.x) best = k + vec3(0, 3, 0); return best; }
    void paint() {
      vec3 red = #8e1016, dkred = #4a070d, gold = #e2ae44; K = 0.2; R = 0.35; C = mix(dkred, red, fbm3(p * 0.5 + 3.0));
      // clouds: curls of thin gold line
      vec2 g = (fin ? q.yx : p) * vec2(0.42, 0.62); vec2 i = floor(g); float cl = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 j = i + vec2(x, y), o = h2(j); if (o.x > (fin ? 0.25 : 0.38)) { vec2 v = (g - j - 0.2 - 0.6 * h2(j + 5.0)) / vec2(0.42, 0.62); float r = 0.34 + 0.30 * o.y; for (int m = 0; m < 3; m++) { float f = float(m); vec2 u = v - vec2((f - 1.0) * r * 1.15, f == 1.0 ? -0.16 : 0.05); float a = atan(u.x, u.y) / (2.0 * PI), d = length(u), rr = f == 1.0 ? r * 1.1 : r * 0.8; float s = abs(fract(d / rr * 2.5 + a * (h1(j + 2.0) > 0.5 ? 1.0 : -1.0)) - 0.5) * rr / 2.5; if (d < rr) cl = min(cl, s - 0.004); } } }
      foil(gold * 0.8, 0.4, line(cl, 0.018) * 0.85); if (body && q.y < -7.6) foil(gold, 0.35, fill(tick(q.y + 0.4 * q.x, 0.42) - 0.05)); 
      float e = min(lead, trail); if (!body) foil(gold, 0.35, fill(abs(e - 0.13) - 0.035)); if (fin || belly) { if (fin) { vec2 v = vec2(q.y - 6.05, 1.8 - q.x); float pearl = circ(v, 0.44); over(#f4ead2, fill(pearl)); over(red, line(pearl + 0.10, 0.02)); vec3 s = slice(v, 9.0); float fl = abs(s.x) - 0.12 * soft(0.95, 0.45, s.y); foil(gold, 0.3, fill(max(fl, 0.48 - s.y))); } return; }
      vec2 pp = p; vec3 k = bend(pp); float t = k.y / 4.0, wd = 0.60 * soft(0.0, 0.55, t + 0.06) * (1.0 - 0.12 * soft(0.9, 1.0, t)) + 0.03, d = k.x - wd; float len = t * 21.0, z = k.z / wd;
      // back fin, legs, then the body with scales and belly plates
      float fr = -k.z - wd - 0.24 * (0.45 + 0.55 * abs(fract(len * 1.9) * 2.0 - 1.0)) * soft(0.0, 0.2, t); fr = max(fr, k.z); dark(0.35, soft(0.30, 0.0, d)); over(#e4572a, fill(max(fr, k.x - wd - 0.30))); 
      for (int m = 0; m < 4; m++) { vec2 at = m == 0 ? vec2(3.1, 2.3) : m == 1 ? vec2(-0.6, 5.3) : m == 2 ? vec2(-5.1, 2.3) : vec2(-2.5, 0.5); float an = m == 0 ? 0.6 : m == 1 ? 0.2 : m == 2 ? -1.9 : -2.9; vec2 u = rot(pp - at, an); float leg = seg(u, vec2(0), vec2(0.0, 0.95)) - 0.15; for (int f = 0; f < 4; f++) { vec2 b = vec2(0.0, 0.95) + rot(vec2(0, 0.46), (float(f) - 1.5) * 0.62); float cw = seg(u, vec2(0, 0.95), b) - 0.055; leg = min(leg, cw); } dark(0.4, soft(0.10, 0.0, leg)); foil(gold, 0.35, fill(leg)); }
      vec4 sc = scales(vec2(k.z, -len * 0.92), 0.25); vec3 skin = mix(#1c6a52, #e0b04a, soft(0.30, 0.0, 1.0 - sc.x) * 0.0 + 0.45 * sc.w) * (0.42 + 0.72 * sc.x); float plate = fract(len * 2.6); skin = mix(skin, mix(#f3dc9c, #c98a34, plate), soft(0.42, 0.48, z)); C = mix(C, skin, fill(d)); M = mix(M, 0.45, fill(d)); over(#200608, line(d, 0.024)); foil(gold, 0.3, line(d + 0.05, 0.014));
      // the head, in its own frame: forward is -y
      vec2 u = rot(pp - vec2(0.15, -1.75), 0.75); for (int m = 0; m < 5; m++) { float f = float(m) - 2.0; float mane = curve(u, vec2(f * 0.16, 0.3), vec2(f * 0.42, 0.9), vec2(f * 0.36 + 0.2, 1.5 - abs(f) * 0.12)).x - 0.12 * (1.0 - soft(0.3, 1.5, u.y)); dark(0.5, soft(0.08, 0.0, mane)); over(#e4572a, fill(mane)); over(#f3a53a, fill(mane + 0.05)); }
      vec2 a = vec2(abs(u.x), u.y); float horn = curve(a, vec2(0.18, 0.1), vec2(0.42, 0.7), vec2(0.62, 1.25)).x - 0.065 * soft(1.3, 0.2, a.y); foil(#f3d68a, 0.4, fill(horn)); over(#200608, line(horn, 0.014)); float head = smin(ell(a - vec2(0, -0.05), vec2(0.46, 0.52)), ell(a - vec2(0, -0.78), vec2(0.27, 0.46)), 0.35); head = smin(head, circ(a - vec2(0.14, -1.10), 0.14), 0.12); dark(0.35, soft(0.2, 0.0, head)); over(mix(#1c6a52, #58a06a, soft(0.0, -0.25, head)), fill(head)); over(#200608, line(head, 0.024)); over(#f3d68a, fill(ell(rot(a - vec2(0.24, -0.20), 0.4), vec2(0.13, 0.10)))); over(#200608, fill(circ(a - vec2(0.24, -0.23), 0.05))); over(#e4572a, fill(ell(rot(a - vec2(0.24, -0.02), -0.5), vec2(0.20, 0.06)))); over(#200608, fill(circ(a - vec2(0.12, -1.10), 0.04)));
      float wh = curve(a, vec2(0.24, -1.0), vec2(1.0, -1.2), vec2(1.25, -0.2)).x; foil(gold, 0.3, line(wh, 0.028));
    }`,

  // Feathers that burn. The body is an ember and every row gets hotter toward the edges, where it glows.
  phoenix: /* glsl */ `
    vec3 heat(float t) { vec3 k = mix(#2a0508, #8e0f0c, soft(0.0, 0.3, t)); k = mix(k, #e4460c, soft(0.25, 0.55, t)); k = mix(k, #ffa51e, soft(0.5, 0.8, t)); return mix(k, #fff0a8, soft(0.8, 1.0, t)); }
    void lay(float a, float s, float end, float wide, float t0, float t1, float len) { // pointed, flickering tips
      float i = floor(a / wide), u = (a / wide - i) * 2.0 - 1.0; float r = h1(vec2(i, wide * 77.0)); u += 0.35 * sin(s * 3.2 + r * 6.0) * soft(end - len * 0.7, end, s); float d = end + (r - 0.5) * wide * 1.6 - pow(abs(u), 1.35) * wide * 1.9 - s; float in_ = fill(-d); float t = mix(t1, t0, sat(d / len)); vec3 k = heat(t - 0.22 * soft(0.55, 1.0, abs(u)) + 0.18 * soft(0.12, 0.0, d)); k = mix(k, k * 0.45, line(u * wide * 0.5, 0.012)); k *= 0.88 + 0.2 * step(0.5, fract((s + abs(u) * wide) * 10.0)); dark(0.35, soft(-0.26, 0.0, d) * (1.0 - in_)); C = mix(C, k, in_); G = mix(G * (1.0 - in_), soft(0.72, 1.05, t + 0.18 * soft(0.12, 0.0, d)), in_); }
    void paint() {
      K = 0.2; R = 0.5; float n = fbm(p * 1.8); C = heat(0.15 + 0.2 * n); 
      if (fin) { for (int i = 0; i < 4; i++) { float k = float(i); lay(q.y - q.x * 0.5, q.x, 3.75 - k * 0.85, 0.52, 0.10 + 0.08 * (3.0 - k), 1.0 - 0.10 * k, 1.5); } return; }
      if (body) {
        if (q.y > -4.6) { for (int i = 0; i < 9; i++) { float k = float(i), end = 8.3 - k * 1.28; if (q.y < end + 1.0) lay(q.x + mod(k, 2.0) * 0.21, q.y, end, 0.42, 0.02, 0.78 - 0.065 * k, 1.1); } }
        else { vec4 z = scales(q, 0.20); C = heat(0.30 + 0.35 * z.x + 0.2 * z.w); if (top) { foil(#f2b43c, 0.3, soft(-8.75, -8.85, q.y + 0.6 * q.x * q.x)); vec2 e = q - vec2(0.36, -7.95); over(#2a0508, fill(ell(rot(e, 0.2), vec2(0.13, 0.24)))); over(#fff0a8, fill(circ(e, 0.085))); G = max(G, fill(circ(e, 0.085))); over(#2a0508, fill(circ(e, 0.035))); float crest = curve(q, vec2(0.12, -8.3), vec2(0.30, -7.6), vec2(0.62, -6.0)).x - 0.07 * soft(-6.0, -7.0, q.y); over(heat(0.85), fill(crest)); } }
        if (belly) { C *= 0.8; } return; }
      float t = wing ? te(q.x) : q.y + trail * 1.2, ch = wing ? t - le(q.x) : 3.4 * (1.0 - 0.5 * w); float sl = (t - q.y) * 0.10;
      lay(q.x - sl, q.y, t + 0.55, 0.50, 0.15, 1.05, 1.7); lay(q.x + 0.2 - sl, q.y, t - ch * 0.30, 0.44, 0.08, 0.86, 1.2); lay(q.x + 0.1, q.y, t - ch * 0.50, 0.38, 0.04, 0.68, 0.95); lay(q.x, q.y, t - ch * 0.66, 0.32, 0.02, 0.52, 0.8); lay(q.x + 0.1, q.y, t - ch * 0.80, 0.26, 0.0, 0.40, 0.6);
      if (belly) C *= 0.8;
    }`,

  // An X-ray of a winged animal the size of the jet: skull in the nose, ribs in the back, hands in the wings.
  skeleton: /* glsl */ `
    float bone(vec2 a, vec2 b, float r) { vec2 v = q; float t = segT(v, a, b), d = seg(v, a, b); vec2 n = normalize(b - a); n = vec2(-n.y, n.x) * r * 0.55; float e = d - r * (0.62 + 0.25 * pow(abs(t * 2.0 - 1.0), 3.0)); return min(e, min(min(circ(v - a - n, r * 0.85), circ(v - a + n, r * 0.85)), min(circ(v - b - n, r * 0.8), circ(v - b + n, r * 0.8)))); }
    void paint() {
      K = 0.55; R = 0.45; vec3 ink = #050b14, flesh = #12324a, ivory = #dff0ee; float d = 9.0; float n = fbm3(p * 1.6);
      if (fin) { for (int i = 0; i < 5; i++) { float k = float(i); vec2 a = vec2(0.1, 5.0 + k * 0.62), b = vec2(1.1, 5.35 + k * 0.52), e = vec2(2.1, 5.85 + k * 0.42), f = vec2(2.95, 6.35 + k * 0.30); d = min(d, min(bone(a, b, 0.085), min(bone(b, e, 0.070), bone(e, f, 0.055)))); } }
      else if (body) {
        // spine
        if (q.y > -4.6) { float g = 0.44, i = floor(q.y / g), f = (fract(q.y / g) - 0.5) * g; float sp = min(rbox(vec2(q.x, f), vec2(0.13, 0.15), 0.07), ell(vec2(q.x - 0.22, f + 0.02), vec2(0.17, 0.055))); if (q.y > 6.3) sp = rbox(vec2(q.x, f), vec2(0.09, 0.16), 0.05); d = sp; }
        for (int i = 0; i < 9; i++) { float k = float(i), s0 = -3.1 + k * 0.72, r = 1.85 - 0.10 * abs(k - 3.0) - (k > 6.0 ? 0.35 * (k - 6.0) : 0.0); vec3 rb = belly ? curve(q, vec2(0.22, s0 + 1.0), vec2(r * 0.8, s0 + 1.35), vec2(r, s0 + 0.55)) : curve(q, vec2(0.18, s0), vec2(r * 1.05, s0 - 0.15), vec2(r, s0 + 0.95)); d = min(d, rb.x - 0.085 * (1.0 - 0.45 * rb.y)); }
        if (belly) d = min(d, rbox(q - vec2(0, 0.0), vec2(0.17, 3.0), 0.1)); else { { float hip = min(curve(q, vec2(0.18, 5.15), vec2(0.55, 3.55), vec2(1.45, 3.85)).x - 0.17, curve(q, vec2(1.42, 3.9), vec2(1.55, 4.7), vec2(0.95, 5.25)).x - 0.12); hip = min(hip, curve(q, vec2(0.95, 5.25), vec2(0.95, 5.95), vec2(0.14, 6.0)).x - 0.10); d = min(d, min(hip, circ(q - vec2(1.38, 5.2), 0.20))); } d = min(d, max(tri(q, vec2(0.62, -3.6), vec2(1.95, -2.9), vec2(1.25, -0.6)), -tri(q, vec2(0.95, -3.1), vec2(1.55, -2.8), vec2(1.2, -1.6))) - 0.06); }
        // skull
        if (q.y < -4.6) { float sk = top ? hullW(q.y) * 0.86 - q.x : hullW(q.y) * 0.7 - q.x; float skull = max(-sk, max(q.y + 7.0, -9.62 - q.y)); vec2 e = rot(q - vec2(0.31, -7.75), 0.18); skull = max(skull, -ell(e, vec2(0.15, 0.25))); skull = max(skull, -ell(q - vec2(0.09, -8.85), vec2(0.045, 0.20))); skull = max(skull, -(tick(q.y, 0.10) - 0.010 + 9.0 * step(0.16, sk) + 9.0 * step(-8.35, q.y))); d = min(d, skull); float g = 0.40, f = (fract(q.y / g) - 0.5) * g; if (q.y > -6.9) d = min(d, rbox(vec2(q.x, f), vec2(0.14, 0.14), 0.06)); }
      }
      else if (wing) { vec2 el = vec2(3.75, 0.30), wr = vec2(5.15, 1.95); d = bone(vec2(1.75, -2.1), el, 0.22); d = min(d, bone(el + vec2(0.0, 0.05), wr, 0.14)); d = min(d, bone(el + vec2(-0.30, 0.18), wr + vec2(-0.28, 0.12), 0.11)); d = min(d, min(circ(q - wr - vec2(0.10, 0.10), 0.13), circ(q - wr - vec2(-0.14, 0.24), 0.12)));
        for (int i = 0; i < 5; i++) { float k = float(i); vec2 e = i == 0 ? vec2(7.55, 3.55) : i == 1 ? vec2(7.0, 4.25) : i == 2 ? vec2(6.0, 4.55) : i == 3 ? vec2(4.75, 4.75) : vec2(3.5, 4.3); vec2 a = wr + vec2(0.10 - 0.09 * k, 0.24 + 0.04 * k); vec2 m1 = mix(a, e, 0.36), m2 = mix(a, e, 0.70); d = min(d, min(bone(a, m1, 0.10), min(bone(m1, m2, 0.085), bone(m2, e, 0.065)))); } }
      else { d = bone(vec2(1.7, 5.9), vec2(3.0, 7.1), 0.17); d = min(d, bone(vec2(3.05, 7.2), vec2(3.35, 8.7), 0.12)); for (int i = 0; i < 4; i++) { float k = float(i); d = min(d, bone(vec2(3.2 + 0.12 * k, 8.85), vec2(2.7 + 0.52 * k, 9.5 - 0.08 * k * k), 0.05)); } }
      float edge = body ? hullW(q.y) - q.x : min(lead, trail); C = mix(ink, flesh, 0.35 + 0.35 * n + 0.5 * soft(0.45, 0.0, edge)); C += #3f8ea6 * 0.32 * soft(0.55, 0.0, d);
      over(ivory * (0.66 + 0.34 * soft(0.0, -0.11, d)) * (0.86 + 0.2 * noise(q * 8.0)), fill(d)); G = 0.35 * fill(d);
    }`,

  // Two cards in one jet: the right half is day and carries the sun, the left half is night and carries the moon.
  tarot: /* glsl */ `
    void paint() {
      bool day = side > 0.0; vec3 cream = #efe0bd, night = #11183a, gold = #d9a441, ink = #2a1a14; K = 0.2; R = 0.6; vec3 bg = day ? cream : night, ln = day ? ink : gold; float lm = day ? 0.0 : 1.0;
      C = bg * (0.93 + 0.12 * fbm3(p * 2.2)); float d = 9.0, g = 9.0; // d: lines, g: gold shapes
      if (fin) { vec2 v = vec2(q.y - 5.95, 1.8 - q.x); if (day) { vec3 s = slice(v, 8.0); g = min(circ(v, 0.26), max(abs(s.x) - 0.13 * (0.85 - s.y), 0.33 - s.y)); g = max(g, s.y - 0.85); } else { g = max(circ(v, 0.55), -circ(v - vec2(0.24, -0.08), 0.46)); g = min(g, star(v - vec2(0.36, 0.0), 0.20, 5.0, 0.45)); } d = abs(min(min(lead, trail), min(tip - 0.1, root)) - 0.17) - 0.02; d = min(d, abs(min(min(lead, trail), min(tip - 0.1, root)) - 0.25) - 0.008); }
      else if (wing) {
        vec2 v = q - vec2(4.55, 2.35); float e = min(min(lead, trail), min(tip + 0.1, root + 0.1)); d = min(abs(e - 0.24) - 0.022, abs(e - 0.34) - 0.009); float in_ = e - 0.42; vec2 z = vec2(p.x - side * 4.55, v.y);
        if (day) { vec3 s = slice(v, 16.0); float r = s.y; bool wavy = mod(s.z, 2.0) > 0.5; float x = s.x + (wavy ? 0.10 * sin(r * 6.0) * soft(0.9, 1.6, r) : 0.0); float ray = max(abs(x) - (wavy ? 0.13 : 0.17) * sat((2.35 - r) / 1.35), 1.02 - r); g = min(circ(v, 0.88), ray); d = min(d, abs(circ(v, 0.94)) - 0.016); d = min(d, max(abs(s.x) - 0.007, abs(r - 1.7) - 0.45)); }
        else { g = max(circ(v, 1.35), -circ(z - vec2(-0.62, -0.10), 1.12)); g = min(g, 9.0); for (int i = 0; i < 7; i++) { float k = float(i); vec2 o = vec2(1.4, 0.0) + (h2(vec2(k, 4.0)) - 0.5) * vec2(5.0, 4.6); g = min(g, star(z - o * vec2(-1.0, 1.0) * 1.0, 0.12 + 0.12 * h1(k + 20.0), 4.0, 0.32)); } vec3 s = slice(z, 40.0); d = min(d, max(abs(s.x) - 0.008, abs(s.y - 1.75) - 0.16)); }
        g = max(g, -in_);
        // the face
        vec2 f = day ? z : z - vec2(0.66, -0.05); f.x = day ? f.x : f.x; float fx = abs(f.x); float face = min(min(curve(vec2(fx, f.y), vec2(0.14, -0.20), vec2(0.30, -0.36), vec2(0.48, -0.18)).x - 0.022, curve(vec2(fx, f.y), vec2(0.14, -0.10), vec2(0.30, 0.0), vec2(0.46, -0.12)).x - 0.016), circ(vec2(fx, f.y) - vec2(0.30, -0.13), 0.055)); face = min(face, min(curve(f, vec2(0.0, -0.25), vec2(0.02, 0.10), vec2(0.10, 0.18)).x - 0.016, curve(vec2(fx, f.y), vec2(0.0, 0.42), vec2(0.14, 0.36), vec2(0.26, 0.40)).x - 0.020)); face = min(face, curve(vec2(fx, f.y), vec2(0.0, 0.50), vec2(0.08, 0.52), vec2(0.13, 0.48)).x - 0.014); if (!day) { face = min(min(curve(z, vec2(0.62, -0.38), vec2(0.86, -0.46), vec2(1.08, -0.32)).x - 0.022, curve(z, vec2(0.68, -0.24), vec2(0.86, -0.14), vec2(1.05, -0.24)).x - 0.020), min(curve(z, vec2(0.52, 0.30), vec2(0.72, 0.42), vec2(0.88, 0.32)).x - 0.02, curve(z, vec2(0.52, -0.25), vec2(0.40, 0.05), vec2(0.55, 0.12)).x - 0.018)); }
        if (!body) { dark(0.8, 0.0); } foil(gold, 0.35, fill(g)); over(ink, line(g, 0.018) * (day ? 1.0 : 0.0)); if (g < 0.0) { over(#3a200c, fill(face)); M *= 1.0 - fill(face); } if (day) over(ln, fill(d)); else foil(gold, 0.35, fill(d)); return; }
      else if (stab) { float e = min(min(lead, trail), tip + 0.05); d = min(abs(e - 0.17) - 0.02, abs(e - 0.25) - 0.008); vec2 v = q - vec2(3.35, 8.0); vec3 s = slice(v, 8.0); g = day ? min(circ(v, 0.22), max(abs(s.x) - 0.09 * (0.72 - s.y), 0.30 - s.y)) : star(v, 0.62, 8.0, 0.40); g = max(g, s.y - 0.72); }
      else { // the back: a frame down the middle with an eye, phases of the moon and drops of light
        float hw = hullW(q.y); d = abs(hw - q.x - 0.20) - 0.022; d = min(d, abs(hw - q.x - 0.29) - 0.008); 
        if (top && q.y > -1.9) { float k = (q.y + 1.0) / 1.45, i = floor(k), f = (fract(k) - 0.5) * 1.45; vec2 v = vec2(p.x, f); if (i >= 0.0 && i < 5.0) { if (abs(i - 2.0) < 0.5) { float o = max(circ(vec2(q.x, f - 0.50), 0.92), circ(vec2(q.x, f + 0.50), 0.92)); g = max(abs(o) - 0.045, -9.0); g = min(g, circ(v, 0.24)); vec3 s = slice(v, 28.0); d = min(d, max(max(abs(s.x) - 0.012, -(o - 0.12)), o - 0.34 + 0.10 * mod(s.z, 2.0))); if (circ(v, 0.10) < 0.0) g = 0.05; } else { float ph = (i - 2.0) * 0.30; float mo = circ(v, 0.34); g = min(abs(mo) - 0.025, max(mo, -circ(v - vec2(side * 0.0, 0.0) - vec2(0.0, ph > 0.0 ? -0.34 : 0.34) * (abs(ph) < 0.4 ? 0.7 : 1.4), 0.36))); g = min(g, star(vec2(q.x - 0.78, f), 0.12, 4.0, 0.3)); } } }
        else if (top) { float r = length(q - vec2(0, -4.6)); g = max(tick(q.y, 0.52) - 0.02, hw - q.x - 0.0 - 0.2); g = max(g, -(hw - q.x - 0.0) ); g = star(vec2(q.x - 1.45, q.y + 2.6), 0.30, 8.0, 0.4); g = min(g, q.y + 8.9); } 
        d = min(d, abs(p.x) - 0.014); }
      foil(gold, 0.35, fill(g)); if (day) { over(ink, line(g, 0.016)); over(ln, fill(d)); } else foil(gold, 0.35, fill(d));
    }`,

  // An old bound book lying open: the spine is the back, the covers are the wings, brass guards the corners, pages show at the rear edge.
  tome: /* glsl */ `
    void gilt(float a) { foil(#d6a44a * (0.75 + 0.4 * noise(p * 12.0)), 0.38, a); }
    void paint() {
      vec3 hide = #4a1420, dk = #1f080d; K = 0.12; R = 0.55; float gr = cells(p * 13.0).x, wear_ = fbm(p * 1.3); vec3 leather = mix(hide, dk, 0.55 * wear_) * (0.85 + 0.3 * soft(0.0, 0.25, gr)); C = leather * relief(0.010 * soft(0.0, 0.25, gr));
      if (fin) { // a ribbon and a clasp
        gilt(line(min(min(lead, trail), min(tip - 0.1, root)) - 0.18, 0.022)); vec2 v = q - vec2(1.8, 6.0); vec3 s = slice(v, 6.0); float d = min(abs(circ(v, 0.62)) - 0.02, min(leaf(vec2(s.x, s.y - 0.05), 0.52, 0.17), abs(ngon(v, 0.70, 6.0)) - 0.012)); gilt(fill(d)); return; }
      if (body && top) { float round_ = q.x / hullW(q.y); C *= 1.15 - 0.5 * round_ * round_; 
        if (q.y > -1.8) { float k = (q.y + 1.7) / 1.72, f = (fract(k) - 0.5) * 1.72, i = floor(k); float band = abs(abs(f) - 0.86) - 0.0; float b = 0.86 - abs(f); C *= relief(0.09 * soft(0.16, 0.05, b)); gilt(line(b - 0.21, 0.018)); gilt(line(b - 0.27, 0.007)); gilt(line(hullW(q.y) - q.x - 0.12, 0.012)); vec2 v = vec2(q.x, f); float d; if (i == 1.0) { d = min(min(box(v - vec2(0.0, -0.22), vec2(1.15, 0.022)), box(v - vec2(0.0, 0.26), vec2(1.15, 0.022))), 9.0); float run = 9.0; for (int m = 0; m < 5; m++) { float x = float(m) * 0.44 - 0.88; vec2 u = vec2(p.x - x, f - 0.02); float r = h1(float(m) + 3.0); run = min(run, min(box(u, vec2(0.018, 0.15)), min(seg(u, vec2(0.0, -0.13), vec2(0.13, -0.13 + 0.16 * r)), seg(u, vec2(0.0, 0.0 + 0.1 * r), vec2(0.13 * (r > 0.5 ? 1.0 : -1.0), 0.13))) - 0.016)); } d = min(d, run); } else { vec3 s = slice(v, 8.0); d = min(leaf(vec2(s.x, s.y - 0.06), 0.36, 0.13), min(abs(circ(v, 0.10)) - 0.015, circ(vec2(s.x, s.y - 0.52), 0.032))); d = min(d, leaf(rot(vec2(q.x - 0.72, f), 1.57), 0.0001, 0.0001)); d = min(d, star(vec2(q.x - 0.98, f), 0.15, 4.0, 0.35)); } gilt(fill(d)); }
        else if (q.y < -7.2) { over(#a3151d * (0.8 + 0.3 * noise(q * vec2(20.0, 2.0))), fill(q.x - 0.17)); gilt(fill(q.y + 9.0)); } return; }
      if (body) { gilt(line(hullW(q.y) - q.x - 0.16, 0.014)); return; }
      if (belly) { vec2 v = warp(vec2(q.x * 0.9, q.y * 0.45), 0.9, 1.2); float t = fract((v.x + v.y * 0.6 + 0.28 * sin(q.y * 7.0)) * 1.8); C = t < 0.3 ? #1f3f5c : t < 0.42 ? #e6dcc0 : t < 0.74 ? #8e2a22 : t < 0.86 ? #d9a441 : #1d5a4a; C *= 0.9 + 0.15 * noise(q * 9.0); R = 0.5; return; }
      float pg = trail - (wing ? 0.62 : 0.30); if (pg < 0.0) { C = #e9dcb8 * (0.72 + 0.34 * h1(floor(trail * 60.0)) ) * (0.9 + 0.15 * noise(vec2(q.x * 2.0, trail * 40.0))); R = 0.85; dark(0.35, soft(0.12, 0.0, -pg)); return; }
      dark(0.5, line(pg, 0.02)); float e = min(min(lead, pg), min(tip, root)); 
      gilt(line(e - 0.30, 0.030)); gilt(line(e - 0.40, 0.010)); 
      if (wing) { float in_ = e - 0.44; vec2 v = q - vec2(4.35, 2.05); vec3 s = slice(v, 12.0); float r = s.y; float d = min(abs(circ(v, 1.05)) - 0.03, abs(circ(v, 1.16)) - 0.009); d = min(d, leaf(vec2(s.x, r - 0.36), 0.60, 0.17)); d = min(d, star(v, 0.34, 6.0, 0.55)); d = min(d, circ(vec2(s.x, r - 1.32), 0.045)); vec2 sw = vec2(abs(s.x), r); d = min(d, max(abs(ngon(v, 1.52, 12.0)) - 0.012, -9.0)); // corner scrolls
        for (int i = 0; i < 3; i++) { vec2 at = i == 0 ? vec2(2.85, -0.55) : i == 1 ? vec2(2.85, 4.25) : vec2(6.35, 3.35); vec2 u = q - at; float a = atan(u.x, u.y) / (2.0 * PI), l = length(u); float sp = abs(fract(l * 3.4 - a) - 0.5) / 3.4 - 0.016; d = min(d, l < 0.46 ? sp : 9.0); } gilt(fill(max(d, -in_))); }
      else { vec2 v = q - vec2(3.3, 7.75); gilt(fill(min(star(v, 0.42, 6.0, 0.5), abs(circ(v, 0.55)) - 0.016))); }
      // brass corner at the tip
      float br = tip - (wing ? 0.95 : 0.55) + 0.16 * cos((q.y - (wing ? 3.6 : 8.4)) * 3.4); dark(0.3, soft(0.14, 0.0, br)); if (br < 0.0) { C = #b98a36; M = 0.9; R = 0.35; C *= relief(0.03 * soft(0.0, -0.10, br)); } float rv = min(circ(q - vec2(wing ? 7.35 : 4.6, wing ? 3.35 : 8.3), 0.07), 9.0); dark(0.35, line(rv, 0.02)); 
    }`,

  // A giant robot folded into a jet: white armour with cut corners, a blue chest on the back, dark joints where the panels move.
  mecha: /* glsl */ `
    void armour(float d, vec3 k) { dark(0.25, soft(0.07, 0.0, d)); over(k * (0.94 + 0.10 * soft(0.0, -0.4, d)), fill(d)); over(k * 0.55, line(d + 0.055, 0.010)); }
    float cut(vec2 v, vec2 b, float n) { v = abs(v); return max(box(v, b), (v.x + v.y - (b.x + b.y - n)) * 0.7071); }
    void vents(vec2 v, vec2 b, vec3 k) { float d = cut(v, b, 0.08); over(k, fill(d)); float t = fract(v.y / 0.16); over(k * 0.25, fill(d + 0.05) * step(0.5, t)); }
    void paint() {
      vec3 white = #e8e8e4, blue = #1c459c, red = #c4202a, yel = #f0b71e, frame = #34383d; K = 0.5; R = 0.42; C = frame * (0.8 + 0.4 * step(0.5, fract((fin ? q.x : q.y) * 6.0)) * 0.5); M = 0.4;
      float e = body ? hullW(q.y) - q.x : min(lead, trail);
      if (fin) { float p1 = max(max(0.10 - min(lead, trail), 0.12 - q.x), q.x - 3.45); armour(max(p1, q.y - 6.52 - (q.x - 0.55) * 0.15), white); armour(max(p1, 6.72 + (q.x - 0.55) * 0.15 - q.y), blue); over(red, fill(max(p1, 2.72 - q.x))); over(white, line(q.x - 2.72, 0.02)); vec2 v = q - vec2(1.75, 5.75); over(yel, fill(max(abs(v.y - v.x * 0.25) - 0.12, abs(v.x) - 0.62))); over(red, fill(circ(v - vec2(-0.0, 0.42), 0.0))); M = 0.05; return; }
      if (stab) { float l = 0.10 - min(lead, trail); armour(max(l, 3.62 - q.x), red); armour(max(l, q.x - 3.52), white); over(blue, fill(max(l + 0.05, abs(q.x - 2.75) - 0.12))); M = 0.05; return; }
      if (wing) { float h = c - (q.x < 4.75 ? 0.76 : 0.72); float l = 0.10 - lead; armour(max(max(l, q.x - 4.55), max(h * 5.0 + 0.05, 2.22 - q.x)), white); armour(max(max(l, 4.68 - q.x), max(h * 5.0 + 0.05, q.x - 7.02)), white); armour(max(0.12 - trail, max(-h * 5.0 + 0.32, abs(q.x - 3.45) - 1.18)), blue); armour(max(0.12 - trail, max(-h * 5.0 + 0.28, abs(q.x - 5.95) - 1.10)), red); armour(max(l, 7.16 - q.x), yel);
        // stripes, a hard point and warning marks
        float st = lead - 0.62; over(blue, fill(max(abs(st) - 0.17, abs(q.x - 3.4) - 1.0))); over(red, fill(max(abs(st - 0.34) - 0.05, abs(q.x - 3.4) - 1.0))); armour(cut(q - vec2(5.75, 2.75), vec2(0.60, 0.42), 0.18), #c9ccd0); over(red, fill(tri(q, vec2(5.55, 2.90), vec2(5.95, 2.90), vec2(5.75, 2.55)))); vents(q - vec2(3.1, 2.6), vec2(0.42, 0.56), #8a9096); for (int i = 0; i < 4; i++) over(frame, fill(box(q - vec2(4.05, 2.1 + 0.16 * float(i)), vec2(0.22 - 0.04 * float(i), 0.022)))); M = 0.05; if (belly) C *= 0.85; return; }
      M = 0.05;
      if (q.y > -4.5) { // chest
        armour(max(0.08 - e, max(-1.75 - q.y, q.y - 2.2)), blue); armour(max(0.08 - e, max(2.32 - q.y, q.y - 6.6)), white); armour(max(0.08 - e, max(-4.4 - q.y, q.y + 1.88)), red);
        if (top) { armour(max(cut(q - vec2(0.0, 0.25), vec2(0.36, 1.25), 0.2), 0.0 - 1.0), white); over(#1fae5a, fill(cut(q - vec2(0.0, -0.30), vec2(0.18, 0.30), 0.12))); G = fill(cut(q - vec2(0.0, -0.30), vec2(0.18, 0.30), 0.12)); vents(q - vec2(1.12, 0.10), vec2(0.42, 0.62), yel); vents(q - vec2(1.12, 1.45), vec2(0.42, 0.36), yel); armour(cut(q - vec2(1.28, 4.3), vec2(0.42, 1.5), 0.22), #c9ccd0); over(red, fill(cut(q - vec2(1.28, 3.35), vec2(0.20, 0.20), 0.08))); armour(cut(q - vec2(0.0, 4.6), vec2(0.42, 1.8), 0.2), blue); over(yel, fill(max(abs(q.y - 3.35 - q.x * 0.6) - 0.06, q.x - 0.30))); over(white, line(q.y - 6.0, 0.03) * step(q.x, 0.4)); }
        else { vents(q - vec2(0.75, 0.0), vec2(0.42, 1.4), #8a9096); armour(cut(q - vec2(0.8, 4.2), vec2(0.5, 1.2), 0.2), #c9ccd0); } }
      else { armour(0.05 - e, white); over(blue, fill(max(max(-6.4 - q.y, q.y + 4.75), 0.30 - e - 0.24))); over(red, fill(q.y + 9.05)); if (top) { over(frame, fill(cut(rot(q - vec2(0.36, -7.75), 0.17), vec2(0.13, 0.42), 0.08))); float eye = cut(rot(q - vec2(0.36, -7.80), 0.17), vec2(0.075, 0.24), 0.05); over(#54f0a0, fill(eye)); G = fill(eye); over(yel, fill(tri(q, vec2(0.06, -8.25), vec2(0.46, -8.95), vec2(0.06, -8.55)))); over(red, fill(cut(q - vec2(0, -8.35), vec2(0.08, 0.16), 0.04))); } }
    }`,
};
