# Shape tools for the strike jets. x = right, s = metres aft (three.js z), z = up. Blender gets (x, -s, z).
# A body is a field: a function that is negative inside and positive outside, in metres. Fields melt into each
# other with a chosen radius, so wings, engines and body flow together like on a real aircraft. Thin wings are
# built exactly and only their roots come from the field.
import bpy, bmesh, math
from mathutils import Vector
import numpy as np
import openvdb

F = np.float32
CELL = .026          # size of the measuring grid. build.py makes it coarser for quick looks
ZONES = []           # names of painted areas, see zone()
def zone(name):
    if name not in ZONES: ZONES.append(name)
    return ZONES.index(name)

# ---- curves
def curve(*pts):
    """Smooth line through (s, value) points that never overshoots."""
    X, Y = np.array(pts, float).T; h = np.diff(X); d = np.diff(Y)/h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X)-1):
        if d[i-1]*d[i] > 0: a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    def f(x):
        x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x)-1, 0, len(h)-1); t = (x-X[i])/h[i]; a, b = t*t, t*t*t
        return ((2*b-3*a+1)*Y[i]+(b-2*a+t)*h[i]*m[i]+(3*a-2*b)*Y[i+1]+(b-a)*h[i]*m[i+1]).astype(F) if isinstance(x, np.ndarray) else float((2*b-3*a+1)*Y[i]+(b-2*a+t)*h[i]*m[i]+(3*a-2*b)*Y[i+1]+(b-a)*h[i]*m[i+1])
    return f
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

# ---- fields
class Tube:
    """A body along s. rows: s, half width, height above z, depth below z, z, squareness [, squareness below].
    2 is an ellipse, 4 a soft box, 1.5 a diamond. nose, tail: metres over which the ends round off."""
    def __init__(t, rows, x=0., nose=0., tail=0.):
        t.rows = rows; t.s0, t.s1 = rows[0][0], rows[-1][0]; t.nose, t.tail = nose, tail; c = list(zip(*[r if len(r) > 6 else (*r, r[5]) for r in rows]))
        t.f = [curve(*zip(c[0], k)) for k in c[1:]]; t.x = x if callable(x) else (lambda s: x)
    def at(t, s):
        s = np.asarray(s, F); w, u, d, z, n, m = [np.asarray(f(np.atleast_1d(s))) for f in t.f]; e = 1.
        if t.nose: q = np.clip((s-t.s0)/t.nose, 1e-4, 1); e = e*np.sqrt(1-(1-q)**2)
        if t.tail: q = np.clip((t.s1-s)/t.tail, 1e-4, 1); e = e*np.sqrt(1-(1-q)**2)
        return np.maximum(w*e, .002), np.maximum(u*e, .002), np.maximum(d*e, .002), z, n, m
    def __call__(t, x, s, z):
        q = np.clip(s, t.s0, t.s1); w, u, d, c, n, m = t.at(q); X = np.abs(x-t.x(q)); Z = z-c; up = Z > 0; h = np.where(up, u, d); n = np.where(up, n, m); Z = np.abs(Z)
        a, b = np.maximum(X/w, 1e-5), np.maximum(Z/h, 1e-5); r = (a**n+b**n)**(1/n); g = r**(1-n)*np.hypot(a**(n-1)/w, b**(n-1)/h); e = (r-1)/np.maximum(g, 1e-3); o = np.abs(s-q)
        return np.where(o > 0, np.hypot(np.maximum(e, 0), o), e).astype(F)
    def ring(t, s, count=48, a0=0., a1=2*math.pi, grow=0.):
        """Points round the section. Angle 0 is the right side, a quarter turn is the top."""
        w, u, d, c, n, m = [float(np.ravel(v)[0]) for v in t.at(s)]; w, u, d = w+grow, u+grow, d+grow; out = []
        for a in np.linspace(a0, a1, count, endpoint=a1-a0 < 6.28):
            C, S = math.cos(a), math.sin(a); e = n if S >= 0 else m; out.append((float(t.x(s))+w*math.copysign(abs(C)**(2/e), C), float(s), c+(u if S >= 0 else d)*math.copysign(abs(S)**(2/e), S)))
        return out

