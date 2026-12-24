// 보도: 벽돌 모양 보도블록, 점자블록, 화강석 연석. 점자블록과 이음매는 도로 격자에서 계산해 그린다
import * as THREE from '../lib/three.module.min.js';
import { rng } from './util.js';
import { canvas, toTex } from './textures.js';
import { mat, hook, isLow } from './gfx.js';
import { WET, WETP, SNOWP, snowC, normalFrom } from './scenery.js';

const f1 = v => v.toFixed(2), SIZE = 2.4;
let tex = null;
function paver() { // 20 × 10 cm 벽돌 12 × 24장
  if (tex) return tex; const S = isLow() ? 256 : 512, c = canvas(S, S), g = c.getContext('2d'), hc = canvas(S, S), h = hc.getContext('2d'), r = rng(5), bw = S / 12, bh = S / 24, k = S / 512; g.fillStyle = '#5f5a54'; g.fillRect(0, 0, S, S); h.fillStyle = '#333'; h.fillRect(0, 0, S, S);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 12; x++) { const m = r(), v = 0.92 + r() * 0.15, C = m < 0.12 ? [146, 118, 102] : m < 0.28 ? [130, 126, 120] : m < 0.62 ? [164, 157, 147] : [152, 146, 138], q = 170 + r() * 60; for (const ox of [0, -S]) { const x0 = x * bw + (y % 2 ? bw / 2 : 0) + ox; g.fillStyle = `rgb(${C[0] * v},${C[1] * v},${C[2] * v})`; g.fillRect(x0 + k, y * bh + k, bw - 2 * k, bh - 2 * k); h.fillStyle = `rgb(${q},${q},${q})`; h.fillRect(x0 + k, y * bh + k, bw - 2 * k, bh - 2 * k); } }
  for (let i = 0; i < 9000; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.10})`; g.fillRect(r() * S, r() * S, 1 + r(), 1 + r()); }
  const map = toTex(c), normalMap = isLow() ? null : normalFrom(hc, 1.2); for (const t of [map, normalMap]) if (t) { t.repeat.set(1 / SIZE, 1 / SIZE); t.userData.keep = true; } return tex = { map, normalMap };
}
const GRID = (SP, HALF) => `vec2 ga=abs(mod(vWPos.xz+${f1(HALF + SP / 2)},${f1(SP)})-${f1(SP / 2)}); float dq=length(vViewPosition);`; // ga: 가장 가까운 두 도로 중심선까지의 거리
export function walkMat({ SP, HALF, W, RC, x0, x1 }) {
  const low = isLow(), m = mat({ ...paver(), vertexColors: true, roughness: 0.84 });
  return hook(m, 'walk' + low, {
    pars: WETP + SNOWP + `\nvec4 tac_(float a,float l,vec2 w){ // 선형 블록, 걷는 방향의 막대
      return vec4(step(abs(a),.15),fract((a+.15)/.075),abs(fract(l/.3)-.5),0.); }`,
    color: `{ ${GRID(SP, HALF)} float a_=vn_(vWPos.xz*.09)*.6+vn_(vWPos.xz*.6)*.4; diffuseColor.rgb*=.74+.5*a_; diffuseColor.rgb*=1.-.35*smoothstep(.62,.80,vn_(vWPos.xz*.43+5.))*vn_(vWPos.xz*2.7);
      vec2 L=ga-${f1(W + 2.6)}, on=step(abs(L),vec2(.15))*step(vec2(${f1(W + RC)}),ga.yx); float yl=max(on.x,on.y); vec2 q=on.x>.5?vec2(L.x,vWPos.z):vec2(L.y,vWPos.x); float bar=smoothstep(.18,.34,abs(fract((q.x+.15)/.075)-.5)*2.);
      vec2 cx=step(vec2(${f1(W + 0.3)}),ga)*step(ga,vec2(${f1(W + 0.9)}))*step(vec2(${f1(x0)}),ga.yx)*step(ga.yx,vec2(${f1(x1)})), li=step(vec2(${f1(W + 0.9)}),ga)*step(ga,vec2(${f1(W + 2.45)}))*step(abs(ga.yx-${f1((x0 + x1) / 2)}),vec2(.15)); // 횡단보도 앞 점형 블록과 유도 블록
      float dp=max(cx.x,cx.y); if(max(li.x,li.y)>.5){ yl=1.; float t=(li.x>.5?ga.y:ga.x)-${f1((x0 + x1) / 2)}; bar=smoothstep(.18,.34,abs(fract((t+.15)/.075)-.5)*2.); }
      if(dp>.5){ yl=1.; bar=1.-smoothstep(.26,.36,length(fract(vWPos.xz/.06)-.5)); }
      if(yl>.5){ float k=smoothstep(26.,7.,dq); vec2 j=abs(fract(vWPos.xz/.3)-.5); vec3 y=vec3(.62,.40,.045)*(.78+.4*a_)*mix(1.,.80+.34*bar,k)*(1.-.35*k*step(.475,max(j.x,j.y))); diffuseColor.rgb=y; } ${snowC()} }` + (low ? '' : WET),
    rough: low ? '' : 'roughnessFactor=mix(roughnessFactor,mix(.45,.12,pud_),uWet);',
    normal: low ? '' : 'normal=normalize(mix(normal,normalize(vNormal),smoothstep(12.,45.,length(vViewPosition))));',
  });
}
export function curbMat({ SP, HALF, W }) {
  const low = isLow();
  return hook(mat({ vertexColors: true, roughness: 0.78 }), 'curb' + low, {
    pars: WETP + SNOWP,
    color: `{ ${GRID(SP, HALF)} float al=abs(ga.x-${f1(W)})<.45?vWPos.z:vWPos.x; float j=smoothstep(.485,.497,abs(fract(al)-.5)); diffuseColor.rgb*=(.80+.22*hs_(vec2(floor(al+.5),3.)))*(.80+.32*vn_(vWPos.xz*.7))*(.90+.2*hs_(floor(vWPos.xz*90.+vWPos.y*70.)*smoothstep(12.,3.,dq)+.5)); diffuseColor.rgb*=1.-.55*j*smoothstep(60.,15.,dq); diffuseColor.rgb*=mix(.62,1.,smoothstep(.0,.09,vWPos.y)); ${snowC()} }` + (low ? '' : WET),
    rough: low ? '' : 'roughnessFactor=mix(roughnessFactor,mix(.45,.12,pud_),uWet);',
  });
}
