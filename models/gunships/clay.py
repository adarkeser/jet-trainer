# Quick look at a shape without paint: blender -b --python clay.py -- bateleur OUT_FOLDER hero side
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import importlib, form, shoot
name, out, *views = sys.argv[sys.argv.index('--')+1:]; t = time.time(); form.reset(); C = importlib.import_module(name); C.build(); G = form.gather()
for g, o in G.items(): o.data.calc_loop_triangles(); print(g, len(o.data.loop_triangles), 'triangles')
m = form.kind('skin').node_tree; b = m.nodes['Principled BSDF']; [m.links.remove(l) for l in list(b.inputs['Base Color'].links)]; b.inputs['Base Color'].default_value = (*getattr(C, 'CLAY', (.22,.22,.19)), 1); b.inputs['Roughness'].default_value = .5
print('built in %.1f s' % (time.time()-t)); shoot.stage(C.FLOOR); shoot.shoot(views, os.path.join(out, name), C.SIZE, C.CENTER); print('all %.1f s' % (time.time()-t))
