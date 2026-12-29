# Shape tools for the fleet. A jet is one skin: an outline seen from above, a height over it and a depth under it.
# Coordinates: x right, s aft, z up, in metres. In Blender that is (x, -s, z).
import bpy, math
import numpy as np
from mathutils.geometry import delaunay_2d_cdt

CELL = .10   # size of the triangles. build.py makes it smaller for pictures

# ---- curves and blends
def curve(*pts):
    """Smooth line through (s, value) points that never overshoots."""
    X, Y = np.array(pts, float).T; h = np.diff(X); d = np.diff(Y)/h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X)-1):
        if d[i-1]*d[i] > 0:
            a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    def f(x):
        x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x)-1, 0, len(h)-1); t = (x-X[i])/h[i]
        return (2*t**3-3*t**2+1)*Y[i]+(t**3-2*t**2+t)*h[i]*m[i]+(3*t**2-2*t**3)*Y[i+1]+(t**3-t**2)*h[i]*m[i+1]
    return f
def smooth(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def smax(*v, k=4): return sum(np.maximum(q, 0)**k for q in v)**(1/k)
def dome(u, p=2, q=.8): return np.clip(1-np.abs(u)**p, 0, 1)**q            # round hump with an edge at u = 1
def bell(u, flat=0): return 1-smooth(flat, 1, np.abs(u))                    # hump that flows into what is around it
def foil(c): c = np.clip(c, 0, 1); return c**.55*(1-c)**.95/.4697           # wing section, highest at a third
def wing(le, te, ratio):
    """le, te: ((x, s), (x, s)) lines the section hangs on; ratio: thickness of (root, tip)"""
    (x0, a0), (x1, a1) = le; (x2, b0), (x3, b1) = (te if not callable(te) else ((0, 0), (1, 0)))
    def f(x, s):
        l = a0+(x-x0)*(a1-a0)/(x1-x0); t = te(x) if callable(te) else b0+(x-x2)*(b1-b0)/(x3-x2); c = np.maximum(t-l, .2); q = np.clip((x-x0)/(x1-x0), 0, 1)
        return (ratio[0]+(ratio[1]-ratio[0])*q)*c/2*foil((s-l)/c)
    return f

# ---- flat geometry
def seg_dist(P, A, B):
    e = B-A; t = np.clip(((P[..., 0]-A[0])*e[0]+(P[..., 1]-A[1])*e[1])/max(e@e, 1e-12), 0, 1)
    return np.hypot(P[..., 0]-A[0]-t*e[0], P[..., 1]-A[1]-t*e[1])
def inside(P, poly):
    poly = np.asarray(poly, float); r = np.zeros(P.shape[:-1], bool); x, y = P[..., 0], P[..., 1]
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        if y0 != y1: r ^= ((y0 > y) != (y1 > y)) & (x < (x1-x0)*(y-y0)/(y1-y0)+x0)
    return r
def resample(line, step):
    out = [np.array(line[0], float)]
    for a, b in zip(line, line[1:]):
        a, b = np.array(a, float), np.array(b, float); n = max(1, int(math.ceil(np.linalg.norm(b-a)/step))); out += [a+(b-a)*i/n for i in range(1, n+1)]
    return np.array(out)

MATS = {}
def mat(name, color=(.5, .5, .5), rough=.6, metal=0, **k):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    MATS[name] = m; return m

def emit(name, V, F, material, normals=None, uv=None):
    """V: (x, s, z), F: corners. normals and uv are per corner, in the same order."""
    me = bpy.data.meshes.new(name); V = np.asarray(V, float); me.from_pydata(np.c_[V[:, 0], -V[:, 1], V[:, 2]].tolist(), [], [tuple(int(i) for i in f) for f in F])
    if uv is not None: me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    me.shade_smooth(); me.materials.append(material)
    if normals is not None: N = np.asarray(normals, float); me.normals_split_custom_set(np.c_[N[:, 0], -N[:, 1], N[:, 2]].tolist())
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def loft(name, rings, material, closed=True, mirror=False, angle=35, inward=False, caps=(False, False), uv=None):
    """Skin over rings of points. mirror adds the other side. uv(i, j) gives a place on the picture."""
    import bmesh
    n = len(rings[0]); V = np.array([p for r in rings for p in r], float); F = []
    for i in range(len(rings)-1):
        for j in range(n if closed else n-1): k = (j+1) % n; F.append((i*n+j, i*n+k, (i+1)*n+k, (i+1)*n+j))
    if caps[0]: F.append(tuple(range(n)))
    if caps[1]: F.append(tuple((len(rings)-1)*n+j for j in range(n)))
    out = []
    for side in ((1, -1) if mirror else (1,)):
        me = bpy.data.meshes.new(name); me.from_pydata([(side*x, -s, z) for x, s, z in V], [], F)
        if uv:
            L = me.uv_layers.new(name='UVMap').data
            for p in me.polygons:
                js = [me.loops[l].vertex_index % n for l in p.loop_indices]; wrap = closed and max(js)-min(js) > n/2
                for l, j in zip(p.loop_indices, js): L[l].uv = uv(me.loops[l].vertex_index//n, j+(n if wrap and j < n/2 else 0))
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        c = sum((v.co for v in bm.verts), bm.verts[:][0].co*0)/len(bm.verts); vol = sum((f.calc_center_median()-c).dot(f.normal)*f.calc_area() for f in bm.faces)
        if (vol < 0) != inward: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.materials.append(material)
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); out.append(o)
    return out

# ---- the skin
class Slab:
    grime = 1.   # how worn the paint is
    round = .975   # neighbours closer than this share one normal. Flat-faced jets need nearly 1
    """line: (x, s, bevel) corners. The bevel is how far in from that edge the skin reaches its full height; 0 leaves the edge open.
    half: the line starts and ends on x = 0 and the other side is mirrored. up, lo: height over and depth under the middle (camber).
    cut: name -> (side, polygon, height or None, material), pieces of skin with a height of their own (cowls) or another material (glass)."""
    def __init__(b, name, line, up, lo=None, camber=None, half=True, creases=(), creases_lo=(), cut=None, place=None, fine=(), rim=.008, power=2):
        b.name, b.half, b.rim, b.power = name, half, rim, power; b.line = [tuple(p) for p in line]; b.poly = np.array([p[:2] for p in line], float)
        b.up, b.lo, b.camber = up, lo or up, camber or (lambda x, s: 0*x); b.creases = {1: list(creases), -1: list(creases_lo)}; b.cut = cut or {}; b.place, b.fine = place, fine
        n = len(b.line); b.segs = [(b.poly[i], b.poly[(i+1) % n], b.line[i][2]) for i in range(n-1 if half else n)]
    def fade(b, x, s):
        P = np.stack([x, s], -1); u = np.full(np.shape(x), 1.)
        for A, B, w in b.segs:
            if w: u = np.minimum(u, seg_dist(P, A, B)/w)
        return 1-(1-np.clip(u, 0, 1))**b.power
    def edge(b, x, s):
        P = np.stack([np.abs(x) if b.half else x, s], -1); return np.min([seg_dist(P, A, B) for A, B, w in b.segs if w], 0)
    def z(b, x, s, side=1, f=None):
        """Height of the skin. side 1 is the top, -1 the bottom."""
        x, s = np.asarray(x, float), np.asarray(s, float); ax = np.abs(x) if b.half else x
        return b.camber(ax, s)+side*(b.rim+(f or (b.up if side > 0 else b.lo))(ax, s)*b.fade(ax, s))
    def surface(b, side):
        cell = CELL; O = b.poly; closed = np.vstack([O, O[:1]]); lo, hi = O.min(0), O.max(0)
        cuts = {k: v for k, v in b.cut.items() if v[0] == side}
        lines = [resample(closed, cell*.8)]+[resample(l, cell*.6) for l in b.creases[side]]+[resample(list(v[1])+[v[1][0]], cell*.5) for v in cuts.values()]
        def grid(c, off=0):
            r = c*.866; Y = np.arange(lo[1]+off, hi[1], r); X = np.arange(lo[0]+off, hi[0], c); g = np.stack(np.meshgrid(X, Y), -1); g[1::2, :, 0] += c/2; return g.reshape(-1, 2)
        G = grid(cell); H = grid(cell/2, cell*.21); d = np.min([seg_dist(H, A, B)-(w or .1)*.8 for A, B, w in b.segs], 0) < 0
        for (x, s, r) in b.fine: d |= np.hypot(H[:, 0]-x, H[:, 1]-s) < r
        near = np.zeros(len(H), bool)
        for v in cuts.values(): near |= inside(H, v[1])
        H = H[d | near]; P = np.vstack([G, H]); P = P[inside(P, O)]
        gap = np.full(len(P), 9.)
        for l in lines:
            for i in range(0, len(l)-1):
                m = (np.abs(P[:, 0]-l[i, 0]) < cell*2) & (np.abs(P[:, 1]-l[i, 1]) < cell*2)
                if m.any(): gap[m] = np.minimum(gap[m], seg_dist(P[m], l[i], l[i+1]))
        P = P[gap > cell*.3]; pts, E = [], []
        for l in lines: n = len(pts); pts += l.tolist(); E += [(n+i, n+i+1) for i in range(len(l)-1)]
        pts += P.tolist(); r = delaunay_2d_cdt(pts, E, [], 0, 1e-4, False)
        V = np.array([tuple(v) for v in r[0]]); F = np.array([f for f in r[2] if len(f) == 3]); T = V[F]; c = T.mean(1)
        area = .5*((T[:, 1, 0]-T[:, 0, 0])*(T[:, 2, 1]-T[:, 0, 1])-(T[:, 2, 0]-T[:, 0, 0])*(T[:, 1, 1]-T[:, 0, 1])); keep = inside(c, O) & (np.abs(area) > 1e-8)
        F, c, area = F[keep], c[keep], area[keep]; F[area < 0] = F[area < 0][:, ::-1]
        part = np.zeros(len(F), int)
        for i, v in enumerate(cuts.values()): part[inside(c, v[1])] = i+1
        return V, F, part, [None]+list(cuts.items())
    def build(b, uv, materials):
        """uv(name, side, mirrored, x, s) -> places on the picture. Returns the objects by material."""
        bag = {}
        for side in (1, -1):
            V, F, part, cuts = b.surface(side)
            for i, cut in enumerate(cuts):
                f = F[part == i]
                if not len(f): continue
                name, (_, _, fn, m) = cut if cut else ('skin', (0, 0, None, 'skin'))
                if m is None: continue   # a hole
                ids, f = np.unique(f, return_inverse=True); f = f.reshape(-1, 3); v = V[ids]; z = lambda x, s: b.z(x, s, side, fn)
                P = np.c_[v, z(v[:, 0], v[:, 1])]; mid = v[f].mean(1)[:, None]; q = v[f]+(mid-v[f])*.10; h = 3e-4   # normals come from the formula, a little inside each triangle so creases stay sharp
                gx = (z(q[..., 0]+h, q[..., 1])-z(q[..., 0]-h, q[..., 1]))/(2*h); gs = (z(q[..., 0], q[..., 1]+h)-z(q[..., 0], q[..., 1]-h))/(2*h)
                if b.half and b.round < .99: gx = np.where(np.abs(v[f][..., 0]) < 1e-6, 0, gx)
                N = np.stack([-gx, -gs, np.ones_like(gx)], -1)*side; N /= np.linalg.norm(N, axis=-1, keepdims=True)
                avg = np.zeros((len(v), 3)); np.add.at(avg, f, N); avg /= np.maximum(np.linalg.norm(avg, axis=1, keepdims=True), 1e-9)
                worst = np.ones(len(v)); np.minimum.at(worst, f, (N*avg[f]).sum(-1)); soft = worst[f] > b.round; N = np.where(soft[..., None], avg[f], N)
                if side > 0: f, N = f[:, ::-1], N[:, ::-1]       # corners run the other way in Blender, where aft is -y
                for mirror in ((False, True) if b.half else (False,)):
                    p, n, g = P.copy(), N.copy(), f
                    if mirror: p[:, 0] *= -1; n[..., 0] *= -1; g, n = g[:, ::-1], n[:, ::-1]
                    U = uv(b.name, side, p[g][..., 0], p[g][..., 1])
                    bag.setdefault(m, []).append((p, g, n, U))
        rim = []   # the narrow edge between top and bottom
        for A, B, w in b.segs:
            if not w: continue
            l = resample([A, B], CELL*.8); t, d = b.z(l[:, 0], l[:, 1], 1), b.z(l[:, 0], l[:, 1], -1); e = B-A; nn = np.array([-e[1], e[0], 0]) if b.area() > 0 else np.array([e[1], -e[0], 0]); nn = -nn/max(np.linalg.norm(nn), 1e-9)
            for mirror in ((1, -1) if b.half else (1,)):
                n = len(l); p = np.vstack([np.c_[l, t], np.c_[l, d]]); p[:, 0] *= mirror; f = np.array([q for i in range(n-1) for q in ((i, i+1, n+i+1), (i, n+i+1, n+i))]); k = nn*[mirror, 1, 1]
                a, bb, c = p[f[0]]; g = np.cross(bb-a, c-a)*[1, 1, 1]
                if g@k > 0: f = f[:, ::-1]
                rim.append((p, f, np.broadcast_to(k, (*f.shape, 3)), uv(b.name, 1, p[f][..., 0], p[f][..., 1])))
        bag.setdefault('skin', []).extend(rim); out = {}
        for m, parts in bag.items():
            n = 0; VV, FF, NN, UU = [], [], [], []
            for p, f, k, u in parts: VV.append(p); FF.append(f+n); NN.append(k.reshape(-1, 3)); UU.append(u.reshape(-1, 2)); n += len(p)
            VV, FF, NN = np.vstack(VV), np.vstack(FF), np.vstack(NN)
            if b.place:
                O = b.place(np.zeros((1, 3)))[0]; M = b.place(np.eye(3))-O; NN = b.place(NN)-O; VV = b.place(VV)
                if np.linalg.det(M) < 0: FF = FF[:, ::-1]; NN = NN.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3); UU = [np.vstack(UU).reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2)]
            out[m] = emit(f'{b.name}_{m}', VV, FF, materials[m], NN, np.vstack(UU))
        return out
    def area(b): x, y = b.poly.T; return .5*np.sum(x*np.roll(y, -1)-np.roll(x, -1)*y)

