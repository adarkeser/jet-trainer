# The skin's picture: colour, roughness and metal, and depth. Every pixel knows its place on the jet, so a line or a
# pattern is a rule about places (a ring at s = 2, a door seen from the side) and runs across every seam by itself.
import bpy, bmesh, math, os, time
import numpy as np
from form import F, MATS, COLOURS, GLOWS, ZONES, HINGES, zone, mat, step
STRIP = 1/64    # the lowest part of the picture holds the plain colours

# ---- noise
_R = np.random.default_rng(7).random((64, 64, 64), F)
def noise(x, y, z, q=0):
    x, y, z = x+q*17.31, y+q*9.17, z+q*5.71; i, j, k = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32); u, v, w = (x-i).astype(F), (y-j).astype(F), (z-k).astype(F); u, v, w = [t*t*(3-2*t) for t in (u, v, w)]
    I, J, K, a, b, c = i & 63, j & 63, k & 63, (i+1) & 63, (j+1) & 63, (k+1) & 63; R = _R
    return ((R[I,J,K]*(1-u)+R[a,J,K]*u)*(1-v)+(R[I,b,K]*(1-u)+R[a,b,K]*u)*v)*(1-w)+((R[I,J,c]*(1-u)+R[a,J,c]*u)*(1-v)+(R[I,b,c]*(1-u)+R[a,b,c]*u)*v)*w
def fbm(x, y, z, q=0, n=3): return sum(noise(x*2.03**i, y*2.03**i, z*2.03**i, q+i)*.5**i for i in range(n))/sum(.5**i for i in range(n))
def dice(*k): v = np.sin(sum(a*b for a, b in zip(k, (127.1, 311.7, 74.7, 19.19))))*43758.5453; return (v-np.floor(v)).astype(F)
def rgb(h): c = np.array([int(h[i:i+2], 16)/255 for i in (1, 3, 5)]); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4).astype(F)
def mix(a, b, t): t = np.asarray(t, F); return a*(1-t[..., None])+b*t[..., None]

# ---- flat shapes
def outline(P, Q, poly):
    """Signed distance to a closed outline (negative inside) and the place along it."""
    d = np.full(P.shape, 99., F); at = np.zeros(P.shape, F); r = np.zeros(P.shape, bool); L = 0.
    for (x0, y0), (x1, y1) in zip(poly, poly[1:]+poly[:1]):
        e, f = x1-x0, y1-y0; l2 = max(e*e+f*f, 1e-12); t = np.clip(((P-x0)*e+(Q-y0)*f)/l2, 0, 1); q = np.hypot(P-x0-t*e, Q-y0-t*f); n = q < d; d = np.where(n, q, d); at = np.where(n, L+t*math.sqrt(l2), at); L += math.sqrt(l2)
        if y0 != y1: r ^= ((y0 > Q) != (y1 > Q)) & (P < e*(Q-y0)/f+x0)
    return np.where(r, -d, d).astype(F), at
_words = {}
def word(text, font):
    """A picture of a word, 96 pixels high."""
    if (text, font) not in _words:
        c = bpy.data.curves.new('t', 'FONT'); c.body = text; c.font = bpy.data.fonts.load(font, check_existing=True); c.resolution_u = 5; o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); V = np.array([v.co[:2] for v in me.vertices]); T = V[np.array([t.vertices[:] for t in me.loop_triangles])]; bpy.data.objects.remove(o); lo, hi = V.min(0), V.max(0); k = 96/(hi[1]-lo[1]); T = (T-lo)*k+3; W, H = int((hi[0]-lo[0])*k)+7, 102; A = np.zeros((H*2, W*2), F)
        for a, b, c in T*2:
            l = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)), 0).astype(int); h = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)+1; X, Y = np.meshgrid(np.arange(l[0], min(h[0], W*2))+.5, np.arange(l[1], min(h[1], H*2))+.5); s = [(q[0]-p[0])*(Y-p[1])-(q[1]-p[1])*(X-p[0]) for p, q in ((a, b), (b, c), (c, a))]; m = (np.min(s, 0) >= -1e-3) | (np.max(s, 0) <= 1e-3); v = A[l[1]:l[1]+X.shape[0], l[0]:l[0]+X.shape[1]]; v[m] = 1
        _words[text, font] = (A[::2, ::2]+A[1::2, ::2]+A[::2, 1::2]+A[1::2, 1::2])/4
    return _words[text, font]
