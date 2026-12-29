# Ossifrage: the bone breaker. One engine, two pilots in a row, a great cranked arrow of a wing with rows of bombs
# lying flat under it. The bearded vulture carries bones up high and drops them. Rust below, slate above, a black mask and beard.
from fit import *

body = Tube([(-10.2,.02,.02,.02,-.22,2), (-9.7,.14,.13,.14,-.21,2), (-8.7,.33,.30,.32,-.15,2.02), (-7.4,.52,.47,.50,-.07,2.1), (-5.9,.65,.60,.62,-.01,2.2), (-4.2,.74,.68,.70,.02,2.35), (-2.0,.82,.74,.74,.03,2.4), (.6,.90,.80,.78,.04,2.3), (3.2,.89,.82,.80,.04,2.15), (5.6,.81,.79,.78,.04,2.05), (7.5,.72,.72,.72,.04,2)])
glass = Tube([(-7.75,.07,.06,.3,.30,2), (-7.3,.27,.28,.3,.34,2), (-6.6,.45,.54,.3,.40,2.1), (-5.8,.54,.74,.3,.45,2.15), (-4.9,.56,.84,.3,.49,2.15), (-4.0,.55,.88,.3,.52,2.15), (-3.0,.50,.80,.3,.54,2.1), (-1.8,.40,.64,.3,.56,2), (.6,.30,.50,.3,.56,2), (3.6,.24,.42,.3,.54,2), (6.2,.19,.34,.3,.54,2), (7.6,.16,.26,.3,.54,2)])
deck = lambda x, s, z: np.maximum(glass(x, s, z), -2.92-s-.30*(z-.5))
XC = curve((-4,.80), (-2,.80), (0,.66), (2,.5))
cheek = Tube([(-3.72,.42,.60,.60,-.04,2.3), (-2.9,.50,.66,.66,-.04,2.3), (-1.4,.55,.70,.70,-.02,2.3), (.6,.52,.70,.70,.02,2.2), (2.4,.40,.6,.6,.04,2.1)], x=XC)
outer = Tube([(-3.80,.410,.595,.595,-.04,2.3), (-2.9,.50,.66,.66,-.04,2.3), (-1.4,.55,.70,.70,-.02,2.3)], x=XC)
throat = Tube([(-3.80,.345,.525,.525,-.04,2.3), (-2.9,.36,.54,.54,-.04,2.2), (-1.6,.36,.50,.50,-.02,2.1)], x=XC)
lean = lambda x, z: .42*(x-.80)
def leant(T): return lambda x, s, z: T(x, s-lean(x, z)*(1-step(-3.3, -1.4, s)), z)
wing = Wing('wing', [(.35,-1.3,6.35,0,.026), (1.12,-1.3,6.35,0,.029), (1.21,-3.02,6.34,0,.030), (1.52,-2.75,6.33,0,.032), (4.35,2.35,6.20,0,.038), (7.35,4.62,6.35,-.10,.036)], (0,-.12), 0, camber=.006, sharp=.60, tip=.04, rake=.4)
fin = Wing('fin', [(-.15,1.0,7.6,0,.030), (.18,2.1,7.75,0,.040), (.55,3.15,7.9,0,.050), (2.85,6.15,8.55,0,.042), (3.05,6.50,8.6,0,.038)], (0,.95), 90, camber=0, sharp=.6, tip=.05, rake=.6)
keel = Wing('keel', [(-.1,4.7,6.7,0,.05), (.75,5.5,6.75,0,.045)], (.50,-.58), -62, camber=0, sharp=.6, tip=.03)
tub = Tube([(-7.2,.16,.4,.30,.42,3), (-6.7,.35,.5,.36,.42,4), (-5.4,.45,.6,.40,.42,4), (-3.8,.44,.6,.40,.42,4), (-3.0,.30,.5,.38,.42,4)])
chute = Tube([(6.3,.12,.10,.2,1.10,2), (7.2,.19,.18,.3,1.10,2), (8.5,.17,.16,.16,1.10,2), (8.75,.13,.12,.12,1.10,2)], nose=.4, tail=.08)
A = Frame(); A.body(body); A.body(deck, .12); A.body(lambda x, s, z: carve(leant(cheek)(x, s, z), leant(throat)(x, s, z), .02), curve((-3.9, .015), (-3.2, .03), (-1.6, .16), (4, .16))); A.body(chute, .10); A.wing(wing, .24); A.wing(fin, .16); A.wing(keel, .08); A.cut(tub, .06); A.under_lip(leant(outer), leant(throat), -3.80, .26, lean, keep=body, lap=.11, near=.045)
hinge = lambda u: np.interp(u, [1.0,4.3,7.4], [5.42,5.38,5.86])

