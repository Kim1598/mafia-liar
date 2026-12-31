// 까치호랑이 벼락 '그림 속 호랑이': 까치가 울고, 호랑이가 숨죽여 맴돌다 한 번 크게 포효하며 덮친다. 뛰어든 곳은 민화 족자 속. 까치가 말아 올린 족자를 물고 날아간다
import { tigerHead, tigerRun, magpie } from '../skin/figures.js';
import { ink, shape, dot, at, canvas, rnd } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { claw, pine } from './figs.js';
import { Motion, Atlas, Sheet, R, TAU, cl, ss, mix, out } from './kit.js';
const K = '#2a160c', LEAF = [[.10, .34, .20], [.18, .46, .24], [.10, .40, .26]], W = 2.8, H = 4.48, TOP = 4.95, BK = -.75, HEAD = [236, 372, .98];
// 족자 그림 (512 x 820). tg: 호랑이가 들어왔는지
function picture(c, tg) {
  c.fillStyle = '#23505a'; c.fillRect(0, 0, 512, 820); const r = rnd(5); for (let y = 12; y < 820; y += 26) for (let x = (y / 26 | 0) % 2 * 14 + 8; x < 512; x += 28) { dot(c, x, y, 6, '#2f6973'); dot(c, x, y, 2.4, '#c9a24a'); }
  c.fillStyle = '#c9a24a'; c.fillRect(34, 84, 444, 652); c.fillStyle = '#efe0ba'; c.fillRect(42, 92, 428, 636); for (let i = 0; i < 90; i++) { c.globalAlpha = .10; dot(c, 42 + r() * 428, 92 + r() * 636, 10 + r() * 40, i % 2 ? '#c9a56a' : '#fff6dc'); } c.globalAlpha = 1;
  c.save(); c.beginPath(); c.rect(42, 92, 428, 636); c.clip(); ink(c, [[42, 712], [150, 690], [280, 704], [470, 676]], t => 60, '#9a8a4a'); ink(c, [[42, 690], [150, 668], [280, 682], [470, 654]], 7, '#5a4a26'); ink(c, [[448, 730], [430, 560], [452, 400], [418, 250], [440, 130]], t => 58 - t * 26, K); ink(c, [[448, 730], [430, 560], [452, 400], [418, 250], [440, 130]], t => 48 - t * 24, '#8a4f2a'); at(c, 300, 196, 1.28, 0, pine);
  if (tg) { // 앉은 호랑이: 몸은 옆을, 얼굴은 앞을 본다
    ink(c, [[352, 664], [432, 640], [440, 548], [392, 498], [420, 436]], t => 34 - t * 8, K); ink(c, [[352, 664], [432, 640], [440, 548], [392, 498], [420, 436]], t => 26 - t * 7, '#ef9a35'); for (const [x, y] of [[404, 656], [440, 606], [428, 540], [396, 500], [408, 462]]) ink(c, [[x - 13, y - 5], [x + 13, y + 5]], 7, K);
    shape(c, [[176, 420], [262, 404], [334, 446], [378, 540], [392, 650], [350, 704], [236, 700], [164, 690], [148, 580], [152, 480]], '#ef9a35', 7, K, q => { for (const [x, y, a, l] of [[330, 470, 1, 46], [352, 520, .9, 54], [366, 572, .7, 56], [362, 626, .4, 54], [300, 446, 1.2, 40], [318, 560, .8, 40], [326, 622, .5, 40]]) ink(q, [[x - Math.cos(a) * l, y + Math.sin(a) * l * .4], [x, y], [x + 26, y - 16]], 13, K); shape(q, [[178, 470], [250, 460], [268, 560], [252, 690], [184, 690], [168, 560]], '#fbeccb', 0); for (let i = 0; i < 5; i++) ink(q, [[186, 500 + i * 34], [214, 510 + i * 34], [246, 500 + i * 34]], 5, '#d9b27a'); });
    ink(c, [[330, 600], [286, 640], [300, 694]], 8, K); for (const x of [182, 250]) { ink(c, [[x, 540], [x - 4, 620], [x - 6, 694]], t => 56 - t * 6, K); ink(c, [[x, 540], [x - 4, 620], [x - 6, 690]], t => 46 - t * 6, '#ef9a35'); for (const y of [580, 612, 644]) ink(c, [[x - 24, y], [x - 4, y + 7], [x + 14, y]], 7, K); shape(c, [[x - 38, 690], [x - 30, 672], [x - 4, 666], [x + 22, 672], [x + 30, 690], [x + 24, 706], [x - 32, 706]], '#fbeccb', 5, K); for (const o of [-16, 0, 14]) ink(c, [[x - 4 + o, 688], [x - 4 + o, 705]], 4, K); }
    shape(c, [[300, 690], [330, 672], [372, 680], [380, 700], [340, 712], [304, 708]], '#fbeccb', 5, K); at(c, HEAD[0], HEAD[1], HEAD[2], 0, q => tigerHead(q, 0)); }
  c.restore(); c.fillStyle = '#b3261c'; c.fillRect(66, 664, 34, 40); c.strokeStyle = '#efe0ba'; c.lineWidth = 3; c.strokeRect(71, 669, 24, 30); ink(c, [[77, 676], [89, 676]], 3, '#efe0ba', { raw: 1 }); ink(c, [[83, 676], [83, 692]], 3, '#efe0ba', { raw: 1 });
}
export class Tiger extends Motion {
  async make(rest) {
    const lo = this.low, A = new Atlas(2048, 760, lo); for (let i = 0; i < 6; i++) { A.add('r' + i, 340, 240, c => tigerRun(c, i / 6), 1.34, .45, .62); await rest(); } for (let i = 0; i < 4; i++) { A.add('h' + i, 306, 300, c => tigerHead(c, i / 3), 1.06, .5, .40); await rest(); } A.add('k', 400, 300, claw, 1.12); A.add('p0', 200, 160, c => magpie(c, 1), 1.12, .55, .62); A.add('p1', 200, 160, c => magpie(c, -.8), 1.12, .55, .42); await rest(); this.c = this.cards(A, 12); this.c.u.uEd.value.set(0, 0, 0); await rest(1);
    const k = lo ? .5 : 1, v = canvas(1024 * k, 820 * k), c = v.getContext('2d'); c.scale(k, k); picture(c, 0); await rest(1); c.translate(512, 0); picture(c, 1); await rest(1); const t = texOf(v); this.tx.push(t); this.s = new Sheet(this, t, { nx: 4, ny: 70, back: [.40, .33, .22], rect: [0, 0, .5, 1] });
    const w = canvas(64, 32), g = w.getContext('2d'); g.fillStyle = '#5a2a16'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#d8ae52'; g.fillRect(0, 0, 4, 32); g.fillRect(60, 0, 4, 32); const u = texOf(w); this.tx.push(u); this.rod = [0, 1].map(() => new Sheet(this, u, { nx: 6, ny: 10, shine: .25 })); await rest(1);
  }
  begin() { this.gp = 0; }
  beat(i) { if (i) { const P = this.track(this.t); this.sparks(5, P[0], this.y + .06, P[2], .9, .5, { C: [[.5, .42, .32]], k: 2, add: 0, st: 0, s0: .10, s1: .34, g: 0, a: .3, life: .6 }); } }
  track(t) { const p = mix(.25, -2.85, ss(.28, 1.24, t)); return this.fix(2.2 * Math.cos(p), 0, 2.2 * Math.sin(p)); }
  burst() { const f = this.fx, P = this.at(0, 2.2, 1.4); f.light(P[0], P[1], P[2], 16, [5.4, 3.2, 1.1], .6); this.leaves(46, this.x, this.y + 1.5, this.z, 6.0, 3.6, LEAF, { add: 0, life: 1.5 }); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, S = f.S2 ||= [];
    // 발소리를 죽여 맴돈다. 등을 낮추고 걸음이 느리다가 1.1초에 딱 멈춰 웅크린다
    if (t > .22 && t < 1.42) { const P = this.track(t), Q = this.track(t + .03), v = Math.hypot(Q[0] - P[0], Q[2] - P[2]) / .03, c = ss(1.12, 1.30, t), j = ss(1.32, 1.42, t); this.gp += dt * v * .36; this.c.put('r' + (c > .3 ? 3 : Math.floor(this.gp * 6) % 6), P[0], y + .92 - .18 * c, P[2], 2.25, { m: 1, f: 1, x: 1 + .06 * c, a: ss(.22, .42, t) * (1 - j), c: [.90, .76, .78], r: .05 * c }); f.blob(P[0], y + .03, P[2], .45, .9); }
    // 단 한 번의 포효: 화면 쪽으로 덮쳐 왔다가 그림 속으로 빨려 든다
    const a = this.track(1.4), roll = 1 - ss(2.52, 2.98, t), un = ss(1.80, 2.14, t), L = H * .985 * un * roll, away = Math.max(0, t - 2.96), fly = away * away * 14, hx = (HEAD[0] / 512 - .5) * W, hy = TOP - HEAD[1] / 820 * H;
    if (t > 1.34 && t < 2.34) { const g = out((t - 1.34) / .26), b = ss(2.04, 2.30, t), T = this.at(0, 2.25, 2.0), B = this.fix(hx, hy, BK + .06), m = t < 1.44 ? 0 : t < 1.49 ? 1 : t < 1.54 ? 2 : t < 1.98 ? 3 : t < 2.05 ? 2 : t < 2.12 ? 1 : 0, s = mix(mix(1.1, 4.1 + .25 * ss(1.55, 2.0, t), g), 283 / 512 * W * HEAD[2] * 1.06, b), P = [0, 1, 2].map(i => mix(mix(i === 1 ? y + 1.1 : a[i], T[i], g), B[i], b)); this.c.put('h' + m, ...P, s, { a: cl((t - 1.34) * 14), c: [.96, .66, .66], g: .05 + .25 * Math.exp(-Math.abs(t - 1.52) * 9), o: -8 }); if (t > 1.5 && t < 2.0) for (let i = 0; i < 4; i++) { const v = (t - 1.5 - i * .07) / .34; if (v > 0 && v < 1) S.push([[...this.at(0, 2.0, 2.1), 1.2 + 4.6 * v], [0, 0, 0, 0], [1.9, .9, .25, (1 - v) * .13], [4, 0, 1, 0]]); } }
    // 족자: 위에서 아래로 풀리고, 아래에서 위로 말린다
    if (t > 1.78) { const s = this.s, O = this.O.value, on = ss(1.78, 1.90, t), sh = 1 - ss(3.22, 3.4, t), to = TOP + fly, th = .030, r0 = .05, ro = Math.sqrt(r0 * r0 + th * (H - L) / Math.PI), F = (a, b, c) => { const q = this.fix(a, b, c); return [q[0] - O.x, q[1] - O.y, q[2] - O.z]; }; s.u.uR.value.x = t > 2.28 ? .5 : 0; s.u.uGl.value.w = .55 * Math.exp(-Math.abs(t - 2.30) * 9); s.u.uAl.value = Math.min(on, sh); s.set((u, v) => { const q = (1 - v) * H, X = (u - .5) * W; if (q <= L) return F(X, to - q, BK); const p = Math.sqrt(r0 * r0 + th * (H - q) / Math.PI), n = TAU * (ro - p) / th; return F(X, to - L - p * Math.sin(n), BK + ro - p * Math.cos(n)); });
      [[to + .02, BK, .055], [to - L, BK + ro, .06]].forEach(([Y, Z, r], i) => { const d = this.rod[i]; d.u.uAl.value = Math.min(on, sh); d.set((u, v) => F((u - .5) * (W + .34), Y + Math.sin(v * TAU) * r, Z + Math.cos(v * TAU) * r)); }); }
    // 까치: 먼저 와서 두 번 울고, 족자를 물고 날아간다
    { const e = out(t / .8), P = t < 1.8 ? [mix(-4.2, 1.35, e), 3.3 + .5 * Math.sin(e * 3.1) + .05 * Math.sin(t * 6), .2] : [mix(1.35, .05, ss(1.8, 2.1, t)), mix(3.3, TOP + .36, ss(1.8, 2.05, t)) + fly, mix(.2, BK + .1, ss(1.8, 2.1, t))]; this.c.put('p' + (Math.floor(t * (t < .75 || t > 1.7 ? 13 : 8)) & 1), ...this.fix(...P), .95, { a: cl(t * 8) * (1 - ss(3.24, 3.4, t)), f: t > 1.0 && t < 2.1, r: away > 0 ? .5 : 0, o: -9 }); }
    const e = 1 - ss(2.9, 3.3, t); f.steady('fin', x, y + 2.2, z, 10, [2.1 * e, 1.5 * e, .8 * e], 2);
  }
}
void R;
