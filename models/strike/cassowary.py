# Cassowary: the tank killer. A gun with a jet built round it, two fat quiet engines on its shoulders,
# a straight wing full of weapons. The bird is black with a cobalt neck, a red wattle and a horn crest, and it kicks.
from fit import *

body = Tube([(-8.75,.46,.36,.34,-.10,2.2), (-7.9,.54,.44,.50,-.08,2.3), (-6.8,.64,.54,.66,-.04,2.5), (-5.2,.71,.62,.78,0,2.8), (-3,.75,.66,.82,.02,3), (0,.77,.72,.82,.04,3), (3,.72,.70,.70,.08,2.8), (5.5,.52,.56,.46,.16,2.5), (7.6,.30,.34,.24,.26,2.2), (8.9,.12,.14,.12,.33,2)], nose=.95, tail=.35)
chin = Tube([(-8.55,.25,.20,.22,-.47,2.2), (-7.6,.30,.24,.28,-.49,2.4), (-6,.32,.24,.32,-.52,2.6), (-4.2,.20,.2,.26,-.56,2.4), (-3,.06,.1,.12,-.60,2)], nose=.25)
glass = Tube([(-6.95,.08,.10,.30,.36,2), (-6.6,.27,.30,.30,.38,2), (-6.0,.44,.56,.30,.42,2.1), (-5.3,.53,.76,.3,.45,2.15), (-4.4,.56,.84,.3,.48,2.15), (-3.6,.53,.80,.3,.50,2.1), (-2.7,.42,.62,.3,.52,2.1), (-1.6,.30,.40,.3,.54,2), (-.4,.2,.2,.3,.56,2)])
deck = lambda x, s, z: np.maximum(glass(x, s, z), -2.98-s-.25*(z-.5))
crest = Tube([(-3.0,.13,.54,.3,.60,1.9), (-2.3,.125,.80,.3,.60,1.7), (-1.5,.115,.93,.3,.60,1.6), (-.6,.105,.90,.3,.60,1.6), (.6,.095,.66,.3,.60,1.7), (2.0,.085,.36,.3,.60,1.8), (3.6,.05,.14,.3,.56,2)], nose=.12)
outer = Tube([(0,.690,.690,.690,1.16,2.1), (.30,.745,.745,.745,1.16,2.1), (1.4,.80,.80,.80,1.15,2.1)], x=1.26)
nac = Tube([(.06,.703,.703,.703,1.16,2.1), (.30,.745,.745,.745,1.16,2.1), (1.4,.80,.80,.80,1.15,2.1), (2.8,.76,.76,.76,1.14,2.05), (4.1,.63,.63,.63,1.12,2), (4.75,.55,.55,.55,1.11,2)], x=1.26)
throat = Tube([(.02,.605,.605,.605,1.16,2), (.35,.585,.585,.585,1.16,2), (1.6,.62,.62,.62,1.15,2)], x=1.26)
wing = Wing('wing', [(0,-1.75,2.45,0,.155), (2.7,-1.62,2.45,0,.150), (5.0,-1.18,2.16,.20,.135), (7.45,-.70,1.84,.44,.12), (7.86,-.34,1.72,.36,.11)], (0,-.42), 0, camber=.022, tip=.12, rake=.6)
tailp = Wing('tailplane', [(0,6.35,8.45,0,.11), (3.0,6.75,8.40,0,.10)], (0,.33), 0, camber=-.004, tip=.05)
fin = Wing('fin', [(-.62,7.05,8.55,0,.09), (0,6.35,8.62,0,.10), (2.05,7.30,8.95,0,.09), (2.3,7.62,9.0,0,.08)], (3.0,.33), 83, camber=0, tip=.07, rake=.7)
hole = Tube([(-9.6,.165,.165,.165,-.46,2), (-7.75,.165,.165,.165,-.46,2)])
tub = Tube([(-6.55,.10,.4,.35,.55,3), (-6.1,.34,.5,.40,.55,4), (-5.0,.45,.6,.42,.55,4), (-3.6,.42,.6,.42,.55,4), (-3.1,.30,.5,.40,.55,4)])
A = Frame(); A.body(body); A.body(chin, .22); A.body(deck, .10); A.body(crest, .16); A.body(nac, curve((0, .03), (.35, .10), (1.6, .50), (6, .50))); A.wing(wing, .34); A.wing(tailp, .20); A.cut(throat, .10); A.cut(hole, .05); A.cut(tub, .06)
A.under_lip(outer, throat, 0., .28, keep=body)
gearpod = Tube([(-2.75,.20,.18,.18,-.60,2), (-1.8,.27,.24,.26,-.60,2.2), (.4,.29,.24,.30,-.58,2.4), (1.8,.20,.16,.22,-.52,2.2), (3.0,.03,.03,.04,-.46,2)], x=2.35, nose=.7)
B = Frame(); B.body(gearpod); B.wing(wing, .16)

