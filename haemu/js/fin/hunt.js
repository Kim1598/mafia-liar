// 고구려 수렵도 등대 '뒤돌아 쏘기': 말발굽 소리가 점점 빨라지며 무사가 사슴을 쫓아 돌고, 지나간 자리마다 벽화가 그려진다. 숨을 멈춘 순간 뒤돌아 해를 쏘아 맞히고는, 저무는 해를 등지고 멀리 달려간다
import { archer, deer, murTiger, mountains, crow, MUR } from '../skin/mural.js';
import { canvas, rnd, dot, ink, at } from '../skin/brush.js';
import { cloud } from '../skin/figures.js';
import { texOf } from '../skin/kit.js';
import { Motion, Atlas, Band, R, TAU, cl, ss, mix, out } from './kit.js';
const OCH = [2.6, 1.35, .35], RED = [2.3, .42, .16], EARTH = [.62, .46, .30], SR = .72, SH = 4.55;
export class Hunt extends Motion {
  async make(rest) {
    const lo = this.low, A = new Atlas(2048, 1024, lo), BR = { col: MUR.brown, far: '#4c2415', coat: MUR.ochre, dots: MUR.ink }; for (let i = 0; i < 6; i++) { A.add('a' + i, 234, 188, c => archer(c, i / 6), 1.05, .53, .665); await rest(); } for (let i = 0; i < 6; i++) { A.add('b' + i, 234, 188, c => archer(c, i / 6, BR), 1.05, .53, .665); await rest(); } for (let i = 0; i < 6; i++) { A.add('d' + i, 152, 176, c => deer(c, i / 6), 1.03, .44, .60); await rest(); } for (let i = 0; i < 6; i++) { A.add('t' + i, 226, 124, c => murTiger(c, i / 6), 1.05, .57, .47); await rest(); } const doe = i => A.add('e' + i, 152, 150, c => deer(c, i / 6, { horn: 0, col: '#d8b27a', far: '#a87f49' }), 1.03, .44, .53); for (let i = 0; i < 4; i++) { doe(i); await rest(); } A.add('s', 330, 330, c => crow(c), 1.58); await rest();
    [.1, .55, 1, 0].forEach((d, i) => A.add('h' + i, 400, 330, c => archer(c, i > 2 ? .10 : .93, { draw: d, arrow: i < 3, back: 1, aim: .62 }), 1.74, .52, .69)); await rest(); doe(4); doe(5); const r = rnd(5); for (let i = 0; i < 4; i++) A.add('f' + i, 56, 56, c => { c.beginPath(); for (let k = 0; k < 7; k++) c.lineTo(Math.cos(k * .9) * (13 + r() * 11), Math.sin(k * .9) * (13 + r() * 11)); c.fillStyle = ['#d9c29a', '#a8321f', '#c98a2e', '#efe0bd'][i]; c.fill(); }); this.c = this.cards(A, 24); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = 1.1; await rest(1);
    // 둘러선 벽: 회벽, 붉은 띠, 물결 산, 구름. 위쪽은 헐었다
    const k = lo ? .5 : 1, v = canvas(2048 * k, 512 * k), c = v.getContext('2d'), n = rnd(9); c.scale(k, k); c.fillStyle = '#dcc69e'; c.fillRect(0, 0, 2048, 512); for (let i = 0; i < 260; i++) { c.globalAlpha = .05 + n() * .09; dot(c, n() * 2048, n() * 512, 20 + n() * 70, n() < .5 ? '#a88a5c' : '#f4e6c4', 14 + n() * 40); } c.globalAlpha = 1; await rest(); for (const [X, Y, s] of [[200, 170, 1.1], [620, 110, .8], [980, 190, 1.0], [1400, 120, 1.15], [1810, 180, .85]]) at(c, X, Y, s, 0, q => cloud(q, { fill: 'rgba(168,50,31,.72)', line: MUR.ink, w: 4 })); await rest(); mountains(c, 2048, 235, { n: 9, seed: 4, y0: 512 }); await rest(); for (const [y, h] of [[62, 15], [84, 5]]) { c.fillStyle = MUR.red; c.fillRect(0, y, 2048, h); } for (let i = 0; i < 64; i++) dot(c, (i + .5) * 32, 70, 4.5, '#f0d9a6'); await rest();
    c.strokeStyle = 'rgba(70,44,26,.55)'; for (let i = 0; i < 26; i++) { let X = n() * 2048, Y = n() * 512; c.lineWidth = 1 + n() * 2; c.beginPath(); c.moveTo(X, Y); for (let j = 0; j < 7; j++) c.lineTo(X += (n() - .5) * 90, Y += (n() - .35) * 60); c.stroke(); } c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 120; i++) { const X = n() * 2048, h = 10 + n() * n() * 105; for (const o of [-2048, 0, 2048]) dot(c, X + o, 0, 18 + n() * 42, '#000', h); } this.w = new Band(this, this.wt = texOf(v, 1), { near: 0, rep: 2, order: 2 }); this.tx.push(this.wt); this.w.u.uEd.value.set(2.6, 1.1, .3); void ink;
  }
  begin() { this.gp = 0; }
  // 도는 각도: 1.12초에 왼쪽 앞에 닿는다. 갈수록 빨라진다
  way(t) { return 2.15 - 4.6 * Math.max(0, 1.12 - t) - 1.2 * Math.max(0, 1.12 - t) ** 2 * -1; }
  spot(a, r) { return this.fix(Math.cos(a) * r, 0, Math.sin(a) * r); }
  dust(P, n, s = 1) { const f = this.fx; for (let k = 0; k < n * f.k; k++) f.p({ x: P[0] + (R() - .5) * .3, y: this.y + .1, z: P[2] + (R() - .5) * .3, vx: (R() - .5) * 1.4, vy: .4 + R() * .8, vz: (R() - .5) * 1.4, k: 2, add: 0, s0: .15 * s, s1: .6 * s, life: .75, c: EARTH, a: .34, dr: 1.8 }); }
  beat(i) { if (i < 5) { const P = this.spot(this.way(this.t), 2.35); this.dust(P, 6); return; } const f = this.fx, A = this.at(-.42, 3.62, .5); f.p({ x: A[0], y: A[1], z: A[2], k: 8, s0: .2, s1: .9, life: .14, c: [3, 2.2, 1.2], fi: 0, rot: .3 }); }
  // 해를 맞힌다
  burst() { const f = this.fx, [x, y, z] = this.fix(SR, SH, -.9); f.p({ x, y, z, k: 8, s0: 1.2, s1: 5.0, life: .45, c: [3.4, 1.9, .6], fi: 0, rot: 0 }); f.light(x, y - 1.2, z, 22, [10, 5.4, 1.8], .9); this.sparks(90, x, y, z, 5.0, 3.0, { C: [OCH, OCH, RED], g: 4.2, life: 1.3, st: .14, s0: .032 }); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, q = t - this.cue.top, C = this.c, S = f.S2 ||= [], u = this.w.u, slow = 1 - .82 * ss(1.14, 1.24, t) * (1 - ss(1.62, 1.70, t));
    this.gp += dt * (t < 1.7 ? 3.2 * slow : 2.6);
    // 벽화: 말이 지나간 자리부터 그려지고, 떠난 뒤 땅속으로 가라앉는다
    const sink = ss(2.45, 3.25, t); u.uB.value.set(3.05, -.02 - 2.5 * sink, 2.35, Math.atan2(this.s0[3], this.s0[2]) + 1.2); u.uN.value.y = t < 1.05 ? cl(t / 1.0) : 1; const li = 1 + .5 * Math.exp(-Math.max(0, q) * 2.5) * (q > 0); u.uTi.value.set(.72 * li, .64 * li, .55 * li); u.uX.value = 0; this.w.m.visible = sink < 1;
    // 쫓기는 사슴 둘은 1초쯤 앞으로 내달려 사라진다
    if (t < 1.35) for (const [k, l, s] of [['d', .95, 1.5], ['e', 1.55, 1.3]]) { const a = this.way(t) + l + .9 * Math.max(0, t - .9), P = this.spot(a, 2.45), Q = this.spot(a + .02, 2.45), d = (Q[0] - P[0]) * this.rx + (Q[2] - P[2]) * this.rz; C.put(k + (Math.floor(this.gp * 6 + 2) % 6), P[0], y + .84 * s / 1.46, P[2], s, { m: 1, f: d < 0, x: Math.max(.45, Math.min(1, Math.abs(d) / .045)), a: cl(t * 8) * (1 - ss(1.05, 1.35, t)) }); }
    // 무사: 돌다가 뛰어올라 숨을 멈추고 겨눈다. 쏜 뒤에는 내려앉아 멀리 달려간다
    if (t < 1.14) { const a = this.way(t), P = this.spot(a, 2.35), Q = this.spot(a + .02, 2.35), d = (Q[0] - P[0]) * this.rx + (Q[2] - P[2]) * this.rz; C.put('a' + (Math.floor(this.gp * 6) % 6), P[0], y + 1.12, P[2], 2.05, { m: 1, f: d < 0, x: Math.max(.45, Math.min(1, Math.abs(d) / .043)), a: cl(t * 9), o: -1 }); f.blob(P[0], y + .03, P[2], .45, .9); }
    else if (t < 2.32) { const e = out((t - 1.12) / .42), a = this.spot(this.way(1.12), 2.35), T = this.at(-.95, 2.75 + .10 * ss(1.2, 1.62, t), .5), P = [mix(a[0], T[0], e), mix(y + 1.12, T[1], e), mix(a[2], T[2], e)], dn = ss(2.02, 2.32, t), L = this.fix(-2.1, 1.05, -.3), dr = t < 1.22 ? 0 : t < 1.38 ? 1 : t < 1.65 ? 2 : 3; C.put('h' + dr, mix(P[0], L[0], dn), mix(P[1], L[1], dn * dn), mix(P[2], L[2], dn), mix(2.35, 2.6, e) * mix(1, .92, dn), { f: 1, r: mix(-.30, .15, e) * (1 - dn), g: .06, o: -9 }); }
    else if (t < 3.62) { const v = (t - 2.32) / 1.3, P = this.fix(mix(-2.1, 1.9, v), 0, -.3 - 5.2 * v), s = mix(2.35, 1.5, v); C.put('a' + (Math.floor(this.gp * 6) % 6), P[0], y + s * .52, P[2], s, { m: 1, f: 0, a: 1 - ss(.66, 1, v), x: .92 }); if (R() < dt * 26 * f.k) this.dust(P, 1.5, .8); }
    // 숨을 멈춘 동안 화살촉에 맺히는 빛
    if (t > 1.24 && t < 1.65) { const v = ss(1.24, 1.62, t); this.glow(...this.at(-.36, 3.66, .55), .12 + .22 * v, [3, 2.2, 1.0], v); }
    const k = (t - 1.65) / .30; if (k > 0 && k < 1.25) { const A = this.at(-.42, 3.62, .5), B = this.fix(SR, SH, -.9), p = Math.min(1, k), d = [0, 1, 2].map(i => B[i] - A[i]), l = Math.hypot(...d); this.beam(...A, .07, d[0] / l, d[1] / l, d[2] / l, l * p, [4, 2.6, 1.1], k < 1 ? 1 : 1 - (k - 1) * 4); }
    // 삼족오의 해: 떠올라 있다가 화살을 맞고 빛을 쏟으며 천천히 저문다
    const up = out((t - .95) / .55), dn = ss(2.45, 3.5, t); if (t > .95 && dn < 1) { const P = this.fix(SR, mix(1.6, SH, up) - 3.9 * dn, -.9 - 1.2 * dn), a = cl((t - .95) * 5) * (1 - ss(.75, 1, dn)); C.put('s', ...P, 2.5, { a, c: [mix(1.05, 1.15, dn), mix(.92, .55, dn), mix(.80, .40, dn)], g: .06 + .8 * Math.exp(-Math.abs(q) * 7) * (q > 0), o: 8 }); this.glow(...P, 2.6, [1.6, .60, .12], .11 * a); if (q > 0 && q < 1.1) for (let i = 0; i < 16; i++) { const n = i / 16 * TAU, l = (i % 2 ? 1.3 : 2.4) * out(q / .4), w = 1 - ss(.35, 1.1, q); this.beam(P[0] + this.rx * Math.cos(n) * 1.3, P[1] + Math.sin(n) * 1.3, P[2] + this.rz * Math.cos(n) * 1.3, .13, this.rx * Math.cos(n), Math.sin(n), this.rz * Math.cos(n), l, i % 2 ? RED : OCH, .55 * w); } }
    const e = 1 - ss(2.9, 3.5, t); f.steady('fin', x, y + 1.8, z, 10, [2.3 * e, 1.35 * e, .55 * e], 2); void S; void murTiger;
  }
}
