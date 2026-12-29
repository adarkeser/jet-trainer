# Things a gunship carries. All are built from the tools in form.py, in metres: x right, s aft, z up.
from form import *
cos, sin, pi = math.cos, math.sin, math.pi
rot = lambda a, r, w=0: (cos(a)*r-sin(a)*w, sin(a)*r+cos(a)*w)

# ---- people and cockpits
def crew(x, s, z, k=1., look=0, helmet='helmet'):
    """A pilot in an armoured seat. (x, s, z): middle of the helmet."""
    at = lambda a, b, c: (x+a*k, s+b*k, z+c*k)
    ball(at(0,.01,.01), (.132*k,.155*k,.140*k), helmet, 18, 11); ball(at(0,-.050,.0), (.121*k,.126*k,.082*k), 'visor', 18, 8); ball(at(0,-.03,-.085), (.092*k,.10*k,.085*k), 'skinface', 12, 7)
    box(s-.165*k, s-.085*k, x-.050*k, x+.050*k, z-.135*k, z-.045*k, .02, 'black'); bar([at(.03,-.14,-.10), at(.07,-.16,-.24), at(.12,-.06,-.34)], .016*k, 6, 'rubber')
    for q in (-1, 1): ball(at(q*.125,.015,-.035), (.030*k,.058*k,.065*k), 'dark', 10, 7)
    box(s-.05*k, s+.02*k, x-.05*k, x+.05*k, z+.10*k, z+.165*k, .015, 'dark')                                             # goggle mount
    slab([(s-.15*k, [(x-.14*k,z-.62*k),(x+.14*k,z-.62*k),(x+.15*k,z-.24*k),(x-.15*k,z-.24*k)]), (s-.05*k, [(x-.19*k,z-.64*k),(x+.19*k,z-.64*k),(x+.225*k,z-.17*k),(x-.225*k,z-.17*k)]), (s+.12*k, [(x-.18*k,z-.64*k),(x+.18*k,z-.64*k),(x+.20*k,z-.16*k),(x-.20*k,z-.16*k)])], .06, m='suit')
    box(s-.185*k, s-.10*k, x-.13*k, x+.13*k, z-.56*k, z-.27*k, .03, 'vest')
    for q in (-1, 1):
        box(s-.205*k, s-.16*k, x+q*.075*k-.045*k, x+q*.075*k+.045*k, z-.53*k, z-.43*k, .012, 'vest'); box(s-.165*k, s-.145*k, x+q*.10*k-.020*k, x+q*.10*k+.020*k, z-.60*k, z-.19*k, 0, 'strap')
        bar(bend([at(q*.215,.03,-.23), at(q*.275,-.03,-.46), at(q*.15,-.33,-.50)], 4), [.070*k,.066*k,.062*k,.058*k,.054*k,.050*k,.042*k][:len(bend([(0,0,0),(1,0,0),(1,1,0)], 4))], 8, 'suit'); ball(at(q*.14,-.36,-.50), .050*k, 'vest', 8, 6)
        bar([at(q*.10,-.02,-.64), at(q*.13,-.46,-.60), at(q*.13,-.62,-.98)], [.095*k,.078*k,.055*k], 8, 'suit')
    seat(x, s, z, k)
def seat(x, s, z, k=1.):
    b = lambda s0, s1, x0, x1, z0, z1, r=.02, m='seat': box(s+s0*k, s+s1*k, x+x0*k, x+x1*k, z+z0*k, z+z1*k, r, m)
    b(.14,.22,-.24,.24,-.78,-.02); b(-.36,.20,-.25,.25,-.80,-.70); b(.12,.20,-.13,.13,.0,.17); b(.095,.135,-.11,.11,.015,.155,.02,'canvas')
    for q in (-1, 1): b(-.16,.20,*sorted((q*.255,q*.29)),-.74,-.16); b(.16,.24,*sorted((q*.06,q*.10)),-.1,.05,.01,'steel')
def panel(x, s, z, w=.62, h=.34, n=2, hood=True):
    """Instruments: a hooded board with n screens. (x, s, z): middle of the top edge, facing aft."""
    slab([(s-.22, [(x-w*.42,z-h),(x+w*.42,z-h),(x+w*.40,z-.02),(x-w*.40,z-.02)]), (s, [(x-w/2,z-h),(x+w/2,z-h),(x+w/2,z),(x-w/2,z)])], .04, m='cabin')
    if hood: slab([(s-.26, [(x-w*.44,z-.03),(x+w*.44,z-.03),(x+w*.40,z+.01),(x-w*.40,z+.01)]), (s+.09, [(x-w*.53,z-.015),(x+w*.53,z-.015),(x+w*.47,z+.035),(x-w*.47,z+.035)])], .02, m='canvas')
    k = w/n
    for i in range(n):
        c = x-w/2+k*(i+.5); a = k*.38; box(s-.01, s+.012, c-a-.014, c+a+.014, z-.05-2*a-.014, z-.036, .006, 'black'); box(s+.008, s+.016, c-a, c+a, z-.05-2*a, z-.05, 0, 'screen')
        for j in range(5): box(s+.010, s+.022, c-a+.02+j*a*.42, c-a+.05+j*a*.42, z-.05-2*a-.035, z-.05-2*a-.020, 0, 'gray')
def stick(x, s, z): bar([(x,s,z-.42),(x,s-.02,z-.12),(x,s+.02,z)], [.016,.014,.024], 6, 'steel'); ball((x,s+.025,z+.02), (.026,.030,.045), 'black', 8, 6)
def office(x, s, z, k=1., screens=2, w=.62): crew(x, s, z, k); panel(x, s-.78*k, z-.24*k, w, .36, screens); stick(x, s-.40*k, z-.52*k)
def wiper(a, b, off=(0,-.02,.03)):
    a, b = np.array(a, float), np.array(b, float); o = np.array(off); bar([a, a+o*1.4, b+o], [.012,.010,.006], 5, 'black'); d = (b-a)*.33; bar([b-d+o*.7, b+d*.6+o*.7], .010, 4, 'rubber'); ball(a, .024, 'dark', 8, 6)