def tilt(x, z, cant, side=1):
    """Stands a slab up: its x runs along the fin, cant degrees out from vertical."""
    c, k = math.radians(cant), side
    def f(P):
        u, a, t = P[:, 0], P[:, 1], P[:, 2]; return np.c_[k*(x+u*math.sin(c)+t*math.cos(c)), a, z+u*math.cos(c)-t*math.sin(c)]
    return f

def soft_plus(q): return .5*(q+np.sqrt(q*q+.006))
class Cowl:
    """A box or blister that stands off the skin, open at its lip. poly: corners, the first `lip` of them along the opening.
    h: how far it stands off (a curve along s). ramp: how wide its side walls are."""
    def __init__(c, base, poly, lip, h, ramp=.16, soft=1.7, flat=None):
        c.base, c.poly, c.h, c.ramp, c.soft, c.flat = base, [tuple(q) for q in poly], h, ramp, soft, flat; c.lip = c.poly[:lip]; n = len(poly)
        c.sides = [(np.array(poly[i], float), np.array(poly[(i+1) % n], float)) for i in range(lip-1, n) if abs(poly[i][0])+abs(poly[(i+1) % n][0]) > 1e-9]
        def mitre(i):
            a, b, d = (np.array(poly[j % n], float) for j in (i-1, i, i+1)); u, w = (b-a)/np.linalg.norm(b-a), (d-b)/np.linalg.norm(d-b); q = c.turn(); nu, nw = q*np.array([-u[1], u[0]]), q*np.array([-w[1], w[0]])
            fa, fb = any(np.allclose(a, s[0]) and np.allclose(b, s[1]) for s in c.sides), any(np.allclose(b, s[0]) and np.allclose(d, s[1]) for s in c.sides)
            ra, rb = ramp*fa, ramp*fb; M = np.array([nu, nw]); return b+(np.linalg.solve(M, [ra, rb]) if abs(np.linalg.det(M)) > .05 else nu*max(ra, rb))
        c.inner = [tuple(mitre(i)) for i in range(n)]
        c.creases = [[c.inner[i], c.inner[(i+1) % n]] for i in range(lip-1, n)]+[[c.poly[i], c.inner[i]] for i in range(n) if np.linalg.norm(np.subtract(c.poly[i], c.inner[i])) > .01]
    def turn(c): x, y = np.array(c.poly, float).T; return 1 if np.sum(x*np.roll(y, -1)-np.roll(x, -1)*y) > 0 else -1
    def __call__(c, x, s):
        P = np.stack([x, s], -1); u = np.clip(np.min([seg_dist(P, a, b) for a, b in c.sides], 0)/c.ramp, 0, 1); b = c.base(x, s); r = 1-(1-u)**c.soft
        return b+(c.h(s) if c.flat is None else soft_plus(c.flat(x, s)-b))*r

