// 불러오는 화면: 등대 불빛이 6시에서 시계 방향으로 한 바퀴 돌고, 비춘 자리마다 자개 빛깔로 바뀐다.
// 불러오는 양과 상관없이 고르게 한 바퀴 돈 다음, 등댓불만 은은히 숨 쉬며 다 불러올 때까지 기다린다.
// 등대가 켜지기 전에 이름의 머리글자 NV가 먼저 나오고, 불이 켜지는 순간 초신성처럼 터지며 NoVa로 펼쳐진다.
// 게임을 준비하느라 화면이 바쁠 때도 빛이 멈추지 않게, 되는 기기에서는 따로 도는 일꾼(Worker)이 그린다.
(function () {
  function core(cv, off, on, at, done) {
    const S = cv.width, c = cv.getContext('2d'), T = Math.round(S / 3), C = S / 2, X = Math.round(C - T / 2), Y = Math.round(C - T * .368), mk = n => { if (typeof document === 'undefined') return new OffscreenCanvas(n, n); const e = document.createElement('canvas'); e.width = e.height = n; return e; };
    const A = mk(T), a = A.getContext('2d'), H = Math.round(S / 2), B = mk(H), b = B.getContext('2d'), TAU = Math.PI * 2, W = .11, S0 = .035, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = v => { v = cl(v); return v * v * (3 - 2 * v); }, L = [[453, 86], [503.6, 0]];
    const box = (g, x, y, w, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + w, r); g.arcTo(x + w, y + w, x, y + w, r); g.arcTo(x, y + w, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const cone = (g, x, y, f, n) => { if (!g.createConicGradient) return null; const k = g.createConicGradient(Math.PI / 2, x, y); for (let i = 0; i <= n; i++) k.addColorStop(i / n, f(i / n)); return k; }; // 0 = 6시, 시계 방향
    const TURN = 2.2; let t = -1, v = 0, last = 0, fin = 0, over = 0, rest = 0, said = 0; const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(() => f(performance.now()), 16);
    // 켜진 창: 처음부터 금빛
    const lamp = () => { for (const x of [464, 518]) { const u = v => (.5 + (v - 512) / 1024 * .95), q = 512; c.drawImage(on, u(x) * q, u(336) * q, 42 / 1024 * .95 * q, 68 / 1024 * .95 * q, X + u(x) * T, Y + u(336) * T, 42 / 1024 * .95 * T, 68 / 1024 * .95 * T); } };
    const HUE = [[255, 240, 196], [150, 255, 222], [255, 160, 214], [160, 170, 255]]; // 빛줄기 뒤로 번지는 자개 빛
    function frame(now) {
      if (!last) last = now; const dt = Math.min(.1, (now - last) / 1000); last = now; t = t < 0 ? Math.min(.3, (performance.timeOrigin + performance.now() - at) / 1000) : t + dt; /* 켜질 때는 시계에 맞춘다: 이름이 펼쳐지는 때와 같다 */
      const w = cl(t / TURN); v = w * .45 + sm(w) * .55; if (w >= 1) over += dt;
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
      if (fin && over > .12) { rest += dt; if (!said) { said = 1; done('end'); } } if (rest < 1.3) raf(frame);
    }
    raf(frame); done('on'); return () => { fin = 1; };
  }
  const ico = document.getElementById('ico'), bt = document.getElementById('boot'), wd = bt.querySelector('.nvw'), T0 = performance.now(), IN = 1050, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 옮기기와 투명도만 움직인다: 게임을 준비하느라 바쁠 때도 브라우저가 따로 그려 끊기지 않는다. at = 시작할 때(ms)
  const mv = (e, k, at, duration, easing = 'ease-out') => { const a = e.animate(k, { duration, easing, fill: 'both' }); a.startTime = at; return a; }, OUT = 'cubic-bezier(.13, .74, .2, 1)';
  const lets = [...wd.querySelectorAll('i')], nv = (e, j) => j % 2 ? 'translateX(var(--x)) scale(.12)' : 'translateX(var(--x))', hid = []; // N o V a: 가운데 터진 자리에서 o가, V 뒤에서 a가 나온다
  const pls = [...wd.querySelectorAll('.nvp, .nvs')], up = ico.offsetHeight / 2 + 30;
  hid.push(...lets.map((e, j) => mv(e, [{ transform: nv(e, j), opacity: j % 2 ? 0 : 1 }, { transform: nv(e, j), opacity: j % 2 ? 0 : 1 }], T0, 1)), ...pls.map(e => mv(e, [{ opacity: 0 }, { opacity: 0 }], T0, 1)));
  mv(wd, still ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${-up}px) scale(1.75)` }, { opacity: 1, transform: `translateY(${-up}px) scale(1.5)`, offset: .38, easing: 'linear' }, { opacity: 1, transform: `translateY(${-up}px) scale(1.47)`, offset: .62, easing: 'cubic-bezier(.5, 0, .2, 1)' }, { opacity: 1, transform: 'none' }], T0, IN);
  mv(ico, [{ opacity: 0 }, { opacity: 1 }], T0 + IN * .66, 420); for (const p of bt.querySelectorAll('p')) mv(p, [{ opacity: 0 }, { opacity: 1 }], T0 + IN * .8, 500); bt.classList.remove('nv');
  let open = 0; const spread = at => { if (open++) return; for (const a of hid) a.cancel();
    lets.forEach((e, j) => mv(e, j % 2 ? [{ transform: nv(e, j), opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }] : [{ transform: nv(e, j) }, { transform: 'none' }], at + (still ? 0 : 60), still ? 1 : 2100, 'cubic-bezier(.22, .52, .24, 1)'));
    pls.forEach(e => mv(e, [{ opacity: 0 }, { opacity: 1 }], at + 120, 1500)); if (still) return; const [f, r] = wd.querySelectorAll('u');
    mv(f, [{ opacity: 0, transform: 'scale(.05)' }, { opacity: 1, transform: 'scale(.55)', offset: .12 }, { opacity: .5, transform: 'scale(.9)', offset: .42 }, { opacity: 0, transform: 'scale(1.15)' }], at, 1500, 'linear'); mv(r, [{ opacity: 0, transform: 'scale(.04)' }, { opacity: .9, transform: 'scale(.3)', offset: .1 }, { opacity: 0, transform: 'scale(1.9)' }], at + 40, 1500, OUT); };
  const start = () => { const n = performance.now(), at = Math.max(T0 + IN, n + 60); spread(at); return performance.timeOrigin + at; }; // 등대와 이름이 같은 때에 시작한다
  let set = null, ends = 0, res; const ended = new Promise(r => { res = r; });
  const say = m => { if (m === 'on') ico.classList.add('on'); else if (m === 'end') res(); };
  const pic = u => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = u; });
  const begin = f => { set = f; if (ends) set(1); };
  window.ICO = { end: () => { ends = 1; if (set) set(1); return Promise.race([ended, new Promise(r => setTimeout(r, 4600))]); } }; // 다 불러왔다: 도는 중이면 마저 돌고 끝난다
  Promise.all([pic('assets/off.webp'), pic('assets/on.webp')]).then(async ([off, on]) => {
    const cv = document.createElement('canvas'), w = ico.clientWidth || 140; cv.width = cv.height = Math.round(w * 3 * Math.min(2, window.devicePixelRatio || 1)); const here = () => { ico.appendChild(cv); begin(core(cv, off, on, start(), say)); };
    if (!cv.transferControlToOffscreen || !window.createImageBitmap || !window.Worker) return here();
    let k; try { k = new Worker(URL.createObjectURL(new Blob([`const core = ${core}; let set; onmessage = e => { const d = e.data; if (d === 'hi') { new OffscreenCanvas(1, 1).getContext('2d').createConicGradient; postMessage('hi'); } else if (d.cv) set = core(d.cv, d.off, d.on, d.at, m => postMessage(m)); else if (set) set(d); };`], { type: 'text/javascript' }))); } catch { return here(); }
    const ok = await new Promise(r => { k.onmessage = () => r(1); k.onerror = e => { e.preventDefault && e.preventDefault(); r(0); }; k.postMessage('hi'); setTimeout(r, 1200, 0); }); if (!ok) { k.terminate(); return here(); }
    const [x, y] = await Promise.all([createImageBitmap(off), createImageBitmap(on)]), o = cv.transferControlToOffscreen(); ico.appendChild(cv); k.onmessage = e => say(e.data); k.postMessage({ cv: o, off: x, on: y, at: start() }, [o, x, y]); begin(m => k.postMessage(m));
  }).catch(() => { start(); res(); });
})();
