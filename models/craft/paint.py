# Paints for the Rook, Hornbill and Wren. The stealth jet uses them too (Sheet in ../stealth/skins.py). A paint gets the real position of every pixel on the aircraft,
# so patterns run across seams, from wing to body and round the belly. Colours are linear.
import numpy as np, math
import kit
C = lambda *c: np.array(c, np.float32)
def step(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def mix(a, b, k): k = np.asarray(k)[..., None]; return a*(1-k)+b*k
def h3(i, j, k, q=0): v = np.sin(i*127.1+j*311.7+k*74.7+q*19.19)*43758.5453; return v-np.floor(v)
def noise(x, y, z, q=0):
    i, j, k = np.floor(x), np.floor(y), np.floor(z); u, v, w = x-i, y-j, z-k; u, v, w = [t*t*(3-2*t) for t in (u, v, w)]; r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r+h3(i+a, j+b, k+c, q)*(u if a else 1-u)*(v if b else 1-v)*(w if c else 1-w)
    return r
def fbm(x, y, z, q=0): return .53*noise(x, y, z, q)+.28*noise(x*2.1, y*2.1, z*2.1, q+1)+.19*noise(x*4.3, y*4.3, z*4.3, q+2)
def cells(x, s, z, size, q=0):
    """Voronoi: distance to the nearest border (metres), and a random number per cell."""
    x, s, z = x/size, s/size, z/size; i, j, k = np.floor(x), np.floor(s), np.floor(z); d1 = np.full(x.shape, 9.); d2 = d1.copy(); idn = np.zeros(x.shape)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                I, J, K = i+a, j+b, k+c; d = np.sqrt((I+h3(I,J,K,q)-x)**2+(J+h3(I,J,K,q+5)-s)**2+(K+h3(I,J,K,q+9)-z)**2)
                n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); idn = np.where(n, h3(I,J,K,q+13), idn); d1 = np.where(n, d, d1)
    return (d2-d1)*size*.5, idn
def near(v, at, w): return np.max([step(w, w*.35, np.abs(v-a)) for a in at], 0) if len(at) else np.zeros(v.shape)

class Craft:  # what a paint may ask about the aircraft
    def __init__(c, mod, name, pos, nor, part, names):
        c.mod, c.name = mod, name; c.x, c.s, c.z = [pos[..., i].astype(np.float64) for i in range(3)]; c.nx, c.ns, c.nz = [nor[..., i] for i in range(3)]; c.a = np.abs(c.x)
        moving = np.array([n.split('_')[0] in ('flap', 'aileron', 'stab', 'rudder') for n in names]+[False]); c.moving = moving[part]
        c.s0, c.s1 = {'rook': (-9.3, 9.2), 'hornbill': (-7.2, 9.3), 'wren': (-2.7, 5.3)}[name]; c.t = (c.s-c.s0)/(c.s1-c.s0); c.unit = {'rook': 1, 'hornbill': .85, 'wren': .48}[name]
        # wing: outside the body. fin: standing tail surfaces
        c.wing = {'rook': (c.a > 1.05) & (c.z < .12) & (c.s < 3) & (c.s > -2.6), 'hornbill': (c.a > .95) & (c.z < .2) & (c.s < .3) & (c.s > -1.5), 'wren': np.zeros(c.a.shape, bool)}[name]
        c.fin = {'rook': (c.s > 6.3) & (c.a > 1.8), 'hornbill': (c.s > 7.0) | ((c.s > 6) & (c.a > .35)), 'wren': (c.s > 4.25) & ((c.a > .13) | (c.z < .40) | (c.z > .68))}[name]
        c.body = ~c.wing & ~c.fin
    def heat(c): return np.max([np.exp(-(((c.x-p[0])**2+((c.s-p[1])*np.where(c.s > p[1], .55, 1.0))**2+(c.z-p[2])**2)/r**2)) for p, r in c.mod.HEAT], 0)

