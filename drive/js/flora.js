// 자연물: 잔가지 카드로 만든 나무(가까이), 색과 법선을 구운 그림판 나무(멀리), 바람에 흔들리는 풀, 바위
import * as THREE from '../lib/three.module.min.js';
import { rng, clamp } from './util.js';
import { canvas, toTex } from './textures.js';
import { mat, hook, isLow, ctx } from './gfx.js';
import { NOISE, SNOWP, snowC } from './scenery.js';
import { TEX } from './surface.js';

const V3 = THREE.Vector3, PI2 = Math.PI * 2;
// 종류: 0 활엽 1 침엽 2 벚나무 3 야자 4 눈 덮인 침엽 5 덤불 6 마른 덤불 7 단풍 든 활엽(활엽과 같은 모양)
const KIND = ['broad', 'pine', 'cherry', 'palm', 'pine', 'bush', 'dry', 'broad'];
export const PAL = {
  summer: [0x86a344, 0x96ac4e, 0x759741, 0xa5ae55, 0x678a3c, 0x8fa348], autumn: [0x98a045, 0xe0ab35, 0xe07a30, 0xb3a845, 0xcb5a2c, 0xf0be3e, 0xd98f34], cherry: [0xf7c3d2, 0xfbd9e2, 0xf0adc1, 0xfce6ea, 0xf5bccd],
  pine: [0x5b8344, 0x69904a, 0x4f763d, 0x628a48], palm: [0x8aad48, 0x98b552, 0x789e42], bush: [0x7b9c46, 0x8caa50, 0x6b8d3f, 0x9aa552], dry: [0xb3a26a, 0xc0ad74, 0x9a8854, 0x8f8d58],
};
const palOf = (k, p) => (k === 1 || k === 4 ? PAL.pine : k === 2 ? PAL.cherry : k === 3 ? PAL.palm : k === 5 ? PAL.bush : k === 6 ? PAL.dry : k === 7 ? PAL.autumn : p || PAL.summer);

// ───────── 거리에 따라 보이고 숨기는 묶음 ─────────
export const LODU = { uLodP: { value: new V3(0, 0, 1e7) }, uLodD: { value: 90 } };
export class LodSet {
  constructor() { this.L = []; }
  // 가장자리까지의 거리가 d0 이상 d1 미만일 때만 보인다
  add(m, d1, d0 = -1e9) { if (!m) return m; let s = m.boundingSphere; if (!s) { if (m.isInstancedMesh) { m.computeBoundingSphere(); s = m.boundingSphere; } else { m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); s = m.geometry.boundingSphere; } } const c = s.center.clone(); if (!m.matrixAutoUpdate) c.applyMatrix4(m.matrix); else { m.updateMatrix(); c.applyMatrix4(m.matrix); } this.L.push({ m, x: c.x, z: c.z, r: s.radius, d0: d0 || -1e9, d1 }); return m; }
  update(p) { LODU.uLodP.value.copy(p); for (const l of this.L) { const d = Math.hypot(p.x - l.x, p.z - l.z) - l.r, v = d < l.d1 && d >= l.d0; if (l.m.visible !== v) l.m.visible = v; } }
}

