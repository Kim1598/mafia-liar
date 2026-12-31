// 나전칠기 너울 '자개 봉황': 검은 옻칠 원반이 펼쳐지고 자개 조각이 딸깍딸깍 맞춰진다. 머리가 끼워지는 순간 봉황이 살아나 크게 한 번 날갯짓하고, 도로 원반에 들어가 앉으면 원반이 옆으로 돌아 한 줄 빛으로 닫힌다
import { phoenix, phoenixFront } from '../skin/figures2.js';
import { ink, shape, dot, at, rnd } from '../skin/brush.js';
import { Motion, Atlas, R, TAU, cl, ss, mix, out } from './kit.js';
const PRL = [[1.0, 2.4, 2.4], [2.4, 1.2, 2.2], [2.4, 2.2, 1.2]], FLK = [[.55, 1.1, 1.1], [1.1, .6, 1.0], [1.1, 1.0, .6]], B = ['#fdf6ff', '#a9f0e8', '#f3b8e4', '#9cc8ff', '#fff2b8'], H = 3.7, W = H * 496 / 476, CY = 2.25;
// 옻칠 원반: 테에는 자개 꽃잎, 안에는 넝쿨
function plate(c) { dot(c, 0, 0, 152, '#c9b27a'); dot(c, 0, 0, 148, '#17131a'); dot(c, -30, -40, 118, '#241c26', 20); dot(c, 0, 0, 112, '#0d0b10', 100); for (let i = 0; i < 44; i++) at(c, 0, 0, 1, i / 44 * TAU, q => shape(q, [[-7, -136], [0, -146], [7, -136], [4, -124], [-4, -124]], B[i % 5], 0)); for (const r of [120, 116]) { c.strokeStyle = r > 118 ? '#c9b27a' : B[1]; c.lineWidth = r > 118 ? 2.4 : 1.2; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); } const r = rnd(6); for (let i = 0; i < 70; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 108; dot(c, Math.cos(a) * q, Math.sin(a) * q, .8 + r() * 1.7, B[r() * 5 | 0]); } for (let i = 0; i < 8; i++) at(c, 0, 0, 1, i / 8 * TAU + .2, q => { ink(q, [[-26, -100], [0, -88], [26, -100]], 2, '#c9b27a'); for (const s of [-1, 1]) shape(q, [[s * 6, -92], [s * 20, -104], [s * 32, -100], [s * 22, -92]], B[(i + (s > 0 ? 2 : 0)) % 5], 0); }); }
export class Najeon extends Motion {
  async make(rest) { const A = new Atlas(2048, 820, this.low); for (let i = 0; i < 5; i++) { A.add('r' + i, 400, 330, c => phoenix(c, Math.cos(i / 4 * Math.PI)), 1.24, .58, .54); await rest(); } for (const i of [1, 2, 3]) { A.add('f' + i, 500, 480, c => phoenixFront(c, .25 + i * .25), 1.52, .5, .50); await rest(); } A.add('d', 480, 480, plate, 1.56); this.c = this.cards(A, 20); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = .95; await rest(1); }
  // 딸깍: 조각이 끼워지는 줄을 따라 빛이 튄다
  beat(i) { if (!i) return; const Y = CY + (i - 2.5) * H / 4; for (const s of [-1, 1]) { const P = this.at(s * .5, Y, .3); this.sparks(7, ...P, 2.2, 1.0, { C: PRL, life: .4, s0: .022, g: 2 }); } this.fx.light(this.x, this.y + Y, this.z, 8, [1.8, 2.2, 2.5], .22); }
  burst() { const f = this.fx, P = this.at(0, CY + .3, .5); f.light(...P, 18, [4.4, 5.6, 6.2], .7); this.leaves(50, ...P, 5.6, 3.4, FLK, { life: 1.6, add: .5 }); }
  play(t, dt) {
    const f = this.fx, S = f.S2 ||= [], hit = this.cue.hit, q = t - this.cue.top, { x, y, z } = this, C = this.c;
    // 원반은 옆면에서 열리고, 끝에 다시 옆면으로 닫힌다
    const open = out(t / .34), shut = ss(2.64, 3.08, t), w = Math.max(.004, open * Math.cos(shut * 1.5708)), D = 4.55; if (shut < 1) C.put('d', ...this.at(0, CY, -.30), D, { x: w, c: [.95, .95, 1], g: .02 + .10 * Math.exp(-Math.abs(q) * 4), o: 4 });
    if (t < .34) this.beam(...this.at(0, .1, -.28), .05, 0, 1, 0, 4.3, PRL[0], 1 - open);
    // 빛깔이 천천히 도는 자개
    const hue = p => [.94 + .10 * Math.sin(t * 3 + p), .94 + .10 * Math.sin(t * 3 + p + 2.1), .96 + .10 * Math.sin(t * 3 + p + 4.2)];
    if (q < 0) for (let i = 0; i < 4; i++) { const b = i < 3 ? hit[i + 1] : 1.6; for (const s of [0, 1]) { const v = (t - b + .36 - s * .03) / .36; if (v <= 0) continue; const e = out(v), d = s ? 1 : -1, X = mix(d * (3.0 + i * .2), (s - .5) * W / 2, e), Y = mix(CY + (i - 1.5) * H / 4 + (i % 2 ? .9 : -.4), CY + (i - 1.5) * H / 4, e), tn = Math.cos((1 - e) * 7.5), fl = Math.exp(-Math.max(0, t - b) * 9) * (t > b); C.put('f3', ...this.at(X, Y, .25 * (1 - e)), H / 4, { k: [s * .5, i / 4, s * .5 + .5, i / 4 + .25], x: Math.max(.05, Math.abs(tn)), r: d * (1 - e) * 1.3, a: cl(v * 5), g: .04 + .7 * fl + .5 * (1 - Math.abs(tn)), c: hue(i + s) }); } }
    // 살아난 봉황: 앞으로 솟아 한 번 크게 날개를 접었다 편다
    if (q >= 0 && shut < 1) { const up = ss(0, .30, q) * (1 - ss(.78, .98, q)), k = q < .24 ? 3 : q < .32 ? 2 : q < .50 ? 1 : q < .57 ? 2 : 3, lift = ss(.30, .58, q) * (1 - ss(.62, .95, q)); C.put('f' + k, ...this.at(0, CY + .55 * up + .5 * lift, .02 + 1.1 * up), H * (1 + .30 * up), { x: Math.max(.004, Math.cos(shut * 1.5708)), c: hue(q * 5), g: .05 + .45 * Math.exp(-q * 5) + .12 * up }); if (q > .46 && !this.fl) { this.fl = 1; const P = this.at(0, CY, .9); for (let i = 0; i < 46 * f.k; i++) { const s = R() < .5 ? -1 : 1, v = 2 + R() * 4; f.p({ x: P[0] + this.rx * s * 1.2, y: P[1] + (R() - .3), z: P[2] + this.rz * s * 1.2, vx: this.rx * s * v + this.vx * 1.4, vy: -1.4 + R() * 1.6, vz: this.rz * s * v + this.vz * 1.4, g: .7, dr: 1.5, k: 6, add: .5, s0: .05 + R() * .04, s1: .03, life: 1.0 + R() * .5, c: FLK[i % 3], vr: 9 }); } } }
    // 훑고 지나가는 윤기
    if (q > 0 && q < .6) { const X = mix(-1.9, 1.9, q / .6), l = Math.sqrt(Math.max(0, 1 - (X / 2.2) ** 2)) * 2.1; this.beam(...this.at(X, CY - l, .2), .10, 0, 1, 0, l * 2, [1.8, 2.0, 2.2], .30 * Math.sin(q / .6 * 3.14)); }
    // 닫히는 순간의 한 줄 빛
    if (t > 2.95) { const v = ss(3.02, 3.26, t), l = 2.15 * (1 - v), a = ss(2.95, 3.06, t); if (l > .02) { this.beam(...this.at(0, CY - l, -.2), .06, 0, 1, 0, l * 2, [2.6, 2.8, 3.0], a); this.glow(...this.at(0, CY, -.2), .5 * (1 - v) + .1, [1.6, 2.0, 2.2], .8 * a * (1 - ss(3.2, 3.3, t))); } }
    if (R() < dt * 34 * f.k && t > .3 && t < 1.4) { const a = R() * TAU; f.p({ x: x + Math.cos(a) * .4, y: y + .9 + R() * 1.1, z: z + Math.sin(a) * .4, vx: Math.cos(a) * .7, vy: .8 + R(), vz: Math.sin(a) * .7, k: 6, add: .5, s0: .045, s1: .03, life: .8, c: FLK[R() * 3 | 0], vr: 9 }); }
    const e = open * (1 - ss(2.7, 3.1, t)); f.steady('fin', ...this.at(0, 2.2, 1.6), 9, [1.0 * e, 1.2 * e, 1.4 * e], 2); void S;
  }
  begin() { this.fl = 0; }
}