# ---- standard paints: one plain working colour scheme each
def standard(c):
    if c.name != 'rook': return working(c)
    top, low, dark = C(.115,.125,.105), C(.235,.235,.205), C(.050,.056,.050)
    u = c.unit; n = fbm(c.x/(2.4*u), c.s/(3.0*u), c.z/(2.0*u), 3); side = step(-.35, .05, c.nz+(n-.5)*.7)
    k = mix(np.broadcast_to(low, (*c.x.shape, 3)), top, side); k = mix(k, dark, step(.53, .56, n)*side)
    return mix(k, C(.35,.30,.06), step(7.42, 7.44, c.a)*step(7.66, 7.64, c.a)*.8)
def working(c):
    """The helicopters' plain paint: hard-edged camouflage over a paler belly, warning bands, stencils."""
    u = c.unit; w = (fbm(c.x*2.6/u, c.s*2.6/u, c.z*2.6/u, 5)-.5)*.10; n = fbm(c.x/(1.9*u), c.s/(2.7*u), c.z/(1.9*u), 3)+w; m = fbm(c.x/(1.7*u)+7, c.s/(2.3*u)+3, c.z/(1.7*u), 12)+w
    if c.name == 'hornbill': base, second, dark, low = C(.215,.158,.092), C(.082,.086,.046), C(.030,.032,.025), C(.255,.225,.170)
    else: base, second, dark, low = C(.070,.082,.090), C(.036,.044,.051), C(.017,.020,.024), C(.105,.118,.125)
    k = mix(np.broadcast_to(base, (*c.x.shape, 3)), second, step(.505, .515, n)); k = mix(k, dark, step(.555, .565, m)); k = mix(k, low, step(-.42, -.50, c.nz+(n-.5)*.9))
    if c.name == 'hornbill':
        k = mix(k, C(.46,.21,.022), (c.z > 1.7)*step(-3.55, -3.57, c.s)); k = mix(k, C(.02,.02,.018), (c.z > 1.7)*(near(c.s, [-3.50], .05) > .5))   # the horn's tip
        fx, fs, fz = c.mod.FAN; r = np.hypot(c.s-fs, c.z-fz)-c.mod.FAN_R; hub = (c.a < .24)*(np.abs(c.nx) > .6); k = mix(k, C(.42,.045,.025), hub*step(.055, .062, r)*step(.112, .105, r))                      # keep clear of the fan
    else:
        k = mix(k, C(.52,.36,.035), step(3.80, 3.81, c.s)*step(3.98, 3.97, c.s)*(c.a < .2)); k = mix(k, C(.52,.36,.035), (c.s > 4.5)*(c.z > 1.1)*(c.a > .66)*1.)
        k = mix(k, dark, step(.45, .55, c.nz)*(c.s < -1.0)*(c.a < .5))                                                                                                     # no glare in front of the pilots
    for text, view, s, v, h, tone, lo, hi in getattr(c.mod, 'TEXT', ()): k = mix(k, C(*tone), write(c, text, view, s, v, h, lo, hi)*.9)
    return k

