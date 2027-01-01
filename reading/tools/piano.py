"""새로 만든 피아노 곡과 바흐 평균율 전주곡 1번을 피아노 샘플(Salamander Grand Piano, Alexander Holm, CC BY 3.0)로 연주해 WAV로 쓴다.
사용: python3 piano.py <샘플 폴더: v4/ v7/ 안에 package/audio/*.ogg> <출력 폴더>"""
import sys, subprocess, os, wave
import numpy as np
SR = 44100
src, out = sys.argv[1], sys.argv[2]
N = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
N.update({'Db': 1, 'Eb': 3, 'Gb': 6, 'Ab': 8, 'Bb': 10})
m = lambda s: N[s[:-1]] + 12 * (int(s[-1]) + 1)
rng = np.random.default_rng(7)
bank = {}
def sample(v, root):
    if (v, root) not in bank:
        name = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][root % 12] + str(root // 12 - 1)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-t', '9', '-i', f'{src}/v{v}/package/audio/{name}v{v}.ogg', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True).stdout
        bank[v, root] = np.frombuffer(raw, np.float32).reshape(-1, 2)
    return bank[v, root]
def note(buf, t, key, dur, vel):
    root = round((key - 21) / 3) * 3 + 21; r = 2 ** ((key - root) / 12)
    k = np.clip((vel - .35) / .4, 0, 1); a, b = sample(4, root), sample(7, root)
    n = min(int((dur + 1.1) * SR), int(min(len(a), len(b)) / r) - 2)
    x = np.arange(n) * r; i = x.astype(int); f = (x - i)[:, None]
    get = lambda s: s[i] * (1 - f) + s[i + 1] * f
    y = (get(a) * (1 - k) * 1.5 + get(b) * k) * vel
    rel = int(dur * SR); env = np.ones(n)
    if rel < n: env[rel:] = np.exp(-np.arange(n - rel) / SR * 5.5)
    env[-400:] *= np.linspace(1, 0, 400); a = int(.035 * SR); env[:a] *= .5 - .5 * np.cos(np.linspace(0, np.pi, a))  # 건반을 때리는 소리를 둥글게
    s = int(max(0, t + rng.normal(0, .007)) * SR); buf[s:s + n] += (y * env[:, None])[:len(buf) - s]
def soft(v, key):  # 가락이 반주 위로 튀어나오지 않게 세기를 좁은 폭으로 모으고, 높은 음은 더 여리게
    v = .25 + (v - .44) * .25 if v >= .44 else .22 + (v - .24) * .3
    return v * (1 - .022 * max(0, key - 69))
def render(name, notes, warm=1300, wet=.16):
    T = max(t + d for t, _, d, _ in notes) + 6; buf = np.zeros((int(T * SR), 2))
    for t, k, d, v in notes: note(buf, t + .4, k, d, max(.08, soft(v, k) + rng.normal(0, .01)))
    n = len(buf); L = int(3.2 * SR); e = np.exp(-np.arange(L) / SR * 2.1)[:, None] * np.minimum(1, np.arange(L) / (SR * .02))[:, None]
    ir = rng.normal(0, 1, (L, 2)) * e; size = 1 << int(np.ceil(np.log2(n + L))); fr = np.fft.rfftfreq(size, 1 / SR)[:, None]
    F = np.fft.rfft(buf, size, axis=0); H = np.fft.rfft(ir, size, axis=0) * 1 / (1 + (fr / 700) ** 2); H /= np.sqrt((ir ** 2).sum(0))
    y = np.fft.irfft(F * (1 + wet * H) / (1 + (fr / warm) ** 2), size, axis=0)[:n]
    y[-SR * 3:] *= np.linspace(1, 0, SR * 3)[:, None] ** 2; y *= .7 / np.abs(y).max()
    with wave.open(f'{out}/{name}.wav', 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype('<i2').tobytes())
    print(name, round(n / SR, 1), 's')

def line(txt):  # "A4:2 C5:1 | B4:2" -> 마디별 [(음, 박)]
    return [[(m(x.split(':')[0]) if x[0] != '-' else None, float(x.split(':')[1])) for x in bar.split()] for bar in txt.split('|')]
def chords(txt): return [[m(x) for x in b.split()] for b in txt.split('|')]

def bookmark():  # 책갈피: 느린 3박
    q = 60 / 62; A = chords('F2 A3 C4 E4|E2 G3 B3 D4|D2 F3 A3 E4|E2 G3 C4 E4|F2 A3 C4 E4|G2 G3 B3 E4|A2 G3 C4 E4|A2 G3 C4 E4'); B = chords('D2 F3 C4 E4|G2 F3 B3 E4|C3 G3 B3 D4|A2 G3 C4 E4|D2 F3 A3 C4|E2 A3 B3 D4|A2 E3 A3 C4|G2 G3 C4 D4')
    a = line('A4:2 C5:1|B4:2 G4:1|A4:1.5 F4:.5 E4:1|G4:3|A4:2 C5:1|D5:2 B4:1|C5:1.5 B4:.5 A4:1|E4:3'); b = line('F5:2 E5:1|D5:1.5 E5:.5 D5:1|B4:2 G4:1|E5:3|D5:1 C5:1 A4:1|B4:2 A4:1|C5:1.5 B4:.5 C5:1|D5:3')
    out, t = [], 0
    for ch, me, v, up in [(A[:4], None, .4, 0), (A, a, .5, 0), (A, a, .55, 1), (B, b, .56, 0), (A, a, .5, 0), (B, b, .52, 0), (A, a, .44, 0), (A[:2] + [A[0]], None, .34, 0)]:
        for i, c in enumerate(ch):
            slow = q * (1.12 if i == len(ch) - 1 else 1)
            out.append((t, c[0], 3 * slow, .42)); out += [(t + slow + j * .018, k, 2 * slow, .3) for j, k in enumerate(c[1:])]
            if me:
                p = t
                for k, d in me[i]:
                    out.append((p, k, d * slow * 1.05, v)); p += d * slow
            t += 3 * slow
    out.append((t, m('F2'), 6, .34)); out += [(t + .1 + j * .12, m(k), 6, .3) for j, k in enumerate(['C3', 'A3', 'E4', 'G4', 'C5'])]
    return out
def window():  # 늦은 창가: 흐르는 분산화음
    q = 60 / 58; C = chords('D2 A2 F#3 A3 C#4 E4|B1 F#2 D3 A3 C#4 D4|G2 D3 B3 D4 F#4 A4|A2 E3 B3 D4 E4 A4|F#2 C#3 A3 C#4 E4 A4|B1 F#2 D3 A3 C#4 D4|E2 B2 G3 B3 D4 F#4|A2 E3 G3 B3 D4 E4')
    M = line('F#5:3 E5:1|D5:4|B4:2 D5:2|E5:4|F#5:2 A5:2|F#5:3 E5:1|D5:2 B4:2|A4:4'); M2 = line('-:2 A5:1 F#5:1|E5:2 D5:2|-:1 B5:1 A5:1 F#5:1|E5:4|C#5:2 E5:2|D5:3 C#5:1|B4:2 G4:2|A4:4')
    out, t, pat = [], 0, [0, 1, 2, 3, 4, 5, 4, 3]
    for r, (me, v) in enumerate([(None, 0), (M, .5), (M2, .48), (M, .54), (None, 0)]):
        for i, c in enumerate(C if r else C[:4]):
            s = q * (1.08 if i == 7 else 1)
            out += [(t + j * s / 2, c[p], 4 * s - j * s / 2, .36 - .05 * (j % 2) + (.06 if j == 0 else 0)) for j, p in enumerate(pat)]
            if me:
                p = t
                for k, d in me[i]:
                    if k: out.append((p, k, d * s * 1.1, v))
                    p += d * s
            t += 4 * s
    return out + [(t + j * .16, m(k), 7, .32) for j, k in enumerate(['D2', 'A2', 'F#3', 'C#4', 'E4', 'A4', 'E5'])]
def lastpage():  # 마지막 장: 드문드문 놓는 화음
    q = 60 / 50; C = chords('Eb2 Bb2 G3 D4|Ab2 Eb3 C4 G4|C2 G2 Eb3 Bb3 D4|Bb1 F2 D3 A3 C4|Ab1 Eb2 C3 G3 Bb3|G2 Eb3 Bb3 D4|F2 C3 Ab3 Eb4|Bb1 F2 Ab3 Eb4')
    C[3] = [m(k) for k in ['Bb1', 'F2', 'D3', 'Bb3', 'C4']]
    M = line('G4:2 Bb4:2|C5:3 Bb4:1|G4:4|F4:2 D4:2|Eb4:2 G4:2|Bb4:4|Ab4:2 G4:2|F4:4'); H = line('-:3 D6:1|-:2 G5:2|-:3 Bb5:1|-:2 F5:2|-:3 C6:1|-:2 D6:1 Bb5:1|-:3 G5:1|-:2 Eb5:1 F5:1')
    out, t = [], 0
    for me, hi, v in [(None, None, 0), (M, None, .48), (None, None, 0), (M, None, .44)]:
        for i, c in enumerate(C):
            s = q * (1.1 if i in (3, 7) else 1); out += [(t + j * .07, k, 4.2 * s, .38 - .02 * j) for j, k in enumerate(c)]
            for l, vv in ((me, v), (hi, .27)):
                p = t + .02
                for k, d in (l[i] if l else []):
                    if k: out.append((p, k, d * s * 1.15, vv))
                    p += d * s
            t += 4 * s
    return out + [(t + j * .2, m(k), 8, .3) for j, k in enumerate(['Eb2', 'Bb2', 'G3', 'D4', 'F4', 'Bb4'])]
def watermoon():  # 물 위의 달: 여섯 음씩 일렁이는 6/8
    e = .5; C = chords('Gb2 Db3 Bb3 Db4 F4 Ab4|F2 Db3 Ab3 C4 F4 Ab4|Eb2 Bb2 Gb3 Bb3 Db4 F4|Db2 Ab2 F3 C4 Eb4 F4|Gb2 Db3 Bb3 Db4 F4 Ab4|Ab2 Eb3 Bb3 C4 Eb4 Ab4|Bb2 F3 Db4 F4 Ab4 C5|Ab2 Eb3 Ab3 Db4 Eb4 Ab4')
    M = line('Db5:4 F5:2|Ab5:3 F5:3|Gb5:4 F5:2|Eb5:6|Db5:3 Bb4:3|C5:4 Eb5:2|F5:3 Db5:3|Eb5:6'); M2 = line('Ab5:3 Bb5:3|Ab5:6|Gb5:3 Bb4:3|F5:6|Db5:2 F5:2 Ab5:2|C6:6|Bb5:3 Ab5:3|Eb5:6')
    out, t = [], 0
    for r, (me, v) in enumerate([(None, 0), (M, .48), (M2, .5), (None, 0), (M, .52), (M2, .46), (None, 0)]):
        for i, c in enumerate(C if me or r == 3 else C[:4]):
            s = e * (1.1 if i == 7 else 1); out += [(t + j * s, k, (6.3 - j) * s, .4 if j == 0 else .3 + .012 * j) for j, k in enumerate(c)]
            p = t
            for k, d in (me[i] if me else []): out.append((p, k, d * s * 1.1, v)); p += d * s
            t += 6 * s
    return out + [(t + j * .18, m(k), 8, .3) for j, k in enumerate(['Db2', 'Ab2', 'F3', 'C4', 'Eb4', 'Ab4', 'F5'])]
def halfread():  # 반쯤 읽은 밤: 재즈 발라드 화음
    q = 60 / 57; C = chords('A2 G3 C4 E4 B4|D2 F#3 C4 E4 B4|G2 F#3 B3 D4 A4|C2 E3 B3 D4 G4|F#2 E3 A3 C4 E4|B1 D#3 A3 C4 F#4|E2 D3 G3 B3 F#4|E2 D3 G3 B3 E4')
    M = line('B4:1 C5:1 E5:2|D5:3 B4:1|A4:1 B4:1 D5:2|B4:4|C5:1 A4:1 E5:2|D#5:3 C5:1|B4:2 G4:2|E4:4'); M2 = line('G5:2 E5:2|F#5:3 E5:1|D5:2 B4:2|E5:4|C5:2 E5:2|F#5:1 D#5:1 B4:2|G4:1 B4:1 E5:2|B4:4')
    out, t = [], 0
    for r, (me, v) in enumerate([(None, 0), (M, .5), (M2, .52), (M, .48), (M2, .44), (None, 0)]):
        for i, c in enumerate(C if me else C[4:]):
            s = q * (1.08 if i % 8 == 7 else 1); out.append((t, c[0], 4 * s, .42)); inner = c[1:4] if me else c[1:]
            out += [(t + .06 + j * .03, k, 2.4 * s, .32) for j, k in enumerate(inner)] + [(t + 2.5 * s + j * .02, k, 1.4 * s, .24) for j, k in enumerate(inner)] + [(t + 2 * s, c[0] + 12, 1.9 * s, .26)]
            p = t + .03
            for k, d in (me[i] if me else []): out.append((p, k, d * s * 1.05, v)); p += d * s
            t += 4 * s
    return out + [(t + j * .14, m(k), 7, .3) for j, k in enumerate(['E2', 'B2', 'G3', 'D4', 'F#4', 'B4'])]
def bwv846():  # 바흐, 평균율 1권 전주곡 1번
    B = chords('C4 E4 G4 C5 E5|C4 D4 A4 D5 F5|B3 D4 G4 D5 F5|C4 E4 G4 C5 E5|C4 E4 A4 E5 A5|C4 D4 F#4 A4 D5|B3 D4 G4 D5 G5|B3 C4 E4 G4 C5|A3 C4 E4 G4 C5|D3 A3 D4 F#4 C5|G3 B3 D4 G4 B4|G3 Bb3 E4 G4 C#5|F3 A3 D4 A4 D5|F3 Ab3 D4 F4 B4|E3 G3 C4 G4 C5|E3 F3 A3 C4 F4|D3 F3 A3 C4 F4|G2 D3 G3 B3 F4|C3 E3 G3 C4 E4|C3 G3 Bb3 C4 E4|F2 F3 A3 C4 E4|F#2 C3 A3 C4 Eb4|Ab2 F3 B3 C4 D4|G2 F3 G3 B3 D4|G2 E3 G3 C4 E4|G2 D3 G3 C4 F4|G2 D3 G3 B3 F4|G2 Eb3 A3 C4 F#4|G2 E3 G3 C4 G4|G2 D3 G3 C4 F4|G2 D3 G3 B3 F4|C2 C3 G3 Bb3 E4')
    s, t, out = 60 / 66 / 4, 0, []
    for i, b in enumerate(B):
        sw = .4 + .1 * np.sin(np.pi * min(i, 22) / 14) if i < 22 else .4 + .012 * (i - 22)
        for h in range(2):
            for j, x in enumerate([0, 1, 2, 3, 4, 2, 3, 4]): out.append((t + j * s, b[x], (8 - j) * s, sw + (.05 if j == 0 else 0) - (.05 if h else 0)))
            t += 8 * s
    for low, rest in (('C2 C3', 'F3 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3'), ('C2 B2', 'G4 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4')):
        ks = low.split() + rest.split(); k = s
        for j, x in enumerate(ks): k = s * (1 + .02 * j if low == 'C2 B2' else 1); out.append((t, m(x), max(.5, (16 - j) * s) if j < 2 else 1.1, .42 - .004 * j)); t += k
    return out + [(t + j * .05, m(x), 5, .4) for j, x in enumerate(['C2', 'C3', 'E4', 'G4', 'C5'])]
ALL = dict(bookmark=(bookmark, 1300, .16), window=(window, 1200, .18), halfread=(halfread, 1200, .16), watermoon=(watermoon, 1150, .18), lastpage=(lastpage, 1100, .2), wtc1=(bwv846, 1400, .12))
for k in sys.argv[3:] or ALL: f, w, r = ALL[k]; render(k, f(), w, r)
