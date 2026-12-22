# Stealth jet. s = distance aft (three.js z), x = right, z = up. Blender: (x, -s, z).
import bpy, math, json, sys
import numpy as np

def pchip(xs, ys, x):
    xs, ys = np.array(xs, float), np.array(ys, float); h = np.diff(xs); d = np.diff(ys)/h
    m = np.zeros(len(xs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs)-1):
        if d[i-1]*d[i] > 0:
            a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    i = int(np.clip(np.searchsorted(xs, x)-1, 0, len(h)-1)); t = (x-xs[i])/h[i]
    return (2*t**3-3*t**2+1)*ys[i]+(t**3-2*t**2+t)*h[i]*m[i]+(3*t**2-2*t**3)*ys[i+1]+(t**3-t**2)*h[i]*m[i+1]

def table(rows, s): 
    cols = list(zip(*rows)); return [pchip(cols[0], c, s) for c in cols[1:]]

def bez(p, n, last=False):
    t = np.linspace(0, 1, n+1)[:None if last else -1, None]; p = [np.array(q, float) for q in p]
    if len(p) == 2: return (1-t)*p[0]+t*p[1]
    return (1-t)**3*p[0]+3*t*(1-t)**2*p[1]+3*t*t*(1-t)*p[2]+t**3*p[3]

CANT = math.radians(28)
MATS = {}
def mat(name, color, rough=.6, metal=0, **k):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    m.use_backface_culling = False; MATS[name] = m; return m

def mesh(name, verts, faces, material, mirror=False, angle=32, both=False):
    out = []
    for side in ([1, -1] if both else [-1] if mirror else [1]):
        me = bpy.data.meshes.new(name); me.from_pydata([(side*x, -s, z) for x, s, z in verts], [], faces); me.validate()
        import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); me.materials.append(material)
        uv = me.uv_layers.new(name='UVMap').data; me.calc_loop_triangles()
        for p in me.polygons:
            for li in p.loop_indices:
                c = me.vertices[me.loops[li].vertex_index].co; x, a, z = abs(c.x), -c.y, c.z
                if name.startswith('fin'):
                    u = (x-1.60)*math.sin(CANT)+(z-.10)*math.cos(CANT); px, py = 1640+u*100, (a-3)*100+(20 if p.normal.x*side < 0 else 620)
                else: px, py = (5 if p.normal.z >= -.02 else 825)+x*100, (a+10)*100+20
                uv[li].uv = (px/4096+(.5 if p.center.x < 0 else 0), 1-py/2048)  # left half of the picture: right side of the jet
        o = bpy.data.objects.new(name+('' if not both else '_R' if side == 1 else '_L'), me); bpy.context.collection.objects.link(o); out.append(o)
    return out

def rings(rs, closed=True, caps=(True, True)):
    n = len(rs[0]); v = [tuple(p) for r in rs for p in r]; f = []
    for i in range(len(rs)-1):
        for j in range(n if closed else n-1):
            k = (j+1) % n; f.append((i*n+j, i*n+k, (i+1)*n+k, (i+1)*n+j))
    if caps[0]: f.append(tuple(range(n)))
    if caps[1]: f.append(tuple((len(rs)-1)*n+j for j in range(n)))
    return v, f

# ---- fuselage: s, top z, chine x, chine z, lower corner x, z, belly z, back flatness
BODY = [
 (-9.75,.02,.03,.0,.012,-.02,-.022,.5), (-9.45,.15,.205,.015,.11,-.11,-.12,.5), (-8.8,.30,.425,.045,.23,-.235,-.255,.5),
 (-7.8,.44,.585,.085,.32,-.35,-.39,.5), (-6.6,.585,.78,.125,.44,-.485,-.53,.5), (-5.2,.70,.95,.165,.55,-.60,-.645,.5),
 (-4.55,.75,1.08,.18,.60,-.66,-.70,.5), (-4.3,.77,1.30,.18,.63,-.68,-.72,.48), (-3.55,.81,1.98,.18,.70,-.71,-.755,.46), (-3.3,.82,2.06,.18,.74,-.72,-.765,.46), (-2.4,.84,2.08,.18,.95,-.76,-.80,.48),
 (-1,.83,2.08,.17,1.45,-.78,-.82,.52), (1,.77,2.07,.155,1.55,-.76,-.80,.58), (3,.68,2.05,.135,1.52,-.66,-.70,.63),
 (5,.56,1.95,.11,1.44,-.50,-.54,.68), (6.4,.44,1.78,.08,1.36,-.36,-.385,.72), (7.2,.36,1.50,.05,1.30,-.28,-.295,.74)]
