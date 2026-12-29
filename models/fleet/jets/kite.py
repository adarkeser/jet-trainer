# Kite: the ghost that was never announced. Bent wings, a forked tail, no fins. Mirror-bright rust-red metal, like a red kite in low sun.
from shape import *
from parts import *
import paint as P
LINE = [(0,-8.0,.55),(.80,-6.6,.55),(1.50,-4.2,.55),(1.85,-1.9,.55),(5.45,2.35,.50),(5.65,3.15,.35),(4.75,3.75,.45),(2.35,1.65,.5),(1.55,3.4,.45),(2.45,6.9,.40),(2.15,7.35,.35),(.62,5.25,.45),(0,5.75,.4)]
can = Canopy(-6.1,-2.35, curve((-6.1,0),(-5.5,.35),(-4.6,.54),(-3.8,.52),(-3.0,.30),(-2.35,0)), curve((-6.1,0),(-5.3,.34),(-4.4,.58),(-3.6,.52),(-2.9,.24),(-2.35,0)), eye=-4.30)
W = wing(((0,-4.2),(5.5,2.4)), curve((0,5.6),(1.5,4.2),(2.35,2.2),(4.75,4.0),(5.7,4.2)), (.085,.090))
spine_h = curve((-8,.02),(-6.8,.38),(-5,.72),(-3,.95),(-1,1.0),(1.5,.80),(4,.42),(5.75,.10)); spine_w = curve((-8,.15),(-6.6,.95),(-4.5,1.50),(-2,1.75),(1,1.55),(4,1.15),(5.75,.75)); tr = Trough(0,.52,2.95,lambda s: .16-.035*(s-3),5.8)
fork = lambda x, s: .17*bell((x-(1.05+.31*(s-3.2)))/.62,.1)*smooth(2,4,s)
def base(x, s): return smax(spine_h(s)*dome(x/spine_w(s),2.3,.95), W(x,s), fork(x,s), k=3)
cowl = Cowl(base, [(0,-1.75),(.48,-1.12),(.92,-1.6),(1.02,1.0),(0,2.4)], 3, curve((-1.8,.52),(-.6,.44),(2.4,.0)), .32, 2.0)
def up(x, s): return tr(base(x,s)+can(x,s), x, s)
def top_(x, s): return tr(cowl(x,s), x, s)
def lo(x, s): return smax(curve((-8,.02),(-6.5,.42),(-4,.64),(0,.58),(3,.34),(5.75,.06))(s)*dome(x/(spine_w(s)*1.12),2.8,.9), W(x,s)*.6, fork(x,s), k=3)
def camber(x, s): a = np.maximum(x-1.4,0); q = x-3.55; return .30*(np.sqrt(a*a+.09)-.3)*(x < 99)-.49*(q+np.sqrt(q*q+.03))+0*s
body = Slab('body', LINE, up, lo, camber=camber, cut={'glass': (1, can.glass, None, 'smoke'), 'cowl': (1, cowl.poly, top_, 'skin'), **tr.hole}, creases=[can.edge, *cowl.creases, *tr.creases], fine=[(0,-7.7,.6),(2.2,7,.7)])
RUST, AMBER, UMBER, PALE = P.rgb('#d4683a'), P.rgb('#f0ac66'), P.rgb('#4a2018'), P.rgb('#d9d2c6')
def skin(p):
    x, s = np.abs(p.x), p.s; n = P.fbm(p.x, s, 1.4, 6, 4, 1.8); on = lambda v: smooth(-.012,.012,v)
    c = P.mix(np.broadcast_to(RUST, (*x.shape, 3)), AMBER, smooth(.45,.75,n)*.6); c = P.mix(c, PALE, smooth(-3.3,-6.4,s+.6*x+1.1*(n-.5))*.92)
    c = P.mix(c, UMBER, on(x-4.55-.35*(s-3.0)*0+.0)*on(s-1.18*x+4.0+.22)*.95)
    c = P.mix(c, UMBER, smooth(5.0,7.0,s+.5*(n-.5))*(x > .9)*.85); return P.mix(c, P.rgb('#5b2d22'), (1-smooth(.265,.275,p.d))*.85), .17+.10*(n-.3), .97, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]; T = lambda x: np.interp(x, [2.35,4.75], [1.65,3.75])
    for p in (top, bot):
        p.hem(.27, 1.0); p.flap([(2.55,T(2.55)-.40),(3.5,T(3.5)-.40),(3.5,T(3.5)-.95),(2.45,T(2.45)-1.05)]); p.flap([(3.62,T(3.62)-.40),(4.65,T(4.65)-.40),(4.65,T(4.65)-.90),(3.62,T(3.62)-.95)]); p.flap([(1.72,5.35),(2.08,6.75),(1.72,6.25),(1.38,5.25)])
        p.tiles(1.18,-1.18,(.46,.86),3 if p is top else 5,.95,amp=.13,width=.005,v=.42,where=lambda x, s: ((np.abs(x) > can.w(s)+.09)*(tr.mask(np.abs(x), s) < .1)) if p.side > 0 else x*0+1)    # small mirror tiles, each a slightly different shade
    top.tray(tr); top.frame(can, UMBER*.4); top.band(cowl.lip, .08, UMBER*.3, .9); top.block(cowl.poly); bot.bay(-2.6,1.8,.66,.35); bot.gear(0,-6.2,-4.1,.29); bot.gear(1.35,-1.0,1.0,.36)
    for p, a in ((top,.75), (bot,.55)): p.text('KT 19', 3.0,.62,.30, UMBER*.5, a); p.text('KT 19', -3.0,.62,.30, UMBER*.5, a)
body.grime = .4
def fit():
    cockpit(body, can); duct('intake', cowl.lip, over(body, top_), over(body), 2.0, (0,.38), .42); slot(body, tr); on_skin(body, [(4.75,1.62),(5.2,2.15)], .045, 'strip'); on_skin(body, [(.98,-5.8),(1.25,-4.9)], .045, 'strip'); nav(5.55,2.8, float(camber(np.array(5.55),0)), (.03,.13,.025)); probe(body, .30,-6.95)
def jet():
    glass('smoke', (.10,.07,.05), .72, .02, .95); return dict(slabs=[body], draw=draw, skin=skin, fit=fit, sky={'sun': 72, 'height': 7, 'seed': 9, 'exposure': .2}, views={'hero': ((-17, 15, 7.5), 58)}, size=15.5, floor=-2.6, depth=.7)
