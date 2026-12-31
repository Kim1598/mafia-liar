// 내 손에 맞추기: PC는 키 바꾸기, 휴대폰은 단추 배치, 둘 다 조준점 모양
import { bindKeys, codeName, keysOf, keyName, KD, pt } from './input.js';
import { ic } from './icons.js';
const $ = id => document.getElementById(id);
export const KEYS = [['움직이기', [['KeyW', '앞으로'], ['KeyS', '뒤로'], ['KeyA', '왼쪽으로'], ['KeyD', '오른쪽으로'], ['Space', '점프'], ['ControlLeft', '앉기, 미끄러지기'], ['ShiftLeft', '조용히 걷기']]],
  ['총', [['Fire', '쏘기'], ['Ads', '조준'], ['KeyR', '재장전'], ['Digit1', '주무기'], ['Digit2', '보조무기'], ['Digit3', '칼'], ['Digit4', '울림쇠'], ['Next', '다음 무기'], ['Prev', '이전 무기'], ['KeyG', '총 떨어뜨리기'], ['KeyY', '총 자세히 보기']]],
  ['스킬과 행동', [['KeyE', '1번 스킬'], ['KeyQ', '2번 스킬'], ['KeyX', '궁극기'], ['KeyF', '설치, 해체, 줍기'], ['KeyZ', '위치 알리기']]],
  ['화면', [['KeyB', '구매창'], ['Tab', '점수판'], ['KeyM', '맵 크게 보기'], ['KeyV', '다음 동료 보기'], ['KeyN', '라운드 넘기기'], ['Escape', '멈춤, 앞 화면으로']]],
  ['메뉴와 배낭', [['mGo', '밝은 단추 누르기'], ['mU', '배낭: 위 총'], ['mD', '배낭: 아래 총'], ['mL', '배낭: 이전 스킨'], ['mR', '배낭: 다음 스킨'], ['mSee', '배낭: 자세히 보기'], ['mHi', '박자 두드리기: 빠'], ['mLo', '박자 두드리기: 밤']]]];
