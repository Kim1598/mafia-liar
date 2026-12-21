// DOM side of the atelier: loader, intro, HUD, part card, toasts, narration, tooltip, marker, certificate.
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function loader(p, text) {
  $('#ld-bar').style.width = `${Math.round(p * 100)}%`;
  if (text) $('#ld-stage').textContent = text;
}
export function hideLoader() {
  const l = $('#loader'); l.classList.add('out');
  setTimeout(() => { l.hidden = true; }, 900);
}
export function fatal(msg) {
  $('#loader').hidden = true;
  const f = $('#fallback'); f.hidden = false;
  if (msg) $('#fallback-msg').textContent = msg;
}

export function setAccent(hex) { document.documentElement.style.setProperty('--accent', hex); }

// ---------- intro ----------
export function bindIntro({ onCfg, onMode, onEnter }) {
  for (const b of $$('#intro .sw')) b.addEventListener('click', () => onCfg(b.dataset.k, b.dataset.v));
  for (const b of $$('#intro .sg')) b.addEventListener('click', () => onMode(b.dataset.mode));
  $('#enter').addEventListener('click', onEnter);
  // arrow keys inside radio groups
  for (const g of $$('#intro [role=radiogroup]')) {
    g.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const bs = [...g.querySelectorAll('[role=radio]')], i = bs.indexOf(document.activeElement);
      if (i < 0) return;
      const n = bs[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length];
      n.focus(); n.click(); e.preventDefault();
    });
  }
}
export function syncIntro(cfg, mode) {
  for (const b of $$('#intro .sw')) { const on = cfg[b.dataset.k] === b.dataset.v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
  for (const b of $$('#intro .sg')) { const on = b.dataset.mode === mode; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
}
export function showIntro() { const i = $('#intro'); i.classList.remove('out'); i.hidden = false; setTimeout(() => $('#enter').focus({ preventScroll: true }), 50); }
export function hideIntro() { const i = $('#intro'); i.classList.add('out'); setTimeout(() => { i.hidden = true; i.classList.remove('out'); }, 800); }

// ---------- HUD ----------
export function showHUD(on = true) { for (const s of ['#hud-top', '#hud-bottom']) $(s).hidden = !on; if (!on) { $('#card').hidden = true; marker(null); tip(null); } }

export function bindHUD(h) {
  for (const b of $$('#tools .tool')) b.addEventListener('click', () => h.onTool(b.dataset.tool));
  $('#act-flip').addEventListener('click', h.onFlip);
  $('#act-loupe').addEventListener('click', h.onLoupe);
  $('#act-view').addEventListener('click', h.onView);
  $('#act-slow').addEventListener('click', h.onSlow);
  $('#act-time').addEventListener('click', h.onTime);
  $('#act-demo').addEventListener('click', h.onDemo);
  $('#act-mode').addEventListener('click', h.onMode);
  $('#act-sound').addEventListener('click', h.onSound);
  $('#btn-next').addEventListener('click', h.onNext);
  $('#card-grip').addEventListener('click', () => { const c = $('#card'); const o = c.classList.toggle('open'); $('#card-grip').setAttribute('aria-expanded', o); });
  const pops = { '#btn-menu': '#menu', '#btn-help': '#help' };
  for (const [b, p] of Object.entries(pops)) {
    $(b).addEventListener('click', (e) => {
      e.stopPropagation();
      const el = $(p), open = el.hidden;
      for (const [b2, p2] of Object.entries(pops)) { $(p2).hidden = true; $(b2).setAttribute('aria-expanded', 'false'); }
      el.hidden = !open; $(b).setAttribute('aria-expanded', String(open));
    });
  }
  document.addEventListener('pointerdown', (e) => {
    for (const [b, p] of Object.entries(pops)) if (!$(p).hidden && !$(p).contains(e.target) && !$(b).contains(e.target)) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); }
  });
  let armed = 0;
  $('#mn-reset').addEventListener('click', () => {
    const b = $('#mn-reset');
    if (Date.now() - armed < 4000) { armed = 0; b.classList.remove('armed'); b.textContent = '처음부터 다시'; closePops(); h.onReset(); return; }
    armed = Date.now(); b.classList.add('armed'); b.textContent = '한 번 더 누르면 초기화됩니다';
    setTimeout(() => { if (armed && Date.now() - armed >= 3900) { armed = 0; b.classList.remove('armed'); b.textContent = '처음부터 다시'; } }, 4000);
  });
  $('#mn-intro').addEventListener('click', () => { closePops(); h.onIntro(); });
  $('#ct-close').addEventListener('click', h.onCertClose);
  $('#ct-again').addEventListener('click', h.onReset);
}
export function closePops() { for (const p of ['#menu', '#help']) $(p).hidden = true; for (const b of ['#btn-menu', '#btn-help']) $(b).setAttribute('aria-expanded', 'false'); }
export const popsOpen = () => !$('#menu').hidden || !$('#help').hidden;

