// 이동과 총알 판정 — 사람(각자 기기)과 봇(방장 기기)이 같은 식을 쓴다
import { MOVE, SLIDE, HOP, GLIDE, WEAPONS, KICK } from './config.js';
import { groundAt, blocked, ceilAt, ray, clear, gatePush, wallPush, WALLS } from './map.js';

const endSlide = p => { p.slT = 0; p.slC = SLIDE.cd; };
// 버니합 한 번: 가려는 쪽으로 빠르기를 이어 간다. 크게 꺾으면 그만큼 잃는다. q는 박자가 맞은 정도 0~1
function leap(p, mx, mz, l, v0, sp, mul, q) {
  if (l > .3) {
    const d = v0 > .5 ? (p.vx * mx + p.vz * mz) / (v0 * l) : 1, b0 = SLIDE.air * mul, b = v0 > SLIDE.min * mul ? Math.max(v0, b0) : Math.max(v0, sp);
    let v = Math.min(HOP.top * mul, p.hop > 0 ? b + HOP.add * q * mul - HOP.drag * Math.max(0, b - b0) : Math.min(b, b0) + .3 * q); if (d < .6) v = Math.max(sp, v * Math.max(0, d));
    p.vx = mx / l * v; p.vz = mz / l * v; p.mom = v;
  } else p.mom = v0;
  p.hop = l > .3 || v0 > 2 ? (p.hop || 0) + 1 : 0; p.hopT = 0;
}
// 버니합을 하는 손: 앉기와 점프를 새로 누른 때를 모아, 언제 뛰고 박자가 얼마나 맞았는지 정한다. 한 번 누른 것은 한 번만 쓴다. 때는 모두 초
const beat = (d, w, s) => { const a = d < 0 ? 0 : 1, x = Math.abs(d); return x <= s[a] ? 1 : x > w[a] ? 0 : 1 - .85 * (x - s[a]) / (w[a] - s[a]); };
export class HopHand {
  constructor() { this.clear(); this.l = this.c0 = this.j0 = -9; }
  clear() { this.c = this.j = -9; this.w = null; this.r = null; }
  crouch(t) { this.c = this.c0 = t; }
  jump(t) { this.j = this.j0 = t; }
  land(t) { this.l = t; this.w = null; }
  // t초의 한 걸음: jump면 지금 뛰고, q가 0보다 크면 버니합
  step(t, ground) {
    const W = HOP, a = { jump: false, q: 0 };
    if (ground && this.j <= t && t - this.j < W.j[0]) { const L = t - this.l < W.j[1] ? this.l : -9, dj = L > 0 ? this.j - L : 0; this.w = { t: this.j + W.wait, L, j: this.j, dj }; this.j = -9; a.jump = true; }
    const w = this.w; if (!w) return a;
    if (this.c <= t && this.c > (w.L > 0 ? w.L - W.c[0] : w.j - W.c[1])) { const dc = this.c - (w.L > 0 ? w.L : w.j), q = beat(w.dj, W.j, W.js) * (w.L > 0 ? beat(dc, W.c, W.cs) : beat(dc, W.c, [.09, .09])); this.c = -9; this.w = null; if (q > 0) { a.q = q; this.r = { q, dc, dj: w.dj, first: !(w.L > 0) }; } }
    else if (t > w.t) this.w = null;
    return a;
  }
}
export const crTo = (slide, crouch) => slide ? SLIDE.cr : crouch ? 1 : 0; // 몸을 낮추는 정도: 0 서기, 1 앉기, 그보다 크면 미끄러지기
export function moveBody(p, mx, mz, o, dt) {
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  let sp = (o.crouch && !o.glide && !(o.hand && !p.ground) ? MOVE.crouch : o.walk ? MOVE.walk : MOVE.run) * (o.mul || 1);
  const v0 = Math.hypot(p.vx, p.vz), mul = o.mul || 1;
  if (p.slC > 0) p.slC -= dt; if (p.ground) p.mom = 0;
  if (o.hand) { // 손으로 하는 버니합: 땅에 오래 있거나, 앉기 없이 뛰었거나, 벽에 부딪히면 끊긴다
    if (p.ground) { p.gT = (p.gT || 0) + dt; p.hopT = 0; if (p.gT > HOP.j[1]) p.hop = 0; }
    else { if (p.hopT > 0 && !(o.hop > 0) && (p.hopT -= dt) <= 0) p.hop = p.mom = 0; if (p.hop > 0 && v0 < p.mom * .55) { p.hop = 0; p.mom = v0; } }
  }
  const fly = o.hand && !p.ground && (p.hop > 0 || p.hopT > 0), hop = o.hop > 0 && (p.ground ? o.jump : p.hopT > 0) && !(p.dashT > 0); // 앉기와 점프가 착지에 맞은 순간
  if (hop) { if (p.slT > 0) endSlide(p); leap(p, mx, mz, Math.min(1, len), v0, sp, mul, o.hop); }
  else if (p.slT > 0 && (p.dashT > 0 || (!o.crouch && !o.jump) || (o.glide && len <= .3))) endSlide(p);
  else if (p.slT > 0 && !p.ground) { endSlide(p); p.mom = Math.min(v0, SLIDE.air); }
  else if (o.slide && p.ground && !(p.slT > 0) && (o.glide || o.hand && p.gT < HOP.wait || !(p.slC > 0)) && !(p.dashT > 0) && !o.walk && len > .3 && v0 > SLIDE.min * mul) { p.slT = SLIDE.t + (o.hand && p.gT < HOP.wait ? HOP.wait : 0); p.slV = Math.max(Math.min(v0, o.hand ? HOP.top : 8.9), SLIDE.v * Math.min(1, mul)); p.slX = p.vx / v0; p.slZ = p.vz / v0; p.slid = true; }
  if (!p.ground && p.mom > 0) { if (!fly) p.mom -= 1.4 * dt; sp = Math.max(sp, fly ? p.mom : Math.min(p.mom, v0)); }
  if (hop) { /* 위에서 정했다 */ }
  else if (p.slT > 0) { if (o.glide) { p.slT = SLIDE.t; p.slV = Math.min(GLIDE.max * mul, p.slV + GLIDE.gain * dt); } else p.slT -= dt; const tr = o.glide ? GLIDE.turn : SLIDE.turn; if (len > .3) { const a = Math.atan2(p.slX * mz - p.slZ * mx, p.slX * mx + p.slZ * mz), q = Math.max(-1, Math.min(1, a / (tr * dt))) * tr * dt * (Math.abs(a) < 2 ? 1 : 0), c = Math.cos(q), s = Math.sin(q), x = p.slX * c - p.slZ * s; p.slZ = p.slX * s + p.slZ * c; p.slX = x; } const k = SLIDE.out + (p.slV - SLIDE.out) * Math.pow(Math.min(1, Math.max(0, p.slT) / SLIDE.t), .7); p.vx = p.slX * k; p.vz = p.slZ * k; if (p.slT <= 0) endSlide(p); }
  else if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dashX; p.vz = p.dashZ; if (p.vy < 0) p.vy = 0; }
  else {
    // 누르면 곧바로 제 빠르기, 떼면 곧바로 멈춘다. 공중에서는 누를 때만 조금씩 바뀐다
    const go = len > .01, wx = go ? mx * sp : 0, wz = go ? mz * sp : 0, dx = wx - p.vx, dz = wz - p.vz, d = Math.hypot(dx, dz), ac = !p.ground ? go ? fly ? HOP.air : MOVE.airAccel : 0 : !go ? MOVE.stop : o.hand && p.gT < HOP.wait && v0 > sp ? HOP.slip : MOVE.accel + (p.vx * wx + p.vz * wz < 0 ? MOVE.stop : 0);
    if (d > 0) { const a = Math.min(d, ac * dt); p.vx += dx / d * a; p.vz += dz / d * a; }
  }
  if (o.jump && p.ground) { p.vy = MOVE.jump; p.ground = false; p.jumped = true; if (p.slT > 0) { p.mom = Math.min(Math.hypot(p.vx, p.vz), SLIDE.air); endSlide(p); if (o.hand) p.hop = 0; } else if (o.hand && !hop) { p.mom = Math.hypot(p.vx, p.vz); p.hopT = HOP.wait; } }
  p.vy -= MOVE.g * dt;
  const h = o.crouch ? MOVE.hc : MOVE.h, r = MOVE.r, in0 = !p.ground && blocked(p.x, p.z, p.y, h, r, .18), st = p.ground || in0 && in0.dir ? MOVE.step : .18; // 공중에서 비탈 옆구리에 걸치면 걸어 오르는 높이로 풀어 준다
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vz)) * dt / .16)), q = dt / n;
  for (let i = 0; i < n; i++) {
    const nx = p.x + p.vx * q; if (!blocked(nx, p.z, p.y, h, r, st)) p.x = nx; else { p.vx = 0; p.bump = 1; }
    const nz = p.z + p.vz * q; if (!blocked(p.x, nz, p.y, h, r, st)) p.z = nz; else { p.vz = 0; p.bump = 1; }
    if (WALLS.length && wallPush(p, r, h, st)) p.bump = 1;
    if (o.area) { const a = o.area; p.x = Math.min(Math.max(p.x, a.x0 + r), a.x1 - r); p.z = Math.min(Math.max(p.z, a.z0 + r), a.z1 - r); }
  }
  gatePush(p, r);
  if (p.slT > 0 && Math.hypot(p.vx, p.vz) < 2.4) endSlide(p); // 벽에 정면으로 부딪히면 멈춘다
  const g = groundAt(p.x, p.z, p.y, r * .8, st); let ny = p.y + p.vy * dt; p.land = 0;
  if (p.vy > 0) { const c = ceilAt(p.x, p.z, p.y + h - .1, r * .8); if (ny + h > c) { ny = c - h; p.vy = 0; } }
  if (ny <= g || (p.ground && p.vy <= 0 && ny - g < .42)) { if (!p.ground) { p.land = -p.vy; p.gT = 0; } ny = g; p.vy = 0; p.ground = true; } else p.ground = false;
  p.y = ny;
}

