# Shrike: the fighter. Diamond wings, two leaning tails, engines far apart. A shrike wears a black mask, so does this.
from shape import *
from parts import *
import paint as P
LINE = [(0,-10.4,.5),(.62,-8.1,.45),(1.05,-6.0,.4),(1.32,-4.2,.4),(2.15,-2.75,.55),(6.95,2.1,.5),(7.05,2.75,.6),(3.55,5.75,.5),(3.35,6.9,.5),(2.55,8.05,.5),(1.62,7.15,.5),(.80,8.25,.5),(0,7.35,.5)]
can = Canopy(-7.55, -2.9, curve((-7.55,0),(-6.9,.30),(-5.9,.47),(-4.9,.50),(-3.9,.36),(-2.9,0)), curve((-7.55,0),(-6.7,.34),(-5.6,.62),(-4.7,.60),(-3.7,.30),(-2.9,0)), eye=-5.25)
W = wing(((1.3,-3.6),(7,2.1)), ((1.3,7.4),(7,2.8)), (.055,.05))
spine_h = curve((-10.4,.02),(-9,.30),(-7.3,.55),(-5,.74),(-2.5,.84),(1,.70),(4.5,.38),(7.35,.12)); spine_w = curve((-10.4,.12),(-8.1,.70),(-6,1.12),(-4,1.42),(-1,1.50),(4,1.15),(7.4,.80))
eng = lambda s: smooth(-3.8,-.4,s)*(1-smooth(4.8,8.4,s)); tr = Trough(1.72, .60, 4.7, lambda s: .13-.03*(s-4.7), 8.0)
def up(x, s): return tr(smax(spine_h(s)*dome(x/spine_w(s), 2.2, .85), W(x, s), .72*eng(s)*bell((x-1.72)/1.30, .30), k=3.2)+can(x, s), x, s)
bw = curve((-10.4,.1),(-8,.62),(-5,1.1),(-3,1.5),(8,1.5)); bh = curve((-10.4,.02),(-8.6,.34),(-6,.54),(-3,.60),(3,.55),(6,.30),(8.2,.10))
def lo(x, s): return smax(bh(s)*dome(x/bw(s), 2.6, .8), W(x, s)*.7, .34*eng(s-.4)*bell((x-1.7)/1.4, .5), k=3.2)
cowl = Cowl(lo, [(1.16,-3.95),(2.0,-3.25),(2.92,-2.05),(2.98,1.2),(2.55,5.2),(1.35,5.2),(1.05,-1.0)], 3, None, .17, flat=lambda x, s: curve((-4,.98),(-1.5,1.05),(1.5,.90),(5.2,.30))(s))
body = Slab('body', LINE, up, lo, camber=lambda x, s: -.012*np.clip(x-2, 0, 9)**1.3, cut={'glass': (1, can.glass, None, 'gold'), 'cowl': (-1, cowl.poly, cowl, 'skin'), **tr.hole}, creases=[can.edge, *tr.creases], creases_lo=cowl.creases, fine=[(0,-10.2,.6)])
FIN = [(0,5.35,.3),(3.55,7.55,.3),(3.62,8.05,.3),(2.65,9.35,.3),(0,8.6,.3)]
def fin(side): return Slab('fin'+'LR'[side > 0], FIN, wing(((0,5.35),(3.6,7.6)), ((0,8.7),(3.6,8.9)), (.055,.05)), half=False, place=tilt(2.72, -.02, 47, side))
fins = [fin(1), fin(-1)]
MASK, PALE, SLATE, HEM = P.rgb('#15171b'), P.rgb('#a3abae'), P.rgb('#565f67'), P.rgb('#7b8488')
def skin(p):
    x, s = np.abs(p.x), p.s; hem = 1-smooth(.295, .305, p.d)
    if p.half:
        c = np.broadcast_to(PALE, (*x.shape, 3))
        if p.side > 0:
            w = .5*(P.fbm(p.x, s, 1.3, 3)-.5); back = smooth(-.03, .03, s-(-1.5+.80*x)+w); m = smooth(-.02, .02, s+7.75-.35*x)*(1-smooth(-.02, .02, s+3.75+.9*x-.25*np.sin(x*5))); m = np.maximum(m, 0)
            c = P.mix(P.mix(c, SLATE, back), HEM, hem*.75); c = P.mix(c, MASK, m)
        else: c = P.mix(c, HEM, hem*.75)
        return c, .40, .42, 0
    m = smooth(-.015, .015, x-2.30-.25*(s-7.5)); return P.mix(P.mix(SLATE, HEM, hem*.6), MASK, m), .40, .42, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]
    for p in (top, bot):
        p.hem()
        for f in ([(3.45,4.42),(4.85,3.22),(5.20,3.64),(3.72,4.92)], [(5.0,3.08),(6.35,1.93),(6.60,2.42),(5.36,3.50)]): p.door(f, 1.08, bolts=False, width=.03); p.block(f, grow=.12)
        p.text('07', 5.0, 1.35, .60, MASK, .8); p.text('07', -5.0, 1.35, .60, MASK, .8)
    top.tray(tr); top.block([(0,-7.7),(.62,-6),(.62,-4),(0,-2.7)]); top.band(can.edge, .07, MASK*.6, .9); top.line([(x+.075, s) for x, s in can.edge], .012)
    not_can = lambda x, s: (np.abs(x) > can.w(s)+.09)*(tr.mask(np.abs(x), s) < .1); top.tiles(.98, -.86, (.75, 1.5), 3, where=not_can); bot.tiles(.98, -.86, (.8, 1.6), 5, where=lambda x, s: np.abs(x) > .95)
    top.door([(0,-1.9),(.24,-1.62),(.24,-1.05),(0,-.78),(-.24,-1.05),(-.24,-1.62)], 1.2, sym=False); top.block([(-.3,-2),(.3,-2),(.3,-.7),(-.3,-.7)], sym=False)
    for k in (-1, 1): top.band([(k*.33,-2.05),(k*.33,-.65)], .025, PALE, .8, sym=False)
    top.scatter(70, [.98,-.86], 8, (.16,.42)); bot.scatter(60, [.98,-.86], 9, (.16,.42))
    bot.door([(0,-2.9),(.42,-2.55),(.84,-2.9),(.90,-2.2),(.90,2.0),(.84,2.7),(.42,2.35),(0,2.7)], 1.03, width=.028); bot.line([(0,-2.9),(0,2.7)], .024)
    bot.door([(0,-7.4),(.28,-7.05),(.28,-5.0),(0,-4.7)], 1.05, width=.024); bot.line([(0,-7.4),(0,-4.7)], .02); bot.door([(1.45,.9),(1.80,.55),(2.35,.95),(2.35,2.6),(1.85,3.0),(1.45,2.6)], 1.05, width=.026)
    top.text('SHRIKE', 0, -9.55, .10, MASK, .8); top.text('NO STEP', 2.75, 4.45, .07, MASK, .8); top.text('NO STEP', -2.75, 4.45, .07, MASK, .8)
    for k in 'LR':
        for side in (1, -1): f = b.pages['fin'+k, side]; f.hem(.22, .9); f.door([(.35,7.62),(2.70,8.30),(2.42,8.95),(.35,8.30)], 1.08, bolts=False, width=.028); f.tiles(.62, .15, (.6, 1.3), 4); f.text('SH', 1.35, 6.95, .42, PALE, .85, turn=90)
def fit():
    cockpit(body, can); lz = lambda f: (lambda x, s: float(body.z(x, s, -1, f))); duct('intake', cowl.lip, lz(cowl), lz(None), 3.0, (1.75,-.25), .5); slot(body, tr)
    on_skin(body, [(.98,-6.35),(1.18,-5.2)], .05, 'strip'); on_skin(body, [(6.3,1.75),(6.72,2.16)], .05, 'strip'); [on_skin(f, [(2.9,7.55),(3.2,7.75)], .05, 'strip', q, sym=False) for f in fins for q in (1, -1)]
    nav(6.98, 2.35, float(body.camber(np.array(6.98), 0))); probe(body, .30, -9.1)
def jet():
    glass('gold', (.42,.19,.03), .80); return dict(slabs=[body, *fins], draw=draw, skin=skin, fit=fit, sky={'sun': 100, 'height': 12, 'seed': 1}, size=20)
