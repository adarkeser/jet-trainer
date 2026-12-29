# Wren: our own scout helicopter, with the proportions of a real light scout. A glass egg on skids that tapers into a short boom, and a T-shaped tail.
from kit import *
SIZE, CENTER = 8.6, (0, .7, .2)
HEAT = [((0, 1.55, .35), 1.3), ((0, -.35, 1.35), .7), ((1.35, -1.5, -.62), .5), ((-1.35, -1.5, -.62), .5)]
ROTOR, ROTOR_R = (0, -.35, 1.70), 4.25
FAN, FAN_R = (-.28, 4.72, .56), .60
EGG = [(-2.62,.05,.05,.05,-.22,2), (-2.5,.28,.24,.24,-.22,2.05), (-2.2,.52,.48,.42,-.20,2.1), (-1.7,.75,.77,.60,-.15,2.2), (-1.1,.85,.97,.72,-.10,2.3), (-.4,.86,1.03,.77,-.06,2.35), (.3,.76,.90,.72,-.01,2.3), (1.0,.56,.62,.52,.10,2.2), (1.7,.36,.36,.32,.25,2.1), (2.3,.23,.22,.20,.36,2.05), (2.75,.165,.16,.15,.41,2)]
BOOM = [(2.3,.17,.17,.17,.38,2), (3.2,.14,.14,.14,.44,2), (4.6,.10,.10,.10,.53,2), (5.0,.08,.08,.08,.56,2), (5.12,.03,.03,.03,.57,2)]
PANELS = {'s': [.30,1.32,2.2,3.55,4.1], 'x': [], 'z': []}
# What the paint draws on the skin, see hornbill.py
HATCH = [('S',.40,1.18,-.48,.14,'hatch',.3,1), ('S',.42,.98,.27,.52,'vent',.2,1), ('S',.10,.26,-.18,.10,'hatch',.6,1), ('S',-.92,-.16,-.80,-.52,'hatch',.5,1), ('S',.42,.95,-.76,-.58,'hatch',.2,.8), ('S',1.42,1.70,.12,.40,'hatch',.1,.5),
    ('S',-.72,-.02,1.0,1.19,'hatch',.1,.4), ('S',.12,.62,.90,1.05,'vent',.05,.4), ('T',-.85,-.45,.26,.42,'hatch',.18,.5), ('B',-1.5,-.7,.0,.26,'hatch',0,.4), ('B',-.4,.4,.0,.24,'hatch',0,.4)]
