// 맵 두 곳: 등대항(울림쇠 작전)과 난투 마당(총싸움). 충돌 상자와 화면용 면을 같은 자료에서 만든다. (three.js 없이도 돌아감: 조명 굽기 도구와 함께 쓴다)
export const CELL = 2, COLS = 36, ROWS = 32;
export const W = COLS * CELL, D = ROWS * CELL;

const h2 = (a, b, s = 0) => { let n = (a * 374761393 + b * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// 지금 쓰는 맵의 자료. useMap(이름)이 통째로 갈아 끼운다
export let MAP = '', ZONES, PLACES, SPAWN, BUY_AREA, VIEW, POSTS, solids, blocks, props, lamps, navH, navPen;
let grid, bins, openY;
const G = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS ? 1 : grid[r * COLS + c]; // 1 = 건물, 0 = 바닥, 2 = 바다
const carve = (c0, r0, c1, r1, v = 0) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r * COLS + c] = v; };
export const cellAt = (x, z) => G(Math.floor(x / CELL), Math.floor(z / CELL));
export const placeAt = (x, z) => { for (const p of PLACES) if (x >= p[1] && x < p[3] && z >= p[2] && z < p[4]) return p[0]; return MAP === 'yard' ? '난투 마당' : '등대항'; };
// 시작 자리에서 가장 트인 쪽을 보게 한다
export function openYaw(side, x, z) { const k = side + ',' + x + ',' + z; if (openY.has(k)) return openY.get(k); const base = side ? Math.PI : 0; let bv = -9, by = base; for (let o = -75; o <= 75; o += 5) { let s = 0, n = 0; for (let c = -24; c <= 24; c += 6) { const a = base + (o + c) * Math.PI / 180, h = ray(x, 1.6, z, -Math.sin(a), 0, -Math.cos(a), 40), w = 1 - Math.abs(c) / 48; s += Math.min(h ? h.t : 40, 34) * w; n += w; } const v = s / n - Math.abs(o) * .03; if (v > bv) { bv = v; by = base + o * Math.PI / 180; } } openY.set(k, by); return by; }

/* ---------- 충돌체 만들기 ---------- */
const box = (x0, y0, z0, x1, y1, z1, mat, o = {}) => { const s = { x0, y0, z0, x1, y1, z1, mat, ...o }; solids.push(s); return s; };
const ramp = (x0, y0, z0, x1, y1, z1, dir, mat = 'stone') => { const s = { x0, y0, z0, x1, y1, z1, mat, dir }; solids.push(s); return s; };
const P = (t, x, y, z, o = {}) => props.push({ t, x, y, z, ...o }); // 화면 전용 모양 {t, x, y, z, ...}
const crate = (x, z, s = 1.2, h = s, y = 0, m = 'crate') => box(x - s / 2, y, z - s / 2, x + s / 2, y + h, z + s / 2, m, { thin: 1 });
const jar = (x, z, s = 1, y = 0) => { box(x - .38 * s, y, z - .38 * s, x + .38 * s, y + 1.05 * s, z + .38 * s, 'jar', { hidden: 1, thin: 1 }); P('jar', x, y, z, { s }); };
const barrel = (x, z, y = 0) => { box(x - .36, y, z - .36, x + .36, y + 1.0, z + .36, 'wood', { hidden: 1, thin: 1 }); P('barrel', x, y, z); };
const post = (x, z, h = 3, r = .16, y = 0, m = 'beam') => box(x - r, y, z - r, x + r, y + h, z + r, m, { thin: 1 });
// 건물 묶음: 4x4칸마다 모양과 높이가 달라져 여러 집처럼 보인다
const styleOf = (c, r) => { const a = Math.floor((c + 1) / 4), b = Math.floor((r + 2) / 4); return { k: Math.floor(h2(a, b, 7) * 4), h: 3.9 + Math.floor(h2(a, b, 11) * 4) * .65, id: a * 100 + b }; };
function build() {
  const done = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (done[r * COLS + c] || G(c, r) !== 1) continue;
    const st = styleOf(c, r); let c1 = c, r1 = r;
    const same = (cc, rr) => cc < COLS && rr < ROWS && G(cc, rr) === 1 && !done[rr * COLS + cc] && styleOf(cc, rr).id === st.id;
    while (same(c1 + 1, r)) c1++;
    for (;;) { let ok = true; for (let cc = c; cc <= c1; cc++) if (!same(cc, r1 + 1)) { ok = false; break; } if (!ok) break; r1++; }
    for (let rr = r; rr <= r1; rr++) for (let cc = c; cc <= c1; cc++) done[rr * COLS + cc] = 1;
    blocks.push({ x0: c * CELL, z0: r * CELL, x1: (c1 + 1) * CELL, z1: (r1 + 1) * CELL, h: st.h, k: st.k });
    solids.push({ x0: c * CELL, y0: -1, z0: r * CELL, x1: (c1 + 1) * CELL, y1: 14, z1: (r1 + 1) * CELL, mat: 'plaster', hidden: 1 });
  }
}

