# 가구를 깎는 도구: 둥근 상자, 방석, 돌려 깎기, 관, 판, 이어 붙인 고리. 단위는 미터, y가 위, 앞은 +z
import math, numpy as np
from shapely.geometry import Polygon
import mapbox_earcut as earcut
A = lambda *v: np.array(v, float)
def nz(v): return v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))
LIB = dict(oak=dict(tex='veneer', tint='#b48e66', r=.46), walnut=dict(tex='veneer', tint='#6d4c36', r=.42), dark=dict(tex='veneer', tint='#3a2c24', r=.45), birch=dict(tex='veneer', tint='#d6bd96', r=.5), black=dict(tint='#17171a', r=.48), gloss=dict(tint='#0b0b0d', r=.07, co=1), white=dict(tint='#ece9e3', r=.45), ceram=dict(tint='#f1efea', r=.07), brass=dict(tint='#c49a58', r=.22, m=1), bronze=dict(tex='brushed', tint='#7d5f40', r=.34, m=1), chrome=dict(tint='#dcdee0', r=.06, m=1), steel=dict(tex='brushed', tint='#b9bbbd', r=.28, m=1), iron=dict(tint='#26272a', r=.5, m=.6), gold=dict(tint='#d3a552', r=.16, m=1),
           glass=dict(tint='#dfeeee', r=.03, k=5, th=.05), smoke=dict(tint='#3a3a3c', r=.03, k=5, th=.5), amber=dict(tint='#b06a24', r=.03, k=5, th=.5), green=dict(tint='#1f3b26', r=.05, co=1), rubber=dict(tint='#1c1c1e', r=.85), screen=dict(tint='#060708', r=.06, sp=1.2), paper=dict(tint='#efe9dc', r=.9), marble=dict(tex='marble', tint='#e8e5e0', r=.14), nero=dict(tex='darkmarble', tint='#2b2b2d', r=.14), travert=dict(tex='travertine', tint='#cbb999', r=.35), terra=dict(tint='#b06a48', r=.85), stoneg=dict(tex='cement', tint='#8b8984', r=.7), concrete=dict(tex='cement', tint='#a29e97', r=.72), basalt=dict(tex='basaltpav', tint='#4e4d4f', r=.75),
           linen=dict(tex='linen', tint='#d5cbb9', r=.92), linenw=dict(tex='linen', tint='#efeae0', r=.92), boucle=dict(tex='boucle', tint='#e4dccd', r=.96), wool=dict(tex='boucle', tint='#a8a297', r=.96, s=.7), leather=dict(tex='leather', tint='#8c5836', r=.42), leatherb=dict(tex='leather', tint='#211e1d', r=.38), velvet=dict(tex='linen', tint='#3f5a55', r=.8, sh=1.1, s=.6, b=.4), rattan=dict(tex='rattan', tint='#b98f5a', r=.55), rug=dict(tex='rug', tint='#cfc4b2', r=.97), towel=dict(tex='boucle', tint='#efece4', r=.97, s=.5), sheer=dict(tex='linen', tint='#f4f0e8', r=.95, k=4, th=.55, s=.6), drape=dict(tex='linen', tint='#b7ab99', r=.95, k=4, th=.12), shade=dict(tex='linen', tint='#f2e2c6', r=.95, k=3, e=0), bulb=dict(tint='#fff0d8', r=.5, k=3, e=0),
           leafg=dict(tint='#3e5c2c', r=.45), soil=dict(tex='sand', tint='#3d3128', r=1), teak=dict(tex='deck', tint='#a9835c', r=.62), sling=dict(tex='linen', tint='#e6e1d6', r=.9), canvas=dict(tex='linen', tint='#efe9dc', r=.95, k=4, th=.35), wax=dict(tint='#f4ecd8', r=.45), pasta=dict(tint='#d8b46a', r=.6))
