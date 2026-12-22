# Shared tools for the Rook, Hornbill and Wren. s = metres aft (three.js z), x = right, z = up.
# Blender gets (x, -s, z). Shapes are lofts of rings; every part belongs to a group (a moving joint or 'hull').
import bpy, bmesh, math, sys
import numpy as np

COL = {  # plain colours, linear
    'dark': (.018,.020,.023), 'black': (.004,.004,.005), 'metal': (.23,.225,.21), 'steel': (.10,.105,.11), 'tyre': (.012,.012,.012),
    'blade': (.022,.024,.026), 'tip': (.62,.40,.05), 'seat': (.055,.05,.04), 'suit': (.09,.11,.075), 'helmet': (.40,.41,.38), 'lens': (.02,.05,.07),
    'store': (.12,.135,.10), 'red': (1,.05,.03), 'green': (.04,1,.2), 'glass': (.05,.07,.075), 'skin': (.2,.2,.2)}
MATS = {}
def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COL[name], 1); b.inputs['Roughness'].default_value = {'glass': .05, 'lens': .1, 'metal': .4, 'steel': .45}.get(name, .7)
        b.inputs['Metallic'].default_value = {'glass': .5, 'metal': .7, 'steel': .6}.get(name, 0)
        if name == 'glass': b.inputs['Alpha'].default_value = .55
        MATS[name] = m
    return MATS[name]
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()

def pchip(xs, ys, x):
    xs, ys = np.array(xs, float), np.array(ys, float); h = np.diff(xs); d = np.diff(ys)/h; m = np.zeros(len(xs)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs)-1):
        if d[i-1]*d[i] > 0: a, b = 2*h[i]+h[i-1], h[i]+2*h[i-1]; m[i] = (a+b)/(a/d[i-1]+b/d[i])
    i = int(np.clip(np.searchsorted(xs, x)-1, 0, len(h)-1)); t = (x-xs[i])/h[i]
    return (2*t**3-3*t**2+1)*ys[i]+(t**3-2*t**2+t)*h[i]*m[i]+(3*t**2-2*t**3)*ys[i+1]+(t**3-t**2)*h[i]*m[i+1]
def table(rows, s): c = list(zip(*rows)); return [float(pchip(c[0], k, s)) for k in c[1:]]

def mesh(name, verts, faces, m='skin', group='hull', both=False, angle=35, mats=None, flip=False, closed=True):
    """mats: one material name per face. both: also build the left side. flip: turn the faces of an open sheet."""
    for side in ((1, -1) if both else (1,)):
        me = bpy.data.meshes.new(name); me.from_pydata([(side*x, -s, z) for x, s, z in verts], [], faces)
        names = list(dict.fromkeys(mats)) if mats else [m]
        for n in names: me.materials.append(mat(n))
        if mats: me.polygons.foreach_set('material_index', [names.index(q) for q in mats])
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
        if closed: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        elif (side < 0) == flip: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free(); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        o['group'] = group+('' if group in ('hull', 'rotor', 'tail') else '_R' if side > 0 else '_L')

def rings(rs, closed=True, caps=(True, True)):
    n = len(rs[0]); v = [tuple(map(float, p)) for r in rs for p in r]; f = []
    for i in range(len(rs)-1):
        for j in range(n if closed else n-1): k = (j+1) % n; f.append((i*n+j, i*n+k, (i+1)*n+k, (i+1)*n+j))
    if caps[0]: f.append(tuple(range(n)))
    if caps[1]: f.append(tuple((len(rs)-1)*n+j for j in range(n)))
    return v, f
def oval(w, t, b, zc=0, n=2.2, seg=40, x=0, nb=None):
    """A ring: half width, height above and below zc, squareness (2 = round). Starts at +x and goes over the top."""
    out = []
    for i in range(seg):
        a = 2*math.pi*i/seg; c, q = math.cos(a), math.sin(a); e = n if q >= 0 else (nb or n)
        out.append((x+w*math.copysign(abs(c)**(2/e), c), zc+(t if q >= 0 else b)*math.copysign(abs(q)**(2/e), q)))
    return out
