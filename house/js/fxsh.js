// 물, 불, 가구 그늘, 테두리 같은 특수한 그림들 (GLSL)
import { COMMON, SKYF, SHADOW } from './shaders.js';
// 물결 한 장: 여러 방향의 물결을 더한다. 바다는 (기울기, 기울기 제곱, 높이), 수영장은 (기울기, 물그림자, 높이)
export const WAVE_FS = `uniform vec4 uW[NW]; uniform vec4 uF; in vec2 vQ; out vec4 oC;
void main() { vec2 s = vec2(0); float h = 0., xx = 0., yy = 0., xy = 0.; for (int i = 0; i < NW; i++) { vec4 w = uW[i]; float a = 6.2831853 * dot(w.xy, vQ) + w.w, c = cos(a), q = sin(a); vec2 k = w.xy * uF.x; h += w.z * c; s -= w.z * k * q; float z = -w.z * c; xx += z * k.x * k.x; yy += z * k.y * k.y; xy += z * k.x * k.y; }
  if (uF.y < .5) oC = vec4(s, dot(s, s), h); else { float f = uF.z, d = (1. + f * xx) * (1. + f * yy) - f * f * xy * xy; oC = vec4(s, clamp(1. / max(abs(d), .10), 0., 7.), h); } }`;
const PANO2 = `
uniform sampler2D tS0; uniform vec4 uSk, uSkM; vec3 pano2(vec3 d, float l) { float e = asin(clamp(d.y, 0., 1.)); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, 1. - sqrt(e / 1.5707963)); return pow(textureLod(tS0, uv, l).rgb, vec3(2.2)) * uSkM.x; }`;
export const SEA_VS = COMMON + `
layout(location=0) in vec2 aP; uniform sampler2D tW; out vec3 vP;
void main() { vec2 q = aP + floor(uEye.xz); float r = length(aP); float h = r < 160. ? textureLod(tW, q / 24., 0.).a * (1. - smoothstep(60., 160., r)) : 0.; vP = vec3(q.x, -5.2 + h, q.y); gl_Position = uVP * vec4(vP, 1); }`;
export const SEA_FS = COMMON + PANO2 + `
uniform sampler2D tW, tH; uniform vec4 uA; in vec3 vP; out vec4 oC;
void main() {
  vec3 V = uEye.xyz - vP; float D = length(V); V /= D; vec2 p = vP.xz; float t = uEye.w;
  vec2 hu = (p - vec2(-120., -128.)) / vec2(240., 256.); float bed = all(greaterThan(hu, vec2(0))) && all(lessThan(hu, vec2(1))) ? textureLod(tH, hu, 0.).r : -14.; float dep = max(-5.2 - bed, 0.); dep = mix(dep, 14., smoothstep(-95., -128., p.y));
  float calm = smoothstep(.0, 2.2, dep) * .75 + .25; vec4 a = texture(tW, p / 24.), b = texture(tW, mat2(.8, .6, -.6, .8) * p / 7.1 + .31), c = texture(tW, mat2(.6, -.8, .8, .6) * p / 83. + .13);
  vec2 s = (a.xy * .9 + b.xy * .75 + c.xy * .5) * calm; float var = ((a.z - dot(a.xy, a.xy)) * .81 + (b.z - dot(b.xy, b.xy)) * .56 + (c.z - dot(c.xy, c.xy)) * .25) * calm * calm; var = max(var, 0.) + .0004;
  vec3 N = normalize(vec3(-s.x, 1., -s.y)); float nv = dot(N, V); if (nv < .02) { N = normalize(N + V * (.02 - nv)); nv = .02; }
  float F = .02 + .98 * pow(1. - nv, 5.) / (1. + 9. * sqrt(var)); vec3 R = reflect(-V, N); R.y = abs(R.y) + .55 * sqrt(var) * (1. - nv); R = normalize(R); vec3 sky = pano2(R, clamp(log2(1. + sqrt(var) * 90.), 0., 6.));
  vec3 L = uA.rgb + uSunC.rgb * max(uSun.y, .05) * .8; vec3 sand = vec3(.62, .52, .36); float dd = dep * (1. + .55 / max(.25, V.y)); vec3 att = exp(-dd * vec3(.62, .105, .075)); vec3 body = sand * L * .62 * att + L * vec3(.010, .072, .088) * (1. - exp(-dd * .22)) * mix(1., .55, smoothstep(4., 14., dep)); body += L * vec3(.0, .05, .045) * max(a.a * .9 + b.a * .3, 0.) * max(0., dot(-V.xz, uSun.xz)) * 1.2;
  vec3 col = mix(body, sky, F);
  vec3 h = normalize(V + uSun.xyz); vec2 hs = -h.xz / max(h.y, .05); float s2 = var + .0012, pr = exp(-dot(hs - s, hs - s) / (2. * s2)) / (6.2832 * s2); float hy2 = h.y * h.y; col += uSunC.rgb * PI * min(pr * (.02 + .98 * pow(1. - max(dot(h, V), 0.), 5.)) / (4. * nv * hy2 * hy2), 40.) * step(0., uSun.y);
  // 물가 거품
  float sh = 0.; if (dep < 3.2) { float n = vn(p * .35 + t * .05), n2 = vn(p * 1.9 - t * .12), n3 = vn(p * 6.3 + t * .2), wv = dep * .62 + n * .55 + p.x * .008 - t * .085, f = fract(wv), age = f; float crest = smoothstep(.0, .05, age) * exp(-age * 5.5); float lace = smoothstep(.46 + age * .5, .70 + age * .4, n2 * .6 + n3 * .4 + .1); sh = crest * mix(1., lace, smoothstep(.02, .22, age)) * smoothstep(3.0, .9, dep) * smoothstep(-.05, .10, dep); sh = max(sh, (1. - smoothstep(.0, .16, dep)) * smoothstep(.35, .75, n2 * .55 + n3 * .45 + .12) * .9); }
  col = mix(col, L * .86 * vec3(.93, .97, 1.), clamp(sh, 0., 1.) * .92);
  float w = smoothstep(.0, .05, dep); vec3 far = pano2(normalize(vec3(-V.x, .012, -V.z)), 2.); col = mix(col, far, 1. - exp(-D * .00042)); oC = vec4(col * uX.y * uX.x, w); }`;
