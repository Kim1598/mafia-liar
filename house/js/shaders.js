// 그림 그리는 식들 (GLSL). 모든 표면이 한 셰이더를 쓰고, 재질은 표(tMat)에서 읽는다
export const COMMON = `
layout(std140) uniform Frame { mat4 uVP; mat4 uIV; mat4 uSM; vec4 uEye; vec4 uSun; vec4 uSunC; vec4 uX; vec4 uFog; vec4 uM0; };
// uEye.w 시간 | uSun.w 그림자 번짐 | uSunC.w 그림자 있음 | uX 밝기, 바깥 밝기, 자르는 높이, 반사 촬영 중 | uM0 밤, 하늘 배율, 해 원반, 화면 세로
#define PI 3.14159265
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float lum(vec3 c) { return dot(c, vec3(.25, .62, .13)); }
`;
const ZONE = `
layout(std140) uniform Zone { vec4 b0, b1, bc, zp; vec4 lp[6]; vec4 lc[6]; };
layout(std140) uniform Obj { vec4 m0, m1, m2, ps, po, ob; vec4 sh[32]; };
`;
export const SURF_VS = COMMON + ZONE + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uint aS;
#ifdef LM
layout(location=3) in vec2 aL; out vec2 vL;
#endif
#ifdef VL
uniform sampler2D tVL; out vec3 vE;
#endif
#ifdef RUG
out vec2 vL;
#endif
#ifdef IT
layout(location=4) in vec2 aUV; layout(location=5) in float aAO; out vec3 vUV; out vec3 s0, s1, s2, s3;
#else
flat out vec3 vDom; out vec4 s0;
#endif
uniform sampler2D tMat; out vec3 vP, vN; flat out vec4 M0, M1, M2, M3;
uniform float uHull;
void main() {
  vec3 t = aP / 65535., p = t * ps.xyz + po.xyz, n = aN;
#ifdef IT
#ifdef LEAF
  { float w = max(p.y - .35, 0.) * .010; p.xz += w * vec2(sin(uEye.w * 1.3 + m0.w + p.y * 1.1 + p.x * 2.), cos(uEye.w * 1.1 + m2.w + p.z * 2.)); }
#endif
  p += n * uHull; p = vec3(dot(m0, vec4(p, 1)), dot(m1, vec4(p, 1)), dot(m2, vec4(p, 1))); n = vec3(dot(m0.xyz, n), dot(m1.xyz, n), dot(m2.xyz, n)); vUV = vec3(aUV * ps.w, aAO);
#else
  vDom = n;
#endif
  vP = p; vN = n; gl_Position = uVP * vec4(p, 1);
  int r = (int(po.w) + int(aS)) * 4; ivec2 q = ivec2(r & 1023, r >> 10); M0 = texelFetch(tMat, q, 0); M1 = texelFetch(tMat, q + ivec2(1, 0), 0); M2 = texelFetch(tMat, q + ivec2(2, 0), 0); M3 = texelFetch(tMat, q + ivec2(3, 0), 0);
  vec3 S[4]; for (int k = 0; k < 4; k++) { vec3 a = mix(sh[k].xyz, sh[4 + k].xyz, t.x), b = mix(sh[8 + k].xyz, sh[12 + k].xyz, t.x), c = mix(sh[16 + k].xyz, sh[20 + k].xyz, t.x), d = mix(sh[24 + k].xyz, sh[28 + k].xyz, t.x); S[k] = mix(mix(a, b, t.y), mix(c, d, t.y), t.z); }
#ifdef IT
  s0 = S[0]; s1 = S[1]; s2 = S[2]; s3 = S[3];
#else
  s0 = vec4(lum(S[1]), lum(S[2]), lum(S[3]), lum(S[0]));
#endif
#ifdef LM
  vL = aL;
#endif
#ifdef RUG
  vL = ob.xy + p.zx * ob.zw;
#endif
#ifdef VL
  vE = texelFetch(tVL, ivec2(gl_VertexID & 1023, gl_VertexID >> 10), 0).rgb;
#endif
}`;
export const SHADOW = `
uniform sampler2DShadow tSh;
float shadow(vec3 p, vec3 n, float ndl) { if (uSunC.w < .5) return 1.; vec3 q = (uSM * vec4(p + n * (.012 + .03 * (1. - ndl)) , 1)).xyz; if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) return 1.; float a = ign(gl_FragCoord.xy) * 6.2832, s = 0.; q.z -= .00006;
#ifdef FAST
  for (int i = 0; i < 4; i++) { float r = sqrt((float(i) + .5) / 4.), b = a + float(i) * 2.399963; s += texture(tSh, vec3(q.xy + vec2(cos(b), sin(b)) * r * uSun.w, q.z)); } return s * .25;
