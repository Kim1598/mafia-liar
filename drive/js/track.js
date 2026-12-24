// 서킷: 자체 설계한 12개 코스와 실제 서킷 3곳의 중심선·주행선·속도 계획, 노면 질의와 벽 충돌 (모양은 trackscene.js)
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, rng, wrap } from './util.js';
import { maxForce, planMu, CARS, G0, RHO } from './cars.js';
import { buildTrack } from './trackscene.js';
import { lakeSite } from './props.js';
import { hook } from './gfx.js';
import { real } from './realtracks.js';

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
  { id: 'hanbit', name: '한빛 스피드웨이', sub: '타원 트랙 · 19도 경사 코너', w: 18, time: 'day', theme: 'oval', bank: 19, bankK: 240, off: 3.4, offIn: 26, seed: 61, start: 560, inner: 1,
    p: [[640, 0, 0, 238], [0, -78, 0, 1100], [-640, 0, 0, 238], [-640, 486, 0, 238], [640, 486, 0, 238]] },
  { id: 'pado', name: '파도 하버', sub: '항구 시가지 · 90도 코너', w: 13, time: 'golden', theme: 'harbor', bank: 0, off: 8.5, seed: 73, start: 330, flat: true,
    p: [[-430, 0, 0, 26], [300, 0, 0, 90], [470, 62, 0, 40], [500, 212, 0, 19], [378, 218, 0, 17], [366, 336, 0, 21], [520, 350, 0, 23], [536, 486, 0, 30], [306, 506, 0, 60], [180, 430, 0, 40], [58, 506, 0, 45], [-130, 474, 0, 19], [-138, 330, 0, 17], [6, 300, 0, 21], [-4, 168, 0, 23], [-214, 160, 0, 30], [-330, 262, 0, 30], [-478, 232, 0, 28]] },
  { id: 'haneulgil', name: '하늘길 에어필드', sub: '비행장 활주로 · 최고속 구간', w: 17, time: 'overcast', theme: 'airfield', bank: 0, off: 22, seed: 83, start: 700, flat: true,
    p: [[-760, 0, 0, 48], [650, 0, 0, 36], [690, 132, 0, 34], [420, 172, 0, 60], [372, 304, 0, 40], [600, 352, 0, 45], [620, 506, 0, 50], [330, 524, 0, 70], [180, 330, 0, 50], [16, 332, 0, 60], [-80, 484, 0, 50], [-262, 440, 0, 45], [-284, 250, 0, 60], [-470, 230, 0, 50], [-560, 384, 0, 45], [-764, 330, 0, 60], [-846, 130, 0, 60]] },
  { id: 'beotkkot', name: '벚꽃 고개', sub: '산길 · 연속 헤어핀', w: 9.6, time: 'dawn', theme: 'blossom', bank: 5, off: 3.6, seed: 97, start: 190,
    p: [[-190, 0, 0, 40], [170, 6, 6, 60], [345, 80, 13, 20], [160, 146, 21, 14], [350, 212, 29, 14], [170, 284, 37, 16], [372, 352, 45, 30], [270, 486, 53, 36], [66, 440, 59, 46], [-40, 548, 62, 30], [-200, 506, 56, 40], [-168, 372, 48, 20], [-330, 322, 40, 14], [-170, 252, 32, 14], [-352, 186, 23, 14], [-196, 122, 14, 15], [-372, 48, 5, 22]] },
  { id: 'solbaram', name: '솔바람 링', sub: '숲속 초장거리 · 고저차 96m', w: 11.4, time: 'day', theme: 'forest', bank: 6, off: 5.5, seed: 109, start: 420,
    p: [[-760, 0, 20, 60], [-120, 20, 24, 260], [260, -60, 32, 160], [560, 40, 40, 70], [820, -40, 52, 80], [1010, 90, 62, 45], [900, 250, 70, 40], [1060, 390, 80, 50], [960, 560, 90, 60], [720, 520, 96, 45], [600, 660, 92, 60], [760, 840, 84, 50], [640, 1010, 74, 55], [420, 960, 66, 40], [360, 780, 72, 45], [180, 720, 78, 40], [120, 900, 70, 60], [-60, 1010, 58, 45], [-240, 900, 50, 40], [-160, 730, 56, 36], [-300, 610, 62, 40], [-470, 690, 54, 45], [-560, 880, 42, 60], [-760, 940, 32, 50], [-880, 800, 24, 45], [-770, 660, 18, 30], [-930, 560, 10, 34], [-1080, 660, 2, 60], [-1240, 540, 0, 50], [-1150, 380, 4, 40], [-960, 370, 10, 34], [-900, 230, 14, 40], [-1090, 170, 12, 38], [-1040, 20, 16, 50]] },
  { id: 'seolwon', name: '설원 서킷', sub: '눈길 · 미끄러운 노면', w: 14, time: 'snow', theme: 'snow', bank: 4, off: 5, seed: 127, start: 300, base: 'snow', verge: 'deep', rough: 0.8,
    p: [[-400, 0, 2, 55], [120, 0, 4, 70], [340, 84, 8, 48], [306, 256, 12, 40], [146, 232, 14, 34], [62, 356, 13, 38], [236, 478, 9, 52], [120, 616, 6, 50], [-130, 566, 4, 60], [-166, 402, 6, 36], [-52, 262, 9, 32], [-176, 150, 8, 38], [-336, 266, 5, 44], [-536, 186, 3, 50], [-556, 40, 2, 44]] },
  { id: 'sabak', name: '붉은사막 랠리', sub: '흙길 · 언덕 점프', w: 12.4, time: 'day', theme: 'desert', bank: 5, off: 7, seed: 139, start: 300, base: 'dirt', verge: 'sand', rough: 1,
    p: [[-450, 0, 3, 60], [60, -24, 9, 180], [300, 44, 3, 80], [520, -44, 13, 65], [650, 124, 19, 48], [520, 268, 9, 52], [606, 424, 17, 42], [430, 548, 23, 48], [246, 440, 11, 62], [90, 524, 18, 42], [56, 330, 8, 48], [-124, 262, 15, 52], [-240, 404, 21, 48], [-436, 446, 14, 52], [-566, 300, 7, 52], [-410, 182, 10, 40], [-636, 92, 4, 46]] },
  // ── 실제 서킷 (공개 지도·고도 자료로 만든 비공식 재현, realtracks.js) ── names: [원자료 거리, 번호, 이름], pave: 포장 런오프 구간, offs: [시작, 끝, 0 왼쪽/1 오른쪽/2 양쪽, 벽까지 거리]
  { id: 'spa', name: '스파-프랑코르샹', sub: '벨기에 · 7.0km · 고저차 100m', w: 12.6, time: 'day', theme: 'gp', sc: 'spa', real: 'spa', bank: 3, off: 19, seed: 201, start: 130,
    H: { amp: 34, gs: 9.6, k: [[1, 0.66], [0, 0.34]], wall: 'armco', mow: 1, ridge: ['green', 230], bush: 170, dryK: 0.25, big: 1.12, cover: [0.94, 0.04, 0.02, 0.05, 0.01, 0] },
    pave: [[340, 540], [2370, 2770], [3750, 4210], [5880, 6310], [6700, 6900]], offs: [[-260, 330, 1, 7], [-260, 330, 0, 10], [560, 1010, 2, 9], [1340, 2300, 2, 9], [5270, 5760, 2, 11], [6330, 6690, 2, 10]],
    key: [1, 2, 3, 5, 8, 10, 14, 17, 18],
    names: [[404, 1, '라 수르스'], [1064, 2, '오 루즈'], [1132, 3, '라디용'], [1284, 4, '라디용 정상'], [2428, 5, '레 콩브'], [2524, 6, '레 콩브'], [2676, 7, '말메디'], [3008, 8, '리바주'], [3308, 9, '9번 코너'], [3888, 10, '푸옹'], [4016, 11, '푸옹'], [4548, 12, '파뉴'], [4664, 13, '파뉴'], [4956, 14, '스타블로'], [5216, 15, '폴 프레르'], [5956, 16, '블랑시몽 진입'], [6212, 17, '블랑시몽'], [6752, 18, '버스 스톱'], [6796, 19, '버스 스톱']] },
  { id: 'monza', name: '몬차', sub: '이탈리아 · 5.8km · 초고속', w: 11.6, time: 'golden', theme: 'gp', sc: 'monza', real: 'monza', bank: 3, off: 17, seed: 211, start: 311,
    H: { amp: 10, gs: 10, k: [[0, 0.93], [1, 0.07]], wall: 'armco', mow: 1, ridge: ['green', 330], bush: 150, dry: 0xd8c58a, dryK: 0.35, big: 1.18, cover: [0.86, 0.05, 0.02, 0.09, 0.02, 0] },
    pave: [[900, 1030], [5100, 5290]], offs: [[-400, 880, 1, 6.5], [-400, 880, 0, 8], [1670, 2100, 2, 8], [2230, 2470, 2, 8], [2930, 3900, 2, 8], [4200, 5080, 2, 9]],
    key: [1, 3, 4, 6, 7, 9, 11],
    names: [[932, 1, '레티필로 시케인'], [972, 2, '레티필로 시케인'], [1410, 3, '쿠르바 그란데'], [2147, 4, '로지아 시케인'], [2187, 5, '로지아 시케인'], [2599, 6, '레스모 1'], [2883, 7, '레스모 2'], [3955, 8, '아스카리'], [4091, 9, '아스카리'], [4143, 10, '아스카리'], [5138, 11, '파라볼리카']] },
  { id: 'suzuka', name: '스즈카', sub: '일본 · 5.8km · 입체 교차 8자', w: 12.2, time: 'day', theme: 'gp', sc: 'suzuka', real: 'suzuka', bank: 4, off: 15, seed: 223, start: 313,
    H: { amp: 20, gs: 10.5, k: [[0, 0.62], [1, 0.28], [2, 0.10]], wall: 'armco', mow: 1, ridge: ['green', 300], bush: 150, dryK: 0.3, cover: [0.88, 0.05, 0.02, 0.06, 0.01, 0] },
    pave: [[4920, 5060], [5350, 5490]], offs: [[-90, 620, 1, 7], [-90, 620, 0, 10], [2500, 2700, 2, 5], [4180, 4900, 2, 9]],
    key: [1, 4, 6, 8, 11, 13, 15, 16],
    names: [[712, 1, '1코너'], [888, 2, '2코너'], [1104, 3, 'S자 구간'], [1240, 4, 'S자 구간'], [1400, 5, 'S자 구간'], [1616, 6, '역뱅크'], [1720, 7, '오르막 7코너'], [2300, 8, '데그너 1'], [2456, 9, '데그너 2'], [2775, 10, '10코너'], [2919, 11, '헤어핀'], [3520, 12, '200R'], [3830, 13, '스푼'], [3951, 14, '스푼'], [4975, 15, '130R'], [5387, 16, '시케인'], [5443, 17, '시케인'], [5559, 18, '최종 코너']] },
];
export const trackById = id => TRACKS.find(t => t.id === id) || TRACKS[0];
const DS = 4, LAKE = { park: [62, 26], blossom: [44, 20], forest: [80, 30], snow: [56, 24, 0.6], desert: [40, 20] }; // 테마별 호수 [최대 반지름, 최소 반지름, 깊이]

