# 나무와 꽃: 잎 그림판(leaf.py)의 칸을 얇은 판에 입혀 세운다. 모두 leaf=1 (잎 셰이더)로 그린다
from furn1 import *
import leaf
def plant(n, ko, cat='식물', **k): return model(n, ko, cat, leaf=1, **k)
LF = dict(k=4, th=.42, r=.62, sp=.8)   # 빛이 비치는 잎
def card(m, sl, cell, O, U, V, C=None, nu=1, nv=1, bend=None, flip=False, nm=None, R=1.0, sub=(0, 1)):
    """잎 판 한 장. O 밑변 가운데, U 가로(반쪽), V 세로 전체. C 는 나무 갓의 가운데(둥근 빛을 받게)"""
    O, U, V = A(*O), A(*U), A(*V); x, y, w, h = leaf.uv(cell); y, h = y + h * sub[0], h * (sub[1] - sub[0]); P, T, N = [], [], []; W = nz(np.cross(U, V))   # sub: 칸의 위아래 일부만 쓴다
    for j in range(nv + 1):
        for i in range(nu + 1):
            s, t = i / nu * 2 - 1, j / nv; p = O + U * s + V * t
            if bend is not None: p = p + bend(s, t)
            P.append(p); T.append((x + w * ((1 - i / nu) if flip else i / nu), y + h * (1 - t))); q = nz(p - C) if C is not None else W; N.append(nm(p) if nm else nz(q + W * .18 * np.sign(q @ W + 1e-9)))
    I = [t for j in range(nv) for i in range(nu) for a in [j * (nu + 1) + i] for t in ([a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1])]; m.add(sl, P, N, T, I)
def tri(v): v = np.abs(v) % 2; return np.where(v > 1, 2 - v, v)
def bark(m, sl, pts, r, seg=7, su=.45, sv=.9):   # 껍질 입힌 줄기
    n0 = len(m.U); m.tube(sl, pts, r, seg=seg); x, y, w, h = leaf.uv('bark', 4)
    for k in range(n0, len(m.U)): u = m.U[k]; m.U[k] = np.stack([x + w * tri(u[:, 0] / su), y + h * tri(u[:, 1] / sv)], 1)
def plain(m, f):   # 그림 없이 색만: 흰 칸을 가리키게 한다
    n0 = len(m.U); f(); x, y, w, h = leaf.uv('white', 20)
    for k in range(n0, len(m.U)): m.U[k] = np.tile(A(x + w / 2, y + h / 2), (len(m.U[k]), 1))
def lpot(m, sc=1, tint='#a8a39a', soil=.285, prof=None):
    s_ = m.slot('pot', tint=tint, r=.75, edit='화분'); plain(m, lambda: m.lathe(s_, [(r * sc, y * sc) for r, y in (prof or [(0, 0), (.13, 0), (.14, .008), (.185, .30), (.19, .33), (.178, .335), (.165, .30), (.16, .29), (0, .29)])], seg=36, crease=45)); g = m.slot('soil', tint='#33291f', r=1); plain(m, lambda: m.lathe(g, [(.163 * sc, soil * sc), (0, (soil + .012) * sc)], seg=20))
def crown(C, R, lo=.42, k=1.0):   # 갓 안쪽과 아래쪽은 그늘진다
    C, R = A(*C), A(*R) if hasattr(R, '__len__') else A(R, R, R)
    def f(P, N, S): d = np.linalg.norm((P - C) / R, axis=1); return np.clip(lo + (1 - lo) * np.clip(d, 0, 1.1) ** 1.5 * (.72 + .28 * np.clip((P[:, 1] - C[1]) / R[1] + .4, 0, 1)), .2, 1) * k
    return f
def rnd(rs, up=0): v = rs.normal(size=3); v[1] = v[1] * .7 + up; return nz(v)
def side(d, rs):
    s = np.cross(d, rnd(rs)); return nz(s)
