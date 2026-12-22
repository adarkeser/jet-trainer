# Hornbill: our own attack helicopter. Faceted two-seat body, a horn-shaped fairing over the canopy, fan in the tail.
from kit import *
SIZE, CENTER = 16.5, (0, .6, .5)
HEAT = [((1.05, 1.9, 1.05), 2.2), ((-1.05, 1.9, 1.05), 2.2), ((0, -.75, 1.9), 1.0), ((0, -5.6, -1.06), .8)]
ROTOR, ROTOR_R = (0, -.75, 2.42), 7.3
FAN, FAN_R = (0, 8.05, 1.25), .86
# s, then half outline from the belly up: (belly w, z), (chine w, z), (shoulder w, z), (top w, z)
BODY = [(-7.15, .10,-.42, .16,-.30, .15,-.14, .08,-.06), (-6.85,.22,-.62, .36,-.36, .33,-.06, .18,.06), (-6.1,.34,-.80, .55,-.36, .50,.10, .30,.24), (-4.9,.46,-.92,.70,-.34,.64,.28,.44,.40), (-3.6,.52,-.96,.80,-.30,.72,.48,.50,.62),
 (-2.2,.54,-.96,.86,-.26,.80,.72,.55,.98), (-.6,.54,-.94,.88,-.22,.82,.92,.50,1.28), (1.0,.46,-.78,.78,-.12,.72,.92,.42,1.22), (2.3,.30,-.44,.54,.08,.50,.80,.26,1.02), (4.2,.18,-.02,.36,.30,.33,.72,.16,.88), (6.2,.13,.26,.26,.46,.24,.76,.12,.88), (7.3,.10,.38,.20,.52,.18,.76,.09,.86)]
PANELS = {'s': [-6.5,-5.6,-3.2,-2.2,-1.3,.2,1.4,2.3,3.4,4.5,5.6,6.7], 'x': [1.4,2.2], 'z': [-.32,.55]}
def half(s):
    a, b, c, d, e, f, g, h = table(BODY, s); return [(a,b), (c,d), (e,f), (g,h)]
