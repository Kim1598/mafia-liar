// 맵 다섯 곳: 등대항(울림쇠 작전), 난투 마당(총싸움), 그리고 두 방식 모두 되는 물때 수문·오일장·소금 둑길. 충돌 상자와 화면용 면을 같은 자료에서 만든다. (three.js 없이도 돌아감: 조명 굽기 도구와 함께 쓴다)
export const CELL = 2, COLS = 36, ROWS = 32;
export const W = COLS * CELL, D = ROWS * CELL;

const h2 = (a, b, s = 0) => { let n = (a * 374761393 + b * 668265263 + s * 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

// 지금 쓰는 맵의 자료. useMap(이름)이 통째로 갈아 끼운다
export let MAP = '', ZONES, PLACES, SPAWN, BUY_AREA, POSTS, AI, GATES, DECOR, solids, blocks, props, lamps, navH, navPen;
let grid, bins, openY;
const G = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS ? 1 : grid[r * COLS + c]; // 1 = 건물, 0 = 바닥, 2 = 바다
const carve = (c0, r0, c1, r1, v = 0) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r * COLS + c] = v; };
export const cellAt = (x, z) => G(Math.floor(x / CELL), Math.floor(z / CELL));
export const placeAt = (x, z) => { for (const p of PLACES) if (x >= p[1] && x < p[3] && z >= p[2] && z < p[4]) return p[0]; return NAMES[MAP]; };
export const NAMES = { village: '등대항', yard: '난투 마당', sluice: '물때 수문', market: '오일장', salt: '소금 둑길' };
export const MAPS = { gun: ['yard', 'sluice', 'market', 'salt'], plan: ['village', 'sluice', 'market', 'salt'] }; // 방식마다 고를 수 있는 맵
// 시작 자리에서 가장 트인 쪽을 보게 한다
export function openYaw(side, x, z) { const k = side + ',' + x + ',' + z; if (openY.has(k)) return openY.get(k); const base = side ? Math.PI : 0; let bv = -9, by = base; for (let o = -75; o <= 75; o += 5) { let s = 0, n = 0; for (let c = -24; c <= 24; c += 6) { const a = base + (o + c) * Math.PI / 180, h = ray(x, 1.6, z, -Math.sin(a), 0, -Math.cos(a), 40), w = 1 - Math.abs(c) / 48; s += Math.min(h ? h.t : 40, 34) * w; n += w; } const v = s / n - Math.abs(o) * .03; if (v > bv) { bv = v; by = base + o * Math.PI / 180; } } openY.set(k, by); return by; }

/* ---------- 충돌체 만들기 ---------- */
const box = (x0, y0, z0, x1, y1, z1, mat, o = {}) => { const s = { x0, y0, z0, x1, y1, z1, mat, ...o }; solids.push(s); return s; };
const ramp = (x0, y0, z0, x1, y1, z1, dir, mat = 'stone') => { const s = { x0, y0, z0, x1, y1, z1, mat, dir }; solids.push(s); return s; };
const P = (t, x, y, z, o = {}) => props.push({ t, x, y, z, ...o }); // 화면 전용 모양 {t, x, y, z, ...}
const crate = (x, z, s = 1.2, h = s, y = 0, m = 'crate') => box(x - s / 2, y, z - s / 2, x + s / 2, y + h, z + s / 2, m, { thin: 1 });
const jar = (x, z, s = 1, y = 0) => { box(x - .38 * s, y, z - .38 * s, x + .38 * s, y + 1.05 * s, z + .38 * s, 'jar', { hidden: 1, thin: 1 }); P('jar', x, y, z, { s }); };
const barrel = (x, z, y = 0) => { box(x - .36, y, z - .36, x + .36, y + 1.0, z + .36, 'wood', { hidden: 1, thin: 1 }); P('barrel', x, y, z); };
const well = (x, z) => { box(x - .75, 0, z - .75, x + .75, 1.1, z + .75, 'stone', { hidden: 1 }); P('well', x, 0, z); };
const cart = (x, z) => { box(x - 1.24, 0, z - .78, x + 1.24, 1.25, z + .78, 'wood', { thin: 1, hidden: 1 }); P('cart', x + .28, 0, z); };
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
POSTS = null;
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
crate(6.4, 12.6, 1.4, 1.4); crate(6.25, 13.85, 1.1, 1.1, 0, 'fishbox'); crate(6.5, 12.7, .9, .8, 1.4, 'fishbox');
crate(15.4, 13.2, 1.3, 1.9); barrel(15.11, 12.19); barrel(15.83, 12.19);
box(5.2, 0, 22.2, 8.2, 1.25, 24.2, 'net', { thin: 1 });                                 // 그물 더미
crate(14.65, 27.35, 1.3, 1.3); barrel(21.64, 27.64); barrel(20.92, 27.64);
for (const [x, z] of [[7.4, 15.6], [15.4, 15.6], [7.4, 20.6], [15.4, 20.6]]) post(x, z, 3.5, .15);
P('canopy', 11.4, 3.5, 18.1, { w: 9.4, d: 6.4, mat: 'canvasR' });                      // 어판장 천막
box(10.3, 0, 27.45, 14, 2.5, 28, 'stone');                                              // 진입로 좁히는 담

/* B 장독대: 1.2m 단 위에 설치 지점 */
box(55, 0, 12, 68, 1.1, 21.6, 'stone'); ramp(52.4, 0, 14.6, 55, 1.1, 17.4, '+x'); ramp(58.5, 0, 21.6, 61.5, 1.1, 24.6, '-z'); ramp(62.4, 0, 10, 65.4, 1.1, 12, '+x'); box(65.4, 0, 10, 68, 1.1, 12, 'stone'); // 북쪽 골목 계단은 벽을 따라 오른다
for (const [x, z, s] of [[57.2, 14.0, 1.05], [57.92, 13.92, .85], [57.1, 14.7, .8], [64.6, 18.4, 1.1], [65.36, 17.68, .9], [65.4, 18.4, 1.0], [63.9, 18.53, .75], [60.8, 13.2, .8], [67.58, 13.2, 1.1], [67.66, 13.96, .9]]) jar(x, z, s, 1.1);
crate(60.8, 17.0, 1.4, 1.35, 1.1); crate(62.0, 17.2, 1.0, .9, 1.1);
box(55.0, 1.1, 18.6, 55.35, 2.1, 21.6, 'stone'); box(61.6, 1.1, 21.25, 68, 2.0, 21.6, 'stone');
crate(52.0, 10.7, 1.4, 1.4); crate(52.1, 21.4, 1.3, 1.3); crate(53.3, 21.8, 1.1, 1.8);
cart(65.5, 25.3);
crate(55.2, 27.35, 1.3, 1.3); barrel(50.26, 27.64);
box(60.7, 0, 27.45, 64, 2.5, 28, 'stone');

