// 소리: WebAudio로 합성 (엔진, 노면/바람, 타이어, 깜빡이, 경적, 충돌, 차임)
import { clamp } from './util.js';

export class Sound {
  constructor() { this.ctx = null; this.on = true; this.vol = 0.8; this.hornOn = false; }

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

  loopNoise(buf = this.noise) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 1.5); return s; }

  buildEngine() {
    const ctx = this.ctx;
    // 크랭크 회전 주파수 기준 배음: 4기통 → 짝수 배음(폭발 주기) 강조
    const N = 40, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    for (let n = 1; n <= N; n++) {
      const even = n % 2 === 0, four = n % 4 === 0;
      im[n] = (four ? 1.0 : even ? 0.55 : 0.16) / Math.pow(n, 0.72) * (0.85 + 0.3 * Math.sin(n * 1.7));
      re[n] = (n % 3 === 0 ? 0.12 : 0) / n;
    }
    const wave = ctx.createPeriodicWave(re, im, { disableNormalization: false });
    const o1 = ctx.createOscillator(); o1.setPeriodicWave(wave);
    const o2 = ctx.createOscillator(); o2.setPeriodicWave(wave); // 약간 다른 피치로 두께감
    const sub = ctx.createOscillator(); sub.type = 'sine';
    const g1 = ctx.createGain(), g2 = ctx.createGain(), gs = ctx.createGain();
    g1.gain.value = 0.6; g2.gain.value = 0.3; gs.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4; lp.frequency.value = 600;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 140; body.Q.value = 0.9; body.gain.value = 6;
    // 흡기/배기 잡음 (부하에 비례)
    const nz = this.loopNoise(this.white), nbp = ctx.createBiquadFilter(); nbp.type = 'bandpass'; nbp.Q.value = 1.2; nbp.frequency.value = 400;
    const ng = ctx.createGain(); ng.gain.value = 0;
    // 진폭 변조 (불규칙한 폭발감)
    const am = ctx.createGain(); am.gain.value = 1;
    const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 13;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.18; lfo.connect(lfoG); lfoG.connect(am.gain);
    const out = this.engOut = ctx.createGain(); out.gain.value = 0;
    o1.connect(g1); o2.connect(g2); sub.connect(gs);
    g1.connect(lp); g2.connect(lp); gs.connect(body);
    lp.connect(body); body.connect(am); am.connect(out);
    nz.connect(nbp); nbp.connect(ng); ng.connect(out);
    out.connect(this.master);
    for (const o of [o1, o2, sub, lfo]) { o.frequency.value = o === lfo ? 13 : 20; o.start(); }
    Object.assign(this, { o1, o2, sub, lp, ng, nbp, lfo, lfoG });
    // 스타터 모터
    const st = ctx.createOscillator(); st.type = 'sawtooth'; st.frequency.value = 170;
    const stg = ctx.createGain(); stg.gain.value = 0;
    const stam = ctx.createGain(); stam.gain.value = 0.5;
    const stl = ctx.createOscillator(); stl.type = 'square'; stl.frequency.value = 9;
    const stlg = ctx.createGain(); stlg.gain.value = 0.45; stl.connect(stlg); stlg.connect(stam.gain);
    const stf = ctx.createBiquadFilter(); stf.type = 'lowpass'; stf.frequency.value = 900;
    st.connect(stf); stf.connect(stam); stam.connect(stg); stg.connect(this.master);
    st.start(); stl.start();
    this.starterG = stg; this.setEngine(this.kind || 'i4');
  }

  // 차종별 음색: 실린더 수에 따라 강조되는 배음이 다르다
  setEngine(kind) {
    this.kind = kind; if (!this.ctx) return; const ctx = this.ctx, N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
    const K = { i4: [2, 0.72, 0.16], f6: [3, 0.6, 0.3], v8: [4, 0.66, 0.42], v10: [5, 0.5, 0.22], v12: [6, 0.46, 0.14], ev: [1, 1.6, 0.05] }[kind] || [2, 0.72, 0.16], [f, dec, half] = K;
    for (let n = 1; n <= N; n++) { const m = n % (f * 2) === 0 ? 1 : n % f === 0 ? 0.75 : (n * 2) % f === 0 ? half : half * 0.45; im[n] = m / Math.pow(Math.max(1, n / f), dec) * (n < f ? 0.5 : 1) * (0.85 + 0.3 * Math.sin(n * 1.7)); re[n] = (n % 3 === 0 ? 0.1 : 0) / n; }
    const w = ctx.createPeriodicWave(re, im, { disableNormalization: false }); this.o1.setPeriodicWave(w); this.o2.setPeriodicWave(w);
  }
  dctShift(d, load) { if (this.kind === 'ev') return; this.burst({ freq: d > 0 ? 260 : 420, q: 1.5, dur: 0.22, gain: 0.25 + load * 0.45, decay: 0.035 }); if (d > 0 && load > 0.6) this.burst({ freq: 1500, q: 1.4, type: 'bandpass', dur: 0.2, gain: 0.3 * load, decay: 0.03 }); }

  buildRoad() {
    const ctx = this.ctx;
    const n1 = this.loopNoise(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0; n1.connect(lp); lp.connect(g); g.connect(this.master);
    const n2 = this.loopNoise(this.white), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.4;
    const g2 = ctx.createGain(); g2.gain.value = 0; n2.connect(bp); bp.connect(g2); g2.connect(this.master);
    this.roadG = g; this.roadLP = lp; this.windG = g2;
  }

  buildTire() {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 820;
    const vib = ctx.createOscillator(); vib.frequency.value = 6.5; const vg = ctx.createGain(); vg.gain.value = 22; vib.connect(vg); vg.connect(o.frequency);
    const n = this.loopNoise(this.white), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 3;
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(this.master);
    o.start(); vib.start();
    this.tireG = g; this.tireO = o;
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
  burst({ freq = 800, q = 1, dur = 0.4, gain = 0.5, type = 'lowpass', buf = this.white, decay = 0.12 }) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = buf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.setTargetAtTime(0, t + 0.01, decay);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur);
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

  // 매 프레임
  update(veh, dt, hornHeld) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, rpm = Math.max(veh.rpm, 0), on = veh.engineOn;
    const S = veh.S, ev = S.box === 'ev', sport = !!S.G, k = rpm / S.redline;
    const load = on ? clamp(veh.throttle * 1.1 + (k > 0.92 && !ev ? 0.2 : 0), 0, 1) * (veh.shiftT > 0 && sport ? 0.4 : 1) : 0;
    const f = ev ? 40 + rpm / 60 * 3.1 : Math.max(rpm / 60, 1) * (1 + (Math.random() - 0.5) * 0.008);
    this.o1.frequency.setTargetAtTime(f, t, sport ? 0.012 : 0.03);
    this.o2.frequency.setTargetAtTime(ev ? f * 1.5 : f * 1.006, t, sport ? 0.012 : 0.03);
    this.sub.frequency.setTargetAtTime(ev ? 55 : f * 2, t, 0.03);
    this.lfo.frequency.setTargetAtTime(Math.max(f * 0.5, 2), t, 0.05);
    this.lfoG.gain.setTargetAtTime(ev ? 0 : rpm < 1300 ? 0.22 : 0.06, t, 0.1);
    this.lp.frequency.setTargetAtTime(ev ? 1800 + rpm * 0.12 : sport ? 500 + rpm * 0.42 + load * 3600 : 380 + rpm * 0.28 + load * 2200, t, 0.05);
    this.nbp.frequency.setTargetAtTime(250 + rpm * (sport ? 0.22 : 0.35), t, 0.05);
    this.ng.gain.setTargetAtTime(ev ? 0.01 + load * 0.03 : 0.02 + load * (sport ? 0.2 : 0.16) * clamp(rpm / 3000, 0.3, 1.5), t, 0.05);
    const eg = ev ? (on ? 0.02 + k * 0.06 + load * 0.05 : 0) : rpm < 60 ? 0 : (on ? (sport ? 0.17 + load * 0.3 + k * 0.17 : 0.16 + load * 0.22 + k * 0.12) : 0.1 * clamp(rpm / 800, 0, 1));
    this.engOut.gain.setTargetAtTime(eg, t, sport ? 0.03 : 0.06);
    this.starterG.gain.setTargetAtTime(veh.starting > 0 ? 0.22 : 0, t, 0.02);
    const v = Math.abs(veh.vx);
    const rough = clamp((veh.bump || 0) / 2, 0, 1) * clamp(v / 12, 0, 1);
    this.roadG.gain.setTargetAtTime(clamp(v * 0.009, 0, 0.26) + rough * 0.6, t, 0.06);
    this.roadLP.frequency.setTargetAtTime(160 + v * 18, t, 0.1);
    this.windG.gain.setTargetAtTime(clamp((v / 42) ** 2 * 0.2, 0, 0.42), t, 0.1);
    const sk = v > 2.5 ? clamp(veh.skid - 0.15, 0, 1) : 0;
    this.tireG.gain.setTargetAtTime(sk * 0.16, t, 0.05);
    this.tireO.frequency.setTargetAtTime(760 + sk * 160, t, 0.1);
    this.hornG.gain.setTargetAtTime(hornHeld ? 0.3 : 0, t, 0.012);
  }
}