def branch(m, sl, rs, p, d, L, r, k, out, wob=.35, lift=.05, kids=3, spread=1.5, sh=.62, seg=(4, 5, 7)):
    P = [A(*p)]; n = 5
    for i in range(n): d = nz(d + (rs.rand(3) - .5) * wob + A(0, lift, 0)); P.append(P[-1] + d * L / n)
    bark(m, sl, P, np.linspace(r, r * .6, n + 1), seg=seg[min(k, 2)])
    if k:
        for i in range(kids): branch(m, sl, rs, P[-1 - (i % 3)], nz(d + (rs.rand(3) - .5) * spread + A(0, .15, 0)), L * sh * (.85 + .3 * rs.rand()), r * .58, k - 1, out, wob, lift, kids, spread, sh, seg)
    else: out.append((P, d))
def best(mk, seeds, h, w=1.0):
    r = []
    for s_ in seeds: m_ = Model('t', ''); m_.k = {}; o = mk(m_, np.random.RandomState(s_)); P = np.array([p[-1] for p, d in o]); c = (P.min(0) + P.max(0)) / 2; r.append((abs(P[:, 1].max() - h) + w * math.hypot(c[0], c[2]) * 1.5 + .4 * abs(np.ptp(P[:, 0]) - np.ptp(P[:, 2])), s_))
    return min(r)[1]
# ═════════ 올리브 (화분) ═════════
def otree(m, rs): o = []; branch(m, m.slot('bark', tint='#a89a86', r=.95), rs, (0, .34, 0), A(0, 1, 0), .66, .026, 2, o, kids=4, spread=1.45, sh=.62, wob=.34); return o
m = plant('olive', '올리브 나무'); lpot(m, 1.25, '#a8a39a'); rs = np.random.RandomState(best(otree, range(1, 40), 1.75)); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); o = otree(m, rs); C = np.mean([P[-1] for P, d in o], 0) - A(0, .12, 0)
for P, d in o:
    for j in range(4): q = P[1 + j]; v = nz(d * .5 + rnd(rs, .25) + nz(q - C) * .8); s = side(v, rs); L = .27 + .10 * rs.rand(); card(m, g_, 'olive', q - v * .03, s * L * .5, v * L, C, flip=rs.rand() < .5)
m.aof = crown(C, .62, .42)
# ═════════ 해송 ═════════
def pine(n, ko, seed, H, lean, pads, tw=.13, sz=.47):
    m = plant(n, ko, big=1); rs = np.random.RandomState(seed); b_ = m.slot('bark', tint='#8f7a68', r=1); g_ = m.slot('leaf', tint='#c9d6c4', edit='잎', **{**LF, 'th': .10}); t = np.linspace(0, 1, 12); tr = [A(lean * u ** 1.5 + .16 * math.sin(u * 6 + seed), H * .93 * u, .22 * math.sin(u * 4.4 + seed * 2)) for u in t]; bark(m, b_, tr, tw * (1.25 - .95 * t ** .8), seg=10, su=.7, sv=1.4)
    for i, (h, a, r, q) in enumerate(pads):
        k = h * 11; i0 = min(10, int(k)); p0 = tr[i0] + (tr[i0 + 1] - tr[i0]) * (k - i0); d = A(math.cos(a), 0, math.sin(a)); c = p0 + d * r + A(0, .28 + .1 * rs.rand(), 0)
        sp_ = spline([p0, p0 + d * r * .45 + A(0, .02, 0), c - A(0, .05, 0)], 6) if r > .1 else None
        if r > .1: bark(m, b_, sp_, np.linspace(tw * .46, tw * .14, len(sp_)), seg=6)
        n_ = int(40 * q * q); R = A(.92 * q, .34 * q, .92 * q)
        for j in range(n_):
            u = math.sqrt((j + .5) / n_); w = j * 2.39996 + seed; e = A(math.cos(w) * u, math.sqrt(max(0, 1 - u * u)) * .9 - .10, math.sin(w) * u); p = c + e * R; v = nz(e * A(1, .55, 1) + A(0, .42, 0) + (rs.rand(3) - .5) * .5); s = side(v, rs); L = sz * (.8 + .4 * rs.rand()); card(m, g_, 'pine', p - v * L * .55, s * L * .52, v * L, c - A(0, .5 * q, 0), flip=rs.rand() < .5)
    P_ = np.concatenate(m.P); m.aof = lambda P, N, S, pd=[(h, a, r, q) for h, a, r, q in pads]: np.clip(.62 + .38 * np.clip(N[:, 1] * 1.1 + .1, 0, 1), .4, 1); return m
