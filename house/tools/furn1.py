# 가구 1: 거실, 식당, 주방, 현관, 서재
import os
from mk import *
ALL = []
def model(name, ko, cat='', **k): m = Model(name, ko, cat, **k); ALL.append(m); return m
CD = os.environ.get('CLOTH', 'cl')
def trim(V, F, U, y):   # 높이 y 에서 가위로 자른 듯 곧게 자른다
    V, U, F = [list(map(tuple, a)) for a in (V, U, F)]; o = []; ed = {}
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in ed: t = (y - V[k[0]][1]) / (V[k[1]][1] - V[k[0]][1]); V.append(tuple(p + (q - p) * t for p, q in zip(V[k[0]], V[k[1]]))); U.append(tuple(p + (q - p) * t for p, q in zip(U[k[0]], U[k[1]]))); ed[k] = len(V) - 1
        return ed[k]
    for t in F:
        up = [V[i][1] > y for i in t]; n = sum(up)
        if n == 3: o.append(t)
        elif n == 1: i = up.index(True); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; o.append((a, cut(a, b), cut(a, c)))
        elif n == 2: i = up.index(False); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; p, q = cut(a, b), cut(a, c); o += [(p, b, c), (p, c, q)]
    par = list(range(len(V)))   # 떨어져 나간 조각은 버린다
    def r(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a, b, c in o: par[r(a)] = r(b); par[r(b)] = r(c)
    from collections import Counter; k = Counter(r(t[0]) for t in o).most_common(1)[0][0]; o = [t for t in o if r(t[0]) == k]; us = sorted({i for t in o for i in t}); mp = {i: j for j, i in enumerate(us)}; return np.array([V[i] for i in us]), np.array([[mp[i] for i in t] for t in o]), np.array([U[i] for i in us])
def cloth(m, mat, n, x=0, y=0, z=0, hem=0, **k):
    d = np.load(f'{CD}/cl_{n}.npz'); V, F, U = d['V'], d['F'], d['U']
    if hem: V, F, U = trim(V, F, U, hem)
    with m.at(x, y, z, **k): m.mesh(mat, V, F, U)
def pil(m, mat, kind, x, y, z, ry=0, rx=0, rz=0, sc=1):  # 쿠션 하나 (세워서 기댐: 앞면이 +z)
    cloth(m, mat, 'pillow' + kind, x, y, z, ry=ry, rx=rx, rz=rz, sc=sc)
def legs(m, mat, w, d, h, r=.018, r2=.012, y=0, inx=0, out=0, seg=12):
    for a in (-1, 1):
        for b in (-1, 1): m.rod(mat, (a * (w / 2 + out), y, b * (d / 2 + out)), (a * (w / 2 - inx), y + h, b * (d / 2 - inx)), r2, r, seg=seg)
BOOK = ['#7c3b2e', '#26384a', '#d9cfbb', '#50614e', '#b98a3e', '#1f1f22', '#8d8478', '#a65a3a', '#e8e2d4', '#36505a']
def books(m, x0, x1, y, z0, dep=.17, seed=0, hmin=.19, hmax=.27, fill=1.0):
    """책장 한 칸을 책으로 채운다 (앞이 +z)"""
    rs = np.random.RandomState(seed); x = x0
    while x < x0 + (x1 - x0) * fill - .02:
        t = .016 + rs.rand() * .032; h = hmin + rs.rand() * (hmax - hmin); d = dep * (.78 + rs.rand() * .22); c = rs.randint(10); x2 = min(x + t, x1)
        if x2 - x < .012: break
        s = m.slot('book%d' % c, tint=BOOK[c], r=.7); m.box(s, x + .0008, x2 - .0008, y, y + h, z0 - d, z0, r=0, skip='-y-z'); m.box('paper', x + .002, x2 - .002, y + .002, y + h + .0005, z0 - d + .002, z0 - .004, r=0, skip='-y+z-z-x+x'); x = x2
        if rs.rand() < .05: x += .03
def stack(m, x, y, z, n=3, seed=0, ry=0):  # 눕혀 쌓은 책
    rs = np.random.RandomState(seed); w, d = .27, .20
    for i in range(n):
        t = .02 + rs.rand() * .02; c = rs.randint(10)
        with m.at(x, y, z, ry=ry + rs.rand() * 14 - 7): s = m.slot('book%d' % c, tint=BOOK[c], r=.6); m.box(s, -w / 2, w / 2, 0, .003, -d / 2, d / 2, r=.001); m.box(s, -w / 2, w / 2, t - .003, t, -d / 2, d / 2, r=.001); m.box(s, -w / 2, -w / 2 + .003, 0, t, -d / 2, d / 2, r=.001); m.box('paper', -w / 2 + .002, w / 2 - .004, .002, t - .002, -d / 2 + .004, d / 2 - .004, r=.001)
        y += t; w -= .02 * rs.rand(); d -= .015 * rs.rand()
    return y
def smooth(P, ang=52, n=4):   # 돌려 깎는 윤곽: 완만한 곳은 곡선으로, 꺾인 곳은 그대로
    P = [A(*p) for p in P]; O = [P[0]]; tn = lambda i: 0 < i < len(P) - 1 and nz(P[i] - P[i - 1]) @ nz(P[i + 1] - P[i]) > math.cos(math.radians(ang))
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]; L = np.linalg.norm(b - a)
        if L < .012 or not (tn(i) or tn(i + 1)): O.append(b); continue
        t0 = nz(P[i + 1] - P[i - 1]) * L if tn(i) else None; t1 = nz(P[i + 2] - P[i]) * L if tn(i + 1) else None; t0 = (b - a) * 1.5 - t1 * .5 if t0 is None else t0; t1 = (b - a) * 1.5 - t0 * .5 if t1 is None else t1
        for k in range(1, n + 1): t = k / n; O.append((2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * t0 + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * t1)
    return [tuple(p) for p in O]
def vase(m, mat, kind=0, x=0, y=0, z=0, sc=1, seg=32):
    P = [[(0, 0), (.055, 0), (.06, .006), (.105, .06), (.138, .13), (.142, .17), (.125, .235), (.08, .275), (.062, .288), (.064, .30), (.058, .30), (.055, .285), (.06, .26), (0, .25)],   # 달항아리
         [(0, 0), (.05, 0), (.055, .008), (.075, .08), (.08, .16), (.06, .25), (.03, .31), (.026, .36), (.034, .385), (.028, .385), (.022, .36), (.02, .30), (0, .3)],
         [(0, 0), (.06, 0), (.065, .006), (.066, .24), (.062, .25), (.058, .25), (.057, .03), (0, .03)], [(0, 0), (.045, 0), (.05, .01), (.09, .05), (.1, .1), (.085, .16), (.05, .19), (.05, .215), (.062, .23), (.056, .23), (.044, .212), (.04, .18), (0, .17)]][kind]
    with m.at(x, y, z, sc=sc): m.lathe(mat, smooth(P), seg=seg, crease=50)
def bowl(m, mat, r, h, x=0, y=0, z=0, seg=32, t=.006): m.lathe(mat, [(0, 0), (r * .42, 0), (r * .45, .004), (r * .82, h * .45), (r, h), (r - t, h), (r * .80 - t, h * .5), (r * .4, .012), (0, .010)], x, y, z, seg, crease=50)
def leafs(m, mat, base, tip, w, bend=.25, cup=.15, n=5, up=None, wav=0):
    """잎 한 장: 밑동에서 끝까지 휘는 얇은 면 (양면)"""
    a, b = A(*base), A(*tip); d = b - a; L = np.linalg.norm(d); t = d / L; s = np.cross(t, up if up is not None else A(0, 1, 0)); s = nz(s) if np.linalg.norm(s) > 1e-6 else A(1, 0, 0); q = np.cross(s, t); P, F, U = [], [], []
    for i in range(n + 1):
        u = i / n; ww = w * (math.sin(math.pi * min(1, u * .92 + .06)) ** .8) * (1 - .25 * u); c = a + d * u + q * (bend * L * (u - u * u * 1.35)); wz = wav * math.sin(u * 14)
        for k, sx in enumerate((-1, 0, 1)): P.append(c + s * sx * ww / 2 + q * (abs(sx) * cup * ww + wz * sx)); U.append((u * L, sx * ww))
    for i in range(n):
        for k in range(2): e = i * 3 + k; F += [[e, e + 1, e + 4], [e, e + 4, e + 3]]
    P = np.array(P); F = np.array(F); N = vnorm(P, F); N = np.where((N @ q)[:, None] < 0, -N, N); fl = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ q < 0; F = F[:, ::-1] if fl else F; m.add(mat, P, N, U, F); m.add(mat, P - q * .0008, -N, U, F[:, ::-1])
# ═════════ 소파와 의자 ═════════
def sofabody(m, f, W, D, al, ar, n, sh=.43, seed=0, xl=None, back=True, bd=.17):
    aw = .19; x0, x1 = -W / 2 + (aw if al else 0), W / 2 - (aw if ar else 0); m.box('black', -W / 2 + .07, W / 2 - .07, 0, .07, -D / 2 + .07, D / 2 - .10); m.cush(f, -W / 2, W / 2, .06, .27, -D / 2, D / 2 - .02, r=.03, puff=0, wr=.0015, m=9)
    if back: m.cush(f, -W / 2, W / 2, .2, .67, -D / 2, -D / 2 + bd, r=.05, puff=.008, m=11, seed=seed)
    for on, a in ((al, -W / 2), (ar, W / 2 - aw)):
        if on: m.cush(f, a, a + aw, .2, .57, -D / 2 + .002, D / 2 - .022, r=.055, puff=.008, m=10, seed=seed + a)
    w = (x1 - x0) / n
    for i in range(n):
        m.cush(f, x0 + i * w + .004, x0 + (i + 1) * w - .004, .25, sh, -D / 2 + .15, D / 2 + .01, r=.05, puff=.02, wr=.005, seed=seed + i * 3, sag=.012, m=10, pipe=None)
        if back:
            with m.at(x0 + (i + .5) * w, sh - .015, -D / 2 + bd + .125, rx=-12): m.cush(f, -w / 2 + .008, w / 2 - .008, 0, .41, -.10, .10, r=.07, puff=.035, wr=.008, seed=seed + 7 + i, m=10)
m = model('sofa3', '모듈 소파', '소파', w=2.9); f = m.slot('fab', 'boucle', edit='천', tint='#ded5c5'); sofabody(m, f, 2.9, 1.0, 1, 1, 3); p1 = m.slot('cush1', 'linen', edit='쿠션', tint='#8a5a40'); p2 = m.slot('cush2', 'linen', edit='쿠션 2', tint='#5e6a60'); pil(m, p1, 'a', -1.03, .66, -.02, rx=72, ry=14); pil(m, p2, 'r', -.72, .57, .10, rx=68, ry=-6); pil(m, p2, 'a', 1.02, .66, -.02, rx=72, ry=-16)
m = model('chaise', '긴 카우치', '소파', w=1.05); f = m.slot('fab', 'boucle', edit='천', tint='#ded5c5'); sofabody(m, f, 1.05, 1.75, 0, 0, 1); p1 = m.slot('cush1', 'linen', edit='쿠션', tint='#8a5a40'); pil(m, p1, 'b', .05, .64, -.42, rx=70, ry=8)
m = model('sofa2', '2인 가죽 소파', '소파', w=1.9); f = m.slot('fab', 'leather', edit='가죽', tint='#8a5636'); W, D = 1.9, .9; legs(m, 'black', W - .2, D - .2, .14, .016, .011); m.box('walnut', -W / 2 + .04, W / 2 - .04, .13, .17, -D / 2 + .04, D / 2 - .05, r=.006)
for i in (-1, 1): m.cush(f, i * .02 if i > 0 else -.77, .77 if i > 0 else -.02, .17, .44, -D / 2 + .15, D / 2 - .01, r=.045, puff=.018, wr=.005, seed=i + 3, sag=.012, m=10, pipe=(1, f, .006)); m.cush(f, i * .77 if i > 0 else -.95, .95 if i > 0 else -.77, .15, .60, -D / 2 + .02, D / 2 - .03, r=.05, puff=.01, m=9, seed=i)
for i in (-1, 1):
    with m.at(i * .385, .42, -D / 2 + .19, rx=-13): m.cush(f, -.375, .375, 0, .42, -.09, .09, r=.06, puff=.03, wr=.007, seed=i + 9, m=10, pipe=None)
m.cush(f, -.95, .95, .15, .62, -D / 2, -D / 2 + .13, r=.04, puff=.004, m=9)
m = model('barrel', '둥근 안락의자', '의자'); f = m.slot('fab', 'boucle', edit='천', tint='#e6ddcc'); m.cyl('walnut', 0, .0, .06, 0, .27, seg=36); 
def ring_(t, ri, ro, y0, y1): c, s = math.cos(t), math.sin(t); k = (y1 - y0) / 2; q = [((ri + ro) / 2 + (ro - ri) / 2 * math.copysign(abs(math.cos(a)) ** .55, math.cos(a)), (y0 + y1) / 2 + k * math.copysign(abs(math.sin(a)) ** .55, math.sin(a))) for a in np.linspace(0, 2 * math.pi, 18, endpoint=False)]; return [(r * c, y, r * s) for r, y in q]
rr = []
for i in range(33): u = i / 32; a = math.radians(-28 - 304 * u + 270 - 90 + 28 + 152 + 0); a = math.radians(30 - 240 * u); e = math.sin(math.pi * u) ** .45; rr.append(ring_(a, .255 + .02 * (1 - e), .40, .10, .47 + .26 * e))
rr = [np.array(rr[0]).mean(0) * .35 + np.array(rr[0]) * .65] + rr + [np.array(rr[-1]).mean(0) * .35 + np.array(rr[-1]) * .65]; m.loft(f, rr, flip=True); V, F = cube(10); q = V.copy(); r2 = np.maximum(np.abs(V[:, 0]), np.abs(V[:, 2])); l = np.hypot(V[:, 0], V[:, 2]) + 1e-9; q[:, 0] = V[:, 0] / l * r2 * .285; q[:, 2] = V[:, 2] / l * r2 * .285 + .035; e = np.maximum(0, r2 - .55) / .45; q[:, 1] = .28 + V[:, 1] * (.17 * np.sqrt(np.maximum(0, 1 - e ** 3 * .75))) + np.where(V[:, 1] > .9, .012 * (1 - r2 ** 2), 0); m.mesh(f, q, F)
m = model('lounge', '라운지 의자', '의자'); w_ = m.slot('wood', 'walnut', edit='나무'); f = m.slot('fab', 'leatherb', edit='가죽')
def shell(m, w, prof, th, mat, cu, puff=0, n=14, ws=None):
    p = spline(prof, 16); L = len(p) - 1
    def g(u, v): i = np.clip(v * L, 0, L - 1e-6); k = i.astype(int); t = i - k; y = p[k, 0] * (1 - t) + p[k + 1, 0] * t; z = p[k, 1] * (1 - t) + p[k + 1, 1] * t; x = u * 2 - 1; ed = np.clip(np.minimum(v, 1 - v) * 7, 0, 1) ** .5; ww = w * (.86 + .14 * ed); b = puff * (1 - np.abs(x) ** 3.5) * np.clip(np.minimum(v, 1 - v) * 9, 0, 1) ** .5; T = np.gradient(p, axis=0); T = T / np.linalg.norm(T, axis=1)[:, None]; ty = T[k, 0]; tz = T[k, 1]; e = cu * (np.abs(x) ** 2.2); return x * ww / 2, y + (tz * -1 * 0 + (-tz) * -1 * 0) + (e + b) * tz * 1.0, z - (e + b) * ty * 1.0
    m.surf(mat, g, n, 16, th=th)
with m.at(0, .0, 0, rx=0):
    seat = [(.40, .36), (.375, .18), (.345, -.02), (.36, -.20), (.42, -.30)]; back = [(.40, -.285), (.52, -.35), (.66, -.43), (.76, -.49)]; head = [(.80, -.50), (.92, -.565), (1.02, -.60)]
    for pr, t in ((seat, .10), (back, .08), (head, .08)): shell(m, .80, pr, .012, w_, .055, 0); shell(m, .74, [(a + .018, b + .018) for a, b in pr], .05, f, .045, .045)
    for s in (-1, 1):
        with m.at(s * .37, .545, -.04, rx=4): m.cush(f, -.05, .05, -.02, .03, -.24, .22, r=.024, puff=.008, m=7); m.rod('black', (0, -.02, -.12), (-s * .06, -.17, -.20), .008)
    m.rod('steel', (0, .33, -.05), (0, .10, -.05), .024, seg=16); 
    for i in range(5): a = math.radians(i * 72 + 18); m.tube('steel', [(0, .115, -.05), (.18 * math.cos(a), .085, -.05 + .18 * math.sin(a)), (.33 * math.cos(a), .03, -.05 + .33 * math.sin(a))], [.022, .018, .013], sq=(1, .7)); m.cyl('black', .33 * math.cos(a), 0, .02, -.05 + .33 * math.sin(a), .018, seg=12)
m = model('ottoman', '라운지 발받침', '의자'); w_ = m.slot('wood', 'walnut', edit='나무'); f = m.slot('fab', 'leatherb', edit='가죽'); pr = [(.36, .24), (.345, .08), (.345, -.08), (.36, -.24)]; shell(m, .64, pr, .012, w_, .05); shell(m, .58, [(a + .02, b) for a, b in pr], .05, f, .04, .045); m.rod('steel', (0, .33, 0), (0, .09, 0), .022, seg=16)
for i in range(4): a = math.radians(i * 90 + 45); m.tube('steel', [(0, .10, 0), (.15 * math.cos(a), .075, .15 * math.sin(a)), (.27 * math.cos(a), .025, .27 * math.sin(a))], [.02, .016, .012], sq=(1, .7)); m.cyl('black', .27 * math.cos(a), 0, .016, .27 * math.sin(a), .016, seg=12)
m = model('wing', '서재 안락의자', '의자'); f = m.slot('fab', 'velvet', edit='천', tint='#6b3d2c'); legs(m, 'walnut', .56, .56, .17, .02, .013, out=.02); m.cush(f, -.35, .35, .16, .32, -.36, .34, r=.04, puff=.004, m=9); m.cush(f, -.27, .27, .30, .46, -.26, .36, r=.055, puff=.022, wr=.004, m=10, sag=.01, pipe=(1, f, .006))
for s in (-1, 1): m.cush(f, s * .27, s * .37, .28, .62, -.34, .32, r=.045, puff=.012, m=9, seed=s)
with m.at(0, .40, -.27, rx=-13): m.cush(f, -.33, .33, 0, .74, -.08, .07, r=.06, puff=.03, wr=.004, m=11); [m.cush(f, s * .30, s * .37, .16, .70, -.07, .17, r=.032, puff=.008, m=8, seed=s + 4) for s in (-1, 1)]
m = model('pouf', '둥근 방석 의자', '의자'); f = m.slot('fab', 'wool', edit='천', tint='#b9895a'); V, F = cube(10); r2 = np.maximum(np.abs(V[:, 0]), np.abs(V[:, 2])); l = np.hypot(V[:, 0], V[:, 2]) + 1e-9; q = np.stack([V[:, 0] / l * r2, V[:, 1], V[:, 2] / l * r2], 1); n = nz(q * A(1, .8, 1)); p = nz(np.sign(q) * np.abs(q) ** .9) * A(.27, .19, .27); p[:, 1] += .185; a = np.arctan2(p[:, 2], p[:, 0]); p[:, [0, 2]] *= (1 + .016 * np.cos(a * 16))[:, None]; p[:, 1] = np.maximum(p[:, 1], .0); m.mesh(f, p, F)
# ═════════ 탁자 ═════════
m = model('coffee', '둥근 돌 탁자', '탁자', up=.34); s_ = m.slot('stone', 'travert', edit='돌'); m.lathe(s_, [(0, 0), (.36, 0), (.37, .012), (.37, .27), (.50, .285), (.51, .295), (.51, .33), (.50, .34), (0, .34)], seg=56, crease=30); y = stack(m, -.18, .34, .05, 3, 4, 20); m.lathe('brass', [(0, 0), (.05, 0), (.05, .004), (.012, .01), (.01, .07), (.024, .085), (.024, .10), (.018, .10), (0, .09)], -.18, y, .05, 24); m.cyl('wax', -.18, y + .09, y + .26, .05, .010, .009, seg=12); bowl(m, 'nero', .13, .055, .20, .34, -.12); 
m = model('side', '작은 나무 탁자', '탁자', up=.46); w_ = m.slot('wood', 'walnut', edit='나무'); m.lathe(w_, [(0, .435), (.27, .435), (.285, .445), (.285, .455), (.275, .46), (0, .46)], seg=48, crease=30); [m.tube(w_, [(math.cos(a) * .19, 0, math.sin(a) * .19), (math.cos(a) * .15, .22, math.sin(a) * .15), (math.cos(a) * .18, .437, math.sin(a) * .18)], [.014, .017, .02], seg=12) for a in (.5, .5 + 2.094, .5 + 4.189)]
m = model('console', '긴 장식장', '수납', up=.78); w_ = m.slot('wood', 'walnut', edit='나무'); m.box(w_, -.8, .8, .74, .78, -.19, .19, r=.006, n=2); 
for x in (-.62, .62): m.lathe(w_, [(0, 0), (.10, 0), (.105, .01), (.105, .73), (.10, .74), (0, .74)], x, 0, 0, 40, sc=(1.35, 1.35))
for x in (-.62, .62): [m.rod(w_, (x + .148 * math.cos(a), .01, .148 * math.sin(a)), (x + .148 * math.cos(a), .735, .148 * math.sin(a)), .0085, seg=6, cap=False) for a in np.linspace(0, 2 * math.pi, 44, endpoint=False)]
m = model('hallt', '현관 둥근 탁자', '탁자', up=.76); s_ = m.slot('stone', 'marble', edit='돌'); m.lathe(s_, [(0, .72), (.60, .72), (.615, .73), (.615, .75), (.605, .76), (0, .76)], seg=64, crease=30); m.lathe('bronze', [(0, 0), (.33, 0), (.335, .008), (.33, .02), (.14, .06), (.085, .16), (.07, .36), (.085, .56), (.16, .68), (.30, .72), (0, .72)], seg=48, crease=40)
# ═════════ 양탄자 ═════════
def rug(name, ko, w, d, tex='rug', tint='#cfc4b2', edge='#a89a84', rnd=False, uv01=False):
    m = model(name, ko, '양탄자', rug=1, flat=1); f = m.slot('fab', edit='양탄자', tex=tex, tint=tint, r=.97, sh=.35)
    if rnd: n = 72; t = np.linspace(0, 2 * math.pi, n + 1); P = [(0, .011, 0)] + [(w / 2 * math.cos(a), .011, w / 2 * math.sin(a)) for a in t]; m.add(f, P, [(0, 1, 0)] * len(P), [((p[0] / w + .5, p[2] / w + .5) if uv01 else (p[0], p[2])) for p in P], [[0, i + 2, i + 1] for i in range(n)]); m.lathe(m.slot('edge', edit='테두리', tint=edge, r=.95), [(w / 2 - .012, .0112), (w / 2 - .004, .0125), (w / 2 + .004, .008), (w / 2 + .006, 0)][::-1], seg=72); return m
    m.add(f, [(-w / 2, .011, -d / 2), (w / 2, .011, -d / 2), (w / 2, .011, d / 2), (-w / 2, .011, d / 2)], [(0, 1, 0)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)] if uv01 else [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], [[0, 2, 1], [0, 3, 2]]); e = m.slot('edge', edit='테두리', tint=edge, r=.95)
    m.tube(e, [(a, .0065, b) for a, b in [(-w / 2, -d / 2), (0, -d / 2), (w / 2, -d / 2), (w / 2, 0), (w / 2, d / 2), (0, d / 2), (-w / 2, d / 2), (-w / 2, 0)]], .0075, seg=6, closed=True); return m
