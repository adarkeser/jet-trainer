# Paints a jet in flat pictures: colour, roughness and metal, and the depth of every seam.
# The picture holds one page per side of every skin part (body top, body bottom, each face of each fin).
import bpy, math
import numpy as np
from shape import seg_dist, inside, resample, smooth

_lat = {}
def noise(x, s, cell, seed=0, stretch=1):
    """Soft random field, 0 to 1. stretch makes the spots longer along the jet."""
    g = _lat.setdefault(seed, np.random.default_rng(seed+11).random((256, 256), np.float32)); u, v = x/cell+97.3, s/cell/stretch+61.7
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u-i, v-j; a, b = a*a*(3-2*a), b*b*(3-2*b); i0, i1, j0, j1 = i % 256, (i+1) % 256, j % 256, (j+1) % 256
    return ((g[j0, i0]*(1-a)+g[j0, i1]*a)*(1-b)+(g[j1, i0]*(1-a)+g[j1, i1]*a)*b).astype(np.float32)
def fbm(x, s, cell, seed=0, n=4, stretch=1): return sum(noise(x, s, cell/2**i, seed+i, stretch)/2**i for i in range(n))/sum(.5**i for i in range(n))
def rgb(h): c = np.array([int(h[i:i+2], 16)/255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(np.float32)
def mix(a, b, t): t = np.asarray(t, np.float32); t = t[..., None] if t.ndim == 2 else t; return a*(1-t)+b*t

GLYPHS = {}
def glyphs(text, font='/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'):
    """Triangles of a word, one unit high."""
    if (text, font) not in GLYPHS:
        c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(font, check_existing=True); c.resolution_u = 4; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o)
        bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:2] for v in me.vertices]); T = V[np.array([t.vertices[:] for t in me.loop_triangles])]
        lo, hi = V.min(0), V.max(0); GLYPHS[text, font] = (T-[(lo[0]+hi[0])/2, (lo[1]+hi[1])/2])/(hi[1]-lo[1]); bpy.data.objects.remove(o)
    return GLYPHS[text, font]

