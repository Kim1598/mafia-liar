// 자동차 차체 생성기: 단면 곡선을 이어 붙인 매끈한 차체 + 직접 그린 도장/램프 아틀라스 (모두 독자 디자인)
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, lerp } from './util.js';
import { canvas, ANISO } from './textures.js';
import { carPaint, mat, isLow } from './gfx.js';

// 단조 보간 대신 부드러운 캣멀롬 (비균일 간격)
function curve(keys, z) {
  const n = keys.length; if (z <= keys[0][0]) return keys[0]; if (z >= keys[n - 1][0]) return keys[n - 1];
  let i = 0; while (z > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], p = keys[i - 1] || a, q = keys[i + 2] || b, h = b[0] - a[0], t = (z - a[0]) / h, t2 = t * t, t3 = t2 * t, o = [z];
  for (let k = 1; k < a.length; k++) {
    let m0 = p === a ? (b[k] - a[k]) / h : (b[k] - p[k]) / (b[0] - p[0]), m1 = q === b ? (b[k] - a[k]) / h : (q[k] - a[k]) / (q[0] - a[0]);
    const s = (b[k] - a[k]) / h; if (Math.abs(s) < 1e-6) { m0 = m1 = 0; } else { m0 = clamp(m0 / s, 0, 3) * s; m1 = clamp(m1 / s, 0, 3) * s; }
    o[k] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m1;
  }
  return o;
}
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// 아틀라스 배치 (0~1): 옆면 / 윗면 / 앞면·뒷면 / 유리 캐노피
const AT = { side: [0, 0, 1, 0.26], top: [0, 0.26, 1, 0.56], front: [0, 0.56, 0.5, 0.78], rear: [0.5, 0.56, 1, 0.78], can: [0, 0.78, 0.94, 1], white: [0.97, 0.97], black: [0.97, 0.83] };
const HMAX = 1.5;

// D: { L, W, wb:[앞z, 뒤z], rw, arch, body:[[z, 하단반폭, 최대반폭, 최대높이, 어깨반폭, 어깨높이, 중앙높이, 하단높이]...], can:[[z,반폭,바닥,꼭대기]...], cap:[앞,뒤] }
export function bodyGeo(D, detail = 1) {
  const L = D.L, pos = [], nor = [], uv = [], idx = [], zF = L / 2 - D.cap[0], zR = -L / 2 + D.cap[1];
  const sec = (z, t) => { // t 0~1 옆면, 1~2 윗면
    const [, ws, wm, ym, wt, yt, yc, yb] = curve(D.body, z), k = D.k3 ?? 0.6;
    const P = [[ws - 0.03, yb - 0.12], [ws, yb], [wm, ym], [wt, yt], [wt * 0.66, yt + (yc - yt) * k], [0, yc], [-wt * 0.66, yt + (yc - yt) * k]];
    const s = clamp(t, 0, 2) * 2, i = Math.min(3, Math.floor(s)), u = s - i, c = [0, 1].map(j => cr(P[i][j], P[i + 1][j], P[i + 2][j], P[i + 3][j], u));
    return [Math.max(0, c[0]), c[1]];
  };
  const push = (x, y, z, n, u, v, R) => { pos.push(x, y, z); nor.push(...n); uv.push(R[0] + (R[2] - R[0]) * clamp(u, 0.002, 0.998), 1 - (R[1] + (R[3] - R[1]) * clamp(v, 0.004, 0.996))); return pos.length / 3 - 1; };
  const normAt = (z, t) => {
    const e = 0.02, a = sec(z - e, t), b = sec(z + e, t), t0 = Math.max(0, t - 0.03), t1 = Math.min(2, t + 0.03), c = sec(z, t0), d = sec(z, t1);
    const zx = b[0] - a[0], zy = b[1] - a[1], zz = 2 * e, tx = d[0] - c[0], ty = d[1] - c[1];
    // z방향 × t방향
    let nx = zy * 0 - zz * ty, ny = zz * tx - zx * 0, nz = zx * ty - zy * tx; const l = -(Math.hypot(nx, ny, nz) || 1); return [nx / l, ny / l, nz / l];
  };
  // 단면 위치 목록
  const zs = []; const nz = Math.round(30 * detail); for (let i = 0; i <= nz; i++) zs.push(lerp(zR, zF, i / nz));
  const R = D.arch, tiny = detail < 0.2, na = Math.max(tiny ? 4 : 5, Math.round(12 * detail)); let st = zs.filter(z => !D.wb.some(w => Math.abs(z - w) < R + 0.02)).map(z => ({ z, a: null }));
  for (const w of D.wb) { st.push({ z: w - R, a: null, e: -1 }, { z: w + R, a: null, e: 1 }); for (let k = 0; k <= na; k++) { const th = Math.PI * k / na; st.push({ z: w - R * Math.cos(th), a: D.rw + 0.02 + R * Math.sin(th), e: 0 }); } }
  st.sort((a, b) => a.z - b.z || (a.z < (D.wb.find(w => Math.abs(a.z - w) < R + 0.01) ?? 0) ? (a.a === null ? -1 : 1) - (b.a === null ? -1 : 1) : (b.a === null ? -1 : 1) - (a.a === null ? -1 : 1)));
  const ns = Math.max(tiny ? 2 : 4, Math.round(9 * detail)), nt = Math.max(tiny ? 2 : 4, Math.round(9 * detail));
  const grid = [];
  for (const s of st) {
    let t0 = 0; if (s.a !== null) { let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (sec(s.z, m)[1] < s.a) lo = m; else hi = m; } t0 = Math.min(0.97, hi); }
    const row = [[], []];
    for (let j = 0; j <= ns; j++) { const t = lerp(t0, 1, j / ns), [x, y] = sec(s.z, t); row[0].push([x, y, s.z, normAt(s.z, t), s.z / L + 0.5, 1 - y / HMAX]); }
    for (let j = 0; j <= nt; j++) { const t = 1 + j / nt, [x, y] = sec(s.z, t); row[1].push([x, y, s.z, normAt(s.z, t), s.z / L + 0.5, x / (D.W / 2)]); }
    grid.push(row);
  }
  for (const sx of [1, -1]) for (const [part, reg, nn] of [[0, AT.side, ns], [1, AT.top, nt]]) {
    const ids = grid.map(row => row[part].map(([x, y, z, n, u, v]) => push(x * sx, y, z, [n[0] * sx, n[1], n[2]], u, v, reg)));
    for (let i = 0; i + 1 < ids.length; i++) { if (grid[i][0][0][2] === grid[i + 1][0][0][2]) continue; for (let j = 0; j < nn; j++) { const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1]; if (sx > 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); } }
  }
  // 앞뒤 마감 (둥근 코/꼬리)
  for (const [z0, dir, d, reg] of [[zF, 1, D.cap[0], AT.front], [zR, -1, D.cap[1], AT.rear]]) {
    const N = Math.round(16 * detail) + (tiny ? 2 : 4), K = Math.max(tiny ? 2 : 3, Math.round(6 * detail)), out = []; for (let j = 0; j <= N; j++) out.push(sec(z0, j / N * 2));
    const yc0 = out[0][1], ycT = out[N][1], cy = (yc0 + ycT) / 2, p = dir > 0 ? D.nose ?? 0.75 : D.tail ?? 0.5;
    const P = (k, j) => { const a = k / K * Math.PI / 2, f = Math.pow(Math.cos(a), dir > 0 ? 0.8 : 0.55), [x, y] = out[j], xx = x * f, bow = Math.pow(1 - Math.abs(xx) / (D.W / 2), 0.7); return [xx, cy + (y - cy) * f, z0 + dir * d * Math.pow(Math.sin(a), p) * (0.62 + 0.38 * bow)]; };
    const ids = [[], []];
    for (let s = 0; s < 2; s++) { const sx = s ? -1 : 1; for (let k = 0; k <= K; k++) { const r = []; for (let j = 0; j <= N; j++) { const q = P(k, j), q1 = P(Math.min(K, k + 0.4), j), q0 = P(Math.max(0, k - 0.4), j), j1 = P(k, Math.min(N, j + 1)), j0 = P(k, Math.max(0, j - 1)); const u = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]], v = [j1[0] - j0[0], j1[1] - j0[1], j1[2] - j0[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); if (l < 1e-6 || k === K) n = [0, 0, dir]; else { n = n.map(e => e / l); if (n[2] * dir < 0) n = n.map(e => -e); if (k === 0) { const b = normAt(z0, j / N * 2); n = n.map((e, i) => e * 0.35 + b[i] * 0.65); const m = Math.hypot(...n); n = n.map(e => e / m); } } r.push(push(q[0] * sx, q[1], q[2], [n[0] * sx, n[1], n[2]], q[0] / (D.W / 2), 1 - q[1] / 1.1, reg)); } ids[s].push(r); } }
    for (let s = 0; s < 2; s++) for (let k = 0; k < K; k++) for (let j = 0; j < N; j++) { const a = ids[s][k][j], b = ids[s][k + 1][j], c = ids[s][k + 1][j + 1], e = ids[s][k][j + 1]; if ((dir > 0) === (s === 0)) idx.push(a, c, b, a, e, c); else idx.push(a, b, c, a, c, e); }
    // 바닥 틈 막기
    for (let s = 0; s < 2; s++) { const sx = s ? -1 : 1, c = push(0, yc0, z0, [0, -1, 0], 0.5, 0.99, reg); for (let k = 0; k < K; k++) { const a = ids[s][k][0], b = ids[s][k + 1][0]; if ((dir > 0) === (sx > 0)) idx.push(c, a, b); else idx.push(c, b, a); } }
  }
  // 캐노피 (앞유리~지붕~뒷유리)
  if (D.can) {
    const C = D.can, z0 = C[0][0], z1 = C[C.length - 1][0], nc = Math.round(26 * detail), na2 = Math.round(12 * detail) + 2, e1 = D.ce1 ?? 0.62, e2 = D.ce2 ?? 0.8, tb = D.tumble ?? 0.2;
    const S = (z, a) => { const [, w, b, h] = curve(C, z), sn = Math.pow(Math.sin(a), e2); return [w * Math.pow(Math.max(0, Math.cos(a)), e1) * (1 - tb * sn), b + Math.max(0, h - b) * sn, z]; };
    for (const sx of [1, -1]) {
      const ids = [];
      for (let i = 0; i <= nc; i++) { const f = i / nc, z = lerp(z0, z1, f), r = []; for (let j = 0; j <= na2; j++) { const a = Math.PI / 2 * j / na2, q = S(z, a), zA = S(Math.max(z0, z - 0.03), a), zB = S(Math.min(z1, z + 0.03), a), a0 = S(z, Math.max(0.02, a - 0.06)), a1 = S(z, Math.min(Math.PI / 2, a + 0.06)); const u = [zB[0] - zA[0], zB[1] - zA[1], zB[2] - zA[2]], v = [a1[0] - a0[0], a1[1] - a0[1], 0]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = -(Math.hypot(...n) || 1); n = n.map(e => e / l); if (j === na2) n[0] = 0; r.push(push(q[0] * sx, q[1], q[2], [n[0] * sx, n[1], n[2]], f, 1 - j / na2, AT.can)); } ids.push(r); }
      for (let i = 0; i < nc; i++) for (let j = 0; j < na2; j++) { const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1]; if (sx > 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// ───────── 아틀라스 그리기 ─────────
// 디자인 함수에서 쓰는 도구: 각 영역의 실제 치수(m)로 그린다
export function atlas(D, S = 1024) {
  const c = canvas(S, S), g = c.getContext('2d'), lc = canvas(S >> 1, S >> 1), l = lc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); l.fillStyle = '#000'; l.fillRect(0, 0, S, S);
  g.fillStyle = '#0a0a0b'; g.fillRect(S * 0.945, S * 0.785, S * 0.055, S * 0.12);
  const reg = (R, fx, fy) => {
    const q = (G, k) => (pts, col, { line = 0, close = true, sm = false } = {}) => {
      G.save(); G.beginPath(); G.rect(R[0] * S * k, R[1] * S * k, (R[2] - R[0]) * S * k, (R[3] - R[1]) * S * k); G.clip(); G.beginPath();
      const P = pts.map(([a, b]) => [(R[0] + (R[2] - R[0]) * fx(a)) * S * k, (R[1] + (R[3] - R[1]) * fy(b)) * S * k]);
      if (sm) { P.forEach((p, i) => { const n = P[(i + 1) % P.length]; if (i === 0) G.moveTo((p[0] + n[0]) / 2, (p[1] + n[1]) / 2); else if (i < P.length || close) G.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2); }); if (close) { const p = P[0], n = P[1]; G.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2); } }
      else P.forEach((p, i) => (i ? G.lineTo(p[0], p[1]) : G.moveTo(p[0], p[1])));
      if (close) G.closePath(); if (line) { G.strokeStyle = col; G.lineWidth = line * k; G.lineJoin = 'round'; G.lineCap = 'round'; G.stroke(); } else { G.fillStyle = col; G.fill(); } G.restore();
    };
    return { p: q(g, 1), l: q(l, 0.5) };
  };
  const T = { g, side: reg(AT.side, z => z / D.L + 0.5, y => 1 - y / HMAX), top: reg(AT.top, z => z / D.L + 0.5, x => x / (D.W / 2)), front: reg(AT.front, x => x / (D.W / 2), y => 1 - y / 1.1), rear: reg(AT.rear, x => x / (D.W / 2), y => 1 - y / 1.1), can: reg(AT.can, f => f, v => 1 - v) };
  D.paint(T, D);
  const mk = (cv, sr) => { const t = new THREE.CanvasTexture(cv); if (sr) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t; };
  return { map: mk(c, true), lm: mk(lc, false) };
}
const GAP = 'rgba(0,0,0,.62)', BLK = '#08090a', GLS = '#050607', RED = '#4a0506', LMP = '#2a3036';
const HL = '#ff0000', BL = '#00ff00', SG = '#0000ff', BS = '#00ffff';

