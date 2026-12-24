// 자동차 차체 생성기: 특징선(문턱·최대폭·어깨·보닛 모서리·중앙)을 잇는 곡면 + 직접 그린 도장/램프 아틀라스 (모두 독자 디자인)
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, lerp } from './util.js';
import { canvas, ANISO, FONT } from './textures.js';
import { carPaint, isLow } from './gfx.js';
import { DESIGNS } from './cardesign.js';
export { DESIGNS };
// 보닛 모서리 값이 없는 단면은 기본값으로 채운다
for (const D of Object.values(DESIGNS)) for (const r of D.body) if (r.length < 10) { r[8] = r[4] * 0.62; r[9] = r[5] + (r[6] - r[5]) * (D.k3 ?? 0.6); }

// 단조 보간 (비균일 간격)
export function curve(keys, z) {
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
const herm = (a, b, m, n, t) => { const u = t * t, v = u * t; return (2 * v - 3 * u + 1) * a + (v - 2 * u + t) * m + (-2 * v + 3 * u) * b + (v - u) * n; };
// 단면 반쪽: t 0~1 옆면(문턱→최대폭→어깨), 1~2 윗면(어깨→보닛 모서리→중앙). crease: 어깨선 날카로움
const smax = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * k * 0.25; };
const dent = (L, a, b) => { let d = 0; for (const [ac, bc, ra, rb, dep, sl = 0] of L) { const u = (a - ac - sl * (b - bc)) / ra, v = (b - bc) / rb, q = Math.pow(u * u * u * u + v * v * v * v, 0.25); if (q < 1) { const k = clamp((1 - q) / 0.42, 0, 1); d += dep * k * k * (3 - 2 * k); } } return d; };
let secK = null, secD = null, secR = null;
// 해당 z의 특징선 값. 바퀴 위쪽은 펜더가 바퀴보다 좁아지지 않게 부풀린다
function row(D, z) {
  if (secD === D && secK === z) return secR; let r = curve(D.body, z);
  if (!D.open) for (const w of D.wb) { const d = Math.abs(z - w), R = D.arch + 0.012; if (d < R) { const n = D.rw + 0.02 + Math.sqrt(R * R - d * d), k = clamp((R - d) / 0.12, 0, 1); r = r.slice(); r[3] = lerp(r[3], smax(r[3], n - 0.03, 0.05), k); r[5] = smax(r[5], n + 0.035, 0.05); } }
  secD = D; secK = z; return secR = r;
}
const curveY = (D, z) => (secB === D && secZ === z ? secY : (secB = D, secZ = z, secY = curve(D.body, z)[5])); let secB = null, secZ = null, secY = 0;
export function section(D, z, t) {
  const r = row(D, z), ws = r[1], wm = r[2], ym = r[3], wt = r[4], yt = r[5], yc = r[6], yb = r[7], hx = r[8], hy = r[9] + (yt - curveY(D, z)) * 0.5, c = D.crease ?? 0.6; t = clamp(t, 0, 2);
  const lx = hx - wt, ly = hy - yt, ll = Math.hypot(lx, ly) || 1, up = Math.hypot(wm - wt, yt - ym), sx = lerp(lx / ll * up, (wt - wm) * 1.3, c), sy = lerp(ly / ll * up, (yt - ym) * 0.8, c);
  let x, y;
  if (t < 0.5) { const u = t * 2; x = herm(ws, wm, (wm - ws) * 1.9, 0, u); y = herm(yb, ym, (ym - yb) * 0.85, (ym - yb) * 1.05, u); }
  else if (t <= 1) { const u = t * 2 - 1; x = herm(wm, wt, 0, sx, u); y = herm(ym, yt, (yt - ym) * 1.15, sy, u); }
  else if (t < 1.5) { const u = t * 2 - 2, k = ll / (up || 1); x = herm(wt, hx, lerp(sx * k, lx, c), -wt * 0.5, u); y = herm(yt, hy, lerp(sy * k, ly * 1.3 + 0.012, c), (yc - yt) * 0.5, u); }
  else { const u = t * 2 - 3; x = herm(hx, 0, -wt * 0.5, -hx, u); y = herm(hy, yc, (yc - yt) * 0.5, 0, u); }
  if (t < 1 && D.dent) x -= dent(D.dent, z, y); else if (t > 1 && D.dentT) y -= dent(D.dentT, z, x);
  return [Math.max(0, x), y];
}

// 아틀라스 배치 (0~1): 옆면 / 윗면 / 앞면·뒷면 / 유리 캐노피 / 스티커
export const AT = { side: [0, 0, 1, 0.24], top: [0, 0.24, 1, 0.5], front: [0, 0.5, 0.5, 0.7], rear: [0.5, 0.5, 1, 0.7], can: [0, 0.7, 0.94, 0.9], dec: [0, 0.9, 1, 1], white: [0.97, 0.88], black: [0.97, 0.73] };
const HMAX = 1.5, HF = 1.2;
// 부품 재질 번호 (paint 속성이 음수일 때)
export const PM = { rubber: -1, carbon: -2, chrome: -3, metal: -4, plastic: -5, gloss: -6, cloth: -7 };

class Mesher {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
  push(x, y, z, n, u, v, R) { this.pos.push(x, y, z); this.nor.push(n[0], n[1], n[2]); this.uv.push(R[0] + (R[2] - R[0]) * clamp(u, 0.002, 0.998), 1 - (R[1] + (R[3] - R[1]) * clamp(v, 0.004, 0.996))); return this.pos.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx); return g; }
}
const nrm = (a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// 곡면 위의 점과 바깥 법선. part 0 옆, 1 위
function surf(D, z, t, part) {
  const e = 0.02, lo = part ? 1 : 0, hi = part ? 2 : 1, p = section(D, z, t), a = section(D, z - e, t), b = section(D, z + e, t), t0 = Math.max(lo, t - 0.03), t1 = Math.min(hi, t + 0.03), c = section(D, z, t0), d = section(D, z, t1);
  const n = nrm([d[0] - c[0], d[1] - c[1], 0], [b[0] - a[0], b[1] - a[1], 2 * e]); if (part && t > 1.995) { n[0] = 0; const l = Math.hypot(n[1], n[2]) || 1; n[1] /= l; n[2] /= l; } return [p[0], p[1], z, n];
}
// 옆면에서 높이 y가 되는 t
function sideT(D, z, y) { let lo = 0, hi = 1; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (section(D, z, m)[1] < y) lo = m; else hi = m; } return hi; }

