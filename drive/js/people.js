// 보도를 걷는 사람들: 팔다리를 셰이더로 움직이는 인스턴스. 보도 안에서만 걷고 차가 다가오면 비켜선다
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, rng } from './util.js';
import { mat, hook, U } from './gfx.js';

const TAU = Math.PI * 2;
// 부위: 0 몸통 1·2 다리 3·4 팔 5 우산 6 가방 / 색: 0 살 1 윗옷 2 바지 3 머리카락 4 신발 5 우산 6 가방 7 얼굴
function body(fine) {
  const b = new GeoBuilder(), L = [], n = fine ? 8 : 5, put = (g, limb, col, o) => { const q = b.add(g, { ...o, color: 0xffffff }); L.push([q.attributes.position.count, limb, col]); }, tube = (r0, r1, h, hs = 1) => new THREE.CylinderGeometry(r0, r1, h, n, hs, true), ball = (r, a = 8, c = 6) => new THREE.SphereGeometry(r, a, c);
  for (const s of [1, -1]) {
    const k = s > 0 ? 1 : 2; put(tube(0.086, 0.060, 0.44, fine ? 2 : 1), k, 2, { x: s * 0.082, y: 0.68 }); put(tube(0.061, 0.047, 0.42), k, 2, { x: s * 0.082, y: 0.27 });
    put(fine ? new THREE.CapsuleGeometry(0.047, 0.16, 2, 8).rotateX(Math.PI / 2) : new THREE.BoxGeometry(0.085, 0.07, 0.25), k, 4, { x: s * 0.085, y: 0.038, z: 0.045, sy: 0.82 });
    put(tube(0.056, 0.037, 0.55, fine ? 3 : 1), k + 2, 1, { x: s * 0.202, y: 1.085 }); if (fine) put(ball(0.059), k + 2, 1, { x: s * 0.196, y: 1.352, sy: 0.9 }); put(fine ? ball(0.041, 6, 4) : new THREE.BoxGeometry(0.06, 0.08, 0.05), k + 2, 0, { x: s * 0.202, y: 0.782, sy: 1.2 });
  }
  if (fine) put(ball(0.158, 10, 6), 0, 2, { y: 0.86, sz: 0.66, sy: 0.72 });
  const pts = fine ? [[0.176, 0.80], [0.174, 0.90], [0.152, 1.03], [0.172, 1.22], [0.186, 1.33], [0.165, 1.395], [0.105, 1.435], [0.052, 1.452]] : [[0.17, 0.80], [0.15, 1.02], [0.21, 1.34], [0.06, 1.45]];
  put(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), fine ? 12 : 6), 0, 1, { sz: 0.66 }); put(new THREE.CylinderGeometry(0.046, 0.054, 0.12, 7, 1, true), 0, 0, { y: 1.475 });
  put(ball(0.104, fine ? 14 : 6, fine ? 10 : 5), 0, 7, { y: 1.605, z: 0.012, sy: 1.18, sx: 0.90 }); put(new THREE.SphereGeometry(0.119, fine ? 14 : 6, fine ? 8 : 4, 0, TAU, 0, 1.78), 0, 3, { y: 1.614, z: 0.004, sy: 1.14, sx: 0.93, rx: -0.68 });
  put(new THREE.BoxGeometry(0.27, 0.36, 0.13), 6, 6, { y: 1.19, z: -0.185 }); put(new THREE.ConeGeometry(0.56, 0.24, fine ? 10 : 6, 1, true), 5, 5, { x: 0.05, y: 2.03, z: 0.06, rx: -0.24, rz: 0.09 }); put(new THREE.CylinderGeometry(0.009, 0.009, 0.94, 4, 1, true), 5, 4, { x: 0.092, y: 1.62, z: 0.165, rx: -0.24, rz: 0.09 });
  const g = b.build(), a = new Float32Array(g.attributes.position.count * 2); let i = 0; for (const [c, l, k] of L) for (let j = 0; j < c; j++, i++) { a[i * 2] = l; a[i * 2 + 1] = k; } g.setAttribute('part', new THREE.BufferAttribute(a, 2)); g.deleteAttribute('color'); return g;
}
const VP = 'varying vec4 vFace; attribute vec2 part; attribute vec4 iW; uniform float uDrops; vec2 rot_(vec2 p,float a){ float c=cos(a), s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }';
// iW: 걸음 위상, 걷는 정도(0 서 있음), 무작위 값, 가방(+2: 지붕 아래라 우산을 접음)
const VB = `{ float l=part.x, w=iW.y, h=iW.z, sd=(l==1.||l==4.)?1.:-1., ph=iW.x+(sd>0.?0.:3.14159), um=iW.w<1.5&&uDrops>0.?1.:0.; vec3 p=transformed;
  if(l==1.||l==2.){ float kn=max(0.,sin(ph-1.25))*.92*w; if(p.y<.47){ vec2 q=rot_(vec2(p.y-.47,p.z),kn); p.y=q.x+.47; p.z=q.y; } vec2 q=rot_(vec2(p.y-.87,p.z),sin(ph)*.42*w); p.y=q.x+.87; p.z=q.y; }
  else if(l==3.||l==4.){ if(l==4.) um=0.; if(p.y<1.10){ vec2 q=rot_(vec2(p.y-1.10,p.z),-(.12+.30*w)*(1.-um)-um*2.1); p.y=q.x+1.10; p.z=q.y; } vec2 q=rot_(vec2(p.y-1.36,p.z),mix(sin(ph)*.40*w,-.25,um)); p.y=q.x+1.36; p.z=q.y; p.x=mix(p.x,p.x*.62,um*smoothstep(1.36,1.12,p.y)+um*step(.12,p.z)*.0); }
  else if(l==5.) p*=um; else if(l==6.) p=mix(vec3(0.,1.2,0.),p,mod(iW.w,2.));
  else if(part.y==1.&&h>.70&&p.y<.92){ float k=(.92-p.y)/.12; p.y-=k*(h>.88?.34:.16); p.xz*=1.+k*.10; } // 긴 윗옷
  else if(part.y==3.&&fract(h*7.3)>.55&&p.z<.02&&p.y<1.60){ p.y-=.15*smoothstep(1.60,1.52,p.y); p.xz*=1.04; } // 긴 머리
  float dn=sin(ph)*.42; p.y-=.70*(1.-cos(dn))*w; transformed=p; }`;
