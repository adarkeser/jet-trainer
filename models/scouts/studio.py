# Light, sky and cameras for the pictures.
import bpy, math, mathutils
import numpy as np
from paint import gpu, rgb
V = mathutils.Vector
def plain(name, color, rough, metal=0., **k):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    return m
def panel(at, to, size, power, color=(1,1,1), shine=True):
    """A soft lamp: bright in the middle and fading out, so its reflection has no hard edge. power: brightness."""
    if 'fade' not in bpy.data.images:
        n = 128; u = np.linspace(-1, 1, n); f = lambda t: np.clip(1-np.abs(t)**2.2, 0, 1)**1.6; a = np.ones((n, n, 4), np.float32); a[..., :3] = (f(u)[:, None]*f(u)[None])[..., None]; im = bpy.data.images.new('fade', n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.ravel()); im.update()
    a, b = size[0]/2, size[1]/2; me = bpy.data.meshes.new('panel'); me.from_pydata([(-a,-b,0),(a,-b,0),(a,b,0),(-a,b,0)], [], [(0,1,2,3)]); me.uv_layers.new().data.foreach_set('uv', [0,0,1,0,1,1,0,1]); m = bpy.data.materials.new('panel'); m.use_nodes = True; nt = m.node_tree; e, t, s, mix, geo = [nt.nodes.new('ShaderNode'+k) for k in ('Emission', 'TexImage', 'BsdfTransparent', 'MixShader', 'NewGeometry')]
    t.image = bpy.data.images['fade']; e.inputs[0].default_value = (*color, 1); mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = power; nt.links.new(t.outputs[0], mul.inputs[0]); nt.links.new(mul.outputs[0], e.inputs[1]); add = nt.nodes.new('ShaderNodeAddShader'); nt.links.new(e.outputs[0], add.inputs[0]); nt.links.new(s.outputs[0], add.inputs[1]); nt.links.new(add.outputs[0], nt.nodes['Material Output'].inputs[0]); me.materials.append(m)
    o = bpy.data.objects.new('panel', me); o.location = at; o.rotation_euler = (V(to)-o.location).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.visible_glossy = shine; o.visible_shadow = False; bpy.context.collection.objects.link(o)
def scene(res, samples, kind='studio', floor=-1.6, tone=(.105,.115,.130), sun=(24, 215)):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; gpu(sc); sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 10; sc.cycles.transparent_max_bounces = 24; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
    if kind == 'studio':
        bg.inputs[0].default_value = (*tone, 1); bg.inputs[1].default_value = 1.
        for i in range(4): panel((0, 8-i*5.4, 8.5), (0, 5-i*4, 0), (15, 3.0), 10.5, (1, .97, .93))
        panel((-13, -1, 4.6), (0, 0, 0), (17, 6.0), 6.2, (.66, .80, 1), False); panel((12, 7, 4.0), (0, 0, 0), (14, 5.5), 6.0, (1, .83, .66)); panel((-4, 15, 3.0), (0, 0, 0), (16, 6), 3.2, (1, 1, 1)); panel((5, -15, 4), (0, 0, 0), (14, 5), 2.6, (.9, .95, 1))
        me = bpy.data.meshes.new('floor'); n = 96; prof = [(0,0),(16,0),(30,0),(34,.5),(38,2.2),(41,5.5),(43,11),(44,40)]   # a floor that curves up into a wall
        me.from_pydata([(r*math.cos(2*math.pi*j/n), r*math.sin(2*math.pi*j/n), floor+h) for r, h in prof for j in range(n)], [], [(i*n+j, i*n+(j+1) % n, (i+1)*n+(j+1) % n, (i+1)*n+j) for i in range(len(prof)-1) for j in range(n)]); me.shade_smooth(); me.materials.append(plain('floor', tuple(c*.9 for c in tone), .30)); bpy.context.collection.objects.link(bpy.data.objects.new('floor', me))
    else:
        nt = w.node_tree; sky = nt.nodes.new('ShaderNodeTexSky')
        sky.sun_elevation = math.radians(sun[0]); sky.sun_rotation = math.radians(sun[1]); sky.sun_size = math.radians(1.2); sky.altitude = 600; nt.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .13
VIEWS = {'hero': ((-8.4, -9.6, 2.6), (.1, .7, .15), 58), 'side': ((26, .9, .5), (0, .9, .25), 82), 'left': ((-26, .9, .5), (0, .9, .25), 82), 'front': ((1.4, -17, .9), (0, 0, .3), 70), 'rear': ((8.6, 12.2, 4.0), (0, 1.3, .25), 58), 'top': ((0, .9, 27), (0, .91, 0), 72), 'low': ((-6.8, -8.8, -1.0), (0, .6, .4), 52), 'nose': ((-3.6, -5.6, 1.1), (0, -.7, .2), 58), 'head': ((-3.0, -3.6, 3.3), (0, -.1, 1.25), 70), 'tail': ((4.4, 8.6, 1.9), (0, 4.1, .5), 60), 'chase': ((0, 9.4, 3.5), (0, 0, .6), 28), 'belly': ((-6, -7, -7.5), (0, .8, 0), 58), 'cabin': ((-2.3, -3.4, 1.0), (0, -.9, .25), 62)}
def shoot(names, path, views={}):
    sc = bpy.context.scene
    for n in names:
        p, t, lens = views.get(n) or VIEWS[n]; p, t = V((p[0], -p[1], p[2])), V((t[0], -t[1], t[2])); c = bpy.data.cameras.new(n); c.lens = lens; c.clip_end = 20000; o = bpy.data.objects.new(n, c); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (t-p).to_track_quat('-Z', 'Y').to_euler()
        f = bpy.data.objects.get('floor')
        if f: f.hide_render = n in ('belly',) or p.z < f.data.vertices[0].co.z
        sc.camera = o; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90; sc.render.filepath = f'{path}-{n}.jpg'; bpy.ops.render.render(write_still=True)