// 중심선 계산 (그래픽 없이도 사용 가능)
export function centreline(D) {
  const P = D.p || [], n = P.length, raw = [], RL = !!D.real;
  if (RL) { const R = real(D.real).pts, m = R.length; for (let i = 0; i < m; i++) { const a = R[(i + m - 1) % m], b = R[i], c = R[(i + 1) % m], d = R[(i + 2) % m]; for (let k = 0; k < 5; k++) { const t = k / 5; raw.push([0, 1, 2].map(q => b[q] + 0.5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q] + t * (3 * (b[q] - c[q]) + d[q] - a[q]))))); } } }
  for (let i = 0; i < n; i++) { // 꼭짓점을 반지름 R의 호로 깎는다
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
    const th = Math.PI - Math.acos(clamp(u[0] * v[0] + u[1] * v[1], -1, 1)), t = Math.min(b[3] * Math.tan(th / 2), la * 0.48, lc * 0.48), p0 = [b[0] + u[0] * t, b[1] + u[1] * t], p1 = [b[0] + v[0] * t, b[1] + v[1] * t];
    const m = [u[0] + v[0], u[1] + v[1]], ml = Math.hypot(...m) || 1, R = t / Math.tan(th / 2), cd = R / Math.cos(th / 2), C0 = [b[0] + m[0] / ml * cd, b[1] + m[1] / ml * cd], a0 = Math.atan2(p0[1] - C0[1], p0[0] - C0[0]), da = wrap(Math.atan2(p1[1] - C0[1], p1[0] - C0[0]) - a0);
    for (let k = 0; k <= 16; k++) raw.push([C0[0] + R * Math.cos(a0 + da * k / 16), C0[1] + R * Math.sin(a0 + da * k / 16), b[2]]);
  }
  const resample = (R, N) => { const L = [0]; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const T = L[R.length], out = []; let j = 0; for (let i = 0; i < N; i++) { const s = T * i / N; while (L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j]), a = R[j], b = R[(j + 1) % R.length]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } return { out, T }; };
  let { out: C, T } = resample(raw, RL ? raw.length : 1200); const N = Math.round(T / DS); ({ out: C, T } = resample(raw, N));
  for (let it = 0; it < (RL ? 1 : 9); it++) C = C.map((c, i) => { const a = C[(i + N - 1) % N], b = C[(i + 1) % N]; return [c[0] * 0.5 + (a[0] + b[0]) * 0.25, c[1] * 0.5 + (a[1] + b[1]) * 0.25, c[2]]; });
  for (let it = 0; it < (RL ? 4 : 90); it++) { const Y = C.map(c => c[2]); C.forEach((c, i) => { c[2] = Y[i] * 0.3 + (Y[(i + N - 1) % N] + Y[(i + 1) % N] + Y[(i + N - 3) % N] + Y[(i + 3) % N]) * 0.175; }); }
  ({ out: C, T } = resample(C, N));
  // 출발선 = 표본 0
  const i0 = Math.round(D.start / (T / N)); C = C.map((_, i) => C[(i + i0) % N]);
  const F = () => new Float32Array(N), o = { N, L: T, ds: T / N, x: F(), z: F(), y: F(), h: F(), k: F(), b: F() };
  C.forEach((c, i) => { o.x[i] = c[0]; o.z[i] = c[1]; o.y[i] = c[2]; const a = C[(i + N - 1) % N], b = C[(i + 1) % N]; o.h[i] = Math.atan2(b[0] - a[0], b[1] - a[1]); });
  for (let i = 0; i < N; i++) o.k[i] = wrap(o.h[(i + 1) % N] - o.h[(i + N - 1) % N]) / (2 * o.ds);
  const blur = (A, w, it) => { for (let q = 0; q < it; q++) { const B = Float32Array.from(A); for (let i = 0; i < N; i++) { let s = 0; for (let j = -w; j <= w; j++) s += B[(i + j + N) % N]; A[i] = s / (2 * w + 1); } } };
  blur(o.k, 1, 2); for (let i = 0; i < N; i++) o.b[i] = Math.tan(clamp(o.k[i] * (D.bankK || 60), -1, 1) * (D.bank || 0) * Math.PI / 180); blur(o.b, D.bankK ? 9 : 4, 3);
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
// 원자료 거리 → 출발선 기준 거리
const rawS = (o, D, s) => (((s - D.start) / real(D.real).L * o.L) % o.L + o.L) % o.L;
// 코너 목록: 시작·끝·정점 표본, 방향(+ 왼쪽), 최소 반지름, 꺾인 각도, 번호
export function cornersOf(o, D) {
  const { N } = o, C = [], lim = Math.min(0.0075, 0.55 / Math.max(60, D.bankK || 60)); let st = 0; while (st < N && Math.abs(o.k[st]) > lim) st++;
  for (let q = 0; q < N; q++) { const i = (st + q) % N; if (Math.abs(o.k[i]) <= lim) continue; const sg = Math.sign(o.k[i]); let n = 0, a = i, ang = 0; while (n < N && Math.sign(o.k[(i + n) % N]) === sg && Math.abs(o.k[(i + n) % N]) > lim * 0.8) { const j = (i + n) % N; if (Math.abs(o.k[j]) > Math.abs(o.k[a])) a = j; ang += Math.abs(o.k[j]) * o.ds; n++; } if (ang > 0.28) C.push({ i0: i, i1: (i + n) % N, a, dir: sg, r: 1 / Math.abs(o.k[a]), ang }); q += Math.max(0, n - 1); }
  C.sort((x, y) => x.a - y.a); const names = (D.names || []).map(([s, no, t]) => ({ s: rawS(o, D, s), no, t })).sort((x, y) => x.s - y.s);
  C.forEach((c, k) => { c.no = k + 1; let b = 1e9; for (const q of names) { let d = Math.abs(q.s - c.a * o.ds); d = Math.min(d, o.L - d); if (d < b && d < 70) { b = d; c.no = q.no; } } });
  return { C, names };
}
// 안내에 쓰는 코너 자리: 실제 서킷은 알려진 번호와 이름, 창작 코스는 번호만
export const marksOf = (o, C, names) => (names.length ? names.map(q => { const i = Math.round(q.s / o.ds) % o.N; let k = 0; for (let d = -4; d <= 4; d++) k += o.k[(i + d + o.N) % o.N]; return { s: q.s, i, no: q.no, t: q.t, dir: Math.sign(k) }; }) : C.map(c => ({ s: c.a * o.ds, i: c.a, no: c.no, t: '', dir: c.dir })));
// 차량별 속도 계획: 코너 한계 속도 → 제동 구간 → 가속 구간 (오르막·뱅크 포함). skill은 접지력 사용률
export function speedPlan(o, line, S, grip = 1, skill = 1) { // grip: 젖은 노면 × 노면 마찰 배율
  const { N } = o, v = new Float32Array(N), seg = i => Math.hypot(line.x[(i + 1) % N] - line.x[i], line.z[(i + 1) % N] - line.z[i]) || o.ds, vm = S.max / 3.6, kk = grip * skill, gr = i => (o.y[(i + 2) % N] - o.y[(i + N - 2) % N]) / (4 * o.ds);
  const vq = Float32Array.from(o.y, (y, i) => { let s = 0; for (const d of [3, 5]) s += (o.y[(i + d) % N] - 2 * y + o.y[(i + N - d) % N]) / (d * d * o.ds * o.ds); return s / 2; }), gz = (u, i) => Math.max(3, G0 + vq[i] * u * u);
  // 이 속도에서 낼 수 있는 최대 가속도와, 가로 경사 b에서 버틸 수 있는 가로 가속도 (안쪽으로 기운 노면은 원심력이 바퀴를 더 눌러 준다)
  const mu = u => planMu(S, u) * kk, acc = (u, i) => mu(u) * (gz(u, i) + RHO * S.ClA * u * u / S.m), help = i => Math.sign(line.k[i]) * o.b[i];
  const side = (u, t, i) => { let c = acc(u, i); if (Math.abs(t) < 0.004) return c; const dn = gz(u, i) + RHO * S.ClA * u * u / S.m; for (let q = 0; q < 6; q++) { const n = Math.max(G0 * 0.3, dn + c * t); c = (c + Math.max(1, S.mu * 0.93 * kk * Math.pow(n / G0, -S.ls) * n + G0 * t)) / 2; } return c * (1 - Math.min(0.07, Math.abs(t) * 0.2)); };
  for (let i = 0; i < N; i++) { const k = Math.abs(line.k[i]), t = help(i); let u = vm; if (k > 1e-5) for (let q = 0; q < 16; q++) { const n = Math.min(vm, Math.sqrt(side(u, t, i) / k)); if (Math.abs(n - u) < 0.05) { u = n; break; } u = (u + n) / 2; } v[i] = u; }
  const lim = Float32Array.from(v), share = S.drive === 'A' ? 0.95 : S.drive === 'R' ? 0.62 : 0.55, use = (u, i) => { const t = help(i), c = u * u * Math.abs(line.k[i]), l = clamp((c - G0 * t) / Math.max(0.5, side(u, t, i) - G0 * t), 0, 1); return (acc(u, i) + Math.max(0, c * t) * mu(u)) * Math.sqrt(Math.max(0.04, 1 - l * l)); };
  for (let q = 0; q < 2; q++) for (let j = 2 * N; j > 0; j--) { const i = j % N, p = (j - 1) % N, u = v[i]; v[p] = Math.min(v[p], Math.sqrt(u * u + 2 * seg(p) * Math.max(1, use(u, i) * 0.86 + RHO * S.cdA * u * u / S.m + gr(i) * G0))); }
  for (let j = 0; j < 2 * N; j++) { const i = j % N, p = (j + 1) % N, u = Math.max(v[i], 8), f = Math.min(maxForce(S, u) / S.m, use(u, i) * share) - RHO * S.cdA * u * u / S.m - 0.12 - gr(i) * G0; v[p] = Math.min(v[p], Math.sqrt(Math.max(9, u * u + 2 * seg(i) * f))); }
  let t = 0; for (let i = 0; i < N; i++) t += seg(i) / v[i]; return { v, lim, t };
}