// 공통: 문 이음새
const door = (T, z0, z1, y0, y1, k = 0.05) => { T.side.p([[z0, y0], [z0 - k, y1], [z1 + k, y1], [z1, y0 + 0.06], [z1 - 0.06, y0]], GAP, { line: 2.6 }); T.side.p([[z0 + 0.14, y1 - 0.1], [z0 + 0.34, y1 - 0.09]], 'rgba(0,0,0,.5)', { line: 7, close: false }); };

// ───────── 디자인 ─────────
// body: z, 하단반폭, 최대반폭, 최대폭높이, 어깨반폭, 어깨높이, 중앙높이, 하단높이
export const DESIGNS = {
  sedan: {
    L: 4.72, W: 1.84, wb: [1.4, -1.38], rw: 0.33, arch: 0.375, cap: [0.3, 0.24], nose: 0.6, tail: 0.45, k3: 0.7, tumble: 0.17, ce1: 0.5, ce2: 0.72,
    body: [[-2.36, 0.74, 0.83, 0.55, 0.74, 0.86, 0.95, 0.3], [-1.9, 0.82, 0.91, 0.56, 0.8, 0.93, 1.01, 0.22], [-1.38, 0.85, 0.92, 0.6, 0.83, 0.94, 1.02, 0.2], [0, 0.86, 0.905, 0.58, 0.84, 0.9, 0.99, 0.2], [0.9, 0.86, 0.905, 0.58, 0.83, 0.88, 0.98, 0.2], [1.4, 0.84, 0.92, 0.6, 0.8, 0.84, 0.92, 0.2], [2.0, 0.78, 0.87, 0.52, 0.72, 0.74, 0.8, 0.2], [2.36, 0.68, 0.78, 0.46, 0.62, 0.62, 0.66, 0.22]],
    can: [[-1.98, 0.62, 0.93, 0.95], [-1.45, 0.78, 0.9, 1.2], [-0.85, 0.82, 0.88, 1.41], [-0.3, 0.83, 0.87, 1.46], [0.25, 0.83, 0.86, 1.41], [0.75, 0.81, 0.86, 1.16], [1.15, 0.74, 0.86, 0.9]],
    paint(T) {
      door(T, -0.1, 0.92, 0.3, 0.92); door(T, -1.02, -0.12, 0.3, 0.92); T.side.p([[-2.3, 0.3], [2.3, 0.26], [2.3, 0.14], [-2.3, 0.14]], BLK); T.side.p([[-1.9, 0.72], [1.9, 0.64]], 'rgba(0,0,0,.18)', { line: 5, close: false });
      // 유리: u 0=뒤 1=앞, v 0=허리 1=지붕중앙
      T.can.p([[0.03, 0.62], [0.05, 1], [0.3, 1], [0.34, 0.72], [0.27, 0.62]], GLS); T.can.p([[0.7, 1], [0.66, 0.72], [0.74, 0.63], [0.985, 0.5], [0.99, 1]], GLS);
      T.can.p([[0.2, 0.1], [0.3, 0.53], [0.42, 0.62], [0.62, 0.62], [0.75, 0.48], [0.93, 0.1]], GLS); T.can.p([[0.5, 0.05], [0.5, 0.65]], '#0c0d0e', { line: 13, close: false });
      // 앞/뒤
      T.front.p([[0, 0.62], [0.5, 0.6], [0.44, 0.44], [0, 0.42]], BLK); for (let y = 0.46; y < 0.6; y += 0.035) T.front.p([[0, y], [0.5, y]], '#5b6166', { line: 2, close: false }); T.front.p([[0, 0.36], [0.62, 0.36], [0.7, 0.24], [0, 0.22]], BLK);
      for (const q of ['p', 'l']) { T.front[q]([[0.52, 0.66], [0.9, 0.7], [0.9, 0.58], [0.54, 0.56]], q === 'p' ? LMP : HL); T.top[q]([[2.36, 0.52], [1.98, 0.72], [1.98, 0.92], [2.36, 0.92]], q === 'p' ? LMP : '#a00000'); T.side[q]([[2.36, 0.72], [1.9, 0.76], [1.98, 0.6], [2.36, 0.56]], q === 'p' ? LMP : '#a00000');
        T.rear[q]([[0.36, 0.9], [0.92, 0.93], [0.92, 0.72], [0.42, 0.74]], q === 'p' ? RED : BL); T.side[q]([[-2.36, 0.92], [-1.98, 0.9], [-2.05, 0.75], [-2.36, 0.72]], q === 'p' ? RED : BL); T.rear[q]([[0.56, 0.86], [0.8, 0.87], [0.8, 0.79], [0.58, 0.79]], q === 'p' ? '#5a2a08' : BS); }
      T.front.l([[0.78, 0.675], [0.9, 0.69], [0.9, 0.6], [0.78, 0.6]], SG); T.rear.p([[0, 0.4], [0.8, 0.4], [0.8, 0.2], [0, 0.2]], BLK); T.rear.p([[0, 0.72], [0.27, 0.72], [0.27, 0.6], [0, 0.6]], '#e8e8e2'); T.top.p([[-1.78, 0], [-1.78, 0.75], [-2.3, 0.75]], GAP, { line: 2.5, close: false }); T.top.p([[1.05, 0.76], [2.1, 0.6], [2.2, 0]], GAP, { line: 2.5, close: false });
    },
  },
  suv: {
    L: 4.7, W: 1.9, wb: [1.4, -1.38], rw: 0.37, arch: 0.425, cap: [0.24, 0.16], nose: 0.5, tail: 0.35, k3: 0.7, tumble: 0.14, ce1: 0.42, ce2: 0.6,
    body: [[-2.35, 0.78, 0.86, 0.6, 0.8, 1.02, 1.08, 0.36], [-1.9, 0.85, 0.94, 0.62, 0.86, 1.07, 1.12, 0.28], [-1.38, 0.88, 0.95, 0.66, 0.87, 1.07, 1.13, 0.26], [0, 0.88, 0.93, 0.62, 0.87, 1.04, 1.12, 0.26], [1.0, 0.88, 0.93, 0.62, 0.86, 1.02, 1.11, 0.26], [1.4, 0.86, 0.95, 0.66, 0.84, 1.0, 1.07, 0.26], [2.0, 0.82, 0.91, 0.6, 0.78, 0.93, 0.99, 0.26], [2.35, 0.72, 0.84, 0.55, 0.7, 0.82, 0.86, 0.3]],
    can: [[-2.3, 0.72, 1.02, 1.2], [-2.0, 0.82, 1.02, 1.6], [-1.5, 0.86, 1.02, 1.72], [-0.4, 0.86, 1.01, 1.75], [0.35, 0.86, 1.0, 1.69], [0.85, 0.83, 1.0, 1.38], [1.25, 0.76, 1.0, 1.04]],
    paint(T) {
      door(T, -0.1, 0.98, 0.36, 1.06); door(T, -1.02, -0.12, 0.36, 1.06); T.side.p([[-2.35, 0.44], [2.35, 0.42], [2.35, 0.2], [-2.35, 0.2]], BLK);
      T.can.p([[0.01, 0.6], [0.02, 1], [0.12, 1], [0.14, 0.7]], GLS); T.can.p([[0.78, 1], [0.75, 0.7], [0.82, 0.6], [0.985, 0.5], [0.99, 1]], GLS); T.can.p([[0.12, 0.1], [0.16, 0.5], [0.3, 0.58], [0.7, 0.58], [0.82, 0.44], [0.95, 0.1]], GLS); for (const u of [0.27, 0.53]) T.can.p([[u, 0.05], [u, 0.6]], '#0c0d0e', { line: 14, close: false });
      T.front.p([[0, 0.8], [0.5, 0.78], [0.46, 0.54], [0, 0.52]], BLK); for (let x = 0.03; x < 0.5; x += 0.06) T.front.p([[x, 0.55], [x, 0.78]], '#71777c', { line: 3, close: false }); T.front.p([[0, 0.46], [0.7, 0.46], [0.75, 0.3], [0, 0.28]], BLK);
      for (const q of ['p', 'l']) { T.front[q]([[0.5, 0.86], [0.93, 0.88], [0.93, 0.76], [0.54, 0.75]], q === 'p' ? LMP : HL); T.side[q]([[2.35, 0.9], [1.95, 0.92], [2.0, 0.78], [2.35, 0.74]], q === 'p' ? LMP : '#a00000'); T.rear[q]([[0.6, 1.06], [0.95, 1.06], [0.95, 0.78], [0.66, 0.8]], q === 'p' ? RED : BL); T.side[q]([[-2.35, 1.06], [-2.05, 1.04], [-2.05, 0.82], [-2.35, 0.8]], q === 'p' ? RED : BL); T.rear[q]([[0.7, 0.9], [0.9, 0.9], [0.9, 0.82], [0.72, 0.82]], q === 'p' ? '#5a2a08' : BS); }
      T.front.l([[0.8, 0.86], [0.93, 0.87], [0.93, 0.78], [0.8, 0.78]], SG); T.rear.p([[0, 0.5], [0.85, 0.5], [0.85, 0.3], [0, 0.3]], BLK); T.rear.p([[0, 0.8], [0.27, 0.8], [0.27, 0.68], [0, 0.68]], '#e8e8e2'); T.top.p([[1.15, 0.8], [2.1, 0.68], [2.2, 0]], GAP, { line: 2.5, close: false });
    },
  },
  hatch: {
    L: 4.05, W: 1.76, wb: [1.25, -1.25], rw: 0.31, arch: 0.36, cap: [0.26, 0.16], nose: 0.55, tail: 0.38, k3: 0.7, tumble: 0.17, ce1: 0.46, ce2: 0.66,
    body: [[-2.02, 0.72, 0.8, 0.55, 0.74, 0.9, 0.97, 0.3], [-1.65, 0.8, 0.87, 0.57, 0.79, 0.95, 1.01, 0.22], [-1.25, 0.82, 0.88, 0.6, 0.8, 0.95, 1.02, 0.2], [0, 0.82, 0.86, 0.58, 0.8, 0.91, 0.99, 0.2], [0.8, 0.82, 0.86, 0.58, 0.79, 0.89, 0.98, 0.2], [1.25, 0.8, 0.88, 0.6, 0.76, 0.86, 0.94, 0.2], [1.72, 0.74, 0.83, 0.52, 0.69, 0.77, 0.83, 0.2], [2.02, 0.64, 0.74, 0.46, 0.6, 0.65, 0.69, 0.22]],
    can: [[-1.96, 0.66, 0.92, 1.04], [-1.7, 0.75, 0.92, 1.33], [-1.2, 0.79, 0.9, 1.47], [-0.4, 0.8, 0.88, 1.5], [0.15, 0.8, 0.87, 1.44], [0.65, 0.77, 0.87, 1.16], [1.0, 0.7, 0.87, 0.92]],
    paint(T) { DESIGNS.sedan.paint({ ...T, side: { p() {}, l() {} }, top: { p() {}, l() {} }, can: { p() {}, l() {} } }); door(T, -0.55, 0.82, 0.3, 0.92); T.side.p([[-2, 0.3], [2, 0.26], [2, 0.14], [-2, 0.14]], BLK);
      T.can.p([[0.02, 0.62], [0.03, 1], [0.17, 1], [0.18, 0.7]], GLS); T.can.p([[0.74, 1], [0.7, 0.7], [0.78, 0.6], [0.985, 0.5], [0.99, 1]], GLS); T.can.p([[0.16, 0.1], [0.2, 0.52], [0.34, 0.6], [0.66, 0.6], [0.78, 0.46], [0.94, 0.1]], GLS); T.can.p([[0.46, 0.05], [0.46, 0.62]], '#0c0d0e', { line: 13, close: false });
      for (const q of ['p', 'l']) { T.side[q]([[2.02, 0.74], [1.62, 0.77], [1.7, 0.6], [2.02, 0.56]], q === 'p' ? LMP : '#a00000'); T.side[q]([[-2.02, 0.94], [-1.74, 0.92], [-1.8, 0.75], [-2.02, 0.72]], q === 'p' ? RED : BL); } T.top.p([[0.95, 0.72], [1.8, 0.58], [1.9, 0]], GAP, { line: 2.5, close: false }); },
  },
  // 아케론 V10: 미드십 쐐기형
  acheron: {
    L: 4.52, W: 1.96, wb: [1.33, -1.3], rw: 0.345, arch: 0.385, cap: [0.34, 0.16], nose: 0.95, tail: 0.4, k3: 0.85, tumble: 0.24, ce1: 0.6, ce2: 0.85,
    body: [[-2.26, 0.74, 0.88, 0.62, 0.78, 0.86, 0.9, 0.36], [-1.85, 0.86, 0.96, 0.62, 0.84, 0.95, 0.97, 0.2], [-1.3, 0.9, 0.98, 0.62, 0.84, 0.97, 0.97, 0.13], [-0.6, 0.9, 0.95, 0.52, 0.8, 0.86, 0.92, 0.12], [0.2, 0.9, 0.93, 0.42, 0.76, 0.74, 0.82, 0.12], [0.9, 0.88, 0.94, 0.5, 0.76, 0.76, 0.7, 0.12], [1.33, 0.86, 0.96, 0.54, 0.76, 0.78, 0.62, 0.12], [1.85, 0.8, 0.9, 0.42, 0.68, 0.6, 0.5, 0.12], [2.26, 0.7, 0.8, 0.32, 0.56, 0.42, 0.4, 0.13]],
    can: [[-1.95, 0.42, 0.88, 0.97], [-1.3, 0.56, 0.82, 1.04], [-0.65, 0.68, 0.76, 1.13], [-0.15, 0.72, 0.7, 1.16], [0.35, 0.73, 0.68, 1.06], [0.85, 0.7, 0.64, 0.86], [1.42, 0.56, 0.58, 0.62]],
    paint(T) {
      T.side.p([[-0.42, 0.2], [-0.22, 0.78], [0.86, 0.72], [1.0, 0.24], [0.8, 0.16]], GAP, { line: 2.6 });
      T.side.p([[-1.02, 0.3], [-0.5, 0.36], [-0.28, 0.74], [-0.78, 0.86], [-0.98, 0.72]], BLK); T.side.p([[-0.98, 0.34], [-0.62, 0.38], [-0.46, 0.66], [-0.76, 0.74]], '#15181a', { line: 8 });
      T.side.p([[-2.26, 0.2], [2.26, 0.17], [2.26, 0.05], [-2.26, 0.05]], BLK); T.side.p([[0.9, 0.2], [0.98, 0.5], [0.93, 0.2]], BLK);
      T.can.p([[0.52, 1], [0.5, 0.74], [0.6, 0.66], [0.97, 0.42], [0.99, 1]], GLS, {}); T.can.p([[0.36, 0.12], [0.44, 0.56], [0.55, 0.6], [0.68, 0.5], [0.9, 0.12]], GLS); T.can.p([[0.02, 1], [0.03, 0.55], [0.3, 0.6], [0.34, 1]], '#0b0c0d'); for (let u = 0.07; u < 0.33; u += 0.052) T.can.p([[u, 1], [u - 0.01, 0.6]], '#fff', { line: 9, close: false });
      T.top.p([[2.1, 0], [1.5, 0.1], [1.42, 0.34], [1.72, 0.42], [2.1, 0.36]], GAP, { line: 2.4 }); T.top.p([[1.62, 0.16], [1.5, 0.34], [1.72, 0.32]], BLK);
      for (const q of ['p', 'l']) { T.top[q]([[2.2, 0.54], [1.66, 0.7], [1.5, 0.84], [1.72, 0.86], [2.2, 0.72]], q === 'p' ? '#101316' : '#100000'); T.top[q]([[2.18, 0.6], [1.7, 0.75], [1.62, 0.82], [1.75, 0.8], [2.18, 0.67]], q === 'p' ? '#b9c2c9' : HL); T.side[q]([[2.1, 0.5], [1.55, 0.7], [1.6, 0.66], [2.1, 0.45]], q === 'p' ? '#b9c2c9' : HL);
        T.rear[q]([[0.12, 0.85], [0.95, 0.86], [0.95, 0.8], [0.7, 0.79], [0.14, 0.81]], q === 'p' ? RED : BL); T.rear[q]([[0.72, 0.84], [0.92, 0.85], [0.92, 0.82], [0.72, 0.81]], q === 'p' ? '#5a2a08' : BS); T.side[q]([[-2.26, 0.86], [-2.05, 0.85], [-2.05, 0.8], [-2.26, 0.79]], q === 'p' ? RED : BL); }
      T.top.l([[1.72, 0.83], [1.6, 0.86], [1.7, 0.86]], SG); T.front.l([[0.78, 0.44], [0.93, 0.46], [0.93, 0.42], [0.78, 0.4]], SG);
      T.front.p([[0.3, 0.36], [0.9, 0.42], [0.86, 0.16], [0.42, 0.15]], BLK); T.front.p([[0, 0.26], [0.28, 0.24], [0.3, 0.14], [0, 0.13]], BLK); T.front.p([[0.56, 0.4], [0.62, 0.16]], '#fff', { line: 8, close: false });
      T.rear.p([[0, 0.77], [0.9, 0.77], [0.86, 0.5], [0, 0.52]], BLK); for (let y = 0.55; y < 0.76; y += 0.04) T.rear.p([[0, y], [0.86, y]], '#25292d', { line: 3, close: false }); T.rear.p([[0, 0.42], [0.8, 0.42], [0.86, 0.2], [0, 0.2]], BLK);
    },
    extra: { wing: null, splitter: 1, diffuser: 1, exhaust: [[0.16, 0.47, 0.055], [0.3, 0.47, 0.055]], mirror: [0.62, 0.8] },
  },
  // 그란티노 GT: 긴 보닛의 프런트 엔진 그랜드 투어러
  grantino: {
    L: 4.7, W: 1.95, wb: [1.42, -1.33], rw: 0.355, arch: 0.4, cap: [0.3, 0.2], nose: 0.8, tail: 0.5, k3: 0.75, tumble: 0.22, ce1: 0.55, ce2: 0.8,
    body: [[-2.35, 0.7, 0.84, 0.62, 0.72, 0.88, 0.95, 0.34], [-1.9, 0.84, 0.95, 0.64, 0.82, 0.97, 1.0, 0.2], [-1.33, 0.88, 0.975, 0.66, 0.84, 0.99, 0.99, 0.14], [-0.5, 0.88, 0.92, 0.52, 0.8, 0.88, 0.94, 0.13], [0.4, 0.88, 0.915, 0.48, 0.79, 0.83, 0.92, 0.13], [1.0, 0.87, 0.94, 0.55, 0.78, 0.84, 0.88, 0.13], [1.42, 0.86, 0.965, 0.6, 0.77, 0.85, 0.84, 0.13], [2.0, 0.78, 0.88, 0.48, 0.68, 0.68, 0.7, 0.13], [2.35, 0.66, 0.76, 0.38, 0.55, 0.5, 0.52, 0.15]],
    can: [[-2.0, 0.5, 0.92, 0.98], [-1.5, 0.66, 0.9, 1.1], [-0.95, 0.74, 0.88, 1.22], [-0.45, 0.76, 0.85, 1.27], [0.0, 0.76, 0.83, 1.22], [0.45, 0.74, 0.84, 1.02], [0.82, 0.66, 0.85, 0.9]],
    paint(T) {
      T.side.p([[-0.5, 0.22], [-0.42, 0.86], [0.72, 0.82], [0.84, 0.3], [0.7, 0.2]], GAP, { line: 2.6 }); T.side.p([[-0.38, 0.72], [-0.2, 0.725]], 'rgba(0,0,0,.6)', { line: 7, close: false }); T.side.p([[-2.35, 0.21], [2.35, 0.19], [2.35, 0.05], [-2.35, 0.05]], BLK);
      T.side.p([[0.82, 0.38], [0.98, 0.72], [0.9, 0.74], [0.74, 0.42]], BLK); T.side.p([[-1.9, 0.62], [-0.9, 0.5], [0.7, 0.44]], 'rgba(0,0,0,.22)', { line: 6, close: false });
      T.can.p([[0.66, 1], [0.62, 0.7], [0.72, 0.62], [0.97, 0.42], [0.985, 1]], GLS); T.can.p([[0.27, 0.14], [0.4, 0.55], [0.55, 0.62], [0.7, 0.54], [0.9, 0.12]], GLS); T.can.p([[0.04, 1], [0.06, 0.66], [0.32, 0.72], [0.36, 1]], GLS);
      T.top.p([[2.28, 0], [2.1, 0.42], [1.2, 0.62], [0.9, 0.62]], GAP, { line: 2.4, close: false }); for (const z of [1.15, 1.28, 1.41]) T.top.p([[z, 0.24], [z - 0.05, 0.4], [z + 0.03, 0.4], [z + 0.08, 0.24]], BLK); T.top.p([[2.2, 0.06], [1.0, 0.09]], 'rgba(0,0,0,.2)', { line: 5, close: false });
      for (const q of ['p', 'l']) { T.top[q]([[2.18, 0.56], [1.78, 0.72], [1.56, 0.86], [1.8, 0.9], [2.18, 0.76]], q === 'p' ? '#12161a' : '#100000'); T.top[q]([[2.12, 0.62], [1.72, 0.8], [1.8, 0.86], [2.12, 0.71]], q === 'p' ? '#c3cbd1' : HL); T.side[q]([[2.2, 0.56], [1.66, 0.76], [1.75, 0.69], [2.2, 0.5]], q === 'p' ? '#c3cbd1' : HL);
        for (const x of [0.52, 0.72]) T.rear[q](Array.from({ length: 16 }, (_, i) => [x + 0.075 * Math.cos(i * 0.3927), 0.83 + 0.075 * Math.sin(i * 0.3927)]), q === 'p' ? RED : BL); T.rear[q](Array.from({ length: 12 }, (_, i) => [0.72 + 0.03 * Math.cos(i * 0.5236), 0.83 + 0.03 * Math.sin(i * 0.5236)]), q === 'p' ? '#5a2a08' : BS); }
      T.top.l([[1.72, 0.84], [1.6, 0.87], [1.78, 0.89]], SG); T.front.l([[0.76, 0.52], [0.9, 0.55], [0.9, 0.5], [0.76, 0.48]], SG);
      T.front.p([[0, 0.5], [0.52, 0.46], [0.6, 0.3], [0.5, 0.2], [0, 0.18]], BLK, { sm: false }); for (let y = 0.22; y < 0.48; y += 0.045) T.front.p([[0, y], [0.55, y]], '#4a5056', { line: 2.5, close: false }); T.front.p([[0.68, 0.32], [0.88, 0.36], [0.86, 0.2], [0.7, 0.18]], BLK);
      T.rear.p([[0, 0.42], [0.8, 0.44], [0.84, 0.2], [0, 0.2]], BLK); T.rear.p([[0, 0.7], [0.27, 0.7], [0.27, 0.58], [0, 0.58]], '#e8e8e2');
    },
    extra: { splitter: 0.6, diffuser: 1, exhaust: [[0.5, 0.33, 0.055], [0.64, 0.33, 0.055]], mirror: [0.55, 0.92] },
  },
  // 세라핀 RS: 짧고 둥근 리어 엔진 쿠페
  seraphin: {
    L: 4.42, W: 1.88, wb: [1.28, -1.17], rw: 0.345, arch: 0.385, cap: [0.3, 0.22], nose: 0.7, tail: 0.6, k3: 0.6, tumble: 0.2, ce1: 0.58, ce2: 0.82,
    body: [[-2.21, 0.68, 0.84, 0.6, 0.7, 0.82, 0.86, 0.34], [-1.75, 0.82, 0.93, 0.62, 0.8, 0.93, 0.95, 0.2], [-1.17, 0.86, 0.94, 0.66, 0.8, 0.96, 0.98, 0.15], [-0.4, 0.84, 0.88, 0.52, 0.76, 0.85, 0.94, 0.14], [0.4, 0.84, 0.88, 0.5, 0.75, 0.82, 0.88, 0.14], [0.9, 0.83, 0.9, 0.56, 0.75, 0.85, 0.8, 0.14], [1.28, 0.82, 0.92, 0.6, 0.76, 0.87, 0.74, 0.14], [1.8, 0.74, 0.85, 0.5, 0.68, 0.73, 0.62, 0.14], [2.21, 0.62, 0.74, 0.4, 0.55, 0.52, 0.5, 0.15]],
    can: [[-2.0, 0.44, 0.86, 0.9], [-1.4, 0.6, 0.86, 1.06], [-0.8, 0.71, 0.84, 1.21], [-0.25, 0.74, 0.82, 1.28], [0.2, 0.74, 0.8, 1.24], [0.62, 0.72, 0.8, 1.04], [1.05, 0.64, 0.79, 0.82]],
    paint(T) {
      T.side.p([[-0.42, 0.22], [-0.36, 0.84], [0.68, 0.8], [0.78, 0.3], [0.66, 0.2]], GAP, { line: 2.6 }); T.side.p([[-0.32, 0.72], [-0.14, 0.72]], 'rgba(0,0,0,.6)', { line: 7, close: false }); T.side.p([[-2.2, 0.21], [2.2, 0.19], [2.2, 0.05], [-2.2, 0.05]], BLK); T.side.p([[-0.78, 0.5], [-0.62, 0.78], [-0.54, 0.76], [-0.66, 0.5]], BLK);
      T.can.p([[0.64, 1], [0.61, 0.72], [0.7, 0.63], [0.97, 0.45], [0.985, 1]], GLS); T.can.p([[0.27, 0.16], [0.4, 0.57], [0.54, 0.63], [0.69, 0.55], [0.91, 0.12]], GLS); T.can.p([[0.24, 1], [0.25, 0.72], [0.4, 0.76], [0.43, 1]], GLS); for (let u = 0.06; u < 0.21; u += 0.03) T.can.p([[u, 1], [u, 0.62]], BLK, { line: 9, close: false });
      T.top.p([[2.1, 0], [1.95, 0.44], [1.1, 0.6]], GAP, { line: 2.4, close: false });
      const cir = (z, x, a, b) => Array.from({ length: 20 }, (_, i) => [z + a * Math.cos(i * 0.31416), x + b * Math.sin(i * 0.31416)]);
      for (const q of ['p', 'l']) { T.top[q](cir(1.86, 0.62, 0.19, 0.125), q === 'p' ? '#14181c' : '#100000'); T.top[q](cir(1.86, 0.62, 0.15, 0.095), q === 'p' ? '#cfd6db' : HL); T.side[q]([[-2.21, 0.8], [-1.95, 0.8], [-1.95, 0.76], [-2.21, 0.75]], q === 'p' ? RED : BL); T.rear[q]([[0, 0.8], [0.9, 0.8], [0.9, 0.745], [0, 0.755]], q === 'p' ? RED : BL); T.rear[q]([[0.68, 0.79], [0.88, 0.79], [0.88, 0.76], [0.68, 0.76]], q === 'p' ? '#5a2a08' : BS); }
      T.front.l([[0.62, 0.43], [0.86, 0.46], [0.86, 0.42], [0.62, 0.39]], SG); T.front.p([[0.4, 0.34], [0.86, 0.38], [0.84, 0.2], [0.44, 0.18]], BLK); T.front.p([[0, 0.28], [0.34, 0.27], [0.36, 0.17], [0, 0.17]], BLK); T.rear.p([[0, 0.38], [0.82, 0.4], [0.84, 0.2], [0, 0.2]], BLK); T.rear.p([[0.6, 0.62], [0.82, 0.64], [0.82, 0.46], [0.62, 0.46]], BLK); T.rear.p([[0, 0.62], [0.27, 0.62], [0.27, 0.5], [0, 0.5]], '#e8e8e2');
    },
    extra: { wing: { z: -2.02, y: 1.06, w: 0.74, c: 0.26, st: 0.42 }, splitter: 0.5, diffuser: 0.7, exhaust: [[0.12, 0.3, 0.06], [0.27, 0.3, 0.06]], mirror: [0.6, 0.9] },
  },
  // 볼테가 E: 전기 하이퍼 GT
  voltega: {
    L: 4.76, W: 2.0, wb: [1.45, -1.42], rw: 0.36, arch: 0.4, cap: [0.32, 0.14], nose: 0.85, tail: 0.35, k3: 0.7, tumble: 0.2, ce1: 0.52, ce2: 0.86,
    body: [[-2.38, 0.76, 0.9, 0.66, 0.8, 0.93, 0.95, 0.4], [-2.0, 0.88, 0.97, 0.66, 0.85, 0.98, 0.98, 0.22], [-1.42, 0.92, 0.995, 0.64, 0.85, 0.98, 0.98, 0.14], [-0.5, 0.92, 0.95, 0.44, 0.8, 0.86, 0.94, 0.13], [0.5, 0.92, 0.95, 0.44, 0.78, 0.79, 0.88, 0.13], [1.0, 0.9, 0.965, 0.52, 0.78, 0.81, 0.8, 0.13], [1.45, 0.88, 0.99, 0.58, 0.79, 0.83, 0.72, 0.13], [2.0, 0.82, 0.92, 0.46, 0.72, 0.65, 0.58, 0.13], [2.38, 0.74, 0.84, 0.36, 0.62, 0.48, 0.46, 0.15]],
    can: [[-2.22, 0.56, 0.9, 0.97], [-1.5, 0.68, 0.86, 1.1], [-0.8, 0.75, 0.82, 1.2], [-0.1, 0.77, 0.78, 1.22], [0.45, 0.76, 0.76, 1.12], [1.0, 0.72, 0.74, 0.92], [1.6, 0.58, 0.68, 0.72]],
    paint(T) {
      T.side.p([[-0.6, 0.22], [-0.5, 0.86], [0.86, 0.78], [1.0, 0.3], [0.84, 0.2]], GAP, { line: 2.6 }); T.side.p([[-2.38, 0.22], [2.38, 0.2], [2.38, 0.05], [-2.38, 0.05]], BLK); T.side.p([[-1.0, 0.24], [-0.94, 0.5], [0.96, 0.36], [1.02, 0.24]], BLK);
      T.can.p([[0.03, 1], [0.05, 0.66], [0.3, 0.72], [0.6, 0.72], [0.76, 0.6], [0.975, 0.42], [0.985, 1]], GLS); T.can.p([[0.22, 0.14], [0.36, 0.58], [0.52, 0.65], [0.66, 0.6], [0.92, 0.12]], GLS);
      T.top.p([[2.3, 0], [2.14, 0.5], [1.3, 0.66]], GAP, { line: 2.4, close: false }); T.top.p([[1.7, 0.2], [1.42, 0.5], [1.56, 0.56], [1.84, 0.3]], BLK);
      for (const q of ['p', 'l']) { T.front[q]([[0, 0.455], [1, 0.47], [1, 0.435], [0, 0.42]], q === 'p' ? '#cfd8de' : HL); T.side[q]([[2.38, 0.475], [1.9, 0.6], [1.9, 0.575], [2.38, 0.44]], q === 'p' ? '#cfd8de' : HL); T.top[q]([[2.3, 0.7], [1.9, 0.84], [1.9, 0.9], [2.3, 0.78]], q === 'p' ? '#cfd8de' : HL); T.rear[q]([[0, 0.9], [1, 0.9], [1, 0.865], [0, 0.865]], q === 'p' ? RED : BL); T.side[q]([[-2.38, 0.92], [-1.95, 0.86], [-1.95, 0.835], [-2.38, 0.87]], q === 'p' ? RED : BL); T.rear[q]([[0.7, 0.9], [1, 0.9], [1, 0.865], [0.7, 0.865]], q === 'p' ? '#5a2a08' : BS); }
      T.front.l([[0.75, 0.47], [1, 0.47], [1, 0.44], [0.75, 0.43]], '#ff00ff'); T.front.p([[0, 0.34], [0.86, 0.36], [0.9, 0.18], [0, 0.17]], BLK); T.rear.p([[0, 0.84], [0.95, 0.84], [0.92, 0.74], [0, 0.74]], BLK); T.rear.p([[0, 0.5], [0.86, 0.5], [0.9, 0.22], [0, 0.22]], BLK);
    },
    extra: { splitter: 0.6, diffuser: 1.2, exhaust: [], mirror: [0.72, 0.86] },
  },
  // 오베론 X1: 트랙용 하이퍼카
  oberon: {
    L: 4.68, W: 2.02, wb: [1.4, -1.36], rw: 0.355, arch: 0.4, cap: [0.36, 0.12], nose: 1.0, tail: 0.35, k3: 0.95, tumble: 0.3, ce1: 0.68, ce2: 0.9,
    body: [[-2.34, 0.7, 0.9, 0.7, 0.82, 0.9, 0.84, 0.42], [-1.9, 0.86, 0.99, 0.7, 0.88, 0.98, 0.88, 0.2], [-1.36, 0.92, 1.005, 0.66, 0.88, 1.0, 0.9, 0.11], [-0.75, 0.94, 0.95, 0.5, 0.8, 0.84, 0.84, 0.1], [0.0, 0.94, 0.94, 0.3, 0.7, 0.62, 0.72, 0.1], [0.75, 0.92, 0.95, 0.4, 0.74, 0.7, 0.62, 0.1], [1.4, 0.88, 1.0, 0.56, 0.82, 0.82, 0.52, 0.1], [1.92, 0.84, 0.94, 0.42, 0.74, 0.6, 0.42, 0.1], [2.34, 0.76, 0.86, 0.28, 0.62, 0.38, 0.34, 0.11]],
    can: [[-2.1, 0.16, 0.8, 1.0], [-1.5, 0.34, 0.76, 1.07], [-0.8, 0.52, 0.72, 1.13], [-0.2, 0.62, 0.62, 1.14], [0.35, 0.66, 0.58, 1.02], [0.95, 0.62, 0.54, 0.8], [1.5, 0.46, 0.46, 0.52]],
    paint(T) {
      T.side.p([[-0.5, 0.18], [-0.35, 0.72], [0.74, 0.66], [0.9, 0.2], [0.75, 0.14]], GAP, { line: 2.6 }); T.side.p([[-1.02, 0.26], [-0.36, 0.3], [-0.12, 0.6], [-0.5, 0.86], [-0.96, 0.84]], BLK); T.side.p([[0.78, 0.18], [0.99, 0.62], [0.72, 0.62], [0.52, 0.18]], BLK); T.side.p([[-2.34, 0.18], [2.34, 0.16], [2.34, 0.03], [-2.34, 0.03]], BLK);
      T.can.p([[0.5, 1], [0.48, 0.55], [0.36, 0.12], [0.95, 0.12], [0.985, 1]], GLS); T.can.p([[0.6, 0.05], [0.64, 0.6], [0.7, 0.74]], '#fff', { line: 11, close: false }); T.can.p([[0.05, 1], [0.05, 0.86], [0.44, 0.84], [0.46, 1]], BLK);
      T.top.p([[2.2, 0], [1.6, 0.0], [1.3, 0.2], [1.5, 0.46], [2.2, 0.34]], BLK); T.top.p([[2.2, 0], [1.75, 0], [1.6, 0.16], [2.2, 0.2]], '#fff'); for (const z of [1.2, 1.32, 1.44, 1.56]) T.top.p([[z, 0.7], [z, 0.9]], BLK, { line: 10, close: false }); for (const z of [-1.5, -1.36, -1.22]) T.top.p([[z, 0.7], [z, 0.92]], BLK, { line: 11, close: false }); T.top.p([[-2.3, 0], [-1.4, 0.0], [-1.0, 0.5], [-2.3, 0.62]], BLK); T.top.p([[-2.3, 0.1], [-1.0, 0.06]], '#fff', { line: 14, close: false });
      for (const q of ['p', 'l']) { T.top[q]([[2.16, 0.62], [1.72, 0.78], [1.7, 0.92], [1.8, 0.94], [2.16, 0.74]], q === 'p' ? '#0d1012' : '#100000'); for (const o of [0, 0.075]) T.top[q]([[2.1 - o, 0.64 + o], [1.8 - o * 0.4, 0.76 + o * 1.3], [1.8 - o * 0.4, 0.79 + o * 1.3], [2.1 - o, 0.67 + o]], q === 'p' ? '#dfe6ea' : HL); T.side[q]([[2.0, 0.5], [1.72, 0.66], [1.72, 0.62], [2.0, 0.46]], q === 'p' ? '#dfe6ea' : HL);
        T.rear[q]([[0.36, 0.86], [0.95, 0.9], [0.95, 0.86], [0.42, 0.82]], q === 'p' ? RED : BL); T.rear[q]([[0.88, 0.89], [0.95, 0.9], [0.95, 0.62], [0.9, 0.62]], q === 'p' ? RED : BL); T.rear[q]([[0.6, 0.865], [0.86, 0.885], [0.86, 0.86], [0.6, 0.84]], q === 'p' ? '#5a2a08' : BS); }
      T.top.l([[1.82, 0.88], [1.72, 0.92], [1.8, 0.93]], SG); T.front.l([[0.8, 0.42], [0.95, 0.44], [0.95, 0.4], [0.8, 0.38]], SG); T.front.p([[0, 0.3], [0.9, 0.36], [0.86, 0.12], [0, 0.11]], BLK); T.rear.p([[0, 0.8], [0.86, 0.8], [0.9, 0.2], [0, 0.2]], BLK); T.rear.p([[0.45, 0.6], [0.8, 0.6]], '#fff', { line: 5, close: false });
    },
    extra: { wing: { z: -2.1, y: 1.24, w: 0.92, c: 0.38, st: 0.45, plates: true }, splitter: 1.5, diffuser: 1.6, exhaust: [[0.1, 0.74, 0.065]], mirror: [0.55, 0.78], fin: true },
  },
};
const CARBON = 0x0d0e10;

