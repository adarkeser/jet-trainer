# Paints a gunship: colour, roughness, metal and the depth of every seam, in one square picture.
# Seams, doors and markings are drawn on flat boards (side, top, belly and extra ones) and laid on the skin from there.
from form import *
from concurrent.futures import ThreadPoolExecutor
POOL = ThreadPoolExecutor(5)
def rgb(h): c = np.array([int(h[i:i+2], 16)/255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(np.float32)
def step_(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def mix(a, b, t): return a+(b-a)*(t[:, None] if np.ndim(t) == 1 and np.ndim(a) != 1 or np.ndim(t) == 1 and np.shape(a) == (3,) else t)
_L = np.random.default_rng(7).random((64, 64, 64), np.float32)
def noise(P, cell, seed=0):
    """Soft random field over space, 0 to 1. cell: size of a spot, one number or one per axis."""
    q = P/np.asarray(cell, np.float32)+np.float32(seed*17.31+40); i = np.floor(q).astype(np.int32); f = q-i; f = f*f*(3-2*f); i &= 63; j = (i+1) & 63; x, y, z = f.T; a, b = i.T, j.T
    g = lambda A, B, C: _L[A[0], B[1], C[2]]; I = lambda t, u, v: u+(v-u)*t
    return I(x, I(y, I(z, _L[a[0],a[1],a[2]], _L[a[0],a[1],b[2]]), I(z, _L[a[0],b[1],a[2]], _L[a[0],b[1],b[2]])), I(y, I(z, _L[b[0],a[1],a[2]], _L[b[0],a[1],b[2]]), I(z, _L[b[0],b[1],a[2]], _L[b[0],b[1],b[2]])))
def fbm(P, cell, seed=0, n=3): cell = np.asarray(cell, np.float32); return sum(noise(P, cell/2**i, seed+i*3)/2**i for i in range(n))/sum(.5**i for i in range(n))

# ---- the flat boards
GLYPHS = {}; FONT = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'
def glyphs(text, font=FONT):
    if (text, font) not in GLYPHS:
        c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(font, check_existing=True); c.resolution_u = 4; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update(); me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:2] for v in me.vertices]); T = V[np.array([t.vertices[:] for t in me.loop_triangles])]; lo, hi = V.min(0), V.max(0); GLYPHS[text, font] = (T-(lo+hi)/2)/(hi[1]-lo[1]); bpy.data.objects.remove(o)
    return GLYPHS[text, font]
def seg_dist(U, V, A, B): e = B-A; t = np.clip(((U-A[0])*e[0]+(V-A[1])*e[1])/max(e@e, 1e-12), 0, 1); return np.hypot(U-A[0]-t*e[0], V-A[1]-t*e[1])
def inside(U, V, poly):
    r = np.zeros(U.shape, bool); poly = np.asarray(poly, float)
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        if y0 != y1: r ^= ((y0 > V) != (y1 > V)) & (U < (x1-x0)*(V-y0)/(y1-y0)+x0)
    return r
