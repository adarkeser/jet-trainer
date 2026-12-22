# The two tanks, our own designs. Boar: heavy, with a wedge-shaped turret. Viper: low, with a round turret under armour bricks.
# Same tools and axes as models/craft: x = right, s = metres aft, z = up. The game draws them twice this size.
import kit; from kit import *
round_corners = kit.poly; kit.poly = lambda pts, r=.05, n=1: round_corners(pts, r, 1)   # one cut per corner is enough at this size
def block(name, s0, s1, x0, x1, z0, z1, r=.03, both=False, **k):
    """A box. Only the big ones get cut edges, the game draws dozens of tanks."""
    if min(abs(s1-s0), abs(x1-x0), abs(z1-z0)) > .17: return kit.block(name, s0, s1, x0, x1, z0, z1, r, both=both, **k)
    v, f = rings([[(x0,s,z0), (x1,s,z0), (x1,s,z1), (x0,s,z1)] for s in (s0, s1)]); mesh(name, v, f, both=both, **k)
COL.update({  # plain colours, linear
    'track': (.030,.028,.025), 'link': (.075,.068,.058), 'rubber': (.016,.016,.016), 'gun': (.085,.088,.072), 'canvas': (.17,.145,.085), 'crate': (.10,.105,.06),
    'wood': (.16,.085,.035), 'drum': (.075,.082,.045), 'lamp': (.55,.55,.48), 'hole': (.004,.004,.004)})
PIVOTS = {'boar': {'turret': (0, .25, 1.62)}, 'viper': {'turret': (0, -.10, 1.40)}}

def plan(name, rows, **k):
    """A solid seen from above: rows of (z, [(x, s), ...]) from low to high."""
    v, f = rings([[(x, s, z) for x, s in p] for z, p in rows]); mesh(name, v, f, **k)
def mirror(p): return p+[(-x, s) for x, s in p[::-1] if x > 1e-6]
def grow(p, d, ds=0): return [(x+math.copysign(d, x) if abs(x) > 1e-6 else x, s+ds) for x, s in p]

def running(front, back, wheels, r, z0, x0, x1, sprocket, idler, rollers=()):
    """Tracks and wheels for both sides. front, back: (s, z, radius) of the end wheels. The band is one smooth loop."""
    xm = (x0+x1)/2; T = .085; (fs, fz, fr), (bs, bz, br) = front, back; P = []
    for a in np.linspace(math.radians(80), math.radians(222), 8): P.append((fs+math.cos(a)*fr, fz+math.sin(a)*fr))   # round the front, top to bottom
    for s in np.linspace(wheels[0]-r*.35, wheels[-1]+r*.35, 7): P.append((s, z0))
    for a in np.linspace(math.radians(-42), math.radians(100), 8): P.append((bs+math.cos(a)*br, bz+math.sin(a)*br))
    top = [(s, z) for s, z in zip(np.linspace(bs, fs, 7)[1:-1], np.interp(np.linspace(0, 1, 7)[1:-1], [0,.5,1], [bz+br-.02, max(bz+br, fz+fr)-.07, fz+fr-.02]))]; P += top
    n = len(P); N = []
    for i in range(n):
        a, b = np.array(P[i-1]), np.array(P[(i+1) % n]); d = b-a; d /= np.linalg.norm(d); N.append((-d[1], d[0]))
    mid = np.mean(P, 0); sg = 1 if sum((np.array(p)-mid)@np.array(q) for p, q in zip(P, N)) > 0 else -1
    out = [(p[0]+sg*q[0]*T, p[1]+sg*q[1]*T) for p, q in zip(P, N)]
    v, f = rings([[(x0, *o), (x1, *o), (x1, *p), (x0, *p)] for o, p in zip(out, P)]+[[(x0, *out[0]), (x1, *out[0]), (x1, *P[0]), (x0, *P[0])]], caps=(False, False)); mesh('band', v, f, 'track', both=True, angle=30)
    w = (x1-x0)*.42
    for s in wheels: lathe('wheel', (xm-w, s, z0+r), (xm+w, s, z0+r), [(0, r*.5), (0, r), (2*w, r), (2*w, r*.74), (2*w-.07, r*.66), (2*w-.05, r*.26), (2*w+.03, r*.20)], 12, mats=['rubber','rubber','rubber','skin','skin','gun'], both=True)
    for (s, z, q), m in ((front, idler), (back, sprocket)): lathe('end', (xm-w*.8, s, z), (xm+w*.8, s, z), [(0, q*.9), (1.6*w, q*.9), (1.6*w, q*.62), (1.6*w-.06, q*.55), (1.6*w, q*.2)], 14, mats=['gun', m, m, 'skin'], both=True)
    for s, z in rollers: rod('roller', (xm-w*.6, s, z), (xm+w*.6, s, z), .09, seg=8, m='gun', both=True)

