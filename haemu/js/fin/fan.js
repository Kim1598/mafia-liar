// 부채춤 여울의 연출 '꽃부채 만개': 꽃부채가 박자마다 펼쳐져 물결치고, 봉오리로 모였다가 커다란 꽃 한 송이로 활짝 핀다
import * as T from '../../lib/three.module.min.js';
import { canvas } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { butterfly, petalFan } from './figs.js';
import { Motion, Atlas, Fans, Ribbons, FIN, R, TAU, cl, ss, mix, out, back } from './kit.js';
const PET = [[1.05, .30, .55], [1.1, .62, .78], [1.1, .95, 1.0]], PINK = [2.6, .75, 1.35], GOLD = [2.8, 1.7, .45], SILK = [[.62, .035, .07], [.95, .55, .05], [.05, .16, .62], [.90, .88, .82], [.04, .40, .22]];
// 꽃잎이 되는 세 겹: 개수, 크기, 눕는 각도, 무늬, 처음 서는 고리의 반지름과 높이, 펴지는 때
const LAY = [[10, 2.45, 1.32, 0, 1.75, .30, 0], [8, 1.95, .98, 2, 1.45, .95, .32], [6, 1.40, .58, 1, 1.05, 1.60, .70]], X = new T.Vector3(), UP = new T.Vector3(0, 1, 0), Q = new T.Quaternion(), M4 = new T.Matrix4();
export class Fan extends Motion {
  async make(rest) {
    const k = this.low ? .5 : 1, v = canvas(768 * k, 1152 * k), c = v.getContext('2d'), w = canvas(768 * k, 384 * k), d = w.getContext('2d'); d.scale(k, k); for (let i = 0; i < 3; i++) { d.clearRect(0, 0, 768, 384); petalFan(d, 768, 384, i); c.drawImage(w, 0, (2 - i) * 384 * k); await rest(); } this.ft = texOf(v); this.tx.push(this.ft); await rest(1);
    this.f = new Fans(this, this.ft, 30); this.rb = new Ribbons(this, SILK); const A = new Atlas(656, 128, this.low); A.add('b0', 164, 126, q => butterfly(q, 1), 1.08, .5, .52); A.add('b1', 164, 126, q => butterfly(q, .42), 1.08, .5, .52); A.add('d0', 164, 126, q => butterfly(q, 1, { a: '#7fc8ff', b: '#eaf6ff', l: '#1c3f86' }), 1.08, .5, .52); A.add('d1', 164, 126, q => butterfly(q, .42, { a: '#7fc8ff', b: '#eaf6ff', l: '#1c3f86' }), 1.08, .5, .52); this.c = this.cards(A, 16); this.c.u.uEd.value.set(2.6, 1.2, 1.8);
  }
  beat(i) { const { x, y, z } = this; this.leaves(14 + i * 6, x, y + .5 + i * .3, z, 3.0 + i * .3, 2.8 + i * .4, PET, { add: 0, life: 1.4 }); this.sparks(10, x, y + .6, z, 3, 2.6, { C: [PINK, GOLD], life: .7 }); this.fx.light(x, y + 1.3, z, 10, [4.6, 2.0, 3.0], .4); }
  burst() { const { x, y, z, fx: f } = this, Y = y + 1.5; f.p({ x, y: Y, z, k: 0, s0: 1.2, s1: 3.6, life: .32, c: [2.8, 1.4, 1.7], fi: 0 }); f.p({ x, y: Y, z, k: 8, s0: 1, s1: 5, life: .4, c: [3.4, 2.0, 1.6], fi: 0, rot: 0 }); f.light(x, Y + .6, z, 22, [6, 3.2, 3.8], .7); this.leaves(110, x, Y, z, 6.0, 5.4, PET, { add: 0, life: 2.2, g: 1.0 }); this.sparks(56, x, Y, z, 5.4, 5, { C: [GOLD, PINK], life: 1.2 }); }
  play(t, dt) {
    const f = this.fx, { x, y, z, a0 } = this, q = t - FIN.pop, end = 1 - ss(2.9, 3.5, t); this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.2, [PINK, GOLD]);
    f.M.put([x, y + .012, z, 2.4], [0, 1, 0, 0], [1.15, .32, .58, .9 * end], [6, t * .35, .1, FIN.beats.reduce((s, b) => s + .25 * (1 - Math.exp(-Math.max(0, t - b) * 10)), 0)]);
    // 부채: 고리로 서서 물결치다가, 모였다가, 핀다
    const ga = ss(1.12, 1.62, t), bl = back(q / .42), sp = a0 + t * .9 + .8 * ss(1.1, 1.8, t), di = ss(2.62, 3.35, t), CY = .55 + 1.75 * out(q / .55) + .12 * Math.max(0, q), tl = 1.02 * ss(-.05, .42, q);
    // 핀 꽃은 보는 사람 쪽으로 고개를 숙인다
    X.set(this.rx, 0, this.rz); Q.setFromAxisAngle(X, tl); this.f.u.uM3.value.setFromMatrix4(M4.makeRotationFromQuaternion(Q)); this.f.u.uC.value.set(x, y + CY, z);
    LAY.forEach(([n, s, ti, k, r, h, at], j) => { for (let i = 0; i < n; i++) { const v = t - at - i * .016; if (v <= 0) continue; const a = (j % 2 ? -1 : 1) * (sp - a0) * (1 - ga * .6) + a0 + (i + j * .5) / n * TAU, wv = Math.sin(t * 7.5 - i / n * TAU * 2 + j * 1.6), op = back(v / .22), bud = q < 0, o = bud ? mix(op * (.80 + .20 * wv), .16, ga) : mix(.16, 1, cl(bl)), T = bud ? mix(.30 + .42 * wv, -.05 + j * .02, ga) : mix(-.05, ti, bl) + .05 * Math.sin(t * 5 + i), rr = mix(r, .10, ga), Y = bud ? mix(h + .10 * wv, .55, ga) : CY, S = (bud ? mix(s * .52, s * .78, ga) : mix(s * .78, s, cl(bl))) * cl(v * 9); this.f.put(x + Math.cos(a) * rr, y + Y, z + Math.sin(a) * rr, S, a, T, Math.max(.02, o), k, { d: di, l: 1 + .35 * Math.exp(-Math.max(0, q) * 4) * (q > 0), g: .12 + .35 * Math.exp(-Math.max(0, v) * 7) }); } }); this.f.flush();
    // 꽃술
    if (q > 0) { const o = out(q / .4) * (1 - di), Y = y + CY, S = f.S2 ||= []; for (let i = 0; i < 26; i++) { const n = i * 2.4 + t, r = .10 + .42 * Math.sqrt(i / 26), D = X.set(Math.cos(n) * r, .62, Math.sin(n) * r).applyQuaternion(Q), l = D.length(); S.push([[x, Y, z, .022], [D.x / l, D.y / l, D.z / l, l * o], [1.8, .95, .15, .8 * o], [10, 0, 1, 0]], [[x + D.x * o * 1.02, Y + D.y * o * 1.02, z + D.z * o * 1.02, .075], [0, 0, 0, 0], [2.6, 1.6, .35, o], [0, 0, 1, 0]]); } this.glow(x + this.vx * .5, Y + .3, z + this.vz * .5, 1.1, [.7, .38, .14], .4 * o); }
    // 오색 비단
    const u = this.rb.u; u.uD.value = (t - .30) * 6.2 + (q > 0 ? q * 7.5 : 0); u.uA.value = a0 + t * 1.4; u.uL.value = 7.5; u.uW.value = .15; u.uX.value = ss(2.7, 3.4, t); u.uR.value.set(mix(1.55, 1.15, ss(1.1, 1.7, t)) + (q > 0 ? 1.7 * out(q / .5) : 0), .16, 1.05, .30); if (t > .3 && u.uX.value < 1) this.rb.show(); else this.rb.I.m.visible = false;
    if (q > .05) for (let i = 0; i < 7; i++) { const n = a0 + i * .898 + q * (i % 2 ? 1.7 : -1.5), r = 1.0 + 1.3 * out(q) + (i % 3) * .3, k = out((q - .05 * i) / .35); if (k > 0) this.c.put((i % 3 ? 'b' : 'd') + (Math.floor(t * 9 + i * .5) & 1), x + Math.cos(n) * r, y + 1.9 + (i * .53) % 1.7 + q * .9 + .12 * Math.sin(t * 8 + i), z + Math.sin(n) * r, .52 * k, { r: .5 * Math.sin(t * 3 + i), a: end, g: .15 }); }
    f.steady('fin', x, y + 1.8, z, 10, [1.5 * end, .85 * end, 1.05 * end], 2);
    this.em += dt * f.k; while (this.em > .014) { this.em -= .014; const n = R() * TAU, r = .5 + R() * 2.2; if (t < 3) f.p({ x: x + Math.cos(n) * r, y: y + (q > 0 ? 2.4 + R() * 2.4 : R() * .4), z: z + Math.sin(n) * r, vx: -Math.sin(n) * 1.1, vy: q > 0 ? -.5 : 1.2 + R(), vz: Math.cos(n) * 1.1, g: q > 0 ? .5 : 0, k: 6, add: 0, s0: .045 + R() * .03, s1: .035, life: 1.2, c: PET[R() * 3 | 0], vr: 6 }); }
  }
}
