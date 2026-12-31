# 물마루 저택의 설계도. 방, 벽, 창, 계단, 붙박이, 마당을 전부 치수로 짓는다.
#   python plan.py <폴더>   ->  house.pkl (모양), plan.json (방 이름, 부딪힘, 문, 등)
import sys, json, pickle
from geo import *
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
H = House(); S = H.slot
G0, C0, F2, C2, RT = 0.0, 3.2, 3.6, 6.6, 7.05   # 1층 바닥, 1층 천장, 2층 바닥, 2층 천장, 지붕 윗면
U = unary_union
def R(x0, x1, z0, z1): return rect(min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1))

# ───────── 방 ─────────
# 이름: (한글, 층, (x0,x1,z0,z1), 천장 높이, 벽, 바닥, 천장)
P, WHITE = 'plaster', '#f1ede5'
Z = {}
def zone(k, ko, lv, r, wall=(P, WHITE, .92), floor=('travertine', '#cdbfa9', .34), ceil=(P, '#f5f2ec', .95), top=None, out=False, rot=0):
    Z[k] = dict(ko=ko, lv=lv, r=r, y0=F2 if lv else G0, y1=top or (C2 if lv else C0), out=out)
    if not out:
        S('w:' + k, tex=wall[0], tint=wall[1], r=wall[2], edit='wall', room=k)
        S('f:' + k, tex=floor[0], tint=floor[1], r=floor[2], edit='floor', room=k, rot=rot)
        S('c:' + k, tex=ceil[0], tint=ceil[1], r=ceil[2], edit='ceil', room=k)
OAK, WAL = ('oak', '#b08a62', .42), ('oak', '#6f4e36', .4); HER = ('herring', '#a67f58', .4); MAR = ('marble', '#e6e3de', .16)
zone('living', '거실', 0, (-8.5, 3, -6, 2.5), ceil=('cedar', '#b98455', .6)); S('c:under', tex=P, tint='#f5f2ec', r=.95, edit='ceil', room='living'); zone('dining', '식당', 0, (3, 9, -6, .5)); zone('kitchen', '주방', 0, (9, 15, -6, .5))
zone('hall', '현관', 0, (-3.5, 3, 2.5, 8)); zone('corr1', '1층 복도', 0, (3, 15, .5, 2.5)); zone('pass', '신발장', 0, (-5.8, -3.5, 2.5, 8))
zone('study', '서재', 0, (-15, -8.5, -6, -.5), (P, '#46544a', .85), HER, rot=1)
zone('theatre', '영화관', 0, (-15, -8.5, -.5, 8), ('linen', '#34323b', .95), ('carpet', '#3a2f38', .98), (P, '#17171c', .96))
zone('wine', '와인실', 0, (-8.5, -5.8, 2.5, 5.3), ('cedar', '#5a4030', .6), ('basaltpav', '#4b4a4a', .6), (P, '#2a2422', .9))
zone('powder', '손님 화장실', 0, (-8.5, -5.8, 5.3, 8), ('darkmarble', '#2b2b2d', .18), ('darkmarble', '#2b2b2d', .2))
zone('guest', '손님방', 0, (8, 12.2, 2.5, 8), (P, '#cdd6d5', .92), OAK, rot=1)
zone('util', '세탁실', 0, (12.2, 15, 2.5, 4.7), ('tile', '#e9ece8', .25), ('cement', '#a7a39b', .5)); zone('gbath', '손님 욕실', 0, (12.2, 15, 4.7, 8), ('tile', '#9dbbad', .2), ('travertine', '#cdbfa9', .4))
zone('garage', '차고', 0, (15, 25.5, -1, 8), (P, '#e2e2df', .9), ('cement', '#8d8d8b', .22), (P, '#d9d9d6', .95))
zone('court', '중정', 0, (3, 8, 2.5, 8), out=True)
zone('gallery', '2층 복도', 1, (-8.5, 3, .5, 2.5), floor=OAK); zone('corr2', '2층 복도', 1, (3, 9.5, .5, 2.5), floor=OAK); zone('stub', '2층 복도', 1, (-11.2, -8.5, -.5, 2.5), floor=OAK)
zone('lounge', '가족 거실', 1, (-8.5, -3.5, 2.5, 8), (P, '#ebe3d6', .92), OAK)
zone('master', '안방', 1, (3, 9.5, -6, .5), (P, '#e0d6c7', .92), HER, rot=1); zone('mbath', '안방 욕실', 1, (9.5, 15, -6, -1.2), MAR, MAR)
zone('dress', '드레스룸', 1, (9.5, 15, -1.2, 2.5), (P, '#e6ddd0', .92), ('carpet', '#b9ab98', .98))
zone('game', '놀이방', 1, (8, 15, 2.5, 8), (P, '#33505a', .88), WAL)
zone('bed2', '침실', 1, (-15, -8.5, -6, -.5), (P, '#d5dcd6', .92), OAK, rot=1); zone('bath2', '2층 욕실', 1, (-15, -11.2, -.5, 2.5), ('tile', '#e8e4da', .22), ('cement', '#8e8a83', .5))
zone('bed3', '아이 방', 1, (-15, -8.5, 2.5, 8), (P, '#e7dcc4', .92), ('oak', '#c6a478', .45), rot=1)
zone('terrace', '옥상 정원', 1, (15, 25.5, -1, 8), out=True)

# 움직이지 않는 재료
S('basalt', tex='basalt', tint='#4d4c4d', r=.86); S('basaltcap', tex='basaltpav', tint='#525153', r=.75); S('white', tex=P, tint='#eeebe4', r=.9); S('cedar', tex='cedar', tint='#a8744a', r=.62)
S('cedarv', tex='cedar', tint='#a97a50', r=.62, rot=1); S('soffit', tex='cedar', tint='#b98455', r=.6); S('trim', tex='', tint='#ece8e0', r=.55); S('trimd', tex='', tint='#262120', r=.5); S('frame', tex='', tint='#2c2a29', r=.42, m=.75); S('bronze', tex='brushed', tint='#7d5f40', r=.36, m=.95); S('brass', tex='', tint='#c39a5b', r=.24, m=1.0)
S('steel', tex='brushed', tint='#b9bbbd', r=.28, m=1.0); S('chrome', tex='', tint='#d9dbdd', r=.08, m=1.0); S('black', tex='', tint='#151517', r=.5); S('gloss', tex='', tint='#0c0c0e', r=.1); S('rubber', tex='', tint='#1b1b1c', r=.9)
S('stoneW', tex='marble', tint='#e4e1db', r=.14, edit='stone', room='kitchen'); S('stoneB', tex='darkmarble', tint='#2a2a2c', r=.16); S('cab', tex='veneer', tint='#b28d66', r=.5, edit='cab', room='kitchen'); S('cabdark', tex='', tint='#22201f', r=.6)
S('walnut', tex='veneer', tint='#7a5e48', r=.45, edit='wood', room='living'); S('tread', tex='veneer', tint='#8a6446', r=.4); S('ceram', tex='', tint='#f3f2ee', r=.09); S('mirror', tex='', tint='#f4f6f6', r=.02, m=1.0); S('pebble', tex='gravel', tint='#5b5b5d', r=.7)
S('deck', tex='deck', tint='#a27c58', r=.62); S('coping', tex='basaltpav', tint='#5d5c5d', r=.6); S('paver', tex='basaltpav', tint='#6f6d6b', r=.75); S('lawn', tex='grass', tint='#5d7038', r=.95); S('gravel', tex='gravel', tint='#8f8a82', r=.95); S('pool', tex='mosaic', tint='#5fa3a8', r=.2)
S('conc', tex='cement', tint='#8f8c86', r=.8); S('soil', tex='sand', tint='#4a3d30', r=1.0); S('solar', tex='solar', tint='#1b2536', r=.15); S('acou', tex='linen', tint='#413c47', r=.95); S('drywall', tex='basalt', tint='#4a4948', r=.92)
WARM, NEUT = (1.0, .79, .57), (1.0, .90, .78)
def glow(g, e=14, col='#ffd2a0'): return S('e:' + g, tex='', tint='#ffffff', r=.6, e=e, ec=col, g=g)

# ───────── 구멍 (문, 창) ─────────
# 축 'z' = z가 일정한 벽(가로로 뻗음), 'x' = x가 일정한 벽
OP = []
def hole(ax, c, a0, a1, y0, y1, kind='open', **k): OP.append(dict(ax=ax, c=c, a0=a0, a1=a1, y0=y0, y1=y1, kind=kind, **k)); return OP[-1]
DH = 2.4
for a in [('x', -8.5, -1.95, -1.05, 'study', 1), ('x', -8.5, .9, 1.8, 'theatre', 1), ('x', -5.8, 6.2, 7.05, 'powder', -1), ('z', 2.5, 8.55, 9.45, 'guest', 1), ('z', 2.5, 13.0, 13.9, 'util', 1), ('x', 12.2, 5.3, 6.15, 'gbath', 1), ('z', .5, 13.2, 14.1, 'kitchen', -1)]:
    hole(*a[:4], G0, DH, 'door', room=a[4], sw=a[5])
hole('x', 15, 1.05, 1.95, G0, DH, 'door', room='garage', sw=1)
for a in [('z', -.5, -10.1, -9.2, 'bed2', -1), ('x', -11.2, .6, 1.45, 'bath2', -1), ('z', 2.5, -10.1, -9.2, 'bed3', 1), ('z', .5, 4.0, 4.9, 'master', -1), ('x', 9.5, -.95, -.05, 'dress', 1), ('z', -1.2, 10.2, 11.05, 'mbath', -1), ('z', 2.5, 8.4, 9.3, 'game', 1)]:
    hole(*a[:4], F2, F2 + DH, 'door', room=a[4], sw=a[5])
hole('z', 2.5, -5.68, -3.62, G0, 2.9, 'open'); hole('x', -8.5, .72, 2.28, F2, F2 + 2.75, 'open')
hole('z', 2.5, -8.38, -5.92, G0, 2.9, 'wineglass')
# 창
W = lambda ax, c, a0, a1, y0, y1, n=1, **k: hole(ax, c, a0, a1, y0, y1, 'win', n=n, **k)
W('z', 7.85, -7.75, -6.55, 2.05, 2.8, frost=1); W('z', 7.85, 9.0, 11.6, .5, 2.9, 2); W('z', 7.85, 13.0, 14.3, 1.95, 2.8, frost=1)
W('z', 7.85, -13.7, -10.1, F2 + .5, F2 + 2.7, 3); W('z', 7.85, -7.9, -4.1, F2 + .4, F2 + 2.75, 3); W('z', 7.85, 9.3, 13.9, F2 + .5, F2 + 2.7, 3)
W('x', 14.85, -5.3, -1.7, 1.05, 2.65, 3); W('x', 14.85, -5.0, -2.2, F2 + 1.9, F2 + 2.6, 1); W('x', 14.85, 3.5, 6.9, F2, F2 + 2.55, 2, slide=[(0, 1, 1)], out=1)
W('x', -14.85, -4.7, -2.3, .9, 2.7, 2); W('x', -14.85, -4.7, -2.3, F2 + .7, F2 + 2.6, 2); W('x', -14.85, .3, 1.7, F2 + 1.6, F2 + 2.6, 1, frost=1); W('x', -14.85, 3.6, 6.0, F2 + .7, F2 + 2.6, 2)
W('x', 8, 3.6, 6.4, .45, 2.75, 2); W('x', 8, 3.6, 6.4, F2 + .5, F2 + 2.7, 2)
W('z', -.85, 17.0, 23.4, 1.3, 2.7, 4)
GD = [(15.55, 18.45), (18.85, 21.75), (22.15, 25.05)]
for a, b in GD: hole('z', 7.85, a, b, G0, 2.55, 'garagedoor')

