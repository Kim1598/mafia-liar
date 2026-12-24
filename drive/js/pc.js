// 컴퓨터용: 기기 판별, 게임패드·레이싱 휠, 키보드/패드로 메뉴 이동, 키 안내
import { clamp } from './util.js';

// 주 입력이 마우스인 기기를 컴퓨터로 본다 (터치 화면이 달린 노트북 포함, 휴대폰·태블릿 제외)
export function isComputer(dev) {
  if (dev === 'pc' || dev === 'phone') return dev === 'pc';
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return !mobile && matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches;
}

// 바꿀 수 있는 키: 방향, 가속, 브레이크 (각각 두 개까지)
export const ACTS = [['left', '핸들 왼쪽'], ['right', '핸들 오른쪽'], ['gas', '가속 (악셀)'], ['brake', '브레이크']];
export const BIND0 = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'] };
const okCode = c => typeof c === 'string' && /^\w{1,24}$/.test(c);
export function cleanBinds(b) { // 저장된 값이 이상하면 기본값
  const o = {}, seen = new Set(); if (!b || typeof b !== 'object') b = BIND0;
  for (const [k] of ACTS) { o[k] = (Array.isArray(b[k]) ? b[k] : BIND0[k]).filter(c => okCode(c) && !seen.has(c)).slice(0, 2); o[k].forEach(c => seen.add(c)); }
  return o;
}
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: '왼쪽 Shift', ShiftRight: '오른쪽 Shift', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', NumpadAdd: '숫자판 +', NumpadSubtract: '숫자판 -', NumpadMultiply: '숫자판 *', NumpadDivide: '숫자판 /', NumpadDecimal: '숫자판 .', NumpadEnter: '숫자판 Enter', Lang1: '한/영', Lang2: '한자' };
export const keyName = c => NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자판 ');
export const canBind = c => okCode(c) && !/^(Escape|Tab|F\d+|Control|Alt|Meta|OS|CapsLock|ContextMenu|PrintScreen|Unidentified)/.test(c);
// 원래 다른 일을 하던 키
export const FIXED = { Space: '주차 브레이크', KeyQ: '왼쪽 방향지시등', KeyE: '오른쪽 방향지시등', KeyZ: '비상등', KeyL: '전조등', KeyB: '안전띠', KeyF: '시동', KeyC: '시점', KeyV: '전체 화면', KeyH: '경적', KeyM: '소리 끄기', KeyX: '뒤 보기', Comma: '둘러보기', Period: '둘러보기', ShiftLeft: '클러치', ShiftRight: '클러치', Backspace: '서킷 복귀', BracketLeft: '저단 변속', BracketRight: '고단 변속', KeyP: '기어 P', KeyR: '기어 R', KeyN: '기어 N', Digit1: '기어 P·1단', Digit2: '기어 R·2단', Digit3: '기어 N·3단', Digit4: '기어 D·4단', Digit5: '5단' };

// 키 안내 글자: [키보드, 게임패드]
export const KEYS = { belt: ['B', '십자키 ↑'], brake: ['S', 'LT'], gas: ['W', 'RT'], clutch: ['Shift', 'B'], engine: ['F', 'X'], drive: ['4', 'RB'], first: ['1', 'RB'], hand: ['Space', 'A'], sigL: ['Q', '십자키 ←'] };