# ---- rotors. All are drawn round (0, 0, 0) with the axis along z, FRAMES puts them on the aircraft
AIR = [(0,0),(.012,.35),(.05,.68),(.14,.95),(.30,1.),(.50,.80),(.75,.42),(1,.05),(1,-.03),(.70,-.18),(.40,-.42),(.18,-.55),(.05,-.42),(.012,-.22)]
def blades(n, R, chord, g='rotor', root=.9, z=0, tip='swept', k=1., droop=.10, thick=.105, twist=.16, turn=1, band=True, cuff=True, start=0., m='blade'):
    """turn: 1 spins one way, -1 the other (which edge goes first). tip: swept, square, paddle or hook."""
    TIP = {'swept': [(.90,0,1),(.94,0,1),(.965,.10,.93),(.985,.24,.80),(1,.42,.58)], 'square': [(.90,0,1),(.96,0,1),(.985,0,1),(1,0,.97)], 'paddle': [(.86,0,1),(.90,-.14,1.12),(.935,-.16,1.22),(.965,.05,1.12),(.985,.22,.90),(1,.40,.62)], 'hook': [(.87,0,1),(.91,-.12,1.06),(.94,.0,1.04),(.97,.32,.82),(1,.72,.45)]}[tip]
    U = [(root,.0,.50),(root+.05*R,.0,.55),(root+.12*R,.0,1.)]+[(R*q,0,1) for q in np.linspace(root/R+.17, .84, 9)]+[(R*q,a,b) for q, a, b in TIP]
    for i in range(n):
        a = start+i*2*pi/n; V = []
        for r, back, c in U:
            f = r/R; tw = twist*(.72-f); th = chord*thick*(1.7 if f < root/R+.07 else 1)*(1 if f < .9 else 1-.55*(f-.9)/.1); c *= chord; lift = -droop*max(0, (f-root/R))**1.7*R/6
            sec = []
            for u, h in AIR: w = (back*chord+u*c-chord*.28)*turn; x, y = rot(a, r, w); sec.append((x, y, z+lift+h*th*.62-(u*c-chord*.28)*math.tan(tw)))
            V.append(sec)
        VV, F = skinrings(V); L = len(AIR); M = []
        for j in range(len(U)-1):
            f = (U[j][0]+U[j+1][0])/2/R; b = 'bladeband' if band and .945 < f < .975 else m
            M += ['steel' if q in (0, 1, L-1, L-2) and f > .33 else b for q in range(L)]
        add(VV, F, g=g, mats=M+[m, m], angle=50)
        for r in np.linspace(R*.55, R*.80, 3):                       # trim tabs
            p = [rot(a, q, w*turn) for q, w in ((r-.16*k, chord*.70), (r+.16*k, chord*.70), (r+.16*k, chord*.80), (r-.16*k, chord*.80))]; l = -droop*(r/R-root/R)**1.7*R/6; plate([(x, y, z+l) for x, y in p], .006, 2, 'gun', g=g)
        if cuff:
            for r in (root+.02, root+.13*k): x, y = rot(a, r, 0); turned((x,y,z-.075*k), (x,y,z+.075*k), [(0,.022*k),(.01*k,.034*k),(.14*k,.034*k),(.15*k,.022*k)], 8, 'metal', g=g)
def mast(at, z0, r=.12, swash=.30, k=1., boot=True):
    """The still part under a rotor: shaft housing, boot and the lower half of the tilting ring. at: rotor centre."""
    x, s, z = at; turned((x,s,z0), (x,s,z-.02), [(0,r*1.9),(.05,r*1.9),(.09,r*1.35),(max(z-z0-swash-.10, .10),r*1.25)], 20, 'dark'); rod((x,s,z0), (x,s,z), r, seg=16, m='metal')
    zz = z-swash; turned((x,s,zz-.09*k), (x,s,zz-.02*k), [(0,.20*k),(.015*k,.30*k),(.055*k,.30*k),(.07*k,.22*k)], 22, 'gray')
    for i in range(3): a = i*2*pi/3+.5; p, q = rot(a, .28*k); bar([(x+p*1.1,s+q*1.1,z0-.02), (x+p,s+q,zz-.06*k)], .026*k, 7, 'metal'); turned((x+p*1.1,s+q*1.1,z0-.05), (x+p*1.05,s+q*1.05,z0+.14*k), [(0,.044*k),(.19*k,.040*k)], 9, 'dark')
