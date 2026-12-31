// 단청 파랑 '연꽃 봉오리': 종소리마다 바닥에 단청이 한 겹씩 그려지고, 누웠던 꽃잎이 일어나 봉오리로 감싼다. 봉오리는 한 점으로 줄어 물방울이 되고, 떨어진 자리의 물결이 무늬를 씻어 간다
import { lotus } from '../skin/figures2.js';
import { Motion, Atlas, Petals, R, TAU, ss, mix, out, cl } from './kit.js';
const GRN = [.10, .46, .30], BLU = [.10, .24, .76], RED = [.84, .15, .08], GLD = [.95, .60, .10];
// 꽃잎 세 겹: 개수, 길이, 밑동 반지름, 너비, 색 둘, 돋는 때
const LAY = [[8, 2.45, .50, 1.02, GRN, BLU, .8, 1.02, -1.62], [6, 3.15, .38, 1.12, BLU, RED, 1.2, .95, -1.98], [5, 3.62, .26, 1.16, RED, GLD, 1.6, .86, -1.92]];
const RING = [['a', 1.5, 0], ['b', 2.7, .4], ['a', 3.9, .8], ['b', 5.2, 1.2]];
export class Lotus extends Motion {
  async make(rest) { const A = new Atlas(1280, 520, this.low); for (const [id, w, n, k, s] of [['a', 500, 8, 0, 2.08], ['b', 500, 10, 1, 2.08], ['s', 250, 6, 0, 1.03]]) { A.add(id, w, w, c => lotus(c, n, k), s); await rest(); } this.c = this.cards(A, 8); this.c.u.uEd.value.set(.6, 1.8, 2.2); this.c.u.uLi.value = .72; this.p = new Petals(this, 24, { order: 4 }); await rest(1); }
  burst() { const f = this.fx; f.light(this.x, this.y + 1.6, this.z, 12, [3.2, 2.2, 1.0], .7); }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, P = this.p, u = P.u, drop = ss(3.02, 3.16, t), rip = t - 3.14;
    // 바닥의 단청: 안쪽부터 한 겹씩. 끝에는 물결이 지나간 데부터 씻긴다
    RING.forEach(([id, s, at], i) => { const v = t - at; if (v < 0) return; const k = out(v / .5), w = rip > 0 ? 1 - ss(0, 1, (rip * 9 - s * .5) / .9 + .4) : 1; this.c.put(id, x, y + .022 + (3 - i) * .008, z, s * mix(.55, 1, k), { m: 3, b: Math.PI / 2, r: (i % 2 ? -1 : 1) * ((1 - k) * 1.4 + t * .10), a: Math.min(1, v * 5) * w, g: .45 * Math.exp(-v * 5), o: 30 + i }); });
    // 꽃잎: 누운 채 돋고, 일어나 오므린다
    const cls = ss(1.42, 2.02, t), pt = ss(2.56, 3.02, t), sp = this.a0 + t * .22 + 1.1 * cls + 5 * pt * pt; u.uK.value = Math.max(.012, 1 - pt); u.uC.value.set(0, mix(.04, 1.75, pt), 0); u.uAl.value = 1 - ss(2.98, 3.04, t); u.uGl.value = .10 + .9 * Math.exp(-Math.abs(t - 2.02) * 5) * .5 + 1.6 * pt;
    if (t < 3.05) LAY.forEach(([n, L, r, w, c0, c1, at, op, cu], j) => { for (let i = 0; i < n; i++) { const v = t - at + .28 - i * .012; if (v <= 0) continue; const g = out(v / .42), e = cl(cls * 1.18 - (2 - j) * .09), q = e * e * (3 - 2 * e); P.put(mix(.03, 0, q) - (pt > 0 ? 1.35 * pt : 0), L * mix(.08, 1, g) * (.80 + .20 * q), (j % 2 ? -sp : sp) * .4 + (i + j * .5) / n * TAU, mix(1.44, op, q), mix(.16, cu, q), mix(r * 2.1, r, q), i % 2 ? c1 : c0, w * mix(.55, 1, g)); } });
    // 봉오리 속에서 새어 나오는 빛, 한 점, 물방울, 물결
    if (cls > 0 && t < 3.05) this.glow(x, y + mix(1.5, 1.75, pt), z, mix(1.7, .35, pt), [1.9, 1.2, .5], .30 * cls + .5 * pt); if (t > 2.9 && rip < .02) { const Y = mix(1.75, .05, drop * drop); this.glow(x, y + Y, z, .17, [.7, 1.9, 2.4], 1); this.glow(x, y + Y + .10 + .3 * drop, z, .09, [.6, 1.6, 2.2], .7 * drop); }
    if (rip > 0) for (let i = 0; i < 3; i++) { const v = (rip - i * .06) / .36; if (v > 0 && v < 1) f.ring(x, y + .05, z, .15 + 3.4 * v, [.5, 1.7, 2.2], (1 - v) * (.9 - i * .25), .025); }
    const e = 1 - ss(2.7, 3.2, t); f.steady('fin', x, y + 1.4, z, 8, [mix(.8, 2.6, cls) * e, 1.7 * e, mix(1.4, .9, cls) * e], 2);
    this.em += dt * f.k * (t > 1.9 && t < 2.7 ? 1 : 0); while (this.em > .03) { this.em -= .03; const n = R() * TAU, r = .5 + R() * .9; f.p({ x: x + Math.cos(n) * r, y: y + 2.4 + R() * .7, z: z + Math.sin(n) * r, vy: -.7 - R() * .5, k: 0, s0: .028, s1: .008, life: 1.2, c: [2.4, 1.7, .6], fi: .2 }); }
  }
}
