// 마지막 처치 연출의 연장통: 그림 인형, 깨지는 그릇, 둥근 그림 띠, 부채, 리본, 번개를 세상에 세운다
import * as T from '../../lib/three.module.min.js';
import { U, COMMON } from '../world.js';
import { Dyn } from '../dyn.js';
import { canvas } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
export const R = Math.random, TAU = 6.28319, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, out = t => 1 - (1 - cl(t)) ** 3, back = t => { t = cl(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
export const FIN = { life: 3.6, beats: [0, .32, .70, 1.14], pop: 1.85 };
const HEAD = 'precision highp float; precision highp int;';
const NOI = 'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1.)), f.x), f.y); } float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 3.7) * .28 + vn(p * 4.3 + 9.1) * .17; }';
const pre = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor };
// 그림 여러 장을 한 판에 모은다
export class Atlas {
  constructor(w, h, low) { const k = low ? .5 : 1; this.W = w; this.H = h; this.v = canvas(w * k, h * k); this.c = this.v.getContext('2d'); this.c.scale(k, k); this.x = this.y = this.m = 0; this.q = {}; }
  // 이름, 칸 크기, 그리는 법(원점은 칸의 ox, oy), 배율
  add(id, w, h, fn, s = 1, ox = .5, oy = .5) { if (this.x + w > this.W) { this.x = 0; this.y += this.m; this.m = 0; } const { c, x, y } = this; if (y + h > this.H) throw Error('그림판이 모자랍니다: ' + id); c.save(); c.beginPath(); c.rect(x + 2, y + 2, w - 4, h - 4); c.clip(); c.translate(x + w * ox, y + h * oy); c.scale(s, s); fn(c); c.restore(); this.q[id] = [(x + 2) / this.W, 1 - (y + h - 2) / this.H, (w - 4) / this.W, (h - 4) / this.H, (w - 4) / (h - 4)]; this.x += w; this.m = Math.max(this.m, h); return this; }
  tex() { return this.t ||= texOf(this.v); }
}
const grid = (nx, ny) => { const p = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx, j / ny, 0); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); } return [new Float32Array(p), ix]; };
class Inst { // 같은 모양 여러 개
  constructor(m, base, names, n, mat, order) { const g = this.g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(base[0], 3)); g.setIndex(base[1]); this.at = names.map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }); this.max = n; this.n = 0; this.m = m.add(g, mat, order); }
  put(...v) { if (this.n >= this.max) return; const o = this.n++ * 4; for (let i = 0; i < v.length; i++) this.at[i].array.set(v[i], o); }
  flush() { this.g.instanceCount = this.n; this.m.visible = this.n > 0; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0; }
}
// 그림 인형. m: 0 늘 화면을 본다, 1 곧게 서서 화면을 본다, 2 가운데를 도는 원통에 붙는다, 3 놓인 대로
export class Cards {
  constructor(m, at, n = 64, order = 8) {
    this.o = m; this.q = at.q; this.L = []; this.u = { ...U, uO: m.O, tA: { value: at.tex() }, uEd: { value: new T.Vector3(2.2, 1.4, .5) }, uLi: { value: 1.25 } };
    const g = grid(10, 1); for (let i = 0; i < g[0].length; i += 3) { g[0][i] -= .5; g[0][i + 1] -= .5; }
    this.I = new Inst(m, g, ['iP', 'iU', 'iR', 'iC', 'iE'], n, m.mat(this.u, `${HEAD} in vec3 position; in vec4 iP, iU, iR, iC, iE; uniform mat4 uVP; uniform vec3 uCam, uO; out vec2 vU, vQ; out vec4 vC, vE; out vec3 vP; out float vA; void main(){ vec2 q = position.xy; float m = iR.x, w = iP.w * iE.w; vec3 p; vQ = q + .5; vU = iU.xy + iU.zw * vQ; vC = iC; vE = iE; vA = m > 2.5 ? 0. : iR.w;
      if (m < 1.5) { vec3 V = normalize(uCam - iP.xyz), r = normalize(cross(vec3(0., 1., 0.), V) + vec3(1e-5)), u = m < .5 ? cross(V, r) : vec3(0., 1., 0.); float c = cos(iR.y), s = sin(iR.y); vec2 z = vec2(q.x * w, q.y * iP.w); p = iP.xyz + r * (z.x * c - z.y * s) + u * (z.x * s + z.y * c); }
      else if (m < 2.5) { float a = iP.x - q.x * w / max(iP.z, .01), r = iP.z + iR.z * q.y; p = uO + vec3(cos(a) * r, iP.y + q.y * iP.w, sin(a) * r); }
      else { float a = iR.y, b = iR.z, g = iR.w; vec3 X = vec3(cos(a), 0., -sin(a)), Z = vec3(sin(a), 0., cos(a)), Y = vec3(0., cos(b), 0.) + Z * sin(b); vec2 z = vec2(q.x * w, q.y * iP.w); p = iP.xyz + X * (z.x * cos(g) - z.y * sin(g)) + Y * (z.x * sin(g) + z.y * cos(g)); } vP = p; gl_Position = uVP * vec4(p, 1.); }`,
      `${HEAD} in vec2 vU, vQ; in vec4 vC, vE; in vec3 vP; in float vA; uniform sampler2D tA; uniform vec3 uEd; uniform float uLi; layout(location = 0) out vec4 o; ${COMMON} ${NOI}
      void main(){ vec4 t = texture(tA, vU); float a = t.a; if (a < .01) discard; vec3 c = t.rgb / a, g = vec3(0.); c *= c; if (vE.z < 1.) { float k = vE.z * 1.3 - vQ.x - fb(vQ * vec2(2., 9.)) * .28; a *= smoothstep(0., .05, k); g += uEd * smoothstep(.10, .0, k); } if (vE.x > 0.) { float d = fb(vQ * 7. + fract(vC.g * 7.) * 5.) - vE.x * 1.02; if (d < 0.) discard; g += uEd * smoothstep(.10, .0, d); }
      vec3 k = c * vC.rgb * uLi * (1. + vE.y * 2.2) + g; a *= vC.a; vec3 D = vP - uCam; float l = length(D); o = vec4(tone(fog(k, D / l, l)) * a, a * (1. - vA)); }`), order);
  }
  // 그림 이름, 자리(m 2는 각도, 높이, 반지름), 키, 나머지: m r y b f a c d g w x add
  put(id, x, y, z, s, o = {}) { const q = this.q[id]; if (q && (o.a ?? 1) > .004) this.L.push([q, x, y, z, s, o]); }
  flush() { const C = this.o.g.cam.position, O = this.o.O.value; for (const e of this.L) { let [, x, y, z,, o] = e; if (o.m === 2) { x = O.x + Math.cos(e[1]) * z; y += O.y; z = O.z + Math.sin(e[1]) * e[3]; } e.d = (x - C.x) ** 2 + (y - C.y) ** 2 + (z - C.z) ** 2 + (o.o || 0); } this.L.sort((a, b) => b.d - a.d);
    for (const [q, x, y, z, s, o] of this.L) { const c = o.c || [1, 1, 1], m = o.m || 0; this.I.put([x, y, z, s], o.f ? [q[0] + q[2], q[1], -q[2], q[3]] : [q[0], q[1], q[2], q[3]], m === 3 ? [3, o.y || 0, o.b || 0, o.r || 0] : [m, o.r || 0, o.b || 0, o.add || 0], [c[0], c[1], c[2], o.a ?? 1], [o.d || 0, o.g || 0, o.w ?? 1, q[4] * (o.x || 1)]); } this.L.length = 0; this.I.flush(); }
}
// 물레로 빚은 그릇. 단면을 바꾸며 자라고, 조각조각 깨져 날아간다. body: 겉면을 칠하는 셰이더
export const NV = 32;
export class Pot {
  constructor(m, body, uni = {}, o = {}) {
    const nu = 56, N = o.shards || 80, S = [], p = [], s = [], ix = [], J = [], h = o.h || 1; for (let i = 0; i < N; i++) S.push([R(), R(), R(), R()]); for (let j = 0; j <= NV; j++) { J.push([]); for (let i = 0; i <= nu; i++) J[j].push(i === nu ? [1 + J[j][0][0], J[j][0][1]] : [(i + (R() - .5) * .75) / nu, cl((j + (j && j < NV && j !== NV / 2 ? (R() - .5) * .75 : 0)) / NV)]); }
    for (let j = 0; j < NV; j++) for (let i = 0; i < nu; i++) { const u = (i + .5) / nu, v = (j + .5) / NV; let b = 9, k = 0; S.forEach((q, n) => { let d = Math.abs(q[0] - u); d = Math.min(d, 1 - d) * 1.9 * h; const e = d * d + (q[1] - v) ** 2 + (h > 1 && (q[1] > .5) !== (v > .5) ? 9 : 0); if (e < b) { b = e; k = n; } }); const c = p.length / 3; for (const [a, d] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = J[j + d][i + a]; p.push(q[0], q[1], v > .5 ? 1 : 0); s.push(...S[k]); } ix.push(c, c + 1, c + 2, c, c + 2, c + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('aS', new T.BufferAttribute(new Float32Array(s), 4)); g.setIndex(ix); this.pr = Array.from({ length: NV + 1 }, () => new T.Vector2());
    const u = this.u = { ...U, uO: m.O, uPr: { value: this.pr }, uSp: { value: 0 }, uB: { value: 0 }, uTr: { value: 0 }, uGap: { value: 0 }, uY: { value: 0 }, uFl: { value: new T.Vector4(3, 3, 5.4, 0) }, uZi: { value: 0 }, uX: { value: 0 }, uAm: { value: new T.Vector3(.5, .5, .52) }, ...uni };
    this.m = m.add(g, m.mat(u, `${HEAD} in vec3 position; in vec4 aS; uniform mat4 uVP; uniform vec3 uO; uniform vec2 uPr[${NV + 1}]; uniform float uSp, uB, uTr, uGap, uY, uTime; uniform vec4 uFl; out vec3 vP, vN; out vec2 vU; out float vB; flat out vec4 vS;
      vec3 S(float u, float v, out vec3 n){ float k = clamp(v, 0., 1.) * ${NV}.; int i = int(min(floor(k), ${NV - 1}.)); float f = k - float(i); vec2 a = uPr[i], b = uPr[i + 1], p = mix(a, b, f), d0 = b - uPr[max(i - 1, 0)], d1 = uPr[min(i + 2, ${NV})] - a, d = mix(normalize(d0 + 1e-5), normalize(d1 + 1e-5), f); float an = u * 6.28319 + uSp, c = cos(an), s = sin(an); n = normalize(vec3(c * d.y, -d.x, s * d.y)); return vec3(c * p.x, p.y, s * p.x); }
      mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x * a.x * k, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s, a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.y * a.z * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k); }
      void main(){ vec3 n, m, p = S(position.x, position.y, n); vU = position.xy; vS = aS; vB = uB; p.y += (position.z * 2. - 1.) * uGap;
        if (uTr > 0.) p += n * uTr * sin(uTime * 61. + aS.z * 40.) * aS.w; if (uB > 0.) { vec3 c = S(aS.x, aS.y, m); c.y += (position.z * 2. - 1.) * uGap; vec3 d = normalize(vec3(c.x, 0., c.z) + 1e-4), ax = normalize(vec3(aS.z - .5, aS.w - .5, fract(aS.z * 7.3) - .5)); mat3 M = rot(ax, uB * (2. + aS.w * 7.)); float t = (1. - exp(-uB * 1.15)) / 1.15; p = c + M * (p - c) + d * (uFl.x * (.45 + aS.z)) * t + vec3(0., uFl.y * (.35 + aS.w) * t - .5 * uFl.z * uB * uB, 0.); n = M * n; p.y = max(p.y, .02 - uY + (uFl.w > 0. ? -99. : 0.)); }
        p.y += uY; vP = p + uO; vN = n; gl_Position = uVP * vec4(vP, 1.); }`, `${HEAD} in vec3 vP, vN; in vec2 vU; in float vB; flat in vec4 vS; uniform float uZi, uX; uniform vec3 uAm, uO; layout(location = 0) out vec4 o; ${COMMON} ${NOI} ${body}
      void main(){ if (uX > 0. && fb(vU * vec2(30., 22.) + vS.z * 9.) < uX * 1.04) discard; vec3 V = normalize(uCam - vP), N = normalize(vN); bool bk = dot(N, V) < 0.; if (bk) N = -N; vec3 c = vec3(.5), e = vec3(0.); float g = 0.; paint(vU, N, V, bk, c, e, g); if (bk) { e *= .6; } float l = dot(N, uSun) * .5 + .5, f = pow(1. - max(dot(N, V), 0.), 4.); vec3 k = c * (uAm * (.72 + .34 * N.y) + uSunC * .13 * l * l + plights(vP, N) * .5);
        if (g > 0.) { vec3 r = reflect(-V, N); 
#ifdef FLATSPEC
          vec3 q = mix(vec3(.30, .26, .28), vec3(1.0, .80, .66), smoothstep(-.2, .9, r.y));
#else
          vec3 q = refl(vP, r, int(uZi + .5), .12);
#endif
          k += g * (q * (.05 + f * .75) + uSunC * .5 * pow(max(dot(r, normalize(uSun + vec3(0., .4, 0.))), 0.), 90.) + vec3(.55) * pow(max(dot(r, normalize(V + vec3(.5, .9, .2))), 0.), 42.)); } k += e; float d = length(vP - uCam); o = vec4(tone(fog(k, -V, d)), 1.); }`, { side: T.DoubleSide }), 2);
  }
  // 단면 여러 개를 섞는다: L = [[점들, 몫]...]. 점: [반지름, 높이]
  shape(L) { for (let i = 0; i <= NV; i++) { let r = 0, y = 0; for (const [Q, w] of L) { if (!w) continue; r += Q[i][0] * w; y += Q[i][1] * w; } this.pr[i].set(r, y); } }
}
// 듬성듬성 찍은 점을 부드럽게 이어 33칸으로 고르게 나눈다
export const prof = P => { const Q = [], L = P.length; for (let i = 0; i < L - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(L - 1, i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, u = t * t, v = u * t; Q.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * v))); } } Q.push(P[L - 1]); const D = [0]; for (let i = 1; i < Q.length; i++) D.push(D[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const o = []; let j = 0; for (let i = 0; i <= NV; i++) { const w = D[D.length - 1] * i / NV; while (j < D.length - 2 && D[j + 1] < w) j++; const f = cl((w - D[j]) / (D[j + 1] - D[j] || 1)); o.push([Math.max(0, mix(Q[j][0], Q[j + 1][0], f)), mix(Q[j][1], Q[j + 1][1], f)]); } return o; };
// 적을 둘러싸고 도는 둥근 그림 띠. 보는 사람 쪽은 낮춰서 가운데가 가려지지 않는다
export class Band {
  constructor(m, tex, o = {}) { tex.wrapS = T.RepeatWrapping; const g = new T.BufferGeometry(), b = grid(72, 3); g.setAttribute('position', new T.BufferAttribute(b[0], 3)); g.setIndex(b[1]); const u = this.u = { ...U, uO: m.O, tA: { value: tex }, uB: { value: new T.Vector4(2, 0, 1, 0) }, uN: { value: new T.Vector4(o.near ?? .3, 1, 1, o.rep || 2) }, uW: { value: new T.Vector4(0, 5, 0, 0) }, uX: { value: 0 }, uTi: { value: new T.Vector3(1, 1, 1) }, uEd: { value: new T.Vector3(2.2, 1.4, .5) } };
    this.m = m.add(g, m.mat(u, `${HEAD} in vec3 position; uniform mat4 uVP; uniform vec3 uO, uCam; uniform vec4 uB, uN, uW; uniform float uTime; out vec2 vU; out vec3 vP; out float vS, vR; void main(){ float a = position.x * 6.28319 + uB.w; vec2 d = vec2(cos(a), sin(a)); vR = smoothstep(-.35, .75, dot(d, normalize(uCam.xz - uO.xz + 1e-4))); float h = uB.z * mix(1., uN.x, vR), r = uB.x + uW.z * position.y; vP = uO + vec3(d.x * r, uB.y + uW.x * sin(position.x * 6.28319 * uW.y + uTime * 5.) + position.y * h, d.y * r); vS = position.x; vU = vec2(-position.x * uN.w + uW.w, position.y); gl_Position = uVP * vec4(vP, 1.); }`,
      `${HEAD} in vec2 vU; in vec3 vP; in float vS, vR; uniform sampler2D tA; uniform vec4 uN; uniform float uX; uniform vec3 uTi, uEd; layout(location = 0) out vec4 o; ${COMMON} ${NOI} void main(){ if (vP.y < -90.) discard; vec4 t = texture(tA, vU); float a = t.a; if (a < .01) discard; vec3 c = t.rgb / a, g = vec3(0.); c *= c; if (uN.y < 1.) { float k = uN.y * 1.12 - vS - fb(vec2(vS * 9., vU.y * 5.)) * .1; a *= smoothstep(0., .02, k); g += uEd * smoothstep(.05, 0., k); } if (uX > 0.) { float d = fb(vec2(vS * 40., vU.y * 6.)) - uX * 1.04; if (d < 0.) discard; g += uEd * smoothstep(.09, 0., d); } a *= uN.z; vec3 D = vP - uCam; float l = length(D); o = vec4(tone(fog(c * uTi * 1.2 + g, D / l, l)) * a, a); }`, { ...pre, side: T.DoubleSide }), o.order ?? 3); }
}
// 접었다 펴는 부채들. iP: 사북 자리와 크기, iQ: 바깥 방향 각도, 눕힌 정도, 펼친 정도, 무늬, iC: 밝기와 사라짐, 제자리 돌림
export class Fans {
  constructor(m, tex, n, order = 3) { const b = grid(36, 4), u = this.u = { ...U, uO: m.O, uM3: { value: new T.Matrix3() }, uC: { value: new T.Vector3() }, tA: { value: tex }, uEd: { value: new T.Vector3(2.6, 1.0, 1.6) }, uAm: { value: new T.Vector3(.62, .60, .62) } };
    this.I = new Inst(m, b, ['iP', 'iQ', 'iC'], n, m.mat(u, `${HEAD} in vec3 position; in vec4 iP, iQ, iC; uniform mat4 uVP; uniform mat3 uM3; uniform vec3 uC; out vec3 vP, vN; out vec2 vU; out vec4 vC; flat out float vK; void main(){ float o = iQ.z, a = (position.x - .5) * 2.70 * max(o, .015), r = .16 + position.y * .84, pl = abs(fract(position.x * 18.) - .5) * 2., zz = (pl - .5) * .055 * r * (1.25 - o * .75) + (1. - cos(a)) * .10 * r; vec3 X = vec3(-sin(iQ.x), 0., cos(iQ.x)), D = vec3(cos(iQ.x), 0., sin(iQ.x)); float t = iQ.y, g = iC.z; vec3 up = vec3(0., cos(t), 0.) + D * sin(t), nn = D * cos(t) - vec3(0., sin(t), 0.); float s = sin(a + g), c = cos(a + g); vec3 p = (X * s + up * c) * r + nn * zz; vP = uC + uM3 * (iP.xyz + p * iP.w - uC); vN = uM3 * normalize(nn + (X * c - up * s) * (step(.5, fract(position.x * 18.)) - .5) * 1.3); vU = position.xy; vC = iC; vK = iQ.w; gl_Position = uVP * vec4(vP, 1.); }`,
      `${HEAD} in vec3 vP, vN; in vec2 vU; in vec4 vC; flat in float vK; uniform sampler2D tA; uniform vec3 uEd, uAm; layout(location = 0) out vec4 o; ${COMMON} ${NOI} void main(){ float e = .955 + .045 * abs(sin(vU.x * 56.55)); if (vU.y > e) discard; vec4 t = texture(tA, vec2(vU.x, (vK + 1. - clamp(vU.y / .955, .006, .994)) / 3.)); vec3 c = t.rgb / max(t.a, .01); c *= c; float f = smoothstep(.905, .935, vU.y); c = mix(c, vec3(1., .90, .93), f * (.75 + .25 * vn(vU * vec2(160., 60.)))); vec3 g = vec3(0.); if (vC.y > 0.) { float d = fb(vU * vec2(9., 6.) + vK) - vC.y * 1.04; if (d < 0.) discard; g = uEd * smoothstep(.10, 0., d); } vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float l = dot(N, uSun) * .5 + .5; vec3 k = c * (uAm * (.80 + .25 * N.y) + uSunC * .15 * l * l + plights(vP, N) * .5) * vC.x + c * c * vC.w + g; float d = length(vP - uCam); o = vec4(tone(fog(k, -V, d)), 1.); }`, { side: T.DoubleSide }), order); }
  put(x, y, z, s, a, tilt, open, k, o = {}) { this.I.put([x, y, z, s], [a, tilt, open, k], [o.l ?? 1, o.d || 0, o.r || 0, o.g || 0]); } flush() { this.I.flush(); }
}
// 감아 오르는 비단 리본. 칸마다 색과 어긋난 각도
export class Ribbons {
  constructor(m, cols, order = 7) { const g = grid(90, 1), u = this.u = { ...U, uO: m.O, uD: { value: -9 }, uL: { value: 7 }, uA: { value: 0 }, uR: { value: new T.Vector4(1, .2, 1.05, .30) }, uW: { value: .16 }, uX: { value: 0 } }; this.I = new Inst(m, g, ['iC'], cols.length, m.mat(u, `${HEAD} in vec3 position; in vec4 iC; uniform mat4 uVP; uniform vec3 uO; uniform float uD, uL, uA, uW, uTime; uniform vec4 uR; out vec3 vP, vC; out vec2 vU; out float vS; vec3 P(float d){ float a = uA + iC.w + d * uR.z, r = uR.x + uR.y * sin(d * .9 + iC.w) + .02 * d; return uO + vec3(cos(a) * r, .1 + d * uR.w + max(0., d - 4.) * max(0., d - 4.) * .035, sin(a) * r); }
      void main(){ float t = position.x, d = uD - (1. - t) * uL; vec3 c = P(d), f = normalize(P(d + .05) - P(d - .05)), o = normalize(vec3(c.x - uO.x, 0., c.z - uO.z)), s = normalize(cross(f, o)); float w = uW * smoothstep(0., .12, t) * smoothstep(1., .90, t), q = sin(d * 3.1 + uTime * 5. + iC.w * 3.); s = normalize(s + o * q * .55); vP = c + s * (position.y - .5) * w * 2. + o * .05 * q; vC = iC.rgb; vU = position.xy; vS = q; gl_Position = uVP * vec4(vP, 1.); }`,
      `${HEAD} in vec3 vP, vC; in vec2 vU; in float vS; uniform vec3 uO; uniform float uX; layout(location = 0) out vec4 o; ${COMMON} ${NOI} void main(){ if (vP.y < uO.y) discard; float e = abs(vU.y - .5) * 2., a = smoothstep(1., .92, e) * smoothstep(0., .05, vU.x); if (uX > 0. && fb(vec2(vU.x * 50., vU.y * 2.)) < uX * 1.04) discard; vec3 c = vC * (.62 + .40 * vS) + vec3(.9, .75, .5) * pow(max(vS, 0.), 12.) * .5; c = mix(c, vec3(1.25, .86, .32), smoothstep(.70, .80, e)); vec3 D = vP - uCam; float l = length(D); o = vec4(tone(fog(c, D / l, l)) * a, a); }`, { ...pre, side: T.DoubleSide }), order); this.C = cols; }
  show() { this.C.forEach((c, i) => this.I.put([c[0], c[1], c[2], i / this.C.length * TAU])); this.I.flush(); }
}
export class Motion {
  constructor(fx) { this.fx = fx; this.g = fx.g; this.G = new T.Group(); this.G.matrixAutoUpdate = false; this.O = { value: new T.Vector3(0, -200, 0) }; this.sol = []; this.tx = []; this.crd = []; this.t = -1; this.ok = 0; fx.g.scene.add(this.G); }
  get low() { return !!this.g.q.low; }
  add(geo, mat, order = 2) { const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.visible = false; this.G.add(m); return m; }
  mat(uniforms, vertexShader, fragmentShader, o) { return new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms, defines: { ...this.fx.tn, ...(this.low ? { FLATSPEC: 1 } : {}) }, side: T.DoubleSide, vertexShader, fragmentShader, ...(o || pre) }); }
  cards(at, n, order) { this.tx.push(at.tex()); const c = new Cards(this, at, n, order); this.crd.push(c); return c; }
  solid(geo, o = {}) { const d = new Dyn(geo, { two: 1, fill: [.12, .12, .12], aoMin: .3, cast: false, ...o }); d.mesh.visible = false; this.G.add(d.mesh); this.sol.push(d); return d; }
  pose(d, x, y, z, ry, rx, rz, s, dt) { d.u.uM.value.makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).scale(new T.Vector3(s, s, s)).setPosition(x, y, z); d.y0 = 1; d.light(x, Math.max(y, this.y) + .4, z, dt, this.g.world && this.g.world.zones); d.mesh.visible = true; }
  // 연출 자리의 방 번호 (반사에 쓴다)
  zone() { const Z = this.g.world && this.g.world.zones; let b = 0, bd = 1e9; if (Z) Z.forEach((q, i) => { const d = Math.max(0, q[0] - this.x, this.x - q[2]) + Math.max(0, q[1] - this.z, this.z - q[3]); if (d < bd) { bd = d; b = i; } }); return b; }
  see() { const c = this.g.cam.position, x = c.x - this.x, z = c.z - this.z, l = Math.hypot(x, z) || 1; this.vx = x / l; this.vz = z / l; this.rx = this.vz; this.rz = -this.vx; }
  // 동그라미를 도는 그림: 화면을 보고 서되 가는 쪽으로 뒤집히고, 비스듬하면 좁아진다
  ride(C, id, a, y, r, s, o = {}) { const c = Math.cos(a), n = Math.sin(a), d = n * this.rx - c * this.rz; C.put(id, this.x + c * r, this.y + y, this.z + n * r, s, { ...o, m: 1, f: d < 0, x: Math.max(.42, Math.abs(d)) ** .7 }); }
  // 화면 기준 자리: 오른쪽 r, 높이 y, 앞(보는 사람 쪽) f
  at(r, y, f = 0) { return [this.x + this.rx * r + this.vx * f, this.y + y, this.z + this.rz * r + this.vz * f]; }
  // 시작할 때의 화면 기준 자리. 입체는 보는 사람이 움직여도 따라 돌지 않는다
  fix(r, y, f = 0) { const s = this.s0; return [this.x + s[0] * r + s[2] * f, this.y + y, this.z + s[1] * r + s[3] * f]; }
  start(x, y, z) { Object.assign(this, { x, y, z, t: 0, b: 0, pop: 0, em: 0, a0: R() * TAU }); this.O.value.set(x, y, z); this.see(); this.s0 = [this.rx, this.rz, this.vx, this.vz]; this.begin && this.begin(); }
  stop() { this.t = -1; for (const m of this.G.children) m.visible = false; }
  free() { this.stop(); this.g.scene.remove(this.G); for (const m of this.G.children) { m.geometry.dispose(); m.material.dispose(); } for (const t of this.tx) t.dispose(); for (const d of this.sol) d.dispose(); }
  step(dt) { const t = this.t += dt; if (t > FIN.life) { this.stop(); return false; } this.see(); while (this.b < 4 && t >= FIN.beats[this.b]) { const i = this.b++; this.beat && this.beat(i); } if (!this.pop && t >= FIN.pop) { this.pop = 1; this.burst && this.burst(); } this.play(t, dt); for (const c of this.crd) c.flush(); return true; }
  /* ---------- 자주 쓰는 불꽃 ---------- */
  glow(x, y, z, s, c, a = 1, k = 0) { (this.fx.S2 ||= []).push([[x, y, z, s], [0, 0, 0, 0], [...c, a], [k, 0, 1, 0]]); }
  beam(x, y, z, w, dx, dy, dz, l, c, a) { (this.fx.S2 ||= []).push([[x, y, z, w], [dx, dy, dz, l], [...c, a], [1, 0, 1, 0]]); }
  rings(L, r0, r1, c, a = .95) { L.forEach((b, i) => { const q = (this.t - b) / .8; if (q > 0 && q < 1) this.fx.ring(this.x, this.y + .02, this.z, r0 + (1 - (1 - q) ** 2) * (r1 + i * .35), Array.isArray(c[0]) ? c[i % c.length] : c, (1 - q) * a, .05); }); }
  sparks(n, x, y, z, v, up, o = {}) { const f = this.fx; for (let i = 0; i < n * f.k; i++) { const a = R() * TAU, q = v * (.3 + R() * .7), c = o.C ? o.C[i % o.C.length] : o.c || [2.6, .95, .10]; f.p({ x, y, z, vx: Math.cos(a) * q, vy: up * (.35 + R() * .65), vz: Math.sin(a) * q, g: 5, dr: .9, k: 1, st: .10, s0: .030, s1: .008, life: .8 + R() * .7, ...o, c, vr: o.vr ? (R() - .5) * o.vr : 0 }); } }
  leaves(n, x, y, z, v, up, C, o = {}) { this.sparks(n, x, y, z, v, up, { g: 1.3, dr: 1.1, k: 6, add: .25, s0: .055 + R() * .03, s1: .04, st: 0, vr: 9, life: 1.3 + R() * .7, a: 1, C, ...o }); }
  // 번개: 꺾인 길을 빛줄기로 잇는다
  bolt(a, b, w, c, al, sd) { let P = [a, b], j = .22 * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = sd * 7.31; const n = () => { h = Math.sin(h * 12.9898 + 4.1) * 43758.5453; return h - Math.floor(h) - .5; }; for (let k = 0; k < 4; k++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const u = P[i - 1], v = P[i]; Q.push([(u[0] + v[0]) / 2 + n() * j, (u[1] + v[1]) / 2 + n() * j * .5, (u[2] + v[2]) / 2 + n() * j], v); } P = Q; j *= .52; } const S = this.fx.S2 ||= []; for (let i = 1; i < P.length; i++) { const u = P[i - 1], v = P[i], d = [v[0] - u[0], v[1] - u[1], v[2] - u[2]], l = Math.hypot(...d) || 1; S.push([[...u, w], [...d.map(q => q / l), l * 1.03], [...c, al], [10, 0, 1, 0]], [[...u, w * 5], [...d.map(q => q / l), l * 1.03], [...c.map(q => q * .22), al * .6], [10, 0, 1, 0]]); } }
}