def hub(n, k=1., g='rotor', swash=.30, reach=.9, style='arms', start=0., turn=1, cap=True):
    """The turning head: two star plates, a bearing block and a damper per blade, and the links down to the ring."""
    turned((0,0,-.17*k), (0,0,.17*k), [(0,.13*k),(.02*k,.17*k),(.12*k,.18*k),(.20*k,.18*k),(.32*k,.17*k),(.34*k,.12*k)], 22, 'steel', g=g)
    if cap: turned((0,0,.16*k), (0,0,.30*k), [(0,.15*k),(.03*k,.155*k),(.06*k,.11*k),(.12*k,.10*k),(.14*k,.05*k)], 18, mats=['metal','gray','gray','metal'], g=g)
    turned((0,0,-swash-.015*k), (0,0,-swash+.06*k), [(0,.21*k),(.01*k,.31*k),(.06*k,.31*k),(.075*k,.24*k)], 24, 'metal', g=g)
    for i in range(8): a = i*pi/4; x, y = rot(a, .135*k); turned((x,y,.15*k), (x,y,.185*k), [(0,.014*k),(.035*k,.014*k)], 6, 'chrome', g=g)
    for i in range(n):
        a = start+i*2*pi/n; P = lambda r, w, z: (*rot(a, r, w*turn), z*k); r1 = .52*k
        for q in (-1, 1): plate([P(.10*k,-.15*k,q*.095), P(r1*.75,-.105*k,q*.095), P(r1,-.075*k,q*.095), P(r1+.03*k,0,q*.095), P(r1,.075*k,q*.095), P(r1*.75,.105*k,q*.095), P(.10*k,.15*k,q*.095)], .032*k, 2, 'steel', g=g)
        turned(P(.24*k,0,0), P(.50*k,0,0), [(0,.060*k),(.02*k,.076*k),(.05*k,.076*k),(.06*k,.066*k),(.10*k,.066*k),(.11*k,.078*k),(.15*k,.078*k),(.16*k,.066*k),(.24*k,.066*k),(.26*k,.05*k)], 14, mats=['rubber','rubber','steel','rubber','steel','rubber','steel','rubber','steel'], g=g)
        x, y, _ = P(r1-.01*k, 0, 0); turned((x,y,-.135*k), (x,y,.135*k), [(0,.028*k),(.02*k,.042*k),(.25*k,.042*k),(.27*k,.028*k)], 10, 'metal', g=g)
        L = max(reach-.46*k, .1); V, F = skinrings([[P(r, w, z) for w, z in rounded([(-b,-c),(b,-c),(b,c),(-b,c)], .03*k, 2)] for r, b, c in ((.46*k,.055*k,.050),(.46*k+L*.35,.075*k,.062),(reach-.02,.085*k,.066),(reach+.20*k,.080*k,.055),(reach+.24*k,.06*k,.04))]); add(V, F, 'steel', g=g, angle=40)   # the cuff that grips the blade
        bar([P(.46*k+L*.4,-.06*k,-.01), P(.46*k+L*.35,-.20*k,-.03), P(.40*k,-.23*k,-.04)], [.036*k,.032*k,.028*k], 7, 'steel', g=g)      # pitch horn
        lo, hi = P(.29*k,-.17*k,0), P(.40*k,-.23*k,0); lo, hi = (lo[0],lo[1],-swash+.03*k), (hi[0],hi[1],-.06*k); bar([lo, hi], .017*k, 7, 'metal', g=g); d = np.subtract(hi, lo); turned(np.add(lo,d*.3), np.add(lo,d*.7), [(0,.024*k),(.4*np.linalg.norm(d),.024*k)], 8, 'gun', g=g)
        for e in (lo, hi): ball(e, .032*k, 'chrome', 8, 6, g=g)
        if style == 'arms':
            A, B = P(.20*k,.19*k,.02), P(.46*k+L*.55,.13*k,.02); d = np.subtract(B, A); l = np.linalg.norm(d); turned(A, B, [(0,.028*k),(.05*l,.046*k),(.52*l,.046*k),(.55*l,.020*k),(.95*l,.020*k),(l,.030*k)], 10, mats=['gray','gray','gray','chrome','gray'], g=g)
def scissors(at, z, k=1.):
    x, s, _ = at; bar([(x+.16*k,s,z+.10*k),(x+.40*k,s+.02,z+.02*k),(x+.26*k,s+.04,z-.10*k)], .022*k, 6, 'steel')
def tailrotor(at, R, n=4, chord=.24, side=1, k=1., pairs=False, housing=True, g='tail', tip='square', cant=0):
    """side: 1 on the right, -1 on the left."""
    x, s, z = at; FRAMES[g] = (at, (side*cos(cant), 0, sin(cant)))
    if housing: turned((x-side*.34,s,z), (x-side*.02,s,z), [(0,.17*k),(.06,.19*k),(.17,.17*k),(.21,.11*k),(.32,.09*k)], 18, m='skin'); rod((x-side*.05,s,z), (x+side*.05,s,z), .05*k, m='metal')
    turned((0,0,-.10*k), (0,0,.12*k), [(0,.07*k),(.02*k,.10*k),(.17*k,.10*k),(.20*k,.06*k),(.22*k,.03*k)], 14, 'steel', g=g); turned((0,0,-.03*k), (0,0,.0), [(0,.16*k),(.03*k,.16*k)], 16, 'metal', g=g)
    for i in range(n):
        a = (i*2*pi/n) if not pairs else [0, .96, pi, pi+.96][i]; zz = (.05 if pairs and i % 2 else -.03)*k*1.4 if pairs else 0; p = rot(a, R*.10), rot(a, R*.32); turned((*p[0],zz), (*p[1],zz), [(0,.052*k),(R*.08,.052*k),(R*.10,.036*k),(R*.22,.038*k)], 9, 'steel', g=g); bar([(*rot(a, R*.12, -.09*k),zz+.06*k), (*rot(a, R*.26, -.075*k),zz+.01*k)], .014*k, 6, 'chrome', g=g)
        blades(1, R, chord, g, R*.27, zz, tip, .5*k, droop=0, thick=.12, twist=.20, start=a, cuff=False)
def prop(at, R, n=8, chord=.22, g='prop', k=1.):
    """A pusher propeller behind the tail: broad curved blades and a long spinner."""
    FRAMES[g] = (at, (0, 1, 0)); turned((0,0,-.18*k), (0,0,.55*k), [(0,.235*k),(.03*k,.25*k),(.22*k,.25*k),(.40*k,.20*k),(.58*k,.12*k),(.70*k,.05*k),(.73*k,.01*k)], 26, 'dark', g=g, angle=30)
    for i in range(n):
        a = i*2*pi/n; V = []
        for f, c, sw, tw in ((.16,.55,0,1.05),(.25,.70,-.05,.98),(.38,.95,-.12,.84),(.52,1.1,-.16,.70),(.66,1.12,-.10,.58),(.80,1.0,.06,.49),(.91,.78,.30,.43),(.97,.52,.52,.40),(1,.22,.70,.39)):
            V.append([(*rot(a, f*R, (sw*.5+u-.4)*c*chord*cos(tw)-h*chord*.07*sin(tw)), (sw*.5+u-.4)*c*chord*sin(tw)+h*chord*.07*cos(tw)) for u, h in AIR])
        VV, F = skinrings(V); L = len(AIR); add(VV, F, g=g, mats=[('bladeband' if j == 6 else 'blade') for j in range(8) for _ in range(L)]+['blade']*2, angle=50)
def fan(at, R, n=11, g='tail', width=.30, stators=8, side=1):
    """The fan inside a tail fin. The ring itself belongs to the fin."""
    x, s, z = at; FRAMES[g] = (at, (side, 0, 0))
    turned((0,0,-.10), (0,0,.16), [(0,.17*R/.6),(.10,.18*R/.6),(.17,.15*R/.6),(.23,.09*R/.6),(.26,.02)], 20, 'gray', g=g)
    for i in range(n): a = i*2*pi/n+(.10 if i % 2 else 0); blades(1, R*.975, .16*R/.6, g, R*.26, 0, 'square', .3, 0, .11, .5, start=a, band=False, cuff=False)
    for i in range(stators): a = i*2*pi/stators+.2; c, q = cos(a), sin(a); turned((x-side*.13,s+c*.10,z+q*.10), (x-side*.13,s+c*(R+.03),z+q*(R+.03)), [(0,.030),(R*.9,.022)], 7, 'dark')
    turned((x-side*.24,s,z), (x-side*.06,s,z), [(0,.05),(.03,.14*R/.6),(.18,.17*R/.6)], 18, 'dark')