rug('rugl', '큰 양탄자', 4.3, 3.2, tex='rug', tint='#d6ccbb'); rug('rugm', '양탄자', 2.9, 2.0, tint='#b9b2a2'); rug('rugr', '둥근 양탄자', 2.3, 2.3, rnd=True, tint='#d8c7a8'); rug('rugp', '무늬 양탄자', 3.6, 2.7, tex='persia', tint='#a08674', edge='#5b2a22', uv01=True); rug('rugq', '선 무늬 양탄자', 3.0, 2.1, tex='lines', tint='#cfc4b0', edge='#3c3a38', uv01=True); rug('runner', '긴 양탄자', 2.7, .8, tint='#9c8f7e')
# ═════════ 등 ═════════
m = model('arc', '활 모양 등', '조명'); m.slot('metal', 'brass', edit='금속'); m.lathe('nero', [(0, 0), (.19, 0), (.20, .01), (.20, .055), (.19, .065), (0, .065)], seg=40, crease=30); p = spline([(0, .06, 0), (0, .9, 0), (.10, 1.55, 0), (.55, 2.08, 0), (1.15, 2.12, 0), (1.55, 1.86, 0)], 36); m.tube('metal', p, .011, seg=10); m.rod('metal', (0, .06, 0), (0, .10, 0), .02)
with m.at(1.55, 1.86, 0, rz=0): m.lathe('metal', [(.012, .05), (.03, .04), (.10, .02), (.17, -.04), (.20, -.12), (.197, -.12), (.165, -.035), (.10, .012), (.0, .03)], seg=40, crease=50); m.lathe('bulb', [(0, -.095), (.03, -.088), (.048, -.06), (.045, -.03), (.02, .0), (0, .005)], seg=20); m.light(0, -.12, 0, p=1.5, r=4.5)
m = model('tripod', '삼각 다리 등', '조명'); w_ = m.slot('wood', 'oak', edit='나무'); f = m.slot('shade', 'shade', edit='갓')
for i in range(3): a = i * 2.094 + .5; m.rod(w_, (.30 * math.cos(a), 0, .30 * math.sin(a)), (.03 * math.cos(a), 1.18, .03 * math.sin(a)), .010, .014, seg=12)
m.cyl('brass', 0, 1.14, 1.22, 0, .035); m.rod('brass', (0, 1.2, 0), (0, 1.36, 0), .006); m.lathe(f, [(.225, 1.24), (.205, 1.58)], seg=40); m.lathe(f, [(.203, 1.58), (.223, 1.24)], seg=40); m.light(0, 1.42, 0, p=1.0, r=4.2, shade=True); [m.tube('brass', circ(r, 40, y), .0025, seg=5, closed=True) for r, y in ((.225, 1.24), (.205, 1.58))]
m = model('lampa', '도자기 등', '조명', mount='top'); c = m.slot('body', 'ceram', edit='몸통', tint='#dfe5dd'); f = m.slot('shade', 'shade', edit='갓'); m.lathe(c, [(0, 0), (.05, 0), (.055, .006), (.10, .06), (.115, .12), (.095, .185), (.045, .235), (.022, .25), (0, .25)], seg=32, crease=50); m.rod('brass', (0, .25, 0), (0, .34, 0), .006); m.lathe(f, [(.165, .30), (.125, .51)], seg=36); m.lathe(f, [(.123, .51), (.163, .30)], seg=36); m.light(0, .41, 0, p=.62, r=3.4, shade=True)
m = model('mush', '버섯 등', '조명', mount='top'); g = m.slot('shade', 'shade', edit='갓', tex='', tint='#fff1dc'); m.lathe(m.slot('metal', 'brass', edit='금속'), [(0, 0), (.07, 0), (.072, .008), (.02, .02), (.013, .05), (.013, .20), (0, .20)], seg=28, crease=50); m.lathe(g, [(0, .19), (.10, .195), (.128, .215), (.115, .27), (.07, .315), (0, .33)], seg=36, crease=60); m.light(0, .26, 0, p=.45, r=2.8, shade=True)
m = model('globe3', '유리구슬 등 (한 줄)', '조명', mount='ceil'); b_ = m.slot('metal', 'brass', edit='금속'); H0 = 1.38; m.box(b_, -.95, .95, -H0, -H0 + .018, -.009, .009, r=.004); [m.rod(b_, (x, -H0 + .01, 0), (x, 0, 0), .004, seg=6) for x in (-.6, .6)]; m.box(b_, -.7, .7, -.025, 0, -.03, .03)
for i, x in enumerate((-.84, -.42, 0, .42, .84)): yy = -H0 - .075; m.cyl(b_, x, yy + .055, yy + .08, 0, .02, seg=14); th = np.linspace(0, math.pi, 13); m.lathe(m.slot('shade', 'bulb', tint='#fff2de'), [(.075 * math.sin(t), yy - .075 * math.cos(t)) for t in th], x, 0, 0, 24, crease=70)
m.light(0, -H0 - .16, 0, p=1.7, r=5)
m = model('pend', '종 모양 등', '조명', mount='ceil'); b_ = m.slot('metal', 'black', edit='갓', r=.5); m.cyl(b_, 0, -.02, 0, 0, .05); m.rod('black', (0, 0, 0), (0, -1.28, 0), .0025, seg=6); m.lathe(b_, [(.012, -1.24), (.03, -1.26), (.045, -1.31), (.10, -1.37), (.145, -1.46), (.15, -1.50)], seg=36, crease=60); m.lathe('gold', [(.147, -1.50), (.142, -1.46), (.097, -1.375), (.04, -1.32), (0, -1.30)], seg=36, crease=60); m.lathe('bulb', [(0, -1.47), (.022, -1.463), (.035, -1.44), (.03, -1.40), (.012, -1.37)], seg=16); m.light(0, -1.52, 0, p=.55, r=3.6)
m = model('cluster', '유리 물방울 등', '조명', mount='ceil'); b_ = m.slot('metal', 'brass', edit='금속'); m.lathe(b_, [(0, 0), (.42, 0), (.42, -.025), (.41, -.03), (0, -.03)][::-1], seg=48, crease=30); rs = np.random.RandomState(5)
for i in range(13): a = i * 2.4; r = .36 * math.sqrt((i + .4) / 13); L = 1.0 + (i * 7 % 13) / 13 * 1.75; x, z = r * math.cos(a), r * math.sin(a); R = .065 + .035 * rs.rand(); m.rod('black', (x, -.03, z), (x, -L, z), .0018, seg=5, cap=False); m.cyl(b_, x, -L - .03, -L + .02, z, .014, seg=10); m.lathe('glass', [(.013, -L - .02), (R * .55, -L - R * .55), (R, -L - R * 1.5), (R * .92, -L - R * 2.05), (R * .5, -L - R * 2.5), (0, -L - R * 2.6)], x, 0, z, 20, crease=80); m.lathe('bulb', [(0, -L - R * 1.55), (.013, -L - R * 1.45), (.016, -L - R * 1.1), (.009, -L - .03)], x, 0, z, 10)
m.light(0, -2.4, 0, p=2.4, r=6)
# ═════════ 그랜드 피아노 ═════════
m = model('piano', '그랜드 피아노', '악기'); k_ = m.slot('body', 'gloss', edit='색'); out = spline([(-.74, .72), (-.74, .1), (-.735, -.5), (-.70, -.93), (-.52, -1.17), (-.24, -1.18), (-.02, -.98), (.12, -.66), (.30, -.36), (.56, -.18), (.73, .06), (.74, .30), (.74, .72)], 72); body = Polygon([(a, b) for a, b in out]); body = body.buffer(0); inner = body.buffer(-.035, join_style=1).intersection(Polygon([(-2, -2), (2, -2), (2, .42), (-2, .42)])); m.plate(k_, Polygon(body.exterior.coords, [inner.exterior.coords]), .66, .95, bev=.004); m.plate(k_, body, .62, .665, bev=.004); m.plate(m.slot('plate', tint='#b08a45', r=.35, m=.85), inner.buffer(.002), .80, .815, bev=0)
for i in range(46): x = -.68 + i * .0145 * 2; z1 = .36; z0 = max(-1.05, -.98 + max(0, x + .35) * 1.02); m.rod('steel', (x, .845, z1), (x * .93 - .02, .845, z0), .0011, seg=4, cap=False)
m.box(k_, -.70, .70, .70, .735, .36, .70, r=.003); m.box('white', -.615, .615, .735, .752, .50, .655, r=.001); [m.box('black', -.615 + i * .02365 - .0006, -.615 + i * .02365 + .0006, .7521, .7526, .50, .655, r=0, skip='-y') for i in range(1, 52)]; [m.box('gloss', -.615 + (i + 1) * .02365 - .006, -.615 + (i + 1) * .02365 + .006, .752, .762, .50, .595, r=.002) for i in range(51) if (i % 7) not in (1, 4)]; [m.box(k_, s * .615, s * .705, .70, .80, .36, .70, r=.01, n=2) for s in (-1, 1)]; m.box(k_, -.70, .70, .735, .90, .36, .39, r=.006); m.box('velvet', -.61, .61, .752, .756, .49, .50, r=0)
with m.at(0, .95, .30, rx=-18): m.box(k_, -.36, .36, .0, .24, -.008, .008, r=.006); m.box(k_, -.36, .36, .0, .012, .0, .05, r=.003); m.box('paper', -.21, .21, .012, .235, .009, .013, r=.001)
lid = body.intersection(Polygon([(-2, -2), (2, -2), (2, .12), (-2, .12)])).buffer(.012, join_style=1)
with m.at(-.74, .955, 0, rz=38):
    with m.at(.74, 0, 0): m.plate(k_, lid, .0, .018, bev=.004)
