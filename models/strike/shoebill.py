# Shoebill: the heavy striker. Two pilots side by side behind a wide flat beak, canards, a long sting between the
# engines. The bird is slate blue, stands still for an hour and then hits once.
from fit import *

body = Tube([(-9.75,.56,.085,.13,-.06,1.8,1.9), (-8.9,.86,.21,.25,-.03,1.65,1.7), (-7.8,1.02,.41,.43,.03,1.75,1.75), (-6.6,1.10,.58,.60,.08,2.05,1.95), (-5.2,1.12,.68,.72,.12,2.4,2.3), (-3.6,1.06,.72,.78,.14,2.5,2.6), (-1.6,.92,.70,.72,.16,2.5,2.8), (1.0,.80,.62,.52,.18,2.4,2.6), (3.6,.66,.48,.40,.18,2.3,2.4), (6.0,.46,.36,.32,.18,2.1,2.2), (8.2,.32,.30,.28,.20,2,2), (9.6,.24,.24,.22,.22,2,2), (9.95,.17,.17,.17,.22,2,2)], nose=.5, tail=.12)
glass = Tube([(-7.05,.12,.08,.3,.44,2), (-6.7,.46,.30,.3,.46,2.1), (-6.0,.72,.60,.3,.50,2.3), (-5.2,.80,.78,.3,.54,2.4), (-4.3,.78,.80,.3,.56,2.4), (-3.4,.68,.70,.3,.58,2.3), (-2.2,.54,.52,.3,.58,2.2), (-.4,.40,.38,.3,.56,2.1), (2.0,.28,.24,.3,.50,2), (4.0,.16,.10,.3,.45,2)])
deck = lambda x, s, z: np.maximum(glass(x, s, z), -3.52-s-.30*(z-.6))
EX = lambda s: 1.42+.0*s
nac = Tube([(-1.95,.50,.44,.62,-.38,4.6,5.0), (-1.2,.56,.52,.62,-.36,4.2,4.8), (.6,.66,.66,.60,-.28,3.2,3.8), (2.6,.70,.70,.62,-.18,2.4,2.8), (4.6,.66,.66,.62,-.08,2.05,2.1), (6.3,.58,.58,.58,0,2,2)], x=EX)
outer = Tube([(-2.05,.49,.43,.62,-.38,4.6,5.0), (-1.2,.56,.52,.62,-.36,4.2,4.8), (.6,.66,.66,.60,-.28,3.2,3.8)], x=EX)
throat = Tube([(-2.05,.415,.355,.545,-.38,4.6,5.0), (-1.2,.43,.40,.52,-.36,4.2,4.8), (.6,.50,.50,.50,-.28,2.2,2.2)], x=EX)
lean = lambda x, z: .62*(-.0-z)+.30*(x-1.42)          # the lower lip sits farther back
def leant(T): return lambda x, s, z: T(x, s-lean(x, z)*(1-step(-1.6, .4, s)), z)
wing = Wing('wing', [(.3,-2.3,4.6,0,.046), (1.7,-1.55,4.45,0,.050), (7.15,2.55,4.35,-.06,.042)], (0,.10), 0, camber=.006, sharp=.60, tip=.05, rake=.4)
lerx = Wing('lerx', [(.0,-6.9,1.5,0,.030), (.95,-5.6,1.5,0,.028), (1.32,-3.7,1.5,0,.026), (1.85,-1.55,1.5,0,.026)], (0,.13), 0, camber=0, sharp=.6, tip=0)
canard = Wing('canard', [(0,-4.05,-2.35,0,.055), (.9,-3.75,-2.25,0,.052), (2.75,-2.70,-2.05,.0,.045)], (1.12,.24), 4, camber=0, sharp=.58, tip=.04, rake=.5)
fin = Wing('fin', [(-.25,2.9,6.7,0,.045), (0,3.35,6.75,0,.055), (2.55,5.75,7.25,0,.045), (2.75,6.05,7.3,0,.04)], (1.52,.52), 80, camber=0, sharp=.6, tip=.04, rake=.6)
stab = Wing('tail', [(0,5.0,7.75,0,.05), (.35,5.1,7.8,0,.05), (3.0,7.05,8.35,-.02,.042)], (1.95,.0), -2, camber=0, sharp=.6, tip=.04, rake=.5)
beam = Tube([(3.0,.25,.24,.24,.02,2.4), (4.6,.30,.26,.24,.02,2.4), (7.0,.20,.18,.16,.02,2.2), (8.3,.05,.05,.05,.02,2)], x=1.98, nose=.6)
tub = Tube([(-6.6,.30,.5,.3,.62,4), (-6.2,.60,.5,.36,.62,5), (-5.0,.70,.6,.40,.62,5), (-3.9,.64,.6,.40,.62,5), (-3.6,.50,.5,.38,.62,4)])
A = Frame(); A.body(body); A.body(deck, .14); A.body(leant(nac), .34); A.body(beam, .22); A.wing(lerx, .20); A.wing(wing, .34); A.wing(fin, .20); A.cut(leant(throat), .03); A.cut(tub, .06); A.under_lip(leant(outer), leant(throat), -2.05, .24, lean, keep=body)

