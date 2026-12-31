# 땅: 바닷가 둑, 모래밭, 갯바위, 뒤편 들. 높이 함수와 그물, 바위
import numpy as np, math
SEA = -5.2
def _h(i, j, s): h = (i * 374761393 + j * 668265263 + s * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffff) / 65535
_hv = np.vectorize(_h)
def vn(x, z, s=0):
    i, j = np.floor(x).astype(np.int64), np.floor(z).astype(np.int64); u, v = x - i, z - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
    a, b, c, d = _hv(i, j, s), _hv(i + 1, j, s), _hv(i, j + 1, s), _hv(i + 1, j + 1, s); return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
def fbm(x, z, s=0, o=4):
    r, a, t = 0, 1.0, 0
    for k in range(o): r = r + a * vn(x, z, s + k * 7); t += a; a *= .5; x, z = x * 2.03 + 11.3, z * 2.03 + 5.1
    return r / t * 2 - 1
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def height(x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)); ax = np.abs(x)
    bank = -15.7 + 6.2 * sm(15.2, 20, ax) + fbm(x * .07, x * 0 + 3.3, 5) * 1.6 * sm(16, 24, ax)      # 둑의 윗선
    shore = -43 + .0021 * x * x + fbm(x * .03, x * 0, 9) * 3                                          # 물가 선
    head = sm(58, 92, ax)                                                                             # 양쪽 갯바위 곶
    t = bank - z; w = np.maximum(bank - shore, 6)
    land = -.12 + fbm(x * .05, z * .05, 2) * .55 * sm(4, 26, np.maximum(ax - 34, 0) + np.maximum(z - 32, 0)) + .035 * np.maximum(z - 40, 0) * sm(40, 80, z) + 2.6 * sm(38, 120, ax) + fbm(x * .02, z * .02, 21) * 2.2 * sm(40, 110, np.maximum(ax - 30, np.maximum(z - 34, 0)))
    land = land + (fbm(x * .0019, z * .0019, 55, 5) * 34 + 10) * sm(260, 1000, z) + (fbm(x * .006, z * .006, 63, 4) * 7) * sm(130, 420, z + np.maximum(ax - 120, 0) * .4)
    drop = -2.35 * sm(-.4, 4.6, t) + -.55 * sm(3, 10, t)
    s = np.clip((t - 4) / np.maximum(w - 4, 4), 0, None); beach = drop + (SEA + .12 + 2.9) * np.minimum(s, 1.0) ** 1.12 - 1.4 * sm(1, 1.7, s) - .055 * np.maximum(t - w * 1.5, 0)
    y = np.where(t < 0, land, land * (1 - sm(0, 8, t)) + beach + fbm(x * .11, z * .11, 31) * .16 * sm(3, 9, t))
    rk = fbm(x * .09, z * .09, 41, 5); y = y + head * (2.6 + rk * 2.6) * sm(-14, 6, t) * (1 - sm(w * 1.25, w * 1.7 + 6, t))
    pit = sm(0, .8, np.minimum(np.minimum(x + 30.6, 34.6 - x), np.minimum(z + 8.0, 31.4 - z))); y = y - .4 * pit * (t < 0)
    under = (ax < 15.4) & (z > -16.4) & (z < -7); return np.where(under & (z > -15.6), np.minimum(y, -2.6), y)
def grid():
    def ax(a, b, d, lo, hi, n):
        m = np.arange(a, b + 1e-6, d); f = lambda q, n: (np.cumsum(np.geomspace(1, q / 18, n)) / np.geomspace(1, q / 18, n).sum() * q); return np.concatenate([(a - f(a - lo, n))[::-1], m, b + f(hi - b, n)])
    xs = ax(-44, 46, 1.0, -2300, 2300, 32); zs = np.concatenate([ax(-58, 34, 1.0, -120, 230, 12)[:12], ax(-58, 34, 1.0, -120, 2700, 36)[36:]]); X, Z = np.meshgrid(xs, zs); Y = height(X, Z); return xs, zs, X, Y, Z
def terrain():
    xs, zs, X, Y, Z = grid(); e = .35; N = np.stack([height(X - e, Z) - height(X + e, Z), np.full_like(X, 2 * e), height(X, Z - e) - height(X, Z + e)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); nx, nz = len(xs), len(zs)
    i = np.arange((nz - 1) * (nx - 1)); r, c = i // (nx - 1), i % (nx - 1); a = r * nx + c; I = np.concatenate([np.stack([a, a + nx, a + 1], 1), np.stack([a + 1, a + nx, a + nx + 1], 1)])
    P = np.stack([X, Y, Z], -1).reshape(-1, 3); m = P[I].mean(1); inside = (m[:, 0] > -30) & (m[:, 0] < 34) & (m[:, 2] > -7.6) & (m[:, 2] < 30.8); under = (np.abs(m[:, 0]) < 14.4) & (m[:, 2] > -15) & (m[:, 2] <= -7.6); I = I[~(inside | under)]
    u, v = np.unique(I, return_inverse=True); return P[u], N.reshape(-1, 3)[u], P[u][:, [0, 2]], v.reshape(-1, 3)
def ico(n):
    t = (1 + 5 ** .5) / 2; V = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float); V /= np.linalg.norm(V[0])
    F = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    for _ in range(n):
        E = {}; V = list(V); G = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in E: m = V[a] + V[b]; V.append(m / np.linalg.norm(m)); E[k] = len(V) - 1
            return E[k]
        for a, b, c in F: x, y, z = mid(a, b), mid(b, c), mid(c, a); G += [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]
        V, F = np.array(V), np.array(G)
    return V, F