class Trough:
    """A tray the exhaust runs out over: open to the back, with the engine's slot in its front wall. c: middle, w: half width."""
    def __init__(t, c, w, s0, floor, end): t.c, t.w, t.s0, t.floor, t.end = c, w, s0, floor, end; t.name = f'slot{c:.1f}'
    def mask(t, x, s): return np.clip((s-t.s0)/.05, 0, 1)*np.clip((t.w-np.abs(x-t.c))/.04, 0, 1)
    def __call__(t, f, x, s): m = t.mask(x, s); return f*(1-m)+np.minimum(f, t.floor(s))*m
    def box(t, g=0): a = max(t.c-t.w-g, 0); return [(a, t.s0-g), (t.c+t.w+g, t.s0-g), (t.c+t.w+g, t.end), (a, t.end)]
    @property
    def creases(t):
        k = [q for q in (-1, 1) if t.c+q*t.w > .01]; a = max(t.c-t.w, 0); b = max(t.c-t.w+.04, 0); return [[(t.c+q*(t.w-d), t.s0), (t.c+q*(t.w-d), t.end)] for q in k for d in (0, .04)]+[[(a, t.s0), (t.c+t.w, t.s0)], [(b, t.s0+.05), (t.c+t.w-.04, t.s0+.05)]]
    @property
    def hole(t): a = max(t.c-t.w+.07, 0); b = t.c+t.w-.07; return {t.name: (1, [(a, t.s0+.004), (b, t.s0+.004), (b, t.s0+.045), (a, t.s0+.045)], None, None)}

