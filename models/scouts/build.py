# Builds the scouts. Run here: blender -b --python build.py -- swallow            makes swallow.glb
#   pictures instead:          blender -b --python build.py -- swallow hero side   (words: clay = no paint, draft = quick, sky = outdoors)
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import bpy, importlib, time, math, mathutils
args = sys.argv[sys.argv.index('--')+1:]; name, words = args[0], args[1:]; flags = {w for w in words if w in ('clay', 'draft', 'sky', 'glb', 'nogear', 'spin')}; views = [w for w in words if w not in flags]; out = os.environ.get('SCOUT_OUT', os.path.join(here, 'renders')); 
if views: os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); import clay, bits, paint, studio
t = time.time(); C = importlib.import_module(name); C.build(); print(f'{name}: shaped in {time.time()-t:.1f} s')
if 'nogear' in flags: [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o['group'] == 'gear']
P = studio.plain; own = {'glass': None, 'lens': P('lens', (.012,.02,.035), .04, .0, Coat_Weight=1.), 'visor': P('visor', (.03,.017,.006), .06, .85), 'red': P('red', (.5,.01,.01), .2, 0, Emission_Color=(1,.02,.02,1), Emission_Strength=4), 'green': P('green', (.01,.4,.08), .2, 0, Emission_Color=(.03,1,.2,1), Emission_Strength=3), 'white': P('white', (.8,.8,.8), .2, 0, Emission_Color=(1,1,1,1), Emission_Strength=3), 'amber': P('amber', (.8,.3,.02), .2, 0, Emission_Color=(1,.35,.03,1), Emission_Strength=2), 'lamp': P('lamp', (.75,.78,.8), .10, .3, Emission_Color=(1,.95,.85,1), Emission_Strength=.6), 'screen': P('screen', (.01,.03,.02), .2, 0, Emission_Color=(.10,.75,.38,1), Emission_Strength=.45)}
def glass():
    m = bpy.data.materials.new('glass'); m.use_nodes = True; nt = m.node_tree; col, alpha = getattr(C, 'GLASS', ((.035,.045,.05), .42)); b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .03; b.inputs['Metallic'].default_value = .25; b.inputs['Alpha'].default_value = alpha; m.surface_render_method = 'BLENDED'
    if views:   # for pictures: see through, with a clear reflection on top
        out_ = nt.nodes['Material Output']; tr, gl, fr, mx = [nt.nodes.new('ShaderNode'+k) for k in ('BsdfTransparent', 'BsdfGlossy', 'Fresnel', 'MixShader')]; k = 1-alpha; tr.inputs[0].default_value = (k+col[0]*alpha*3, k+col[1]*alpha*3, k+col[2]*alpha*3, 1); gl.inputs['Roughness'].default_value = .015; fr.inputs[0].default_value = 1.55
        geo, sub = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.use_clamp = True      # no mirror on the far side, or the cabin goes black
        for a, c in ((fr.outputs[0], sub.inputs[0]), (geo.outputs['Backfacing'], sub.inputs[1]), (sub.outputs[0], mx.inputs[0]), (tr.outputs[0], mx.inputs[1]), (gl.outputs[0], mx.inputs[2]), (mx.outputs[0], out_.inputs[0])): nt.links.new(a, c)
    return m
own['glass'] = glass(); atlas = bpy.data.materials.new('paint'); atlas.use_nodes = True; T = atlas.node_tree; BS = T.nodes['Principled BSDF']; everything = [o for o in bpy.data.objects if o.type == 'MESH']; first = [o for o in everything if 'copy' not in o and 'own' not in o]
for o in everything:
    if 'copy' not in o: o.data.materials.append(own[o['own']] if 'own' in o else atlas)
tris = lambda os_: sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in os_); print(f'  {tris(everything)} triangles, {len(first)} parts to paint')
if 'clay' in flags:
    k = T.nodes.new('ShaderNodeAttribute'); k.attribute_name = 'kind'; r = T.nodes.new('ShaderNodeMath'); r.operation = 'LESS_THAN'; r.inputs[1].default_value = .5; T.links.new(k.outputs['Fac'], r.inputs[0]); mx = T.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.055,.058,.062,1); mx.inputs[7].default_value = (.34,.35,.355,1); T.links.new(r.outputs[0], mx.inputs[0]); T.links.new(mx.outputs[2], BS.inputs['Base Color']); BS.inputs['Roughness'].default_value = .36
else:
    t = time.time(); paint.unwrap(first); print(f'  unwrapped {time.time()-t:.0f} s'); I = paint.pictures(first, atlas, 2048 if 'draft' in flags else 4096, C.draw, getattr(C, 'LOOKS', None))
    def tex(im): n = T.nodes.new('ShaderNodeTexImage'); n.image = im; return n
    T.links.new(tex(I[0]).outputs[0], BS.inputs['Base Color']); s = T.nodes.new('ShaderNodeSeparateColor'); T.links.new(tex(I[1]).outputs[0], s.inputs[0]); T.links.new(s.outputs[1], BS.inputs['Roughness']); T.links.new(s.outputs[2], BS.inputs['Metallic']); n = T.nodes.new('ShaderNodeNormalMap'); T.links.new(tex(I[2]).outputs[0], n.inputs['Color']); T.links.new(n.outputs[0], BS.inputs['Normal'])
    for k, v in getattr(C, 'COAT', {}).items(): BS.inputs[k].default_value = v
if views:
    sky = 'sky' in flags; draft = 'draft' in flags or 'clay' in flags; studio.scene((1000, 600) if draft else (2200, 1240), 20 if draft else 160, 'sky' if sky else 'studio', getattr(C, 'FLOOR', -1.6), sun=getattr(C, 'AIR', {}).get('sun', (24, 215)))
    if sky: A = getattr(C, 'AIR', {}); studio.land(**A.get('land', {})); studio.fly(None, **A.get('pose', {}))
    studio.shoot(views, os.path.join(out, name+('-clay' if 'clay' in flags else '')+('-sky' if sky else '')), getattr(C, 'VIEWS', {})); print(f'  done {time.time()-t:.0f} s')
if 'glb' in flags or not views: import export; export.save(name, C, everything, here)
