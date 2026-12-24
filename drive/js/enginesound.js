// 엔진 소리 합성: 실린더 점화 순서대로 배기 펄스를 만들고 배기관 공명을 통과시켜 회전수별 반복음을 굽는다. 재생 때는 두 회전수·부하 사이를 섞는다
import { clamp, lerp } from './util.js';

const SR = 32000;
const even = (n, b) => ({ f: Array.from({ length: n }, (_, i) => i * 720 / n), b });
const ALT = n => Array.from({ length: n }, (_, i) => i % 2), ONE = n => Array(n).fill(0);
// f 점화 각도(720도), b 배기 뱅크, L 배기관 길이(m), g 반사, fc 소음기 차단(부하 끔/켬 Hz), w 펄스 폭(도), nz 가스 소음, ro 불규칙함, dr 포화, wh 터보 휘파람, sc 슈퍼차저, gw 기어 울음
const K = {
  i3: { ...even(3, ONE(3)), L: 1.7, g: 0.52, fc: [520, 2300], w: 74, nz: 0.2, ro: 0.1, dr: 1.3, wh: 0.5 },
  i4: { ...even(4, ONE(4)), L: 2.3, g: 0.5, fc: [420, 1700], w: 66, nz: 0.17, ro: 0.07, dr: 1.0 },
  i4t: { ...even(4, ONE(4)), L: 1.9, g: 0.58, fc: [560, 3100], w: 62, nz: 0.26, ro: 0.09, dr: 1.7, wh: 1 },
  i4r: { ...even(4, ONE(4)), L: 1.15, g: 0.64, fc: [1300, 5600], w: 56, nz: 0.42, ro: 0.15, dr: 2.6, wh: 1.6, gw: 1 },
  i6: { ...even(6, ONE(6)), L: 2.0, g: 0.6, fc: [650, 3000], w: 58, nz: 0.17, ro: 0.07, dr: 1.5 },
  i6t: { ...even(6, ONE(6)), L: 1.6, g: 0.62, fc: [700, 3900], w: 54, nz: 0.27, ro: 0.09, dr: 2.0, wh: 1.2 },
  f6: { ...even(6, ALT(6)), L: 1.25, g: 0.66, fc: [900, 5200], w: 50, nz: 0.24, ro: 0.08, dr: 1.9, dl: 0.03 },
  v6r: { f: [0, 120, 240, 360, 480, 600], b: ALT(6), L: 0.95, g: 0.68, fc: [1500, 6500], w: 48, nz: 0.34, ro: 0.11, dr: 2.4, wh: 1, gw: 1.2 },
  v6f: { f: [0, 90, 240, 330, 480, 570], b: ALT(6), L: 0.8, g: 0.6, fc: [1500, 6000], w: 46, nz: 0.36, ro: 0.09, dr: 2.2, wh: 1.4, gw: 1 },
  v8t: { ...even(8, [0, 1, 1, 0, 1, 0, 0, 1]), L: 2.1, g: 0.6, fc: [480, 2700], w: 60, nz: 0.23, ro: 0.09, dr: 1.8, wh: 0.8, un: 0.16, dl: 0.06, hd: 0.00008 },
  v8x: { ...even(8, [0, 1, 1, 0, 1, 0, 0, 1]), L: 2.4, g: 0.66, fc: [560, 3000], w: 64, nz: 0.24, ro: 0.13, dr: 2.3, sc: 1, un: 0.22, dl: 0.07, hd: 0.00009 },
  v8f: { ...even(8, ALT(8)), L: 1.15, g: 0.68, fc: [1000, 5600], w: 46, nz: 0.26, ro: 0.07, dr: 2.2, wh: 0.8 },
  v8r: { ...even(8, [0, 1, 1, 0, 1, 0, 0, 1]), L: 1.1, g: 0.68, fc: [1200, 5600], w: 52, nz: 0.32, ro: 0.12, dr: 2.8, un: 0.18, dl: 0.05, hd: 0.00005, gw: 1.2 },
  v10: { ...even(10, ALT(10)), L: 1.0, g: 0.72, fc: [1100, 6800], w: 44, nz: 0.22, ro: 0.06, dr: 2.1 },
  v12: { ...even(12, ALT(12)), L: 0.95, g: 0.74, fc: [1000, 7000], w: 42, nz: 0.18, ro: 0.05, dr: 1.9 },
  v16: { ...even(16, ALT(16)), L: 1.6, g: 0.66, fc: [600, 3800], w: 46, nz: 0.28, ro: 0.05, dr: 2.0, wh: 1.4 },
};
export const engineKind = k => K[k] || null;
export const prewarm = (ctx, kind, red) => { if (K[kind]) loops(ctx, kind, red); };