// 몸통 판정: 머리(구), 몸통·다리(원기둥)
const sphere = (ox, oy, oz, dx, dy, dz, x, y, z, r) => { const a = ox - x, b = oy - y, c = oz - z, B = a * dx + b * dy + c * dz, C = a * a + b * b + c * c - r * r, q = B * B - C; if (q < 0) return -1; const t = -B - Math.sqrt(q); return t > 0 ? t : -1; };
const cyl = (ox, oy, oz, dx, dy, dz, x, z, y0, y1, r) => {
  const a = ox - x, c = oz - z, A = dx * dx + dz * dz, B = a * dx + c * dz, C = a * a + c * c - r * r; let t;
  if (A < 1e-9) { if (C > 0) return -1; t = 0; } else { const q = B * B - A * C; if (q < 0) return -1; t = (-B - Math.sqrt(q)) / A; }
  if (t < 0) return -1; const y = oy + dy * t; if (y >= y0 && y <= y1) return t;
  if (Math.abs(dy) > 1e-6) { const s = ((dy > 0 ? y0 : y1) - oy) / dy, u = a + dx * s, w = c + dz * s; if (s > 0 && u * u + w * w <= r * r) return s; } return -1; };
export function hitBody(p, ox, oy, oz, dx, dy, dz) {
  const k = p.cr || 0, y = p.y, fx = -Math.sin(p.yaw) * (.06 + .1 * k), fz = -Math.cos(p.yaw) * (.06 + .1 * k);
  const head = 1.62 - .42 * k, chest = 1.46 - .41 * k, hip = .84 - .32 * k; let best = -1, part = '';
  let t = sphere(ox, oy, oz, dx, dy, dz, p.x + fx, y + head, p.z + fz, .155); if (t > 0) { best = t; part = 'head'; }
  t = cyl(ox, oy, oz, dx, dy, dz, p.x + fx * .5, p.z + fz * .5, y + hip, y + chest, .27); if (t > 0 && (best < 0 || t < best)) { best = t; part = 'body'; }
  t = cyl(ox, oy, oz, dx, dy, dz, p.x, p.z, y + .02, y + hip, .21 + .05 * k); if (t > 0 && (best < 0 || t < best)) { best = t; part = 'leg'; }
  return best > 0 ? { t: best, part } : null;
}
// 한 발: 벽(얇은 나무는 관통)과 사람 판정
export function trace(list, self, ox, oy, oz, dx, dy, dz, w, max = 130) {
  let base = 0, skip = null, mul = 1, x = ox, y = oy, z = oz; const marks = [];
  for (let k = 0; k < 3; k++) {
    const h = ray(x, y, z, dx, dy, dz, max - base, skip), wall = h ? h.t : max - base; let bp = null, bh = null;
    for (const p of list) { if (p === self || !p.alive || (self && p.id === self.id)) continue; const b = hitBody(p, x, y, z, dx, dy, dz); if (b && b.t < wall && (!bh || b.t < bh.t)) { bh = b; bp = p; } }
    if (bp) return { p: bp, part: bh.part, d: base + bh.t, mul, marks, x: x + dx * bh.t, y: y + dy * bh.t, z: z + dz * bh.t };
    const px = x + dx * wall, py = y + dy * wall, pz = z + dz * wall;
    if (h) marks.push({ x: px, y: py, z: pz, nx: h.nx, ny: h.ny, nz: h.nz, m: h.s.mat });
    if (h && h.s.thin && w.pen && k < 2) { skip = h.s; const s = h.s; let out = 0; for (let q = .1; q < 3; q += .1) { const a = px + dx * q, b = py + dy * q, c = pz + dz * q; if (a < s.x0 || a > s.x1 || b < s.y0 || b > s.y1 || c < s.z0 || c > s.z1) { out = q; break; } } if (out > 0 && out < 1.9) { mul *= Math.max(.35, .8 - out * .28); x = px + dx * out; y = py + dy * out; z = pz + dz * out; base += wall + out; continue; } }
    return { p: null, d: base + wall, mul, marks, x: px, y: py, z: pz };
  }
  return { p: null, d: base, mul, marks, x, y, z };
}
// falloff: [넘는 거리, 피해 배수, 그 거리의 머리 배수(없으면 head)]
export function damageOf(w, part, dist, mul = 1) { let d = w.dmg, hd = w.head; if (w.falloff) for (const [r, m, q] of w.falloff) if (dist > r) { d = w.dmg * m; hd = q || w.head; } return d * (part === 'head' ? hd || 1 : part === 'leg' ? w.leg || 1 : 1) * mul; }

