# Potoo: the stealth scout. Flat panels like a cut stone, a fan buried in the tail, and bay doors that fold out to carry missiles.
# A potoo sits so still in its bark brown feathers that people take it for a broken branch. The paint does the same.
from bits import *
import paint as P
FLOOR = -1.62
ROTOR, FAN = (0,.10,1.50), (0,5.42,.55)
ROWS = [(-4.35,-.44,.02,-.42,.01,-.46,.01),(-3.95,-.41,.25,-.27,.11,-.53,.12),(-3.02,-.32,.62,.04,.27,-.63,.36),(-2.12,-.25,.81,.53,.285,-.68,.48),(-1.05,-.18,.93,.96,.27,-.70,.52),(-.25,-.14,.97,1.05,.31,-.68,.52),(1.00,-.08,.95,1.02,.34,-.58,.46),(2.25,.03,.70,.80,.24,-.34,.32),(3.60,.17,.43,.68,.135,-.04,.18),(4.75,.28,.25,.64,.085,.10,.10),(5.0,.30,.22,.63,.08,.13,.09)]
main = facets(ROWS, .022); mast = facets([(-.95,.9,.20,1.00,.10,.7,.2),(-.42,.9,.36,1.36,.15,.7,.3),(.55,.9,.38,1.36,.15,.7,.3),(1.75,.8,.20,.92,.08,.6,.2)], .022)
RING = [(4.62,.26),(4.98,-.12),(5.56,-.22),(6.06,.08),(6.30,.62),(6.12,1.10),(5.62,1.30),(5.02,1.14),(4.70,.78)]; ring_ = outline(RING, .10)
def shroud(x, s, z): return smax(ring_(s, z), x-.215+.42*np.clip(.16+ring_(s, z), 0, .3), .03)
def duct(x, s, z): return np.sqrt((s-FAN[1])**2+(z-FAN[2])**2)-.605-.10*np.clip((x-.10)/.12, 0, 1)**2
CHEEK = [(-.02,.20),(.52,.24),(.86,.74),(.36,.74)]; cheek = slot(CHEEK, .02, .30, 3); bay = slot([(-.42,-.50),(1.12,-.44),(1.12,-.20),(-.42,-.25)], .02, .42, 3); vent = slot([(2.15,.13),(3.78,.265),(3.86,.385),(2.35,.285)], .02, .22, 3)
body = carve(.012, join(.05, main, mast), cheek, bay, vent); tailbody = carve(.02, join(.04, shroud, main), duct)
wt = line([(r[0], r[4]) for r in ROWS])
def pane(pts): g = outline(pts, .05); return lambda x, s, z: np.maximum(np.maximum(g(s, z), .024-np.abs(x-wt(s)-.004)), np.maximum(.06-z, z-.985+.16*np.clip(s+1.0, -1, 0)*0))
HOLES = [pane([(-2.98,-.10),(-2.40,.05),(-1.93,1.5),(-2.98,1.5)]), pane([(-2.30,.06),(-1.36,.12),(-.92,1.5),(-1.84,1.5)]), pane([(-1.26,.13),(-.26,.20),(-.60,1.5),(-.83,1.5)])]
def build():
    W = [('score', lambda x, s, z: x-wt(s)-.004, 0)]+[('glass', g, -.004) for g in HOLES]+[('rubber', lambda x, s, z, g=g: g(x, s, z)-.014, .002) for g in HOLES]
    front = lambda x, s, z: np.maximum(body(x, s, z), s-4.40)
    skin(front, (0,-4.5,-.85), (1.15,4.55,1.5), .0165, 24000, W+[('dark', lambda x, s, z: cheek(x, s, z)-.003, 0), ('cabin', lambda x, s, z: bay(x, s, z)-.003, 0), ('burnt', lambda x, s, z: vent(x, s, z)-.003, 0)])
    skin(lambda x, s, z: np.maximum(tailbody(x, s, z), 4.40-s), (0,4.3,-.4), (.4,6.5,1.45), .0135, 13000, [('dark', lambda x, s, z: duct(x, s, z)-.004+np.clip(x-.14, 0, 1)*2, 0)], name='shroud')
    def out(h):      # the lining is 3 cm inside the skin: look the windows up on the skin itself
        def at(x, s, z): P = np.stack([x, s, z], -1).astype(float); q = P.reshape(-1, 3); N = grad(main, q, .004); q = q+N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)*.03; return h(np.abs(q[:, 0]), q[:, 1], q[:, 2]).reshape(x.shape)
        return at
    liner(main, (0,-4.2,-.8), (1.1,.4,1.2), .03, [out(h) for h in HOLES], lambda x, s, z: np.maximum(s+.12, -3.3-s), score=[out(lambda x, s, z: x-wt(s)-.004)])
    # cabin: one behind the other
    pilot((0,-1.92,.17), -.55); pilot((0,-.72,.50), -.28); shelf('floor', main, -.58, -3.0, -1.3); shelf('floor', main, -.31, -1.45, -.15)
    dash(-2.62, -.36, .36, 2, .30); dash(-1.38, -.02, .34, 2, .30, hood=.06); stick(.0, -2.36, -.55, .34); stick(0, -1.16, -.27, .34)
    for q in (-1, 1): prism('console', [(q*.36,-2.6,-.18),(q*.36,-1.6,-.10),(q*.36,-1.6,-.5),(q*.36,-2.6,-.5)], (.14,0,0), 'black', bevel=.012); prism('console', [(q*.38,-1.35,.10),(q*.38,-.4,.18),(q*.38,-.4,-.3),(q*.38,-1.35,-.3)], (.14,0,0), 'black', bevel=.012)
    # slats in the intakes and hot vents
    for i in range(6): t = (i+.5)/6; a, b = np.array((.02+.50*t+.0,.22+.02*t)), np.array((.36+.50*t,.74)); beam('slat', (.70,a[0]+.02,a[1]), (.40,b[0],b[1]), .012, .11, 'skin', (0,1,.3), .002, both=True)
    for i in range(16): t = (i+.5)/16; s = 2.28+1.46*t; z = .135+.135*t; w = float(np.interp(s, [r[0] for r in ROWS], [r[2] for r in ROWS])); beam('slat', (w-.05,s,z+.02), (w-.09,s+.06,z+.14), .010, .07, 'burnt', (0,1,.3), .0, both=True)
    # bay: ribs, pipes, and the door folded out as a small wing with a toothed edge
    for i in range(7): s = -.34+i*.235; prism('rib', [(.44,s,-.50),(.52,s,-.50),(.86,s,-.215),(.80,s,-.205),(.44,s,-.23)], (0,.022,0), 'metal', bevel=0, both=True)
    for z, r in ((-.30,.014), (-.36,.010), (-.43,.012)): rod('pipe', (.46,-.40,z), (.46,1.10,z), r, kind='copper' if r == .010 else 'steel', seg=8, both=True)
    D = [(.94,-.42),(.94,1.12),(1.62,1.04),(1.78,.84),(1.66,.64),(1.80,.42),(1.68,.20),(1.82,-.02),(1.70,-.22),(1.52,-.36)]; h = lambda x: -.215-.045*(x-.94)
    prism('door', [(x,s,h(x)) for x, s in D], (0,0,.045), 'skin', bevel=.010, both=True); 
    for s in (-.24, .18, .60, .98): beam('doorrib', (.96,s,h(.96)-.034), (1.62,s,h(1.62)-.034), .035, .030, 'metal', both=True, bevel=.004)
    for s in (-.30, 1.02): rod('ram', (.60,s,-.46), (1.30,s,h(1.30)-.05), .017, kind='bare', both=True); rod('ramcase', (.60,s,-.46), (.95,s,-.345), .027, kind='steel', both=True)
    for x in (1.13, 1.45): block('rail', -.30, .86, x-.030, x+.030, h(x)-.115, h(x)-.045, 'steel', .008, both=True); missile(x, -.52, h(x)-.185, 1.42)
    # rotor: five blades under a flat cover
    pivot('rotor', ROTOR); z = ROTOR[2]; s = ROTOR[1]; lathe('collar', (0,s,1.33), (0,s,9), [(0,.20),(.05,.20),(.06,.16),(.12,.15)], 'dark', 32); n = 10
    def deck(r, z, o=0.): return [(r*(1 if i % 2 == 0 else .90)*math.cos(2*math.pi*(i+o)/n), s+r*(1 if i % 2 == 0 else .90)*math.sin(2*math.pi*(i+o)/n), z) for i in range(n)]
    loft('cover', [deck(.20, z-.085), deck(.50, z-.045), deck(.54, z+.0), deck(.44, z+.06), deck(.18, z+.12)], 'dark', group='rotor', angle=12)
    prism('capseal', [(x,q,z+.124) for x, q, _ in deck(.13, 0)], (0,0,.012), 'steel', bevel=.004, group='rotor'); bolts((0,s,z+.128), (0,0,1), .095, 5, .011, .012, 'metal', group='rotor')
    for y in (-1, 1): prism('cuffside', [(.34,s,z+.045),(1.02,s+y*.0,z+.030),(1.02,s+y*.075,z+.004),(.42,s+y*.12,z+.0),(.34,s+y*.10,z-.0)], (0,0,.012), 'dark', bevel=.0, group='rotor', turn=(5, ROTOR, (0,0,1)))
    loft('cuff', [[(r, s+w*math.cos(a), z+h*math.sin(a)) for a in np.linspace(0, 2*math.pi, 7)[:-1]] for r, w, h in ((.36,.13,.050),(.60,.12,.050),(1.00,.080,.034))], 'steel', group='rotor', turn=(5, ROTOR, (0,0,1)), angle=20)
    blade(4.75, .30, .84, 5, (0,s,z), 'rotor', 9, .022, 'crescent', cuff=.10)
    # fan in the tail
    pivot('tail', FAN, (1,0,0)); _, s, z = FAN; lathe('fanhub', (.10,s,z), (-9,s,z), [(0,.03),(.012,.09),(.04,.135),(.20,.135),(.225,.10)], 'dark', 28, group='tail', kinds=['metal','dark','dark','dark'])
    def fan(u, a, t): tw = math.radians(52-30*u/.6); return (a*math.sin(tw)+t*math.cos(tw), s+a*math.cos(tw)-t*math.sin(tw), z+u)
    foil('propblade', [(.12,-.045,.05,0,.22),(.30,-.062,.068,0,.12),(.50,-.070,.076,0,.09),(.592,-.070,.080,0,.08)], fan, 'blade', group='tail', turn=(9, FAN, (1,0,0)), soft=5, tip=False)
    for a in (.4, 2.5, 4.6): c, q = math.cos(a), math.sin(a); beam('stator', (-.13,s+c*.10,z+q*.10), (-.13,s+c*.63,z+q*.63), .05, .07, 'steel', (1,0,0))
    lathe('gearbox', (-.08,s,z), (-9,s,z), [(0,.12),(.08,.125),(.12,.10),(.14,.04)], 'steel', 24); rod('shaft', (-.13,4.75,.42), (-.13,s-.05,z-.02), .030, kind='steel')
    # fin and the plane on top of it
    foil('fin', [(1.12,5.22,6.22,0,.13),(1.62,5.62,6.40,0,.11),(2.06,5.98,6.56,0,.09)], lambda u, a, t: (t, a, u)); T = [(0,5.72),(.55,5.98),(1.30,6.40),(1.42,6.62),(1.20,6.72),(.50,6.70),(0,6.92)]
    prism('plane', [(x,s_,2.07) for x, s_ in T]+[(-x,s_,2.07) for x, s_ in T[::-1][1:-1]], (0,0,.055), 'skin', bevel=.022, seg=1); prism('bullet', [(0,5.55,2.07),(.07,5.75,2.07),(.07,6.8,2.07),(0,7.02,2.07),(-.07,6.8,2.07),(-.07,5.75,2.07)], (0,0,.13), 'skin', bevel=.03, seg=1)
    # nose: cut sensor head and a thin gun
    q = lambda r, z_, s_=-3.66: [(r*math.cos(a), s_+r*math.sin(a), z_) for a in np.arange(8)*math.pi/4+math.pi/8]
    loft('sensor', [q(.17,-.50), q(.19,-.60), q(.205,-.70), q(.165,-.83), q(.09,-.89)], 'dark', angle=12); prism('window', [(-.055,-3.852,-.62),(.055,-3.852,-.62),(.055,-3.858,-.73),(-.055,-3.858,-.73)], (0,.012,0), 'lens', bevel=0)
    for e in (-1, 1): prism('window', [(e*.085,-3.845,-.62),(e*.160,-3.770,-.62),(e*.162,-3.775,-.72),(e*.088,-3.850,-.72)], (e*.008,-.008,0), 'lens', bevel=0)
    loft('gunmount', [q(.20,-.62,-2.28), q(.23,-.70,-2.28), q(.20,-.82,-2.28), q(.10,-.90,-2.28)], 'skin', angle=12); prism('gunshield', [(0,-2.46,-.70),(0,-2.80,-.76),(0,-2.80,-.85),(0,-2.40,-.89)], (.16,0,0), 'skin', bevel=.02, seg=1)
    for i in range(3): a = i*2*math.pi/3+math.pi/2; lathe('barrel', (.026*math.cos(a),-2.77,-.805+.026*math.sin(a)), (.026*math.cos(a),-9,-.805+.026*math.sin(a)), [(0,.013),(.58,.012),(.582,.016),(.64,.016),(.64,.007),(.58,.006)], 'gun', 10)
    for t in (.18, .44): lathe('clamp', (0,-2.77-t,-.805), (0,-9,-.805), [(0,.040),(.003,.050),(.022,.050),(.025,.040)], 'steel', 16)
    for e in (-1, 1): tube('pitot', [(e*.20,-3.80,-.36),(e*.24,-3.98,-.355),(e*.24,-4.22,-.355)], [.013,.011,.006], 'metal', 8, soft=2)
    for a, zz in ((1.55,.93), (2.75,.75)): prism('blade_ant', [(0,a,zz-.03),(0,a+.24,zz-.06),(0,a+.24,zz+.10),(0,a+.12,zz+.12)], (.016,0,0), 'dark', bevel=.003)
    navlight((.945,.35,-.11), 'green', (.02,.05,.012)); navlight((-.945,.35,-.11), 'red', (.02,.05,.012)); navlight((0,7.02,2.07), 'white', (.02,.03,.02)); navlight((0,1.62,.93), 'red', (.035,.06,.035)); lamp((.14,-3.02,-.655), .05, (0,-1,-.4), both=True)
    # wheels, on legs that fold away
    G = dict(group='gear'); rod('leg', (.60,1.38,-.40), (.98,1.52,-1.08), .052, .046, 'skin', 18, both=True, **G); rod('strut', (.96,1.51,-1.04), (1.02,1.55,-1.27), .029, kind='bare', seg=14, both=True, **G); beam('arm', (1.0,1.50,-1.20), (1.0,1.68,-1.38), .055, .08, 'steel', both=True, **G); rod('axle', (.97,1.68,-1.38), (1.20,1.68,-1.38), .026, kind='bare', both=True, **G); wheel((1.125,1.68,-1.38), .24, .14, both=True); beam('drag', (.60,.80,-.50), (.93,1.48,-.98), .04, .05, 'steel', both=True, **G); tube('brake', [(.95,1.46,-1.05),(.97,1.56,-1.15),(1.0,1.66,-1.32)], .008, 'hose', 6, soft=3, both=True, **G)
    prism('geardoor', [(.50,1.24,-.50),(.72,1.20,-.86),(.74,1.72,-.80),(.50,1.76,-.44)], (.016,0,.008), 'skin', bevel=.004, both=True, **G)
    rod('noseleg', (0,-1.55,-.62), (0,-1.62,-1.08), .048, .044, 'skin', 18, **G); rod('nosestrut', (0,-1.62,-1.08), (0,-1.63,-1.32), .027, kind='bare', seg=14, **G); beam('nosefork', (0,-1.63,-1.26), (0,-1.54,-1.44), .065, .055, 'steel', **G); rod('noseaxle', (-.12,-1.54,-1.44), (.12,-1.54,-1.44), .021, kind='bare', **G); wheel((.08,-1.54,-1.44), .18, .08, both=True); beam('nosedrag', (0,-1.05,-.66), (0,-1.58,-1.02), .045, .04, 'steel', **G)
    prism('geardoor', [(.12,-1.80,-.68),(.24,-1.78,-.98),(.24,-1.12,-.98),(.12,-1.10,-.68)], (.014,0,.005), 'skin', bevel=.004, both=True, **G)
