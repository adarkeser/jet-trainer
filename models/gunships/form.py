# Shape tools for the gunships. Coordinates: x right, s aft, z up, in metres. In Blender that is (x, -s, z).
# Every part gets a material name (m), a group (g: what it turns with) and maybe a twin on the left side (both).
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# name: (kind, linear colour). Kinds become the materials of the file, colours are written on the corners.
COLORS = {
    'dark': ('matte', (.020,.021,.023)), 'black': ('matte', (.004,.004,.005)), 'cabin': ('matte', (.13,.135,.13)), 'rubber': ('matte', (.013,.013,.013)), 'canvas': ('matte', (.075,.066,.045)),
    'gray': ('matte', (.13,.135,.14)), 'pale': ('matte', (.42,.42,.39)), 'store': ('matte', (.085,.095,.060)), 'white': ('matte', (.62,.61,.57)), 'yellow': ('matte', (.58,.36,.03)), 'orange': ('matte', (.60,.14,.02)), 'redpaint': ('matte', (.36,.022,.016)), 'brown': ('matte', (.10,.055,.03)),
    'suit': ('matte', (.17,.19,.12)), 'vest': ('matte', (.10,.105,.07)), 'skinface': ('matte', (.42,.24,.16)), 'helmet': ('satin', (.40,.41,.37)), 'seat': ('matte', (.055,.056,.052)), 'strap': ('matte', (.17,.15,.10)),
    'blade': ('satin', (.022,.023,.025)), 'bladeband': ('satin', (.60,.38,.04)), 'tyre': ('matte', (.012,.012,.012)), 'rim': ('satin', (.36,.36,.33)),
    'steel': ('metal', (.115,.117,.12)), 'metal': ('metal', (.33,.327,.32)), 'gun': ('metal', (.055,.057,.062)), 'burnt': ('metal', (.16,.105,.075)), 'brass': ('metal', (.55,.36,.13)), 'chrome': ('metal', (.70,.70,.70)),
    'lens': ('gloss', (.006,.012,.018)), 'amberlens': ('gloss', (.09,.035,.006)), 'visor': ('gloss', (.010,.010,.012)), 'dome': ('gloss', (.03,.032,.034)),
    'glass': ('glass', (.030,.042,.040)), 'red': ('glow_red', (1,.04,.02)), 'green': ('glow_green', (.03,1,.25)), 'lamp': ('glow_lamp', (1,.93,.80)), 'screen': ('glow_screen', (.10,.75,.42)), 'skin': ('skin', (1,1,1))}
MATS = {}; FRAMES = {}   # FRAMES[group] = (place, axis): a turning group is drawn round (0, 0, 0) with its axis along z
SEAMS = []               # lines and doors the shapes themselves know about, drawn later by the paint: (sheet, kind, points)
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); FRAMES.clear(); SEAMS.clear()

# ---- numbers
def pchip(X, Y, x):
    X, Y, x = np.asarray(X, float), np.asarray(Y, float), np.asarray(x, float)
    if len(X) == 1: return np.full(x.shape, Y[0])
    h = np.diff(X); d = np.diff(Y)/h; m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X)-1):
        if d[i-1]*d[i] > 0: a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x)-1, 0, len(h)-1); t = (x-X[i])/h[i]
    return (2*t**3-3*t**2+1)*Y[i]+(t**3-2*t**2+t)*h[i]*m[i]+(3*t**2-2*t**3)*Y[i+1]+(t**3-t**2)*h[i]*m[i+1]
def table(rows, s): c = list(zip(*rows)); return [float(pchip(c[0], k, s)) for k in c[1:]]
def frame(a, b):
    d = np.array(b, float)-np.array(a, float); d /= np.linalg.norm(d); u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); return d, u, np.cross(d, u)

# ---- meshes
def add(V, F, m='skin', g='hull', both=False, angle=35, mats=None, solid=True, name='part'):
    """mats: one material name per face. solid: turn all faces outward."""
    me = bpy.data.meshes.new(name); V = np.asarray(V, float); me.from_pydata(np.c_[V[:, 0], -V[:, 1], V[:, 2]].tolist(), [], [tuple(int(i) for i in f) for f in F])
    names = list(dict.fromkeys(mats)) if mats else [m]
    for n in names: me.materials.append(mat(n))
    if mats: me.polygons.foreach_set('material_index', [names.index(q) for q in mats])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    if solid: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o['g'] = g; o['both'] = bool(both); return o
