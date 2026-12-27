// 새 스킨 열한 가지의 마지막 모션. 앞의 네 박자(FIN.beats)에 차례로 모이고, 꼭대기(FIN.pop)에서 활짝 터진다
import { mask, fireCan, pyre, lotus, jang, sotdae, bojagi, pouch, phoenix, phoenixFront, peak, sunDisk, STAR, tower, norigae, slash, snow, icicle, wisp, waves } from '../skin/figures2.js';
import { canvas } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { Motion, Atlas, Band, Ribbons, FIN, R, TAU, cl, ss, mix, out, back } from './kit.js';
const OBC = [[.85, .10, .08], [.95, .62, .08], [.10, .26, .70], [.92, .88, .78], [.10, .46, .28]], B4 = FIN.beats, up = (t, a, d) => back((t - a) / d);
class Show extends Motion {
  // 그림판 준비: L = [[이름, 칸 너비, 칸 높이, 그리는 법, 배율, ox, oy]...]
  async board(rest, w, h, L, n = 40, ed = [2.6, 1.8, .6], li = .62) { const A = new Atlas(w, h, this.low); for (const q of L) { A.add(...q); await rest(); } this.c = this.cards(A, n); this.c.u.uEd.value.set(...ed); this.c.u.uLi.value = li; await rest(1); }
  get q() { return this.t - FIN.pop; }
  get end() { return 1 - ss(2.95, 3.5, this.t); }
  shake(k = .07) { const q = this.q, e = q > 0 ? Math.exp(-q * 2.2) * k : 0; return [Math.sin(this.t * 71) * e, Math.cos(this.t * 83) * e]; }
  // 한가운데 커다랗게 나타나는 그림
  big(id, y, s, o = {}) { const t = this.t, a = o.t0 ?? 1.56, v = t - a; if (v < 0) return; const [x, z] = this.shake(), k = up(t, a, .30) * (1 + (this.q > 0 ? .10 * Math.exp(-this.q * 5) : 0)); this.c.put(id, ...this.at((o.r0 || 0) + x, y + z, o.f ?? .4), s * k, { a: cl(v * 10), c: o.c || [.92, .88, .86], g: (o.g || .03) + .26 * Math.exp(-Math.abs(this.q) * 11), d: 1 - ss(a, a + .18, t) + ss(2.95, 3.42, t), o: -6, r: o.r || 0, f: o.f1 }); }
  beat(i) { const f = this.fx, { x, y, z } = this, [a, b] = this.C; this.sparks(16 + i * 6, x, y + 1.1, z, 3.6, 3.2, { C: this.C, life: .8 }); f.light(x, y + 1.4, z, 11, a.map(v => v * (2 + i * .35)), .3); f.p({ x, y: y + 1.1, z, k: 8, s0: .6, s1: 2.0 + i * .3, life: .22, c: b, fi: 0, rot: R() }); this.hit && this.hit(i); }
  burst() { const f = this.fx, { x, y, z } = this, P = this.at(0, 2.3, .3), [a, b] = this.C; f.p({ x: P[0], y: P[1], z: P[2], k: 0, s0: 1.4, s1: 4.0, life: .30, c: a, fi: 0 }); f.light(x, y + 2.2, z, 24, a.map(v => v * 3), .7); this.sparks(70, P[0], P[1] - .3, P[2], 6.6, 4.2, { C: [a, b], life: 1.2 }); this.pops && this.pops(P); }
  motes(dt, C, o = {}) { const { x, y, z } = this, f = this.fx; this.em += dt * f.k; const s = o.s || .02; while (this.em > s) { this.em -= s; const n = R() * TAU, r = (o.r0 ?? .8) + R() * (o.r ?? 1.8); f.p({ x: x + Math.cos(n) * r, y: y + (o.y || .05), z: z + Math.sin(n) * r, vy: (o.v ?? 1) * (.6 + R() * .8), k: 0, st: 0, s0: .035, s1: .008, life: .9, c: C[R() * C.length | 0], ...(o.p || {}) }); } }
  key(c, k = 1) { const e = this.end * k; this.fx.steady('fin', this.x, this.y + 1.7, this.z, 10, c.map(v => v * e), 2); }
}
const N3 = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