/* 가운데: 정자 */
box(33, 0, 21.4, 39, .75, 26.6, 'stone'); ramp(34.6, 0, 26.6, 37.4, .75, 28.4, '-z'); ramp(34.6, 0, 19.6, 37.4, .75, 21.4, '+z');
for (const x of [33.4, 38.6]) for (const z of [21.8, 26.2]) post(x, z, 2.9, .17, .75, 'beamR');
box(33.2, .75, 23.2, 33.42, 1.55, 24.8, 'plank', { thin: 1 }); box(38.58, .75, 23.2, 38.8, 1.55, 24.8, 'plank', { thin: 1 });
box(33.42, .75, 23.84, 38.58, 2.95, 24.16, 'screen', { thin: 1 });                     // 병풍: 두 편 시작 자리가 서로 보이지 않게
P('pavilion', 36, 3.65, 24, { w: 8.2, d: 7.4 });
crate(30.8, 18.6, 1.6, 1.3); crate(30.725, 18.55, 1.45, 1.05, 1.3); crate(32.62, 27.25, 1.3, 1.25); crate(32.66, 27.2, 1.2, 1.0, 1.25); crate(39.38, 27.25, 1.3, 1.25); crate(39.34, 27.2, 1.2, 1.0, 1.25); crate(41.35, 31.0, 1.3, 1.3); barrel(30.36, 33.64); barrel(30.36, 32.92);
well(40.02, 17.95);
/* 골목 */
box(34.3, 0, 47.7, 37.7, 2.45, 48.2, 'stone');                                          // 가림담
crate(32.7, 37.3, 1.4, 1.3); crate(32.64, 37.3, 1.28, 1.0, 1.3); crate(39.3, 45.2, 1.4, 1.7); barrel(32.36, 47.8); crate(39.5, 36.2, 1.0, 1.0, 0, 'fishbox');
/* 창고 문틀, 우물길 문틀 */
for (const [x, z0, z1] of [[29.4, 20, 24], [22, 20, 24]]) { box(x, 0, z0, x + .5, 3, z0 + .75, 'stone'); box(x, 0, z1 - .75, x + .5, 3, z1, 'stone'); box(x, 2.6, z0, x + .5, 3, z1, 'beam'); }
P('ceiling', 26, 3.1, 22, { w: 7.4, d: 4 }); crate(25.2, 23.4, 1.2, 1.2); crate(26.25, 23.55, .9, .9, 0, 'fishbox');
box(42.2, 0, 24, 42.7, 2.8, 24.8, 'stone'); box(49.4, 0, 27.2, 49.9, 2.8, 28, 'stone'); crate(46, 27.4, 1.2, 1.2);
/* 진입로 */
crate(13.3, 34.2, 1.4, 1.4); crate(6.6, 38.8, 1.2, 1.2, 0, 'fishbox'); barrel(13.64, 45.9); barrel(13.64, 45.18); crate(6.65, 30.4, 1.3, 1.6);
box(6, 0, 47.2, 8.6, 1.2, 48.4, 'net', { thin: 1 });
box(8.7, 0, 37.4, 10.7, 2.3, 38.7, 'fishbox', { thin: 1 }); box(6, 0, 42.2, 8.2, 2.35, 42.7, 'stone');
box(56, 0, 33.0, 58.5, 2.35, 33.55, 'stone'); box(60.6, 0, 39.6, 64, 2.35, 40.15, 'stone'); crate(59.4, 36.4, 1.7, 1.35); crate(59.4, 36.42, 1.55, 1.0, 1.35); crate(63.35, 31.2, 1.3, 1.3); jar(56.42, 44.6, 1.1); jar(57.16, 44.7, .85); jar(56.3, 45.32, .8);
crate(20.6, 38.55, 1.1, 1.1); barrel(26.8, 41.64); crate(47.2, 43.4, 1.2, 1.2); barrel(52.8, 40.36);
/* 선착장 */
crate(25.4, 52.75, 1.5, 1.5); crate(26.7, 52.55, 1.1, 1.1); crate(46.6, 52.7, 1.4, 1.4); barrel(45.54, 52.36); barrel(18.2, 50.36); crate(52.6, 55.4, 1.2, 1.2, 0, 'fishbox');
/* 등대 앞 */
crate(26.65, 9.35, 1.3, 1.3); crate(45.35, 9.35, 1.3, 1.3); barrel(17.2, 4.36); crate(54.6, 7.4, 1.2, 1.2);

