// 쥐불놀이 벼락 '달집 태우기': 불깡통이 점점 빨리 돌며 불테를 그리다 한데 모여 달집에 옮겨붙는다. 활활 타고 나면 잉걸불만 남아 사그라든다
import { fireCan, pyre, sunDisk, OB } from '../skin/figures2.js';
import { ink, shape, rnd } from '../skin/brush.js';
import { Motion, Atlas, Hoops, R, TAU, cl, ss, mix, out } from './kit.js';
const HOT = [3.4, 1.7, .42], RED = [3.0, .85, .14], EMB = [2.6, .75, .12];
// 아직 불이 붙지 않은 달집: 솔가지와 짚단, 소원 종이. 바닥이 y 118
const stack = c => { const r = rnd(4), K = '#1d120a'; shape(c, [[-96, 118], [-70, 40], [-38, -40], [-8, -112], [8, -112], [38, -40], [70, 40], [96, 118]], '#2c2412', 4, K); for (let i = 0; i < 46; i++) { const a = (i / 45 - .5) * 2, k = r(); ink(c, [[a * 92, 118], [a * 62 + (r() - .5) * 8, 30 + k * 20], [a * 22, -60 - k * 34]], 7, ['#4b3a1a', '#6d5426', '#2f3d1e', '#3e5227'][i % 4]); } for (let i = 0; i < 30; i++) { const y = 104 - r() * 170, w = (118 - y) / 230, x = (r() - .5) * 170 * (1 - w); ink(c, [[x, y], [x + (r() - .5) * 16, y - 20]], 5, i % 2 ? '#3f6b34' : '#5c8a44'); } for (const [y, w] of [[78, 80], [22, 55], [-32, 32]]) ink(c, [[-w, y], [0, y + 11], [w, y]], 9, '#d9b46a'); for (let i = 0; i < 13; i++) { const y = 92 - i * 13, x = (r() - .5) * (140 - i * 10); shape(c, [[x - 7, y - 11], [x + 7, y - 10], [x + 6, y + 11], [x - 8, y + 9]], OB[i % 5], 1.6, K); } };
// 불테: [가로, 높이, 앞뒤, 반지름, 판의 방향, 기울기, 도는 쪽]
const HP = [[-1.15, 1.95, .35, 1.30, .45, .10, 1], [1.20, 2.05, .15, 1.40, -.50, -.15, -1], [0, 2.75, -.55, 1.55, .08, .25, 1], [.10, 1.55, .95, 1.75, -.10, 1.15, -1]];
export class Fire extends Motion {
  async make(rest) { const A = new Atlas(1536, 960, this.low); for (let i = 0; i < 3; i++) A.add('c' + i, 170, 250, c => fireCan(c, i / 3), 1.12, .5, .60); await rest(); for (let i = 0; i < 4; i++) { A.add('p' + i, 380, 470, c => pyre(c, i / 4), 1.92, .5, .54); await rest(); } A.add('o', 260, 260, c => sunDisk(c, 1), 1.12); A.add('d', 380, 470, stack, 1.84, .5, .49); this.c = this.cards(A, 10); this.c.u.uEd.value.set(3.2, 1.2, .3); this.h = new Hoops(this, 10); await rest(1); }
  begin() { this.an = [0, 1.5, 3.4, .6]; }
  burst() { const f = this.fx, { x, y, z } = this; this.sparks(80, x, y + 1.3, z, 3.0, 8, { C: [HOT, RED], life: 1.6, g: 2.2, s0: .045 }); f.light(x, y + 2.4, z, 20, [7, 3.2, .9], .9); }
  play(t, dt) {
    const f = this.fx, { x, y, z, a0 } = this, H = this.cue.hit, yaw = Math.atan2(this.s0[2], this.s0[3]), j = ss(1.36, 1.62, t);
    // 달집이 아래부터 쌓이고, 다 타면 위에서부터 주저앉는다
    const b = ss(.25, 1.05, t), burn = ss(1.52, 1.80, t), down = ss(2.35, 3.25, t), hy = 3.3, P = this.fix(0, hy * .5 - .02, 0);
    if (t > .25 && burn < 1) this.c.put('d', ...P, hy, { m: 1, V: 1.001 - b, c: [mix(.95, 1.6, burn), .9, .8], o: 4 });
    if (burn > 0 && down < 1) { const k = 1 - down * .86; this.c.put('p' + (Math.floor(t * 11) & 3), P[0], y + 1.95 * k, P[2], 3.95 * k, { m: 1, x: 1 / Math.sqrt(k), a: burn * (1 - ss(.72, 1, down)), g: .10, c: [1.05, .95 - .35 * down, .85 - .5 * down] }); }
    // 불테: 박자마다 하나씩 늘고 갈수록 빨라진다. 끝에는 달집 꼭대기로 빨려 든다
    HP.forEach(([r, h, d, rad, ya, tl, s], i) => { const v = t - H[i]; if (v < 0 || j >= 1) return; const w = 5.5 + v * 7 + i * 1.6; this.an[i] += dt * w; const C = this.fix(r * (1 - j), mix(h, 2.5, j), d * (1 - j)), q = rad * out(v / .22) * (1 - .85 * j), l = Math.min(5.7, v * w * .8), a = this.an[i], Y = yaw + ya; for (const [o, wd, al] of [[0, .34, 1], [.05, .17, .8]]) this.h.put(C, q - o, [s > 0 ? Y : Y + Math.PI, s > 0 ? tl : -tl], a, l * (o ? .6 : 1), wd, o ? HOT : [2.7, 1.0, .20], al * (1 - ss(.8, 1, j)), 0, i * .37 + o); const X = Math.cos(a) * q, V = Math.sin(a) * q, e = s > 0 ? Y : Y + Math.PI, k = s > 0 ? tl : -tl; const M = [C[0] + Math.cos(e) * X + Math.sin(e) * Math.sin(k) * V, C[1] + Math.cos(k) * V, C[2] - Math.sin(e) * X + Math.cos(e) * Math.sin(k) * V]; this.glow(...M, .55, [3.0, 1.5, .4], .75 * (1 - j)); if (R() < dt * 50 * f.k) f.p({ x: M[0], y: M[1], z: M[2], vx: (R() - .5) * 1.6, vy: (R() - .3) * 1.6, vz: (R() - .5) * 1.6, g: 2.5, k: 1, st: .10, s0: .028, s1: .006, life: .7, c: HOT }); });
    // 타오르는 불길
    if (t > 1.5 && t < 3.3) { const k = burn * (1 - down); this.em += dt * f.k * 62 * (.15 + k); while (this.em > 1) { this.em--; const n = R() * TAU, h = R() * R() * 2.6 * (1 - down), r = (1.15 - h * .36) * Math.sqrt(R()); f.p({ x: x + Math.cos(n) * r, y: y + .1 + h, z: z + Math.sin(n) * r, vy: 1.8 + R() * 1.6, vx: -Math.cos(n) * .5, vz: -Math.sin(n) * .5, k: 5, s0: (.55 + R() * .5) * mix(.55, 1, k), s1: .18, life: .42 + R() * .25, c: R() < .5 ? HOT : [3.0, 1.2, .24], a: .85 }); } }
    // 남은 잉걸불과 천천히 떠오르는 불티
    const bed = ss(1.8, 2.6, t) * (1 - ss(3.25, 3.7, t)); if (bed > .01) f.M.put([x, y + .012, z, 1.9], [0, 1, 0, 0], [1.0, .30, .06, .85 * bed], [1, a0, Math.max(.25, bed), .3]);
    if (t > 1.7 && t < 3.4 && R() < dt * 34 * f.k) { const n = R() * TAU, r = R() * 1.1; f.p({ x: x + Math.cos(n) * r, y: y + .2 + R() * 2 * (1 - down), z: z + Math.sin(n) * r, vx: (R() - .5) * .5, vy: .9 + R() * 1.1, vz: (R() - .5) * .5, k: 0, s0: .034, s1: .010, life: 1.6, c: EMB, a: 1, fi: .1 }); }
    const l = Math.max(.5 * ss(0, .3, t), burn * 1.5) * mix(1, .32, down) * (1 - ss(3.1, 3.7, t)); f.steady('fin', x, y + 1.8, z, 11, [3.6 * l, 1.5 * l, .4 * l], 2);
  }
}
void cl;