# ---- stencils: letters as strokes on a 4 by 6 grid
_O = [(1,0,3,0),(3,0,4,1),(4,1,4,5),(4,5,3,6),(3,6,1,6),(1,6,0,5),(0,5,0,1),(0,1,1,0)]
FONT = {'O': _O, '0': _O, 'H': [(0,0,0,6),(4,0,4,6),(0,3,4,3)], 'R': [(0,0,0,6),(0,6,3,6),(3,6,4,5),(4,5,4,4),(4,4,3,3),(3,3,0,3),(2,3,4,0)], 'N': [(0,0,0,6),(0,6,4,0),(4,0,4,6)], 'B': [(0,0,0,6),(0,6,3,6),(3,6,4,5),(4,5,3,3),(3,3,0,3),(3,3,4,1.5),(4,1.5,3,0),(3,0,0,0)],
    'I': [(2,0,2,6)], 'L': [(0,6,0,0),(0,0,4,0)], 'W': [(0,6,1,0),(1,0,2,4),(2,4,3,0),(3,0,4,6)], 'E': [(4,6,0,6),(0,6,0,0),(0,0,4,0),(0,3,3,3)], 'S': [(4,5,3,6),(3,6,1,6),(1,6,0,5),(0,5,0,4),(0,4,4,2),(4,2,4,1),(4,1,3,0),(3,0,1,0),(1,0,0,1)], 'T': [(0,6,4,6),(2,6,2,0)],
    'P': [(0,0,0,6),(0,6,3,6),(3,6,4,5),(4,5,4,4),(4,4,3,3),(3,3,0,3)], 'C': [(4,5,3,6),(3,6,1,6),(1,6,0,5),(0,5,0,1),(0,1,1,0),(1,0,3,0),(3,0,4,1)], 'U': [(0,6,0,1),(0,1,1,0),(1,0,3,0),(3,0,4,1),(4,1,4,6)], '7': [(0,6,4,6),(4,6,1.5,0)], '1': [(1,5,2,6),(2,6,2,0)], '2': [(0,5,1,6),(1,6,3,6),(3,6,4,5),(4,5,4,4),(4,4,0,0),(0,0,4,0)], '>': [(0,3,4,3),(4,3,2,5),(4,3,2,1)], ' ': []}
def faces(c, view, lo, hi):
    """Which pixels a drawing seen from one direction lands on. S: both sides, T: from above, B: from below."""
    return (np.abs(c.nx) > .5 if view == 'S' else c.nz > .5 if view == 'T' else c.nz < -.5) & (c.a >= lo) & (c.a <= hi)
def write(c, text, view, s, v, h, lo, hi):
    """s, v: the middle of the text. Reads the right way round on both sides of the body."""
    g = h/6; right = c.x > 0; U = (np.where(right, s-c.s, c.s-s) if view == 'S' else np.where(right, s-c.s, c.s-s))/g; V = ((c.z if view == 'S' else c.a*1.)-v)/g+3; wide = len(text)*5.7-1.7; U = U+wide/2
    on = faces(c, view, lo, hi) & (U > -1) & (U < wide+1) & (V > -1) & (V < 7); out = np.zeros(c.x.shape)
    if not on.any(): return out
    p, q = U[on], V[on]; d = np.full(p.shape, 9.)
    for i, letter in enumerate(text):
        for x0, y0, x1, y1 in FONT[letter]: x0, x1 = x0+i*5.7, x1+i*5.7; e, f = x1-x0, y1-y0; t = np.clip(((p-x0)*e+(q-y0)*f)/(e*e+f*f), 0, 1); d = np.minimum(d, np.hypot(p-x0-t*e, q-y0-t*f))
    out[on] = step(.62, .42, d); return out

def kintsugi(c):
    u = c.unit; w = lambda q: (fbm(c.x/(.9*u), c.s/(.9*u), c.z/(.9*u), q)-.5)*.75*u
    d, i = cells(c.x+w(1), c.s+w(4), c.z+w(7), 2.1*u, 2); d2, i2 = cells(c.x+w(4), c.s+w(7), c.z+w(1), .85*u, 8)
    glaze = fbm(c.x/(1.3*u), c.s/(1.3*u), c.z/(1.3*u), 11); ink = mix(np.broadcast_to(C(.006,.019,.026), (*c.x.shape, 3)), C(.014,.060,.068), step(.35, .72, glaze))
    # some shards come from another pot: pale celadon with a painted wave
    pale = mix(np.broadcast_to(C(.42,.52,.44), ink.shape), C(.27,.40,.35), step(.4, .7, glaze)); r = .30*u; row = np.floor(c.s/(r*.5)); best = np.full(c.x.shape, 9.); got = np.zeros(c.x.shape, bool); f = c.x+c.z*.8
    for q in (0, 1):
        k = row-q; v = ((f/r+(k % 2)*.5) % 1-.5)*r; rr = np.hypot(v, c.s-k*r*.5); hit = (rr < r*.5) & ~got; best = np.where(hit, rr/(r*.5), best); got |= hit
    wave = np.max([step(.10, .04, np.abs(best-q)) for q in (.92, .62, .32)], 0); pale = mix(pale, C(.018,.085,.13), wave*.85)
    k = mix(ink, pale, (i > .72)*1.); k = mix(k, C(.20,.022,.012), ((i > .60) & (i <= .72))*1.)
    crackle, _ = cells(c.x, c.s, c.z, .20*u, 21); k = mix(k, k*.62, step(.010*u, .002, crackle)*.55)
    # gold seams: thick on the big breaks, hairline on the small ones near them
    th = (.030+.034*noise(c.x*1.7/u, c.s*1.7/u, c.z*1.7/u, 30))*max(u, .6); g = step(th, th*.72, d); fine = step(.016*u+.004, .006*u, d2)*step(.42*u, .20*u, d)*(i2 > .45); g = np.maximum(g, fine)
    gold = mix(np.broadcast_to(C(.50,.24,.028), ink.shape), C(.95,.66,.20), step(.30, .70, fbm(c.x*3.2/u, c.s*3.2/u, c.z*3.2/u, 33))); k = mix(k, k*.35, step(th*1.9, th, d)*.6)
    return mix(k, gold, g)

