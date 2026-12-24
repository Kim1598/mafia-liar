// 효과: 타이어 연기·흙먼지·물보라·눈보라·튀는 돌, 불꽃·배기 화염, 노면에 남는 타이어 자국, 비·눈·꽃잎
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, rng } from './util.js';
import { hook, mat, isLow } from './gfx.js';

export const L_NEAR = 3, L_FX = 4; // 3: 주 카메라에만 보임(풀잎·빗줄기), 4: 주 카메라와 거울
const V3 = THREE.Vector3, BIG = new THREE.Sphere(new V3(), 6000), R = rng(4242), PI2 = Math.PI * 2;
const fxU = { uSunC: { value: new THREE.Color() }, uPuff: { value: null }, uCarI: { value: new THREE.Matrix4() }, uCarH: { value: new V3(0, 0, 0) } }; // uCarI, uCarH: 내 차 상자 (연기·빗줄기가 차를 뚫지 않게)

// ───────── 연기 덩어리 그림 (2×2칸): RG 법선, B 농도 ─────────
let puffT = null;
function puffs() {
  if (puffT) return puffT; const S = isLow() ? 64 : 128, W = S * 2, D = new Uint8Array(W * W * 4), r = rng(91);
  for (let q = 0; q < 4; q++) {
    const B = []; for (let i = 0; i < 30; i++) { const a = r() * PI2, d = Math.sqrt(r()) * 0.56; B.push([Math.cos(a) * d, Math.sin(a) * d, 0.13 + r() * 0.27 * (1 - d * 0.7), (r() - 0.5) * 0.3]); }
    const T = new Float32Array(S * S), H = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1; let t = 0, h = -0.4; for (const b of B) { const d = b[2] * b[2] - (u - b[0]) ** 2 - (v - b[1]) ** 2; if (d > 0) { const s = Math.sqrt(d); t += s; if (b[3] + s > h) h = b[3] + s; } } T[y * S + x] = t; H[y * S + x] = h; }
    const at = (A, x, y) => A[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)], bl = (A, x, y, k) => (at(A, x, y) * 2 + at(A, x - k, y) + at(A, x + k, y) + at(A, x, y - k) + at(A, x, y + k)) / 6, e = S >> 5;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S * 2 - 1, v = (y + 0.5) / S * 2 - 1, rr = Math.hypot(u, v), t = bl(T, x, y, e), ed = clamp((1 - rr) / 0.42, 0, 1), dn = (1 - Math.exp(-t * 1.25)) * ed * ed * (3 - 2 * ed);
      const gx = (bl(H, x + e, y, e) - bl(H, x - e, y, e)) * S / (4 * e), gy = (bl(H, x, y + e, e) - bl(H, x, y - e, e)) * S / (4 * e); let nx = lerp(u, -gx, 0.42), ny = lerp(v, -gy, 0.42); const l = Math.hypot(nx, ny, 0.75); nx /= l; ny /= l;
      const o = ((y + (q >> 1) * S) * W + x + (q & 1) * S) * 4; D[o] = 127.5 + nx * 127; D[o + 1] = 127.5 + ny * 127; D[o + 2] = dn * 255; D[o + 3] = 255;
    }
  }
  puffT = new THREE.DataTexture(D, W, W, THREE.RGBAFormat); puffT.magFilter = THREE.LinearFilter; puffT.minFilter = THREE.LinearMipmapLinearFilter; puffT.generateMipmaps = true; puffT.needsUpdate = true; puffT.userData.keep = true; return puffT;
}
const quads = (attrs, n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k of attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.boundingSphere = BIG; g.instanceCount = 0; return g; };
// 꼭짓점 셰이더에서 쓰는 빛: 하늘빛, 가로등, 전조등
const LIT = `uniform samplerCube uSkyCube; uniform vec3 uSunDir; uniform vec3 uSunC; uniform sampler2D uLampMap; uniform vec4 uLampXf; uniform float uNight; uniform vec3 uHeadPos; uniform vec3 uHeadDir; uniform vec3 uHeadCol; uniform float uHeadOn;
vec3 ambAt(vec3 w){ vec3 a=textureLod(uSkyCube,vec3(0.,1.,0.),7.).rgb*.62+textureLod(uSkyCube,normalize(vec3(w.x-cameraPosition.x,2.,w.z-cameraPosition.z)),7.).rgb*.42;
  if(uNight>0.){ vec2 u=w.xz*uLampXf.xy+uLampXf.zw; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) a+=textureLod(uLampMap,u,0.).rgb*uNight*.30; }
  if(uHeadOn>0.){ vec3 h=w-uHeadPos; float l=length(h); h/=max(l,.01); float ax=dot(h,uHeadDir); if(ax>.3){ vec3 r=normalize(vec3(uHeadDir.z,0.,-uHeadDir.x)); float s=dot(h,r)/ax, v=(h.y-uHeadDir.y)/ax; a+=uHeadCol*uHeadOn*exp(-s*s*3.2)*smoothstep(.10,-.03,v)*90./(10.+l*l); } } return a; }\n`;
