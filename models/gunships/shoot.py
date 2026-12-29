# Lights, floor and cameras for pictures of a gunship.
from form import *
def stage(floor, res=(960, 600), samples=24, hero=False):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type != 'CPU') for d in p.devices]; sc.cycles.device = 'GPU'
    except Exception as e: print('no GPU', e)
    sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.use_persistent_data = True
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; t = w.node_tree; b = t.nodes['Background']; g = t.nodes.new('ShaderNodeTexGradient'); r = t.nodes.new('ShaderNodeValToRGB'); c = t.nodes.new('ShaderNodeTexCoord'); m = t.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value = (0, math.pi/2, 0)
    t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs[0]); e = r.color_ramp.elements; e[0].position = 0; e[0].color = (.30,.42,.62,1); e[1].position = .5; e[1].color = (.62,.63,.62,1); q = r.color_ramp.elements.new(.56); q.color = (.20,.19,.18,1); b.inputs[1].default_value = .75
    def light(kind, at, look, power, size, color=(1,1,1)):
        l = bpy.data.lights.new(kind, 'SUN' if kind == 'sun' else 'AREA'); l.energy = power; l.color = color; o = bpy.data.objects.new(kind, l); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(look)-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        if kind == 'sun': l.angle = size
        else: l.size = size
    light('sun', (-9, 12, 14), (0,0,0), 3.6, .035, (1,.95,.86)); light('area', (14, 6, 9), (0,0,.5), 900, 8, (.75,.86,1)); light('area', (0, -16, 8), (0,0,1), 700, 8, (1,.90,.78))
    f = bpy.data.meshes.new('floor'); f.from_pydata([(-80,-80,floor),(80,-80,floor),(80,80,floor),(-80,80,floor)], [], [(0,1,2,3)]); o = bpy.data.objects.new('floor', f); bpy.context.collection.objects.link(o); m = bpy.data.materials.new('floor'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.20,.205,.205,1); b.inputs['Roughness'].default_value = .55; f.materials.append(m); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
# name: (direction to the camera (x right, s aft, z up), distance, lens, point looked at)
VIEWS = {'crew': ((-1,-.62,.42), .36, 50, (0,-.23,.06)), 'hero': ((-.70,-1,.16), 1.45, 50, (0,.02,.02)), 'photo': ((-.62,-1,.45), 1.5, 50, (0,0,.02)), 'rear': ((.75,1,.30), 1.45, 50, (0,0,.02)), 'side': ((1,0,.04), 1.62, 55, (0,.03,.02)), 'left': ((-1,0,.04), 1.62, 55, (0,.03,.02)), 'top': ((0,.001,1), 1.75, 55, (0,0,0)), 'front': ((.0,-1,.06), 1.2, 55, (0,0,.02)), 'close': ((-.80,-1,.30), .62, 50, (0,-.27,.02)), 'mid': ((-1,-.35,.22), .62, 50, (0,-.02,.03)), 'head': ((-.8,-.8,.62), .34, 55, (0,-.02,.17)), 'tail': ((-1,.55,.25), .52, 50, (0,.42,.05)), 'nose': ((-.55,-1,-.02), .42, 50, (0,-.36,-.03)), 'belly': ((-.6,-1,-.5), 1.3, 50, (0,0,0))}
def shoot(names, path, size, center=(0, 0, 0), turn=.35):
    sc = bpy.context.scene
    for n, o in bpy.data.objects.items():
        if n in ('rotor', 'rotor2', 'tail', 'prop') and 'home' not in o: o['home'] = 1; o.rotation_quaternion = o.rotation_quaternion @ Vector((0,0,1)).rotation_difference(Vector((0,0,1))) @ __import__('mathutils').Quaternion((0,0,1), turn if n != 'rotor2' else -turn)
    for n in names:
        d, far, lens, t = VIEWS[n]; d = Vector((d[0], -d[1], d[2])).normalized(); t = Vector((center[0]+t[0]*size, -(center[1]+t[1]*size), center[2]+t[2]*size)); c = bpy.data.cameras.new(n); c.lens = lens; o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o); o.location = t+d*far*size; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o
        sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90; sc.render.filepath = f'{path}-{n}.jpg'; bpy.ops.render.render(write_still=True)
