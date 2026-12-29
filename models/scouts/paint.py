# Paints a scout. Every pixel of the picture knows its place in space, so stripes and seams run on over every part.
# Makes three pictures: colour, finish (green roughness, blue metal) and depth (normal map).
import bpy, bmesh, math, time
import numpy as np
from clay import outline, step, curve
import bits

# ---- noise and colour
_lat = {}
def noise(p, cell, seed=0):
    """Soft random field in space, 0 to 1. cell can be one size or three."""
    g = _lat.setdefault(seed, np.random.default_rng(seed+5).random((32, 32, 32), np.float32)); q = p/np.asarray(cell, np.float32)+np.float32(50.37); i = np.floor(q).astype(np.int32); f = q-i; f = f*f*(3-2*f); i &= 31; j = (i+1) & 31; o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o+g[(j if a else i)[:, 0], (j if b else i)[:, 1], (j if c else i)[:, 2]]*(f[:, 0] if a else 1-f[:, 0])*(f[:, 1] if b else 1-f[:, 1])*(f[:, 2] if c else 1-f[:, 2])
    return o.astype(np.float32)
def fbm(p, cell, seed=0, n=4): return sum(noise(p, np.asarray(cell)/2**i, seed+i)/2**i for i in range(n))/sum(.5**i for i in range(n))
def rgb(h): c = np.array([int(h[i:i+2], 16)/255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(np.float32)
def mix(a, b, t): return a+(b-a)*np.asarray(t, np.float32)[..., None]

# kind: colour, roughness, metal
LOOK = {'skin': ('#808080',.45,0), 'dark': ('#1b1d1f',.62,0), 'black': ('#0b0b0c',.55,0), 'steel': ('#5c6064',.42,.85), 'metal': ('#94979a',.36,.9), 'bare': ('#c9ccce',.18,1), 'gun': ('#2a2c2f',.40,.75), 'rubber': ('#121213',.82,0),
    'cabin': ('#24272a',.72,0), 'seat': ('#3a3d36',.88,0), 'suit': ('#59604a',.90,0), 'vest': ('#3c4233',.86,0), 'skinface': ('#a87355',.55,0), 'helmet': ('#c8c6bb',.30,0), 'strap': ('#8c7b55',.85,0), 'burnt': ('#6d5a4c',.45,.8), 'brass': ('#b0863c',.32,.95),
    'blade': ('#26282a',.55,0), 'accent': ('#b3261e',.38,0), 'olive': ('#4b5138',.6,0), 'store': ('#50554a',.55,0), 'warn': ('#c8541a',.5,0), 'boot': ('#1a1613',.7,0), 'screenbody': ('#101010',.4,0), 'hose': ('#2a2420',.7,0), 'copper': ('#a4623c',.35,.95), 'belly': ('#808080',.5,0), 'tyre': ('#151516',.88,0)}

VIEW = {'S': (0, lambda p: (p[:, 1], p[:, 2])), 'R': (0, lambda p: (p[:, 1], p[:, 2])), 'L': (0, lambda p: (p[:, 1], p[:, 2])), 'T': (2, lambda p: (p[:, 1], p[:, 0])), 'B': (2, lambda p: (p[:, 1], p[:, 0])), 'F': (1, lambda p: (p[:, 0], p[:, 2]))}
class Paint:
    """The picture as a list of pixels. p place, n direction, kind and group of the part."""
    def __init__(q, p, n, kind, group, edge, ao):
        q.p, q.n, q.kind, q.group, q.edge, q.ao = p, n, kind, group, edge, ao; m = len(p); q.col = np.zeros((m, 3), np.float32); q.rough = np.zeros(m, np.float32); q.metal = np.zeros(m, np.float32); q.h = np.zeros(m, np.float32); q.gap = np.zeros(m, np.float32); q.tone = np.ones(m, np.float32); q.wear = np.ones(m, np.float32)
        for k, (c, r, t) in q.look.items() if hasattr(q, 'look') else LOOK.items(): i = kind == bits.KINDS.index(k); q.col[i] = rgb(c); q.rough[i] = r; q.metal[i] = t
        q.is_skin = kind == bits.KINDS.index('skin'); q.idx = {}; q.on = q.is_skin
        for v, (ax, _) in VIEW.items(): d = {'S': np.abs(n[:, 0]), 'R': n[:, 0], 'L': -n[:, 0], 'T': n[:, 2], 'B': -n[:, 2], 'F': -n[:, 1]}[v]; i = np.flatnonzero(q.is_skin & (d > (.35 if v in 'SRL' else .45))); q.idx[v] = i[np.argsort(p[i, 1])]
        q.keys = {v: p[i, 1] for v, i in q.idx.items()}
    def of(q, kind): return np.flatnonzero(q.kind == bits.KINDS.index(kind))
    def near(q, view, lo, hi):
        """Skin pixels of one view between two stations (s), and their flat coordinates."""
        a, b = np.searchsorted(q.keys[view], (lo, hi)); i = q.idx[view][a:b]; return i, *VIEW[view][1](q.p[i])
    def _ends(q, view, pts, w): P = np.array(pts); return (-9, 9) if view == 'F' else (P[:, 0].min()-w, P[:, 0].max()+w)
    # -- drawing on the skin
    def ink(q, i, color, a, rough=None, metal=None):
        q.col[i] = mix(q.col[i], np.asarray(color, np.float32), a)
        if rough is not None: q.rough[i] += (rough-q.rough[i])*a
        if metal is not None: q.metal[i] += (metal-q.metal[i])*a
    def _seam(q, i, d, w, depth): m = np.clip((w/2-np.abs(d))/.0022+.5, 0, 1); q.gap[i] = np.maximum(q.gap[i], m*min(1, depth/.002)); q.h[i] -= m*depth
    def _bolts(q, i, d, along, gap, off, size=.0045):
        r = np.hypot(np.abs(d)-off, (along/gap-np.round(along/gap))*gap); m = np.clip((size-r)/.002+.5, 0, 1); q.h[i] -= m*.0009; q.tone[i] *= 1-.30*m
    def seam(q, view, pts, w=.006, depth=.002, bolts=0., closed=False, off=.022):
        """A panel gap along a line, with a row of screws beside it if bolts is a distance."""
        P = [np.array(p, float) for p in pts]; P = P+P[:1] if closed else P; i, a, b = q.near(view, *q._ends(view, pts, .06))
        if not len(i): return
        D = np.full(len(i), 9., np.float32); A = np.zeros(len(i), np.float32); run = 0
        for u, v in zip(P, P[1:]):
            e = v-u; L = np.linalg.norm(e); t = np.clip(((a-u[0])*e[0]+(b-u[1])*e[1])/(L*L), 0, 1); d = np.hypot(a-u[0]-t*e[0], b-u[1]-t*e[1]); m = d < D; D[m] = d[m]; A[m] = run+t[m]*L; run += L
        q._seam(i, D, w, depth)
        if bolts: q._bolts(i, D, A, bolts, off)
    def cut(q, n, c, w=.006, depth=.002, bolts=0., where=None, off=.022):
        """A seam all the way round where a flat plane meets the body. n: (x, s, z) direction, c: distance."""
        n = np.array(n, float); n /= np.linalg.norm(n); d = q.p@n.astype(np.float32)-c; i = np.flatnonzero(q.on & (np.abs(d) < .06))
        if where is not None: i = i[where(q.p[i])]
        if len(i): q._seam(i, d[i], w, depth); bolts and q._bolts(i, d[i], q.p[i, 1] if abs(n[1]) < .5 else np.where(np.abs(q.n[i, 0]) > .7, q.p[i, 2], q.p[i, 0]), bolts, off)
    def hatch(q, view, pts, r=.03, tone=None, bolts=.055, raised=0., w=.006, color=None, latch=0):
        """A panel or door with rounded corners. raised lifts it from the skin."""
        tone = q.rng.uniform(.90, 1.09) if tone is None else tone; g = outline(pts, r); i, a, b = q.near(view, *q._ends(view, pts, .05))
        if not len(i): return
        d = g(a, b).astype(np.float32); q._seam(i, d, w, .0022); m = np.clip(-d/.004, 0, 1); q.tone[i] *= 1+(tone-1)*m; q.h[i] += raised*np.clip(-d/.010, 0, 1)
        if color is not None: q.ink(i, color, m)
        if bolts: P = np.array(pts); c = P.mean(0); t = np.arctan2(b-c[1], a-c[0])*np.hypot(*(P.max(0)-P.min(0)))/2.6; in_ = np.abs(d+.020) < .012; q._bolts(i[in_], (d[in_]+.020), t[in_], bolts, 0.)
        for k in range(latch): c = np.array(pts); u, v = c[:, 0].min()+(k+.5)/latch*np.ptp(c[:, 0]), c[:, 1].min()+.035; e = np.maximum(np.abs(a-u)-.022, np.abs(b-v)-.010); q._seam(i, e, .004, .0015); q.metal[i] += (.8-q.metal[i])*np.clip(-e/.003, 0, 1); q.col[i] = mix(q.col[i], rgb('#8f9294'), np.clip(-e/.003, 0, 1))
    def louvres(q, view, a0, a1, b0, b1, n=6, across=False, dark=.85):
        """Slanted slots in a frame."""
        P = [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]; q.hatch(view, [(a0-.03, b0-.03), (a1+.03, b0-.03), (a1+.03, b1+.03), (a0-.03, b1+.03)], .02, 1., .05); i, a, b = q.near(view, a0-.02, a1+.02); u, lo, hi = (a, a0, a1) if across else (b, b0, b1); v, l2, h2 = (b, b0, b1) if across else (a, a0, a1)
        t = (u-lo)/(hi-lo)*n; ok = (t > 0) & (t < n) & (v > l2) & (v < h2); f = t-np.floor(t); e = np.minimum(v-l2, h2-v); k = ok*np.clip(e/.006, 0, 1); gap = k*np.clip((.42-f)/.08+.5, 0, 1); q.h[i] += k*(f-.7)*.012; q.col[i] *= (1-dark*gap)[:, None]; q.rough[i] += .2*gap; q.gap[i] = np.maximum(q.gap[i], gap*.6)
    def mesh(q, view, pts, r=.02, pitch=.022, color='#17191a'):
        """A grille of wire over a dark opening."""
        g = outline(pts, r); i, a, b = q.near(view, *q._ends(view, pts, .03)); d = g(a, b); m = np.clip(-d/.004, 0, 1).astype(np.float32); u, v = (a+b)/pitch, (a-b)/pitch; wire = np.maximum(np.clip(1-np.abs(u-np.round(u))*5, 0, 1), np.clip(1-np.abs(v-np.round(v))*5, 0, 1)); q.ink(i, rgb('#050505'), m, .8, 0); q.ink(i, rgb('#6a6d70'), m*wire*.9, .4, .8); q.h[i] += m*(wire-1)*.004; q._seam(i, d+.0, .008, .002)
    def fill(q, view, pts, color, r=.0, a=1., rough=None): g = outline(pts, r); i, u, v = q.near(view, *q._ends(view, pts, .01)); q.ink(i, color, a*np.clip(-g(u, v)/.0024+.5, 0, 1), rough)
    def line(q, view, pts, width, color, a=1.):
        i, u, v = q.near(view, *q._ends(view, pts, width)); D = np.full(len(i), 9.)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]): e = np.array([x1-x0, y1-y0]); t = np.clip(((u-x0)*e[0]+(v-y0)*e[1])/(e@e), 0, 1); D = np.minimum(D, np.hypot(u-x0-t*e[0], v-y0-t*e[1]))
        q.ink(i, color, a*np.clip((width/2-D)/.0024+.5, 0, 1))
    def text(q, view, word, a, b, size, color, alpha=.9, turn=0., font='DIN Condensed Bold.ttf', skew=0.):
        """Letters `size` metres high with their middle at (a, b). Reads the right way on both sides."""
        G, asp = stamp(word, font)
        for v in (('R', 'L') if view == 'S' else (view,)):
            i, u, w = q.near(v, a-size*asp-.1, a+size*asp+.1) if v != 'F' else q.near(v, -9, 9)
            if not len(i): continue
            du, dw = u-a, w-b
            if v == 'L': pass            # the nose is to the left of someone standing on the left side
            if v == 'R': du = -du
            if v == 'T': du, dw = -du, dw    # read from behind, looking forward: turn=90
            if v == 'B': du, dw = -du, -dw
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); x, y = (du*c+dw*s)/size, (-du*s+dw*c)/size; x = x-skew*y; x, y = x+asp/2, .5-y; H, W = G.shape; ok = (x > 0) & (x < asp) & (y > 0) & (y < 1); i, x, y = i[ok], x[ok]*(H)-.5, y[ok]*H-.5
            x0, y0 = np.clip(np.floor(x).astype(int), 0, W-2), np.clip(np.floor(y).astype(int), 0, H-2); fx, fy = np.clip(x-x0, 0, 1), np.clip(y-y0, 0, 1); m = (G[y0, x0]*(1-fx)+G[y0, x0+1]*fx)*(1-fy)+(G[y0+1, x0]*(1-fx)+G[y0+1, x0+1]*fx)*fy; q.ink(i, color, m*alpha)
    def dents(q, cell, amount, seed=3): q.h += q.is_skin*(fbm(q.p, cell, seed, 2)-.5)*amount

    def finish(q, wear='#9b9c98', grime=.5, streak=.35, chips=.5, dust='#8a7f6c', dusty=.10):
        """Dirt in corners, rubbed edges, streaks that run with the air."""
        p = q.p; cloud = fbm(p, 1.1, 21, 4); fine = fbm(p, .11, 27, 3); run = fbm(p, (.035, .9, .035), 33, 3); hull = q.is_skin
        q.col *= q.tone[:, None]; q.col *= (1+(.10*(cloud-.5)+.09*(run-.5)*streak*2+.06*(fine-.5)))[:, None]
        occ = np.clip(1-q.ao, 0, 1); crev = np.clip(occ*1.5-.12+.45*(fine-.5), 0, 1)*grime; q.col *= (1-.62*crev)[:, None]; q.col = mix(q.col, rgb('#2b2622'), .30*crev*hull); q.rough += .16*crev
        low = np.clip(step(.35, -.9, p[:, 2])*.8+.25*np.clip(q.n[:, 2], 0, 1), 0, 1)*dusty*(.5+cloud); q.col = mix(q.col, rgb(dust), low*(q.group != 'rotor')); q.rough += .25*low
        near = np.clip(q.gap, 0, 1); q.col *= (1-.78*near)[:, None]; q.rough += .25*near; q.metal *= 1-.7*near
        e = np.clip(q.edge*2.2-.35-.9*(fine-.38), 0, 1)*chips*q.wear; k = np.where(hull, 1., .7)*np.isin(q.kind, [bits.KINDS.index(n) for n in ('skin','dark','gun','steel','store','accent','olive','warn','blade','cabin','belly')]); e = e*k; q.col = mix(q.col, rgb(wear), e*.8); q.rough += (.38-q.rough)*e*.6; q.metal += (.75-q.metal)*e*.7; q.h -= e*.0002
        q.rough += .16*(cloud-.5)+.14*(fine-.5)+.05*(run-.5); q.h += (fine-.5)*.00025
        q.col, q.rough, q.metal = np.clip(q.col, .002, .95), np.clip(q.rough, .06, 1), np.clip(q.metal, 0, 1)
    def heat(q, a, b, reach, amount=.8):
        """Soot along a line from a to b (exhausts)."""
        a, b = np.array(a, np.float32), np.array(b, np.float32); e = b-a; t = np.clip((q.p-a)@e/(e@e), 0, 1); d = np.linalg.norm(q.p-a-t[:, None]*e, axis=1); m = np.clip(1-d/(reach*(.5+.8*t)), 0, 1)*(1-t*.8)*amount*(.55+.9*fbm(q.p, (.05, .5, .05), 71, 3)); m = np.clip(m, 0, .93)*q.is_skin; q.col = mix(q.col, rgb('#0f0d0c'), m); q.rough += (.85-q.rough)*m; q.metal *= 1-m

