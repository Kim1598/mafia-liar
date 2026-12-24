// 소리: WebAudio로 합성 (엔진, 흡기·터보·기어, 노면·바람, 타이어, 경쟁차, 깜빡이, 경적, 충돌, 차임)
import { clamp, lerp } from './util.js';
import { EngineVoice, engineKind, prewarm } from './enginesound.js';

const TAU = Math.PI * 2;

export class Sound {
  constructor() { this.ctx = null; this.on = true; this.vol = 0.8; this.kind = 'i4'; this.red = 6500; this.view = 0; this.open = false; this.rain = 0; this.near = []; }

  // 사용자 제스처 안에서 호출
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 무시 */ }
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master = ctx.createGain(); this.master.gain.value = this.on ? this.vol : 0;
    this.master.connect(comp); comp.connect(ctx.destination);
    // 공용 노이즈 버퍼
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { // 핑크 노이즈 근사
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
    this.noise = buf;
    const white = ctx.createBuffer(1, len, ctx.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.white = white;
    this.buildEngine();
    this.buildRoad();
    this.buildTire();
    this.buildHorn();
    this.buildClicks();
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }
  setEnabled(on) { this.on = on; if (this.master) this.master.gain.setTargetAtTime(on ? this.vol : 0, this.ctx.currentTime, 0.05); }
  setVolume(v) { this.vol = v; this.setEnabled(this.on); }

  loopNoise(buf = this.noise) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 1.5); return s; }
  // 작은 도우미: 게인·필터·발진기
  G(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  F(type, f, q, to) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
  O(type, f, to) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; }
  to(p, v, tc = 0.05) { p.setTargetAtTime(v, this.ctx.currentTime, tc); }

  buildEngine() {
    // 실내에서는 소리가 부드럽게, 바깥 시점과 오픈카에서는 그대로 들린다
    this.cabin = this.F('lowpass', 20000, 0.5, this.master); this.boom = this.F('peaking', 110, 0.8, this.cabin); this.boom.gain.value = 0;
    this.engBus = this.G(1, this.boom); this.voice = null;
    // 흡기음, 터보 휘파람과 공기 소리, 슈퍼차저, 직선 기어음
    this.inG = this.G(0, this.engBus); this.inF = this.F('bandpass', 400, 1.1, this.inG); this.loopNoise(this.white).connect(this.inF);
    this.tbG = this.G(0, this.engBus); this.tbO = this.O('sine', 5000, this.tbG); this.thG = this.G(0, this.engBus); this.thF = this.F('bandpass', 4200, 1.4, this.thG); this.loopNoise(this.white).connect(this.thF);
    this.scG = this.G(0, this.engBus); const scf = this.F('lowpass', 3800, 0.7, this.scG); this.scO = this.O('sawtooth', 200, scf); this.scO2 = this.O('triangle', 400, scf);
    this.gwG = this.G(0, this.engBus); const gwf = this.F('lowpass', 5200, 0.6, this.gwG); this.gwO = this.O('triangle', 200, gwf); this.gwO2 = this.O('sine', 300, gwf);
    // 전기차: 인버터 배음 + 낮은 울림
    this.evG = this.G(0, this.engBus); const evf = this.evF = this.F('lowpass', 3000, 0.7, this.evG); this.ev = [[1, 'sawtooth', 0.16], [1.5, 'sawtooth', 0.1], [4, 'sine', 0.2], [8, 'sine', 0.22], [12, 'triangle', 0.08], [24, 'sine', 0.05]].map(([k, type, g]) => ({ k, o: this.O(type, 40 * k, this.G(g, evf)) }));
    // 스타터 모터
    this.starterG = this.G(0, this.master); const am = this.G(0.5, this.starterG), st = this.F('lowpass', 900, 0.7, am); this.O('sawtooth', 170, st); this.O('square', 9, this.G(0.45, am.gain));
    this.rv = [0, 1].map(() => { const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.G(1); pan.connect(this.master); return { pan, lp: this.F('lowpass', 6000, 0.5, pan), car: null, v: null, key: '' }; });
    this.setEngine(this.kind, this.red);
  }

  // 차종별 음색
  setEngine(kind, red = 6500, open = false) {
    this.kind = kind; this.red = red; this.open = open; if (!this.ctx) return; const old = this.voice; this.voice = null; this.boost0 = 0; this.thr0 = 0;
    if (old) { old.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); setTimeout(() => old.dispose(), 200); }
    this.E = engineKind(kind); if (this.E) this.voice = new EngineVoice(this.ctx, kind, red, this.engBus);
  }
  prepare(list) { if (this.ctx) for (const [k, red] of list) prewarm(this.ctx, k, red); }

  // 순차·듀얼클러치 변속: 짧게 끊기는 소리와 배기 터짐
  dctShift(d, load) {
    if (!this.E) return; const race = !!this.E.gw; this.burst({ freq: d > 0 ? 240 : 420, q: 1.5, dur: 0.2, gain: (0.18 + load * 0.35) * (race ? 1.3 : 1), decay: 0.03 }); if (race) this.play(this.tockBuf, 0.5, 0.55);
    if (d > 0 && load > 0.6) this.bang(0.35 + 0.35 * load, 1); else if (d < 0 && Math.random() < 0.5) this.bang(0.22, 2);
  }
  // 배기관에서 터지는 소리 n번
  bang(g = 0.4, n = 1) { if (!this.E || !this.ctx) return; const k = this.E.dr > 1.8 ? 1 : 0.5; if (this.E.dr < 1.4) return; for (let i = 0; i < n; i++) { const w = i * (0.05 + Math.random() * 0.06); this.burst({ freq: 700 + Math.random() * 900, q: 2.2, dur: 0.16, gain: g * k * (0.6 + Math.random() * 0.6), decay: 0.022, when: w, to: this.engBus }); this.burst({ freq: 150, q: 1, dur: 0.18, gain: g * k * 0.9, decay: 0.035, when: w, to: this.engBus }); } }

  buildRoad() {
    this.roadG = this.G(0, this.master); this.roadLP = this.F('lowpass', 300, 0.5, this.roadG); this.loopNoise().connect(this.roadLP);
    this.windG = this.G(0, this.master); this.windF = this.F('bandpass', 700, 0.35, this.windG); this.loopNoise(this.white).connect(this.windF);
    // 연석을 밟는 드르륵, 자갈·흙이 튀는 소리, 급제동(ABS) 떨림
    this.kbG = this.G(0, this.master); const kf = this.F('lowpass', 420, 1.2, this.kbG); this.kbO = this.O('sawtooth', 60, kf); this.loopNoise().connect(this.G(0.5, kf));
    this.gvG = this.G(0, this.master); this.gvF = this.F('bandpass', 2200, 0.7, this.gvG); this.loopNoise(this.white).connect(this.gvF);
    this.absG = this.G(0, this.master); const am = this.G(0.5, this.absG), af = this.F('lowpass', 260, 1, am); this.loopNoise().connect(af); this.O('square', 16, this.G(0.5, am.gain));
    this.rainG = this.G(0, this.master); this.rainF = this.F('bandpass', 1500, 0.4, this.rainG); this.loopNoise(this.white).connect(this.rainF);
    // 옆을 지나가는 차의 바람 소리
    const P = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.G(1); P.connect(this.master); this.passP = P; this.passG = this.G(0, P); this.passF = this.F('lowpass', 700, 0.6, this.passG); this.loopNoise().connect(this.passF);
  }

  buildTire() {
    // 고무가 끌리는 소리: 잡음으로 흔들리는 두 음 + 마찰 잡음
    this.tireG = this.G(0, this.master); const f = this.F('bandpass', 1300, 0.7, this.tireG); this.tO = [this.O('triangle', 760, f), this.O('sawtooth', 1015, this.G(0.28, f))]; const fm = this.G(46), nf = this.F('lowpass', 34, 0.7, fm); this.loopNoise().connect(nf); for (const o of this.tO) fm.connect(o.frequency);
    this.scrubG = this.G(0, this.master); this.scrubF = this.F('bandpass', 1700, 1.6, this.scrubG); this.loopNoise(this.white).connect(this.scrubF);
  }

  buildHorn() {
    const ctx = this.ctx;
    const a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = b.type = 'square'; a.frequency.value = 415; b.frequency.value = 495;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 0.6;
    const ws = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.5); } ws.curve = c;
    const g = ctx.createGain(); g.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(ws); ws.connect(g); g.connect(this.master);
    a.start(); b.start();
    this.hornG = g;
  }

  buildClicks() {
    const ctx = this.ctx, sr = ctx.sampleRate;
    const mk = (f, dur, decay, noiseAmt) => {
      const n = Math.floor(sr * dur), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sin(2 * Math.PI * f * t) * 0.6 + (Math.random() * 2 - 1) * noiseAmt) * Math.exp(-t / decay); }
      return buf;
    };
    this.tickBuf = mk(2400, 0.04, 0.004, 0.6);
    this.tockBuf = mk(1500, 0.05, 0.006, 0.5);
    this.thudBuf = mk(55, 0.35, 0.07, 0.25);
  }

  play(buf, gain = 1, rate = 1, when = 0) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain; s.connect(g); g.connect(this.master); s.start(this.ctx.currentTime + when);
  }
  tick(on) { this.play(on ? this.tickBuf : this.tockBuf, 0.55); }

  // 짧은 효과음
  burst({ freq = 800, q = 1, dur = 0.4, gain = 0.5, type = 'lowpass', buf = this.white, decay = 0.12, when = 0, to = this.master }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = buf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.setTargetAtTime(0, t + 0.01, decay);
    s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + dur);
  }
  crash(imp) {
    const k = clamp(imp / 8, 0.25, 1);
    this.burst({ freq: 1400, q: 0.7, dur: 0.9, gain: 0.9 * k, decay: 0.16 });
    this.burst({ freq: 3800, q: 2, type: 'bandpass', dur: 0.5, gain: 0.35 * k, decay: 0.08 });
    this.play(this.thudBuf, 1.2 * k, 1);
  }
  curb(v) { const k = clamp(v / 8, 0.2, 1); this.play(this.thudBuf, 0.9 * k, 1.6); this.burst({ freq: 500, dur: 0.15, gain: 0.25 * k, decay: 0.03 }); }
  grind() { this.burst({ freq: 2600, q: 4, type: 'bandpass', dur: 0.45, gain: 0.5, decay: 0.12 }); this.burst({ freq: 900, q: 6, type: 'bandpass', dur: 0.4, gain: 0.4, decay: 0.1 }); }
  chime(f = 880, gain = 0.35) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.setTargetAtTime(0, t + 0.02, 0.25);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1.5);
  }
  dingdong() { this.chime(784, 0.3); setTimeout(() => this.chime(622, 0.3), 380); }
  buzzer() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = 220; g.gain.setValueAtTime(0.22, t); g.gain.setValueAtTime(0.22, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 0.65);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.7);
  }
  // 다른 차 경적 (거리 감쇠)
  otherHorn(dist) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, k = clamp(1 / (1 + dist / 12), 0.05, 0.8);
    const a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = b.type = 'square';
    const base = 380 + Math.random() * 120; a.frequency.value = base; b.frequency.value = base * 1.2;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    const beeps = Math.random() < 0.5 ? [[0, 0.5]] : [[0, 0.16], [0.24, 0.5]];
    for (const [s, e] of beeps) { g.gain.setValueAtTime(0.32 * k, t + s); g.gain.setValueAtTime(0.32 * k, t + e - 0.02); g.gain.linearRampToValueAtTime(0, t + e); }
    a.connect(f); b.connect(f); f.connect(g); g.connect(this.master); a.start(t); b.start(t); a.stop(t + 0.6); b.stop(t + 0.6);
  }

  // 가까운 경쟁차 두 대의 엔진 소리: 거리 감쇠, 좌우 위치, 도플러
  others(me, cars) {
    if (!this.ctx) return; const t = this.ctx.currentTime, fx = Math.sin(me.h), fz = Math.cos(me.h), vx = fx * me.vx + fz * me.vy, vz = fz * me.vx - fx * me.vy, L = this.near; L.length = 0;
    for (const a of cars) { const v = a.v || a, dx = v.x - me.x, dz = v.z - me.z, d = Math.hypot(dx, dz); if (d < 75) L.push({ v, d, dx, dz, k: d - (this.rv.some(r => r.car === v) ? 6 : 0) }); } L.sort((a, b) => a.k - b.k); if (L.length > 2) L.length = 2;
    for (const r of this.rv) if (r.car && !L.some(q => q.v === r.car)) { r.car = null; if (r.v) r.v.update(1000, 0, 0, t); }
    for (const q of L) { let r = this.rv.find(x => x.car === q.v); if (!r) { r = this.rv.find(x => !x.car); if (!r) continue; r.car = q.v; const key = q.v.S.snd + q.v.S.redline; if (r.key !== key) { if (r.v) r.v.dispose(); r.v = engineKind(q.v.S.snd) ? new EngineVoice(this.ctx, q.v.S.snd, q.v.S.redline, r.lp) : null; r.key = key; } } r.q = q; }
    for (const r of this.rv) { const v = r.car; if (!v || !r.v) continue; const { dx, dz, d } = r.q, wx = Math.sin(v.h) * v.vx + Math.cos(v.h) * v.vy, wz = Math.cos(v.h) * v.vx - Math.sin(v.h) * v.vy, cl = -((wx - vx) * dx + (wz - vz) * dz) / Math.max(d, 1), side = -(dx * fz - dz * fx) / Math.max(d, 3), back = (dx * fx + dz * fz) > 0; r.v.update(v.rpm, v.throttle, 0.62 / (1 + (d / 9) ** 1.6) * (0.5 + 0.5 * v.throttle) * (this.view === 0 && !this.open ? 0.75 : 1), t, clamp(1 + cl / 343, 0.75, 1.3), 0.03); if (r.pan.pan) r.pan.pan.setTargetAtTime(clamp(side, -0.85, 0.85), t, 0.05); r.lp.frequency.setTargetAtTime(clamp((back ? 5200 : 3400) - d * 40, 700, 6000), t, 0.05); }
  }
  // 옆을 지나가는 차: 거리와 상대 속도
  passing(d, side, rel) { if (!this.ctx) return; const g = d < 16 ? clamp(rel / 26, 0, 1) / (1 + (d / 3.4) ** 2) : 0; this.to(this.passG.gain, g * 1.5, 0.05); if (g > 0.003) { this.to(this.passF.frequency, 350 + rel * 22, 0.05); if (this.passP.pan) this.to(this.passP.pan, clamp(side, -0.9, 0.9), 0.05); } }
  quiet() { if (!this.ctx) return; for (const r of this.rv) { r.car = null; if (r.v) r.v.update(1000, 0, 0, this.ctx.currentTime); } this.to(this.passG.gain, 0); }

  // 매 프레임
  update(veh, dt, hornHeld) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, rpm = Math.max(veh.rpm, 0), on = veh.engineOn, S = veh.S, E = this.E, k = clamp(rpm / S.redline, 0, 1.05), v = Math.abs(veh.vx), inside = this.view === 0 && !this.open, sport = !!S.G;
    this.to(this.cabin.frequency, inside ? (S.kind.includes('레이스') || S.kind === '프로토타입' || S.kind === '랠리카' ? 5200 : sport ? 3400 : 2300) : 18000, 0.08); this.boom.gain.setTargetAtTime(inside ? 4 : 0, t, 0.08);
    const cut = veh.shiftT > 0 && sport, load = on ? clamp((veh.ft || 0) * 1.1, 0, 1) * (cut ? 0.15 : 1) : 0;
    if (this.voice) {
      const crank = !on && veh.starting > 0, eg = rpm < 60 ? 0 : on ? (0.2 + load * 0.42 + k * 0.24) * (sport ? 1.05 : 0.8) : crank ? 0.12 : 0.12 * clamp(rpm / 800, 0, 1); this.voice.update(rpm, load, eg, t, 1, sport ? 0.014 : 0.03);
      this.to(this.inG.gain, on ? (0.01 + load * 0.15) * clamp(k * 1.6, 0.15, 1.3) * (inside ? 1.2 : 0.7) : 0, 0.05); this.to(this.inF.frequency, 240 + rpm * (sport ? 0.2 : 0.3), 0.05);
      // 터보: 압력이 차면 휘파람, 가속 페달을 떼면 바람 빠지는 소리
      const wh = E.wh || 0, b = wh && S.lag ? veh.boost : wh ? clamp(k * 1.5 - 0.3, 0, 1) * load : 0; this.to(this.tbG.gain, on ? b * b * wh * 0.02 : 0, 0.06); this.to(this.tbO.frequency, 2600 + 5600 * b * Math.sqrt(clamp(k, 0.05, 1)), 0.06); this.to(this.thG.gain, on ? b * wh * (0.012 + load * 0.045) : 0, 0.06); this.to(this.thF.frequency, 2600 + b * 2600, 0.08);
      if (wh && this.thr0 > 0.6 && veh.throttle < 0.35 && b > 0.45) { this.burst({ freq: 2500, q: 0.8, type: 'bandpass', dur: 0.5, gain: 0.2 * wh * b, decay: 0.1, to: this.engBus }); if (E.gw) for (let i = 1; i < 4; i++) this.burst({ freq: 1900, q: 1.2, type: 'bandpass', dur: 0.1, gain: 0.16 * wh * b / i, decay: 0.02, when: i * 0.055, to: this.engBus }); }
      this.thr0 = Math.max(veh.throttle, this.thr0 - dt * 6);
      this.to(this.scG.gain, E.sc && on ? E.sc * (0.012 + load * 0.055) * k : 0, 0.05); if (E.sc) { this.to(this.scO.frequency, rpm / 60 * 9.2, 0.02); this.to(this.scO2.frequency, rpm / 60 * 18.4, 0.02); }
      const gw = E.gw || 0, gs = v / S.rw / TAU; this.to(this.gwG.gain, gw ? gw * clamp(v / 30, 0, 1) * (0.014 + load * 0.022) * (inside ? 1.5 : 0.7) : 0, 0.05); if (gw) { this.to(this.gwO.frequency, clamp(gs * 41 * 1.7, 20, 7000), 0.02); this.to(this.gwO2.frequency, clamp(rpm / 60 * 15, 20, 7000), 0.02); }
      // 감속 중 배기 터짐
      if (on && sport && E.dr > 1.6 && veh.throttle < 0.08 && k > 0.42 && Math.random() < dt * (E.gw ? 9 : 4) * k) this.bang(0.16 + Math.random() * 0.16, 1); if (veh.pop > 0.65 && k > 0.97 && Math.random() < dt * 14) this.bang(0.3, 1);
      this.to(this.evG.gain, 0);
    } else { const wild = this.kind === 'evx', pw = on ? Math.max(load, veh.brake * 0.6 * (v > 3)) : 0, f = rpm / 60; this.to(this.evG.gain, on ? (0.03 + pw * 0.26 * (0.35 + k)) * clamp(v / 4 + pw, 0, 1) * (wild ? 1.35 : 0.9) : 0, 0.04); this.to(this.evF.frequency, 900 + k * 5200 + pw * 1800, 0.05); for (const q of this.ev) this.to(q.o.frequency, clamp((26 + f * (wild ? 1.15 : 0.95)) * q.k, 20, 9000), 0.025); for (const g of [this.inG, this.tbG, this.thG, this.scG, this.gwG]) this.to(g.gain, 0); }
    this.to(this.starterG.gain, veh.starting > 0 && this.E ? 0.22 : 0, 0.02);
    // 노면: 속도와 바닥 재질
    let kerb = 0, loose = 0; for (const q of veh.surf) { if (q.id === 1) kerb++; else if (q.loose) loose++; } const vk = clamp(v / 12, 0, 1), rough = clamp((veh.bump || 0) / 2.4, 0, 1) * vk;
    this.to(this.roadG.gain, (clamp(v * 0.0085, 0, 0.27) + rough * 0.4) * (inside ? 1 : 0.7), 0.06); this.to(this.roadLP.frequency, 150 + v * (inside ? 14 : 22), 0.1);
    this.to(this.windG.gain, clamp((v / 46) ** 2 * 0.17, 0, 0.42) * (this.open ? 1.7 : inside ? 0.75 : 1), 0.1); this.to(this.windF.frequency, 420 + v * (inside ? 7 : 13), 0.1);
    this.to(this.kbG.gain, kerb ? (0.12 + 0.07 * kerb) * vk : 0, 0.02); if (kerb) this.to(this.kbO.frequency, clamp(v / 0.62, 14, 150), 0.02);
    this.to(this.gvG.gain, loose ? (0.05 + loose * 0.035) * vk * (0.6 + clamp(veh.slipS || 0, 0, 1)) : 0, 0.04); this.to(this.gvF.frequency, 1300 + v * 24, 0.1);
    this.to(this.absG.gain, veh.absOn && v > 2 ? 0.5 : 0, 0.02); this.to(this.rainG.gain, this.rain * (inside ? 0.11 : 0.06), 0.2); this.to(this.rainF.frequency, inside ? 1100 : 3200, 0.2);
    // 타이어
    const sk = v > 1.6 || veh.skid > 0.5 ? clamp(veh.skid - 0.12, 0, 1.1) : 0; this.to(this.tireG.gain, sk * sk * 0.17 * (inside ? 0.75 : 1), 0.045); this.to(this.scrubG.gain, sk * 0.07, 0.05); this.to(this.tO[0].frequency, 640 + sk * 190 + v * 1.2, 0.08); this.to(this.tO[1].frequency, 870 + sk * 260 + v * 1.4, 0.08);
    this.to(this.hornG.gain, hornHeld ? 0.3 : 0, 0.012);
  }
}
