// 서킷: 자체 설계한 5개 코스. 중심선 표본 → 노면/연석/런오프/방호벽/지형/관중석/조명 생성, 노면 질의와 벽 충돌
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, lerp, rng, smooth, wrap } from './util.js';
import * as TX from './textures.js';
import { mat, hook, glowMat } from './gfx.js';
import { roadMat, groundMat, facadeMat, trees, glows, lampMap, NOISE } from './scenery.js';
import { addRidges } from './world.js';
import { maxForce, planMu, G0, RHO } from './cars.js';

// p: [x, z, 높이, 코너 반지름] 꼭짓점 목록. 첫 꼭짓점에서 start(m)만큼 간 곳이 출발선
export const TRACKS = [
  { id: 'nuri', name: '누리 서킷', sub: '입문 · 완만한 코너', w: 13, time: 'day', theme: 'park', bank: 3, off: 16, seed: 3, start: 270,
    p: [[-240, 0, 0, 45], [260, 0, 0, 40], [255, 150, 2, 30], [130, 118, 3, 40], [66, 250, 5, 34], [-62, 252, 5, 28], [-72, 128, 3, 30], [-180, 192, 2, 34], [-292, 108, 1, 38]] },
  { id: 'gaon', name: '가온 인터내셔널', sub: '고속 · 900m 직선', w: 15, time: 'day', theme: 'gp', bank: 5, off: 24, seed: 11, start: 560,
    p: [[-620, 0, 2, 70], [480, 0, 4, 60], [640, 110, 6, 42], [520, 214, 8, 36], [330, 190, 9, 50], [300, 330, 11, 50], [560, 420, 13, 60], [560, 620, 10, 52], [330, 600, 8, 26], [250, 440, 5, 80], [40, 430, 4, 60], [-60, 560, 6, 36], [-180, 520, 7, 38], [-260, 660, 9, 55], [-460, 600, 10, 42], [-400, 330, 6, 105], [-560, 250, 4, 34], [-760, 330, 3, 42], [-800, 120, 2, 75]] },
  { id: 'noeul', name: '노을 해안 서킷', sub: '바닷가 · 고저차', w: 12.5, time: 'golden', theme: 'coast', bank: 4, off: 15, seed: 23, start: 330,
    p: [[-520, 0, 6, 60], [-120, -30, 8, 220], [180, 30, 13, 220], [440, -60, 18, 60], [600, -20, 16, 36], [560, 110, 13, 40], [400, 90, 10, 45], [300, 180, 11, 55], [330, 330, 16, 32], [150, 340, 18, 45], [60, 210, 16, 65], [-130, 180, 13, 48], [-220, 300, 12, 34], [-400, 300, 11, 45], [-420, 130, 9, 50], [-600, 112, 7, 32]] },
  { id: 'gureum', name: '구름재 서킷', sub: '산악 · 고저차 58m', w: 11.5, time: 'day', theme: 'mountain', bank: 5, off: 11, seed: 37, start: 250,
    p: [[-200, 0, 0, 45], [260, 0, 4, 60], [425, 95, 14, 28], [385, 205, 20, 24], [120, 165, 29, 24], [90, 280, 35, 24], [300, 335, 43, 60], [460, 400, 50, 38], [430, 560, 57, 42], [200, 562, 54, 34], [130, 450, 48, 42], [-60, 520, 42, 60], [-150, 660, 37, 38], [-330, 620, 31, 42], [-330, 440, 23, 34], [-180, 385, 17, 24], [-210, 260, 12, 30], [-380, 222, 6, 34], [-405, 60, 1, 45]] },
  { id: 'mirinae', name: '미리내 스트리트', sub: '도심 야간 · 좁은 벽', w: 12.5, time: 'night', theme: 'street', bank: 0, off: 9.2, seed: 51, start: 420,
    p: [[-480, 0, 0, 28], [340, 0, 0, 22], [340, 190, 0, 19], [170, 190, 0, 20], [170, 380, 0, 24], [-60, 380, 0, 24], [-70, 215, 0, 18], [-240, 215, 0, 18], [-240, 440, 0, 26], [-440, 440, 0, 24], [-440, 270, 0, 34], [-480, 218, 0, 34]] },
];
export const trackById = id => TRACKS.find(t => t.id === id) || TRACKS[0];
const DS = 4;