// D: { L, W, wb:[앞z, 뒤z], rw, arch, body:[[z, 하단반폭, 최대반폭, 최대폭높이, 어깨반폭, 어깨높이, 중앙높이, 하단높이(, 보닛모서리 반폭, 높이)]...], can:[[z,반폭,바닥,꼭대기]...], cap:[앞,뒤 둥근 깊이] }
export function bodyGeo(D, detail = 1) {
  const M = new Mesher(), idx = M.idx, L = D.L, zF = L / 2 - D.cap[0], zR = -L / 2 + D.cap[1], tiny = detail < 0.2, open = D.open;
  const nz = Math.round(32 * detail), zs = []; for (let i = 0; i <= nz; i++) zs.push(lerp(zR, zF, i / nz));
  const R = D.arch, na = Math.max(tiny ? 4 : 6, Math.round(14 * detail)); let st = (open ? zs : zs.filter(z => !D.wb.some(w => Math.abs(z - w) < R + 0.02))).map(z => ({ z, a: null }));
  if (!open) for (const w of D.wb) { st.push({ z: w - R, a: null }, { z: w + R, a: null }); for (let k = 0; k <= na; k++) { const th = Math.PI * k / na; st.push({ z: w - R * Math.cos(th), a: D.rw + 0.02 + R * Math.sin(th) }); } }
  st.sort((a, b) => a.z - b.z || (a.z < (D.wb.find(w => Math.abs(a.z - w) < R + 0.01) ?? 0) ? (a.a === null ? -1 : 1) - (b.a === null ? -1 : 1) : (b.a === null ? -1 : 1) - (a.a === null ? -1 : 1)));
  const ns = Math.max(tiny ? 2 : 4, Math.round(10 * detail)), nt = Math.max(tiny ? 2 : 4, Math.round(10 * detail)), grid = [];
  for (const s of st) { const t0 = s.a === null ? 0 : Math.min(0.97, sideT(D, s.z, s.a)), row = [[], []]; for (let j = 0; j <= ns; j++) row[0].push(surf(D, s.z, lerp(t0, 1, j / ns), 0)); for (let j = 0; j <= nt; j++) row[1].push(surf(D, s.z, 1 + j / nt, 1)); grid.push(row); }
  for (const sx of [1, -1]) for (const [part, reg, nn] of [[0, AT.side, ns], [1, AT.top, nt]]) {
    const ids = grid.map(row => row[part].map(([x, y, z, n]) => M.push(x * sx, y, z, [n[0] * sx, n[1], n[2]], z / L + 0.5, part ? x / (D.W / 2) : 1 - y / HMAX, reg)));
    for (let i = 0; i + 1 < ids.length; i++) { if (grid[i][0][0][2] === grid[i + 1][0][0][2]) continue; for (let j = 0; j < nn; j++) { const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1]; if (sx > 0) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); } }
  }
  // 앞뒤 마감: 둥근 모서리 + 평면에 가까운 얼굴(평면도 곡률 bow, 옆모습 fp/rp)
  for (const [z0, dir, dep, reg, rad, prof] of [[zF, 1, D.cap[0], AT.front, D.fr ?? 0.1, D.fp], [zR, -1, D.cap[1], AT.rear, D.rr ?? 0.07, D.rp]]) {
    const N = Math.round(20 * detail) + (tiny ? 2 : 4), Kr = tiny ? 2 : Math.max(3, Math.round(6 * detail)), Kf = tiny ? 1 : Math.max(2, Math.round(5 * detail)), K = Kr + Kf, B = tiny ? 1 : 4, out = []; { const s0 = section(D, z0, 0); for (let j = 0; j < B; j++) out.push([s0[0] * j / B, s0[1]]); } for (let j = 0; j <= N; j++) out.push(section(D, z0, j / N * 2)); const J = N + B;
    const y0 = out[0][1], yT = Math.max(...out.map(p => p[1])), hh = (yT - y0) / 2, cy = Math.min((y0 + yT) / 2, y0 + (out[J][1] - y0) * 0.6), hw = Math.max(...out.map(p => p[0])), rz = dep * (dir > 0 ? D.frz ?? 0.5 : D.rrz ?? 0.55), bow = dep - rz, r2 = Math.min(rad, hh * 0.8);
    const topIn = (X, de) => { const q = 1 - de / hw, w = 1 - de / hh; for (let j = J; j > B + N / 2; j--) { const a = out[j], b = out[j - 1]; if (b[0] * q >= X) { const u = clamp((X / q - a[0]) / (b[0] - a[0] || 1), 0, 1); return cy + (lerp(a[1], b[1], u) - cy) * w; } } return 9; };
    const P = (k, j) => { let s = 1, th = Math.PI / 2; if (k <= Kr) th = k / Kr * Math.PI / 2; else s = 1 - (k - Kr) / Kf; const de = r2 * (1 - Math.cos(th)), sn = Math.sin(th), [x, y] = out[j], X = x * (1 - de / hw) * s, Y = Math.min(cy + (y - cy) * (1 - de / hh) * s, s < 1 ? topIn(X, de) : 9); let d = rz * sn + bow * sn * (1 - Math.pow(Math.min(1, X / hw), D.bowp ?? 2.2)); if (prof) d += curve(prof, Y)[1] * sn * sn * (dir > 0 ? 1 : 1); return [X, Y, z0 + dir * d]; };
    const Q = []; for (let k = 0; k <= K; k++) { const r = []; for (let j = 0; j <= J; j++) r.push(P(k, j)); Q.push(r); }
    const ids = [[], []];
    for (let s = 0; s < 2; s++) { const sx = s ? -1 : 1; for (let k = 0; k <= K; k++) { const r = []; for (let j = 0; j <= J; j++) {
      const q = Q[k][j], ku = Q[Math.min(K, k + 1)][j], kd = Q[Math.max(0, k - 1)][j], ju = j < J ? Q[k][j + 1] : [-Q[k][J - 1][0], Q[k][J - 1][1], Q[k][J - 1][2]], jd = j ? Q[k][j - 1] : [-Q[k][1][0], Q[k][1][1], Q[k][1][2]]; let n = nrm(sub(ju, jd), sub(ku, kd)); if (dir < 0) n = [-n[0], -n[1], -n[2]];
      if (!(Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) > 0.5) || k === K) n = [0, 0, dir]; if (n[2] * dir < -0.02) n = [-n[0], -n[1], -n[2]]; if (k === 0) { const u = (j - B) / N * 2; n = j < B ? [0, -1, 0] : surf(D, z0, u, u > 1 ? 1 : 0)[3]; } if (j === J || j === 0) n = nrm2([0, n[1], n[2]]);
      r.push(M.push(q[0] * sx, q[1], q[2], [n[0] * sx, n[1], n[2]], q[0] / (D.W / 2), 1 - q[1] / HF, reg)); } ids[s].push(r); } }
    for (let s = 0; s < 2; s++) for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) { const a = ids[s][k][j], b = ids[s][k + 1][j], c = ids[s][k + 1][j + 1], e = ids[s][k][j + 1]; if ((dir > 0) === (s === 0)) idx.push(a, c, b, a, e, c); else idx.push(a, b, c, a, c, e); }
  }
  if (D.can) canopy(M, D, detail, 0);
  return M.geo();
}
const nrm2 = n => { const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
// 캐노피 단면 점 (a: 0 허리 ~ π/2 지붕 중앙)
export function canP(D, z, a) { const [, w, b, h] = curve(D.can, z), sn = Math.pow(Math.sin(a), D.ce2 ?? 0.8); return [w * Math.pow(Math.max(0, Math.cos(a)), D.ce1 ?? 0.62) * (1 - (D.tumble ?? 0.2) * sn), b + Math.max(0, h - b) * sn, z]; }
const canN = (D, z, a) => { const C = D.can, z0 = C[0][0], z1 = C[C.length - 1][0], n = nrm(sub(canP(D, z, Math.min(Math.PI / 2, a + 0.06)), canP(D, z, Math.max(0.02, a - 0.06))), sub(canP(D, Math.min(z1, z + 0.03), a), canP(D, Math.max(z0, z - 0.03), a))); return a > 1.55 ? nrm2([0, n[1], n[2]]) : n; };
// 실내에서 보는 지붕·필러 안쪽 면 (차체 캐노피를 안으로 off만큼 줄인 것)
export const canopyShell = { normal: canN, geo(D, det, off) { const M = new Mesher(); canopy(M, D, det, off); return M.geo(); } };
function canopy(M, D, detail, off) {
  const C = D.can, z0 = C[0][0], z1 = C[C.length - 1][0], nc = Math.round(28 * detail), na = Math.round(13 * detail) + 2;
  for (const sx of [1, -1]) {
    const ids = [];
    for (let i = 0; i <= nc; i++) { const f = i / nc, z = lerp(z0, z1, f), r = []; for (let j = 0; j <= na; j++) { const a = Math.PI / 2 * j / na, q = canP(D, z, a), n = nrm(sub(canP(D, z, Math.min(Math.PI / 2, a + 0.06)), canP(D, z, Math.max(0.02, a - 0.06))), sub(canP(D, Math.min(z1, z + 0.03), a), canP(D, Math.max(z0, z - 0.03), a))); if (j === na) { n[0] = 0; const l = Math.hypot(n[1], n[2]) || 1; n[1] /= l; n[2] /= l; } r.push(M.push((q[0] + n[0] * off) * sx, q[1] + n[1] * off, q[2] + n[2] * off, [n[0] * sx, n[1], n[2]], f, 1 - j / na, AT.can)); } ids.push(r); }
    for (let i = 0; i < nc; i++) for (let j = 0; j < na; j++) { const a = ids[i][j], b = ids[i + 1][j], c = ids[i + 1][j + 1], d = ids[i][j + 1]; if (sx > 0) M.idx.push(a, c, b, a, d, c); else M.idx.push(a, b, c, a, c, d); }
    if (C[0][3] - C[0][2] > 0.05 && !off) { // 해치백·SUV: 뒷유리 아래 뒷문 턱을 닫는다
      const b0 = C[0][2], rs = [[0, 1, 0, 0.5], [0.012, 0.985, 0.03, 0.95], [0.012, 0.975, 0.4, 1], [-0.05, 0.96, 9, 1]].map(([dz, kx, dn, nz]) => { const r = []; for (let j = 0; j <= na; j++) { const q = canP(D, z0, Math.PI / 2 * j / na), y = dn > 1 ? b0 - 0.05 : b0 + (q[1] - b0) * (1 - dn); r.push(M.push(q[0] * kx * sx, y, z0 - dz, nrm2([0, 1 - nz, -nz]), 0, 1 - j / na, AT.can)); } return r; });
      for (let k = 0; k < 3; k++) for (let j = 0; j < na; j++) { const a = rs[k][j], b = rs[k + 1][j], c = rs[k + 1][j + 1], d = rs[k][j + 1]; if (sx > 0) M.idx.push(a, b, c, a, c, d); else M.idx.push(a, c, b, a, d, c); }
    }
  }
}

// ───────── 아틀라스 그리기 ─────────
// 램프 지도: RGB = 전조등/제동등/방향지시등, 알파 = 1 도장색 적용 · 0.6 고정색(스티커·무늬) · 0 유리(구멍)
const HL = '#ff0000', BL = '#00ff00', SG = '#0000ff', BS = '#00ffff';
export function atlas(D, S = 1024) {
  const c = canvas(S, S), g = c.getContext('2d'), H = S >> 1, lc = canvas(H, H), l = lc.getContext('2d'), px = S / 1024; g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); l.fillStyle = '#000'; l.fillRect(0, 0, H, H); g.clearRect(0, AT.dec[1] * S, S, S);
  g.fillStyle = '#0a0a0b'; g.fillRect(S * 0.945, S * 0.705, S * 0.055, S * 0.07);
  const reg = (R, fx, fy) => {
    const q = (G, k, op) => (pts, col, { line = 0, close = true, sm = false } = {}) => {
      G.save(); if (op) G.globalCompositeOperation = op; G.beginPath(); G.rect(R[0] * S * k, R[1] * S * k, (R[2] - R[0]) * S * k, (R[3] - R[1]) * S * k); G.clip(); G.beginPath();
      const P = pts.map(([a, b]) => [(R[0] + (R[2] - R[0]) * fx(a)) * S * k, (R[1] + (R[3] - R[1]) * fy(b)) * S * k]);
      if (sm) { P.forEach((p, i) => { const n = P[(i + 1) % P.length]; if (i === 0) G.moveTo((p[0] + n[0]) / 2, (p[1] + n[1]) / 2); else G.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2); }); if (close) { const p = P[0], n = P[1]; G.quadraticCurveTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2); } }
      else P.forEach((p, i) => (i ? G.lineTo(p[0], p[1]) : G.moveTo(p[0], p[1])));
      if (close) G.closePath(); if (line) { G.strokeStyle = col; G.lineWidth = line * k * px; G.lineJoin = 'round'; G.lineCap = 'round'; G.stroke(); } else { G.fillStyle = col; G.fill(); } G.restore();
    };
    const p = q(g, 1), lm = q(l, 0.5), cut = q(l, 0.5, 'destination-out'), er = q(g, 1, 'destination-out');
    return { p, l: lm, cut, erase: (pts, o) => er(pts, '#000', o), n(pts, col, o) { p(pts, col, o); cut(pts, 'rgba(0,0,0,.4)', o); }, hole(pts, o) { p(pts, '#050607', o); cut(pts, '#000', o); }, gap(pts, o = {}) { p(pts, 'rgba(255,255,255,.35)', { line: 4.4, close: false, ...o }); p(pts, 'rgba(0,0,0,.72)', { line: 2.5, close: false, ...o }); } };
  };
  const T = { g, px, S, side: reg(AT.side, z => z / D.L + 0.5, y => 1 - y / HMAX), top: reg(AT.top, z => z / D.L + 0.5, x => x / (D.W / 2)), front: reg(AT.front, x => x / (D.W / 2), y => 1 - y / HF), rear: reg(AT.rear, x => x / (D.W / 2), y => 1 - y / HF), can: reg(AT.can, f => f, v => 1 - v) };
  // 앞(뒤)에서 본 다각형을 차체 표면에 투영: 얼굴·윗면·옆면에 이어서 그린다 (x: 반폭 m, y: 높이 m)
  const proj = dir => {
    const z0 = dir > 0 ? D.L / 2 - D.cap[0] : -D.L / 2 + D.cap[1], rows = []; for (let i = 0; i <= 52; i++) { const z = z0 - dir * i * 0.022, P = []; for (let j = 0; j <= 16; j++) P.push(section(D, z, j / 8)); rows.push([z, P]); }
    const inside = (P, x, y) => { if (y < P[0][1]) return false; let c = false; const Q = [...P, [0, P[0][1]]]; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > y) !== (Q[j][1] > y) && x < (Q[j][0] - Q[i][0]) * (y - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    const near = (P, x, y) => { let bd = 9, bj = 0; for (let j = 0; j < P.length - 1; j++) { const ax = P[j][0], ay = P[j][1], dx = P[j + 1][0] - ax, dy = P[j + 1][1] - ay, q = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), e = Math.hypot(ax + dx * q - x, ay + dy * q - y); if (e < bd) { bd = e; bj = j + q; } } return bj; };
    // 앞에서 본 점이 닿는 z와 면 (0 앞면, 1 윗면, 2 옆면). 바깥으로 나간 점은 안쪽으로 당겨서 램프가 옆면으로 길게 번지지 않게 한다 (감기는 깊이 wrap m)
    const hit = (x, y, nr) => {
      x = Math.abs(x); y = Math.max(y, rows[0][1][0][1] + 0.004); for (let k = 1; k > 0.5; k -= 0.02) { const X = x * k; if (inside(rows[0][1], X, y)) return [z0 + dir * (k < 1 ? 0 : 0.06), 0, 0, 0];
        for (let i = 1; i < nr; i++) if (inside(rows[i][1], X, y)) { let a = 0, b = 1, R = rows[i][1]; const A = rows[i - 1][1], B = R; for (let q = 0; q < 5; q++) { const m = (a + b) / 2, C = A.map((p, j) => [lerp(p[0], B[j][0], m), lerp(p[1], B[j][1], m)]); if (inside(C, X, y)) { b = m; R = C; } else a = m; } return [lerp(rows[i - 1][0], rows[i][0], b), near(R, X, y) > 8 ? 1 : 2, R[8][0], R[8][1]]; } }
      return [z0 + dir * 0.06, 0, 0, 0]; }, face = dir > 0 ? T.front : T.rear;
    return (pts, col, lam, o = {}) => {
      const P = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (o.line && i === n - 1) { P.push(a); break; } const m = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.03)); for (let k = 0; k < m; k++) P.push([lerp(a[0], b[0], k / m), lerp(a[1], b[1], k / m)]); }
      const nr = Math.min(rows.length, 1 + Math.round((o.wrap ?? D.wrap ?? 0.3) / 0.022)), H = P.map(([x, y]) => hit(x, y, nr)), sets = [[face, P], [T.top, P.map(([x, y], i) => [H[i][0], H[i][1] === 2 && H[i][2] ? H[i][2] + Math.max(0, H[i][3] - y) : x])], [T.side, P.map(([x, y], i) => [H[i][0], H[i][1] === 1 ? H[i][3] + Math.max(0, H[i][2] - Math.abs(x)) : y])]];
      for (const [r, q] of sets) { if (col) r.p(q, col, o); if (col && lam && !o.line) r.p(q, col, { ...o, line: 3 }); if (lam) r.l(q, lam, o); if (o.fix) r.cut(q, 'rgba(0,0,0,.4)', o); }
    };
  };
  T.F = proj(1); T.R = proj(-1); T.uz = z => (z - D.can[0][0]) / (D.can[D.can.length - 1][0] - D.can[0][0]);
  // 유리 (창틀 고무 포함)
  T.panes = []; T.glass = pts => { T.panes.push(pts); T.can.p(pts, '#07080a', { line: 11 }); T.can.hole(pts); };
  D.paint(T, D);
  // 자연스러운 음영: 문턱 쪽은 어둡게
  { const R = AT.side, y0 = (R[1] + (R[3] - R[1]) * (1 - 0.42 / HMAX)) * S, y1 = R[3] * S, gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(0, y0, S, y1 - y0); }
  if (D.x && D.x.plate) { g.save(); const k = S / 2048, y = AT.dec[1] * 2048; g.scale(k, k); g.translate(1614, y + 3); g.scale(434 / 520, 199 / 110); g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, 520, 110); g.strokeStyle = '#2a2c30'; g.lineWidth = 5; g.beginPath(); g.roundRect(6, 6, 508, 98, 14); g.stroke(); g.fillStyle = '#1d3f94'; g.fillRect(10, 10, 46, 90); g.fillStyle = '#17181b'; g.font = `700 78px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(D.x.no || '00가 0000', 288, 58); g.restore(); }
  if (D.decal) { g.save(); g.scale(S / 2048, S / 2048); D.decal(g, AT.dec[1] * 2048); g.restore(); }
  const mk = (cv, sr) => { const t = new THREE.CanvasTexture(cv); if (sr) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t; };
  return { map: mk(c, true), lm: mk(lc, false), panes: T.panes };
}

// ───────── 바퀴 ─────────
// 타이어 + 휠 + 디스크 (축 = x, 바깥쪽 = sx). lod 0 정밀, 1 보통, 2 단순
export function wheelGeo(r, w, sx, style = 0, lod = 0) {
  const b = new GeoBuilder(), rr = r * [0.68, 0.79, 0.77, 0.77, 0.78, 0.66, 0.78, 0.7, 0.74][style], seg = [44, 28, 14][lod], W2 = w / 2, add = (g, o, m) => { b.add(g, o); g.userData.p = m; return g; }, V = a => a.map(([x, y]) => new THREE.Vector2(x, y));
  const pr = lod ? [[rr, -W2 * 0.94], [r * 0.9, -W2 * 1.03], [r * 0.985, -W2 * 0.86], [r, -W2 * 0.6], [r, W2 * 0.6], [r * 0.985, W2 * 0.86], [r * 0.9, W2 * 1.03], [rr, W2 * 0.94]]
    : [[rr, -W2 * 0.92], [lerp(rr, r, 0.35), -W2 * 1.03], [lerp(rr, r, 0.7), -W2 * 1.02], [r * 0.985, -W2 * 0.86], [r, -W2 * 0.7], [r, -W2 * 0.46], [r * 0.982, -W2 * 0.44], [r * 0.982, -W2 * 0.36], [r, -W2 * 0.34], [r, -W2 * 0.05], [r * 0.982, -W2 * 0.03], [r * 0.982, W2 * 0.05], [r, W2 * 0.07], [r, W2 * 0.36], [r * 0.982, W2 * 0.38], [r * 0.982, W2 * 0.46], [r, W2 * 0.48], [r, W2 * 0.7], [r * 0.985, W2 * 0.86], [lerp(rr, r, 0.7), W2 * 1.02], [lerp(rr, r, 0.35), W2 * 1.03], [rr, W2 * 0.92]];
  add(new THREE.LatheGeometry(V(pr), seg), { rz: -Math.PI / 2, color: 0x131314 }, PM.rubber);
  const face = sx * W2 * 0.9, col = [0xb4babf, 0x18191b, 0xd3d8dc, 0x8a6a34, 0x2a2c2f, 0xd9dde0, 0x24272b, 0xf2f2ee, 0x101113][style], met = [PM.metal, PM.gloss, PM.metal, PM.metal, PM.metal, PM.chrome, PM.metal, PM.plastic, PM.carbon][style];
  add(new THREE.LatheGeometry(V([[rr * 0.92, -W2 * 0.9], [rr * 0.9, W2 * 0.4], [rr * 0.94, W2 * 0.84], [rr * 0.99, W2 * 0.9], [rr * 1.015, W2 * 0.985], [rr * 1.0, W2 * 1.0], [rr * 0.985, W2 * 0.93]].map(([x, y]) => [x, y * sx])), seg), { rz: -Math.PI / 2, color: col }, met);
  if (lod === 2) { add(new THREE.CylinderGeometry(rr * 0.95, rr * 0.95, 0.02, 12), { rz: Math.PI / 2, x: face * 0.75, color: 0x33363a }, PM.metal); for (let k = 0; k < 5; k++) { b.box(0.03, rr * 0.95, 0.06, { x: face * 0.92, order: 'XYZ', rx: k * Math.PI * 0.4, color: col }); b.parts[b.parts.length - 1].userData.p = met; } return b.build(true); }
  // 살: [개수, 두 갈래 벌림, 폭 안쪽, 폭 바깥쪽, 휘어짐]
  const sp = [[5, 0.13, 0.042, 0.03, 0], [10, 0, 0.03, 0.026, 0.12], [7, 0.09, 0.034, 0.026, 0], [6, 0.12, 0.034, 0.03, 0.05], [5, 0.2, 0.03, 0.022, 0], [24, 0, 0.007, 0.007, 0.3], [9, 0, 0.05, 0.085, 0.35], [8, 0, 0.045, 0.04, 0], [1, 0, 0, 0, 0]][style];
  if (style === 8) { add(new THREE.LatheGeometry(V([[0.001, W2 * 0.86], [rr * 0.35, W2 * 0.95], [rr * 0.94, W2 * 0.9]].map(([x, y]) => [x, y * sx])), seg), { rz: -Math.PI / 2, color: col }, met); }
  else for (let k = 0; k < sp[0]; k++) for (const o of sp[1] ? [-1, 1] : style === 5 ? [k % 2 ? 1 : -1] : [0]) {
    const a = k / sp[0] * Math.PI * 2, g = new THREE.BoxGeometry(0.034, rr * 0.84, 1, 1, 3, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / (rr * 0.84) + 0.5, wd = lerp(sp[2], sp[3], t); p.setX(i, p.getX(i) * (style === 5 ? 0.25 : 1) - sx * 0.05 * (1 - t) * (style === 5 ? -0.4 : 1) + sx * 0.012 * Math.sin(t * Math.PI)); p.setZ(i, p.getZ(i) * wd * 2 + o * sp[1] * t * rr * (style === 5 ? 0 : 1) + (sp[4] ? sp[4] * rr * t * t * (o || 1) * sx : 0)); p.setY(i, p.getY(i) + rr * 0.5); }
    g.rotateX(a); const h = g.toNonIndexed(); h.computeVertexNormals(); add(h, { x: face, color: col }, met);
  }
  add(new THREE.CylinderGeometry(rr * 0.17, rr * 0.22, 0.07, 18), { rz: -sx * Math.PI / 2, x: face - sx * 0.035, color: col }, met); add(new THREE.CylinderGeometry(rr * 0.085, rr * 0.095, 0.085, 12), { rz: -sx * Math.PI / 2, x: face - sx * 0.03, color: style === 5 ? 0xe5e8ea : 0x16181a }, style === 5 ? PM.chrome : PM.plastic);
  if (!lod && style !== 5 && style !== 8) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; add(new THREE.CylinderGeometry(0.009, 0.009, 0.03, 6), { rz: Math.PI / 2, x: face - sx * 0.002, y: Math.cos(a) * rr * 0.15, z: Math.sin(a) * rr * 0.15, color: 0x9a9fa3 }, PM.metal); }
  if (style !== 8) { // 브레이크 디스크
    const d = new THREE.RingGeometry(rr * 0.3, rr * 0.76, lod ? 24 : 40, 1); d.rotateY(sx * Math.PI / 2); add(d, { x: face - sx * 0.115, color: 0x8d9296 }, PM.metal); add(new THREE.CylinderGeometry(rr * 0.76, rr * 0.76, 0.028, lod ? 20 : 36, 1, true), { rz: Math.PI / 2, x: face - sx * 0.13, color: 0x6a6e72 }, PM.metal);
    if (!lod) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, q = rr * (0.42 + 0.12 * (k % 3)), h = new THREE.CircleGeometry(0.006, 5); h.rotateY(sx * Math.PI / 2); add(h, { x: face - sx * 0.1135, y: Math.cos(a) * q, z: Math.sin(a) * q, color: 0x16181a }, PM.plastic); }
    add(new THREE.CylinderGeometry(rr * 0.9, rr * 0.9, 0.01, 24), { rz: Math.PI / 2, x: face - sx * 0.17, color: 0x060607 }, PM.plastic);
  }
  return b.build(true);
}

// ───────── 차체 외 부품 ─────────
const topY = (D, x, z) => { let lo = 1, hi = 2; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (section(D, z, m)[0] > x) lo = m; else hi = m; } return section(D, z, hi)[1]; };
const wide = (D, z) => Math.max(section(D, z, 0.4)[0], section(D, z, 0.5)[0], section(D, z, 0.6)[0]);
const foil = (w, c, th = 0.13, camber = 0.06, tw = 0) => { // 날개 단면을 좌우로 늘린 판
  const s = new THREE.Shape(), P = []; for (let i = 0; i <= 9; i++) { const u = (1 - Math.cos(i / 9 * Math.PI)) / 2; P.push([u, camber * 4 * u * (1 - u) + th * 1.4 * (0.6 * Math.sqrt(u) - 0.6 * u) + 0.002]); } for (let i = 8; i >= 1; i--) { const u = (1 - Math.cos(i / 9 * Math.PI)) / 2; P.push([u, camber * 4 * u * (1 - u) - th * 0.7 * (0.6 * Math.sqrt(u) - 0.6 * u)]); }
  P.forEach(([u, v], i) => (i ? s.lineTo((0.5 - u) * c, -v * c) : s.moveTo((0.5 - u) * c, -v * c))); const g = new THREE.ExtrudeGeometry(s, { depth: w * 2, bevelEnabled: false, steps: tw ? 8 : 1 }); g.translate(0, 0, -w); g.rotateY(-Math.PI / 2); if (tw) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.pow(Math.abs(p.getX(i)) / w, 2); p.setY(i, p.getY(i) + tw * k); } g.computeVertexNormals(); } return g;
};
const tube = (pts, r, seg = 24, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rs, false);
export function parts(D, b, det) {
  const X = D.x || {}, hw = D.W / 2, L2 = D.L / 2, hi = det > 0.7, add = (g, o, m) => { b.add(g, o); g.userData.p = m; return g; }, box = (w, h, d, o, m) => add(new THREE.BoxGeometry(w, h, d), o, m), rod = (a, c, r, col, m, seg = 8) => { const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...d), g = new THREE.CylinderGeometry(r, r, l, seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(d[0] / l, d[1] / l, d[2] / l))); add(g, { x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, z: (a[2] + c[2]) / 2, color: col }, m); };
  const C1 = 0x0d0e10, yb = Math.min(...D.body.map(r => r[7])), zF = L2 - D.cap[0];
  if (!D.open) box(D.W - 0.24, 0.03, D.L - 0.55, { y: yb + 0.015, color: 0x070708 }, PM.plastic);
  if (!D.open) for (const w of D.wb) for (const sx of [1, -1]) { // 휠하우스
    const g = new THREE.CylinderGeometry(D.arch + 0.004, D.arch + 0.004, 0.42, hi ? 20 : 9, 3, true, -Math.PI / 2, Math.PI); g.rotateZ(Math.PI / 2); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } const nn = g.attributes.normal.array; for (let i = 0; i < nn.length; i++) nn[i] = -nn[i];
    const h = new THREE.BoxGeometry(0.02, D.arch + 0.3, D.arch * 2, 1, 1, 6); h.translate(-sx * 0.2, 0.08, 0);
    for (const q of [g, h]) { q.translate(sx * (hw - 0.3), D.rw + 0.02, w); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const ax = Math.abs(p.getX(i)), z = p.getZ(i), S1 = section(D, z, 1); p.setY(i, Math.min(p.getY(i), (ax < S1[0] ? topY(D, ax, z) : S1[1]) - 0.045)); p.setX(i, Math.sign(p.getX(i)) * Math.min(ax, section(D, z, Math.min(0.97, sideT(D, z, p.getY(i))))[0] - 0.02)); } add(q, { color: 0x060606 }, PM.plastic); }
    for (const e of [1, -1]) { const z = w + e * (D.arch + 0.004), y0 = curve(D.body, z)[7], y1 = D.rw + 0.06; if (y1 > y0) box(0.44, y1 - y0, 0.012, { x: sx * (wide(D, z) - 0.25), y: (y0 + y1) / 2, z, color: 0x060606 }, PM.plastic); }
    // 바퀴 아치 테두리
    const N = hi ? 21 : Math.max(6, Math.round(14 * det)), lw = X.lip ? X.lip[0] : 0.018, lo = X.lip ? X.lip[1] : 0.004, ps = [], ns = [], id = []; for (let k = 0; k <= N; k++) { const th = Math.PI * k / N, cz = -Math.cos(th), sy = Math.sin(th), at = rr => { const z = w + cz * rr, y = D.rw + 0.02 + sy * rr; return [section(D, z, Math.min(0.97, sideT(D, z, y)))[0], y, z]; }, p0 = at(D.arch + lw), p1 = at(D.arch + lw * 0.3), p2 = at(D.arch); ps.push(sx * (p0[0] + 0.002), p0[1], p0[2], sx * (p1[0] + lo), p1[1], p1[2], sx * (p2[0] + lo), p2[1] - sy * 0.004, p2[2] - cz * 0.004, sx * (p2[0] - 0.05), p2[1] - sy * 0.004, p2[2] - cz * 0.004); ns.push(sx * 0.7, sy * 0.7, cz * 0.7, sx, 0, 0, sx * 0.7, -sy * 0.7, -cz * 0.7, 0, -sy, -cz); if (k < N) for (let q = 0; q < 3; q++) { const a = k * 4 + q, e = a + 4; if (sx > 0) id.push(a, a + 1, e, a + 1, e + 1, e); else id.push(a, e, a + 1, a + 1, e, e + 1); } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3)); G.setIndex(id); add(G, { color: X.lip ? X.lip[2] ?? 0x131416 : 0x17181a }, X.lip && X.lip[3] ? 1 : PM.plastic);
  }
  const outline = (z, y, grow, n = 14) => { const P = []; const r = D.cap[0], ws = section(D, zF, 0.12)[0], rz = r * (D.frz ?? 0.5), bow = r - rz, pz = D.fp ? curve(D.fp, y)[1] : 0; for (let k = 0; k <= n; k++) { const x = ws * (k / n); P.push([x + (k === n ? grow : 0), zF + rz * (k === n ? 0.35 : 1) + bow * (1 - Math.pow(x / ws, D.bowp ?? 2.2)) + pz + grow]); } return P; };
  if (X.splitter) { const P = outline(0, 0.16, X.splitter), s = new THREE.Shape(), ws = P[P.length - 1][0]; s.moveTo(-ws, zF - 0.35); s.lineTo(ws, zF - 0.35); for (let i = P.length - 1; i >= 0; i--) s.lineTo(P[i][0], P[i][1]); for (let i = 1; i < P.length; i++) s.lineTo(-P[i][0], P[i][1]); add(new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false }), { rx: Math.PI / 2, y: Math.max(0.085, curve(D.body, zF)[7] + 0.004), color: C1 }, PM.carbon); }
  if (X.skirt) for (const sx of [1, -1]) box(0.09, 0.045, D.wb[0] - D.wb[1] - D.arch * 2 - 0.06, { x: sx * (section(D, 0, 0.1)[0] + X.skirt - 0.03), y: yb + 0.03, z: (D.wb[0] + D.wb[1]) / 2, color: C1 }, PM.carbon);
  if (X.canard) for (const sx of [1, -1]) for (const [y, z] of [[0.36, zF - 0.02], [0.5, zF - 0.1]]) { const x = section(D, z, sideT(D, z, y))[0]; box(0.12, 0.008, 0.3, { x: sx * (x + 0.04), y, z, rx: -0.28, rz: sx * 0.08, color: C1 }, PM.carbon); }
  if (X.diff) { const y = curve(D.body, -L2 + D.cap[1])[7]; box(D.W * 0.7, 0.02, 0.62, { y: y - 0.05, z: -L2 + 0.36, rx: 0.24, color: C1 }, PM.carbon); for (let k = -3; k <= 3; k++) box(0.012, 0.1 * X.diff, 0.46, { x: k * D.W * 0.1, y: y - 0.075, z: -L2 + 0.32, rx: 0.2, color: C1 }, PM.carbon); }
  for (const [x, y, r, dz = 0, oval = 1, tip = 0xa8a5a0] of X.ex || []) for (const sx of x ? [1, -1] : [1]) { add(new THREE.CylinderGeometry(r, r * 0.97, 0.2, hi ? 24 : 10, 1, true), { rx: Math.PI / 2, x: sx * x, y, z: -L2 + 0.075 + dz, sx: oval, color: tip }, PM.chrome); const q = add(new THREE.RingGeometry(r * 0.86, r * 1.02, hi ? 24 : 10), { ry: Math.PI, x: sx * x, y, z: -L2 - 0.024 + dz, sx: oval, color: tip }, PM.chrome); void q; add(new THREE.CircleGeometry(r * 0.88, hi ? 20 : 8), { ry: Math.PI, x: sx * x, y, z: -L2 + 0.0 + dz, sx: oval, color: 0x030303 }, PM.plastic); }
  if (X.wing) { const g = X.wing, y0 = g.base ?? topY(D, g.st, g.z + 0.06), t = X.wing.col ?? C1, pm = g.paint ? 1 : PM.carbon; add(foil(g.w, g.c, 0.12, 0.08, g.tw || 0), { x: 0, y: g.y, z: g.z, rx: g.a ?? 0.14, color: g.paint ? 0xffffff : t }, pm); if (g.flap) add(foil(g.w, g.c * 0.42, 0.1, 0.1), { y: g.y + g.c * 0.22, z: g.z - g.c * 0.6, rx: 0.5, color: C1 }, PM.carbon);
    for (const sx of [1, -1]) { if (g.swan) { add(tube([[sx * g.st, y0, g.z + 0.34], [sx * g.st, (y0 + g.y) / 2 + 0.06, g.z + 0.27], [sx * g.st, g.y + 0.12, g.z + 0.1], [sx * g.st, g.y + 0.035, g.z - 0.02]], 0.014, 14, 6), { color: C1 }, PM.carbon); } else if (g.st) box(0.022, g.y - y0 + 0.05, g.c * 0.42, { x: sx * g.st, y: (g.y + y0) / 2 - 0.02, z: g.z + 0.05, rx: 0.12, color: g.paint ? 0xffffff : C1 }, pm); if (g.plate) box(0.012, g.plate, g.c * 1.15, { x: sx * (g.w + 0.004), y: g.y - g.plate * 0.12, z: g.z - 0.01, color: C1 }, PM.carbon); } }
  if (X.lipR) { // 트렁크 끝 스포일러 (매끈한 띠)
    const z = -L2 + D.cap[1] + 0.05, S1 = section(D, z, 1), n = hi ? 24 : 8, ps = [], id = []; for (let k = 0; k <= n; k++) { const u = k / n * 2 - 1, x = u * S1[0] * 0.95, e = 1 - Math.pow(Math.abs(u), 6), y = topY(D, Math.abs(x), z), zz = z - 0.02 + 0.05 * u * u, h = X.lipR * (0.25 + 0.75 * e); ps.push(x, y - 0.012, zz + 0.09, x, y + h * 0.5, zz, x, y + h, zz - 0.085, x, y + h - 0.012, zz - 0.09, x, y - 0.02, zz - 0.05); if (k < n) for (let q = 0; q < 4; q++) { const a = k * 5 + q, b = a + 5; id.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setIndex(id); const h2 = g.toNonIndexed(); h2.computeVertexNormals(); add(h2, { color: X.lipC ?? C1 }, X.lipC === 0xffffff ? 1 : PM.gloss);
  }
  if (X.fin) { const s = new THREE.Shape(); X.fin.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); const g = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }); g.rotateY(-Math.PI / 2); add(g, { x: 0.007, color: 0xffffff }, 1); }
  for (const [x, z, w, l, h, col = 0] of X.scoop || []) for (const sx of x ? [1, -1] : [1]) { const g = new THREE.BoxGeometry(w, h, l, 4, 2, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = clamp(p.getZ(i) / l + 0.5, 0, 1), v = p.getY(i) / h + 0.5; p.setY(i, v * h * (0.1 + 0.9 * Math.pow(u, 0.7)) * (1 - 0.25 * (2 * p.getX(i) / w) ** 4)); } g.computeVertexNormals(); const y = Math.min(topOf(D, x, z + l / 2), topOf(D, x, z - l / 2)) - 0.012; add(g, { x: sx * x, y, z, color: col || 0xffffff }, col ? PM.carbon : 1); box(w * 0.86, h * 0.68, 0.01, { x: sx * x, y: y + h * 0.5, z: z + l / 2 + 0.002, color: 0x040405 }, PM.plastic); }
  if (X.louver) for (const [x, z, w, n, d] of X.louver) for (const sx of x ? [1, -1] : [1]) for (let k = 0; k < n; k++) { const zz = z - k * d; box(w, 0.012, d * 0.72, { x: sx * x, y: topOf(D, x, zz) + 0.008, z: zz, rx: 0.3, color: 0x0a0b0c }, PM.gloss); }
  if (X.handle) for (const z of X.handle) for (const sx of [1, -1]) { const y = X.handY ?? 0.78, x = section(D, z, sideT(D, z, y))[0]; box(0.022, 0.022, 0.17, { x: sx * (x + 0.006), y, z, color: X.chrome ? 0xdfe3e6 : 0xffffff }, X.chrome ? PM.chrome : 1); }
  if (X.plate) for (const [y, dir, up] of [[X.plate[0], 1, 0], [X.plate[1], -1, 0]]) { if (!y) continue; const z = dir > 0 ? L2 + (D.fp ? curve(D.fp, y)[1] : 0) + 0.008 : -L2 - (D.rp ? curve(D.rp, y)[1] : 0) - 0.008; const g = new THREE.PlaneGeometry(0.5, 0.11); if (dir < 0) g.rotateY(Math.PI); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setX(i, lerp(0.79, 0.998, uv.getX(i))); uv.setY(i, 1 - lerp(0.9975, 0.9025, uv.getY(i))); } b.add(g, { y, z, rx: up, color: 0xffffff }); g.userData.p = 0; g.userData.uv = 1; box(0.52, 0.125, 0.012, { y, z: z - dir * 0.009, color: 0x101113 }, PM.plastic); }
  if (X.spot) for (const [x, y, z, r] of X.spot) for (const sx of [1, -1]) { add(new THREE.SphereGeometry(r, hi ? 16 : 8, 8, 0, Math.PI * 2, 0, Math.PI / 2), { rx: -Math.PI / 2, x: sx * x, y, z: z - 0.01, sy: 0.7, color: 0x131416 }, PM.gloss); add(new THREE.CircleGeometry(r * 0.88, hi ? 20 : 8), { x: sx * x, y, z: z + 0.002, color: 0xdfe8f0 }, PM.gloss); }
  if (X.roof) box(X.roof[0], X.roof[2], X.roof[1], { y: X.roof[3], z: X.roof[4], color: X.roof[5] ?? C1 }, PM.plastic);
  if (X.rail) for (const sx of [1, -1]) add(tube([[sx * X.rail[0], X.rail[1], X.rail[2]], [sx * X.rail[0], X.rail[1] + 0.05, X.rail[2] - 0.12], [sx * X.rail[0], X.rail[1] + 0.05, X.rail[3] + 0.12], [sx * X.rail[0], X.rail[1], X.rail[3]]], 0.013, 16, 6), { color: 0x1a1b1d }, PM.gloss);
  if (X.bumper) for (const [z, y, dir] of X.bumper) { const x = wide(D, z * 0.97) * 0.98; add(tube([[-x, y, z - dir * 0.22], [-x * 0.93, y, z - dir * 0.04], [-x * 0.5, y, z + dir * 0.03], [0, y, z + dir * 0.045], [x * 0.5, y, z + dir * 0.03], [x * 0.93, y, z - dir * 0.04], [x, y, z - dir * 0.22]], 0.032, hi ? 40 : 14, 8), { color: 0xe6e9eb }, PM.chrome); }
  if (X.screen) { const [z, y0, y1, w, rake] = X.screen; add(tube([[-w, y0, z], [-w * 0.96, lerp(y0, y1, 0.6), z - rake * 0.6], [-w * 0.8, y1, z - rake], [w * 0.8, y1, z - rake], [w * 0.96, lerp(y0, y1, 0.6), z - rake * 0.6], [w, y0, z]], 0.012, 30, 6), { color: 0xd9dde0 }, PM.chrome); }
  if (hi && X.wiper !== 0 && D.can && !D.open) { const z = D.can[D.can.length - 1][0] - 0.07; for (const x of X.wiper ? [0.1] : [0.42, -0.12]) { const P = [[x, z], [x - 0.24, z - 0.07], [x - 0.5, z - 0.1]].map(([a, c]) => [a, topOf(D, Math.abs(a), c) + 0.018, c]); add(tube(P, 0.006, 8, 5), { color: 0x0a0a0b }, PM.plastic); } }
  if (X.ant) { const z = X.ant, y = canP(D, z, Math.PI / 2)[1]; const s = new THREE.Shape(); s.moveTo(0.09, 0); s.lineTo(-0.08, 0); s.lineTo(-0.075, 0.055); s.quadraticCurveTo(0.0, 0.05, 0.09, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); g.rotateY(-Math.PI / 2); add(g, { x: 0.01, y: y - 0.006, z, color: 0xffffff }, 1); }
  if (D.extra) D.extra({ add, box, rod, tube, foil, PM, THREE, D, hi, topY: (x, z) => topY(D, x, z), sec: (z, t) => section(D, z, t) });
}
const topOf = (D, x, z) => { const c = D.can; if (c && z > c[0][0] && z < c[c.length - 1][0]) { let lo = 0, hi = Math.PI / 2; for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (canP(D, z, m)[0] > x) lo = m; else hi = m; } const q = canP(D, z, hi); if (q[0] <= x + 0.02) return Math.max(q[1], topY(D, x, z)); } return topY(D, x, z); };
// 도장이 필요한 부품 (사이드미러)
function mirrors(D, det) {
  const out = [], m = (D.x || {}).mir; if (!m) return out; for (const sx of [1, -1]) { const g = new THREE.SphereGeometry(1, det > 0.7 ? 18 : 8, det > 0.7 ? 12 : 6); g.scale(0.115, 0.066, 0.085); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.03) p.setZ(i, -0.03); g.computeVertexNormals(); g.translate(sx * (D.W / 2 + (m[2] ?? 0.03)), m[1] + 0.05, m[0]); out.push(g); const s = new THREE.BoxGeometry(0.17 + (m[2] ?? 0.03), 0.018, 0.05); s.translate(sx * (D.W / 2 - 0.09), m[1] + 0.012, m[0] - 0.005); out.push(s); } return out;
}
const setUV = (g, [u, v]) => { const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = u; a[i * 2 + 1] = 1 - v; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };
// 스티커: 표면을 따라가는 조각. [종류, u0, u1, ...]  side: z0,z1,y0,y1 / top: x중심, z0, z1, 반폭
function decals(D, b, det) {
  const Y0 = AT.dec[1] + 0.003, Y1 = AT.dec[3] - 0.003;
  for (const d of D.stick || []) {
    const [kind, u0, u1, a0, a1, a2, a3] = d, nx = det > 0.7 ? 10 : 4, ny = det > 0.7 ? 5 : 2;
    for (const sx of kind === 'side' ? [1, -1] : [1]) {
      const pos = [], nor = [], uv = [], id = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const u = i / nx, v = j / ny; let p, n;
        if (kind === 'side') { const z = sx > 0 ? lerp(a1, a0, u) : lerp(a0, a1, u), y = lerp(a3, a2, v), q = surf(D, z, sideT(D, z, y), 0); p = [q[0] * sx, q[1], z]; n = [q[3][0] * sx, q[3][1], q[3][2]]; }
        else { const x = lerp(a0 + a3, a0 - a3, u) * (kind === 'top' ? 1 : 1), z = lerp(a1, a2, v), ax = Math.abs(x), e = 0.03, y = topOf(D, ax, z); p = [x, y, z]; n = nrm2([-(topOf(D, Math.abs(x + e), z) - topOf(D, Math.abs(x - e), z)) / (2 * e), 1, -(topOf(D, ax, z + e) - topOf(D, ax, z - e)) / (2 * e)]); }
        pos.push(p[0] + n[0] * 0.005, p[1] + n[1] * 0.005, p[2] + n[2] * 0.005); nor.push(...n); uv.push(lerp(u0, u1, u), 1 - lerp(Y0, Y1, v)); if (i < nx && j < ny) { const k = j * (nx + 1) + i; id.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); b.add(g, { color: 0xffffff }); g.userData.uv = 1;
      // 면 방향 확인 후 뒤집기
      const ix = g.index.array, A = 0, a = [pos[ix[A] * 3], pos[ix[A] * 3 + 1], pos[ix[A] * 3 + 2]], B = [pos[ix[1] * 3], pos[ix[1] * 3 + 1], pos[ix[1] * 3 + 2]], C = [pos[ix[2] * 3], pos[ix[2] * 3 + 1], pos[ix[2] * 3 + 2]], f = nrm(sub(B, a), sub(C, a)); if (f[0] * nor[0] + f[1] * nor[1] + f[2] * nor[2] < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
    }
  }
}
// 밖에서 보이는 실내: 시트, 대시보드, 핸들, 운전자
function interior(D, eye, det) {
  const b = new GeoBuilder(), I = D.int || {}, add = (g, o, m) => { b.add(g, o); g.userData.p = m; return g; }, box = (w, h, d, o, m = PM.cloth) => add(new THREE.BoxGeometry(w, h, d), o, m), dx = I.x ?? 0.37, C = I.c ?? 0x1c1d21, A = I.a ?? 0x2c2e33, [ey, ez] = eye, hi = det > 0.7;
  const round = (w, h, d, r) => { const g = new THREE.BoxGeometry(w, h, d, 4, 5, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; p.setX(i, p.getX(i) * (1 - r * y * y * y * (y > 0 ? 1 : 0))); p.setZ(i, p.getZ(i) + 0.05 * x * x * (1 - 0.4 * y)); } g.computeVertexNormals(); return g; };
  const c0 = D.can ? D.can[0][0] : -0.9, c1 = D.can ? D.can[D.can.length - 1][0] : 0.6, y0 = ey - 0.5;
  box(D.W * 0.8, 0.03, c1 - c0 - 0.2, { y: y0 - 0.12, z: (c0 + c1) / 2, color: 0x08090a }, PM.plastic);
  box(I.one ? (D.open ? 0.4 : 0.56) : D.W * 0.74, 0.16, 0.34, { y: ey - (D.open ? 0.34 : I.one ? 0.34 : 0.27), z: ez + (D.open ? 0.72 : 0.83), rx: 0.12, color: 0x15161a }, PM.plastic);
  for (const sx of I.one ? [0] : [dx, -dx]) { add(round(0.46, 0.66, 0.13, 0.28), { x: sx, y: ey - 0.36, z: ez - 0.3, rx: -0.22, color: C }, PM.cloth); add(round(0.2, 0.2, 0.09, 0.2), { x: sx, y: ey + 0.02, z: ez - 0.33, rx: -0.12, color: C }, PM.cloth); if (hi) box(0.05, 0.56, 0.02, { x: sx, y: ey - 0.36, z: ez - 0.218, rx: -0.22, color: A }); }
  if (I.back) box(D.W * 0.62, 0.5, 0.14, { y: ey - 0.38, z: ez - 1.12, rx: -0.3, color: C });
  if (I.cage) { const P = (x, y, z) => [x, y, z], w = D.W * 0.3; add(tube([P(-w, y0, ez - 0.5), P(-w * 0.96, ey + 0.1, ez - 0.46), P(-w * 0.7, ey + 0.2, ez - 0.45), P(w * 0.7, ey + 0.2, ez - 0.45), P(w * 0.96, ey + 0.1, ez - 0.46), P(w, y0, ez - 0.5)], 0.02, 24, 6), { color: 0xd8dade }, PM.plastic); add(tube([P(-w * 0.9, ey - 0.2, ez - 0.48), P(w * 0.9, ey + 0.12, ez - 0.47)], 0.018, 4, 6), { color: 0xd8dade }, PM.plastic); }
  // 핸들
  { const g = new THREE.TorusGeometry(0.17, 0.017, 8, hi ? 28 : 12); add(g, { x: dx, y: ey - 0.24, z: ez + 0.45, rx: 0.38, color: 0x141416 }, PM.cloth); box(0.3, 0.05, 0.03, { x: dx, y: ey - 0.24, z: ez + 0.46, rx: 0.38, color: 0x1c1d20 }, PM.plastic); }
  // 운전자
  const suit = I.suit ?? 0x2a3550, race = I.helmet; add(new THREE.SphereGeometry(1, hi ? 20 : 10, hi ? 14 : 8), { x: dx, y: ey + 0.005, z: ez - 0.02, sx: race ? 0.135 : 0.083, sy: race ? 0.145 : 0.112, sz: race ? 0.155 : 0.1, color: race || 0xc99a78 }, race ? PM.gloss : PM.cloth);
  if (race) add(new THREE.SphereGeometry(1, 18, 10, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.34, Math.PI * 0.24), { x: dx, y: ey + 0.005, z: ez - 0.015, sx: 0.138, sy: 0.148, sz: 0.158, color: 0x0a0c10 }, PM.gloss); else add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), { x: dx, y: ey + 0.022, z: ez - 0.034, sx: 0.09, sy: 0.108, sz: 0.108, color: 0x15110e }, PM.cloth);
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), { x: dx, y: ey - 0.13, z: ez - 0.04, color: race ? 0x1a1a1c : 0xc99a78 }, PM.cloth); add(new THREE.SphereGeometry(1, 14, 10), { x: dx, y: ey - 0.36, z: ez - 0.1, sx: 0.2, sy: 0.25, sz: 0.13, color: suit }, PM.cloth);
  for (const s of [1, -1]) { const sh = [dx + s * 0.19, ey - 0.21, ez - 0.07], el = [dx + s * 0.24, ey - 0.38, ez + 0.16], ha = [dx + s * 0.165, ey - 0.225, ez + 0.43]; add(tube([sh, el, ha], 0.042, 10, 8), { color: suit }, PM.cloth); add(new THREE.SphereGeometry(0.043, 8, 6), { x: ha[0], y: ha[1], z: ha[2], color: race ? 0x1a1b1e : 0xc99a78 }, PM.cloth); }
  return b;
}

// ───────── 재질 ─────────
// 도장색은 아틀라스에서 램프·고정색이 아닌 곳에만, 램프는 상태에 따라 발광, paint 음수는 부품 재질
const PAINT = (inst, cut) => ({
  vpars: `varying vec3 vObj; varying vec3 vTint; varying vec4 vLamp; varying float vPt; attribute float paint; ${inst ? 'attribute vec4 aLamp;' : 'uniform vec3 uPaint; uniform vec4 uLamp;'}`,
  vcolor: `vObj=position; vPt=paint; vColor.xyz=color; ${inst ? 'vTint=mix(vec3(1.),instanceColor,max(paint,0.)); vLamp=aLamp;' : 'vTint=mix(vec3(1.),uPaint,max(paint,0.)); vLamp=uLamp;'}`,
  pars: 'varying vec3 vObj; varying vec3 vTint; varying vec4 vLamp; varying float vPt; uniform sampler2D uLM; vec4 lm_; float coat_;',
  color: `lm_=texture2D(uLM,vMapUv); ${cut ? 'if(lm_.a<.3||diffuseColor.a<.45) discard;' : 'if(diffuseColor.a<.45) discard;'} { float t_=(1.-min(1.,(lm_.r+lm_.g+lm_.b)*3.))*smoothstep(.62,.95,lm_.a); diffuseColor.rgb*=mix(vec3(1.),vTint,t_); }
    if(vPt<-1.5&&vPt>-2.5){ vec2 q_=vObj.xz*150.+vObj.y*vec2(110.,150.); float f_=clamp(1.6-length(fwidth(q_))*1.6,0.,1.); vec2 c_=floor(q_); float w_=mod(c_.x+c_.y*3.,4.)<1.5?1.:0.; diffuseColor.rgb=mix(diffuseColor.rgb*1.4,mix(vec3(.012),vec3(.05,.052,.056),w_),f_); }`,
  rough: `coat_=1.; if(vPt<-.5){ int m_=int(-vPt+.5); roughnessFactor=m_==1?.9:m_==2?.48:m_==3?.09:m_==4?.3:m_==5?.55:m_==6?.12:.82; metalnessFactor=(m_==3||m_==4)?.95:0.; coat_=m_==6?1.:m_==2?.12:0.; }
    else { float dk_=smoothstep(.05,.0,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); roughnessFactor=mix(roughnessFactor,.3,dk_); metalnessFactor*=1.-dk_; if(lm_.a<.9&&lm_.a>.3) metalnessFactor*=.25; }`,
  emissive: 'totalEmissiveRadiance+=lm_.r*vLamp.w*vec3(1.,.94,.84)+lm_.g*(1.-step(.5,lm_.b)*.6)*vec3(1.,.025,.012)*vLamp.x+lm_.b*vec3(1.,.36,.0)*(vObj.x>0.?vLamp.y:vLamp.z);',
  coat: 'coat_',
});
const lowFix = p => (isLow() ? { ...p, rough: '' } : p);
// 유리: 얇게 비치면서 하늘과 주변을 반사
function glassMat(lm) {
  if (isLow()) return null; const m = carPaint({ color: 0x0b0f12, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }, { key: 'glass', uniforms: { uLM: { value: lm } }, vpars: 'varying vec2 vGuv;', vcolor: 'vGuv=uv;', pars: 'varying vec2 vGuv; uniform sampler2D uLM;', color: 'if(texture2D(uLM,vGuv).a>.4) discard;' });
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; return m;
}
const glassGeo = (D, det) => { const M = new Mesher(); canopy(M, D, det, 0.001); return M.geo(); };

// ───────── 플레이어 차 ─────────
export function buildCar(id, color, eye = [1.1, -0.4]) {
  const D = DESIGNS[id], low = isLow(), A = atlas(D, low ? 1024 : 2048), root = new THREE.Group(), st = D.rim ?? 1, P = new GeoBuilder(); P.add(bodyGeo(D, low ? 0.9 : 1.5), { color: 0xffffff, p: 1 });
  const Q = new GeoBuilder(); parts(D, Q, 1); for (const g of mirrors(D, 1)) Q.add(g, { color: 0xffffff, p: 1 }); decals(D, Q, 1); for (const g of Q.parts) { if (!g.userData.uv) setUV(g, AT.white); P.parts.push(g); }
  const uPaint = { value: new THREE.Color(color) }, uLamp = { value: new THREE.Vector4() }, uni = { uLM: { value: A.lm }, uPaint, uLamp };
  const pm = carPaint({ map: A.map, vertexColors: true, metalness: 0.5, roughness: 0.34 }, { ...lowFix(PAINT(false, !low)), key: 'car' + (low ? 0 : 1), uniforms: uni }); pm.side = THREE.DoubleSide; pm.shadowSide = THREE.DoubleSide;
  const body = new THREE.Mesh(P.build(true), pm); body.castShadow = body.receiveShadow = true; root.add(body);
  if (!low) body.customDepthMaterial = new THREE.MeshDepthMaterial({ map: A.lm, alphaTest: 0.3 }); // 유리로 햇빛이 들어오게
  if (!low) { const I = interior(D, eye, 1); for (const g of I.parts) setUV(g, AT.white); const m = new THREE.Mesh(I.build(true), pm); m.castShadow = false; m.receiveShadow = true; root.add(m); if (D.can) { const g = new THREE.Mesh(glassGeo(D, 1.3), glassMat(A.lm)); g.renderOrder = 3; root.add(g); } if (D.x && D.x.screen) { const [z, y0, y1, w, rake] = D.x.screen, g = new THREE.PlaneGeometry(1, 1, 8, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + 0.5; p.setXYZ(i, u * w * (1 - 0.18 * v * v), lerp(y0, y1, v), z - rake * v + 0.05 * (1 - u * u)); } g.computeVertexNormals(); const s = new THREE.Mesh(g, carPaint({ color: 0x0b0f12, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }, { key: 'scr' })); s.material.blending = THREE.CustomBlending; s.material.blendSrc = THREE.OneFactor; s.material.blendDst = THREE.OneMinusSrcAlphaFactor; s.renderOrder = 3; root.add(s); } }
  // 바퀴: 회전하는 휠 + 고정된 캘리퍼 + 고속에서 살이 번져 보이는 원판
  const wheels = [], tw = D.tw || [0.25, 0.3], bt = blurTex(); D.wb.forEach((z, i) => { for (const sx of [1, -1]) {
    const w = tw[i], r = D.rwr && i ? D.rwr : D.rw, pv = new THREE.Group(); pv.position.set(sx * (D.wx ? D.wx[i] : D.W / 2 - w / 2 - 0.03), r, z); const g = wheelGeo(r, w, sx, st, 0); setUV(g, AT.white); const m = new THREE.Mesh(g, pm); m.castShadow = true; pv.add(m); const rr = r * 0.74;
    if (st !== 8 && st !== 5) { const cb = new GeoBuilder(); for (let k = -2; k <= 2; k++) { const a = k * 0.17 + Math.PI; const q = new THREE.BoxGeometry(0.085, rr * 0.28, rr * 0.19); q.rotateX(-a + Math.PI / 2 + Math.PI / 2 * 0); cb.add(q, { x: sx * (w / 2 * 0.9 - 0.125), y: Math.sin(a) * rr * 0.6 * -1 * 0.25 + Math.sin(k * 0.3) * rr * 0.38, z: -Math.cos(k * 0.3) * rr * 0.6, color: D.cal ?? 0xc81d14 }); } for (const q of cb.parts) { setUV(q, AT.white); q.userData.p = PM.gloss; } const c = new THREE.Mesh(cb.build(true), pm); pv.add(c); }
    let bl = null; if (!low && st !== 8) { const q = new THREE.CircleGeometry(r * 0.75, 36); q.rotateY(sx * Math.PI / 2); bl = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ map: bt, transparent: true, opacity: 0, depthWrite: false, color: new THREE.Color([0x8f9498, 0x1a1b1d, 0xa0a5a9, 0x6d5630, 0x2c2e31, 0xa8adb0, 0x2b2d30, 0xb5b5b0, 0][st]) })); bl.position.x = sx * (w / 2 * 0.93); bl.visible = false; pv.add(bl); }
    root.add(pv); wheels.push({ pivot: pv, mesh: m, blur: bl, front: i === 0, x: pv.position.x, y0: r });
  } });
  // 바닥 그림자(접지감)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(D.W * 1.5, D.L * 1.24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); sh.position.y = 0.015; sh.renderOrder = 2;
  return { id, D, root, body, wheels, blob: sh, uPaint, uLamp, glass: A.panes, lm: A.lm, setPaint: v => uPaint.value.set(v),
    spin(w) { for (let i = 0; i < 4; i++) { const b = wheels[i].blur; if (!b) continue; const k = clamp((Math.abs(w[i]) - 22) / 34, 0, 1); b.visible = k > 0.02; b.material.opacity = k * 0.88; } },
    dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); A.map.dispose(); A.lm.dispose(); sh.geometry.dispose(); sh.material.dispose(); } };
}
let blobT = null, blurT = null;
function blobTex() { if (blobT) return blobT; const c = canvas(64, 128), g = c.getContext('2d'); g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(12, 14, 40, 100); return blobT = new THREE.CanvasTexture(c); }
function blurTex() { if (blurT) return blurT; const c = canvas(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 2, 64, 64, 63); for (const [t, a, v] of [[0, 1, 60], [0.12, 1, 90], [0.2, 1, 200], [0.3, 0.92, 150], [0.6, 0.72, 175], [0.86, 0.7, 210], [0.93, 1, 255], [0.985, 1, 235], [1, 0, 235]]) r.addColorStop(t, `rgba(${v},${v},${v},${a})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); blurT = new THREE.CanvasTexture(c); blurT.colorSpace = THREE.SRGBColorSpace; return blurT; }

