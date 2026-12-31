{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, app = $('#app');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(r => setTimeout(r, ms));
const rest = ms => document.hidden || calm.matches ? Promise.resolve() : wait(ms); // 화면이 꺼져 있으면 움직임을 기다리지 않는다
const pad = n => String(n).padStart(2, '0');
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;

/* ---------- 기억해 두기 ---------- */
const KEY = 'reading-turntable';
const S = Object.assign({ night: 'off', loop: 'next', h24: 'off', face: 0, page: 0, rec: 'satie', tr: 0, pos: 0, played: false },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

let toastT;
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); };

/* ---------- 시계 ---------- */
// 눈금은 턴테이블 몸통과 같은 둥근 사각형을 따라 놓는다
const edge = (a, R) => { const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); return R / Math.pow(c ** 5 + s ** 5, 1 / 5); };
{
  let t = '', n = '';
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, h = i % 5 === 0, o = edge(a, 194), q = o - (h ? 21 : 13) * o / 194;
    const p = r => `${(200 + r * Math.sin(a)).toFixed(1)} ${(200 - r * Math.cos(a)).toFixed(1)}`;
    t += `<path class="tick${h ? ' h' : ''}" d="M${p(o)}L${p(q)}"/>`;
    if (h) { const r = edge(a, 146) * (i % 15 ? .985 : 1); n += `<text x="${(200 + r * Math.sin(a)).toFixed(1)}" y="${(200 - r * Math.cos(a) + 1).toFixed(1)}">${i / 5 || 12}</text>`; }
  }
  const hand = (id, len, w) => `<svg class="hand" id="${id}" viewBox="0 0 400 400" aria-hidden="true"><path d="M200 200V${200 - len}" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><path d="M200 178V${200 - len}" stroke="var(--ink)" stroke-width="${w}" stroke-linecap="round"/></svg>`;
  $('#ana').innerHTML = `<svg viewBox="0 0 400 400" role="img" aria-label="아날로그 시계">${t}<g class="nums">${n}</g></svg>${hand('hh', 92, 14)}${hand('mh', 150, 14)}<svg class="hand" id="sh" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="8" fill="var(--ink)"/><path d="M200 232V34" stroke="var(--ac)" stroke-width="3.200" stroke-linecap="round"/><circle cx="200" cy="200" r="6.500" fill="var(--ac)"/><circle cx="200" cy="200" r="2.600" fill="#000"/></svg>`;
}
// 바늘마다 따로 떨어진 층이라 시계판을 다시 그리지 않고 바늘만 돈다. 바늘은 하루를 한 바퀴로 삼는 애니메이션이라 끊기지 않고 흐른다
const turn = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }];
const hands = [['#hh', 432e5], ['#mh', 36e5], ['#sh', 6e4]].map(([q, d]) => [$(q).animate(turn, { duration: d, iterations: Infinity, easing: 'linear' }), d]);
const dayMs = d => (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) * 1000 + d.getMilliseconds();
const sync = () => { const ms = dayMs(new Date()); for (const [a, d] of hands) { const gap = Math.abs((a.currentTime ?? -1e9) % d - ms % d); if (Math.min(gap, d - gap) > 60) a.currentTime = ms % d; } }; // 어긋났을 때만 맞춘다

let lastMin = '';
function clock(force) {
  const d = new Date(), key = `${d.toDateString()} ${d.getHours()}:${d.getMinutes()}`;
  if (key === lastMin && !force) return;
  lastMin = key; sync();
  const h = S.h24 === 'on' ? pad(d.getHours()) : String(d.getHours() % 12 || 12), m = pad(d.getMinutes());
  const [a, b] = $$('[data-stk] span'); a.textContent = h; b.textContent = m;
  // 큰 시계는 다섯 칸(시 시 : 분 분), 한 자리 시각이면 첫 칸을 비운다
  $('[data-dig]').innerHTML = [...h.padStart(2, ' ')].map(c => `<i>${c === ' ' ? '' : c}</i>`).join('') + '<i>:</i>' + [...m].map(c => `<i>${c}</i>`).join('');
  $('[data-dig]').setAttribute('aria-label', `${h}시 ${m}분`);
  $('[data-date]').textContent = d.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
  const y = d.getFullYear(), mo = d.getMonth(), first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
  $('#cal').innerHTML = `<h2>${mo + 1}월</h2>` + [...'일월화수목금토'].map(x => `<small>${x}</small>`).join('') + '<span></span>'.repeat(first) +
    Array.from({ length: n }, (_, i) => `<span class="${i + 1 === d.getDate() ? 'on' : [0, 6].includes((first + i) % 7) ? 'we' : ''}">${i + 1}</span>`).join('');
  nightCheck();
  // 오래 켜 두어도 화면에 자국이 남지 않게 1분마다 아주 조금 옮긴다
  $('#pages').style.translate = `${(d.getMinutes() * 7) % 7 - 3 + (d.getMinutes() % 3)}px ${(d.getMinutes() * 3) % 5 - 2}px`;
}

