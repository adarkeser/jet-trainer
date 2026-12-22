# Rook: our own attack jet. Straight cranked wing, engines sunk into the shoulders, twin fins leaning inward.
from kit import *
SIZE, CENTER = 17.5, (0, -.4, .2)
HEAT = [((1.28, 5.4, .62), 2.6), ((-1.28, 5.4, .62), 2.6), ((0, -8.6, -.62), 1.0)]   # where it is hot: engines, gun
BODY = [(-9.25,.10,.08,.10,-.20,2.0), (-8.95,.33,.24,.28,-.19,2.1), (-8.3,.53,.42,.46,-.15,2.3), (-7.2,.70,.60,.63,-.09,2.5), (-6.0,.80,.66,.74,-.04,2.7), (-4.6,.87,.70,.82,0,2.8), (-2.8,.93,.82,.86,.02,2.8),
 (-1.0,.98,.90,.86,.04,2.8), (1.5,.95,.88,.80,.07,2.7), (3.6,.84,.80,.64,.12,2.6), (5.6,.64,.62,.44,.18,2.4), (7.4,.42,.42,.28,.24,2.2), (8.5,.24,.24,.16,.28,2.0), (8.85,.08,.08,.06,.30,2.0)]
CAN = [(-6.75,.05,.06,.30,.56,2.0), (-6.4,.27,.27,.32,.58,2.0), (-5.8,.46,.52,.35,.60,2.1), (-5.1,.56,.72,.38,.62,2.1), (-4.3,.59,.78,.40,.64,2.1), (-3.5,.55,.68,.40,.70,2.1), (-2.8,.44,.42,.40,.76,2.0), (-1.9,.24,.16,.40,.80,2.0), (-1.2,.06,.02,.40,.84,2.0)]
def le(x): return np.where(np.abs(x) < 3.3, -1.75+(np.abs(x)-.8)*.10, -1.50+(np.abs(x)-3.3)*.24)
def te(x): return np.where(np.abs(x) < 3.3, 2.45, 2.45-(np.abs(x)-3.3)*.20)
def zw(x): return -.36+max(0, x-3.3)*.085
def sec(x, hinge=None, th=.125): a, b = float(le(x)), float(te(x)); return (x, a, b, zw(x), th, a+hinge*(b-a) if hinge else None)
CANT = math.radians(-14)  # fins lean toward each other
def fin(u, s, t): return (2.55+u*math.sin(CANT)+t*math.cos(CANT), s, .32+u*math.cos(CANT)-t*math.sin(CANT))
PANELS = {'s': [-8.3,-7.35,-6.9,-2.1,-1.0,.6,2.0,3.5,5.0,6.4,7.6], 'x': [2.1,3.3,4.6,5.75,7.1], 'z': [-.30,.42]}
def build():
    tube('body', BODY, np.r_[np.linspace(-9.25,-8.3,8), np.linspace(-8.1,8.4,46), 8.65, 8.85], 48)
    # canopy: one front arch and one rear arch between the panes
    ss = np.r_[np.linspace(-6.75,-6.0,6), -5.72,-5.62, np.linspace(-5.3,-3.3,8), -3.12,-3.0,-2.6,-2.2,-1.7,-1.2]
    def pane(i, j): return 'skin' if i == 6 or i >= 14 else 'glass'
    R = [[(x, s, z) for x, z in oval(*table(CAN, s), 48)[:25]] for s in ss]; v, f = rings(R, closed=False, caps=(False, False)); mesh('canopy', v, f, mats=[pane(i, j) for i in range(len(R)-1) for j in range(24)], closed=False, flip=True, angle=60)
    for q in (1, -1):  # sill rail
        W = []
        for s in np.linspace(-6.7, -2.25, 24): w, t, b, z, n = table(CAN, s); W.append([(q*(w-.05), s, z+.04), (q*(w+.03), s, z+.04), (q*(w+.07), s, z-.12), (q*(w-.05), s, z-.12)])
        v, f = rings(W); mesh('sill', v, f)
    block('tub', -6.0, -3.0, -.42, .42, .30, .69, .04, m='dark'); crew((0,-4.62,1.12)); block('dash', -5.75,-5.35,-.30,.30,.66,.90,.05, m='dark')
    # chin gun: a short twin barrel in a fairing
    tube('gun', [(-8.75,.10,.09,.10,-.58,2), (-8.4,.20,.16,.15,-.58,2.2), (-7.0,.24,.16,.16,-.60,2.4), (-5.6,.05,.05,.05,-.62,2)], seg=20)
    for x in (-.065, .065): lathe('barrel', (x,-8.6,-.58), (x,-9.45,-.58), [(0,.05),(.72,.05),(.74,.062),(.85,.062),(.85,.034),(.6,.034)], 12, mats=['steel']*3+['black']*2)
    # shoulder engines: squarish intake above the wing root, round nozzle behind
    def nac(s, w, h, x, z, n, d=0): return [(px, s+d*(pz-z), pz) for px, pz in oval(w, h, h, z, n, 36, x)]
    R = [nac(-.20,.33,.31,1.33,.63,4,-.30), nac(-1.0,.36,.34,1.33,.63,4.2,-.35), nac(-1.62,.42,.40,1.34,.63,4.2,-.40), nac(-1.68,.455,.435,1.34,.63,4.2,-.40), nac(-1.60,.48,.46,1.34,.63,4.2,-.40), nac(-1.1,.53,.51,1.33,.63,4,-.25), nac(-.2,.58,.55,1.32,.63,3.6),
         nac(1.2,.62,.58,1.31,.63,3.1), nac(2.8,.62,.58,1.30,.63,2.7), nac(4.0,.57,.55,1.29,.62,2.3), nac(4.9,.51,.51,1.28,.62,2.05), nac(5.0,.49,.49,1.28,.62,2)]
    v, f = rings(R, caps=(True, True)); mesh('nacelle', v, f, both=True, mats=['black' if i < 2 else 'skin' for i in range(len(R)-1) for _ in range(36)]+['black','black'], angle=40)
    lathe('nozzle', (1.28,4.8,.62), (1.28,6.0,.62), [(0,.47),(.25,.475),(.7,.43),(.92,.385),(.93,.36),(.6,.38),(.25,.34)], 28, mats=['steel','metal','metal','metal','dark','black'], both=True, angle=25)
    for x in (1.95,): foil('strake', [(.0,-.9,2.6,0,.05,None), (.16,.4,2.75,0,.06,None)], lambda u, s, t: (1.34+t, s, 1.17+u))
    slab('fillet', [(s, [(.6,.95-k), (1.5,.95-k), (1.5,.0), (.6,.0)]) for s, k in ((-1.0,.30),(-.4,.06),(1,.02),(3,.05),(4.4,.25),(5.4,.55))], .08, both=True)
    # wing
    foil('wing_root', [sec(.7), sec(1.5)]); foil('wing_in', [sec(1.5,.74), sec(3.3,.74), sec(4.6,.74)], joint='flap'); foil('wing_out', [sec(4.6,.74), sec(7.1,.74)], joint='aileron')
    a, b = float(le(7.1)), float(te(7.1)); foil('wing_tip', [sec(7.1), (7.75,a+.30,b-.10,zw(7.75),.115,None), (7.98,a+.75,b-.30,zw(7.98)-.02,.10,None)])
    for x in (2.4, 3.7, 5.3): slab('pylon', [(s, [(x-w, zw(x)-.02), (x+w, zw(x)-.02), (x+w, zw(x)-d), (x-w, zw(x)-d)]) for s, w, d in ((-.55,.02,.10),(-.2,.05,.20),(1.4,.05,.20),(1.9,.02,.08))], .02, both=True)
    for x in (3.7,): lathe('pod', (5.3,-1.0,-.52), (5.3,1.5,-.52), [(0,.05),(.05,.13),(.35,.185),(1.9,.185),(2.5,.10)], 18, m='store', both=True)
    # gear fairings under the wing, wheels peeking out
    tube('gearpod', [(-1.9,.06,.06,.06,-.42,2),(-1.3,.20,.20,.22,-.46,2.3),(.6,.25,.22,.28,-.48,2.5),(2.0,.16,.16,.16,-.44,2.2),(2.8,.03,.03,.03,-.40,2)], seg=24, x=1.95, both=True)
    rod('wheel', (1.86,.55,-.62), (2.04,.55,-.62), .29, seg=22, m='tyre', both=True)
    # tail: the fins stand on the tailplane, its tips reach past them
    foil('tail_root', [(.1,6.45,8.55,.32,.10,None), (.45,6.5,8.55,.32,.10,None)]); foil('tailplane', [(.45,6.5,8.55,.32,.10,7.75), (3.75,7.05,8.55,.32,.09,7.85)], joint='stab'); foil('tail_tip', [(3.75,7.05,8.55,.32,.09,None), (3.98,7.45,8.45,.32,.09,None)])
    foil('fin_low', [(-.55,7.1,8.45,0,.09,None), (.2,6.35,8.7,0,.09,None)], fin); foil('fin', [(.2,6.35,8.7,0,.09,7.95), (2.15,7.55,9.15,0,.08,8.55)], fin, joint='rudder'); foil('fin_top', [(2.15,7.55,9.15,0,.08,None), (2.42,7.98,9.15,0,.08,None)], fin)
    # small things
    rod('probe', (.40,-8.45,.0), (.47,-9.35,.02), .014, seg=8, m='steel'); foil('aerial', [(0,.2,.75,0,.10,None),(.34,.48,.80,0,.10,None)], lambda u, s, t: (t, s, .92+u), both=False); foil('aerial2', [(0,-3.6,-3.1,0,.10,None),(.26,-3.35,-3.05,0,.10,None)], lambda u, s, t: (t, s, -.80-u), both=False)
    ball('navr', (8.0,.55,zw(7.98)-.02), (.04,.15,.035), 'green'); ball('navl', (-8.0,.55,zw(7.98)-.02), (.04,.15,.035), 'red')
PIVOTS = {}