def body_ring(s):
    zt, xc, zc, xl, zl, zb, fl = table(BODY, s)
    q = np.clip((s-1)/6, 0, 1); q = q*q*(3-2*q)  # the rear deck gets flat, with a firmer shoulder
    up = bez([(0, zt), ((fl+.10*q)*xc, zt), (xc*(.80+.15*q), zc+(zt-zc)*(.33+.55*q)), (xc, zc)], 24)
    lo = bez([(xc, zc), (xl, zl)], 5); r = .16*xl
    cr = bez([(xl, zl), (xl-.3*r, zl-.75*(zl-zb)), (xl-r, zb), (xl-1.6*r, zb)], 4); bt = bez([(xl-1.6*r, zb), (0, zb)], 4, True)
    k = np.clip((s-.5)/5, 0, 1); k = k*k*(3-2*k); up[:, 1] -= .125*k*np.exp(-(up[:, 0]/.30)**2)
    h = np.vstack([up, lo, cr, bt]); return [(x, s, z) for x, z in h]+[(-x, s, z) for x, z in h[-2:0:-1]]
def body_top(x, s):
    r = body_ring(s)[:25]; return float(np.interp(abs(x), [p[0] for p in r], [p[2] for p in r]))

# ---- wings and tails: (span, le, te, z, thickness ratio, hinge or None)
def foil(name, secs, place, material, gap=.022):
    T = np.array([0, .015, .05, .12, .22, .34, .46, .58, .70, .82, .92, 1.])
    def half(t): return np.interp(t, [0, .015, .05, .12, .22, .34, .46, .58, .70, .82, .92, 1], [.02, .13, .29, .55, .80, .96, 1, .95, .80, .52, .25, .035])
    def ring(sec, a, b):
        x, le, te, z, th, _ = sec; c = te-le; ta, tb = (a-le)/c, (b-le)/c
        ts = np.unique(np.clip(np.concatenate([[ta, tb], T[(T > ta+.01) & (T < tb-.01)], np.linspace(ta, tb, 9)]), ta, tb)); ts = np.interp(np.linspace(0, 1, 15), np.linspace(0, 1, len(ts)), ts)
        up = [(x, le+t*c, z+half(t)*th*c/2) for t in ts]; dn = [(x, le+t*c, z-half(t)*th*c/2) for t in ts[::-1]]
        return [place(*p) for p in up+dn]
    out = []
    for i, (p, q) in enumerate(zip(secs, secs[1:])):
        def lerp(f): return tuple(None if k == 5 else p[k]+(q[k]-p[k])*f for k in range(6))
        span = q[0]-p[0]
        if p[5] is not None and q[5] is not None:
            v, f = rings([ring(p, p[1], p[5]), ring(q, q[1], q[5])]); mesh(name+'_fixed', v, f, material, both=True)
            e = gap/span; P, Q = lerp(e), lerp(1-e); hp, hq = p[5]+(q[5]-p[5])*e+gap, p[5]+(q[5]-p[5])*(1-e)+gap
            v, f = rings([ring(P, hp, P[2]), ring(Q, hq, Q[2])]); out.append(mesh(f'{name}_panel{i}', v, f, material, both=True))
        else:
            v, f = rings([ring(p, p[1], p[2]), ring(q, q[1], q[2])]); mesh(name+'_fixed', v, f, material, both=True)
    return out

SW = .88  # every leading edge shares one sweep, every trailing edge another
def wing_le(x): return -2.45+(x-1.95)*SW
def wing_te(x): return 5.75-(x-1.95)*.27
def wsec(x, z, th, hinge=None):
    le, te = wing_le(x), wing_te(x); return (x, le, te, z, th, le+hinge*(te-le) if hinge else None)
def wing(paint):
    s = [wsec(1.25,.10,.047), wsec(2.12,.09,.047), wsec(2.12,.09,.047,.79), wsec(4.75,.02,.045,.76), wsec(4.75,.02,.045,.76), wsec(7.15,-.045,.043,.70), wsec(7.15,-.045,.043)]
    foil('wing', s[0:2], lambda x, a, z: (x, a, z), paint); foil('wing_flap', s[2:4], lambda x, a, z: (x, a, z), paint); foil('wing_aileron', s[4:6], lambda x, a, z: (x, a, z), paint)
    le, te = wing_le(7.15), wing_te(7.15)
    foil('wing_tip', [s[6], (7.86, le+.71*SW, te-.19, -.065, .043, None), (8.0, le+.71*SW+.45, te-.42, -.068, .05, None)], lambda x, a, z: (x, a, z), paint)
