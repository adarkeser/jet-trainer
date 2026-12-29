# Mechanical parts. Every part has a kind (steel, rubber, ...), which paint.py turns into colour, roughness and metal,
# and a group: hull, gear, or something that turns (rotor, rotor2, tail).
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector
from clay import *

KINDS = ['skin','dark','black','steel','metal','bare','gun','rubber','cabin','seat','suit','vest','skinface','helmet','strap','burnt','brass','blade','accent','olive','store','warn','boot','screenbody','hose','copper','belly','tyre']
OWN = {'glass','lens','visor','red','green','white','screen','lamp','amber'}      # kinds with a material of their own
PIVOT = {'hull': (0,0,0), 'gear': (0,0,0)}   # where each group turns; scouts add theirs
def pivot(name, at, axis=(0,0,1)): PIVOT[name] = at; AXIS[name] = axis
AXIS = {}

def B(p): return (p[0], -p[1], p[2])
def part(name, V, F, kind='dark', group='hull', both=False, turn=None, angle=35, kinds=None, bevel=0., closed=True, normals=None, seg=2, weld=2e-4):
    """kinds: one kind per face. both: also on the left ('own': with a picture of its own, for letters). turn: (copies, centre, axis) copies round a hub."""
    if both == 'own':
        for q in (1, -1): part(name, [(q*p[0], p[1], p[2]) for p in V], F, kind, group, False, turn, angle, kinds, bevel, closed, None, seg, weld)
        return
    if normals is not None: F = [tuple(f)[::-1] for f in F]; normals = np.asarray(normals)[:, ::-1]   # aft is -y in Blender, so corners run the other way
    me = bpy.data.meshes.new(name); me.from_pydata([B(p) for p in V], [], [tuple(int(i) for i in f) for f in F])
    ks = kinds or [kind]*len(me.polygons); own = {k for k in ks if k in OWN}
    if len(ks) != len(me.polygons): raise ValueError(f'{name}: {len(ks)} kinds for {len(me.polygons)} faces')
    a = me.attributes.new('kind', 'INT', 'FACE'); names = sorted(set(ks)); a.data.foreach_set('value', [KINDS.index(k) if k in KINDS else 100+names.index(k) for k in ks])
    if normals is None:
        bm = bmesh.new(); bm.from_mesh(me)
        if weld: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
        if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(30)]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
    else: me.shade_smooth(); me.normals_split_custom_set(np.c_[normals.reshape(-1, 3)[:, 0], -normals.reshape(-1, 3)[:, 1], normals.reshape(-1, 3)[:, 2]].tolist())
    out = []
    for k in sorted(own) or [None]: pass
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o['group'] = group
    if own:
        if len(names) > 1: raise ValueError('mixed own kinds in '+name)
        o['own'] = names[0]
    out.append(o); M = [Matrix.Identity(4)]
    if both: M.append(Matrix.Diagonal((-1, 1, 1, 1)))
    if turn: n, c, ax = turn; c, ax = Vector(B(c)), Vector(B(ax)); M = [m @ Matrix.Translation(c) @ Matrix.Rotation(2*math.pi*i/n, 4, ax) @ Matrix.Translation(-c) for m in M for i in range(n)]
    for m in M[1:]:
        q = bpy.data.objects.new(name, me); q.matrix_world = m; q['copy'] = 1; q['group'] = group
        if own: q['own'] = o['own']
        bpy.context.collection.objects.link(q)
    return o

# ---- basic shapes
def loft(name, rs, kind='dark', closed=True, caps=(True, True), kinds=None, **k):
    """kinds: one per band between rings."""
    n = len(rs[0]); V = [tuple(map(float, p)) for r in rs for p in r]; F = []; K = []
    for i in range(len(rs)-1):
        for j in range(n if closed else n-1): q = (j+1) % n; F.append((i*n+j, i*n+q, (i+1)*n+q, (i+1)*n+j)); K.append(kinds[i] if kinds else kind)
    if caps[0]: F.append(tuple(range(n))); K.append(kinds[0] if kinds else kind)
    if caps[1]: F.append(tuple((len(rs)-1)*n+j for j in range(n))); K.append(kinds[-1] if kinds else kind)
    return part(name, V, F, kinds=K, **k)
def frame(d):
    d = np.array(d, float); d /= np.linalg.norm(d); u = np.cross(d, (0,0,1) if abs(d[2]) < .9 else (1,0,0)); u /= np.linalg.norm(u); return d, u, np.cross(d, u)
def lathe(name, a, b, prof, kind='dark', seg=20, kinds=None, caps=(True, True), **k):
    """Turned on a lathe from a towards b. prof: (metres from a, radius)."""
    a = np.array(a, float); d, u, w = frame(np.array(b, float)-a); A = np.arange(seg)*2*math.pi/seg
    return loft(name, [[a+d*t+(u*math.cos(q)+w*math.sin(q))*max(r, 1e-4) for q in A] for t, r in prof], kind, caps=caps, kinds=kinds, **k)
