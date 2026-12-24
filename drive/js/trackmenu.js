// 서킷 선택 화면과 미니맵에 쓰는 지도: 모양 계산, 작은 그림, 코너 이름을 적은 큰 지도
import { centreline, cornersOf, marksOf } from './track.js';

const shapes = {}, thumbs = {};
// 중심선, 코너 자리, 고저차, 지도 방향 (한 번만 계산)
export function shape(D) {
  if (shapes[D.id]) return shapes[D.id]; const o = centreline(D), { C, names } = cornersOf(o, D), marks = marksOf(o, C, names); let a = 1e9, b = -1e9, c = 1e9, d = -1e9, lo = 1e9, hi = -1e9;
  for (let i = 0; i < o.N; i++) { a = Math.min(a, o.x[i]); b = Math.max(b, o.x[i]); c = Math.min(c, o.z[i]); d = Math.max(d, o.z[i]); lo = Math.min(lo, o.y[i]); hi = Math.max(hi, o.y[i]); }
  // 세로로 긴 코스는 옆으로 눕혀 크게 보여 준다 (출발선이 아래로 오는 쪽)
  const turn = d - c > (b - a) * 1.2 ? (o.x[0] < (a + b) / 2 ? 1 : -1) : 0;
  return shapes[D.id] = { o, marks, nC: marks.length, rise: hi - lo, turn, box: [a, b, c, d] };
}
// 세계 좌표 → 지도 좌표 (북쪽이 위, turn이면 90도 돌림)
export function mapper(o, turn, box, W, H, mx, my) {
  const [a, b, c, d] = box, w = turn ? d - c : b - a, h = turn ? b - a : d - c, k = Math.min((W - mx * 2) / w, (H - my * 2) / h), x0 = (a + b) / 2, z0 = (c + d) / 2;
  return turn ? (x, z) => [W / 2 + (z - z0) * k * turn, H / 2 - (x - x0) * k * turn] : (x, z) => [W / 2 - (x - x0) * k, H / 2 - (z - z0) * k];
}
function road(g, o, f, st, styles) {
  g.lineJoin = 'round'; g.lineCap = 'round'; for (const [w, col] of styles) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); for (let i = 0; i < o.N; i += st) { const p = f(o.x[i], o.z[i]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.closePath(); g.stroke(); }
}
// 미니맵 바탕
export function mapBase(T, W = 200, H = 150) {
  const { o } = T, s = shape(T.D), f = mapper(o, s.turn, s.box, W, H, 12, 12), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); road(g, o, f, 2, [[9, 'rgba(0,0,0,.55)'], [4.5, '#f2f4f6']]);
  const p = f(o.x[0], o.z[0]), q = f(o.x[2], o.z[2]), an = Math.atan2(q[1] - p[1], q[0] - p[0]); g.save(); g.translate(p[0], p[1]); g.rotate(an); g.fillStyle = '#ff4334'; g.fillRect(-2, -6, 4, 12); g.restore(); return { canvas: c, f };
}
// 목록에 쓰는 작은 그림: 한 프레임에 하나씩 그려 화면이 바로 열리게 한다
const queue = []; let busy = false;
function drain() { const j = queue.shift(); if (!j) { busy = false; return; } j(); setTimeout(drain, 0); }
export function thumb(D, done) {
  let c = thumbs[D.id]; if (!c) { c = thumbs[D.id] = document.createElement('canvas'); c.width = 220; c.height = 112; }
  if (c.ok) { done(shape(D)); return c; }
  queue.push(() => { const s = shape(D); if (!c.ok) { const g = c.getContext('2d'), f = mapper(s.o, s.turn, s.box, 220, 112, 14, 11); road(g, s.o, f, 2, [[4.6, '#eef2f6']]); const p = f(s.o.x[0], s.o.z[0]); g.fillStyle = '#ff4334'; g.beginPath(); g.arc(p[0], p[1], 5.5, 0, 6.3); g.fill(); c.ok = true; } done(s); });
  if (!busy) { busy = true; setTimeout(drain, 0); } return c;
}
// 큰 지도: 출발선과 방향, 코너 번호, 이름난 코너 이름. 글자는 노선과 겹치지 않는 자리를 찾아 놓는다
export function drawBig(cv, D) {
  const { o, marks, turn, box } = shape(D), W = cv.width, H = cv.height, k = W / 304, g = cv.getContext('2d'), f = mapper(o, turn, box, W, H, (D.key ? 40 : 18) * k, (D.key ? 15 : 13) * k), P = []; g.clearRect(0, 0, W, H); for (let i = 0; i < o.N; i += 2) P.push(f(o.x[i], o.z[i]));
  road(g, o, f, 2, [[7 * k, 'rgba(0,0,0,.5)'], [3.6 * k, '#eef2f6']]);
  { const p = P[0], q = P[2], a = Math.atan2(q[1] - p[1], q[0] - p[0]); g.save(); g.translate(p[0], p[1]); g.rotate(a); g.fillStyle = '#ff4334'; g.fillRect(-1.5 * k, -6 * k, 3 * k, 12 * k); g.beginPath(); g.moveTo(15 * k, 0); g.lineTo(7 * k, -4.4 * k); g.lineTo(7 * k, 4.4 * k); g.closePath(); g.fill(); g.restore(); }
  const put = [], start = P[0], cost = r => { let c = r[0] < 2 * k || r[1] < 2 * k || r[2] > W - 2 * k || r[3] > H - 2 * k ? 1000 : 0; for (const q of put) if (r[0] < q[2] + 3 * k && r[2] > q[0] - 3 * k && r[1] < q[3] + 1.5 * k && r[3] > q[1] - 1.5 * k) c += 400; for (const p of P) if (p[0] > r[0] - 4 * k && p[0] < r[2] + 4 * k && p[1] > r[1] - 4 * k && p[1] < r[3] + 4 * k) c += 24; if (Math.hypot(start[0] - (r[0] + r[2]) / 2, start[1] - (r[1] + r[3]) / 2) < 14 * k) c += 60; return c; };
  const label = (m, txt, size, font, col, far, max) => {
    const N = o.N, at = d => f(o.x[(m.i + d + N) % N], o.z[(m.i + d + N) % N]), p = at(0), a = at(-8), b = at(8); let ux = p[0] * 2 - a[0] - b[0], uy = p[1] * 2 - a[1] - b[1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    g.font = `${font} ${size * k}px "Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif`; const w = g.measureText(txt).width, h = size * k; let bc = 1e9, R = null, D0 = 0;
    for (const d of far) for (let q = 0; q < 24; q++) { const t = q / 24 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), x = p[0] + c * (d * k + w / 2), y = p[1] + s * (d * k + h / 2), r = [x - w / 2, y - h / 2, x + w / 2, y + h / 2], e = cost(r) + d * 1.4 - (c * ux + s * uy) * 9; if (e < bc) { bc = e; R = r; D0 = d; } }
    if (bc > max) return; put.push(R); const x = (R[0] + R[2]) / 2, y = (R[1] + R[3]) / 2;
    if (D0 > 13) { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = k; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(Math.max(R[0], Math.min(R[2], p[0])), Math.max(R[1], Math.min(R[3], p[1]))); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * k; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,22,30,.9)'; g.strokeText(txt, x, y + 0.5 * k); g.fillStyle = col; g.fillText(txt, x, y + 0.5 * k);
  };
  const key = D.key || []; for (const m of marks) if (key.includes(m.no)) label(m, m.t, 9.5, 700, '#ffffff', [6, 10, 15, 21, 28, 36], 380);
  for (const m of marks) if (!key.includes(m.no)) label(m, String(m.no), 7.5, 600, '#9fb4c8', [5, 8], 40);
}
