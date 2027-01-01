// 마을 그리기: 미리 계산한 빛 + 해 + 반사. 세상의 모든 물체가 같은 빛 식을 쓴다
import * as T from '../lib/three.module.min.js';
import { CLOSED } from './config.js';
export const EM = 3, SM = 6, RM = 8;
export const SUN = new T.Vector3(-.852, .384, .43).normalize(), DISC = new T.Vector3(-.88, .165, .44).normalize();
export const SUNC = new T.Color(6.4, 3.84, 1.984);
const HEAD = `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow;`;
// 모든 셰이더가 함께 쓰는 값
export const U = {
  uVP: { value: new T.Matrix4() }, uCam: { value: new T.Vector3() }, uTime: { value: 0 }, uSun: { value: SUN }, uDisc: { value: DISC }, uSunC: { value: SUNC },
  tA: { value: null }, tB: { value: null }, tInd: { value: null }, tDir: { value: null }, tSun: { value: null }, tRefl: { value: null }, tSky: { value: null }, tAtlas: { value: null }, tWater: { value: null },
  uZ: { value: [] }, uYard: { value: 0 }, uPl: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -99, 0, 1)) }, uPc: { value: Array.from({ length: 4 }, () => new T.Vector3()) }, uExp: { value: 1.42 },
  uShM: { value: new T.Matrix4() }, tSh: { value: null }, uShOn: { value: 0 }, uFade: { value: 1 }, uSmk: { value: new T.Vector4(.5, .5, .5, 0) },
};
export const COMMON = /* glsl */`
uniform vec3 uCam, uSun, uDisc, uSunC; uniform float uTime, uExp; uniform vec4 uPl[4]; uniform vec3 uPc[4]; uniform sampler2D tRefl, tSky; uniform vec4 uZ[34]; uniform vec4 uSmk;
vec3 sky(vec3 d){ float e = asin(clamp(d.y, 0., 1.)); vec3 c = textureLod(tSky, vec2(atan(d.z, d.x) * .15915494 + .5, sqrt(e * .63661977)), 0.).rgb; return c * c * ${SM.toFixed(1)}; }
vec3 fogCol(vec3 d){ float k = max(dot(normalize(vec3(d.x, d.y * .5, d.z)), uDisc), 0.); return mix(vec3(.46, .335, .39), vec3(1.42, .74, .36), k * k * k * .85); }
vec3 smk(vec3 d){ float a = d.x * 3.1 + uTime * .16, b = d.y * 4.3 - uTime * .11, e = d.z * 3.1 - uTime * .13; vec3 w = vec3(sin(a + 1.7 * sin(b + e)), sin(b * 1.3 + 1.9 * sin(e * 1.2 - a)), sin(e * 1.7 + 1.6 * sin(a * 1.4 + b))); float n = dot(w, vec3(.42, .36, .30)), m = sin((a + w.y) * 2.6 + w.x * 1.8) * sin((e - b + w.z) * 2.3); return uSmk.rgb * (1. + .26 * n + .15 * m + .22 * d.y); }
vec3 fog(vec3 c, vec3 d, float t){ float f = 1. - exp(-max(t - 8., 0.) * .0042); c = mix(c, fogCol(d), f * .82); if (uSmk.a > .004) c = mix(c, smk(d), uSmk.a * smoothstep(.9, 2.7, t)); return c; }
vec2 oct(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 p = n.xz; if (n.y < 0.) p = (1. - abs(p.yx)) * vec2(p.x >= 0. ? 1. : -1., p.y >= 0. ? 1. : -1.); return p * .5 + .5; }
vec3 rlv(vec2 o, float z, float l){ vec2 uv; if (l < .5) uv = (vec2(mod(z, 8.), floor(z / 8.)) * 128. + 1. + o * 126.) / vec2(1024., 544.); else if (l < 1.5) uv = (vec2(mod(z, 16.) * 64., 384. + floor(z / 16.) * 64.) + 1. + o * 62.) / vec2(1024., 544.); else uv = (vec2(z * 32., 512.) + 1. + o * 30.) / vec2(1024., 544.); vec3 c = textureLod(tRefl, uv, 0.).rgb; return c * c * ${RM.toFixed(1)}; }
// 방 모양에 맞춘 반사
vec3 refl(vec3 p, vec3 r, int z, float rough){ vec4 a = uZ[z * 2], b = uZ[z * 2 + 1]; vec3 lo = vec3(a.x, -.05, a.y), hi = vec3(a.z, a.w, a.w), c = vec3(b.x, b.y, b.z); hi = vec3(a.z, b.w, a.w); vec3 ir = 1. / (r + step(abs(r), vec3(1e-5)) * 1e-5), t = max((lo - p) * ir, (hi - p) * ir); float d = min(min(t.x, t.z), r.y > 0. ? 40. : t.y); vec3 q = p + r * max(d, 0.) - c; if (r.y > 0. && (p.y + r.y * d) > hi.y) q = r; vec2 o = oct(normalize(q)); float l = clamp(rough * 3.2 - .3, 0., 2.); float f = floor(l); return mix(rlv(o, float(z), f), rlv(o, float(z), min(f + 1., 2.)), l - f); }
vec3 plights(vec3 p, vec3 n){ vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 d = uPl[i].xyz - p; float q = dot(d, d), r = uPl[i].w; if (q < r * r) { float k = 1. - q / (r * r); s += uPc[i] * (k * k / (1. + q * .6)) * (.35 + .65 * max(dot(n, d) * inversesqrt(q + 1e-4), 0.)); } } return s; }
float ggx(float nh, float r){ float a = r * r, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.14159 * d * d + 1e-6); }
#ifdef TONE
vec3 tone(vec3 x){ x *= uExp; x = mix(vec3(dot(x, vec3(.27, .67, .06))), x, 1.07); x = (x * (2.51 * x * .62 + .03)) / (x * (2.43 * x * .62 + .59) + .14); return pow(clamp(x, 0., 1.), vec3(.4545)); }
#else
vec3 tone(vec3 x){ return dot(x, x) >= 0. ? min(x, vec3(24.)) : vec3(0.); }
#endif
`;
export const SHADOW = /* glsl */`
#ifdef SH
uniform mat4 uShM; uniform sampler2DShadow tSh; uniform float uShOn;
float shade(vec3 p){ if (uShOn < .5) return 1.; vec4 q = uShM * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; if (any(lessThan(s, vec3(.002))) || any(greaterThan(s, vec3(.998)))) return 1.; s.z -= .0012; float o = .00055; return (texture(tSh, s + vec3(-o, -o * .4, 0.)) + texture(tSh, s + vec3(o * .4, -o, 0.)) + texture(tSh, s + vec3(o, o * .4, 0.)) + texture(tSh, s + vec3(-o * .4, o, 0.))) * .25; }
#else
#define shade(p) 1.
#endif
`;
const WV = /* glsl */`${HEAD}
in vec3 position; in vec4 aN, aT; in vec2 aUv, aLm; in vec4 aVl, aMat, aTint; uniform mat4 uVP; uniform float uTime;
out vec3 vP, vN; out vec4 vT; out vec2 vUv; centroid out vec2 vLm; centroid out vec4 vVl, vTi; flat out vec4 vM;
void main(){ vec3 p = position;
#ifdef SWAY
 float s = aT.w; if (s > 0.) { float w = uTime * 1.7 + p.x * .9 + p.z * .7; p.x += sin(w) * s * .10 + sin(w * 2.7 + p.y * 3.) * s * .035; p.z += cos(w * .83) * s * .12; p.y += sin(w * 1.9) * s * .02; }
#endif
 vP = p; vN = aN.xyz; vT = vec4(aT.xyz, aN.w); vUv = aUv; vLm = aLm; vVl = aVl; vM = aMat; vTi = aTint; gl_Position = uVP * vec4(p, 1.); }`;
