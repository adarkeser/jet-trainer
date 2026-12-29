# Light, floor and cameras for the pictures.
import bpy, math, os, mathutils
import numpy as np
V3 = mathutils.Vector
VIEWS = {'cheek': ((-3.2,-6.6,.5), (-.75,-3.3,-.05), 60),   # camera place, what it looks at, lens
    'hero': ((-11.5,-17.5,4.6), (.2,-.7,.1), 50), 'high': ((-13,-15,13), (0,-.3,0), 50), 'top': ((0,0,56), (0,0,0), 60), 'rear': ((12.5,18.5,6.6), (0,.4,.2), 50), 'side': ((-34,0,1.8), (0,-.2,.35), 62), 'front': ((-2.2,-26,1.5), (0,0,.15), 55), 'low': ((-10.5,-16,-5.0), (0,-.4,0), 47), 'belly': ((-9,-13,-15), (0,0,0), 50),
    'nose': ((-5.2,-13.2,2.4), (0,-5.0,.25), 52), 'tail': ((6.5,14.6,3.6), (0,5.0,.5), 50), 'wing': ((-9.5,-6.5,3.0), (-3.4,.6,-.2), 50), 'chase': ((0,20,5.5), (0,-2,.8), 34), 'cockpit': ((-3.4,-8.6,3.0), (0,-4.6,.8), 62), 'under': ((-7.5,-8.5,-3.6), (-1.8,0,-.4), 50)}
def shoot(name, views, out, quick=False, floor=-2.7, extra=None, sky=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'; sc.cycles.samples = 24 if quick else 56; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.render.resolution_x, sc.render.resolution_y = (1200, 700) if quick else (1600, 934); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; T = w.node_tree; bg = T.nodes['Background']
    if sky: # high above the clouds, low sun
        s = T.nodes.new('ShaderNodeTexSky'); s.sun_elevation = math.radians(24); s.sun_rotation = math.radians(200); s.altitude = 3000; s.sun_size = math.radians(1.5); T.links.new(s.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .16
    else:
        bg.inputs[0].default_value = (.10, .115, .135, 1); bg.inputs[1].default_value = .85
        def lamp(at, to, sx, sy, e, c): l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = sx, sy; l.energy = e; l.color = c; o = bpy.data.objects.new('l', l); x, s, z = at; o.location = (x, -s, z); o.rotation_euler = (V3((to[0], -to[1], to[2]))-o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        lamp((-9, -8, 13), (0, 0, 0), 9, 16, 4200, (1, .955, .89)); lamp((13, 3, 6), (0, 0, 0), 3, 18, 1900, (.62, .78, 1)); lamp((-3, 17, 6), (0, 4, 0), 12, 3, 1700, (1, .80, .58)); lamp((0, -20, 3), (0, -4, 0), 10, 2, 700, (.85, .92, 1))
        me = bpy.data.meshes.new('floor'); q = 1800; me.from_pydata([(-q, -q, floor), (q, -q, floor), (q, q, floor), (-q, q, floor)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.055, .060, .068, 1); b.inputs['Roughness'].default_value = .42; me.materials.append(m); fl = bpy.data.objects.new('floor', me); bpy.context.collection.objects.link(fl)
    A = {**VIEWS, **(extra or {})}
    for v in views:
        P, t, lens = A[v]; c = bpy.data.cameras.new(v); c.lens = lens; c.clip_end = 2000; o = bpy.data.objects.new(v, c); bpy.context.collection.objects.link(o); o.location = (P[0], -P[1], P[2]); o.rotation_euler = (V3((t[0], -t[1], t[2]))-o.location).to_track_quat('-Z', 'Y').to_euler()
        if v == 'top': o.rotation_euler = (0, 0, math.radians(90))
        if not sky: fl.hide_render = P[2] < floor+.4
        sc.camera = o; sc.render.filepath = os.path.join(out, f'{name}-{v}.png'); bpy.ops.render.render(write_still=True)