const AXES = 'vec3 X_=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y_=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);';

// ───────── 연기·먼지·물보라 입자 ─────────
class Puffs {
  constructor(root, cap) {
    this.cap = cap; this.n = 0; this.P = Array.from({ length: cap }, () => ({ on: false })); this.i = 0; fxU.uPuff.value = puffs(); const g = this.g = quads(['iP', 'iC', 'iQ'], cap);
    const m = hook(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), 'puff', {
      vpars: 'attribute vec4 iP; attribute vec4 iC; attribute vec4 iQ; varying vec4 vC; varying vec2 vPq; varying vec4 vPr; varying vec3 vAm; varying vec3 vSv;\n' + LIT,
      vbegin: `{ ${AXES} float c=cos(iQ.x), s=sin(iQ.x), d=distance(cameraPosition,iP.xyz), a=iC.a*(iQ.y<8.?smoothstep(.7,3.4+iP.w*.4,d):1.); vec2 p=vec2(c*position.x-s*position.y,s*position.x+c*position.y)*(a<.004?0.:iP.w);
        transformed=iP.xyz+X_*p.x+Y_*p.y; vC=vec4(iC.rgb,a); vPq=position.xy; vPr=vec4(c,s,iQ.y,iQ.z); vAm=ambAt(iP.xyz); vSv=(viewMatrix*vec4(uSunDir,0.)).xyz; }`,
      pars: 'varying vec4 vC; varying vec2 vPq; varying vec4 vPr; varying vec3 vAm; varying vec3 vSv; uniform sampler2D uPuff; uniform vec3 uSunC; uniform mat4 uCarI; uniform vec3 uCarH;',
      color: `if(vPr.z<8.){ float k_=floor(vPr.z+.5); vec2 q=(vPq*.5+.5)*.488+.006+vec2(mod(k_,2.),floor(k_*.5))*.5; vec4 t=texture2D(uPuff,q); vec2 n=t.rg*2.-1.; n=vec2(vPr.x*n.x-vPr.y*n.y,vPr.y*n.x+vPr.x*n.y); vec3 N=vec3(n,sqrt(max(0.,1.-dot(n,n)))); float l=.5+.5*dot(N,vSv), b=pow(max(0.,-vSv.z),6.)*.7;
          diffuseColor=vec4(vC.rgb*(vAm*(.62+.38*N.y+.12)+uSunC*(l*l*.85+.15+b)),vC.a*t.b*smoothstep(-.04,.42,vWPos.y-vPr.w));
          if(uCarH.x>0.){ vec3 e_=(uCarI*vec4(vWPos,1.)).xyz; e_=vec3(abs(e_.x)-uCarH.x,e_.y-uCarH.y,abs(e_.z)-uCarH.z); float d_=max(e_.x,max(e_.y,e_.z)); diffuseColor.a*=mix(smoothstep(-.35,.3,d_),smoothstep(-.02,.6,d_),smoothstep(.12,.42,vWPos.y-vPr.w)); } }
        else { float r=length(vPq*vec2(1.,1.35)+vec2(.2*sin(vPq.y*5.),0.)); diffuseColor=vec4(vC.rgb*(vAm+uSunC*(.45+.4*vPq.y)),vC.a*smoothstep(1.,.72,r)); } if(diffuseColor.a<.004) discard;`,
    }, fxU);
    const o = this.mesh = new THREE.Mesh(g, m); o.layers.set(L_FX); o.renderOrder = 20; o.name = 'puffs'; root.add(o);
  }
  // c: 색, a: 짙기, s0→s1: 크기, life: 수명, up: 떠오름(+)/중력(−), drag: 공기 저항, clod: 덩어리(돌·흙)
  add(x, y, z, vx, vy, vz, c, a, s0, s1, life, up, drag, y0, clod = false) {
    const p = this.P[this.i]; this.i = (this.i + 1) % this.cap; p.on = true; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.c = c; p.a = a; p.s = s0; p.s0 = s0; p.s1 = s1; p.t = 0; p.life = life; p.up = up; p.drag = drag; p.y0 = y0; p.rot = R() * PI2; p.vr = (R() - 0.5) * (clod ? 18 : 1.6); p.k = clod ? 9 : R.int(0, 3); p.f = 0.86 + R() * 0.28;
  }
  update(dt, wind) {
    const A = this.g.attributes, a = A.iP.array, b = A.iC.array, q = A.iQ.array; let n = 0;
    for (const p of this.P) {
      if (!p.on) continue; p.t += dt; const u = p.t / p.life; if (u >= 1) { p.on = false; continue; } const e = Math.exp(-p.drag * dt), clod = p.k > 8;
      if (clod) { p.vy -= 9.8 * dt; p.vx *= e; p.vz *= e; if (p.y < p.y0 && p.vy < 0) { p.vy *= -0.3; p.vx *= 0.55; p.vz *= 0.55; p.y = p.y0; } } else { p.vx = wind[0] + (p.vx - wind[0]) * e; p.vz = wind[1] + (p.vz - wind[1]) * e; p.vy = p.up + (p.vy - p.up) * e; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt; const s = clod ? p.s0 : lerp(p.s0, p.s1, 1 - (1 - u) * (1 - u)); if (!clod && p.y < p.y0 + s * 0.25) p.y = p.y0 + s * 0.25;
      const o = n * 4; a[o] = p.x; a[o + 1] = p.y; a[o + 2] = p.z; a[o + 3] = s; b[o] = p.c[0] * p.f; b[o + 1] = p.c[1] * p.f; b[o + 2] = p.c[2] * p.f; b[o + 3] = clod ? 1 : p.a * Math.min(1, p.t * 14) * (1 - u) * (1 - u * 0.5); q[o] = p.rot; q[o + 1] = p.k; q[o + 2] = p.y0; n++;
    }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const k of ['iP', 'iC', 'iQ']) A[k].needsUpdate = true;
  }
  clear() { for (const p of this.P) p.on = false; }
}
// ───────── 불꽃·화염 (가산 합성) ─────────
class Sparks {
  constructor(root, cap) {
    this.cap = cap; this.P = Array.from({ length: cap }, () => ({ on: false })); this.i = 0; const g = this.g = quads(['iP', 'iC', 'iV'], cap), m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); m.defines = { FOG_ADD: '' };
    hook(m, 'spark', {
      vpars: 'attribute vec4 iP; attribute vec4 iC; attribute vec4 iV; varying vec4 vC; varying vec3 vPq;',
      vbegin: `{ ${AXES} vC=iC; vPq=vec3(position.xy,iV.w); if(iV.w>.5) transformed=iP.xyz+(X_*position.x+Y_*position.y)*iP.w; else { vec3 t=cameraPosition-iP.xyz; float w=max(iP.w,length(t)*.0011); vec3 s=normalize(cross(iV.xyz,t)); transformed=iP.xyz-iV.xyz*(.5-.5*position.y)+s*position.x*w; } }`,
      pars: 'varying vec4 vC; varying vec3 vPq;', color: 'float k_=vPq.z>.5?pow(max(0.,1.-dot(vPq.xy,vPq.xy)),1.6):(1.-abs(vPq.x))*(.25+.75*(vPq.y*.5+.5)); diffuseColor=vec4(vC.rgb,vC.a*k_);',
    });
    const o = this.mesh = new THREE.Mesh(g, m); o.layers.set(L_FX); o.renderOrder = 21; o.name = 'sparks'; root.add(o);
  }
  add(x, y, z, vx, vy, vz, life, y0, w = 0.006, k = 1) { const p = this.P[this.i]; this.i = (this.i + 1) % this.cap; Object.assign(p, { on: true, x, y, z, vx, vy, vz, t: 0, life, y0, w, k, glow: 0, r: 1, g: 0.55 + R() * 0.2, b: 0.2 }); }
  glow(x, y, z, vx, vy, vz, life, size, r, g, b) { const p = this.P[this.i]; this.i = (this.i + 1) % this.cap; Object.assign(p, { on: true, x, y, z, vx, vy, vz, t: 0, life, y0: -1e9, w: size, k: 1, glow: 1, r, g, b }); }
  update(dt) {
    const A = this.g.attributes, a = A.iP.array, b = A.iC.array, q = A.iV.array; let n = 0;
    for (const p of this.P) {
      if (!p.on) continue; p.t += dt; const u = p.t / p.life; if (u >= 1) { p.on = false; continue; } if (!p.glow) { p.vy -= 9.8 * dt; if (p.y < p.y0 && p.vy < 0) { p.vy *= -0.45; p.vx *= 0.8; p.vz *= 0.8; } } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const o = n * 4, h = p.glow ? 1 - u : (1 - u) * p.k, e = p.glow ? 1 : 0.022; a[o] = p.x; a[o + 1] = p.y; a[o + 2] = p.z; a[o + 3] = p.glow ? p.w * (1 + u) : p.w; b[o] = p.r * (p.glow ? 1 : 16); b[o + 1] = p.g * (p.glow ? 1 : 16 * (1 - u * 0.6)); b[o + 2] = p.b * (p.glow ? 1 : 16 * (1 - u)); b[o + 3] = h; q[o] = p.vx * e; q[o + 1] = p.vy * e; q[o + 2] = p.vz * e; q[o + 3] = p.glow; n++;
    }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const k of ['iP', 'iC', 'iV']) A[k].needsUpdate = true;
  }
  clear() { for (const p of this.P) p.on = false; }
}
// ───────── 타이어 자국: 오래된 것부터 덮어쓰는 띠 ─────────
class Marks {
  constructor(root, cap) {
    this.cap = cap; this.i = 0; this.n = 0; const g = this.g = new THREE.BufferGeometry(), N = cap * 4, F = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(N * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
    this.p = F('position', 3); this.c = F('color', 4); this.u = F('aM', 2); const nr = new Float32Array(N * 3); for (let i = 0; i < N; i++) nr[i * 3 + 1] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); const ix = new Uint32Array(cap * 6); for (let i = 0; i < cap; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0); g.boundingSphere = BIG;
    const m = hook(mat({ color: 0xffffff, vertexColors: true, roughness: 0.82, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 'mark', { vpars: 'attribute vec2 aM; varying vec2 vM;', vcolor: 'vM=aM;', pars: 'varying vec2 vM;', color: 'float e_=abs(vM.x*2.-1.), n_=texture2D(uNz,vec2(vM.y*.011,vM.x*.02+vM.y*.0007)).r; diffuseColor.a*=smoothstep(1.,.72,e_)*(.62+.38*smoothstep(.25,.7,n_))*(.8+.2*step(.18,abs(fract(vM.x*4.)-.5)));' });
    const o = this.mesh = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; o.name = 'marks'; root.add(o);
  }
  // t: 바퀴별 기억(마지막 위치), a: 짙기, c: 색
  put(t, x, y, z, w, a, c) {
    const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (!t.ok || d > 4) { t.ok = true; t.x = x; t.y = y; t.z = z; t.a = 0; t.lx = null; return; } if (d < 0.3) return;
    const lx = dz / d * w / 2, lz = -dx / d * w / 2; if (a > 0.02 || t.a > 0.02) {
      const i = this.i; this.i = (i + 1) % this.cap; this.n = Math.min(this.cap, this.n + 1); const P = this.p, C = this.c, U_ = this.u, o = i * 12, k = i * 16, h = 0.012, ox = t.lx == null ? lx : t.lx, oz = t.lx == null ? lz : t.lz;
      P[o] = t.x + ox; P[o + 1] = t.y + h; P[o + 2] = t.z + oz; P[o + 3] = t.x - ox; P[o + 4] = t.y + h; P[o + 5] = t.z - oz; P[o + 6] = x + lx; P[o + 7] = y + h; P[o + 8] = z + lz; P[o + 9] = x - lx; P[o + 10] = y + h; P[o + 11] = z - lz;
      for (let q = 0; q < 4; q++) { C[k + q * 4] = c[0]; C[k + q * 4 + 1] = c[1]; C[k + q * 4 + 2] = c[2]; C[k + q * 4 + 3] = q < 2 ? t.a : a; } const s = t.s || 0; U_.set([0, s, 1, s, 0, s + d, 1, s + d], i * 8); t.s = (s + d) % 4096; this.lo = Math.min(this.lo ?? i, i); this.hi = Math.max(this.hi ?? i, i);
    }
    t.x = x; t.y = y; t.z = z; t.a = a; t.lx = lx; t.lz = lz;
  }
  flush() { if (this.lo == null) return; const A = this.g.attributes, n = this.hi - this.lo + 1; for (const [k, s] of [['position', 12], ['color', 16], ['aM', 8]]) { const a = A[k]; a.clearUpdateRanges && a.clearUpdateRanges(); a.addUpdateRange && a.addUpdateRange(this.lo * s, n * s); a.needsUpdate = true; } this.g.setDrawRange(0, this.n * 6); this.lo = this.hi = null; }
  clear() { this.i = this.n = 0; this.lo = this.hi = null; this.g.setDrawRange(0, 0); }
}
// ───────── 비·눈·꽃잎: 카메라를 둘러싼 상자 안에서 끝없이 이어진다 ─────────
const KIND = { rain: { box: [17, 11, 17], v: [0.6, -9.2, 0.4], ex: 0.021, n: [320, 850, 1600] }, snow: { box: [19, 10, 19], v: [0.5, -1.25, 0.35], ex: 0.013, n: [340, 950, 1800] }, petal: { box: [30, 10, 30], v: [1.1, -0.85, 0.6], ex: 0, n: [90, 240, 420] } };
class Fall {
  constructor(root, q) {
    this.q = q; this.off = [0, 0, 0]; const cap = KIND.snow.n[q], g = this.g = quads(['iS'], cap); for (let i = 0; i < cap * 4; i++) g.attributes.iS.array[i] = R(); g.attributes.iS.setUsage(THREE.StaticDrawUsage);
    this.u = { uBox: { value: new V3(1, 1, 1) }, uOffs: { value: new V3() }, uAx: { value: new V3() }, uKd: { value: new THREE.Vector4() } };
    const m = hook(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'fall', {
      vpars: 'attribute vec4 iS; uniform vec3 uBox; uniform vec3 uOffs; uniform vec3 uAx; uniform vec4 uKd; uniform mat4 uCarI; uniform vec3 uCarH; uniform float uTime; varying vec4 vC; varying vec3 vPq;\n' + LIT,
      vbegin: `{ ${AXES} vec3 p=mod(iS.xyz*uBox+uOffs,uBox)-uBox*.5; float k=uKd.x, t=uTime; if(k>.5) p.xz+=vec2(sin(t*1.7+iS.w*6.28+p.y*1.3),cos(t*1.3+iS.x*9.+p.y))*(k>1.5?.5:.16);
        vec3 w=cameraPosition+p; float d=length(p), f=smoothstep(.5,.36,max(abs(p.x)/uBox.x,abs(p.z)/uBox.z))*smoothstep(.45,1.3,d); vec3 q=(uCarI*vec4(w,1.)).xyz; if(uCarH.x>0.&&abs(q.x)<uCarH.x&&q.y<uCarH.y&&abs(q.z)<uCarH.z) f=0.;
        float wd=k<.5?max(.0022,d*.0010):k<1.5?(.007+.011*iS.w)*(1.+.02*d):.021+.012*iS.w; vec3 s, a; if(k<1.5){ vec3 v=uAx+vec3(0.,.0001,0.); s=normalize(cross(v,p)); a=v*.5; float l=length(a); a*=max(l,wd)/max(l,1e-4); }
        else { float r=t*(1.5+3.*iS.w)+iS.x*40.; vec3 n=normalize(vec3(sin(r),cos(r*.7),cos(r+iS.y*9.))); s=normalize(cross(n,vec3(.3,1.,.2))); a=cross(n,s)*wd*1.25; }
        transformed=w+(s*position.x*wd+a*position.y)*step(.01,f); vec3 am=ambAt(w); vC=k<.5?vec4(am*1.25+uSunC*.05,.30*f*uKd.y*min(1.,.0022/wd*1.8+.25)):k<1.5?vec4(.92*(am+uSunC*.30),.92*f*uKd.y):vec4(mix(vec3(.95,.62,.70),vec3(1.,.86,.88),iS.w)*(am+uSunC*.42),f); vPq=vec3(position.xy,k); }`,
      pars: 'varying vec4 vC; varying vec3 vPq;', color: 'float r_=dot(vPq.xy,vPq.xy), k_=vPq.z<.5?(1.-abs(vPq.x))*(1.-vPq.y*vPq.y):vPq.z<1.5?smoothstep(1.,.25,r_):step(r_+.35*smoothstep(.35,0.,abs(vPq.x))*step(0.,vPq.y),1.); diffuseColor=vec4(vC.rgb,vC.a*k_); if(diffuseColor.a<.01) discard;',
    }, { ...fxU, ...this.u });
    const o = this.mesh = new THREE.Mesh(g, m); o.layers.set(L_NEAR); o.renderOrder = 22; o.visible = false; o.name = 'fall'; root.add(o); this.kind = null;
  }
  set(kind, amt = 1) { this.kind = kind; this.mesh.visible = !!kind; if (!kind) return; const K = KIND[kind]; this.K = K; this.g.instanceCount = Math.min(this.g.attributes.iS.count, Math.round(K.n[this.q] * amt)); this.u.uBox.value.set(...K.box); this.u.uKd.value.set(kind === 'rain' ? 0 : kind === 'snow' ? 1 : 2, clamp(amt, 0.4, 1), 0, 0); }
  update(dt, cam, cv) {
    if (!this.kind) return; const K = this.K, o = this.off, c = cam.position; for (let i = 0; i < 3; i++) o[i] = (o[i] + K.v[i] * dt) % K.box[i]; this.u.uOffs.value.set(o[0] - (c.x % K.box[0]), o[1] - (c.y % K.box[1]), o[2] - (c.z % K.box[2])); // 상자 크기로 나눈 나머지만 보내 멀리 가도 떨리지 않게
    this.u.uAx.value.set((K.v[0] - cv.x) * K.ex, (K.v[1] - cv.y) * K.ex, (K.v[2] - cv.z) * K.ex);
  }
}

// 노면별 먼지: 색, 짙기, 양, 튀는 덩어리 색
const DUST = { 3: [[0.36, 0.32, 0.2], 0.13, 0.35, [0.10, 0.13, 0.045]], 4: [[0.62, 0.57, 0.5], 0.3, 1, [0.44, 0.42, 0.39]], 5: [[0.76, 0.55, 0.37], 0.3, 1.1, [0.6, 0.42, 0.27]], 6: [[0.7, 0.45, 0.29], 0.32, 1.15, [0.42, 0.25, 0.16]], 7: [[0.94, 0.96, 1], 0.3, 0.8, [0.92, 0.95, 1]], 8: [[0.95, 0.97, 1], 0.42, 1.3, [0.93, 0.95, 1]] };
const RUT = { 3: [0.06, 0.048, 0.025], 4: [0.2, 0.185, 0.165], 5: [0.34, 0.2, 0.115], 6: [0.2, 0.11, 0.065], 7: [0.5, 0.57, 0.68], 8: [0.46, 0.53, 0.64] }, RUB = [0.012, 0.012, 0.013], SMK = [0.8, 0.81, 0.83], SPR = [0.86, 0.9, 0.96];

export class FX {
  constructor(scene, quality) {
    const q = this.q = { low: 0, mid: 1, high: 2 }[quality] ?? 1, root = this.root = new THREE.Group(); root.name = 'fx'; root.matrixAutoUpdate = false; scene.add(root);
    this.puffs = new Puffs(root, [110, 300, 620][q]); this.sparks = new Sparks(root, [50, 110, 200][q]); this.marks = new Marks(root, [500, 1400, 2600][q]); this.fall = new Fall(root, q); this.st = new WeakMap(); this.rate = [0.45, 0.8, 1.2][q]; this.wind = [0.8, 0.5]; this.cp = new V3(); this.cv = new V3(); this.first = true;
  }
  // 시간대·날씨·코스가 바뀔 때
  env(P, sun, world) { this.wet = P.wet || 0; fxU.uSunC.value.copy(sun).multiplyScalar(P.E * 0.3 * (P.over ? 0.6 : 1)); const pet = !world.isCity && world.D.theme === 'blossom'; this.fall.set(P.fall ? 'snow' : P.drops ? 'rain' : pet ? 'petal' : null, P.fall || P.drops || 1); this.clear(); }
  clear() { this.puffs.clear(); this.sparks.clear(); this.marks.clear(); this.st = new WeakMap(); this.first = true; }
  // 한 대의 바퀴 네 개: 연기, 먼지, 물보라, 자국. near: 카메라까지 거리에 따른 양 조절
  wheels(v, D, dt, k, marks) {
    let s = this.st.get(v); if (!s) this.st.set(v, s = { acc: new Float32Array(8), tr: [0, 1, 2, 3].map(() => ({ ok: false })), pop: 0, bot: 0 }); const sn = Math.sin(v.h), cs = Math.cos(v.h), wx = v.vx * sn + v.vy * cs, wz = v.vx * cs - v.vy * sn, sp = Math.hypot(v.vx, v.vy), tw = (D && D.tw) || [0.25, 0.3], wet = this.wet && !v.surf[0].loose; v.place();
    for (let i = 0; i < 4; i++) {
      const x = v.px[i], z = v.pz[i], y = v.gh[i], q = v.surf[i], w = tw[i < 2 ? 0 : 1], load = clamp(v.fz[i] / v.D.F0[i], 0, 1.6), dn = DUST[q.id], slip = v.sv[i];
      if (marks) { let a = 0, c = RUB; if (load > 0.05) { if (dn) { a = clamp(0.2 + slip * 0.05, 0, q.id === 3 ? 0.5 : 0.62) * clamp(sp / 2, 0, 1) * Math.min(1, load + 0.3); c = RUT[q.id]; } else a = clamp((v.rho[i] - 0.93) * 1.7, 0, 1) * clamp((slip - 0.5) / 3, 0, 1) * Math.min(1, load) * (wet ? 0.18 : 0.78); } this.marks.put(s.tr[i], x, y, z, w, a, c); }
      if (k <= 0 || load < 0.05) continue; const emit = (j, rate, f) => { s.acc[j] += rate * k * this.rate * dt; while (s.acc[j] >= 1) { s.acc[j] -= 1; f(); } }, jx = () => (R() - 0.5) * w * 1.6, sm = v.smoke[i] * (wet ? 0.12 : 1);
      if (dn) { // 흙먼지·눈보라와 튀는 덩어리
        const p = (clamp((sp - 2.5) / 16, 0, 1) * 0.7 + clamp(slip / 7, 0, 1)) * dn[2] * (i > 1 ? 1 : 0.55);
        if (p > 0.02) emit(i, p * 26, () => { const b = 0.16 + R() * 0.22; this.puffs.add(x + jx() - sn * 0.25, y + 0.12, z + jx() - cs * 0.25, wx * b + (R() - 0.5) * 1.6, 0.7 + R() * 1.5 + slip * 0.08, wz * b + (R() - 0.5) * 1.6, dn[0], dn[1] * clamp(0.4 + p * 0.6, 0, 1), 0.28 + R() * 0.15, 1.5 + R() * 1.6 + p, 0.9 + R() * 1.4, 0.14, 1.7, y); });
        if (slip > 2.2) emit(4 + i, clamp(slip / 6, 0, 1) * 17, () => { const u = Math.min(9, slip) * (0.35 + R() * 0.5), g = Math.sign(v.w[i] * v.S.rw - v.vl[i]) || 1; this.puffs.add(x + jx(), y + 0.06, z + jx(), wx * 0.45 - sn * u * g + (R() - 0.5) * 2, 1.4 + R() * 2.6, wz * 0.45 - cs * u * g + (R() - 0.5) * 2, dn[3], 1, 0.012 + R() * 0.024, 0, 0.9, 0, 0.3, y, true); });
      } else {
        const df = i > 1 && !wet ? v.dft * clamp(sm, 0, 1) : 0; // 드리프트: 뒷바퀴에서 짙은 연기가 뭉게뭉게 피어 뒤로 길게 남는다
        if (sm > 0.03) emit(i, 6 + 30 * Math.min(1, sm) + 34 * df, () => { const b = 0.10 + R() * 0.2, g = clamp(v.w[i] * v.S.rw - v.vl[i], -8, 8); this.puffs.add(x + jx(), y + 0.1, z + jx(), wx * b - sn * g * 0.16 + (R() - 0.5) * 1.1, 0.35 + R() * 0.8, wz * b - cs * g * 0.16 + (R() - 0.5) * 1.1, SMK, clamp(0.10 + 0.24 * sm, 0, 0.36) * (1 + 0.75 * df), 0.22 + R() * 0.12 + 0.18 * df, 1.5 + R() * 1.4 + sm * 0.7 + 1.5 * df, 1.3 + R() * 1.5 + 0.7 * df, 0.4 + R() * 0.3, 1.4, y); });
        if (wet && sp > 6) emit(4 + i, clamp((sp - 6) / 30, 0, 1) * 26 * (i > 1 ? 1 : 0.6), () => { const b = 0.42 + R() * 0.25; this.puffs.add(x + jx() - sn * 0.3, y + 0.14, z + jx() - cs * 0.3, wx * b + (R() - 0.5) * 2, 1.0 + R() * 2.7 * clamp(sp / 30, 0.3, 1.1), wz * b + (R() - 0.5) * 2, SPR, clamp(sp / 38, 0.12, 1) * 0.25, 0.22 + R() * 0.14, 1.3 + R() * 1.9 * clamp(sp / 35, 0.4, 1.3), 0.55 + R() * 0.8, -0.35, 1.7, y); });
      }
    }
    if (k <= 0 || !D) return;
    // 변속·연료 차단 때 배기구 불꽃
    if (v.pop > 0.55 && s.pop <= 0 && v.S.G && !(v.S.box === 'ev') && v.we * 9.55 > v.S.redline * 0.55) { s.pop = 0.09; const L = D.L / 2; for (const [ex, ey, er, dz = 0] of (D.x && D.x.ex) || []) for (const sx of ex ? [1, -1] : [1]) { if (R() < 0.25) continue; const lx = sx * ex, lz = -L - 0.1 + dz, c = v.S.centerOff, px = v.x + sn * (lz + c) + cs * lx, pz = v.z + cs * (lz + c) - sn * lx, py = v.y + ey, r = er * (1.5 + R() * 1.3); this.sparks.glow(px, py, pz, wx, 0, wz, 0.07, r, 9, 3.2, 0.8); this.sparks.glow(px - sn * r * 1.3, py, pz - cs * r * 1.3, wx * 0.97, 0.2, wz * 0.97, 0.10, r * 1.5, 5, 1.3, 0.2); this.sparks.glow(px, py, pz, wx, 0, wz, 0.05, er * 0.9, 2.5, 4, 12); } } else s.pop -= dt;
    // 바닥이 노면에 닿을 때
    if (sp > 30 && !this.wet) for (let i = 2; i < 4; i++) if (v.sus[i] > v.S.tr * 1.05 && R() < 0.5) for (let q = 0; q < 2; q++) this.sparks.add(v.px[i] + (R() - 0.5) * 0.7, v.gh[i] + 0.03, v.pz[i] + (R() - 0.5) * 0.7, wx * (0.5 + R() * 0.4) + (R() - 0.5) * 3, 0.6 + R() * 2.4, wz * (0.5 + R() * 0.4) + (R() - 0.5) * 3, 0.35 + R() * 0.6, v.gh[i]);
    // 벽을 긁을 때
    if (v.scr > 0) { const n = Math.min(6, v.scr * 0.25 * this.rate); for (let q = 0; q < n; q++) this.sparks.add(v.scx, v.y + 0.25 + R() * 0.45, v.scz, wx * (0.4 + R() * 0.5) + v.snx * (1 + R() * 3) + (R() - 0.5) * 2, R() * 3.2, wz * (0.4 + R() * 0.5) + v.snz * (1 + R() * 3) + (R() - 0.5) * 2, 0.25 + R() * 0.55, v.y); v.scr = 0; }
  }
  // 부딪힌 곳의 불꽃과 먼지
  burst(x, y, z, imp, vx = 0, vz = 0) { const n = Math.min(26, imp * 5) * this.rate; for (let i = 0; i < n; i++) this.sparks.add(x, y + 0.3 + R() * 0.4, z, vx * 0.6 + (R() - 0.5) * 9, R() * 5, vz * 0.6 + (R() - 0.5) * 9, 0.3 + R() * 0.6, y); for (let i = 0; i < Math.min(5, imp); i++) this.puffs.add(x, y + 0.4, z, vx * 0.3 + (R() - 0.5) * 2, 0.5 + R(), vz * 0.3 + (R() - 0.5) * 2, [0.55, 0.54, 0.52], 0.16, 0.3, 1.8, 0.8 + R() * 0.7, 0.2, 1.8, y); }
  // o: { cam, veh, car(차체), half, rivals, play }
  update(dt, o) {
    const c = o.cam.position; if (this.first || c.distanceToSquared(this.cp) > 400) { this.cv.set(0, 0, 0); this.first = false; } else if (dt > 1e-4) this.cv.lerp(V_.subVectors(c, this.cp).divideScalar(dt), Math.min(1, dt * 14)); this.cp.copy(c);
    if (o.play) { this.wheels(o.veh, o.D, dt, 1, true); if (o.rivals) for (const q of o.rivals.cars) { const d = Math.hypot(q.x - c.x, q.z - c.z); this.wheels(q.v, q.D, dt, clamp(1.25 - d / 90, 0, 0.8), d < 130); } this.puffs.update(dt, this.wind); this.sparks.update(dt); this.marks.flush(); }
    if (o.car) { fxU.uCarI.value.copy(o.car.matrixWorld).invert(); fxU.uCarH.value.set(...o.half); } else fxU.uCarH.value.x = 0;
    this.fall.update(o.play ? dt : 0, o.cam, this.cv);
  }
}
const V_ = new V3();
