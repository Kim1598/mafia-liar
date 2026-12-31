// 천하제일 새벽 '청룡 승천': 박자마다 연꽃이 한 겹씩 피고, 청룡이 여의주를 쫓아 감아 오른다. 여의주를 무는 순간 온몸이 금빛으로 물들며 하늘로 치솟아 사라지고, 금비늘이 천천히 내려앉는다
import * as T from '../../lib/three.module.min.js';
import { U, COMMON } from '../world.js';
import { Shape, C, glow } from '../shape.js';
import { Motion, R, TAU, cl, ss, mix } from './kit.js';
const OBANG = [[.25, .75, 2.2], [2.4, .35, .22], [2.4, 1.7, .4], [2.0, 2.0, 1.9], [.3, 1.8, 1.2]], GOLD = [2.8, 1.75, .45]; // 청 적 황 백, 그리고 옥빛
// 용머리가 온 길이. 여의주를 문 뒤로는 점점 빨라져 하늘로 빠져나간다
const run = t => (t - .55) * 7.6 - .8 + Math.max(0, t - 1.92) ** 2 * 11;
// 용이 지나는 길: 바닥에서 솟아 감아 돌며 점점 빨리 오른다. 셰이더 속 P와 같아야 한다
const path = (d, a0) => { const a = a0 + d * .86, r = 1.12 + .16 * Math.sin(d * .6), y = d < 0 ? .15 + d * .9 : .15 + d * .24 + Math.max(0, d - 6) ** 2 * .09; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const PATH = 'vec3 P(float d){ float a = uA + d * .86, r = 1.12 + .16 * sin(d * .6), e = max(0., d - 6.); return uO + vec3(cos(a) * r, d < 0. ? .15 + d * .9 : .15 + d * .24 + e * e * .09, sin(a) * r); }';
let geo = null; // 용은 곧게 만들어 두고 셰이더가 길을 따라 휜다. 앞이 -z, 꼬리가 +z
function dragon() {
  if (geo) return geo; const s = new Shape(), BLUE = C(0x1f6fb0, .3, 0, 0, 1), RED = C(0xd8452c, .4, 0, .25, 0), GOLD = C(0xf0b848, .3, 1, .25, 0), IVORY = C(0xf4ead0, .4, 0, .15, 0), EYE = glow(0xffe27a, 1), GILD = glow(0xffd27a, .8);
  const len = 6.6, rad = t => .20 * Math.min(1, .82 + t * 1.6) * Math.pow(1 - t, .55) + .012, pr = []; EYE[6] = GILD[6] = 0; for (let i = 0; i <= 64; i++) pr.push([i / 64 * len, rad(i / 64)]); s.spin(0, 0, 0, pr, BLUE, 12);
  for (let i = 0; i < 34; i++) { const z = .12 + i * .185, r = rad(z / len), h = .06 + r * .62; s.slab([[z - .07, r * .8], [z + .10, r * .8], [z + .17, r * .8 + h]], .012, i % 2 ? RED : GOLD, .003, { ns: 1 }); } // 등지느러미
  s.slab([[len - .35, .02], [len + .15, .26], [len + .08, .10], [len + .48, .16], [len + .22, 0], [len + .48, -.16], [len + .08, -.10], [len + .15, -.26], [len - .35, -.02]], .012, RED, .003, { ns: 1 });
  for (const z of [1.35, 3.7]) for (const x of [-1, 1]) { s.bend([[x * .12, -.05, z], [x * .30, -.12, z + .12], [x * .40, -.30, z - .02], [x * .46, -.40, z - .20]], t => .075 - t * .035, BLUE, 7); s.bend([[x * .22, -.02, z + .02], [x * .36, .06, z + .22], [x * .40, .16, z + .42]], t => .04 * (1 - t) + .004, RED, 5); for (let k = -2; k <= 2; k++) s.bend([[x * .46, -.40, z - .20], [x * .46 + k * .045, -.42, z - .30], [x * .46 + k * .06, -.50, z - .36]], t => .020 * (1 - t) + .003, GOLD, 5); }
  // 머리: 주둥이, 벌린 턱, 코, 눈, 뿔, 갈기, 수염
  s.spin(0, .03, 0, [[-.80, .02], [-.77, .10], [-.68, .135], [-.52, .12], [-.38, .165], [-.20, .225], [0, .215], [.14, .18]], BLUE, 12, 1, .78); s.at(0, -.07, -.08, -.38, 0, 0, q => { q.spin(0, -.02, 0, [[-.62, .02], [-.58, .08], [-.40, .10], [-.10, .14], [.05, .10]], GOLD, 10, 1, .42); for (const x of [-1, 1]) for (let i = 0; i < 4; i++) q.spin(x * .065, .04, -.52 + i * .10, [[-.012, .002], [0, .014], [.012, .002]], IVORY, 5, 1, 2.4); });
  s.bend([[0, -.06, -.20], [0, -.10, -.50], [0, -.06, -.80], [0, -.12, -.92]], t => .035 * (1 - t) + .008, RED, 6, 1.6);
  for (const x of [-1, 1]) {
    s.spin(x * .065, .10, -.72, [[-.05, .004], [-.02, .042], [.03, .04], [.06, .004]], GOLD, 8); s.spin(x * .128, .125, -.40, [[-.045, .003], [-.02, .042], [.02, .042], [.045, .003]], EYE, 9); s.bend([[x * .06, .17, -.50], [x * .15, .20, -.40], [x * .20, .24, -.22]], t => .030 * (1 - t) + .008, GOLD, 6); for (let i = 0; i < 3; i++) s.spin(x * .085, -.055, -.70 + i * .11, [[-.012, .002], [0, .015], [.012, .002]], IVORY, 5, 1, 2.6);
    s.bend([[x * .08, .17, -.18], [x * .15, .36, -.02], [x * .22, .44, .24], [x * .20, .58, .46]], t => .036 * (1 - t) + .008, IVORY, 7); s.bend([[x * .165, .38, .04], [x * .27, .50, .06], [x * .30, .62, .16]], t => .022 * (1 - t) + .005, IVORY, 6);
    s.bend([[x * .10, .03, -.74], [x * .34, .14, -.86], [x * .60, .06, -.50], [x * .66, -.08, .02], [x * .50, .02, .48]], t => .017 * (1 - t) + .004, GILD, 6);
  }
  for (let i = 0; i < 13; i++) { const a = -2.2 + i * .3667 + 1.5708, c = Math.cos(a), n = Math.sin(a), l = i % 2 ? .62 : .80; s.bend([[c * .15, n * .15, -.06], [c * .30, n * .30, .12], [c * .34, n * .34, l * .6], [c * .46, n * .46, l]], t => .050 * (1 - t) + .004, i % 2 ? RED : GILD, 5); }
  for (let i = -2; i <= 2; i++) s.bend([[i * .03, -.17, -.34], [i * .05, -.30, -.30], [i * .07, -.40, -.12]], t => .018 * (1 - t) + .003, IVORY, 5);
  const n = s.p.length / 3, col = new Float32Array(n * 4), k = new Float32Array(n); for (let i = 0; i < n; i++) { const m = s.c[i]; col.set([m[0] * m[0], m[1] * m[1], m[2] * m[2], m[5]], i * 4); k[i] = m[6] === 1 ? 1 : 0; }
  geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(s.p), 3)); geo.setAttribute('aN', new T.BufferAttribute(new Float32Array(s.n), 3)); geo.setAttribute('aC', new T.BufferAttribute(col, 4)); geo.setAttribute('aK', new T.BufferAttribute(k, 1)); geo.setIndex(s.i); return geo;
}
export const hide = (m, u) => m.mat(u, `precision highp float; in vec3 position, aN; in vec4 aC; in float aK; uniform mat4 uVP; uniform vec3 uO; uniform float uA, uD; out vec3 vP, vN, vL; out vec4 vC; out float vK; ${PATH}
      void main(){ float d = uD - position.z; vec3 c = P(d), t = normalize(P(d + .06) - P(d - .06)), r = normalize(cross(t, vec3(0., 1., 0.))), u = cross(r, t); vP = c + (r * position.x + u * position.y) * 1.12; vN = r * aN.x + u * aN.y - t * aN.z; vL = position; vC = aC; vK = aK; gl_Position = uVP * vec4(vP, 1.); }`, `precision highp float; precision highp int; in vec3 vP, vN, vL; in vec4 vC; in float vK; uniform vec3 uO; uniform float uW; layout(location = 0) out vec4 o; ${COMMON}
      void main(){ if (vP.y < uO.y) discard; vec3 c = vC.rgb, N = normalize(vN), D = normalize(vP - uCam); if (dot(N, D) > 0.) N = -N; float em = vC.a, w = uW - vL.z, g1 = smoothstep(0., .7, w), sc = 0.;
        if (vK > .5) { float a = atan(vL.x, vL.y), b = smoothstep(2.05, 2.25, abs(a)); vec2 g = vec2(a * 2.9, vL.z * 9.5); float w = floor(g.y); g.x += .5 * mod(w, 2.); vec2 f = fract(g) - vec2(.5, 0.); float q = length(vec2(f.x, f.y * .62)), e = smoothstep(.10, .0, abs(q - .46)); sc = e; c = mix(mix(vec3(.004, .022, .13), vec3(.008, .12, .34), f.y), mix(vec3(.42, .20, .02), vec3(1.0, .60, .12), f.y), g1) * (1. - e * .5) + vec3(.80, .46, .10) * e * mix(.42, .9, g1); vec3 y = vec3(.62, .38, .10) * (.55 + .45 * smoothstep(.0, .3, abs(fract(vL.z * 7.) - .5))); c = mix(c, y, b); em = .04 + e * .30 * (1. - b); }
        float l = dot(N, uSun) * .5 + .5, rim = pow(1. - abs(dot(N, D)), 2.6); vec3 k = c * (vec3(.46, .50, .60) + uSunC * .16 * l * l + max(N.y, 0.) * .25) + c * em * 1.6 + mix(vec3(.03, .42, .62), vec3(1.1, .62, .14), g1) * rim * .55 + vec3(3.2, 2.0, .6) * exp(-w * w * 5.) * (.55 + .9 * sc); o = vec4(tone(fog(k, D, length(vP - uCam))), 1.); }`, { side: T.DoubleSide });
