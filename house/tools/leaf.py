# 잎, 꽃, 나무껍질 그림판을 그린다: python leaf.py <assets> <미리보기 폴더>
# 한 장(1024x1024)에 칸을 나눠 담고, 바깥은 투명. 칸 자리는 CELL 에 있고 plants.py 가 같이 쓴다
import sys, math, colorsys, subprocess, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
CELL = dict(olive=(0, 0, 256, 256), maple=(256, 0, 256, 256), pine=(512, 0, 256, 256), camel=(768, 0, 256, 256), hydl=(0, 256, 256, 256), hydf=(256, 256, 192, 192), shrub=(448, 256, 256, 256), blade=(704, 256, 320, 256), white=(256, 448, 64, 64), frond=(0, 512, 512, 160), plume=(512, 512, 96, 320), lav=(608, 512, 128, 256), trail=(736, 512, 128, 320), bark=(864, 512, 160, 320), tuft=(0, 672, 320, 200), fern=(320, 672, 192, 192), rose=(0, 872, 256, 152), daisy=(256, 872, 256, 152), reed=(512, 832, 224, 192), ivy=(736, 832, 288, 192))
def uv(n, pad=2): x, y, w, h = CELL[n]; return (x + pad) / 1024, (y + pad) / 1024, (w - 2 * pad) / 1024, (h - 2 * pad) / 1024
if __name__ == '__main__':
    A, PV = sys.argv[1:3]; Z = 4; full = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0)); rs = np.random.RandomState(5)
    def col(h, s, v, j=0, js=0, jv=0): r = colorsys.hsv_to_rgb((h + (rs.rand() - .5) * j) % 1, min(1, max(0, s + (rs.rand() - .5) * js)), min(1, max(0, v + (rs.rand() - .5) * jv))); return tuple(int(c * 255) for c in r)
    mulc = lambda c, k: tuple(int(min(255, max(0, v * k))) for v in c)
    class Cv:
        def __init__(s, n): s.n = n; _, _, w, h = CELL[n]; s.w, s.h = w, h; s.im = Image.new('RGBA', (w * Z, h * Z), (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im)
        def poly(s, p, c): s.d.polygon([(x * Z, y * Z) for x, y in p], fill=c + (255,))
        def line(s, p, c, w): s.d.line([(x * Z, y * Z) for x, y in p], fill=c + (255,), width=max(1, int(round(w * Z))), joint='curve')
        def dot(s, x, y, r, c, sq=1): s.d.ellipse([(x - r) * Z, (y - r * sq) * Z, (x + r) * Z, (y + r * sq) * Z], fill=c + (255,))
        def leaf(s, x, y, a, L, W, c, bend=0, tipw=.9, vein=1.18, veins=0, shape=1.0, light=1, edge=0):
            t = np.linspace(0, 1, 15); an = a + bend * t; dx, dy = np.cos(an), np.sin(an); px = x + np.concatenate([[0], np.cumsum((dx[1:] + dx[:-1]) / 2)]) * L / 14; py = y + np.concatenate([[0], np.cumsum((dy[1:] + dy[:-1]) / 2)]) * L / 14; w = W / 2 * np.sin(np.pi * t ** shape) ** tipw
            if edge: w = w * (1 + edge * np.where(np.arange(15) % 2, 1, -1) * (t > .15) * (t < .95))
            l = [(px[i] - dy[i] * w[i], py[i] + dx[i] * w[i]) for i in range(15)]; r = [(px[i] + dy[i] * w[i], py[i] - dx[i] * w[i]) for i in range(15)]; m = list(zip(px, py)); k = 1.10 if (dx[7] * -.4 + dy[7] * .9) > 0 else .90
            s.poly(m + l[::-1], mulc(c, k * light)); s.poly(m + r[::-1], mulc(c, (2 - k) * light))
            if veins:
                for j in range(1, veins + 1):
                    i = int(2 + 10 * j / (veins + 1)); q = min(14, i + 2)
                    for e in (l, r): s.line([m[i], ((e[q][0] * .82 + m[q][0] * .18), (e[q][1] * .82 + m[q][1] * .18))], mulc(c, vein * light), max(.35, W * .018))
            s.line(m[:-1], mulc(c, vein * light * 1.03), max(.4, W * .045)); return m[-1]
        def done(s, sh=0):
            x, y, w, h = CELL[s.n]; full.paste(s.im.resize((w, h), Image.LANCZOS) if 0 else reduce_(s.im), (x, y))
    def reduce_(im):   # 투명한 곳의 색이 섞이지 않게 줄인다
        a = np.asarray(im, float) / 255; h, w = a.shape[0] // Z, a.shape[1] // Z; p = a[..., :3] * a[..., 3:]; f = lambda q: q.reshape(h, Z, w, Z, -1).mean((1, 3)); al = f(a[..., 3:]); c = f(p) / np.maximum(al, 1e-6); return Image.fromarray(np.clip(np.concatenate([c, al], -1) * 255 + .5, 0, 255).astype(np.uint8), 'RGBA')
    # 올리브 가지: 가늘고 긴 잎, 뒤집힌 잎은 은빛
    c = Cv('olive')
    for br in range(5):
        x, y = 128 + (br - 2) * 9, 254; a = -math.pi / 2 + (br - 2) * .33; pts = [(x, y)]; n = 13
        for i in range(n): a += (rs.rand() - .5) * .16; x += math.cos(a) * 17.5; y += math.sin(a) * 17.5; pts.append((x, y))
        c.line(pts, (112, 98, 76), 2.4)
        for i in range(2, n + 1):
            for sd in (-1, 1): g = rs.rand() < .28; c.leaf(*pts[i], a + sd * (.55 + .5 * rs.rand()), 40 + 14 * rs.rand(), 9.5, col(.23, .20, .66, .03, .06, .1) if g else col(.235, .42, .44, .03, .12, .16), bend=-sd * .25 * rs.rand(), shape=.95)
        c.leaf(*pts[-1], a, 40, 9, col(.235, .4, .5))
    c.done()
    # 단풍
    def mleaf(c, x, y, a, L, k):
        P = []; an = [-2.35, -1.45, -.72, 0, .72, 1.45, 2.35]; ln = [.42, .74, .95, 1.06, .95, .74, .42]; c0 = (x + math.cos(a) * L * .12, y + math.sin(a) * L * .12)
        for i, (q, l) in enumerate(zip(an, ln)):
            for dq, dl in ((-.13, .60), (-.05, .86), (0, 1), (.05, .86), (.13, .60)): P.append((c0[0] + math.cos(a + q + dq) * L * l * dl, c0[1] + math.sin(a + q + dq) * L * l * dl))
            if i < 6: m = (q + an[i + 1]) / 2; P.append((c0[0] + math.cos(a + m) * L * .30, c0[1] + math.sin(a + m) * L * .30))
        P.append((x - math.cos(a) * L * .04, y - math.sin(a) * L * .04)); c.poly(P, k); [c.line([c0, (c0[0] + math.cos(a + q) * L * l * .86, c0[1] + math.sin(a + q) * L * l * .86)], mulc(k, 1.22), .8) for q, l in zip(an, ln)]; c.line([(x, y), (x - math.cos(a) * L * .35, y - math.sin(a) * L * .35)], mulc(k, .7), 1)
    c = Cv('maple')
    for br in range(4):
        x, y = 128, 252; a = -math.pi / 2 + (br - 1.5) * .5; p = [(x, y)]
        for i in range(9): a += (rs.rand() - .5) * .3; x += math.cos(a) * 24; y += math.sin(a) * 24; p.append((x, y))
        c.line(p, (84, 52, 42), 1.8)
    for i in range(46): r = 112 * math.sqrt(rs.rand()); t = rs.rand() * 6.28; k = i / 46; mleaf(c, 128 + r * math.cos(t), 122 + r * .98 * math.sin(t), math.pi / 2 + (rs.rand() - .5) * 2.2, 20 + 9 * rs.rand(), mulc(col(.025, .80, .74, .055, .14, .18), .62 + .42 * k))
    c.done()
    # 솔잎
    c = Cv('pine')
    for br in range(3): c.line([(128, 254), (128 + (br - 1) * 34, 150), (128 + (br - 1) * 62, 60 + 16 * abs(br - 1))], (92, 74, 56), 4)
    for lay in range(3):
        for i in range(23):
            q = rs.rand(); br = rs.randint(3) - 1; cx = 128 + br * 66 * q ** .8 + (rs.rand() - .5) * 46; cy = 232 - 178 * q + (rs.rand() - .5) * 26; a0 = -math.pi / 2 + br * .4 + (rs.rand() - .5) * .8; k = .56 + .22 * lay
            for j in range(34): a = a0 + (rs.rand() - .5) * 2.7; L = 30 + 22 * rs.rand(); c.leaf(cx, cy, a, L, 2.5, mulc(col(.265, .56, .46, .035, .15, .14), k), bend=(rs.rand() - .5) * .5, tipw=.5)
            c.dot(cx, cy, 2.2, (120, 96, 62))
    c.done()
    # 동백: 반들거리는 잎과 붉은 꽃
    c = Cv('camel')
    for br in range(5):
        x, y = 128, 254; a = -math.pi / 2 + (br - 2) * .42; p = [(x, y)]
        for i in range(8): a += (rs.rand() - .5) * .25; x += math.cos(a) * 26; y += math.sin(a) * 26; p.append((x, y))
        c.line(p, (96, 78, 60), 2.4)
    for i in range(74): r = 108 * math.sqrt(rs.rand()); t = rs.rand() * 6.28; k = i / 74; c.leaf(128 + r * math.cos(t), 128 + r * math.sin(t), rs.rand() * 6.28, 40 + 12 * rs.rand(), 20, mulc(col(.33, .62, .40, .03, .1, .1), .55 + .55 * k), veins=3, vein=1.35, tipw=.8)
    for x, y, r in ((86, 92, 25), (172, 142, 27), (120, 194, 22)):
        for q in (1, .72): [c.dot(x + math.cos(i * 1.047 + q) * r * .52 * q, y + math.sin(i * 1.047 + q) * r * .52 * q, r * .56 * q, col(.985, .84, .80 if i % 2 else .70, .01)) for i in range(6)]
        c.dot(x, y, r * .27, (236, 190, 66)); [c.dot(x + (rs.rand() - .5) * r * .5, y + (rs.rand() - .5) * r * .5, 1.5, (255, 228, 130)) for _ in range(16)]
    c.done()
    # 수국: 잎과 꽃송이(흰색으로 그려 색을 입힌다)
    c = Cv('hydl')
    for i in range(30): r = 92 * math.sqrt(rs.rand()); t = rs.rand() * 6.28; k = i / 30; c.leaf(128 + r * math.cos(t) * .8, 128 + r * math.sin(t) * .8, t + (rs.rand() - .5) * 1.4, 66 + 14 * rs.rand(), 40, mulc(col(.29, .56, .52, .03, .1, .08), .5 + .55 * k), veins=6, vein=1.24, tipw=.72, shape=.86, edge=.05)
    c.done(); c = Cv('hydf')
    for i in range(260):
        r = 92 * math.sqrt(rs.rand() if i > 60 else .85 + .15 * rs.rand()); t = rs.rand() * 6.28; x, y = 96 + r * .92 * math.cos(t), 96 + r * .92 * math.sin(t); l = .66 + .30 * (1 - ((x - 80) ** 2 + (y - 70) ** 2) / 26000) ** 1.0 + (rs.rand() - .5) * .10; l *= .72 + .30 * i / 260; a = rs.rand() * 1.57; s = 7.2 + 1.8 * rs.rand(); v = col(.66, .05, 1.0, .1, .05, .04)
        [c.dot(x + math.cos(a + q * 1.571) * s * .62, y + math.sin(a + q * 1.571) * s * .62, s * .60, mulc(v, l * (1 - .05 * (q % 2)))) for q in range(4)]; c.dot(x, y, 1.3, mulc((226, 226, 170), l))
    c.done()
    # 회양목 같은 잔잎
    c = Cv('shrub')
    for i in range(420): r = 118 * math.sqrt(rs.rand()); t = rs.rand() * 6.28; k = i / 420; c.leaf(128 + r * math.cos(t), 128 + r * math.sin(t), rs.rand() * 6.28, 19 + 7 * rs.rand(), 9.5, mulc(col(.262, .58, .52, .04, .14, .12), .42 + .68 * k), tipw=.7)
    c.done()
    # 풀잎, 억새 잎, 짧은 풀, 갈대
    def blades(n, N, hmin, hmax, sp, wd, hue, sat, val, dry=.12, by=None):
        c = Cv(n); W, H = c.w, c.h
        for i in range(N):
            k = i / N; x = W / 2 + (rs.rand() - .5) * W * sp * .35; a = -math.pi / 2 + (rs.rand() - .5) * 1.5 * sp; L = H * (hmin + (hmax - hmin) * rs.rand()); b = math.copysign(1, math.cos(a) + 1e-3) * (.25 + .9 * rs.rand() * abs(math.cos(a)) * 1.6); t = np.linspace(0, 1, 14); an = a + b * t ** 1.6; px = x + np.concatenate([[0], np.cumsum(np.cos(an[1:]))]) * L / 13; py = H - 1 + np.concatenate([[0], np.cumsum(np.sin(an[1:]))]) * L / 13; q = col(.13, .42, .74, .03, .1, .1) if rs.rand() < dry else col(hue, sat, val, .04, .14, .14); w = wd * (.7 + .6 * rs.rand()) * (1 - t) ** .6 * (.55 + .45 * np.minimum(1, t * 5)); lo = .42 + .30 * k
            for j in range(13):
                kk = lo + (1.12 - lo) * t[j] ** .8; nx, ny = -math.sin(an[j]), math.cos(an[j]); mx, my = -math.sin(an[min(13, j + 1)]), math.cos(an[min(13, j + 1)]); a0, a1 = (px[j], py[j]), (px[j + 1], py[j + 1]); c.poly([a0, (a0[0] + nx * w[j] / 2, a0[1] + ny * w[j] / 2), (a1[0] + mx * w[j + 1] / 2, a1[1] + my * w[j + 1] / 2), a1], mulc(q, kk * 1.08)); c.poly([a0, (a0[0] - nx * w[j] / 2, a0[1] - ny * w[j] / 2), (a1[0] - mx * w[j + 1] / 2, a1[1] - my * w[j + 1] / 2), a1], mulc(q, kk * .92))
        c.done()
    blades('blade', 90, .55, 1.02, 1.0, 5.0, .24, .46, .60, .16); blades('tuft', 120, .45, 1.0, 1.15, 4.2, .25, .55, .56, .10); blades('reed', 60, .5, 1.0, .8, 4.6, .21, .45, .58, .3)
    # 억새꽃
    c = Cv('plume'); c.line([(48, 319), (48, 30)], (186, 168, 126), 2.0)
    for k in range(2):   # 뒤쪽 어두운 털, 앞쪽 밝은 털
        for i in range(420):
            y = 14 + 214 * (i / 420); w = 40 * math.sin(math.pi * min(1, (y - 2) / 232)) ** .62; sd = rs.choice((-1, 1)); a = -math.pi / 2 + sd * (.22 + .62 * rs.rand()); L = (24 + 30 * rs.rand()) * (.75 + .25 * k)
            c.leaf(48 + sd * rs.rand() * w * .30, y + 30, a, L, 1.7, col(.105, (.24 if k == 0 else .11) + .08 * rs.rand(), .74 if k == 0 else .95, .02, .05, .10), bend=sd * (.35 + .9 * rs.rand()), tipw=.25)
    c.done()
    # 야자 잎
    c = Cv('frond'); H = 80
    for i in range(62):
        t = i / 61; x = 14 + 470 * t; L = 76 * min(1, (t + .10) * 3.2) * (1 - .52 * t ** 2.2); an = .98 - .52 * t
        for sd in (-1, 1): c.leaf(x, H, sd * (an + (rs.rand() - .5) * .12), L * (.92 + .16 * rs.rand()), 8.6, mulc(col(.255, .55, .52, .03, .1, .1), .85 + .25 * t), bend=-sd * .22, tipw=.5, shape=.62, vein=1.25)
    c.line([(0, H), (500, H)], (168, 160, 92), 3.4); c.done()
    # 라벤더, 늘어지는 덩굴, 고사리, 장미, 데이지, 담쟁이
    c = Cv('lav')
    for i in range(80): c.leaf(64 + (rs.rand() - .5) * 34, 254, -math.pi / 2 + (rs.rand() - .5) * 1.5, 50 + 46 * rs.rand(), 3.6, col(.27, .25, .55, .03, .1, .1), tipw=.5)
    for i in range(15):
        a = -math.pi / 2 + (i - 7) * .075; L = 170 + 50 * rs.rand(); x0 = 64 + (i - 7) * 2; x1, y1 = x0 + math.cos(a) * L, 254 + math.sin(a) * L; c.line([(x0, 254), (x1, y1)], (120, 138, 96), 1.5)
        for j in range(26): f = j / 26 * .30; [c.dot(x1 - math.cos(a) * L * f + sd * (1.5 + 3.6 * math.sin(math.pi * min(1, j / 24 + .08))), y1 - math.sin(a) * L * f, 2.6, col(.745, .50, .74, .03, .15, .2)) for sd in (-1, 0, 1)]
    c.done(); c = Cv('trail')
    def heart(c, x, y, a, L, k, vr=.0):
        t = np.linspace(0, 2 * math.pi, 26); r = L * (.52 + .30 * np.cos(t) - .12 * np.cos(2 * t) + .10 * np.cos(3 * t)) * (1 - .30 * np.exp(-((np.abs(t - math.pi)) / .35) ** 2)); p = [(x + math.cos(a) * L * .34 + r[i] * math.cos(a + t[i]), y + math.sin(a) * L * .34 + r[i] * math.sin(a + t[i]) * 1) for i in range(26)]; h = 13; c.poly(p[:h + 1], mulc(k, 1.08)); c.poly(p[h:] + p[:1], mulc(k, .90)); c.line([(x, y), (x + math.cos(a) * L * .95, y + math.sin(a) * L * .95)], mulc(k, 1.28), .9)
        if vr: [c.line([(x + math.cos(a) * L * u, y + math.sin(a) * L * u), (x + math.cos(a + s * .5) * L * (u + .25), y + math.sin(a + s * .5) * L * (u + .25))], (206, 214, 150), 1.6) for u in (.25, .45) for s in (-1, 1)]
    for st in range(3):
        x = 40 + st * 24; y = 0; a = math.pi / 2; p = [(x, y)]
        for i in range(15): a += (rs.rand() - .5) * .3 - (a - math.pi / 2) * .3; x += math.cos(a) * 20; y += math.sin(a) * 20; p.append((x, y))
        c.line(p, (120, 140, 80), 1.6); [heart(c, *p[i], math.pi / 2 + (1 if i % 2 else -1) * (.7 + .5 * rs.rand()), 27 - i * .6 + 5 * rs.rand(), col(.27, .60, .56, .03, .1, .14), vr=rs.rand() < .5) for i in range(16)]
    c.done(); c = Cv('fern')
    for br in range(9):
        a = -math.pi / 2 + (br - 4) * .33; x, y = 96, 190; L = 150 + 22 * math.cos((br - 4) * .5); n = 30
        for i in range(n): a += (br - 4) * .006; x += math.cos(a) * L / n; y += math.sin(a) * L / n; w = 26 * math.sin(math.pi * min(1, (i + 3) / (n + 3))) ** .8; [c.leaf(x, y, a + s * 1.15, w, 5, mulc(col(.27, .62, .55, .03, .1, .1), .7 + .4 * i / n), tipw=.6) for s in (-1, 1)]
    c.done(); c = Cv('rose')
    for i in range(90): c.leaf(12 + rs.rand() * 232, 20 + rs.rand() * 120, rs.rand() * 6.28, 24 + 8 * rs.rand(), 14, mulc(col(.29, .55, .46, .03, .1, .1), .5 + .6 * i / 90), veins=2)
    for i in range(15):
        x, y, r = 24 + rs.rand() * 208, 22 + rs.rand() * 104, 12 + 5 * rs.rand()
        for q in (1, .74, .48, .24): c.dot(x + (rs.rand() - .5) * 2, y + (rs.rand() - .5) * 2, r * q, mulc((255, 252, 248), .72 + .30 * (1 - q) + .1 * (q == .74)))
    c.done(); c = Cv('daisy')
    for i in range(100): c.leaf(128 + (rs.rand() - .5) * 220, 151, -math.pi / 2 + (rs.rand() - .5) * .9, 50 + 60 * rs.rand(), 4, col(.26, .5, .5, .03, .1, .12), tipw=.5)
    for i in range(22):
        x, y = 16 + rs.rand() * 224, 16 + rs.rand() * 84; c.line([(x, y), (x + (rs.rand() - .5) * 20, 151)], (104, 136, 70), 1.3); r = 11 + 3 * rs.rand(); [c.leaf(x, y, j * .4488 + i, r, 5.2, mulc((255, 255, 252), .86 + .14 * (j % 2)), tipw=.6, vein=.95) for j in range(14)]; c.dot(x, y, r * .30, (238, 184, 52))
    c.done(); c = Cv('ivy')
    for i in range(150): x, y = 12 + rs.rand() * 264, 10 + rs.rand() * 172; heart(c, x, y, math.pi / 2 + (rs.rand() - .5) * 1.6, 23 + 9 * rs.rand(), mulc(col(.30, .58, .46, .04, .12, .12), .5 + .6 * i / 150))
    c.done()
    # 껍질과 흰 칸
    x, y, w, h = CELL['bark']; q = np.random.RandomState(3); s = np.zeros((h * 2, w * 2))
    for f, k in ((4, 1), (9, .8), (22, .6), (50, .35)): g = q.rand(max(2, f // 2) + 1, f + 1).astype('f4'); g[:, -1] = g[:, 0]; s += k * np.asarray(Image.fromarray(g).resize((w * 2, h * 2), Image.BICUBIC))
    s = (s - s.min()) / (s.max() - s.min()); s = np.abs(s * 2 - 1) ** .7; b = np.stack([(.40 + .60 * s) * v for v in (.92, .84, .74)], -1); full.paste(Image.fromarray(np.clip(b * 255, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS).convert('RGBA'), (x, y)); x, y, w, h = CELL['white']; full.paste((255, 255, 255, 255), (x, y, x + w, y + h))
    # 투명한 곳에 가까운 잎 색을 번지게 채운다
    a = np.asarray(full, float) / 255; al = a[..., 3:]; pm = a[..., :3] * al; out = a[..., :3].copy(); done = al[..., 0] > .02
    for r in (1.5, 3, 6, 12, 24, 48, 90):
        fy, fx = np.fft.fftfreq(1024)[:, None], np.fft.rfftfreq(1024)[None]; gk = np.exp(-2 * (math.pi * r) ** 2 * (fx * fx + fy * fy)); f = lambda z: np.stack([np.fft.irfft2(np.fft.rfft2(z[..., i]) * gk, (1024, 1024)) for i in range(z.shape[-1])], -1); w, c = f(al), f(pm); k = (~done) & (w[..., 0] > 2e-3); out[k] = (c / np.maximum(w, 1e-6))[k]; done |= k
    im = Image.fromarray(np.clip(np.concatenate([out, al], -1) * 255 + .5, 0, 255).astype(np.uint8), 'RGBA'); im.save(PV + '/leaf.png'); subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', '82', '-alpha_q', '86', '-exact', PV + '/leaf.png', '-o', A + '/leaf.webp'], check=True); print('잎 그림판', os.path.getsize(A + '/leaf.webp') // 1024, 'KB'); bg = Image.new('RGBA', im.size, (96, 120, 150, 255)); bg.alpha_composite(im); bg.convert('RGB').save(PV + '/leafv.png')
