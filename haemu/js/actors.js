// 다른 사람들: 몸, 무기, 윤곽, 쓰러짐, 발소리
import * as T from '../lib/three.module.min.js';
import { Dyn } from './dyn.js';
import { Rig } from './rig.js';
import { models, expand, PS, PY } from './models.js';
import { GUNS, gunGeo, thingGeo } from './guns.js';
import { gunKey } from './config.js';
import { WEAPONS, OPS } from './config.js';
import { clear, groundAt } from './map.js';
import { lin } from './fx.js';
import { face } from './face.js';
import { SIGN, SIGNS } from './signs.js';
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
    this.x = this.y = this.z = this.yaw = this.pitch = 0; this.cr = 0; this.sw = 0; this.sl = 9; this.cg = ''; this.ct = 0; this.full = 0; this.hk = ''; this.rt = 0; this.td = -1; this.flash = 0; this.vt = 0; this.sure = false; this.see = this.vis = true; this.occ = false; this.mz = new T.Vector3(); this.show = true; this.body = new T.Matrix4(); this.gnd = (x, z, y) => groundAt(x, z, y ?? this.y, .05, .5);
  }
  setOp(op) { if (op === this.op) return; this.op = op; this.d.setGeo(charGeo(op, this.lod)); }
  setLod(l) { if (l === this.lod) return; this.lod = l; this.d.setGeo(charGeo(this.op, l)); }
  // 스킬을 쓰는 몸짓. 경기에서는 던진 것이 이미 날아가고 있으므로 손을 떠나기 바로 앞부터, 요원함에서는 처음부터 크게(full)
  sign(id, full) { const k = SIGNS[id] || 'toss'; this.cg = k; this.full = full ? 1 : 0; this.ct = full ? 0 : Math.max(0, SIGN[k].r - .15); }
  // 왼손바닥이 있는 곳. 요원함에서 손에 쥔 것과 팔에 앉은 매를 여기에 놓는다
  palm() { const q = this.rig.lh; return q ? (this.pm ||= new T.Vector3()).set(...[0, 1, 2].map(i => q.p[i] + q.a[i] * .105 + q.b[i] * .045)).applyMatrix4(this.body) : null; }
  holds(k, dt) {
    if (!k) { if (this.h) this.h.mesh.visible = false; return; } const p = this.palm(); if (!p) return; if (!this.h) { this.h = new Dyn(thingGeo(k), { fill: [.05, .05, .05], aoMin: .25 }); this.g.scene.add(this.h.mesh); } else if (k !== this.hg) this.h.setGeo(thingGeo(k)); this.hg = k;
    const z = k === 'snare' ? .42 : k === 'bell' ? 1.1 : 1.35, h = this.h; h.u.uM.value.makeRotationFromEuler(new T.Euler(-1.5708, this.yaw, 0, 'YXZ')).scale(S1.set(z, z, z)).setPosition(p); h.y0 = 1; h.light(p.x, p.y + .2, p.z, dt, this.g.world && this.g.world.zones); h.mesh.visible = true;
  }
  die(dx, dz, fin) { this.td = 0; this.gd = null; this.fin = fin || null; const l = Math.hypot(dx, dz) || 1; this.fx = dx / l; this.fz = dz / l; }
  alive() { this.td = -1; this.gd = null; this.d.u.uDis.value = 0; this.w.u.uDis.value = 0; }
  // s: {x,y,z,yaw,pitch,vx,vz,cr,ground,ads,reload,act,cur,enemy,reveal,ally,aim}
  update(s, dt, fx, snd) {
    const g = this.g, cam = g.cam.position, u = this.d.u; Object.assign(this, { x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch }); const gk = gunKey(s.cur, s.skin); if (s.cur && gk !== (this.gk || this.cur)) { this.cur = s.cur; this.gk = gk; this.w.setGeo(gunGeo(gk)); this.sw = 1; } this.sw = Math.max(0, this.sw - dt / .32); this.sl += dt; if (this.cg) { const G = SIGN[this.cg]; if (!(G.hold && s.ice && this.ct + dt > G.hold)) this.ct += dt; if (this.ct >= G.T) this.cg = ''; } this.flash = Math.max(0, this.flash - dt * 9); this.rt = s.reload ? this.rt + dt / WEAPONS[this.cur].reload : 0; const dead = this.td >= 0; if (dead) this.td += dt;
    const dist = Math.hypot(s.x - cam.x, s.y + 1 - cam.y, s.z - cam.z);
    // 보이는지: 시야 밖이거나 벽에 완전히 가려졌으면 그리지 않는다
    this.vt -= dt; if (this.vt <= 0) { this.vt = .07 + Math.random() * .04; const dx = s.x - cam.x, dz = s.z - cam.z, l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l; let v = l < 3.5; this.occ = !clear(cam.x, cam.y, cam.z, s.x, s.y + 1.3, s.z); if (!v) for (const o of [0, .75, -.75]) { for (const h of [.25, 1.1, 1.85]) if (clear(cam.x, cam.y, cam.z, s.x + px * o, s.y + h, s.z + pz * o)) { v = true; break; } if (v) break; } this.see = v; this.vis = v || this.sure; }
    VP.multiplyMatrices(g.cam.projectionMatrix, g.cam.matrixWorldInverse); FR.setFromProjectionMatrix(VP); SP.center.set(s.x, s.y + .95, s.z); const inV = FR.intersectsSphere(SP), on = this.show && this.td < (this.fin ? this.fin.out[1] + .05 : 2.05), x = on && !dead && inV && (s.reveal || (s.ally && this.occ)); this.on = on && inV && (this.vis || x); const dr = on && inV && this.vis && !(!dead && Math.hypot(s.x - cam.x, s.z - cam.z) < .36 && cam.y > s.y + .9 && cam.y < s.y + 2.1); /* 눈이 몸속에 들어가면(허깨비가 나에게서 갈라질 때) 그리지 않는다 */ this.d.mesh.visible = dr; this.w.mesh.visible = dr && !s.empty; if (this.d.smesh) { const q = s.shade || on && dist < 26 && (this.vis || dist < 9); const v = q && !(s.dim > .3); this.d.smesh.visible = v; this.w.smesh.visible = v && !s.empty; }
    const R = this.rig, F = dead && this.fin, fl = F && F.how === 'float', st = F && F.how === 'still' && !(F.wait && this.td >= F.wait), ft = this.td - (F && F.wait || 0), lite = !dr && !x && !(this.d.smesh && this.d.smesh.visible); this.pd = (this.pd ?? .05) + dt; if (st) this.pd = 0; else if (dead || this.pd > (lite ? .04 : 0)) { const dt = this.pd; this.pd = 0; R.pose({ lite, ph: s.ph, x: s.x, y: s.y, z: s.z, gnd: this.gnd, key: this.gk || this.cur, ads: s.ads, dead: dead ? ft + .001 : 0, lf: dead ? Math.sin(s.yaw) * this.fx + Math.cos(s.yaw) * this.fz : 0, big: this.cur === 'gravel' || this.cur === 'beacon' || this.cur === 'bolt', vx: dead ? 0 : s.vx, vz: dead ? 0 : s.vz, yaw: s.yaw, pitch: dead ? (fl ? .7 * ss(0, .4, ft) : -.55 * ss(0, .13, ft) * (1 - ss(.18, .5, ft)) + .10 * ss(.4, .7, ft)) : s.pitch, cr: dead ? (fl ? .25 * ss(.05, .45, ft) : .52 * ss(.02, .24, ft) - .42 * ss(.34, .74, ft)) : s.cr, ground: s.ground || dead, hold: dead && ft > .12 || s.empty ? NOH : HOLD[this.cur], aim: s.aim, act: s.act && !dead, reload: Math.min(1, this.rt), sw: this.sw, slash: this.sl < .42 ? this.sl / .42 : 0, cg: this.cg, ct: this.ct, full: this.full }, dt); } // 보이는 몸은 화면마다 다시 계산한다: 한 번이라도 거르면 디딘 발이 몸을 따라 밀린다. 보이지 않는 몸은 1초에 스물다섯 번이면 넉넉하다
    if (R.step) { const i = R.step - 1; R.step = 0; if (!dead && s.ground && Math.hypot(s.vx, s.vz) > 3.6 && s.cr < .5 && snd) snd(this, i); }
    const Tn = F && F.turn, U = F && F.up, yw = s.yaw + (Tn ? Tn[0] * ss(Tn[1], Tn[2], this.td) : 0), c = Math.cos(yw), n = Math.sin(yw), B = this.body; B.set(c, 0, n, 0, 0, 1, 0, 0, -n, 0, c, 0, 0, 0, 0, 1); let oy = U ? U[0] * ss(U[1], U[2], this.td) : 0; if (fl) { M4.makeRotationAxis(new T.Vector3(this.fz, 0, -this.fx), F.lean * ss(.1, 1.2, this.td)); B.premultiply(M4); } else if (dead && !st) { const q = cl(ft / .62), a = 1.42 * q * q * (1 + .06 * Math.sin(cl((ft - .62) / .25) * 3.14)); M4.makeRotationAxis(new T.Vector3(this.fz, 0, -this.fx), a); B.premultiply(M4); oy += Math.sin(a) * .10; } B.setPosition(s.x, s.y + oy, s.z); u.uM.value.copy(B);
    const gm = R.gun.m, go = R.gun.o; M4.set(gm[0], gm[1], gm[2], go[0], gm[3], gm[4], gm[5], go[1], gm[6], gm[7], gm[8], go[2], 0, 0, 0, 1); const WM = this.w.u.uM.value; if (dead && !st && ft > .09 && !this.gd) this.gd = drop(WM, this.fx, this.fz); if (this.gd) fall(this.gd, WM, dt); else WM.multiplyMatrices(B, M4); this.mz.set(...GUNS[this.cur].muzzle).applyMatrix4(this.w.u.uM.value);
    if (this.hk || this.h) this.holds(dr && this.hk && this.cg && this.ct < SIGN[this.cg].r ? this.hk : 0, dt);
    if (dead) { const k = F ? ss(F.out[0], F.out[1], this.td) : ss(.75, 2.0, this.td); u.uDis.value = this.w.u.uDis.value = k * (F && !F.burn ? -1.02 : 1.02); if (fx && !F && k > 0 && k < 1 && Math.random() < dt * 34 * fx.k) { const r = Math.random() * 1.5; fx.p({ x: s.x + this.fx * r + (Math.random() - .5) * .5, y: s.y + .15, z: s.z + this.fz * r + (Math.random() - .5) * .5, vy: .5 + Math.random() * .7, k: Math.random() < .4 ? 2 : 0, add: Math.random() < .4 ? 0 : 1, s0: .05, s1: .16, life: .9, c: [.8, 1.25, 1.35], a: .4 }); } }
    else { const v = -(s.dim || 0); u.uDis.value = this.w.u.uDis.value = v; } this.hull.visible = dr && !!s.enemy && !s.dim && !dead && dist < 60; this.xr.visible = !!x; this.dn = dr ? dist - (this.lod ? 0 : .6) : 99; this.setLod(!dr || this.nr >= g.q.near || dist > (g.q.low ? 8 : 16) * (g.q.post ? 1.3 : 1) ? 1 : 0); if (!this.d.mesh.visible && !x) return;
    this.d.light(s.x, s.y + 1, s.z, dt, g.world && g.world.zones); this.w.u.uAmb.value.forEach((a, i) => a.copy(u.uAmb.value[i])); this.w.u.uSv.value = u.uSv.value; this.w.u.uZi.value = u.uZi.value;
    if (s.enemy) u.uRim.value.set(1.5, .20, .08, dead ? 0 : .62); else if (s.ally) u.uRim.value.set(.10, .62, .58, .42); else u.uRim.value.set(0, 0, 0, 0); if (x && !s.enemy) u.uRim.value.set(.08, .46, .44, .42); if (F && F.glow) { const G = F.glow, k = G[3] * ss(G[4], G[5], this.td); u.uGlowC.value.set(G[0], G[1], G[2], k); this.w.u.uGlowC.value.set(G[0], G[1], G[2], k); this.gw = 1; } else { u.uGlowC.value.set(1.4, 1.2, .9, this.flash * .7); if (this.gw) { this.gw = 0; this.w.u.uGlowC.value.w = 0; } } if (fx && dr) fx.blob(s.x + (dead && !fl && !st ? this.fx * .7 * cl(ft) : 0), groundAt(s.x, s.z, s.y + .2) + .01, s.z + (dead && !fl && !st ? this.fz * .7 * cl(ft) : 0), (g.q.shadow ? .42 : .62) * (1 - (s.dim || 0)) * (dead ? 1 - (F ? ss(F.out[0], F.out[1], this.td) : ss(.8, 1.9, this.td)) : 1) * cl(1 - (s.y - groundAt(s.x, s.z, s.y + .2)) * .8), dead ? .75 : .5);
  }
  // 쓰지 않는 동안 치워 둔다
  hide() { this.show = this.on = false; this.dn = 99; for (const m of [this.d.mesh, this.w.mesh, this.hull, this.xr, this.d.smesh, this.w.smesh, this.h && this.h.mesh]) if (m) m.visible = false; }
  dispose() { const S = this.g.scene; S.remove(this.d.mesh, this.w.mesh, this.hull, this.xr); if (this.h) { S.remove(this.h.mesh); this.h.dispose(); } if (this.d.smesh) this.g.shadowScene.remove(this.d.smesh, this.w.smesh); this.d.dispose(); this.w.dispose(); }
}
export { lin, OPS };