def stab(paint):
    foil('stab', [(2.06,5.55,9.30,.0,.045,None), (3.42,5.55+1.36*SW,9.98,-.03,.042,None), (4.95,5.55+2.89*SW,8.72,-.065,.035,None)], lambda x, a, z: (x, a, z), paint)
def fin(paint):
    def place(u, a, t): return (1.60+u*math.sin(CANT)+t*math.cos(CANT), a, .10+u*math.cos(CANT)-t*math.sin(CANT))
    L = lambda u: 3.55+u*.74
    foil('fin', [(0,L(0),7.95,0,.05,None), (.55,L(.55),7.95,0,.05,None)], place, paint)
    foil('fin_rudder', [(.55,L(.55),7.95,0,.05,6.62), (2.95,L(2.95),7.72,0,.045,6.98)], place, paint)
    foil('fin_top', [(2.95,L(2.95),7.72,0,.045,None), (3.55,L(3.55)+.04,7.58,0,.045,None), (3.64,L(3.64)+.30,7.42,0,.05,None)], place, paint)

# ---- intakes
def quad(c, s, r=.09, rake=None):
    pts = []; c = [np.array(p, float) for p in c]
    for i in range(4):
        a, b, d = c[i-1], c[i], c[(i+1) % 4]; u, w = (a-b)/np.linalg.norm(a-b), (d-b)/np.linalg.norm(d-b)
        pts += list(bez([b+u*r, b+u*r*.45, b+w*r*.45, b+w*r], 4, True))
    return [(x, s+(rake(x, z) if rake else 0), z) for x, z in pts]
def inlet(paint, dark, edge):
    F = [(1.15,.135),(2.0,.135),(1.70,-.80),(.86,-.74)]; rake = lambda x, z: (x-1.15)*SW-(z-.135)*.42
    def inset(c, d):
        m = np.mean(c, 0); return [tuple(np.array(p)+(m-np.array(p))/np.linalg.norm(m-np.array(p))*d*1.35) for p in c]
    mid = [(1.1,.15),(2.05,.15),(1.76,-.80),(.86,-.80)]; end = [(1.0,.05),(1.92,.08),(1.45,-.60),(.8,-.6)]
    R = [quad(F, -4.45, .07, rake)]+[quad([tuple(np.array(a)*(1-t)+np.array(b)*t) for a, b in zip(F, mid)], -4.45+t*3.1, .07+.05*t, lambda x, z, t=t: rake(x, z)*(1-t)) for t in (.12,.3,.55,.8,1)]
    R += [quad([tuple(np.array(a)*(1-t)+np.array(b)*t) for a, b in zip(mid, end)], -1.35+t*5.6, .12) for t in (.35,.7,1)]
    v, f = rings(R, caps=(False, True)); mesh('inlet', v, f, paint, both=True)
    lip = [quad(F, -4.45, .07, rake), quad(inset(F, .03), -4.47, .06, rake), quad(inset(F, .055), -4.42, .055, rake), quad(inset(F, .06), -4.2, .055, rake)]
    v, f = rings(lip, caps=(False, False)); mesh('inlet_lip', v, f, edge, both=True)
    D = [quad(inset(F, .06), -4.2, .055, rake), quad(inset(F, .10), -3.3, .08), quad([(1.0,.0),(1.5,.0),(1.4,-.5),(.8,-.5)], -1.9, .1)]
    v, f = rings(D, caps=(False, True)); mesh('inlet_duct', v, f, dark, both=True)

# ---- tail mounts, nozzles, keel
def box(name, rows, material, both=True, n=3):
    """rows: s, x0, x1, z bottom, z top, corner"""
    v, f = rings([quad([(x0, z1), (x1, z1), (x1, z0), (x0, z0)], s, r) for s, x0, x1, z0, z1, r in rows]); return mesh(name, v, f, material, both=both)
