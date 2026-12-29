# Panel lines and wear of the stealth jet without any paint (lines.webp). The skins in src/paints lay it over
# their colours. One half: both sides use it. Run here: blender -b --python lines.py
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import bpy, numpy as np, paint as P
P.paint(lambda a, s, side, zone: np.ones((*a.shape, 3)), 1); k = P.col.mean(-1)[::-1]   # 1 leaves the paint alone
v = np.sqrt(np.clip(k/1.6, 0, 1)); h, w = v.shape; a = np.ones((h, w, 4), np.float32); a[..., :3] = v[..., None]   # stored as a root, so dark lines keep their steps
im = bpy.data.images.new('lines', w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.ravel()); im.update()
sc = bpy.context.scene; sc.view_settings.view_transform = 'Raw'; s = sc.render.image_settings; s.file_format = 'WEBP'; s.color_mode = 'RGB'; s.quality = 80; im.save_render(os.path.join(here, 'lines.webp'), scene=sc)
