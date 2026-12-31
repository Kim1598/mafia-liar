// 일월오봉도 새벽 '병풍이 열린다': 접힌 병풍이 북소리마다 한 폭씩 펼쳐지고, 다섯 봉우리가 그림 앞으로 솟는다. 해와 달이 함께 떠올라 온 세상을 비춘 뒤, 병풍은 다시 차곡차곡 접힌다
import { peak, peaks, sunDisk } from '../skin/figures2.js';
import { canvas, dot } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { Motion, Atlas, Sheet, R, TAU, cl, ss, mix, out } from './kit.js';
const N = 6, PW = .92, PH = 2.76, SUN = [2.8, .75, .25], MOON = [1.9, 1.9, 1.5];
// 봉우리: [가로, 키, 앞으로 나온 만큼, 그림]
const PK = [[-1.95, 1.35, .55, 1], [1.95, 1.35, .55, 1], [-1.02, 1.75, .80, 0], [1.02, 1.75, .80, 0]];
export class Ilwol extends Motion {
  async make(rest) {
    const A = new Atlas(1536, 440, this.low); for (const n of [0, 1, 2]) { A.add('p' + n, 330, 440, c => peak(c, n), 1.60, .5, .47); await rest(); } A.add('s', 256, 256, c => sunDisk(c, 0), 1.08); A.add('m', 256, 256, c => sunDisk(c, 1), 1.08); this.c = this.cards(A, 10); this.c.u.uEd.value.set(0, 0, 0); this.c.u.uLi.value = .85; await rest(1);
    // 병풍 그림: 여섯 폭에 이어지는 일월오봉도와 비단 테두리
    const k = this.low ? .5 : 1, v = canvas(1536 * k, 768 * k), c = v.getContext('2d'); c.scale(k, k); c.fillStyle = '#1c2f52'; c.fillRect(0, 0, 1536, 768); c.save(); c.translate(0, 62); peaks(c, 1536, 610); c.restore(); await rest(); for (let i = 0; i < N; i++) { const x = i * 256; c.fillStyle = '#1c2f52'; c.fillRect(x, 0, 256, 62); c.fillRect(x, 672, 256, 96); c.fillStyle = '#7d1f1a'; c.fillRect(x + 12, 690, 232, 62); for (let j = 0; j < 5; j++) { dot(c, x + 36 + j * 46, 721, 15, '#d8a43a'); dot(c, x + 36 + j * 46, 721, 9, '#7d1f1a'); } for (let j = 0; j < 7; j++) dot(c, x + 24 + j * 35, 32, 6, '#d8a43a'); c.strokeStyle = '#d8a43a'; c.lineWidth = 5; c.strokeRect(x + 10, 62, 236, 610); c.fillStyle = '#2a1509'; c.fillRect(x, 0, 8, 768); c.fillRect(x + 248, 0, 8, 768); c.fillRect(x, 0, 256, 7); c.fillRect(x, 758, 256, 10); } const t = texOf(v); this.tx.push(t); await rest(1);
    this.p = Array.from({ length: N }, (_, i) => new Sheet(this, t, { nx: 2, ny: 6, back: [.26, .13, .07], rect: [i / N, 0, 1 / N, 1], shine: .06 })); await rest(1);
  }
  beat(i) { const f = this.fx; for (let k = 0; k < (i ? 7 : 14) * f.k; k++) { const a = R() * TAU, P = this.fix((R() - .5) * (i ? 4 : 1), .1, -.8); f.p({ x: P[0], y: P[1], z: P[2], vx: Math.cos(a) * 1.8, vy: .3 + R() * .6, vz: Math.sin(a) * 1.8, k: 2, add: 0, s0: .15, s1: .6, life: .7, c: [.52, .46, .40], a: .30, dr: 2.4 }); } }
  burst() { const f = this.fx, P = this.at(0, 2.6, .8); f.light(...P, 24, [8, 5.4, 2.6], 1.0); this.leaves(30, ...this.at(0, 2.9, -.3), 4.2, 2.4, [[.95, .72, .22], [.85, .16, .10], [.92, .90, .80]], { life: 1.7, add: .3 }); }
  play(t, dt) {
    const f = this.fx, S = f.S2 ||= [], { x, y, z } = this, O = this.O.value, hit = this.cue.hit, q = t - this.cue.top;
    // 폭과 폭 사이의 꺾임: 접히면 거의 직각, 펴지면 살짝. 북소리마다 바깥으로 펴진다
    const FO = 1.52, OP = .40, al = i => { const g = Math.min(i, N - 1 - i), a = hit[3 - g] ?? hit[1], b = 2.66 + (2 - g) * .20; return mix(mix(FO, OP, out((t - a) / .24)), FO, ss(b, b + .22, t)); }, X = [0], Z = [0]; for (let i = 0; i < N; i++) { const a = al(i); X.push(X[i] + Math.cos(a) * PW); Z.push(Z[i] + (i % 2 ? -1 : 1) * Math.sin(a) * PW); }
    const mx = (X[0] + X[N]) / 2, mz = Z.reduce((a, b) => a + b, 0) / (N + 1), drop = (1 - out(t / .12)) * 1.6, fade = Math.min(ss(0, .08, t), 1 - ss(3.34, 3.58, t)), F = (a, b, d) => { const p = this.fix(a, b, d); return [p[0] - O.x, p[1] - O.y, p[2] - O.z]; };
    this.p.forEach((s, i) => { s.u.uAl.value = fade; s.u.uGl.value.set(1, .86, .6, .30 * Math.exp(-Math.abs(q) * 3) * (q > -.3) + .10 * ss(1.8, 2.1, t) * (1 - ss(2.5, 2.8, t))); if (fade <= 0) { s.m.visible = false; return; } s.set((u, v) => F(mix(X[i], X[i + 1], u) - mx, .03 + v * PH + drop, -1.0 + mix(Z[i], Z[i + 1], u) - mz)); });
    // 그림 앞으로 솟는 봉우리들. 떠날 때는 제자리로 눕는다
    PK.forEach(([r, h, d, n], i) => { const v = out((t - 1.18 - i * .07) / .34) * (1 - ss(2.36 + i * .04, 2.60 + i * .04, t)); if (v > .01) this.c.put('p' + n, ...this.fix(r, h * (v * .5 - .5 * (1 - v)), -.75 + d * .5), h, { m: 1, a: 1, g: .02 + .12 * Math.exp(-Math.abs(q) * 3), o: -1 }); }); { const v = out((t - 1.46) / .30) * (1 - ss(2.32, 2.58, t)), h = 2.25; if (v > .01) this.c.put('p2', ...this.fix(0, h * (v * .5 - .5 * (1 - v)), -.55), h, { m: 1, g: .02 + .12 * Math.exp(-Math.abs(q) * 3), o: 1 }); }
    // 폭포: 봉우리의 흰 줄기를 따라 물빛이 흘러내린다
    if (t > 1.6 && t < 2.45) for (const [r, h, d] of [[-1.02, 1.75, .80], [1.02, 1.75, .80], [0, 2.25, .55]]) for (let i = 0; i < 3; i++) { const v = (t * 1.5 + i / 3 + r) % 1; this.glow(...this.fix(r, h * (.88 - v * .84), -.55 + d * .5 - .1), .10, [1.4, 2.2, 2.6], .7 * Math.sin(v * 3.14)); }
    // 해와 달
    const rise = out((t - 1.42) / .62), set = ss(2.42, 2.86, t); if (t > 1.42 && set < 1) for (const s of [-1, 1]) { const r = s * mix(1.72, 1.95, rise), h = mix(1.9, 3.75, rise) - set * 1.9, C = s > 0 ? SUN : MOON, P = this.fix(r, h, -1.35), a = cl((t - 1.42) * 6) * (1 - ss(.6, 1, set)); this.c.put(s > 0 ? 's' : 'm', ...P, 1.25, { a, g: .15 + .5 * Math.exp(-Math.abs(q) * 5), c: s > 0 ? [1.15, .85, .72] : [.98, .96, .86], o: 6 }); this.glow(...P, 1.8, C, .42 * a); if (q > 0) for (let i = 0; i < 12; i++) { const n = i / 12 * TAU + q * .25 * s, l = (i % 2 ? .9 : 1.5) * out(q / .5); this.beam(...this.fix(r + Math.cos(n) * .72, h + Math.sin(n) * .72, -1.35), .05, this.s0[0] * Math.cos(n), Math.sin(n), this.s0[1] * Math.cos(n), l, C, .5 * (1 - ss(.35, .8, q))); } }
    // 앞에 선 사람을 감싸는 새벽빛
    { const v = ss(1.2, 1.9, t) * (1 - ss(2.1, 2.5, t)); if (v > 0) { this.glow(...this.at(0, 1.35, .1), 1.5, [2.4, 1.6, .7], .34 * v); if (R() < dt * 40 * f.k) { const a = R() * TAU; f.p({ x: x + Math.cos(a) * .4, y: y + .4 + R() * 1.4, z: z + Math.sin(a) * .4, vy: 1.2 + R() * 1.4, k: 0, s0: .032, s1: .008, life: .9, c: [2.6, 1.8, .7] }); } } }
    const e = ss(.1, .5, t) * (1 - ss(2.9, 3.4, t)), g = ss(1.5, 1.9, t); f.steady('fin', ...this.at(0, 2.2, 1.2), 11, [mix(1.0, 2.6, g) * e, mix(.9, 1.8, g) * e, mix(.8, 1.0, g) * e], 2); void S;
  }
}