def tail(paint, metal, dark):
    box('mount', [(3.3,1.55,1.80,-.10,.13,.03),(4.9,1.44,2.03,-.25,.19,.05),(7.2,1.43,2.05,-.23,.17,.04),(8.45,1.46,2.05,-.14,.11,.03),(9.28,1.93,2.05,-.03,.03,.012)], paint)
    box('actuator', [(5.7,1.86,1.93,.12,.19,.02),(6.5,1.80,2.02,.08,.27,.05),(7.6,1.80,2.02,.08,.27,.05),(8.15,1.87,1.95,.08,.15,.02)], paint)
    box('beam', [(6.6,-.17,.17,-.30,.24,.03),(7.3,-.155,.155,-.27,.235,.03),(8.75,-.125,.125,-.10,.12,.025),(8.92,-.10,.10,-.04,.06,.02)], paint, both=False)
    U = np.linspace(-1, 1, 9)
    def ring(r):  # s, half width, top, bottom, ridge, V of the upper and lower lip
        s, hw, t, b, rg, vt, vb = r
        return [(.79+u*hw, s+vt*(1-abs(u)), t+rg*(1-abs(u))) for u in U]+[(.79+u*hw, s+vb*(1-abs(u))+(.42 if vb else 0), b-rg*.6*(1-abs(u))) for u in U[::-1]]
    def shell(name, rows, m, caps=(False, False)):
        v, f = rings([ring(r) for r in rows], caps=caps); mesh(name, v, f, m, both=True, angle=12)
    L = (8.12,.565,.10,-.19,.05,.28,.10)
    shell('nozzle', [(6.7,.60,.12,-.26,0,0,0),(7.30,.605,.15,-.27,.0,0,0),(7.80,.595,.175,-.255,.075,.10,.0),L], metal)
    shell('nozzle_liner', [L,(8.11,.545,.077,-.168,.045,.27,.09),(7.8,.50,.17,-.19,.02,.05,0),(7.2,.42,.17,-.18,0,0,0)], dark, (False, True))
    # the rear deck ends in a zigzag above the nozzles
    X = np.linspace(-1.50, 1.50, 61)
    def edge(x):
        u = (abs(x)-.79)/.62; return 7.40+.36*(1-abs(abs(u)-.5)*2) if abs(u) <= 1 else 7.40
    def deck(x, t, dz):
        e = edge(x); a = 6.7+(e-6.7)*t; z = body_top(x, min(a, 7.19)); return (x, a, z+.03-max(0, a-7.19)*.03+dz)
    R = [[deck(x, t, 0) for x in X] for t in np.linspace(0, 1, 9)]+[[deck(x, 1, -.045) for x in X], [deck(x, .5, -.06) for x in X]]
    v, f = rings(R, closed=False, caps=(False, False)); mesh('deck', v, f, paint, angle=40)

# ---- canopy and cockpit
CAN = [(-7.15,.03,.505,.515),(-6.8,.22,.53,.71),(-6.3,.37,.565,.955),(-5.7,.47,.60,1.18),(-5.05,.525,.635,1.32),(-4.4,.535,.67,1.355),(-3.7,.49,.72,1.29),(-3.0,.38,.76,1.13),(-2.4,.22,.795,.97),(-2.0,.05,.82,.86)]
def canopy(glass, trim, dark, metal, seat, suit, helmet):
    def arc(s, grow=0, base=0):
        w, z0, z1 = table(CAN, s); w += grow; z1 += grow*.6; z0 += base
        return [(w*math.copysign(abs(math.cos(a))**.86, math.cos(a)), s, z0-.06+(z1-z0+.06)*math.sin(a)**.92) for a in np.linspace(0, math.pi, 29)]
    ss = np.concatenate([np.linspace(-7.15, -6.3, 8), np.linspace(-6.1, -2.0, 20)])
    v, f = rings([arc(s) for s in ss], closed=False, caps=(False, False)); mesh('canopy', v, f, glass, angle=60)
    band = []   # frame along the sill
    for sgn in (1, -1):
        R = []
        for s in np.linspace(-7.12, -2.05, 26):
            w, z0, _ = table(CAN, s); t = body_top(w+.05, s); R.append([(sgn*(w-.02), s, z0+.035), (sgn*(w+.012), s, z0+.035), (sgn*(w+.075), s, t+.006), (sgn*(w+.075), s, t-.06), (sgn*(w-.02), s, z0-.08)])
        v, f = rings(R); mesh('canopy_sill', v, f, trim, angle=50)
    def cube(name, c, d, m, rx=0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], -c[1], c[2]), rotation=(rx, 0, 0)); o = bpy.context.object; o.name = name; o.scale = d
        b = o.modifiers.new('b', 'BEVEL'); b.width = .03; b.segments = 2; o.data.materials.append(m); return o
    def ball(name, c, d, m):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1, location=(c[0], -c[1], c[2])); o = bpy.context.object; o.name = name; o.scale = d; o.data.shade_smooth(); o.data.materials.append(m)
    cube('seat', (0,-4.42,.88), (.46,.16,.62), dark, -.22); cube('headrest', (0,-4.36,1.12), (.30,.14,.22), seat, -.22); cube('dash', (0,-5.55,.80), (.62,.42,.20), dark, .15); cube('hud', (0,-5.42,.98), (.18,.02,.16), metal, -.4)
    ball('torso', (0,-4.68,.80), (.22,.15,.25), suit); ball('arm_r', (.23,-4.80,.76), (.075,.2,.08), suit); ball('arm_l', (-.23,-4.80,.76), (.075,.2,.08), suit)
    ball('helmet', (0,-4.70,1.12), (.135,.155,.145), helmet); ball('visor', (0,-4.755,1.125), (.122,.125,.085), dark)

