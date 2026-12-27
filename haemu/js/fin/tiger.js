// 까치호랑이 벼락의 연출 '호랑이의 포효': 박자마다 발톱이 할퀴고, 민화 호랑이가 맴돌다 뛰어올라 커다란 얼굴로 포효하면 벼락이 쏟아진다
import { tigerHead, tigerRun, magpie } from '../skin/figures.js';
import { claw, pine } from './figs.js';
import { Motion, Atlas, FIN, R, TAU, cl, ss, mix, out, back } from './kit.js';
const AMB = [2.8, 1.45, .28], WAVE = [1.9, .62, .08], VOLT = [2.2, 2.3, 3.2], RED = [2.6, .45, .14], LEAF = [[.10, .34, .20], [.18, .46, .24], [.95, .52, .12]];
// 벼락이 떨어지는 때와 자리(각도, 거리)
const BOLT = [[1.85, 0, 0], [1.90, .9, 1.9], [1.97, 3.6, 2.1], [2.07, 5.1, 1.7], [2.18, 2.3, 2.3], [2.33, .2, 2.0], [2.50, 4.2, 2.2]];
export class Tiger extends Motion {
  async make(rest) {
    const A = new Atlas(2048, 760, this.low); for (let i = 0; i < 6; i++) { A.add('r' + i, 340, 240, c => tigerRun(c, i / 6), 1.34, .45, .62); await rest(); } for (let i = 0; i < 4; i++) { A.add('h' + i, 306, 300, c => tigerHead(c, i / 3), 1.06, .5, .40); await rest(); } A.add('k', 400, 300, claw, 1.12); A.add('p0', 200, 160, c => magpie(c, 1), 1.12, .55, .62); A.add('p1', 200, 160, c => magpie(c, -.8), 1.12, .55, .42); await rest(); A.add('t', 344, 200, pine, 1.0, .455, .585); this.c = this.cards(A, 32); this.c.u.uEd.value.set(3.0, 1.7, .4); this.F = this.cards({ q: A.q, tex: () => A.tex() }, 8, 10); this.F.u.uEd.value.set(3, 1.8, .5); await rest(1);
  }
  begin() { this.ph = this.a0; this.gp = 0; }
  beat(i) { const f = this.fx, { x, y, z } = this; this.sparks(16 + i * 6, x, y + 1.1, z, 3.8, 3.2, { C: [AMB, VOLT, AMB], life: .7 }); f.light(x, y + 1.4, z, 11, [6 + i, 3.4 + i * .5, 1.0], .3); f.p({ x, y: y + 1.1, z, k: 8, s0: .6, s1: 2.2 + i * .3, life: .2, c: [3.4, 2.4, .9], fi: 0, rot: R() }); }
  burst() { const f = this.fx, { x, y, z } = this, P = this.at(0, 2.5, .3); f.p({ x: P[0], y: P[1], z: P[2], k: 0, s0: 1.6, s1: 4.2, life: .28, c: [2.0, 1.1, .3], fi: 0 }); f.light(x, y + 2.2, z, 24, [7, 4.4, 1.7], .7); this.sparks(80, P[0], P[1] - .4, P[2], 7, 4.2, { C: [AMB, VOLT, AMB, RED], life: 1.1 }); this.leaves(40, x, y + 1.6, z, 6.4, 4.4, LEAF, { add: 0, life: 1.6 }); for (let i = 0; i < 22 * f.k; i++) { const a = R() * TAU; f.p({ x, y: y + .12, z, vx: Math.cos(a) * 6.5, vy: .3 + R() * .8, vz: Math.sin(a) * 6.5, k: 2, add: 0, s0: .25, s1: 1.2, life: .8 + R() * .3, c: [.50, .44, .40], a: .30, dr: 2.4, vr: 1.5 }); } }
  play(t, dt) {
    const f = this.fx, { x, y, z, a0 } = this, q = t - FIN.pop, end = 1 - ss(2.95, 3.5, t), S = f.S2 ||= []; this.rings([0, .32, .70, 1.14, 1.85, 1.97, 2.10], .5, 3.6, [AMB, VOLT]);
    // 할퀸 자국
    FIN.beats.forEach((b, i) => { const v = t - b; if (v > 0 && v < .46) this.F.put('k', ...this.at([.05, -.1, .1, 0][i], 1.15 + .1 * (i % 2), .75), 2.3 + i * .28, { f: i % 2, r: [.1, -.15, .55, -.1][i], add: 1, g: .9, w: cl(v / .11), a: 1 - ss(.16, .46, v), c: i % 2 ? [.9, .95, 1.25] : [1.2, .95, .6] }); });
    // 소나무 가지와 까치
    const pi = back((t - .16) / .42) * (1 - ss(3.05, 3.4, t)); if (t > .16 && pi > .02) this.c.put('t', ...this.at(2.35, 2.35 + .03 * Math.sin(t * 5), -.5), 2.2 * pi, { r: .03 * Math.sin(t * 6) + (q > 0 ? .10 * Math.sin(q * 34) * Math.exp(-q * 4) : 0), a: 1, d: ss(2.7, 3.3, t), o: 6 });
    { const v = Math.max(0, t - 1.80), fly = v > 0, n = v * 2.5, P = fly ? this.at(1.5 - Math.sin(n) * 2.9, 3.25 + v * 1.25, -Math.cos(n) * 1.2 + 1.0) : this.at(1.62, 3.12 + .02 * Math.sin(t * 5), -.35), k = back((t - .40) / .3); if (t > .4) this.c.put(fly ? 'p' + (Math.floor(t * 11) & 1) : 'p' + (t % .5 < .1 ? 1 : 0), ...P, .92 * k, { f: !fly || Math.cos(n) > 0, r: fly ? -.2 : 0, a: end }); }
    // 맴도는 호랑이와 잔상
    const w = mix(3.0, 6.4, ss(.1, 1.1, t)); if (t < 1.2) this.ph -= dt * w; this.gp += dt * (1.9 + w * .22); const fr = d => 'r' + Math.floor(((this.gp - d) % 1 + 1) % 1 * 6); if (t > .04 && t < 1.26) { const on = back((t - .04) / .25), off = 1 - ss(1.14, 1.24, t); for (let i = 4; i >= 0; i--) { const d = i * .055; this.ride(this.c, fr(d * 2), this.ph + d * w, .84 * on, 2.15, 2.0 * on, { a: (i ? .40 - i * .08 : 1) * off, g: i ? .35 : .04, c: i ? [1.4, .8, .35] : [.86, .72, .76] }); } }
    // 뛰어올라 커다란 얼굴이 된다
    if (t > 1.10 && t < 1.80) { const v = (t - 1.10) / .62, j = out(v), n = this.ph, X = x + Math.cos(n) * 2.15 * (1 - j), Z = z + Math.sin(n) * 2.15 * (1 - j), P = this.at(.1 * j, mix(.7, 2.5, j) + .5 * Math.sin(Math.min(1, v) * 3.1416), .5 * j); for (let i = 3; i >= 0; i--) this.c.put('r0', mix(X, P[0], j) - this.rx * i * .28 * (1 - v), P[1] - i * .22 * (1 - v), mix(Z, P[2], j) - this.rz * i * .28 * (1 - v), mix(2.0, 3.2, j), { r: mix(.25, .62, j) * (1 - .4 * v), a: (i ? .34 - i * .07 : 1) * cl((t - 1.10) * 12), g: (i ? .35 : .06) + .8 * ss(1.55, 1.8, t), d: ss(1.58, 1.80, t), c: i ? [1.5, .8, .35] : [.88, .74, .78] }); }
    if (t > 1.56) { const v = t - 1.56, k = back(v / .28), m = q < 0 ? (t > 1.80 ? 1 : 0) : q < .05 ? 2 : q < 1.0 ? 3 : q < 1.12 ? 2 : q < 1.22 ? 1 : 0, sh = q > 0 ? Math.exp(-q * 1.6) * .07 : 0, s = 3.9 * k * (1 + (q > 0 ? .10 * Math.exp(-q * 5) : 0)), e = s / 283, P = this.at(Math.sin(t * 71) * sh, 2.55 + Math.cos(t * 83) * sh, .5); this.c.put('h' + m, ...P, s, { a: cl(v * 10), c: [.94, .60, .60], g: .02 + .26 * Math.exp(-Math.abs(q) * 11), d: 1 - ss(1.56, 1.74, t) + ss(2.95, 3.42, t), o: -6 }); const ey = ss(1.7, 1.86, t) * end; if (ey > 0) for (const o of [-1, 1]) { const E = this.at(o * 41 * e, 2.55 + 48 * e, .6); this.glow(...E, 26 * e * (1 + .2 * Math.sin(t * 40)), [1.5, 1.0, .12], .42 * ey); } }
    // 포효의 물결과 벼락
    if (q > 0) { for (let i = 0; i < 7; i++) { const v = (q - i * .10) / .55; if (v > 0 && v < 1) S.push([[...this.at(0, 2.1, .7), .5 + 4.4 * out(v)], [0, 0, 0, 0], [...(i % 2 ? VOLT : WAVE), (1 - v) * (i % 2 ? .20 : .24)], [4, 0, 1, 0]]); } }
    BOLT.forEach(([b, n, r], i) => { const v = t - b; if (v < 0) return; const X = x + Math.cos(a0 + n) * r, Z = z + Math.sin(a0 + n) * r; if (v < .20) { const k = 1 - v / .20; this.bolt([X + (i % 2 ? .8 : -.7), y + 8.5, Z], [X, y + .05, Z], i ? .10 : .15, i % 2 ? [3.4, 2.4, .9] : [2.4, 2.8, 4.2], k, i + Math.floor(v / .06) * 3.7); this.glow(X, y + .25, Z, .7 + .4 * k, VOLT, .7 * k); } if (!(this.bd & 1 << i)) { this.bd |= 1 << i; f.light(X, y + 1.5, Z, 14, [3.4, 3.8, 5.6], .22); this.sparks(12, X, y + .1, Z, 3, 4, { C: [VOLT, AMB], life: .6 }); f.mark(X, y + .01, Z, 0, 1, 0, .6 + (i ? 0 : .7), 1, [.55, .42, .22], .9, 2.8); } });
    f.steady('fin', x, y + 1.7, z, 10, [2.6 * end, 1.5 * end, .55 * end], 2);
    this.em += dt * f.k; while (this.em > .016) { this.em -= .016; const n = R() * TAU, r = 1 + R() * 1.6; f.p({ x: x + Math.cos(n) * r, y: y + .05, z: z + Math.sin(n) * r, vy: 1 + R() * 2, k: R() < .4 ? 1 : 0, st: 0, s0: .035, s1: .008, life: .7, c: R() < .6 ? AMB : VOLT }); }
  }
  start(x, y, z) { this.bd = 0; super.start(x, y, z); }
}