#else
  for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.), b = a + float(i) * 2.399963; s += texture(tSh, vec3(q.xy + vec2(cos(b), sin(b)) * r * uSun.w, q.z)); } return s / 9.;
#endif
}`;
export const SURF_FS = COMMON + ZONE + SHADOW + `
uniform sampler2DArray tA, tN, tB, tM; uniform samplerCube tC;
in vec3 vP, vN; flat in vec4 M0, M1, M2, M3; out vec4 oC;
#if defined(LM) || defined(RUG)
uniform sampler2D tLM; in vec2 vL;
#endif
#ifdef LEAF
uniform sampler2D tLf;
#endif
#ifdef VL
in vec3 vE;
#endif
#ifdef IT
in vec3 vUV; in vec3 s0, s1, s2, s3;
#else
flat in vec3 vDom; in vec4 s0;
#endif
uniform vec4 uSel;
vec3 envAt(vec3 P, vec3 R, float rough) { vec3 r = R; if (b0.w < .5) { vec3 i = 1. / (R + vec3(1e-5)), t = max((b1.xyz - P) * i, (b0.xyz - P) * i); float k = max(min(min(t.x, t.y), t.z), .05); r = P + R * k - bc.xyz; } return textureLod(tC, r, sqrt(rough) * 1.02 * bc.w - .1).rgb; }
void tx(vec2 uv, vec2 gx, vec2 gy, float layer, out vec3 a, out vec3 n) { if (layer < 64.) { a = textureGrad(tA, vec3(uv, layer), gx, gy).rgb; n = textureGrad(tN, vec3(uv, layer), gx, gy).rgb; } else { a = textureGrad(tB, vec3(uv, layer - 64.), gx, gy).rgb; n = textureGrad(tM, vec3(uv, layer - 64.), gx, gy).rgb; } }
#ifdef VL
// 집 밖 들판: 돌담 밭, 유채밭, 귤밭, 숲, 길 (land.py 의 식과 같다)
vec3 fields(vec3 g, float tl, float n, float fw, float gx) {
  vec2 p = vP.xz, w = vec2(.9523 * p.x + .3051 * p.y + 5. * sin(p.y * .021 + 1.3) + 6. * sin(p.x * .013), -.3051 * p.x + .9523 * p.y + 5. * sin(p.x * .019 + .7)); float j = floor(w.y / 36.), u = w.x / 52. + .37 * j, i = floor(u), h = fract(.5 + i * .75487767 + j * .56984029); vec2 e = vec2(u - i, w.y / 36. - j); float d = min(min(e.x, 1. - e.x) * 52., min(e.y, 1. - e.y) * 36.);
  float k = .62 + 1.5 * tl + .35 * (n - .5), row = mix(.5 + .5 * sin(w.x * 4.6), .5, smoothstep(.25, .9, fw)), b = vn(p * .045 + 3.); vec3 soil = vec3(.150, .098, .062) * (.65 + .6 * row), c;
  if (h < .22) c = g * vec3(1.05, 1., .85) * (.8 + .4 * b); else if (h < .40) c = mix(soil, vec3(.075, .165, .035) * (.8 + .5 * b), smoothstep(.30, .62, row + .15 * (b - .5))); else if (h < .52) c = mix(vec3(.13, .20, .03), vec3(.70, .52, .025), .45 + .5 * vn(p * 1.3)); else if (h < .68) c = soil; else if (h < .80) c = vec3(.40, .33, .15) * (.8 + .4 * b); else c = vec3(.105, .155, .05) * (.8 + .5 * b);
  c *= k; c = mix(g * .95, c, smoothstep(.7, 1.6, d)); float far = smoothstep(190., 330., length(p)); float wd = smoothstep(.02, .16, sin(p.x * .0061 + 1.7 * sin(p.y * .0043)) * sin(p.y * .0052 + 1.3 * sin(p.x * .0037) + .8) + (n - .5) * .08) * smoothstep(230., 270., p.y); c = mix(c, vec3(.050, .085, .032) * (.55 + .9 * vn(p * .07)), wd);
  float wall = clamp((.42 - d) / max(fw, .05) + .5, 0., 1.) * min(1., .84 / max(fw, .84)) * (1. - wd); c = mix(c, vec3(.040, .039, .040) * (.7 + .6 * n), wall);
  float zc = 74. + .0012 * p.x * p.x, r1 = p.y < zc ? abs(p.x - 18.8) - 2.35 : 9., r2 = abs(p.y - zc) / sqrt(1. + .00000576 * p.x * p.x) - 3.1, r = min(r1, r2), q = max(fw, .05); c = mix(c, g * vec3(1.05, 1., .9), clamp((1.6 - r) / 1.2, 0., 1.)); vec3 as = vec3(.052, .053, .056) * (.8 + .4 * n); as = mix(as, vec3(.62), clamp((.07 - abs(r2 + .32)) / q + .5, 0., 1.) * min(1., .14 / q) * step(r2, 0.) * step(3.4, abs(p.x - 18.8))); as = mix(as, vec3(.62, .45, .08), clamp((.07 - abs(r2 + 3.1)) / q + .5, 0., 1.) * min(1., .14 / q) * step(3.4, abs(p.x - 18.8))); return mix(c, as, clamp(-r / q + .5, 0., 1.)); }