// 바퀴: 타이어 + 휠 + 디스크 + 캘리퍼 (축 = x, 바깥쪽 = sx)
export function wheelGeo(r, w, sx, style = 0, simple = false) {
  const b = new GeoBuilder(), rr = r * (style ? 0.76 : 0.68), seg = simple ? 14 : 36, W2 = w / 2;
  const pr = [[rr, -W2], [r * 0.9, -W2 * 1.02], [r * 0.985, -W2 * 0.86], [r, -W2 * 0.6], [r, W2 * 0.6], [r * 0.985, W2 * 0.86], [r * 0.9, W2 * 1.02], [rr, W2]];
  b.add(new THREE.LatheGeometry(pr.map(([x, y]) => new THREE.Vector2(x, y)), seg), { rz: -Math.PI / 2, color: 0x121213 });
  const face = sx * W2 * 0.92, met = style === 0 ? 0xa9aeb2 : style === 1 ? 0x1b1c1e : style === 2 ? 0xc7ccd0 : 0x6b5a35;
  b.add(new THREE.LatheGeometry([[rr * 0.93, -W2 * 0.9], [rr * 0.93, W2 * 0.86], [rr, W2 * 0.95], [rr * 1.01, W2]].map(([x, y]) => new THREE.Vector2(x, y * sx)), seg), { rz: -Math.PI / 2, color: met });
  if (simple) { b.add(new THREE.CylinderGeometry(rr * 0.95, rr * 0.95, 0.02, 12), { rz: Math.PI / 2, x: face * 0.8, color: 0x4a4e52 }); for (let k = 0; k < 5; k++) b.box(0.03, rr * 0.9, 0.05, { x: face * 0.9, order: 'XYZ', rx: k * Math.PI * 0.4, color: met }); return b.build(); }
  const n = [5, 10, 7, 6][style];
  for (let k = 0; k < n; k++) for (const o of style === 1 ? [0] : [-0.1, 0.1]) {
    const a = k / n * Math.PI * 2, g = new THREE.BoxGeometry(0.03, rr * 0.86, style === 1 ? 0.032 : 0.036), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (rr * 0.86) + 0.5; p.setX(i, p.getX(i) - sx * 0.045 * (1 - t) * 1.0 + sx * 0.0); p.setZ(i, p.getZ(i) * (1.25 - 0.4 * t) + o * t * rr * 1.1); p.setY(i, p.getY(i) + rr * 0.5); }
    g.rotateX(a); g.computeVertexNormals(); b.add(g, { x: face, color: met });
  }
  b.add(new THREE.CylinderGeometry(rr * 0.2, rr * 0.24, 0.06, 18), { rz: Math.PI / 2, x: face - sx * 0.03, color: met }); b.add(new THREE.CylinderGeometry(rr * 0.1, rr * 0.1, 0.075, 12), { rz: Math.PI / 2, x: face - sx * 0.03, color: 0x222427 });
  b.add(new THREE.CylinderGeometry(rr * 0.78, rr * 0.78, 0.03, 32), { rz: Math.PI / 2, x: face - sx * 0.12, color: 0x55585b });
  b.add(new THREE.CylinderGeometry(rr * 0.9, rr * 0.9, 0.01, 24), { rz: Math.PI / 2, x: face - sx * 0.16, color: 0x08090a });
  return b.build();
}

