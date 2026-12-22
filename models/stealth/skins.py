# The skins. Each function gets metres and returns linear colours:
# a = distance from the middle (on a fin: height), s = metres aft, side = 1 right or -1 left.
import numpy as np, math, os, sys, importlib.util
import stealth as S
C = lambda *c: np.array(c, float)
def step(e0, e1, x): t = np.clip((x-e0)/(e1-e0), 0, 1); return t*t*(3-2*t)
def mix(a, b, k): return a*(1-k[..., None])+b*k[..., None]
def full(shape, c): return np.broadcast_to(c, (*shape, 3)).copy()
def hash2(i, j, k=0): v = np.sin(i*127.1+j*311.7+k*74.7)*43758.5453; return v-np.floor(v)
def noise(x, y, k=0):
    i, j = np.floor(x), np.floor(y); u, v = x-i, y-j; u, v = u*u*(3-2*u), v*v*(3-2*v)
    return (hash2(i, j, k)*(1-u)+hash2(i+1, j, k)*u)*(1-v)+(hash2(i, j+1, k)*(1-u)+hash2(i+1, j+1, k)*u)*v
def fbm(x, y, k=0): return .55*noise(x, y, k)+.28*noise(x*2.1, y*2.1, k+1)+.17*noise(x*4.3, y*4.3, k+2)
le, te = S.wing_le, S.wing_te
def spread(a, side, zone): return side*(a+2.1 if zone.startswith('fin') else a)  # one flat sheet across both sides and up the fins

def koi(a, s, side, zone):
    x = spread(a, side, zone); white, red, ink = C(.72,.69,.64), C(.70,.075,.010), C(.012,.012,.016)
    wx, wy = x+(fbm(x*.75, s*.75, 3)-.5)*1.5, s+(fbm(x*.75, s*.75, 9)-.5)*1.5
    def spots(L): return sum(r*np.exp(-(((wx-cx)/rx)**2+((wy-cy)/ry)**2)) for cx, cy, rx, ry, r in L)
    c = full(a.shape, white); body = a < 2.10
    # a few big red patches flowing down the back, with a little ink on top
    R = [(.0,-8.4,.55,.9,1.3), (.9,-3.2,1.0,1.5,1.2), (.2,-1.0,1.7,1.2,1.3), (-1.5,.9,1.0,1.3,1.2), (.9,3.9,1.5,1.5,1.3), (-.3,5.6,1.2,1.1,1.1)] if zone == 'top' else [(0,-7.5,.7,1.3,1.2), (.9,3.5,1.0,1.5,1.2)]
    K = [(-1.0,-2.9,.40,.8,1.2), (1.5,.9,.45,.7,1.2), (-.9,3.3,.45,.7,1.2), (.9,6.6,.6,.35,1.1)] if zone == 'top' else [(-.9,0,.5,1,1.2)]
    f = spots(R); fin = zone.startswith('fin')
    B = mix(c, red, step(.55, .59, f)); B = mix(B, B*C(.72,.5,.5), step(.55, .59, f)*step(.80, .60, f)*.7); B = mix(B, ink, step(.55, .59, spots(K)))
    # overlapping scales, each darker at its rim and lighter in the middle
    w = .34; row = np.floor(s/(w*.6)); rim = np.zeros(a.shape); got = np.zeros(a.shape, bool)
    for d in (0, 1):
        q = row-d; u = ((x/w+(q % 2)*.5) % 1-.5)*w; r = np.hypot(u, s-q*w*.6); hit = (r < w*.60) & ~got; rim = np.where(hit, step(w*.44, w*.58, r), rim); got |= hit
    B = mix(B, B*.38, rim*step(2.1, 1.75, a)*step(-3.4, -1.8, s)*.75*(zone == 'top'))
    # wings and tails are fins: rays, with colour bleeding outward along them
    main = (s < te(a)+.05) & ~fin; F = full(a.shape, white*1.03)
    t = np.where(fin, (s-3.0-a*.38)*3.6, np.where(main, np.arctan2(s+3.4, a-.6)*66/math.pi, np.arctan2(s-4.4, a-.8)*54/math.pi)); k = np.floor(t); g = np.abs(t % 1-.5)
    reach = hash2(k, k*0+side, 21)*.75+.5*hash2(k, k*0+side, 22); far = np.where(fin, a*.62, np.where(main, (a-2.1)*.50+np.abs(s-1.2)*.12, (a-2.05)*.75))
    F = mix(F, C(.80,.33,.16), step(.55, 1.0, np.where(fin, a/3.6, np.where(main, (a-2.1)/5.9, (a-2.05)/2.9)))*.55)      # a blush toward the tips
    tint = np.where((main & ~fin)[..., None], ink, red); F = mix(F, tint, step(.10, -.06, far-reach-(fbm(x*2, s*2, 4)-.5)*.25))
    F = mix(F, F*.42+.004, step(.13, .03, .5-g)*.8)
    return np.where((body & ~fin)[..., None], B, F)

