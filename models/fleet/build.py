# Builds the fleet. Run here: blender -b --python build.py -- shrike             (one .glb per jet, made for the web page)
#                             blender -b --python build.py -- shrike look top    (pictures in renders/ instead; add draft for quick ones)
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import bpy, importlib, time
args = sys.argv[sys.argv.index('--')+1:]; name, views = args[0], args[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
import shape, paint, parts, stage
draft = 'draft' in views; clay = 'clay' in views; views = [v for v in views if v not in ('draft', 'clay')]; out = os.environ.get('FLEET_OUT', os.path.join(here, 'renders'))
shape.CELL = .10 if draft or clay else .065 if views else .14
t = time.time(); jet = importlib.import_module('jets.'+name); parts.common(); J = jet.jet()
book = paint.Book(J['slabs'], 2048 if draft or clay else 4096)
skin = bpy.data.materials.new('skin'); skin.use_nodes = True; T = skin.node_tree; B = T.nodes['Principled BSDF']
if clay: B.inputs['Base Color'].default_value = (.35, .36, .38, 1); B.inputs['Roughness'].default_value = .38; B.inputs['Metallic'].default_value = .4
else:
    J['draw'](book); C, F, N = book.images(J['skin'], J.get('depth', 1.)*(1 if book.size < 5000 else 1.4))
    if not views: F.scale(book.size//2, book.size//2); F.pack()   # half the size is plenty for roughness
    def tex(im): n = T.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    T.links.new(tex(C).outputs[0], B.inputs['Base Color']); s = T.nodes.new('ShaderNodeSeparateColor'); T.links.new(tex(F).outputs[0], s.inputs[0]); T.links.new(s.outputs[1], B.inputs['Roughness']); T.links.new(s.outputs[2], B.inputs['Metallic'])
    n = T.nodes.new('ShaderNodeNormalMap'); T.links.new(tex(N).outputs[0], n.inputs['Color']); T.links.new(n.outputs[0], B.inputs['Normal'])
for k, v in J.get('surface', {}).items(): B.inputs[k].default_value = v
M = {**shape.MATS, 'skin': skin}
for q in J['slabs']: q.build(book.uv, M)
J['fit']()
[p.__dict__.clear() for p in book.pages.values() if views]   # the pages are big and no longer needed
print(f"{name}: {sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')} faces, {book.k:.0f} px a metre, {time.time()-t:.0f} s")
if views:
    os.makedirs(out, exist_ok=True); stage.shoot(name, views, J, out, draft or clay); sys.exit()
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
by = {}
for o in list(bpy.data.objects): by.setdefault(o.data.materials[0].name, []).append(o)
for m, os_ in by.items():   # one mesh per material, so a jet costs few draws
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    bpy.context.view_layer.objects.active.name = m
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(here, name+'.glb'), use_selection=True, export_apply=True, export_image_format='WEBP', export_image_quality=82, export_yup=True)