class Page:
    """One face of one part. Drawing is in metres: x across, s aft. sym draws the other side of the body too."""
    def __init__(p, key, slab, side, poly, half):
        p.key, p.slab, p.side = key, slab, side; q = np.array(poly); w = np.abs(q[:, 0]).max(); p.x0, p.x1 = (-w, w) if half else (q[:, 0].min(), q[:, 0].max()); p.s0, p.s1 = q[:, 1].min(), q[:, 1].max(); p.half = half
        p.w, p.h = p.x1-p.x0+.16, p.s1-p.s0+.16; p.flip = 1
    def px(p, x, s): return p.ox+(x-p.x0+.08)*p.k, p.oy+(s-p.s0+.08)*p.k
    def open(p, ox, oy, k):
        p.ox, p.oy, p.k = ox, oy, k; H, W = int(p.h*k), int(p.w*k); p.H, p.W = H, W; z = lambda v=0: np.full((H, W), v, np.float32)
        p.seam, p.tape, p.bolt, p.ink, p.tone, p.high, p.dirt = z(), z(), z(), z(), z(1), z(), z(); p.inks = []
        s, x = np.mgrid[0:H, 0:W].astype(np.float32); p.x, p.s = (x+.5)/k+p.x0-.08, (s+.5)/k+p.s0-.08; p.used = np.zeros((H//8+2, W//8+2), bool)
    # -- low level: everything is drawn into small windows
    def _win(p, lo, hi, pad):
        a = np.maximum(np.floor((np.array(lo)-[p.x0-.08, p.s0-.08])*p.k-pad), 0).astype(int); b = np.minimum(np.ceil((np.array(hi)-[p.x0-.08, p.s0-.08])*p.k+pad), (p.W, p.H)).astype(int)
        return None if (b <= a).any() else np.s_[a[1]:b[1], a[0]:b[0]]
    def stroke(p, layer, pts, width, v=1, soft=1.):
        """A line of the given width in metres (never thinner than about a pixel)."""
        r = max(width/2*p.k, .55)
        for a, b in zip(pts, pts[1:]):
            for i, (c, d) in enumerate(zip(*(lambda l: (l, l[1:]))(resample([a, b], 90/p.k)))):
                w = p._win(np.minimum(c, d), np.maximum(c, d), r+2)
                if w: layer[w] = np.maximum(layer[w], v*np.clip((r+.5*soft-seg_dist(np.stack([p.x[w], p.s[w]], -1), c, d)*p.k)/soft, 0, 1))
    def area(p, poly):
        poly = np.asarray(poly, float); w = p._win(poly.min(0), poly.max(0), 2)
        if not w: return None, None
        q = .25/p.k; return w, sum(inside(np.stack([p.x[w]+a*q, p.s[w]+b*q], -1), poly) for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1))).astype(np.float32)/4
    def both(p, pts, sym): pts = [tuple(q) for q in pts]; return [pts]+([[(-x, s) for x, s in pts]] if sym and p.half else [])
    # -- things on a skin
    def line(p, pts, width=.012, sym=True, depth=1.):
        for l in p.both(pts, sym): p.stroke(p.seam, l, width, depth)
    def bolts(p, pts, gap=.07, size=.011, sym=True):
        for l in p.both(pts, sym):
            for a, b in zip(l, l[1:]):
                a, b = np.array(a), np.array(b); n = int(np.linalg.norm(b-a)/gap)
                for i in range(n): c = a+(b-a)*(i+.5)/n; p.stroke(p.bolt, [c, c+1e-4], size)
    def door(p, poly, tone=None, tape=.028, sym=True, bolts=True, width=.012, rng=np.random.default_rng(5)):
        """A panel: seam, a paler sealing strip around it, screws, and its own slight shade."""
        t = 1+rng.uniform(-.09, .09) if tone is None else tone
        for q in p.both(poly, sym):
            w, m = p.area(q)
            if w: p.tone[w] *= 1+(t-1)*m
            c = q+[q[0]]
            if tape: p.stroke(p.tape, c, tape*2)
            p.stroke(p.seam, c, width)
        if bolts:
            m = np.mean(poly, 0); inner = [tuple(np.array(a)+(m-np.array(a))/max(np.linalg.norm(m-np.array(a)), 1e-6)*.045) for a in poly]; p.bolts(inner+[inner[0]], sym=sym)
    def fill(p, poly, color, a=1., sym=True, rough=None):
        for q in p.both(poly, sym):
            w, m = p.area(q)
            if w: p.inks.append((w, m*a, np.array(color, np.float32), rough))
    def band(p, pts, width, color, a=1., sym=True, rough=None):
        for l in p.both(pts, sym):
            L = np.array(l); w = p._win(L.min(0)-width, L.max(0)+width, 2)
            if w: m = np.zeros(p.x[w].shape, np.float32); P = np.stack([p.x[w], p.s[w]], -1); d = np.min([seg_dist(P, c, e) for c, e in zip(L, L[1:])], 0); p.inks.append((w, a*np.clip((width/2-d)*p.k+.5, 0, 1), np.array(color, np.float32), rough))
    def text(p, word, x, s, size, color=None, a=.8, turn=0, sym=False, font=None):
        """turn 0: read with the nose up. 90: read along the jet with the nose to the left."""
        T = glyphs(word, *([font] if font else []))*size; T = T*[p.flip, 1]; c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn)); X = (T[..., 0]*c+T[..., 1]*d); Y = -(T[..., 1]*c-T[..., 0]*d); Q = np.stack([X+x, Y+s], -1)
        w = p._win(Q.reshape(-1, 2).min(0), Q.reshape(-1, 2).max(0), 2)
        if not w: return
        m = np.zeros(p.x[w].shape, np.float32); q = .25/p.k
        for t in Q:
            v = p._win(t.min(0), t.max(0), 1)
            if not v: continue
            for i, j in ((-1, -1), (1, -1), (-1, 1), (1, 1)): p.ink[v] = np.maximum(p.ink[v], 0); g = inside(np.stack([p.x[v]+i*q, p.s[v]+j*q], -1), t); m[v[0].start-w[0].start:v[0].stop-w[0].start, v[1].start-w[1].start:v[1].stop-w[1].start] += g/4
        p.inks.append((w, np.clip(m, 0, 1)*a, np.array(color if color is not None else (.02, .02, .022), np.float32), None))
    # -- the whole skin at once
    @property
    def d(p):
        if not hasattr(p, '_d'): p._d = p.slab.edge(p.x, p.s).astype(np.float32)
        return p._d
    def tiles(p, m1, m2, step=(.8, 1.7), seed=1, keep=.62, amp=.045, where=None, width=.011, v=.85):
        """Skin sheets. All seams run along two directions (ds/dx), the ones of the jet's edges, as on real stealth aircraft."""
        rng = np.random.default_rng(seed); x = np.abs(p.x) if p.half else p.x; ids, ds = [], []
        for m in (m1, m2):
            u = p.s-m*x; b = np.cumsum(rng.uniform(*step, 200))+float(u.min())-2; i = np.searchsorted(b, u); q = math.hypot(1, m)
            ids.append(i); ds.append((np.minimum(u-b[np.maximum(i-1, 0)], b[np.minimum(i, 199)]-u)/q, (u-b[np.maximum(i-1, 0)]) < (b[np.minimum(i, 199)]-u)))
        A, B = rng.random((202, 202)), rng.random((202, 202)); (i, j), ((di, li), (dj, lj)) = ids, ds; r = max(width/2*p.k, .5); on = 1 if where is None else where(p.x, p.s)
        for d, show in ((di, A[i-li, j] < keep), (dj, B[i, j-lj] < keep)):   # a seam that is left out joins two sheets
            m = np.clip(r+.5-d*p.k, 0, 1)*show*on*(p.d > .33); p.seam = np.maximum(p.seam, m.astype(np.float32)*v); dots = np.clip(1.2-np.abs(d-.035)*p.k, 0, 1)*show*on*(p.d > .36)*(((x+p.s*1.7) % .075) < .018); p.bolt = np.maximum(p.bolt, dots.astype(np.float32)*.8*(v > .5))
        T = rng.uniform(-amp, amp, (202, 202)); p.tone *= (1+T[i, j]*on).astype(np.float32)
    def hem(p, width=.30, gap=1.05, skip=()):
        """The absorber strip along every edge, in lengths."""
        r = .006; p.seam = np.maximum(p.seam, np.clip(r*p.k+.5-np.abs(p.d-width)*p.k, 0, 1)); q = p.slab.poly; mid = 1 if p.slab.area() > 0 else -1
        for i, (a, b, w) in enumerate(p.slab.segs):
            if not w or i in skip: continue
            e = (b-a)/np.linalg.norm(b-a); n = mid*np.array([-e[1], e[0]]); L = np.linalg.norm(b-a); k = int(L/gap)
            for j in range(1, k): c = a+(b-a)*j/k; p.line([tuple(c), tuple(c+n*width)], .010, depth=.9)
    def tray(p, tr, warm=(.105, .088, .074)):
        """Heat-proof tiles and soot behind an exhaust."""
        x = np.abs(p.x) if p.half else p.x; m = tr.mask(x, p.s); u = np.clip((p.s-tr.s0)/2.6, 0, 1); f = m > .5; r = p.used; p.block(tr.box(.12))
        for q in np.arange(tr.s0+.30, p.s1, .34): p.line([(tr.c-tr.w+.05, q), (tr.c+tr.w-.05, q)], .012)
        for q in np.linspace(-tr.w, tr.w, 6)[1:-1]: p.line([(tr.c+q, tr.s0+.05), (tr.c+q, p.s1)], .010)
        p.heat = np.maximum(getattr(p, 'heat', 0), m); p.warm = np.array(warm, np.float32); h = np.clip(1-np.abs(x-tr.c)/tr.w, 0, 1); p.dirt = np.maximum(p.dirt, (m*(.72*(1-u)+.18)*(.35+.65*h**.6)).astype(np.float32))
    # -- things most jets have
    def frame(p, can, color, gap=.075):
        p.block([(0, can.s0-.2), (can.w((can.s0+can.s1)/2)+.12, (can.s0+can.s1)/2), (0, can.s1+.2)]); p.block([(x+.05, s) for x, s in can.edge]); p.band(can.edge, .07, color, .92); p.line([(x+gap, s) for x, s in can.edge[1:-1]], .012); p.bolts([(x+gap+.03, s) for x, s in can.edge[2:-2]], .06)
    def bay(p, s0, s1, w, tooth=.35, middle=True):
        p.door([(0, s0), (w/2, s0+tooth), (w, s0), (w, s1), (w/2, s1-tooth), (0, s1)], 1.03, width=.028); p.block([(0, s0-.1), (w+.08, s0-.1), (w+.08, s1+.1), (0, s1+.1)])
        if middle: p.line([(0, s0), (0, s1)], .024)
    def gear(p, x, s0, s1, w):
        q = [(x-w, s0+w*.9), (x, s0), (x+w, s0+w*.9), (x+w, s1-w*.9), (x, s1), (x-w, s1-w*.9)] if x > .01 else [(0, s0), (w, s0+w*.9), (w, s1-w*.9), (0, s1)]
        p.door(q, 1.05, width=.026); p.block(q, grow=.1)
        if x < .01: p.line([(0, s0), (0, s1)], .02)
    def fuel(p, s, color, l=1.1):
        """The tanker's plug-in place, with its guide marks."""
        p.door([(0, s), (.22, s+.25), (.22, s+l-.25), (0, s+l), (-.22, s+l-.25), (-.22, s+.25)], 1.2, sym=False); p.block([(-.3, s-.1), (.3, s-.1), (.3, s+l+.1), (-.3, s+l+.1)], sym=False)
        for k in (-1, 1): p.band([(k*.32, s-.1), (k*.32, s+l+.1)], .025, color, .8, sym=False)
    def flap(p, q, tone=1.08): p.door(q, tone, bolts=False, width=.030); p.block(q, grow=.08)
    # -- where doors may go
    def block(p, poly, sym=True, grow=0.):
        for q in p.both(poly, sym):
            q = np.array(q); c = q.mean(0); q = c+(q-c)*(1+grow); S, X = np.mgrid[0:p.used.shape[0], 0:p.used.shape[1]]; P = np.stack([(X+.5)*8/p.k+p.x0-.08, (S+.5)*8/p.k+p.s0-.08], -1); p.used |= inside(P, q)
    def free(p, poly):
        q = np.array(poly); l = resample(np.vstack([q, q[:1], q.mean(0)[None]]), .08); i = np.clip(((l[:, 1]-p.s0+.08)*p.k/8).astype(int), 0, p.used.shape[0]-1); j = np.clip(((l[:, 0]-p.x0+.08)*p.k/8).astype(int), 0, p.used.shape[1]-1)
        return not p.used[i, j].any() and (p.slab.edge(l[:, 0], l[:, 1]) > .34).all() and inside(np.stack([np.abs(l[:, 0]) if p.half else l[:, 0], l[:, 1]], -1), p.slab.poly).all()
    def scatter(p, n, slopes, seed=1, size=(.35, 1.1), sym=True, box=None):
        """Hatches whose sides follow the edges of the jet, as on real stealth aircraft. slopes: ds/dx of those edges."""
        rng = np.random.default_rng(seed); x0, x1, s0, s1 = box or (p.x0, p.x1, p.s0, p.s1)
        for _ in range(n):
            x, s = rng.uniform(max(x0, 0) if p.half and sym else x0, x1), rng.uniform(s0, s1); w, l = rng.uniform(*size)*.5, rng.uniform(*size)*.6; a, b = rng.choice(slopes), rng.choice(slopes); kind = rng.integers(4); on = abs(x) < .35 and p.half and sym
            if on: x = 0
            a = abs(a) if on else a
            if kind == 0 or on: q = [(x-w, s-l+w*a*.6), (x, s-l), (x+w, s-l+w*a*.6), (x+w, s+l-w*a*.6), (x, s+l), (x-w, s+l-w*a*.6)]                         # six sides
            elif kind == 1: q = [(x-w, s-l-w*a), (x+w, s-l+w*a), (x+w, s+l+w*b), (x-w, s+l-w*b)]                                                     # leaning
            elif kind == 2: n_ = 3; e = 2*w/n_; h = e*.5*min(abs(a), 1.2); q = [(x-w+i*e/2, s-l+(h if i % 2 else 0)) for i in range(2*n_+1)]+[(x+w-i*e/2, s+l-(h if i % 2 else 0)) for i in range(2*n_+1)]   # saw teeth
            else: h = w*min(abs(a), 1.3); q = [(x, s-h), (x+w, s), (x, s+h), (x-w, s)]                                                                # diamond
            if min(np.linalg.norm(np.subtract(c, d)) for c, d in zip(q, q[1:])) < .05 or not p.free(q): continue
            p.door(q, sym=sym and not on, tape=rng.choice([.0, .02, .03]), rng=rng, bolts=rng.random() < .75); p.block(q, sym=sym, grow=.35)
    # -- put together
    def finish(p, skin):
        """skin(page) -> colour, roughness, metal, tape colour"""
        col, rough, metal, tape = skin(p); col = np.broadcast_to(col, (p.H, p.W, 3)).astype(np.float32).copy(); rough = np.broadcast_to(np.float32(rough), (p.H, p.W)).copy(); metal = np.broadcast_to(np.float32(metal), (p.H, p.W)).copy()
        x, s = p.x, p.s; col *= p.tone[..., None]
        streak = fbm(x, s, .09, 31, 3, 22); cloud = fbm(x, s, 1.7, 37, 4); fine = fbm(x, s, .16, 41, 3)      # air rubs lengthwise, hands rub in patches
        g = p.slab.grime; col *= (1+(.13*(cloud-.5)+.10*(streak-.5)+.07*(fine-.5))*g)[..., None]; rough += (.16*(cloud-.5)+.12*(fine-.5)+.06*(streak-.5))*(.35+.65*g)
        t = p.tape*(.7+.5*fine); col = mix(col, col*1.32+.012, t); rough += .05*t
        if hasattr(p, 'heat'): v = noise(x, s, .33, 77); col = mix(col, p.warm*(.75+.6*v)[..., None], p.heat); metal = np.maximum(metal, .55*p.heat); rough = rough*(1-p.heat)+.42*p.heat
        for w, m, c, r in p.inks:
            wear = m*(.90+.10*(fine[w] > .36)); col[w] = mix(col[w], c, wear)
            if r is not None: rough[w] = rough[w]*(1-m)+r*m
        halo = blur(p.seam, 3); col *= (1-.20*np.clip(halo*1.6, 0, 1)*(.5+cloud)*(.4+.6*g))[..., None]
        col *= (1-.72*p.seam)[..., None]; col *= (1-.38*p.bolt)[..., None]; col *= (1-p.dirt*(.75+.5*(streak-.5)))[..., None]; rough += .25*p.dirt+.2*p.seam; metal *= 1-.8*np.maximum(p.seam, p.dirt*.6)
        p.high = p.high-1.0*blur(p.seam, 1)-.45*p.bolt+.22*blur(p.tape, 1)+.05*(fine-.5)
        return col, np.clip(rough, .06, 1), np.clip(metal, 0, 1)