#endif
void main() {
#ifdef CLIP
  if (vP.y > uX.z) discard;
#endif
  #ifndef IT
  if (!gl_FrontFacing) { if (M3.w > 4.5) discard; oC = vec4(M0.rgb * .012 * uX.x, 1.); return; }
#endif
  float kind = M3.w; vec3 N = normalize(vN), V = uEye.xyz - vP; float dist = length(V); V /= dist;
#ifndef IT
  vec3 dm = abs(vDom); vec2 uv = dm.y > .6 ? vP.xz : dm.x > dm.z ? vec2(-vP.z * sign(vDom.x), vP.y) : vec2(vP.x * sign(vDom.z), vP.y);
#else
  vec2 uv = vUV.xy;
#ifndef LEAF
  if (!gl_FrontFacing) N = -N;
#endif
#endif
  vec3 Ng = N; uv = vec2(uv.x * M3.x + uv.y * M3.y, -uv.x * M3.y + uv.y * M3.x) * M1.w; vec2 gx = dFdx(uv), gy = dFdy(uv);
  vec3 alb = M0.rgb; float rough = M1.x, metal = M1.y, bumpy = 1.;
#ifdef LEAF
  { vec2 q = vUV.xy * 1024.; float l = max(0., .5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); vec4 lf = texture(tLf, vUV.xy); float aa = lf.a * (1. + l * .28); aa = (aa - .42) / max(fwidth(aa), .10) + .5; if (aa < .12) discard; alb = lf.rgb * M0.rgb; oC.a = clamp(aa, 0., 1.); }
#else
  if (M1.z >= 0.) { vec3 a, nm; tx(uv, gx, gy, M1.z, a, nm);
    if (kind > .5 && kind < 1.5) { // 땅: 모래, 풀밭, 바위를 높이와 기울기로 섞는다
      vec3 a2, n2, a3, n3; float m = vn(vP.xz * .11), m2 = vn(vP.xz * .53 + 7.), sl = 1. - N.y; vec2 g1 = dFdx(vP.xz), g2 = dFdy(vP.xz); tx(vP.xz * .47, g1 * .47, g2 * .47, uSel.z, a2, n2); tx(vP.xz * .31 + vP.y * .3, g1 * .31, g2 * .31, uSel.w, a3, n3);
      float gr = smoothstep(-2.3, -.7, vP.y + (m - .5) * 1.5 + (m2 - .5) * .9), rk = smoothstep(.13, .24, sl + (m2 - .5) * .10), wet = 1. - smoothstep(-5.05, -4.45 + m * .25, vP.y); a = a * (1.75 - .25 * m) * M0.rgb * (1. - .52 * wet); a2 *= vec3(.98, .92, .55) * (.75 + .6 * m2) * 1.15; a3 *= .8; alb = mix(mix(a, a2, gr), a3, rk); nm = mix(mix(nm, n2, gr), n3, rk); rough = mix(.95, .38, wet * (1. - gr)); alb *= .95;
      float gx = max(max(-33. - vP.x, vP.x - 37.), vP.z - 33.); 
#ifdef VL
      if (gx > 0. && gr > .5) alb = mix(alb, fields(alb, lum(a2), m2, dist * 1.3 / (uM0.w * max(V.y, .05)), gx), (1. - rk) * smoothstep(0., 2., gx));
#endif
      alb *= mix(1., M3.z, gr);
    }
    else { alb = a * M0.rgb; rough = clamp(nm.z * M1.x, .03, 1.); }
    if (kind > 1.5 && kind < 2.5) { vec3 a2, n2; tx(uv * .37 + .3, gx * .37, gy * .37, M1.z, a2, n2); float m = vn(vP.xz * .23) * .6 + vn(vP.xz * 1.7) * .4; alb = mix(alb, a2 * M0.rgb, .4) * (.74 + .5 * m) * mix(vec3(1), vec3(1.16, 1.03, .7), smoothstep(.45, .8, vn(vP.xz * .09 + 3.)) * .5); }
    vec2 q = (nm.xy * 2. - 1.004) * M2.w; vec3 p1 = dFdx(vP), p2 = dFdy(vP), c2 = cross(p2, N), c1 = cross(N, p1), T = c2 * gx.x + c1 * gy.x, B = c2 * gx.y + c1 * gy.y; float iv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); N = normalize((T * q.x + B * q.y) * iv + N * sqrt(max(.05, 1. - dot(q, q)))); }