const WF = /* glsl */`${HEAD}
in vec3 vP, vN; in vec4 vT; in vec2 vUv; centroid in vec2 vLm; centroid in vec4 vVl, vTi; flat in vec4 vM; layout(location = 0) out vec4 o;
uniform sampler2DArray tA, tB; uniform sampler2D tInd, tDir, tSun, tAtlas;
${COMMON}${SHADOW}
void main(){
 vec3 Vd = uCam - vP; float dist = length(Vd); Vd /= dist; vec3 N = normalize(vN), n0 = N; float al = 1.; vec3 alb; float rough; float glossy = vM.w / 255.;
#ifdef DECAL
 vec4 tx = texture(tAtlas, vUv); al = tx.a; if (al < .01) discard; vec3 tn = clamp(vTi.rgb, 0., 1.); alb = tx.rgb * tn * tn; rough = mix(.8, .12, glossy);
#else
 vec4 ta = texture(tA, vec3(vUv, vM.x)); vec3 tb = texture(tB, vec3(vUv, vM.x)).rgb; vec3 tc = clamp(vTi.rgb, 0., 1.); alb = ta.rgb * tc * tc * 1.02; rough = tb.b; vec2 nm = tb.rg * 2. - 1.; vec3 Tn = vT.xyz - N * dot(N, vT.xyz); Tn *= inversesqrt(max(dot(Tn, Tn), 1e-5)); vec3 B = cross(N, Tn) * vT.w; float nz = sqrt(max(1. - dot(nm, nm), .04));
 float pud = 0.;
#ifdef LM
 if (n0.y > .97 && glossy > 0.) { float w = texture(tB, vec3(vP.xz * .043 + .31, 1.)).b * .6 + texture(tB, vec3(vP.zx * .117, 1.)).b * .4; pud = smoothstep(.79 - glossy * .055, .705 - glossy * .055, w) * smoothstep(0., .35, glossy); float damp = smoothstep(.86, .72, w) * glossy; alb *= 1. - .38 * damp - .22 * pud; rough = mix(rough * (1. - .42 * damp), .07, pud); nm *= 1. - .93 * pud; } else
#endif
 { rough = mix(rough, .16, glossy); }
 N = normalize(Tn * nm.x + B * nm.y + N * nz);
#endif
 vec3 ind; float sv; float occ;
#if defined(LM) || defined(DECAL)
 vec3 e = texture(tInd, vLm).rgb; ind = e * e * ${EM.toFixed(1)}; vec3 D = texture(tDir, vLm).rgb * 2. - 1.; sv = texture(tSun, vLm).r; float a = .55 + .75 * dot(N, D), b = .55 + .75 * dot(n0, D); ind *= clamp(a / max(b, .2), .35, 1.7); sv = smoothstep(.04, .96, sv);
#else
 vec4 vq = clamp(vVl, 0., 1.); ind = vq.rgb * vq.rgb * ${EM.toFixed(1)}; ind *= .86 + .14 * N.y + .30 * (dot(N, vec3(0., 1., 0.)) - n0.y); sv = vq.a;
#endif
 occ = clamp(dot(ind, vec3(.5)) * 1.6, 0., 1.); ind = ind * 1.06 + vec3(.016, .0165, .020);
 float nl = dot(N, uSun);
#ifdef SWAY
 nl = vTi.a > .5 ? mix(abs(nl), max(nl, 0.), .45) + .12 : max(nl, 0.);
#else
 nl = max(nl, 0.);
#endif
 float sh = sv > .01 && nl > 0. ? sv * shade(vP) : sv; vec3 c = alb * (ind + uSunC * (nl * sh * .3183) + plights(vP, N));
 float nv = max(dot(N, Vd), .02); vec3 R = reflect(-Vd, N); float F = .04 + .96 * pow(1. - nv, 5.) * (1. - rough) * (1. - rough);
#ifndef FLATSPEC
 if (F * (1.2 - rough) > .012) { c += refl(vP, R, int(vM.y + .5), rough) * F * occ * (1.15 - rough * .55); }
#endif
 vec3 H = normalize(Vd + uDisc); c += uSunC * min(ggx(max(dot(N, H), 0.), max(rough, .14)), 26.) * .04 * max(dot(N, uDisc), 0.) * sh * .5;
 if (vM.z > 0.) c += alb * vec3(1., .80, .56) * (vM.z / 255. * vM.z / 255.) * 4.6;
 c = fog(c, -Vd, dist); o = vec4(tone(c), al); }`;
