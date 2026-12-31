# 집의 움직이지 않는 모양(벽, 바닥, 붙박이)을 쌓는 도구 모음
# 좌표: x 오른쪽, y 위, z 육지 쪽(바다는 -z). 단위는 미터.
# 큰 평면은 빛 그림(lightmap)을 받고, 작은 물건은 꼭짓점마다 빛을 받는다.
import json, math, struct
import numpy as np
from shapely.geometry import Polygon, MultiPolygon, GeometryCollection, box as rect
from shapely.ops import unary_union
import mapbox_earcut as earcut

DENS = 22.0          # 빛 그림 촘촘함 (1m에 몇 칸)
VEC = lambda *a: np.array(a, float)

def polys(g):
    if g is None or g.is_empty: return []
    if isinstance(g, Polygon): return [g] if g.area > 1e-5 else []
    return [q for p in g.geoms for q in polys(p)] if hasattr(g, 'geoms') else []

def rings(p):
    """덩어리의 바깥을 보게 도는 고리들: 바깥 고리는 시계방향, 구멍은 반시계방향."""
    out = []
    for k, r in enumerate([p.exterior] + list(p.interiors)):
        c = list(r.coords); out.append(c[::-1] if r.is_ccw == (k == 0) else c)
    return out

class Slots:
    """재질 자리. 방마다 벽, 바닥을 따로 바꿀 수 있게 이름을 붙인다."""
    def __init__(s): s.names = []; s.data = []
    def __call__(s, name, **k):
        if name in s.names:
            i = s.names.index(name)
            if k: s.data[i].update(k)
            return i
        d = dict(tex='plaster', tint='#ffffff', r=1.0, m=0.0, s=1.0, rot=0, e=0.0, ec='#ffffff', g='', edit='', room='')
        d.update(k); s.names.append(name); s.data.append(d); return len(s.names) - 1

class Part:
    def __init__(s): s.p = []; s.n = []; s.u = []; s.s = []; s.l = []; s.c = []; s.i = []; s.k = 0
    def add(s, p, n, u, sl, l, c, ix):
        m = len(p); s.p.append(np.asarray(p, float)); s.n.append(np.asarray(n, float)); s.u.append(np.asarray(u, float))
        s.s.append(np.full(m, sl)); s.l.append(np.asarray(l, float) if l is not None else np.zeros((m, 2))); s.c.append(np.full(m, c)); s.i.append(np.asarray(ix, int).reshape(-1, 3) + s.k); s.k += m
    def cat(s):
        if not s.p: return None
        return dict(p=np.concatenate(s.p), n=np.concatenate(s.n), u=np.concatenate(s.u), s=np.concatenate(s.s), l=np.concatenate(s.l), c=np.concatenate(s.c), i=np.concatenate(s.i))

