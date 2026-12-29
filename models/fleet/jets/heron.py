# Heron: the patient hunter. Long neck, small wings in front, big delta behind, round engines. Blue-gray blades like a heron's plumage.
from shape import *
from parts import *
import paint as P
LINE = [(0,-11.6,.45),(.58,-9.4,.42),(1.02,-7.2,.42),(1.45,-4.9,.42),(1.80,-2.1,.45),(2.3,-.95,.5),(6.95,4.65,.5),(7.1,5.45,.4),(3.75,6.75,.45),(3.35,6.35,.35),(2.85,8.7,.35),(2.15,8.95,.3),(1.62,7.6,.10),(1.56,8.0,0),(0,8.0,.3)]
can = Canopy(-8.6,-4.1, curve((-8.6,0),(-7.9,.32),(-6.9,.49),(-5.9,.48),(-4.9,.29),(-4.1,0)), curve((-8.6,0),(-7.7,.38),(-6.6,.68),(-5.7,.62),(-4.8,.28),(-4.1,0)), eye=-6.35)
W = wing(((1.5,-1.9),(7,4.7)), ((1.5,7.7),(7,5.5)), (.048,.046)); EX = .83
spine_h = curve((-11.6,.02),(-10,.30),(-8,.56),(-5.5,.78),(-2,.86),(3,.72),(8,.50)); spine_w = curve((-11.6,.1),(-9.4,.66),(-7,1.1),(-4,1.55),(0,1.75),(5,1.6),(8,1.5))
def up(x, s): e = smooth(3.0,7.4,s); return smax(spine_h(s)*dome(x/spine_w(s),2.3,.85)*(1-e), W(x,s)*(1-.6*e*(x < 1.6)), .60*smooth(-3,2.5,s)*(1-.05*e)*((1-e)*bell((x-EX)/1.05,.35)+e*dome((x-EX)/.74,2,.5)), k=3.6)+can(x,s)
bh = curve((-11.6,.02),(-10,.32),(-7.5,.54),(-4,.60),(3,.55),(8,.10)); bw = curve((-11.6,.1),(-9.4,.6),(-6,1.15),(-3,1.7),(8,1.7))
def lo(x, s): e = smooth(3.4,7.2,s); return smax(bh(s)*dome(x/bw(s),2.6,.8)*(1-e), W(x,s)*.7*(1-.6*e*(x < 1.6)), .58*smooth(0,5,s)*((1-e)*bell((x-EX)/1.2,.5)+e*dome((x-EX)/.74,2,.5)), k=3.6)
low = Cowl(lo, [(1.10,-5.15),(1.72,-4.3),(2.25,-3.0),(2.30,.8),(1.85,5.8),(.45,5.8),(.80,-2.4)], 3, None, .16, flat=lambda x, s: curve((-5.3,1.02),(-3,1.10),(1,1.0),(5.8,.50))(s))
body = Slab('body', LINE, up, lo, camber=lambda x, s: -.008*np.clip(x-2,0,9)**1.5, cut={'glass': (1, can.glass, None, 'gold'), 'low': (-1, low.poly, low, 'skin')}, creases=[can.edge, [(1.57,5.2),(1.57,7.98)], [(.09,5.2),(.09,7.98)]], creases_lo=[*low.creases, [(1.57,5.9),(1.57,7.98)], [(.09,5.9),(.09,7.98)]], fine=[(0,-11.4,.6),(.83,7.7,1.0)])
CAN = [(0,-5.0,.2),(2.75,-2.55,.2),(2.85,-2.0,.2),(2.0,-1.75,.2),(0,-2.75,.2)]; cans = pair('canard', CAN, wing(((0,-5.0),(2.8,-2.5)), ((0,-2.6),(2.8,-1.7)), (.06,.055)), lambda q: level(1.42,.26,4,q))
FIN = [(0,4.7,.25),(2.55,7.2,.25),(2.65,7.8,.25),(2.0,8.6,.25),(0,7.7,.25)]; fins = pair('fin', FIN, wing(((0,4.7),(2.6,7.2)), ((0,7.8),(2.6,8.5)), (.06,.05)), lambda q: tilt(2.45,.12,24,q))
KEEL = [(0,5.7,.2),(1.0,6.7,.2),(1.05,7.4,.2),(0,7.9,.2)]; keels = pair('keel', KEEL, wing(((0,5.7),(1.0,6.7)), ((0,7.9),(1.0,7.5)), (.05,.05)), lambda q: tilt(2.45,-.10,148,q))
FOG, BLUE, DEEP, INK, STRAW = P.rgb('#b4bdc2'), P.rgb('#5f7688'), P.rgb('#33465a'), P.rgb('#11151b'), P.rgb('#d9b45a')
def blades(x, s, seed, a, n, w):
    """Long splinters, all leaning the same way."""
    rng = np.random.default_rng(seed); m = np.zeros(x.shape, bool)
    for _ in range(n):
        c, l, t, h = rng.uniform(-9,16), rng.uniform(1.6,4.2), rng.uniform(-8,8), rng.uniform(*w); u = (s-a*x)-c; v = (x+a*.35*s)-t; k = np.clip(1-(v/l+.5), 0, 1); m |= (np.abs(v) < l/2)*(np.abs(u) < h*k)
    return m.astype(np.float32)
