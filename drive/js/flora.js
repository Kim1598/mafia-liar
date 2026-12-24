// 자연물: 잎 카드 나무, 먼 숲(구운 그림판), 바람에 흔들리는 풀, 바위
import * as THREE from '../lib/three.module.min.js';
import { rng, GeoBuilder, clamp } from './util.js';
import { canvas, toTex } from './textures.js';
import { mat, hook, isLow, ctx } from './gfx.js';
import { NOISE, SNOWP, snowC } from './scenery.js';
import { TEX } from './surface.js';

// 종류: 0 활엽 1 침엽 2 벚나무 3 야자 4 눈 덮인 침엽 5 덤불 6 마른 덤불 7 단풍 든 활엽(활엽과 같은 모양)
const KIND = ['broad', 'pine', 'cherry', 'palm', 'pine', 'bush', 'dry', 'broad'];
export const PAL = {
  summer: [0x5f7f35, 0x6d8c3c, 0x527030, 0x7d9440, 0x486a34], autumn: [0x6f7f35, 0xb8902f, 0xc0642a, 0x8f8c3a, 0xa84a26, 0xd09a34], cherry: [0xf2bccb, 0xf7d3dc, 0xeaa6bb, 0xf9e2e6, 0xf0b4c6],
  pine: [0x3f5e30, 0x4a6a36, 0x37542c, 0x456233], palm: [0x6f8f3a, 0x7f9a42, 0x5f8034], bush: [0x557432, 0x64803a, 0x4a6a2e], dry: [0x9a8a5a, 0xa89664, 0x867448, 0x7c7a48],
};
const palOf = (k, p) => (k === 1 || k === 4 ? PAL.pine : k === 2 ? PAL.cherry : k === 3 ? PAL.palm : k === 5 ? PAL.bush : k === 6 ? PAL.dry : k === 7 ? PAL.autumn : p || PAL.summer);

