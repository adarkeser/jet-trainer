# Builds what the game loads: rook.glb, hornbill.glb, wren.glb and one .webp per paint.
# Run here: blender -b --python build.py            (one craft: blender -b --python build.py -- wren)
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import importlib, kit, paint
for name in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['rook', 'hornbill', 'wren']):
    kit.reset(); kit.HINGES.clear(); C = importlib.import_module(name); C.build(); G = kit.finish(); S = kit.unwrap(G)
    pics = paint.pictures(C, name, S, list(paint.PAINTS)); sc = kit.bpy.context.scene; sc.view_settings.view_transform = 'Standard'
    s = sc.render.image_settings; s.file_format = 'WEBP'; s.color_mode = 'RGB'; s.quality = 82
    for n, p in pics.items(): kit.image(n, p).save_render(os.path.join(here, f'{name}-{n}.webp'), scene=sc)
    kit.export(G, C.PIVOTS, os.path.join(here, name+'.glb'))