def night(c):
    """The land under a night flight: black sea, a lit coast road, towns, and roads between them."""
    u = c.unit; X, Y = (c.x+c.z*.45*getattr(c, 'lean', 1))/u, (c.s+c.z*.35)/u; Z = np.zeros(X.shape); n = .035+fbm(X*.42+5, Y*.42+2, Z, 2)+.10*(fbm(X*1.6, Y*1.6, Z, 6)-.5)
    land = step(.475, .485, n); sea = mix(np.broadcast_to(C(.0025,.008,.020), (*X.shape, 3)), C(.006,.026,.050), step(.40, .475, n)); hill = fbm(X*1.1, Y*1.1, Z, 9)
    k = mix(sea, mix(np.broadcast_to(C(.006,.010,.013), sea.shape), C(.017,.024,.022), step(.35, .7, hill)), land)
    town = step(.50, .68, fbm(X*.75+3, Y*.75+8, Z, 14))*land; light = np.zeros(X.shape)
    for size, q, thr in ((.10, 1, .62), (.055, 2, .58)):   # street lights on a slightly turned grid
        a = .5; gx, gy = (X*math.cos(a)+Y*math.sin(a))/size, (-X*math.sin(a)+Y*math.cos(a))/size; i, j = np.floor(gx), np.floor(gy); on = h3(i, j, 0, q) < town*(1.25-thr)
        light = np.maximum(light, on*step(.46, .12, np.hypot(gx-i-.5, gy-j-.5))*(.45+.55*h3(i, j, 1, q)))
    glow = town**1.5*.20; d, _ = cells(X+(fbm(X, Y, Z, 40)-.5)*.6, Y+(fbm(X, Y, Z, 44)-.5)*.6, Z+.5, 1.9, 17); road = step(.030, .010, d)*land; dots = .45+.55*step(.34, .16, np.abs(((X*.8+Y)*9) % 1-.5))
    coast = step(.0045, .0015, np.abs(n-.492)); amber, white = C(1.0,.50,.12), C(1.0,.84,.58)
    k = k+(glow[..., None]*C(.75,.30,.06)); k = mix(k, amber*.80, road*dots*.85); k = mix(k, amber, coast*.8); cool = h3(np.floor(X*2), np.floor(Y*2), 0, 50) > .72
    k = mix(k, np.where(cool[..., None], white, amber), light)
    # ships, and their wakes
    i, j = np.floor(X/1.3), np.floor(Y/1.3); on = (h3(i, j, 3) > .62) & (n < .44); q = np.hypot(X/1.3-i-.5, Y/1.3-j-.5)*1.3; k = mix(k, C(.75,.95,1.0), on*step(.035, .015, q)); wake = step(.018, .006, np.abs(X/1.3-i-.5)*1.3)*step(.34, .02, Y-(j+.5)*1.3)*(Y > (j+.5)*1.3)
    return mix(k, C(.05,.12,.16), on*wake*.7)

