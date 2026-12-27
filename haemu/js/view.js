// 1인칭으로 보이는 팔과 장비: 흔들림, 반동, 재장전, 꺼내기, 휘두르기, 던지기
import * as T from '../lib/three.module.min.js';
import { Dyn, geoOf } from './dyn.js';
import { models, PS } from './models.js';
import { GUNS, gunGeo, thingGeo } from './guns.js';
import { gunKey } from './config.js';
import { PACK } from './skin/index.js';
const hex = (h, k = 1) => [((h >> 16) & 255) / 255 * k, ((h >> 8) & 255) / 255 * k, (h & 255) / 255 * k];
// 장갑, 손등판, 손목띠, 팔토시, 금속판, 끈, 보석, 소매, 소매 끝
export const PAL = {
  haena: [0x2b4650, 0x4a7f86, 0x1b333a, 0x2f626a, 0xd0a860, 0x1c3036, 0x8fe6ea, 0xeceee9, 0x45b3b9],
  doyun: [0x5a3c28, 0x7a4e30, 0x3a281c, 0x6a4228, 0x9a9a9e, 0x33221a, 0xffa050, 0xa03a2c, 0xe09a48],
  sea: [0x3a3260, 0x5f5296, 0xefe8f6, 0x46387e, 0xe0ba54, 0x2a2150, 0xd2b0ff, 0xf6f1e8, 0xd04848],
  mujin: [0x2c3a2c, 0x4a6044, 0x1f2a1e, 0x3a5238, 0xaab098, 0x1a2218, 0xa8ee84, 0x3a6e58, 0xdbe4cc],
};
const armGeo = {};
function arm(side, op) { const k = side + op; if (armGeo[k]) return armGeo[k]; const m = models[side === 'R' ? 'armR' : 'armL'], L = m.lods[0], n = L.n, P = PAL[op], col = new Uint8Array(n * 4), ext = new Uint8Array(n * 4), pos = Int16Array.from(L.pos), nor = Int8Array.from(L.nor), idx = Uint32Array.from(L.idx); for (let i = 0; i < n; i++) { const p = m.parts[L.mat[i]], c = p[8] ? hex(P[p[8] - 1]) : p; for (let q = 0; q < 3; q++) col[i * 4 + q] = Math.round(c[q] * 255); col[i * 4 + 3] = Math.round(p[3] * 255); ext[i * 4] = p[4] * 255; ext[i * 4 + 1] = Math.round(p[5] * 200); ext[i * 4 + 2] = p[6]; ext[i * 4 + 3] = Math.min(255, p[7] * 4); }
  if (side === 'L') { for (let i = 0; i < n; i++) { pos[i * 3 + 2] *= -1; nor[i * 4 + 2] *= -1; } for (let i = 0; i < idx.length; i += 3) { const q = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = q; } } return armGeo[k] = geoOf({ pos, nor, col, ext, idx }); }
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, bell = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));
const spring = (s, k, d, dt) => { for (let i = 0; i < 3; i++) { const h = dt / 3; s[1] += (-k * s[0] - d * s[1]) * h; s[0] += s[1] * h; } };
const V3 = T.Vector3, v = (a) => new V3(...a);
export class ViewModel {
  constructor(gfx) { this.g = gfx; const F = [.16, .155, .15]; this.gun = new Dyn(gunGeo('pebble'), { view: 1, fill: F, aoMin: .15 }); this.R = new Dyn(arm('R', 'haena'), { view: 1, ps: PS, fill: F, aoMin: .2 }); this.L = new Dyn(arm('L', 'haena'), { view: 1, ps: PS, fill: F, aoMin: .2 }); this.core = new Dyn(thingGeo('core'), { view: 1, fill: F, aoMin: .2 }); this.core.mesh.visible = false; for (const d of [this.gun, this.R, this.L, this.core]) gfx.view.add(d.mesh); this.t = 0; this.ph = 0; this.sx = [0, 0]; this.sy = [0, 0]; this.kz = [0, 0]; this.kp = [0, 0]; this.kr = [0, 0]; this.dip = [0, 0]; this.eq = 1; this.id = 'pebble'; this.ads = 0; this.cast = 9; this.sl = 9; this.act = 0; this.low = 0; this.M = new T.Matrix4(); this.op = 'haena'; this.mz = new V3(); this.sd = 1; }
  setOp(op) { this.op = op; this.R.setGeo(arm('R', op)); this.L.setGeo(arm('L', op)); }
  setGun(id, quick, skin) { const k = gunKey(id, skin); if ((this.gk || this.id) === k) return; this.gk = k; this.id = id; this.gun.setGeo(gunGeo(k)); this.eq = quick ? 1 : 0; this.kz[1] = 0; }
  kick(k, big) { this.fl = 9; const a = Math.min(1.7, .55 + k * .32); this.kz[1] += .95 * a; this.kp[1] += (big ? 5.2 : 1.9) * a; this.kr[1] += (Math.random() - .5) * 5 * a; }
  slash() { this.sl = 0; this.sd = -this.sd; } throwIt() { this.cast = 0; }
  // s: {dyaw, dpitch, speed, ground, land, ads, reload 0..1, act, crouch, hidden}
  update(dt, s) {
    const G = GUNS[this.id]; dt = Math.min(dt, .05); this.t += dt; const T0 = this.t, k = r => Math.min(1, dt * r); this.eq = Math.min(1, this.eq + dt / .34); this.cast += dt; this.sl += dt; this.ads += ((s.ads ? 1 : 0) - this.ads) * k(17); this.act += ((s.act ? 1 : 0) - this.act) * k(9); this.slk = (this.slk || 0) + ((s.slide ? 1 : 0) - (this.slk || 0)) * k(12); const run = cl((s.speed - .4) / 4.6) * (s.ground ? 1 : .15) * (1 - this.slk); this.low += (run - this.low) * k(9); this.ph += dt * (2.2 + s.speed * 1.22); const A = this.ads, ia = 1 - A * .88;
    this.sx[1] += cl(s.dyaw * 5.5, -.5, .5); this.sy[1] += cl(s.dpitch * 5.5, -.5, .5); if (s.land) this.dip[1] -= Math.min(1.1, s.land * .16); if (s.jump) this.dip[1] -= .35; for (const [q, a, b] of [[this.sx, 150, 19], [this.sy, 150, 19], [this.kz, 330, 27], [this.kp, 270, 23], [this.kr, 240, 20], [this.dip, 120, 15]]) spring(q, a, b, dt);
    const m = G.vm, lo = this.low, ph = this.ph, e = 1 - this.eq, ee = e * e * (3 - 2 * e); let x = m[0] * (1 - A), y = m[1] * (1 - A) - G.sight * A, z = m[2] * (1 - A) + G.ads * A - .0; let rx = 0, ry = 0, rz = 0;
    x += Math.sin(ph) * .0085 * lo * ia + this.sx[0] * .16 * ia; y += -Math.abs(Math.cos(ph)) * .0095 * lo * ia + Math.sin(T0 * 1.5) * .0016 * ia + this.sy[0] * -.13 * ia + this.dip[0] * .10; z += Math.sin(ph * 2) * .003 * lo * ia + this.kz[0] * .9 * (1 - A * .35); rx += this.kp[0] * (1 - A * .72) * .72 + this.sy[0] * .28 * ia + this.dip[0] * .35 + Math.cos(ph * 2) * .006 * lo * ia; ry += this.sx[0] * -.34 * ia + Math.sin(ph) * .010 * lo * ia; rz += this.sx[0] * .55 * ia + Math.sin(ph) * -.012 * lo * ia + this.kr[0] * .5 * ia; if (s.crouch) { rz += .055 * (1 - A); x -= .008 * (1 - A); } if (this.slk > .01) { const q = this.slk * (1 - A * .9); rz += .20 * q; x -= .018 * q; y += .006 * q; ry += .07 * q; }
    y -= ee * .24; rx -= ee * .75; rz += ee * .3; ry += ee * .25;
    // 재장전: 기울이고, 왼손이 갈아 끼우고, 탁 친다
    const r = s.reload || 0, tl = r ? bell(0, .16, .80, .98, r) : 0; x -= .030 * tl; y += .020 * tl; z += .02 * tl; rx += .30 * tl + (r ? bell(.60, .66, .68, .78, r) * .10 : 0); rz -= .52 * tl; ry += .20 * tl; if (r) { y -= bell(.60, .65, .67, .77, r) * .014; }
    // 휘두르기
    if (G.kind === 'melee') { const q = this.sl / .42; if (q < 1) { const w = bell(0, .22, .3, 1, q), u = ss(.12, .5, q), d = this.sd; x += (-.06 - .34 * u) * w * (d > 0 ? 1 : .2) + (d > 0 ? 0 : .04 * w); y += (.13 - .26 * u) * w; z -= .20 * w; rx += (.7 - 1.7 * u) * w; ry += .9 * u * w * d; rz += (.8 - 1.2 * u) * w * d; } }
    // 마지막 처치 뒤 총을 옆으로 내려 앞을 비운다
    this.fl = s.reload || s.act || s.ads ? 9 : (this.fl ?? 9) + dt; if (this.fl < 2.4) { const q = bell(.12, .55, 1.7, 2.3, this.fl) * (1 - A); x += .045 * q; y -= (.062 + Math.sin(this.fl * 2.2) * .006) * q; ry += .30 * q; rz += .34 * q; rx -= .10 * q; }
    // 설치·해체 중에는 도구를 내린다
    const act = this.act; y -= act * .34; rx -= act * .6;
    const g = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z), cam = this.g.cam.matrixWorld, up = new V3(0, 1, 0);
    const scoped = G.scope && A > .72, hide = s.hidden || scoped; this.scoped = scoped; this.gun.mesh.visible = !hide; this.R.mesh.visible = !hide; this.L.mesh.visible = !s.hidden && (!scoped || this.cast < .5); void up;
    this.gun.u.uM.value.multiplyMatrices(cam, g); this.mz.set(...G.muzzle).applyMatrix4(g); this.mzw = this.mz.clone().applyMatrix4(cam);
    const hand = (d, p, a, b, L) => { a.normalize(); b.addScaledVector(a, -b.dot(a)).normalize(); const c = new V3().crossVectors(a, b), w = p.clone().addScaledVector(a, -.078).addScaledVector(b, -.034); const M = new T.Matrix4().makeBasis(a, b, c).setPosition(w); d.u.uM.value.multiplyMatrices(cam, M); void L; };
    const toCam = p => v(p).applyMatrix4(g), rotG = p => v(p).transformDirection(g);
    // 오른손
    { const p = toCam(G.grip.p), a = G.kind === 'melee' ? new V3(-.30, .62, -.72) : new V3(-.20, .30, -.93), b = G.kind === 'melee' ? new V3(-.9, .1, .3) : new V3(-1, .02, .2); const a2 = rotG([a.x, a.y, a.z]).lerp(a, .35), b2 = rotG([b.x, b.y, b.z]); if (act > .01) { p.lerp(new V3(.10, -.20 + Math.sin(T0 * 8) * .006, -.42), act); a2.lerp(new V3(-.25, .1, -.95), act); b2.lerp(new V3(-.6, -.7, 0), act); } hand(this.R, p, a2, b2); }
    // 왼손
    { let p, a, b; const f = G.fore, cs = this.cast < .55 ? bell(0, .10, .30, .55, this.cast) : 0; if (f) { p = toCam(f.p); if (G.kind === 'pistol') { a = rotG([.50, .30, -.81]); b = rotG([.80, .1, .58]); } else { a = rotG([.46, .42, -.78]); b = rotG([.36, .88, .30]); } if (r) { const mg = toCam(G.mag || [0, -.10, .01]), q = bell(.10, .24, .62, .82, r); p.lerp(mg, q); p.y -= bell(.24, .36, .44, .58, r) * .24; p.x -= bell(.24, .36, .44, .58, r) * .07; a.lerp(new V3(.55, .62, -.55), q); b.lerp(new V3(.6, .5, .1), q); } const h2 = ee * .4; p.y -= h2 * .4; } else { p = new V3(-.24, -.36, -.34); a = new V3(.2, .55, -.8); b = new V3(.7, .3, .2); }
      if (cs > 0) { p.lerp(new V3(-.135, -.085, -.47), cs); a.lerp(new V3(.22, .52, -.82), cs); b.lerp(new V3(.42, -.72, -.36), cs); } if (act > .01) { p.lerp(new V3(-.10, -.20 + Math.sin(T0 * 8 + 1.6) * .006, -.42), act); a.lerp(new V3(.25, .1, -.95), act); b.lerp(new V3(.6, -.7, 0), act); } this.hand = p.clone().applyMatrix4(cam); hand(this.L, p, a, b, 1); }
    this.core.mesh.visible = !s.hidden && act > .05 && s.act === 'plant'; if (this.core.mesh.visible) this.core.u.uM.value.multiplyMatrices(cam, new T.Matrix4().makeRotationFromEuler(new T.Euler(-1.9, 0, T0 * .4)).scale(new V3(.55, .55, .55)).setPosition(0, -.30 + (1 - act) * -.3, -.46));
    { const on = this.gk && this.gk !== this.id, n = on && this.fl < 2.4 ? 5 : on ? Math.min(5, this.lv || 0) : 0; this.gl = (this.gl ?? 1) + ((on ? .3 + n * .4 : 1) - (this.gl ?? 1)) * k(5); this.au = (this.au || 0) + (n * .006 - (this.au || 0)) * k(5); this.gun.u.uGlow.value = this.gl; this.gun.u.uGlowC.value.set(...(on && PACK[this.gk] ? PACK[this.gk].glow : [.55, 1, .82]), this.au); } // 스킨: 쓰러뜨릴수록 밝아진다
    const c = this.g.cam.position, Z = this.g.world && this.g.world.zones; this.gun.light(c.x, c.y, c.z, dt, Z); for (const d of [this.R, this.L, this.core]) { for (let i = 0; i < 6; i++) d.u.uAmb.value[i].copy(this.gun.u.uAmb.value[i]); d.u.uSv.value = this.gun.sv; d.u.uZi.value = this.gun.u.uZi.value; }
  }
}