function nightCheck() {
  const h = new Date().getHours(), on = S.night === 'on' || (S.night === 'auto' && (h >= 22 || h < 6));
  root.classList.toggle('night', on); $('#nb').setAttribute('aria-pressed', on);
}

/* ---------- 턴테이블 그림 ---------- */
// 판 가운데 (176,204), 톤암 축 (348,80), 톤암 길이 218. 바늘이 닿는 반지름으로 각도를 구한다
const C = [176, 204], P = [348, 80], L = 218, R0 = 134, R1 = 61;
const D = Math.hypot(P[0] - C[0], P[1] - C[1]), base = Math.atan2(C[1] - P[1], C[0] - P[0]) * 180 / Math.PI - 90;
const angOf = r => base - Math.acos((L * L + D * D - r * r) / (2 * L * D)) * 180 / Math.PI;
const radOf = a => Math.sqrt(L * L + D * D - 2 * L * D * Math.cos((base - a) * Math.PI / 180));

for (const tt of $$('[data-tt]')) {
  const c = `cx="${C[0]}" cy="${C[1]}"`;
  const dots = Array.from({ length: 72 }, (_, i) => { const a = i * Math.PI / 36; return `<circle cx="${(C[0] + 146 * Math.cos(a)).toFixed(1)}" cy="${(C[1] + 146 * Math.sin(a)).toFixed(1)}" r="1.700"/>`; }).join('');
  const armPath = 'M348 80V252l-9 24', shell = 'M343.500 252.500l9.800 3.700-10.800 30.600a4 4 0 0 1-5.100 2.400l-3.200-1.200a4 4 0 0 1-2.300-5.200z';
  tt.innerHTML = `
  <svg viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="m1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="var(--metal1)"/><stop offset=".5" stop-color="var(--metal2)"/><stop offset="1" stop-color="var(--metal3)"/></linearGradient><linearGradient id="m2" x1="0" x2="1" y2="0"><stop stop-color="var(--metal1)"/><stop offset=".45" stop-color="var(--metal2)"/><stop offset="1" stop-color="var(--metal3)"/></linearGradient></defs>
    <circle cx="183" cy="214" r="153" fill="#0003"/><circle ${c} r="152" fill="url(#m1)"/><circle ${c} r="148.500" fill="#2a2b30"/></svg>
  <svg class="spin" viewBox="0 0 400 400" aria-hidden="true"><g fill="var(--metal2)">${dots}</g></svg>
  <div class="disc">
    <svg viewBox="0 0 400 400" aria-hidden="true"><circle ${c} r="140" fill="#0d0d0f"/><g data-bands></g></svg>
    <div class="sheen"></div>
    <div class="spin"><div class="lab"><img alt="" draggable="false"></div>
      <svg viewBox="0 0 400 400" style="position:absolute;inset:0" aria-hidden="true"><circle ${c} r="52" fill="none" stroke="#0005" stroke-width="1.500"/><circle ${c} r="4.500" fill="url(#m1)" stroke="#0006"/></svg></div>
  </div>
  <svg viewBox="0 0 400 400">
    <circle ${c} r="140" fill="#0000" class="hit" data-do="toggle"/>
    <circle cx="352" cy="87" r="36" fill="#0003"/><circle cx="348" cy="80" r="36" fill="url(#m1)"/><circle cx="348" cy="80" r="30" fill="#2a2b30"/>
    <g class="armsh"><g class="arm"><path d="${armPath}" fill="none" stroke="#0004" stroke-width="7" stroke-linejoin="round"/><path d="${shell}" fill="#0004"/></g></g>
    <g class="arm">
      <rect x="336" y="34" width="24" height="30" rx="5" fill="url(#m2)"/><path d="M336 45h24M336 50h24" stroke="#0003"/>
      <path d="M348 60V252l-9 24" fill="none" stroke="var(--metal3)" stroke-width="7.500" stroke-linejoin="round"/><path d="M347.200 60V252l-9 24" fill="none" stroke="var(--metal1)" stroke-width="4" stroke-linejoin="round"/>
      <path d="${shell}" fill="#1b1b1e"/><path d="M341 262l5 1.900" stroke="var(--ac)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="348" cy="80" r="15" fill="url(#m1)"/><circle cx="348" cy="80" r="6" fill="#1b1b1e"/>
      <path class="grab" d="M348 130V270" data-grab role="slider" tabindex="0" aria-label="톤암: 판에서 바늘이 놓인 자리" aria-valuemin="0" aria-valuemax="100"/>
    </g>
    <g class="hit" data-do="toggle" role="button" tabindex="0" aria-label="턴테이블 시작 또는 멈춤">
      <rect x="318" y="326" width="68" height="60" fill="#0000"/><rect x="326" y="334" width="50" height="42" rx="11" fill="#0003"/><rect x="323" y="330" width="50" height="42" rx="11" fill="url(#m1)"/>
      <svg x="336" y="339" width="24" height="24" viewBox="0 0 24 24" fill="#1b1b1e"><use data-pp href="#play"/></svg></g>
    <circle class="led" cx="26" cy="374" r="4.500"/>
  </svg>`;
}
const arms = $$('.arm'), spins = $$('.spin').map(e => { const a = e.animate(turn, { duration: 1800, iterations: Infinity }); a.pause(); return a; });