const COL = `{ float k=part.y, h=iW.z; vec3 c=instanceColor; if(k==0.||k==7.) c=mix(vec3(.60,.38,.26),vec3(.44,.26,.17),fract(h*7.)*.6); else if(k==2.) c=h<.3?vec3(.030,.040,.075):h<.5?vec3(.022):h<.68?vec3(.09,.09,.10):h<.84?vec3(.30,.24,.16):vec3(.07,.10,.18); else if(k==3.) c=mix(vec3(.012,.010,.009),vec3(.075,.040,.022),step(.72,fract(h*13.))); else if(k==4.) c=mix(vec3(.02),vec3(.55),step(.6,fract(h*29.))); else if(k==5.) c=h<.35?vec3(.02,.025,.05):h<.55?vec3(.45,.04,.05):h<.75?vec3(.05,.20,.35):vec3(.65,.60,.50); else if(k==6.) c=mix(vec3(.03),vec3(.18,.10,.06),step(.5,fract(h*17.))); vColor.xyz=c; vFace=vec4(position-vec3(0.,1.605,.012),k==7.?1.:0.); }`;
// 눈·눈썹·코 그늘·입
const FACE = `if(vFace.w>.99&&vFace.z>0.){ vec2 f=vec2(abs(vFace.x),vFace.y); float e=length((f-vec2(.036,.006))*vec2(1.,1.7)), aa=max(fwidth(f.x),.0015); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.58,.54),smoothstep(.0145+aa,.0145-aa,e)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.018,.012,.010),smoothstep(.0085+aa,.0085-aa,length(f-vec2(.036,.005)))); diffuseColor.rgb*=1.-.75*smoothstep(.0045+aa,.0045-aa,abs(f.y-.031+(f.x-.036)*(f.x-.036)*9.))*smoothstep(.020+aa,.020-aa,abs(f.x-.037)); diffuseColor.rgb*=1.-.28*smoothstep(.012+aa,.012-aa,length((f-vec2(0.,-.026))*vec2(.8,1.8))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.12,.10),.85*smoothstep(.0055+aa,.0055-aa,abs(f.y+.058))*smoothstep(.021+aa,.021-aa,f.x)); }`;
const TOPS = [0xe9e6df, 0x23262b, 0x3b4a63, 0x8d2f2c, 0x7b8a6a, 0xc9b28a, 0x54585e, 0xf0d9c8, 0x2f5d7c, 0xd7dbe0, 0x9a6b4a, 0x6d4f78];

