# Avocet: the acrobat. Wings swept forward, small wings in front, a nose that curves up like the bird's beak. White with black arcs.
from shape import *
from parts import *
import paint as P
LINE = [(0,-10.0,.40),(.50,-7.8,.40),(.95,-5.6,.40),(1.35,-3.2,.40),(2.75,.35,.45),(7.25,-2.55,.45),(7.55,-1.55,.35),(3.05,4.0,.45),(2.75,6.3,.35),(2.05,7.25,.30),(1.82,6.6,.14),(1.70,7.2,0),(.42,7.2,.14),(.34,6.7,.25),(0,7.7,.3)]
can = Canopy(-7.0,-2.6, curve((-7,0),(-6.3,.32),(-5.3,.48),(-4.4,.47),(-3.4,.28),(-2.6,0)), curve((-7,0),(-6.1,.40),(-5.0,.70),(-4.2,.64),(-3.3,.28),(-2.6,0)), eye=-4.75)
W = wing(((1.5,1.2),(7.3,-2.55)), ((1.5,5.9),(7.4,-1.4)), (.062,.070)); EX = 1.06
spine_h = curve((-10,.02),(-8.6,.28),(-6.6,.54),(-4,.76),(-1,.86),(3,.62),(7.6,.10)); spine_w = curve((-10,.1),(-8,.55),(-5.6,1.0),(-3,1.38),(1,1.55),(5,1.3),(7.6,.7))
def up(x, s): return smax(spine_h(s)*dome(x/spine_w(s),2.2,.85), W(x,s), .60*smooth(-3,1.5,s)*(1-.36*smooth(3,7.2,s))*bell((x-EX)/1.15,.50), k=3.3)+can(x,s)
bh = curve((-10,.02),(-8.4,.30),(-6,.50),(-3,.56),(3,.50),(7.6,.08)); bw = curve((-10,.1),(-8,.52),(-5,1.0),(-2,1.5),(7.6,1.5))
def lo(x, s): return smax(bh(s)*dome(x/bw(s),2.6,.8), W(x,s)*.7, .42*smooth(1,5,s)*bell((x-EX)/1.15,.52), k=3.3)
low = Cowl(lo, [(1.02,-3.35),(1.70,-2.6),(2.42,-1.3),(2.45,2.2),(1.95,6.2),(.60,6.2),(.80,-1.0)], 3, None, .16, flat=lambda x, s: curve((-3.5,1.0),(-1,1.06),(2,.92),(6.2,.44))(s))
def camber(x, s): return .30*np.clip((-6.2-s)/3.8,0,1.2)**2.0+.030*np.clip(x-2,0,9)
body = Slab('body', LINE, up, lo, camber=camber, cut={'glass': (1, can.glass, None, 'smoke'), 'low': (-1, low.poly, low, 'skin')}, creases=[can.edge], creases_lo=low.creases, fine=[(0,-9.8,.6)])
CAN = [(0,-5.35,.2),(2.35,-3.55,.2),(2.45,-3.05,.2),(1.7,-2.75,.2),(0,-3.45,.2)]; cans = pair('canard', CAN, wing(((0,-5.35),(2.4,-3.5)), ((0,-3.4),(2.4,-2.75)), (.07,.06)), lambda q: level(.98,.30,5,q))
FIN = [(0,2.9,.25),(2.75,5.35,.25),(2.85,5.95,.25),(2.1,6.75,.25),(0,6.45,.25)]; fins = pair('fin', FIN, wing(((0,2.9),(2.8,5.4)), ((0,6.6),(2.8,6.5)), (.055,.05)), lambda q: tilt(2.18,.18,24,q))
WHITE, BLACK, LEG = P.rgb('#e4e5e1'), P.rgb('#0f1013'), P.rgb('#7fa9c4')
def skin(p):
    x, s = np.abs(p.x) if p.half else p.x, p.s; c = np.broadcast_to(WHITE, (*x.shape, 3)); f = .012; on = lambda v: smooth(-f, f, v)
    if p.half and p.side > 0:
        cap = on(.74+.30*np.clip((s+7.4)/3,0,1)-x-1.9*np.clip(s+3.9,0,9)**2)*on(-2.4-s)     # cap from beak to neck
        cap = np.maximum(cap, on(-8.0-s)); arc1 = on(.36-np.abs(np.hypot(x-1.2, (s-4.6)*1.0)-4.55))*on(x-2.45)*on(4.8-s)*on(s+1.9); arc2 = on(.62-np.abs(np.hypot(x-.2, s-7.2)-9.9)-.06*(7.3-x))*on(x-2.5)
        c = P.mix(c, BLACK, np.maximum(cap, np.maximum(arc1, arc2)))
        c = P.mix(c, LEG, on(s-6.1)*(x < 9)*on(np.abs(x-EX)-.74))
    elif p.half: c = P.mix(c, BLACK, np.maximum(on(-8.0-s), on(x-6.35-.25*(s+2)))); c = P.mix(c, LEG, on(s-6.1))
    elif p.key[0].startswith('fin'): c = P.mix(c, BLACK, np.maximum(on(.42-np.abs(np.hypot(x+.9, s-7.6)-2.75)), on(np.hypot(x+.9, s-7.6)-3.75)))
    else: c = P.mix(c, BLACK, on(x-1.62-.18*(s+3)))
    return c, .24, .06, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]; T = lambda x: np.interp(x, [3.05,7.55], [4.0,-1.55])
    for p in (top, bot):
        p.hem(.26, 1.05)
        for a, c in ((3.35,5.05), (5.2,6.75)): p.flap([(a,T(a)-.44),(c,T(c)-.44),(c-.18,T(c)-1.02),(a-.1,T(a)-1.35)], .94)
        p.bay
    top.frame(can, BLACK*.6); top.tiles(-.644,-1.23,(.8,1.7),3,.55,where=lambda x, s: np.abs(x) > can.w(s)+.09, amp=.025); bot.tiles(-.644,-1.23,(.8,1.7),5,.55,amp=.025)
    top.fuel(-1.9, LEG); top.scatter(55,[-.644,-1.23],8,(.16,.38)); bot.bay(-2.8,3.0,.62,.35); bot.gear(0,-7.4,-4.6,.27); bot.gear(1.6,1.0,3.4,.38); bot.scatter(50,[-.644,-1.23],9,(.16,.38))
    top.text('4', 4.55,.05,.95, BLACK, .95); top.text('4', -4.55,.05,.95, BLACK, .95); bot.text('AVOCET', 4.55,.3,.42, BLACK, .9); top.text('NO STEP', 2.3,1.0,.07, BLACK, .7); top.text('AVOCET', 1.28,-1.2,.13, BLACK, .9, turn=90); top.text('AVOCET', -1.28,-1.2,.13, BLACK, .9, turn=-90)
    for k in 'LR':
        for side in (1, -1): f = b.pages['fin'+k, side]; f.hem(.2,.9); f.flap([(.3,5.75),(2.15,6.0),(2.0,6.5),(.3,6.25)], .94); f.tiles(.89,.1,(.7,1.4),4,.5,amp=.02); f = b.pages['canard'+k, side]; f.hem(.18,.8); f.tiles(.77,.2,(.6,1.2),4,.5,amp=.02)
for q in (body, *cans, *fins): q.grime = .3
def fit():
    cockpit(body, can); duct('low', low.lip, under(body, low), under(body), 3.0, (1.3,-.3), .48); plug(body, 7.0, .50, 1.62); flat_nozzle(EX, 7.1, .03, .58, .33, .62, 2, .20, close=.70)
    on_skin(body, [(.66,-7.1),(.86,-6.1)], .045, 'strip'); on_skin(body, [(6.4,-1.72),(6.95,-2.06)], .045, 'strip'); nav(7.42,-2.1, float(camber(np.array(7.4),np.array(0.)))); probe(body, .26,-8.7)
def jet():
    glass('smoke', (.10,.11,.13), .66, .02, .95); return dict(slabs=[body, *cans, *fins], draw=draw, skin=skin, fit=fit, sky={'sun': 85, 'height': 20, 'seed': 6}, views={'hero': ((-11, 19, 12), 58)}, size=18.5, surface={'Coat Weight': .6, 'Coat Roughness': .06})
