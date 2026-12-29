# Everything that is not skin: cockpits, ducts, nozzles, lights.
import bpy, math
import numpy as np
from shape import *
import shape

def tinted(name, rough=.4, metal=.85):
    """Metal that takes its colour from the points (heat stains)."""
    if name in MATS: return MATS[name]
    m = mat(name, (1, 1, 1), rough, metal); t = m.node_tree; a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; t.links.new(a.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); return m
def tint(objects, f):
    """f(x, s, z) -> colour"""
    for o in objects:
        V = np.array([v.co for v in o.data.vertices]); c = np.ones((len(V), 4), np.float32); c[:, :3] = f(np.abs(V[:, 0]), -V[:, 1], V[:, 2]); a = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.ravel()); o.data.color_attributes.active_color = a
HEAT = np.array([[.30,.29,.28],[.36,.31,.24],[.30,.20,.15],[.16,.12,.17],[.10,.12,.20],[.17,.17,.18],[.07,.07,.075]])   # clean steel, straw, bronze, purple, blue, gray, soot
def heat(t): t = np.clip(t, 0, 1)*(len(HEAT)-1); i = np.minimum(t.astype(int), len(HEAT)-2); f = (t-i)[..., None]; return HEAT[i]*(1-f)+HEAT[i+1]*f

def common():
    mat('dark', (.010,.011,.013), .75); mat('black', (.003,.003,.004), .9); mat('frame', (.045,.048,.052), .5, .3); mat('seat', (.045,.05,.04), .8); mat('suit', (.075,.085,.06), .85); mat('helmet', (.30,.31,.31), .32)
    mat('visor', (.02,.012,.004), .06, .9); mat('blade', (.16,.16,.17), .35, .9); mat('screen', (.01,.03,.02), .3, 0, Emission_Color=(.15,.9,.55,1), Emission_Strength=1.2)
    mat('fire', (0,0,0), 1, 0, Emission_Color=(1,.32,.07,1), Emission_Strength=40); mat('ember', (0,0,0), 1, 0, Emission_Color=(1,.16,.03,1), Emission_Strength=12)
    mat('red', (.4,.01,.01), .3, 0, Emission_Color=(1,.03,.02,1), Emission_Strength=6); mat('green', (.01,.3,.05), .3, 0, Emission_Color=(.05,1,.25,1), Emission_Strength=5); mat('strip', (.45,.55,.30), .5, 0, Emission_Color=(.62,.95,.35,1), Emission_Strength=.8)
    mat('hot', (.02,.01,.01), .6, 0, Emission_Color=(1,.22,.04,1), Emission_Strength=2.2); tinted('burnt', .42, .8); tinted('steel', .3, .9)

def glass(name, color, alpha=.62, rough=.03, metal=.9):
    m = mat(name, color, rough, metal, Alpha=alpha); m.surface_render_method = 'BLENDED'; return m

# ---- cockpit
class Canopy:
    """A bubble on the skin. w, h: half width and height along s. sill: how much of the width is glass."""
    def __init__(c, s0, s1, w, h, sill=1., front=.0, rear=.0, q=.60, eye=None, tooth=0.):
        c.s0, c.s1, c.w, c.h, c.q = s0, s1, w, h, q; S = np.linspace(s0, s1, 60); c.edge = [(max(0, float(w(s))), s) for s in S]; c.edge[0] = (0, s0); c.edge[-1] = (0, s1)
        a, b = s0+front, s1-rear; T = np.linspace(a, b, 46); c.glass = list(c.edge) if sill == 1 else [(0, a)]+[(float(w(t))*sill, t) for t in T]+[(0, b+tooth)]; c.eye = eye if eye else s0+(s1-s0)*.46; c.a, c.b = a, b
    def __call__(c, x, s): w = np.maximum(c.w(s), 1e-3); return np.where((s > c.s0) & (s < c.s1), c.h(s)*dome(x/w, 2, c.q), 0)
