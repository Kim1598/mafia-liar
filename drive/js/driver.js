// 주행 AI: 레이싱 라인을 따라 핸들과 페달을 조작한다. 상대 차와 자동 주행이 함께 쓴다 (차는 플레이어와 같은 물리 엔진)
import { clamp, DEG, wrap } from './util.js';
import { planMu, G0, RHO } from './cars.js';

// 접지 한계 가속도 (다운포스와 노면 포함)
export const gripAcc = (S, T, v) => planMu(S, v) * T.grip * T.muRoad(S) * (G0 + RHO * S.ClA * v * v / S.m);
// 앞쪽 속도 계획에 맞추려면 지금 필요한 감속도 (m/s²)
export function brakeNeed(T, plan, s, vx, pace = 1, vmax = 999) {
  const v2 = vx * vx, v0 = Math.min(T.lerpAt(plan, s + vx * 0.08) * pace, vmax); let need = (v2 - v0 * v0) / Math.max(2, vx * 0.5);
  for (let i = 1; i < 9; i++) { const D = 3 + i * vx * 0.2, w = Math.min(T.lerpAt(plan, s + D) * pace, vmax), n = (v2 - w * w) / (2 * D); if (n > need) need = n; } return need;
}

// 제동 도우미: 실제 레이스카 주행 기록처럼 꼭 필요한 곳까지 늦췄다가 빠르게(0.25초) 세게 밟고, 코너로 들어가며 천천히(0.65초) 뗀다. c: 기억 {on, b}, a: 라인 도우미의 기억 (이대로는 트랙 바깥으로 밀릴 때 가속을 줄이고 살짝 밟는다), cars: 상대 차들 (앞을 막고 있으면 맞춰 늦춘다)
export const BA = { n0: 0.97, ng: 5, nk: 1.5, nb: 0.3, on: 0.7, off: 0.35, onL: 0.42, k: 1.12, up: 0.25, dn: 0.65, pace: 0.985, paceL: 0.92, g0: 0.08, g: 2.6, g1: 0.3, g2: 4 };
// 앞을 막은 차(cars)를 들이받지 않으려면 필요한 감속 (접지 한계의 몇 배). 옆으로 비켜서면 0이 된다
function followNeed(T, v, s, lat, cars, am) {
  const L = T.L, H = v.S.half; let k = 0; for (const o of cars) {
    let g = o.s - s; g = ((g % L) + L * 1.5) % L - L / 2; const gap = g - H.l - o.len / 2, dv = v.vx - o.v.vx + Math.max(0, 2.2 + v.vx * 0.05 - gap) * 0.8; if (g <= 0 || gap > 45 || dv <= 0.3 || Math.abs(o.lat - lat) > H.w + o.wid / 2 + 0.15) continue;
    k = Math.max(k, (dv * dv / (2 * Math.max(gap - 1.5, 0.5)) + Math.max(0, -o.v.axF) * 0.6) / am);
  } return k;
}
export function brakeAid(T, v, s, c, dt, a, cars, lat) {
  const lo = T.base && T.base.loose, sp = Math.max(0, v.vx), n = a && !(v.dft > 0) ? a.n || 0 : 0, am = gripAcc(v.S, T, sp), f = cars ? followNeed(T, v, s, lat, cars, am) : 0, pc = lo ? BA.paceL : BA.pace, v0 = T.lerpAt(T.plan.v, s + sp * 0.08) * pc, k0 = (sp * sp - v0 * v0) / Math.max(2, sp * 0.5) / am, k = brakeNeed(T, T.plan.v, s, sp, pc) / am; c.on = k > (c.on ? BA.off : lo ? BA.onL : BA.on); const w = c.on ? clamp(k * BA.k, 0.3, 1) : 0;
  c.b = (c.b || 0) + clamp(w - (c.b || 0), -dt / BA.dn, dt / BA.up); v.throttle *= c.on ? 0 : Math.min(clamp(1 - c.b * 6, 0, 1), clamp(1 - (k0 - BA.g0) * BA.g, 0, 1), clamp(1 - (k - (lo ? BA.g0 : BA.g1)) * (lo ? BA.g : BA.g2), 0, 1), clamp(1 - (n - BA.n0) * BA.ng, 0, 1), clamp(1 - (f - 0.15) * 4, 0, 1)); c.l = clamp(clamp((n - BA.n0) * BA.nk, 0, BA.nb), (c.l || 0) - dt / 0.3, (c.l || 0) + dt / 0.3); c.f = clamp(f > 0.3 ? Math.min(1, f * 1.1) : 0, (c.f || 0) - dt / 0.25, (c.f || 0) + dt / 0.12); const b = Math.max(c.b, c.l, c.f); if (b > 0.02) v.brake = Math.max(v.brake, b); return b; // 코너 안에서는 가속을 조절해 속도를 지키고(k0), 직선에서는 제동 지점까지 끝까지 밟는다(k)
}

