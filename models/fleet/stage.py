# Sky, light and cameras for the pictures. The sun is low and the jets fly over a layer of cloud.
import bpy, math, os, mathutils
import numpy as np
from shape import mat, MATS
VIEW = {'hero': ((-15.5, 20.5, 7.4), 58), 'rear': ((13, -20, 8.5), 58), 'low': ((-13, 13, -7.5), 55), 'belly': ((11, 13, -19), 55), 'front': ((5, 27, 3.4), 65), 'side': ((-32, 3, 4), 70), 'nose': ((-9, 17, 4.2), 90), 'top': ((0, 0, 60), 0)}
def clouds(top, thick, seed):
    """A slab of air with cotton in it."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, top-thick/2)); o = bpy.context.object; o.scale = (3600, 3600, thick); o.name = 'clouds'; m = bpy.data.materials.new('clouds'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; L = t.links.new
    out, vol, geo, noise, big, ramp = N('ShaderNodeOutputMaterial'), N('ShaderNodeVolumePrincipled'), N('ShaderNodeNewGeometry'), N('ShaderNodeTexNoise'), N('ShaderNodeTexNoise'), N('ShaderNodeSeparateXYZ'); vol.inputs['Color'].default_value = (.97, .97, .98, 1); vol.inputs['Anisotropy'].default_value = .35
    off = N('ShaderNodeVectorMath'); off.inputs[1].default_value = (seed*131., seed*57., 0); L(geo.outputs['Position'], off.inputs[0]); L(off.outputs[0], noise.inputs['Vector']); L(off.outputs[0], big.inputs['Vector']); noise.inputs['Scale'].default_value = .030; noise.inputs['Detail'].default_value = 6; noise.inputs['Roughness'].default_value = .56; big.inputs['Scale'].default_value = .0065; big.inputs['Detail'].default_value = 2
    L(geo.outputs['Position'], ramp.inputs[0]); h = N('ShaderNodeMapRange'); L(ramp.outputs['Z'], h.inputs[0]); h.inputs[1].default_value, h.inputs[2].default_value, h.inputs[3].default_value, h.inputs[4].default_value = top-thick, top, .30, -.42
    def add(a, b, op='ADD'):
        q = N('ShaderNodeMath'); q.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)): q.inputs[i].default_value = v
            else: L(v, q.inputs[i])
        return q.outputs[0]
    d = add(add(add(noise.outputs[0], add(big.outputs[0], .55, 'MULTIPLY')), h.outputs[0]), -.80); c = N('ShaderNodeClamp'); L(add(d, 1.6, 'MULTIPLY'), c.inputs[0]); L(c.outputs[0], vol.inputs['Density']); L(vol.outputs[0], out.inputs['Volume']); o.data.materials.append(m); return o
def shoot(name, views, J, out, draft=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    y = sc.cycles; y.device = 'GPU'; y.samples = 32 if draft else 56; y.use_denoising = True; y.max_bounces = 8; y.volume_bounces = 2; y.volume_max_steps = 256; sc.render.resolution_x, sc.render.resolution_y = (1000, 562) if draft else (1920, 1080); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    P = np.array([o.matrix_world @ v.co for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices][::7]); hot = ('fire', 'ember')
    look = {'sun': 105, 'height': 10, 'exposure': 0, 'seed': 1, **J.get('sky', {})}; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; sky = t.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_elevation = math.radians(look['height']); sky.sun_size = math.radians(1.5); sky.altitude = 6000; sky.sun_disc = False
    mute = t.nodes.new('ShaderNodeHueSaturation'); mute.inputs['Saturation'].default_value = .60; t.links.new(sky.outputs[0], mute.inputs['Color']); t.links.new(mute.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .32
    l = bpy.data.lights.new('sun', 'SUN'); h = min(1, max(0, (look['height']-2)/18)); l.energy = 5.2+1.2*h; l.angle = math.radians(1.2); l.color = (1, .56+.36*h, .28+.55*h); s = bpy.data.objects.new('sun', l); bpy.context.collection.objects.link(s)
    def sun(a):   # a: compass angle in Blender's x, y
        e = math.radians(look['height']+8); s.rotation_euler = mathutils.Vector((math.sin(a)*math.cos(e), math.cos(a)*math.cos(e), math.sin(e))).to_track_quat('Z', 'Y').to_euler(); sky.sun_rotation = a
    sc.view_settings.exposure = look['exposure']; deck = clouds(-26, 26, look['seed']) if any(v != 'top' for v in views) else None
    for v in views:
        at, lens = J.get('views', {}).get(v) or VIEW[v]; c = bpy.data.cameras.new(v); c.clip_end = 5000; o = bpy.data.objects.new(v, c); bpy.context.collection.objects.link(o); aim = mathutils.Vector((0, 0, 0)); D = mathutils.Vector(at).normalized(); sc.camera = o; full = v == 'top'
        if deck: deck.hide_render = full
        sun(math.atan2(D.x, D.y)+math.radians(-look['sun'] if v in ('hero', 'low', 'front', 'nose') else look['sun']))
        if full:   # a plan view, every jet at the same scale
            c.type = 'ORTHO'; c.ortho_scale = 26; o.location = (0, 0, 60); o.rotation_euler = (0, 0, 0); sc.render.film_transparent = True; r = sc.render.resolution_x, sc.render.resolution_y; sc.render.resolution_x = sc.render.resolution_y = 700 if draft else 1600; gray = t.nodes.new('ShaderNodeRGB'); gray.outputs[0].default_value = (.62, .66, .72, 1); t.links.new(gray.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .9; keep = (l.energy, s.rotation_euler.copy(), l.color[:]); s.rotation_euler = (math.radians(-38), math.radians(-34), 0); l.energy = 4.5; l.color = (1, .97, .93)
        else:
            c.lens = lens; o.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler(); R = np.array(o.rotation_euler.to_matrix()); Q = P @ R; k = 36/lens/2*.90; asp = 1350/2400   # step back until the whole jet fits, then center it
            z = Q[:, 2]; fx, fy = k, k*asp*.86; X0, X1 = max((Q[:, 0]+z*fx)), max((-Q[:, 0]+z*fx)); Y0, Y1 = max((Q[:, 1]+z*fy)), max((-Q[:, 1]+z*fy)); dist = max((X0+X1)/2/fx, (Y0+Y1)/2/fy); loc = np.array([(X0-X1)/2, (Y0-Y1)/2, dist]); o.location = mathutils.Vector(R @ loc)
        sc.render.filepath = os.path.join(out, f'{name}-{v}.png'); bpy.ops.render.render(write_still=True)
        if full: sc.render.film_transparent = False; sc.render.resolution_x, sc.render.resolution_y = r; l.energy, s.rotation_euler, l.color = keep; t.links.new(mute.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .32