def dazzle(a, s, side, zone):
    x = spread(a, side, zone); black, white, blue = C(.012,.013,.016), C(.68,.68,.65), C(.055,.16,.25)
    # x, s, direction, stripe width, bend, colours
    P = [(0,-8.6,.5,.52,0,0), (.9,-5.2,-.7,.46,.10,0), (-.9,-4.4,1.1,.60,0,1), (1.1,-1.6,.15,.62,.12,0), (-1.2,-.6,-.95,.50,0,0), (.7,2.1,-1.2,.56,0,1), (-.7,3.4,.35,.66,.1,0), (1.0,5.8,.85,.50,0,0), (-1.0,6.9,-.5,.46,0,1),
         (3.4,.4,.95,.62,.05,0), (5.4,2.5,-.35,.56,0,0), (7.2,3.6,1.2,.40,0,1), (3.3,3.9,-1.1,.52,0,1), (-3.0,-.2,-.25,.60,0,1), (-4.6,2.0,1.25,.66,.06,0), (-6.6,3.0,.2,.48,0,0), (-3.4,4.4,.7,.50,0,0), (-5.6,4.2,-.9,.42,0,1),
         (3.0,7.2,.2,.44,0,0), (4.4,8.6,-.9,.40,0,0), (-3.1,8.0,-1.1,.46,0,0), (-4.4,8.8,.5,.40,0,1), (5.0,6.6,1.0,.42,0,1), (-4.9,6.4,-.3,.42,0,0)]
    d = np.array([np.abs((x-p[0])*.9+(s-p[1])*.35)+np.abs((s-p[1])*.8-(x-p[0])*.3) for p in P]); n = d.argmin(0); c = np.zeros((*a.shape, 3))
    for i, (px, ps, an, w, bend, tint) in enumerate(P):
        u, v = (x-px)*math.cos(an)+(s-ps)*math.sin(an), -(x-px)*math.sin(an)+(s-ps)*math.cos(an); t = (v+bend*u*u)/w; g = np.abs(t % 1-.5)*2
        m = mix(full(a.shape, black), white, step(.47, .53, g)); 
        if tint: m = mix(full(a.shape, blue), white, step(.47, .53, g))
        c[n == i] = m[n == i]
    return c*(.8 if zone == 'belly' else 1)

def eye(c, r, u, v):  # r: distance in eye radii, u and v: position in eye radii
    for r0, col in ((1.18, C(.012,.009,.010)), (1.0, C(.72,.52,.26)), (.86, C(.50,.13,.012)), (.66, C(.90,.46,.045)), (.50, C(.008,.008,.012))): c = mix(c, col, step(r0+.02, r0-.02, r))
    c = mix(c, C(.045,.22,.48), step(.42, .36, r)*step(.10, .22, np.hypot(u-.12, v-.12)))
    return mix(c, C(.95,.95,.92), step(.115, .085, np.hypot(u+.17, v+.19)))