let leafT = {};
function leafTex(kind) {
  if (leafT[kind]) return leafT[kind];
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng({ pine: 5, cherry: 12, palm: 3, dry: 17, bush: 8 }[kind] || 8), H = S / 2; let fill = [150, 170, 120];
  if (kind === 'palm') { // 깃 모양 잎 한 장 (세로로 길게)
    fill = [120, 150, 70]; g.lineCap = 'round'; for (let i = 0; i < 62; i++) { const y = 250 - i * 3.9, w = Math.sin(clamp(i / 62, 0.03, 1) * Math.PI * 0.94) * 112 + 6; for (const s of [-1, 1]) { const l = 0.62 + r() * 0.4; g.strokeStyle = `rgb(${190 * l},${212 * l},${130 * l})`; g.lineWidth = 4.6; g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + s * w * 0.6, y - 12, 128 + s * w, y + 4 + r() * 12); g.stroke(); } } g.strokeStyle = '#b9b48a'; g.lineWidth = 5; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 8); g.stroke();
  } else if (kind === 'dry') { fill = [150, 138, 100]; g.lineCap = 'round'; for (let i = 0; i < 190; i++) { const a = r() * 6.283, l = 50 + r() * 70, x = 128 + (r() - 0.5) * 60, y = 128 + (r() - 0.5) * 60, v = 0.6 + r() * 0.45; g.strokeStyle = `rgb(${225 * v},${205 * v},${160 * v})`; g.lineWidth = 1.4 + r() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 24, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } else {
    const n = kind === 'pine' ? 560 : kind === 'cherry' ? 520 : 640; if (kind === 'cherry') fill = [225, 200, 205];
    g.strokeStyle = kind === 'cherry' ? 'rgba(70,52,48,.9)' : 'rgba(80,70,50,.8)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i * 0.9 + r(); g.beginPath(); g.moveTo(H, H); g.quadraticCurveTo(H + Math.cos(a + 0.3) * 50, H + Math.sin(a + 0.3) * 50, H + Math.cos(a) * 96, H + Math.sin(a) * 96 * (kind === 'pine' ? 0.6 : 1)); g.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, clump = 0.72 + 0.28 * Math.sin(a * 5 + 1.3), d = Math.sqrt(r()) * 116 * clump, x = H + Math.cos(a) * d, y = H + Math.sin(a) * d * (kind === 'pine' ? 0.62 : 1), l = 0.5 + 0.5 * (i / n) + (r() - 0.5) * 0.22;
      g.save(); g.translate(x, y); g.rotate(r() * 6.283);
      if (kind === 'pine') { g.fillStyle = `rgb(${200 * l},${222 * l},${172 * l})`; g.fillRect(-13, -1.6, 26, 3.2); }
      else if (kind === 'cherry') { const v = 0.72 + 0.3 * l; g.fillStyle = `rgb(${255 * v},${236 * v},${240 * v})`; for (let q = 0; q < 5; q++) { g.rotate(1.2566); g.beginPath(); g.ellipse(5.4, 0, 5.6, 4.1, 0, 0, 6.283); g.fill(); } g.fillStyle = `rgba(190,60,95,${0.55 * v})`; g.beginPath(); g.arc(0, 0, 2.3, 0, 7); g.fill(); }
      else { g.fillStyle = `rgb(${198 * l},${224 * l},${166 * l})`; g.beginPath(); g.ellipse(0, 0, 8 + r() * 4, 3.6 + r() * 2, 0, 0, 6.283); g.fill(); g.strokeStyle = `rgba(255,255,220,${0.16 * l})`; g.lineWidth = 1; g.beginPath(); g.moveTo(-8, 0); g.lineTo(9, 0); g.stroke(); }
      g.restore();
    }
  }
  // 투명부 색을 잎 색으로 채워 테두리 검은 선 방지
  const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = fill[0]; d[i + 1] = fill[1]; d[i + 2] = fill[2]; } g.putImageData(im, 0, 0);
  const t = toTex(c, false); t.userData.keep = true; return leafT[kind] = t;
}
// 잎 뭉치 카드들
function canopy(kind, n) {
  const r = rng(kind === 'pine' ? 21 : kind === 'cherry' ? 47 : 33), pos = [], nor = [], uv = [], col = [], idx = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3();
  const card = (x, y, z, s, sy, cy, ao, bend) => {
    const b = pos.length / 3, ny = bend ? 3 : 2; for (let k = 0; k < ny; k++) for (const px of [-1, 1]) { const f = k / (ny - 1), py = f * 2 - 1; v.set(px * s, py * sy, bend ? -bend * f * f : 0).applyQuaternion(q); v.x += x; v.y += y; v.z += z; pos.push(v.x, v.y, v.z); const l = Math.hypot(v.x, v.y - cy, v.z) || 1; nor.push(v.x / l, (v.y - cy) / l * 0.8 + 0.25, v.z / l); uv.push(px * 0.5 + 0.5, f); const t = ao * (0.85 + r() * 0.3); col.push(t, t, t); }
    for (let k = 0; k < ny - 1; k++) { const a = b + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  };
  if (kind === 'palm') { const m = Math.max(9, n >> 2); for (let i = 0; i < m; i++) { const a = i * 2.39996, up = 0.9 - (i / m) * 1.5; e.set(Math.PI / 2 - up, a, 0, 'YXZ'); q.setFromEuler(e); const L = 1.7; v.set(0, L, 0).applyQuaternion(q); card(v.x, 8.3 + v.y, v.z, 0.62, L, 7.4, 0.75 + 0.3 * r(), 1.1 + (i / m) * 0.8); } } else
    for (let i = 0; i < n; i++) {
      let x, y, z, s, cy = 4.3, ao; const a = i * 2.39996, f = (i + 0.5) / n;
      if (kind === 'pine') { const h = 1.2 + f * 6.6, rad = (1 - f) * 1.75 + 0.1; x = Math.cos(a) * rad * 0.75; z = Math.sin(a) * rad * 0.75; y = h; s = 0.75 + (1 - f) * 1.35; e.set(-0.9 + (r() - 0.5) * 0.6, a + Math.PI / 2, (r() - 0.5) * 0.4, 'YXZ'); cy = y - 1; ao = 0.55 + 0.45 * f; }
      else if (kind === 'bush' || kind === 'dry') { const u = 1 - f * 0.95, rr = Math.sqrt(1 - u * u * 0.8); x = Math.cos(a) * rr * 0.62; z = Math.sin(a) * rr * 0.62; y = 0.22 + u * 0.62; s = 0.5 + r() * 0.3; e.set(r() * 1.2 - 0.6, r() * 6.28, r() * 1.2 - 0.6); cy = 0.1; ao = 0.55 + 0.5 * u; }
      else if (kind === 'cherry') { const g = i % 6, ga = g * 1.047 + 0.4, gr = g === 5 ? 0.2 : 1.55, u = 1 - 2 * r(), t = r() * 6.283, rr = Math.sqrt(1 - u * u), R = 1.15 * (0.55 + 0.45 * r()); x = Math.cos(ga) * gr + Math.cos(t) * rr * R * 1.15; z = Math.sin(ga) * gr + Math.sin(t) * rr * R * 1.15; y = 3.75 + (g === 5 ? 0.75 : 0.1 * Math.sin(g * 2.1)) + u * R * 0.72; s = 0.78 + r() * 0.5; e.set(r() * 6.28, r() * 6.28, 0); cy = 3.3; ao = clamp(0.55 + (y - 2.6) / 3.4, 0.5, 1); }
      else { const u = 1 - 2 * f, rr = Math.sqrt(1 - u * u), k = 0.62 + r() * 0.38, lump = 0.86 + 0.22 * Math.sin(a * 3 + u * 5) + 0.12 * Math.sin(a * 5 - u * 9); x = Math.cos(a) * rr * 1.85 * k * lump; y = 4.7 + u * 1.75 * k * lump; z = Math.sin(a) * rr * 1.85 * k * lump; s = 0.95 + r() * 0.65; e.set(r() * 6.28, r() * 6.28, 0); ao = clamp(0.45 + (y - 3.0) / 5, 0.4, 1); }
      q.setFromEuler(e); card(x, y, z, s, s, cy, ao, 0);
    }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
function trunk(kind, hi) {
  const tb = new GeoBuilder(), cy = (rt, rb, h, n, o, c) => tb.add(new THREE.CylinderGeometry(rt, rb, h, n, 1, true), { ...o, color: c });
  if (kind === 'pine') cy(0.05, 0.17, 6.5, 5, { y: 3.2 }, 0x4a3a2c);
  else if (kind === 'palm') { for (let k = 0; k < 6; k++) cy(0.12 - k * 0.006, 0.15 - k * 0.006, 1.45, hi ? 8 : 5, { x: 0.05 * k * k * 0.35, y: 0.7 + k * 1.38, rz: -0.03 * k }, k % 2 ? 0x8a7a62 : 0x7a6b55); }
  else if (kind === 'cherry') { cy(0.13, 0.24, 1.9, hi ? 8 : 6, { y: 0.9 }, 0x3b2e2a); for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4; cy(0.05, 0.12, 2.5, hi ? 6 : 4, { x: Math.cos(a) * 0.72, y: 2.75, z: Math.sin(a) * 0.72, rz: -Math.cos(a) * 0.68, rx: Math.sin(a) * 0.68 }, 0x3f322d); } }
  else if (kind === 'broad') { cy(0.10, 0.19, 3.2, hi ? 8 : 5, { y: 1.6 }, 0x55483b); for (let k = 0; k < (hi ? 4 : 3); k++) cy(0.035, 0.08, 2.0, hi ? 5 : 3, { x: Math.cos(k * 1.7) * 0.5, y: 3.7, z: Math.sin(k * 1.7) * 0.5, rz: -Math.cos(k * 1.7) * 0.55, rx: Math.sin(k * 1.7) * 0.55 }, 0x55483b); }
  return tb.empty ? null : tb.build();
}
function leafMat(kind, snow) {
  const a2c = !isLow(), m = mat({ map: leafTex(kind), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75, envMapIntensity: 0.8 }); m.shadowSide = THREE.DoubleSide; if (a2c) { m.alphaToCoverage = true; m.defines = { ...m.defines, A2C: '' }; }
  return hook(m, 'leaf' + kind + (snow ? 's' : '') + isLow(), {
    normal: 'normal=normalize(vNormal);', pars: NOISE + '\nuniform float uTime;' + SNOWP, vpars: 'uniform float uTime;',
    // 멀리서 잎이 성겨지지 않게 밉 단계만큼 덮개를 키운다
    color: `{ vec2 mx=dFdx(vMapUv)*256., my=dFdy(vMapUv)*256.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(mx,mx),dot(my,my))))*.22; ${snow ? `{ vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); float sn=smoothstep(.05,.62,wn.y+(vn_(vWPos.xz*2.3+vWPos.y)-.5)*.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.86,.92),sn*.92); }` : snowC(0.85)} }`,
    vbegin: `#ifdef USE_INSTANCING\n { float ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.9; ${kind === 'broad' || kind === 'cherry' ? 'float a9=atan(transformed.z,transformed.x); transformed.xz*=1.+.15*sin(a9*2.+ph*3.)+.10*sin(a9*3.-ph*5.); transformed.y*=1.+.10*sin(ph*7.);' : ''} transformed.xz+=vec2(sin(uTime*1.3+ph+position.y),cos(uTime*1.1+ph))*${kind === 'palm' ? '.05' : '.035'}*max(position.y-1.5,0.)*.4; }\n#endif`,
    end: `#if NUM_DIR_LIGHTS > 0\n { float bk_=max(dot(-normalize(vNormal),directionalLights[0].direction),0.); float sh2_=1.;\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1\n if(receiveShadow) sh2_=sunShadow();\n#endif\n reflectedLight.directDiffuse+=diffuseColor.rgb*${kind === 'cherry' ? 'vec3(1.1,.85,.9)' : 'vec3(1.15,1.1,.45)'}*directionalLights[0].color*bk_*sh2_*${kind === 'cherry' ? '.24' : '.16'}; }\n#endif`,
  });
}
const CARDS = { broad: [18, 36, 60], pine: [18, 36, 60], cherry: [24, 48, 78], palm: [36, 40, 52], bush: [6, 9, 14], dry: [5, 7, 10] };
// list: [{x,y,z,s,k}]
export function trees(scene, list, quality, seed = 1, palette = PAL.summer, cell = 120) {
  const r = rng(seed), out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(), col = new THREE.Color(), hi = quality === 'high', qi = hi ? 2 : quality === 'mid' ? 1 : 0;
  for (const kk of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const L = list.filter(t => (t.k | 0) === kk); if (!L.length) continue; const kind = KIND[kk], pal = palOf(kk, palette);
    const lm = leafMat(kind, kk === 4), tg = trunk(kind, hi), tm = tg ? mat({ vertexColors: true, roughness: 0.95 }) : null, cg = canopy(kind, CARDS[kind][qi]), cellsM = {};
    // 구역별로 나눠 시야 밖 나무는 그리지 않는다
    for (const t of L) { const k = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell); (cellsM[k] = cellsM[k] || []).push(t); }
    for (const A of Object.values(cellsM)) {
      const T = tg ? new THREE.InstancedMesh(tg, tm, A.length) : null, C = new THREE.InstancedMesh(cg, lm, A.length);
      A.forEach((t, i) => { e.set(0, r() * 6.28, 0); q.setFromEuler(e); p.set(t.x, t.y || 0, t.z); sv.set(t.s, t.s * r.range(0.9, 1.15), t.s); m.compose(p, q, sv); if (T) T.setMatrixAt(i, m); C.setMatrixAt(i, m); col.set(r.pick(pal)); col.multiplyScalar(0.9 + r() * 0.35); C.setColorAt(i, col); });
      for (const M of [T, C]) if (M) { M.castShadow = true; M.computeBoundingSphere(); scene.add(M); out.push(M); } C.receiveShadow = true; if (T) T.name = 'trunk'; C.name = 'crown';
    }
  }
  return out;
}