RAMP = [(0, C(.004,.003,.030)), (.16, C(.030,.006,.16)), (.33, C(.17,.006,.25)), (.50, C(.55,.020,.12)), (.66, C(.92,.13,.012)), (.82, C(1.0,.46,.015)), (.93, C(1.0,.84,.22)), (1, C(1.0,.98,.86))]
def ramp(t): return np.stack([np.interp(t, [r[0] for r in RAMP], [r[1][i] for r in RAMP]) for i in range(3)], -1)
def thermal(c):
    u = c.unit; h = c.heat(); n = fbm(c.x*.8/u, c.s*.8/u, c.z*.8/u, 4)
    t = .13+.14*n+.84*h**.75
    # leading edges and the nose warm up in the airflow, thin panels cool down
    t = t+.24*step(.45, .95, -c.ns)*(1-h)+.10*step(.12, .0, c.t); t = t-.05*(c.nz < -.3)
    if c.name == 'rook': t = t+np.where(c.wing, .16*step(2.2, 2.6, c.s+.2*(c.a-3.3)*(c.a > 3.3)), 0)
    # the picture of a heat camera is made of coarse steps with soft contour lines between them
    q = np.clip(t, 0, .999)*15; e = np.abs(q % 1-.5); k = ramp((np.floor(q)+.5)/15); k = mix(k, k*.62, step(.455, .495, e)*.7)
    return k

def quilt(c):
    u = c.unit; size = .92*u; red, navy, cream, mustard, sage, sky = C(.42,.035,.030), C(.022,.050,.125), C(.70,.60,.43), C(.68,.34,.035), C(.13,.22,.11), C(.22,.40,.48)
    # patches lie on whichever side faces out, so squares stay square on the body and the fins
    flat = np.abs(c.nz) > .62; U = np.where(flat, c.x, c.z+.35*size)+size*.5; V = c.s; i, j = np.floor(U/size), np.floor(V/size); face = np.where(flat, np.where(c.nz > 0, 0, 1), np.where(c.nx > 0, 2, 3)); p, q = U-i*size, V-j*size
    R = h3(i, j, face, 3); kind = np.floor(h3(i, j, face, 7)*6); pal = np.array([red, navy, mustard, sage, sky, cream]); a = pal[np.minimum((R*6).astype(int), 5)]; b = np.where((R*6 >= 5)[..., None], red, cream)
    g = size/9; chk = ((np.floor(p/g) % 2)+(np.floor(q/g) % 2))/2; dots = step(g*.36, g*.26, np.hypot((p+(np.floor(q/g) % 2)*g*.5) % g-g/2, q % g-g/2)); stripes = step(.40, .46, np.abs((p/(g*1.2)) % 1-.5)*2)
    flower = np.hypot(p-size/2, q-size/2); ang = np.arctan2(q-size/2, p-size/2); petal = step(.0, -.02*u, flower-size*(.24+.10*np.cos(ang*6))); eye = step(size*.09, size*.075, flower); tri = (p+q > size)*1.; star = step(.0, -.012*u, np.abs(p-size/2)+np.abs(q-size/2)-size*.38)
    k = a*1.
    for n, m in ((0, chk), (1, dots), (2, stripes), (3, petal), (4, tri), (5, star)): k = np.where((kind == n)[..., None], mix(a, b, m*(1 if n else .85)), k)
    k = np.where(((kind == 3)[..., None]) & (eye[..., None] > .5), mustard*1.1, k)
    e = np.minimum(np.minimum(p, size-p), np.minimum(q, size-q)); along = np.where(np.minimum(p, size-p) < np.minimum(q, size-q), q, p)
    k = k*(.72+.34*step(0, .20*size, e))[..., None]; k = mix(k, k*.30, step(.012*u+.004, .003, e))                  # the padding sinks at each seam
    w = .009*u+.004; st = step(w, w*.5, np.abs(e-.075*u-.01))*step(.30, .24, np.abs((along/(.085*u+.02)) % 1-.5)); k = mix(k, C(.86,.80,.66), st*.95)  # running stitch
    weave = .93+.07*np.sin(p*2*math.pi/(.022))*np.sin(q*2*math.pi/(.022)); k = k*(weave*(.92+.16*fbm(c.x*2/u, c.s*2/u, c.z*2/u, 8)))[..., None]
    patch, idn = cells(c.x+9, c.s, c.z, 2.6*u, 60); mend = (idn > .80) & (np.abs(p-size/2) < size*.26) & (np.abs(q-size/2) < size*.26)
    box = np.maximum(np.abs(p-size/2), np.abs(q-size/2)); k = np.where((mend)[..., None], mix(np.broadcast_to(C(.055,.10,.20), k.shape), C(.80,.72,.55), step(w*1.2, w*.5, np.abs(box-size*.22))*step(.32, .24, np.abs(((p+q)/(.07*u+.02)) % 1-.5))), k)
    return k

