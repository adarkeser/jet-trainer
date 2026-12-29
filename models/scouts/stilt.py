# Stilt: the bare scout. A glass bubble on long legs, a lattice tail and an engine you can read like a diagram.
# Painted like the black-winged stilt: white below, black above, thin coral red legs.
from bits import *
import paint as P
FLOOR = -1.88
ROTOR, TAIL = (0,.12,2.02), (-.26,5.72,.80)
bubble = join(.10, egg((0,-1.46,.12),(.89,1.06,.92)), egg((0,-.95,.10),(.88,.85,.93))); cab = keep(.05, bubble, lambda x, s, z: s+.44+0*z)
rim = lambda s: -.40+.05*(s+1.5); hoop = lambda s, z: s+1.22+.16*z
def build():
    band = lambda d, w: (lambda x, s, z: np.maximum(np.abs(d(x, s, z))-w, np.maximum(rim(s)-z, s+.49)))
    skin(cab, (0,-2.7,-1.0), (1.05,-.3,1.2), .0165, 15000, [('score', lambda x, s, z: hoop(s, z), 0), ('score', lambda x, s, z: s+.515, 0), ('score', lambda x, s, z: z-rim(s), 0), ('dark', band(lambda x, s, z: hoop(s, z), .017), .009), ('dark', lambda x, s, z: np.maximum(np.abs(s+.515)-.028, rim(s)-z), .010), ('dark', lambda x, s, z: np.abs(z-rim(s))-.018+np.maximum(s+.47, 0)*9, .010), ('glass', lambda x, s, z: np.maximum(rim(s)-z, s+.50), 0)], name='cab')
    # inside the bubble
    shelf('floor', cab, -.47, -2.42, -.46); V, F = surface(cab, (0,-2.7,-1.0), (1.05,-.3,1.2), .03, -.025, 5000); V, F, i = split(V, F, lambda x, s, z: z-rim(s)+.01); F = F[i]; ids, G = np.unique(F, return_inverse=True); G = G.reshape(-1, 3)[:, ::-1]; part('liner', V[ids], G, 'cabin', normals=-normals(cab, V[ids], G))
    for x in (-.37, .37): pilot((x,-.93,.43), -.44); stick(x, -1.40, -.46, .36); cage([((x-.17,-1.20,-.46),(x-.17,-1.20,-.30)),((x+.17,-1.20,-.46),(x+.17,-1.20,-.30)),((x-.17,-.74,-.46),(x-.17,-.74,-.30)),((x+.17,-.74,-.46),(x+.17,-.74,-.30)),((x-.17,-1.20,-.33),(x+.17,-1.20,-.33)),((x-.17,-1.20,-.33),(x-.17,-.74,-.45)),((x+.17,-1.20,-.33),(x+.17,-.74,-.45))], .012, 'steel')
    for x in (-.37, .37):
        for q in (-.09, .09): prism('pedal', [(x+q-.04,-1.92,-.40),(x+q+.04,-1.92,-.40),(x+q+.04,-1.99,-.27),(x+q-.04,-1.99,-.27)], (0,.010,.005), 'metal', bevel=.002); rod('pedalarm', (x+q,-1.90,-.46), (x+q,-1.95,-.34), .009, kind='steel')
    prism('column', [(-.07,-1.72,-.46),(.07,-1.72,-.46),(.05,-1.86,.0),(-.05,-1.86,.0)], (0,.16,.0), 'black', bevel=.02); prism('panel', [(-.23,-1.80,-.02),(.23,-1.80,-.02),(.23,-1.90,.27),(.17,-1.92,.31),(-.17,-1.92,.31),(-.23,-1.90,.27)], (0,.13,.03), 'black', bevel=.018)
    dial = lambda u, v: np.array((u, -1.80-.1*(v+.02)/.29+.068, v+.012))
    for u, v, r in ((-.15,.205,.052),(0,.205,.052),(.15,.205,.052),(-.15,.09,.045),(.15,.09,.045)): c = dial(u, v); lathe('bezel', c, c+[0,1,.34], [(0,r),(.012,r),(.014,r*.86),(.004,r*.84)], 'metal', 22, caps=(False,False)); lathe('dialface', c, c+[0,1,.34], [(.003,r*.85),(.0035,.001)], 'white' if False else 'helmet', 22, caps=(False,False)); prism('needle', [c+[-.004,.006,-.002],c+[.004,.006,-.002],c+[r*.5,.004,r*.55]], (0,.002,0), 'warn', bevel=0)
    c = dial(0, .09); prism('screen', [c+[-.05,.0,-.038],c+[.05,.0,-.038],c+[.05,-.014,.042],c+[-.05,-.014,.042]], (0,.012,.004), 'screen', bevel=0)
    for q in (-1, 1): tube('lever', [(q*.12,-.62,-.44),(q*.13,-1.02,-.24)], .013, 'black', 7); block('levergrip', -1.16, -1.01, q*.13-.018, q*.13+.018, -.245, -.20, 'black', .008)
    for q in (-1, 1): tube('handle', [(q*.895,-.70,-.18),(q*.93,-.72,-.18),(q*.93,-.86,-.18),(q*.895,-.88,-.18)], .009, 'bare', 7, soft=2)
    # the frame behind the bubble, with the tank in it
    A = lambda x, s, z: (x, s, z); S = (-.36, .34, 1.06); lo, up = -.66, .44; E = []
    for q in (-1, 1):
        for a, b in zip(S, S[1:]): E += [(A(q*.45,a,lo),A(q*.45,b,lo)),(A(q*.36,a,up),A(q*.36,b,up)),(A(q*.45,a,lo),A(q*.36,b,up),.017)]
        E += [(A(q*.45,s,lo),A(q*.36,s,up)) for s in S]
    E += [(A(-.45,s,lo),A(.45,s,lo)) for s in S]+[(A(-.36,s,up),A(.36,s,up)) for s in S]; cage(E, .024, joints=.05)
    tank = join(.03, brick((0,.34,-.27),(.405,.62,.30),.13), egg((0,.98,-.27),(.33,.12,.24))); skin(tank, (0,-.4,-.7), (.5,1.2,.15), .017, 5000, name='tank')
    for s in (.02, .68): loft('strap', [[(x*g, s+w, -.27+(z+.27)*g) for x, z in ((-.29,-.57),(.29,-.57),(.405,-.44),(.405,-.10),(.29,.03),(-.29,.03),(-.405,-.10),(-.405,-.44))] for w, g in ((-.02,1.0),(-.02,1.022),(.02,1.022),(.02,1.0))], 'steel', caps=(False,False))
    lathe('filler', (.36,.34,-.02), (.50,.34,.08), [(0,.06),(.05,.06),(.055,.075),(.09,.075),(.095,.05)], 'accent', 22); prism('deck', [(-.38,-.40,.462),(.38,-.40,.462),(.36,1.10,.462),(-.36,1.10,.462)], (0,0,.016), 'metal', bevel=.004)
    # gearbox, mast and rotor
    s = ROTOR[1]; lathe('gearbox', (0,s,.47), (0,s,9), [(0,.30),(.03,.30),(.035,.26),(.12,.255),(.13,.285),(.165,.285),(.17,.25),(.30,.215),(.31,.245),(.34,.245),(.345,.19),(.50,.135),(.52,.16),(.56,.16),(.565,.11),(.60,.105)], 'steel', 36, kinds=['metal','metal','steel','metal','metal','metal','steel','metal','metal','metal','steel','metal','metal','metal','steel'])
    for r, z, n in ((.275,.50,14), (.268,.635,18), (.228,.81,16), (.145,1.03,10)): bolts((0,s,z), (0,0,1), r, n, .011, .012, 'bare')
    for i in range(10): a = 2*math.pi*i/10; prism('webs', [(math.cos(a)*.20,s+math.sin(a)*.20,.645),(math.cos(a)*.275,s+math.sin(a)*.275,.645),(math.cos(a)*.205,s+math.sin(a)*.205,.78),(math.cos(a)*.16,s+math.sin(a)*.16,.78)], (-math.sin(a)*.012,math.cos(a)*.012,0), 'metal', bevel=0)
    cage([((q*.36,t,.46),(q*.10,s+(.09 if t > 0 else -.09),1.02)) for q in (-1, 1) for t in (-.34, .62)], .021, joints=.05); rod('mast', (0,s,1.05), (0,s,2.06), .056, kind='bare', seg=22, group='rotor'); lathe('mastcase', (0,s,1.03), (0,s,9), [(0,.095),(.30,.080),(.31,.105),(.345,.105),(.35,.075)], 'dark', 24)
    pivot('rotor', ROTOR); n = 3; z = ROTOR[2]; swash(ROTOR, 3, 1.50, .19, .40, -.02, 'rotor', 'hull', 3, .46)
    lathe('hub', (0,s,z-.10), (0,s,9), [(0,.10),(.02,.15),(.06,.16),(.13,.155),(.15,.11),(.20,.10),(.205,.13),(.225,.13),(.23,.075),(.30,.06),(.32,.03)], 'steel', 30, group='rotor', kinds=['steel','metal','metal','steel','steel','metal','metal','metal','accent','accent']); bolts((0,s,z+.125), (0,0,1), .112, 9, .010, .012, 'bare', group='rotor')
    grips(ROTOR, 3, .12, .80, w=.13, h=.085, kind='metal'); T = (3, ROTOR, (0,0,1))
    for y in (-1, 1): prism('yoke', [(.10,s+y*.02,z+y*.052),(.10,s+.10,z+y*.052),(.44,s+.075,z+y*.052),(.50,s,z+y*.052),(.44,s-.075,z+y*.052),(.10,s-.10,z+y*.052),(.10,s-.02,z+y*.052)], (0,0,.016), 'steel', bevel=.005, group='rotor', turn=T)
    rod('hinge', (.42,s,z-.10), (.42,s,z+.11), .030, kind='bare', seg=16, group='rotor', turn=T); lathe('hingenut', (.42,s,z+.10), (.42,s,9), [(0,.038),(.03,.038),(.032,.02)], 'accent', 6, group='rotor', turn=T); rod('flap', (.27,s-.095,z), (.27,s+.095,z), .026, kind='bare', seg=16, group='rotor', turn=T)
    damper(ROTOR, 3, (.16,.13,.045), (.62,.085,.045), r=.027); a = 2*math.pi/3; p, q = np.array((.74,s+.055,z+.05)), np.array((.74*math.cos(a)+.055*math.sin(a),s+.74*math.sin(a)-.055*math.cos(a),z+.05)); tube('spacer', [p, (p+q)/2-[0,0,.035], q], .0055, 'bare', 6, soft=6, group='rotor', turn=T)
    blade(4.72, .29, .72, 3, ROTOR, 'rotor', 8, .035, 'square', cuff=.10); prism('tab', [(3.35,s+.190,z+.079),(3.75,s+.190,z+.100),(3.75,s+.255,z+.097),(3.35,s+.255,z+.076)], (0,0,.004), 'metal', bevel=0, group='rotor', turn=T)
    # the engine: air goes in at the front ring, fire comes out of the back
    e = .90; c = lambda s_: (0, s_, e); L = [(0,.09),(.02,.17),(.05,.205),(.055,.225),(.075,.225),(.08,.20),(.25,.195),(.255,.225),(.275,.225),(.28,.21),(.50,.235),(.505,.262),(.53,.262),(.535,.250),(.86,.250),(.865,.275),(.89,.275),(.895,.215),(1.04,.185),(1.045,.205),(1.07,.205),(1.075,.170)]
    K = ['steel','steel','metal','metal','metal','dark','metal','metal','metal','metal','bare','bare','bare','burnt','bare','bare','bare','burnt','bare','bare','bare']; lathe('engine', c(.74), c(9), L, 'metal', 44, kinds=K)
    for t, r, n_ in ((.795,.215,20), (.995,.212,20), (1.25,.250,26), (1.61,.262,26), (1.79,.194,18)): bolts((0,t,e), (0,1,0), r, n_, .008, .010, 'steel')
    lathe('tailpipe', c(1.80), (0,2.62,e+.10), [(0,.165),(.10,.165),(.11,.178),(.13,.178),(.14,.165),(.62,.200),(.74,.215),(.745,.198),(.20,.150),(.18,.001)], 'burnt', 40, kinds=['burnt','bare','bare','bare','burnt','burnt','bare','burnt','black']); lathe('clampring', (0,2.0,e+.025), (0,2.62,e+.10), [(0,.172),(.004,.186),(.03,.188),(.034,.175)], 'bare', 36, caps=(False,False))
    lathe('intake', c(.835), c(9), [(0,.202),(.0,.292),(.012,.300),(.145,.300),(.157,.292),(.157,.205)], 'dark', 40, caps=(False,False)); 
    for i in range(30): a_ = 2*math.pi*i/30; beam('screenbar', (math.cos(a_)*.303,.842,e+math.sin(a_)*.303), (math.cos(a_)*.303,.985,e+math.sin(a_)*.303), .009, .009, 'metal', (math.cos(a_),0,math.sin(a_)), 0)
    rod('drive', (0,.36,.80), (0,.76,e), .038, kind='bare', seg=16); lathe('coupling', (0,.52,.842), (0,.76,e), [(0,.05),(.0,.085),(.018,.085),(.02,.05),(.05,.05),(.052,.085),(.07,.085),(.07,.05)], 'steel', 20); bolts((0,.60,.862), (0,1,.24), .068, 6, .008, .014, 'bare')
    block('accessory', .93, 1.16, -.13, .13, e-.36, e-.17, 'metal', .03); lathe('starter', (.09,.94,e-.29), (.09,-9,e-.29), [(0,.062),(.20,.062),(.21,.045),(.24,.04)], 'dark', 20); lathe('pump', (-.08,1.16,e-.28), (-.08,9,e-.28), [(0,.05),(.08,.05),(.085,.064),(.11,.064),(.115,.038),(.16,.035)], 'steel', 18); lathe('oil', (-.29,.98,e-.12), (-.29,9,e-.12), [(0,.05),(.02,.078),(.24,.078),(.26,.05)], 'helmet', 22)
    for x, y, z0, k_, r in ((.09,1.16,.62,'hose',.011),(-.05,1.20,.66,'copper',.008),(.15,1.12,.72,'steel',.008),(-.13,1.10,.70,'copper',.007)): tube('line', [(x,y,z0),(x*1.8,y+.14,z0-.02),(x*2.4,y+.30,e-.12),(x*1.9,y+.44,e-.06)], r, k_, 7, soft=5)
    for i in range(8): a_ = 2*math.pi*(i+.5)/8; p = np.array((math.cos(a_)*.250, 1.40, e+math.sin(a_)*.250)); d = np.array((math.cos(a_),0,math.sin(a_))); lathe('burnerplug', p, p+d, [(0,.026),(.015,.026),(.016,.016),(.045,.014),(.05,.009)], 'brass', 10)
    a_ = np.linspace(.2, 2*math.pi-.2, 26); tube('fuelring', [(math.cos(t)*.302,1.395,e+math.sin(t)*.302) for t in a_], .0085, 'copper', 7); tube('harness', [(math.cos(t)*.285,1.55,e+math.sin(t)*.285) for t in a_], .011, 'hose', 7); tube('bleed', [(.18,1.04,e+.13),(.29,1.14,e+.20),(.31,1.42,e+.20),(.22,1.66,e+.13)], .024, 'bare', 12, soft=6); tube('bleed', [(-.18,1.04,e+.13),(-.27,1.10,e+.22),(-.22,.80,e+.30),(-.10,.42,e+.18),(-.05,.30,e-.02)], .017, 'steel', 10, soft=6)
    cage([((q*.36,1.06,.44),(q*.20,1.27,e-.12)) for q in (-1, 1)]+[((q*.36,.34,.44),(q*.18,.83,e-.10)) for q in (-1, 1)]+[((q*.36,1.06,.44),(q*.17,1.80,e-.08)) for q in (-1, 1)], .017, joints=.04)
    block('cooler', .10, .52, .37, .47, .50, .84, 'dark', .012); [block('fin', .125, .495, .462, .482, .525+i*.022, .533+i*.022, 'metal', 0) for i in range(14)]; tube('coolpipe', [(.42,.48,.52),(.40,.62,.50),(.28,.80,.60),(.16,.95,.66)], .016, 'hose', 9, soft=5); tube('coolpipe', [(.42,.16,.84),(.38,.10,.92),(.24,.08,.88)], .016, 'hose', 9, soft=5)
    block('battery', -.30, .02, -.47, -.37, .49, .70, 'accent', .014); [lathe('post', (-.42,-.22+i*.16,.70), (-.42,-.22+i*.16,9), [(0,.012),(.02,.012)], 'brass', 10) for i in range(2)]; block('radio', .10, .46, -.46, -.37, .49, .66, 'dark', .012); lathe('bottle', (-.42,.60,.58), (-.42,9,.58), [(0,.02),(.03,.062),(.28,.062),(.31,.02)], 'accent', 22)
    # lattice tail: two rails on top, one below, and the shaft to the tail rotor
    n = 9; t = np.linspace(0, 1, n+1)**.94; Sx = 1.06+(5.50-1.06)*t; X = .36-.285*t; Zu = .44+.21*t; Zl = -.66+1.03*t; E = []; D = []
    for i in range(n):
        a, b = i, i+1
        for q in (-1, 1): E.append(((q*X[a],Sx[a],Zu[a]),(q*X[b],Sx[b],Zu[b]))); u, v = (a, b) if i % 2 == 0 else (b, a); D.append(((q*X[u],Sx[u],Zu[u]),(0,Sx[v],Zl[v]))); D.append(((q*X[b],Sx[b],Zu[b]),(0,Sx[b],Zl[b])))
        E.append(((0,Sx[a],Zl[a]),(0,Sx[b],Zl[b]))); D.append(((-X[b],Sx[b],Zu[b]),(X[b],Sx[b],Zu[b]))); D.append(((-X[a],Sx[a],Zu[a]),(X[b],Sx[b],Zu[b])) if i % 2 else ((X[a],Sx[a],Zu[a]),(-X[b],Sx[b],Zu[b])))
    cage(E, .022, joints=.06); cage(D, .0125, joints=.045); cage([((q*.45,1.06,-.66),(0,1.06,-.66)) for q in (-1, 1)], .022)
    Zs = lambda s_: .56+.215*(s_-1.1)/4.5; rod('tailshaft', (0,.40,.60), (0,5.62,Zs(5.62)), .026, kind='bare', seg=14)
    for i in range(1, n, 2): z_ = float(Zs(Sx[i])); lathe('bearing', (0,Sx[i]-.03,z_), (0,9,z_+.3), [(0,.040),(.004,.054),(.056,.054),(.06,.040)], 'steel', 18); cage([((q*X[i],Sx[i],Zu[i]),(q*.035,Sx[i],z_-.02)) for q in (-1, 1)], .010, 'steel')
    # tail rotor, its guard, and the small planes
    x, s, z = TAIL; lathe('tailbox', (.09,s,z), (-9,s,z), [(0,.05),(.02,.085),(.10,.095),(.15,.095),(.155,.075),(.22,.06),(.24,.045)], 'metal', 24); lathe('boxneck', (0,5.50,Zs(5.5)), (0,5.72,z), [(0,.05),(.0,.075),(.03,.075),(.035,.055),(.20,.08)], 'steel', 20); cage([((q*X[-1],Sx[-1],Zu[-1]),(0,s,z-.05)) for q in (-1, 1)]+[((0,Sx[-1],Zl[-1]),(0,s,z-.07))], .017, joints=.04)
    pivot('tail', TAIL, (1,0,0)); T = (3, TAIL, (1,0,0)); rod('tailmast', (-.12,s,z), (-.33,s,z), .022, kind='bare', seg=12, group='tail'); lathe('tailhub', (x+.045,s,z), (-9,s,z), [(0,.04),(.004,.062),(.075,.062),(.08,.04),(.11,.03)], 'steel', 20, group='tail')
    beam('tailarm', (x,s,z+.03), (x,s,z+.22), .05, .036, 'metal', (1,0,0), group='tail', turn=T); rod('taillink', (x-.075,s+.045,z+.02), (x-.02,s+.045,z+.17), .006, kind='bare', seg=6, group='tail', turn=T); tail_ = lambda u, a, t: (x+a*math.sin(.17)+t*math.cos(.17), s+a*math.cos(.17)-t*math.sin(.17), z+u)
    foil('propblade', [(.18,-.03,.05,0,.32),(.30,-.055,.095,0,.15),(.60,-.055,.095,0,.13),(.90,-.055,.095,0,.12)], tail_, 'blade', group='tail', turn=T, soft=6)
    tube('guard', [(0,5.36,.36),(0,5.60,-.05),(0,6.02,-.28),(0,6.50,-.10),(0,6.66,.30),(0,6.52,.60)], .018, 'accent', 10, soft=6); cage([((0,5.45,.42),(0,6.50,.60)),((0,5.50,.40),(0,6.02,-.27))], .012); 
    zz = float(np.interp(4.0, Sx, Zu)); foil('plane', [(.0,3.80,4.32,zz+.045,.12),(.86,3.86,4.30,zz+.045,.11)], both=True, soft=4); foil('endplate', [(-.20,3.98,4.38,0,.08),(0,3.86,4.36,0,.09),(.30,4.04,4.44,0,.08)], lambda u, a, t: (.87+t, a, zz+.045+u), both='own', soft=6); cage([((q*.55,4.06,zz+.03),(q*X[5]*.3,4.0,float(np.interp(4.0,Sx,Zl))+.05)) for q in (-1, 1)], .010)
    # long legs
    k = 1.12; tube('skid', [(k,-2.72,-1.52),(k,-2.62,-1.68),(k,-2.40,-1.80),(k,-2.10,-1.835),(k,1.42,-1.835),(k,1.66,-1.80)], [.030,.036,.040,.042,.042,.030], 'accent', 14, soft=5, both=True)
    for s_, top in ((-1.50,-.74), (.70,-.66)):
        x0 = .40 if s_ < 0 else .45; tube('leg', [(x0,s_,top),(.66,s_,top-.28),(.94,s_,-1.38),(k,s_,-1.82)], [.036,.034,.032,.032], 'accent', 12, soft=5, both=True); m = (x0+.02, s_+.26, top+.02); e_ = np.array((.93, s_+.06, -1.36)); u = np.array(m)+(e_-np.array(m))*.55
        rod('oleo', m, u, .030, kind='steel', seg=16, both=True); rod('oleorod', u, e_, .015, kind='bare', seg=12, both=True); lathe('boot', u, e_, [(0,.034),(.02,.040),(.03,.030),(.05,.038),(.06,.029),(.08,.036),(.09,.027),(.11,.033),(.13,.018)], 'rubber', 16, both=True)
        lathe('saddle', (k,s_-.08,-1.835), (k,9,-1.835), [(0,.044),(.003,.056),(.157,.056),(.16,.044)], 'steel', 16, both=True); 
    cage([((q*.40,-1.50,-.74),(q*.40,-.36,-.68)) for q in (-1, 1)]+[((-.40,-1.50,-.74),(.40,-1.50,-.74)),((-.40,-1.50,-.74),(.45,-.36,-.66),.014),((.40,-1.50,-.74),(-.45,-.36,-.66),.014)], .026, joints=.05); cage([((q*.98,-1.50,-1.46),(q*.98,.70,-1.46)) for q in (-1, 1)]+[((q*.62,-1.50,-1.0),(q*.98,.70,-1.46),.010) for q in (-1, 1)]+[((q*.98,-1.50,-1.46),(q*.62,.70,-.95),.010) for q in (-1, 1)], .013, joints=.04)
    for a, b in ((-2.0,-1.7), (-.5,-.1), (.95,1.25)): block('shoe', a, b, k-.032, k+.032, -1.885, -1.862, 'steel', .004, both=True)
    prism('step', [(.90,-1.05,-1.10),(1.06,-1.05,-1.10),(1.06,-.62,-1.10),(.90,-.62,-1.10)], (0,0,.018), 'metal', both=True); cage([((q*.98,-1.0,-1.45),(q*.98,-1.0,-1.10)) for q in (-1, 1)]+[((q*.98,-.67,-1.45),(q*.98,-.67,-1.10)) for q in (-1, 1)], .010)
    # guns on a cross tube, ammunition in boxes behind the seats
    rod('crosstube', (-1.24,-.14,-.44), (1.24,-.14,-.44), .032, kind='steel', seg=16); cage([((q*.45,.34,-.66),(q*1.10,-.12,-.45)) for q in (-1, 1)], .015, 'steel'); minigun(1.14, -.52, -.60, .86, cover=False); block('cradle', -.56, -.02, 1.07, 1.21, -.53, -.47, 'dark', .012, both=True); block('ammo', .30, .74, .50, .72, -.52, -.06, 'olive', .02, both=True); chute([(.62,.28,-.24),(.74,.02,-.12),(.94,-.18,-.28),(1.06,-.36,-.56)], both=True)
    for s_ in (.42, .62): prism('ammostrap', [(.495,s_-.012,-.525),(.725,s_-.012,-.525),(.725,s_-.012,-.055),(.495,s_-.012,-.055)], (0,.024,0), 'strap', bevel=0, both=True)
    turret((0,-2.12,-1.02), .15, .10, 'dark'); lamp((.52,-1.80,-.90), .125, (0,-1,-.22)); rod('lampstay', (.52,-1.76,-.88), (.42,-1.52,-.74), .014); lamp((-.52,-1.80,-.90), .075, (0,-1,-.3)); rod('lampstay', (-.52,-1.77,-.88), (-.42,-1.52,-.74), .012)
    whip((-.30,-.42,.98), (-.36,.10,1.62), .005); whip((.20,2.6,.60), (.26,3.2,1.10)); tube('pitot', [(.0,-2.50,-.02),(.0,-2.58,.0),(.0,-2.86,.0)], [.013,.010,.006], 'metal', 8, soft=2); prism('string', [(0,-2.42,.42),(.004,-2.42,.42),(.004,-2.26,.60),(0,-2.26,.60)], (.004,.0,.004), 'accent', bevel=0)
    navlight((.90,4.10,zz+.05), 'green'); navlight((-.90,4.10,zz+.05), 'red'); navlight((0,6.70,.30), 'white', (.02,.025,.025)); navlight((0,2.60,-.35), 'red', (.03,.04,.035)); navlight((0,-.62,.985), 'red', (.035,.05,.04))