pine('pine', '해송', 1, 6.4, 1.1, [(.42, 2.6, 1.35, .95), (.50, .3, 1.6, 1.0), (.58, 4.2, 1.3, .95), (.66, 1.5, 1.35, 1.0), (.74, 5.6, 1.15, .95), (.80, 3.2, 1.05, .95), (.88, .9, .8, .9), (.95, 4.4, .55, .85), (1.0, 0, .0, 1.0)])
pine('pine2', '누운 해송', 7, 4.2, 2.4, [(.46, 3.4, .95, .85), (.55, .2, 1.25, 1.0), (.64, 1.9, 1.05, .9), (.72, 4.6, 1.05, .95), (.82, .1, 1.05, 1.0), (.92, 2.6, .7, .9), (1.0, .4, .35, 1.0)], tw=.12)
# ═════════ 야자 ═════════
m = plant('palm', '야자나무', big=1); rs = np.random.RandomState(3); H = 5.4; t = np.linspace(0, 1, 16); tr = [A(.42 * u * u, H * u, .12 * math.sin(u * 3)) for u in t]; bark(m, m.slot('bark', tint='#a3917c', r=1), tr, .15 - .045 * t ** .5 + .05 * np.exp(-t * 14), seg=11, su=.8, sv=.55); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); C = tr[-1] + A(0, .02, 0); x, y, w, h = leaf.uv('frond', 1)
for i in range(30):
    a = i * 2.39996; e = 1.25 - 1.75 * (i / 29) ** .85; L = 2.3 - .45 * abs(i / 29 - .55) * 2; d = A(math.cos(a), 0, math.sin(a)); s = A(-math.sin(a), 0, math.cos(a)); n = 8; P, N, T = [], [], []; p = C.copy(); el_ = e
    for j in range(n + 1):
        t_ = j / n; up = nz(-d * math.sin(el_) + A(0, math.cos(el_), 0)); wd = .37 * (1 if t_ > .01 else .9)
        for q, dr in ((-1, .30), (0, 0), (1, .30)): P.append(p + s * wd * q - up * dr * wd * 1.1); N.append(nz(up + s * q * .45 + nz(p - C + A(0, .6, 0)) * .5)); T.append((x + w * t_, y + h * (.5 + .5 * q)))
        p = p + (d * math.cos(el_) + A(0, math.sin(el_), 0)) * L / n; el_ -= (.16 + .10 * t_) * (1 + .25 * rs.rand())
    m.add(g_, P, N, T, [q for j in range(n) for k in range(2) for b in [j * 3 + k] for q in ([b, b + 3, b + 4], [b, b + 4, b + 1])])
m.aof = lambda P, N, S, C=C: np.clip(.45 + .55 * np.clip(np.linalg.norm(P - C, axis=1) / 1.2, 0, 1) + .1 * N[:, 1], .4, 1) * np.where(P[:, 1] < C[1] - .6, np.clip(.75 + .1 * P[:, 1], .75, 1), 1)
# ═════════ 단풍 (중정) ═════════
def mtree(m, rs):
    o = []
    for a, l in ((.4, .85), (2.5, .75), (4.5, .9)): branch(m, m.slot('bark', tint='#9a8878', r=.95), rs, (.07 * math.cos(a), -.05, .07 * math.sin(a)), nz(A(math.cos(a) * .42, 1, math.sin(a) * .42)), 1.35 * l + .3, .058 * l, 2, o, kids=3, spread=1.5, sh=.70, wob=.30, lift=.06)
    return o
