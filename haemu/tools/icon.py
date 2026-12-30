# 앱 아이콘: 검은 옻칠 바탕에 자개를 놓은 그림. python3 icon.py <나올 폴더>
# 달·등대·안개를 조각으로 나누고, 조각마다 결의 방향과 빛깔을 달리해 진짜 조개껍데기처럼 물들인다. 길이는 1024칸 기준
import sys, os, numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, map_coordinates, label
N, Q = 1024, int(os.environ.get('Q', 2)); M = N * Q; rng = np.random.default_rng(852); OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
yy, xx = np.mgrid[0:M, 0:M].astype(np.float32) / Q
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(s, seed, o=3):
    r = np.random.default_rng(seed); v = 0; k = 1
    for i in range(o):
        n = int(N / s * 2 ** i) + 4; g = r.random((n, n)).astype(np.float32); v = v + k * map_coordinates(g, [yy / s * 2 ** i, xx / s * 2 ** i], order=3 if i < 2 else 1, mode='wrap'); k *= .5
    return v / (2 - .5 ** (o - 1)) - .5
def shape(f): im = Image.new('L', (M, M), 0); f(ImageDraw.Draw(im)); return np.asarray(im) > 127
P = lambda L: [(x * Q, y * Q) for x, y in L]
def bez(*p, n=40):
    t = np.linspace(0, 1, n)[:, None]; p = [np.array(q, float) for q in p]
    while len(p) > 1: p = [a * (1 - t) + b * t for a, b in zip(p[:-1], p[1:])]
    return [tuple(q) for q in p[0]]
disc = lambda x, y, r: (xx - x) ** 2 + (yy - y) ** 2 < r * r
grow = lambda m, r: edt(~m) < r * Q

# ---- 달과 등대 ----
CX = 512; moon = disc(CX, 432, 318)
mir = lambda L: L + [(2 * CX - x, y) for x, y in L[::-1]]
roof = shape(lambda d: d.polygon(P(mir([(CX, 200)] + bez((CX - 10, 214), (CX - 30, 268), (CX - 96, 296), (CX - 178, 276)) + bez((CX - 160, 322), (CX - 90, 330), (CX, 326)))), fill=255))
fin = shape(lambda d: (d.ellipse([(CX - 13) * Q, 166 * Q, (CX + 13) * Q, 192 * Q], fill=255), d.rectangle([(CX - 5) * Q, 186 * Q, (CX + 5) * Q, 214 * Q], fill=255)))
room = shape(lambda d: d.rectangle([(CX - 66) * Q, 316 * Q, (CX + 66) * Q, 420 * Q], fill=255))
rail = shape(lambda d: d.rounded_rectangle([(CX - 104) * Q, 416 * Q, (CX + 104) * Q, 448 * Q], 8 * Q, fill=255))
tw = lambda y: 72 + (y - 448) * .125 # 탑의 너비 반
tower = shape(lambda d: d.polygon(P([(CX - tw(440), 440), (CX + tw(440), 440), (CX + tw(900), 900), (CX - tw(900), 900)]), fill=255))
house = roof | fin | room | rail | tower
lamp = shape(lambda d: [d.rectangle([(CX + a) * Q, 336 * Q, (CX + b) * Q, 404 * Q], fill=255) for a, b in ((-48, -6), (6, 48))])
bands = np.zeros_like(moon)
for y0, y1 in ((470, 536), (606, 676)): bands |= shape(lambda d: d.polygon(P([(CX - tw(y0) + 15, y0), (CX + tw(y0) - 15, y0), (CX + tw(y1) - 15, y1), (CX - tw(y1) + 15, y1)]), fill=255))
ribs = shape(lambda d: [d.ellipse([(u - k) * Q, (v - k) * Q, (u + k) * Q, (v + k) * Q], fill=255) for s in (-1, 1) for a, y in ((30, 312), (84, 311), (138, 298)) for i, (u, v) in enumerate(bez((CX + s * a * .13, 236), (CX + s * a * .36, 278), (CX + s * a, y), n=260)) for k in [1.6 + 2.9 * i / 259]]) & ~grow(~roof, 6)

# ---- 안개: 머리가 말린 구름과 길게 흐르는 꼬리 ----
def cloud(heads, tails, gap=9):
    m = np.zeros((M, M), bool); cut = np.zeros((M, M), bool); H = np.zeros((M, M), bool); low = min(q[2] for q in tails)
    for x0, x1, y, h, b in tails: # 양 끝이 뾰족한 띠
        t = np.clip((xx - x0) / (x1 - x0), 0, 1); w = h * np.maximum(0, np.sin(np.pi * t)) ** .6; m |= (np.abs(yy - y - b * np.sin(t * np.pi * 2)) < w) & (xx > x0) & (xx < x1)
    for x, y, r, s, a0 in heads: # 뒤의 머리부터. 앞 머리는 뒤 머리를 가른다
        D = disc(x, y, r); cut &= ~disc(x, y, r + gap); cut |= disc(x, y, r + gap) & ~D & H & (yy < low - 6); H |= D
        im = Image.new('L', (M, M), 0); d = ImageDraw.Draw(im)
        for a in np.linspace(0, 1, 500): # 밑에서 들어와 한 바퀴 말리고 방울로 맺는 골
            th = a0 + s * a * 2 * np.pi * .98; q = r * (.70 - .36 * a ** 1.1); k = r * (.046 * (.15 + .85 * min(1, a * 3)) + .085 * ss(.90, 1, a)); u, v = x + np.cos(th) * q, y + np.sin(th) * q; d.ellipse([(u - k) * Q, (v - k) * Q, (u + k) * Q, (v + k) * Q], fill=255)
        cut |= np.asarray(im) > 127
    I, n = label((m | H) & ~cut); a = np.bincount(I.ravel()); a[0] = 0; return (a > 400 * Q * Q)[I], cut # 부스러기는 버린다
