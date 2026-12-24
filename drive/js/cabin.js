// 실내 모델: 실제 차체 단면에 맞춘 지붕·필러 안쪽, 대시보드, 문, 콘솔, 시트 (모두 코드로 만든 형상)
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, lerp } from './util.js';
import { hook, mat, isLow } from './gfx.js';
import { curve, section, canP, canopyShell } from './carbody.js';
import { CM, trimOf } from './trim.js';
export { CM };
const V3 = THREE.Vector3, G = (x, s) => Math.exp(-((x / s) ** 2)), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ───────── 형상 도구 ─────────
// 각도가 큰 모서리는 날카롭게, 나머지는 매끈하게 법선 계산
export function crease(g, deg = 38) {
  const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position.array, n = p.length / 9, F = new Float32Array(n * 3), M = new Map(), co = Math.cos(deg * Math.PI / 180), N = new Float32Array(p.length);
  for (let i = 0; i < n; i++) { const k = i * 9, ax = p[k + 3] - p[k], ay = p[k + 4] - p[k + 1], az = p[k + 5] - p[k + 2], bx = p[k + 6] - p[k], by = p[k + 7] - p[k + 1], bz = p[k + 8] - p[k + 2]; F[i * 3] = ay * bz - az * by; F[i * 3 + 1] = az * bx - ax * bz; F[i * 3 + 2] = ax * by - ay * bx; }
  const key = i => `${Math.round(p[i] * 2e4)},${Math.round(p[i + 1] * 2e4)},${Math.round(p[i + 2] * 2e4)}`; for (let i = 0; i < n * 3; i++) { const k = key(i * 3); let a = M.get(k); if (!a) M.set(k, a = []); a.push((i / 3) | 0); }
  for (let i = 0; i < n * 3; i++) { const f = (i / 3) | 0, fx = F[f * 3], fy = F[f * 3 + 1], fz = F[f * 3 + 2], l = Math.hypot(fx, fy, fz) || 1; let x = 0, y = 0, z = 0; for (const j of M.get(key(i * 3))) { const a = F[j * 3], b = F[j * 3 + 1], c = F[j * 3 + 2], m = Math.hypot(a, b, c); if (m && (a * fx + b * fy + c * fz) / (m * l) > co) { x += a; y += b; z += c; } } const m = Math.hypot(x, y, z) || 1; N[i * 3] = x / m; N[i * 3 + 1] = y / m; N[i * 3 + 2] = z / m; }
  q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return q;
}
// 단면 줄을 이은 곡면. rows[i][j] = [x, y, z]
export function loft(rows, deg = 38, flip = false) {
  const m = rows[0].length, pos = [], idx = []; for (const r of rows) for (const p of r) pos.push(p[0], p[1], p[2]);
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return crease(g, deg);
}
// 모서리가 둥근 상자
export function rbox(w, h, d, r = 0.008, sg = 4) {
  const g = new THREE.BoxGeometry(1, 1, 1, sg, sg, sg), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]); const c = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) { let l = 0; for (let k = 0; k < 3; k++) { const v = Math.round((p.getComponent(i, k) + 0.5) * sg), e = Math.min(v, sg - v), s = v * 2 < sg ? -1 : v * 2 > sg ? 1 : 0, a = e === 0 ? H[k] : e === 1 && sg > 4 ? H[k] - r * 0.3 : e * 2 === sg ? 0 : H[k] - r; c[k] = s * a; q[k] = clamp(c[k], -(H[k] - r), H[k] - r); l += (c[k] - q[k]) ** 2; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) { const u = (c[k] - q[k]) / l; p.setComponent(i, k, q[k] + u * r); n.setComponent(i, k, u); } }
  return g;
}
// 굵기가 변하는 관 (손가락·팔·롤케이지). rad: 숫자 또는 배열, flat: 단면 [가로, 세로] 비율
export function limb(pts, rad, { seg = 10, n = 16, flat = [1, 1], up = [0, 1, 0], cap = true } = {}) {
  const C = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), false, 'centripetal'), rows = [], U = new V3(...up), T = new V3(), A = new V3(), B = new V3(), P = new V3(), R = Array.isArray(rad) ? rad : [rad];
  const ring = (t, k, off) => { C.getPoint(t, P); C.getTangent(t, T); A.crossVectors(U, T).normalize(); if (A.lengthSq() < 0.5) A.set(1, 0, 0); B.crossVectors(T, A).normalize(); const f = t * (R.length - 1), i = Math.min(R.length - 1, Math.floor(f)), r = lerp(R[i], R[Math.min(R.length - 1, i + 1)], f - i), row = []; for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, x = Math.cos(a) * r * k * flat[0], y = Math.sin(a) * r * k * flat[1]; row.push([P.x + A.x * x + B.x * y + T.x * off * r, P.y + A.y * x + B.y * y + T.y * off * r, P.z + A.z * x + B.z * y + T.z * off * r]); } rows.push(row); };
  if (cap) for (const k of [0, 0.5, 0.87]) ring(0, Math.max(k, 0.001), -Math.sqrt(1 - k * k)); for (let i = 0; i <= n; i++) ring(i / n, 1, 0); if (cap) for (const k of [0.87, 0.5, 0]) ring(1, Math.max(k, 0.001), Math.sqrt(1 - k * k));
  return loft(rows, 80, true);
}

// ───────── 재질 ─────────
let grainT = null;
// 가죽 알갱이(법선 RG), 천 짜임(B), 얼룩(A)
function grain() {
  if (grainT) return grainT; const N = 256, C = 30, h = new Float32Array(N * N), cx = [], cy = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < C * C; i++) { cx.push(0.15 + rnd() * 0.7); cy.push(0.15 + rnd() * 0.7); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * C, v = y / N * C, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((i + p + C) % C) + ((j + q + C) % C) * C, d = Math.hypot(i + p + cx[k] - u, j + q + cy[k] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } h[y * N + x] = Math.min(1, (b - a) * 2.6); }
  const D = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N]; const big = []; for (let i = 0; i < 64; i++) big.push(rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, dx = at(x + 1, y) - at(x - 1, y), dy = at(x, y + 1) - at(x, y - 1); D[o] = 128 - clamp(dx * 150, -127, 127); D[o + 1] = 128 - clamp(dy * 150, -127, 127); const wx = Math.sin(x / N * Math.PI * 2 * 32), wy = Math.sin(y / N * Math.PI * 2 * 32), ch = ((x >> 2) + (y >> 2)) & 1; D[o + 2] = 128 + 90 * (ch ? wx : wy) + 20 * (rnd() - 0.5); const u = x / N * 8, v = y / N * 8, i = u | 0, j = v | 0, f = u - i, e = v - j, F = f * f * (3 - 2 * f), E = e * e * (3 - 2 * e), B = (p, q) => big[(p & 7) + (q & 7) * 8]; D[o + 3] = 255 * lerp(lerp(B(i, j), B(i + 1, j), F), lerp(B(i, j + 1), B(i + 1, j + 1), F), E); }
  grainT = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); grainT.wrapS = grainT.wrapT = THREE.RepeatWrapping; grainT.generateMipmaps = true; grainT.minFilter = THREE.LinearMipmapLinearFilter; grainT.magFilter = THREE.LinearFilter; grainT.anisotropy = 4; grainT.needsUpdate = true; return grainT;
}