def _section(thick, camber, sharp):
    """Half thickness and middle line of a wing section, for places 0 to 1 along the chord. sharp: .5 is a round nose, .8 a thin one."""
    top = (lambda p: p**sharp*(1-p)**1.05)(sharp/(sharp+1.05)); y = lambda c: thick/2*np.maximum(c, 0)**sharp*np.maximum(1-c, 0)**1.05/top+.0022*c
    return y, lambda c: camber*4*c*(1-c)*(1.25-.5*c)
class Wing:
    """Any thin surface. secs: (u, leading edge s, trailing edge s, lift h, thickness ratio) from root to tip.
    at: (x, z) of the root, turn: degrees the span leans up from level (0 a wing, 90 an upright fin)."""
    def __init__(w, name, secs, at=(0, 0), turn=0., camber=.012, sharp=.52, tip=.06, rake=.5):
        w.name, w.secs, w.o, w.camber, w.tip, w.rake = name, [tuple(q) for q in secs], at, camber, tip, rake; w.c, w.q = math.cos(math.radians(turn)), math.sin(math.radians(turn)); U = [q[0] for q in secs]
        lin = lambda i: (lambda u: np.interp(u, U, [q[i] for q in secs]).astype(F) if isinstance(u, np.ndarray) else float(np.interp(u, U, [q[i] for q in secs]))); w.le, w.te, w.th = lin(1), lin(2), lin(4); w.h = curve(*[(q[0], q[3]) for q in secs]) if len(secs) > 2 else lin(3)
        w.u0, w.u1 = U[0], U[-1]; w.t0 = max(q[4] for q in secs); w.y, w.m = _section(w.t0, camber, sharp); w.grid = None
    def put(w, u, s, t): t = t+w.h(u); return (w.o[0]+u*w.c-t*w.q, s, w.o[1]+u*w.q+t*w.c)
    def local(w, x, z): dx, dz = x-w.o[0], z-w.o[1]; u = dx*w.c+dz*w.q; return u, -dx*w.q+dz*w.c-w.h(np.clip(u, w.u0, w.u1))
    def _table(w):
        c = (1-np.cos(np.linspace(0, math.pi, 70)))/2; P = np.r_[np.c_[c, w.m(c)+w.y(c)], np.c_[c, w.m(c)-w.y(c)][::-1]]; w.nc, w.nz = 420, 260; C, Z = np.meshgrid(np.linspace(-.5, 1.5, w.nc), np.linspace(-.6, .6, w.nz)); d = np.full(C.shape, 9.)
        for a, b in zip(P, np.roll(P, -1, 0)):
            e = b-a; t = np.clip(((C-a[0])*e[0]+(Z-a[1])*e[1])/max(e@e, 1e-12), 0, 1); d = np.minimum(d, np.hypot(C-a[0]-t*e[0], Z-a[1]-t*e[1]))
        q = np.clip(C, 0, 1); w.grid = np.where((C > 0) & (C < 1) & (np.abs(Z-w.m(q)) < w.y(q)), -d, d).astype(F)
    def __call__(w, x, s, z):
        if w.grid is None: w._table()
        u, t = w.local(x, z); v = np.clip(u, w.u0, w.u1); a, b = w.le(v), w.te(v); C = b-a; k = w.t0/w.th(v)
        i = np.clip(((s-a)/C+.5)/2*(w.nc-1), 0, w.nc-1.01); j = np.clip((t/C*k+.6)/1.2*(w.nz-1), 0, w.nz-1.01); i0, j0 = i.astype(int), j.astype(int); fi, fj = i-i0, j-j0; g = w.grid
        d = ((g[j0, i0]*(1-fi)+g[j0, i0+1]*fi)*(1-fj)+(g[j0+1, i0]*(1-fi)+g[j0+1, i0+1]*fi)*fj)*C; far = np.maximum(np.maximum(np.abs(t)-.6*C/k, 0), np.maximum(np.maximum(a-.5*C-s, s-b-.5*C), 0)); d = d+far
        return np.maximum(d, np.maximum(w.u0-u, u-w.u1)).astype(F)

