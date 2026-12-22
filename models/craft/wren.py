# Wren: our own scout helicopter. A glass egg on skids, a slim boom and a Y-shaped tail.
from kit import *
from hornbill import blades
SIZE, CENTER = 9.2, (0, .9, .2)
HEAT = [((0, 1.55, .35), 1.3), ((0, -.35, 1.35), .7), ((1.35, -1.5, -.62), .5), ((-1.35, -1.5, -.62), .5)]
ROTOR, ROTOR_R = (0, -.35, 1.95), 4.25
FAN, FAN_R = (-.30, 5.55, .62), .68
EGG = [(-2.62,.05,.05,.05,-.22,2), (-2.5,.28,.24,.24,-.22,2.05), (-2.2,.52,.48,.42,-.20,2.1), (-1.7,.75,.77,.60,-.15,2.2), (-1.1,.87,.97,.72,-.10,2.3), (-.4,.90,1.05,.78,-.06,2.35), (.3,.80,.98,.74,-.02,2.3), (1.0,.55,.72,.55,.08,2.2), (1.6,.30,.40,.30,.24,2.1), (2.0,.17,.20,.17,.34,2)]
BOOM = [(1.3,.24,.26,.24,.30,2), (2.2,.15,.16,.16,.36,2), (4.0,.115,.12,.12,.46,2), (5.7,.09,.09,.09,.56,2), (6.0,.03,.03,.03,.58,2)]
PANELS = {'s': [.32,.95,1.55,2.4,3.3,4.2,5.0], 'x': [], 'z': [-.30,.62]}
SEG = 48
def build():
    ss = np.r_[-2.62, -2.5, -2.35, -2.12, np.linspace(-1.85,-1.12,5), -1.04, np.linspace(-.80,-.05,5), .04, np.linspace(.3,2.0,10)]
    # j counts round the ring from the right side over the top: 12 is the roof, 36 the belly
    def pane(i, j):
        k = min((j-12) % SEG, (11-j) % SEG); s = (ss[i]+ss[i+1])/2   # cells from the roof line
        if s < -1.12: return 'skin' if k < 1 or (k >= 17) else 'glass' if k != 9 or s < -9 else 'glass'
        if -1.04 < s < -.05: return 'glass' if 3 <= k <= 13 else 'skin'
        return 'skin'
    R = [[(x, s, z) for x, z in oval(*table(EGG, s), SEG)] for s in ss]; v, f = rings(R); m = [pane(i, j) for i in range(len(R)-1) for j in range(SEG)]+['skin','skin']; mesh('egg', v, f, mats=m, angle=50)
    # the inside wall, so you do not look through the far side
    I = [[(x*.975, s, z*.975) for x, s, z in r] for r in R]; n = len(R[0]); vi = [p for r in I for p in r]; fi = [f[i*n+j] for i in range(len(R)-1) for j in range(n) if m[i*n+j] == 'skin']; mesh('liner', vi, fi, 'dark', closed=False, flip=True)
    block('floor', -1.55, .0, -.50, .50, -.62, -.55, .02, m='dark'); block('dash', -1.90,-1.65,-.28,.28,-.46,-.10,.05, m='dark'); block('bulkhead', .02,.10,-.56,.56,-.55,.62,.05, m='dark')
    for x in (-.36, .36): crew((x,-.78,.42))
    # engine deck and mast fairing on the roof, exhaust under the boom root
    tube('fairing', [(-1.35,.05,.04,.10,.86,2), (-1.0,.20,.17,.25,.93,2.2), (-.35,.30,.42,.40,1.0,2.4), (.5,.28,.34,.40,.94,2.3), (1.3,.17,.16,.30,.72,2.1), (1.9,.05,.05,.1,.50,2)], seg=26)
    for x in (1,): block('intake', -.95,-.72,.16,.34,.96,1.12,.04, m='black', both=True)
    lathe('exhaust', (0,1.35,.02), (0,1.98,-.10), [(0,.17),(.35,.19),(.62,.19),(.63,.155),(.3,.15)], 20, mats=['metal','metal','metal','black'])
    # boom and the Y tail
    tube('boom', BOOM, seg=22); up = math.radians(48)
    foil('vee', [(.02,4.75,5.55,0,.12,None),(1.15,5.45,6.05,0,.10,None),(1.24,5.66,6.05,0,.09,None)], lambda u, s, t: (u*math.cos(up)-t*math.sin(up), s, .54+u*math.sin(up)+t*math.cos(up)))
    foil('ventral', [(0,4.8,5.6,0,.12,None),(.72,5.35,5.85,0,.10,None)], lambda u, s, t: (t, s, .50-u), both=False); rod('bumper', (0,5.45,-.20), (0,6.0,-.30), .025, m='steel')
    rod('fanshaft', (-.02,5.55,.62), (-.30,5.55,.62), .055, m='dark')
    cx, cs, cz = FAN
    for i in range(4):
        a = i*math.pi/2; c, q = math.cos(a), math.sin(a); sec = lambda r, w: [(cx+d*.25+k*.01, cs+c*r-q*d, cz+q*r+c*d) for d, k in ((-w,1),(w,1),(w,-1),(-w,-1))]
        v, f = rings([sec(.05,.04), sec(.16,.065), sec(FAN_R-.12,.065), sec(FAN_R,.055)]); mesh('blade', v, f, group='tail', mats=[n for n in ('steel','blade','tip') for _ in range(4)]+['steel','tip'])
    lathe('fanhub', (cx+.05,cs,cz), (cx-.09,cs,cz), [(0,.07),(.10,.07),(.14,.04)], 14, m='dark', group='tail')
    # skids
    P = [(.98,-2.45,-1.32), (.98,-2.25,-1.48), (.98,-1.9,-1.52), (.98,1.15,-1.52), (.98,1.35,-1.50)]
    for a, b in zip(P, P[1:]): rod('skid', a, b, .045, both=True, m='skin')
    for s in (-1.35, .50): rod('leg', (.42,s,-.70), (.80,s,-1.0), .05, both=True); rod('leg2', (.80,s,-1.0), (.98,s,-1.50), .05, .042, both=True)
    rod('step', (.98,-1.0,-1.30), (.98,.2,-1.30), .03, both=True, m='steel')
    # planks with a small gun inside and a seven-tube pod outside
    slab('plank', [(s, [(x0,-.50),(1.72,-.50),(1.72,-.44),(x0,-.44)]) for s, x0 in ((-.75,.6),(-.15,.6))], .02, both=True)
    lathe('pod', (1.58,-1.25,-.66), (1.58,.35,-.66), [(0,.12),(.06,.155),(1.45,.155),(1.6,.09)], 20, both=True)
    for q in [(0,0)]+[(.088*math.cos(i*math.pi/3), .088*math.sin(i*math.pi/3)) for i in range(6)]: lathe('hole', (1.58+q[0],-1.24,-.66+q[1]), (1.58+q[0],-1.262,-.66+q[1]), [(0,.034),(.022,.034)], 10, m='black', both=True)
    block('gunbody', -.95,.05,1.08,1.26,-.74,-.55,.04, m='steel', both=True)
    for i in range(6): a = i*math.pi/3; c, q = .042*math.cos(a), .042*math.sin(a); rod('barrel', (1.17+c,-.9,-.645+q), (1.17+c,-1.72,-.645+q), .015, seg=7, m='steel', both=True)
    lathe('clamp', (1.17,-1.55,-.645), (1.17,-1.60,-.645), [(0,.066),(.05,.066)], 14, m='dark', both=True)
    # sensor ball under the chin, aerials
    lathe('chinneck', (0,-1.95,-.68), (0,-1.95,-.86), [(0,.13),(.18,.12)], 16, m='dark'); ball('sensor', (0,-1.96,-.96), (.15,.15,.15), 'skin', 20); ball('pupil', (0,-2.09,-.97), (.08,.035,.08), 'lens', 14)
    foil('aerial', [(0,2.5,2.8,0,.08,None),(.28,2.7,2.88,0,.08,None)], lambda u, s, t: (t, s, .50+u), both=False)
    rod('mast', (0,ROTOR[1],1.30), (0,ROTOR[1],ROTOR[2]), .07, m='steel', seg=14); lathe('hub', (0,ROTOR[1],ROTOR[2]-.09), (0,ROTOR[1],ROTOR[2]+.12), [(0,.12),(.04,.20),(.14,.18),(.21,.05)], 20, m='dark', group='rotor'); blades(5, ROTOR, ROTOR_R, .25)
    ball('navr', (.90,-.2,-.42), (.03,.07,.03), 'green'); ball('navl', (-.90,-.2,-.42), (.03,.07,.03), 'red')
PIVOTS = {'rotor': ROTOR, 'tail': FAN}
