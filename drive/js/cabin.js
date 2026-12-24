// 실내 모델: 실제 차체 단면에 맞춘 지붕·필러 안쪽, 대시보드, 문, 콘솔, 시트, 핸들, 손과 팔 (모두 코드로 만든 형상)
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, lerp } from './util.js';
import { hook, mat, isLow } from './gfx.js';
import { PM, curve, section, canP, canopyShell } from './carbody.js';

// 재질 번호 (차체 부품 번호에 이어서): 가죽, 스웨이드, 나무, 천장 천, 조명, 피부
export const CM = { ...PM, leather: -8, suede: -9, wood: -10, lining: -11, glow: -12, skin: -13, pipe: -14 };
const V3 = THREE.Vector3;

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
export const cabU = { uGrain: { value: null }, uGlow: { value: 0 }, uFill: { value: 0 } };
const CAB = {
  vpars: 'attribute float paint; varying float vPt; varying vec3 vObj; varying vec3 vON;', vcolor: 'vPt=paint; vObj=position; vON=normal;',
  pars: 'varying float vPt; varying vec3 vObj; varying vec3 vON; uniform sampler2D uGrain; uniform float uGlow; uniform float uFill; vec4 gr_; int m_; vec3 ax_;',
  color: `m_=int(-vPt+.5); ax_=abs(vON); { vec2 gu_=ax_.y>ax_.x&&ax_.y>ax_.z?vObj.xz:ax_.x>ax_.z?vObj.zy:vObj.xy; float gs_=m_==7||m_==11||m_==9?9.:m_==10?.9:m_==8?7.:11.; if(m_==10) gu_*=vec2(1.,9.); gr_=texture2D(uGrain,gu_*gs_); }
    if(m_==8) diffuseColor.rgb*=.86+.24*gr_.a; else if(m_==7||m_==11) diffuseColor.rgb*=.72+.5*gr_.b; else if(m_==9) diffuseColor.rgb*=.8+.4*gr_.a; else if(m_==10){ float w_=fract(gr_.a*3.4+vObj.y*2.); diffuseColor.rgb*=mix(.55,1.15,smoothstep(0.,.5,w_)*smoothstep(1.,.55,w_)); }
    else if(m_==2){ vec2 q_=vObj.xz*320.+vObj.y*vec2(250.,320.); float f_=clamp(1.6-length(fwidth(q_))*1.6,0.,1.); vec2 c_=floor(q_); float w_=mod(c_.x+c_.y*3.,4.)<1.5?1.:0.; diffuseColor.rgb=mix(diffuseColor.rgb*1.4,mix(vec3(.016),vec3(.05,.052,.056),w_),f_); }`,
  rough: 'roughnessFactor=m_==1?.88:m_==2?.3:m_==3?.1:m_==4?.34:m_==5?.62:m_==6?.14:m_==8?.46:m_==10?.24:m_==13?.5:m_==14?.36:.94; metalnessFactor=(m_==3||m_==4)?.92:0.;',
  normal: `if(m_==8||m_==5||m_==1){ vec3 t_=ax_.x>ax_.y&&ax_.x>ax_.z?vec3(0.,0.,1.):vec3(1.,0.,0.), b_=ax_.y>ax_.x&&ax_.y>ax_.z?vec3(0.,0.,1.):vec3(0.,1.,0.); vec2 q_=(gr_.xy-.502)*(m_==8?.55:.3); normal=normalize(normal+normalMatrix_*(t_*q_.x+b_*q_.y)); }`,
  emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(m_==12?uGlow:uFill*(1.-metalnessFactor*.7));',
};
export function cabinMat(o = {}) {
  const m = mat({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 1.2, ...o }); if (isLow()) return m; cabU.uGrain.value = grain();
  return hook(m, 'cab', { ...CAB, vpars: CAB.vpars + ' varying mat3 vNM;', vcolor: CAB.vcolor + ' vNM=normalMatrix;', pars: 'varying mat3 vNM;\n#define normalMatrix_ vNM\n' + CAB.pars }, cabU);
}
// 지붕·필러 안쪽: 차체 도장 지도의 유리 자리를 뚫는다
export function shellMat(lm, roof, pillar) {
  return hook(mat({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 1.2 }), 'cshell', {
    vpars: 'varying vec2 vGuv; varying vec3 vObj;', vcolor: 'vGuv=uv; vObj=position;', pars: 'varying vec2 vGuv; varying vec3 vObj; uniform sampler2D uLM; uniform sampler2D uGrain; uniform vec3 uRoof; uniform vec3 uPil; uniform float uFill;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uFill;',
    color: 'if(texture2D(uLM,vGuv).a<.3) discard; { float v_=(vGuv.y-.1)/.2, k_=smoothstep(.6,.66,v_); vec4 g_=texture2D(uGrain,vec2(vObj.z,vGuv.y*5.5)*9.); diffuseColor.rgb=mix(uPil,uRoof,k_)*(.9+.18*g_.b); }' },
  { uLM: { value: lm }, uFill: cabU.uFill, uGrain: { value: grain() }, uRoof: { value: new THREE.Color(roof) }, uPil: { value: new THREE.Color(pillar) } });
}

// ───────── 실내 만들기 ─────────
// 반환: { geo(고정 부품), wheel, hand(s), dims } — 좌표는 차체 기준
const STYLE = { sedan: 'std', moa: 'std', raon: 'gt', hanui: 'gt', taesan: 'gt', maru: 'gt', bulgom: 'gt', baram: 'race', sanbaram: 'race', biho: 'race', oberon: 'race', aurora: 'proto', hwasal: 'formula', eunha: 'classic', seraphin: 'super', acheron: 'super', grantino: 'super', voltega: 'ev', beongae: 'ev', mir: 'super', cheondung: 'super' };
export const styleOf = id => STYLE[id] || 'gt';