# ───────── 벽 ─────────
FIN = R(-8.7, -8.3, -9.0, -2.2)
W1 = [R(-15, -14.7, -6, 8), R(-15, -3.4, 7.7, 8), R(3, 15, 7.7, 8), R(14.7, 15, -6, 8), FIN, R(-8.6, -8.4, -2.2, 7.7), R(-14.7, -8.6, -.6, -.4), R(-5.9, -5.7, 2.4, 7.7), R(-8.4, -5.9, 5.2, 5.4), R(-8.4, -5.9, 2.4, 2.6), R(-5.7, -3.4, 2.4, 2.6),
      R(-3.6, -3.4, 2.4, 8), R(3, 15, .4, .6), R(7.9, 8.1, 2.4, 7.7), R(8.1, 14.7, 2.4, 2.6), R(12.1, 12.3, 2.6, 7.7), R(12.3, 14.7, 4.6, 4.8), R(2.85, 3.15, -6, -5.7), R(8.85, 9.15, -6, -5.7), R(2.85, 3.15, 7.55, 8), R(2.85, 3.15, 2.4, 2.65)]
WG = [R(15, 25.5, -1, -.7), R(25.2, 25.5, -1, 8), R(15, 25.5, 7.7, 8)]
W2 = [R(-15, -14.7, -6, 8), R(-15, -3.4, 7.7, 8), R(7.9, 15, 7.7, 8), R(14.7, 15, -6, 8), FIN, R(-8.6, -8.4, -2.2, 7.7), R(-14.7, -8.6, -.6, -.4), R(-14.7, -8.6, 2.4, 2.6), R(-11.3, -11.1, -.4, 2.4), R(2.9, 3.1, -5.7, .4), R(2.9, 9.4, .4, .6), R(9.4, 9.6, -6, 2.6), R(9.6, 14.7, -1.3, -1.1),
      R(7.9, 8.1, 2.4, 8), R(8, 14.7, 2.4, 2.6), R(2.85, 3.15, -6, -5.7), R(2.85, 3.15, 7.55, 8), R(2.85, 3.15, 2.4, 2.65)]
W1U, W2U = U(W1 + WG), U(W2)
COURT, SKY = R(3.15, 7.9, 2.65, 7.7), R(-2.9, 2.4, 2.9, 3.9)
VLIV, VHAL = R(-8.4, 2.9, -6, .45), R(-3.4, 3, 2.5, 7.7)
BAL1, BAL2 = R(-15, -8.7, -7.8, -6), R(3.0, 15.0, -7.8, -6)
SLAB = U([R(-15, 15, -6, 8), R(15, 25.5, -1, 8), BAL1, BAL2, FIN]).difference(U([VLIV, VHAL, COURT, R(3.15, 7.9, 7.7, 8)])).union(U([W1U.intersection(R(-15, 3, -9, 8)), W2U]))
SLAB = SLAB.difference(COURT)

def zat(x, z, lv, wall=False):
    best = 'out'
    for k, q in Z.items():
        a, b, c, d = q['r']
        if q['lv'] == lv and a - 1e-6 <= x <= b + 1e-6 and c - 1e-6 <= z <= d + 1e-6: best = k
    if best == 'out' and lv == 1:
        if R(-8.5, 3, -6, .5).contains(Point(x, z)): return 'living'
        if R(-3.5, 3, 2.5, 8).contains(Point(x, z)): return 'hall'
        if R(3, 8, 2.5, 8).contains(Point(x, z)): return 'court'
    return best
from shapely.geometry import Point
def wslot(k, lv, x, z, n):
    """벽 한 조각의 재료"""
    out = k in ('out', 'court', 'terrace')
    if abs(x + 8.5) < .21 and z < -2.15: return 'basalt'
    if out:
        if k == 'court': return 'cedar' if lv == 1 else 'white'
        if lv == 0: return 'basalt' if (x < -8.2 or z > 7.9 and (x < -3.3 or 3 < x < 8.2)) else 'white'
        return 'cedarv' if z > 7.9 and (x < -3.3 or x > 7.9) else 'white'
    if k == 'hall' and x < -3.3 and lv == 0: return 'basalt'
    if k == 'living' and lv == 1 and x > 2.8: return 'walnut'
    if k == 'dining' and z > .2: return 'walnut'
    if k == 'master' and x > 9.2: return S('a:master', tex='veneer', tint='#8d6a4d', r=.5, edit='accent', room='master') or 'a:master'
    if k == 'garage' and x > 25: return S('a:garage', tex=P, tint='#3b3d40', r=.9, edit='accent', room='garage') or 'a:garage'
    return 'w:' + k
def name(sl): return sl if isinstance(sl, str) else S.names[sl]

def lvkey(k, lv): return (k if k != 'out' else 'facade', lv)
def edges(poly, y0, y1, lv, fn, holes=(), base=True, dens=None):
    for p in polys(poly):
        for c in rings(p):
            for (ax, az), (bx, bz) in zip(c[:-1], c[1:]):
                L = math.hypot(bx - ax, bz - az)
                if L < 1e-6: continue
                dx, dz = (bx - ax) / L, (bz - az) / L; nx, nz = -dz, dx; n = max(1, int(round(L / .05))); run = []
                for i in range(n):
                    t = (i + .5) / n * L; k = zat(ax + dx * t + nx * .04, az + dz * t + nz * .04, lv)
                    s = name(fn(k, lv, ax + dx * t, az + dz * t, (nx, nz)))
                    if run and run[-1][2:] == (k, s): run[-1] = (run[-1][0], (i + 1) / n * L, k, s)
                    else: run.append((i / n * L, (i + 1) / n * L, k, s))
                for t0, t1, k, s in run:
                    if k == 'skip': continue
                    cut = []; low = []
                    for h in holes:
                        cc = az if h['ax'] == 'z' else ax
                        if (abs(dx) > .5) != (h['ax'] == 'z') or abs(cc - h['c']) > .36: continue
                        o, d = (ax, dx) if h['ax'] == 'z' else (az, dz); q0, q1 = sorted(((h['a0'] - o) * d - t0, (h['a1'] - o) * d - t0))
                        if q1 <= 0 or q0 >= t1 - t0: continue
                        cut.append(rect(q0, h['y0'] - (.02 if h['y0'] <= y0 + 1e-6 else 0), q1, h['y1']))
                        if h['y0'] <= y0 + .05: low.append((q0, q1))
                    out = k in ('out', 'court', 'terrace'); H.at(*lvkey(k, lv), grp='out' if out else k)
                    H.face(s, ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, y0, y1, cut, dens=dens or (12 if out else None))
                    if base and not out and y1 - y0 > 2 and Z[k]['y0'] == y0 and s != 'basalt':   # 걸레받이
                        g = [(0, t1 - t0)]
                        for a, b in low: g = [q for u, v in g for q in ((u, min(v, a - .05)), (max(u, b + .05), v)) if q[1] - q[0] > .02]
                        for u, v in g:
                            q = [(ax + dx * (t0 + e) + nx * f, az + dz * (t0 + e) + nz * f) for e in (u, v) for f in (0, .012)]
                            H.box('trimd' if k in ('theatre', 'wine', 'powder') else 'trim', min(a[0] for a in q), max(a[0] for a in q), y0, y0 + .07, min(a[1] for a in q), max(a[1] for a in q), bev=.003, div=.35)
def lvl(h): return 1 if h['y0'] >= F2 - .1 else 0
H1, H2 = [h for h in OP if lvl(h) == 0], [h for h in OP if lvl(h) == 1]
W1in = U([w for w in W1]); edges(U([W1U]), G0, C0, 0, wslot, H1); edges(W2U, F2, C2, 1, wslot, H2)
edges(SLAB, C0, F2, 1, lambda k, lv, x, z, n: 'white' if k in ('out', 'court', 'terrace') and not (abs(x + 8.5) < .21 and z < -2.15) else ('white' if (k == 'living' and z > .3 or k == 'hall' and z < 2.7) else wslot(k, lv if not (k == 'hall' and x < -3.3) else 0, x, z, n)), base=False)

# 바닥과 천장
def mats(w, hs, y):  # 벽 자리에서 문 자리는 바닥으로 돌려준다
    g = [R(h['a0'], h['a1'], h['c'] - .2, h['c'] + .2) if h['ax'] == 'z' else R(h['c'] - .2, h['c'] + .2, h['a0'], h['a1']) for h in hs if abs(h['y0'] - y) < .02]
    return w.difference(U(g)).buffer(-.02, join_style=2) if g else w.buffer(-.02, join_style=2)
wf1, wf2 = mats(W1U, H1, G0), mats(W2U, H2, F2); wc1, wc2 = W1U.buffer(-.02, join_style=2), W2U.buffer(-.02, join_style=2)
for k, q in Z.items():
    if q['out']: continue
    g = R(*q['r']); lv = q['lv']; H.at(k, lv)
    if k == 'living': g = U([g, R(2.9, 3, -6, .5)])
    if k == 'hall': pass
    H.floor('f:' + k, g.difference(wf2 if lv else wf1), q['y0'])
    c = g.difference(wc2 if lv else wc1)
    if k == 'living': c = R(-8.42, 3.0, .45, 2.42).difference(wc1)
    if k == 'hall': c = None
    if k == 'dining': c = U([c, R(2.9, 3.02, -5.72, .42).difference(wc1)])
    if k == 'gallery': pass
    if c is not None: H.ceil('c:' + ('under' if k == 'living' else k), c, q['y1'])
H.at('living', 1); H.ceil('c:living', R(-8.5, 3, -6, .5).difference(wc2), C2); H.at('hall', 1); H.ceil('c:hall', R(-3.5, 3, 2.5, 8).difference(wc2).difference(SKY), C2)
H.at('hall', 1); edges(SKY.buffer(3, join_style=2).difference(SKY).intersection(SKY.buffer(.5, join_style=2)), C2, RT, 1, lambda k, lv, x, z, n: 'white' if SKY.buffer(.01).contains(Point(x + n[0] * .04, z + n[1] * .04)) else 'white', base=False) if False else None
for a in rings(R(-4, 4, 0, 8).difference(SKY))[1:]:
    H.at('hall', 1)
    for (ax, az), (bx, bz) in zip(a[:-1], a[1:]): H.face('white', ax, az, bx, bz, C2, RT + .1)

