// 도깨비 자갈 '금 나와라 뚝딱': 도깨비가 방망이로 두 번씩 뚝딱 치면 쓰러질 사람이 금빛으로 물들고, 마지막 뚝딱에 금화 분수가 된다. 껄껄 웃고 감투를 쓰더니 발끝부터 사라진다
import { goblin } from '../skin/figures.js';
import { ink, shape, dot, at } from '../skin/brush.js';
import { flame } from './figs.js';
import { Motion, Atlas, R, TAU, cl, ss, mix, out } from './kit.js';
const K = '#0a1c4a', SK = '#46a6f2', SKD = '#1c5fd8', CLO = '#f4ecd8', VEST = '#3a2a4a', COIN = [1.25, .66, .10], SILV = [.70, .76, .86], RICH = [[2.8, 1.5, .25], [2.6, 1.1, .12], [2.8, 2.2, .9]];
// 온몸을 그린 도깨비. po: 0 방망이를 치켜듦, 1 내리침, 2 배를 잡고 웃음. hat: 감투. 발끝이 y 212
function dok(c, po, m, hat) {
  const limb = (P, w, k) => { ink(c, P, t => mix(w[0], w[1], t) + 9, K); ink(c, P, t => mix(w[0], w[1], t), k); }, fist = (x, y) => { dot(c, x, y, 25, K); dot(c, x, y, 20.5, SK); for (const o of [-10, 0, 10]) ink(c, [[x + o, y - 13], [x + o * 1.1, y + 3]], 3, SKD); };
  const club = (x, y, a) => at(c, x, y, 1, a, q => { shape(q, [[-10, 30], [10, 30], [15, -50], [35, -130], [27, -170], [0, -180], [-27, -170], [-35, -130], [-15, -50]], '#8a5630', 5, K, u => { ink(u, [[-14, 20], [-18, -90], [-20, -160]], 9, '#b98150'); }); for (const [u, v, r] of [[-20, -140, 9], [6, -150, 9], [22, -128, 8], [-6, -118, 9], [14, -98, 8], [-14, -88, 8], [2, -70, 7]]) { dot(q, u, v, r + 3, K); dot(q, u, v, r, '#d9a56c'); } ink(q, [[-13, -20], [13, -20]], 9, '#f2b632', { raw: 1 }); ink(q, [[-14, -36], [14, -36]], 6, '#c8331f', { raw: 1 }); });
  if (po === 0) club(118, -96, .55);
  for (const s of [-1, 1]) { limb([[s * 34, 118], [s * 46, 158], [s * 44, 192]], [58, 34], '#5b7fb8'); ink(c, [[s * 25, 186], [s * 62, 186]], 12, CLO, { raw: 1 }); shape(c, [[s * 20, 212], [s * 24, 194], [s * 46, 188], [s * 74, 198], [s * 82, 212]], SK, 4.5, K); for (const o of [58, 70]) ink(c, [[s * o, 204], [s * o, 212]], 3, K); }
  shape(c, [[-62, 20], [0, 4], [62, 20], [84, 74], [78, 128], [0, 146], [-78, 128], [-84, 74]], CLO, 5.5, K, q => { for (const s of [-1, 1]) shape(q, [[s * 24, 4], [s * 70, 10], [s * 96, 80], [s * 84, 124], [s * 44, 126], [s * 34, 70]], VEST, 4, K); ink(q, [[0, 20], [4, 70], [0, 128]], 4, '#c9b98e'); ink(q, [[-84, 122], [0, 138], [84, 122]], 13, '#c8331f'); });
  limb(po === 2 ? [[-62, 40], [-104, 74], [-48, 98]] : po === 1 ? [[-62, 40], [-104, 60], [-120, 104]] : [[-62, 40], [-108, 26], [-122, 70]], [42, 30], CLO); fist(...(po === 2 ? [-34, 98] : po === 1 ? [-122, 116] : [-124, 82]));
  if (po === 1) club(150, 96, 2.35); limb(po === 0 ? [[62, 40], [112, 20], [116, -50]] : po === 1 ? [[62, 40], [118, 40], [142, 78]] : [[62, 40], [104, 74], [48, 98]], [42, 30], CLO); fist(...(po === 0 ? [114, -74] : po === 1 ? [148, 90] : [34, 98]));
  at(c, 0, -74, 1.12, po === 0 ? -.07 : po === 1 ? .08 : -.05, q => goblin(q, { m })); if (hat) { shape(c, [[-104, -118], [-60, -138], [0, -146], [60, -138], [104, -118], [66, -108], [0, -114], [-66, -108]], '#1d1613', 5, K); shape(c, [[-62, -130], [-56, -196], [0, -206], [56, -196], [62, -130], [0, -138]], '#2a211c', 5, K); ink(c, [[-60, -142], [0, -150], [60, -142]], 8, '#7a5a34'); }
}
export class Goblin extends Motion {
  async make(rest) { const A = new Atlas(2048, 1030, this.low); for (let i = 0; i < 4; i++) { A.add('g' + i, 354, 348, c => goblin(c, { m: i / 3 }), 1.14, .5, .545); await rest(); } for (let i = 0; i < 4; i++) A.add('f' + i, 150, 226, c => flame(c, i / 6), 1.08, .5, .49); for (const [i, po, m, h] of [[0, 0, .25, 0], [1, 1, .6, 0], [2, 2, 1, 0], [3, 2, .35, 0], [4, 2, 0, 1]]) { A.add('b' + i, 408, 440, c => dok(c, po, m, h), .92, .47, .53); await rest(); } for (const i of [4, 5]) A.add('f' + i, 150, 226, c => flame(c, i / 6), 1.08, .5, .49); this.c = this.cards(A, 6); this.c.u.uEd.value.set(.35, 1.5, 3.4); this.c.u.uLi.value = .95; await rest(1); }
  coins(n, p, v, up) { const f = this.fx; for (let i = 0; i < n * Math.max(.6, f.k); i++) { const a = R() * TAU, q = v * (.25 + R() * .75); f.p({ x: p[0] + (R() - .5) * .3, y: p[1] + .1, z: p[2] + (R() - .5) * .3, vx: Math.cos(a) * q, vy: up * (.55 + R() * .45), vz: Math.sin(a) * q, g: 9.5, dr: .25, k: 9, add: 0, s0: .10 + R() * .035, s1: .11, life: 1.25 + R() * .6, c: i % 6 ? COIN : SILV, fl: 7 + R() * 15, vr: (R() - .5) * 5, fy: this.y + .07 }); } }
  // 뚝, 딱. 앞의 것은 작고 뒤의 것은 야무지다
  beat(i) { const f = this.fx, big = i > 3, P = this.fix(big ? .1 : .35, 0, .25); this.coins(big ? 10 : 3 + i, P, big ? 2.4 : 1.5, big ? 6 : 3.6); this.sparks(i % 2 ? 14 : 7, P[0], P[1] + .7, P[2], 3, 2.4, { C: RICH, life: .5 }); f.light(P[0], P[1] + .8, P[2], 8, [3.4 + i * .5, 2.1 + i * .3, .5], .22); for (let k = 0; k < 4 * f.k; k++) { const a = R() * TAU; f.p({ x: P[0], y: P[1] + .1, z: P[2], vx: Math.cos(a) * 1.7, vy: .3 + R() * .5, vz: Math.sin(a) * 1.7, k: 2, add: 0, s0: .15, s1: .55, life: .6, c: [.50, .44, .36], a: .3, dr: 2.6 }); } }
  burst() { const f = this.fx; f.light(this.x, this.y + 1.4, this.z, 18, [9, 5.6, 1.3], .8); f.mark(this.x, this.y + .01, this.z, 0, 1, 0, 1.2, 1, [1.3, .75, .12], .9, 2.4); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, H = this.cue.hit, e = 1 - ss(2.95, 3.45, t);
    // 금화 분수: 셌다가 스르르 잦아든다
    if (t > 1.63 && t < 2.55) { this.em += dt * f.k * mix(130, 14, ss(1.63, 2.5, t)); while (this.em > 1) { this.em--; const a = R() * TAU, q = .5 + R() * 1.7; f.p({ x, y: y + .2, z, vx: Math.cos(a) * q, vy: mix(9.4, 4.5, ss(1.7, 2.5, t)) * (.72 + R() * .28), vz: Math.sin(a) * q, g: 9.5, dr: .2, k: 9, add: 0, s0: .11 + R() * .04, s1: .12, life: 1.5 + R() * .3, c: R() < .85 ? COIN : SILV, fl: 8 + R() * 14, vr: (R() - .5) * 5, fy: y + .07 }); if (R() < .3) f.p({ x, y: y + .5, z, vx: Math.cos(a) * .8, vy: 6 + R() * 3, vz: Math.sin(a) * .8, g: 8, k: 1, st: .08, s0: .03, s1: .008, life: .7, c: RICH[R() * 3 | 0] }); } this.glow(x, y + .6, z, 1.5, [2.4, 1.3, .25], .34 * (1 - ss(1.9, 2.5, t))); }
    // 도깨비: 치고, 치켜들고, 웃고, 감투를 쓰고 사라진다
    const up = out(t / .16), h = 3.5, near = H.filter(b => t >= b).pop() ?? -9, nx = H.find(b => b > t) ?? 99, v = t - near; let id = v < .09 || (v < .34 && nx - t > .2) ? 'b1' : 'b0'; if (t > 1.98) id = t > 2.82 ? 'b4' : Math.floor((t - 1.98) / .14) % 2 ? 'b3' : 'b2'; const r = t > 1.98 ? 0 : id === 'b1' ? .10 : -.06, go = ss(2.98, 3.44, t), P = this.fix(mix(1.55, 1.30, ss(1.6, 2.1, t)), h * .47 * up - h * .5 * (1 - up) + (t > 2.82 && t < 2.94 ? .10 * Math.sin((t - 2.82) / .12 * Math.PI) : 0), -.25);
    if (go < 1) this.c.put(id, ...P, h, { m: 1, f: 1, r, v: go, a: cl(t * 12), o: 3 }); f.blob(P[0], y + .03, P[2], .55 * e, 1.0);
    f.steady('fin', x, y + 1.6, z, 10, t > 1.6 ? [2.6 * e, 1.6 * e, .6 * e] : [.9, 1.3, 2.2], 2);
  }
}
