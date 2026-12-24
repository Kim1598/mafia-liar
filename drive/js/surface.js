// 서킷 노면·지면·벽 재질: 텍스처는 모두 코드로 만들고, 고무 자국·보수 흔적·물웅덩이는 셰이더로 그린다
import * as THREE from '../lib/three.module.min.js';
import { rng, clamp } from './util.js';
import { canvas, toTex, ANISO, FONT } from './textures.js';
import { mat, hook, isLow } from './gfx.js';
import { NOISE, normalFrom, WET, WETR, WETE, WETP, WETN } from './scenery.js';

// ───────── 이음새 없는 무늬 ─────────
// 값 노이즈 (0~1). ridge: 능선 모양
export function field(S, cells, oct, seed, ridge = false) {
  const F = new Float32Array(S * S); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= 0.5) {
    const r = rng(seed + o * 17), G = new Float32Array(cells * cells), k = cells / S; for (let i = 0; i < G.length; i++) G[i] = r();
    for (let y = 0; y < S; y++) {
      const v = y * k, j = v | 0, fy = v - j, sy = fy * fy * (3 - 2 * fy), j0 = (j % cells) * cells, j1 = ((j + 1) % cells) * cells;
      for (let x = 0; x < S; x++) { const u = x * k, i = u | 0, fx = u - i, sx = fx * fx * (3 - 2 * fx), i1 = (i + 1) % cells, a = G[j0 + i], b = G[j0 + i1], c = G[j1 + i], d = G[j1 + i1]; let n = a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy; if (ridge) n = 1 - Math.abs(2 * n - 1); F[y * S + x] += n * amp; }
    }
    tot += amp;
  }
  for (let i = 0; i < F.length; i++) F[i] /= tot; return F;
}
// 세포 무늬 (자갈·돌담): d = 돌 가운데에서 가장자리로 0→1, id = 돌마다 다른 값
function cells(S, n, seed, sx = 1) {
  const r = rng(seed), P = new Float32Array(n * n * 3); for (let i = 0; i < n * n; i++) { P[i * 3] = r(); P[i * 3 + 1] = r(); P[i * 3 + 2] = r(); }
  const d = new Float32Array(S * S), id = new Float32Array(S * S), k = n / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x * k, v = y * k, i = u | 0, j = v | 0; let a = 9, b = 9, w = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = (((j + q + n) % n) * n + ((i + p + n) % n)) * 3, dx = (i + p + P[c] * 0.8 + 0.1 - u) * sx, dy = j + q + P[c + 1] * 0.8 + 0.1 - v, e = dx * dx + dy * dy; if (e < a) { b = a; a = e; w = P[c + 2]; } else if (e < b) b = e; }
    const o = y * S + x; d[o] = clamp(Math.sqrt(b) - Math.sqrt(a), 0, 1); id[o] = w;
  }
  return { d, id };
}
function dataTex(a, S, srgb) { const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; t.needsUpdate = true; return t; }
// f(i, x, y, o) → o = [r, g, b] (0~255)
function colorTex(S, f) { const a = new Uint8Array(S * S * 4), o = [0, 0, 0]; for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { f(i, x, y, o); a[i * 4] = clamp(o[0], 0, 255); a[i * 4 + 1] = clamp(o[1], 0, 255); a[i * 4 + 2] = clamp(o[2], 0, 255); a[i * 4 + 3] = 255; } return dataTex(a, S, true); }
export function norTex(F, S, k) {
  const a = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) { const u = ((y + S - 1) % S) * S, d = ((y + 1) % S) * S, r = y * S; for (let x = 0; x < S; x++) { const nx = (F[r + (x + S - 1) % S] - F[r + (x + 1) % S]) * k, ny = (F[u + x] - F[d + x]) * k, l = 1 / Math.hypot(nx, ny, 1), i = (r + x) * 4; a[i] = (nx * l * 0.5 + 0.5) * 255; a[i + 1] = (ny * l * 0.5 + 0.5) * 255; a[i + 2] = (l * 0.5 + 0.5) * 255; a[i + 3] = 255; } }
  return dataTex(a, S, false);
}
const cache = {}, once = (k, f) => cache[k] || (cache[k] = f());
const keepC = c => { const t = toTex(c); t.userData.keep = true; return t; }, keepN = (c, k) => { const t = normalFrom(c, k); t.userData.keep = true; return t; };

