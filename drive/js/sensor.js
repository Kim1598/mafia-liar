// 휴대폰 기울기 센서: 사용 권한(클로드 미리보기 포함), 자이로+중력 융합, 지연 보상, 앞뒤 기울기
import { clamp, lerp, DEG } from './util.js';

export const wrap180 = a => { a = ((a + 180) % 360 + 360) % 360; return a - 180; };
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const later = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

// ───────── 권한 ─────────
// 일반 웹 주소에서는 브라우저 권한만 있으면 되지만, 클로드 미리보기 안에서는
// 보는 사람이 "움직임 센서"를 한 번 허용해야 이벤트가 전달된다(허용하면 페이지가 새로 열린다).
export const Access = {
  api: null, state: 'none', // none: 일반 웹 | wait | prompt | granted | denied | unavailable
  get hosted() { return !!(window.claude && typeof window.claude.use === 'function'); },
  async init(onChange) {
    if (!this.hosted) return;
    this.state = 'wait';
    try { this.api = await Promise.race([window.claude.use('permissions'), later(12000, null)]); } catch (e) { this.api = null; }
    await this.refresh(); if (onChange) onChange(this.state);
  },
  async refresh() {
    if (!this.api) return this.state = 'none';
    let s = 'prompt';
    try { s = await Promise.race([Promise.resolve(this.api.state('motion')), later(3000, 'prompt')]); if (s && typeof s === 'object') s = s.motion || s.state || s.status; } catch (e) { /* 상태를 모르면 물어본다 */ }
    s = String(s || 'prompt').toLowerCase();
    return this.state = /unavail|unsupport/.test(s) ? 'unavailable' : /grant|allow/.test(s) ? 'granted' : /den|block|refus/.test(s) ? 'denied' : 'prompt';
  },
  async request() {
    if (!this.api) return this.state;
    try { await this.api.request(['motion']); } catch (e) { /* 거부 */ }
    return this.refresh();
  },
};