// ───────── 잎가지 그림 ─────────
// 왼쪽 아래 구석의 6픽셀은 줄기용 불투명 칸
let leafT = {}; const PX = 256, dimY = k => (k === 'pine' ? 128 : 256);
function leafTex(kind) {
  if (leafT[kind]) return leafT[kind];
  const S = PX, Y = dimY(kind), c = canvas(S, Y), g = c.getContext('2d'), r = rng({ pine: 5, cherry: 12, palm: 3, dry: 17, bush: 9 }[kind] || 8), H = S / 2; let fill = [150, 168, 122]; g.lineCap = 'round';
  const leaf = (x, y, a, l, w, v, y9 = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${(196 + 40 * y9) * v},${222 * v},${(160 - 40 * y9) * v})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.fillStyle = `rgba(20,34,8,${0.18})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, w, l, 0); g.lineTo(0, 0); g.fill(); g.restore(); };
  if (kind === 'palm') { // 깃 모양 잎 한 장
    fill = [120, 150, 70]; for (let i = 0; i < 44; i++) { const y = 250 - i * 5.5, w = Math.sin(clamp(i / 44, 0.05, 1) * Math.PI * 0.93) * 104 + 8; for (const s of [-1, 1]) { const l = 0.55 + r() * 0.45; g.strokeStyle = `rgb(${190 * l},${212 * l},${130 * l})`; g.lineWidth = 2.7; g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + s * w * 0.55, y - 20, 128 + s * w, y - 12 + r() * 18); g.stroke(); } } g.strokeStyle = '#c9c49a'; g.lineWidth = 4; g.beginPath(); g.moveTo(128, 252); g.lineTo(128, 8); g.stroke();
  } else if (kind === 'dry') { fill = [150, 138, 100]; for (let i = 0; i < 170; i++) { const a = r() * PI2, l = 50 + r() * 68, x = 128 + (r() - 0.5) * 60, y = 128 + (r() - 0.5) * 60, v = 0.55 + r() * 0.5; g.strokeStyle = `rgb(${225 * v},${205 * v},${160 * v})`; g.lineWidth = 1.1 + r() * 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 24, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  } else if (kind === 'pine') { // 옆으로 뻗은 솔가지: 왼쪽이 줄기 쪽
    fill = [112, 130, 100]; const nd = (x, y, a, l, v) => { g.strokeStyle = `rgb(${186 * v},${214 * v},${168 * v})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
    for (let p = 0; p < 2; p++) for (let i = 0; i < 21; i++) for (const s of [-1, 1]) { const t = i / 21, x0 = 6 + t * 214 + r() * 6, L = (1 - t * 0.78) * (46 + r() * 16) * (0.55 + 0.45 * Math.min(1, t * 6 + 0.35)), a = s * (0.86 + r() * 0.24) + (r() - 0.5) * 0.2, k = Math.max(4, Math.round(L / 3.1)); g.strokeStyle = 'rgba(96,74,52,.95)'; g.lineWidth = 1.7; if (!p) { g.beginPath(); g.moveTo(x0, 64); g.lineTo(x0 + Math.cos(a) * L, 64 + Math.sin(a) * L); g.stroke(); } g.lineWidth = 1.25; for (let q = 0; q < k; q++) { const f = (q + r()) / k, x = x0 + Math.cos(a) * L * f, y = 64 + Math.sin(a) * L * f, v = (p ? 0.62 + 0.46 * f : 0.34 + 0.2 * f) + (r() - 0.5) * 0.2; for (const e of [-1, 1]) nd(x, y, a + e * (0.5 + r() * 0.5), 7.5 + r() * 4.5, v); } }
    for (let i = 0; i < 70; i++) { const x = 10 + r() * 226, v = 0.6 + 0.4 * r(); nd(x, 64, (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.5), 9 + r() * 5, v); } g.strokeStyle = 'rgba(92,70,48,1)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(3, 64); g.lineTo(226, 64); g.stroke();
  } else if (kind === 'cherry') { // 꽃송이가 달린 가지
    fill = [232, 204, 210]; const fl = (x, y, s, v) => { g.save(); g.translate(x, y); g.rotate(r() * PI2); g.fillStyle = `rgb(${255 * v},${(232 + r() * 14) * v},${(238 + r() * 10) * v})`; for (let q = 0; q < 5; q++) { g.rotate(PI2 / 5); g.beginPath(); g.ellipse(s * 0.9, 0, s * 0.86, s * 0.62, 0, 0, PI2); g.fill(); } g.fillStyle = `rgba(200,70,110,${0.6 * v})`; g.beginPath(); g.arc(0, 0, s * 0.36, 0, 7); g.fill(); g.restore(); };
    const B = []; for (let i = 0; i < 8; i++) { const a = i * 0.785 + r() * 0.5, L = 76 + r() * 38, b = (r() - 0.5) * 0.9; g.strokeStyle = 'rgba(74,54,50,1)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(H, H); g.quadraticCurveTo(H + Math.cos(a) * L * 0.5, H + Math.sin(a) * L * 0.5, H + Math.cos(a + b) * L, H + Math.sin(a + b) * L); g.stroke(); for (let k = 1; k < 5; k++) { const t = k / 4.4, q = a + b * t; B.push([H + Math.cos(q) * L * t + (r() - 0.5) * 16, H + Math.sin(q) * L * t + (r() - 0.5) * 16]); } }
    for (let p = 0; p < 2; p++) for (const [x, y] of B) { const n = p ? 9 : 5; for (let i = 0; i < n; i++) { const a = r() * PI2, d = Math.pow(r(), 0.6) * 21; fl(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.9 + r() * 1.3, p ? 0.88 + r() * 0.16 : 0.68 + r() * 0.14); } }
  } else { // 활엽: 어두운 속잎 위에 잔가지와 잎
    const bs = kind === 'bush', R = 78; for (let i = 0; i < (bs ? 230 : 170); i++) { const a = r() * PI2, d = Math.sqrt(r()) * R * (0.72 + 0.2 * Math.sin(a * 5 + 1.3) + 0.12 * Math.sin(a * 9 + 4)); leaf(H + Math.cos(a) * d, H + Math.sin(a) * d, r() * PI2, 11 + r() * 6, 3.6 + r() * 2.2, 0.50 + r() * 0.2); }
    for (let i = 0; i < (bs ? 12 : 10); i++) { const a = i * (PI2 / (bs ? 12 : 10)) + r() * 0.45, L = 70 + r() * 42, b = (r() - 0.5) * 1.1, x1 = t => H + Math.cos(a + b * t) * L * t, y1 = t => H + Math.sin(a + b * t) * L * t; g.strokeStyle = 'rgba(92,80,56,.95)'; g.lineWidth = 2; g.beginPath(); g.moveTo(H, H); for (let t = 0.2; t <= 1; t += 0.2) g.lineTo(x1(t), y1(t)); g.stroke(); const y9 = r() < 0.3 ? r() : 0; for (let t = 0.16; t < 1.01; t += 0.075) for (const s of [-1, 1]) leaf(x1(t), y1(t), a + b * t + s * (0.62 + r() * 0.5), 12 + r() * 7, 3.8 + r() * 2.2, 0.72 + 0.28 * t + (r() - 0.5) * 0.2, y9); leaf(x1(1), y1(1), a + b, 15, 5, 1, y9); }
  }
  g.clearRect(0, Y - 9, 9, 9); g.fillStyle = '#fff'; g.fillRect(0, Y - 6, 6, 6);
  // 투명부 색을 잎 색으로 채워 테두리 검은 선 방지
  const im = g.getImageData(0, 0, S, Y), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = fill[0]; d[i + 1] = fill[1]; d[i + 2] = fill[2]; } g.putImageData(im, 0, 0);
  const t = toTex(c, false); t.userData.keep = true; return leafT[kind] = t;
}