export const TEX = {
  // 잔디: 짧은 잎을 어두운 것부터 밝은 것까지 겹쳐 그린다
  grass: () => once('grass', () => {
    const S = 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d'), r = rng(9); g.fillStyle = '#4a5c2c'; g.fillRect(0, 0, S, S); h.fillStyle = '#4a4a4a'; h.fillRect(0, 0, S, S); g.lineCap = h.lineCap = 'round'; const n = isLow() ? 7000 : 17000;
    for (let i = 0; i < n; i++) {
      const f = i / n, x = r() * S, y = r() * S, a = r() * 6.283, l = 4 + r() * 8, dx = Math.cos(a) * l, dy = Math.sin(a) * l, m = r(), v = 0.74 + 0.30 * f + (r() - 0.5) * 0.22, R = (m < 0.12 ? 168 : m < 0.3 ? 122 : 92) * v, G = (m < 0.12 ? 158 : m < 0.3 ? 146 : 128) * v, B = (m < 0.12 ? 92 : m < 0.3 ? 66 : 50) * v, q = 70 + f * 150, wd = 0.8 + r() * 0.8;
      g.strokeStyle = `rgb(${R},${G},${B})`; g.lineWidth = wd; h.strokeStyle = `rgb(${q},${q},${q})`; h.lineWidth = wd + 0.3;
      for (const ox of x < 20 ? [0, S] : x > S - 20 ? [0, -S] : [0]) for (const oy of y < 20 ? [0, S] : y > S - 20 ? [0, -S] : [0]) for (const G2 of [g, h]) { G2.beginPath(); G2.moveTo(x + ox, y + oy); G2.quadraticCurveTo(x + ox + dx * 0.5 + dy * 0.07, y + oy + dy * 0.5 - dx * 0.07, x + ox + dx, y + oy + dy); G2.stroke(); }
    }
    return { map: keepC(c), normalMap: keepN(hc, 1.1) };
  }),
  rock: () => once('rock', () => { const S = 512, a = field(S, 5, 6, 71, true), b = field(S, 9, 5, 23), H = a.map((v, i) => v * 0.75 + b[i] * 0.45); return { map: colorTex(S, (i, x, y, o) => { const v = 62 + 150 * Math.pow(H[i], 1.5), w = (b[i] - 0.5) * 34; o[0] = v + w + 4; o[1] = v + w * 0.5; o[2] = v - 6; }), normalMap: norTex(H, S, 9) }; }),
  dirt: () => once('dirt', () => { const S = 512, a = field(S, 4, 7, 5), c = cells(S, 52, 12), H = a.map((v, i) => v * 0.8 + (c.id[i] > 0.86 ? smooth01(c.d[i], 0.10, 0.5) * 0.42 : 0)); return { map: colorTex(S, (i, x, y, o) => { const st = c.id[i] > 0.86 ? smooth01(c.d[i], 0.10, 0.3) : 0, v = 0.62 + 0.62 * a[i], w = 92 + 560 * (c.id[i] - 0.86); o[0] = lerpN(158 * v, w * 1.16, st * 0.7); o[1] = lerpN(124 * v, w * 0.98, st * 0.7); o[2] = lerpN(86 * v, w * 0.78, st * 0.7); }), normalMap: norTex(H, S, 5) }; }),
  gravel: () => once('gravel', () => { const S = 512, c = cells(S, 40, 31), a = field(S, 4, 5, 44), H = c.d.map((v, i) => Math.sqrt(clamp(v * 1.6, 0, 1)) * (0.5 + 0.5 * c.id[i])); const t = { map: colorTex(S, (i, x, y, o) => { const v = (0.36 + 0.64 * smooth01(c.d[i], 0.02, 0.32)) * (0.72 + 0.42 * c.id[i]) * (0.86 + 0.3 * a[i]); o[0] = 214 * v; o[1] = 200 * v; o[2] = 176 * v; }), normalMap: norTex(H, S, 3.2) }; for (const k in t) t[k].repeat.set(2.4, 2.4); return t; }),
  sand: () => once('sand', () => { const S = 512, a = field(S, 3, 6, 8), H = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, w = a[i] * 13; H[i] = (0.5 + 0.5 * Math.sin(y / S * 6.2832 * 13 + w + Math.sin(x / S * 6.2832 * 2) * 1.4)) * 0.6 + a[i] * 0.6; } const g = field(S, 128, 2, 3); return { map: colorTex(S, (i, x, y, o) => { const v = 0.74 + 0.2 * H[i] + 0.16 * (g[i] - 0.5) + 0.14 * a[i]; o[0] = 226 * v; o[1] = 186 * v; o[2] = 136 * v; }), normalMap: norTex(H, S, 4.5) }; }),
  snow: () => once('snow', () => { const S = 512, a = field(S, 4, 6, 15), b = field(S, 32, 4, 16), H = a.map((v, i) => v * 1.2 + b[i] * 0.35); return { map: colorTex(S, (i, x, y, o) => { const v = 0.84 + 0.2 * a[i] + 0.06 * (b[i] - 0.5); o[0] = 236 * v; o[1] = 242 * v; o[2] = 252 * v; }), normalMap: norTex(H, S, 4) }; }),
  // 콘크리트: 얼룩 + 기포
  conc: () => once('conc', () => { const S = 512, a = field(S, 3, 6, 81), p = field(S, 96, 2, 82), H = a.map((v, i) => 0.5 + (v - 0.5) * 0.35 - (p[i] > 0.78 ? (p[i] - 0.78) * 2.4 : 0)); return { map: colorTex(S, (i, x, y, o) => { const v = 0.70 + 0.34 * a[i] - (p[i] > 0.8 ? 0.16 : 0) + (p[i] - 0.5) * 0.07; o[0] = 206 * v; o[1] = 203 * v; o[2] = 196 * v; }), normalMap: norTex(H, S, 5) }; }),
  // 돌담
  stone: () => once('stone', () => { const S = 512, c = cells(S, 9, 55, 0.72), a = field(S, 8, 6, 56), H = c.d.map((v, i) => smooth01(v, 0.02, 0.24) * (0.7 + 0.3 * c.id[i]) + a[i] * 0.3); return { map: colorTex(S, (i, x, y, o) => { const m = smooth01(c.d[i], 0.02, 0.12), v = (0.24 + 0.76 * m) * (0.55 + 0.5 * c.id[i]) * (0.7 + 0.6 * a[i]), w = (c.id[i] * 7 % 1) * 20; o[0] = (172 + w) * v; o[1] = (166 + w * 0.6) * v; o[2] = 152 * v; }), normalMap: norTex(H, S, 6) }; }),
};
function smooth01(x, a, b) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function lerpN(a, b, t) { return a + (b - a) * t; }

