// 내 손에 맞추기: PC는 글쇠 바꾸기, 휴대폰은 단추 배치, 둘 다 조준점 모양
import { bindKeys, keyName, pt } from './input.js';
import { ic } from './icons.js';
const $ = id => document.getElementById(id);
export const KEYS = [['움직이기', [['KeyW', '앞으로'], ['KeyS', '뒤로'], ['KeyA', '왼쪽으로'], ['KeyD', '오른쪽으로'], ['ShiftLeft', '조용히 걷기'], ['ControlLeft', '앉기, 미끄러지기'], ['Space', '뛰기']]],
  ['총과 스킬', [['KeyR', '재장전'], ['Digit1', '주무기'], ['Digit2', '보조무기'], ['Digit3', '칼'], ['Digit4', '울림쇠'], ['KeyE', '1번 스킬'], ['KeyQ', '2번 스킬'], ['KeyX', '궁극기'], ['KeyF', '설치, 해체, 줍기'], ['KeyG', '총 떨어뜨리기']]],
  ['그 밖에', [['KeyB', '구매창'], ['Tab', '점수판'], ['KeyM', '맵 크게 보기'], ['KeyZ', '위치 알리기'], ['KeyY', '총 자세히 보기'], ['KeyV', '다음 동료 보기'], ['KeyN', '라운드 넘기기']]]];
const ALL = KEYS.flatMap(k => k[1].map(a => a[0])), OKKEY = /^(Key[A-Z]|Digit\d|Numpad\w+|F([1-9]|1[0-2])|Arrow\w+|Shift\w+|Control\w+|Alt\w+|Space|Tab|CapsLock|Backquote|Minus|Equal|Bracket\w+|Backslash|IntlBackslash|Semicolon|Quote|Comma|Period|Slash|Enter|Backspace|Insert|Delete|Home|End|PageUp|PageDown|Lang\d|Mouse[345])$/;
export const cleanKeys = o => { const K = {}; if (o && typeof o === 'object') for (const c of ALL) if (typeof o[c] === 'string' && OKKEY.test(o[c]) && o[c] !== c) K[c] = o[c]; const now = ALL.map(c => K[c] || c); return new Set(now).size === now.length ? K : {}; }; // 두 일이 한 글쇠에 겹쳐 있으면 처음대로 둔다
export const keysHtml = () => KEYS.map(([t, L]) => `<h3>${t}</h3><div class="kg">${L.map(([c, n]) => `<button class="kr" data-a="key:${c}"><span>${n}</span><kbd>${keyName(c)}</kbd></button>`).join('')}</div>`).join('');
// 바꿀 일을 고른 뒤 처음 누른 글쇠로 바꾼다. 다른 일이 쓰던 글쇠면 서로 맞바꾼다
let wait = null, done = null; export const waiting = () => !!wait;
export function askKey(c, f) { wait = c; done = f; for (const b of document.querySelectorAll('.kr')) { const on = b.dataset.a === 'key:' + c; b.classList.toggle('on', on); b.lastElementChild.textContent = on ? '누르세요' : keyName(b.dataset.a.slice(4)); } }
const take = (e, code) => { e.preventDefault(); e.stopImmediatePropagation(); const c = wait, f = done; if (code === 'Escape') { wait = done = null; f(null); return; } if (!OKKEY.test(code)) return; wait = done = null; f([c, code]); };
addEventListener('keydown', e => { if (wait) take(e, e.code); }, true); addEventListener('mousedown', e => { if (wait && e.button && e.button !== 2) take(e, 'Mouse' + [0, 3, 0, 4, 5][e.button]); }, true);
export function setKey(K, c, code) { const cur = x => K[x] || x, o = ALL.find(x => x !== c && cur(x) === code), was = cur(c), put = (x, v) => { if (v === x) delete K[x]; else K[x] = v; }; if (o) put(o, was); put(c, code); bindKeys(); return o; }