class Board:
    """kind: S (s, z), T (s, x) seen from above, B (s, x) from below. k: pixels per metre. box: only the skin inside it."""
    def __init__(b, kind, lo, hi, k=300, box=None):
        b.kind, b.k, b.box = kind, k, box; v = 2 if kind == 'S' else 0; b.u0, b.v0 = lo[1]-.05, (lo[v] if v else -max(abs(lo[0]), abs(hi[0])))-.05; b.u1, b.v1 = hi[1]+.05, (hi[v] if v else max(abs(lo[0]), abs(hi[0])))+.05
        b.W, b.H = int((b.u1-b.u0)*k)+1, int((b.v1-b.v0)*k)+1; z = lambda v=0: np.full((b.H, b.W), v, np.float32); b.seam, b.rivet, b.lift, b.streak = z(), z(), z(), z(); b.tone = z(1); b.inks = {1: None, -1: None}; b.taken = []
        V, U = np.mgrid[0:b.H, 0:b.W].astype(np.float32); b.U, b.V = (U+.5)/k+b.u0, (V+.5)/k+b.v0; b.rng = np.random.default_rng(int(b.W*7+b.H))
    def win(b, lo, hi, pad=2):
        a = np.maximum(np.floor((np.array(lo)-[b.u0, b.v0])*b.k-pad), 0).astype(int); c = np.minimum(np.ceil((np.array(hi)-[b.u0, b.v0])*b.k+pad), (b.W, b.H)).astype(int); return None if (c <= a).any() else np.s_[a[1]:c[1], a[0]:c[0]]
    def stroke(b, layer, pts, width, v=1.):
        r = max(width/2*b.k, .6); P = np.asarray(pts, float)
        for A, B in zip(P, P[1:]):
            n = max(1, int(np.linalg.norm(B-A)*b.k/160))
            for i in range(n):
                c, d = A+(B-A)*i/n, A+(B-A)*(i+1)/n; w = b.win(np.minimum(c, d), np.maximum(c, d), r+2)
                if w: layer[w] = np.maximum(layer[w], v*np.clip(r+.5-seg_dist(b.U[w], b.V[w], c, d)*b.k, 0, 1))
    def mirror(b, pts): return [pts] if b.kind == 'S' else [pts, [(u, -v) for u, v in pts]]
    def line(b, pts, width=.007, rivets=.05, off=.022, v=1.):
        for p in b.mirror([tuple(q) for q in pts]):
            b.stroke(b.seam, p, width, v)
            if rivets: b.bolts(p, rivets, off); b.bolts(p, rivets, -off)
    def bolts(b, pts, gap=.05, off=0., size=.0085):
        P = np.asarray(pts, float)
        for A, B in zip(P, P[1:]):
            L = np.linalg.norm(B-A)
            if L < gap*.6: continue
            d = (B-A)/L; n = np.array([-d[1], d[0]])*off; m = max(int(L/gap), 1)
            for i in range(m): c = A+(B-A)*(i+.5)/m+n; b.stroke(b.rivet, [c, c+1e-5], size)
    def door(b, u0, u1, v0, v1, kind='hatch', r=.025, tone=None):
        """hatch: screwed on. door: hinges and a latch. vent: slots. raise: a doubler plate. walk: rough black strip."""
        for q in ([(v0, v1)] if b.kind == 'S' or v0 < 0 < v1 else [(v0, v1), (-v1, -v0)]):
            a, c = q; P = rounded([(u0,a),(u1,a),(u1,c),(u0,c)], r, 4); P = [tuple(p) for p in P]; P.append(P[0]); w = b.win((u0,a), (u1,c)); b.taken.append((u0,u1,a,c))
            if not w: continue
            m = inside(b.U[w], b.V[w], P); t = tone or 1+b.rng.uniform(-.07,.07)
            if kind == 'raise': b.lift[w] = np.maximum(b.lift[w], m*1.); b.bolts(P, .045, .014); continue
            if kind == 'walk': b.paint(P[:-1], (.018,.018,.019), .9, mirror=False); continue
            b.tone[w] = np.where(m, t, b.tone[w]); b.stroke(b.seam, P, .008)
            if kind == 'hatch': cu, cv = (u0+u1)/2, (a+c)/2; b.bolts([(cu+(x-cu)*max(1-.036/max(u1-u0, .01), .2), cv+(y-cv)*max(1-.036/max(c-a, .01), .2)) for x, y in P], .05)
            if kind == 'door':
                for f in (.18, .82): h = u0+(u1-u0)*f; b.stroke(b.lift, [(h-.035,c+.004),(h+.035,c+.004)], .022); b.stroke(b.seam, [(h-.035,c+.004),(h+.035,c+.004)], .005, .6)
                for f in ((.3,.7) if u1-u0 > .35 else (.5,)): h = u0+(u1-u0)*f; b.stroke(b.seam, [(h-.025,a+.035),(h+.025,a+.035)], .016, .8)
            if kind == 'vent':
                n = max(int((c-a)/.035), 2)
                for i in range(n): y = a+.02+(c-a-.04)*(i+.5)/n; b.stroke(b.seam, [(u0+.025,y),(u1-.025,y)], .014, 1.6)
    def free(b, u0, u1, v0, v1, g=.03): return not any(u0 < q[1]+g and u1 > q[0]-g and v0 < q[3]+g and v1 > q[2]-g for q in b.taken)
    def ink(b, side):
        if b.inks[side] is None: b.inks[side] = np.zeros((b.H, b.W, 4), np.float32)
        return b.inks[side]
    def paint(b, poly, color, a=1., sides=(1, -1), mirror=True):
        for p in (b.mirror(poly) if mirror else [poly]):
            p = np.asarray(p, float); w = b.win(p.min(0), p.max(0))
            if not w: continue
            q = .25/b.k; m = sum(inside(b.U[w]+i*q, b.V[w]+j*q, p) for i in (-1, 1) for j in (-1, 1))/4*a
            for s in (sides if b.kind == 'S' else (1,)): b.lay(b.ink(s), w, m, color)
    def lay(b, I, w, m, color): m = m[..., None].astype(np.float32); I[w][..., :3] = I[w][..., :3]*(1-m)+np.asarray(color, np.float32)*m; I[w][..., 3:] = I[w][..., 3:]*(1-m)+m
    def stripe(b, pts, width, color, a=1., sides=(1, -1), mirror=True):
        for p in (b.mirror(pts) if mirror else [pts]):
            P = np.asarray(p, float); w = b.win(P.min(0)-width, P.max(0)+width)
            if w:
                d = np.min([seg_dist(b.U[w], b.V[w], c, e) for c, e in zip(P, P[1:])], 0); m = np.clip((width/2-d)*b.k+.5, 0, 1)*a
                for s in (sides if b.kind == 'S' else (1,)): b.lay(b.ink(s), w, m, color)
    def text(b, word, u, v, size, color=(.015,.015,.016), a=.85, sides=(1, -1), turn=0, font=FONT, stretch=1.):
        """size: letter height. On the side both sides read from left to right. On top turn 0 reads with the nose to the left."""
        for s in (sides if b.kind == 'S' else (1,)):
            T = glyphs(word, font)*size*[stretch, 1]; c, d = math.cos(math.radians(turn)), math.sin(math.radians(turn)); T = np.stack([T[..., 0]*c-T[..., 1]*d, T[..., 0]*d+T[..., 1]*c], -1); f = np.array([-1, 1] if (b.kind == 'S' and s > 0) else [1, 1] if b.kind == 'S' or b.kind == 'B' else [1, -1]); T = T*f+[u, v]; w = b.win(T.reshape(-1, 2).min(0), T.reshape(-1, 2).max(0))
            if not w: continue
            m = np.zeros(b.U[w].shape, np.float32); q = .25/b.k
            for t in T:
                x = b.win(t.min(0), t.max(0), 1)
                if x: z = np.s_[x[0].start-w[0].start:x[0].stop-w[0].start, x[1].start-w[1].start:x[1].stop-w[1].start]; m[z] = np.maximum(m[z], sum(inside(b.U[x]+i*q, b.V[x]+j*q, t) for i in (-1, 1) for j in (-1, 1))/4)
            b.lay(b.ink(s), w, m*a, color)
    def panels(b, stations, rows, gap=.055, skip=.12, hatches=26, lo=None, hi=None):
        """Seams at stations and along rows (functions of s), rivets beside them, and small doors here and there."""
        rows = [r if callable(r) else (lambda s, r=r: r+0*np.asarray(s, float)) for r in rows]; u0, u1 = min(stations), max(stations); S = np.linspace(u0, u1, 60)
        for r in rows: b.line(list(zip(S, r(S))), .006, gap)
        for a in stations:
            z = [float(r(a)) for r in rows]; z = [lo if lo is not None else b.v0]+z+[hi if hi is not None else b.v1]
            for i in range(len(z)-1):
                if b.rng.random() > skip and z[i+1]-z[i] > .06: b.line([(a, z[i]), (a, z[i+1])], .006, gap)
        for a, c in zip(stations, stations[1:]):                                    # every panel has its own slight shade
            for i in range(-1, len(rows)):
                x = np.s_[:, max(int((a-b.u0)*b.k), 0):max(int((c-b.u0)*b.k), 0)]; lo_ = rows[i](b.U[x]) if i >= 0 else -99; hi_ = rows[i+1](b.U[x]) if i+1 < len(rows) else 99; m = (b.V[x] >= lo_) & (b.V[x] < hi_); b.tone[x] = np.where(m & (b.tone[x] == 1), 1+b.rng.uniform(-.045,.045), b.tone[x])
        for _ in range(hatches*6):
            if hatches <= 0: break
            u, v = b.rng.uniform(u0+.1, u1-.4), b.rng.uniform(b.v0+.05, b.v1-.2); w, h = b.rng.choice([.12,.18,.26,.36]), b.rng.choice([.09,.14,.20,.26]); near = min(min(abs(u-a), abs(u+w-a)) for a in stations) < .05 or any(a > u and a < u+w for a in stations) or any(v-.04 < float(r(u+w/2)) < v+h+.04 for r in rows)
            if near or not b.free(u, u+w, v, v+h): continue
            b.door(u, u+w, v, v+h, b.rng.choice(['hatch','hatch','door','vent','raise'], p=[.42,.12,.24,.10,.12])); hatches -= 1
    def rain(b):
        """Dirt that runs down from the seams (on the side) or back along them (top and belly)."""
        src = np.clip(b.seam+b.rivet*.5, 0, 1)*(b.rng.random((b.H, b.W), np.float32)**3 if b.kind != 'S' else np.repeat(np.repeat(b.rng.random((b.H//24+1, b.W//3+1), np.float32)**3, 24, 0), 3, 1)[:b.H, :b.W]).astype(np.float32); o = src.copy(); keep = 1-1/(.16*b.k)
        if b.kind == 'S':
            for i in range(b.H-2, -1, -1): o[i] = np.maximum(o[i], o[i+1]*keep)
        else:
            for i in range(1, b.W): o[:, i] = np.maximum(o[:, i], o[:, i-1]*keep)
        b.streak = np.clip(o, 0, 1).astype(np.float32); b.U = b.V = None      # the boards are big, let go of what is done
    def pack(b):
        """Half the memory for a finished board."""
        for l in ('seam', 'rivet', 'lift', 'streak', 'tone'): setattr(b, l, getattr(b, l).astype(np.float16))
        b.inks = {s: None if I is None else I.astype(np.float16) for s, I in b.inks.items()}
    def read(b, layer, P):
        v = P[:, 2] if b.kind == 'S' else P[:, 0]; x, y = np.clip((P[:, 1]-b.u0)*b.k-.5, 0, b.W-1.01), np.clip((v-b.v0)*b.k-.5, 0, b.H-1.01); i, j = x.astype(np.int32), y.astype(np.int32); p, q = (x-i).astype(np.float32), (y-j).astype(np.float32)
        if layer.ndim == 3: p, q = p[:, None], q[:, None]
        return (layer[j, i]*(1-p)+layer[j, i+1]*p)*(1-q)+(layer[j+1, i]*(1-p)+layer[j+1, i+1]*p)*q

# ---- the skin laid out flat
def unwrap(o):
    bpy.ops.object.select_all(action='DESELECT'); me = o.data; me.uv_layers.new(name='UVMap'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.context.tool_settings.mesh_select_mode = (False, False, True); k = [m.name for m in me.materials].index('look_skin'); bm = bmesh.from_edit_mesh(me)
    for f in bm.faces: f.select_set(f.material_index == k)
    bmesh.update_edit_mesh(me); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0016, area_weight=.4, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
def layout(o, N):
    """For every pixel: the place on the aircraft and the way the skin looks there."""
    me = o.data; k = [m.name for m in me.materials].index('look_skin'); me.calc_loop_triangles(); n = len(me.loop_triangles); mi = np.zeros(n, int); me.loop_triangles.foreach_get('material_index', mi); L = np.zeros(n*3, int); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3)[mi == k]; vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi)
    uv = np.zeros(len(me.loops)*2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)*N; co = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)*(1,-1,1); cn = np.array([c.vector for c in me.corner_normals])*(1,-1,1)
    pos = np.zeros((N, N, 3), np.float32); nor = np.zeros((N, N, 3), np.float32); got = np.zeros((N, N), bool); T = uv[L]; lo = np.maximum(np.floor(T.min(1)-1), 0).astype(int); hi = np.minimum(np.ceil(T.max(1)+1), N).astype(int); X = np.arange(N)+.5
    for t in range(len(L)):
        (ax, ay), (bx, by), (cx, cy) = T[t]; d = (bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
        if abs(d) < 1e-9: continue
        x0, y0 = lo[t]; x1, y1 = hi[t]; x, y = X[x0:x1][None]-ax, X[y0:y1][:, None]-ay; v = (x*(cy-ay)-(cx-ax)*y)/d; w = ((bx-ax)*y-x*(by-ay))/d; q = (v >= -.001) & (w >= -.001) & (v+w <= 1.001)
        if q.any(): v, w = v[q], w[q]; B = np.stack([1-v-w, v, w], -1); s = np.s_[y0:y1, x0:x1]; pos[s][q] = B@co[vi[L[t]]]; nor[s][q] = B@cn[L[t]]; got[s][q] = True
    for _ in range(4):
        for ax, st in ((0,1),(0,-1),(1,1),(1,-1)): r = np.roll(got, st, ax); e = ~got & r; pos[e] = np.roll(pos, st, ax)[e]; nor[e] = np.roll(nor, st, ax)[e]; got |= e
    return pos, nor, got
def bake(objs, o, N=1024, say=print):
    """Soft shadows. For the skin they go into a picture, for the small parts onto their corners."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 1.4
    for m in KINDS.values():
        if m.name != 'look_skin': e = m.node_tree.nodes.new('ShaderNodeTexImage'); e.image = bpy.data.images.new('junk', 8, 8); m.node_tree.nodes.active = e
    m = bpy.data.materials['look_skin']; nt = m.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tex; pick = lambda q: (bpy.ops.object.select_all(action='DESELECT'), q.select_set(True), setattr(bpy.context.view_layer.objects, 'active', q))
    def grab(kind, name, N, **k): im = bpy.data.images.new(name, N, N, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; tex.image = im; pick(o); bpy.ops.object.bake(type=kind, margin=6, use_clear=True, **k); a = np.zeros(N*N*4, np.float32); im.pixels.foreach_get(a); return a.reshape(N, N, 4)[..., 0]
    for q in objs.values(): q.hide_render = q.name in ('rotor', 'rotor2', 'tail', 'prop', 'glass')
    ao = grab('AO', 'ao', N//2); say('shadows')
    nt.nodes.remove(tex)
    for q in objs.values(): q.hide_render = q.name == 'glass'
    for q in objs.values():
        if q.name == 'glass': continue
        a = q.data.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); q.data.color_attributes.active_color = a; pick(q); bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); n = len(q.data.loops); s = np.zeros(n*4, np.float32); q.data.color_attributes['AO'].data.foreach_get('color', s); c = np.zeros(n*4, np.float32); q.data.color_attributes['Col'].data.foreach_get('color', c); s, c = s.reshape(-1, 4)[:, :1], c.reshape(-1, 4)
        keep = np.zeros(len(q.data.polygons), int); q.data.polygons.foreach_get('material_index', keep); cnt = np.zeros(len(keep), int); q.data.polygons.foreach_get('loop_total', cnt); free = np.repeat(np.array([m_.name in ('look_skin', 'look_glass') or 'glow' in m_.name for m_ in q.data.materials])[keep], cnt); f = np.where(free[:, None], 1, .30+.70*np.clip(s*1.15, 0, 1)); c[:, :3] *= f; q.data.color_attributes['Col'].data.foreach_set('color', c.ravel()); q.data.color_attributes.remove(q.data.color_attributes['AO']); q.data.color_attributes.active_color = q.data.color_attributes['Col']
    for q in objs.values(): q.hide_render = False
    return ao
def edges(o, N, reach=.022):
    """Where paint rubs off: 1 on corners of the skin that stick out, 0 a little away from them. Drawn as soft strokes in the flat picture."""
    bm = bmesh.new(); bm.from_mesh(o.data); uv = bm.loops.layers.uv[0]; k = [m.name for m in o.data.materials].index('look_skin'); out = np.zeros((N, N), np.float32); G = np.arange(N, dtype=np.float32)+.5; by = {}
    for e in bm.edges: by.setdefault(tuple(sorted((tuple(np.round(e.verts[0].co, 3)), tuple(np.round(e.verts[1].co, 3))))), []).append(e)     # parts that only touch count as joined
    for es in by.values():
        f = [q for e in es for q in e.link_faces]; e = es[0]; L = e.calc_length()
        if len(f) != 2 or L < 1e-3 or f[0].normal.angle(f[1].normal, 0) < .42 or (f[1].calc_center_median()-f[0].calc_center_median()).dot(f[0].normal) > 0: continue
        for q in es:
            for l in q.link_loops:
                if l.face.material_index != k: continue
                A, B = np.array(l[uv].uv)*N, np.array(l.link_loop_next[uv].uv)*N; r = np.linalg.norm(B-A)/L*reach
                if r < .5 or r > 60: continue
                n = max(1, int(np.linalg.norm(B-A)/64))
                for i in range(n):
                    c, d = A+(B-A)*i/n, A+(B-A)*(i+1)/n; x0, y0 = np.maximum(np.floor(np.minimum(c, d)-r), 0).astype(int); x1, y1 = np.minimum(np.ceil(np.maximum(c, d)+r), N).astype(int)
                    if x1 > x0 and y1 > y0: w = np.s_[y0:y1, x0:x1]; out[w] = np.maximum(out[w], 1-seg_dist(G[None, x0:x1], G[y0:y1, None], c, d)/r)
    bm.free(); return out
def cached(objs, o, N, say):
    """The baked shadows only change with the shape. With GUNSHIP_CACHE set to a folder they are kept there."""
    import os, hashlib; d = os.environ.get('GUNSHIP_CACHE')
    if not d: return bake(objs, o, N, say=say)
    h = hashlib.md5(str(N).encode())
    for q in objs.values(): c = np.zeros(len(q.data.vertices)*3, np.float32); q.data.vertices.foreach_get('co', c); h.update(np.round(c, 4).tobytes()); a = np.zeros(len(q.data.loops)*4, np.float32); q.data.color_attributes['Col'].data.foreach_get('color', a); h.update(a.tobytes())
    f = os.path.join(d, h.hexdigest()+'.npz')
    if os.path.exists(f):
        z = np.load(f)
        for n, q in objs.items():
            if n in z: q.data.color_attributes['Col'].data.foreach_set('color', z[n])
        return z['_ao']
    ao = bake(objs, o, N, say=say); out = {'_ao': ao}
    for n, q in objs.items(): a = np.zeros(len(q.data.loops)*4, np.float32); q.data.color_attributes['Col'].data.foreach_get('color', a); out[n] = a
    np.savez(f, **out); return ao
def big(a, n):
    """Twice (or more) the pixels, softly."""
    if a.shape[0] == n: return a
    k = n//a.shape[0]; a = np.repeat(np.repeat(a, k, 0), k, 1); return blur(a, k)
def blur(a, n=1):
    for _ in range(n): a = (np.roll(a, 1, 0)+2*a+np.roll(a, -1, 0))/4; a = (np.roll(a, 1, 1)+2*a+np.roll(a, -1, 1))/4
    return a

class Texels: pass
def pictures(C, objs, N=4096):
    """C: the gunship's module. C.boards(B) draws on the boards, C.camo(p) gives colours. Returns colour, finish (AO, roughness, metal) and normals."""
    import time; t0 = time.time(); say = lambda q: print('   %-8s %.1f s' % (q, time.time()-t0), flush=True); o = objs['hull']; unwrap(o); say('unwrap'); pos, nor, got = layout(o, N); say('layout'); ao = big(cached(objs, o, 1024, say), N); say('bake'); edge = edges(o, N); say('edges')
    lo, hi = pos[got].min(0), pos[got].max(0); B = {'S': Board('S', lo, hi), 'T': Board('T', lo, hi), 'B': Board('B', lo, hi)}
    for (kind, name), what, pts in SEAMS:
        if what == 'box': B[name] = Board(kind, pts[0], pts[1], 300, pts) if name not in B else B[name]
    for name, (kind, a, b) in getattr(C, 'BOXES', {}).items(): B[name] = Board(kind, a, b, 300, (np.array(a), np.array(b)))
    for (kind, name), what, pts in SEAMS:
        if what == 'line': b = B[name]; b.stroke(b.seam, pts, .007); b.bolts(pts, .05, .022); b.bolts(pts, .05, -.022); b.kind != 'S' and [b.stroke(b.seam, [(u, -v) for u, v in pts], .007), b.bolts([(u, -v) for u, v in pts], .05, .022), b.bolts([(u, -v) for u, v in pts], .05, -.022)]
    C.boards(B)
    for b in B.values(): b.rain(); b.pack()
    keys = list(B); say('boards'); where = np.flatnonzero(got); pos, nor, ao, edge = pos.reshape(-1, 3), nor.reshape(-1, 3), ao.ravel(), edge.ravel()
    c = np.zeros((N*N, 3), np.float32); finish = np.zeros((N*N, 3), np.float32); finish[:] = (1, .6, 0); H = np.zeros(N*N, np.float32); W = np.zeros(N*N, np.float32)
    def tile(k):                                      # a small piece of the skin from start to end, so little has to be kept in memory
        i = where[k]; r = shade(C, B, keys, pos[i], nor[i], np.clip(ao[i]*1.1, 0, 1), edge[i]); c[i], finish[i], H[i], W[i] = r
    list(POOL.map(tile, [np.s_[i:i+(1 << 18)] for i in range(0, len(where), 1 << 18)])); del pos, nor, ao, edge, B, where; say('painted'); H, W = H.reshape(N, N), W.reshape(N, N)
    k = N/4096; g = 1.15*k**.5; H = blur(H, 1) if N > 2048 else H; ok = got & np.roll(got, 1, 0) & np.roll(got, -1, 0) & np.roll(got, 1, 1) & np.roll(got, -1, 1); w = 3.2/k*getattr(C, 'WAVY', 1.); H = H*g+W*w; del W
    dx, dy = np.where(ok, np.roll(H, -1, 1)-np.roll(H, 1, 1), 0), np.where(ok, np.roll(H, -1, 0)-np.roll(H, 1, 0), 0); del H; q = 1/np.sqrt(dx*dx+dy*dy+1); normal = np.stack([-dx*q, -dy*q, q], -1)*.5+.5; del dx, dy, q; normal[~got] = (.5,.5,1)
    c, finish = c.reshape(N, N, 3), finish.reshape(N, N, 3); c[~got] = c[::7, ::7][got[::7, ::7]].mean(0)
    import resource; say('done, %d%% of the picture used, at most %.1f GB' % (got.mean()*100, resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e9)); return c, finish, normal
def shade(C, B, keys, P, Nr, ao, edge):
    """Colour, finish, depth and waviness of some points of the skin."""
    p = Texels(); p.P, p.N = P, Nr/np.maximum(np.linalg.norm(Nr, axis=1, keepdims=True), 1e-6); p.x, p.s, p.z = p.P.T; p.nx, p.ns, p.nz = p.N.T; p.ao, p.edge = ao, edge; n = len(p.x)
    p.up = step_(.1, .9, p.nz); which = np.full(n, -1, np.int8); side = np.abs(p.nx) >= np.abs(p.nz)*.95; which[side] = 0; which[~side & (p.nz > 0)] = 1; which[~side & (p.nz <= 0)] = 2
    for i, q in enumerate(keys):
        b = B[q]
        if b.box is None: continue
        ax = np.abs(p.x) if b.box[0][0] >= -.02 else p.x; m = (ax >= b.box[0][0]) & (ax <= b.box[1][0]) & (p.s >= b.box[0][1]) & (p.s <= b.box[1][1]) & (p.z >= b.box[0][2]) & (p.z <= b.box[1][2]) & ((np.abs(p.nx) if b.kind == 'S' else np.abs(p.nz)) > .35); which[m] = i
    L = {q: np.zeros(n, np.float32) for q in ('seam', 'rivet', 'lift', 'streak')}; L['tone'] = np.ones(n, np.float32); ink = np.zeros((n, 4), np.float32)
    for i, q in enumerate(keys):
        b = B[q]; m = np.nonzero(which == i)[0]
        if not len(m): continue
        Q = p.P[m]
        for l in L: L[l][m] = b.read(getattr(b, l), Q)
        for sd in (1, -1):
            I = b.inks[sd] if b.kind == 'S' else b.inks[1]; k = (Q[:, 0] > 0) == (sd > 0)
            if q == 'S': k &= np.abs(Q[:, 0]) < getattr(C, 'REACH', 1.3)       # markings on the body stay off the stores
            if I is not None and k.any(): ink[m[k]] = b.read(I, Q[k])
    p.noise = lambda cell, seed=0, k=3: fbm(p.P, cell, seed, k); p.fine = p.noise(.14, 3, 3); p.cloud = p.noise(1.1, 9, 3); p.flow = p.noise((.07,1.3,.07), 21, 2); fine, cloud, flow = p.fine, p.cloud, p.flow
    r = C.camo(p); col, rough = (r if isinstance(r, tuple) else (r, .60)); col = np.array(np.broadcast_to(col, (n, 3)), np.float32); rough = np.array(np.broadcast_to(np.float32(rough), n))
    wearK, dirtK = getattr(C, 'WEAR', 1.), getattr(C, 'DIRT', 1.); mud = np.asarray(getattr(C, 'MUD', (.12,.10,.075)), np.float32)
    col *= (L['tone']*(1+.13*(cloud-.5)+.06*(fine-.5)+.05*(flow-.5)))[:, None]; gray = col.mean(1, keepdims=True); f = (.16*p.up*(.5+cloud))[:, None]; col = col*(1-f)+(gray*.6+col*.4)*1.35*f          # the sun bleaches what looks up
    a = ink[:, 3:]*(.86+.14*(fine[:, None] > .38)); col = col*(1-a)+(ink[:, :3]/np.maximum(ink[:, 3:], 1e-4))*a; rough -= .05*ink[:, 3]
    metal = np.zeros(n, np.float32); e = p.edge; rub = step_(.42, .60, e*.62+fine*.42)*wearK; col = mix(col, col*1.45+.030, .75*rub); chip = step_(.60, .66, e*.50+fine*.52)*min(wearK, 1.2); col = mix(col, np.array((.30,.30,.29), np.float32), .75*np.clip(chip, 0, 1)); metal += .75*np.clip(chip, 0, 1); rough = rough*(1-.35*np.clip(chip, 0, 1))
    grime = np.clip((1-p.ao)*1.1-.18, 0, 1)*(.55+.5*cloud)*dirtK; col = mix(col, col*.42+mud*.10, np.clip(grime, 0, .85)); st = L['streak']*(.4+.6*cloud)*.42*dirtK; col *= (1-.55*np.clip(st, 0, 1))[:, None]; rough += .12*st+.10*grime
    low = step_(C.FLOOR+1.9, C.FLOOR+.7, p.z+(cloud-.5)*.9)*step_(.42, .62, fine)*.5*dirtK; col = mix(col, mud, np.clip(low, 0, .55)); rough += .15*low
    for (x, s, z), rad, amt in getattr(C, 'HEAT', []): q = p.P-np.array([x, s, z], np.float32); q[:, 0] = np.abs(p.x)-abs(x) if x else p.x; ds = np.where(q[:, 1] > 0, q[:, 1]*.34, q[:, 1]*1.6); h = np.exp(-(q[:, 0]**2+ds**2+(q[:, 2]*1.1)**2)/rad**2)*amt*(.55+.8*flow); col = mix(col, np.array((.012,.011,.010), np.float32), np.clip(h, 0, .88)); rough += .15*np.clip(h, 0, 1)
    col *= (1-.62*np.clip(L['seam'], 0, 1))[:, None]; col *= (1-.24*L['rivet'])[:, None]; metal += .25*L['rivet']*(fine > .55); rough += .16*(cloud-.5)+.18*(fine-.5)-.08*flow+.15*np.clip(L['seam'], 0, 1)
    return np.clip(col, 0, 1), np.stack([.25+.75*p.ao, np.clip(rough, .18, .95), np.clip(metal, 0, 1)], -1), -1.15*np.clip(L['seam'], 0, 1.6)+.55*L['rivet']+.75*L['lift']+.05*(fine-.5), p.noise(.24, 31, 2)        # the last one: metal sheets are never quite flat between their rivets
def srgb(c): return np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4)-.055)
def image(name, a, data=False):
    h, w = a.shape[:2]; o = np.ones((h, w, 4), np.float32); o[..., :3] = a; im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; im.pixels.foreach_set(o.ravel()); im.update(); return im
def dress(pics):
    """Put the pictures on the skin, for renders."""
    c, f, n = pics; nt = bpy.data.materials['look_skin'].node_tree; b = nt.nodes['Principled BSDF']; ims = image('colour', srgb(c)), image('finish', f, True), image('depth', n, True); T = []
    for im in ims: t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; T.append(t)
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nm = nt.nodes.new('ShaderNodeNormalMap'); mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = .55
    nt.links.new(T[1].outputs[0], sep.inputs[0]); nt.links.new(T[0].outputs[0], mul.inputs[6]); nt.links.new(sep.outputs[0], mul.inputs[7]); nt.links.new(mul.outputs[2], b.inputs['Base Color']); nt.links.new(sep.outputs[1], b.inputs['Roughness']); nt.links.new(sep.outputs[2], b.inputs['Metallic']); nt.links.new(T[2].outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