def body_ring(s, r=.09): h = half(s); return poly(h+[(-x, z) for x, z in h[::-1]], r)
# canopy: sill and roof per station, stepped: gunner in front and low, pilot behind and higher
CAN = [(-6.0,.30,.20,.14,.26), (-5.25,.52,.26,.32,.92), (-4.25,.60,.40,.36,1.10), (-4.1,.61,.44,.37,1.36), (-3.55,.63,.52,.40,1.62), (-2.5,.64,.68,.40,1.68), (-1.75,.60,.84,.36,1.52)]
def build():
    ss = np.linspace(-7.15, 7.3, 62); v, f = rings([[(x, s, z) for x, z in body_ring(s)] for s in ss]); mesh('body', v, f, angle=24)
    # each station: sill, shoulder, roof, mirrored. Glass between, frames as bars on the edges
    def hoop(q):
        s, w, z, rw, rz = q; m = (w*.97, z+(rz-z)*.60); return [(w, s, z), (m[0], s, m[1]), (rw, s, rz), (-rw, s, rz), (-m[0], s, m[1]), (-w, s, z)]
    H = [hoop(q) for q in CAN]; v, f = rings(H, closed=False, caps=(False, False)); names = []
    for i in range(len(H)-1): names += ['skin']*5 if i == 2 else [('skin' if (j == 2 and i in (4, 5)) else 'glass') for j in range(5)]
    mesh('canopy', v, f, mats=names, closed=False, flip=True, angle=5)
    for i, h in enumerate(H):
        for a, b in zip(h, h[1:]): rod('frame', a, b, .026, seg=6)
        if i: 
            for a, b in zip(H[i-1], h): rod('frame', a, b, .026, seg=6)
    slab('back', [(-1.78, [(.60,.7),(.58,1.25),(.36,1.54),(-.36,1.54),(-.58,1.25),(-.60,.7)]), (-1.0, [(.62,.7),(.56,1.2),(.36,1.46),(-.36,1.46),(-.56,1.2),(-.62,.7)])], .05)
    for z0, s0, s1 in ((.10,-5.7,-4.3), (.42,-4.2,-1.9)): block('floor', s0, s1, -.46, .46, z0-.1, z0, .02, m='dark')
    crew((0,-4.75,.68)); crew((0,-2.75,1.24)); block('dash1', -5.55,-5.25,-.26,.26,.10,.46,.04, m='dark'); block('dash2', -3.95,-3.7,-.32,.32,.45,1.02,.04, m='dark')
    # the horn: grows out of the rotor pylon and reaches forward over the pilot
    tube('horn', [(-4.75,.03,.03,.03,2.02,2), (-4.45,.11,.09,.10,2.02,2), (-3.8,.19,.15,.17,1.98,2.1), (-2.9,.27,.21,.24,1.91,2.2), (-1.9,.37,.29,.50,1.80,2.4), (-.75,.43,.38,.70,1.72,2.5), (.5,.40,.34,.60,1.62,2.4), (1.8,.27,.20,.40,1.38,2.2), (2.9,.08,.06,.16,1.10,2)], seg=30)
    ball('hornlens', (0,-4.73,2.02), (.075,.07,.075), 'lens')
    # nose: a sensor ball under the beak, gun behind it
    lathe('neck', (0,-6.62,-.45), (0,-6.62,-.72), [(0,.24),(.27,.22)], 20, m='dark'); ball('sensor', (0,-6.64,-.90), (.27,.27,.27), 'skin', 26)
    for x, z, r in ((-.09,-.86,.085), (.10,-.86,.065), (.02,-1.02,.05)): lathe('eye', (x,-6.80,z), (x,-6.925,z), [(0,r),(.11,r),(.112,r*.8)], 16, mats=['dark','dark'], caps=(True, True)); ball('pupil', (x,-6.91,z), (r*.78,.018,r*.78), 'lens', 14)
    lathe('turret', (0,-4.7,-.86), (0,-4.7,-1.16), [(0,.27),(.18,.26),(.30,.17)], 22, m='dark'); block('breech', -5.15,-4.45,-.11,.11,-1.18,-.98,.04, m='steel')
    for i in range(3): a = i*2.094+.5; rod('barrel', (.05*math.cos(a),-5.1,-1.08+.05*math.sin(a)), (.05*math.cos(a),-6.55,-1.08+.05*math.sin(a)), .024, seg=8, m='steel')
    for s in (-5.7, -6.45): lathe('clamp', (0,s,-1.08), (0,s-.05,-1.08), [(0,.085),(.05,.085)], 14, m='dark')
    # engines on the shoulders, exhausts turned up and out
    E = lambda s, w, h, z=1.0, x=1.02: [(px, s, pz) for px, pz in oval(w, h, h, z, 3.0, 28, x)]
    v, f = rings([E(-1.0,.22,.22), E(-1.45,.25,.25), E(-1.62,.30,.30), E(-1.55,.335,.335), E(-1.1,.40,.40), E(-.2,.43,.44), E(.8,.42,.43), E(1.5,.36,.38,1.02), E(1.75,.30,.32,1.04)]); mesh('engine', v, f, both=True, mats=['black']*56+['skin']*(6*28)+['black','dark'], angle=40)
    lathe('exhaust', (1.05,1.45,1.06), (1.42,2.35,1.42), [(0,.27),(.45,.30),(.9,.31),(.98,.30),(.97,.26),(.5,.24)], 22, mats=['skin','skin','metal','metal','black'], both=True)
    for i in range(4): block('louvre', .1+i*.26,.22+i*.26,1.40,1.47,.86,1.18,.01, m='dark', both=True)
    # stub wings slope down, with our six-sided rocket pods and two missiles a side
    zz = lambda x: .06-(x-.7)*.09
    foil('stub', [(.6,-1.35,.05,zz(.6),.16,None),(2.72,-1.15,-.15,zz(2.72),.15,None)]); foil('stubtip', [(-.24,-1.0,-.1,0,.12,None),(.30,-.75,-.02,0,.10,None)], lambda u, s, t: (2.74+t, s, zz(2.74)+u))
    hexa = lambda r: [(r*math.cos(math.pi/6+i*math.pi/3), r*math.sin(math.pi/6+i*math.pi/3)) for i in range(6)]
    slab('pod', [(s, [(2.32+x, -.50+z) for x, z in hexa(r)]) for s, r in ((-1.72,.215),(-1.62,.245),(-.05,.245),(.12,.18))], .03, both=True, m='skin')
    for q in [(0,0)]+[(.125*math.cos(i*math.pi/3), .125*math.sin(i*math.pi/3)) for i in range(6)]: lathe('tubehole', (2.32+q[0],-1.70,-.50+q[1]), (2.32+q[0],-1.735,-.50+q[1]), [(0,.047),(.035,.047)], 10, m='black', both=True)
    for x in (1.55, 2.32): slab('pylon', [(s, [(x-w,zz(x)),(x+w,zz(x)),(x+w,-.30),(x-w,-.30)]) for s, w in ((-1.15,.02),(-.95,.05),(-.35,.05),(-.15,.02))], .02, both=True)
    block('rail', -1.25,-.1,1.33,1.77,-.36,-.28,.02, m='dark', both=True)
    for x in (1.40, 1.70):
        lathe('missile', (x,-1.75,-.46), (x,.0,-.46), [(0,.02),(.05,.06),(.14,.085),(1.6,.085),(1.72,.06)], 14, mats=['lens','lens','store','dark'], both=True)
        for a in (.785, 2.356): c, q = .17*math.cos(a), .17*math.sin(a); v = [(x-c,-.35,-.46-q),(x+c,-.35,-.46+q),(x+c,-.08,-.46+q),(x-c,-.08,-.46-q)]; n = (-math.sin(a)*.007, 0, math.cos(a)*.007); vv, ff = rings([[tuple(np.array(p)+n) for p in v], [tuple(np.array(p)-n) for p in v]]); mesh('mfin', vv, ff, 'dark', both=True)
    # wheels: two forward on trailing legs, one under the tail
    rod('leg', (.62,-3.1,-.62), (1.02,-2.55,-1.45), .085, .07, both=True); rod('strut', (.74,-2.2,-.42), (1.0,-2.55,-1.36), .05, m='steel', both=True)
    lathe('wheel', (.98,-2.55,-1.50), (1.22,-2.55,-1.50), [(0,.15),(.01,.30),(.06,.34),(.18,.34),(.23,.30),(.24,.15)], 26, mats=['steel','tyre','tyre','tyre','steel'], both=True)
    rod('tailleg', (0,6.5,.40), (0,7.0,-.62), .05, m='skin'); lathe('tailwheel', (-.07,7.0,-.72), (.07,7.0,-.72), [(0,.08),(.01,.17),(.13,.17),(.14,.08)], 18, m='tyre')
    # tail: a ring around the fan, a swept fin above, small end plates on the tailplane
    A = np.arange(48)*2*math.pi/48; prof = [(.13,-.0),(.19,.10),(.17,.24),(.10,.33),(-.10,.33),(-.17,.24),(-.19,.10),(-.13,0.)]; cx, cs, cz = FAN
    v, f = rings([[(cx+x, cs+math.cos(a)*(FAN_R+.03+r*(1.25 if math.cos(a) < -.3 else 1)), cz+math.sin(a)*(FAN_R+.03+r)) for x, r in prof] for a in [*A, A[0]]], caps=(False, False)); mesh('shroud', v, f)
    for a in (.35, 2.45, 4.55): rod('vane', (-.10,cs,cz), (-.10,cs+math.cos(a)*(FAN_R+.08),cz+math.sin(a)*(FAN_R+.08)), .045, .03, m='skin')
    lathe('fanhub', (-.17,cs,cz), (.0,cs,cz), [(0,.10),(.05,.18),(.17,.18)], 20)
    foil('fin', [(0,7.55,8.85,0,.18,None),(1.25,8.55,9.25,0,.14,None),(1.40,8.85,9.28,0,.10,None)], lambda u, s, t: (t, s, cz+FAN_R+.15+u), both=False)
    foil('tailplane', [(.12,6.15,7.0,.62,.13,None),(1.62,6.40,7.0,.62,.12,None)]); foil('endplate', [(-.42,6.62,7.15,0,.10,None),(0,6.32,7.10,0,.12,None),(.62,6.85,7.35,0,.09,None)], lambda u, s, t: (1.64+t, s, .62+u))
    for i in range(9):
        a = i*2*math.pi/9; c, q = math.cos(a), math.sin(a); sec = lambda r, w, tw: [(cx+d*tw+k*.012, cs+c*r-q*d, cz+q*r+c*d) for d, k in ((-w,1),(w,1),(w,-1),(-w,-1))]
        v, f = rings([sec(.12,.07,.55), sec(FAN_R-.02,.085,.30)]); mesh('blade', v, f, 'blade', 'tail')
    lathe('spinner', (-.02,cs,cz), (.15,cs,cz), [(0,.15),(.10,.14),(.17,.06)], 18, m='steel', group='tail')
    # rotor: mast, five blades with paddle tips
    rx, rs, rz = ROTOR; rod('mast', (0,rs,1.9), (0,rs,rz), .13, m='steel', seg=16)
    lathe('hub', (0,rs,rz-.14), (0,rs,rz+.20), [(0,.20),(.05,.36),(.22,.34),(.34,.12)], 24, m='dark', group='rotor')
    blades(5, ROTOR, ROTOR_R, .46)
    foil('aerial', [(0,3.0,3.4,0,.08,None),(.38,3.3,3.5,0,.08,None)], lambda u, s, t: (t, s, .92+u), both=False); block('flares', 3.0,3.55,.40,.47,.38,.62,.02, m='dark', both=True)
    ball('navr', (2.78,-.85,-.12), (.04,.09,.04), 'green'); ball('navl', (-2.78,-.85,-.12), (.04,.09,.04), 'red')
