// 새 스킨 묶음: 총은 원래 모양 그대로 두고 빛깔·옆면 그림·장식을 갈아입힌다. 칼은 날과 막이까지 스킨마다 다르다
import { C, X, glow, knife } from '../shape.js';
import { at, ink, dot, rnd } from './brush.js';
import { mask, fireCan, dancheong, jang, patches, najeon, peaks, starMap, sunDisk, OB } from './figures2.js';
import { panel, dress } from './kit.js';
const GOLD = C(0xf8c860, .26, .55), SILVER = C(0xe6eaf2, .24, .45), WHITE = C(0xf6f1e6, .5), PEARL = C(0xf6eef2, .12, 0, 0, 16, 8), SILK = h => C(h, .7, 0, 0, 15, 10), CORD = OB.map(h => SILK(parseInt(h.slice(1), 16)));
// 술: 매듭 아래로 늘어진 실
const tassel = (s, x, y, z, m, l = .050, r = 1) => { s.spin(x, y, z, [[-.0036 * r, .001], [0, .0040 * r], [.0036 * r, .001]], GOLD, 8); for (let i = 0; i < 6; i++) { const a = i * 1.0472; s.bend([[x, y - .002, z], [x + Math.cos(a) * .0030 * r, y - l * .5, z + Math.sin(a) * .0030 * r], [x + Math.cos(a) * .0046 * r, y - l, z + Math.sin(a) * .0046 * r]], t => .0022 * r * (1 - t * .35), m, 4); } };
// 끈: 총 아래에 매단 줄
const cord = (s, x, y0, y1, z, m) => s.bend([[x, y0, z], [x + .001, (y0 + y1) / 2, z - .002], [x, y1, z]], .0013, m, 5);
const both = (s, f) => { for (const x of [-1, 1]) f(x); void s; };
// 옆면에 붙는 동그란 장식
const boss = (s, x, y, z, r, m, rim) => s.at(x, y, z, 0, Math.sign(x) * Math.PI / 2, 0, q => { q.spin(0, 0, 0, [[-.002, r], [.0014, r * .92], [.0030, r * .5], [.0034, .001]], m, 20); if (rim) q.ring(0, 0, 0, r * 1.06, .0014, rim, 'z', 22); });