// 한 회전수·부하의 반복음 (여러 사이클). 관 안의 울림이 이어지도록 두 번 돌려 두 번째 것을 쓴다
export function bake(kind, rpm, load, burble = load < 0.3) {
  const E = K[kind] || K.i4, n = E.f.length, cyc = 120 / rpm, nC = clamp(Math.round(0.5 / cyc), 5, 44), N = Math.round(nC * cyc * SR), spc = N / nC; let sd = (rpm * 7 + load * 991 + n * 131) | 0; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; }, B = [new Float32Array(N), new Float32Array(N)], V = [new Float32Array(N), new Float32Array(N)];
  const tr = SR * 0.00035, td = Math.max(SR * 0.0006, E.w / 720 * spc * (0.55 + 0.25 * load)), hump = 150 / 720 * spc, hi = clamp(rpm / 6500, 0, 1), ro = E.ro * (1 - 0.72 * hi), nz = E.nz * (1 - 0.45 * hi), cv = E.f.map((_, i) => 1 + (E.un || 0.035) * (1 - 0.4 * hi) * Math.sin(i * 2.4 + 0.7)), A = 0.28 + 0.72 * load, ln = Math.ceil(td * 5);
  for (let c = 0; c < nC; c++) for (let i = 0; i < n; i++) {
    const miss = burble && rnd() < ro * 0.8, a = A * cv[i] * (1 + ro * (rnd() * 2 - 1) * (burble ? 2.2 : 1)) * (miss ? 0.25 : 1) * (burble && rnd() < ro * 0.35 ? 2.6 : 1), t0 = (c + E.f[i] / 720) * spc + (rnd() - 0.5) * ro * spc * 0.012 + SR * (E.hd || 0.000022) * ((i * 5) % 7), b = B[E.b[i]], v = V[E.b[i]], s0 = Math.floor(t0);
    for (let k = 0; k < ln; k++) { const t = k + 1 - (t0 - s0), e = t < tr ? t / tr : Math.exp(-(t - tr) / td); b[(s0 + k) % N] += a * e; v[(s0 + k) % N] += a * e; }
    const h0 = s0 + Math.floor(td * 1.4), hl = Math.floor(hump); for (let k = 0; k < hl; k++) { const q = Math.sin(k / hl * Math.PI); b[(h0 + k) % N] += a * 0.3 * q * q; v[(h0 + k) % N] += a * 0.5 * q * q; }
  }
  const out = new Float32Array(N), fc = lerp(E.fc[0], E.fc[1], load) * (0.7 + 0.5 * Math.min(1, rpm / 7000)), kM = 1 - Math.exp(-2 * Math.PI * fc / SR), kR = 1 - Math.exp(-2 * Math.PI * 2600 / SR), kH = Math.exp(-2 * Math.PI * 32 / SR);
  for (let q = 0; q < 2; q++) {
    const x = B[q], v = V[q]; if (q && !E.b.some(z => z)) break; const D = Math.max(8, Math.round(2 * E.L * (q ? 1 + (E.dl || 0.012) : 1) / 480 * SR)), dl = new Float32Array(D), D2 = Math.max(6, Math.round(D * 0.29)), d2 = new Float32Array(D2); let p = 0, p2 = 0, lr = 0, m1 = 0, m2 = 0, hx = 0, hy = 0, nb = 0;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < N; i++) {
      const w = rnd() * 2 - 1; nb += (w - nb) * 0.55; const s = x[i] + (w * 0.6 + nb) * nz * (0.16 + v[i]) * (0.35 + 0.9 * load);
      lr += (dl[p] - lr) * kR; const y = s - lr * E.g; dl[p] = y; if (++p >= D) p = 0; const z = y + d2[p2] * 0.34; d2[p2] = y; if (++p2 >= D2) p2 = 0;
      m1 += (z - m1) * kM; m2 += (m1 - m2) * kM; const o = m2 * 0.72 + m1 * 0.28; hy = kH * (hy + o - hx); hx = o; if (pass) out[i] += hy;
    }
  }
  let r = 0; for (let i = 0; i < N; i++) r += out[i] * out[i]; r = Math.sqrt(r / N) || 1; const dr = E.dr * (0.5 + 0.7 * load); let r2 = 0; for (let i = 0; i < N; i++) { const y = Math.tanh(out[i] / r * 0.5 * dr) / Math.sqrt(dr); out[i] = y; r2 += y * y; } r2 = Math.sqrt(r2 / N) || 1; for (let i = 0; i < N; i++) out[i] = clamp(out[i] / r2 * 0.23, -1, 1);
  // 이음매 정리: 끝 48 표본을 처음 값으로 부드럽게 잇는다
  const X = 48; for (let i = 0; i < X; i++) { const k = i / X; out[N - X + i] = lerp(out[N - X + i], out[0], k * k); }
  return { d: out, rpm: 120 * nC / (N / SR) };
}