// 드리프트 도우미: 앞쪽 길을 따라가려면 구심력이 얼마나 필요한지(need, + 왼쪽, 1 = 접지 한계), 코너에 맞는 속도의 몇 배인지(over), 1초 앞까지 왼쪽·오른쪽으로 얼마나 휘는지(tl, tr)를 차에 알려 준다
export function driftAid(T, v, c) {
  if (!(v.dft > 0 || v.slide) || !T.plan) { v.need = v.over = v.tl = v.tr = 0; return; }
  const p = T.project(v.x, v.z, c.p || (c.p = {}), c), sp = Math.hypot(v.vx, v.vy), la = 5 + sp * 0.55, g = T.point(p.s + la, T.lerpAt(T.line.lat, p.s + la) * 0.6, c.q || (c.q = {})), a = wrap(Math.atan2(g.x - v.x, g.z - v.z) - v.h - Math.atan2(v.vy, Math.max(v.vx, 0.1)));
  const am = gripAcc(v.S, T, sp), k2 = sp * sp / am; let l = 0, r = 0; for (let t = 0; t < 1.1; t += 0.2) { const k = T.lerpAt(T.o.k, p.s + sp * t); if (k > l) l = k; else if (-k > r) r = -k; } v.tl = l * k2; v.tr = r * k2;
  v.need = 2 * Math.sin(clamp(a, -1.2, 1.2)) / la * k2; v.over = sp / (T.lerpAt(T.plan.v, p.s + sp * 0.3) * 0.96);
}

