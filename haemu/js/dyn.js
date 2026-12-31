// 움직이는 것(사람, 무기, 물건)의 빛: 여섯 방향 주변광 + 해 + 반사 + 윤곽
import * as T from '../lib/three.module.min.js';
import { U, COMMON, SHADOW, SUN, sampleProbe } from './world.js';
import { ray } from './map.js';
export const NB = 41;
const HEAD = 'precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;';
const VS = /* glsl */`${HEAD}
in vec3 position; in vec4 aN, aC, aE; uniform mat4 uVP, uM; uniform vec3 uCam; uniform float uTime, uSw; uniform vec2 uPS; // 위치 배율, y 보정
#ifdef SKIN
in vec4 aB, aW; uniform vec4 uB[${NB * 3}]; centroid out vec3 vT; // 머릿결 방향
#endif
centroid out vec3 vP, vN, vL, vLN; centroid out vec4 vC, vE; centroid out float vAo;
void main(){ vec3 p = position * uPS.x; p.y += uPS.y; vec3 n = aN.xyz; vL = p; vLN = n; vAo = aN.w; vC = aC; vE = aE;
#ifdef SKIN
 ivec4 b = ivec4(aB + .5) * 3; vec4 r0 = uB[b.x] * aW.x + uB[b.y] * aW.y + uB[b.z] * aW.z + uB[b.w] * aW.w, r1 = uB[b.x + 1] * aW.x + uB[b.y + 1] * aW.y + uB[b.z + 1] * aW.z + uB[b.w + 1] * aW.w, r2 = uB[b.x + 2] * aW.x + uB[b.y + 2] * aW.y + uB[b.z + 2] * aW.z + uB[b.w + 2] * aW.w;
 vec4 q = vec4(p, 1.); p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
 vec2 oc = aE.rg * 2. - 1.; vec3 tg = vec3(oc, 1. - abs(oc.x) - abs(oc.y)); if (tg.z < 0.) tg.xy = (1. - abs(tg.yx)) * vec2(tg.x >= 0. ? 1. : -1., tg.y >= 0. ? 1. : -1.); vT = mat3(uM) * vec3(dot(r0.xyz, tg), dot(r1.xyz, tg), dot(r2.xyz, tg));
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
centroid in vec3 vP, vN, vL, vLN; centroid in vec4 vC, vE; centroid in float vAo;
#ifdef SKIN
centroid in vec3 vT;
#endif
 layout(location = 0) out vec4 o;
uniform sampler2DArray tA, tB; uniform vec3 uAmb[6]; uniform float uSv, uDis, uZi, uGlow, uAoM; uniform vec3 uFill; uniform vec4 uRim, uGlowC, uTintC, uArt, uSwp; uniform vec3 uSwpC; uniform sampler2D tArt;
${COMMON}${SHADOW}
float h3(vec3 p){ return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1., 0., 0.)), f.x), mix(h3(i + vec3(0., 1., 0.)), h3(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h3(i + vec3(0., 0., 1.)), h3(i + vec3(1., 0., 1.)), f.x), mix(h3(i + vec3(0., 1., 1.)), h3(i + vec3(1.)), f.x), f.y), f.z); }
#ifdef CLIP
uniform vec4 uCa, uCb; // 두 안개벽 사이만 보인다 (거북선)
#endif
void main(){
#ifdef CLIP
 { float a = min(dot(vP, uCa.xyz) - uCa.w, uCb.w - dot(vP, uCb.xyz)); if (a < 1.3 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard; }
#endif
#if defined(HULL) || defined(XRAY)
 if (uDis > 0. && n3(vL * 26.) < uDis * 1.1) discard;
#ifdef XRAY
 vec3 V0 = normalize(uCam - vP); float k0 = 1. - abs(dot(normalize(vN), V0)); o = vec4(tone(uRim.rgb * (.35 + 1.5 * k0 * k0)), (.22 + .6 * k0) * uRim.a);
#else
 o = vec4(tone(uRim.rgb * 1.2), 1.);
#endif
 return;
#endif
 float edge = 0.; if (uDis < 0. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < -uDis) discard; if (uDis > 0.) { float n = n3(vL * 26.) * .6 + n3(vL * 61.) * .4, d = n - uDis * 1.12; if (d < 0.) discard; edge = smoothstep(.10, 0., d); }
 vec3 V = uCam - vP; float dist = length(V); V /= dist; vec3 N = normalize(vN); if (!gl_FrontFacing && dot(N, V) < 0.) N = -N; vec3 n0 = N; // 접힌 실낱 삼각형은 뒤집지 않는다
 vec4 qc = clamp(vC, 0., 1.), qe = clamp(vE, 0., 1.); float tx = floor(qe.b * 255. + .5), ts = qe.a * 255. * .25, metal = qe.r, em = qe.g, coat = 0.; vec3 alb = qc.rgb * qc.rgb; float rough = qc.a;
#ifdef SKIN
 // 25 살갗: 얼굴 그림을 앞에서 비춘다. 26 머리카락 가닥, 27 빗은 머리: 금속·빛 자리에 결 방향, 크기 자리에 결의 가로 위치가 들어 있다
 bool sk = tx > 24.5 && tx < 25.5, hr = tx > 25.5; vec2 fu = (vL.xy - uArt.xy) * uArt.zw, fx = dFdx(fu), fy = dFdy(fu); vec3 HT = normalize(vT + vec3(1e-5)); float hs = .5;
 if (sk) { vec4 ar = textureGrad(tArt, fu, fx * .5, fy * .5) * step(abs(fu.x - .5), .5) * step(abs(fu.y - .5), .5) * smoothstep(.02, .30, -vLN.z); vec3 ac = ar.rgb / max(ar.a, .001); alb = mix(alb, ac * ac, ar.a); vec2 e = (vec2(abs(vL.x), vL.y) - vec2(.0318, 1.6505)) / vec2(.0148, .0060); float ey = smoothstep(1.2, .7, dot(e, e)) * step(vL.z, -.05); rough = mix(rough, .09, ey); coat = ey * .4; }
 if (hr) { metal = 0.; em = 0.;
#ifndef FLATSPEC
  float hu = qe.a * (tx > 26.5 ? 118. : 30.); vec2 hl = vec2(vL.y * 9., (vL.x + vL.z) * 9.); hs = n3(vec3(hu, hl)) * .55 + n3(vec3(hu * 2.7 + 5., hl * 1.6)) * .45; alb *= mix(.62 + .76 * hs, .84 + .32 * hs, smoothstep(.35, .65, alb.g));
#endif
 }
#endif
#ifndef FLATSPEC
 // 옷감·가죽 결 (가장 가까운 축으로 투영)
 if (tx > 24.5) { }
 else if (tx > 16.5) { vec3 c = vL * 620.; float f = h3(c), g = h3(c + 7.); f = step(.975, f) * smoothstep(.55, .0, abs(n3(vL * 16.) - .62)); vec3 r3 = fract(c) - .5; f *= smoothstep(.5, .18, length(r3)); alb = mix(alb, vec3(.95, .62, .22), f * .9); metal = f; rough = mix(rough, .30 + .2 * g, f); coat = 1.; }
 else if (tx > 15.5) { coat = 1.; float q = n3(vL * 34.) * .6 + n3(vL * 90.) * .4, h = dot(n0, V) * 2.6 + q * 3.2 + vL.z * 9.; vec3 ir = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + h * .42)); alb = mix(vec3(.62, .66, .68), ir, .52) * (.75 + .35 * q); rough = .12; }
 else { vec3 w = pow(abs(vLN), vec3(5.)); w /= w.x + w.y + w.z; vec3 q = vL * ts, qx = dFdx(q), qy = dFdy(q), ta = vec3(0.), tn = vec3(0.); float fl = tx == 14. ? .3 : 1.;
 if (w.x > .06) { vec3 b = textureGrad(tB, vec3(q.zy, tx), qx.zy, qy.zy).rgb; ta += w.x * textureGrad(tA, vec3(q.zy, tx), qx.zy, qy.zy).rgb; tn.zy += w.x * (b.rg * 2. - 1.); }
 if (w.y > .06) { vec3 b = textureGrad(tB, vec3(q.xz, tx), qx.xz, qy.xz).rgb; ta += w.y * textureGrad(tA, vec3(q.xz, tx), qx.xz, qy.xz).rgb; tn.xz += w.y * (b.rg * 2. - 1.); }
 if (w.z > .06) { vec3 b = textureGrad(tB, vec3(q.xy, tx), qx.xy, qy.xy).rgb; ta += w.z * textureGrad(tA, vec3(q.xy, tx), qx.xy, qy.xy).rgb; tn.xy += w.z * (b.rg * 2. - 1.); }
 float lu = dot(ta, vec3(.33)); alb *= mix(1., clamp(lu * 1.55, .55, 1.32), .7 * fl);
 vec3 lx = dFdx(vL), ly = dFdy(vL), px = dFdx(vP), py = dFdy(vP), ln = normalize(vLN); vec3 g = tn - ln * dot(tn, ln); float a1 = dot(lx, lx), b1 = dot(lx, ly), c1 = dot(ly, ly), dt = max(a1 * c1 - b1 * b1, 1e-14), e1 = dot(g, lx), e2 = dot(g, ly); N = normalize(N + ((px * (e1 * c1 - e2 * b1) + py * (e2 * a1 - e1 * b1)) / dt) * .62 * fl); }
#endif
 vec3 ec = qc.rgb * qc.rgb;
#ifndef SKIN
 vec2 au = (vL.zy - uArt.xy) * uArt.zw, ax = dFdx(au), ay = dFdy(au);
 if (tx > 17.5) { // 스킨 재질: 18 청자, 19 백자, 20 벽화, 21 호랑이 털, 22 거북 등딱지, 23 비단, 24 도깨비 무쇠. 옆면에는 그림 판이 함께 입혀진다
  vec4 ar = textureGrad(tArt, au, ax, ay) * smoothstep(.30, .55, abs(vLN.x)) * step(abs(au.x - .5), .5) * step(abs(au.y - .5), .5); vec3 ac = ar.rgb / max(ar.a, .001); ac *= ac; float q1 = n3(vL * ts * 3.), q2 = n3(vL * ts * 11.), oc = clamp(vAo * 1.25 - .1, 0., 1.);
  if (tx < 18.5) { coat = 1.; rough = .10; alb *= (.82 + .32 * q1) * mix(vec3(.46, .72, .68), vec3(1.), oc) * (1. - .24 * smoothstep(.020, .0, abs(n3(vL * ts * 6. + q1) - .5))); alb = mix(alb, ac, ar.a * .94); }
  else if (tx < 19.5) { coat = 1.; rough = .09; alb *= mix(vec3(.70, .82, 1.), vec3(1.), oc) * (.96 + .06 * q1); alb = mix(alb, ac, ar.a * .92); }
  else if (tx < 20.5) { rough = .9; alb = mix(alb, ac, ar.a) * (.84 + .28 * q2); float f = q1 * .55 + n3(vL * ts * 24.) * .45; alb = mix(alb, vec3(.60, .46, .28) * (.7 + .5 * q2), smoothstep(.68, .72, f) * .8); alb *= 1. - .34 * smoothstep(.012, .0, abs(n3(vL * ts * 4. + 9.) - .5)); }
  else if (tx < 21.5) { rough = .8; float y = clamp((vL.y + .012) / .070, 0., 1.), s = sin(vL.z * ts * 21. + n3(vL * ts * vec3(3., 3., 4.)) * 8.); alb = mix(vec3(.80, .66, .46), alb, smoothstep(.06, .24, y + .10 * q1)); alb = mix(alb, vec3(.012, .009, .008), smoothstep(.34, .50, s - (1. - y) * .8)); alb *= .74 + .5 * n3(vL * ts * vec3(26., 26., 5.)); alb = mix(alb, ac, ar.a); }
  else if (tx < 22.5) { coat = .7; rough = .30; vec2 h = (abs(vLN.x) > .55 ? vL.zy : vL.zx) * ts * 5.2, s = vec2(1., 1.7320508); vec4 c4 = floor(vec4(h, h - vec2(.5, 1.)) / s.xyxy) + .5, w = vec4(h - c4.xy * s, h - (c4.zw + .5) * s); vec2 e = abs(dot(w.xy, w.xy) < dot(w.zw, w.zw) ? w.xy : w.zw); float k = max(dot(e, s * .5), e.x); alb *= (.62 + .7 * smoothstep(.46, .06, k)) * (.8 + .4 * q2); alb *= 1. - .5 * smoothstep(.030, .0, abs(k - .25)); float l = smoothstep(.415, .455, k); alb = mix(alb, vec3(.86, .52, .14), l); metal = max(metal, l); alb = mix(alb, ac, ar.a); metal *= 1. - ar.a; }
  else if (tx < 23.5) { coat = .45; rough = .36; alb = mix(alb, ac, ar.a); alb *= .95 + .10 * n3(vL * ts * vec3(8., 60., 60.)); }
  else { rough = .40; metal = .8 * (1. - ar.a); alb *= .55 + .9 * q2; float k = abs(n3(vL * ts * 4.5 + vec3(0., uTime * .16, uTime * .10)) - .5), e = smoothstep(.055, .0, k) * (.55 + .45 * sin(uTime * 2.4 + vL.z * 40.)); alb = mix(alb, ac, ar.a); ec = mix(vec3(.05, .34, 1.), ac, ar.a); em = max(em, max(e * .55 * (1. - ar.a), ar.a * .16)); }
 }
#endif
 vec3 a2 = N * N, ind = a2.x * (N.x > 0. ? uAmb[0] : uAmb[1]) + a2.y * (N.y > 0. ? uAmb[2] : uAmb[3]) + a2.z * (N.z > 0. ? uAmb[4] : uAmb[5]); ind = ind * 1.5 + vec3(.045, .046, .052); float ao = max(min(vAo, 1.) * (vAo * .4 + .6), uAoM); 
#ifdef SKIN
 if (sk) ao = mix(ao, 1., .35);
#endif
 ind *= ao; ind += uFill * max(dot(n0, V), 0.) * ao;
 float nl = dot(N, uSun), wrap = max((nl + .12) / 1.12, 0.);
#ifdef SKIN
 if (sk) { wrap = max((nl + .30) / 1.30, 0.); ind *= vec3(1.10, .98, .93); }
#endif
 float sh = uSv > .01 && nl > -.1 ? uSv * shade(vP + n0 * .02) * smoothstep(.0, .55, vAo + .12) : uSv * .5;
 vec3 F0 = mix(vec3(.04 + coat * .05), alb, metal), dif = alb * (1. - metal); vec3 c = dif * (ind + uSunC * (wrap * sh * .3183) + plights(vP, N));
 float nv = max(dot(N, V), .02); vec3 R = reflect(-V, N); vec3 F = F0 + (max(vec3(1. - rough), F0) - F0) * pow(1. - nv, 5.); 
#ifdef SKIN
 if (hr) F *= .35; else if (sk) F = mix(F0, F, .35);
#endif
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
#ifdef SKIN
 if (hr) { // 머릿결을 따라 흐르는 빛 띠 둘
  vec3 Hh = normalize(V + vec3(0., 1.15, 0.)), k0 = ind * .85 + uSunC * .05 * sh + plights(vP, n0) * .5; float q = (hs - .5) * .34, d1 = dot(normalize(HT + n0 * (.16 + q)), Hh), d2 = dot(normalize(HT - n0 * (.10 - q)), Hh); c += k0 * (vec3(.30) * pow(max(1. - d1 * d1, 0.), 90.) + (alb * 5. + .035) * pow(max(1. - d2 * d2, 0.), 18.)) * ao * max(dot(n0, V), 0.); }
#endif
 float rim = pow(1. - max(dot(n0, V), 0.), 3.2);
#ifdef SKIN
 rim *= hr ? .22 : sk ? .24 : 1.;
#endif
#ifdef VIEW
 rim *= .28;
#endif
 c += (uAmb[2] * .55 + uSunC * .05 * sh) * rim * ao * (.35 + .65 * alb) * 1.6;
 c += (uTintC.a > 0. ? mix(ec, uTintC.rgb, uTintC.a) : ec) * em * 3.4 * uGlow;
 if (uRim.a > 0.) { float k = 1. - max(dot(n0, V), 0.); c += uRim.rgb * smoothstep(.45, 1., k) * uRim.a * 1.1; }
 c += uGlowC.rgb * uGlowC.a * (.35 + rim * 2.);
#if defined(VIEW) && !defined(SKIN)
 if (uSwp.z > 0.) { float q = (vL.z + vL.y * .55 - uSwp.x) / uSwp.y; c += (uSwp.w > .5 ? .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + q * .42 + vL.y * 7.)) : uSwpC) * exp(-q * q) * uSwp.z * (.16 + .60 * pow(1. - nv, 1.5) + .24 * coat) * (.4 + .6 * ao); } // 총을 훑고 지나가는 빛
#endif
 if (edge > 0.) c = mix(c, vec3(.75, 1.15, 1.25) * 2.2, edge);
#ifndef VIEW
 c = fog(c, -V, dist);
#endif
 o = vec4(tone(c), 1.); }`;