// 모터: 서서히 돌기 시작하고 서서히 멈춘다 (33과 3분의 1회전)
let speed = 0, motorId = 0;
function motor(to) {
  const id = ++motorId, from = speed, t0 = performance.now(), T = to ? 1100 : 1700;
  if (calm.matches) return;
  if (to) spins.forEach(a => a.play());
  (function step(t) {
    if (id !== motorId) return;
    const k = Math.min(1, Math.max(0, (t - t0) / T)); speed = from + (to - from) * (1 - (1 - k) ** 2);
    spins.forEach(a => a.playbackRate = Math.max(speed, .001));
    if (k < 1) requestAnimationFrame(step); else if (!to) spins.forEach(a => a.pause());
  })(t0);
}
let armA = 0;
const setArm = (a, mode) => { armA = a; for (const e of arms) { e.classList.toggle('live', mode === 'live'); e.classList.toggle('drag', mode === 'drag'); e.style.transform = `rotate(${a.toFixed(2)}deg)`; } };
const lift = on => app.classList.toggle('up', on);

/* ---------- 레코드 ---------- */
let mine = [];
const all = () => [...RECORDS, ...mine];
let rec = RECORDS[0], tr = 0, live = false, busy = 0, stopAt = 0;
const audio = new Audio(); audio.preload = 'auto';
const len = t => t.s || 200, total = () => rec.tracks.reduce((s, t) => s + len(t), 0);
const before = i => rec.tracks.slice(0, i).reduce((s, t) => s + len(t), 0);
const angAt = (i, pos) => angOf(R0 - (R0 - R1) * Math.min(1, (before(i) + Math.min(pos, len(rec.tracks[i]))) / total()));

function dress() {
  ['--r1', '--r2', '--ra'].forEach((k, i) => root.style.setProperty(k, rec.c[i]));
  $$('.lab img').forEach(i => i.src = rec.art);
  let g = ''; for (let r = 131; r > 58; r -= 4.6) g += `<circle cx="176" cy="204" r="${r.toFixed(1)}" stroke="#fff" stroke-opacity=".05"/>`;
  // 곡과 곡 사이의 빈 홈
  if (rec.tracks.length <= 16) for (let i = 1; i < rec.tracks.length; i++) { const r = R0 - (R0 - R1) * before(i) / total(); g += `<circle cx="176" cy="204" r="${r.toFixed(1)}" stroke="#000" stroke-width="3.400"/><circle cx="176" cy="204" r="${r.toFixed(1)}" stroke="#fff" stroke-opacity=".2" stroke-width=".8"/>`; }
  $$('[data-bands]').forEach(e => { e.setAttribute('fill', 'none'); e.innerHTML = g; });
}
function words() {
  const t = rec.tracks[tr], by = t.by || rec.by;
  $$('[data-title]').forEach(e => e.textContent = t.t);
  $('[data-sub]').textContent = S.played || live ? by : '톤암을 판 위에 놓아 보세요';
  $('[data-artist]').textContent = by === rec.title ? by : `${by} · ${rec.title}`;
  $('[data-line]').textContent = live ? `${t.t} · ${by}` : $('[data-date]').textContent;
  $$('[data-pp]').forEach(e => e.setAttribute('href', live ? '#stop' : '#play'));
  app.classList.toggle('playing', live);
  const list = $('#list'); list.textContent = '';
  rec.tracks.forEach((x, i) => {
    const b = document.createElement('button'), n = document.createElement('span'), d = document.createElement('time');
    n.textContent = x.t; d.textContent = x.s ? mmss(x.s) : ''; b.append(n, d); b.className = i === tr ? 'on' : ''; b.onclick = () => play(i, 0); list.append(b);
    if (i === tr) list.scrollTop = b.offsetTop - list.offsetTop - 60;
  });
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: t.t, artist: by, album: rec.title, artwork: [{ src: new URL('icon.png', location.href).href, sizes: '512x512', type: 'image/png' }] });
    navigator.mediaSession.playbackState = live ? 'playing' : 'paused';
  }
}