// 노면: 마찰계수, 구름 저항, 요철, 최대 접지 슬립 배율, 비포장 여부, 코스 밖 여부
// 코스 밖(풀·자갈·모래·깊은 눈)은 포장보다 조금만 느리게 해서 갇히지 않고 바로 돌아올 수 있게 한다
const SURF = {
  road: { id: 0, mu: 1, drag: 0, bump: 0, pk: 1 }, kerb: { id: 1, mu: 0.95, drag: 0.002, bump: 0.22, pk: 1.05 }, pave: { id: 2, mu: 0.95, drag: 0.003, bump: 0.05, pk: 1, off: true },
  grass: { id: 3, mu: 0.74, drag: 0.012, bump: 0.24, pk: 1.4, loose: 1, off: true }, gravel: { id: 4, mu: 0.68, drag: 0.03, bump: 0.36, pk: 1.6, loose: 1, off: true }, sand: { id: 5, mu: 0.66, drag: 0.026, bump: 0.3, pk: 1.6, loose: 1, off: true },
  dirt: { id: 6, mu: 0.68, drag: 0.01, bump: 0.24, pk: 1.7, loose: 1 }, snow: { id: 7, mu: 0.5, drag: 0.01, bump: 0.12, pk: 1.8, loose: 1 }, deep: { id: 8, mu: 0.48, drag: 0.024, bump: 0.3, pk: 1.8, loose: 1, off: true },
};