# 문, 창의 안쪽 면과 틀
def bar(sl, ax, c, a0, a1, y0, y1, d0, d1, bev=.004, div=.5):   # 벽을 따라 놓는 막대. d는 벽 중심에서의 깊이
    H.box(sl, a0, a1, y0, y1, c + d0, c + d1, bev=bev, div=div) if ax == 'z' else H.box(sl, c + d0, c + d1, y0, y1, a0, a1, bev=bev, div=div)
def reveal(h, sl, d0, d1, sill=True):
    ax, c, a0, a1, y0, y1 = (h[k] for k in ('ax', 'c', 'a0', 'a1', 'y0', 'y1'))
    if ax == 'z':
        H.face(sl, a0, c + d0, a0, c + d1, y0, y1) if False else None
        H.planar(sl, (a0, 0, c + d1), (0, 0, -1), (0, 1, 0), rect(0, y0, d1 - d0, y1)); H.planar(sl, (a1, 0, c + d0), (0, 0, 1), (0, 1, 0), rect(0, y0, d1 - d0, y1))
        H.ceil(sl, R(a0, a1, c + d0, c + d1), y1)
        if sill: H.floor(sl, R(a0, a1, c + d0, c + d1), y0)
    else:
        H.planar(sl, (c + d0, 0, a0), (1, 0, 0), (0, 1, 0), rect(0, y0, d1 - d0, y1)); H.planar(sl, (c + d1, 0, a1), (-1, 0, 0), (0, 1, 0), rect(0, y0, d1 - d0, y1))
        H.ceil(sl, R(c + d0, c + d1, a0, a1), y1)
        if sill: H.floor(sl, R(c + d0, c + d1, a0, a1), y0)
def pane(ax, c, a0, a1, y0, y1, za, zb, kind='clear'): H.glass.append(dict(ax=ax, c=c, a0=a0, a1=a1, y0=y0, y1=y1, za=za, zb=zb, kind=kind, lv=1 if y0 >= C0 else 0))
def glaze(ax, c, a0, a1, y0, y1, n, za, zb, fr=.05, dep=.1, slide=(), kind='clear', div=None, sl='frame', track=True, solid=True):
    """유리벽: 바깥 틀, 세로대, 유리. slide = (칸, 미는 칸 수, 열려 있나)"""
    e = div or [a0 + (a1 - a0) * i / n for i in range(n + 1)]; d = dep / 2
    bar(sl, ax, c, a0, a1, y0, y0 + (.03 if track else fr), -d, d); bar(sl, ax, c, a0, a1, y1 - fr, y1, -d, d)
    for i, q in enumerate(e):
        lo, hi = (q, q + fr) if i == 0 else (q - fr, q) if i == len(e) - 1 else (q - fr / 2, q + fr / 2); bar(sl, ax, c, lo, hi, y0 + (.03 if track else fr), y1 - fr, -d, d)
    mv = {s[0]: s for s in slide}
    for i in range(len(e) - 1):
        b0, b1, t0, t1 = e[i] + (fr if i == 0 else fr / 2), e[i + 1] - (fr if i == len(e) - 2 else fr / 2), y0 + (.03 if track else fr), y1 - fr
        if i in mv: H.doors.append(dict(t='slide', ax=ax, c=c, a0=b0 - .02, a1=b1 + .02, y0=t0, y1=t1, sh=mv[i][1] * (e[i + 1] - e[i]), open=mv[i][2], za=za, zb=zb, lv=1 if y0 >= C0 else 0)); continue
        pane(ax, c, b0, b1, t0, t1, za, zb, kind)
        if solid: H.solid(*((b0, b1, y0, y1, c - .04, c + .04) if ax == 'z' else (c - .04, c + .04, y0, y1, b0, b1)))
def side(ax, c, a, y, lv):   # 창 양쪽의 방
    d = .3; p = [(a, c - d), (a, c + d)] if ax == 'z' else [(c - d, a), (c + d, a)]; return [zat(*q, lv) for q in p]
for h in OP:
    ax, c, a0, a1, y0, y1 = (h[k] for k in ('ax', 'c', 'a0', 'a1', 'y0', 'y1')); lv = lvl(h); za, zb = side(ax, c, (a0 + a1) / 2, y0, lv); ins = [q for q in (za, zb) if q in Z and not Z[q]['out']]; k = h['kind']
    ext = abs(c - 7.85) < .01 or abs(abs(c) - 14.85) < .01 or abs(c + .85) < .01; t = .15 if ext else .1; H.at(ins[0], lv)
    if k == 'open': reveal(h, 'trim' if False else 'w:' + ins[0], -t, t, sill=False)
    if k == 'door':
        t = .15 if c == 15 else .1; m = c - .15 if c == 15 else c
        if c == 15: h['c'] = m = 14.85
        H.at(h['room'], lv)
        for s in (-1, 1):   # 문틀
            q = a0 if s < 0 else a1; bar('walnut', ax, m, min(q, q - s * .035), max(q, q - s * .035), y0, y1, -t - .006, t + .006)
            for u in (-1, 1): bar('walnut', ax, m, min(q - s * .035, q + s * .03), max(q - s * .035, q + s * .03), y0, y1 + .03, *sorted((u * (t), u * (t + .014))), bev=.003)
        bar('walnut', ax, m, a0, a1, y1 - .035, y1, -t - .006, t + .006)
        for u in (-1, 1): bar('walnut', ax, m, a0 - .03, a1 + .03, y1 - .035, y1 + .03, *sorted((u * t, u * (t + .0142))), bev=.003)
        # 문받이: 닫힌 문짝 뒤에서 틈을 막는다. 문턱은 두 방 바닥이 만나는 금을 덮는다
        r = Z[h['room']]['r']; into = 1 if ((r[2] + r[3]) if ax == 'z' else (r[0] + r[1])) / 2 > m else -1; sd = sorted((into * .052, into * .020))
        for q0, q1 in ((a0 + .034, a0 + .052), (a1 - .052, a1 - .034)): bar('walnut', ax, m, q0, q1, y0, y1 - .035, *sd, bev=.002)
        bar('walnut', ax, m, a0 + .052, a1 - .052, y1 - .053, y1 - .034, *sd, bev=.002); bar('walnut', ax, m, a0 + .03, a1 - .03, y0 - .004, y0 + .0065, -t - .012, t + .012, bev=.003)
        H.doors.append(dict(t='hinge', ax=ax, c=m, a0=a0 + .038, a1=a1 - .038, y0=y0 + .008, y1=y1 - .04, sw=h['sw'], t0=t, open=1, za=za, zb=zb, lv=lv, room=h['room']))
    if k == 'win':
        reveal(h, 'w:' + ins[0], -t, t); glaze(ax, c, a0, a1, y0, y1, h['n'], za, zb, slide=h.get('slide', ()), kind='frost' if h.get('frost') else 'clear', track=bool(h.get('slide')))
    if k == 'wineglass':
        reveal(h, 'walnut', -t, t, sill=False); glaze(ax, c, a0, a1, y0, y1, 3, za, zb, fr=.035, dep=.05, slide=[(2, -1, 0)], sl='bronze')
    if k == 'garagedoor':
        H.at('garage', 0); reveal(h, 'white', -t, t, sill=False); H.doors.append(dict(t='garage', ax=ax, c=c - .05, a0=a0, a1=a1, y0=y0, y1=y1, open=0, za=za, zb=zb, lv=0, room='garage'))

# 큰 유리벽
H.at('study', 0); glaze('z', -5.85, -14.7, -8.7, G0, C0, 3, 'out', 'study', slide=[(1, 1, 1)])
H.at('living', 0); E4 = [-8.3, -5.5, -2.7, .1, 2.85]; glaze('z', -5.85, -8.3, 2.85, G0, C0, 4, 'out', 'living', slide=[(1, -1, 1), (2, 1, 1)], div=E4, dep=.14)
H.at('living', 1); bar('frame', 'z', -5.85, -8.3, 2.85, C0, C0 + .11, -.07, .07); glaze('z', -5.85, -8.3, 2.85, C0 + .11, C2, 4, 'out', 'living', div=E4, dep=.14, track=False)
H.at('dining', 0); glaze('z', -5.85, 3.15, 8.85, G0, C0, 3, 'out', 'dining', slide=[(1, 1, 1)]); H.at('kitchen', 0); glaze('z', -5.85, 9.15, 14.7, G0, C0, 3, 'out', 'kitchen', slide=[(1, -1, 1)])
H.at('bed2', 1); glaze('z', -5.85, -14.7, -8.7, F2, C2, 3, 'out', 'bed2', slide=[(1, -1, 1)]); H.at('master', 1); glaze('z', -5.85, 3.15, 9.4, F2, C2, 3, 'out', 'master', slide=[(1, 1, 1)]); H.at('mbath', 1); glaze('z', -5.85, 9.6, 14.7, F2, C2, 2, 'out', 'mbath', track=False)
H.at('hall', 0); glaze('z', 7.85, -3.4, .42, G0, C0, 2, 'hall', 'out', div=[-3.4, -1.45, .42]); glaze('z', 7.85, 1.98, 2.85, G0, C0, 1, 'hall', 'out'); bar('frame', 'z', 7.85, .42, 1.98, 3.02, C0, -.07, .07)
H.doors.append(dict(t='pivot', ax='z', c=7.85, a0=.44, a1=1.96, y0=.012, y1=3.0, open=1, za='hall', zb='out', lv=0, room='hall'))
H.at('hall', 1); bar('bronze', 'z', 7.85, -3.4, 2.85, C0, C0 + .16, -.09, .09); glaze('z', 7.85, -3.4, 2.85, C0 + .16, C2, 4, 'hall', 'out', div=[-3.4, -1.45, .42, 1.98, 2.85], track=False)
H.at('hall', 0); glaze('x', 3, 2.65, 7.55, G0, C0, 2, 'hall', 'court', slide=[(0, 1, 1)]); H.at('hall', 1); bar('frame', 'x', 3, 2.65, 7.55, C0, C0 + .11, -.06, .06); glaze('x', 3, 2.65, 7.55, C0 + .11, C2, 2, 'hall', 'court', track=False)
H.at('corr1', 0); glaze('z', 2.5, 3.15, 7.9, G0, C0, 2, 'corr1', 'court'); H.at('corr2', 1); glaze('z', 2.5, 3.15, 7.9, F2, C2, 2, 'corr2', 'court', track=False)
# 천창
H.at('hall', 2); H.glass.append(dict(ax='y', c=RT + .06, a0=-2.9, a1=2.4, y0=2.9, y1=3.9, za='hall', zb='out', kind='clear', lv=2))
for x in (-2.9, -1.13, .63, 2.4): H.box('frame', x - .025, x + .025, RT + .02, RT + .1, 2.88, 3.92, bev=.004)
for z in (2.88, 3.92): H.box('frame', -2.93, 2.43, RT + .0, RT + .1, z - .03, z + .03, bev=.004)