/* ---------- 등대항 ---------- */
const LAND = {};
LAND.village = () => {
carve(13, 1, 22, 4);      // 수비 시작
carve(4, 2, 12, 3); carve(5, 4, 7, 4);
carve(23, 2, 31, 3); carve(28, 4, 30, 4);
carve(2, 5, 10, 13);      // A 어판장
carve(25, 5, 33, 13);     // B 장독대
carve(17, 5, 18, 7);      // 가운데 위
carve(15, 8, 20, 16);     // 정자 마당
carve(16, 17, 19, 25);    // 가운데 골목
carve(11, 10, 14, 11);    // 그물 창고
carve(21, 12, 24, 13);    // 우물길
carve(3, 14, 6, 24);      // 방파제길 (A 진입로)
carve(7, 19, 15, 20);     // 샛골목
carve(28, 14, 31, 24);    // 돌담길 (B 진입로)
carve(20, 20, 27, 21);    // 빨래터 길
carve(12, 26, 23, 29);    // 공격 시작 (선착장)
carve(3, 25, 11, 27); carve(24, 25, 31, 27);
carve(0, 4, 1, 14, 2); carve(8, 30, 27, 31, 2);
ZONES = {
  A: { name: 'A', x0: 7, z0: 15, x1: 16, z1: 23, label: '어판장' },
  B: { name: 'B', x0: 56, z0: 13, x1: 65, z1: 20.6, label: '장독대' },
};
PLACES = [
  ['어판장', 4, 10, 22, 28], ['장독대', 50, 10, 68, 28], ['방파제길', 6, 28, 14, 50], ['돌담길', 56, 28, 64, 50],
  ['정자 마당', 30, 16, 42, 34], ['가운데 골목', 32, 34, 40, 52], ['그물 창고', 22, 20, 30, 24], ['우물길', 42, 24, 50, 28],
  ['샛골목', 14, 38, 32, 42], ['빨래터 길', 40, 40, 56, 44], ['선착장', 6, 50, 64, 60], ['등대 앞', 8, 2, 64, 16],
];
SPAWN = [
  [[36, 56], [32.5, 57.5], [39.5, 57.5], [29, 56], [43, 56]],
  [[36, 6.5], [33, 5], [39, 5], [30, 6.5], [42, 6.5]],
];
BUY_AREA = [{ x0: 24, z0: 52.2, x1: 48, z1: 60 }, { x0: 25.5, z0: 2, x1: 46.5, z1: 8.8 }];
VIEW = { x: 36, z: 32, k: 4 }; POSTS = null;
build();
// 바다 쪽 난간과 보이지 않는 벽
box(3.6, 0, 8, 4, 1.05, 30, 'stone'); box(-4, 0, 6, 3.6, 14, 30, 'stone', { hidden: 1, clip: 1 });
box(16, 0, 60, 56, .5, 60.4, 'stone'); box(16, 0, 60.4, 56, 14, 66, 'stone', { hidden: 1, clip: 1 });

/* A 어판장 */
box(18, 0, 10, 22, 2.3, 15, 'stone'); ramp(18, 0, 15, 20.2, 2.3, 21, '-z');           // 2층 평상과 계단
box(18, 2.3, 14.7, 18.0 + .12, 3.2, 14.8, 'beam', { thin: 1 });
box(18, 2.3, 10.4, 18.14, 3.25, 14.4, 'plank', { thin: 1 });
box(9.2, 0, 17.4, 13.4, 1.15, 18.8, 'plank', { thin: 1 });                              // 경매대
crate(12.4, 22.2, 1.5, 1.5); crate(13.7, 22.6, 1.1, 1.1); crate(12.3, 22.1, 1, .9, 1.5, 'fishbox');
crate(6.4, 12.6, 1.4, 1.4); crate(6.2, 14.0, 1.1, 1.1, 0, 'fishbox'); crate(6.5, 12.7, .9, .8, 1.4, 'fishbox');
crate(15.4, 13.2, 1.3, 1.9); barrel(16.8, 12.6); barrel(16.7, 13.5);
box(5.2, 0, 22.2, 8.2, 1.25, 24.2, 'net', { thin: 1 });                                 // 그물 더미
crate(14.8, 26.6, 1.3, 1.3); barrel(20.8, 26.9); barrel(19.9, 27.2);
for (const [x, z] of [[7.4, 15.6], [15.4, 15.6], [7.4, 20.6], [15.4, 20.6]]) post(x, z, 3.5, .15);
P('canopy', 11.4, 3.5, 18.1, { w: 9.4, d: 6.4, mat: 'canvasR' });                      // 어판장 천막
box(10.3, 0, 27.45, 14, 2.5, 28, 'stone');                                              // 진입로 좁히는 담

/* B 장독대: 1.2m 단 위에 설치 지점 */
box(55, 0, 12, 68, 1.1, 21.6, 'stone'); ramp(52.4, 0, 14.6, 55, 1.1, 17.4, '+x'); ramp(58.5, 0, 21.6, 61.5, 1.1, 24.6, '-z'); ramp(62.4, 0, 9.4, 65.2, 1.1, 12, '+z');
for (const [x, z, s] of [[57.2, 14.0, 1.05], [58.3, 13.4, .85], [57.0, 15.1, .8], [64.3, 18.4, 1.1], [65.3, 17.6, .9], [65.5, 18.9, 1.0], [63.3, 19.3, .75], [60.8, 13.2, .8], [66.6, 13.2, 1.1], [66.5, 14.4, .9]]) jar(x, z, s, 1.1);
crate(60.8, 17.0, 1.4, 1.35, 1.1); crate(62.1, 17.3, 1.0, .9, 1.1);
box(55.0, 1.1, 18.6, 55.35, 2.1, 21.6, 'stone'); box(61.6, 1.1, 21.25, 68, 2.0, 21.6, 'stone');
crate(52.0, 11.6, 1.4, 1.4); crate(52.2, 21.4, 1.3, 1.3); crate(53.4, 21.8, 1.1, 1.8);
box(64.2, 0, 24.4, 66.8, 1.3, 26.4, 'wood', { thin: 1, hidden: 1 }); P('cart', 65.5, 0, 25.4);
crate(55.2, 26.6, 1.3, 1.3); barrel(51.2, 26.9);
box(60.7, 0, 27.45, 64, 2.5, 28, 'stone');

/* 가운데: 정자 */
box(33, 0, 21.4, 39, .75, 26.6, 'stone'); ramp(34.6, 0, 26.6, 37.4, .75, 28.4, '-z'); ramp(34.6, 0, 19.6, 37.4, .75, 21.4, '+z');
for (const x of [33.4, 38.6]) for (const z of [21.8, 26.2]) post(x, z, 2.9, .17, .75, 'beamR');
box(33.2, .75, 23.2, 33.42, 1.55, 24.8, 'plank', { thin: 1 }); box(38.58, .75, 23.2, 38.8, 1.55, 24.8, 'plank', { thin: 1 });
box(33.58, .75, 23.84, 38.42, 2.95, 24.16, 'screen', { thin: 1 });                     // 병풍: 두 편 시작 자리가 서로 보이지 않게
P('pavilion', 36, 3.65, 24, { w: 8.2, d: 7.4 });
crate(31.3, 18.6, 1.6, 1.3); crate(31.25, 18.55, 1.45, 1.05, 1.3); crate(32.62, 27.45, 1.3, 1.25); crate(32.66, 27.45, 1.2, 1.0, 1.25); crate(39.42, 27.45, 1.3, 1.25); crate(39.36, 27.45, 1.2, 1.0, 1.25); crate(41.2, 31.0, 1.3, 1.3); barrel(31.0, 32.6); barrel(31.1, 31.7);
box(40.4, 0, 17.2, 41.9, 1.1, 18.7, 'stone', { hidden: 1 }); P('well', 41.15, 0, 17.95);
/* 골목 */
box(34.3, 0, 47.7, 37.7, 2.45, 48.2, 'stone');                                          // 가림담
crate(33.0, 38.6, 1.4, 1.3); crate(33.02, 38.58, 1.28, 1.0, 1.3); crate(38.9, 45.2, 1.4, 1.7); barrel(33.2, 47.8); crate(39.1, 36.2, 1.0, 1.0, 0, 'fishbox');
/* 창고 문틀, 우물길 문틀 */
for (const [x, z0, z1] of [[29.4, 20, 24], [22, 20, 24]]) { box(x, 0, z0, x + .5, 3, z0 + .75, 'stone'); box(x, 0, z1 - .75, x + .5, 3, z1, 'stone'); box(x, 2.6, z0, x + .5, 3, z1, 'beam'); }
P('ceiling', 26, 3.1, 22, { w: 7.4, d: 4 }); crate(25.2, 23.3, 1.2, 1.2); crate(26.3, 23.4, .9, .9, 0, 'fishbox');
box(42.2, 0, 24, 42.7, 2.8, 24.8, 'stone'); box(49.4, 0, 27.2, 49.9, 2.8, 28, 'stone'); crate(46, 27.3, 1.2, 1.2);
/* 진입로 */
crate(12.9, 34.2, 1.4, 1.4); crate(6.8, 38.8, 1.2, 1.2, 0, 'fishbox'); barrel(13.3, 45.9); barrel(13.4, 45.0); crate(7.0, 30.4, 1.3, 1.6);
box(6, 0, 47.2, 8.6, 1.2, 48.4, 'net', { thin: 1 });
box(8.7, 0, 37.4, 10.7, 2.3, 38.7, 'fishbox', { thin: 1 }); box(6, 0, 42.2, 8.2, 2.35, 42.7, 'stone');
box(56, 0, 33.0, 58.5, 2.35, 33.55, 'stone'); box(60.6, 0, 39.6, 64, 2.35, 40.15, 'stone'); crate(59.4, 36.4, 1.7, 1.35); crate(59.4, 36.42, 1.55, 1.0, 1.35); crate(63.1, 31.2, 1.3, 1.3); jar(56.8, 44.6, 1.1); jar(57.8, 45.2, .85); jar(56.7, 45.8, .8);
crate(20.6, 38.7, 1.1, 1.1); barrel(26.8, 41.3); crate(47.2, 43.3, 1.2, 1.2); barrel(52.8, 40.6);
/* 선착장 */
crate(25.4, 53.2, 1.5, 1.5); crate(26.7, 52.8, 1.1, 1.1); crate(46.6, 53.0, 1.4, 1.4); barrel(45.3, 52.7); barrel(18.2, 51.2); crate(52.6, 54.4, 1.2, 1.2, 0, 'fishbox');
/* 등대 앞 */
crate(27.2, 8.8, 1.3, 1.3); crate(45.0, 8.7, 1.3, 1.3); barrel(17.2, 4.8); crate(54.6, 7.0, 1.2, 1.2);

// 등불 (빛 굽기와 화면 불빛에 함께 쓴다)
lamps = [
  [36, 3.0, 22.7, .7], [36, 3.0, 25.3, .7], [26, 2.75, 22, 1.5], [34.1, 2.7, 15, .9], [32.25, 2.7, 42, 1], [39.75, 2.7, 34.6, 1], [22, 2.6, 38.25, 1], [47, 2.6, 40.25, 1.05], [46, 2.6, 24.25, .9],
  [13.75, 2.7, 36, .9], [56.25, 2.7, 36.8, 1], [63.75, 2.7, 46, .9], [30.25, 2.7, 13, .8], [59.8, 2.9, 10.25, 1], [21.75, 2.9, 24.8, .9], [11.4, 3.0, 18.1, .9], [44, 2.7, 50.25, .9], [20, 2.7, 50.25, .8], [36, 2.9, 2.25, .9], [18, 2.7, 7.75, .7], [56, 2.7, 7.75, .8],
].map(l => ({ x: l[0], y: l[1], z: l[2], p: l[3] }));
};
/* ---------- 난투 마당 ---------- */
// 총싸움 전용. 집 없이 네모난 마당 하나: 한가운데 소나무 화단, 양옆 낮은 돌, 상자 묶음 넷, 벽 쪽 상자 넷, 양 끝에 움푹한 시작 자리.
// 한가운데(36, 32)를 두고 반 바퀴 돌리면 똑같이 겹친다. u는 동쪽, v는 남쪽
LAND.yard = () => {
  carve(0, 0, 11, 31, 2); carve(12, 8, 23, 23); carve(16, 24, 19, 26); carve(16, 5, 19, 7);
  const both = f => { f(1); f(-1); }, B = (u0, u1, v0, v1, h, mat, o) => both(s => box(36 + (s > 0 ? u0 : -u1), 0, 32 + (s > 0 ? v0 : -v1), 36 + (s > 0 ? u1 : -u0), h, 32 + (s > 0 ? v1 : -v0), mat, o)), C = (u, v, w, h) => both(s => crate(36 + s * u, 32 + s * v, w, h));
  ZONES = {}; PLACES = [['소나무 화단', 32, 27, 40, 37], ['남쪽 시작 자리', 32, 48, 40, 54], ['북쪽 시작 자리', 32, 10, 40, 16], ['바닷가 쪽', 24, 26, 32, 38], ['돌담 쪽', 40, 26, 48, 38], ['남쪽 마당', 24, 37, 48, 48], ['북쪽 마당', 24, 16, 48, 27]];
  const S0 = [[0, 20.6], [-1.9, 20.6], [1.9, 20.6], [-1.9, 18.4], [1.9, 18.4]]; SPAWN = [S0.map(([u, v]) => [36 + u, 32 + v]), S0.map(([u, v]) => [36 - u, 32 - v])];
  BUY_AREA = [{ x0: 33.3, z0: 48.2, x1: 38.7, z1: 54 }, { x0: 33.3, z0: 10, x1: 38.7, z1: 15.8 }]; VIEW = { x: 36, z: 32, k: 5.6 };
  // 봇이 밟는 자리 [자리 u, v, 바라볼 u, v]: 왼쪽, 가운데, 오른쪽 (북쪽 편은 반 바퀴 돌려 쓴다)
  POSTS = [[[-9.4, 7.4, -8, 0], [-9.5, 2, -8, -8], [-8.6, -2.6, -4, -12], [-7.6, -8.4, 0, -16]], [[-2.6, 9, 2, 0], [3.6, 2.8, 4, -8], [4.4, -3.2, 0, -12], [.6, -9, 0, -16]], [[7.6, 10.6, 8, 0], [9.8, 6.7, 9, -8], [9.4, -2, 6, -12], [6.4, -9, 0, -16]]];
  build(); box(23.6, 0, 16, 24, .42, 48, 'stone'); box(18, 0, 14, 24, 14, 50, 'stone', { hidden: 1, clip: 1 });
  B(-4, -3, 16, 16.6, 3.2, 'stone'); B(3, 4, 16, 16.6, 3.2, 'stone'); // 시작 자리 어귀 기둥
  box(33.5, 0, 30.3, 38.5, 2.6, 33.7, 'stone');  // 한가운데 소나무 화단
  B(5.8, 8, -.8, .8, 1.15, 'stone');             // 양옆 낮은 돌
  C(3.8, 9.4, 1.9, 2.2); C(5.75, 10.2, 1.9, 1.25);   // 상자 묶음: 높은 것 하나, 낮은 것 하나
  C(-2.6, 7.2, 1.9, 2.2); C(-4.55, 6.4, 1.9, 1.25);
  C(11.1, 4.9, 1.8, 1.25); C(11.1, -9.7, 1.8, 2.2);   // 벽 쪽 상자
  lamps = [[47.75, 2.7, 39.5, 1], [47.75, 2.7, 24.5, 1], [29, 2.7, 47.75, 1], [43, 2.7, 47.75, 1], [29, 2.7, 16.25, 1], [43, 2.7, 16.25, 1], [36, 2.7, 53.75, 1], [36, 2.7, 10.25, 1]].map(l => ({ x: l[0], y: l[1], z: l[2], p: l[3] }));
};
/* ---------- 질의: 바닥 높이, 충돌, 광선 ---------- */
const GC = 4, GW = Math.ceil(W / GC) + 4, GD = Math.ceil(D / GC) + 4, OFF = 2;
const gi = v => Math.floor(v / GC) + OFF;
const hash = () => { bins = Array.from({ length: GW * GD }, () => []); for (const s of solids) for (let j = Math.max(0, gi(s.z0)); j <= Math.min(GD - 1, gi(s.z1 - 1e-6)); j++) for (let i = Math.max(0, gi(s.x0)); i <= Math.min(GW - 1, gi(s.x1 - 1e-6)); i++) bins[j * GW + i].push(s); };
const EMPTY = [];
const binAt = (i, j) => i < 0 || j < 0 || i >= GW || j >= GD ? EMPTY : bins[j * GW + i];