// ───────── 먼 숲: 나무 한 그루를 그림으로 구워 카메라를 향하는 판으로 ─────────
const BOX = { broad: [5.6, 7.3], pine: [4.4, 8.8], cherry: [7.4, 6.4], palm: [7.6, 10.6], bush: [2.6, 1.8], dry: [2.4, 1.6] }, imp = {};
function impostor(kind, snow) {
  const key = kind + (snow ? 's' : ''); if (imp[key]) return imp[key]; const R = ctx.renderer, [w, h] = BOX[kind], n = isLow() ? 128 : 256, rt = new THREE.WebGLRenderTarget(n, n, { type: ctx.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), S = new THREE.Scene(), cam = new THREE.OrthographicCamera(-w / 2, w / 2, h, 0, 0.1, 40); cam.position.set(0, 0, 20);
  const c = new THREE.Mesh(canopy(kind, CARDS[kind][2]), new THREE.MeshBasicMaterial({ map: leafTex(kind), alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, fog: false })), tg = trunk(kind, true); S.add(c); if (tg) S.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  const rt0 = R.getRenderTarget(), cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), sm = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setClearColor(kind === 'cherry' ? 0xa09094 : 0x4a553a, 0); R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.setRenderTarget(rt0); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = sm; S.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  rt.texture.userData.keep = true; return imp[key] = rt.texture;
}
export function forest(scene, list, quality, seed = 1, palette = PAL.summer, cell = 190) {
  if (!list.length) return []; const r = rng(seed), out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sv = new THREE.Vector3(), col = new THREE.Color(), a2c = !isLow();
  for (const kk of [0, 1, 2, 3, 4, 6, 7]) {
    const L = list.filter(t => (t.k | 0) === kk); if (!L.length) continue; const kind = KIND[kk], pal = palOf(kk, palette), [w, h] = BOX[kind], snow = kk === 4, g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
    const mt = mat({ map: impostor(kind), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.7 }); if (a2c) { mt.alphaToCoverage = true; mt.defines = { ...mt.defines, A2C: '' }; }
    const FACE = d => `#ifdef USE_INSTANCING\n { vec2 tc=${d}; tc/=max(length(tc),.001); transformed=vec3(tc.y*position.x,position.y,-tc.x*position.x); }\n#endif`;
    hook(mt, 'imp' + kind + (snow ? 's' : '') + isLow(), { vpars: 'varying float vFl;', vbegin: FACE('cameraPosition.xz-instanceMatrix[3].xz') + '\n#ifdef USE_INSTANCING\n vFl=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.53)>.5?1.:-1.; vMapUv.x=(vMapUv.x-.5)*vFl+.5;\n#endif', pars: NOISE + '\nvarying float vFl;' + SNOWP,
      color: `{ vec2 mx=dFdx(vMapUv)*256., my=dFdy(vMapUv)*256.; diffuseColor.a*=1.+max(0.,.5*log2(max(dot(mx,mx),dot(my,my))))*.25; ${snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90),smoothstep(.28,.62,vn_(vMapUv*vec2(15.,19.)+vWPos.xz*.1)+(vMapUv.y-.5)*.25)*.85);' : `if(uSnow>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90),uSnow*.75*smoothstep(.30,.62,vn_(vMapUv*vec2(15.,19.)+vWPos.xz*.1)));`} }`,
      normal: '{ vec2 q=(vMapUv-vec2(.5,.45))*2.; q.x*=vFl; vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); normal=normalize(vec3(q.x*.95,0.,.62)+up*(q.y*.6+.42)); }' });
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mt.map, alphaTest: 0.4, side: THREE.DoubleSide }); hook(dm, 'impd', { vpars: 'uniform vec3 uSunDir;', vbegin: FACE('uSunDir.xz') });
    const cellsM = {}; for (const t of L) { const k = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell); (cellsM[k] = cellsM[k] || []).push(t); }
    for (const A of Object.values(cellsM)) {
      const M = new THREE.InstancedMesh(g, mt, A.length); A.forEach((t, i) => { p.set(t.x, t.y || 0, t.z); sv.set(t.s, t.s * r.range(0.88, 1.16), t.s); m.compose(p, q, sv); M.setMatrixAt(i, m); col.set(r.pick(pal)).multiplyScalar(0.85 + r() * 0.4); M.setColorAt(i, col); });
      M.castShadow = quality === 'high'; M.customDepthMaterial = dm; M.receiveShadow = false; M.name = 'forest'; M.computeBoundingSphere(); M.boundingSphere.radius += 6; scene.add(M); out.push(M);
    }
  }
  return out;
}