// 차체 윗면 높이 (대략)
function surfY(D, x, z) { const [, , wm, ym, wt, yt, yc] = curve(D.body, z); return x < wt ? lerp(yc, yt, Math.min(1, x / wt)) : lerp(yt, ym, clamp((x - wt) / Math.max(0.01, wm - wt), 0, 1)); }
// 차체 외 부품. b: GeoBuilder (정점색, uv는 흰색 지점)
function parts(D, b, det) {
  const X = D.extra || { mirror: [D.can[D.can.length - 1][0] - 0.33, D.can[D.can.length - 1][2] + 0.09] }, dark = 0x101113, hw = D.W / 2;
  b.box(D.W - 0.22, 0.03, D.L - 0.7, { y: Math.max(0.12, D.body[4][7]) + 0.01, color: 0x070708 });
  for (const w of D.wb) for (const sx of [1, -1]) { // 휠하우스
    const g = new THREE.CylinderGeometry(D.arch + 0.004, D.arch + 0.004, 0.42, det > 0.7 ? 18 : 9, 3, true, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } const nn = g.attributes.normal.array; for (let i = 0; i < nn.length; i++) nn[i] = -nn[i];
    const h = new THREE.BoxGeometry(0.02, D.arch + 0.3, D.arch * 2, 1, 1, 6); h.translate(-sx * 0.2, 0.08, 0);
    for (const q of [g, h]) { q.translate(sx * (hw - 0.3), D.rw + 0.02, w); const p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), surfY(D, Math.abs(p.getX(i)), p.getZ(i)) - 0.035)); b.add(q, { color: 0x060606 }); }
  }
  if (X.splitter) { { // 코 곡선을 따라가는 스플리터
    const zF = D.L / 2 - D.cap[0], ws = curve(D.body, zF)[1], sh = new THREE.Shape(), pt = []; for (let k = 0; k <= 12; k++) { const a = k / 12 * Math.PI / 2, x = ws * Math.pow(Math.cos(a), 0.8); pt.push([x + 0.035, zF - 0.1 + 0.03 * X.splitter + D.cap[0] * Math.pow(Math.sin(a), D.nose ?? 0.75) * (0.62 + 0.38 * Math.pow(1 - x / hw, 0.7)) + 0.1]); }
    sh.moveTo(-ws - 0.035, zF - 0.3); sh.lineTo(ws + 0.035, zF - 0.3); for (const [x, z] of pt) sh.lineTo(x, z); for (const [x, z] of pt.reverse()) sh.lineTo(-x, z);
    b.add(new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }), { rx: Math.PI / 2, y: 0.13, color: CARBON }); } for (const sx of [1, -1]) b.box(0.07, 0.05, D.wb[0] - D.wb[1] - D.arch * 2 - 0.1, { x: sx * (hw - 0.05), y: 0.13, z: (D.wb[0] + D.wb[1]) / 2, color: CARBON }); }
  if (X.diffuser) { b.box(D.W * 0.72, 0.03, 0.55, { y: 0.24, z: -D.L / 2 + 0.26, rx: 0.32, color: CARBON }); for (let k = -3; k <= 3; k++) b.box(0.018, 0.17 * Math.min(1.2, X.diffuser), 0.5, { x: k * D.W * 0.105, y: 0.23, z: -D.L / 2 + 0.24, rx: 0.12, color: CARBON }); }
  for (const [x, y, r] of X.exhaust || []) for (const sx of [1, -1]) { b.add(new THREE.CylinderGeometry(r, r, 0.16, 18, 1, true), { rx: Math.PI / 2, x: sx * x, y, z: -D.L / 2 + 0.05, color: 0x8b8782 }); b.add(new THREE.CircleGeometry(r * 0.95, 16), { ry: Math.PI, x: sx * x, y, z: -D.L / 2 + 0.03, color: 0x030303 }); }
  if (X.wing) { const Wg = X.wing, g = new THREE.CylinderGeometry(1, 1, Wg.w * 2, 20, 1); g.rotateZ(Math.PI / 2); g.scale(1, 0.022, Wg.c / 2); b.add(g, { y: Wg.y, z: Wg.z, rx: 0.14, color: CARBON }); for (const sx of [1, -1]) { b.box(0.025, Wg.y - 0.86, 0.16, { x: sx * Wg.st, y: (Wg.y + 0.86) / 2, z: Wg.z + 0.08, rx: 0.12, color: CARBON }); if (Wg.plates) b.box(0.018, 0.2, Wg.c + 0.08, { x: sx * Wg.w, y: Wg.y - 0.02, z: Wg.z, color: CARBON }); } }
  if (X.fin) b.box(0.015, 0.16, 0.9, { y: 1.05, z: -1.55, rx: -0.06, color: CARBON });
  return X.mirror;
}
// 도장이 필요한 부품 (사이드미러)
function mirrors(D, at, det) {
  const out = []; for (const sx of [1, -1]) { const g = new THREE.SphereGeometry(1, det > 0.7 ? 16 : 8, det > 0.7 ? 10 : 6); g.scale(0.115, 0.062, 0.085); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.03) p.setZ(i, -0.03); g.computeVertexNormals(); g.translate(sx * (D.W / 2 + 0.03), at[1] + 0.05, at[0]); out.push(g); } return out;
}
const setUV = (g, [u, v]) => { const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = u; a[i * 2 + 1] = 1 - v; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };

// 셰이더: 도장색은 아틀라스에서 램프가 아닌 곳에만, 램프는 상태에 따라 발광
const PAINT = inst => ({
  vpars: `varying vec3 vObj; varying vec3 vTint; varying vec4 vLamp; attribute float paint; ${inst ? 'attribute vec4 aLamp;' : 'uniform vec3 uPaint; uniform vec4 uLamp;'}`,
  vcolor: `vObj=position; vColor.xyz=color; ${inst ? 'vTint=mix(vec3(1.),instanceColor,paint); vLamp=aLamp;' : 'vTint=mix(vec3(1.),uPaint,paint); vLamp=uLamp;'}`,
  pars: 'varying vec3 vObj; varying vec3 vTint; varying vec4 vLamp; uniform sampler2D uLM; vec3 lm_;',
  color: 'lm_=texture2D(uLM,vMapUv).rgb; { float t_=1.-min(1.,(lm_.r+lm_.g+lm_.b)*3.); diffuseColor.rgb*=mix(vec3(1.),vTint,t_); }',
  rough: 'float dk_=smoothstep(.05,.0,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); roughnessFactor=mix(roughnessFactor,.25,dk_);',
  emissive: 'totalEmissiveRadiance+=lm_.r*vLamp.w*vec3(1.,.94,.84)+lm_.g*(1.-step(.5,lm_.b)*.6)*vec3(1.,.025,.012)*vLamp.x+lm_.b*vec3(1.,.36,.0)*(vObj.x>0.?vLamp.y:vLamp.z);',
});
const lowFix = p => (isLow() ? { ...p, rough: '' } : p);