export function topAt(s, x, z) {
  if (!s.dir) return s.y1;
  let t; const cx = Math.min(Math.max(x, s.x0), s.x1), cz = Math.min(Math.max(z, s.z0), s.z1);
  if (s.dir === '+x') t = (cx - s.x0) / (s.x1 - s.x0); else if (s.dir === '-x') t = (s.x1 - cx) / (s.x1 - s.x0);
  else if (s.dir === '+z') t = (cz - s.z0) / (s.z1 - s.z0); else t = (s.z1 - cz) / (s.z1 - s.z0);
  return s.y0 + (s.y1 - s.y0) * t;
}
let stamp = 0;
function near(x0, z0, x1, z1, fn) {
  const st = ++stamp;
  for (let j = gi(z0); j <= gi(z1); j++) for (let i = gi(x0); i <= gi(x1); i++) for (const s of binAt(i, j)) { if (s._q === st) continue; s._q = st; if (s.x1 > x0 && s.x0 < x1 && s.z1 > z0 && s.z0 < z1) if (fn(s) === false) return; }
}
// 발밑 바닥 (y에서 step까지 올라설 수 있는 가장 높은 면)
export function groundAt(x, z, y, r = .3, step = .5) {
  let g = 0;
  near(x - r, z - r, x + r, z + r, s => {
    if (s.dir) { const t = Math.max(topAt(s, x - r, z - r), topAt(s, x + r, z + r)); if (t <= y + step + r * .6 && t > g) g = t; }
    else if (s.y1 <= y + step && s.y1 > g) g = s.y1;
  });
  return g;
}
export function blocked(x, z, y, h, r = .34, step = .5) {
  let hit = null;
  near(x - r, z - r, x + r, z + r, s => {
    if (s.y0 >= y + h) return;
    const t = s.dir ? Math.min(topAt(s, x - r, z - r), topAt(s, x + r, z + r)) : s.y1;
    if (t > y + step) { hit = s; return false; }
  });
  return hit;
}
export function ceilAt(x, z, y, r = .3) { let c = 99; near(x - r, z - r, x + r, z + r, s => { if (s.y0 >= y && s.y0 < c) c = s.y0; }); return c; }