def rod(name, a, b, r, r2=None, kind='steel', seg=10, **k): return lathe(name, a, b, [(0, r), (float(np.linalg.norm(np.array(b, float)-np.array(a, float))), r2 or r)], kind, seg, **k)
def ease(pts, n):
    """Rounds a path: n points between each pair."""
    P = [np.array(p, float) for p in pts]; P = [2*P[0]-P[1]]+P+[2*P[-1]-P[-2]]; out = []
    for i in range(1, len(P)-2):
        for t in np.arange(n)/n: out.append(.5*((2*P[i])+(-P[i-1]+P[i+1])*t+(2*P[i-1]-5*P[i]+4*P[i+1]-P[i+2])*t*t+(-P[i-1]+3*P[i]-3*P[i+1]+P[i+2])*t**3))
    return out+[P[-2]]
def tube(name, pts, r, kind='steel', seg=8, soft=0, flat=1., **k):
    """A bent tube. r: one radius or one per point. soft: extra points that round the bends."""
    R = list(r) if hasattr(r, '__len__') else [r]*len(pts)
    if soft: R = list(np.interp(np.arange((len(pts)-1)*soft+1)/soft, range(len(pts)), R)); pts = ease(pts, soft)
    P = [np.array(p, float) for p in pts]; out = []; u = None
    for i, p in enumerate(P):
        d = P[min(i+1, len(P)-1)]-P[max(i-1, 0)]; d /= np.linalg.norm(d); u = frame(d)[1] if u is None else u-d*(u@d); u /= np.linalg.norm(u); w = np.cross(d, u); out.append([p+(u*math.cos(q)+w*math.sin(q)*flat)*R[i] for q in np.arange(seg)*2*math.pi/seg])
    return loft(name, out, kind, **k)
