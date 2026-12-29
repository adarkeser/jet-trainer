# Swift: the fastest one. Needle nose, long sharp edges, two big engines. The metal is stained by heat where the air hits it.
from shape import *
from parts import *
import paint as P
LINE = [(0,-14.2,.30),(.42,-12.2,.30),(.78,-9.4,.32),(1.10,-5.8,.36),(1.55,-2.0,.45),(2.55,1.4,.55),(5.55,6.7,.45),(5.75,7.9,.35),(4.2,8.75,.4),(3.10,8.15,.16),(2.92,9.0,0),(1.02,9.0,.16),(.86,8.1,.3),(.45,9.5,.3),(0,8.7,.3)]
can = Canopy(-10.3,-5.9, curve((-10.3,0),(-9.6,.22),(-8.5,.40),(-7.4,.38),(-6.5,.20),(-5.9,0)), curve((-10.3,0),(-9.4,.22),(-8.3,.42),(-7.3,.38),(-6.5,.17),(-5.9,0)), eye=-8.25)
W = wing(((.9,-4.5),(5.6,6.7)), ((.9,9.6),(5.6,8.0)), (.040,.040)); EX = 1.97
spine_h = curve((-14.2,.02),(-12.5,.24),(-10,.45),(-7,.62),(-3,.72),(2,.62),(6,.40),(8.7,.10)); spine_w = curve((-14.2,.1),(-12,.50),(-9,.88),(-5,1.2),(0,1.35),(5,1.1),(8.7,.6))
pod = lambda s: smooth(-2.4,2.6,s)*(1-.26*smooth(4.5,9.,s))
def up(x, s): return smax(spine_h(s)*dome(x/spine_w(s),2.2,.9), W(x,s), .66*pod(s)*bell((x-EX)/1.42,.52), k=3.4)+can(x,s)
bh = curve((-14.2,.02),(-12,.22),(-9,.38),(-5,.46),(0,.50),(6,.34),(8.7,.08))
def lo(x, s): return smax(bh(s)*dome(x/(spine_w(s)*1.05),2.8,.8), W(x,s)*.7, .52*smooth(1.0,5.0,s)*bell((x-EX)/1.42,.52), k=3.4)
low = Cowl(lo, [(.98,-1.7),(2.0,.9),(3.05,3.0),(3.02,7.6),(.95,7.6),(.80,1.2)], 3, None, .15, flat=lambda x, s: curve((-2,1.05),(1,1.22),(4,1.02),(7.6,.50))(s))
body = Slab('body', LINE, up, lo, camber=lambda x, s: -.010*np.clip(x-2.6,0,9)**1.4, cut={'glass': (1, can.glass, None, 'amber'), 'low': (-1, low.poly, low, 'skin')}, creases=[can.edge], creases_lo=low.creases, fine=[(0,-13.8,.9)])
FIN = [(0,4.6,.25),(2.35,7.35,.25),(2.45,7.95,.25),(1.75,8.75,.25),(0,8.2,.25)]
fins = pair('fin', FIN, wing(((0,4.6),(2.4,7.4)), ((0,8.3),(2.4,8.4)), (.050,.045)), lambda q: tilt(3.12, .28, -16, q))
TI = P.rgb('#1b1c1f'); STAIN = [(0,P.rgb('#c9b48a')),(.13,P.rgb('#b0763a')),(.26,P.rgb('#7c3550')),(.40,P.rgb('#3c3c8c')),(.56,P.rgb('#2f6a92')),(.74,P.rgb('#30373d')),(1,TI)]
def stain(t):
    X = [a for a, _ in STAIN]; return np.stack([np.interp(t, X, [c[i] for _, c in STAIN]) for i in range(3)], -1).astype(np.float32)