// ───────── 나무 모양: 잎 카드 + 줄기를 한 덩어리로 ─────────
// 잎 뭉치 [x, y, z, 반지름]
const LOBE = {
  broad: [[0, 5.7, 0, 1.22], [1.15, 4.95, 0.4, 1.12], [-1.0, 5.05, 0.7, 1.1], [0.2, 4.8, -1.2, 1.1], [-1.05, 4.15, -0.8, 1.04], [1.1, 3.95, -0.9, 0.96], [0.2, 4.0, 1.4, 1.04], [-1.7, 3.95, 0.2, 0.84], [1.85, 3.85, 0.3, 0.84], [-0.7, 3.3, 1.0, 0.8], [0.85, 3.15, 0.65, 0.74], [-0.2, 3.15, -1.1, 0.78]],
  cherry: [[0, 4.55, 0, 1.0], [1.35, 4.2, 0.3, 0.92], [-1.25, 4.3, 0.55, 0.92], [0.35, 4.2, -1.4, 0.92], [-0.85, 4.05, -1.15, 0.8], [0.6, 4.0, 1.4, 0.86], [-2.0, 3.6, -0.3, 0.66], [2.1, 3.55, -0.55, 0.66], [-0.75, 3.65, 1.85, 0.66], [1.5, 3.45, 1.45, 0.56], [0.1, 3.4, -2.1, 0.55]],
  bush: [[0, 0.55, 0, 0.48], [0.45, 0.4, 0.15, 0.38], [-0.4, 0.42, 0.26, 0.40], [0.05, 0.36, -0.45, 0.38]],
};
const CARDS = { broad: [32, 96, 156], pine: [28, 62, 100], cherry: [34, 92, 150], palm: [10, 16, 20], bush: [8, 20, 34], dry: [5, 8, 12] };
const geoC = {};
function plantGeo(kind, tier) {
  const key = kind + tier; if (geoC[key]) return geoC[key]; const n = CARDS[kind][tier], hi = tier > 1, r = rng({ pine: 21, cherry: 47, palm: 7, bush: 61, dry: 13 }[kind] || 33), P = [], N = [], T = [], C = [], I = [], v = new V3(), nn = new V3(), X = new V3(), Yv = new V3(), Z = new V3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ZZ = new V3(0, 0, 1);
  // 카드: 중심 p, 가로축 X·세로축 Yv (반길이 포함)
  const card = (p, nf, ao, bend = 0) => { const b = P.length / 3, m = bend ? 3 : 2; for (let k = 0; k < m; k++) for (const px of [-1, 1]) { const f = k / (m - 1), py = f * 2 - 1; v.copy(p).addScaledVector(X, px).addScaledVector(Yv, py); if (bend) { v.x += Z.x * -bend * f * f; v.y += Z.y * -bend * f * f; v.z += Z.z * -bend * f * f; } P.push(v.x, v.y, v.z); nf(v, px, py, nn); nn.normalize(); N.push(nn.x, nn.y, nn.z); T.push(px * 0.46 + 0.5, f * 0.92 + 0.04); const a = (typeof ao === 'function' ? ao(px, py) : ao) * (0.9 + r() * 0.2); C.push(a, a, a); } for (let k = 0; k < m - 1; k++) { const a = b + k * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
  const limb = (a, b, r0, r1, s, col) => { const d = new V3().subVectors(b, a).normalize(), u = Math.abs(d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), e1 = new V3().crossVectors(d, u).normalize(), e2 = new V3().crossVectors(d, e1), o = P.length / 3, c = new THREE.Color(col); for (let k = 0; k < 2; k++) for (let i = 0; i <= s; i++) { const t = i / s * PI2, w = k ? r1 : r0, p = k ? b : a, cx = Math.cos(t), sx = Math.sin(t); nn.set(0, 0, 0).addScaledVector(e1, cx).addScaledVector(e2, sx); P.push(p.x + nn.x * w, p.y + nn.y * w, p.z + nn.z * w); N.push(nn.x, nn.y, nn.z); T.push(2.5 / PX, 2.5 / dimY(kind)); const g = k ? 0.8 : 1; C.push(c.r * g, c.g * g, c.b * g); } for (let i = 0; i < s; i++) { const a0 = o + i, b0 = o + s + 1 + i; I.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); } };
  const V = (x, y, z) => new V3(x, y, z), L = LOBE[kind];
  if (L) {
    const sum = L.reduce((a, l) => a + l[3] * l[3], 0), cc = V(0, kind === 'bush' ? 0.3 : kind === 'cherry' ? 3.6 : 4.4, 0), R = kind === 'bush' ? 0.75 : kind === 'cherry' ? 2.4 : 2.3, y0 = Math.min(...L.map(l => l[1] - l[3])), y1 = Math.max(...L.map(l => l[1] + l[3])), sz = kind === 'bush' ? [0.24, 0.18] : kind === 'cherry' ? [0.40, 0.24] : [0.44, 0.28], sc = tier === 0 ? 1.5 : 1;
    L.forEach((l, j) => { const m = Math.max(2, Math.round(n * l[3] * l[3] / sum)); for (let i = 0; i < m; i++) { const u = clamp(1 - 2 * (i + 0.5) / m + (r() - 0.5) * 0.2, -1, 1), th = i * 2.39996 + j * 1.7, s = Math.sqrt(1 - u * u), rr = l[3] * (0.45 + 0.55 * Math.sqrt(r())), d = V(Math.cos(th) * s, u, Math.sin(th) * s), p = V(l[0] + d.x * rr, l[1] + d.y * rr * 0.84, l[2] + d.z * rr); let oc = 1; L.forEach((k, kk) => { if (kk === j) return; const e = Math.hypot(p.x - k[0], (p.y - k[1]) / 0.84, p.z - k[2]) / k[3]; if (e < 1) oc *= 0.62 + 0.38 * e; });
      nn.set(d.x + (r() - 0.5) * 1.3, d.y + (r() - 0.5) * 1.3, d.z + (r() - 0.5) * 1.3).normalize(); q.setFromUnitVectors(ZZ, nn); q2.setFromAxisAngle(ZZ, r() * PI2); q.multiply(q2); const h = (sz[0] + r() * sz[1]) * sc; X.set(h, 0, 0).applyQuaternion(q); Yv.set(0, h, 0).applyQuaternion(q);
      card(p, (w, a, b, o) => o.set((w.x - l[0]) / l[3] * 0.85 + (w.x - cc.x) / R * 0.5, (w.y - l[1]) / l[3] * 0.8 + (w.y - cc.y) / R * 0.4 + 0.22, (w.z - l[2]) / l[3] * 0.85 + (w.z - cc.z) / R * 0.5), clamp((0.50 + 0.55 * (p.y - y0) / (y1 - y0)) * oc * (0.72 + 0.36 * rr / l[3]), kind === 'cherry' ? 0.62 : 0.34, 1.06)); } });
    if (kind === 'broad') { const c = 0x6a5c4c, s = hi ? 8 : tier ? 6 : 4; limb(V(0, -0.3, 0), V(0, 0.45, 0), 0.30, 0.19, s, c); limb(V(0, 0.45, 0), V(0.04, 2.5, 0.02), 0.19, 0.13, s, c); L.slice(0, tier ? 7 : 3).forEach(l => limb(V(0.03, 2.35, 0.02), V(l[0] * 0.8, l[1] - l[3] * 0.25, l[2] * 0.8), 0.085, 0.03, tier ? 4 : 3, c)); }
    if (kind === 'cherry') { const c = 0x4e3e3a, s = hi ? 8 : tier ? 6 : 4; limb(V(0, -0.3, 0), V(0.02, 0.5, 0), 0.28, 0.18, s, c); limb(V(0.02, 0.5, 0), V(-0.05, 1.55, 0.04), 0.18, 0.14, s, c); L.slice(0, tier ? 9 : 5).forEach(l => { const m = V(l[0] * 0.5 - 0.02, 1.5 + (l[1] - 1.5) * 0.52, l[2] * 0.5); limb(V(-0.05, 1.5, 0.04), m, 0.08, 0.05, tier ? 5 : 3, c); limb(m, V(l[0] * 0.95, l[1] - 0.1, l[2] * 0.95), 0.05, 0.014, tier ? 4 : 3, c); }); }
  } else if (kind === 'pine') {
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, a = i * 2.39996 + (r() - 0.5) * 0.5, R = (Math.pow(1 - f, 0.82) * 2.0 + 0.13) * (0.80 + r() * 0.34), h = 1.05 + f * 7.05, dr = 0.12 + 0.42 * (1 - f) + (r() - 0.5) * 0.2, ro = (i & 1 ? 1 : -1) * (0.30 + r() * 0.55), ca = Math.cos(a), sa = Math.sin(a), al = V(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)), sd = V(-sa, 0, ca), up = new V3().crossVectors(sd, al), w = (0.20 + R * 0.25) * (tier ? 1 : 1.5); if (up.y < 0) up.negate(); X.copy(al).multiplyScalar(R * 0.52 + 0.04); Yv.copy(sd).multiplyScalar(Math.cos(ro) * w).addScaledVector(up, Math.sin(ro) * w); const p = V(ca * R * 0.5 * Math.cos(dr), h - Math.sin(dr) * R * 0.5, sa * R * 0.5 * Math.cos(dr)); card(p, (q9, a9, b9, o) => o.set(ca * (0.45 + 0.35 * a9) + sd.x * b9 * 0.35, 0.62, sa * (0.45 + 0.35 * a9) + sd.z * b9 * 0.35), a9 => (0.42 + 0.30 * (a9 + 1)) * (0.68 + 0.38 * f)); }
    for (let k = 0; k < 3; k++) { const a = k * 1.047; X.set(0, 0.5, 0); Yv.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2); card(V(0, 8.12, 0), (w, a9, b9, o) => o.set(Math.cos(a) * b9, 0.5, Math.sin(a) * b9), 1); } limb(V(0, -0.3, 0), V(0, 7.9, 0), 0.19, 0.03, hi ? 7 : 5, 0x5c4838);
  } else if (kind === 'palm') {
    const top = V(0.44, 8.35, 0); for (let i = 0; i < n; i++) { const a = i * 2.39996, up = 0.95 - (i / n) * 1.55, L0 = 1.75; Yv.set(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)); X.set(-Math.sin(a), 0, Math.cos(a)); Z.crossVectors(X, Yv); if (Z.y < 0) Z.negate(); const p = top.clone().addScaledVector(Yv, L0); Yv.multiplyScalar(L0); X.multiplyScalar(0.62); card(p, (w, a9, b9, o) => o.set((w.x - top.x) * 0.25 + Z.x, 0.5 + Z.y, (w.z - top.z) * 0.25 + Z.z), 0.75 + 0.3 * r(), 1.0 + (i / n) * 0.9); }
    let a = V(0, -0.3, 0); for (let k = 1; k <= 7; k++) { const b = V(0.009 * k * k, k * 1.19, 0); limb(a, b, 0.17 - k * 0.007, 0.155 - k * 0.007, hi ? 8 : 5, k % 2 ? 0x9a8a72 : 0x877864); a = b; }
  } else for (let i = 0; i < n; i++) { const a = i * 2.39996, f = (i + 0.5) / n, d = Math.sqrt(f) * 0.4, h = 0.42 + r() * 0.24; q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.9, r() * 6.28, (r() - 0.5) * 0.7)); X.set(h, 0, 0).applyQuaternion(q); Yv.set(0, h, 0).applyQuaternion(q); card(V(Math.cos(a) * d, 0.36 + r() * 0.12, Math.sin(a) * d), (w, a9, b9, o) => o.set(w.x, w.y * 0.8 + 0.3, w.z), 0.7 + 0.35 * r()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return geoC[key] = g;
}
// 그루마다 다른 모양 (3차원 나무와 그림판이 같은 식을 쓴다)
const DEF = k => (k === 'broad' || k === 'cherry' || k === 'bush' ? 'float a9=atan(transformed.z,transformed.x); transformed.xz*=1.+.13*sin(a9*2.+ph*3.)+.09*sin(a9*3.-ph*5.); transformed.y*=1.+.08*sin(ph*7.);' : '');
const LODF = '(.9+.2*fract(o_.x*.37+o_.y*.53))';
const ISTR = 'uv.x<.015&&uv.y<.03';
const BACK = c => `\n#if NUM_DIR_LIGHTS > 0\n { float bk_=max(dot(-NB_,directionalLights[0].direction),0.); float sh2_=1.;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1\n if(receiveShadow) sh2_=sunShadow();\n#endif\n reflectedLight.directDiffuse+=diffuseColor.rgb*${c}*directionalLights[0].color*bk_*sh2_; }\n#endif\n`;
const TRANS = k => (k === 'cherry' ? 'vec3(.30,.24,.26)' : k === 'pine' ? 'vec3(.12,.12,.05)' : 'vec3(.24,.24,.09)');
const leafMs = {};
function leafMat(kind, snow) {
  const low = isLow(), key = kind + (snow ? 's' : '') + low, m = mat({ map: leafTex(kind), alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.72, envMapIntensity: 1.15 }); m.shadowSide = THREE.DoubleSide; if (!low) { m.alphaToCoverage = true; m.defines = { ...m.defines, A2C: '' }; }
  const VB = wind => `#ifdef USE_INSTANCING\n { vec2 o_=instanceMatrix[3].xz; float ph=o_.x*.7+o_.y*.9; ${DEF(kind)} ${wind ? `transformed.xz+=vec2(sin(uTime*1.3+ph+position.y),cos(uTime*1.1+ph))*${kind === 'palm' ? '.05' : kind === 'bush' || kind === 'dry' ? '.12' : '.035'}*max(position.y-${kind === 'bush' || kind === 'dry' ? '.1' : '1.5'},0.)*.4;` : ''} ${kind === 'bush' || kind === 'dry' ? '' : `if(distance(o_,uLodP.xz)>uLodD*${LODF}) transformed=vec3(0.);`} }\n#endif`;
  hook(m, 'leaf' + key, {
    normal: 'normal=normalize(vNormal);', pars: NOISE + '\nuniform float uTime; varying float vTr;' + SNOWP, vpars: 'uniform float uTime; uniform vec3 uLodP; uniform float uLodD; varying float vTr;', vcolor: `vTr=${ISTR}?1.:0.; if(vTr>.5) vColor.xyz=color.xyz;`, vbegin: VB(true),
    // 멀리서 잎이 성겨지지 않게 밉 단계만큼 덮개를 키운다
    color: `if(vTr>.5){ diffuseColor=vec4(vColor.rgb*(.62+.6*vn_(vec2((vWPos.x+vWPos.z)*7.,vWPos.y*1.6))),1.); } else { vec2 mx=dFdx(vMapUv)*256., my=dFdy(vMapUv)*${dimY(kind)}.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(mx,mx),dot(my,my))))*${kind === 'cherry' ? '.09' : '.17'}; ${snow ? `vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); float sn=.10+.86*smoothstep(.62,1.02,wn.y+(vn_(vWPos.xz*2.6+vWPos.y*.7)-.5)*.95); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.88,.94),sn*.9);` : snowC(0.85)} }`,
    end: `{ vec3 NB_=normalize(vNormal); ${BACK(TRANS(kind))} }`.replace('{ vec3 NB_', 'if(vTr<.5){ vec3 NB_'),
  }, LODU);
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex(kind), alphaTest: 0.4, side: THREE.DoubleSide }); hook(d, 'leafd' + kind, { vpars: 'uniform vec3 uLodP; uniform float uLodD;', vbegin: VB(false) }, LODU); return [m, d];
}