// ───────── 센서 융합 ─────────
const LEAD = 0.032; // 센서→화면 지연만큼 앞을 내다본다 (초)
export class Tilt {
  constructor() {
    Object.assign(this, { have: false, src: '', d: [0, 0, -1], ref: 90, raw: 0, off: 0, flat: false, mag: 1, lastT: 0, f: 0, phi: 0, nrate: 0, flipT: 0, lean: 0, lean0: null, leanF: 0, hz: 0 });
    // 자이로 축 이름이 브라우저마다 달라서, 중력으로 잰 회전과 가장 잘 맞는 축과 배율을 스스로 찾는다
    this.gy = { t: -1e9, v: [0, 0, 0], xy: [0, 0, 0], xx: [1e-6, 1e-6, 1e-6], yy: 0, ax: -1, k: 1 };
    this.onRef = () => {};
  }
  get alive() { return this.have && performance.now() - this.lastT < 1500; }
  // 반드시 사용자 제스처(버튼) 안에서 호출
  async enable() {
    let ok = true;
    try {
      const asks = [];
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') asks.push(DeviceMotionEvent.requestPermission());
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') asks.push(DeviceOrientationEvent.requestPermission());
      if (asks.length) { const r = await Promise.allSettled(asks); ok = r.some(x => x.status === 'fulfilled' && x.value === 'granted'); }
    } catch (e) { ok = false; }
    this.listen();
    return ok;
  }
  listen() {
    if (this._bound) return; this._bound = true;
    addEventListener('deviceorientation', e => {
      if (e.beta == null || e.gamma == null) return;
      const b = e.beta * DEG, g = e.gamma * DEG;
      this.src = 'orient';
      this.gravity(Math.sin(g) * Math.cos(b), -Math.sin(b), -Math.cos(g) * Math.cos(b));
    });
    addEventListener('devicemotion', e => {
      const w = e.rotationRate; if (w && w.alpha != null) { const G = this.gy; G.v[0] = w.alpha || 0; G.v[1] = w.beta || 0; G.v[2] = w.gamma || 0; G.t = performance.now(); }
      if (this.src === 'orient' && performance.now() - this.lastT < 600) return; // 방향 이벤트가 있으면 중력은 그쪽을 쓴다
      const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      let { x, y, z } = a; const n = Math.hypot(x, y, z); if (n < 3) return;
      const s = isIOS ? 1 : -1; // 안드로이드는 중력의 반대 방향(위)을 알려준다
      x = s * x / n; y = s * y / n; z = s * z / n;
      const k = clamp(0.3 - Math.abs(n - 9.81) * 0.05, 0.05, 0.3), d = this.d; // 흔들리는 순간의 값은 덜 믿는다
      this.src = 'motion';
      this.gravity(d[0] + (x - d[0]) * k, d[1] + (y - d[1]) * k, d[2] + (z - d[2]) * k);
    });
  }
  gravity(dx, dy, dz) {
    const now = performance.now(), first = !this.have, dt = (now - this.lastT) / 1000, p = this.raw;
    this.d = [dx, dy, dz]; this.have = true; this.lastT = now;
    if (first) this.pickRef(true);
    this.compute();
    if (first || this.flat || dt < 0.002 || dt > 0.15) return;
    this.hz += (1 / dt - this.hz) * 0.05;
    const r = wrap180(this.raw - p) / dt; this.nrate += (r - this.nrate) * 0.4;
    const G = this.gy; if (now - G.t > 60) return;
    G.yy = G.yy * 0.985 + r * r; let best = -1, bc = 0.72;
    for (let j = 0; j < 3; j++) { G.xy[j] = G.xy[j] * 0.985 + r * G.v[j]; G.xx[j] = G.xx[j] * 0.985 + G.v[j] ** 2; const c = G.xy[j] ** 2 / (G.xx[j] * G.yy + 1e-6); if (c > bc) { bc = c; best = j; } }
    if (G.yy > 1500 && best >= 0) { G.ax = best; G.k = G.xy[best] / G.xx[best]; }
  }
  compute() {
    const [dx, dy, dz] = this.d, th = this.ref * DEG;
    const sx = dx * Math.cos(th) - dy * Math.sin(th), sy = dx * Math.sin(th) + dy * Math.cos(th); // 화면 오른쪽/위쪽 성분
    this.mag = Math.hypot(sx, sy); this.flat = this.mag < 0.3;
    if (!this.flat) this.raw = Math.atan2(sx, -sy) / DEG; // + = 시계 방향
    this.lean = Math.asin(clamp(-dz, -1, 1)) / DEG; // 0 = 수직으로 세움, 90 = 눕힘
  }
  // 어느 쪽 가로 방향으로 들고 있는지 (휴대폰 윗부분이 왼쪽: +90, 오른쪽: -90)
  pickRef(force) {
    const dx = this.d[0];
    if (Math.abs(dx) > 0.35) this.ref = dx < 0 ? 90 : -90;
    else if (force) {
      const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 90);
      this.ref = (((a % 360) + 360) % 360) === 270 ? -90 : 90;
    }
  }
  // 영점: 지금 잡은 자세를 핸들 중앙, 페달 중립으로
  calibrate() {
    if (!this.have) return false;
    this.pickRef(false); this.compute();
    this.off = this.flat ? 0 : this.raw; this.f = 0; this.nrate = 0; this.lean0 = this.lean; this.leanF = 0;
    return true;
  }
  // 회전 속도(도/초): 자이로가 있으면 자이로, 없으면 중력 변화량
  get rate() { const G = this.gy; return G.ax >= 0 && performance.now() - G.t < 80 ? G.v[G.ax] * G.k : this.nrate; }
  update(dt) {
    let phi = wrap180(this.raw - this.off);
    // 반대 가로 방향으로 뒤집어 들면 잠시 뒤 방향 전환
    const flipped = Math.abs(phi) > 115;
    if (flipped) { this.flipT += dt; if (this.flipT > 0.45) { this.ref = -this.ref; this.off = 0; this.flipT = 0; this.compute(); this.onRef(); } } else this.flipT = 0;
    if (!this.flat && !flipped) {
      const w = clamp(this.rate, -500, 500), age = clamp((performance.now() - this.lastT) / 1000, 0, 0.05);
      const tau = lerp(0.065, 0.012, clamp(Math.abs(w) / 60, 0, 1)); // 가만히 있으면 떨림 제거, 돌리면 즉시 반응
      phi += w * (age + LEAD) * clamp(Math.abs(w) / 25, 0, 1);
      this.f += (phi - this.f) * (1 - Math.exp(-dt / tau));
    }
    this.phi = this.f;
    if (this.lean0 != null) this.leanF += (this.lean - this.lean0 - this.leanF) * (1 - Math.exp(-dt / 0.07));
  }
  // 앞뒤 기울기 → 페달 (앞으로 숙이면 가속, 당기면 브레이크)
  get gas() { return this.alive ? clamp((this.leanF - 3.5) / 16, 0, 1) : 0; }
  get brake() { return this.alive ? clamp((-this.leanF - 3.5) / 15, 0, 1) : 0; }
}
