# Renders the jet with one skin: blender -b --python preview.py -- koi photo chase (grey is the standard paint)
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
import numpy as np, stealth as S, paint as P, skins as K
name, *views = sys.argv[sys.argv.index('--')+1:]
c = P.full(K.SKINS.get(name)); im = P.image(name, c if c.shape[1] > 2048 else np.hstack([c, c]))
m = bpy.data.materials.new('skin'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .7
i = t.nodes.new('ShaderNodeTexImage'); i.image = im; t.links.new(i.outputs[0], b.inputs['Base Color'])
S.build(m); S.stage(20, (960, 600)); S.shoot(views, name)