def cutaway(c):
    """Its own engineering drawing: ribs, spars, stringers, tanks and engines where they would really be."""
    u = c.unit; paper = mix(np.broadcast_to(C(.010,.058,.165), (*c.x.shape, 3)), C(.016,.085,.215), step(.3, .7, fbm(c.x*.6/u, c.s*.6/u, c.z*.6/u, 5))); ink = C(.62,.80,.90); w = .010*max(u, .7)
    grid = .5*u; gl = np.maximum(near((c.s/grid) % 1*grid, [0, grid], w*.8), np.where(np.abs(c.nz) > .5, near((c.x/grid) % 1*grid, [0, grid], w*.8), near((c.z/grid) % 1*grid, [0, grid], w*.8))); k = mix(paper, ink, gl*.13)
    body, L = c.body, np.zeros(c.x.shape)
    fr = .62*u; f = np.abs((c.s/fr) % 1-.5)*fr; L = np.maximum(L, body*np.maximum(step(w, w*.4, np.abs(f-.045*u)), step(w*.8, w*.3, f)*.35))                                         # frames, drawn double
    ang = np.arctan2(c.z-.1, c.x+1e-6)/(2*math.pi)*14; L = np.maximum(L, body*step(.035, .012, np.abs(ang % 1-.5))*.55)                                                             # stringers
    if c.name == 'rook':
        rb = .52; r = np.abs(((c.a-.2)/rb) % 1-.5)*rb; ws = (c.s+1.75-np.where(c.a < 3.3, (c.a-.8)*.10, .25+(c.a-3.3)*.24))/(4.2-np.where(c.a < 3.3, 0, (c.a-3.3)*.44)); L = np.maximum(L, c.wing*step(w, w*.4, np.abs(r-.03)))
        for q, t in ((.16, 1), (.42, 1), (.70, .8)): L = np.maximum(L, c.wing*step(.007, .003, np.abs(ws-q))*t)
        hole = np.hypot(np.abs((ws*4.2/.62) % 1-.5)*.62, r-rb*.5); L = np.maximum(L, c.wing*(c.a > 1.5)*step(w, w*.4, np.abs(hole-.13))*.8)                                          # lightening holes
        tank = c.wing & (ws > .18) & (ws < .40) & (c.a > 1.4) & (c.a < 4.4); k = mix(k, C(.70,.17,.035), tank*(.55+.35*step(.2, .3, np.abs(((c.x+c.s)*3.2) % 1-.5))))
    if c.name == 'stealth':
        rb = .56; r = np.abs((c.a/rb) % 1-.5)*rb; L = np.maximum(L, c.wing*step(w, w*.4, np.abs(r-.03)))
        for q, t in ((.10, 1), (.30, 1), (.52, 1), (.74, .8)): L = np.maximum(L, c.wing*step(w, w*.4, np.abs(c.chord-q)*c.length)*t)
        hole = np.hypot(np.abs((c.chord*c.length/.66) % 1-.5)*.66, r-rb*.5); L = np.maximum(L, c.wing*(c.chord > .12)*(c.chord < .72)*step(w, w*.4, np.abs(hole-.14))*.8)
        tank = c.wing & (c.chord > .32) & (c.chord < .50) & (c.a > 2.5) & (c.a < 5.2); k = mix(k, C(.70,.17,.035), tank*(.55+.35*step(.2, .3, np.abs(((c.x+c.s)*3.2) % 1-.5))))
    fn = .30*u; L = np.maximum(L, c.fin*np.maximum(step(w, w*.4, np.abs((((c.z if c.name != 'wren' else c.z)+c.a*.3)/fn) % 1-.5)*fn), step(w, w*.4, np.abs(((c.s-c.z*.5)/(fn*1.6)) % 1-.5)*fn*1.6)*.7))
    # engines, drawn where they sit: casing, compressor stages, hot part in orange
    for (cx, cs, cz), r in {'rook': [((1.31, 2.4, .63), 2.3), ((-1.31, 2.4, .63), 2.3)], 'hornbill': [((1.02, .2, 1.0), 1.25), ((-1.02, .2, 1.0), 1.25)], 'wren': [((0, .95, .5), .62)], 'stealth': [((.79, 4.3, 0), 2.5), ((-.79, 4.3, 0), 2.5)]}[c.name]:
        near_ = np.abs(c.x-cx) < .56 if c.name == 'stealth' else np.hypot(c.x-cx, (c.z-cz)*(1 if c.name != 'wren' else .8)) < {'rook': .80, 'hornbill': .62, 'wren': .75}[c.name]; v = (c.s-cs)/r; on = near_ & (np.abs(v) < 1) & (c.z > {'wren': -.4, 'stealth': -9}.get(c.name, .15)) & c.body; blade = step(.30, .16, np.abs((v*(11 if c.name != 'wren' else 7)) % 1-.5))
        k = mix(k, np.where((v > .15)[..., None], C(.85,.20,.030), C(.045,.20,.34)), on*.9); k = mix(k, C(.90,.88,.76), on*blade*.55); L = np.where(on, step(.016/r*3, .006/r*3, np.abs(np.abs(v)-.985))*1., L)
    # a gold section line runs round the body, with cut marks
    mid = {'rook': [-2.45, 5.9], 'hornbill': [-1.3, 3.75], 'wren': [2.15], 'stealth': [-1.7, 1.55]}[c.name]; k = mix(k, ink, L*.88); cut = near(c.s, mid, .022*max(u, .7))*body; return mix(k, C(.95,.60,.08), cut*step(.42, .36, np.abs(((c.a+c.z)*3/u) % 1-.5)))