m.rod(k_, (.50, .95, -.10), (.36, 1.80, -.10), .008); [m.lathe(k_, [(0, .06), (.03, .06), (.042, .12), (.055, .40), (.065, .60), (.075, .63), (0, .63)], x, 0, z, 20, crease=50) for x, z in ((-.60, .50), (.60, .50), (-.40, -.88))]; [(m.lathe('brass', [(0, 0), (.022, .002), (.028, .028), (.022, .054), (.012, .065), (0, .065)], x, 0, z, 14, crease=60)) for x, z in ((-.60, .50), (.60, .50), (-.40, -.88))]
m.box(k_, -.10, .10, .10, .14, .26, .36, r=.006); [m.rod(k_, (s * .07, .13, .30), (s * .10, .63, .24), .011) for s in (-1, 1)]; [m.box('brass', s * .045 - .012, s * .045 + .012, .095, .105, .34, .44, r=.004) for s in (-1, 0, 1)]
m = model('bench', '피아노 의자', '의자'); k_ = m.slot('body', 'gloss', edit='색'); f = m.slot('fab', 'leatherb', edit='가죽'); m.box(k_, -.37, .37, .40, .44, -.17, .17, r=.005); m.cush(f, -.365, .365, .44, .50, -.165, .165, r=.025, puff=.008, m=9, pipe=(0, f, .004)); legs(m, k_, .66, .26, .40, .02, .015)
# ═════════ 텔레비전, 장식장 ═════════
m = model('tvset', '텔레비전과 장', '수납', up=.46, tv=1); w_ = m.slot('wood', 'oak', edit='나무'); m.box(w_, -1.2, 1.2, .12, .46, -.21, .21, r=.004, n=2); m.box('black', -1.05, 1.05, 0, .12, -.16, .14, r=.003); n = 96; [m.rod(w_, (-1.185 + i * 2.37 / (n - 1), .135, .211), (-1.185 + i * 2.37 / (n - 1), .445, .211), .0098, seg=6, cap=False) for i in range(n)]
m.box('gloss', -.835, .835, .60, 1.54, -.185, -.155, r=.006); m.add(m.slot('tv', 'screen', tex='tv0', k=3, e=0, ec='#ffffff', r=.08), [(-.825, .61, -.1545), (.825, .61, -.1545), (.825, 1.53, -.1545), (-.825, 1.53, -.1545)], [(0, 0, 1)] * 4, [(0, 1), (1, 1), (1, 0), (0, 0)], [[0, 1, 2], [0, 2, 3]]); m.box('black', -.3, .3, .46, .468, -.21, .0, r=.003); m.box('black', -.05, .05, .46, .75, -.20, -.18, r=.004); m.box('black', -.45, .45, .462, .52, -.05, .04, r=.02, n=2)
m = model('sideb', '골 무늬 장식장', '수납', up=.80); w_ = m.slot('wood', 'walnut', edit='나무'); m.box(w_, -1.1, 1.1, .18, .80, -.22, .20, r=.005, n=2); n = 78; [m.rod(w_, (-1.07 + i * 2.14 / (n - 1), .205, .20), (-1.07 + i * 2.14 / (n - 1), .775, .20), .0125, seg=6, cap=False) for i in range(n)]; legs(m, m.slot('metal', 'brass', edit='금속'), 1.9, .30, .18, .014, .009, out=.01); [m.box('metal', x - .006, x + .006, .42, .56, .21, .23, r=.003) for x in (-.03, .03)]
m = model('dresser', '서랍장', '수납', up=.82); w_ = m.slot('wood', 'oak', edit='나무'); m.box(w_, -.75, .75, .14, .82, -.23, .22, r=.005, n=2); [[(m.box(w_, x0 + .004, x0 + .742, y + .003, y + .218, .218, .236, r=.004), m.cyl('brass', 0, 0, .02, 0, .012, seg=12) if 0 else m.box('brass', x0 + .29, x0 + .456, y + .19, y + .20, .236, .25, r=.003)) for y in (.15, .372, .594)] for x0 in (-.747, .001)]; legs(m, 'dark', 1.34, .32, .14, .02, .012, out=.012)
# ═════════ 그림 ═════════
def art(name, ko, w, h, tex, fr='oak', mat=.0):
    m = model(name, ko, '그림', mount='wall'); f = m.slot('frame', fr, edit='액자'); t = .018; [m.box(f, *q, 0, .035, r=.003) for q in ((-w / 2 - t, w / 2 + t, h / 2, h / 2 + t), (-w / 2 - t, w / 2 + t, -h / 2 - t, -h / 2), (-w / 2 - t, -w / 2, -h / 2, h / 2), (w / 2, w / 2 + t, -h / 2, h / 2))]
    a, b = w / 2 - mat, h / 2 - mat; m.add(m.slot('pic', tex=tex, tint=None, r=.75, edit='그림'), [(-a, -b, .024), (a, -b, .024), (a, b, .024), (-a, b, .024)], [(0, 0, 1)] * 4, [(0, 1), (1, 1), (1, 0), (0, 0)], [[0, 1, 2], [0, 2, 3]])
    m.add(m.slot('back', tint='#b9a88e', r=.9), [(w / 2, -h / 2, .004), (-w / 2, -h / 2, .004), (-w / 2, h / 2, .004), (w / 2, h / 2, .004)], [(0, 0, -1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [[0, 1, 2], [0, 2, 3]])
    if mat: m.add('paper', [(-w / 2, -h / 2, .023), (w / 2, -h / 2, .023), (w / 2, h / 2, .023), (-w / 2, h / 2, .023)], [(0, 0, 1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], [[0, 1, 2], [0, 2, 3]])
art('art0', '그림: 노을 바다', 2.2, 1.5, 'art0', 'oak'); art('art1', '그림: 해와 돌', 1.0, 1.35, 'art1', 'walnut', .0); art('art2', '그림: 먹으로 그린 산', 1.9, .85, 'art2', 'black'); art('art3', '그림: 색 조각', 1.1, 1.1, 'art3', 'oak'); art('art4', '그림: 잎', .62, .86, 'art4', 'oak', .08); art('art5', '그림: 달항아리', .8, 1.0, 'art5', 'dark', .06); art('art6', '그림: 고래', .9, .65, 'art6', 'birch', .05); art('art7', '그림: 물결', 1.5, 1.0, 'art7', 'black')
m = model('mirrora', '세우는 거울', '장식'); fr = m.slot('frame', 'brass', edit='틀'); o = [(-.42, 0), (.42, 0), (.42, 1.35)] + [(.42 * math.cos(a), 1.35 + .42 * math.sin(a)) for a in np.linspace(0, math.pi, 24)[1:]]
with m.at(0, .0, .10, rx=-4):
    with m.at(0, 0, 0, rx=90, sc=(1, 1, -1)): P = Polygon(o); m.plate(fr, P.buffer(.018, join_style=1), .0, .025, bev=.004); m.plate(m.slot('mir', tint='#f2f5f5', r=.02, m=1), P, .0245, .0265, bev=0)
# ═════════ 식당 ═════════
m = model('dtable', '큰 식탁', '탁자', up=.75); w_ = m.slot('wood', 'walnut', edit='나무'); P = Polygon(rrect(1.45, .55, .30, 10)); m.plate(w_, P, .712, .75, bev=.010); m.plate(w_, P.buffer(-.06), .69, .713, bev=.004)
for s in (-1, 1): m.loft(w_, [[(s * .82 + a * k, y, b * k2) for a, b in rrect(.16, .30, .09, 5)] for y, k, k2 in ((0, 1.25, 1.12), (.03, 1.25, 1.12), (.12, .92, .9), (.36, .66, .74), (.58, .86, .92), (.69, 1.4, 1.3))][::-1])
m = model('dchair', '식탁 의자', '의자'); w_ = m.slot('wood', 'walnut', edit='나무'); f = m.slot('fab', 'leather', edit='앉는 자리', tint='#a87f5c')
for s in (-1, 1): m.tube(w_, [(s * .21, 0, .20), (s * .205, .22, .195), (s * .205, .435, .19)], [.012, .016, .017], seg=10); m.tube(w_, spline([(s * .215, 0, -.25), (s * .215, .25, -.215), (s * .225, .45, -.20), (s * .245, .66, -.225)], 12), np.linspace(.012, .015, 13), seg=10); m.rod(w_, (s * .205, .42, .19), (s * .222, .42, -.20), .012, seg=8)
m.rod(w_, (-.2, .42, .19), (.2, .42, .19), .012); m.rod(w_, (-.22, .42, -.2), (.22, .42, -.2), .012); m.cush(f, -.235, .235, .43, .485, -.215, .225, r=.024, puff=.012, m=9); p = [(.265 * math.sin(a), .715, -.225 - .05 * math.cos(a) + .05 * (1 - math.cos(a)) * 2.9) for a in np.radians(np.linspace(-68, 68, 17))]; R = []
for i, (x, y, z) in enumerate(p): k = 1 - (abs(i - 8) / 8) ** 4 * .45; a = np.radians(-68 + 8.5 * i); nx, nzz = math.sin(a), -math.cos(a); R.append([(x + nx * .011 * c, y + .058 * k * q, z + nzz * .011 * c) for c, q in ((-1, -.9), (-1, 0), (-1, .9), (0, 1.0), (1, .9), (1, 0), (1, -.9), (0, -1.0))])
m.loft(w_, R)
m = model('center', '식탁 꽃과 그릇', '장식', mount='top'); vase(m, m.slot('vase', 'ceram', edit='꽃병', tint='#e9e4d8'), 0, 0, 0, 0, .92); rs = np.random.RandomState(3)
for i in range(15):
    a = i * 2.4; r = .10 + .17 * rs.rand(); h = .46 + .20 * rs.rand(); tip = (r * math.cos(a), h, r * math.sin(a)); m.tube(m.slot('stem', tint='#5d6b3f', r=.7), spline([(0, .24, 0), (r * .35 * math.cos(a), .36, r * .35 * math.sin(a)), tip], 6), .0022, seg=5); m.lathe(m.slot('flower', edit='꽃', tint='#f1ead9', r=.8, sh=.6), [(0, -.012), (.022, -.004), (.036, .014), (.032, .03), (.018, .036), (0, .03)], *tip, 9, crease=80); [leafs(m, 'leafg', (r * .4 * math.cos(a), .34, r * .4 * math.sin(a)), (r * .4 * math.cos(a) + .10 * math.cos(a + d), .38 + .05 * rs.rand(), r * .4 * math.sin(a) + .10 * math.sin(a + d)), .035, n=3) for d in (.9, -1.0)]
for s in (-1, 1): m.lathe('brass', [(0, 0), (.045, 0), (.045, .004), (.01, .012), (.008, .16), (.02, .18), (.02, .195), (0, .19)], s * .42, 0, 0, 20); m.cyl('wax', s * .42, .19, .42, 0, .0105, .0095, seg=10)
m = model('setting', '식기 한 벌', '장식', mount='top'); c = m.slot('plate', 'ceram', edit='그릇'); m.lathe('linenw', [(0, .001), (.18, .001), (.183, .003), (.18, .004), (0, .004)], seg=36); m.lathe(c, [(0, .004), (.08, .004), (.09, .007), (.135, .022), (.133, .025), (.085, .011), (0, .010)], seg=36, crease=50); m.lathe(m.slot('plate2', edit='작은 그릇', tint='#7f8f86', r=.35), [(0, .011), (.05, .011), (.058, .014), (.095, .030), (.093, .033), (.055, .018), (0, .017)], seg=32, crease=50); m.lathe('glass', [(0, 0), (.032, 0), (.034, .003), (.006, .008), (.004, .075), (.02, .09), (.038, .125), (.036, .18), (.032, .205)], .17, .0, -.15, 20, crease=60)
for x, w in ((-.185, .010), (.178, .008), (.198, .012)): m.box('steel', x - .004, x + .004, .0045, .0075, -.02, .10, r=.0015); m.box('steel', x - w, x + w, .0045, .0065, -.10, -.02, r=.003)
# ═════════ 주방 ═════════
m = model('stool', '바 의자', '의자'); f = m.slot('fab', 'leather', edit='가죽', tint='#9a6a44'); b_ = m.slot('metal', 'black', edit='다리', r=.45, m=.6)
for a in (-1, 1): m.tube(b_, [(a * .21, .012, .20), (a * .16, .62, .13)], .009, seg=8); m.tube(b_, [(a * .21, .012, -.20), (a * .16, .62, -.14)], .009, seg=8); m.rod(b_, (a * .188, .27, .17), (a * .188, .27, -.17), .007, seg=8)
m.rod('brass', (-.188, .27, .17), (.188, .27, .17), .008, seg=10); m.rod(b_, (-.188, .27, -.17), (.188, .27, -.17), .007, seg=8); m.cush(f, -.215, .215, .62, .685, -.19, .20, r=.028, puff=.012, m=9); R = []
for i in range(17): a = math.radians(-78 + i * 9.75); k = 1 - (abs(i - 8) / 8) ** 3 * .55; x, z = .235 * math.sin(a), .02 - .225 * math.cos(a); nx, nq = math.sin(a), -math.cos(a); R.append([(x + nx * .018 * math.cos(t), .80 + .085 * k * math.sin(t), z + nq * .018 * math.cos(t)) for t in np.linspace(0, 2 * math.pi, 12, endpoint=False)])
m.loft(f, R, flip=True); [m.rod(b_, (s * .12, .64, -.17), (s * .125, .78, -.19), .007, seg=8) for s in (-1, 1)]
m = model('coffeem', '커피 기계', '가전', mount='top'); s_ = m.slot('body', 'steel', edit='색'); m.box(s_, -.16, .16, .02, .06, -.20, .20, r=.008, n=2); m.box(s_, -.16, .16, .06, .38, -.20, .02, r=.012, n=2); m.box(s_, -.16, .16, .27, .38, -.20, .16, r=.012, n=2); m.box('black', -.14, .14, .06, .063, .03, .19, r=.001); m.cyl('chrome', 0, .235, .275, .09, .035); m.cyl('chrome', 0, .215, .24, .09, .038); m.tube('black', [(0, .225, .13), (0, .222, .20), (0, .21, .25)], [.011, .013, .012], seg=10); m.rod('chrome', (.12, .28, .12), (.135, .12, .16), .005); [m.cyl('brass', x, .38, .40, -.02, .02, seg=14) for x in (-.08, 0, .08)]; m.lathe('ceram', [(0, .064), (.022, .064), (.026, .07), (.034, .115), (.031, .115), (.02, .072), (0, .07)], -.005, 0, .09, 18); m.lathe('black', [(0, .012), (.011, .012)], 0, 0, 0, 6) if 0 else None; [m.lathe('ceram', [(0, .40), (.022, .40), (.034, .45), (.031, .45), (0, .41)], x, 0, -.12, 16) for x in (-.10, -.02, .06)]
m = model('kettle', '주전자와 토스터', '가전', mount='top'); s_ = m.slot('body', edit='색', tint='#d8d2c4', r=.35); m.lathe(s_, [(0, .02), (.075, .02), (.08, .03), (.074, .12), (.058, .175), (.045, .185), (.044, .19), (0, .195)], -.15, 0, 0, 28, crease=50); m.cyl('black', -.15, 0, .02, 0, .085); m.tube('black', spline([(-.10, .17, 0), (-.06, .19, 0), (-.035, .14, 0), (-.045, .07, 0), (-.075, .05, 0)], 14), .008, seg=8); m.tube(s_, spline([(-.21, .12, 0), (-.24, .14, 0), (-.262, .175, 0)], 6), [.018, .014, .012, .011, .010, .009, .009][:len(spline([(-.21, .12, 0), (-.24, .14, 0), (-.262, .175, 0)], 6))], seg=10); m.cyl('brass', -.15, .195, .21, 0, .012, seg=12)
with m.at(.16, 0, 0): m.cush(s_, -.09, .09, .012, .19, -.14, .14, r=.045, puff=.004, wr=0, m=9); m.box('black', -.045, -.018, .185, .193, -.10, .10, r=.002); m.box('black', .018, .045, .185, .193, -.10, .10, r=.002); m.box('chrome', -.02, .02, .11, .125, .14, .165, r=.004); m.box('black', -.08, .08, 0, .014, -.12, .12)
m = model('fruit', '과일 그릇', '장식', mount='top'); bowl(m, m.slot('bowl', 'walnut', edit='그릇'), .19, .085, seg=36, t=.010); rs = np.random.RandomState(2)
for i in range(9): c = ['#d98224', '#c23a26', '#8fa63a', '#e0b13a'][i % 4]; a = i * 2.4; r = .035 + .075 * (i % 3) / 2 * (1 if i < 7 else .3); R = .034 + .008 * rs.rand(); y = .055 + (.035 if i >= 6 else 0) + R * .4; m.lathe(m.slot('fr%d' % (i % 4), tint=c, r=.42), [(0, -R * .86), (R * .5, -R * .8), (R, 0), (R * .75, R * .68), (R * .25, R * .84), (0, R * .74)], r * math.cos(a), y, r * math.sin(a), 16, crease=80)
m = model('boards', '도마와 양념통', '장식', mount='top')
with m.at(0, 0, -.02, rx=-9): m.plate('oak', Polygon(rrect(.13, .006, .005)), 0, .36, bev=.003, g=1); 
with m.at(.12, 0, .01, rx=-9): m.plate('walnut', Polygon(rrect(.10, .006, .005)), 0, .27, bev=.003, g=1)
m.lathe('ceram', [(0, 0), (.055, 0), (.058, .006), (.058, .15), (.052, .15), (.05, .02), (0, .02)], -.24, 0, .02, 26); [m.rod(['oak', 'walnut', 'birch'][i % 3], (-.24 + .02 * math.cos(i * 1.3), .02, .02 + .02 * math.sin(i * 1.3)), (-.24 + .045 * math.cos(i * 1.3), .27 + .02 * (i % 3), .02 + .045 * math.sin(i * 1.3)), .006, .011, seg=8) for i in range(5)]; [(m.lathe('glass', [(0, 0), (.03, 0), (.032, .004), (.032, .10), (.026, .11)], x, 0, .04, 16), m.cyl(c, x, .003, .075, .04, .028, seg=14), m.cyl('oak', x, .105, .125, .04, .029, seg=14)) for x, c in ((.29, 'pasta'), (.37, 'soil'), (.45, 'paper'))]
# ═════════ 서재 ═════════
m = model('desk', '서재 책상', '탁자', up=.745); w_ = m.slot('wood', 'walnut', edit='나무'); m.box(w_, -1.0, 1.0, .705, .745, -.42, .42, r=.008, n=2); m.box('leatherb', -.45, .45, .745, .748, .02, .40, r=.001); [m.box(w_, s * .42 if s > 0 else -.98, .98 if s > 0 else -.42, .57, .705, -.38, .38, r=.004) for s in (-1, 1)]; [m.box('brass', s * .70 - .07, s * .70 + .07, .632, .642, .38, .40, r=.003) for s in (-1, 1)]; [[m.tube('brass', [(s * .92, 0, z), (s * .92, .57, z)], .011, seg=10) for z in (-.33, .33)] for s in (-1, 1)]; [m.rod('brass', (s * .92, .06, -.33), (s * .92, .06, .33), .007) for s in (-1, 1)]
m = model('ochair', '서재 의자', '의자'); f = m.slot('fab', 'leather', edit='가죽', tint='#6b4027'); m.cush(f, -.25, .25, .43, .52, -.24, .25, r=.04, puff=.012, m=9)
with m.at(0, .50, -.24, rx=-10): m.cush(f, -.235, .235, .02, .62, -.035, .035, r=.034, puff=.012, m=10, wr=.002); [m.box('steel', -.19, .19, y, y + .006, .046, .050, r=.002) if 0 else None for y in (.2, .4)]
[m.tube('chrome', spline([(s * .24, .46, -.18), (s * .30, .52, -.18), (s * .305, .68, -.16), (s * .30, .70, -.02), (s * .30, .69, .14), (s * .27, .50, .16), (s * .23, .45, .15)], 24), .010, seg=8) for s in (-1, 1)]; [m.box(f, s * .30 - .025, s * .30 + .025, .70, .72, -.15, .12, r=.009, n=2) for s in (-1, 1)]; m.rod('chrome', (0, .43, 0), (0, .12, 0), .025, seg=16)
for i in range(5): a = i * 1.2566 + .3; e = (.29 * math.cos(a), .075, .29 * math.sin(a)); m.tube('chrome', [(0, .12, 0), e], [.022, .014], seg=10, sq=(1, .7)); m.cyl('black', e[0], .045, .075, e[2], .010, seg=8); m.box('rubber', e[0] - .012, e[0] + .012, .0, .052, e[2] - .025, e[2] + .025, r=.011, n=2)
m = model('shelf', '책장', '수납', w=1.35); w_ = m.slot('wood', 'walnut', edit='나무'); W, HH, D = 1.35, 2.62, .32; [m.box(w_, x - .015, x + .015, 0, HH, -D / 2, D / 2, r=.003) for x in (-W / 2 + .015, W / 2 - .015)]; m.box(w_, -W / 2 + .02, W / 2 - .02, 0, HH, -D / 2, -D / 2 + .012, r=.001); ys = [.06, .52, .86, 1.20, 1.54, 1.88, 2.22, 2.59]; [m.box(w_, -W / 2 + .03, W / 2 - .03, y, y + .028, -D / 2 + .01, D / 2 - .004, r=.003) for y in ys]; [(m.box(w_, x0, x0 + .64, .095, .515, D / 2 - .022, D / 2 - .002, r=.003), m.box('brass', x0 + (.60 if x0 < 0 else .03), x0 + (.61 if x0 < 0 else .04), .25, .37, D / 2 - .002, D / 2 + .016, r=.003)) for x0 in (-.643, .003)]
books(m, -.64, .30, .548, D / 2 - .05, seed=1); vase(m, 'ceram', 3, .48, .548, 0, .85); books(m, -.20, .64, .888, D / 2 - .05, seed=2); stack(m, -.45, .888, 0, 4, 8, 5); books(m, -.64, .64, 1.228, D / 2 - .05, seed=3, fill=.96); books(m, -.64, .05, 1.568, D / 2 - .05, seed=4); bowl(m, 'brass', .11, .06, .36, 1.568, 0); books(m, -.05, .64, 1.908, D / 2 - .05, seed=5); vase(m, 'terra', 1, -.38, 1.908, 0, .72); books(m, -.64, .45, 2.248, D / 2 - .05, seed=6)
m = model('globe', '지구본', '장식'); w_ = m.slot('wood', 'walnut', edit='나무'); th = np.linspace(0, math.pi, 25); m.lathe(m.slot('ball', tex='globe', tint=None, r=.4, co=.4), [(0, 0)], 0, 0, 0) if 0 else None; R = .21; u, v = np.meshgrid(np.linspace(0, 1, 41), np.linspace(0, 1, 21)); u, v = u.ravel(), v.ravel(); P = np.stack([R * np.sin(v * math.pi) * np.cos(-u * 2 * math.pi), R * np.cos(v * math.pi), R * np.sin(v * math.pi) * np.sin(-u * 2 * math.pi)], 1); i, j = np.meshgrid(np.arange(40), np.arange(20)); a = (j * 41 + i).ravel(); I = np.concatenate([np.stack([a, a + 41, a + 42], 1), np.stack([a, a + 42, a + 1], 1)])
with m.at(0, .82, 0, rz=23): m.add(m.slot('ball', tex='globe', tint=None, r=.4, co=.4), P, P / R, np.stack([u, v], 1), I); m.tube('brass', circ(.235, 40) @ rot(90, 0)[:3, :3].T, .006, seg=6, closed=True, sq=(1, 2.2)); m.rod('brass', (0, -.24, 0), (0, .24, 0), .004)
m.lathe(w_, [(.245, .80), (.30, .80), (.305, .81), (.305, .825), (.30, .83), (.245, .83), (.245, .80)], seg=48, crease=30); [m.tube(w_, spline([(.29 * math.cos(a), .81, .29 * math.sin(a)), (.20 * math.cos(a), .45, .20 * math.sin(a)), (.26 * math.cos(a), 0, .26 * math.sin(a))], 12), np.linspace(.013, .016, 13), seg=10) for a in (0, 2.094, 4.189)]; m.lathe(w_, [(0, .30), (.17, .30), (.175, .31), (.17, .32), (0, .32)], seg=30, crease=30)
m = model('tele', '천체 망원경', '장식'); w_ = m.slot('wood', 'walnut', edit='나무'); [m.rod(w_, (.42 * math.cos(a), 0, .42 * math.sin(a)), (.05 * math.cos(a), 1.12, .05 * math.sin(a)), .011, .016, seg=10) for a in (.5, 2.594, 4.689)]; m.cyl('brass', 0, 1.10, 1.17, 0, .05); m.rod('brass', (0, 1.16, 0), (0, 1.27, 0), .015)
with m.at(0, 1.32, 0, rx=-24): m.rod(m.slot('tube', edit='몸통', tint='#efece4', r=.3), (0, 0, -.42), (0, 0, .55), .055, seg=28); [m.rod('brass', (0, 0, z), (0, 0, z + d), r, seg=28) for z, d, r in ((.50, .08, .062), (-.44, .06, .058), (-.60, .18, .030), (-.70, .12, .020))]; m.rod('gloss', (0, 0, .579), (0, 0, .582), .054, seg=28); m.rod('brass', (.0, .085, -.2), (0, .085, .05), .012, seg=14)
m = model('dlamp', '책상 등', '조명', mount='top'); b_ = m.slot('metal', 'brass', edit='금속'); m.lathe(b_, [(0, 0), (.08, 0), (.082, .006), (.078, .014), (0, .02)], seg=30); m.rod(b_, (0, .015, 0), (0, .36, 0), .006); m.tube(b_, [(0, .36, 0), (.10, .40, 0), (.20, .38, 0)], .006, seg=8); m.loft(m.slot('shade', edit='갓', tint='#234534', r=.2, co=.6), [[(.20 + a * k, .36 + h, b * k) for a, b in rrect(.055, .13, .05, 6)] for k, h in ((1, 0), (.92, .035), (.6, .06), (.2, .068))], cap0=False); m.loft('white', [[(.20 + a * k, .36 + h, b * k) for a, b in rrect(.055, .13, .05, 6)] for k, h in ((.98, 0), (.90, .032), (.58, .057), (.2, .064))], cap0=False, flip=True); m.rod('bulb', (.20, .385, -.09), (.20, .385, .09), .012, seg=10); m.light(.20, .33, 0, p=.5, r=2.6)
m = model('laptop', '노트북과 공책', '장식', mount='top'); m.box('steel', -.16, .16, 0, .012, -.11, .11, r=.005, n=2); m.box('black', -.135, .135, .0121, .0128, -.075, .03, r=0, skip='-y')
with m.at(0, .012, -.11, rx=-20): m.box('steel', -.16, .16, 0, .215, -.006, .0, r=.003); m.add(m.slot('scr', 'screen', tex='tv1', k=3, e=.0), [(-.152, .008, .0008), (.152, .008, .0008), (.152, .207, .0008), (-.152, .207, .0008)], [(0, 0, 1)] * 4, [(0, 1), (1, 1), (1, 0), (0, 0)], [[0, 1, 2], [0, 2, 3]])
with m.at(.34, 0, .02, ry=-12): m.box(m.slot('note', edit='공책', tint='#7a3b2c', r=.6), -.075, .075, 0, .014, -.105, .105, r=.003); m.rod('brass', (.09, .006, -.07), (.10, .006, .07), .004)
m.lathe('ceram', [(0, 0), (.032, 0), (.036, .005), (.04, .085), (.037, .085), (.033, .01), (0, .008)], -.32, 0, -.02, 22); m.tube('ceram', circ(.022, 14) @ rot(90, 0)[:3, :3].T + A(-.365, .045, -.02), .005, seg=6, closed=True)
m = model('clock', '벽시계', '장식', mount='wall'); m.lathe(m.slot('frame', 'walnut', edit='틀'), [(0, 0), (.17, 0), (.175, .01), (.17, .03), (.155, .03), (.155, .012), (0, .012)], seg=48, crease=30) if 0 else None
with m.at(0, 0, 0, rx=90): m.lathe(m.slot('frame', 'walnut', edit='틀'), [(0, 0), (.17, 0), (.175, .01), (.17, .03), (.155, .03), (.155, .012)], seg=48, crease=30); m.lathe('white', [(.155, .012), (0, .012)], seg=48); [m.box('black', .13 * math.cos(a) - .004, .13 * math.cos(a) + .004, .012, .014, .13 * math.sin(a) - .004, .13 * math.sin(a) + .004, r=.001) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)]; m.rod('black', (0, .017, 0), (.075, .017, -.04), .003, seg=6); m.rod('black', (0, .019, 0), (-.03, .019, -.115), .002, seg=6)
# 장식
for i, (n, ko, mat, kind, sc, tint) in enumerate((('moonjar', '달항아리', 'ceram', 0, 1.35, '#f1eee6'), ('vaseb', '긴 꽃병', 'terra', 1, 1.0, '#a65f43'), ('vasec', '원통 꽃병', 'stoneg', 2, 1.0, '#6f7470'))): m = model(n, ko, '장식', mount='top'); vase(m, m.slot('body', mat, edit='색', tint=tint), kind, sc=sc, seg=40)
m = model('branch', '마른 가지 꽃병', '장식', mount='top'); vase(m, m.slot('body', 'stoneg', edit='꽃병', tint='#54504a'), 0, sc=1.5, seg=40); rs = np.random.RandomState(8)
def twig(p, d, L, r, k):
    n = 6; P = [A(*p)]
    for i in range(n): d = nz(d + (rs.rand(3) - .5) * .28); P.append(P[-1] + d * L / n)
    m.tube(m.slot('twig', edit='가지', tint='#6d5240', r=.8), P, np.linspace(r, r * .45, n + 1), seg=5)
    if k:
        for i in (2, 3, 4, 5): twig(P[i], nz(d + (rs.rand(3) - .5) * 1.5 + A(0, .15, 0)), L * .42, r * .5, k - 1)
    else: [m.lathe(m.slot('bud', edit='꽃', tint='#f3dfd6', r=.8, sh=.5), [(0, -.008), (.009, -.003), (.011, .004), (.006, .011), (0, .012)], *(P[j] + (rs.rand(3) - .5) * .012), 6, crease=90) for j in (2, 3, 4, 5, 6)]
for i in range(5): a = i * 1.2566; twig((0, .38, 0), nz(A(.42 * math.cos(a), 1, .42 * math.sin(a))), .75, .0055, 1)
m = model('candles', '초 세 개', '장식', mount='top'); [(m.cyl('wax', x, 0, h, z, .036, seg=22, bev=.005), m.rod('black', (x, h, z), (x, h + .012, z), .0015, seg=5)) for x, z, h in ((-.06, .02, .16), (.035, -.03, .11), (.05, .055, .075))]
m = model('tray', '쟁반과 책', '장식', mount='top'); m.box('walnut', -.21, .21, 0, .012, -.14, .14, r=.006); [m.box('walnut', *q, r=.004) for q in ((-.21, .21, .01, .035, -.14, -.128), (-.21, .21, .01, .035, .128, .14), (-.21, -.198, .01, .035, -.14, .14), (.198, .21, .01, .035, -.14, .14))]; y = stack(m, -.05, .012, 0, 2, 3, 12); bowl(m, 'ceram', .055, .04, -.05, y, 0); [m.lathe('ceram', [(0, .012), (.024, .012), (.034, .075), (.031, .075), (0, .02)], .14, 0, z, 18) for z in (-.05, .05)]
