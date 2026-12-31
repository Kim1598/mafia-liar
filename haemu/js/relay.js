// 돌아가는 길: 공유기나 통신사가 두 기기를 바로 잇지 못하게 할 때, 누구나 쓰는 공개 전달 서버(MQTT)를 거쳐 주고받는다.
// 주제 이름과 열쇠는 들어올 때마다 새로 뽑아 연결 서버로만 건네고, 내용은 모두 잠가서(AES-GCM) 보낸다. PeerJS의 연결과 같은 모양으로 쓴다.
const AT = () => window.RELAYS || ['wss://public.cloud.shiftr.io:443/ public public', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], E = new TextEncoder(), D = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n)), b64 = a => btoa(String.fromCharCode(...a)), un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), hex = a => [...a].map(x => x.toString(16).padStart(2, '0')).join('');
export const canRelay = () => !!(window.WebSocket && window.crypto && crypto.subtle);
export const ticket = () => canRelay() ? { r: hex(rnd(12)), k: b64(rnd(16)) } : null;
export const goodTicket = t => !!t && /^[0-9a-f]{24}$/.test(t.r) && /^[A-Za-z0-9+/]{22}==$/.test(t.k) && canRelay();
const str = s => { const b = E.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const pack = (h, body) => { const L = []; let n = body.length; do { const d = n % 128; n = Math.floor(n / 128); L.push(n ? d | 128 : d); } while (n); const o = new Uint8Array(1 + L.length + body.length); o[0] = h; o.set(L, 1); o.set(body, 1 + L.length); return o; };

// 전달 서버 하나와의 줄: 받는 주제를 듣고, 보내는 주제로 보낸다
function line(url, get, put, up, msg, down) {
  let ws, buf = new Uint8Array(0), iv = 0, over = 0;
  const [at, user, pw] = url.split(' '), T = str(put), end = () => { if (over) return; over = 1; clearInterval(iv); try { ws.close(); } catch { } down(); };
  try { ws = new WebSocket(at, 'mqtt'); } catch { setTimeout(end, 0); return { close: end, send() { }, left: () => 0 }; }
  ws.binaryType = 'arraybuffer';
  const raw = p => { if (!over && ws.readyState === 1) ws.send(p); };
  const got = (h, q) => {
    if (h === 2) { if (q[1]) return end(); raw(pack(0x82, new Uint8Array([0, 1, ...str(get), 0]))); iv = setInterval(() => raw(new Uint8Array([0xC0, 0])), 18000); }
    else if (h === 9) up(); else if (h === 3) msg(q.slice(2 + (q[0] << 8 | q[1])));
  };
  ws.onopen = () => raw(pack(0x10, new Uint8Array([...str('MQTT'), 4, user ? 0xC2 : 2, 0, 40, ...str('hm' + hex(rnd(9))), ...(user ? [...str(user), ...str(pw)] : [])])));
  ws.onerror = ws.onclose = end;
  ws.onmessage = e => {
    const a = new Uint8Array(e.data), n = new Uint8Array(buf.length + a.length); n.set(buf); n.set(a, buf.length); buf = n;
    for (;;) {
      let len = 0, i = 1, k = 1, ok = 0;
      while (i < buf.length && i < 5) { const d = buf[i++]; len += (d & 127) * k; k *= 128; if (!(d & 128)) { ok = 1; break; } }
      if (!ok || buf.length < i + len) return;
      const h = buf[0] >> 4, q = buf.slice(i, i + len); buf = buf.slice(i + len); got(h, q);
    }
  };
  return { close: end, left: () => ws.bufferedAmount || 0, send: b => { const o = new Uint8Array(T.length + b.length); o.set(T); o.set(b, T.length); raw(pack(0x30, o)); } };
}

export class Relay {
  // 손님은 서버마다 두드려 보고 가장 먼저 답이 온 곳을 고른다. 방장은 손님이 고른 곳을 따른다
  constructor(t, host) {
    this.f = {}; this.slow = 1; this.open = false; this.host = host; this.L = []; this.out = this.inn = Promise.resolve();
    this.key = crypto.subtle.importKey('raw', un(t.k), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const me = this, base = `haemu/${t.r}/`; this.dataChannel = { get bufferedAmount() { return me.use ? me.use.left() : 0; } };
    for (const u of AT()) {
      const l = line(u, base + (host ? 'h' : 'g'), base + (host ? 'g' : 'h'), () => { l.up = 1; if (!host) this.seal(l, '?'); }, d => this.read(l, d), () => { l.off = 1; if (l === this.use || this.L.length && this.L.every(x => x.off)) this.end(); });
      this.L.push(l);
    }
    if (!host) this.iv = setInterval(() => { for (const l of this.L) if (l.up && !l.off) this.seal(l, '?'); }, 700);
    this.to = setTimeout(() => this.end(), host ? 25000 : 18000);
  }
  seal(l, s) { this.out = this.out.then(async () => { const iv = rnd(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await this.key, E.encode(s))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); l.send(o); }).catch(() => { }); }
  read(l, d) { this.inn = this.inn.then(async () => { let s; try { s = D.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, await this.key, d.slice(12))); } catch { return; } this.take(l, s); }).catch(e => console.error(e)); }
  // ? 거기 있나, ! 여기 있다, = 이 길로 하자, . 끊는다, : 내용
  take(l, s) {
    if (this.dead) return; const k = s[0], h = this.host;
    if (k === '?') { if (h && !this.use) this.seal(l, '!'); }
    else if (k === '!') { if (!h && !this.use) { this.seal(l, '='); this.pick(l); } }
    else if (k === '.') { if (l === this.use) this.end(); }
    else { if (h && !this.use) this.pick(l); if (k === ':' && l === this.use) this.emit('data', s.slice(1)); }
  }
  pick(l) { this.use = l; for (const x of this.L) if (x !== l) x.close(); this.open = true; clearInterval(this.iv); clearTimeout(this.to); this.emit('open'); }
  on(k, f) { (this.f[k] ||= []).push(f); }
  emit(k, v) { for (const f of this.f[k] || []) f(v); }
  send(s) { if (this.open) this.seal(this.use, ':' + s); }
  end() { if (this.dead) return; this.dead = 1; this.open = false; clearInterval(this.iv); clearTimeout(this.to); for (const l of this.L) l.close(); this.emit('close'); }
  close() { if (this.dead) return; if (this.use) { this.seal(this.use, '.'); this.open = false; setTimeout(() => this.end(), 250); } else this.end(); }
}