// ───────── 노면 ─────────
// 정점 속성 rw = (가로 위치, 거리, 주행선의 가로 위치, 제동 세기)
const RW = { vpars: 'attribute vec4 rw; varying vec4 vRd;', vbegin: 'vRd = rw;' }, RP = 'varying vec4 vRd;\n';
const LINE = `float ln_(float d,float hw){ float a=max(fwidth(d),1e-4); return clamp((hw+a*.5-abs(d))/a,0.,1.)*min(1.,2.*hw/a); }\n`;
const N2 = n => (isLow() ? {} : { normalScale: new THREE.Vector2(n, n) });
export function roadSurface(kind, w, dust = [0.42, 0.37, 0.29]) {
  const e = (w / 2).toFixed(3), lw = (w / Math.max(2, Math.round(w / 4.2))).toFixed(3), low = isLow(), f3 = a => `vec3(${a.map(v => v.toFixed(3)).join(',')})`;
  if (kind === 'dirt' || kind === 'snow') {
    const sn = kind === 'snow', T = sn ? TEX.snow() : TEX.dirt(), m = mat({ ...T, vertexColors: true, roughness: sn ? 0.72 : 0.96, ...N2(sn ? 0.7 : 0.9) });
    return hook(m, 'rd' + kind + low, { ...RW, pars: RP + LINE + (low ? NOISE : WETP) + '\nfloat rut_=0.;',
      color: `{ float lat=vRd.x, s=vRd.y, dl=lat-vRd.z; float m_=vn_(vWPos.xz*.08)*.55+vn_(vWPos.xz*.5)*.45; float wob=(vn_(vec2(s*.07,3.))-.5)*.7;
        float g1=exp(-pow((abs(dl+wob)-.80)*3.1,2.)), g2=exp(-pow((abs(dl-wob*1.7-1.1)-.78)*3.4,2.))*.7, g3=exp(-pow((abs(dl+wob*2.+1.4)-.80)*3.4,2.))*.6; rut_=max(g1,max(g2,g3))*(.55+.45*vn_(vec2(lat*3.,s*.13)));
        float tread=(.5+.5*sin(s*31.+abs(lat)*9.))*smoothstep(26.,6.,length(vWPos-cameraPosition));
        ${sn ? `diffuseColor.rgb*=vec3(.60,.64,.69)+.26*m_; vec3 ice=vec3(.13,.155,.185)*(.7+.7*vn_(vec2(lat*5.,s*.35))); float rk=smoothstep(.30,.95,rut_)*(.55+.45*smoothstep(.25,.6,vn_(vec2(lat*2.,s*.05)+7.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.49,.57),rut_*.55); diffuseColor.rgb=mix(diffuseColor.rgb,ice,rk*.82); diffuseColor.rgb*=1.-.10*rut_*tread;
          float berm=smoothstep(${e}-1.4,${e},abs(lat)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90),berm*.7);`
        : `diffuseColor.rgb*=.66+.58*m_; diffuseColor.rgb*=mix(1.,.62-.10*tread,rut_); float loose=smoothstep(.45,.75,vn_(vec2(lat*1.3,s*.35)))*(1.-rut_); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.22,1.18,1.12),loose*.5);`} }` + (sn || low ? '' : WET),
      rough: low ? '' : sn ? 'roughnessFactor=mix(roughnessFactor,.26,rut_*.8);' : `roughnessFactor=mix(roughnessFactor,.8,rut_);` + WETR,
      normal: low ? '' : `{ float df_=smoothstep(18.,80.,length(vViewPosition)); normal=normalize(mix(normal,normalize(vNormal),df_*.75+rut_*.2)); }` });
  }
  const A = asphaltT(), m = mat({ ...A, vertexColors: true, roughness: 0.9, ...N2(0.6) }), st = kind === 'street', oval = kind === 'oval';
  return hook(m, 'rdA' + kind + w + low, { ...RW, pars: RP + LINE + WETP + '\nfloat rub_=0., pnt_=0.;',
    color: `{ float lat=vRd.x, s=vRd.y, dl=lat-vRd.z, e=${e}; float dv=length(vWPos-cameraPosition), nr=smoothstep(90.,20.,dv);
      float m_=vn_(vWPos.xz*.055)*.5+vn_(vWPos.xz*.24)*.3+vn_(vWPos.xz*1.4)*.2; diffuseColor.rgb*=.70+.54*m_;
      diffuseColor.rgb*=(.55+1.45*texture2D(map,vWPos.xz*.043+.31).g*1.55)*1.48;
      // 포장 이음과 덧씌운 자리
      float ld=(lat+e)/${lw}, li=floor(ld), hl=hs_(vec2(li,4.)); float pc=floor(s/43.+hl*3.), tone=hs_(vec2(pc,li+9.)); diffuseColor.rgb*=.90+.20*tone;
      float sw=(fract(ld)-.5)*${lw}, edge=${lw}*.5-abs(sw)+(vn_(vec2(s*.8,li))-.5)*.05; float seam=(1.-smoothstep(.02,.05,edge))*step(.4,vn_(vec2(s*.05,li*3.)));
      float cr=fract(s/43.+hl*3.)*43.; float js=ln_(min(cr,43.-cr)+(vn_(vec2(lat*2.,pc))-.5)*.06,.03);
      float ck=abs(vn_(vWPos.xz*.33+5.)-.5); float snake=(1.-smoothstep(.0,.006,ck))*smoothstep(.66,.72,vn_(vWPos.xz*.031+2.))*nr*.8;
      float tar=max(max(seam*.8*nr,js*.7),snake*.85); diffuseColor.rgb*=1.-.55*tar;
      // 주행선의 고무
      float br=vRd.w; float w1=exp(-pow(abs(dl)-.78,2.)*4.2), w2=exp(-dl*dl*${oval ? '.10' : '.24'}); float st_=.55+.6*vn_(vec2(lat*7.,s*.045))*vn_(vec2(lat*17.+3.,s*.11)+4.)*1.7;
      rub_=clamp((w1*.55+w2*.55)*(.55+.75*br)*st_,0.,1.);
      // 급제동 자국
      for(int k=0;k<3;k++){ float fk=float(k), q=s/31.+fk*.37, c=floor(q), u=fract(q), h=hs_(vec2(c,fk*7.+3.)), h2=hs_(vec2(c,fk*5.+11.)); if(h2>.35+.5*br) continue; float o=(h-.5)*(2.6+3.*(1.-br))+(u-.5)*(h2-.5)*1.4; float a=smoothstep(.04+.2*h,.16+.25*h,u)*smoothstep(.98,.72,u); rub_=max(rub_,a*ln_(abs(dl-o)-.79,.115)*(.45+.45*h2)); }
      diffuseColor.rgb*=1.-rub_*.52;
      // 가장자리의 먼지와 고무 부스러기
      float ed=smoothstep(2.6,.0,e-abs(lat)), du=ed*(.10+.38*vn_(vec2(lat*1.7,s*.21))*vn_(vWPos.xz*.9)); diffuseColor.rgb=mix(diffuseColor.rgb,${f3(dust)}*.36,du);
      float mb=smoothstep(2.4,3.6,abs(dl))*smoothstep(3.4,.4,e-abs(lat))*step(.965,hs_(floor(vWPos.xz*31.)))*smoothstep(20.,6.,dv); diffuseColor.rgb*=1.-.42*mb;
      // 흰 선
      float wear=smoothstep(.18,.42,vn_(vec2(lat*21.,s*1.9))+.24); pnt_=ln_(abs(lat)-(e-.22),${st ? '.06' : '.075'})*mix(1.,wear,nr); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${st ? '.74,.74,.70' : '.70,.70,.68'})*(1.-.5*rub_)*(.82+.18*m_),pnt_); }` + (low ? '' : WET),
    rough: low ? '' : 'roughnessFactor=mix(roughnessFactor,.72,rub_); roughnessFactor=mix(roughnessFactor,.55,pnt_);' + WETR,
    normal: low ? '' : `{ float df_=smoothstep(10.,55.,length(vViewPosition)); normal=normalize(mix(normal,normalize(vNormal),clamp(df_*.85+pnt_*.5+rub_*.3,0.,1.))); }` + WETN,
    end: low ? '' : WETE });
}
let aspT = null;
export function asphaltT() {
  if (aspT) return aspT; const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(11), hc = canvas(S, S), hg = hc.getContext('2d'); g.fillStyle = '#505052'; g.fillRect(0, 0, S, S); hg.fillStyle = '#808080'; hg.fillRect(0, 0, S, S); const n = isLow() ? 9000 : 26000;
  for (let k = 0; k < n; k++) { const x = r() * S, y = r() * S, z = 0.6 + r() * 1.7, v = 60 + r() * r() * 82, w = (r() - 0.5) * 12, q = 78 + r() * 130; g.fillStyle = `rgb(${v + w},${v},${v - w})`; g.fillRect(x, y, z, z); hg.fillStyle = `rgb(${q},${q},${q})`; hg.fillRect(x, y, z, z); }
  return aspT = { map: keepC(c), normalMap: keepN(hc, 1.5) };
}