# ───────── 2층 난간, 계단 ─────────
def rail(pts, y, zone_, lv, h=1.0, post=False):
    """유리 난간: 바닥 홈틀 + 유리 + 얇은 손잡이"""
    H.at(zone_, lv, 'out' if zone_ in ('facade', 'terrace') else None)
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        L = math.hypot(bx - ax, bz - az); n = max(1, round(L / 1.5)); X = abs(bx - ax) > abs(bz - az)
        for i in range(n):
            a = (ax + (bx - ax) * i / n, az + (bz - az) * i / n); b = (ax + (bx - ax) * (i + 1) / n, az + (bz - az) * (i + 1) / n)
            if X: q0, q1 = sorted((a[0], b[0])); H.glass.append(dict(ax='z', c=az, a0=q0 + .012, a1=q1 - .012, y0=y + .03, y1=y + h, za=zone_, zb=zone_, kind='rail', lv=lv))
            else: q0, q1 = sorted((a[1], b[1])); H.glass.append(dict(ax='x', c=ax, a0=q0 + .012, a1=q1 - .012, y0=y + .03, y1=y + h, za=zone_, zb=zone_, kind='rail', lv=lv))
        x0, x1, z0, z1 = min(ax, bx), max(ax, bx), min(az, bz), max(az, bz); e = .022
        H.box('frame', x0 - e, x1 + e, y, y + .055, z0 - e, z1 + e, bev=.004); H.box('bronze', x0 - .02, x1 + .02, y + h, y + h + .035, z0 - .02, z1 + .02, bev=.008); H.solid(x0 - .04, x1 + .04, y, y + h + .1, z0 - .04, z1 + .04)
rail([(-8.4, .5), (2.9, .5)], F2, 'gallery', 1); rail([(-2.02, 2.5), (2.85, 2.5)], F2, 'gallery', 1)
for a, b, c in ((-14.95, -8.75, None), (3.05, 14.95, None)): rail([(a, -6.0), (a, -7.72), (b, -7.72), (b, -6.0)] if a > 0 else [(a, -6.0), (a, -7.72), (b, -7.72)], F2, 'facade', 1)
rail([(15.15, -.92), (25.42, -.92), (25.42, 7.92), (15.15, 7.92)], F2 + .1, 'terrace', 1)
# 계단: 옆으로 4단 + 참 + 14단. 한 단 18cm
SW, RI = (-3.38, -2.1), .18; tr = []
for i in range(4): tr.append((-.98 - .28 * i - .30, -.98 - .28 * i, 6.42, 7.62, (i + 1) * RI))
tr.append((SW[0], SW[1] + .02, 6.42, 7.62, 5 * RI))
for i in range(14): z1 = 6.42 - .275 * i; tr.append((SW[0], SW[1], z1 - .30, z1, (6 + i) * RI))
H.at('hall', 0); es = glow('stair', 9, '#ffc890')
for i, (x0, x1, z0, z1, y) in enumerate(tr):
    H.box('tread', x0, x1, y - .075, y, z0, z1, bev=.008, div=.3); H.solid(x0, x1, y - .12, y, z0, z1)
    if i < 4: H.box(es, x1 - .05, x1 - .035, y - .082, y - .075, z0 + .06, z1 - .06); H.lamp(x1 - .045, y - .09, (z0 + z1) / 2, WARM, .5, d=[0, -1, 0], n=1, grp='stair', u=[0, 0, .5], v=[.01, 0, 0])
    elif i > 4: H.box(es, x0 + .06, x1 - .06, y - .082, y - .075, z1 - .05, z1 - .035); H.lamp((x0 + x1) / 2, y - .09, z1 - .045, WARM, .5, d=[0, -1, 0], n=1, grp='stair', u=[.5, 0, 0], v=[0, 0, .01])
H.at('hall', 0); H.box('frame', SW[1] - .012, SW[1] + .012, 0, .9, 6.42 - .012, 6.42 + .012)
def slopeglass(x, za, zb, ya, yb, h): H.glass.append(dict(ax='s', c=x, a0=za, a1=zb, y0=ya, y1=yb, h=h, za='hall', zb='hall', kind='rail', lv=0))
slopeglass(SW[1] + .02, 6.40, 2.52, .98, F2 + .02, 1.0); H.rod('bronze', (SW[1] + .02, .98 + 1.0, 6.40), (SW[1] + .02, F2 + 1.02, 2.5), .019, seg=10); H.solid(SW[1], SW[1] + .05, 0, F2 + 1, 2.5, 6.42)
# 계단 밑 정원
H.floor('pebble', R(-3.4, -2.2, 2.75, 6.1), .03, dens=22); H.box('basaltcap', -2.2, -2.12, 0, .09, 2.7, 6.15, bev=.006); H.box('basaltcap', -3.4, -2.12, 0, .09, 2.62, 2.7, bev=.006); H.box('basaltcap', -3.4, -2.12, 0, .09, 6.15, 6.23, bev=.006)
# 가족 거실과 현관 사이 나무살 가림막
H.at('lounge', 1)
for i in range(37): z = 2.72 + i * .137; H.box('tread', -3.56, -3.46, F2, C2, z, z + .045, bev=.004, div=.75)
H.solid(-3.58, -3.44, F2, C2, 2.6, 7.7); H.at('hall', 0)

# ───────── 벽난로 ─────────
H.at('living', 0)
H.box('stoneB', -8.3, -7.72, 0, .34, -5.55, -2.3, bev=.008, div=.3, solid=True)
H.box('gloss', -8.3, -8.285, .55, 1.25, -5.0, -3.0); fz = glow('fire', 6, '#ff9a4a')
H.box('bronze', -8.3, -8.24, .50, .55, -5.05, -2.95, bev=.004); H.box('bronze', -8.3, -8.24, 1.25, 1.30, -5.05, -2.95, bev=.004); H.box('bronze', -8.3, -8.24, .55, 1.25, -5.05, -5.0, bev=.004); H.box('bronze', -8.3, -8.24, .55, 1.25, -3.0, -2.95, bev=.004)
H.lamp(-8.1, .85, -4.0, (1, .45, .16), 7, d=[1, 0, 0], n=1, grp='fire', u=[0, .2, 0], v=[0, 0, .9])
H.info['fire'] = [-8.27, .56, -4.95, -3.05]

# ───────── 붙박이 ─────────
def doorsline(sl, ax, c, a0, a1, y0, y1, w, dirn, gap=.004, th=.02, handle=None):
    """문짝이 나란한 수납장 앞면. dirn: 앞을 보는 쪽(+1/-1)"""
    n = max(1, round((a1 - a0) / w)); w = (a1 - a0) / n
    for i in range(n):
        lo, hi = a0 + w * i + gap / 2, a0 + w * (i + 1) - gap / 2; q = sorted((c, c + dirn * th)); bar(sl, ax, 0, lo, hi, y0, y1, *q, bev=.003, div=.45)
        if handle:
            hy, hh = handle; e = hi - .05 if i % 2 == 0 else lo + .05; q = sorted((c + dirn * th, c + dirn * (th + .022))); bar('bronze', ax, 0, e - .006, e + .006, hy, hy + hh, *q, bev=.003)
# 주방: 뒤쪽 키 큰 장
H.at('kitchen', 0); H.box('cabdark', 9.25, 13.05, 0, .1, -.12, .4); H.box('cab', 9.2, 9.225, 0, 3.0, -.26, .4, bev=.003); H.box('cab', 13.05, 13.075, 0, 3.0, -.26, .4, bev=.003); H.box('cabdark', 9.225, 13.05, .1, 2.98, -.235, .4)
H.solid(9.2, 13.08, 0, 3.0, -.27, .4); H.face('w:kitchen', 13.075, -.2, 9.2, -.2, 3.0, C0)
doorsline('cab', 'z', -.235, 9.23, 10.43, .1, 2.18, .6, -1, handle=(.85, .9)); doorsline('cab', 'z', -.235, 9.23, 13.05, 2.185, 2.97, .637, -1)
H.box('steel', 10.44, 11.34, .1, 2.18, -.262, -.235, bev=.004, div=.45); H.box('black', 10.888, 10.892, .75, 2.18, -.2635, -.25); H.box('black', 10.44, 11.34, .745, .752, -.2635, -.25); H.box('bronze', 10.855, 10.867, .95, 1.9, -.3, -.262, bev=.004); H.box('bronze', 10.913, 10.925, .95, 1.9, -.3, -.262, bev=.004); H.box('bronze', 10.55, 11.23, .66, .672, -.3, -.262, bev=.004)
doorsline('cab', 'z', -.235, 11.35, 12.0, .1, .56, .65, -1); doorsline('cab', 'z', -.235, 11.35, 12.0, 1.80, 2.18, .65, -1)
H.box('gloss', 11.35, 12.0, .565, 1.15, -.258, -.235, bev=.004); H.box('gloss', 11.35, 12.0, 1.155, 1.795, -.258, -.235, bev=.004); H.box('steel', 11.38, 11.97, 1.07, 1.085, -.3, -.285, bev=.004); H.box('steel', 11.38, 11.97, 1.70, 1.715, -.3, -.285, bev=.004)
doorsline('cab', 'z', -.235, 12.01, 13.05, .1, 2.18, .52, -1, handle=(.85, .9))
# 주방: 창가 조리대
H.box('cabdark', 14.16, 14.7, 0, .1, -5.6, -1.3); H.box('cabdark', 14.12, 14.7, .1, .87, -5.6, -1.3); doorsline('cab', 'x', 14.12, -5.6, -1.3, .1, .8, .614, -1); H.solid(14.05, 14.7, 0, .93, -5.62, -1.28)
sk = R(14.2, 14.6, -3.9, -3.1); H.slab(R(14.05, 14.7, -5.62, -1.28).difference(sk), .87, .91, 'stoneW', 'stoneW', 'stoneW'); H.face('stoneW', 14.69, -5.62, 14.69, -1.28, .91, 1.05) if False else H.box('stoneW', 14.675, 14.7, .91, 1.05, -5.62, -1.28)
for q in rings(R(13, 16, -5, -2).difference(sk))[1:]:
    for (ax, az), (bx, bz) in zip(q[:-1], q[1:]): H.face('steel', ax, az, bx, bz, .68, .87)
H.floor('steel', sk, .68); H.lathe('black', 14.4, .681, -3.5, [(0, .002), (.035, .002), (.04, 0)], 16)
def tap(x, y, z, dx, dz, h=.3, r=.013, sl='bronze'):
    H.lathe(sl, x, y, z, [(.026, 0), (.026, .012), (r, .02), (r, h - .06)], 14)
    p = [VEC(x, y + h - .06, z)] + [VEC(x + dx * (1 - math.cos(t)) * .5, y + h - .06 + math.sin(t) * math.hypot(dx, dz) * .5, z + dz * (1 - math.cos(t)) * .5) for t in np.linspace(.2, math.pi, 9)] + [VEC(x + dx, y + h - .12, z + dz)]
    for a, b in zip(p[:-1], p[1:]): H.rod(sl, a, b, r, seg=10, cap=False)
    H.rod(sl, (x + dz * .2, y + .05, z + dx * .2), (x + dz * .2 + .0, y + .05, z + dx * .2 + .001) if False else (x, y + .05, z), .008, seg=8); H.rod(sl, (x, y + .05, z), (x + (abs(dz) > 0) * .07, y + .075, z + (abs(dx) > 0) * .07), .008, seg=8)
