# 먼 나무 그림(한 장에 넷: 삼나무, 해송, 넓은잎나무, 귤나무): python far.py <assets> <미리보기 폴더>
# 잎 그림판의 잎 뭉치를 나무 모양으로 여러 겹 찍고, 위와 왼쪽을 밝게, 안쪽과 아래를 어둡게 칠한다
import sys, math, subprocess, os
import numpy as np
from PIL import Image
import leaf
A, PV = sys.argv[1:3]; AT = Image.open(A + '/leaf.webp').convert('RGBA'); N = 256; S = 2
def cell(n): x, y, w, h = leaf.CELL[n]; return AT.crop((x, y, x + w, y + h))
def tree(k, seed):
    rs = np.random.RandomState(seed); W = N * S; im = np.zeros((W, W, 4)); T = {}
    def stamp(c, x, y, s, rot, tint, sh):   # 앞의 것이 뒤를 덮는다
        s = max(6, int(s * W)); q = T.setdefault((c, s, int(rot // 12)), None)
        if q is None: q = T[(c, s, int(rot // 12))] = np.asarray(cell(c).resize((s, s), Image.LANCZOS).rotate(int(rot // 12) * 12, Image.BICUBIC, expand=True), float) / 255
        h, w, _ = q.shape; x0, y0 = int(x * W - w / 2), int((1 - y) * W - h / 2); a, b, c_, d = max(0, x0), max(0, y0), min(W, x0 + w), min(W, y0 + h)
        if c_ <= a or d <= b: return
        p = q[b - y0:d - y0, a - x0:c_ - x0]; al = np.clip(p[..., 3:] * 1.25, 0, 1); col = np.clip(p[..., :3] ** 2.2 * np.array(tint) * sh, 0, 1); im[b:d, a:c_, :3] = im[b:d, a:c_, :3] * (1 - al) + col * al; im[b:d, a:c_, 3:] = 1 - (1 - im[b:d, a:c_, 3:]) * (1 - al)
    def trunk(pts, r0, r1, col):
        yy, xx = np.mgrid[0:W, 0:W]; px, py = (xx + .5) / W, 1 - (yy + .5) / W
        for (x0, y0), (x1, y1), t0, t1 in zip(pts[:-1], pts[1:], np.linspace(0, 1, len(pts))[:-1], np.linspace(0, 1, len(pts))[1:]):
            dx, dy = x1 - x0, y1 - y0; t = np.clip(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy), 0, 1); d = np.hypot(px - x0 - dx * t, py - y0 - dy * t); r = r0 + (r1 - r0) * (t0 + (t1 - t0) * t); m = d < r; sh = .55 + .6 * np.clip((r - (px - x0 - dx * t)) / (2 * r), 0, 1); im[m, :3] = (np.array(col)[None] * sh[m][:, None]); im[m, 3] = 1
    if k == 0:   # 삼나무: 좁고 긴 원뿔
        trunk([(.5, 0), (.5, .3)], .018, .014, (.10, .06, .04)); D = []
        for i in range(520): y = .07 + .90 * rs.rand() ** .9; R = .20 * (1 - y) ** .72 * (1 + .12 * math.sin(y * 44)) + .006; a = rs.rand() * math.pi; x = math.cos(a); z = math.sin(a); D.append((z, x, y, R))
        for z, x, y, R in sorted(D): stamp('pine', .5 + x * R, y - .02 * abs(x), .085 + .05 * (1 - y), rs.rand() * 360, (.50, .62, .42), (.34 + .62 * z) * (.82 - .34 * x) * (.72 + .38 * y))
    if k == 1:   # 해송
        t = np.linspace(0, 1, 9); P = [(.47 + .10 * u ** 1.4 + .025 * math.sin(u * 6), .80 * u) for u in t]; trunk(P, .022, .009, (.15, .095, .065)); pad = [(.30, .47, .14, .055), (.70, .52, .15, .055), (.38, .62, .15, .06), (.71, .69, .13, .055), (.45, .76, .15, .06), (.62, .84, .13, .055), (.53, .92, .11, .05)]
        for cx, cy, _, _ in pad[:5]: trunk([P[max(1, int((cy - .10) / .80 * 8))], (cx, cy - .02)], .008, .004, (.13, .085, .06))
        for cx, cy, rx, ry in pad:
            D = []
            for i in range(95): a, b = rs.rand() * 2 * math.pi, rs.rand() ** .5; z = rs.rand(); D.append((z, cx + math.cos(a) * b * rx, cy + math.sin(a) * b * ry * (1 if math.sin(a) > 0 else .55), math.cos(a) * b, math.sin(a) * b))
            for z, x, y, u, v in sorted(D): stamp('pine', x, y, .085, rs.rand() * 360, (.62, .72, .46), (.42 + .45 * z) * (.92 - .22 * u) * (.86 + .42 * v))
    if k == 2:   # 넓은잎나무 (녹나무)
        trunk([(.5, 0), (.49, .16), (.5, .36)], .026, .016, (.12, .085, .06)); trunk([(.49, .18), (.34, .42)], .014, .007, (.11, .08, .055)); trunk([(.5, .2), (.67, .44)], .014, .007, (.11, .08, .055)); B = [(.5, .60, .27), (.30, .50, .17), (.71, .52, .17), (.38, .74, .17), (.64, .75, .17), (.5, .85, .12), (.2, .42, .10), (.81, .42, .10)]; D = []
        for bi, (cx, cy, r) in enumerate(B):
            for i in range(int(150 * r / .17)): v = rs.normal(size=3); v /= np.linalg.norm(v); v[2] = abs(v[2]); D.append((v[2] * r + (.05 if bi else 0), cx + v[0] * r, cy + v[1] * r * .82, v))
        for z, x, y, v in sorted(D, key=lambda q: q[0]): stamp('shrub', x, y, .10, rs.rand() * 360, (.78, .84, .60), max(.16, .40 + .34 * v[1] - .16 * v[0] + .34 * v[2]) * (.80 + .3 * y))
    if k == 3:   # 귤나무: 낮고 둥글며 열매가 달렸다
        trunk([(.5, 0), (.5, .2)], .03, .02, (.12, .085, .06)); D = []
        for i in range(420): v = rs.normal(size=3); v /= np.linalg.norm(v); v[2] = abs(v[2]); D.append((v[2], .5 + v[0] * .36, .50 + v[1] * .36, v))
        for z, x, y, v in sorted(D, key=lambda q: q[0]): stamp('camel' if 0 else 'shrub', x, y, .15, rs.rand() * 360, (.52, .74, .40), max(.16, .42 + .36 * v[1] - .16 * v[0] + .32 * v[2]))
        yy, xx = np.mgrid[0:W, 0:W]
        for i in range(74):
            v = rs.normal(size=3); v /= np.linalg.norm(v); x, y, r = .5 + v[0] * .34, .48 + v[1] * .33, .0165; px, py = ((xx + .5) / W - x) / r, (1 - (yy + .5) / W - y) / r; m = px * px + py * py < 1; sh = np.clip(.75 + .3 * py - .2 * px, .35, 1.2); im[m, :3] = np.array([.92, .27, .02])[None] * sh[m][:, None] * (.75 + .3 * v[1]); im[m, 3] = 1
    p = im[..., :3] * im[..., 3:]; f = lambda q: q.reshape(N, S, N, S, -1).mean((1, 3)); a = f(im[..., 3:]); c = f(p) / np.maximum(a, 1e-5); return c, a
def fill(c, a):   # 투명한 곳에 가까운 잎 색을 채워 가장자리가 어두워지지 않게
    w = a.copy(); s = c * w
    for r in (1, 2, 4, 8, 16, 32):
        for ax in (0, 1): s = s + np.roll(s, r, ax) * .5 + np.roll(s, -r, ax) * .5; w = w + np.roll(w, r, ax) * .5 + np.roll(w, -r, ax) * .5
    return np.where(a > .4, c, s / np.maximum(w, 1e-6))
o = np.zeros((N * 2, N * 2, 4))
for k in range(4): c, a = tree(k, 3 + k); y, x = k // 2 * N, k % 2 * N; o[y:y + N, x:x + N, :3] = np.clip(fill(c, a), 0, 1) ** (1 / 2.2); a[[0, -1]] = 0; a[:, [0, -1]] = 0; o[y:y + N, x:x + N, 3:] = np.clip(a * 1.15, 0, 1); print(k, '알파 평균', a.mean().round(3), '색', (c * a).sum((0, 1)) / a.sum())
im = Image.fromarray((o * 255 + .5).astype(np.uint8), 'RGBA'); im.save(A + '/far.webp', quality=82, alpha_quality=85, method=6, exact=True); print(os.path.getsize(A + '/far.webp') // 1024, 'KB'); bg = Image.new('RGBA', im.size, (150, 185, 215, 255)); bg.alpha_composite(im); bg.convert('RGB').resize((1024, 1024)).save(PV + '/far_tree.png')
