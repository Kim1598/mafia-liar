// 도깨비불 칼 '혼불 행렬': 어두운 저편에서 도깨비불이 엇박으로 하나둘 켜져 구불구불 줄지어 걸어온다. 쓰러진 자리에서 큰 불 하나가 일어나 씩 웃더니, 가까운 불부터 후, 후 꺼지고 연기 한 줄기만 남는다
import { wisp } from '../skin/figures2.js';
import { Motion, Atlas, R, cl, ss, mix, out } from './kit.js';
const BLU = [.45, 1.5, 3.4], PALE = [.9, 2.4, 3.2], N = 9, LIT = [0, 1, 1, 2, 3, 3, 4, 4, 4];
export class Blaze extends Motion {
  async make(rest) { const A = new Atlas(1536, 730, this.low); for (let i = 0; i < 4; i++) { A.add('w' + i, 190, 230, c => wisp(c, i / 4, 0), .88, .5, .54); await rest(); } for (let i = 0; i < 4; i++) A.add('g' + i, 190, 230, c => wisp(c, i / 4, .85), .88, .5, .54); for (let i = 0; i < 4; i++) { A.add('b' + i, 380, 480, c => wisp(c, i / 4, .85), 1.86, .5, .54); await rest(); } this.c = this.cards(A, 14); this.c.u.uEd.value.set(0, 0, 0); await rest(1); }
  begin() { this.pu = 0; }
  // 구불구불한 길: s 0은 뒤편 멀리, 1은 앞쪽 가까이
  road(s) { return this.fix(2.5 * Math.sin(s * 7.4 + .5) * (.55 + .45 * s), 0, mix(-4.2, 2.6, s)); }
  // 도깨비불 i의 자리와 꺼지는 때. 앞에 선 것부터 꺼진다
  one(i, t) { const k = i / (N - 1), P = this.road(mix(.94, .06, k) - .16 + .16 * ss(0, 2.4, t)); return [P[0], this.y + .95 + .16 * Math.sin(t * 2.3 + i * 1.7) + .12 * (i % 3), P[2]]; }
  off(i) { return 2.50 + i * .075; }
  puff(P, s) { const f = this.fx; for (let k = 0; k < 6 * Math.max(.7, f.k); k++) f.p({ x: P[0], y: P[1] + k * .05 * s, z: P[2], vx: (R() - .5) * .12, vy: .55 + k * .13, vz: (R() - .5) * .12, k: 2, add: 0, s0: .05 * s, s1: .22 * s, life: .7 + k * .07, c: [.62, .70, .82], a: .34, vr: .6 }); }
  beat(i) { LIT.forEach((b, k) => { if (b !== i) return; const P = this.one(k, this.t); this.fx.p({ x: P[0], y: P[1], z: P[2], k: 5, s0: .75, s1: .15, life: .32, c: BLU, fi: 0, vy: 1.2 }); this.fx.light(P[0], P[1], P[2], 6, [.8, 2.4, 5], .3); }); }
  // 쓰러진 자리에서 일어나는 큰 불
  burst() { const f = this.fx, { x, y, z } = this; f.light(x, y + 1.6, z, 14, [1.4, 4.4, 9], .8); for (let i = 0; i < 26 * f.k; i++) { const a = i * 2.4, v = .6 + R(); f.p({ x: x + Math.cos(a) * .3, y: y + .3, z: z + Math.sin(a) * .3, vx: Math.cos(a) * v, vy: 1.6 + R() * 2.6, vz: Math.sin(a) * v, k: 5, s0: .32, s1: .08, life: .55 + R() * .35, c: BLU, dr: 1.4 }); } }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, H = this.cue.hit, C = this.c, q = t - this.cue.top, fr = n => Math.floor(t * 9 + n * 1.3) & 3; void dt;
    for (let i = 0; i < N; i++) { const b = H[LIT[i]], v = t - b, e = this.off(i), d = t - e; if (v < 0) continue; if (d > 0) { if (!(this.pu & 1 << i)) { this.pu |= 1 << i; this.puff(this.one(i, t), 1); } if (d > .09) continue; } const P = this.one(i, t), s = .78 * out(v / .22) * (1 + .35 * Math.exp(-v * 6)) * (d > 0 ? 1 - d / .09 : 1) * (d > -.10 && d <= 0 ? 1.25 : 1), face = t > 2.02 + i * .03; C.put((face ? 'g' : 'w') + fr(i), P[0], P[1], P[2], s, { a: .96, g: .25, c: [.9, 1, 1.1] }); this.glow(P[0], P[1] - .05, P[2], s * 1.3, [.05, .24, .80], .55); f.blob(P[0], y + .03, P[2], .10, .5); if (R() < dt * 5 * f.k) f.p({ x: P[0], y: P[1] + .2, z: P[2], vy: .7, k: 0, s0: .05, s1: .01, life: .6, c: BLU, a: .8 }); }
    // 큰 불: 몸에서 스르르 일어나 커지고, 가만히 웃다가 마지막에 꺼진다
    const up = out((t - 1.30) / .62), bye = t - 3.22; if (t > 1.30 && bye < .12) { const s = 2.5 * mix(.25, 1, up) * (1 + .16 * Math.exp(-Math.abs(q) * 7)) * (bye > 0 ? 1 - bye / .12 : bye > -.12 ? 1.08 : 1), P = this.at(0, mix(.45, 1.95, up) + .05 * Math.sin(t * 2.6), .1); C.put('b' + fr(0), ...P, s, { a: .96 * ss(1.30, 1.42, t), g: .14, c: [.9, 1, 1.08] }); this.glow(...P, s * .85, [.05, .22, .80], .40); this.glow(P[0], P[1] - s * .1, P[2], s * .4, [.3, .9, 2.0], .22); if (R() < dt * 26 * f.k) f.p({ x: P[0] + (R() - .5) * .9, y: P[1] + (R() - .3) * .8, z: P[2] + (R() - .5) * .9, vy: 1.0 + R(), k: 0, s0: .05, s1: .01, life: .7, c: BLU, a: .9 }); }
    if (bye > 0 && !this.bp) { this.bp = 1; this.puff(this.at(0, 1.9, .1), 2.2); this.puff(this.at(.1, 2.1, .1), 1.6); }
    // 푸른 빛: 행렬이 늘수록 밝아지고 하나씩 꺼지며 어두워진다
    let n = 0; for (let i = 0; i < N; i++) if (t > H[LIT[i]] && t < this.off(i)) n++; const l = n / N * .55 + (t > 1.5 && bye < 0 ? .45 * up : 0); f.steady('fin', x, y + 1.4, z, 11, [.7 * l, 2.0 * l, 4.4 * l], 3); void cl;
  }
  start(...a) { this.bp = 0; super.start(...a); }
}