class Crowd {
  constructor(root, geo, cap, cast) {
    this.cap = cap; this.n = 0; this.w = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); geo.setAttribute('iW', this.w);
    const m = hook(mat({ vertexColors: false, roughness: 0.85, side: THREE.DoubleSide }), 'people', { vpars: VP, vbegin: VB, vcolor: COL, pars: 'varying vec4 vFace;', color: FACE }), o = this.mesh = new THREE.InstancedMesh(geo, m, cap); o.setColorAt(0, new THREE.Color(1, 1, 1)); o.castShadow = cast; o.receiveShadow = true; o.count = 0; o.name = 'people'; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5000); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); hook(d, 'peopled', { vpars: VP, vbegin: VB }); o.customDepthMaterial = d; root.add(o);
  }
  put(M, p) { if (this.n >= this.cap) return; const i = this.n++; M.toArray(this.mesh.instanceMatrix.array, i * 16); p.col.toArray(this.mesh.instanceColor.array, i * 3); const a = this.w.array; a[i * 4] = p.ph; a[i * 4 + 1] = p.walk; a[i * 4 + 2] = p.h0; a[i * 4 + 3] = p.bag + (p.fix ? 2 : 0); }
  end() { const m = this.mesh; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = this.w.needsUpdate = true; this.n = 0; }
}