const live = c => { const v = c.v; return c.moved ? v : null; };
export class Pad {
  constructor(maps) {
    this.maps = maps || {}; this.on = false; this.std = true; this.blocked = false; this.id = ''; this.x = 0; this.gas = 0; this.brk = 0; this.clu = 0; this.look = 0;
    this.used = false; this.ax = []; this.bt = []; this.down = []; this.x0 = 0; this.gp = null; this.onPress = () => {}; this.onConnect = () => {};
  }
  get map() { return this.maps[this.id]; }
  read(c) { // 저장한 축/버튼 → 0..1 (핸들은 -1..1)
    if (!c) return 0;
    if (c.b != null) return this.bt[c.b] || 0;
    const q = this.ax[c.a], v = q && live(q); return v == null ? 0 : (v - c.r) / (c.m - c.r);
  }
  poll() {
    let g = null;
    if (!this.blocked) try { const L = navigator.getGamepads ? [...navigator.getGamepads()].filter(q => q && q.connected && (q.axes.length || q.buttons.length)) : []; g = L.find(q => this.maps[q.id]) || L.find(q => q.mapping === 'standard') || L[0] || null; } catch (e) { this.blocked = true; }
    this.gp = g;
    if (!g) { if (this.on) { this.on = false; this.used = false; this.x = this.gas = this.brk = this.clu = this.look = 0; for (let i = 0; i < this.down.length; i++) if (this.down[i]) { this.down[i] = false; this.onPress(i, false); } this.onConnect(false); } return; }
    if (!this.on || g.id !== this.id) { this.on = true; this.id = g.id; this.std = g.mapping === 'standard'; this.ax = []; this.down = []; this.used = false; this.x0 = null; this.onConnect(true); }
    // 한 번도 움직이지 않은 축은 0으로만 나오는 휠이 있어, 값이 바뀐 뒤부터 믿는다
    g.axes.forEach((v, i) => { const q = this.ax[i] || (this.ax[i] = { v, moved: v !== 0 }); if (v !== q.v) q.moved = true; q.v = v; });
    this.bt = g.buttons.map(b => b.pressed ? Math.max(b.value, 0.0001) : b.value);
    const M = this.map, A = i => (this.ax[i] ? this.ax[i].v : 0), dz = (v, d) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
    if (M) { this.x = clamp(this.read(M.steer), -1, 1); const p = c => clamp((this.read(c) - 0.03) / 0.95, 0, 1); this.gas = p(M.gas); this.brk = p(M.brake); this.clu = p(M.clutch); this.look = 0; }
    else {
      const x = dz(A(0), 0.09); this.x = this.std ? Math.sign(x) * Math.pow(Math.abs(x), 1.7) : A(0);
      this.gas = this.std ? this.bt[7] || 0 : 0; this.brk = this.std ? this.bt[6] || 0 : 0; this.clu = this.std ? this.bt[1] || 0 : 0; this.look = this.std ? dz(A(2), 0.25) : 0;
    }
    if (this.x0 == null) this.x0 = this.x;
    if (Math.abs(this.x - this.x0) > 0.2 || this.gas > 0.25 || this.brk > 0.25) this.used = true;
    const act = this.std || M; if (!act) return;
    for (let i = 0; i < this.bt.length; i++) { const d = this.bt[i] > 0.5; if (d !== !!this.down[i]) { this.down[i] = d; if (d) this.used = true; this.onPress(i, d); } }
    // 왼쪽 스틱도 메뉴 이동에 쓴다 (100~103)
    if (this.std) [[1, -1, 100], [1, 1, 101], [0, -1, 102], [0, 1, 103]].forEach(([a, s, i]) => { const d = A(a) * s > (this.down[i] ? 0.35 : 0.65); if (d !== !!this.down[i]) { this.down[i] = d; this.onPress(i, d); } });
  }
  release() { this.used = false; this.x0 = this.x; } // 키보드·마우스를 쓰면 넘겨준다
  rumble(ms) { const v = this.used && this.gp && this.gp.vibrationActuator; if (v && v.playEffect) try { const p = v.playEffect('dual-rumble', { duration: clamp(ms * 1.6, 25, 260), strongMagnitude: clamp(ms / 160, 0.12, 1), weakMagnitude: clamp(ms / 90, 0.2, 1) }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 진동 미지원 */ } }
}

// 핸들·페달 맞추기: 시키는 대로 움직이면 어떤 축·버튼인지 찾아 저장한다
const STEPS = [['steer', '핸들을 오른쪽으로 크게 돌렸다가 가운데로 놓으세요'], ['gas', '가속 페달을 끝까지 밟았다가 떼세요'], ['brake', '브레이크 페달을 끝까지 밟았다가 떼세요'], ['clutch', '클러치 페달을 끝까지 밟았다가 떼세요', true], ['up', '오른쪽 패들(고단)을 눌렀다 떼세요', true], ['dn', '왼쪽 패들(저단)을 눌렀다 떼세요', true]];
export class PadSetup {
  constructor(pad) { this.pad = pad; this.done = true; }
  start() { this.M = {}; this.i = -1; this.done = false; this.next(); }
  next() { this.i++; this.t = 0; this.base = null; this.hit = null; if (this.i >= STEPS.length) this.done = true; }
  get text() { return STEPS[this.i] ? `${this.i + 1} / ${STEPS.length}  ${STEPS[this.i][1]}` : ''; }
  get canSkip() { return !!(STEPS[this.i] && STEPS[this.i][2]); }
  get level() { const h = this.hit; return !h ? 0 : h.b != null ? this.pad.bt[h.b] || 0 : clamp(Math.abs(this.pad.ax[h.a].v - this.base.ax[h.a]) / 2, 0, 1); }
  step(dt) {
    const P = this.pad; if (this.done || !P.on) return; this.t += dt;
    if (!this.base) { if (this.t > 0.4) this.base = { ax: P.ax.map(q => q.v), mv: P.ax.map(q => q.moved), bt: P.bt.slice() }; return; }
    // 처음 신호를 보내는 축이 0에서 페달을 뗀 값(±1)으로 튀는 것은 움직임으로 치지 않는다
    P.ax.forEach((q, a) => { if (q.moved && !this.base.mv[a]) { this.base.mv[a] = true; if (Math.abs(q.v) > 0.6) this.base.ax[a] = q.v; } });
    const k = STEPS[this.i][0], only = k === 'up' || k === 'dn', used = Object.values(this.M);
    if (!this.hit) {
      let best = 0.45;
      if (!only) P.ax.forEach((q, a) => { const d = q.v - (this.base.ax[a] || 0); if (Math.abs(d) > best && !used.some(u => u.a === a && (u.s === Math.sign(d) || u === this.M.steer))) { best = Math.abs(d); this.hit = { a, s: Math.sign(d), e: q.v }; } });
      if (!this.hit && k !== 'steer') P.bt.forEach((v, b) => { if (v > 0.5 && !(this.base.bt[b] > 0.5) && !used.some(u => u.b === b)) this.hit = { b }; });
      return;
    }
    const h = this.hit;
    if (h.b != null) { if (P.bt[h.b] < 0.2) { this.M[k] = h; this.next(); } return; }
    const v = P.ax[h.a].v; if ((v - h.e) * h.s > 0) { h.e = v; this.back = 0; }
    if (Math.abs(v - h.e) > 0.5 * Math.max(0.5, Math.abs(h.e - this.base.ax[h.a]))) this.back = (this.back || 0) + dt; else this.back = 0;
    if (this.back > 0.3) { const full = e => Math.abs(e) > 0.75 ? Math.sign(e) : e; this.M[k] = k === 'steer' ? { a: h.a, s: h.s, r: 0, m: h.s } : { a: h.a, s: h.s, r: Math.abs(v) < 0.06 ? 0 : full(v), m: full(h.e) }; this.back = 0; this.next(); }
  }
}

// 메뉴에서 방향키·십자키로 버튼 사이를 옮겨 다니기
const SEL = 'button,select,input';
const shown = e => !e.disabled && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
export function navFocus(scr) {
  const a = document.activeElement; if (a && scr.contains(a) && a.matches(SEL) && shown(a)) return a;
  const L = [...scr.querySelectorAll(SEL)].filter(shown); return L.find(e => e.matches('.scr .set select')) || L.find(e => e.matches('.sel')) || L.find(e => e.matches('.pri')) || L[0] || null;
}
export function navMove(scr, dx, dy) {
  const a = document.activeElement, c = navFocus(scr); if (!c) return;
  if (c !== a) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); return; }
  if (dx && c.tagName === 'SELECT') { const i = clamp(c.selectedIndex + dx, 0, c.options.length - 1); if (i !== c.selectedIndex) { c.selectedIndex = i; c.dispatchEvent(new Event('change', { bubbles: true })); } return; }
  if (dx && c.type === 'range') { c.value = Number(c.value) + dx * Number(c.step || 1); c.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const r = c.getBoundingClientRect(); let best = null, bs = 1e9;
  for (const e of scr.querySelectorAll(SEL)) {
    if (e === c || !shown(e)) continue; const q = e.getBoundingClientRect(); if (!q.width) continue;
    // 진행 방향으로 떨어진 거리 + 옆으로 어긋난 거리
    const f = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : (dy > 0 ? q.top - r.bottom : r.top - q.bottom); if (f < -4) continue;
    const s = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), m = dx ? Math.abs((q.top + q.bottom - r.top - r.bottom) / 2) : Math.abs((q.left + q.right - r.left - r.right) / 2);
    const k = Math.max(0, f) + s * 4 + m * 0.3; if (k < bs) { bs = k; best = e; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); }
}