const NM_K = Object.fromEntries(KEYS.flatMap(k => k[1])), BAD = /^(Escape|Meta\w*|OS\w*|PrintScreen|Unidentified|)$/, okKey = (q, c) => /^\w{1,24}$/.test(c) && !BAD.test(c) && !(c === 'Mouse1' && (q[0] === 'm' || q === 'Escape2')); // 메뉴에서는 왼쪽 클릭으로 단추를 누르므로 메뉴의 일에는 줄 수 없다
// 칸의 이름은 '일' 또는 '일2'. 경기 중의 일과 메뉴의 일은 같은 키를 써도 된다. 멈춤은 두 곳에서 다 쓴다
const SLOTS = Object.keys(KD).flatMap(id => id === 'Escape' ? [id + '2'] : [id, id + '2']), part = q => KD[q] ? [q, 0] : [q.slice(0, -1), 1], first = q => { const [id, n] = part(q); return KD[id][n]; }, cur = (K, q) => K[q] ?? first(q), clash = (a, b) => { const [x] = part(a), [y] = part(b); return x === 'Escape' || y === 'Escape' || (x[0] === 'm') === (y[0] === 'm'); };
// 저장해 둔 것을 읽는다. 사람이 정한 칸이 먼저이고, 처음 둘째 키가 거기에 겹치면 그 둘째 칸을 비운다. 첫 칸끼리 겹쳐 있으면 처음대로 둔다
export const cleanKeys = o => {
  const K = {}, A = []; if (!o || typeof o !== 'object') return K; for (const q of SLOTS) if (typeof o[q] === 'string' && (o[q] === '' || okKey(q, o[q])) && o[q] !== first(q)) K[q] = o[q];
  const rank = q => (part(q)[1] ? 2 : 0) + (K[q] === undefined ? 1 : 0); for (const q of [...SLOTS].sort((a, b) => rank(a) - rank(b))) { const c = cur(K, q); if (!c) continue; if (!A.some(p => cur(K, p) === c && clash(p, q))) { A.push(q); continue; } if (!part(q)[1]) return {}; K[q] = ''; if (first(q) === '') delete K[q]; }
  return K;
};
const chip = (id, n) => { const c = keysOf(id)[n], none = !keysOf(id).some(v => v); return `<button data-a="key:${id}${n ? '2' : ''}"${id === 'Escape' && !n ? ' disabled' : ''} aria-label="${NM_K[id]} ${n ? '둘째 키' : '키'} ${c ? codeName(c) : '없음'}"><kbd class="${c ? '' : none && !n ? 'no' : 'em'}">${c ? codeName(c) : none && !n ? '없음' : '+'}</kbd></button>`; };
export const keysHtml = () => KEYS.map(([t, L]) => `<h3>${t}</h3><div class="kg">${L.map(([c, n]) => `<div class="kr"><span>${n}</span>${chip(c, 0)}${chip(c, 1)}</div>`).join('')}</div>`).join('');
// 칸을 고르면 새 키를 기다린다. 자판, 마우스 단추, 휠 가운데 처음 누른 것을 받는다
let wait = null, done = null, held = ''; export const waiting = () => !!wait;
const shut = v => { const f = done, e = $('kq'); wait = done = null; held = ''; if (e) e.remove(); f(v); };
export function askKey(q, f) {
  const [id, n] = part(q), e = document.createElement('div'); wait = q; done = f; if (document.activeElement) document.activeElement.blur(); e.id = 'kq'; e.innerHTML = `<div role="dialog" aria-label="${NM_K[id]} 키 바꾸기"><p><b>${NM_K[id]}</b>${n ? ' 둘째 키' : ''}</p><h3>새 키를 누르세요</h3><p class="d" id="kqm">자판, 마우스 단추, 휠이 모두 됩니다. Esc를 누르면 그만둡니다.</p><div class="bt2">${keysOf(id)[n] ? '<button data-k="clear">비우기</button>' : ''}${keysOf(id)[n] !== first(q) ? `<button data-k="first">처음 키로${first(q) ? ` (${codeName(first(q))})` : ''}</button>` : ''}<button data-k="no">그만두기</button></div></div>`; $('menu').append(e);
}
const eat = e => { e.preventDefault(); e.stopImmediatePropagation(); }, take = code => { if (code === 'Escape') { shut(null); return; } if (!okKey(wait, code)) { $('kqm').textContent = code === 'Mouse1' ? '왼쪽 클릭은 메뉴에서 단추를 누르는 데 써서 여기에는 정할 수 없습니다. 다른 키를 누르세요.' : '이 키는 컴퓨터가 따로 써서 정할 수 없습니다. 다른 키를 누르세요.'; return; } shut([wait, code]); }, inB = e => e.target.closest && e.target.closest('[data-k]');
addEventListener('keydown', e => { if (!wait) return; eat(e); if (!e.repeat) take(e.code); }, true);
addEventListener('mousedown', e => { if (!wait || inB(e)) return; eat(e); held = 'Mouse' + [1, 3, 2, 4, 5][e.button]; }, true);
addEventListener('mouseup', e => { if (!wait || !held) return; eat(e); const c = held; setTimeout(() => { if (wait && held === c) { held = ''; take(c); } }, 0); }, true); // 누른 단추를 뗄 때까지 기다려, 그 클릭이 밑에 있는 단추를 누르지 않게 한다
addEventListener('wheel', e => { if (!wait) return; e.stopImmediatePropagation(); const v = e.deltaY || e.deltaX; if (v) take(v > 0 ? 'WheelDown' : 'WheelUp'); }, { capture: true, passive: true });
for (const t of ['contextmenu', 'auxclick']) addEventListener(t, e => { if (wait) eat(e); }, true);
addEventListener('click', e => { const b = wait && inB(e); if (!b) return; eat(e); const k = b.dataset.k; shut(k === 'no' ? null : [wait, k === 'clear' ? '' : first(wait)]); }, true);
// 다른 일이 쓰던 키면 서로 맞바꾼다. 돌려주는 것: 키를 내준 일의 이름과, 그 일에 남은 키가 있는지
export function setKey(K, q, code) {
  const put = (x, v) => { if (v === first(x)) delete K[x]; else K[x] = v; }, was = cur(K, q), L = code ? SLOTS.filter(x => x !== q && cur(K, x) === code && clash(x, q)) : [], me = part(q)[0]; if (L.some(x => part(x)[0] === me) && !was) return { same: 1 };
  put(q, code); for (const x of L) put(x, was && !SLOTS.some(y => y !== x && cur(K, y) === was && clash(x, y)) ? was : ''); bindKeys(); const o = L.map(x => part(x)[0]).filter(x => x !== me); return { from: o.map(x => NM_K[x]), bare: o.filter(x => !keysOf(x).some(v => v)).map(x => NM_K[x]), name: NM_K[me], key: keyName(o[0] || me) };
}

/* ---------- 휴대폰: 단추를 끌어 옮긴다. 자리는 화면 크기에 견준 비율로 적어 두어 다른 폰에서도 맞는다 ---------- */
const TB = ['bFire', 'bFire2', 'bAds', 'bJump', 'bCrouch', 'bReload', 'bKnife', 'bQ', 'bE', 'bX'], NM = { bFire: '발사', bFire2: '왼쪽 발사', bAds: '조준', bJump: '점프', bCrouch: '앉기', bReload: '재장전', bKnife: '칼', bQ: '1번 스킬', bE: '2번 스킬', bX: '궁극기' };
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