/* ---------- 휴대폰: 단추를 끌어 옮긴다. 자리는 화면 크기에 견준 비율로 적어 두어 다른 폰에서도 맞는다 ---------- */
const TB = ['bFire', 'bFire2', 'bAds', 'bJump', 'bCrouch', 'bReload', 'bKnife', 'bQ', 'bE', 'bX'], NM = { bFire: '발사', bFire2: '왼쪽 발사', bAds: '조준', bJump: '뛰기', bCrouch: '앉기', bReload: '재장전', bKnife: '칼', bQ: '1번 스킬', bE: '2번 스킬', bX: '궁극기' };
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
export const cleanPos = o => { const P = {}; if (o && typeof o === 'object') for (const k of TB) if (Array.isArray(o[k])) P[k] = [num(o[k][0], -100, 100, 0), num(o[k][1], -100, 100, 0), num(o[k][2], .6, 1.7, 1)]; return P; };
export function place(S) { for (const k of TB) { const p = S.pos[k], e = $(k); e.style.translate = p && (p[0] || p[1]) ? `calc(${p[0].toFixed(3)} * var(--vw)) calc(${p[1].toFixed(3)} * var(--vh))` : ''; e.style.scale = p && p[2] !== 1 ? String(p[2]) : ''; } $('ctl').style.setProperty('--ba', S.alpha); $('app').classList.toggle('kn', !!S.pos.bKnife); }
let S = null, sel = '', drag = null, save = () => { };
const mark = () => { for (const k of TB) $(k).classList.toggle('sel', k === sel); const n = $('lyN'), s = $('lyS'); if (!n) return; n.textContent = sel ? NM[sel] + ' 크기' : '단추를 고르세요'; s.disabled = !sel; s.value = sel && S.pos[sel] ? S.pos[sel][2] : 1; };
export const layHtml = a => `<section class="scr ly"><header><button class="bk" data-a="layend" aria-label="끝내기">${ic('back')}</button><h2>단추 배치</h2><button class="ln" data-a="layreset">처음대로</button></header><p>단추를 끌어 옮기세요. 저절로 저장됩니다.</p><label><span id="lyN"></span><input id="lyS" type="range" min=".6" max="1.7" step=".05"></label><label><span>단추 진하기</span><input id="lyA" type="range" min=".25" max="1" step=".05" value="${a}"></label></section>`;
export function layStart(set, icon, f) { S = set; save = f; sel = 'bFire'; for (const [k, q] of [['bQ', 'q'], ['bE', 'e'], ['bX', 'x']]) if (!$(k).firstChild) $(k).innerHTML = ic(icon(q)); $('app').classList.add('lay'); $('ctl').hidden = false; place(S); mark(); }
export function layEnd(game) { if (!S) return; S = null; drag = null; for (const k of TB) $(k).classList.remove('sel'); $('app').classList.remove('lay'); if (!game) $('ctl').hidden = true; }
export function layReset() { S.pos = {}; S.alpha = 1; $('lyA').value = 1; place(S); mark(); save(); }
addEventListener('pointerdown', e => { if (!S) return; const b = e.target.closest('#ctl .tb, #ctl #skills button'); if (!b) return; e.preventDefault(); sel = b.id; mark(); const r = b.getBoundingClientRect(), p = S.pos[sel] || [0, 0, 1], [x, y] = pt(e), [cx, cy] = pt({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }); drag = { id: e.pointerId, x, y, cx, cy, r: r.width / 2, p: [...p] }; try { b.setPointerCapture(e.pointerId); } catch { } }, true);
addEventListener('pointermove', e => { if (!S || !drag || e.pointerId !== drag.id) return; const [x, y] = pt(e), a = $('app'), W = a.clientWidth, H = a.clientHeight, m = drag.r + 4, X = num(drag.cx + x - drag.x, m, W - m, 0), Y = num(drag.cy + y - drag.y, m, H - m, 0); S.pos[sel] = [drag.p[0] + (X - drag.cx) / W * 100, drag.p[1] + (Y - drag.cy) / H * 100, drag.p[2]]; place(S); }, { passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (S && drag && e.pointerId === drag.id) { drag = null; save(); } });
addEventListener('input', e => { if (!S) return; if (e.target.id === 'lyS' && sel) { const p = S.pos[sel] || [0, 0, 1]; S.pos[sel] = [p[0], p[1], +e.target.value]; } else if (e.target.id === 'lyA') S.alpha = +e.target.value; else return; place(S); save(); });

/* ---------- 조준점 ---------- */
export const XC = [['', '흰색', '#f8fff9'], ['lime', '연두', '#9dff5a'], ['cyan', '하늘', '#5cf2ff'], ['gold', '노랑', '#ffe14a'], ['pink', '분홍', '#ff86d8']];
export const cross = S => { const c = (XC.find(x => x[0] === S.xc) || XC[0])[2], a = $('app').style; a.setProperty('--xc', c); a.setProperty('--xs', num(S.xs, .5, 2, 1)); };
