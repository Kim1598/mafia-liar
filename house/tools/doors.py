# 문짝: 여닫이, 현관 돌쩌귀 문, 차고 문 한 칸, 미닫이 틀 (크기는 house.pkl 에서 읽는다). 손잡이로 옮기지 않는 물건이라 목록에는 안 나온다
import os, sys, pickle
from furn1 import *
WD = os.environ.get('HOUSE', (sys.argv[1] if len(sys.argv) > 1 else '.') + '/house.pkl'); DO = pickle.load(open(WD, 'rb'))['doors']
def dm(n, **k): m = Model(n, '문', '', mount='hold', **k); ALL.append(m); return m
def lever(m, x, y, z0, sgn):
    for s in (-1, 1):
        z = s * z0; m.lathe('brass', [(0, 0), (.026, 0), (.027, .003), (.024, .008), (0, .009)], 0, 0, 0, 24) if 0 else None
        with m.at(x, y, z, rx=90 * s): m.lathe('brass', [(.027, 0), (.027, .006), (.024, .009), (0, .009)], seg=24, crease=40)
        m.rod('brass', (x, y, z), (x, y, z + s * .052), .009, seg=14); m.tube('brass', [(x, y, z + s * .050), (x + sgn * .02, y, z + s * .056), (x + sgn * .125, y, z + s * .056)], [.009, .009, .0085], seg=12)
        with m.at(x, y - .075, z, rx=90 * s): m.lathe('brass', [(.020, 0), (.020, .005), (.018, .007), (0, .007)], seg=20, crease=40)
SZ = sorted({round(d['a1'] - d['a0'], 3) for d in DO if d['t'] == 'hinge'})
for i, w in enumerate(SZ):   # 여닫이: 돌쩌귀가 x=0, 문짝은 +x 쪽
    m = dm('door%d' % i, wd=w); h = 2.348; t = .021; w_ = m.slot('wood', 'walnut', edit='문', tint='#71503a'); m.box(w_, .001, w - .002, 0, h, -t, t, r=.0025, g=1)
    for s in (-1, 1):
        for x in np.arange(.105, w - .06, .105): m.box('dark', x - .0022, x + .0022, .012, h - .012, *sorted((s * (t - .0006), s * (t + .0005))), r=0, skip=('-z' if s > 0 else '+z') + '+x-x+y-y')
    lever(m, w - .062, 1.0, t, -1); [m.rod('brass', (-.004, y, t + .002), (-.004, y + .10, t + .002), .0065, seg=10) for y in (.22, 1.10, 2.02)]
d = [q for q in DO if q['t'] == 'pivot'][0]; w, h = d['a1'] - d['a0'], d['y1'] - d['y0']; m = dm('pivot', wd=w); w_ = m.slot('wood', 'walnut', edit='문', tint='#7a573d'); PV = .24; m.box('black', -PV + .004, w - PV - .004, 0, h, -.022, .022, r=.002); n = 19
for i in range(n): x = -PV + .006 + i * (w - .012) / n; [m.box(w_, x + .0015, x + (w - .012) / n - .0015, .004, h - .004, *sorted((s * .020, s * (.040 if i % 3 else .034))), r=.004, g=1) for s in (-1, 1)]
[(m.box('brass', w - PV - .20, w - PV - .165, .55, 2.05, *sorted((s * .078, s * .098)), r=.006, n=2), [m.rod('brass', (w - PV - .1825, y, s * .038), (w - PV - .1825, y, s * .080), .009, seg=12) for y in (.72, 1.88)]) for s in (-1, 1)]
m = dm('gsec', wd=2.9); wd, hh = 2.896, .506; b_ = m.slot('in', edit='안쪽', tint='#d8d7d3', r=.5); o_ = m.slot('out', 'walnut', edit='바깥쪽', tint='#8a5f40'); m.box(b_, -wd / 2, wd / 2, .002, hh, -.022, .012, r=.002); m.box(b_, -wd / 2, wd / 2, hh - .01, hh + .02, -.014, .004, r=.002)
for i in range(4): m.box(o_, -wd / 2 + .001, wd / 2 - .001, .004 + i * hh / 4 + .002, .004 + (i + 1) * hh / 4 - .004, .010, .024, r=.003, g=0)
[m.box('steel', x - .02, x + .02, .0, .07, -.034, -.022, r=.003) for x in (-1.40, -.48, .48, 1.40)]
for i, d in enumerate([q for q in DO if q['t'] == 'slide']):   # 미닫이 틀: 가운데가 x=0
    w, h = d['a1'] - d['a0'], d['y1'] - d['y0']; m = dm('slide%d' % i, wd=round(w, 4)); f = m.slot('frame', tint='#2c2a29', r=.42, m=.75, edit='틀'); q = .05; z = .017; [m.box(f, *b, -z, z, r=.003) for b in ((-w / 2, w / 2, 0, q + .012), (-w / 2, w / 2, h - q, h), (-w / 2, -w / 2 + q, q, h - q), (w / 2 - q, w / 2, q, h - q))]; s = 1 if d['sh'] < 0 else -1
    [(m.box('brass', s * (w / 2 - .025) - .009, s * (w / 2 - .025) + .009, .80 if h > 2.4 else .7, 1.25 if h > 2.4 else 1.1, *sorted((u * .017, u * .032)), r=.005, n=2)) for u in (-1, 1)]