// ───────── 먼 나무: 네 가지 모습을 색과 법선으로 구운 그림판 ─────────
const BOX = { broad: [6.9, 7.4], pine: [4.6, 8.9], cherry: [6.6, 6.0], palm: [7.4, 10.6], dry: [2.4, 1.6] }, ROW = ['broad', 'pine', 'cherry', 'palm'], NV = 4; let atlas = null;
function bake() {
  if (atlas) return atlas; const R = ctx.renderer, low = isLow(), t = low ? 96 : 160, W = t * NV, H = t * ROW.length, S = new THREE.Scene(), cam = new THREE.Camera(), U = [];
  const VS = k => `attribute vec3 color; uniform float ph; uniform float rot; uniform vec4 cell; varying vec2 vU; varying vec3 vN; varying vec3 vC; varying vec2 vQ; varying float vTr; void main(){ vec3 transformed=position; ${DEF(k)} float c=cos(rot), s=sin(rot); transformed.xz=mat2(c,s,-s,c)*transformed.xz; vN=normal; vN.xz=mat2(c,s,-s,c)*vN.xz; vU=uv; vC=color; vTr=${ISTR}?1.:0.; vQ=vec2(transformed.x/cell.z+.5,transformed.y/cell.w); gl_Position=vec4((cell.x+vQ.x)/${NV}.*2.-1.,(cell.y+vQ.y)/${ROW.length}.*2.-1.,-transformed.z*.1,1.); }`;
  const FS = 'uniform sampler2D map; uniform float mode; varying vec2 vU; varying vec3 vN; varying vec3 vC; varying vec2 vQ; varying float vTr; void main(){ if(min(vQ.x,vQ.y)<.01||max(vQ.x,vQ.y)>.99) discard; vec4 t=texture2D(map,vU); if(vTr<.5&&t.a<.42) discard; vec3 n=normalize(vN); if(n.z<0.) n.z*=-.3; n=normalize(n); gl_FragColor=mode>.5?vec4(n.xy*.5+.5,1.-vTr,1.):vec4(vTr>.5?vC*.85:t.rgb*vC,1.); }';
  const mode = { value: 0 }; ROW.forEach((k, j) => { const g = plantGeo(k, low ? 1 : 2); for (let v = 0; v < NV; v++) { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: VS(k), fragmentShader: FS, uniforms: { map: { value: leafTex(k) }, mode, ph: { value: v * 1.9 + 0.7 }, rot: { value: v * 1.57 + 0.4 }, cell: { value: new THREE.Vector4(v, j, BOX[k][0], BOX[k][1]) } } })); m.frustumCulled = false; S.add(m); U.push(m.material); } });
  const BG = [[0.20, 0.27, 0.10], [0.10, 0.17, 0.07], [0.86, 0.70, 0.75], [0.16, 0.24, 0.08]]; ROW.forEach((k, j) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: `uniform float j; void main(){ gl_Position=vec4(position.x,(j+position.y*.5+.5)/${ROW.length}.*2.-1.,.9,1.); }`, fragmentShader: 'uniform float mode; uniform vec3 c; void main(){ gl_FragColor=vec4(mode>.5?vec3(.5,.65,1.):c,0.); }', uniforms: { mode, j: { value: j }, c: { value: new V3(...BG[j]) } } })); m.frustumCulled = false; m.renderOrder = -1; S.add(m); U.push(m.material); });
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: low ? 0 : 4 }, A = new THREE.WebGLRenderTarget(W, H, { ...o, type: ctx.type }), B = new THREE.WebGLRenderTarget(W, H, o);
  const rt0 = R.getRenderTarget(), cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), sm = R.shadowMap.autoUpdate, ac = R.autoClear; R.shadowMap.autoUpdate = false; R.autoClear = true;
  R.setClearColor(0, 0); R.setRenderTarget(A); R.render(S, cam); mode.value = 1; R.setRenderTarget(B); R.render(S, cam);
  R.setRenderTarget(rt0); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = sm; R.autoClear = ac; U.forEach(m => m.dispose()); for (const T of [A, B]) { T.texture.userData.keep = true; T.texture.anisotropy = 2; } return atlas = { c: A.texture, n: B.texture };
}
let quadG = null, impM = null;
function impostorMat() {
  if (impM) return impM; const A = bake(), low = isLow(), m = mat({ map: A.c, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 1.1 }); if (!low) { m.alphaToCoverage = true; m.defines = { ...m.defines, A2C: '', A2CR: '' }; }
  const VP = 'attribute vec4 iA; uniform vec3 uLodP; uniform float uLodD; uniform vec3 uSunDir; varying vec2 vTc; varying vec2 vIm;', VB = d => `#ifdef USE_INSTANCING\n { vec2 o_=instanceMatrix[3].xz, tc=${d}; tc/=max(length(tc),.001); float h_=fract(o_.x*.37+o_.y*.53), fl=fract(h_*13.7)>.5?1.:-1.; transformed=vec3(tc.y*position.x*iA.x,position.y*iA.y,-tc.x*position.x*iA.x); if(mod(iA.w,2.)>.5&&distance(o_,uLodP.xz)<=uLodD*${LODF}) transformed=vec3(0.); vTc=tc; vIm=vec2(fl,iA.w>1.5?1.:0.); vMapUv=vec2((floor(fract(h_*7.13)*${NV}.)+.5+position.x*fl)/${NV}.,(iA.z+position.y)/${ROW.length}.); }\n#endif`;
  hook(m, 'imp' + low, { vpars: VP.replace('uniform vec3 uSunDir; ', '') + ' varying vec3 vTn;', vcolor: 'vTn=vColor.xyz; vColor.xyz=vec3(1.);', vbegin: VB('cameraPosition.xz-o_'), pars: NOISE + SNOWP + '\nvarying vec2 vTc; varying vec2 vIm; varying vec3 vTn; uniform sampler2D uImpN; vec3 iN_; float iL_;',
    color: `{ vec4 n4=texture2D(uImpN,vMapUv); iL_=n4.b; vec2 q=n4.rg*2.-1.; iN_=vec3(vTc.y,0.,-vTc.x)*q.x*vIm.x+vec3(0.,q.y,0.)+vec3(vTc.x,0.,vTc.y)*sqrt(max(.05,1.-dot(q,q))); diffuseColor.rgb*=mix(vec3(1.),vTn,iL_); ${low ? '' : 'diffuseColor.a=smoothstep(.10,.60,diffuseColor.a);'}
      float sn=max(vIm.y,uSnow*.85); if(sn>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.88,.94),sn*.9*(vIm.y>.5?.10+.86*smoothstep(.62,1.02,iN_.y+(vn_(vMapUv*vec2(64.,80.)+vWPos.xz*.1)-.5)*.95):smoothstep(.0,.55,iN_.y+(vn_(vMapUv*vec2(70.,90.)+vWPos.xz*.1)-.5)*.9))); }`,
    normal: 'normal=normalize((viewMatrix*vec4(iN_,0.)).xyz);', end: `{ vec3 NB_=normal; ${BACK('vec3(.20,.20,.09)*iL_')} }` }, { ...LODU, uImpN: { value: A.n } });
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: A.c, alphaTest: 0.4, side: THREE.DoubleSide }); hook(d, 'impd2', { vpars: VP, vbegin: VB('uSunDir.xz') }, LODU);
  quadG = new THREE.BufferGeometry(); quadG.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); quadG.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); quadG.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); quadG.setIndex([0, 1, 2, 0, 2, 3]); m.userData.keep = d.userData.keep = true; return impM = [m, d];
}
const D3 = { low: 46, mid: 82, high: 125 };
// 나무 심기. list: [{ x, y, z, s, k, near }] — near인 나무는 가까이 가면 입체가 된다
export function woods(scene, list, quality, { seed = 1, pal = PAL.summer, lod, cell = 84, fcell = 320, shadow = true } = {}) {
  if (!list.length) return; const r = rng(seed), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new V3(0, 1, 0), p = new V3(), sv = new V3(), col = new THREE.Color(), tier = quality === 'high' ? 2 : quality === 'mid' ? 1 : 0; LODU.uLodD.value = D3[quality] || 82;
  for (const t of list) { t.k = t.k | 0; t.sy = 0.88 + r() * 0.28; t.ry = r() * PI2; t.c = r.pick(palOf(t.k, pal)); t.v = 0.86 + r() * 0.3; }
  const group = (L, c, f) => { const G = new Map(); for (const t of L) { const k = f(t) + Math.floor(t.x / c) * 4096 + Math.floor(t.z / c) * 65536 * 64; let a = G.get(k); if (!a) G.set(k, a = []); a.push(t); } return G.values(); };
  // 가까이: 입체
  for (const A of group(list.filter(t => t.near || t.k === 5 || t.k === 6), cell, t => (t.k === 7 ? 0 : t.k))) {
    const k = A[0].k, kind = KIND[k], ms = leafMs[kind + (k === 4)] || (leafMs[kind + (k === 4)] = leafMat(kind, k === 4)), M = new THREE.InstancedMesh(plantGeo(kind, tier), ms[0], A.length); M.customDepthMaterial = ms[1];
    A.forEach((t, i) => { M.setMatrixAt(i, M4.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(UP, t.ry), sv.set(t.s, t.s * t.sy, t.s))); M.setColorAt(i, col.set(t.c).multiplyScalar(t.v)); }); M.castShadow = shadow; M.receiveShadow = true; M.name = k === 5 || k === 6 ? 'bush' : 'tree'; M.computeBoundingSphere(); scene.add(M); if (lod) lod.add(M, k === 5 || k === 6 ? (tier === 2 ? 120 : 85) : LODU.uLodD.value * 1.1);
  }
  // 멀리: 그림판
  const F = list.filter(t => t.k !== 5 && t.k !== 6); if (!F.length) return; const ms = impostorMat();
  for (const A of group(F, fcell, () => 0)) {
    const g = quadG.clone(), a = new Float32Array(A.length * 4), M = new THREE.InstancedMesh(g, ms[0], A.length), B = new THREE.Box3();
    A.forEach((t, i) => { const kind = KIND[t.k], b = BOX[kind]; a.set([b[0], b[1], ROW.indexOf(kind), (t.near ? 1 : 0) + (t.k === 4 ? 2 : 0)], i * 4); M.setMatrixAt(i, M4.compose(p.set(t.x, t.y, t.z), q.identity(), sv.set(t.s, t.s * t.sy, t.s))); M.setColorAt(i, col.set(t.c).multiplyScalar(t.v)); B.expandByPoint(p); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); M.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); M.boundingSphere.radius += 14; M.customDepthMaterial = ms[1]; M.castShadow = shadow && tier > 0; M.receiveShadow = false; M.name = 'forest'; scene.add(M);
  }
}

