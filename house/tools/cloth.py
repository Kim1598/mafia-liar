# 블렌더의 천 계산으로 쿠션, 이불, 담요, 자동차 덮개를 만든다: python cloth.py <폴더> <이름>  ->  <폴더>/cl_이름.npz (V F U, y가 위)
import sys, math, bpy, numpy as np
OUT, WHAT = sys.argv[1], sys.argv[2]
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.scene.frame_start = 1; bpy.context.scene.frame_end = 250; bpy.context.scene.render.fps = 25
def obj(name, V, F): me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def grid(w, h, nx, ny, z=0, cx=0, cy=0):
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, nx + 1) + cx, np.linspace(-h / 2, h / 2, ny + 1) + cy); V = np.stack([x.ravel(), y.ravel(), np.full(x.size, z)], 1); i, j = np.meshgrid(np.arange(nx), np.arange(ny)); a = (j * (nx + 1) + i).ravel(); return V, np.stack([a, a + 1, a + nx + 2, a + nx + 1], 1)
def collide(o, th=.008): m = o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = th; o.collision.cloth_friction = 12; return o
def rbox(name, x0, x1, y0, y1, z0, z1, r=.04):
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); o = bpy.context.object; o.scale = (x1 - x0, y1 - y0, z1 - z0); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 4; bpy.ops.object.modifier_apply(modifier='b'); return collide(o)
def run(o, frames, mass=.3, bend=.5, tens=15, press=0, grav=1, selfc=False, shrink=0, damp=5, q=8, pin=None, air=1):
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = q; s.mass = mass; s.tension_stiffness = s.compression_stiffness = tens; s.shear_stiffness = tens * .4; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = damp; s.air_damping = air; s.shrink_min = shrink; s.effector_weights.gravity = grav; c.collision_settings.collision_quality = 3; c.collision_settings.distance_min = .006; c.collision_settings.use_self_collision = selfc; c.collision_settings.self_distance_min = .008
    if press: s.use_pressure = True; s.uniform_pressure_force = press
    if pin is not None: g = o.vertex_groups.new(name='pin'); g.add([int(i) for i in pin], 1.0, 'REPLACE'); s.vertex_group_mass = 'pin'
    c.point_cache.frame_end = frames + 1; sc = bpy.context.scene
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); V = np.array([v.co[:] for v in me.vertices]); return V
def save(name, V, F, U):
    F = np.array(F); T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]]) if F.shape[1] == 4 else F; P = np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1); np.savez(f'{OUT}/cl_{name}.npz', V=P, F=T, U=U); print(name, len(P), len(T), P.min(0).round(3), P.max(0).round(3), flush=True)
def relax(V, F, it=1, k=.5):
    n = len(V); E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]]) if F.shape[1] == 4 else np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]])
    for _ in range(it): s = np.zeros_like(V); c = np.zeros(n); np.add.at(s, E[:, 0], V[E[:, 1]]); np.add.at(c, E[:, 0], 1); V = V * (1 - k) + s / c[:, None] * k
    return V
reset(); rs = np.random.RandomState(hash(WHAT) % 1000)
if WHAT.startswith('pillow'):
    w, h, p, fr = dict(pillowa=(.50, .50, 7, 34), pillowb=(.62, .42, 6, 34), pillowc=(.74, .50, 8, 34), pillowr=(.55, .32, 9, 30))[WHAT]; n = 26; a, F = grid(w, h, n, round(n * h / w)); m = len(a); V = np.concatenate([a, a]); nx, ny = n, round(n * h / w); q = lambda i, j: j * (nx + 1) + i; ring = [q(i, 0) for i in range(nx)] + [q(nx, j) for j in range(ny)] + [q(nx - i, ny) for i in range(nx)] + [q(0, ny - j) for j in range(ny)]
    on = np.zeros(m, bool); on[ring] = True; mp = np.arange(m) + m; mp[on] = np.arange(m)[on]; use = np.concatenate([np.ones(m, bool), ~on]); V[:m, 2] = np.where(on, 0, .006); V[m:, 2] = -.006; V[:, 2] += (rs.rand(len(V)) - .5) * .003; F2 = np.concatenate([F, mp[F][:, ::-1]]); ix = np.cumsum(use) - 1; V = V[use]; F2 = ix[F2]; U = np.concatenate([a[:, :2], a[:, :2]])[use]
    o = obj('p', V, F2); V = run(o, fr, mass=.2, bend=.08, tens=22, press=p, grav=0, damp=8, shrink=-.0); V = relax(V, F2, 1, .3); save(WHAT, V, F2, U)
