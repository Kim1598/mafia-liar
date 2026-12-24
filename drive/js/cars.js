// 차량 제원: 모두 가상의 차. 출력·기어·무게·타이어·서스펜션·공력을 정하고, 최고속도와 가속 성능은 제원에서 계산한다
import { clamp, lerp, DEG } from './util.js';

export const G0 = 9.81, RPM = 60 / (2 * Math.PI), PS = 735.5, RHO = 0.6; // RHO: 공기밀도의 절반

// 토크 곡선 모양 [레드라인 대비 회전수, 상대 토크]
const SHAPE = {
  na: [[0, 0.45], [0.12, 0.62], [0.28, 0.78], [0.45, 0.9], [0.62, 0.985], [0.72, 1], [0.85, 0.97], [0.94, 0.915], [1, 0.84], [1.04, 0.6]],
  turbo: [[0, 0.32], [0.15, 0.5], [0.27, 0.86], [0.36, 1], [0.66, 1], [0.8, 0.94], [0.92, 0.845], [1, 0.74], [1.04, 0.5]],
  big: [[0, 0.5], [0.15, 0.78], [0.3, 0.94], [0.5, 1], [0.66, 0.985], [0.8, 0.93], [0.92, 0.84], [1, 0.75], [1.04, 0.5]],
  race: [[0, 0.4], [0.2, 0.6], [0.4, 0.8], [0.6, 0.96], [0.75, 1], [0.88, 0.97], [0.96, 0.91], [1, 0.86], [1.04, 0.6]],
  ev: [[0, 1], [0.3, 1], [0.4, 0.76], [0.5, 0.61], [0.65, 0.47], [0.8, 0.38], [1, 0.3], [1.03, 0.15]],
};
const look = (T, x) => { for (let i = 1; i < T.length; i++) if (x < T[i][0]) { const [r0, t0] = T[i - 1], [r1, t1] = T[i]; return t0 + (t1 - t0) * (x - r0) / (r1 - r0); } return T[T.length - 1][1]; };
function torqueCurve(shape, hp, red) {
  const T = SHAPE[shape]; let pk = 0; for (let x = 0.05; x <= 1; x += 0.01) pk = Math.max(pk, x * look(T, x));
  const k = hp * PS / (pk * red / RPM); return T.map(([x, t]) => [Math.round(x * red), t * k]);
}
// 기어비: 1단 v1, 최고단 vn(km/h)에서 레드라인. 고단으로 갈수록 간격이 좁아진다
const gears = (n, v1, vn, red, rw, p = 0.84) => Array.from({ length: n }, (_, i) => red / RPM * rw / (v1 * Math.pow(vn / v1, Math.pow(i / (n - 1), p)) / 3.6));

const BASE = {
  kind: '일반', wd: 0.5, hcg: 0.47, track: 1.6, rw: 0.34, lock: 470, ratio: 13,
  mu: 1.2, C: 1.42, kp: 0.105, ap: 0.13, ls: 0.07, gf: 1, gr: 1.05, loose: 1, tw: 170, // 타이어: 접지력, 곡선, 최대 슬립, 하중 민감도, 앞뒤 배율, 비포장 배율, 온도 폭
  fr: 1.9, rg: 2.6, arb: 0.56, zeta: 0.5, tr: 0.07, // 승차 진동수(Hz), 롤(도/g), 앞 스태빌라이저 비중, 감쇠비, 범프 여유(m)
  cdA: 0.7, ClA: 0.3, af: 0.44, crr: 0.012,
  drive: 'R', split: 0.4, lsd: [40, 0.35, 0.2], ctr: 0, // 차동 제한: 예압(Nm), 가속 비율, 감속 비율 / 센터 잠금(Nm)
  box: 'dct', idle: 900, IE: 0.14, eff: 0.91, lag: 0, spool: 0.35, shift: 0.063, hy: 0, regen: 0, bias: 0.6, Iw: 1.3, brk: 1.04,
};
function make(o) {
  const S = { ...BASE, ...o }, L = S.wb; S.a = +(L * (1 - S.wd)).toFixed(3); S.b = +(L - S.a).toFixed(3); S.centerOff = +(S.a - S.wf).toFixed(3); S.half = { l: S.len / 2, w: S.wid / 2 }; S.Iz = S.Iz || S.m * S.a * S.b * 0.86;
  if (S.shape) S.TQ = torqueCurve(S.shape, S.hp - (S.hy || 0), S.redline);
  if (S.gn) { S.fin = 1; S.G = gears(S.gn, S.g1, S.gv, S.redline, S.rw, S.gp); S.GR = S.G[0] * 0.95; }
  return S;
}

