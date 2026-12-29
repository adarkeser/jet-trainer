# Hornbill: our own attack helicopter. Faceted two-seat body, a horn-shaped fairing over the canopy, fan in the tail.
from kit import *
SIZE, CENTER = 16.5, (0, .6, .5)
HEAT = [((1.05, 1.9, 1.05), 2.2), ((-1.05, 1.9, 1.05), 2.2), ((0, -.75, 1.9), 1.0), ((0, -5.6, -1.06), .8)]
ROTOR, ROTOR_R = (0, -.75, 2.42), 7.3
FAN, FAN_R = (0, 8.05, 1.25), .86
# s, then half outline from the belly up: (belly w, z), (chine w, z), (shoulder w, z), (top w, z)
BODY = [(-7.15, .10,-.42, .16,-.30, .15,-.14, .08,-.06), (-6.85,.22,-.62, .36,-.36, .33,-.06, .18,.06), (-6.1,.34,-.80, .55,-.36, .50,.10, .30,.24), (-4.9,.46,-.92,.70,-.34,.64,.28,.44,.40), (-3.6,.52,-.96,.80,-.30,.72,.48,.50,.62),
 (-2.2,.54,-.96,.86,-.26,.80,.72,.55,.98), (-.6,.54,-.94,.88,-.22,.82,.92,.50,1.28), (1.0,.46,-.78,.78,-.12,.72,.92,.42,1.22), (2.3,.30,-.44,.54,.08,.50,.80,.26,1.02), (4.2,.18,-.02,.36,.30,.33,.72,.16,.88), (6.2,.13,.26,.26,.46,.24,.76,.12,.88), (7.3,.10,.38,.20,.52,.18,.76,.09,.86)]
PANELS = {'s': [-6.5,-5.75,-3.95,-1.9,-.2,1.4,2.3,3.4,4.5,5.6,6.7], 'x': [1.4,2.2], 'z': [.28]}
# What the paint draws on the skin. View (S side, T top, B belly), s from and to, z (or x) from and to, kind, and how far from the middle it may lie.
HATCH = [('S',-6.45,-5.95,-.24,.04,'hatch',.2,.7), ('S',-5.30,-4.75,-.50,-.16,'hatch',.7,1.3), ('S',-4.62,-3.62,-.52,-.12,'hatch',.8,1.3), ('S',-3.44,-3.04,-.50,-.12,'vent',.8,1.3), ('S',-2.05,-1.45,-.50,-.12,'hatch',.8,1.3), ('S',.12,.86,-.44,-.08,'hatch',.8,1.3),
    ('S',-1.62,-1.12,.34,.62,'hatch',.5,.95), ('S',.55,1.30,.36,.62,'hatch',.4,.95), ('S',2.42,2.90,.20,.66,'hatch',.2,.7), ('S',3.74,4.10,.45,.66,'hatch',.2,.6), ('S',5.75,6.12,.47,.66,'vent',.1,.5),
    ('S',-1.10,-.12,.72,1.30,'hatch',1.2,2), ('S',1.02,1.30,.82,1.20,'vent',1.2,2), ('T',-1.05,-.35,.80,1.22,'hatch',.6,1.4), ('T',-.20,.42,.80,1.22,'vent',.6,1.4), ('T',.56,1.22,.80,1.22,'hatch',.6,1.4),
    ('T',-1.10,-.25,1.02,1.40,'pad',.95,1.45), ('T',-.62,-.25,1.62,2.44,'hatch',1.45,2.6), ('B',-4.0,-3.0,.0,.34,'hatch',0,.5), ('B',-2.4,-1.2,.0,.36,'hatch',0,.5), ('B',-.4,.4,.0,.34,'vent',0,.5), ('S',-3.3,-2.2,1.76,1.94,'hatch',.1,.4), ('S',-.95,-.10,1.62,1.92,'vent',.3,.6)]
CREAM, WARN = (.50,.45,.33), (.50,.055,.03)
TEXT = [('HORNBILL','S',5.02,.56,.150,CREAM,.1,.5), ('07','S',8.62,2.74,.30,CREAM,0,.2), ('07','S',-5.66,.02,.17,CREAM,.3,.8), ('RESCUE >','S',-3.05,.40,.062,WARN,.6,.9), ('NO STEP','T',-.92,2.05,.085,CREAM,1.4,2.6), ('NO STEP','S',6.66,.78,.05,CREAM,.1,.4)]
def half(s):
    a, b, c, d, e, f, g, h = table(BODY, s); return [(a,b), (c,d), (e,f), (g,h)]