m = plant('maple', '단풍나무', big=1); rs = np.random.RandomState(best(mtree, range(1, 40), 3.3)); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **{**LF, 'th': .6}); o = mtree(m, rs)
C = np.mean([P[-1] for P, d in o], 0) - A(0, .55, 0)
for P, d in o:
    for j in range(8): q = P[1 + j % 5] + (rs.rand(3) - .5) * A(.5, .14, .5); v = nz(A(q[0] - C[0], 0, q[2] - C[2]) * .9 + rnd(rs, .1) * A(1, .35, 1)); s = nz(np.cross(v, A(0, 1, 0)) + (rs.rand(3) - .5) * .5); L = .50 + .20 * rs.rand(); card(m, g_, 'maple', q - v * .06, s * L * .5, v * L, C, flip=rs.rand() < .5)
m.aof = crown(C + A(0, .3, 0), (1.7, 1.1, 1.7), .5)
# ═════════ 수국 ═════════
def dome(m, sl, cell, c, r, h, n=9, rr=3):   # 둥근 꽃송이
    c = A(*c); x, y, w, hh = leaf.uv(cell, 3); P, N, T = [c + A(0, h, 0)], [A(0, 1, 0)], [(x + w / 2, y + hh / 2)]; I = []
    for j in range(1, rr + 1):
        q = j / rr * 1.75
        for i in range(n): a = 2 * math.pi * i / n; e = A(math.sin(q) * math.cos(a), math.cos(q), math.sin(q) * math.sin(a)); P.append(c + e * A(r, h, r)); N.append(e); f = .5 * min(1, q / 1.75) * .97; T.append((x + w * (.5 + f * math.cos(a)), y + hh * (.5 + f * math.sin(a))))
    I = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [t for j in range(rr - 1) for i in range(n) for a, b in [(1 + j * n + i, 1 + j * n + (i + 1) % n)] for t in ((a, b, b + n), (a, b + n, a + n))]; m.add(sl, P, N, T, I)
def hydra(n, ko, tint, seed):
    m = plant(n, ko); rs = np.random.RandomState(seed); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); f_ = m.slot('flower', tint=tint, edit='꽃', r=.8, k=4, th=.2, sp=.5); C = A(0, .22, 0); R = A(.52, .52, .52)
    for j in range(44): u = math.sqrt((j + .5) / 44); a = j * 2.39996; e = A(math.cos(a) * u, math.sqrt(1 - u * u * .97), math.sin(a) * u); p = C + e * R * .80; v = nz(e * A(1, .4, 1) + rnd(rs) * .4 + A(0, .05, 0)); s = nz(np.cross(v, e + rnd(rs) * .3)); L = .36 + .1 * rs.rand(); card(m, g_, 'hydl', p - v * L * .4, s * L * .5, v * L, C - A(0, .2, 0), flip=rs.rand() < .5)
    for j in range(15): u = math.sqrt((j + .7) / 16.5); a = j * 2.39996 + 1; e = A(math.cos(a) * u, math.sqrt(1 - u * u * .96), math.sin(a) * u); dome(m, f_, 'hydf', C + e * R * (1.0 + .10 * rs.rand()) - A(0, .05, 0), .115 + .035 * rs.rand(), .10 + .02 * rs.rand())
    m.aof = lambda P, N, S: np.clip(np.where(S == f_, .75 + .3 * N[:, 1], .28 + .72 * (np.linalg.norm((P - C) / R, axis=1)) ** 1.6 * np.clip(.5 + P[:, 1], .5, 1)), .25, 1)