// 플레이어 차: 도장 재질/램프 유니폼을 가진 완성 모델
export function buildCar(id, color, style = 1) {
  const D = DESIGNS[id], A = atlas(D), root = new THREE.Group();
  const P = new GeoBuilder(), Q = new GeoBuilder(); P.add(bodyGeo(D, 1), { color: 0xffffff, p: 1 });
  const at = parts(D, Q, 1); for (const g of mirrors(D, at, 1)) P.add(setUV(g, AT.white), { color: 0xffffff, p: 1 });
  const uPaint = { value: new THREE.Color(color) }, uLamp = { value: new THREE.Vector4() };
  const pm = carPaint({ map: A.map, vertexColors: true, metalness: 0.5, roughness: 0.36 }, { ...lowFix(PAINT(false)), key: 'car', uniforms: { uLM: { value: A.lm }, uPaint, uLamp } });
  const body = new THREE.Mesh(P.build(true), pm), det = new THREE.Mesh(Q.build(), mat({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide }));
  body.castShadow = det.castShadow = true; body.receiveShadow = det.receiveShadow = true; root.add(body, det);
  const wm = mat({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), wheels = [], tw = [0.25, 0.3];
  D.wb.forEach((z, i) => { for (const sx of [1, -1]) { const w = style ? tw[i] : 0.215, pv = new THREE.Group(); pv.position.set(sx * (D.W / 2 - w / 2 - 0.035), D.rw, z); const m = new THREE.Mesh(wheelGeo(D.rw, w, sx, style), wm); m.castShadow = true; pv.add(m); if (style) { const cal = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.1), mat({ color: 0xc81d14, roughness: 0.4 })); cal.position.set(sx * (w / 2 - 0.13), 0.02, -D.rw * 0.46); pv.add(cal); } root.add(pv); wheels.push({ pivot: pv, mesh: m, front: i === 0, x: pv.position.x }); } });
  // 바닥 그림자(접지감)
  const c = canvas(64, 128), g = c.getContext('2d'); g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(12, 14, 40, 100);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(D.W * 1.5, D.L * 1.24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); sh.position.y = 0.015; sh.renderOrder = 2;
  root.userData.blob = sh;
  return { id, D, root, body, wheels, blob: sh, uPaint, uLamp, setPaint: v => uPaint.value.set(v), dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); A.map.dispose(); A.lm.dispose(); sh.geometry.dispose(); sh.material.dispose(); } };
}

