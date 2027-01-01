// 첫 화면과 대기실 뒤에 서 있는 요원들
import * as T from '../lib/three.module.min.js';
import { Actor } from './actors.js';
import { OP_IDS } from './config.js';
import { CUE } from './finish.js';
import { Dyn } from './dyn.js';
import { gunGeo } from './guns.js';
import { PACK } from './skin/index.js';
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
// 여덟 사람이 선 자리와 카메라. c: 카메라, l: 바라보는 곳
export const SPOT = { x: 36.1, z: 31.4, yaw: Math.PI }; // 정자 마당, 병풍 앞
const STILL = { dyaw: 0, dpitch: 0, speed: 0, mx: 0, mz: 0, vy: 0, ground: true, land: 0, jump: 0, ads: false, reload: 0, act: null, crouch: 0, slide: 0, hidden: false };
// 앞줄 넷과 뒷줄 넷. 뒷줄은 앞사람 사이로 보인다
const LINE = [[-1.42, .42, .28, 'ripple'], [-.48, .10, .10, 'swell'], [.50, .14, -.12, 'dawn'], [1.46, .46, -.32, 'rapids'], [-2.02, -1.02, .30, 'swell'], [-.98, -1.22, .12, 'gravel'], [.02, -1.34, .0, 'bolt'], [1.02, -1.18, -.16, 'dawn']];
export class Stage {
  constructor(gfx, fx) { this.g = gfx; this.fx = fx; this.A = {}; OP_IDS.forEach((op, i) => { const a = new Actor(gfx, op); a.l = LINE[i]; this.A[op] = a; }); this.mode = 'home'; this.sel = 'haena'; this.k = 0; this.t = 0; this.turn = 0; this.px = this.py = 0; this.c = null; this.on = true; }
  show(v) { this.on = v; for (const a of Object.values(this.A)) { a.show = v; if (!v) { if (this.G3) this.G3.mesh.visible = false; a.d.mesh.visible = a.w.mesh.visible = a.xr.visible = a.hull.visible = false; if (a.d.smesh) a.d.smesh.visible = a.w.smesh.visible = false; } } if (v) this.fx.clear(); }
  set(mode, sel) { this.mode = mode; if (sel && sel !== this.sel) { this.sel = sel; this.turn = .9; } }
  // 배낭: 고른 총이 떠서 천천히 돈다. 끌면 돌아간다
  pick(key) { if (this.gk === key) return; this.gk = key; const g = gunGeo(key); if (!this.G3) { this.G3 = new Dyn(g, { two: 1, fill: [.20, .19, .18], aoMin: .3, cast: false }); this.G3.mesh.frustumCulled = false; this.g.scene.add(this.G3.mesh); } else this.G3.setGeo(g); g.computeBoundingBox(); const b = g.boundingBox; this.gc = [(b.max.x + b.min.x) / 2, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2]; this.gl = (b.max.z - b.min.z) / 2; this.gh = (b.max.y - b.min.y) / 2; this.G3.box = [b.min.z, b.max.z]; this.in = 0; this.hot = 0; this.gy = this.gx = this.vy = 0; this.zt = 1; this.hv = null; }
  drag(dx, dy) { this.vy = dx * 5.5; this.gy += dx * 5.5; const m = this.big ? 1.45 : .9; this.gx = cl(this.gx + dy * 3, -m, m); this.idle = 0; }
  // 자세히 보기(PC): 총 하나만 크게 놓는다. 휠로 확대하면 마우스를 따라 둘러본다
  see(v) { this.big = v; this.zt = 1; this.hv = null; this.gy = this.gx = this.vy = 0; }
  zoom(d) { this.zt = cl((this.zt || 1) * Math.pow(1.2, -d), 1, 3); this.idle = 0; }
  // 손에 들고 보기: 경기에서 Y를 누른 것과 같은 모습
  hold(vm, w, skin, op, card, end) { vm.look.stop(2); vm.setOp(op); vm.setGun(w, 1, { [w]: skin }); vm.eq = 1; vm.dr = 9; this.aim(); for (let i = 0; i < 12; i++) vm.update(1 / 60, STILL); vm.inspect(card); this.hv = vm; this.he = end; }
  aim() { const g = this.g, a = g.cw / g.ch; g.setCam(SPOT.x - 1.1, 1.62, SPOT.z + 5.2, -.10, -.02, 0, cl(2 * Math.atan(Math.tan(51.5 * Math.PI / 180) / a) * 57.2958, 46, 74)); }
  gone(dt) { for (const q of Object.values(this.A)) { q.show = false; q.update({ x: SPOT.x, y: 0, z: SPOT.z, yaw: 0, pitch: 0, vx: 0, vz: 0, cr: 0, ground: true, cur: 'swell', ally: false, enemy: false, aim: 0 }, dt, this.fx, null); } }
  inHand(dt) {
    const g = this.g, f = this.fx, v = this.hv, S = SPOT, m = g.mOut; this.t += dt; f.tick(dt); f.M.n = 0; this.gone(dt); this.aim(); v.update(dt, STILL); f.steady('key', S.x + 1.2, 2.7, S.z + 5.6, 8, [2.4, 1.8, 1.3]); f.update(dt); g.viewOn = true; if (m) { m.uniforms.uHurt.value = 0; m.uniforms.uSat.value = 1; } g.render(dt); g.viewOn = false; if (!v.look.on) { const e = this.he; this.hv = this.he = null; this.in = 0; e && e(); }
  }
  flash(n) { this.hot = .5 + n * .22; }
  showGun(dt) {
    const g = this.g, f = this.fx, S = SPOT, d = this.G3, asp = g.cw / g.ch, tall = asp < 1; this.t += dt; const t = this.t; f.tick(dt); f.M.n = 0; this.gone(dt); const big = this.big ? 1 : 0, B = this.bk = (this.bk || 0) + (big - (this.bk || 0)) * Math.min(1, dt * 6); this.z = (this.z || 1) + ((this.zt || 1) - (this.z || 1)) * Math.min(1, dt * 9);
    this.in = Math.min(1, this.in + dt / .55); const e = 1 - (1 - this.in) ** 3, hold = this.held; if (!hold) { this.gy += this.vy * dt * 6; this.vy *= Math.exp(-dt * 4); this.idle = (this.idle || 0) + dt; if (big) { if (this.idle > 1.6) this.gy += dt * .34 / this.z; } else if (this.idle > 2.5) { const k = 1 - Math.exp(-dt * 1.6); this.gy += (Math.round(this.gy / 6.2832) * 6.2832 - this.gy) * k; this.gx -= this.gx * k; } } this.hot = Math.max(0, this.hot - dt * .8);
    const mx = (a, b) => a + (b - a) * B, h = Math.tan(30 * Math.PI / 360), L = this.gl * .62 + .17, D = mx(Math.max(L / (h * asp * (tall ? .80 : .50)), (this.gh * .6 + .06) / (h * (tall ? .26 : .30))), Math.max((this.gl + .05) / (h * asp * .80), (this.gh + .04) / (h * .52))), fov = Math.atan(h / this.z) * 360 / Math.PI, P0 = this.ptr || [0, 0], pz = (1 - 1 / this.z) * .9; if (!hold) { this.ox = (this.ox || 0) + (P0[0] * pz - (this.ox || 0)) * Math.min(1, dt * 7); this.oy = (this.oy || 0) + (P0[1] * pz - (this.oy || 0)) * Math.min(1, dt * 7); } const nx = mx(tall ? 0 : .36, 0) - this.ox, ny = mx(tall ? .26 : .16, .10) + this.oy, cx = S.x, cz = S.z + .8 + D, cy = 1.62; g.setCam(cx, cy, cz, nx * h * asp, -.05 - ny * h, 0, fov);
    const yaw = Math.PI / 2 + Math.sin(t * .55) * .42 * (1 - B) + this.gy + (1 - e) * 1.6, pit = this.gx + Math.sin(t * .8) * .03 * (1 - B), y = cy - .05 * D + Math.sin(t * 1.3) * .006 * D - (1 - e) * .05 * D, M = d.u.uM.value, c = this.gc; M.makeRotationFromEuler(new T.Euler(pit * Math.cos(yaw), yaw, pit * Math.sin(yaw), 'YXZ')); const T0 = new T.Matrix4().makeTranslation(-c[0], -c[1], -c[2]); M.multiply(T0); M.elements[12] += S.x; M.elements[13] += y; M.elements[14] += S.z + .8;
    const P = PACK[this.gk], G = P ? P.glow : [1, .8, .5], n = .35 + this.hot * 1.8; d.y0 = 1; d.light(S.x, 1.7, S.z + 1.2, dt, g.world && g.world.zones); d.u.uGlow.value = .5 + this.hot * 2.2; d.u.uGlowC.value.set(...G, .008 + this.hot * .05); { const q = (t * .30) % 1, b = this.G3.box; d.u.uSwp.value.set(b ? b[1] + (b[0] - b[1]) * q * 1.5 : 0, .07, B * (P ? 1.1 : .7) * (q < .8 ? 1 : 0), 0); d.u.uSwpC.value.set(...G); } d.mesh.visible = true; f.steady('key', S.x + 1.0, 2.7, S.z + 2.3, 7, [2.6, 2.0, 1.5]); f.steady('rim', S.x - 1.2, 2.0, S.z - .3, 5, [G[0] * n * 2.4, G[1] * n * 2.4, G[2] * n * 2.4]);
    f.update(dt); g.viewOn = false; const m = g.mOut; if (m) { m.uniforms.uHurt.value = 0; m.uniforms.uSat.value = 1; } g.render(dt);
  }
  // 배낭에서 마지막 처치 연출을 미리 본다
  demo(end, key) { this.dm = { t: 0, end, key }; for (const q of Object.values(this.A)) q.alive(); this.fx.clear(); }
  undemo() { if (!this.dm) return; this.dm = null; for (const q of Object.values(this.A)) q.alive(); this.fx.clear(); }
  play(dt) {
    const g = this.g, f = this.fx, m = this.dm, S = SPOT, asp = g.cw / g.ch, z = S.z + .9, a = m.t; m.t += dt; f.tick(dt); const up = cl((a - .9) / 1.4), u = up * up * (3 - 2 * up), D = asp < 1 ? 9.4 : 7.6, cy = 1.5 + u * .5, fov = asp < 1 ? 62 : 56; g.setCam(S.x + Math.sin(a * .25) * 1.0, cy, z + D, Math.sin(a * .25) * .12, Math.atan2(1.3 + u * 2.3 - cy, D), 0, fov); f.M.n = 0;
    if (a < .35 && m.t >= .35) { if (!f.fin.ready(m.key) || (m.wait && m.wait())) m.t = a; else { this.A.doyun.die(0, -1, CUE[m.key].body); f.fin.start(S.x, 0, z, m.key); m.go = 1; m.snd && m.snd(); } }
    for (const [op, q] of Object.entries(this.A)) { q.show = op === 'doyun'; q.update({ x: S.x, y: 0, z, yaw: S.yaw, pitch: 0, vx: 0, vz: 0, cr: 0, ground: true, cur: 'swell', ally: false, enemy: false, aim: 0 }, dt, f, null); }
    f.steady('key', S.x + 2.6, 2.7, S.z + 3.0, 9, [2.4, 1.7, 1.1]); f.update(dt); g.viewOn = false; g.render(dt); if (m.t > CUE[m.key].life + .65) { const e = m.end; this.undemo(); e && e(); }
  }
  frame(dt) {
    if (this.G3) this.G3.mesh.visible = false; if (this.on && this.dm) { this.play(dt); return; } if (!this.on) return; if (this.mode === 'box') { if (this.bx) this.bx.frame(dt); return; } if (this.mode === 'bag' && this.gk) { if (this.hv) this.inHand(dt); else this.showGun(dt); return; } const g = this.g, f = this.fx; this.t += dt; this.k += ((this.mode === 'pick' ? 1 : 0) - this.k) * Math.min(1, dt * 5); this.turn *= Math.exp(-dt * 4); f.tick(dt); const asp = g.cw / g.ch, tall = asp < 1, k = this.k, S = SPOT, t = this.t, hf = tall ? 46 : 58; const fov = cl(2 * Math.atan(Math.tan(hf * Math.PI / 360) / Math.min(asp, 2)) * 57.2958, 24, 70) * (1 - .10 * k);
    const a = this.A[this.sel], L = a.l, tx = S.x + L[0] * k, tz = S.z + L[1] * k; const mw = (26 + Math.min(350, .44 * g.cw)) / g.cw, D = (tall ? 7.0 : 6.75) * (1 - k) + (tall ? 4.6 : 3.7) * k, nx = tall ? 0 : (mw - .025) * (1 - k), ny = tall ? .13 * (1 - k) + .40 * k : -.02; const h = Math.tan(fov * Math.PI / 360); this.px += (((this.ptr || [0, 0])[0]) - this.px) * Math.min(1, dt * 3); this.py += (((this.ptr || [0, 0])[1]) - this.py) * Math.min(1, dt * 3);
    const cx = tx + Math.sin(t * .11) * .35 * (1 - k * .6) + this.px * .35, cz = tz + D, cy = 1.22 + Math.sin(t * .17) * .06 - this.py * .14, yaw = Math.atan2(-(tx - cx), -(tz - cz)) + Math.atan(nx * h * asp), pit = Math.atan2((tall ? .95 : 1.12) - cy, D) + Math.atan(-ny * h) * 1; g.setCam(cx, cy, cz, yaw, pit, 0, fov); f.M.n = 0;
    for (const [op, q] of Object.entries(this.A)) { const l = q.l, me = op === this.sel; q.show = k < .5 || me; q.update({ x: S.x + l[0], y: 0, z: S.z + l[1], yaw: S.yaw + l[2] * (1 - (me ? k : 0)) + (me ? this.turn + Math.sin(t * .5) * .12 * k : 0), pitch: -.05 + .03 * Math.sin(t * .7 + l[0]), vx: 0, vz: 0, cr: 0, ground: true, cur: l[3], skin: this.skin, ally: false, enemy: false, aim: 0 }, dt, f, null); q.setLod(me || l[1] > 0 || g.q.post ? 0 : 1); }
    f.steady('key', S.x + 2.6, 2.7, S.z + 3.0, 9, [3.4, 2.35, 1.5]); f.steady('rim', S.x - 2.7, 2.5, S.z - 2.0, 6.5, [.7, 1.9, 2.1]); f.update(dt); g.viewOn = false; const m = g.mOut; if (m) { m.uniforms.uHurt.value = 0; m.uniforms.uSat.value = 1; } g.render(dt);
  }
}
void wrap;
