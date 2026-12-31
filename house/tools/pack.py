# 계산한 것들을 화면이 읽는 파일로 묶는다: python pack.py <작업 폴더> <재질 폴더> <assets> [tex|sky|house|all]
import sys, os, json, pickle, subprocess
import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter, distance_transform_edt
import pk
D, TX, A = sys.argv[1:4]; what = sys.argv[4] if len(sys.argv) > 4 else 'all'; os.makedirs(A + '/t', exist_ok=True)
def webp(a, path, q, sharp=True, lossless=False):
    t = '/tmp/_h.png' if False else D + '/_h%d.png' % os.getpid(); Image.fromarray(a).save(t, compress_level=1); subprocess.run(['cwebp', '-quiet', '-mt', '-m', '6'] + (['-lossless'] if lossless else ['-q', str(q)] + (['-sharp_yuv'] if sharp else [])) + [t, '-o', path], check=True); os.remove(t); return os.path.getsize(path)
def even(b, ok, r=4, k=.07):
    """빛 그림 한 조각을 고르게: 둘레 밝기의 k 안쪽 얼룩만 펴고 그림자 경계는 남긴다. ok가 아닌 칸(문틀 뒤)은 보이는 벽의 빛으로 채운다"""
    e = np.sqrt(np.clip(b, 0, None)).astype(np.float64); U = lambda a: uniform_filter(a, (2 * r + 1, 2 * r + 1) + (1,) * (a.ndim - 2), mode='nearest'); m = ok.astype(np.float64)
    if not ok.all() and ok.any():
        e[~ok] = e[tuple(distance_transform_edt(~ok, return_distances=False, return_indices=True)[:, ~ok])]
        for _ in range(40): e[~ok] = uniform_filter(e, (3, 3, 1), mode='nearest')[~ok]
    w = U(m); near = w > 1e-3; w = np.maximum(w, 1e-3); f = lambda a: U(a * (m if a.ndim == 2 else m[..., None])) / (w if a.ndim == 2 else w[..., None])
    g = e @ np.array([.25, .62, .13]); mg = f(g); vg = np.maximum(f(g * g) - mg * mg, 0); me = f(e); a = (f(e * g[..., None]) - me * mg[..., None]) / (vg + (k * mg) ** 2 + 1e-9)[..., None]
    q = f(a) * g[..., None] + f(me - a * mg[..., None]); return np.where(near[..., None], np.clip(q, 0, None), e).astype(np.float32) ** 2
def behind(h):
    """조각마다 문틀에 가려지는 칸을 찾는다"""
    ok = [np.ones((hh, w), bool) for w, hh, g in h['charts']]
    for key, (lm, vt, g) in h['ch'].items():
        if lm is None: continue
        for c in sorted(set(lm['c'].tolist())):
            k = np.where(lm['c'] == c)[0]; n = lm['n'][k].mean(0)
            if abs(n[1]) > .1 or max(abs(n)) < .99: continue
            i = 0 if abs(n[0]) > .9 else 2; A = np.c_[lm['l'][k], np.ones(len(k))]; M = np.linalg.lstsq(A, lm['p'][k], rcond=None)[0]
            if np.abs(A @ M - lm['p'][k]).max() > .002: continue
            hh, w = ok[c].shape; X, Y = np.meshgrid(np.arange(w) + .5, np.arange(hh) + .5); p = np.stack([X, Y, np.ones_like(X)], -1) @ M; u = p[..., 2 - i]; y = p[..., 1]; at = p[0, 0, i]
            for d in h['doors']:
                if d['t'] != 'hinge' or d['ax'] != 'xyz'[i] or abs(d['c'] - at) > .2: continue
                ok[c] &= ~((u > d['a0'] - .038 - .062) & (u < d['a1'] + .038 + .062) & (y > d['y0'] - .1) & (y < d['y1'] + .04 + .062))
    return ok
