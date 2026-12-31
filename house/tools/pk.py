# 숫자 배열 묶음: 앞 값과의 차이 -> 바이트 줄 나누기 -> gzip -> base64 글자(json). 화면 쪽 js/load.js 가 푼다
import json, gzip, base64, os
import numpy as np
def _enc(a, k):
    a = np.ascontiguousarray(a); w = a.dtype.itemsize; n = a.size // k; q = a.reshape(n, k).T.astype(np.int64); d = np.diff(q, axis=1, prepend=0)
    if w == 4 and a.dtype.kind == 'f': raise ValueError('실수는 raw 로')
    m = 1 << (8 * w); d = ((d + m // 2) % m) - m // 2; z = np.where(d < 0, -2 * d - 1, 2 * d).astype({1: np.uint8, 2: np.uint16, 4: np.uint32}[w]); b = z.reshape(-1).view(np.uint8).reshape(-1, w); return b.T.tobytes()
T = {'uint8': 'u1', 'int8': 'i1', 'uint16': 'u2', 'int16': 'i2', 'uint32': 'u4', 'int32': 'i4', 'float32': 'f4'}
def pack(meta, arrays):
    """arrays: 이름 -> (배열, 묶음 수) ; 묶음 수 0이면 그대로"""
    h = dict(meta=meta, arr=[]); blob = b''
    for n, (a, k) in arrays.items():
        a = np.asarray(a); b = _enc(a, k) if k else a.tobytes(); h['arr'].append([n, T[a.dtype.name], int(a.size), k, len(blob), len(b)]); blob += b
    j = json.dumps(h, ensure_ascii=False, separators=(',', ':')).encode(); return len(j).to_bytes(4, 'little') + j + blob
def write(path, meta, arrays, quiet=False):
    b = gzip.compress(pack(meta, arrays), 9); s = base64.b64encode(b).decode(); open(path, 'w').write('"' + s + '"')
    if not quiet: print(os.path.basename(path), len(b) // 1024, 'KB (글자', len(s) // 1024, 'KB)')
    return len(b)
def quant(p, bits=16):
    """자리값을 상자 안의 정수로: (정수, 시작, 한 칸)"""
    lo, hi = p.min(0), p.max(0); s = np.maximum((hi - lo) / 65535, 1e-7); return np.round((p - lo) / s).astype(np.uint16), lo, s
def snorm(n): return np.clip(np.round(n * 127), -127, 127).astype(np.int8)