def cable(pts, r=.018, m='gun', **k):
    for a, b in zip(pts, pts[1:]): rod('cable', a, b, r, seg=4, caps=(False, False), m=m, **k)
def gun(L, r, s0, z, evac, sleeve, m='gun'):
    """The barrel, forward from s0. evac: where the fat part starts and ends, as shares of the length."""
    p = [(0, r*1.7), (.35, r*1.6), (.36, r*1.18)]
    for a in sleeve: p += [(L*a-.05, r*1.16), (L*a-.045, r*1.32), (L*a+.045, r*1.32), (L*a+.05, r*1.14)]
    p += [(L*evac[0]-.08, r*1.14), (L*evac[0], r*1.75), (L*evac[1], r*1.75), (L*evac[1]+.08, r*1.06), (L-.20, r), (L-.19, r*1.22), (L, r*1.22), (L, r*.72), (L-.25, r*.68)]; p.sort(key=lambda q: 0)
    lathe('barrel', (0, s0, z), (0, s0-L, z), p, 14, group='turret', mats=['skin']*2+['gun']*(len(p)-5)+['gun','hole'])
def smoke(x, s, z, n=4, tilt=.55):
    """Smoke launchers on both turret sides."""
    for i in range(n):
        a = .35+i*.22; d = (math.sin(a), -math.cos(a), tilt); q = (x+.05*i, s+.13*i, z)
        lathe('smoke', q, tuple(q[j]+d[j]*.30 for j in range(3)), [(0,.052), (.30,.052), (.30,.034), (.1,.03)], 6, group='turret', both=True, mats=['gun','gun','hole'])
def machinegun(x, s, z, group='turret', yaw=0.):
    d = (math.sin(yaw), -math.cos(yaw)); at = lambda t, h=0, w=0: (x+d[0]*t-d[1]*w, s+d[1]*t+d[0]*w, z+h)
    rod('mount', at(0, -.22), at(0, -.02), .035, seg=6, m='gun', group=group); rod('breech', at(-.32), at(.28), .055, seg=6, m='gun', group=group); rod('muzzle', at(.28), at(1.05), .022, seg=6, m='gun', group=group)
    ball('ammo', at(.02, -.03, .15), (.075,.12,.09), 'crate', seg=6, group=group)
def hatch(x, s, z, r, group='turret'):
    lathe('ring', (x,s,z), (x,s,z+.09), [(0,r*1.18), (.09,r*1.1), (.09,r)], 14, m='skin', group=group); lathe('lid', (x,s,z+.07), (x,s,z+.17), [(0,r*.98), (.06,r*.94), (.09,r*.55)], 14, m='skin', group=group)
    for a in np.arange(6)*math.pi/3+.2: block('scope', s+math.sin(a)*r*1.12-.05, s+math.sin(a)*r*1.12+.05, x+math.cos(a)*r*1.12-.05, x+math.cos(a)*r*1.12+.05, z+.05, z+.15, .01, m='lens', group=group)

