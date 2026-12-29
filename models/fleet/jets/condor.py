# Condor: the big long-range hunter. Three engines, no tail, two crew side by side. Black, with a condor's white collar and silver wing feathers.
from shape import *
from parts import *
import paint as P
LINE = [(0,-11.2,.5),(.62,-9.1,.5),(1.30,-7.2,.5),(4.45,-2.0,.6),(9.35,3.15,.6),(9.55,3.95,.4),(5.95,6.05,.55),(3.35,5.05,.5),(2.35,6.75,.45),(1.45,5.85,.4),(.72,7.05,.4),(0,6.25,.4)]
can = Canopy(-8.0,-3.9, curve((-8,0),(-7.3,.42),(-6.3,.72),(-5.4,.74),(-4.6,.48),(-3.9,0)), curve((-8,0),(-7.1,.36),(-6.0,.60),(-5.2,.56),(-4.5,.28),(-3.9,0)), eye=-6.05)
W = wing(((0,-7.6),(9.4,3.2)), curve((0,7.2),(3,6.6),(6,6.2),(9.5,4.1)), (.050,.052))
spine_h = curve((-11.2,.02),(-9.6,.36),(-8,.62),(-6,.84),(-3.5,1.0),(0,.95),(4,.60),(7.2,.12)); spine_w = curve((-11.2,.12),(-9.1,.75),(-7,1.45),(-4,2.0),(0,2.5),(4,2.5),(7,2.2))
t0, t1 = Trough(0,.50,3.95,lambda s: .16-.03*(s-4),7.2), Trough(1.42,.50,3.95,lambda s: .16-.03*(s-4),7.2)
def base(x, s): return smax(spine_h(s)*dome(x/spine_w(s), 2.6, 1.05), W(x, s), .72*smooth(-3,1,s)*(1-smooth(4,7.6,s))*bell(x/2.75,.62), k=3.4)
cowl = Cowl(base, [(0,-3.15),(.42,-2.62),(.88,-3.05),(1.02,.6),(0,2.2)], 3, curve((-3.2,.58),(-1.5,.46),(2.2,0)), .30, 2.0)
def up(x, s): return t1(t0(base(x, s)+can(x, s), x, s), x, s)
bh = curve((-11.2,.02),(-9.3,.36),(-6.5,.60),(-3,.70),(3,.62),(7,.08)); bw = curve((-11.2,.1),(-9,.7),(-6,1.4),(-3,2.0),(7,2.4))
def lo(x, s): return smax(bh(s)*dome(x/bw(s), 2.8, .9), W(x, s)*.7, k=3.2)
low = Cowl(lo, [(1.18,-4.9),(2.0,-4.2),(2.95,-2.95),(3.05,1.5),(2.6,5.0),(.9,5.0),(1.0,-2.0)], 3, None, .18, flat=lambda x, s: curve((-5,1.15),(-2,1.25),(2,1.05),(5,.32))(s))
body = Slab('body', LINE, up, lo, camber=lambda x, s: -.018*np.clip(x-3, 0, 9)**1.4, cut={'glass': (1, can.glass, None, 'gold'), 'cowl': (1, cowl.poly, cowl, 'skin'), 'low': (-1, low.poly, low, 'skin'), **t0.hole, **t1.hole}, creases=[can.edge, *cowl.creases, *t0.creases, *t1.creases], creases_lo=low.creases, fine=[(0,-11,.6)])
INK, COAL, SILVER, WHITE = P.rgb('#121417'), P.rgb('#24282c'), P.rgb('#a5adb0'), P.rgb('#d8dad6')
def skin(p):
    x, s = np.abs(p.x), p.s; c = np.broadcast_to(COAL if p.side > 0 else P.rgb('#3a4045'), (*x.shape, 3)); rough, metal = .36, .50
    if p.side > 0:
        # wing feathers: silver blades that start on a slanted line and end in points before the back edge
        u = s-1.05*x; k = np.floor((x-3.3)/.62); q = (x-3.3)/.62-k; tip = 6.3-.60*(x-5.9)-.75-.55*np.abs(q-.5)*2; a = (x > 3.3)*(x < 8.86)*smooth(-.02,.02,u+4.35-.10*k)*smooth(-.02,.02,np.minimum(tip, 4.9+.36*(x-3.3))-s)*smooth(.04,.07,np.minimum(q,1-q)); c = P.mix(c, SILVER, a*.92)
        e = -3.42-.62*x; b = smooth(-.012,.012,s-e+.10+.16*x)*(1-smooth(-.012,.012,s-e-.16)); c = P.mix(c, WHITE, b)
        c = P.mix(c, INK, 1-smooth(-.02,.02,s+7.3-.6*x)); rough = rough+.04*a
    return P.mix(c, P.rgb('#4b5156'), (1-smooth(.295,.305,p.d))*.9), rough, metal, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]
    for p in (top, bot):
        p.hem(.30, 1.2); T = lambda x: np.interp(x, [5.95,9.55], [6.05,3.95])
        for a, c in ((6.15,7.55), (7.65,8.95)): p.flap([(a, T(a)-.42), (c, T(c)-.42), (c, T(c)-1.05), (a, T(a)-1.15)])
        p.flap([(3.55,4.72),(5.7,5.52),(5.45,4.85),(3.65,4.05)])
    for q in (t0, t1): top.tray(q)
    top.frame(can, INK*.5); f = lambda x, s: (np.abs(x) > can.w(s)+.09)*(t0.mask(np.abs(x), s) < .1)*(t1.mask(np.abs(x), s) < .1); top.tiles(1.05,-.58,(.9,1.8),3,where=f); bot.tiles(1.05,-.58,(.9,1.8),5,where=lambda x, s: np.abs(x) > .92)
    top.band(cowl.lip, .08, INK*.4, .9); top.block(cowl.poly); top.scatter(80,[1.05,-.58],8,(.18,.46)); bot.bay(-3.2,3.4,.88,.4); bot.gear(0,-8.4,-5.9,.34); bot.gear(2.05,.6,3.3,.5); bot.scatter(80,[1.05,-.58],9,(.18,.46))
    top.text('CONDOR', 0,-10.1,.10, SILVER, .8); top.text('33', 2.55,-1.9,.62, WHITE, .75); top.text('33', -2.55,-1.9,.62, WHITE, .75); bot.text('33', 5.6,1.2,.8, WHITE, .5)
def fit():
    cockpit(body, can, 1); duct('intake', cowl.lip, over(body, cowl), over(body), 2.4, (0,.45), .46, mirror=True); duct('low', low.lip, under(body, low), under(body), 3.4, (1.75,-.3), .55); slot(body, t0); slot(body, t1)
    on_skin(body, [(1.05,-7.62),(1.42,-6.62)], .05, 'strip'); on_skin(body, [(8.5,2.42),(9.05,3.0)], .05, 'strip'); nav(9.46, 3.5, float(body.camber(np.array(9.4),0))); probe(body, .30,-9.9)
def jet():
    glass('gold', (.42,.19,.03), .80); return dict(slabs=[body], draw=draw, skin=skin, fit=fit, sky={'sun': 122, 'height': 5, 'seed': 3, 'exposure': .15}, views={'hero': ((-12, 17, 11), 58)}, size=22, floor=-2.9)