if WHAT in ('duvetk', 'duvetq', 'duvets'):
    bw, bl, W, L = dict(duvetk=(1.9, 2.1, 2.62, 1.78), duvetq=(1.6, 2.05, 2.25, 1.70), duvets=(1.0, 2.0, 1.55, 1.62))[WHAT]; rbox('m', -bw / 2, bw / 2, -bl / 2, bl / 2, .1, .56, .07); rbox('b', -bw / 2 - .05, bw / 2 + .05, -bl / 2 - .05, bl / 2 + .05, 0, .28, .02); nx, ny = int(W * 38), int(L * 38); V, F = grid(W, L, nx, ny, .60, 0, -(bl / 2 + .16 - L / 2)); x, y = V[:, 0], V[:, 1]; V[:, 2] += .012 * np.sin(x * 9 + y * 3) * np.cos(y * 7 - x * 2) + (rs.rand(len(V)) - .5) * .004; U = V[:, :2].copy()
    top = y.max() - .30; fold = V[:, 1] > top; V[fold, 2] += .05 + .02 * np.sin(V[fold, 0] * 5); V[fold, 1] = 2 * top - V[fold, 1]   # 머리맡을 접어 넘긴다
    o = obj('d', V, F); V = run(o, 58, mass=.55, bend=1.6, tens=20, damp=8, q=7, selfc=True); V = relax(V, F, 1, .35)
    from numpy import sin; N = np.zeros_like(V); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 3]]; fn = np.cross(b - a, c - a); [np.add.at(N, F[:, i], fn) for i in range(4)]; N /= np.linalg.norm(N, axis=1, keepdims=True); up = V + N * .022; lo = V - N * .012; m = len(V); ring = [i for i in range(nx)] + [j * (nx + 1) + nx for j in range(ny)] + [ny * (nx + 1) + nx - i for i in range(nx)] + [(ny - j) * (nx + 1) for j in range(ny)]; R = np.array(ring); R2 = np.roll(R, -1); mid = (up[R] + lo[R]) / 2 + 0; F3 = np.concatenate([F, F[:, ::-1] + m, np.stack([R2, R, R + m, R2 + m], 1)]); save(WHAT, np.concatenate([up, lo]), F3, np.concatenate([U, U]))
if WHAT == 'throw':  # 침대 발치에 걸친 담요
    rbox('m', -.95, .95, -.6, .6, .1, .60, .07); V, F = grid(2.5, .78, 92, 30, .64); V[:, 2] += (rs.rand(len(V)) - .5) * .01 + .01 * np.sin(V[:, 0] * 11 + V[:, 1] * 9); U = V[:, :2].copy(); a = .06; V[:, 1] += V[:, 0] * a; o = obj('t', V, F); V = run(o, 50, mass=.25, bend=.3, tens=12, damp=6, q=7); m = len(V); save(WHAT, V, F, U)
if WHAT == 'throws':  # 소파 팔걸이에 걸친 담요
    rbox('a', -.14, .14, -.6, .6, .05, .60, .06); rbox('s', .12, .9, -.6, .6, .05, .44, .05); V, F = grid(1.5, .95, 64, 40, .66, .15, 0); V[:, 2] += (rs.rand(len(V)) - .5) * .012 + .012 * np.sin(V[:, 1] * 13 + V[:, 0] * 5); U = V[:, :2].copy(); V[:, 1] += V[:, 0] * .14; o = obj('t', V, F); V = run(o, 56, mass=.25, bend=.25, tens=12, damp=6, q=7); save(WHAT, V, F, U)
if WHAT == 'cover':  # 자동차 덮개: 옛날 스포츠카 모양 위에
    pr = [(-2.15, .42), (-2.1, .62), (-1.75, .78), (-1.0, .86), (-.55, .92), (-.05, 1.22), (.45, 1.27), (1.0, 1.20), (1.55, .98), (2.0, .86), (2.15, .55), (2.18, .40)]; n = 14; V, F = [], []
    for y, z in pr:
        w = (.90 - .16 * max(0, (z - .8) / .47)) * (1 - .12 * (abs(y) / 2.18) ** 6)
        for k in range(n + 1): t = -1 + 2 * k / n; V.append((w * np.sign(t) * abs(t) ** .8, y, .12 + (z - .12) * (1 - abs(t) ** 5) ** .35))
    for i in range(len(pr) - 1): F += [(i * (n + 1) + k, i * (n + 1) + k + 1, (i + 1) * (n + 1) + k + 1, (i + 1) * (n + 1) + k) for k in range(n)]
    b = obj('car', V, F); bpy.context.view_layer.objects.active = b; s = b.modifiers.new('s', 'SUBSURF'); s.levels = 2; bpy.ops.object.modifier_apply(modifier='s'); collide(b, .012); bpy.ops.mesh.primitive_plane_add(size=12); collide(bpy.context.object, .006)
    V, F = grid(3.5, 5.5, 74, 112, 1.36); V[:, 2] += (rs.rand(len(V)) - .5) * .01; U = V[:, :2].copy(); o = obj('c', V, F); V = run(o, 62, mass=.35, bend=.6, tens=16, damp=6, q=7); V[:, 2] = np.maximum(V[:, 2], .004); save(WHAT, V, F, U)
