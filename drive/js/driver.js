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

// 드리프트 도우미: 앞쪽 길을 따라가려면 구심력이 얼마나 필요한지(need, + 왼쪽, 1 = 접지 한계), 코너에 맞는 속도의 몇 배인지(over), 1초 앞까지 왼쪽·오른쪽으로 얼마나 휘는지(tl, tr)를 차에 알려 준다
export function driftAid(T, v, c) {
  if (!(v.dft > 0 || v.slide) || !T.plan) { v.need = v.over = v.tl = v.tr = 0; return; }
  const p = T.project(v.x, v.z, c.p || (c.p = {}), c), sp = Math.hypot(v.vx, v.vy), la = 5 + sp * 0.55, g = T.point(p.s + la, T.lerpAt(T.line.lat, p.s + la) * 0.6, c.q || (c.q = {})), a = wrap(Math.atan2(g.x - v.x, g.z - v.z) - v.h - Math.atan2(v.vy, Math.max(v.vx, 0.1)));
  const am = gripAcc(v.S, T, sp), k2 = sp * sp / am; let l = 0, r = 0; for (let t = 0; t < 1.1; t += 0.2) { const k = T.lerpAt(T.o.k, p.s + sp * t); if (k > l) l = k; else if (-k > r) r = -k; } v.tl = l * k2; v.tr = r * k2;
  v.need = 2 * Math.sin(clamp(a, -1.2, 1.2)) / la * k2; v.over = sp / (T.lerpAt(T.plan.v, p.s + sp * 0.3) * 0.96);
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
