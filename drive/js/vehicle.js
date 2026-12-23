// 차량 물리: 자전거 모델 + 타이어 슬립, 토크컨버터 자동변속기, 수동(클러치/시동꺼짐), 제동, 연석, 충돌
import { clamp, lerp, smooth, DEG, wrap, obbAabb, obbCircle } from './util.js';

const BASE = {
  hcg: 0.52, track: 1.56, rw: 0.33, lock: 470, ratio: 14.0, mu: 1.0, Bf: 9.5, Br: 11.5, C: 1.45, crr: 0.012, drive: 'F', split: 0.4,
  idle: 780, redline: 6500, IE: 0.2, ClA: 0, bias: 0.66, box: 'at', soft: 1, regen: 0,
  TQ: [[0, 110], [800, 140], [1500, 165], [2500, 181], [3500, 192], [4500, 197], [5500, 190], [6500, 172], [7200, 140]],
};
const car = o => ({ ...BASE, ...o });
// 모두 가상의 차. box: at=토크컨버터 자동(수동 선택 가능), dct=듀얼클러치, ev=1단 전기
export const CARS = {
  sedan: car({ name: '연습용 세단', sub: '2.0 가솔린 · 전륜구동', kind: '일반', m: 1380, Iz: 2150, a: 1.25, b: 1.53, cdA: 0.66, half: { l: 2.36, w: 0.92 }, centerOff: 0.14, eye: [1.13, -0.36], snd: 'i4', max: 200, zero: 8.9, hp: 152 }),
  seraphin: car({ name: '세라핀 RS', sub: '4.0 수평대향 6기통 · 후륜구동', kind: '슈퍼카', m: 1440, Iz: 1950, a: 1.42, b: 1.03, hcg: 0.44, track: 1.6, rw: 0.345, ratio: 13, mu: 1.32, Bf: 10.5, Br: 13.5, cdA: 0.8, ClA: 1.1, drive: 'R', bias: 0.58, box: 'dct', idle: 950, redline: 9000, soft: 0.4, half: { l: 2.21, w: 0.94 }, centerOff: 0.09, eye: [1.03, -0.3], snd: 'f6',
    TQ: [[0, 200], [1500, 320], [3000, 400], [5000, 450], [6500, 470], [8000, 440], [9000, 395], [9400, 300]], G: [3.75, 2.38, 1.72, 1.34, 1.11, 0.96, 0.84], GR: 3.42, fin: 4.05, max: 313, zero: 3.8, hp: 518, color: '#d9d9d6' }),
  acheron: car({ name: '아케론 V10', sub: '5.2 V10 미드십 · 사륜구동', kind: '슈퍼카', m: 1480, Iz: 1900, a: 1.5, b: 1.13, hcg: 0.43, track: 1.66, rw: 0.345, ratio: 13, mu: 1.36, Bf: 10.5, Br: 13, cdA: 0.84, ClA: 1.3, drive: 'A', split: 0.33, bias: 0.6, box: 'dct', idle: 1000, redline: 8600, soft: 0.38, half: { l: 2.26, w: 0.98 }, centerOff: 0.185, eye: [0.97, -0.14], snd: 'v10',
    TQ: [[0, 260], [1500, 400], [3000, 500], [5000, 560], [6500, 600], [8000, 555], [8600, 510], [9000, 380]], G: [3.13, 2.12, 1.55, 1.2, 0.98, 0.82, 0.69], GR: 2.9, fin: 3.98, max: 327, zero: 2.7, hp: 640, color: '#d2281a' }),
  grantino: car({ name: '그란티노 GT', sub: '6.5 V12 프런트 · 후륜구동', kind: '슈퍼카', m: 1630, Iz: 2400, a: 1.43, b: 1.32, hcg: 0.46, track: 1.67, rw: 0.355, ratio: 13.4, mu: 1.28, Bf: 10.2, Br: 12.8, cdA: 0.9, ClA: 0.8, drive: 'R', bias: 0.62, box: 'dct', idle: 900, redline: 8900, soft: 0.5, half: { l: 2.35, w: 0.975 }, centerOff: 0.055, eye: [1.05, -0.5], snd: 'v12',
    TQ: [[0, 300], [1500, 460], [3000, 580], [5000, 670], [7000, 718], [8500, 640], [8900, 590], [9300, 430]], G: [3.08, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], GR: 2.8, fin: 4.1, max: 343, zero: 4.0, hp: 800, color: '#0f4fb0' }),
  voltega: car({ name: '볼테가 E', sub: '듀얼 모터 전기 GT · 사륜구동', kind: '슈퍼카', m: 2050, Iz: 2900, a: 1.45, b: 1.42, hcg: 0.4, track: 1.7, rw: 0.36, ratio: 13.4, mu: 1.32, Bf: 10.2, Br: 12.8, cdA: 0.56, ClA: 0.7, drive: 'A', split: 0.42, bias: 0.62, box: 'ev', idle: 0, redline: 17500, soft: 0.45, regen: 0.16, half: { l: 2.38, w: 1.0 }, centerOff: 0.015, eye: [1.0, -0.12], snd: 'ev',
    TQ: [[0, 1180], [5200, 1180], [7000, 900], [10000, 630], [14000, 440], [17500, 330], [18000, 200]], G: [9.4], GR: 9.4, fin: 1, max: 253, zero: 2.4, hp: 870, color: '#5b1fa8' }),
  oberon: car({ name: '오베론 X1', sub: '4.0 V8 트윈터보 미드십 · 후륜구동', kind: '트랙 전용', m: 1220, Iz: 1600, a: 1.6, b: 1.16, hcg: 0.38, track: 1.7, rw: 0.355, ratio: 12, mu: 1.52, Bf: 11.5, Br: 14.5, cdA: 1.12, ClA: 4.2, drive: 'R', bias: 0.6, box: 'dct', idle: 1100, redline: 8200, soft: 0.22, half: { l: 2.34, w: 1.01 }, centerOff: 0.22, eye: [0.93, -0.12], snd: 'v8',
    TQ: [[0, 320], [1500, 520], [2500, 760], [4000, 820], [6500, 800], [7600, 735], [8200, 680], [8600, 450]], G: [3.1, 2.15, 1.62, 1.27, 1.04, 0.87, 0.74], GR: 2.9, fin: 3.9, max: 329, zero: 3.0, hp: 820, color: '#e07a10' }),
};
export const CAR_ORDER = ['sedan', 'seraphin', 'acheron', 'grantino', 'voltega', 'oberon'];
export const SPEC = CARS.sedan;
const AUTO = [4.212, 2.637, 1.8, 1.386, 1.0, 0.772], AUTO_R = 3.385, FIN_A = 3.648;
const MAN = [3.636, 2.05, 1.37, 1.03, 0.83], MAN_R = 3.58, FIN_M = 4.06;
const UP = [[14, 48], [27, 84], [42, 122], [56, 158], [70, 192]];
const CP0 = 0.0026, EFF = 0.9, RPM = 60 / (2 * Math.PI);
const ROAD = { mu: 1, drag: 0, bump: 0 };