C = P.rgb; WHITE, BLACK, CORAL = C('#e9e7df'), C('#15171b'), C('#c8362b')
LOOKS = {'accent': ('#c8362b',.34,0), 'store': ('#e0ded4',.45,0), 'blade': ('#17181b',.42,0), 'suit': ('#7b3a2c',.88,0), 'vest': ('#2c2f33',.8,0), 'seat': ('#6b5034',.75,0), 'olive': ('#4a4d42',.55,0)}
GLASS = ((.050,.060,.065), .07); COAT = {'Coat Weight': .25, 'Coat Roughness': .10}
def draw(q):
    p = q.p; k = np.flatnonzero(q.is_skin); x, s, z = np.abs(p[k, 0]), p[k, 1], p[k, 2]; soft = lambda d: np.clip(-d/.0028+.5, 0, 1); q.col[k] = WHITE; q.rough[k] = .28
    cab_ = k[(s < -.40)]; q.ink(cab_, BLACK, soft(-.545+.055*np.sin((p[cab_, 1]+2.5)*1.9)-p[cab_, 2])*(p[cab_, 1] < -.46), .30); q.ink(cab_, BLACK, (p[cab_, 1] > -.46).astype(np.float32), .4)
    i = k[(s < -.40)]; q.ink(i, CORAL, soft(np.abs(p[i, 2]-(-.545+.055*np.sin((p[i, 1]+2.5)*1.9))+.030)-.011)*(p[i, 1] < -.46), .3)
    i = k[(s > -.40) & (s < 1.3)]; cut = -.09+.05*np.sin((p[i, 1]+.2)*1.6); q.ink(i, BLACK, soft(cut-p[i, 2]), .3); q.ink(i, CORAL, soft(np.abs(p[i, 2]-cut+.028)-.010), .3)
    i = k[s > 3.5]; q.ink(i, BLACK, np.maximum(soft(.22+.30-np.abs(p[i, 0])*1.0), soft(p[i, 2]*0+.70-p[i, 2])*0)*(np.abs(p[i, 0]) < .84), .3); q.ink(i, BLACK, soft(4.13-p[i, 1])*(np.abs(p[i, 0]) >= .84), .3)
    b = q.of('blade'); r = np.abs(p[b, 0]); rot = q.group[b] == 'rotor'; [q.ink(b, WHITE, rot*soft(np.abs(r-c)-w), .4) for c, w in ((3.86,.13), (4.38,.13))]; q.ink(b, CORAL, rot*soft(np.abs(r-4.12)-.13), .4)
    rr = np.hypot(p[b, 1]-TAIL[1], p[b, 2]-TAIL[2]); [q.ink(b, col, (~rot)*soft(np.abs(rr-c)-.045), .4) for c, col in ((.84,CORAL), (.70,WHITE))]
    q.hatch('S', [(-2.05,-.68),(-1.62,-.72),(-1.62,-.50),(-2.05,-.48)], .03, latch=2); q.hatch('S', [(-1.40,-.74),(-.72,-.72),(-.72,-.48),(-1.40,-.50)], .04, latch=3); q.cut((0,0,1), -.43, .005, .0018, .05, lambda p: p[:, 1] < -.46); q.hatch('S', [(-.22,-.48),(.10,-.48),(.10,-.32),(-.22,-.32)], .03, latch=1); q.hatch('S', [(.78,-.42),(.94,-.42),(.94,-.20),(.78,-.20)], .02); q.cut((0,1,0), .36, .005, .0018, .05, lambda p: (p[:, 1] > -.3) & (p[:, 1] < 1)); q.hatch('B', [(-1.9,-.28),(-1.1,-.30),(-1.1,.30),(-1.9,.28)], .05, latch=2)
    for y in (-1, 1): q.seam('T', [(4.19,y*.02),(4.18,y*.85)], .009, .003); q.seam('T', [(3.95,y*.05),(3.99,y*.82)], .005, .002, .045)
    q.text('S', 'STILT', -1.12, -.415+.0, .055, C('#1a1c20'), .95); q.text('S', '21', .36, -.36, .23, C('#15171b'), .95, skew=.0); q.text('S', 'FUEL  JET A', .20, -.115, .032, WHITE, .85); q.text('S', '21', 4.18, .72, .15, C('#15171b'), .9); q.text('S', 'NO STEP', -1.85, -.445, .024, C('#1a1c20'), .8)
    q.dents((.3,.3,.3), .0010); q.finish(dusty=.06, grime=.55, chips=.4); i = np.flatnonzero(q.kind == KINDS.index('burnt')); t = np.clip((p[i, 1]-1.2)/1.4, 0, 1); n_ = P.fbm(p[i], .14, 91, 3); H = np.stack([C('#8a7a66'), C('#9a7a48'), C('#7c4a36'), C('#4a3f5c'), C('#46596f'), C('#4d4843')]); u = np.clip(t*4.2+(n_-.5)*1.6, 0, 4.99); a = u.astype(int); f = (u-a)[:, None]; q.col[i] = H[a]*(1-f)+H[np.minimum(a+1, 5)]*f; q.rough[i] = .30+.18*n_; q.metal[i] = .9      # steel turns straw, bronze and blue where it runs hot
VIEWS = {'flight': ((-8.6, -11.0, 1.0), (.1, .75, -.25), 55), 'hero': ((-7.8, -9.4, 1.9), (.1, 1.0, .0), 52), 'left': ((-26, 1.4, .3), (0, 1.4, .05), 72), 'engine': ((3.0, 4.2, 2.2), (0, 1.0, .75), 58), 'nose': ((-3.4, -5.4, .9), (0, -.8, -.05), 56), 'head': ((-2.4, -2.8, 3.1), (0, .12, 1.72), 74)}
AIR = dict(sun=(30, 215), land=dict(low=(.09,.12,.05), high=(.20,.20,.10), haze=(.66,.76,.88), far=2600., rough=26.))