class Model:
    def __init__(s, name, ko, cat='', **k): s.name, s.ko, s.cat, s.k = name, ko, cat, k; s.slots = []; s.P, s.N, s.U, s.S, s.I = [], [], [], [], []; s.n = 0; s.st = [np.eye(4)]; s.lights = []; s.up = k.get('up', 0)
    # 재질 자리: edit 이 있으면 사용자가 바꿀 수 있다
    def slot(self, name, base=None, edit=None, **k):
        d = dict(LIB.get(base or name, {})); d.update(k)
        for i, (n, q) in enumerate(self.slots):
            if n == name:
                q.update(k); return i
        if edit: d['edit'] = edit
        self.slots.append((name, d)); return len(self.slots) - 1
    def m(s, n): return n if isinstance(n, int) else s.slot(n) if not any(q[0] == n for q in s.slots) else [i for i, q in enumerate(s.slots) if q[0] == n][0]
    # 자리 옮기기: with m.at(x,y,z,ry=..,rx=..,rz=..,sc=..)
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1): return _At(s, x, y, z, ry, rx, rz, sc)
    def add(s, mat, P, N, U, I):
        P, N, U, I = np.asarray(P, float), np.asarray(N, float), np.asarray(U, float), np.asarray(I, int).reshape(-1, 3); M = s.st[-1]; L = M[:3, :3]; P2 = P @ L.T + M[:3, 3]; N2 = nz(N @ np.linalg.inv(L)); I = I[:, ::-1] if np.linalg.det(L) < 0 else I
        s.P.append(P2); s.N.append(N2); s.U.append(U); s.S.append(np.full(len(P), s.m(mat))); s.I.append(I + s.n); s.n += len(P)
    def get(s): return [np.concatenate(q) for q in (s.P, s.N, s.U, s.S, s.I)]
    # ── 둥근 상자. g: 나뭇결 방향 축(0,1,2). 안 주면 제일 긴 쪽
    def box(s, mat, x0, x1, y0, y1, z0, z1, r=.004, n=1, g=None, skip=''):
        lo, hi = np.minimum(A(x0, y0, z0), A(x1, y1, z1)), np.maximum(A(x0, y0, z0), A(x1, y1, z1)); h = (hi - lo) / 2; c = (hi + lo) / 2; r = min(r, h.min() * .98); g = int(np.argmax(h)) if g is None else g; P, N, U, I = [], [], [], []; k = 0; t = r * np.tan(np.linspace(math.pi / 4, 0, n + 1)) if r > 1e-6 else A(0)
        for ax in range(3):
            for sg in (-1, 1):
                if '-+'[sg > 0] + 'xyz'[ax] in skip: continue
                a, b = [(1, 2), (2, 0), (0, 1)][ax]
                if sg < 0: a, b = b, a
                la = np.concatenate([-(h[a] - r) - t, (h[a] - r) + t[::-1]]); lb = np.concatenate([-(h[b] - r) - t, (h[b] - r) + t[::-1]]); ga, gb = np.meshgrid(la, lb); q = np.zeros((ga.size, 3)); q[:, a] = ga.ravel(); q[:, b] = gb.ravel(); q[:, ax] = sg * h[ax]; inn = np.clip(q, -(h - r), h - r); d = q - inn; nn = nz(d) if r > 1e-6 else np.tile(np.eye(3)[ax] * sg, (len(q), 1)); p = inn + nn * r if r > 1e-6 else q; m = len(la)
                w = q + c; ua, va = (a, b) if a == g else (b, a) if b == g else (a, b); P.append(p + c); N.append(nn); U.append(np.stack([w[:, ua], w[:, va]], 1)); i, j = np.meshgrid(np.arange(m - 1), np.arange(len(lb) - 1)); e = (k + j * m + i).ravel(); I.append(np.concatenate([np.stack([e, e + 1, e + m + 1], 1), np.stack([e, e + m + 1, e + m], 1)])); k += len(q)
        s.add(mat, np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I))
    def cbox(s, mat, w, hh, d, x=0, y=0, z=0, **k): s.box(mat, x - w / 2, x + w / 2, y, y + hh, z - d / 2, z + d / 2, **k)
    # ── 방석: 부푼 상자 + 잔주름
    def cush(s, mat, x0, x1, y0, y1, z0, z1, r=.05, puff=.02, wr=.004, seed=0, m=9, sag=0, pinch=.0, pipe=None):
        lo, hi = np.minimum(A(x0, y0, z0), A(x1, y1, z1)), np.maximum(A(x0, y0, z0), A(x1, y1, z1)); h = (hi - lo) / 2; c = (hi + lo) / 2; V, F = cube(m); r = min(r, h.min() * .98); ii = np.round((V + 1) / 2 * m).astype(int); ln = [np.concatenate([[-e, -(e - r) - r * .4142], np.linspace(-(e - r), e - r, m - 3), [(e - r) + r * .4142, e]]) for e in h]; q = np.stack([ln[k][ii[:, k]] for k in range(3)], 1); V = q / h; inn = np.clip(q, -(h - r), h - r); d = q - inn; e = np.abs(V); on = e > .9999
        p = np.where(np.linalg.norm(d, axis=1)[:, None] > 1e-9, inn + nz(d) * r, q); bul = (1 - V ** 2) ** .8; f = np.zeros_like(p)
        for ax in range(3): a, b = (ax + 1) % 3, (ax + 2) % 3; f[:, ax] = np.where(on[:, ax], np.sign(V[:, ax]) * bul[:, a] * bul[:, b], 0) * (puff if h[ax] == h.min() else puff * .55)
        p = p + f; nn = nz(p); nv = fbm3(p * 7 + seed * 5.3, 3) * wr * 2 + fbm3(p * A(26, 9, 14) + seed, 2) * wr * .8; p = p + nn * nv[:, None]
        if sag: p[:, 1] -= np.where(V[:, 1] > 0, sag * bul[:, 0] * bul[:, 2], 0)
        if pinch: k = np.prod(e, 1) ** 3; p *= (1 + pinch * k)[:, None]
        N = vnorm(p, F); ax = np.argmax(np.abs(np.where(on, V, 0)), 1); w = p + c; U = np.where((ax == 1)[:, None], w[:, [0, 2]], np.where((ax == 0)[:, None], w[:, [2, 1]], w[:, [0, 1]])); s.add(mat, w, N, U, F)
        if pipe:
            for sy in ([-1, 1] if pipe[0] else [1]):
                t = np.linspace(0, 1, 40, endpoint=False); L = rrect(h[0] - r * .30, h[2] - r * .30, r * .9, 9); s.tube(pipe[1], [(a + c[0], c[1] + sy * (h[1] - r * .28), b + c[2]) for a, b in L], pipe[2], seg=6, closed=True)
    # ── 돌려 깎기: prof [(r, y)...], 꺾임이 크면 모서리를 세운다
    def lathe(s, mat, prof, x=0, y=0, z=0, seg=28, crease=38, sc=(1, 1), a0=0, a1=360):
        pr = np.array(prof, float); d = np.diff(pr, axis=0); L = np.linalg.norm(d, axis=1); keep = np.concatenate([[True], L > 1e-7]); pr = pr[keep]; d = np.diff(pr, axis=0); L = np.linalg.norm(d, axis=1); t = d / L[:, None]; n = np.stack([t[:, 1], -t[:, 0]], 1); R, Y, Q, V = [], [], [], []; run = np.concatenate([[0], np.cumsum(L)])
        for i in range(len(pr)):
            a, b = (n[i - 1] if i else None), (n[i] if i < len(n) else None)
            if a is None or b is None: R.append((pr[i], a if b is None else b, run[i], b is None))
            elif a @ b < math.cos(math.radians(crease)): R.append((pr[i], a, run[i], True)); R.append((pr[i], b, run[i], False))
            else: q = a * L[i - 1] + b * L[i]; R.append((pr[i], q / max(1e-9, np.linalg.norm(q)), run[i], False))
        th = np.radians(np.linspace(a0, a1, seg + 1)); P, N, U = [], [], []; mr = max(pr[:, 0].max(), .01)
        for (p, nn, u, _) in R: P.append(np.stack([p[0] * np.cos(th) * sc[0], np.full(seg + 1, p[1]), p[0] * np.sin(th) * sc[1]], 1)); N.append(nz(np.stack([nn[0] * np.cos(th) / sc[0], np.full(seg + 1, nn[1]), nn[0] * np.sin(th) / sc[1]], 1))); U.append(np.stack([th * mr, np.full(seg + 1, u)], 1))
        I = []; w = seg + 1; i = np.arange(seg)
        for j in range(len(R) - 1):
            if R[j][3]: continue
            a = j * w + i; I.append(np.concatenate([np.stack([a, a + w, a + w + 1], 1), np.stack([a, a + w + 1, a + 1], 1)]))
        P = np.concatenate(P) + A(x, y, z); I = np.concatenate(I); a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; I = I[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]; s.add(mat, P, np.concatenate(N), np.concatenate(U), I)
    def cyl(s, mat, x, y0, y1, z, r, r2=None, bev=.003, seg=24, cap=3):
        r2 = r if r2 is None else r2; b = min(bev, r * .4, r2 * .4 if r2 > 0 else 1, abs(y1 - y0) * .4); pr = ([(0, y0), (r - b, y0)] if cap & 1 else []) + [(r, y0 + b), (r2, y1 - b)] + ([(r2 - b, y1), (0, y1)] if cap & 2 else []); s.lathe(mat, pr, x, 0, z, seg)
    # ── 관: 점들을 따라 도는 둥근 막대. r 은 수 하나 또는 점마다
    def tube(s, mat, pts, r, seg=8, closed=False, cap=True, sq=None, up=None):
        p = np.array(pts, float); n = len(p); rr = np.broadcast_to(np.asarray(r, float), (n,)); T = np.roll(p, -1, 0) - np.roll(p, 1, 0) if closed else np.gradient(p, axis=0); T = nz(T); u = up if up is not None else (A(0, 1, 0) if abs(T[0][1]) < .9 else A(1, 0, 0)); u = nz(u - T[0] * (u @ T[0])); F = [u]
        for i in range(1, n):
            v = np.cross(T[i - 1], T[i]); q = np.linalg.norm(v); w = F[-1]
            if q > 1e-9: a = math.atan2(q, T[i - 1] @ T[i]); k = v / q; w = w * math.cos(a) + np.cross(k, w) * math.sin(a) + k * (k @ w) * (1 - math.cos(a))
            F.append(nz(w - T[i] * (w @ T[i])))
        F = np.array(F); tw = 0
        if closed: v = np.cross(T[-1], T[0]); q = np.linalg.norm(v); w = F[-1]; a = math.atan2(q, T[-1] @ T[0]) if q > 1e-9 else 0; k = v / q if q > 1e-9 else A(0, 0, 0); w = w * math.cos(a) + np.cross(k, w) * math.sin(a) + k * (k @ w) * (1 - math.cos(a)); tw = math.atan2(np.cross(w, F[0]) @ T[0], w @ F[0])
        B = np.cross(T, F); th = np.linspace(0, 2 * math.pi, seg + 1); m = n + 1 if closed else n; P, N, U = [], [], []; ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([p, p[:1]]) if closed else p, axis=0), axis=1))]); sx, sy = sq or (1, 1)
        for i in range(m): j = i % n; a = th + tw * i / n; d = np.outer(np.cos(a) * sx, F[j]) + np.outer(np.sin(a) * sy, B[j]); e = np.outer(np.cos(a) / sx, F[j]) + np.outer(np.sin(a) / sy, B[j]); P.append(p[j] + d * rr[j]); N.append(nz(e)); U.append(np.stack([np.full(seg + 1, ln[i]), th * rr[j]], 1))
        w = seg + 1; I = []; k = np.arange(seg)
        for i in range(m - 1): a = i * w + k; I.append(np.concatenate([np.stack([a, a + 1, a + w + 1], 1), np.stack([a, a + w + 1, a + w], 1)]))
        P, N, U, I = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I)
        if cap and not closed:
            for j, sg in ((0, -1), (n - 1, 1)):
                if rr[j] < 1e-4: continue
                b = len(P); ring = p[j] + (np.outer(np.cos(th) * sx, F[j]) + np.outer(np.sin(th) * sy, B[j])) * rr[j]; P = np.concatenate([P, [p[j]], ring]); N = np.concatenate([N, np.tile(T[j] * sg, (w + 1, 1))]); U = np.concatenate([U, np.zeros((w + 1, 2))]); f = np.stack([np.full(seg, b), b + 1 + k, b + 2 + k], 1); I = np.concatenate([I, f if sg > 0 else f[:, ::-1]])
        s.add(mat, P, N, U, I)
    def rod(s, mat, a, b, r, r2=None, seg=10, **k): s.tube(mat, [a, b], [r, r if r2 is None else r2], seg=seg, **k)
    # ── 평면 모양을 두께만큼 (가장자리는 살짝 깎음). 평면은 xz(위로 두께), 다른 방향은 at 으로 돌린다
    def plate(s, mat, poly, y0, y1, bev=.003, g=0, hole=()):
        P0 = poly if isinstance(poly, Polygon) else Polygon(poly, hole); P0 = P0 if P0.exterior.is_ccw else Polygon(list(P0.exterior.coords)[::-1], [list(q.coords) for q in P0.interiors]); b = min(bev, (y1 - y0) * .45); inn = P0.buffer(-b, join_style=2) if b > 0 else P0; inn = inn if inn.geom_type == 'Polygon' and not inn.is_empty else P0
        def cap(Pg, y, up): rs = [np.array(Pg.exterior.coords)[:-1]] + [np.array(q.coords)[:-1] for q in Pg.interiors]; q = np.concatenate(rs); ix = earcut.triangulate_float64(q, np.cumsum([len(r) for r in rs]).astype(np.uint32)).reshape(-1, 3).astype(int); a, b2, c = q[ix[:, 0]], q[ix[:, 1]], q[ix[:, 2]]; cr = (b2[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b2[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); ix[(cr > 0) == up] = ix[(cr > 0) == up][:, ::-1]; s.add(mat, np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1), np.tile(A(0, 1 if up else -1, 0), (len(q), 1)), q[:, [g, 1 - g]], ix)
        cap(inn, y1, True); cap(inn, y0, False)
        for r in [P0.exterior] + list(P0.interiors):
            c = np.array(r.coords)[:-1]; e = np.roll(c, -1, 0) - c; L = np.linalg.norm(e, axis=1); c = c[L > 1e-7]; e = np.roll(c, -1, 0) - c; L = np.linalg.norm(e, axis=1); n = np.stack([e[:, 1], -e[:, 0]], 1) / L[:, None]; m = len(c); run = np.concatenate([[0], np.cumsum(L)]); P, N, U, I = [], [], [], []; k = 0
            np_ = np.roll(n, 1, 0); sm = (n * np_).sum(1) > .75; av = nz(n + np_)
            for i in range(m):
                j = (i + 1) % m; na = av[i] if sm[i] else n[i]; nb = av[j] if sm[j] else n[i]; pa, pb = c[i], c[j]; ma, mb = pa - av[i] * b / max(.4, av[i] @ n[i]), pb - av[j] * b / max(.4, av[j] @ n[i])
                for (qa, qb, y, ny, u) in ((ma, mb, y0, -1, 0), (pa, pb, y0 + b, -.35, b), (pa, pb, y1 - b, .35, y1 - y0), (ma, mb, y1, 1, y1 - y0 + b)): P += [(qa[0], y, qa[1]), (qb[0], y, qb[1])]; f = .0 if b == 0 else ny; N += [(na[0], f, na[1]), (nb[0], f, nb[1])]; U += [(run[i], u), (run[i + 1], u)]
                for t in range(3): a = k + t * 2; I += [a, a + 2, a + 1, a + 1, a + 2, a + 3]
                k += 8
            s.add(mat, P, nz(np.array(P) * 0 + np.array(N)), U, I)
    # ── 격자 면: f(u,v)->xyz (배열로). th 두께가 있으면 양면
    def surf(s, mat, f, nu, nv, th=0, cu=False, uvs=None, flip=False):
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); P = np.stack(f(u.ravel(), v.ravel()), 1).astype(float); w = nu + 1; i, j = np.meshgrid(np.arange(nu), np.arange(nv)); a = (j * w + i).ravel(); I = np.concatenate([np.stack([a, a + 1, a + w + 1], 1), np.stack([a, a + w + 1, a + w], 1)]); I = I[:, ::-1] if flip else I; N = vnorm(P, I)
        if cu: # 둥글게 닫힌 면의 이음매
            for r in range(nv + 1): q = nz(N[r * w] + N[r * w + nu]); N[r * w] = N[r * w + nu] = q
        Q = P.reshape(nv + 1, nu + 1, 3); lu = np.concatenate([np.zeros((nv + 1, 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2), 1)], 1).max(0); lv = np.concatenate([np.zeros((1, nu + 1)), np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=2), 0)], 0).max(1); U = np.stack([lu[np.tile(np.arange(nu + 1), nv + 1)], np.repeat(lv, nu + 1)], 1)
        if uvs: U = U * uvs
        if not th: s.add(mat, P, N, U, I); return P, N
        s.add(mat, P + N * th / 2, N, U, I); s.add(mat, P - N * th / 2, -N, U, I[:, ::-1]); idx = lambda r, c: r * w + c; E = ([(idx(0, c), idx(0, c + 1)) for c in range(nu)] + [(idx(nv, c + 1), idx(nv, c)) for c in range(nu)]) + ([] if cu else [(idx(r, nu), idx(r + 1, nu)) for r in range(nv)] + [(idx(r + 1, 0), idx(r, 0)) for r in range(nv)]); PP, NN, UU, II = [], [], [], []
        for a, b in E:
            pa, pb = P[a], P[b]; d = np.cross(pb - pa, N[a]); d = nz(d) if np.linalg.norm(d) > 1e-12 else N[a]; d = -d if flip else d; k = len(PP); PP += [pa + N[a] * th / 2, pb + N[b] * th / 2, pb - N[b] * th / 2, pa - N[a] * th / 2]; NN += [d] * 4; UU += [U[a], U[b], U[b], U[a]]; q = [k, k + 3, k + 1, k + 1, k + 3, k + 2]; II += q[::-1] if flip else q
        s.add(mat, PP, NN, UU, II); return P, N
    # ── 고리들을 이어 붙인다: rings = [(점 배열 n×3)...]
    # 고리들을 이어 붙인다. 앞뒤는 부피로 알아서 맞춘다 (flip 은 뚫린 모양의 안쪽 면을 그릴 때만)
    def loft(s, mat, rings, cap0=True, cap1=True, closed=True, flip=False):
        R = np.array(rings, float); m, n = R.shape[:2]
        if closed:
            q = np.concatenate([R, R[:, :1]], 1); o = R.reshape(-1, 3).mean(0); q = q - o; A0, B0, C0, D0 = q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]; vol = (np.cross(B0, C0) * A0).sum() + (np.cross(C0, D0) * A0).sum(); c0, c1 = q[0, :-1].mean(0), q[-1, :-1].mean(0); vol += (np.cross(q[0, 1:], q[0, :-1]) * c0).sum() + (np.cross(q[-1, :-1], q[-1, 1:]) * c1).sum(); inv = vol < 0; flip = inv if cap0 and cap1 else inv != flip
        R = np.concatenate([R, R[:, :1]], 1) if closed else R; w = R.shape[1]; P = R.reshape(-1, 3); i, j = np.meshgrid(np.arange(w - 1), np.arange(m - 1)); a = (j * w + i).ravel(); I = np.concatenate([np.stack([a, a + 1, a + w + 1], 1), np.stack([a, a + w + 1, a + w], 1)]); I = I[:, ::-1] if flip else I; N = vnorm(P, I)
        if closed:
            for r in range(m): q = nz(N[r * w] + N[r * w + w - 1]); N[r * w] = N[r * w + w - 1] = q
        lu = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R[m // 2], axis=0), axis=1))]); lv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2).mean(1))]); s.add(mat, P, N, np.stack([np.tile(lu, m), np.repeat(lv, w)], 1), I)
        for r, on, first in ((0, cap0, True), (m - 1, cap1, False)):
            if not on: continue
            q = R[r][:-1] if closed else R[r]; c = q.mean(0); k = np.arange(len(q)); f = np.stack([np.zeros(len(q), int), 1 + k, 1 + (k + 1) % len(q)], 1); f = f[:, ::-1] if first != flip else f; V = np.concatenate([[c], q]); nn = nz(np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]).sum(0)); ax = np.argmax(np.abs(nn)); s.add(mat, V, np.tile(nn, (len(q) + 1, 1)), np.delete(V, ax, 1), f)
    def mesh(s, mat, V, F, uv=None, N=None): V = np.asarray(V, float); N = vnorm(V, F) if N is None else N; s.add(mat, V, N, uvbox(V, N) if uv is None else uv, F)
    def light(s, x, y, z, col=(1, .8, .58), p=1.0, r=4.5, shade=False): q = s.st[-1] @ A(x, y, z, 1); s.lights.append(dict(p=[round(float(v), 3) for v in q[:3]], c=list(col), w=p, r=r, sh=int(shade)))