if what in ('tex', 'all'):
    T = json.load(open(TX + '/tex.json')); tot = 0
    for t in T:
        N = t['res']; b = np.fromfile(f"{TX}/t_{t['n']}.rgb", np.uint8).reshape(2, N, N, 3); tot += webp(b[0], f"{A}/t/{t['n']}.webp", 80 if N > 512 else 82) + webp(b[1], f"{A}/t/{t['n']}_n.webp", 78 if N > 512 else 80, sharp=False)
    json.dump(T, open(A + '/tex.json', 'w'), separators=(',', ':')); print('재질', len(T), '장', tot // 1024, 'KB')
if what in ('sky', 'all'):
    m = []
    for i in range(3):
        a = np.fromfile(f'{D}/sky_{i}.f32', 'f4').reshape(1024, 4096, 3); k = float(np.percentile(a, 99.97)) * 1.15; m.append(k); e = np.clip(a / k, 0, 1) ** (1 / 2.2) * 255 + .5; f = f'{A}/sky{i}.jpg'; Image.fromarray(np.clip(e, 0, 255).astype(np.uint8)[::-1]).save(f, quality=92, subsampling=0, optimize=True, progressive=True); print('하늘', i, os.path.getsize(f) // 1024, 'KB 최대', round(k, 2))
    L = [list(map(float, l.split()[:6])) for l in open(D + '/sky.txt')]; json.dump([dict(sun=l[:3], col=l[3:], max=k) for l, k in zip(L, m)], open(A + '/sky.json', 'w'))
if what in ('house', 'all'):
    h = pickle.load(open(D + '/house.pkl', 'rb')); sc = json.load(open(D + '/scene.json')); ix = pickle.load(open(D + '/index.pkl', 'rb')); W, H = sc['W'], sc['H']; gid = {g: i for i, g in enumerate(sc['groups'])}
    # 빛 그림: 조각마다, 층마다 제일 밝은 값으로 나눠 담는다
    mx = np.zeros((len(h['charts']), 5), np.float32); q = [97] * 5; ok = behind(h); print('문틀 뒤 칸', sum(int((~o).sum()) for o in ok), '조각', sum(1 for o in ok if not o.all()))
    for l in range(5):
        L = np.fromfile(f'{D}/lm_{l}.f32', 'f4').reshape(H, W, 3); E = np.zeros((H, W, 3), np.uint8)
        for c, ((w, hh, g), (x, y)) in enumerate(zip(h['charts'], sc['pos'])):
            b = even(L[y:y + hh, x:x + w], ok[c], k=.07 if l < 3 else .11); m = max(1e-5, float(np.percentile(b, 99.95)) * 1.02); mx[c, l] = m; e = np.sqrt(np.clip(b / m, 0, 1)) * 255 + .5; E[y:y + hh, x:x + w] = e; p = np.pad(E[y:y + hh, x:x + w], ((2, 2), (2, 2), (0, 0)), mode='edge'); y0, x0 = max(0, y - 2), max(0, x - 2); sub = p[y0 - y + 2:, x0 - x + 2:]; E[y0:y0 + sub.shape[0], x0:x0 + sub.shape[1]] = sub[:H - y0, :W - x0]
        print('빛 그림', l, webp(E, f'{A}/lm{l}.webp', q[l]) // 1024, 'KB')
    arr = {}; ch = []; vl = [[] for _ in range(5)]; VL = [np.fromfile(f'{D}/vl_{l}.f32', 'f4').reshape(-1, 3) for l in range(5)]; base = 0; per = {}
    P, N, S_, L_, I, VP, VN, VS, VI = [], [], [], [], [], [], [], [], []; lv = vv = li = vi = 0
    for key, kind, off, n in ix:
        lm, vt, g = h['ch'][key]; c = lm if kind == 'lm' else vt; p, lo, s = pk.quant(c['p']); nn = np.concatenate([pk.snorm(c['n']).view(np.uint8), c['s'][:, None].astype(np.uint8)], 1); e = dict(z=str(key[0]), lv=key[1], g=gid[g], k=kind, n=int(n), t=int(len(c['i'])), lo=[round(float(v), 5) for v in lo], s=[float('%.7g' % v) for v in s])
        if kind == 'lm': pos = np.array([sc['pos'][j] for j in c['c']], float); P.append(p); N.append(nn); L_.append(np.round((c['l'] + pos) * 16).astype(np.uint16)); I.append(c['i']); e['v0'] = lv; e['i0'] = li; lv += n; li += len(c['i']) * 3
        else:
            VP.append(p); VN.append(nn); VI.append(c['i']); e['v0'] = vv; e['i0'] = vi; vv += n; vi += len(c['i']) * 3
            for l in range(5): vl[l].append(VL[l][off:off + n])
        ch.append(e)
    cat = np.concatenate; vm = []; VQ = []
    for l in range(5): a = np.maximum(cat(vl[l]), 0); m = float(np.percentile(a, 99.8)) * 1.05 + 1e-6; vm.append(m); VQ.append(np.clip(np.sqrt(np.clip(a / m, 0, 1)) * 255 + .5, 0, 255).astype(np.uint8))
    arr = dict(lp=(cat(P), 3), ln=(cat(N), 4), ll=(cat(L_), 2), li=(cat(I).astype(np.uint16) if max(len(p) for p in P) < 65536 else cat(I).astype(np.uint32), 3), vp=(cat(VP), 3), vn=(cat(VN), 4), vi=(cat(VI).astype(np.uint32), 3))
    for l in range(5): arr['q%d' % l] = (VQ[l], 3)
    cr = np.array([[x, y, w, hh, gid[g]] for (w, hh, g), (x, y) in zip(h['charts'], sc['pos'])], np.uint16); arr['cr'] = (cr, 5); arr['cm'] = (mx, 0)
    # 빛 격자
    pr = np.fromfile(D + '/pr.f32', 'f4').reshape(-1, 5, 4, 3).copy(); bad = np.fromfile(D + '/prbad.f32', 'f4') > .22; pm = []; out = []
    for gq in sc['grids']:   # 벽 속 점은 이웃 값으로
        nx, ny, nz = gq['n']; a = pr[gq['at']:gq['at'] + nx * ny * nz].reshape(ny, nz, nx, -1); b = bad[gq['at']:gq['at'] + nx * ny * nz].reshape(ny, nz, nx).copy()
        for _ in range(24):
            if not b.any(): break
            s = np.zeros_like(a); w = np.zeros(b.shape)
            for ax in range(3):
                for d in (-1, 1):
                    r = np.roll(a, d, ax); m = ~np.roll(b, d, ax); sl = [slice(None)] * 3; sl[ax] = 0 if d == 1 else -1; m[tuple(sl)] = False; s += r * m[..., None]; w += m
            f = b & (w > 0); a[f] = s[f] / w[f][:, None]; b[f] = False
        pr[gq['at']:gq['at'] + nx * ny * nz] = a.reshape(-1, 5, 4, 3)
    for l in range(5): m = float(np.percentile(pr[:, l, 0], 99.9)) * 1.05 + 1e-6; pm.append(m); r0 = np.clip(pr[:, l, 0], 1e-7, None); out.append(cat([np.clip(np.sqrt(np.clip(r0 / m, 0, 1)) * 255 + .5, 0, 255), np.clip(pr[:, l, 1:].reshape(-1, 9) / np.repeat(r0[:, None], 3, 1).reshape(-1, 9) / 2, -1, 1) * 127 + 128], 1).astype(np.uint8))
    arr['pr'] = (cat(out, 1), 60)
    import land   # 땅 높이 표: 물 깊이와 걷기에 쓴다
    gn = (480, 512); gx0, gz0, gw, gh = -120., -128., 240., 256.; GX, GZ = np.meshgrid(gx0 + (np.arange(gn[0]) + .5) / gn[0] * gw, gz0 + (np.arange(gn[1]) + .5) / gn[1] * gh); hy = land.height(GX, GZ); go, gs = float(hy.min()), float((hy.max() - hy.min()) / 65535); arr['hg'] = (np.round((hy - go) / gs).astype(np.uint16), 1)
    ft = land.far_trees(); arr['far'] = (np.round(ft * [10, 10, 10, 100, 1000]).astype(np.int16), 5); print('먼 나무', len(ft), np.bincount(ft[:, 4].astype(int)).tolist())
    V = np.array([list(map(float, l.split())) for l in open(D + '/vis.txt')]); nG = len(sc['groups']); vis = V[:nG]; tr = V[nG:]; import scipy
    # 바닥마다 빛 그림의 어디에 있는지 (양탄자가 쓴다)
    fl = {}
    for key, (lm, vt, g) in h['ch'].items():
        if lm is None: continue
        up = lm['n'][:, 1] > .9
        for c in sorted(set(lm['c'][up].tolist())):
            w, hh, _ = h['charts'][c]; k = np.where((lm['c'] == c) & up)[0]
            if w * hh < 700: continue
            q = lm['p'][k]; M = np.linalg.lstsq(np.c_[q[:, 0], q[:, 2], np.ones(len(k))], lm['l'][k], rcond=None)[0]; x, y = sc['pos'][c]; assert abs(M[0, 0]) < .01 and abs(M[1, 1]) < .01
            fl.setdefault(str(key[0]), []).append(dict(y=float(q[:, 1].mean()), r=[float(q[:, 0].min()), float(q[:, 0].max()), float(q[:, 2].min()), float(q[:, 2].max())], m=[(M[2, 0] + x) / W, (M[2, 1] + y) / H, M[1, 0] / W, M[0, 1] / H]))
    slots = [[n, d] for n, d in h['slots']]; zones = {k: dict(ko=z['ko'], lv=z['lv'], r=z['r'], y0=z['y0'], y1=z['y1'], out=z['out']) for k, z in h['zones'].items()}; R3 = lambda o: json.loads(json.dumps(o, default=float), parse_float=lambda s: round(float(s), 4))
    meta = R3(dict(ch=ch, W=W, H=H, slots=slots, groups=sc['groups'], zones=zones, grids=[dict(k=g['k'], o=g['o'], s=g['s'], n=g['n'], at=g['at']) for g in sc['grids']], glass=h['glass'], doors=h['doors'], solids=h['solids'], info=h['info'], vis=[[1 if v > 0 else 0 for v in r] for r in vis.tolist()], tr=tr.tolist())); meta['caps'] = h['caps']; meta['fl'] = fl; meta['vm'] = vm; meta['pm'] = pm; meta['hg'] = dict(n=gn, x0=gx0, z0=gz0, w=gw, h=gh, o=go, s=gs)
    for e, c in zip(meta['ch'], ch): e['s'] = c['s']; e['lo'] = c['lo']
    pk.write(A + '/house.json', meta, arr); print('빛그림 점', lv, '꼭짓점빛 점', vv, '삼각형', (li + vi) // 3)