DIN, STENCIL = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf', '/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'

class Coat:
    def __init__(c, pos, nor, zones, ao):
        c.x, c.s, c.z = pos.T; c.nx, c.ns, c.nz = nor.T; c.a = np.abs(c.x); c.zone = zones; c.ao = ao; n = len(c.x); c.n = n; z = lambda v=0.: np.full(n, v, F)
        c.col = np.full((n, 3), .2, F); c.rough, c.metal = z(.5), z(); c.line, c.rivet, c.high, c.tone, c.dirt, c.chip = z(), z(), z(), z(1.), z(), z(); c.since = z(9.); c.px = .004; c.cloud = fbm(c.x/1.7, c.s/2.3, c.z/1.7, 3); c.fine = fbm(c.x/.13, c.s/.17, c.z/.13, 5); c.streak = fbm(c.x/.045, c.s/1.1, c.z/.045, 9); c.t = np.where(np.abs(c.nz) > .65, c.x, c.z)
    def on(c, *names): m = np.zeros(c.n, bool); [m.__ior__(c.zone == ZONES.index(k)) for k in names if k in ZONES]; return m
    def draw(c, i, d, w=.007, k=1.):
        """Darkens pixels i where the distance d is under half the width."""
        c.line[i] = np.maximum(c.line[i], k*np.clip((w/2+c.px*.5-np.abs(d))/c.px, 0, 1))
    def dots(c, i, d, t, gap, r=.0052, k=1.): q = (t/gap+.5) % 1-.5; c.rivet[i] = np.maximum(c.rivet[i], k*np.clip((r+c.px*.4-np.hypot(d, q*gap))/c.px, 0, 1))
    # -- lines
    def rings(c, at, where, w=.007, rivets=.055, k=1.):
        """Seams at s = const."""
        q = np.sqrt(np.maximum(1-c.ns**2, .05))
        for s in at:
            i = np.nonzero(where & (np.abs(c.s-s) < .05))[0]; d = (c.s[i]-s)/q[i]; c.draw(i, d, w, k)
            if rivets: c.dots(i, d-.024, c.t[i], rivets, k=.8*k); c.dots(i, d+.024, c.t[i], rivets, k=.8*k)
            b = c.s-s; m = where & (b > 0); c.since[m] = np.minimum(c.since[m], b[m])
    def rows(c, at, where, axis='z', w=.007, rivets=.055, k=1.):
        """Seams along the jet at a height (z) or a distance from the middle (x)."""
        g, n = (c.z, c.nz) if axis == 'z' else (c.a, c.nx); q = np.sqrt(np.maximum(1-n**2, .05))
        for v in at:
            v = v if callable(v) else (lambda s, v=v: v); i = np.nonzero(where & (np.abs(g-v(c.s)) < .06) & (np.abs(n) < .88))[0]; d = (g[i]-v(c.s[i]))/q[i]; c.draw(i, d, w, k)
            if rivets: c.dots(i, d-.022, c.s[i], rivets, k=.8*k)
    def net(c, w, where, spars=(), ribs=(), rivets=.05, k=1.):
        """Seams on a wing: along the span at shares of the chord, across it at spans. Returns span and share."""
        i = np.nonzero(where)[0]; u, _ = w.local(c.a[i], c.z[i]); le, te = w.le(u), w.te(u); v = (c.s[i]-le)/(te-le); C = te-le; slope = np.interp(u, *zip(*[((p[0]+q[0])/2, ((q[1]+q[2])-(p[1]+p[2]))/2/max(q[0]-p[0], .01)) for p, q in zip(w.secs, w.secs[1:])])) if len(w.secs) > 1 else 0; cs = 1/np.sqrt(1+slope**2)
        for q in spars:
            q, r0, r1 = q if isinstance(q, tuple) else (q, -9, 99); d = (v-q)*C*cs; m = (u > r0) & (u < r1); c.draw(i[m], d[m], k=k); c.dots(i[m], d[m]-.022, u[m], rivets, k=.8*k)
        for q in ribs:
            q, v0, v1 = q if isinstance(q, tuple) else (q, 0, 1); d = u-q; m = (v > v0) & (v < v1); c.draw(i[m], d[m], k=k); c.dots(i[m], d[m]-.022, c.s[i][m], rivets, k=.8*k); c.dots(i[m], d[m]+.022, c.s[i][m], rivets, k=.7*k)
        return i, u, v
    # -- doors, vents, words
    def seen(c, view, sym=True, where=None, lo=-9, hi=99, tilt=.34):
        """Pixels a drawing lands on, with their place on it. S: from the side (s, z). T, B: from above or below (s, x)."""
        m = (np.abs(c.nx) > tilt if view == 'S' else c.nx > tilt if view == 'R' else c.nx < -tilt if view == 'L' else c.nz > tilt if view == 'T' else c.nz < -tilt)
        if where is not None: m &= where
        if view in 'SRL': m &= (c.a > lo) & (c.a < hi); g = c.z
        else: m &= (c.z > lo) & (c.z < hi); g = c.a if sym else c.x
        return m, g
    def door(c, poly, view='S', r=.05, tone=None, screws=.055, w=.008, where=None, lo=-9, hi=99, sym=True, k=1., strip=0., tilt=.34):
        """A panel: seam, screws round it, its own slight shade. r: corner radius, strip: width of a paler sealing edge."""
        m, g = c.seen(view, sym, where, lo, hi, tilt); P = np.array(poly, float); a, b = P.min(0)-.06, P.max(0)+.06; i = np.nonzero(m & (c.s > a[0]) & (c.s < b[0]) & (g > a[1]) & (g < b[1]))[0]
        if not len(i): return i, np.zeros(0)
        mid = P.mean(0); Q = [tuple(p+np.sign(mid-p)*np.minimum(r, np.abs(mid-p)*.8)) for p in P]; d, at = outline(c.s[i], g[i], Q); d = d-r; c.draw(i, d, w, k)
        if screws: c.dots(i, d+.022, at, screws, k=.9*k)
        t = 1+(dice(P[0][0]*3.1, P[0][1]*7.7)-.5)*.16 if tone is None else tone; c.tone[i] *= np.where(d < 0, t, 1)
        if strip: c.col[i] = mix(c.col[i], np.minimum(c.col[i]*1.5+.03, 1), np.clip((strip-np.abs(d+strip))/c.px, 0, 1)*.8)
        return i, d
    def box(c, s0, s1, a, b, view='S', **k): return c.door([(s0, a), (s1, a), (s1, b), (s0, b)], view, **k)
    def vent(c, s0, s1, a, b, view='S', n=5, along=False, **k):
        """Slots cut in the skin."""
        i, d = c.box(s0, s1, a, b, view, screws=0, r=.02, **k)
        if len(i): g = c.z[i] if view in 'SRL' else c.a[i]; f = ((g-a)/(b-a) if along else (c.s[i]-s0)/(s1-s0))*n % 1; m = np.clip((f-.30)*9, 0, 1)*np.clip((.92-f)*9, 0, 1)*(d < -.018); c.col[i] = mix(c.col[i], np.array((.004,.004,.005), F), m*.95); c.high[i] -= m*1.2; c.rough[i] = np.maximum(c.rough[i], m*.8)
    def write(c, text, view, s, g0, size, color, turn=0, a=.9, font=DIN, where=None, lo=-9, hi=99, sym=False, tilt=.34, rough=None):
        """s, g0: the middle of the word. It reads the right way round on both sides. turn 90: along the jet when seen from above."""
        T = word(text, font); m, g = c.seen(view, sym, where, lo, hi, tilt); H, W = T.shape; k = 96/size; R = max(W, H)/k*.6; i = np.nonzero(m & (np.abs(c.s-s) < R) & (np.abs(g-g0) < R))[0]
        if not len(i): return
        if view in 'SRL': U, V = np.where(c.nx[i] > 0, s-c.s[i], c.s[i]-s), g[i]-g0
        else: U, V = (g[i]-g0)*(1 if view == 'T' else -1), s-c.s[i]
        q = math.radians(turn); U, V = U*math.cos(q)+V*math.sin(q), -U*math.sin(q)+V*math.cos(q); X, Y = U*k+W/2, V*k+H/2; j = np.nonzero((X > 0) & (X < W-1) & (Y > 0) & (Y < H-1))[0]; X, Y, i = X[j], Y[j], i[j]; x0, y0 = X.astype(int), Y.astype(int); f, e = X-x0, Y-y0; v = (T[y0, x0]*(1-f)+T[y0, x0+1]*f)*(1-e)+(T[y0+1, x0]*(1-f)+T[y0+1, x0+1]*f)*e; c.ink(i, v*a, color, rough)
    def ink(c, i, v, color, rough=None):
        v = v*(.93+.07*(c.fine[i] > .42)); c.col[i] = mix(c.col[i], np.asarray(color, F), v)
        if rough is not None: c.rough[i] = c.rough[i]*(1-v)+rough*v
    def edge(c, d): return np.clip(.5-d/c.px, 0, 1)      # soft step for signed distances in metres
    def shape(c, poly, view, color, a=1., where=None, lo=-9, hi=99, sym=True, line=0., rough=None, tilt=.2):
        """A filled outline, or just its line."""
        m, g = c.seen(view, sym, where, lo, hi, tilt); P = np.array(poly, float); p, q = P.min(0)-.05, P.max(0)+.05; i = np.nonzero(m & (c.s > p[0]) & (c.s < q[0]) & (g > p[1]) & (g < q[1]))[0]
        if len(i): d, _ = outline(c.s[i], g[i], [tuple(v) for v in P]); c.ink(i, c.edge(np.abs(d)-line/2 if line else d)*a, color, rough)
    def disc(c, s, g0, r, view, color, r0=0., a=1., where=None, lo=-9, hi=99, sym=True, rough=None):
        m, g = c.seen(view, sym, where, lo, hi); i = np.nonzero(m & (np.abs(c.s-s) < r+.05) & (np.abs(g-g0) < r+.05))[0]
        if len(i): d = np.hypot(c.s[i]-s, g[i]-g0); c.ink(i, c.edge(d-r)*(1-c.edge(d-r0) if r0 else 1)*a, color, rough)
    # -- wear
    def soot(c, p, length, r, k=1., grow=.12, where=None, sym=True, color=(.012,.011,.010)):
        """A dark smear blown aft from a place."""
        d = c.s-p[1]; x = (c.a if sym else c.x)-p[0]; q = np.exp(-(np.hypot(x, c.z-p[2])/(r+np.maximum(d, 0)*grow))**2)*np.exp(-np.maximum(d, 0)/length*1.6)*np.clip(1+d/(r*.8), 0, 1)*(.45+1.1*c.streak)*k
        if where is not None: q = q*where
        q = np.clip(q, 0, .95); c.col = mix(c.col, np.array(color, F), q); c.rough += (.8-c.rough)*q*.7; c.metal *= 1-q
    def deep(c, duct, start, length=1.3, least=.05):
        """An intake gets darker inside. In the game light reaches everywhere, so a pale duct looks like a hole right through the jet."""
        k = least+(1-least)*np.clip(1-(c.s[duct]-start)/length, 0, 1)**1.6; c.col[duct] *= k[:, None]; c.metal[duct] = 0; c.rough[duct] = .75
    def worn(c, m, metal=(.42,.42,.41)): c.chip = np.maximum(c.chip, m)
    def finish(c, weather=1., metal=(.40,.40,.39), primer=(.20,.17,.07), gap=.70, grain=1.):
        w = weather; col = c.col*(c.tone*(1+grain*(.20*(c.cloud-.5)+.10*(c.fine-.5)+.14*(c.streak-.5)))[...])[:, None]; back = np.exp(-c.since/.22)*np.clip(c.streak*2.2-.75, 0, 1)
        g = np.clip(.42*w*back+.55*w*np.clip(1-c.ao, 0, 1)**1.3*(.6+.8*c.fine)+c.dirt, 0, .9); col = mix(col, np.array((.020,.017,.014), F), g); rough = c.rough+.14*(c.cloud-.5)+.12*(c.fine-.5)+.16*g; met = c.metal*(1-.7*g)
        chip = c.chip; b = np.clip((chip-.50)*7, 0, 1); p = np.clip((chip-.38)*7, 0, 1); col = mix(col, np.array(primer, F), p*(1-b)*.9); col = mix(col, np.array(metal, F), b); rough = rough*(1-b)+.34*b; met = np.maximum(met, b*.95)
        col = col*(1-gap*c.line)[:, None]*(1-.42*c.rivet)[:, None]*(.55+.45*c.ao)[:, None]; rough = rough+.25*c.line; met = met*(1-.8*c.line); c.high += -1.3*c.line-.40*c.rivet+.05*(c.fine-.5)-.25*p
        return col, np.clip(rough, .08, 1), np.clip(met, 0, 1)