# ---- guns and stores
def chingun(s, z, kind='chain', yaw=0, drop=.30, k=1., x=0, L=None):
    """A gun under the nose. (s, z): where its turret meets the belly."""
    c0, s0 = cos(yaw), sin(yaw); P = lambda a, b, c: (x+(a*c0-b*s0)*k, s+(b*c0+a*s0)*k, z+c*k)
    turned(P(0,0,.06), P(0,0,-.16), [(0,.34*k),(.10*k,.34*k),(.12*k,.30*k),(.17*k,.29*k),(.22*k,.22*k)], 28, mats=['gray','dark','dark','dark']); zz = -drop
    def arm(q): V, F = skinrings([[P(q*a, b, c) for b, c in rounded([(-.20,-.10),(.16,-.10),(.12,zz-.05),(-.10,zz-.07)], .04, 3)] for a in (.105, .15)]); add(V, F, 'dark')
    for q in (-1, 1): arm(q); turned(P(q*.10,0,zz), P(q*.175,0,zz), [(0,.05*k),(.055*k,.05*k),(.075*k,.03*k)], 12, 'steel')
    def block(b0, b1, w, h0, h1, m='gun'): V, F = skinrings([[P(a, b, zz+c) for a, c in rounded([(-w,h0),(w,h0),(w,h1),(-w,h1)], .02, 2)] for b in (b0, b1)]); add(V, F, m)
    if kind == 'chain':                                       # one long barrel, 30 mm
        L = L or 1.75; block(-.36,.50,.085,-.075,.085); block(-.10,.36,.060,.08,.135,'steel'); block(.46,.60,.055,-.05,.05,'steel'); turned(P(0,-.34,zz+.01), P(0,-L,zz+.01), [(0,.050*k),(.18*k,.050*k),(.20*k,.036*k),(.60*k,.034*k),((L-.36)*k-.22*k,.030*k),((L-.36)*k-.21*k,.044*k),((L-.34)*k,.044*k)], 14, 'gun')
        for i in range(3): b = -L+.05+i*.055; turned(P(0,b,zz+.01), P(0,b+.022,zz+.01), [(0,.050*k),(.022*k,.050*k)], 12, 'steel')
        for q in (-1, 1): bar([P(q*.055,-.30,zz-.03), P(q*.055,-.72,zz-.02)], .012*k, 6, 'steel')
        turned(P(0,-.70,zz+.01), P(0,-.76,zz+.01), [(0,.066*k),(.06*k,.066*k)], 12, 'gun'); bar(bend([P(.09,.10,zz+.02), P(.24,.12,zz+.06), P(.24,.05,-.06)], 6), .045*k, 6, 'steel')
    if kind == 'gatling':                                     # three barrels, 20 mm
        L = L or 1.45; block(-.18,.42,.095,-.085,.085); turned(P(0,-.18,zz), P(0,-.30,zz), [(0,.09*k),(.02*k,.10*k),(.10*k,.10*k),(.12*k,.08*k)], 18, 'steel')
        for i in range(3): a = i*2*pi/3+.5; rod(P(.046*cos(a),-.28,zz+.046*sin(a)), P(.046*cos(a),-L,zz+.046*sin(a)), .021*k, seg=9, m='gun')
        for b in (-.62, -1.0, -L+.09): turned(P(0,b,zz), P(0,b-.045,zz), [(0,.066*k),(.01*k,.080*k),(.035*k,.080*k),(.045*k,.066*k)], 18, 'steel')
        bar(bend([P(.10,.16,zz+.03), P(.27,.20,zz+.05), P(.27,.10,-.04)], 6), .050*k, 6, 'steel')
    if kind == 'twin':                                        # two barrels side by side, 23 mm, in a round housing
        L = L or 1.55; turned(P(-.16,0,zz), P(.16,0,zz), [(0,.12*k),(.03*k,.16*k),(.29*k,.16*k),(.32*k,.12*k)], 22, 'gray'); block(-.24,.34,.13,-.09,.08)
        for q in (-1, 1): turned(P(q*.055,-.20,zz), P(q*.055,-L,zz), [(0,.042*k),(.30*k,.042*k),(.32*k,.027*k),((L-.36)*k,.025*k),((L-.35)*k,.040*k),((L-.20)*k,.046*k)], 12, 'gun')
        turned(P(0,-.62,zz), P(0,-.68,zz), [(0,.03*k),(.01*k,.095*k),(.05*k,.095*k),(.06*k,.03*k)], 12, 'steel')
def ring_of(n, r, a0=0): return [(r*cos(a0+i*2*pi/n), r*sin(a0+i*2*pi/n)) for i in range(n)]
def lugs(x, s0, s1, z, both=True, m='steel'):
    for s in (s0, s1): box(s-.03, s+.03, x-.025, x+.025, z, z+.07, 0, m, both=both)
def rockets(x, s, z, L=1.65, r=.20, n=19, both=True, m='store', loaded=True, taper=True):
    """A rocket pod with open tubes. (x, s, z): the middle of its front face."""
    face = []; rings_ = {7: [(1,0),(6,.62)], 19: [(1,0),(6,.40),(12,.78)], 12: [(4,.32),(8,.74)], 20: [(1,0),(7,.42),(12,.80)]}[n]
    for c, q in rings_: face += [(a*r, b*r) for a, b in (ring_of(c, q, .26 if c == 12 else 0) if q else [(0, 0)])]
    t = r*{7: .235, 19: .150, 12: .165, 20: .145}[n]; turned((x,s,z), (x,s+L,z), [(0,.02),(0,r*.93),(.03,r),(L*.30,r),(L*.305,r*1.018),(L*.33,r*1.018),(L*.335,r),(L*.62,r),(L*.625,r*1.018),(L*.65,r*1.018),(L*.655,r),(L*(.86 if taper else .985),r),(L,r*(.62 if taper else .95))], 32, mats=['gray',m,m,'steel','steel','steel',m,'steel','steel','steel',m,m], both=both, angle=30)
    for a, b in face:
        turned((x+a,s-.012,z+b), (x+a,s-.002,z+b), [(0,t*.80),(0,t),(.012,t)], 12, 'steel', both=both, caps=(False, False), solid=False); turned((x+a,s-.004,z+b), (x+a,s-.002,z+b), [(0,t*.84),(.002,t*.84)], 12, 'black', both=both)
        if loaded: turned((x+a,s-.10*t/.03,z+b), (x+a,s-.003,z+b), [(0,.004),(.02,t*.30),(.06,t*.58),(.097*t/.03,t*.72)], 8, mats=['brass','store','store'], both=both)
