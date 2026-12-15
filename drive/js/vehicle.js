// 차량 물리: 자전거 모델 + 타이어 슬립, 토크컨버터 자동변속기, 수동(클러치/시동꺼짐), 제동, 연석, 충돌
import { clamp, lerp, smooth, DEG, wrap, obbAabb, obbCircle } from './util.js';

export const SPEC = {
  m: 1380, Iz: 2150, a: 1.08, b: 1.62, hcg: 0.52, track: 1.56, rw: 0.32,
  lock: 470, ratio: 14.0, mu: 1.0, Bf: 9.5, Br: 11.5, C: 1.45, cdA: 0.66, crr: 0.012,
  half: { l: 2.3, w: 0.91 }, centerOff: -0.16, // 차체 중심이 무게중심보다 뒤쪽
  idle: 780, redline: 6500, IE: 0.2,
};
const TQ = [[0, 110], [800, 140], [1500, 165], [2500, 181], [3500, 192], [4500, 197], [5500, 190], [6500, 172], [7200, 140]];
const AUTO = [4.212, 2.637, 1.8, 1.386, 1.0, 0.772], AUTO_R = 3.385, FIN_A = 3.648;
const MAN = [3.636, 2.05, 1.37, 1.03, 0.83], MAN_R = 3.58, FIN_M = 4.06;
const UP = [[14, 48], [27, 84], [42, 122], [56, 158], [70, 192]];
const CP0 = 0.0026, EFF = 0.9, RPM = 60 / (2 * Math.PI);

function torqueMax(rpm) {
  for (let i = 1; i < TQ.length; i++) if (rpm < TQ[i][0]) { const [r0, t0] = TQ[i - 1], [r1, t1] = TQ[i]; return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0); }
  return TQ[TQ.length - 1][1];
}
const friction = rpm => 14 + rpm * 0.0055 + (rpm / 1000) ** 2 * 0.9;

