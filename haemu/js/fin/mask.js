// 하회탈 몽돌 '탈춤': 쓰러진 자리에서 탈꾼이 일어나 장단마다 한 바퀴 돌며 탈을 바꿔 쓴다. 한바탕 웃고, 절하고, 등을 돌려 걸어 나간다
import { mask, OB } from '../skin/figures2.js';
import { ink, shape, dot, at } from '../skin/brush.js';
import { Motion, Atlas, R, TAU, cl, ss, mix, out } from './kit.js';
const K = '#1b1310', CLO = '#f7f3e8', SHD = '#cfc7b4', OBC = [[.85, .10, .08], [.95, .62, .08], [.10, .26, .70], [.92, .88, .78], [.10, .46, .28]];
// 흰 도포에 긴 한삼. po: 0 왼쪽 위로, 1 두 팔 높이, 2 오른쪽 위로, 3 절, 4·5 뒷모습 걸음. 발끝이 y 150, 머리 꼭대기가 y -150쯤
function tal(c, po, n, m) {
  const cu = (P, w) => { ink(c, P, t => mix(w[0], w[1], t) + 5, K); ink(c, P, t => mix(w[0], w[1], t), CLO); }, back = po > 3;
  // 소매: 어깨에서 손목까지, 그다음 길게 나부끼는 한삼
  const arm = (s, up) => { const P = up ? [[s * 26, -62], [s * 66, -96], [s * 92, -140]] : [[s * 26, -58], [s * 72, -44], [s * 98, -10]], H = up ? [[s * 90, -136], [s * 118, -168], [s * 150, -150], [s * 160, -106], [s * 142, -66]] : [[s * 97, -14], [s * 124, 16], [s * 118, 58], [s * 138, 92], [s * 128, 124]]; cu(H, [27, 40]); ink(c, H, t => 7 * (1 - t) + 1, SHD); cu(P, [34, 46]); ink(c, [[P[2][0] - s * 14, P[2][1] + 12], P[2], [P[2][0] + s * 12, P[2][1] - 12]], 9, '#2f62b8'); };
  const legs = L => { for (const [s, x, y, k] of L) { ink(c, [[s * 15, 44], [s * (18 + k), (44 + y) / 2 + 6], [x, y - 12]], t => 31 - t * 9, K); ink(c, [[s * 15, 44], [s * (18 + k), (44 + y) / 2 + 6], [x, y - 12]], t => 26 - t * 9, '#efe9da'); shape(c, [[x - 17, y - 12], [x + 4 * s, y - 20], [x + 17 + 6 * s, y - 8], [x + 15 + 6 * s, y + 3], [x - 15 + 4 * s, y + 3]], '#f4efe4', 3, K); ink(c, [[x - 13 + 3 * s, y], [x + 14 + 5 * s, y]], 5, '#2b2320'); } };
  const robe = (w, h, d) => shape(c, [[-30, -72], [30, -72], [40, -30], [37, 10], [w + d, h], [w * .4 + d, h + 9], [-w * .4 + d, h + 9], [-w + d, h], [-37, 10], [-40, -30]], CLO, 4, K, q => { for (let i = -3; i <= 3; i++) ink(q, [[i * 8, -8], [i * 14 + d * .5, 50], [i * w / 3.2 + d, h + 6]], 4, SHD); });
  if (po === 3) { // 두 팔을 벌리고 허리 숙여 절한다: 정수리의 상투가 보이고 탈은 땅을 본다
    legs([[-1, -26, 148, 0], [1, 26, 148, 0]]); robe(60, 112, 0);
    for (const s of [-1, 1]) { const H = [[s * 122, 2], [s * 148, 34], [s * 140, 82], [s * 156, 128]]; cu(H, [27, 38]); ink(c, H, t => 7 * (1 - t) + 1, SHD); cu([[s * 30, -30], [s * 80, -28], [s * 126, 4]], [36, 44]); ink(c, [[s * 112, 18], [s * 134, -12]], 9, '#2f62b8'); }
    shape(c, [[-50, -28], [-30, -52], [0, -58], [30, -52], [50, -28], [42, 6], [0, 18], [-42, 6]], CLO, 4, K, q => { for (const s of [-1, 1]) ink(q, [[s * 12, -50], [s * 26, -20], [s * 24, 14]], 5, SHD); });
    at(c, 0, 34, .46, 0, q => mask(q, n, m), 1, .62); shape(c, [[-31, 26], [-33, 2], [-18, -18], [0, -22], [18, -18], [33, 2], [31, 26], [0, 14]], '#1d1613', 3, K); ink(c, [[-32, 12], [0, 2], [32, 12]], 6, '#e9d9b0'); dot(c, 0, -20, 12, K); dot(c, 0, -22, 8.5, '#3a2c26'); return; }
  legs(back ? po === 4 ? [[-1, -20, 148, 0], [1, 26, 128, 6]] : [[1, 20, 148, 0], [-1, -26, 128, 6]] : po === 0 ? [[1, 22, 148, 0], [-1, -42, 104, 22]] : po === 2 ? [[-1, -22, 148, 0], [1, 42, 104, 22]] : [[-1, -44, 144, 6], [1, 44, 144, 6]]);
  if (back) { cu([[-30, -56], [-52, -20], [-46, 24], [-56, 74], [-48, 104]], [34, 36]); cu([[30, -56], [52, -20], [46, 24], [56, 74], [48, 104]], [34, 36]); }
  robe(back ? 56 : po === 1 ? 74 : 62, 100, back ? 0 : po === 0 ? 12 : po === 2 ? -12 : 0); if (!back) { arm(-1, po === 0 || po === 1); arm(1, po === 2 || po === 1); }
  // 붉은 띠와 늘어진 매듭
  ink(c, [[-37, 4], [0, 12], [37, 4]], 13, K); ink(c, [[-37, 4], [0, 12], [37, 4]], 9, '#d8342b'); if (!back) for (const s of [-1, 1]) ink(c, [[s * 3, 12], [s * 13, 40], [s * 9, 72]], 9, s > 0 ? '#2f62b8' : '#d8342b'); else ink(c, [[0, 12], [4, 40], [-3, 78]], 9, '#2f62b8');
  if (back) { shape(c, [[-31, -112], [-24, -146], [0, -156], [24, -146], [31, -112], [22, -84], [-22, -84]], '#1d1613', 3, K); ink(c, [[-30, -118], [0, -108], [30, -118]], 6, '#e9d9b0'); ink(c, [[-3, -110], [-9, -88], [-5, -66]], 5, '#e9d9b0'); ink(c, [[3, -110], [10, -90], [6, -70]], 5, '#e9d9b0'); }
  else { if (n !== 1) ink(c, [[-24, -80], [0, -72], [24, -80]], 6, SHD); at(c, 0, -116, .47, po === 0 ? -.16 : po === 2 ? .16 : 0, q => mask(q, n, m)); }
}
// 멍석
const mat = c => { dot(c, 0, 0, 120, '#6e4a1c'); for (let i = 0; i < 15; i++) { c.lineWidth = 5.2; c.strokeStyle = i % 5 === 3 ? '#a8452c' : i % 2 ? '#c99a4e' : '#dcb468'; c.beginPath(); c.arc(0, 0, 116 - i * 7.6, 0, TAU); c.stroke(); } for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; ink(c, [[Math.cos(a) * 8, Math.sin(a) * 8], [Math.cos(a) * 118, Math.sin(a) * 118]], 1.3, 'rgba(80,48,16,.45)', { raw: 1 }); } };
// 박자마다 [모습, 옆걸음]
const FR = [['f0', -.75], ['f1', .65], ['f2', -.55], ['f3', .45], ['f4', 0]];
export class Mask extends Motion {
  async make(rest) { const A = new Atlas(1700, 1130, this.low); for (const [id, po, n, m] of [['f0', 0, 0, .2], ['f1', 2, 1, 0], ['f2', 0, 2, .6], ['f3', 2, 0, .2], ['f4', 1, 0, .1]]) { A.add(id, 340, 420, c => tal(c, po, n, m), 1.0, .5, .56); await rest(); } for (const [id, po, m] of [['f5', 1, .9], ['f6', 3, 0], ['f7', 4, 0], ['f8', 5, 0]]) { A.add(id, 340, 420, c => tal(c, po, 0, m), 1.0, .5, .56); await rest(); } A.add('mt', 262, 262, mat, 1.06); for (const n of [0, 1, 2]) A.add('m' + n, 250, 270, c => mask(c, n, n === 2 ? .7 : .4), 1.06, .5, .47); this.c = this.cards(A, 12); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = .80; await rest(1); }
  begin() { this.pz = 0; }
  beat(i) { const f = this.fx, P = this.fix(FR[i][1], .06, .2); for (let k = 0; k < 9 * f.k; k++) { const a = R() * TAU; f.p({ x: P[0], y: P[1], z: P[2], vx: Math.cos(a) * 1.7, vy: .25 + R() * .5, vz: Math.sin(a) * 1.7, k: 2, add: 0, s0: .14, s1: .5, life: .6, c: [.60, .50, .36], a: .34, dr: 2.6, vr: 1.2 }); } }
  // 얼쑤: 색종이가 하늘에서 천천히 내린다
  burst() { const f = this.fx, P = this.fix(0, 4.4, 0); for (let i = 0; i < 70 * f.k; i++) f.p({ x: P[0] + (R() - .5) * 5, y: P[1] + R() * 1.6, z: P[2] + (R() - .5) * 3, vx: (R() - .5) * .8, vy: -.4 - R() * .5, vz: (R() - .5) * .8, g: .35, dr: .5, k: 6, add: .1, s0: .10 + R() * .04, s1: .09, life: 1.9 + R() * .7, c: OBC[i % 5], a: 1, vr: (R() - .5) * 9, fi: .06 }); f.light(this.x, this.y + 2.6, this.z, 12, [2.4, 1.9, 1.1], .8); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, H = this.cue.hit, top = this.cue.top, e = 1 - ss(3.15, 3.55, t), wo = out(t / .35); void dt;
    // 멍석이 펴졌다가 탈꾼이 나가면 말끔히 걷힌다
    this.c.put('mt', x, y + .03, z, 4.6 * wo, { m: 3, b: Math.PI / 2, r: (1 - wo) * -5, a: e, o: 30 });
    let id, r = 0, d = 0, w = 1, hop = 0, s = 3.9, a = ss(.02, .20, t); const T = [...H, top];
    if (t < 2.32) { // 장단마다 한 바퀴 돌아 다른 탈이 된다. 박 사이에는 가볍게 뛰어 옆으로 옮긴다
      let i = 0; while (i < 4 && t >= T[i + 1]) i++; const v = t - T[i], q = i < 4 ? cl((t - T[i + 1] + .24) / .24) : 0, spin = cl(v / .16); id = FR[i][0]; r = mix(FR[i][1], i < 4 ? FR[i + 1][1] : 0, ss(0, 1, q)); hop = .34 * Math.sin(q * Math.PI); w = i || v > .16 ? (v < .16 ? Math.sin(spin * Math.PI / 2) : Math.cos(q * Math.PI / 2)) : 1; w = Math.max(.05, w);
      if (i === 4) { const L = t - top; id = L < .72 && Math.floor(L / .12) % 2 === 0 ? 'f5' : 'f4'; s = 3.9 * mix(1, 1.10, out(L / .3)); w = Math.max(.05, Math.sin(cl(L / .16) * Math.PI / 2)); }
    } else if (t < 2.72) { id = 'f6'; } else { // 등을 돌려 뒤뚱뒤뚱 걸어 나간다
      const v = t - 2.72; id = 'f' + (7 + (Math.floor(v / .15) & 1)); w = Math.max(.05, Math.sin(cl(v / .14) * Math.PI / 2)); d = -6.4 * v ** 1.15; hop = .06 * Math.abs(Math.sin(v / .15 * Math.PI)); a = 1 - ss(3.25, 3.58, t); }
    const P = this.fix(r, s * .5 + hop - .04, d + .15); this.c.put(id, ...P, s * 1.12, { m: 1, x: w, a }); f.blob(P[0], y + .05, P[2], .5 * a, .7);
    f.steady('fin', x, y + 2.2, z, 9, [2.0 * e, 1.5 * e, .9 * e], 2);
  }
}
void OB;