def feathers(U, S, w, p):
    """Overlapping rounded feathers whose tips point aft. Returns distance to the tip's edge, a number per feather and the place across it."""
    e = np.full(U.shape, 9., F); n = np.zeros(U.shape, F); a = np.zeros(U.shape, F); done = np.zeros(U.shape, bool); r0 = np.floor(S/p)
    for k in (2, 1, 0):
        r = r0-k; q = U/w+.5*(r % 2); j = np.floor(q); h = (q-j-.5)*2; tip = p*(1.15+1.35*np.sqrt(np.maximum(1-h*h, 0))); d = tip-(S-r*p); m = ~done & (d > 0); e[m] = d[m]; n[m] = dice(r, j)[m]; a[m] = h[m]; done |= m
    return e, n, a

# ---- putting it on the model
def join():
    G = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: G.setdefault(o['group'], []).append(o)
    out = {}
    for g, L in G.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]
        if len(L) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = g; out[g] = o
    return out
def unwrap(G):
    S = list(G.values()); bpy.ops.object.select_all(action='DESELECT'); K = {}
    for o in S:
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UVMap'); names = [m.name for m in o.data.materials]
        if 'skin' in names: o.select_set(True); K[o] = names.index('skin'); bpy.context.view_layer.objects.active = o
    bpy.context.tool_settings.mesh_select_mode = (False, False, True); bpy.ops.object.mode_set(mode='EDIT')
    for o, k in K.items():
        bm = bmesh.from_edit_mesh(o.data)
        for f in bm.faces: f.select_set(f.material_index == k)
        bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.smart_project(angle_limit=math.radians(64), island_margin=.0012, area_weight=.0, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    for o in K:
        L = o.data.uv_layers[0].data; uv = np.zeros(len(L)*2, F); L.foreach_get('uv', uv); uv[1::2] = STRIP+uv[1::2]*(1-STRIP); L.foreach_set('uv', uv)
    return list(K)
def survey(S, N):
    """For every pixel: place (x, s, z), direction and painted area."""
    pos = np.zeros((N, N, 3), F); nor = np.zeros((N, N, 3), F); part = np.full((N, N), -1, np.int16)
    for o in S:
        me = o.data; k = [m.name for m in me.materials].index('skin'); me.calc_loop_triangles(); n = len(me.loops); uv = np.zeros(n*2, F); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)*N; co = np.zeros(len(me.vertices)*3, F); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)*[1, -1, 1]; cn = np.zeros(n*3, F); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)*[1, -1, 1]
        m = len(me.loop_triangles); T, V, M, Pi = [np.zeros(m*q, np.int32) for q in (3, 3, 1, 1)]; me.loop_triangles.foreach_get('loops', T); me.loop_triangles.foreach_get('vertices', V); me.loop_triangles.foreach_get('material_index', M); me.loop_triangles.foreach_get('polygon_index', Pi); T, V = T.reshape(-1, 3), V.reshape(-1, 3); Z = np.zeros(len(me.polygons), np.int32); me.attributes['zone'].data.foreach_get('value', Z)
        A = uv[T]; lo = np.maximum(np.floor(A.min(1)-1), 0).astype(int); hi = np.minimum(np.ceil(A.max(1)+1), N).astype(int); D = (A[:, 1, 0]-A[:, 0, 0])*(A[:, 2, 1]-A[:, 0, 1])-(A[:, 2, 0]-A[:, 0, 0])*(A[:, 1, 1]-A[:, 0, 1])
        for t in np.nonzero((M == k) & (np.abs(D) > 1e-7))[0]:
            (ax, ay), (bx, by), (cx, cy) = A[t]; x0, y0 = lo[t]; x1, y1 = hi[t]
            if x1 <= x0 or y1 <= y0: continue
            X = np.arange(x0, x1)[None]+.5-ax; Y = np.arange(y0, y1)[:, None]+.5-ay; v = (X*(cy-ay)-(cx-ax)*Y)/D[t]; w = ((bx-ax)*Y-X*(by-ay))/D[t]; q = (v >= -.02) & (w >= -.02) & (v+w <= 1.02)
            if not q.any(): continue
            v, w = v[q][:, None], w[q][:, None]; a, b, c = co[V[t]]; pos[y0:y1, x0:x1][q] = a+(b-a)*v+(c-a)*w; a, b, c = cn[T[t]]; nor[y0:y1, x0:x1][q] = a+(b-a)*v+(c-a)*w; part[y0:y1, x0:x1][q] = Z[Pi[t]]
    return pos, nor/np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-6), part