export class Vehicle {
  constructor(world) {
    this.world = world;
    this.trans = 'auto';
    this.reset(0, 0, 0);
  }
  reset(x, z, h) {
    Object.assign(this, {
      x, z, h, y: 0, vx: 0, vy: 0, r: 0, axF: 0, axRaw: 0, ayF: 0,
      steerDeg: 0, delta: 0, engineOn: false, we: 0, rpm: 0, starting: 0,
      sel: 'P', gear: 1, mgear: 0, throttle: 0, brake: 0, clutch: 0, hand: true,
      shiftT: 0, locked: false, spin: 0, slip: 0, skid: 0,
      pitch: 0, roll: 0, pv: 0, rv: 0, wheelH: [0, 0, 0, 0], onCurb: 0, odo: 0,
      events: [], held: true, grade: 0, gearTimer: 0, brakeAgo: 99,
    });
  }
  // 브레이크를 밟고 있거나 방금(1.5초 안) 밟았다 뗐으면 인정 (휴대폰에서 한 손가락으로 페달과 버튼을 연달아 누르기 위함)
  get braking() { return this.brake >= 0.1 || (this.brakeAgo < 1.5 && Math.abs(this.vx) < 0.5); }
  get kmh() { return this.vx * 3.6; }
  get speed() { return Math.abs(this.vx); }
  // 차체 중심(모델 기준점)의 월드 좌표
  centerPos(o = {}) { const c = SPEC.centerOff; o.x = this.x + Math.sin(this.h) * c; o.z = this.z + Math.cos(this.h) * c; return o; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ───── 조작 요청 ─────
  startEngine() {
    if (this.engineOn || this.starting > 0) return;
    if (this.trans === 'auto') {
      if (!(this.sel === 'P' || this.sel === 'N')) return this.emit('msg', { text: '기어를 P 또는 N에 두고 시동하세요' });
      if (!this.braking) return this.emit('msg', { text: '브레이크를 밟은 상태에서 시동 버튼을 누르세요' });
    } else if (this.clutch < 0.7 && this.mgear !== 0) return this.emit('msg', { text: '클러치를 밟은 상태에서 시동하세요' });
    this.starting = 0.75;
    this.emit('starter');
  }
  stopEngine() { if (this.engineOn) { this.engineOn = false; this.emit('engineoff'); } }
  toggleEngine() { this.engineOn || this.starting > 0 ? (this.starting = 0, this.stopEngine()) : this.startEngine(); }

  shiftAuto(sel) {
    if (sel === this.sel) return true;
    const v = this.kmh;
    if (this.sel === 'P' && !this.braking && this.engineOn) { this.emit('msg', { text: '브레이크를 밟아야 P에서 변속됩니다' }); return false; }
    if (sel === 'P' && Math.abs(v) > 1.5) { this.emit('msg', { text: '완전히 정차한 뒤 P로 변속하세요' }); return false; }
    if (sel === 'R' && v > 3) { this.emit('msg', { text: '전진 중에는 R로 변속할 수 없습니다' }); return false; }
    if (sel === 'D' && v < -3) { this.emit('msg', { text: '후진 중에는 D로 변속할 수 없습니다' }); return false; }
    this.sel = sel; if (sel === 'D') this.gear = 1;
    this.emit('shift', { sel });
    return true;
  }
  shiftManual(g) {
    if (g === this.mgear) return true;
    if (g !== 0 && this.clutch < 0.75 && this.engineOn) { this.emit('grind'); this.emit('msg', { text: '클러치를 끝까지 밟고 변속하세요' }); return false; }
    if (g === -1 && this.kmh > 2) { this.emit('grind'); this.emit('msg', { text: '정차 후 후진 기어를 넣으세요' }); return false; }
    this.mgear = g; this.locked = false;
    this.emit('shift', { sel: g });
    return true;
  }

  // ───── 구동계 ─────
  engineTq(thr) {
    const rpm = this.we * RPM, fr = friction(rpm);
    if (!this.engineOn) return -fr * (this.we > 1 ? 1 : 0);
    if (rpm > SPEC.redline) return -fr;
    // 공회전 제어 + 저회전 출발 보조(안티스톨)
    const idleThr = clamp(0.1 + (SPEC.idle - rpm) * 0.0025, 0, 0.34) + (this.trans === 'manual' && this.mgear !== 0 && this.clutch < 0.9 ? clamp((1150 - rpm) * 0.0009, 0, 0.3) : 0);
    const t = Math.max(thr, idleThr);
    return t * (torqueMax(rpm) + fr) - fr;
  }

  drivetrain(dt) {
    const S = SPEC, wWheel = this.vx / S.rw;
    let Fd = 0, mAdd = 0;
    const shifting = this.shiftT > 0;
    if (this.trans === 'auto') {
      if (this.sel === 'D' && this.engineOn) this.shiftLogic();
      const ratio = this.sel === 'D' ? AUTO[this.gear - 1] : this.sel === 'R' ? -AUTO_R : 0;
      const G = ratio * FIN_A, wt = wWheel * G, we = Math.max(this.we, 0);
      const Te = this.engineTq(this.throttle * (shifting ? 0.45 : 1));
      let Tp = 0, Tt = 0;
      if (G !== 0) {
        const SR = wt / Math.max(we, 8);
        if (SR < 1) {
          const s = Math.max(SR, -0.99);
          Tp = CP0 * (1 - s ** 8) * we * we;
          Tt = Tp * (SR < 0.85 ? 2.0 - 1.0 * Math.max(SR, 0) / 0.85 : 1.0);
        } else {
          Tp = -CP0 * Math.min(SR ** 8 - 1, 3) * 0.6 * Math.max(we * we, 2500);
          Tt = Tp;
        }
      } else Tp = 0.004 * we;
      this.we = Math.max(0, we + (Te - Tp) / S.IE * dt);
      Fd = Tt * G * EFF / S.rw;
      if (this.sel === 'P') this.parkHold = true; else this.parkHold = false;
    } else {
      const g = this.mgear, ratio = g > 0 ? MAN[g - 1] : g < 0 ? -MAN_R : 0, G = ratio * FIN_M;
      const wd = wWheel * G;
      const e = smooth(0.1, 0.8, 1 - this.clutch), cap = e * e * 420;
      const Te = this.engineTq(this.throttle);
      this._G = G;
      if (G === 0 || cap < 2) {
        this.locked = false;
        this.we = Math.max(0, this.we + Te / S.IE * dt);
      } else {
        if (this.locked) {
          const Tc = Te - S.IE * (G / S.rw) * this.axRaw;
          if (Math.abs(Tc) > cap) this.locked = false;
          else { Fd = Te * G * EFF / S.rw; mAdd = S.IE * G * G * EFF / (S.rw * S.rw); }
        }
        if (!this.locked) {
          const slipW = this.we - wd;
          const Tc = cap * Math.tanh(slipW / 4);
          Fd = Tc * G * EFF / S.rw;
          this.we = Math.max(0, this.we + (Te - Tc) / S.IE * dt);
          const ns = this.we - wd;
          if ((Math.abs(ns) < 2 || Math.sign(ns) !== Math.sign(slipW)) && cap > Math.abs(Te) + 10) this.locked = true;
        }
      }
      this.parkHold = !this.engineOn && G !== 0 && e > 0.8;
    }
    if (shifting) this.shiftT -= dt;
    return { Fd, mAdd };
  }

  shiftLogic() {
    const kmh = this.vx * 3.6, thr = this.throttle ** 1.3, g = this.gear;
    if (this.shiftT > 0) return;
    const rpmT = (this.vx / SPEC.rw) * AUTO[g - 1] * FIN_A * RPM;
    if (g < 6 && (kmh > lerp(UP[g - 1][0], UP[g - 1][1], thr) || rpmT > 6150)) { this.gear++; this.shiftT = 0.35; this.emit('autoshift', { gear: this.gear }); }
    else if (g > 1 && kmh < lerp(UP[g - 2][0], UP[g - 2][1], thr) * 0.62) { this.gear--; this.shiftT = 0.25; this.emit('autoshift', { gear: this.gear }); }
  }

  // ───── 1 스텝 (dt = 1/120) ─────
  step(dt) {
    const S = SPEC, g = 9.81, L = S.a + S.b;
    // 시동
    if (this.starting > 0) {
      this.starting -= dt;
      this.we = lerp(this.we, 260 / RPM, 0.08);
      if (this.starting <= 0) { this.engineOn = true; this.we = 1250 / RPM; this.emit('engineon'); }
    }
    if (this.brake >= 0.1) this.brakeAgo = 0; else this.brakeAgo += dt;
    // 조향
    this.delta = -clamp(this.steerDeg, -S.lock, S.lock) * DEG / S.ratio;
    const { Fd: FdRaw, mAdd } = this.drivetrain(dt);
    this.rpm = this.we * RPM;
    if (this.engineOn && this.rpm < 330) { this.engineOn = false; this.emit('stall'); }

    const vx = this.vx, vy = this.vy, r = this.r, d = this.delta, cd = Math.cos(d), sd = Math.sin(d);
    let Fzf = S.m * g * S.b / L - S.m * this.axF * S.hcg / L, Fzr = S.m * g * S.a / L + S.m * this.axF * S.hcg / L;
    Fzf = Math.max(Fzf, 2000); Fzr = Math.max(Fzr, 2000);
    const muF = S.mu * Fzf, muR = S.mu * Fzr;
    // 구동력 (전륜) - 접지 한계
    const Fd = clamp(FdRaw, -muF, muF);
    const spinAmt = Math.max(0, Math.abs(FdRaw) - muF) / muF;
    // 제동
    const brakeF = (this.brake ** 1.2) * S.mu * S.m * g * 0.98;
    const handOn = this.hand;
    const Bf = Math.min(brakeF * 0.66, muF), Br = Math.min(brakeF * 0.34 + (handOn ? muR * 0.75 : 0), muR);
    // 횡력
    const vfy = vy + S.a * r, vLf = vx * cd + vfy * sd, vlf = -vx * sd + vfy * cd;
    const af = Math.atan2(vlf, Math.max(Math.abs(vLf), 0.6));
    let Fyf = -muF * Math.sin(S.C * Math.atan(S.Bf * af));
    const vlr = vy - S.b * r, ar = Math.atan2(vlr, Math.max(Math.abs(vx), 0.6));
    let Fyr = -muR * Math.sin(S.C * Math.atan(S.Br * ar));
    // 마찰원: 종방향 사용량만큼 횡방향 여유 감소
    const moving = Math.abs(vx) > 0.3;
    const uf = clamp((Math.abs(Fd) + (moving ? Bf : 0)) / muF, 0, 1), ur = clamp((moving ? Br : 0) / muR, 0, 1);
    Fyf *= Math.sqrt(1 - uf * uf * 0.85);
    Fyr *= Math.sqrt(1 - ur * ur * 0.85);
    if (handOn && Math.abs(vx) > 2) Fyr *= 0.45;
    this.skid = Math.max(Math.abs(af) > 0.12 ? (Math.abs(af) - 0.12) * 4 : 0, Math.abs(ar) > 0.1 ? (Math.abs(ar) - 0.1) * 5 : 0, spinAmt * 0.8, handOn && Math.abs(vx) > 3 ? 0.6 : 0);

    const Faero = -0.5 * 1.2 * S.cdA * vx * Math.abs(vx);
    const Froll = -S.crr * S.m * g * Math.tanh(vx / 0.4);
    const Fgrade = -S.m * g * Math.sin(this.grade);
    const Fext = Fd * cd - Fyf * sd + Faero + Froll + Fgrade;
    const Fy = Fd * sd + Fyf * cd + Fyr;
    const Mz = S.a * (Fd * sd + Fyf * cd) - S.b * Fyr;
    const brakeTot = Bf * Math.abs(cd) + Br;
    const mEff = S.m + mAdd;

    // 종방향 (정지 유지 포함)
    let nvx;
    const vStat = this.parkHold ? 1.0 : 0.25;
    const holdCap = brakeTot + (this.parkHold ? 30000 : 0);
    if (Math.abs(vx) < vStat && holdCap >= Math.abs(Fext) * 0.98) { nvx = 0; this.held = true; }
    else {
      this.held = false;
      let F = Fext;
      if (Math.abs(vx) < 0.25) F -= Math.sign(Fext) * holdCap;
      else F -= Math.sign(vx) * brakeTot;
      nvx = vx + (F / mEff + vy * r) * dt;
      if (Math.abs(vx) >= 0.25 && Math.sign(nvx) !== Math.sign(vx) && Math.abs(Fext) < holdCap) nvx = 0;
    }
    let nvy = vy + (Fy / S.m - vx * r) * dt;
    let nr = r + (Mz / S.Iz) * dt;
    // 저속: 기구학 모델과 혼합
    const k = smooth(1.2, 4.5, nvx > 0 ? nvx : -nvx * 0.5);
    const rKin = nvx * Math.tan(d) / L, vyKin = rKin * S.b;
    nr = lerp(rKin, nr, k); nvy = lerp(vyKin, nvy, k);
    if (this.held) { nr = 0; nvy = 0; }
    // 가속도 (서스펜션/하중이동)
    const axRaw = (nvx - vx) / dt - vy * r;
    this.axRaw = axRaw;
    this.axF = lerp(this.axF, clamp(axRaw, -12, 12), 0.08);
    this.ayF = lerp(this.ayF, clamp(Fy / S.m, -12, 12), 0.08);
    this.vx = nvx; this.vy = nvy; this.r = nr;
    if (this.trans === 'manual' && this.locked) this.we = Math.max(0, (this.vx / S.rw) * this._G);
    // 적분
    const fx = Math.sin(this.h), fz = Math.cos(this.h), lx = Math.cos(this.h), lz = -Math.sin(this.h);
    this.x += (this.vx * fx + this.vy * lx) * dt;
    this.z += (this.vx * fz + this.vy * lz) * dt;
    this.h = wrap(this.h + this.r * dt);
    this.odo += Math.abs(this.vx) * dt;
    this.spin += this.vx / S.rw * dt;
    this.collideStatic();
    this.suspension(dt);
  }

  // 정적 장애물 충돌
  collideStatic() {
    const c = this.centerPos(this._c || (this._c = {}));
    const hl = SPEC.half.l, hw = SPEC.half.w, R = hl + 0.5;
    const list = this.world.query(c.x - R, c.z - R, c.x + R, c.z + R, this._q || (this._q = []));
    const o = this._o || (this._o = {});
    for (const ob of list) {
      const hit = ob.t === 0 ? obbAabb(c.x, c.z, this.h, hl, hw, ob, o) : obbCircle(c.x, c.z, this.h, hl, hw, ob.x, ob.z, ob.r, o);
      if (hit) { const imp = this.resolve(o.nx, o.nz, o.depth, 0.2); if (imp > 0.4) this.emit('crash', { imp, what: ob.t === 0 ? 'wall' : 'pole' }); c.x += o.nx * o.depth; c.z += o.nz * o.depth; }
    }
  }
  resolve(nx, nz, depth, rest = 0.2) {
    this.x += nx * depth; this.z += nz * depth;
    const h = this.h, fx = Math.sin(h), fz = Math.cos(h), lx = Math.cos(h), lz = -Math.sin(h);
    let wx = this.vx * fx + this.vy * lx, wz = this.vx * fz + this.vy * lz;
    const vn = wx * nx + wz * nz;
    if (vn >= 0) return 0;
    wx -= (1 + rest) * vn * nx; wz -= (1 + rest) * vn * nz;
    const tx = -nz, tz = nx, vt = wx * tx + wz * tz;
    wx -= vt * 0.2 * tx; wz -= vt * 0.2 * tz;
    this.vx = wx * fx + wz * fz; this.vy = wx * lx + wz * lz;
    this.r *= 0.5; this.held = false;
    if (this.trans === 'manual') this.locked = false;
    return -vn;
  }

  // 서스펜션 시각효과 + 연석 감지
  suspension(dt) {
    const S = SPEC, h = this.h, fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
    const pts = [[S.a, -S.track / 2], [S.a, S.track / 2], [-S.b, -S.track / 2], [-S.b, S.track / 2]]; // FL FR RL RR (lat: -왼쪽)
    let curb = 0;
    for (let i = 0; i < 4; i++) {
      const [lo, la] = pts[i];
      const wx = this.x + fx * lo + rx * la, wz = this.z + fz * lo + rz * la;
      const hh = this.world.heightAt(wx, wz);
      if (hh > this.wheelH[i] + 0.05 && Math.abs(this.vx) > 0.5) {
        this.emit('curb', { v: Math.abs(this.vx) });
        this.pv += (i < 2 ? -1 : 1) * Math.min(Math.abs(this.vx), 12) * 0.035;
        this.rv += (i % 2 ? 1 : -1) * Math.min(Math.abs(this.vx), 12) * 0.03;
        this.vx *= 0.985;
      }
      this.wheelH[i] = hh;
      if (hh > 0.05) curb++;
    }
    this.onCurb = curb;
    const [hFL, hFR, hRL, hRR] = this.wheelH;
    this.y = lerp(this.y, (hFL + hFR + hRL + hRR) / 4, 0.25);
    const pT = -((hFL + hFR) - (hRL + hRR)) / 2 / (S.a + S.b) - this.axF * 0.0055;
    const rT = ((hFL + hRL) - (hFR + hRR)) / 2 / S.track + this.ayF * 0.0075;
    const w = 10, z = 0.55;
    this.pv += (w * w * (pT - this.pitch) - 2 * z * w * this.pv) * dt; this.pitch += this.pv * dt;
    this.rv += (w * w * (rT - this.roll) - 2 * z * w * this.rv) * dt; this.roll += this.rv * dt;
  }

  get gearLabel() {
    if (this.trans === 'auto') return this.sel === 'D' ? 'D' + this.gear : this.sel;
    return this.mgear === 0 ? 'N' : this.mgear < 0 ? 'R' : String(this.mgear);
  }
}