def build():
    skin('hull', A, (-9.0,-1.1), (2.6,9.1,2.1), 30000); skin('gearpod', B, (-2.9,-1.1), (2.9,3.2,.1), 3600, 'gearpod')
    surface(wing, [('flap', 1.40, 4.4, .74), ('aileron', 4.5, 7.3, .72)], u0=.5, steps=3); surface(tailp, [('stab', .62, 2.86, .62)], u0=.1); surface(fin, [('rudder', .10, 1.98, .66)])
    lathe('bullet', (3.0,6.05,.33), (3.0,9,.33), [(0,.02),(.10,.07),(.4,.125),(1.2,.15),(2.2,.12),(2.75,.06),(2.95,.015)], 20, 'skin', both=True)
    Canopy(glass, -6.85, -3.02, A.solid, [(-6.02,.42,.09), (-3.12,-.25,.10)])
    H = (0,-4.55,.98); pilot(H); seat(*H); dash(0,-5.45,.80,.40,2)
    for s0, s1 in ((-6.0,-3.4),): [box('tubside', s0+.4, s1, q*.40-.07, q*.40+.07, .30, .56, .02, m='dark') for q in (-1, 1)]
    lip(outer, throat, 0.); fan(1.26, 1.12, 1.155, .60); fan_exhaust(1.26, 4.72, 1.11, .555)
    gatling(0, -9.55, -.46, .15, 1.9)
    lamp(8.0, .72, wing.put(7.9,0,0)[2]); wicks(wing, (4.8,5.6,6.4,7.2)); wicks(tailp, (1.0,2.0)); probe(-.34,-8.35,.06,.85)
    # weapons, from the body outwards
    x, z = pylon(wing, 1.45, -1.1, 1.5, .26); bomb(x, .25, z-.20, .20, 2.5)
    x, z = pylon(wing, 3.25, -1.15, 1.4, .28); bomb(x, .15, z-.20, .20, 2.5)
    x, z = pylon(wing, 4.15, -.95, 1.3, .26); pod_rockets(x, .15, z-.22, .21, 1.75)
    x, z = pylon(wing, 5.1, -.75, 1.3, .24)
    for dx, dz in ((-.21,-.12), (.21,-.12), (0,-.34)): missile(x+dx, .2, z+dz, .125, 2.35, 'white', seeker='lens')
    x, z = pylon(wing, 6.2, -.55, 1.15, .22); bomb(x, .3, z-.15, .145, 2.1)
    x, z = pylon(wing, 7.1, -.40, 1.05, .16); missile(x, .1, z-.07, .07, 2.9)
    # small things on the skin
    blade(0,-2.1,-.75,.26,.30,-90); blade(0,2.6,-.60,.20,.26,-90); [ball('beacon', (0,s,z), (.05,.09,.05), 'red', 10, 7) for s, z in ((1.6,-.80),)]
    scoop(A, .52, -.2, .70, .10, .09, .5)