def shade(S, N, samples=24):
    """Soft contact shadow, baked once."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples; im = bpy.data.images.new('ao', N, N, float_buffer=True); w = bpy.data.worlds.new('ao'); sc.world = w; w.light_settings.distance = 1.3; junk = bpy.data.images.new('junk', 8, 8); add = []
    for m in {m for o in S for m in o.data.materials}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im if m.name == 'skin' else junk; m.node_tree.nodes.active = n; add.append((m, n))
    hid = [o for o in bpy.data.objects if o.name in ('glass',)]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in S]; bpy.context.view_layer.objects.active = S[0]; bpy.ops.object.bake(type='AO', margin=6, use_clear=True); a = np.zeros(N*N*4, F); im.pixels.foreach_get(a); [m.node_tree.nodes.remove(n) for m, n in add]; a = a.reshape(N, N, 4)[..., 0]
    return (a+np.roll(a, 1, 0)+np.roll(a, -1, 0)+np.roll(a, 1, 1)+np.roll(a, -1, 1))/5
def cached_shade(S, N):
    """The shadow only depends on the shape, so with CACHE set it is kept in that folder between runs."""
    import hashlib; d = os.environ.get('CACHE'); h = hashlib.md5()
    for o in S: a = np.zeros(len(o.data.vertices)*3, F); o.data.vertices.foreach_get('co', a); h.update(a.tobytes()); a = np.zeros(len(o.data.loops)*2, F); o.data.uv_layers[0].data.foreach_get('uv', a); h.update(a.tobytes())
    f = d and os.path.join(d, h.hexdigest()+'.npy')
    if f and os.path.exists(f): return np.load(f)
    a = shade(S, N)
    if f: np.save(f, a)
    return a
def enlarge(a, N):
    """Bilinear, wide enough to hide the pixels of the small picture."""
    n = a.shape[0]; k = N//n; f = (np.arange(k)+.5)/k-.5; o = np.zeros((N, N), F)
    for i, u in enumerate(f):
        r = a*(1-abs(u))+np.roll(a, -1 if u > 0 else 1, 0)*abs(u)
        for j, v in enumerate(f): o[i::k, j::k] = r*(1-abs(v))+np.roll(r, -1 if v > 0 else 1, 1)*abs(v)
    return o
def spread(M, used, n=8):
    """Grow the edges of the islands so no seam shows."""
    used = used.copy()
    for _ in range(n):
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(used, st, ax); e = ~used & r
            for a in M: a[e] = np.roll(a, st, ax)[e]
            used |= e
    return M
def picture(name, a, data=False):
    h, w = a.shape[:2]; o = np.ones((h, w, 4), F); a = np.clip(a, 0, 1); o[..., :3] = a if data else np.where(a <= .0031308, a*12.92, 1.055*a**(1/2.4)-.055); im = bpy.data.images.new(name, w, h, alpha=False)
    if data: im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(o.ravel()); im.update(); im.pack(); return im
PICS = {}
def dress(J, name, N, say):
    G = join(); S = unwrap(G); say('unwrapped'); pos, nor, part = survey(S, N); used = part >= 0; say(f'surveyed, {used.mean():.0%} of the picture used'); ao = cached_shade(S, 1024); ao = enlarge(ao, N)[used]; say('shaded')
    c = Coat(pos[used], nor[used], part[used], ao); area = 0; me = None; c.px = .0040*4096/N; J.coat(c); col, rough, metal = c.finish(**getattr(J, 'FINISH', {})); say('painted')
    C = np.full((N, N, 3), .05, F); R = np.full((N, N), .6, F); M = np.zeros((N, N), F); H = np.zeros((N, N), F); C[used], R[used], M[used], H[used] = col, rough, metal, c.high; spread([C, R, M, H], used)
    k = 1.15*N/4096; dx, dy = (np.roll(H, -1, 1)-np.roll(H, 1, 1))*k, (np.roll(H, -1, 0)-np.roll(H, 1, 0))*k; ok = used.copy()
    for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)): ok &= np.roll(used, st, ax)
    dx, dy = np.where(ok, dx, 0), np.where(ok, dy, 0); q = 1/np.sqrt(dx*dx+dy*dy+1); T = np.stack([-dx*q, -dy*q, q], -1)*.5+.5
    # the plain colours: small squares along the lower edge
    n = int(N*STRIP); cell = n; spots = {}
    for i, (m, (co, r, k)) in enumerate(COLOURS.items()): w = np.s_[0:n-2, i*cell:(i+1)*cell]; C[w] = co; R[w] = r; M[w] = k; T[w] = (.5, .5, 1); spots[m] = ((i+.5)*cell/N, .45*n/N)
    for o in G.values():
        names = [m.name for m in o.data.materials]; idx = np.zeros(len(o.data.polygons), np.int32); o.data.polygons.foreach_get('material_index', idx); keep = [n_ for n_ in names if n_ == 'skin' or n_ not in spots]; L = o.data.uv_layers[0].data
        for p in o.data.polygons:
            m = names[p.material_index]
            if m in spots:
                for l in p.loop_indices: L[l].uv = spots[m]
        if any(m in spots for m in names):
            full = ['skin']+[m for m in names if m not in spots and m != 'skin']; new = np.array([full.index('skin' if m in spots else m) for m in names], np.int32)[idx]; o.data.materials.clear(); [o.data.materials.append(mat(m)) for m in full]; o.data.polygons.foreach_set('material_index', new)
    PICS.update(colour=picture('colour', C), finish=picture('finish', np.stack([np.ones_like(R), R, M], -1), True), depth=picture('depth', T, True)); t = mat('skin').node_tree; B = t.nodes['Principled BSDF']; tex = {}
    for q, im in PICS.items(): tex[q] = t.nodes.new('ShaderNodeTexImage'); tex[q].image = im
    t.links.new(tex['colour'].outputs[0], B.inputs['Base Color']); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(tex['finish'].outputs[0], s.inputs[0]); t.links.new(s.outputs[1], B.inputs['Roughness']); t.links.new(s.outputs[2], B.inputs['Metallic']); m = t.nodes.new('ShaderNodeNormalMap'); t.links.new(tex['depth'].outputs[0], m.inputs['Color']); t.links.new(m.outputs[0], B.inputs['Normal']); say('pictures ready'); return G
def export(J, name, here, say):
    """The game's files: name.glb (shape), name.webp (colour), name-finish.webp (roughness, metal) and name-depth.webp."""
    import mathutils
    sc = bpy.context.scene; sc.view_settings.view_transform = 'Standard'; s = sc.render.image_settings; s.file_format = 'WEBP'; s.color_mode = 'RGB'
    for k, end, size, q in (('colour', '', 4096, 84), ('finish', '-finish', 2048, 78), ('depth', '-depth', 4096, 80)):
        im = PICS[k]
        if im.size[0] > size: im = im.copy(); im.scale(size, size)
        s.quality = q; keep = im.colorspace_settings.name; im.colorspace_settings.name = 'sRGB'; im.save_render(os.path.join(here, f'{name}{end}.webp'), scene=sc); im.colorspace_settings.name = keep
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        g = o.name; base, side = (g[:-2], -1 if g.endswith('_L') else 1) if g[-2:] in ('_R', '_L') else (g, 1); a = o.data.attributes.get('zone')
        if a: o.data.attributes.remove(a)
        if base in HINGES:
            a, b = [np.array(p, float)*(side, 1, 1) for p in HINGES[base]]; d = mathutils.Vector((a[0], -a[1], a[2])); ax = (b-a)/np.linalg.norm(b-a); o['axis'] = [float(ax[0]), float(ax[2]), float(ax[1])]; o.data.transform(mathutils.Matrix.Translation(-d)); o.location = d
    for m in bpy.data.materials:   # the pictures are separate files
        if m.name == 'skin':
            for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.export_scene.gltf(filepath=os.path.join(here, name+'.glb'), use_selection=True, export_extras=True, export_image_format='NONE', export_yup=True); say('saved')