// 등불 (빛 굽기와 화면 불빛에 함께 쓴다)
lamps = [
  [36, 3.0, 22.7, .7], [36, 3.0, 25.3, .7], [26, 2.75, 22, 1.5], [34.1, 2.7, 15, .9], [32.25, 2.7, 42, 1], [39.75, 2.7, 34.6, 1], [22, 2.6, 38.25, 1], [47, 2.6, 40.25, 1.05], [46, 2.6, 24.25, .9],
  [13.75, 2.7, 36, .9], [56.25, 2.7, 36.8, 1], [63.75, 2.7, 46, .9], [30.25, 2.7, 29.6, .8], [62.9, 2.9, 10.25, 1], [21.75, 2.9, 24.8, .9], [11.4, 3.0, 18.1, .9], [43, 2.7, 52.25, .9], [20, 2.7, 50.25, .8], [36, 2.9, 2.25, .9], [18, 2.7, 7.75, .7], [56, 2.7, 7.75, .8],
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
  BUY_AREA = [{ x0: 33.3, z0: 48.2, x1: 38.7, z1: 54 }, { x0: 33.3, z0: 10, x1: 38.7, z1: 15.8 }];
  // 봇이 밟는 자리 [자리 u, v, 바라볼 u, v]: 왼쪽, 가운데, 오른쪽 (북쪽 편은 반 바퀴 돌려 쓴다)
  POSTS = [[[-9.4, 7.4, -8, 0], [-9.5, 2, -8, -8], [-8.6, -2.6, -4, -12], [-7.6, -8.4, 0, -16]], [[-2.6, 9, 2, 0], [3.6, 2.8, 4, -8], [4.4, -3.2, 0, -12], [.6, -9, 0, -16]], [[7.6, 10.6, 8, 0], [9.8, 6.7, 9, -8], [9.4, -2, 6, -12], [6.4, -9, 0, -16]]];
  build(); box(23.6, 0, 16, 24, .42, 48, 'stone'); box(18, 0, 14, 24, 14, 50, 'stone', { hidden: 1, clip: 1 });
  B(-4, -3, 16, 16.6, 3.2, 'stone'); B(3, 4, 16, 16.6, 3.2, 'stone'); // 시작 자리 어귀 기둥
  box(33.5, 0, 30.3, 38.5, 2.6, 33.7, 'stone');  // 한가운데 소나무 화단
  B(5.8, 8, -.8, .8, 1.15, 'stone');             // 양옆 낮은 돌
  C(3.8, 9.4, 1.9, 2.2); C(5.7, 10.2, 1.9, 1.25);   // 상자 묶음: 높은 것 하나, 낮은 것 하나
  C(-2.6, 7.2, 1.9, 2.2); C(-4.5, 6.4, 1.9, 1.25);
  C(11.1, 4.9, 1.8, 1.25); C(11.1, -9.7, 1.8, 2.2);   // 벽 쪽 상자
  lamps = [[47.75, 2.7, 39.5, 1], [47.75, 2.7, 24.5, 1], [29, 2.7, 47.75, 1], [43, 2.7, 47.75, 1], [29, 2.7, 16.25, 1], [43, 2.7, 16.25, 1], [36, 2.7, 53.75, 1], [36, 2.7, 10.25, 1]].map(l => ({ x: l[0], y: l[1], z: l[2], p: l[3] }));
};
/* ---------- 새 맵 셋이 함께 쓰는 것 ---------- */
// 공격은 남쪽, 수비는 북쪽에서 시작한다. 총싸움에서는 라운드마다 자리를 바꾼다. 장소마다 네모 하나 [이름, 칸 넷, 바닥]
const rooms = l => { PLACES = l.map(([n, a, b, c, d, f = 'flag']) => { carve(a, b, c, d); return [n, a * 2, b * 2, c * 2 + 2, d * 2 + 2, f]; }); };
const five = (x, z, s) => [[x, z], [x - 3, z + s], [x + 3, z + s], [x - 6, z], [x + 6, z]];
const wall = (x0, z0, x1, z1, h = 1.05) => box(x0, 0, z0, x1, h, z1, 'stone');
// 사람 키보다 높은 상자. 벽에 붙이면 윗상자도 벽 쪽으로 붙는다
const stack = (x, z, s = 1.5) => { const q = (a, b) => cellAt(x + a * (s / 2 + .1), z + b * (s / 2 + .1)) === 1 ? .075 : 0; crate(x, z, s, s); crate(x + q(1, 0) - q(-1, 0), z + q(0, 1) - q(0, -1), s - .15, s - .3, s); };
const sea = (x0, z0, x1, z1) => box(x0, 0, z0, x1, 14, z1, 'stone', { hidden: 1, clip: 1 });
const salt = (x, z, r = 1.5, h = 1.7) => { for (const [k, y0, y1] of [[.72, 0, .42], [.5, .42, .74], [.27, .74, 1]]) box(x - r * k, h * y0, z - r * k, x + r * k, h * y1, z + r * k, 'net', { hidden: 1, thin: 1 }); P('salt', x, 0, z, { r, h }); };
// 노점. 판매대는 f 쪽(1 남쪽, -1 북쪽) 두 기둥 사이에 딱 끼워지고, 뒤는 장수가 서는 자리로 비어 있다
const stall = (x, z, w, d, c, f) => { for (const i of [-1, 1]) for (const j of [-1, 1]) post(x + i * (w / 2 - .2), z + j * (d / 2 - .2), 2.75, .09); const a = z + f * (d / 2 - .11), b = a - f; box(x - w / 2 + .29, 0, Math.min(a, b), x + w / 2 - .29, 1.0, Math.max(a, b), 'plank', { thin: 1 }); P('canopy', x, 2.75, z, { w: w + .7, d: d + .7, c }); };
// 벽 등: 적은 자리에서 가장 가까운 건물 벽에 붙인다
const lampAt = l => { lamps = l.map(([x, z, p = 1]) => { let b = null, bd = 9; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let t = 0; t < 8; t += .05) if (cellAt(x + dx * t, z + dz * t) === 1) { if (t < bd) { bd = t; b = [x + dx * (t - .27), z + dz * (t - .27)]; } break; } return b && { x: b[0], y: 2.7, z: b[1], p }; }).filter(Boolean); };