const cache = new Map();
const PTS = [0.13, 0.27, 0.45, 0.67, 0.95], OFF = [0.13, 0.4, 0.8];
function loops(ctx, kind, red) { // 종류별로 한 번만 굽는다
  const key = kind + red; let L = cache.get(key); if (L) return L; const mk = (x, load) => { const q = bake(kind, Math.max(700, x * red), load, load < 0.3 && x > 0.2), b = ctx.createBuffer(1, q.d.length, SR); b.getChannelData(0).set(q.d); return { b, rpm: q.rpm }; };
  L = { on: PTS.map(x => mk(x, 1)), off: OFF.map(x => mk(x, 0)) }; if (cache.size > 7) cache.delete(cache.keys().next().value); cache.set(key, L); return L;
}

// 엔진 하나의 재생기. out: 연결할 노드
export class EngineVoice {
  constructor(ctx, kind, red, out) {
    this.ctx = ctx; this.kind = kind; this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(out); this.n = []; const L = loops(ctx, kind, red);
    for (const set of ['on', 'off']) for (const l of L[set]) { const s = ctx.createBufferSource(); s.buffer = l.b; s.loop = true; const g = ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(this.g); s.start(0, Math.random() * l.b.duration); this.n.push({ s, g, rpm: l.rpm, on: set === 'on', last: 0 }); }
    this.on = this.n.filter(q => q.on); this.off = this.n.filter(q => !q.on);
  }
  // dop: 도플러 배율
  update(rpm, load, gain, t, dop = 1, tc = 0.018) {
    rpm = Math.max(rpm, 60); const mix = (A, w) => { let i = 0; while (i < A.length - 2 && rpm > A[i + 1].rpm) i++; const u = clamp(Math.log(rpm / A[i].rpm) / Math.log(A[i + 1].rpm / A[i].rpm), 0, 1); A.forEach((q, k) => { const a = w * (k === i ? Math.cos(u * Math.PI / 2) : k === i + 1 ? Math.sin(u * Math.PI / 2) : 0); if (a > 0.001 || q.last > 0.001) { q.g.gain.setTargetAtTime(a, t, tc); q.s.playbackRate.setTargetAtTime(clamp(rpm / q.rpm * dop, 0.08, 6), t, tc); } q.last = a; }); };
    const k = clamp(load, 0, 1); mix(this.on, Math.sqrt(k)); mix(this.off, Math.sqrt(1 - k)); this.g.gain.setTargetAtTime(gain, t, tc * 1.4);
  }
  dispose() { for (const q of this.n) { try { q.s.stop(); } catch (e) { /* 이미 멈춤 */ } q.s.disconnect(); q.g.disconnect(); } this.g.disconnect(); }
}