export const cabU = { uGrain: { value: null }, uGlow: { value: 0 }, uFill: { value: 0 }, uAmb: { value: new THREE.Color(0xffffff) } };
// 재질별 무늬. vSp = [무드등이 비치는 정도, 구석 어둠]
// 가로등 빛은 지붕에 가려 조금만 들어온다
const LAMP = '#undef LAMPK\n#define LAMPK 0.17\n';
const CAB = {
  vpars: 'attribute float paint; varying float vPt; varying vec3 vObj; varying vec3 vON; varying vec2 vSp; varying mat3 vNM;', vcolor: 'vPt=paint; vObj=position; vON=normal; vSp=uv; vNM=normalMatrix;',
  pars: LAMP + 'varying float vPt; varying vec3 vObj; varying vec3 vON; varying vec2 vSp; varying mat3 vNM; uniform sampler2D uGrain; uniform float uGlow; uniform float uFill; uniform vec3 uAmb; vec4 gr_; int m_; vec3 ax_; vec2 gu_, nq_;',
  color: `m_=int(-vPt+.5); ax_=abs(vON); gu_=ax_.y>ax_.x&&ax_.y>ax_.z?vObj.xz:ax_.x>ax_.z?vObj.zy:vObj.xy; nq_=vec2(0.);
    { float gs_=m_==7||m_==11||m_==9?9.:m_==10||m_==20?.9:m_==17?1.6:m_==8||m_>=15?7.:11.; gr_=texture2D(uGrain,(m_==10||m_==20?gu_*vec2(1.,9.):m_==17?gu_*vec2(1.,40.):gu_)*gs_); }
    if(m_==8) diffuseColor.rgb*=.86+.24*gr_.a; else if(m_==7||m_==11) diffuseColor.rgb*=.72+.5*gr_.b; else if(m_==9) diffuseColor.rgb*=.8+.4*gr_.a;
    else if(m_==10||m_==20){ float w_=fract(gr_.a*3.4+vObj.y*2.); diffuseColor.rgb*=mix(m_==20?.7:.55,1.15,smoothstep(0.,.5,w_)*smoothstep(1.,.55,w_)); }
    else if(m_==2){ vec2 q_=gu_*320.; float f_=clamp(1.6-length(fwidth(q_))*1.6,0.,1.); vec2 c_=floor(q_); float w_=mod(c_.x+c_.y*3.,4.)<1.5?1.:0.; diffuseColor.rgb=mix(diffuseColor.rgb*1.7,mix(vec3(.02),vec3(.072,.075,.08),w_),f_); }
    else if(m_==15){ vec2 q_=vec2(gu_.x+gu_.y,gu_.x-gu_.y)*19., f_=fract(q_)-.5, a_=.5-abs(f_); diffuseColor.rgb*=mix(.5,1.05,smoothstep(0.,.13,min(a_.x,a_.y)))*(.9+.16*gr_.a); vec2 s_=sign(f_)*smoothstep(.3,0.,a_); nq_=vec2(s_.x+s_.y,s_.x-s_.y)*.8; }
    else if(m_==16){ vec2 q_=gu_*200.; q_.x+=.5*mod(floor(q_.y),2.); float f_=clamp(1.5-length(fwidth(q_))*1.2,0.,1.), d_=length(fract(q_)-.5); diffuseColor.rgb*=mix(.92,mix(.3,1.03,smoothstep(.11,.2,d_)),f_)*(.9+.16*gr_.a); }
    else if(m_==17) diffuseColor.rgb*=.74+.5*gr_.a;
    else if(m_==18){ vec2 q_=gu_*300.; q_.x+=.5*mod(floor(q_.y),2.); float f_=clamp(1.5-length(fwidth(q_))*1.2,0.,1.), d_=length(fract(q_)-.5); diffuseColor.rgb*=mix(.5,mix(.06,1.1,smoothstep(.3,.42,d_)),f_); }
    else if(m_==19){ vec2 q_=gu_*31.; q_.x+=.5*mod(floor(q_.y),2.); vec2 c_=fract(q_)-.5; float an_=atan(c_.y,c_.x), b_=abs(cos(an_-1.1+gu_.x*2.4+gu_.y*5.)); diffuseColor.rgb*=.55+.6*b_*b_*b_+.12*sin(length(c_)*90.)*step(length(fwidth(q_)),.5); }`,
  rough: 'roughnessFactor=m_==1?.88:m_==2?.28:m_==3?.08:m_==4?.3:m_==5?.6:m_==6?.12:m_==8?.44:m_==10?.2:m_==20?.5:m_==13?.5:m_==14?.34:m_==15?.42:m_==16?.5:m_==17?.36:m_==18?.42:m_==19?.3:.94; metalnessFactor=(m_==3||m_==4||m_==17||m_==18||m_==19)?.9:0.;',
  normal: `if(m_==8||m_==5||m_==1||m_==15||m_==16){ vec3 t_=ax_.x>ax_.y&&ax_.x>ax_.z?vec3(0.,0.,1.):vec3(1.,0.,0.), b_=ax_.y>ax_.x&&ax_.y>ax_.z?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 q_=(gr_.xy-.502)*(m_==5||m_==1?.3:.5)-nq_*.5; normal=normalize(normal+vNM*(t_*q_.x+b_*q_.y)); }`,
  // 창으로 들어온 빛: 위와 앞을 보는 면이 밝고, 앞유리가 비쳐 모서리가 반짝인다
  emissive: `{ vec3 o_=normalize(vON); if(!gl_FrontFacing) o_=-o_; bool c_=m_==9||m_==7||m_==11; float f_=.44+.52*max(dot(o_,vec3(0.,.7,.714)),0.)+.2*abs(o_.x)+.26*max(-o_.z,0.);
    vec3 v_=normalize(vViewPosition); float s_=c_?pow(1.-abs(dot(normal,v_)),3.)*.05:pow(max(dot(normal,normalize(normalize(vNM*vec3(0.,.6,.8))+v_)),0.),26.)*.09;
    totalEmissiveRadiance+=m_==12?diffuseColor.rgb*uGlow:(diffuseColor.rgb*f_*(1.-metalnessFactor*.6)+s_)*uFill*vSp.y+uAmb*(vSp.x*uGlow)*(diffuseColor.rgb*.9+.02); }`,
};
export function cabinMat(o = {}) {
  const m = mat({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 1.2, ...o }); if (isLow()) return hook(m, 'cabl', { pars: LAMP + 'uniform float uFill;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uFill*.8;' }, cabU);
  cabU.uGrain.value = grain(); return hook(m, 'cab', CAB, cabU);
}
// 지붕·필러 안쪽: 차체 도장 지도의 유리 자리를 뚫는다
export function shellMat(lm, roof, pillar, up = pillar, line = pillar) {
  return hook(mat({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 1.2 }), 'cshell', {
    vpars: 'varying vec2 vGuv; varying vec3 vObj;', vcolor: 'vGuv=uv; vObj=position;', pars: LAMP + 'varying vec2 vGuv; varying vec3 vObj; uniform sampler2D uLM; uniform sampler2D uGrain; uniform vec3 uRoof; uniform vec3 uPil; uniform vec3 uUp; uniform vec3 uLn; uniform float uFill;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uFill*1.1;',
    color: 'if(texture2D(uLM,vec2(vGuv.x,min(vGuv.y,.2945))).a<.3) discard; { float v_=(vGuv.y-.1)/.2, k_=smoothstep(.6,.66,v_); vec4 g_=texture2D(uGrain,vec2(vObj.z,vGuv.y*5.5)*9.); diffuseColor.rgb=mix(uPil,uRoof,k_)*(.86+.24*g_.b); float a_=texture2D(uGrain,vObj.zy*7.).a; diffuseColor.rgb=mix(diffuseColor.rgb,uUp*(.86+.24*a_),1.-smoothstep(.106,.11,v_)); diffuseColor.rgb=mix(diffuseColor.rgb,uLn,smoothstep(.106,.11,v_)*smoothstep(.121,.117,v_)); }' },
  { uLM: { value: lm }, uFill: cabU.uFill, uGrain: { value: grain() }, uRoof: { value: new THREE.Color(roof) }, uPil: { value: new THREE.Color(pillar) }, uUp: { value: new THREE.Color(up) }, uLn: { value: new THREE.Color(line) } });
}

// ───────── 치수 ─────────
const STYLE = { sedan: 'std', moa: 'std', raon: 'gt', hanui: 'gt', taesan: 'gt', maru: 'gt', bulgom: 'gt', baram: 'race', sanbaram: 'race', biho: 'race', oberon: 'race', aurora: 'proto', hwasal: 'formula', eunha: 'classic', seraphin: 'super', acheron: 'super', grantino: 'super', voltega: 'ev', beongae: 'ev', mir: 'super', cheondung: 'super' };
export const styleOf = id => STYLE[id] || 'gt';
const RIM = { comfort: 0.186, mini: 0.177, sport: 0.179, gt: 0.181, super: 0.176, lux: 0.183, squircle: 0.176, classic: 0.195, muscle: 0.187, deep: 0.17, rally: 0.168, race: 0.165, proto: 0.15, formula: 0.14 };
export const CLU = { std: [0.325, 0.122], sport: [0.352, 0.132], dials: [0.352, 0.132], pod: [0.2, 0.15], ev: [0.36, 0.118], classic: [0.325, 0.122], lux: [0.352, 0.132], race: [0.25, 0.115] };
export function dims(car, S) {
  const D = car.D, I = D.int || {}, st = styleOf(car.id), T = trimOf(car.id), ex = I.x ?? 0.37, [ey, ez] = S.eye, C = D.can, sc = D.x && D.x.screen;
  const zE = (C ? C[C.length - 1][0] : sc ? sc[0] + 0.1 : ez + 1.0) - 0.02, W = z => (C ? curve(C, clamp(z, C[0][0], C[C.length - 1][0]))[1] : section(D, z, 1)[0] - 0.05), Yb = z => (C ? curve(C, clamp(z, C[0][0], C[C.length - 1][0]))[2] : section(D, z, 1)[1] - 0.01);
  const zD = ez + 0.68, yb = Yb(zD), race = st === 'race' || st === 'proto' || st === 'formula', yd = st === 'formula' ? ey - 0.2 : clamp(ey - 0.2, yb - 0.03, yb + (car.id === 'maru' ? 0.1 : 0.05));
  return { D, I, T, st, ex, ey, ez, zE, zD, yd, W, Yb, race, one: !!I.one, wheel: new V3(ex, st === 'proto' || st === 'formula' ? ey - 0.2 : yd - (race ? 0.088 : T.wh === 'squircle' ? 0.066 : 0.055), ez + 0.46), tilt: st === 'formula' ? 0.2 : st === 'race' || st === 'proto' ? 0.26 : 0.38, R: RIM[T.wh] };
}

