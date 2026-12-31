// 다른 사람들: 몸, 무기, 윤곽, 쓰러짐, 발소리
import * as T from '../lib/three.module.min.js';
import { Dyn } from './dyn.js';
import { Rig } from './rig.js';
import { models, expand, PS, PY } from './models.js';
import { GUNS, gunGeo } from './guns.js';
import { gunKey } from './config.js';
import { WEAPONS, OPS } from './config.js';
import { clear, groundAt } from './map.js';
import { lin } from './fx.js';
import { face } from './face.js';
// 촘촘한 모양은 가까운 몇 명에게만 쓴다: 여럿이 몰려도 무거워지지 않게 가까운 차례를 매긴다
export const crowd = P => { for (const p of P) { const a = p.actor; if (!a) continue; let n = 0; for (const q of P) if (q.actor && q.actor !== a && q.actor.dn < a.dn) n++; a.nr = n; } };
const geo = {}; export const charGeo = (op, l) => geo[op + l] ||= Object.assign(expand(models[op].lods[l], models[op].parts), { skin: { panel: () => face(op) } });
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const HOLD = {}; for (const k in GUNS) HOLD[k] = GUNS[k]; const NOH = null, FR = new T.Frustum(), SP = new T.Sphere(new T.Vector3(), 1.25), M4 = new T.Matrix4(), VP = new T.Matrix4();
// 놓친 총: 옆으로 누우며 떨어져 한 번 튄다
const Q1 = new T.Quaternion(), S1 = new T.Vector3(), UP = new T.Vector3(0, 1, 0), FW = new T.Vector3(0, 0, 1);
const drop = (M, fx, fz) => { const g = { p: new T.Vector3(), q: new T.Quaternion(), e: new T.Quaternion(), v: new T.Vector3(fx * .5 + (Math.random() - .5) * .5, .9, fz * .5 + (Math.random() - .5) * .5), t: 0 }; M.decompose(g.p, g.q, S1); const d = new T.Vector3(0, 0, -1).applyQuaternion(g.q); g.e.setFromAxisAngle(UP, Math.atan2(-d.x, -d.z) + (Math.random() - .5) * .8).multiply(Q1.setFromAxisAngle(FW, Math.random() < .5 ? 1.5 : -1.5)); return g; };
const fall = (g, M, dt) => { g.t += dt; g.v.y -= 11 * dt; g.p.addScaledVector(g.v, dt); const y = groundAt(g.p.x, g.p.z, g.p.y + .3) + .036; if (g.p.y < y) { g.p.y = y; const b = g.v.y < -1.4; g.v.multiplyScalar(b ? .45 : 0); if (b) g.v.y = Math.abs(g.v.y) * .55; } M.compose(g.p, Q1.copy(g.q).slerp(g.e, ss(0, .40, g.t)), S1.set(1, 1, 1)); };
export class Actor {
  constructor(gfx, op) {
    this.g = gfx; this.op = op; this.lod = 1; this.nr = 0; this.dn = 99; this.d = new Dyn(charGeo(op, 1), { skin: 1, ps: PS, py: PY, two: 1, fill: [.085, .083, .08], aoMin: .34 }); this.rig = new Rig(this.d.bones); this.w = new Dyn(gunGeo('pebble'), { fill: [.05, .05, .05], aoMin: .3 }); this.cur = 'pebble'; const S = gfx.scene; S.add(this.d.mesh, this.w.mesh); this.hull = this.d.addHull(); this.hull.visible = false; this.xr = this.d.addXray(); S.add(this.hull, this.xr); if (this.d.smesh) gfx.shadowScene.add(this.d.smesh, this.w.smesh);
    this.x = this.y = this.z = this.yaw = this.pitch = 0; this.cr = 0; this.sw = 0; this.sl = this.cst = 9; this.rt = 0; this.td = -1; this.flash = 0; this.vt = 0; this.vis = true; this.occ = false; this.mz = new T.Vector3(); this.show = true; this.body = new T.Matrix4(); this.gnd = (x, z, y) => groundAt(x, z, y ?? this.y, .05, .5);
  }
  setOp(op) { if (op === this.op) return; this.op = op; this.d.setGeo(charGeo(op, this.lod)); }
  setLod(l) { if (l === this.lod) return; this.lod = l; this.d.setGeo(charGeo(this.op, l)); }
  die(dx, dz, fin) { this.td = 0; this.gd = null; this.fin = fin || null; const l = Math.hypot(dx, dz) || 1; this.fx = dx / l; this.fz = dz / l; }
  alive() { this.td = -1; this.gd = null; this.d.u.uDis.value = 0; this.w.u.uDis.value = 0; }
  // s: {x,y,z,yaw,pitch,vx,vz,cr,ground,ads,reload,act,cur,enemy,reveal,ally,aim}
  update(s, dt, fx, snd) {
    const g = this.g, cam = g.cam.position, u = this.d.u; Object.assign(this, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch }); const gk = gunKey(s.cur, s.skin); if (s.cur && gk !== (this.gk || this.cur)) { this.cur = s.cur; this.gk = gk; this.w.setGeo(gunGeo(gk)); this.sw = 1; } this.sw = Math.max(0, this.sw - dt / .32); this.sl += dt; this.cst += dt; this.flash = Math.max(0, this.flash - dt * 9); this.rt = s.reload ? this.rt + dt / WEAPONS[this.cur].reload : 0; const dead = this.td >= 0; if (dead) this.td += dt;
    const dist = Math.hypot(s.x - cam.x, s.y + 1 - cam.y, s.z - cam.z);
    // 보이는지: 시야 밖이거나 벽에 완전히 가려졌으면 그리지 않는다
    this.vt -= dt; if (this.vt <= 0) { this.vt = .07 + Math.random() * .04; const dx = s.x - cam.x, dz = s.z - cam.z, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l; let v = l < 3.5; this.occ = !clear(cam.x, cam.y, cam.z, s.x, s.y + 1.3, s.z); if (!v) for (const o of [0, .75, -.75]) { for (const h of [.25, 1.1, 1.85]) if (clear(cam.x, cam.y, cam.z, s.x + px * o, s.y + h, s.z + pz * o)) { v = true; break; } if (v) break; } this.vis = v; }
    VP.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse); FR.setFromProjectionMatrix(VP); SP.center.set(s.x, s.y + .95, s.z); const inV = FR.intersectsSphere(SP), on = this.show && this.td < 2.05, x = on && !dead && inV && (s.reveal || (s.ally && this.occ)); this.on = on && inV && (this.vis || x); const dr = on && inV && this.vis; this.d.mesh.visible = dr; this.w.mesh.visible = dr && !s.empty && (!dead || this.td < 2.05); if (this.d.smesh) { const q = s.shade || on && dist < 26 && (this.vis || dist < 9); const v = q && !(s.dim > .3); this.d.smesh.visible = v; this.w.smesh.visible = v && !s.empty; }
    const R = this.rig, F = dead && this.fin, lite = !dr && !x && !(this.d.smesh && this.d.smesh.visible); this.pd = (this.pd ?? .05) + dt; if (dead || this.pd > (lite ? .04 : 0)) { const dt = this.pd; this.pd = 0; R.pose({ lite, ph: s.ph, x: s.x, y: s.y, z: s.z, gnd: this.gnd, key: this.gk || this.cur, ads: s.ads, dead: dead ? this.td + .001 : 0, lf: dead ? Math.sin(s.yaw) * this.fx + Math.cos(s.yaw) * this.fz : 0, big: this.cur === 'gravel' || this.cur === 'beacon' || this.cur === 'bolt', vx: dead ? 0 : s.vx, vz: dead ? 0 : s.vz, yaw: s.yaw, pitch: dead ? (F ? .7 * ss(0, .4, this.td) : -.55 * ss(0, .13, this.td) * (1 - ss(.18, .5, this.td)) + .10 * ss(.4, .7, this.td)) : s.pitch, cr: dead ? (F ? .25 * ss(.05, .45, this.td) : .52 * ss(.02, .24, this.td) - .42 * ss(.34, .74, this.td)) : s.cr, ground: s.ground || dead, hold: dead && this.td > .12 || s.empty ? NOH : HOLD[this.cur], aim: s.aim, act: s.act && !dead, reload: Math.min(1, this.rt), sw: this.sw, slash: this.sl < .42 ? this.sl / .42 : 0, cast: this.cst < .6 ? this.cst / .6 : 0 }, dt); } // 보이는 몸은 화면마다 다시 계산한다: 한 번이라도 거르면 디딘 발이 몸을 따라 밀린다. 보이지 않는 몸은 1초에 스물다섯 번이면 넉넉하다
    if (R.step) { const i = R.step - 1; R.step = 0; if (!dead && s.ground && Math.hypot(s.vx, s.vz) > 3.6 && s.cr < .5 && snd) snd(this, i); }
    const yw = s.yaw + (F ? F[1] * ss(.4, 2.1, this.td) : 0), c = Math.cos(yw), n = Math.sin(yw), B = this.body; B.set(c, 0, n, 0, 0, 1, 0, 0, -n, 0, c, 0, 0, 0, 0, 1); let oy = 0; if (F) { M4.makeRotationAxis(new T.Vector3(this.fz, 0, -this.fx), .42 * ss(.1, 1.2, this.td)); B.premultiply(M4); oy = F[0] * ss(.2, 1.7, this.td) + .05 * Math.sin(this.td * 5); } else if (dead) { const q = cl(this.td / .62), a = 1.42 * q * q * (1 + .06 * Math.sin(cl((this.td - .62) / .25) * 3.14)); M4.makeRotationAxis(new T.Vector3(this.fz, 0, -this.fx), a); B.premultiply(M4); oy = Math.sin(a) * .10; } B.setPosition(s.x, s.y + oy, s.z); u.uM.value.copy(B);
    const gm = R.gun.m, go = R.gun.o; M4.set(gm[0], gm[1], gm[2], go[0], gm[3], gm[4], gm[5], go[1], gm[6], gm[7], gm[8], go[2], 0, 0, 0, 1); const WM = this.w.u.uM.value; if (dead && this.td > .09 && !this.gd) this.gd = drop(WM, this.fx, this.fz); if (this.gd) fall(this.gd, WM, dt); else WM.multiplyMatrices(B, M4); this.mz.set(...GUNS[this.cur].muzzle).applyMatrix4(this.w.u.uM.value);
    if (dead) { const k = F ? ss(F[2], F[3], this.td) : ss(.75, 2.0, this.td); u.uDis.value = k * 1.02; this.w.u.uDis.value = k * 1.02; if (fx && k > 0 && k < 1 && Math.random() < dt * 34 * fx.k) { const r = Math.random() * 1.5; fx.p({ x: s.x + this.fx * r + (Math.random() - .5) * .5, y: s.y + (F ? oy + Math.random() * 1.7 : .15), z: s.z + this.fz * r + (Math.random() - .5) * .5, vy: .5 + Math.random() * .7, k: Math.random() < .4 ? 2 : 0, add: Math.random() < .4 ? 0 : 1, s0: .05, s1: .16, life: .9, c: [.8, 1.25, 1.35], a: .4 }); } }
    else { const v = -(s.dim || 0); u.uDis.value = this.w.u.uDis.value = v; } this.hull.visible = dr && !!s.enemy && !s.dim && !dead && dist < 60; this.xr.visible = !!x; this.dn = dr ? dist - (this.lod ? 0 : .6) : 99; this.setLod(!dr || this.nr >= g.q.near || dist > (g.q.low ? 8 : 16) * (g.q.post ? 1.3 : 1) ? 1 : 0); if (!this.d.mesh.visible && !x) return;
    this.d.light(s.x, s.y + 1, s.z, dt, g.world && g.world.zones); this.w.u.uAmb.value.forEach((a, i) => a.copy(u.uAmb.value[i])); this.w.u.uSv.value = u.uSv.value; this.w.u.uZi.value = u.uZi.value;
    if (s.enemy) u.uRim.value.set(1.5, .20, .08, dead ? 0 : .62); else if (s.ally) u.uRim.value.set(.10, .62, .58, .42); else u.uRim.value.set(0, 0, 0, 0); if (x && !s.enemy) u.uRim.value.set(.08, .46, .44, .42); u.uGlowC.value.set(1.4, 1.2, .9, this.flash * .7); if (fx && dr) fx.blob(s.x + (dead ? this.fx * .7 * cl(this.td) : 0), groundAt(s.x, s.z, s.y + .2) + .01, s.z + (dead ? this.fz * .7 * cl(this.td) : 0), (g.q.shadow ? .42 : .62) * (1 - (s.dim || 0)) * (dead ? 1 - ss(.8, 1.9, this.td) : 1) * cl(1 - (s.y - groundAt(s.x, s.z, s.y + .2)) * .8), dead ? .75 : .5);
  }
  // 쓰지 않는 동안 치워 둔다
  hide() { this.show = this.on = false; this.dn = 99; for (const m of [this.d.mesh, this.w.mesh, this.hull, this.xr, this.d.smesh, this.w.smesh]) if (m) m.visible = false; }
  dispose() { const S = this.g.scene; S.remove(this.d.mesh, this.w.mesh, this.hull, this.xr); if (this.d.smesh) this.g.shadowScene.remove(this.d.smesh, this.w.smesh); this.d.dispose(); this.w.dispose(); }
}
export { lin, OPS };
