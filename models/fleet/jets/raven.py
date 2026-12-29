# Raven: all flat faces, like the first stealth aircraft. Black that turns blue and violet as the light moves, as raven feathers do.
from shape import *
from parts import *
import paint as P
PT = {'nose':(0,-8.8,0),'brow':(0,-5.35,.80),'crown':(0,-3.9,1.45),'back':(0,-2.3,1.42),'spine':(0,1.6,.80),'tail':(0,3.3,.34),'end':(0,5.0,0),'cheek':(.92,-5.35,.42),'temple':(.62,-3.75,1.05),'neck':(.70,-2.3,1.05),'chin':(1.75,-5.45,0),
      'shoulder':(1.55,-2.2,.86),'hip':(1.75,1.3,.60),'rump':(1.35,3.2,.30),'root':(2.45,-1.0,.36),'mid':(3.9,1.35,.30),'aft':(2.9,2.0,.24),'far':(5.9,3.25,.11),'elbow':(4.15,-1.05,0),'tip':(6.75,3.55,0),'tip2':(6.85,4.25,0),'crook':(3.45,2.95,0),'fork':(2.30,4.95,0),'notch':(1.25,4.05,0)}
ED = 'nose-brow brow-crown crown-back back-spine spine-tail tail-end nose-cheek brow-cheek brow-temple crown-temple temple-cheek temple-neck back-neck neck-shoulder temple-shoulder cheek-shoulder cheek-chin chin-shoulder shoulder-hip neck-spine neck-hip spine-hip hip-rump spine-rump tail-rump shoulder-root chin-root root-hip root-elbow root-mid mid-hip mid-aft aft-hip aft-rump mid-elbow mid-far far-elbow far-tip far-tip2 far-crook aft-crook aft-fork rump-fork rump-notch tail-notch mid-crook nose-chin chin-elbow elbow-tip tip-tip2 tip2-crook crook-fork fork-notch notch-end'
E = [tuple(e.split('-')) for e in ED.split()]; TOP = Facets(PT, E)
PL = {'nose':(0,-8.8,0),'jaw':(0,-6.6,.42),'k1':(0,-3.0,.62),'k2':(0,2.2,.52),'end':(0,5.0,0),'j1':(.95,-4.9,.40),'j2':(1.7,-2.0,.52),'j3':(1.7,2.1,.42),'chin':(1.75,-5.45,0),'elbow':(4.15,-1.05,0),'m':(3.4,1.0,.16),'far':(5.9,3.25,.07),'tip':(6.75,3.55,0),'tip2':(6.85,4.25,0),'crook':(3.45,2.95,0),'fork':(2.30,4.95,0),'notch':(1.25,4.05,0)}
EL = [tuple(e.split('-')) for e in 'nose-jaw jaw-k1 k1-k2 k2-end jaw-j1 j1-k1 j1-j2 k1-j2 j2-j3 k2-j3 nose-j1 j1-chin chin-j2 j2-elbow j2-m m-j3 m-elbow m-far far-elbow far-tip far-tip2 far-crook m-crook j3-crook j3-fork k2-notch j3-notch nose-chin chin-elbow elbow-tip tip-tip2 tip2-crook crook-fork fork-notch notch-end'.split()]; LOW = Facets(PL, EL)
OUT = 'nose chin elbow tip tip2 crook fork notch end'.split(); LINE = [(*PT[k][:2], 1e-4) for k in OUT]
def sub(names, g=.84): q = np.array([PT[n][:2] for n in names]); c = q.mean(0); r = c+(q-c)*g; r[q[:,0] < .01, 0] = .035; return [tuple(v) for v in r]
W1, W2 = sub(['brow','crown','temple']), sub(['crown','temple','neck','back'], .80); GR = sub(['shoulder','root','hip'], .66)
tr = Trough(.98, .62, 2.75, lambda s: .13-.03*(s-2.75), 5.0)
def up(x, s): return tr(TOP(x, s), x, s)
body = Slab('body', LINE, up, LOW, cut={'w1': (1, W1, None, 'gold'), 'w2': (1, W2, None, 'gold'), **tr.hole}, creases=[*TOP.folds, *tr.creases], creases_lo=LOW.folds, power=1)
FIN = [(0,2.45,1e-4),(2.9,5.15,1e-4),(3.0,5.75,1e-4),(1.75,6.05,1e-4),(0,4.75,1e-4)]
FF = Facets({'a':(0,2.45,0),'b':(2.9,5.15,0),'c':(3.0,5.75,0),'d':(1.75,6.05,0),'e':(0,4.75,0),'m':(0,3.7,.10),'n':(2.55,5.45,.05)}, [('m','n'),('a','b'),('b','c'),('c','d'),('d','e'),('n','b'),('n','c'),('n','d'),('m','d'),('a','m'),('m','e'),('a','n')])
fins = pair('fin', FIN, FF, lambda q: tilt(1.75, .22, 43, q), creases=FF.folds, creases_lo=FF.folds)
HUE = [P.rgb(h) for h in ('#191c26','#1b2746','#2c2048','#15323f','#241a3a','#16273f','#361f42','#183b40')]
def skin(p):
    x, s = np.abs(p.x) if p.half else p.x, p.s; F = (TOP if p.side > 0 else LOW) if p.half else FF; z, k = F.find(x, s); k = (k*5+3) % 8; c = np.zeros((*x.shape, 3), np.float32); r = np.zeros(x.shape, np.float32)
    for i, h in enumerate(HUE): c[k == i] = h*1.25; r[k == i] = (i*37 % 8)/8
    return c, .27+.13*r, .82, 0