// 라인 도우미 (운전 보조 초보·보통, 서킷): 사람이 꺾은 핸들을 앞쪽 레이싱 라인과 나란히 가는 각도(v.lx) 쪽으로 v.lw만큼 당겨 준다
//  · 코너에서는 그쪽으로 꺾고 있을 때만 돕는다 (꺾지 않으면 차는 곧게 나간다)  · 직선에서는 꺾은 만큼(x미터) 옆으로 옮겨 가고, 놓으면 저절로 곧게 펴진다
//  · 지금 달리는 자리를 존중한다: 라인에서 벗어나 있으면 나란히 가다가 천천히 다가가고, 트랙 끝에서는 안쪽으로 민다. 상대 차가 옆에 있으면 라인 쪽으로 다가가지 않는다 (c.cars)
//  · 이대로 가면 트랙 밖으로 밀려날 때는 더 세게 잡아 준다 (일부러 바깥으로 꺾고 있으면 그대로 둔다)
export const LA = { w: [0, 0.3, 0.6], we: [0, 0.6, 0.92], t: 0.8, la: 4, lt: 0.4, x: 5, pull: 0.3, m: 0.5, b0: 0.12, b1: 0.3, st: 0.2, on: 0.12, off: 0.5 };
export function lineAid(T, v, c, dt = 1 / 120) {
  const w = v.aid && v.steerHelp ? LA.w[v.lev] || 0 : 0, vx = v.vx; let g = 0, ex = 0, n = 0;
  if (w && T.plan && vx > 6) {
    const p = T.project(v.x, v.z, c.p || (c.p = {}), c), S = v.S; if (Math.abs(wrap(v.h - p.h)) < 1.1) {
      const L = T.line, ls = LA.la + vx * LA.lt, m = T.w / 2 - S.half.w - 0.3, e = p.lat - T.lerpAt(L.lat, p.s), lock = v.steerLock(), st = -v.steerDeg / lock, am = gripAcc(S, T, vx), v2 = vx * vx;
      let B = 0; for (let t = 0; t < 0.9; t += 0.15) { const b = T.lerpAt(L.k, p.s + vx * t); if (Math.abs(b) > Math.abs(B)) B = b; } const cn = clamp((Math.abs(B) * v2 / am - LA.b0) / (LA.b1 - LA.b0), 0, 1); // cn: 0 직선 ~ 1 코너
      let tl = T.lerpAt(L.lat, p.s + ls) + e + st * LA.x * (1 - cn), near = false; if (c.cars) for (const o of c.cars) { const g = ((o.s - p.s) % T.L + T.L * 1.5) % T.L - T.L / 2, d = p.lat - o.lat; if (Math.abs(g) < 10 && Math.abs(d) < 5) { near = true; if (Math.abs(g) < S.half.l + o.len / 2 + 1.5) { const r = o.lat + Math.sign(d) * (S.half.w + o.wid / 2 + 0.45); tl = d > 0 ? Math.max(tl, r) : Math.min(tl, r); } } } // 나란히 달릴 때는 간격을 둔다
      if (!near) tl -= clamp(e * LA.pull, -LA.m, LA.m); const q = T.point(p.s + ls, clamp(tl, -m, m), c.q || (c.q = {}));
      const a = wrap(Math.atan2(q.x - v.x, q.z - v.z) - v.h), k = 2 * Math.sin(clamp(a, -1.2, 1.2)) / ls, use = Math.min(1, Math.abs(k) * v2 / am);
      v.lx = clamp(-(Math.atan((S.a + S.b) * k) + k * v2 * 0.0011 * (1 + use * use * 2) + clamp(Math.atan2(v.vy, vx), -0.5, 0.5) * 0.25) / DEG * S.ratio, -lock, lock);
      g = 1 - cn * (1 - clamp(st * Math.sign(B) / LA.st, 0, 1)); if (v.offCount > 2) g *= 0.6;
      const u = Math.hypot(vx, v.vy) * Math.sin(wrap(v.h - p.h) + Math.atan2(v.vy, vx)), kr = T.lerpAt(T.o.k, p.s + vx * LA.t / 2) * v2, y = p.lat + u * LA.t + (vx * v.r - kr) * LA.t * LA.t / 2; ex = clamp((Math.abs(y) - m) / 1.5, 0, 1) * (v.dft > 0 && (st > 0 ? v.tl : v.tr) > 0.2 ? 1 : clamp(1 - (st * Math.sign(y) - 0.1) / 0.2, 0, 1));
      for (const sd of [1, -1]) if (u * sd > 0) n = Math.max(n, (u * u / (2 * Math.max(0.5, m + 0.7 - p.lat * sd)) - kr * sd) / am); // 트랙 끝에서 멈추려면 접지력의 몇 배가 필요한가
    }
  }
  c.g = clamp(g, (c.g || 0) - dt / LA.off, (c.g || 0) + dt / LA.on); c.e = clamp(ex, (c.e || 0) - dt / 0.3, (c.e || 0) + dt / 0.1); v.lw = (w + ((LA.we[v.lev] || 0) - w) * c.e) * c.g; v.le = c.e; c.n = w ? n : 0;
}