def melt(a, b, k):
    k = np.maximum(k, 1e-4)
    h = np.maximum(k-np.abs(a-b), 0)/k; return np.minimum(a, b)-h*h*k*.25
def carve(a, b, k): return -melt(-a, b, k)      # a without b
class Frame:
    """The whole airframe. body(field, melting radius), wing(Wing, radius), cut(field, edge radius)."""
    def __init__(f): f.parts, f.wings, f.cuts, f.hidden = [], [], [], []
    def body(f, field, k=.15): f.parts.append((field, k)); return field
    def wing(f, w, k=.18): f.wings.append((w, k)); return w
    def cut(f, field, k=.03): f.cuts.append((field, k)); return field
    def solid(f, x, s, z, skip=None):
        d = None
        for g, k in f.parts: d = g(x, s, z) if d is None else melt(d, g(x, s, z), k(s) if callable(k) else k)      # k: metres, or a curve along s
        return d
    def __call__(f, x, s, z):
        x = np.abs(x); d = f.solid(x, s, z)
        for w, k in f.wings: d = melt(d, np.maximum(w(x, s, z), d-(k+.14)), k)
        for c, k in f.cuts: d = carve(d, c(x, s, z), k)
        return d
    def lone(f, x, s, z):
        """True where the skin is only the wing itself: that part is built exactly somewhere else."""
        x = np.abs(x); d = f.solid(x, s, z); out = np.zeros(d.shape, bool)
        for w, k in f.wings: out |= (d > k+.075) & (w(x, s, z) < .02)
        for h in f.hidden: out |= h(x, s, z)
        return out
    def tuck(f, x, s, z):
        """How far the last bit of skin dips into the wing, so no step shows where the exact wing takes over."""
        x = np.abs(x); d = f.solid(x, s, z); t = np.zeros(d.shape, F)
        for w, k in f.wings: t = np.maximum(t, np.where(np.abs(w(x, s, z)) < .02, np.clip((d-k)/.05, 0, 1), 0))
        return t
    def under_lip(f, outer, inner, s, depth, lean=None, keep=None, lap=.05, near=.004):
        """The skin under an exact intake lip is not needed. keep: a body whose own skin stays (and all skin within near of it). lap: how far skin and lip overlap."""
        def gone(x, a, z):
            d = a-(lean(x, z) if lean else 0); p, q = outer(x, a, z), inner(x, a, z); return ((d < s+depth-lap) & ((np.abs(p+.003) < .009) | (np.abs(q-.003) < .009)) | (d < s+.15) & (p < .006) & (q > -.006)) & (d > s-.2) & (True if keep is None else keep(x, a, z) > near)
        f.hidden.append(gone)
    def slope(f, P, h=.004):
        x, s, z = P.T; g = np.stack([f(x+h, s, z)-f(x-h, s, z), f(x, s+h, z)-f(x, s-h, z), f(x, s, z+h)-f(x, s, z-h)], -1)/(2*h); return g

