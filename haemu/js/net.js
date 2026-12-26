// 친구 연결: 방장의 기기가 경기를 돌리고, 친구들은 코드로 들어온다
const PFX = 'haemu-v1-', AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const popts = () => Object.assign({ debug: 0 }, window.PEER_OPTS || {});
export const newCode = () => Array.from({ length: 4 }, () => AB[Math.random() * AB.length | 0]).join('');
export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
let lib = null; // 봇과 놀 때는 받지 않는다
export function loadPeer() { return lib ||= new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('../lib/peerjs.min.js', import.meta.url).href; s.onload = () => window.Peer ? ok(window.Peer) : no(Error('lib')); s.onerror = () => { lib = null; no(Error('lib')); }; document.head.append(s); }); }
const ERR = { 'browser-incompatible': '이 브라우저는 친구 대결을 지원하지 않습니다.', network: '연결 서버에 닿지 못했습니다. 인터넷을 확인해 주세요.', 'server-error': '연결 서버가 잠시 응답하지 않습니다. 잠시 뒤 다시 해 주세요.', 'socket-error': '연결 서버와 끊겼습니다.', 'socket-closed': '연결 서버와 끊겼습니다.', webrtc: '기기끼리 연결하지 못했습니다. 같은 와이파이에서 다시 해 보세요.' };
export const errText = t => ERR[t] || '연결하지 못했습니다. 다시 해 주세요.';
export class Room {
  constructor() { this.c = new Map(); this.on = {}; }
  async open(code) {
    const Peer = await loadPeer(); return new Promise((ok, no) => { let n = 0; const go = cd => { const p = this.peer = new Peer(PFX + cd, popts()); let live = false; const to = setTimeout(() => { if (!live) { p.destroy(); no(Error('network')); } }, 15000);
      p.on('open', () => { if (live) return; live = true; clearTimeout(to); this.code = cd; ok(cd); }); p.on('error', e => { if (e.type === 'unavailable-id' && !live && n++ < 6) { clearTimeout(to); p.destroy(); go(newCode()); } else if (!live) { clearTimeout(to); p.destroy(); no(Error(e.type)); } });
      p.on('disconnected', () => { if (!p.destroyed && !this.closed) setTimeout(() => { if (!p.destroyed && p.disconnected && !this.closed) try { p.reconnect(); } catch { } }, 2000); }); p.on('connection', c => this.take(c)); }; go(code || newCode()); }); }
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
    const Peer = await loadPeer(); this.code = code; this.hi = hi; return new Promise((ok, no) => { let done = false; const p = this.peer = new Peer(popts()); const fail = t => { if (done) return; done = true; clearTimeout(to); p.destroy(); no(Error(t)); }; const to = setTimeout(() => fail('시간이 지나도 연결되지 않습니다. 코드를 확인하거나 같은 와이파이에서 해 보세요.'), 18000); let tries = 0;
      const dial = () => { const c = this.c = p.connect(PFX + code, { reliable: false, serialization: 'raw' }); c.on('open', () => { try { c.send(JSON.stringify({ t: 'hi', ...hi })); } catch { } }); c.on('data', d => { let m; try { m = JSON.parse(typeof d === 'string' ? d : new TextDecoder().decode(d)); } catch { return; } this.last = performance.now(); if (m.t === 'no') return fail(m.why); if (m.t === 'po') { this.rtt = performance.now() - m.a; return; } if (!done && m.t === 'lobby') { done = true; clearTimeout(to); ok(m); } this.on.msg?.(m); }); const end = () => { if (done && !this.closed && !this.gone) { this.gone = 1; this.on.lost?.(); } }; c.on('close', end); c.on('error', end); c.on('iceStateChanged', s => { if (s === 'failed') end(); }); };
      p.on('open', dial); p.on('error', e => { if (e.type === 'peer-unavailable') { if (!done && tries++ < 2) setTimeout(dial, 1500); else fail('그 코드의 방이 없습니다. 코드를 다시 확인해 주세요.'); } else if (!done) fail(errText(e.type)); }); p.on('disconnected', () => { if (!p.destroyed && !this.closed) setTimeout(() => { if (!p.destroyed && p.disconnected && !this.closed) try { p.reconnect(); } catch { } }, 2500); });
      this.iv = setInterval(() => { if (this.c && this.c.open) this.send({ t: 'pi', a: performance.now() }); if (done && this.last && performance.now() - this.last > 9000 && !this.gone && !this.closed) { this.gone = 1; this.on.lost?.(); } }, 1500); }); }
  send(m) { try { if (this.c && this.c.open) this.c.send(JSON.stringify(m)); } catch { } }
  close() { this.closed = 1; clearInterval(this.iv); this.peer && this.peer.destroy(); }
}