export function dims(car, S) {
  const D = car.D, I = D.int || {}, st = styleOf(car.id), ex = I.x ?? 0.37, [ey, ez] = S.eye, C = D.can, sc = D.x && D.x.screen;
  const zE = (C ? C[C.length - 1][0] : sc ? sc[0] + 0.1 : ez + 1.0) - 0.02, W = z => (C ? curve(C, clamp(z, C[0][0], C[C.length - 1][0]))[1] : section(D, z, 1)[0] - 0.05), Yb = z => (C ? curve(C, clamp(z, C[0][0], C[C.length - 1][0]))[2] : section(D, z, 1)[1] - 0.01);
  const zD = ez + 0.68, yb = Yb(zD), race = st === 'race' || st === 'proto' || st === 'formula', yd = st === 'formula' ? ey - 0.2 : clamp(ey - 0.2, yb - 0.03, yb + (car.id === 'maru' ? 0.1 : 0.05));
  return { D, I, st, ex, ey, ez, zE, zD, yd, W, Yb, race, one: !!I.one, wheel: new V3(ex, st === 'proto' || st === 'formula' ? ey - 0.2 : yd - (race ? 0.088 : 0.055), ez + 0.46), tilt: st === 'formula' ? 0.2 : st === 'race' || st === 'proto' ? 0.26 : 0.38, R: { std: 0.186, gt: 0.18, super: 0.177, ev: 0.18, classic: 0.195, race: 0.165, proto: 0.15, formula: 0.14 }[st] };
}
export function cabin(car, S) {
  const M = dims(car, S), { D, I, st, ex, ey, ez, zE, zD, yd, W, Yb, race, one } = M, b = new GeoBuilder();
  const add = (g, o, p) => { b.add(g, o); g.userData.p = p; return g; }, box = (w, h, d, o, p = CM.plastic, r = 0.006) => add(rbox(w, h, d, r), o, p), cyl = (r0, r1, h, o, p = CM.plastic, n = 18) => add(new THREE.CylinderGeometry(r0, r1, h, n), o, p), tube = (pts, r, col, p = CM.plastic, o = {}) => add(limb(pts, r, { seg: 8, n: 14, ...o }), { color: col }, p);
  const main = new THREE.Color(I.c ?? 0x2c2d33), dark = main.clone().multiplyScalar(0.55), acc = I.a ?? (st === 'std' ? 0x6a6f76 : 0x8a8f96), top = st === 'std' ? 0x34363a : 0x1b1c1f, BK = 0x0c0d0f, ALU = 0xb4babf, soft = st === 'ev' || (I.c & 0xff) > 0x90 ? CM.leather : CM.leather;
  const trim = { std: [0x54585e, CM.gloss], gt: [0x9aa0a6, CM.metal], super: [0x101113, CM.carbon], ev: [0x15171a, CM.gloss], classic: [0x6b3a18, CM.wood], race: [0x101113, CM.carbon], proto: [0x101113, CM.carbon], formula: [0x101113, CM.carbon] }[st];
  if (st === 'formula') { formula(M, add, box, cyl, tube); return { geo: b.build(true), M }; }

  // 대시보드 (가로로 이은 단면)
  {
    const nx = 28, rowT = [], rowF = [], rowS = [], rowL = [];
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx * 2 - 1), ed = Math.pow(Math.abs(u), 5), xd = u * W(zD), dr = Math.exp(-(((xd - ex) / 0.3) ** 2)), zn = zD - (race ? 0 : 0.025) * dr + 0.05 * u * u + (one ? 0.02 : 0), zf = lerp(zE, Math.max(zn + 0.08, zE - 0.12), Math.pow(Math.abs(u), 8)), yE = Yb(zE) + 0.012, yt = lerp(yd, Math.min(yd, Yb(zn) - 0.012), ed), P = (z, y) => [u * (W(z) - 0.02), y, z];
      const yM = Math.max(lerp(yE, yt, 0.5), lerp(yE, yt, 0.5) + 0.006);
      rowT.push([P(zf, yE - 0.02), P(zf - 0.01, yE), P(lerp(zf, zn, 0.35), lerp(yE, yM, 0.7)), P(lerp(zf, zn, 0.7), yM + (yt - yM) * 0.6), P(zn + 0.05, yt + 0.001), P(zn + 0.018, yt - 0.004), P(zn + 0.003, yt - 0.016), P(zn, yt - 0.034), P(zn + 0.008, yt - 0.05), P(zn + 0.03, yt - 0.056)]);
      rowS.push([P(zn + 0.03, yt - 0.056), P(zn + 0.034, yt - 0.094)]); rowL.push([P(zn + 0.034, yt - 0.094), P(zn + 0.012, yt - 0.1), P(zn + 0.006, yt - 0.108), P(zn + 0.004, yt - 0.134), P(zn + 0.012, yt - 0.142)]);
      rowF.push([P(zn + 0.012, yt - 0.142), P(zn + 0.004, yt - 0.16), P(zn + 0.01, yt - 0.23), P(zn + 0.05, yt - 0.33), P(zn + 0.12, yt - 0.44)]);
    }
    add(loft(rowT, 50), { color: top }, race ? CM.suede : soft); add(loft(rowS, 50), { color: race ? 0x17181b : 0x08090a }, race ? CM.plastic : CM.gloss); add(loft(rowL, 50), { color: trim[0] }, trim[1]); add(loft(rowF, 50), { color: race ? 0x141518 : main }, race ? CM.carbon : soft);
    if (!race) { // 바느질 선
      for (let i = 1; i < 64; i++) { const u = i / 64 * 2 - 1, xd = u * W(zD), dr = Math.exp(-(((xd - ex) / 0.3) ** 2)), zn = zD - 0.025 * dr + 0.05 * u * u; add(new THREE.BoxGeometry(0.011, 0.0022, 0.0022), { x: u * (W(zn) - 0.02), y: lerp(yd, Math.min(yd, Yb(zn) - 0.012), Math.pow(Math.abs(u), 5)) + 0.0006, z: zn + 0.04, color: st === 'std' ? 0x7a7f86 : acc }, CM.cloth); }
    }
    // 송풍구
    const zv = zD + 0.032, yv = yd - 0.076, vent = (x, w) => { const zz = zv - (race ? 0 : 0.025) * Math.exp(-(((x - ex) / 0.3) ** 2)) + 0.05 * (x / W(zD)) ** 2; box(w, 0.036, 0.012, { x, y: yv, z: zz - 0.001, color: 0x050506 }, CM.plastic, 0.004); for (let k = -1; k <= 1; k++) box(w * 0.94, 0.0035, 0.016, { x, y: yv + k * 0.0095, z: zz - 0.008, rx: 0.25, color: 0x1b1d20 }, CM.plastic, 0.001); box(0.007, 0.03, 0.012, { x: x + w * 0.12, y: yv, z: zz - 0.014, color: ALU }, CM.metal, 0.002); add(new THREE.TorusGeometry(1, 0.05, 4, 24), { x, y: yv, z: zz - 0.006, sx: w * 0.52, sy: 0.02, sz: 0.03, color: race ? 0x26282c : ALU }, race ? CM.plastic : CM.metal); };
    if (st === 'classic' || race) { if (!race) for (const x of [0.6, -0.6]) vent(x, 0.09); } else { vent(Math.min(ex + 0.31, W(zD) - 0.1), 0.12); vent(0.075, 0.12); vent(-0.075, 0.12); vent(-Math.min(0.66, W(zD) - 0.1), 0.12); }
    if (st === 'std') { box(0.3, 0.012, 0.004, { x: -0.38, y: yd - 0.12, z: zD + 0.012, color: ALU }, CM.metal, 0.002); }
    if (st === 'ev' || st === 'super' || st === 'gt') { const P = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 1.96 - 0.98, xd = u * W(zD), dr = Math.exp(-(((xd - ex) / 0.3) ** 2)), zn = zD - 0.025 * dr + 0.05 * u * u; P.push([u * (W(zn) - 0.02), lerp(yd, Math.min(yd, Yb(zn) - 0.012), Math.abs(u) ** 5) - 0.147, zn + 0.006]); } add(limb(P, 0.0022, { seg: 5, n: 40, cap: false }), { color: acc }, CM.glow); }
  }
  // 계기판 덮개와 화면 틀
  const cl = { std: [0.32, 0.12], gt: [0.36, 0.135], super: [0.35, 0.132], ev: [0.35, 0.12], classic: [0.325, 0.122], race: [0.25, 0.115], proto: [0.2, 0.1] }[st], gy = yd + (race ? 0.076 : 0.008), gz = ez + (race ? 0.66 : 0.628);
  if (st === 'std' || st === 'classic') {
    const rows = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * 2 - 1, e = 1 - Math.pow(Math.abs(t), st === 'classic' ? 2.6 : 5), x = ex + t * (cl[0] / 2 + 0.03), y1 = yd - 0.03 + (0.03 + cl[1] * 0.5 + 0.05) * e; rows.push([[x, y1 - 0.006, gz - 0.075], [x, y1 + 0.004, gz - 0.08], [x, y1 + 0.007, gz - 0.06], [x, y1 + 0.004, gz + 0.06], [x, yd - 0.02 + e * 0.03, gz + 0.17]]); }
    add(loft(rows, 60), { color: top }, soft); const inn = rows.map(r => r.slice(0, 1).concat(r.slice(1, 4).map(p => [p[0], p[1] - 0.018, p[2]]))); add(loft(inn, 60, true), { color: 0x08090a }, CM.plastic); box(cl[0] + 0.02, cl[1] + 0.03, 0.02, { x: ex, y: gy, z: gz + 0.034, rx: Math.atan2(ey - gy, gz - ez), color: 0x060708 }, CM.plastic);
  } else if (st !== 'proto') box(cl[0] + 0.016, cl[1] + 0.016, 0.018, { x: ex, y: gy, z: gz + 0.0125, rx: Math.atan2(ey - gy, gz - ez), color: race ? 0x17181b : 0x090a0c }, race ? CM.carbon : CM.gloss, 0.007);
  if (st === 'race') { for (const s of [1, -1]) tube([[ex + s * cl[0] * 0.36, gy - 0.04, gz + 0.02], [ex + s * cl[0] * 0.36, yd - 0.03, gz + 0.06]], 0.008, 0x202226, CM.metal, { n: 2 }); }

  // 문 안쪽
  const zB = one ? ez - 0.35 : I.back ? -2 : ez - 0.62, zR = D.can ? Math.max(D.can[0][0] + 0.3, ez - (I.back ? 1.35 : 0.85)) : ez - 0.55; void zB;
  for (const sx of [1, -1]) {
    const R = [], Rt = [], n = 22, z1 = zD + 0.1; for (let i = 0; i <= n; i++) { const z = lerp(zR, z1, i / n), w = W(z), y = Yb(z), a = Math.exp(-(((z - ez - 0.12) / 0.34) ** 4)), q = (dx, dy) => [sx * (w - dx), y + dy, z]; if (race) { Rt.push([q(0.012, 0.012), q(0.02, -0.004), q(0.05, -0.01), q(0.06, -0.03)]); R.push([q(0.06, -0.03), q(0.05, -0.06), q(0.05, -0.5), q(0.08, -0.62)]); } else { Rt.push([q(0.012, 0.012), q(0.026, 0.004), q(0.062, 0), q(0.078, -0.01), q(0.082, -0.03), q(0.07, -0.05)]); R.push([q(0.07, -0.05), q(0.052, -0.1), q(0.056, -0.16), q(0.06 + a * 0.075, -0.18), q(0.068 + a * 0.08, -0.195), q(0.066 + a * 0.078, -0.225), q(0.05 + a * 0.02, -0.26), q(0.05, -0.34), q(0.06, -0.6)]); } }
    add(loft(Rt, 55, sx > 0), { color: race ? BK : top }, race ? CM.carbon : soft); add(loft(R, 45, sx > 0), { color: race ? 0x1a1b1e : main }, race ? CM.carbon : soft);
    const zc = ez + 0.25, xi = z => sx * (W(z) - 0.07);
    if (race) { tube([[xi(zc + 0.2), Yb(zc) - 0.18, zc + 0.26], [sx * (W(zc) - 0.11), Yb(zc) - 0.2, zc], [xi(zc - 0.6), Yb(zc) - 0.16, zc - 0.62]], 0.021, st === 'proto' ? 0x26282c : 0xc9ccd0, CM.pipe); tube([[xi(zc + 0.2), Yb(zc) - 0.4, zc + 0.26], [xi(zc - 0.6), Yb(zc) - 0.12, zc - 0.62]], 0.021, st === 'proto' ? 0x26282c : 0xc9ccd0, CM.pipe); box(0.012, 0.03, 0.2, { x: xi(zc) * 0.985, y: Yb(zc) - 0.1, z: zc - 0.05, color: 0xb01818 }, CM.cloth, 0.004); }
    else {
      tube([[xi(zc) , Yb(zc) - 0.085, zc + 0.12], [sx * (W(zc) - 0.1), Yb(zc) - 0.09, zc + 0.1], [sx * (W(zc) - 0.1), Yb(zc) - 0.105, zc - 0.03], [xi(zc), Yb(zc) - 0.11, zc - 0.05]], 0.0075, ALU, CM.metal); box(0.012, 0.028, 0.34, { x: xi(zc) * 1.018, y: Yb(zc) - 0.128, z: zc - 0.04, color: trim[0] }, trim[1], 0.005);
      const g = new THREE.CylinderGeometry(0.075, 0.075, 0.012, 28); add(g, { rz: Math.PI / 2, x: xi(zc) * 1.012, y: Yb(zc) - 0.4, z: zc + 0.16, color: 0x1a1b1e }, CM.plastic); add(new THREE.TorusGeometry(0.075, 0.004, 6, 28), { ry: Math.PI / 2, x: xi(zc) * 1.008, y: Yb(zc) - 0.4, z: zc + 0.16, color: ALU }, CM.metal);
      for (let k = 0; k < (sx > 0 ? 4 : 1); k++) box(0.022, 0.008, 0.026, { x: sx * (W(zc) - 0.115 - (k % 2) * 0.028), y: Yb(zc) - 0.176, z: ez + 0.32 - (k >> 1) * 0.034, color: 0x111214 }, CM.gloss, 0.003); add(limb([[xi(ez + 0.55), Yb(zc) - 0.158, ez + 0.6], [xi(ez) , Yb(ez) - 0.158, ez + 0.1], [xi(ez - 0.4), Yb(ez) - 0.158, ez - 0.35]], 0.0022, { seg: 5, n: 16, cap: false }), { color: st === 'std' ? 0x30343a : acc }, st === 'std' ? CM.metal : CM.glow);
    }
  }
  // 바닥·뒤 격벽
  const yF = Math.min(yd - 0.62, Math.min(...D.body.map(r => r[7])) + 0.12); box(W(ez) * 2 - 0.08, 0.02, zE - zR + 0.1, { y: yF, z: (zE + zR) / 2, color: 0x0a0b0c }, CM.cloth); box(W(zD) * 2 - 0.1, 0.5, 0.03, { y: yF + 0.2, z: zD + 0.34, rx: 0.5, color: 0x08090a }, CM.cloth);
  if (D.can) { const z = zR + 0.04, w = W(z) - 0.03, h = Yb(z) + (one ? 0.02 : 0.04), z0 = D.can[0][0] + 0.06; box(w * 2, h - yF, 0.04, { y: (h + yF) / 2, z, color: race ? 0x141518 : dark }, race ? CM.carbon : CM.cloth, 0.01); if (z - z0 > 0.1) { const S1 = []; for (let i = 0; i <= 6; i++) { const q = lerp(z0, z, i / 6), a = W(q) - 0.02; S1.push([[-a, Yb(q) + 0.012, q], [-a * 0.5, Yb(q) + 0.03, q], [a * 0.5, Yb(q) + 0.03, q], [a, Yb(q) + 0.012, q]]); } add(loft(S1, 60), { color: race ? 0x141518 : top }, race ? CM.carbon : CM.cloth); } }
  // 시트
  const seat = (x, z, rear) => {
    const y0 = yF + (rear ? 0.12 : 0.1), H = ey - 0.2 - y0, col = race ? new THREE.Color(0x17181b) : main, w = race ? 0.235 : 0.25, rows = [], n = 14, m = 12; for (let i = 0; i <= n; i++) { const t = i / n, yy = y0 + 0.14 + t * H, zz = z - 0.02 - t * t * 0.1 - t * 0.12, wd = w * (t < 0.7 ? 1 : lerp(1, race ? 0.86 : 0.62, (t - 0.7) / 0.3)), bl = (race ? 0.13 : 0.06) * Math.sin(clamp(t * 1.25, 0, 1) * Math.PI) ** 0.6, r = []; for (let j = 0; j <= m; j++) { const s = j / m * 2 - 1, e = Math.abs(s) ** 3; r.push([x + s * wd, yy, zz + bl * e - (Math.abs(s) > 0.99 ? 0.06 : 0)]); } rows.push(r); }
    add(loft(rows, 60), { color: col }, race ? CM.suede : CM.leather); const back = rows.map(r => r.map(p => [p[0], p[1], p[2] - 0.075])); add(loft(back, 60, true), { color: race ? 0x101113 : dark }, race ? CM.carbon : CM.leather); { const rim = [...rows.map(r => r[0]), ...rows[n].slice(1), ...rows.map(r => r[m]).reverse().slice(1)], rb = rim.map(p => [p[0], p[1], p[2] - 0.075]); add(loft([rim, rb], 30), { color: race ? acc : dark }, CM.leather); }
    const cs = []; for (let i = 0; i <= 10; i++) { const t = i / 10, zz = z + 0.02 + t * 0.48, r = []; for (let j = 0; j <= m; j++) { const s = j / m * 2 - 1; r.push([x + s * (w + 0.01), y0 + 0.13 + 0.05 * t + (race ? 0.09 : 0.045) * Math.abs(s) ** 3 - 0.02 * Math.sin(t * Math.PI) - (t > 0.92 ? 0.03 : 0), zz]); } cs.push(r); } add(loft(cs, 60, true), { color: col }, race ? CM.suede : CM.leather); box(w * 2, 0.14, 0.5, { x, y: y0 + 0.06, z: z + 0.25, color: race ? 0x101113 : dark }, CM.leather, 0.03);
    if (!race) { box(0.27, 0.19, 0.1, { x, y: ey - 0.045, z: z - 0.29, rx: -0.14, color: col }, CM.leather, 0.045); for (const s of [1, -1]) cyl(0.007, 0.007, 0.12, { x: x + s * 0.06, y: ey - 0.16, z: z - 0.28, color: ALU }, CM.metal, 8); } else { for (const s of [1, -1]) box(0.05, H * 0.86, 0.006, { x: x + s * 0.075, y: y0 + 0.14 + H * 0.52, z: z - 0.05, rx: -0.2, color: acc }, CM.cloth, 0.002); }
    if (!race) for (const s of [1, -1]) add(limb([[x + s * 0.1, y0 + 0.2, z - 0.026], [x + s * 0.105, y0 + 0.14 + H * 0.5, z - 0.104], [x + s * 0.09, y0 + 0.14 + H * 0.88, z - 0.198]], 0.003, { seg: 5, n: 12, cap: false }), { color: st === 'std' ? 0x565b62 : acc }, CM.cloth);
  };
  if (!one && !(race && st !== 'race')) seat(-ex, ez - 0.12, false); if (I.back) for (const x of [0.36, -0.36]) seat(x, ez - 0.98, true);

  // 가운데 콘솔
  if (!one) {
    const yc = yd - (st === 'super' || st === 'ev' ? 0.2 : 0.27), w = 0.105, zb = ez - 0.42, rows = []; if (race) {
      box(0.17, 0.05, 0.4, { x: 0.0, y: yc - 0.06, z: ez + 0.34, rx: 0.1, color: 0x101113 }, CM.carbon, 0.01); const box2 = (i, j, c) => { cyl(0.011, 0.011, 0.004, { x: -0.05 + i * 0.034, y: yc - 0.032 + (ez + 0.46 - 0.05 * j - ez - 0.34) * -0.1, z: ez + 0.46 - j * 0.05, color: 0x26282c }, CM.metal, 12); add(limb([[-0.05 + i * 0.034, yc - 0.034, ez + 0.46 - j * 0.05], [-0.05 + i * 0.034, yc - 0.008, ez + 0.468 - j * 0.05]], [0.0035, 0.0055], { seg: 6, n: 3 }), { color: c }, CM.metal); }; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box2(i, j, i === 0 && j === 0 ? 0xd01818 : ALU);
      add(limb([[0.02, yF + 0.05, ez + 0.12], [0.02, yc - 0.02, ez + 0.14], [0.02, yc + 0.09, ez + 0.13]], [0.02, 0.012, 0.012], { n: 8 }), { color: 0x9aa0a6 }, CM.metal); add(new THREE.SphereGeometry(0.026, 16, 12), { x: 0.02, y: yc + 0.105, z: ez + 0.13, color: acc }, CM.gloss); tube([[-0.06, yF + 0.05, ez - 0.02], [-0.06, yc - 0.06, ez + 0.08], [-0.06, yc + 0.03, ez + 0.1]], 0.011, 0xb01818, CM.metal);
    } else {
      for (let i = 0; i <= 12; i++) { const z = lerp(zb, zD + 0.05, i / 12), up = smooth((z - ez - 0.35) / 0.3) * (yd - 0.15 - yc), y = yc + up, q = (x, dy) => [x, y + dy, z + (dy < -0.1 ? 0 : 0)]; rows.push([q(-w - 0.012, -0.34), q(-w - 0.006, -0.05), q(-w, -0.012), q(-w + 0.014, 0), q(-w + 0.03, 0.001), q(w - 0.03, 0.001), q(w - 0.014, 0), q(w, -0.012), q(w + 0.006, -0.05), q(w + 0.012, -0.34)]); }
      add(loft(rows, 45), { color: main }, soft); const zz = ez + 0.12; box(0.142, 0.006, 0.44, { y: yc + 0.003, z: zz, color: trim[0] }, trim[1], 0.003); box(0.16, 0.05, 0.26, { y: yc + 0.026, z: ez - 0.26, color: main }, soft, 0.02);
      if (st === 'classic' || S.box === 'mt' || st === 'std') { add(new THREE.CylinderGeometry(0.02, 0.048, 0.06, 18), { y: yc + 0.03, z: zz + 0.05, color: BK }, CM.leather); tube([[0, yc + 0.03, zz + 0.05], [0, yc + 0.12, zz + 0.045]], 0.0065, ALU, CM.chrome, { n: 3 }); add(new THREE.SphereGeometry(0.026, 18, 14), { y: yc + 0.142, z: zz + 0.044, sy: 1.15, color: st === 'classic' ? 0x5a2d12 : 0x17181b }, st === 'classic' ? CM.wood : CM.leather); }
      else { box(0.045, 0.03, 0.09, { y: yc + 0.022, z: zz + 0.06, color: BK }, CM.leather, 0.012); box(0.03, 0.008, 0.03, { y: yc + 0.04, z: zz + 0.085, color: ALU }, CM.metal, 0.004); cyl(0.024, 0.026, 0.016, { x: 0, y: yc + 0.012, z: zz - 0.03, color: ALU }, CM.metal, 28); cyl(0.018, 0.018, 0.004, { x: 0, y: yc + 0.021, z: zz - 0.03, color: st === 'ev' ? 0x1fd0e8 : 0xc81d14 }, CM.glow, 24); for (const x of [-0.045, 0.045]) for (let k = 0; k < 3; k++) box(0.018, 0.008, 0.024, { x, y: yc + 0.008, z: zz + 0.13 - k * 0.032, color: 0x17191c }, CM.gloss, 0.003); }
      for (const x of [-0.033, 0.033]) { cyl(0.031, 0.031, 0.003, { x, y: yc + 0.0075, z: zz - 0.13, color: 0x050506 }, CM.plastic, 24); add(new THREE.TorusGeometry(0.031, 0.0035, 6, 28), { rx: Math.PI / 2, x, y: yc + 0.008, z: zz - 0.13, color: ALU }, CM.metal); }
      // 공조 조작부
      if (st !== 'ev') for (let k = -2; k <= 2; k++) { if (Math.abs(k) === 2) { cyl(0.019, 0.02, 0.018, { x: k * 0.036, y: yd - 0.185, z: zD + 0.016, rx: Math.PI / 2 - 0.15, color: ALU }, CM.metal, 24); cyl(0.014, 0.014, 0.003, { x: k * 0.036, y: yd - 0.184, z: zD + 0.0055, rx: Math.PI / 2 - 0.15, color: 0x0b0c0e }, CM.gloss, 20); } else box(0.026, 0.016, 0.01, { x: k * 0.031, y: yd - 0.185, z: zD + 0.014, color: 0x17191c }, CM.gloss, 0.003); }
    }
  }
  // 천장: 햇빛 가리개, 손잡이, 실내등 / 롤케이지
  if (D.can) {
    const wz = z => canP(D, clamp(z, D.can[0][0], zE), Math.PI / 2), hz = (() => { for (let z = zE; z > ez - 0.2; z -= 0.02) if (canP(D, z, Math.PI / 2)[1] > lerp(ey, Math.max(...D.can.map(k => k[3])), 0.8)) return z; return ez + 0.3; })(), y1 = wz(hz)[1];
    if (race) { const T = [], c = st === 'proto' ? 0x26282c : 0xc9ccd0, r = 0.021, A = (z, a, k = 0.05) => { const q = canP(D, z, a), n = Math.hypot(q[0], q[1] - ey + 0.4) || 1; return [q[0] * (1 - k / Math.max(0.2, n)), q[1] - k * (q[1] - ey + 0.4) / n, z]; }; void T;
      for (const s of [1, -1]) { const F = a => { const p = A(a[0], a[1]); return [p[0] * s, p[1], p[2]]; }; tube([[s * (W(zD + 0.14) - 0.07), yd - 0.3, zD + 0.1], [s * (W(zD + 0.14) - 0.07), Yb(zD) + 0.01, zD + 0.12], F([lerp(zD + 0.1, hz, 0.55), 0.55]), F([hz - 0.04, 0.82]), F([ez - 0.1, 0.8]), F([ez - 0.42, 0.74])], r, c, CM.pipe, { n: 26 }); tube([F([ez - 0.44, 0.02]), F([ez - 0.43, 0.4]), F([ez - 0.42, 0.74]), F([ez - 0.42, 1.2]), [0, wz(ez - 0.42)[1] - 0.05, ez - 0.42]], r, c, CM.pipe, { n: 20 }); }
      tube([[(W(ez) - 0.2), wz(hz - 0.05)[1] - 0.085, hz - 0.05], [0, wz(hz - 0.05)[1] - 0.05, hz - 0.045], [-(W(ez) - 0.2), wz(hz - 0.05)[1] - 0.085, hz - 0.05]], r, c, CM.pipe); }
    else { for (const x of one ? [0] : [ex, -ex]) box(0.34, 0.014, 0.15, { x, y: y1 - 0.04 - Math.abs(x) * 0.05, z: hz - 0.1, rx: 0.12, rz: -Math.sign(x) * 0.08, color: st === 'std' ? 0xa9a59b : 0x1c1d20 }, CM.lining, 0.006); box(0.13, 0.02, 0.12, { y: wz(hz - 0.14)[1] - 0.03, z: hz - 0.14, color: st === 'std' ? 0x8f8c84 : 0x17181b }, CM.plastic, 0.009); for (const x of [-0.03, 0.03]) box(0.036, 0.004, 0.05, { x, y: wz(hz - 0.14)[1] - 0.041, z: hz - 0.14, color: 0xe8e4d8 }, CM.gloss, 0.002); for (const s of [1, -1]) { const p = canP(D, ez - 0.05, 0.98); tube([[s * (p[0] - 0.02), p[1] - 0.015, ez + 0.1], [s * (p[0] - 0.045), p[1] - 0.045, ez + 0.07], [s * (p[0] - 0.045), p[1] - 0.045, ez - 0.07], [s * (p[0] - 0.02), p[1] - 0.015, ez - 0.1]], 0.008, st === 'std' ? 0x9a978e : 0x202124, CM.plastic); } }
    M.hz = hz; M.yh = y1;
  }
  if (D.x && D.x.screen && !D.can) { const [z, y0, y2, w, rake] = D.x.screen; M.hz = z - rake; M.yh = y2; tube([[-w, y0 - 0.02, z], [-w * 0.96, lerp(y0, y2, 0.6), z - rake * 0.6], [-w * 0.8, y2, z - rake], [w * 0.8, y2, z - rake], [w * 0.96, lerp(y0, y2, 0.6), z - rake * 0.6], [w, y0 - 0.02, z]], 0.012, 0xd9dde0, CM.chrome, { n: 34 }); }
  // 페달
  for (const [x, w, h] of [[ex - 0.13, 0.05, 0.13], [ex - 0.02, 0.075, 0.06], [ex + 0.1, 0.06, 0.06]]) box(w, h, 0.012, { x, y: yF + 0.17, z: zD + 0.24, rx: 0.6, color: ALU }, CM.metal, 0.004);
  // 핸들 기둥·방향지시등 레버
  { const w = M.wheel, t = M.tilt, at = (x, y, z) => { const c = Math.cos(t), s = Math.sin(t); return [w.x + x, w.y + y * c - z * s, w.z + y * s + z * c]; }; add(limb([at(0, -0.005, 0.03), at(0, -0.005, 0.12), at(0, 0, 0.3)], [0.045, 0.06, 0.065], { n: 6, seg: 16 }), { color: 0x17181b }, CM.plastic); if (!race) for (const s of [1, -1]) tube([at(s * 0.04, -0.012, 0.075), at(s * 0.1, -0.004, 0.072), at(s * 0.15, 0.002, 0.062)], [0.007, 0.007, 0.011], 0x15161a, CM.plastic, { n: 6 }); if (S.box !== 'mt' && st !== 'std' && st !== 'classic') for (const s of [1, -1]) { const rows = []; for (let k = 0; k <= 8; k++) { const u = k / 8, y = lerp(-0.05, 0.085, u), x = 0.088 + 0.03 * Math.sin(u * Math.PI) ; rows.push([at(s * x, y, 0.048), at(s * (x + 0.036 * Math.sin(Math.min(1, u * 1.6 + 0.25) * Math.PI * 0.5)), y + 0.006, 0.042)]); } add(loft(rows, 60), { color: st === 'gt' ? 0x9aa0a6 : 0x141518 }, st === 'gt' ? CM.metal : CM.carbon); } }
  shade(b.parts, M); return { geo: b.build(true), M, cl, gy, gz };
}
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// 구석이 어두워지는 정도를 미리 칠해 둔다
function shade(parts, M) { for (const g of parts) { const p = g.attributes.position, c = g.attributes.color; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = lerp(0.42, 1, smooth((y - M.yd + 0.46) / 0.42)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } } }
function formula(M, add, box, cyl, tube) { const { ey, ez, yd } = M; tube([[0.21, yd - 0.05, ez + 0.32], [0.17, yd - 0.01, ez + 0.6], [0, yd + 0.012, ez + 0.72], [-0.17, yd - 0.01, ez + 0.6], [-0.21, yd - 0.05, ez + 0.32]], 0.016, 0x101113, CM.carbon, { n: 26 }); for (const s of [1, -1]) box(0.05, 0.12, 0.6, { x: s * 0.25, y: ey - 0.27, z: ez + 0.1, rz: s * 0.2, color: 0x17181b }, CM.suede, 0.02);
  const R = []; for (let i = 0; i <= 10; i++) { const z = lerp(ez - 0.4, ez + 1.15, i / 10), k = i / 10, r = []; for (let j = 0; j <= 12; j++) { const a = lerp(Math.PI * 1.02, Math.PI * 1.98, j / 12); r.push([Math.cos(a) * lerp(0.235, 0.17, k), ey - 0.24 + Math.sin(a) * lerp(0.5, 0.3, k) + 0.02, z]); } R.push(r); } add(loft(R, 60), { color: 0x141518 }, CM.carbon); box(0.36, 0.3, 0.02, { y: ey - 0.36, z: ez + 0.98, color: 0x08090a }, CM.plastic); }

