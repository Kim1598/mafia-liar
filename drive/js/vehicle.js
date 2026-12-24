// 차량 물리 엔진: 네 바퀴를 따로 계산한다
//  · 타이어: 이완 길이가 있는 종·횡 슬립, 복합 슬립 마찰 곡선, 하중 민감도, 온도
//  · 서스펜션: 스프링·감쇠기·스태빌라이저·범프 스톱, 차체의 상하·앞뒤·좌우 자유도 (도약과 착지 포함)
//  · 구동계: 엔진 관성·터보 지연 → 클러치/토크컨버터 → 변속기 → 차동장치 → 바퀴를 한 번에 푸는 암시적 해법
//  · 보조장치: ABS, 구동력 제어(TC), 자세 제어(ESC)   · 충돌: 접촉점 충격량(회전·마찰 포함)
// 좌표: h=0이면 +Z를 향함. 앞 f=(sin h, cos h), 왼쪽 l=(cos h, −sin h). 바퀴 순서 FL FR RL RR
import { clamp, lerp, DEG, wrap, obbAabb, obbCircle } from './util.js';
import { CARS, SPEC, G0, RPM, RHO, AUTO, AUTO_R, FIN_A, MAN, MAN_R, FIN_M, torqueMax, hybridForce } from './cars.js';
export * from './cars.js';

const ROAD = { mu: 1, drag: 0, bump: 0, pk: 1, loose: 0 }, UP = [[14, 48], [27, 84], [42, 122], [56, 158], [70, 192]], CP0 = 0.0026, SUB = 4;
// 드리프트 조정값. ang: 핸들을 끝까지 꺾었을 때 눕는 각도(구동 방식별) · hold: 속도가 유지되는 핸들 비율 · rate: 자세가 바뀌는 빠르기(라디안/초)
export const DR = { keep: 0.8, ang: { R: 0.85, A: 0.72, F: 0.55 }, on: 0.3, full: 0.85, live: 0.5, opp: 0.45, hold: 0.78, kb: 4, rate: 1.9, in: 2.6, out: 1.2, w: 6.5, kr: 9, cap: 2, push: 0.36, lev: [0.7, 0.85, 1], grip: [0, 0.05, 0.1], aid: [0, 0.6, 1], line: 0.5, edge: 0.9, keepA: 0.6, soft: 0.25, gate: 0.4, cs: 2.5, cd: 0.3, d: [1.1, 0.2, -0.45], p: [0.5, 0.15, -0.35] };
// 토크컨버터: 펌프(엔진 부하) 또는 터빈(출력) 토크
function converter(we, wt, turbine) {
  const q = wt / Math.max(we, 8); if (q < 1) { const s = q < -0.99 ? -0.99 : q, p = CP0 * (1 - s ** 8) * we * we; return turbine ? p * (q < 0.85 ? 2 - Math.max(q, 0) / 0.85 : 1) : p; }
  return -CP0 * Math.min(q ** 8 - 1, 3) * 0.6 * Math.max(we * we, 2500);
}
const sedanFriction = rpm => 14 + rpm * 0.0055 + (rpm / 1000) ** 2 * 0.9;

// 제원에서 한 번만 계산하면 되는 값
const derived = new WeakMap();
function derive(S) {
  let D = derived.get(S); if (D) return D; const L = S.a + S.b, t = S.track, mf = S.m * S.b / L / 2, mr = S.m * S.a / L / 2, w = 2 * Math.PI * S.fr, kf = mf * w * w, kr = mr * (w * 1.08) ** 2;
  const Kt = S.m * G0 * S.hcg / (S.rg * DEG), Ka = Math.max(0, Kt - (kf + kr) * t * t / 2), F = S.drive === 'F' ? 1 : S.drive === 'A' ? S.split : 0;
  D = { L, lo: [S.a, S.a, -S.b, -S.b], la: [t / 2, -t / 2, t / 2, -t / 2], F0: [mf * G0, mf * G0, mr * G0, mr * G0], kz: [kf, kf, kr, kr], cz: [kf, kf, kr, kr].map((k, i) => 2 * S.zeta * Math.sqrt(k * (i < 2 ? mf : mr))), kaf: Ka * S.arb / (t * t), kar: Ka * (1 - S.arb) / (t * t),
    Iy: S.m * S.a * S.b * 0.92, Ix: 0.62 * S.m * t * t / 4, ws: [F / 2, F / 2, (1 - F) / 2, (1 - F) / 2], F, driven: F > 0 && F < 1 ? 4 : 2, B: Math.tan(Math.PI / (2 * S.C)), apF: S.ap * 1.13, apR: S.ap * 0.93, Tpk: Math.max(...S.TQ.map(q => q[1])), sx: 0.2, sy: 0.42 };
  derived.set(S, D); return D;
}

export class Vehicle {
  constructor(world) {
    this.world = world; this.S = SPEC; this.id = 'sedan'; this.D = derive(SPEC);
    this.trans = 'auto'; this.assist = 2; this.paddle = false; this.steerHelp = false; this.slide = false; this.aid = false; this.draft = 0; this.handling = 1;
    for (const k of ['w', 'sk', 'sa', 'fx', 'fy', 'fz', 'sus', 'gh', 'gv', 'temp', 'rho', 'rot', 'sv', 'px', 'pz', 'kA', 'kB', 'kS', 'kd', 'mu', 'vl', 'vt', 'tb', 'td', 'B', 'wn', 'lk', 'smoke', 'pk', 'ikx', 'iay']) this[k] = new Float64Array(4);
    this.M = new Float64Array(16); this.M0 = new Float64Array(16); this.B0 = new Float64Array(4); this.ws = new Float64Array(4); this._p = {}; this.hint = 0;
    this.reset(0, 0, 0);
  }
  setCar(id, spec) { this.id = CARS[id] ? id : 'sedan'; this.S = spec || CARS[this.id]; this.D = derive(this.S); }
  reset(x, z, h) {
    Object.assign(this, {
      x, z, h, y: 0, vx: 0, vy: 0, r: 0, hv: 0, th: 0, thv: 0, ph: 0, phv: 0, axF: 0, axRaw: 0, ayF: 0, air: 0,
      steerDeg: 0, delta: 0, dL: 0, dR: 0, engineOn: false, we: 0, rpm: 0, starting: 0, boost: 0, ft: 0,
      sel: 'P', gear: 1, mgear: 0, throttle: 0, brake: 0, clutch: 0, hand: true, hold: false,
      shiftT: 0, shiftD: 0, tcI: 0, spin: 0, skid: 0, dft: 0, dfT: 0, dfK: 0, dfA: 1, dfM: 0, dfL: 0, dfS: 0, dfH: 0, dfD: 0, dfP: 0, q: 0, bg: 0, bt: 0, bv: 0, aF: 0, rC: 0, need: 0, over: 0, tl: 0, tr: 0, lx: 0, lw: 0, le: 0, pathR: 0, st: 0, stS: 0, thS: 0, tX: 0, tY: 0, Tc: 0, cap: 0, axT: 0, limT: 0, G: 0,
      pitch: 0, roll: 0, sp: 0, sr: 0, wheelH: [0, 0, 0, 0], onCurb: 0, odo: 0, events: [], held: true, grade: 0, bank: 0, gearTimer: 0, brakeAgo: 99,
      absOn: false, tcOn: false, escOn: false, bump: 0, offCount: 0, surf: [ROAD, ROAD, ROAD, ROAD], parkHold: false, tcCut: 1, slipS: 0, pop: 0, scr: 0, scx: 0, scz: 0, snx: 0, snz: 0,
    });
    for (const k of ['w', 'sk', 'sa', 'fx', 'fy', 'sus', 'gv', 'rho', 'sv', 'tb', 'td', 'lk', 'smoke']) this[k].fill(0);
    this.temp.fill(78); this.fz.set(this.D.F0); this.hint = -1; this.settle();
  }
  // 지금 위치의 지면 위에 자세를 맞춰 놓는다 (튕김 없이)
  settle() {
    this.sense(1 / 120, true); const g = this.gh, D = this.D, t = this.S.track; this.y = (g[0] + g[1] + g[2] + g[3]) / 4;
    this.y = (g[0] + g[1]) / 2 * (D.lo[2] / (D.lo[2] - D.lo[0])) + (g[2] + g[3]) / 2 * (D.lo[0] / (D.lo[0] - D.lo[2])); this.th = -((g[0] + g[1]) - (g[2] + g[3])) / 2 / D.L; this.ph = ((g[0] + g[2]) - (g[1] + g[3])) / 2 / t; this.hv = this.thv = this.phv = 0; this.attitude();
  }
  // 이미 굴러가는 상태로 놓는다 (복귀, 상대 차 배치)
  roll2(v) { this.vx = v; for (let i = 0; i < 4; i++) this.w[i] = v / this.S.rw; }

