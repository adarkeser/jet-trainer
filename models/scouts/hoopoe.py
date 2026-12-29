# Hoopoe: the oddball. Two rotors on leaning masts turn through each other like an egg beater, so it needs no tail rotor.
# Painted like a hoopoe: warm sand body, wings and tail in black and white bars, a crest of aerials and a long curved beak.
from bits import *
import paint as P
FLOOR = -1.62; LEAN = 14.
HUB = (.50,.02,1.86); HUB2 = (-.50,.02,1.86)
main = hull([(-3.20,.03,.03,.03,-.26,2,2),(-3.02,.17,.12,.13,-.25,2,2),(-2.55,.37,.36,.31,-.19,2.1,2.4),(-1.95,.48,.72,.46,-.10,2.4,2.9),(-1.20,.54,.97,.56,-.03,2.7,3.2),(-.40,.56,1.05,.60,.0,2.8,3.2),(.55,.54,1.00,.57,.04,2.8,3.0),(1.50,.43,.74,.46,.13,2.5,2.6),(2.50,.29,.46,.35,.22,2.2,2.3),(3.70,.18,.27,.23,.30,2,2),(5.05,.11,.15,.13,.36,2,2),(5.25,.09,.12,.10,.37,2,2)])
nac = join(.10, capsule((.54,.32,.55),(.55,1.40,.52),.255,.245), capsule((.52,1.2,.52),(.36,2.75,.36),.24,.09), capsule((.56,1.25,.52),(.80,1.98,.53),.205,.165))
c_, s_ = math.cos(math.radians(LEAN)), math.sin(math.radians(LEAN)); _p = sail([(.0,-.98,1.30,.30),(.35,-.72,1.02,.245),(.70,-.46,.66,.180),(1.00,-.30,.40,.135)])
def pylon(x, s, z): u, w = x-.245, z-.80; return _p(np.abs(u*c_-w*s_), s, w*c_+u*s_)                  # an upright fairing, leaned out
root = hull([(-.62,.50,.03,.03,-.26,2,2),(-.20,.72,.10,.11,-.26,2,2),(.70,.74,.11,.12,-.25,2,2),(1.5,.45,.03,.03,-.20,2,2)])
bulge = egg((.29,-1.66,.20),(.325,.66,.44))
mouth = capsule((.60,-.32,.575),(.54,.64,.55),.180,.150); pipe = capsule((.725,1.72,.525),(1.04,2.62,.54),.128,.135)
body = carve(.025, join(.12, join(.10, join(.14, main, nac), pylon), root, bulge), mouth, pipe)
FRONT = side([(-2.74,-.02),(-2.31,-.08),(-1.99,1.0),(-2.6,1.0)], .06); wind = lambda x, s, z: np.maximum(FRONT(x, s, z), .020-x)
W1 = side([(-2.18,-.12),(-1.30,-.12),(-1.20,.44),(-1.32,.56),(-1.92,.50)], .12); W2 = side([(-1.10,.04),(-.34,.08),(-.34,.62),(-.50,.72),(-1.02,.62)], .11)
HOLES = [wind, W1, W2]
def build():
    skin(body, (0,-3.4,-.8), (1.15,5.4,1.85), .0175, 38000, [('glass', g, -.003) for g in HOLES]+[('rubber', lambda x, s, z, g=g: g(x, s, z)-.015, .003) for g in HOLES]+[('black', lambda x, s, z: mouth(x, s, z)-.004, 0), ('metal', lambda x, s, z: mouth(x, s, z)-.026, .002), ('burnt', lambda x, s, z: pipe(x, s, z)-.004, 0)])
    cabin = join(.12, main, bulge); liner(cabin, (0,-3.1,-.7), (.8,.4,1.2), .03, HOLES, lambda x, s, z: np.maximum(s-.0, -2.93-s))
    pilot((0,-1.72,.28), -.46); pilot((0,-.68,.55), -.25); shelf('floor', cabin, -.54, -2.6, -1.2); shelf('floor', cabin, -.28, -1.32, .0); stick(0, -2.14, -.50, .34); stick(0, -1.10, -.24, .32); dash(-2.38, -.30, .27, 2, .32, hood=.06); dash(-1.30, .02, .28, 2, .30, hood=.05)
    # engines: a cone in front of each intake keeps sand out
    lathe('spinner', (.545,.12,.56), (.545,-9,.56), [(0,.105),(.05,.108),(.12,.085),(.20,.050),(.255,.012),(.26,.001)], 'accent', 26, both=True); lathe('face', (.545,.40,.555), (.545,-9,.555), [(0,.150),(.02,.150),(.021,.001)], 'black', 24, both=True)
    for i in range(12): a = 2*math.pi*i/12; c, q = math.cos(a), math.sin(a); beam('vane', (.545+c*.09,.15,.56+q*.09), (.565+c*.165,.18,.565+q*.165), .006, .09, 'steel', (0,1,0), 0, both=True)
    lathe('nozzle', (.725,1.74,.525), (1.04,2.62,.54), [(0,.108),(.36,.114),(.44,.120),(.445,.110),(.05,.098),(.04,.001)], 'burnt', 30, both=True, kinds=['burnt','bare','bare','burnt','black'])
    # two rotors, built upright and then leaned out. They stand a quarter turn apart so the blades pass between each other
    for g, at, sd, turn0 in (('rotor', HUB, 1, math.pi/2), ('rotor2', HUB2, -1, 0)):
        x, s, z = at; pivot(g, at); T = (2, at, (0,0,1)); lathe('mast', (x,s,z-.42), (x,s,9), [(0,.052),(.40,.052)], 'bare', 22, group=g); lathe('collar', (x,s,z-.30), (x,s,9), [(0,.115),(.02,.125),(.05,.125),(.055,.098),(.09,.095),(.095,.105),(.12,.105),(.125,.07)], 'steel', 28, group=g, kinds=['steel','metal','steel','steel','metal','metal','steel'])
        lathe('hub', (x,s,z-.085), (x,s,9), [(0,.065),(.005,.095),(.04,.10),(.13,.10),(.165,.095),(.17,.06),(.21,.055),(.215,.075),(.235,.075),(.24,.045),(.265,.03)], 'steel', 28, group=g, kinds=['steel','metal','steel','steel','metal','metal','accent','accent','accent','accent'])
        beam('yoke', (x,s,z), (x+.36,s,z), .155, .085, 'steel', bevel=.016, group=g, turn=T, w2=.125); rod('teeter', (x,s-.125,z), (x,s+.125,z), .034, kind='bare', seg=18, group=g); [lathe('teeternut', (x,s+e*.115,z), (x,s+e*9,z), [(0,.05),(.022,.05),(.026,.035)], 'metal', 6, group=g) for e in (-1, 1)]
        rod('lag', (x+.36,s,z-.085), (x+.36,s,z+.095), .036, kind='bare', seg=18, group=g, turn=T); lathe('lagcap', (x+.36,s,z+.085), (x+.36,s,9), [(0,.052),(.016,.052),(.022,.035)], 'accent', 20, group=g, turn=T); beam('grip', (x+.30,s,z), (x+.80,s,z), .120, .070, 'metal', bevel=.014, group=g, turn=T, w2=.100, h2=.055); damper(at, 2, (.07,.165*sd,.02), (.55,.085*sd,.02), g, .022)
        for e in (.62, .70): [rod('pin', (x+e,s+y,z-.045), (x+e,s+y,z+.052), .013, kind='bare', seg=8, group=g, turn=T) for y in (-.024, .024)]
        blade(4.60, .30, .66, 2, at, g, 8, .030, 'square', cuff=.095, side=sd)
        for e in (3.30, 3.62): beam('flaparm', (x+e,s+sd*.15,z+.076), (x+e,s+sd*.36,z+.074), .020, .026, 'metal', group=g, turn=T)
        prism('flap', [(x+3.10,s+sd*.33,z+.070),(x+3.84,s+sd*.33,z+.080),(x+3.82,s+sd*.46,z+.068),(x+3.12,s+sd*.46,z+.058)], (0,0,.014), 'warn', bevel=.004, group=g, turn=T); tube('flaprod', [(x+.80,s+sd*.10,z+.03),(x+2.0,s+sd*.10,z+.05),(x+3.30,s+sd*.24,z+.075)], .0055, 'bare', 6, group=g, turn=T)
        if turn0:   # the right rotor starts a quarter turn ahead
            M = Matrix.Translation(Vector(B(at))) @ Matrix.Rotation(turn0, 4, 'Z') @ Matrix.Translation(-Vector(B(at)))
            for o in bpy.data.objects:
                if o['group'] == g: o.matrix_world = M @ o.matrix_world
    lean('rotor', HUB, LEAN); lean('rotor2', HUB2, -LEAN)
    # crest: seven aerials in a fan
    for i in range(7):
        t = i/6; s0 = -1.62+.19*i; zt = float(np.interp(s0, [-1.95,-1.20,-.40], [.62,.94,1.05]))-.03; h, k = .20+.26*math.sin(math.pi*(.25+.60*t)), math.radians(16+46*t); foil('crest', [(0,s0,s0+.17,0,.12),(h*.55,s0+.02,s0+.175,0,.11),(h*.88,s0+.04,s0+.165,0,.10),(h,s0+.07,s0+.14,0,.09)], lambda u, a, th, s0=s0, zt=zt, k=k: (th, a+u*math.sin(k), zt+u*math.cos(k)), 'skin', soft=8)
    # beak
    lathe('beakroot', (0,-3.10,-.255), (0,-9,-.255), [(0,.10),(.05,.085),(.14,.055),(.20,.040)], 'steel', 22); tube('beak', [(0,-3.24,-.255),(0,-3.70,-.262),(0,-4.15,-.315),(0,-4.52,-.42)], [.040,.031,.021,.007], 'black', 14, soft=9)
    # broad round wings with guns and rockets
    foil('wing', [(.55,-.10,.98,-.25,.13),(1.05,-.10,1.04,-.27,.12),(1.45,-.03,1.04,-.29,.11),(1.75,.14,.96,-.305,.10),(1.90,.34,.78,-.312,.08)], both=True, soft=14)
    for x, a, b in ((1.02,.12,.70), (1.50,.16,.72)): prism('pylonfin', [(x,a,-.32),(x,b,-.33),(x,b-.04,-.50),(x,a+.06,-.50)], (.045,0,0), 'dark', bevel=.012, both=True); [block('lug', s, s+.06, x-.034, x+.034, -.53, -.48, 'steel', .005, both=True) for s in (.22, .56)]
    pod7(1.50, -.36, -.655, 1.35, kind='store'); gun = join(.04, capsule((1.02,-.12,-.635),(1.02,.80,-.635),.112,.060), egg((1.02,.25,-.59),(.10,.40,.12))); nose = capsule((1.02,-.9,-.635),(1.02,-.10,-.635),.080); skin(carve(.012, gun, nose), (0,-.35,-.85), (1.25,1.0,-.35), .014, 2600, [('dark', lambda x, s, z: nose(x, s, z)-.004, 0)], name='gunpod', kinds={'skin': 'store'}); minigun(1.02, -.14, -.635, .70)
    # tail: a tall middle fin and two round ones on the plane
    foil('fin', [(0,4.42,5.42,0,.15),(.40,4.60,5.55,0,.13),(.85,4.86,5.72,0,.11),(1.15,5.14,5.80,0,.09),(1.30,5.40,5.76,0,.07)], lambda u, a, t: (t, a, .40+u), soft=13); foil('plane', [(.05,4.30,4.98,.36,.12),(.80,4.36,5.00,.36,.115),(1.36,4.44,5.00,.36,.11)], both=True, soft=6, tip=False)
    foil('endfin', [(-.42,4.66,5.02,0,.09),(-.26,4.46,5.12,0,.10),(0,4.34,5.14,0,.11),(.30,4.38,5.16,0,.10),(.55,4.54,5.12,0,.09),(.68,4.74,5.02,0,.07)], upright(1.38,.36,6), both='own', soft=14); tube('bumper', [(0,5.05,.22),(0,5.30,-.02),(0,5.62,-.08)], [.018,.016,.011], 'dark', 9, soft=4)
    # eyes, aerials, lamps
    turret((0,-2.32,-.80), .155, .06, 'dark'); lamp((.17,-1.86,-.62), .060, (0,-1,-.35), both=True); antenna(2.1, .82, .20, .18); antenna(3.0, .62, .15, .14); antenna(.5, -.51, -.17, .20); whip((.08,3.5,.56), (.14,4.1,1.02)); lathe('dome', (0,1.55,.85), (0,1.55,9), [(0,.08),(.02,.08),(.045,.055),(.055,.001)], 'helmet', 22)
    navlight((1.90,.56,-.312), 'green', (.03,.05,.02)); navlight((-1.90,.56,-.312), 'red', (.03,.05,.02)); navlight((0,5.80,1.52), 'white', (.02,.035,.03)); navlight((0,1.02,1.03), 'red', (.035,.055,.045)); navlight((0,.2,-.605), 'red', (.03,.05,.035))
    for q in (-1, 1): tube('handle', [(q*.60,-1.24,-.20),(q*.625,-1.22,-.20),(q*.625,-1.10,-.20),(q*.60,-1.08,-.20)], .009, 'bare', 7, soft=2); tube('grab', [(q*.565,-.24,.10),(q*.605,-.22,.12),(q*.605,-.22,.32),(q*.565,-.24,.34)], .010, 'steel', 7, soft=2)
    for a, z in ((-1.18,-.40), (-.30,-.36)): prism('footstep', [(.53,a,z),(.70,a+.02,z-.02),(.70,a+.22,z-.02),(.53,a+.24,z)], (0,0,.016), 'steel', bevel=.004, both=True)
    # fixed legs
    G = dict(group='gear'); tube('leg', [(.50,.92,-.42),(.80,.98,-.66),(1.02,1.04,-1.05)], [.062,.054,.048], 'skin', 16, soft=6, both=True, **G); rod('strut', (1.01,1.04,-1.02), (1.06,1.07,-1.26), .030, kind='bare', seg=14, both=True, **G); beam('arm', (1.04,1.0,-1.18), (1.04,1.20,-1.37), .06, .085, 'steel', both=True, **G); rod('axle', (1.0,1.20,-1.37), (1.25,1.20,-1.37), .028, kind='bare', both=True, **G); wheel((1.17,1.20,-1.37), .25, .15, both=True); beam('drag', (.52,.30,-.48), (.98,.99,-.95), .04, .05, 'steel', both=True, **G); tube('brake', [(.92,.98,-.86),(1.0,1.08,-1.08),(1.05,1.19,-1.30)], .008, 'hose', 6, soft=3, both=True, **G)
    rod('noseleg', (0,-1.72,-.56), (0,-1.76,-1.05), .048, .044, 'skin', 18, **G); rod('nosestrut', (0,-1.76,-1.05), (0,-1.77,-1.31), .027, kind='bare', seg=14, **G); beam('nosefork', (0,-1.77,-1.25), (0,-1.68,-1.43), .07, .06, 'steel', **G); rod('noseaxle', (-.13,-1.68,-1.43), (.13,-1.68,-1.43), .022, kind='bare', **G); wheel((.085,-1.68,-1.43), .19, .085, both=True); beam('nosedrag', (0,-1.22,-.58), (0,-1.73,-.98), .05, .04, 'steel', **G)
