// 내 걸음: 눈높이, 손에 든 총, 발소리, 발밑 그림자가 모두 이 박자 하나를 쓴다
// 걷기는 디딘 다리를 넘어가는 시계추(발이 닿은 바로 뒤가 가장 낮다), 뛰기는 디디며 가라앉았다가 떠서 넘어가는 포물선이다.
// 눈은 자리만 옮기고 옆으로 조금 기울 뿐, 바라보는 쪽은 건드리지 않는다: 화면 가운데는 늘 총알이 가는 곳이다
import { cyc, dutyOf } from './rig.js';
const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const spring = (s, k, d, dt) => { const n = Math.max(1, Math.ceil(dt / .005)), h = dt / n; for (let i = 0; i < n; i++) { s[1] -= (k * s[0] + d * s[1]) * h; s[0] += s[1] * h; } };
// 한 걸음(0~1) 동안의 눈높이. 0은 발이 닿는 때. 걷기와 뛰기 모두 빠르기가 끊기지 않게 이어진다
const walkY = s => -Math.cos(TAU * (s - .12));
const runY = (s, d) => { const f = Math.PI * (1 - d) / (4 * d), m = -2 * d / Math.PI + f * 2 / 3 * (1 - d), u = (s - d) / (1 - d); return (s < d ? -Math.sin(Math.PI * s / d) : f * 4 * u * (1 - u)) - m; };
export class Gait {
  constructor() { this.ph = 0; this.still(); }
  // 자리를 옮겼거나 보는 사람이 바뀌었을 때: 흔들림을 모두 가라앉힌다
  still() { this.k = this.rn = this.v = this.vx = this.vz = this.dx = this.dz = this.x = this.y = this.z = this.r = this.mx = this.ux = this.uz = 0; this.mo = this.on = false; this.last = 9; this.shut = 0; this.hit = 0; this.hx = [0, 0]; this.hz = [0, 0]; this.hy = [0, 0]; this.hr = [0, 0]; this.dn = [0, 0]; this.o = [0, 0, 0, 0]; this.W = [0, 0, 0, 0]; }
  // s: {vx, vz(월드), yaw, ground, cr, slide, land(내려온 빠르기), jump, calm 0~1(겨누거나 쏠 때), amt(설정)}
  // 돌려주는 것: x·y·z 눈이 옮겨 갈 자리(월드), r 기울기, hit 이번에 발이 닿은 세기와 foot 어느 발인지(0 왼발)
  update(dt, s) {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), v = Math.hypot(s.vx, s.vz), k = r => 1 - Math.exp(-dt * r), cr = cl(s.cr || 0); this.hit = 0; this.last += dt;
    if (!this.on) { this.on = true; this.vx = s.vx; this.vz = s.vz; }
    let ax = s.vx - this.vx, az = s.vz - this.vz; { const a = Math.hypot(ax, az); if (a > 7) { ax *= 7 / a; az *= 7 / a; } } this.vx = s.vx; this.vz = s.vz; this.dx = ax * c - az * n; this.dz = -(ax * n + az * c); // 이번에 붙은 빠르기: 오른쪽, 앞
    const mx = v > .1 ? (s.vx * c - s.vz * n) / v : 0, mz = v > .1 ? -(s.vx * n + s.vz * c) / v : 1, mo = !!s.ground && !s.slide && v > .6, was = this.mo;
    this.v += (v - this.v) * k(mo ? 18 : 9); const V = Math.max(.6, this.v), C = cyc(V, cr, cl(-mz) * (1 - cr)), half = q => (Math.floor(q * 2) + 1) / 2;
    // 발 디디기
    const foot = (e, f = Math.floor(this.ph * 2 + 1e-6) % 2) => { if (this.last < .10) return; this.hit = e; this.foot = f; this.last = 0; this.hy[1] -= .075 * e * this.rn; };
    if (mo && !was) { if (s.land) { this.ph = half(this.ph) % 1; this.last = 0; } else if (this.last > .07) this.ph = (half(this.ph) - Math.min(.45, .15 / C) + 1) % 1; this.shut = 0; }
    // 정반대로 꺾을 때: 가던 쪽 발을 짚어 버티고, 그 발로 밀어낸다
    if (v > .6) { if (mo && was && this.ux * s.vx + this.uz * s.vz < -.3 * v && this.last > .09) { const e = this.ux * c - this.uz * n; this.ph = Math.abs(e) > .6 ? e > 0 ? .5 : 0 : half(this.ph) % 1; foot(.85); this.in = 0; } this.ux = s.vx / v; this.uz = s.vz / v; }
    if (mo) { const p = this.ph; this.ph += dt / C; if (Math.floor(this.ph * 2) > Math.floor(p * 2)) { this.ph %= 1; foot(1); } this.ph %= 1; }
    else if (was && s.ground && !s.slide) { if (this.last > .13) { this.ph = half(this.ph) % 1; foot(.62); } this.shut = this.v > 1.6 ? .17 : 0; } // 멈출 때: 앞발로 버티고, 뒷발을 끌어다 모은다
    if (this.shut > 0 && !mo && (this.shut -= dt) <= 0 && s.ground && !s.slide) { this.ph = half(this.ph) % 1; foot(.34); } this.mo = mo;
    /* 걸음에 맞춘 흔들림: o = 눈의 옆, 위, 앞, 기울기. W = 손이 따라 그릴 물결. 걷는 동안에는 곡선을 따라가고, 멈추면 그 자리에서 스르르 돌아온다 */
    this.k += ((mo ? 1 : 0) - this.k) * k(mo ? 15 : 12); this.rn += (ss(3.0, 4.6, V) * (1 - cr) - this.rn) * k(12); const O = this.o, W = this.W, r = this.rn;
    if (mo) { const q = (this.ph * 2) % 1, w = TAU * this.ph - .35, d = cl(2 * dutyOf(Math.max(V, 3), 0), .4, .94), sp = ss(.3, 2.4, V), t = [-lerp(.0165, .0105, r) * sp * (1 - .5 * Math.abs(mx)) * Math.sin(w), lerp(.0155 * lerp(1, .68, cr) * sp * walkY(q), .026 * cl(V / 5.35, .8, 1.12) * runY(q, d), r) - .006 * r, -lerp(.005, .008, r) * sp * Math.sin(TAU * (q - d / 2)), lerp(.0044, .0054, r) * sp * Math.sin(w)], u = this.in = Math.min(1, (this.in || 0) + dt / .16), g = u >= 1 ? 1 : 1 - Math.exp(-dt * (14 + 60 * u * u)), a = TAU * this.ph, T = [Math.sin(a), Math.cos(a), Math.sin(2 * a), Math.cos(2 * a)]; for (let i = 0; i < 4; i++) { O[i] = lerp(O[i], t[i], g); W[i] = lerp(W[i], T[i], g); } }
    else { this.in = 0; const f = Math.exp(-dt * 13); for (let i = 0; i < 4; i++) { O[i] *= f; W[i] *= f; } }
    /* 몸의 무게: 출발하면 머리가 조금 뒤처지고, 멈추면 앞으로 쏠렸다가 돌아온다 */
    const g = s.ground ? 1 : .35, A = Math.hypot(ax, az) * g; this.hx[1] -= ax * .10 * g; this.hz[1] -= az * .10 * g; this.hy[1] -= A * .044; this.hr[1] -= this.dx * .062 * g; if (s.land) this.dn[1] -= Math.min(2.1, s.land * .26); if (s.jump) this.dn[1] -= .34 * s.jump;
    spring(this.hx, 220, 14.8, dt); spring(this.hz, 220, 14.8, dt); spring(this.hy, 270, 17, dt); spring(this.hr, 230, 16, dt); spring(this.dn, 170, 15.6, dt); this.mx += (mx * cl(v / 5.35) * g - this.mx) * k(9);
    const a = s.amt ?? 1, e = a * (1 - .75 * (s.calm || 0)), h = a * (1 - .7 * (s.calm || 0)), sx = O[0] + O[2] * mx, sz = O[2] * mz; this.x = e * (c * sx - n * sz) + h * this.hx[0]; this.z = e * (-n * sx - c * sz) + h * this.hz[0]; this.y = e * O[1] + h * (this.hy[0] + this.dn[0]); this.r = e * O[3] + h * (this.hr[0] - this.mx * .0062);
  }
}