// ───────── 핸들 ─────────
// 핸들 좌표: x 왼쪽, y 위, z 앞(운전자 반대쪽)
export function steering(M, acc) {
  const { st, R } = M, b = new GeoBuilder(), add = (g, o, p) => { b.add(g, o); g.userData.p = p; return g; }, box = (w, h, d, o, p = CM.plastic, r = 0.006) => add(rbox(w, h, d, r), o, p), BK = 0x141416, ALU = 0xb4babf, yoke = st === 'race' || st === 'proto' || st === 'formula';
  let grip = R; const disp = yoke ? [st === 'race' ? 0 : 0.108, 0.062, 0.022] : null;
  if (yoke) {
    // 경주용: 위가 트인 손잡이형 + 카본 판 + 단추
    const w = R, h = R * 0.62, side = s => limb([[s * w * 0.5, h * 0.92, 0.004], [s * w * 0.84, h * 0.86, 0.0], [s * w, h * 0.4, -0.004], [s * w * 0.99, -h * 0.3, -0.004], [s * w * 0.84, -h * 0.84, 0.0], [s * w * 0.45, -h * 0.98, 0.004]], [0.013, 0.0175, 0.0185, 0.0185, 0.0165, 0.012], { seg: 14, n: 30 });
    for (const s of [1, -1]) add(side(s), { color: 0x26272b }, CM.suede); if (st === 'race') { const P = []; for (let k = 0; k <= 10; k++) { const a = lerp(0.22, 0.78, k / 10) * Math.PI; P.push([Math.cos(a) * w * 0.98, Math.sin(a) * w * 0.86, 0.002]); } add(limb(P, 0.0165, { seg: 12, n: 24 }), { color: 0x26272b }, CM.suede); add(limb([P[5], P[5]].map((p, i) => [p[0] + (i ? -0.014 : 0.014), p[1], p[2]]), 0.0172, { seg: 14, n: 2, cap: false }), { color: acc }, CM.suede); }
    const s = new THREE.Shape(), W2 = w * 0.86, H2 = h * 0.84; s.moveTo(-W2, H2 * 0.55); s.lineTo(-W2 * 0.72, H2); s.lineTo(W2 * 0.72, H2); s.lineTo(W2, H2 * 0.55); s.lineTo(W2, -H2 * 0.4); s.lineTo(W2 * 0.6, -H2); s.lineTo(-W2 * 0.6, -H2); s.lineTo(-W2, -H2 * 0.4); s.closePath(); add(new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), { z: -0.004, color: 0x101113 }, CM.carbon);
    const cols = [0xd01818, 0x18a838, 0x1c5cd0, 0xe0b010, 0xe8e8e8, 0xd06010], btn = (x, y, c, r = 0.0085) => { add(new THREE.CylinderGeometry(r * 1.45, r * 1.6, 0.005, 16), { rx: Math.PI / 2, x, y, z: -0.011, color: 0x1c1e21 }, CM.plastic); add(new THREE.CylinderGeometry(r, r, 0.007, 16), { rx: Math.PI / 2, x, y, z: -0.015, color: c }, CM.gloss); }; let k = 0; for (const sx of [1, -1]) for (const [x, y] of [[0.7, 0.62], [0.68, 0.18], [0.66, -0.26], [0.46, -0.52]]) btn(sx * W2 * x, H2 * y, cols[k++ % 6]);
    for (const x of [-0.24, 0, 0.24]) { add(new THREE.CylinderGeometry(0.0125, 0.0145, 0.014, 18), { rx: Math.PI / 2, x: x * W2, y: -H2 * 0.62, z: -0.016, color: [0x1c5cd0, 0xe0b010, 0xd01818][Math.round(x * 4) + 1] ?? 0x888888 }, CM.gloss); box(0.0025, 0.012, 0.003, { x: x * W2, y: -H2 * 0.62 + 0.003, z: -0.0235, color: 0xf0f0f0 }, CM.plastic, 0.001); }
    if (disp[0]) box(disp[0] + 0.012, disp[1] + 0.012, 0.006, { y: disp[2], z: -0.0085, color: 0x08090a }, CM.gloss, 0.003);
    for (const s2 of [1, -1]) add(rbox(0.062, 0.05, 0.004, 0.002), { x: s2 * w * 0.66, y: h * 0.32, z: 0.034, rz: s2 * 0.15, color: 0x15161a }, CM.carbon);
  } else {
    const rr = st === 'classic' ? 0.0125 : st === 'std' ? 0.0165 : 0.0178, flat = st === 'gt' || st === 'super' || st === 'ev', N = 72, rows = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), th = 1 + (st === 'classic' ? 0 : 0.14 * (Math.exp(-(((Math.abs(((a / Math.PI * 180 + 450) % 360) - 180) - 90) / 26) ** 2)) + 0)); let cx = c * R, cy = s * R; if (flat && cy < -R * 0.7) cy = -R * 0.7 + (cy + R * 0.7) * 0.3; const row = []; for (let j = 0; j <= 12; j++) { const t = j / 12 * Math.PI * 2, q = Math.cos(t) * rr * th; row.push([cx + c * q, cy + s * q, Math.sin(t) * rr * th * (st === 'classic' ? 1 : 1.12)]); } rows.push(row); }
    const rim = loft(rows, 80), C = new Float32Array(rim.attributes.position.count * 3), P = rim.attributes.position, c0 = new THREE.Color(st === 'classic' ? 0x7a3f18 : st === 'std' ? 0x26282b : 0x212326), c1 = new THREE.Color(st === 'std' ? 0x26282b : acc); for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getX(i), P.getY(i)), c = flat && Math.abs(a) < 0.07 ? c1 : c0; C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; } rim.setAttribute('color', new THREE.BufferAttribute(C, 3)); add(rim, {}, st === 'classic' ? CM.wood : st === 'super' ? CM.suede : CM.leather);
    if (st === 'classic') { for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) { const g = new THREE.BoxGeometry(R * 0.86, 0.024, 0.003); g.translate(R * 0.53, 0, 0.004); g.rotateZ(a); add(g, { color: 0xc9ced2 }, CM.chrome); for (let k = 0; k < 4; k++) { const d = R * (0.36 + k * 0.15); add(new THREE.CircleGeometry(0.0075 - k * 0.0008, 14), { ry: Math.PI, x: Math.cos(a) * d, y: Math.sin(a) * d, z: 0.0018, color: 0x0a0b0c }, CM.plastic); } } cyl2(0.034, 0.04, 0.03, -0.012, 0xc9ced2, CM.chrome); cyl2(0.026, 0.027, 0.012, -0.03, 0x121314, CM.gloss); }
    else {
      // 에어백 덮개와 살
      const hub = [], hw = st === 'std' ? 0.075 : 0.062, hh = st === 'std' ? 0.058 : 0.05; for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1, r = []; for (let j = 0; j <= 10; j++) { const v = j / 10 * 2 - 1, k = Math.sqrt(1 - u * u / 2), l = Math.sqrt(1 - v * v / 2), x = u * l, y = v * k, m = Math.max(Math.abs(u), Math.abs(v)); r.push([lerp(u, x, 0.5) * hw * 1.1, lerp(v, y, 0.5) * hh * 1.15 - 0.004, -0.02 + 0.024 * m ** 4 + (m > 0.99 ? 0.012 : 0)]); } hub.push(r); } add(loft(hub, 60, true), { color: 0x1a1b1e }, CM.leather);
      add(new THREE.TorusGeometry(0.0145, 0.0022, 6, 24), { z: -0.021, color: ALU }, CM.chrome); box(0.012, 0.003, 0.003, { z: -0.021, color: ALU }, CM.chrome, 0.001);
      for (const s of [1, -1]) { const sp = []; for (let k = 0; k <= 8; k++) { const u = k / 8, x = s * lerp(hw * 0.8, R - 0.004, u), hgt = lerp(0.03, 0.0155, Math.sin(u * Math.PI * 0.5)), y = -0.002 + 0.006 * u, z = lerp(-0.006, 0.0, u); sp.push([[x, y + hgt, z + 0.008], [x, y + hgt * 0.9, z - 0.003], [x, y, z - 0.007], [x, y - hgt * 0.9, z - 0.003], [x, y - hgt, z + 0.008]]); } add(loft(sp, 60, s > 0), { color: st === 'std' ? 0x565a60 : 0x1d1f22 }, st === 'std' ? CM.plastic : CM.gloss); for (let k = 0; k < 4; k++) box(0.016, 0.0105, 0.004, { x: s * (hw + 0.02 + (k % 2) * 0.021), y: 0.0085 - (k >> 1) * 0.0145, z: -0.0125, color: 0x0e0f11 }, CM.plastic, 0.002); }
      if (st === 'std') { const g = loft([0, 1, 2, 3, 4].map(k => { const u = k / 4, y = -lerp(0.045, R - 0.006, u), h = lerp(0.045, 0.02, u); return [[h, y, 0.006], [h * 0.8, y, -0.004], [0, y, -0.008], [-h * 0.8, y, -0.004], [-h, y, 0.006]]; }), 60, false); add(g, { color: 0x565a60 }, CM.plastic); }
      else for (const s of [1, -1]) add(limb([[s * 0.022, -0.045, 0.0], [s * 0.034, -R * 0.45, 0.001], [s * 0.05, -R * 0.74, 0.002]], [0.01, 0.0075, 0.008], { n: 8, flat: [1, 0.7] }), { color: 0x8f959b }, CM.metal);
      if (flat) { add(new THREE.CylinderGeometry(0.0135, 0.015, 0.01, 20), { rx: Math.PI / 2, x: 0.056, y: -0.052, z: -0.008, color: acc }, CM.gloss); add(new THREE.CylinderGeometry(0.0135, 0.015, 0.012, 20), { rx: Math.PI / 2, x: -0.056, y: -0.052, z: -0.008, color: ALU }, CM.metal); }
    }
  }
  function cyl2(r0, r1, h, z, c, p) { add(new THREE.CylinderGeometry(r1, r0, h, 28), { rx: Math.PI / 2, z, color: c }, p); }
  return { geo: b.build(true), grip, disp, yoke };
}

