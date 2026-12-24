// 건물 외벽과 상가: 가까이서는 벽 두께·창틀·커튼·방 안까지 셰이더로 그리고, 멀리서는 텍스처 한 장으로 대신한다
import * as THREE from '../lib/three.module.min.js';
import { rng, clamp } from './util.js';
import { canvas, toTex, FONT, ANISO } from './textures.js';
import { mat, hook, isLow } from './gfx.js';
import { NOISE, SNOWP, normalFrom } from './scenery.js';

const X4 = w => [w, w, w, w];
// bay: 칸 폭·층고(m) / dep: 창이 벽에서 들어간 깊이 / win: 네 칸의 창 [x0, y0, x1, y1](칸 왼쪽 아래 기준) / pan: 창짝 수
// room: 방 하나가 차지하는 칸 수 / use: 0 집 1 사무실 2 아파트(난간) / skin: 벽 무늬 / fr: 창틀 색(넷째 값 1이면 건물마다 흑백)
export const WALL = {
  office: { bay: [3.2, 3.8], dep: 0.07, win: X4([0, 0.78, 3.2, 3.8]), pan: 2, room: 4, use: 1, skin: 'plain', wall: '#8d979d', fr: [0.42, 0.45, 0.47, 0], rough: 0.42 },
  apt: { bay: [3.0, 2.9], dep: 0.2, win: [[0.3, 0.3, 3.0, 2.5], [0, 0.3, 2.7, 2.5], [0.95, 1.0, 2.05, 2.35], [0.45, 0.85, 2.6, 2.45]], pan: 2, room: 2, use: 2, skin: 'plain', wall: '#efece5', fr: [0.62, 0.62, 0.6, 0], rough: 0.8 },
  house: { bay: [3.2, 3.1], dep: 0.17, win: [[0.55, 0.92, 2.65, 2.5], [0.55, 0.92, 2.65, 2.5], [1.0, 0.92, 2.2, 2.5], [0.55, 0.92, 2.65, 2.5]], pan: 2, room: 1, use: 0, skin: 'brick', wall: '#e9e2d8', fr: [0.6, 0.6, 0.58, 1], rough: 0.9 },
  tile: { bay: [3.2, 3.1], dep: 0.14, win: [[0.4, 0.9, 3.2, 2.45], [0, 0.9, 3.2, 2.45], [0, 0.9, 3.2, 2.45], [0, 0.9, 2.8, 2.45]], pan: 2, room: 4, use: 1, skin: 'tile', wall: '#e6e5e0', fr: [0.6, 0.6, 0.6, 1], rough: 0.5 },
  panel: { bay: [3.2, 3.1], dep: 0.24, win: X4([0.3, 0.35, 2.9, 2.72]), pan: 2, room: 2, use: 1, skin: 'panel', wall: '#c9c9c6', fr: [0.05, 0.05, 0.055, 0], rough: 0.55 },
  school: { bay: [3.6, 3.6], dep: 0.18, win: X4([0.3, 0.95, 3.3, 2.95]), pan: 3, room: 2, use: 1, skin: 'plain', wall: '#efe9de', fr: [0.6, 0.6, 0.6, 0], rough: 0.85 },
};
// 창이 없는 벽을 만들 때 쓰는 텍스처 좌표(모든 점이 같은 벽 자리)
export const BLANK = { office: [0.125, 0.02], apt: [0.01, 0.04], house: [0.02, 0.05], tile: [0.02, 0.05], panel: [0.01, 0.02], school: [0.01, 0.05] };

const once = {}, keep = (k, f) => once[k] || (once[k] = f());
const dataTex = (a, S, srgb) => { const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.userData.keep = true; return t; };