// AI/주차 차량용: 바퀴까지 합친 인스턴스 지오메트리와 재질
function farWheel(r, w, sx) { const b = new GeoBuilder(); b.add(new THREE.CylinderGeometry(r, r, w, 9, 1, true), { rz: Math.PI / 2, color: 0x121213 }); b.add(new THREE.CircleGeometry(r, 9), { ry: sx * Math.PI / 2, x: sx * w / 2, color: 0x1a1a1b }); b.add(new THREE.CircleGeometry(r * 0.62, 7), { ry: sx * Math.PI / 2, x: sx * (w / 2 + 0.01), color: 0x8e9397 }); return b.build(); }
export function buildInstanced(id, detail, style = 0, taxi = false) {
  const D = DESIGNS[id], b = new GeoBuilder(), tiny = detail < 0.2; b.add(bodyGeo(D, detail), { color: 0xffffff, p: 1 });
  const q = new GeoBuilder(); if (!tiny) { const at = parts(D, q, detail); for (const g of mirrors(D, at, detail)) b.add(setUV(g, AT.white), { color: 0xffffff, p: 1 }); }
  if (taxi) q.box(0.62, 0.15, 0.2, { y: 1.52, z: -0.3, color: 0xf2c14a });
  for (const g of q.parts) { setUV(g, AT.white); b.parts.push(g); }
  D.wb.forEach((z, i) => { for (const sx of [1, -1]) { const w = style ? [0.25, 0.3][i] : 0.21, g = tiny ? farWheel(D.rw, w, sx) : wheelGeo(D.rw, w, sx, style, detail < 0.7); g.translate(sx * (D.W / 2 - w / 2 - 0.035), D.rw, z); setUV(g, AT.white); g.userData.p = 0; b.parts.push(g); } });
  return b.build(true);
}
const atlasCache = {};
export function instancedMat(id) {
  const A = atlasCache[id] || (atlasCache[id] = atlas(DESIGNS[id], 512));
  return carPaint({ map: A.map, vertexColors: true, metalness: 0.4, roughness: 0.38 }, { ...lowFix(PAINT(true)), key: 'carI', uniforms: { uLM: { value: A.lm } } });
}