def build():
    skin('hull', A, (-9.9,-1.25), (2.75,10.1,1.6), 34000)
    surface(lerx, u0=.6); surface(wing, [('flap', 2.55, 4.7, .74), ('aileron', 4.8, 6.95, .72)], u0=1.2, steps=2); surface(fin, [('rudder', .30, 2.30, .70)], u0=0)
    panel(stab, .12, 3.0, 0., 1., 'stab', 'tail', tip=True, n=15); HINGES['stab'] = (stab.put(0, 6.6, 0), stab.put(1, 6.6, 0)); panel(canard, .06, 2.75, 0., 1., 'canard', 'canard', tip=True, n=15); HINGES['canard'] = (canard.put(0, -3.0, 0), canard.put(1, -3.0, 0))
    lip(outer, throat, -2.05, .24, lean=lean)
    Canopy(glass, -6.95, -3.56, A.solid, [(-6.12,.55,.09), (-3.68,-.30,.10)]); C = [(0, s, float(glass.at(s)[1][0]+glass.at(s)[3][0])+.006) for s in np.linspace(-5.86, -3.7, 9)]
    loft('frame', [[(q*.045, s, z-.03-abs(q)*.0) for q in (-1, 1)]+[(q*.045, s, z+.008) for q in (1, -1)] for _, s, z in C], 'skin', z='frame')
    for q in (-1, 1): H = (q*.36,-4.75,1.10); pilot(H, 'helmet' if q > 0 else 'dark'); seat(*H)
    dash(0,-5.70,.88,.72,4); box('console', -5.6,-3.9,-.07,.07,.35,.66,.02,m='dark')
    fan(1.42, .25, -.30, .50); nozzle(1.42, 6.28, 0, .575, 1.15, 16, .76)
    # the sting: a pipe with a lamp and a rear radar cap
    lamp(7.22, 3.9, float(wing.put(7.2,0,0)[2])); ball('lamp', (0,9.98,.22), (.05,.05,.05), 'clear', 10, 7); wicks(wing, (5.2,5.9,6.6)); wicks(stab, (1.9,2.6)); probe(-.55,-8.3,.22,1.0); probe(0,-9.68,-.06,1.1)
    turret(0,-7.2,-.70,.20); blade(0,-1.1,-.58,.24,.32,-90); blade(0,.2,.80,.22,.34); [ball('beacon', (0,s,z), (.05,.10,.05), 'red', 10, 7) for s, z in ((3.0,.68),)]
    # weapons: a row between the engines, heavy missiles outside, rails at the tips
    for s in (-.7, 2.1): bomb(.27, s, -.72, .19, 2.5)
    x, z = pylon(wing, 1.42, .2, 3.2, 1.08, .06); missile(x, 1.7, z-.17, .17, 4.0, 'pale', seeker='dark')
    x, z = pylon(wing, 2.75, .5, 3.0, .34); bomb(x, 1.9, z-.24, .24, 3.2)
    x, z = pylon(wing, 4.05, 1.1, 3.3, .30)
    for dx, dz in ((-.20,-.13), (.20,-.13)): missile(x+dx, 2.3, z+dz, .13, 3.0, 'white')
    x, z = pylon(wing, 5.4, 1.9, 3.7, .24); missile(x, 2.9, z-.10, .09, 3.2)
    for q in (1, -1): slab('rail', [(s, [(q*7.17,.02), (q*7.29,.02), (q*7.29,.12), (q*7.17,.12)]) for s in (1.7, 1.85, 4.6, 4.75)], .02, m='gunmetal')
    missile(7.36, 3.1, .07, .075, 3.0)

