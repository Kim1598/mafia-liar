// 도시·서킷 공용 재질과 자연물: 아스팔트, 유리창/불빛, 상점 내부, 나뭇잎 나무, 가로등 빛 지도
import * as THREE from '../lib/three.module.min.js';
import { rng, GeoBuilder, clamp } from './util.js';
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

// ───────── 건물 외벽 ─────────
// 반환: map(색), rmap(R=유리, G=거칠기, B=금속), nmap
export function facade(kind) {
  const S = isLow() ? 512 : 1024, C = S / 4, k = S / 512, mk = () => { const c = canvas(S, S); return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [mc, m] = mk(), [hc, h] = mk(), r = rng(kind.length * 31 + 7);
  const rect = (G, f, x, y, w, hh) => { G.fillStyle = f; G.fillRect(x * k, y * k, w * k, hh * k); };
  const wall = { office: '#c9d0d4', apt: '#f1eee7', house: '#ece4d8', school: '#f0ebe2' }[kind];
  rect(g, wall, 0, 0, 512, 512); rect(m, 'rgb(0,215,0)', 0, 0, 512, 512); rect(h, '#999', 0, 0, 512, 512);
  if (kind === 'house') for (let y = 0; y < 512; y += 8) for (let x = (y / 8 % 2) * 8 - 8; x < 512; x += 16) { const v = 218 + r() * 30; rect(g, `rgb(${v},${v - 8 - r() * 8},${v - 18 - r() * 12})`, x + 0.6, y + 0.6, 14.8, 6.8); rect(h, '#aaa', x + 0.6, y + 0.6, 14.8, 6.8); }
  else for (let i = 0; i < 2600; i++) rect(g, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`, r() * 512, r() * 512, 2 + r() * 20, 1 + r() * 4);
  const win = (x, y, w, hh, fr = 3, cols = 2) => {
    rect(g, '#f7f6f2', x - 5, y - 5, w + 10, hh + 10); rect(h, '#ddd', x - 5, y - 5, w + 10, hh + 10); rect(g, 'rgba(0,0,0,.35)', x - 5, y + hh + 5, w + 10, 3);
    rect(g, '#141c22', x, y, w, hh); rect(h, '#333', x, y, w, hh); rect(m, 'rgb(255,14,40)', x, y, w, hh);
    if (r() < 0.55) { const b = hh * (0.2 + r() * 0.5); rect(g, `rgba(${200 + r() * 40},${195 + r() * 30},${180 + r() * 30},.55)`, x, y, w, b); } // 커튼/블라인드
    for (let i = 1; i < cols; i++) { rect(g, '#e9e8e4', x + w * i / cols - fr / 2, y, fr, hh); rect(m, 'rgb(0,150,0)', x + w * i / cols - fr / 2, y, fr, hh); rect(h, '#ccc', x + w * i / cols - fr / 2, y, fr, hh); }
  };
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const x = bx * 128, y = fy * 128;
    if (kind === 'office') {
      rect(g, '#10202b', x, y, 128, 108); rect(m, 'rgb(255,10,150)', x, y, 128, 108); rect(h, '#444', x, y, 128, 108);
      for (let p = 0; p < 2; p++) { if (r() < 0.4) rect(g, `rgba(190,200,205,${0.15 + r() * 0.25})`, x + p * 64, y, 64, 20 + r() * 60); }
      for (let p = 0; p < 2; p++) { rect(g, '#aeb8be', x + p * 64 - 2, y, 4, 128); rect(m, 'rgb(0,90,200)', x + p * 64 - 2, y, 4, 128); rect(h, '#fff', x + p * 64 - 2, y, 4, 128); }
      rect(g, '#8f9aa1', x, y + 108, 128, 20); rect(m, 'rgb(0,100,170)', x, y + 108, 128, 20); rect(h, '#ddd', x, y + 108, 128, 20); rect(g, 'rgba(0,0,0,.3)', x, y + 106, 128, 3);
    } else if (kind === 'apt') {
      win(x + 12, y + 28, 70, 72, 3, 2); win(x + 94, y + 40, 24, 40, 2, 1);
      rect(g, '#d8d4ca', x, y + 112, 128, 9); rect(h, '#fff', x, y + 112, 128, 9); rect(g, 'rgba(0,0,0,.22)', x, y + 121, 128, 5);
    } else if (kind === 'house') { win(x + 28, y + 30, 72, 64, 4, 2); rect(g, 'rgba(60,40,20,.10)', x + 26, y + 104, 76, 20); }
    else { win(x + 10, y + 26, 108, 72, 4, 3); rect(g, '#c8bfb2', x, y + 114, 128, 14); rect(h, '#eee', x, y + 114, 128, 14); }
  }
  const lin = toTex(mc); lin.colorSpace = THREE.NoColorSpace;
  return { map: toTex(c), rmap: lin, nmap: isLow() ? null : normalFrom(hc, 1.1) };
}
export function facadeMat(kind, lit = 0.42) {
  const f = facade(kind);
  const m = mat({ map: f.map, roughnessMap: f.rmap, metalnessMap: f.rmap, normalMap: f.nmap, roughness: 1, metalness: 1, vertexColors: true, envMapIntensity: 1.1 });
  return hook(m, 'fac' + kind + isLow(), {
    pars: NOISE + (isLow() ? '\nuniform sampler2D uWinM;' : ''),
    color: `{ float y_=vWPos.y; diffuseColor.rgb*=.72+.28*smoothstep(0.,7.,y_); diffuseColor.rgb*=.86+.22*vn_(vec2((vWPos.x+vWPos.z)*.35,y_*.05)); }`,
    emissive: `if(uNight>0.){ float w_=texture2D(${isLow() ? 'uWinM' : 'roughnessMap'},vMapUv).r; vec2 c_=floor(vMapUv*vec2(${kind === 'office' ? 8 : 4}.,4.)); float h_=hs_(c_*1.7+3.1), h2_=hs_(c_*2.9+17.), h3_=hs_(vec2(c_.y*1.31+7.,floor(c_.x/12.)*3.7+floor(vWPos.x*.02)*5.)); vec2 f_=fract(vMapUv*vec2(${kind === 'office' ? 8 : 4}.,4.));
      float on_=step(1.-${lit.toFixed(2)}*min(1.,uNight*2.5)*(${kind === 'office' ? '.28+2.3*step(.80,h3_)' : '.75+.5*h3_'}),h_); vec3 e_=mix(vec3(1.,.62,.32),vec3(.80,.92,1.),step(${kind === 'office' ? '.45' : '.80'},h2_))*(.18+.82*h2_*h2_); float bl_=f_.y>1.-.75*fract(h2_*7.3)*step(.45,fract(h_*13.))?.42:1.;
      totalEmissiveRadiance+=w_*on_*e_*bl_*(.40+.60*f_.y+${kind === 'office' ? '.9*smoothstep(.05,.0,abs(f_.y-.80))' : '.35*smoothstep(.5,.0,length(f_-vec2(.4,.75)))'})*mix(1.6,.36,uNight); }`,
  }, isLow() ? { uWinM: { value: f.rmap } } : {});
}
// 상점 1층: 유리 너머로 실내가 보이는 셰이더 (실내 입체 매핑)
export function shopMat() {
  const m = mat({ color: 0x0c0e10, roughness: 0.07, metalness: 0.1, vertexColors: true });
  return hook(m, 'shop' + isLow(), {
    pars: NOISE,
    emissive: `{ vec3 N_=normalize(cross(dFdx(vWPos),dFdy(vWPos))); if(dot(N_,vWPos-cameraPosition)>0.) N_=-N_; N_=normalize(floor(vec3(N_.x,0.,N_.z)*48.+.5)); vec3 T_=normalize(vec3(-N_.z,0.,N_.x)); vec3 v_=normalize(vWPos-cameraPosition);
      float pu=dot(vWPos,T_), py=vWPos.y-.15; vec3 rd=vec3(dot(v_,T_),v_.y,max(-dot(v_,N_),.02)); vec3 sz=vec3(5.2,3.4,6.); float id=floor(pu/sz.x); vec3 ro=vec3(pu-id*sz.x,clamp(py,0.,3.4),0.);
      float tx=(rd.x>0.?sz.x-ro.x:-ro.x)/(abs(rd.x)<1e-4?1e-4:rd.x), ty=(rd.y>0.?sz.y-ro.y:-ro.y)/(abs(rd.y)<1e-4?1e-4:rd.y), tz=sz.z/rd.z; float t_=min(tx,min(ty,tz)); vec3 p=ro+rd*t_;
      float h_=hs_(vec2(id,floor(vWPos.x/40.)+floor(vWPos.z/40.)*7.)); vec3 wc=mix(vec3(.95,.78,.55),vec3(.80,.90,1.),step(.55,h_)); vec3 c_;
      if(t_==tz){ vec2 q=vec2(p.x*2.2,p.y*2.1); float sh=step(.14,fract(q.y)); vec3 it=.35+.65*vec3(hs_(floor(q*vec2(2.4,1.))*3.7+id*7.),hs_(floor(q*vec2(2.4,1.))*5.1+id*3.),hs_(floor(q*vec2(2.4,1.))*2.3+id*11.)); c_=mix(wc*.35,it*.75,sh*step(p.y,2.6)); }
      else if(t_==ty){ c_=rd.y>0.? wc*(.75+2.6*step(.42,fract(p.z*.5))*step(fract(p.z*.5),.58)) : wc*.34*(.8+.2*step(.5,fract(p.x))); } else c_=wc*(.44+.05*step(.5,fract(p.z*1.1)))*(.6+.4*p.y/3.4);
      c_*=mix(1.,.55,p.z/6.); float open_=step(.16,hs_(vec2(id,h_*31.))); float fm_=step(.05,abs(fract(pu/2.6)-.5)*-1.+.5)*step(.42,py)*step(py,3.3);
      vec3 fr_=vec3(.045)*(1.-fm_); diffuseColor.rgb=mix(vec3(.10),vec3(.012),fm_); totalEmissiveRadiance+=c_*fm_*open_*mix(.55,.62,uNight)*(.25+.75*max(uNight,.35)); }`,
  });
}

// ───────── 나무 (잎 카드) ─────────
let leafT = {};
function leafTex(kind) {
  if (leafT[kind]) return leafT[kind];
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(kind === 'pine' ? 5 : 8);
  const n = kind === 'pine' ? 520 : 640;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * (kind === 'pine' ? 0.62 : 1), l = 0.55 + 0.45 * (i / n) + (r() - 0.5) * 0.2;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${200 * l},${225 * l},${170 * l})`;
    if (kind === 'pine') g.fillRect(-13, -1.6, 26, 3.2); else { g.beginPath(); g.ellipse(0, 0, 7.5 + r() * 4, 3.4 + r() * 2, 0, 0, 6.283); g.fill(); }
    g.restore();
  }
  // 투명부 색을 잎 색으로 채워 테두리 검은 선 방지
  const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 150; d[i + 1] = 170; d[i + 2] = 120; } g.putImageData(im, 0, 0);
  const t = toTex(c, false); return leafT[kind] = t;
}
function canopy(kind, n) {
  const r = rng(kind === 'pine' ? 21 : 33), pos = [], nor = [], uv = [], col = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    let x, y, z, s;
    const a = i * 2.39996, f = (i + 0.5) / n;
    if (kind === 'pine') { const h = 1.2 + f * 6.6, rad = (1 - f) * 1.75 + 0.1; x = Math.cos(a) * rad * 0.75; z = Math.sin(a) * rad * 0.75; y = h; s = 0.75 + (1 - f) * 1.35; e.set(-0.9 + (r() - 0.5) * 0.6, a + Math.PI / 2, (r() - 0.5) * 0.4, 'YXZ'); }
    else { const u = 1 - 2 * f, rr = Math.sqrt(1 - u * u), k = 0.62 + r() * 0.38; const lump = 0.86 + 0.22 * Math.sin(a * 3 + u * 5) + 0.12 * Math.sin(a * 5 - u * 9); x = Math.cos(a) * rr * 1.85 * k * lump; y = 4.7 + u * 1.75 * k * lump; z = Math.sin(a) * rr * 1.85 * k * lump; s = 0.95 + r() * 0.65; e.set(r() * 6.28, r() * 6.28, 0); }
    q.setFromEuler(e); const b = pos.length / 3; const cy = kind === 'pine' ? y - 1 : 4.3;
    const ao = kind === 'pine' ? 0.55 + 0.45 * f : clamp(0.45 + (y - 3.0) / 5, 0.4, 1);
    for (const [px, py] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(px * s, py * s, 0).applyQuaternion(q); v.x += x; v.y += y; v.z += z; pos.push(v.x, v.y, v.z);
      const l = Math.hypot(v.x, v.y - cy, v.z) || 1; nor.push(v.x / l, (v.y - cy) / l * 0.8 + 0.25, v.z / l); uv.push(px * 0.5 + 0.5, py * 0.5 + 0.5); const t = ao * (0.85 + r() * 0.3); col.push(t, t, t);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
// list: [{x,y,z,s,k}] k: 0 활엽 1 침엽
export function trees(scene, list, quality, seed = 1, palette = [0x5f7f35, 0x6d8c3c, 0x527030, 0x7d9440, 0x486a34], cell = 120) {
  const r = rng(seed), out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(), col = new THREE.Color();
  for (const kind of ['broad', 'pine']) {
    const L = list.filter(t => (t.k ? 'pine' : 'broad') === kind); if (!L.length) continue;
    const n = quality === 'high' ? 60 : quality === 'mid' ? 36 : 18;
    const lm = mat({ map: leafTex(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75, envMapIntensity: 0.8 });
    lm.shadowSide = THREE.DoubleSide;
    hook(lm, 'leaf' + isLow(), { normal: 'normal=normalize(vNormal);', pars: 'uniform float uTime;', vpars: 'uniform float uTime;',
      vbegin: '#ifdef USE_INSTANCING\n { float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.9; transformed.xz+=vec2(sin(uTime*1.3+ph+position.y),cos(uTime*1.1+ph))*.035*max(position.y-1.5,0.)*.4; }\n#endif',
      end: '#if NUM_DIR_LIGHTS > 0\n { float bk_=max(dot(-normalize(vNormal),directionalLights[0].direction),0.); float sh2_=1.;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1\n if(receiveShadow) sh2_=sunShadow();\n#endif\n reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.15,1.1,.45)*directionalLights[0].color*bk_*sh2_*.16; }\n#endif' });
    const tb = new GeoBuilder(), hi = quality === 'high', cy = (rt, rb, h, n, o) => tb.add(new THREE.CylinderGeometry(rt, rb, h, n, 1, true), { ...o, color: kind === 'pine' ? 0x4a3a2c : 0x55483b });
    if (kind === 'pine') cy(0.05, 0.17, 6.5, 5, { y: 3.2 });
    else { cy(0.10, 0.19, 3.2, hi ? 8 : 5, { y: 1.6 }); for (let k = 0; k < (hi ? 4 : 3); k++) cy(0.035, 0.08, 2.0, hi ? 5 : 3, { x: Math.cos(k * 1.7) * 0.5, y: 3.7, z: Math.sin(k * 1.7) * 0.5, rz: -Math.cos(k * 1.7) * 0.55, rx: Math.sin(k * 1.7) * 0.55 }); }
    const tg = tb.build(), tm = mat({ vertexColors: true, roughness: 0.95 }), cg = canopy(kind, n), cells = {};
    // 구역별로 나눠 시야 밖 나무는 그리지 않는다
    for (const t of L) { const k = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell); (cells[k] = cells[k] || []).push(t); }
    for (const A of Object.values(cells)) {
      const T = new THREE.InstancedMesh(tg, tm, A.length), C = new THREE.InstancedMesh(cg, lm, A.length);
      A.forEach((t, i) => {
        e.set(0, r() * 6.28, 0); q.setFromEuler(e); p.set(t.x, t.y || 0, t.z); sv.set(t.s, t.s * r.range(0.9, 1.15), t.s); m.compose(p, q, sv); T.setMatrixAt(i, m); C.setMatrixAt(i, m);
        col.set(kind === 'pine' ? r.pick([0x3f5e30, 0x4a6a36, 0x37542c]) : r.pick(palette)); col.multiplyScalar(0.9 + r() * 0.35); C.setColorAt(i, col);
      });
      T.castShadow = C.castShadow = true; C.receiveShadow = true; T.name = 'trunk'; C.name = 'crown'; T.computeBoundingSphere(); C.computeBoundingSphere();
      scene.add(T, C); out.push(T, C);
    }
  }
  return out;
}

// ───────── 빛 번짐 점 / 빛 지도 ─────────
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
