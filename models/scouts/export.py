# Writes one .glb: a node for the hull, the wheels and each thing that turns. Its pivot is the node's place, its axis is in the extras.
import bpy, os, math
from mathutils import Matrix, Vector
import bits
def save(name, C, objs, folder):
    for im in bpy.data.images:
        if im.name in ('finish', 'depth') and im.size[0] > 2048: im.scale(2048, 2048); im.update(); im.pack()
    G = {}
    for o in list(objs):
        me = o.data.copy(); me.transform(o.matrix_world); own = o.get('own', 'paint')
        if o.matrix_world.determinant() < 0: me.flip_normals()
        for a in ('kind',):
            if a in me.attributes: me.attributes.remove(me.attributes[a])
        if own != 'paint':
            while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        q = bpy.data.objects.new(own, me); bpy.context.collection.objects.link(q); G.setdefault((o['group'], own), []).append(q)
    [bpy.data.objects.remove(o) for o in list(objs)]; nodes = {}; n = 0
    for (g, own), os_ in G.items():
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]
        if len(os_) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = f'{g}_{own}'; p = Vector(bits.B(bits.PIVOT[g])); o.data.transform(Matrix.Translation(-p)); n += sum(len(f.vertices)-2 for f in o.data.polygons)
        if g not in nodes:
            e = bpy.data.objects.new(g, None); bpy.context.collection.objects.link(e); e.location = p; nodes[g] = e
            if g in bits.AXIS: a = bits.AXIS[g]; e['axis'] = [float(a[0]), float(a[2]), float(a[1])]      # three.js: x, up, aft
        o.parent = nodes[g]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for e in nodes.values() for o in [e, *e.children]]
    f = os.path.join(folder, name+'.glb'); bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_extras=True, export_yup=True, export_image_format='WEBP', export_image_quality=84); print(f'  {name}.glb: {n} triangles, {len(G)} draws, {os.path.getsize(f)/1e6:.1f} MB')
