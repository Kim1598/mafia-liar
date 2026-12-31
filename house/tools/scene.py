# 집 모양(house.pkl)을 빛 계산기가 읽는 한 파일로 바꾼다: python scene.py <폴더>
import sys, pickle, struct, json
import numpy as np
from geo import pack
D = sys.argv[1]; W = 2048
def lin(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def load(): return pickle.load(open(D + '/house.pkl', 'rb'))
def order(ch): return sorted(ch.keys(), key=lambda k: (k[1], str(k[0]), k[2]))
def build(h):
    pos, H = pack([(c[0], c[1]) for c in h['charts']], W); H = (H + 7) // 8 * 8
    grp = {}; gid = lambda g: grp.setdefault(g, len(grp)); gid('out'); [gid(g) for g in ['out'] + sorted({c[2] for c in h['charts']} | {l['g'] for l in h['lamps']} | {g for _, _, g in h['ch'].values()}) if g != 'out']
    P, N, SL, CH, LM, G, I = [], [], [], [], [], [], []; k = 0; index = []
    for key in order(h['ch']):
        lm, vt, g = h['ch'][key]
        for kind, c in (('lm', lm), ('vt', vt)):
            if c is None: continue
            m = len(c['p']); off = np.array([pos[q] if q >= 0 else (0, 0) for q in c['c']], float); P.append(c['p']); N.append(c['n']); SL.append(c['s']); CH.append(c['c']); LM.append(c['l'] + off); G.append(np.full(m, gid(g))); I.append(c['i'] + k)
            index.append((key, kind, k, m)); k += m
    cat = np.concatenate; P, N, SL, CH, LM, G, I = map(cat, (P, N, SL, CH, LM, G, I))
    with open(D + '/scene.bin', 'wb') as f:
        f.write(struct.pack('<8i', len(P), len(I), len(h['slots']), len(h['charts']), len(h['lamps']), len(grp), W, H))
        for a, t in ((P, 'f4'), (N, 'f4'), (SL, 'i4'), (CH, 'i4'), (LM, 'f4'), (G, 'i4'), (I, 'i4')): f.write(np.ascontiguousarray(a, dtype='<' + t).tobytes())
        for n, d in h['slots']:
            a = lin(d['tint']); a = a * .55 if d['m'] > .5 else a; e = lin(d['ec']) * d['e']; f.write(struct.pack('<8f', *a, *e, gid(d['g']) if d['g'] else -1, d['r']))
        for (w, hh, g), (x, y) in zip(h['charts'], pos): f.write(struct.pack('<5i', x, y, w, hh, gid(g)))
        for l in h['lamps']:
            d = l['d']; z = [0, 0, 0]; d = np.array(d, float) / np.linalg.norm(d) if d is not None else np.zeros(3)
            f.write(struct.pack('<20f', *l['p'], *l['c'], l['w'], l['r'], *d, l['n'], *(l['u'] or z), *(l['v'] or z), gid(l['g']), 0 if l['d'] is None else 1))
    json.dump(dict(groups=list(grp), W=W, H=H, pos=pos), open(D + '/scene.json', 'w')); pickle.dump(index, open(D + '/index.pkl', 'wb')); return grp, H
def probes(h, grp):
    """방마다 빛 격자"""
    gr = []
    def add(k, g, x0, x1, y0, y1, z0, z1, st, sy=None):
        n = [max(2, int(round((b - a) / s)) + 1) for a, b, s in ((x0, x1, st), (y0, y1, sy or st), (z0, z1, st))]
        gr.append(dict(k=k, g=grp[g], o=[x0, y0, z0], s=[(b - a) / (m - 1) for a, b, m in zip((x0, y0, z0), (x1, y1, z1), n)], n=n))
    for k, z in h['zones'].items():
        x0, x1, z0, z1 = z['r']; y1 = 6.6 if k in ('living', 'hall', 'court') else z['y1']; m = .28 if z['out'] is False else .3
        add(k, k if k in grp else 'out', x0 + m, x1 - m, z['y0'] + .15, (6.45 if k == 'terrace' else y1 - .15), z0 + m, z1 - m, .85)
    add('deck', 'out', -17, 17, .12, 6.4, -17.6, -6.35, 1.9, 1.55); add('site', 'out', -36, 40, .2, 7.7, -8, 48, 4.4, 2.5); add('beach', 'out', -60, 60, -5, 4, -46, -18, 5.0, 2.2); k = 0; P = []
    for q in gr:
        q['at'] = k; nx, ny, nz = q['n']; k += nx * ny * nz
        for a in range(ny):
            for b in range(nz):
                for c in range(nx): P.append((q['o'][0] + c * q['s'][0], q['o'][1] + a * q['s'][1], q['o'][2] + b * q['s'][2], q['g']))
    with open(D + '/probes.bin', 'wb') as f: f.write(struct.pack('<i', len(P)) + b''.join(struct.pack('<3fi', *p) for p in P))
    j = json.load(open(D + '/scene.json')); j['grids'] = gr; json.dump(j, open(D + '/scene.json', 'w')); return len(P)
if __name__ == '__main__':
    h = load(); g, H = build(h); n = probes(h, g); print('빛그림', W, 'x', H, '묶음', len(g), '격자 점', n)
