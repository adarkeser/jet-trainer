# Builds the strike jets. Run here:
#   blender -b --python build.py -- cassowary                    the game's files (.glb with its pictures)
#   blender -b --python build.py -- cassowary look hero top      pictures in RENDERS; add save for both, faces to find wrong-facing faces, clay for shape only, draft for quick paint
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import bpy, importlib, time, form
args = sys.argv[sys.argv.index('--')+1:]; name, words = args[0], args[1:]; t0 = time.time(); say = lambda *a: print('##', f'{time.time()-t0:.0f}s', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); flags = {'look', 'clay', 'draft', 'sky', 'save', 'faces'}; views = [w for w in words if w not in flags]; clay, draft, sky = 'clay' in words, 'draft' in words, 'sky' in words
if clay: form.CELL = .036
g = form.mat('glass'); b = g.node_tree.nodes['Principled BSDF']; J = importlib.import_module(name); G = getattr(J, 'GLASS', ((.30,.34,.33), .38)); b.inputs['Base Color'].default_value = (*G[0], 1); b.inputs['Alpha'].default_value = G[1]; b.inputs['Roughness'].default_value = .03; b.inputs['Metallic'].default_value = .85
J.build(); count = {}
for o in bpy.data.objects: count[o.name.split('.')[0]] = count.get(o.name.split('.')[0], 0)+sum(len(p.vertices)-2 for p in o.data.polygons)
say(name, sum(count.values()), 'triangles', dict(sorted(count.items(), key=lambda q: -q[1])[:12]))
if 'faces' in words:   # audit: faces that look the wrong way glow red
    for m in list(form.MATS.values()):
        if m.name == 'glass': m.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .02; continue
        T = m.node_tree; o = T.nodes['Material Output']; e = T.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 0, 1); e.inputs[1].default_value = 3; x = T.nodes.new('ShaderNodeMixShader'); T.links.new(T.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'], x.inputs[0]); T.links.new(T.nodes['Principled BSDF'].outputs[0], x.inputs[1]); T.links.new(e.outputs[0], x.inputs[2]); T.links.new(x.outputs[0], o.inputs[0])
if not clay: import coat; coat.dress(J, name, 2048 if draft else 4096, say)
if 'look' in words: import studio; out = os.environ.get('RENDERS', os.path.join(here, 'renders')); os.makedirs(out, exist_ok=True); studio.shoot(name+('-clay' if clay else ''), views, out, clay or draft, getattr(J, 'FLOOR', -2.7), getattr(J, 'VIEWS', None), sky)
if 'look' not in words or 'save' in words: [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.type != 'MESH' or o.name.startswith('floor')]; coat.export(J, name, here, say)
say('done')
