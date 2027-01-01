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

// 앞 장면 겹치기
export const MIX_FS = `uniform sampler2D t0; uniform vec4 uF; in vec2 vQ; out vec4 oC; void main() { oC = vec4(texture(t0, vQ).rgb, uF.x); }`;
// 공중에 놓는 네모판
export const PLANE_VS = COMMON + `uniform vec4 uO, uR, uU; out vec2 vQ; out vec3 vP; void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vQ = q; vP = uO.xyz + uR.xyz * q.x + uU.xyz * q.y; gl_Position = uVP * vec4(vP, 1.); }`;
export const MIR_FS = `uniform sampler2D t0; uniform vec4 uF, uS; in vec2 vQ; out vec4 oC; void main() { vec3 c = texture(t0, gl_FragCoord.xy * uS.xy + uS.zw).rgb * vec3(.93, .955, .945); vec2 e = min(vQ, 1. - vQ) * uF.zw; oC = vec4(c * mix(1.12, 1., smoothstep(.006, .012, min(e.x, e.y))), 1.); }`;
// 고른 물건이 바닥에서 차지하는 자리와 돌리는 손잡이
export const FOOT_FS = `uniform vec4 uF, uG; in vec2 vQ; out vec4 oC; // uF: 전체 크기, 반 가로, 반 세로 | uG: 손잡이 자리, 투명, 선 굵기
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() { vec2 p = (vQ - .5) * uF.xy; float w = uG.w, d = box(p, uF.zw, .05), a = smoothstep(w * 1.6, w * .6, abs(d)) + smoothstep(.0, -.05, d) * .13; vec2 h = p - vec2(0., uG.x); float r = length(h), k = uG.y; float disc = smoothstep(k, k - w, r); float an = atan(h.y, h.x), arc = smoothstep(w * 1.5, w * .5, abs(r - k * .52)) * step(-2.2, an) * step(an, 2.5); vec2 t = h - k * .52 * vec2(cos(2.5), sin(2.5)); float tip = step(length(t), k * .24); float st = smoothstep(w * 1.4, w * .4, abs(p.x)) * step(uF.w, p.y) * step(p.y, uG.x - k);
  vec3 ac = vec3(.92, .19, .09); vec3 c = mix(ac, vec3(1.), max(arc, tip) * disc); float A = max(max(clamp(a, 0., 1.), disc), st * .8) * uG.z; oC = vec4(c, A); }`;
