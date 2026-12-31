// 파일을 받아 푼다. 숫자 묶음은 tools/pk.py 가 만든 꼴
const T = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, i4: Int32Array, f4: Float32Array };
export const prog = { got: 0, all: 1, on: null }; const base = new URL('../assets/', import.meta.url).href;
export const setBase = () => base;
async function grab(name) { let last; for (let k = 0; k < 3; k++) { try { const r = await fetch(base + name); if (!r.ok) throw new Error(name + ' ' + r.status); if (!r.body || !r.body.getReader) { const b = await r.blob(); prog.got += b.size; prog.on && prog.on(); return b; } const rd = r.body.getReader(), ch = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; prog.got += value.length; prog.on && prog.on(); } return new Blob(ch, { type: name.endsWith('webp') ? 'image/webp' : name.endsWith('jpg') ? 'image/jpeg' : 'application/json' }); } catch (e) { last = e; await new Promise(q => setTimeout(q, 500 * (k + 1))); } } throw last; }
export async function image(name, w) { const b = await grab(name); const o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; if (w) { o.resizeWidth = w; o.resizeHeight = w; o.resizeQuality = 'high'; } try { return await createImageBitmap(b, o); } catch (e) { return await createImageBitmap(b); } }
export async function json(name) { return JSON.parse(await (await grab(name)).text()); }
export async function pack(name) {
  const s = await json(name), bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  const b = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), hl = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24, h = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), o = { meta: h.meta }, at = 4 + hl;
  for (const [n, t, size, k, off, bytes] of h.arr) { const src = b.subarray(at + off, at + off + bytes); if (!k) { o[n] = new T[t](src.slice().buffer); continue; }
    const out = new T[t](size), m = size / k, w = +t[1]; for (let c = 0; c < k; c++) { let p = 0; for (let i = 0; i < m; i++) { const j = c * m + i; let z = src[j]; if (w > 1) z |= src[size + j] << 8; if (w > 2) z = (z | src[2 * size + j] << 16 | src[3 * size + j] << 24) >>> 0; p = p + (z & 1 ? -((z + 1) / 2) : z / 2); out[i * k + c] = p; } } o[n] = out; }
  return o; }