// ───────── 풀: 화면 가까운 구간만 그리는 잎 다발 ─────────
export const L_DETAIL = 3; // 거울·반사·환경맵에는 그리지 않는 층
let bladeG = null;
function blades(n) {
  if (bladeG) return bladeG; const r = rng(77), pos = [], nor = [], col = [], idx = [];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.016 + r() * 0.016, h = 0.6 + r() * 0.5, la = r() * 6.283, ln = 0.10 + r() * 0.34, c = Math.cos(a + 1), s = Math.sin(a + 1), b = pos.length / 3; pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + Math.cos(la) * ln, h, z + Math.sin(la) * ln); for (let k = 0; k < 3; k++) { nor.push(Math.cos(la) * 0.22, 0.97, Math.sin(la) * 0.22); const v = k === 2 ? 1.25 : 0.42; col.push(v, v, v); } idx.push(b, b + 1, b + 2); }
  const g = bladeG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// pts: Float32Array [x, y, z, 높이, 회전, 색] × n. 반환: { mesh, x, z, r }
export function grassPatch(root, pts, mat_) {
  const n = pts.length / 6; if (!n) return null; const src = bladeG, g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ['position', 'normal', 'color']) g.setAttribute(k, src.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(pts, 6); g.setAttribute('ofs', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('tnt', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.instanceCount = n;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < pts.length; i += 6) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
  const R = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), R); const M = new THREE.Mesh(g, mat_); M.layers.set(L_DETAIL); M.receiveShadow = true; M.name = 'blades'; M.matrixAutoUpdate = false; root.add(M); return { mesh: M, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: R };
}
export function grassMat(quality, color = 0x7c9a48, tip = 0xb9b868, far = 60, flower = 0) {
  blades(quality === 'high' ? 9 : 6); const c = new THREE.Color(color), t = new THREE.Color(tip), fl = new THREE.Color(flower || 0xffffff);
  return hook(mat({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 }), 'blade' + quality, {
    vpars: 'attribute vec4 ofs; attribute vec2 tnt; uniform float uTime; uniform float uFar; uniform vec3 uGc; uniform vec3 uGt; uniform vec3 uGf; varying float vTip;',
    vbegin: `{ float dc=distance(cameraPosition.xz,ofs.xz), k=smoothstep(uFar,uFar*.55,dc), c=cos(tnt.x), s=sin(tnt.x), y1=position.y; vec3 p=position; p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z)*(.55+ofs.w*1.6); p.y*=ofs.w; float w=sin(uTime*1.7+ofs.x*.35+ofs.z*.5)*.6+sin(uTime*4.1+ofs.z*1.3+tnt.x)*.22; p.x+=w*.22*y1*y1*ofs.w; p.z+=w*.12*y1*y1*ofs.w; transformed=p*k+ofs.xyz; vTip=y1; vColor.rgb*=mix(uGc,uGt,fract(tnt.y)*.8)*(.75+.5*fract(tnt.y*7.)); if(tnt.y>=1.&&y1>.5) vColor.rgb=uGf*(.8+.3*fract(tnt.y*3.)); }`,
    pars: NOISE + SNOWP, normal: 'normal=normalize(vNormal);', color: `{ vec2 g=vWPos.xz; diffuseColor.rgb*=.62+.72*(vn_(g*.011)*.38+vn_(g*.047+7.)*.30+vn_(g*.23+3.)*.32); if(uSnow>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),uSnow*.7); }`,
  }, { uFar: { value: far }, uGc: { value: c }, uGt: { value: t }, uGf: { value: fl } });
}

