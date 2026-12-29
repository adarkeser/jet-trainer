# Kingfisher: small, short, one big engine. A long beak of a nose, a wide mouth under it, two broad leaning tails. Teal on top, orange below.
from shape import *
from parts import *
import paint as P
LINE = [(0,-9.2,.32),(.26,-7.9,.32),(.62,-6.4,.36),(1.02,-4.6,.40),(1.45,-2.7,.42),(2.15,-1.35,.45),(5.35,1.75,.45),(5.50,2.60,.35),(2.55,3.75,.45),(2.35,5.1,.35),(1.55,6.0,.30),(.95,5.3,.14),(.80,5.7,0),(0,5.7,.3)]
can = Canopy(-6.3,-2.2, curve((-6.3,0),(-5.6,.36),(-4.7,.53),(-3.8,.51),(-2.9,.30),(-2.2,0)), curve((-6.3,0),(-5.4,.44),(-4.4,.74),(-3.6,.68),(-2.8,.30),(-2.2,0)), eye=-4.25)
W = wing(((1.0,-2.5),(5.4,1.75)), ((1.0,4.9),(5.4,2.6)), (.062,.055))
spine_h = curve((-9.2,.02),(-8,.20),(-6.2,.46),(-4,.80),(-1.5,1.02),(2,.92),(5.7,.74)); spine_w = curve((-9.2,.08),(-7.9,.32),(-6.2,.68),(-4,1.16),(-1,1.50),(2.5,1.35),(5.7,.86))
def up(x, s): e = smooth(2.2,5.2,s); return smax(spine_h(s)*((1-e)*dome(x/spine_w(s),2.2,.85)+e*dome(x/.86,2,.5)), W(x,s)*(1-.5*e*(x < 1.1)), k=3.4)+can(x,s)
bh = curve((-9.2,.02),(-8,.18),(-6,.40),(-3,.62),(2,.74),(5.7,.74)); bw = curve((-9.2,.08),(-8,.3),(-6,.7),(-3,1.3),(2.5,1.4),(5.7,.86))
def lo(x, s): e = smooth(2.2,5.2,s); return smax(bh(s)*((1-e)*dome(x/bw(s),2.6,.8)+e*dome(x/.86,2,.5)), W(x,s)*.7*(1-.5*e*(x < 1.1)), k=3.4)
chin = Cowl(lo, [(0,-4.75),(.62,-5.05),(1.12,-3.85),(1.42,-1.6),(1.28,1.6),(.86,4.6),(0,4.6)], 3, None, .30, 2.4, flat=lambda x, s: curve((-5,1.16),(-3,1.36),(0,1.32),(4.6,.72))(s)-.16*(x/1.1)**2)
body = Slab('body', LINE, up, lo, camber=lambda x, s: -.012*np.clip(x-1.6,0,9)**1.4, cut={'glass': (1, can.glass, None, 'gold'), 'chin': (-1, chin.poly, chin, 'skin')}, creases=[can.edge, [(.86,3.4),(.86,5.68)]], creases_lo=[*chin.creases, [(.86,4.6),(.86,5.68)]], fine=[(0,-9,.7),(.4,5.4,.9)])
FIN = [(0,2.75,.25),(3.05,5.6,.25),(3.15,6.3,.25),(2.2,7.35,.25),(0,5.9,.25)]; fins = pair('fin', FIN, wing(((0,2.75),(3.1,5.6)), ((0,6.0),(3.1,6.9)), (.055,.05)), lambda q: tilt(1.82,.10,44,q))
TEAL, SEA, ORANGE, INK, WHITE = P.rgb('#0c4a63'), P.rgb('#1aa0b4'), P.rgb('#e06a1e'), P.rgb('#0c0f14'), P.rgb('#ebe9e2')
def dots(x, s, cell=.21):
    i, j = np.floor(x/cell+(np.floor(s/cell/.86) % 2)*.5), np.floor(s/cell/.86); u, v = x/cell+(j % 2)*.5-i-.5, s/cell/.86-j-.5; h = np.abs(np.sin(i*12.99+j*78.23)*43758.5) % 1; return smooth(.06,-.06, np.hypot(u,v*1.3)-.13-.12*h)*(h > .25)
