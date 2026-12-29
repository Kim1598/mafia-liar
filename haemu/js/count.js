// 접속자 수: 이름이나 번호 없이 '한 명 있음'만 공개 숫자 세기 서비스(Abacus)에 더한다. 보는 곳은 live/
// 여기서 무슨 일이 나도 게임은 모른다. 기다리지 않고, 실패하면 한참 쉰다
import { CLOSED } from './config.js';
import { NATIVE } from './app.js';
export const API = window.HAEMU_COUNT || 'https://abacus.jasoncameron.dev', NS = 'haemu0852', FIVE = 3e5;
const LS = 'haemu.count', ON = !CLOSED && (window.HAEMU_COUNT || !navigator.webdriver && (NATIVE || location.hostname === 'kim1598.github.io'));
export const kst = (t = Date.now()) => new Date(t + 324e5).toISOString().replace(/\D/g, ''); // 한국 시각 연월일시
let rest = 0, bad = 0, mem = {}; try { mem = JSON.parse(localStorage.getItem(LS)) || {}; } catch { }
const keep = () => { try { localStorage.setItem(LS, JSON.stringify(mem)); } catch { } };
const hit = async k => { if (!ON || !navigator.onLine || Date.now() < rest) return false; const a = new AbortController(), to = setTimeout(() => a.abort(), 9000); try { const r = await fetch(`${API}/hit/${NS}/${k}`, { signal: a.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', priority: 'low' }); if (!r.ok) throw 0; bad = 0; return true; } catch { rest = Date.now() + Math.min(36e5, 6e4 * 2 ** bad++) * (.7 + Math.random() * .6); return false; } finally { clearTimeout(to); } };
// 5분 칸마다 한 번, 시간마다 한 번, 하루에 한 번, 처음 한 번. 같은 기기는 같은 칸에 다시 세지 않는다
const once = async (n, k, v) => { if (mem[n] === v) return; const old = mem[n]; mem[n] = v; keep(); if (!await hit(k)) { mem[n] = old; keep(); } };
let due = 0, busy = 0; async function tick(live) { if (busy || document.hidden && !live()) return; const t = Date.now(), b = Math.floor(t / FIVE); if (b !== tick.b) { due = tick.b === undefined ? 0 : t + Math.random() * 9e4; tick.b = b; } if (t < due) return; // 모두가 한꺼번에 알리지 않게 1분 30초에 걸쳐 흩어진다
  busy = 1; try { const d = kst(t); await once('n', 'n-' + b, b); await once('h', 'h-' + d.slice(0, 10), d.slice(0, 10)); await once('d', 'd-' + d.slice(0, 8), d.slice(0, 8)); await once('all', 'all', 1); } finally { busy = 0; } }
export const played = k => { hit(`${k}-${kst().slice(0, 8)}`); }; // 시작한 경기: bot, friend
export function start(live) { if (!ON) return; tick(live); setInterval(tick, 15000, live); }
