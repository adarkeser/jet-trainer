# Paints the jet, 100 px per metre. Same layout as the UVs in stealth.py. Panel lines are shared, skins.py has the patterns.
import numpy as np, bpy, math
import stealth as S
N = 2048; rng = np.random.default_rng(7)
col = np.zeros((N, N, 3)); hgt = np.zeros((N, N)); 
BASE, DARK, LIGHT = np.array([.150,.153,.152]), np.array([.062,.064,.068]), np.array([.27,.276,.272])
def noise(cell, stretch=1):
    h, w = int(N/cell/stretch)+3, int(N/cell)+3; g = rng.random((h, w)); y = np.linspace(0, h-2.01, N); x = np.linspace(0, w-2.01, N)
    yi, xi = y.astype(int), x.astype(int); fy, fx = y-yi, x-xi; fy = (fy*fy*(3-2*fy))[:, None]; fx = (fx*fx*(3-2*fx))[None]
    A = g[yi][:, xi]; B = g[yi][:, xi+1]; C = g[yi+1][:, xi]; D = g[yi+1][:, xi+1]; return (A*(1-fx)+B*fx)*(1-fy)+(C*(1-fx)+D*fx)*fy
bare = False
class Page:
    def __init__(p, ox, oy, x0, s0, w, h): p.o = (ox, oy, x0, s0); p.box = (ox, oy, w, h)
    def grid(p, pts, pad):
        ox, oy, x0, s0 = p.o; q = np.array(pts, float); P = np.c_[(q[:, 0]-x0)*100+ox, (q[:, 1]-s0)*100+oy]
        bx, by, w, h = p.box; a = np.maximum(np.floor(P.min(0)-pad), (bx, by)).astype(int); b = np.minimum(np.ceil(P.max(0)+pad), (bx+w, by+h)).astype(int)
        if (b <= a).any(): return None
        Y, X = np.mgrid[a[1]:b[1], a[0]:b[0]]; return P, X+.5, Y+.5, np.s_[a[1]:b[1], a[0]:b[0]]
    def dist(p, P, X, Y, closed):
        d = np.full(X.shape, 1e9); n = len(P)
        for i in range(n if closed else n-1):
            a, b = P[i], P[(i+1) % n]; e = b-a; t = np.clip(((X-a[0])*e[0]+(Y-a[1])*e[1])/max(e@e, 1e-9), 0, 1); d = np.minimum(d, np.hypot(X-a[0]-t*e[0], Y-a[1]-t*e[1]))
        return d
    def line(p, pts, width=.014, dark=.55, depth=1, closed=False, color=None):
        g = p.grid(pts, 6)
        if not g: return
        P, X, Y, sl = g; m = np.clip(width*50+.5-p.dist(P, X, Y, closed), 0, 1)
        if color is None: col[sl] *= (1-m*dark)[..., None]
        else: col[sl] = col[sl]*(1-m[..., None])+np.array(color)*m[..., None]
        hgt[sl] = np.minimum(hgt[sl], -m*depth)
    def fill(p, pts, color, a=1, edge=False, soft=.5, keep=False):
        # over a skin only the panel edges and the dark openings are drawn
        if bare and not keep and not (isinstance(color, tuple) and sum(color) < .2):
            if edge: p.line(pts, closed=True)
            return
        g = p.grid(pts, 4+soft)
        if not g: return
        P, X, Y, sl = g; ins = np.zeros(X.shape, bool)
        for i in range(len(P)):
            q, r = P[i], P[(i+1) % len(P)]; c = (q[1] > Y) != (r[1] > Y); ins ^= c & (X < (r[0]-q[0])*(Y-q[1])/(r[1]-q[1]+1e-12)+q[0])
        d = p.dist(P, X, Y, True); m = np.clip(.5+np.where(ins, d, -d)/(2*soft), 0, 1)*a
        col[sl] = col[sl]*(1-m[..., None])+np.array(color)*m[..., None]
        if edge: p.line(pts, closed=True)
