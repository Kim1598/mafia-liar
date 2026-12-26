// 천하제일 새벽의 마지막 처치 연출 '청룡 승천': 단청 연꽃이 피고, 청룡이 여의주를 쫓아 오르고, 여의주가 터져 낙화놀이처럼 쏟아진다
import * as T from '../lib/three.module.min.js';
import { U, COMMON } from './world.js';
import { Shape, C, glow } from './guns.js';
const R = Math.random, TAU = 6.28319, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const FIN = { life: 3.6, beats: [0, .32, .70, 1.14], pop: 1.85, from: .55, v: 7.6 };
const OBANG = [[.25, .75, 2.2], [2.4, .35, .22], [2.4, 1.7, .4], [2.0, 2.0, 1.9], [.3, 1.8, 1.2]]; // 청 적 황 백, 그리고 옥빛
// 용이 지나는 길: 바닥에서 솟아 감아 돌며 점점 빨리 오른다. 셰이더 속 P와 같아야 한다
const path = (d, a0) => { const a = a0 + d * .86, r = 1.12 + .16 * Math.sin(d * .6), y = d < 0 ? .15 + d * .9 : .15 + d * .24 + Math.max(0, d - 6) ** 2 * .09; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const PATH = 'vec3 P(float d){ float a = uA + d * .86, r = 1.12 + .16 * sin(d * .6), e = max(0., d - 6.); return uO + vec3(cos(a) * r, d < 0. ? .15 + d * .9 : .15 + d * .24 + e * e * .09, sin(a) * r); }';
let geo; // 용은 곧게 만들어 두고 셰이더가 길을 따라 휜다. 앞이 -z, 꼬리가 +z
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
export class Finish {
  constructor(fx) {
    this.fx = fx; this.t = -1; this.u = { ...U, uO: { value: new T.Vector3() }, uA: { value: 0 }, uD: { value: 0 }, uX: { value: 0 } };
    const mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.u, defines: fx.tn, side: T.DoubleSide, vertexShader: `precision highp float; in vec3 position, aN; in vec4 aC; in float aK; uniform mat4 uVP; uniform vec3 uO; uniform float uA, uD; out vec3 vP, vN, vL; out vec4 vC; out float vK; ${PATH}
      void main(){ float d = uD - position.z; vec3 c = P(d), t = normalize(P(d + .06) - P(d - .06)), r = normalize(cross(t, vec3(0., 1., 0.))), u = cross(r, t); vP = c + (r * position.x + u * position.y) * 1.12; vN = r * aN.x + u * aN.y - t * aN.z; vL = position; vC = aC; vK = aK; gl_Position = uVP * vec4(vP, 1.); }`, fragmentShader: `precision highp float; precision highp int; in vec3 vP, vN, vL; in vec4 vC; in float vK; uniform vec3 uO; uniform float uX; layout(location = 0) out vec4 o; ${COMMON}
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){ if (vP.y < uO.y) discard; float n = h(floor(vL * vec3(26., 26., 16.))) * .6 + (1. - clamp(vL.z / 7., 0., 1.)) * .4; if (n < uX) discard; vec3 c = vC.rgb, N = normalize(vN), D = normalize(vP - uCam); if (dot(N, D) > 0.) N = -N; float em = vC.a;
        if (vK > .5) { float a = atan(vL.x, vL.y), b = smoothstep(2.05, 2.25, abs(a)); vec2 g = vec2(a * 2.9, vL.z * 9.5); float w = floor(g.y); g.x += .5 * mod(w, 2.); vec2 f = fract(g) - vec2(.5, 0.); float q = length(vec2(f.x, f.y * .62)), e = smoothstep(.10, .0, abs(q - .46)); c = mix(vec3(.004, .022, .13), vec3(.008, .12, .34), f.y) * (1. - e * .5) + vec3(.80, .46, .10) * e * .42; vec3 y = vec3(.62, .38, .10) * (.55 + .45 * smoothstep(.0, .3, abs(fract(vL.z * 7.) - .5))); c = mix(c, y, b); em = .04 + e * .30 * (1. - b); }
        float l = dot(N, uSun) * .5 + .5, rim = pow(1. - abs(dot(N, D)), 2.6); vec3 k = c * (vec3(.46, .50, .60) + uSunC * .16 * l * l + max(N.y, 0.) * .25) + c * em * 1.6 + vec3(.03, .42, .62) * rim * .55 + vec3(1.8, 1.2, .4) * smoothstep(.10, .0, n - uX) * step(.001, uX); o = vec4(tone(fog(k, D, length(vP - uCam))), 1.); }` });
    const m = this.m = new T.Mesh(dragon(), mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 2; m.visible = false; fx.g.scene.add(m);
  }
  start(x, y, z) { this.t = 0; this.b = 0; this.pop = 0; this.em = 0; this.u.uO.value.set(x, y, z); this.u.uA.value = R() * TAU; this.u.uX.value = 0; this.u.uD.value = -9; }
  stop() { this.t = -1; this.m.visible = false; }
  // 불러오는 동안 한 번 그려 보기
  warm(x, y, z) { this.u.uO.value.set(x, y - 1, z); this.u.uD.value = 2; this.u.uX.value = 0; this.m.visible = true; }
  petals(n, x, y, z, v, up, life) { const f = this.fx; for (let i = 0; i < n * f.k; i++) { const a = R() * TAU, q = v * (.35 + R() * .65), c = OBANG[i % 5]; f.p({ x, y, z, vx: Math.cos(a) * q, vy: up * (.4 + R() * .6), vz: Math.sin(a) * q, g: 1.3, dr: 1.1, k: 6, add: .25, s0: .055 + R() * .03, s1: .04, vr: (R() - .5) * 9, life: life * (.7 + R() * .4), c: c.map(w => w * .75), a: 1 }); } }
  update(dt) {
    if (this.t < 0) return; const f = this.fx, t = this.t += dt, { x, y, z } = this.u.uO.value, a0 = this.u.uA.value; if (t > FIN.life) { this.stop(); return; }
    // 북 박자마다 고리가 퍼지고 꽃이 한 겹씩 핀다
    while (this.b < 4 && t >= FIN.beats[this.b]) { this.petals(this.b === 3 ? 26 : 9, x, y + .15, z, 2.6 + this.b * .5, 2.6 + this.b * .5, 1.5); f.light(x, y + .8, z, 9, OBANG[this.b % 3].map(v => v * 2.4), .4); this.b++; }
    for (let i = 0; i < 4; i++) { const q = (t - FIN.beats[i]) / .75; if (q > 0 && q < 1) f.ring(x, y + .02, z, .5 + (1 - (1 - q) ** 2) * (2.6 + i * .5), OBANG[i % 3], (1 - q) * .95, .05); }
    let bl = 0; FIN.beats.forEach((b, i) => { bl += .25 * (1 - Math.exp(-Math.max(0, t - b) * 11)); }); const out = 1 - ss(2.8, 3.5, t); f.M.put([x, y + .01, z, 2.25], [0, 1, 0, 0], [1, 1, 1, .96 * out], [5, t * .32, .12, bl]);
    // 기둥처럼 솟는 빛
    const be = ss(.75, 1.2, t) * (1 - ss(2.0, 2.7, t)); if (be > 0) (f.S2 ||= []).push([[x, y, z, .95], [0, 1, 0, 8.5 * ss(.7, 1.5, t)], [.30, 1.05, 1.0, .34 * be], [1, 0, 1, 0]]);
    // 용과 여의주
    const D = (t - FIN.from) * FIN.v - .8, on = t > FIN.from; this.m.visible = on; this.u.uD.value = D; this.u.uX.value = ss(2.55, 3.45, t) * 1.05; const h = path(D, a0), o = path(D + 1.35, a0), ox = x + o[0], oy = y + o[1], oz = z + o[2];
    if (on) f.steady('fin', x + h[0] * .6, y + Math.max(.6, h[1]), z + h[2] * .6, 9, [.35 * out, 1.15 * out, 1.5 * out], 2);
    if (on && !this.pop && o[1] > 0) { (f.S2 ||= []).push([[ox, oy, oz, .52], [0, 0, 0, 0], [2.6, 2.0, .9, .9], [0, 0, 1, 0]], [[ox, oy, oz, .15], [0, 0, 0, 0], [7, 6.4, 5, 1], [0, 0, 1, 0]]); }
    this.em += dt * 46 * f.k; while (this.em > 1) { this.em--; if (t < 2.2) { const a = R() * TAU, r = .3 + R() * 1.7; f.p({ x: x + Math.cos(a) * r, y: y + .05, z: z + Math.sin(a) * r, vy: 1.1 + R() * 1.8, k: 0, s0: .035, s1: .008, life: .9 + R() * .5, c: R() < .5 ? [2.6, 1.8, .6] : [.6, 2.2, 2.0] }); } if (on) { const q = path(D - R() * 5, a0); if (q[1] > .1) f.p({ x: x + q[0] + (R() - .5) * .3, y: y + q[1] + (R() - .5) * .3, z: z + q[2] + (R() - .5) * .3, vy: -.3, k: 0, s0: .05, s1: .01, life: .7, c: [.7, 2.2, 2.4], a: .8 }); } }
    if (!this.pop && t >= FIN.pop) { // 낙화놀이
      this.pop = 1; f.p({ x: ox, y: oy, z: oz, k: 8, s0: .8, s1: 3.4, life: .35, c: [4, 2.6, .9], fi: 0, rot: 0 }); f.p({ x: ox, y: oy, z: oz, k: 0, s0: .7, s1: 1.8, life: .4, c: [2.6, 1.7, .6], fi: 0 }); f.light(ox, oy, oz, 20, [9, 6.5, 3], .7); this.petals(46, ox, oy, oz, 4.2, 1.6, 2.2);
      for (let i = 0; i < 190 * f.k; i++) { const a = R() * TAU, e = Math.asin(R() * 1.7 - .7), v = (i % 3 ? 5.6 : 3.4) * (.85 + R() * .3); f.p({ x: ox, y: oy, z: oz, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 1.6, vz: Math.sin(a) * Math.cos(e) * v, g: 4.4, dr: 1.0, k: 1, st: .16, s0: .034, s1: .012, life: 1.2 + R() * .7, c: i % 3 ? [2.6, .95, .10] : i % 2 ? [2.6, 1.7, .5] : [2.4, .28, .10] }); }
    }
  }
}