def skinrings(R, caps=(True, True), closed=True):
    n = len(R[0]); V = [p for r in R for p in r]; F = [(i*n+j, i*n+(j+1) % n, (i+1)*n+(j+1) % n, (i+1)*n+j) for i in range(len(R)-1) for j in range(n if closed else n-1)]
    if caps[0]: F.append(tuple(range(n)))
    if caps[1]: F.append(tuple((len(R)-1)*n+j for j in range(n)))
    return V, F
def rounded(pts, r=.05, n=4):
    """Round the corners of a closed outline. r: one radius, or one per corner."""
    P = np.asarray(pts, float); r = np.broadcast_to(r, (len(P),)); out = []; t = np.linspace(0, 1, n+1)[:, None]
    for i in range(len(P)):
        a, b, c = P[i-1], P[i], P[(i+1) % len(P)]; la, lc = np.linalg.norm(a-b), np.linalg.norm(c-b); A = b+(a-b)*min(r[i], .499*la)/max(la, 1e-9); C = b+(c-b)*min(r[i], .499*lc)/max(lc, 1e-9)
        out += list((1-t)**2*A+2*t*(1-t)*b+t*t*C)
    return out

class Hull:
    """A body: lines that run from nose to tail, from the keel up to the spine, on the right side: (radius, [(s, x, z), ...]).
    Between two lines the skin is flat, the radius rounds the corner at a line. nose, stern: metres over which the ends close to a dome."""
    def __init__(h, lines, step=.13, nose=0, stern=0, nose_z=None, stern_z=None, power=2., n=5, flat=False):
        h.f = (lambda X, Y, x: np.interp(x, X, Y)) if flat else pchip   # flat: straight between the given stations
        h.lines, h.nose, h.stern, h.nose_z, h.stern_z, h.power, h.n = lines, nose, stern, nose_z, stern_z, power, n
        S = [q[0] for _, l in lines for q in l]; h.s0, h.s1 = min(S), max(S); k = {round(q, 4) for q in S}|set(np.linspace(h.s0, h.s1, int((h.s1-h.s0)/step)+2))
        for L, a, d in ((nose, h.s0, 1), (stern, h.s1, -1)):
            if L: k |= {a+d*L*(1-math.cos(q)) for q in np.linspace(.0, math.pi/2, 12)}
        k = sorted(k); h.ss = [k[0]]
        for q in k[1:]:
            if q-h.ss[-1] > .012: h.ss.append(q)
    def at(h, s):
        """The corners of one section, right side, keel first."""
        return np.array([[float(h.f([q[0] for q in l], [q[i] for q in l], s)) for i in (1, 2)] for _, l in h.lines])
    def z(h, k): l = h.lines[k][1]; return lambda s: h.f([q[0] for q in l], [q[2] for q in l], s)
    def x(h, k): l = h.lines[k][1]; return lambda s: h.f([q[0] for q in l], [q[1] for q in l], s)
    def ring(h, s, grow=0):
        P = h.at(s); R = [float(pchip([q[0] for q in r], [q[1] for q in r], s)) if hasattr(r, '__len__') else r for r, _ in h.lines]; full = np.vstack([P, P[::-1]*(-1, 1)]); out = np.array(rounded(full, R+R[::-1], h.n))
        for L, d, zc in ((h.nose, s-h.s0, h.nose_z), (h.stern, h.s1-s, h.stern_z)):
            if L and d < L: t = max(d/L, 0); k = max((1-(1-t)**h.power)**(1/h.power), .02); c = np.array([0, P[:, 1].mean() if zc is None else zc]); out = c+(out-c)*k
        return [(x, s, z) for x, z in out]
    def build(h, **k): V, F = skinrings([h.ring(s) for s in h.ss]); return add(V, F, **{'angle': 28, **k})

    def pane(h, lo, hi, s0, s1, a=.05, b=.05, r=.05, lean0=0, lean1=0, wide=3., n=7):
        """A side window between two of the lines, a and b away from them. lean: how far its front and back edges tip."""
        Z0, Z1 = (h.z(k) if isinstance(k, int) else k for k in (lo, hi)); q = lambda u, s: (s+(lean0*(1-u)+lean1*u)*0, 0); B = np.linspace(s0, s1, n); T = np.linspace(s0+lean0, s1+lean1, n)
        return ('x', [(s, float(Z0(s))+a) for s in B]+[(s, float(Z1(s))-b) for s in T[::-1]], -wide, wide, r)
    def roof(h, k, s0, s1, a=.05, r=.05, z0=0., z1=9., split=0):
        """A window in the roof (or a raked front screen), a inside line k. split: half of a bar down the middle."""
        X = h.x(k); S = np.linspace(s0, s1, 5)
        if split: return [('z', [(q*split, s0), (q*split, s1)]+[(q*(float(X(s))-a), s) for s in S[::-1]], z0, z1, r) for q in (1, -1)]
        return [('z', [(-(float(X(s))-a), s) for s in S]+[(float(X(s))-a, s) for s in S[::-1]], z0, z1, r)]