def draw(b):
    top, bot = b.pages['body', 1], b.pages['body', -1]
    for p, F in ((top, TOP), (bot, LOW)):
        for a, c in F.folds: p.stroke(p.tape, [a, c], .10, .55); p.stroke(p.tape, [(-a[0],a[1]),(-c[0],c[1])], .10, .55); p.line([a, c], .008, depth=.55)
        T = lambda x: np.interp(x, [3.45,6.85], [2.95,4.25])
        p.flap([(3.85,T(3.85)-.16),(5.2,T(5.2)-.16),(5.05,T(5.05)-.72),(3.8,T(3.8)-.72)]); p.flap([(5.3,T(5.3)-.16),(6.5,T(6.5)-.16),(6.25,T(6.25)-.52),(5.15,T(5.15)-.70)])
    top.tray(tr); f = lambda x, s: (tr.mask(np.abs(x), s) < .1)*~((np.abs(x) < .9)*(s > -5.6)*(s < -2)); top.tiles(1.75,-.42,(1.1,2.2),3,.5,where=f,amp=.10); bot.tiles(1.75,-.42,(1.1,2.2),5,.5,amp=.10)
    for w in (W1, W2): top.block(w, grow=.2); top.band(w+[w[0]], .055, HUE[0]*.4, .95)
    top.fill(GR, (.004,.004,.005), 1, rough=.8); top.block(GR, grow=.2); g = np.array(GR); top.band(GR+[GR[0]], .05, HUE[0]*2.2, .9)   # the intake is a fine grating
    for i in np.linspace(g[:,1].min(), g[:,1].max(), 44): 
        X = [a[0]+(b_[0]-a[0])*(i-a[1])/(b_[1]-a[1]) for a, b_ in zip(g, np.roll(g,-1,0)) if (a[1]-i)*(b_[1]-i) < 0]
        if len(X) > 1: top.band([(min(X),i),(max(X),i)], .012, (.10,.10,.115), .9)
    for i in np.linspace(g[:,0].min(), g[:,0].max(), 14)[1:-1]:
        Y = [a[1]+(b_[1]-a[1])*(i-a[0])/(b_[0]-a[0]) for a, b_ in zip(g, np.roll(g,-1,0)) if (a[0]-i)*(b_[0]-i) < 0]
        if len(Y) > 1: top.band([(i,min(Y)),(i,max(Y))], .012, (.10,.10,.115), .9)
    bot.bay(-2.6,1.7,.80,.4); bot.gear(0,-6.6,-4.6,.28); bot.gear(2.3,-.3,1.7,.40); bot.scatter(50,[1.75,-.42],9,(.18,.4)); top.scatter(40,[1.75,-.42],7,(.16,.36))
    top.text('RAVEN 13', 3.05,-.55,.16, P.rgb('#8b90a8'), .8, turn=-60); top.text('RAVEN 13', -3.05,-.55,.16, P.rgb('#8b90a8'), .8, turn=60)
    for k in 'LR':
        for side in (1, -1): f = b.pages['fin'+k, side]; f.hem(.16, .9); f.line([(0,4.35),(1.9,5.55)], .024); f.text('13', 1.25,4.55,.55, P.rgb('#8b90a8'), .7, turn=90)
for q in (body, *fins): q.round = .99999
def fit():
    loft('inside', [[(x, s, float(TOP(x, s))-.03) for x, s in ((0,-5.3),(.88,-5.3),(1.0,-3.7),(.9,-2.3),(0,-2.3))], [(x, s, .1) for x, s in ((0,-5.3),(.88,-5.3),(1.0,-3.7),(.9,-2.3),(0,-2.3))]], MATS['black'], mirror=True, inward=True, caps=(False, True))
    slot(body, tr); on_skin(body, [(5.9,2.45),(6.4,3.2)], .05, 'strip'); nav(6.80, 3.9, 0)
def jet():
    glass('gold', (.45,.21,.035), .97, .05, .95); return dict(slabs=[body, *fins], draw=draw, skin=skin, fit=fit, sky={'sun': 70, 'height': 9, 'seed': 4, 'exposure': .25}, views={'hero': ((-14, 19, 9.5), 58)}, size=18, floor=-2.4, surface={'Coat Weight': .35, 'Coat Roughness': .12})