// 광선: 가장 가까운 충돌 {t, n, s}. skip으로 특정 상자를 통과한다
const _h = { t: 0, nx: 0, ny: 0, nz: 0, s: null };
export function ray(ox, oy, oz, dx, dy, dz, max = 200, skip = null) {
  let best = max, bs = null, nx = 0, ny = 0, nz = 0; const st = ++stamp;
  if (dy < -1e-6) { const t = -oy / dy; if (t >= 0 && t < best) { const x = ox + dx * t, z = oz + dz * t; if (cellAt(x, z) === 0 || true) { best = t; bs = FLOOR; ny = 1; nx = nz = 0; } } }
  let i = gi(ox), j = gi(oz); const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const ix = Math.abs(dx) > 1e-9 ? 1 / dx : 1e18, iz = Math.abs(dz) > 1e-9 ? 1 / dz : 1e18, iy = Math.abs(dy) > 1e-9 ? 1 / dy : 1e18;
  let tx = Math.abs(dx) > 1e-9 ? (((i - OFF + (sx > 0 ? 1 : 0)) * GC) - ox) * ix : 1e18, tz = Math.abs(dz) > 1e-9 ? (((j - OFF + (sz > 0 ? 1 : 0)) * GC) - oz) * iz : 1e18;
  const ddx = Math.abs(GC * ix), ddz = Math.abs(GC * iz); let te = 0;
  for (let k = 0; k < 80 && te <= best; k++) {
    if (i >= 0 && j >= 0 && i < GW && j < GD) for (const s of bins[j * GW + i]) {
      if (s._q === st) continue; s._q = st; if (s === skip || s.clip) continue;
      let t0 = 0, t1 = best, ax = 0, sg = 0;
      let a = (s.x0 - ox) * ix, b = (s.x1 - ox) * ix; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 1; sg = -sx; } if (b < t1) t1 = b; if (t0 > t1) continue;
      a = (s.z0 - oz) * iz; b = (s.z1 - oz) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 3; sg = -sz; } if (b < t1) t1 = b; if (t0 > t1) continue;
      a = (s.y0 - oy) * iy; b = (s.y1 - oy) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; ax = 2; sg = dy > 0 ? -1 : 1; } if (b < t1) t1 = b; if (t0 > t1) continue;
      if (s.dir) { // 경사면: 위쪽을 잘라 낸다
        const fh = t => oy + dy * t - topAt(s, ox + dx * t, oz + dz * t); const f0 = fh(t0);
        if (f0 > 1e-4) { const f1 = fh(t1); if (f1 >= 0) continue; const t = t0 + (t1 - t0) * f0 / (f0 - f1); if (t < best && t > 1e-4) { best = t; bs = s; const L = (s.dir[1] === 'x' ? s.x1 - s.x0 : s.z1 - s.z0), H = s.y1 - s.y0, m = Math.hypot(L, H), q = (s.dir[0] === '+' ? -1 : 1) * H / m; nx = s.dir[1] === 'x' ? q : 0; nz = s.dir[1] === 'z' ? q : 0; ny = L / m; } continue; }
      }
      if (t0 > 1e-5 && t0 < best) { best = t0; bs = s; nx = ax === 1 ? sg : 0; ny = ax === 2 ? sg : 0; nz = ax === 3 ? sg : 0; }
    }
    if (tx < tz) { te = tx; tx += ddx; i += sx; } else { te = tz; tz += ddz; j += sz; }
  }
  if (!bs) return null;
  _h.t = best; _h.nx = nx; _h.ny = ny; _h.nz = nz; _h.s = bs; return _h;
}
export const FLOOR = { mat: 'flag', floor: 1 };
export function clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (l < .01) return true; const h = ray(ax, ay, az, dx / l, dy / l, dz / l, l - .02); return !h; }