class Facets:
    """A top made of flat faces. points: name -> (x, s, z); edges: the folds between them."""
    def __init__(f, points, edges):
        from mathutils.geometry import delaunay_2d_cdt
        n = list(points); f.P = np.array([points[k] for k in n], float); f.folds = [[points[a][:2], points[b][:2]] for a, b in edges]
        r = delaunay_2d_cdt([tuple(q[:2]) for q in f.P], [(n.index(a), n.index(b)) for a, b in edges], [], 0, 1e-6, True); V = np.array([tuple(v) for v in r[0]]); ids = [o[0] for o in r[3]]; f.T = [(V[list(t)], f.P[[ids[i] for i in t], 2]) for t in r[2]]
    def find(f, x, s):
        x, s = np.broadcast_arrays(np.asarray(x, float), np.asarray(s, float)); z, best, k = np.zeros(x.shape), np.full(x.shape, -9.), np.zeros(x.shape, int)
        for i, (t, h) in enumerate(f.T):
            (x0, y0), (x1, y1), (x2, y2) = t; d = (y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
            if abs(d) < 1e-9: continue
            a = ((y1-y2)*(x-x2)+(x2-x1)*(s-y2))/d; b = ((y2-y0)*(x-x2)+(x0-x2)*(s-y2))/d; c = 1-a-b; m = np.minimum(np.minimum(a, b), c); w = m > best; best = np.where(w, m, best); z = np.where(w, a*h[0]+b*h[1]+c*h[2], z); k = np.where(w, i, k)
        return z, k
    def __call__(f, x, s): return f.find(x, s)[0]