/* ---------- 소리 ---------- */
// 파일을 통째로 받아 두고 튼다. 자리 옮기기가 어느 브라우저에서나 되고, 다음 곡이 끊기지 않는다
const urls = new Map();
function url(t) {
  if (!urls.has(t.id)) {
    const p = t.blob ? Promise.resolve(URL.createObjectURL(t.blob)) :
      fetch(t.f).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).then(b => URL.createObjectURL(b));
    p.catch(() => urls.delete(t.id)); urls.set(t.id, p);
  }
  return urls.get(t.id);
}
const HUSH = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAAAA';
let blessed = false, ctx, changing = false, goOn = false, puts = 0; // changing: 판을 바꾸는 중, goOn: 다 바꾸면 틀기
function needle() { // 바늘이 홈에 닿는 소리
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    const n = ctx.sampleRate * .9 | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; d[i] = Math.sin(t * 380) * Math.exp(-t * 46) * .3 + (Math.random() * 2 - 1) * .007 * Math.exp(-t * 2.5); }
    for (let k = 0; k < 9; k++) { const at = (.03 + Math.random() * .8) * ctx.sampleRate | 0, v = .05 + Math.random() * .1; for (let j = 0; j < 40 && at + j < n; j++) d[at + j] += (Math.random() * 2 - 1) * v * Math.exp(-j / 9); }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 3200; g.gain.value = .5; s.buffer = b; s.connect(f).connect(g).connect(ctx.destination); s.start();
  } catch {}
}
function seek(p) { return new Promise(r => { const go = () => { try { audio.currentTime = p; } catch {} r(); }; if (audio.readyState > 0) go(); else { audio.addEventListener('loadedmetadata', go, { once: true }); setTimeout(r, 6000); } }); }