// ───────── 연석 ─────────
const KERB = { red: [0xb81c12, 0xe6e4de], blue: [0x144f9c, 0xe6e4de], green: [0x15703f, 0xe6e4de], yellow: [0xd9a514, 0x1b1c1e], orange: [0xd4560f, 0xe6e4de] };
export function kerbMat(k) {
  const [a, b] = (KERB[k] || KERB.red).map(c => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(3)},${q.g.toFixed(3)},${q.b.toFixed(3)})`; });
  return hook(mat({ roughness: 0.62 }), 'kerb' + k + isLow(), { ...RW, pars: RP + LINE + WETP, color: `{ float s=vRd.y, u=vRd.x; float f=fract(s/2.4), aw=max(fwidth(s/2.4),1e-4); float t=clamp((abs(f-.5)-.25)/aw+.5,0.,1.); t=mix(t,.5,clamp(aw*2.-.6,0.,1.)); vec3 c=mix(${a},${b},t);
      float m=vn_(vWPos.xz*3.)*.6+vn_(vWPos.xz*.7)*.4; c*=.70+.42*m; float sc=smoothstep(.2,.45,u)*smoothstep(1.05,.7,u); c*=1.-.42*sc*smoothstep(.35,.75,vn_(vec2(u*9.,s*.16))); float ch=smoothstep(.62,.8,vn_(vWPos.xz*2.1+9.)); c=mix(c,vec3(.20,.195,.185),ch*.4); float rg=.5+.5*sin(s*20.944); c*=1.-.16*rg*smoothstep(50.,10.,length(vWPos-cameraPosition)); diffuseColor.rgb=c; }` + (isLow() ? '' : WET), rough: isLow() ? '' : WETR,
    normal: isLow() ? '' : `{ float am=.42*smoothstep(46.,8.,length(vViewPosition)); vec3 td=normalize(dFdx(vViewPosition)*dFdy(vRd.y)-dFdy(vViewPosition)*dFdx(vRd.y)); vec3 tg=cross(normalize(vNormal),normalize(cross(normalize(vNormal),dFdx(vViewPosition)*dFdx(vRd.y)+dFdy(vViewPosition)*dFdy(vRd.y)))); normal=normalize(normal+tg*cos(vRd.y*20.944)*am); void(td); }`.replace('void(td);', '') });
}

// ───────── 지면 (잔디·흙·모래·눈·바위) ─────────
// dry: 마른 풀 색, rock: 바위 색, mow: 깎은 줄무늬
export function groundSurface(kind, o = {}) {
  const low = isLow(), T = TEX[kind === 'snow' ? 'snow' : kind === 'sand' ? 'sand' : kind === 'dirt' ? 'dirt' : kind === 'gravel' ? 'gravel' : kind === 'conc' ? 'conc' : 'grass'](), R = TEX.rock(), v3 = c => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(3)},${q.g.toFixed(3)},${q.b.toFixed(3)})`; };
  const verge = !!o.verge, gr = !['snow', 'sand', 'dirt', 'gravel', 'conc'].includes(kind), m = mat({ ...T, vertexColors: true, roughness: kind === 'snow' ? 0.8 : 0.95, ...N2(o.n ?? (gr ? 0.8 : 1)) });
  return hook(m, ['gd', kind, verge, o.key || '', o.mow ? 1 : 0, o.rk ? 1 : 0, low].join('_'), {
    ...(verge ? RW : {}), pars: (verge ? RP + LINE : '') + WETP + '\nuniform sampler2D uMap2; float wk_=0.;' + (low ? '' : 'uniform sampler2D uNor2; vec2 ru2_;'),
    color: `{ vec2 g=vWPos.xz; float dv=length(vWPos-cameraPosition); float m1=vn_(g*.011), m2=vn_(g*.047+7.), m3=vn_(g*.23+3.), m4=vn_(g*1.1);
      ${kind === 'gravel' ? '' : 'vec3 far_=texture2D(map,vMapUv*.17).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,far_*vColor,.38);'}
      ${gr ? `diffuseColor.rgb*=.62+.72*(m1*.38+m2*.30+m3*.20+m4*.12); diffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.5,.45,.05))*${v3(o.dry ?? 0xd8c07a)}*2.1,smoothstep(.50,.80,m2*.55+m1*.45)*${(o.dryK ?? 0.55).toFixed(2)});` : `diffuseColor.rgb*=.80+.40*(m1*.35+m2*.3+m3*.2+m4*.15);`}
      ${verge ? `float al=abs(vRd.x)-vRd.z, s=vRd.y; ${o.mow ? `float mb=smoothstep(-.12,.12,sin(s*.349+floor((al+.5)/2.2)*3.1416)); diffuseColor.rgb*=mix(.86,1.10,mb);` : ''} ${gr ? `float dt=smoothstep(1.5+m4*1.2,.05,al)*(.45+.55*m3); vec3 dc=vec3(.21,.165,.115)*(.7+.6*m4); diffuseColor.rgb=mix(diffuseColor.rgb,dc,dt*.75);
          float tk=(exp(-pow((al-1.3-m2*1.5)*5.,2.))+exp(-pow((al-2.9-m2*1.5)*5.,2.)))*smoothstep(.55,.8,vn_(vec2(s*.018,vRd.x>0.?1.:9.))); diffuseColor.rgb=mix(diffuseColor.rgb,dc*.8,tk*.6);` : ''} ${kind === 'gravel' ? `float rk_=.5+.5*sin(al*8.4+sin(s*.05)*1.5+m3); diffuseColor.rgb*=mix(1.,.84+.24*rk_,smoothstep(70.,12.,dv)); diffuseColor.rgb*=.80+.28*vn_(vec2(s*.11,al*.5));` : ''}` : ''}
      ${o.rk ? `vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); wk_=smoothstep(${(o.r0 ?? 0.16).toFixed(3)},${(o.r1 ?? 0.34).toFixed(3)},1.-wn.y+(m3-.5)*.16); vec2 rv=(abs(wn.x)>abs(wn.z)?vWPos.zy:vWPos.xy)*.09; vec3 rc=mix(texture2D(uMap2,rv).rgb,texture2D(uMap2,rv*.21).rgb,.45); diffuseColor.rgb=mix(diffuseColor.rgb,rc*${v3(o.rock ?? 0xb9ab98)}*(.7+.6*m2),wk_); ${low ? '' : 'ru2_=rv;'}` : (low ? '' : 'ru2_=vec2(0.);')}
      ${o.extra || ''} }` + (low || kind === 'snow' ? '' : WET),
    rough: low || kind === 'snow' ? '' : `roughnessFactor=mix(roughnessFactor,mix(.6,.12,pud_),uWet);`,
    normal: low ? '' : `{ ${o.rk ? 'vec3 n2=texture2D(uNor2,ru2_).xyz*2.-1.; n2.xy*=1.3; vec3 up_=normalize(vNormal), t1_=normalize(cross(up_,vec3(.31,.22,.92))), t2_=cross(up_,t1_); normal=normalize(mix(normal,normalize(t1_*n2.x+t2_*n2.y+up_*n2.z),wk_));' : ''} float df_=smoothstep(14.,90.,length(vViewPosition)); normal=normalize(mix(normal,normalize(vNormal),df_*${gr ? '.8' : '.6'})); }`,
    end: low || !gr ? '' : `reflectedLight.indirectSpecular*=.45;`,
  }, { uMap2: { value: R.map }, uNor2: { value: R.normalMap } });
}