def fins(x, s0, s1, z, r, span, n=4, a0=pi/4, sweep=.5, t=.008, m='dark', both=True):
    for i in range(n):
        a = a0+i*2*pi/n; c, q = cos(a), sin(a); nx, nz = -q*t/2, c*t/2; p = [(s0,r),(s0+(s1-s0)*sweep,span),(s1,span),(s1,r)]; V, F = skinrings([[(x+c*b+e*nx, a_, z+q*b+e*nz) for a_, b in p] for e in (-1, 1)]); add(V, F, m, both=both)
def missile(x, s, z, L=1.63, r=.089, both=True, m='store', nose='lens', front=.35):
    """An anti-tank missile, nose at s."""
    turned((x,s,z), (x,s+L,z), [(0,.012),(.012,r*.42),(.035,r*.72),(.075,r*.94),(.11,r),(.20,r),(.205,r*1.01),(.235,r*1.01),(.24,r),(L*.55,r),(L*.555,r*1.01),(L*.575,r*1.01),(L*.58,r),(L-.02,r),(L,r*.8)], 18, mats=[nose]*3+[m,m,'yellow','yellow',m,m,'brown','brown',m,m,'black'], both=both, angle=30)
    fins(x, s+front, s+front+.10, z, r*.9, r*1.75, sweep=.6, both=both); fins(x, s+L-.36, s+L-.05, z, r*.9, r*1.95, sweep=.45, both=both)
def quad(x, s, z, both=True, m='store', L=1.63, gap=.34):
    """A rack of four anti-tank missiles under a pylon. z: the pylon's foot."""
    box(s+.32, s+1.30, x-.06, x+.06, z-.12, z, .02, 'gray', both=both)
    for q in (-1, 1):
        for d in (0, 1): zz = z-.20-d*gap; box(s+.18, s+1.42, x+q*gap/2-.022, x+q*gap/2+.022, zz+.085, zz+.125, .008, 'steel', both=both); missile(x+q*gap/2, s, zz, L, both=both, m=m)
        plate([(x+q*.03,s+.45,z-.03),(x+q*gap/2,s+.45,z-.09),(x+q*gap/2,s+.45,z-.20-gap+.11),(x+q*.03,s+.45,z-.20-gap+.05)], .06, 1, 'gray', both=both); plate([(x+q*.03,s+1.15,z-.03),(x+q*gap/2,s+1.15,z-.09),(x+q*gap/2,s+1.15,z-.20-gap+.11),(x+q*.03,s+1.15,z-.20-gap+.05)], .06, 1, 'gray', both=both)
def tubes(x, s, z, n=(3, 2), r=.085, L=1.85, both=True, m='store', gap=2.35, cap='gray'):
    """Missiles in launch tubes, side by side under a beam. z: top of the pack."""
    for i in range(n[0]):
        for j in range(n[1]): a, b = x+(i-(n[0]-1)/2)*r*gap, z-r*1.3-j*r*gap; turned((a,s,b), (a,s+L,b), [(0,.02),(.0,r*.80),(.03,r*1.02),(.09,r*1.10),(.12,r*1.10),(.125,r),(L*.35,r),(L*.355,r*1.07),(L*.38,r*1.07),(L*.385,r),(L*.75,r),(L*.755,r*1.07),(L*.78,r*1.07),(L*.785,r),(L-.10,r),(L-.09,r*1.10),(L,r*1.05)], 18, mats=[cap,cap,'steel','steel',m,m,'steel','steel',m,m,'steel','steel',m,m,'steel','steel'], both=both, angle=30)
    w = r*gap*(n[0]-1)/2+.05
    for f in (.36, .765): box(s+L*f-.03, s+L*f+.03, x-w, x+w, z-r*1.3-(n[1]-1)*r*gap-.02, z+.02, .008, 'steel', both=both)
    box(s+L*.25, s+L*.86, x-.06, x+.06, z-.03, z+.05, .012, 'gray', both=both)
def aam(x, s, z, L=1.55, r=.045, both=True, m='pale', rail=True, up=True):
    """A small air-to-air missile on its rail."""
    turned((x,s,z), (x,s+L,z), [(0,.010),(.015,r*.62),(.045,r*.92),(.07,r),(.30,r),(.31,r*1.12),(.34,r*1.12),(.35,r),(L-.02,r),(L,r*.7)], 14, mats=['lens']*3+['gray','brass','brass','brass',m,'black'], both=both, angle=30); fins(x, s+.20, s+.27, z, r*.9, r*2.6, sweep=.7, both=both); fins(x, s+L-.22, s+L-.03, z, r*.9, r*3.0, sweep=.45, both=both)
    if rail: d = 1 if up else -1; box(s+.22, s+L+.06, x-.025, x+.025, *sorted((z+d*r*1.05, z+d*(r*1.05+.075))), .008, 'gray', both=both)
def droptank(x, s, z, L=2.9, r=.29, both=True, m='skin'):
    turned((x,s,z), (x,s+L,z), [(L*(1-cos(q))/2*1., r*max(sin(q), .03)**.72) for q in np.linspace(.02, pi-.02, 26)], 32, m, both=both); fins(x, s+L*.78, s+L*.96, z, r*.35, r*1.05, 3, -pi/2, .5, .014, m, both)
    ball((x+.02,s+L*.42,z+r), (.05,.05,.015), 'steel', 10, 5, both=both)
