// 천문도 등대 '별이 도는 밤': 밤하늘이 둥글게 열리고 북두칠성이 한 별씩 켜진다. 쓰러진 이는 떠올라 북극성이 되고, 온 하늘의 별이 그 둘레를 돌며 긴 자취를 그린다. 별이 하나씩 꺼지고 밤이 걷힌다
import { STAR, tower } from '../skin/figures2.js';
import { Motion, Atlas, Hoops, R, TAU, cl, ss, mix, out } from './kit.js';
const GOLD = [2.6, 2.1, 1.0], BLUE = [.9, 1.5, 3.0], CY = 2.95, K = .0142, night = c => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 142); for (const [k, q] of [[0, 'rgba(26,48,120,.97)'], [.62, 'rgba(12,24,72,.97)'], [.93, 'rgba(6,12,40,.96)'], [1, 'rgba(6,12,40,0)']]) g.addColorStop(k, q); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 142, 0, TAU); c.fill(); for (let i = 0; i < 210; i++) { const m = i % 3, a = i * 2.39996, r = 136 * Math.sqrt((i + .5) / 210), x = m ? r * Math.cos(a) : (i / 210 - .5) * 250, y = m ? r * Math.sin(a) : (i / 210 - .5) * -110 + 26 * Math.sin(i * 7.7); if (Math.hypot(x, y) > 134) continue; c.fillStyle = m ? 'rgba(255,248,220,.9)' : 'rgba(150,180,255,.07)'; c.beginPath(); c.arc(x, y, m ? .5 + (i % 5) * .28 : 17, 0, TAU); c.fill(); } }, wheel = c => { c.strokeStyle = '#ffe6a0'; for (const [r, l] of [[128, 5], [112, 2], [84, 2], [50, 2], [24, 2]]) { c.lineWidth = l; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; c.lineWidth = 1.4; c.beginPath(); c.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); c.lineTo(Math.cos(a) * 128, Math.sin(a) * 128); c.stroke(); } };
// 북두칠성은 북극성 위쪽에 놓인다. 둘레의 잔별: [거리, 각도, 크기]
const DIP = STAR[0].p.map(([a, b, m]) => { const X = a * K, Y = 1.62 - b * K; return [Math.hypot(X, Y), Math.atan2(Y, X), m]; }), DUST = Array.from({ length: 15 }, (_, i) => [.55 + (i * .618 % 1) * 2.0, i * 2.4, .5 + (i * .37 % 1) * .5]);
export class Star extends Motion {
  async make(rest) { const A = new Atlas(1700, 640, this.low); A.add('t', 400, 600, tower, 2.2); await rest(); A.add('n', 640, 620, night, 2.12); await rest(); A.add('w', 640, 600, wheel, 2.2); this.c = this.cards(A, 4); this.c.u.uEd.value.set(0, 0, 0); this.h = new Hoops(this, 26, 9); await rest(1); }
  pos(r, a) { return this.at(Math.cos(a) * r, CY + Math.sin(a) * r, -.9); }
  beat(i) { const [r, a] = DIP[i], P = this.pos(r, a); this.fx.p({ x: P[0], y: P[1], z: P[2], k: 8, s0: .15, s1: .95, life: .28, c: [3.0, 2.6, 1.6], fi: 0, rot: 0 }); this.fx.light(P[0], P[1], P[2], 7, [1.4, 1.5, 2.2], .25); }
  // 북극성이 된다
  burst() { const f = this.fx, P = this.at(0, CY, -.8); f.p({ x: P[0], y: P[1], z: P[2], k: 8, s0: .5, s1: 3.4, life: .6, c: [2.6, 3.0, 4.2], fi: 0, rot: 0 }); f.light(...P, 18, [4, 5, 8], .9); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, H = this.cue.hit, q = t - this.cue.top, C = this.c, Y = Math.atan2(this.vx, this.vz), P0 = this.at(0, CY, -.9); void dt;
    // 밤하늘은 둥글게 열렸다가 북극성 한 점으로 닫힌다
    const open = out(t / .5), shut = ss(3.10, 3.56, t), D = 6.3 * open * (1 - shut); if (D > .02) C.put('n', ...this.at(0, CY, -1.5), D, { a: .97 * cl(t * 6), r: -.2 - t * .05, c: [1.45, 1.45, 1.65], o: 12 }); if (D > .5) C.put('w', ...this.at(0, CY, -1.2), D * .80, { r: th(q) + .3, c: [.7, .85, 1.5], a: .13 * ss(1.5, 2.0, t) * (1 - shut), add: 1, o: 10 });
    // 첨성대
    const tw = out((t - .06) / .5) * (1 - ss(2.95, 3.40, t)); if (tw > .01) C.put('t', ...this.at(0, 2.2 * (tw * .5 - .5 * (1 - tw)), -1.0), 2.2, { m: 1, c: [.80, .86, 1.0], g: .03 + .25 * Math.exp(-Math.abs(q) * 5), o: 4 });
    // 별은 켜진 차례와 거꾸로 꺼진다. 돌기 시작하면 자취가 길어진다
    const rot = th(q), tr = 1.15 * ss(0, .7, q) * (1 - ss(2.9, 3.3, t)); DIP.forEach(([r, a, m], i) => { const v = t - H[i], o = cl(v * 9) * (1 - ss(2.76 + (6 - i) * .075, 2.88 + (6 - i) * .075, t)); if (v < 0 || o <= 0) return; const P = this.pos(r, a + rot), g = 1 + 1.4 * Math.exp(-v * 7); this.glow(...P, .17 * m * g, [2.4, 2.0, 1.1], o); this.glow(...P, .42 * m * g, [.35, .55, 1.5], .5 * o); this.glow(...P, .30 * m, [1.6, 1.5, 1.2], .8 * o, 8); if (tr > .01) this.h.put(P0, r, [Y, 0], a + rot, Math.min(tr, rot + .02), .045, [2.0, 1.8, 1.3], o, 2);
      if (i && v > 0) { const Q = this.pos(DIP[i - 1][0], DIP[i - 1][1] + rot), d = [P[0] - Q[0], P[1] - Q[1], P[2] - Q[2]], l = Math.hypot(...d) || 1; this.beam(...Q, .028, d[0] / l, d[1] / l, d[2] / l, l * out(v / .18), [1.4, 1.2, .7], .8 * o); } });
    DUST.forEach(([r, a, m], i) => { const o = ss(.2 + i * .07, .4 + i * .07, t) * (1 - ss(2.7 + i * .03, 2.9 + i * .03, t)); if (o <= 0) return; const A = a + rot; this.glow(...this.pos(r, A), .10 * m, i % 3 ? [1.4, 1.6, 2.4] : [2.2, 1.8, 1.0], o); if (tr > .01) this.h.put(P0, r, [Y, 0], A, Math.min(tr, rot + .02), .022, i % 3 ? [.9, 1.2, 2.2] : [1.8, 1.4, .7], .9 * o, 2); });
    // 북극성: 떠오른 몸이 모여 별이 된다
    { const g = ss(1.2, 1.75, t), o = 1 - ss(3.46, 3.62, t); if (g > 0 && o > 0) { const s = 1 + 1.6 * Math.exp(-Math.max(0, q) * 4) * (q > 0), P = this.at(0, CY, -.8); this.glow(...P, .30 * g * s, [4, 4.4, 5.4], o); this.glow(...P, 1.0 * g * s, [.45, .75, 1.9], .55 * o); this.glow(...P, .75 * g * s, [2.2, 2.4, 3.0], .9 * o, 8); } }
    // 별똥별 셋
    [[2.02, -1.9, 4.9, .82, -.5], [2.30, 1.0, 5.3, .70, -.62], [2.52, -.6, 5.2, .88, -.42]].forEach(([b, r, h, dx, dy]) => { const v = (t - b) / .34; if (v <= 0 || v >= 1) return; const P = this.at(r + dx * v * 2.6, h + dy * v * 2.6, -.85); this.beam(P[0] - this.rx * dx * 1.1, P[1] - dy * 1.1, P[2] - this.rz * dx * 1.1, .06, this.rx * dx, dy, this.rz * dx, 1.15, [1.8, 2.2, 3.2], Math.sin(v * 3.14)); this.glow(...P, .22, [2.8, 2.8, 2.6], Math.sin(v * 3.14)); });
    const e = open * (1 - shut); f.steady('fin', x, y + 2.2, z, 10, [.9 * e, 1.1 * e, 1.9 * e], 2); void R; void mix; void GOLD; void BLUE; void TAU;
  }
}
// 하늘이 돈 각도
const th = q => q > 0 ? 1.15 * q * q / (q + .35) : 0;