const LIST = {
  sedan: { name: '연습용 세단', sub: '2.0 가솔린 · 전륜구동', kind: '일반', m: 1380, wb: 2.78, wd: 0.55, wf: 1.4, len: 4.72, wid: 1.84, hcg: 0.52, track: 1.56, rw: 0.33, ratio: 14, Iz: 2250, mu: 1.03, C: 1.4, kp: 0.12, ap: 0.14, gr: 1.06, fr: 1.35, rg: 4.4, arb: 0.6, tr: 0.09, cdA: 0.66, ClA: 0, drive: 'F', lsd: [0, 0, 0], idle: 780, redline: 6500, IE: 0.2, bias: 0.66, box: 'at', eye: [1.13, -0.36], snd: 'i4', max: 200, hp: 163, color: '#e9e9e6',
    TQ: [[0, 118], [800, 150], [1500, 177], [2500, 194], [3500, 206], [4500, 211], [5500, 204], [6500, 184], [7200, 150]] },
  moa: { name: '모아', sub: '1.0 터보 경차 · 전륜구동', kind: '경차', m: 930, wb: 2.4, wd: 0.61, wf: 1.2, len: 3.6, wid: 1.6, hcg: 0.55, track: 1.42, rw: 0.29, ratio: 13.5, mu: 1.092, C: 1.38, kp: 0.12, ap: 0.14, gr: 1.08, fr: 1.55, rg: 4.4, arb: 0.55, cdA: 0.62, ClA: 0, drive: 'F', lsd: [0, 0, 0], shape: 'turbo', hp: 135, redline: 6600, idle: 850, IE: 0.1, lag: 0.45, bias: 0.68, gn: 5, g1: 52, gv: 209, shift: 0.108, eye: [1.2, -0.2], snd: 'i3', color: '#f0c419' },
  raon: { name: '라온 R', sub: '2.0 터보 핫해치 · 전륜구동', kind: '핫해치', m: 1390, wb: 2.65, wd: 0.62, wf: 1.36, len: 4.3, wid: 1.84, hcg: 0.5, track: 1.6, rw: 0.335, mu: 1.298, gr: 1.05, fr: 1.95, rg: 2.7, arb: 0.4, cdA: 0.7, ClA: 0.32, drive: 'F', lsd: [80, 0.55, 0.15], shape: 'turbo', hp: 385, redline: 7000, idle: 850, lag: 0.5, bias: 0.68, gn: 7, g1: 62, gv: 291, eye: [1.13, -0.3], snd: 'i4t', color: '#1c6dd0' },
  hanui: { name: '하늬 GT', sub: '3.0 직렬 6기통 터보 · 후륜구동', kind: '스포츠카', m: 1490, wb: 2.72, wd: 0.52, wf: 1.38, len: 4.52, wid: 1.88, hcg: 0.47, track: 1.6, rw: 0.345, mu: 1.318, fr: 2.0, rg: 2.4, cdA: 0.7, ClA: 0.47, shape: 'turbo', hp: 545, redline: 7200, lag: 0.45, gn: 8, g1: 62, gv: 337, gp: 0.8, eye: [1.06, -0.42], snd: 'i6t', color: '#b3b8bd' },
  taesan: { name: '태산 TR', sub: '4.4 V8 트윈터보 · 사륜구동 세단', kind: '고성능 세단', m: 1840, wb: 2.98, wd: 0.54, wf: 1.5, len: 4.98, wid: 1.92, hcg: 0.5, track: 1.65, rw: 0.355, mu: 1.318, fr: 1.8, rg: 2.7, cdA: 0.74, ClA: 0.42, drive: 'A', split: 0.34, shape: 'turbo', hp: 770, redline: 7200, lag: 0.4, gn: 8, g1: 60, gv: 342, gp: 0.8, bias: 0.63, eye: [1.13, -0.4], snd: 'v8t', color: '#23272e' },
  maru: { name: '마루 X', sub: '4.0 V8 트윈터보 · 사륜구동 SUV', kind: '고성능 SUV', m: 2090, wb: 2.96, wd: 0.55, wf: 1.48, len: 4.88, wid: 2.0, hcg: 0.64, track: 1.7, rw: 0.38, mu: 1.277, loose: 1.18, fr: 1.75, rg: 2.8, tr: 0.11, cdA: 0.95, ClA: 0.32, drive: 'A', split: 0.42, ctr: 400, shape: 'turbo', hp: 790, redline: 7000, lag: 0.42, gn: 8, g1: 56, gv: 316, gp: 0.8, bias: 0.64, eye: [1.38, -0.3], snd: 'v8t', color: '#3f5a46' },
  bulgom: { name: '불곰 V8', sub: '6.5 V8 슈퍼차저 · 후륜구동 머슬카', kind: '머슬카', m: 1790, wb: 2.86, wd: 0.55, wf: 1.46, len: 4.88, wid: 1.96, hcg: 0.49, track: 1.64, rw: 0.355, mu: 1.277, C: 1.38, kp: 0.12, ap: 0.14, fr: 1.65, rg: 3.2, cdA: 0.82, ClA: 0.32, shape: 'big', hp: 910, redline: 7000, IE: 0.2, gn: 8, g1: 66, gv: 342, gp: 0.82, bias: 0.63, eye: [1.09, -0.52], snd: 'v8x', color: '#8c1d18' },
  baram: { name: '바람 D', sub: '3.0 직렬 6기통 터보 · 드리프트 전용', kind: '드리프트카', m: 1220, wb: 2.64, wd: 0.53, wf: 1.34, len: 4.46, wid: 1.9, hcg: 0.44, track: 1.64, rw: 0.335, ratio: 9.2, mu: 1.257, C: 1.26, kp: 0.15, ap: 0.17, gf: 1.06, gr: 0.98, fr: 2.2, rg: 2.4, arb: 0.6, cdA: 0.78, ClA: 0.73, lsd: [220, 0.9, 0.8], shape: 'turbo', hp: 835, redline: 8000, IE: 0.11, lag: 0.35, gn: 6, g1: 72, gv: 306, box: 'seq', shift: 0.045, eye: [1.08, -0.42], snd: 'i6t', color: '#7d2ae8' },
  sanbaram: { name: '산바람 WR', sub: '2.0 터보 랠리카 · 사륜구동', kind: '랠리카', m: 1180, wb: 2.53, wd: 0.53, wf: 1.3, len: 4.12, wid: 1.88, hcg: 0.45, track: 1.64, rw: 0.33, ratio: 10.5, mu: 1.339, C: 1.3, kp: 0.13, ap: 0.15, loose: 1.36, fr: 1.8, rg: 2.4, tr: 0.17, zeta: 0.62, cdA: 0.85, ClA: 1.37, drive: 'A', split: 0.5, lsd: [120, 0.6, 0.4], ctr: 500, shape: 'turbo', hp: 535, redline: 7600, IE: 0.09, lag: 0.2, gn: 6, g1: 62, gv: 260, box: 'seq', shift: 0.045, eye: [1.12, -0.36], snd: 'i4r', color: '#e9e9e6' },
  eunha: { name: '은하', sub: '3.0 직렬 6기통 · 클래식 로드스터', kind: '클래식', m: 1040, wb: 2.36, wd: 0.5, wf: 1.2, len: 4.08, wid: 1.64, hcg: 0.44, track: 1.38, rw: 0.325, ratio: 13.5, mu: 1.071, C: 1.26, kp: 0.15, ap: 0.16, gr: 1.07, fr: 1.45, rg: 4.2, cdA: 0.62, ClA: -0.1, lsd: [20, 0.25, 0.1], shape: 'na', hp: 310, redline: 7000, IE: 0.16, gn: 5, g1: 72, gv: 267, shift: 0.144, bias: 0.6, eye: [1.03, -0.5], snd: 'i6', color: '#8f1f1c' },
  seraphin: { name: '세라핀 RS', sub: '4.0 수평대향 6기통 · 후륜구동', kind: '슈퍼카', m: 1390, wb: 2.45, wd: 0.42, wf: 1.33, len: 4.42, wid: 1.88, hcg: 0.43, track: 1.6, rw: 0.345, mu: 1.463, fr: 2.3, rg: 1.8, cdA: 0.8, ClA: 1.68, af: 0.36, shape: 'na', hp: 685, redline: 9200, idle: 950, IE: 0.1, gn: 7, g1: 78, gv: 342, eye: [1.03, -0.3], snd: 'f6', color: '#d9d9d6' },
  acheron: { name: '아케론 V10', sub: '5.4 V10 미드십 · 사륜구동', kind: '슈퍼카', m: 1430, wb: 2.63, wd: 0.43, wf: 1.315, len: 4.52, wid: 1.96, hcg: 0.42, track: 1.66, rw: 0.345, mu: 1.494, fr: 2.3, rg: 1.7, cdA: 0.82, ClA: 1.78, af: 0.42, drive: 'A', split: 0.33, shape: 'na', hp: 855, redline: 8900, idle: 1000, IE: 0.11, gn: 7, g1: 78, gv: 357, eye: [0.97, -0.14], snd: 'v10', color: '#d2281a' },
  grantino: { name: '그란티노 GT', sub: '6.5 V12 프런트 · 후륜구동', kind: '슈퍼카', m: 1570, wb: 2.75, wd: 0.48, wf: 1.375, len: 4.7, wid: 1.95, hcg: 0.45, track: 1.67, rw: 0.355, mu: 1.463, fr: 2.1, rg: 2.0, cdA: 0.84, ClA: 1.26, shape: 'na', hp: 1015, redline: 9300, IE: 0.13, gn: 8, g1: 80, gv: 379, gp: 0.8, bias: 0.62, eye: [1.05, -0.5], snd: 'v12', color: '#0f4fb0' },
  voltega: { name: '볼테가 E', sub: '트리플 모터 전기 GT · 사륜구동', kind: '전기차', m: 2010, wb: 2.87, wd: 0.495, wf: 1.435, len: 4.76, wid: 2.0, hcg: 0.4, track: 1.7, rw: 0.36, mu: 1.483, fr: 2.1, rg: 1.8, cdA: 0.54, ClA: 0.84, drive: 'A', split: 0.4, shape: 'ev', hp: 1230, redline: 18000, idle: 0, box: 'ev', gn: 0, vmax: 328, regen: 0.16, bias: 0.62, eye: [1.0, -0.12], snd: 'ev', color: '#5b1fa8' },
  oberon: { name: '오베론 X1', sub: '4.0 V8 트윈터보 미드십 · 후륜구동', kind: '트랙 전용', m: 1140, wb: 2.76, wd: 0.42, wf: 1.38, len: 4.68, wid: 2.02, hcg: 0.37, track: 1.7, rw: 0.355, ratio: 12, mu: 1.669, C: 1.46, kp: 0.095, ap: 0.115, tw: 120, fr: 3.0, rg: 1.0, tr: 0.05, cdA: 1.08, ClA: 5.25, af: 0.42, shape: 'turbo', hp: 1070, redline: 8600, idle: 1100, IE: 0.09, lag: 0.3, gn: 7, g1: 84, gv: 359, shift: 0.045, eye: [0.93, -0.12], snd: 'v8f', color: '#e07a10' },
  biho: { name: '비호 GT', sub: '5.5 V8 레이스카 · 후륜구동', kind: 'GT 레이스카', m: 1190, wb: 2.7, wd: 0.47, wf: 1.42, len: 4.64, wid: 2.04, hcg: 0.38, track: 1.72, rw: 0.355, ratio: 11.5, mu: 1.792, C: 1.48, kp: 0.09, ap: 0.105, tw: 110, fr: 3.5, rg: 0.8, tr: 0.045, zeta: 0.62, cdA: 1.12, ClA: 5.67, af: 0.43, lsd: [120, 0.5, 0.4], shape: 'race', hp: 695, redline: 8800, idle: 1500, IE: 0.08, box: 'seq', shift: 0.041, gn: 6, g1: 92, gv: 308, eye: [0.98, -0.42], snd: 'v8r', color: '#f2c31b' },
  mir: { name: '미르', sub: '4.0 V8 하이브리드 · 사륜구동', kind: '하이퍼카', m: 1420, wb: 2.7, wd: 0.44, wf: 1.42, len: 4.66, wid: 2.03, hcg: 0.38, track: 1.7, rw: 0.355, ratio: 12, mu: 1.627, C: 1.45, kp: 0.095, ap: 0.115, fr: 2.7, rg: 1.2, tr: 0.055, cdA: 0.86, ClA: 3.78, af: 0.42, drive: 'A', split: 0.3, shape: 'turbo', hp: 1390, hy: 430, redline: 9000, idle: 1100, IE: 0.09, lag: 0.12, gn: 8, g1: 84, gv: 379, gp: 0.82, shift: 0.045, eye: [0.95, -0.14], snd: 'v8f', color: '#0e7c66' },
  beongae: { name: '번개', sub: '모터 4개 전기 하이퍼카 · 사륜구동', kind: '전기 하이퍼카', m: 2080, wb: 2.8, wd: 0.48, wf: 1.44, len: 4.72, wid: 2.04, hcg: 0.37, track: 1.72, rw: 0.36, ratio: 12, mu: 1.607, C: 1.44, kp: 0.095, ap: 0.115, fr: 2.5, rg: 1.2, tr: 0.055, cdA: 0.6, ClA: 2.42, drive: 'A', split: 0.45, tv: 1, shape: 'ev', hp: 2190, redline: 21000, idle: 0, box: 'ev', gn: 0, vmax: 423, regen: 0.2, eye: [0.96, -0.12], snd: 'evx', color: '#11b8d6' },
  cheondung: { name: '천둥 1800', sub: '8.0 V16 쿼드터보 · 사륜구동', kind: '하이퍼카', m: 1910, wb: 2.72, wd: 0.44, wf: 1.42, len: 4.62, wid: 2.06, hcg: 0.41, track: 1.74, rw: 0.365, mu: 1.545, fr: 2.4, rg: 1.4, cdA: 0.72, ClA: 1.68, drive: 'A', split: 0.36, shape: 'turbo', hp: 1800, redline: 7600, idle: 800, IE: 0.22, lag: 0.4, spool: 0.5, gn: 8, g1: 96, gv: 502, gp: 0.8, eye: [0.98, -0.16], snd: 'v16', color: '#101c3a' },
  aurora: { name: '오로라 LM', sub: '3.5 V6 하이브리드 · 내구 레이스 프로토타입', kind: '프로토타입', m: 960, wb: 3.1, wd: 0.47, wf: 1.56, len: 4.95, wid: 2.0, hcg: 0.31, track: 1.68, rw: 0.35, ratio: 10.5, mu: 1.895, C: 1.5, kp: 0.085, ap: 0.1, tw: 100, fr: 4.2, rg: 0.5, tr: 0.035, zeta: 0.65, cdA: 0.98, ClA: 8.61, af: 0.44, drive: 'A', split: 0.22, lsd: [150, 0.5, 0.45], shape: 'race', hp: 880, hy: 235, redline: 8800, idle: 1500, IE: 0.07, box: 'seq', shift: 0.036, gn: 7, g1: 100, gv: 349, eye: [0.82, 0.06], snd: 'v6r', color: '#e9e9e6' },
  hwasal: { name: '화살 F', sub: '1.6 V6 터보 하이브리드 · 오픈휠 포뮬러', kind: '포뮬러', m: 770, wb: 3.45, wd: 0.455, wf: 1.72, len: 5.35, wid: 1.96, hcg: 0.27, track: 1.6, rw: 0.355, ratio: 8.6, mu: 2.019, C: 1.52, kp: 0.08, ap: 0.095, tw: 95, fr: 4.8, rg: 0.35, tr: 0.03, zeta: 0.68, cdA: 1.28, ClA: 6.2, af: 0.445, lsd: [160, 0.5, 0.5], shape: 'race', hp: 1120, hy: 170, redline: 13000, idle: 3500, IE: 0.035, box: 'seq', shift: 0.027, gn: 8, g1: 104, gv: 365, gp: 0.86, eye: [0.86, -0.12], snd: 'v6f', color: '#c8102e', open: 1 },
};
export const CARS = {};
for (const id in LIST) CARS[id] = make(LIST[id]);
// 전기차는 최고속도에서 모터 최고 회전
for (const S of Object.values(CARS)) if (S.box === 'ev') { S.fin = 1; S.G = [S.redline / RPM * S.rw / (S.vmax / 3.6)]; S.GR = S.G[0]; S.IE = 0.02; }
export const CAR_ORDER = Object.keys(LIST);
export const SPEC = CARS.sedan;