def polygons(f, lo, hi, cell):
    """The skin of a field as squares. Only blocks near the skin are measured."""
    lo, hi = np.array(lo, float), np.array(hi, float); B = 12; m = np.ceil((hi-lo)/cell/B).astype(int); n = m*B; reach = B*cell*.87*1.7+.05
    I = np.stack(np.meshgrid(*[np.arange(k) for k in m], indexing='ij'), -1).reshape(-1, 3); c = (lo+(I*B+B/2)*cell).astype(F); v = np.concatenate([f(*q.T) for q in np.array_split(c, max(1, len(c)//200000))])
    A = np.repeat(np.repeat(np.repeat(np.where(v < 0, -1, 1).reshape(m).astype(F), B, 0), B, 1), B, 2); near = I[np.abs(v) < reach]; o = np.stack(np.meshgrid(*[np.arange(B)]*3, indexing='ij'), -1).reshape(-1, 3)
    for part in np.array_split(near, max(1, len(near)//220)):
        P = (part[:, None]*B+o).reshape(-1, 3); d = np.clip(f(*(lo+P*cell).astype(F).T)/cell, -4, 4); A[P[:, 0], P[:, 1], P[:, 2]] = d
    g = openvdb.FloatGrid(4.); g.copyFromArray(A); V, Q = g.convertToQuads(0.); return lo+V*cell, Q

def skin(name, f, lo, hi, faces=30000, zone_of='hull'):
    """Mesh of a Frame, both sides, with normals taken from the field so light runs over it without a ripple."""
    V, Q = polygons(f, (-3*CELL, lo[0], lo[1]), hi, CELL)
    def settle(V, n):
        for _ in range(n):
            g = f.slope(V.astype(F)); d = f(*V.astype(F).T); V = V-np.clip(d/np.maximum((g*g).sum(1), .05), -CELL, CELL)[:, None]*g
        return V
    V = settle(V, 3); me = bpy.data.meshes.new(name); me.from_pydata(np.c_[V[:, 0], -V[:, 1], V[:, 2]].tolist(), [], Q.tolist()); bm = bmesh.new(); bm.from_mesh(me)
    c = np.array([p.calc_center_median() for p in bm.faces], F); drop = f.lone(c[:, 0], -c[:, 1], c[:, 2]); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(drop)[0]], context='FACES')
    left = set(bm.faces); bm.faces.index_update()   # crumbs that the deleting left behind
    while left:
        f0 = left.pop(); isle, q = [f0], [f0]
        while q:
            for e in q.pop().edges:
                for g in e.link_faces:
                    if g in left: left.remove(g); isle.append(g); q.append(g)
        if len(isle) < 400: bmesh.ops.delete(bm, geom=isle, context='FACES')
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=1e-4)
    for v in bm.verts:
        if abs(v.co.x) < 3e-4: v.co.x = 0
    bmesh.ops.mirror(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], axis='X', merge_dist=1e-4); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); have = len(me.polygons)
    if have > faces:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = faces/have; d.use_symmetry = True; d.symmetry_axis = 'X'; me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me2; me = me2
    v = np.array([q.co for q in me.vertices]); V = settle(np.c_[v[:, 0], -v[:, 1], v[:, 2]], 2); mid = np.abs(v[:, 0]) < 1e-4; V[mid, 0] = 0; me.vertices.foreach_set('co', np.c_[V[:, 0], -V[:, 1], V[:, 2]].astype(F).ravel())
    g = f.slope(V.astype(F)); g[mid, 0] = 0; N = g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6); N = np.c_[N[:, 0], -N[:, 1], N[:, 2]]; me.update()
    P = np.zeros(len(me.vertices)*3, F); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)-N*(f.tuck(*V.astype(F).T)*.007)[:, None]; P[mid, 0] = 0; me.vertices.foreach_set('co', P.astype(F).ravel()); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.normal_update()   # every face looks outward, on both halves
    for p in bm.faces:
        if sum(p.normal.dot(Vector(N[v.index])) for v in p.verts) < 0: p.normal_flip()
    bm.to_mesh(me); bm.free()
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(N.tolist()); finish(o, 'skin', zone_of); return o

