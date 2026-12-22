# Renders one craft: blender -b --python preview.py -- rook standard OUT photo rear
# The paint can be a list (night,quilt) or "all". "clay" as the paint skips unwrapping, for quick shape checks.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import importlib, kit
name, skin, out, *views = sys.argv[sys.argv.index('--')+1:]
kit.reset(); C = importlib.import_module(name); C.build(); G = kit.finish()
if skin != 'clay':
    import paint; S = kit.unwrap(G); names = list(paint.PAINTS) if skin == 'all' else skin.split(','); pics = paint.pictures(C, name, S, names, 2048); t = kit.mat('skin').node_tree; i = t.nodes.new('ShaderNodeTexImage'); t.links.new(i.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']); kit.stage()
    for n in names: i.image = kit.image(n, pics[n]); kit.shoot(views, os.path.join(out, f'{name}-{n}'), C.SIZE, C.CENTER)
    sys.exit()
kit.mat('skin').node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.30,.32,.31,1)
kit.stage(); kit.shoot(views, os.path.join(out, f'{name}-{skin}'), C.SIZE, C.CENTER)