def skin(p):
    x, s = np.abs(p.x) if p.half else p.x, p.s
    if p.half and p.side < 0: return P.mix(FOG, P.rgb('#8b979f'), 1-smooth(.295,.305,p.d)), .40, .35, 0
    q = p.x if p.half else x; c = P.mix(np.broadcast_to(BLUE, (*x.shape, 3)), FOG, blades(q, s, 4, 1.15, 34, (.4,1.0))); c = P.mix(c, DEEP, blades(q, s, 9, 1.15, 30, (.35,.9))); c = P.mix(c, P.rgb('#87a0ae'), blades(q, s, 21, 1.15, 16, (.2,.45)))
    if p.half:
        crest = smooth(.02,-.02, np.abs(x-(.50+.115*(s+8.6)))-.13*np.clip((s+9.6)/1.6,0,1)*np.clip((-1.2-s)/3.4,0,1)**.7)*(s > -9.6)*(s < -1.2); c = P.mix(c, FOG*1.12, smooth(-6.8,-7.2,s+.6*x)*(1-crest)*.92); c = P.mix(c, INK, crest); c = P.mix(c, STRAW, smooth(-10.35,-10.40,s))
    else: c = P.mix(c, INK, smooth(-.015,.015, x-(2.05 if p.key[0][0] == 'f' else 2.25 if p.key[0][0] == 'c' else 9)))
    return P.mix(c, P.rgb('#47586a'), (1-smooth(.245,.255,p.d))*.7), .38, .38, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]; T = lambda x: np.interp(x, [3.75,7.1], [6.75,5.45])
    for p in (top, bot):
        p.hem(.25, 1.1)
        for a, c in ((3.95,5.35), (5.45,6.75)): p.flap([(a,T(a)-.36),(c,T(c)-.36),(c-.1,T(c)-.98),(a,T(a)-1.12)])
    top.frame(can, INK*.7); top.tiles(1.2,-.39,(.8,1.7),3,where=lambda x, s: np.abs(x) > can.w(s)+.09); bot.tiles(1.2,-.39,(.8,1.7),5)
    top.fuel(-2.9, FOG); top.scatter(70,[1.2,-.39],8,(.16,.40)); bot.bay(-3.8,2.6,.66,.35); bot.gear(0,-9.0,-6.2,.28); bot.gear(1.55,1.2,3.8,.40); bot.scatter(60,[1.2,-.39],9,(.16,.40))
    top.text('58', 5.0,3.45,.60, INK, .85); top.text('58', -5.0,3.45,.60, INK, .85); bot.text('HERON 58', 4.7,4.3,.30, INK, .7); top.text('NO STEP', 3.0,5.6,.07, INK, .8)
    for k in 'LR':
        for side in (1, -1):
            for n, w in (('fin',.2),('canard',.18),('keel',.12)): f = b.pages[n+k, side]; f.hem(w,.9); f.tiles(.98,.4,(.6,1.3),4,.5)
            b.pages['fin'+k, side].text('58', 1.45,7.05,.50, FOG*1.1, .9, turn=90)
def fit():
    cockpit(body, can); duct('low', low.lip, under(body, low), under(body), 3.2, (1.2,-.25), .5); plug(body, 7.75, .0, 1.54); round_nozzle(EX, 7.85, .01, .60, 1.05, 15, .80)
    on_skin(body, [(.80,-8.55),(.98,-7.55)], .045, 'strip'); on_skin(body, [(6.2,3.98),(6.65,4.5)], .045, 'strip'); nav(7.02,5.05, float(body.camber(np.array(7.),0))); probe(body, .28,-10.4)
def jet():
    glass('gold', (.42,.19,.03), .80); return dict(slabs=[body, *cans, *fins, *keels], draw=draw, skin=skin, fit=fit, sky={'sun': 100, 'height': 13, 'seed': 7}, views={'hero': ((15, 19, 8), 58)}, size=21)