def boar():
    # hull: a tub between the tracks, and the wide body above them with a long shallow nose
    slab('tub', [(-3.35, [(1.12,.82),(1.12,1.0),(-1.12,1.0),(-1.12,.82)]), (-2.7, [(1.12,.46),(1.12,1.05),(-1.12,1.05),(-1.12,.46)]), (3.3, [(1.12,.46),(1.12,1.05),(-1.12,1.05),(-1.12,.46)]), (3.75, [(1.12,.72),(1.12,1.05),(-1.12,1.05),(-1.12,.72)])], .03)
    top = lambda w, wt, lo, hi: [(w,lo),(w,hi-.10),(wt,hi),(-wt,hi),(-w,hi-.10),(-w,lo)]
    slab('body', [(-3.88, top(1.72,1.62,.93,1.05)), (-3.72, top(1.80,1.70,.93,1.13)), (-2.15, top(1.84,1.70,1.02,1.50)), (-1.75, top(1.84,1.70,1.04,1.56)), (1.5, top(1.84,1.70,1.04,1.56)), (1.62, top(1.84,1.70,1.04,1.68)), (3.62, top(1.84,1.70,1.04,1.68)), (3.80, top(1.80,1.62,1.06,1.58))], .02)
    running((-3.10,.80,.33), (3.22,.80,.33), [-2.42,-1.62,-.82,-.02,.78,1.58,2.38], .345, .055, 1.16, 1.78, 'link', 'skin')
    for i, (a, b) in enumerate(zip(np.linspace(-3.55, 3.35, 8), np.linspace(-3.55, 3.35, 8)[1:])):   # side skirts, thick over the crew
        t = .14 if i < 3 else .045; slab('skirt', [(a+.02, [(1.84,.62+.10*(i in (0,6))),(1.84+t,.62+.10*(i in (0,6))),(1.84+t,1.30),(1.84,1.36)]), (b-.02, [(1.84,.62+.10*(i == 6)),(1.84+t,.62+.10*(i == 6)),(1.84+t,1.30),(1.84,1.36)])], .015, both=True)
    block('flap', -3.93,-3.86, 1.18,1.80, .60,1.02, .01, m='rubber', both=True); block('flap', 3.78,3.83, 1.18,1.80, .55,1.10, .01, m='rubber', both=True)
    # engine deck: two round fans under grilles, louvres behind them, exhausts in the tail plate
    for x in (-.78,.78):
        lathe('fan', (x,2.42,1.675), (x,2.42,1.72), [(0,.52), (.045,.50), (.045,.44), (.01,.43)], 20, mats=['skin','skin','hole'])
        for q in (-.26,0,.26): block('bar', 2.42-.43,2.42+.43, x+q-.022,x+q+.022, 1.695,1.715, .005, m='gun')
    for i in range(6): block('louvre', 3.08+i*.085,3.125+i*.085, -1.35,1.35, 1.675,1.71, .005, m='gun')
    for x in (-.85,.85): block('exhaust', 3.74,3.84, x-.42,x+.42, 1.18,1.44, .02, m='gun'); [block('slot', 3.835,3.85, x-.38,x+.38, 1.21+k*.075,1.245+k*.075, .003, m='hole') for k in range(3)]
    block('box', .55,1.45, 1.35,1.80, 1.56,1.72, .02, both=True); hatch(0, -1.95, 1.50, .25, 'hull')
    for x in (1.28,): lathe('lamp', (x,-3.52,1.24), (x,-3.64,1.24), [(0,.10),(.12,.10),(.12,.08)], 10, both=True, mats=['gun','lamp']); cable([(x-.16,-3.60,1.14),(x-.16,-3.66,1.36),(x+.16,-3.66,1.36),(x+.16,-3.60,1.14)], .012, both=True)
    for i in range(5): block('spare', -3.18+i*.19, -3.03+i*.19, -.62,.62, 1.24+i*.0445,1.31+i*.0445, .01, m='link')   # spare track on the nose
    cable([(1.55,1.75,1.70),(1.60,.4,1.60),(1.58,-1.0,1.60),(1.50,-1.7,1.57)], both=True); block('hook', -3.98,-3.80, .72,.84, .72,.90, .02, m='gun', both=True)
    rod('shovel', (-1.42,1.75,1.72), (-1.42,3.1,1.72), .022, seg=6, m='wood'); block('blade', 3.1,3.36, -1.52,-1.32, 1.70,1.73, .01, m='gun')
    # turret: flat arrow in front, long bustle behind
    base = mirror([(0,-1.52),(.40,-1.62),(1.62,-.62),(1.66,.75),(1.36,1.72),(0,1.72)]); up = mirror([(0,-.98),(.42,-1.02),(1.38,-.38),(1.42,.75),(1.18,1.66),(0,1.66)]); nose = mirror([(0,-1.60),(.42,-1.78),(1.70,-.70),(1.70,.75),(1.38,1.74),(0,1.74)])
    lathe('collar', (0,.25,1.52), (0,.25,1.68), [(0,1.18),(.16,1.18)], 28, group='turret', m='gun')
    plan('turret', [(1.66, base), (1.90, nose), (2.02, nose), (2.40, up), (2.44, grow(up, -.06))], group='turret', angle=25)
    block('mantlet', -1.92,-1.10, -.36,.36, 1.80,2.20, .06, group='turret'); gun(4.75, .078, -1.85, 2.00, (.52,.63), (.22,.38,.80))
    lathe('coax', (.24,-1.90,2.08), (.24,-1.99,2.08), [(0,.035),(.09,.035),(.09,.02)], 8, group='turret', mats=['gun','hole'])
    hatch(.62, .35, 2.43, .30); hatch(-.62, .42, 2.43, .27); machinegun(-.62, .02, 2.80, yaw=-.25)
    block('sight', -.62,-.22, .50,.86, 2.42,2.66, .03, group='turret'); block('eye', -.635,-.60, .55,.81, 2.47,2.61, .01, m='lens', group='turret')
    lathe('periscope', (.05,.62,2.42), (.05,.62,2.90), [(0,.19),(.16,.18),(.17,.15),(.42,.16),(.48,.11)], 14, group='turret'); block('eye', .455,.48, -.04,.14, 2.64,2.80, .01, m='lens', group='turret')
    smoke(1.40, -.05, 2.16); rod('aerial', (-1.05,1.45,2.42), (-1.12,1.62,4.1), .020,.010, 5, m='gun', group='turret'); rod('aerial', (1.05,1.45,2.42), (1.10,1.60,3.7), .020,.010, 5, m='gun', group='turret'); rod('wind', (0,1.50,2.42), (0,1.50,2.85), .018, seg=5, m='gun', group='turret')
    # basket with the crew's things
    for z in (1.80,2.08,2.32): cable([(1.24,1.72,z),(1.16,2.30,z),(-1.16,2.30,z),(-1.24,1.72,z)], .018, group='turret')
    for x in (-1.16,-.58,0,.58,1.16): rod('post', (x,2.30,1.80), (x,2.30,2.32), .016, seg=5, m='gun', group='turret')
    block('floor', 1.72,2.30, -1.16,1.16, 1.78,1.81, .01, m='gun', group='turret'); ball('bag', (.62,2.02,2.02), (.44,.24,.20), 'canvas', 10, group='turret'); ball('bag', (-.10,2.02,2.00), (.30,.22,.19), 'crate', 10, group='turret'); block('crate', 1.80,2.24, -1.02,-.46, 1.81,2.16, .02, m='crate', group='turret'); rod('roll', (-1.0,2.05,2.30), (.95,2.05,2.34), .12, seg=10, m='canvas', group='turret')