hydra('hydra', '파란 수국', '#7f9fe6', 2); hydra('hydra2', '분홍 수국', '#e79ac0', 5)
# ═════════ 억새, 풀 ═════════
def grass(n, ko, cell, N, h0, h1, wd, spread, plumes=0, seed=1, cat='식물', tint='#ffffff'):
    m = plant(n, ko, cat); rs = np.random.RandomState(seed); g_ = m.slot('leaf', tint=tint, edit='잎', **LF); C = A(0, -.3, 0)
    for j in range(N): a = j * 2.39996; r = spread * math.sqrt((j + .3) / N); p = A(math.cos(a) * r, -.02, math.sin(a) * r); h = h0 + (h1 - h0) * rs.rand(); b = rs.rand() * 6.28; s = A(math.cos(b), 0, math.sin(b)); o = A(math.cos(a), 0, math.sin(a)) * (.20 + .5 * r / max(spread, .01)) * h * .5; card(m, g_, cell, p, s * wd * h, A(0, h, 0), C, nv=2, bend=lambda s_, t, o=o, h=h: o * t * t - A(0, h * .10 * t * t, 0), flip=rs.rand() < .5)
    if plumes:
        f_ = m.slot('flower', tint='#f3ead8', edit='꽃', k=4, th=.5, r=.9, sp=.3)
        for j in range(plumes):   # 가는 대 위에 북슬북슬한 이삭이 바깥으로 숙는다
            a = j * 2.39996 + .7; e = A(math.cos(a), 0, math.sin(a)); p = e * spread * .8 * math.sqrt((j + .5) / plumes) + A(0, .05, 0); h = h1 * (1.10 + .45 * rs.rand()); lean = .10 + .26 * rs.rand(); top = p + A(0, h, 0) + e * h * lean; b = rs.rand() * 6.28; s = A(math.cos(b), 0, math.sin(b)); L = h1 * (.50 + .16 * rs.rand()); d = nz(e * (lean * 1.5) + A(0, 1, 0))
            card(m, f_, 'plume', p, s * .055, top - p, C, nv=2, bend=lambda q, t, e=e, h=h, k=lean: -e * h * k * .5 * t * (1 - t), sub=(.80, 1))
            for s_ in (s, nz(np.cross(s, d))): card(m, f_, 'plume', top - d * L * .06, s_ * L * .19, d * L, C, nv=3, bend=lambda q, t, e=e, L=L: e * L * .38 * t ** 2 - A(0, L * .20 * t ** 2.4, 0), sub=(0, .80))
    m.aof = lambda P, N, S: np.clip(.30 + .85 * P[:, 1] / h1, .3, 1); return m
grass('eula', '억새', 'blade', 22, .75, 1.10, .60, .22, plumes=13, seed=2); grass('tuft', '풀 무더기', 'tuft', 9, .26, .42, .78, .14, seed=3); grass('reed', '갈색 풀', 'reed', 14, .5, .78, .55, .18, seed=4); grass('daisy', '들꽃', 'daisy', 12, .32, .46, .85, .30, seed=6); grass('lav', '라벤더', 'lav', 14, .48, .62, .30, .24, seed=8)
# ═════════ 동백, 둥근 회양목, 장미, 고사리 ═════════
def bush(n, ko, cell, R, y0, N, L0, seed, trunk=True, core='#1f3318', cat='식물', lo=.35):
    m = plant(n, ko, cat); rs = np.random.RandomState(seed); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); R = A(*R); C = A(0, y0 + R[1], 0); k_ = m.slot('core', tint=core, r=1, sp=.2); plain(m, lambda: m.lathe(k_, [(0, C[1] - R[1] * .72)] + [(R[0] * .74 * math.sin(q), C[1] - R[1] * .74 * math.cos(q)) for q in np.linspace(.35, 2.8, 7)] + [(0, C[1] + R[1] * .72)], seg=14, sc=(1, R[2] / R[0])))
    if trunk: b_ = m.slot('bark', tint='#9a8c7c', r=.95); [bark(m, b_, [A(0, -.04, 0), A(.05 * math.cos(a), y0 * .6, .05 * math.sin(a)), A(.16 * math.cos(a), y0 + R[1] * .5, .16 * math.sin(a))], [.032, .026, .018], seg=6) for a in (.5, 2.6, 4.6)]
    for j in range(N): z = 1 - 2 * (j + .5) / N; a = j * 2.39996; q = math.sqrt(1 - z * z); e = A(q * math.cos(a), z, q * math.sin(a)); p = C + e * R * (.80 + .10 * rs.rand()); v = nz(np.cross(e, rnd(rs)) + e * .55); s = nz(np.cross(v, e + rnd(rs) * .35)); L = L0 * (.85 + .3 * rs.rand()); card(m, g_, cell, p - v * L * .45, s * L * .5, v * L, C, flip=rs.rand() < .5)
    m.aof = lambda P, N, S: np.clip(np.where(S == k_, .25, lo + (1 - lo) * np.clip((np.linalg.norm((P - C) / R, axis=1) - .55) / .45, 0, 1)) * (.68 + .32 * np.clip((P[:, 1] - y0) / (2 * R[1]), 0, 1)), .15, 1); return m
