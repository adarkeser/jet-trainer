# Builds what the hangar loads, one .glb per gunship with its pictures inside.
# Run here: blender -b --python build.py -- bateleur      (names: bateleur frogmouth marabou skua gannet)
import sys, os, json, struct, tempfile, time; here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); sys.dont_write_bytecode = True
import importlib, form, paint
import numpy as np
bpy = form.bpy
def webp(name, a, quality, data=False):
    im = paint.image(name, a, data); im.file_format = 'WEBP'
    with tempfile.TemporaryDirectory() as d: f = os.path.join(d, 'a.webp'); im.save(filepath=f, quality=quality); return open(f, 'rb').read()
def half(a): return (a[::2, ::2]+a[1::2, ::2]+a[::2, 1::2]+a[1::2, 1::2])/4
class File:
    def __init__(f): f.bin = bytearray(); f.views = []; f.acc = []
    def view(f, b, stride=None, target=None): f.bin += b'\0'*(-len(f.bin) % 4); f.views.append({k: v for k, v in dict(buffer=0, byteOffset=len(f.bin), byteLength=len(b), byteStride=stride, target=target).items() if v is not None}); f.bin += b; return len(f.views)-1
    def verts(f, a, kind, comp, norm=True, **k):
        a = np.ascontiguousarray(a); f.acc.append(dict(bufferView=f.view(a.tobytes(), a.strides[0], 34962), componentType=comp, count=len(a), type=kind, normalized=norm, **k)); return len(f.acc)-1
    def index(f, i): big = i.max() > 65535; a = i.astype(np.uint32 if big else np.uint16); f.acc.append(dict(bufferView=f.view(a.tobytes(), target=34963), componentType=5125 if big else 5123, count=len(a), type='SCALAR')); return len(f.acc)-1