// ───────── AI/주차 차량: 바퀴까지 합친 인스턴스 지오메트리와 재질 ─────────
function farWheel(r, w, sx) { const b = new GeoBuilder(); b.add(new THREE.CylinderGeometry(r, r, w, 9, 1, true), { rz: Math.PI / 2, color: 0x121213, p: PM.rubber }); b.add(new THREE.CircleGeometry(r, 9), { ry: sx * Math.PI / 2, x: sx * w / 2, color: 0x1a1a1b, p: PM.rubber }); b.add(new THREE.CircleGeometry(r * 0.62, 7), { ry: sx * Math.PI / 2, x: sx * (w / 2 + 0.01), color: 0x8e9397, p: PM.metal }); return b.build(true); }
export function buildInstanced(id, detail, taxi = false) {
  const D = DESIGNS[id], b = new GeoBuilder(), tiny = detail < 0.2, st = D.rim ?? 1, tw = D.tw || [0.25, 0.3]; b.add(bodyGeo(D, detail), { color: 0xffffff, p: 1 });
  const q = new GeoBuilder(); if (!tiny) { parts(D, q, detail); for (const g of mirrors(D, detail)) q.add(g, { color: 0xffffff, p: 1 }); decals(D, q, detail); if (D.open || D.cabrio) for (const g of interior(D, D.eye || [0.86, -0.12], detail).parts) q.parts.push(g); }
  if (taxi) q.add(new THREE.BoxGeometry(0.62, 0.15, 0.2), { y: 1.52, z: -0.3, color: 0xf2c14a, p: PM.plastic });
  for (const g of q.parts) { if (!g.userData.uv) setUV(g, AT.white); b.parts.push(g); }
  D.wb.forEach((z, i) => { for (const sx of [1, -1]) { const w = tw[i], r = D.rwr && i ? D.rwr : D.rw, g = tiny ? farWheel(r, w, sx) : wheelGeo(r, w, sx, st, detail < 0.7 ? 2 : 1), pa = g.attributes.paint; g.translate(sx * (D.wx ? D.wx[i] : D.W / 2 - w / 2 - 0.03), r, z); setUV(g, AT.white); g.userData.pa = pa; b.parts.push(g); } });
  // 바퀴는 부품별 재질 번호를 이미 갖고 있으므로 합친 뒤 되돌려 쓴다
  const parts0 = b.parts.map(g => [g.attributes.position.count, g.userData.pa ? g.userData.pa.array : null]), G = b.build(true), P = G.attributes.paint.array; let o = 0; for (const [n, a] of parts0) { if (a) P.set(a.subarray(0, n), o); o += n; } return G;
}
const atlasCache = {};
export function instancedMat(id, S = 512) {
  const A = atlasCache[id] || (atlasCache[id] = atlas(DESIGNS[id], S)); const m = carPaint({ map: A.map, vertexColors: true, metalness: 0.4, roughness: 0.36 }, { ...lowFix(PAINT(true, false)), key: 'carI', uniforms: { uLM: { value: A.lm } } }); if (DESIGNS[id].open) m.side = THREE.DoubleSide; return m;
}

