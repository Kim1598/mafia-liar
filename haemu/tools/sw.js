// 게임을 기기에 담아 두는 일꾼. 이 파일은 tools/preload.mjs가 만든다 (본은 tools/sw.js)
// 파일마다 지문이 있어서, 새 판이 나오면 바뀐 파일만 받고 옛 판과 섞이지 않는다
const F = /*목록*/{};
const N = 'haemu', B = new URL('./', self.location).href, LATE = /^assets\/(market|salt|sluice)\//, key = p => B + p + '?h=' + encodeURIComponent(F[p].slice(0, 16));
// 지문이 맞는 것만 받는다. 브라우저가 이미 갖고 있으면 그것을 쓴다
const take = async p => { const o = { integrity: 'sha256-' + F[p] }; for (const [u, c] of [[B + p, 'default'], [B + p, 'reload'], [key(p), 'reload']]) { try { const r = await fetch(u, { ...o, cache: c }); if (r.ok) return r; } catch { } } throw Error(p); };
const keep = async L => { const c = await caches.open(N); let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < L.length) { const p = L[i++], k = key(p); if (!await c.match(k)) await c.put(k, await take(p)); } })); };
const get = async (p, q) => { let c = null; try { c = await caches.open(N); const h = await c.match(key(p)); if (h) return h; } catch { } try { const r = await take(p); if (c) c.put(key(p), r.clone()).catch(() => { }); return r; } catch { return fetch(q); } };
self.addEventListener('install', e => e.waitUntil(keep(Object.keys(F).filter(p => !LATE.test(p)))));
self.addEventListener('activate', e => e.waitUntil((async () => { const c = await caches.open(N), K = new Set(Object.keys(F).map(key)); for (const q of await c.keys()) if (!K.has(q.url)) await c.delete(q); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); else if (e.data === 'all') e.waitUntil(keep(Object.keys(F)).catch(() => { })); });
self.addEventListener('fetch', e => { const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(B) || q.headers.has('range')) return; let p = q.url.slice(B.length).split(/[?#]/)[0]; if (!p && q.mode === 'navigate') p = 'index.html'; if (F[p]) e.respondWith(get(p, q)); });