export const POOL_VS = COMMON + `
uniform vec4 uB0, uB1; out vec3 vP; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec3(mix(uB0.x, uB1.x, q.x), uB0.w, mix(uB0.z, uB1.z, 1. - q.y)); gl_Position = uVP * vec4(vP, 1); }`;
export const POOL_FS = COMMON + SHADOW + PANO2 + `
uniform sampler2D tPW; uniform sampler2DArray tB; uniform samplerCube tC; uniform vec4 uB0, uB1, uSt[8], uPL[4], uA, uK; in vec3 vP; out vec4 oC;
// uB0: 상자 최소, 물 높이 | uB1: 상자 최대, 계단 수 | uA: 하늘빛, 물속 등 켜짐 | uK: 타일 층, 타일 색
vec3 tile(vec3 q, vec3 n, float l) { vec2 uv = abs(n.y) > .5 ? q.xz : abs(n.x) > .5 ? q.zy : q.xy; vec3 c = textureLod(tB, vec3(uv * 1.25, uK.x), l).rgb; return c * uK.yzw; }
void main() {
#ifdef CLIP
  if (vP.y > uX.z) discard;
#endif
  vec3 V = uEye.xyz - vP; float D = length(V); V /= D; vec2 pu = vP.xz / 2.6; vec4 a = texture(tPW, pu), b = texture(tPW, mat2(.8, .6, -.6, .8) * pu * .37 + .2); vec2 s = a.xy * .55 + b.xy * .6; vec3 N = normalize(vec3(-s.x, 1., -s.y)); bool under = V.y < 0.; if (under) N = -N; float nv = max(dot(N, V), .02);
  vec3 r = refract(-V, N, under ? 1.333 : .7502); vec3 body;
  if (under) body = uA.rgb * .8; else {
    r = normalize(r + vec3(1e-5)); vec3 w = mix(uB0.xyz, uB1.xyz, step(0., r)), t3 = (w - vP) / r; float t = min(min(t3.x, t3.y), t3.z); vec3 n = t == t3.y ? vec3(0, 1, 0) : t == t3.x ? vec3(-sign(r.x), 0, 0) : vec3(0, 0, -sign(r.z));
    int ns = int(uB1.w); for (int i = 0; i < 4; i++) { if (i >= ns) break; vec3 lo = (uSt[i * 2].xyz - vP) / r, hi = (uSt[i * 2 + 1].xyz - vP) / r, m0 = min(lo, hi), m1 = max(lo, hi); float ta = max(max(m0.x, m0.y), m0.z), tb = min(min(m1.x, m1.y), m1.z); if (ta < tb && ta > 0. && ta < t) { t = ta; n = ta == m0.y ? vec3(0, 1, 0) : ta == m0.x ? vec3(-sign(r.x), 0, 0) : vec3(0, 0, -sign(r.z)); } }
    vec3 Q = vP + r * t; float dep = max(uB0.w - Q.y, 0.), fp = (D + t) * 1.15 / uM0.w * 1.25 * 512. / max(.25, abs(dot(r, n)));
    vec3 al = tile(Q, n, max(0., log2(fp))); vec3 E = uA.rgb * (.45 + .55 * n.y) * exp(-dep * .22) * .9;
    vec3 Ls = refract(-uSun.xyz, vec3(0, 1, 0), .7502); vec3 S = Q - Ls * (dep / min(Ls.y, -.05)); float nl = max(dot(n, -Ls), 0.); if (nl > 0.) { float sd = shadow(vec3(S.x, uB0.w + .02, S.z), vec3(0, 1, 0), 1.); vec2 cu = (Q.xz - Ls.xz * dep * .5) / 2.6; float ca = texture(tPW, cu).z * .6 + texture(tPW, mat2(.8, .6, -.6, .8) * cu * .61 + .4).z * .4; ca = mix(1., ca * .92, smoothstep(.0, .5, dep)); E += uSunC.rgb * nl * sd * ca * .96 * (1. - pow(1. - uSun.y, 5.)); }
    vec3 sig = vec3(.42, .062, .045), glow = vec3(0);
    if (uA.w > 0.) for (int i = 0; i < 4; i++) { if (uPL[i].w <= 0.) continue; vec3 d = uPL[i].xyz - Q; float d2 = dot(d, d), dl = sqrt(d2); E += vec3(.50, .93, 1.) * uPL[i].w * uA.w * (max(dot(n, d / dl), 0.) * .8 + .12) / (d2 + .12) * exp(-dl * .16); vec3 o = uPL[i].xyz - vP; float tc = dot(o, r), h = sqrt(max(dot(o, o) - tc * tc, .012)); glow += vec3(.22, .80, .95) * uPL[i].w * uA.w * .05 * (atan((t - tc) / h) + atan(tc / h)) / h; }
    vec3 T = exp(-(t + dep * .6) * sig); body = al * E * T + (uA.rgb + uSunC.rgb * uSun.y * .5) * vec3(.012, .115, .135) * (1. - exp(-t * .55)) * .55 + glow; }
  float F = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-V, N); if (!under) R.y = abs(R.y); vec3 lo = vec3(-90., -200., -600.), hi = vec3(90., 200., uSt[7].w), i3 = 1. / (R + vec3(1e-5)), tt = max((hi - vP) * i3, (lo - vP) * i3); float k = min(min(tt.x, tt.y), tt.z); vec3 rr = uSt[7].w < 50. ? vP + R * k - vec3(1.5, 1.2, -13.2) : R; vec3 e = textureLod(tC, rr, .6).rgb;
  vec3 col = mix(body, e, under ? .1 : F); if (!under) { vec3 h = normalize(V + uSun.xyz); vec2 hs = -h.xz / max(h.y, .05); float s2 = .0007 + .000012 * D * D, pr = exp(-dot(hs - s, hs - s) / (2. * s2)) / (6.2832 * s2); col += uSunC.rgb * PI * min(pr * .022 / (4. * nv), 30.) * shadow(vP + vec3(0, .02, 0), vec3(0, 1, 0), 1.); }
  oC = vec4(col * uX.y * uX.x, 1); }`;
