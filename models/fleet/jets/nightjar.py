# Nightjar: the night bomber. One wing, no tail. A nightjar is the colour of bark and shows white spots near its wingtips.
from shape import *
from parts import *
import paint as P
LINE = [(0,-6.3,.5),(.72,-5.15,.6),(11.4,2.37,.55),(11.85,3.15,.35),(10.75,4.55,.5),(5.9,1.14,.6),(3.55,2.80,.55),(1.75,1.53,.5),(0,3.25,.5)]
te = curve((0,2.9),(1.5,2.6),(3.4,2.5),(5.9,1.4),(8,2.7),(11,4.7),(12,5.3)); W = wing(((0,-5.65),(11.4,2.37)), te, (.105,.085))
spine_h = curve((-6.3,.02),(-5.3,.34),(-4.55,.62),(-3.4,1.18),(-2.2,1.26),(-.4,1.02),(1.4,.60),(3.25,.08)); spine_w = curve((-6.3,.15),(-5.2,1.0),(-4,1.75),(-2,2.1),(1,1.9),(3.25,1.0))
tr = Trough(2.65, .70, .85, lambda s: .17-.05*(s-.85), 2.8)
def base(x, s): return smax(spine_h(s)*dome(x/spine_w(s), 2.4, .95), W(x, s), .56*smooth(-4.6,-2.3,s)*(1-smooth(-1.2,3.0,s))*bell((x-2.65)/1.75,.42), k=2.6)
cowl = Cowl(base, [(1.72,-1.75),(2.65,-2.45),(3.58,-1.75),(3.66,2.0),(1.68,2.0)], 3, curve((-2.6,.44),(-1.2,.34),(.4,.10),(2.0,0)), .50, 2.0)
def up(x, s): return tr(base(x, s), x, s)
def top(x, s): return tr(cowl(x, s), x, s)
def lo(x, s): return smax(curve((-6.3,.02),(-4.8,.42),(-2.5,.78),(0,.66),(2.75,.05))(s)*bell(x/4.3,.30), W(x, s)*.55, k=3)
WIN = {'w1': (1, [(.05,-4.60),(.60,-4.36),(.66,-3.72),(.05,-3.92)], None, 'smoke'), 'w2': (1, [(.70,-4.30),(1.08,-3.92),(1.14,-3.28),(.76,-3.66)], None, 'smoke')}
body = Slab('body', LINE, up, lo, cut={'cowl': (1, cowl.poly, top, 'skin'), **tr.hole, **WIN}, creases=[*cowl.creases, *tr.creases], fine=[(0,-6,.6)])
INK, BARK, ASH, PALE = P.rgb('#15171b'), P.rgb('#26231f'), P.rgb('#3a3b3c'), P.rgb('#c9c4b8')
def skin(p):
    x, s = np.abs(p.x), p.s; u = s-.704*x; n = P.fbm(p.x, u, .9, 5, 4, .45); f = P.fbm(p.x, s, .16, 9, 3, 6); m = smooth(.50,.56, n+.18*(f-.5)); q = smooth(.60,.64, P.fbm(p.x+9, u, .7, 15, 4, .4)+.22*(f-.5))
    c = P.mix(P.mix(np.broadcast_to(INK, (*x.shape, 3)), BARK, m*.85), ASH, q*.7) if p.side > 0 else P.mix(INK, INK*1.25, m)
    if p.side > 0: v = smooth(.02,-.02, np.abs(x-9.05+.25*(u+3.6))-.24)*(p.d > .32); c = P.mix(c, PALE, v*(.75+.2*f))
    return P.mix(c, P.rgb('#2b2e33'), 1-smooth(.295,.305,p.d)), .44, .30, 0
def draw(b):
    top_, bot = b.pages['body', 1], b.pages['body', -1]; le = lambda x: -5.65+.704*x
    for p in (top_, bot):
        p.hem(.30, 1.25); T = lambda x: np.interp(x, [5.9,10.75], [1.14,4.55])
        for a, c in ((6.3,7.9), (8.0,9.3), (9.4,10.55)): p.flap([(a, T(a)-.42), (c, T(c)-.42), (c, T(c)-.98), (a, T(a)-1.05)])
        p.flap([(3.85,2.12),(5.65,.85),(5.40,.15),(3.75,1.30)]); p.flap([(.25,2.52),(1.45,1.34),(1.25,.95),(.25,1.92)])
    top_.tray(tr); f = lambda x, s: tr.mask(np.abs(x), s) < .1; top_.tiles(.704, -.704, (.9,1.9), 3, where=lambda x, s: f(x, s)*~((np.abs(x) < 1.25)*(s < -3.0)*(s > -4.8))); bot.tiles(.704, -.704, (1.,2.), 6)
    for n, (_, w, _, _) in WIN.items(): top_.block(w, grow=.2); top_.band(w+[w[0]], .06, INK*.5, .95)
    L = cowl.lip; top_.band(L, .09, INK*.4, .9); top_.block(cowl.poly[:3]+[(3.5,-1.5),(1.8,-1.5)]); top_.fuel(-2.6, PALE); top_.scatter(80, [.704,-.704], 4, (.2,.5)); bot.scatter(80, [.704,-.704], 5, (.2,.5))
    bot.bay(-3.6, 1.1, .85); bot.bay(-3.6, 1.1, .85); bot.gear(0,-5.3,-3.85,.34); bot.gear(2.6,-1.4,1.0,.50); top_.text('NJ 02', 6.4,-.05,.46, PALE, .5, turn=0); top_.text('NIGHTJAR', 0,-5.55,.085, PALE, .6); bot.text('NJ 02', -6.4,-.05,.42, PALE, .4)
def fit():
    duct('intake', cowl.lip, over(body, top), over(body), 1.25, (2.65,.42), .5); slot(body, tr); on_skin(body, [(10.4,1.95),(11.1,2.44)], .05, 'strip'); nav(11.62, 2.8, 0)
def jet():
    glass('smoke', (.05,.045,.03), 1, .04, .95); return dict(slabs=[body], draw=draw, skin=skin, fit=fit, sky={'sun': 128, 'height': 4, 'seed': 2, 'exposure': .35}, views={'hero': ((7, 20, 12), 58)}, size=24, floor=-2.8)
