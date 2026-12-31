#!/usr/bin/env python3
# 조각한 요원들을 한 파일로 묶는다: packchars.py <작업 폴더> <assets 폴더>
import sys, json, gzip, os
import numpy as np
S, O = sys.argv[1], sys.argv[2]; out = []; head = {'v': 3}
VX = np.dtype([('p', '<i2', 3), ('ao', 'u1'), ('m', 'u1'), ('n', 'i1', 3), ('x', 'u1'), ('b', 'u1', 4), ('w', 'u1', 4), ('c', 'u1', 3), ('y', 'u1'), ('u', 'u1')])
def planes(a, nb):
    d = np.diff(a.astype(np.int64), prepend=0); z = np.where(d >= 0, d * 2, -d * 2 - 1); assert z.max(initial=0) < 1 << (8 * nb); [out.append(((z >> (8 * b)) & 255).astype(np.uint8).tobytes()) for b in range(nb)]
for n in ['haena', 'doyun', 'sea', 'mujin', 'sanha', 'taegeon', 'raon', 'eunseol', 'arm']:
    f = f'{S}/c_{n}.bin'
    if not os.path.exists(f): continue
    d = open(f, 'rb').read(); L, P = np.frombuffer(d, '<i4', 2); o = 8; parts = []
    for _ in range(P): m = np.frombuffer(d, '<f4', 8, o); a = int(np.frombuffer(d, '<i4', 1, o + 32)[0]); o += 36; parts.append([round(float(v), 4) for v in m] + [a])
    lods = []
    for _ in range(L):
        nv, ni = np.frombuffer(d, '<i4', 2, o); o += 8; v = np.frombuffer(d, VX, nv, o); o += nv * VX.itemsize; ix = np.frombuffer(d, '<u4', ni, o).astype(np.int64); o += ni * 4
        t = ix.reshape(-1, 3); m = v['m'][t[:, 0]]; c = v['p'][t].mean(1); key = np.lexsort((c[:, 0] // 700, c[:, 2] // 700, c[:, 1] // 500, m)); t = t[key]; fl = t.reshape(-1); u, fi = np.unique(fl, return_index=True); od = u[np.argsort(fi)]; rm = np.zeros(nv, np.int64); rm[od] = np.arange(len(od)); v = v[od]; fl = rm[fl]
        for k in range(3): planes(v['p'][:, k], 3)
        for k in range(3): planes(v['n'][:, k], 2)
        planes(v['ao'], 2); planes(v['m'], 2)
        if n != 'arm': [planes(v['c'][:, k], 2) for k in range(3)]; planes(v['x'], 2); planes(v['y'], 2); planes(v['u'], 2)
        for k in range(4): planes(v['b'][:, k], 2)
        for k in range(4): planes(v['w'][:, k], 2)
        mx = np.maximum.accumulate(np.concatenate([[-1], fl]))[:-1] + 1; cd = mx - fl; [out.append(((cd >> (8 * b)) & 255).astype(np.uint8).tobytes()) for b in range(2)]; lods.append([len(od), len(fl)]); print(n, len(od), len(fl) // 3)
    head[n] = {'parts': parts, 'lods': lods}
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); raw = np.uint32([len(h)]).tobytes() + h + b''.join(out); z = gzip.compress(raw, 9, mtime=0); open(O + '/chars.bin', 'wb').write(z); print('요원', len(raw) // 1024, '->', len(z) // 1024, 'KB')
