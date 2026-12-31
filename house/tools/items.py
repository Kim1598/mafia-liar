# 가구를 한 파일로 묶는다: python items.py <작업 폴더> <assets> [이름 ...]   (그늘은 ao 로 잰다)
import sys, os, struct, subprocess, json, importlib
import numpy as np
D, OUT = sys.argv[1], sys.argv[2]; os.environ.setdefault('CLOTH', D + '/../cl'); import pk
ONLY = set(sys.argv[3:]); MODS = ['furn2', 'doors', 'plants', 'car']
ALL = []
for n in MODS:
    if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), n + '.py')): M = importlib.import_module(n); ALL = M.ALL
if ONLY: ALL = [m for m in ALL if m.name in ONLY]
def weld(P, N, U, S, I, X=None):
    """똑같은 꼭짓점을 합치고, 쓰인 차례대로 줄 세운다"""
    q = np.concatenate([np.round(P * 20000), np.round(N * 300), np.round(U * 4000), S[:, None]], 1).astype(np.int64); _, a, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); J = inv[I]; J = J[(J[:, 0] != J[:, 1]) & (J[:, 1] != J[:, 2]) & (J[:, 0] != J[:, 2])]; f = J.ravel(); u, first = np.unique(f, return_index=True); o = u[np.argsort(first)]; m = np.zeros(len(a), int); m[o] = np.arange(len(o)); k = a[o]; return P[k], N[k], U[k], S[k], m[J]
def area(P, I): return np.linalg.norm(np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]), axis=1)
def oct_(n):
    n = n / np.maximum(1e-9, np.abs(n).sum(1, keepdims=True)); a = n[:, :2].copy(); neg = n[:, 2] < 0; a[neg] = (1 - np.abs(n[neg][:, [1, 0]])) * np.where(n[neg][:, :2] >= 0, 1, -1); return np.round(a * 511).astype(np.int16)
G = []
for m in ALL:
    P, N, U, S, I = m.get(); k = area(P, I) > 1e-9; P, N, U, S, I = weld(P, N, U, S, I[k]); kind = np.array([d.get('k', 0) for _, d in m.slots]); ks = kind[S[I[:, 0]]]; gl = ks == 5; I = np.concatenate([I[~gl], I[gl]]); G.append(dict(m=m, P=P, N=N, U=U, S=S, I=I, n0=int((~gl).sum())))
MODE = lambda m: 2 if m.k.get('mount') == 'wall' else 0 if m.k.get('mount') in ('ceil', 'hold') else 1
def run(part, j):
    a, b = f'{D}/ao_in{j}.bin', f'{D}/ao_out{j}.bin'
    with open(a, 'wb') as f:
        f.write(struct.pack('<i', len(part)))
        for g in part: f.write(struct.pack('<3i', len(g['P']), len(g['I']), MODE(g['m']))); [f.write(np.ascontiguousarray(q, t).tobytes()) for q, t in ((g['P'], '<f4'), (g['N'], '<f4'), (g['I'], '<u4'))]
    subprocess.run([os.environ.get('AO', D + '/../ao'), a, b, os.environ.get('RAYS', '192')], check=True); r = open(b, 'rb').read(); o = 0
    for g in part: n = len(g['P']); g['A'] = np.frombuffer(r, '<f4', n, o); o += n * 4; g['F'] = np.frombuffer(r, '<f4', 4096, o); o += 16384; g['R'] = np.frombuffer(r, '<f4', 4, o); o += 16
    os.remove(a); os.remove(b)
run(G, os.getpid())
for g in G:   # 잎은 판이 커서 빛줄기로 재면 너무 어둡다: 나무마다 정한 식을 쓴다
    if getattr(g['m'], 'aof', None): g['A'] = np.asarray(g['m'].aof(g['P'], g['N'], g['S']), float); g['F'] = 1 - (1 - g['F']) * .55
arr = {k: [] for k in 'pnusa'}; ix = []; ME = []; sh = []; v0 = i0 = 0; R = lambda v, n=4: round(float(v), n)
for g in G:
    m, P = g['m'], g['P']; p, lo, s = pk.quant(P); us = max(1e-4, float(np.abs(g['U']).max())) / 32767; nv = len(P); assert nv < 65536, m.name; arr['p'].append(p); arr['n'].append(oct_(g['N'])); arr['u'].append(np.round(g['U'] / us).astype(np.int16)); arr['s'].append(g['S'].astype(np.uint8)); arr['a'].append(np.clip(np.round(g['A'] * 63) * 4, 0, 252).astype(np.uint8)); ix.append(g['I'].astype(np.uint16)); fl = g['F'] if MODE(m) == 1 and not m.k.get('flat') else np.ones(4096); lay = -1
    if fl.min() < .97: lay = len(sh); sh.append(np.round(fl * 63).astype(np.uint8) * 4)
    e = dict(n=m.name, ko=m.ko, c=m.cat, lo=[R(v, 5) for v in lo], s=[float('%.7g' % v) for v in s], v0=v0, nv=nv, i0=i0, n0=g['n0'], n1=len(g['I']) - g['n0'], us=float('%.6g' % us), sl=[[n, {k: v for k, v in d.items() if v is not None}] for n, d in m.slots], k=m.k, sh=lay, r=[R(v, 3) for v in g['R']])
    if m.lights: e['li'] = m.lights
    ME.append(e); v0 += nv; i0 += len(g['I']) * 3
c = np.concatenate; print('모델', len(ME), '삼각형', i0 // 3, '꼭짓점', v0)
pk.write(OUT, dict(m=ME), dict(p=(c(arr['p']), 3), n=(c(arr['n']), 2), u=(c(arr['u']), 2), s=(c(arr['s']), 1), a=(c(arr['a']), 1), i=(c(ix), 3), h=(c(sh) if sh else np.zeros(0, np.uint8), 1)))