export function torqueMax(rpm, TQ = SPEC.TQ) {
  for (let i = 1; i < TQ.length; i++) if (rpm < TQ[i][0]) { const [r0, t0] = TQ[i - 1], [r1, t1] = TQ[i]; return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0); }
  return TQ[TQ.length - 1][1];
}
// 해당 속도에서 낼 수 있는 최대 구동력 (AI·레이싱 라인 계산용)
export function maxForce(S, v) {
  const G = S.G || AUTO; let best = 0;
  for (const g of G) { const k = g * (S.G ? S.fin : FIN_A), rpm = Math.max(v / S.rw * k * RPM, S.box === 'ev' ? 0 : 2200); if (rpm <= S.redline) best = Math.max(best, torqueMax(rpm, S.TQ) * k * 0.9 / S.rw); }
  return best;
}
const friction = rpm => 14 + rpm * 0.0055 + (rpm / 1000) ** 2 * 0.9;

export class Vehicle {
  constructor(world) {
    this.world = world; this.S = SPEC; this.id = 'sedan';
    this.trans = 'auto'; this.assist = true; this.paddle = false; this.steerHelp = false;
    this.reset(0, 0, 0);
  }
  setCar(id) { this.id = CARS[id] ? id : 'sedan'; this.S = CARS[this.id]; }
  reset(x, z, h) {
    Object.assign(this, {
      x, z, h, y: 0, vx: 0, vy: 0, r: 0, axF: 0, axRaw: 0, ayF: 0,
      steerDeg: 0, delta: 0, engineOn: false, we: 0, rpm: 0, starting: 0,
      sel: 'P', gear: 1, mgear: 0, throttle: 0, brake: 0, clutch: 0, hand: true,
      shiftT: 0, locked: false, spin: 0, slip: 0, skid: 0,
      pitch: 0, roll: 0, pv: 0, rv: 0, wheelH: [0, 0, 0, 0], onCurb: 0, odo: 0,
      events: [], held: true, grade: 0, gearTimer: 0, brakeAgo: 99, launch: 0, absOn: false, tcOn: false, bank: 0, load: 1, vyc: 0, surf: [ROAD, ROAD, ROAD, ROAD], offCount: 0, limT: 0,
    });
    if (this.world.heightAt) { const H = this.wheelPts().map(p => this.world.heightAt(p[0], p[1])); this.wheelH = H; this.y = (H[0] + H[1] + H[2] + H[3]) / 4; this.vyc = 0; }
  }
  // 브레이크를 밟고 있거나 방금(1.5초 안) 밟았다 뗐으면 인정 (휴대폰에서 한 손가락으로 페달과 버튼을 연달아 누르기 위함)
  get braking() { return this.brake >= 0.1 || (this.brakeAgo < 1.5 && Math.abs(this.vx) < 0.5); }
  get kmh() { return this.vx * 3.6; }
  get speed() { return Math.abs(this.vx); }
  // 차체 중심(모델 기준점)의 월드 좌표
  centerPos(o = {}) { const c = this.S.centerOff; o.x = this.x + Math.sin(this.h) * c; o.z = this.z + Math.cos(this.h) * c; return o; }
  // 속도에 맞춘 핸들 최대각: 서킷에서는 고속일수록 줄여 휴대폰 기울기로도 섬세하게 조향
  steerLock() {
    const S = this.S; if (!this.steerHelp) return S.lock;
    const v = Math.max(Math.hypot(this.vx, this.vy), 4), ay = 9.81 * S.mu * (1 + 0.6 * S.ClA * v * v / (S.m * 9.81)) * (this.world.grip || 1);
    return clamp((Math.atan((S.a + S.b) * ay / (v * v)) / DEG + 4.2) * S.ratio, 60, S.lock);
  }
  // 바퀴 위치 FL FR RL RR
  wheelPts() {
    const S = this.S, h = this.h, fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h), t = S.track / 2;
    return [[S.a, -t], [S.a, t], [-S.b, -t], [-S.b, t]].map(([lo, la]) => [this.x + fx * lo + rx * la, this.z + fz * lo + rz * la]);
  }
  paddleShift(d) {
    const S = this.S; if (S.box !== 'dct' || this.sel !== 'D') return false;
    const g = this.gear + d; if (g < 1 || g > S.G.length) return false;
    if (d < 0 && this.vx / S.rw * S.G[g - 1] * S.fin * RPM > S.redline * 1.02) { this.emit('msg', { text: '속도가 높아 저단 변속이 거부되었습니다' }); return false; }
    this.gear = g; this.shiftT = 0.07; this.emit('dct', { d }); return true;
  }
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
    const S = this.S, rpm = this.we * RPM, fr = S.box === 'ev' ? 0 : friction(rpm) * (S.G ? 2.1 : 1);
    if (!this.engineOn) return -fr * (this.we > 1 ? 1 : 0);
    if (rpm > S.redline) return -fr;
    // 공회전 제어 + 저회전 출발 보조(안티스톨)
    const idleThr = clamp(0.1 + (S.idle - rpm) * 0.0025, 0, 0.34) + (this.trans === 'manual' && this.mgear !== 0 && this.clutch < 0.9 ? clamp((1150 - rpm) * 0.0009, 0, 0.3) : 0);
    const t = Math.max(thr, idleThr);
    return t * (torqueMax(rpm, S.TQ) + fr) - fr;
  }

  drivetrain(dt) {
    const S = this.S, wWheel = this.vx / S.rw;
    if (S.G) return this.sportDrive(dt);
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

  // 듀얼클러치 / 전기
  sportDrive(dt) {
    const S = this.S, ev = S.box === 'ev', dir = this.sel === 'R' ? -1 : this.sel === 'D' ? 1 : 0;
    this.parkHold = this.sel === 'P';
    if (this.sel === 'D' && this.engineOn && !ev && !(this.paddle && this.vx > 3)) this.dctLogic();
    const ratio = dir > 0 ? S.G[Math.min(this.gear, S.G.length) - 1] : S.GR, G = ratio * S.fin, wt = this.vx / S.rw * G * (dir || 1);
    const cut = this.shiftT > 0; if (cut) this.shiftT -= dt;
    if (!dir || !this.engineOn) {
      const Te = ev ? -this.we * 0.2 : this.engineTq(this.throttle * 0.9);
      this.we = ev ? 0 : Math.max(0, this.we + Te / (S.IE * 1.1) * dt); return { Fd: 0, mAdd: 0 };
    }
    let Fd;
    if (ev) {
      this.we = Math.max(0, wt); const rpm = this.we * RPM, creep = Math.max(0, 1 - Math.abs(this.vx) / 2) * 0.05 * (this.brake > 0.02 ? 0 : 1);
      Fd = rpm > S.redline ? 0 : Math.max(this.throttle, creep) * torqueMax(rpm, S.TQ) * G * 0.93 / S.rw;
      if (this.throttle < 0.04 && Math.abs(this.vx) > 1.5) Fd = -S.regen * S.m * 9.81 * Math.min(1, Math.abs(this.vx) / 8);
      return { Fd: Fd * dir, mAdd: 0 };
    }
    // 출발: 클러치가 미끄러지며 회전수 유지
    const minRpm = S.idle + this.throttle * 3200, slipping = wt * RPM < minRpm;
    const target = Math.max(wt, minRpm / RPM); this.we += (target - this.we) * Math.min(1, dt * (cut ? 30 : slipping ? 14 : 60));
    const rpm = this.we * RPM;
    if (rpm > S.redline) this.limT = 0.05; else this.limT -= dt;
    if (this.limT > 0 && this.throttle > 0.1) Fd = -120 * G / S.rw;
    else {
      const fr = friction(rpm) * 2.1, thr = cut ? this.throttle * 0.25 : this.throttle;
      Fd = (thr * (torqueMax(rpm, S.TQ) + fr) - (slipping ? 0 : fr)) * G * EFF / S.rw;
      if (slipping && this.throttle < 0.05) Fd = this.brake > 0.02 ? 0 : Math.max(0, 1.6 - Math.abs(this.vx)) * 0.06 * S.m * 9.81;
    }
    return { Fd: Fd * dir, mAdd: S.IE * G * G * 0.6 / (S.rw * S.rw) };
  }
  dctLogic() {
    if (this.shiftT > 0) return;
    this.gearTimer -= 1 / 120;
    const S = this.S, g = this.gear, k = this.vx / S.rw * S.fin * RPM, thr = this.throttle, rpm = k * S.G[g - 1];
    const sport = Math.max(thr, this.world.isCity ? 0 : 0.75), up = lerp(S.idle + 1500, S.redline * 0.985, clamp(sport, 0, 1) ** 1.2), dn = lerp(S.idle + 450, S.redline * 0.66, clamp(sport, 0, 1) ** 1.6);
    if (g < S.G.length && rpm > up && this.gearTimer <= 0) { this.gear++; this.shiftT = 0.06; this.gearTimer = 0.25; this.emit('dct', { d: 1 }); }
    else if (g > 1 && rpm < dn && k * S.G[g - 2] < S.redline * 0.95 && this.gearTimer <= 0) { this.gear--; this.shiftT = 0.05; this.gearTimer = 0.12; this.emit('dct', { d: -1 }); }
  }

  shiftLogic() {
    const kmh = this.vx * 3.6, thr = this.throttle ** 1.3, g = this.gear;
    if (this.shiftT > 0) return;
    const rpmT = (this.vx / this.S.rw) * AUTO[g - 1] * FIN_A * RPM;
    if (g < 6 && (kmh > lerp(UP[g - 1][0], UP[g - 1][1], thr) || rpmT > 6150)) { this.gear++; this.shiftT = 0.35; this.emit('autoshift', { gear: this.gear }); }
    else if (g > 1 && kmh < lerp(UP[g - 2][0], UP[g - 2][1], thr) * 0.62) { this.gear--; this.shiftT = 0.25; this.emit('autoshift', { gear: this.gear }); }
  }

  // ───── 1 스텝 (dt = 1/120) ─────
  step(dt) {
    const S = this.S, g = 9.81, L = S.a + S.b;
    // 시동
    if (this.starting > 0) {
      this.starting -= dt;
      this.we = lerp(this.we, 260 / RPM, 0.08);
      if (this.starting <= 0) { this.engineOn = true; this.we = S.box === 'ev' ? 0 : 1250 / RPM; this.emit('engineon'); }
    }
    if (this.brake >= 0.1) this.brakeAgo = 0; else this.brakeAgo += dt;
    // 조향
    this.delta = -clamp(this.steerDeg, -S.lock, S.lock) * DEG / S.ratio;
    const { Fd: FdRaw, mAdd } = this.drivetrain(dt);
    this.rpm = this.we * RPM;
    if (this.engineOn && !S.G && this.rpm < 330) { this.engineOn = false; this.emit('stall'); }

    const vx = this.vx, vy = this.vy, r = this.r, d = this.delta, cd = Math.cos(d), sd = Math.sin(d);
    const handOn0 = this.hand, sf = this.surf, grip = this.world.grip || 1, down = 0.6 * S.ClA * vx * vx, W0 = S.m * g * this.load;
    const mF = S.mu * grip * (sf[0].mu + sf[1].mu) / 2, mR = S.mu * grip * (sf[2].mu + sf[3].mu) / 2 * (S.G ? 1.05 : 1), help = this.assist && !handOn0 && (S.G || !this.world.isCity);
    let Fzf = W0 * S.b / L - S.m * this.axF * S.hcg / L + down * 0.44, Fzr = W0 * S.a / L + S.m * this.axF * S.hcg / L + down * 0.56;
    Fzf = Math.max(Fzf, 1500); Fzr = Math.max(Fzr, 1500);
    const muF = mF * Fzf, muR = mR * Fzr;
    // 구동력 배분과 접지 한계
    const shF = S.drive === 'F' ? 1 : S.drive === 'A' ? S.split : 0;
    let capF = muF, capR = muR; this.tcOn = false;
    if (this.assist && S.drive !== 'F') { const uy = clamp(Math.abs(this.fyr || 0) / muR, 0, 1), uy2 = clamp(Math.abs(this.fyf || 0) / muF, 0, 1); capR = muR * Math.sqrt(Math.max(0.03, 0.94 - uy * uy)); capF = muF * Math.sqrt(Math.max(0.03, 0.94 - uy2 * uy2)); }
    const wF = FdRaw * shF, wR = FdRaw - wF, dF = clamp(wF, -capF, capF), dR = clamp(wR, -capR, capR), Fd = dF;
    if (this.assist && FdRaw > 0 && Math.abs(vx) > 1 && (Math.abs(wF) > capF * 1.02 || Math.abs(wR) > capR * 1.02)) this.tcOn = true;
    const spinAmt = this.assist && S.drive !== 'F' ? (this.tcOn ? 0.12 : 0) : Math.max(0, Math.abs(wF) - muF) / muF + Math.max(0, Math.abs(wR) - muR) / muR;
    // 제동
    const brakeF = (this.brake ** 1.2) * S.mu * (S.m * g + down) * 0.99;
    const handOn = this.hand;
    // 슈퍼카: 하중에 맞춘 제동력 배분(EBD), 코너링 중에는 횡방향 접지를 남겨 두는 ABS
    const bias = S.G ? clamp(Fzf / (Fzf + Fzr) + 0.035, S.bias, 0.85) : S.bias, lf = clamp(Math.abs(this.fyf || 0) / muF, 0, 1), lr = clamp(Math.abs(this.fyr || 0) / muR, 0, 1);
    const Bf = Math.min(brakeF * bias, muF * (help ? Math.sqrt(Math.max(0.12, 0.97 - lf * lf * 0.8)) : 0.985)), Br = Math.min(brakeF * (1 - bias) + (handOn ? muR * 0.75 : 0), muR * (help ? Math.sqrt(Math.max(0.05, 0.9 - lr * lr)) : 1));
    this.absOn = Math.abs(vx) > 3 && this.brake > 0.3 && (brakeF * bias > muF || brakeF * (1 - bias) > muR);
    // 횡력
    const vfy = vy + S.a * r, vLf = vx * cd + vfy * sd, vlf = -vx * sd + vfy * cd;
    const af = Math.atan2(vlf, Math.max(Math.abs(vLf), 0.6));
    let Fyf = -muF * Math.sin(S.C * Math.atan(S.Bf * af));
    const vlr = vy - S.b * r, ar = Math.atan2(vlr, Math.max(Math.abs(vx), 0.6));
    let Fyr = -muR * Math.sin(S.C * Math.atan(S.Br * ar));
    // 마찰원: 종방향 사용량만큼 횡방향 여유 감소
    const moving = Math.abs(vx) > 0.3;
    const uf = clamp((Math.abs(Fd) + (moving ? Bf : 0)) / muF, 0, 1), ur = clamp((Math.abs(dR) + (moving ? Br : 0)) / muR, 0, 1);
    Fyf *= Math.sqrt(1 - uf * uf * 0.85);
    Fyr *= Math.sqrt(1 - ur * ur * 0.85);
    if (handOn && Math.abs(vx) > 2) Fyr *= 0.45;
    this.fyf = Fyf; this.fyr = Fyr;
    // 자세 제어: 뒤가 흐르기 시작하면 요 모멘트로 잡아 준다
    let Mesc = 0;
    this.escOn = false;
    if (help && vx > 5) {
      const lim = mR * g * (1 + down / W0) / vx, ref = clamp(vx * d / (L + 0.0028 * vx * vx), -lim, lim), e = r - ref, dead = 0.05 + 0.06 * Math.abs(ref), max = muR * 1.15;
      if (Math.abs(e) > dead && (r * ref <= 0 || Math.abs(r) > Math.abs(ref))) Mesc = -Math.sign(e) * (Math.abs(e) - dead) * S.Iz * 9;
      const over = Math.abs(ar) - 0.075; if (over > 0) Mesc += Math.sign(vlr) * over * muR * 9;
      Mesc = clamp(Mesc, -max, max); this.escOn = Math.abs(Mesc) > max * 0.12;
    }
    this.skid = Math.max(Math.abs(af) > 0.12 ? (Math.abs(af) - 0.12) * 4 : 0, Math.abs(ar) > 0.1 ? (Math.abs(ar) - 0.1) * 5 : 0, spinAmt * 0.8, handOn && Math.abs(vx) > 3 ? 0.6 : 0);

    const Faero = -0.5 * 1.2 * S.cdA * vx * Math.abs(vx);
    const Froll = -(S.crr + (this.surf[0].drag + this.surf[1].drag + this.surf[2].drag + this.surf[3].drag) / 4) * S.m * g * Math.tanh(vx / 0.4);
    const Fgrade = -S.m * g * Math.sin(this.grade);
    const Fext = Fd * cd + dR - Fyf * sd + Faero + Froll + Fgrade;
    const Fy = Fd * sd + Fyf * cd + Fyr - S.m * g * Math.sin(this.bank);
    const Mz = S.a * (Fd * sd + Fyf * cd) - S.b * Fyr + Mesc;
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
    this.axF = lerp(this.axF, clamp(axRaw, -28, 22), 0.08);
    this.ayF = lerp(this.ayF, clamp(Fy / S.m, -28, 28), 0.08);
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
    if (this.world.collideVeh) return this.world.collideVeh(this);
    const hl = this.S.half.l, hw = this.S.half.w, R = hl + 0.5;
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
    const S = this.S, P = this.wheelPts(), W = this.world, city = W.isCity, av = Math.abs(this.vx);
    let curb = 0, bump = 0, off = 0;
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = P[i], hh = W.heightAt(wx, wz);
      if (city && hh > this.wheelH[i] + 0.05 && av > 0.5) {
        this.emit('curb', { v: av });
        this.pv += (i < 2 ? -1 : 1) * Math.min(av, 12) * 0.035;
        this.rv += (i % 2 ? 1 : -1) * Math.min(av, 12) * 0.03;
        this.vx *= 0.985;
      }
      this.wheelH[i] = hh;
      if (city) { if (hh > 0.05) curb++; }
      else { const q = this.surf[i] = W.surfaceAt(wx, wz); bump += q.bump; if (q.off) off++; if (q.bump && av > 4) { this.pv += (Math.random() - 0.5) * q.bump * Math.min(av, 40) * 0.05; this.rv += (Math.random() - 0.5) * q.bump * Math.min(av, 40) * 0.06; } }
    }
    this.onCurb = curb; this.bump = bump; this.offCount = off;
    const [hFL, hFR, hRL, hRR] = this.wheelH, yy = (hFL + hFR + hRL + hRR) / 4, sp = ((hFL + hFR) - (hRL + hRR)) / 2 / (S.a + S.b), sr = ((hFL + hRL) - (hFR + hRR)) / 2 / S.track;
    let pT, rT;
    if (city) { this.y = lerp(this.y, yy, 0.25); this.grade = 0; this.bank = 0; this.load = 1; pT = -sp; rT = sr; this.sp = this.sr = 0; }
    else { // 경사·뱅크·둔덕: 노면을 그대로 따라가고 하중만 변화
      this.grade = Math.atan(sp); this.bank = Math.atan(sr);
      const vyc = this.vx * sp; const az = clamp((vyc - this.vyc) / dt, -30, 30); this.vyc = vyc; this.load = lerp(this.load, clamp(1 + az / 9.81, 0.35, 1.9), 0.04);
      this.y = yy; pT = 0; rT = 0; this.sp = -this.grade; this.sr = this.bank;
    }
    pT -= this.axF * 0.0055 * S.soft; rT += this.ayF * 0.0075 * S.soft;
    const w = 10 + (1 - S.soft) * 6, z = 0.55;
    this.pv += (w * w * (pT - this.pitch) - 2 * z * w * this.pv) * dt; this.pitch += this.pv * dt;
    this.rv += (w * w * (rT - this.roll) - 2 * z * w * this.rv) * dt; this.roll += this.rv * dt;
  }

  get gearLabel() {
    if (this.trans === 'auto') return this.sel === 'D' ? (this.S.box === 'ev' ? 'D' : (this.paddle && this.S.G ? 'M' : 'D') + this.gear) : this.sel;
    return this.mgear === 0 ? 'N' : this.mgear < 0 ? 'R' : String(this.mgear);
  }
}