// ───────── 풀: 화면 가까운 구간만 그리는 잎 다발 ─────────
export const L_DETAIL = 3; // 거울·반사·환경맵에는 그리지 않는 층
let bladeG = null;
function blades(n) {
  if (bladeG) return bladeG; const r = rng(77), pos = [], nor = [], col = [], idx = [];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.16, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.016 + r() * 0.016, h = 0.6 + r() * 0.5, la = r() * 6.283, ln = 0.10 + r() * 0.34, c = Math.cos(a + 1), s = Math.sin(a + 1), b = pos.length / 3; pos.push(x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + Math.cos(la) * ln, h, z + Math.sin(la) * ln); for (let k = 0; k < 3; k++) { nor.push(Math.cos(la) * 0.22, 0.97, Math.sin(la) * 0.22); const v = k === 2 ? 1.25 : 0.42; col.push(v, v, v); } idx.push(b, b + 1, b + 2); }
  const g = bladeG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// pts: Float32Array [x, y, z, 높이, 회전, 색] × n. 반환: { mesh, x, z, r }
export function grassPatch(root, pts, mat_) {
  const n = pts.length / 6; if (!n) return null; const src = bladeG, g = new THREE.InstancedBufferGeometry(); g.index = src.index; for (const k of ['position', 'normal', 'color']) g.setAttribute(k, src.attributes[k]); const ib = new THREE.InstancedInterleavedBuffer(pts, 6); g.setAttribute('ofs', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('tnt', new THREE.InterleavedBufferAttribute(ib, 2, 4)); g.instanceCount = n;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < pts.length; i += 6) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
  const R = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), R); const M = new THREE.Mesh(g, mat_); M.layers.set(L_DETAIL); M.receiveShadow = true; M.name = 'blades'; M.matrixAutoUpdate = false; root.add(M); return { mesh: M, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: R };
}
export function grassMat(quality, color = 0x7c9a48, tip = 0xb9b868, far = 60, flower = 0) {
  blades(quality === 'high' ? 9 : 6); const c = new THREE.Color(color), t = new THREE.Color(tip), fl = new THREE.Color(flower || 0xffffff);
  return hook(mat({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 }), 'blade' + quality, {
    vpars: 'attribute vec4 ofs; attribute vec2 tnt; uniform float uTime; uniform float uFar; uniform vec3 uGc; uniform vec3 uGt; uniform vec3 uGf; varying float vTip;',
    vbegin: `{ float dc=distance(cameraPosition.xz,ofs.xz), k=smoothstep(uFar,uFar*.55,dc), c=cos(tnt.x), s=sin(tnt.x), y1=position.y; vec3 p=position; p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z)*(.55+ofs.w*1.6); p.y*=ofs.w; float w=sin(uTime*1.7+ofs.x*.35+ofs.z*.5)*.6+sin(uTime*4.1+ofs.z*1.3+tnt.x)*.22; p.x+=w*.22*y1*y1*ofs.w; p.z+=w*.12*y1*y1*ofs.w; transformed=p*k+ofs.xyz; vTip=y1; vColor.rgb*=mix(uGc,uGt,fract(tnt.y)*.8)*(.75+.5*fract(tnt.y*7.)); if(tnt.y>=1.&&y1>.5) vColor.rgb=uGf*(.8+.3*fract(tnt.y*3.)); }`,
    pars: NOISE + SNOWP, normal: 'normal=normalize(vNormal);', color: `{ vec2 g=vWPos.xz; diffuseColor.rgb*=.62+.72*(vn_(g*.011)*.38+vn_(g*.047+7.)*.30+vn_(g*.23+3.)*.32); if(uSnow>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),uSnow*.7); }`,
  }, { uFar: { value: far }, uGc: { value: c }, uGt: { value: t }, uGf: { value: fl } });
}