tap(14.63, .91, -3.5, -.24, 0, .38)
# 주방: 섬 조리대 (대리석 폭포 상판 + 골진 나무)
ix0, ix1, iz0, iz1 = 10.0, 13.1, -3.3, -2.15
H.slab(R(ix0, ix1, iz0, iz1), .87, .93, 'stoneW', 'stoneW', 'stoneW'); H.slab(R(ix0, ix0 + .06, iz0, iz1), 0, .87, None, None, 'stoneW'); H.slab(R(ix1 - .06, ix1, iz0, iz1), 0, .87, None, None, 'stoneW'); H.solid(ix0, ix1, 0, .93, iz0, iz1)
H.box('cabdark', ix0 + .06, ix1 - .06, 0, .87, iz0 + .34, iz1 - .03); doorsline('cab', 'z', iz1 - .03, ix0 + .062, ix1 - .062, .1, .8, .745, 1)
n = 74
for i in range(n): x = ix0 + .075 + (ix1 - ix0 - .15) * i / (n - 1); H.rod('cab', (x, .02, iz0 + .34), (x, .87, iz0 + .34), .0195, seg=6, cap=False)
H.box('gloss', 11.2, 12.0, .93, .936, -2.95, -2.42, bev=.002)
for x, z, r in ((11.4, -2.81, .1), (11.4, -2.56, .075), (11.8, -2.81, .075), (11.8, -2.56, .1)): H.lathe('steel', x, .9362, z, [(r - .003, 0), (r - .003, .0004), (r, .0004), (r, 0)], 28)
# 와인실 선반, 신발장, 책장은 가구 쪽에서 만든다 (bottles, shoes, books)
H.at('pass', 0); H.box('cabdark', -5.7, -3.6, 0, .08, 7.18, 7.7); H.box('cabdark', -5.7, -3.6, .08, 2.9, 7.14, 7.7); doorsline('walnut', 'z', 7.14, -5.7, -3.6, .08, 2.9, .525, -1); H.solid(-5.7, -3.6, 0, 3, 7.12, 7.7); H.face('w:pass', -3.6, 7.12, -5.7, 7.12, 2.9, C0)
# 손님 화장실: 돌 세면대와 거울
H.at('powder', 0); H.box('stoneB', -8.4, -7.92, .72, .88, 5.75, 7.35, bev=.006, div=.3, solid=True); H.lathe('ceram', -8.13, .88, 6.55, [(0, .02), (.12, .025), (.18, .07), (.2, .13), (.19, .13), (.17, .075), (.115, .035), (0, .03)], 28); H.lathe('brass', -8.13, .912, 6.55, [(0, .004), (.02, .003), (.022, 0)], 14)
H.rod('brass', (-8.4, 1.18, 6.55), (-8.17, 1.18, 6.55), .011); H.rod('brass', (-8.17, 1.18, 6.55), (-8.17, 1.13, 6.55), .011); H.rod('brass', (-8.4, 1.18, 6.75), (-8.35, 1.18, 6.75), .02)
H.info['mirrors'] = []
def mirror(ax, c, dirn, a0, a1, y0, y1, k, lv, fr='brass'):
    H.at(k, lv); q = sorted((c, c + dirn * .02)); bar(fr, ax, 0, a0 - .012, a1 + .012, y0 - .012, y1 + .012, *q, bev=.003); q = sorted((c + dirn * .02, c + dirn * .0215)); bar('mirror', ax, 0, a0, a1, y0, y1, *q); H.info['mirrors'].append(dict(ax=ax, c=c + dirn * .0216, d=dirn, a0=a0, a1=a1, y0=y0, y1=y1, z=k, lv=lv))
mirror('x', -8.4, 1, 5.95, 7.15, 1.25, 2.5, 'powder', 0)
# 손님 욕실: 세면대, 샤워 부스
def vanity(ax, wall, dirn, a0, a1, y, k, lv, n=1, wood='walnut', top='stoneW', dep=.5):
    H.at(k, lv); q = sorted((wall, wall + dirn * dep)); f = (lambda sl, u0, u1, v0, v1, w0, w1, **kw: H.box(sl, u0, u1, v0, v1, w0, w1, **kw)) if ax == 'z' else (lambda sl, u0, u1, v0, v1, w0, w1, **kw: H.box(sl, w0, w1, v0, v1, u0, u1, **kw))
    f(wood, a0, a1, y + .42, y + .8, *q, bev=.004); doorsline(wood, ax, wall + dirn * dep, a0 + .004, a1 - .004, y + .425, y + .795, .6, dirn); f(top, a0 - .005, a1 + .005, y + .8, y + .84, *sorted((wall, wall + dirn * (dep + .03))), bev=.003, solid=True)
    H.solid(*((a0, a1, y + .4, y + .84, *q) if ax == 'z' else (*q, y + .4, y + .84, a0, a1)))
    for i in range(n):
        a = a0 + (a1 - a0) * (i + .5) / n; m = wall + dirn * .29; x, z = (a, m) if ax == 'z' else (m, a)
        H.lathe('ceram', x, y + .84, z, [(0, .02), (.12, .024), (.185, .06), (.2, .125), (.19, .125), (.172, .065), (.115, .034), (0, .03)], 28); H.lathe('steel', x, y + .871, z, [(0, .004), (.02, .003), (.022, 0)], 14)
        w = wall + dirn * .06; tx, tz = (a, w) if ax == 'z' else (w, a); tap(tx, y + .84, tz, 0 if ax == 'z' else dirn * .15, dirn * .15 if ax == 'z' else 0, .27, .011, 'bronze')
def shower(x0, x1, z0, z1, y, k, lv, head, glass_, hc=2.3):
    """바닥 물매 + 배수구 + 해바라기 샤워기 + 유리 칸막이"""
    H.at(k, lv); H.box('steel', (x0 + x1) / 2 - .3, (x0 + x1) / 2 + .3, y, y + .003, z1 - .14, z1 - .07); hx, hz = head
    H.lathe('bronze', hx, y + hc, hz, [(0, 0), (.15, 0), (.15, .012), (.02, .02), (.012, .03)], 28); H.rod('bronze', (hx, y + hc + .02, hz), (hx, Z[k]['y1'], hz), .011)
    for ax, c, a0, a1 in glass_: pane(ax, c, a0, a1, y + .01, y + 2.1, k, k, 'shower'); bar('bronze', ax, c, a0, a1, y, y + .012, -.012, .012); bar('bronze', ax, c, a0, a1, y + 2.1, y + 2.112, -.012, .012); H.solid(*((a0, a1, y, y + 2.1, c - .03, c + .03) if ax == 'z' else (c - .03, c + .03, y, y + 2.1, a0, a1)))
vanity('z', 4.8, 1, 13.0, 14.6, 0, 'gbath', 0); mirror('z', 4.8, 1, 13.05, 14.55, 1.2, 2.3, 'gbath', 0); shower(13.2, 14.7, 6.4, 7.7, 0, 'gbath', 0, (14.2, 7.1), [('z', 6.4, 13.6, 14.7)])
vanity('x', -14.7, 1, .0 + .1, 1.7, F2, 'bath2', 1); mirror('x', -14.7, 1, .15, 1.65, F2 + 1.15, F2 + 1.55, 'bath2', 1); shower(-14.7, -13.3, 1.9, 2.4, F2, 'bath2', 1, (-14.0, 2.1), []) if False else None
shower(-12.6, -11.3, -.4, .5, F2, 'bath2', 1, (-12.0, 0.0), [('x', -12.7, -.4, .45)])
# 안방 욕실: 두 사람 세면대, 큰 샤워실
vanity('x', 14.7, -1, -4.6, -2.4, F2, 'mbath', 1, 2); mirror('x', 14.7, -1, -4.55, -2.45, F2 + 1.1, F2 + 1.8, 'mbath', 1); shower(9.6, 11.2, -3.2, -1.3, F2, 'mbath', 1, (10.1, -2.3), [('x', 11.3, -3.3, -2.35)]) if False else None
shower(11.4, 13.0, -2.4, -1.3, F2, 'mbath', 1, (12.3, -1.85), [('z', -2.45, 11.95, 13.4), ('x', 13.4, -2.45, -1.3)])
# 세탁실
H.at('util', 0); H.box('cab', 12.4, 14.7, .9, .93, 4.0, 4.6, bev=.004); H.box('cab', 13.75, 14.7, 0, .9, 4.05, 4.6, bev=.004); H.solid(12.4, 14.7, 0, .93, 4.0, 4.6); H.box('cab', 12.4, 14.7, 1.6, 2.4, 4.25, 4.6, bev=.004); doorsline('cab', 'z', 4.25, 12.4, 14.7, 1.6, 2.4, .575, -1)
for x in (12.73, 13.39):
    H.box('ceram', x - .3, x + .3, .01, .87, 4.03, 4.6, bev=.012); H.lathe('steel', 0, 0, 0, [(.2, 0), (.215, .02), (.18, .035), (.17, .02)], 28) if False else None
    P0 = 4.03
    for r0, r1, d0, d1, sl in ((.215, .20, 0, .025, 'steel'), (.20, .165, .025, .03, 'steel'), (.165, 0, .03, .012, 'gloss')):
        q = [i / 28 * 2 * math.pi for i in range(29)]; Pp, Nn, Uu, Ii = [], [], [], []
        for i, t in enumerate(q): Pp += [(x + r0 * math.cos(t), .42 + r0 * math.sin(t), P0 - d0), (x + r1 * math.cos(t), .42 + r1 * math.sin(t), P0 - d1)]; Nn += [(0, 0, -1)] * 2; Uu += [(0, 0)] * 2
        for i in range(28): a = i * 2; Ii += [a, a + 1, a + 3, a, a + 3, a + 2]
        H.mesh(sl, Pp, Nn, Uu, Ii)
    H.box('gloss', x - .27, x + .27, .76, .83, 4.022, 4.03, bev=.002)
# 영화관: 뒷줄 단, 화면 벽, 흡음판
H.at('theatre', 0); H.slab(R(-14.7, -8.6, -.4, 2.35).difference(R(-10.2, -8.6, .55, 2.35)), 0, .24, 'f:theatre', None, 'f:theatre'); H.solid(-14.7, -10.2, 0, .24, -.4, 2.35); H.solid(-10.2, -8.6, 0, .24, -.4, .55)
H.box('black', -14.1, -9.2, .55, 3.0, 7.62, 7.7, bev=.01); H.info['screen'] = [-14.0, -9.3, .62, 2.93, 7.615]
for z in np.arange(.55, 6.8, 1.25):
    for x, d in ((-14.7, 1),): H.box('acou', x, x + .07, .55, 2.75, z, z + 1.15, bev=.02, div=.4)
