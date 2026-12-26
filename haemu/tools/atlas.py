#!/usr/bin/env python3
# 간판·창호·벽화·때 자국 그림판(아틀라스)을 그린다. 결과: 작업 폴더/atlas.png, atlas.json
import sys, json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
OUT, FONTS = sys.argv[1], sys.argv[2]
SS = 2
F = {'han': 'BlackHanSans-Regular.ttf', 'do': 'DoHyeon-Regular.ttf', 'song': 'SongMyung-Regular.ttf', 'dokdo': 'EastSeaDokdo-Regular.ttf', 'jua': 'Jua-Regular.ttf', 'brush': 'NanumBrushScript-Regular.ttf', 'gb': 'GothicA1-Bold.ttf', 'gk': 'GothicA1-Black.ttf'}
_fc = {}
def font(k, s):
    s = int(round(s))
    if (k, s) not in _fc: _fc[(k, s)] = ImageFont.truetype(f'{FONTS}/{F[k]}', s)
    return _fc[(k, s)]
rs = np.random.RandomState(7); random.seed(7)
def noise(w, h, cell, octs=4, seed=None, stretch=(1, 1)):
    r = np.random.RandomState(seed) if seed is not None else rs; out = np.zeros((h, w), np.float32); a = 1; tot = 0; c = cell
    for _ in range(octs):
        gw, gh = max(2, int(w / (c * stretch[0])) + 2), max(2, int(h / (c * stretch[1])) + 2)
        g = Image.fromarray((r.rand(gh, gw) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC); out += np.asarray(g, np.float32) / 255 * a; tot += a; a *= .55; c = max(2, c / 2)
    return out / tot
def hexc(c, a=255): c = c.lstrip('#'); return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)
def new(w, h, c=(0, 0, 0, 0)): return Image.new('RGBA', (w * SS, h * SS), c if isinstance(c, tuple) else hexc(c))
def text(im, s, k, size, xy, fill, anchor='mm', spacing=0, stroke=0, sfill=None, shadow=None):
    d = ImageDraw.Draw(im); f = font(k, size * SS); x, y = xy[0] * SS, xy[1] * SS; fl = hexc(fill) if isinstance(fill, str) else fill
    if spacing:
        ws = [d.textlength(ch, font=f) + spacing * SS for ch in s]; tot = sum(ws) - spacing * SS; cx = x - (tot / 2 if anchor[0] == 'm' else 0)
        for ch, w in zip(s, ws):
            if shadow: d.text((cx + shadow[0] * SS, y + shadow[1] * SS), ch, font=f, fill=hexc(shadow[2]), anchor='l' + anchor[1])
            d.text((cx, y), ch, font=f, fill=fl, anchor='l' + anchor[1], stroke_width=int(stroke * SS), stroke_fill=hexc(sfill) if sfill else None); cx += w
        return
    if shadow: d.text((x + shadow[0] * SS, y + shadow[1] * SS), s, font=f, fill=hexc(shadow[2]), anchor=anchor)
    d.text((x, y), s, font=f, fill=fl, anchor=anchor, stroke_width=int(stroke * SS), stroke_fill=hexc(sfill) if sfill else None)
def fit(s, k, w, h):
    sz = h
    while font(k, sz).getlength(s) > w: sz -= 1
    return sz
def wear(im, amt=.35, rust=None, streak=.25, edge=True):
    a = np.asarray(im, np.float32).copy(); h, w = a.shape[:2]; n = noise(w, h, 60, 5); st = noise(w, h, 26, 4, stretch=(1, 14)); f = noise(w, h, 5, 2)
    m = 1 - amt * np.clip((n - .45) * 2.2, 0, 1) - streak * np.clip((st - .5) * 2.4, 0, 1) * np.linspace(.3, 1, h)[:, None]; m *= .94 + .12 * f; a[..., :3] *= m[..., None]
    if edge:
        yy, xx = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / (10. * SS); k = np.clip(1 - e, 0, 1) * np.clip(noise(w, h, 18, 3) * 1.6 - .3, 0, 1); a[..., :3] = a[..., :3] * (1 - .55 * k[..., None]) + np.array(hexc(rust or '#6b4a34')[:3]) * .55 * k[..., None]
    chip = noise(w, h, 9, 3) * .6 + noise(w, h, 70, 2) * .4; c = np.clip((chip - .72) * 14, 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - c) + np.array(hexc(rust or '#8d8478')[:3]) * c
    a[..., :3] = np.clip(a[..., :3], 0, 255); return Image.fromarray(a.astype(np.uint8), 'RGBA')
def over(im, fn):
    o = Image.new('RGBA', im.size, (0, 0, 0, 0)); fn(ImageDraw.Draw(o)); im.alpha_composite(o)