/* ---------- 총 ---------- */
// 몽돌 하회탈: 탈의 나무 빛깔, 턱 아래 작은 탈과 오색 천
const FACE = C(0xc07a3c, .42, 0, 0, 23), DARK = C(0x2a1710, .3, 0, 0, 17), CHEEK = C(0xe2553a, .5);
const maskSkin = { glow: [1, .62, .34],
  panel: panel(640, 288, -.150, .038, -.030, .058, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#d8342b'); g.addColorStop(.5, '#a5231c'); g.addColorStop(1, '#5a120e'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) ink(c, [[w * -.05, h * (.05 + i * .16)], [w * .3, h * (.16 + i * .15)], [w * .7, h * (-.02 + i * .18)], [w * 1.05, h * (.12 + i * .15)]], 9, OB[i % 5]); at(c, w * .54, h * .50, 1.10, .06, q => mask(q, 0, .7)); at(c, w * .22, h * .54, .74, -.12, q => mask(q, 1)); at(c, w * .85, h * .52, .72, .16, q => mask(q, 2, .4)); }),
  make: dress('pebble', { stone: C(0xa5231c, .4, 0, 0, 23), woodD: DARK, brass: GOLD, pearl: C(0xa5231c, .4, 0, 0, 23) }, 0xff9a4a, s => {
    cord(s, 0, -.036, -.052, -.050, CORD[0]); s.at(0, -.070, -.050, 0, 0, 0, q => { q.spin(0, 0, 0, [[-.0150, .002], [-.0130, .0100], [-.004, .0160], [.004, .0150], [.0070, .0120], [.0070, .001]], FACE, 18, .92, 1.12); for (const x of [-1, 1]) { q.bend([[x * .003, .006, -.0145], [x * .007, .0085, -.0125], [x * .011, .006, -.0095]], .0011, DARK, 5); q.bend([[x * .003, .0010, -.0152], [x * .007, .0026, -.0136], [x * .011, .0008, -.0104]], .0009, DARK, 5); } q.spin(0, -.001, -.0135, [[-.0050, .001], [-.002, .0036], [.002, .0040]], FACE, 10, 1, 1.4); q.bend([[-.008, -.0070, -.0098], [0, -.0100, -.0128], [.008, -.0070, -.0098]], .0012, DARK, 5); });
    for (let i = 0; i < 5; i++) { const z = -.062 + i * .006; s.bend([[0, -.036, -.050], [0, -.058, z], [0, -.092 - (i % 2) * .010, z - .006 + i * .003]], t => .0022 * (1 - t * .5), CORD[i], 5, .4); } }) };
// 벼락 쥐불놀이: 그을린 쇠에 숭숭 뚫린 불구멍
const IRON = C(0x3a3432, .42, 0, 0, 19), SOOT = C(0x171312, .5, 0, 0, 14), EMBER = (e = 1) => glow(0xff7a1e, e);
const fireSkin = { glow: [1, .50, .16],
  panel: panel(768, 200, -.258, .050, -.004, .060, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1030'); g.addColorStop(.7, '#24183a'); g.addColorStop(1, '#4a1c14'); c.fillStyle = g; c.fillRect(0, 0, w, h); const r = rnd(8); for (let i = 0; i < 60; i++) dot(c, r() * w, r() * h * .7, 1 + r() * 1.6, '#fff3c8'); for (const [x, R, a] of [[.24, 74, .4], [.60, 82, 2], [.90, 58, 4]]) { for (const [k, q] of [['rgba(255,90,10,.35)', 30], ['rgba(255,140,30,.9)', 14], ['#fff0b8', 5]]) { c.strokeStyle = k; c.lineWidth = q; c.beginPath(); c.arc(w * x, h * .52, R, a, a + 5.2); c.stroke(); } at(c, w * x + Math.cos(a + 5.2) * R, h * .52 + Math.sin(a + 5.2) * R, .42, a + 5.2, q => fireCan(q, x)); } for (let i = 0; i < 40; i++) dot(c, r() * w, r() * h, 1.4 + r() * 3, i % 2 ? '#ffb02e' : '#ff6a14'); }),
  make: dress('bolt', { lac: IRON, lacB: SOOT, woodD: SOOT, brass: C(0x8a5a3a, .4, .8), pearl: EMBER(.8) }, 0xff7a1e, s => {
    both(s, x => { for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) s.at(x * .0252, .022 + k * .018, -.256 - (i % 2) * .0 - .004 + i * .0062, 0, x * Math.PI / 2, 0, q => q.spin(0, 0, 0, [[-.001, .0024], [.0008, .0018], [.0012, .0003]], EMBER(1), 8)); s.bend([[x * .0216, -.002, .040], [x * .0222, -.007, -.04], [x * .0218, .000, -.12]], .0016, EMBER(.7), 5); }); for (let i = 0; i < 5; i++) s.at(0, .0632, -.030 - i * .036, 0, .7854, 0, q => q.box(0, 0, 0, .0072, .0020, .0072, EMBER(.9), .0007));
    cord(s, 0, -.112, -.126, .030, SILK(0x7a4a2a)); s.spin(0, -.138, .030, [[-.0090, .0078], [-.0080, .0092, 1], [.0080, .0092, 1], [.0090, .0078]], IRON, 14); for (let i = 0; i < 7; i++) { const a = i * .8976; s.spin(Math.cos(a) * .0088, -.138 + Math.sin(a) * .0088, .030 + (i % 2 ? .003 : -.003), [[-.0018, .0002], [0, .0020], [.0018, .0002]], EMBER(1), 6); } }) };
// 파랑 단청: 궁궐 처마의 초록과 붉은 기둥
const JADEG = C(0x1f7f64, .34, 0, 0, 19), PILLAR = C(0xb5341f, .34, 0, 0, 14), SKYB = C(0x2c5fb4, .36);
const danSkin = { glow: [.42, 1, .74],
  panel: panel(1024, 256, -.186, .076, -.014, .060, dancheong),
  make: dress('ripple', { lacB: JADEG, lac: JADEG, woodD: PILLAR, iron: PILLAR, brass: GOLD, pearl: C(0xe8f6ee, .2, 0, 0, 19), wood: PILLAR }, 0x5affc0, s => {
    for (const z of [-.340, -.300]) for (let i = 0; i < 8; i++) { const a = i * .7854; s.spin(Math.cos(a) * .0205, .026 + Math.sin(a) * .0205, z, [[-.005, .001], [-.002, .0044], [.002, .0044], [.005, .001]], [SKYB, GOLD][i % 2], 8); } both(s, x => boss(s, x * .0250, .022, .040, .0135, GOLD, PILLAR)); cord(s, 0, -.060, -.074, -.225, SILK(0x2f62b8)); for (let i = 0; i < 3; i++) tassel(s, 0, -.078, -.225 + (i - 1) * .010, CORD[[0, 1, 4][i]], .040, .9); }) };
// 자갈 장승: 마을을 지키는 두 장승과 솟대 오리
const LOG = C(0xa9713f, .62, 0, 0, 23), LOGD = C(0x5e3820, .66, 0, 0, 8, 7), HAT = C(0x1d1714, .5);
const jangSkin = { glow: [1, .74, .36],
  panel: panel(1024, 272, -.168, .088, -.012, .056, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8a5a30'); g.addColorStop(.5, '#b57a44'); g.addColorStop(1, '#6d4322'); c.fillStyle = g; c.fillRect(0, 0, w, h); const r = rnd(6); for (let i = 0; i < 24; i++) ink(c, [[-20, i * h / 23], [w * .5, i * h / 23 + r() * 14 - 7], [w + 20, i * h / 23 + r() * 10]], 3, 'rgba(60,28,10,.5)', {}); at(c, w * .27, h * .5 + 45, 1.75, 0, q => { q.beginPath(); q.rect(-110, -112, 220, 168); q.clip(); jang(q, 0, .8); }); at(c, w * .73, h * .5 + 45, 1.75, 0, q => { q.beginPath(); q.rect(-110, -112, 220, 168); q.clip(); jang(q, 1, .5); }); for (const x of [.03, .5, .97]) { c.fillStyle = '#d8342b'; c.fillRect(w * x - 12, 0, 8, h); c.fillStyle = '#2f62b8'; c.fillRect(w * x + 2, 0, 8, h); } }),
  make: dress('gravel', { lac: LOG, wood: LOG, woodD: LOGD, brass: C(0xc8432e, .5), stone: C(0xe8d3a8, .6, 0, 0, 8, 9), iron: C(0x4a4642, .5, .6) }, 0xffb04a, s => {
    // 솟대 오리
    s.bend([[0, .060, -.448], [0, .076, -.449]], .0024, LOGD, 6); s.spin(0, .086, -.447, [[-.018, .001], [-.012, .0070], [0, .0090], [.014, .0060], [.026, .0026], [.030, .001]], LOG, 12, .85, .9); s.bend([[0, .088, -.462], [0, .100, -.468], [0, .106, -.474]], t => .0046 - t * .0004, LOG, 8); s.spin(0, .107, -.477, [[-.0125, .0006], [-.006, .0026], [-.003, .0052], [.003, .0050], [.0062, .001]], LOG, 10); both(s, x => s.spin(x * .0044, .1085, -.478, [[-.001, .0003], [0, .0012], [.001, .0003]], HAT, 6));
    for (let i = 0; i < 5; i++) s.ring(0, .030, -.215 - i * .024, .0290, .0016, CORD[i], 'z', 22, 0, 6.2832, 5); }) };
// 여울 조각보: 자투리 비단을 이어 붙인 보자기와 복주머니
const RAMIE = C(0xf3e2d0, .62, 0, 0, 23), ROSE = C(0xe9546b, .5, 0, 0, 23);
const jogakSkin = { glow: [1, .72, .80],
  panel: panel(1280, 192, -.402, .100, -.012, .064, (c, w, h) => patches(c, w, h, 12, 7)),
  make: dress('rapids', { lacB: RAMIE, lac: ROSE, woodD: C(0x8fc7a4, .5, 0, 0, 23), brass: GOLD, iron: C(0xb9a0d8, .4), pearl: C(0xf7b8c2, .5, 0, 0, 23) }, 0xffb3cf, s => {
    cord(s, 0, -.004, -.020, -.390, SILK(0x2f62b8)); s.spin(0, -.040, -.390, [[-.0150, .001], [-.0130, .0085], [-.004, .0150], [.004, .0150], [.0130, .0085], [.0150, .001]], ROSE, 16, .72, 1.05); s.spin(0, -.0235, -.390, [[-.0085, .001], [-.005, .0046], [.005, .0046], [.0085, .001]], C(0xf2b632, .5, 0, 0, 23), 10, .7, .9); both(s, x => boss(s, x * .0106, -.041, -.390, .0052, GOLD)); for (const z of [-.399, -.381]) tassel(s, 0, -.052, z, SILK(0x2f62b8), .026, .7);
    for (let i = 0; i < 6; i++) { const z = .13 + i * .026; both(s, x => s.box(x * .0174, .018 - i * .001, z, .0022, .034, .021, [C(0x3f74c0, .5, 0, 0, 23), C(0xf2b632, .5, 0, 0, 23), C(0x4fa886, .5, 0, 0, 23), C(0x8c5ab0, .5, 0, 0, 23), C(0xe87f3c, .5, 0, 0, 23), C(0xf7b8c2, .5, 0, 0, 23)][i], .0008)); } }) };
// 너울 나전봉황: 먹빛 옻칠에 자개로 새긴 봉황
const URUSHI = C(0x0e0b10, .08, 0, 0, 19), DEEP = C(0x1a0d1c, .12, 0, 0, 17);
const pearlSkin = { glow: [.70, .95, 1],
  panel: panel(1280, 256, -.440, .104, -.010, .070, najeon),
  make: dress('swell', { lac: URUSHI, wood: DEEP, woodD: URUSHI, brass: C(0xe9d3a4, .2, .8), iron: PEARL, pearl: URUSHI }, 0x9fe8ff, s => {
    for (let i = 0; i < 12; i++) { const a = i * 2.4; s.spin(Math.cos(a) * .0158, .034 + Math.sin(a) * .0158, -.470 - i * .008, [[-.0030, .0004], [0, .0026], [.0030, .0004]], PEARL, 7); } both(s, x => { for (let i = 0; i < 7; i++) { const a = -.9 + i * .30; s.at(x * .0196, .000, .225, 0, 0, 0, q => q.at(0, 0, 0, a + 1.2, 0, 0, u => u.slab([[.010, 0], [.030, .0052], [.052, 0], [.030, -.0052]], .0012, PEARL, .0005, { ns: 1 }))); } boss(s, x * .0200, .000, .225, .0090, C(0xe9d3a4, .2, .8), PEARL); }); tassel(s, 0, -.052, -.430, SILK(0xb8e8f0), .046, 1); cord(s, 0, -.004, -.050, -.430, SILK(0xe9d3a4)); }) };
// 새벽 일월오봉도: 왕의 뒤에 치던 병풍
const OCEAN = C(0x174a7a, .22, 0, 0, 19), PINE = C(0x1f6f63, .3, 0, 0, 19);
const ilwolSkin = { glow: [1, .82, .46],
  panel: panel(1024, 200, -.258, .100, -.008, .064, peaks),
  make: dress('dawn', { lac: PINE, lacR: OCEAN, woodD: C(0x7c1f18, .22, 0, 0, 17), brass: GOLD, pearl: OCEAN }, 0xffc85a, s => {
    for (let i = 0; i < 9; i++) { const z = -.27 - i * .018, a = Math.sin(i * 1.1) * .004; both(s, x => s.at(x * .0205, .018 + a, z, 0, 0, 0, q => { for (const [r, m] of [[.0090, C(0x8fd0ec, .3)], [.0052, WHITE]]) q.ring(0, 0, 0, r, .0014, m, 'x', 10, .15, 3.0, 4); })); } for (let i = 0; i < 5; i++) { const h = [.010, .014, .019, .014, .010][i]; s.at(0, .0755, -.045 - i * .028, 0, 0, 0, q => q.slab([[-.013, 0], [-.004, h * .7], [0, h], [.004, h * .7], [.013, 0]], .0055, i === 2 ? PINE : C(0x2f86a0, .3, 0, 0, 17), .0016, { ns: 1 })); } }) };
// 등대 천문도: 밤하늘 별자리를 새긴 돌판과 별빛
const NAVY = C(0x101c48, .2, 0, 0, 19), STARC = (e = 1) => glow(0xffe6a0, e);
const starSkin = { glow: [.80, .86, 1],
  panel: panel(1280, 256, -.275, .118, -.010, .064, starMap),
  make: dress('beacon', { lac: NAVY, lacB: NAVY, wood: C(0x1b2a5e, .24, 0, 0, 17), woodD: NAVY, brass: C(0xf0d48a, .22, .7), white: C(0x24367a, .24, 0, 0, 17), red: C(0x0d1538, .24, 0, 0, 17), iron: SILVER, pearl: NAVY }, 0xffe6a0, s => {
    for (let i = 0; i < 26; i++) { const a = i * 2.4, z = -.30 - i * .0185, r = .0268 - i * .00033; s.spin(Math.cos(a) * r, .036 + Math.sin(a) * r, z, [[-.0024, .0003], [0, .0016 + (i % 3) * .0006], [.0024, .0003]], STARC(1), 6); } both(s, x => { const P = [[.150, .020], [.176, .016], [.196, .030], [.220, .034], [.246, .042], [.268, .054], [.292, .050]].map(([z, y]) => [x * .0224, y - .012, z]); for (let i = 0; i < 6; i++) s.bend([P[i], P[i + 1]], .0008, STARC(.6), 4); P.forEach((p, i) => s.spin(p[0], p[1], p[2], [[-.0034, .0003], [0, .0026 + (i === 4 ? .001 : 0)], [.0034, .0003]], STARC(1), 8)); }); s.at(0, .100, -.075, 0, 0, 0, q => { for (const z of [-.105, .088]) q.ring(0, 0, z, .0296, .0016, STARC(.35), 'z', 24); }); }) };

/* ---------- 칼 ---------- */
// 은장도: 은빛 날과 옥 자루, 매듭 노리개
const JADE = C(0x8fd8b6, .14, 0, 0, 14), SIL = C(0xdfe6ee, .2, .6), RUBY = C(0xc8324a, .2);
const jade = { glow: [.62, 1, .80],
  make: s => knife(s, { wrap: JADE, metal: SIL, line: RUBY, steel: C(0xc6d2dc, .22, .6), edge: C(0xffffff, .12, .3), more: q => {
    for (const x of [-1, 1]) { const P = [[-.110, .001], [-.150, -.003], [-.196, .003], [-.242, .007]]; q.bend(P.map(([z, y]) => [x * .0049, y, z]), .0011, C(0xd8b45a, .25, .7), 5); P.forEach(([z, y], i) => { for (let k = 0; k < 5; k++) { const a = k * 1.2566 + i, r = .0052 - i * .0006; q.spin(x * .0050, y + Math.sin(a) * r, z + Math.cos(a) * r, [[-.0024, .0004], [0, .0026 - i * .0002], [.0024, .0004]], k % 2 ? JADE : C(0xf3c6d0, .3), 7, .35, 1); } q.spin(x * .0056, y, z, [[-.0018, .0003], [0, .0019], [.0018, .0003]], RUBY, 6, .5, 1); }); }
    for (const z of [-.030, 0, .030]) q.ring(0, 0, z, .0172, .0013, SIL, 'z', 18, 0, 6.2832, 5); q.bend([[0, -.016, .104], [.002, -.030, .110], [0, -.040, .108]], .0014, CORD[0], 5); q.ring(0, -.052, .108, .0095, .0032, JADE, 'x', 16, 0, 6.2832, 7); for (let k = 0; k < 3; k++) { const z = .108 + (k - 1) * .0095; tassel(q, 0, -.066, z, CORD[[0, 1, 2][k]], .046, .9); } } }) };
// 도깨비불: 밤빛 날에 푸른 불이 타오른다
const BLUE = (e = 1) => glow(0x4ab4ff, e), NIGHT = C(0x141a30, .22, .3);
const ember = { glow: [.36, .74, 1],
  make: s => knife(s, { wrap: C(0x1c2238, .6, 0, 0, 11, 22), metal: C(0x5f7ab8, .28, .7), line: BLUE(1), steel: NIGHT, edge: BLUE(.85), blade: { back: [[-.096, .0165], [-.140, .0185], [-.166, .0300], [-.176, .0205], [-.214, .0225], [-.240, .0345], [-.250, .0250], [-.286, .0310], [-.330, .0520]], edge: [[-.312, .0230], [-.282, .0010], [-.240, -.0125], [-.196, -.0200], [-.150, -.0190], [-.096, -.0185]] }, more: q => {
    for (const x of [-1, 1]) { for (const [z, y, l] of [[-.112, -.002, 1], [-.158, -.002, 1.15], [-.204, .002, 1], [-.248, .009, .8]]) q.bend([[x * .0050, y - .006 * l, z + .008 * l], [x * .0052, y + .001, z - .004 * l], [x * .0052, y + .004 * l, z + .002], [x * .0050, y + .011 * l, z - .012 * l]], t => .0023 * l * Math.sin(Math.PI * (t * .86 + .08)), BLUE(1), 5, .5); boss(q, x * .0168, 0, 0, .0062, BLUE(1), C(0x5f7ab8, .28, .7)); }
    for (let i = 0; i < 5; i++) { const a = -.7 + i * .35; q.bend([[0, Math.sin(a) * .020 * 1.2, -.092], [0, Math.sin(a) * .030 * 1.2, -.104 - Math.cos(a) * .004], [0, Math.sin(a) * .036 * 1.2, -.120 - (i % 2) * .008]], t => .0034 * (1 - t) + .0003, BLUE(.9), 6); } } }) };
// 서리꽃: 속이 비치는 얼음 날과 눈꽃 막이
const ICE = C(0xbfe6fb, .06, 0, .12, 16, 5), FROST = C(0xf6fdff, .5, 0, .10), COLD = (e = 1) => glow(0xa8e4ff, e);
const frost = { glow: [.70, .92, 1],
  make: s => knife(s, { wrap: C(0xe8f1f8, .5, 0, 0, 11, 22), metal: C(0xd8e8f4, .16, .5), line: COLD(1), steel: ICE, edge: FROST, blade: { back: [[-.096, .0170], [-.140, .0235], [-.190, .0200], [-.236, .0275], [-.286, .0290], [-.334, .0440]], edge: [[-.312, .0150], [-.268, -.0040], [-.226, -.0225], [-.178, -.0170], [-.132, -.0250], [-.096, -.0170]] },
    guard: (q, m) => { q.spin(0, 0, -.0905, [[-.0040, .0100], [-.0020, .0150], [.0020, .0150], [.0040, .0100]], m, 6, .7, 1); for (let i = 0; i < 6; i++) q.at(0, 0, -.0905, 0, 0, i * 1.0472, u => { u.at(0, .018, 0, 0, 0, 0, v => v.box(0, 0, 0, .0038, .026, .0040, FROST, .001)); for (const k of [-1, 1]) u.at(k * .0052, .022, 0, 0, 0, -k * .9, v => v.box(0, 0, 0, .0030, .012, .0034, COLD(.7), .0008)); }); }, more: q => {
    for (const [z, y, l, a] of [[-.120, .018, .022, .5], [-.150, .020, .016, .8], [-.206, .020, .018, .6], [-.130, -.022, .014, 2.6]]) q.at(0, y, z, a, 0, 0, u => u.spin(0, 0, 0, [[-l, .0004], [-l * .55, .0050], [.004, .0056], [.008, .001]], ICE, 6, .7, 1)); for (const x of [-1, 1]) for (const [z, y, r] of [[-.128, .000, .0105], [-.176, .002, .0085], [-.222, .004, .0070], [-.262, .012, .0050]]) for (let k = 0; k < 3; k++) q.at(x * .0050, y, z, k * 1.0472, 0, 0, u => u.box(0, 0, 0, .0010, .0011, r * 2, COLD(1), .0004)); } }) };
void X; void sunDisk;
export default { pebble_mask: maskSkin, bolt_fire: fireSkin, ripple_dancheong: danSkin, gravel_jangseung: jangSkin, rapids_jogak: jogakSkin, swell_najeon: pearlSkin, dawn_ilwol: ilwolSkin, beacon_star: starSkin, hook_jade: jade, hook_blaze: ember, hook_frost: frost };
