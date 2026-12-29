# Caracara: the forward-swept one. Wings that point ahead, canards that point back, a slim body with two engines.
# The bird has a black cap, an orange face, and a cream neck that dissolves into dark plumage through fine bars.
from fit import *
GLASS = ((.60,.37,.10), .50)

body = Tube([(-10.1,.02,.02,.02,-.20,2), (-9.6,.14,.12,.13,-.19,2), (-8.6,.33,.28,.31,-.14,2.05), (-7.4,.50,.43,.48,-.06,2.1), (-6.0,.62,.56,.62,0,2.25), (-4.4,.68,.60,.68,.04,2.4), (-2.4,.72,.62,.68,.06,2.5), (.5,.82,.60,.60,.06,2.4), (3.5,.74,.50,.50,.05,2.3), (6.2,.48,.34,.32,.05,2.1), (8.6,.20,.12,.12,.05,2), (9.1,.06,.03,.03,.05,2)])
glass = Tube([(-7.55,.06,.06,.3,.30,2), (-7.1,.25,.28,.3,.33,2), (-6.4,.42,.52,.3,.38,2.05), (-5.6,.52,.71,.3,.43,2.1), (-4.8,.54,.77,.3,.46,2.1), (-4.0,.50,.72,.3,.49,2.1), (-3.0,.42,.58,.3,.50,2.05), (-1.4,.33,.43,.3,.50,2), (1.0,.25,.30,.3,.48,2), (3.6,.14,.12,.3,.44,2)])
deck = lambda x, s, z: np.maximum(glass(x, s, z), -3.72-s-.35*(z-.5))
XE = curve((-3.4,1.02), (-1.6,1.02), (1.5,.90), (4.5,.80), (7,.78))
nac = Tube([(-3.25,.33,.40,.47,-.14,4.4), (-2.4,.38,.46,.52,-.14,4.0), (-.8,.48,.54,.56,-.12,3.2), (1.6,.58,.60,.60,-.06,2.6), (4.0,.62,.61,.61,0,2.15), (5.8,.58,.58,.58,.03,2), (6.9,.525,.525,.525,.04,2)], x=XE)
outer = Tube([(-3.4,.325,.39,.46,-.14,4.4), (-2.4,.38,.46,.52,-.14,4.0), (-.8,.48,.54,.56,-.12,3.2)], x=XE)
throat = Tube([(-3.4,.262,.325,.395,-.14,4.4), (-2.4,.29,.36,.41,-.14,4.0), (-.8,.38,.42,.43,-.12,2.6), (.6,.45,.45,.45,-.08,2.1)], x=XE)
lean = lambda x, z: .55*(x-1.02)-.42*(z+.14)
def leant(T): return lambda x, s, z: T(x, s-lean(x, z)*(1-step(-2.9, -.8, s)), z)
wing = Wing('wing', [(.35,-3.4,5.6,0,.036), (1.05,-1.9,5.35,0,.044), (2.15,.62,4.85,0,.056), (7.35,-1.95,.05,-.08,.046), (7.75,-1.75,-.12,-.09,.040)], (0,.13), 0, camber=.010, sharp=.60, tip=.05, rake=.6)
canard = Wing('canard', [(0,-5.05,-3.35,0,.055), (.8,-4.65,-3.18,0,.052), (2.55,-3.40,-2.78,0,.045)], (.70,.24), 6, camber=0, sharp=.58, tip=.04, rake=.5)
fin = Wing('fin', [(-.2,4.0,7.35,0,.045), (0,4.45,7.4,0,.055), (2.35,6.75,8.15,0,.045), (2.6,7.10,8.2,0,.040)], (1.22,.45), 72, camber=0, sharp=.6, tip=.04, rake=.6)
stab = Wing('tail', [(0,6.15,8.25,0,.05), (.3,6.3,8.3,0,.05), (2.25,7.95,8.85,0,.042)], (1.32,.02), -5, camber=0, sharp=.6, tip=.04, rake=.5)
beam = Tube([(4.4,.22,.20,.20,.03,2.3), (6.0,.22,.18,.18,.03,2.3), (8.0,.13,.11,.11,.03,2.1), (8.7,.04,.04,.04,.03,2)], x=1.33, nose=.5)
tub = Tube([(-7.0,.16,.4,.30,.45,3), (-6.5,.34,.5,.36,.45,4), (-5.4,.43,.6,.40,.45,4), (-4.2,.40,.6,.40,.45,4), (-3.8,.28,.5,.38,.45,4)])
A = Frame(); A.body(body); A.body(deck, .10); A.body(leant(nac), .26); A.body(beam, .20); A.wing(wing, .30); A.wing(fin, .18); A.cut(leant(throat), .02); A.cut(tub, .06); A.under_lip(leant(outer), leant(throat), -3.4, .26, lean, keep=body)