export class Driver {
  // plan: 속도 계획 v[], pace: 계획 대비 속도 배율
  constructor(track, veh, plan, pace = 1) { Object.assign(this, { T: track, v: veh, plan, pace, off: 0, want: 0, vmax: 999, p: {}, q: {}, s: 0, lat: 0, st: 0, ie: 0, stuck: 0, brake: false, t: 0, gasMax: 1 }); this.c = { hint: -1 }; }
  sync() { const p = this.T.project(this.v.x, this.v.z, this.p, this.c); this.s = p.s; this.lat = p.lat; return p; }
  aMax(v) { return gripAcc(this.v.S, this.T, v); }
  update(dt) {
    const T = this.T, v = this.v, S = v.S, p = this.sync(), vx = Math.max(v.vx, 0), L = S.a + S.b; this.t += dt;
    // 비키거나 추월할 때의 옆 이동은 천천히
    const rate = clamp(vx * 0.075, 0.2, 2.8) * dt; this.off += clamp(this.want - this.off, -rate, rate); const m = T.w / 2 - S.half.w - 0.25;
    // 바깥으로 밀리는 만큼 목표를 조금씩 안쪽으로 옮긴다 (무거운 차, 미끄러운 노면)
    const loose = T.base && T.base.loose, gap = T.lerpAt(T.line.lat, p.s) + this.off - p.lat; this.ie = vx < 12 || Math.abs(gap) > 4 ? 0 : clamp(this.ie * (1 - dt * 0.6) + gap * dt * (loose ? 0.52 : 1.3), -1.3, 1.3);
    const la = 4 + vx * 0.34, ls = p.s + la, tl = clamp(T.lerpAt(T.line.lat, ls) + this.off + this.ie, -m, m), slip = loose ? 2.2 : 1, g = T.point(ls, tl, this.q);
    const a = wrap(Math.atan2(g.x - v.x, g.z - v.z) - v.h), beta = vx > 6 ? Math.atan2(v.vy, vx) : 0, k = 2 * Math.sin(a) / la, v2 = vx * vx; // k: 목표점을 지나는 원의 곡률
    // 고속 코너의 언더스티어를 미리 보상하고, 차가 미끄러지면 가는 방향으로 핸들을 푼다
    const use = clamp(Math.abs(k) * v2 / (this.aMax(vx) + 0.1), 0, 1), d = Math.atan(L * k) + k * v2 * 0.0011 * slip * (1 + use * use * 2) + clamp(beta, -0.5, 0.5) * 0.25, lock = v.steerLock(), want = clamp(-d / DEG * S.ratio, -lock, lock), sp = 900 * dt * (S.ratio / 13); this.st += clamp(want - this.st, -sp, sp); v.steerDeg = this.st;
    // 속도: 계획 속도를 따라가되, 앞쪽 계획에 맞추려면 필요한 감속을 미리 계산해 브레이크를 밟는다
    const P = this.pace, err = Math.abs(gap); let q = P; if (err > 1.6) q *= 1 - clamp((err - 1.6) * 0.05, 0, 0.22); if (v.offCount > 1) q *= v.offCount > 3 ? 0.8 : 0.93; { const hot = Math.max(v.temp[0], v.temp[1]) - 108; if (hot > 0) q *= 1 - Math.min(0.09, hot * 0.0018); } // 앞타이어가 과열되면 아껴 달린다
    const vt = Math.min(T.lerpAt(this.plan, p.s + vx * 0.08) * q, this.vmax), am = this.aMax(vx) * (loose ? 0.9 : 0.97) + 0.6 * S.cdA * v2 / S.m, need = brakeNeed(T, this.plan, p.s, vx, q, this.vmax);
    const e = vt - v.vx, slide = Math.abs(beta) > 0.16 ? 0.5 : 1, br = need / am; let brk = br > 0.45 ? Math.min(1, Math.pow(Math.min(1.1, br * 1.04), 0.83)) : 0, gas = brk ? 0 : e > 0 ? Math.min(1, 0.35 + e / 3) * slide : clamp(0.3 + e * 0.4, 0, 0.3); if (Math.abs(wrap(v.h - p.h)) > 1.2 && vx < 8) { gas = 0.35; brk = 0; }
    v.throttle = Math.min(gas, this.gasMax); v.brake = brk; this.brake = brk > 0.05; this.vt = vt;
    if (Math.abs(v.vx) < 2 && gas > 0.2) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
  }
}