// ───────── 연습용 세단의 변속기 ─────────
export const AUTO = [4.212, 2.637, 1.8, 1.386, 1.0, 0.772], AUTO_R = 3.385, FIN_A = 3.648;
export const MAN = [3.636, 2.05, 1.37, 1.03, 0.83], MAN_R = 3.58, FIN_M = 4.06;

export function torqueMax(rpm, TQ = SPEC.TQ) {
  for (let i = 1; i < TQ.length; i++) if (rpm < TQ[i][0]) { const a = TQ[i - 1], b = TQ[i]; return a[1] + (b[1] - a[1]) * (rpm - a[0]) / (b[0] - a[0]); }
  return TQ[TQ.length - 1][1];
}
// 하이브리드 모터: 저속은 토크 제한, 고속은 출력 제한 (바퀴 구동력 N)
export const hybridForce = (S, v) => (S.hy ? Math.min(S.hy * PS * 0.93 / Math.max(Math.abs(v), 1), S.m * 4.2) : 0);
// 해당 속도에서 낼 수 있는 최대 구동력 (AI·주행선 계산용)
export function maxForce(S, v) {
  const G = S.G || AUTO; let best = 0;
  for (const g of G) { const k = g * (S.G ? S.fin : FIN_A), rpm = Math.max(v / S.rw * k * RPM, S.box === 'ev' ? 0 : Math.min(2600, S.redline * 0.35)); if (rpm <= S.redline) best = Math.max(best, torqueMax(rpm, S.TQ) * k * S.eff / S.rw); }
  return best + hybridForce(S, v);
}
const dragForce = (S, v) => RHO * S.cdA * v * v + S.crr * S.m * G0;
// 구동력이 저항과 같아지는 속도 = 최고속도
function topSpeed(S) { let v = 20; while (v < 150 && maxForce(S, v) > dragForce(S, v)) v += 0.25; return v * 3.6; }
// 계획용 접지력: 좌우 하중 이동과 다운포스에 따른 하중 민감도를 뺀 값
export const planMu = (S, v = 0) => S.mu * 0.93 * Math.pow(1 + RHO * S.ClA * v * v / (S.m * G0), -S.ls);
// 0→v(km/h) 가속 시간 (접지 한계 포함)
export function accelTime(S, kmh, grip = 1) {
  let v = 0.1, t = 0, g = 0; const dt = 0.01, L = S.a + S.b, G = S.G || AUTO, fin = S.G ? S.fin : FIN_A;
  while (v < kmh / 3.6 && t < 60) {
    const down = RHO * S.ClA * v * v, W = S.m * G0 + down, mu = planMu(S, v) * grip * 1.02, F0 = maxForce(S, v), ax0 = Math.min(F0 / S.m, mu * G0), tr = S.m * ax0 * S.hcg / L;
    const Fr = Math.max(0, S.m * G0 * S.a / L + down * (1 - S.af) + tr), Ff = Math.max(0, S.m * G0 * S.b / L + down * S.af - tr), cap = mu * (S.drive === 'A' ? W * 0.97 : S.drive === 'R' ? Fr : Ff);
    v += (Math.min(F0, cap) - dragForce(S, v)) / (S.m * 1.03) * dt; t += dt; if (S.G && S.box !== 'ev' && g < G.length - 1 && v / S.rw * G[g] * fin * RPM > S.redline * 0.985) { g++; t += S.shift * 0.35; }
  }
  return t;
}

