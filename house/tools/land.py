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
    drop = -2.35 * sm(-.4, 4.6, t) + -.55 * sm(3, 10, t)
    s = np.clip((t - 4) / np.maximum(w - 4, 4), 0, None); beach = drop + (SEA + .12 + 2.9) * np.minimum(s, 1.0) ** 1.12 - 1.4 * sm(1, 1.7, s) - .055 * np.maximum(t - w * 1.5, 0)
    y = np.where(t < 0, land, land * (1 - sm(0, 8, t)) + beach + fbm(x * .11, z * .11, 31) * .16 * sm(3, 9, t))
    rk = fbm(x * .09, z * .09, 41, 5); y = y + head * (2.6 + rk * 2.6) * sm(-14, 6, t) * (1 - sm(w * 1.25, w * 1.7 + 6, t))
    pit = sm(0, .8, np.minimum(np.minimum(x + 30.6, 34.6 - x), np.minimum(z + 8.0, 31.4 - z))); y = y - .4 * pit * (t < 0)
    under = (ax < 15.4) & (z > -16.4) & (z < -7); return np.where(under & (z > -15.6), np.minimum(y, -2.6), y)
def grid():
    def ax(a, b, d, lo, hi, n):
        m = np.arange(a, b + 1e-6, d); f = lambda q, n: (np.cumsum(np.geomspace(1, 9, n)) / np.geomspace(1, 9, n).sum() * q); return np.concatenate([(a - f(a - lo, n))[::-1], m, b + f(hi - b, n)])
    xs = ax(-44, 46, 1.0, -240, 240, 20); zs = ax(-58, 34, 1.0, -120, 230, 20); X, Z = np.meshgrid(xs, zs); Y = height(X, Z); return xs, zs, X, Y, Z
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
