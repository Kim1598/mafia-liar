// Workshop sounds, synthesized with WebAudio (no audio files). The context starts on the first click.
export function createSound() {
  let ctx = null, master = null, noise = null, enabled = true;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch { return null; }
      master = ctx.createGain(); master.gain.value = 0.5;
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
      master.connect(comp); comp.connect(ctx.destination);
      const len = ctx.sampleRate; noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const live = () => enabled && ctx && ctx.state === 'running';

  function burst({ t = 0, f = 3000, q = 6, gain = 0.2, decay = 0.03, type = 'bandpass', sweep = 0 }) {
    if (!live()) return;
    const t0 = ctx.currentTime + t;
    const s = ctx.createBufferSource(); s.buffer = noise;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f, t0); flt.Q.value = q;
    if (sweep) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f * sweep), t0 + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    s.connect(flt); flt.connect(g); g.connect(master);
    s.start(t0, Math.random() * 0.8); s.stop(t0 + decay + 0.02);
  }
  function tone({ t = 0, f = 880, dur = 0.8, gain = 0.08, type = 'sine', detune = 0 }) {
    if (!live()) return;
    const t0 = ctx.currentTime + t;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  return {
    ensure,
    get on() { return enabled; },
    set on(v) { enabled = v; },
    tick(tac, vol = 1) {
      if (vol <= 0.01) return;
      burst({ f: tac ? 3300 : 4100, q: 7, gain: 0.09 * vol, decay: 0.028 });
      burst({ f: 8800, q: 2.5, gain: 0.035 * vol, decay: 0.01 });
    },
    screw(turns = 3, dur = 0.9) {
      const n = Math.round(turns * 5);
      for (let i = 0; i < n; i++) burst({ t: (i / n) * dur, f: 2300 + Math.random() * 900, q: 11, gain: 0.05 + Math.random() * 0.03, decay: 0.03 });
    },
    pick() { burst({ f: 5200, q: 3, gain: 0.08, decay: 0.03 }); tone({ f: 2900, dur: 0.06, gain: 0.012 }); },
    place() { burst({ f: 1500, q: 1.6, gain: 0.12, decay: 0.07 }); burst({ t: 0.045, f: 4200, q: 6, gain: 0.05, decay: 0.03 }); },
    ratchet(n = 14, gap = 0.11) { for (let i = 0; i < n; i++) { burst({ t: i * gap, f: 3800, q: 10, gain: 0.11, decay: 0.035 }); burst({ t: i * gap + 0.012, f: 1400, q: 4, gain: 0.04, decay: 0.03 }); } },
    whirr(dur = 1.8) {
      if (!live()) return;
      const n = Math.round(dur * 22);
      for (let i = 0; i < n; i++) { const k = i / n; burst({ t: Math.pow(k, 1.6) * dur, f: 3000 - k * 1200, q: 9, gain: 0.07 * (1 - k * 0.6), decay: 0.02 }); }
      burst({ f: 900, q: 0.8, gain: 0.05, decay: dur, sweep: 0.4 });
    },
    thread(dur = 1.2) { const n = Math.round(dur * 16); for (let i = 0; i < n; i++) burst({ t: (i / n) * dur, f: 700 + Math.random() * 500, q: 3, gain: 0.05, decay: 0.06 }); },
    swoosh() { burst({ f: 500, q: 0.7, gain: 0.07, decay: 0.7, type: 'lowpass', sweep: 4 }); },
    deny() { tone({ f: 196, dur: 0.18, gain: 0.05, type: 'triangle' }); tone({ t: 0.09, f: 165, dur: 0.22, gain: 0.05, type: 'triangle' }); },
    chime() {
      const notes = [659.25, 830.61, 987.77, 1318.5];
      notes.forEach((f, i) => { tone({ t: i * 0.16, f, dur: 2.4, gain: 0.05 }); tone({ t: i * 0.16, f: f * 2, dur: 1.2, gain: 0.012, detune: 4 }); });
    },
  };
}