// ───────── 여러 대를 한 번에 그리는 묶음 (매 프레임 채움) ─────────
export const lampSet = (brake, night, l, r) => [brake ? 5 : night ? 1.1 : 0, l ? 6 : 0, r ? 6 : 0, night ? 7 : 0.25];
export const L_PROXY = 7; // 그림자·거울·반사에만 보이는 층: 가까운 차를 간단한 모양으로 대신 그린다
export class CarPool {
  constructor(scene, geo, material, cap, cast = true, layer = 0) {
    this.cap = cap; this.lamp = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.lamp.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aLamp', this.lamp);
    const m = this.mesh = new THREE.InstancedMesh(geo, material, cap); m.castShadow = cast; m.receiveShadow = true; m.layers.set(layer); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); scene.add(m); this.n = 0;
  }
  put(M, col, L) { if (this.n >= this.cap) return; const i = this.n++; M.toArray(this.mesh.instanceMatrix.array, i * 16); if (col) col.toArray(this.mesh.instanceColor.array, i * 3); if (L) this.lamp.array.set(L, i * 4); }
  end() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = this.lamp.needsUpdate = true; this.n = 0; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
// 차 밑 그림자 (1x1 크기를 차 크기로 늘려 사용)
export function blobPool(scene, cap) {
  const p = new CarPool(scene, new THREE.PlaneGeometry(1.5, 1.24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), cap, false); p.mesh.renderOrder = 2; return p;
}

// 운전석에서 보이는 보닛: 실제 차체에서 앞유리 앞쪽 면만 골라 같은 버퍼를 함께 쓴다
export function hoodOf(car) {
  const D = car.D, g0 = car.body.geometry, P = g0.attributes.position, V = g0.attributes.uv, zc = D.hoodZ ?? D.can[D.can.length - 1][0] - 0.1, ix = g0.index.array, out = [], cv0 = 1 - AT.can[1], cv1 = 1 - AT.can[3], can = k => V.getY(k) < cv0 && V.getY(k) > cv1 && V.getX(k) < 0.93, m = (D.x || {}).mir;
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if ((P.getZ(a) > zc && P.getZ(b) > zc && P.getZ(c) > zc && !(can(a) && can(b) && can(c))) || (m && Math.abs(P.getX(a)) > D.W / 2 - 0.12 && Math.abs(P.getX(b)) > D.W / 2 - 0.12 && P.getY(a) > m[1] - 0.03 && Math.abs(P.getZ(a) - m[0]) < 0.12)) out.push(a, b, c); }
  const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(out); return g;
}
export { FONT };