def saw(x0, x1, s, n, d): return [(x0+(x1-x0)*i/n, s+(d if i % 2 else 0)) for i in range(n+1)]
def smooth(P, k=8):
    P = np.array(P); n = len(P); out = []
    for i in range(n):
        a, b, c, d = P[i-1], P[i], P[(i+1) % n], P[(i+2) % n]
        for t in np.arange(k)/k: out.append(tuple(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return out
def dia(x, s, w, l): return [(x-w, s), (x, s-l), (x+w, s), (x, s+l)]
def inset(poly, d):  # convex polygon, moved inward
    P = np.array(poly, float); c = P.mean(0); out = []; n = len(P); L = []
    for i in range(n):
        a, b = P[i], P[(i+1) % n]; e = (b-a)/np.linalg.norm(b-a); m = np.array([-e[1], e[0]]); m = m if m@(c-a) > 0 else -m; L.append((a+m*d, e))
    for i in range(n):
        (a, e), (b, f) = L[i-1], L[i]; t = np.linalg.solve(np.c_[e, -f], b-a)[0]; out.append(tuple(a+e*t))
    return out
def paint(skin=None, side=1):
    global bare; bare = skin is not None
    top, bot = Page(0, 0, -.05, -10.2, 820, N), Page(820, 0, -.05, -10.2, 820, N); fins = [Page(1640, 0, 0, 2.8, 408, 600), Page(1640, 600, 0, 2.8, 408, 600)]
    n = .72*noise(210)+.22*noise(80)+.06*noise(25); k = .8*np.clip((n-.49)*9+.5, 0, 1)[..., None]
    col[:] = BASE*1.12*(1-k)+(DARK*1.25)*k
    if skin:
        for zone, p in (('top', top), ('belly', bot), ('fin', fins[0]), ('finout', fins[1])):
            ox, oy, pw, ph = p.box; Y, X = np.mgrid[oy:oy+ph, ox:ox+pw]; a, s = (X-ox)/100+p.o[2], (Y-oy)/100+p.o[3]
            col[oy:oy+ph, ox:ox+pw] = skin(a, s, side, zone)
    w, W = S.wing_le, S.wing_te
    wing = [(2.1, w(2.1)), (7.15, w(7.15)), (7.86, w(7.86)), (8.0, w(7.86)+.45), (7.86, W(7.15)-.19), (7.15, W(7.15)), (2.1, W(2.1))]
    wg = [(2.1, w(2.1)), (7.9, w(7.9)), (7.9, W(7.9)), (2.1, W(2.1))]
    st = [(2.06,5.55), (4.95,8.09), (4.95,8.72), (3.42,9.98), (2.06,9.30)]
    def blob(c, r, sd):
        g = np.random.default_rng(sd); ph = g.random(4)*6.28; am = g.random(4)*.13; A = np.linspace(0, 6.28, 60, endpoint=False)
        R = 1+sum(am[i]*np.sin((i+2)*A+ph[i]) for i in range(4)); return [(c[0]+r[0]*R[i]*math.cos(a)+ (r[2] if len(r) > 2 else 0)*r[1]*R[i]*math.sin(a), c[1]+r[1]*R[i]*math.sin(a)) for i, a in enumerate(A)]
    for p in (top, bot):
        # light border, grey middle, one big dark patch, like the photo
        for poly, d in ((wg, .26), (st, .24)): p.fill(poly, LIGHT); p.fill(inset(poly, d), BASE, soft=2)
        p.fill(smooth([(2.65,-.75),(3.3,.0),(4.6,1.35),(6.1,2.75),(6.75,3.55),(6.2,3.85),(5.2,3.55),(4.5,3.95),(3.6,3.75),(3.0,4.2),(2.55,3.6),(2.75,2.2),(2.5,.8)]), DARK, soft=6); p.fill(smooth([(2.5,6.55),(3.2,7.15),(4.1,8.0),(4.35,8.55),(3.75,8.85),(3.25,9.4),(2.75,9.0),(2.5,8.2),(2.65,7.4)]), DARK, soft=6)
        H = lambda x, h: w(x)+h*(W(x)-w(x)); a, b, c = (2.12,H(2.12,.79)), (4.75,H(4.75,.76)), (7.15,H(7.15,.70))
        p.line([a, b, c, (7.15, W(7.15))], .02, .75); p.line([b, (4.75, W(4.75))], .02, .75)
        p.line([(2.35,w(2.35)+.24), (7.3,w(7.3)+.24)], .016, .6); p.line([(2.35,w(2.35)), (2.35,w(2.35)+.24)]); p.line([(4.9,w(4.9)), (4.9,w(4.9)+.24)])
        p.line([(2.10,-2.2), (2.10,6.6)], .018, .6)
        for x in (3.3, 5.7): p.line([(x, w(x)+.24), (x, H(x, .76))], .010, .28, .5)
        p.line([(2.1,1.5), (7.15,H(7.15,.35))], .010, .28, .5)
        for x in (3.1, 4.1, 5.4, 6.5): p.fill(dia(x, H(x,.68), .10, .12), BASE*.85, edge=True)
        p.fill([(6.0,H(6,.55)), (6.55,H(6.55,.55)), (6.55,H(6.55,.55)+.03), (6.0,H(6,.55)+.03)], (.45,.36,.10))
    # --- upper fuselage
    top.fill([(1.13,-4.5), (2.08,-3.62), (2.08,-3.30), (1.13,-4.12)], LIGHT)
    R = [(x+.22, s) for s in np.linspace(-7.35, -1.9, 24) for x in [max(0, S.table(S.CAN, float(np.clip(s, -7.15, -2.0)))[0])]]
    top.fill([(-.1,-7.55)]+R+[(-.1,-1.62)], LIGHT, edge=True)
    # dark and matte under the glass, where the pilot looks out over the nose
    top.fill([(-.1,-7.35)]+[(x-.20, s) for x, s in R]+[(-.1,-1.9)], DARK*.8, keep=True)
    top.fill([(-.1,-10.3), (.62,-10.3), (.62,-8.25), (.46,-8.02), (.30,-8.25), (.15,-8.02), (-.1,-8.25)], BASE*.80, edge=True)
    for q in (saw(0,2.05,-1.15,6,.22), saw(0,2.05,1.35,6,.22), saw(.2,2.05,3.55,6,.2), saw(.2,1.9,5.5,6,.18)): top.line(q)
    top.line([(.95,-1.0), (.98,3.55), (.90,6.6)], .013, .45); top.line([(1.55,-3.6), (1.55,1.4)], .012, .4)
    top.fill([(-.1,2.45), (.26,2.45), (.30,2.6), (.30,6.55), (.22,6.75), (-.1,6.75)], LIGHT*.92, edge=True)   # panel between the humps
    top.fill([(-.1,2.62), (.17,2.62), (.17,2.95), (-.1,2.95)], (.03,.032,.035), edge=True)
    top.fill([(-.1,.25), (.15,.25), (.24,.47), (.15,.70), (-.1,.70)], BASE*.7, edge=True)                    # refuelling door and its guide marks
    top.fill([(-.1,-.55), (.06,-.55), (.06,.12), (-.1,.12)], LIGHT*1.25)
    top.fill([(.12,-.75), (.36,-.75), (.22,.16), (.12,.16)], (.05,.052,.056)); top.fill([(.17,-.70), (.26,-.70), (.19,.10), (.17,.10)], LIGHT*1.2)
    top.fill([(.10,.80), (.44,1.02), (.44,1.12), (.10,1.02)], LIGHT*1.1)
    for x, s, a, b in ((.62,-1.55,.10,.13), (1.05,-2.4,.13,.18), (1.35,.35,.15,.22), (.62,1.9,.09,.13), (1.3,2.6,.12,.16), (.62,4.6,.09,.13)): top.fill(dia(x, s, a, b), BASE*.62 if a > .12 else LIGHT, edge=True)
    top.fill([(1.62,-3.0), (1.72,-3.0), (1.86,-2.45), (1.76,-2.45)], (.05,.052,.055), edge=True); top.fill([(1.40,-1.85), (1.75,-1.85), (1.75,-1.72), (1.40,-1.72)], BASE*.6, edge=True)
    for i in range(3):
        for j in range(5): top.fill(dia(.48+i*.13, -.1+j*.19, .03, .045), LIGHT)
    top.fill([(-.1,6.95), (1.55,6.95), (1.55,8.0), (-.1,8.0)], BASE*.72, soft=6); top.line(saw(0,1.6,6.85,8,.16))
    # --- belly: weapon bays, gear doors
    def door(q): bot.line(q, .02, .72, closed=True)
    door([(.03,-2.5)]+[(.03+.92*i/4, -2.5-(.2 if i % 2 else 0)) for i in range(1,5)]+[(.95,2.1)]+[(.95-.92*i/4, 2.1+(.2 if i % 2 else 0)) for i in range(5)]); bot.line([(.49,-2.6), (.49,2.2)], .014, .5)
    door([(.55,3.0), (.98,2.75), (1.4,3.0), (1.4,4.6), (.98,4.85), (.55,4.6)]); bot.line([(-.1,-6.75), (.17,-6.55), (.21,-4.5), (0,-4.25), (-.1,-4.25)], .02, .7)
    door([(1.12,-2.9), (1.42,-3.1), (1.62,-2.9), (1.62,.3), (1.42,.5), (1.12,.3)])
    for q in (saw(0,.7,-7.9,4,.2), saw(0,1.6,5.3,6,.2), saw(0,1.6,6.5,6,.15)): bot.line(q)
    bot.fill([(.85,-4.75), (2.1,-3.75), (2.1,-3.45), (.85,-4.4)], LIGHT)
    # --- fins
    L = lambda u: 3.55+u*.74
    F = [(0,L(0)), (3.62,L(3.62)), (3.62,7.6), (2.95,7.72), (.55,7.95), (0,7.95)]
    for i, p in enumerate(fins):
        p.fill(F, LIGHT); p.fill([(.0,L(0)+.32), (3.2,L(3.2)+.30), (3.2,7.40), (.0,7.62)], BASE*1.15, soft=2); p.fill(smooth([(.45,5.0),(1.1,5.25),(1.8,5.55),(2.6,6.15),(2.95,6.6),(2.5,6.75),(1.9,6.45),(1.4,6.5),(.8,6.2),(.5,5.7)]), DARK, soft=6)
        p.line([(.55,7.95), (.55,6.62), (2.95,6.98), (2.95,7.72)], .02, .75); p.line([(.12,L(.12)+.25), (3.45,L(3.45)+.25)], .014, .5)
        p.line([(.55,L(.55)), (.55,6.62)], .012, .35); p.line([(1.8,L(1.8)+.25), (1.8,6.8)], .010, .3); p.fill([(3.28,L(3.28)), (3.7,L(3.7)), (3.7,7.8), (3.28,7.8)], BASE*.8, edge=True)
    # --- wear: soft mottling, streaks along the airflow, faint fasteners
    m = .5*noise(34)+.3*noise(12)+.2*noise(5); st_ = .6*noise(7, 9)+.4*noise(3, 14)
    col[:] *= (1+((m-.5)*.24+(st_-.5)*.20)*(.6 if skin else 1))[..., None]
def full(skin=None):
    """The whole picture. Skins get a different left and right side, the grey paint is mirrored."""
    global rng
    halves = []
    for side in ((1, -1) if skin else (1,)):
        rng = np.random.default_rng(7); hgt[:] = 0; paint(skin, side); halves.append(col.copy())
    return np.hstack(halves)
def image(name, rgb):
    h, w = rgb.shape[:2]; a = np.ones((h, w, 4), np.float32); c = np.clip(rgb, 0, 1); a[..., :3] = np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)
    im = bpy.data.images.new(name, w, h, alpha=False); im.pixels.foreach_set(a[::-1].ravel()); im.update(); return im