// ───────── 부품 도구 ─────────
// 바느질: 점을 이은 길을 따라 짧은 실밥을 놓는다. N: 면 방향(하나 또는 점마다)
export function stitches(P, N, { gap = 0.0098, len = 0.0062, w = 0.0009, zig = 0 } = {}) {
  const pos = [], nor = [], idx = [], n = new V3(), d = new V3(), s = new V3(), p = new V3(), a = new V3(), c = new V3(); let at = gap * 0.5, k = 0; const each = Array.isArray(N[0]);
  for (let i = 0; i + 1 < P.length; i++) {
    d.set(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1], P[i + 1][2] - P[i][2]); const L = d.length(); if (L < 1e-6) continue; d.divideScalar(L); n.set(...(each ? N[i] : N)).normalize(); s.crossVectors(n, d).normalize();
    for (; at < L; at += gap) {
      p.set(...P[i]).addScaledVector(d, at); const q = zig * (k++ & 1 ? 1 : -1), o = pos.length / 3, co = Math.cos(q), si = Math.sin(q); a.copy(d).multiplyScalar(co).addScaledVector(s, si); c.copy(s).multiplyScalar(co).addScaledVector(d, -si);
      for (const [u, v, h] of [[-0.5, -1, 0], [-0.5, 1, 0], [0.5, -1, 0], [0.5, 1, 0], [-0.3, 0, 1], [0.3, 0, 1]]) { pos.push(p.x + a.x * u * len + c.x * v * w + n.x * h * w * 1.2, p.y + a.y * u * len + c.y * v * w + n.y * h * w * 1.2, p.z + a.z * u * len + c.z * v * w + n.z * h * w * 1.2); const e = h ? 0 : v * 0.7; nor.push(n.x + c.x * e, n.y + c.y * e, n.z + c.z * e); }
      idx.push(o, o + 2, o + 4, o + 2, o + 5, o + 4, o + 1, o + 4, o + 3, o + 3, o + 4, o + 5, o, o + 4, o + 1, o + 2, o + 3, o + 5);
    }
    at -= L;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const UP = new V3(0, 1, 0);
// pos에서 tgt를 바라보는 판의 좌표계 (+z가 보는 사람 쪽, +x가 보는 사람의 오른쪽)
export const facing = (pos, tgt) => new THREE.Matrix4().lookAt(new V3(...tgt), new V3(...pos), UP).setPosition(...pos);
// 부품 붙이기 도우미 묶음
export function kit(b) {
  const add = (g, o, p) => { b.add(g, o); g.userData.p = p; return g; }, box = (w, h, d, o, p = CM.plastic, r = 0.006) => add(rbox(w, h, d, r), o, p), cyl = (r0, r1, h, o, p = CM.plastic, n = 18) => add(new THREE.CylinderGeometry(r0, r1, h, n), o, p);
  const tube = (pts, r, col, p = CM.plastic, o = {}) => add(limb(pts, r, { seg: 8, n: 14, ...o }), { color: col }, p), line = (pts, r, col, p = CM.metal, n = pts.length * 2) => add(limb(pts, r, { seg: 5, n, cap: false }), { color: col }, p);
  const inF = (m, g, o = {}, p = CM.plastic) => { g.applyMatrix4(new THREE.Matrix4().compose(new V3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ')), new V3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1))); g.applyMatrix4(m); return add(g, { color: o.color }, p); };
  return { add, box, cyl, tube, line, inF };
}

// ───────── 실내 만들기 ─────────
// 반환: { geo(고정 부품), M(치수), cl·gy·gz(계기판), nav(가운데 화면 자리), pass(조수석 화면 자리) } — 좌표는 차체 기준
export function cabin(car, S) {
  const M = dims(car, S), { D, I, T, st, ex, ey, ez, zE, zD, yd, W, Yb, race, one } = M, low = isLow(), b = new GeoBuilder(), K = kit(b), { add, box, cyl, tube, line, inF } = K, amb = [];
  const BK = 0x101114, INK = 0x07080a, me = T.me, up = new THREE.Color(T.up), lo = new THREE.Color(T.lo), loD = lo.clone().multiplyScalar(0.6), upD = up.clone().multiplyScalar(0.55), [trC, trM] = T.tr, soft = CM.leather, lay = T.lay;
  const glow = (P, r = 0.0021, n) => { for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < 4; k++) amb.push([lerp(P[i][0], P[i + 1][0], k / 4), lerp(P[i][1], P[i + 1][1], k / 4), lerp(P[i][2], P[i + 1][2], k / 4)]); line(P, r, T.am, CM.glow, n); };
  const sew = (P, N, o) => { if (!low) add(stitches(P, N, o), { color: T.pi }, CM.cloth); };
  if (st === 'formula') { formula(M, K, sew); shade(b.parts, M, amb); return { geo: b.build(true), M }; }
  const out = { M, nav: null, pass: null };

  // 둥근 송풍구, 육각 송풍구, 네모 송풍구. m: 자리(facing)
  const rvent = (m, r, col = me) => {
    inF(m, new THREE.CylinderGeometry(r, r * 0.92, 0.03, 32, 1, true), { rx: Math.PI / 2, z: -0.012, color: BK }); inF(m, new THREE.CircleGeometry(r * 0.94, 24), { z: -0.022, color: 0x030304 }); inF(m, new THREE.TorusGeometry(r, r * 0.11, 10, 44), { z: 0.004, color: col }, CM.metal); inF(m, new THREE.TorusGeometry(r * 0.83, r * 0.03, 6, 36), { z: 0.003, color: T.pi }, CM.gloss);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; inF(m, new THREE.BoxGeometry(r * 0.62, 0.002, 0.014), { x: Math.cos(a) * r * 0.5, y: Math.sin(a) * r * 0.5, z: -0.004, rx: 0.7, rz: a, order: 'ZYX', color: 0x2a2d31 }, CM.gloss); }
    inF(m, new THREE.CylinderGeometry(r * 0.2, r * 0.24, 0.014, 20), { rx: Math.PI / 2, z: 0.001, color: col }, CM.metal);
  };
  const hvent = (m, r) => { inF(m, new THREE.CylinderGeometry(r, r * 0.86, 0.034, 6, 1, true), { rx: Math.PI / 2, z: -0.014, sx: 1.45, color: BK, order: 'XYZ' }); inF(m, new THREE.CircleGeometry(r * 0.9, 6), { z: -0.026, sx: 1.45, rz: 0, color: 0x030304 }); inF(m, new THREE.TorusGeometry(r, r * 0.075, 4, 6), { z: 0.002, sx: 1.45, color: me }, CM.metal); for (let k = -2; k <= 2; k++) inF(m, new THREE.BoxGeometry(r * (2.5 - Math.abs(k) * 0.42), 0.002, 0.016), { y: k * r * 0.31, z: -0.006, rx: -0.3, color: 0x2a2d31 }, CM.gloss); inF(m, rbox(0.006, r * 0.9, 0.01, 0.002), { x: r * 0.3, z: 0.001, color: T.pi }, CM.gloss); };
  const svent = (m, w, h) => { inF(m, new THREE.BoxGeometry(w, h, 0.004), { z: -0.018, color: 0x030304 }); for (const [x, y, a, c] of [[0, h / 2, w + 0.012, 0.007], [0, -h / 2, w + 0.012, 0.007], [w / 2, 0, 0.007, h], [-w / 2, 0, 0.007, h]]) inF(m, rbox(a, c, 0.018, 0.0025), { x, y, z: -0.003, color: me }, CM.metal); const n = Math.round(h / 0.0095); for (let k = 0; k < n; k++) inF(m, new THREE.BoxGeometry(w * 0.97, 0.002, 0.015), { y: (k - (n - 1) / 2) * h / n, z: -0.008, rx: -0.3, color: 0x2a2d31 }, CM.gloss); inF(m, rbox(0.007, h * 0.55, 0.012, 0.002), { x: w * 0.14, z: 0, color: T.pi }, CM.gloss); };
  // 다이얼 손잡이
  const knob = (m, r, o = {}, c = me) => { inF(m, new THREE.CylinderGeometry(r, r * 1.06, 0.017, 32), { rx: Math.PI / 2, ...o, z: (o.z || 0) + 0.008, color: c }, CM.metal); inF(m, new THREE.CylinderGeometry(r * 0.74, r * 0.74, 0.002, 28), { rx: Math.PI / 2, ...o, z: (o.z || 0) + 0.0172, color: 0x0b0c0e }, CM.gloss); inF(m, new THREE.BoxGeometry(0.0016, r * 0.5, 0.0012), { ...o, y: (o.y || 0) + r * 0.42, z: (o.z || 0) + 0.0184, color: 0xffffff }, CM.glow); };
  const key = (m, w, h, o, c = 0x1b1d21) => { inF(m, rbox(w, h, 0.007, 0.002), { ...o, z: (o.z || 0) + 0.002, color: c }, CM.gloss); inF(m, new THREE.BoxGeometry(w * 0.36, 0.0014, 0.001), { ...o, z: (o.z || 0) + 0.006, color: o.g || 0xdfe6ec }, CM.glow); };

  // ── 대시보드 ──
  const nx = low ? 26 : 48, RV = T.vt === 'round' || T.vt === 'square', hv = { slim: 0.027, hex: 0.05, line: 0.012 }[T.vt] ?? 0.007;
  const HT = { wide: () => 0.046, sport: x => (x > 0.12 ? 0.03 : lerp(0.05, 0.02, smooth((0.12 - x) / 0.62))), twin: () => 0.088, spine: x => 0.03 + (RV ? 0.05 : 0) * smooth((Math.abs(x) - 0.42) / 0.12), ev: () => 0.02, truck: () => 0.09, mini: () => 0.086, classic: () => 0.105, race: () => 0.15 }[lay];
  const HUMP = { twin: x => 0.02 * (G(x - ex, 0.2) + G(x + ex, 0.2)) - 0.006, sport: x => 0.01 * G(x - ex, 0.22), spine: x => 0.01 * G(x - ex, 0.2) - 0.014 * (1 - G(x - ex, 0.35)), ev: () => -0.026, mini: x => 0.012 * G(x, 0.6) - 0.006, wide: () => -0.006, classic: x => 0.012 * G(x - ex, 0.2) }[lay] || (() => 0);
  const cut = x => (race ? 0 : lay === 'ev' ? 0.01 : 0.026) * G(x - ex, 0.3), wing = x => (lay === 'spine' ? 0.045 * (1 - G(x - ex, 0.34)) * (1 - G(x, 0.17)) : lay === 'sport' ? 0.02 * smooth((-x - 0.1) / 0.3) : 0);
  const edge = u => { const x = u * W(zD), e = Math.abs(u) ** 5, z = zD - cut(x) + wing(x) + 0.05 * u * u + (one ? 0.02 : 0), y = lerp(yd + HUMP(x), Math.min(yd + HUMP(x), Yb(z) - 0.012), e); return { u, x, e, z, y, ht: HT(x) }; }, at = (u, y, z) => [u * (W(z) - 0.02), y, z], E = Array.from({ length: nx + 1 }, (_, i) => edge(i / nx * 2 - 1)), ex2 = x => edge(clamp(x / W(zD), -1, 1));
  {
    const top = [], und = [], rec = [], tr = [], low2 = [];
    for (const { u, x, z, y, ht } of E) {
      const zf = lerp(zE, Math.max(z + 0.08, zE - 0.12), Math.abs(u) ** 8), yE = Yb(zE) + 0.012, ym = lerp(yE, y, 0.5) + 0.004, A = (dz, dy) => at(u, y + dy, z + dz); void x;
      top.push([at(u, yE - 0.02, zf), at(u, yE, zf - 0.01), at(u, lerp(yE, ym, 0.7), lerp(zf, z, 0.35)), at(u, ym + (y - ym) * 0.6, lerp(zf, z, 0.7)), A(0.05, 0.002), A(0.02, -0.002), A(0.006, -0.01), A(0, -0.022), A(0.002, -0.032), A(0.01, -0.04)]);
      und.push([A(0.01, -0.04), A(0.036, -0.044)]); rec.push([A(0.036, -0.044), A(0.038, -0.044 - hv)]);
      const y1 = -0.044 - hv, y2 = y1 - ht; tr.push([A(0.036, y1), A(0.007, y1 - 0.002), A(0.0015, y1 - 0.007), A(0.002, y2 + 0.007), A(0.007, y2 + 0.002), A(0.026, y2)]);
      low2.push([A(0.026, y2), A(0, y2 - 0.004), A(-0.012, y2 - 0.016), A(-0.012, y2 - 0.045), A(0.006, y2 - 0.1), A(0.05, y2 - 0.2), A(0.13, y2 - 0.31)]);
    }
    add(loft(top, 50), { color: up }, T.um); add(loft(und, 50), { color: upD }, CM.plastic); add(loft(rec, 50), { color: 0x0a0b0d }, CM.gloss); add(loft(tr, 40), { color: trC }, trM); add(loft(low2, 60), { color: race ? 0x1b1d20 : lo }, race ? CM.carbon : soft);
    // 앞유리 아래 성에 제거 틈과 윗면 스피커
    if (!race) { const z = lerp(zE, zD, 0.2), y = lerp(Yb(zE) + 0.012, yd, 0.16); box(W(z) * 1.3, 0.006, 0.02, { y: y + 0.004, z, rx: 0.12, color: INK }, CM.plastic, 0.002); }
    const S1 = E.map(e => at(e.u, e.y + 0.0003, e.z + 0.03)), S2 = E.map(e => at(e.u, e.y + 0.0012, e.z + 0.043)); if (!race) { sew(S1, [0, 1, -0.15]); sew(S2, [0, 1, -0.1]); const L1 = E.map(e => at(e.u, e.y - 0.049 - hv - e.ht - 0.006, e.z - 0.0095)); sew(L1, [0, 0.75, -0.65]); }
    // 장식 띠 위아래 금속선, 아래에 무드등
    const ed = (dy, dz) => E.filter(e => Math.abs(e.u) < 0.985).map(e => at(e.u, e.y - 0.044 - hv + dy(e), e.z + dz)); if (!race) { line(ed(() => -0.003, 0.004), 0.0014, me, CM.metal, nx); if (lay !== 'classic') line(ed(e => -e.ht + 0.003, 0.004), 0.0014, me, CM.metal, nx); glow(ed(e => -e.ht - 0.0005, 0.003), 0.0019, nx); }
    // 가는 가로 송풍구: 날개 두 줄과 세로 칸막이
    if (T.vt === 'slim') { for (const k of [0.3, 0.7]) line(E.map(e => at(e.u, e.y - 0.044 - hv * k, e.z + 0.016)), 0.0011, 0x6a7077, CM.metal, nx); for (let k = -15; k <= 15; k++) { const e = ex2(k * 0.05 * W(zD) / 0.78); box(0.002, hv * 0.96, 0.02, { x: at(e.u, 0, e.z)[0], y: e.y - 0.044 - hv / 2, z: e.z + 0.024, color: 0x25282c }, CM.gloss, 0.0005); } for (const x of [ex + 0.29, 0.16, -0.16, -0.6]) { const e = ex2(x); box(0.012, hv * 0.8, 0.012, { x: at(e.u, 0, e.z)[0], y: e.y - 0.044 - hv / 2, z: e.z + 0.012, color: me }, CM.metal, 0.002); } }
  }
  const face = (x, dy, dz = 0) => { const e = ex2(x), p = at(e.u, e.y - 0.044 - hv + dy, e.z + dz), s = (ex2(x + 0.03).z - ex2(x - 0.03).z) / 0.06; return new THREE.Matrix4().makeRotationY(Math.PI - Math.atan(s)).setPosition(...p); }, wv = W(zD) - 0.115;
  if (T.vt === 'round' && !race) for (const x of lay === 'spine' ? [wv, -wv] : lay === 'twin' ? [wv, 0.066, -0.066, -wv] : [wv, -wv, 0.075, -0.075]) rvent(face(x, -HT(x) / 2, -0.002), lay === 'spine' ? 0.034 : 0.036);
  if (T.vt === 'hex') for (const x of [wv, 0.1, -0.1, -wv]) hvent(face(x, hv / 2 - 0.002, 0.004), 0.0235);
  if (T.vt === 'square') for (const x of [wv, 0.09, -0.09, -wv]) svent(face(x, -HT(x) / 2, -0.002), 0.125, 0.056);
  if (T.vt === 'round' && st === 'race') for (const x of [wv, -wv]) rvent(face(x, -0.04, -0.002), 0.026, 0x34373c);
  // 조수석 장식: 이름판, 손잡이, 볼트
  if (lay === 'truck') { const m = face(-ex, -HT(-ex) / 2, -0.006); inF(m, limb([[-0.17, 0, 0], [-0.15, 0, 0.03], [0.15, 0, 0.03], [0.17, 0, 0]], 0.0105, { seg: 10, n: 20 }), { color: BK }, CM.leather); for (const s of [1, -1]) inF(m, rbox(0.03, 0.04, 0.012, 0.004), { x: s * 0.168, color: me }, CM.metal); for (const x of [0.235, -0.235]) for (const y of [0.03, -0.03]) inF(m, new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 6), { rx: Math.PI / 2, x, y, z: 0.003, color: me }, CM.metal); }
  if (!race && lay !== 'ev' && lay !== 'classic' && !low) { const m = face(-ex - 0.02, lay === 'twin' || lay === 'mini' ? -HT(-ex) * 0.72 : -HT(-ex) / 2, -0.0015), w = 0.052; for (let k = 0; k < 7; k++) inF(m, new THREE.BoxGeometry(w / 11, 0.0065, 0.001), { x: -w / 2 + (k + 0.5) * w / 7, z: 0.0006, color: me }, CM.chrome); }

  // ── 계기판 ──
  const cl = race && (T.wh === 'deep' || T.wh === 'rally') ? [0.215, 0.099] : CLU[T.cl], low3 = T.wh === 'deep' || T.wh === 'rally', gy = yd + (low3 ? -0.034 : race ? 0.076 : lay === 'ev' ? 0.012 : 0.008), gz = ez + (race ? 0.655 : 0.628), eye = [ex, ey, ez], F = lay === 'ev' ? facing([ex, gy, gz], [ex, lerp(gy, ey, 0.75), ez]) : facing([ex, gy, gz], eye), hood = !['pano', 'pillar'].includes(T.sc) && !race;
  Object.assign(out, { cl, gy, gz, F });
  if (hood) {
    const rows = [], inn = [], tw = T.cl === 'dials', pw = tw ? 7 : T.cl === 'pod' ? 2.2 : T.cl === 'classic' ? 2.6 : 5, n = low ? 16 : 28, lip = []; for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, e = 1 - Math.abs(t) ** pw, x = ex + t * (cl[0] / 2 + 0.028), y1 = yd - 0.034 + (0.034 + cl[1] * 0.5 + 0.034 + (tw ? 0.014 * (G(Math.abs(t) - 0.56, 0.3) - 0.6) : 0)) * e, zz = gz - 0.062 + 0.02 * t * t; rows.push([[x, y1 - 0.012, zz + 0.004], [x, y1 - 0.004, zz - 0.004], [x, y1 + 0.004, zz], [x, y1 + 0.0085, zz + 0.014], [x, y1 + 0.006, gz + 0.05], [x, yd - 0.02 + e * 0.03, gz + 0.17]]); inn.push([[x, y1 - 0.012, zz + 0.004], [x, y1 - 0.016, zz + 0.03], [x, y1 - 0.02, gz + 0.03]]); if (Math.abs(t) < 0.93) lip.push([x, y1 + 0.0093, zz + 0.02]); }
    add(loft(rows, 60), { color: up }, T.um); add(loft(inn, 60, true), { color: 0x0b0c0e }, CM.cloth); sew(lip, [0, 1, -0.2]); inF(F, rbox(cl[0] + 0.05, cl[1] + 0.045, 0.02, 0.01), { z: -0.022, color: INK });
  } else if (T.sc === 'pano' || race && st !== 'proto') { inF(F, rbox(cl[0] + 0.014, cl[1] + 0.014, 0.014, 0.006), { z: -0.0085, color: race ? 0x1a1c1f : INK }, race ? CM.carbon : CM.gloss); inF(F, rbox(cl[0] + 0.019, cl[1] + 0.019, 0.01, 0.006), { z: -0.0125, color: me }, CM.metal); if (race && !low3) for (const s of [1, -1]) tube([[ex + s * cl[0] * 0.36, gy - 0.04, gz + 0.02], [ex + s * cl[0] * 0.36, yd - 0.03, gz + 0.06]], 0.008, 0x202226, CM.metal, { n: 2 }); }
  { // 계기 둘레의 금속 고리. 캔버스(가로 512) 속 자리와 맞춘다
    const k = cl[0] / 512, ring = (x, y, r, w = 0.0032, c = me) => { inF(F, new THREE.TorusGeometry(r * k, w, 10, 48), { x: (x - 256) * k, y: (cl[1] / k / 2 - y) * k, z: 0.0025, color: c }, CM.metal); inF(F, new THREE.CylinderGeometry(r * k, r * k * 0.97, 0.014, 40, 1, true), { rx: Math.PI / 2, x: (x - 256) * k, y: (cl[1] / k / 2 - y) * k, z: 0.004, color: 0x0c0d0f }, CM.gloss); };
    if (T.cl === 'dials') { ring(98, 98, 90); ring(414, 98, 90); } else if (T.cl === 'lux') { ring(256, 97, 93, 0.0038); ring(78, 104, 62); ring(434, 104, 62); } else if (T.cl === 'pod') ring(256, 192, 180, 0.0045, T.pi); else if (T.cl === 'classic') { ring(110, 96, 86); ring(402, 96, 86); ring(256, 65, 44, 0.0024); }
  }

  // ── 가운데 화면과 조작부 ──
  const lookN = [ex * 0.72, ey, ez], frame = (m, w, h, r = 0.007) => { inF(m, rbox(w + 0.013, h + 0.013, 0.012, r), { z: -0.0075, color: INK }, CM.gloss); inF(m, rbox(w + 0.018, h + 0.018, 0.009, r), { z: -0.0115, color: me }, CM.metal); };
  if (T.sc === 'pano') { const w = 0.29, h = cl[1], m = facing([ex - cl[0] / 2 - 0.016 - w / 2, gy, gz + 0.014], [ex * 0.55, ey, ez]); out.nav = { m, w, h, kind: 'map' }; frame(m, w, h); }
  if (T.sc === 'tablet') { const w = 0.235, h = 0.141, m = facing([0, yd + (st === 'super' ? 0.012 : 0.026), ex2(0).z - 0.004], lookN); out.nav = { m, w, h, kind: 'map' }; frame(m, w, h); inF(m, rbox(0.1, 0.03, 0.02, 0.006), { y: -h / 2 - 0.006, z: -0.018, color: BK }, CM.metal); }
  if (T.sc === 'portrait') { const w = 0.15, h = 0.205, m = facing([0, yd - 0.074, ex2(0).z - 0.064], [ex * 0.6, ey, ez]); out.nav = { m, w, h, kind: 'tall' }; frame(m, w, h, 0.01); }
  if (T.sc === 'crystal') { const w = 0.076, h = 0.228, m = facing([0, yd - 0.086, ex2(0).z - 0.068], [ex * 0.5, ey, ez]); out.nav = { m, w, h, kind: 'crystal' }; inF(m, rbox(w + 0.02, h + 0.02, 0.014, 0.008), { z: -0.009, color: INK }, CM.gloss); for (const y of [1, 0, -1]) inF(m, new THREE.TorusGeometry(0.0335, 0.0036, 10, 40), { y: y * h / 3, z: 0.002, color: me }, CM.metal); }
  if (T.sc === 'pods') { const w = 0.27, h = 0.09, m = facing([0, yd + 0.036, zD + 0.012], lookN); out.nav = { m, w, h, kind: 'pods' }; inF(m, rbox(w + 0.014, h + 0.01, 0.03, 0.012), { z: -0.017, color: 0x1a1c1f }, CM.carbon); for (const x of [1, 0, -1]) inF(m, new THREE.TorusGeometry(0.0405, 0.003, 8, 36), { x: x * w / 3, z: 0.002, color: me }, CM.metal); }
  if (T.sc === 'pillar') { // 양 문까지 이어진 한 장짜리 화면
    const wd = W(gz) - 0.09, mk = x => F.clone().setPosition(x, gy, gz), h = cl[1]; inF(F.clone().setPosition(0, gy, gz), rbox(wd * 2, h + 0.018, 0.016, 0.008), { z: -0.0095, color: INK }, CM.gloss); inF(F.clone().setPosition(0, gy, gz), rbox(wd * 2 + 0.006, h + 0.024, 0.01, 0.008), { z: -0.0145, color: me }, CM.metal); out.nav = { m: mk(0.015), w: 0.3, h, kind: 'map' }; out.pass = { m: mk(-Math.min(0.42, wd - 0.2)), w: Math.min(0.36, (wd - 0.2) * 1.0), h }; }
  if (!race && lay !== 'ev') { // 공조 조작부
    const dy = { wide: -HT(0) - 0.05, sport: -HT(0) - 0.045, twin: -HT(0) - 0.05, spine: 0, truck: -HT(0) - 0.05, mini: -HT(0) - 0.045, classic: 0 }[lay];
    if (lay === 'classic') { const m = face(0, -HT(0) / 2, -0.001); for (const x of [-0.11, 0, 0.11]) { inF(m, new THREE.CircleGeometry(0.026, 28), { x, y: 0.012, z: 0.002, color: 0x101214 }, CM.plastic); inF(m, new THREE.TorusGeometry(0.0275, 0.003, 8, 36), { x, y: 0.012, z: 0.003, color: me }, CM.chrome); for (let k = 0; k < 7; k++) { const a = Math.PI * (0.8 + k * 0.233); inF(m, new THREE.BoxGeometry(0.0055, 0.0011, 0.0006), { x: x - Math.cos(a) * 0.0205, y: 0.012 - Math.sin(a) * -0.0205, z: 0.003, rz: -a, color: 0xf1e7c9 }, CM.plastic); } inF(m, new THREE.BoxGeometry(0.0014, 0.018, 0.0008), { x: x + 0.004, y: 0.018, z: 0.0042, rz: -0.5, color: 0xff5a34 }, CM.gloss); } for (let k = 0; k < 6; k++) { const x = -0.125 + k * 0.05; inF(m, new THREE.CylinderGeometry(0.0055, 0.0065, 0.004, 14), { rx: Math.PI / 2, x, y: -0.034, z: 0.002, color: me }, CM.chrome); inF(m, limb([[x, -0.034, 0.002], [x, -0.03, 0.02]], [0.0022, 0.0038], { seg: 8, n: 3 }), { color: me }, CM.chrome); } }
    else if (lay !== 'spine') {
      const m = face(0, dy, -0.017), w = lay === 'mini' ? 0.2 : 0.26; inF(m, rbox(w, 0.05, 0.016, lay === 'mini' ? 0.024 : 0.009), { z: -0.004, color: 0x15171a }, CM.gloss); inF(m, rbox(w + 0.004, 0.054, 0.012, lay === 'mini' ? 0.025 : 0.01), { z: -0.005, color: me }, CM.metal);
      for (const s of [1, -1]) knob(m, 0.0175, { x: s * (w / 2 - 0.03), z: 0.003 }); if (lay === 'twin' || lay === 'mini') knob(m, 0.0175, { z: 0.003 }); const n = lay === 'twin' ? 2 : lay === 'mini' ? 1 : 5; for (let k = 0; k < n; k++) for (const s of lay === 'twin' || lay === 'mini' ? [1, -1] : [1]) key(m, 0.02, 0.02, lay === 'twin' || lay === 'mini' ? { x: s * (lay === 'mini' ? 0.035 : 0.034 + k * 0.024), z: 0.004 } : { x: (k - 2) * 0.026, z: 0.004, g: k === 2 ? 0xff3322 : 0 });
      if (lay === 'twin') for (let k = -3; k <= 3; k++) { const y = -0.046; inF(m, rbox(0.012, 0.024, 0.006, 0.002), { x: k * 0.025, y, z: 0, color: 0x15171a }, CM.gloss); inF(m, limb([[k * 0.025, y, 0], [k * 0.025, y + (k % 2 ? 0.005 : -0.005), 0.016]], [0.0024, 0.0042], { seg: 8, n: 3 }), { color: me }, CM.metal); }
    }
  }

  const yF = Math.min(yd - 0.62, Math.min(...D.body.map(r => r[7])) + 0.12);
  // ── 문 안쪽 ──
  const zR = D.can ? Math.max(D.can[0][0] + 0.3, ez - (I.back ? 1.35 : 0.85)) : ez - 0.55;
  for (const sx of [1, -1]) {
    const R = [], Rt = [], Rin = [], sw1 = [], amL = [], cr = [], n = low ? 14 : 24, z1 = zD + 0.1; for (let i = 0; i <= n; i++) {
      const z = lerp(zR, z1, i / n), w = W(z), y = Yb(z), a = Math.exp(-(((z - ez - 0.12) / 0.34) ** 4)), q = (dx, dy) => [sx * (w - dx), y + dy, z];
      if (race) { Rt.push([q(0.012, 0.012), q(0.02, -0.004), q(0.05, -0.01), q(0.06, -0.03)]); R.push([q(0.06, -0.03), q(0.05, -0.06), q(0.05, -0.5), q(0.05, Math.min(-0.62, yF - y - 0.03))]); }
      else { Rt.push([q(0.012, 0.012), q(0.026, 0.004), q(0.062, 0), q(0.078, -0.01), q(0.082, -0.03), q(0.07, -0.055)]); Rin.push([q(0.07, -0.055), q(0.054, -0.075), q(0.05, -0.12), q(0.056, -0.165)]); R.push([q(0.056, -0.165), q(0.06 + a * 0.075, -0.18), q(0.07 + a * 0.082, -0.19), q(0.07 + a * 0.08, -0.215), q(0.05 + a * 0.02, -0.255), q(0.05, -0.34), q(0.05, Math.min(-0.6, yF - y - 0.03))]); sw1.push(q(0.0705, -0.0035)); amL.push(q(0.062, -0.0615)); cr.push(q(0.02, 0.0095)); } }
    add(loft(Rt, 55, sx > 0), { color: race ? 0x17181b : up }, race ? CM.carbon : T.um); add(loft(R, 45, sx > 0), { color: race ? 0x1d1f22 : lo }, race ? CM.carbon : soft); if (!race) { add(loft(Rin, 45, sx > 0), { color: T.in }, T.im); sew(sw1, [-sx * 0.35, 1, 0]); line(cr, 0.0024, me, CM.metal, n); glow(amL, 0.0018, n); }
    const zc = ez + 0.25, xi = z => sx * (W(z) - 0.07);
    if (race) {
      const c = T.cage, bar = P => tube(P, 0.021, c, CM.pipe); bar([[xi(zc + 0.2), Yb(zc) - 0.18, zc + 0.26], [sx * (W(zc) - 0.11), Yb(zc) - 0.2, zc], [xi(zc - 0.6), Yb(zc) - 0.16, zc - 0.62]]); bar([[xi(zc + 0.2), Yb(zc) - 0.4, zc + 0.26], [xi(zc - 0.6), Yb(zc) - 0.12, zc - 0.62]]); box(0.012, 0.03, 0.2, { x: xi(zc) * 0.985, y: Yb(zc) - 0.1, z: zc - 0.05, color: T.belt }, CM.cloth, 0.004);
      if (!low && !one) { const N = []; for (let k = 0; k <= 5; k++) N.push([[xi(zc) * 0.97, Yb(zc) - 0.03 - k * 0.05, zc + 0.12], [xi(zc) * 0.97, Yb(zc) - 0.03 - k * 0.05, zc - 0.42]]); for (let k = 0; k <= 9; k++) N.push([[xi(zc) * 0.97, Yb(zc) - 0.03, zc + 0.12 - k * 0.06], [xi(zc) * 0.97, Yb(zc) - 0.28, zc + 0.12 - k * 0.06]]); for (const P of N) line(P, 0.0032, 0x15161a, CM.cloth, 1); }
    } else {
      tube([[xi(zc), Yb(zc) - 0.088, zc + 0.13], [sx * (W(zc) - 0.1), Yb(zc) - 0.092, zc + 0.11], [sx * (W(zc) - 0.1), Yb(zc) - 0.107, zc - 0.03], [xi(zc), Yb(zc) - 0.113, zc - 0.05]], 0.0075, me, CM.metal);
      const spk = (x, y, z, r) => { const m = new THREE.Matrix4().makeRotationY(-sx * Math.PI / 2).setPosition(x, y, z); inF(m, new THREE.CylinderGeometry(r, r * 1.02, 0.01, 36), { rx: Math.PI / 2, color: me }, CM.mesh); inF(m, new THREE.TorusGeometry(r * 1.03, r * 0.07, 8, 40), { z: 0.004, color: me }, CM.metal); inF(m, new THREE.CylinderGeometry(r * 0.22, r * 0.25, 0.014, 20), { rx: Math.PI / 2, color: me }, CM.metal); };
      spk(xi(zc) * 1.012, Yb(zc) - 0.4, zc + 0.17, 0.074); spk(sx * (W(zD + 0.02) - 0.058), Yb(zD) + 0.016, zD + 0.045, 0.019);
      const sm = z => new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(sx * (W(z) - 0.115), Yb(z) - 0.186, z); inF(sm(ez + 0.3), rbox(0.062, 0.11, 0.008, 0.004), { color: 0x101215 }, CM.gloss); for (let k = 0; k < (sx > 0 ? 4 : 1); k++) inF(sm(ez + 0.3), rbox(0.02, 0.026, 0.01, 0.003), { x: ((k % 2) - 0.5) * 0.028 * (sx > 0 ? 1 : 0), y: 0.022 - (k >> 1) * 0.036, z: 0.005, color: 0x2a2d32 }, CM.gloss);
      const st2 = []; for (let i = 0; i <= 12; i++) { const z = lerp(ez - 0.3, ez + 0.5, i / 12), a = Math.exp(-(((z - ez - 0.12) / 0.34) ** 4)); st2.push([sx * (W(z) - 0.067 - a * 0.08), Yb(z) - 0.1868, z]); } sew(st2, [-sx * 0.5, 0.9, 0]);
    }
  }

  // ── 바닥·뒤 격벽 ──
  box(Math.max(...[0, 1, 2, 3, 4, 5].map(i => W(lerp(zR, zE, i / 5)))) * 2, 0.02, zE - zR + 0.1, { y: yF, z: (zE + zR) / 2, color: race ? 0x1b1d20 : loD }, race ? CM.carbon : CM.cloth); box(W(zD) * 2 - 0.02, 0.6, 0.03, { y: yF + 0.2, z: zD + 0.36, rx: 0.5, color: 0x1a1b1e }, CM.cloth); box(W(zD) * 2 - 0.02, 0.03, 0.4, { y: yF - 0.012, z: zD + 0.2, color: 0x1a1b1e }, CM.cloth);
  for (const s of [1, -1]) { const zs = [zD - 0.04, zD + 0.12, zD + 0.26, zD + 0.42], q = zs.map(z => { const w = Math.min(W(z), W(zD)) - 0.03; return [[s * w, Yb(zD) - 0.02, z], [s * (w - 0.02), yd - 0.3, z], [s * (w - 0.05), yF - 0.02, z]]; }); add(loft(q, 60), { color: race ? 0x1b1d20 : loD }, race ? CM.carbon : CM.cloth); } // 발밑 옆벽
  if (!race) for (const x of [ex, -ex]) { box(0.4, 0.012, 0.56, { x, y: yF + 0.016, z: ez + 0.46, color: upD }, CM.cloth, 0.004); }
  if (D.can) { const z = zR + 0.04, w = W(z) - 0.03, h = Yb(z) + (one ? 0.02 : 0.04), z0 = D.can[0][0] + 0.06; box(w * 2, h - yF, 0.04, { y: (h + yF) / 2, z, color: race ? 0x1b1d20 : loD }, race ? CM.carbon : CM.cloth, 0.01); if (z - z0 > 0.1) { const S1 = []; for (let i = 0; i <= 6; i++) { const q = lerp(z0, z, i / 6), a = W(q) - 0.02; S1.push([[-a, Yb(q) + 0.012, q], [-a * 0.5, Yb(q) + 0.03, q], [a * 0.5, Yb(q) + 0.03, q], [a, Yb(q) + 0.012, q]]); } add(loft(S1, 60), { color: race ? 0x1b1d20 : up }, race ? CM.carbon : CM.cloth); } }

  // ── 시트 ──
  const seat = (x, z, rear) => {
    const y0 = yF + (rear ? 0.12 : 0.1), H = ey - 0.2 - y0, shell = race, w = shell ? 0.235 : 0.25, n = low ? 8 : 16, m = 16, j0 = 4, back = [], lean = t => z - 0.02 - t * t * 0.1 - t * 0.12, sport = !rear && ['sport', 'super', 'muscle', 'gt', 'squircle'].includes(T.wh), bs = shell ? 0.13 : sport ? 0.085 : 0.05;
    const P = (t, s) => { const a = Math.abs(s), k = clamp((t - 0.6) / 0.4, 0, 1), wd = w * (1 - (shell ? 0.16 : sport ? 0.26 : 0.38) * k * k), bl = bs * Math.sin(clamp(t * 1.2, 0, 1) * Math.PI) ** 0.6, e = smooth((a - 0.52) / 0.4); return [x + s * wd, y0 + 0.14 + t * H - (shell ? 0.03 : 0.07) * k * k * a ** 3, lean(t) + bl * e - 0.05 * smooth((a - 0.9) / 0.1) + 0.012 * (1 - a / 0.55) * (a < 0.55)]; };
    for (let i = 0; i <= n; i++) back.push(Array.from({ length: m + 1 }, (_, j) => P(i / n, j / m * 2 - 1))); const cut2 = (a, c) => back.map(r => r.slice(a, c + 1)), seC = T.se, siM = shell ? CM.suede : T.im === CM.cloth ? CM.cloth : T.im, siC = shell ? T.se : T.in, seM = shell ? CM.suede : soft;
    for (const [a, c] of [[0, j0], [m - j0, m]]) add(loft(cut2(a, c), 70), { color: seC }, seM); add(loft(cut2(j0, m - j0), 60), { color: siC }, siM); for (const j of [j0, m - j0]) line(back.map(r => [r[j][0], r[j][1], r[j][2] + 0.0025]), 0.0026, T.pi, CM.leather, n);
    // 등판 뒤쪽과 어깨: 앞면 가장자리에서 둥글게 이어진다
    const rear2 = back.map((r, i) => Array.from({ length: m + 1 }, (_, j) => { const a = j / m * Math.PI, si = Math.sin(a), q = P(i / n, Math.cos(a)), c = (r[0][0] + r[m][0]) / 2, hw = (r[m][0] - r[0][0]) / 2; return [c + Math.cos(a) * hw, q[1], r[m][2] - (shell ? 0.075 : 0.09) * si ** 0.62]; })), top = back[n], bt = [...rear2[n]].reverse(); add(loft(rear2, 70), { color: shell ? 0x17181b : seC }, shell ? CM.carbon : soft);
    add(loft([top, top.map((p, j) => [lerp(p[0], bt[j][0], 0.5), lerp(p[1], bt[j][1], 0.5) + 0.02, lerp(p[2], bt[j][2], 0.5)]), bt], 80), { color: seC }, seM); if (shell) line([...back.map(r => r[1]), ...top.slice(2, m - 1), ...back.map(r => r[m - 1]).reverse()].map(p => [p[0], p[1], p[2] + 0.002]), 0.0036, T.pi, CM.leather, 40);
    const cs = (a, c) => { const q = []; for (let i = 0; i <= 11; i++) { const t = Math.min(1, i / 10), r = [], nose = i === 11, zz = z + 0.02 + t * 0.48 + (nose ? 0.012 : 0), yy = u => (nose ? y0 + 0.03 : y0 + 0.13 + 0.05 * t + (shell ? 0.09 : sport ? 0.06 : 0.035) * smooth((u - 0.52) / 0.4) - 0.02 * Math.sin(t * Math.PI) - 0.02 * smooth((u - 0.88) / 0.12) - (i === 10 ? 0.024 : 0)), sk = k => [[x + k * (w + 0.016), yy(1) - 0.04, zz], [x + k * (w + 0.008), y0 + 0.01, zz]]; if (a === 0) r.push(...sk(-1).reverse()); for (let j = a; j <= c; j++) { const u = j / m * 2 - 1; r.push([x + u * (w + 0.01), yy(Math.abs(u)), zz]); } if (c === m) r.push(...sk(1)); q.push(r); } return loft(q, 62, true); }; add(cs(0, j0), { color: seC }, seM); add(cs(m - j0, m), { color: seC }, seM); add(cs(j0, m - j0), { color: siC }, siM); for (const j of [j0, m - j0]) { const u = j / m * 2 - 1; line(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [x + u * (w + 0.01), y0 + 0.1325 + 0.05 * t - 0.02 * Math.sin(t * Math.PI) - (i === 10 ? 0.024 : 0), z + 0.02 + t * 0.48]; }), 0.0024, T.pi, CM.leather, 14); } box(w * 2, 0.11, 0.46, { x, y: y0 + 0.045, z: z + 0.24, color: shell ? 0x17181b : loD }, soft, 0.03);
    if (!shell) { if (sport) { box(0.26, 0.2, 0.09, { x, y: ey - 0.07, z: lean(1) - 0.02, rx: -0.2, color: seC }, soft, 0.045); box(0.17, 0.11, 0.012, { x, y: ey - 0.06, z: lean(1) + 0.026, rx: -0.2, color: T.in }, T.im, 0.006); } else { box(0.27, 0.19, 0.1, { x, y: ey - 0.045, z: z - 0.29, rx: -0.14, color: seC }, soft, 0.045); for (const s of [1, -1]) cyl(0.007, 0.007, 0.12, { x: x + s * 0.06, y: ey - 0.16, z: z - 0.28, color: me }, CM.metal, 8); } }
    else { for (const s of [1, -1]) { box(0.05, H * 0.86, 0.006, { x: x + s * 0.075, y: y0 + 0.14 + H * 0.52, z: z - 0.05, rx: -0.2, color: T.belt }, CM.cloth, 0.002); } cyl(0.03, 0.03, 0.012, { x, y: y0 + 0.2, z: z + 0.04, rx: 1.2, color: me }, CM.metal, 20); }
  };
  if (!one && !(race && st !== 'race')) for (const x of [-ex, ex]) seat(x, ez - 0.12, false); if (I.back) for (const x of [0.36, -0.36]) seat(x, ez - 0.98, true);

  // ── 가운데 콘솔 ──
  if (!one && race) {
    const yc = yd - 0.27; box(0.17, 0.05, 0.4, { y: yc - 0.06, z: ez + 0.34, rx: 0.1, color: 0x17181b }, CM.carbon, 0.01);
    const pan = facing([0, yd - 0.115, zD - 0.012], [0, ey, ez]); inF(pan, rbox(0.25, 0.115, 0.012, 0.006), { color: 0x1a1c1f }, CM.carbon); for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const x = -0.099 + i * 0.033, y = 0.032 - j * 0.038, c = [0xe03a2a, 0x2ac060, 0x3a7af0, 0xf0b820, 0xe8e8e8, 0xf08030, 0x9a9fa5][(i + j * 3) % 7]; if (j) { inF(pan, new THREE.CylinderGeometry(0.0095, 0.0105, 0.004, 14), { rx: Math.PI / 2, x, y, z: 0.007, color: me }, CM.metal); inF(pan, limb([[x, y, 0.006], [x, y + (i % 3 ? 0.007 : -0.007), 0.024]], [0.003, 0.005], { seg: 8, n: 3 }), { color: i === 0 ? 0xe02a1c : me }, CM.metal); } else { inF(pan, new THREE.CylinderGeometry(0.0105, 0.0115, 0.006, 18), { rx: Math.PI / 2, x, y, z: 0.008, color: 0x202226 }); inF(pan, new THREE.CylinderGeometry(0.0078, 0.0078, 0.004, 16), { rx: Math.PI / 2, x, y, z: 0.0125, color: c }, CM.glow); } inF(pan, new THREE.BoxGeometry(0.016, 0.003, 0.0006), { x, y: y - 0.0155, z: 0.0065, color: 0xd8dde2 }, CM.plastic); }
    const mk = (i, j, c) => { cyl(0.011, 0.011, 0.004, { x: -0.05 + i * 0.034, y: yc - 0.032 + (0.12 - 0.05 * j) * -0.1, z: ez + 0.46 - j * 0.05, color: 0x26282c }, CM.metal, 12); add(limb([[-0.05 + i * 0.034, yc - 0.034, ez + 0.46 - j * 0.05], [-0.05 + i * 0.034, yc - 0.008, ez + 0.468 - j * 0.05]], [0.0035, 0.0055], { seg: 6, n: 3 }), { color: c }, CM.metal); }; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) mk(i, j, i === 0 && j === 0 ? 0xd01818 : me);
    // 순차 변속 레버와 손 제동 레버
    const lev = (x, h, c, r) => { add(limb([[x, yF + 0.05, ez + 0.14], [x, yc - 0.02, ez + 0.17], [x, yc + h, ez + 0.17]], [0.02, 0.0125, 0.0115], { n: 8 }), { color: 0x9aa0a6 }, CM.metal); add(new THREE.SphereGeometry(r, 18, 14), { x, y: yc + h + 0.018, z: ez + 0.17, sy: 1.2, color: c }, CM.gloss); }; lev(0.03, 0.13, T.pi, 0.024); if (T.wh === 'deep' || T.wh === 'rally') { add(limb([[0.1, yF + 0.05, ez + 0.02], [0.1, yc - 0.02, ez + 0.13], [0.1, yc + 0.17, ez + 0.2]], [0.018, 0.012, 0.012], { n: 8 }), { color: T.belt }, CM.metal); add(limb([[0.1, yc + 0.11, ez + 0.185], [0.1, yc + 0.215, ez + 0.212]], 0.0165, { n: 6, seg: 12 }), { color: BK }, CM.rubber); } else tube([[-0.06, yF + 0.05, ez - 0.02], [-0.06, yc - 0.06, ez + 0.08], [-0.06, yc + 0.03, ez + 0.1]], 0.011, 0xb01818, CM.metal);
  } else if (!one) {
    const fl = lay === 'ev' || lay === 'spine', yc = yd - (fl ? 0.2 : 0.27), w = lay === 'spine' ? 0.098 : 0.105, zb = ez - 0.42, rows = [], zt = lay === 'ev' ? ez + 0.42 : zD + 0.05, spZ = ex2(0).z; for (let i = 0; i <= 14; i++) { const z = lerp(zb, zt, i / 14), y = yc + (lay === 'ev' ? -0.02 * smooth((z - ez - 0.3) / 0.12) : smooth((z - ez - 0.35) / 0.3) * (yd - (lay === 'spine' ? 0.12 : 0.17) - yc)), q = (x, dy) => [x, y + dy, z]; rows.push([q(-w - 0.012, -0.34), q(-w - 0.006, -0.05), q(-w, -0.012), q(-w + 0.014, 0), q(-w + 0.03, 0.001), q(w - 0.03, 0.001), q(w - 0.014, 0), q(w, -0.012), q(w + 0.006, -0.05), q(w + 0.012, -0.34)]); }
    add(loft(rows, 45), { color: lo }, soft); for (const s of [1, -1]) { line(rows.map(r => [s * (w - 0.004), r[4][1] - 0.001, r[4][2]]), 0.0016, me, CM.metal, 20); glow(rows.slice(4).map(r => [s * (w + 0.0065), r[4][1] - 0.052, r[4][2]]), 0.0016, 14); sew(rows.slice(0, 11).map(r => [s * (w - 0.024), r[4][1] + 0.0004, r[4][2]]), [0, 1, 0]); }
    if (lay === 'spine') { const sp = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = lerp(yd - 0.026, yc + 0.004, t ** 0.8), z = spZ - 0.012 - 0.012 * t - 0.1 * smooth((t - 0.74) / 0.26), ww = lerp(0.108, 0.092, t); sp.push([[-ww - 0.004, y - 0.03, z + 0.03], [-ww, y, z], [-ww * 0.5, y + 0.002, z - 0.003], [ww * 0.5, y + 0.002, z - 0.003], [ww, y, z], [ww + 0.004, y - 0.03, z + 0.03]]); } add(loft(sp, 50, true), { color: trC }, trM); for (const s of [1, -1]) line(sp.map(r => [s * Math.abs(r[1][0]), r[1][1], r[1][2] - 0.0005]), 0.0022, me, CM.metal, 20); }
    const zz = ez + 0.1; box(0.142, 0.006, 0.42, { y: yc + 0.003, z: zz, color: trC }, trM, 0.003); box(0.17, 0.05, 0.25, { y: yc + 0.026, z: ez - 0.27, color: T.in }, T.im === CM.cloth ? soft : T.im, 0.02); const ko = new THREE.Matrix4().makeRotationX(-Math.PI / 2), on = (x, z) => ko.clone().setPosition(x, yc + 0.006, z);
    if (T.sh === 'stick' || T.sh === 'ball' || T.sh === 'wood') { const at2 = T.sh === 'stick'; box(0.062, 0.008, 0.13, { y: yc + 0.007, z: zz + 0.05, color: me }, CM.metal, 0.003); box(at2 ? 0.02 : 0.05, 0.004, at2 ? 0.1 : 0.115, { y: yc + 0.0105, z: zz + 0.05, color: 0x08090a }, CM.gloss, 0.002); if (!at2) add(new THREE.CylinderGeometry(0.018, 0.043, 0.055, 20), { y: yc + 0.035, z: zz + 0.05, color: T.up }, CM.leather); tube([[0, yc + 0.01, zz + 0.05], [0, yc + 0.115, zz + 0.045]], 0.0065, me, CM.chrome, { n: 3 }); if (at2) { add(limb([[0, yc + 0.095, zz + 0.05], [0, yc + 0.125, zz + 0.044], [0, yc + 0.15, zz + 0.03]], [0.017, 0.0225, 0.019], { seg: 14, n: 8, flat: [1, 1.25] }), { color: T.up }, CM.leather); box(0.026, 0.002, 0.03, { y: yc + 0.166, z: zz + 0.032, rx: 0.4, color: me }, CM.metal, 0.001); } else add(new THREE.SphereGeometry(0.026, 22, 16), { y: yc + 0.14, z: zz + 0.044, sy: 1.12, color: T.sh === 'wood' ? 0x7a3f18 : T.wh === 'muscle' ? 0xf2f0ea : me }, T.sh === 'wood' ? CM.wood : T.wh === 'muscle' ? CM.gloss : CM.metal); }
    else if (T.sh === 'stub') { box(0.05, 0.034, 0.092, { y: yc + 0.024, z: zz + 0.06, color: T.up }, CM.leather, 0.014); box(0.034, 0.006, 0.03, { y: yc + 0.043, z: zz + 0.085, color: me }, CM.metal, 0.003); }
    else if (T.sh === 'flap') { // 들어 올리는 빨간 덮개 속 시동 단추
      box(0.052, 0.014, 0.06, { y: yc + 0.01, z: zz + 0.07, color: BK }, CM.gloss, 0.004); cyl(0.0165, 0.0165, 0.006, { y: yc + 0.019, z: zz + 0.07, color: 0xff2a1a }, CM.glow, 28); add(limb([[-0.024, yc + 0.018, zz + 0.098], [-0.022, yc + 0.045, zz + 0.092], [0, yc + 0.052, zz + 0.09], [0.022, yc + 0.045, zz + 0.092], [0.024, yc + 0.018, zz + 0.098]], 0.0042, { seg: 8, n: 20 }), { color: 0xd01a10 }, CM.gloss); for (const x of [-0.045, 0, 0.045]) { inF(on(x, zz - 0.01), rbox(0.032, 0.026, 0.012, 0.004), { z: 0.004, color: 0x202226 }, CM.gloss); inF(on(x, zz - 0.01), new THREE.BoxGeometry(0.009, 0.0018, 0.001), { z: 0.0105, color: 0xffffff }, CM.glow); } }
    else if (T.sh === 'dial') { cyl(0.034, 0.037, 0.02, { y: yc + 0.014, z: zz + 0.06, color: me }, CM.metal, 40); cyl(0.027, 0.027, 0.003, { y: yc + 0.0255, z: zz + 0.06, color: 0x0a0c0e }, CM.gloss, 36); add(new THREE.TorusGeometry(0.0305, 0.0015, 6, 40), { rx: Math.PI / 2, y: yc + 0.025, z: zz + 0.06, color: T.am }, CM.glow); }
    if (T.sh !== 'flap') { cyl(0.017, 0.019, 0.01, { x: 0.047, y: yc + 0.009, z: zz + 0.115, color: me }, CM.metal, 28); cyl(0.013, 0.013, 0.003, { x: 0.047, y: yc + 0.0155, z: zz + 0.115, color: st === 'ev' ? T.am : 0xe0281a }, CM.glow, 24); } knob(on(-0.042, zz - 0.045), 0.02, {}); for (const x of [0.012, 0.042]) key(on(x, zz - 0.045), 0.022, 0.026, {});
    for (const x of [-0.034, 0.034]) { cyl(0.032, 0.032, 0.003, { x, y: yc + 0.0075, z: zz - 0.13, color: 0x0a0b0d }, CM.plastic, 24); add(new THREE.TorusGeometry(0.032, 0.0035, 8, 30), { rx: Math.PI / 2, x, y: yc + 0.008, z: zz - 0.13, color: me }, CM.metal); }
  }

  // ── 천장: 햇빛 가리개, 손잡이, 실내등 / 롤케이지 ──
  if (D.can) {
    const wz = z => canP(D, clamp(z, D.can[0][0], zE), Math.PI / 2), hz = (() => { for (let z = zE; z > ez - 0.2; z -= 0.02) if (canP(D, z, Math.PI / 2)[1] > lerp(ey, Math.max(...D.can.map(k => k[3])), 0.8)) return z; return ez + 0.3; })(), y1 = wz(hz)[1];
    if (race) { const c = T.cage, r = 0.021, A = (z, a, k = 0.05) => { const q = canP(D, z, a), n = Math.hypot(q[0], q[1] - ey + 0.4) || 1; return [q[0] * (1 - k / Math.max(0.2, n)), q[1] - k * (q[1] - ey + 0.4) / n, z]; };
      for (const s of [1, -1]) { const F1 = a => { const p = A(a[0], a[1]); return [p[0] * s, p[1], p[2]]; }; if (!T.nofront) tube([[s * (W(zD + 0.14) - 0.07), yd - 0.3, zD + 0.1], [s * (W(zD + 0.14) - 0.07), Yb(zD) + 0.01, zD + 0.12], F1([lerp(zD + 0.1, hz, 0.55), 0.55]), F1([hz - 0.04, 0.82]), F1([ez - 0.1, 0.8]), F1([ez - 0.42, 0.74])], r, c, CM.pipe, { n: 26 }); tube([F1([ez - 0.44, 0.02]), F1([ez - 0.43, 0.4]), F1([ez - 0.42, 0.74]), F1([ez - 0.42, 1.2]), [0, wz(ez - 0.42)[1] - 0.05, ez - 0.42]], r, c, CM.pipe, { n: 20 }); }
      tube([[(W(ez) - 0.2), wz(hz - 0.05)[1] - 0.085, hz - 0.05], [0, wz(hz - 0.05)[1] - 0.05, hz - 0.045], [-(W(ez) - 0.2), wz(hz - 0.05)[1] - 0.085, hz - 0.05]], r, c, CM.pipe); }
    else {
      const rf = new THREE.Color(T.rf); for (const x of one ? [0] : [ex, -ex]) { const y = y1 - 0.04 - Math.abs(x) * 0.05; box(0.34, 0.016, 0.15, { x, y, z: hz - 0.1, rx: 0.12, rz: -Math.sign(x) * 0.08, color: rf.clone().multiplyScalar(0.86) }, CM.lining, 0.007); box(0.3, 0.003, 0.003, { x, y: y - 0.0085, z: hz - 0.075, rx: 0.12, rz: -Math.sign(x) * 0.08, color: rf.clone().multiplyScalar(0.45) }, CM.plastic, 0.001); }
      const oh = new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.12).setPosition(0, wz(hz - 0.14)[1] - 0.03, hz - 0.14); inF(oh, rbox(0.15, 0.15, 0.026, 0.01), { color: rf.clone().multiplyScalar(0.72) }, CM.plastic); for (const s of [1, -1]) { inF(oh, rbox(0.04, 0.05, 0.004, 0.002), { x: s * 0.045, y: 0.03, z: 0.0135, color: 0xfff1d8 }, CM.glow); inF(oh, rbox(0.018, 0.014, 0.006, 0.002), { x: s * 0.05, y: -0.03, z: 0.0135, color: 0x2a2d31 }, CM.gloss); } inF(oh, rbox(0.05, 0.02, 0.006, 0.003), { y: -0.03, z: 0.0135, color: 0xb8241a }, CM.gloss);
      for (const s of [1, -1]) { const p = canP(D, ez - 0.05, 0.98); tube([[s * (p[0] - 0.02), p[1] - 0.015, ez + 0.1], [s * (p[0] - 0.045), p[1] - 0.045, ez + 0.07], [s * (p[0] - 0.045), p[1] - 0.045, ez - 0.07], [s * (p[0] - 0.02), p[1] - 0.015, ez - 0.1]], 0.008, rf.clone().multiplyScalar(0.8), CM.plastic); } }
    M.hz = hz; M.yh = y1;
  }
  if (D.x && D.x.screen && !D.can) { const [z, y0, y2, w, rake] = D.x.screen; M.hz = z - rake; M.yh = y2; tube([[-w, y0 - 0.02, z], [-w * 0.96, lerp(y0, y2, 0.6), z - rake * 0.6], [-w * 0.8, y2, z - rake], [w * 0.8, y2, z - rake], [w * 0.96, lerp(y0, y2, 0.6), z - rake * 0.6], [w, y0 - 0.02, z]], 0.012, 0xd9dde0, CM.chrome, { n: 34 }); }
  // 페달
  for (const [x, w, h] of [[ex - 0.13, 0.05, 0.13], [ex - 0.02, 0.075, 0.06], [ex + 0.1, 0.06, 0.06]]) { box(w, h, 0.012, { x, y: yF + 0.17, z: zD + 0.24, rx: 0.6, color: me }, CM.metal, 0.004); for (let k = -1; k <= 1; k++) box(w * 0.7, 0.006, 0.004, { x, y: yF + 0.17 + k * h * 0.27 - 0.006, z: zD + 0.232 + k * h * 0.2, rx: 0.6, color: BK }, CM.rubber, 0.001); }
  // 핸들 기둥, 방향지시등·와이퍼 레버, 변속 패들
  { const w = M.wheel, t = M.tilt, P = (x, y, z) => { const c = Math.cos(t), s = Math.sin(t); return [w.x + x, w.y + y * c - z * s, w.z + y * s + z * c]; }; const yk = ['race', 'proto', 'formula'].includes(T.wh); add(limb(yk ? [P(0, 0, 0.022), P(0, 0, 0.07), P(0, 0, 0.3)] : [P(0, -0.005, 0.03), P(0, -0.005, 0.12), P(0, 0, 0.3)], yk ? [0.03, 0.026, 0.03] : [0.045, 0.06, 0.065], { n: 6, seg: 16, cap: !yk }), { color: yk ? 0x8d949b : 0x202226 }, yk ? CM.metal : CM.plastic); if (!race) for (const s of [1, -1]) { tube([P(s * 0.04, -0.012, 0.075), P(s * 0.1, -0.004, 0.072), P(s * 0.15, 0.002, 0.062)], [0.007, 0.007, 0.011], 0x202226, CM.plastic, { n: 6 }); tube([P(s * 0.128, 0, 0.066), P(s * 0.136, 0.001, 0.065)], 0.0098, me, CM.metal, { n: 2 }); }
    if (S.box !== 'mt' && st !== 'std' && st !== 'classic') for (const s of [1, -1]) { const rows = []; for (let k = 0; k <= 8; k++) { const u = k / 8, y = lerp(-0.042, 0.046, u), x = M.R * 0.66 + 0.012 * Math.sin(u * Math.PI); rows.push([P(s * x, y, 0.046), P(s * (x + 0.03 * Math.sin(Math.min(1, u * 1.5 + 0.3) * Math.PI * 0.5)), y + 0.004, 0.041)]); } const cb = trM === CM.carbon; add(loft(rows, 60), { color: cb ? 0x17181b : me }, cb ? CM.carbon : CM.metal); } }
  shade(b.parts, M, amb); out.geo = b.build(true); return out;
}
// 구석 어둠과 무드등이 비치는 정도를 꼭짓점에 미리 담는다 (uv 자리를 쓴다)
function shade(parts, M, amb) {
  const A = amb.filter((_, i) => i % 2 === 0); for (const g of parts) {
    const p = g.attributes.position, c = g.attributes.color, q = g.attributes.uv, lit = g.userData.p === CM.glow; for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = lit ? 1 : lerp(0.42, 1, smooth((y - M.yd + 0.46) / 0.42)); let s = 0; if (!lit) { for (const a of A) { const d = (a[0] - x) ** 2 + (a[1] - y) ** 2 + (a[2] - z) ** 2; if (d < 0.03) s = Math.max(s, Math.exp(-d / 0.0035)); } } q.setXY(i, s, k); if (!lit) c.setXYZ(i, c.getX(i) * lerp(k, 1, 0.4), c.getY(i) * lerp(k, 1, 0.4), c.getZ(i) * lerp(k, 1, 0.4)); } }
}
function formula(M, K, sew) {
  const { ey, ez, yd, T } = M, { add, box, tube } = K; tube([[0.21, yd - 0.05, ez + 0.32], [0.17, yd - 0.01, ez + 0.6], [0, yd + 0.012, ez + 0.72], [-0.17, yd - 0.01, ez + 0.6], [-0.21, yd - 0.05, ez + 0.32]], 0.016, 0x17181b, CM.carbon, { n: 26 }); for (const s of [1, -1]) { box(0.05, 0.12, 0.6, { x: s * 0.25, y: ey - 0.27, z: ez + 0.1, rz: s * 0.2, color: T.se }, CM.suede, 0.02); sew([[s * 0.235, ey - 0.208, ez - 0.18], [s * 0.235, ey - 0.208, ez + 0.38]], [-s * 0.3, 1, 0]); }
  const R = []; for (let i = 0; i <= 10; i++) { const z = lerp(ez - 0.4, ez + 1.15, i / 10), k = i / 10, r = []; for (let j = 0; j <= 12; j++) { const a = lerp(Math.PI * 1.02, Math.PI * 1.98, j / 12); r.push([Math.cos(a) * lerp(0.235, 0.17, k), ey - 0.24 + Math.sin(a) * lerp(0.5, 0.3, k) + 0.02, z]); } R.push(r); } add(loft(R, 60), { color: 0x1a1b1e }, CM.carbon); box(0.36, 0.3, 0.02, { y: ey - 0.36, z: ez + 0.98, color: 0x101114 }, CM.plastic);
  for (const s of [1, -1]) box(0.045, 0.32, 0.006, { x: s * 0.075, y: ey - 0.34, z: ez - 0.02, rx: -0.4, color: T.belt }, CM.cloth, 0.002);
}