bush('camel', '동백나무', 'camel', (.72, .85, .72), .45, 120, .46, 3); bush('box', '둥근 회양목', 'shrub', (.42, .40, .42), .0, 84, .32, 4, trunk=False); bush('rose', '하얀 장미 덤불', 'rose', (.55, .42, .55), .05, 84, .42, 5, trunk=False)
m = plant('hedge', '생울타리'); rs = np.random.RandomState(9); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); k_ = m.slot('core', tint='#1f3318', r=1, sp=.2); W, H_, D_ = 1.0, .85, .26; plain(m, lambda: m.box(k_, -W + .02, W - .02, 0, H_ - .06, -D_ + .06, D_ - .06, r=.03)); C = A(0, .2, 0)
for ax, w, h, f in ((0, W, H_ / 2, lambda u, v: (A(u * W, H_ / 2 + v * H_ / 2, D_), A(0, 0, 1))), (1, W, H_ / 2, lambda u, v: (A(u * W, H_ / 2 + v * H_ / 2, -D_), A(0, 0, -1))), (2, W, D_, lambda u, v: (A(u * W, H_, v * D_), A(0, 1, 0))), (3, D_, H_ / 2, lambda u, v: (A(W, H_ / 2 + v * H_ / 2, u * D_), A(1, 0, 0))), (4, D_, H_ / 2, lambda u, v: (A(-W, H_ / 2 + v * H_ / 2, u * D_), A(-1, 0, 0)))):
    n = max(6, int(w * h * 4 / .030))
    for j in range(n): u, v = ((j * .754877) % 1) * 2 - 1, ((j * .569840) % 1) * 2 - 1; p, e = f(u * .93, v * .9); q = nz(np.cross(e, rnd(rs)) + e * .22); s = nz(np.cross(q, e + rnd(rs) * .25)); L = .34 + .08 * rs.rand(); card(m, g_, 'shrub', p - q * L * .5 - e * .04, s * L * .5, q * L, None, nm=lambda P_, e=e: nz(e + (P_ - C) * A(.1, .5, .4)), flip=rs.rand() < .5)