const mk = (def, o = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: WV, fragmentShader: WF, uniforms: U, defines: def, ...o });
export const mats = {};
export function buildMats(q) { const t = q.post ? {} : { TONE: 1 }, f = { ...(q.low ? { FLATSPEC: 1 } : {}), ...(q.shadow ? { SH: 1 } : {}) }, h = q.shadow ? { SH: 1 } : {}; for (const k in mats) mats[k].dispose?.(); mats.lm = mk({ LM: 1, ...t, ...f }); mats.vt = mk({ ...t, ...f }); mats.tw = mk({ SWAY: 1, FLATSPEC: 1, ...t, ...h }, { side: T.DoubleSide }); mats.dc = mk({ DECAL: 1, ...t, ...f }, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mats.sky = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, defines: t, depthWrite: false, depthTest: true, side: T.BackSide, vertexShader: `${HEAD} in vec3 position; uniform mat4 uVP; uniform vec3 uCam; out vec3 d; void main(){ d = position; vec4 p = uVP * vec4(uCam + position * 900., 1.); gl_Position = p.xyww; }`, fragmentShader: `${HEAD} in vec3 d; layout(location=0) out vec4 o; ${COMMON} void main(){ vec3 v = normalize(d); vec3 c = v.y > 0. ? sky(v) : fogCol(v); float g = dot(v, uDisc); c += uSunC * (smoothstep(.99935, .99965, g) * 3.2 + pow(max(g, 0.), 900.) * .55 + pow(max(g, 0.), 60.) * .05); c = mix(c, fogCol(v), exp(-max(v.y, 0.) * 26.) * .5); if (uSmk.a > .004) c = mix(c, smk(v), uSmk.a); o = vec4(tone(c), 1.); }` });
  mats.sea = new T.RawShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, defines: t, vertexShader: `${HEAD} in vec3 position; uniform mat4 uVP; out vec3 p; void main(){ p = position; gl_Position = uVP * vec4(p, 1.); }`, fragmentShader: `${HEAD} in vec3 p; uniform sampler2D tWater; uniform float uYard; layout(location=0) out vec4 o; ${COMMON}
  void main(){ vec3 V = uCam - p; float t = length(V); V /= t; vec2 q = p.xz; vec3 a = texture(tWater, q * .045 + uTime * vec2(.011, .006)).rgb, b = texture(tWater, q.yx * .13 - uTime * vec2(.016, .021)).rgb, e = texture(tWater, q * .009 + uTime * vec2(.0021, -.0017)).rgb; vec2 n = ((a.xy - .5) * .9 + (b.xy - .5) * .55 * exp(-t * .02) + (e.xy - .5) * .8) * mix(.62, .16, smoothstep(20., 400., t)); vec3 N = normalize(vec3(n.x, 1., n.y)); float nv = max(dot(N, V), .0); float F = .02 + .98 * pow(1. - nv, 5.); vec3 R = reflect(-V, N); R.y = abs(R.y) + .02; vec3 r = sky(normalize(R)); float dk = min(max(4. - p.x, 0.) + max(0., max(8. - p.z, p.z - 30.)) * step(p.z, 60.), p.z > 60.4 ? length(vec2(max(0., max(16. - p.x, p.x - 56.)), p.z - 60.4)) : 1e3); if (uYard > .5) dk = uYard > 1.5 ? 3. : max(24. - p.x, 0.); float w = a.z * .55 + b.z * .45; vec3 deep = mix(vec3(.018, .060, .072), vec3(.05, .16, .16), exp(-dk * .22)) * 1.5; deep += vec3(.10, .16, .12) * pow(max(w - .45, 0.) * 2., 2.) * .5; vec3 c = mix(deep, r, F); float g = max(dot(normalize(V + uDisc), N), 0.); c += uSunC * (pow(g, 900.) * 7. + pow(g, 120.) * .28) * smoothstep(-.02, .12, uDisc.y); float fo = smoothstep(.9, 0., dk + (w - .5) * 1.4 + sin(uTime * .8 + q.x * .4 + q.y * .35) * .22) * smoothstep(.36, .62, b.z * .6 + a.z * .4); c = mix(c, vec3(.95, .78, .68), fo * .7); c = fog(c, -V, t * .55); float hz = smoothstep(260., 900., t); c = mix(c, fogCol(-V), hz * .85); if (uSmk.a > .004) c = mix(c, smk(-V), uSmk.a); o = vec4(tone(c), 1.); }` });
  return mats; }