def cockpit(slab, can, crew=1):
    """What you see through the glass: a tub, seats, pilots, a dash with screens."""
    g = [p for p in can.glass]; full = g+[(-x, s) for x, s in g[::-1] if x > 1e-6]; z = lambda x, s: float(slab.z(x, s)); base = lambda s: float(slab.z(can.w(s)*1.02, s)); floor = min(base(can.a+.3), base(can.b-.2))-.62
    loft('tub', [[(x, s, z(x*1.002, s)) for x, s in full], [(x*.95, s, base(s)-.05) for x, s in full], [(x*.80, s, floor) for x, s in full]], MATS['dark'], caps=(False, True), inward=True)
    S = np.linspace(can.s0+.02, can.s1-.02, 90); W = can.w(S); R = []; put = lambda x, s, up: (x, s, float(slab.z(x, s))+up)   # the frame the glass sits in
    for s, w in zip(S, W): w = float(w); k = min(1, w/.12); R.append([put(w+.055, s, -.004), put(w+.045, s, .010), put(w+.012, s, .026), (max(w-.022*k, 0), s, float(slab.z(max(w-.030*k, 0), s))+.012), (max(w-.05*k, 0), s, float(slab.z(max(w-.030*k, 0), s))-.05)])
    loft('sill', R, MATS['frame'], closed=False, mirror=True, angle=40)
    def ball(c, d, m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1, location=(c[0], -c[1], c[2])); o = bpy.context.object; o.scale = d; o.data.shade_smooth(); o.data.materials.append(MATS[m]); o.name = 'crew'
    def cube(c, d, m, tilt=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], -c[1], c[2]), rotation=(tilt, 0, 0)); o = bpy.context.object; o.scale = d; o.data.materials.append(MATS[m]); b = o.modifiers.new('b', 'BEVEL'); b.width = .02; b.segments = 2; o.name = 'crew'
    for i in range(crew):
        e = can.eye+i*1.25; h = z(0, e)-.27; w = float(can.w(e))
        ball((0, e, h), (.125, .15, .14), 'helmet'); ball((0, e-.05, h+.004), (.113, .118, .088), 'visor'); ball((0, e+.03, h-.34), (.21, .14, .23), 'suit')
        for k in (1, -1): ball((k*.22, e-.10, h-.40), (.07, .20, .075), 'suit')
        cube((0, e+.24, h-.33), (.42, .13, .62), 'seat', -.2); cube((0, e+.20, h+.02), (.26, .12, .22), 'dark', -.2)
        cube((0, e-.80, base(e-.7)-.02), (min(.9, 1.5*w), .30, .14), 'dark', .12); cube((0, e-.66, base(e-.7)-.03), (min(.6, w), .02, .13), 'screen', -.35)

# ---- openings
def duct(name, lip, top, bottom, depth=2.6, end=None, r=.42, wall=.03, mirror=True, side=1, fan=True, drop=0.):
    """A way in behind a cowl's lip. lip: (x, s) points along it, top: cowl height, bottom: skin height there. end: (x, z) where it goes."""
    L = resample(lip, .06); T = np.array([float(top(x, s)) for x, s in L]); B = np.array([float(bottom(x, s)) for x, s in L]); k = np.sign(np.mean(T-B)); th = np.minimum(np.abs(T-B)*.4, wall)*k
    ring = lambda ds, a, b, g=0: [(x, s+ds, z) for (x, s), z in zip(L, a)]+[(x, s+ds, z) for (x, s), z in zip(L[::-1], b[::-1])]
    r0, r1, r2 = np.array(ring(0, T, B)), np.array(ring(.0, T-th, B)), np.array(ring(.35, T-th*1.3, B-.02*k)); cx = L[:, 0].mean(); cz = (T.mean()+B.mean())/2; ex, ez = end or (cx, cz)
    n = len(r1); a = np.array([math.atan2((p[2]-cz)*1.6, p[0]-cx) for p in r2]); R = [r1, r2]
    for t in np.linspace(0, 1, 9)[1:]:
        u = smooth(0, 1, t); c = np.c_[ex+r*np.cos(a), np.full(n, L[:, 1].mean()+.35+depth), ez+r*np.sin(a)]; q = r2*(1-u)+c*u; q[:, 1] = r2[:, 1]*(1-t)+c[:, 1]*t; R.append(q)
    loft(name+'_lip', [r0, r1], MATS['frame'], mirror=mirror); loft(name+'_duct', R, MATS['dark'], mirror=mirror, inward=True, caps=(False, True), angle=50)
    if fan: turbine(ex, L[:, 1].mean()+.3+depth, ez, r*.97, mirror)
def turbine(x, s, z, r, mirror=True, n=22, face=-1):
    V, F = [], []
    for i in range(n):
        a = 2*math.pi*i/n; b = a+2*math.pi/n*.8; m = len(V)
        V += [(x+.28*r*math.cos(a), s, z+.28*r*math.sin(a)), (x+r*math.cos(a), s, z+r*math.sin(a)), (x+r*math.cos(b), s+.09, z+r*math.sin(b)), (x+.28*r*math.cos(b), s+.09, z+.28*r*math.sin(b))]; F.append((m, m+1, m+2, m+3))
    for k in ((1, -1) if mirror and x > .01 else (1,)): emit('fan', np.array(V)*[k, 1, 1], F, MATS['blade'])
    A = np.linspace(0, 2*math.pi, 25)[:-1]; loft('spinner', [[(x+q*r*math.cos(a), s+face*.28*r*(1-(q/.3)**2), z+q*r*math.sin(a)) for a in A] for q in (.02, .1, .2, .3)], MATS['frame'], mirror=mirror and x > .01)