// ───────── 손 ─────────
// 손잡이(핸들 테)를 감아쥔 손. s = 1 왼손(+x), -1 오른손. 원점 = 핸들 중심
export function hand(M, s, R, rr) {
  const b = new GeoBuilder(), I = M.I, glove = M.race || !!I.helmet, skin = 0xc08d6c, col = glove ? (M.race ? I.a ?? 0x2b2d33 : 0x2b2d33) : skin, p = glove ? CM.suede : CM.skin, k = rr / 0.018, add = (g, c = col, q = p) => { b.add(g, { color: c }); g.userData.p = q; }, X = x => s * (R + x * k);
  // 손가락 넷: 바깥에서 앞을 돌아 안쪽으로 감는다
  [[0.036, 0.0098], [0.0125, 0.0103], [-0.011, 0.0099], [-0.033, 0.0086]].forEach(([y, r], i) => { add(limb([[X(0.037), y + 0.004, -0.006], [X(0.033), y + 0.001, 0.02 * k], [X(0.012), y - 0.002, 0.0345 * k], [X(-0.013), y - 0.003, 0.03 * k], [X(-0.0265), y - 0.003, 0.012 * k], [X(-0.027), y - 0.003, 0.002]], [r * 1.12, r * 1.08, r, r * 0.96, r * 0.9, r * 0.74], { seg: 10, n: 14 })); if (glove && i < 4) add(limb([[X(0.0485), y + 0.004, -0.008], [X(0.0455), y + 0.002, 0.012 * k]], [0.006, 0.006], { seg: 8, n: 4 }), 0x141518, CM.leather); });
  // 손등과 손바닥
  add(limb([[X(0.034), 0.0015, -0.004], [X(0.036), -0.004, -0.028], [X(0.039), -0.012, -0.054], [X(0.042), -0.022, -0.082], [X(0.044), -0.03, -0.106]], [0.047, 0.049, 0.045, 0.036, 0.031], { seg: 16, n: 12, flat: [0.37, 1], up: [0, 1, 0] }));
  add(limb([[X(0.022), -0.008, -0.03], [X(0.024), 0.004, -0.044], [X(0.03), 0.002, -0.066]], [0.016, 0.02, 0.017], { seg: 12, n: 8 }));
  // 엄지: 테 위에 얹는다
  add(limb([[X(0.03), 0.004, -0.058], [X(0.022), 0.022, -0.05], [X(0.008), 0.041, -0.036 * k], [X(-0.004), 0.058, -0.0285 * k], [X(-0.009), 0.07, -0.0245 * k]], [0.015, 0.0145, 0.012, 0.0112, 0.0088], { seg: 12, n: 14 })); if (!glove) { add(limb([[X(-0.006), 0.063, -0.0365 * k], [X(-0.0085), 0.071, -0.0325 * k]], [0.0062, 0.005], { seg: 8, n: 4, flat: [1, 0.5] }), 0xd9ac90, CM.skin); }
  const suit = I.suit ?? (M.st === 'std' ? 0x3c4350 : 0x2a2c32); add(limb([[X(0.0425), -0.026, -0.096], [X(0.045), -0.033, -0.116]], [0.036, 0.0385], { seg: 16, n: 3, flat: [0.92, 1.02] }), glove ? 0x101114 : suit, glove ? CM.leather : CM.cloth);
  return { geo: b.build(true), wrist: new V3(X(0.044), -0.031, -0.108), suit };
}
// 아래팔: y축 방향 단위 길이. 손목(0) → 팔꿈치(1)
export function forearm(suit) { const rows = []; for (let i = 0; i <= 14; i++) { const t = i / 14, r = lerp(0.0335, 0.05, Math.pow(t, 0.7)) + 0.0022 * Math.sin(t * 44) * (1 - t * 0.6), row = []; for (let j = 0; j <= 16; j++) { const a = j / 16 * Math.PI * 2; row.push([Math.cos(a) * r, t, Math.sin(a) * r * 0.94]); } rows.push(row); } const g = loft(rows, 80), b = new GeoBuilder(); b.add(g, { color: suit }); g.userData.p = CM.cloth; return b.build(true); }