def build():
    skin('hull', A, (-10.25,-1.25), (2.6,8.95,2.0), 32000)
    surface(wing, [('flap', 1.35, 4.15, hinge), ('aileron', 4.5, 7.2, hinge)], u0=.85, steps=1); surface(fin, [('rudder', .75, 2.75, .74)], u0=0, both=False); surface(keel, u0=0)
    lip(outer, throat, -3.80, .26, lean=lean); Canopy(glass, -7.65, -2.96, A.solid, [(-6.75,.50,.085), (-4.95,-.05,.07), (-3.06,-.30,.09)])
    H = (0,-5.72,.96); pilot(H); seat(*H); dash(0,-6.45,.76,.38,2); H = (0,-4.05,1.10); pilot(H, 'dark'); seat(*H); dash(0,-4.72,.86,.36,2)
    lathe('cone', (.70,-4.45,-.04), (.70,-2,-.04), [(0,.006),(.45,.13),(.95,.25),(1.35,.27),(2.2,.12)], 28, 'skin', both=True, z='cone')     # cones that ride in the cheeks
    fan(.76, -1.75, -.02, .34); nozzle(0, 7.42, .04, .72, 1.40, 18, .76, both=False)
    lamp(7.42, 5.0, float(wing.put(7.35,0,0)[2]), (.03,.12,.025)); wicks(wing, (5.2,6.0,6.8)); probe(0,-10.1,-.22,1.2); ball('beacon', (0,8.30,3.92), (.04,.09,.05), 'red', 10, 7); ball('beacon', (0,.4,-.77), (.05,.1,.05), 'red', 10, 7)
    blade(0,-1.9,1.17,.20,.34); blade(0,-3.4,-.68,.22,.30,-90); [rod('gun', (-.66,-6.55+.0*q,-.30+.07*q), (-.70,-5.0,-.30+.07*q), .020, m='gunmetal') for q in (0, 1)]
    # bombs lying in rows along the wing's edge
    for u, rows in ((1.72, (-.7, 1.55, 3.8)), (2.72, (1.05, 3.3)), (3.72, (2.75,))):
        for s in rows: x, z = pylon(wing, u, s-.75, s+.75, .10, .045, rake=.12); bomb(x, s, z-.165, .165, 2.05, guided=False)
    x, z = pylon(wing, 5.05, 3.2, 5.6, .30); missile(x, 4.3, z-.17, .17, 3.5, 'pale', seeker='dark')
    x, z = pylon(wing, 6.30, 4.1, 5.8, .20); missile(x, 4.8, z-.08, .075, 2.9)
    lathe('store', (0,-2.4,-1.12), (0,9,-1.12), [(t*5.4, max(.015, .36*min(1, (1-(1-min(t/.34, 1))**2.1))*(1-max(0, (t-.62)/.38)**1.9*.95))) for t in np.linspace(0, 1, 22)], 28, 'skin', z='tank'); slab('pylon', [(s, [(-w,-.70),(w,-.70),(w,-.90),(-w,-.90)]) for s, w in ((-1.2,.01),(-.7,.06),(1.2,.06),(1.9,.01))], .01, m='skin', z='pylon')
    for q in (200, 340): fins(0, 2.1, 2.85, -1.12, .16, .30, 1, m='skin', turn=q, z='tank')
    for q in (1, -1): slab('rail', [(s, [(q*7.40,-.27), (q*7.52,-.27), (q*7.52,-.17), (q*7.40,-.17)]) for s in (3.9,4.05,6.3,6.45)], .02, m='gunmetal')
    missile(7.59, 4.7, -.22, .075, 3.0)