def gunpod(x, s, z, both=True, m='store', L=1.9, r=.17, n=6):
    turned((x,s,z), (x,s+L,z), [(0,r*.50),(.05,r*.72),(.25,r*.96),(.45,r),(L*.75,r),(L,r*.30)], 26, m, both=both)
    for a, b in ring_of(n, r*.28): rod((x+a,s-.42,z+b), (x+a,s+.05,z+b), .014, seg=8, m='gun', both=both)
    for q in (-.36, -.12): turned((x,s+q,z), (x,s+q+.03,z), [(0,r*.38),(.03,r*.38)], 14, 'steel', both=both)
def pylon(x, s0, s1, z0, z1, w=.055, both=True, m='skin', rake=.12, drop=.03):
    """From the wing (z0) down to a store (z1)."""
    q = lambda s, a: (s, [(x-a,z1),(x+a,z1),(x+a,z0),(x-a,z0)]); L = s1-s0; V, F = skinrings([[(x+a*u, (s0+L*t)+(rake if v else 0), z0 if v else z1) for v, u, t in [(0,0,0),(0,1,.16),(0,1,.80),(0,0,1),(0,-1,.80),(0,-1,.16)]] for a in (w,)]+[[(x+w*u, s0+rake+(L-rake*.5)*t, z0) for u, t in [(0,0),(1,.16),(1,.80),(0,1),(-1,.80),(-1,.16)]]]); add(V, F, m, both=both, angle=25)
    box(s0+L*.18, s0+L*.82, x-.030, x+.030, z1-drop, z1, .008, 'steel', both=both)

# ---- eyes and ears
def turret(c, r=.21, both=False, m='dark', yaw=0, mount=True, windows=3, up=False):
    """A ball full of cameras. c: middle of the ball. mount: a collar above it (below it with up)."""
    x, s, z = c; ball(c, (r,r,r*1.02), m, 28, 18, both=both); d = -1 if up else 1
    if mount: turned((x,s,z+d*r*.55), (x,s,z+d*r*1.35), [(0,r*.88),(r*.20,r*1.02),(r*.60,r*1.02),(r*.80,r*.92)], 28, 'gray', both=both)
    for q in (-1, 1): turned((x+q*r*.86,s,z), (x+q*r*1.08,s,z), [(0,r*.50),(r*.15,r*.46),(r*.22,r*.34)], 18, 'gray', both=both)
    def eye(a, b, e, lens): d = np.array([sin(a)*cos(b), -cos(a)*cos(b), sin(b)]); p = np.array(c)+d*r*.90; turned(p, p+d*r*.16, [(0,e*r*1.18),(r*.13,e*r*1.18),(r*.14,e*r)], 20, 'black', both=both); turned(p+d*r*.12, p+d*r*.145, [(0,e*r),(r*.025,e*r*.92)], 20, lens, both=both)
    for a, b, e, l in [(-.42,-.05,.36,'lens'),(.44,.16,.27,'amberlens'),(.40,-.36,.17,'lens'),(.02,.42,.13,'lens')][:windows+1]: eye(a+yaw, b, e, l)
def nosesight(s, z, k=1., x=0, m='skin'):
    """Two drums on a neck, one above the other, as gunships wear on the nose. (s, z): middle of the lower drum's back."""
    turned((x,s,z+.62*k), (x,s,z+.20*k), [(0,.15*k),(.42*k,.17*k)], 20, 'dark')
    turned((x-.33*k,s,z), (x+.33*k,s,z), [(0,.17*k),(.02*k,.235*k),(.05*k,.25*k),(.61*k,.25*k),(.64*k,.235*k),(.66*k,.17*k)], 30, m, angle=30)
    for a, w, l in ((-.135,.085,'lens'), (.12,.10,'amberlens')): box(s-.262*k, s-.22*k, x+(a-w-.02)*k, x+(a+w+.02)*k, z-.12*k, z+.12*k, .02, 'black'); box(s-.268*k, s-.25*k, x+(a-w)*k, x+(a+w)*k, z-.10*k, z+.10*k, .012, l)
    turned((x-.20*k,s+.03*k,z+.42*k), (x+.20*k,s+.03*k,z+.42*k), [(0,.12*k),(.02*k,.165*k),(.38*k,.165*k),(.40*k,.12*k)], 26, m, angle=30); box(s-.155*k, s-.10*k, x-.11*k, x+.11*k, z+.34*k, z+.50*k, .02, 'black'); box(s-.162*k, s-.14*k, x-.09*k, x+.09*k, z+.36*k, z+.48*k, .012, 'lens')
def radardome(at, z, r=.62, h=.30, m='skin'):
    """The flat drum above a rotor. It does not turn."""
    x, s, _ = at; rod((x,s,z-.35), (x,s,z+.05), .07, seg=14, m='metal'); turned((x,s,z), (x,s,z+h*1.35), [(0,.16),(.02,r*.55),(.05,r*.88),(h*.32,r*.985),(h*.60,r),(h*.92,r*.97),(h*1.12,r*.84),(h*1.27,r*.52),(h*1.35,.02)], 44, m, angle=40); turned((x,s,z-.10), (x,s,z+.01), [(0,.11),(.03,.17),(.11,.19)], 18, 'dark')
def warner(p, d, r=.062, both=True, lens='lens'):
    """A missile warning eye: a stub cone with a lens. d: where it looks."""
    p, d = np.array(p, float), np.array(d, float); d /= np.linalg.norm(d); turned(p-d*.05, p+d*r*1.35, [(0,r*1.25),(.05+r*.5,r*1.15),(.05+r*1.1,r*.95),(.05+r*1.35,r*.80)], 16, 'gray', both=both); turned(p+d*r*1.2, p+d*r*1.55, [(0,r*.72),(r*.2,r*.6),(r*.33,r*.2)], 14, lens, both=both)
def puck(p, d, r=.05, both=True): p, d = np.array(p, float), np.array(d, float); d /= np.linalg.norm(d); turned(p-d*.03, p+d*r*.7, [(0,r),(.03+r*.35,r*.95),(.03+r*.7,r*.45)], 14, 'dark', both=both)
def flares(x, s, z, both=True, w=.34, h=.24, nx=6, nz=5, out=.05):
    box(s, s+w, x-.10, x+out, z, z+h, .010, 'gray', both=both)
    for i in range(nx):
        for j in range(nz): box(s+.018+i*(w-.03)/nx, s+.018+(i+.80)*(w-.03)/nx, x+out-.003, x+out+.005, z+.016+j*(h-.03)/nz, z+.016+(j+.78)*(h-.03)/nz, 0, 'pale' if (i*3+j*5) % 7 else 'black', both=both)