/* ---------- 물때 수문 ---------- */
// 마을을 가로지르는 물길에 다리 셋. 양옆 다리의 수문은 물때에 맞춰 번갈아 오르내리고, 가운데 다리는 늘 열려 있다
LAND.sluice = () => {
  carve(3, 14, 32, 15, 2);
  rooms([['북쪽 나루', 14, 2, 21, 4], ['윗길', 8, 5, 27, 6], ['그물 말리는 터', 4, 7, 12, 13, 'concrete'], ['빨래 마당', 23, 7, 31, 13], ['물레방아 앞', 15, 8, 20, 13], ['윗길 어귀', 17, 7, 18, 7], ['서쪽 샛문', 13, 10, 14, 11], ['동쪽 샛문', 21, 8, 22, 9],
    ['서쪽 수문', 6, 14, 7, 15, 'deck'], ['가운데 다리', 17, 14, 18, 15, 'deck'], ['동쪽 수문', 28, 14, 29, 15, 'deck'], ['서쪽 물가', 4, 16, 9, 19, 'concrete'], ['가운데 물가', 14, 16, 21, 19], ['동쪽 물가', 26, 16, 31, 19], ['아랫길', 4, 20, 31, 21], ['남쪽 어귀', 13, 22, 14, 23], ['남쪽 어귀', 21, 22, 22, 23], ['남쪽 나루', 12, 24, 23, 27, 'concrete']]);
  ZONES = { A: { name: 'A', x0: 10, z0: 16, x1: 18, z1: 23, label: '그물 말리는 터' }, B: { name: 'B', x0: 52, z0: 16, x1: 60, z1: 23, label: '빨래 마당' } };
  SPAWN = [five(36, 53.6, -2.6), five(36, 5.4, 2.4)]; BUY_AREA = [{ x0: 24, z0: 48, x1: 48, z1: 56 }, { x0: 28, z0: 4, x1: 44, z1: 10 }];
  build();
  for (const [a, b] of [[6, 12], [16, 34], [38, 56], [60, 66]]) { const c = a > 6 ? a - .3 : a, d = b < 66 ? b + .3 : b; sea(a, 28, b, 32); wall(c, 27.6, d, 28); wall(c, 32, d, 32.4); } // 물가 난간과 다리 난간은 모서리에서 만난다
  for (const x of [12, 34, 56]) { wall(x, 28, x + .3, 32); wall(x + 3.7, 28, x + 4, 32); }
  GATES = [13.99, 57.99].map((x, i) => { for (const s of [-1, 1]) box(x + s * 1.7 - .3, 0, 29.6, x + s * 1.7 + .3, 6.2, 30.4, 'beam'); box(x - 2, 6.2, 29.5, x + 2, 6.6, 30.5, 'beam'); return box(x - 1.4, 0, 29.85, x + 1.4, 3, 30.15, 'wood', { gate: i, hidden: 1 }); });
  // 윗길, A, B
  stack(24.3, 12.6); crate(33, 13.4, 1.2); stack(47.6, 12.4); barrel(16.36, 10.36); barrel(55.64, 10.36);
  box(33.2, 0, 18, 38.8, 2.5, 18.6, 'stone'); box(31.7, 0, 19.8, 32.3, 2.5, 23.8, 'stone'); box(38.6, 0, 20.4, 42, 2.5, 21, 'stone'); well(35.8, 22.6); crate(30.75, 25.75, 1.5, 1.25);
  box(12.4, 0, 18.2, 15.6, 1.15, 19.6, 'net', { thin: 1 }); stack(19.4, 17.2); crate(20.75, 16.9, 1.2); crate(8.75, 25, 1.5, 1.25); stack(25.3, 25.2, 1.4); crate(17.2, 25.2, 1.4, 1.2); barrel(8.36, 14.36); jar(25.62, 14.9, 1); jar(25.68, 15.6, .85);
  box(54.6, 0, 18.6, 56.2, 1.1, 20.8, 'plank', { thin: 1 }); stack(51, 24.4); crate(61.8, 25.2, 1.5, 1.25); crate(63.3, 16.7, 1.4); stack(46.7, 15.2, 1.4); jar(63.58, 14.42, 1.1); jar(62.84, 14.32, .85); barrel(46.36, 27.24);
  // 남쪽 물가와 아랫길
  crate(10.6, 34.6, 1.5, 1.25); stack(17.4, 37.6); crate(31.4, 35, 1.5, 1.25); box(34.2, 0, 37.2, 38, 2.5, 37.8, 'stone'); crate(41.8, 35.4, 1.5, 1.25); stack(54.6, 37.4); crate(61.6, 34.8, 1.5, 1.25);
  stack(24, 40.75); stack(48.8, 43.25); barrel(35.2, 40.8); barrel(35.92, 40.8); crate(8.65, 43.35, 1.3); crate(63.35, 43.35, 1.3); box(34.2, 0, 48, 37.8, 1.15, 49.3, 'net', { thin: 1 }); crate(24.7, 55.3, 1.4); crate(47.3, 55.3, 1.4);
  AI = { A: { c: [14, 19.5], stage: [[11, 36], [15, 36.4], [10, 40]], stage2: [[33.4, 24.6], [30.8, 18.6]], plant: [[11.4, 21.4], [16.6, 21.4], [13.4, 17.2], [17, 17]], def: [[9.4, 15.2], [21.2, 18.6], [24, 21], [17.4, 23.8], [10.8, 26.4], [18.6, 15.2]], hold: [[9.2, 18], [22.4, 24], [21, 15.4], [11, 26.4]], watch: [[14, 31], [28, 22], [18, 12]], smoke: [[22, 21], [14, 25], [18, 15]], flash: [14, 22], re: [[20, 12], [30.6, 22]] },
    B: { c: [56, 19.5], stage: [[56, 36], [60, 37], [62, 40]], stage2: [[40.6, 18.6], [41, 24]], plant: [[53, 21.6], [58.4, 21.4], [58, 17], [53, 17]], def: [[62, 18.4], [49, 17.4], [48.6, 22], [58.6, 25.6], [63, 23], [57, 15]], hold: [[62.4, 20], [48.4, 20], [54, 26], [60, 15]], watch: [[58, 31], [44, 18], [52, 12]], smoke: [[48, 18], [58, 25], [54, 15]], flash: [56, 22], re: [[51, 12], [43, 18]] },
    M: { def: [[33.4, 20], [40.6, 23], [33.4, 23.6], [37.6, 20], [39, 25.6]], watch: [[36, 31], [36, 35]], look: [36, 22] },
    orbs: [[29, .6, 41], [43, .6, 18.6]], lanes: [[[28, 45], [11, 41], [12, 35], [14, 25], [21.4, 20], [20, 12]], [[28, 46], [31, 41], [33, 35], [36, 30], [33.6, 21], [36, 12]], [[44, 45], [61, 41], [59, 35], [58, 25], [49, 20], [51, 12]]].map(l => l) };
  DECOR = { bulbs: [[[24.6, 4.1, 40], [25.2, 4.1, 44]], [[16, 4, 13], [24, 4.2, 10]], [[48, 4.1, 10], [56, 4, 12.6]], [[28, 4, 38], [44, 4, 36]], [[30, 4, 19], [42, 4, 23]]], pennants: [[[24, 4.6, 51], [48, 4.6, 53]], [[8, 4.5, 41], [21, 4.5, 40]]], laundry: [[[58, 3.7, 14], [64, 3.7, 19.4], 6], [[45, 3.7, 40], [46.9, 3.7, 44], 4]], holes: [[30, 41.4], [44, 12.4]] };
  lampAt([[30, 6], [42, 6], [18, 11], [54, 11], [9, 20], [25.8, 17], [63, 20], [46.6, 17], [31, 24], [41, 18], [9, 38], [63, 38], [29, 36], [43, 37], [34, 43], [25, 50], [47, 50], [36, 55]]);
};
/* ---------- 오일장 ---------- */
// 한가운데 넓은 장마당. 노점 사이로 싸우며, 마당을 잡은 편이 A와 B 어느 쪽으로든 갈 수 있다
LAND.market = () => {
  rooms([['관아 앞', 13, 2, 21, 5], ['장마당', 11, 11, 24, 20], ['옹기전', 3, 7, 9, 14, 'concrete'], ['포목전', 25, 3, 32, 10], ['북쪽 고샅', 5, 4, 12, 5], ['옹기전 어귀', 5, 6, 6, 6], ['포목전 어귀', 22, 4, 24, 5], ['장터 윗문', 16, 5, 18, 10], ['옹기 샛길', 10, 12, 10, 13], ['비단 샛길', 19, 8, 24, 9],
    ['서쪽 샛길', 8, 18, 10, 19], ['동쪽 샛길', 25, 15, 27, 16], ['장터 아랫문', 16, 21, 19, 25], ['서쪽 담길', 5, 15, 7, 26], ['동쪽 담길', 28, 11, 30, 26], ['남쪽 고샅', 5, 27, 13, 28], ['남쪽 고샅', 22, 27, 30, 28], ['장꾼 쉼터', 14, 26, 21, 29]]);
  ZONES = { A: { name: 'A', x0: 8, z0: 17, x1: 16, z1: 24, label: '옹기전' }, B: { name: 'B', x0: 54, z0: 9, x1: 62, z1: 16, label: '포목전' } };
  SPAWN = [five(36, 57.4, -2.2), five(35, 5.4, 2.4)]; BUY_AREA = [{ x0: 28, z0: 52, x1: 44, z1: 60 }, { x0: 26, z0: 4, x1: 44, z1: 10 }];
  build();
  // 장마당: 가운데 놀이판(무대)과 노점
  box(32.5, 0, 29, 39.5, .9, 34.6, 'stone'); ramp(34.6, 0, 34.6, 37.4, .9, 36.6, '-z'); ramp(30.5, 0, 30.4, 32.5, .9, 33.2, '+x'); ramp(39.5, 0, 30.4, 41.5, .9, 33.2, '-x'); box(33.4, .9, 31.6, 38.6, 3, 31.9, 'screen', { thin: 1 }); P('mast', 33.45, .9, 31.75, { h: 4.5 }); P('mast', 38.55, .9, 31.75, { h: 4.5 });
  stall(27, 25.4, 5.4, 3.2, 0, 1); stall(44.6, 26.2, 5.4, 3.2, 1, 1); stall(26.39, 38.4, 5, 3.2, 2, -1); stall(45, 37.6, 5.4, 3.2, 3, -1); stack(35, 24.6); crate(36.35, 24.4, 1.2); stack(37.4, 39.6); box(23.4, 0, 35.6, 24, 2.5, 38.6, 'stone'); box(48.2, 0, 30.8, 48.8, 2.5, 33.8, 'stone'); crate(24, 32, 1.4, 1.25); barrel(31.2, 41.64); barrel(41.2, 22.36); box(31.6, 0, 22, 32.2, 2.5, 25, 'stone');
  // 옹기전 A
  for (const [x, z, s] of [[11, 19.6, 1.15], [11.8, 19.52, .95], [10.89, 20.36, .85], [19.58, 14.42, 1.1], [19.66, 15.18, .9], [6.38, 29.62, 1], [7.06, 29.7, .8]]) jar(x, z, s); stack(17.6, 21.8); crate(6.7, 14.7, 1.4); crate(14.6, 27.4, 1.5, 1.25); stack(9.4, 25.4, 1.4); box(14.4, 0, 15.4, 15, 2.4, 18, 'stone'); box(18, 0, 24.6, 18.6, 2.4, 27, 'stone'); box(24.6, 0, 8, 25.2, 2.4, 10.6, 'stone'); cart(18.76, 29.22);
  // 포목전 B
  stall(58, 17.6, 5, 3, 1, -1); stack(52, 14.4); crate(65.3, 8, 1.4); stack(64.1, 15.2, 1.4); box(56.4, 0, 11.4, 59.6, 1.1, 12.8, 'plank', { thin: 1 }); crate(52.2, 21.3, 1.4, 1.25); box(55, 0, 6, 55.6, 2.4, 8.2, 'stone'); barrel(61.6, 6.36); crate(63.6, 21.35, 1.3);
  // 길목
  box(32, 0, 13.6, 36.3, 2.5, 14.2, 'stone'); stack(32.7, 17.2, 1.4); crate(42.8, 16.6, 1.2); stack(10.7, 33.8, 1.4); box(13, 0, 40.4, 16, 2.4, 41, 'stone'); crate(10.7, 47.6, 1.4); stack(61.3, 27.2, 1.4); box(56, 0, 36.6, 59, 2.4, 37.2, 'stone'); box(58.6, 0, 41, 62, 2.4, 41.6, 'stone'); box(26.4, 0, 54, 27, 2.4, 56.6, 'stone'); box(45.6, 0, 9.4, 46.2, 2.4, 12, 'stone'); crate(61.3, 45, 1.4); box(34, 0, 46, 38.5, 2.5, 46.6, 'stone'); crate(32.65, 43.4, 1.3); stack(39.35, 50.2, 1.3); stack(18, 57.3, 1.4); stack(53, 54.7, 1.4); crate(20.2, 8.65, 1.3); barrel(47.6, 8.36); crate(28.65, 52.65, 1.3); crate(43.35, 52.65, 1.3); barrel(20.8, 36.36); barrel(52.4, 33.64);
  AI = { A: { c: [12, 20.5], stage: [[12, 36], [14.6, 36], [18, 37.6]], stage2: [[24, 27.6], [23.4, 23.6]], plant: [[9.4, 21.6], [14.4, 22.6], [13, 18], [15.2, 19.8]], def: [[8.2, 17], [16.4, 24.4], [17.4, 18.6], [12, 16], [11.6, 26.6], [12, 10]], hold: [[7.4, 23], [17.4, 25.2], [12.6, 28], [16.8, 15.6]], watch: [[13, 31], [21, 26], [12, 12]], smoke: [[13, 29], [19, 26], [12, 15]], flash: [12, 24], re: [[15, 10], [24, 25]] },
    B: { c: [58, 13], stage: [[59, 30], [57.4, 32.4], [60, 35]], stage2: [[47, 23.4], [41.4, 18.4]], plant: [[55.4, 13.8], [60.6, 13.8], [60.6, 10.4], [55.4, 10.4]], def: [[63, 10], [52, 11], [62.4, 18.6], [54, 20], [52, 7], [64.6, 12.6]], hold: [[64.6, 11], [51.6, 17], [60, 20.8], [53.4, 7.6]], watch: [[59, 25], [47, 18], [48, 10]], smoke: [[59, 22], [50, 18], [50, 10]], flash: [58, 16], re: [[47, 10.4], [41, 18]] },
    M: { def: [[33, 27], [40.6, 28], [35.6, 20], [28.6, 29], [44, 29.4], [35, 16]], watch: [[36, 42], [22, 37.6], [51, 32]], look: [36, 26] },
    orbs: [[30, .6, 37], [42, .6, 27]], lanes: [[[25, 56], [13, 46], [13, 37], [12, 29], [13, 21.6], [12.6, 11.2]], [[36, 49], [35, 42], [30, 33], [30, 27], [35.6, 20.6], [35, 12]], [[47, 56], [59, 47], [59, 34], [59, 25], [55, 15], [48, 10.6]]] };
  DECOR = { bulbs: [[[22, 4.3, 23.2], [33.45, 5.2, 31.75]], [[50, 4.3, 23.2], [38.55, 5.2, 31.75]], [[22, 4.3, 41], [33.45, 5.1, 31.75]], [[50, 4.3, 41], [38.55, 5.1, 31.75]], [[32, 4, 45], [40, 4, 48]], [[10, 4, 34], [16, 4, 35]]], pennants: [[[22, 4.8, 29], [50, 4.8, 27]], [[22, 4.8, 35], [50, 4.8, 38]], [[28, 4.6, 53.2], [44, 4.6, 53.2]]], laundry: [[[56, 3.7, 40], [62, 3.7, 42], 5]], holes: [[24.6, 34.6], [12.6, 44]] };
  lampAt([[29, 6], [42, 5], [15, 9.4], [7, 20], [19, 19], [51, 13], [65, 12], [23, 29], [23, 40], [49, 29], [49, 40], [37, 13], [11, 38], [15, 50], [57, 33], [61, 50], [33, 49], [30, 57], [42, 57], [46, 17]]);
};
/* ---------- 소금 둑길 ---------- */
// 서쪽은 바다를 낀 긴 둑길(멀리 보는 싸움), 동쪽은 소금 창고 사이 좁은 골목(코앞 싸움)
LAND.salt = () => {
  carve(0, 0, 3, 31, 2);
  rooms([['소금 배 닿는 곳', 4, 4, 11, 9, 'concrete'], ['긴 둑길', 4, 10, 8, 27, 'concrete'], ['북쪽 마당', 14, 2, 20, 4], ['북쪽 샛길', 12, 4, 13, 5], ['창고 윗길', 21, 3, 24, 5], ['창고 마당', 22, 6, 30, 12, 'concrete'], ['솔숲 윗목', 16, 5, 17, 7], ['솔숲 쉼터', 14, 8, 19, 19], ['둑 샛길', 12, 8, 13, 9], ['창고 샛길', 20, 9, 21, 10],
    ['가운데 둑길', 9, 15, 13, 16], ['좁은 골목', 28, 13, 29, 18], ['꺾인 골목', 24, 17, 27, 18], ['뒷골목', 24, 19, 25, 23], ['나무통 길', 20, 18, 23, 19, 'concrete'], ['동쪽 골목', 26, 22, 31, 23], ['남쪽 어귀', 16, 20, 17, 24], ['창고 아랫길', 24, 24, 25, 27], ['둑 어귀', 9, 25, 12, 26], ['남쪽 마당', 13, 25, 23, 28, 'concrete']]);
  carve(30, 14, 31, 21); PLACES.push(['바깥 골목', 60, 28, 64, 44, 'flag']);
  ZONES = { A: { name: 'A', x0: 11, z0: 10, x1: 19, z1: 17, label: '소금 배 닿는 곳' }, B: { name: 'B', x0: 49, z0: 15, x1: 57, z1: 22, label: '창고 마당' } };
  SPAWN = [five(37, 55.4, -2.6), five(35, 5.4, 2.4)]; BUY_AREA = [{ x0: 28, z0: 50, x1: 48, z1: 58 }, { x0: 28, z0: 4, x1: 42, z1: 10 }];
  build(); sea(0, 6, 8, 58); wall(8, 8, 8.4, 56, .9);
  // 긴 둑길: 소금 더미가 엄폐물
  salt(15.4, 24.6, 1.5, 1.7); salt(10.6, 30.4, 1.4, 1.6); salt(15.6, 37.6, 1.5, 1.7); salt(10.8, 43.4, 1.5, 1.7); stack(17.3, 48.4, 1.4); box(12.4, 0, 33.6, 15.2, 2.4, 34.2, 'stone'); crate(9.1, 22.6, 1.4, 1.25); box(8.4, 0, 26.6, 11, 2.4, 27.2, 'stone'); barrel(8.76, 50); barrel(8.76, 50.72);
  // A
  salt(12.6, 12.4, 1.3, 1.4); stack(20.6, 11.2); crate(23.3, 12.7, 1.4); crate(9.1, 18.8, 1.4, 1.25); stack(18.7, 19.3, 1.4); box(24, 0, 16, 27, 1.15, 17.2, 'net', { thin: 1 }); barrel(8.76, 8.36);
  // B
  box(45.2, 0, 18, 45.8, 2.5, 21, 'stone'); box(51.4, 0, 17.6, 54.2, 1.15, 19.2, 'fishbox', { thin: 1 }); stack(47.6, 13.6); crate(59, 14, 1.5, 1.25); stack(59.6, 20.4); salt(47.4, 23.6, 1.3, 1.5); crate(53.4, 25.3, 1.4, 1.25); barrel(61.64, 25.64); barrel(55.6, 12.36);
  // 솔숲 쉼터: 낮은 화단과 우물
  box(32.4, 0, 23, 35.6, 1.0, 26.4, 'stone'); P('pine', 34, 1, 24.7, { h: 4.6 }); box(30.8, 0, 18.2, 37.2, 2.5, 18.8, 'stone'); box(30, 0, 20.6, 30.6, 2.5, 23.4, 'stone'); stack(37.8, 21.6, 1.4); crate(28.7, 29, 1.4, 1.25); well(36.6, 31.4); stack(30, 35.6, 1.4); crate(38.2, 36.4, 1.3); box(33.4, 0, 34.8, 36, 2.5, 35.4, 'stone');
  // 골목
  crate(56.6, 31.4, 1.2); stack(49.7, 36.9, 1.2); barrel(59.2, 37.64); crate(63.4, 36, 1.2); stack(51.4, 41.4, 1.2); barrel(48.36, 46.8); crate(55.6, 44.6, 1.2); barrel(42.4, 39.64); crate(44.8, 36.6, 1.2); crate(32.6, 45, 1.2); stack(28.8, 50.65, 1.3); box(34.4, 0, 51.2, 38.6, 2.5, 51.8, 'stone'); crate(47.3, 57.3, 1.4); crate(22.4, 53.4, 1.2); stack(42.65, 11.35, 1.3); crate(32.55, 13, 1.1); crate(25.4, 8.55, 1.1);
  AI = { A: { c: [15, 13.5], stage: [[12, 27.6], [15.8, 28], [10, 33.6]], stage2: [[29.2, 24.6], [29.4, 26.6]], plant: [[15.6, 15.6], [17.2, 12.4], [12, 15.8], [15.4, 11]], def: [[10, 11], [22.4, 10], [18.8, 9.6], [22.8, 15.2], [10.4, 16.4], [16.6, 19]], hold: [[9.4, 14], [20, 15], [23, 19], [16, 9]], watch: [[13, 25], [26, 18], [24, 10]], smoke: [[12, 22], [24, 18], [23, 10]], flash: [15, 17], re: [[25, 11], [27, 18]] },
    B: { c: [53, 18.5], stage: [[57.6, 34.6], [54, 36.4], [62, 33]], stage2: [[38.8, 19.6], [38, 24]], plant: [[50.4, 20.6], [55.8, 20.6], [55.8, 16.4], [50.4, 16.4]], def: [[60, 17], [49, 13], [46.8, 16.4], [57.6, 23.6], [50.4, 23.4], [58, 12.8]], hold: [[60.6, 18.6], [46.8, 21], [56.4, 24.4], [51, 13]], watch: [[58, 28], [42, 20], [46, 9]], smoke: [[58, 26], [44, 20], [47, 11]], flash: [53, 22], re: [[46, 9], [39, 18.6]] },
    M: { def: [[31.6, 22], [37.6, 25.6], [29.6, 31.6], [38.6, 28.6], [31, 17.6]], watch: [[34, 42], [26, 32], [42, 38]], look: [34, 24] },
    orbs: [[24, .6, 32], [33, .6, 29]], lanes: [[[28, 54.4], [13.4, 47], [13, 36], [13, 23], [15.4, 15], [25, 10.4]], [[33.6, 48], [32, 38.4], [31.6, 31], [31, 25], [29.4, 18.6], [34, 12]], [[49.8, 52.6], [50, 45], [51.6, 38.6], [57, 34], [57, 24], [47, 9.6]]] };
  DECOR = { bulbs: [[[28, 4.1, 21], [40, 4.1, 23]], [[28, 4.1, 35], [40, 4.1, 33]], [[44, 4.2, 14], [55, 4.4, 12]], [[48, 4, 44.6], [52, 4, 43]], [[56, 4, 33], [64, 4, 31]]], pennants: [[[26, 4.6, 55.2], [48, 4.6, 56.8]], [[24, 4.5, 13], [18, 4.4, 8]]], laundry: [[[48, 3.6, 40], [52, 3.6, 42], 3]], holes: [[15, 28.8], [30.4, 25.4]] };
  lampAt([[29, 6], [41, 7], [22, 9], [23, 19], [17, 23], [17, 41], [29, 18], [39, 18], [29, 34], [39, 33], [45, 16], [60.6, 16], [50, 25], [57, 30], [63, 34], [49, 43], [55, 47], [33, 43], [27, 53], [47, 53], [37, 57]]);
};
// 수문: 경기 시계만 보고 움직이므로 모든 화면에서 같다. 한 바퀴 36초, 하나가 닫히면 다른 하나가 열린다. 열림 1, 닫힘 0
export const GATE_T = 36;
export const gateOpen = (i, t) => { const u = ((t / GATE_T + i * .5) % 1 + 1) % 1, s = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }; return u < .5 ? s(u * GATE_T / 2.4) : 1 - s((u - .5) * GATE_T / 2.4); };
export function setGates(t) { if (!GATES) return; for (const s of GATES) { const k = gateOpen(s.gate, t); s.y0 = 2.95 * k; s.y1 = s.y0 + 3; } }
// 내려오는 수문 밑에 있으면 가까운 쪽으로 밀어낸다
export function gatePush(p, r) { if (GATES) for (const s of GATES) if (s.y0 < p.y + 1.8 && s.y0 < 2.9 && p.x + r > s.x0 && p.x - r < s.x1 && p.z + r > s.z0 && p.z - r < s.z1) { const c = (s.z0 + s.z1) / 2; p.z = p.z < c ? s.z0 - r - .002 : s.z1 + r + .002; } }
// 태건이 세운 쇠벽: 아무 방향으로나 설 수 있고, 잠깐 있다가 사라진다. {id, x, y, z, c, s(가로 방향), w(반 너비), th(반 두께), y0, y1, mat}
export let WALLS = [];
export const setWalls = l => { WALLS = l; };
export const wallOf = (id, x, y, z, yaw, w, h, th, k = 1) => ({ id, wall: 1, mat: 'iron', x, z, c: Math.cos(yaw), s: -Math.sin(yaw), w: w / 2, th: th / 2, y0: y - .2, y1: y + h * k });
// 벽에서 본 자리: a 가로, b 앞뒤
const inWall = (q, x, z) => { const u = x - q.x, v = z - q.z; return [u * q.c + v * q.s, -u * q.s + v * q.c]; };
export const wallAt = (x, y, z, m = .2) => { for (const q of WALLS) if (y > q.y0 - m && y < q.y1 + m) { const [a, b] = inWall(q, x, z); if (Math.abs(a) < q.w + m && Math.abs(b) < q.th + m) return q; } return null; };
// 벽에 겹친 몸을 가까운 면으로 밀어낸다. 밀린 자리가 막혀 있으면 앞뒤 반대쪽으로 민다
export function wallPush(p, r, h, st = .5) {
  let hit = false; for (const q of WALLS) { if (q.y1 <= p.y + st || q.y0 >= p.y + h) continue; const [a, b] = inWall(q, p.x, p.z), da = q.w + r - Math.abs(a), db = q.th + r - Math.abs(b); if (da <= 0 || db <= 0) continue;
    const L = [[a, (b < 0 ? -1 : 1) * (q.th + r + .001)], [(a < 0 ? -1 : 1) * (q.w + r + .001), b], [a, (b < 0 ? 1 : -1) * (q.th + r + .001)]]; if (da < db) [L[0], L[1]] = [L[1], L[0]];
    for (const [u, v] of L) { const x = q.x + u * q.c - v * q.s, z = q.z + u * q.s + v * q.c; if (blocked(x, z, p.y, h, r, st)) continue; p.x = x; p.z = z; hit = true; break; } }
  return hit;
}
const shut = (x, z) => { if (GATES) for (const s of GATES) if (s.y0 < 1.9 && x > s.x0 - .8 && x < s.x1 + .8 && z > s.z0 - .8 && z < s.z1 + .8) return true; return false; };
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
    if (s.dir) { const a = topAt(s, x - r, z - r), b = topAt(s, x + r, z + r), u = Math.max(a, b), t = u <= y + step + r * .6 ? u : Math.min(a, b); if (t <= y + step + r * .6 && t > g) g = t; } // 높은 쪽이 안 되면 낮은 쪽을 딛는다
    else if (s.y1 <= y + step && s.y1 > g) g = s.y1;
  });
  for (const q of WALLS) if (q.y1 <= y + step && q.y1 > g) { const [a, b] = inWall(q, x, z); if (Math.abs(a) < q.w + r * .6 && Math.abs(b) < q.th + r * .6) g = q.y1; }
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
  for (const q of WALLS) { // 쇠벽: 벽을 바로 세워 놓고 잰다
    if (q === skip) continue; const [a, b] = inWall(q, ox, oz), da = dx * q.c + dz * q.s, db = -dx * q.s + dz * q.c; let t0 = 0, t1 = best, ax = 0, sg = 0, ok = true;
    for (const [o, d, l, m, k] of [[a, da, -q.w, q.w, 1], [b, db, -q.th, q.th, 2], [oy, dy, q.y0, q.y1, 3]]) { if (Math.abs(d) < 1e-9) { if (o < l || o > m) { ok = false; break; } continue; } let u = (l - o) / d, v = (m - o) / d; if (u > v) { const e = u; u = v; v = e; } if (u > t0) { t0 = u; ax = k; sg = d > 0 ? -1 : 1; } if (v < t1) t1 = v; if (t0 > t1) { ok = false; break; } }
    if (ok && t0 > 1e-5 && t0 < best) { best = t0; bs = q; nx = ax === 1 ? sg * q.c : ax === 2 ? -sg * q.s : 0; nz = ax === 1 ? sg * q.s : ax === 2 ? sg * q.c : 0; ny = ax === 3 ? sg : 0; }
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
const HN = new Int32Array(NW * ND * 4), HP = new Float64Array(NW * ND * 4), gS = new Float32Array(NW * ND), from = new Int32Array(NW * ND), tag = new Int32Array(NW * ND); let run = 0;
export function findPath(x0, z0, x1, z1, extra) {
  const s = nearNav(x0, z0), e = nearNav(x1, z1); if (s < 0 || e < 0) return null; const id = ++run;
  const hx = e % NW, hz = (e / NW) | 0; let hn = 0;
  const push = (n, p) => { if (hn >= HN.length) return; let i = hn++; while (i) { const q = (i - 1) >> 1; if (HP[q] <= p) break; HN[i] = HN[q]; HP[i] = HP[q]; i = q; } HN[i] = n; HP[i] = p; };
  gS[s] = 0; tag[s] = id; from[s] = -1; push(s, 0); let ok = false;
  while (hn) {
    const n = HN[0], pn = HP[0]; { const l = HN[--hn], lp = HP[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && HP[c + 1] < HP[c]) c++; if (HP[c] >= lp) break; HN[i] = HN[c]; HP[i] = HP[c]; i = c; } HN[i] = l; HP[i] = lp; }
    if (n === e) { ok = true; break; } const i = n % NW, j = (n / NW) | 0, y = navH[n], g0 = gS[n]; if (n !== s && pn > g0 + Math.sqrt((i - hx) * (i - hx) + (j - hz) * (j - hz)) + 1e-3) continue; // 더 나은 길로 이미 지나간 칸
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= NW || z >= ND) continue; const m = z * NW + x, my = navH[m]; if (my < 0 || Math.abs(my - y) > .55) continue;
      if (a && b) { const u = navH[j * NW + x], v = navH[z * NW + i]; if (u < 0 || v < 0 || Math.abs(u - y) > .55 || Math.abs(v - y) > .55) continue; }
      const g = g0 + (a && b ? 1.414 : 1) * (1 + navPen[m]) + (extra ? extra(x, z) : 0); if (tag[m] === id && g >= gS[m]) continue; if (GATES && shut(x + .5, z + .5)) continue;
      tag[m] = id; gS[m] = g; from[m] = n; push(m, g + Math.sqrt((x - hx) * (x - hx) + (z - hz) * (z - hz)));
    }
  }
  if (!ok) return null;
  const raw = []; for (let n = e; n >= 0; n = from[n]) raw.push(n); raw.reverse();
  const out = []; let a = 0;
  while (a < raw.length - 1) { let b = Math.min(raw.length - 1, a + 14); while (b > a + 1 && !walkable(raw[a], raw[b])) b--; out.push([raw[b] % NW + .5, ((raw[b] / NW) | 0) + .5]); a = b; }
  if (out.length) { const l = out[out.length - 1]; if (Math.hypot(l[0] - x1, l[1] - z1) < .8) { l[0] = x1; l[1] = z1; } }
  return out;
}
function walkable(a, b) { const x0 = a % NW, z0 = (a / NW) | 0, x1 = b % NW, z1 = (b / NW) | 0, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 2.5); let py = navH[a]; for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; if (WALLS.length && wallAt(x + .5, py + 1, z + .5, .42)) return false; for (const ox of [.2, .8]) for (const oz of [.2, .8]) { const m = Math.floor(z + oz) * NW + Math.floor(x + ox); if (navH[m] < 0 || Math.abs(navH[m] - py) > .6) return false; } py = navH[Math.floor(z + .5) * NW + Math.floor(x + .5)]; } return true; }
/* ---------- 맵 갈아 끼우기 ---------- */
const made = {};
export function useMap(n) {
  WALLS = [];
  if (n === MAP) return; MAP = n; const m = made[n]; if (m) { ({ grid, bins, openY, ZONES, PLACES, SPAWN, BUY_AREA, POSTS, AI, GATES, DECOR, solids, blocks, props, lamps, navH, navPen } = m); return; }
  grid = new Uint8Array(COLS * ROWS).fill(1); solids = []; blocks = []; props = []; openY = new Map(); POSTS = AI = GATES = DECOR = null; LAND[n](); hash(); if (GATES) for (const s of GATES) s.y0 = 3, s.y1 = 6; survey(); setGates(0); made[n] = { grid, bins, openY, ZONES, PLACES, SPAWN, BUY_AREA, POSTS, AI, GATES, DECOR, solids, blocks, props, lamps, navH, navPen };
}
useMap('village');
export { G, h2, styleOf };