def build():
    skin('hull', A, (-10.15,-.85), (2.7,9.2,1.5), 32000)
    surface(wing, [('flap', 2.3, 4.7, .76), ('aileron', 4.8, 7.2, .74)], u0=.9, steps=2); surface(fin, [('rudder', .25, 2.2, .70)], u0=0)
    panel(stab, .10, 2.25, 0., 1., 'stab', 'tail', tip=True, n=15); HINGES['stab'] = (stab.put(0, 7.3, 0), stab.put(1, 7.3, 0)); panel(canard, .06, 2.55, 0., 1., 'canard', 'canard', tip=True, n=15); HINGES['canard'] = (canard.put(0, -4.1, 0), canard.put(1, -4.1, 0))
    lip(outer, throat, -3.4, .26, lean=lean); Canopy(glass, -7.45, -3.76, A.solid, [(-6.55,.50,.085), (-3.86,-.35,.09)])
    H = (0,-4.95,.95); pilot(H, 'dark'); seat(*H); dash(0,-5.85,.78,.38,2)
    fan(XE(0.), 0., -.08, .45); nozzle(.78, 6.85, .04, .535, 1.2, 15, .74)
    lamp(7.80, -.9, float(wing.put(7.75,0,0)[2])); wicks(wing, (5.0,5.8,6.6)); wicks(stab, (1.5,2.0)); probe(0,-10.0,-.20,1.25); [ball('beacon', (0,s,z), (.045,.09,.045), 'red', 10, 7) for s, z in ((1.4,.79),(1.9,-.56))]
    blade(0,-1.6,-.62,.24,.32,-90); blade(0,.6,.80,.20,.32); turret(0,-7.3,-.54,.17)
    # gun in the shoulder, on the right
    for q in (0, 1): rod('gun', (.90+.07*q,-2.9,.44-.02*q), (.90+.07*q,-1.6,.44-.02*q), .022, m='gunmetal')
    # weapons
    for s in (.2, 3.0): missile(.30, s, -.66, .10, 2.7, 'white')
    x, z = pylon(wing, 2.55, 1.0, 4.0, .34); bomb(x, 2.5, z-.24, .24, 3.3)
    x, z = pylon(wing, 3.95, .2, 2.7, .28)
    for dx, dz in ((-.16,-.11), (.16,-.11), (-.16,-.36), (.16,-.36)): missile(x+dx, 1.6, z+dz, .095, 1.9, 'pale', seeker='dark')
    box('rack', .6, 2.5, x-.07, x+.07, z-.34, z-.02, .02, m='gunmetal', both=True)
    x, z = pylon(wing, 5.35, -.5, 1.5, .22); pod_rockets(x, .55, z-.19, .19, 1.9, m='pale')
    x, z = pylon(wing, 6.7, -1.2, .4, .15); missile(x, -.35, z-.07, .07, 2.9)