async function play(i = tr, pos = 0, dropped) {
  if (changing) return;
  const id = ++busy, was = live, t = rec.tracks[i];
  tr = i; live = true; S.played = true; S.tr = i; S.pos = pos; save();
  if (!blessed) { audio.src = HUSH; audio.play().catch(() => {}); blessed = true; } else audio.pause();
  motor(1); words(); awake(true);
  const ready = url(t); ready.catch(() => {});
  if (!dropped) { lift(true); await rest(was ? 250 : 350); if (id !== busy) return; setArm(angAt(i, pos)); await rest(950); }
  if (id !== busy) return;
  lift(false); await rest(260); if (id !== busy) return;
  needle();
  let u; try { u = await ready; } catch { if (id === busy) { halt(); toast('이 곡을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); } return; }
  if (id !== busy) return;
  await start(u, pos, id);
}
async function start(u, pos, id) {
  audio.src = u; audio.volume = 1; if (pos > .5) await seek(pos);
  if (id !== busy) return;
  try { await audio.play(); } catch (e) {
    if (id !== busy) return;
    halt(); toast(e.name === 'NotAllowedError' ? '시작 버튼을 한 번 더 눌러 주세요.' : '이 파일은 이 브라우저에서 재생할 수 없어요.'); return;
  }
  const a = all(), nx = rec.tracks[tr + 1] || (S.loop === 'next' ? a[(a.indexOf(rec) + 1) % a.length] : rec).tracks[0]; url(nx).catch(() => {});
}
async function halt() {
  if (changing) { goOn = false; return; }
  const id = ++busy; if (live && audio.currentTime && !audio.src.startsWith('data:')) S.pos = audio.currentTime;
  live = false; audio.pause(); save(); words(); awake(false); lift(true); await wait(300); if (id !== busy) return;
  motor(0); setArm(0); await wait(950); if (id === busy) lift(false);
}
const toggle = () => changing ? void (goOn = !goOn) : live ? halt() : play(tr, S.pos > len(rec.tracks[tr]) - 3 ? 0 : S.pos);
function skip(d) {
  if (d < 0 && live && audio.currentTime > 4) return play(tr, 0);
  const n = rec.tracks.length, i = tr + d, a = all();
  if (i < 0 || i >= n) return put(a[(a.indexOf(rec) + d + a.length) % a.length], changing ? goOn : live);
  if (live) play(i, 0); else { tr = i; S.tr = i; S.pos = 0; save(); words(); }
}
audio.addEventListener('ended', async () => {
  if (!live || audio.src.startsWith('data:')) return;
  if (tr + 1 < rec.tracks.length) { // 같은 면의 다음 곡: 바늘은 그대로 흐른다
    const id = ++busy; tr++; S.tr = tr; S.pos = 0; save(); words();
    try { const u = await url(rec.tracks[tr]); if (id === busy) await start(u, 0, id); } catch { if (id === busy) halt(); }
  } else if (S.loop === 'on') play(0, 0);
  else if (S.loop === 'next') { const a = all(); put(a[(a.indexOf(rec) + 1) % a.length], true); }
  else { await halt(); tr = 0; S.tr = 0; S.pos = 0; save(); words(); }
});
let keep = 0;
audio.addEventListener('timeupdate', () => {
  if (!live || audio.paused || audio.src.startsWith('data:') || dragging) return;
  const t = rec.tracks[tr]; if (isFinite(audio.duration) && Math.abs(audio.duration - len(t)) > 1) { t.s = audio.duration; dress(); }
  setArm(angAt(tr, audio.currentTime), 'live');
  const pc = Math.round((before(tr) + audio.currentTime) / total() * 100); $$('[data-grab]').forEach(g => { g.setAttribute('aria-valuenow', pc); g.setAttribute('aria-valuetext', `${t.t} ${mmss(audio.currentTime)}`); });
  S.pos = audio.currentTime; if (Date.now() - keep > 5000) { keep = Date.now(); save(); }
});
audio.addEventListener('pause', () => { // 전화나 이어폰처럼 밖에서 멈춘 경우
  const id = busy; setTimeout(() => { if (live && id === busy && audio.paused && !audio.ended && !audio.src.startsWith('data:')) halt(); }, 400);
});
if ('mediaSession' in navigator) for (const [k, f] of [['play', () => live || toggle()], ['pause', () => live && halt()], ['nexttrack', () => skip(1)], ['previoustrack', () => skip(-1)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch {}

// 톤암 끌기: 놓은 홈에서 그 곡 그 자리가 나온다
let dragging = false;
const spot = a => { let s = (R0 - Math.min(R0, Math.max(R1, radOf(a)))) / (R0 - R1) * total(), i = 0; while (i < rec.tracks.length - 1 && s >= len(rec.tracks[i])) s -= len(rec.tracks[i++]); return [i, Math.min(s, len(rec.tracks[i]) - 2)]; };
const A0 = angOf(R0), A1 = angOf(R1);
for (const g of $$('[data-grab]')) {
  const s = g.ownerSVGElement; let off = 0;
  const at = e => { const b = s.getBoundingClientRect(), k = 400 / b.width; return Math.atan2((e.clientY - b.top) * k - P[1], (e.clientX - b.left) * k - P[0]) * 180 / Math.PI - 90; };
  g.addEventListener('pointerdown', e => { e.preventDefault(); if (changing) return; g.setPointerCapture(e.pointerId); dragging = true; busy++; off = armA - at(e); audio.pause(); lift(true); setArm(armA, 'drag'); wakeUi(); });
  g.addEventListener('pointermove', e => {
    if (!dragging) return; const a = Math.max(0, Math.min(A1, at(e) + off)); setArm(a, 'drag');
    if (a > A0 - 3) { const [i, p] = spot(a); $$('[data-title]').forEach(x => x.textContent = rec.tracks[i].t); $('[data-sub]').textContent = mmss(p); }
  });
  const end = () => { if (!dragging) return; dragging = false; if (armA > A0 - 3) { setArm(Math.max(armA, A0), 'live'); const [i, p] = spot(armA); play(i, p, true); } else { const p = S.pos; live = false; halt(); S.pos = p; save(); } };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  g.addEventListener('keydown', e => {
    const d = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation();
    let s = Math.max(0, Math.min(total() - 3, before(tr) + S.pos + d)), i = 0; while (i < rec.tracks.length - 1 && s >= len(rec.tracks[i])) s -= len(rec.tracks[i++]);
    if (live && i === tr && !audio.paused) { audio.currentTime = s; } else play(i, s);
  });
}

async function put(r, go) { // 판 갈아 끼우기
  const id = ++puts, same = r === rec, discs = $$('.disc'); busy++; changing = true; goOn = go; live = false; audio.pause(); lift(true);
  if (!same) { setArm(0); discs.forEach(d => d.classList.add('out')); await rest(560); if (id !== puts) return; }
  rec = r; tr = 0; S.rec = r.id; S.tr = 0; S.pos = 0; save(); dress(); words();
  if (!same) { discs.forEach(d => { d.classList.remove('out'); d.classList.add('pre'); d.offsetWidth; d.classList.remove('pre'); }); await rest(520); if (id !== puts) return; }
  changing = false; if (goOn) play(0, 0); else { lift(false); motor(0); }
}

/* ---------- 내 음악 ---------- */
const DB = () => new Promise((ok, no) => { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const db = await DB(); return new Promise((ok, no) => { const t = db.transaction('songs', mode), q = f(t.objectStore('songs')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); };

async function tags(file) { // MP3 안의 제목, 가수, 앨범, 표지 (ID3v2)
  const out = {}, head = new DataView(await file.slice(0, 10).arrayBuffer());
  if (head.byteLength < 10 || head.getUint32(0) >>> 8 !== 0x494433) return out;
  const v = head.getUint8(3), syn = (d, o) => (d.getUint8(o) & 127) << 21 | (d.getUint8(o + 1) & 127) << 14 | (d.getUint8(o + 2) & 127) << 7 | d.getUint8(o + 3) & 127;
  if (v < 3) return out;
  const u8 = new Uint8Array(await file.slice(10, 10 + syn(head, 6)).arrayBuffer()), d = new DataView(u8.buffer);
  const text = (b, e) => { try { // 옛 한국 MP3 는 EUC-KR 이 흔하다
    if (e === 1) return new TextDecoder(b[0] === 254 ? 'utf-16be' : 'utf-16le').decode(b); if (e === 2) return new TextDecoder('utf-16be').decode(b); if (e === 3) return new TextDecoder().decode(b);
    return new TextDecoder(b.some(x => x > 127) ? 'euc-kr' : 'latin1').decode(b); } catch { return ''; } };
  for (let o = 0; o + 10 < u8.length;) {
    const id = String.fromCharCode(...u8.subarray(o, o + 4)); if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const n = v === 4 ? syn(d, o + 4) : d.getUint32(o + 4), b = u8.subarray(o + 10, o + 10 + n); o += 10 + n; if (!n) continue;
    const k = { TIT2: 'title', TPE1: 'artist', TALB: 'album' }[id];
    if (k) out[k] = text(b.subarray(1), b[0]).replace(/\0[^]*$|\ufeff/g, '').trim();
    if (id === 'APIC' && !out.cover) { let p = b.indexOf(0, 1); const type = String.fromCharCode(...b.subarray(1, p)); p += 2; if (b[0] === 1 || b[0] === 2) { while (p < b.length && (b[p] || b[p + 1])) p += 2; p += 2; } else p = b.indexOf(0, p) + 1; if (/jpe?g|png/i.test(type)) out.cover = new Blob([b.slice(p)], { type: /png/i.test(type) ? 'image/png' : 'image/jpeg' }); }
  }
  return out;
}
const lasts = blob => new Promise(r => { const a = new Audio(), u = URL.createObjectURL(blob), end = s => { URL.revokeObjectURL(u); r(s); }; a.preload = 'metadata'; a.onloadedmetadata = () => end(isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(-1); setTimeout(() => end(0), 5000); a.src = u; });
const hue = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
const shades = (h, s) => [`hsl(${h} ${s}% 70%)`, `hsl(${h} ${s}% 45%)`, `hsl(${h} ${Math.min(100, s + 15)}% 68%)`];
async function coverColor(u) { // 표지에서 가장 또렷한 색
  const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 24, 24);
  const p = g.getImageData(0, 0, 24, 24).data, bin = Array.from({ length: 24 }, () => [0, 0]);
  for (let i = 0; i < p.length; i += 4) { const [r, gg, b] = [p[i], p[i + 1], p[i + 2]].map(x => x / 255), M = Math.max(r, gg, b), m = Math.min(r, gg, b), k = M - m; if (k < .12) continue; const h = (M === r ? (gg - b) / k + 6 : M === gg ? (b - r) / k + 2 : (r - gg) / k + 4) % 6 * 60, x = bin[h / 15 | 0]; x[0] += k; x[1] += k * k; }
  const best = bin.reduce((a, x, i) => x[0] > bin[a][0] ? i : a, 0); return bin[best][0] < 12 ? ['#c9c9cf', '#77777f', '#d8d8de'] : shades(best * 15 + 7, 70);
}
let loose = []; // 브라우저가 저장을 막으면 이 창에서만 들고 있는다
async function shelve() { // 저장된 곡을 앨범별 레코드로 묶기
  let songs = []; try { songs = await tx('readonly', s => s.getAll()); } catch {}
  songs.push(...loose);
  const g = new Map(); songs.sort((a, b) => a.n - b.n).forEach(s => { const k = s.album || '내 레코드'; g.has(k) || g.set(k, []); g.get(k).push(s); });
  mine = await Promise.all([...g].map(async ([k, ss]) => {
    const h = hue(k), cov = ss.find(s => s.cover)?.cover; let art, c = shades(h, 62);
    if (cov) { art = URL.createObjectURL(cov); try { c = await coverColor(art); } catch { art = ''; } }
    art ||= svg(`hsl(${h} 62% 58%)`, `<circle cx="60" cy="240" r="190" fill="hsl(${h} 60% 44%)"/><circle cx="60" cy="240" r="120" fill="hsl(${h} 62% 32%)"/><circle cx="60" cy="240" r="52" fill="hsl(${h} 80% 82%)"/>`);
    const by = [...new Set(ss.map(s => s.artist).filter(Boolean))];
    return { id: 'my:' + k, title: k, by: by.length > 1 ? '여러 음악가' : by[0] || '내 음악', art, c, my: ss.map(s => s.id), tracks: ss.map(s => ({ id: s.id, t: s.title, by: s.artist, s: s.s, blob: s.blob })) };
  }));
}
async function add(files) {
  const good = [...files].filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(f.name)); if (!good.length) return toast('음악 파일을 골라 주세요.');
  toast(`${good.length}곡을 레코드로 만드는 중…`); let last, bad = 0, lost = false, n = Date.now();
  for (const f of good) {
    const s = await lasts(f); if (s < 0) { bad++; continue; }
    const t = await tags(f).catch(() => ({})), song = { id: `s${n}`, n: n++, title: t.title || f.name.replace(/\.[^.]+$/, ''), artist: t.artist || '', album: t.album || '', cover: t.cover, s, blob: new Blob([await f.arrayBuffer()], { type: f.type }) };
    try { await tx('readwrite', o => o.put(song)); } catch { lost = true; loose.push(song); }
    last = 'my:' + (song.album || '내 레코드');
  }
  await shelve(); shelf();
  const r = mine.find(x => x.id === last);
  if (r) { $('#crate').close(); put(r, true); toast(bad ? `${bad}개는 이 브라우저가 읽지 못해 뺐어요.` : lost ? '이 브라우저는 저장을 막아서, 창을 닫으면 이 레코드가 사라져요.' : `‘${r.title}’ 레코드에 담았어요.`); }
  else toast('이 브라우저가 읽을 수 없는 파일이에요.');
}
function shelf() {
  const box = $('#shelf'); box.textContent = '';
  for (const r of all()) {
    const d = document.createElement('div'); d.className = 'lp' + (r === rec ? ' on' : ''); d.style.setProperty('--k', r.c[0]);
    const b = document.createElement('button'), im = document.createElement('img'), cov = document.createElement('span'), t = document.createElement('b'), s = document.createElement('small');
    cov.className = 'cov'; im.src = r.art; im.alt = ''; cov.append(im); t.textContent = r.title; s.textContent = `${r.by} · ${r.tracks.length}곡`; b.append(cov, t, s);
    b.onclick = () => { $('#crate').close(); r === rec && live || put(r, true); }; d.append(b);
    if (r.my) {
      const x = document.createElement('button'); x.className = 'del'; x.setAttribute('aria-label', `${r.title} 빼기`); x.innerHTML = '<svg class="i"><use href="#close"/></svg>';
      x.onclick = async () => { if (!x.dataset.sure) { x.dataset.sure = 1; toast('한 번 더 누르면 이 레코드를 뺍니다.'); setTimeout(() => delete x.dataset.sure, 3600); return; }
        if (r === rec) put(RECORDS[0]); loose = loose.filter(s => !r.my.includes(s.id)); for (const id of r.my) await tx('readwrite', o => o.delete(id)).catch(() => {}); await shelve(); shelf(); };
      d.append(x);
    }
    box.append(d);
  }
}
$('#pick').onchange = e => { add(e.target.files); e.target.value = ''; };
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer?.files.length) add(e.dataTransfer.files); });

/* ---------- 화면 켜짐 유지, 전체 화면 ---------- */
let lock = null, lockNo = !('wakeLock' in navigator);
async function awake() { // 책을 읽는 동안은 음악이 없어도 화면을 켜 둔다
  if (lock || lockNo || document.hidden) return wakeText();
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; wakeText(); }); } catch (e) { if (e.name === 'NotAllowedError' && !document.hidden) lockNo = navigator.userActivation?.hasBeenActive ?? true; }
  wakeText();
}
const wakeText = () => $('#wake').textContent = lock ? '켜져 있어요. 이 화면을 보는 동안 기기가 잠들지 않습니다.' : lockNo ? '여기서는 화면이 꺼지는 것을 막을 수 없어요. 기기 설정에서 자동 잠금을 ‘안 함’으로 바꿔 주세요.' : '화면을 한 번 누르면 켜집니다.';
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); clock(); awake(); } });
if (!document.fullscreenEnabled && !document.webkitFullscreenEnabled) $('#fb').hidden = true;
const full = () => { const d = document; (d.fullscreenElement || d.webkitFullscreenElement) ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : Promise.resolve((root.requestFullscreen || root.webkitRequestFullscreen).call(root)).catch(() => toast('여기서는 전체 화면을 쓸 수 없어요.')); };