export const FIRE_VS = COMMON + `uniform vec4 uO, uR, uU; out vec2 vQ; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vQ = q; gl_Position = uVP * vec4(uO.xyz + uR.xyz * (q.x - .5) + uU.xyz * q.y, 1); }`;
export const FIRE_FS = COMMON + `uniform vec4 uO, uR; in vec2 vQ; out vec4 oC;
float fb(vec2 p) { return vn(p) * .5 + vn(p * 2.1 + 3.) * .27 + vn(p * 4.3 + 7.) * .15 + vn(p * 8.7) * .08; }
void main() { float W = uO.w, t = uEye.w * 1.05 + uR.w, x = vQ.x * W, y = vQ.y; float e = W > 1. ? smoothstep(0., .06, vQ.x) * smoothstep(1., .94, vQ.x) : 1. - pow(abs(vQ.x - .5) * 2., 1.6); float sw = (fb(vec2(x * 1.6, y * 1.4 - t * 1.1)) - .5) * .32 * y; x += sw * (W > 1. ? 1. : .8);
  float ht = (.30 + .62 * vn(vec2(x * 2.3, t * .75)) * (.6 + .4 * vn(vec2(x * 6., t * 1.7)))) * (W > 1. ? 1. : max(e, 0.)) ; float n = fb(vec2(x * 5.2, y * 2.3 - t * 2.3)), f = smoothstep(1.02, .1, y / max(ht, .02) + (n - .42) * 1.15) * e; f *= smoothstep(.0, .05, y + .02);
  vec3 c = mix(vec3(1., .16, .02), vec3(1., .56, .14), smoothstep(.15, .75, f)) * f * f * 3.4 + vec3(1., .86, .55) * pow(f, 5.) * 1.5; c += vec3(.12, .25, 1.) * .25 * smoothstep(.12, .0, y) * f; float sp = step(.9965, hash(floor(vec2(x * 60., (y - t * .35) * 60.)))) * step(.35, y) * smoothstep(1., .5, y) * e; c += vec3(1., .5, .12) * sp * 1.4; oC = vec4(c * uU0 * uX.x, 0.); }`.replace('uniform vec4 uO, uR;', 'uniform vec4 uO, uR; uniform float uU0;');