// 영화관과 텔레비전에 흐르는 영상 네 편: 해 뜨는 바다, 고래, 오로라, 구름 위
export const MOVIE_FS = COMMON + `uniform vec4 uF; in vec2 vQ; out vec4 oC; // 시간, 장면, 밝기, 가로세로비
float fb(vec2 p) { return vn(p) * .5 + vn(p * 2.03 + 3.) * .26 + vn(p * 4.1 + 7.) * .14 + vn(p * 8.3 + 1.) * .10; }
vec3 dawn(vec2 p, float t) { float hz = -.16; vec3 c = mix(vec3(1., .50, .22), vec3(.12, .20, .42), smoothstep(-.18, .62, p.y)); vec2 s = vec2(.42, -.10 + t * .010); float d = length(p - s); c += vec3(1., .52, .22) * .55 * exp(-d * 3.2); c = mix(c, vec3(1., .92, .72), smoothstep(.100, .094, d) * step(hz, p.y)); float k = fb(vec2(p.x * 1.3 + t * .03, p.y * 6. + 2.)); c = mix(c, mix(vec3(.98, .50, .38), vec3(.34, .28, .46), smoothstep(.0, .5, p.y)), smoothstep(.46, .72, k) * .75);
  if (p.y < hz) { float y = hz - p.y, z = .22 / (y + .012), w = vn(vec2(p.x * z * 2.2, z * 3. + t * 1.1)) * .6 + vn(vec2(p.x * z * 6. + 3., z * 7. + t * 1.9)) * .4; vec3 b = mix(vec3(.70, .38, .26), vec3(.04, .10, .20), smoothstep(.0, .34, y)); float gl = exp(-pow((p.x - s.x) / (.05 + y * .55), 2.)); c = b * (.72 + .5 * w) + vec3(1., .66, .34) * smoothstep(.55, .78, w) * gl * 1.5; }
  for (int i = 0; i < 4; i++) { float f = float(i); vec2 b = p - vec2(-1.3 + mod(t * .06 + f * .13, 2.6), .20 + .05 * sin(f * 3.) + .02 * sin(t * .8 + f)); float fl = .012 * sin(t * 5. + f * 2.); c *= 1. - smoothstep(.006, .001, abs(b.y - abs(b.x) * (.35 + fl * 20.) + .004)) * step(abs(b.x), .035) * .85; } return c; }
vec3 whale(vec2 p, float t) { vec3 c = mix(vec3(.004, .040, .075), vec3(.05, .42, .50), smoothstep(-.6, .75, p.y + .12 * p.x)); float a = (p.x - .25) / (1.35 - p.y); c += vec3(.12, .42, .42) * pow(fb(vec2(a * 7. + t * .05, t * .10)), 3.) * smoothstep(-.7, .6, p.y) * 2.2; vec2 q = p - vec2(1.25 - mod(t * .075, 2.7), -.02 + .05 * sin(t * .35)); q = mat2(.99, .10, -.10, .99) * q; float x = q.x + .42; float wv = .030 * sin(q.x * 5. - t * 1.5) * smoothstep(-.1, .75, x) + .0; q.y -= wv; float u = clamp(x / .92, 0., 1.), r = .132 * pow(u + .02, .42) * pow(1. - u, .85) + .010 * step(x, .95) * step(0., x); float up = step(0., q.y); float body = smoothstep(.004, -.004, abs(q.y) - r * mix(1.08, .86, up)) * step(-.0, x) * step(x, .93); float tx = x - .90; float tail = smoothstep(.004, -.004, abs(q.y - tx * .15) - .03 - .75 * tx * (1. - tx * 4.)) * step(0., tx) * step(tx, .15); vec2 f = q - vec2(-.13, -.075); f = mat2(.80, .60, -.60, .80) * f; float fin = smoothstep(.004, -.004, abs(f.y) - .030 * (1. - f.x / .26)) * step(0., f.x) * step(f.x, .25); float m = max(max(body, tail), fin * .9);
  vec3 w = mix(vec3(.010, .055, .080), vec3(.16, .34, .38), smoothstep(.0, -.10, q.y) * (.6 + .4 * smoothstep(.45, .55, vn(vec2(q.x * 14., q.y * 70.))))); w += vec3(.10, .30, .32) * smoothstep(.02, .11, q.y) * (.5 + .5 * fb(q * 9. + t * .12)); c = mix(c, w, m); for (int i = 0; i < 14; i++) { float g = float(i), h = hash(vec2(g, 3.)); vec2 b = vec2(-1.2 + 2.4 * h + .02 * sin(t + g), -.7 + mod(t * (.05 + .05 * h) + h * 7., 1.5)); float d = length(p - b), s = .003 + .006 * hash(vec2(g, 8.)); c += vec3(.25, .6, .62) * smoothstep(s, s * .4, abs(d - s)) * .5; } return c; }
vec3 aurora(vec2 p, float t) { float hz = -.20; vec2 q = p; float rf = 1.; if (p.y < hz) { q.y = 2. * hz - p.y; q.x += (vn(vec2(p.x * 9., p.y * 60. - t)) - .5) * .05; rf = .45; } vec3 c = mix(vec3(.010, .030, .060), vec3(.004, .008, .026), smoothstep(-.2, .6, q.y)); vec2 g = floor(q * 90.); float h = hash(g); c += step(.985, h) * vec3(.8, .9, 1.) * (.4 + .6 * sin(t * 2. + h * 90.) * .5 + .3) * smoothstep(.45, .1, length(fract(q * 90.) - .5)); for (int i = 0; i < 3; i++) { float f = float(i), y0 = -.02 + .10 * f + .10 * sin(q.x * (1.6 + f) + t * .13 + f * 2.) + .05 * sin(q.x * 4.3 - t * .21 + f), d = q.y - y0; float ray = .45 + .55 * vn(vec2(q.x * 26. + f * 9. + sin(q.x * 3. + t * .2) * 2., t * .35)); c += mix(vec3(.05, .95, .45), vec3(.50, .18, .85), smoothstep(.02, .42, d)) * smoothstep(-.015, .03, d) * exp(-max(d, 0.) * 6.) * ray * (.55 - .12 * f); } float m = hz + .10 * fb(vec2(q.x * 2.4 + 5., 1.)) + .06 * abs(sin(q.x * 3.1 + 1.)) * fb(vec2(q.x * 6., 4.)); c = mix(c, vec3(.004, .010, .018), smoothstep(.003, -.003, q.y - m)); return c * rf; }
vec3 sky(vec2 p, float t) { vec3 c = mix(vec3(.52, .60, .86), vec3(.05, .10, .30), smoothstep(-.05, .7, p.y)); vec2 s = p - vec2(-.45, .30); float d = length(s); c += vec3(.75, .82, 1.) * (.22 * exp(-d * 5.)); c = mix(c, vec3(.98, .97, .92) * (.86 + .14 * vn(s * 30.)), smoothstep(.088, .084, d)); if (p.y < -.02) { float z = .36 / (-.02 - p.y + .02); vec2 u = vec2(p.x * z, z + t * .22); float k = fb(u * .9), k2 = fb(u * .9 + vec2(-.10, .16)); vec3 w = mix(vec3(.30, .34, .58), vec3(.98, .92, .95), clamp((k - k2) * 3. + .55, 0., 1.)); float gap = smoothstep(.30, .44, k); c = mix(mix(vec3(.06, .10, .28), w, gap), c, smoothstep(5., 16., z)); } float hi = fb(vec2(p.x * 1.2 + t * .02, p.y * 7.)); return mix(c, vec3(.80, .78, .92), smoothstep(.55, .80, hi) * .5 * smoothstep(-.02, .12, p.y)); }
void main() { vec2 p = (vQ - .5) * vec2(uF.w, 1.); float n = 16., k = floor(uF.x / n) + uF.y, t = mod(uF.x, n), f = smoothstep(0., 1.1, t) * smoothstep(n, n - 1.1, t); int s = int(mod(k, 4.)); vec3 c = s == 0 ? whale(p, t + 3.) : s == 1 ? dawn(p, t) : s == 2 ? aurora(p, t + 20.) : sky(p, t); vec2 e = abs(vQ - .5) * 2.; c *= (1. - .25 * dot(e * e, e * e)) * f; oC = vec4(c * uF.z, 1.); }`;