for z in np.arange(2.6, 6.8, 1.25): H.box('acou', -8.67, -8.6, .55, 2.75, z, z + 1.15, bev=.02, div=.4)
es = glow('theatre', 5, '#ffcf9a'); H.box(es, -14.7, -10.2, .20, .212, 2.35, 2.356); H.lamp(-12.4, .2, 2.4, WARM, 1.6, d=[0, -.4, 1], n=1, u=[2.2, 0, 0], v=[0, .005, 0])
for z in (1.7, 4.2, 6.7):
    for x, d in ((-14.63, 1),): H.box('brass', x, x + .06, 1.75, 2.1, z - .08, z + .08, bev=.01); H.box(es, x + .01, x + .05, 1.744, 1.75, z - .06, z + .06); H.box(es, x + .01, x + .05, 2.1, 2.106, z - .06, z + .06); H.lamp(x + .08, 2.13, z, WARM, 1.2, d=[0, 1, 0], n=1.5); H.lamp(x + .08, 1.72, z, WARM, 1.2, d=[0, -1, 0], n=1.5)
for z in (2.95, 5.45):
    x = -8.72; H.box('brass', x - .0, x + .06, 1.75, 2.1, z - .7, z - .54, bev=.01); H.lamp(x - .05, 2.13, z - .62, WARM, 1.2, d=[0, 1, 0], n=1.5); H.lamp(x - .05, 1.72, z - .62, WARM, 1.2, d=[0, -1, 0], n=1.5)
# 드레스룸 옷장 틀은 가구 쪽(옷과 함께), 차고 공구벽도 가구 쪽

# ───────── 천장 조명 ─────────
def down(k, lv, pts, y, w=5, n=9, col=WARM, e=26):
    H.at(k, lv); sl = glow(k, e)
    for x, z in pts:
        H.lathe('trim' if k not in ('theatre', 'wine', 'powder') else 'black', x, y, z, [(.045, 0), (.05, -.004), (.056, 0)][::-1], 18); q = [i / 14 * 2 * math.pi for i in range(14)]
        H.mesh(sl, [(x, y - .001, z)] + [(x + .045 * math.cos(t), y - .001, z + .045 * math.sin(t)) for t in q], [(0, -1, 0)] * 15, [(0, 0)] * 15, sum([[0, 1 + i, 1 + (i + 1) % 14] for i in range(14)], [])); H.lamp(x, y - .01, z, col, w, r=.045, d=[0, -1, 0], n=n)
gr = lambda x0, x1, nx, z0, z1, nz: [(x0 + (x1 - x0) * (i / (nx - 1) if nx > 1 else .5), z0 + (z1 - z0) * (j / (nz - 1) if nz > 1 else .5)) for i in range(nx) for j in range(nz)]
down('living', 1, gr(-7.6, 2.0, 5, -5.0, -.6, 3), C2, 13, 12); down('living', 0, gr(-7.6, 2.0, 5, 1.5, 1.5, 1), C0, 5); down('dining', 0, [(3.9, -4.9), (8.1, -4.9), (3.9, -.6), (6, -.4), (8.1, -.6)], C0, 4.5)
down('kitchen', 0, gr(9.9, 13.4, 4, -.85, -.85, 1) + gr(13.7, 13.7, 1, -5, -1.9, 3) + [(10, -5), (12, -5)], C0, 5); down('hall', 1, [(-.6, 5.0), (1.8, 5.0), (.6, 6.8)], C2, 14, 12); down('corr1', 0, gr(4, 14.2, 6, 1.5, 1.5, 1), C0, 4); down('pass', 0, [(-4.7, 3.6), (-4.7, 5.2), (-4.7, 6.6)], C0, 4)
down('study', 0, gr(-13.9, -9.6, 3, -5.2, -1.4, 2), C0, 4.5); down('theatre', 0, gr(-13.6, -9.7, 3, 1.0, 5.6, 2), C0, 2.6); down('wine', 0, gr(-7.6, -6.6, 2, 3.4, 4.6, 2), C0, 2.2); down('powder', 0, [(-7.1, 6.0), (-7.1, 7.2), (-8.0, 6.55)], C0, 3); down('guest', 0, gr(8.9, 11.3, 2, 3.3, 7.0, 3), C0, 4)
down('util', 0, [(13, 3.4), (14.2, 3.4)], C0, 5, col=NEUT); down('gbath', 0, [(13.1, 5.6), (14.2, 5.6), (14.0, 7.1)], C0, 4.5); down('gallery', 1, gr(-7.8, 2.2, 6, 1.5, 1.5, 1), C2, 4); down('corr2', 1, gr(4, 8.6, 3, 1.5, 1.5, 1), C2, 4); down('stub', 1, [(-10.4, 1.5), (-9.2, 1.5), (-9.8, .2)], C2, 3.2)
down('lounge', 1, gr(-7.7, -4.4, 2, 3.4, 7.0, 3), C2, 4.5); down('master', 1, gr(3.9, 8.7, 3, -5.2, -.4, 2), C2, 4.5); down('mbath', 1, [(10.4, -5), (12.2, -5), (14.1, -5), (14.1, -3.4), (11, -3.4), (12.6, -1.8)], C2, 4.5); down('dress', 1, gr(10.4, 13.9, 3, -.4, 1.6, 2), C2, 4, col=NEUT)
down('game', 1, gr(8.9, 14.1, 3, 3.3, 7.1, 2), C2, 3.5); down('bed2', 1, gr(-14, -9.5, 3, -5.2, -1.3, 2), C2, 4.2); down('bath2', 1, [(-13.9, .9), (-12.2, 1.6), (-12, 0)], C2, 4.5); down('bed3', 1, gr(-14, -9.5, 3, 3.3, 7.1, 2), C2, 4.2)
# 차고: 육각 빛
H.at('garage', 0); sl = glow('garage', 9, '#f3f6ff'); hexs = set(); a = .78
for i in range(-3, 4):
    for j in range(-2, 3): cx, cz = 20.3 + i * a * 1.5, 3.4 + (j + (i % 2) * .5) * a * math.sqrt(3); hexs |= {tuple(sorted(((round(cx + a * math.cos(q * math.pi / 3), 3), round(cz + a * math.sin(q * math.pi / 3), 3)), (round(cx + a * math.cos((q + 1) * math.pi / 3), 3), round(cz + a * math.sin((q + 1) * math.pi / 3), 3))))) for q in range(6)}
for p0, p1 in hexs:
    if not all(15.4 < p[0] < 25 and -.5 < p[1] < 7.4 for p in (p0, p1)): continue
    d = VEC(p1[0] - p0[0], 0, p1[1] - p0[1]); L = np.linalg.norm(d); d /= L; e = np.cross(d, (0, 1, 0)) * .014; q = [VEC(p0[0], C0 - .02, p0[1]) + d * .02, VEC(p1[0], C0 - .02, p1[1]) - d * .02]
    H.mesh(sl, [q[0] - e, q[0] + e, q[1] + e, q[1] - e], [(0, -1, 0)] * 4, [(0, 0)] * 4, [0, 1, 2, 0, 2, 3] if np.cross(q[1] - q[0], e)[1] > 0 else [0, 2, 1, 0, 3, 2]); m = (q[0] + q[1]) / 2; H.lamp(m[0], C0 - .03, m[2], (.95, .97, 1), 1.25, d=[0, -1, 0], n=1, u=list(d * L * .45), v=list(e * .9))
# 간접등: 거실 난간 밑, 주방 섬 밑, 안방 머리맡
def strip(k, lv, x0, x1, y, z0, z1, d, w, off=.02):
    H.at(k, lv); sl = glow(k, 26); H.box(sl, x0, x1, y, y + .01, z0, z1); H.lamp((x0 + x1) / 2 + d[0] * off, y + .005 + d[1] * off, (z0 + z1) / 2 + d[2] * off, WARM, w, d=d, n=1, u=[(x1 - x0) / 2, 0, 0] if x1 - x0 > z1 - z0 else [0, 0, (z1 - z0) / 2], v=[.004, 0, 0] if x1 - x0 <= z1 - z0 else [0, 0, .004])
strip('kitchen', 0, 10.1, 13.0, .855, iz0 + .3, iz0 + .31, [0, -1, 0], 3); strip('living', 0, -7.74, -7.725, .02, -5.5, -2.35, [1, 0, 0], 2.4) if False else None

# ───────── 지붕 ─────────
H.at('facade', 2, 'out'); ROOF = R(-15.6, 15.6, -8.3, 8.7).difference(R(3.15, 7.9, 2.65, 7.7)).difference(SKY).difference(FIN)
IN2 = R(-15, 15, -6, 8)
H.at('facade', 1, 'out'); H.ceil('soffit', ROOF.difference(IN2), C2, dens=9); H.ceil('white', W2U.intersection(IN2), C2 + .001, dens=2) if False else None
H.at('facade', 2, 'out'); H.slab(ROOF, C2, RT, 'gravel', None, 'white', dens=8)
for q in (R(-15.6, 15.6, -8.3, 8.7).difference(R(-15.45, 15.45, -8.15, 8.55)), R(3.0, 8.05, 2.5, 7.85).difference(R(3.15, 7.9, 2.65, 7.7))): H.slab(q.difference(FIN), RT, RT + .13, 'white', None, 'white', dens=8)
for i in range(6):   # 태양광판
    for j in range(2): x, z = -13.6 + i * 1.75, 2.2 + j * 2.6; H.planar('solar', (x, RT + .15, z), (1, 0, 0), (0, .25, -.968), rect(0, 0, 1.65, 2.1), dens=6) if False else H.mesh('solar', [(x, RT + .12, z + 2.0), (x + 1.65, RT + .12, z + 2.0), (x + 1.65, RT + .62, z), (x, RT + .62, z)], [(0, .97, .243)] * 4, [(0, 0), (1.65, 0), (1.65, 2.06), (0, 2.06)], [0, 1, 2, 0, 2, 3]); H.box('steel', x + .1, x + .14, RT, RT + .58, z + .02, z + .06); H.box('steel', x + 1.5, x + 1.54, RT, RT + .58, z + .02, z + .06)