class House:
    def __init__(s):
        s.slot = Slots(); s.ch = {}; s.charts = []; s.solids = []; s.lamps = []; s.glass = []; s.doors = []; s.walk = []; s.blk = []; s.info = {}
        s.key = ('site', 9); s.grp = 'out'; s.occ = True
    # 묶음: (구역 이름, 층, 가리개 여부)
    def chunk(s, key=None):
        k = (key or s.key) + (s.occ,)
        if k not in s.ch: s.ch[k] = (Part(), Part(), s.grp)
        return s.ch[k]
    def at(s, zone, level, grp=None):
        s.key = (zone, level); s.grp = grp or zone; return s
    def _uv(s, P, N, sl):
        d = s.slot.data[sl]
        if abs(N[1]) > .6: a, b = P[:, 0], P[:, 2]
        elif abs(N[0]) > abs(N[2]): a, b = P[:, 2] * np.sign(N[0]) * -1, P[:, 1]
        else: a, b = P[:, 0] * np.sign(N[2]), P[:, 1]
        if d['rot']: a, b = b, -a
        return np.stack([a, b], 1)
    # 평평한 면. O 원점, U V 축(법선은 UxV), 다각형은 (u,v) 미터
    def planar(s, sl, O, U, V, ps, dens=None, uv=None, vl=None, div=.45):
        if isinstance(sl, str): sl = s.slot(sl)
        O, U, V = VEC(*O), VEC(*U), VEC(*V); N = np.cross(U, V); N /= np.linalg.norm(N)
        ps = [q for p in (ps if isinstance(ps, list) else [ps]) for q in polys(p)]
        if not ps: return
        b = np.array([p.bounds for p in ps]); x0, y0, x1, y1 = b[:, 0].min(), b[:, 1].min(), b[:, 2].max(), b[:, 3].max()
        L, H = x1 - x0, y1 - y0; area = sum(p.area for p in ps); D = dens or DENS; lm, vt, _ = s.chunk()
        if vl or (vl is None and (min(L, H) < .13 or area < .12)):
            for p in ps:
                if len(p.exterior.coords) == 5 and not p.interiors and abs(p.area - (p.bounds[2] - p.bounds[0]) * (p.bounds[3] - p.bounds[1])) < 1e-6:
                    a0, b0, a1, b1 = p.bounds; nu, nv = max(1, math.ceil((a1 - a0) / div - 1e-6)), max(1, math.ceil((b1 - b0) / div - 1e-6))
                    gu, gv = np.meshgrid(np.linspace(a0, a1, nu + 1), np.linspace(b0, b1, nv + 1)); q = np.stack([gu.ravel(), gv.ravel()], 1)
                    ix = [];
                    for j in range(nv):
                        for i in range(nu): k = j * (nu + 1) + i; ix += [k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1]
                else: q, ix = s._tri(p)
                P = O + q[:, :1] * U + q[:, 1:] * V; vt.add(P, np.tile(N, (len(P), 1)), uv(P, q) if uv else s._uv(P, N, sl), sl, None, -1, ix)
            return
        w, h = max(2, int(round(L * D)) + 1), max(2, int(round(H * D)) + 1); c = len(s.charts); s.charts.append([w, h, s.grp])
        for p in ps:
            q, ix = s._tri(p); P = O + q[:, :1] * U + q[:, 1:] * V
            l = np.stack([(q[:, 0] - x0) / L * (w - 1) + .5, (q[:, 1] - y0) / H * (h - 1) + .5], 1)
            lm.add(P, np.tile(N, (len(P), 1)), uv(P, q) if uv else s._uv(P, N, sl), sl, l, c, ix)
    def _tri(s, p):
        rs = [np.array(p.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in p.interiors]; q = np.concatenate(rs)
        ix = earcut.triangulate_float64(q, np.cumsum([len(r) for r in rs]).astype(np.uint32)).reshape(-1, 3).astype(int)
        a, b, c = q[ix[:, 0]], q[ix[:, 1]], q[ix[:, 2]]; cr = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        ix[cr < 0] = ix[cr < 0][:, ::-1]; return q, ix[np.abs(cr) > 1e-10]
    # 바닥(위를 봄), 천장(아래를 봄)
    def floor(s, sl, g, y, **k): s.planar(sl, (0, y, 0), (0, 0, 1), (1, 0, 0), [Polygon([(b, a) for a, b in p.exterior.coords], [[(b, a) for a, b in r.coords] for r in p.interiors]) for p in polys(g)], **k)
    def ceil(s, sl, g, y, **k): s.planar(sl, (0, y, 0), (1, 0, 0), (0, 0, 1), polys(g), **k)
    # 서 있는 면: (x0,z0)->(x1,z1) 선에서 오른쪽을 본다
    def face(s, sl, x0, z0, x1, z1, y0, y1, cut=(), **k):
        L = math.hypot(x1 - x0, z1 - z0); g = rect(0, y0, L, y1)
        for c in cut: g = g.difference(c)
        s.planar(sl, (x0, 0, z0), ((x1 - x0) / L, 0, (z1 - z0) / L), (0, 1, 0), polys(g), **k)
    # 다각형을 위아래로 뽑은 덩어리 (x,z 평면)
    def slab(s, g, y0, y1, top=None, bot=None, side=None, dens=None):
        for p in polys(g):
            if top is not None: s.floor(top, p, y1, dens=dens)
            if bot is not None: s.ceil(bot, p, y0, dens=dens)
            if side is None: continue
            for c in rings(p):
                for (ax, az), (bx, bz) in zip(c[:-1], c[1:]):
                    if math.hypot(bx - ax, bz - az) > 1e-6: s.face(side, ax, az, bx, bz, y0, y1, dens=dens)
    # 모서리를 살짝 깎은 상자 (꼭짓점 빛)
    def box(s, sl, x0, x1, y0, y1, z0, z1, bev=0.0, div=.5, solid=False, skip='', uv=1):
        if isinstance(sl, str): sl = s.slot(sl)
        x0, x1 = min(x0, x1), max(x0, x1); y0, y1 = min(y0, y1), max(y0, y1); z0, z1 = min(z0, z1), max(z0, z1)
        if solid: s.solid(x0, x1, y0, y1, z0, z1)
        b = min(bev, (x1 - x0) * .45, (y1 - y0) * .45, (z1 - z0) * .45); lo, hi = VEC(x0, y0, z0), VEC(x1, y1, z1); _, vt, _ = s.chunk(); E = {}
        P, Nn, UVs, I = [], [], [], []; k = 0
        for ax in range(3):
            for sg in (-1, 1):
                nm = '-+'[sg > 0] + 'xyz'[ax]
                a, c = [(1, 2), (2, 0), (0, 1)][ax]
                if sg < 0: a, c = c, a
                la, lc = hi[a] - lo[a] - 2 * b, hi[c] - lo[c] - 2 * b; na, nc = max(1, math.ceil(la / div - 1e-6)), max(1, math.ceil(lc / div - 1e-6))
                ga, gc = np.meshgrid(np.linspace(lo[a] + b, hi[a] - b, na + 1), np.linspace(lo[c] + b, hi[c] - b, nc + 1)); q = np.zeros((ga.size, 3)); q[:, a] = ga.ravel(); q[:, c] = gc.ravel(); q[:, ax] = hi[ax] if sg > 0 else lo[ax]
                n = np.zeros(3); n[ax] = sg
                if b > 0:
                    for t, idx in ((( a, 0), np.arange(nc + 1) * (na + 1)), ((a, 1), np.arange(nc + 1) * (na + 1) + na), ((c, 0), np.arange(na + 1)), ((c, 1), np.arange(na + 1) + nc * (na + 1))): E[(ax, sg, t[0], t[1])] = (idx + k, q[idx])
                P.append(q); Nn.append(np.tile(n, (len(q), 1))); UVs.append(s._uv(q, n, sl))
                if nm not in skip:
                    for j in range(nc):
                        for i in range(na): m = k + j * (na + 1) + i; I += [m, m + 1, m + na + 2, m, m + na + 2, m + na + 1]
                k += len(q)
        P = np.concatenate(P); Nn = np.concatenate(Nn); UVs = np.concatenate(UVs)
        if b > 0:  # 모서리 띠와 귀퉁이
            for ax in range(3):
                for sg in (-1, 1):
                    for bx in range(ax + 1, 3):
                        for tg in (-1, 1):
                            A, qa = E[(ax, sg, bx, int(tg > 0))]; B, qb = E[(bx, tg, ax, int(sg > 0))]
                            r = 3 - ax - bx; A = A[np.argsort(qa[:, r])]; B = B[np.argsort(qb[:, r])]; m = min(len(A), len(B))
                            if len(A) != len(B): A = A[[0, -1]]; B = B[[0, -1]]; m = 2
                            want = np.zeros(3); want[ax] = sg; want[bx] = tg
                            for i in range(m - 1):
                                t = [A[i], A[i + 1], B[i + 1]]; t2 = [A[i], B[i + 1], B[i]]
                                if np.dot(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]), want) < 0: t = t[::-1]; t2 = t2[::-1]
                                I += t + t2
            for sx in (-1, 1):
                for sy in (-1, 1):
                    for sz in (-1, 1):
                        def cor(ax, sg, f):
                            a, c = [q for q in range(3) if q != ax]; A, qa = E[(ax, sg, a, int(f[a] > 0))]; i = np.argmin(np.abs(qa[:, c] - (hi[c] - b if f[c] > 0 else lo[c] + b))); return A[i]
                        f = (sx, sy, sz); t = [cor(0, sx, f), cor(1, sy, f), cor(2, sz, f)]
                        if np.dot(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]), VEC(*f)) < 0: t = t[::-1]
                        I += t
        vt.add(P, Nn, UVs * uv, sl, None, -1, I)
    # 아무 모양 (꼭짓점 빛)
    def mesh(s, sl, P, N, U, I):
        if isinstance(sl, str): sl = s.slot(sl)
        s.chunk()[1].add(P, N, U, sl, None, -1, I)
    # 둥근 막대
    def rod(s, sl, a, b, r, seg=10, r2=None, cap=True, div=.6):
        a, b = VEC(*a), VEC(*b); r2 = r if r2 is None else r2; d = b - a; L = np.linalg.norm(d); d /= L; t = VEC(0, 1, 0) if abs(d[1]) < .9 else VEC(1, 0, 0); u = np.cross(t, d); u /= np.linalg.norm(u); v = np.cross(d, u); n = max(1, math.ceil(L / div)); P, N, U, I = [], [], [], []
        for j in range(n + 1):
            for i in range(seg + 1): q = i / seg * 2 * math.pi; e = u * math.cos(q) + v * math.sin(q); P.append(a + d * L * j / n + e * (r + (r2 - r) * j / n)); N.append(e); U.append((q * r, L * j / n))
        for j in range(n):
            for i in range(seg): k = j * (seg + 1) + i; I += [k, k + 1, k + seg + 2, k, k + seg + 2, k + seg + 1]
        if cap:
            for q, e, f, rr in ((a, -d, 1, r), (b, d, 0, r2)):
                k = len(P); P.append(q); N.append(e); U.append((0, 0))
                for i in range(seg + 1): t = i / seg * 2 * math.pi; w = u * math.cos(t) + v * math.sin(t); P.append(q + w * rr); N.append(e); U.append((math.cos(t) * rr, math.sin(t) * rr))
                for i in range(seg): I += [k, k + 2 + i, k + 1 + i] if f else [k, k + 1 + i, k + 2 + i]
        s.mesh(sl, P, N, U, I)
    # 돌려 깎은 모양: prof [(반지름, 높이)...]
    def lathe(s, sl, x, y, z, prof, seg=20, sharp=()):
        pr = np.array(prof, float); P, N, U, I = [], [], [], []; run = 0
        for j in range(len(pr) - 1):
            (r0, h0), (r1, h1) = pr[j], pr[j + 1]; t = VEC(h1 - h0, -(r1 - r0)); t /= max(1e-9, np.linalg.norm(t))
            def nn(k):
                if k <= 0 or k >= len(pr) - 1 or k in sharp: return t
                a, b, c = pr[k - 1], pr[k], pr[k + 1]; q = VEC(b[1] - a[1], -(b[0] - a[0])); w = VEC(c[1] - b[1], -(c[0] - b[0])); q /= max(1e-9, np.linalg.norm(q)); w /= max(1e-9, np.linalg.norm(w)); m = q + w; return m / max(1e-9, np.linalg.norm(m)) if q @ w > .4 else t
            n0, n1 = nn(j), nn(j + 1); L = math.hypot(r1 - r0, h1 - h0); k = len(P)
            for i in range(seg + 1):
                q = i / seg * 2 * math.pi; c, d = math.cos(q), math.sin(q)
                P += [(x + r0 * c, y + h0, z + r0 * d), (x + r1 * c, y + h1, z + r1 * d)]; N += [(n0[0] * c, n0[1], n0[0] * d), (n1[0] * c, n1[1], n1[0] * d)]; U += [(q * max(r0, r1), run), (q * max(r0, r1), run + L)]
            for i in range(seg): a = k + i * 2; I += [a, a + 1, a + 3, a, a + 3, a + 2]
            run += L
        s.mesh(sl, P, N, U, I)
    def solid(s, x0, x1, y0, y1, z0, z1): s.solids.append([round(v, 3) for v in (min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1))])
    # 전등. 방향이 있으면 아래로 모으는 빛(조리개 cos^n), 없으면 사방 빛
    def lamp(s, x, y, z, col, power, r=.05, d=None, n=2.0, grp=None, u=None, v=None):
        s.lamps.append(dict(p=[x, y, z], c=list(col), w=power, r=r, d=d, n=n, g=grp or s.grp, u=u, v=v))