// ───────── 벽 ─────────
// 정점 속성 rw = (단면을 따라간 길이, 거리, 높이, 종류)
export function wallMat(kind, o = {}) {
  const low = isLow(), T = kind === 'stone' ? TEX.stone() : kind === 'armco' ? {} : kind === 'snow' ? TEX.snow() : kind === 'sand' ? TEX.sand() : TEX.conc();
  const metal = kind === 'armco', m = mat({ ...T, vertexColors: true, roughness: metal ? 0.5 : kind === 'safer' ? 0.5 : 0.85, metalness: metal ? 0.65 : 0, side: THREE.DoubleSide, ...N2(kind === 'stone' ? 1.2 : 0.8) });
  const C = {
    conc: `float pn=abs(fract(s/4.)-.5)*4.; float jt=1.-smoothstep(.012,.035,2.-pn); diffuseColor.rgb*=1.-.6*jt; diffuseColor.rgb*=.78+.4*m; float dr=smoothstep(.45,.85,vn_(vec2(s*2.2,1.)))*smoothstep(1.,.1,h)*.34; diffuseColor.rgb*=1.-dr; diffuseColor.rgb*=.62+.38*smoothstep(-.05,.32,h);
      float sc=smoothstep(.60,.78,vn_(vec2(s*.13,h*9.+3.)))*smoothstep(.16,.28,h)*smoothstep(.86,.6,h); diffuseColor.rgb*=1.-.62*sc;`,
    armco: `diffuseColor.rgb*=.80+.34*m; float jt=ln_(abs(fract(s/4.)-.5)*4.-2.,.03); diffuseColor.rgb*=1.-.4*jt; float ru=smoothstep(.66,.86,vn_(vec2(s*.9,h*6.))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.12,.06),ru*.35); float sc=smoothstep(.70,.84,vn_(vec2(s*.17,h*5.+8.))); diffuseColor.rgb*=1.-.5*sc;`,
    safer: `diffuseColor.rgb*=.86+.24*m; float jt=1.-smoothstep(.01,.03,3.-abs(fract(s/6.)-.5)*6.); diffuseColor.rgb*=1.-.45*jt; float sc=smoothstep(.40,.70,vn_(vec2(s*.05,h*13.)))*smoothstep(.12,.3,h)*smoothstep(.92,.55,h)*vRd.w; diffuseColor.rgb*=1.-.72*sc;`,
    stone: `diffuseColor.rgb*=.7+.5*m; float ms=smoothstep(.55,.8,vn_(vWPos.xz*.7+h*2.)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.80,.38),ms*.6); diffuseColor.rgb*=.55+.45*smoothstep(-.1,.4,h);`,
    snow: `diffuseColor.rgb*=.86+.22*m; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.70,.68,.66),smoothstep(.55,.0,h)*smoothstep(.35,.7,vn_(vec2(s*.6,h*4.)))*.7);`,
    sand: `diffuseColor.rgb*=.72+.5*m; diffuseColor.rgb*=.72+.28*smoothstep(-.1,.5,h);`,
  }[kind];
  return hook(m, 'wall' + kind + low, { ...RW, pars: RP + LINE + WETP, color: `{ float s=vRd.y, h=vRd.z; float m=vn_(vWPos.xz*.9+h*3.)*.5+vn_(vec2(s*.21,h*.8))*.5; ${C} }` + (low || kind === 'snow' ? '' : `diffuseColor.rgb*=mix(1.,.72,uWet);`), rough: low || kind === 'snow' ? '' : 'roughnessFactor=mix(roughnessFactor,.35,uWet*.8);' });
}
// 타이어 방호벽: 쌓은 타이어의 단면을 텍스처로
export function tyreTex() {
  return once('tyre', () => {
    const c = canvas(256, 256), g = c.getContext('2d'), hc = canvas(256, 256), h = hc.getContext('2d'); g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, 256, 256); h.fillStyle = '#000'; h.fillRect(0, 0, 256, 256); const r = rng(4);
    for (let x = 0; x < 2; x++) for (let y = 0; y < 5; y++) { // 가로 2묶음, 세로 5단
      const X = x * 128, Y = y * 51.2, v = 26 + r() * 14; for (let i = 0; i < 128; i++) { const u = (i / 127 - 0.5) * 2, k = Math.sqrt(Math.max(0, 1 - u * u)), a = v * (0.35 + 0.95 * k), q = 235 * k; g.fillStyle = `rgb(${a},${a},${a + 1})`; g.fillRect(X + i, Y + 3, 1.2, 45); h.fillStyle = `rgb(${q},${q},${q})`; h.fillRect(X + i, Y + 4, 1.2, 43); }
      for (let i = 0; i < 15; i++) { const u = (i + 0.5) / 15 * 2 - 1, px = X + 64 + Math.sin(u * 1.45) * 62; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(px, Y + 8, 2.4, 34); h.fillStyle = 'rgba(0,0,0,.4)'; h.fillRect(px, Y + 8, 2.4, 34); }
      const gr = g.createLinearGradient(0, Y, 0, Y + 51); gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.16, 'rgba(120,120,125,.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.8)'); g.fillStyle = gr; g.fillRect(X, Y, 128, 51.2);
    }
    return { map: keepC(c), normalMap: isLow() ? null : keepN(hc, 1.6) };
  });
}

