# 자동차 부품(STL, base64)을 가볍게 줄여 한 파일로: python -I car_prep.py <부품 폴더> <저장.npz>
import sys, base64, os
import numpy as np, bpy, bmesh
D, OUT = sys.argv[1:3]
B = dict(rear_clam=7000, front_clam=4600, lower=5000, canopy=2200, canopy_trim=1700, tail_lattice=3200, tub=1000, wheel_front=2600, wheel_rear=2600, seat_shell=1500, seat_pads=1100, door_skin=1500, nacre_0=700, nacre_1=700, nacre_2=800, nacre_door=500, line_body=1000, line_door=300, door_lower=500, door_card=350, lamp_blade=0, lamp_lens=0, lamp_ring=0, lamp_tray=300, hood_vent=450, side_vent=550, nose_duct=400, nose_blade=0, splitter=0, skirt=300, mirrors=0, mirror_glass=0, channel=500, side_intake=700, diffuser=450, tail_wall=0, tail_light=0, eave=0, exhaust=0, dash=450, console=450, dash_blade=300, steer_rim=500, arch_liner=400, cowl_cover=0)
o = {}; tot = 0
for n, t in B.items():
    b = base64.b64decode(open(f'{D}/{n}.stl.txt').read()); k = int(np.frombuffer(b, '<u4', 1, 80)[0]); q = np.frombuffer(b, np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), k, 84)['v'].reshape(-1, 3).astype(float) / 1000
    _, i, inv = np.unique(np.round(q * 50000).astype(np.int64), axis=0, return_index=True, return_inverse=True); V = q[i]; F = inv.reshape(-1, 3); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    if t and len(F) > t * 1.1:
        me = bpy.data.meshes.new(n); me.from_pydata(V.tolist(), [], F.tolist()); me.validate(); ob = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(ob); md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = t / len(F); md.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg).to_mesh(); e.calc_loop_triangles(); V = np.zeros(len(e.vertices) * 3); e.vertices.foreach_get('co', V); V = V.reshape(-1, 3); G = np.zeros(len(e.loop_triangles) * 3, int); e.loop_triangles.foreach_get('vertices', G); G = G.reshape(-1, 3); src = len(F); F = G
    else: src = len(F)
    o[n + '_v'] = V.astype('f4'); o[n + '_f'] = F.astype('i4'); tot += len(F); print(n, src, '->', len(F), V.min(0).round(2), V.max(0).round(2))
np.savez_compressed(OUT, **o); print('모두', tot, os.path.getsize(OUT) // 1024, 'KB')