def oval(w, h, x=0, z=0, n=2.2, seg=32):
    """Outline with half width w and half height h. n: squareness, 2 is round."""
    return [(x+w*math.copysign(abs(math.cos(a))**(2/n), math.cos(a)), z+h*math.copysign(abs(math.sin(a))**(2/n), math.sin(a))) for a in np.arange(seg)*2*math.pi/seg]
def tube(rows, seg=32, step=.12, caps=(True, True), ss=None, **k):
    """rows: s, x, z, half width, half height, squareness."""
    a, b = rows[0][0], rows[-1][0]; ss = ss if ss is not None else np.unique(np.r_[[q[0] for q in rows], np.linspace(a, b, max(int((b-a)/step), 2)+1)])
    R = []
    for s in ss: x, z, w, h, n = table(rows, s); R.append([(px, s, pz) for px, pz in oval(w, h, x, z, n, seg)])
    V, F = skinrings(R, caps); return add(V, F, **k)
def pod(rows, seg=36, inlet=None, outlet=None, m='skin', lip='steel', fan=True, both=True, g='hull', **k):
    """An engine housing: a tube with a hollow front and back. inlet, outlet: (depth, wall, material)."""
    a, b = rows[0][0], rows[-1][0]; R, M = [], []; O = lambda s, d=0, at=None: [(px, at if at is not None else s, pz) for px, pz in (lambda x, z, w, h, n: oval(max(w-d, .01), max(h-d, .01), x, z, n, seg))(*table(rows, s))]
    if inlet:
        D, t, mi = inlet
        for q in np.linspace(1, 0, 5): R.append(O(a, t*(1+.5*q), a+D*q)); M.append(mi)
        R += [O(a, t*.35, a-t*.45)]; M.append(lip)
    ss = np.unique(np.r_[[q[0] for q in rows], np.linspace(a, b, max(int((b-a)/.1), 3)+1)])
    for i, s in enumerate(ss): R.append(O(s)); M.append(lip if i == 0 and inlet and len(ss) > 1 and False else m)
    if outlet:
        D, t, mi = outlet; M[-1] = mi; R.append(O(b, t, b+.004)); M.append(mi)
        for q in np.linspace(.25, 1, 4): R.append(O(b-D*q, t*(1+.6*q))); M.append(mi)
    V, F = skinrings(R); mats = [q for q in M[:-1] for _ in range(seg)]+['black' if inlet else m, 'black' if outlet else m]; o = add(V, F, mats=mats, both=both, g=g, **{'angle': 40, **k})
    if inlet and fan:   # the first stage of the compressor, seen down the hole
        x, z, w, h, n = table(rows, a); r = min(w, h)-inlet[1]*1.6; s = a+inlet[0]*.9; turned((x, s-.18, z), (x, s+.02, z), [(0,.01),(.04,.05),(.10,.09),(.2,.10)], 14, m='metal', both=both, g=g)
        for i in range(13): c, q = math.cos(i*2*math.pi/13), math.sin(i*2*math.pi/13); plate([(x+c*.08,s,z+q*.08),(x+c*r-q*.05,s-.03,z+q*r+c*.05),(x+c*r+q*.05,s+.03,z+q*r-c*.05)], .008, 1, m='steel', both=both, g=g)
    return o