// 연사 반동: 위로 오르다가 좌우로 흔들린다 (라디안)
export function recoil(w, heat, k = { up: 1, side: 1 }) { const c = (w.climb || 0) * Math.PI / 180; return { p: k.up * c * (1 - Math.exp(-heat / 4.2)) * (heat > .5 ? 1 : 0), y: heat > 4 ? k.side * Math.sin((heat - 4) * .52) * c * .32 * Math.min(1, (heat - 4) / 5) : 0 }; }
export function spreadOf(w, p) { if (p.sure) return w.pellets ? w.spread * (p.ads ? .72 : 1) : 0; const v = Math.hypot(p.vx, p.vz); let s = p.ads && w.ads !== undefined ? w.ads : w.spread * (p.ads ? .72 : 1); s *= p.crouch ? .82 : 1; const m = Math.max(0, Math.min(1, (v - 1.6) / 3.4)); s += (w.run || 0) * m * (p.slT > 0 ? .45 : 1) * (w.kind === 'smg' ? .8 : 1); if (!p.ground) s += p.op === 'raon' && !p.noT ? .024 : .07; return s + (!w.auto ? 0 : p.bot ? Math.min(.02, (p.heat || 0) * .0011) : Math.min(KICK.cap, (p.heat || 0) * KICK.bloom)); }
export function cone(dx, dy, dz, s) { const a = Math.random() * 6.2832, r = s * Math.sqrt(Math.random()), up = Math.abs(dy) < .95 ? [0, 1, 0] : [1, 0, 0]; let rx = dy * up[2] - dz * up[1], ry = dz * up[0] - dx * up[2], rz = dx * up[1] - dy * up[0]; const l = Math.hypot(rx, ry, rz); rx /= l; ry /= l; rz /= l; const ux = ry * dz - rz * dy, uy = rz * dx - rx * dz, uz = rx * dy - ry * dx, c = Math.cos(a) * r, e = Math.sin(a) * r; const x = dx + rx * c + ux * e, y = dy + ry * c + uy * e, z = dz + rz * c + uz * e, m = Math.hypot(x, y, z); return [x / m, y / m, z / m]; }
export const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const eyeOf = p => p.y + MOVE.eye + (MOVE.eyeC - MOVE.eye) * (p.cr || 0);
// 스킬이 놓일 자리: 규칙과 미리 보기가 같은 식을 쓴다
// 바라보는 곳의 바닥 [x, y, z]
export function aimSpot(x, ey, z, d, max, gap = .5) { const h = ray(x, ey, z, ...d, max), t = h ? Math.max(0, h.t - gap) : max, X = x + d[0] * t, Z = z + d[2] * t; return [X, groundAt(X, Z, Math.max(0, ey + d[1] * t) + .7), Z]; }
// 철벽 한 장: 바라보는 쪽 앞 바닥. 막힌 곳이면 조금씩 당긴다. 세울 데가 없으면 null
export function plateSpot(x, y, z, ey, d, far) {
  const l = Math.hypot(d[0], d[2]) || 1, fx = d[0] / l, fz = d[2] / l, h = ray(x, ey, z, ...d, 14), m = Math.min(far, h ? h.t * l - .3 : far);
  for (let t = Math.max(1.4, m); t > 1.1; t -= .35) { const X = x + fx * t, Z = z + fz * t; if (!clear(x, y + .7, z, X, y + .7, Z)) continue; const g = groundAt(X, Z, y + 1); if (Math.abs(g - y) > 1.6 || blocked(X, Z, g, 1.2, .16)) continue; return { x: X, y: g, z: Z, yaw: Math.atan2(-fx, -fz) }; }
  return null;
}
// 철옹성: 둘레 여섯 장. 막힌 자리는 건너뛴다
export function fortSpots(x, y, z, yaw, r, n) { const L = []; for (let i = 0; i < n; i++) { const a = yaw + i * 6.28319 / n, X = x - Math.sin(a) * r, Z = z - Math.cos(a) * r, g = groundAt(X, Z, y + 1); if (Math.abs(g - y) > 1.6 || blocked(X, Z, g, 1.2, .16) || !clear(x, y + 1.6, z, X, g + 1.6, Z)) continue; L.push({ x: X, y: g, z: Z, yaw: a }); } return L; }
export { WEAPONS };