PAINTS = {'standard': standard, 'kintsugi': kintsugi, 'night': night, 'thermal': thermal, 'quilt': quilt, 'cutaway': cutaway}
STRENGTH = {'standard': 1, 'kintsugi': .45, 'night': .5, 'thermal': .55, 'quilt': .35, 'cutaway': .4}   # how much of the panel lines shows

def finish(c, k, ao, how, rub=None):
    """Panel lines, rivets, wear and the baked shadow, over any paint."""
    P = c.mod.PANELS; w = .013; L = near(c.s, P['s'], w)*c.body*(np.abs(c.ns) < .8); L = np.maximum(L, near(c.a, P['x'], w)*c.wing); L = np.maximum(L, near(c.z, P['z'], w)*c.body*(np.abs(c.nx) > .55)*(c.s > c.s0+.12*(c.s1-c.s0)))
    riv = near(c.s, [q+.07*d for q in P['s'] for d in (1, -1)], .009)*step(.25, .12, np.abs(((c.x+c.z)/.10) % 1-.5))*c.body
    k = k*(1-.62*how*L-.35*how*riv)[..., None]
    if rub is not None: k = details(c, k, how, rub)
    dirt = fbm(c.x*2.2, c.s*.8, c.z*2.2, 70); streak = fbm(c.x*9, c.s*.7, c.z*9, 74); k = k*(1+((dirt-.5)*.28+(streak-.5)*.20)*(.4+.6*how))[..., None]
    soot = np.clip(c.heat(), 0, 1)**2*(.30*how); k = k*(1-soot)[..., None]
    return k*(.42+.58*np.clip(ao, 0, 1)**.9)[..., None]