  // 브레이크를 밟고 있거나 방금(1.5초 안) 밟았다 뗐으면 인정 (휴대폰에서 한 손가락으로 페달과 버튼을 연달아 누르기 위함)
  get braking() { return this.brake >= 0.1 || (this.brakeAgo < 1.5 && Math.abs(this.vx) < 0.5); }
  get kmh() { return this.vx * 3.6; }
  get speed() { return Math.abs(this.vx); }
  get kmhG() { return Math.hypot(this.vx, this.vy) * 3.6; } // 땅 위를 나아가는 속도 (옆으로 미끄러질 때도)
  // 차체 중심(모델 기준점)의 월드 좌표
  centerPos(o = {}) { const c = this.S.centerOff; o.x = this.x + Math.sin(this.h) * c; o.z = this.z + Math.cos(this.h) * c; return o; }
  // 속도에 맞춘 핸들 최대각: 서킷에서는 고속일수록 줄여 휴대폰 기울기로도 섬세하게 조향
  steerLock() {
    const S = this.S; if (!this.steerHelp) return S.lock;
    const v = Math.max(Math.hypot(this.vx, this.vy), 4), ay = G0 * S.mu * (1 + RHO * S.ClA * v * v / (S.m * G0)) * (this.world.grip || 1), slide = Math.max(0, Math.abs(Math.atan2(this.vy, Math.max(Math.abs(this.vx), 3))) - 0.08) * (1 - this.dft);
    return clamp((Math.atan(this.D.L * ay / (v * v)) / DEG + 4.6 + slide / DEG * 1.3) * S.ratio, 60, S.lock);
  }
  wheelPts() { this.place(); return [0, 1, 2, 3].map(i => [this.px[i], this.pz[i]]); }
  place() { const s = Math.sin(this.h), c = Math.cos(this.h), { lo, la } = this.D; for (let i = 0; i < 4; i++) { this.px[i] = this.x + s * lo[i] + c * la[i]; this.pz[i] = this.z + c * lo[i] - s * la[i]; } }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ───── 조작 요청 ─────
  paddleShift(d) {
    const S = this.S; if (!S.G || S.box === 'ev' || this.sel !== 'D') return false;
    const g = this.gear + d; if (g < 1 || g > S.G.length) return false;
    if (d < 0 && this.vx / S.rw * S.G[g - 1] * S.fin * RPM > S.redline * 1.03) { this.emit('msg', { text: '속도가 높아 저단 변속이 거부되었습니다' }); return false; }
    this.change(d); return true;
  }
  change(d) { this.gear += d; this.shiftT = this.S.shift * (d > 0 ? 1 : 0.9); this.shiftD = d; this.gearTimer = d > 0 ? 0.25 : 0.14; if (d > 0 && this.ft > 0.6) this.pop = 1; this.emit('dct', { d }); }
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
    this.mgear = g;
    this.emit('shift', { sel: g });
    return true;
  }

  // ───── 변속 판단 (1/120초마다) ─────
  gearing(dt) {
    const S = this.S, on = this.engineOn; if (this.shiftT > 0) this.shiftT -= dt; this.gearTimer -= dt;
    if (!S.G) { // 연습용 세단
      if (this.trans === 'auto') { if (this.sel === 'D' && on) this.shiftLogic(); this.G = (this.sel === 'D' ? AUTO[this.gear - 1] : this.sel === 'R' ? -AUTO_R : 0) * FIN_A; this.parkHold = this.sel === 'P'; } else { const g = this.mgear; this.G = (g > 0 ? MAN[g - 1] : g < 0 ? -MAN_R : 0) * FIN_M; this.parkHold = false; }
      return;
    }
    if (this.sel === 'D' && on && S.box !== 'ev' && !(this.paddle && this.vx > 3)) this.dctLogic();
    this.G = (this.sel === 'D' ? S.G[Math.min(this.gear, S.G.length) - 1] : this.sel === 'R' ? -S.GR : 0) * S.fin; this.parkHold = this.sel === 'P';
  }
  dctLogic() {
    if (this.shiftT > 0) return; const S = this.S, g = this.gear, k = (this.dft > 0.3 ? Math.hypot(this.vx, this.vy) * 1.1 : this.vx) / S.rw * S.fin * RPM, thr = this.throttle, rpm = k * S.G[g - 1];
    const sport = clamp(Math.max(thr, this.world.isCity ? 0 : 0.75), 0, 1), up = lerp(S.idle + (S.redline - S.idle) * 0.24, S.redline * 0.985, sport ** 1.2), dn = lerp(S.idle + (S.redline - S.idle) * 0.08, S.redline * 0.66, sport ** 1.6);
    const eng = Math.max(rpm, Math.min(this.we * RPM, rpm * 1.15)); // 바퀴가 조금 미끄러질 때는 실제 엔진 회전수로 변속
    if (g < S.G.length && eng > up && this.gearTimer <= 0) this.change(1);
    else if (g > 1 && rpm < dn && k * S.G[g - 2] < S.redline * 0.95 && this.gearTimer <= 0) this.change(-1);
  }
  shiftLogic() {
    const kmh = this.vx * 3.6, thr = this.throttle ** 1.3, g = this.gear; if (this.shiftT > 0) return;
    const rpmT = this.vx / this.S.rw * AUTO[g - 1] * FIN_A * RPM;
    if (g < 6 && (kmh > lerp(UP[g - 1][0], UP[g - 1][1], thr) || rpmT > 6150)) { this.gear++; this.shiftT = 0.35; this.emit('autoshift', { gear: this.gear }); }
    else if (g > 1 && kmh < lerp(UP[g - 2][0], UP[g - 2][1], thr) * 0.62) { this.gear--; this.shiftT = 0.25; this.emit('autoshift', { gear: this.gear }); }
  }

  // ───── 1 스텝 (dt = 1/120) ─────
  step(dt) {
    const S = this.S, D = this.D;
    if (this.starting > 0) { this.starting -= dt; this.we = lerp(this.we, 260 / RPM, 0.08); if (this.starting <= 0) { this.engineOn = true; this.we = S.box === 'ev' ? 0 : Math.max(1250, S.idle * 1.3) / RPM; this.emit('engineon'); } }
    if (this.brake >= 0.1) this.brakeAgo = 0; else this.brakeAgo += dt;
    // 조향: 안쪽 바퀴가 더 꺾이는 애커먼 배치
    const sd = this.lw > 0 ? this.steerDeg + (this.lx - this.steerDeg) * this.lw * (1 - this.dft) : this.steerDeg; let d = -clamp(sd, -S.lock, S.lock) * DEG / S.ratio; // lx, lw: 라인 도우미가 권하는 핸들 각도와 그 비중
    this.st = clamp(-this.steerDeg / Math.max(60, this.steerLock()), -1, 1);
    if (this.dft > 0 && this.vx > 1) { const mx = Math.max(S.lock / S.ratio, 40) * DEG; d += (clamp(Math.atan2(this.vy + this.r * S.a, this.vx) + this.aF, -mx, mx) - d) * this.dft; } // 드리프트 중 앞바퀴는 저절로 가는 방향을 향하고(카운터 스티어), 핸들은 거기서 얼마나 안쪽을 볼지(aF)만 정한다
    this.delta = d; { const k = Math.tan(d) / D.L, q = 0.6 * S.track / 2; this.dL = Math.atan(Math.tan(d) / (1 - k * q)); this.dR = Math.atan(Math.tan(d) / (1 + k * q)); }
    this.gearing(dt); this.sense(dt);
    const vx0 = this.vx, h = dt / SUB; this.absOn = this.tcOn = this.escOn = false; this._ay = 0;
    this.cL = Math.cos(this.dL); this.sL = Math.sin(this.dL); this.cR = Math.cos(this.dR); this.sR = Math.sin(this.dR);
    this.lev = this.assist === true ? 2 : this.assist | 0; this.drifting(dt); this.wet = this.world.grip || 1; this.prep(); for (let k = 0; k < SUB; k++) this.sub(h);
    if (!(Number.isFinite(this.vx) && Number.isFinite(this.x) && Number.isFinite(this.y) && Number.isFinite(this.r))) { const g = this._good || [0, 0, 0]; const keep = { engineOn: this.engineOn, sel: this.sel, mgear: this.mgear, hand: this.hand, odo: this.odo }; this.reset(...g); Object.assign(this, keep); if (this.engineOn) this.we = S.idle / RPM; }
    else if (this.offCount < 4) (this._good || (this._good = [0, 0, 0])).splice(0, 3, this.x, this.z, this.h);
    this.rpm = Math.max(0, this.we * RPM);
    if (this.engineOn && !S.G && this.rpm < 300) { this.engineOn = false; this.emit('stall'); }
    const ax = (this.vx - vx0) / dt - this.vy * this.r; this.axRaw = ax; this.axF = lerp(this.axF, clamp(ax, -60, 40), 0.08); this.ayF = lerp(this.ayF, clamp(this._ay / SUB, -70, 70), 0.08);
    // 타이어 온도, 미끄럼 소리·연기
    const Q = this.surf; let sk = 0, sl = 0; const tw = S.tw < 130 ? 92 : 84, va = Math.hypot(this.vx, this.vy);
    for (let i = 0; i < 4; i++) {
      const P = (Math.abs(this.fx[i] * (this.w[i] * S.rw - this.vl[i])) + Math.abs(this.fy[i] * this.vt[i])) / D.F0[i]; this.temp[i] += (P * 2.1 - (this.temp[i] - 30) * (0.018 + va * 0.0011)) * dt; if (this.temp[i] > 170) this.temp[i] = 170;
      this.rot[i] += this.w[i] * dt; const slide = clamp((this.rho[i] - 1.05) * 0.8, 0, 1) * clamp((this.sv[i] - 1.2) / 5, 0, 1) * clamp(this.fz[i] / D.F0[i] * 1.6, 0, 1); this.smoke[i] = Q[i].loose ? 0 : slide * clamp((this.temp[i] - 60) / 45, 0.25, 1.4);
      const cry = Q[i].loose ? 0 : clamp((this.rho[i] - 0.82) * 1.3, 0, 1.2) * clamp((this.sv[i] - 0.7) / 2.4, 0, 1) * clamp(this.fz[i] / D.F0[i] * 1.5, 0, 1); if (cry > sk) sk = cry; if (this.ws[i] > 0) sl = Math.max(sl, (this.w[i] * S.rw - this.vl[i]) / 4);
    }
    this.skid = sk; this.slipS = sl; this.spin = this.rot[0]; this.pop = Math.max(0, this.pop - dt * 9);
    this.collideStatic(); this.attitude();
  }

  // 드리프트 (서킷). 실제 드리프트에서 운전자가 하는 일을 이렇게 나눈다
  //  · 각도: 핸들을 꺾은 만큼 눕고, 풀면 펴지고, 반대로 꺾으면 반대쪽으로 넘어간다
  //  · 속도: 가속을 밟고 있으면 뒷바퀴를 미끄러지는 방향에 맞춰 헛돌려 속도를 지킨다. hold보다 더 꺾으면 속도를 죽이며 안쪽으로 파고든다
  // 시작: 사이드 브레이크. 드리프트 세팅(slide)이면 크게 꺾기, 꺾으며 브레이크, 좌우로 흔들기, 꺾은 채 가속을 뗐다 밟기로도 시작한다
  drifting(dt) {
    const S = this.S, v = Math.hypot(this.vx, this.vy), be = this.vx > 1 ? Math.atan2(this.vy, this.vx) : 0, ab = Math.abs(be), st = this.st, as = Math.abs(st), thr = this.throttle, go = Math.max(thr, this.brake * 0.8), n = this.aid ? this.need : 0, hold = Math.abs(n) > 0.4 && st * n > 0 && as > 0.12, ak = this.aid ? DR.aid[this.lev] : 0; let on = false;
    this.dfM = this.hand && as > 0.25 && v > 5 ? 1 : this.dfM > 0 && this.dft > 0 && as > 0.25 && st * this.dfS >= 0 ? this.dfM : Math.max(0, this.dfM - dt / 0.35); // dfM: 사이드 브레이크로 직접 건 드리프트 (꺾고 있는 동안은 직선에서도 이어진다)
    const gate = Math.max(this.dfM, lerp(1, clamp((st > 0 ? this.tl : this.tr) / DR.gate, 0, 1), ak)); // gate: 저절로 걸리는 드리프트는 도우미가 그쪽으로 휘는 길에서만 눕힌다 (직선에서는 저절로 펴진다)
    if (!this.world.isCity && this.steerHelp && v > 5 && this.vx > 1) {
      let start = this.hand; if (start || this.slide) this.dfA = 1; else if (this.dft <= 0) this.dfA = DR.soft; // dfA: 레이싱 세팅에서 보조를 줄여 저절로 흐른 뒤는 작은 각도로 잡아 주기만 한다
      if (ab > 0.2 && thr > 0.5 && (this.slide || this.lev < 2)) start = true;
      if ((this.slide || this.dfL > 0) && !start && v > 8) { this.dfH = as > 0.75 && thr > 0.3 ? this.dfH + dt : 0; start = gate > 0.5 && (this.dfH > 0.1 || (this.brake > 0.2 && as > 0.45) || (as > 0.4 && (Math.abs(st - this.stS) > 0.95 || thr - this.thS > 0.5))); if (start && this.dft < 0.1) this.dfK = 0.45; }
      if (start) this.dfT = 0.7; else if (this.dfT > 0 && go > 0.12 && (ab > 0.15 || as * gate > DR.live || hold)) this.dfT = Math.max(this.dfT, 0.25); else this.dfT -= dt;
      on = this.dfT > 0; this.dfL = on ? 1.2 : this.dfL - dt; // 막 끝난 드리프트는 1.2초 안에 크게 꺾으면 다시 이어진다
    } else this.dfT = this.dfL = 0;
    this.dfK -= dt; this.stS += (st - this.stS) * Math.min(1, dt / 0.25); this.thS += (thr - this.thS) * Math.min(1, dt / 0.25); this.dft = clamp(this.dft + (on ? dt / 0.12 : -dt / 0.3), 0, 1);
    if (this.dft > 0) { if (ab > 0.06) this.dfS = -Math.sign(be); // 지금 누운 쪽. 반대로 조금 푸는 것은 라인 수정이고, 크게 꺾어야(opp) 반대쪽으로 넘어간다
      const bw = clamp(((st > 0 ? this.tl : this.tr) - 0.15) * 5, 0, 1), am = ak * (1 - this.dfM * (1 - bw)); // bw: 그쪽으로 휘는 길인가, am: 직접 건 드리프트를 직선에서 이어 갈 때는 길에 맞추지 않는다
      const q = ak ? lerp(as - this.dfM * Math.max(0, as - DR.hold), clamp(Math.max(Math.abs(n) * DR.hold, DR.hold + (this.over - 1) * 1.8), 0, 1), am) : as, u = q / DR.hold, w = (q - DR.hold) / (1 - DR.hold), f = clamp((as - DR.on) / (DR.full - DR.on), 0, 1) * (st * this.dfS < 0 ? clamp((as - DR.opp) / 0.3, 0, 1) : 1); this.bg = -Math.sign(st) * (S.dang || DR.ang[S.drive] || DR.ang.R) * this.dfA * (hold ? Math.max(f, DR.keepA) : f) * gate * (0.35 + 0.65 * Math.min(1, go * 1.3)); this.dfD = u < 1 ? lerp(DR.d[0], DR.d[1], u) : lerp(DR.d[1], DR.d[2], w); this.dfP = u < 1 ? lerp(DR.p[0], DR.p[1], u) : lerp(DR.p[1], DR.p[2], w);
      const k = DR.w, m = this.hand || this.dfK > 0 ? DR.in : st * this.dfS > -0.3 && Math.abs(this.bg) < ab ? DR.out : DR.rate; this.bv = clamp(this.bv + ((this.bg - this.bt) * k * k - 2 * k * this.bv) * dt, -m, m); this.bt = clamp(this.bt + this.bv * dt, be - 0.35, be + 0.35); // 각도는 부드럽게 따라간다 (실제 영상: 40°에서 반대쪽 40°까지 1초 남짓)
      // 방향은 접지 주행과 똑같이 듣는다: 같은 핸들 비율이면 같은 구심력. 뒷바퀴가 내는 몫(rC)을 뺀 나머지를 앞바퀴가 낸다
      const y = 1 - Math.min(1, as / 0.8), cf = this.mu[0] * this.fz[0] + this.mu[1] * this.fz[1], cr = this.mu[2] * this.fz[2] + this.mu[3] * this.fz[3], y1 = Math.sign(st) * (1 - y * y), yn = n ? lerp(y1, clamp(n, -1.1, 1.1), lerp(DR.line, DR.edge, this.le) * am * Math.max(clamp(st * Math.sign(n) * 4 + 0.5, 0, 1), bw)) : y1, x = clamp((yn * (cf + cr) * 0.98 - this.rC) / (cf + 1) + (be - this.bt) * DR.cs + (this.pathR - this.bv - this.r) * DR.cd, -1, 1), D = this.D; this.q = q; // 뒤가 정한 것보다 더 돌면 카운터 스티어를 더 준다
      this.aF += (Math.tan(Math.asin(x) / S.C) / D.B * D.apF * (this.pk[0] || 1) - this.aF) * Math.min(1, dt / 0.05);
    } else { this.dfS = this.bg = this.bv = this.aF = this.rC = 0; this.bt = be; }
  }

  // 바퀴 아래 노면 높이와 재질
  sense(dt, init) {
    const W = this.world, city = W.isCity, av = Math.hypot(this.vx, this.vy), lim = Math.max(1.4, av * 0.7) * dt; let bump = 0, off = 0, curb = 0; this.place();
    for (let i = 0; i < 4; i++) {
      let y, q = ROAD; if (W.probe) { const p = W.probe(this.px[i], this.pz[i], this, this._p); y = p.y; q = p.surf; } else y = W.heightAt ? W.heightAt(this.px[i], this.pz[i]) : 0;
      if (init) { this.gh[i] = y; this.gv[i] = 0; } else { if (city && y > this.wheelH[i] + 0.05 && av > 0.5) { this.emit('curb', { v: av }); this.vx *= 0.985; } this.gv[i] = clamp(y - this.gh[i], -lim, lim) / dt; }
      this.wheelH[i] = y; this.surf[i] = q; bump += q.bump; if (q.off) off++; if (city && y > 0.05) curb++;
    }
    this.bump = bump; this.offCount = off; this.onCurb = curb;
  }
  // 그림에 쓰는 자세: 지면 기울기(sp, sr) + 차체의 상대 움직임(pitch, roll)
  attitude() { const g = this.gh, sg = ((g[0] + g[1]) - (g[2] + g[3])) / 2 / this.D.L, sb = ((g[0] + g[2]) - (g[1] + g[3])) / 2 / this.S.track; this.grade = Math.atan(sg); this.bank = Math.atan(sb); this.sp = -this.grade; this.sr = this.bank; this.pitch = Math.atan(this.th) - this.sp; this.roll = Math.atan(this.ph) - this.sr; }

  // ───── 엔진 토크 (Nm) ─────
  engineTq(thr, h) {
    const S = this.S, rpm = this.we * RPM, x = rpm / S.redline, fr = S.G ? this.D.Tpk * (0.05 + 0.09 * x + 0.12 * x * x) : sedanFriction(rpm);
    if (!this.engineOn) return -clamp(this.we * 4, -30, 30) - (this.we > 5 ? fr * 0.6 : 0);
    if (rpm > S.redline) this.limT = S.G ? 0.028 : 0.01; else this.limT -= h; if (this.limT > 0) { this.pop = Math.max(this.pop, thr > 0.5 && S.G ? 0.7 : 0); return -fr; }
    const idle = clamp(0.1 + (S.idle - rpm) * (S.G ? 0.9 / S.idle : 0.0025), 0, 0.34) + (this.trans === 'manual' && this.mgear !== 0 && this.clutch < 0.9 ? clamp((1150 - rpm) * 0.0012, 0, 0.42) : 0);
    this.ft += (Math.max(thr, idle) - this.ft) * Math.min(1, h / 0.028); let T = torqueMax(rpm, S.TQ);
    if (S.lag) { const want = clamp((x - 0.14) / 0.22, 0, 1) * clamp(Math.max(thr, this.throttle) * 1.15, 0, 1); this.boost += (want - this.boost) * Math.min(1, h * (want > this.boost ? (0.5 + 1.3 * x) / S.spool : 2.4)); T *= 1 - S.lag * (1 - this.boost); }
    return this.ft * (T + fr) - fr;
  }

  // 한 스텝 동안 거의 변하지 않는 값: 바퀴별 마찰계수, 노면별 최대 슬립
  prep() {
    const S = this.S, wet = (this.world.grip || 1) * (1 + DR.grip[this.lev] * this.dft), T0 = S.tw < 130 ? 92 : 84, { mu, fz, temp, surf, pk, ikx, iay } = this, F0 = this.D.F0;
    for (let i = 0; i < 4; i++) {
      const q = surf[i], ld = Math.max(fz[i] / F0[i], 0.25), dT = (temp[i] - T0) / S.tw, k = pk[i] = q.pk || 1;
      mu[i] = S.mu * wet * (q.loose ? Math.min(1, q.mu * S.loose) : q.mu) * (i < 2 ? S.gf : S.gr) * Math.pow(ld, -S.ls) * (1 - Math.min(S.tw < 130 ? 0.09 : 0.055, dT * dT)); ikx[i] = 1 / (S.kp * k); iay[i] = 1 / ((i < 2 ? this.D.apF : this.D.apR) * k);
    }
  }
  // ───── 부분 적분 (1/480초) ─────
  sub(h) {
    const S = this.S, D = this.D, lo = D.lo, la = D.la, F0 = D.F0, kz = D.kz, cz = D.cz, w = this.w, sk = this.sk, sa = this.sa, fx = this.fx, fy = this.fy, fz = this.fz, gh = this.gh, gv = this.gv, sus = this.sus, kA = this.kA, kB = this.kB, kS = this.kS, kd = this.kd, mu = this.mu, vl = this.vl, vt = this.vt, tb = this.tb, td = this.td, rho = this.rho, surf = this.surf, ws = this.ws, lk = this.lk, ikx = this.ikx, iay = this.iay, sv = this.sv;
    const R = S.rw, t = S.track, L = D.L, vx = this.vx, vy = this.vy, r = this.r, lev = this.lev, city = this.world.isCity, sedan = !S.G, brake = this.brake, throttle = this.throttle, TR = S.tr;
    const v2 = vx * vx + vy * vy, va = Math.sqrt(v2), down = vx > 0 ? RHO * v2 * S.ClA * (1 - this.draft * 0.12) : 0, dnF = down * S.af, dnR = down - dnF, y = this.y, th = this.th, ph = this.ph, hv = this.hv, thv = this.thv, phv = this.phv;
    // 1) 서스펜션 → 바퀴 하중
    for (let i = 0; i < 4; i++) { const g = gh[i] += gv[i] * h, e = g - y + lo[i] * th - la[i] * ph, dv = gv[i] - hv + lo[i] * thv - la[i] * phv; sus[i] = e; let F = F0[i] + kz[i] * e + cz[i] * dv / (1 + (dv < 0 ? -dv : dv) * 0.7); if (e > TR) F += kz[i] * 7 * (e - TR) + (dv > 0 ? cz[i] * 1.2 * dv : 0); fz[i] = F; }
    { const a = D.kaf * (sus[0] - sus[1]), b = D.kar * (sus[2] - sus[3]); fz[0] += a; fz[1] -= a; fz[2] += b; fz[3] -= b; }
    let N = 0; for (let i = 0; i < 4; i++) { if (fz[i] < 0) fz[i] = 0; N += fz[i]; }
    this.air = N < 1 ? this.air + h : 0;
    // 2) 접지점 속도와 타이어 상태 (이완 길이로 늦게 따라오는 슬립)
    const dft = this.dft, C = S.C, Bm = D.B, hy = h / D.sy, hx = h / D.sx;
    for (let i = 0; i < 4; i++) {
      const cx = vx - r * la[i], cy = vy + r * lo[i], c = i === 0 ? this.cL : i === 1 ? this.cR : 1, s = i === 0 ? this.sL : i === 1 ? this.sR : 0, a = vl[i] = cx * c + cy * s, b = vt[i] = cy * c - cx * s, wr = w[i] * R; let V = Math.sqrt(a * a + b * b); if (wr > V) V = wr; else if (-wr > V) V = -wr;
      const q = sa[i] = (sa[i] - hy * b) / (1 + hy * V), A = 1 / (1 + hx * V), ay = q * iay[i], kx = sk[i] * ikx[i], ro = Math.sqrt(ay * ay + kx * kx); rho[i] = ro;
      let sn = Math.sin(C * Math.atan(Bm * ro)); if (dft && ro > 1) sn += (1 - sn) * DR.keep * dft;
      kS[i] = mu[i] * fz[i] * (ro > 1e-4 ? sn / ro : C * Bm); kA[i] = A * (sk[i] - hx * a); kB[i] = hx * R * A; kd[i] = V < 4 ? (1 - V / 4) * fz[i] * 2.6 : 0;
    }
    // 3) 제동: 하중 비례 배분 + ABS (횡력이 쓰고 남은 접지력까지만)
    const pedal = brake > 0 ? Math.pow(brake > 1 ? 1 : brake, 1.2) * S.mu * this.wet * (S.m * G0 + down) * 1.03 * S.brk : 0, share = S.G && lev ? clamp((fz[0] + fz[1]) / (N + 1) + 0.03, S.bias, 0.86) : S.bias, abs = va > 1.4 && (lev > 0 || sedan) && pedal > 0;
    for (let i = 0; i < 4; i++) {
      const cap = mu[i] * fz[i]; let F = pedal * (i < 2 ? share : 1 - share) * 0.5;
      if (abs) { const uy = cap > 1 ? Math.min(1, Math.abs(fy[i]) / cap) : 0, lim = cap * Math.sqrt(Math.max(0.05, 1 - uy * uy * (i < 2 ? 0.82 : 0.96))) * 0.97 * clamp(1 - (-sk[i] * ikx[i] - 1.02) * 2.2, 0.05, 1); if (F > lim) { if (brake > 0.25 && va > 3) this.absOn = true; F = lim; } }
      if (this.hand && i > 1) F += cap * 1.5 + 300; let T = (F + S.crr * fz[i]) * R; if (this.parkHold && D.ws[i] > 0 && va < 1.5) T += 6000; if (this.hold) T += 9000; tb[i] = T;
    }
    // 4) 자세 제어
    let Mz = 0, cut = 1, dpx = 0, dpy = 0;
    if (dft > 0 && vx > 1) { // 드리프트: 정한 각도(bg)를 향해 차를 돌린다. 도는 힘은 타이어가 낼 수 있는 만큼까지만
      const be = Math.atan2(vy, vx), c = Math.cos(be), s = Math.sin(be), path = clamp(this.ayF * c - this.axF * s, -30, 30) / va, cap = (mu[2] * fz[2] + mu[3] * fz[3]) * DR.cap * DR.lev[lev]; this.pathR = path;
      Mz += dft * clamp((path - this.bv + clamp((be - this.bt) * DR.kb, -1.5, 1.5) - r) * S.Iz * DR.kr, -cap, cap);
      if (!this.hand && throttle > 0) { const g = S.mu * this.wet * S.m * G0, F = dft * throttle * Math.min(1, Math.abs(be) * 4) * clamp(this.dfP * g * throttle - this.tX * c - this.tY * s, 0, Math.min(DR.push * g, S.hp * 745 * 0.8 / va)); dpx = F * c; dpy = F * s; } // 옆으로 미끄러지며 잃는 속도를 엔진 힘 안에서 돌려준다
    } else if (lev && vx > 5 && !this.hand && !(sedan && city)) {
      const lim = (S.mu * this.wet * Math.max(fz[0] + fz[1] + fz[2] + fz[3], S.m * G0 * 0.8) * 0.98 / S.m + Math.abs(this.sr) * G0) / vx, ref = clamp(vx * this.delta / (L + 0.0026 * v2), -lim, lim), e = r - ref, g = lev > 1 ? 1 : 0.42, dead = (lev > 1 ? 0.05 : 0.11) + 0.06 * Math.abs(ref), cap = (mu[2] * fz[2] + mu[3] * fz[3]) * (lev > 1 ? 1.1 : 0.55); let m = 0;
      if (Math.abs(e) > dead && (r * ref <= 0 || Math.abs(r) > Math.abs(ref))) m = -Math.sign(e) * (Math.abs(e) - dead) * S.Iz * 9 * g;
      const vr = vy - S.b * r, over = Math.abs(Math.atan2(vr, vx)) - (lev > 1 ? 0.075 : 0.14) * this.pk[2]; if (over > 0) m += Math.sign(vr) * over * cap * 8 * g;
      m = clamp(m, -cap, cap); Mz += m; if (Math.abs(m) > cap * 0.12) { this.escOn = true; cut = 1 - 0.75 * Math.min(1, Math.abs(m) / cap); for (let i = 0; i < 4; i++) if (m * la[i] > 0) tb[i] += Math.abs(m) / t * R * 0.22; }
    }
    // 5) 엔진 → 클러치 → 바퀴
    const G = this.G, aG = Math.abs(G), tv = S.tv && this.sel !== 'P', eff = S.eff, driven = D.driven; let wd = 0; for (let i = 0; i < 4; i++) { ws[i] = tv && N > 1 ? fz[i] / N : D.ws[i]; wd += ws[i] * w[i]; }
    let room = 1e9; if (lev && !sedan && G) { // 구동바퀴가 버틸 수 있는 토크 (TC)
      const F = D.F, bl = Math.min(1, S.lsd[1] * 1.3), l0 = lev > 1 ? 0.95 : 1.4; let s = 0, sum = 0, a0 = 0; for (let i = 0; i < 4; i++) { if (!(ws[i] > 0)) continue; const c = mu[i] * fz[i], u = Math.min(1, fy[i] * fy[i] / (c * c + 1)); let a = c * Math.sqrt(1 - u * 0.94 > 0.03 ? 1 - u * 0.94 : 0.03), q = sk[i] * (G > 0 ? 1 : -1) * ikx[i] / l0; if (dft > 0 && i > 1) { const x = clamp(Math.abs(Math.atan2(vt[i], Math.abs(vl[i]) + 2)) + this.dfD, 0.15, 1.3); a += (c * Math.sin(x) - a) * dft; q /= 1 + (Math.max(1, Math.abs(sa[i] * iay[i]) * Math.tan(x) / l0) - 1) * dft; } else if (dft > 0) a *= 1 - 0.8 * dft * clamp((this.q - DR.hold) / (1 - DR.hold), 0, 1); if (q > s) s = q; if (tv) sum += a; else if (i & 1) { const m = Math.min(a, a0), x = (2 * m + (Math.max(a, a0) - m) * bl) / (i < 2 ? F : 1 - F); if (x < room) room = x; } else a0 = a; }
      if (tv) room = sum; room = room * (lev > 1 ? 0.96 : 1.14) * clamp(1 - (s - 1) * l0 * 1.6, 0.04, 1) * R;
    }
    let Te = 0, Tout = 0, slope = 0, Ceff = 0, wf = 0, cap = 0, thr = throttle * cut; const conv = sedan && this.trans === 'auto', ev = S.box === 'ev';
    if (ev) {
      this.we = Math.abs(wd * G); const rpm = this.we * RPM, dir = Math.sign(G) || 1, creep = Math.max(0, 1 - va / 2) * 0.03 * (brake > 0.02 ? 0 : 1);
      if (this.engineOn && G && !this.hold) { Te = rpm > S.redline ? 0 : Math.max(thr, creep) * torqueMax(rpm, S.TQ); if (throttle < 0.04 && va > 1.2) Te = -S.regen * S.m * G0 * R / aG * Math.min(1, va / 7) * Math.sign(vx * dir); const mx = room / aG / eff; if (Te > mx) { if (Te > mx * 1.05) this.tcOn = true; Te = mx; } }
      Tout = Te * G * eff; this.Tc = Te; this.ft = throttle;
    } else if (conv) { // 토크컨버터
      Te = this.engineTq(throttle * (this.shiftT > 0 ? 0.45 : 1), h); const we = Math.max(this.we, 0); let Tp = 0.004 * we; if (G) { Tp = converter(we, wd * G, 0); const a = converter(we, wd * G, 1); Tout = a * G * eff; slope = Math.max(0, a - converter(we, wd * G + 1, 1)) * G * G * eff; } this.we = Math.max(0, we + (Te - Tp) / S.IE * h);
    } else { // 마찰 클러치
      const Tpk = D.Tpk, k = Math.abs(wd * G), idle = S.idle / RPM, wl = idle + throttle * (S.redline * 0.5 / RPM - idle), go = S.G && this.shiftT <= 0 && k < wl * 0.97 && !(k > idle * 1.05 && this.gear > 1); // go: 출발 중(클러치가 미끄러지며 회전수 유지)
      let Td = 0; if (S.G) {
        if (this.shiftT > 0) thr = this.shiftD > 0 ? 0 : k > this.we ? 0.9 : 0.1;
        if (G) {
          const x = this.we * RPM / S.redline, fr = Tpk * (0.05 + 0.09 * x + 0.12 * x * x), T = torqueMax(this.we * RPM, S.TQ) * (1 - S.lag * (1 - this.boost)), mx = room / aG / eff; Td = T * throttle * cut; if (lev && Td > mx) { Td = mx; if (go && throttle > 0.2) this.tcOn = true; }
          if (go) { if (this.we > wl * 0.92) thr = Math.min(thr, clamp((Td + (wl - this.we) * Tpk * 0.03 + fr) / (T + fr), 0, 1)); } else if (lev) { const q = (mx + fr) / (T + fr); this.tcI = clamp(this.tcI + (q < thr ? (mx - this.Tc) / (mx + 20) * h * 7 : -h * 3), 0, 0.6); if (thr > q * (1 + this.tcI)) { if (thr > q * 1.12 && throttle > 0.2) this.tcOn = true; thr = q * (1 + this.tcI); } }
        }
      }
      if (this.hold) thr = Math.min(thr, this.rpm > S.redline * 0.62 ? 0 : 1); Te = this.engineTq(S.G ? thr : throttle, h);
      if (G && !this.hold) {
        if (!S.G) { const e = clamp((1 - this.clutch - 0.1) / 0.7, 0, 1), s = e * e * (3 - 2 * e); cap = s * s * 420; }
        else if (this.shiftT > 0) cap = Tpk * (this.shiftD > 0 ? 0.9 : 0.35);
        else if (!go) cap = Tpk * 1.7;
        else { const u = clamp((this.we - idle * 0.9) / (wl * 0.98 - idle * 0.9 + 1), 0, 1); cap = throttle < 0.05 ? (brake > 0.02 ? 0 : va < 1.7 ? 0.03 * S.m * G0 * R / aG * u : Math.max(0, (this.we - idle) * Tpk * 0.01)) : Math.max(0, Td * u * (0.45 + 0.55 * u) + Math.max(0, this.we - wl) * Tpk * 0.02); }
      }
      if (cap > 0.5) { const Cc = 700; Ceff = Cc / (1 + Cc * h / S.IE); wf = this.we + h * Te / S.IE; }
    }
    // 하이브리드 모터 (사륜은 앞바퀴, 후륜은 뒷바퀴)
    const hj = S.drive === 'A' ? 0 : 2; let Hy = 0; if (S.hy && throttle > 0 && this.engineOn && this.sel === 'D' && !this.hold && !(lev && this.escOn)) { Hy = hybridForce(S, va) * throttle * cut * R; if (lev) { const c = mu[hj] * (fz[hj] + fz[hj + 1]), m = 2 * Math.min(mu[hj] * fz[hj], mu[hj + 1] * fz[hj + 1]) * 0.9 * Math.sqrt(Math.max(0.03, 1 - Math.min(1, (fy[hj] + fy[hj + 1]) ** 2 / (c * c + 1)))) * R; Hy = Math.min(Hy, Math.max(0, m - (hj ? 1 : D.F) * Math.max(0, this.axT))); } }
    // 6) 바퀴 회전 4개를 함께 푼다 (타이어·브레이크·차동장치·클러치 결합)
    const M = this.M0, B = this.B0, IwH = S.Iw / h; M.fill(0);
    for (let i = 0; i < 4; i++) {
      const T = tb[i], ww = w[i], aw = ww < 0 ? -ww : ww; let di = IwH + R * kS[i] * ikx[i] * kB[i] + kd[i] * R * R, bi = IwH * ww - R * kS[i] * ikx[i] * kA[i] + kd[i] * R * vl[i] + Tout * ws[i]; lk[i] = 0; if (Hy && (hj ? i > 1 : i < 2)) bi += Hy / 2;
      if (aw > 0.5) bi -= ww > 0 ? T : -T; else if (T > 60 && T > (Math.abs(fx[i] * R) + Math.abs(td[i])) * 1.02) { lk[i] = 1; di = 1e9; bi = 0; } else di += T / 0.5;
      M[i * 5] = di; B[i] = bi;
    }
    if (slope) for (let i = 0; i < 2; i++) { B[i] += slope * ws[i] * wd; for (let j = 0; j < 2; j++) M[i * 4 + j] += slope * ws[i] * ws[j]; } // 토크컨버터는 앞바퀴굴림 세단뿐
    let coupled = false; if (!sedan && !tv) { const T = this.axT, q = (T > 0 ? S.lsd[1] : S.lsd[2]) * Math.abs(T) * 0.5, F = D.F; if (F > 0) this.lock(0, 1, S.lsd[0] + q * F, 2.5); if (F < 1) this.lock(2, 3, S.lsd[0] + q * (1 - F), 2.5); if (S.ctr) { this.lock(0, 2, S.ctr / 2, 4); this.lock(1, 3, S.ctr / 2, 4); coupled = true; } }
    let Tc = 0; const wn = this.wn, full = coupled || driven > 2; if (Ceff) {
      this.solve(Ceff * G * G * eff, Ceff * G * eff * wf, full); Tc = Ceff * (wf - G * (ws[0] * wn[0] + ws[1] * wn[1] + ws[2] * wn[2] + ws[3] * wn[3]));
      if (Tc > cap || Tc < -cap) { Tc = Tc > 0 ? cap : -cap; this.solve(0, Tc * G * eff, full); }
    } else this.solve(0, 0, full);
    if (!ev && !conv) { this.we = Math.max(0, this.we + h * (Te - Tc) / S.IE); this.Tc = Tc; }
    this.cap = cap; const aT = this.axT = ev || conv ? Tout : Tc * G * eff;
    // 7) 새 바퀴 속도로 타이어 힘
    let X = dpx, Y = dpy, sd = 0;
    for (let i = 0; i < 4; i++) {
      td[i] = aT * ws[i]; let nw = lk[i] ? 0 : wn[i]; if (nw * w[i] < 0 && tb[i] > 30 && Math.abs(w[i]) > 0.5) nw = 0; w[i] = nw; const k = sk[i] = kA[i] + kB[i] * nw, sl = nw * R - vl[i], F = mu[i] * fz[i]; let a = kS[i] * k * ikx[i] + kd[i] * sl, b = kS[i] * sa[i] * iay[i] - kd[i] * vt[i]; const q = Math.sqrt(a * a + b * b); if (q > F) { a *= F / q; b *= F / q; } fx[i] = a; fy[i] = b; sv[i] = Math.sqrt(sl * sl + vt[i] * vt[i]);
      const c = i === 0 ? this.cL : i === 1 ? this.cR : 1, s = i === 0 ? this.sL : i === 1 ? this.sR : 0, fX = a * c - b * s, fY = a * s + b * c; X += fX; Y += fY; Mz += lo[i] * fY - la[i] * fX; sd += surf[i].drag * fz[i];
    }
    this.tX = X - dpx; this.tY = Y - dpy; if (dft > 0) this.rC = ((fy[2] + fy[3]) * vx - (fx[2] + fx[3]) * vy) / (va + 0.1);
    // 8) 차체 운동: 노면 기울기(경사·뱅크)를 포함한 힘
    const sg = ((gh[0] + gh[1]) - (gh[2] + gh[3])) / 2 / L, sb = ((gh[0] + gh[2]) - (gh[1] + gh[3])) / 2 / t, nu = 1 / Math.sqrt(1 + sg * sg + sb * sb), cg = 1 / Math.sqrt(1 + sg * sg), cb = 1 / Math.sqrt(1 + sb * sb), Nb = N > 1 ? N - down : 0;
    const pl = va > 0.05 ? sd * Math.min(1, va) / va : 0, dr = RHO * S.cdA * (1 - 0.36 * this.draft) * va, ax = (X * cg - Nb * nu * sg - (dr + pl) * vx) / S.m, ay = (Y * cb - Nb * nu * sb - (dr * 2.6 + pl) * vy) / S.m; this._ay += ay;
    this.vx += (ax + vy * r) * h; this.vy += (ay - vx * r) * h; this.r += Mz / S.Iz * h; this.held = Math.abs(this.vx) < 0.02 && lk[2] + lk[3] + lk[0] + lk[1] > 1;
    this.hv += ((N * nu - down + X * cg * sg + Y * cb * sb) / S.m - G0) * h; let mp = -X * S.hcg + dnF * S.a - dnR * S.b, mr = Y * S.hcg; for (let i = 0; i < 4; i++) { mp -= fz[i] * lo[i]; mr += fz[i] * la[i]; }
    this.thv += mp / D.Iy * h; this.phv += mr / D.Ix * h; if (N < 1) { this.thv *= 1 - 0.5 * h; this.phv *= 1 - 0.8 * h; } this.y += this.hv * h; this.th += this.thv * h; this.ph += this.phv * h;
    if (this.th + sg > 0.3 || this.th + sg < -0.3) { this.th = clamp(this.th + sg, -0.3, 0.3) - sg; this.thv = 0; } if (this.ph - sb > 0.3 || this.ph - sb < -0.3) { this.ph = clamp(this.ph - sb, -0.3, 0.3) + sb; this.phv = 0; }
    const s = Math.sin(this.h), c = Math.cos(this.h); this.x += (this.vx * s + this.vy * c) * h; this.z += (this.vx * c - this.vy * s) * h; this.h = wrap(this.h + this.r * h); this.odo += Math.abs(this.vx) * h;
  }
  // 차동 제한: 두 바퀴의 회전차를 줄이는 토크 (한계 Tl)
  lock(i, j, Tl, d0) {
    if (Tl < 1) return; const M = this.M0, B = this.B0, d = this.w[i] - this.w[j], q = Math.tanh(d / d0), k = Tl / d0 * (1 - q * q) + 1, T = k * d - Tl * q; M[i * 5] += k; M[j * 5] += k; M[i * 4 + j] -= k; M[j * 4 + i] -= k; B[i] += T; B[j] -= T;
  }
  // 대칭 연립방정식 (M0 + k·ws·wsᵀ)·wn = B0 + b·ws. 구동바퀴가 2개면 두 개씩, 아니면 4개를 함께 푼다
  solve(k, b, full) {
    const M = this.M, P = this.M0, B = this.B, Q = this.B0, ws = this.ws, lk = this.lk, x = this.wn;
    if (!full) { for (let i = 0; i < 4; i += 2) { const j = i + 1, a = lk[i] ? 0 : ws[i], c = lk[j] ? 0 : ws[j], m00 = P[i * 5] + k * a * a, m11 = P[j * 5] + k * c * c, m01 = P[i * 4 + j] + k * a * c, b0 = Q[i] + b * a, b1 = Q[j] + b * c, det = m00 * m11 - m01 * m01; x[i] = (b0 * m11 - b1 * m01) / det; x[j] = (b1 * m00 - b0 * m01) / det; } return; }
    for (let i = 0; i < 4; i++) { const a = lk[i] ? 0 : ws[i]; B[i] = Q[i] + b * a; for (let j = 0; j < 4; j++) M[i * 4 + j] = P[i * 4 + j] + (lk[j] ? 0 : k * a * ws[j]); }
    for (let p = 0; p < 3; p++) for (let i = p + 1; i < 4; i++) { const f = M[i * 4 + p] / M[p * 5]; if (f === 0) continue; for (let j = p; j < 4; j++) M[i * 4 + j] -= f * M[p * 4 + j]; B[i] -= f * B[p]; }
    for (let i = 3; i >= 0; i--) { let s = B[i]; for (let j = i + 1; j < 4; j++) s -= M[i * 4 + j] * x[j]; x[i] = s / M[i * 5]; }
  }

  // ───── 충돌 ─────
  // 접촉점 (cx,cz)에서 법선 n(차를 밀어내는 방향)으로 충격. o: 상대 물체 {m, Iz, x, z, vx, vz, r} (월드 속도) 또는 없음(벽)
  hit(cx, cz, nx, nz, e = 0.15, fr = 0.3, o = null) {
    const S = this.S, s = Math.sin(this.h), c = Math.cos(this.h), ox = cx - this.x, oz = cz - this.z; let wx = this.vx * s + this.vy * c, wz = this.vx * c - this.vy * s; const tx = -nz, tz = nx, arm = (px, pz, dx, dz) => pz * dx - px * dz;
    let ux = wx + this.r * oz, uz = wz - this.r * ox, Kn = 1 / S.m, Kt = 1 / S.m, an = arm(ox, oz, nx, nz), at = arm(ox, oz, tx, tz), bn = 0, bt = 0; Kn += an * an / S.Iz; Kt += at * at / S.Iz;
    if (o) { const px = cx - o.x, pz = cz - o.z; ux -= o.vx + o.r * pz; uz -= o.vz - o.r * px; bn = arm(px, pz, nx, nz); bt = arm(px, pz, tx, tz); Kn += 1 / o.m + bn * bn / o.Iz; Kt += 1 / o.m + bt * bt / o.Iz; }
    const vn = ux * nx + uz * nz; if (vn >= 0) return 0; const j = -(1 + e) * vn / Kn, f = clamp(-(ux * tx + uz * tz) / Kt, -fr * j, fr * j);
    wx += (j * nx + f * tx) / S.m; wz += (j * nz + f * tz) / S.m; this.r += (j * an + f * at) / S.Iz; this.vx = wx * s + wz * c; this.vy = wx * c - wz * s; this.held = false; if (this.r > 6) this.r = 6; else if (this.r < -6) this.r = -6;
    if (o) { o.vx -= (j * nx + f * tx) / o.m; o.vz -= (j * nz + f * tz) / o.m; o.r -= (j * bn + f * bt) / o.Iz; }
    this.thv += j * (nx * s + nz * c) * 0.25 / this.D.Iy; this.phv -= j * (nx * c - nz * s) * 0.25 / this.D.Ix; return -vn;
  }
  // 법선 반대쪽으로 가장 튀어나온 차체 모서리(면으로 닿으면 그 가운데)
  support(nx, nz, o = {}) {
    const c = this.centerPos(this._sc || (this._sc = {})), H = this.S.half, s = Math.sin(this.h), k = Math.cos(this.h), a = -(nx * s + nz * k), b = -(nx * k - nz * s), f = Math.abs(a) < 0.06 ? a / 0.06 : Math.sign(a), l = Math.abs(b) < 0.06 ? b / 0.06 : Math.sign(b); o.x = c.x + s * H.l * f + k * H.w * l; o.z = c.z + k * H.l * f - s * H.w * l; return o;
  }
  resolve(nx, nz, depth, rest = 0.2, o = null) { const p = this.support(nx, nz, this._sp || (this._sp = {})); this.x += nx * depth; this.z += nz * depth; return this.hit(p.x + nx * depth, p.z + nz * depth, nx, nz, rest, 0.3, o); }
  collideStatic() {
    if (this.world.collideVeh) return this.world.collideVeh(this); if (!this.world.query) return; const c = this.centerPos(this._c || (this._c = {})), hl = this.S.half.l, hw = this.S.half.w, R = hl + 0.5;
    const list = this.world.query(c.x - R, c.z - R, c.x + R, c.z + R, this._q || (this._q = [])), o = this._o || (this._o = {});
    for (const ob of list) {
      const hit = ob.t === 0 ? obbAabb(c.x, c.z, this.h, hl, hw, ob, o) : obbCircle(c.x, c.z, this.h, hl, hw, ob.x, ob.z, ob.r, o);
      if (hit) { let imp; if (ob.t === 0) imp = this.resolve(o.nx, o.nz, o.depth, 0.15); else { this.x += o.nx * o.depth; this.z += o.nz * o.depth; imp = this.hit(ob.x + o.nx * ob.r, ob.z + o.nz * ob.r, o.nx, o.nz, 0.12, 0.35); } if (imp > 0.4) this.emit('crash', { imp, what: ob.t === 0 ? 'wall' : 'pole' }); c.x += o.nx * o.depth; c.z += o.nz * o.depth; }
    }
  }
  get gearLabel() {
    if (this.trans === 'auto') return this.sel === 'D' ? (this.S.box === 'ev' ? 'D' : (this.paddle && this.S.G ? 'M' : 'D') + this.gear) : this.sel;
    return this.mgear === 0 ? 'N' : this.mgear < 0 ? 'R' : String(this.mgear);
  }
}
