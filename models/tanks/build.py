# Builds what the game loads: boar.glb, viper.glb and one picture for each. Run here: blender -b --python build.py
# One tank: blender -b --python build.py -- boar. To look at them: blender -b --python build.py -- look /some/folder
import sys, os; here = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [here, os.path.join(here, '..', 'craft')]; sys.dont_write_bytecode = True
import kit, paint, tanks; from kit import *; from paint import C, step, mix, fbm, cells, near
N = 1024; look = sys.argv[sys.argv.index('look')+1] if 'look' in sys.argv else None

def flatten(G):
    """Every part becomes one material. Returns the old material of each face, per object."""
    out = {}
    for g, o in G.items():
        me = o.data; names = [m.name for m in me.materials]; idx = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', idx); out[g] = [names[i] for i in idx]
        me.materials.clear(); me.materials.append(mat('skin')); me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32))
    return out
def whose(S, old):
    """For every pixel, the old material of the face there."""
    ids = {n: i for i, n in enumerate(COL)}; big = np.full((N, N), -1, np.int16)
    for o in S:
        me = o.data; me.calc_loop_triangles(); uv = np.zeros(len(me.loops)*2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)*N
        for t in me.loop_triangles:
            a, b, c = uv[list(t.loops)]; lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)-1), 0).astype(int); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)+1), N).astype(int); d = (b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
            if (hi <= lo).any() or abs(d) < 1e-9: continue
            Y, X = np.mgrid[lo[1]:hi[1], lo[0]:hi[0]]; X, Y = X+.5, Y+.5; v = ((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w = ((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d
            big[lo[1]:hi[1], lo[0]:hi[0]][(v >= -.02) & (w >= -.02) & (v+w <= 1.02)] = ids[old[o.name][t.polygon_index]]
    for _ in range(6):
        for ax, st in ((0,1),(0,-1),(1,1),(1,-1)): r = np.roll(big, st, ax); e = (big < 0) & (r >= 0); big[e] = r[e]
    return big, ids
def picture(name, S, old):
    pos, nor, part, _ = kit.posmap(S, N); who, ids = whose(S, old); ao = kit.shade(S, N, 64); x, s, z = [pos[..., i].astype(np.float64) for i in range(3)]; nz = nor[..., 2]
    base = np.zeros((N, N, 3), np.float32)
    for n, i in ids.items(): base[who == i] = COL[n]
    n1, n2 = fbm(x/1.7, s/2.1, z/1.7, 3), fbm(x/1.3+9, s/1.9, z/1.5, 8)
    if name == 'boar': k = mix(np.broadcast_to(C(.31,.235,.125), base.shape), C(.105,.112,.050), step(.51,.53, n1)); k = mix(k, C(.075,.045,.026), step(.60,.615, n2))
    else: k = mix(np.broadcast_to(C(.070,.092,.045), base.shape), C(.215,.190,.115), step(.545,.56, n1)); k = mix(k, C(.022,.026,.020), step(.60,.615, n2))
    skin = who == ids['skin']; base = np.where(skin[..., None], k, base)
    # wear: dust low down, chips on the paint, streaks under the deck, bright steel where the track runs
    dust = C(.27,.21,.135); fine = fbm(x*4, s*4, z*4, 20); low = step(1.25, .35, z)*(.35+.65*step(.35,.65, fine)); base = mix(base, dust, low*.55); base = mix(base, dust, step(.5, 1, nz)*step(.45,.75, fbm(x*1.3, s*1.3, z, 33))*.28)
    base = mix(base, base*.55, skin*step(.66,.72, fbm(x*7, s*7, z*2, 41))*.6); links = who == ids['track']; a = np.where(np.abs(nz) > .5, s, z); base = mix(base, C(.15,.135,.115), links*step(.30,.38, np.abs((a/.155) % 1-.5))*.8)
    return base*(.34+.66*np.clip(ao, 0, 1)**1.25)[..., None]

for name in [n for n in ('boar', 'viper') if n in sys.argv] or ('boar', 'viper'):
    kit.reset(); getattr(tanks, name)(); 
    for o in bpy.data.objects:
        if o['group'].startswith('turret'): o['group'] = 'turret'   # one piece, not a left and a right one
    G = kit.finish(); old = flatten(G); S = kit.unwrap(G); pic = picture(name, S, old); im = kit.image(name, pic); sc = bpy.context.scene
    print(name, {g: sum(len(p.vertices)-2 for p in o.data.polygons) for g, o in G.items()})
    if look:
        m = mat('skin'); t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color']); m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
        bpy.ops.mesh.primitive_plane_add(size=60); bpy.context.object.data.materials.append(g := bpy.data.materials.new('ground')); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.13,.14,.07,1)
        kit.stage((1000, 640), 32); sc.world.light_settings.distance = 10; kit.shoot(['photo', 'rear', 'side', 'top'], os.path.join(look, name), 8.6, (0, -.6, 1.1)); continue
    sc.view_settings.view_transform = 'Standard'; q = sc.render.image_settings; q.file_format = 'WEBP'; q.color_mode = 'RGB'; q.quality = 84; im.save_render(os.path.join(here, name+'.webp'), scene=sc); kit.export(G, tanks.PIVOTS[name], os.path.join(here, name+'.glb'))