export class Dragon extends Motion {
  make() {
    this.u = { ...U, uO: this.O, uA: { value: 0 }, uD: { value: -9 }, uW: { value: -9 } };
    this.m = this.add(dragon(), hide(this, this.u));
  }
  begin() { this.u.uA.value = this.a0; this.u.uW.value = -9; this.u.uD.value = -9; this.dn = 0; }
  petals(n, x, y, z, v, up, life) { this.leaves(n, x, y, z, v, up, OBANG.map(c => c.map(w => w * .75)), { life }); }
  // 빠. 밤 빠. 밤! 큰 박자에는 꽃잎이 크게 인다
  beat(i) { const b = i % 2; this.petals(b ? 20 : 8, this.x, this.y + .15, this.z, b ? 3.6 : 2.4, b ? 3.6 : 2.4, 1.5); this.fx.light(this.x, this.y + .8, this.z, 9, OBANG[i % 3].map(v => v * (b ? 3 : 1.8)), .4); }
  // 여의주를 문다: 낙화놀이처럼 금빛이 흐드러진다
  burst() { const f = this.fx, o = path(run(this.t) + .75, this.a0), X = this.x + o[0], Y = this.y + o[1], Z = this.z + o[2]; f.p({ x: X, y: Y, z: Z, k: 8, s0: .8, s1: 3.6, life: .4, c: [4, 2.6, .9], fi: 0, rot: 0 }); f.light(X, Y, Z, 20, [9, 6.5, 3], .8); for (let i = 0; i < 150 * f.k; i++) { const a = R() * TAU, e = Math.asin(R() * 1.7 - .7), v = (i % 3 ? 5.4 : 3.2) * (.85 + R() * .3); f.p({ x: X, y: Y, z: Z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 1.4, vz: Math.sin(a) * Math.cos(e) * v, g: 4.4, dr: 1.1, k: 1, st: .16, s0: .032, s1: .010, life: 1.1 + R() * .5, c: i % 3 ? [2.6, 1.05, .14] : [2.6, 1.8, .55] }); } }
  play(t, dt) {
    const f = this.fx, { x, y, z, a0 } = this, H = this.cue.hit, q = t - this.cue.top, D = run(t), on = t > .55; let bl = 0; H.forEach(b => { bl += .25 * (1 - Math.exp(-Math.max(0, t - b) * 11)); });
    // 큰 박자에만 물결이 퍼진다. 연꽃은 끝에 바깥 잎부터 다시 오므라든다
    for (const i of [1, 3]) { const v = (t - H[i]) / .75; if (v > 0 && v < 1) f.ring(x, y + .02, z, .5 + (1 - (1 - v) ** 2) * (2.4 + i * .5), OBANG[i === 1 ? 1 : 2], (1 - v) * .95, .05); }
    const shut = ss(2.95, 3.45, t); if (shut < 1) f.M.put([x, y + .01, z, 2.25], [0, 1, 0, 0], [1, 1, 1, .96 * (1 - ss(.75, 1, shut))], [5, t * .32, .12, bl * (1 - shut)]);
    // 용과 여의주
    this.u.uD.value = D; this.u.uW.value = q > 0 ? q * 9.5 - 1 : -9; const h = path(D, a0); this.m.visible = on && D < 46; const lead = mix(2.7, .78, ss(1.0, 1.84, t)), o = path(D + lead, a0), P = [x + o[0], y + o[1], z + o[2]];
    if (on && o[1] < 26) { const s = q > 0 ? 1.5 : 1; this.glow(...P, .52 * s, [2.6, 2.0, .9], .9 * ss(.55, .8, t)); this.glow(...P, .16 * s, [7, 6.4, 5], ss(.55, .8, t)); f.steady('fin', x + h[0] * .6, y + Math.max(.6, Math.min(9, h[1])), z + h[2] * .6, 10, q > 0 ? [2.6, 1.7, .6].map(v => v * (1 - ss(.4, 1.0, q))) : [.35, 1.15, 1.5], 2); }
    this.em += dt * f.k * 40; while (this.em > 1) { this.em--; if (on && t < 1.84) { const w = path(D - R() * 5, a0); if (w[1] > .1) f.p({ x: x + w[0] + (R() - .5) * .3, y: y + w[1] + (R() - .5) * .3, z: z + w[2] + (R() - .5) * .3, vy: -.3, k: 0, s0: .05, s1: .01, life: .7, c: [.7, 2.2, 2.4], a: .8 }); }
      // 금비늘: 지나간 자리에서 떨어져 팔랑이며 내려온다
      if (q > .12 && q < .85) { const d = Math.min(D - R() * 6, 13), w = path(d, a0); f.p({ x: x + w[0] * 1.1, y: y + w[1], z: z + w[2] * 1.1, vx: (R() - .5) * .9, vy: -.35 - R() * .4, vz: (R() - .5) * .9, g: .5, dr: .5, k: 6, add: .35, s0: .07 + R() * .03, s1: .06, life: 1.1 + R() * .5, c: [1.9, 1.15, .28], vr: 6, fi: .1 }); } }
    // 마지막 비늘 하나가 연꽃 가운데에 내려앉는다
    const v = cl((t - 2.35) / .85); if (v > 0 && t < 3.3) { const a = a0 + v * 7, r = .9 * (1 - v), Y = y + 3.4 * (1 - v) ** 1.3 + .04; this.glow(x + Math.cos(a) * r, Y, z + Math.sin(a) * r, .20, GOLD, 1 - ss(3.2, 3.3, t)); this.glow(x + Math.cos(a) * r, Y, z + Math.sin(a) * r, .55, GOLD, .22 * (1 - ss(3.2, 3.3, t))); }
    const w = (t - 3.2) / .38; if (w > 0 && w < 1) f.ring(x, y + .03, z, .12 + 1.5 * w, GOLD, (1 - w) * .8, .03);
  }
}
