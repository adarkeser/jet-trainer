# Fregata: the sea raider. One big engine in a short body, two booms, bent gull wings and a forked tail.
# The frigatebird steals its food in the air: blue-black above, white below, with a red throat it blows up like a balloon.
from fit import *

body = Tube([(-9.5,.03,.03,.03,-.20,2), (-9.0,.16,.14,.15,-.18,2), (-8.1,.34,.30,.33,-.12,2.05), (-7.0,.50,.45,.48,-.05,2.1), (-5.6,.64,.58,.60,0,2.2), (-3.8,.76,.68,.70,.03,2.3), (-1.6,.86,.76,.76,.04,2.3), (.8,.88,.80,.80,.04,2.2), (2.6,.80,.76,.76,.04,2.1), (4.1,.68,.68,.68,.04,2)])
glass = Tube([(-6.95,.07,.07,.3,.34,2), (-6.5,.29,.33,.3,.37,2), (-5.8,.46,.60,.3,.42,2.1), (-5.0,.55,.78,.3,.46,2.15), (-4.2,.55,.80,.3,.49,2.15), (-3.4,.50,.68,.3,.52,2.1), (-2.2,.38,.50,.3,.54,2), (-.4,.26,.38,.3,.54,2), (2.0,.14,.24,.3,.52,2)])
deck = lambda x, s, z: np.maximum(glass(x, s, z), -3.42-s-.30*(z-.5))
ZT = -1.10
scoop_ = Tube([(-5.0,.52,.37,.40,ZT,3.0), (-3.8,.62,.45,.46,ZT+.02,2.9), (-1.8,.70,.55,.50,-.92,2.6), (.6,.62,.5,.42,-.66,2.3), (2.6,.35,.3,.2,-.40,2)])
outer = Tube([(-5.05,.515,.365,.395,ZT,3.0), (-3.8,.62,.45,.46,ZT+.02,2.9), (-1.8,.70,.55,.50,-.92,2.6)])
throat = Tube([(-5.05,.445,.295,.325,ZT,3.0), (-3.8,.47,.33,.35,ZT+.03,2.6), (-2.0,.48,.42,.42,-.80,2.1), (-.6,.50,.50,.50,-.30,2)])
lean = lambda x, z: -.55*(z-ZT)
def leant(T): return lambda x, s, z: T(x, s-lean(x, z)*(1-step(-4.4, -2.2, s)), z)
XB, ZB = 2.62, .70
boom = Tube([(-4.55,.17,.17,.18,ZB-.05,2), (-3.6,.27,.27,.30,ZB-.03,2.1), (-2.2,.34,.34,.38,ZB,2.2), (0,.34,.34,.36,ZB+.02,2.2), (2.4,.27,.27,.27,ZB+.04,2.1), (5.6,.19,.20,.19,ZB+.06,2), (8.0,.17,.18,.16,ZB+.06,2), (9.0,.05,.05,.05,ZB+.06,2)], x=XB, nose=.35)
wing = Wing('wing', [(.3,-1.75,2.05,-.02,.12), (1.4,-2.15,1.75,.28,.115), (2.62,-2.62,1.45,.72,.11), (4.1,-1.95,1.42,.80,.10), (5.9,-.55,1.75,.48,.095), (7.5,1.10,2.36,-.02,.085), (7.95,1.75,2.60,-.20,.08)], (0,.02), 0, camber=.026, sharp=.54, tip=.05, rake=.7)
vee = Wing('vee', [(0,6.35,8.35,0,.09), (3.15,7.35,8.70,0,.085)], (XB,ZB+.06), 140.5, camber=0, tip=0)
fork = Wing('tail', [(-.1,6.35,8.4,0,.08), (.2,6.6,8.55,0,.08), (2.15,9.05,9.85,-.10,.07)], (XB,ZB+.05), 6, camber=0, sharp=.56, tip=.04, rake=.6)
tub = Tube([(-6.45,.16,.4,.30,.46,3), (-5.95,.34,.5,.36,.46,4), (-4.9,.45,.6,.40,.46,4), (-3.95,.42,.6,.40,.46,4), (-3.5,.28,.5,.38,.46,4)])
A = Frame(); A.body(body); A.body(deck, .12); A.body(leant(scoop_), .12); A.body(boom, .05); A.wing(wing, .42); A.wing(vee, .14); A.wing(fork, .14); A.cut(leant(throat), .02); A.cut(tub, .06); A.under_lip(leant(outer), leant(throat), -5.05, .26, lean, keep=body)
hole = Tube([(-5.2,.085,.085,.085,ZB-.05,2), (-4.0,.085,.085,.085,ZB-.05,2)], x=XB); A.cut(hole, .04)