# ---- exact parts
MATS = {}
COLOURS = {   # plain parts: colour (linear), roughness, metal. They become small fields in the jet's picture
    'dark': ((.016,.017,.019), .7, 0), 'black': ((.004,.004,.005), .85, 0), 'steel': ((.20,.20,.205), .38, .9), 'gunmetal': ((.055,.057,.062), .36, .85), 'alloy': ((.42,.42,.42), .33, .9), 'burnt': ((.13,.095,.07), .5, .8),
    'seat': ((.030,.032,.030), .85, 0), 'cushion': ((.085,.075,.048), .9, 0), 'strap': ((.20,.18,.12), .85, 0), 'suit': ((.075,.090,.055), .9, 0), 'helmet': ((.50,.50,.48), .28, 0), 'visor': ((.010,.007,.004), .06, .6), 'mask': ((.02,.02,.021), .6, 0),
    'olive': ((.050,.060,.030), .62, 0), 'yellow': ((.62,.36,.02), .55, 0), 'brown': ((.16,.07,.03), .6, 0), 'white': ((.62,.62,.60), .45, 0), 'missile': ((.33,.345,.35), .45, 0), 'pale': ((.36,.37,.36), .55, 0), 'rubber': ((.010,.010,.010), .9, 0), 'lens': ((.012,.022,.035), .05, .5), 'gold': ((.75,.44,.13), .18, 1.), 'copper': ((.40,.17,.08), .35, .9), 'orange': ((.72,.16,.02), .5, 0)}
GLOWS = {'red': (1., .04, .02, 14), 'green': (.04, 1., .22, 9), 'screen': (.10, .85, .55, 1.6), 'strip': (.55, .85, .30, .9), 'fire': (1., .33, .07, 12), 'ember': (1., .15, .03, 3), 'clear': (1., .95, .85, 8)}
def mat(n):
    if n in MATS: return MATS[n]
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    if n in COLOURS: c, r, k = COLOURS[n]; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = k
    elif n in GLOWS: c = GLOWS[n]; b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Emission Color'].default_value = (*c[:3], 1); b.inputs['Emission Strength'].default_value = c[3]
    elif n == 'skin': b.inputs['Base Color'].default_value = (.30, .31, .32, 1); b.inputs['Roughness'].default_value = .42
    MATS[n] = m; return m
def finish(o, m, z='hull', group='hull'):
    me = o.data
    if len(me.materials) == 0: me.materials.append(mat(m))
    a = me.attributes.get('zone') or me.attributes.new('zone', 'INT', 'FACE'); a.data.foreach_set('value', np.full(len(me.polygons), zone(z), np.int32)); o['group'] = group; return o
def mesh(name, V, faces, m='dark', group='hull', z=None, both=False, angle=35, mats=None, closed=True, axis=None):
    """both: also build the left side. mats: a material per face."""
    out = []
    for side in ((1, -1) if both else (1,)):
        me = bpy.data.meshes.new(name); me.from_pydata([(side*x, -s, z_) for x, s, z_ in V], [], faces); names = list(dict.fromkeys(mats)) if mats else [m]
        for n in names: me.materials.append(mat(n))
        if mats: me.polygons.foreach_set('material_index', [names.index(q) for q in mats])
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1.5e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if closed is False and name != 'glass':   # a loose sheet: the game draws one side of a face, so give it a back
            d = bmesh.ops.duplicate(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:]); bmesh.ops.reverse_faces(bm, faces=[g for g in d['geom'] if isinstance(g, bmesh.types.BMFace)])
        elif closed == 'pipe':                    # an open pipe: outward, seen from its own middle line
            c = sum((v.co for v in bm.verts), Vector())/len(bm.verts); ax = max(range(3), key=lambda i: max(v.co[i] for v in bm.verts)-min(v.co[i] for v in bm.verts)) if axis is None else axis
            out_ = lambda f: [f.calc_center_median()[i]-c[i] for i in range(3) if i != ax]; f = max(bm.faces, key=lambda f: math.hypot(*out_(f)))
            if sum(a*b for a, b in zip(out_(f), [f.normal[i] for i in range(3) if i != ax])) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        finish(o, m, z or name, group if group == 'hull' else group+('_R' if side > 0 else '_L')); out.append(o)
    return out
def rings(R, closed=True, caps=(True, True)):
    n = len(R[0]); V = [tuple(map(float, p)) for r in R for p in r]; f = []
    for i in range(len(R)-1):
        for j in range(n if closed else n-1): k = (j+1) % n; f.append((i*n+j, i*n+k, (i+1)*n+k, (i+1)*n+j))
    if caps[0]: f.append(tuple(range(n)))
    if caps[1]: f.append(tuple((len(R)-1)*n+j for j in range(n)))
    return V, f