# ---- paint
def coat(c):
    import coat as P
    rgb = P.rgb; x, s, z, a = c.x, c.s, c.z, c.a; hull = c.on('hull'); wm, cm, fm, tm = c.on('wing', 'flap', 'aileron'), c.on('canard'), c.on('fin', 'rudder'), c.on('tail'); duct = hull & (leant(throat)(a, s, z) < .012) & (s < 1) & (a > .6); engine = hull & (leant(nac)(a, s, z) < .03) & ~duct & (a > .5); body_ = hull & ~duct & ~engine
    CREAM, DARK, CAP, FACE, RUST, STEEL = [rgb(h) for h in ('#dccfae', '#2d2521', '#17161a', '#c8481a', '#8f2f14', '#93a0a6')]
    def bars(place, density, pitch, wob=.35, q=0):
        """Fine bars: 0 is all cream, 1 is all dark, and in between the bars grow thicker."""
        w = place/pitch+wob*(P.fbm(x*1.9, s*1.9, z*1.9, 40+q)-.5)*2+.10*np.sin(a*11+q); t = np.abs(w-np.round(w))*2; e = c.px/pitch*2.2; return np.clip((density*1.06-.03-(1-t))/e+.5, 0, 1)
    warm = P.fbm(x*.9, s*.6, z*.9, 12); cream = CREAM*(.86+.22*warm)[:, None]; dark = DARK*(.72+.55*P.fbm(x*1.3, s*.5, z*1.3, 13))[:, None]; c.rough[:] = .42
    back = np.clip(z-.05, -1, 1)*.9; d = P.step(-3.4, -.4, s+back*.8-.55*np.clip(-z, 0, 1)); d = np.where(s > 4.6, d*(1-P.step(4.6, 6.6, s)*.55), d); c.col[:] = P.mix(cream, dark, bars(s, d, .150))
    # wings: dark, with the pale barred window near the tip that the bird shows in flight
    u = a; chord = s-(.62-.494*(u-2.15)); win = P.step(4.55, 5.05, u+.10*np.sin(s*5))*(1-P.step(6.55, 6.95, u)); dw = 1-win*(.80-.30*P.step(.4, 1.6, chord)); m = wm | (hull & (a > 1.7) & (np.abs(z-.13) < .3) & (s < 5)); c.col[m] = P.mix(cream, dark, bars(chord*.95+u*.10, dw, .140, .25, 3))[m]
    lowside = (c.nz < -.3) & (hull | wm) & (s > -2.8); pale = P.mix(cream, dark, bars(s, np.full(c.n, .46), .150)); c.col[lowside & hull] = pale[lowside & hull]
    # tail: cream, barred, with a broad dark end
    for m, uu, end in ((fm, fin.local(a, z)[0], 1.72), (tm, stab.local(a, z)[0], 1.55), (cm, canard.local(a, z)[0], 1.85)): k = np.where(uu > end+.05*np.sin(s*7), 1, .30+.16*np.sin(uu*2)); c.col[m] = P.mix(cream, dark, bars(uu*1.0+s*.12, k, .150, .20, 5))[m]
    # face and bill
    line = s+6.95-.55*np.clip(z+.05, -1, .45)+.95*np.clip(-z-.2, 0, 1)+.10*(P.fbm(x*5, s*5, z*5, 8)-.5); face = body_ & (line < 0); g = P.step(-9.0, -7.4, s+.5*(warm-.5)); c.col[face] = P.mix(np.broadcast_to(FACE, c.col.shape), RUST, 1-g)[face]*(.9+.2*c.fine[face])[:, None]; c.rough[face] = .34
    bill = body_ & (s < -9.05+.25*z); c.col[bill] = STEEL; c.rough[bill] = .30; c.rings((-9.05,), body_ & (np.abs(z+.17) < .5), rivets=0, w=.012)
    # the cap: from above the bill, round the glass, ending in a ragged crest behind the pilot
    e, n, h = P.feathers(np.where(np.abs(c.nz) > .5, a, z+.7), s, .16, .20); lower = .215-.035*(s+8.2)-.25*np.clip(-7.9-s, 0, 1); tail_ = s+2.9+.9*np.clip(.75-z, 0, 1)*1.3+.34*(n-.5); cap = body_ & (z > lower+.10*(n-.5)*(s > -4.6)) & (s > -8.75) & (tail_ < 0); c.col[cap] = CAP*(.75+.6*n[cap])[:, None]; c.rough[cap] = np.where(s[cap] < -6.6, .62, .40)
    fr = c.on('frame'); c.col[fr] = CAP; c.rough[fr] = .4; c.col[duct] = rgb('#cfccc0')*.8; lp = c.on('lip'); c.col[lp] = FACE*.92; c.rough[lp] = .34
    ex = c.on('nozzle'); h_ = np.clip((s-6.85)/1.25, 0, 1); c.col[ex] = P.mix(np.broadcast_to(np.array((.23,.22,.21), P.F), c.col.shape), np.array((.11,.085,.085), P.F), h_)[ex]; c.metal[ex] = .92; c.rough[ex] = .36+.16*c.fine[ex]; li = c.on('liner'); c.col[li] = (.30,.25,.20); c.metal[li] = .5; c.rough[li] = .6
    hot = engine & (s > 5.7); c.col[hot] = P.mix(np.broadcast_to(np.array((.26,.25,.24), P.F), c.col.shape), np.array((.30,.20,.12), P.F), np.clip(c.streak*1.5-.45, 0, 1))[hot]; c.metal[hot] = .92; c.rough[hot] = .34; st = c.on('pylon'); c.col[st] = DARK*1.6
    # surfaces
    for w_, m_, sp, rb in ((wing, wm, (.09,.36,.60), (2.2,2.95,3.6,4.3,4.75,5.4,6.1,6.75,7.25)), (fin, fm, (.10,.42), (.24,.8,1.5,2.22)), (stab, tm, (.10,.46,.75), (.7,1.4)), (canard, cm, (.12,.60), (.85,1.7))):
        i, uu, v = c.net(w_, m_, sp, rb); k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.014, 0, 1)*(.30+.72*c.fine[i]); c.worn(k)
    i = np.nonzero(wm & (wing.local(a, z)[0] > 7.28))[0]; c.col[i] = FACE; i = np.nonzero(fm & (fin.local(a, z)[0] > 2.38))[0]; c.col[i] = FACE
    c.rings((-8.3,-7.55,-6.6,-5.2,-3.72,-2.3,-1.1,.3,1.7,3.1,4.5,5.9,7.2,8.2), body_); c.rows((.10,), body_ & (s < -2.2), 'z'); c.rows((.30,), body_ & (np.abs(c.nz) > .45) & (s > -2.2) & (s < 7), 'x'); c.rings((-2.45,-1.5,-.3,1.0,2.5,4.0,5.7,6.3), engine); c.rows((-.20,), engine & (s < 4.5), 'z')
    c.box(-7.35,-6.75,-.34,-.02,'S',where=body_,r=.06); c.box(-6.45,-5.35,-.42,.0,'S',where=body_,r=.08); c.box(-5.05,-3.9,-.42,.0,'S',where=body_,r=.08); c.box(-1.3,.7,-.52,.06,'S',where=engine,r=.10,strip=.02); c.box(1.2,2.9,-.46,.04,'S',where=engine,r=.12,strip=.02); c.box(3.2,4.6,-.40,.02,'S',where=engine,r=.10)
    c.box(-6.9,-5.0,0,.26,'B',where=body_,r=.04,screws=0,w=.012,strip=.03); c.rows((.004,), body_ & (s > -6.9) & (s < -5.0) & (c.nz < -.5), 'x', rivets=0); c.box(1.2,3.2,.62,1.26,'B',where=hull,r=.08,screws=0,w=.012,strip=.03); [c.box(p, q, .06, .42, 'B', where=hull, r=.06) for p, q in ((-3.6,-2.7),(-2.2,-1.3),(4.4,5.4))]
    [c.box(p, q, .62, 1.22, 'T', where=hull, r=.09) for p, q in ((1.0,2.1),(2.4,3.6),(3.9,5.2))]; c.vent(-.2,.45,.66,1.10,'T',n=8,where=hull); c.vent(-2.1,-1.7,.26,.46,'S',n=6,where=body_); c.vent(5.0,5.5,-.12,.14,'S',n=5,where=engine)
    for p, q, r0, r1 in ((1.2,1.9,2.4,2.85),(.9,1.6,3.05,3.5),(.6,1.2,3.75,4.2),(.2,.8,4.45,4.9),(-.2,.35,5.05,5.5),(-.5,.0,5.75,6.3),(2.2,2.9,2.4,3.4)): c.box(p,q,r0,r1,'T',where=wm,r=.07); c.box(p,q,r0,r1,'B',where=wm,r=.07)
    # words and marks
    Y, W = rgb('#e2ab22'), rgb('#e9e2cf'); c.write('CARACARA','S',-3.05,-.02,.13,CAP,where=body_ | engine); c.write('17','S',-7.72,-.10,.36,CREAM,where=body_); c.write('RESCUE','S',-5.75,.02,.08,CAP,where=body_ & ~face); c.shape([(-6.14,.02),(-6.02,.09),(-6.02,.045),(-5.96,.045),(-5.96,-.005),(-6.02,-.005),(-6.02,-.05)],'S',CAP,where=body_); c.shape([(-5.4,.04),(-5.2,.04),(-5.3,-.12)],'S',FACE,where=body_,line=.018)
    c.write('CC 17','S',7.22,2.36,.20,W,where=fm); c.write('17','T',1.3,4.0,.85,W,where=wm & (x > 0)); c.write('NO STEP','T',3.75,3.3,.085,W,where=wm,sym=True); c.write('DANGER JET INTAKE','S',-2.1,.10,.07,FACE,where=engine)
    c.soot((.93,-2.8,.44), 1.8, .09, .9, sym=False); c.soot((.78,5.6,.1), 1.4, .4, .4, where=engine*1.); c.soot((0,-7,-.5), 2.2, .14, .4); c.soot((.8,2.6,-.6), 3, .3, .4)
    c.worn((np.abs(c.line-.5) < .45)*np.clip((P.fbm(x*9, s*9, z*9, 31)-.60)*4, 0, .9)*(hull | wm))
    c.deep(duct, -3.3)