// 사람이 몰려 서버가 바쁘거나 받다가 끊기면 조금씩 더 쉬었다가 다시 받는다. 없는 파일은 바로 포기한다
const BUSY = new Set([408, 425, 429, 500, 502, 503, 504]), nap = ms => new Promise(r => setTimeout(r, ms));
export const bin = async (u, o) => { for (let i = 0; ; i++) { let r = null; try { r = await fetch(u, i ? { ...o, cache: 'no-cache' } : o); if (r.ok) return new Response(await r.blob()); } catch { r = null; } if (i > 4 || r && !BUSY.has(r.status)) throw Error(u); const w = r && +r.headers.get('retry-after') || 0; await nap(Math.max(Math.min(w, 20) * 1000, 500 * 2 ** i) * (.75 + Math.random() * .5)); } };
const img = async u => { const b = await (await bin(u)).blob(); return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
// 묶은 자료. 클로드 링크에서는 글자로 바꾼 .json을 받는다 (tools/link.mjs가 만든다)
const un64 = t => { const s = atob(t), n = s.length, o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = s.charCodeAt(i); return o; };
export async function gunz(u, o) { const J = async () => un64(await (await bin(u.replace(/\.bin$/, '.json'), o)).json()), B = async () => new Uint8Array(await (await bin(u, o)).arrayBuffer()), h = await (CLOSED ? J().catch(B) : B().catch(J)); if (h[0] !== 31 || h[1] !== 139) return h; return new Uint8Array(await new Response(new Blob([h]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export const probes = { d: null };
export async function loadWorld(R, base, q, prog) {
  const gl = R.getContext(), N = q.tex, tot = 40; let dn = 0; const tick = () => prog && prog(Math.min(1, ++dn / tot)); const wait = p => p.then(v => { tick(); return v; });
  const tex = (im, srgb, o = {}) => { const t = new T.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = !!o.mip; t.minFilter = o.mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = o.rep ? T.RepeatWrapping : T.ClampToEdgeWrapping; if (o.wrapS) t.wrapS = T.RepeatWrapping; if (srgb) t.colorSpace = T.SRGBColorSpace; if (o.an) t.anisotropy = o.an; t.needsUpdate = true; t.onUpdate = () => { im.close?.(); }; return t; };
  // 질감 묶음은 한 장씩 바로 그래픽 메모리로 올린다
  const arr = (size, srgb) => { const t = new T.DataArrayTexture(null, 1, 1, 16), g = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, g); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(size) + 1, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, 16); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D_ARRAY, x.TEXTURE_MAX_ANISOTROPY_EXT, q.aniso); const p = R.properties.get(t); p.__webglTexture = g; p.__webglInit = true; t.version = 0; return { t, g, size }; };
  const A = arr(N, true), B = arr(Math.min(N, 512), false); R.state.unbindTexture?.();
  const up = async (a, i, u) => { let im = await img(u); if (im.width !== a.size) { const s = await createImageBitmap(im, { resizeWidth: a.size, resizeHeight: a.size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); im.close(); im = s; } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, a.g); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, a.size, a.size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im); im.close(); R.resetState(); };
  const jobs = []; for (let i = 0; i < 16; i++) { const k = String(i).padStart(2, '0'); jobs.push(wait(up(A, i, `${base}t/a${k}.webp`)), wait(up(B, i, `${base}t/b${k}.jpg`))); }
  const one = (n, s, o, key) => jobs.push(wait(img(base + n).then(im => { U[key].value = tex(im, s, o); })));
  one('sky.webp', false, { wrapS: 1 }, 'tSky'); one('atlas.webp', true, { mip: 1, an: q.aniso }, 'tAtlas'); one('t/water.jpg', false, { rep: 1, mip: 1, an: 2 }, 'tWater');
  const first = loadLand('village', tick); jobs.push(first); await Promise.all(jobs);
  for (const a of [A, B]) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, a.g); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } R.resetState(); U.tA.value = A.t; U.tB.value = B.t; buildMats(q); const G = new T.Group(); G.matrixAutoUpdate = false;
  const sky = new T.Mesh(new T.BoxGeometry(2, 2, 2).rotateY(.37), mats.sky); /* 상자 모서리가 카메라 면에 딱 놓이면(고개가 정확히 45도) 하늘이 깨진다. 조금 돌려 둔다 */ sky.frustumCulled = false; sky.renderOrder = 3; sky.userData.t = 'sky'; const sg = new T.PlaneGeometry(2400, 2400, 24, 24); sg.rotateX(-Math.PI / 2); sg.translate(0, -1.25, 0); const sea = new T.Mesh(sg, mats.sea); sea.renderOrder = 2; sea.userData.t = 'sea'; sea.frustumCulled = false; G.add(sky, sea);
  const V = { G, chunks: [], see() { }, zones: [], lands: {}, wait: {}, open(v) { if (!!V.cl !== !!v) { V.cl = v; V.lands.village.open(v); } }, remat() { G.traverse(m => { if (m.isMesh) m.material = mats[m.userData.t]; }); },
    // 맵 하나를 받아 둔다. 두 번 부르면 같은 것을 기다린다
    load(n) { return V.wait[n] ||= loadLand(n).then(L => add(n, L), e => { delete V.wait[n]; throw e; }); },
    use(n) { const L = V.lands[n]; if (!L || V.cur === n) return; for (const k in V.lands) V.lands[k].G.visible = k === n; V.cur = n; V.chunks = L.chunks; V.see = L.see; V.zones = L.zones; for (const k in L.tex) U[k].value = L.tex[k]; U.uZ.value = L.z; U.uYard.value = n === 'village' ? 0 : n === 'yard' ? 1 : 2; probes.d = L.probes; } };
  const add = (n, L) => { L.G.traverse(m => { if (m.isMesh) m.material = mats[m.userData.t]; }); V.lands[n] = L; G.add(L.G); L.G.visible = false; return L; }; V.wait.village = first; add('village', await first); V.use('village'); return V;
  /* 맵 하나: 빛 그림, 모양, 보임표. 마을은 assets, 난투 마당은 assets/yard */
  async function loadLand(name, tk = () => { }) { const dir = name === 'village' ? base : `${base}${name}/`, tx = {}, on = (n, k) => img(dir + n).then(im => { tx[k] = tex(im, false); tk(); }); const [W] = await Promise.all([gunz(dir + 'world.bin').then(b => { tk(); return b; }), on('lm.webp', 'tInd'), on('ld.webp', 'tDir'), on('sv.webp', 'tSun'), on('rf.webp', 'tRefl')]);
  const hl = new DataView(W.buffer, W.byteOffset).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(W.subarray(4, 4 + hl))); let o = 4 + hl; const nV = H.nV, S = {}; for (const [n, nb] of H.streams) { const a = new Int32Array(nV); let p = 0; const b0 = W.subarray(o, o + nV), b1 = nb > 1 ? W.subarray(o + nV, o + nV * 2) : null, b2 = nb > 2 ? W.subarray(o + nV * 2, o + nV * 3) : null; for (let i = 0; i < nV; i++) { const z = b0[i] | (b1 ? b1[i] << 8 : 0) | (b2 ? b2[i] << 16 : 0); p += (z & 1) ? -((z + 1) >> 1) : z >> 1; a[i] = p; } S[n] = a; o += nV * nb; }
  const pack = (C, ks, f = v => v) => { const k = ks.length, a = new C(nV * k); ks.forEach((n, c) => { const s = S[n]; for (let i = 0; i < nV; i++) a[i * k + c] = f(s[i]); delete S[n]; }); return a; };
  const pos = pack(Float32Array, ['p0', 'p1', 'p2'], v => v / 512 - 200), nr = pack(Int8Array, ['n0', 'n1', 'n2', 'n3']), tn = pack(Int8Array, ['t0', 't1', 't2', 't3']), uv = pack(Float32Array, ['u0', 'u1'], v => v / 4096), lu = pack(Uint16Array, ['l0', 'l1']), vl = pack(Uint8Array, ['v0', 'v1', 'v2', 'v3']), ma = pack(Uint8Array, ['m0', 'm1', 'm2', 'm3']), ti = pack(Uint8Array, ['c0', 'c1', 'c2', 'c3']);
  const nI = H.nI, ix = new Uint32Array(nI); { let m = 0; for (let i = 0; i < nI; i++) { const d = W[o + i] | (W[o + nI + i] << 8) | (W[o + nI * 2 + i] << 16), v = m - d; ix[i] = v; if (v >= m) m = v + 1; } o += nI * 3; } const pd = W.slice(o, o + H.np); o += H.np; const pvs = W.slice(o, o + 36 * 32 * H.nc);
  const at = { position: new T.BufferAttribute(pos, 3), aN: new T.BufferAttribute(nr, 4, true), aT: new T.BufferAttribute(tn, 4, true), aUv: new T.BufferAttribute(uv, 2), aLm: new T.BufferAttribute(lu, 2, true), aVl: new T.BufferAttribute(vl, 4, true), aMat: new T.BufferAttribute(ma, 4), aTint: new T.BufferAttribute(ti, 4, true) }; const index = new T.BufferAttribute(ix, 1); for (const k in at) at[k].onUpload(function () { this.array = null; }); index.onUpload(function () { this.array = null; });
  const LG = new T.Group(); LG.matrixAutoUpdate = false; const chunks = [], open = []; for (const [t, st, n, ...b] of H.chunks) { const g = new T.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(index); g.setDrawRange(st, n); g.boundingBox = new T.Box3(new T.Vector3(b[0], b[1], b[2]), new T.Vector3(b[3], b[4], b[5])); g.boundingSphere = g.boundingBox.getBoundingSphere(new T.Sphere()); const m = new T.Mesh(g, mats[t]); m.userData.t = t; m.matrixAutoUpdate = false; m.renderOrder = t === 'dc' ? 5 : t === 'lm' ? 0 : 1; LG.add(m); chunks.push(m);
    // 요원함의 무대는 선창이다. 바다 쪽에서 찍는 카메라 앞을 가리는 말뚝과 배를 뺀 목록도 따로 둔다
    if (name === 'village' && t !== 'lm' && t !== 'dc' && b[5] > 60.45 && b[3] > 23.3) { const K = [], P = (i, a) => pos[i * 3 + a]; for (let i = st; i < st + n; i += 3) { const [p, q, r] = [ix[i], ix[i + 1], ix[i + 2]], z = Math.max(P(p, 2), P(q, 2), P(r, 2)); if (z < 60.45 || Math.min(P(p, 0), P(q, 0), P(r, 0)) < (z > 66.5 ? 20.5 : 23.3)) K.push(p, q, r); } const k = new T.BufferAttribute(new Uint32Array(K), 1); open.push(v => { g.setIndex(v ? k : index); g.setDrawRange(v ? 0 : st, v ? K.length : n); }); } }
  const z = []; for (const q2 of H.zones) { z.push(new T.Vector4(q2[0], q2[1], q2[2], q2[3])); z.push(new T.Vector4((q2[0] + q2[2]) / 2, 1.5, (q2[1] + q2[3]) / 2, q2[4])); } if (H.zc) H.zc.forEach((c, i) => z[i * 2 + 1].set(...c, z[i * 2 + 1].w)); else z[5].set(36, 1.9, 30, z[5].w);
  // 서 있는 칸에서 보일 수 있는 묶음만 켠다
  let last = -2; const see = (x, z) => { const c = Math.floor(x / 2), r = Math.floor(z / 2), k = c < 0 || r < 0 || c > 35 || r > 31 ? -1 : r * 36 + c; if (k === last) return; last = k; const nb = H.nc, has = k >= 0 && pvs.subarray(k * nb, k * nb + nb).some(v => v); for (let i = 0; i < chunks.length; i++) { let v = !has; if (has) for (let b = -1; b <= 1 && !v; b++) for (let a = -1; a <= 1; a++) { const C = c + a, R = r + b; if (C < 0 || R < 0 || C > 35 || R > 31 || (a && b)) continue; if (pvs[(R * 36 + C) * nb + (i >> 3)] >> (i & 7) & 1) { v = true; break; } } chunks[i].visible = v && chunks[i].geometry.drawRange.count > 0; } };
  return { G: LG, chunks, see, zones: H.zones, z, tex: tx, probes: pd, open: v => { for (const f of open) f(v); } }; }
}
// 움직이는 것들이 받을 빛: 여섯 방향 값을 한 점에서 섞어 뽑는다
const HY = [.5, 1.5, 2.7, 4.4];
export function sampleProbe(x, y, z, out) { const d = probes.d; if (!d) return; const fx = Math.min(34.999, Math.max(0, x / 2 - .5)), fz = Math.min(30.999, Math.max(0, z / 2 - .5)); let k = 0; while (k < 2 && y > HY[k + 1]) k++; const fy = Math.min(1, Math.max(0, (y - HY[k]) / (HY[k + 1] - HY[k]))), ix = fx | 0, iz = fz | 0, ax = fx - ix, az = fz - iz; out.fill(0); for (let c = 0; c < 8; c++) { const w = (c & 1 ? ax : 1 - ax) * (c & 2 ? az : 1 - az) * (c & 4 ? fy : 1 - fy); if (w < .002) continue; const o = (((iz + (c >> 1 & 1)) * 36 + ix + (c & 1)) * 4 + k + (c >> 2)) * 18; for (let i = 0; i < 18; i++) { const v = d[o + i] / 255; out[i] += v * v * EM * w; } } return out; }