// ───────── 바위 ─────────
let rockG = null;
export function rocks(scene, list, quality, color = 0xb9ab98, seed = 5, snow = false) {
  if (!list.length) return; const r = rng(seed);
  if (!rockG) rockG = [0, 1].map(v => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, q = new THREE.Vector3(), H = (x, y, z) => { const s = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7 + v * 9) * 43758.5; return s - Math.floor(s); }; for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const a = Math.max(Math.abs(q.x + 0.3 * q.y), Math.abs(q.y * 1.1), Math.abs(q.z - 0.25 * q.x)), k = 0.86 / Math.pow(a, 0.55) * (0.86 + 0.2 * H(q.x, q.y, q.z)); p.setXYZ(i, q.x * k, q.y * k * 0.72, q.z * k); } g.computeVertexNormals(); return g; });
  const T = TEX.rock(), m = hook(mat({ map: T.map, normalMap: isLow() ? null : T.normalMap, color, roughness: 0.95 }), 'rock' + (snow ? 1 : 0) + isLow(), { pars: NOISE + SNOWP, color: `{ vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); vec2 rv=abs(wn.y)>.6?vWPos.xz:abs(wn.x)>abs(wn.z)?vWPos.zy:vWPos.xy; diffuseColor.rgb=diffuse*texture2D(map,rv*.33).rgb*(.7+.6*vn_(vWPos.xz*.5)); ${snow ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.86,.92),smoothstep(.25,.6,wn.y+(vn_(vWPos.xz*1.7)-.5)*.5));' : snowC()} }` });
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sv = new THREE.Vector3(), cells = {}; list.forEach((t, i) => { const k = Math.floor(t.x / 220) + ',' + Math.floor(t.z / 220) + ',' + (i & 1); (cells[k] = cells[k] || []).push(t); });
  for (const [k, A] of Object.entries(cells)) { const I = new THREE.InstancedMesh(rockG[+k.slice(-1)], m, A.length); A.forEach((t, i) => { e.set(r() * 0.5 - 0.25, r() * 6.28, r() * 0.5 - 0.25); q.setFromEuler(e); p.set(t.x, t.y, t.z); sv.set(t.s * r.range(0.8, 1.35), t.s * r.range(0.7, 1.2) * (t.h || 1), t.s * r.range(0.8, 1.25)); M4.compose(p, q, sv); I.setMatrixAt(i, M4); }); I.castShadow = I.receiveShadow = true; I.name = 'rock'; I.computeBoundingSphere(); scene.add(I); }
}