// ───────── 물 ─────────
export function waterMat(o = {}) {
  const c = o.color ?? 0x0a3440;
  return hook(mat({ color: c, roughness: 0.08, metalness: 0, envMapIntensity: 1.25 }), 'water' + (o.calm ? 1 : 0) + isLow(), { pars: NOISE + '\nuniform float uTime;',
    color: isLow() ? '' : `{ float sw=vn_(vWPos.xz*.012+uTime*.01); diffuseColor.rgb*=.75+.6*sw; }`,
    normal: isLow() ? '' : `{ vec2 p_=vWPos.xz; float t_=uTime; vec2 e_=vec2(.35,0.);
#define SW(q) (${o.calm ? 'vn_((q)*.35+t_*.22)*.30+vn_((q)*1.4-t_*.45)*.10' : 'vn_((q)*.045+t_*vec2(.10,.05))*1.8+vn_((q)*.16-t_*vec2(.16,.1))*.55+vn_((q)*.6+t_*.35)*.12'})
      float h0_=SW(p_); vec3 nn_=normalize(vec3(h0_-SW(p_+e_.xy),.9,h0_-SW(p_+e_.yx))); float fd_=exp(-length(vViewPosition)*${o.calm ? '.004' : '.0016'}); normal=normalize((viewMatrix*vec4(mix(vec3(0.,1.,0.),nn_,fd_),0.)).xyz); }` });
}