m.aof = lambda P, N, S: np.clip(np.where(S == k_, .3, .45 + .55 * P[:, 1] / H_), .2, 1)
# ═════════ 화분: 고사리, 늘어지는 덩굴, 옥상 화단, 종려 ═════════
m = plant('fern', '고사리 화분'); lpot(m, .95, '#d9d2c4'); rs = np.random.RandomState(6); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); C = A(0, .15, 0)
for j in range(16): a = j * 2.39996; h = .42 + .16 * rs.rand(); s = A(-math.sin(a), 0, math.cos(a)); d = A(math.cos(a), 0, math.sin(a)); e = .35 + .75 * (j / 16); card(m, g_, 'fern', (0, .28, 0), s * .28, d * h * math.sin(e) + A(0, h * math.cos(e), 0), C, nv=3, bend=lambda q, t, h=h, d=d: -A(0, h * .42 * t * t, 0) + d * h * .1 * t)
m.aof = lambda P, N, S: np.clip(.35 + .9 * np.hypot(P[:, 0], P[:, 2]) / .4, .35, 1) * np.where(P[:, 1] < .27, 1.0, 1)
m = plant('pothos', '늘어지는 덩굴', mount='top'); s_ = m.slot('pot', tint='#e9e4da', r=.5, edit='화분'); plain(m, lambda: m.lathe(s_, [(0, 0), (.055, 0), (.062, .006), (.08, .12), (.076, .125), (.068, .11), (0, .105)], seg=28, crease=45)); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); rs = np.random.RandomState(2)
for j in range(9): a = j * .698; d = A(math.cos(a), 0, math.sin(a)); s = A(-math.sin(a), 0, math.cos(a)); L = .30 + .30 * rs.rand() * (1 if math.sin(a) > -.2 else .4); x, y, w, h = leaf.uv('trail'); P, N, T = [], [], []; c = spline([(d * .02 + A(0, .13, 0)), d * .085 + A(0, .155, 0), d * .13 + A(0, .06, 0), d * .145 - A(0, L, 0)], 7); [([P.append(p + s * q * .062), N.append(nz(d + A(0, .5, 0) + s * q * .3)), T.append((x + w * (.5 + .5 * q), y + h * i / (len(c) - 1)))]) for i, p in enumerate(c) for q in (-1, 1)]; m.add(g_, P, N, T, [t for i in range(len(c) - 1) for b in [i * 2] for t in ([b, b + 1, b + 3], [b, b + 3, b + 2])])
[card(m, g_, 'ivy', (0, .10, 0), A(math.cos(a), 0, math.sin(a)) * .10, A(-math.sin(a) * .06, .10, math.cos(a) * .06), A(0, 0, 0)) for a in (0, 1.05, 2.1)]; m.aof = lambda P, N, S: np.clip(np.where(S == s_, .55 + 4 * P[:, 1], .6 + 3 * np.hypot(P[:, 0], P[:, 2])), .4, 1)
def planter(n, ko, w, d, h, tint, fill, seed):
    m = plant(n, ko); rs = np.random.RandomState(seed); s_ = m.slot('pot', tint=tint, r=.8, edit='화분'); g_ = m.slot('leaf', tint='#ffffff', edit='잎', **LF); t = .03
    def bx(): [m.box(s_, *q, r=.006) for q in ((-w / 2, w / 2, 0, h, -d / 2, -d / 2 + t), (-w / 2, w / 2, 0, h, d / 2 - t, d / 2), (-w / 2, -w / 2 + t, 0, h, -d / 2 + t, d / 2 - t), (w / 2 - t, w / 2, 0, h, -d / 2 + t, d / 2 - t))]; m.box(m.slot('soil', tint='#33291f', r=1), -w / 2 + t, w / 2 - t, h - .08, h - .05, -d / 2 + t, d / 2 - t, r=.004)
    plain(m, bx); C = A(0, h - .5, 0)
    for cell, N, h0, h1, wd in fill:
        for j in range(N): x = (((j + rs.rand() * .8) / N) - .5) * (w - .16); z = (rs.rand() - .5) * (d - .16); hh = h0 + (h1 - h0) * rs.rand(); a = rs.rand() * 3.14; o = A((rs.rand() - .5) * .3, 0, z / d * .6 + (rs.rand() - .5) * .3) * hh; card(m, g_, cell, (x, h - .06, z), A(math.cos(a), 0, math.sin(a)) * wd * hh, A(0, hh, 0), A(x * .8, h - .5, 0), nv=2, bend=lambda q, t_, o=o: o * t_ * t_, flip=rs.rand() < .5)
    m.aof = lambda P, N, S: np.clip(np.where(S == g_, .35 + 1.1 * (P[:, 1] - h) / .5, .6 + .5 * P[:, 1] / h), .35, 1); return m
planter('planta', '라벤더 화단', 1.6, .42, .46, '#5f5c58', [('lav', 20, .40, .58, .28), ('tuft', 10, .26, .36, .8)], 1); planter('plantb', '억새 화단', 1.6, .42, .52, '#5f5c58', [('blade', 16, .6, .95, .5), ('plume', 7, 1.0, 1.4, .11), ('daisy', 8, .28, .36, .85)], 2)
