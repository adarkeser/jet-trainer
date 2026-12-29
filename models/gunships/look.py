# Renders a painted gunship: blender -b --python look.py -- bateleur OUT_FOLDER 2048 hero side
import sys, os, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.dont_write_bytecode = True
import importlib, form, shoot, paint
name, out, N, *views = sys.argv[sys.argv.index('--')+1:]; t = time.time(); form.reset(); C = importlib.import_module(name); C.build(); G = form.gather(); print('built in %.1f s, %d triangles' % (time.time()-t, sum((o.data.calc_loop_triangles(), len(o.data.loop_triangles))[1] for o in G.values())))
paint.dress(paint.pictures(C, G, int(N))); shoot.stage(C.FLOOR); shoot.shoot(views, os.path.join(out, name), C.SIZE, C.CENTER); print('all %.1f s' % (time.time()-t))