def blur(a, n):
    for _ in range(n):
        a = (np.roll(a, 1, 0)+a*2+np.roll(a, -1, 0))/4; a = (np.roll(a, 1, 1)+a*2+np.roll(a, -1, 1))/4
    return a

class Book:
    """All pages of a jet in one square picture."""
    def __init__(b, slabs, size):
        b.size = size; b.pages = {}
        for q in slabs:
            for side in (1, -1): b.pages[q.name, side] = g = Page((q.name, side), q, side, q.poly, q.half); g.flip = side*(1 if q.half else 1 if q.name[-1] == 'L' else -1)
        lo, hi = 20., 900.
        for _ in range(40):
            k = (lo+hi)/2
            if b.pack(k): lo = k
            else: hi = k
        b.k = lo*.999; b.pack(b.k)
        for key, (x, y) in b.spot.items(): b.pages[key].open(x, y, b.k)
    def pack(b, k):
        b.spot = {}; free = [(0, 0, b.size, b.size)]
        for key, p in sorted(b.pages.items(), key=lambda q: -max(q[1].w, q[1].h)):
            w, h = int(p.w*k)+6, int(p.h*k)+6; fit = [r for r in free if r[2] >= w and r[3] >= h]
            if not fit: return False
            x, y, W, H = min(fit, key=lambda r: min(r[2]-w, r[3]-h)); b.spot[key] = (x, y); new = []
            for (a, c, d, e) in free:   # cut the taken place out of every free rectangle
                if a >= x+w or a+d <= x or c >= y+h or c+e <= y: new.append((a, c, d, e)); continue
                if a < x: new.append((a, c, x-a, e))
                if a+d > x+w: new.append((x+w, c, a+d-x-w, e))
                if c < y: new.append((a, c, d, y-c))
                if c+e > y+h: new.append((a, y+h, d, c+e-y-h))
            free = [r for i, r in enumerate(new) if r[2] > 8 and r[3] > 8 and not any(j != i and q[0] <= r[0] and q[1] <= r[1] and q[0]+q[2] >= r[0]+r[2] and q[1]+q[3] >= r[1]+r[3] and (q != r or j < i) for j, q in enumerate(new))]
        return True
    def uv(b, name, side, x, s):
        p = b.pages[name, side]; X, Y = p.px(x, s); return np.stack([X/b.size, 1-Y/b.size], -1)
    def images(b, skin, depth=1.):
        n = b.size; C = np.full((n, n, 3), .05, np.float32); R = np.full((n, n), .6, np.float32); M = np.zeros((n, n), np.float32); H = np.zeros((n, n), np.float32)
        for p in b.pages.values():
            c, r, m = p.finish(skin); w = np.s_[p.oy:p.oy+p.H, p.ox:p.ox+p.W]; C[w], R[w], M[w], H[w] = c, r, m, p.high
        g = depth*.9; dx = (np.roll(H, -1, 1)-np.roll(H, 1, 1))*g; dy = (np.roll(H, -1, 0)-np.roll(H, 1, 0))*g; q = 1/np.sqrt(dx*dx+dy*dy+1)
        N = np.stack([-dx*q, dy*q, q], -1)*.5+.5; C = np.clip(C, 0, 1); C = np.where(C <= .0031308, C*12.92, 1.055*C**(1/2.4)-.055)
        return picture('colour', C), picture('finish', np.stack([np.ones_like(R), R, M], -1), True), picture('depth', N, True)

def picture(name, a, data=False):
    h, w = a.shape[:2]; o = np.ones((h, w, 4), np.float32); o[..., :3] = a[::-1]; im = bpy.data.images.new(name, w, h, alpha=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(o.ravel()); im.update(); im.pack(); return im