#endif
  float nv = max(dot(N, V), .001); vec3 E; float ao = 1.;
#ifdef IT
  ao = vUV.z;
#ifdef RUG
  E = texture(tLM, vL).rgb * ao;
#else
  E = max(s0 + s1 * N.x + s2 * N.y + s3 * N.z, s0 * .06) * ao;
#endif
#else
  float e0 = max(s0.w + dot(s0.xyz, Ng), s0.w * .15), e1 = max(s0.w + dot(s0.xyz, N), s0.w * .15); float rt = clamp(e1 / max(e0, 1e-6), .45, 1.7);
#ifdef LM
  E = texture(tLM, vL).rgb * rt;
#else
  E = max(vE, vec3(0)) * rt;
#endif
#endif
  vec3 E1 = E; int nl = int(b1.w); for (int i = 0; i < 6; i++) { if (i >= nl) break; vec3 d = lp[i].xyz - vP; float r2 = dot(d, d), w = max(0., 1. - r2 * lp[i].w); if (w <= 0.) continue; vec3 l = d * inversesqrt(r2); float s = lc[i].w > .5 ? mix(.22, 1., smoothstep(.30, .78, abs(l.y))) : 1.; E += lc[i].rgb * (max(dot(N, l) * .85 + .15, 0.) * w * w * s / (r2 + .03)) * mix(1., ao, .5); }
  float ndl = dot(N, uSun.xyz), ngl = dot(Ng, uSun.xyz), sd = 0.; if (ngl > 0. && ndl > 0.) sd = shadow(vP, Ng, ngl); float sk = b0.w < .5 ? uM0.z : 1.; vec3 sun = uSunC.rgb * (max(ndl, 0.) * sd * sk); sd *= sk;
#ifdef IT
  if (kind > 3.5 && kind < 4.5) { float b = max(-ngl, 0.); if (b > 0.) sun += uSunC.rgb * b * M3.z * shadow(vP, -Ng, b); E += max(s0 - s1 * N.x - s2 * N.y - s3 * N.z, vec3(0)) * .35; } // 비치는 천