def tube(name, rows, ss=None, seg=40, x=0, pane=None, caps=(True, True), nb=None, **k):
    """rows: s, half width, up, down, centre z, squareness. pane(i, j) names the material of one grid cell."""
    ss = ss if ss is not None else np.linspace(rows[0][0], rows[-1][0], 4*len(rows))
    R = [[(px, s, pz) for px, pz in oval(*table(rows, s), seg, x, nb)] for s in ss]
    v, f = rings(R, caps=caps); m = None
    if pane: m = [pane(i, j) for i in range(len(R)-1) for j in range(seg)]+['skin']*(caps[0]+caps[1])
    mesh(name, v, f, mats=m, **k); return R
def poly(pts, r=.05, n=3):
    """Round the corners of a closed outline of (a, b) points."""
    P = [np.array(p, float) for p in pts]; out = []
    for i in range(len(P)):
        a, b, c = P[i-1], P[i], P[(i+1) % len(P)]; la, lc = np.linalg.norm(a-b), np.linalg.norm(c-b); q = min(r, .45*la, .45*lc)
        u, w = (a-b)/max(la, 1e-9)*q, (c-b)/max(lc, 1e-9)*q
        for t in np.linspace(0, 1, n+1): out.append(tuple((1-t)**2*(b+u)+2*t*(1-t)*b+t*t*(b+w)))
    return out
def slab(name, rows, r=.05, **k):
    """rows: (s, [(x, z), ...]) outlines with the same number of corners."""
    v, f = rings([[(x, s, z) for x, z in poly(p, r)] for s, p in rows]); mesh(name, v, f, **k)
def block(name, s0, s1, x0, x1, z0, z1, r=.03, **k):
    e = min(r, abs(s1-s0)*.3); q = lambda d: [(x0+d, z0+d), (x1-d, z0+d), (x1-d, z1-d), (x0+d, z1-d)]
    slab(name, [(s0, q(e*.7)), (s0+e, q(0)), (s1-e, q(0)), (s1, q(e*.7))], r, **k)
def frame(a, b):
    d = np.array(b, float)-np.array(a, float); d /= np.linalg.norm(d); u = np.cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); return d, u, np.cross(d, u)
def lathe(name, a, b, prof, seg=20, caps=(True, True), mats=None, **k):
    """Turned shape from a to b. prof: (metres from a, radius). mats: one name per section."""
    d, u, w = frame(a, b); a = np.array(a, float); A = np.arange(seg)*2*math.pi/seg
    v, f = rings([[a+d*t+(u*math.cos(q)+w*math.sin(q))*r for q in A] for t, r in prof], caps=caps)
    m = [n for n in mats for _ in range(seg)]+[mats[0]]*caps[0]+[mats[-1]]*caps[1] if mats else None
    mesh(name, v, f, mats=m, **k)
def rod(name, a, b, r, r2=None, seg=12, **k):
    L = float(np.linalg.norm(np.array(b, float)-np.array(a, float))); lathe(name, a, b, [(0, r), (L, r2 or r)], seg, **k)
def ball(name, c, d, m, seg=18, **k):
    v, f = rings([[(c[0]+d[0]*math.sin(p)*math.cos(q), c[1]+d[1]*math.cos(p), c[2]+d[2]*math.sin(p)*math.sin(q)) for q in np.arange(seg)*2*math.pi/seg] for p in np.linspace(.12, math.pi-.12, 11)]); mesh(name, v, f, m, **k)

