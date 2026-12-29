// 친구 연결: 방장의 기기가 경기를 돌리고, 친구들은 코드로 들어온다
const PFX = 'haemu-v1-', AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const popts = () => Object.assign({ debug: 0 }, window.PEER_OPTS || {});
export const newCode = () => Array.from({ length: 4 }, () => AB[Math.random() * AB.length | 0]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
let lib = null; // 봇과 놀 때는 받지 않는다
export function loadPeer() { return lib ||= new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('../lib/peerjs.min.js', import.meta.url).href; s.onload = () => window.Peer ? ok(window.Peer) : no(Error('lib')); s.onerror = () => { lib = null; no(Error('lib')); }; document.head.append(s); }); }
const SOFT = new Set(['network', 'server-error', 'socket-error', 'socket-closed']), again = n => (900 * 2 ** n) * (.6 + Math.random() * .8); // 연결 서버가 붐비면 서로 다른 때에 다시 두드린다
const ERR = { 'browser-incompatible': '이 브라우저는 친구 대결을 지원하지 않습니다.', network: '연결 서버에 닿지 못했습니다. 인터넷을 확인해 주세요.', 'server-error': '연결 서버가 잠시 응답하지 않습니다. 잠시 뒤 다시 해 주세요.', 'socket-error': '연결 서버와 끊겼습니다.', 'socket-closed': '연결 서버와 끊겼습니다.', webrtc: '기기끼리 연결하지 못했습니다. 같은 와이파이에서 다시 해 보세요.' };
export const errText = t => ERR[t] || '연결하지 못했습니다. 다시 해 주세요.';
export class Room {
  constructor() { this.c = new Map(); this.on = {}; }
  // keep: { c: 코드, k: 열쇠 } 하던 방을 같은 코드로 다시 연다. 열쇠가 같으면 서버에 남은 예전 자리를 이어받는데, 그때는 열렸다는 답이 오지 않는다
  async open(keep) {
    const Peer = await loadPeer(); this.key = keep ? keep.k : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); return new Promise((ok, no) => { let n = 0, sf = 0; const go = cd => { if (this.closed) return no(Error('closed')); const p = this.peer = new Peer(PFX + cd, { ...popts(), token: this.key }); let live = false; const up = () => { if (live || p.destroyed) return; live = true; clearTimeout(to); this.code = cd; ok(cd); }, to = setTimeout(() => { if (!live) { p.destroy(); no(Error('network')); } }, 15000); if (keep) setTimeout(() => { if (!p.disconnected) up(); }, 4000);
      p.on('open', up); p.on('error', e => { if (e.type === 'unavailable-id' && !live && n++ < 6) { clearTimeout(to); p.destroy(); if (keep) setTimeout(go, 2500, cd); else go(newCode()); } else if (!live && SOFT.has(e.type) && sf < 3 && !p.destroyed) { clearTimeout(to); p.destroy(); setTimeout(go, again(sf++), cd); } else if (!live && !p.destroyed) { clearTimeout(to); p.destroy(); no(Error(e.type)); } });
      p.on('disconnected', () => { if (!p.destroyed && !this.closed) setTimeout(() => { if (!p.destroyed && p.disconnected && !this.closed) try { p.reconnect(); } catch { } }, 2000); }); p.on('connection', c => this.take(c)); }; go(keep ? keep.c : newCode()); }); }
  // 다른 앱에 다녀온 뒤: 그사이 죽었을지 모르는 연결 서버와 새로 잇고, 친구들의 마지막 신호 시각을 지금으로 고친다
  wake(ms) { const p = this.peer; for (const [, q] of this.c) q.at = performance.now(); if (!p || p.destroyed || this.closed) return; if (!p.disconnected && ms > 15000) p.disconnect(); if (p.disconnected) try { p.reconnect(); } catch { } }
  beat() { try { this.peer.socket.send({ type: 'HEARTBEAT' }); } catch { } } // 가려진 화면에서는 서버에 살아 있다고 알리는 시계가 느려져서 따로 알린다
  away() { this.all('{"t":"away"}'); }
  take(c) { if (this.c.size >= 14) { c.on('open', () => c.close()); return; } const q = { c, id: null, at: performance.now() }; c.on('data', d => { q.at = performance.now(); let m; if (typeof d !== 'string' || d.length > 6000) return; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return; if (m.t === 'hi') { const id = this.on.join?.(q, m); if (!id) { try { c.send(JSON.stringify({ t: 'no', why: this.why || '방이 가득 찼습니다.' })); } catch { } setTimeout(() => c.close(), 400); return; } const old = this.c.get(id); if (old && old !== q) { old.dead = 1; try { old.c.close(); } catch { } } q.id = id; this.c.set(id, q); this.on.ready?.(id); } else if (m.t === 'pi') { try { c.send(JSON.stringify({ t: 'po', a: m.a })); } catch { } } else if (q.id && !q.dead) this.on.msg?.(q.id, m); });
    const end = () => { if (q.dead) return; q.dead = 1; if (q.id && this.c.get(q.id) === q) { this.c.delete(q.id); this.on.leave?.(q.id); } }; c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') end(); }); q.end = end; }
  sweep() { const t = performance.now(); for (const [, q] of this.c) if (t - q.at > 9000) { try { q.c.close(); } catch { } q.end(); } }
  send(id, s) { const q = this.c.get(id); if (!q || !q.c.open) return; const dc = q.c.dataChannel; if (dc && dc.bufferedAmount > 90000 && s.startsWith('{"t":"s"')) return; try { q.c.send(s); } catch { } }
  all(s) { for (const id of this.c.keys()) this.send(id, s); }
  close() { this.closed = 1; this.all('{"t":"bye"}'); const p = this.peer; setTimeout(() => p && p.destroy(), 300); this.c.clear(); }
}
export class Guest {
  constructor() { this.on = {}; this.rtt = 0; }
  async join(code, hi) {
    const Peer = await loadPeer(); this.code = code; this.hi = hi; return new Promise((ok, no) => { let done = false, p, sf = 0; const fail = t => { if (done) return; done = true; clearTimeout(to); p && p.destroy(); no(Error(t)); }; const to = setTimeout(() => fail('시간이 지나도 연결되지 않습니다. 코드를 확인하거나 같은 와이파이에서 해 보세요.'), 26000); let tries = 0;
      const dial = () => { const c = this.c = p.connect(PFX + code, { reliable: false, serialization: 'raw' }); c.on('open', () => { try { c.send(JSON.stringify({ t: 'hi', ...hi })); } catch { } }); c.on('data', d => { let m; try { m = JSON.parse(typeof d === 'string' ? d : new TextDecoder().decode(d)); } catch { return; } this.last = performance.now(); if (m.t === 'no' && !done) { this.no = 1; return fail(m.why); } if (m.t === 'po') { this.rtt = performance.now() - m.a; return; } if (!done && m.t === 'lobby') { done = true; clearTimeout(to); ok(m); setTimeout(() => { if (!this.closed && !p.destroyed && !p.disconnected) p.disconnect(); }, 12000); } // 방장과 이어졌으니 연결 서버의 자리는 다음 사람에게 비워 준다
        this.on.msg?.(m); }); const end = () => { if (done && !this.closed && !this.gone) { this.gone = 1; this.on.lost?.(); } }; c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed') end(); }); };
      const call = () => { if (this.closed || done) return; const q = p = this.peer = new Peer(popts());
      p.on('open', dial); p.on('error', e => { if (e.type === 'peer-unavailable') { if (!done && tries++ < 2) setTimeout(dial, 1500); else fail('방을 찾지 못했습니다. 코드를 확인하고, 방장이 게임 화면을 켜 두었는지 물어보세요.'); } else if (done || q !== p) return; else if (SOFT.has(e.type) && sf < 3) { q.destroy(); setTimeout(call, again(sf++)); p = null; } else fail(errText(e.type)); }); p.on('disconnected', () => { if (!q.destroyed && !this.closed && !done) setTimeout(() => { if (!q.destroyed && q.disconnected && !this.closed && !done) try { q.reconnect(); } catch { } }, 2500); }); }; call();
      this.iv = setInterval(() => { if (this.c && this.c.open) this.send({ t: 'pi', a: performance.now() }); if (done && this.last && performance.now() - this.last > 9000 && !this.gone && !this.closed) { this.gone = 1; this.on.lost?.(); } }, 1500); }); }
  send(m) { try { if (this.c && this.c.open) this.c.send(JSON.stringify(m)); } catch { } }
  wake() { this.last = Math.max(this.last || 0, performance.now() - 5000); this.send({ t: 'pi', a: performance.now() }); }
  close() { this.closed = 1; clearInterval(this.iv); this.peer && this.peer.destroy(); }
}