# 돌 날개벽 위쪽 + 굴뚝
H.at('facade', 2, 'out'); H.slab(FIN, C2, 7.5, 'basaltcap', None, 'basalt', dens=10); H.slab(R(-9.15, -7.85, -5.1, -2.9), RT, 8.5, 'basaltcap', None, 'basalt', dens=10)
H.at('facade', 0, 'out'); H.slab(FIN.intersection(R(-9, -8, -9, -6)), -.4, 0, None, None, 'basalt', dens=10)
# 1층 처마(2층 발코니) 밑면, 발코니 바닥
H.at('facade', 0, 'out'); H.ceil('soffit', U([BAL1, BAL2]).difference(FIN), C0, dens=9); H.at('facade', 1, 'out'); H.floor('deck', U([BAL1, BAL2]).difference(W2U).difference(FIN), F2 + .01, dens=10)
H.at('facade', 0, 'out'); H.floor('basaltcap', R(3.15, 7.9, 7.7, 8), C0, dens=8); H.at('facade', 0, 'out')
# 앞면 흰 액자: 2층 둘레를 0.7m 내밀어 창에 깊이를 준다. 바닥 둘레 돌띠
for a, b in ((-15.6, -3.1), (7.75, 15.6)):
    H.slab(R(a, b, 8.0, 8.7), F2 - .36, F2 - .04, 'white', 'white', 'white', dens=10)
    for x in (a, b - .32): H.slab(R(x, x + .32, 8.0, 8.7), F2 - .04, C2, None, None, 'white', dens=10)
H.at('facade', 0, 'out'); H.slab(U([R(-15.02, 15.02, -6.02, 8.02), R(15, 25.52, -1.02, 8.02)]).difference(R(3.0, 8, 2.5, 8.0)), -.4, -.001, None, None, 'basaltcap', dens=5)
# 현관 차양
H.at('facade', 0, 'out'); CAN = R(-3.9, 3.4, 8.0, 10.4); H.slab(CAN, 3.22, 3.46, 'gravel', 'soffit', 'white', dens=10); H.box('frame', 3.0, 3.1, 0, 3.22, 10.15, 10.25, bev=.006); H.box('frame', -3.6, -3.5, 0, 3.22, 10.15, 10.25, bev=.006)
# 옥상 정원
H.at('terrace', 1, 'out'); TER = R(15, 25.5, -1, 8); H.floor('paver', TER.difference(R(15.0, 15.02, -1, 8)), F2 + .1, dens=10)
H.box('white', 15.0, 25.5, F2, F2 + .16, 7.8, 8.0, bev=.004); H.box('white', 15.0, 25.5, F2, F2 + .16, -1.0, -.8, bev=.004); H.box('white', 25.3, 25.5, F2, F2 + .16, -1, 8, bev=.004)
PL = [R(22.6, 25.2, -.7, .3), R(24.2, 25.2, .3, 7.6), R(15.4, 19.0, -.7, .1)]
for p in PL: H.slab(p, F2 + .1, F2 + .55, None, None, 'cedar', dens=10); H.floor('soil', p.buffer(-.04, join_style=2), F2 + .5, dens=6); H.slab(p.difference(p.buffer(-.04, join_style=2)), F2 + .5, F2 + .56, 'frame', None, None); H.solid(p.bounds[0], p.bounds[2], F2, F2 + .55, p.bounds[1], p.bounds[3])

# ───────── 마당 ─────────
H.at('deck', 9, 'out'); DK = -.05; POOL, JAC, PIT = R(-6, 9, -15.5, -11), R(10.1, 12.5, -14.7, -12.3), R(-14, -9.4, -14.7, -10.2); STEP = R(12.95, 14.75, -15.5, -15.0)
cop = U([POOL.buffer(.35, join_style=2), JAC.buffer(.3, join_style=2), PIT.buffer(.3, join_style=2)]).intersection(R(-15, 15, -15.5, -6)); DECKA = R(-15, 15, -15.5, -6)
H.floor('deck', DECKA.difference(cop).difference(FIN).difference(STEP), DK, dens=10); H.floor('coping', cop.difference(U([POOL, JAC, PIT])), DK + .003, dens=10)
H.slab(R(-15, 15, -15.5, -6).difference(U([POOL, JAC, PIT])), -4.6, DK, None, None, None)
for c in rings(DECKA)[0:1]:
    for (ax, az), (bx, bz) in zip(c[:-1], c[1:]):
        if abs(az + 6) < .01 and abs(bz + 6) < .01: continue
        if abs(az + 15.5) < .01 and abs(bz + 15.5) < .01:
            for a, b, s, t in ((-15, -6, 'basalt', DK), (-6, 9, 'pool', DK - .06), (9, 15, 'basalt', DK)): H.face(s, b, az, a, bz, -4.6, t, dens=8) if bx < ax else H.face(s, a, az, b, bz, -4.6, t, dens=8)
        else: H.face('basalt', ax, az, bx, bz, -4.6, DK, dens=8)
for g, y, s in ((POOL, -1.45, 'pool'), (JAC, -.95, 'pool')):   # 물속
    H.floor(s, g, y, dens=8); a = rings(R(-20, 20, -20, 0).difference(g))[1:]
    for c in a:
        for (ax, az), (bx, bz) in zip(c[:-1], c[1:]): H.face(s, ax, az, bx, bz, y, DK - (.06 if abs(az + 15.5) < .01 and abs(bz + 15.5) < .01 else 0), dens=8)
H.box('pool', 9.0 - 1.6, 9.0, -1.45, -.45, -15.4, -11.0, bev=.01) if False else None
for i in range(4): H.box('pool', -6, -6 + .35 * (4 - i), -1.45 + .3 * i, -1.15 + .3 * i, -13.6, -11, bev=.01)
H.box('pool', 10.1, 10.55, -.95, -.5, -14.7, -12.3, bev=.01); H.box('pool', 12.05, 12.5, -.95, -.5, -14.7, -12.3, bev=.01); H.box('pool', 10.55, 12.05, -.95, -.5, -14.7, -14.25, bev=.01)
H.slab(R(-6, 9, -16.75, -15.5), -4.0, -.55, 'pebble', None, 'basalt', dens=6); H.box('basaltcap', -6.1, 9.1, -4.0, -.42, -16.9, -16.75, bev=.008, div=.6)
# 불멍 자리 (움푹한 둥근 소파)
H.floor('paver', PIT, -.6, dens=12)
for c in rings(R(-20, 0, -20, 0).difference(PIT))[1:]:
    for (ax, az), (bx, bz) in zip(c[:-1], c[1:]): H.face('basalt', ax, az, bx, bz, -.6, DK, dens=12)
for i in range(2): H.box('coping', -9.4 - .35 * (2 - i), -9.4, -.6 + .18 * i, -.42 + .18 * i, -11.6, -10.2, bev=.008, solid=True)
H.box('coping', -12.4, -11.2, -.6, -.22, -13.0, -11.8, bev=.01, div=.25, solid=True); H.box('black', -12.25, -11.35, -.24, -.215, -12.85, -11.95); H.info['pit'] = [-11.8, -.21, -12.4, .38]
H.lamp(-11.8, -.05, -12.4, (1, .45, .16), 9, r=.2, grp='pit')
# 바다로 내려가는 계단
for i in range(20): z1 = -15.0 - .3 * i; y = DK - .18 * (i + 1); H.box('coping', 12.95, 14.75, y - .45, y, z1 - .3, z1, bev=.006, div=.6, solid=True)
for x in (12.9, 14.8): H.box('basaltcap', x - .05, x + .05, -.05, 0, -15.0, -15.5) if False else None
# 집 앞
LAWN = R(-30, 34, 8, 31); DRV = Polygon([(15.3, 8), (25.4, 8), (25.4, 13.5), (21.2, 17), (21.2, 31), (16.4, 31), (16.4, 15), (15.3, 13.5)]); PATH = U([R(-1.4, 3.6, 8, 14.6), R(3.6, 16.4, 11.9, 14.6)])
H.at('front', 9, 'out'); H.floor('paver', DRV, -.06, dens=5); H.floor('coping', PATH.difference(DRV), -.055, dens=7)
BEDS = U([R(-15, -3.9, 8, 9.6), R(3.6, 15.0, 8, 9.4)]); H.floor('soil', BEDS.difference(U([PATH, DRV])), -.07, dens=5)
H.slab(U([DRV, PATH]), -.32, -.0601, None, None, 'basaltcap', dens=5)
for x0, x1, z0, z1 in ((-15, -3.9, 9.6, 9.63), (-3.93, -3.9, 8.05, 9.6), (3.6, 15.3, 9.4, 9.43)): H.box('black', x0, x1, -.3, -.035, z0, z1)   # 화단 쇠 테두리
YARD = U([R(-30, 34, 8, 31), R(-30, -15, -8, 8), R(25.5, 34, -8, 8), R(15, 25.5, -8, -1)]).difference(U([DRV, PATH, BEDS])); H.floor('lawn', YARD, -.1, dens=4); H.info['lawn'] = [list(map(list, p.exterior.coords)) for p in polys(YARD)]
for x0, x1, z0, z1 in ((15, 15.0, -6, -1),): pass
H.at('front', 9, 'out')
def drystone(x0, x1, z0, z1, h=1.25): H.slab(R(x0, x1, z0, z1), -.4, h - .1, 'drywall', None, 'drywall', dens=7); H.solid(x0, x1, -.4, h, z0, z1); H.info.setdefault('drystone', []).append([x0, x1, z0, z1, h - .1])
drystone(-30.3, 16.0, 31, 31.55); drystone(21.6, 34.3, 31, 31.55); drystone(-30.85, -30.3, -8, 31.55); drystone(34.3, 34.85, -8, 31.55)
for x in (15.7, 21.3): H.box('basaltcap', x, x + .5, -.4, 1.75, 30.95, 31.6, bev=.02, solid=True)
for x0, x1 in ((-30.85, -15.0), (15.0, 34.85)): H.slab(R(x0, x1, -8.45, -7.95), -2.6, .02, 'basaltcap', None, 'drywall', dens=7)   # 잔디 끝 낮은 턱
for y in (.35, .8, 1.25): H.rod('cedar', (16.0, y, 31.28), (18.3, y + (.35 - y) * 0, 31.28), .055, seg=8) if False else None
# 중정: 물 그릇과 나무 자리
H.at('court', 0, 'out'); CT = R(3, 8, 2.5, 8).difference(W1U.buffer(-.02, join_style=2)); bas = R(6.1, 7.7, 2.9, 5.6); H.floor('pebble', CT.difference(bas).difference(R(3.15, 5.2, 4.3, 5.5)), -.04, dens=14); H.slab(R(3.15, 5.2, 4.35, 5.45), -.04, .0, 'coping', None, 'coping', dens=12)
H.slab(bas.difference(bas.buffer(-.1, join_style=2)), -.04, .28, 'basaltcap', None, 'basaltcap', dens=14); H.floor('stoneB', bas.buffer(-.1, join_style=2), .02, dens=10); H.solid(6.1, 7.7, 0, .3, 2.9, 5.6); H.info['basin'] = [6.2, 7.6, 3.0, 5.5, .22]

# ───────── 바깥 등 ─────────
eo = glow('out', 20, '#ffcf98'); H.at('facade', 0, 'out')
def outdown(pts, y, w=5, n=8):
    for x, z in pts: H.box(eo, x - .04, x + .04, y - .004, y, z - .04, z + .04); H.lamp(x, y - .012, z, WARM, w, r=.04, d=[0, -1, 0], n=n, grp='out')