def turned(a, b, prof, seg=20, m='dark', mats=None, caps=(True, True), **k):
    """Lathe work from a to b. prof: (metres from a, radius)."""
    d, u, w = frame(a, b); a = np.array(a, float); V, F = skinrings([[a+d*t+(u*math.cos(q)+w*math.sin(q))*r for q in np.arange(seg)*2*math.pi/seg] for t, r in prof], caps)
    M = [n for n in mats for _ in range(seg)]+[mats[0]]*caps[0]+[mats[-1]]*caps[1] if mats else None; return add(V, F, m, mats=M, **k)
def rod(a, b, r, r2=None, seg=10, m='steel', **k): L = float(np.linalg.norm(np.subtract(b, a))); return turned(a, b, [(0, r), (L, r2 or r)], seg, m, **k)
def bar(pts, r, seg=6, m='steel', **k):
    """A bent pipe. r: one radius, or one per point."""
    P = [np.array(p, float) for p in pts]; R = r if hasattr(r, '__len__') else [r]*len(P); out = []; u = None
    for i, p in enumerate(P):
        d = P[min(i+1, len(P)-1)]-P[max(i-1, 0)]; d /= np.linalg.norm(d); u = frame((0,0,0), d)[1] if u is None else u-d*(u@d); u = u/np.linalg.norm(u); w = np.cross(d, u); out.append([p+(u*math.cos(q)+w*math.sin(q))*R[i] for q in np.arange(seg)*2*math.pi/seg])
    V, F = skinrings(out); return add(V, F, m, **k)
def bend(pts, n=5):
    """More points on a line, with round corners (for pipes)."""
    P = [np.array(p, float) for p in pts]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        r = .4*min(np.linalg.norm(b-a), np.linalg.norm(c-b)); A = b+(a-b)/np.linalg.norm(a-b)*r; C = b+(c-b)/np.linalg.norm(c-b)*r; out += [(1-t)**2*A+2*t*(1-t)*b+t*t*C for t in np.linspace(0, 1, n)]
    return out+[P[-1]]
def ball(c, r, m='dome', seg=20, rows=12, **k):
    r = np.broadcast_to(r, 3); V, F = skinrings([[(c[0]+r[0]*math.sin(p)*math.cos(q), c[1]+r[1]*math.cos(p), c[2]+r[2]*math.sin(p)*math.sin(q)) for q in np.arange(seg)*2*math.pi/seg] for p in np.linspace(.08, math.pi-.08, rows)]); return add(V, F, m, **k)
def box(s0, s1, x0, x1, z0, z1, r=0, m='dark', **k):
    """A block. r: how far its edges are cut off."""
    q = lambda d: [(x0+d,z0+d),(x1-d,z0+d),(x1-d,z1-d),(x0+d,z1-d)]
    if not r: V, F = skinrings([[(x, s, z) for x, z in q(0)] for s in (s0, s1)]); return add(V, F, m, **k)
    r = min(r, .3*abs(s1-s0), .3*abs(x1-x0), .3*abs(z1-z0)); V, F = skinrings([[(x, s, z) for x, z in rounded(q(d), r, 2)] for s, d in ((s0, r*.8), (s0+r*.25, r*.25), (s0+r*.8, 0), (s1-r*.8, 0), (s1-r*.25, r*.25), (s1, r*.8))]); return add(V, F, m, **{'angle': 50, **k})
def slab(rows, r=.03, n=3, m='skin', **k):
    """rows: (s, [(x, z), ...]) outlines with the same number of corners."""
    V, F = skinrings([[(x, s, z) for x, z in rounded(p, r, n)] for s, p in rows]); return add(V, F, m, **k)