_stamps = {}
def stamp(word, font):
    """A word as a small picture, one unit high. Returns the picture and width over height."""
    if (word, font) not in _stamps:
        c = bpy.data.curves.new('t', 'FONT'); c.body = word; c.font = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/'+font, check_existing=True); c.resolution_u = 5; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:2] for v in me.vertices]); T = V[np.array([t.vertices[:] for t in me.loop_triangles])]; lo, hi = V.min(0), V.max(0); H = 160; k = (H-4)/(hi[1]-lo[1]); W = int((hi[0]-lo[0])*k)+4; T = (T-lo)*k+2; T[..., 1] = H-T[..., 1]; G = np.zeros((H*2, W*2), np.float32); T *= 2
        for a, b, c_ in T:
            l, u = np.maximum(np.floor(np.min([a, b, c_], 0)), 0).astype(int), np.ceil(np.max([a, b, c_], 0)).astype(int)+1; Y, X = np.mgrid[l[1]:min(u[1], H*2), l[0]:min(u[0], W*2)]; X, Y = X+.5, Y+.5; d = (b[0]-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(b[1]-a[1])
            if abs(d) < 1e-9 or not X.size: continue
            v = ((X-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(Y-a[1]))/d; w = ((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; s = np.s_[Y.shape and l[1]:l[1]+X.shape[0], l[0]:l[0]+X.shape[1]]; G[s] = np.maximum(G[s], (v >= 0) & (w >= 0) & (v+w <= 1))
        bpy.data.objects.remove(o); _stamps[word, font] = (G.reshape(H, 2, W, 2).mean((1, 3)), W/H)
    return _stamps[word, font]

# ---- unwrap, bake, compose
SMALL = ('blade','liner','crew','seat','cushion','wing','wall','floor','tyre','panel','console','face','cover','podface','drum','rail','propblade','strap','stick','boot','lever','bulkhead')   # parts that need less of the picture
def unwrap(objs, margin=.0012):
    for o in objs:
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=margin, area_weight=.2, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        if o.name.split('.')[0].split('_')[0] in SMALL and o.data.attributes['kind'].data[0].value != 0:
            a = np.zeros(len(o.data.loops)*2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', a); o.data.uv_layers[0].data.foreach_set('uv', a*.45); o['dense'] = .45
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=False, scale=True, margin_method='FRACTION', margin=.0008, shape_method='CONCAVE' if len(objs) < 40 else 'AABB'); bpy.ops.object.mode_set(mode='OBJECT')
def raster(objs, N):
    pos = np.zeros((N, N, 3), np.float32); nor = np.zeros((N, N, 3), np.float32); kind = np.full((N, N), -1, np.int16); grp = np.zeros((N, N), np.int8); den = np.ones((N, N), np.float32); names = []; A = [0., 0.]
    for o in objs:
        me = o.data; g = o['group']; names += [g] if g not in names else []; gi = names.index(g); me.calc_loop_triangles(); m = len(me.loop_triangles); L = np.zeros(m*3, np.int32); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3); Vi = np.zeros(m*3, np.int32); me.loop_triangles.foreach_get('vertices', Vi); Vi = Vi.reshape(-1, 3); pi = np.zeros(m, np.int32); me.loop_triangles.foreach_get('polygon_index', pi)
        uv = np.zeros(len(me.loops)*2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)*N; co = np.zeros(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)*[1, -1, 1]; cn = np.array([c.vector for c in me.corner_normals], np.float32)*[1, -1, 1]; k = np.zeros(len(me.polygons), np.int32); me.attributes['kind'].data.foreach_get('value', k)
        U = uv[L]; W = co[Vi]; lo = np.maximum(np.floor(U.min(1)-1), 0).astype(int); hi = np.minimum(np.ceil(U.max(1)+1), N).astype(int); D = (U[:, 1, 0]-U[:, 0, 0])*(U[:, 2, 1]-U[:, 0, 1])-(U[:, 2, 0]-U[:, 0, 0])*(U[:, 1, 1]-U[:, 0, 1]); ds = o.get('dense', 1.); A[0] += np.abs(D).sum()/2/ds**2; A[1] += np.linalg.norm(np.cross(W[:, 1]-W[:, 0], W[:, 2]-W[:, 0]), axis=1).sum()/2; M = cn[L]
        for t in range(m):
            d = D[t]; x0, y0 = lo[t]; x1, y1 = hi[t]
            if abs(d) < 1e-7 or x1 <= x0 or y1 <= y0: continue
            a, b, c = U[t]; X = np.arange(x0, x1, dtype=np.float32)[None]+.5; Y = np.arange(y0, y1, dtype=np.float32)[:, None]+.5; v = ((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w = ((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; q = (v >= -.002) & (w >= -.002) & (v+w <= 1.002)
            if not q.any(): continue
            v, w = v[q][:, None], w[q][:, None]; s = np.s_[y0:y1, x0:x1]; pos[s][q] = W[t, 0]*(1-v-w)+W[t, 1]*v+W[t, 2]*w; nor[s][q] = M[t, 0]*(1-v-w)+M[t, 1]*v+M[t, 2]*w; kind[s][q] = k[pi[t]]; grp[s][q] = gi; den[s][q] = ds
    solid = kind >= 0
    for _ in range(4):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(kind, st, ax); e = (kind < 0) & (r >= 0); kind[e] = r[e]
            for m in (pos, nor, grp, den): m[e] = np.roll(m, st, ax)[e]
    return pos, nor, kind, grp, den, names, math.sqrt(A[0]/A[1])
def bake(objs, M, what, N, samples):
    """AO: how open the place is. EDGE: 1 where a corner sticks out."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; nt = M.node_tree; im = bpy.data.images.new(what, N, N, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; add = lambda k: nt.nodes.new('ShaderNode'+k); tex = add('TexImage'); tex.image = im; nt.nodes.active = tex; made = [tex]; out = nt.nodes['Material Output']; old = out.inputs[0].links[0].from_socket
    ao, em = add('AmbientOcclusion'), add('Emission'); made += [ao, em]; ao.samples = 4; ao.inputs['Distance'].default_value = .55 if what == 'AO' else .10
    if what == 'AO': nt.links.new(ao.outputs['AO'], em.inputs[0])
    else:
        bev, geo, dot, inv, mul = add('Bevel'), add('NewGeometry'), add('VectorMath'), add('Math'), add('Math'); made += [bev, geo, dot, inv, mul]; bev.samples = 6; bev.inputs['Radius'].default_value = .012; dot.operation = 'DOT_PRODUCT'; inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; mul.operation = 'MULTIPLY'
        for a, b in ((bev.outputs[0], dot.inputs[0]), (geo.outputs['Normal'], dot.inputs[1]), (dot.outputs['Value'], inv.inputs[1]), (inv.outputs[0], mul.inputs[0]), (ao.outputs['AO'], mul.inputs[1]), (mul.outputs[0], em.inputs[0])): nt.links.new(a, b)
    nt.links.new(em.outputs[0], out.inputs[0]); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.bake(type='EMIT', margin=4, use_clear=True)
    a = np.zeros(N*N*4, np.float32); im.pixels.foreach_get(a); nt.links.new(old, out.inputs[0]); [nt.nodes.remove(n) for n in made]; bpy.data.images.remove(im); return a.reshape(N, N, 4)[..., 0]
def one(objs):
    """All parts as one object. Cycles starts from zero for every object it bakes, so many small ones take minutes."""
    c = []
    for o in objs: q = bpy.data.objects.new('bake', o.data.copy()); bpy.context.collection.objects.link(q); c.append(q); o.hide_render = True
    bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in c]; bpy.context.view_layer.objects.active = c[0]; bpy.ops.object.join(); return bpy.context.view_layer.objects.active
def gpu(sc):
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
def picture(name, a, data=False):
    h, w = a.shape[:2]; o = np.ones((h, w, 4), np.float32); o[..., :3] = a if data else np.where(a <= .0031308, a*12.92, 1.055*np.clip(a, 1e-6, 1)**(1/2.4)-.055); im = bpy.data.images.new(name, w, h, alpha=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(o.ravel()); im.update(); im.pack(); return im
def pictures(objs, M, N, draw, looks=None):
    """draw(paint) puts the scout's own colours and panels on. Returns the three images."""
    t = time.time(); pos, nor, kind, grp, den, names, k = raster(objs, N); print(f'  raster {time.time()-t:.0f} s, {k:.0f} px a metre, {100*(kind >= 0).mean():.0f}% used', flush=True); b = min(N, 2048) if N > 2048 else 1024; up = lambda a: np.repeat(np.repeat(a, N//b, 0), N//b, 1); J = one(objs); ao = up(bake([J], M, 'AO', b, 24)); print(f'  open places {time.time()-t:.0f} s', flush=True); edge = up(bake([J], M, 'EDGE', b, 16)); bpy.data.objects.remove(J); [setattr(o, 'hide_render', False) for o in objs]; print(f'  edges {time.time()-t:.0f} s', flush=True)
    on = kind >= 0; keep = LOOK.copy(); LOOK.update(looks or {}); C = np.full((N, N, 3), .05, np.float32); F = np.full((N, N, 3), .5, np.float32); H = np.zeros((N, N), np.float32); o = on; Y, X = np.nonzero(on); step_ = 1500000
    for a in range(0, len(Y), step_):   # a batch at a time, to stay small in memory
        w = Y[a:a+step_], X[a:a+step_]; nn = nor[w]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6); q = Paint(pos[w], nn, kind[w], np.array(names)[grp[w]], edge[w], ao[w]); q.rng = np.random.default_rng(4); draw(q)
        C[w] = q.col; F[w] = np.stack([np.clip(.25+.75*q.ao*1.15, 0, 1), q.rough, q.metal], 1); H[w] = q.h
    del pos, nor, q; LOOK.clear(); LOOK.update(keep)
    dx = np.where(np.roll(o, -1, 1) & np.roll(o, 1, 1), np.roll(H, -1, 1)-np.roll(H, 1, 1), 0)*k/2; dy = np.where(np.roll(o, -1, 0) & np.roll(o, 1, 0), np.roll(H, -1, 0)-np.roll(H, 1, 0), 0)*k/2; dx *= den; dy *= den; n = np.stack([-dx, -dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); print(f'  painted {time.time()-t:.0f} s')
    return picture('colour', C), picture('finish', F, True), picture('depth', n*.5+.5, True)