// 중심선 계산 (그래픽 없이도 사용 가능)
export function centreline(D) {
  const P = D.p, n = P.length, raw = [];
  for (let i = 0; i < n; i++) { // 꼭짓점을 반지름 R의 호로 깎는다
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
    const th = Math.PI - Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)), t = Math.min(b[3] * Math.tan(th / 2), la * 0.48, lc * 0.48), p0 = [b[0] + u[0] * t, b[1] + u[1] * t], p1 = [b[0] + v[0] * t, b[1] + v[1] * t];
    const m = [u[0] + v[0], u[1] + v[1]], ml = Math.hypot(...m) || 1, R = t / Math.tan(th / 2), cd = R / Math.cos(th / 2), C0 = [b[0] + m[0] / ml * cd, b[1] + m[1] / ml * cd], a0 = Math.atan2(p0[1] - C0[1], p0[0] - C0[0]), da = wrap(Math.atan2(p1[1] - C0[1], p1[0] - C0[0]) - a0);
    for (let k = 0; k <= 16; k++) raw.push([C0[0] + R * Math.cos(a0 + da * k / 16), C0[1] + R * Math.sin(a0 + da * k / 16), b[2]]);
  }
  const resample = (R, N) => { const L = [0]; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const T = L[R.length], out = []; let j = 0; for (let i = 0; i < N; i++) { const s = T * i / N; while (L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j]), a = R[j], b = R[(j + 1) % R.length]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } return { out, T }; };
  let { out: C, T } = resample(raw, 1200); const N = Math.round(T / DS); ({ out: C, T } = resample(raw, N));
  for (let it = 0; it < 9; it++) C = C.map((c, i) => { const a = C[(i + N - 1) % N], b = C[(i + 1) % N]; return [c[0] * 0.5 + (a[0] + b[0]) * 0.25, c[1] * 0.5 + (a[1] + b[1]) * 0.25, c[2]]; });
  for (let it = 0; it < 90; it++) { const Y = C.map(c => c[2]); C.forEach((c, i) => { c[2] = Y[i] * 0.3 + (Y[(i + N - 1) % N] + Y[(i + 1) % N] + Y[(i + N - 3) % N] + Y[(i + 3) % N]) * 0.175; }); }
  ({ out: C, T } = resample(C, N));
  // 출발선 = 표본 0
  const i0 = Math.round(D.start / (T / N)); C = C.map((_, i) => C[(i + i0) % N]);
  const F = () => new Float32Array(N), o = { N, L: T, ds: T / N, x: F(), z: F(), y: F(), h: F(), k: F(), b: F() };
  C.forEach((c, i) => { o.x[i] = c[0]; o.z[i] = c[1]; o.y[i] = c[2]; const a = C[(i + N - 1) % N], b = C[(i + 1) % N]; o.h[i] = Math.atan2(b[0] - a[0], b[1] - a[1]); });
  for (let i = 0; i < N; i++) o.k[i] = wrap(o.h[(i + 1) % N] - o.h[(i + N - 1) % N]) / (2 * o.ds);
  const blur = (A, w, it) => { for (let q = 0; q < it; q++) { const B = Float32Array.from(A); for (let i = 0; i < N; i++) { let s = 0; for (let j = -w; j <= w; j++) s += B[(i + j + N) % N]; A[i] = s / (2 * w + 1); } } };
  blur(o.k, 1, 2); for (let i = 0; i < N; i++) o.b[i] = Math.tan(clamp(o.k[i] * 60, -1, 1) * (D.bank || 0) * Math.PI / 180); blur(o.b, 4, 3);
  return o;
}
// 최소 곡률 레이싱 라인 (+ = 왼쪽)
export function raceLine(o, half) {
  const { N } = o, a = new Float32Array(N), px = i => o.x[i] + Math.cos(o.h[i]) * a[i], pz = i => o.z[i] - Math.sin(o.h[i]) * a[i];
  for (const st of [12, 6, 3, 1]) for (let it = 0; it < (st === 1 ? 60 : 220); it++) for (let i = 0; i < N; i++) {
    const i1 = (i + N - st) % N, i2 = (i + N - 2 * st) % N, j1 = (i + st) % N, j2 = (i + 2 * st) % N;
    const x = (4 * (px(i1) + px(j1)) - px(i2) - px(j2)) / 6, z = (4 * (pz(i1) + pz(j1)) - pz(i2) - pz(j2)) / 6;
    a[i] = clamp(lerp(a[i], (x - o.x[i]) * Math.cos(o.h[i]) - (z - o.z[i]) * Math.sin(o.h[i]), 0.5), -half, half);
  }
  const X = new Float32Array(N), Z = new Float32Array(N), K = new Float32Array(N); for (let i = 0; i < N; i++) { X[i] = px(i); Z[i] = pz(i); }
  const hd = i => Math.atan2(X[(i + 2) % N] - X[(i + N - 2) % N], Z[(i + 2) % N] - Z[(i + N - 2) % N]), H = X.map((_, i) => hd(i));
  for (let i = 0; i < N; i++) K[i] = wrap(H[(i + 2) % N] - H[(i + N - 2) % N]) / (Math.hypot(X[(i + 2) % N] - X[i], Z[(i + 2) % N] - Z[i]) * 2 || 1);
  return { lat: a, x: X, z: Z, h: H, k: K };
}
// 차량별 속도 계획: 코너 한계 속도 → 제동 구간 → 가속 구간 (오르막·뱅크 포함). skill은 접지력 사용률
export function speedPlan(o, line, S, grip = 1, skill = 1) { // grip: 젖은 노면 × 노면 마찰 배율
  const { N } = o, v = new Float32Array(N), seg = i => Math.hypot(line.x[(i + 1) % N] - line.x[i], line.z[(i + 1) % N] - line.z[i]) || o.ds, vm = S.max / 3.6, kk = grip * skill, gr = i => (o.y[(i + 2) % N] - o.y[(i + N - 2) % N]) / (4 * o.ds);
  const acc = u => planMu(S, u) * kk * (G0 + RHO * S.ClA * u * u / S.m); // 이 속도에서 낼 수 있는 최대 가속도
  for (let i = 0; i < N; i++) { const k = Math.abs(line.k[i]), bk = Math.sign(line.k[i]) * -(-o.b[i]) * G0; let u = vm; if (k > 1e-5) for (let q = 0; q < 12; q++) { const n = Math.min(vm, Math.sqrt(Math.max(1, acc(u) * (1 + Math.max(0, bk) * 0.02) + Math.max(-2, bk)) / k)); if (Math.abs(n - u) < 0.05) { u = n; break; } u = (u + n) / 2; } v[i] = u; }
  const lim = Float32Array.from(v), share = S.drive === 'A' ? 0.95 : S.drive === 'R' ? 0.62 : 0.55, use = (u, i) => { const a = acc(u), l = Math.max(0, u * u * Math.abs(line.k[i]) - Math.max(0, Math.sign(line.k[i]) * o.b[i] * G0)) / a; return a * Math.sqrt(Math.max(0.04, 1 - Math.min(1, l * l))); };
  for (let q = 0; q < 2; q++) for (let j = 2 * N; j > 0; j--) { const i = j % N, p = (j - 1) % N, u = v[i]; v[p] = Math.min(v[p], Math.sqrt(u * u + 2 * seg(p) * Math.max(1, use(u, i) * 0.86 + RHO * S.cdA * u * u / S.m + gr(i) * G0))); }
  for (let j = 0; j < 2 * N; j++) { const i = j % N, p = (j + 1) % N, u = Math.max(v[i], 8), f = Math.min(maxForce(S, u) / S.m, use(u, i) * share) - RHO * S.cdA * u * u / S.m - 0.12 - gr(i) * G0; v[p] = Math.min(v[p], Math.sqrt(Math.max(9, u * u + 2 * seg(i) * f))); }
  let t = 0; for (let i = 0; i < N; i++) t += seg(i) / v[i]; return { v, lim, t };
}

// 노면: 마찰계수, 구름 저항, 요철, 최대 접지 슬립 배율, 비포장 여부, 코스 밖 여부
const SURF = {
  road: { id: 0, mu: 1, drag: 0, bump: 0, pk: 1 }, kerb: { id: 1, mu: 0.95, drag: 0.002, bump: 0.22, pk: 1.05 }, pave: { id: 2, mu: 0.92, drag: 0.006, bump: 0.05, pk: 1, off: true },
  grass: { id: 3, mu: 0.5, drag: 0.05, bump: 0.42, pk: 1.7, loose: 1, off: true }, gravel: { id: 4, mu: 0.5, drag: 0.2, bump: 0.7, pk: 2.2, loose: 1, off: true }, sand: { id: 5, mu: 0.5, drag: 0.14, bump: 0.5, pk: 2.1, loose: 1, off: true },
  dirt: { id: 6, mu: 0.68, drag: 0.01, bump: 0.24, pk: 1.7, loose: 1 }, snow: { id: 7, mu: 0.5, drag: 0.01, bump: 0.12, pk: 1.8, loose: 1 }, deep: { id: 8, mu: 0.36, drag: 0.12, bump: 0.5, pk: 2.2, loose: 1, off: true },
};