def skin(p):
    x, s = np.abs(p.x) if p.half else p.x, p.s; on = lambda v: smooth(-.012,.012,v); n = P.fbm(p.x, s, .8, 3)
    if p.half and p.side < 0:
        c = P.mix(np.broadcast_to(ORANGE, (*x.shape, 3)), WHITE, on(-s-4.95+.35*x)*on(s+7.0)); c = P.mix(c, INK, on(-7.0-s)); w = on(x-2.35-.18*(s-1)); c = P.mix(c, P.rgb('#123848'), w); return c, .26, .35, 0
    if not p.half: c = P.mix(np.broadcast_to(TEAL, (*x.shape, 3)), SEA, smooth(.7,2.9,x+.4*(n-.5))*.75); c = P.mix(c, ORANGE, on(x-2.72-.2*(s-6.6))); return P.mix(c, SEA*1.5, dots(x+3, s)*smooth(1.6,.2,x)*.6), .24, .62, 0
    c = P.mix(np.broadcast_to(TEAL, (*x.shape, 3)), SEA*1.15, np.clip(smooth(.95,.10,x)*smooth(-3.2,-.6,s)+.55*smooth(-.5,1.6,s-1.0*x+1.6)*(x > 1.4)*smooth(.4,1.2,x-1.3),0,1)*(.75+.5*n))
    c = P.mix(c, SEA*1.8, dots(p.x, s)*(np.clip(smooth(-7.2,-6.4,s)*smooth(-1.2,-2.4,s)+smooth(1.0,2.2,x)*smooth(1.6,.2,s-1.0*x+2.4),0,1))*.80)
    eye = on(.32+.05*(s+7)-np.abs(x-.42-.17*(s+6.2)))*on(s+7.6)*on(-3.55-s); c = P.mix(c, ORANGE, eye*on(x-.20)); c = P.mix(c, WHITE, on(.36-np.abs(s+3.15-.35*(x-1)))*on(x-.86)*on(1.36-x)); c = P.mix(c, INK, on(-7.35-s-.4*x)); return c, .23, .62, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]; T = lambda x: np.interp(x, [2.55,5.5], [3.75,2.6])
    for p in (top, bot):
        p.hem(.24, 1.0)
        for a, c in ((2.75,3.95), (4.05,5.15)): p.flap([(a,T(a)-.34),(c,T(c)-.34),(c-.05,T(c)-.85),(a,T(a)-1.0)])
    top.frame(can, INK*.7); top.tiles(.97,-.39,(.7,1.5),3,.55,where=lambda x, s: np.abs(x) > can.w(s)+.09, amp=.03); bot.tiles(.97,-.39,(.7,1.5),5,.55,amp=.03)
    top.fuel(-1.5, WHITE); top.scatter(50,[.97,-.39],8,(.15,.36)); bot.bay(-2.2,1.6,.62,.32); bot.gear(0,-7.0,-5.35,.2); bot.gear(1.65,.3,2.3,.34); bot.scatter(40,[.97,-.39],9,(.15,.36))
    top.text('27', 3.75,1.35,.62, WHITE, .95); top.text('27', -3.75,1.35,.62, WHITE, .95); bot.text('KINGFISHER', 3.7,1.55,.24, WHITE, .9); top.text('NO STEP', 2.3,2.9,.07, WHITE, .8)
    for k in 'LR':
        for side in (1, -1): f = b.pages['fin'+k, side]; f.hem(.2,.9); f.flap([(.3,5.3),(2.35,6.55),(2.1,7.0),(.3,5.8)], 1.05); f.tiles(.93,.4,(.6,1.3),4,.5,amp=.03); f.text('27', 1.35,4.95,.62, WHITE, .95, turn=90)
body.grime = .3
for f in fins: f.grime = .3
def fit():
    cockpit(body, can); duct('chin', chin.lip, under(body, chin), under(body), 3.2, (0,-.35), .60); plug(body, 5.45, 0, .82); round_nozzle(0, 5.6, .0, .78, 1.15, 17, .80)
    on_skin(body, [(.88,-5.0),(1.05,-4.2)], .045, 'strip'); on_skin(body, [(4.65,1.22),(5.05,1.60)], .045, 'strip'); nav(5.43,2.2, float(body.camber(np.array(5.4),0)), (.03,.13,.02)); probe(body, .22,-7.5)
def jet():
    glass('gold', (.42,.19,.03), .78); return dict(slabs=[body, *fins], draw=draw, skin=skin, fit=fit, sky={'sun': 85, 'height': 17, 'seed': 10}, views={'hero': ((15, 19, 6.5), 58)}, size=16, floor=-2.4, surface={'Coat Weight': .7, 'Coat Roughness': .05})