// 유리창 두께: 창 둘레를 따라 안팎을 잇는 띠
export function reveal(car, inset) {
  const D = car.D, C = D.can, z0 = C[0][0], z1 = C[C.length - 1][0], pos = [], idx = [], P = (f, v, off) => { const z = lerp(z0, z1, clamp(f, 0, 1)), a = clamp(v, 0, 1) * Math.PI / 2, q = canP(D, z, a), n = canopyShell.normal(D, z, a); return [q[0] + n[0] * off, q[1] + n[1] * off, z + n[2] * off]; };
  const Lz = z1 - z0, grow = P0 => { // 창 구멍보다 4 mm 바깥에 두어 틈이 보이지 않게
    let ar = 0; const Q = P0.map(p => [p[0] * Lz, p[1] * 1.1]), n = Q.length; for (let i = 0; i < n; i++) { const a = Q[i], c = Q[(i + 1) % n]; ar += a[0] * c[1] - c[0] * a[1]; } const s = ar > 0 ? 1 : -1;
    return Q.map((p, i) => { const a = Q[(i + n - 1) % n], c = Q[(i + 1) % n], nn = (u, w) => { const dx = w[0] - u[0], dy = w[1] - u[1], l = Math.hypot(dx, dy) || 1; return [dy / l * s, -dx / l * s]; }, e = nn(a, p), f = nn(p, c), k = 1 / Math.max(0.5, 1 + e[0] * f[0] + e[1] * f[1]); return [(p[0] + (e[0] + f[0]) * 0.004 * k) / Lz, (p[1] + (e[1] + f[1]) * 0.004 * k) / 1.1]; }); };
  for (const poly of (car.glass || []).map(grow)) for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot((A[0] - B[0]) * (z1 - z0), (A[1] - B[1]) * 0.9) / 0.05)); for (let k = 0; k < n; k++) { const a = [lerp(A[0], B[0], k / n), lerp(A[1], B[1], k / n)], c = [lerp(A[0], B[0], (k + 1) / n), lerp(A[1], B[1], (k + 1) / n)]; if (Math.max(a[1], c[1]) > 1.0001) continue; const q = [P(a[0], a[1], 0.002), P(c[0], c[1], 0.002), P(a[0], a[1], -inset), P(c[0], c[1], -inset)]; for (const s of [1, -1]) { const o = pos.length / 3; for (const p of q) pos.push(p[0] * s, p[1], p[2]); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