yup = lambda v: np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)     # three.js counts up along y and aft along z
def export(G, pics, path):
    f = File(); mats, nodes, meshes, order = [], [], [], {}; c, fin, nor = pics; flip = lambda a: a
    images = [dict(mimeType='image/webp', bufferView=f.view(b)) for b in (webp('c', paint.srgb(c), 92), webp('f', half(fin), 88, True), webp('n', nor, 91, True))]
    def material(k):
        if k in order: return order[k]
        order[k] = len(mats); pbr = {}; m = dict(name=k, pbrMetallicRoughness=pbr)
        if k == 'skin': pbr.update(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1)); m.update(occlusionTexture=dict(index=1), normalTexture=dict(index=2))
        elif k == 'glass': pbr.update(baseColorFactor=[*form.COLORS['glass'][1], .30], roughnessFactor=.04, metallicFactor=0); m.update(alphaMode='BLEND', doubleSided=False)
        elif k.startswith('glow'): col = list(form.COLORS[k[5:]][1]); pbr.update(baseColorFactor=[*col, 1], roughnessFactor=.4, metallicFactor=0); m.update(emissiveFactor=col, extensions=dict(KHR_materials_emissive_strength=dict(emissiveStrength=1.1 if 'screen' in k else 2.5)))
        else: r, q = form.LOOK[k]; pbr.update(roughnessFactor=r, metallicFactor=q)
        mats.append(m); return order[k]
    for g, o in G.items():
        me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.zeros(n*3, int); me.loop_triangles.foreach_get('loops', L); L = L.reshape(-1, 3); mi = np.zeros(n, int); me.loop_triangles.foreach_get('material_index', mi); vi = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); co = np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co', co); co = yup(co.reshape(-1, 3)); nn = yup(np.array([x.vector for x in me.corner_normals])); col = np.zeros(len(me.loops)*4, np.float32); me.color_attributes['Col'].data.foreach_get('color', col); col = col.reshape(-1, 4)
        uv = None
        if me.uv_layers: uv = np.zeros(len(me.loops)*2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        mid, r = (co.min(0)+co.max(0))/2, float((co.max(0)-co.min(0)).max()/2); P = np.round((co-mid)/r*32767).astype(np.int16); N = np.round(np.clip(nn, -1, 1)*32767).astype(np.int16); prims = []
        for k in range(len(me.materials)):
            t = L[mi == k]
            if not len(t): continue
            kind = me.materials[k].name[5:]; l = t.ravel(); pad = np.zeros((len(l), 1), np.int16); rows = [P[vi[l]], pad, N[l], pad]
            if kind == 'skin': rows += [np.round(np.stack([uv[l, 0], 1-uv[l, 1]], -1)*65535).astype(np.uint16).view(np.int16)]
            elif kind not in ('glass',) and not kind.startswith('glow'): rows += [np.round(np.clip(col[l], 0, 1)*65535).astype(np.uint16).view(np.int16)]
            A = np.ascontiguousarray(np.hstack(rows)); key = A.view(np.dtype((np.void, A.dtype.itemsize*A.shape[1]))).ravel(); _, first, inv = np.unique(key, return_index=True, return_inverse=True); rank = np.argsort(np.argsort(first)); U = A[np.sort(first)]; idx = rank[inv.ravel()]
            at = dict(POSITION=f.verts(U[:, :4], 'VEC3', 5122, min=[int(x) for x in U[:, :3].min(0)], max=[int(x) for x in U[:, :3].max(0)]), NORMAL=f.verts(U[:, 4:8], 'VEC3', 5122))
            if kind == 'skin': at['TEXCOORD_0'] = f.verts(U[:, 8:10].copy().view(np.uint16), 'VEC2', 5123)
            elif U.shape[1] > 8: at['COLOR_0'] = f.verts(U[:, 8:12].copy().view(np.uint16), 'VEC4', 5123)
            prims.append(dict(attributes=at, indices=f.index(idx), material=material(kind)))
        meshes.append(dict(name=g, primitives=prims)); q = o.rotation_quaternion if g in form.FRAMES else (1,0,0,0); loc = yup(np.array(o.location)); i = len(nodes); nodes += [dict(name=g, translation=[float(x) for x in loc], rotation=[float(q[1]), float(q[3]), float(-q[2]), float(q[0])], children=[i+1]), dict(mesh=len(meshes)-1, translation=[float(x) for x in mid], scale=[r]*3)]
    doc = dict(asset=dict(version='2.0', generator='models/gunships/build.py'), scene=0, scenes=[dict(nodes=list(range(0, len(nodes), 2)))], nodes=nodes, meshes=meshes, materials=mats, images=images, samplers=[dict(magFilter=9729, minFilter=9987)], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(3)], accessors=f.acc, bufferViews=f.views, buffers=[dict(byteLength=len(f.bin))], extensionsUsed=['EXT_texture_webp', 'KHR_mesh_quantization', 'KHR_materials_emissive_strength'], extensionsRequired=['EXT_texture_webp', 'KHR_mesh_quantization'])
    j = json.dumps(doc, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); b = bytes(f.bin)+b'\0'*(-len(f.bin) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(b))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(b), b'BIN\0')+b); print('%s: %.1f MB (pictures %.1f %.1f %.1f)' % (os.path.basename(path), os.path.getsize(path)/1e6, *(f.views[i]['byteLength']/1e6 for i in range(3))))
if __name__ == '__main__':
    name, *extra = sys.argv[sys.argv.index('--')+1:]; t = time.time(); form.reset(); C = importlib.import_module(name); C.build(); G = form.gather(); print(name, sum((o.data.calc_loop_triangles(), len(o.data.loop_triangles))[1] for o in G.values()), 'triangles'); pics = paint.pictures(C, G, 4096); export(G, pics, os.path.join(here, name+'.glb')); print('built in %.1f s' % (time.time()-t))
    if extra:   # pictures too: build.py -- bateleur OUT_FOLDER hero rear
        import shoot; out, *views = extra; paint.dress(pics); del pics; shoot.stage(C.FLOOR, (1440, 900), 48); shoot.shoot(views, os.path.join(out, name), C.SIZE, C.CENTER); print('all %.1f s' % (time.time()-t))