// 하회탈 몽돌 '탈춤 한마당': 탈이 하나씩 끼어들어 어깨춤을 추다가, 커다란 양반탈이 턱을 덜컥이며 웃는다
export class Mask extends Show {
  C = [[2.8, 1.3, .35], [2.4, .45, .20]];
  async make(rest) { this.rb = new Ribbons(this, OBC); await rest(1); await this.board(rest, 1536, 964, [...[0, 1, 2].map(n => ['m' + n, 250, 270, c => mask(c, n, n === 2 ? .7 : .4), 1.06, .5, .47]), ...N3(4, i => ['b' + i, 380, 480, c => mask(c, 0, i / 3), 1.80, .5, .44])], 28, [2.6, 1.0, .3]); }
  pops(P) { this.leaves(60, P[0], P[1], P[2], 6, 4.4, OBC, { life: 1.9 }); }
  play(t, dt) { const q = this.q, on = 1 - ss(1.42, 1.62, t); this.rings([0, .32, .70, 1.14, 1.85, 1.97], .5, 3.4, this.C); { const u = this.rb.u; u.uD.value = -.4 + t * 5.4; u.uA.value = t * 1.7; u.uL.value = 6.5; u.uW.value = .15; u.uX.value = ss(2.7, 3.4, t); this.rb.show(); }
    B4.forEach((b, i) => { const v = t - b; if (v < 0 || on <= 0) return; const a = this.a0 + i * TAU / 4 + t * 1.5, j = ss(1.40, 1.60, t), h = 1.55 + .22 * Math.abs(Math.sin(t * 8.4 + i * 1.6)) + j * .8, r = 1.85 * (1 - j); this.c.put('m' + [0, 1, 2, 1][i], this.x + Math.cos(a) * r, this.y + h, this.z + Math.sin(a) * r, 1.15 * up(t, b, .28), { r: .30 * Math.sin(t * 8.4 + i * 1.6), a: on, f: i % 2, g: .03 + .5 * Math.exp(-v * 9) }); });
    const m = q < 0 ? 0 : Math.round(3 * Math.max(0, Math.sin((q % .19) / .19 * Math.PI)) * (q < 1.05 ? 1 : 0)); this.big('b' + m, 2.45 + (q > 0 ? .05 * Math.sin(q * 33) * Math.exp(-q) : 0), 3.7, { r: q > 0 ? .10 * Math.sin(q * 8) : 0 }); this.key([2.4, 1.3, .6]); this.motes(dt, this.C); }
}
// 쥐불놀이 벼락 '달집 태우기': 불깡통이 큰 동그라미를 그리고, 달집에 옮겨붙어 타오른다
export class Fire extends Show {
  C = [[3.2, 1.25, .22], [3.0, 2.0, .7]];
  async make(rest) { await this.board(rest, 1536, 944, [...N3(3, i => ['c' + i, 170, 250, c => fireCan(c, i / 3), 1.12, .5, .60]), ...N3(4, i => ['p' + i, 380, 470, c => pyre(c, i / 4), 1.92, .5, .54]), ['o', 260, 260, c => sunDisk(c, 1), 1.12]], 24, [3.2, 1.2, .3]); }
  pops(P) { this.sparks(70, P[0], P[1] - 1, P[2], 3.4, 7, { C: this.C, life: 1.7, g: 1.5, s0: .05 }); }
  play(t, dt) { const { x, y, z } = this, q = this.q, f = this.fx; this.rings([0, .32, .70, 1.14, 1.85, 1.97, 2.10], .5, 3.6, this.C);
    this.c.put('o', ...this.at(0, 1.6 + 2.3 * out((t - .1) / 1.8), -1.6), 2.5 * up(t, .1, .5), { a: .9 * cl((t - .1) * 4), c: [.80, .78, .66], g: .10, d: ss(2.95, 3.45, t), o: 9 });
    B4.forEach((b, i) => { const v = t - b, off = 1 - ss(1.55, 1.85, t); if (v < 0 || off <= 0) return; const s = i % 2 ? -1 : 1, rr = (.80 + .22 * i) * up(t, b, .3) * (1 - .6 * ss(1.5, 1.85, t)), w = 9 + i * .8, a = s * v * w + i, cx = [-.95, .95, -.55, .55][i], cy = 1.75 + .12 * i, P = k => this.at(cx * off + Math.cos(k) * rr, cy + Math.sin(k) * rr, .25 + i * .12), n = this.low ? 14 : 22, L = Math.min(5.0, v * w); for (let k = 0; k < n; k++) { const d = k / n, e = P(a - s * d * L); this.glow(...e, .26 * (1 - d * .55), d < .25 ? [3.4, 2.1, .7] : [2.8, .85, .12], (1 - d) * .55 * off); } this.c.put('c' + (Math.floor(t * 14) % 3), ...P(a), .55, { r: a + Math.PI / 2, a: off, g: .15 }); });
    if (t > 1.50) this.big('p' + (Math.floor(t * 11) & 3), 1.72 + .25 * ss(1.8, 2.2, t), 3.5 + .5 * ss(1.8, 2.3, t), { t0: 1.50, f: 0, g: .10, c: [1.05, .95, .85] });
    if (q > -.2) { this.em += dt * f.k * 2; while (this.em > .02) { this.em -= .02; const k = R() * TAU, r = R() * .9; f.p({ x: x + Math.cos(k) * r, y: y + .6 + R() * 1.6, z: z + Math.sin(k) * r, vx: (R() - .5) * .8, vy: 2.4 + R() * 2.4, vz: (R() - .5) * .8, k: R() < .35 ? 5 : 0, s0: R() < .3 ? .30 : .045, s1: .01, life: .9 + R() * .5, c: this.C[R() * 2 | 0], a: this.end }); } } this.key([3.4, 1.5, .45], q > 0 ? 1.3 : .8); }
}
// 단청 파랑 '연꽃 만다라': 박자마다 바닥에 연꽃이 겹겹이 피고, 큰 만다라가 떠올라 돌아간다
export class Dancheong extends Show {
  C = [[.5, 2.6, 1.5], [2.8, 1.5, .35]];
  async make(rest) { await this.board(rest, 1280, 520, [['a', 500, 500, c => lotus(c, 8, 0), 2.08], ['b', 500, 500, c => lotus(c, 10, 1), 2.08], ['s', 250, 250, c => lotus(c, 6, 0), 1.03]], 40, [2.4, 1.9, .7]); }
  pops(P) { this.leaves(54, P[0], P[1], P[2], 5.6, 4, [[.85, .18, .10], [.10, .50, .34], [.95, .66, .16], [.14, .30, .74]], { life: 1.9 }); }
  play(t, dt) { const { x, y, z } = this, q = this.q, [sx, sy] = this.shake(); this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.8, this.C); const dis = ss(2.85, 3.4, t);
    B4.forEach((b, i) => { const v = t - b; if (v < 0) return; const w = (i % 2 ? -1 : 1) * (.5 + .7 * Math.exp(-v * 3)), S = [5.2, 3.9, 2.7, 1.6][3 - i]; this.c.put(i % 2 ? 'b' : 'a', x, y + .05 + (3 - i) * .05, z, S * up(t, b, .36), { m: 3, b: Math.PI / 2, r: v * w + i, a: 1, d: dis, g: .04 + .6 * Math.exp(-v * 7), c: [.86, .84, .82], o: 9 }); });
    const n = 8, on = ss(.2, .6, t) * (1 - ss(1.45, 1.8, t)), a0 = this.a0 + t * 2.0; if (on > .01) for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; this.c.put('s', x + Math.cos(a) * 1.75, y + .7 + (t * .55) + .16 * Math.sin(t * 5 + i), z + Math.sin(a) * 1.75, .52 * on, { r: t * 3 + i, a: on, g: .08 }); }
    this.big('b', 2.35, 3.9, { r: -t * .9, f: .15 }); if (t > 1.70) { const v = t - 1.70; this.c.put('a', ...this.at(sx, 2.35 + sy, .5), 2.5 * up(t, 1.70, .3), { r: t * 1.5, a: cl(v * 10), d: ss(2.95, 3.42, t), g: .04 + .3 * Math.exp(-Math.abs(q) * 9), c: [.92, .90, .88], o: -8 }); } if (q > 0) for (let i = 0; i < 6; i++) { const k = i * TAU / 6 + t * .9, r = 2.35 * out(q / .5); this.c.put('s', ...this.at(Math.cos(k) * r, 2.35 + Math.sin(k) * r, .3), .85 * up(t, FIN.pop + i * .03, .3), { r: -t * 2, d: ss(2.8, 3.3, t), c: [.92, .9, .88] }); }
    this.key([1.2, 2.2, 1.5]); this.motes(dt, this.C); }
}
// 장승 자갈 '장승의 호령': 솟대가 둘러서고 두 장승이 땅을 뚫고 솟아 호령한다
export class Jangseung extends Show {
  C = [[2.8, 1.7, .5], [2.6, .6, .2]];
  async make(rest) { await this.board(rest, 1792, 640, [...[0, 1].flatMap(n => N3(3, i => [`j${n}${i}`, 260, 620, c => jang(c, n, i / 2), 2.05, .5, .55])), ['s', 200, 620, sotdae, 2.0, .42, .55]], 24, [2.6, 1.4, .4]); }
  hit(i) { const f = this.fx; for (let k = 0; k < 10 * f.k; k++) { const a = R() * TAU, P = this.at([-1.3, 1.3, -1.3, 1.3][i], .1, -.1); f.p({ x: P[0], y: P[1], z: P[2], vx: Math.cos(a) * 2.6, vy: .6 + R() * 1.4, vz: Math.sin(a) * 2.6, k: 2, add: 0, s0: .22, s1: .9, life: .8, c: [.46, .36, .26], a: .42, dr: 2.2, vr: 1.4 }); } }
  pops(P) { const f = this.fx, { x, y, z } = this; for (let i = 0; i < 26 * f.k; i++) { const a = R() * TAU; f.p({ x, y: y + .12, z, vx: Math.cos(a) * 6.4, vy: .3 + R(), vz: Math.sin(a) * 6.4, k: 2, add: 0, s0: .3, s1: 1.3, life: .9 + R() * .3, c: [.46, .37, .28], a: .34, dr: 2.4, vr: 1.5 }); } this.leaves(30, ...P, 5, 4, OBC, { life: 1.8 }); }
  play(t, dt) { const q = this.q, e = ss(2.95, 3.42, t), S = this.fx.S2 ||= []; this.rings([0, .32, .70, 1.14, 1.85, 1.97, 2.10], .5, 3.8, this.C); const [sx, sy] = this.shake(.09);
    [[-2.5, -.9], [2.5, -.9], [-1.0, -1.7], [1.0, -1.7]].forEach(([r, f], i) => { const k = up(t, B4[i] + .05, .4); if (t > B4[i]) this.c.put('s', ...this.at(r, 1.35 * k - 1.35 * (1 - k) * .4, f), 3.0 * Math.max(.05, k), { f: i % 2, a: cl((t - B4[i]) * 8), d: e, o: 6, r: .02 * Math.sin(t * 4 + i) }); });
    for (const n of [0, 1]) { const lift = [B4[n], B4[n + 2]].reduce((s, b, i) => s + (t > b ? (i ? .45 : .55) * back((t - b) / .30) : 0), 0) + (t > 1.70 ? .16 * back((t - 1.70) / .25) : 0); if (lift <= 0) continue; const H = 3.5, side = n ? 1 : -1, m = q < 0 ? (t % .4 < .2 ? 0 : 1) : q < 1.0 ? 2 : 1; this.c.put(`j${n}${m}`, ...this.at(side * 1.30 + sx, H * (Math.min(1.12, lift) - .55) + sy, .15), H, { m: 1, r: side * -.05 + .03 * side * Math.sin(t * 9) * (q > 0 ? Math.exp(-q * 2) : .4), a: 1, d: e, g: .03 + .3 * Math.exp(-Math.abs(q) * 8), c: [.95, .9, .86], o: -3 }); if (q > 0) for (let i = 0; i < 5; i++) { const v = (q - i * .13) / .55; if (v > 0 && v < 1) S.push([[...this.at(side * 1.3, 2.05, .6), .3 + 2.6 * out(v)], [0, 0, 0, 0], [...this.C[i % 2], (1 - v) * .22], [4, 0, 1, 0]]); } }
    if (q > -.3 && q < .5) for (const n of [-1, 1]) for (const o of [-1, 1]) this.glow(...this.at(n * 1.3 + o * .42, 2.65, .6), .5, [2.4, .7, .2], .35 * cl(1 - q * 2)); this.key([2.4, 1.5, .7]); this.motes(dt, this.C); }
}
// 조각보 여울 '복주머니': 조각보가 날아들어 빙 두르고, 복주머니가 열려 복이 쏟아진다
export class Jogak extends Show {
  C = [[2.6, 1.0, 1.4], [2.7, 1.9, .6]];
  async make(rest) { await this.board(rest, 1280, 800, [...N3(4, i => ['c' + i, 310, 300, c => bojagi(c, 3 + i * 4), 1.0, .5, .5]), ...N3(3, i => ['p' + i, 400, 460, c => pouch(c, i / 2), 1.92, .5, .49])], 40, [2.6, 1.2, 1.6]); }
  pops(P) { this.leaves(90, P[0], P[1] + .7, P[2], 5, 6.4, OBC, { life: 2.0, s0: .075 }); this.sparks(50, P[0], P[1] + .7, P[2], 3, 7, { C: [[3, 2, .5]], life: 1.6, s0: .05 }); }
  play(t, dt) { const { x, y, z } = this, q = this.q, j = ss(1.36, 1.62, t); this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.6, this.C);
    B4.forEach((b, i) => { const v = t - b; if (v < 0 || j >= 1) return; for (let k = 0; k < 3; k++) { const a = this.a0 + (k / 3 + i / 12) * TAU + t * (i % 2 ? -1.9 : 2.1), r = mix(5, 1.65 + .14 * i, out(v / .5)) * (1 - j * .92), h = .55 + .52 * i + .10 * Math.sin(t * 6 + k * 2 + i) + j * (1.9 - .5 * i); this.c.put('c' + ((i + k) & 3), x + Math.cos(a) * r, y + h, z + Math.sin(a) * r, .98 * (1 - j * .5), { m: 3, y: -a + Math.PI / 2, b: .28 * Math.sin(t * 7 + k + i), r: .2 * Math.sin(t * 5 + i * 2 + k), a: cl(v * 6) * (1 - j * .4), g: .03 + .4 * Math.exp(-v * 8) }); } });
    const w = q < 0 ? 0 : q < .08 ? 1 : 2, sq = q > 0 ? 1 + .08 * Math.sin(q * 26) * Math.exp(-q * 4) : 1; this.big('p' + w, 2.15, 3.5 * sq, { t0: 1.50, r: q > 0 ? .07 * Math.sin(q * 11) * Math.exp(-q) : .06 * Math.sin(t * 40) });
    if (q > .05) for (let i = 0; i < 9; i++) { const v = q - .05 - i * .05; if (v < 0) continue; const s = i % 2 ? 1 : -1, X = s * (.5 + (i % 5) * .55) * Math.min(1.6, v * 1.7), Y = 3.1 + 4.4 * v - 3.6 * v * v; if (Y > .2) this.c.put('p0', ...this.at(X, Y, .8), .55, { r: s * v * 4, d: ss(2.9, 3.3, t) }); }
    this.key([2.3, 1.3, 1.4]); this.motes(dt, this.C); }
}
// 나전 너울 '봉황 강림': 자개 봉황이 맴돌며 날아오르다 날개를 활짝 편다
const PRL = [[1.0, 2.3, 2.4], [2.3, 1.2, 2.2], [2.3, 2.1, 1.2]];
export class Najeon extends Show {
  C = PRL;
  async make(rest) { await this.board(rest, 2048, 1000, [...N3(5, i => ['r' + i, 400, 330, c => phoenix(c, Math.cos(i / 4 * Math.PI)), 1.24, .58, .54]), ...N3(4, i => ['f' + i, 500, 480, c => phoenixFront(c, .25 + i * .25), 1.52, .5, .50])], 30, [1.2, 2.2, 2.4]); }
  pops(P) { this.leaves(56, ...P, 6, 4.4, [[.55, 1.1, 1.1], [1.1, .6, 1.0], [1.1, 1.0, .6]], { life: 2.0, add: .5 }); }
  play(t, dt) { const q = this.q, w = 4.2, wing = a => { const p = (a % 1 + 1) % 1 * 8; return Math.round(p < 4 ? p : 8 - p); }; this.rings([0, .32, .70, 1.14, 1.85, 1.97], .5, 3.6, PRL);
    if (t < 1.62) { const on = up(t, 0, .3), off = 1 - ss(1.48, 1.62, t), h = .7 + 1.5 * ss(.2, 1.6, t), r = mix(2.3, 1.0, ss(1.0, 1.6, t)); for (const s of [0, 1]) for (let i = 4; i >= 0; i--) { const d = i * .055; this.ride(this.c, 'r' + wing((t - d) * 1.9 + s * .4), this.a0 + s * Math.PI + (t - d) * w, h + .3 * Math.sin(t * 3 + s * 2), r, 1.75 * on * (s ? cl((t - .32) * 5) : 1), { a: (i ? .34 - i * .07 : 1) * off, g: i ? .35 : .05, c: i ? PRL[i % 3].map(v => v * .5) : [.92, .92, .95] }); } }
    const k = q < 0 ? Math.min(3, Math.max(0, Math.floor((t - 1.56) / .09))) : q < 1.0 ? (Math.sin(q * 12) * Math.exp(-q) < -.35 ? 2 : 3) : 3; this.big('f' + k, 2.55 + .06 * Math.sin(t * 5), 4.3, { c: [.90, .90, .92], g: .05 }); if (q > 0) { const S = this.fx.S2 ||= []; for (let i = 0; i < 6; i++) { const v = (q - i * .12) / .7; if (v > 0 && v < 1) S.push([[...this.at(0, 2.5, -.2), .6 + 3.4 * out(v)], [0, 0, 0, 0], [...PRL[i % 3], (1 - v) * .16], [4, 0, 1, 0]]); } }
    this.key([1.5, 1.9, 2.1]); this.motes(dt, PRL, { s: .012 }); }
}
// 일월오봉도 새벽 '해와 달이 뜨는 자리': 물결 위로 다섯 봉우리가 솟고 해와 달이 떠오른다
export class Ilwol extends Show {
  C = [[3.0, 1.8, .5], [2.8, .7, .3]];
  async make(rest) { const v = canvas(this.low ? 512 : 1024, this.low ? 80 : 160), c = v.getContext('2d'); c.scale(v.width / 1024, v.height / 160); waves(c, 1024, 160); const t = texOf(v); this.tx.push(t); this.bd = new Band(this, t, { rep: 3, near: .45, order: 9 }); this.bd.u.uEd.value.set(1.2, 2.0, 2.6); await rest(1); await this.board(rest, 1536, 640, [...[0, 1, 2].map(n => ['p' + n, 330, 440, c => peak(c, n), 1.60, .5, .47]), ['s', 256, 256, c => sunDisk(c, 0), 1.08], ['m', 256, 256, c => sunDisk(c, 1), 1.08]], 20, [2.8, 2.0, .7]); }
  pops(P) { this.leaves(36, ...P, 6, 4, [[.95, .72, .22], [.85, .16, .10]], { life: 1.8, add: .4 }); for (const s of [-1, 1]) { const Q = this.at(s * 1.75, 3.75, -.6); this.sparks(26, ...Q, 4, 3, { C: s > 0 ? [this.C[1]] : [[2.4, 2.4, 1.9]], life: 1 }); } }
  play(t, dt) { const q = this.q, e = ss(2.95, 3.42, t), [sx, sy] = this.shake(.05); this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.7, this.C);
    { const u = this.bd.u, k = up(t, 0, .4); u.uB.value.set(2.35, -.10, .95 * k, t * .25); u.uN.value.y = cl(t / .5); u.uN.value.w = 3; u.uW.value.set(.07, 4, .25, t * .12); u.uX.value = ss(2.8, 3.4, t); this.bd.m.visible = true; }
    [[-2.35, -.7, 2.1, 1, 0], [2.35, -.7, 2.1, 1, .32], [-1.25, -1.0, 2.7, 0, .70], [1.25, -1.0, 2.7, 0, .86], [0, -1.3, 3.5, 2, 1.14]].forEach(([r, f, H, n, b]) => { const v = t - b; if (v < 0) return; const k = up(t, b, .42); this.c.put('p' + n, ...this.at(r + sx, H * (.5 * k - .5 * (1 - k)) - .05 + sy, f), H, { m: 1, d: e, a: cl(v * 9), g: .03 + .35 * Math.exp(-v * 7), c: [.95, .95, .92], o: 3 }); });
    if (t > 1.45) for (const s of [-1, 1]) { const k = out((t - 1.45) / .55), r = s * mix(.5, 1.75, k), h = mix(1.0, 3.75, k); this.c.put(s > 0 ? 's' : 'm', ...this.at(r + sx, h + sy, -1.1), 1.35 * (1 + .12 * Math.exp(-Math.abs(q) * 7)), { a: cl((t - 1.45) * 6), g: .12 + .5 * Math.exp(-Math.abs(q) * 6), d: e, c: s > 0 ? [1.2, .85, .7] : [.98, .96, .84] }); this.glow(...this.at(r, h, -1.2), 1.7 + .1 * Math.sin(t * 6), s > 0 ? [2.2, .5, .15] : [1.4, 1.4, 1.1], .42 * k * this.end); if (q > 0) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + t * .5 * s, l = 1.2 * out(q / .4); this.beam(...this.at(r + Math.cos(a) * .75, h + Math.sin(a) * .75, -1.2), .05, this.rx * Math.cos(a), Math.sin(a), this.rz * Math.cos(a), l, s > 0 ? [2.6, .8, .2] : [1.8, 1.8, 1.4], .5 * (1 - ss(.6, 1.2, q))); } }
    this.key([2.4, 1.6, .8]); this.motes(dt, this.C, { s: .018 }); }
}
// 천문도 등대 '별이 지는 밤': 첨성대 위로 별자리가 이어지고 별똥별이 쏟아진다
export class Star extends Show {
  C = [[2.6, 2.1, 1.0], [1.0, 1.6, 3.0]];
  async make(rest) { await this.board(rest, 1700, 640, [['t', 400, 600, tower, 2.2, .5, .5], ['n', 640, 620, c => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 142); for (const [k, q] of [[0, 'rgba(26,48,120,.97)'], [.62, 'rgba(12,24,72,.97)'], [.93, 'rgba(6,12,40,.96)'], [1, 'rgba(6,12,40,0)']]) g.addColorStop(k, q); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 142, 0, TAU); c.fill(); for (let i = 0; i < 210; i++) { const m = i % 3, a = i * 2.39996, r = 136 * Math.sqrt((i + .5) / 210), x = m ? r * Math.cos(a) : (i / 210 - .5) * 250, y = m ? r * Math.sin(a) : (i / 210 - .5) * -110 + 26 * Math.sin(i * 7.7); if (Math.hypot(x, y) > 134) continue; c.fillStyle = m ? 'rgba(255,248,220,.9)' : 'rgba(150,180,255,.07)'; c.beginPath(); c.arc(x, y, m ? .5 + (i % 5) * .28 : 17, 0, TAU); c.fill(); } }, 2.12], ['w', 640, 600, c => { c.strokeStyle = '#ffe6a0'; for (const [r, l] of [[128, 5], [112, 2], [84, 2], [50, 2], [24, 2]]) { c.lineWidth = l; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; c.lineWidth = 1.4; c.beginPath(); c.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); c.lineTo(Math.cos(a) * 128, Math.sin(a) * 128); c.stroke(); } }, 2.2]], 6, [2.4, 2.2, 1.4]); }
  hit() { }
  play(t, dt) { const { x, y, z } = this, q = this.q, e = this.end, A = this.fx.S2 ||= []; void A; this.rings([0, .32, .70, 1.14, 1.85, 1.97, 2.1], .5, 3.8, this.C); this.c.put('w', x, y + .06, z, 5.4 * up(t, 0, .5), { m: 3, b: Math.PI / 2, r: t * .35, c: [2.6, 2.2, 1.2], a: .8 * e, add: 1 }); { const k = out(t / .5); this.c.put('n', ...this.at(0, mix(1.2, 2.75, k), -1.5), 6.0 * k, { a: .96 * cl(t * 5), r: t * -.08, d: ss(2.95, 3.45, t), c: [1.5, 1.5, 1.7], o: 9 }); } { const k = up(t, .10, .7); if (t > .1) this.c.put('t', ...this.at(0, 1.25 * k - 1.25 * (1 - k), -1.1), 2.6, { m: 1, d: ss(2.95, 3.42, t), a: cl((t - .1) * 6), c: [.80, .86, 1.0], g: .03 + .3 * Math.exp(-Math.abs(q) * 7) }); }
    [[0, 0, 4.15, .0135], [1, -1.75, 2.75, .0105], [3, 1.75, 2.85, .0110], [2, 0, 3.15, .0060]].forEach(([n, r, h, s], i) => { const v = t - B4[i]; if (v < 0) return; const S = STAR[n], P = S.p.map(([a, b]) => this.at(r + a * s * (1 + .12 * Math.exp(-Math.abs(q) * 6)), h - b * s, -.7)), L = v / .30 * (S.l.length - 1); S.p.forEach(([, , m], j) => { const o = cl((L - S.l.indexOf(j)) * 2 + 1) * e; if (o > 0) { const tw = .8 + .2 * Math.sin(t * 9 + j * 2 + i); this.glow(...P[j], .15 * m * tw + (q > 0 ? .16 * Math.exp(-q * 6) : 0), [2.0, 1.6, .8], o); this.glow(...P[j], .34 * m, [.25, .45, 1.3], .5 * o); } }); for (let j = 0; j < S.l.length - 1; j++) { const f = cl(L - j), a = P[S.l[j]], b = P[S.l[j + 1]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; if (f > 0) this.beam(...a, .030, d[0] / l, d[1] / l, d[2] / l, l * f, [1.5, 1.2, .6], .85 * e); } });
    if (t > 1.62) for (let i = 0; i < 16; i++) { const v = (t - 1.62 - i * .085) / .42; if (v < 0) continue; const a = this.a0 + i * 2.4, r = i ? .5 + (i % 5) * .5 : 0, G = [x + Math.cos(a) * r, y + .05, z + Math.sin(a) * r], D = [.35, -.88, .32], k = 6.5 * (1 - Math.min(1, v)); if (v < 1) { this.beam(G[0] - D[0] * (k + 2.4), G[1] - D[1] * (k + 2.4), G[2] - D[2] * (k + 2.4), i ? .07 : .16, ...D, 2.4, i % 2 ? [1.4, 1.9, 3.2] : [3, 2.4, 1.2], .9); this.glow(G[0] - D[0] * k, G[1] - D[1] * k, G[2] - D[2] * k, i ? .35 : .7, [3, 2.6, 1.8], .9); } else if (!(this.bd & 1 << i)) { this.bd |= 1 << i; this.sparks(12, ...G, 3, 4, { C: this.C, life: .7 }); this.fx.light(G[0], G[1] + 1, G[2], 8, [3, 2.8, 3.2], .2); } }
    this.key([1.5, 1.6, 2.4]); this.motes(dt, this.C, { v: .6, r: 2.4, s: .014 }); }
  begin() { this.bd = 0; }
}
// 은장도 칼 '매듭 풀이': 네 번의 은빛 칼자국, 풀리는 붉은 끈, 내려오는 노리개
export class Jade extends Show {
  C = [[1.2, 2.6, 1.8], [2.4, 2.6, 2.8]];
  async make(rest) { this.rb = new Ribbons(this, [[.80, .06, .12], [.80, .06, .12], [.88, .60, .12]]); await rest(1); await this.board(rest, 1560, 484, [['k', 640, 300, c => slash(c, '#a8e8d0', '#ffffff'), 2.0], ...N3(3, i => ['n' + i, 300, 480, c => norigae(c, i - 1), 1.80, .5, .5])], 14, [1.4, 2.6, 2.0]); this.k = this.cards({ q: { k: this.c.q.k }, tex: () => this.c.u.tA.value }, 8, 10); this.k.u.uEd.value.set(1.4, 2.6, 2.0); }
  hit(i) { const P = this.at(0, 1.2, .5); this.sparks(16, ...P, 5, 2, { C: [[2.6, 2.8, 3]], life: .5, st: .16 }); void i; }
  pops(P) { this.leaves(60, ...P, 5.6, 4, [[.92, .52, .60], [.98, .86, .86], [.45, .82, .66]], { life: 2.1 }); }
  play(t, dt) { const q = this.q; this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.5, this.C); { const u = this.rb.u; u.uD.value = -.4 + t * 5.0; u.uA.value = -t * 2.4; u.uL.value = 7.5; u.uW.value = .055 + .03 * ss(1.8, 2.2, t); u.uX.value = ss(2.7, 3.4, t); this.rb.show(); }
    B4.forEach((b, i) => { const v = t - b; if (v > 0 && v < .5) this.k.put('k', ...this.at(0, 1.2 + .08 * i, .8), 1.25 + i * .16, { f: i % 2, r: [.35, -.30, 1.15, -.75][i], add: 1, g: 1.1, w: cl(v / .09), a: 1 - ss(.16, .5, v), c: [1.0, 1.25, 1.15] }); });
    if (q > -.12) { const a = [.7, -.7, 1.57, 0]; a.forEach((r, i) => { const v = q + .12 - i * .03; if (v > 0 && v < .6) this.k.put('k', ...this.at(0, 2.2, .9), 2.2, { r, add: 1, g: .7, w: cl(v / .08), a: (1 - ss(.12, .45, v)) * .75, c: [1.1, 1.3, 1.2] }); }); }
    const sw = Math.sin(t * 4.2) * (q > 0 ? .4 + .6 * Math.exp(-q) : 1), dr = t > 1.50 ? out((t - 1.50) / .40) : 0; if (dr > 0) { this.big('n' + (sw < -.33 ? 0 : sw > .33 ? 2 : 1), 2.35 + 1.4 * (1 - dr), 4.1, { t0: 1.50, r: .07 * sw, c: [.95, .92, .90] }); this.glow(...this.at(0, 2.48, .2), .9 + .1 * Math.sin(t * 7), this.C[0], .35 * dr * this.end); } this.key([1.4, 2.1, 1.7]); this.motes(dt, this.C); }
}
// 도깨비불 칼 '도깨비불 행렬': 푸른 불이 줄지어 늘어나 돌다가 하나로 뭉쳐 타오른다
export class Blaze extends Show {
  C = [[.45, 1.5, 3.4], [.9, 2.4, 3.2]];
  async make(rest) { await this.board(rest, 1536, 964, [...N3(4, i => ['w' + i, 190, 230, c => wisp(c, i / 4, .0), .88, .5, .54]), ...N3(4, i => ['b' + i, 380, 480, c => wisp(c, i / 4, .85), 1.86, .5, .54])], 40, [.5, 1.6, 3.4]); }
  pops(P) { const f = this.fx; for (let i = 0; i < 30 * f.k; i++) { const a = R() * TAU; f.p({ x: P[0], y: P[1] - .4, z: P[2], vx: Math.cos(a) * 3.6 * R(), vy: 1.5 + R() * 3.5, vz: Math.sin(a) * 3.6 * R(), k: 5, s0: .4, s1: .1, life: .8 + R() * .5, c: this.C[0], dr: 1.2 }); } }
  play(t, dt) { const { x, y, z } = this, q = this.q, f = this.fx, j = ss(1.34, 1.66, t); this.rings([0, .32, .70, 1.14, 1.85, 1.97, 2.10], .5, 3.6, this.C);
    if (j < 1) B4.forEach((b, i) => { const v = t - b; if (v < 0) return; for (let k = 0; k < 4; k++) { const a = this.a0 + (k / 4 + i / 16) * TAU + t * (2.6 + 3 * j), r = (2.1 - .25 * (i % 2)) * (1 - j * .95), h = .75 + .28 * i + .18 * Math.sin(t * 5 + k * 1.7 + i) + j * (1.5 - .28 * i), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; this.c.put('w' + (Math.floor(t * 12 + k + i) & 3), X, y + h, Z, .62 * up(t, b, .3), { a: .95, g: .30, c: [.9, 1, 1.1], add: .5 }); this.glow(X, y + h, Z, .55, this.C[0], .22); } });
    this.big('b' + (Math.floor(t * 11) & 3), 2.15 + .08 * Math.sin(t * 6), 3.5 + .3 * Math.sin(t * 9) * Math.exp(-Math.max(0, q)), { g: .14, c: [.9, 1, 1.08] }); if (t > 1.6) { this.glow(...this.at(0, 2.1, -.2), 2.6, this.C[0], .30 * this.end); this.em += dt * f.k; while (this.em > .022) { this.em -= .022; const k = R() * TAU, r = R() * 1.1; f.p({ x: x + Math.cos(k) * r, y: y + .5 + R(), z: z + Math.sin(k) * r, vy: 1.8 + R() * 2, k: R() < .4 ? 5 : 0, s0: R() < .4 ? .30 : .05, s1: .01, life: .8, c: this.C[R() * 2 | 0], a: this.end }); } } else this.motes(dt, this.C); this.key([.6, 1.6, 3.2]); }
}
// 서리꽃 칼 '눈꽃': 얼음 기둥이 둘러 솟고 커다란 눈꽃이 피었다가 눈이 되어 내린다
export class Frost extends Show {
  C = [[1.3, 2.2, 3.0], [2.4, 2.8, 3.2]];
  async make(rest) { await this.board(rest, 1280, 800, [['s', 480, 480, c => snow(c, 0), 1.92], ['t', 480, 480, c => snow(c, 1), 1.92], ['u', 200, 200, c => snow(c, 2), .80], ...N3(4, i => ['i' + i, 250, 300, c => icicle(c, i), 1.10, .5, .56])], 40, [1.6, 2.4, 3.2]); }
  hit(i) { const f = this.fx; for (let k = 0; k < 8 * f.k; k++) { const a = R() * TAU; f.p({ x: this.x, y: this.y + .15, z: this.z, vx: Math.cos(a) * 3.4, vy: .3 + R() * .8, vz: Math.sin(a) * 3.4, k: 2, add: .3, s0: .25, s1: 1.0, life: .8, c: [.70, .85, 1.0], a: .24, dr: 2.2, vr: 1 }); } void i; }
  pops(P) { this.leaves(70, ...P, 6.4, 3.6, [[.75, 1.1, 1.4], [1.3, 1.4, 1.5]], { life: 1.7, add: .6, s0: .08, g: 4 }); }
  play(t, dt) { const { x, y, z } = this, q = this.q, f = this.fx, e = ss(2.85, 3.4, t); this.rings([0, .32, .70, 1.14, 1.85, 2.0], .5, 3.8, this.C); this.c.put('t', x, y + .05, z, 5.0 * up(t, 0, .5), { m: 3, b: Math.PI / 2, r: t * .2, a: .75, add: .5, d: e, o: 9 });
    B4.forEach((b, i) => { const v = t - b; if (v < 0) return; for (let k = 0; k < 3; k++) { const a = this.a0 + (k / 3 + i / 12) * TAU, r = 1.95 + .25 * (i % 2), H = (1.35 + .3 * ((k + i) % 3)) * up(t, b + k * .03, .26), near = Math.cos(a) * this.vx + Math.sin(a) * this.vz; this.c.put('i' + ((i + k) & 3), x + Math.cos(a) * r, y + H * .5 * (near > .4 ? .62 : 1) - .02, z + Math.sin(a) * r, H * (near > .4 ? .62 : 1), { m: 1, d: e, a: .95, g: .05 + .5 * Math.exp(-v * 7) + .3 * Math.exp(-Math.abs(q) * 8), c: [.9, 1, 1.05] }); } });
    this.big('s', 2.55, 4.0, { r: t * .5, c: [.82, 1.10, 1.45], g: .10 }); if (t > 1.72) this.c.put('t', ...this.at(0, 2.55, .55), 2.1 * up(t, 1.72, .3), { r: -t * .8, a: .9, d: ss(2.95, 3.4, t), g: .15, c: [.8, 1.1, 1.5], o: -9 }); if (t > 1.6) this.glow(...this.at(0, 2.55, 0), 2.2, this.C[0], .26 * this.end);
    if (q > 0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .4, r = 2.6 * out(q / .9); this.c.put('u', ...this.at(Math.cos(a) * r, 2.55 + Math.sin(a) * r * .8 - q * q * .5, .3), .55, { r: t * 2 + i, d: ss(2.8, 3.3, t) }); }
    this.em += dt * f.k; while (this.em > .014) { this.em -= .014; const k = R() * TAU, r = R() * 3; f.p({ x: x + Math.cos(k) * r, y: y + 3 + R() * 1.2, z: z + Math.sin(k) * r, vx: (R() - .5) * .8, vy: -1.2 - R(), vz: (R() - .5) * .8, k: 0, s0: .05, s1: .03, life: 1.4, c: [1.4, 1.7, 2.0], a: this.end }); } this.key([1.2, 1.9, 2.6]); }
}
