# 재질을 고르는 줄에 쓰는 작은 그림 한 장 (js/ui.js 의 SPR 과 순서가 같다)
import re, sys, json
from PIL import Image
A = sys.argv[1] if len(sys.argv) > 1 else '../assets'; names = re.findall(r"'(\w+)'", re.search(r"const SPR = \[(.*?)\]", open('../js/ui.js').read()).group(1)); tint = dict(re.findall(r"(\w+): '(#[0-9a-f]{6})'", re.search(r"export const TINT = \{(.*?)\}", open('../js/deco.js').read()).group(1))); T = {t['n']: t for t in json.load(open(A + '/tex.json'))}
W, H = 140, 100; o = Image.new('RGB', (W * len(names), H)); lin = lambda c: (c / 255) ** 2.2
for i, n in enumerate(names):
    im = Image.open(f'{A}/t/{n}.webp').convert('RGB'); s = im.width; t = T[n]
    if n.startswith('art'): w = min(s, int(s * 1.0)); im = im.crop((0, int(s * .14), s, int(s * .14) + int(s * H / W)))
    else: k = min(1, .8 / max(t.get('tile', 1), .1)) if n not in ('checker', 'terrazzo', 'tile', 'brick', 'stripe', 'wave', 'leaf') else 1; w = int(s * max(k, .35)); im = im.crop((0, 0, w, int(w * H / W)))
    im = im.resize((W, H), Image.LANCZOS)
    if n in tint: a = t['avg']; c = [lin(int(tint[n][j:j + 2], 16)) / max(a[q], 1e-3) for q, j in enumerate((1, 3, 5))]; im = Image.merge('RGB', [b.point([min(255, int(255 * min(1, lin(v) * c[q]) ** (1 / 2.2) + .5)) for v in range(256)]) for q, b in enumerate(im.split())])
    o.paste(im, (i * W, 0))
o.save(A + '/mats.webp', quality=80, method=6); print(len(names), o.size)
