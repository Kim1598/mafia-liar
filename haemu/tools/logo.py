#!/usr/bin/env python3
# 이름 글자(NoVa)를 글꼴에서 그림으로 떠서 index.html의 <!-- 이름 --> 자리에 넣는다: logo.py <Gloock-Regular.ttf>
# 대문자 높이 = 1em. 펼친 자리(NoVa)와 붙은 자리(NV)의 차이는 --x(옮길 거리, em)로 함께 적어 js/ico.js가 쓴다
import sys, os, re
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen
f = TTFont(sys.argv[1]); gs = f.getGlyphSet(); cm = f.getBestCmap()
def box(c): p = BoundsPen(gs); gs[cm[ord(c)]].draw(p); return p.bounds
cap = box('V')[3]; K = 1000 / cap
GAP = {'No': 34, 'oV': -46, 'Va': -96, 'NV': -44}  # 글자 사이(먹과 먹 사이), 1000 = 대문자 높이
B = {c: [v * K for v in box(c)] for c in 'NoVa'}; w = {c: B[c][2] - B[c][0] for c in B}
at = {'N': 0}; at['o'] = w['N'] + GAP['No']; at['V'] = at['o'] + w['o'] + GAP['oV']; at['a'] = at['V'] + w['V'] + GAP['Va']; W = at['a'] + w['a']
n0 = (W - (w['N'] + GAP['NV'] + w['V'])) / 2; v0 = n0 + w['N'] + GAP['NV']; mid = n0 + w['N'] + GAP['NV'] / 2
to = {'N': n0 - at['N'], 'V': v0 - at['V'], 'o': mid - at['o'] - w['o'] / 2, 'a': v0 + w['V'] * .55 - at['a'] - w['a'] / 2}
T, D = 12, 1032; r = lambda v: ('%.1f' % v).rstrip('0').rstrip('.')
def path(c):
    s = SVGPathPen(gs, ntos=lambda v: r(v)); gs[cm[ord(c)]].draw(TransformPen(s, (K, 0, 0, -K, at[c] - B[c][0] * 1, 1000))) ; return s.getCommands()
h = ''
for c in 'NoVa':
    d = path(c); x0 = at[c]; vb = f'{r(x0)} {-T} {r(w[c])} {D + T}'
    star = ''
    if c == 'o':  # o 한가운데의 초신성
        cx, cy = at['o'] + w['o'] / 2, 1000 - (B['o'][1] + B['o'][3]) / 2; L, M, q = 250, 92, 11
        star = f'M{r(cx)} {r(cy-L)}Q{r(cx+q)} {r(cy-q)} {r(cx+M)} {r(cy)}Q{r(cx+q)} {r(cy+q)} {r(cx)} {r(cy+L)}Q{r(cx-q)} {r(cy+q)} {r(cx-M)} {r(cy)}Q{r(cx-q)} {r(cy-q)} {r(cx)} {r(cy-L)}Z'
    st = f'<svg class="nvs" viewBox="{vb}"><path d="{star}"/></svg>' if star else ''
    h += f'<i style="left:{x0/1000:.3f}em;width:{w[c]/1000:.3f}em;--x:{to[c]/1000:.3f}em"><svg viewBox="{vb}"><path d="{d}"/></svg><svg class="nvp" viewBox="{vb}"><path d="{d}"/></svg>{st}</i>'
g = f'<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="nvg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="{r(W)}" y2="1000">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in ((0, '#fff3cf'), (.2, '#bff5e6'), (.4, '#ffe0c2'), (.56, '#ffc9e4'), (.74, '#c6d0ff'), (.9, '#b9f6ec'), (1, '#fff0cc'))) + '</linearGradient></defs></svg>'
out = f'<!-- 이름 -->{g}<div class="nvw" style="--m:{mid/1000:.3f}em"><u></u><u></u><h1 class="nova" aria-label="NoVa" style="width:{W/1000:.3f}em">{h}</h1></div><!-- /이름 -->'
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); t = open(p, encoding='utf8').read(); assert t.count('<!-- 이름 -->') == 1
open(p, 'w', encoding='utf8').write(re.sub(r'<!-- 이름 -->.*?<!-- /이름 -->', lambda m: out, t, flags=re.S)); print('폭', round(W), to, len(out))