def loft(name, R, m='dark', closed=True, caps=(True, True), **k): V, f = rings(R, closed, caps); return mesh(name, V, f, m, closed=True if closed and all(caps) else 'pipe', axis=1, **k)

HINGES = {}
def panel(w, u0, u1, c0, c1, group='hull', z=None, both=True, nose=False, n=13, steps=1, tip=False, gap=0.):
    """A piece of a wing between two spans and between two lines along the chord. c0, c1: numbers from 0 to 1 or
    functions of the span that give s. nose rounds the front (control surfaces), tip closes the end softly."""
    place = lambda v, u: v(u) if callable(v) else w.le(u)+(w.te(u)-w.le(u))*v
    def ring(u, th=1., inset=(0, 0)):
        a, b = float(w.le(u)), float(w.te(u)); C = b-a; s0, s1 = place(c0, u)+gap, place(c1, u); k = float(w.th(u))/w.t0*th; f0, f1 = (s0-a)/C, (s1-a)/C
        c = f0+(f1-f0)*((1-np.cos(np.linspace(0, math.pi*.5 if f0 < .01 and f1 > .5 else math.pi*.5, n)))**1.25); c[0], c[-1] = f0, f1; y, m = w.y(np.clip(c, 0, 1))*k, w.m(c)
        if nose: q = np.clip((c-f0)*C/max(float(w.y(np.array(f0+.02)))*k*C, 1e-4), 0, 1); y = y*np.sqrt(1-(1-q)**2)
        s = a+c*C; s = s+inset[0]*(1-(s-a)/C)-inset[1]*((s-a)/C)
        return [w.put(u, float(q), float((e+r)*C)) for q, e, r in zip(s, m, y)]+[w.put(u, float(q), float((e-r)*C)) for q, e, r in list(zip(s, m, y))[::-1]]
    R = [ring(u) for u in np.linspace(u0, u1, steps+1)]
    if tip:
        e = w.tip; C = float(w.te(u1)-w.le(u1)); hu = w.u1; w.u1 = hu
        for q in (.35, .7, 1.05, 1.35, 1.52): R.append([(p[0]+w.c*e*math.sin(q), p[1], p[2]+w.q*e*math.sin(q)) for p in ring(u1, max(math.cos(q), .04), (e*w.rake*4*(1-math.cos(q)), e*(1-w.rake)*1.6*(1-math.cos(q))))])
    V, f = rings(R); return mesh(w.name, V, f, 'skin', group, z or w.name, both, angle=32)
def surface(w, controls=(), u0=None, both=True, steps=1, z=None):
    """Builds a whole wing. controls: (joint name, from span, to span, hinge as a share of the chord or a function)."""
    a = w.u0 if u0 is None else u0; cuts = sorted(controls, key=lambda c: c[1]); at = a; z = z or w.name
    marks = sorted({a, w.u1, *[q[0] for q in w.secs if a < q[0] < w.u1], *[v for c in cuts for v in c[1:3]]})
    for p, q in zip(marks, marks[1:]):
        c = next((c for c in cuts if c[1] <= p+1e-6 and c[2] >= q-1e-6), None); last = q >= w.u1-1e-6
        k = steps if steps > 1 else 1
        if c is None: panel(w, p, q, 0., 1., z=z, both=both, steps=k, tip=last and w.tip > 0, n=15)
        else: panel(w, p, q, 0., c[3], z=z, both=both, steps=k, tip=last and w.tip > 0, n=12)
    for name, p, q, hinge in cuts:
        g = .012; inner = [v for v in marks if p < v < q]; pts = [p+g, *inner, q-g]
        for i, (a_, b_) in enumerate(zip(pts, pts[1:])): panel(w, a_, b_, hinge, 1., name, name, both, nose=True, n=9, steps=steps, gap=.007)
        s = lambda u: hinge(u) if callable(hinge) else w.le(u)+(w.te(u)-w.le(u))*hinge
        C = lambda u: (w.te(u)-w.le(u)); m = lambda u: float(w.m(np.array(np.clip((s(u)-w.le(u))/C(u), 0, 1))))*C(u); HINGES[name] = (w.put(p, float(s(p))+.03, m(p)), w.put(q, float(s(q))+.03, m(q)))

