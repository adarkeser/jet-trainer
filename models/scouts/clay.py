# Sculpting: a body is a formula that says how far a point is from the skin (negative inside). Shapes melt into
# each other with join and carve, then the formula becomes a mesh. Coordinates: x right, s aft, z up, in metres.
# Blender gets (x, -s, z). Bodies are symmetric: formulas always see x >= 0.
import bpy, math
import numpy as np
import openvdb

# ---- curves
def curve(pts):
    """Smooth line through (s, value) points that never overshoots."""
    X, Y = np.array(pts, float).T; h = np.diff(X); d = np.diff(Y)/h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X)-1):
        if d[i-1]*d[i] > 0: a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    def f(x):
        x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x)-1, 0, len(h)-1); t = (x-X[i])/h[i]
        return (2*t**3-3*t**2+1)*Y[i]+(t**3-2*t**2+t)*h[i]*m[i]+(3*t**2-2*t**3)*Y[i+1]+(t**3-t**2)*h[i]*m[i+1]
    return f
def line(pts): X, Y = np.array(pts, float).T; return lambda x: np.interp(x, X, Y)
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

# ---- joining
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def join(k, *fs):
    def f(x, s, z):
        d = fs[0](x, s, z)
        for g in fs[1:]: d = smin(d, g(x, s, z), k)
        return d
    return f
def carve(k, a, *bs):
    def f(x, s, z):
        d = a(x, s, z)
        for b in bs: d = smax(d, -b(x, s, z), k)
        return d
    return f
def keep(k, a, b): return lambda x, s, z: smax(a(x, s, z), b(x, s, z), k)

# ---- shapes
def hull(rows, x0=0):
    """Rings along the body. rows: s, half width, up, down, centre z, squareness above, squareness below (2 = round)."""
    c = [curve([(r[0], r[i]) for r in rows]) for i in range(1, 7)]; a, b = rows[0][0], rows[-1][0]
    def f(x, s, z):
        w, t, d, zc, nt, nb = [k(np.clip(s, a, b)) for k in c]; dx, dz = np.abs(x-x0), z-zc; up = dz >= 0; h = np.where(up, t, d); n = np.where(up, nt, nb)
        q = np.maximum((dx/w)**n+(np.abs(dz)/h)**n, 1e-9)**(1/n); r = np.sqrt(dx*dx+dz*dz); return np.maximum(r-r/np.maximum(q, 1e-3), np.maximum(a-s, s-b))
    return f
def facets(rows, k=.03):
    """Flat panels. rows: s, z and half width of the widest line, of the top edge, and of the bottom edge."""
    c = [line([(r[0], r[i]) for r in rows]) for i in range(1, 7)]; a, b = rows[0][0], rows[-1][0]
    def f(x, s, z):
        zm, wm, zt, wt, zb, wb = [q(np.clip(s, a, b)) for q in c]
        def side(x0, z0, x1, z1): ex, ez = x1-x0, z1-z0; l = np.sqrt(ex*ex+ez*ez)+1e-9; return ((x-x0)*ez-(z-z0)*ex)/l
        return smax(smax(smax(side(wm, zm, wt, zt), -side(wm, zm, wb, zb), k), smax(z-zt, zb-z, k), k), np.maximum(a-s, s-b), k)
    return f
def capsule(a, b, ra, rb=None, flat=1.):
    """A sausage from a to b. flat squeezes it in z."""
    a, b = np.array(a, float), np.array(b, float); e = b-a; L = e@e; rb = ra if rb is None else rb
    def f(x, s, z):
        t = np.clip(((x-a[0])*e[0]+(s-a[1])*e[1]+(z-a[2])*e[2])/L, 0, 1); return np.sqrt((x-a[0]-t*e[0])**2+(s-a[1]-t*e[1])**2+((z-a[2]-t*e[2])/flat)**2)-(ra+(rb-ra)*t)
    return f
def egg(c, r):
    def f(x, s, z): p = (x-c[0])/r[0], (s-c[1])/r[1], (z-c[2])/r[2]; q = np.sqrt(p[0]**2+p[1]**2+p[2]**2); l = np.sqrt((x-c[0])**2+(s-c[1])**2+(z-c[2])**2); return l-l/np.maximum(q, 1e-3)
    return f
def brick(c, h, r):
    def f(x, s, z):
        q = [np.abs(p-c[i])-h[i]+r for i, p in enumerate((x, s, z))]; o = np.sqrt(sum(np.maximum(v, 0)**2 for v in q)); return o+np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0)-r
    return f
