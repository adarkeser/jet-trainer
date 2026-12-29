# Petrel: the carrier jet. No tail, thin outer wings bent upward, one engine breathing through the back. Sooty blue with a storm petrel's white rump.
from shape import *
from parts import *
import paint as P
LINE = [(0,-8.4,.5),(.62,-7.3,.5),(7.75,.55,.5),(8.0,1.35,.35),(7.25,2.10,.45),(4.55,-.55,.5),(4.05,.05,.5),(1.75,2.95,.5),(1.05,2.25,.45),(0,3.9,.5)]
can = Canopy(-6.2,-2.5, curve((-6.2,0),(-5.6,.36),(-4.7,.52),(-3.9,.48),(-3.1,.26),(-2.5,0)), curve((-6.2,0),(-5.4,.38),(-4.5,.62),(-3.8,.54),(-3.1,.24),(-2.5,0)), eye=-4.40)
te = curve((0,3.6),(1.75,2.7),(4.4,0.),(5.4,.5),(7.3,2.2),(8,2.6)); W = wing(((0,-8.0),(7.75,.55)), te, (.095,.085))
spine_h = curve((-8.4,.02),(-7.2,.36),(-5.6,.70),(-3.5,.98),(-1.5,1.05),(.8,.78),(3.9,.10)); spine_w = curve((-8.4,.12),(-7.2,.85),(-5.5,1.5),(-3,2.0),(0,2.0),(3.9,1.2)); tr = Trough(0,.78,1.25,lambda s: .16-.03*(s-1.2),4.0)
def base(x, s): return smax(spine_h(s)*dome(x/spine_w(s),2.3,1.1), W(x,s), k=3)
cowl = Cowl(base, [(0,-2.0),(.55,-1.35),(1.05,-1.85),(1.20,.6),(0,1.2)], 3, curve((-2,.56),(-.8,.46),(1.2,.02)), .34, 2.0)
def up(x, s): return tr(base(x,s)+can(x,s), x, s)
def top_(x, s): return tr(cowl(x,s), x, s)
def lo(x, s): return smax(curve((-8.4,.02),(-6.8,.40),(-4,.66),(-.5,.62),(3.9,.05))(s)*bell(x/3.6,.32), W(x,s)*.6, k=3)
def camber(x, s): q = np.maximum(x-4.35,0); return .46*(np.sqrt(q*q+.16)-.4)
body = Slab('body', LINE, up, lo, camber=camber, cut={'glass': (1, can.glass, None, 'gold'), 'cowl': (1, cowl.poly, top_, 'skin'), **tr.hole}, creases=[can.edge, *cowl.creases, *tr.creases], fine=[(0,-8.1,.6)])
SOOT, NAVY, WHITE, GRAY = P.rgb('#1a212b'), P.rgb('#2b3a4b'), P.rgb('#e2e4e2'), P.rgb('#6b7985')
def skin(p):
    x, s = np.abs(p.x), p.s; n = P.fbm(p.x, s, 1.6, 4); on = lambda v: smooth(-.012,.012,v)
    c = P.mix(np.broadcast_to(NAVY, (*x.shape, 3)), SOOT, smooth(-.6,2.2,s-1.1*x+4.4+1.2*(n-.5))) if p.side > 0 else np.broadcast_to(P.rgb('#56636f'), (*x.shape, 3))
    r = on(s-(1.75-.52*x))*on(3.05+.42*x-s)*(x < 2.9) if p.side > 0 else 0*x; c = P.mix(c, WHITE, r)                                  # the rump
    if p.side > 0: b = np.abs(s-1.10*x+3.70+.05*(x-4))-(.17+.035*np.clip(x-3,0,3)); c = P.mix(c, GRAY*1.15, on(-b)*on(x-1.9)*on(6.3-x)*.9)   # pale bar across each wing
    c = P.mix(c, WHITE, on(x-7.05-.5*np.clip(1.3-s,0,9)*0)*on(s-.55-1.1*(x-7.75)-.62)*0); return P.mix(c, P.rgb('#3d4a57'), (1-smooth(.275,.285,p.d))*(1-r)*.9), .33, .48, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]
    for p in (top, bot):
        p.hem(.28, 1.1); T = lambda x: np.interp(x, [4.55,7.25], [-.55,2.10])
        for a, c in ((4.85,5.95), (6.05,7.1)): p.flap([(a,T(a)-.40),(c,T(c)-.40),(c,T(c)-.88),(a,T(a)-.95)])
        p.flap([(1.98,2.18),(3.82,-.12),(3.45,-.55),(1.90,1.45)]); p.line([(4.35,-2.9),(4.35,-.9)], .026); p.bolts([(4.42,-2.8),(4.42,-1.0)], .08)   # where the wing folds
    top.tray(tr); top.frame(can, SOOT*.4); f = lambda x, s: (np.abs(x) > can.w(s)+.09)*(tr.mask(np.abs(x), s) < .1); top.tiles(1.10,-1.17,(.8,1.7),3,where=f); bot.tiles(1.10,-1.17,(.8,1.7),5)
    top.band(cowl.lip, .08, SOOT*.4, .9); top.block(cowl.poly); top.scatter(60,[1.10,-1.17],8,(.16,.40)); bot.bay(-3.4,1.2,.72,.35); bot.gear(0,-6.6,-4.4,.30); bot.gear(1.75,-1.7,.6,.42); bot.scatter(60,[1.10,-1.17],9,(.16,.40))
    top.text('62', 2.95,-1.75,.62, WHITE, .85); top.text('62', -2.95,-1.75,.62, WHITE, .85); top.text('PETREL', 0,-7.05,.10, WHITE, .8); bot.text('62', 3.0,-1.6,.8, WHITE, .5); bot.text('NAVY', -3.0,-1.6,.5, WHITE, 0)
    for k in (-1, 1): top.text('NO STEP', k*2.45,1.05,.07, WHITE, .7)
def fit():
    cockpit(body, can); duct('intake', cowl.lip, over(body, top_), over(body), 2.0, (0,.40), .46); slot(body, tr); on_skin(body, [(.95,-6.75),(1.6,-6.03)], .05, 'strip'); on_skin(body, [(6.9,-.12),(7.4,.42)], .05, 'strip'); nav(7.88,.95, float(camber(np.array(7.88),0)), (.03,.14,.03)); probe(body, .30,-7.35)
def jet():
    glass('gold', (.42,.19,.03), .80); return dict(slabs=[body], draw=draw, skin=skin, fit=fit, sky={'sun': 120, 'height': 8, 'seed': 8, 'exposure': .2}, views={'hero': ((-9, 20, 10), 58)}, size=16.5, floor=-2.3)
