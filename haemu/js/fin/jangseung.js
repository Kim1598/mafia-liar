// 장승 자갈 '장승의 호통': 하늘에서 장승 둘이 쿵, 쿵 내리꽂힌다. 고요한 가운데 눈에 불이 켜지고, 한마디 호통을 친 뒤 쓰러질 사람과 함께 땅속으로 곧게 꺼진다. 솟대의 새만 날아간다
import { jang, sotdae } from '../skin/figures2.js';
import { ink, shape, dot } from '../skin/brush.js';
import { Motion, Atlas, R, TAU, cl, ss, mix, out } from './kit.js';
const K = '#1b1310', H = 3.9, FIRE = [2.8, 1.1, .22], GOLD = [2.8, 1.8, .6], DUST = [.48, .38, .28];
const pole = c => { ink(c, [[0, 130], [-1, 20], [1, -84]], 8, K, { raw: 1 }); ink(c, [[0, 130], [-1, 20], [1, -84]], () => 5, '#9a6232', { raw: 1 }); ink(c, [[-34, -84], [0, -90], [30, -84]], 7, '#7a421c'); };
// 깎아 만든 새가 날갯짓한다
const bird = (c, w) => { shape(c, [[-50, 4], [-26, -10], [10, -12], [34, -6], [44, -28], [58, -32], [66, -22], [84, -16], [64, -12], [52, 4], [20, 14], [-20, 14]], '#c98a4a', 3.4, K); shape(c, [[-22, -2], [-34, -44 * w], [-14, -66 * w], [6, -34 * w], [20, -2]], '#e0a868', 3.4, K, q => { for (const o of [-22, -10, 2]) ink(q, [[o + 6, -2], [o - 4, -60 * w]], 3, '#8a5426'); }); dot(c, 57, -23, 2.8, K); };
const word = s => c => { c.font = '700 62px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; [...s].forEach((h, i) => { const y = (i - 2) * 62; c.lineWidth = 11; c.lineJoin = 'round'; c.strokeStyle = 'rgba(190,60,10,.55)'; c.strokeText(h, 0, y); c.fillStyle = '#fff4d0'; c.fillText(h, 0, y); }); };
export class Jangseung extends Motion {
  async make(rest) { const A = new Atlas(2048, 640, this.low); for (const n of [0, 1]) for (let i = 0; i < 3; i++) { A.add(`j${n}${i}`, 260, 620, c => jang(c, n, i / 2), 2.05, .5, .55); await rest(); } A.add('s', 170, 620, sotdae, 2.0, .38, .55); for (const n of [0, 1]) A.add('w' + n, 100, 350, word(n ? '지하여장군' : '천하대장군'), 1.05); this.c = this.cards(A, 10); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = .88; await rest(1); const B = new Atlas(600, 320, this.low); B.add('p', 90, 310, pole, 1.36, .5, .40); B.add('b0', 240, 200, c => bird(c, 1), 1.4, .44, .62); B.add('b1', 240, 200, c => bird(c, -.55), 1.4, .44, .42); this.b2 = this.cards(B, 6); this.b2.u.uEd.value.set(0, 0, 0); this.b2.u.uLi.value = .88; await rest(1); }
  dust(P, n, v, s = 1) { const f = this.fx; for (let k = 0; k < n * f.k; k++) { const a = R() * TAU; f.p({ x: P[0], y: this.y + .10, z: P[2], vx: Math.cos(a) * v * (.6 + R() * .4), vy: .3 + R() * .9, vz: Math.sin(a) * v * (.6 + R() * .4), k: 2, add: 0, s0: .22 * s, s1: 1.0 * s, life: .8 + R() * .3, c: DUST, a: .42, dr: 2.4, vr: 1.4 }); } }
  beat(i) { const f = this.fx, P = this.fix(i ? 1.35 : -1.35, 0, -.1); this.dust(P, 22, 4.2); this.sparks(12, P[0], this.y + .1, P[2], 3.4, 3.4, { C: [[.8, .6, .4]], add: 0, k: 6, s0: .05, s1: .04, st: 0, life: .7 }); f.mark(P[0], this.y + .01, P[2], 0, 1, 0, 1.0, 1, [.30, .20, .10], .8, 3); f.light(P[0], this.y + .8, P[2], 9, [3.0, 2.0, 1.0], .25); }
  // 호통: 땅을 훑고 퍼지는 먼지 고리와 앞가슴에서 떠오르는 글씨
  burst() { const f = this.fx; for (let k = 0; k < 34 * f.k; k++) { const a = k / (34 * f.k) * TAU; f.p({ x: this.x + Math.cos(a) * .8, y: this.y + .12, z: this.z + Math.sin(a) * .8, vx: Math.cos(a) * 9, vy: .2, vz: Math.sin(a) * 9, k: 2, add: 0, s0: .25, s1: 1.1, life: .75, c: DUST, a: .36, dr: 2.2 }); } f.light(this.x, this.y + 2.2, this.z, 18, [6, 3.0, .9], .5); }
  leave() { this.dust(this.fix(-1.35, 0, -.1), 8, 1.4); this.dust(this.fix(1.35, 0, -.1), 8, 1.4); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, S = f.S2 ||= [], HT = this.cue.hit, q = t - this.cue.top, dn = ss(2.6, 3.02, t), sink = dn * dn * (H + .5); void dt;
    for (const n of [0, 1]) { const b = HT[n], v = t - b + .13, side = n ? 1 : -1; if (v < 0) continue; const fall = Math.max(0, 1 - v / .13), m = q < -.04 ? 0 : q < .04 ? 1 : q < .72 ? 2 : q < .82 ? 1 : 0, Y = H * .45 + fall * fall * 11 + fall * 3 - sink; if (dn < 1) { const P = this.fix(side * 1.35, Y, -.1); this.c.put(`j${n}${m}`, ...P, H, { m: 1, x: 1 - .10 * fall, a: 1, g: .02 + .20 * Math.exp(-Math.abs(q) * 5) }); }
      // 눈에 켜지는 불
      const on = ss(1.12, 1.45, t) * (1 - ss(2.2, 2.6, t)); if (on > 0) for (const o of [-1, 1]) this.glow(...this.at(side * 1.35 + o * .305, H * .45 + H * .1888, .10), .34 + .18 * Math.exp(-Math.abs(q) * 4), FIRE, .75 * on);
      if (q > 0 && q < .95) this.c.put('w' + n, ...this.fix(side * (1.35 + .55 * out(q / .8)), 1.35 + 1.5 * out(q / .9), .5), 1.5 + 1.7 * out(q / .5), { m: 1, add: 1, g: .5, a: ss(0, .08, q) * (1 - ss(.5, .95, q)), c: [1.3, 1.0, .6], o: -9 }); }
    if (q > 0 && q < .9) for (let i = 0; i < 4; i++) { const v = (q - i * .10) / .5; if (v > 0 && v < 1) { S.push([[...this.at(0, 1.9, .5), .8 + 4.6 * out(v)], [0, 0, 0, 0], [...GOLD, (1 - v) * .16], [4, 0, 1, 0]]); f.ring(x, y + .03, z, .8 + 5 * out(v), FIRE, (1 - v) * .6, .04); } }
    // 솟대 둘. 새는 장승이 꺼질 때 날아오른다
    [[-2.7, -1.1], [2.55, -1.3]].forEach(([r, d], i) => { const k = out((t - .95 - i * .12) / .35), up = Math.max(0, t - 2.56 - i * .10); if (k <= 0) return; const P = this.fix(r, 1.55 * k - 1.7 * (1 - k) - sink * .85, d); if (dn < 1) this.b2.put('p', P[0], P[1], P[2], 3.3, { m: 1 }); const h = 2.98 * k - 1.7 * (1 - k), Q = this.fix(r + (i ? 1 : -1) * (up * up * 5.2 + up * .8), h + up * 2.6 + up * up * 2.2, d); this.b2.put(up ? 'b' + (Math.floor(up * 13) & 1) : 'b1', ...Q, .82, { m: 1, f: !i, a: 1 - ss(.55, .82, up), r: up ? (i ? .3 : -.3) : 0 }); });
    if (t > 3.0 && !this.shut) { this.shut = 1; this.dust([x, y, z], 26, 3.6, 1.1); for (const s of [-1, 1]) this.dust(this.fix(s * 1.35, 0, -.1), 8, 2); f.mark(x, y + .01, z, 0, 1, 0, 1.6, 1, [.26, .18, .10], .7, 1.6); }
    const e = 1 - ss(2.7, 3.1, t); f.steady('fin', x, y + 2, z, 10, [2.2 * e, 1.4 * e, .7 * e], 2);
  }
  begin() { this.shut = 0; }
}
void cl;