/* ---------- 설정 ---------- */
const SEG = { night: [['off', '끄기'], ['auto', '자동'], ['on', '켜기']], sleep: [['0', '없음'], ['15', '15분'], ['30', '30분'], ['60', '1시간']], loop: [['next', '다음 레코드'], ['on', '다시 듣기'], ['off', '멈추기']], h24: [['off', '12시간'], ['on', '24시간']] };
for (const [k, o] of Object.entries(SEG)) {
  $(`[data-seg=${k}]`).innerHTML = o.map(([v, n]) => `<label><input type="radio" name="${k}" id="${k}-${v}" value="${v}"${(S[k] ?? '0') === v ? ' checked' : ''}><span>${n}</span></label>`).join('');
  $(`[data-seg=${k}]`).onchange = e => { const v = e.target.value; if (k === 'sleep') { stopAt = +v ? Date.now() + v * 6e4 : 0; sleepText(); } else { S[k] = v; save(); nightCheck(); clock(true); words(); } };
}
const sleepText = () => $('#slt').textContent = stopAt ? `${Math.max(1, Math.ceil((stopAt - Date.now()) / 6e4))}분 뒤에 바늘을 올립니다.` : '';
for (const [k, ts] of Map.groupBy ? Map.groupBy(RECORDS.flatMap(r => r.tracks), t => t.src) : new Map(RECORDS.flatMap(r => r.tracks).map(t => [t.src, [t]]))) { const p = document.createElement('p'); p.textContent = `${ts.map(t => t.t).join(', ')}: ${k}`; $('#cr').append(p); }
async function fade() { stopAt = 0; $('#sleep-0').checked = true; sleepText(); if (!live) return; const id = busy; for (let i = 20; i-- && id === busy;) { audio.volume = i / 20; await wait(300); } if (id === busy) halt(); }