function adTex() { // 가상의 스폰서
  const A = [['한들타이어', '#f2c31b', '#111'], ['가람에너지', '#0b5fb8', '#fff'], ['누리오일', '#c8231d', '#fff'], ['MIRAE LUBE', '#111', '#f5f5f5'], ['솔빛은행', '#0f7a4d', '#fff'], ['별하 커피', '#f4efe4', '#4a2b18'], ['REAL DRIVE', '#fff', '#c8231d'], ['온새미 정비', '#2b2f36', '#ffcf33']];
  const c = TX.canvas(1024, 512), g = c.getContext('2d'); A.forEach(([t, bg, fg], i) => { const x = (i % 2) * 512, y = (i >> 1) * 128; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.fillStyle = fg; g.font = `900 76px ${TX.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 256, y + 68, 470); g.fillRect(x, y + 118, 512, 10); }); return TX.toTex(c, false);
}
function crowdTex() { const c = TX.canvas(512, 256), g = c.getContext('2d'), r = rng(9); g.fillStyle = '#3a3d42'; g.fillRect(0, 0, 512, 256); const C = ['#d9d9d6', '#c33a2f', '#2f5fae', '#e2b52a', '#1f2226', '#3d8a55', '#e9e4da', '#7b3f8c', '#ef7f2c']; for (let y = 0; y < 8; y++) for (let x = 0; x < 42; x++) { if (r() < 0.16) continue; const px = x * 12.2 + r() * 3, py = y * 32 + 6 + r() * 4; g.fillStyle = r.pick(C); g.fillRect(px, py + 9, 9, 14); g.fillStyle = r.pick(['#e8c3a0', '#d6a883', '#2a2320']); g.beginPath(); g.arc(px + 4.5, py + 5, 4, 0, 6.3); g.fill(); } return TX.toTex(c); }
function fenceTex() { const c = TX.canvas(64, 64), g = c.getContext('2d'); g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(190,196,200,.9)'; g.lineWidth = 2; g.beginPath(); for (let k = -64; k <= 64; k += 16) { g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); } g.stroke(); return TX.toTex(c); }

export class Track {
  constructor(def, scene, quality) {
    this.D = def; this.q = quality; this.flat = def.theme === 'street'; this.isCity = false; this.grip = 1; this.blocks = [];
    this.root = new THREE.Group(); this.root.name = 'track'; scene.add(this.root);
    const o = this.o = centreline(def); this.N = o.N; this.L = o.L; this.ds = o.ds; this.w = def.w; this.r = rng(def.seed);
    this.line = raceLine(o, def.w / 2 - 1.35);
    this.hint = 0; this._pr = {}; this._x = NaN;
    this.edges(); this.build();
  }
  // 좌(0)/우(1) 벽까지 거리: 이웃 구간과 겹치지 않게
  edges() {
    const { o, N, w, D } = this, off = this.off = [new Float32Array(N), new Float32Array(N)], grav = this.grav = [new Uint8Array(N), new Uint8Array(N)], kerb = this.kerb = [new Uint8Array(N), new Uint8Array(N)];
    const C = 40, grid = new Map(), key = (a, b) => a * 4096 + b; for (let i = 0; i < N; i++) { const k = key(Math.floor(o.x[i] / C) + 2048, Math.floor(o.z[i] / C) + 2048); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    this.near = (x, z, R = 1) => { let b = -1, bd = 1e9; const a = Math.floor(x / C) + 2048, c = Math.floor(z / C) + 2048; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const l = grid.get(key(a + i, c + j)); if (l) for (const q of l) { const d = (o.x[q] - x) ** 2 + (o.z[q] - z) ** 2; if (d < bd) { bd = d; b = q; } } } return [b, Math.sqrt(bd)]; };
    for (let s = 0; s < 2; s++) {
      const sg = s ? -1 : 1, F = off[s];
      for (let i = 0; i < N; i++) {
        const outer = o.k[i] * sg < -0.003, want = w / 2 + D.off * (outer ? 1.15 : 0.8); let L = w / 2 + 2;
        for (; L < want; L += 1) { const [q] = this.near(o.x[i] + Math.cos(o.h[i]) * sg * (L + 1.5), o.z[i] - Math.sin(o.h[i]) * sg * (L + 1.5)); let d = Math.abs(q - i); d = Math.min(d, N - d) * o.ds; if (d > Math.max(9, L * 0.45)) break; }
        F[i] = Math.max(w / 2 + 1.6, L - 0.5);
      }
      for (let it = 0; it < 2; it++) { const B = Float32Array.from(F); for (let i = 0; i < N; i++) { let m = 1e9; for (let j = -2; j <= 2; j++) m = Math.min(m, B[(i + j + N) % N]); F[i] = m; } }
      for (let it = 0; it < 5; it++) { const B = Float32Array.from(F); for (let i = 0; i < N; i++) F[i] = (B[(i + N - 1) % N] + B[i] + B[(i + 1) % N]) / 3; }
      for (let i = 0; i < N; i++) { // 코너 바깥 자갈밭, 안팎 연석
        let c = 0, e = 0; for (let j = -4; j <= 14; j++) c = Math.max(c, -o.k[(i - j + N) % N] * sg); for (let j = -3; j <= 5; j++) e = Math.max(e, Math.abs(o.k[(i - j + N) % N]));
        grav[s][i] = c > 0.009 && F[i] > w / 2 + 6 && D.theme !== 'street' ? 1 : 0; kerb[s][i] = e > 0.0075 && F[i] > w / 2 + 1.9 ? 1 : 0;
      }
    }
  }
  // ───── 질의 ─────
// c: 마지막 위치를 기억하는 곳 (차마다 따로 두면 여러 대가 달려도 빠르다)
  project(x, z, out = {}, c = this) {
    const { o, N } = this, X = o.x, Z = o.z; let i = c.hint, d = i >= 0 && i < N ? (X[i] - x) ** 2 + (Z[i] - z) ** 2 : 1e9;
    if (d > 2500) { const q = this.near(x, z, 2); if (q[0] >= 0) i = q[0]; else { d = 1e12; for (let k = 0; k < N; k++) { const e = (X[k] - x) ** 2 + (Z[k] - z) ** 2; if (e < d) { d = e; i = k; } } } }
    else for (;;) { const a = i + 1 < N ? i + 1 : 0, b = i > 0 ? i - 1 : N - 1, da = (X[a] - x) ** 2 + (Z[a] - z) ** 2, db = (X[b] - x) ** 2 + (Z[b] - z) ** 2; if (da < d) { i = a; d = da; } else if (db < d) { i = b; d = db; } else break; }
    c.hint = i;
    let t = ((x - X[i]) * Math.sin(o.h[i]) + (z - Z[i]) * Math.cos(o.h[i])) / o.ds; if (t < 0) { t += 1; i = i > 0 ? i - 1 : N - 1; } t = clamp(t, 0, 1);
    const j = i + 1 < N ? i + 1 : 0, h = o.h[i] + wrap(o.h[j] - o.h[i]) * t, cx = lerp(X[i], X[j], t), cz = lerp(Z[i], Z[j], t);
    out.i = i; out.t = t; out.s = (i + t) * o.ds; out.h = h; out.lat = (x - cx) * Math.cos(h) - (z - cz) * Math.sin(h); out.b = lerp(o.b[i], o.b[j], t); out.y = lerp(o.y[i], o.y[j], t) - out.lat * out.b; return out;
  }
  // 바퀴 한 개 아래의 높이와 노면: 연석 단면과 노면 굴곡까지 포함
  probe(x, z, c, out) {
    const p = this.project(x, z, out, c), a = Math.abs(p.lat), s = p.lat > 0 ? 0 : 1, i = p.t < 0.5 ? p.i : (p.i + 1) % this.N, e = this.w / 2, q = p.surf = this.surfAt(a, s, i);
    if (q.id === 1) { const u = a - e; p.y += u < 1 ? 0.006 + 0.049 * u + 0.008 * Math.sin(p.s * 7) * u : 0.055 - 0.34 * (u - 1); }
    else if (q.off && q.id !== 2) p.y += -0.03 + (Math.sin(x * 1.9 + z * 0.8) * 0.018 + Math.sin(x * 0.7 - z * 2.3) * 0.014) * (q.id === 4 ? 1.5 : 1);
    else { const R = this.D.rough || 0.25; p.y += R * (Math.sin(p.s * 0.9 + p.lat * 0.6) * 0.0035 + Math.sin(p.s * 2.7 - p.lat * 1.3) * 0.0022 + (q.loose ? Math.sin(x * 1.3 + z * 1.7) * 0.01 : 0)); }
    return p;
  }
  // 이 코스 노면에서의 마찰 배율 (비포장·눈길은 차의 비포장 능력에 따라 다르다)
  muRoad(S) { const q = this.base || SURF.road; return q.loose ? Math.min(1, q.mu * S.loose) : q.mu; }
  surfAt(a, s, i) {
    const e = this.w / 2; if (a <= e) return this.base || SURF.road; if (a < e + 1.25 && this.kerb[s][i]) return SURF.kerb; if (this.flat) return SURF.pave; return this.grav[s][i] && a > e + 2 ? SURF.gravel : SURF[this.D.verge || 'grass'];
  }
  point(s, lat, out = {}) { const { o, N } = this; let f = s / o.ds; f = ((f % N) + N) % N; const i = Math.floor(f), t = f - i, j = (i + 1) % N, h = o.h[i] + wrap(o.h[j] - o.h[i]) * t; out.i = i; out.h = h; out.x = lerp(o.x[i], o.x[j], t) + Math.cos(h) * lat; out.z = lerp(o.z[i], o.z[j], t) - Math.sin(h) * lat; out.b = lerp(o.b[i], o.b[j], t); out.y = lerp(o.y[i], o.y[j], t) - lat * out.b; out.g = (o.y[j] - o.y[i]) / o.ds; return out; }
  lerpAt(A, s) { const N = this.N; let f = s / this.ds; f = ((f % N) + N) % N; const i = Math.floor(f); return lerp(A[i], A[(i + 1) % N], f - i); }
  query(a, b, c, d, out = []) { out.length = 0; return out; }
// 방호벽: 네 모서리를 각각 접촉점으로 처리해 차가 벽을 따라 돌고 긁힌다
  collideVeh(v) {
    const c = v.centerPos(this._cc || (this._cc = {})), S = v.S.half, P = this._cp || (this._cp = { hint: 0 }), M = this._cm || (this._cm = { hint: 0 }); M.hint = v.hint; this.project(c.x, c.z, P, M); v.hint = M.hint;
    const s0 = P.lat > 0 ? 0 : 1; if (Math.abs(P.lat) + S.l + 0.6 < Math.min(this.off[s0][P.i], this.off[s0][(P.i + 1) % this.N]) && Math.abs(P.lat) + S.l + 0.6 < this.off[1 - s0][P.i]) return;
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let push = 0, px = 0, pz = 0, imp = 0;
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? S.l : -S.l, b = k & 1 ? -S.w : S.w, x = c.x + fx * a + fz * b, z = c.z + fz * a - fx * b; this.project(x, z, P, M);
      const s = P.lat > 0 ? 0 : 1, F = this.off[s], n = (P.i + 1) % this.N, d = Math.abs(P.lat) - lerp(F[P.i], F[n], P.t) + 0.12; if (d <= 0) continue;
      const g = s ? 1 : -1, sl = (F[n] - F[P.i]) / this.ds; let ax = Math.cos(P.h) * g + Math.sin(P.h) * sl, az = -Math.sin(P.h) * g + Math.cos(P.h) * sl; const l = Math.hypot(ax, az); ax /= l; az /= l;
      const m = v.hit(x, z, ax, az, 0.08, 0.22); if (m > imp) imp = m; if (d > push) { push = d; px = ax; pz = az; }
    }
    if (push > 0) { v.x += px * push; v.z += pz * push; if (imp > 0.4) v.emit('crash', { imp, what: 'wall' }); }
  }
  setNight(n) { const on = n > 0.05; if (this.lampGlow) this.lampGlow.visible = on; if (this.heads) this.heads.material.color.setRGB(on ? 16 : 0.7, on ? 15.5 : 0.7, on ? 14 : 0.7); }
  setWet(w) { this.grip = w > 0 ? 0.74 : 1; }
  update() { /* 정적 */ }
  dispose() { this.root.removeFromParent(); this.root.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k] && !m.material[k].userData.keep) m.material[k].dispose(); m.material.dispose(); } }); if (this.lamp) this.lamp.tex.dispose(); }

  // ───── 만들기 ─────
  build() {
    const { o, N, w, D, q, r } = this, S = this.root, th = D.theme, CH = 32, nC = Math.ceil(N / CH), e = w / 2, street = th === 'street';
    const X = (i, l) => o.x[i] + Math.cos(o.h[i]) * l, Z = (i, l) => o.z[i] - Math.sin(o.h[i]) * l, Y = (i, l) => o.y[i] - l * o.b[i];
    const add = (b, m, { cast = false, recv = true, name = '' } = {}) => { if (b.empty) return null; const h = new THREE.Mesh(b.build(), m); h.castShadow = cast; h.receiveShadow = recv; h.name = name; h.matrixAutoUpdate = false; S.add(h); return h; };
    // cols: [lat(i), dy(i), color(i)] 여러 열을 잇는 띠
    const ribbon = (i0, i1, cols, skip, uvS = 3.6) => {
      const pos = [], uv = [], col = [], idx = [], c = new THREE.Color(), n = cols.length; let row = 0;
      for (let i = i0; i <= i1; i++, row++) { const k = i % N; for (const [la, dy, cl] of cols) { const l = la(k), x = X(k, l), z = Z(k, l); pos.push(x, Y(k, l) + (dy ? dy(k) : 0), z); uv.push(x / uvS, z / uvS); const v = cl(k); if (v.length) col.push(...v); else { c.set(v); col.push(c.r, c.g, c.b); } } if (row && !(skip && skip((i - 1) % N))) for (let j = 0; j + 1 < n; j++) { const a = (row - 1) * n + j, b = a + 1, d = row * n + j, f = d + 1; idx.push(a, d, b, b, d, f); } }
      if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const grassT = TX.grassTex(), concT = TX.concreteTex(), fT = fenceTex(), adT = adTex();
    const M = { road: roadMat('trk', 'float trk_=0.;'), mark: groundMat('mark', { roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), kerb: groundMat('kerb', { roughness: 0.55 }), grass: groundMat('grass', { map: grassT, roughness: 0.95 }), gravel: groundMat('conc', { map: concT }), wall: mat({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
      fence: mat({ map: fT, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 }), ad: hook(mat({ map: adT, vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }), 'ad', { emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.16*uNight;' }) };
    const cx = i => ({ L: this.line.lat[i] }), G1 = street ? 0x6f7276 : 0xffffff, dirtC = street ? 0x5e6165 : 0xe9e2cc;
    const RC = 9, rc = Array.from({ length: RC }, (_, j) => { const f = j / (RC - 1) * 2 - 1; return [() => f * e, null, i => { const d = Math.abs(f * e - cx(i).L), t = 0.78 + 0.22 * clamp(Math.abs(d - 0.8) / 1.5, 0, 1); return [t, t, t * 1.005]; }]; });
    this.adSpots = [];
    for (let c = 0; c < nC; c++) {
      const i0 = c * CH, i1 = Math.min(N, i0 + CH), B = {}; for (const k of ['road', 'mark', 'kerb', 'grass', 'gravel', 'wall', 'fence', 'ad']) B[k] = new GeoBuilder(); const put = (b, g) => { if (g) b.parts.push(g); };
      put(B.road, ribbon(i0, i1, rc));
      for (let s = 0; s < 2; s++) {
        const sg = s ? -1 : 1, F = this.off[s], ord = a => (s ? a : a.slice().reverse()); // 법선이 위를 보도록 열 순서
        put(B.mark, ribbon(i0, i1, ord([[() => sg * (e - 0.12), () => 0.008, () => 0xd8d8d4], [() => sg * (e - 0.3), () => 0.008, () => 0xd8d8d4]])));
        const kw = i => (this.kerb[s][i] ? 1.25 : 0), base = i => e + kw(i);
        const shC = (street ? 0x7d8085 : 0xffffff);
        for (const gv of [0, 1]) put(gv ? B.gravel : B.grass, ribbon(i0, i1, ord([0, 0.12, 0.5, 1].map(f => [i => sg * lerp(e, F[i], f), i => (f === 0 ? -0.012 : -0.03), () => (gv || street ? (gv ? 0xc9b48c : shC) : f === 0 ? dirtC : G1)])), i => (street ? 1 : this.grav[s][i]) !== gv && !(street && gv === 1)));
        if (!street) put(B.grass, ribbon(i0, i1, ord([[i => sg * F[i], () => 0.02, () => G1], [i => sg * (F[i] + 5), () => -0.35, () => G1], [i => sg * (F[i] + 17), () => -3.4, () => G1]])));
        for (let i = i0; i < i1; i++) {
          const j = (i + 1) % N;
          if (this.kerb[s][i] && this.kerb[s][j]) for (let h = 0; h < 2; h++) { const col = (i * 2 + h) % 2 ? 0xe4e2dc : D.theme === 'coast' ? 0x1f5fae : 0xc02a20, t0 = h / 2, t1 = (h + 1) / 2, V = (t, l, dy) => [lerp(X(i, l), X(j, l), t), lerp(Y(i, l), Y(j, l), t) + dy, lerp(Z(i, l), Z(j, l), t)]; const a = V(t0, sg * (e - 0.02), 0.006), b = V(t1, sg * (e - 0.02), 0.006), c1 = V(t1, sg * (e + 1.0), 0.055), d = V(t0, sg * (e + 1.0), 0.055), c2 = V(t1, sg * (e + 1.25), -0.03), d2 = V(t0, sg * (e + 1.25), -0.03);
            for (const Q of [[a, b, c1, d], [d, c1, c2, d2]]) { const g = new THREE.BufferGeometry(), q4 = s ? Q : [Q[1], Q[0], Q[3], Q[2]]; g.setAttribute('position', new THREE.Float32BufferAttribute([...q4[0], ...q4[2], ...q4[1], ...q4[0], ...q4[3], ...q4[2]], 3)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position.array; for (let t = 0; t < 18; t += 9) for (let m = 0; m < 3; m++) { const tt = p[t + m]; p[t + m] = p[t + 3 + m]; p[t + 3 + m] = tt; } g.computeVertexNormals(); } B.kerb.add(g, { color: col }); } }
          // 방호벽 (안쪽 면 + 윗면 + 바깥 면)
          const corner = Math.abs(o.k[i]) > 0.006, H = street ? 1.05 : 0.95, l0 = sg * F[i], l1 = sg * F[j], t = sg * 0.28, wc = corner ? (i % 2 ? 0xd9d7d0 : D.theme === 'coast' ? 0x2a63ad : 0xb8342a) : 0xb9bab6;
          const wq = (a, b, c3, d3, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c3, ...a, ...c3, ...d3], 3)); g.computeVertexNormals(); const m = g.attributes.normal, p = g.attributes.position; void p; m.needsUpdate = true; B.wall.add(g, { color: col }); };
          const A = (k, l, y) => [X(k, l), Y(k, l) + y, Z(k, l)];
          wq(A(i, l0, -0.3), A(j, l1, -0.3), A(j, l1, H), A(i, l0, H), wc); wq(A(i, l0, H), A(j, l1, H), A(j, l1 + t, H), A(i, l0 + t, H), 0xc7c8c4); wq(A(i, l0 + t, H), A(j, l1 + t, H), A(j, l1 + t, -2.5), A(i, l0 + t, -2.5), 0x9b9c98);
          if (street || (i > N - 60 || i < 60) || (corner && this.grav[s][i])) { const g = new THREE.BufferGeometry(), a = A(i, l0 + t / 2, H), b = A(j, l1 + t / 2, H), c4 = A(j, l1 + t / 2, H + 2.4), d4 = A(i, l0 + t / 2, H + 2.4); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c4, ...a, ...c4, ...d4], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 7, 0, 7, 4, 0, 0, 7, 4, 0, 4], 2)); g.computeVertexNormals(); B.fence.add(g); if (i % 2 === 0) B.wall.box(0.08, 2.6, 0.08, { x: a[0], y: a[1] + 1.2, z: a[2], color: 0x6d7276 }); }
          if (i % 3 === 0 && (i % 24) < 12) { // 광고판
            const k2 = (i + 2) % N, id = Math.floor(i / 3) * 5 + s * 3, u0 = (id % 2) / 2, v1 = 1 - (Math.floor(id / 2) % 4) / 4, a = A(i, l0 - sg * 0.03, 0.08), b = A(k2, sg * F[k2] - sg * 0.03, 0.08), y = H - 0.14; const flip = s === 0; // 안쪽(트랙)에서 읽히게
            const L = flip ? b : a, R2 = flip ? a : b; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([L[0], L[1], L[2], R2[0], R2[1], R2[2], R2[0], R2[1] + y, R2[2], L[0], L[1], L[2], R2[0], R2[1] + y, R2[2], L[0], L[1] + y, L[2]], 3)); const u1 = u0 + 0.5, v0 = v1 - 0.25; g.setAttribute('uv', new THREE.Float32BufferAttribute([u1, v0, u0, v0, u0, v1, u1, v0, u0, v1, u1, v1], 2)); g.computeVertexNormals(); B.ad.add(g, { color: 0xffffff });
          }
        }
      }
      add(B.road, M.road, { name: 'road' }); add(B.mark, M.mark); add(B.kerb, M.kerb); add(B.grass, M.grass, { name: 'grass' }); add(B.gravel, street ? M.road : M.gravel); add(B.wall, M.wall, { cast: true, name: 'wall' }); add(B.fence, M.fence, { recv: false }); add(B.ad, M.ad);
    }
    this.startLine(add, M, X, Y, Z); this.scenery(add, M); this.lights(add); this.lineMesh();
  }
  startLine(add, M, X, Y, Z) {
    const { D, w, o, N } = this, e = w / 2, b = new GeoBuilder(), h = o.h[0], P = this.point(0, 0);
    for (let a = 0; a < 2; a++) for (let c = 0; c < 14; c++) b.box(w / 14, 0.004, 0.55, { ...this.xyz(a * 0.55, -e + (c + 0.5) * w / 14, 0.012), ry: h, color: (a + c) % 2 ? 0xe8e8e4 : 0x0c0c0c });
    this.grid = []; for (let k = 0; k < 8; k++) { const s = -9 - k * 8, l = k % 2 ? -2.7 : 2.7; this.grid.push({ s, lat: l }); b.box(2.6, 0.004, 0.12, { ...this.xyz(s + 2.7, l, 0.012), ry: h, color: 0xe8e8e4 }); for (const q of [1.3, -1.3]) b.box(0.12, 0.004, 1.4, { ...this.xyz(s + 2, l + q, 0.012), ry: h, color: 0xe8e8e4 }); }
    add(b, M.mark);
    // 게이트
    const g = new GeoBuilder(), F0 = this.off[0][0], F1 = this.off[1][0], H = 7.4, wid = F0 + F1 + 1.4, mid = (F0 - F1) / 2;
    for (const l of [F0 + 0.7, -F1 - 0.7]) { g.box(0.7, H + 3, 0.7, { ...this.xyz(0, l, H / 2 - 1.5), ry: h, color: 0x2a2d31 }); }
    g.box(wid, 1.9, 0.6, { ...this.xyz(0, mid, H), ry: h, color: 0x1b1d20 }); add(g, mat({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), { cast: true });
    const c = TX.canvas(1024, 96), x = c.getContext('2d'); x.fillStyle = '#c8231d'; x.fillRect(0, 0, 1024, 96); x.fillStyle = '#fff'; x.font = `900 66px ${TX.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(D.name, 512, 52); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (const s of [0, 1]) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(s ? 1000 - i * 24 : i * 24, j * 24, 24, 24); }
    const t = TX.toTex(c, false); for (const f of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(20, wid - 1), 1.6), hook(mat({ map: t, roughness: 0.5 }), 'gate', { emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.7*uNight;' })); const p = this.xyz(f ? 0.32 : -0.32, mid, H); m.position.set(p.x, p.y, p.z); m.rotation.y = h + (f ? 0 : Math.PI); this.root.add(m); }
    // 출발 신호등 5등
    this.startLamps = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), new THREE.MeshBasicMaterial({ color: 0x120202 })), p = this.xyz(-0.35, mid + (2 - i) * 0.9, H - 1.35); m.position.set(p.x, p.y, p.z); this.root.add(m); this.startLamps.push(m); }
    void P; void X; void Y; void Z; void N;
  }
  setStartLamps(n, col = 0) { this.startLamps.forEach((m, i) => { if (i < n) m.material.color.setRGB(col ? 0.1 : 9, col ? 8 : 0.25, 0.1); else m.material.color.setRGB(0.05, 0.01, 0.01); }); }
  xyz(s, lat, dy = 0) { const p = this.point(s, lat); return { x: p.x, y: p.y + dy, z: p.z }; }

  scenery(add, M) {
    const { D, N, o, q, r, w } = this, th = D.theme, S = this.root, street = th === 'street';
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, o.x[i]); x1 = Math.max(x1, o.x[i]); z0 = Math.min(z0, o.z[i]); z1 = Math.max(z1, o.z[i]); } this.bb = { x0, x1, z0, z1 }; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const near = (x, z) => { let b = 0, bd = 1e12; for (let i = 0; i < N; i += 2) { const d = (o.x[i] - x) ** 2 + (o.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const lat = (x - o.x[b]) * Math.cos(o.h[b]) - (z - o.z[b]) * Math.sin(o.h[b]); return { i: b, d: Math.sqrt(bd) - this.off[lat > 0 ? 0 : 1][b], lat }; };
    // 지형
    const h2 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + D.seed) * 43758.5; return v - Math.floor(v); }, vn = (x, z) => { const a = Math.floor(x), b = Math.floor(z), f = x - a, g = z - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(a, b), h2(a + 1, b), u), lerp(h2(a, b + 1), h2(a + 1, b + 1), u), v); };
    const AMP = { park: 9, gp: 12, coast: 26, mountain: 95, street: 0 }[th], fb = (x, z) => vn(x * 0.004, z * 0.004) * 0.6 + vn(x * 0.011, z * 0.011) * 0.28 + vn(x * 0.03, z * 0.03) * 0.12;
    const coast = (x, z) => (th === 'coast' ? smooth(-70, -190, z + 18 * Math.sin(x * 0.012) + (x > 330 && x < 640 ? 70 : 0)) : 0);
    const ground = (x, z) => { const n = near(x, z), ty = o.y[n.i] - clamp(n.lat, -40, 40) * o.b[n.i], ad = th === 'mountain' ? (fb(x, z) - 0.42) * AMP : (fb(x, z) - 0.35) * AMP; const base = ty * (th === 'mountain' ? 1 : lerp(1, 0.6, smooth(60, 300, n.d))) + ad, f = smooth(14, th === 'mountain' ? 90 : 130, n.d); let y = lerp(ty - 1.9, base, f); const c = coast(x, z); if (c > 0) y = lerp(y, -9, c * smooth(10, 45, n.d)); return { y, n }; };
    this.ground = ground;
    const pad = 420, cell = q === 'high' ? 11 : 15;
    if (!street) {
      const nx = Math.ceil((x1 - x0 + 2 * pad) / cell), nz = Math.ceil((z1 - z0 + 2 * pad) / cell), HY = new Float32Array((nx + 1) * (nz + 1)), C1 = new THREE.Color({ mountain: 0xc9c6a8, coast: 0xf2edd0 }[th] || 0xffffff), C2 = new THREE.Color(0xd8cfa6), CS = new THREE.Color(0xf5e2b8), CR = new THREE.Color(0xb5a692), c = new THREE.Color();
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) HY[j * (nx + 1) + i] = ground(x0 - pad + i * cell, z0 - pad + j * cell).y;
      const B = 5, gm = groundMat('grass', { map: M.grass.map, roughness: 0.96 });
      for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
        const i0 = Math.floor(nx * bi / B), i1 = Math.floor(nx * (bi + 1) / B), j0 = Math.floor(nz * bj / B), j1 = Math.floor(nz * (bj + 1) / B), pos = [], nor = [], uv = [], col = [], idx = [], W = i1 - i0 + 1, at = (i, j) => HY[clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)];
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 - pad + i * cell, z = z0 - pad + j * cell, y = at(i, j), sx = (at(i - 1, j) - at(i + 1, j)) / (2 * cell), sz = (at(i, j - 1) - at(i, j + 1)) / (2 * cell), l = 1 / Math.hypot(sx, 1, sz); pos.push(x, y, z); nor.push(sx * l, l, sz * l); uv.push(x / 7, z / 7); c.copy(C1).lerp(C2, vn(x * 0.02, z * 0.02)); if (th === 'coast' && y < 2.2 && z < 0) c.copy(CS); const st = Math.hypot(sx, sz); if (st > 0.42) c.lerp(CR, clamp((st - 0.42) * 3, 0, 0.85)); col.push(c.r, c.g, c.b); }
        for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, gm); m.receiveShadow = true; m.castShadow = th === 'mountain'; m.name = 'terrain'; m.matrixAutoUpdate = false; S.add(m);
      }
      const big = new GeoBuilder(); big.flat ? null : 0; const pg = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2); big.add(pg, { x: mx, y: th === 'coast' ? -12 : th === 'mountain' ? -30 : -7, z: mz, color: 0x4c5a36 }); add(big, groundMat('far', { roughness: 1 }));
    } else { const g = new GeoBuilder(); g.add(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), { x: mx, y: -0.12, z: mz, color: 0x54575b }); add(g, groundMat('far', { roughness: 0.9 })); }
    if (th === 'coast') { // 바다
      const wm = hook(mat({ color: 0x07303c, roughness: 0.1, metalness: 0.0, envMapIntensity: 1.2 }), 'sea', { pars: NOISE + '\nuniform float uTime;', normal: `{ vec2 p_=vWPos.xz; float t_=uTime; vec2 e_=vec2(.35,0.); 
#define SW(q) (vn_((q)*.045+t_*vec2(.10,.05))*1.8+vn_((q)*.16-t_*vec2(.16,.1))*.55+vn_((q)*.6+t_*.35)*.12)
        float h0_=SW(p_); vec3 nn_=normalize(vec3(h0_-SW(p_+e_.xy),.9,h0_-SW(p_+e_.yx))); float fd_=exp(-length(vViewPosition)*.0016); normal=normalize((viewMatrix*vec4(mix(vec3(0.,1.,0.),nn_,fd_),0.)).xyz); }` });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 6000).rotateX(-Math.PI / 2), wm); m.position.set(mx, 0, -3090); m.name = 'sea'; S.add(m);
      // 등대
      const b = new GeoBuilder(), lx = 690, lz = -120, ly = ground(lx, lz).y; for (let k = 0; k < 5; k++) b.cyl(2.5 - k * 0.24, 2.74 - k * 0.24, 4.4, 20, { x: lx, y: Math.max(ly, 0) + 2.2 + k * 4.4, z: lz, color: k % 2 ? 0xc23127 : 0xf1efe8 }); b.cyl(1.9, 1.9, 2, 16, { x: lx, y: Math.max(ly, 0) + 23, z: lz, color: 0x2a2d30 }); b.add(new THREE.ConeGeometry(2.2, 1.8, 16), { x: lx, y: Math.max(ly, 0) + 24.9, z: lz, color: 0xc23127 }); add(b, mat({ vertexColors: true, roughness: 0.6 }), { cast: true });
    }
    addRidges(S, r, { base: Math.max(x1 - x0, z1 - z0) / 2 + 620, hgt: th === 'mountain' ? 330 : th === 'street' ? 150 : 170, cx: mx, cz: mz, y: th === 'mountain' ? -10 : -5, mask: th === 'coast' ? (x, z) => smooth(-150, 250, z) : null });
    // 나무
    const list = [], NT = Math.round((q === 'high' ? 760 : q === 'mid' ? 430 : 170) * ({ park: 1, gp: 0.9, coast: 0.65, mountain: 1.5, street: 0.12 }[th]));
    for (let t = 0; t < NT * 14 && list.length < NT; t++) {
      const i = r.int(0, N - 1), sd = r() < 0.5 ? 1 : -1, d = this.off[sd > 0 ? 0 : 1][i] + (street ? 4.5 : 6) + Math.pow(r(), 2.2) * (street ? 3 : 170), x = o.x[i] + Math.cos(o.h[i]) * sd * d, z = o.z[i] - Math.sin(o.h[i]) * sd * d; if (Math.min(i, N - i) * this.ds < 170 && d < 62) continue; const g = ground(x, z); if (g.n.d < (street ? 3.5 : 5)) continue; const y = street ? -0.1 : g.y; if (th === 'coast' && y < 2.5) continue;
      list.push({ x, z, y: y - 0.15, s: r.range(0.85, 1.6) * (th === 'mountain' ? 1.35 : 1.1), k: r() < ({ park: 0.2, gp: 0.3, coast: 0.6, mountain: 0.78, street: 0 }[th]) ? 1 : 0 });
    }
    trees(S, list, q, D.seed, th === 'mountain' ? [0x6f7f35, 0xa8862f, 0xb5642a, 0x7f8c3a, 0x9c4a26] : undefined);
    // 관중석과 피트 건물 (출발 직선)
    const b = new GeoBuilder(), cw = new GeoBuilder(), roofC = 0xd8dcdf, h0 = o.h[0];
    const stand = (s, side, len) => {
      const F = this.off[side > 0 ? 0 : 1], ii = ((Math.round(s / this.ds) % N) + N) % N, L0 = F[ii] + 6, P = this.point(s, side * (L0 + 9)), h = P.h, ry = h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI, G = th === 'street' ? -0.1 : this.point(s, 0).y - 1; // +z가 트랙을 향함
      const loc = (x, y, z) => ({ x: P.x + Math.cos(ry) * x + Math.sin(ry) * z, y: G + y, z: P.z - Math.sin(ry) * x + Math.cos(ry) * z });
      for (let k = 0; k < 8; k++) { b.box(len, 0.9 * (k + 1) + 1.4, 1.6, { ...loc(0, (0.9 * (k + 1) + 1.4) / 2 - 0.5, 6.2 - k * 1.6), ry, color: 0x8d9195 }); const g = new THREE.PlaneGeometry(len - 1, 1.15); const u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * len / 16 + k * 0.37, (u.getY(i) + (k * 3) % 8) / 8); cw.add(g, { ...loc(0, 0.9 * (k + 1) + 1.42, 6.2 - k * 1.6 + 0.35), ry, rx: 0, color: 0xffffff }); }
      b.box(len + 1, 0.25, 13, { ...loc(0, 13.4, 0.6), ry, rx: 0, color: roofC }); for (let x = -len / 2 + 1; x <= len / 2; x += 9.5) b.box(0.3, 13.6, 0.3, { ...loc(x, 6.6, -6.5), ry, color: 0x5d6469 }); b.box(len, 9, 0.3, { ...loc(0, 7, -7), ry, color: 0x4a5560 });
    };
    if (!street) { for (const s of [-95, -45, 5]) stand(s, 1, 46); if (th === 'gp') for (const s of [-150, 60, 110]) stand(s, 1, 46); } else for (const s of [-60, -10]) stand(s, 1, 40);
    { // 피트 건물
      const s = -40, F = this.off[1][N - 10], len = 130, P = this.point(s, -(F + 15)), ry = P.h - Math.PI / 2 + Math.PI, G = street ? 0 : P.y - 0.9, loc = (x, y, z) => ({ x: P.x + Math.cos(ry) * x + Math.sin(ry) * z, y: G + y, z: P.z - Math.sin(ry) * x + Math.cos(ry) * z });
      b.box(len, 4.6, 12, { ...loc(0, 2.3, 0), ry, color: 0xd5d7d6 }); b.box(len, 0.5, 14, { ...loc(0, 4.8, 0.5), ry, color: 0x33383d }); b.box(len * 0.94, 3.6, 10, { ...loc(0, 6.8, -0.4), ry, color: 0x1b2a35 }); b.box(len, 0.4, 14.5, { ...loc(0, 8.8, 0.6), ry, color: 0xe2e4e4 }); for (let k = 0; k < 16; k++) { b.box(6, 3.6, 0.2, { ...loc(-len / 2 + 5 + k * 8, 1.9, 6.02), ry, color: k % 3 ? 0x22262a : 0x9aa1a6 }); b.box(0.5, 3.8, 0.3, { ...loc(-len / 2 + 1 + k * 8, 6.8, 4.7), ry, color: 0xe2e4e4 }); } b.box(9, 17, 9, { ...loc(len / 2 + 7, 8.5, -1), ry, color: 0xdfe1e0 }); b.box(11, 3.4, 11, { ...loc(len / 2 + 7, 18.4, -1), ry, color: 0x1b2a35 }); b.box(12, 0.4, 12, { ...loc(len / 2 + 7, 20.3, -1), ry, color: 0xe2e4e4 });
    }
    // 제동 표지 150/100/50
    const nt = (() => { const c = TX.canvas(384, 128), g = c.getContext('2d'); [150, 100, 50].forEach((n, i) => { g.fillStyle = '#f4f4f0'; g.fillRect(i * 128, 0, 128, 128); g.fillStyle = '#111'; g.font = `900 58px ${TX.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, i * 128 + 64, 68); }); return TX.toTex(c, false); })(), sb = new GeoBuilder();
    for (let i = 0; i < N; i++) { const a = Math.abs(o.k[i]) > 0.0085; let clear = a; for (let j = 1; j < 38 && clear; j++) if (Math.abs(o.k[(i - j + N) % N]) > 0.0055) clear = false; if (!clear) continue; const side = o.k[i] > 0 ? -1 : 1; [150, 100, 50].forEach((m, k) => { const s = i * this.ds - m, F = this.lerpAt(this.off[side > 0 ? 0 : 1], s), p = this.point(s, side * (Math.min(F - 0.5, w / 2 + 3.2))); const g = new THREE.PlaneGeometry(1.1, 1.1), u = g.attributes.uv; for (let q2 = 0; q2 < 4; q2++) u.setX(q2, (u.getX(q2) + k) / 3); sb.add(g, { x: p.x, y: p.y + 1.35, z: p.z, ry: p.h + Math.PI }); b.box(0.09, 1.2, 0.09, { x: p.x, y: p.y + 0.4, z: p.z, color: 0x55595d }); }); }
    add(sb, hook(mat({ map: nt, vertexColors: true, side: THREE.DoubleSide }), 'num', { emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.35*uNight;' }));
    add(b, mat({ vertexColors: true, roughness: 0.6 }), { cast: true, name: 'stands' }); add(cw, mat({ map: crowdTex(), vertexColors: true, side: THREE.DoubleSide }), { name: 'crowd' });
    if (street) this.cityBlocks(add, near);
    void h0;
  }
  cityBlocks(add, near) {
    const { o, N, r, q } = this, W = {}, roof = new GeoBuilder(), used = [], kinds = ['office', 'apt', 'office', 'house'];
    for (const k of ['office', 'apt', 'house']) W[k] = new GeoBuilder();
    const tryAt = (x, z, bw, bd, H, kind, ry) => {
      const R = Math.hypot(bw, bd) / 2; if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + R - 5)) return; const c = Math.cos(ry), s = Math.sin(ry); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [1, 0], [-1, 0], [0, -1]]) if (near(x + c * a * bw / 2 + s * b * bd / 2, z - s * a * bw / 2 + c * b * bd / 2).d < 7) return; used.push([x, z, R]);
      const cs = [[-bw / 2, bd / 2, bw / 2, bd / 2, 0], [bw / 2, bd / 2, bw / 2, -bd / 2, 1], [bw / 2, -bd / 2, -bw / 2, -bd / 2, 2], [-bw / 2, -bd / 2, -bw / 2, bd / 2, 3]], u0 = r.int(0, 9) * 2.25, tint = r.pick([0xffffff, 0xf0e8dc, 0xdfe6ea, 0xe8d8c8]);
      for (const [ax, az, bx, bz] of cs) { const len = Math.hypot(bx - ax, bz - az), g = new THREE.PlaneGeometry(len, H), u = g.attributes.uv, nu = Math.max(1, Math.round(len / 3.6)) / 4, nv = Math.max(1, Math.round(H / 3.3)) / 4; for (let i = 0; i < 4; i++) u.setXY(i, u0 + u.getX(i) * nu, u.getY(i) * nv); const lx = (ax + bx) / 2, lz = (az + bz) / 2; W[kind].add(g, { x: x + c * lx + s * lz, y: H / 2 - 0.12, z: z - s * lx + c * lz, ry: ry + Math.atan2(-(bz - az), bx - ax), color: tint }); }
      roof.box(bw, 0.6, bd, { x, y: H, z, ry, color: 0x4a4e52 }); roof.box(bw * 0.4, 3, bd * 0.4, { x, y: H + 1.5, z, ry, color: 0x5b6064 });
    };
    for (const lay of [0, 1, 2]) for (let i = 0; i < N; i += 5) for (const sd of [1, -1]) { const d = this.off[sd > 0 ? 0 : 1][i] + [20, 58, 110][lay] + r() * 6, bw = r.range(20, 34), bd = r.range(18, 28), H = Math.round(r.range(lay ? 8 : 5, lay ? 26 : 15)) * 3.3; tryAt(o.x[i] + Math.cos(o.h[i]) * sd * d, o.z[i] - Math.sin(o.h[i]) * sd * d, bw, bd, H, r.pick(kinds), o.h[i] + Math.PI / 2); }
    for (const k in W) add(W[k], facadeMat(k, 0.42), { cast: true, name: 'bld' }); add(roof, mat({ vertexColors: true }), { cast: true }); void q;
  }
  lights(add) {
    const { N, o, D } = this, b = new GeoBuilder(), hd = new GeoBuilder(), pts = [], L = [], stp = Math.max(6, Math.round((D.theme === 'street' ? 30 : 42) / this.ds));
    for (let i = 0; i < N; i += stp) {
      const sd = (o.k[i] > 0.004 ? -1 : o.k[i] < -0.004 ? 1 : (i / stp) % 2 ? 1 : -1), F = this.off[sd > 0 ? 0 : 1][i] + 1.1, s = i * this.ds, p = this.xyz(s, sd * F), a = this.xyz(s, sd * (F - 2.2)), hh = o.h[i], H = 11;
      b.cyl(0.1, 0.17, H + 2, 7, { x: p.x, y: p.y + H / 2 - 1, z: p.z, color: 0x5a6066 }); b.box(2.4, 0.1, 0.12, { x: (p.x + a.x) / 2, y: p.y + H, z: (p.z + a.z) / 2, ry: hh, color: 0x5a6066 }); hd.box(0.9, 0.07, 1.3, { x: a.x, y: p.y + H - 0.08, z: a.z, ry: hh });
      pts.push({ x: a.x, y: p.y + H - 0.2, z: a.z, c: [2.8, 2.7, 2.4] }); const t = this.xyz(s, sd * Math.min(F - 2.2, this.w / 2 + 1)); L.push({ x: t.x, z: t.z, r: 13, c: [3.9, 3.8, 3.4] });
    }
    add(b, mat({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), { cast: true }); this.heads = add(hd, new THREE.MeshBasicMaterial({ color: 0xffffff }), { recv: false }); this.lampGlow = glows(this.root, pts, 5);
    const B = this.bb, sz = Math.max(B.x1 - B.x0, B.z1 - B.z0) + 120; this.lamp = lampMap(L, (B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, sz, this.q === 'high' ? 1536 : 1024);
  }
  // 추천 주행선 (제동 구간은 빨강)
  lineMesh() {
    const { N } = this, n = N * 2, pos = new Float32Array(n * 6), idx = [], col = new Float32Array(n * 6); this.lnN = n;
    for (let i = 0; i < n; i++) { const s = i / 2 * this.ds, l = this.lerpAt(this.line.lat, s); for (const [k, d] of [[0, 0.17], [1, -0.17]]) { const p = this.point(s, l + d); pos.set([p.x, p.y + 0.022, p.z], (i * 2 + k) * 3); } if (i % 3 !== 2) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    this.lineObj = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); this.lineObj.name = 'line'; this.lineObj.frustumCulled = false; this.root.add(this.lineObj);
  }
  setPlan(S) { // 차에 맞춘 속도 계획
    const P = this.plan = speedPlan(this.o, this.line, S, this.grip * this.muRoad(S), 0.9), { N } = this, c = this.lineObj.geometry.attributes.color, k = 0.55;
    for (let i = 0; i < this.lnN; i++) { const a = Math.floor(i / 2), v0 = P.v[a], v1 = P.v[(a + 3) % N], acc = (v1 * v1 - v0 * v0) / (6 * this.ds); const t = clamp(-acc / 9, 0, 1), m = acc > 0.6 ? 0 : acc < -1.5 ? 2 : 1; const R = m === 2 ? [1, 0.12 * (1 - t), 0.02] : m === 1 ? [1, 0.7, 0.05] : [0.05, 0.85, 0.3]; for (const q of [0, 1]) c.setXYZ(i * 2 + q, R[0] * k, R[1] * k, R[2] * k); }
    c.needsUpdate = true; return P;
  }
  blurLine(night) { this.lineObj.material.opacity = night ? 0.5 : 0.72; }
}
void glowMat;