items = {}
def put(name, im, wear_kw=None):
    if wear_kw is not None: im = wear(im, **wear_kw)
    items[name] = im.resize((im.width // SS, im.height // SS), Image.LANCZOS)
def rrect(d, x0, y0, x1, y1, r, **k): d.rounded_rectangle([x0 * SS, y0 * SS, x1 * SS, y1 * SS], r * SS, **{a: (int(b * SS) if a == 'width' else b) for a, b in k.items()})
def line(d, pts, c, w): d.line([(x * SS, y * SS) for x, y in pts], fill=hexc(c) if isinstance(c, str) else c, width=max(1, int(w * SS)), joint='curve')
def poly(d, pts, c): d.polygon([(x * SS, y * SS) for x, y in pts], fill=hexc(c) if isinstance(c, str) else c)
def ell(d, x, y, rx, ry, c=None, o=None, w=1): d.ellipse([(x - rx) * SS, (y - ry) * SS, (x + rx) * SS, (y + ry) * SS], fill=(hexc(c) if isinstance(c, str) else c) if c else None, outline=hexc(o) if o else None, width=int(w * SS))
def fish(d, x, y, s, c, eye='#ffffff'):
    pts = [(x + s * (math.cos(t) * .62), y + s * math.sin(t) * .27 * (1 - .18 * math.cos(t))) for t in np.linspace(.35, 2 * math.pi - .35, 40)]; pts = [(2 * x - a, b) for a, b in pts]
    poly(d, pts, c); poly(d, [(x + s * .5, y), (x + s * .92, y - s * .28), (x + s * .8, y), (x + s * .92, y + s * .28)], c); ell(d, x - s * .4, y - s * .05, s * .045, s * .045, eye); line(d, [(x - s * .22, y - s * .16), (x - s * .16, y), (x - s * .22, y + s * .16)], eye, max(1, s * .025))
def waves(d, x0, x1, y, amp, wl, c, w, rows=1, dy=0):
    for r in range(rows): line(d, [(x, y + r * dy + amp * math.sin((x - x0) / wl * 2 * math.pi + r * 1.3)) for x in np.linspace(x0, x1, 80)], c, w)

# ---------- 가게 간판 (가로 512 = 2m) ----------
def sign(name, main, sub, bg, fg, k='han', w=512, h=150, acc=None, icon=None, style=0):
    im = new(w, h, bg); d = ImageDraw.Draw(im)
    if style == 0: rrect(d, 7, 7, w - 7, h - 7, 6, outline=hexc(fg), width=3)
    elif style == 1: d.rectangle([0, (h - 26) * SS, w * SS, h * SS], fill=hexc(acc or fg)); d.rectangle([0, 0, w * SS, 9 * SS], fill=hexc(acc or fg))
    elif style == 2:
        over(im, lambda o: [poly(o, [(i, 0), (i + 16, 0), (i + 16 - h, h), (i - h, h)], hexc(acc or fg, 40)) for i in range(0, w + h, 46)])
    elif style == 3: d.rectangle([0, 0, h * SS, h * SS], fill=hexc(acc or fg))
    x0 = 26 if not icon else h + 8; cx = (x0 + w - 24) / 2; aw = w - 24 - x0
    if icon: icon(d, h / 2, h / 2, h * .62)
    sz = fit(main, k, aw * .98, h * (.6 if sub else .74)); text(im, main, k, sz, (cx, h * (.43 if sub else .5)), fg, spacing=2 if len(main) < 5 else 0, shadow=(2.5, 3, '#1d3f4c') if name == 's_minbak' else None)
    if sub: text(im, sub, 'gb', min(19, fit(sub, 'gb', aw, 19)), (cx, h - (13 if style == 1 else 24)), bg if style == 1 else fg)
    put(name, im, dict(amt=.2, streak=.22))
def i_fish(c): return lambda d, x, y, s: fish(d, x, y, s * .62, c)
def i_cup(c):
    def f(d, x, y, s):
        rrect(d, x - s * .3, y - s * .12, x + s * .2, y + s * .3, 6, fill=hexc(c)); ell(d, x + s * .24, y + s * .06, s * .13, s * .12, None, c, 4)
        for k in (-.16, 0, .14): line(d, [(x + s * k + 3 * math.sin(t), y - s * .2 - t * 4) for t in np.linspace(0, 5, 12)], c, 3)
    return f
def i_light(c):
    def f(d, x, y, s):
        poly(d, [(x - s * .16, y + s * .36), (x + s * .16, y + s * .36), (x + s * .09, y - s * .16), (x - s * .09, y - s * .16)], c); d.rectangle([(x - s * .12) * SS, (y - s * .32) * SS, (x + s * .12) * SS, (y - s * .2) * SS], fill=hexc(c)); poly(d, [(x + s * .14, y - s * .26), (x + s * .44, y - s * .38), (x + s * .44, y - s * .12)], hexc(c, 170)); poly(d, [(x - s * .14, y - s * .26), (x - s * .44, y - s * .38), (x - s * .44, y - s * .12)], hexc(c, 170))
    return f
sign('s_hoe', '해무횟집', '활어 · 물회 · 매운탕', '#1d4f63', '#f6ead0', icon=i_fish('#f6ead0'), style=3, acc='#173f50')
sign('s_sang', '등대상회', '쌀 · 얼음 · 낚시용품', '#d9573d', '#fff3dc', style=1, acc='#7d2a1e')
sign('s_dabang', '노을다방', '커피 · 쌍화차', '#5a3427', '#f7c98a', k='jua', icon=i_cup('#f7c98a'), style=0)
sign('s_sikdang', '바다식당', '백반 · 해물칼국수', '#f1e3c2', '#1c5f73', style=1, acc='#1c5f73')
sign('s_geon', '만선건어물', '오징어 · 멸치 · 돌김', '#e0a637', '#40220f', style=2, acc='#40220f')
sign('s_bunsik', '갯마을분식', None, '#f7efe0', '#cf3f36', k='jua', style=0)
sign('s_sajin', '별빛사진관', '증명 · 가족사진', '#23304a', '#f3d98d', k='do', style=0)
sign('s_ibal', '파도이발관', None, '#ecf0ee', '#28618f', k='do', style=1, acc='#c84a42')
sign('s_bang', '소금방앗간', '고추 · 참기름', '#7f3b22', '#ffe9c4', style=1, acc='#ffe9c4')
sign('s_book', '등대서점', '헌책 삽니다', '#2f6b57', '#f5edd4', k='song', icon=i_light('#f5edd4'), style=0)
sign('s_doenjang', '장독대된장', '3년 묵은 장', '#6b3f22', '#f9e2b0', k='song', style=0)
sign('s_guksu', '옛집국수', None, '#f4e6c8', '#6a2a1c', k='brush', style=0)
sign('s_hanyak', '달빛한약방', None, '#2c4a35', '#f2deaa', k='song', style=0)
sign('s_minbak', '솔밭민박', '바다 전망 · 온돌', '#38768a', '#ffffff', k='jua', style=2, acc='#ffffff')
sign('s_ice', '얼음 팝니다', None, '#f3f7f8', '#2b7fb4', k='han', style=1, acc='#2b7fb4')
sign('s_ticket', '매표소', None, '#214e63', '#ffffff', k='do', w=320, h=110, style=0)
sign('s_dock', '해무도 가는 배 타는 곳', None, '#f0e2be', '#1f5164', k='do', w=640, h=120, style=1, acc='#d2553c')
# 큰 간판
def big():
    w, h = 1024, 176; im = new(w, h, '#1b4a5a'); d = ImageDraw.Draw(im); d.rectangle([0, 0, w * SS, 14 * SS], fill=hexc('#e6b04a')); d.rectangle([0, (h - 14) * SS, w * SS, h * SS], fill=hexc('#e6b04a'))
    waves(d, 0, 1024, 142, 5, 64, '#2f6d7f', 4, 1); fish(d, 100, 88, 78, '#f4e6c5', '#1b4a5a'); d2 = fish(d, 930, 88, 78, '#f4e6c5', '#1b4a5a'); text(im, '등대항 위판장', 'han', 104, (512, 82), '#f7ecd2', spacing=6, shadow=(4, 5, '#0d2c37')); put('b_market', im, dict(amt=.3, streak=.4))
big()
def ware(name, s, sub, c):
    im = new(768, 256); text(im, s, 'han', 150, (384, 110), hexc(c, 225), spacing=8); text(im, sub, 'gk', 34, (384, 214), hexc(c, 215), spacing=6); a = np.asarray(im, np.float32).copy(); hh, ww = a.shape[:2]; n = noise(ww, hh, 14, 4) * .55 + noise(ww, hh, 90, 3) * .45; a[..., 3] *= np.clip((.66 - n) * 7, 0, 1) * .93; put(name, Image.fromarray(a.astype(np.uint8), 'RGBA'))
ware('w_3', '제3창고', '등대항 수산물 보관소', '#f2ead8'); ware('w_haemu', '해무수산', '만선을 기원합니다', '#e9e2d0')
# 방향판
def direc(name, l, t, c, left):
    w, h = 384, 112; im = new(w, h, '#e9dcbd'); d = ImageDraw.Draw(im); rrect(d, 5, 5, w - 5, h - 5, 5, outline=hexc('#3b2a1c'), width=4); bx = 14 if left else w - 98; d.rectangle([bx * SS, 14 * SS, (bx + 84) * SS, (h - 14) * SS], fill=hexc(c)); text(im, l, 'gk', 66, (bx + 42, h / 2 + 2), '#fff6e0'); ax = 340 if False else (w - 40 if not left else w - 40)
    text(im, t, 'do', 50, (bx + 84 + 100 if left else 118, h / 2), '#33241a'); xx, s = ((w - 44, 1) if left else (246, 1)); 
    xa = 330 if left else 246; sg = -1 if left else 1; line(d, [(xa - 24 * sg * 1, h / 2), (xa + 18 * sg, h / 2)], '#33241a', 7); poly(d, [(xa + 34 * sg, h / 2), (xa + 8 * sg, h / 2 - 18), (xa + 8 * sg, h / 2 + 18)], '#33241a'); put(name, im, dict(amt=.3, streak=.3))
direc('d_a', 'A', '어판장', '#c9543a', True); direc('d_b', 'B', '장독대', '#2f7a86', False); direc('d_a2', 'A', '어판장', '#c9543a', False); direc('d_b2', 'B', '장독대', '#2f7a86', True)
# 바닥 글자
def ground(name, s, c):
    im = new(384, 384); d = ImageDraw.Draw(im); ell(d, 192, 192, 178, 178, None, c, 16); text(im, s, 'gk', 270, (192, 200), hexc(c)); a = np.asarray(im, np.float32).copy(); hh, ww = a.shape[:2]; n = noise(ww, hh, 10, 4) * .6 + noise(ww, hh, 60, 3) * .4; a[..., 3] *= np.clip((.62 - n) * 6, 0, 1) * .85; put(name, Image.fromarray(a.astype(np.uint8), 'RGBA'))
ground('g_a', 'A', '#f2c14e'); ground('g_b', 'B', '#f3ead6')
im = new(512, 40, '#f0be47'); a = np.asarray(im, np.float32).copy(); n = noise(1024, 80, 9, 4) * .6 + noise(1024, 80, 60, 3) * .4; a[..., 3] *= np.clip((.6 - n) * 7, 0, 1) * .8; put('g_line', Image.fromarray(a.astype(np.uint8), 'RGBA'))
im = new(512, 40, '#efe6d2'); a = np.asarray(im, np.float32).copy(); n = noise(1024, 80, 9, 4) * .6 + noise(1024, 80, 60, 3) * .4; a[..., 3] *= np.clip((.6 - n) * 7, 0, 1) * .7; put('g_linew', Image.fromarray(a.astype(np.uint8), 'RGBA'))
im = new(512, 44, '#e8b23a'); d = ImageDraw.Draw(im)
for i in range(-1, 14): poly(d, [(i * 44, 0), (i * 44 + 22, 0), (i * 44 + 22 + 44, 44), (i * 44 + 44, 44)], '#23211f')
put('g_haz', im, dict(amt=.4, streak=.1))

# ---------- 창호와 문 ----------
def paper(w, h, lit):
    base = np.zeros((h * SS, w * SS, 4), np.float32); n = noise(w * SS, h * SS, 40, 4); f = noise(w * SS, h * SS, 6, 2, stretch=(3, 1)); yy, xx = np.mgrid[0:h * SS, 0:w * SS]; g = np.exp(-(((xx / (w * SS) - .5) / .55) ** 2 + ((yy / (h * SS) - .55) / .6) ** 2))
    c0, c1 = (np.array([255, 214, 150]), np.array([222, 150, 82])) if lit else (np.array([214, 204, 186]), np.array([176, 166, 150])); m = np.clip(g * .9 + (n - .5) * .35 + (f - .5) * .12, 0, 1)[..., None]; base[..., :3] = c0 * m + c1 * (1 - m); base[..., 3] = 255; return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGBA')
def bars(im, w, h, kind, col='#4a2f1e', t=4):
    d = ImageDraw.Draw(im); L = lambda a, b, tt=t: (line(d, [(a[0] + 1.5, a[1] + 2), (b[0] + 1.5, b[1] + 2)], '#1a0f08', tt), line(d, [a, b], col, tt), line(d, [(a[0] - 1, a[1] - 1), (b[0] - 1, b[1] - 1)], '#7a5437', max(1, tt * .3)))
    if kind == 'tti':
        for x in np.linspace(14, w - 14, max(3, int(w / 17))): L((x, 0), (x, h))
        for yb in (.12, .5, .88):
            for k in (-1, 0, 1): L((0, h * yb + k * 9), (w, h * yb + k * 9))
    elif kind == 'a':
        s = 34
        for i, x in enumerate(np.arange(s / 2, w, s)): L((x, 0), (x, h))
        for j, y in enumerate(np.arange(s / 2, h, s)): L((0, y), (w, y))
        for x in np.arange(s, w, s * 2):
            for y in np.arange(s, h, s * 2): rrect(d, x - s * .3, y - s * .3, x + s * .3, y + s * .3, 2, outline=hexc(col), width=t * .8)
    elif kind == 'wan':
        nx, ny = max(2, round(w / 56)), max(2, round(h / 56)); sx, sy = w / nx, h / ny
        for i in range(nx + 1): L((i * sx, 0), (i * sx, h))
        for j in range(ny + 1): L((0, j * sy), (w, j * sy))
        for i in range(nx):
            for j in range(ny): x, y = i * sx, j * sy; L((x + sx * .3, y + sy * .3), (x + sx * .7, y + sy * .3)); L((x + sx * .7, y + sy * .3), (x + sx * .7, y + sy * .7)); L((x + sx * .7, y + sy * .7), (x + sx * .3, y + sy * .7)); L((x + sx * .3, y + sy * .7), (x + sx * .3, y + sy * .3)); L((x + sx * .5, y), (x + sx * .5, y + sy * .3)); L((x + sx * .5, y + sy * .7), (x + sx * .5, y + sy)); L((x, y + sy * .5), (x + sx * .3, y + sy * .5)); L((x + sx * .7, y + sy * .5), (x + sx, y + sy * .5))
    elif kind == 'yong':
        cx, cy = w / 2, h / 2
        for k in (.18, .5, .82): L((0, h * k), (w, h * k))
        for k in np.linspace(0, 1, max(3, int(w / 40)))[1:-1]: L((w * k, 0), (w * k, h))
def window(name, w, h, kind, lit, leaves=2):
    im = paper(w, h, lit); bars(im, w, h, kind); d = ImageDraw.Draw(im); fr = 9
    for i in range(leaves): x0, x1 = w * i / leaves, w * (i + 1) / leaves; rrect(d, x0, 0, x1, h, 0, outline=hexc('#3a2416'), width=fr); rrect(d, x0 + fr - 1, fr - 1, x1 - fr + 1, h - fr + 1, 0, outline=hexc('#1c100a'), width=2); rrect(d, x0 + 1, 1, x1 - 1, h - 1, 0, outline=hexc('#6d4a31'), width=2)
    if leaves == 2:
        for s in (-1, 1): ell(d, w / 2 + s * 14, h * .56, 6, 6, None, '#1b1512', 3)
    put(name, im)
window('win_a1', 304, 240, 'a', True); window('win_a0', 304, 240, 'a', False); window('win_t1', 304, 240, 'tti', True); window('win_w1', 304, 240, 'wan', True); window('win_w0', 304, 240, 'wan', False)
def hdoor(name, kind, lit):
    w, h = 400, 520; im = paper(w, h, lit); bars(im, w, 390, kind); d = ImageDraw.Draw(im); d.rectangle([0, 390 * SS, w * SS, h * SS], fill=hexc('#5c3c27'))
    for i in range(2):
        x0, x1 = w * i / 2, w * (i + 1) / 2; rrect(d, x0 + 20, 404, x1 - 20, h - 18, 3, fill=hexc('#6b472e'), outline=hexc('#2a180e'), width=3); rrect(d, x0, 0, x1, h, 0, outline=hexc('#3a2416'), width=12); line(d, [(x0, 392), (x1, 392)], '#3a2416', 12); rrect(d, x0 + 1, 1, x1 - 1, h - 1, 0, outline=hexc('#6d4a31'), width=2); ell(d, w / 2 + (-20 if i == 0 else 20), 300, 9, 9, None, '#15110e', 4)
    put(name, im, dict(amt=.15, streak=.12, edge=False))
hdoor('door_h1', 'tti', True); hdoor('door_h0', 'a', False)
def pdoor(name, col):
    w, h = 400, 520; im = new(w, h, col); d = ImageDraw.Draw(im); n = np.asarray(im, np.float32).copy(); g = noise(w * SS, h * SS, 34, 5, stretch=(.35, 9)); n[..., :3] *= (.62 + .75 * g)[..., None]; im = Image.fromarray(np.clip(n, 0, 255).astype(np.uint8), 'RGBA'); d = ImageDraw.Draw(im)
    for i in range(1, 8): x = w * i / 8; line(d, [(x, 0), (x, h)], '#1d120b', 4 if i != 4 else 7); line(d, [(x + 3, 0), (x + 3, h)], hexc('#c79a6d', 60), 1.5)
    for y in (90, 260, 430):
        d.rectangle([0, (y - 15) * SS, w * SS, (y + 15) * SS], fill=hexc('#3b2516')); line(d, [(0, y - 14), (w, y - 14)], hexc('#a87b52', 120), 2)
        for i in range(8): ell(d, w * (i + .5) / 8, y, 6, 6, '#1b1a1a'); ell(d, w * (i + .5) / 8 - 1.5, y - 2, 2.4, 2.4, '#7d7974')
    for s in (-1, 1): ell(d, w / 2 + s * 30, 268, 20, 20, None, '#161412', 6); ell(d, w / 2 + s * 30, 250, 9, 9, '#2b2825')
    put(name, im, dict(amt=.25, streak=.2, edge=False))
pdoor('door_p', '#7d5536'); pdoor('door_b', '#3f6f76')
def shop(name, tone, items_, frame='#b9bcc0'):
    w, h = 480, 560; im = new(w, h); a = np.zeros((h * SS, w * SS, 4), np.float32); yy, xx = np.mgrid[0:h * SS, 0:w * SS] / float(SS); g = np.exp(-(((xx - w / 2) / 260) ** 2 + ((yy - 120) / 260) ** 2)); a[..., :3] = np.array(hexc(tone)[:3]) * (.28 + .85 * g[..., None]); a[..., 3] = 255; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'); d = ImageDraw.Draw(im); r = random.Random(name)
    for y in (190, 270, 350, 430):
        d.rectangle([24 * SS, y * SS, (w - 24) * SS, (y + 7) * SS], fill=hexc('#4a2c1a'))
        x = 30
        while x < w - 52:
            c = r.choice(items_); ww = r.randint(14, 32); hh = r.randint(26, 58); (rrect(d, x, y - hh, x + ww, y, 4, fill=hexc(c)) if r.random() < .7 else (ell(d, x + ww / 2, y - hh * .4, ww / 2, hh * .4, c))); line(d, [(x + 3, y - hh + 5), (x + 3, y - 4)], hexc('#ffffff', 70), 2); x += ww + r.randint(2, 9)
    im = im.filter(ImageFilter.GaussianBlur(1.3 * SS)); d = ImageDraw.Draw(im); ell(d, w * .3, 60, 15, 15, '#fff6df'); ell(d, w * .72, 66, 15, 15, '#fff6df'); refl = Image.new('RGBA', im.size, (0, 0, 0, 0)); rd = ImageDraw.Draw(refl); poly(rd, [(40, 560), (190, 0), (260, 0), (110, 560)], hexc('#ffd9b0', 34)); poly(rd, [(330, 560), (450, 0), (480, 0), (480, 60), (365, 560)], hexc('#ffd9b0', 26)); im = Image.alpha_composite(im, refl); d = ImageDraw.Draw(im); 
    for i in range(3): x0, x1 = w * i / 3, w * (i + 1) / 3; rrect(d, x0, 0, x1, h, 0, outline=hexc(frame), width=9); rrect(d, x0 + 8, 8, x1 - 8, h - 8, 0, outline=hexc('#34302c'), width=2)
    d.rectangle([0, (h - 74) * SS, w * SS, h * SS], fill=hexc(frame)); line(d, [(0, h - 74), (w, h - 74)], '#4a4744', 3); line(d, [(w * 2 / 3 - 22, 250), (w * 2 / 3 - 22, 340)], '#e9e9e6', 6); put(name, im, dict(amt=.12, streak=.1, edge=False))
shop('shop_1', '#ffbf6e', ['#c94b3a', '#e7b13d', '#3f8f8a', '#f2e3c4', '#7a4b2a', '#d98a4a']); shop('shop_2', '#ffd79a', ['#6d8f9a', '#e9e2d0', '#d16f4b', '#2f5c6a', '#b5b04e', '#f3c9a0'], '#5b7f86')
def shutter(name, c):
    w, h = 480, 560; im = new(w, h, c); a = np.asarray(im, np.float32).copy(); yy = np.arange(h * SS) / SS; m = .78 + .28 * np.sin(yy / 20 * 2 * math.pi) ** 1; m *= np.where((yy % 20) < 2.2, .55, 1); a[..., :3] *= m[:, None, None]; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'); d = ImageDraw.Draw(im); d.rectangle([0, (h - 34) * SS, w * SS, h * SS], fill=hexc('#6d706f')); rrect(d, w / 2 - 30, h - 26, w / 2 + 30, h - 12, 3, fill=hexc('#2d2c2b')); put(name, im, dict(amt=.35, streak=.45, rust='#7a4a2c'))
shutter('shut_1', '#9fb0ad'); shutter('shut_2', '#b8a27c')
def glass(name, lit, fr='#d8d5cc', cur=None):
    w, h = 304, 304; a = np.zeros((h * SS, w * SS, 4), np.float32); yy, xx = np.mgrid[0:h * SS, 0:w * SS] / float(SS); 
    if lit: g = np.exp(-(((xx - 150) / 170) ** 2 + ((yy - 90) / 150) ** 2)); a[..., :3] = np.array([255, 196, 116]) * (.42 + .62 * g[..., None])
    else: t = np.clip(yy / h + (xx - 150) / 900, 0, 1)[..., None]; a[..., :3] = np.array([150, 134, 140]) * (1 - t) + np.array([58, 64, 78]) * t
    a[..., 3] = 255; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'); d = ImageDraw.Draw(im)
    if cur:
        for i in range(9): x = 10 + i * 9; d.rectangle([x * SS, 8 * SS, (x + 7) * SS, (h - 8) * SS], fill=hexc(cur, 200 if i % 2 else 235)); x2 = w - 18 - i * 9; d.rectangle([x2 * SS, 8 * SS, (x2 + 7) * SS, (h - 8) * SS], fill=hexc(cur, 235 if i % 2 else 200))
    over(im, lambda o: (poly(o, [(60, h), (170, 0), (214, 0), (104, h)], hexc('#ffe3c4', 34)), poly(o, [(120, h), (230, 0), (242, 0), (132, h)], hexc('#ffe3c4', 26)))); d = ImageDraw.Draw(im); rrect(d, 0, 0, w, h, 0, outline=hexc(fr), width=11); line(d, [(w / 2, 0), (w / 2, h)], fr, 11); rrect(d, 10, 10, w - 10, h - 10, 0, outline=hexc('#2c2a28'), width=2); line(d, [(0, h * .3), (w, h * .3)], fr, 6) if cur is None else None; put(name, im, dict(amt=.12, streak=.15, edge=False))
glass('glass_1', True, cur='#b9583f'); glass('glass_0', False); glass('glass_1b', True, '#6f8d8c')

# ---------- 벽화 ----------
def whale():
    w, h = 1024, 512; im = new(w, h); d = ImageDraw.Draw(im); 
    for i in range(7): c = ['#2b6f86', '#3a8597', '#53a0a6', '#7cbdb6', '#a9d4c4', '#d5e4cf', '#f3e3c0'][i]; y = 470 - i * 34; poly(d, [(0, 512)] + [(x, y + 15 * math.sin(x / 74 + i * 1.4) + 7 * math.sin(x / 31 + i)) for x in range(0, 1025, 8)] + [(1024, 512)], hexc(c, 235)) if i < 4 else None
    top = [(190 + 600 * t, 262 - 150 * math.sin(math.pi * min(1, t * 1.02)) ** .8 * (1 - .25 * t) + 20 * t) for t in np.linspace(0, 1, 60)]; bot = [(190 + 600 * t, 262 + 118 * math.sin(math.pi * t) ** .75 * (1 - .55 * t) + 20 * t) for t in np.linspace(1, 0, 60)]
    poly(d, top + bot, '#1f4d6b'); bl = [(200 + 420 * t, 285 + 86 * math.sin(math.pi * t) ** .8 * (1 - .4 * t)) for t in np.linspace(0, 1, 40)]; bu = [(200 + 420 * t, 285 + 10 * math.sin(math.pi * t)) for t in np.linspace(1, 0, 40)]; poly(d, bl + bu, '#f1e2c6')
    for k in range(7): line(d, [(212 + 400 * t, 290 + (12 + k * 11) * math.sin(math.pi * t) ** .8 * (1 - .4 * t)) for t in np.linspace(.06, .92, 30)], '#c2a988', 2.4)
    poly(d, [(700, 246), (770, 262), (826, 236), (858, 190), (866, 128), (896, 166), (934, 176), (990, 160), (960, 216), (912, 252), (872, 280), (800, 318), (700, 330)], '#1f4d6b'); poly(d, [(420, 330), (470, 420), (530, 440), (512, 372), (480, 322)], '#173c55'); ell(d, 262, 262, 9, 9, '#f7ecd6'); ell(d, 263, 262, 5, 5, '#10202c'); line(d, [(232, 296), (262, 300), (290, 292)], '#10202c', 3)
    for i in range(5): x = 372 + (i - 2) * 26; line(d, [(372 + (x - 372) * t ** .7, 112 - 80 * math.sin(t * 2.2) * (1 - abs(i - 2) * .12)) for t in np.linspace(0, 1, 24)], '#8fd0d6', 6)
    r = random.Random(4)
    for _ in range(46): x, y = r.randint(20, 1000), r.randint(14, 230); s = r.choice([2, 2.6, 3.4, 5]); (poly(d, [(x, y - s * 2), (x + s * .55, y - s * .55), (x + s * 2, y), (x + s * .55, y + s * .55), (x, y + s * 2), (x - s * .55, y + s * .55), (x - s * 2, y), (x - s * .55, y - s * .55)], '#f2c25a'))
    text(im, '바다로 간 고래', 'dokdo', 62, (800, 408), '#fbeed3'); a = np.asarray(im, np.float32).copy(); hh, ww = a.shape[:2]; n = noise(ww, hh, 12, 4) * .5 + noise(ww, hh, 110, 4) * .5; a[..., 3] *= np.clip((.7 - n) * 7, 0, 1) * .95; b = noise(ww, hh, 8, 3, stretch=(5, 1)); a[..., :3] *= (.86 + .28 * b)[..., None]; put('m_whale', Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'))
whale()
def flower():
    w, h = 512, 384; im = new(w, h); d = ImageDraw.Draw(im); r = random.Random(11)
    for i in range(11): x = 30 + i * 45 + r.randint(-8, 8); H = r.randint(120, 290); line(d, [(x + 12 * math.sin(t * 2 + i), h - t * H) for t in np.linspace(0, 1, 16)], '#4e7f4b', 5); X, Y = x + 12 * math.sin(2 + i), h - H; c = r.choice(['#d8503f', '#ef9a3c', '#f4d35e', '#e88aa0', '#f3efe2']); [ell(d, X + 20 * math.cos(a), Y + 20 * math.sin(a), 15, 15, c) for a in np.linspace(0, 2 * math.pi, 7)[:-1]]; ell(d, X, Y, 11, 11, '#6b3f1d'); [poly(d, [(x + 6, h - H * k), (x + 6 + 30 * s, h - H * k - 24), (x + 6 + 12 * s, h - H * k - 2)], '#5f9654') for k, s in ((.3, 1), (.52, -1))]
    a = np.asarray(im, np.float32).copy(); n = noise(w * SS, h * SS, 12, 4) * .5 + noise(w * SS, h * SS, 90, 4) * .5; a[..., 3] *= np.clip((.7 - n) * 7, 0, 1) * .93; put('m_flower', Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA'))
flower()

# ---------- 병풍: 해와 달 아래 다섯 봉우리와 바다 ----------
def screen():
    w, h = 1240, 540; im = new(w, h, '#2b6f7f'); d = ImageDraw.Draw(im); r = random.Random(21)
    for y in range(0, h, 3): t = y / h; c = [int(a + (b - a) * min(1, t * 1.7)) for a, b in zip((36, 92, 118), (226, 196, 142))]; d.rectangle([0, y * SS, w * SS, (y + 3) * SS], fill=(*c, 255))
    def cloud(x, y, s, c='#f3e8cf'):
        for i in range(4): rrect(d, x + i * 26 * s - 60 * s, y - i % 2 * 11 * s, x + i * 26 * s + 40 * s, y - i % 2 * 11 * s + 13 * s, 7 * s, fill=hexc(c, 235))
        for q, o in ((-34, -14), (6, -22), (44, -12)): ell(d, x + q * s, y + o * s, 13 * s, 13 * s, hexc(c, 235)); ell(d, x + q * s, y + o * s, 7 * s, 7 * s, None, '#c98f5a', 1.6)
    ell(d, 232, 104, 46, 46, '#f7efdc'); ell(d, 232, 104, 40, 40, None, '#d9cba6', 2.5); ell(d, 1008, 104, 46, 46, '#d5402c'); ell(d, 1008, 104, 40, 40, None, '#f0a24c', 2.5)
    for x, y, s in ((120, 168, 1), (392, 96, .9), (640, 60, .8), (872, 100, .9), (1130, 176, 1), (300, 214, .7), (942, 214, .7)): cloud(x, y, s)
    def peak(cx, top, wd, base, c0, c1):
        n = 9
        for k in range(n):
            t = k / (n - 1); W = wd * (1 - t * .9); T = top + (base - top) * t * .55; col = [int(a + (b - a) * t) for a, b in zip(hexc(c0)[:3], hexc(c1)[:3])]
            L = [(cx + W * u, base - (base - T) * (max(0, 1 - abs(u) ** 1.55)) * (1 + .05 * math.sin(u * 9 + k))) for u in np.linspace(-1, 1, 44)]; poly(d, [(cx - W, h)] + L + [(cx + W, h)], (*col, 255)); line(d, L, hexc('#173b4a', 120 if k else 255), 3.4 if not k else 1.6)
        for i in range(26): u = r.uniform(-.75, .75); y = base - (base - top) * (1 - abs(u) ** 1.55) * r.uniform(.25, .9); line(d, [(cx + wd * u, y), (cx + wd * u + r.uniform(-3, 3), y + r.uniform(10, 26))], hexc('#12313d', 150), 2)
        for i in range(12): u = r.uniform(-.6, .6); y = base - (base - top) * (1 - abs(u) ** 1.55) * r.uniform(.45, .96); ell(d, cx + wd * u, y, 4, 3, '#e9c46a')
    peak(120, 250, 150, 460, '#2f7d86', '#8fc3a2'); peak(1120, 250, 150, 460, '#2f7d86', '#8fc3a2'); peak(352, 188, 176, 470, '#27677f', '#7fb99c'); peak(888, 188, 176, 470, '#27677f', '#7fb99c'); peak(620, 112, 216, 480, '#1f5570', '#6fae98')
    for x, y0, y1 in ((478, 316, 446), (762, 316, 446)):
        for k in range(5): line(d, [(x - 10 + k * 5 + 5 * math.sin(t * 6 + k), y0 + (y1 - y0) * t) for t in np.linspace(0, 1, 20)], '#f3efe2' if k % 2 else '#bfe0dd', 3.4)
    def pine_(x, y, s, f):
        line(d, [(x + f * 16 * s * math.sin(t * 3.4), y - 210 * s * t) for t in np.linspace(0, 1, 30)], '#8e3d2a', 13 * s); line(d, [(x + f * 16 * s * math.sin(t * 3.4) - 2, y - 210 * s * t) for t in np.linspace(0, 1, 30)], '#c26a45', 4 * s)
        for q, o, z in ((-48, 96, 1), (40, 122, .95), (-30, 152, .9), (34, 178, .85), (2, 214, 1)):
            X, Y = x + q * s * f, y - o * s; line(d, [(x + f * 8 * s, Y + 14 * s), (X, Y + 4 * s)], '#8e3d2a', 6 * s)
            for a, b, c in ((0, 0, '#1f4d3a'), (0, -5, '#2f6b48'), (0, -9, '#4b8a56')): [ell(d, X + (i - 2) * 17 * s * z, Y + b * s - 4 * s * (2 - abs(i - 2)), 15 * s * z - abs(b) * .5, 11 * s * z - abs(b) * .5, c) for i in range(5)]
    pine_(52, 482, 1.28, 1); pine_(1188, 482, 1.28, -1); pine_(236, 490, .8, -1); pine_(1004, 490, .8, 1)
    for j in range(7):
        y = 446 + j * 15; c = ['#1f5f78', '#256f86', '#2d8092', '#37919c', '#46a1a5', '#5ab1ad', '#72c0b6'][j]
        for i in range(-1, 26): x = i * 52 + (26 if j % 2 else 0); ell(d, x, y + 20, 30, 24, c); [ell(d, x, y + 20, 30 - k * 8, 24 - k * 6.4, None, '#e6f1e4', 1.7) for k in range(3)]
    for i in range(18): x = 34 + i * 69 + r.randint(-9, 9); y = 452 + r.randint(-6, 8); [ell(d, x + math.cos(a) * 11, y + math.sin(a) * 6 - 6, 6, 6, '#f7f3e4') for a in np.linspace(math.pi, 2 * math.pi, 5)]
    put('m_scr', im, dict(amt=.2, streak=.05, rust='#d9c79c', edge=False))
screen()
# ---------- 포스터 ----------
def poster(name, bg, fg, big_, small, k='han', art=None):
    w, h = 176, 248; im = new(w, h, bg); d = ImageDraw.Draw(im); (art(d, w, h) if art else None); text(im, big_, k, fit(big_, k, w - 26, 62), (w / 2, h * .66), fg); text(im, small, 'gb', fit(small, 'gb', w - 24, 15), (w / 2, h * .86), fg); rrect(d, 6, 6, w - 6, h - 6, 2, outline=hexc(fg), width=2); put(name, im, dict(amt=.35, streak=.3, rust='#c9bda4'))
def a_sun(d, w, h): ell(d, w / 2, h * .33, 48, 48, '#e6593c'); waves(d, 14, w - 14, h * .42, 5, 40, '#f5e6c6', 5, 3, 12)
poster('p_1', '#1f4f63', '#f5e6c6', '풍어제', '섣달 보름 · 등대항', art=a_sun); poster('p_2', '#f3e4c4', '#b23a2a', '만선', '바다에 감사합니다', art=lambda d, w, h: fish(d, w / 2, h * .34, 58, '#24566a', '#f3e4c4')); poster('p_3', '#e9b444', '#2a2019', '안전제일', '작업장에서 뛰지 마세요', k='gk'); poster('p_4', '#e9e3d4', '#23415a', '배 시간표', '첫배 06:20  막배 17:40', k='do', art=lambda d, w, h: [line(d, [(22, 34 + i * 13), (w - 22, 34 + i * 13)], '#8b9aa3', 2) for i in range(8)])
# ---------- 단청 ----------
def dancheong():
    w, h = 512, 96; im = new(w, h, '#2f6f62'); d = ImageDraw.Draw(im); d.rectangle([0, 0, w * SS, 8 * SS], fill=hexc('#17332f')); d.rectangle([0, (h - 8) * SS, w * SS, h * SS], fill=hexc('#17332f')); line(d, [(0, 11), (w, 11)], '#efe3c5', 2); line(d, [(0, h - 11), (w, h - 11)], '#efe3c5', 2)
    for i in range(4):
        x = 64 + i * 128
        for r_, c in ((36, '#f0e4c8'), (33, '#c8452f'), (24, '#f0e4c8'), (22, '#e59a35'), (13, '#f0e4c8'), (11, '#2c5f96')): [ell(d, x + r_ * .52 * math.cos(a), h / 2 + r_ * .52 * math.sin(a), r_ * .48, r_ * .48, c) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]
        ell(d, x, h / 2, 6, 6, '#f7e4a4')
        for s, c in ((30, '#f0e4c8'), (27, '#2c5f96'), (20, '#f0e4c8'), (17, '#c8452f'), (9, '#f0e4c8'), (7, '#e59a35')): poly(d, [(x + 64 - s * .5, h / 2), (x + 64, h / 2 - s), (x + 64 + s * .5, h / 2), (x + 64, h / 2 + s)], c)
    put('dan', im, dict(amt=.18, streak=.05, edge=False))
dancheong()
# ---------- 때, 이끼, 금 ----------
def stain(name, w, h, col, fn, a0=.6):
    a = np.zeros((h * SS, w * SS, 4), np.float32); yy, xx = np.mgrid[0:h * SS, 0:w * SS]; u, v = xx / (w * SS - 1.), yy / (h * SS - 1.); a[..., :3] = hexc(col)[:3]; m = fn(u, v, w * SS, h * SS); e = np.clip(np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)) * 14, 0, 1); a[..., 3] = np.clip(m * e, 0, 1) * 255 * a0; put(name, Image.fromarray(a.astype(np.uint8), 'RGBA'))
stain('t_streak', 256, 256, '#3a3128', lambda u, v, w, h: np.clip(noise(w, h, 22, 4, stretch=(1, 12)) * 2.3 - .95, 0, 1) * (1 - v) ** 1.1, .75)
stain('t_base', 512, 128, '#3c3a2c', lambda u, v, w, h: np.clip((v - .15) * 1.3 + (noise(w, h, 46, 5) - .55) * 2.2, 0, 1), .7)
stain('t_moss', 256, 256, '#4d5a2e', lambda u, v, w, h: np.clip((noise(w, h, 50, 5) - .52) * 6 * np.clip(1.25 - 2.3 * np.hypot(u - .5, v - .5), 0, 1), 0, 1), .8)
stain('t_oil', 256, 256, '#1f1c1a', lambda u, v, w, h: np.clip((noise(w, h, 70, 5) - .42) * 4 * np.clip(1.2 - 2.4 * np.hypot(u - .5, v - .5), 0, 1), 0, 1), .55)
def crack():
    im = new(256, 256); d = ImageDraw.Draw(im); r = random.Random(3)
    def go(x, y, a, n, w):
        pts = [(x, y)]
        for _ in range(n): a += r.uniform(-.5, .5); x += math.cos(a) * 9; y += math.sin(a) * 9; pts.append((x, y)); (go(x, y, a + r.choice([-1, 1]) * .8, n // 2, w * .6) if r.random() < .12 and n > 5 else None)
        line(d, pts, hexc('#2b241d', 215), w)
    go(20, 60, .5, 24, 3); go(230, 30, 2.2, 20, 2.4); put('t_crack', im)
crack()
im = new(192, 192); d = ImageDraw.Draw(im); ell(d, 96, 96, 92, 92, '#57534e'); ell(d, 96, 96, 84, 84, None, '#2e2b28', 5)
for i in range(-4, 5):
    for j in range(-4, 5):
        if math.hypot(i, j) < 4.3: rrect(d, 96 + i * 17 - 6, 96 + j * 17 - 6, 96 + i * 17 + 6, 96 + j * 17 + 6, 2, fill=hexc('#6d6861'))
d.rectangle([54 * SS, 84 * SS, 138 * SS, 108 * SS], fill=hexc('#57534e')); text(im, '등대항', 'gk', 24, (96, 97), '#8b857b'); put('t_hole', im, dict(amt=.3, streak=0, rust='#7a4a2c', edge=False))
# 드리운 천 간판, 만국기
def banner(name, s, bg, fg):
    w, h = 112, 448; im = new(w, h, bg); d = ImageDraw.Draw(im); d.rectangle([0, 0, w * SS, 14 * SS], fill=hexc(fg)); d.rectangle([0, (h - 14) * SS, w * SS, h * SS], fill=hexc(fg)); n = len(s); st = min(92, (h - 60) / n); [text(im, c, 'han', st * .92, (w / 2, 44 + st * (i + .42)), fg) for i, c in enumerate(s)]; put(name, im, dict(amt=.2, streak=.15, edge=False))
banner('n_1', '싱싱활어', '#c94733', '#fbeed3'); banner('n_2', '등대항', '#1f5a6b', '#f7e7c4'); banner('n_3', '손칼국수', '#f2e4c3', '#a83425')

# ---------- 모아 담기 ----------
W = 2048; PAD = 5
for k in items:
    f = .7 if k[:4] in ('door', 'shop', 'shut') else .78 if k[:3] in ('win', 'gla') else .6 if k == 'm_scr' else .74 if k[0] in 'mw' else .86 if k[:2] in ('s_', 'b_', 'd_', 'n_', 'g_') else .9
    f *= .9; im = items[k]; items[k] = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
order = sorted(items, key=lambda k: -max(items[k].width, items[k].height) * 4 - min(items[k].width, items[k].height)); atlas = Image.new('RGBA', (W, W), (0, 0, 0, 0)); rects = {}; free = [(0, 0, W, W)]; area = 0
for k in order:
    im = items[k]; w, h = im.width + PAD * 2, im.height + PAD * 2; best = None
    for fx, fy, fw, fh in free:
        if fw >= w and fh >= h:
            sc = (min(fw - w, fh - h), max(fw - w, fh - h))
            if best is None or sc < best[0]: best = (sc, fx, fy)
    assert best, k
    _, x, y = best; nf = []
    for fx, fy, fw, fh in free:
        if x >= fx + fw or x + w <= fx or y >= fy + fh or y + h <= fy: nf.append((fx, fy, fw, fh)); continue
        if x > fx: nf.append((fx, fy, x - fx, fh))
        if x + w < fx + fw: nf.append((x + w, fy, fx + fw - x - w, fh))
        if y > fy: nf.append((fx, fy, fw, y - fy))
        if y + h < fy + fh: nf.append((fx, y + h, fw, fy + fh - y - h))
    free = [r for i, r in enumerate(nf) if not any(j != i and q[0] <= r[0] and q[1] <= r[1] and q[0] + q[2] >= r[0] + r[2] and q[1] + q[3] >= r[1] + r[3] and (q != r or j < i) for j, q in enumerate(nf))]
    a = np.pad(np.asarray(im), ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge'); atlas.paste(Image.fromarray(a, 'RGBA'), (x, y)); rects[k] = [x + PAD, y + PAD, im.width, im.height]; area += w * h
print('채움', round(area / W / W, 2), '개수', len(items))
arr = np.asarray(atlas).copy(); al = arr[..., 3:4].astype(np.float32) / 255
# 투명한 곳에도 둘레 색을 번지게 해 가장자리가 어둡지 않게 한다
rgb = arr[..., :3].astype(np.float32) * al; aa = al.copy(); acc, wt = rgb.copy(), aa.copy()
for s in (2, 6, 18): f = lambda z: np.stack([np.asarray(Image.fromarray(z[..., i]).filter(ImageFilter.GaussianBlur(s)) if False else Image.fromarray(z[..., i].astype(np.float32), 'F').resize((W // s, W // s), Image.BOX).resize((W, W), Image.BILINEAR)) for i in range(z.shape[-1])], -1); acc += f(rgb) * (.02 / s); wt += f(aa) * (.02 / s)
fill = acc / np.maximum(wt, 1e-6); arr[..., :3] = np.where(al > .5, arr[..., :3], np.clip(fill, 0, 255)).astype(np.uint8)
Image.fromarray(arr, 'RGBA').save(f'{OUT}/atlas.png'); json.dump({'size': W, 'rects': rects}, open(f'{OUT}/atlas.json', 'w'))
bg = Image.new('RGBA', (W, W), (128, 128, 128, 255)); bg.alpha_composite(atlas); bg.convert('RGB').resize((1400, 1400), Image.LANCZOS).save(f'{OUT}/atlas_prev.png')