CREAM, WARN = (.46,.47,.44), (.55,.06,.035)
TEXT = [('WREN','S',3.42,.45,.10,CREAM,.02,.2), ('12','S',4.72,.19,.17,CREAM,0,.1), ('12','S',.79,-.17,.20,CREAM,.3,1)]
SEG = 48
def build():
    ss = np.r_[-2.62, -2.5, -2.35, -2.12, np.linspace(-1.85,-1.12,5), -1.04, np.linspace(-.80,-.05,5), .04, np.linspace(.3,2.75,9)]
    # j counts round the ring from the right side over the top: 12 is the roof, 36 the belly
    def pane(i, j):
        k = min((j-12) % SEG, (11-j) % SEG); s = (ss[i]+ss[i+1])/2   # cells from the roof line
        if s < -1.12: return 'skin' if k < 1 or k >= 17 else 'glass'
        if -1.04 < s < -.05: return 'glass' if 3 <= k <= 13 else 'skin'
        return 'skin'
    R = [[(x, s, z) for x, z in oval(*table(EGG, s), SEG)] for s in ss]; v, f = rings(R); m = [pane(i, j) for i in range(len(R)-1) for j in range(SEG)]+['skin','skin']; mesh('egg', v, f, mats=m, angle=50)
    # the inside wall, so you do not look through the far side. Only as far back as the bulkhead lets you see
    I = [[(x*.975, s, z*.975) for x, s, z in r] for r in R]; n = len(R[0]); vi = [p for r in I for p in r]; fi = [f[i*n+j] for i in range(len(R)-1) for j in range(n) if m[i*n+j] == 'skin' and ss[i] < .1]; mesh('liner', vi, fi, 'dark', closed=False, flip=True)
    block('floor', -1.55, .0, -.50, .50, -.62, -.55, .02, m='dark'); block('dash', -1.90,-1.65,-.28,.28,-.46,-.10,.05, m='dark'); block('bulkhead', .02,.10,-.56,.56,-.55,.62,.05, m='dark')
    for x in (-.36, .36): pilot((x,-.78,.42))
    # raised frames round the windscreen and the doors, with handles and hinges
    P = lambda i, j, q=1.006: tuple(np.array(R[i][j % SEG])*(q, 1, q)); i0, i1 = 9, 14
    for j0, j1 in ((-1, 9),): 
        loop = [P(i0, j) for j in range(j0, j1+1)]+[P(i, j1) for i in range(i0+1, i1)]+[P(i1, j) for j in range(j1, j0-1, -1)]+[P(i, j0) for i in range(i1-1, i0-1, -1)]
        bar('doorframe', loop, .017, 4, both=True, m='dark')
    bar('screenframe', [P(8, j, 1.004) for j in range(-5, 12)], .015, 4, both=True, m='dark')
    bar('sillframe', [P(i, -5, 1.004) for i in range(1, 9)], .013, 4, both=True, m='dark')
    for s, z in ((-.98,.34), (-.98,-.32)): x = [abs(p[0]) for p in R[i0] if abs(p[2]-z) < .08][0]; box('hinge', s-.05, s+.05, x-.01, x+.035, z-.035, z+.035, both=True, m='steel')
    box('handle', -.24, -.10, .845, .880, -.33, -.30, both=True, m='metal')

    # roof: gearbox fairing with a scoop on each side, a wire cutter in front of it
    tube('fairing', [(-1.35,.05,.04,.10,.82,2), (-1.0,.20,.15,.25,.87,2.3), (-.35,.30,.35,.40,.91,2.7), (.5,.27,.28,.40,.85,2.6), (1.3,.17,.14,.30,.68,2.3), (2.1,.05,.04,.1,.53,2)], ss=np.r_[-1.35,-1.2,-1.0,-.7,-.35,.1,.5,.9,1.3,1.7,2.1], seg=22)
    slab('scoop', [(-.98, [(.17,.83),(.42,.80),(.42,1.00),(.19,1.06)]), (-.35, [(.20,.82),(.47,.76),(.46,1.00),(.24,1.10)]), (.75, [(.14,.70),(.26,.66),(.25,.78),(.16,.84)])], .03, both=True)
    box('scoopmouth', -.995, -.97, .20, .395, .835, .985, both=True, m='black')
    plate('cutter', [(0,-1.42,.76),(0,-1.06,.94),(0,-1.10,1.16),(0,-1.20,1.14)], .018, m='dark'); plate('cutter', [(0,-2.36,-.66),(0,-2.12,-.70),(0,-2.10,-.93),(0,-2.20,-.90)], .018, m='dark')
    # exhaust under the boom root, with a burnt lip
    lathe('exhaust', (0,1.30,.05), (0,2.02,-.05), [(0,.17),(.34,.195),(.36,.215),(.42,.215),(.44,.20),(.72,.215),(.73,.185),(.35,.16)], 18, mats=['metal','steel','steel','steel','burnt','burnt','black'], angle=30)

    # boom: shaft cover on top, clamps, gearbox, and a T tail with small end plates
    tube('boom', BOOM, ss=np.r_[2.3,2.75,3.2,3.9,4.6,5.0,5.12], seg=18)
    slab('spine', [(s, [(-w,z-.06),(w,z-.06),(w*.7,z+.035),(-w*.7,z+.035)]) for s, w, z in ((2.55,.03,.55),(2.8,.055,.57),(4.10,.040,.615),(4.30,.02,.61))], .015)
    for s, r in ((2.95,.153), (4.15,.119)): z = .38+(s-2.3)*.065; lathe('clamp', (0,s,z), (0,s+.05,z), [(0,r),(.05,r)], 16, m='dark')
    foil('fin', [(0,4.28,4.98,0,.15,None),(.80,4.76,5.16,0,.12,None),(.88,4.84,5.16,0,.09,None)], lambda u, s, t: (t, s, .54+u), both=False)
    foil('plane', [(0,4.70,5.14,1.38,.12,None),(.84,4.79,5.14,1.38,.10,None)])
    foil('plate', [(-.20,4.88,5.17,0,.09,None),(0,4.72,5.20,0,.10,None),(.26,4.93,5.24,0,.08,None)], lambda u, s, t: (.85+t, s, 1.38+u))
    foil('ventral', [(0,4.32,4.92,0,.13,None),(.56,4.74,5.10,0,.10,None)], lambda u, s, t: (t, s, .47-u), both=False); bar('bumper', [(0,4.80,-.07),(0,5.02,-.17),(0,5.24,-.19)], .020, 6, m='steel')
    ball('gearbox', (-.03,4.72,.56), (.12,.16,.115), 'dark', 12, 7); rod('fanshaft', (-.02,4.72,.56), (-.28,4.72,.56), .05, seg=10, m='steel')
    cx, cs, cz = FAN
    for i in range(4):
        a = i*math.pi/2; c, q = math.cos(a), math.sin(a); sec = lambda r, w: [(cx+d*.25+k*.01, cs+c*r-q*d, cz+q*r+c*d) for d, k in ((-w,1),(w,1),(w,-1),(-w,-1))]
        v, f = rings([sec(.05,.04), sec(.16,.065), sec(FAN_R-.20,.065), sec(FAN_R-.10,.065), sec(FAN_R,.055)]); mesh('blade', v, f, group='tail', mats=[n for n in ('steel','blade','tip','blade') for _ in range(4)]+['steel','blade'])
        bar('link', [(cx-.10, cs+c*.03-q*.05, cz+q*.03+c*.05), (cx-.02, cs+c*.15-q*.07, cz+q*.15+c*.07)], .010, 4, m='metal', group='tail')
    lathe('fanhub', (cx+.05,cs,cz), (cx-.12,cs,cz), [(0,.07),(.10,.07),(.12,.05),(.17,.035)], 12, mats=['dark','metal','metal'], group='tail')

    # skids: legs that spring out of the belly, long tubes with turned-up toes, wear plates and steps
    bar('skid', [(.98,-2.62,-1.20),(.98,-2.50,-1.33),(.98,-2.28,-1.45),(.98,-1.95,-1.515),(.98,1.18,-1.515),(.98,1.38,-1.495)], [.034,.043,.046,.047,.047,.038], 9, both=True, m='skin')
    for s, back in ((-1.35, -.10), (.50, .08)):
        bar('leg', [(.36,s,-.80),(.58,s,-.90),(.78,s+back*.5,-1.05),(.92,s+back,-1.28),(.98,s+back,-1.50)], [.066,.062,.056,.050,.046], 8, both=True)
        lathe('saddle', (.98,s+back-.09,-1.515), (.98,s+back+.09,-1.515), [(0,.060),(.18,.060)], 9, m='dark', both=True); slab('root', [(s-.16, [(.24,-.86),(.46,-.80),(.44,-.60),(.24,-.62)]), (s+.16, [(.24,-.86),(.46,-.80),(.44,-.60),(.24,-.62)])], .03, both=True)
    for s in (-1.75, -.55, .85): box('shoe', s-.20, s+.20, .945, 1.015, -1.565, -1.55, both=True, m='steel')
    box('step', -1.14, -.62, .90, 1.10, -1.235, -1.215, both=True, m='steel'); bar('stepstay', [(.94,-1.42,-1.29),(1.0,-1.12,-1.23)], .014, 4, both=True, m='steel'); bar('stepstay', [(1.0,-.64,-1.23),(.96,-.30,-1.50)], .014, 4, both=True, m='steel')

    # planks with a small gun inside and a seven-tube pod outside
    slab('plank', [(s, [(x0,-.51),(1.76,-.51),(1.76,-.435),(x0,-.435)]) for s, x0 in ((-.80,.6),(-.10,.6))], .025, both=True); bar('brace', [(.62,-.45,-.74),(1.36,-.45,-.52)], .026, 6, both=True, m='steel')
    box('grip', -.72, -.18, .95, 1.62, -.437, -.428, both=True, m='pad')
    lathe('pod', (1.58,-1.27,-.66), (1.58,.35,-.66), [(0,.135),(.03,.158),(1.45,.158),(1.62,.09)], 18, both=True, angle=30)
    for s in (-.95, -.20): lathe('band', (1.58,s,-.66), (1.58,s+.04,-.66), [(0,.168),(.04,.168)], 14, m='dark', both=True)
    for q in [(0,0)]+[(.092*math.cos(i*math.pi/3), .092*math.sin(i*math.pi/3)) for i in range(6)]:
        lathe('hole', (1.58+q[0],-1.25,-.66+q[1]), (1.58+q[0],-1.278,-.66+q[1]), [(0,.036),(.028,.036)], 8, m='black', both=True, caps=(False, True)); lathe('rocket', (1.58+q[0],-1.27,-.66+q[1]), (1.58+q[0],-1.33,-.66+q[1]), [(0,.023),(.035,.017),(.06,.003)], 6, m='store', both=True, caps=(False, False))
    block('gunbody', -.92,-.30,1.075,1.265,-.745,-.55,.04, m='steel', both=True); lathe('motor', (1.17,-.34,-.645), (1.17,.06,-.645), [(0,.075),(.30,.075),(.34,.05),(.40,.05)], 10, m='dark', both=True)
    for i in range(6): a = i*math.pi/3; c, q = .042*math.cos(a), .042*math.sin(a); rod('barrel', (1.17+c,-.9,-.645+q), (1.17+c,-1.72,-.645+q), .015, seg=5, m='steel', both=True)
    for s, r in ((-1.02,.072), (-1.36,.062), (-1.64,.066)): lathe('clamp', (1.17,s,-.645), (1.17,s-.045,-.645), [(0,r),(.045,r)], 12, m='dark', both=True)
    bar('feed', [(1.09,-.62,-.66),(.98,-.58,-.74),(.86,-.52,-.72),(.72,-.46,-.60)], .045, 4, m='metal', both=True)

    # under the chin: the camera ball in its fork, landing lamps, probes. Lamps on the sides, aerials on the boom
    lathe('chinneck', (0,-1.95,-.68), (0,-1.95,-.84), [(0,.15),(.10,.15),(.16,.11)], 14, m='dark'); ball('sensor', (0,-1.96,-.96), (.15,.15,.15), 'skin', 16, 9)
    for q in (-1, 1): box('fork', -2.01, -1.90, q*.148-.014, q*.148+.014, -1.0, -.80, m='dark')
    lathe('eye', (.035,-2.06,-.96), (.035,-2.125,-.965), [(0,.075),(.05,.075),(.052,.058),(.056,.02)], 12, mats=['dark','dark','lens']); lathe('eye', (-.075,-2.05,-.94), (-.08,-2.105,-.945), [(0,.036),(.05,.036),(.052,.01)], 8, mats=['dark','lens'])
    lathe('lamp', (.30,-1.90,-.60), (.31,-2.06,-.71), [(0,.085),(.14,.085),(.15,.07),(.155,.01)], 12, mats=['dark','rim','lens'], both=True)
    bar('probe', [(.12,-2.42,-.44),(.12,-2.52,-.50),(.12,-2.80,-.50)], [.014,.012,.009], 4, m='metal', both=True)
    foil('aerial', [(0,2.86,3.12,0,.08,None),(.25,3.04,3.20,0,.08,None)], lambda u, s, t: (t, s, .58+u), both=False, m='dark'); bar('whip', [(.04,3.72,.56),(.05,3.78,.64),(.07,4.12,1.10)], [.018,.010,.005], 4, m='black')
    ball('beacon', (0,3.42,.635), (.035,.06,.04), 'red', 8, 5)

    # rotor: mast, the ring that tilts, hub and blades
    rs, rz = ROTOR[1:]; rod('mast', (0,rs,1.10), (0,rs,rz), .055, m='metal', seg=10); lathe('collar', (0,rs,1.17), (0,rs,1.45), [(0,.21),(.06,.21),(.08,.14),(.20,.13),(.21,.17),(.28,.16)], 14, mats=['dark','dark','steel','steel','steel'], angle=30)
    hub(ROTOR, k=.60, low=.27); blades(5, ROTOR, ROTOR_R, .25, .60)
    ball('navr', (.90,-.2,-.42), (.03,.07,.03), 'green', 8, 5); ball('navl', (-.90,-.2,-.42), (.03,.07,.03), 'red', 8, 5)
PIVOTS = {'rotor': ROTOR, 'tail': FAN}