def rock(seed, n=3):
    """갯바위 하나: 둥근 덩어리를 평면들로 깎고 울퉁불퉁하게"""
    rs = np.random.RandomState(seed); V, F = ico(n); P = V.copy(); s = np.array([1, .62 + rs.rand() * .3, .75 + rs.rand() * .3])
    for _ in range(9 + rs.randint(5)): d = rs.randn(3); d[1] = abs(d[1]) * .7; d /= np.linalg.norm(d); k = .62 + rs.rand() * .28; e = P @ d - k; P = P - np.outer(np.maximum(e, 0), d) * .93
    q = P * 2.3 + seed * 3.7; b = fbm(q[:, 0] + q[:, 1] * .7, q[:, 2] - q[:, 1] * .6, seed, 4); P = P * (1 + b * .10)[:, None] * s
    a = P[F]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); N = np.zeros_like(P); [np.add.at(N, F[:, i], fn) for i in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True); return P, N, F

# ═════════ 집 밖 풍경: 돌담 밭, 귤밭, 삼나무 방풍림, 숲 (셰이더 fields() 와 같은 식을 쓴다) ═════════
def warp(x, z): return .9523 * x + .3051 * z + 5 * np.sin(z * .021 + 1.3) + 6 * np.sin(x * .013), -.3051 * x + .9523 * z + 5 * np.sin(x * .019 + .7)
def unwarp(u, v):
    x, z = .9523 * u - .3051 * v, .3051 * u + .9523 * v
    for _ in range(14): a, b = warp(x, z); du, dv = u - a, v - b; x, z = x + .9523 * du - .3051 * dv, z + .3051 * du + .9523 * dv
    return x, z
hsh = lambda i, j: np.mod(.5 + i * .75487767 + j * .56984029, 1)
road = lambda x, z: np.minimum(np.where((z > 28) & (z < 76 + .0012 * x * x), np.abs(x - 18.8), 1e9), np.abs(z - 74 - .0012 * x * x) / np.sqrt(1 + (.0024 * x) ** 2))
wood = lambda x, z: np.sin(x * .0061 + 1.7 * np.sin(z * .0043)) * np.sin(z * .0052 + 1.3 * np.sin(x * .0037) + .8)
def far_trees():   # [x, y, z, 키, 종류(0 삼나무, 1 해송, 2 넓은잎, 3 귤) + 밝기]
    rs = np.random.RandomState(11); T = []
    def put(x, z, h, k, gap=4.5):
        x, z, h = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float), np.asarray(h, float)); ok = (np.maximum(np.maximum(-35 - x, x - 39), z - 36) > 0) & (road(x, z) > gap) & (z > 6 + rs.random_sample(x.shape) * 6); x, z, h = x[ok], z[ok], h[ok]
        if len(x): T.append(np.stack([x, height(x, z) - (h * .15 if k == 3 else .1 + h * .025), z, h, k + .98 * rs.rand(len(x))], 1))
    for j in range(-9, 16):
        for i in range(-14, 15):
            h = hsh(i, j); u0 = (i - .37 * j) * 52; v0 = j * 36; X, Z = unwarp(np.array([u0 + 26.]), np.array([v0 + 18.])); r = math.hypot(X[0], Z[0] - 10)
            if r > 460: continue
            q1, q2 = np.mod(h * 7.31 + .13, 1), np.mod(h * 13.7 + .41, 1); st = 2.2 if r < 200 else 3.4
            if q1 < .26: n = int(50 / st); a = np.arange(n) * st + 1.5; x, z = unwarp(u0 + a + rs.rand(n) * .5, v0 + .9 + rs.rand(n) * .5); put(x, z, 7.5 + rs.rand(n) * 2.2, 0)
            elif q1 < .5: n = rs.randint(2, 5); x, z = unwarp(u0 + rs.rand(n) * 50, np.full(n, v0 + 1.)); put(x, z, 4.5 + rs.rand(n) * 3.5, 2 if q1 < .4 else 1)
            if q2 < .2: n = int(34 / st); a = np.arange(n) * st + 1.2; x, z = unwarp(np.full(n, u0 + .9), v0 + a + rs.rand(n) * .5); put(x, z, 7.2 + rs.rand(n) * 2.2, 0)
            elif q2 < .4: n = rs.randint(1, 4); x, z = unwarp(np.full(n, u0 + 1.), v0 + rs.rand(n) * 34); put(x, z, 4.5 + rs.rand(n) * 3.5, 2 if q2 < .32 else 1)
            if h >= .80 and r < 330:
                a, b = np.meshgrid(np.arange(4, 50, 4.9), np.arange(3.6, 34, 4.4)); a = a.ravel() + rs.rand(a.size) * .7; b = b.ravel() + rs.rand(b.size) * .7; x, z = unwarp(u0 + a, v0 + b); put(x, z, 2.5 + rs.rand(a.size) * .7, 3)
    n = 60000; x = (rs.rand(n) - .5) * 3600; z = 240 + rs.rand(n) ** 1.3 * 1900; k = (wood(x, z) > .10) & (rs.rand(n) < .055 * np.clip(700 / np.hypot(x, z), .35, 1.6)); x, z = x[k], z[k]; c = rs.rand(len(x)); put(x[c < .5], z[c < .5], 9 + rs.rand((c < .5).sum()) * 5 + z[c < .5] * .004, 2); put(x[c >= .5], z[c >= .5], 9 + rs.rand((c >= .5).sum()) * 5 + z[c >= .5] * .004, 1)
    return np.concatenate(T).astype(np.float32)