def details(c, k, how, rub):
    """What a flat skin needs to look built: hatches with their fasteners, vents, walkways, runs of dirt and worn edges."""
    w = .011*max(c.unit, .72); grain = noise(c.x*70, c.s*70, c.z*70, 90)
    for n, (view, s0, s1, v0, v1, kind, lo, hi) in enumerate(c.mod.HATCH):
        v = c.z if view == 'S' else c.a; r = .05*min(1, (v1-v0)/.3); qs, qv = np.abs(c.s-(s0+s1)/2)-(s1-s0)/2+r, np.abs(v-(v0+v1)/2)-(v1-v0)/2+r; d = np.hypot(np.maximum(qs, 0), np.maximum(qv, 0))+np.minimum(np.maximum(qs, qv), 0)-r
        on = faces(c, view, lo, hi) & (d < .05); inside = on*step(.003, -.003, d)
        if kind == 'pad': k = mix(k, C(.028,.028,.026)*(.8+.5*grain)[..., None], inside*min(1, how*1.1)*.9); continue
        if kind == 'vent':
            t = ((v-v0)/(4.2*w)) % 1; k = k*(1-inside*(.86*step(.30, .42, t)*step(1.0, .90, t))*max(how, .6))[..., None]; k = k*(1+.35*inside*step(.22, .12, t)*how)[..., None]
        else:
            k = k*(1+inside*(h3(n, 3, 1)-.5)*.26*how)[..., None]; along = np.where(qs > qv, v, c.s); e = np.abs((along/(8*w)) % 1-.5)*8*w
            k = k*(1-.55*how*on*step(w*.62, w*.30, np.hypot(e, d+3.0*w)))[..., None]
        k = k*(1-.74*how*on*step(w, w*.4, np.abs(d)))[..., None]; k = k*(1+.42*how*on*step(w, w*.3, np.abs(d+1.5*w)))[..., None]                                         # the gap, and light on its lip
        if view == 'S' and kind == 'hatch':  # oil and rain run down from the lower edge
            run = (v < v0) & (v > v0-.42*c.unit) & (c.s > s0+.03) & (c.s < s1-.03) & faces(c, view, lo, hi); k = k*(1-.42*how*run*step(.50, .72, noise(c.s*26/c.unit, np.zeros(c.s.shape), n*3.+0*c.s, 81))*np.clip(1-(v0-v)/(.42*c.unit), 0, 1))[..., None]
    fall = fbm(c.s*7/c.unit, c.x*2, c.z*.9/c.unit, 77); k = k*(1+(fall-.5)*.34*how*(np.abs(c.nx) > .4))[..., None]
    dust = step(.1, -.9, c.nz)*fbm(c.x*1.6, c.s*1.6, c.z*1.6, 83); k = mix(k, C(.22,.18,.12), dust*.30*how)
    chip = step(.030, .115, rub*(.25+1.7*fbm(c.x*9, c.s*9, c.z*9, 85))); lum = k.mean(-1, keepdims=True); k = mix(k, k*1.35+C(.10,.098,.088)*(.5+lum), chip*(.25+.55*how))
    return k
def pictures(mod, name, S, skins, N=2048):
    pos, nor, part, names = kit.posmap(S, N); ao = kit.shade(S, N); rub = kit.edges(S, N) if hasattr(mod, 'HATCH') else None; c = Craft(mod, name, pos, nor, part, names); out = {}
    print('texture used:', round(float((part >= 0).mean()), 2))
    for s in skins: out[s] = np.where((part >= 0)[..., None], finish(c, PAINTS[s](c), ao, STRENGTH[s], rub), .05).astype(np.float32)
    return out
