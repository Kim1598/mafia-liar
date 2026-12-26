// 움직이는 것(사람, 무기, 물건)의 빛: 여섯 방향 주변광 + 해 + 반사 + 윤곽
import * as T from '../lib/three.module.min.js';
import { U, COMMON, SHADOW, SUN, sampleProbe } from './world.js';
import { ray } from './map.js';
export const NB = 25;
const HEAD = 'precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;';
const VS = /* glsl */`${HEAD}
in vec3 position; in vec4 aN, aC, aE; uniform mat4 uVP, uM; uniform vec3 uCam; uniform float uTime, uSw; uniform vec2 uPS; // 위치 배율, y 보정
#ifdef SKIN
in vec4 aB, aW; uniform vec4 uB[${NB * 3}];
#endif
out vec3 vP, vN, vL, vLN; centroid out vec4 vC, vE; centroid out float vAo;
void main(){ vec3 p = position * uPS.x; p.y += uPS.y; vec3 n = aN.xyz; vL = p; vLN = n; vAo = aN.w; vC = aC; vE = aE;
#ifdef SKIN
 ivec4 b = ivec4(aB + .5) * 3; vec4 r0 = uB[b.x] * aW.x + uB[b.y] * aW.y + uB[b.z] * aW.z + uB[b.w] * aW.w, r1 = uB[b.x + 1] * aW.x + uB[b.y + 1] * aW.y + uB[b.z + 1] * aW.z + uB[b.w + 1] * aW.w, r2 = uB[b.x + 2] * aW.x + uB[b.y + 2] * aW.y + uB[b.z + 2] * aW.z + uB[b.w + 2] * aW.w;
 vec4 q = vec4(p, 1.); p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
#endif
 vec4 w = uM * vec4(p, 1.); vN = mat3(uM) * n; vP = w.xyz;
#ifdef HULL
 vec3 hn = normalize(vN); float d = length(uCam - vP); vP += hn * (.0028 + d * .00118);
#endif
 gl_Position = uVP * vec4(vP, 1.);
#ifdef XRAY
 gl_Position.z = gl_Position.z * .02 - gl_Position.w * .97;
#endif
}`;
const FS = /* glsl */`${HEAD}
in vec3 vP, vN, vL, vLN; centroid in vec4 vC, vE; centroid in float vAo; layout(location = 0) out vec4 o;
uniform sampler2DArray tA, tB; uniform vec3 uAmb[6]; uniform float uSv, uDis, uZi, uGlow, uAoM; uniform vec3 uFill; uniform vec4 uRim, uGlowC, uTintC;
${COMMON}${SHADOW}
float h3(vec3 p){ return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1., 0., 0.)), f.x), mix(h3(i + vec3(0., 1., 0.)), h3(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h3(i + vec3(0., 0., 1.)), h3(i + vec3(1., 0., 1.)), f.x), mix(h3(i + vec3(0., 1., 1.)), h3(i + vec3(1.)), f.x), f.y), f.z); }
void main(){
#if defined(HULL) || defined(XRAY)
 if (uDis > 0. && n3(vL * 26.) < uDis * 1.1) discard;
#ifdef XRAY
 vec3 V0 = normalize(uCam - vP); float k0 = 1. - abs(dot(normalize(vN), V0)); o = vec4(tone(uRim.rgb * (.35 + 1.5 * k0 * k0)), (.22 + .6 * k0) * uRim.a);
#else
 o = vec4(tone(uRim.rgb * 1.2), 1.);
#endif
 return;
#endif
 float edge = 0.; if (uDis > 0.) { float n = n3(vL * 26.) * .6 + n3(vL * 61.) * .4, d = n - uDis * 1.12; if (d < 0.) discard; edge = smoothstep(.10, 0., d); }
 vec3 V = uCam - vP; float dist = length(V); V /= dist; vec3 N = normalize(vN), n0 = N; if (!gl_FrontFacing) { N = -N; n0 = N; }
 vec4 qc = clamp(vC, 0., 1.), qe = clamp(vE, 0., 1.); float tx = floor(qe.b * 255. + .5), ts = qe.a * 255. * .25, metal = qe.r, em = qe.g, coat = 0.; vec3 alb = qc.rgb * qc.rgb; float rough = qc.a;
#ifndef FLATSPEC
 // 옷감·가죽 결 (가장 가까운 축으로 투영)
 if (tx > 16.5) { vec3 c = vL * 620.; float f = h3(c), g = h3(c + 7.); f = step(.975, f) * smoothstep(.55, .0, abs(n3(vL * 16.) - .62)); vec3 r3 = fract(c) - .5; f *= smoothstep(.5, .18, length(r3)); alb = mix(alb, vec3(.95, .62, .22), f * .9); metal = f; rough = mix(rough, .30 + .2 * g, f); coat = 1.; }
 else if (tx > 15.5) { coat = 1.; float q = n3(vL * 34.) * .6 + n3(vL * 90.) * .4, h = dot(n0, V) * 2.6 + q * 3.2 + vL.z * 9.; vec3 ir = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + h * .42)); alb = mix(vec3(.62, .66, .68), ir, .52) * (.75 + .35 * q); rough = .12; }
 else { vec3 w = pow(abs(vLN), vec3(5.)); w /= w.x + w.y + w.z; vec3 q = vL * ts, qx = dFdx(q), qy = dFdy(q), ta = vec3(0.), tn = vec3(0.); float fl = tx == 14. ? .3 : 1.;
 if (w.x > .06) { vec3 b = textureGrad(tB, vec3(q.zy, tx), qx.zy, qy.zy).rgb; ta += w.x * textureGrad(tA, vec3(q.zy, tx), qx.zy, qy.zy).rgb; tn.zy += w.x * (b.rg * 2. - 1.); }
 if (w.y > .06) { vec3 b = textureGrad(tB, vec3(q.xz, tx), qx.xz, qy.xz).rgb; ta += w.y * textureGrad(tA, vec3(q.xz, tx), qx.xz, qy.xz).rgb; tn.xz += w.y * (b.rg * 2. - 1.); }
 if (w.z > .06) { vec3 b = textureGrad(tB, vec3(q.xy, tx), qx.xy, qy.xy).rgb; ta += w.z * textureGrad(tA, vec3(q.xy, tx), qx.xy, qy.xy).rgb; tn.xy += w.z * (b.rg * 2. - 1.); }
 float lu = dot(ta, vec3(.33)); alb *= mix(1., clamp(lu * 1.55, .55, 1.32), .7 * fl);
 vec3 lx = dFdx(vL), ly = dFdy(vL), px = dFdx(vP), py = dFdy(vP), ln = normalize(vLN); vec3 g = tn - ln * dot(tn, ln); float a1 = dot(lx, lx), b1 = dot(lx, ly), c1 = dot(ly, ly), dt = max(a1 * c1 - b1 * b1, 1e-14), e1 = dot(g, lx), e2 = dot(g, ly); N = normalize(N + ((px * (e1 * c1 - e2 * b1) + py * (e2 * a1 - e1 * b1)) / dt) * .62 * fl); }
#endif
 vec3 a2 = N * N, ind = a2.x * (N.x > 0. ? uAmb[0] : uAmb[1]) + a2.y * (N.y > 0. ? uAmb[2] : uAmb[3]) + a2.z * (N.z > 0. ? uAmb[4] : uAmb[5]); ind = ind * 1.5 + vec3(.045, .046, .052); float ao = max(min(vAo, 1.) * (vAo * .4 + .6), uAoM); ind *= ao; ind += uFill * max(dot(n0, V), 0.) * ao;
 float nl = dot(N, uSun), wrap = max((nl + .12) / 1.12, 0.), sh = uSv > .01 && nl > -.1 ? uSv * shade(vP + n0 * .02) * smoothstep(.0, .55, vAo + .12) : uSv * .5;
 vec3 F0 = mix(vec3(.04 + coat * .05), alb, metal), dif = alb * (1. - metal); vec3 c = dif * (ind + uSunC * (wrap * sh * .3183) + plights(vP, N));
 float nv = max(dot(N, V), .02); vec3 R = reflect(-V, N); vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.); 
#ifndef FLATSPEC
 vec3 rf = refl(vP, R, int(uZi + .5), rough); float il = clamp(dot(ind, vec3(.8)) + .25, 0., 1.); c += rf * F * ao * (1.1 - rough * .5) * mix(il, 1., coat * .6);
#else
#ifdef VIEW
 c += (F0 + (F - F0) * .30) * ind * 1.4;
#else
 c += F * ind * 1.4;
#endif
#endif
 vec3 H = normalize(V + uDisc); float gg = min(ggx(max(dot(N, H), 0.), max(rough, .16)), 24.); c += uSunC * gg * F * max(dot(N, uDisc), 0.) * sh * .55; c += plights(vP, reflect(-V, N)) * F * 2.;
 float rim = pow(1. - max(dot(n0, V), 0.), 3.2);
#ifdef VIEW
 rim *= .28;
#endif
 c += (uAmb[2] * .55 + uSunC * .05 * sh) * rim * ao * (.35 + .65 * alb) * 1.6;
 c += (uTintC.a > 0. ? mix(qc.rgb * qc.rgb, uTintC.rgb, uTintC.a) : qc.rgb * qc.rgb) * em * 3.4 * uGlow;
 if (uRim.a > 0.) { float k = 1. - max(dot(n0, V), 0.); c += uRim.rgb * smoothstep(.45, 1., k) * uRim.a * 1.1; }
 c += uGlowC.rgb * uGlowC.a * (.35 + rim * 2.);
 if (edge > 0.) c = mix(c, vec3(.75, 1.15, 1.25) * 2.2, edge);
#ifndef VIEW
 c = fog(c, -V, dist);
#endif
 o = vec4(tone(c), 1.); }`;