def blades(n, c, R, chord, group='rotor'):
    x0, s0, z0 = c
    for i in range(n):
        a = i*2*math.pi/n; C, Q = math.cos(a), math.sin(a)
        def at(r, w0, w1, h, dz): return [(x0+C*r-Q*w, s0+Q*r+C*w, z0+dz+h*k) for w, k in ((w0,.2),(w0*.4,1),(w1,.15),(w1,-.15),(w0*.4,-.6),(w0,-.2))]
        k = R/7.3; secs = [(.30*k,-.07,.07,.05,0), (.95*k,-.08,.08,.05,.01), (1.25*k,-chord*.4,chord*.6,.045,.02), (R*.86,-chord*.4,chord*.6,.03,.12), (R*.93,-chord*.62,chord*.52,.028,.14), (R*.985,-chord*.30,chord*.62,.022,.13), (R,-.0,chord*.60,.015,.10)]
        v, f = rings([at(*q) for q in secs]); mesh('blade', v, f, group=group, mats=[('steel' if j == 0 else 'tip' if j == 4 else 'blade') for j in range(len(secs)-1) for _ in range(6)]+['steel','blade'])
        rod('damper', (x0+C*.32*k-Q*.13, s0+Q*.32*k+C*.13, z0+.02), (x0+C*.95*k-Q*.10, s0+Q*.95*k+C*.10, z0+.02), .03, m='metal', group=group, seg=8)
PIVOTS = {'rotor': ROTOR, 'tail': FAN}