# ---- exhausts
def round_nozzle(x, s, z, r, length=1.1, teeth=15, close=.80, squash=1., glow=True, tooth=.16, tilt=0.):
    """Overlapping petals with a saw-toothed end, stained by heat."""
    N = teeth*8; A = np.linspace(0, 2*math.pi, N+1)[:-1]; fr = (A/(2*math.pi)*teeth) % 1; groove = 1-.030*np.exp(-(np.minimum(fr, 1-fr)/.055)**2); tri = 1-np.abs(2*fr-1); m = x > .01
    def ring(ds, q, g=1., t=0.): return [(x+r*q*(1-g+g*k)*math.cos(a), s+ds+t*w, z+tilt*ds+r*q*(1-g+g*k)*squash*math.sin(a)) for a, k, w in zip(A, groove, tri)]
    prof = curve((-.5, 1.), (0, 1.), (length*.5, .94), (length, close)); O = [ring(d, float(prof(d)), 0 if d < .04 else 1) for d in np.linspace(-.5, length*.92, 14)]+[ring(length, close, 1, tooth*r*2)]
    a = loft('petals', O, MATS['burnt'], mirror=m, angle=28); tint(a, lambda X, S, Z: heat(.05+.62*np.clip((S-s)/length, 0, 1)**.8+.10*np.sin(S*31)*np.clip((S-s), 0, 1))*.85)
    I = [ring(length, close, 1, tooth*r*2), ring(length-.03, close*.965, 1, tooth*r*2), ring(length*.62, close*.93, .6), ring(length*.2, .70, 0), ring(-.02, .74, 0)]
    b = loft('liner', I, MATS['burnt'], mirror=m, inward=True, angle=28); tint(b, lambda X, S, Z: heat(.95-.35*np.clip((S-s+.2)/length, 0, 1)))
    loft('hot', [ring(-.02, .74, 0), ring(-.35, .80, 0), ring(-.8, .82, 0)], MATS['hot'], mirror=m, inward=True)
    if glow: burner(x, s-.62, z-tilt*.6, r*.80, m, squash)
def burner(x, s, z, r, mirror, squash=1.):
    """Flame holder rings with the fire behind them."""
    A = np.linspace(0, 2*math.pi, 49)[:-1]; ring = lambda q, d=0: [(x+r*q*math.cos(a), s+d, z+r*q*squash*math.sin(a)) for a in A]
    for q0, q1, m in ((.02, .20, 'dark'), (.20, .46, 'fire'), (.46, .53, 'dark'), (.53, .78, 'fire'), (.78, .85, 'dark'), (.85, 1.0, 'ember')): loft('burn', [ring(q0), ring(q1)], MATS[m], mirror=mirror)
    for i in range(12):
        a = 2*math.pi*i/12; c, d = math.cos(a), math.sin(a); p = [(x+r*(q*c-w*d), s+.05, z+r*squash*(q*d+w*c)) for q, w in ((.18, -.018), (1, -.018), (1, .018), (.18, .018))]
        for k in ((1, -1) if mirror else (1,)): emit('spoke', np.array(p)*[k, 1, 1], [(0, 1, 2, 3)], MATS['dark'])
def flat_nozzle(x, s, z, w, h, length=.9, teeth=2, tooth=.28, mirror=True, close=.62, glow=True):
    """Two hinged lips, upper and lower, with pointed ends."""
    U = np.linspace(-1, 1, 24*teeth+1); fr = ((U+1)/2*teeth) % 1; tri = 1-np.abs(2*fr-1); tri[-1] = 0
    def ring(ds, q, ww=1., t=0., g=0.):
        hh = h*q-g; return [(x+u*(w*ww-g), s+ds+t*k, z+hh) for u, k in zip(U, tri)]+[(x+u*(w*ww-g), s+ds+t*k, z-hh) for u, k in zip(U[::-1], tri[::-1])]
    a = loft('lips', [ring(-.6, 1), ring(0, 1), ring(.02, .965, .985), ring(length*.5, .86, .985), ring(length, close, .97, tooth)], MATS['burnt'], mirror=mirror, angle=20); tint(a, lambda X, S, Z: heat(.10+.55*np.clip((S-s)/(length+tooth), 0, 1)+.05*np.sin(X*40)))
    b = loft('liner', [ring(length, close, .97, tooth), ring(length-.02, close, .97, tooth, .022), ring(length*.3, close*.95, .93), ring(-.2, .9, .9), ring(-.75, .95, .88)], MATS['burnt'], mirror=mirror, inward=True, angle=25); tint(b, lambda X, S, Z: heat(.95-.4*np.clip((S-s)/length, 0, 1)))
    if glow: slot_fire(x, s-.62, z, w*.88, h*.88, mirror)