// 유리창 두께: 창 둘레를 따라 안팎을 잇는 띠
export function reveal(car, inset) {
  const D = car.D, C = D.can, z0 = C[0][0], z1 = C[C.length - 1][0], pos = [], idx = [], P = (f, v, off) => { const z = lerp(z0, z1, clamp(f, 0, 1)), a = clamp(v, 0, 1) * Math.PI / 2, q = canP(D, z, a), n = canopyShell.normal(D, z, a); return [q[0] + n[0] * off, q[1] + n[1] * off, z + n[2] * off]; };
  const Lz = z1 - z0, grow = P0 => { // 창 구멍보다 4 mm 바깥에 두어 틈이 보이지 않게
    let ar = 0; const Q = P0.map(p => [p[0] * Lz, p[1] * 1.1]), n = Q.length; for (let i = 0; i < n; i++) { const a = Q[i], c = Q[(i + 1) % n]; ar += a[0] * c[1] - c[0] * a[1]; } const s = ar > 0 ? 1 : -1;
    return Q.map((p, i) => { const a = Q[(i + n - 1) % n], c = Q[(i + 1) % n], nn = (u, w) => { const dx = w[0] - u[0], dy = w[1] - u[1], l = Math.hypot(dx, dy) || 1; return [dy / l * s, -dx / l * s]; }, e = nn(a, p), f = nn(p, c), k = 1 / Math.max(0.5, 1 + e[0] * f[0] + e[1] * f[1]); return [(p[0] + (e[0] + f[0]) * 0.004 * k) / Lz, (p[1] + (e[1] + f[1]) * 0.004 * k) / 1.1]; }); };
  for (const poly of (car.glass || []).map(grow)) for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot((A[0] - B[0]) * (z1 - z0), (A[1] - B[1]) * 0.9) / 0.05)); for (let k = 0; k < n; k++) { const a = [lerp(A[0], B[0], k / n), lerp(A[1], B[1], k / n)], c = [lerp(A[0], B[0], (k + 1) / n), lerp(A[1], B[1], (k + 1) / n)]; if (Math.max(a[1], c[1]) > 1.0001) continue; const q = [P(a[0], a[1], 0.002), P(c[0], c[1], 0.002), P(a[0], a[1], -inset), P(c[0], c[1], -inset)]; for (const s of [1, -1]) { const o = pos.length / 3; for (const p of q) pos.push(p[0] * s, p[1], p[2]); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
