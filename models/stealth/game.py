# Builds the files the game loads: stealth.glb (shape) and one .webp per paint.
# Run here: blender -b --python game.py            (only some paints: blender -b --python game.py -- quilt night)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import bpy, bmesh, mathutils
bpy.ops.wm.read_factory_settings(use_empty=True)
import stealth as S, paint as P, skins as K
out = os.path.dirname(os.path.abspath(__file__))

sc = bpy.context.scene; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.quality = 88
sc.view_settings.view_transform = 'Standard'
only = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for name, skin in (('gray', None), *K.SKINS.items()):
    if not only or name in only: P.image(name, P.full(skin)).save_render(os.path.join(out, name+'.webp'), scene=sc)
if only: sys.exit()
skin = bpy.data.materials.new('skin'); S.build(skin)
def group(o):
    n, m = o.name, o.data.materials[0].name
    for k, g in (('wing_flap_panel', 'flap'), ('wing_aileron_panel', 'aileron'), ('fin_rudder_panel', 'rudder'), ('stab_fixed', 'stab'), ('nozzle_liner', 'liner')):
        if n.startswith(k): return g if '_R' in n else None
    if n == 'fuselage': return 'hull'
    if n == 'canopy': return 'canopy'
    if m in ('green', 'red'): return 'lights'
    if m == 'skin': return 'skin'
    return 'outside' if n.startswith(('nozzle', 'inlet')) else 'inside'
def tidy(o, name):  # consistent winding: outward, or inward for the ducts we look into
    bm = bmesh.new(); bm.from_mesh(o.data); inward = name.startswith(('nozzle_liner', 'inlet_duct'))
    if name.startswith('deck'): turn = sum(f.normal.z*f.calc_area() for f in bm.faces if f.normal.z**2 > .5) < 0
    else:
        c = sum((v.co for v in bm.verts), mathutils.Vector())/len(bm.verts); vol = sum((f.calc_center_median()-c).dot(f.normal)*f.calc_area() for f in bm.faces); turn = (vol < 0) != inward
    if turn: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); return turn
G = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    g = group(o)
    if g: G.setdefault(g, []).append(o)
    else: bpy.data.objects.remove(o)
hp = lambda s: (s[0], s[5], s[3])
def place(u, a, t): import math; return (1.60+u*math.sin(S.CANT)+t*math.cos(S.CANT), a, .10+u*math.cos(S.CANT)-t*math.sin(S.CANT))
w = [S.wsec(2.12,.09,.047,.79), S.wsec(4.75,.02,.045,.76), S.wsec(7.15,-.045,.043,.70)]
HINGE = {'flap': (hp(w[0]), hp(w[1])), 'aileron': (hp(w[1]), hp(w[2])), 'rudder': (place(.55, 6.62, 0), place(2.95, 6.98, 0)), 'stab': ((2.04, 7.54, 0), (3.04, 7.54, 0))}
for g, os_ in G.items():
    for o in os_:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); tidy(o, o.name)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
    if len(os_) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = g
    if g in HINGE:
        (x, s, z), (x2, s2, z2) = HINGE[g]; d = mathutils.Vector((x, -s, z)); o.data.transform(mathutils.Matrix.Translation(-d)); o.location = d
        a = mathutils.Vector((x2-x, z2-z, s2-s)).normalized(); o['axis'] = list(a)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'stealth.glb'), use_selection=True, export_extras=True, export_image_format='NONE', export_yup=True)