// ───────── 글자·그림 ─────────
// 가상의 후원사 (실제 상표 아님)
const ADS = [['한들타이어', '#f2c31b', '#111'], ['가람에너지', '#0b5fb8', '#fff'], ['누리오일', '#c8231d', '#fff'], ['MIRAE LUBE', '#111', '#f5f5f5'], ['솔빛은행', '#0f7a4d', '#fff'], ['별하 커피', '#f4efe4', '#4a2b18'], ['REAL DRIVE', '#fff', '#c8231d'], ['온새미 정비', '#2b2f36', '#ffcf33'],
  ['다온 배터리', '#13b5a6', '#06231f'], ['도담 브레이크', '#e9500e', '#fff'], ['BYEOL AERO', '#1c2440', '#8fd0ff'], ['해솔 음료', '#7ac143', '#fff'], ['라온통신', '#5b2c86', '#fff'], ['HANGANG WHEELS', '#d7dade', '#1a1c20'], ['미르보험', '#003f7d', '#f7d046'], ['아라해운', '#e6f1f7', '#0c4f79']];
export function adTex() {
  return once('ads', () => {
    const k = isLow() ? 0.5 : 1, c = canvas(2048 * k, 1024 * k), g = c.getContext('2d'); g.scale(k, k);
    ADS.forEach(([t, bg, fg], i) => { const x = (i % 4) * 512, y = (i >> 2) * 256; g.fillStyle = bg; g.fillRect(x, y, 512, 256); g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); g.fillStyle = fg; g.globalAlpha = 0.14; if (i % 3 === 0) { g.beginPath(); g.moveTo(x, y + 256); g.lineTo(x + 170, y); g.lineTo(x + 250, y); g.lineTo(x + 80, y + 256); g.fill(); } else if (i % 3 === 1) { g.beginPath(); g.arc(x + 470, y + 128, 150, 0, 7); g.fill(); } else for (let q = 0; q < 4; q++) g.fillRect(x, y + 178 + q * 20, 512, 9); g.globalAlpha = 1; g.font = `900 ${/[A-Z]/.test(t) ? 66 : 92}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 256, y + 132, 470); g.fillRect(x, y + 238, 512, 18); g.restore(); });
    const t = toTex(c, false); t.userData.keep = true; return t;
  });
}
export const adUV = i => { const q = ((i % 16) + 16) % 16, u = (q % 4) / 4, v = 1 - ((q >> 2) + 1) / 4; return [u, v, u + 0.25, v + 0.25]; };
// 관중 (투명한 곳은 좌석)
export function crowdTex() {
  return once('crowd', () => {
    const c = canvas(1024, 512), g = c.getContext('2d'), r = rng(9); g.clearRect(0, 0, 1024, 512); const C = ['#d9d9d6', '#c33a2f', '#2f5fae', '#e2b52a', '#1f2226', '#3d8a55', '#e9e4da', '#7b3f8c', '#ef7f2c', '#8fc1e3', '#444b54', '#f2f2ef'], SK = ['#e8c3a0', '#d6a883', '#f0cdb0'], HR = ['#1c1714', '#2a2320', '#3b2c22', '#6b4a2f'];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 34; x++) {
      if (r() < 0.12) continue; const px = x * 30.1 + 15 + r() * 6 - 3, py = y * 128 + 126, s = 0.88 + r() * 0.2, top = r.pick(C), up = r() < 0.2; g.save(); g.translate(px, py); g.scale(s, s);
      g.fillStyle = top; g.beginPath(); g.ellipse(0, -28, 12, 26, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(6, -24, 6, 24, 0, 0, 7); g.fill();
      if (up) { g.strokeStyle = top; g.lineWidth = 7; g.lineCap = 'round'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(q * 10, -44); g.lineTo(q * 15, -84); g.stroke(); g.fillStyle = r.pick(SK); g.beginPath(); g.arc(q * 15, -89, 4.6, 0, 7); g.fill(); } }
      g.fillStyle = r.pick(SK); g.beginPath(); g.ellipse(0, -64, 8.4, 10, 0, 0, 7); g.fill(); g.fillStyle = r() < 0.3 ? r.pick(C) : r.pick(HR); g.beginPath(); g.ellipse(0, -69, 9.2, 7.4, 0, Math.PI, 7 + 2.6); g.fill(); g.restore();
    }
    const im = g.getImageData(0, 0, 1024, 512), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 70; d[i + 1] = 72; d[i + 2] = 78; } g.putImageData(im, 0, 0); const t = toTex(c); t.userData.keep = true; return t;
  });
}
export const crowdMat = () => hook(mat({ map: crowdTex(), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 }), 'crowd' + isLow(), { pars: NOISE + '\nuniform float uTime;', color: `{ vec2 u=vMapUv; float id=floor(u.x*34.)+floor(u.y*4.)*37.; float a=hs_(vec2(id,3.)); float j=abs(sin(uTime*(3.+3.*a)+a*30.))*step(.45,hs_(vec2(id,floor(uTime*.12+a*7.)))); vec2 v=vec2(u.x,u.y-j*.022); if(floor(v.y*4.)==floor(u.y*4.)){ vec4 t=texture2D(map,v); diffuseColor=vec4(t.rgb*vColor,t.a); } }` });
export function fenceTex() { return once('fence', () => { const c = canvas(128, 128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(178,184,188,1)'; g.lineWidth = 3; g.beginPath(); for (let k = -128; k <= 128; k += 32) { g.moveTo(k, 0); g.lineTo(k + 128, 128); g.moveTo(k + 128, 0); g.lineTo(k, 128); } g.stroke(); const im = g.getImageData(0, 0, 128, 128), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = 178; d[i + 1] = 184; d[i + 2] = 188; } g.putImageData(im, 0, 0); const t = toTex(c); t.userData.keep = true; return t; }); }
// 글자판: 줄마다 {t, bg, fg}. 세로로 쌓은 한 장의 텍스처를 돌려준다
export function signTex(list, w = 256, h = 128) { const c = canvas(w, h * list.length), g = c.getContext('2d'); list.forEach((q, i) => { const y = i * h; g.fillStyle = q.bg || '#fff'; g.fillRect(0, y, w, h); g.fillStyle = q.fg || '#111'; if (q.draw) { g.save(); g.translate(0, y); q.draw(g, w, h); g.restore(); } else { g.font = `900 ${Math.round(h * (q.k || 0.62))}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q.t, w / 2, y + h * 0.54, w * 0.92); } }); return toTex(c, false); }