def sail(rows):
    """An upright fairing. rows: z, front s, back s, half width."""
    c = [curve([(r[0], r[i]) for r in rows]) for i in (1, 2, 3)]; a, b = rows[0][0], rows[-1][0]
    def f(x, s, z):
        l, t, w = [k(np.clip(z, a, b)) for k in c]; m = l+(t-l)*.38; ds = s-m; h = np.where(ds < 0, m-l, t-m); q = np.sqrt((x/w)**2+(ds/h)**2); r = np.sqrt(x*x+ds*ds); return smax(r-r/np.maximum(q, 1e-3), np.maximum(a-z, z-b), .05)
    return f
def plane(n, c): n = np.array(n, float); n /= np.linalg.norm(n); return lambda x, s, z: x*n[0]+s*n[1]+z*n[2]-c

# ---- flat outlines
def outline(pts, r=0.):
    """Distance to a polygon with rounded corners. Returns f(a, b)."""
    P = np.array(pts, float); area = .5*np.sum(P[:, 0]*np.roll(P[:, 1], -1)-np.roll(P[:, 0], -1)*P[:, 1]); P = P if area > 0 else P[::-1]
    if r:
        n = len(P); Q = []
        for i in range(n):
            u, v = P[i]-P[i-1], P[(i+1) % n]-P[i]; u, v = u/np.linalg.norm(u), v/np.linalg.norm(v); nu, nv = np.array([-u[1], u[0]]), np.array([-v[1], v[0]]); Q.append(P[i]+(nu+nv)*r/max(1+nu@nv, .2))
        P = np.array(Q)
    def f(a, b):
        a, b = np.broadcast_arrays(a, b); d = np.full(a.shape, 1e9, np.float32); s = np.zeros(a.shape, bool)
        for (x0, y0), (x1, y1) in zip(P, np.roll(P, -1, 0)):
            ex, ey = x1-x0, y1-y0; t = np.clip(((a-x0)*ex+(b-y0)*ey)/max(ex*ex+ey*ey, 1e-12), 0, 1); d = np.minimum(d, (a-x0-t*ex)**2+(b-y0-t*ey)**2)
            if y0 != y1: s ^= ((y0 > b) != (y1 > b)) & (a < (x1-x0)*(b-y0)/(y1-y0)+x0)
        return np.where(s, -1, 1)*np.sqrt(d)-r
    return f
def side(pts, r=.05): g = outline(pts, r); return lambda x, s, z: g(s, z)          # a window seen from the side
def top(pts, r=.05, z0=-9): g = outline(pts, r); return lambda x, s, z: np.maximum(g(s, x), z0-z)   # one seen from above: (s, x)
def slot(pts, r, a, b): g = outline(pts, r); return lambda x, s, z: np.maximum(g(s, z), np.maximum(a-x, x-b))

# ---- mesh
def surface(f, lo, hi, cell, level=0., tris=None):
    """lo, hi: corners of the box around the shape, x from 0. Returns points (x, s, z) and triangles."""
    X, S, Z = [np.arange(l, h+cell, cell, dtype=np.float32) for l, h in zip((cell/2, lo[1], lo[2]), hi)]; A = np.empty((len(X), len(S), len(Z)), np.float32)
    for i in range(0, len(S), 48): A[:, i:i+48] = f(X[:, None, None], S[None, i:i+48, None], Z[None, None])
    A = np.clip(A-level, -4*cell, 4*cell); g = openvdb.FloatGrid(4*cell); g.copyFromArray(np.concatenate([A[::-1], A]).astype(np.float32)); del A
    r = g.convertToPolygons(0., 0.); P, T, Q = r[0], np.asarray(r[1]).reshape(-1, 3), np.asarray(r[2]).reshape(-1, 4); V = np.asarray(P, float)*cell+[-(len(X)-.5)*cell, S[0], Z[0]]
    F = np.vstack([T, Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]).astype(int)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; N = np.cross(b-a, c-a); G = grad(f, (a+b+c)/3, cell/2)
    if (N*G).sum() < 0: F = F[:, ::-1]
    V = settle(f, V, cell, level)
    if tris and len(F) > tris:
        me = bpy.data.meshes.new('t'); me.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris/len(F)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); V = np.array([v.co for v in e.vertices]); e.calc_loop_triangles(); F = np.array([t.vertices[:] for t in e.loop_triangles]); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        V = settle(f, V, cell, level)
    return V, F
