// 첫 화면과 대기실 뒤에 서 있는 요원들
import { Actor } from './actors.js';
import { OP_IDS } from './config.js';
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, wrap = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
// 네 사람이 선 자리와 카메라. c: 카메라, l: 바라보는 곳
export const SPOT = { x: 36.1, z: 31.4, yaw: Math.PI }; // 정자 마당, 병풍 앞
const LINE = [[-1.38, .32, .30, 'ripple'], [-.46, -.34, .10, 'swell'], [.50, -.14, -.12, 'dawn'], [1.42, .40, -.34, 'rapids']];
export class Stage {
  constructor(gfx, fx) { this.g = gfx; this.fx = fx; this.A = {}; OP_IDS.forEach((op, i) => { const a = new Actor(gfx, op); a.l = LINE[i]; this.A[op] = a; }); this.mode = 'home'; this.sel = 'haena'; this.k = 0; this.t = 0; this.turn = 0; this.px = this.py = 0; this.c = null; this.on = true; }
  show(v) { this.on = v; for (const a of Object.values(this.A)) { a.show = v; if (!v) { a.d.mesh.visible = a.w.mesh.visible = a.xr.visible = a.hull.visible = false; if (a.d.smesh) a.d.smesh.visible = a.w.smesh.visible = false; } } if (v) this.fx.clear(); }
  set(mode, sel) { this.mode = mode; if (sel && sel !== this.sel) { this.sel = sel; this.turn = .9; } }
  // 배낭에서 마지막 처치 연출을 미리 본다
  demo(end) { this.dm = { t: 0, end }; for (const q of Object.values(this.A)) q.alive(); this.fx.clear(); }
  undemo() { if (!this.dm) return; this.dm = null; for (const q of Object.values(this.A)) q.alive(); this.fx.clear(); }
  play(dt) {
    const g = this.g, f = this.fx, m = this.dm, S = SPOT, asp = g.cw / g.ch, z = S.z + .9, a = m.t; m.t += dt; f.tick(dt); const up = cl((a - .9) / 1.4), u = up * up * (3 - 2 * up), D = asp < 1 ? 9.4 : 7.6, cy = 1.5 + u * .5, fov = asp < 1 ? 62 : 56; g.setCam(S.x + Math.sin(a * .25) * 1.0, cy, z + D, Math.sin(a * .25) * .12, Math.atan2(1.3 + u * 2.3 - cy, D), 0, fov); f.M.n = 0;
    if (a < .35 && m.t >= .35) { this.A.doyun.die(0, -1, true); f.fin.start(S.x, 0, z); m.go = 1; m.snd && m.snd(); }
    for (const [op, q] of Object.entries(this.A)) { q.show = op === 'doyun'; q.update({ x: S.x, y: 0, z, yaw: S.yaw, pitch: 0, vx: 0, vz: 0, cr: 0, ground: true, cur: 'swell', ally: false, enemy: false, aim: 0 }, dt, f, null); }
    f.steady('key', S.x + 2.6, 2.7, S.z + 3.0, 9, [2.4, 1.7, 1.1]); f.update(dt); g.viewOn = false; g.render(dt); if (m.t > 4.3) { const e = m.end; this.undemo(); e && e(); }
  }
  frame(dt) {
    if (this.on && this.dm) { this.play(dt); return; } if (!this.on) return; const g = this.g, f = this.fx; this.t += dt; this.k += ((this.mode === 'pick' ? 1 : 0) - this.k) * Math.min(1, dt * 5); this.turn *= Math.exp(-dt * 4); f.tick(dt); const asp = g.cw / g.ch, tall = asp < 1, k = this.k, S = SPOT, t = this.t, hf = tall ? 46 : 58; const fov = cl(2 * Math.atan(Math.tan(hf * Math.PI / 360) / Math.min(asp, 2)) * 57.2958, 24, 70) * (1 - .10 * k);
    const a = this.A[this.sel], L = a.l, tx = S.x + L[0] * k, tz = S.z + L[1] * k; const mw = (26 + Math.min(350, .44 * g.cw)) / g.cw, D = (tall ? 7.0 : 6.75) * (1 - k) + (tall ? 4.6 : 3.7) * k, nx = tall ? 0 : (mw - .025) * (1 - k), ny = tall ? .13 * (1 - k) + .40 * k : -.02; const h = Math.tan(fov * Math.PI / 360); this.px += (((this.ptr || [0, 0])[0]) - this.px) * Math.min(1, dt * 3); this.py += (((this.ptr || [0, 0])[1]) - this.py) * Math.min(1, dt * 3);
    const cx = tx + Math.sin(t * .11) * .35 * (1 - k * .6) + this.px * .35, cz = tz + D, cy = 1.22 + Math.sin(t * .17) * .06 - this.py * .14, yaw = Math.atan2(-(tx - cx), -(tz - cz)) + Math.atan(nx * h * asp), pit = Math.atan2((tall ? .95 : 1.12) - cy, D) + Math.atan(-ny * h) * 1; g.setCam(cx, cy, cz, yaw, pit, 0, fov); f.M.n = 0;
    for (const [op, q] of Object.entries(this.A)) { const l = q.l, me = op === this.sel; q.show = k < .5 || me; q.update({ x: S.x + l[0], y: 0, z: S.z + l[1], yaw: S.yaw + l[2] * (1 - (me ? k : 0)) + (me ? this.turn + Math.sin(t * .5) * .12 * k : 0), pitch: -.05 + .03 * Math.sin(t * .7 + l[0]), vx: 0, vz: 0, cr: 0, ground: true, cur: l[3], skin: this.skin, ally: false, enemy: false, aim: 0 }, dt, f, null); q.setLod(0); }
    f.steady('key', S.x + 2.6, 2.7, S.z + 3.0, 9, [3.4, 2.35, 1.5]); f.steady('rim', S.x - 2.7, 2.5, S.z - 2.0, 6.5, [.7, 1.9, 2.1]); f.update(dt); g.viewOn = false; const m = g.mOut; if (m) { m.uniforms.uHurt.value = 0; m.uniforms.uSat.value = 1; } g.render(dt);
  }
}
void wrap;