def build():
    skin('hull', A, (-9.6,-1.75), (3.4,9.1,1.6), 34000)
    surface(wing, [('flap', 3.50, 5.15, .74), ('aileron', 5.25, 7.4, .72)], u0=.75, steps=4)
    surface(vee, [('rudder', .45, 2.85, .66)], u0=0); surface(fork, [('stab', .36, 2.0, .66)], u0=0)
    lathe('bullet', (0,6.95,2.72), (0,9.6,2.72), [(0,.02),(.12,.09),(.5,.15),(1.3,.16),(2.0,.12),(2.45,.06),(2.6,.015)], 20, 'skin')
    lip(outer, throat, -5.05, .26, lean=lean, both=False); Canopy(glass, -6.85, -3.46, A.solid, [(-6.0,.45,.09), (-3.56,-.30,.10)])
    H = (0,-4.62,1.0); pilot(H); seat(*H); dash(0,-5.45,.82,.40,2); fan(0, -1.0, -.42, .47, both=False)
    nozzle(0, 4.05, .04, .68, 1.35, 18, .74, both=False)
    for q in (1, -1):   # a cannon in the nose of each boom
        lathe('gun', (q*XB,-5.35,ZB-.05), (q*XB,-4,ZB-.05), [(.05,.018),(0,.022),(0,.050),(.22,.050),(.23,.036),(1.3,.040)], 14, mats=['black','gunmetal','gunmetal','gunmetal','gunmetal'])
    lamp(8.0, 2.05, float(wing.put(7.95,0,0)[2])); wicks(wing, (5.6,6.3,7.0)); wicks(fork, (1.0,1.7)); probe(0,-9.42,-.20,1.2); ball('beacon', (0,8.05,2.90), (.05,.10,.05), 'red', 10, 7); ball('beacon', (0,-1.0,-1.44), (.05,.10,.05), 'red', 10, 7)
    blade(0,-.6,1.02,.22,.34); blade(0,1.0,-1.02,.24,.32,-90); turret(0,-7.3,-.62,.17)
    # weapons: heavy sea missiles close in, rockets and rails outside
    x, z = pylon(wing, 1.55, -1.5, 1.2, .42); missile(x, -.1, z-.19, .19, 3.9, 'white', seeker='dark')
    x, z = pylon(wing, 3.75, -1.6, 1.0, .36); missile(x, -.2, z-.19, .19, 3.9, 'white', seeker='dark')
    x, z = pylon(wing, 5.0, -.8, 1.1, .28); pod_rockets(x, .2, z-.20, .20, 1.8, m='pale')
    x, z = pylon(wing, 6.3, .1, 1.5, .18); missile(x, .8, z-.08, .075, 2.9)