def moth(a, s, side, zone):
    dark, rust, tan, cream = C(.030,.016,.016), C(.17,.045,.018), C(.36,.21,.09), C(.66,.52,.33); n = fbm(a*3, s*3, 5); fine = fbm(a*2.2, s*13, 8)
    c = mix(full(a.shape, dark), rust, step(.35, .75, n)*.55)
    if zone.startswith('fin'):
        d = 7.8-s; h = a; c = mix(c, rust, step(3.0, .6, d)*.8)
        w = .10*np.sin(a*9)
        for p, t, k in ((.45, .10, cream), (.95, .16, dark), (1.35, .07, tan)): c = mix(c, k, step(t, t*.55, np.abs(d-p-w)))
        u, v = (s-6.05)/.52, (a-1.75)/.52; c = eye(c, np.hypot(u, v), v, u)
    else:
        wing = (s < te(a)+.04); tail = ~wing
        for on, end, start, x0, eyes in ((wing, te(a), le(a), 2.1, (4.25, 2.35, .98)), (tail, np.where(a < 3.42, 9.3+(a-2.06)*.5, 9.98-(a-3.42)*.82), 5.55+(a-2.06)*S.SW, 2.06, (3.42, 8.05, .50))):
            big = eyes[2] > .6; f = 1 if big else .55; d = end-s; h = s-start; m = on*step(x0-.05, x0+.05, a)
            L = mix(full(a.shape, dark), rust, step(4.5*f, .8*f, d+(n-.5)*1.2)); L = mix(L, tan, step(1.7*f, .5*f, d+(n-.5)*.7)*.75)
            sc = .13*f*np.abs(np.sin(a*4.4/f))
            for p, t, k in ((.32, .11, dark), (.62, .10, cream), (1.12, .20, dark), (1.46, .06, tan)): L = mix(L, k, step(t*f, t*f*.6, np.abs(d-p*f-sc)))
            L = mix(L, cream, step(.30*f, .20*f, h+(n-.5)*.12)); L = mix(L, dark, step(.10*f, .06*f, np.abs(h-.42*f)))
            t = np.arctan2(s-(-3.4 if big else 4.6), a-.9); g = np.abs((t*(20 if big else 26)/math.pi) % 1-.5); L = mix(L, L*.45, step(.05, .01, g)*.7)  # veins
            u, v = (a-eyes[0])/eyes[2], (s-eyes[1])/eyes[2]; L = mix(L, dark, step(1.75, 1.15, np.hypot(u, v))*.85); L = eye(L, np.hypot(u, v), v, u); c = mix(c, L, m)
        # furry body: collar behind the cockpit and rings down to the tail
        B = mix(full(a.shape, dark), rust, step(.4, .7, fine)); ring = np.abs(((s-.4+.10*np.cos(a*3))/.92) % 1-.5); B = mix(B, C(.60,.30,.055), step(.30, .20, ring+(fine-.5)*.16)*step(.3, .9, s))
        B = mix(B, cream, step(1.05, .5, np.abs(s+1.0+a*.25)+(fine-.5)*1.1)*.9); B = mix(B, B*.55, step(1.2, 2.0, a)); c = mix(c, B, step(2.13, 2.07, a)*(1 if zone == 'top' else .75))
    return c*(.75 if zone == 'belly' else 1)

def primer(a, s, side, zone):
    x = spread(a, side, zone); yel, grn, bare, carbon, tan, glow = C(.40,.43,.060), C(.085,.20,.075), C(.30,.305,.30), C(.035,.037,.040), C(.52,.40,.23), C(.90,.17,.012)
    tones = [yel, yel, yel*.86, grn, bare, yel*1.08, yel*.95, tan]; tri = lambda t: np.abs(t % 1-.5)*2
    if zone.startswith('fin'):
        c = full(a.shape, yel); c = mix(c, grn, (a < .55)*1.); c = mix(c, bare, ((s > 6.62+(a-.55)*.15) & (a > .55) & (a < 2.95))*1.); c = mix(c, carbon, (s-(3.55+a*.74) < .26)*1.); c = mix(c, glow, (a > 2.55)*1.); c = mix(c, C(.7,.7,.68), ((a > 2.42) & (a < 2.55))*1.); tx = [(1.55, 5.75, .30)]
    else:
        i = np.floor((s+10-.18*tri(a/.7))/1.55); j = np.floor((a+.25+.07*tri(s/.9))/(.85+.35*hash2(i, i*0+3, 2))); h = hash2(i, j*side+(20 if side < 0 else 0), 4)
        idx = np.minimum((h*len(tones)).astype(int), len(tones)-1); c = np.array(tones)[idx]; c = np.where((a < 2.10)[..., None], c, yel)
        wing = (s < te(a)+.04) & (a >= 2.10); tail = (s >= te(a)+.04) & (a >= 2.06); q = (s-le(a))/np.maximum(te(a)-le(a), .1)
        rib = np.floor((a-2.1)/1.05); w = hash2(rib, np.floor(q*3.2), 11+side); W = np.where((w > .84)[..., None], grn, np.where((w < .16)[..., None], bare, yel))
        W = np.where((q > .765)[..., None], np.where((a < 4.75)[..., None], bare*.8, bare), W); W = np.where((s-le(a) < .26)[..., None], carbon, W); W = np.where((a > 7.05)[..., None], glow, W); c = np.where(wing[..., None], W, c)
        T = np.where((a > 4.1)[..., None], glow, np.where((s-(5.55+(a-2.06)*S.SW) < .24)[..., None], carbon, np.where((s > 8.4)[..., None], grn, yel*.95))); c = np.where(tail[..., None], T, c)
        c = np.where(((s < -8.15+.12*tri(a/.3)))[..., None], tan, c); tx = [(1.35, -2.75, .17), (6.2, 3.3, .26), (3.0, 1.1, .26), (3.5, 7.5, .22), (1.25, 4.1, .17)]
        c = mix(c, C(.75,.40,.02), (np.abs(a-1.02) < .035)*(s > -1.0)*(s < 6.4)*.9)  # tape along a joint
    # quartered camera targets, as on test aircraft
    for cx, cy, r in tx:
        u, v = a-cx, s-cy; q = np.hypot(u, v); k = step(r+.01, r-.01, q); c = mix(c, C(.75,.75,.72), k); c = mix(c, C(.012,.012,.014), step(r*.9+.008, r*.9-.008, q)*((u*v) > 0))
    c = c*(.90+.2*fbm(x*1.7, s*1.7, 6))[..., None]  # brushed on by hand
    return c
