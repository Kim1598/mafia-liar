// 앱으로 설치하고, 게임을 기기에 담아 두고, 새 판이 나오면 바꾼다
import { CLOSED } from './config.js';
const M = q => matchMedia(`(display-mode: ${q})`).matches, U = navigator.userAgent;
// 플레이스토어 앱(tools/android)은 이름표를 붙여 연다. 게임이 앱 안에 들어 있어 따로 담지 않는다
export const NATIVE = /HaemuApp\//.test(U);
if (NATIVE && !navigator.share && window.HaemuNative) navigator.share = o => { window.HaemuNative.share([o.text, o.url].filter(Boolean).join('\n')); return Promise.resolve(); };
export const APP = NATIVE || M('standalone') || M('minimal-ui') || M('window-controls-overlay') || M('fullscreen') && !document.fullscreenElement || navigator.standalone === true; // 설치한 앱으로 열었는지
const IOS = /iPhone|iPad|iPod/.test(U) || /Macintosh/.test(U) && navigator.maxTouchPoints > 1, AND = /Android/.test(U);
// 설치 단추가 뜨지 않는 곳에서는 메뉴에서 찾는 길을 알려 준다
export const HOW = IOS ? '아래쪽이나 오른쪽 위의 <b>공유</b> 단추를 누르고 <b>홈 화면에 추가</b>를 고르세요.' : /SamsungBrowser/.test(U) ? '주소창의 <b>설치</b> 아이콘을 누르거나, 메뉴의 <b>현재 페이지 추가</b>에서 <b>홈 화면</b>을 고르세요.' : AND ? '브라우저의 점 세 개 메뉴에서 <b>홈 화면에 추가</b>나 <b>앱 설치</b>를 고르세요.' : /Edg\//.test(U) ? '주소창 오른쪽 끝의 <b>앱 설치</b> 아이콘을 누르거나, 점 세 개 메뉴의 <b>앱</b>에서 <b>이 사이트를 앱으로 설치</b>를 고르세요.' : /Chrome\//.test(U) ? '주소창 오른쪽 끝의 <b>설치</b> 아이콘을 누르거나, 점 세 개 메뉴의 <b>전송, 저장, 공유</b>에서 <b>페이지를 앱으로 설치</b>를 고르세요.' : '이 브라우저는 설치를 지원하지 않을 수 있습니다. <b>크롬</b>이나 <b>엣지</b>로 열어 주세요.';
const SW = !CLOSED && !NATIVE && window.isSecureContext && navigator.serviceWorker, KEY = 'haemu.new';
let reg = null, next = null, idle = () => false, say = () => { }, asked = 0;
const mark = () => { try { const t = +sessionStorage.getItem(KEY) || 0; sessionStorage.setItem(KEY, Date.now()); return Date.now() - t > 15000; } catch { return false; } };
function swap(to) { // 새 판으로 바꾸고 다시 연다. 잇달아 되풀이하지 않는다
  const w = next || reg && reg.waiting; if (!w || !mark()) return false; next = null; let d = 0; const go = () => { if (d++) return; if (to) location.replace(location.pathname + '?go=' + to); else location.reload(); };
  say(); SW.addEventListener('controllerchange', go); w.postMessage('go'); setTimeout(go, 2500); return true; }
const ready = w => { if (!SW.controller) return; next = w; if (idle()) swap(); };
const look = r => { reg = r; r.addEventListener('updatefound', () => { const w = r.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); }); };
const check = () => { if (!reg || performance.now() - asked < 6e5 && asked) return; asked = performance.now() || 1; reg.update().catch(() => { }); };
export const renew = to => swap(to); // 친구와 하기 전에 받아 둔 새 판이 있으면 먼저 바꾼다
// 열자마자: 받아 둔 새 판이 있으면 바로 바꾸고, 없으면 새 판이 나왔는지 묻는다
export async function start(o) { if (!SW) return; idle = o.idle; say = o.say; try { const r = await SW.getRegistration(); if (!r) return; look(r); if (r.waiting && SW.controller) ready(r.waiting); else { if (r.installing) r.installing.addEventListener('statechange', e => { if (e.target.state === 'installed') ready(e.target); }); check(); } } catch { } }
// 첫 화면이 뜬 뒤: 게임을 기기에 담는다. 설치한 앱은 데이터 요금이 들지 않을 때 나머지 맵까지 담는다
export async function store() { if (!SW) return; try { if (!reg) look(await SW.register('sw.js', { updateViaCache: 'none' })); const c = navigator.connection || {}; if (!APP || c.saveData || c.type === 'cellular') return; navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => { }); (await SW.ready).active.postMessage('all'); } catch { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