/* ---------- 길찾기 ---------- */
export const NW = W, ND = D;
function survey() {
  navH = new Float32Array(NW * ND).fill(-1); navPen = new Float32Array(NW * ND);
  const seen = new Uint8Array(NW * ND), q = [];
  const put = (i, j, y) => { const k = j * NW + i; if (i < 0 || j < 0 || i >= NW || j >= ND || seen[k]) return; if (cellAt(i + .5, j + .5) !== 0) return; const g = groundAt(i + .5, j + .5, y, .3, .55); if (blocked(i + .5, j + .5, g, 1.75, .33, .5)) return; if (Math.abs(g - y) > .8) return; seen[k] = 1; navH[k] = g; q.push(i, j); };
  for (const s of SPAWN) put(Math.floor(s[0][0]), Math.floor(s[0][1]), 0);
  for (let n = 0; n < q.length; n += 2) { const i = q[n], j = q[n + 1], y = navH[j * NW + i]; put(i + 1, j, y); put(i - 1, j, y); put(i, j + 1, y); put(i, j - 1, y); }
  for (let j = 0; j < ND; j++) for (let i = 0; i < NW; i++) { if (navH[j * NW + i] < 0) continue; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= NW || z >= ND || navH[z * NW + x] < 0) n++; } navPen[j * NW + i] = n * .22; }
}
export function nearNav(x, z) { let bi = -1, bd = 1e9; const ci = Math.floor(x), cj = Math.floor(z); for (let r = 0; r < 6 && bi < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (i < 0 || j < 0 || i >= NW || j >= ND || navH[j * NW + i] < 0) continue; const d = (i + .5 - x) ** 2 + (j + .5 - z) ** 2; if (d < bd) { bd = d; bi = j * NW + i; } } return bi; }
const gS = new Float32Array(NW * ND), from = new Int32Array(NW * ND), tag = new Int32Array(NW * ND); let run = 0;
export function findPath(x0, z0, x1, z1, extra) {
  const s = nearNav(x0, z0), e = nearNav(x1, z1); if (s < 0 || e < 0) return null; const id = ++run;
  const hx = e % NW, hz = (e / NW) | 0, heap = [], pr = [];
  const push = (n, p) => { let i = heap.length; heap.push(n); pr.push(p); while (i) { const q = (i - 1) >> 1; if (pr[q] <= p) break; heap[i] = heap[q]; pr[i] = pr[q]; i = q; } heap[i] = n; pr[i] = p; };
  const pop = () => { const n = heap[0], l = heap.pop(), lp = pr.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && pr[c + 1] < pr[c]) c++; if (pr[c] >= lp) break; heap[i] = heap[c]; pr[i] = pr[c]; i = c; } heap[i] = l; pr[i] = lp; } return n; };
  gS[s] = 0; tag[s] = id; from[s] = -1; push(s, 0); let ok = false;
  while (heap.length) {
    const n = pop(); if (n === e) { ok = true; break; } const i = n % NW, j = (n / NW) | 0, y = navH[n];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= NW || z >= ND) continue; const m = z * NW + x, my = navH[m]; if (my < 0 || Math.abs(my - y) > .55) continue;
      if (a && b && (navH[j * NW + x] < 0 || navH[z * NW + i] < 0 || Math.abs(navH[j * NW + x] - y) > .55 || Math.abs(navH[z * NW + i] - y) > .55)) continue;
      const g = gS[n] + (a && b ? 1.414 : 1) * (1 + navPen[m]) + (extra ? extra(x, z) : 0);
      if (tag[m] !== id || g < gS[m]) { tag[m] = id; gS[m] = g; from[m] = n; push(m, g + Math.hypot(x - hx, z - hz)); }
    }
  }
  if (!ok) return null;
  const raw = []; for (let n = e; n >= 0; n = from[n]) raw.push(n); raw.reverse();
  const out = []; let a = 0;
  while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 14); while (b > a + 1 && !walkable(raw[a], raw[b])) b--; out.push([raw[b] % NW + .5, ((raw[b] / NW) | 0) + .5]); a = b; }
  if (out.length) { const l = out[out.length - 1]; if (Math.hypot(l[0] - x1, l[1] - z1) < .8) { l[0] = x1; l[1] = z1; } }
  return out;
}
function walkable(a, b) { const x0 = a % NW, z0 = (a / NW) | 0, x1 = b % NW, z1 = (b / NW) | 0, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2.5); let py = navH[a]; for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; for (const ox of [.2, .8]) for (const oz of [.2, .8]) { const m = Math.floor(z + oz) * NW + Math.floor(x + ox); if (navH[m] < 0 || Math.abs(navH[m] - py) > .6) return false; } py = navH[Math.floor(z + .5) * NW + Math.floor(x + .5)]; } return true; }
/* ---------- 맵 갈아 끼우기 ---------- */
const made = {};
export function useMap(n) {
  if (n === MAP) return; MAP = n; const m = made[n]; if (m) { ({ grid, bins, openY, ZONES, PLACES, SPAWN, BUY_AREA, VIEW, POSTS, solids, blocks, props, lamps, navH, navPen } = m); return; }
  grid = new Uint8Array(COLS * ROWS).fill(1); solids = []; blocks = []; props = []; openY = new Map(); LAND[n](); hash(); survey(); made[n] = { grid, bins, openY, ZONES, PLACES, SPAWN, BUY_AREA, VIEW, POSTS, solids, blocks, props, lamps, navH, navPen };
}
useMap('village');
export { G, h2, styleOf };