// 벽 무늬: RG = 요철(법선), B = 밝기. 한 장이 1.28 m
const SKIN = 1 / 1.28;
function skinTex(kind) {
  return keep('sk' + kind, () => {
    const S = 256, c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), hc = canvas(S, S), h = hc.getContext('2d', { willReadFrequently: true }), r = rng(kind.length * 7 + 3);
    const R = (G, v, x, y, w, k) => { G.fillStyle = `rgb(${v},${v},${v})`; for (const ox of [0, -S]) G.fillRect(x + ox, y, w, k); };
    R(g, 150, 0, 0, S, S); R(h, 128, 0, 0, S, S);
    if (kind === 'brick') { R(g, 128, 0, 0, S, S); R(h, 40, 0, 0, S, S); for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) { const w = S / 6, x0 = x * w + (y % 2 ? w / 2 : 0), v = 128 + r() * 62 - (r() < 0.12 ? 46 : 0); R(g, v, x0 + 1, y * 16 + 1.2, w - 2.2, 13.6); R(h, 190 + r() * 50, x0 + 1, y * 16 + 1.2, w - 2.2, 13.6); } }
    else if (kind === 'tile') for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const v = 150 + r() * 24; R(g, 132, x * 64, y * 32, 64, 32); R(h, 132, x * 64, y * 32, 64, 32); R(g, v, x * 64 + 1, y * 32 + 1, 62, 30); R(h, 178 + r() * 10, x * 64 + 1, y * 32 + 1, 62, 30); }
    else if (kind === 'panel') { R(g, 158, 0, 0, S, S); R(h, 200, 0, 0, S, S); R(g, 70, 0, 0, S, 3); R(h, 20, 0, 0, S, 3); R(g, 70, 0, 0, 3, S); R(h, 20, 0, 0, 3, S); }
    for (let i = 0; i < (kind === 'plain' ? 2600 : 900); i++) { const x = r() * S, y = r() * S, w = 1 + r() * 9; g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.07})`; g.fillRect(x, y, w, 1 + r() * 2.4); h.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.10})`; h.fillRect(x, y, w * 0.4, 1); }
    const n = normalFrom(hc, 1.4).image.getContext('2d').getImageData(0, 0, S, S).data, d = g.getImageData(0, 0, S, S).data, a = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, q = (y * S + x) * 4; a[q] = n[i]; a[q + 1] = n[i + 1]; a[q + 2] = d[i]; a[q + 3] = 255; }
    return dataTex(a, S);
  });
}
// 멀리서 보는 외벽: RGB = 색, A = 1 - 유리 × 0.5
function wallTex(kind) {
  const W = WALL[kind], hi = !isLow() && ANISO > 4, S = hi ? 1024 : 512, C = S / 4;
  return keep('wt' + kind + S, () => {
    const c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), mc = canvas(S, S), m = mc.getContext('2d', { willReadFrequently: true }), r = rng(kind.length * 31 + 7), [bw, fh] = W.bay;
    g.fillStyle = W.wall; g.fillRect(0, 0, S, S); m.fillStyle = '#000'; m.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.035})`; g.fillRect(r() * S, r() * S, 2 + r() * S / 16, 1 + r() * 4); }
    for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
      const X = x => (b + x / bw) * C, Y = y => S - (f + y / fh) * C, box = (G, col, x0, y0, x1, y1) => { G.fillStyle = col; G.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1)); };
      if (W.use === 2) { box(g, 'rgba(255,255,255,.55)', 0, 0, bw, 0.2); box(g, 'rgba(0,0,0,.16)', 0, -0.05, bw, 0); } // 바닥판 선
      if (kind === 'school' || kind === 'tile') box(g, 'rgba(0,0,0,.10)', 0, 0.02, bw, 0.1);
      const [x0, y0, x1, y1] = W.win[b], e = 0.05, dk = W.fr[0] < 0.2, wh = dk ? '#2b2c2e' : '#dcdcd8';
      box(g, 'rgba(0,0,0,.30)', x0, y0 - 0.12, x1, y0 - 0.04); box(g, 'rgba(40,30,20,.10)', x0 + 0.05, Math.max(0, y0 - 0.6), x1 - 0.05, y0);
      box(g, wh, x0 - (x0 ? e : 0), y0 - e, x1 + (x1 < bw ? e : 0), y1 + e); box(g, '#141b21', x0, y0, x1, y1); box(m, '#fff', x0, y0, x1, y1);
      const n = W.pan, w = (x1 - x0) / n; // 커튼·블라인드
      const cur = r(), cc = `rgba(${188 + r() * 40},${182 + r() * 34},${168 + r() * 34},.62)`; if (W.use === 1) { if (cur > 0.45) box(g, cc, x0, y1 - (y1 - y0) * r() * 0.7, x1, y1); } else if (cur > 0.28) { const k = cur < 0.72 ? 0.1 + r() * 0.3 : 0.5; box(g, cc, x0, y0, x0 + (x1 - x0) * k, y1); box(g, cc, x1 - (x1 - x0) * k, y0, x1, y1); }
      if (W.use === 2 && y1 - y0 > 1.8) for (let k = 0; k < 5; k++) { box(g, 'rgba(210,210,206,.75)', x0, y0 + 0.1 + k * 0.2, x1, y0 + 0.14 + k * 0.2); }
      box(g, 'rgba(0,0,0,.45)', x0, y1 - 0.12, x1, y1);
      for (let k = 0; k <= n; k++) { const x = clamp(x0 + w * k, x0 + 0.03, x1 - 0.03); box(g, wh, x - 0.03, y0, x + 0.03, y1); box(m, '#000', x - 0.03, y0, x + 0.03, y1); }
      if (kind === 'office') { box(g, '#7d888f', 0, 0, bw, 0.74); box(g, 'rgba(0,0,0,.25)', 0, 0.36, bw, 0.4); }
    }
    const d = g.getImageData(0, 0, S, S).data, q = m.getImageData(0, 0, S, S).data, a = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) { let i = (S - 1 - y) * S * 4, o = y * S * 4; for (let x = 0; x < S; x++, i += 4, o += 4) { a[o] = d[i]; a[o + 1] = d[i + 1]; a[o + 2] = d[i + 2]; a[o + 3] = 255 - (q[i] >> 1); } }
    return dataTex(a, S, true);
  });
}

const V4 = a => new THREE.Vector4(...a);
// 유리에 비치는 맞은편 건물들: 낮은 각도의 반사는 하늘이 아니라 거리 건너편이다
const STREETREFL = (g, h) => `if(${g}>.01){ vec3 V=normalize(vWPos-cameraPosition), rf=reflect(V,normalize(N_+T_*tl_.x+vec3(0.,tl_.y,0.))); float hz=max(dot(rf,N_),.05), yy=vWPos.y+rf.y/hz*22., xx=dot(vWPos,T_)+dot(rf,T_)/hz*22., b_=floor(xx/17.), hb=${h}*(.5+hs_(vec2(b_,3.7))); vec2 w_=fract(vec2(xx*.31,yy*.32)); float k_=smoothstep(hb+1.,hb-1.,yy)*${g}; reflectedLight.indirectSpecular*=mix(vec3(1.),mix(vec3(.42,.38,.33),vec3(.30,.32,.35),hs_(vec2(b_,9.1)))*(w_.x>.25&&w_.x<.75&&w_.y>.3&&w_.y<.8?.45:1.),k_*mix(1.,.6,uNight)); }`;

export function facadeMat(kind, lit = 0.42) {
  const W = WALL[kind], low = isLow(), of = W.use === 1, wc = new THREE.Color(W.wall);
  const m = mat({ map: wallTex(kind), roughness: W.rough, vertexColors: true, envMapIntensity: 1.1 });
  const light = `vec2 cu=vMapUv*4., ci=floor(cu+1e-3), rid=vec2(floor((ci.x+.01)/uWk.x),ci.y); float h1=hs_(rid*1.7+3.1), h2=hs_(rid*2.9+17.), h3=hs_(vec2(ci.y*1.31+7.,floor((ci.x+.01)/12.)*3.7));
    if(uNight>0.){ on_=step(1.-uWk.z*min(1.,uNight*2.5)*(${of ? '.30+2.2*step(.80,h3)' : '.75+.5*h3'}),h1); lc_=mix(vec3(1.,.62,.32),vec3(.80,.92,1.),step(${of ? '.45' : '.80'},h2))*(.22+.78*h2*h2); }`;
  const near = `
    float wd_=length(vViewPosition); nr_=smoothstep(95.,64.,wd_); vec2 aw=fwidth(cu)*uWb.xy;
    if(nr_>0.){
      vec2 m=(cu-ci)*uWb.xy; vec4 rc=uWr[int(mod(ci.x+.5,4.))]; vec3 V=normalize(vWPos-cameraPosition); float dn=max(-dot(V,N_),.06); vec2 sl=vec2(dot(V,T_),V.y)/dn;
      if(m.x>rc.x&&m.x<rc.z&&m.y>rc.y&&m.y<rc.w){
        vec2 sg=step(vec2(0.),sl)*2.-1., tb=(mix(rc.xy,rc.zw,sg*.5+.5)-m)/(sl+sg*1e-4), sz=rc.zw-rc.xy; float g2=0.; vec3 o;
        if(min(tb.x,tb.y)<uWb.z) o=uWc*vColor*(tb.x<tb.y?.46:sl.y>0.?.26:.80);
        else {
          vec2 p=m+sl*uWb.z; float px=(p.x-rc.x)/sz.x*uWb.w, dm=abs(fract(px+.5)-.5)*sz.x/uWb.w, dh=min(p.y-rc.y,rc.w-p.y);
          float f=max(1.-smoothstep(.033-aw.x*.5,.033+aw.x,dm),1.-smoothstep(.045-aw.y*.5,.045+aw.y,dh));
          vec3 ro=vec3(p,0.), rd=vec3(sl,1.), s3=vec3(sg,1.); float rx=-floor(mod(ci.x+.01,uWk.x))*uWb.x;
          vec3 b0=vec3(rx,.02,0.), b1=vec3(rx+uWk.x*uWb.x,uWb.y-.28,${of ? '7.' : '4.4'}), tt=(mix(b0,b1,s3*.5+.5)-ro)/(rd+vec3(sg,0.)*1e-4); float t=min(min(tt.x,tt.y),tt.z), lp=0.; vec3 q=ro+rd*t, wl=mix(vec3(.80,.74,.64),vec3(.70,.73,.76),h2), c=wl*.82;
          if(t==tt.z){ float u=fract((q.x-rx)/uWb.x+h2)*uWb.x; c=wl; if(u>.9&&u<1.8&&q.y<2.05) c=vec3(.34,.24,.17)+.25*h1; if(u>2.1&&u<2.8&&q.y>1.2&&q.y<1.75) c=vec3(.2,.3,.35)+.4*vec3(h1,h2,h3); }
          else if(t==tt.y){ if(rd.y>0.){ c=vec3(.84); lp=${of ? 'step(abs(fract(q.x*.36)-.5),.13)*step(.2,fract(q.z*.55))' : 'step(length(vec2(q.x-(b0.x+b1.x)*.5,q.z-1.9)),.36)'}; } else c=${of ? 'vec3(.30,.31,.33)' : 'vec3(.36,.26,.17)'}; }
          float zf=1.3+h1*1.3; if(zf<t){ vec3 pf=ro+rd*zf; float k=hs_(vec2(floor(pf.x*${of ? '.8' : '1.15'}+h2*7.),rid.y+3.)); if(pf.y<${of ? '1.12*step(.25,k)' : '(.35+.9*k)*step(.35,k)'}){ c=mix(vec3(.30,.26,.22),vec3(.46,.48,.52),k); q=pf; lp=0.; } }
          vec2 pc=p+sl*.13; float qx=(pc.x-rc.x)/sz.x, ch=hs_(vec2(ci.x*1.3+5.,ci.y*2.1+9.)), cv, fd;
          ${of ? 'cv=step(rc.w-pc.y,sz.y*(ch<.45?0.:fract(ch*7.)*.75)); fd=.80+.20*step(.32,fract(pc.y*15.));' : 'cv=ch<.28?0.:step(min(qx,1.-qx),ch<.72?.10+.30*fract(ch*13.):.5); fd=.78+.22*sin(pc.x*36.+2.5*sin(pc.x*7.+ch*20.));'}
          vec3 cc=mix(vec3(.80,.75,.66),mix(vec3(.52,.57,.63),vec3(.70,.55,.50),step(.6,fract(ch*31.))),step(.55,fract(ch*17.)))*fd;
          o=mix(c*exp(-q.z*.62)*.30,cc*.58,cv); inE_=on_*lc_*(mix(c*(.34+.9*exp(-abs(q.z-1.9)*.5)),cc*.62,cv)+lp*(1.-cv)*3.2);
          ${W.use === 2 ? 'if(sz.y>1.8){ float ry=m.y-rc.y-.06, rl=max(step(abs(fract(ry/.19)-.5),.10)*step(ry,1.02),step(abs(ry-1.02),.035))*step(0.,ry); f=max(f,rl*.96); }' : ''}
          vec3 fc=uFr.rgb; if(uFr.a>.5&&hs_(vec2(floor((ci.x+.01)/16.),1.3))>.5) fc=vec3(.045,.043,.04);
          o=mix(o,fc,f); inE_*=1.-f; g2=1.-f; tl_=(vec2(hs_(ci+floor(px)*3.1),hs_(ci*1.3+floor(px)*1.7+4.))-.5)*.02;
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,o,nr_); gz_=mix(gz_,g2,nr_);
      } else gz_*=1.-nr_;
    }`;
  return hook(m, 'fac' + kind + lit + low, {
    vpars: 'varying vec3 vFn;', vert: 'vFn=mat3(modelMatrix)*normal;', pars: NOISE + '\nvarying vec3 vFn; uniform vec4 uWr[4]; uniform vec4 uWb; uniform vec4 uWk; uniform vec3 uWc; uniform vec4 uFr; uniform sampler2D uWd; float gz_=0., on_=0., nr_=0.; vec3 inE_=vec3(0.), lc_=vec3(0.), N_, T_; vec2 tl_=vec2(0.); vec4 dt_;',
    color: `N_=normalize(vFn); T_=vec3(N_.z,0.,-N_.x); { gz_=clamp((1.-diffuseColor.a)*2.04-.02,0.,1.); vec2 pw=vec2(dot(vWPos,T_),vWPos.y); dt_=texture2D(uWd,pw*${SKIN.toFixed(4)}); float y_=vWPos.y; diffuseColor.rgb*=mix((.42+.98*dt_.b)*(.80+.20*smoothstep(0.,5.,y_))*(.84+.26*vn_(vec2(pw.x*.35,y_*.05))),1.,gz_);
      ${light} ${low ? '' : near} }`,
    rough: 'roughnessFactor=mix(roughnessFactor,.055,gz_);',
    normal: low ? '' : 'normal=normalize((viewMatrix*vec4(N_+(1.-gz_)*smoothstep(70.,15.,length(vViewPosition))*(T_*(dt_.r-.5)+vec3(0.,dt_.g-.5,0.))*1.5+gz_*(T_*tl_.x+vec3(0.,tl_.y,0.)),0.)).xyz);',
    phys: 'material.specularColor=mix(material.specularColor,vec3(.10,.11,.12),gz_);',
    emissive: `if(uNight>0.){ vec2 f_=fract(vMapUv*4.); vec3 e_=gz_*on_*lc_*(.40+.60*f_.y+${of ? '.7*smoothstep(.10,.0,abs(f_.y-.86))' : '.3*smoothstep(.5,.0,length(f_-vec2(.5,.75)))'}); totalEmissiveRadiance+=mix(e_,inE_*1.25,nr_)*mix(1.6,.36,uNight); }`,
    end: low ? '' : 'if(length(vViewPosition)<260.) { ' + STREETREFL('gz_', '19.') + ' }',
  }, { uWr: { value: W.win.map(V4) }, uWb: { value: V4([...W.bay, W.dep, W.pan]) }, uWk: { value: V4([W.room, W.use, lit, 0]) }, uWc: { value: wc }, uFr: { value: V4(W.fr) }, uWd: { value: skinTex(W.skin) } });
}

// ───────── 상가 1층 ─────────
// 가게 종류: 0 진열대 1 음식점 2 사무실·의원 3 옷·미용 4 셔터 내림. 이름은 흔한 업종 이름만 쓴다
export const SHOP = [
  ['편의점', '#1f8a4c', '#fff', 0], ['카페', '#4a3226', '#f6e7d0', 1], ['약국', '#f4f6f4', '#1c9a5b', 0], ['치킨', '#f2b705', '#3a1200', 1],
  ['부동산', '#1f2a44', '#ffe066', 2], ['은행', '#0b3d6b', '#ffd54a', 2], ['분식', '#d8382c', '#fff', 1], ['마트', '#ff7a00', '#fff', 0],
  ['미용실', '#2b2430', '#f3c6da', 3], ['꽃집', '#f7f3ea', '#c2185b', 0], ['안경', '#f5f7f8', '#0a6d8f', 0], ['베이커리', '#8d5524', '#fff4e0', 1],
  ['서점', '#1b1f3b', '#f4d35e', 0], ['세탁소', '#2f74d8', '#fff', 3], ['국수', '#f3ead6', '#8c1d14', 1], ['삼겹살', '#7a1712', '#ffe9c9', 1],
  ['문구점', '#ffd23a', '#1d3f8a', 0], ['옷가게', '#ece7e1', '#2c2a29', 3], ['김밥', '#2f8f46', '#fff8d8', 1], ['떡집', '#6b3f7c', '#fff', 1],
  ['철물점', '#d9dde0', '#b3261e', 0], ['사진관', '#101214', '#f2f2f2', 2],
  // 위층에 드는 가게
  ['내과의원', '#f4f8fb', '#1d5fbf', 2], ['수학학원', '#5b34a8', '#fff', 2], ['헬스장', '#15171a', '#ff8a1f', 2], ['태권도', '#c5221c', '#fff', 2],
  ['피아노', '#f7f5ee', '#22242a', 2], ['노래방', '#2a0f52', '#ff6bd0', 2], ['치과', '#e9f7f6', '#0c8f8a', 2], ['한의원', '#efe6d2', '#5a3a14', 2],
  ['당구장', '#0d5a3a', '#fff', 2], ['PC방', '#0e1c3a', '#5fd4ff', 2],
];
export const GROUND = 22; // 앞의 22개는 1층 가게
const AW = 1024, AH = 2048; // 가로 간판 32칸(512×64) + 세로 간판 32칸(64×256) + 돌출 간판 32칸(128×128)
export function boardTex() {
  return keep('board' + isLow(), () => {
    const k = isLow() ? 0.5 : 1, c = canvas(AW * k, AH * k), g = c.getContext('2d'); g.scale(k, k); g.textAlign = 'center'; g.textBaseline = 'middle';
    SHOP.forEach(([t, bg, fg], i) => {
      { const x = (i % 2) * 512, y = (i >> 1) * 64; g.save(); g.beginPath(); g.rect(x, y, 512, 64); g.clip(); g.fillStyle = bg; g.fillRect(x, y, 512, 64); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, 512, 5); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y + 59, 512, 5);
        g.font = `900 45px ${FONT}`; const w = g.measureText(t).width; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillText(t, x + 258, y + 36); g.fillStyle = fg; g.fillText(t, x + 256, y + 33.5);
        if (i % 3 === 0) { g.beginPath(); g.arc(x + 256 - w / 2 - 34, y + 32, 15, 0, 7); g.fill(); g.fillStyle = bg; g.font = `900 20px ${FONT}`; g.fillText(t[0], x + 256 - w / 2 - 34, y + 33.5); } else if (i % 3 === 1) { g.fillRect(x + 256 - w / 2 - 44, y + 18, 6, 28); g.fillRect(x + 256 + w / 2 + 38, y + 18, 6, 28); } else { g.font = `700 17px ${FONT}`; g.fillText(i % 2 ? '영업중' : 'OPEN', x + 256 + w / 2 + 40, y + 43); } g.restore(); }
      { const x = (i % 16) * 64, y = 1024 + (i >> 4) * 256, n = t.length, s = Math.min(54, 226 / n); g.fillStyle = bg; g.fillRect(x, y, 64, 256); g.strokeStyle = fg; g.globalAlpha = 0.5; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, 54, 246); g.globalAlpha = 1; g.fillStyle = fg; g.font = `900 ${t === 'PC방' ? 34 : Math.min(46, s * 0.9)}px ${FONT}`; const L = t === 'PC방' ? ['P', 'C', '방'] : [...t]; L.forEach((ch, j) => g.fillText(ch, x + 32, y + 128 + (j - (L.length - 1) / 2) * s + 2)); }
      { const x = (i % 8) * 128, y = 1536 + (i >> 3) * 128; g.fillStyle = bg; g.fillRect(x, y, 128, 128); g.fillStyle = fg; g.fillRect(x + 8, y + 8, 112, 5); g.fillRect(x + 8, y + 115, 112, 5); const L = t.length > 3 ? [t.slice(0, 2), t.slice(2)] : t.length === 3 ? [t] : [t]; const s = L.length > 1 ? 46 : t.length === 3 ? 38 : 52; g.font = `900 ${s}px ${FONT}`; L.forEach((q, j) => g.fillText(q, x + 64, y + 66 + (j - (L.length - 1) / 2) * 48)); }
    });
    const t = toTex(c, false); t.userData.keep = true; return t;
  });
}
// 간판 좌표 [u0, v0, u1, v1]. kind: 0 가로(asp = 가로÷세로) 1 세로 2 돌출
export function boardUV(i, kind = 0, asp = 6) {
  let x, y, w, h; if (kind === 0) { w = Math.min(512, asp * 64) - 2; x = (i % 2) * 512 + 256 - w / 2; y = (i >> 1) * 64 + 1; h = 62; } else if (kind === 1) { x = (i % 16) * 64 + 1; y = 1025 + (i >> 4) * 256; w = 62; h = 254; } else { x = (i % 8) * 128 + 1; y = 1537 + (i >> 3) * 128; w = h = 126; }
  return [x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH];
}
export const boardMat = () => hook(mat({ map: boardTex(), roughness: 0.45, vertexColors: true }), 'board' + isLow(), { pars: SNOWP, emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*mix(.05,.80,uNight)/(1.+1.6*uNight*dot(diffuseColor.rgb,vec3(.3,.59,.11)));' });

// 가게 한 칸의 유리면: 텍스처 좌표는 가로·세로(m), 정점 색에 번호·종류·폭을 싣는다
export const shopTag = (g, n, type, w) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = (n * 0.61803) % 1 * 90 + 1; a[i + 1] = type; a[i + 2] = w; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export function shopMat() {
  const low = isLow(), m = mat({ color: 0xffffff, roughness: 0.5, vertexColors: true });
  return hook(m, 'shop3' + low, {
    vpars: 'varying vec3 vFn; varying vec2 vSh;', vert: 'vFn=mat3(modelMatrix)*normal; vSh=uv;',
    pars: NOISE + '\nvarying vec3 vFn; varying vec2 vSh; float gz_=0.; vec3 inE_=vec3(0.), N_, T_; vec2 tl_=vec2(0.);\nvec3 gd_(vec2 q,float s){ vec2 c=floor(q); vec3 h=vec3(hs_(c*3.7+s),hs_(c*5.1+s*.7),hs_(c*2.3+s*1.3)); vec2 f=fract(q); float e=step(.06,f.x)*step(f.x,.94)*step(.10,f.y)*step(f.y,.55+.38*h.x); return (.22+.78*h)*e*(.6+.4*f.y)+vec3(.05); }',
    color: `N_=normalize(vFn); T_=vec3(N_.z,0.,-N_.x); {
      float id=floor(vColor.x*8.), ty=floor(vColor.y+.5), w=vColor.z, x=vSh.x, y=vSh.y, h1=hs_(vec2(id,3.)), h2=hs_(vec2(id,11.)), h3=hs_(vec2(id,23.)); vec2 aw=clamp(fwidth(vSh),1e-4,.2);
      vec3 fc=h2<.4?vec3(.04):h2<.75?vec3(.50,.51,.52):vec3(.24,.15,.09), base=mix(vec3(.11),vec3(.36,.34,.32),h3), o; float pn=w>4.4?4.:3., dr=floor(h1*pn), pw=w/pn, k=floor(x/pw), xp=x-k*pw; bool door=k==dr;
      if(ty>3.5){ float r_=fract(y*8.); o=vec3(.40,.41,.42)*(.55+.45*r_)*(.85+.15*vn_(vec2(x*2.,y*.7))); if(y<.12) o=vec3(.12); }
      else {
        float sill=door?.09:mix(.36,.09,step(.7,h3)), dm=min(xp,pw-xp), fw=door?.075:.035, f=1.-smoothstep(fw-aw.x*.5,fw+aw.x,dm); f=max(f,1.-smoothstep(.035-aw.y*.5,.035+aw.y,abs(y-2.55))); if(y<sill||y>3.26) f=1.;
        vec3 V=normalize(vWPos-cameraPosition); float dn=max(-dot(V,N_),.05); vec2 sl=vec2(dot(V,T_),V.y)/dn, sg=step(vec2(0.),sl)*2.-1.; vec3 ro=vec3(x,y,0.), rd=vec3(sl,1.), b1=vec3(w,3.25,5.4), tt=(mix(vec3(0.),b1,vec3(sg*.5+.5,1.))-ro)/(rd+vec3(sg,0.)*1e-4); float t=min(tt.x,min(tt.y,tt.z)); vec3 q=ro+rd*t, L, c; float em=0.;
        L=ty==1.?vec3(1.,.74,.44):ty==3.?vec3(1.,.86,.70):mix(vec3(1.,.95,.86),vec3(.88,.95,1.),h1); vec3 wl=ty==1.?mix(vec3(.52,.34,.20),vec3(.62,.50,.38),h3):ty==3.?mix(vec3(.80,.74,.72),vec3(.40,.38,.40),step(.5,h3)):vec3(.80,.81,.80);
        c=wl*.8;
        if(t==tt.z){ c=wl; if(ty==0.) c=q.y<2.15?gd_(vec2(q.x*5.,q.y*2.4),id):wl*.9; else if(ty==1.){ if(q.y<1.05) c=mix(vec3(.20,.12,.07),vec3(.34,.22,.13),step(.5,fract(q.x*2.5))); else if(q.y>1.85&&q.y<2.65&&abs(fract(q.x/1.3)-.5)<.44){ c=vec3(.05); em=.5*step(.55,fract(q.y*8.))*step(.2,hs_(vec2(floor(q.x*9.),floor(q.y*8.)))); } } else if(ty==2.){ if(q.y<1.08&&abs(q.x-w*.5)<1.3) c=vec3(.55,.42,.30); else if(abs(q.x-w*.5)<.9&&abs(q.y-1.9)<.28) c=vec3(h1,h2,h3)*.7+.1; } else { float u=abs(fract(q.x/1.25)-.5); if(u<.33&&q.y>.8&&q.y<2.1) c=u<.29?vec3(.62,.66,.70):vec3(.12); } }
        else if(t==tt.y){ if(rd.y>0.){ c=vec3(.85); em=ty==1.?0.:step(abs(fract(q.x*.55)-.5),.14)*step(.16,fract(q.z*.7))*2.2; } else c=ty==1.?vec3(.26,.17,.10):vec3(.46,.45,.43)*(.9+.1*step(.5,fract(q.x*1.6))); }
        else if(ty==0.&&q.y<2.1) c=gd_(vec2(q.z*5.,q.y*2.4),id+3.);
        // 앞쪽 물건: 진열대, 탁자, 옷걸이, 화분
        float zf=ty==0.?1.7:ty==1.?1.1:ty==3.?1.3:.9; vec3 a=ro+rd*zf, b=ro+rd*(zf+1.5); 
        if(ty==0.){ if(b.y<1.45&&b.y>0.&&b.x>.5&&b.x<w-.5&&zf+1.5<t){ c=gd_(vec2(b.x*5.5,b.y*2.7),id+5.); q=b; em=0.; } if(a.y<1.35&&a.y>0.&&a.x>.6&&a.x<w-.6){ c=gd_(vec2(a.x*5.5,a.y*2.9),id+9.); q=a; em=0.; } }
        else if(ty==1.){ float u=fract(a.x/1.45+h2)-.5; if((a.y<.76&&a.y>.71&&abs(u)<.26)||(a.y<.71&&a.y>0.&&abs(u)<.02)||(a.y<.9&&a.y>.40&&abs(abs(u)-.33)<.015)||(a.y<.48&&a.y>.44&&abs(abs(u)-.38)<.05)){ c=vec3(.32,.20,.11); q=a; } float v=fract(b.x/1.1+h3)-.5; if(zf+1.5<t){ float e=length(vec2(v*1.1,b.y-2.25)); if(e<.14){ c=vec3(.9,.8,.6); em=2.6; q=b; } else if(abs(v)<.012&&b.y>2.3){ c=vec3(.03); q=b; } } }
        else if(ty==3.){ float u=floor(a.x*7.); if(a.y<1.62-.05*hs_(vec2(u,2.))&&a.y>.55+.35*hs_(vec2(u,id))&&a.x>.3&&a.x<w*.55){ c=.12+.7*vec3(hs_(vec2(u,1.)),hs_(vec2(u,5.)),hs_(vec2(u,8.))); q=a; } else if(abs(a.y-1.66)<.02&&a.x>.25&&a.x<w*.58){ c=vec3(.5); q=a; } }
        else { vec2 e=(a.xy-vec2(w-.55,.95))*vec2(1.5,1.); if(length(e)<.5&&hs_(floor(a.xy*22.))>.30){ c=vec3(.08,.24,.07)*(1.+hs_(floor(a.xy*22.))); q=a; } else if(a.y<.5&&a.y>0.&&abs(a.x-w+.55)<.17){ c=vec3(.55,.53,.50); q=a; } }
        c*=L*(.55+.55*exp(-abs(q.z-1.6)*.45)); c+=em*L; float shut=ty<4.&&uNight>.5&&h3<.12?.12:1.; inE_=c*shut;
        // 유리에 붙인 전단과 문손잡이
        if(!door&&h2>.35&&k==mod(dr+1.,pn)){ vec2 e=abs(vec2(xp-pw*.5,y-1.45))-vec2(.24,.34); if(max(e.x,e.y)<0.){ vec3 pp=y>1.6?vec3(h3,.25+.5*h1,.8-.6*h3):vec3(.86); if(y<1.6&&fract(y*14.)<.4&&abs(xp-pw*.5)<.17) pp=vec3(.35); inE_*=0.; f=1.; fc=pp*.75; } }
        if(door){ if(abs(xp-pw*(h3>.5?.84:.16))<.018&&y>.85&&y<1.45){ f=1.; fc=vec3(.62); } }
        o=mix(vec3(.012),y<sill?base:fc,f); inE_*=1.-f; gz_=1.-f; tl_=(vec2(hs_(vec2(id,k)),hs_(vec2(k,id+4.)))-.5)*.012;
      }
      diffuseColor.rgb=o; }`,
    rough: 'roughnessFactor=mix(roughnessFactor,.05,gz_);', phys: 'material.specularColor=mix(material.specularColor,vec3(.085),gz_);',
    normal: low ? '' : 'normal=normalize((viewMatrix*vec4(N_+T_*tl_.x+vec3(0.,tl_.y,0.),0.)).xyz);',
    emissive: 'totalEmissiveRadiance+=inE_*mix(.30,.34,uNight);',
    end: low ? '' : STREETREFL('gz_', '19.'),
  });
}
