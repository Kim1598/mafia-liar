// 은장도 칼 '칼집에 드는 소리': 소리보다 빠른 칼빛 셋. 아무 일도 없는 듯 고요하다가 매듭이 툭 풀리며 그제야 쓰러진다. 은장도가 칼집에 찰칵 들어가고 노리개 술이 가만히 내려앉는다
import { norigae, slash } from '../skin/figures2.js';
import { ink, shape, dot, at } from '../skin/brush.js';
import { Motion, Atlas, Hoops, R, TAU, cl, ss, mix, out } from './kit.js';
const L = '#33424a', SIL = ['#8d9aa8', '#dfe7ee', '#ffffff', '#aab7c4', '#7d8a98'], JADE = ['#7fb79c', '#cfeedd', '#f6fff9', '#a9dcc2', '#6aa58a'], CUT = [1.7, 2.7, 2.6], bar = (c, y0, y1, K) => { const g = c.createLinearGradient(0, y0, 0, y1); K.forEach((k, i) => g.addColorStop(i / (K.length - 1), k)); return g; };
// 은장도: 옥으로 만든 자루와 칼집에 은 장식. n 0 칼, 1 칼집. 칼집 입이 x 0
function jangdo(c, n) {
  const cuff = (x, w, h) => { shape(c, [[x - w, -h], [x + w, -h], [x + w, h], [x - w, h]], bar(c, -h, h, SIL), 3, L); for (let i = -1; i <= 1; i++) dot(c, x, i * h * .5, 3.4, ['#2f62b8', '#c8324a', '#2f8f63'][i + 1]); };
  if (n) { shape(c, [[0, -19], [-120, -17], [-150, -9], [-156, 0], [-150, 9], [-120, 17], [0, 19]], bar(c, -19, 19, JADE), 3.6, L, q => { for (let i = 0; i < 4; i++) at(q, -30 - i * 27, 0, .34, 0, u => { for (let e = 0; e < 5; e++) dot(u, Math.cos(e * 1.2566) * 16, Math.sin(e * 1.2566) * 16, 11, 'rgba(60,130,100,.55)'); dot(u, 0, 0, 7, '#f2c24a'); }); }); cuff(-8, 9, 21); cuff(-112, 7, 19); dot(c, -156, 0, 7, L); dot(c, -156, 0, 5, '#e6edf4'); c.lineWidth = 5; c.strokeStyle = '#aab7c4'; c.beginPath(); c.arc(-62, 27, 8, 0, TAU); c.stroke(); return; }
  shape(c, [[2, -11], [-96, -9], [-122, -2], [-130, 6], [-96, 10], [2, 11]], bar(c, -11, 11, ['#f8fcff', '#cfdbe6', '#ffffff', '#9fb0c0']), 2.4, L); ink(c, [[0, 2], [-60, 3], [-112, 4]], 2, 'rgba(110,130,150,.6)'); shape(c, [[2, -17], [96, -19], [120, -12], [126, 0], [120, 12], [96, 19], [2, 17]], bar(c, -19, 19, JADE), 3.6, L); cuff(8, 8, 20); cuff(92, 7, 21); dot(c, 124, 0, 8, L); dot(c, 124, 0, 5.6, '#f2c24a'); }