export function setTool(id) { for (const b of $$('#tools .tool')) b.setAttribute('aria-pressed', String(b.dataset.tool === id)); }
export function flashTool(id) { const b = $(`#tools .tool[data-tool="${id}"]`); if (!b) return; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
export function setFlags(f) {
  const set = (id, v) => { const b = $(id); if (b && v !== undefined) b.setAttribute('aria-pressed', String(!!v)); };
  set('#act-slow', f.slow); set('#act-sound', f.sound); set('#act-demo', f.demo); set('#act-loupe', f.loupe); set('#act-view', f.view);
  if (f.mode) $('#act-mode-lbl').textContent = f.mode === 'guide' ? '가이드' : '자유 작업';
  if (f.flipPulse !== undefined) $('#act-flip').classList.toggle('pulse', !!f.flipPulse);
  if (f.busy !== undefined) $('#hud-bottom').classList.toggle('busy', !!f.busy);
}

export function setStep({ num, total, phase, title, tool, hint, warn, next, nextLabel }) {
  $('#st-num').textContent = num > total ? `Terminé · ${total} / ${total}` : `Étape ${num} / ${total}`;
  $('#st-phase').textContent = phase;
  $('#st-tool').textContent = tool || '';
  $('#st-title').textContent = title;
  $('#st-bar').style.width = `${Math.max(0, Math.min(1, (num - 1) / total)) * 100}%`;
  const h = $('#st-hint'); h.textContent = hint || ''; h.classList.toggle('warn', !!warn);
  const b = $('#btn-next'); b.hidden = !next; b.disabled = next === 'disabled';
  b.firstChild.textContent = nextLabel || '다음 공정';
}
export function setStatus({ time, running, power }) {
  $('#ss-time').textContent = time;
  const r = $('#ss-run'); r.textContent = running ? '작동 중' : '정지'; r.classList.toggle('run', running);
  $('#ss-res').style.width = `${Math.round(power * 100)}%`;
  $('#ss-res-h').textContent = `${Math.round(power * 72)}h`;
}

// ---------- part card ----------
let cardKey = '';
export function card(info) {
  const c = $('#card');
  if (!info) { c.hidden = true; cardKey = ''; return; }
  c.hidden = false;
  const key = info.key || info.ko;
  if (key !== cardKey) { c.classList.add('fade'); requestAnimationFrame(() => c.classList.remove('fade')); }
  cardKey = key;
  $('#cd-fr').textContent = info.fr || '';
  $('#cd-ko').textContent = info.ko || '';
  $('#cd-desc').textContent = info.desc || '';
  $('#cd-spec').innerHTML = (info.spec || []).map((s) => `<li>${esc(s)}</li>`).join('');
  $('#cd-voice').textContent = info.voice || '';
  const a = $('#cd-act'); a.className = 'cd-act' + (info.no ? ' no' : ''); a.innerHTML = info.act || '';
}

// ---------- toasts & narration ----------
export function toast(msg, kind = '') {
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  const t = document.createElement('div'); t.className = `toast ${kind}`; t.textContent = msg; box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3200);
}
let voiceTimer = 0;
export function voice(text, ms) {
  const v = $('#voice'), p = v.querySelector('p');
  clearTimeout(voiceTimer);
  if (!text) { v.classList.remove('on'); return; }
  p.textContent = text; v.classList.add('on');
  voiceTimer = setTimeout(() => v.classList.remove('on'), ms || Math.max(3800, text.length * 85));
}

// ---------- tooltip & marker ----------
export function tip(x, y, html) {
  const t = $('#tip');
  if (html == null) { t.classList.remove('on'); return; }
  if (t._h !== html) { t.innerHTML = html; t._h = html; }
  t.classList.add('on');
  const w = t.offsetWidth, hgt = t.offsetHeight;
  const px = Math.min(window.innerWidth - w - 8, x + 16), py = Math.min(window.innerHeight - hgt - 8, y + 18);
  t.style.transform = `translate(${px}px, ${py}px)`;
}
export function marker(x, y, label) {
  const m = $('#marker');
  if (x == null) { m.classList.remove('on'); return; }
  m.classList.add('on');
  m.style.transform = `translate(${x}px, ${y}px)`;
  m.querySelector('.mk-lbl').textContent = label || '';
}
export function loupe(on) { $('#loupe-ring').classList.toggle('on', on); }

// ---------- certificate ----------
export function cert(d) {
  const c = $('#cert');
  if (!d) { c.hidden = true; return; }
  $('#ct-watch').textContent = d.watch; $('#ct-steps').textContent = d.steps; $('#ct-time').textContent = d.time; $('#ct-date').textContent = d.date;
  c.hidden = false; setTimeout(() => $('#ct-close').focus(), 60);
}
export const certOpen = () => !$('#cert').hidden;
export { esc };