// ───────── 튜닝 ─────────
// 부품 4종 × 0~3단계. 단계별 배율
export const PARTS = [['eng', '엔진', ['순정', '+7%', '+14%', '+22%']], ['tyre', '타이어', ['순정', '스포츠', '세미 슬릭', '레이스']], ['light', '경량화', ['순정', '−4%', '−8%', '−13%']], ['aero', '공력·하체', ['순정', '1단계', '2단계', '3단계']]];
const cache = {};
export function tuned(id, t) {
  const B = CARS[id] || CARS.sedan; if (id === 'sedan' || !t) return B; const e = clamp(t.eng | 0, 0, 3), y = clamp(t.tyre | 0, 0, 3), l = clamp(t.light | 0, 0, 3), a = clamp(t.aero | 0, 0, 3); if (!(e + y + l + a)) return B;
  const key = `${id}|${e}${y}${l}${a}`; if (cache[key]) return cache[key];
  const pw = [1, 1.07, 1.14, 1.22][e], ms = [1, 0.96, 0.92, 0.87][l], o = { ...LIST[id] };
  o.hp = Math.round(o.hp * pw); if (o.hy) o.hy = Math.round(o.hy * pw); o.m = Math.round(o.m * ms); o.mu = o.mu * [1, 1.035, 1.07, 1.11][y]; o.ClA = (o.ClA ?? BASE.ClA) + [0, 0.35, 0.75, 1.2][a] * (1 + Math.max(0, o.ClA || 0) * 0.12); o.cdA = (o.cdA ?? BASE.cdA) * [1, 1.02, 1.045, 1.075][a]; o.fr = (o.fr ?? BASE.fr) * [1, 1.08, 1.16, 1.25][a]; o.rg = (o.rg ?? BASE.rg) * [1, 0.88, 0.77, 0.66][a]; if (o.gv) o.gv = o.gv * Math.pow(pw, 0.3); if (o.vmax) o.vmax = o.vmax * Math.pow(pw, 0.2);
  const S = make(o); if (S.box === 'ev') { S.fin = 1; S.G = [S.redline / RPM * S.rw / (S.vmax / 3.6)]; S.GR = S.G[0]; S.IE = 0.02; } S.tune = [e, y, l, a]; finish(S, id); return cache[key] = S;
}
// 성능 지수: 직선 가속·최고속도·코너링을 합쳐 100~999
export function rating(S) {
  const v = 45, lat = planMu(S) * (1 + RHO * S.ClA * v * v / (S.m * G0)), acc = accelTime(S, 200, 1);
  return Math.round(clamp(100 + 250 * Math.log(lat / 0.9) / Math.log(3.2) * 1.55 + 330 * Math.log(38 / acc) / Math.log(38 / 4.2) + 120 * clamp((S.max - 170) / 260, 0, 1), 100, 999));
}
export const klass = p => (p >= 900 ? 'R' : p >= 700 ? 'S' : p >= 570 ? 'A' : p >= 440 ? 'B' : p >= 250 ? 'C' : 'D');
// 물리엔진에서 실제로 잰 값 [0→100 초, 0→200 초, 최고속도 km/h]. 계산값을 이 비율로 맞춰, 튜닝한 차도 실제에 가깝게 보여 준다
const MEAS = { sedan: [8.58, 46.8, 213], moa: [7.26, 34.8, 207], raon: [4.95, 13.6, 288], hanui: [3.9, 10.1, 330], taesan: [2.67, 7.8, 339], maru: [3.12, 8.9, 313], bulgom: [4.22, 9, 334], baram: [4.6, 9.3, 296], sanbaram: [3.18, 8.3, 257], eunha: [4.81, 13.9, 261], seraphin: [2.79, 7.5, 339], acheron: [2.66, 6.5, 354], grantino: [3.12, 6.7, 374], voltega: [2.42, 5.6, 327], oberon: [2.43, 5, 356], biho: [2.47, 6.5, 306], mir: [2.14, 4.6, 377], beongae: [1.82, 3.7, 422], cheondung: [2.62, 5.2, 489], aurora: [1.68, 4.1, 345], hwasal: [2.22, 4, 349] };
function finish(S, id) {
  if (S.G) S.max = Math.round(topSpeed(S)); S.pi = rating(S); const c = [accelTime(S, 100), accelTime(S, 200), S.max], M = MEAS[id], k = (CARS[id].cal ||= M.map((m, i) => m / c[i]));
  S.zero = +(c[0] * k[0]).toFixed(1); S.z200 = +(c[1] * k[1]).toFixed(1); S.max = Math.round(c[2] * k[2]); return S;
}
for (const id in CARS) finish(CARS[id], id);
void lerp; void DEG;