T = [0, .012, .04, .10, .20, .32, .45, .58, .70, .82, .92, 1.]; H = [.02, .16, .34, .60, .86, .985, .99, .90, .72, .46, .22, .035]
def foil(name, secs, place=lambda x, s, z: (x, s, z), group='hull', joint=None, gap=.02, m='skin', both=True):
    """Wing piece. secs: (span, leading edge, trailing edge, z, thickness ratio, hinge line or None). With a joint
    the part behind the hinge moves. Its pivot and axis are written on the part for the game."""
    def ring(q, a, b):
        x, le, te, z, th, _ = q; c = te-le; ta, tb = (a-le)/c, (b-le)/c; base = np.array(T); ts = base*(tb-ta)+ta if ta == 0 else np.linspace(ta, tb, len(T)); h = [float(np.interp(t, T, H))*th*c/2 for t in ts]
        return [place(x, le+t*c, z+q) for t, q in zip(ts, h)]+[place(x, le+t*c, z-q*.8) for t, q in list(zip(ts, h))[::-1]]
    hinged = joint and secs[0][5] is not None
    if not hinged: v, f = rings([ring(q, q[1], q[2]) for q in secs]); return mesh(name, v, f, m, group, both)
    v, f = rings([ring(q, q[1], q[5]) for q in secs]); mesh(name, v, f, m, group, both)
    a, b = secs[0], secs[-1]; e = gap/(b[0]-a[0]); cut = lambda t: tuple(p+(q-p)*t for p, q in zip(a, b)); A, B = cut(e), cut(1-e)
    v, f = rings([ring(q, q[5]+gap, q[2]) for q in [A, *secs[1:-1], B]]); mesh(name+'_panel', v, f, m, joint, both)
    HINGES[joint] = (place(a[0], a[5], a[3]), place(b[0], b[5], b[3]))
HINGES = {}

def crew(c, lean=0, group='hull'):
    """A pilot: c is the helmet centre."""
    x, s, z = c
    ball('helmet', (x, s, z), (.135,.155,.145), 'helmet'); ball('visor', (x, s-.05, z+.005), (.122,.125,.085), 'black'); ball('torso', (x, s+.03, z-.36), (.22,.15,.27), 'suit')
    for q in (-1, 1): ball('arm', (x+q*.23, s-.12, z-.38), (.07,.21,.08), 'suit')
    block('seat', s+.12, s+.27, x-.23, x+.23, z-.72, z+.10, .04, m='seat')

# ---- finishing: unwrap, position map, baked shading, export
def finish():
    """Join every group into one object. Returns {group: object}."""
    G = {}
    for o in [o for o in bpy.data.objects if o.type == 'MESH']: G.setdefault(o['group'], []).append(o)
    out = {}
    for g, os_ in G.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
        if len(os_) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = g; out[g] = o
    return out
def unwrap(G):
    bpy.ops.object.select_all(action='DESELECT'); S = [o for o in G.values() if 'skin' in [m.name for m in o.data.materials]]
    for o in S:
        if not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
        o.select_set(True)
    bpy.context.view_layer.objects.active = S[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    for o in S:
        k = [m.name for m in o.data.materials].index('skin'); bm = bmesh.from_edit_mesh(o.data)
        for f in bm.faces: f.select_set(f.material_index == k)
        bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.002, area_weight=.3, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); return S