# ---- the five paints shared with the Rook, Hornbill and Wren (../craft/paint.py). They want the real place of
# every pixel, so a Sheet turns one page of the picture back into positions on the jet.
_craft = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'craft'); sys.path.append(_craft)
_spec = importlib.util.spec_from_file_location('craft_paint', os.path.join(_craft, 'paint.py')); craft = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(craft)
HEAT = [((.79, 7.3, 0), 2.3), ((-.79, 7.3, 0), 2.3), ((0, -9.6, 0), .9)]
class Sheet:
    name, unit = 'stealth', 1
    def __init__(c, a, s, side, zone):
        fin = zone.startswith('fin'); one = np.ones(a.shape); c.s = s; c.t = (s+9.75)/19.6
        if fin:
            c.a, c.z = 1.60+a*math.sin(S.CANT), .10+a*math.cos(S.CANT); out = 1 if zone == 'finout' else -1
            c.nx, c.nz, c.ns = one*side*out*math.cos(S.CANT), one*-out*math.sin(S.CANT), -step(.30, .0, s-(3.55+a*.74)); c.body = c.wing = one < 0; c.fin = one > 0
        else:
            up = zone == 'top'; c.a = np.abs(a); c.z = np.zeros(a.shape)
            for i in range(a.shape[0]):   # height of the skin along each row
                q = float(np.clip(s[i, 0], -9.74, 7.19)); r = S.body_ring(q); half = r[:25] if up else r[25:34][::-1]; c.z[i] = np.interp(c.a[i], [p[0] for p in half], [p[2] for p in half])
            c.body = c.a < 2.08; c.wing = ~c.body & (s < te(c.a)+.04); c.fin = ~c.body & ~c.wing; c.z = np.where(c.body, c.z, 0)
            c.nx, c.nz = 0*one, one*(1 if up else -1); c.ns = -np.where(c.wing, step(.42, .0, s-le(c.a)), np.where(c.fin, step(.34, .0, s-(5.55+(c.a-2.06)*S.SW)), 0))
        c.lean = side if fin else 1   # keeps the night map from smearing on the left fin
        c.x = side*(c.a if fin else a); c.length = np.maximum(te(c.a)-le(c.a), .1); c.chord = (s-le(c.a))/c.length
    def heat(c): return np.max([np.exp(-(((c.x-p[0])**2+((c.s-p[1])*np.where(c.s > p[1], .55, 1.0))**2+(c.z-p[2])**2)/r**2)) for p, r in HEAT], 0)
def shared(name): return lambda a, s, side, zone: craft.PAINTS[name](Sheet(a, s, side, zone))
SKINS = {'koi': koi, 'dazzle': dazzle, 'moth': moth, 'primer': primer, **{n: shared(n) for n in ('kintsugi', 'night', 'thermal', 'quilt', 'cutaway')}}