def viper():
    slab('tub', [(-3.05, [(1.05,.80),(1.05,.95),(-1.05,.95),(-1.05,.80)]), (-2.35, [(1.05,.44),(1.05,1.0),(-1.05,1.0),(-1.05,.44)]), (2.9, [(1.05,.44),(1.05,1.0),(-1.05,1.0),(-1.05,.44)]), (3.30, [(1.05,.66),(1.05,1.0),(-1.05,1.0),(-1.05,.66)])], .03)
    top = lambda w, wt, lo, hi: [(w,lo),(w,hi-.08),(wt,hi),(-wt,hi),(-w,hi-.08),(-w,lo)]
    slab('body', [(-3.42, top(1.10,1.05,.86,.94)), (-3.38, top(1.12,1.06,.86,.98)), (-1.75, top(1.14,1.08,.92,1.36)), (1.2, top(1.14,1.08,.92,1.38)), (3.15, top(1.14,1.08,.92,1.34)), (3.36, top(1.10,1.04,.92,1.22))], .02)
    # shelves over the tracks, turned down at the front, with boxes on them
    slab('shelf', [(-3.52, [(1.10,.70),(1.76,.70),(1.76,.76),(1.10,.76)]), (-3.36, [(1.10,1.0),(1.78,1.0),(1.78,1.06),(1.10,1.06)]), (-3.05, [(1.10,1.13),(1.78,1.13),(1.78,1.18),(1.10,1.18)]), (3.20, [(1.10,1.13),(1.78,1.13),(1.78,1.18),(1.10,1.18)]), (3.42, [(1.10,1.02),(1.76,1.02),(1.76,1.07),(1.10,1.07)])], .01, both=True)
    for a, b, h in ((-1.55,-.55,.22), (-.50,.50,.24), (.55,1.45,.22), (1.50,2.75,.20)): block('bin', a, b, 1.20,1.74, 1.18,1.18+h, .03, both=True)
    running((-2.86,.76,.31), (2.86,.74,.33), [-2.12,-1.26,-.40,.46,1.32,2.16], .385, .055, 1.12, 1.68, 'link', 'skin', rollers=((-1.3,1.0),(.1,1.0),(1.5,1.0)))
    for i in range(7):
        a = -2.95+i*.86; slab('skirt', [(a, [(1.76,.66),(1.80,.66),(1.80,1.15),(1.76,1.15)]), (a+.83, [(1.76,.66),(1.80,.66),(1.80,1.15),(1.76,1.15)])], .01, both=True, m='rubber' if i > 3 else 'skin')
        if i < 4: [block('brick', a+.04+j*.40,a+.40+j*.40, 1.80,1.90, .74,1.12, .02, both=True) for j in (0,1)]
    # bricks on the nose plate, a splash board, the driver's hatch
    for r_, s in enumerate((-3.12,-2.72,-2.32)):
        for x in (-.84,-.42,0,.42,.84): z = .98+(s+3.38)*.233; slab('brick', [(s-.17, [(x-.19,z-.06),(x+.19,z-.06),(x+.19,z+.05),(x-.19,z+.05)]), (s+.17, [(x-.19,z+.02),(x+.19,z+.02),(x+.19,z+.13),(x-.19,z+.13)])], .015)
    hatch(0, -1.62, 1.34, .24, 'hull'); lathe('lamp', (.98,-2.98,1.18), (.98,-3.10,1.18), [(0,.10),(.12,.10),(.12,.08)], 10, both=True, mats=['gun','lamp'])
    for i in range(7): block('louvre', 2.05+i*.10,2.105+i*.10, -.95,.95, 1.345,1.39, .005, m='gun')
    lathe('fan', (0,1.62,1.37), (0,1.62,1.41), [(0,.34),(.04,.32),(.04,.27),(.01,.26)], 16, mats=['skin','skin','hole']); block('exhaust', 1.62,2.05, 1.76,1.86, 1.20,1.36, .02, m='gun'); block('slot', 1.66,2.01, 1.855,1.865, 1.23,1.33, .003, m='hole')
    for x in (-.56,.56):   # fuel drums on the tail
        lathe('drum', (x-.46,3.60,1.28), (x+.46,3.60,1.28), [(0,.10),(.02,.27),(.05,.29),(.30,.29),(.32,.305),(.36,.305),(.38,.29),(.62,.29),(.87,.29),(.90,.27),(.92,.10)], 14, m='drum'); block('strap', 3.32,3.46, x-.05,x+.05, 1.0,1.30, .01, m='gun')
    rod('log', (-1.02,3.44,.86), (1.02,3.44,.86), .115, seg=9, m='wood'); cable([(1.15,3.1,1.40),(.98,2.0,1.40),(1.02,.9,1.40)], both=True)
    # turret: a low bowl
    lathe('collar', (0,-.10,1.32), (0,-.10,1.44), [(0,1.12),(.12,1.12)], 28, group='turret', m='gun'); A = np.arange(28)*2*math.pi/28
    def bowl(r, z, back=0): return (z, [(math.cos(a)*r*1.02, -.10+math.sin(a)*r*(1.0 if math.sin(a) < 0 else 1.05)+back) for a in A])
    plan('bowl', [bowl(1.16,1.40), bowl(1.33,1.52), bowl(1.36,1.66), bowl(1.24,1.86), bowl(.98,2.02), bowl(.62,2.10), bowl(.20,2.12)], group='turret', angle=40)
    for k in range(-5, 6):   # two rows of bricks, in a V round the front
        if k == 0: continue
        a = k*.235; c, q = math.cos(a), math.sin(a)
        for rr, zz, h, d in ((1.47,1.50,.27,.20), (1.29,1.78,.20,.20)):
            p = lambda u, w: (q*(rr+w)+c*u, -.10-(c*(rr+w)-q*u)); w = .145*rr/1.35
            v, f = rings([[(*p(-w,-d),zz), (*p(w,-d),zz), (*p(w,.02),zz), (*p(-w,.02),zz)], [(*p(-w,-d),zz+h), (*p(w,-d),zz+h), (*p(w,-.09),zz+h), (*p(-w,-.09),zz+h)]]); mesh('brick', v, f, group='turret')
    block('mantlet', -1.62,-1.05, -.24,.24, 1.55,1.88, .06, group='turret'); gun(5.05, .075, -1.55, 1.71, (.50,.62), (.20,.36,.80))
    hatch(.52, .12, 2.06, .28); hatch(-.50, .10, 2.06, .25); machinegun(.52, -.28, 2.48, yaw=.12); block('search', -1.30,-1.04, .36,.68, 1.86,2.12, .03, m='gun', group='turret'); block('eye', -1.315,-1.29, .40,.64, 1.90,2.08, .01, m='lens', group='turret')
    block('sight', -.95,-.55, -.66,-.34, 2.0,2.22, .03, group='turret'); block('eye', -.965,-.94, -.62,-.38, 2.05,2.18, .01, m='lens', group='turret')
    smoke(1.20, -.02, 1.74, 5, .4); rod('snorkel', (-1.05,1.18,1.78), (1.05,1.18,1.78), .13, seg=12, m='gun', group='turret'); block('bin', .98,1.42, -.72,.72, 1.44,1.68, .03, group='turret')
    block('bin', .25,.95, 1.16,1.52, 1.52,1.86, .03, group='turret', both=True); rod('aerial', (-.70,.88,1.98), (-.76,1.05,3.8), .020,.010, 5, m='gun', group='turret'); rod('wind', (.2,.95,2.0), (.2,.95,2.48), .018, seg=5, m='gun', group='turret'); rod('roll', (-.6,1.45,1.76), (.7,1.45,1.76), .10, seg=9, m='canvas', group='turret')