def posmap(S, N):
    """For every pixel: position (x, s, z), normal and which group it belongs to."""
    pos = np.zeros((N, N, 3), np.float32); nor = np.zeros((N, N, 3), np.float32); part = np.full((N, N), -1, np.int16); names = []
    for o in S:
        me = o.data; k = [m.name for m in me.materials].index('skin'); names.append(o.name); me.calc_loop_triangles(); uv = np.zeros(len(me.loops)*2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)*N
        co = np.array([v.co for v in me.vertices]); co = np.c_[co[:, 0], -co[:, 1], co[:, 2]]; cn = np.array([c.vector for c in me.corner_normals]); cn = np.c_[cn[:, 0], -cn[:, 1], cn[:, 2]]
        for t in me.loop_triangles:
            if t.material_index != k: continue
            L = list(t.loops); a, b, c = uv[L]; lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)-1), 0).astype(int); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)+1), N).astype(int)
            if (hi <= lo).any(): continue
            d = (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
            if abs(d) < 1e-9: continue
            Y, X = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; X, Y = X+.5, Y+.5
            v = ((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w = ((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; q = (v >= -.001) & (w >= -.001) & (v+w <= 1.001)
            if not q.any(): continue
            B = np.stack([1-v-w, v, w], -1)[q]; sl = np.s_[lo[1]:hi[1], lo[0]:hi[0]]; V = co[list(t.vertices)]
            pos[sl][q] = B@V; nor[sl][q] = B@cn[L]; part[sl][q] = len(names)-1
    for _ in range(6):  # grow the edges so no seam shows
        for ax, st in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(part, st, ax); e = (part < 0) & (r >= 0); part[e] = r[e]; pos[e] = np.roll(pos, st, ax)[e]; nor[e] = np.roll(nor, st, ax)[e]
    return pos, nor, part, names
def shade(S, N, samples=48):
    """Soft contact shadows, baked once and shared by all paints. Rotors are left out: they move."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; im = bpy.data.images.new('ao', N, N, float_buffer=True); w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 1.6
    m = mat('skin'); n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; tmp = []
    for o in S:
        for q in o.data.materials:
            if q.name != 'skin' and q.name not in tmp:
                tmp.append(q.name); e = q.node_tree.nodes.new('ShaderNodeTexImage'); e.image = bpy.data.images.new('junk', 8, 8); q.node_tree.nodes.active = e
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = o.name in ('rotor', 'tail')
    glass = [o for o in bpy.data.objects if o.name == 'pane']
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in S]; bpy.context.view_layer.objects.active = S[0]
    bpy.ops.object.bake(type='AO', margin=8, use_clear=True); a = np.zeros(N*N*4, np.float32); im.pixels.foreach_get(a)
    for o in bpy.data.objects: o.hide_render = False
    m.node_tree.nodes.remove(n); return a.reshape(N, N, 4)[..., 0]
def image(name, rgb):
    h, w = rgb.shape[:2]; a = np.ones((h, w, 4), np.float32); c = np.clip(rgb, 0, 1); a[..., :3] = np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)
    im = bpy.data.images.new(name, w, h, alpha=False); im.pixels.foreach_set(a.ravel()); im.update(); return im  # row 0 is the bottom, as in the UVs
def export(G, pivots, path):
    import mathutils
    for g, o in G.items():
        base, side = (g[:-2], -1 if g.endswith('_L') else 1) if g[-2:] in ('_R', '_L') else (g, 1)
        if base in HINGES:
            a, b = [np.array(p, float)*(side, 1, 1) for p in HINGES[base]]; d = mathutils.Vector((a[0], -a[1], a[2])); ax = (b-a)/np.linalg.norm(b-a); o['axis'] = [float(ax[0]), float(ax[2]), float(ax[1])]
        elif base in pivots: x, s, z = pivots[base]; d = mathutils.Vector((x, -s, z))
        else: continue
        o.data.transform(mathutils.Matrix.Translation(-d)); o.location = d
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in G.values()]
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_extras=True, export_image_format='NONE', export_yup=True)

def stage(res=(1100, 690), samples=24):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = res
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.42,.50,.60,1); b.inputs[1].default_value = .8
    l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 4; l.data.angle = .02; l.rotation_euler = (math.radians(42), math.radians(-28), 0); bpy.context.collection.objects.link(l); sc.view_settings.view_transform = 'AgX'
VIEWS = {'photo': (-.62,-1,.52), 'chase': (0,1,.33), 'top': (0,.001,1), 'side': (1,0,.05), 'rear': (-.6,1,.35), 'low': (-.7,-1,-.5), 'front': (.05,-1,.12), 'close': (-.75,-1,.3)}
def shoot(names, path, size, target=(0, 0, 0)):
    import mathutils; sc = bpy.context.scene
    for n in names:
        d = mathutils.Vector((VIEWS[n][0], -VIEWS[n][1], VIEWS[n][2])).normalized(); far = size*(1.05 if n == 'close' else 1.75); t = mathutils.Vector((target[0], -target[1], target[2])) if n != 'close' else mathutils.Vector((0, size*.22, .2))
        c = bpy.data.cameras.new(n); c.lens = 45; o = bpy.data.objects.new(n, c); bpy.context.collection.objects.link(o); o.location = t+d*far; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'{path}-{n}.png'; bpy.ops.render.render(write_still=True)