export class People {
  // rings: 보도 한 바퀴 [{ x0, z0, x1, z1, r(모퉁이 반경), w(붐비는 정도), kid }], stops: 버스 정류장 [{ x, z, h }]
  constructor(root, rings, stops, q, y) {
    this.rings = rings; this.y = y; this.r = rng(909); this.far = q === 'high' ? 150 : q === 'mid' ? 115 : 80; this.nearD = q === 'high' ? 46 : q === 'mid' ? 30 : 16; this.root = new THREE.Group(); this.root.name = 'people'; root.add(this.root);
    this.near = new Crowd(this.root, body(true), 24, q !== 'low'); this.dist = new Crowd(this.root, body(false), 80, false); this.L = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.P = new THREE.Vector3(); this.S = new THREE.Vector3(); this.Y = new THREE.Vector3(0, 1, 0);
    for (const g of rings) { const a = g.x1 - g.x0 - 2 * g.r, b = g.z1 - g.z0 - 2 * g.r, c = g.r * Math.PI / 2; Object.assign(g, { a, b, c, len: 2 * (a + b) + 4 * c }); }
    const n = q === 'high' ? 54 : q === 'mid' ? 40 : 18; for (let i = 0; i < n; i++) this.L.push(this.make());
    for (const s of stops) for (let k = this.r.int(1, 3); k-- > 0;) { const p = this.make(), a = -1.5 + k * 1.15 + this.r.range(-0.2, 0.4); Object.assign(p, { fix: true, walk: 0, x: s.x + s.ux * a + s.nx * 0.55, z: s.z + s.uz * a + s.nz * 0.55, h: Math.atan2(s.nx, s.nz) + this.r.range(-0.7, 0.7) }); this.L.push(p); }
  }
  make() { const r = this.r; return { col: new THREE.Color(r.pick(TOPS)), h0: r(), ph: r() * TAU, walk: 1, bag: r() < 0.38 ? 1 : 0, s: 0, dir: 1, v: 1.2, off: 0, lat: 0, g: null, size: 1, x: 0, z: 0, h: 0, away: 0 }; }
  at(g, s, o) { // 둥근 사각형 둘레 위의 자리 (시계 방향)
    let u = ((s % g.len) + g.len) % g.len; const R = g.r, A = [[g.x0 + R, g.z0, 1, 0, g.a], [g.x1, g.z0 + R, 0, 1, g.b], [g.x1 - R, g.z1, -1, 0, g.a], [g.x0, g.z1 - R, 0, -1, g.b]];
    for (const [x, z, dx, dz, l] of A) { if (u < l) { o.x = x + dx * u; o.z = z + dz * u; o.dx = dx; o.dz = dz; return o; } u -= l; if (u < g.c) { const t = u / R, cx = x + dx * l - dz * R, cz = z + dz * l + dx * R, c = Math.cos(t), k = Math.sin(t); o.dx = dx * c - dz * k; o.dz = dz * c + dx * k; o.x = cx + o.dz * R; o.z = cz - o.dx * R; return o; } u -= g.c; } return o;
  }
  spawn(p, eye, first) {
    const r = this.r; for (let t = 0; t < 14; t++) {
      const g = r.pick(this.rings); if (r() > g.w || Math.abs((g.x0 + g.x1) / 2 - eye.x) > 210 || Math.abs((g.z0 + g.z1) / 2 - eye.z) > 210) continue;
      p.g = g; p.s = r() * g.len; this.at(g, p.s, p); const d = Math.hypot(p.x - eye.x, p.z - eye.z); if (d > this.far * 1.25 || d < (first ? 9 : this.far * 0.8)) continue;
      p.dir = r() < 0.5 ? 1 : -1; p.size = g.kid && r() < 0.6 ? r.range(0.70, 0.86) : r.range(0.93, 1.06); p.v = r.range(0.95, 1.5) * (0.4 + 0.6 * p.size); p.lat = p.dir * r.range(0.18, 0.46); p.away = 0; p.fix = false; return true;
    } p.g = null; return false;
  }
  update(dt, eye, car, first) {
    const { M, Q, P, S } = this, night = U.uNight.value > 0.5; let i = 0;
    for (const p of this.L) {
      i++; if (!p.fix) {
        if (night && i % 3 === 0) { p.g = null; continue; } if (!p.g || Math.hypot(p.x - eye.x, p.z - eye.z) > this.far * 1.3) { if (!first && !p.g && this.r() > dt * 2) continue; if (!this.spawn(p, eye, first)) continue; }
        // 보도로 올라온 차를 피해 건물 쪽으로 물러선다
        const cd = car ? Math.hypot(p.x - car.x, p.z - car.z) : 99; p.away += ((cd < 7 && car.off ? 1.4 : 0) - p.away) * Math.min(1, dt * 5); if (cd < 2.6 && car.off) { p.g = null; continue; }
        let v = p.v * (cd < 6 && car.off ? 0 : 1); for (const o of this.L) if (o !== p && o.g === p.g && o.dir === p.dir) { const ds = (o.s - p.s) * p.dir; if (ds > 0 && ds < 1.3 && Math.abs(o.lat - p.lat) < 0.5) v = Math.min(v, o.v * 0.92); } // 앞사람을 앞지르지 않고 뒤따른다
        p.s += p.dir * v * dt; p.ph = (p.ph + v * dt * TAU / (1.42 * p.size)) % TAU; p.walk += ((v > 0 ? 1 : 0) - p.walk) * Math.min(1, dt * 6); this.at(p.g, p.s, p); const o = p.lat + p.away; p.x -= p.dz * o; p.z += p.dx * o; p.h = Math.atan2(p.dx * p.dir, p.dz * p.dir);
      } else if (car && car.off && Math.hypot(p.x - car.x, p.z - car.z) < 3.4) continue;
      const d = Math.hypot(p.x - eye.x, p.z - eye.z); if (d > this.far) continue; Q.setFromAxisAngle(this.Y, p.h); P.set(p.x, this.y, p.z); S.setScalar(p.size); M.compose(P, Q, S); (d < this.nearD && this.near.n < this.near.cap ? this.near : this.dist).put(M, p);
    }
    this.near.end(); this.dist.end();
  }
}
