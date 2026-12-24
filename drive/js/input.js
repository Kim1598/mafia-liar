// 입력: 휴대폰 기울기 핸들(자이로/가속도), 터치 핸들, 아날로그 페달, 버튼, 키보드
import { clamp, DEG } from './util.js';
import { Tilt, wrap180 } from './sensor.js';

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
this.tilt = new Tilt(); this.tilt.onRef = () => this.layout();
    this.pedals = 'touch'; // 'touch' 화면 페달 | 'tilt' 앞뒤 기울기 | 'auto' 자동 가속
    this.autoGas = false;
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
  enableSensors() { return this.tilt.enable(); } // 반드시 사용자 제스처(시작 버튼) 안에서 호출
  calibrate() { const ok = this.tilt.calibrate(); if (ok) this.layout(); return ok; }
  get tiltAlive() { return this.tilt.alive; }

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
      if (e.code === 'Space') this.onButton('drift', false);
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
      T.update(dt);
      const full = 90 / this.sens, x = clamp(Math.abs(T.f) / full, 0, 1);
      const dz = 0.8 / full; // 미세 떨림 제거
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
    if (this.pedals === 'tilt' && this.mode === 'tilt' && T.have) { this.thr = Math.max(this.thr, T.gas); this.brk = Math.max(this.brk, T.brake); }
    if (this.autoGas) this.thr = this.brk > 0.03 ? 0 : 1;
    this.clu = Math.max(pv.clutch, this.kClu);
    // 시선: 드래그 중이 아니면 천천히 정면으로
    if (this.lookDrag.id === null) this.look *= Math.exp(-dt * 2.2);
  }
}
