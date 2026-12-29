# Everything bolted on: glass, cockpit, engines, guns, weapons, lights.
import math
import numpy as np
from form import *

# ---- glass
class Canopy:
    """A glass bubble. tube: its shape, which also runs into the body. arches: (s, lean, width) frames across it."""
    def __init__(c, tube, s0, s1, body, arches=(), sill=.055, tint='glass', rail=True):
        c.tube, c.s0, c.s1, c.body = tube, s0, s1, body; c.S = np.linspace(s0, s1, 44)
        c.low = [c._foot(s) for s in c.S]; keep = [i for i, a in enumerate(c.low) if a is not None]; c.S, c.low = c.S[keep], np.array([c.low[i] for i in keep])
        R = [[tuple(p) for p in tube.ring(s, 29, a-.03, math.pi-a+.03)] for s, a in zip(c.S, c.low)]; V, f = rings(R, closed=False, caps=(False, False)); o = mesh('glass', V, f, 'glass', closed=False, angle=80)[0]
        if o.data.polygons[len(o.data.polygons)//2].normal.z < 0: o.data.flip_normals()
        foot = lambda s: float(np.interp(s, c.S, c.low))
        if rail:
            for q in (0, 1):   # rail along the foot of the glass
                W = []
                for s in np.linspace(c.S[0], c.S[-1], 40):
                    a = foot(s); r = np.array(tube.ring(s, 2, a-.05, a+.01))[0]; w = float(np.ravel(tube.at(s)[0])[0]); da = sill/max(w, .12)
                    A = [tube.ring(s, 2, a+x, a+x+.01, g)[0] for x, g in ((-.05, .001), (-.05, .012), (da*.5, .014), (da, .009), (da, -.012))]; W.append([(p[0]*(1-2*q), p[1], p[2]) for p in A])
                loft('frame', W, 'skin', z='frame', angle=40)
        for s, lean, wide in arches:
            W = []; a0 = foot(s)
            for a in np.linspace(a0-.04, math.pi-a0+.04, 31):
                m = tube.ring(s, 2, a, a+.01)[0]; up = m[2]-tube.ring(s, 2, a0, a0+.01)[0][2]; k = s+lean*up; pt = lambda d, g: tube.ring(k+d, 2, a, a+.01, g)[0]
                W.append([pt(-wide/2, -.012), pt(-wide/2, .010), pt(wide/2, .010), pt(wide/2, -.012)])
            loft('frame', W, 'skin', z='frame', angle=40)
    def _foot(c, s):
        A = np.linspace(-.6, math.pi/2, 160); P = np.array([c.tube.ring(s, 2, a, a+.01)[0] for a in A], F); d = c.body(np.abs(P[:, 0]), P[:, 1], P[:, 2]); i = np.nonzero(d < .004)[0]
        return None if len(i) and i[-1] > 150 else float(A[i[-1]]) if len(i) else -.3

def pilot(c, tone='helmet'):
    """c is the middle of the helmet."""
    x, s, z = c
    ball('crew', (x, s, z+.005), (.135,.158,.148), tone, 18, 11); ball('crew', (x, s-.040, z-.002), (.124,.135,.088), 'visor', 18, 9); box('crew', s-.185, s-.07, x-.052, x+.052, z-.135, z-.045, .02, m='mask'); bar('crew', [(x, s-.18, z-.10), (x+.05, s-.21, z-.22), (x+.13, s-.13, z-.36)], .019, 6, m='mask')
    slab('crew', [(s-.13, [(x-.15,z-.62),(x+.15,z-.62),(x+.17,z-.20),(x-.17,z-.20)]), (s-.04, [(x-.19,z-.64),(x+.19,z-.64),(x+.23,z-.14),(x-.23,z-.14)]), (s+.12, [(x-.18,z-.64),(x+.18,z-.64),(x+.21,z-.13),(x-.21,z-.13)])], .06, m='suit')
    for q in (-1, 1):
        bar('crew', [(x+q*.22,s+.03,z-.20),(x+q*.27,s-.05,z-.42),(x+q*.15,s-.36,z-.44)], [.068,.058,.045], 8, m='suit'); ball('crew', (x+q*.15, s-.40, z-.43), (.045,.06,.045), 'mask', 8, 6); box('crew', s-.150, s-.128, x+q*.09-.022, x+q*.09+.022, z-.56, z-.18, .005, m='strap')
def seat(x, s, z):
    """An ejection seat behind and under a helmet at (x, s, z)."""
    box('seat', s+.14, s+.34, x-.25, x+.25, z-.86, z+.02, .03, m='seat'); box('seat', s+.11, s+.26, x-.16, x+.16, z-.06, z+.17, .04, m='cushion')
    for q in (-1, 1): box('seat', s+.30, s+.38, x+q*.20-.03, x+q*.20+.03, z-.8, z+.22, .01, m='steel'); bar('seat', [(x+q*.07, s+.16, z+.17), (x+q*.07, s+.10, z+.215), (x+q*.02, s+.09, z+.22)], .012, 6, m='yellow')
def dash(x, s, z, w=.42, screens=2):
    """Instrument hood with lit screens and a head-up display. z: top of the hood."""
    slab('dash', [(s-.34, [(x-w*.8,z-.42),(x+w*.8,z-.42),(x+w*.6,z-.05),(x-w*.6,z-.05)]), (s, [(x-w,z-.46),(x+w,z-.46),(x+w*.80,z),(x-w*.80,z)]), (s+.05, [(x-w,z-.44),(x+w,z-.44),(x+w*.80,z-.02),(x-w*.80,z-.02)])], .05, m='dark')
    k = 2*w*.8/screens
    for i in range(screens): c = x-w*.8+k*(i+.5); mesh('dash', [(c-k*.40, s+.056, z-.36), (c+k*.40, s+.056, z-.36), (c+k*.40, s+.056, z-.10), (c-k*.40, s+.056, z-.10)], [(0, 1, 2, 3)], 'screen', closed=False)
    for q in (-1, 1): bar('dash', [(x+q*.10, s-.12, z-.02), (x+q*.11, s-.06, z+.17)], .008, 5, m='black')
    mesh('dash', [(x-.10, s-.10, z+.02), (x+.10, s-.10, z+.02), (x+.10, s-.04, z+.19), (x-.10, s-.04, z+.19)], [(0, 1, 2, 3)], 'glass', closed=False)

# ---- engines
def fan(x, s, z, r, blades=26, both=True, hub=.30, spiral=True):
    """What you see down an intake: a turning wheel of blades with a cone."""
    for side in ((1, -1) if both else (1,)):
        V, f = [], []
        for i in range(blades):
            a = 2*math.pi*i/blades; n = len(V)
            for q, tw, d in ((hub*.95, 0, .0), (.62, .10, -.02), (.99, .24, .0)):
                for e, ds in ((0, 0), (.80, .10)): b = a+(2*math.pi/blades)*e+tw; V.append((x*side+q*r*math.cos(b), s+d*r+ds*r, z+q*r*math.sin(b)))
            f += [(n, n+1, n+3, n+2), (n+2, n+3, n+5, n+4)]
        mesh('fan', V, f, 'steel', closed=False); lathe('fan', (x*side, s+.13*r, z), (x*side, s+.2*r, z), [(0, r*1.02), (.01, .02)], 32, 'black')
        prof = [(q, r*hub*math.sqrt(1-(1-q/.36/r)**2)) for q in np.linspace(.004, .36*r, 9)]; lathe('fan', (x*side, s-.34*r, z), (x*side, s, z), prof, 20, 'dark')
        if spiral: V = [];  T = np.linspace(.25, 1, 18); P = [(q*.36*r, r*hub*math.sqrt(1-(1-q)**2), q*4.4) for q in T]; W = [[(x*side+(p[1]+.004)*math.cos(p[2]+e*(1.4-q)), s-.34*r+p[0]-.004, z+(p[1]+.004)*math.sin(p[2]+e*(1.4-q))) for e in (0, .5)] for p, q in zip(P, T)]; V, f = rings(W, closed=False, caps=(False, False)); mesh('fan', V, f, 'white', closed=False)
def nozzle(x, s, z, r, length=1.0, petals=16, close=.76, both=True, fire=True, tooth=.05, open_=0.):
    """A burner nozzle: overlapping petals, each with a seal between, a hot liner and the flame holder deep inside."""
    N = petals*6; A = np.arange(N)*2*math.pi/N; k = np.arange(N) % 6; lift = np.where(k == 0, -.030, np.where(k == 5, -.030, .010)); edge = np.where((k == 2) | (k == 3), tooth, np.where((k == 0) | (k == 5), -tooth*.7, tooth*.4)); prof = curve((0, 1.), (length*.35, .985), (length*.7, .90), (length, close))
    ring = lambda d, q, g, t=0.: [(x+r*q*(1+g*l)*math.cos(a), s+d+t*e, z+r*q*(1+g*l)*math.sin(a)) for a, l, e in zip(A, lift, edge)]
    O = [ring(-.05, .93, 0), ring(-.05, 1.012, 0), ring(-.03, 1.03, 0), ring(.05, 1.035, 0), ring(.055, .985, .3)]+[ring(d, float(prof(d))*.985, 1) for d in np.linspace(.09, length*.96, 9)]+[ring(length, close*.985, 1, 1)]; loft('nozzle', O, 'skin', caps=(False, False), closed=True, both=both, angle=24, z='nozzle')
    I = [ring(length, close*.985, 1, 1), ring(length-.015, close*.95, 1, 1), ring(length*.6, close*.93, .8), ring(length*.18, .74, .2), ring(-.25, .86, 0), ring(-1.25, .90, 0)]
    for o in loft('liner', I, 'skin', caps=(False, False), both=both, angle=24, z='liner'): inward(o, (x if o.data.vertices[0].co.x*x >= 0 else -x, z))
    burner(x, s-1.2, z, r*.90, both, fire)
def lip(outer, inner, s, depth=.28, both=True, lean=None, proud=.005, n=64, m='skin'):
    """The rounded front edge of an intake: runs from the outer skin round the edge and into the duct. lean(x, z): how far each point sits aft."""
    ring = lambda T, d, g: np.array(T.ring(s+d, n, grow=g)); R = [ring(outer, d, proud) for d in np.linspace(depth, .0, 5)]; a, b = R[-1], ring(inner, 0, -proud); mid, half = (a+b)/2, (a-b)/2; w = np.linalg.norm(half[:, [0, 2]], axis=1)
    for f in np.linspace(0, math.pi, 11)[1:-1]: p = mid+half*math.cos(f); p[:, 1] -= w*1.25*math.sin(f); R.append(p)
    R += [ring(inner, d, -proud) for d in np.linspace(0, depth, 5)]
    if lean: R = [np.c_[r[:, 0], r[:, 1]+lean(r[:, 0], r[:, 2]), r[:, 2]] for r in R]
    out = loft('lip', R, m, caps=(False, False), both=both, angle=60, z='lip'); mid_ = np.array(R[0]).mean(0)
    for o in out:   # the first ring is the outer skin, so it must look away from the middle
        c = np.array((math.copysign(mid_[0], o.data.vertices[0].co.x if mid_[0] > .01 else 1), 0, mid_[2])); far = max(o.data.polygons, key=lambda p: math.hypot(p.center.x-c[0], p.center.z-c[2]))
        if (far.center.x-c[0])*far.normal.x+(far.center.z-c[2])*far.normal.z < 0: o.data.flip_normals()
    return out
def inward(o, c):
    """Turn a pipe's faces towards its middle line."""
    p = o.data.polygons; q = sum((f.normal.x*(f.center.x-c[0])+f.normal.z*(f.center.z-c[1]))*f.area for f in p)
    if q > 0: o.data.flip_normals()
def burner(x, s, z, r, both, fire=True):
    for side in ((1, -1) if both and x > .01 else (1,)):
        ring = lambda q, d=0: [(side*x+r*q*math.cos(a), s+d, z+r*q*math.sin(a)) for a in np.arange(40)*2*math.pi/40]
        for a, b, m in ((.02,.20,'dark'), (.20,.46,'fire' if fire else 'burnt'), (.46,.54,'dark'), (.54,.78,'ember' if fire else 'burnt'), (.78,.86,'dark'), (.86,1.02,'ember' if fire else 'burnt')): V, f = rings([ring(a), ring(b)], caps=(False, False)); mesh('burner', V, f, m, closed=False)
        for i in range(12):
            a = 2*math.pi*i/12; C, S = math.cos(a), math.sin(a); mesh('burner', [(side*x+r*(q*C-w*S), s+.03, z+r*(q*S+w*C)) for q, w in ((.18,-.02),(1,-.02),(1,.02),(.18,.02))], [(0, 1, 2, 3)], 'dark', closed=False)
def fan_exhaust(x, s, z, r, length=.9, both=True):
    """The end of a big quiet engine: cold ring outside, hot pipe inside, a cone in the middle."""
    lathe('nozzle', (x, s-.05, z), (x, s+1, z), [(0, r), (.35, r*.965), (.52, r*.90), (.53, r*.875), (.30, r*.90), (-.4, r*.93)], 40, 'skin', z='nozzle', both=both, caps=(False, False), angle=30)
    lathe('nozzle', (x, s-.5, z), (x, s+1, z), [(0, r*.70), (.45, r*.70), (.80, r*.62), (.45+length*.62, r*.50), (.455+length*.62, r*.475), (.75, r*.53), (.3, r*.56)], 36, 'skin', z='liner', both=both, caps=(False, False), angle=30)
    lathe('nozzle', (x, s-.1, z), (x, s+1, z), [(0, r*.40), (.25, r*.38), (.55, r*.26), (.80, r*.10), (.86, r*.02)], 24, 'burnt', both=both)
    for side in ((1, -1) if both else (1,)): V, f = rings([[(side*x+q*r*math.cos(a), s-.38, z+q*r*math.sin(a)) for a in np.arange(32)*2*math.pi/32] for q in (.05, .96)], caps=(False, False)); mesh('nozzle', V, f, 'black', closed=False)

# ---- weapons
def gatling(x, s, z, r=.13, length=1.5, barrels=7, both=False):
    """Turning barrels in rings. s is the muzzle."""
    for side in ((1, -1) if both else (1,)):
        X = side*x
        for i in range(barrels): a = 2*math.pi*(i+.5)/barrels; c, d = X+r*.66*math.cos(a), z+r*.66*math.sin(a); lathe('gun', (c, s, d), (c, s+length, d), [(.06, r*.13), (0, r*.16), (0, r*.235), (.09, r*.235), (.10, r*.20), (length, r*.20)], 10, mats=['black', 'gunmetal', 'gunmetal', 'gunmetal', 'gunmetal'])
        for d, w in ((.13, .05), (.62, .06)): lathe('gun', (X, s+d*length, z), (X, s+length, z), [(0, r*.92), (.004, r*1.0), (w, r*1.0), (w+.004, r*.92)], 20, 'steel')
        lathe('gun', (X, s+length*.10, z), (X, s+length, z), [(0, r*.28), (length*.85, r*.28)], 10, 'black')
def fins(x, s0, s1, zc, r, span, n=4, m='olive', turn=45, sweep=.5, t=.012, **k):
    for i in range(n):
        a = math.radians(turn+360*i/n); c, d = math.cos(a), math.sin(a); L = s1-s0; plate_ = [(r*.8, s0), (r+span, s0+L*sweep), (r+span, s1), (r*.8, s1)]
        V, f = rings([[(x+q*c-e*t/2*d, s, zc+q*d+e*t/2*c) for q, s in plate_] for e in (-1, 1)]); mesh('store', V, f, m, **k)
def bomb(x, s, z, r=.18, length=2.2, m='olive', band='yellow', guided=True):
    """A bomb hanging with its middle at s."""
    a = s-length/2; L = length
    if guided:
        lathe('store', (x, a, z), (x, a+L, z), [(0, .02), (.02, r*.30), (.10, r*.36), (.13, r*.45), (.30, r*.50), (.32, r*.62)], 16, mats=['lens', 'dark', 'dark', 'steel', 'steel'], both=True); fins(x, a+.17, a+.36, z, r*.45, r*.75, m='dark', sweep=.6, both=True)
    lathe('store', (x, a+(.30 if guided else 0), z), (x, a+L, z), [(0, r*.55 if guided else .02), (.12, r*.78), (.30, r*.95), (.40, r), (.44, r), (.50, r), (L*.52, r), (L*.66, r*.86), (L*.82-.02, r*.58), (L-.32, r*.50)], 20, mats=[m, m, m, m, band, m, m, m, m], both=True)
    fins(x, a+L*.74, a+L, z, r*.5, r*.95, m=m, sweep=.35, both=True); lathe('store', (x, a+L*.9, z), (x, a+L, z), [(0, r*.55), (L*.10, r*.55)], 14, m, both=True)
def missile(x, s, z, r=.09, length=3., m='missile', both=True, seeker='lens', wings=(.55, .14)):
    a = s-length/2; L = length
    lathe('store', (x, a, z), (x, a+L, z), [(0, .008), (.03, r*.5), (.09, r*.85), (.16, r), (.30, r), (.34, r), (L*.30, r), (L*.30+.05, r), (L*.55, r), (L*.55+.05, r), (L-.02, r), (L, r*.8)], 16, mats=[seeker, seeker, m, m, 'dark', m, 'yellow', m, 'brown', m, 'dark'], both=both)
    fins(x, a+L*.18, a+L*.27, z, r, r*1.6, m=m, sweep=.7, both=both); fins(x, a+L*.82, a+L*.98, z, r, r*2.2, m=m, sweep=.55, both=both)
def tank(x, s, z, r=.33, length=5., both=True, m='skin'):
    a = s-length/2; T = np.linspace(0, 1, 19); p = lambda t: r*min(1, max(.02, (1-(1-min(t/.36, 1))**2.1)))*(1-max(0, (t-.60)/.40)**1.9*.96); lathe('store', (x, a, z), (x, a+length, z), [(t*length, p(t)) for t in T], 26, m, both=both, z='store')
    for q in (0, 180): fins(x, a+length*.86, a+length*.99, z, r*.35, r*.75, 1, m=m, turn=q, both=both, z='store')
def pod_rockets(x, s, z, r=.21, length=1.7, both=True, m='olive'):
    a = s-length/2
    for side in ((1, -1) if both else (1,)):
        X = side*x; lathe('store', (X, a, z), (X, a+length, z), [(.03, .02), (.03, r*.90), (0, r*.93), (.02, r), (length-.25, r), (length, r*.80), (length-.02, r*.7), (length-.02, .02)], 24, mats=['dark', 'dark', m, m, m, 'dark', 'black'])
        for i, (q, n) in enumerate(((.0, 1), (.38, 6), (.72, 12))):
            for j in range(n): b = 2*math.pi*j/n; c, d = X+q*r*math.cos(b), z+q*r*math.sin(b); lathe('store', (c, a, d), (c, a+.1, d), [(.012, r*.115), (.012, r*.135), (.028, r*.135)], 8, 'black'); ball('store', (c, a+.032, d), (r*.08, .045, r*.08), 'steel', 7, 5)
def pylon(w, u, s0, s1, drop, t=.055, both=True, rake=.25, name='pylon'):
    """A thin mount under a wing at span u. drop: how far down it reaches."""
    x, _, z = w.put(u, s0, 0.); R = []
    for q, a, b in ((0., 0., 0.), (.25, .10, .0), (1., rake, -.10)):
        p = lambda c: math.sin(math.pi*min(1, c*1.0))**.6*t if 0 < c < 1 else .004
        C = np.linspace(0, 1, 9); S = s0+a+(s1+b-s0-a)*C; h = z+.05-(drop+.05)*q; R.append([(x+p(c), v, h) for c, v in zip(C, S)]+[(x-p(c), v, h) for c, v in list(zip(C, S))[-2:0:-1]])
    loft(name, R, 'skin', both=both, z='pylon', angle=40); L = s1-s0; box('rack', s0+L*.22, s1-L*.18, x-t*.75, x+t*.75, z-drop-.075, z-drop+.01, .015, m='gunmetal', both=both)
    for q in (.33, .66): box('rack', s0+L*q-.03, s0+L*q+.03, x-t*1.9, x+t*1.9, z-drop-.10, z-drop-.045, .012, m='steel', both=both)
    return x, z-drop-.09

# ---- lights, probes, small detail
def lamp(x, s, z, d=(.035,.14,.03)): ball('lamp', (x, s, z), d, 'green', 10, 7); ball('lamp', (-x, s, z), d, 'red', 10, 7)
def blade(x, s, z, h=.28, c=.26, turn=90, both=False, m='skin'): w = Wing('aerial', [(0, s, s+c, 0, .10), (h, s+c*.55, s+c*1.08, 0, .09)], (x, z), turn, camber=0, tip=.012); panel(w, 0, h, 0., 1., both=both, n=7, tip=True)
def probe(x, s, z, length=.9, m='steel'): lathe('probe', (x, s, z), (x, s-1, z), [(-.05, .030), (0, .026), (length*.35, .020), (length*.36, .013), (length*.8, .012), (length*.82, .007), (length, .005)], 10, m)
def wicks(w, us, length=.16):
    for u in us: a = w.put(u, float(w.te(u))-.01, 0); rod('wick', a, (a[0], a[1]+length, a[2]), .006, .002, 5, m='black', both=True)
def scoop(f, x, s, z, w=.12, h=.09, L=.5, both=True):
    """A small air scoop sitting on the skin at height z."""
    R = [[(x-w, s, z-.05), (x-w, s, z+h*.7), (x-w*.6, s, z+h), (x+w*.6, s, z+h), (x+w, s, z+h*.7), (x+w, s, z-.05)], [(x-w, s+L*.4, z-.05), (x-w, s+L*.4, z+h*.6), (x-w*.6, s+L*.4, z+h*.85), (x+w*.6, s+L*.4, z+h*.85), (x+w, s+L*.4, z+h*.6), (x+w, s+L*.4, z-.05)], [(x-w*.5, s+L, z-.08), (x-w*.5, s+L, z-.05), (x-w*.3, s+L, z-.03), (x+w*.3, s+L, z-.03), (x+w*.5, s+L, z-.05), (x+w*.5, s+L, z-.08)]]
    loft('scoop', R, 'skin', both=both, angle=50); mesh('scoop', [(x-w*.86, s-.002, z-.03), (x+w*.86, s-.002, z-.03), (x+w*.86, s-.002, z+h*.62), (x+w*.52, s-.002, z+h*.88), (x-w*.52, s-.002, z+h*.88), (x-w*.86, s-.002, z+h*.62)], [(0, 1, 2, 3, 4, 5)], 'black', both=both, closed=False)
def turret(x, s, z, r=.2, both=False):
    """A sensor ball that looks around: housing, turning ball, two windows."""
    lathe('sensor', (x, s, z+r*.9), (x, s, z-r), [(0, r*.92), (r*.5, r*.92), (r*.55, r*.84)], 24, 'dark', both=both); ball('sensor', (x, s, z), (r*.82,)*3, 'gunmetal', 22, 14, both=both)
    lathe('sensor', (x-r*.28, s-r*.58, z-r*.1), (x-r*.28, s-r*2, z-r*.12), [(0, r*.30), (r*.22, r*.30), (r*.235, r*.24), (r*.20, .01)], 16, mats=['steel', 'steel', 'lens'], both=both); lathe('sensor', (x+r*.36, s-r*.60, z+r*.12), (x+r*.36, s-r*2, z+r*.10), [(0, r*.18), (r*.17, r*.18), (r*.18, r*.13), (r*.15, .01)], 14, mats=['steel', 'steel', 'gold'], both=both)
