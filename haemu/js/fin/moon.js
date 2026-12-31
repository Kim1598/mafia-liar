// 달항아리 몽돌 '달맞이': 위아래 사발이 하나로 만난 항아리가 깨지지 않고 그대로 보름달이 되어 떠오른다. 강강술래가 풀려 나가면 구름이 달을 덮어 등불처럼 꺼진다
import { plum, moon, cloud } from '../skin/figures.js';
import { canvas, at, dot } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { dancer } from './figs.js';
import { Motion, Atlas, Pot, prof, R, TAU, cl, ss, mix, out } from './kit.js';
const JAR = prof([[.40, 0], [.47, .05], [.62, .19], [.95, .55], [1.13, 1.04], [1.12, 1.24], [.95, 1.68], [.68, 2.00], [.56, 2.10], [.55, 2.19], [.52, 2.18]]), RB = 1.32;
const BALL = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * Math.PI; return [Math.max(.004, Math.sin(a) * RB), 1.1 - Math.cos(a) * RB]; });
const SILVER = [1.7, 1.9, 2.4], CREAM = [2.4, 2.1, 1.35], KNIT = [{}, { top: '#f6d23f', skirt: '#2f5fb8', dark: '#1c3f86' }, { top: '#7fd0b0', skirt: '#f0e6d8', dark: '#c9b79c', tie: '#7b2fa0' }], N = 12, RAD = 2.35, W = 2 * RAD * Math.sin(Math.PI / N);
export const WHITE = `uniform float uIn, uMo, uSe; uniform sampler2D tS; void paint(vec2 u, vec3 N, vec3 V, bool bk, inout vec3 c, inout vec3 e, inout float g){ float n = fb(u * vec2(12., 7.)); vec3 k = mix(vec3(.44, .47, .56), vec3(.70, .68, .62), clamp(n * .5 + .5 * smoothstep(-.9, .8, N.y), 0., 1.)) * (.66 + .34 * pow(max(dot(N, V), 0.), .7)); vec4 t = texture(tS, vec2(u.x * 2., u.y)); vec3 w = t.rgb / max(t.a, .01); w *= w; float q = fb(u * vec2(16., 10.)), on = smoothstep(q - .10, q + .10, uIn * 1.2 - .1) * (bk ? 0. : 1.) * (1. - uMo); k = mix(k, w * .9, t.a * on); e += vec3(.4, .8, 2.2) * t.a * on * (1. - on) * 3.; float s = abs(u.y - .5); k *= 1. - .10 * smoothstep(.010, .0, s) * (1. - uMo); e += vec3(1.6, 1.7, 2.0) * smoothstep(.030, .0, s) * uSe; vec3 m = mix(vec3(.62, .56, .42), vec3(.86, .80, .64), smoothstep(.30, .62, fb(u * vec2(9., 5.) + 4.))) * (.80 + .20 * max(dot(N, V), 0.)); k *= 1. - uMo; e += m * uMo * 1.25; c = k; g = (bk ? .3 : 1.) * (1. - uMo); }`;
export class Moon extends Motion {
  async make(rest) {
    const lo = this.low, A = new Atlas(2048, 704, lo); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) { A.add('d' + k + i, 212, 204, c => dancer(c, i / 4, KNIT[k]), 1); await rest(); } for (const k of [0, 1]) { A.add('m' + k, 260, 260, c => moon(c, k), 1.05); await rest(); } A.add('c0', 340, 170, c => cloud(c, { fill: 'rgba(214,224,246,.88)', line: '#8fa3cf', w: 4 }), 1.55, .5, .62); A.add('c1', 340, 170, c => cloud(c, { fill: 'rgba(150,166,214,.90)', line: '#eef3ff', w: 5 }), 1.55, .5, .62); this.c = this.cards(A, 40); this.c.u.uEd.value.set(0, 0, 0); await rest(1);
    const k = lo ? .5 : 1, v = canvas(1024 * k, 512 * k), c = v.getContext('2d'); c.scale(k, k); at(c, 330, 262, 1.95, -.05, q => plum(q, '#1f3f8f', '#8fabe0')); await rest(); dot(c, 800, 210, 74, '#8fabe0'); dot(c, 800, 210, 65, '#f3f1ea'); at(c, 850, 330, 1.0, .1, q => plum(q, '#1f3f8f', '#8fabe0'), -1); this.sg = texOf(v, 1); this.tx.push(this.sg); await rest(1);
    this.pot = new Pot(this, WHITE, { uIn: { value: 0 }, uMo: { value: 0 }, uSe: { value: 0 }, tS: { value: this.sg } }, { shards: 12, h: 1.01 });
  }
  begin() { const u = this.pot.u; this.sp = 0; u.uB.value = u.uX.value = u.uTr.value = 0; u.uZi.value = this.zone(); u.uAm.value.set(.60, .62, .68); this.wk = this.a1 = 0; }
  // 손을 잡고 도는 줄. d는 줄을 따라 잰 거리: 0까지는 동그라미, 넘으면 곧은 길로 풀려 나간다
  line(d) { const a = this.a1 - Math.min(0, d) / RAD, c = Math.cos(a), s = Math.sin(a), e = Math.max(0, d); return [this.x + c * RAD + s * e, this.z + s * RAD - c * e, Math.atan2(c, s), e]; }
  play(t, dt) {
    const f = this.fx, u = this.pot.u, { x, y, z } = this, S = f.S2 ||= [];
    // 아래 사발이 자라고, 위 사발이 내려와 덮이고, 그림이 스미고, 속에 달빛이 찬다
    const s = out(t / .5), gap = 1.0 * (1 - ss(.10, .62, t)), up = ss(1.24, 2.45, t), mo = ss(1.24, 1.95, t), Y = .04 + 3.0 * up; this.pot.shape([[JAR, Math.max(.01, s) * (1 - mo)], [BALL, mo]]); this.sp += dt * mix(2.4, .25, ss(.6, 2.0, t)); u.uSp.value = this.sp; u.uGap.value = gap * .5; u.uY.value = gap * .5 + Y; u.uIn.value = ss(.62, 1.24, t); u.uSe.value = Math.exp(-Math.abs(t - .64) * 7) * (t > .3); u.uMo.value = mo;
    // 다 차오른 달에는 절구질하는 토끼가 비친다
    const C = this.g.cam.position, P = [x, y + Y + 1.1, z], dx = C.x - P[0], dy = C.y - P[1], dz = C.z - P[2], D = Math.hypot(dx, dy, dz) || 1, near = RB * 1.03 / D, face = 2 * (D - RB * 1.03) * Math.tan(Math.asin(Math.min(.95, RB / D))) * 1.06, on = ss(1.80, 2.15, t), dim = 1 - ss(2.95, 3.55, t); this.pot.m.visible = on < 1;
    if (on > 0) this.c.put('m' + (Math.floor(t / .31) & 1), P[0] + dx * near, P[1] + dy * near, P[2] + dz * near, face, { a: on * (on < 1 ? 1 : dim), c: [.70 * mix(.45, 1, dim), .68 * mix(.45, 1, dim), .62 * mix(.55, 1, dim)], o: 4 });
    S.push([[...P, RB * 2.5], [0, 0, 0, 0], [1.5, 1.45, 1.35, .035 * mo * dim], [4, 0, 1, 0]]); this.glow(...P, RB * 2.6, [.30, .32, .42], .13 * mo * dim); f.steady('mo', P[0], P[1] - .4, P[2], 13, [1.6 * mo * dim, 1.6 * mo * dim, 1.7 * mo * dim], 2);
    // 강강술래: 느린 세 박으로 돌다가 앞사람부터 줄이 풀려 나간다
    this.wk += dt * mix(1.5, 4.4, ss(.3, 2.4, t)); const go = Math.max(0, t - 1.98), run = go * go * 2.6 + go * 2.2; if (t < 1.98 || !this.a1) this.a1 = this.a0 - this.wk / RAD;
    for (let i = 0; i < N; i++) { const o = out((t - .16 - i * .03) / .45); if (o <= 0) continue; const [X, Z, ya, e] = this.line(run - i * W - W * .5), h = W * 1.02, st = t * 1.61 + i * .25, hop = .05 * Math.abs(Math.sin(st * TAU / 2)); this.c.put('d' + i % 3 + (Math.floor(st * 2) & 3), X, y + h * .47 * o + hop, Z, h * mix(.4, 1, o), { m: 3, y: ya, a: o * (1 - ss(1.2, 3.6, e)) * (1 - ss(3.2, 3.6, t)), c: [.95, .97, 1.05] }); }
    // 구름이 양쪽에서 흘러와 달을 덮는다
    for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1, k = ss(1.75 + i * .06, 3.15, t), r = e * mix(4.2, [.55, .75, .15, .35, -.35, -.1][i], k), h = [.55, -.55, -.15, .30, -.85, .82][i]; this.c.put('c' + (i & 1), ...this.at(r, Y + 1.1 + h, 1.55 + i * .06), 1.05 + (i % 3) * .28, { f: i % 2, a: ss(1.75, 2.3, t) * (1 - ss(3.25, 3.7, t)) * .96, c: [mix(.62, .95, dim), mix(.66, .95, dim), mix(.82, 1, dim)] }); }
    f.steady('fin', x, y + 1.7, z, 10, [mix(.9, 1.6, mo) * dim, mix(1.1, 1.6, mo) * dim, 1.6 * dim], 2);
    this.em += dt * f.k * (t < 3 ? 1 : 0); while (this.em > .05) { this.em -= .05; const n = R() * TAU, r = .4 + R() * 2; f.p({ x: x + Math.cos(n) * r, y: y + Y + R() * 1.4, z: z + Math.sin(n) * r, vy: -.25 - R() * .3, k: 0, s0: .026, s1: .008, life: 1.6, c: R() < .5 ? SILVER : CREAM, a: .7, fi: .3 }); }
  }
}