# ---- paint
def coat(c):
    import coat as P
    rgb = P.rgb; x, s, z, a = c.x, c.s, c.z, c.a; hull = c.on('hull'); wm, fm, km = c.on('wing', 'flap', 'aileron'), c.on('fin', 'rudder'), c.on('keel'); duct = hull & (leant(throat)(a, s, z) < .012) & (s < -1) & (a > .4); wide = wm | (hull & (wing(a, s, z) < .015) & (a > .95)); body_ = hull & ~duct & ~wide
    SLATE, NIGHT, RUST, OCHRE, CREAM, BLACK, SHAFT, RED = [rgb(h) for h in ('#4a5157', '#23272c', '#9a4a1e', '#c98a4a', '#ddcfb0', '#131315', '#a9aaa2', '#a82318')]
    # long pointed feathers with pale shafts on the upper side
    e, n, h = P.feathers(np.where(np.abs(c.nz) > .55, a, z*.8+a*.4+5), s+.3*c.cloud, .20, .44); shaft = np.clip(1-np.abs(h)/.075, 0, 1)*np.clip((e-.03)/.25, 0, 1)*np.clip(1.15-e/.75, 0, 1); rim = np.clip(1-e/.016, 0, 1)
    slate = P.mix(np.broadcast_to(NIGHT, c.col.shape), SLATE, np.clip(.25+.75*n+.5*(c.cloud-.5), 0, 1)); slate = P.mix(slate, SHAFT, shaft*.62+rim*.22); c.col[:] = slate; c.rough[:] = .42+.14*n
    warm = P.fbm(x*1.1, s*.7, z*1.1, 12); rust = P.mix(np.broadcast_to(RUST, c.col.shape), OCHRE, np.clip((warm-.30)*1.7+.35*(n-.5), 0, 1))*(.86+.24*n)[:, None]; rust = P.mix(rust, CREAM, rim*.35)
    # rust comes up from the belly and forward; slate starts behind the pilots
    line = .30-.075*np.clip(s+3.0, -1.4, 8)-.16*(n-.5)+1.2*np.clip(-3.3-s, 0, 1); m = body_ & (z < line); c.col[m] = rust[m]; c.rough[m] = .44; low = (c.nz < -.25) & (wide | km); lo2 = P.mix(rust, slate, P.step(1.7, 4.6, a+.8*(n-.5))); c.col[low] = lo2[low]
    tk = c.on('tank', 'pylon'); c.col[tk] = P.mix(rust, slate, P.step(-.2, .2, z+1.10))[tk]*.95; c.rough[tk] = .45
    # head: cream with a black mask running from the glass down the cheek, and a beard under the chin
    fade = P.step(-6.4, -4.4, s+.9*(n-.5)+.35*np.clip(-z, 0, 1)); head = body_ & (s < -4.2); c.col[head] = P.mix(np.broadcast_to(CREAM*.96, c.col.shape), rust, fade)[head]*(.92+.16*c.cloud[head])[:, None]
    q = s-(-7.55-.9*(z-.25)); mask = body_ & (np.abs(q) < .33+.20*np.clip(.25-z, 0, 1)+.05*np.sin(z*9)) & (z < .44) & (z > -.62); chin = body_ & (s > -8.35) & (s < -6.35+.75*(P.dice(np.floor(a*26), np.floor(z*0))-.5)) & (c.nz < -.42); c.col[mask | chin] = BLACK; c.rough[mask | chin] = .5
    bill = body_ & (s < -9.35); c.col[bill] = rgb('#6d6f70'); c.rough[bill] = .3; c.rings((-9.35,), body_, rivets=0, w=.012); glare = body_ & (z > .17-.02*(s+7.6)) & (s > -9.0) & (s < -6.9) & (a < .30); c.col[glare] = BLACK; c.rough[glare] = .8; ring_ = c.on('frame'); c.col[ring_] = BLACK*1.4; c.rough[ring_] = .45
    c.shape([(-7.93,.02),(-7.80,.13),(-7.62,.20),(-7.40,.19),(-7.22,.12),(-7.42,.04),(-7.64,.00)], 'S', RED, where=body_); c.disc(-7.60, .10, .070, 'S', rgb('#f3e6bd'), where=body_); c.disc(-7.615, .10, .036, 'S', BLACK*.4, where=body_)     # a slanted eye, not rings: rings look like an air force's roundel
    c.col[duct] = CREAM*.72; lp = c.on('lip'); c.col[lp] = BLACK*1.5; c.rough[lp] = .35; co = c.on('cone'); c.col[co] = P.mix(np.broadcast_to(RUST, c.col.shape), BLACK, P.step(-4.05, -4.1, s))[co]; c.rough[co] = .35
    # wings
    i, u, v = c.net(wing, wm, (), (1.35,2.2,3.2,4.25,5.05,5.7,6.3,6.9,7.22)); lead = c.s[i]-wing.le(u); k = np.zeros(c.n, P.F); k[i] = np.clip(1-lead/.05, 0, 1)*(.30+.72*c.fine[i]); c.worn(k); st = lead < .16; c.col[i[st]] = NIGHT*.7
    for off in (1.0, 2.3): d = (lead-off)*.45; g = u < 4.3; c.draw(i[g], d[g]); c.dots(i[g], d[g]-.02, c.s[i[g]], .055)
    c.rings((-1.2,.4,2.0,3.6,5.0), wide); g = u > 7.0; c.col[i[g]] = RUST; g = np.abs(u-6.98) < .025; c.col[i[g]] = CREAM
    i, u, v = c.net(fin, fm, (.10,.40), (.55,1.1,1.7,2.25,2.78)); k = np.zeros(c.n, P.F); k[i] = np.clip(1-v/.016, 0, 1)*(.30+.72*c.fine[i]); c.worn(k); d = u-(2.05+.35*np.abs(((v*5) % 1)-.5)*2); t = d > 0; c.col[i[t]] = rust[i[t]]; t = (np.abs(d) < .03); c.col[i[t]] = CREAM
    # a bone on the fin, and small ones under the glass for the count
    def bone(p, h_, L, r, color, where, view='S'):
        for q in (-1, 1): [c.disc(p+q*L/2, h_+w*r*.80, r, view, color, where=where, sym=False) for w in (-1, 1)]
        c.shape([(p-L/2,h_-r*.60),(p+L/2,h_-r*.60),(p+L/2,h_+r*.60),(p-L/2,h_+r*.60)], view, color, where=where)
    bone(6.80, 2.42, 1.05, .085, CREAM, fm); [bone(-5.05+.21*j, .27, .135, .017, BLACK, body_) for j in range(7)]
    # engine end
    ex = c.on('nozzle'); h_ = np.clip((s-7.4)/1.45, 0, 1); c.col[ex] = P.mix(np.broadcast_to(np.array((.24,.23,.22), P.F), c.col.shape), np.array((.13,.09,.085), P.F), h_)[ex]; c.metal[ex] = .92; c.rough[ex] = .34+.16*c.fine[ex]; li = c.on('liner'); c.col[li] = (.30,.25,.20); c.metal[li] = .5; c.rough[li] = .6
    hot = body_ & (s > 6.55) & (z < .80) & (a > -1); c.col[hot] = P.mix(np.broadcast_to(np.array((.26,.25,.24), P.F), c.col.shape), np.array((.32,.21,.13), P.F), np.clip(c.streak*1.5-.45, 0, 1))[hot]; c.metal[hot] = .92; c.rough[hot] = .32
    # seams
    c.rings((-8.6,-7.85,-6.9,-5.6,-4.3,-2.95,-1.7,-.4,.9,2.3,3.7,5.1,6.0,6.55), body_); c.rows((.20,), body_ & (s < 6.4), 'z'); c.rows((-.36,), body_ & (s > -8.2) & (s < 6.4), 'z'); c.rings((8.35,7.3), body_ & (z > .8), rivets=0); c.rings((-1.4,.0,1.5), c.on('tank')); c.rows((-1.12,), c.on('tank'), 'z', rivets=0)
    c.box(-6.75,-5.75,-.30,.12,'S',where=body_,r=.08); c.box(-5.45,-4.45,-.30,.10,'S',where=body_,r=.08); c.box(-2.7,-1.9,-.26,.14,'S',where=body_,r=.08); c.box(-1.5,-.6,.26,.60,'S',where=body_,r=.08); c.box(1.1,2.1,.26,.62,'S',where=body_,r=.10,strip=.02); c.box(3.9,4.9,.26,.62,'S',where=body_,r=.10); c.box(5.3,5.9,.28,.55,'S',where=body_,r=.06)
    c.vent(-.2,.35,.32,.56,'S',n=6,where=body_); c.vent(2.6,3.2,.30,.58,'S',n=6,where=body_); c.vent(-6.3,-5.7,-.52,-.36,'S',n=6,where=body_); c.box(-7.2,-5.4,0,.25,'B',where=body_,r=.04,screws=0,w=.012); c.box(.5,2.7,.95,1.45,'B',where=wide | hull,r=.06,screws=0,w=.012,strip=.02)
    for p, q_, r0, r1 in ((.0,.9,1.1,1.6),(1.3,2.2,1.25,1.9),(2.7,3.4,1.3,1.9),(1.6,2.4,2.4,3.0),(3.0,3.8,2.45,3.05),(4.1,4.8,1.4,2.1),(4.0,4.7,3.35,4.0),(4.7,5.2,4.6,5.0),(5.0,5.4,5.8,6.2)): c.box(p,q_,r0,r1,'T',where=wide,r=.08); c.box(p,q_,r0,r1,'B',where=wide,r=.08)
    # words
    W = CREAM; Y = rgb('#e2ab22'); c.write('OSSIFRAGE','S',-1.05,.0,.13,W,where=body_); c.write('23','S',-8.62,-.12,.32,BLACK,where=body_); c.write('RESCUE','S',-6.25,.30,.075,BLACK,where=body_); c.shape([(-6.0,.02),(-5.8,.02),(-5.9,-.14)],'S',RED,where=body_,line=.018); c.write('OS 23','S',6.75,2.02,.24,W,where=fm)
    c.write('23','T',3.55,3.1,1.05,W*.9,where=wide & (x > 0)); c.write('NO STEP','T',5.75,2.6,.09,W,where=wm,sym=True); c.write('DANGER JET INTAKE','S',-3.05,-.32,.065,Y,where=body_)
    c.soot((-.70,-6.5,-.27), 2.0, .09, 1., sym=False); c.soot((0,6.2,.1), 1.4, .6, .35, where=body_*1.); c.soot((0,-1,-.75), 4, .3, .4); c.worn((np.abs(c.line-.5) < .45)*np.clip((P.fbm(x*9, s*9, z*9, 31)-.57)*4, 0, .9)*(hull | wm | fm))
    c.deep(duct, -3.7)