// 가구가 바닥에 드리우는 은은한 그늘 (한꺼번에 곱해 그린다)
export const DEC_VS = COMMON + `layout(location=0) in vec3 aC; layout(location=1) in vec4 aX; layout(location=2) in vec3 aL; out vec3 vQ; flat out float vK; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vQ = vec3(q, aL.x); vK = aL.y; vec2 a = q * 2. - 1.; vec3 p = aC + vec3(aX.x * a.x + aX.z * a.y, 0, aX.y * a.x + aX.w * a.y); if (p.y > uX.z) p.y = -999.; gl_Position = uVP * vec4(p, 1); }`;
export const DEC_FS = `uniform sampler2DArray tAO; in vec3 vQ; flat in float vK; out vec4 oC; void main() { float a = texture(tAO, vQ).r / .988; oC = vec4(vec3(mix(1., min(a, 1.), vK)), 1); }`;
export const LINE_FS = `uniform vec4 uCol; in vec3 vP, vN; out vec4 oC; void main() { oC = uCol; }`;
export const CAP_VS = COMMON + `layout(location=0) in vec2 aP; out vec3 vP; void main() { vP = vec3(aP.x, uX.z, aP.y); gl_Position = uVP * vec4(vP, 1); }`;
export const CAP_FS = COMMON + `in vec3 vP; out vec4 oC; uniform vec4 uCol; void main() { oC = uCol; }`;

// 먼 나무: 늘 나를 향해 서는 얇은 판
export const FAR_VS = COMMON + `
layout(location=0) in vec4 aT; layout(location=1) in float aK; out vec2 vU; out vec3 vP; flat out float vS;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); float k = floor(aK), r = fract(aK); vec3 d = uEye.xyz - aT.xyz; vec2 h = normalize(d.xz + 1e-4); vec3 R = vec3(h.y, 0., -h.x), Up = normalize(vec3(0., 1., 0.) + vec3(h.x, 0., h.y) * -.35 * clamp(d.y / length(d), 0., 1.)); float s = r > .5 ? 1. : -1.;
  vP = aT.xyz + R * (q.x - .5) * aT.w + Up * q.y * aT.w; vU = (vec2(s > 0. ? q.x : 1. - q.x, 1. - q.y) * .98 + .01 + vec2(mod(k, 2.), floor(k * .5))) * .5; vS = .78 + .44 * fract(r * 7.3); gl_Position = uVP * vec4(vP, 1.); }`;
export const FAR_FS = COMMON + `
uniform sampler2D tFar; uniform vec4 uA; in vec2 vU; in vec3 vP; flat in float vS; out vec4 oC;
void main() { vec4 t = texture(tFar, vU); float a = (t.a - .45) / max(fwidth(t.a), .08) + .5; if (a < .2) discard; float D = distance(vP, uEye.xyz); vec2 v = normalize(uEye.xz - vP.xz); float f = .55 + .45 * dot(v, normalize(uSun.xz + 1e-4)); vec3 c = t.rgb * vS * (uA.rgb * .85 + uSunC.rgb * max(uSun.y + .25, .1) * f * .8); c = mix(c, uFog.rgb, .86 * (1. - exp(-D * uFog.w))); oC = vec4(c * uX.y * uX.x, clamp(a, 0., 1.)); }`;