/* ---------- 누르기, 넘기기 ---------- */
const DO = { toggle, prev: () => skip(-1), next: () => skip(1), full, crate: () => { shelf(); $('#crate').showModal(); $('.lp.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, set: () => { sleepText(); wakeText(); $('#set').showModal(); }, shut: e => e.closest('dialog').close(),
  night: () => { S.night = root.classList.contains('night') ? 'off' : 'on'; $(`#night-${S.night}`).checked = true; save(); nightCheck(); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b); else if (e.target.id === 'set') e.target.close(); });
document.addEventListener('keydown', e => {
  root.classList.add('kb'); wakeUi(); if ($('dialog[open]')) return;
  const b = e.target.closest?.('g[data-do]');
  if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); DO[b.dataset.do](b); }
  else if (e.key === ' ' && !e.target.closest?.('button')) { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); goPage(pageNo() + (e.key === 'ArrowRight' ? 1 : -1)); }
});
const pages = $('#pages'), faces = $('#faces');
const pageNo = () => Math.round(pages.scrollLeft / (pages.clientWidth || 1)), goPage = (i, how = 'smooth') => pages.scrollTo({ left: Math.max(0, Math.min(2, i)) * pages.clientWidth, behavior: calm.matches ? 'instant' : how });
const mark = () => { const p = pageNo(), f = Math.round(faces.scrollTop / (faces.clientHeight || 1)); $$('#dots i').forEach((d, i) => d.classList.toggle('on', i === p)); $$('#vd i').forEach((d, i) => d.classList.toggle('on', i === f)); if (p !== S.page || f !== S.face) { S.page = p; S.face = f; save(); } };
let sizing = 0; const put0 = () => { pages.scrollTo({ left: S.page * pages.clientWidth, behavior: 'instant' }); faces.scrollTo({ top: S.face * faces.clientHeight, behavior: 'instant' }); };
for (const e of [pages, faces]) e.addEventListener('scroll', () => { if (!sizing) { mark(); wakeUi(); } }, { passive: true });
const ro = new ResizeObserver(() => { clearTimeout(sizing); sizing = setTimeout(() => { sizing = 0; mark(); }, 250); put0(); }); ro.observe(pages); ro.observe(faces);

let idleT;
function wakeUi() { app.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => app.classList.add('idle'), 7000); }
for (const e of ['pointerdown', 'pointermove']) addEventListener(e, wakeUi, { passive: true });
addEventListener('pointerdown', () => { root.classList.remove('kb'); awake(); }, { passive: true, capture: true });

/* ---------- 켜기 ---------- */
clock(true); dress(); words(); wakeUi(); awake(); sync();
(function tick() { clock(); if (stopAt && Date.now() >= stopAt) fade(); setTimeout(tick, 1000 - Date.now() % 1000 + 5); })();
shelve().then(() => { const r = all().find(x => x.id === S.rec); if (r && !live) { rec = r; tr = Math.min(S.tr, r.tracks.length - 1); dress(); words(); } url(rec.tracks[tr]).catch(() => {}); });
}