def val(f, P): return f(np.abs(P[..., 0]), P[..., 1], P[..., 2])
def grad(f, P, h=.004):
    G = np.stack([val(f, P+e)-val(f, P-e) for e in np.eye(3)*h], -1)/(2*h); return G
def settle(f, V, cell, level=0.):
    for _ in range(3): d = val(f, V)-level; G = grad(f, V); V = V-np.clip(d/np.maximum((G*G).sum(-1), .2), -cell, cell)[:, None]*G
    return V
def split(V, F, g):
    """Cuts triangles along g = 0. Returns points, triangles, and which triangles are inside (g < 0)."""
    d = (g(np.abs(V[:, 0]), V[:, 1], V[:, 2]) if g else V[:, 0]).astype(float); d[np.abs(d) < 1e-7] = 1e-7; neg = d < 0; k = neg[F]; n = k.sum(1); whole = (n == 0) | (n == 3); C = F[~whole]
    if not len(C): return V, F, neg[F[:, 0]]
    kc = k[~whole]; odd = np.where(kc.sum(1) == 1, kc.argmax(1), (~kc).argmax(1)); i = np.arange(len(C)); a, b, c = C[i, odd], C[i, (odd+1) % 3], C[i, (odd+2) % 3]
    E = np.sort(np.vstack([np.c_[a, b], np.c_[a, c]]), 1); U, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.reshape(-1); p, q = U.T; t = d[p]/(d[p]-d[q])
    for _ in range(3 if g else 0):   # find the real crossing on the edge
        M = V[p]+(V[q]-V[p])*t[:, None]; e = g(np.abs(M[:, 0]), M[:, 1], M[:, 2]); t = np.clip(t+e/(d[p]-d[q]), .001, .999)
    new = V[p]+(V[q]-V[p])*t[:, None]; ab, ac = inv[:len(C)]+len(V), inv[len(C):]+len(V)
    G = np.vstack([F[whole], np.c_[a, ab, ac], np.c_[ab, b, c], np.c_[ab, c, ac]]); s = np.r_[neg[F[whole][:, 0]], neg[a], ~neg[a], ~neg[a]]; return np.vstack([V, new]), G, s

def finer(V, F, g, size=.10):
    """Quarters the triangles that touch the edge g = 0 until they are small, so a cut along it comes out clean."""
    while True:
        T = V[F]; e = np.linalg.norm(T-np.roll(T, 1, 1), axis=2).max(1); M = T.mean(1); q = np.concatenate([T, (T+np.roll(T, 1, 1))/2, M[:, None]], 1); d = np.abs(g(np.abs(q[..., 0]), q[..., 1], q[..., 2])).min(1); i = (e > size) & (d < e*.36)
        if not i.any(): return V, F
        a, b, c = F[i].T; E = np.sort(np.vstack([np.c_[a, b], np.c_[b, c], np.c_[c, a]]), 1); U, k = np.unique(E, axis=0, return_inverse=True); ab, bc, ca = k.reshape(3, -1)+len(V)
        V = np.vstack([V, V[U].mean(1)]); F = np.vstack([F[~i], np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]])

def normals(f, V, F, pull=.12):
    """Shading from the formula, a little inside each triangle, so soft curves stay soft and edges stay sharp."""
    T = V[F]; q = T+(T.mean(1, keepdims=True)-T)*pull; G = grad(f, q, .003); return G/np.maximum(np.linalg.norm(G, axis=-1, keepdims=True), 1e-9)

class Skin:
    """The finished body cut into pieces. cuts: list of (piece, formula, lift). Each takes what is left of the skin.
    A piece called 'score' only adds corners along its line: put it before a narrow strip, which would be missed between corners."""
    def __init__(b, f, lo, hi, cell=.018, tris=26000, cuts=()):
        b.f = f; V, F = surface(f, lo, hi, cell, tris=tris); b.parts = {}; V, F, _ = split(V, F, None)   # corners along the middle, so narrow posts there are not missed
        for name, g, lift in cuts:
            V, F, s = split(V, F, g)
            if name == 'score': continue
            if s.any(): b.parts.setdefault(name, []).append((V, F[s], lift))
            F = F[~s]
        b.parts['skin'] = [(V, F, 0.)]
    def pieces(b):
        for name, ps in b.parts.items():
            for V, F, lift in ps:
                ids, G = np.unique(F, return_inverse=True); G = G.reshape(-1, 3); v = settle(b.f, V[ids], .01); N = normals(b.f, v, G)
                if lift: g = grad(b.f, v); v = v+g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)*lift
                yield name, v, G, N