# ---- paint
def coat(c):
    import coat as P
    rgb, step = P.rgb, P.step; hull = c.on('hull'); gp = c.on('gearpod'); onwing = gp & (wing(c.a, c.s, c.z) < .012); pods = (gp & ~onwing) | c.on('pylon', 'store'); wm = c.on('wing', 'flap', 'aileron') | onwing; tm = c.on('tailplane', 'stab'); fm = c.on('fin', 'rudder', 'bullet'); x, s, z, a = c.x, c.s, c.z, c.a
    engine = hull & (nac(a, s, z) < .03) & (a > .42); duct = hull & (throat(a, s, z) < .012) & (s > -.05); body_ = hull & ~engine & ~duct; lip_ = c.on('lip')
    BLACK, ASH, BLUE, CYAN, RED, HORN, PALE = [rgb(h) for h in ('#2a2b2e', '#4c4e51', '#163a78', '#2c7688', '#8a2318', '#8f7b57', '#c9c6bb')]
    # plumage: feathers in glossy and dull black, blue ones on the neck
    across = np.where(np.abs(c.nz) > .6, a, z*.9+a*.3+3); e, n, h = P.feathers(across, s+.2*c.cloud, .30, .27); c.col[:] = BLACK; c.col *= (.72+.62*n)[:, None]; c.rough[:] = .34+.26*n; quill = np.clip(1-np.abs(h)*16, 0, 1)*.35+np.clip(1-e/.016, 0, 1)*.9-.35*np.clip(1-np.abs(e-.045)/.035, 0, 1); c.col *= (1+.7*quill)[:, None]
    low = step(-.25, -.55, c.nz)*(~fm); c.col = P.mix(c.col, ASH*(.85+.3*n)[:, None], low*(wm | tm | pods)); c.col[pods] = ASH*.8; c.rough[pods] = .5
    row = s-(e*0)+.0; edge = -3.05+1.1*np.clip((z+.4)/1.2, 0, 1)+.75*(n-.5)-.5*np.clip(-z-.35, 0, 1); neck = body_ & (s < edge); t = np.clip((s+8.8)/5.6, 0, 1); blue = P.mix(np.broadcast_to(CYAN, c.col.shape), BLUE, step(.10, .75, t+.35*(n-.5)+.25*np.clip(z, -1, 1)))
    c.col[neck] = (blue*(.78+.44*n+.5*quill)[:, None])[neck]; c.rough[neck] = .30+.14*n[neck]
    # the wattle: red round the gun, running down the throat
    w = z+.36+.10*np.sin(s*2.1)-.18*(n-.5)+.12*np.clip(s+5.6, 0, 9)-.12*np.clip(-7.9-s, 0, 1); red = body_ & (w < 0) & (s < -3.6); c.col[red] = (RED*(.72+.5*n)[:, None])[red]; c.rough[red] = .38
    horn = body_ & (np.abs(a) < .22) & (z > .98) & (s > -2.96) & (s < 2.6); hz = P.fbm(x*3, s*1.1, z*9, 21); c.col[horn] = (HORN*(.62+.75*hz)[:, None])[horn]; c.rough[horn] = .36
    glare = body_ & (z > .20-.06*(s+6.9)) & (s < -6.5) & (s > -8.35) & (a < .36-.02*(s+6.9)); c.col[glare] = BLACK*.55; c.rough[glare] = .75
    fr = c.on('frame'); c.col[fr] = BLACK*.7; c.rough[fr] = .45
    # engines
    c.col[duct] = PALE*.72; c.rough[duct] = .45; c.col[lip_] = (.52,.51,.49); c.metal[lip_] = 1; c.rough[lip_] = .20+.16*c.fine[lip_]
    band = engine & (np.abs(s-.62) < .055); c.col[band] = RED; noz = c.on('nozzle'); c.col[noz] = (.20,.195,.19); c.metal[noz] = .9; c.rough[noz] = .42; q = c.on('liner'); c.col[q] = (.13,.10,.08); c.metal[q] = .85; c.rough[q] = .5
    # wings and tail
    for w_, m, zs in ((wing, wm, (7.05, 7.35, .035)), (fin, fm, (1.55, 1.85, .035))):
        i, u, v = c.net(w_, m, *(((.13,.42,.70), (1.45,2.35,3.3,4.45,5.6,6.6,7.4)) if w_ is wing else ((.15,.45), (.5,1.05,1.5,2.02)))); b = c.edge(zs[0]-u); c.col[i] = P.mix(c.col[i], BLUE*(.8+.4*n[i])[:, None], b*(~(low[i] > .5) if w_ is wing else 1)); c.col[i] = P.mix(c.col[i], np.broadcast_to(RED, (len(i), 3)), c.edge(np.abs(u-zs[0])-zs[2]))
        c.worn(np.where(np.isin(np.arange(c.n), i), 0, 0)); k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.022, 0, 1)*(.35+.75*c.fine[i]); c.worn(k)
    c.net(tailp, tm, (.14,.40), (.9,1.6,2.3))
    # seams
    c.rings((-8.05,-7.35,-6.15,-5.0,-3.02,-1.85,-.75,.35,1.75,3.2,4.5,5.6,6.6,7.7), body_); c.rows((.30,), body_ & (s < 5.4), 'z'); c.rows((-.36,), body_ & (s > -7.9), 'z'); c.rows((.30,), body_ & (np.abs(c.nz) > .5) & (s > 4.8), 'x')
    c.rings((.42,1.55,2.75,3.95), engine); c.rows((1.16,), engine & (a > 1.3), 'z'); c.rings((-2.05,-.9,.6,1.7), c.on('gearpod')); c.rings((6.6,7.6,8.4), c.on('bullet'), rivets=0)
    # doors
    c.box(-7.2,-5.15,-.30,.22,'S', where=body_, r=.10); c.box(-4.9,-3.2,-.30,.24,'S', where=body_, r=.08); c.box(-2.85,-2.0,-.28,.24,'S', where=body_, r=.08); c.box(4.65,5.45,-.05,.42,'S', where=body_, r=.06); c.box(5.75,6.45,.08,.40,'S', where=body_, r=.05)
    c.box(-6.35,-4.6,0,.30,'B', where=body_, r=.04, screws=0, w=.012, strip=.03); c.rows((.004,), body_ & (s > -6.35) & (s < -4.6) & (c.nz < -.5), 'x', rivets=0); [c.box(p, p+.62, .10, .46, 'B', where=body_, r=.06) for p in (-3.6,-2.6,-1.2,1.4,2.6,3.6)]
    c.box(.62,2.55,1.22,1.80,'S', where=engine, r=.12, strip=.025); c.box(.62,3.6,.66,1.10,'S', where=engine, r=.12, strip=.025); c.box(2.75,3.75,1.25,1.62,'S', where=engine, r=.10); [c.box(p, q, 1.02, 1.5, 'T', where=engine, r=.10) for p, q in ((.7,1.5),(1.7,2.6))]
    c.vent(2.95,3.45,1.32,1.52,'S', n=6, where=engine); c.vent(-1.6,-1.0,-.18,.10,'S', n=7, where=body_); c.vent(4.8,5.2,.05,.24,'S', n=5, where=body_)
    for p, q, r0, r1 in ((-.95,-.35,2.7,3.15), (-.95,-.40,3.55,4.2), (-.55,-.05,4.75,5.4), (-.3,.2,5.9,6.4), (.1,.75,3.0,3.8), (.2,.8,5.0,5.5)): c.box(p, q, r0, r1, 'T', where=wm, r=.08); c.box(p, q, r0, r1, 'B', where=wm, r=.08)
    # words
    W, DARK = PALE*.9, BLACK*.4; c.write('CASSOWARY', 'S', -1.15, .47, .13, W, where=body_); c.write('05', 'S', -5.95, .02, .40, PALE, where=body_, rough=.5); c.write('RESCUE', 'S', -4.05, .13, .085, rgb('#e8b21c'), where=body_); c.shape([(-4.42,.13),(-4.30,.20),(-4.30,.155),(-4.24,.155),(-4.24,.105),(-4.30,.105),(-4.30,.06)], 'S', rgb('#e8b21c'), where=body_)
    c.write('DANGER  JET INTAKE', 'S', .92, .98, .075, rgb('#d8a11a'), where=engine); c.write('NO STEP', 'T', 1.95, 3.0, .085, W, where=wm, sym=True); c.write('NO STEP', 'T', 1.6, 5.7, .085, W, where=wm, sym=True); c.write('CW 05', 'S', 7.95, 1.05, .30, PALE*.9, where=fm); c.write('05', 'T', .35, -6.3, .85, PALE*.75, where=wm, turn=0); c.write('GROUND HERE', 'S', -2.45, -.18, .05, W, where=body_)
    c.shape([(-4.72,.34),(-4.52,.34),(-4.62,.18)], 'S', RED, where=body_, line=.018)
    for k in range(3): p = 7.55+.24*k; c.shape([(p,1.92),(p+.10,1.94),(p+.36,1.36),(p+.26,1.30)], 'S', RED, where=fm)     # three claws on the fins
    # dirt
    c.soot((0,-8.3,-.42), 2.6, .22, .9, .10, where=body_); c.soot((1.26,4.6,1.10), 1.2, .45, .5); c.soot((0,1.2,-.7), 3.5, .25, .55); c.soot((2.35,-.6,-.6), 3.2, .20, .5, where=(c.nz < 0)*1.)
    edge = np.clip((c.fine-.50)*3, 0, 1)*np.clip(1-np.abs(s+8.72)/.30, 0, 1); c.worn(edge*body_); c.worn((np.abs(c.line-.5) < .45)*np.clip((P.fbm(x*9, s*9, z*9, 31)-.60)*4, 0, .9)*(hull | wm))