def loft(rows, r=.05, step=.12, n=4, m='skin', nose=0, stern=0, **k):
    """Like slab, but smooth from row to row. nose, stern: metres over which the ends close to a dome."""
    S = [q[0] for q in rows]; A = np.array([q[1] for q in rows], float); ss = set(np.round(S, 4))|set(np.linspace(S[0], S[-1], max(int((S[-1]-S[0])/step), 2)+1))
    for L, a, d in ((nose, S[0], 1), (stern, S[-1], -1)):
        if L: ss |= {a+d*L*(1-math.cos(q)) for q in np.linspace(0, math.pi/2, 9)}
    ss = sorted(ss); ss = [ss[0]]+[b for a, b in zip(ss, ss[1:]) if b-a > .008]; R = []
    for s in ss:
        P = np.array([[float(pchip(S, A[:, i, j], s)) for j in (0, 1)] for i in range(A.shape[1])]); q = 1
        for L, d in ((nose, s-S[0]), (stern, S[-1]-s)):
            if L and d < L: q = max(math.sqrt(max(1-(1-d/L)**2, 0)), .03)
        c = P.mean(0); R.append([(x, s, z) for x, z in rounded(c+(P-c)*q, r*q, n)])
    V, F = skinrings(R); return add(V, F, m, **{'angle': 30, **k})
def plate(pts, t, axis=0, m='dark', r=0, **k):
    """A flat shape, t thick along an axis (0 x, 1 s, 2 z)."""
    P = np.array(pts, float); keep = [i for i in range(3) if i != axis]
    if r: q = np.array(rounded(P[:, keep], r, 4)); P2 = np.zeros((len(q), 3)); P2[:, keep] = q; P2[:, axis] = P[:, axis].mean(); P = P2
    n = np.zeros(3); n[axis] = t/2; V, F = skinrings([P-n, P+n]); return add(V, F, m, **k)
NACA = lambda t: 5*(.2969*t**.5-.126*t-.3516*t**2+.2843*t**3-.1036*t**4)
def foil(secs, place=lambda x, s, z: (x, s, z), m='skin', n=11, camber=0, step=.3, sheet=None, ribs=(), chords=(), tipround=True, **k):
    """A wing: secs (span, leading edge, trailing edge, z, thickness ratio). place puts it anywhere (fins stand up). sheet, ribs, chords: seams for the paint."""
    T = (1-np.cos(np.linspace(0, math.pi, n)))/2; T[-1] = 1; H = NACA(T); H[-1] = .006; X = [q[0] for q in secs]; a, b = X[0], X[-1]; U = np.unique(np.r_[X, np.linspace(a, b, max(int((b-a)/step), 2)+1)]); f = lambda x: [float(np.interp(x, X, [q[i] for q in secs])) for i in range(1, 5)]
    def ring(x, k=1.):
        le, te, z, th = f(x); c = te-le; mid = le+c*.45; return [place(x+0, mid+(le+t*c-mid)*(1-(1-k)*.5), z+camber*c*4*t*(1-t)+q*h*th*c*k) for q, tt in ((1, zip(T, H)), (-1, list(zip(T, H))[-2:0:-1])) for t, h in tt]
    R = [ring(x) for x in U]
    if tipround: th = f(b)[3]*(f(b)[1]-f(b)[0]); dx = min(th*.5, .06); R += [[np.array(p)+np.subtract(place(b+dx*e, 0, 0), place(b, 0, 0)) for p in ring(b, k2)] for e, k2 in ((.45,.86),(.8,.55),(1.,.12))]
    V, F = skinrings(R)
    if sheet:
        Q = np.array([q for r in R for q in r]); Q[:, 0] = np.abs(Q[:, 0]) if k.get('both') else Q[:, 0]; SEAMS.append((sheet, 'box', [Q.min(0)-.01, Q.max(0)+.01]))
        ax = {'S': (1, 2), 'T': (1, 0)}[sheet[0]]; P = lambda x, t: (lambda le, te, z, th: tuple(np.array(place(x, le+(te-le)*t, z))[list(ax)]))(*f(x))
        for x in ribs: SEAMS.append((sheet, 'line', [P(x, .02), P(x, .98)]))
        for t, x0, x1 in chords: SEAMS.append((sheet, 'line', [P(x, t) for x in np.linspace(x0, x1, 8)]))
    return add(V, F, m, **{'angle': 42, **k})

# ---- cutting. Shapes keep the shading of the skin they were cut from.
def prism(pts, axis, a, b, r=.05, m='rubber', n=5):
    """A cutter: an outline seen along an axis. x: (s, z). s: (x, z). z: (x, s)."""
    P = rounded(pts, r, n) if r else pts; put = {'x': lambda p, t: (t, p[0], p[1]), 's': lambda p, t: (p[0], t, p[1]), 'z': lambda p, t: (p[0], p[1], t)}[axis]; V, F = skinrings([[put(p, t) for p in P] for t in (a, b)]); return add(V, F, m, name='cutter')