def fin_aerial(x, s, z, h=.28, c=.22, down=False, m='dark', both=False, t=.12): d = -1 if down else 1; foil([(0,s,s+c,0,t),(h,s+c*.55,s+c*1.05,0,t)], lambda u, a, b: (x+b, a, z+d*u), m, 7, tipround=True, both=both)
def whip(p, L=1.1, back=.55, m='black', both=False): x, s, z = p; turned((x,s,z-.03), (x,s,z+.07), [(0,.03),(.06,.026),(.10,.014)], 10, 'dark', both=both); bar([(x,s,z+.05),(x,s+L*back*.4,z+L*.5),(x,s+L*back,z+L)], [.009,.007,.004], 5, m, both=both)
def pitot(p, L=.42, both=False): x, s, z = p; bar(bend([(x,s,z),(x+.03,s-.02,z-.03),(x+.045,s-L*.4,z-.035),(x+.045,s-L,z-.035)], 4), .013, 7, 'steel', both=both); ball((x,s,z), (.03,.05,.03), 'dark', 8, 6, both=both)
def cutter(p, h=.42, d=1, x=0): s, z = p; plate([(x,s+.18,z),(x,s-.14,z),(x,s-.30,z+d*h),(x,s-.24,z+d*h),(x,s-.10,z+d*h*.62)], .022, 0, 'dark')
def handle(a, b, out, r=.011, both=True, m='dark'): a, b, o = np.array(a, float), np.array(b, float), np.array(out, float); bar(bend([a, a+o, b+o, b], 4), r, 6, m, both=both)
def step(p, w=.20, both=True): x, s, z = p; bar(bend([(x-.03,s-w/2,z+.02),(x+.10,s-w/2,z),(x+.10,s+w/2,z),(x-.03,s+w/2,z+.02)], 4), .013, 6, 'dark', both=both)
def mirror_(p, both=True): x, s, z = p; bar([(x-.10,s+.08,z-.12),(x,s,z)], .012, 6, 'dark', both=both); ball((x+.02,s-.01,z+.02), (.09,.035,.06), 'dark', 14, 8, both=both); ball((x+.02,s+.012,z+.02), (.076,.018,.048), 'chrome', 14, 8, both=both)
def navlight(p, r=.035, both=True):
    x, s, z = p; ball((x,s,z), (r,r*1.7,r), 'green', 10, 7)
    if both: ball((-x,s,z), (r,r*1.7,r), 'red', 10, 7)
def beacon(p, r=.055, d=1, m='red'): x, s, z = p; turned((x,s,z-d*.02), (x,s,z+d*.09), [(0,r*1.2),(.03,r*1.2)], 14, 'dark'); ball((x,s,z+d*.03), (r,r,r*1.3), m, 14, 9)
def lamp(p, r=.10, both=False): x, s, z = p; turned((x,s+.10,z), (x,s-.02,z), [(0,r*.8),(.06,r*1.1),(.12,r*1.1)], 20, 'dark', both=both); turned((x,s-.012,z), (x,s-.026,z), [(0,r*.95),(.014,r*.9)], 20, 'lamp', both=both)
def slats(x, s0, s1, z0, z1, n=7, both=True, depth=.03, m='dark', lean=.03):
    """A grille that stands on the side of the body: a dark hole with tilted slats."""
    box(s0, s1, x-depth*2, x+.003, z0, z1, 0, 'black', both=both); h = (z1-z0)/n
    for i in range(n): plate([(x-.01,s0+.01,z0+(i+.2)*h),(x+.018,s0+.01,z0+(i+.2)*h-lean*.5),(x+.018,s1-.01,z0+(i+.2)*h-lean*.5),(x-.01,s1-.01,z0+(i+.2)*h)], .009, 2, m, both=both)
    for a, b, c, d in ((s0-.02,s1+.02,z0-.02,z0),(s0-.02,s1+.02,z1,z1+.02),(s0-.02,s0,z0,z1),(s1,s1+.02,z0,z1)): box(a, b, x-.02, x+.014, c, d, 0, 'gray', both=both)
def grille(s0, s1, x0, x1, z, n=8, m='dark', both=False):
    """The same on a roof."""
    box(s0, s1, x0, x1, z-.05, z+.004, 0, 'black', both=both); h = (s1-s0)/n
    for i in range(n): plate([(x0,s0+(i+.2)*h,z-.01),(x1,s0+(i+.2)*h,z-.01),(x1,s0+(i+.75)*h,z+.022),(x0,s0+(i+.75)*h,z+.022)], .009, 2, m, both=both)

# ---- landing gear
def wheel(a, b, r, seg=30, both=True):
    """A tyre with grooves on a dished rim, from the inner side a to the outer side b."""
    L = float(np.linalg.norm(np.subtract(b, a))); g = [(.24,.985),(.25,.955),(.28,.955),(.29,1.),(.44,1.),(.45,.965),(.48,.965),(.49,1.),(.70,1.),(.71,.955),(.74,.955),(.75,.985)]
    turned(a, b, [(.10*L,.42*r),(.03*L,.60*r),(.0,.78*r),(.07*L,.91*r)]+[(q*L, e*r) for q, e in g]+[(.93*L,.91*r),(L,.78*r),(.97*L,.61*r),(.90*L,.585*r),(.74*L,.56*r),(.68*L,.36*r),(.80*L,.30*r),(.82*L,.20*r),(1.04*L,.17*r),(1.08*L,.10*r)], seg, mats=['rim']+['tyre']*(len(g)+4)+['rim']*3+['dark','rim','rim','dark','steel','steel'], both=both, angle=30)
    d, u, w = frame(a, b)
    for i in range(8): q = i*pi/4; p = np.array(a, float)+d*L*.70+(u*cos(q)+w*sin(q))*r*.46; turned(p, p+d*.022, [(0,.014),(.022,.012)], 6, 'steel', both=both)