L0, R0 = 2.2, np.pi - 2.2
back = cloud([(214, 664, 46, 1, L0), (402, 656, 58, 1, L0), (300, 626, 84, 1, L0), (842, 668, 42, -1, R0), (672, 660, 50, -1, R0), (758, 640, 72, -1, R0)], [(62, 500, 700, 28, 4), (580, 962, 704, 26, -4)])
front = cloud([(268, 810, 56, 1, L0), (742, 814, 50, -1, R0), (646, 790, 74, -1, R0), (520, 822, 62, 1, L0), (388, 772, 98, 1, L0)], [(140, 760, 850, 32, 5), (430, 890, 852, 26, -5), (300, 730, 908, 13, 3)])

# ---- 조각 나누기 ----
def tiles(size, seed, sq=1.0, jit=.42):
    r = np.random.default_rng(seed); n = int(N / size) + 4; g = np.stack(np.meshgrid(np.arange(n) - 1.5, np.arange(n) - 1.5), -1).reshape(-1, 2).astype(float); g[:, 0] += (np.arange(len(g)) // n % 2) * .5; g += r.uniform(-jit, jit, g.shape); g *= size; g[:, 1] *= sq
    wx = xx + noise(90, seed + 1) * size * .30; wy = yy + noise(90, seed + 2) * size * .30
    D, I = cKDTree(g).query(np.stack([wx.ravel(), wy.ravel()], 1), k=2, workers=4); p = g[I]; e = ((D[:, 1] ** 2 - D[:, 0] ** 2) / (2 * np.linalg.norm(p[:, 0] - p[:, 1], axis=1))).reshape(M, M); return I[:, 0].reshape(M, M), e.astype(np.float32), r
STOP = np.array([[.80, .90, .88], [.42, .82, .72], [.10, .56, .58], [.16, .42, .72], [.42, .36, .74], [.86, .42, .66], [.95, .74, .66], [.80, .90, .88]]) ** 2.2
def nacre(size, seed, crack, sat=1.0, sq=1.0, light=1.0):
    I, e, r = tiles(size, seed, sq); n = I.max() + 1; a = r.uniform(0, np.pi, n)[I]; f0 = r.random(n)[I]; tilt = r.normal(0, 1, n)[I]; pale = r.random(n)[I]
    w = noise(150, seed + 5, 4); w2 = noise(46, seed + 6, 3); u = (np.cos(a) * xx + np.sin(a) * yy) / size; v = (-np.sin(a) * xx + np.cos(a) * yy) / size
    ph = f0 * .62 + u * .30 + w * 1.3 + w2 * .55 + (xx * .45 + yy * .7) / N * .9 # 큰 흐름은 이어지고 조각마다 어긋난다
    k = (ph % 1) * 7; i = k.astype(int) % 7; t = (k - np.floor(k))[..., None]; t = t * t * (3 - 2 * t); c = STOP[i] * (1 - t) + STOP[i + 1] * t
    c = c * (1 - (.10 + .34 * ss(.62, 1, pale))[..., None]) + STOP[0] * (.10 + .34 * ss(.62, 1, pale))[..., None] # 더러는 은빛이 짙다
    g = v * 2.1 + w * 5 + w2 * 1.8; line = np.abs((g * 3.2) % 1 - .5) * 2; fine = np.sin(g * 58 + w2 * 9) # 전복의 나이테: 굵은 결과 가는 결
    c = c * sat + STOP[0] * 1.08 * (1 - sat)
    lum = 1.0 + .20 * (ss(.0, .55, line) - .72) + .055 * fine + .20 * np.clip(tilt, -1.5, 1.5) + .34 * w2 + .16 * noise(13, seed + 7, 2)
    lum = lum * (1.10 - .26 * ss(.1, 1.0, (xx * .35 + yy) / N)); glint = np.exp(-((u * .8 + w * 2.6 + f0 * 3) % 1.9 - .95) ** 2 / .010) * (.10 + .30 * ss(.55, 1, pale)) # 비스듬히 스치는 빛
    c = c * np.clip(lum * light, .25, 2)[..., None] + (glint * (.7 + .3 * fine))[..., None] * np.array([.95, 1, .98]); return c, ss(crack * .5, crack * .5 + .9, e)

# ---- 옻칠 ----
v = np.hypot(xx - 330, (yy - 210) * 1.25) / N; img = np.zeros((M, M, 3), np.float32) + np.array([.0012, .0011, .0015]); img += np.exp(-(v / .46) ** 2)[..., None] * np.array([.0052, .0048, .0064]); img += np.exp(-((yy - 1010 + (xx - 512) ** 2 / 2600) / 60) ** 2)[..., None] * np.array([.0026, .0023, .0030])
ALL = np.zeros((M, M), np.float32)
def lay(m, tex, gap=0):
    global img, ALL
    if gap: g = grow(m, gap); s = ss(gap * Q, gap * Q - 3, edt(~m)); img = img * (1 - s[..., None]) + LAC * s[..., None]; ALL = ALL * (1 - s)
    c, k = tex; di = edt(m) / Q; gx = np.gradient(blur(m.astype(np.float32), 2.2 * Q)); rim = np.clip(-(gx[0] + gx[1] * .7) * Q * -9, -1, 1) # 위 왼쪽 모서리는 밝고 아래 오른쪽은 어둡다
    a = (ss(0, 1.1, di) * k)[..., None]; ALL = np.maximum(ALL, a[..., 0]); img = img * (1 - a) + np.clip(c * (1 + rim[..., None] * .45 * (1 - ss(1, 6, di))[..., None]), 0, 1.25) * a
LAC = img.copy()
lay(moon & ~grow(house, 13), nacre(72, 17, 2.0))
gold = np.zeros((M, M, 3)) + np.array([1.0, .62, .20]); gold *= (1.08 - .5 * np.abs(yy - 372) / 60 + noise(26, 3) * .35)[..., None]
lay(lamp, (gold, np.ones((M, M)))); lay(bands, nacre(50, 23, 1.8, .9)); lay(ribs | (fin & ~grow(~fin, 0.5)), nacre(90, 31, 0, .8, 1, 1.2))
lay(rail & ~grow(~rail, 9), nacre(60, 37, 1.8, .8, 1, 1.1))
lay(back[0] & ~back[1], nacre(66, 41, 1.8, .62, .8, .80), 13); lay(front[0] & ~front[1], nacre(66, 53, 1.8, .52, .8, 1.06), 14)
glow = blur(gold * lamp[..., None], (26 * Q, 26 * Q, 0)); img = img + glow * .10
img = img + blur(np.clip(img - .7, 0, 1), (5 * Q, 5 * Q, 0)) * .10
def out(img):
    img = img * 1.12; img = np.maximum(0, img * (1 + img / 1.7 ** 2) / (1 + img)) * 1.32
    return Image.fromarray((np.clip(img.reshape(N, Q, N, Q, 3).mean((1, 3)), 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
mask = lambda a: Image.fromarray((a.reshape(N, Q, N, Q).mean((1, 3)) * 255 + .5).astype(np.uint8))
full, lac, mono = out(img), out(LAC), mask(ALL); near = mask(1 - ss(12, 34, edt(~(ALL > .5)) / Q)) # 자개 둘레까지만 남긴 그림
def layer(n, k, im, back=None): # 그림을 k배로 줄여 n칸 가운데에
    s = round(n * k); o = (n - s) // 2; b = back.resize((n, n), 3) if back else Image.new('RGBA', (n, n), (0, 0, 0, 0)); im = im.resize((s, s), 3)
    if back: b.paste(im, (o, o), near.resize((s, s), 3))
    else: b.paste(im, (o, o))
    return b
full.save(f'{OUT}/icon-1024.png')
# 기본 아이콘은 연한 하늘빛에 남빛 한 빛깔, 불러오는 화면에서는 그 위로 자개 빛깔(on.webp)이 차오른다
SKY, INK = (214, 227, 255), (30, 48, 84); ink = Image.new('RGBA', (N, N), INK + (0,)); ink.putalpha(mono)
def plain(n, k): s = round(n * k); o = (n - s) // 2; b = Image.new('RGB', (n, n), SKY); m = ink.resize((s, s), 3); b.paste(INK, (o, o), m.split()[3]); return b
plain(1024, .95).save(f'{OUT}/icon-plain-1024.png', optimize=True)
for n in (512, 192): plain(n, .95).save(f'{OUT}/icon-{n}.png', optimize=True)
plain(512, .84).save(f'{OUT}/icon-mask.png', optimize=True) # 어떤 모양으로 잘려도 다 보이는 것
plain(512, .95).save(f'{OUT}/off.webp', quality=88, method=6); layer(512, .95, full, lac).save(f'{OUT}/on.webp', quality=88, method=6)
K = 72 / 108 * .95 # 안드로이드: 108칸 가운데 72칸만 보인다
layer(648, K, ink).save(f'{OUT}/ic_fg.webp', quality=92, method=6)
m = Image.new('RGBA', (N, N), (255, 255, 255, 0)); m.putalpha(mono); layer(432, K, m).save(f'{OUT}/ic_mono.webp', quality=90, method=6) # 폰 색에 맞춘 한 빛깔 아이콘