def skin(p):
    x, s = np.abs(p.x), p.s; n = P.fbm(p.x, s, .55, 5, 4, 2.5)
    if not p.half: d = np.clip((s-4.6-1.17*x)/1.0, 0, 1); return stain(np.clip(d+.35*(n-.5)*(d < 1), .04, 1)), .30, .88, 0
    lead = np.min([seg_dist(np.stack([x, s], -1), a, b) for a, b, _ in body.segs[:7]], 0); reach = np.interp(s, [-14,-11,-5,0,7], [1.6,.75,.38,.55,1.05]); d = lead/reach+.40*(n-.5)
    if p.side < 0: d = np.minimum(d, 1.2*np.hypot((x-1.97)/1.1, np.clip(s-1.6*(x-2)-.6, 0, 9)/1.3)+.25*(n-.5)+np.where(s < 1.55*(x-2)+.6, 9, 0))
    hot = smooth(9.2,7.4,s)*0+np.clip(1-(9.1-s)/1.4,0,1)*(np.abs(x-EX) < 1.05); return P.mix(stain(np.clip(d, .03, 1)), P.rgb('#6b5a4a'), hot*(.35+.4*n)), .30+.10*(n-.5), .88, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]
    for p in (top, bot):
        p.hem(.24, 1.1); f = (np.abs(p.x) > 2.9)*(p.d > .30)*(p.s < 7.3)*(p.s > np.abs(p.x)*1.2-1.4); p.high += (.55*np.sin(p.x*2*math.pi/.17)*f).astype(np.float32); p.tone *= 1+.05*np.sin(p.x*2*math.pi/.17)*f   # ribs that let the hot metal grow
        p.flap([(3.35,8.02),(4.15,8.32),(5.35,7.62),(5.15,7.05),(3.35,7.40)])
    top.frame(can, TI*.4, .06); top.tiles(1.65,-1.2,(1.0,2.2),3,.55,where=lambda x, s: (np.abs(x) < 2.8)*(np.abs(x) > can.w(s)+.08)); bot.tiles(1.65,-1.2,(1.0,2.2),5,.55,where=lambda x, s: (np.abs(x) < 2.8))
    for s in (-12.9,-11.6,-4.4,-1.2,2.4,5.6): top.line([(0,s),(3.0,s+1.9)], .014); bot.line([(0,s),(3.0,s+1.9)], .014)
    top.fuel(-5.0, P.rgb('#b9a98a')); top.scatter(60,[1.65,-1.2],8,(.16,.36)); bot.bay(-3.6,2.2,.62,.35); bot.gear(0,-9.6,-6.6,.28); bot.gear(2.0,3.4,6.0,.42); bot.scatter(50,[1.65,-1.2],9,(.16,.36))
    top.text('SWIFT', 0,-12.7,.075, P.rgb('#d8c9a8'), .8); top.text('NO STEP', 2.95,3.2,.08, P.rgb('#d8c9a8'), .7, turn=-60); top.text('NO STEP', -2.95,3.2,.08, P.rgb('#d8c9a8'), .7, turn=60)
    for k in 'LR':
        for side in (1, -1): f = b.pages['fin'+k, side]; f.hem(.18,.9); f.line([(.15,7.6),(1.85,8.15)], .026); f.text('91', 1.05,7.0,.55, P.rgb('#d8c9a8'), .85, turn=90)
def fit():
    cockpit(body, can); duct('low', low.lip, under(body, low), under(body), 3.6, (1.95,-.35), .55); plug(body, 8.7, 1.12, 2.86)
    flat_nozzle(EX, 8.9, .02, .86, .40, .75, 3, .20, close=.72); on_skin(body, [(.88,-8.9),(1.02,-7.2)], .045, 'strip'); on_skin(body, [(4.8,5.62),(5.3,6.5)], .045, 'strip'); nav(5.68, 7.3, float(body.camber(np.array(5.6),0)), (.03,.15,.02)); probe(body, .22,-12.6)
def jet():
    glass('amber', (.34,.12,.02), .82, .03, .92); return dict(slabs=[body, *fins], draw=draw, skin=skin, fit=fit, sky={'sun': 78, 'height': 6, 'seed': 5, 'exposure': .3}, views={'hero': ((-17, 17, 8.5), 58)}, size=25, floor=-2.9)