outdown(gr(-13.8, -9.8, 3, -7.0, -7.0, 1) + gr(4, 14, 5, -7.0, -7.0, 1), C0, 5); outdown([(-2.6, 9.3), (-.2, 9.3), (2.4, 9.3)], 3.22, 6); H.at('facade', 1, 'out'); outdown(gr(-13.8, -9.8, 3, -7.2, -7.2, 1) + gr(4, 14, 5, -7.2, -7.2, 1) + gr(-7, 2, 4, -7.2, -7.2, 1), C2, 6)
for z in (-8.6, -7.4): H.lamp(-8.95, .02, z, WARM, 6, r=.04, d=[0, 1, 0], n=10, grp='out'); H.lamp(-8.05, .02, z, WARM, 6, r=.04, d=[0, 1, 0], n=10, grp='out')
for x in (15.35, 18.65, 21.95, 25.25): H.at('facade', 0, 'out'); H.box('bronze', x - .06, x + .06, 1.9, 2.25, 8.0, 8.09, bev=.006); H.box(eo, x - .045, x + .045, 1.894, 1.9, 8.02, 8.08); H.box(eo, x - .045, x + .045, 2.25, 2.256, 8.02, 8.08); H.lamp(x, 1.87, 8.1, WARM, 4, d=[0, -1, 0], n=3, grp='out'); H.lamp(x, 2.28, 8.1, WARM, 4, d=[0, 1, 0], n=3, grp='out')
for x in (-14, -12, -10): H.lamp(x, .05, 8.35, WARM, 5, d=[0, 1, 0], n=8, grp='out')
for x in (4.0, 6.9): H.lamp(x, .05, 8.35, WARM, 5, d=[0, 1, 0], n=8, grp='out')
H.lamp(4.6, .06, 6.6, WARM, 7, d=[0, 1, 0], n=3, grp='out'); H.lamp(5.6, .06, 6.0, WARM, 7, d=[0, 1, 0], n=3, grp='out')
# 정원등 (낮은 기둥등)
BOL = [(-2.0, 11), (4.2, 11.4), (-2.0, 14.4), (8, 15.1), (12, 15.1), (15.7, 17), (15.7, 22), (15.7, 27), (21.9, 19), (21.9, 25), (-14.4, -8.6), (-3, -10.3), (3, -10.3), (9.6, -10.3), (14.6, -10.4)]
H.at('front', 9, 'out')
for x, z in BOL: y = DK if z < 0 else -.1; H.box('frame', x - .045, x + .045, y, y + .55, z - .045, z + .045, bev=.004); H.box(eo, x - .05, x + .05, y + .47, y + .51, z - .05, z + .05); H.lamp(x, y + .45, z, WARM, 2.4, r=.05, d=[0, -1, 0], n=1, grp='out')
H.info['poollights'] = [(-3.5, -.8, -11.02), (1.5, -.8, -11.02), (6.5, -.8, -11.02), (11.3, -.6, -12.32)]
for i, (x, y, z) in enumerate(H.info['poollights']): H.lamp(x, y, z - .05, (.55, .95, 1.0), 16 if i < 3 else 6, r=.1, d=[0, -.1, -1], n=1.2, grp='out')

# ───────── 땅과 바위 ─────────
import land
H.at('land', 9, 'out'); S('terrain', tex='sand', tint='#b9a57f', r=.95); S('rock', tex='rock', tint='#4b4846', r=.9); Tp = land.terrain(); H.mesh('terrain', *Tp); H.at('rocks', 9, 'out')
rs = np.random.RandomState(7); RK = [land.rock(i, 3) for i in range(5)]; RS = [land.rock(i, 2) for i in range(5)]; H.info['rocks'] = []
def putrock(x, z, s, dy=-.25, k=None, y=None):
    P0, N0, F0 = (RK if s > 1.0 else RS)[rs.randint(5) if k is None else k]; a = rs.rand() * 6.28; c, q = math.cos(a), math.sin(a); M = np.array([[c, 0, q], [0, 1, 0], [-q, 0, c]]); p = P0 * s * (1 + (rs.rand(3) - .5) * .3) @ M.T; y = float(land.height(x, z)) if y is None else y; p = p + VEC(x, y + dy * s, z)
    H.mesh('rock', p, N0 @ M.T, np.stack([p[:, 0] + p[:, 1] * .5, p[:, 2] + p[:, 1] * .5], 1), F0); H.info['rocks'].append([round(float(v), 2) for v in (x, y, z, s)])
for x in np.linspace(-15, 12, 17): putrock(x + rs.rand() - .5, -16.9 - rs.rand() * 1.3 - (.8 if -6.5 < x < 9.5 else 0), .5 + rs.rand() * .75, -.1)
for sd in (-1, 1):
    for i in range(20): x = sd * (16.2 + rs.rand() * 27); putrock(x, -11.5 - rs.rand() * 6.5, .45 + rs.rand() * 1.1)
    for i in range(16): x = sd * (24 + rs.rand() * 42); putrock(x, -28 - rs.rand() * 20, .5 + rs.rand() ** 2 * 2.6, -.3)
for x, z, s in ((-5.6, 11.4, .55), (-6.6, 11.9, .35), (5.2, 16.4, .6), (6.1, 16.9, .38), (11.5, 18.8, .7), (-11, 17.5, .8), (-12.2, 18.1, .45)): putrock(x, z, s, .1, y=-.1); H.solid(x - s * .7, x + s * .7, -.2, s * .5, z - s * .6, z + s * .6)

# ───────── 부딪힘: 벽과 바닥 ─────────
def boxes(g):   # 직각 다각형을 상자들로
    out = []
    for p in polys(g):
        xs = sorted({round(c[0], 4) for r in [p.exterior] + list(p.interiors) for c in r.coords}); zs = sorted({round(c[1], 4) for r in [p.exterior] + list(p.interiors) for c in r.coords}); rows = []
        for z0, z1 in zip(zs[:-1], zs[1:]):
            row = []
            for x0, x1 in zip(xs[:-1], xs[1:]):
                if p.contains(Point((x0 + x1) / 2, (z0 + z1) / 2)):
                    if row and abs(row[-1][1] - x0) < 1e-6: row[-1][1] = x1
                    else: row.append([x0, x1])
            rows.append((z0, z1, row))
        act = {}
        for z0, z1, row in rows:
            new = {}
            for a in row:
                k = tuple(a)
                if k in act and abs(act[k][1] - z0) < 1e-6: new[k] = (act[k][0], z1)
                else: new[k] = (z0, z1)
            for k, v in act.items():
                if k not in new or new[k][0] != v[0]: out.append((k[0], k[1], v[0], v[1]))
            act = new
        out += [(k[0], k[1], v[0], v[1]) for k, v in act.items()]
    return out
def wallsolid(w, y0, y1, hs):
    ys = sorted({y0, y1} | {min(max(h['y0'], y0), y1) for h in hs} | {min(max(h['y1'], y0), y1) for h in hs}); done = []
    for a, b in zip(ys[:-1], ys[1:]):
        g = [R(h['a0'], h['a1'], h['c'] - .21, h['c'] + .21) if h['ax'] == 'z' else R(h['c'] - .21, h['c'] + .21, h['a0'], h['a1']) for h in hs if h['y0'] <= a + 1e-6 and h['y1'] >= b - 1e-6]
        for q in boxes(w.difference(U(g)) if g else w): done.append([*q, a, b])
    done.sort(); out = []
    for q in done:   # 위아래로 같은 상자는 합친다
        for o in out:
            if o[:4] == q[:4] and abs(o[5] - q[4]) < 1e-6: o[5] = q[5]; break
        else: out.append(q)
    for x0, x1, z0, z1, a, b in out: H.solid(x0, x1, a, b, z0, z1)
wallsolid(W1U, G0, C0, H1); wallsolid(W2U, F2, C2, H2)
for q in boxes(SLAB): H.solid(q[0], q[1], C0, F2, q[2], q[3])
for q in boxes(ROOF): H.solid(q[0], q[1], C2, RT, q[2], q[3])
H.solid(-15, 25.5, -.4, 0, -6, 8); H.solid(15, 25.5, F2, F2 + .1, -1, 8)
for q in boxes(DECKA.difference(U([POOL, JAC, PIT, STEP]))): H.solid(q[0], q[1], -.5, DK, q[2], q[3])
H.solid(*PIT.bounds[0:1], PIT.bounds[2], -1, -.6, PIT.bounds[1], PIT.bounds[3])

# ───────── 저장 ─────────
if __name__ == '__main__':
    tot = [0, 0]; area = 0
    for k, (lm, vt, g) in H.ch.items():
        for j, p in enumerate((lm, vt)):
            c = p.cat()
            if c: tot[j] += len(c['i'])
    area = sum(c[0] * c[1] for c in H.charts)
    print('묶음', len(H.ch), '빛그림 삼각형', tot[0], '꼭짓점 삼각형', tot[1], '빛그림 조각', len(H.charts), '칸', area, '=', round(area ** .5), '^2', '재질', len(S.names), '등', len(H.lamps), '유리', len(H.glass), '문', len(H.doors), '상자', len(H.solids))
    # 모형 보기에서 벽을 자른 자리를 덮는 면
    import mapbox_earcut as EC; caps = []; HO = lambda h: R(h['a0'], h['a1'], h['c'] - .21, h['c'] + .21) if h['ax'] == 'z' else R(h['c'] - .21, h['c'] + .21, h['a0'], h['a1'])
    for w, hs, y in ((W1U, H1, 2.2), (W2U, H2, F2 + 2.2)):
        g = [HO(h) for h in hs if h['y0'] < y < h['y1']]; q = U([w.difference(U(g))] + [rect(s_[0], s_[4], s_[1], s_[5]) for s_ in H.solids if s_[2] < y - .02 and s_[3] > y + .02 and s_[1] - s_[0] < 9 and s_[5] - s_[4] < 9 and -16 < s_[0] < 26 and -6.2 < s_[4] < 8.2]).buffer(-.001, join_style=2); T = []
        for p in polys(q):
            if p.area < .004: continue
            rs = [np.array(r.coords)[:-1] for r in [p.exterior, *p.interiors]]; v = np.concatenate(rs).astype(np.float64); t = EC.triangulate_float64(v, np.cumsum([len(r) for r in rs]).astype(np.uint32)); T += v[t].reshape(-1).round(3).tolist()
        caps.append(dict(y=y, t=T))
    pickle.dump(dict(caps=caps, ch={k: (a.cat(), b.cat(), g) for k, (a, b, g) in H.ch.items()}, charts=H.charts, slots=list(zip(S.names, S.data)), lamps=H.lamps, glass=H.glass, doors=H.doors, solids=H.solids, info=H.info, zones=Z,
                     w1=[(list(p.exterior.coords), [list(r.coords) for r in p.interiors]) for p in polys(W1U)], w2=[(list(p.exterior.coords), [list(r.coords) for r in p.interiors]) for p in polys(W2U)]), open(OUT + '/house.pkl', 'wb'))