# ---- outdoors
def fly(groups, pitch=-7, roll=6, turn=26):
    """Hangs the scout in the air: nose down, leaning a little, blades turning."""
    import bits
    root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root); hubs = {}
    for o in [o for o in bpy.data.objects if 'group' in o]:
        g = o['group']; w = o.matrix_world.copy()
        if g in bits.AXIS:
            if g not in hubs:
                e = bpy.data.objects.new('hub_'+g, None); bpy.context.collection.objects.link(e); e.location = V(bits.B(bits.PIVOT[g])); e.parent = root; e.rotation_mode = 'AXIS_ANGLE'; ax = V(bits.B(bits.AXIS[g])); side = -1 if g == 'rotor2' else 1; k = 2.2 if g == 'tail' else 1
                for f, a in ((0, -1), (2, 1)): e.rotation_axis_angle = (math.radians(turn*k*side*a), *ax); e.keyframe_insert('rotation_axis_angle', frame=f)
                act = e.animation_data.action
                try: curves = act.fcurves
                except AttributeError: curves = act.layers[0].strips[0].channelbags[0].fcurves
                for c in curves:
                    for p in c.keyframe_points: p.interpolation = 'LINEAR'
                hubs[g] = e
            o.parent = hubs[g]; o.matrix_parent_inverse = V(bits.B(bits.PIVOT[g])) and mathutils.Matrix.Translation(-V(bits.B(bits.PIVOT[g]))); o.matrix_basis = w
        else: o.parent = root; o.matrix_basis = w
    root.rotation_euler = (math.radians(-pitch*-1), math.radians(roll), 0); sc = bpy.context.scene; sc.frame_set(1); sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = 1.0
def land(kind='hills', low=(.05,.07,.03), high=(.16,.14,.09), haze=(.62,.70,.80), far=2200., drop=70., rough=34., seed=3):
    """Ground far below, fading into haze. kind: hills or sea."""
    from paint import fbm
    n = 420; u = np.linspace(-1, 1, n); u = np.sign(u)*np.abs(u)**1.7*5200; X, Y = np.meshgrid(u, u, indexing='ij'); P = np.stack([X.ravel(), Y.ravel(), np.full(n*n, seed*31.)], 1).astype(np.float32); H = np.zeros(n*n)
    if kind == 'hills': r = fbm(P, 900., seed, 6); ridge = 1-np.abs(2*fbm(P, 1500., seed+9, 5)-1); H = (r-.5)*rough*5+np.clip(ridge-.55, 0, 1)*rough*16*np.clip(np.hypot(X, Y).ravel()/2200, 0, 1.3)
    me = bpy.data.meshes.new('land'); I = np.arange(n*n).reshape(n, n); F = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); me.from_pydata(np.c_[P[:, :2], H-drop].tolist(), [], F.tolist()); me.shade_smooth(); m = bpy.data.materials.new('land'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; add = lambda k: nt.nodes.new('ShaderNode'+k); L = nt.links.new
    geo, noi, ramp, cam, e, mx, div, bump, n2 = add('NewGeometry'), add('TexNoise'), add('ValToRGB'), add('CameraData'), add('Emission'), add('MixShader'), add('Math'), add('Bump'), add('TexNoise'); L(geo.outputs['Position'], noi.inputs['Vector']); L(geo.outputs['Position'], n2.inputs['Vector'])
    noi.inputs['Scale'].default_value = .012 if kind == 'hills' else .004; noi.inputs['Detail'].default_value = 9; n2.inputs['Scale'].default_value = .16 if kind == 'hills' else .11; n2.inputs['Detail'].default_value = 7; L(noi.outputs[0], ramp.inputs[0]); ramp.color_ramp.elements[0].position = .40; ramp.color_ramp.elements[1].position = .62; ramp.color_ramp.elements[0].color = (*low, 1); ramp.color_ramp.elements[1].color = (*high, 1); L(ramp.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .9 if kind == 'hills' else .16; L(n2.outputs[0], bump.inputs['Height']); bump.inputs['Distance'].default_value = 5. if kind == 'hills' else .9; bump.inputs['Strength'].default_value = 1. if kind == 'hills' else .55; L(bump.outputs[0], b.inputs['Normal'])
    div.operation = 'DIVIDE'; L(cam.outputs['View Distance'], div.inputs[0]); div.inputs[1].default_value = far; ex, inv = add('Math'), add('Math'); ex.operation = 'EXPONENT'; neg = add('Math'); neg.operation = 'MULTIPLY'; neg.inputs[1].default_value = -1; L(div.outputs[0], neg.inputs[0]); L(neg.outputs[0], ex.inputs[0]); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; L(ex.outputs[0], inv.inputs[1]); L(inv.outputs[0], mx.inputs[0]); L(b.outputs[0], mx.inputs[1]); e.inputs[0].default_value = (*haze, 1); L(e.outputs[0], mx.inputs[2]); L(mx.outputs[0], nt.nodes['Material Output'].inputs[0]); me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new('land', me))
VIEWS['flight'] = ((-7.6, -9.8, .9), (.1, .5, .15), 50)