# ---- paint
def coat(c):
    import coat as P
    rgb = P.rgb; x, s, z, a = c.x, c.s, c.z, c.a; hull = c.on('hull'); wm, lm, cm, fm, tm = c.on('wing', 'flap', 'aileron'), c.on('lerx'), c.on('canard'), c.on('fin', 'rudder'), c.on('tail'); duct = hull & (leant(throat)(a, s, z) < .012) & (s < 1) & (a > .9)
    engine = hull & (a > .85) & (leant(nac)(a, s, z) < .03) & ~duct; body_ = hull & ~duct & ~engine
    SLATE, BLUE, DEEP, PALE, BEAK, HORN, WHITE = [rgb(h) for h in ('#6f7f8c', '#465a6d', '#26323f', '#a7b2b8', '#b79f74', '#6d5a3c', '#d9d9d2')]
    # splinter camouflage: straight cuts through space, sharp as broken slate
    def cut(nx, ns, nz, d): return (a*nx+s*ns+z*nz-d)
    side = np.where(x > 0, 1, -1); S = s+.55*side; U = a
    t1 = (np.abs((S*.80+U*.60) % 5.2-2.6) < .95+.45*np.sin(S*1.3+1)*0) & ((S*.35-U*.94) % 3.4 < 2.3); t2 = (np.abs((S*.62-U*.78+1.1) % 4.6-2.3) < .80) & ((S*.9+U*.43) % 4.1 < 2.6)
    top = P.step(-.30, -.36, -(c.nz+.02)) if 0 else (c.nz > -.28); c.col[:] = SLATE; c.col[t1] = BLUE; c.col[t2] = DEEP; c.col[~top & ~fm] = PALE*.86; c.rough[:] = .44; c.rough[t2 & top] = .52
    vert = hull & (np.abs(c.nz) < .30) & (z < -.35) & (s > -8); c.col[vert] = PALE*.86
    # the beak: horn yellow with brown mottling, a hooked dark tip
    jag = s+7.55+.42*np.abs(((np.where(np.abs(c.nz) > .5, a, z+.6)*2.2) % 1)-.5)-.35*np.clip(a, 0, 1); beak = body_ & (jag < 0); m = P.fbm(x*2.2, s*1.1, z*3.0, 14); k = np.clip((m-.50)*5, 0, 1); c.col[beak] = P.mix(np.broadcast_to(BEAK, c.col.shape), HORN, k*.75)[beak]; c.rough[beak] = .36
    c.rings((-9.28,), beak, rivets=0); tip = body_ & (s < -9.28); c.col[tip] = DEEP*.8; ridge = beak & (z > .0) & (a < .05+.02*(s+9.5)) & (s > -9.25); c.col[ridge] = HORN*.55
    glare = body_ & (z > .30) & (s < -6.55) & (s > -7.42) & (a < .62); c.col[glare] = DEEP*.45; c.rough[glare] = .8; fr = c.on('frame'); c.col[fr] = DEEP*.6; c.rough[fr] = .5
    c.col[duct] = WHITE*.75; lp = c.on('lip'); c.col[lp] = np.where((c.ns[lp] < -.45)[:, None], DEEP*.7, np.where((t1 | t2)[lp][:, None], BLUE, SLATE)); c.rough[lp] = .4
    ex = c.on('nozzle'); h = np.clip((s-6.2)/1.2, 0, 1); c.col[ex] = P.mix(np.broadcast_to(np.array((.24,.23,.22), P.F), c.col.shape), np.array((.15,.10,.075), P.F), h)[ex]; c.metal[ex] = .92; c.rough[ex] = .40+.15*c.fine[ex]; li = c.on('liner'); c.col[li] = (.30,.25,.20); c.metal[li] = .5; c.rough[li] = .6
    hot = engine & (s > 5.0); c.col[hot] = P.mix(np.broadcast_to(np.array((.22,.21,.20), P.F), c.col.shape), np.array((.30,.22,.14), P.F), np.clip(c.streak*1.4-.4, 0, 1))[hot]; c.metal[hot] = .9; c.rough[hot] = .38
    st = c.on('pylon'); c.col[st] = PALE*.8
    # surfaces
    for w_, m_, sp, rb in ((wing, wm, (.10,.38,.60), (2.1,2.75,3.4,4.05,4.75,5.4,6.1,6.8)), (fin, fm, (.12,.42), (.28,.9,1.6,2.32)), (stab, tm, (.10,.46,.75), (.7,1.4,2.2)), (canard, cm, (.12,.60), (.9,1.8)), (lerx, lm, (), (1.2,))):
        i, u, v = c.net(w_, m_, sp, rb); k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.014, 0, 1)*(.30+.72*c.fine[i]); c.worn(k)
        e = np.zeros(c.n, P.F); e[i] = np.clip((.045-v)*60, 0, 1); c.col = P.mix(c.col, DEEP*.9, e*.8*(m_ & (w_ is not lerx)))
    tipband = c.net(fin, fm)[0]; u = fin.local(a, z)[0]; f = fm & (u > 2.36); c.col[f] = BEAK*.95; f = fm & (np.abs(u-2.33) < .03); c.col[f] = DEEP*.6
    # seams of the body
    c.rings((-8.55,-7.45,-6.55,-3.35,-2.2,-1.0,.4,1.9,3.3,4.8,6.4,7.6,8.7,9.5), body_); c.rows((lambda s: .13+0*s,), body_ & (s < -1.8), 'z'); c.rows((.36,), body_ & (np.abs(c.nz) > .45) & (s > -3.2) & (s < 7.6), 'x'); c.rings((-1.3,-.3,.9,2.2,3.5,4.95,5.6), engine); c.rows((-.42,), engine & (s < 3), 'z')
    c.box(-6.2,-4.9,-.42,.02,'S',where=body_,r=.08); c.box(-4.75,-3.6,-.42,.02,'S',where=body_,r=.08); c.box(-7.3,-6.7,-.30,.0,'S',where=body_,r=.06); c.box(-.6,1.4,-.62,-.05,'S',where=engine,r=.10,strip=.02); c.box(1.7,3.2,-.55,.05,'S',where=engine,r=.12,strip=.02); c.box(3.65,4.8,-.45,.25,'S',where=engine,r=.12)
    c.box(-6.4,-4.3,0,.42,'B',where=body_,r=.05,screws=0,w=.013,strip=.03); c.rows((.004,), body_ & (s > -6.4) & (s < -4.3) & (c.nz < -.5), 'x', rivets=0); c.box(.6,2.9,1.02,1.80,'B',where=engine,r=.08,screws=0,w=.013,strip=.03); [c.box(p, q, .08, .55, 'B', where=body_, r=.07) for p, q in ((-3.9,-3.0),(-2.8,-1.9),(3.2,4.3),(4.6,5.6))]
    [c.box(p, q, 1.02, 1.78, 'T', where=hull, r=.10) for p, q in ((-.9,.3),(.6,1.9),(2.2,3.4))]; c.box(-2.9,-1.9,.10,.32,'T',where=body_,r=.06); c.box(1.1,2.4,.08,.30,'T',where=body_,r=.06)
    c.vent(-.75,-.1,1.14,1.64,'T',n=8,where=hull); c.vent(3.75,4.35,1.18,1.60,'T',n=7,where=hull); c.vent(-1.75,-1.35,.28,.52,'S',n=6,where=body_); c.vent(-8.35,-8.0,-.16,.0,'S',n=5,where=body_)
    for p, q, r0, r1 in ((.9,1.6,2.3,2.7),(1.4,2.0,2.95,3.3),(1.9,2.5,3.6,4.0),(2.3,2.9,4.25,4.7),(2.8,3.3,5.0,5.35),(2.5,3.2,2.3,3.2),(2.9,3.4,3.5,4.6)): c.box(p,q,r0,r1,'T',where=wm,r=.07); c.box(p,q,r0,r1,'B',where=wm,r=.07)
    # words and marks
    Y, RED = rgb('#d9a520'), rgb('#a02c1e'); c.write('SHOEBILL', 'S', -2.62, .42, .13, WHITE, where=body_); c.write('31', 'S', .42, -.30, .50, WHITE, where=engine); c.write('RESCUE', 'S', -5.55, .20, .08, Y, where=body_); c.shape([(-5.93,.20),(-5.81,.27),(-5.81,.225),(-5.75,.225),(-5.75,.175),(-5.81,.175),(-5.81,.13)],'S',Y,where=body_)
    c.write('SB 31', 'S', 5.85, 1.25, .34, WHITE, where=fm); c.write('31', 'T', 2.6, 5.55, .85, WHITE, where=wm & (x > 0)); c.write('NO STEP', 'T', 4.15, 3.4, .09, WHITE, where=wm, sym=True); c.write('NO STEP','T',-3.0,2.2,.07,WHITE,where=cm,sym=True); c.write('DANGER JET INTAKE','S',-.95,-.70,.075,RED,where=engine)
    c.shape([(-5.15,.26),(-4.95,.26),(-5.05,.10)],'S',RED,where=body_,line=.018); eye = body_ & (c.nx**2 > .02); c.disc(-6.75,.33,.115,'S',WHITE,where=body_,lo=.3); c.disc(-6.75,.33,.085,'S',rgb('#d8b23a'),where=body_,lo=.3); c.disc(-6.755,.33,.042,'S',np.array((.004,.004,.005),P.F),where=body_,lo=.3)
    c.soot((1.42,4.9,.2), 1.5, .4, .45, where=engine*1.); c.soot((0,-6.9,-.6), 2.4, .16, .4); c.soot((1.42,2.6,-.8), 3, .35, .4)
    c.worn((np.abs(c.line-.5) < .45)*np.clip((P.fbm(x*9, s*9, z*9, 31)-.58)*4, 0, .9)*(hull | wm | lm))
    c.deep(duct, -1.85, 1.9, .10)