# ---- paint
def coat(c):
    import coat as P
    rgb = P.rgb; x, s, z, a = c.x, c.s, c.z, c.a; hull = c.on('hull'); wm, vm, tm = c.on('wing', 'flap', 'aileron'), c.on('vee', 'rudder', 'bullet'), c.on('tail', 'stab'); duct = hull & (leant(throat)(a, s, z) < .012) & (s < 0); bm = hull & (boom(a, s, z) < .02) & (np.abs(a-XB) < .5); pod = hull & ~duct & (a < 1.25) & ~bm
    INK, TEAL, WHITE, FOAM, RED, BLOOD, HORN, PINK = [rgb(h) for h in ('#141b2c', '#1d4a5c', '#e4e4dc', '#7fb3c4', '#a81d19', '#560f0e', '#8d8a86', '#b99a92')]
    e, n, h = P.feathers(np.where(np.abs(c.nz) > .55, a, z+a*.4+4), s+.25*c.cloud, .22, .30); sheen = np.clip(P.fbm(x*.7, s*.45, z*.7, 17)*1.9-.55, 0, 1); q = np.clip(1-e/.014, 0, 1)*.8+np.clip(1-np.abs(h)*16, 0, 1)*.25; dark = P.mix(np.broadcast_to(INK, c.col.shape), TEAL, sheen*.55+.25*(n-.5))*(.80+.40*n+.8*q)[:, None]; c.col[:] = dark; c.rough[:] = .33+.20*n
    white = WHITE*(.88+.2*c.cloud)[:, None]
    # the sea line: pointed waves along the body, with two thin echoes under them
    def wave(p, L, H): t = (p/L) % 1; return H*(1-np.abs(np.sin(math.pi*t))**.7)
    lo = c.nz < -.25; crest = -.10+.10*np.clip(s+4, -2, 6)*.35+wave(s-.2*z, 1.25, .30)-.12; d = z-crest; body_ = pod | (hull & ~bm & ~duct); m = pod; c.col[m] = P.mix(white, dark, c.edge(-d))[m]; c.rough[m & (d < 0)] = .36
    for o, w in ((.085, .022), (.165, .013)): k = pod & (np.abs(d+o) < w); c.col[k] = FOAM
    wl = wm | (hull & ~pod & ~bm & ~duct); under = wl & lo; c.col[under] = white[under]; c.rough[under] = .38; db = z-(ZB-.07+wave(s, 1.1, .16)); c.col[bm] = P.mix(white, dark, c.edge(-db))[bm]; k = bm & (np.abs(db+.06) < .016); c.col[k] = FOAM
    # white of the underside runs round the leading edge near the tip, a pale bar crosses the upper wing as on the bird
    i, u, v = c.net(wing, wm, (.10,.42,.60), (1.4,2.05,3.12,3.9,4.55,5.2,5.9,6.6,7.42)); up = c.nz[i] > 0; bar = np.abs(v-.34-.05*np.sin(u*3)) < (.055+.05*np.clip((u-3)/3, 0, 1)); b = up & bar & (u > 3.05) & (u < 6.9); fe = P.feathers(u*1., c.s[i], .16, .13)[1]; c.col[i[b]] = P.mix(np.broadcast_to(rgb('#6d6a62'), (b.sum(), 3)), WHITE*.8, fe[b]*.6)
    t = up & (u > 7.46); c.col[i[t]] = RED; t = up & (np.abs(u-7.43) < .03); c.col[i[t]] = WHITE; k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.016, 0, 1)*(.30+.72*c.fine[i]); c.worn(k)
    # the throat: a glossy red balloon with darker folds
    T = leant(scoop_)(a, s, z); red = hull & ~duct & (z < -.50) & (a < .95) & (T < .05); fold = np.abs(np.sin(np.arctan2(z-ZT+.1, x)*7+1.2*P.fbm(x*2, s*1.2, z*2, 23)*3)); fade = c.edge((s-(-1.0+.55*np.abs(((a*3+z*2) % 1)-.5)*2-.4))*1.); rc = P.mix(np.broadcast_to(RED, c.col.shape), BLOOD, np.clip(.62-fold, 0, 1)*.9+.25*(c.cloud-.4)); r = red*fade; c.col = P.mix(c.col, rc, r); c.rough = np.where(r > .5, .22, c.rough); lp = c.on('lip'); c.col[lp] = RED*.95; c.rough[lp] = .22; c.col[duct] = WHITE*.7
    # bill and glare
    bill = pod & (s < -8.35+.4*np.abs(z+.15)); c.col[bill] = P.mix(np.broadcast_to(HORN, c.col.shape), PINK, P.step(-9.3, -8.5, s))[bill]; c.rough[bill] = .3; glare = pod & (z > .16-.02*(s+7)) & (s > -8.1) & (s < -6.3) & (a < .34); c.col[glare] = INK*.5; c.rough[glare] = .78; fr = c.on('frame'); c.col[fr] = INK*.7; c.rough[fr] = .38
    # tail: ink with a white wave, red points
    for w_, m_, sp, rb, end in ((vee, vm, (.12,.42), (.42,1.2,2.0,2.88), None), (fork, tm, (.12,.42), (.28,.9,1.5,2.02), 1.95)):
        i, u, v = c.net(w_, m_, sp, rb); k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.016, 0, 1)*(.30+.72*c.fine[i]); c.worn(k)
        if end: t = u > end; c.col[i[t]] = RED
        else: d_ = u-(1.0+wave(v+.1, .5, .34)); t = d_ < 0; c.col[i[t]] = white[i[t]]; [c.col.__setitem__(i[np.abs(d_+o) < w], FOAM) for o, w in ((.09,.022),(.17,.013))]
    ex = c.on('nozzle'); h_ = np.clip((s-4.05)/1.4, 0, 1); c.col[ex] = P.mix(np.broadcast_to(np.array((.24,.23,.22), P.F), c.col.shape), np.array((.13,.10,.11), P.F), h_)[ex]; c.metal[ex] = .92; c.rough[ex] = .34+.16*c.fine[ex]; li = c.on('liner'); c.col[li] = (.30,.25,.20); c.metal[li] = .5; c.rough[li] = .6
    hot = pod & (s > 3.35); c.col[hot] = P.mix(np.broadcast_to(np.array((.27,.26,.25), P.F), c.col.shape), np.array((.32,.21,.13), P.F), np.clip(c.streak*1.5-.45, 0, 1))[hot]; c.metal[hot] = .92; c.rough[hot] = .32; st = c.on('pylon'); c.col[st] = WHITE*.8
    # seams
    c.rings((-8.3,-7.55,-6.75,-5.2,-3.45,-2.3,-1.1,.2,1.5,2.6,3.35), pod); c.rows((.24,), pod & (s < 3.3), 'z'); c.rows((-.30,), pod & (s > -7.8) & (s < 3.3), 'z'); c.rings((-3.75,-2.9,-1.3,.4,1.7,3.0,4.4,5.8,7.2,8.3), bm); c.rows((ZB+.02,), bm, 'z')
    c.box(-7.4,-6.85,-.20,.12,'S',where=pod,r=.06); c.box(-6.4,-5.3,-.22,.16,'S',where=pod,r=.08); c.box(-5.05,-3.65,-.22,.16,'S',where=pod,r=.08); c.box(-3.2,-2.45,-.22,.16,'S',where=pod,r=.07); c.box(-.9,.1,.30,.62,'S',where=pod,r=.08); c.box(1.65,3.2,-.22,.22,'S',where=pod,r=.12,strip=.02); c.box(1.7,3.2,.30,.66,'S',where=pod,r=.10)
    c.box(-3.3,-1.5,.50,.90,'S',where=bm,r=.08); c.box(-1.0,.2,.52,.92,'S',where=bm,r=.08); c.box(3.2,4.2,.62,.88,'S',where=bm,r=.05); c.vent(-3.65,-3.40,.62,.84,'S',n=4,where=bm); c.vent(-1.95,-1.35,.34,.60,'S',n=7,where=pod); c.vent(2.0,2.5,.08,.34,'T',n=6,where=pod)
    c.box(-2.2,-.3,2.38,2.86,'B',where=bm,r=.05,screws=0,w=.012,strip=.02); c.box(-3.9,-2.3,0,.30,'B',where=hull,r=.05,screws=0,w=.012)
    for p, q_, r0, r1 in ((-1.35,-.75,1.65,2.1),(-1.45,-.8,3.3,3.75),(-.95,-.35,4.1,4.5),(-.4,.2,4.7,5.1),(.2,.7,5.4,5.8),(-.2,.55,3.3,3.8)): c.box(p,q_,r0,r1,'T',where=wm,r=.07); c.box(p,q_,r0,r1,'B',where=wm,r=.07)
    # words
    Y = rgb('#e2ab22'); c.write('FREGATA','S',-2.82,.42,.13,WHITE,where=pod); c.write('08','S',-7.12,.0,.34,WHITE,where=pod); c.write('RESCUE','S',-5.62,.33,.08,Y,where=pod); c.shape([(-6.0,.33),(-5.88,.40),(-5.88,.355),(-5.82,.355),(-5.82,.305),(-5.88,.305),(-5.88,.26)],'S',Y,where=pod); c.shape([(-5.25,.36),(-5.05,.36),(-5.15,.20)],'S',RED,where=pod,line=.018)
    c.write('08','T',-.75,5.65,.80,WHITE,where=wm & (x > 0)); c.write('FR 08','S',5.0,ZB+.10,.17,WHITE,where=bm); c.write('NO STEP','T',1.1,4.2,.085,WHITE,where=wm,sym=True); c.write('JET INTAKE','S',-4.35,ZT+.05,.09,WHITE,where=hull & ~duct)
    c.soot((XB,-4.35,ZB), 1.6, .13, .85, where=bm*1.); c.soot((0,3.2,.1), 1.4, .5, .35, where=pod*1.); c.soot((0,-.4,-1.2), 3, .25, .35); c.worn((np.abs(c.line-.5) < .45)*np.clip((P.fbm(x*9, s*9, z*9, 31)-.60)*4, 0, .9)*(hull | wm))
    c.deep(duct, -4.9)