#endif
  vec3 dif = alb * (1. - metal), F0 = mix(vec3(.04 * M2.x), alb, metal), col = dif * (E + sun);
  if (uX.w < .5) {
    vec3 R = reflect(-V, N); float hz = min(1., 1. + 1.4 * dot(R, Ng)); vec3 env = envAt(vP, R, rough); vec4 k = rough * vec4(-1, -.0275, -.572, .022) + vec4(1, .0425, 1.04, -.04); float a4 = min(k.x * k.x, exp2(-9.28 * nv)) * k.x + k.y; vec2 AB = vec2(-1.04, 1.04) * a4 + k.zw;
#ifdef IT
    float oc = mix(1., ao, .75);
#else
    float oc = clamp(lum(E1) / max(e1, 1e-6) * 1.15 + .1, .12, 1.);
#endif
    col += env * (F0 * AB.x + AB.y * M2.x) * (hz * hz * oc);
    if (sd > 0.) { vec3 h = normalize(V + uSun.xyz); float nh = max(dot(N, h), 0.), al = max(rough * rough, .006), d = nh * nh * (al * al - 1.) + 1., D = al * al / (PI * d * d), kk = al * .5, G = 1. / ((nv * (1. - kk) + kk) * (ndl * (1. - kk) + kk) * 4.); vec3 F = F0 + (1. - F0) * pow(1. - max(dot(h, V), 0.), 5.); col += uSunC.rgb * PI * F * min(D * G, 60.) * ndl * sd; }
    if (M2.y > 0.) col += alb * E * M2.y * pow(1. - nv, 3.); // 천의 보송한 테두리
    if (M2.z > 0.) { float f = M2.z * (.04 + .96 * pow(1. - nv, 5.)); col = col * (1. - f) + envAt(vP, reflect(-V, Ng), .0025) * f * oc; } // 광택 칠
  } else col += F0 * E * 1.2;
  if (M0.w > 0.) { vec3 e = alb * M0.w; if (kind > 2.5 && kind < 3.5) e *= .7 + .3 * nv; col = kind > 2.5 && kind < 3.5 ? e : col + e; }
  if (b0.w > .5) { float f = .86 * (1. - exp(-dist * uFog.w)); col = mix(col, uFog.rgb, f) * uX.y; }
  if (uSel.x > 0.) col = mix(col, vec3(1.0, .62, .25) / uX.x, uSel.x * (.16 + .5 * pow(1. - nv, 2.)));
#ifdef GLS
  { float F = .04 + .96 * pow(1. - nv, 5.); vec3 e = envAt(vP, reflect(-V, N), .02); oC = vec4((e * F * 1.2 + col * .16 * M3.z) * uX.x, clamp(F + .10 + M3.z * .8, 0., 1.)); return; }
#endif
#ifdef LEAF
  oC.rgb = col * uX.x;
#else
  oC = vec4(col * uX.x, 1.);