let Q = { post: 0, low: 0, shadow: 0 }; export const setDynQ = q => { Q = q; };
const DS = `${HEAD} layout(location = 0) out vec4 o; void main(){ o = vec4(1.); }`;
const BLANK = new T.DataTexture(new Uint8Array(4), 1, 1); BLANK.needsUpdate = true;
// 물체 하나가 쓰는 재질 묶음
export class Dyn {
  constructor(geo, o = {}) {
    const u = this.u = { ...U, uM: { value: new T.Matrix4() }, uPS: { value: new T.Vector2(o.ps || 1, o.py || 0) }, uAmb: { value: Array.from({ length: 6 }, () => new T.Vector3(.3, .3, .3)) }, uSv: { value: 1 }, uDis: { value: 0 }, uZi: { value: 0 }, uRim: { value: new T.Vector4(0, 0, 0, 0) }, uGlow: { value: 1 }, uGlowC: { value: new T.Vector4(0, 0, 0, 0) }, uTintC: { value: new T.Vector4(0, 0, 0, 0) }, uSw: { value: 0 }, uAoM: { value: o.aoMin ?? 0 }, uFill: { value: new T.Vector3(...(o.fill || [0, 0, 0])) }, tArt: { value: BLANK }, uArt: { value: new T.Vector4(0, 0, 1, 1) }, uSwp: { value: new T.Vector4(0, .1, 0, 0) }, uSwpC: { value: new T.Vector3(1, 1, 1) } };
    if (o.skin) { this.bones = new Float32Array(NB * 12); u.uB = { value: this.bones }; }
    if (o.clip) { u.uCa = { value: new T.Vector4(0, 0, 0, -9) }; u.uCb = { value: new T.Vector4(0, 0, 0, 9) }; } const d = {}; if (o.clip) d.CLIP = 1; if (o.skin) d.SKIN = 1; if (o.view) d.VIEW = 1; if (!Q.post) d.TONE = 1; if (Q.low) d.FLATSPEC = 1; if (Q.shadow && !o.view) d.SH = 1; this.def = d; const mk = (e, x = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VS, fragmentShader: FS, defines: { ...d, ...e }, ...x }); this.mk = mk;
    this.mat = mk({}, { side: o.two ? T.DoubleSide : T.FrontSide }); this.mesh = new T.Mesh(geo, this.mat); this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order ?? 1; this.sv = 1; this.pr = new Float32Array(18); this.lt = 0; this.first = true; this.paint(geo);
    if (Q.shadow && !o.view && o.cast !== false) { this.smat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, vertexShader: VS, fragmentShader: DS, defines: { ...d }, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); this.smesh = new T.Mesh(geo, this.smat); this.smesh.matrixAutoUpdate = false; this.smesh.frustumCulled = false; }
  }
  // 스킨의 옆면 그림 판
  paint(g) { const a = g && g.skin && g.skin.panel && g.skin.panel(); this.u.tArt.value = a ? a.t : BLANK; if (a) this.u.uArt.value.set(...a.r); }
  setGeo(g) { if (this.mesh.geometry === g) return; this.mesh.geometry = g; this.paint(g); if (this.smesh) this.smesh.geometry = g; if (this.hull) this.hull.geometry = g; if (this.xr) this.xr.geometry = g; }
  addHull() { this.hull = new T.Mesh(this.mesh.geometry, this.mk({ HULL: 1 }, { side: T.BackSide })); this.hull.matrixAutoUpdate = false; this.hull.frustumCulled = false; this.hull.renderOrder = 1; return this.hull; }
  addXray() { this.xr = new T.Mesh(this.mesh.geometry, this.mk({ XRAY: 1 }, { transparent: true, depthWrite: false, depthTest: true })); this.xr.matrixAutoUpdate = false; this.xr.frustumCulled = false; this.xr.renderOrder = 30; this.xr.visible = false; return this.xr; }
  // 서 있는 자리의 빛을 읽는다
  light(x, y, z, dt, zones) { const u = this.u; sampleProbe(x, y, z, this.pr); const k = this.first ? 1 : Math.min(1, dt * 9); for (let i = 0; i < 6; i++) { const a = u.uAmb.value[i], p = this.pr, o = i * 3; a.x += (p[o] - a.x) * k; a.y += (p[o + 1] - a.y) * k; a.z += (p[o + 2] - a.z) * k; }
    this.lt -= dt; if (this.lt <= 0 || this.first) { this.lt = .09; let s = 0; for (const h of [.35, 1.05, 1.6]) if (!ray(x, y + h - (this.y0 || 0), z, SUN.x, SUN.y, SUN.z, 60)) s++; this.st = s / 3; if (zones) { let b = 0, bd = 1e9; for (let i = 0; i < zones.length; i++) { const q = zones[i], d = Math.max(0, q[0] - x, x - q[2]) + Math.max(0, q[1] - z, z - q[3]); if (d < bd) { bd = d; b = i; } } u.uZi.value = b; } } this.sv += (this.st - this.sv) * (this.first ? 1 : Math.min(1, dt * 10)); u.uSv.value = this.sv; this.first = false; }
  dispose() { this.mat.dispose(); this.smat?.dispose(); this.hull?.material.dispose(); this.xr?.material.dispose(); }
}
// 색·질감 표를 정점에 펼친 모양
export function geoOf(a) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a.pos, 3)); g.setAttribute('aN', new T.BufferAttribute(a.nor, 4, true)); g.setAttribute('aC', new T.BufferAttribute(a.col, 4, true)); g.setAttribute('aE', new T.BufferAttribute(a.ext, 4, true)); if (a.bi) { g.setAttribute('aB', new T.BufferAttribute(a.bi, 4)); g.setAttribute('aW', new T.BufferAttribute(a.bw, 4, true)); } g.setIndex(new T.BufferAttribute(a.idx, 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2); return g; }