let Q = { post: 0, low: 0, shadow: 0 }; export const setDynQ = q => { Q = q; };
const DS = `${HEAD} layout(location = 0) out vec4 o; void main(){ o = vec4(1.); }`;
// 물체 하나가 쓰는 재질 묶음
export class Dyn {
  constructor(geo, o = {}) {
    const u = this.u = { ...U, uM: { value: new T.Matrix4() }, uPS: { value: new T.Vector2(o.ps || 1, o.py || 0) }, uAmb: { value: Array.from({ length: 6 }, () => new T.Vector3(.3, .3, .3)) }, uSv: { value: 1 }, uDis: { value: 0 }, uZi: { value: 0 }, uRim: { value: new T.Vector4(0, 0, 0, 0) }, uGlow: { value: 1 }, uGlowC: { value: new T.Vector4(0, 0, 0, 0) }, uTintC: { value: new T.Vector4(0, 0, 0, 0) }, uSw: { value: 0 }, uAoM: { value: o.aoMin ?? 0 }, uFill: { value: new T.Vector3(...(o.fill || [0, 0, 0])) } };
    if (o.skin) { this.bones = new Float32Array(NB * 12); u.uB = { value: this.bones }; }
    const d = {}; if (o.skin) d.SKIN = 1; if (o.view) d.VIEW = 1; if (!Q.post) d.TONE = 1; if (Q.low) d.FLATSPEC = 1; if (Q.shadow && !o.view) d.SH = 1; this.def = d; const mk = (e, x = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VS, fragmentShader: FS, defines: { ...d, ...e }, ...x }); this.mk = mk;
    this.mat = mk({}, { side: o.two ? T.DoubleSide : T.FrontSide }); this.mesh = new T.Mesh(geo, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order ?? 1; this.sv = 1; this.pr = new Float32Array(18); this.lt = 0; this.first = true;
    if (Q.shadow && !o.view && o.cast !== false) { this.smat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VS, fragmentShader: DS, defines: { ...d }, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); this.smesh = new T.Mesh(geo, this.smat); this.smesh.matrixAutoUpdate = false; this.smesh.frustumCulled = false; }
  }
  setGeo(g) { if (this.mesh.geometry === g) return; this.mesh.geometry = g; if (this.smesh) this.smesh.geometry = g; if (this.hull) this.hull.geometry = g; if (this.xr) this.xr.geometry = g; }
  addHull() { this.hull = new T.Mesh(this.mesh.geometry, this.mk({ HULL: 1 }, { side: T.BackSide })); this.hull.matrixAutoUpdate = false; this.hull.frustumCulled = false; this.hull.renderOrder = 1; return this.hull; }
  addXray() { this.xr = new T.Mesh(this.mesh.geometry, this.mk({ XRAY: 1 }, { transparent: true, depthWrite: false, depthTest: true })); this.xr.matrixAutoUpdate = false; this.xr.frustumCulled = false; this.xr.renderOrder = 30; this.xr.visible = false; return this.xr; }
  // 서 있는 자리의 빛을 읽는다
  light(x, y, z, dt, zones) { const u = this.u; sampleProbe(x, y, z, this.pr); const k = this.first ? 1 : Math.min(1, dt * 9); for (let i = 0; i < 6; i++) { const a = u.uAmb.value[i], p = this.pr, o = i * 3; a.x += (p[o] - a.x) * k; a.y += (p[o + 1] - a.y) * k; a.z += (p[o + 2] - a.z) * k; }
    this.lt -= dt; if (this.lt <= 0 || this.first) { this.lt = .09; let s = 0; for (const h of [.35, 1.05, 1.6]) if (!ray(x, y + h - (this.y0 || 0), z, SUN.x, SUN.y, SUN.z, 60)) s++; this.st = s / 3; if (zones) { let b = 0, bd = 1e9; for (let i = 0; i < zones.length; i++) { const q = zones[i], d = Math.max(0, q[0] - x, x - q[2]) + Math.max(0, q[1] - z, z - q[3]); if (d < bd) { bd = d; b = i; } } u.uZi.value = b; } } this.sv += (this.st - this.sv) * (this.first ? 1 : Math.min(1, dt * 10)); u.uSv.value = this.sv; this.first = false; }
  dispose() { this.mat.dispose(); this.smat?.dispose(); this.hull?.material.dispose(); this.xr?.material.dispose(); }
}
// 색·질감 표를 정점에 펼친 모양
export function geoOf(a) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(a.nor, 4, true)); g.setAttribute('aC', new T.BufferAttribute(a.col, 4, true)); g.setAttribute('aE', new T.BufferAttribute(a.ext, 4, true)); if (a.bi) { g.setAttribute('aB', new T.BufferAttribute(a.bi, 4)); g.setAttribute('aW', new T.BufferAttribute(a.bw, 4, true)); } g.setIndex(new T.BufferAttribute(a.idx, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2); return g; }