def boolean(o, c, op='DIFFERENCE', solver='MANIFOLD'):
    d = o.modifiers.new('cut', 'BOOLEAN'); d.object, d.operation, d.solver = c, op, solver
    if solver == 'EXACT': d.material_mode = 'TRANSFER'
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); bm = bmesh.new(); bm.from_mesh(me); f = [q for q in bm.faces if len(q.verts) > 4]
    if f: bmesh.ops.triangulate(bm, faces=f, ngon_method='BEAUTY'); bm.to_mesh(me)      # faces with holes do not survive the trip to arrays
    bm.free(); return me
def cut(o, *cutters, op='DIFFERENCE', keep=False):
    src = o.data.copy(); src.calc_loop_triangles(); names0 = [m.name for m in src.materials]
    for c in cutters:
        me = boolean(o, c, op)
        if len(me.polygons) < 4: me = boolean(o, c, op, 'EXACT')
        if len(me.polygons) < 4: print('  !! a cut left nothing', o.name)
        else: o.data = me
        if not keep: bpy.data.objects.remove(c)
    renormal(o.data, src); return o
def renormal(me, *src, limit=.75):
    """Give corners the smooth normals of the uncut shapes, where the skin is still theirs."""
    trees = []
    for q in src:
        q.calc_loop_triangles(); T = [tuple(t.vertices) for t in q.loop_triangles]; co = [v.co.copy() for v in q.vertices]; trees.append((BVHTree.FromPolygons(co, T), co, T, [t.loops[:] for t in q.loop_triangles], np.array([n.vector for n in q.corner_normals])))
    N = np.array([n.vector for n in me.corner_normals]); V = me.vertices; L = me.loops
    for p in me.polygons:
        fn = np.array(p.normal); c = p.center
        for i in p.loop_indices:
            co = V[L[i].vertex_index].co; q = co+(c-co)*.02
            for tree, vs, T, TL, CN in trees:
                loc, n, k, d = tree.find_nearest(q)
                if k is None or d > .004 or abs(np.dot(n, fn)) < limit: continue
                a, b, e = (vs[j] for j in T[k]); u, v, w = b-a, e-a, loc-a; d00, d01, d11, d20, d21 = u.dot(u), u.dot(v), v.dot(v), w.dot(u), w.dot(v); den = d00*d11-d01*d01
                if abs(den) < 1e-14: continue
                y, z = (d11*d20-d01*d21)/den, (d00*d21-d01*d20)/den; m = CN[TL[k][0]]*(1-y-z)+CN[TL[k][1]]*y+CN[TL[k][2]]*z; m = m/max(np.linalg.norm(m), 1e-9)
                N[i] = m if np.dot(m, fn) > 0 else -m; break
    me.shade_smooth(); me.normals_split_custom_set(N.tolist())
def shift(o, t):
    """A copy of a closed shape, moved t metres along its own normals."""
    me = o.data.copy(); n = np.array([v.normal for v in me.vertices]); c = np.array([v.co for v in me.vertices])+n*t; me.vertices.foreach_set('co', c.ravel()); me.update(); q = bpy.data.objects.new('shift', me); bpy.context.collection.objects.link(q); q['g'] = o['g']; q['both'] = o['both']; return q