def zig(a0, a1, b0, b1, n=3, d=.05):
    """An outline with saw-toothed ends."""
    B = np.linspace(b0, b1, 2*n+1); return [(a0-(d if i % 2 else 0), b) for i, b in enumerate(B)]+[(a1+(d if i % 2 else 0), b) for i, b in enumerate(B)][::-1]
C = P.rgb; BARK, DARK, LICHEN, BUFF, BLACK, WHITE, PALE = C('#4a4136'), C('#2b2621'), C('#7d7567'), C('#9a7d55'), C('#12100e'), C('#d8d2c2'), C('#b3a58a')
LOOKS = {'dark': ('#24211d',.60,.15), 'metal': ('#74736c',.42,.8), 'blade': ('#25221f',.60,0), 'olive': ('#4a4535',.55,0)}
GLASS = ((.075,.045,.012), .42)
def draw(q):
    p = q.p; k = np.flatnonzero(q.is_skin); P3 = p[k]; x, s, z = np.abs(P3[:, 0]), P3[:, 1], P3[:, 2]; nz = q.n[k, 2]; soft = lambda d, w=.003: np.clip(-d/w+.5, 0, 1)
    warp = P.fbm(P3, .5, 51, 3)-.5; v = np.where(np.abs(nz) > .8, P3[:, 0], z*1.15+np.sign(P3[:, 0])*.31); r, c, t, dv = scales(s+warp*.12, v+warp*.06, .170, .150)
    h = lambda a: np.modf(np.abs(np.sin(r*12.9898+c*78.233+a)*43758.5453))[0]                                              # each feather has its own luck
    W3 = P3+warp[:, None]*np.float32([.05,.30,.05]); big = P.fbm(W3, (.42,1.25,.36), 61, 5); two = P.fbm(W3, (.30,.95,.26), 75, 5); bark = P.fbm(P3, (.022,.42,.022), 66, 3); crisp = lambda d: np.clip(d/.010+.5, 0, 1)
    col = P.mix(np.broadcast_to(BARK, (len(k), 3)), DARK, crisp(big-.515)); col = P.mix(col, LICHEN, crisp(.425-two)*.80); col = P.mix(col, BLACK, crisp(bark-.615)*.70*crisp(two-.40)); col = P.mix(col, LICHEN, crisp(.335-bark)*.45)      # bark: patches with long cracks
    arrow = soft(np.abs(dv)-.34*np.clip(.62-t, 0, .5)/.5, .10)*(t > .10)*(t < .62)*(h(3.) > .66); col = P.mix(col, BLACK, arrow*.88); col = P.mix(col, BUFF, soft(np.hypot(dv*.8, (t-.07)*3.2)-.20, .08)*(h(3.) > .80)*.55)       # dark arrows with a pale tip
    row = np.abs(z-(.47+.035*np.sin(s*1.7)))  ; col = P.mix(col, PALE, crisp(.34-np.hypot(dv*.80, (t-.28)*1.9)+(bark-.5)*1.1+(two-.5)*.5)*(row < .095)*(s > -.2)*(s < 4.1)*(h(6.) > .30)*.72)                                         # the pale row over the wing
    under = step(-.30, -.60, nz); bars = np.sin(s*36+warp*11); col = P.mix(col, P.mix(LICHEN*.62, DARK, np.clip(bars/.25+.5, 0, 1)), under*.85)                                                                  # barred underneath
    facet = .92+.16*np.clip(nz, -.2, 1)+.05*np.sin(np.round(s*1.1)*2.1); q.col[k] = col*facet[:, None]; q.rough[k] = .58+.08*crisp(.425-two); q.metal[k] = .10
    chine = np.interp(s, [r_[0] for r_ in ROWS], [r_[1] for r_ in ROWS]); e = k[(np.abs(z-chine) < .032) & (s < 4.4) & (x < 1.0) & (x > .1)]; q.ink(e, C('#3a3732'), np.full(len(e), .9, np.float32), .45, .25)
    for lo, hi, cond in ((6.38, 6.60, z > 2.0),): i = k[cond & (x > 1.02)]; q.ink(i, WHITE, soft(np.abs(np.abs(p[i, 0])-1.16)-.085), .5, 0.)       # white corners, white spots on the doors
    i = k[(s < 1.3) & (s > -.5) & (x > 1.0) & (z < -.15)]; q.ink(i, WHITE, soft(np.hypot(p[i, 1]-.32, (np.abs(p[i, 0])-1.52)*1.0)-.095), .5, 0.)
    b = q.of('blade'); rr = np.abs(p[b, 0]); rot = q.group[b] == 'rotor'; q.ink(b, WHITE*.9, rot*soft(np.abs(rr-4.02)-.13)); q.ink(b, C('#b98a2d'), rot*soft(np.abs(rr-4.36)-.05))
    # panels with toothed ends, as on real stealth aircraft
    main_ = lambda p: (np.abs(p[:, 0]) < .99) & (p[:, 1] < 4.7) & (p[:, 2] < 1.1)
    q.hatch('S', [(-3.75,-.30),(-3.25,-.27),(-3.12,-.10),(-3.62,-.16)], .01, 1.0); q.hatch('S', zig(1.18,2.02,.10,.62,2,.07), .005, .96, .05, latch=3); q.hatch('S', zig(2.42,3.25,.42,.60,1,.06), .005, 1.05, .05); q.hatch('S', zig(3.52,4.15,.40,.56,1,.05), .005, .97, .05); q.hatch('S', zig(4.35,4.62,.34,.52,1,.05), .005, 1.04, .05)
    q.hatch('S', zig(-2.72,-2.02,-.58,-.32,1,.06), .005, 1.05, .05, latch=2); q.hatch('S', zig(-1.72,-.72,-.62,-.28,2,.06), .005, .96, .05, latch=3); q.hatch('S', zig(1.32,2.10,-.40,-.12,1,.06), .005, 1.04, .05, latch=2); q.hatch('S', [(-2.44,-.02),(-1.30,.04),(-.86,1.02),(-1.98,.60)], .03, 1, 0, w=.009); q.hatch('S', [(-1.30,.05),(-.16,.12),(-.56,1.05),(-.90,1.0)], .03, 1, 0, w=.009)
    q.hatch('T', zig(1.20,2.0,-.17,.17,2,.06), .005, .96, .05); q.hatch('T', zig(2.4,3.3,-.10,.10,1,.05), .005, 1.04, .05); q.hatch('B', zig(-1.0,-.1,-.34,.34,3,.06), .005, .96, .05, latch=3); q.hatch('B', zig(.10,1.05,-.32,.32,3,.06), .005, 1.03, .05, latch=2); q.hatch('B', zig(2.0,3.1,-.12,.12,1,.05), .005, 1.03, .05)
    for st in (-3.55, 2.20, 3.40, 4.40): q.cut((0,1,.25), st, .006, .002, .05, main_)
    q.hatch('S', [(4.72,.02),(5.02,-.10),(5.5,-.17),(5.95,.09)], .02, 1, .05, w=.004); q.seam('S', [(6.02,1.16),(6.38,2.02)], .012, .004); q.seam('S', [(5.45,1.32),(5.80,1.72),(6.0,2.0)], .005, .002, .05)
    th = np.arange(41)*2*math.pi/40; q.seam('S', [(FAN[1]+.755*math.cos(a), FAN[2]+.755*math.sin(a)) for a in th], .006, .002, .065)
    for y in (-1, 1): q.seam('T', [(6.42,y*.10),(6.42,y*1.24)], .010, .003); q.seam('T', [(-.36,y*1.02),(1.06,y*1.02)], .006, .002, .05); q.seam('B', [(-.36,y*1.02),(1.06,y*1.02)], .006, .002, .05)
    G_ = C('#b9ae97'); q.text('S', 'POTOO', 2.86, .515, .068, G_, .75); q.text('S', '17', 5.62, 1.02, .17, G_, .85); q.text('S', 'NO STEP', 1.60, .70, .032, G_, .6); q.text('S', 'RESCUE', -.98, -.06, .036, C('#c9a23a'), .8); q.text('S', 'DANGER  FAN', 5.05, .02, .036, C('#c9a23a'), .85, turn=0); q.text('S', 'KEEP CLEAR', 2.95, .345, .030, G_, .6); q.text('T', 'NO STEP', .30, 1.22, .05, G_, .6, 90); q.text('T', 'NO STEP', .30, -1.22, .05, G_, .6, 90)
    q.heat((.62,2.5,.2), (.34,4.3,.36), .13, .6); q.dents((.6,.6,.5), .0012); q.finish(dusty=.07, grime=.5, chips=.35, wear='#8d867a')
VIEWS = {'hero': ((-8.6, -9.8, 2.7), (.1, .9, .15), 56), 'tail': ((4.6, 9.4, 1.9), (0, 4.9, .6), 60), 'left': ((-26, 1.3, .5), (0, 1.3, .25), 72), 'side': ((26, 1.3, .5), (0, 1.3, .25), 72)}
AIR = dict(sun=(9, 230), land=dict(low=(.020,.028,.014), high=(.050,.052,.026), haze=(.50,.46,.50), far=1500., rough=46.))
