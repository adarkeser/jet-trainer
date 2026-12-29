// Things to eat. Each one is cut, stacked or poured so that it fits the shape of the jet.
export default {
  // A slice on each wing with the rind along the rear edge, the whole fruit's striped skin on the body.
  watermelon: /* glsl */ `
    void rind(vec2 v, float a) { float wob = 0.22 * (fbm(vec2(v.y * 1.6, a * 3.0)) - 0.5) + 0.10 * (noise(vec2(v.y * 6.0, a * 5.0)) - 0.5); float s = abs(fract(a + wob) - 0.5) * 2.0; C = mix(#8ab84a, #5f9a34, noise(v * 3.0)); over(#1f4a22, soft(0.40, 0.56, s + 0.10 * noise(v * 9.0))); over(#12331a, soft(0.72, 0.9, s) * 0.6); over(#b8d47a, soft(0.10, 0.0, s) * 0.5); }
    void paint() {
      K = 0.15; R = 0.22;
      if (fin) { rind(vec2(q.y, q.x), (q.y + q.x * 0.35) * 0.95); return; }
      if (body) { rind(p, q.x / hullW(q.y) * 2.5 + 0.25); if (q.y < -8.7) { float r = length(p - vec2(0.0, -9.7)); over(#7a6a34, soft(0.55, 0.15, r)); } return; }
      // flesh: seen from the root, darker and sweeter in the middle
      float ed = wing ? min(trail, tip + 0.15) : min(trail, tip); float fr = wing ? 0.52 : 0.40; vec3 red = mix(#c81e2c, #f0525a, fbm(p * 3.0)); red = mix(red, #f28a86, soft(0.75, 0.1, ed - fr)); C = red; float cr = noise(p * 26.0); C *= 0.93 + 0.12 * cr; over(#ffb0a8, soft(0.78, 0.9, cr) * 0.5); R = 0.14 + 0.3 * cr;
      over(#f6e8d0, soft(fr + 0.10, fr - 0.06, ed + 0.04 * noise(p * 5.0))); over(#cfe39a, soft(fr - 0.10, fr - 0.22, ed)); if (ed < fr - 0.24) { rind(p, p.x * 0.9); }
      vec2 g = vec2(0.74, 0.66), o = vec2(p.x + 0.37 * mod(floor(p.y / g.y), 2.0), p.y), i = floor(o / g); vec2 z = (fract(o / g) - 0.5) * g + (h2(i) - 0.5) * 0.26; float an = (h1(i + 3.0) - 0.5) * 1.1; z = rot(z, an); float sd = leaf(vec2(z.x, z.y + 0.13), 0.25, 0.125); if (ed > fr + 0.35 && lead > 0.2 && h1(i + 7.0) > 0.14) { dark(0.55, soft(0.08, 0.0, sd)); over(#1c0f0c, fill(sd)); over(#f3d9c8, fill(ell(z - vec2(-0.02, 0.04), vec2(0.012, 0.045)))); if (sd < 0.0) R = 0.12; }
    }`,

  // A piece of nigiri: salmon over the back and the wings, one belt of seaweed, rice wherever the fish ends.
  nigiri: /* glsl */ `
    void rice(vec2 v) { vec4 a = cells(v * vec2(6.2, 4.6)); vec2 r = h2(a.zw); C = mix(#d9d2c2, #fbf8ef, soft(0.02, 0.26, a.x)) * (0.93 + 0.08 * r.x); C *= relief(0.030 * soft(0.0, 0.32, a.x)); R = 0.28; }
    void nori(vec2 v) { C = mix(#0c1a14, #22402c, fbm(v * vec2(3.0, 7.0))); over(#3f6a46, soft(0.70, 0.82, noise(v * 22.0)) * 0.5); C *= relief(0.012 * noise(v * 24.0)); R = 0.45; }
    void paint() {
      K = 0.06; vec2 v = fin ? vec2(q.y, q.x) : p; rice(v);
      if (fin) { nori(vec2(q.y, q.x)); float e = min(min(lead, trail), tip); vec2 z = vec2(q.y - 5.95, 1.6 - q.x); return; }
      if (belly) { if (body && abs(q.y - 1.7) < 0.75) nori(p); return; }
      // the fish: its edge is soft, its white lines bend back on both sides like arrows
      float edge = body ? min(q.y + 8.95 - 0.5 * q.x * q.x, 9.0) : wing ? min(trail - 0.66 - 0.10 * sin(q.x * 2.6), tip - 0.25) : -1.0; if (stab) { float ro = trail - 1.4; if (tip > 0.0) { vec4 k = cells(p * 3.4); float d = k.y / 3.4 - 0.145; dark(0.55, soft(0.06, 0.0, d)); over(mix(#e8501a, #ffb04a, sat(-d * 7.0)), fill(d)); over(#fff0d0, fill(circ(vec2(k.y / 3.4, 0.0), 0.03)) * 0.0); if (d < 0.0) R = 0.05; } if (min(min(lead, trail), min(tip, root)) < 0.28) nori(p); return; }
      dark(0.62, soft(-0.28, 0.0, edge) * step(edge, 0.0)); float sa = q.y * 0.74 - q.x * 0.62 + 0.30 * fbm(p * 0.7); float gap = 0.70, l = abs(fract(sa / gap) - 0.5) * gap; vec3 fish = mix(#f0682c, #ff9a5a, soft(0.0, 0.35, l)); fish = mix(fish, #e2481c, 0.35 * fbm(p * 2.0)); fish *= 0.95 + 0.08 * noise(vec2(sa * 24.0, q.x * 3.0)); float fat = 0.050 + 0.035 * noise(vec2(floor(sa / gap) * 3.0, q.x * 1.1)); float ld = abs(abs(fract(sa / gap) - 0.5) - 0.5) * gap; fish = mix(fish, #ffe6d2, soft(fat + 0.03, fat - 0.02, ld)); float thin = abs(abs(fract(sa / gap + 0.36) - 0.5) - 0.5) * gap; fish = mix(fish, #ffd2b4, 0.7 * line(thin, 0.016)); over(fish, fill(-edge)); if (edge > 0.0) { R = 0.12; C *= relief(0.16 * soft(0.0, 0.3, edge)); C *= relief(0.02 * soft(0.0, 0.1, ld)); }
      if (body) { float b = abs(q.y - 1.7) - 0.85; dark(0.4, soft(0.16, 0.0, b)); if (b < 0.0) nori(p); if (b > 0.0 && q.y < -1.0) { vec2 z = p - vec2(0.55, -1.1); } float ws = circ(warp(p, 0.3, 0.12) - vec2(-0.35, 4.4), 0.42); dark(0.6, soft(0.14, 0.0, ws)); over(mix(#8fb04a, #b8d070, noise(p * 9.0)), fill(ws)); }
      if (wing) { vec4 k = cells(p * 1.9 + 7.0); vec2 z = rot(p - (k.zw - 7.0 + h2(k.zw) * 0.86 + 0.07) / 1.9, h1(k.zw) * 6.0); float s = leaf(vec2(z.x, z.y + 0.06), 0.125, 0.065); if (edge > 0.2 && h1(k.zw + 4.0) > 0.55) { dark(0.7, soft(0.05, 0.0, s)); over(h1(k.zw + 9.0) > 0.6 ? #221a16 : #f6e6b8, fill(s)); } }
    }`,

  // Pink glaze poured over the whole jet. It drips at every edge and it is covered in sprinkles.
  donut: /* glsl */ `
    void paint() {
      K = 0.05; vec2 v = fin ? vec2(q.y, q.x) : p; float n = fbm(v * 2.4); vec3 dough = mix(#b8702a, #e8ac5c, n); dough *= 0.92 + 0.12 * noise(v * 20.0); C = dough; R = 0.75; if (belly) { dark(0.8, soft(0.5, 0.8, n)); if (body) { float r = abs(q.x - 1.0); over(#f0d09a, soft(0.35, 0.0, r) * 0.6); } return; }
      float al = fin ? q.y : body ? q.x * 0.0 + p.x : p.x; float e = fin ? q.x - 0.55 : body ? 8.0 - q.y : stab ? trail : trail; 
      float g = 0.52, i = floor(al / g), u = (fract(al / g) - 0.5) * g; float len = 0.28 + 0.85 * h1(vec2(i, body ? 3.0 : wing ? 5.0 : 8.0 + side)); if (body) len *= 1.1; float wd = 0.5 * g; float col = min(e - 1.30, 9.0); // base line, then drops hang below it
      float base = 1.18 + 0.06 * sin(al * 2.0); if (stab) { base = 0.95; len *= 0.75; } if (fin) { base = 0.75; len *= 0.6; } float drip = seg(vec2(u, base - e), vec2(0.0, -0.3), vec2(0.0, len - 0.05)) - wd * 0.62; float pour = base - e; float ice = smin(pour, drip, 0.24); if (!body && !fin) ice = max(ice, 0.10 - lead + 0.05 * noise(p * 4.0));
      dark(0.45, soft(0.16, 0.0, ice)); vec3 pk = mix(#f0649a, #f98ab4, noise(v * 1.3)); over(pk, fill(ice)); if (ice < 0.0) { R = 0.08; C *= relief(0.22 * sqrt(sat(-ice * 2.2))); over(#ffe0ec, soft(0.10, 0.06, abs(-ice - 0.13)) * soft(0.45, 0.7, noise(vec2(al * 3.0, e * 1.5))) * 0.55); }
      if (ice < -0.12) for (int l = 0; l < 2; l++) { float gg = 0.40; vec2 o = v + float(l) * 5.21, c0 = floor(o / gg), r = h2(c0 + float(l) * 17.0); vec2 z = rot((fract(o / gg) - 0.5) * gg - (r - 0.5) * 0.14, r.x * 6.28); float s = box(z, vec2(0.0, 0.080)) - 0.034; if (r.y > 0.22) { float id = h1(c0 + 40.0 + float(l)); vec3 k = id < 0.2 ? #fff6e0 : id < 0.4 ? #ffd23a : id < 0.6 ? #3ab8e8 : id < 0.8 ? #6ad06a : #8a4ad0; dark(0.6, soft(0.06, 0.0, s)); over(k, fill(s)); C *= mix(1.0, relief(0.05 * soft(0.0, -0.034, s)), fill(s)); } }
      if (body && q.y > -1.6 && q.y < 4.4) { // the hole
        vec2 z = q - vec2(0.0, 1.35); float r = length(z); float h = r - 0.62, ring = r - 1.02 + 0.10 * sin(atan(z.x, z.y) * 6.0); if (ring < 0.0) { C = dough; R = 0.75; dark(0.5, soft(0.25, 0.0, -ring) * 0.7); C *= relief(0.25 * soft(0.62, 1.02, r)); } over(#2a1408, fill(h)); over(#120804, fill(h + 0.16)); }
    }`,

  // Half an orange on the right, half a lime on the left, both cut so the juice shows. Zest on the body, leaves for fins.
  citrus: /* glsl */ `
    void paint() {
      K = 0.08; bool o = side > 0.0; vec3 skin = o ? #f28a1a : #6aa82a, skin2 = o ? #d8641a : #3f7a1e, pith = o ? #fbecc8 : #eef4d0, pulp = o ? #f7941e : #b4d44a, deep = o ? #e2661a : #7fb02a, lite = o ? #ffd07a : #e6f2a0; R = 0.35;
      if (fin) { vec2 z = vec2(q.y - 5.2 - q.x * 0.30, q.x + 0.3); C = mix(#1f5a24, #4f9a34, fbm(z)); float vn = tick(z.y - abs(z.x) * 0.75, 0.46); over(#a8d070, line(vn, 0.022) + line(z.x, 0.045)); C *= relief(0.05 * soft(0.0, 0.18, vn)); dark(0.75, soft(0.0, 0.8, z.x) * 0.5); return; }
      vec2 v = p; if (body || belly) { float t = soft(-0.7, 0.7, p.x + 0.35 * sin(p.y * 0.9)); vec3 a = mix(#6aa82a, #f28a1a, t), b = mix(#3f7a1e, #d8641a, t); vec4 k = cells(v * 5.0); C = mix(a, b, 0.6 * fbm(v * 1.2)); C *= relief(0.018 * soft(0.0, 0.10, k.y / 5.0)); dark(0.75, soft(0.05, 0.0, k.y / 5.0)); if (body && q.y < -8.9) { over(#5a6a24, fill(star(q - vec2(0.0, -9.75), 0.85, 7.0, 0.55))); } if (body && top && q.y > -1.2) { // a twist of peel down the back
            float x = 0.95 * sin(q.y * 1.15), wd = 0.42 * (0.55 + 0.45 * abs(cos(q.y * 1.15))); float d = abs(p.x - x) - wd; dark(0.5, soft(0.22, 0.0, d)); bool in_ = cos(q.y * 1.15) < 0.0; over(in_ ? #fbecc8 : #f7b52a, fill(d)); C *= mix(1.0, 0.72 + 0.36 * sat(0.5 + (p.x - x) / wd * 0.5), fill(d)); over(#fbecc8, fill(abs(d + 0.03) - 0.03)); } return; }
      // the cut face: the middle of the fruit lies at the wing root
      vec2 ctr = wing ? vec2(2.75, 2.15) : vec2(2.5, 7.75); vec2 z = vec2(q.x - ctr.x, q.y - ctr.y); float e = min(min(lead, trail), tip); float r = length(z); float a = atan(z.y, z.x); float n = wing ? 11.0 : 9.0, k = 2.0 * PI / n; float i = floor(a / k), f = (fract(a / k) - 0.5) * k; float across = abs(f) - k * 0.5; float wall = -across * r - (0.035 + 0.018 * r * 0.4); float seg_ = min(min(wall, r - 0.26), e - 0.42); seg_ = seg_ - 0.05 * noise(vec2(a * 3.0, r)); 
      C = pith; R = 0.5; if (seg_ > 0.0) { vec2 u = vec2(f * r, r); vec4 c0 = cells(vec2(f * 13.0 + i * 7.0, r * 2.1)); vec3 pp = mix(deep, pulp, soft(0.0, 0.45, c0.x)); pp = mix(pp, lite, soft(0.30, 0.55, c0.x) * 0.55); pp *= 0.90 + 0.2 * h1(c0.zw); over(pp, soft(0.0, 0.06, seg_)); over(lite, soft(0.10, 0.0, seg_) * 0.5); C *= relief(0.05 * soft(0.0, 0.35, c0.x)); R = 0.07; vec2 sd = vec2(f * r, r - 0.75 - 0.4 * h1(i + 5.0)); float s = leaf(vec2(sd.x, sd.y + 0.12), 0.26, 0.12); if (h1(i + 11.0) > 0.62) { over(#f3dfa8, fill(s)); over(#a88a3a, line(s, 0.014)); } }
      over(skin2, soft(0.24, 0.16, e)); over(skin, soft(0.15, 0.08, e)); if (belly) C = skin;
    }`,

  // The nose is the cone, the shoulders catch the drips, and each wing is a scoop of its own: pistachio and strawberry.
  icecream: /* glsl */ `
    void scoop(vec3 k, vec3 bit, vec2 v, float kind) { float n = fbm(warp(v, 0.8, 0.5) * 1.6); C = k * (0.86 + 0.24 * n); C *= relief(0.16 * n + 0.03 * noise(v * 14.0)); R = 0.5; vec4 c0 = cells(v * 3.0); float d = c0.y / 3.0 - 0.07 * h1(c0.zw) - 0.02; if (h1(c0.zw + 3.0) > 0.45) { dark(0.7, soft(0.05, 0.0, d)); over(bit, fill(kind > 0.5 ? max(d, abs(fract(c0.y * 4.0) - 0.5) * 0.02 - 0.02) : d)); } }
    void paint() {
      K = 0.06; vec2 v = fin ? vec2(q.y, q.x) : p; vec3 van = #f8ecc8;
      if (fin) { // a wafer
        vec2 g = abs(fract(vec2(q.x + q.y * 0.8, q.x - q.y * 0.8) / 0.46) - 0.5) * 0.46; C = mix(#d9973f, #f0c070, soft(0.14, 0.23, max(g.x, g.y))); C *= relief(0.06 * soft(0.12, 0.23, max(g.x, g.y))); dark(0.72, soft(0.45, 0.8, fbm(q * 1.5)) * 0.8); float ch = 1.55 - q.x + 0.16 * sin(q.y * 4.0) + 0.10 * noise(vec2(q.y * 6.0, 1.0)); R = 0.7; over(#4a2412, fill(ch)); if (ch < 0.0) { R = 0.12; C *= relief(0.16 * soft(0.0, 0.25, -ch)); vec2 g2 = floor(q / 0.26); vec2 z = rot((fract(q / 0.26) - 0.5) * 0.26, h1(g2) * 6.0); if (h1(g2 + 4.0) > 0.45 && ch < -0.15) over(#f0d9a0, fill(ell(z, vec2(0.055, 0.032)))); } return; }
      if (body) { float dr = q.y + 4.85; float g = 0.42, i = floor(p.x / g), u = (fract(p.x / g) - 0.5) * g; float len = 0.35 + 1.5 * h1(vec2(i, 4.0)) * (belly ? 0.7 : 1.0); float mel = smin(-dr, seg(vec2(u, -dr), vec2(0.0, -0.2), vec2(0.0, len)) - 0.15, 0.2); // ice cream runs toward the cone's tip
        vec2 w0 = vec2(q.x * 1.0 + q.y * 0.55, q.x - q.y * 0.55) / 0.40; vec2 f = abs(fract(w0) - 0.5) * 0.40; float ridge_ = soft(0.13, 0.19, max(f.x, f.y)); vec3 cone = mix(#b8702a, #eab25e, ridge_); C = cone; C *= relief(0.06 * ridge_); dark(0.7, soft(0.45, 0.75, fbm(p * 1.8)) * 0.6); R = 0.75; dark(0.45, soft(0.18, 0.0, mel)); if (mel < 0.0) { C = van * (0.92 + 0.1 * noise(p * 3.0)); C *= relief(0.20 * sqrt(sat(-mel * 1.5))); R = 0.22; }
        if (belly) return; if (q.y > -3.4) { float n = fbm(warp(p, 0.8, 0.5) * 1.5); C *= relief(0.12 * n); vec2 z = p - vec2(0.0, 1.6); float r = length(z); // sauce and a cherry
          float sc = r - 1.45 - 0.42 * sin(atan(z.x, z.y) * 7.0 + 0.6) * (0.6 + 0.4 * h1(floor(atan(z.x, z.y) * 2.2))); dark(0.6, soft(0.12, 0.0, sc)); over(#5a2a14, fill(sc)); if (sc < 0.0) { R = 0.06; C *= relief(0.18 * sqrt(sat(-sc))); over(#c08a5a, soft(0.12, 0.05, abs(-sc - 0.22)) * step(0.5, noise(z * 2.0)) * 0.6); } float ch = circ(z, 0.66); dark(0.35, soft(0.25, 0.0, ch)); over(mix(#e0142a, #7a0818, sat(length(z + 0.20) * 1.0)), fill(ch)); over(#ffffff, fill(ell(rot(z - vec2(-0.24, -0.26), 0.7), vec2(0.15, 0.07))) * 0.85); vec3 st = curve(p, vec2(0.05, 1.45), vec2(0.25, 0.2), vec2(1.15, -0.55)); over(#4a6a24, fill(st.x - 0.045)); if (q.y > 4.2) { vec2 g2 = floor(p / 0.36); vec2 y = rot((fract(p / 0.36) - 0.5) * 0.36, h1(g2) * 6.0); float s = box(y, vec2(0.0, 0.07)) - 0.03; float id = h1(g2 + 8.0); if (id > 0.25) over(id < 0.45 ? #f0525a : id < 0.65 ? #3ab8e8 : id < 0.85 ? #ffd23a : #6ad06a, fill(s)); } } return; }
      if (wing) { if (side > 0.0) scoop(#f58aa4, #c8203a, p, 0.0); else scoop(#a8cf86, #5a8a3a, p, 1.0); float e = trail - 0.55 - 0.18 * sin(p.x * 3.0) - 0.14 * noise(p * 2.2); if (e < 0.0) { dark(0.55, soft(0.0, -0.12, e) * 0.0); vec2 w0 = vec2(q.x + q.y * 0.55, q.x - q.y * 0.55) / 0.40; vec2 f = abs(fract(w0) - 0.5) * 0.40; float rd = soft(0.13, 0.19, max(f.x, f.y)); C = mix(#b8702a, #eab25e, rd); C *= relief(0.06 * rd); R = 0.75; dark(0.5, soft(-0.16, 0.0, e)); } else C *= relief(0.16 * soft(0.0, 0.3, e)); return; }
      scoop(#7a4a2c, #3a1c0e, p, 0.0);
    }`,

  // Two big slices fresh from the oven. The crust is the rear edge of each wing, the point is the nose.
  pizza: /* glsl */ `
    void paint() {
      K = 0.05; vec2 v = fin ? vec2(q.y + 20.0, q.x) : p; float n = fbm(v * 1.4), n2 = fbm(warp(v, 0.7, 0.5) * 2.2); vec3 cheese = mix(#f2c04a, #fbe39a, n2); 
      float crust = fin ? min(trail, tip) - 0.36 : body ? (belly ? -1.0 : 7.4 - q.y) : min(trail, tip + 0.1) - (wing ? 0.62 : 0.48); crust -= 0.12 * (noise(v * 2.6) - 0.5); 
      C = mix(#b8301a, #d8481e, n); R = 0.3; float ch = crust - 0.16 - 0.22 * noise(v * 3.4 + 4.0); over(cheese, soft(0.0, 0.10, ch)); over(#e8731f, soft(0.60, 0.72, fbm(v * 1.9 + 12.0)) * 0.55 * step(0.1, ch)); vec4 br = cells(v * 1.7 + 3.0); float bub = br.y / 1.7 - 0.13 - 0.10 * h1(br.zw); if (h1(br.zw + 2.0) > 0.68) { over(#a85a1c, soft(0.05, -0.10, bub) * 0.75); C *= relief(0.06 * soft(0.1, -0.1, bub)); } C *= relief(0.05 * n2);
      if (crust < 0.0) { float h = sat(-crust / 0.5); C = mix(#c8843a, #f0c680, 0.5 + 0.5 * sin(h * PI)); C *= 0.88 + 0.2 * noise(v * 9.0); C *= relief(0.35 * sqrt(sat(1.0 - pow(h * 2.0 - 1.0, 2.0)))); vec4 k = cells(v * 1.4 + 9.0); over(#4a2410, soft(0.02, -0.16, k.y / 1.4 - 0.20 * h1(k.zw)) * 0.8 * step(0.45, h1(k.zw + 5.0))); R = 0.85; }
      if (belly) { C = mix(#c8843a, #eec07a, fbm(v)); vec4 k = cells(v * 1.6); over(#3a1c0c, soft(0.02, -0.10, k.y / 1.6 - 0.18 * h1(k.zw)) * 0.75); R = 0.9; return; }
      // toppings, each on its own place in a loose grid
      float g = fin ? 1.15 : body ? 1.28 : 1.22; vec2 o = v + (body ? vec2(0.64, 0.1) : vec2(0.35, 0.2)), i = floor(o / g); vec2 r = h2(i + side * 3.0), z = (fract(o / g) - 0.5) * g - (r - 0.5) * 0.24; float kind = mod(i.x + 2.0 * i.y, 5.0);
      if (crust > 0.12) {
        if (kind < 2.0) { float d = circ(z, 0.46 - 0.06 * r.x) + 0.015 * noise(z * 20.0); dark(0.5, soft(0.10, 0.0, d)); vec3 pe = mix(#c8301a, #8a1a10, fbm(z * 5.0 + r * 9.0)); over(pe, fill(d)); if (d < 0.0) { R = 0.12; over(#f0a070, fill(circ(fract(z * 7.0 + r) - 0.5, 0.16) * 0.14) * 0.6); over(#5a1008, soft(0.07, 0.0, -d) * 0.8); C *= relief(0.07 * soft(0.0, 0.10, -d)); over(#ffb87a, soft(0.55, 0.75, noise(z * 4.0 + r * 5.0)) * 0.25); } }
        else if (kind < 3.0) { float d = abs(circ(z, 0.20)) - 0.095; dark(0.5, soft(0.07, 0.0, d)); over(mix(#1c1420, #4a4052, soft(0.0, -0.08, d)), fill(d)); if (d < 0.0) R = 0.08; }
        else if (kind < 4.0) { for (int j = 0; j < 2; j++) { vec2 y = rot(z - vec2(float(j) * 0.2 - 0.1, float(j) * 0.16), r.x * 6.28 + float(j) * 1.9); float d = leaf(vec2(y.x, y.y + 0.38), 0.76, 0.36); dark(0.55, soft(0.08, 0.0, d)); over(mix(#2a6a22, #5aa03a, sat(0.5 + y.x * 3.0)), fill(d)); over(#a8d078, line(y.x, 0.012) * fill(d + 0.03)); } }
        else { vec2 y = rot(z, r.y * 6.28); float st = rbox(y - vec2(0.0, 0.17), vec2(0.075, 0.17), 0.05), cp = max(ell(y, vec2(0.30, 0.25)), y.y - 0.05); float d = smin(st, cp, 0.05); dark(0.55, soft(0.08, 0.0, d)); over(#e9d9ba, fill(d)); over(#9a7a58, line(d, 0.026) + line(curve(vec2(abs(y.x), y.y), vec2(0.05, 0.02), vec2(0.18, 0.08), vec2(0.25, 0.0)).x, 0.022)); } }
    }`,

  // A bowl seen from above: noodles flow over the back and the wings, with an egg, a spiral fish cake and seaweed for fins.
  ramen: /* glsl */ `
    void noodle(vec2 v, float g, float seed) { float w0 = v.x + 0.20 * sin(v.y * 1.4 + seed) + 0.08 * sin(v.y * 3.7 + seed * 2.0); float u = (fract(w0 / g) - 0.5) * g, i = floor(w0 / g); float up = h1(vec2(i, seed)); float d = abs(u) - g * 0.42; if (noise(vec2(i * 1.7 + seed * 9.0, v.y * 0.35)) > 0.47) { dark(0.40, soft(0.07, 0.0, d)); vec3 k = mix(#a8621c, #f5d07a, sqrt(sat(1.0 - pow(u / (g * 0.42), 2.0)))) * (0.88 + 0.16 * up); over(k, fill(d)); over(#fff6da, line(u + g * 0.12, 0.012) * fill(d) * 0.8); if (d < 0.0) R = 0.12; } }
    void egg(vec2 z, float r) { float d = ell(z, vec2(0.80, 1.0) * r); dark(0.45, soft(0.16, 0.0, d)); over(#c98a4a, fill(d)); over(#fbf4e4, fill(d + 0.045)); float y = ell(z - vec2(0.02, 0.10 * r), vec2(0.46, 0.50) * r); over(#d8641a, fill(y)); over(mix(#ffb03a, #f07a1a, sat(length(z) / r * 1.6)), fill(y + 0.035)); over(#fff0c8, fill(ell(rot(z - vec2(-0.14, -0.10) * r, 0.6), vec2(0.12, 0.05) * r))); if (d < 0.0) R = 0.12; }
    void cake(vec2 z, float r) { float a = atan(z.x, z.y), l = length(z); float rr = r * (0.93 + 0.07 * cos(a * 12.0)); float d = l - rr; dark(0.45, soft(0.14, 0.0, d)); over(#fdfaf4, fill(d)); float sp = abs(fract(l / r * 1.9 - a / (2.0 * PI)) - 0.5) * r / 1.9; over(#f0508a, fill(sp - 0.075 * r) * fill(l - r * 0.74)); over(#e6d9c8, line(d, 0.02)); if (d < 0.0) R = 0.35; }
    void paint() {
      K = 0.05; vec2 v = fin ? vec2(q.y, q.x) : p; 
      if (fin) { C = mix(#0c1a14, #2a4a30, fbm(v * vec2(2.0, 5.0))); over(#4f7a50, soft(0.68, 0.8, noise(v * 20.0)) * 0.45); R = 0.4; C *= relief(0.012 * noise(v * 22.0)); return; }
      if (belly || (body && q.y < -5.0)) { // the bowl's outside, and the chopsticks as the nose
        if (body && q.y < -5.0 && top) { C = #a3201c * (0.85 + 0.2 * fbm(vec2(p.x * 6.0, p.y * 0.6))); R = 0.12; dark(0.25, line(q.x, 0.035)); if (q.y < -8.4) C = #17110f; foil(#d9a63c, 0.3, fill(abs(q.y + 8.3) - 0.10) + fill(abs(q.y + 7.95) - 0.035)); vec2 z = vec2(q.x - 0.33, (fract(q.y / 0.8) - 0.5) * 0.8); if (q.y > -7.6) foil(#d9a63c, 0.3, fill(ell(z, vec2(0.10, 0.18)))); return; }
        C = #f3ead8; vec2 g = vec2(0.92, 0.92); vec2 f = (fract(v / g) - 0.5) * g; float s = max(abs(f.x), abs(f.y)); if (abs(q.y - 1.0) < 9.0) { float an = min(abs(s - 0.34), min(abs(s - 0.20), 9.0)) - 0.035; over(#b8201c, fill(an) * (1.0 - fill(box(f - vec2(0.27, 0.0), vec2(0.045, 0.09))))); } R = 0.12; return; }
      // broth with drops of oil
      C = mix(#7a2f0e, #b8601c, fbm(v * 1.1)); R = 0.06; vec4 k = cells(v * 2.4); float ol = k.y / 2.4 - 0.12 * h1(k.zw); over(#f0b050, fill(ol) * 0.55); over(#ffe0a0, line(ol, 0.014) * 0.8);
      vec2 f = body ? vec2(p.x, p.y) : rot(p, side * (stab ? 0.8 : 1.12)); noodle(f + 3.0, 0.20, 1.0); noodle(rot(f, 0.35), 0.21, 2.0); noodle(rot(f, -0.28) + 1.0, 0.20, 3.0); if (wing || stab) noodle(rot(f, 0.9), 0.21, 4.0);
      if (body) { egg(rot(p - vec2(-0.72, 0.75), 0.3), 0.98); egg(rot(p - vec2(0.85, 2.15), -0.35), 0.92); cake(p - vec2(-0.55, 3.55), 0.74); cake(p - vec2(0.95, -1.05), 0.66); vec2 g = floor(p / 0.40); vec2 z = (fract(p / 0.40) - 0.5) * 0.40 - (h2(g) - 0.5) * 0.14; float on = abs(circ(z, 0.080)) - 0.028; if (h1(g + 2.0) > 0.60) { dark(0.6, soft(0.05, 0.0, on)); over(mix(#5aa83a, #c8e68a, h1(g)), fill(on)); } return; }
      if (wing) { // slices of pork, onion rings and one more cake
        for (int i = 0; i < 2; i++) { vec2 z = rot(p - vec2(side * (i == 0 ? 3.55 : 5.05), i == 0 ? 1.35 : 2.55), side * 0.4 + float(i) * 0.5); float d = ell(z, vec2(1.02, 0.82)) + 0.09 * sin(atan(z.x, z.y) * 3.0 + float(i)); dark(0.4, soft(0.18, 0.0, d)); float l = length(z * vec2(0.85, 1.0)); vec3 mt = mix(#c8805a, #e8b08a, fbm(warp(z, 0.5, 0.4) * 3.0)); mt = mix(mt, #f8e2c8, soft(0.05, 0.0, abs(l - 0.52 - 0.12 * sin(atan(z.x, z.y) * 2.0)) - 0.05)); mt = mix(mt, #f8e2c8, soft(0.05, 0.0, abs(l - 0.20) - 0.03)); over(#6a2c14, fill(d)); over(mt, fill(d + 0.08)); if (d < 0.0) R = 0.22; }
        cake(p - vec2(side * 3.05, 3.75), 0.58); vec2 g = floor(p / 0.42); vec2 z = (fract(p / 0.42) - 0.5) * 0.42 - (h2(g) - 0.5) * 0.14; float on = abs(circ(z, 0.085)) - 0.030; if (h1(g + 2.0) > 0.66) { dark(0.6, soft(0.05, 0.0, on)); over(mix(#5aa83a, #c8e68a, h1(g)), fill(on)); } }
      float e = min(min(lead, trail), tip); over(#f3ead8, fill(e - 0.24)); over(#b8201c, line(e - 0.12, 0.045)); if (e < 0.24) R = 0.12;
    }`,
};