# 빛 그림 조각들을 한 장에 채운다
def pack(ch, W, pad=2):
    o = sorted(range(len(ch)), key=lambda i: (-ch[i][1], -ch[i][0])); pos = [None] * len(ch); sky = [(0, 0, W)]; H = 0
    for i in o:
        w, h = ch[i][0] + pad * 2, ch[i][1] + pad * 2; best = None
        for k in range(len(sky)):
            x = sky[k][0]
            if x + w > W: break
            y = 0; j = k; r = w
            while r > 0: y = max(y, sky[j][1]); r -= sky[j][2] - (x - sky[j][0] if j == k else 0); j += 1
            if best is None or (y + h, x) < best[:2]: best = (y + h, x, y, k)
        top, x, y, k = best; pos[i] = (x + pad, y + pad); H = max(H, top); ns = []; done = False
        for (sx, sy, sw) in sky:
            e = sx + sw
            if e <= x or sx >= x + w: ns.append((sx, sy, sw)); continue
            if sx < x: ns.append((sx, sy, x - sx))
            if not done: ns.append((x, top, w)); done = True
            if e > x + w: ns.append((x + w, sy, e - x - w))
        m = [];
        for t in ns:
            if m and m[-1][1] == t[1]: m[-1] = (m[-1][0], t[1], m[-1][2] + t[2])
            else: m.append(t)
        sky = m
    return pos, H