def canopy(hull, windows, tub, wall=.028, m='skin', solid=()):
    """A cockpit cover with real frames: the hull becomes a shell, windows are cut out of it and closed with thin glass.
    windows: (axis, outline, from, to, corner radius). tub: cutters that open the bottom."""
    o = hull.build(m=m); inner = shift(o, -wall); mid = shift(o, -wall*.45); src = o.data.copy(); outer = o.data
    for q in (inner,): q.data.materials.clear(); q.data.materials.append(mat('cabin'))
    C = [prism(p, a, t0, t1, r) for a, p, t0, t1, r in windows]; cutter = C[0]
    o.data = boolean(o, inner)                                       # hollow
    for c in C: me = boolean(o, c); o.data = me if len(me.polygons) > 3 else boolean(o, c, solver='EXACT')
    for c in tub: o.data = boolean(o, c); bpy.data.objects.remove(c)
    renormal(o.data, src); panes = []
    mid.data.materials.clear(); mid.data.materials.append(mat('glass')); src2 = mid.data.copy(); src2.calc_loop_triangles(); skin = BVHTree.FromPolygons([v.co.copy() for v in src2.vertices], [tuple(q.vertices) for q in src2.loop_triangles])
    for c in C:
        me = boolean(mid, c, 'INTERSECT'); bm = bmesh.new(); bm.from_mesh(me); near = lambda f: (lambda r: r[3] is not None and r[3] < .002 and abs(r[1].dot(f.normal)) > .97)(skin.find_nearest(f.calc_center_median()))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not near(f)], context='FACES'); [setattr(f, 'material_index', 0) for f in bm.faces]; bm.to_mesh(me); bm.free()
        if len(me.polygons): renormal(me, src2); q = bpy.data.objects.new('pane', me); bpy.context.collection.objects.link(q); q['g'] = 'hull'; q['both'] = False; panes.append(q)
        bpy.data.objects.remove(c)
    bpy.data.objects.remove(inner); bpy.data.objects.remove(mid); return o, panes

# ---- gathering: all parts as plain arrays, one mesh per group
def gather():
    G = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and 'g' in o]:
        me = o.data; n = len(me.loops); V = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); N = np.array([c.vector for c in me.corner_normals]).reshape(-1, 3); I = np.zeros(n, int); me.loops.foreach_get('vertex_index', I)
        S = np.zeros(len(me.polygons), int); C = S.copy(); K = S.copy(); me.polygons.foreach_get('loop_start', S); me.polygons.foreach_get('loop_total', C); me.polygons.foreach_get('material_index', K); names = [q.name if q else 'dark' for q in me.materials] or ['dark']
        P = [I[a:a+c] for a, c in zip(S, C)]; NN = [N[a:a+c] for a, c in zip(S, C)]; M = [names[min(k, len(names)-1)] for k in K]; o['g'] = 'glass' if M[0] == 'glass' else o['g']; G.setdefault(o['g'], []).append((V, P, NN, M))
        if o['both']: G[o['g']].append((V*(-1, 1, 1), [p[::-1] for p in P], [q[::-1]*(-1, 1, 1) for q in NN], M))
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    out = {}
    for g, parts in G.items():
        VV, PP, NN, MM = [], [], [], []; k = 0
        for V, P, N, M in parts: VV.append(V); PP += [tuple(int(i)+k for i in p) for p in P]; NN += N; MM += M; k += len(V)
        kinds = list(dict.fromkeys(COLORS[m][0] for m in MM)); me = bpy.data.meshes.new(g); me.from_pydata(np.vstack(VV).tolist(), [], PP)
        for q in kinds: me.materials.append(kind(q))
        me.polygons.foreach_set('material_index', [kinds.index(COLORS[m][0]) for m in MM]); me.shade_smooth(); me.normals_split_custom_set(np.vstack(NN).tolist())
        c = np.ones((len(me.loops), 4), np.float32); c[:, :3] = np.repeat(np.array([COLORS[m][1] for m in MM], np.float32), [len(p) for p in PP], 0); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', c.ravel()); me.color_attributes.active_color = a
        o = bpy.data.objects.new(g, me); bpy.context.collection.objects.link(o); out[g] = o
        if g in FRAMES: at, ax = FRAMES[g]; o.location = (at[0], -at[1], at[2]); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0,0,1)).rotation_difference(Vector((ax[0], -ax[1], ax[2])))
    return out
LOOK = {'matte': (.80, 0), 'satin': (.62, 0), 'metal': (.40, .85), 'gloss': (.07, .0), 'glass': (.04, .0)}   # roughness, metal
KINDS = {}
def kind(k):
    """The Blender look of one kind, the same numbers the file gets."""
    if 'look_'+k in bpy.data.materials: return bpy.data.materials['look_'+k]
    m = bpy.data.materials.new('look_'+k); KINDS[k] = m; m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'Col'; t.links.new(v.outputs[0], b.inputs['Base Color'])
    if k.startswith('glow'): t.links.new(v.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.6 if 'screen' in k else 3
    elif k in LOOK: b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = LOOK[k]
    if k == 'glass': b.inputs['Alpha'].default_value = .13
    return m