def body_ring(s, r=.045): h = half(s); return poly(h+[(-x, z) for x, z in h[::-1]], r, 2)
# canopy: sill and roof per station, stepped: gunner in front and low, pilot behind and higher
CAN = [(-6.0,.30,.20,.14,.26), (-5.25,.52,.26,.32,.92), (-4.25,.60,.40,.36,1.10), (-4.1,.61,.44,.37,1.36), (-3.55,.63,.52,.40,1.62), (-2.5,.64,.68,.40,1.68), (-1.75,.60,.84,.36,1.52)]
def build():
    ss = np.linspace(-7.15, 7.3, 46); v, f = rings([[(x, s, z) for x, z in body_ring(s)] for s in ss]); mesh('body', v, f, angle=24)
    # each station: sill, shoulder, roof, mirrored. Glass between, frames as bars on the edges
    def hoop(q):
        s, w, z, rw, rz = q; m = (w*.97, z+(rz-z)*.60); return [(w, s, z), (m[0], s, m[1]), (rw, s, rz), (-rw, s, rz), (-m[0], s, m[1]), (-w, s, z)]
    H = [hoop(q) for q in CAN]; v, f = rings(H, closed=False, caps=(False, False)); names = []
    for i in range(len(H)-1): names += ['skin']*5 if i == 2 else [('skin' if (j == 2 and i in (4, 5)) else 'glass') for j in range(5)]
    mesh('canopy', v, f, mats=names, closed=False, flip=True, angle=5)
    for i, h in enumerate(H):
        for a, b in zip(h, h[1:]): rod('frame', a, b, .026, seg=5)
        if i:
            for k, (a, b) in enumerate(zip(H[i-1], h)): rod('frame', a, b, .034 if k in (0, 5) else .026, seg=5)
    slab('back', [(-1.78, [(.60,.7),(.58,1.25),(.36,1.54),(-.36,1.54),(-.58,1.25),(-.60,.7)]), (-1.0, [(.62,.7),(.56,1.2),(.36,1.46),(-.36,1.46),(-.56,1.2),(-.62,.7)])], .05)
    for z0, s0, s1 in ((.10,-5.7,-4.3), (.42,-4.2,-1.9)): block('floor', s0, s1, -.46, .46, z0-.1, z0, .02, m='dark')
    pilot((0,-4.75,.68)); pilot((0,-2.75,1.24)); block('dash1', -5.55,-5.25,-.26,.26,.10,.46,.04, m='dark'); block('dash2', -3.95,-3.7,-.32,.32,.45,1.02,.04, m='dark')
    # hinges and handles of the two canopy doors, on the sill
    for s in (-5.05, -4.45, -3.3, -2.75): box('hinge', s-.05, s+.05, .60+.02*(s > -4), .67+.02*(s > -4), *((.26,.34) if s < -4 else (.52,.60)), both=True, m='steel')

    # equipment boxes along the lower sides, from under the front seat to behind the wing
    cheek = [(-6.05, [(.40,-.52),(.50,-.44),(.51,-.30),(.42,-.22)]), (-5.55, [(.44,-.70),(.76,-.55),(.80,-.18),(.58,-.02)]), (-4.95, [(.46,-.76),(.90,-.58),(.95,-.12),(.66,.08)]), (-3.0, [(.50,-.80),(1.00,-.58),(1.04,-.06),(.74,.18)]),
        (.10, [(.50,-.80),(1.00,-.56),(1.04,-.02),(.74,.22)]), (1.0, [(.42,-.66),(.88,-.44),(.90,.0),(.66,.22)]), (1.95, [(.30,-.40),(.56,-.24),(.57,.02),(.44,.14)])]
    slab('cheek', cheek, .05, both=True, angle=24)
    for s in (-4.6, -3.7): box('step', s-.13, s+.13, .98, 1.10, -.34, -.31, both=True, m='steel')
    bar('rail', [(1.00,-4.3,.02),(1.07,-4.25,.05),(1.07,-3.55,.08),(1.02,-3.5,.05)], .014, 4, both=True, m='steel')

    # the horn: grows out of the rotor pylon and reaches forward over the pilot
    tube('horn', [(-4.75,.03,.03,.03,2.02,2), (-4.45,.11,.09,.10,2.02,2), (-3.8,.19,.15,.17,1.98,2.1), (-2.9,.27,.21,.24,1.91,2.3), (-1.9,.37,.29,.50,1.80,2.7), (-.75,.43,.38,.70,1.72,2.9), (.5,.40,.34,.60,1.62,2.7), (1.8,.27,.20,.40,1.38,2.4), (2.9,.08,.06,.16,1.10,2)], ss=np.r_[-4.75,-4.6,-4.45,-4.1,-3.8,-3.35,-2.9,-2.4,-1.9,-1.35,-.75,-.1,.5,1.15,1.8,2.4,2.9], seg=24)
    ball('hornlens', (0,-4.73,2.02), (.075,.07,.075), 'lens', 12, 7)
    # air scoops beside the mast, and the drum that blinds heat seekers behind it
    slab('scoop', [(-1.75, [(.34,1.72),(.52,1.70),(.52,1.92),(.34,1.98)]), (-1.1, [(.34,1.70),(.55,1.68),(.55,1.92),(.34,2.0)]), (-.1, [(.30,1.66),(.42,1.64),(.42,1.76),(.30,1.84)])], .03, both=True)
    box('scoopmouth', -1.765, -1.74, .365, .495, 1.735, 1.905, both=True, m='black')
    lathe('jammer', (0,1.62,1.55), (0,1.62,1.98), [(0,.17),(.10,.17),(.12,.14),(.33,.14),(.35,.17),(.40,.16),(.43,.08)], 10, mats=['dark','dark','lens','dark','dark','dark'], angle=20)

    # nose: a drum with the cameras under the beak, the gun behind it
    lathe('neck', (0,-6.86,-.44), (0,-6.86,-.62), [(0,.20),(.18,.20)], 16, m='dark'); lathe('drum', (0,-6.86,-.56), (0,-6.86,-.98), [(0,.20),(.03,.245),(.36,.245),(.42,.18)], 18, angle=30)
    slab('face', [(-7.13, [(-.19,-.92),(.19,-.92),(.19,-.62),(-.19,-.62)]), (-6.95, [(-.225,-.94),(.225,-.94),(.225,-.60),(-.225,-.60)])], .03, m='dark')
    box('window', -7.142, -7.12, -.165, .015, -.89, -.65, m='lens'); box('window', -7.142, -7.12, .045, .165, -.75, -.65, m='lens'); box('window', -7.142, -7.12, .045, .165, -.89, -.79, m='lens')
    for s, x, z, d in ((-6.75,.34,-.16,1), (-6.75,-.34,-.16,-1)): lathe('warner', (x*.9,s,z), (x*1.22,s-.06,z), [(0,.075),(.07,.075),(.075,.055)], 10, mats=['dark','lens'])
    lathe('turret', (0,-4.7,-.86), (0,-4.7,-1.10), [(0,.32),(.08,.32),(.10,.27),(.24,.22)], 18, m='dark', angle=30)
    slab('cradle', [(-5.25, [(.10,-1.16),(.15,-1.16),(.15,-1.00),(.10,-1.00)]), (-4.45, [(.10,-1.24),(.17,-1.24),(.17,-.92),(.10,-.92)])], .02, m='dark', both=True); block('breech', -5.15,-4.35,-.10,.10,-1.19,-.98,.04, m='steel')
    bar('feed', [(.13,-4.5,-1.02),(.30,-4.42,-1.06),(.42,-4.3,-.96),(.42,-4.25,-.80)], .055, 4, m='metal')
    for i in range(3): a = i*2.094+.5; rod('barrel', (.05*math.cos(a),-5.1,-1.08+.05*math.sin(a)), (.05*math.cos(a),-6.55,-1.08+.05*math.sin(a)), .026, seg=6, m='steel')
    for s, r in ((-5.55,.092), (-6.05,.080), (-6.48,.088)): lathe('clamp', (0,s,-1.08), (0,s-.06,-1.08), [(0,r),(.06,r)], 12, m='dark')

    # engines on the shoulders. Their exhausts end in flat boxes with cooling vanes, turned up and out
    E = lambda s, w, h, z=1.0, x=1.02: [(px, s, pz) for px, pz in oval(w, h, h, z, 3.4, 24, x)]
    v, f = rings([E(-1.0,.20,.20), E(-1.45,.24,.24), E(-1.64,.31,.31), E(-1.60,.345,.345), E(-1.15,.41,.41), E(-.2,.43,.44), E(.8,.42,.43), E(1.35,.38,.40,1.02)]); mesh('engine', v, f, both=True, mats=['black']*48+['rim']*24+['skin']*(4*24)+['black','dark'], angle=40)
    lathe('spinner', (1.02,-1.56,1.0), (1.02,-1.0,1.0), [(0,.02),(.12,.09),(.5,.15)], 12, m='steel', both=True)
    def duct(s, w, h, x, z): return [(px, s, pz) for px, pz in poly([(x-w,z-h),(x+w,z-h),(x+w,z+h),(x-w,z+h)], .07, 2)]
    v, f = rings([duct(1.33,.33,.35,1.03,1.02), duct(1.62,.31,.33,1.08,1.05), duct(2.10,.29,.31,1.22,1.17), duct(2.42,.28,.30,1.35,1.29), duct(2.425,.25,.27,1.352,1.292), duct(2.0,.22,.24,1.18,1.14)]); mesh('exhaust', v, f, both=True, angle=30, mats=['skin']*24+['burnt']*24+['metal']*12+['black']*12+['black','black'])
    for dz in (-.13, 0, .13): slab('vane', [(2.12, [(x-.23,1.18+dz-.012),(x+.23,1.18+dz-.012),(x+.23,1.18+dz+.012),(x-.23,1.18+dz+.012)]) if s < 2.2 else (2.39, [(x-.255,1.285+dz-.012),(x+.255,1.285+dz-.012),(x+.255,1.285+dz+.012),(x-.255,1.285+dz+.012)]) for s, x in ((2.12,1.23), (2.39,1.342))], .004, m='burnt', both=True)
    for i in range(5): box('louvre', .02+i*.20,.13+i*.20,1.42,1.468-.004*i,.80,1.18, m='dark', both=True)
    for i in range(5): box('grille', 1.95+i*.13, 2.02+i*.13, -.24+i*.012, .24-i*.012, 1.10-i*.035, 1.20-i*.035, m='dark')

    # stub wings slope down, with our six-sided rocket pods and two missiles a side
    zz = lambda x: .06-(x-.7)*.09
    foil('stub', [(.6,-1.35,.05,zz(.6),.16,None),(2.72,-1.15,-.15,zz(2.72),.15,None)]); foil('stubtip', [(-.24,-1.0,-.1,0,.12,None),(.30,-.75,-.02,0,.10,None)], lambda u, s, t: (2.74+t, s, zz(2.74)+u))
    hexa = lambda r: [(r*math.cos(math.pi/6+i*math.pi/3), r*math.sin(math.pi/6+i*math.pi/3)) for i in range(6)]
    slab('pod', [(s, [(2.32+x, -.50+z) for x, z in hexa(r)]) for s, r in ((-1.72,.225),(-1.66,.25),(-.10,.25),(.12,.19))], .025, both=True, m='skin')
    for s in (-1.30, -.45): slab('band', [(s+d, [(2.32+x, -.50+z) for x, z in hexa(.262)]) for d in (0, .05)], .02, both=True, m='dark')
    for q in [(0,0)]+[(.128*math.cos(i*math.pi/3), .128*math.sin(i*math.pi/3)) for i in range(6)]:
        lathe('tubehole', (2.32+q[0],-1.70,-.50+q[1]), (2.32+q[0],-1.728,-.50+q[1]), [(0,.050),(.028,.050)], 8, m='black', both=True, caps=(False, True)); lathe('rocket', (2.32+q[0],-1.72,-.50+q[1]), (2.32+q[0],-1.80,-.50+q[1]), [(0,.032),(.05,.022),(.08,.004)], 6, m='store', both=True, caps=(False, False))
    for x in (1.55, 2.32): slab('pylon', [(s, [(x-w,zz(x)),(x+w,zz(x)),(x+w,-.30),(x-w,-.30)]) for s, w in ((-1.15,.02),(-.95,.05),(-.35,.05),(-.15,.02))], .02, both=True)
    block('rail', -1.25,-.1,1.33,1.77,-.36,-.28,.02, m='dark', both=True)
    for x in (1.40, 1.70):
        lathe('missile', (x,-1.75,-.46), (x,.0,-.46), [(0,.02),(.05,.06),(.14,.085),(.42,.085),(.47,.085),(1.6,.085),(1.72,.06)], 12, mats=['lens','lens','store','tip','store','dark'], both=True)
        for s0, s1, r in ((-.35,-.08,.19), (-1.12,-.98,.14)):
            for a in (.785, 2.356): c, q = r*math.cos(a), r*math.sin(a); n = np.array((-math.sin(a)*.007, 0, math.cos(a)*.007)); p4 = [(x-c,s0+.06,-.46-q),(x,s0-.04,-.46),(x+c,s0+.06,-.46+q),(x+c,s1,-.46+q),(x-c,s1,-.46-q)]; vv, ff = rings([[np.array(p)+n for p in p4], [np.array(p)-n for p in p4]]); mesh('mfin', vv, ff, 'dark', both=True)

    # wheels: two forward on trailing legs with a shock strut each, one under the tail
    slab('leg', [(-3.35, [(.80,-.72),(.98,-.72),(.98,-.50),(.80,-.50)]), (-2.95, [(.84,-1.12),(.97,-1.12),(.97,-.86),(.84,-.86)]), (-2.45, [(.86,-1.58),(.95,-1.58),(.95,-1.40),(.86,-1.40)])], .03, both=True)
    rod('sleeve', (.88,-2.12,-.62), (.90,-2.34,-1.06), .070, seg=10, m='dark', both=True); rod('piston', (.90,-2.32,-1.02), (.905,-2.50,-1.44), .042, seg=8, m='rim', both=True)
    rod('axle', (.88,-2.55,-1.50), (1.02,-2.55,-1.50), .055, seg=8, m='steel', both=True); wheel('wheel', (.98,-2.55,-1.50), (1.22,-2.55,-1.50), .34, 20, both=True)
    bar('brakeline', [(.83,-3.2,-.72),(.82,-2.9,-1.06),(.84,-2.6,-1.42)], .012, 4, m='black', both=True)
    slab('tailleg', [(6.35, [(-.07,.30),(.07,.30),(.07,.46),(-.07,.46)]), (6.93, [(-.045,-.52),(.045,-.52),(.045,-.40),(-.045,-.40)])], .02)
    for x in (-.10, .10): bar('fork', [(x*.4,6.90,-.44),(x,6.94,-.52),(x,7.0,-.72)], .022, 5, m='steel')
    lathe('tailwheel', (-.065,7.0,-.72), (.065,7.0,-.72), [(0,.08),(.0,.14),(.02,.17),(.11,.17),(.13,.14),(.13,.08)], 14, mats=['rim','tyre','tyre','tyre','rim'])

    # tail: a housing round the fan that grows into the boom in front and the fin above
    A = np.arange(44)*2*math.pi/44; prof = [(.15,0),(.19,.03),(.19,.20),(.13,.33),(-.13,.33),(-.19,.20),(-.19,.03),(-.15,0)]; cx, cs, cz = FAN; bump = lambda a, at, w: math.exp(-(((a-at+math.pi) % (2*math.pi)-math.pi)/w)**2)
    grow = lambda a: .92+.55*bump(a, 1.35, .42)+.85*bump(a, math.pi, .36)
    v, f = rings([[(cx+x, cs+math.cos(a)*(FAN_R+.03+r*grow(a)), cz+math.sin(a)*(FAN_R+.03+r*grow(a))) for x, r in prof] for a in [*A, A[0]]], caps=(False, False)); mesh('shroud', v, f, angle=30)
    for a in (.35, 1.40, 2.45, 3.50, 4.55, 5.60): rod('vane', (-.10,cs,cz), (-.10,cs+math.cos(a)*(FAN_R+.08),cz+math.sin(a)*(FAN_R+.08)), .040, .026, seg=6, m='dark')
    lathe('fanhub', (-.17,cs,cz), (.0,cs,cz), [(0,.10),(.05,.18),(.17,.18)], 16)
    foil('fin', [(0,7.55,8.85,0,.18,None),(1.25,8.55,9.25,0,.14,None),(1.40,8.85,9.28,0,.10,None)], lambda u, s, t: (t, s, cz+FAN_R+.15+u), both=False)
    foil('tailplane', [(.12,6.15,7.0,.62,.13,None),(1.62,6.40,7.0,.62,.12,None)]); foil('endplate', [(-.42,6.62,7.15,0,.10,None),(0,6.32,7.10,0,.12,None),(.62,6.85,7.35,0,.09,None)], lambda u, s, t: (1.64+t, s, .62+u))
    for i in range(9):
        a = i*2*math.pi/9; c, q = math.cos(a), math.sin(a); sec = lambda r, w, tw: [(cx+d*tw+k*.012, cs+c*r-q*d, cz+q*r+c*d) for d, k in ((-w,1),(w,1),(w,-1),(-w,-1))]
        v, f = rings([sec(.12,.07,.55), sec(FAN_R-.02,.085,.30)]); mesh('blade', v, f, 'blade', 'tail')
    lathe('spinner', (-.02,cs,cz), (.15,cs,cz), [(0,.15),(.10,.14),(.17,.06)], 14, m='steel', group='tail')

    # along the tail boom: the drive shaft's cover on top, a strake and an aerial on each side
    slab('spine', [(s, [(-w,z-.10),(w,z-.10),(w*.72,z+.07),(-w*.72,z+.07)]) for s, w, z in ((2.75,.06,.96),(3.0,.11,.97),(6.3,.09,.89),(6.75,.05,.86))], .025)
    for s in (3.35, 4.15, 4.95, 5.75): z = .97-(s-3.0)*.024; box('clasp', s, s+.05, -.115, .115, z-.10, z+.082, m='dark')
    slab('strake', [(s, [(.20,.37),(x,.35),(x,.385),(.20,.41)]) for s, x in ((3.6,.33),(4.4,.47),(6.2,.40),(6.6,.24))], .008, both=True)
    bar('aerial', [(.30,2.95,.74),(.44,3.0,.78),(.42,4.15,.77),(.28,4.2,.73)], .013, 4, both=True, m='black')
    foil('aerial', [(0,2.42,2.80,0,.08,None),(.34,2.70,2.90,0,.08,None)], lambda u, s, t: (t, s, .98+u), both=False, m='dark'); foil('aerial', [(0,2.9,3.3,0,.08,None),(.26,3.15,3.35,0,.08,None)], lambda u, s, t: (t, s, -.18-u), both=False, m='dark')
    bar('whip', [(.10,4.45,.92),(.10,4.55,1.05),(.13,5.15,1.75)], [.022,.012,.006], 4, m='black')
    block('flares', 3.0,3.62,.38,.47,.34,.66,.02, m='dark', both=True)
    for i in range(5):
        for j in range(3): box('flare', 3.045+i*.112, 3.13+i*.112, .46, .478, .375+j*.09, .445+j*.09, both=True, m='rim' if (i+j) % 4 else 'black')
    for q in (-1, 1): lathe('warner', (q*.17,7.0,.42), (q*.26,7.05,.42), [(0,.07),(.07,.07),(.075,.05)], 10, mats=['dark','lens'])

    # rotor: mast, the ring that tilts, hub and blades
    rx, rs, rz = ROTOR; rod('mast', (0,rs,1.9), (0,rs,rz), .11, m='metal', seg=12)
    lathe('collar', (0,rs,2.02), (0,rs,2.16), [(0,.36),(.05,.36),(.07,.30),(.14,.27)], 16, mats=['dark','dark','steel'])
    hub(ROTOR); blades(5, ROTOR, ROTOR_R, .46)
    ball('navr', (2.78,-.85,-.12), (.04,.09,.04), 'green', 8, 5); ball('navl', (-2.78,-.85,-.12), (.04,.09,.04), 'red', 8, 5)
    ball('beacon', (0,9.02,cz+FAN_R+.15+1.42), (.035,.10,.045), 'red', 8, 5); ball('beacon', (0,.6,-.84), (.05,.09,.05), 'red', 8, 5)
PIVOTS = {'rotor': ROTOR, 'tail': FAN}