def details(paint, dark, green, red, white):
    # wingtip lights, belly fairing, air data probes
    for x, m in ((7.99, green), (-7.99, red)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=1, location=(x, -(wing_le(7.86)+.75), -.066)); o = bpy.context.object; o.scale = (.045,.16,.03); o.name = 'nav'; o.data.materials.append(m)
    for side in (1, -1):
        v, f = rings([[(side*(.42+.012*math.cos(a)), s, .12+.012*math.sin(a)) for a in np.linspace(0, 2*math.pi, 7)[:-1]] for s in (-8.75, -8.45)]); mesh('probe', v, f, dark)

def build(paint=None):
    p = paint or mat('paint', (.17,.185,.20), .55, .15); dark = mat('dark', (.012,.013,.015), .7); metal = mat('nozzle_metal', (.27,.262,.245), .5, .3); edge = mat('edge', (.10,.108,.115), .6)
    glass = mat('glass', (.075,.046,.014), .04, .7, Alpha=.82)
    ss = np.unique(np.concatenate([np.linspace(-9.75,-9.2,7), np.linspace(-9.2,-2,30), np.linspace(-2,7.7,30)]))
    v, f = rings([body_ring(s) for s in ss]); mesh('fuselage', v, f, p, angle=30)
    inlet(p, dark, edge); wing(p); stab(p); fin(p); tail(p, metal, dark)
    canopy(glass, mat('trim', (.27,.285,.29), .6), dark, metal, mat('seat', (.10,.10,.08), .8), mat('suit', (.10,.12,.08), .85), mat('helmet', (.42,.43,.41), .45))
    details(p, dark, mat('green', (.05,.9,.3), .3, 0, Emission_Color=(.1,1,.4,1), Emission_Strength=3), mat('red', (.9,.05,.03), .3, 0, Emission_Color=(1,.08,.04,1), Emission_Strength=3), None)

def old():
    for i, p in enumerate(json.load(open('old.json'))):
        me = bpy.data.meshes.new('old'); me.from_pydata(p['v'], [], p['f']); me.shade_smooth(); me.set_sharp_from_angle(angle=.6)
        me.materials.append(mat(f'old{i}', p['color'], p['rough'], p['metal'], **({'Alpha': .6} if p['glass'] else {}))); bpy.context.collection.objects.link(bpy.data.objects.new('old', me))

def stage(samples=40, res=(1200, 675)):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = res
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42,.50,.60,1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 4; l.data.angle = .02; l.rotation_euler = (math.radians(42), math.radians(-28), 0); bpy.context.collection.objects.link(l)
    g = bpy.data.meshes.new('ground'); g.from_pydata([(-200,-200,-14),(200,-200,-14),(200,200,-14),(-200,200,-14)], [], [(0,1,2,3)]); g.materials.append(mat('ground', (.16,.19,.13), 1)); bpy.context.collection.objects.link(bpy.data.objects.new('ground', g))
    sc.view_settings.view_transform = 'AgX'
VIEWS = {'photo': ((-8.5,17,15),(0,.3,0),36), 'chase': ((0,-23,7.5),(0,.5,.2),44), 'top': ((0,0,34),(0,0,0),44), 'side': ((30,0,1.2),(0,0,.6),50), 'rear': ((-8,-17,6.5),(0,-3,.1),44), 'low': ((-10,14,-7),(0,1,-.1),42), 'front': ((11.5,17,5.5),(0,.6,.1),42), 'noz': ((1.6,-15,3.4),(.2,-7.4,.1),46)}
def shoot(names, tag):
    import mathutils; sc = bpy.context.scene
    for n in names:
        p, t, lens = VIEWS[n]; c = bpy.data.cameras.new(n); c.lens = lens; o = bpy.data.objects.new(n, c); bpy.context.collection.objects.link(o); o.location = p
        d = mathutils.Vector(t)-mathutils.Vector(p); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler() if n != 'top' else (0, 0, 0)
        sc.camera = o; sc.render.filepath = f'{sys.path[0] if False else "."}/{tag}-{n}.png'; bpy.ops.render.render(write_still=True)