# ---- small building blocks
def frame(a, b):
    d = np.array(b, float)-np.array(a, float); d /= np.linalg.norm(d); u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); return d, u, np.cross(d, u)
def lathe(name, a, b, prof, seg=20, m='dark', mats=None, caps=(True, True), **k):
    """Turned shape from a towards b. prof: (metres from a, radius). mats: one name per section."""
    d, u, w = frame(a, b); a = np.array(a, float); A = np.arange(seg)*2*math.pi/seg; V, f = rings([[a+d*t+(u*math.cos(q)+w*math.sin(q))*r for q in A] for t, r in prof], caps=caps)
    return mesh(name, V, f, m, mats=[n for n in mats for _ in range(seg)]+[mats[0]]*caps[0]+[mats[-1]]*caps[1] if mats else None, closed=True if all(caps) else 'pipe', axis=1, **k)
def rod(name, a, b, r, r2=None, seg=10, **k): L = float(np.linalg.norm(np.array(b, float)-np.array(a, float))); return lathe(name, a, b, [(0, r), (L, r2 if r2 is not None else r)], seg, **k)
def ball(name, c, d, m, seg=16, rows=10, **k): V, f = rings([[(c[0]+d[0]*math.sin(p)*math.cos(q), c[1]+d[1]*math.cos(p), c[2]+d[2]*math.sin(p)*math.sin(q)) for q in np.arange(seg)*2*math.pi/seg] for p in np.linspace(.10, math.pi-.10, rows)]); return mesh(name, V, f, m, **k)
def soft(pts, r, n=2):
    """Round the corners of a closed outline."""
    P = [np.array(p, float) for p in pts]; out = []
    for i in range(len(P)):
        a, b, c = P[i-1], P[i], P[(i+1) % len(P)]; la, lc = np.linalg.norm(a-b), np.linalg.norm(c-b); q = min(r, .45*la, .45*lc); u, w = (a-b)/max(la, 1e-9)*q, (c-b)/max(lc, 1e-9)*q
        for t in np.linspace(0, 1, n+1): out.append(tuple((1-t)**2*(b+u)+2*t*(1-t)*b+t*t*(b+w)))
    return out
def slab(name, rows, r=.04, **k):
    """rows: (s, [(x, z), ...]) outlines with the same number of corners."""
    V, f = rings([[(x, s, z) for x, z in soft(p, r)] for s, p in rows]); return mesh(name, V, f, **k)
def box(name, s0, s1, x0, x1, z0, z1, r=.02, **k):
    e = min(r, abs(s1-s0)*.3); q = lambda d: [(x0+d, z0+d), (x1-d, z0+d), (x1-d, z1-d), (x0+d, z1-d)]; return slab(name, [(s0, q(e*.7)), (s0+e, q(0)), (s1-e, q(0)), (s1, q(e*.7))], r, **k)
def bar(name, pts, r, seg=6, **k):
    """A bent tube through points. r: one radius, or one per point."""
    P = [np.array(p, float) for p in pts]; R = r if hasattr(r, '__len__') else [r]*len(P); out = []; u = None
    for i, p in enumerate(P):
        d = P[min(i+1, len(P)-1)]-P[max(i-1, 0)]; d /= np.linalg.norm(d); u = frame((0, 0, 0), d)[1] if u is None else u-d*(u@d); u /= np.linalg.norm(u); w = np.cross(d, u); out.append([p+(u*math.cos(q)+w*math.sin(q))*R[i] for q in np.arange(seg)*2*math.pi/seg])
    V, f = rings(out); return mesh(name, V, f, **k)
def plate(name, pts, t, axis=0, m='dark', **k):
    n = np.zeros(3); n[axis] = t/2; V, f = rings([[np.array(p, float)+n*q for p in pts] for q in (-1, 1)]); return mesh(name, V, f, m, **k)