def block(name, s0, s1, x0, x1, z0, z1, kind='dark', bevel=.012, taper=0., **k):
    t = taper; V = [(x0,s0,z0),(x1,s0,z0),(x1,s1,z0),(x0,s1,z0),(x0+t,s0+t,z1),(x1-t,s0+t,z1),(x1-t,s1-t,z1),(x0+t,s1-t,z1)]
    return part(name, V, [(0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], kind, bevel=bevel, **k)
def beam(name, a, b, w, h, kind='dark', up=(0,0,1), bevel=.008, w2=None, h2=None, **k):
    """A bar with a rectangular section from a to b."""
    a, b = np.array(a, float), np.array(b, float); d = (b-a)/np.linalg.norm(b-a); u = np.cross(d, up); u /= np.linalg.norm(u); v = np.cross(u, d); V = [p+u*i*q/2+v*j*r/2 for p, q, r in ((a,w,h),(b,w2 or w,h2 or h)) for i, j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    return part(name, V, [(0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], kind, bevel=bevel, **k)
def prism(name, pts, thick, kind='dark', bevel=.006, **k):
    """A flat plate. pts: corners in space, thick: vector from one face to the other."""
    P = np.array(pts, float); t = np.array(thick, float); n = len(P); V = np.vstack([P-t/2, P+t/2]); return part(name, V, [tuple(range(n)), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)], kind, bevel=bevel, **k)
def ball(name, c, r, kind='dark', seg=20, rows=12, **k):
    r = r if hasattr(r, '__len__') else (r,)*3; return loft(name, [[(c[0]+r[0]*math.sin(p)*math.cos(q), c[1]+r[1]*math.cos(p), c[2]+r[2]*math.sin(p)*math.sin(q)) for q in np.arange(seg)*2*math.pi/seg] for p in np.linspace(.06, math.pi-.06, rows)], kind, angle=60, **k)
def bolts(c, axis, radius, n, r=.012, h=.012, kind='steel', phase=0., **k):
    """A ring of hexagon bolts, one mesh."""
    c = np.array(c, float); d, u, w = frame(axis); V, F = [], []
    for i in range(n):
        a = 2*math.pi*(i+phase)/n; p = c+(u*math.cos(a)+w*math.sin(a))*radius; m = len(V)
        for t, q in ((0, 1), (h*.8, 1), (h, .8)): V += [p+d*t+(u*math.cos(b)+w*math.sin(b))*r*q for b in np.arange(6)*math.pi/3]
        F += [(m+l*6+j, m+l*6+(j+1) % 6, m+l*6+6+(j+1) % 6, m+l*6+6+j) for l in (0, 1) for j in range(6)]+[tuple(m+12+j for j in range(6))]
    return part('bolts', V, F, kind, weld=0, **k)

AIR = [(0,0),(.012,.17),(.045,.34),(.11,.58),(.21,.86),(.34,1.),(.50,.95),(.66,.73),(.82,.42),(.94,.16),(1,.03)]
def foil(name, secs, place=lambda u, s, t: (u, s, t), kind='skin', soft=0, under=.85, tip=True, **k):
    """A wing or fin. secs: (span, front, back, height, thickness ratio). place puts (span, s, height) into the world."""
    if soft: q = np.array(secs, float); t = np.linspace(q[0, 0], q[-1, 0], soft); secs = np.c_[t, np.stack([curve(np.c_[q[:, 0], q[:, i]])(t) for i in range(1, 5)], 1)]
    if tip:  # a rounded end
        u, a, b, z, h = secs[-1]; u0 = secs[-2][0]; e = math.copysign(min(.5*h*(b-a), abs(u-u0)*.5), u-u0); secs = list(secs[:-1])+[(u-e, a, b, z, h), (u-e*.45, a+.004, b-.002, z, h*.8), (u, a+.02*(b-a), b-.01*(b-a), z, h*.12)]
    R = []
    for u, a, b, z, h in secs: c = b-a; R.append([place(u, a+t*c, z+q*h*c/2) for t, q in AIR]+[place(u, a+t*c, z-q*h*c/2*under) for t, q in AIR[::-1][:-1]])
    return loft(name, R, kind, angle=40, **k)
def upright(x=0., z=0., lean=0., s=0.):
    """Place for a fin: span goes up, leaning out by some degrees."""
    c = math.radians(lean); return lambda u, a, t: (x+u*math.sin(c)+t*math.cos(c), a+s, z+u*math.cos(c)-t*math.sin(c))

# ---- rotors
def blade(R, chord, root=.55, n=4, at=(0,0,0), group='rotor', twist=9, cone=.03, tip='swept', kind='blade', cuff=.09, side=1, axis=(0,0,1), flat=.115):
    """One blade along +x, copied round the hub. side -1 turns the other way."""
    x0, s0, z0 = at; r0 = root; S = []
    shape = {'swept': [(.90,0,1),(.93,.02,.98),(.96,.10,.90),(.985,.24,.74),(1,.40,.52)], 'paddle': [(.84,0,1),(.88,-.18,1.10),(.915,-.24,1.12),(.95,-.10,1.05),(.98,.16,.80),(1,.42,.46)], 'square': [(.96,0,1),(.99,0,1),(1,.03,.94)], 'crescent': [(.72,0,1),(.80,-.10,1.05),(.87,-.12,1.02),(.93,.10,.84),(.97,.42,.60),(1,.86,.28)]}[tip]
    rows = [(r0, None), (r0+.10, None), (r0+.30, .55), (r0+.62, 1.)]+[(R*q, 1.) for q in np.linspace((r0+.9)/R, shape[0][0]-.03, 6)]
    prof = [(t, q) for t, q in AIR]+[(t, -q*.8) for t, q in AIR[::-1][:-1]]; rs = []; ang = np.linspace(math.pi, -math.pi, len(prof), endpoint=False)
    def ring(r, lead, ch, mixc, th):
        tw = math.radians(twist)*(1-r/R)*side; dz = cone*R*(r/R)**2; out = []
        for (t, q), a in zip(prof, ang):
            y, h = lead+t*ch, q*th*ch/2; cy, ch_ = cuff*.5*math.cos(a), cuff*.30*math.sin(a); y = y*mixc+cy*(1-mixc); h = h*mixc+ch_*(1-mixc)
            out.append((x0+r, s0+side*(y*math.cos(tw)+h*math.sin(tw)), z0+dz+h*math.cos(tw)-y*math.sin(tw)*1.))
        return out
    for r, m in rows: rs.append(ring(r, -.28*chord, chord, m or 0., flat*(1.5-.5*(m or 0))))
    for q, l, c in shape: rs.append(ring(R*q, (-.28+l*.72)*chord, chord*c, 1., flat*(.9 if q < 1 else .35)))
    return loft('blade', rs, kind, group=group, turn=(n, at, axis), angle=50)

def grips(at, n, r0, r1, group='rotor', w=.12, h=.075, kind='steel', axis=(0,0,1)):
    """Arms from the hub to the blade roots, each with two bolts."""
    x, s, z = at; t = (n, at, axis)
    beam('grip', (x+r0,s,z), (x+r1,s,z), w, h, kind, w2=w*.72, h2=h*.82, bevel=.014, group=group, turn=t)
    for y in (-.022, .022): rod('pin', (x+r1-.08,s+y,z-h*.72), (x+r1-.08,s+y,z+h*.80), .015, kind='bare', seg=8, group=group, turn=t)
    for y in (-1, 1): prism('fork', [(x+r1-.17,s+y*w*.30,z+h*.40),(x+r1+.06,s+y*w*.24,z+h*.38),(x+r1+.06,s+y*w*.24,z-h*.38),(x+r1-.17,s+y*w*.30,z-h*.40)], (0,.012,0), 'metal', bevel=.003, group=group, turn=t)
def swash(at, n, z, r=.23, reach=.36, top=-.02, group='rotor', still='hull', servos=3, foot=.30, axis=(0,0,1)):
    """The tilting ring under a rotor head, its links up to the blades and the jacks that push it."""
    x, s, zc = at; t = (n, at, axis)
    lathe('ringup', (x,s,z), (x,s,z+1), [(0,r*.82),(.004,r),(.034,r),(.040,r*.88),(.055,r*.55),(.060,r*.40)], 'metal', 28, group=group); lathe('ringlow', (x,s,z-.045), (x,s,z), [(0,r*.7),(.004,r*.95),(.034,r*.95),(.038,r*.7)], 'steel', 28, group=still)
    c, q = math.cos(.22), math.sin(.22)
    beam('ear', (x+r*.80,s,z+.02), (x+r*1.16,s,z+.02), .035, .024, 'metal', group=group, turn=t); rod('link', (x+r*1.10,s+.0,z+.02), (x+reach,s+.085,zc+top), .0105, kind='bare', seg=8, group=group, turn=t)
    for p in ((x+r*1.10,s,z+.02), (x+reach,s+.085,zc+top)): ball('joint', p, .020, 'steel', 10, 7, group=group, turn=t)
    tube('horn', [(x+reach,s+.085,zc+top),(x+reach+.03,s+.04,zc+top+.01),(x+reach+.06,s,zc+.0)], [.016,.020,.028], 'steel', 8, group=group, turn=t)
    tube('scissor', [(x-r*.9,s,z+.03),(x-r*1.25,s+.02,z+.09),(x-.07,s,z+.17)], [.014,.018,.014], 'metal', 6, group=group)
    for i in range(servos):
        a = 2*math.pi*i/servos+.5; p, u = (x+math.cos(a)*r*.93, s+math.sin(a)*r*.93), (x+math.cos(a)*(r*.93+.03), s+math.sin(a)*(r*.93+.03))
        rod('jackrod', (*p, z-.03), (*u, z-foot*.55), .011, kind='bare', seg=8, group=still); rod('jack', (*u, z-foot*.45), (*u, z-foot), .024, kind='steel', seg=12, group=still)
def damper(at, n, a, b, group='rotor', r=.024, axis=(0,0,1)):
    """A shock absorber between two points given from the hub."""
    at = np.array(at, float); a, b = at+a, at+b; m = a+(b-a)*.55; t = (n, tuple(at), axis)
    rod('dampbody', a, m, r, kind='accent', seg=14, group=group, turn=t); rod('damprod', m, b, r*.42, kind='bare', seg=8, group=group, turn=t)
    for p in (a, b): ball('eye', p, r*.95, 'steel', 10, 7, group=group, turn=t)
    e = (m-a)/np.linalg.norm(m-a)
    for q in (.10, .9): c = a+(m-a)*q; lathe('band', c-e*.006, c+e, [(0,r*1.18),(.012,r*1.18)], 'steel', 14, group=group, turn=t)

# ---- people and the cabin
def bend(V, F, N, lift):
    """Bends the legs so the boots come up by lift: the knees rise first, then the shins swing forward."""
    a = min(lift, .19); b = lift-a; s, z = V[:, 1], V[:, 2]; soft = lambda t: np.clip(t, 0, 1)**2*(3-2*np.clip(t, 0, 1)); V, N = V.copy(), N.copy()
    q = (math.acos((.445-b)/.5206)-math.atan2(.27, .445))*soft((-.50-z)/.14)*soft((-.36-s)/.10); c, d = np.cos(q), np.sin(q); u, w = s+.46, z+.54
    V[:, 1], V[:, 2] = -.46+u*c+w*d, -.54-u*d+w*c; c, d = c[np.asarray(F)], d[np.asarray(F)]; N[..., 1], N[..., 2] = N[..., 1]*c+N[..., 2]*d, -N[..., 1]*d+N[..., 2]*c      # one normal per corner
    V[:, 2] += a*soft((-s-.05)/.41)*soft((-.13-z)/.12); return V, N

def pilot(c, floor=None):
    """A seated crew member. c: the middle of the helmet, floor: the height the boots stand on. Sculpted once, then copied."""
    x, s, z = c
    if 'pilot' not in PEOPLE:
        J = lambda a, b, r, q=None: capsule(a, b, r, q)
        torso = join(.06, egg((0,.02,-.36),(.185,.125,.26)), egg((0,.0,-.21),(.205,.105,.10)), J((0,.02,-.08),(0,.03,-.20),.060,.075), egg((0,.03,-.60),(.18,.16,.12)))
        arms = join(.035, J((.205,.02,-.21),(.265,-.05,-.44),.062,.050), J((.265,-.05,-.44),(.15,-.31,-.47),.048,.036), egg((.14,-.345,-.465),(.038,.055,.042)))
        legs = join(.05, J((.095,.02,-.60),(.135,-.46,-.54),.088,.066), J((.135,-.46,-.54),(.13,-.66,-.93),.062,.046), egg((.13,-.73,-.985),(.048,.12,.045)))
        head = join(.03, egg((0,.012,.012),(.135,.158,.140)), egg((.118,.02,-.035),(.036,.062,.068)))
        body = join(.05, torso, arms, legs, head); K = lambda x, s, z: z
        P = Skin(body, (0,-.95,-1.12), (.42,.30,.22), .0125, 5200, [
            ('visor', lambda x, s, z: np.maximum(np.maximum(s+.055+.25*np.abs(z+.02), np.abs(z+.012)-.062), x-.118), .006),
            ('helmet', lambda x, s, z: np.maximum(-.092-z+.35*np.minimum(s+.03, .10), np.sqrt(x*x+(s-.01)**2+z*z)-.20), .002),
            ('skinface', lambda x, s, z: np.maximum(-.135-z, np.maximum(np.sqrt(x*x+(s-.01)**2+z*z)-.19, s+.02)), 0),
            ('vest', lambda x, s, z: np.maximum(np.maximum(-.52-z, z+.150), np.maximum(x-.178, np.abs(x-.02)*0+s-.5)), .012), ('boot', lambda x, s, z: z+.88, 0), ('rubber', lambda x, s, z: np.maximum(s+.285, -.56-z), 0)])
        PEOPLE['pilot'] = list(P.pieces())
    for n, V, F, N in PEOPLE['pilot']:
        if floor is not None: V, N = bend(V, F, N, max(0., floor-(z-1.03)))
        part('crew_'+n, V+[x, s, z], F, 'suit' if n == 'skin' else n, normals=N)
    for q in (-1, 1): prism('strap', [(x+q*.075,s-.128,z-.52),(x+q*.115,s-.128,z-.52),(x+q*.115,s-.118,z-.17),(x+q*.075,s-.118,z-.17)], (0,.010,0), 'strap', bevel=0)
    tube('mic', [(x+.125,s-.02,z-.05),(x+.10,s-.13,z-.085),(x+.02,s-.16,z-.088)], .007, 'black', 6, soft=3); block('buckle', s-.146, s-.126, x-.03, x+.03, z-.42, z-.36, 'metal', .005)
    seat((x, s, z))
PEOPLE = {}
def seat(c, kind='seat'):
    x, s, z = c; w = .23
    prism('seatback', [(x-w,s+.17,z-.70),(x+w,s+.17,z-.70),(x+w*.96,s+.25,z-.08),(x+w*.60,s+.262,z+.02),(x-w*.60,s+.262,z+.02),(x-w*.96,s+.25,z-.08)], (0,.055,0), kind, bevel=.018); block('cushion', s-.32, s+.18, x-w, x+w, z-.80, z-.70, kind, .025); block('headrest', s+.17, s+.255, x-.11, x+.11, z-.03, z+.14, kind, .025)
    for q in (-1, 1): prism('wing', [(x+q*w,s-.05,z-.72),(x+q*w,s+.24,z-.70),(x+q*w,s+.27,z-.12),(x+q*w,s+.12,z-.18),(x+q*w,s+.02,z-.52)], (.022,0,0), 'dark', bevel=.006)
    for q in (-1, 1): rod('rail', (x+q*.17,s-.34,z-.86), (x+q*.17,s+.24,z-.86), .016, kind='steel')
def stick(x, s, z, h=.36): tube('stick', [(x,s,z),(x,s-.01,z+h*.5),(x,s+.05,z+h)], [.014,.012,.012], 'black', 7, soft=3); block('grip', s+.03, s+.075, x-.018, x+.018, z+h-.02, z+h+.09, 'black', .010); lathe('boot', (x,s,z-.02), (x,s,z+.1), [(0,.06),(.03,.045),(.05,.05),(.07,.03),(.09,.018)], 'rubber', 12)
def dash(s, z, w, screens=2, h=.24, x=0, lean=.10, hood=.10, size=None):
    """The instrument panel: a hood and glowing screens, facing aft."""
    prism('panel', [(x-w,s,z),(x+w,s,z),(x+w,s-lean,z+h),(x-w,s-lean,z+h)], (0,.05,.01), 'black', bevel=.008)
    prism('hood', [(x-w-.02,s-lean-.14,z+h-.05),(x+w+.02,s-lean-.14,z+h-.05),(x+w+.02,s-lean+hood,z+h+.025),(x-w-.02,s-lean+hood,z+h+.025)], (0,.0,.028), 'cabin', bevel=.010)
    d = 2*w/screens; a = size or min(d*.40, h*.40)
    for i in range(screens):
        c = x-w+d*(i+.5); m = z+h*.52; q = lambda u, v, o: (c+u, s-lean*(v+m-z)/h+.028+o, m+v); prism('bezel', [q(-a-.015,-a*.8-.015,0),q(a+.015,-a*.8-.015,0),q(a+.015,a*.8+.015,0),q(-a-.015,a*.8+.015,0)], (0,.016,.004), 'dark', bevel=.003); prism('screen', [q(-a,-a*.8,.011),q(a,-a*.8,.011),q(a,a*.8,.011),q(-a,a*.8,.011)], (0,.004,.001), 'screen', bevel=0)

# ---- weapons and sensors
def minigun(x, s, z, length=1.0, both=True, cover=True, kind='gun'):
    """Six barrels, clamps, a motor and a feed. s: where the barrels start; they point forward."""
    for i in range(6):
        a = i*math.pi/3; c, q = .036*math.cos(a), .036*math.sin(a); lathe('barrel', (x+c,s,z+q), (x+c,s-1,z+q), [(0,.0125),(length-.03,.0115),(length-.028,.0135),(length,.0135),(length,.007),(length-.06,.006)], kind, 8, both=both)
    for t, r in ((.04,.062),(.34,.054),(.66,.054),(length-.10,.057)): lathe('clamp', (x,s-t,z), (x,s-t-1,z), [(0,r*.8),(.004,r),(.024,r),(.028,r*.8)], 'steel', 18, both=both)
    lathe('drum', (x,s+.30,z), (x,s-1,z), [(0,.05),(.01,.074),(.12,.074),(.125,.082),(.20,.082),(.21,.07),(.28,.066),(.31,.052)], kind, 20, both=both); rod('motor', (x+.03,s+.05,z+.10), (x+.03,s+.27,z+.10), .036, kind='steel', seg=14, both=both); block('feeder', s+.06, s+.22, x-.10, x-.03, z-.07, z+.05, 'steel', .010, both=both)
def pod7(x, s, z, length=1.45, both=True, r=.128, kind='store'):
    """Seven rocket tubes with rockets in them. s: the front."""
    lathe('pod', (x,s,z), (x,s+1,z), [(0,r*.94),(.012,r),(length*.94,r),(length,r*.80)], kind, 28, caps=(False, True), both=both)
    for t in (.20, length*.62): lathe('band', (x,s+t,z), (x,s+t+1,z), [(0,r),(.003,r*1.045),(.035,r*1.045),(.038,r)], 'steel', 28, both=both, caps=(False, False))
    lathe('podface', (x,s+.035,z), (x,s,z), [(0,r*.99),(.004,r*.99),(.005,.001)], 'dark', 28, both=both)
    for i in range(7):
        a = i*math.pi/3; c, q = (0, 0) if i == 6 else (.079*math.cos(a), .079*math.sin(a)); lathe('mouth', (x+c,s+.028,z+q), (x+c,s-1,z+q), [(0,.034),(.034,.034),(.034,.030),(.004,.029)], 'metal', 14, both=both, caps=(False, False)); lathe('rocket', (x+c,s+.05,z+q), (x+c,s-1,z+q), [(0,.026),(.05,.0255),(.09,.017),(.115,.006),(.12,.001)], 'olive', 10, both=both, caps=(False, True), kinds=['brass','olive','olive','brass'])
def turret(c, r=.17, neck=.10, kind='skin', yaw=0., both=False, **k):
    """A camera ball in a fork, hanging from the chin."""
    x, s, z = c
    lathe('collar', (x,s,z+r*1.35+neck), (x,s,z), [(0,r*.95),(neck*.5,r*.98),(neck*.55,r*.86),(neck,r*.86),(neck+.02,r*.6)], 'dark', 28, **k)
    ball('eyeball', (x,s,z), r, kind, 32, 18, **k)
    for q in (-1, 1): lathe('cheek', (x+q*r*.86,s,z), (x+q*(r+1),s,z), [(0,r*.62),(r*.20,r*.60),(r*.26,r*.50)], 'dark', 24, **k); prism('arm', [(x+q*r*1.02,s-r*.34,z),(x+q*r*1.02,s+r*.34,z),(x+q*r*1.02,s+r*.55,z+r*1.32),(x+q*r*1.02,s-r*.55,z+r*1.32)], (r*.13,0,0), 'dark', bevel=.008, **k)
    for (u, v, a) in ((.36,.16,.40),(-.42,.24,.27),(-.30,-.38,.20),(.28,-.46,.15)):
        u, v, a = u*r, v*r, a*r; d = math.sqrt(max(r*r-u*u-v*v, 0)); lathe('bezel', (x+u,s-d*.86,z+v), (x+u,s-9,z+v), [(0,a*1.15),(d*.17,a*1.15),(d*.19,a*1.02),(d*.13,a*.95)], 'black', 24, caps=(False, False), **k); lathe('lens', (x+u,s-d*.92,z+v), (x+u,s-9,z+v), [(0,a*.96),(a*.10,a*.7),(a*.16,a*.35),(a*.18,.001)], 'lens', 20, caps=(False, True), **k)

def wheel(c, r, w, kind='tyre', both=False, group='gear', **k):
    """c: the middle, the axle runs along x."""
    x, s, z = c; h = w/2
    lathe('tyre', (x-h,s,z), (x+1,s,z), [(.10*w,r*.58),(.02*w,r*.74),(.10*w,r*.90),(.26*w,r*.985),(.50*w,r),(.74*w,r*.985),(.90*w,r*.90),(.98*w,r*.74),(.90*w,r*.58)], 'tyre', 36, both=both, group=group, angle=60, **k)
    lathe('rim', (x-h*.86,s,z), (x+1,s,z), [(0,r*.56),(.0,r*.60),(.05*w,r*.60),(.12*w,r*.52),(.30*w,r*.46),(.32*w,r*.20),(.12*w,r*.17),(.10*w,.001)], 'metal', 28, both=both, group=group, **k); lathe('rim', (x+h*.86,s,z), (x-9,s,z), [(0,r*.60),(.05*w,r*.60),(.12*w,r*.52),(.30*w,r*.46),(.32*w,r*.20),(.12*w,r*.17),(.10*w,.001)], 'metal', 28, both=both, group=group, **k)
    bolts((x+h*.62,s,z), (1,0,0), r*.33, 8, .011, .010, 'steel', both=both, group=group)
def lamp(c, r, to=(0,-1,-.15), kind='lamp', both=False, **k): c = np.array(c, float); d = np.array(to, float); d /= np.linalg.norm(d); lathe('lampcan', c-d*r*1.0, c+d, [(0,r*.55),(r*.5,r),(r*1.35,r),(r*1.40,r*.90),(r*1.15,r*.86)], 'dark', 20, both=both, caps=(True, False), **k); lathe('bulb', c+d*r*.10, c+d, [(0,r*.88),(r*.12,r*.6),(r*.16,.001)], kind, 18, both=both, caps=(False, True), **k)
def navlight(c, kind, size=(.03,.055,.028), **k): ball('nav', c, size, kind, 12, 8, **k)
def antenna(s, z, h=.24, l=.17, x=0, rake=.12, kind='dark'): foil('antenna', [(0,s,s+l,0,.10),(h,s+rake,s+rake+l*.5,0,.09)], lambda u, a, t: (x+t, a, z+u*(1 if h > 0 else -1) if h > 0 else z+u), kind)
def whip(p, to, r=.006): p = np.array(p, float); to = np.array(to, float); lathe('whipbase', p-(to-p)*.02, to, [(0,.024),(.03,.020),(.06,.010)], 'rubber', 10); tube('whip', [p, p+(to-p)*.5+[0,-.02,.02], to], [r, r*.7, r*.4], 'black', 6, soft=4)
def skin(f, lo, hi, cell=.018, tris=26000, cuts=(), group='hull', name='body', kinds={}, **k):
    """Sculpt a body and add its pieces."""
    for n, V, F, N in Skin(f, lo, hi, cell, tris, cuts).pieces():
        if n != 'open': part(f'{name}_{n}', V, F, kinds.get(n, n), group, normals=N, **k)
def liner(f, lo, hi, wall, holes, box, tris=3600, kind='cabin', cell=.03, score=()):
    """The inside of the cabin: the same body, a bit smaller, with a wall at each end. holes: the windows. score: lines down the middle of narrow posts."""
    g = lambda x, s, z: np.maximum(f(x, s, z), box(x, s, z)); V, F = surface(g, lo, hi, cell, -wall, tris)
    for h in (None, *score): V, F, _ = split(V, F, h)
    for h in holes: e = lambda x, s, z, h=h: h(x, s, z)-.002; V, F = finer(V, F, e); V, F, s = split(V, F, e); F = F[~s]
    ids, G = np.unique(F, return_inverse=True); G = G.reshape(-1, 3)[:, ::-1]; print(f'  liner: {len(G)} triangles'); part('liner', V[ids], G, kind, normals=-normals(g, V[ids], G))

def missile(x, s, z, length=1.35, r=.065, both=True, body='olive'):
    """Our own small guided missile: glass nose, four long strakes and four tail fins."""
    lathe('missile', (x,s,z), (x,s+1,z), [(0,.001),(.006,r*.45),(.03,r*.80),(.07,r*.96),(.12,r),(length-.05,r),(length,r*.82),(length,r*.6),(length-.06,r*.5)], body, 22, both=both, kinds=['black','black','black','dark',body,'dark','dark','black'], caps=(True, True))
    for t in (.24, .55, length-.22): lathe('band', (x,s+t,z), (x,s+9,z), [(0,r*1.01),(.022,r*1.01)], 'warn' if t == .24 else 'brass', 22, both=both, caps=(False, False))
    for i in range(4):
        a = math.pi/4+i*math.pi/2; c, q = math.cos(a), math.sin(a); P = lambda u, t: (x+c*u, s+t, z+q*u); n = (-q*.007, 0, c*.007)
        prism('strake', [P(r*.95,length*.42),P(r*1.55,length*.50),P(r*1.55,length*.70),P(r*.95,length*.72)], n, 'steel', bevel=0, both=both); prism('tailfin', [P(r*.95,length*.80),P(r*2.1,length*.92),P(r*2.1,length*1.0),P(r*.95,length*.985)], n, 'steel', bevel=0, both=both)
def scales(u, v, L, W):
    """Overlapping feathers. Returns row, column, how far from the tip (0) to the root (1), and how far across (-1 to 1)."""
    best = None
    for k in (0, 1):
        r = np.floor(u/L)-k; w = v/W+.5*(r % 2); c = np.floor(w); dv = (w-c-.5)*2; tip = (r+1)*L+L*(.15+.85*np.sqrt(np.clip(1-dv*dv, 0, 1))); t = (tip-u)/(2*L); ok = t >= 0
        best = [r, c, t, dv] if best is None else [np.where(ok, a, b) for a, b in zip((r, c, t, dv), best)]
    return best

def cage(pairs, r, kind='accent', seg=8, joints=0., **k):
    """Many straight tubes as one mesh. pairs: (from, to) or (from, to, radius). joints: size of the weld beads at the ends."""
    V, F, seen = [], [], {}
    def ring(p, u, w, q): V.extend([p+(u*math.cos(a)+w*math.sin(a))*q for a in np.arange(seg)*2*math.pi/seg])
    for e in pairs:
        a, b, q = np.array(e[0], float), np.array(e[1], float), e[2] if len(e) > 2 else r; d, u, w = frame(b-a); m = len(V); ring(a, u, w, q); ring(b, u, w, q)
        F.extend([(m+j, m+(j+1) % seg, m+seg+(j+1) % seg, m+seg+j) for j in range(seg)]+[tuple(range(m, m+seg)), tuple(range(m+seg, m+2*seg))])
        if joints:
            L = np.linalg.norm(b-a)
            for s_, t in ((a, 1), (b, -1)):   # a thicker sleeve where tubes meet
                m = len(V); ring(s_, u, w, q*1.0); ring(s_+d*t*joints*.3, u, w, q*1.38); ring(s_+d*t*joints, u, w, q*1.30); ring(s_+d*t*joints*1.2, u, w, q*1.0); F.extend([(m+i*seg+j, m+i*seg+(j+1) % seg, m+(i+1)*seg+(j+1) % seg, m+(i+1)*seg+j) for i in range(3) for j in range(seg)])
    return part('cage', V, F, kind, weld=0, **k)
def chute(pts, w=.07, h=.03, kind='steel', n=26, **k):
    """A bendy ammunition feed made of links."""
    P = ease(pts, 12); L = np.r_[0, np.cumsum([np.linalg.norm(b-a) for a, b in zip(P, P[1:])])]; at = lambda t: np.array([np.interp(t, L, [p[i] for p in P]) for i in range(3)]); V, F = [], []
    for i in range(n):
        a, b = at(L[-1]*(i+.08)/n), at(L[-1]*(i+.90)/n); d, u, v = frame(b-a); m = len(V)
        for p in (a, b): V.extend([p+u*x*w/2+v*y*h/2 for x, y in ((-1,-1),(1,-1),(1,1),(-1,1))])
        F.extend([(m,m+1,m+2,m+3),(m+4,m+5,m+6,m+7)]+[(m+j,m+(j+1) % 4,m+4+(j+1) % 4,m+4+j) for j in range(4)])
    return part('chute', V, F, kind, weld=0, **k)

def shelf(name, f, z, s0, s1, thick=.03, inset=.03, kind='cabin', n=26):
    """A flat floor cut to the inside of a body at height z."""
    S = np.linspace(s0, s1, n); X = np.linspace(.001, 1.4, 500); w = [X[max(0, np.searchsorted(f(X, np.float64(s), np.float64(z)), -inset)-1)] for s in S]; P = [(x, s, z) for x, s in zip(w, S) if x > .01]
    prism(name, P+[(-x, s, q) for x, s, q in P[::-1]], (0,0,thick), kind, bevel=0)

def lean(group, at, deg):
    """Leans a finished group (a rotor) sideways. Do it last: the parts keep their upright shape inside."""
    M = Matrix.Translation(Vector(B(at))) @ Matrix.Rotation(math.radians(deg), 4, 'Y') @ Matrix.Translation(-Vector(B(at)))
    for o in bpy.data.objects:
        if o.get('group') == group: o.matrix_world = M @ o.matrix_world
    AXIS[group] = (math.sin(math.radians(deg)), 0, math.cos(math.radians(deg)))