class _At:
    def __init__(s, m, x, y, z, ry, rx, rz, sc): s.m = m; s.M = tr(x, y, z) @ rot(ry, 1) @ rot(rx, 0) @ rot(rz, 2) @ np.diag([*(sc if hasattr(sc, '__len__') else (sc,) * 3), 1.0])
    def __enter__(s): s.m.st.append(s.m.st[-1] @ s.M); return s.m
    def __exit__(s, *a): s.m.st.pop()
def tr(x, y, z): M = np.eye(4); M[:3, 3] = x, y, z; return M
def rot(d, ax): a = math.radians(d); c, q = math.cos(a), math.sin(a); M = np.eye(4); i, j = [(1, 2), (2, 0), (0, 1)][ax]; M[i, i] = c; M[i, j] = -q; M[j, i] = q; M[j, j] = c; return M
def vnorm(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; n = np.cross(b - a, c - a); N = np.zeros_like(P); [np.add.at(N, F[:, i], n) for i in range(3)]; return nz(N)
def uvbox(P, N): a = np.argmax(np.abs(N), 1); return np.where((a == 1)[:, None], P[:, [0, 2]], np.where((a == 0)[:, None], P[:, [2, 1]], P[:, [0, 1]]))
_c = {}
def cube(m):
    """겉면을 m칸씩 나눈 정육면체 (꼭짓점을 공유)"""
    if m in _c: return _c[m]
    V, F = [], []; ix = {}; t = np.linspace(-1, 1, m + 1)
    def vid(p):
        k = tuple(np.round(p, 6))
        if k not in ix: ix[k] = len(V); V.append(p)
        return ix[k]
    for ax in range(3):
        for sg in (-1, 1):
            a, b = [(1, 2), (2, 0), (0, 1)][ax]
            if sg < 0: a, b = b, a
            g = np.zeros((m + 1, m + 1), int)
            for i in range(m + 1):
                for j in range(m + 1): p = [0, 0, 0]; p[ax] = sg; p[a] = t[i]; p[b] = t[j]; g[i, j] = vid(p)
            for i in range(m):
                for j in range(m): F += [[g[i, j], g[i + 1, j], g[i + 1, j + 1]], [g[i, j], g[i + 1, j + 1], g[i, j + 1]]]
    _c[m] = (np.array(V, float), np.array(F)); return _c[m]
def _h(i, j, k): h = (i * 374761393 + j * 668265263 + k * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffff) / 32767.5 - 1
def noise3(P):
    P = np.asarray(P, float); i = np.floor(P).astype(np.int64); f = P - i; f = f * f * (3 - 2 * f); r = 0
    for q in range(8): d = A(q & 1, q >> 1 & 1, q >> 2).astype(np.int64); w = np.prod(np.where(d, f, 1 - f), 1); r = r + w * _h(i[:, 0] + d[0], i[:, 1] + d[1], i[:, 2] + d[2])
    return r
def fbm3(P, o=3): r, a, t = 0, 1.0, 0; P = np.asarray(P, float); return sum((noise3(P * 2.03 ** k + 7.7 * k) * .5 ** k for k in range(o))) / (2 - .5 ** (o - 1))
def rrect(hx, hz, r, n=6):
    """둥근 네모의 점들 (반시계)"""
    o = []
    for cx, cz, a in ((hx - r, hz - r, 0), (-hx + r, hz - r, 90), (-hx + r, -hz + r, 180), (hx - r, -hz + r, 270)): o += [(cx + r * math.cos(math.radians(a + 90 * i / n)), cz + r * math.sin(math.radians(a + 90 * i / n))) for i in range(n + 1)]
    return o
def spline(pts, n=24, closed=False):
    """점들을 지나는 부드러운 곡선"""
    p = np.array(pts, float); m = len(p); o = []; seg = m if closed else m - 1
    for i in range(seg):
        g = (lambda k: p[k % m]) if closed else (lambda k: p[min(max(k, 0), m - 1)]); a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2); k = max(1, round(n / seg))
        for t in np.arange(k) / k: o.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: o.append(p[-1])
    return np.array(o)
def circ(r, n=24, y=0, cx=0, cz=0, a0=0, a1=360): t = np.radians(np.linspace(a0, a1, n, endpoint=a1 - a0 < 359.9)); return np.stack([cx + r * np.cos(t), np.full(len(t), y), cz + r * np.sin(t)], 1)
