// 입력: 휴대폰 기울기 핸들(자이로/가속도), 터치 핸들, 아날로그 페달, 버튼, 키보드
import { clamp, DEG } from './util.js';

const wrap180 = a => { a = ((a + 180) % 360 + 360) % 360; return a - 180; };
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export class Input {
  constructor(game) {
    this.game = game; // 회전될 수 있는 최상위 컨테이너
    this.mode = 'tilt'; // 'tilt' | 'touch'
    this.lock = 470; // 핸들 최대 회전각 (한쪽)
    this.sens = 1.25; // 감도
    this.steer = 0; // 핸들 각도(도), + = 오른쪽(시계 방향)
    this.thr = 0; this.brk = 0; this.clu = 0;
    this.look = 0; // 시선 (도)
    this.rot = 0; this.W = innerWidth; this.H = innerHeight;
    this.keys = new Set();
    this.onButton = () => {};
    this.tilt = { have: false, src: '', raw: 0, off: 0, f: 0, ref: 90, d: [0, 0, -1], mag: 1, lastT: 0, flat: false, flipT: 0, phi: 0, warnT: 0 };
    this.pedal = { gas: null, brake: null, clutch: null }; // 포인터 → 값
    this.pedVal = { gas: 0, brake: 0, clutch: 0 };
    this.touchWheel = { id: null, a0: 0, s0: 0, acc: 0, last: 0 };
    this.lookDrag = { id: null, x0: 0, l0: 0 };
    this.manualMode = false;
    this.bindKeys();
    this.layout();
    addEventListener('resize', () => this.layout());
    addEventListener('orientationchange', () => setTimeout(() => this.layout(), 200));
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', () => setTimeout(() => this.layout(), 200));
    setInterval(() => this.layout(), 700);
  }

  // ───────── 센서 ─────────
  // 반드시 사용자 제스처(시작 버튼) 안에서 호출
  async enableSensors() {
    const T = this.tilt;
    let ok = true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission(); ok = r === 'granted';
      }
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        await DeviceMotionEvent.requestPermission().catch(() => {});
      }
    } catch (e) { ok = false; }
    if (!this._sensorsBound) {
      this._sensorsBound = true;
      addEventListener('deviceorientation', e => {
        if (e.beta == null || e.gamma == null) return;
        const b = e.beta * DEG, g = e.gamma * DEG;
        T.src = 'orient';
        this.setGravity(Math.sin(g) * Math.cos(b), -Math.sin(b), -Math.cos(g) * Math.cos(b));
      });
      addEventListener('devicemotion', e => {
        if (T.src === 'orient' && performance.now() - T.lastT < 600) return; // 방향 이벤트가 있으면 그걸 사용
        const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
        let x = a.x, y = a.y, z = a.z; const n = Math.hypot(x, y, z); if (n < 3) return;
        const s = isIOS ? 1 : -1; // 안드로이드: 중력 반대 방향(위)을 보고함
        x = s * x / n; y = s * y / n; z = s * z / n;
        const k = 0.25, d = T.d; // 저역통과
        T.src = 'motion';
        this.setGravity(d[0] + (x - d[0]) * k, d[1] + (y - d[1]) * k, d[2] + (z - d[2]) * k);
      });
    }
    return ok;
  }

  setGravity(dx, dy, dz) {
    const T = this.tilt, now = performance.now();
    const first = !T.have;
    T.d = [dx, dy, dz]; T.have = true; T.lastT = now;
    if (first) this.pickRef(true);
    this.computeRaw();
  }
  computeRaw() {
    const T = this.tilt, [dx, dy] = T.d, th = T.ref * DEG;
    const sx = dx * Math.cos(th) - dy * Math.sin(th); // 화면 오른쪽 성분
    const sy = dx * Math.sin(th) + dy * Math.cos(th); // 화면 위쪽 성분
    T.mag = Math.hypot(sx, sy);
    T.flat = T.mag < 0.3;
    if (!T.flat) T.raw = Math.atan2(sx, -sy) / DEG; // + = 시계 방향으로 돌림
  }
  // 어느 쪽 가로 방향으로 들고 있는지 결정 (휴대폰 윗부분이 왼쪽: +90, 오른쪽: -90)
  pickRef(force) {
    const T = this.tilt, dx = T.d[0];
    if (Math.abs(dx) > 0.35) T.ref = dx < 0 ? 90 : -90;
    else if (force) {
      const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 90);
      T.ref = (((a % 360) + 360) % 360) === 270 ? -90 : 90;
    }
  }
  // 영점: 지금 잡은 각도를 핸들 중앙으로
  calibrate() {
    const T = this.tilt;
    if (!T.have) return false;
    this.pickRef(false); this.computeRaw();
    T.off = T.flat ? 0 : T.raw; T.f = 0; this.layout();
    return true;
  }
  get tiltAlive() { return this.tilt.have && performance.now() - this.tilt.lastT < 1500; }

  // ───────── 화면 회전 (세로 고정 상태에서도 가로로 플레이) ─────────
  layout() {
    const vw = innerWidth, vh = innerHeight, g = this.game;
    let rot = 0;
    if (vh > vw * 1.05) {
      const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (typeof window.orientation === 'number' ? window.orientation : 0);
      rot = ((((a % 360) + 360) % 360) === 180) ? -this.tilt.ref : this.tilt.ref;
    }
    const W = rot ? vh : vw, H = rot ? vw : vh;
    if (rot === this.rot && W === this.W && H === this.H && this._laid) return;
    this._laid = true;
    this.rot = rot; this.W = W; this.H = H; this.VW = vw; this.VH = vh;
    const s = g.style;
    s.width = W + 'px'; s.height = H + 'px'; s.transformOrigin = '0 0';
    if (rot === 90) { s.left = vw + 'px'; s.top = '0px'; s.transform = 'rotate(90deg)'; }
    else if (rot === -90) { s.left = '0px'; s.top = vh + 'px'; s.transform = 'rotate(-90deg)'; }
    else { s.left = '0px'; s.top = '0px'; s.transform = 'none'; }
    if (this.onResize) this.onResize(W, H, rot);
  }
  // 뷰포트 좌표 → 컨테이너 좌표
  toLocal(cx, cy, o = {}) {
    if (this.rot === 90) { o.x = cy; o.y = this.VW - cx; }
    else if (this.rot === -90) { o.x = this.VH - cy; o.y = cx; }
    else { o.x = cx; o.y = cy; }
    return o;
  }
  rectOf(el) {
    let x = 0, y = 0, e = el;
    while (e && e !== this.game) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  }

  // ───────── 터치 컨트롤 연결 ─────────
  bindTouch(els) {
    this.els = els;
    const P = this._p = {};
    // 페달: 위쪽을 누를수록 깊게 밟음. 손가락을 옆 페달로 미끄러뜨리면 그 페달로 전환
    const pedEls = { gas: els.gas, brake: els.brake, clutch: els.clutch };
    const pedalAt = (lx, ly) => {
      for (const k of ['gas', 'brake', 'clutch']) {
        const el = pedEls[k]; if (!el || el.offsetParent === null) continue;
        const r = this.rectOf(el);
        if (lx >= r.x - 6 && lx <= r.x + r.w + 6 && ly >= r.y - 20 && ly <= r.y + r.h + 20) return { k, r };
      }
      return null;
    };
    const pedalVal = (r, ly) => clamp(0.18 + 0.82 * (1 - (ly - r.y) / r.h) * 1.12, 0.18, 1);
    const pointers = this.pedPtr = new Map(); // id → pedal key
    const onPedal = (e, start) => {
      const p = this.toLocal(e.clientX, e.clientY, P);
      const hit = pedalAt(p.x, p.y);
      let k = pointers.get(e.pointerId);
      if (hit) k = hit.k;
      if (!k) return;
      pointers.set(e.pointerId, k);
      const r = hit ? hit.r : this.rectOf(pedEls[k]);
      this.pedal[k] = { id: e.pointerId, v: pedalVal(r, p.y) };
      for (const kk of ['gas', 'brake', 'clutch']) if (kk !== k && this.pedal[kk] && this.pedal[kk].id === e.pointerId) this.pedal[kk] = null;
      if (start) e.preventDefault();
    };
    const endPedal = e => {
      const k = pointers.get(e.pointerId); if (!k) return;
      pointers.delete(e.pointerId);
      for (const kk of ['gas', 'brake', 'clutch']) if (this.pedal[kk] && this.pedal[kk].id === e.pointerId) this.pedal[kk] = null;
    };
    for (const k of ['gas', 'brake', 'clutch']) {
      const el = pedEls[k]; if (!el) continue;
      el.addEventListener('pointerdown', e => { el.setPointerCapture && el.setPointerCapture(e.pointerId); onPedal(e, true); });
      el.addEventListener('pointermove', e => { if (pointers.has(e.pointerId)) onPedal(e, false); });
      el.addEventListener('pointerup', endPedal); el.addEventListener('pointercancel', endPedal); el.addEventListener('lostpointercapture', endPedal);
    }
    // 터치 핸들
    const tw = this.touchWheel, wel = els.wheel;
    const angAt = e => { const p = this.toLocal(e.clientX, e.clientY, P), r = this.rectOf(wel); return Math.atan2(p.x - (r.x + r.w / 2), -(p.y - (r.y + r.h / 2))) / DEG; };
    wel.addEventListener('pointerdown', e => {
      if (tw.id !== null) return;
      wel.setPointerCapture && wel.setPointerCapture(e.pointerId);
      tw.id = e.pointerId; tw.last = angAt(e); tw.acc = this.steer; e.preventDefault();
    });
    wel.addEventListener('pointermove', e => {
      if (e.pointerId !== tw.id) return;
      const a = angAt(e), d = wrap180(a - tw.last); tw.last = a;
      tw.acc = clamp(tw.acc + d, -this.lock, this.lock);
    });
    const endW = e => { if (e.pointerId === tw.id) tw.id = null; };
    wel.addEventListener('pointerup', endW); wel.addEventListener('pointercancel', endW); wel.addEventListener('lostpointercapture', endW);
    // 버튼 (누르는 즉시 반응)
    for (const b of els.buttons) {
      const name = b.dataset.btn;
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); this.onButton(name, true, b); });
      const up = () => { if (b.classList.contains('down')) { b.classList.remove('down'); this.onButton(name, false, b); } };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    }
    // 시선 돌리기 (빈 화면 드래그)
    const ld = this.lookDrag, surf = els.look;
    surf.addEventListener('pointerdown', e => {
      if (ld.id !== null) return;
      ld.id = e.pointerId; const p = this.toLocal(e.clientX, e.clientY, P); ld.x0 = p.x; ld.y0 = p.y; ld.l0 = this.look; ld.moved = false;
      surf.setPointerCapture && surf.setPointerCapture(e.pointerId);
    });
    surf.addEventListener('pointermove', e => {
      if (e.pointerId !== ld.id) return;
      const p = this.toLocal(e.clientX, e.clientY, P), dx = p.x - ld.x0;
      if (Math.abs(dx) > 6) ld.moved = true;
      this.look = clamp(ld.l0 - dx * 0.35, -110, 110);
    });
    const endL = e => { if (e.pointerId === ld.id) ld.id = null; };
    surf.addEventListener('pointerup', endL); surf.addEventListener('pointercancel', endL); surf.addEventListener('lostpointercapture', endL);
    // 기본 제스처 막기
    this.game.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    this.game.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
  }

  bindKeys() {
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const k = e.code;
      if (!this.keys.has(k)) {
        const map = {
          Space: 'hand', KeyQ: 'sigL', KeyE: 'sigR', KeyZ: 'haz', KeyL: 'light', KeyB: 'belt', KeyF: 'engine', KeyC: 'view', Escape: 'pause', Digit0: 'cal', KeyH: 'horn', KeyM: 'mute', BracketLeft: 'padDn', BracketRight: 'padUp', Backspace: 'respawn',
        };
        if (map[k]) this.onButton(map[k], true);
        if (!this.manualMode) { const g = { KeyP: 'P', KeyR: 'R', KeyN: 'N', KeyD: 'D' }[k]; if (g) this.onButton('gear', true, null, g); }
        else { const g = { KeyR: -1, KeyN: 0, Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Digit5: 5 }[k]; if (g !== undefined) this.onButton('mgear', true, null, g); }
      }
      this.keys.add(k);
      if (k.startsWith('Arrow') || k === 'Space') e.preventDefault();
      this.lastKeyT = performance.now();
    });
    addEventListener('keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyH') this.onButton('horn', false);
    });
    addEventListener('blur', () => this.keys.clear());
  }

  // ───────── 매 프레임 ─────────
  update(dt, kmh) {
    const K = this.keys, T = this.tilt;
    const left = K.has('ArrowLeft'), right = K.has('ArrowRight');
    const usingKeys = left || right;
    let target;
    if (usingKeys) {
      this.kbSteer = clamp((this.kbSteer || this.steer) + (right - left) * 420 * dt, -this.lock, this.lock);
      target = this.kbSteer;
    } else if (this.mode === 'tilt' && T.have) {
      this.kbSteer = null;
      // 너무 오래 반대로 돌아가 있으면 들고 있는 방향이 바뀐 것
      let phi = wrap180(T.raw - T.off);
      // 휴대폰을 거꾸로(반대 가로 방향) 들면 핸들을 그대로 두고 잠시 후 방향 전환
      const flipped = Math.abs(phi) > 115;
      if (flipped) { T.flipT += dt; if (T.flipT > 0.45) { T.ref = -T.ref; T.off = 0; T.flipT = 0; this.computeRaw(); this.layout(); } }
      else T.flipT = 0;
      if (!T.flat && !flipped) T.f += (phi - T.f) * (1 - Math.exp(-dt / 0.05));
      T.phi = T.f;
      const full = 90 / this.sens, x = clamp(Math.abs(T.f) / full, 0, 1);
      const dz = 1.2 / full; // 미세 떨림 제거
      const y = x < dz ? 0 : Math.pow((x - dz) / (1 - dz), 1.35);
      target = Math.sign(T.f) * y * this.lock;
    } else {
      this.kbSteer = null;
      const tw = this.touchWheel;
      if (tw.id !== null) target = tw.acc;
      else { // 손을 떼면 핸들이 스스로 돌아옴 (속도에 비례)
        const rate = Math.abs(kmh) < 1 ? 0 : Math.min(80 + Math.abs(kmh) * 9, 600);
        const s = this.steer; target = s > 0 ? Math.max(0, s - rate * dt) : Math.min(0, s + rate * dt);
        tw.acc = target;
      }
    }
    // 핸들 회전 속도 제한 (사람 손 속도)
    const maxRate = 1100 * dt;
    this.steer = clamp(this.steer + clamp(target - this.steer, -maxRate, maxRate), -this.lock, this.lock);
    if (this.mode === 'touch' && this.touchWheel.id === null && !usingKeys) this.touchWheel.acc = this.steer;
    // 페달
    const kGas = K.has('ArrowUp') || K.has('KeyW'), kBrk = K.has('ArrowDown') || K.has('KeyS'), kClu = K.has('ShiftLeft') || K.has('ShiftRight');
    const ramp = (cur, on, up, down) => on ? Math.min(1, cur + dt / up) : Math.max(0, cur - dt / down);
    this.kGas = ramp(this.kGas || 0, kGas, 0.45, 0.15); this.kBrk = ramp(this.kBrk || 0, kBrk, 0.35, 0.12); this.kClu = ramp(this.kClu || 0, kClu, 0.08, 0.6);
    const pv = this.pedVal;
    for (const k of ['gas', 'brake', 'clutch']) {
      const target2 = this.pedal[k] ? this.pedal[k].v : 0;
      // 클러치는 천천히 떼도록 (발을 떼는 속도 제한)
      const downRate = k === 'clutch' ? 1.6 : 6, upRate = 10;
      pv[k] = target2 > pv[k] ? Math.min(target2, pv[k] + upRate * dt) : Math.max(target2, pv[k] - downRate * dt);
    }
    this.thr = Math.max(pv.gas, this.kGas);
    this.brk = Math.max(pv.brake, this.kBrk);
    this.clu = Math.max(pv.clutch, this.kClu);
    // 시선: 드래그 중이 아니면 천천히 정면으로
    if (this.lookDrag.id === null) this.look *= Math.exp(-dt * 2.2);
  }
}
