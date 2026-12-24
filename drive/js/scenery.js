// 도시·서킷 공용 재질: 아스팔트, 젖은 바닥, 가로등 빛 지도
import * as THREE from '../lib/three.module.min.js';
import { rng, clamp } from './util.js';
import { canvas, toTex, ANISO } from './textures.js';
import { mat, hook, glowMat, isLow } from './gfx.js';

// 높이(밝기) 캔버스 → 법선맵
export function normalFrom(c, k = 2) {
  const w = c.width, h = c.height, s = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, o = canvas(w, h), g = o.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const H = (x, y) => { const i = (((y + h) % h) * w + ((x + w) % w)) * 4; return (s[i] + s[i + 1] + s[i + 2]) / 765; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * k, ny = (H(x, y + 1) - H(x, y - 1)) * k, l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d[i] = (nx * l * 0.5 + 0.5) * 255; d[i + 1] = (ny * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(o); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
}

// 골재가 보이는 아스팔트
let aspCache = null;
export function asphalt() {
  if (aspCache) return aspCache;
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(11), hc = canvas(S, S), hg = hc.getContext('2d');
  g.fillStyle = '#4b4b4d'; g.fillRect(0, 0, S, S); hg.fillStyle = '#777'; hg.fillRect(0, 0, S, S);
  for (let k = 0; k < 26000; k++) {
    const x = r() * S, y = r() * S, z = 0.5 + r() * 1.5, v = 52 + r() * 62, w = (r() - 0.5) * 10;
    g.fillStyle = `rgb(${v + w},${v},${v - w})`; g.fillRect(x, y, z, z); const q = 70 + r() * 170; hg.fillStyle = `rgb(${q},${q},${q})`; hg.fillRect(x, y, z, z);
  }
  return aspCache = { map: toTex(c), normalMap: normalFrom(hc, 1.6) };
}
// 노이즈는 작은 텍스처 한 번 읽기로 끝낸다 (멀리서는 밉맵 덕에 저절로 잔잔해진다)
export const NOISE = `
float hs_(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn_(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return texture2D(uNz,(i+f+.5)*.00390625).r; }`;
export const WET = `
  if(uWet>0.){ float n_=vn_(vWPos.xz*.16)*.65+vn_(vWPos.xz*.55+9.)*.35; pud_=smoothstep(.46,.66,n_)*uWet; diffuseColor.rgb*=mix(1.,.5,uWet); }`;
export const WETR = `roughnessFactor=mix(roughnessFactor,mix(.34,.045,pud_),uWet);`;
export const WETE = `
  if(uReflOn>.5&&uWet>0.){ vec4 rc_=uReflMat*vec4(vWPos,1.); vec2 ru_=rc_.xy/rc_.w*.5+.5; vec3 vv_=normalize(vViewPosition); float nv_=clamp(dot(normalize(vNormal),vv_),0.,1.);
   ru_+=(normal.xy-normalize(vNormal).xy)*mix(.10,.012,pud_); float fr_=.03+.97*pow(1.-nv_,5.); vec3 rr_=textureLod(uRefl,ru_,mix(3.4,.0,pud_)).rgb;
   reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rr_*fr_*1.25,mix(.75,1.,pud_)*uWet); }`;
export const WETP = NOISE + `
float pud_=0.; uniform float uWet; uniform float uDrops; uniform float uTime; uniform sampler2D uRefl; uniform mat4 uReflMat; uniform float uReflOn;
vec2 rip_(vec2 p){ vec2 n=vec2(0.); for(int i=0;i<3;i++){ float fi=float(i); vec2 q=p*(2.3+fi*.9)+fi*7.7, c=floor(q), f=q-c-.5; float h=hs_(c+fi*3.), t=fract(uTime*(1.3+h*.6)+h*9.); vec2 d=f-(vec2(hs_(c+5.),hs_(c+11.))-.5)*.4; float r=length(d), b=r-t*.40; n+=d/max(r,.02)*sin(b*60.)*smoothstep(.07,.0,abs(b))*(1.-t); } return n; }`;
// 물웅덩이는 노면 요철을 덮고, 비가 오면 동심원이 퍼진다
export const WETN = `if(uWet>0.){ normal=normalize(mix(normal,normalize(vNormal),pud_*.93)); float rd_=length(vViewPosition); if(uDrops>0.&&rd_<34.){ vec2 rp_=rip_(vWPos.xz); normal=normalize(normal+(viewMatrix*vec4(rp_.x,0.,rp_.y,0.)).xyz*.30*uDrops*(.3+.7*pud_)*smoothstep(34.,8.,rd_)); } }`;
// 눈이 쌓이는 날: 위를 보는 면이 하얗게
export const SNOWP = '\nuniform float uSnow;', snowC = (k = 1, cut = '0.') => `if(uSnow>0.){ vec3 wn9_=inverseTransformDirection(normalize(vNormal),viewMatrix); float sn9_=smoothstep(.32,.72,wn9_.y+(vn_(vWPos.xz*.8)-.5)*.55)*uSnow*${k.toFixed(2)}*(1.-${cut}); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90)*(.9+.2*vn_(vWPos.xz*.4)),sn9_); }`;

// 노면. lane: 차로 바퀴 자국 계산 셰이더 (float trk_ = 0~1)
export function roadMat(key, lane = 'float trk_=0.;', o = {}) {
  const m = mat({ ...asphalt(), vertexColors: true, roughness: 0.86, normalScale: new THREE.Vector2(0.55, 0.55), ...o });
  return hook(m, 'road' + key + isLow(), {
    pars: WETP + SNOWP,
    color: `{ ${lane} float a_=vn_(vWPos.xz*.07)*.5+vn_(vWPos.xz*.31)*.3+vn_(vWPos.xz*1.7)*.2; diffuseColor.rgb*=.72+.52*a_; diffuseColor.rgb*=1.-trk_*.24;
      vec2 pc_=floor(vWPos.xz/vec2(9.,11.)); vec2 pf_=fract(vWPos.xz/vec2(9.,11.)); float ph_=hs_(pc_); if(ph_>.86&&pf_.x>.2&&pf_.x<.6&&pf_.y>.15&&pf_.y<.7) diffuseColor.rgb*=.74; ${snowC(0.92, 'trk_*.85')} }` + (isLow() ? '' : WET),
    rough: isLow() ? '' : WETR,
    normal: isLow() ? '' : `float df_=smoothstep(12.,60.,length(vViewPosition)); normal=normalize(mix(normal,normalize(vNormal),df_*.8));` + WETN,
    end: isLow() ? '' : WETE,
  });
}
// 젖으면 어둡고 반들거리는 일반 바닥
export function groundMat(key, o) {
  const m = mat({ vertexColors: true, ...o });
  if (isLow()) return hook(m, 'grL' + key, { pars: NOISE + SNOWP, color: snowC() });
  return hook(m, 'gr' + key + (o.normalMap ? 1 : 0), { pars: WETP + SNOWP, color: `{ float a_=vn_(vWPos.xz*.09)*.6+vn_(vWPos.xz*.6)*.4; diffuseColor.rgb*=.8+.4*a_; ${snowC()} }` + WET, rough: `roughnessFactor=mix(roughnessFactor,mix(.45,.12,pud_),uWet);` });
}

// ───────── 가로등 불빛 ─────────
let dotT = null;
export function dotTex() { if (dotT) return dotT; const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,.6)'); gr.addColorStop(0.4, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return dotT = toTex(c, false); }
// pts: [{x,y,z,c:[r,g,b],s}]
export function glows(scene, pts, size = 3) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => [p.x, p.y, p.z]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(pts.flatMap(p => p.c), 3));
  const o = new THREE.Points(g, glowMat({ size, map: dotTex(), vertexColors: true, sizeAttenuation: true }, THREE.PointsMaterial)); o.name = 'glow'; scene.add(o); return o;
}
// lights: [{x,z,c:[r,g,b],r}] → 위에서 본 조도 텍스처
export function lampMap(lights, cx, cz, size, n = 1024) {
  const a = new Uint16Array(n * n * 4), f = new Float32Array(n * n * 3), px = size / n, x0 = cx - size / 2, z0 = cz - size / 2;
  for (const L of lights) {
    const R = L.r * 2.6, i0 = Math.max(0, Math.floor((L.x - R - x0) / px)), i1 = Math.min(n - 1, Math.ceil((L.x + R - x0) / px)), j0 = Math.max(0, Math.floor((L.z - R - z0) / px)), j1 = Math.min(n - 1, Math.ceil((L.z + R - z0) / px)), h2 = L.r * L.r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * px - L.x, dz = z0 + (j + 0.5) * px - L.z, d2 = dx * dx + dz * dz, e = Math.pow(1 / (1 + d2 / h2), 2) * clamp(1.6 - Math.sqrt(d2) / R * 1.6, 0, 1); if (e < 0.002) continue;
      const o = (j * n + i) * 3; f[o] += L.c[0] * e; f[o + 1] += L.c[1] * e; f[o + 2] += L.c[2] * e;
    }
  }
  const H = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n * n; i++) { a[i * 4] = H(f[i * 3]); a[i * 4 + 1] = H(f[i * 3 + 1]); a[i * 4 + 2] = H(f[i * 3 + 2]); a[i * 4 + 3] = 15360; }
  const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { tex: t, xf: new THREE.Vector4(1 / size, 1 / size, -x0 / size, -z0 / size) };
}