// ───────── 바위 ─────────
let rockG = null;
export function rocks(scene, list, quality, color = 0xb9ab98, seed = 5, snow = false, lod = null) {
  if (!list.length) return; const r = rng(seed);
  if (!rockG) rockG = [0, 1].map(v => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, q = new THREE.Vector3(), H = (x, y, z) => { const s = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7 + v * 9) * 43758.5; return s - Math.floor(s); }; for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const a = Math.max(Math.abs(q.x + 0.3 * q.y), Math.abs(q.y * 1.1), Math.abs(q.z - 0.25 * q.x)), k = 0.86 / Math.pow(a, 0.55) * (0.86 + 0.2 * H(q.x, q.y, q.z)); p.setXYZ(i, q.x * k, q.y * k * 0.72, q.z * k); } g.computeVertexNormals(); return g; });
  const T = TEX.rock(), m = hook(mat({ map: T.map, normalMap: isLow() ? null : T.normalMap, color, roughness: 0.95 }), 'rock' + (snow ? 1 : 0) + isLow(), { pars: NOISE + SNOWP, color: `{ vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); vec2 rv=abs(wn.y)>.6?vWPos.xz:abs(wn.x)>abs(wn.z)?vWPos.zy:vWPos.xy; diffuseColor.rgb=diffuse*texture2D(map,rv*.33).rgb*(.7+.6*vn_(vWPos.xz*.5)); ${snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.86,.92),smoothstep(.25,.6,wn.y+(vn_(vWPos.xz*1.7)-.5)*.5));' : snowC()} }` });
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(), cells = {}; list.forEach(t => { const a = Math.floor(t.x / 200), b = Math.floor(t.z / 200), k = a + ',' + b + ',' + ((a + b) & 1); (cells[k] = cells[k] || []).push(t); });
  for (const [k, A] of Object.entries(cells)) { const I = new THREE.InstancedMesh(rockG[+k.slice(-1)], m, A.length); A.forEach((t, i) => { e.set(r() * 0.5 - 0.25, r() * 6.28, r() * 0.5 - 0.25); q.setFromEuler(e); p.set(t.x, t.y, t.z); sv.set(t.s * r.range(0.8, 1.35), t.s * r.range(0.7, 1.2) * (t.h || 1), t.s * r.range(0.8, 1.25)); M4.compose(p, q, sv); I.setMatrixAt(i, M4); }); I.castShadow = I.receiveShadow = true; I.name = 'rock'; I.computeBoundingSphere(); scene.add(I); if (lod) lod.add(I, 520); }
}
