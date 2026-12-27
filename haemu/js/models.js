// 요원과 1인칭 팔 불러오기
import { gunz } from './world.js'; import { geoOf } from './dyn.js';
export const models = {};
const by = v => Math.max(0, Math.min(255, Math.round(v * 255)));
export function expand(m, parts) { // 조각 번호를 색·질감으로 펼친다. parts: [r,g,b,거칠기,금속,빛,질감,크기]
  const n = m.mat.length, col = new Uint8Array(n * 4), ext = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const p = parts[m.mat[i]]; col[i * 4] = by(p[0]); col[i * 4 + 1] = by(p[1]); col[i * 4 + 2] = by(p[2]); col[i * 4 + 3] = by(p[3]); ext[i * 4] = by(p[4]); ext[i * 4 + 1] = by(p[5]); ext[i * 4 + 2] = p[6]; ext[i * 4 + 3] = Math.min(255, Math.round(p[7] * 4)); } return geoOf({ pos: m.pos, nor: m.nor, col, ext, bi: m.bi, bw: m.bw, idx: m.idx }); }
export async function loadModels(url) {
  const get = async o => { const W = await gunz(url, o), hl = new DataView(W.buffer, W.byteOffset).getUint32(0, true); return [W, hl, JSON.parse(new TextDecoder().decode(W.subarray(4, 4 + hl)))]; };
  let [W, hl, H] = await get(); if (!H.arm) [W, hl, H] = await get({ cache: 'reload' }); let o = 4 + hl; // 기기에 남은 옛 파일이면 새로 받는다
  const rd = (n, nb) => { const a = new Int32Array(n); let p = 0; for (let i = 0; i < n; i++) { let z = W[o + i]; if (nb > 1) z |= W[o + n + i] << 8; if (nb > 2) z |= W[o + n * 2 + i] << 16; p += (z & 1) ? -((z + 1) >> 1) : z >> 1; a[i] = p; } o += n * nb; return a; };
  for (const k in H) { const q = models[k] = { parts: H[k].parts, lods: [] }; for (const [nv, ni] of H[k].lods) { const pos = new Int16Array(nv * 3), nor = new Int8Array(nv * 4), bi = new Uint8Array(nv * 4), bw = new Uint8Array(nv * 4); for (let c = 0; c < 3; c++) { const s = rd(nv, 3); for (let i = 0; i < nv; i++) pos[i * 3 + c] = s[i]; } for (let c = 0; c < 3; c++) { const s = rd(nv, 2); for (let i = 0; i < nv; i++) nor[i * 4 + c] = s[i]; } const ao = rd(nv, 2), mat = Uint8Array.from(rd(nv, 2)); for (let i = 0; i < nv; i++) nor[i * 4 + 3] = ao[i] >> 1; for (let c = 0; c < 4; c++) { const s = rd(nv, 2); for (let i = 0; i < nv; i++) bi[i * 4 + c] = s[i]; } for (let c = 0; c < 4; c++) { const s = rd(nv, 2); for (let i = 0; i < nv; i++) bw[i * 4 + c] = s[i]; } const idx = new Uint32Array(ni); let m = 0; for (let i = 0; i < ni; i++) { const v = m - (W[o + i] | (W[o + ni + i] << 8)); idx[i] = v; if (v >= m) m = v + 1; } o += ni * 2; q.lods.push({ pos, nor, bi, bw, mat, idx, n: nv }); } }
  return models; }
export const PS = 1 / 16000, PY = .95;