export class Track {
  constructor(def, scene, quality) {
    this.q = quality; this.root = new THREE.Group(); this.root.name = 'track'; scene.add(this.root);
    this.init(def); this.block = []; if (LAKE[def.theme]) lakeSite(this, ...LAKE[def.theme]);
    buildTrack(this);
  }
  // 그래픽과 관계없는 값 (시험에서도 사용)
  init(def) {
    this.D = def; this.isCity = false; this.grip = 1; this.blocks = []; const o = this.o = centreline(def); this.N = o.N; this.L = o.L; this.ds = o.ds; this.w = def.w; this.r = rng(def.seed);
    this.flat = !!def.flat || def.theme === 'street'; this.base = SURF[def.base] || null; this.verge = this.flat ? SURF.pave : SURF[def.verge || 'grass'];
    this.line = raceLine(o, def.w / 2 - (def.bankK ? 2.2 : 1.35)); this.hint = 0; this._pr = {}; this._x = NaN; this.findCross(); this.edges(); this.findCorners();
    this.refPlan = speedPlan(o, this.line, CARS.acheron, this.muRoad(CARS.acheron), 0.95);
  }
  // 입체 교차: 서로 겹치는 두 표본 중 낮은 쪽 lo, 높은 쪽 up. deck = 다리 구간
  findCross() {
    const { o, N, D } = this; this.over = null; this.deck = new Uint8Array(N); if (!D.real) return; let bd = (o.ds * 1.2) ** 2, a = -1, b = -1; for (let i = 0; i < N; i++) for (let j = i + 40; j < N && j - i < N - 40; j++) { const d = (o.x[i] - o.x[j]) ** 2 + (o.z[i] - o.z[j]) ** 2; if (d < bd) { bd = d; a = i; b = j; } }
    if (a < 0) return; const up = o.y[a] > o.y[b] ? a : b, lo = up === a ? b : a, n = Math.ceil(42 / o.ds); this.over = { up, lo, x: o.x[lo], z: o.z[lo], n, dh: o.y[up] - o.y[lo] }; for (let j = -n; j <= n; j++) this.deck[(up + j + N) % N] = 1;
  }
  rawS(s) { return rawS(this.o, this.D, s); }
  // 가로 경사로 낮아지는 높이. 노면 밖에서는 거의 평평해진다
  cross(lat, b) { const e = this.w / 2 + 1.3, a = lat < 0 ? -lat : lat; return a <= e ? lat * b : (lat < 0 ? -1 : 1) * (e + (a - e) * 0.15) * b; }
  findCorners() { const { C, names } = cornersOf(this.o, this.D); this.corners = C; this.names = names; this.marks = marksOf(this.o, C, names); }
  // 좌(0)/우(1) 벽까지 거리: 이웃 구간과 겹치지 않게
  edges() {
    let turn = 0; for (let i = 0; i < this.N; i++) turn += this.o.k[i]; this.inner = turn > 0 ? 0 : 1; // 안쪽 = 도는 방향 쪽
    const TRAP = { park: 1, gp: 1, coast: 1, mountain: 1, forest: 1 }[this.D.theme], RUN = this.D.theme === 'gp' && !this.D.real, inR = (i, a, b) => { const s = i * this.ds, l = this.rawS(a), d = ((s - l) % this.L + this.L) % this.L; return d <= b - a; };
    const { o, N, w, D } = this, off = this.off = [new Float32Array(N), new Float32Array(N)], grav = this.grav = [new Uint8Array(N), new Uint8Array(N)], kerb = this.kerb = [new Uint8Array(N), new Uint8Array(N)];
    const C = 40, grid = new Map(), key = (a, b) => a * 4096 + b; for (let i = 0; i < N; i++) { const k = key(Math.floor(o.x[i] / C) + 2048, Math.floor(o.z[i] / C) + 2048); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    this.near = (x, z, R = 1) => { let b = -1, bd = 1e9; const a = Math.floor(x / C) + 2048, c = Math.floor(z / C) + 2048; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const l = grid.get(key(a + i, c + j)); if (l) for (const q of l) { const d = (o.x[q] - x) ** 2 + (o.z[q] - z) ** 2; if (d < bd) { bd = d; b = q; } } } return [b, Math.sqrt(bd)]; };
    for (let s = 0; s < 2; s++) {
      const sg = s ? -1 : 1, F = off[s];
      for (let i = 0; i < N; i++) {
        let set = 0; if (D.offs) for (const [a, b, z, v] of D.offs) if ((z === 2 || z === s) && inR(i, a, b)) set = v; const outer = o.k[i] * sg < -0.003, want = this.deck[i] ? w / 2 + 2.4 : set ? w / 2 + set : w / 2 + (D.offIn && s === this.inner ? D.offIn : D.off * (D.offIn ? 1 : outer ? 1.15 : 0.8)); let L = w / 2 + 2;
        for (; L < want; L += 1) { const [q] = this.near(o.x[i] + Math.cos(o.h[i]) * sg * (L + 1.5), o.z[i] - Math.sin(o.h[i]) * sg * (L + 1.5)); let d = Math.abs(q - i); d = Math.min(d, N - d) * o.ds; if (d > Math.max(9, L * 0.45)) break; }
        F[i] = Math.max(w / 2 + 1.6, L - 0.5);
      }
      for (let it = 0; it < 2; it++) { const B = Float32Array.from(F); for (let i = 0; i < N; i++) { let m = 1e9; for (let j = -2; j <= 2; j++) m = Math.min(m, B[(i + j + N) % N]); F[i] = m; } }
      for (let it = 0; it < 5; it++) { const B = Float32Array.from(F); for (let i = 0; i < N; i++) F[i] = (B[(i + N - 1) % N] + B[i] + B[(i + 1) % N]) / 3; }
      for (let i = 0; i < N; i++) { // 코너 바깥 자갈밭, 안팎 연석
        let c = 0, e = 0; for (let j = -4; j <= 14; j++) c = Math.max(c, -o.k[(i - j + N) % N] * sg); for (let j = -3; j <= 5; j++) e = Math.max(e, Math.abs(o.k[(i - j + N) % N]));
        grav[s][i] = TRAP && c > 0.009 && F[i] > w / 2 + 6 ? 1 : 0; kerb[s][i] = !D.base && e > 0.0075 && F[i] > w / 2 + 1.9 ? 1 : 0;
      }
      if (D.pave) for (let i = 0; i < N; i++) { if (grav[s][i] && D.pave.some(([a, b]) => inR(i, a, b))) grav[s][i] = 2; if (this.deck[i]) grav[s][i] = 2; }
      // 국제 규격 서킷은 코너 하나 걸러 포장된 런오프
      if (RUN) { let q = 0; for (let i = 0; i < N; i++) { if (!grav[s][i] || grav[s][(i + N - 1) % N]) continue; if (q++ % 2 === 0) for (let j = i; grav[s][j % N] === 1; j++) grav[s][j % N] = 2; } }
    }
  }
  // ───── 질의 ─────
// c: 마지막 위치를 기억하는 곳 (차마다 따로 두면 여러 대가 달려도 빠르다)
  project(x, z, out = {}, c = this) {
    const { o, N } = this, X = o.x, Z = o.z; let i = c.hint, d = i >= 0 && i < N ? (X[i] - x) ** 2 + (Z[i] - z) ** 2 : 1e9;
    if (d > 2500) { const q = this.near(x, z, 2); if (q[0] >= 0) i = q[0]; else { d = 1e12; for (let k = 0; k < N; k++) { const e = (X[k] - x) ** 2 + (Z[k] - z) ** 2; if (e < d) { d = e; i = k; } } } }
    else for (;;) { const a = i + 1 < N ? i + 1 : 0, b = i > 0 ? i - 1 : N - 1, da = (X[a] - x) ** 2 + (Z[a] - z) ** 2, db = (X[b] - x) ** 2 + (Z[b] - z) ** 2; if (da < d) { i = a; d = da; } else if (db < d) { i = b; d = db; } else break; }
    c.hint = i;
    // 접선이 점마다 이어지며 도는 띠 위의 자리를 뉴턴법으로 찾는다: 급커브 안쪽에서도 위치와 높이가 끊기지 않는다
    const ds = o.ds, sn = Math.sin(o.h[i]), cs = Math.cos(o.h[i]), qx = x - X[i], qz = z - Z[i], f0 = qx * sn + qz * cs, l0 = qx * cs - qz * sn; if (f0 < 0) i = i > 0 ? i - 1 : N - 1;
    const j = i + 1 < N ? i + 1 : 0, dh = wrap(o.h[j] - o.h[i]); let t = (f0 < 0 ? 1 : 0) + f0 / Math.max(ds * 0.25, ds - l0 * dh), h, ex, ez, s1, c1;
    for (let k = 0; ; k++) { t = clamp(t, 0, 1); h = o.h[i] + dh * t; ex = x - lerp(X[i], X[j], t); ez = z - lerp(Z[i], Z[j], t); s1 = Math.sin(h); c1 = Math.cos(h); if (k === 1) break; t += (ex * s1 + ez * c1) / Math.max(ds * 0.25, ds - (ex * c1 - ez * s1) * dh); }
    out.i = i; out.t = t; out.s = (i + t) * ds; out.h = h; out.lat = ex * c1 - ez * s1; out.b = lerp(o.b[i], o.b[j], t); out.y = lerp(o.y[i], o.y[j], t) - this.cross(out.lat, out.b); return out;
  }
  // 바퀴 한 개 아래의 높이와 노면: 연석 단면과 노면 굴곡까지 포함
  probe(x, z, c, out) {
    const p = this.project(x, z, out, c), a = Math.abs(p.lat), s = p.lat > 0 ? 0 : 1, i = p.t < 0.5 ? p.i : (p.i + 1) % this.N, e = this.w / 2, q = p.surf = this.surfAt(a, s, i);
    if (q.id === 1) { const u = a - e; p.y += u < 1 ? 0.006 + 0.049 * u + 0.008 * Math.sin(p.s * 7) * u : 0.055 - 0.34 * (u - 1); }
    else if (q.off && q.id !== 2) p.y += -0.03 + (Math.sin(x * 1.9 + z * 0.8) * 0.01 + Math.sin(x * 0.7 - z * 2.3) * 0.0077) * (q.id === 4 ? 1.5 : 1);
    else { const R = this.D.rough || 0.25; p.y += R * (Math.sin(p.s * 0.9 + p.lat * 0.6) * 0.0035 + Math.sin(p.s * 2.7 - p.lat * 1.3) * 0.0022 + (q.loose ? Math.sin(x * 1.3 + z * 1.7) * 0.01 : 0)); }
    return p;
  }
  // 이 코스 노면에서의 마찰 배율 (비포장·눈길은 차의 비포장 능력에 따라 다르다)
  muRoad(S) { const q = this.base || SURF.road; return q.loose ? Math.min(1, q.mu * S.loose) : q.mu; }
  surfAt(a, s, i) {
    const e = this.w / 2; if (a <= e) return this.base || SURF.road; if (a < e + 1.25 && this.kerb[s][i]) return SURF.kerb; const g = a > e + 2 ? this.grav[s][i] : 0; return g === 1 ? SURF.gravel : g === 2 ? SURF.pave : this.verge;
  }
  point(s, lat, out = {}) { const { o, N } = this; let f = s / o.ds; f = ((f % N) + N) % N; const i = Math.floor(f), t = f - i, j = (i + 1) % N, h = o.h[i] + wrap(o.h[j] - o.h[i]) * t; out.i = i; out.h = h; out.x = lerp(o.x[i], o.x[j], t) + Math.cos(h) * lat; out.z = lerp(o.z[i], o.z[j], t) - Math.sin(h) * lat; out.b = lerp(o.b[i], o.b[j], t); out.y = lerp(o.y[i], o.y[j], t) - this.cross(lat, out.b); out.g = (o.y[j] - o.y[i]) / o.ds; return out; }
  lerpAt(A, s) { const N = this.N; let f = s / this.ds; f = ((f % N) + N) % N; const i = Math.floor(f); return lerp(A[i], A[(i + 1) % N], f - i); }
  query(a, b, c, d, out = []) { out.length = 0; return out; }
// 방호벽: 네 모서리를 각각 접촉점으로 처리해 차가 벽을 따라 돌고 긁힌다
  collideVeh(v) {
    const c = v.centerPos(this._cc || (this._cc = {})), S = v.S.half, P = this._cp || (this._cp = { hint: 0 }), M = this._cm || (this._cm = { hint: 0 }); M.hint = v.hint; this.project(c.x, c.z, P, M); v.hint = M.hint;
    const s0 = P.lat > 0 ? 0 : 1; if (Math.abs(P.lat) + S.l + 0.6 < Math.min(this.off[s0][P.i], this.off[s0][(P.i + 1) % this.N]) && Math.abs(P.lat) + S.l + 0.6 < this.off[1 - s0][P.i]) return;
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let push = 0, px = 0, pz = 0, imp = 0, cx = 0, cz = 0;
    for (let k = 0; k < 4; k++) {
      const a = k < 2 ? S.l : -S.l, b = k & 1 ? -S.w : S.w, x = c.x + fx * a + fz * b, z = c.z + fz * a - fx * b; this.project(x, z, P, M);
      const s = P.lat > 0 ? 0 : 1, F = this.off[s], n = (P.i + 1) % this.N, d = Math.abs(P.lat) - lerp(F[P.i], F[n], P.t) + 0.12; if (d <= 0) continue;
      const g = s ? 1 : -1, sl = (F[n] - F[P.i]) / this.ds; let ax = Math.cos(P.h) * g + Math.sin(P.h) * sl, az = -Math.sin(P.h) * g + Math.cos(P.h) * sl; const l = Math.hypot(ax, az); ax /= l; az /= l;
      const m = v.hit(x, z, ax, az, 0.08, 0.22); if (m > imp) imp = m; if (d > push) { push = d; px = ax; pz = az; cx = x; cz = z; }
    }
    if (push > 0) { v.x += px * push; v.z += pz * push; const sp = Math.hypot(v.vx, v.vy); if (sp > 5) { v.scr = sp; v.scx = cx; v.scz = cz; v.snx = px; v.snz = pz; } if (imp > 0.4) v.emit('crash', { imp, what: 'wall', x: cx, z: cz }); }
  }
  setNight(n) { const on = n > 0.3; if (this.lampGlow) this.lampGlow.visible = on; if (this.heads) this.heads.material.color.setRGB(on ? 16 : 0.7, on ? 15.5 : 0.7, on ? 14 : 0.7); }
  setWet(w, white = 0) { const b = this.base; this.grip = white ? (b ? 1 : 0.5) : w > 0 ? (b ? 0.88 : 0.74) : 1; } // 눈 쌓인 아스팔트 0.5
  // 움직이는 배경, 가까운 풀만 그리기
  update(t = 0, dt = 0, cam = null) { for (const f of this.anim) f(t, dt); if (cam) { this.lod.update(cam); for (const p of this.patches) p.mesh.visible = Math.hypot(p.x - cam.x, p.z - cam.z) < p.r + this.far; } }
  dispose() { this.root.removeFromParent(); this.root.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) { for (const k of ['map', 'normalMap', 'roughnessMap']) if (m.material[k] && !m.material[k].userData.keep) m.material[k].dispose(); m.material.dispose(); } }); if (this.lamp) this.lamp.tex.dispose(); }

  setStartLamps(n, col = 0) { this.startLamps.forEach((m, i) => { if (i < n) m.material.color.setRGB(col ? 0.02 : 5, col ? 4 : 0.02, col ? 0.4 : 0.01); else m.material.color.setRGB(0.05, 0.01, 0.01); }); }
  xyz(s, lat, dy = 0) { const p = this.point(s, lat); return { x: p.x, y: p.y + dy, z: p.z }; }
  // 추천 주행선 (제동 구간은 빨강)
  lineMesh() {
    const { N } = this, n = N * 2, pos = new Float32Array(n * 6), idx = [], col = new Float32Array(n * 6); this.lnN = n;
    for (let i = 0; i < n; i++) { const s = i / 2 * this.ds, l = this.lerpAt(this.line.lat, s); for (const [k, d] of [[0, 0.34], [1, -0.34]]) { const p = this.point(s, l + d); pos.set([p.x, p.y + 0.022, p.z], (i * 2 + k) * 3); } if (i < n - 1) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(), ln = new Float32Array(n * 4); for (let i = 0; i < n; i++) ln.set([1, i / 2 * this.ds, -1, i / 2 * this.ds], i * 4); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('ln', new THREE.BufferAttribute(ln, 2)); g.setIndex(idx);
    // 앞을 가리키는 화살표 무늬, 멀어지면 고른 띠로
    this.lineObj = new THREE.Mesh(g, hook(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 'line2', { vpars: 'attribute vec2 ln; varying vec2 vLn;', vbegin: 'vLn=ln;', pars: 'varying vec2 vLn;', color: '{ float a=abs(vLn.x), q=(vLn.y+a*.62)/2.2, w=fwidth(q)*1.1+.015, t=fract(q), c=smoothstep(.0,w,t)*(1.-smoothstep(.42,.42+w,t)); c=mix(c,.42,smoothstep(.2,.6,w)); diffuseColor.a*=c*(1.-smoothstep(1.-fwidth(a)*1.5-.12,1.,a)); }' })); this.lineObj.name = 'line'; this.lineObj.frustumCulled = false; this.root.add(this.lineObj);
  }
  setPlan(S) { // 차에 맞춘 속도 계획
    const P = this.plan = speedPlan(this.o, this.line, S, this.grip * this.muRoad(S), 0.9), { N } = this, c = this.lineObj.geometry.attributes.color, k = 0.55;
    for (let i = 0; i < this.lnN; i++) { const a = Math.floor(i / 2), v0 = P.v[a], v1 = P.v[(a + 3) % N], acc = (v1 * v1 - v0 * v0) / (6 * this.ds); const t = clamp(-acc / 9, 0, 1), m = acc > 0.6 ? 0 : acc < -1.5 ? 2 : 1; const R = m === 2 ? [1, 0.12 * (1 - t), 0.02] : m === 1 ? [1, 0.7, 0.05] : [0.05, 0.85, 0.3]; for (const q of [0, 1]) c.setXYZ(i * 2 + q, R[0] * k, R[1] * k, R[2] * k); }
    c.needsUpdate = true; return P;
  }
  blurLine(night) { this.lineObj.material.opacity = night ? 0.5 : 0.72; }
}
