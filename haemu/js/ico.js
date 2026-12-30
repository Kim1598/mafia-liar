// 불러오는 화면: 등대 불빛이 6시에서 시계 방향으로 한 바퀴 돌고, 비춘 자리마다 자개 빛깔로 바뀐다.
// 게임을 준비하느라 화면이 바쁠 때도 빛이 멈추지 않게, 되는 기기에서는 따로 도는 일꾼(Worker)이 그린다.
(function () {
  function core(cv, off, on, done) {
    const S = cv.width, c = cv.getContext('2d'), T = Math.round(S / 3), C = S / 2, X = Math.round(C - T / 2), Y = Math.round(C - T * .368), mk = n => { if (typeof document === 'undefined') return new OffscreenCanvas(n, n); const e = document.createElement('canvas'); e.width = e.height = n; return e; };
    const A = mk(T), a = A.getContext('2d'), H = Math.round(S / 2), B = mk(H), b = B.getContext('2d'), TAU = Math.PI * 2, W = .11, S0 = .035, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = v => { v = cl(v); return v * v * (3 - 2 * v); }, L = [[453, 86], [503.6, 0]];
    const box = (g, x, y, w, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + w, r); g.arcTo(x + w, y + w, x, y + w, r); g.arcTo(x, y + w, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const cone = (g, x, y, f, n) => { if (!g.createConicGradient) return null; const k = g.createConicGradient(Math.PI / 2, x, y); for (let i = 0; i <= n; i++) k.addColorStop(i / n, f(i / n)); return k; }; // 0 = 6시, 시계 방향
    let v = 0, to = 0, cap = .05, sp = 0, at = 0, t0 = 0, last = 0, fin = 0, over = 0, said = 0; const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(() => f(performance.now()), 16);
    // 켜진 창: 처음부터 금빛
    const lamp = () => { for (const x of [464, 518]) { const u = v => (.5 + (v - 512) / 1024 * .95), q = 512; c.drawImage(on, u(x) * q, u(336) * q, 42 / 1024 * .95 * q, 68 / 1024 * .95 * q, X + u(x) * T, Y + u(336) * T, 42 / 1024 * .95 * T, 68 / 1024 * .95 * T); } };
    const HUE = [[255, 240, 196], [150, 255, 222], [255, 160, 214], [160, 170, 255]]; // 빛줄기 뒤로 번지는 자개 빛
    function frame(now) {
      if (!t0) t0 = last = now; const dt = Math.min(.1, (now - last) / 1000), t = (now - t0) / 1000; last = now;
      const goal = fin ? 1 : to + (cap - to) * (1 - Math.exp(-(now - at) / 3800)), want = fin ? .85 : Math.min(.55, Math.max(0, goal - v) * 2.6); sp += (want - sp) * (1 - Math.exp(-dt * 7)); v = Math.min(fin ? 1 : Math.max(v, goal), v + sp * dt); if (v >= 1) over += dt;
      const h = v * (1 + W + S0), al = f => Math.max(sm((h - f) / W) * sm(f / S0), sm((h - 1 - f) / S0)), bm = sm(t / .5) * (1 - sm(over / .45)), hd = h - W * .30;
      c.clearRect(0, 0, S, S);
      if (bm > 0) { // 빛줄기
        b.globalCompositeOperation = 'copy'; const k = cone(b, H / 2, H / 2, f => { let d = f - hd; d -= Math.round(d); const e = d > 0 ? Math.exp(-d * d / .0006) : Math.exp(-d * d / .0016) * .66 + Math.exp(d / .070) * .34, i = cl(-d / .15) * 3, j = Math.min(2, i | 0), m = i - j, q = HUE[j].map((x, n) => x + (HUE[j + 1][n] - x) * m | 0); return `rgba(${q},${(e * (d < -.4 ? 0 : 1)).toFixed(3)})`; }, 120);
        if (k) { b.fillStyle = k; b.fillRect(0, 0, H, H); b.globalCompositeOperation = 'destination-in'; const r = b.createRadialGradient(H / 2, H / 2, 0, H / 2, H / 2, H / 2); r.addColorStop(0, '#000'); r.addColorStop(.18, 'rgba(0,0,0,.80)'); r.addColorStop(.42, 'rgba(0,0,0,.50)'); r.addColorStop(.72, 'rgba(0,0,0,.18)'); r.addColorStop(1, 'rgba(0,0,0,0)'); b.fillStyle = r; b.fillRect(0, 0, H, H); c.globalAlpha = .82 * bm; c.drawImage(B, 0, 0, S, S); c.globalAlpha = 1; } else b.clearRect(0, 0, H, H);
      }
      c.save(); box(c, X, Y, T, T * .27); c.clip(); c.drawImage(off, X, Y, T, T); lamp();
      a.globalCompositeOperation = 'copy'; a.drawImage(on, 0, 0, T, T); a.globalCompositeOperation = 'destination-in'; a.fillStyle = cone(a, C - X, C - Y, f => `rgba(0,0,0,${al(f).toFixed(3)})`, 96) || `rgba(0,0,0,${v})`; a.fillRect(0, 0, T, T); c.drawImage(A, X, Y);
      if (bm > 0) { // 방금 비춘 자개가 한 번 더 반짝인다
        a.globalCompositeOperation = 'copy'; a.drawImage(on, 0, 0, T, T); a.globalCompositeOperation = 'destination-in'; const k = cone(a, C - X, C - Y, f => { const d = hd - f; return `rgba(0,0,0,${(d > -.02 ? sm((d + .02) / .05) * Math.exp(-Math.max(0, d - .03) / .085) * .75 : 0).toFixed(3)})`; }, 96);
        if (k) { a.fillStyle = k; a.fillRect(0, 0, T, T); c.globalCompositeOperation = 'lighter'; c.globalAlpha = bm; c.drawImage(A, X, Y); } c.globalCompositeOperation = 'source-over'; c.globalAlpha = .85 * bm; c.drawImage(B, 0, 0, S, S); c.globalAlpha = 1;
      }
      if (over > 0 && over < 1.2) { const u = over / 1.2, r = c.createRadialGradient(C, C, 0, C, C, T * (.15 + u * .9)), z = Math.sin(Math.PI * u) * .34; r.addColorStop(0, `rgba(255,236,190,${z})`); r.addColorStop(.6, `rgba(196,240,236,${z * .5})`); r.addColorStop(1, 'rgba(255,200,236,0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = r; c.fillRect(X, Y, T, T); c.globalCompositeOperation = 'source-over'; } // 다 돌면 한 번 은은하게 빛난다
      c.restore();
      { const r = c.createRadialGradient(C, C, 0, C, C, T * .30), z = (.30 + .08 * Math.sin(t * 2.4)) * sm(t / .5); r.addColorStop(0, `rgba(255,214,130,${z})`); r.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = r; c.fillRect(C - T * .3, C - T * .3, T * .6, T * .6); }
      if (v >= 1 && over > .12 && !said) { said = 1; done('end'); } if (over < 1.25) raf(frame);
    }
    raf(frame); done('on'); return m => { if (m.fin) fin = 1; else if (m.to >= to) { to = m.to; cap = Math.max(cap, m.cap); at = performance.now(); } };
  }
  const ico = document.getElementById('ico'); let set = null, ends = 0, q = { to: 0, cap: .05 }, res; const ended = new Promise(r => { res = r; });
  const say = m => { if (m === 'on') ico.classList.add('on'); else if (m === 'end') res(); };
  const pic = u => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = u; });
  const begin = f => { set = f; set(q); if (ends) set({ fin: 1 }); };
  window.ICO = { p: (to, cap) => { q = { to, cap: Math.max(to, cap || to + .06) }; if (set) set(q); }, end: () => { ends = 1; if (set) set({ fin: 1 }); return Promise.race([ended, new Promise(r => setTimeout(r, 2600))]); } };
  Promise.all([pic('assets/off.webp'), pic('assets/on.webp')]).then(async ([off, on]) => {
    const cv = document.createElement('canvas'), w = ico.clientWidth || 140; cv.width = cv.height = Math.round(w * 3 * Math.min(2, window.devicePixelRatio || 1)); const here = () => { ico.appendChild(cv); begin(core(cv, off, on, say)); };
    if (!cv.transferControlToOffscreen || !window.createImageBitmap || !window.Worker) return here();
    let k; try { k = new Worker(URL.createObjectURL(new Blob([`const core = ${core}; let set; onmessage = e => { const d = e.data; if (d === 'hi') { new OffscreenCanvas(1, 1).getContext('2d').createConicGradient; postMessage('hi'); } else if (d.cv) set = core(d.cv, d.off, d.on, m => postMessage(m)); else if (set) set(d); };`], { type: 'text/javascript' }))); } catch { return here(); }
    const ok = await new Promise(r => { k.onmessage = () => r(1); k.onerror = e => { e.preventDefault && e.preventDefault(); r(0); }; k.postMessage('hi'); setTimeout(r, 1200, 0); }); if (!ok) { k.terminate(); return here(); }
    const [x, y] = await Promise.all([createImageBitmap(off), createImageBitmap(on)]), o = cv.transferControlToOffscreen(); ico.appendChild(cv); k.onmessage = e => say(e.data); k.postMessage({ cv: o, off: x, on: y }, [o, x, y]); begin(m => k.postMessage(m));
  }).catch(() => res());
})();