const knot = c => { const A = '#c8324a', D = '#7d1238', cord = P => { ink(c, P, () => 11, D); ink(c, P, () => 7, A); }; for (const s of [-1, 1]) { cord([[0, 0], [s * 40, -34], [s * 66, -6], [s * 34, 20], [0, 4]]); cord([[0, 4], [s * 26, 40], [s * 18, 82]]); } dot(c, 0, 2, 15, D); dot(c, 0, 2, 10.5, A); };
export class Jade extends Motion {
  async make(rest) { const A = new Atlas(1300, 780, this.low); for (let i = 0; i < 3; i++) { A.add('n' + i, 300, 480, c => norigae(c, i - 1), 1.80, .5, .5); await rest(); } A.add('q', 380, 300, knot, 2.0, .5, .42); A.add('k', 560, 200, c => jangdo(c, 0), 2.0, .5, .5); A.add('h', 640, 200, c => jangdo(c, 1), 2.0, .76, .42); this.c = this.cards(A, 8); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = .92; this.h = new Hoops(this, 8, 10); await rest(1); }
  begin() { this.cl = 0; }
  beat(i) { const f = this.fx, P = this.at(0, 1.2 + i * .12, .45), d = [[1, .5], [-1, .4], [.4, 1]][i]; f.light(...P, 9, [2.4, 3.0, 3.2], .12); for (let k = 0; k < 9 * f.k; k++) { const v = 3 + R() * 5; f.p({ x: P[0], y: P[1], z: P[2], vx: this.rx * d[0] * v + (R() - .5), vy: d[1] * v * .5 + (R() - .5), vz: this.rz * d[0] * v + (R() - .5), g: 3, dr: 2, k: 1, st: .06, s0: .018, s1: .004, life: .28, c: [2.6, 3.0, 3.2] }); } }
  // 툭: 매듭이 풀린다
  burst() { const f = this.fx, P = this.at(0, 1.25, .45); f.light(...P, 8, [2.6, 1.2, 1.4], .25); this.leaves(14, ...P, 1.5, 1.2, [[.95, .30, .42], [.98, .86, .86]], { add: 0, life: 1.1, g: 1.6 }); }
  play(t, dt) {
    const f = this.fx, S = f.S2 ||= [], { x, y, z } = this, H = this.cue.hit, q = t - this.cue.top, C = this.c, Y = Math.atan2(this.vx, this.vz); void dt; void S;
    // 칼빛 셋: 눈 깜짝할 새 긋고, 가는 줄만 남았다가 매듭과 함께 사라진다
    [[.62, -.50, 1.75, 1], [-.75, .35, 1.95, -1], [1.62, .10, 2.15, 1]].forEach(([r, tl, rad, s], i) => { const v = t - H[i]; if (v < 0) return; const g = cl(v / .09), a = 1 - ss(.10, .42, v), C0 = this.at(0, 1.25 - Math.cos(r) * rad * .86, .35 + Math.sin(r) * .1), hd = 1.5708 - r * .9 * s + (g - .5) * 1.9; if (a > 0) this.h.put(C0, rad, [Y + (s < 0 ? Math.PI : 0), tl * .3], hd, 1.9 * g, .15 * (1 - .5 * v), [1.5, 2.5, 2.3], a, 1); const n = ss(.06, .2, v) * (1 - ss(0, .10, q)); if (n > 0) this.h.put(C0, rad, [Y + (s < 0 ? Math.PI : 0), tl * .3], 1.5708 - r * .9 * s + .42, .84, .012 + .05 * Math.exp(-Math.abs(q) * 14), [1.3, 2.2, 2.0], .75 * n, 2); });
    // 가슴께의 매듭. 풀리면 두 가닥으로 흘러내린다
    const kn = ss(.42, .62, t), dr = Math.max(0, q); if (kn > 0 && dr < .5) C.put('q', ...this.at(0, 1.28 - dr * dr * 4.2, .5), .62 * kn, { a: 1 - ss(.22, .48, dr), r: dr * 2.6, x: 1 + dr * .8, g: .05 + .6 * Math.exp(-Math.abs(q) * 16), o: -4 });
    // 은장도가 칼집으로 들어간다. 1.8초에 찰칵
    const on = ss(1.18, 1.46, t), off = ss(2.12, 2.48, t), a = on * (1 - off), YY = 2.75 - .16 * (1 - on) - .30 * off * off, gap = 2.9 * (1 - ss(1.42, 1.80, t) ** 1.6), s0 = 1.24; if (a > 0) { C.put('h', ...this.at(-.75, YY, .60), s0, { a, r: 0, g: .04 + .4 * Math.exp(-Math.abs(t - 1.80) * 9), o: -9 }); C.put('k', ...this.at(-.05 + .80 * gap, YY, .58), s0, { a: a * ss(1.36, 1.5, t), g: .05 + .4 * Math.exp(-Math.abs(t - 1.80) * 9), o: -8 }); C.put('n1', ...this.at(-.02, YY - 1.30, .57), 2.35, { a, r: .10 * Math.exp(-Math.max(0, t - 1.8) * 4) * Math.sin(Math.max(0, t - 1.8) * 9), o: -7 }); }
    // 칼날을 따라 흐르는 빛 한 줄
    if (t > 1.44 && t < 1.98) { const v = (t - 1.44) / .36, l = 3.1 * (1 - cl(v)); if (l > .02) this.beam(...this.at(-.02, YY, .66), .045, this.rx, 0, this.rz, l, [2.2, 2.9, 3.0], .9); this.glow(...this.at(-.02, YY, .66), .22 + .9 * Math.exp(-Math.abs(t - 1.80) * 16), [2.4, 3.0, 3.0], .9 * (1 - ss(1.86, 1.98, t))); if (t > 1.80 && !this.cl) { this.cl = 1; const P = this.at(-.02, YY, .66); f.p({ x: P[0], y: P[1], z: P[2], k: 8, s0: .3, s1: 1.7, life: .26, c: [2.8, 3.4, 3.4], fi: 0, rot: 0 }); this.sparks(12, ...P, 1.8, 1.0, { C: [[2.6, 3.0, 3.2]], life: .35, s0: .016, g: 3 }); f.light(...P, 9, [2.2, 3.0, 3.0], .3); } }
    const e = Math.max(.5 * (1 - ss(.9, 1.1, t)), a); f.steady('fin', ...this.at(0, 1.8, 1.4), 8, [1.0 * e, 1.5 * e, 1.4 * e], 2); void x; void y; void z; void slash; void mix; void out;
  }
}