#endif
}`;
// 그림자 지도
export const DEPTH_VS = COMMON + ZONE + `
layout(location=0) in vec3 aP;
#ifdef LEAF
layout(location=4) in vec2 aUV; out vec2 vU;
#endif
#ifdef CUT
out float vC;
#endif
void main() {
#ifdef LEAF
  vU = aUV * ps.w;
#endif
  vec3 p = aP / 65535. * ps.xyz + po.xyz;
#ifdef IT
  p = vec3(dot(m0, vec4(p, 1)), dot(m1, vec4(p, 1)), dot(m2, vec4(p, 1)));
#endif
#ifdef CUT
  vC = p.y - uX.z;
#endif
  gl_Position = uVP * vec4(p, 1); }`;
export const DEPTH_FS = `
#ifdef LEAF
uniform sampler2D tLf; in vec2 vU;
#endif
#ifdef CUT
in float vC;
#endif
void main() {
#ifdef CUT
  if (vC > 0.) discard;
#endif
#ifdef LEAF
  if (textureLod(tLf, vU, 1.).a < .4) discard;
#endif
}`;
export const FLAT_FS = `uniform vec4 uCol; out vec4 oC; in vec3 vP; void main() { oC = uCol; }`;
export const QUAD_VS = `out vec2 vQ; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vQ = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
export const FAR_VS = `out vec2 vQ; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vQ = p; gl_Position = vec4(p * 2. - 1., .999999, 1.); }`;
// 하늘: 파노라마 세 장 섞기 + 해 원반 + 별 + 달 + 먼 섬과 산
export const SKYF = `
uniform sampler2D tS0, tS1; uniform vec4 uSk; uniform vec4 uSkM; // uSk: 두 하늘 섞기, 해 원반, 별, 달
vec3 pano(vec3 d) { float e = asin(clamp(d.y, 0., 1.)); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, 1. - sqrt(e / 1.5707963)); vec3 a = pow(textureLod(tS0, uv, 0.).rgb, vec3(2.2)) * uSkM.x; if (uSk.x > 0.) a = mix(a, pow(textureLod(tS1, uv, 0.).rgb, vec3(2.2)) * uSkM.y, uSk.x); return a; }`;
export const SKY_FS = COMMON + SKYF + `
vec3 panoL(vec3 d, float l) { float e = asin(clamp(d.y, 0., 1.)); vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853 + .5, 1. - sqrt(e / 1.5707963)); return pow(textureLod(tS0, uv, l).rgb, vec3(2.2)) * uSkM.x; }
in vec2 vQ; out vec4 oC;
float ridge(float a, float f, float s) { float h = 0., w = 1., t = 0.; for (int i = 0; i < 5; i++) { h += w * vn(vec2(a * f + s, s * 1.7)); t += w; w *= .5; f *= 2.1; } return h / t; }
void main() {
  vec4 q = uIV * vec4(vQ * 2. - 1., 1., 1.); vec3 d = normalize(q.xyz / q.w - uEye.xyz); vec3 c = pano(d); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
  if (uSk.z > 0. && d.y > 0.) { vec3 s = d * 210.; vec3 id = floor(s); vec3 f = fract(s) - .5; float h = hash(id.xy + id.z * 17.3), b = pow(hash(id.yz + id.x * 5.1), 14.) * 1.6 + step(.985, h) * .12; vec3 o = (vec3(hash(id.xy + 3.), hash(id.yz + 5.), hash(id.zx + 9.)) - .5) * .5; float r = length(cross(f - o, d)); float tw = .75 + .25 * sin(uEye.w * (2. + 5. * h) + h * 80.); c += mix(vec3(.8, .88, 1.), vec3(1., .86, .7), hash(id.zx)) * (step(.955, h) * b * tw * smoothstep(.30, .04, r) * .055 * uSk.z * smoothstep(.0, .22, d.y) * (1. - smoothstep(.004, .02, lum(c)))); }
  vec3 sd = uSun.xyz; float g = acos(clamp(dot(d, sd), -1., 1.));
  if (uSk.w > 0.) { float r = g / .0105; if (r < 1.) { vec3 x = normalize(cross(vec3(0, 1, 0), sd)), y = cross(sd, x); vec2 p = vec2(dot(d, x), dot(d, y)) / .0105; float z = sqrt(max(0., 1. - r * r)), m = vn(p * 2.3 + 4.) * .6 + vn(p * 5. + 9.) * .4; c = mix(c, vec3(.95, .93, .86) * (.10 + .09 * smoothstep(.62, .35, m)) * (.75 + .25 * z), smoothstep(1., .94, r) * uSk.w); } c += vec3(.55, .65, .9) * (.010 * exp(-g * 22.) + .0030 * exp(-g * 5.)) * uSk.w; }
  else { c += uSunC.rgb * uSk.y * (smoothstep(.0065, .0052, g) * 34. + .5 * exp(-g * 60.) + .10 * exp(-g * 14.)); }
  { // 먼 산(한라산을 닮은 완만한 산)과 섬
    float a = az, hz = 0.; vec3 far = panoL(normalize(vec3(d.x, .05, d.z)), 5.5); float b = abs(a) > 1.57 ? 1. : 0.; float t = a < 0. ? a + 6.2831853 : a; float m = exp(-pow((t - 3.02) / .52, 2.)) * .125 + exp(-pow((t - 2.95) / .13, 2.)) * .012; m += (ridge(t, 5., 3.) - .5) * .022 * smoothstep(.0, .05, m); float land = b * (m + .010 + .012 * ridge(t, 9., 8.)) * smoothstep(1.62, 2.05, t) * smoothstep(4.66, 4.2, t);
    float is1 = .030 * exp(-pow(abs((a + .62) / .070), 2.6)) + .012 * exp(-pow(abs((a + .52) / .10), 2.)); is1 = max(0., is1 - .0012) * (.86 + .28 * ridge(a, 60., 2.)); float is2 = max(0., .010 * exp(-pow(abs((a - .86) / .13), 4.)) - .0012) * (.7 + .6 * ridge(a, 40., 5.));
    float px = 1.4 / uM0.w; vec3 dk = far * mix(.40, .62, uM0.x < .5 ? 1. : 0.) * vec3(.86, .98, 1.12); c = mix(c, mix(far, dk, mix(.12, .74, smoothstep(.0, .105, el))), smoothstep(-px, px, land - el) * step(-.02, el)); c = mix(c, mix(far, dk, .92), smoothstep(-px, px, max(is1, is2) - el) * step(-.02, el)); }
  oC = vec4(c * uX.y * uX.x * uM0.y, 1.);
}`;
// 유리
export const GLASS_VS = COMMON + ZONE + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aK; uniform vec3 uOff; out vec3 vP, vN; flat out vec2 vK;
void main() { vec3 p = aP + uOff; vP = p; vN = aN; vK = aK; gl_Position = uVP * vec4(p, 1); }`;
export const GLASS_FS = COMMON + ZONE + `
uniform samplerCube tC; in vec3 vP, vN; flat in vec2 vK; out vec4 oC;
void main() {
#ifdef CLIP
  if (vP.y > uX.z) discard;
#endif
  vec3 V = normalize(uEye.xyz - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float nv = dot(N, V), F = .035 + .965 * pow(1. - nv, 5.); F = F + F * (1. - F); vec3 R = reflect(-V, N), r = R; if (b0.w < .5) { vec3 i = 1. / (R + vec3(1e-5)), t = max((b1.xyz - vP) * i, (b0.xyz - vP) * i); r = vP + R * max(min(min(t.x, t.y), t.z), .05) - bc.xyz; }
  vec3 e = textureLod(tC, r, vK.x > 1.5 ? 5. : vK.x > .5 && b0.w > .5 ? 3.4 : 1.1).rgb * (b0.w > .5 ? uX.y : 1.); vec3 c = e * F; float a = F * .9 + .02;
  if (vK.x > .5 && vK.x < 1.5) { a = max(a, .09); c = c * 1.35 + vec3(.55, .78, .70) * zp.x * .075; }
  if (vK.x > 1.5) { vec3 m = textureLod(tC, vec3(-V.x, V.y * .2, -V.z), 4.).rgb; c = c * .4 + (zp.x * vec3(.95, 1., .99) * .75 + m * .1); a = .80; }
  oC = vec4(c * uX.x, a);
}`;
// 빛 그림 합치기: 때와 전등 상태에 맞춰 다섯 층을 더한다
export const COMP_VS = `layout(location=0) in vec4 aR; layout(location=1) in float aG; layout(location=2) in vec4 aM; layout(location=3) in float aM4; uniform vec2 uSz; flat out int vG; flat out vec4 vM; flat out float vM4;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec2 p = mix(aR.xy - 2., aR.xy + aR.zw + 2., q); vG = int(aG); vM = aM; vM4 = aM4; gl_Position = vec4(p / uSz * 2. - 1., 0, 1); }`;
export const COMP_FS = `uniform sampler2D t0, t1, t2, t3, t4; uniform vec3 uW; uniform vec4 uG[40]; uniform vec4 uT[40]; flat in int vG; flat in vec4 vM; flat in float vM4; out vec4 oC;
vec3 s(sampler2D t, ivec2 p) { vec3 c = texelFetch(t, p, 0).rgb; return c * c; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = vec3(0); if (uW.x > 0.) c += s(t0, p) * vM.x * uW.x; if (uW.y > 0.) c += s(t1, p) * vM.y * uW.y; if (uW.z > 0.) c += s(t2, p) * vM.z * uW.z; vec4 g = uG[vG]; c *= g.z; if (g.x > 0.) c += s(t3, p) * vM.w * g.x; if (g.y > 0.) c += s(t4, p) * vM4 * g.y; oC = vec4(c * uT[vG].rgb, 1); }`;
export const COMPV_FS = `uniform sampler2D t0, t1, t2, t3, t4; uniform vec3 uW; uniform vec4 uG[40]; uniform vec4 uT[40]; uniform float uV[5]; out vec4 oC; in vec2 vQ;
vec4 s(sampler2D t, ivec2 p) { vec4 c = texelFetch(t, p, 0); return vec4(c.rgb * c.rgb, c.a); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 a = s(t0, p); int G = int(a.a * 255. + .5); vec4 g = uG[G]; vec3 c = (a.rgb * uV[0] * uW.x + s(t1, p).rgb * uV[1] * uW.y + s(t2, p).rgb * uV[2] * uW.z) * g.z + s(t3, p).rgb * uV[3] * g.x + s(t4, p).rgb * uV[4] * g.y; oC = vec4(c * uT[G].rgb, 1); }`;
// 반사 그림을 거친 정도에 맞게 흐린다
export const PREF_FS = `uniform samplerCube tC; uniform vec4 uF; in vec2 vQ; out vec4 oC;
vec3 dir(vec2 q, int f) { q = q * 2. - 1.; if (f == 0) return vec3(1, -q.y, -q.x); if (f == 1) return vec3(-1, -q.y, q.x); if (f == 2) return vec3(q.x, 1, q.y); if (f == 3) return vec3(q.x, -1, -q.y); if (f == 4) return vec3(q.x, -q.y, 1); return vec3(-q.x, -q.y, -1); }
void main() { vec3 N = normalize(dir(vQ, int(uF.x))); vec3 u = normalize(cross(abs(N.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), N)), v = cross(N, u); float al = uF.y * uF.y, w = 0.; vec3 c = vec3(0); const int n = 28; for (int i = 0; i < n; i++) { float a = float(i) * 2.399963, x = (float(i) + .5) / float(n), ct = sqrt((1. - x) / (1. + (al * al - 1.) * x)), st = sqrt(1. - ct * ct); vec3 h = u * (cos(a) * st) + v * (sin(a) * st) + N * ct, l = reflect(-N, h); float k = dot(N, l); if (k > 0.) { c += min(textureLod(tC, l, uF.z).rgb, vec3(24)) * k; w += k; } } oC = vec4(c / w, 1); }`;
// 후처리
export const DOWN_FS = `uniform sampler2D t0; uniform vec4 uF; in vec2 vQ; out vec4 oC; vec3 g(vec2 o) { return min(textureLod(t0, vQ + o * uF.xy, 0.).rgb, vec3(uF.w)); } void main() { vec3 c = g(vec2(0)) * .25 + (g(vec2(-1, -1)) + g(vec2(1, -1)) + g(vec2(-1, 1)) + g(vec2(1, 1))) * .125 + (g(vec2(2, 0)) + g(vec2(-2, 0)) + g(vec2(0, 2)) + g(vec2(0, -2))) * .0625; if (uF.z > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uF.z * .6, uF.z * 2.2, l); } oC = vec4(c, 1); }`;
export const UP_FS = `uniform sampler2D t0; uniform vec4 uF; in vec2 vQ; out vec4 oC; vec3 g(float x, float y) { return textureLod(t0, vQ + vec2(x, y) * uF.xy, 0.).rgb; } void main() { oC = vec4((g(0., 0.) * 4. + (g(-1., 0.) + g(1., 0.) + g(0., -1.) + g(0., 1.)) * 2. + g(-1., -1.) + g(1., -1.) + g(-1., 1.) + g(1., 1.)) / 16. * uF.z, 1); }`;
export const POST_FS = `uniform sampler2D t0, t1; uniform vec3 uWB; uniform vec4 uP; uniform vec4 uP2; in vec2 vQ; out vec4 oC;
vec3 agx(vec3 c) { const mat3 A = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104); c = A * max(c, vec3(1e-6)); c = clamp((log2(c) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232; float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, vec3(0)), vec3(uP2.x)); l = pow(max(l, 0.), uP2.x); c = l + uP2.y * (c - l); const mat3 I = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116); return clamp(I * c, 0., 1.); }
float n1(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() { vec3 c = textureLod(t0, vQ, 0.).rgb; c += textureLod(t1, vQ, 0.).rgb * uP.x; vec2 q = vQ - .5; c *= 1. - uP.y * dot(q, q) * 1.5; c *= uWB; vec3 o = agx(c); o += (n1(gl_FragCoord.xy + uP.z) - .5) / 170.; oC = vec4(mix(o, vec3(uP2.w > 1. ? 1. : 0.), clamp(uP.w, 0., 1.)), 1); }`;