// ───────── 여러 대를 한 번에 그리는 묶음 (매 프레임 채움) ─────────
export const lampSet = (brake, night, l, r) => [brake ? 5 : night ? 1.1 : 0, l ? 6 : 0, r ? 6 : 0, night ? 7 : 0.25];
export class CarPool {
  constructor(scene, geo, material, cap, cast = true) {
    this.cap = cap; this.lamp = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.lamp.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aLamp', this.lamp);
    const m = this.mesh = new THREE.InstancedMesh(geo, material, cap); m.castShadow = cast; m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); this.n = 0;
  }
  put(M, col, L) { if (this.n >= this.cap) return; const i = this.n++; M.toArray(this.mesh.instanceMatrix.array, i * 16); if (col) col.toArray(this.mesh.instanceColor.array, i * 3); if (L) this.lamp.array.set(L, i * 4); }
  end() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = this.lamp.needsUpdate = true; this.n = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
// 차 밑 그림자 (1x1 크기를 차 크기로 늘려 사용)
export function blobPool(scene, cap) {
  const c = canvas(64, 128), g = c.getContext('2d'); g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(12, 14, 40, 100);
  const p = new CarPool(scene, new THREE.PlaneGeometry(1.5, 1.24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), cap, false); p.mesh.renderOrder = 2; return p;
}

// 운전석에서 보이는 보닛: 실제 차체에서 앞유리 앞쪽만 잘라낸다
export function hoodGeo(id) {
  const D = DESIGNS[id], g = bodyGeo(D, 1), P = g.attributes.position, V = g.attributes.uv, zc = D.can[D.can.length - 1][0] - 0.1, ix = g.index.array, out = [];
  for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (t.every(k => P.getZ(k) > zc && V.getY(k) > 1 - AT.can[1])) out.push(...t); }
  g.setIndex(out); const n = P.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('paint', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); return g;
}