def slot_fire(x, s, z, w, h, mirror=True):
    for q0, q1, m in ((0, .55, 'fire'), (.55, .8, 'ember'), (.8, 1, 'dark')):
        r = lambda q: [(x+w*q*c, s, z+h*q*d) for c, d in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if q0: loft('burn', [r(q0), r(q1)], MATS[m], mirror=mirror)
        else: loft('burn', [r(q1), r(q1)], MATS[m], mirror=mirror, caps=(True, False))
    for i in np.linspace(-.8, .8, 7):
        for k in ((1, -1) if mirror else (1,)): emit('spoke', np.array([(x+w*(i-.03), s+.05, z-h), (x+w*(i+.03), s+.05, z-h), (x+w*(i+.03), s+.05, z+h), (x+w*(i-.03), s+.05, z+h)])*[k, 1, 1], [(0, 1, 2, 3)], MATS['dark'])

# ---- lights and probes
def on_skin(slab, pts, width, material, side=1, lift=.006, sym=True, name='strip'):
    """A thin strip lying on the skin."""
    l = resample(pts, .08); d = np.gradient(l, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.c_[-d[:, 1], d[:, 0]]*width/2; a, b = l+n, l-n; z = lambda q: slab.z(q[:, 0], q[:, 1], side)+lift*side; P = np.vstack([np.c_[a, z(a)], np.c_[b, z(b)]]); m = len(l); F = [(i, i+1, m+i+1, m+i) for i in range(m-1)]
    if slab.place: P = slab.place(P)
    for k in ((1, -1) if sym else (1,)): emit(name, P*[k, 1, 1], F, MATS[material])
def nav(x, s, z, size=(.035, .16, .022)):
    for k, m in ((1, 'green'), (-1, 'red')):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1, location=(k*x, -s, z)); o = bpy.context.object; o.scale = size; o.data.shade_smooth(); o.data.materials.append(MATS[m]); o.name = 'nav'
def probe(slab, x, s, length=.32, side=1):
    for k in (1, -1): z = float(slab.z(x, s, side)); A = np.linspace(0, 2*math.pi, 9)[:-1]; loft('probe', [[(k*x+k*.05+r*math.cos(a), s+d, z+.05*side+r*math.sin(a)) for a in A] for d, r in ((-length, .004), (-length*.8, .009), (0, .013), (.12, .013))], MATS['frame'], caps=(True, True))
def slot(slab, tr, depth=.75, vanes=9):
    """The engine's mouth in the front wall of a trough."""
    for k in ((1, -1) if tr.c > .01 else (1,)):
        w = tr.w-.07; a, b = float(slab.z(tr.c, tr.s0+.0445)), float(slab.z(tr.c, tr.s0+.004)); L = lambda s, q, h: [(k*tr.c+u*q, s, z) for u, z in ((-1, a+h), (1, a+h), (1, b-h), (-1, b-h))]
        o = loft('slot', [L(tr.s0+.025, w, 0), L(tr.s0-.3, w*.98, .01), L(tr.s0-depth, w*.9, .03)], MATS['burnt'], inward=True); tint(o, lambda X, S, Z: heat(.95-.55*np.clip((S-tr.s0+.6)/.6, 0, 1)))
        slot_fire(k*tr.c, tr.s0-depth+.05, (a+b)/2, w*.88, (b-a)*.45, False)
        for i in range(1, vanes): u = -w+2*w*i/vanes; emit('vane', [(k*tr.c+u, tr.s0-.02, a), (k*tr.c+u, tr.s0-.42, a), (k*tr.c+u, tr.s0-.42, b), (k*tr.c+u, tr.s0-.02, b)], [(0, 1, 2, 3)], MATS['dark'])
def plug(slab, s, x0, x1, mirror=True):
    """Closes the body behind a nozzle."""
    X = np.linspace(x0, x1, 40); a, b = slab.z(X, X*0+s)-.012, slab.z(X, X*0+s, -1)+.012; loft('plug', [[(x, s, z) for x, z in zip(X, a)]+[(x, s, z) for x, z in zip(X[::-1], b[::-1])]]*2, MATS['black'], mirror=mirror, caps=(True, False))
def under(slab, f=None): return lambda x, s: float(slab.z(x, s, -1, f))
def over(slab, f=None): return lambda x, s: float(slab.z(x, s, 1, f))
def pair(name, line, up, place, **k): return [Slab(name+'LR'[q > 0], line, up, half=False, place=place(q), **k) for q in (1, -1)]
def level(x, z, rise=0., side=1):
    """Lays a slab flat beside the body: a canard or a tail."""
    c = math.radians(rise)
    def f(P): u, a, t = P[:, 0], P[:, 1], P[:, 2]; return np.c_[side*(x+u*math.cos(c)-t*math.sin(c)), a, z+u*math.sin(c)+t*math.cos(c)]
    return f