def leg(hip, axle, r=.32, w=.22, both=True, oleo=None, door=False, thick=.075, out=1):
    """A trailing arm with a shock strut: hip on the body, axle at the wheel's inner side."""
    h, a = np.array(hip, float), np.array(axle, float); bar([h, h+(a-h)*.5+np.array([0,.0,.02]), a], [thick*1.25,thick,thick*.85], 12, 'gray', both=both); turned(h-np.array([.14,0,0]), h+np.array([.10,0,0]), [(0,thick*1.35),(.24,thick*1.35)], 16, 'dark', both=both)
    if oleo is not None:
        t = np.array(oleo, float); m = h+(a-h)*.84+np.array([0,0,.05]); d = m-t; turned(t, t+d*.58, [(0,.050),(.03,.066),(np.linalg.norm(d)*.54,.066),(np.linalg.norm(d)*.58,.052)], 14, 'gray', both=both); rod(t+d*.55, m, .034, seg=12, m='chrome', both=both); ball(m, .055, 'steel', 10, 8, both=both); ball(t, .075, 'dark', 10, 8, both=both)
        mid = t+d*.56; bar([mid+np.array([0,.06,.02]), mid+np.array([0,.17,-d[2]*-.12]), m+np.array([0,.07,.02])], .018, 6, 'steel', both=both)
    bar(bend([h+np.array([.05,.05,-.02]), h+(a-h)*.5+np.array([.085,.05,.05]), a+np.array([.02,.10,.06]), a+np.array([.02,.04,-.02])], 4), .010, 6, 'black', both=both)
    rod(a-np.array([.03*out,0,0]), a+np.array([w*out*1.02,0,0]), thick*.62, seg=12, m='steel', both=both); turned(a+np.array([-.005*out,0,0]), a+np.array([.05*out,0,0]), [(0,r*.36),(.04,r*.40),(.05,r*.36)], 18, 'steel', both=both); wheel(a+np.array([.045*out,0,0]), a+np.array([(.045+w)*out,0,0]), r, both=both)
def castor(hip, axle, r=.19, w=.12, thick=.05):
    """The small swivelling wheel under a tail (or nose), held by a fork."""
    h, a = np.array(hip, float), np.array(axle, float); top = a+np.array([0,-.04,r*1.25]); bar([h, h+(top-h)*.6, top], [thick*1.5,thick*1.2,thick*1.2], 12, 'gray')
    turned(top+np.array([0,0,.10]), top-np.array([0,0,.03]), [(0,thick),(.02,thick*1.4),(.11,thick*1.4),(.13,thick)], 14, 'steel')
    for q in (-1, 1): x = q*(w/2+.025); bar([top+np.array([q*.02,0,0]), top+np.array([x,.01,-.05]), a+np.array([x,0,0])], [.028,.024,.026], 8, 'gray')
    rod(a-np.array([w/2+.05,0,0]), a+np.array([w/2+.05,0,0]), .022, seg=10, m='steel'); wheel(a-np.array([w/2,0,0]), a+np.array([w/2,0,0]), r, 26, both=False)
def skids(s0, s1, x, z, legs, top, r=.052, both=True):
    """Two runners on bowed legs. legs: where along the body. top: height where the legs leave the belly."""
    bar(bend([(x,s0-.40,z+.42),(x,s0-.22,z+.05),(x,s0,z),(x,s1-.1,z),(x,s1,z)], 7), r, 12, 'gray', both=both); 
    for s in legs:
        P = [(.0,s,top+.02),(x*.45,s,top-.03),(x*.86,s,z+(top-z)*.62),(x,s,z+.03)]; Q = bend(P, 8); foilbar(Q, .13, .055, both); turned((x,s-.10,z), (x,s+.10,z), [(0,r*1.05),(.02,r*1.35),(.18,r*1.35),(.20,r*1.05)], 14, 'dark', both=both)
    for q in (s0+.15, s1-.35): box(q, q+.22, x-r*.6, x+r*.6, z-r*1.25, z-r*.8, .008, 'steel', both=both)
def foilbar(P, c, t, both=True, m='gray'):
    """A tube with a drop-shaped section, for legs that stand in the wind."""
    P = [np.array(p, float) for p in P]; R = []
    for i, p in enumerate(P):
        d = P[min(i+1, len(P)-1)]-P[max(i-1, 0)]; d /= np.linalg.norm(d); n = np.cross(d, (0,1,0)); n /= max(np.linalg.norm(n), 1e-6); R.append([p+np.array([0,(u-.4)*c,0])+n*h*t/2 for u, h in ((0,0),(.08,.6),(.25,1),(.5,.85),(.8,.35),(1,0),(.8,-.35),(.5,-.85),(.25,-1),(.08,-.6))])
    V, F = skinrings(R); add(V, F, m, both=both)
def tooth(x, s, z, d=(0,0,1)): ball((x,s,z), .018, 'steel', 6, 5)
def finplate(pts, t, x=0, r=.12, hole=None, m='skin', edge=.10, sheet=None):
    """An upright plate with soft edges, seen from the side as pts (s, z). hole: (s, z, radius) for a fan."""
    P = np.array(rounded(pts, r, 5)); c = P.mean(0); nxt, prv = np.roll(P, -1, 0), np.roll(P, 1, 0); d = nxt-prv; n = np.c_[-d[:, 1], d[:, 0]]/np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); a = .5*np.sum(P[:, 0]*nxt[:, 1]-nxt[:, 0]*P[:, 1]); n = n*(1 if a > 0 else -1)
    R = [[(x+q*t, *(p+k*e*edge)) for p, k in zip(P, n)] for q, e in ((-.5,1.),(-.46,.55),(-.33,.18),(-.12,.0),(.12,.0),(.33,.18),(.46,.55),(.5,1.))]; V, F = skinrings(R); o = add(V, F, m, angle=40)
    if hole: s, z, rr = hole; cut(o, turned((x-1,s,z), (x+1,s,z), [(0,rr),(2,rr)], 64, 'gray'))
    for q in (-1, 1):
        if hole: turned((x+q*t*.42,s,z), (x+q*t*.56,s,z), [(0,rr),(0,rr+.045),(t*.10,rr+.035),(t*.14,rr+.006)], 64, 'gray', caps=(False, False))
    if sheet: V = np.array([p for q in R for p in q]); SEAMS.append((('S', sheet), 'box', [V.min(0)-.01, V.max(0)+.01]))
    return o