C = P.rgb; SAND, PINK, BLACK, WHITE, PALE = C('#c98f57'), C('#b8754d'), C('#131211'), C('#e6e0d0'), C('#dcc6a2')
LOOKS = {'accent': ('#c4622a',.36,0), 'dark': ('#1b1a19',.55,.1), 'black': ('#070707',.6,0), 'store': ('#c9ab7e',.5,0), 'blade': ('#161514',.48,0), 'warn': ('#c4622a',.45,0), 'suit': ('#6b5a3e',.9,0), 'vest': ('#3f3a2c',.85,0)}
GLASS = ((.050,.045,.035), .24); COAT = {'Coat Weight': .15, 'Coat Roughness': .22}
def draw(q):
    p = q.p; k = np.flatnonzero(q.is_skin); P3 = p[k]; x, s, z = np.abs(P3[:, 0]), P3[:, 1], P3[:, 2]; nz = q.n[k, 2]; soft = lambda d: np.clip(-d/.0028+.5, 0, 1); n_ = P.fbm(P3, (.6,1.4,.6), 41, 4)
    q.col[k] = P.mix(np.broadcast_to(SAND, (len(k), 3)), PINK, step(.40, .66, n_+.25*np.clip(z, -.5, 1))*.8); q.rough[k] = .44
    fuse = (x < 1.2) & (s < 5.45) & ~((s > 4.2) & (np.abs(z-.36) < .10) & (x > .16)); wing = (x > .60) & (s > -.2) & (s < 1.1) & (z < -.12) & (z > -.45); tail = (s > 4.2) & ((z > .52) | (x > .16)); crest = (x < .05) & (z > .62+.42*np.clip((s+1.95)/.75, 0, 1)) & (s > -1.72) & (s < -.05) & (np.abs(q.n[k, 0]) > .5)
    q.ink(k, PALE, soft(z+.34-.10*np.clip(s, 0, 5)+.02*np.sin(s*2))*fuse, .48)                                                                    # pale belly
    u = s-.62-.55*(z-.3)**2-.20*np.abs(z-.3); bars = np.abs((u/.36) % 1-.5)-.25; back = fuse & (u > 0) & ~wing & (z > -.20+.11*np.clip(s, 0, 5)); q.ink(k, BLACK, back*soft(-u)*1., .40); q.ink(k, WHITE, back*soft(bars*.36)*soft(.10-u), .44); q.ink(k, BLACK, fuse*(~wing)*soft(np.abs(u+.0)-.012), .4)       # bars over the back
    r = np.hypot(x-.45, (s-.45)*.55); q.ink(k, BLACK, wing*1., .42); q.ink(k, WHITE, wing*soft((np.abs(((r-.10)/.30) % 1-.5)-.22)*.30)*soft(.22-r), .46); q.ink(k, SAND, wing*soft(x-.78), .44)      # round bars on the wings
    q.ink(k, BLACK, tail*1., .40); q.ink(k, WHITE, tail*soft(np.abs(s-5.02-.30*np.clip(z-.5, 0, 1.4)*(x < .1)-.10*np.abs(z-.45)*(x > 1.2)+.20*(x > .16))-.085), .44)                              # a black tail with one white band
    top = np.interp(s, [-1.95,-1.20,-.40], [.62,.94,1.05]); i = (s+1.62)/.19; h = z-top; q.ink(k, C('#c4622a'), crest*1., .42); q.ink(k, WHITE, crest*soft(.150-h), .42); q.ink(k, BLACK, crest*soft(.185-h), .40)
    b = q.of('blade'); mid = np.where(p[b, 0] > 0, HUB[0], HUB2[0]); mid = np.where(q.group[b] == 'rotor', HUB[0], HUB2[0]); rr = np.abs(p[b, 0]-mid); [q.ink(b, WHITE, soft(np.abs(rr-c)-.15), .44) for c in (1.75, 2.45, 3.15, 3.85)]; q.ink(b, C('#c4622a'), soft(np.abs(rr-4.44)-.10), .4)
    W, D = C('#efe9da'), C('#1a1715'); on = lambda p: (np.abs(p[:, 0]) < .84) & (p[:, 2] < 1.1) & (p[:, 1] < 5.2)
    for st in (-2.46, -.12, .95, 1.98, 2.90, 3.95): q.cut((0,1,0), st, .006, .002, .055, on)
    q.cut((0,0,1), -.18, .005, .0018, .06, lambda p: (p[:, 1] > -1.2) & (p[:, 1] < 2.8) & (np.abs(p[:, 0]) < .6)); q.cut((0,0,1), .92, .005, .0018, .06, lambda p: (p[:, 1] > -.7) & (p[:, 1] < 1.2) & (np.abs(p[:, 0]) > .1))
    q.hatch('S', [(-2.24,-.44),(-1.22,-.46),(-1.12,.52),(-1.30,.67),(-1.98,.60)], .12, 1.0, 0, w=.009); q.hatch('S', [(-1.14,-.26),(-.26,-.24),(-.26,.70),(-.48,.83),(-1.07,.72)], .11, 1.0, 0, w=.009)
    q.hatch('S', [(.50,.40),(1.14,.40),(1.14,.72),(.50,.74)], .05, latch=3); q.hatch('S', [(1.22,.38),(1.66,.38),(1.66,.66),(1.22,.68)], .04, latch=2); q.hatch('S', [(.25,1.05),(.62,1.03),(.52,1.40),(.22,1.42)], .04, latch=1); q.hatch('S', [(2.10,.02),(2.70,.08),(2.70,.36),(2.10,.36)], .04, latch=2); q.hatch('S', [(3.10,.18),(3.62,.22),(3.62,.42),(3.10,.42)], .03, latch=2)
    q.louvres('S', 1.24, 1.66, .08, .28, 5); q.mesh('S', [(-.02,.02),(.30,.02),(.30,.24),(-.02,.24)], .03); q.hatch('S', [(-2.96,-.32),(-2.62,-.36),(-2.62,-.16),(-2.96,-.18)], .03, latch=1)
    q.hatch('B', [(-1.1,-.30),(-.1,-.32),(-.1,.32),(-1.1,.30)], .07, latch=3); q.hatch('B', [(.05,-.32),(1.0,-.28),(1.0,.28),(.05,.32)], .06, latch=2); q.hatch('T', [(1.72,-.18),(2.5,-.13),(2.5,.13),(1.72,.18)], .05, latch=2)
    for y in (-1, 1):
        for v in 'TB': q.seam(v, [(.80,y*.66),(.80,y*1.70)], .008, .003); q.seam(v, [(.10,y*.66),(.12,y*1.55)], .005, .0018, .05); q.seam(v, [(-.02,y*1.26),(.98,y*1.26)], .005, .0018, .05); q.seam(v, [(4.80,y*.12),(4.82,y*1.34)], .010, .003)
    q.seam('S', [(5.04,.52),(5.22,.95),(5.46,1.55)], .010, .003); q.seam('S', [(4.72,.86),(5.50,.86)], .005, .0018, .05); q.seam('S', [(4.94,.06),(4.96,.95)], .008, .003)
    q.text('S', 'HOOPOE', -.62, -.36, .075, D); q.text('S', '58', -2.42, -.285, .13, D, skew=.0); q.text('S', '58', 5.30, 1.14, .20, W, skew=-.2); q.text('S', 'NO STEP', .66, .805, .030, W, .8); q.text('S', 'RESCUE', -1.72, -.245, .036, C('#8a2f16'), .95); q.text('S', 'FUEL', -.10, -.10, .034, D); q.text('T', 'NO STEP', .45, 1.0, .045, W, .75, 90); q.text('T', 'NO STEP', .45, -1.0, .045, W, .75, 90)
    q.heat((.80,2.0,.53), (.45,4.2,.40), .24, .7); q.dents((.4,.45,.3), .0020); q.finish(dusty=.10, grime=.5, chips=.5)
VIEWS = {'hero': ((-8.6, -9.4, 2.5), (.1, .45, .32), 54), 'left': ((-26, .7, .6), (0, .7, .4), 76), 'front': ((1.0, -17, 1.0), (0, 0, .55), 66), 'head': ((-3.2, -4.4, 3.3), (0, -.1, 1.45), 62), 'wing': ((5.6, 6.4, 3.4), (.4, 1.6, .2), 50)}
AIR = dict(sun=(20, 212), land=dict(low=(.20,.13,.07), high=(.34,.25,.14), haze=(.80,.72,.62), far=2300., rough=40.))
