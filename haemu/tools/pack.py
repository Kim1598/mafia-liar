#!/usr/bin/env python3
# 만든 그림·모양·빛을 게임이 읽는 파일로 묶는다: pack.py <작업 폴더> <assets 폴더> [tex|light|all]
import sys, json, gzip, os
import numpy as np
from PIL import Image
S, O, what = sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'all')
os.makedirs(O + '/t', exist_ok=True)
EM, SM, RM = 3.0, 6.0, 8.0  # 부호화 범위: 간접광, 하늘, 반사
def enc(a, m): return (np.sqrt(np.clip(a / m, 0, 1)) * 255 + .5).astype(np.uint8)
def save(a, n, **k): Image.fromarray(a).save(f'{O}/{n}', 'WEBP', method=6, **k); print(n, os.path.getsize(f'{O}/{n}') // 1024, 'KB')
if what in ('tex', 'all'):
    tot = 0
    for k in range(16):
        d = np.fromfile(f'{S}/tex_{k:02d}.rgb', np.uint8); N = int(round((len(d) / 6) ** .5)); a = d[:N * N * 3].reshape(N, N, 3); b = d[N * N * 3:].reshape(N, N, 3)
        Image.fromarray(a).save(f'{O}/t/a{k:02d}.webp', 'WEBP', quality=80, method=6); B = Image.fromarray(b).resize((512, 512), Image.BOX) if N > 512 else Image.fromarray(b); B.save(f'{O}/t/b{k:02d}.jpg', 'JPEG', quality=84, subsampling=0, optimize=True); tot += os.path.getsize(f'{O}/t/a{k:02d}.webp') + os.path.getsize(f'{O}/t/b{k:02d}.jpg')
    w = np.fromfile(f'{S}/water.rgb', np.uint8).reshape(512, 512, 3); Image.fromarray(w).save(f'{O}/t/water.jpg', 'JPEG', quality=86, subsampling=0); print('질감', tot // 1024, 'KB')
    Image.open(f'{S}/atlas.png').save(f'{O}/atlas.webp', 'WEBP', quality=84, alpha_quality=80, method=6, exact=True); print('그림판', os.path.getsize(f'{O}/atlas.webp') // 1024, 'KB')
if what in ('sky', 'all', 'light'):
    f = open(f'{S}/sky.f32', 'rb'); w, h = np.frombuffer(f.read(8), np.int32); a = np.frombuffer(f.read(), np.float32).reshape(h, w, 3); save(enc(a, SM), 'sky.webp', quality=88)
if what in ('light', 'all'):
    g = json.load(open(f'{S}/geo.json')); LW, LH = g['lm']; lm = np.fromfile(f'{S}/lm.f32', np.float32).reshape(LH, LW, 3); ld = np.fromfile(f'{S}/ld.f32', np.float32).reshape(LH, LW, 3); sv = np.fromfile(f'{S}/sv.f32', np.float32).reshape(LH * 2, LW * 2)
    print('간접광 평균', lm[lm.sum(-1) > 0].mean(0), '최대', np.percentile(lm, 99.9)); save(enc(lm, EM), 'lm.webp', quality=93); save(np.clip(ld * 127 + 128, 0, 255).astype(np.uint8), 'ld.webp', quality=86); save((np.clip(sv, 0, 1) * 255).astype(np.uint8), 'sv.webp', quality=84)
    rf = np.fromfile(f'{S}/rf.f32', np.float32).reshape(544, 1024, 3); save(enc(rf, RM), 'rf.webp', quality=90)
    nV, nI = g['nV'], g['nI']; raw = open(f'{S}/geo.bin', 'rb').read(); o = 0
    def take(t, n):
        global o; a = np.frombuffer(raw, t, n, o); o += a.nbytes; return a
    pos = take(np.float32, nV * 3).reshape(-1, 3); nor = take(np.int8, nV * 4).reshape(-1, 4); tan = take(np.int8, nV * 4).reshape(-1, 4); uv = take(np.float32, nV * 2).reshape(-1, 2); lu = take(np.uint16, nV * 2).reshape(-1, 2); ma = take(np.uint8, nV * 4).reshape(-1, 4); ti = take(np.uint8, nV * 4).reshape(-1, 4); ix = take(np.uint32, nI)
    vl = np.fromfile(f'{S}/vl.f32', np.float32).reshape(-1, 5); li = np.zeros((nV, 4), np.uint8); i = vl[:, 4].astype(np.int64); li[i, :3] = enc(vl[:, :3], EM); li[i, 3] = (np.clip(vl[:, 3], 0, 1) * 255).astype(np.uint8)
    # 조각 빛 좌표는 정점빛 자리에 함께 넣는다 (lm을 쓰는 정점은 li가 비어 있다)
    pq = np.round((pos + 200) * 512).astype(np.int64); uq = np.round(uv * 4096).astype(np.int64); out = []; meta = []
    def put(name, a, bits):  # 이웃 차이를 바이트 켜로 나눠 담는다
        a = a.astype(np.int64); d = np.diff(a, prepend=0); z = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint64); nb = bits // 8; assert z.max() < (1 << bits), (name, z.max()); [out.append(((z >> np.uint64(8 * b)) & np.uint64(255)).astype(np.uint8).tobytes()) for b in range(nb)]; meta.append([name, nb])
    for c in range(3): put('p%d' % c, pq[:, c], 24)
    for c in range(4): put('n%d' % c, nor[:, c], 16)
    for c in range(4): put('t%d' % c, tan[:, c], 16)
    for c in range(2): put('u%d' % c, uq[:, c], 24)
    for c in range(2): put('l%d' % c, lu[:, c], 24)
    for c in range(4): put('v%d' % c, li[:, c], 16)
    for c in range(4): put('m%d' % c, ma[:, c], 16)
    for c in range(4): put('c%d' % c, ti[:, c], 16)
    mx = np.maximum.accumulate(np.concatenate([[-1], ix.astype(np.int64)]))[:-1] + 1; cd = mx - ix.astype(np.int64); assert cd.min() >= 0; [out.append(((cd >> (8 * b)) & 255).astype(np.uint8).tobytes()) for b in range(3)]
    pr = np.fromfile(f'{S}/pr.f32', np.float32).reshape(32, 36, 4, 19); P = pr[..., :18].copy(); ok = pr[..., 18] > .5
    for _ in range(40):  # 벽 속 점은 이웃 값으로
        if ok.all(): break
        A = np.zeros_like(P); W = np.zeros(ok.shape, np.float32)
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1), (2, 1), (2, -1)):
            q = np.roll(ok, sh, ax); r = np.roll(P, sh, ax); sl = [slice(None)] * 3; sl[ax] = 0 if sh > 0 else -1; q[tuple(sl)] = False; A += r * q[..., None]; W += q
        n = (~ok) & (W > 0); P[n] = A[n] / W[n][:, None]; ok |= n
    pb = enc(P, EM).tobytes(); pv = open(f'{S}/pvs.bin', 'rb').read(); g['nc'] = (len(g['chunks']) + 7) // 8; body = b''.join(out) + pb + pv; g['streams'] = meta; g['np'] = len(pb); g.pop('den', None); hd = json.dumps(g, separators=(',', ':')).encode(); hd += b' ' * ((4 - len(hd) % 4) % 4); data = np.uint32([len(hd)]).tobytes() + hd + body; z = gzip.compress(data, 9, mtime=0); open(f'{O}/world.bin', 'wb').write(z); print('마을 모양', len(data) // 1024, '->', len(z) // 1024, 'KB')
