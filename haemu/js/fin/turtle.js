// 거북선 파랑 '해무 속의 거북선': 물이 차오르고, 왼쪽 안개를 가르고 거북선이 나와 포 넷을 차례로 쏜다. 포연 속으로 유유히 사라지면 바다가 잔잔해진다
import { C, Shape, glow } from '../shape.js';
import { canvas, curve } from '../skin/brush.js';
import { waves } from '../skin/figures.js';
import { texOf } from '../skin/kit.js';
import { dragonHead } from '../skin/turtle.js';
import { Motion, Band, R, TAU, cl, ss, mix, out } from './kit.js';
const SHELL = C(0x3a7d64, .3, .3, 0, 22), WOOD = C(0x96633a, .5, 0, 0, 8, 6), DARK = C(0x54351f, .5, 0, 0, 8, 6), GOLD = C(0xf8c860, .26, .55), IRON = C(0x5a5f68, .38, 1), RED = C(0xc23a24, .4), JADE = C(0x2f8f74, .28), MAT = C(0xe2bf78, .85, 0, 0, 15, 5), NAVY = C(0x1f4a80, .5), BLACK = C(0x120f0e, .6);
const FOAM = [[.95, 1.15, 1.25], [.55, .95, 1.20], [1.2, 1.25, 1.25]], FOG = [.80, .84, .90];
let geo = null;
// 뱃머리가 -z. 작은 좌표로 만들고 화면에 그릴 때 키운다
function ship() {
  const s = new Shape(); s.slab(curve([[-.168, .052], [-.160, .020], [-.128, -.006], [0, -.014], [.125, -.006], [.158, .022], [.176, .062], [.10, .046], [-.10, .044]], 1, 3), .050, WOOD, .010); for (const y of [.012, .030]) s.slab([[-.158, y], [-.158, y + .005], [.158, y + .007], [.158, y + .002]], .0525, DARK, .002, { ns: 1 });
  s.box(0, .056, .002, .134, .034, .292, RED, .006); s.box(0, .0755, .002, .142, .007, .302, GOLD, .003); s.box(0, .0385, .002, .142, .006, .302, DARK, .003); for (const x of [-1, 1]) for (let i = 0; i < 6; i++) s.at(x * .067, .056, -.110 + i * .044, 0, x * Math.PI / 2, 0, q => { q.box(0, 0, 0, .026, .024, .003, NAVY, .001); q.spin(0, 0, .001, [[-.001, .0098], [.0020, .0098, 1], [.0020, .0070]], GOLD, 14); q.spin(0, 0, 0, [[0, .0064], [.020, .0058, 1], [.0205, .0036], [.012, .003]], IRON, 10); });
  s.spin(0, .076, .002, [[-.162, .006], [-.152, .030], [-.128, .048], [-.085, .060], [-.03, .0655], [.03, .0655], [.085, .060], [.128, .048], [.152, .030], [.162, .006]], SHELL, 26, 1.06, .92); s.slab([[-.128, .112], [-.05, .1325], [.05, .1325], [.128, .112], [.05, .139], [-.05, .139]], .0055, GOLD, .002, { ns: 1 });
  for (const [a, n] of [[.95, 9], [.55, 9], [.20, 8]]) for (const x of [-1, 1]) for (let i = 0; i < n; i++) { const z = -.108 + (i + (n % 2 ? 0 : .5)) * .0275, r = .0655 * Math.sqrt(Math.max(.1, 1 - (z / .165) ** 2)); s.at(x * Math.cos(a) * r * 1.06, .076 + Math.sin(a) * r * .92, z + .002, -a * .9, x * Math.PI / 2, 0, q => q.spin(0, 0, 0, [[-.002, .0036], [.0165, .0004]], IRON, 6)); }
  // 용머리와 목, 꼬리 깃발
  s.bend([[0, .060, -.140], [0, .076, -.165], [0, .094, -.180]], t => .024 - t * .004, JADE, 12); s.at(0, .116, -.202, -.10, 0, 0, q => dragonHead(q, 1.18)); s.bend([[0, .060, .150], [0, .085, .176], [0, .092, .200], [0, .080, .222]], t => .012 * (1 - t) + .003, JADE, 8); s.box(0, .150, .150, .0032, .120, .0032, DARK, .001); s.slab(curve([[.152, .208], [.185, .204], [.218, .210], [.236, .190], [.214, .176], [.182, .180], [.152, .174]], 1, 3), .0012, RED, .0005, { ns: 1 }); s.at(0, .192, .184, 0, Math.PI / 2, 0, q => q.spin(0, 0, 0, [[-.0016, .010], [.0016, .010]], GOLD, 14));
  // 돛대와 돛: 옆에서도 보이게 비스듬히 달았다
  for (const [z, h, w] of [[-.052, .235, .112], [.062, .205, .098]]) { s.spin(0, 0, z, [[0, .001]], DARK, 4); s.box(0, .12 + h / 2, z, .0062, h, .0062, DARK, .002); s.at(0, .162 + h * .44, z - .004, 0, .95, 0, q => { q.box(0, 0, 0, w, h * .66, .0028, MAT, .001); for (let i = 0; i < 6; i++) q.box(0, -h * .33 + i * h * .132, -.0008, w * 1.05, .0040, .0052, DARK, .001); q.box(0, h * .255, -.0004, w * 1.005, h * .10, .0040, RED, .001); for (const e of [-1, 1]) { q.at(0, -h * .03, e * .0022, 0, e > 0 ? 0 : Math.PI, 0, u => { u.spin(0, 0, 0, [[-.001, w * .27], [.0008, w * .27, 1], [.0009, .0004]], GOLD, 22); u.spin(0, 0, .0006, [[-.001, w * .235], [.0008, w * .235, 1], [.0009, .0004]], RED, 22); u.at(0, -w * .055, .0012, 0, 0, 0, v => v.spin(0, 0, 0, [[-.001, w * .13], [.0008, w * .13, 1], [.0009, .0004]], NAVY, 18)); }); } }); s.spin(0, 0, 0, [[0, .001]], DARK, 3); }
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) s.at(x * .070, .034, -.088 + i * .044, .25, 0, x * .72, q => { q.box(0, -.038, 0, .0040, .080, .0040, DARK, .001); q.box(0, -.080, 0, .0034, .030, .0100, WOOD, .001); }); void BLACK; void glow; return s;
}
const K = 11.4, WALL = 3.3, GUN = [[5], [3, 4], [2], [0, 1]];
export class Turtle extends Motion {
  async make(rest) {
    const lo = this.low, k = lo ? .5 : 1, v = canvas(1024 * k, 256 * k), c = v.getContext('2d'); c.scale(k, k); waves(c, 1024, 330, 4); await rest(1); this.wt = texOf(v, 1); this.tx.push(this.wt); this.w = [[2.95, 1.30, .55], [2.45, 1.0, .72], [1.95, .74, .95]].map(([r, h, n], i) => Object.assign(new Band(this, this.wt, { near: n, rep: 3, order: 7 + i }), { r, h })); await rest(1); if (!geo) { const s = ship(); await rest(1); geo ||= s.build(); await rest(1); } this.d = this.solid(geo, { fill: [.05, .06, .07], clip: 1 });
  }
  // 안개벽 둘: 왼쪽에서 나와 오른쪽으로 들어간다
  begin() { const d = this.d, [rx, rz] = this.s0, o = this.x * rx + this.z * rz; d.u.uDis.value = 0; d.first = true; d.u.uCa.value.set(rx, 0, rz, o - WALL); d.u.uCb.value.set(rx, 0, rz, o + WALL); this.rec = 0; this.sp = []; }
  // 배 위의 한 점을 세상 자리로 옮긴다
  pt(a, b, c) { const e = this.d.u.uM.value.elements; return [e[0] * a + e[4] * b + e[8] * c + e[12], e[1] * a + e[5] * b + e[9] * c + e[13], e[2] * a + e[6] * b + e[10] * c + e[14]]; }
  beat(i) { this.vo = GUN[i]; }
  fire(L) { const f = this.fx; this.rec += .10; for (const i of L) for (const s of [-1, 1]) { const p = this.pt(s * .092, .056, -.110 + i * .044), o = this.pt(0, .056, -.110 + i * .044), d = [p[0] - o[0], 0, p[2] - o[2]], l = Math.hypot(...d) || 1, X = d[0] / l, Z = d[2] / l; f.p({ x: p[0], y: p[1], z: p[2], k: 8, s0: .3, s1: 1.2, life: .16, c: [3.6, 1.8, .5], fi: 0, rot: R() }); f.p({ x: p[0], y: p[1], z: p[2], k: 0, s0: .3, s1: .6, life: .15, c: [2.4, 1.0, .25], fi: 0 }); f.p({ x: p[0], y: p[1], z: p[2], vx: X * 13, vy: 1.6, vz: Z * 13, g: 9, k: 1, st: .09, s0: .08, s1: .05, life: .26, c: [3.0, 1.5, .4] }); for (let j = 0; j < 3 * f.k; j++) f.p({ x: p[0], y: p[1], z: p[2], vx: X * (2 + R() * 4.5), vy: .4 + R() * .7, vz: Z * (2 + R() * 4.5), k: 2, add: 0, s0: .18, s1: .85, life: .7 + R() * .4, c: [.80, .76, .74], a: .24, dr: 2.8, vr: 1.2 }); this.sp.push([this.t + .26, p[0] + X * 2.6, p[2] + Z * 2.6]); } f.light(this.x, this.y + 1.2, this.z, 14, [4.6, 2.6, .9], .22); }
  fog(r, n) { const f = this.fx, P = this.fix(r + (R() - .5) * 1.1, 0, (R() - .5) * 3.6); if (R() < n) f.p({ x: P[0], y: P[1] + .2 + R() * R() * 2.4, z: P[2], vx: this.s0[0] * .5, vy: .06, vz: this.s0[1] * .5, k: 2, add: 0, s0: .9, s1: 2.0, life: 1.2 + R() * .4, c: FOG, a: .13, fi: .4, vr: .4 }); }
  play(t, dt) {
    const f = this.fx, { x, y, z, a0 } = this, sea = out((t - .05) / .9), calm = ss(3.0, 3.75, t);
    // 물결: 배가 떠나면 높이가 잦아들어 거울처럼 눕는다
    this.w.forEach((b, i) => { const u = b.u, h = b.h * sea * (1 - calm) * (1 + .10 * Math.sin(t * 2.6 + i * 2)); u.uB.value.set(b.r, -.10, Math.max(.01, h), a0); u.uN.value.z = sea * (1 - ss(3.55, 3.85, t)); u.uW.value.set(.06 * (1 - calm), 4 + i, .30, t * (i % 2 ? -1 : 1) * (.16 + .07 * i)); b.m.visible = sea > .02; });
    // 안개
    if (R() < dt * 17 * f.k) { this.fog(-WALL, ss(.1, .4, t) * (1 - ss(1.5, 1.8, t))); this.fog(WALL, ss(2.3, 2.7, t) * (1 - ss(3.3, 3.6, t))); }
    // 거북선: 천천히 들어와 서고, 다시 유유히 나아간다
    const e = out((t - .30) / 1.45), go = Math.max(0, t - 2.65), X = mix(-6.2, -.42, e) + .16 * Math.max(0, t - 1.7) + go * go * 6.4, on = t > .3 && X < 6.1, bob = Math.sin(t * 2.1); this.rec *= Math.exp(-dt * 5);
    if (on) { const P = this.fix(X, .34 + .05 * bob, -.35 - this.rec * .8), [rx, rz] = this.s0; this.pose(this.d, ...P, Math.atan2(-rx, -rz) + .20, .03 * Math.sin(t * 2.1 + 1) + .05 * (1 - e), .03 * bob - this.rec * .55, K, dt); if (this.vo) { this.fire(this.vo); this.vo = 0; } const M = this.pt(0, .105, -.300); this.glow(...M, .42, [2.6, 1.1, .25], .55 * ss(.8, 1.4, t) * (1 - ss(2.8, 3.1, t))); if (t > .8 && t < 2.9 && R() < dt * 22 * f.k) f.p({ x: M[0], y: M[1], z: M[2], vx: rx * .9, vy: .5, vz: rz * .9, k: 2, add: 0, s0: .10, s1: .55, life: .9, c: [.75, .72, .66], a: .3, dr: 1, vr: 1 }); if (R() < dt * 70 * f.k * (1 - calm)) { const B = this.pt((R() - .5) * .1, .01, -.17 + R() * .3); f.p({ x: B[0], y: y + .5, z: B[2], vx: (R() - .5) * 1.4, vy: .9 + R() * 1.0, vz: (R() - .5) * 1.4, g: 5, k: 0, add: .4, s0: .05, s1: .02, life: .5, c: FOAM[R() * 3 | 0] }); } } else this.d.mesh.visible = false;
    // 포탄이 떨어진 자리의 물기둥
    this.sp = this.sp.filter(([w, X2, Z2]) => { if (t < w) return true; for (let i = 0; i < 9 * f.k; i++) f.p({ x: X2, y: y + .1, z: Z2, vx: (R() - .5) * 1.1, vy: 2.4 + R() * 3.0, vz: (R() - .5) * 1.1, g: 8.5, k: i % 3 ? 0 : 2, add: .3, s0: .07, s1: i % 3 ? .03 : .4, life: .65, c: FOAM[i % 3], a: i % 3 ? .95 : .35 }); return false; });
    const l = 1 - calm; f.steady('fin', x, y + 2.4, z, 11, [.45 * l, .75 * l, 1.0 * l], 2);
  }
  start(...a) { this.vo = 0; super.start(...a); }
}
void cl;
