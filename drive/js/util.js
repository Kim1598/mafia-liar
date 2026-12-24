// 공통 수학/지오메트리 유틸
import * as THREE from '../lib/three.module.min.js';

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
export const approach = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));
export const damp = (v, t, rate, dt) => v + (t - v) * (1 - Math.exp(-rate * dt));
export const sign = v => (v > 0 ? 1 : v < 0 ? -1 : 0);

// 결정적 난수 (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// 여러 조각을 변환/정점색을 구워 하나의 지오메트리로 합친다 (드로우콜 절약)
export class GeoBuilder {
  constructor() { this.parts = []; }
  add(g, o = {}) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'YXZ');
    _q.setFromEuler(_e);
    _p.set(o.x || 0, o.y || 0, o.z || 0);
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.color || o.color !== undefined) {
      _c.set(o.color ?? 0xffffff);
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    g.userData.p = o.p || 0;
    if (o.uvs) { // uv 스케일/오프셋
      const uv = g.attributes.uv.array;
      for (let i = 0; i < uv.length; i += 2) { uv[i] = uv[i] * o.uvs[0] + (o.uvs[2] || 0); uv[i + 1] = uv[i + 1] * o.uvs[1] + (o.uvs[3] || 0); }
    }
    this.parts.push(g);
    return g;
  }
  box(w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), o); }
  cyl(rt, rb, h, seg, o) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), o); }
  // 바닥에 붙는 직사각형 (길이 방향 = heading)
  flat(cx, cz, len, wid, h, y, color) {
    return this.add(new THREE.PlaneGeometry(wid, len), { x: cx, y, z: cz, rx: -Math.PI / 2, ry: h, color });
  }
  // 바닥 다각형 (xz 점 배열)
  poly(pts, y, color) {
    const n = pts.length, pos = [], idx = [];
    let area = 0;
    for (let i = 0; i < n; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % n]; area += x1 * z2 - x2 * z1; pos.push(x1, y, z1); }
    for (let i = 1; i < n - 1; i++) { if (area > 0) idx.push(0, i + 1, i); else idx.push(0, i, i + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    return this.add(g, { color });
  }
  get empty() { return this.parts.length === 0; }
  build(withPaint = false) { return merge(this.parts, withPaint); }
}

// 넓은 바닥을 잘게 나눈 격자. 아주 큰 삼각형은 깊이 오차로 바로 위의 노면을 덮을 수 있다.
// 안쪽은 cell 간격, 바깥은 far 미터까지 점점 크게
export function flatGrid(x0, z0, x1, z1, cell = 100, far = 0) {
  const ax = (a, b) => { const A = [], n = Math.max(1, Math.round((b - a) / cell)); for (let i = 0; i <= n; i++) A.push(a + (b - a) * i / n); let s = cell, l = a, h = b; while (far && l > a - far) { s *= 1.7; l = Math.max(a - far, l - s); h = Math.min(b + far, h + s); A.unshift(l); A.push(h); } return A; };
  const X = ax(x0, x1), Z = ax(z0, z1), W = X.length, pos = [], uv = [], nor = [], idx = []; for (const z of Z) for (const x of X) { pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(x / 3.6, z / 3.6); }
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export function merge(parts, withPaint = false) {
  let nv = 0, ni = 0;
  for (const g of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  const idx = nv > 65000 ? new Uint32Array(ni) : new Uint16Array(ni);
  const paint = withPaint ? new Float32Array(nv) : null;
  let vo = 0, io = 0;
  for (const g of parts) {
    const a = g.attributes, n = a.position.count;
    if (paint) paint.fill(g.userData.p || 0, vo, vo + n);
    pos.set(a.position.array.subarray(0, n * 3), vo * 3);
    nor.set(a.normal.array.subarray(0, n * 3), vo * 3);
    uv.set(a.uv.array.subarray(0, n * 2), vo * 2);
    col.set(a.color.array.subarray(0, n * 3), vo * 3);
    if (g.index) { const ia = g.index.array; for (let i = 0; i < g.index.count; i++) idx[io++] = ia[i] + vo; }
    else for (let i = 0; i < n; i++) idx[io++] = vo + i;
    vo += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (paint) out.setAttribute('paint', new THREE.BufferAttribute(paint, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

// 둥근 사각형 Shape (xz 좌표, shape y = -z)
export function rrectPath(path, x0, z0, x1, z1, r, seg = 8) {
  const pts = [];
  const corners = [[x1 - r, z0 + r, -Math.PI / 2, 0], [x1 - r, z1 - r, 0, Math.PI / 2], [x0 + r, z1 - r, Math.PI / 2, Math.PI], [x0 + r, z0 + r, Math.PI, Math.PI * 1.5]];
  for (const [cx, cz, a0, a1] of corners) {
    for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg; pts.push(new THREE.Vector2(cx + r * Math.cos(a), -(cz + r * Math.sin(a)))); }
  }
  path.setFromPoints(pts);
  return path;
}

export function inRRect(x, z, x0, z0, x1, z1, r) {
  if (x < x0 || x > x1 || z < z0 || z > z1) return false;
  const cx = clamp(x, x0 + r, x1 - r), cz = clamp(z, z0 + r, z1 - r);
  const dx = x - cx, dz = z - cz;
  return dx * dx + dz * dz <= r * r;
}

// OBB(차량) 대 AABB 충돌 — 침투 깊이와 법선(박스 밖으로 미는 방향) 반환
export function obbAabb(cx, cz, h, hl, hw, b, out) {
  const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
  const bcx = (b.x0 + b.x1) / 2, bcz = (b.z0 + b.z1) / 2, bhx = (b.x1 - b.x0) / 2, bhz = (b.z1 - b.z0) / 2;
  const dx = cx - bcx, dz = cz - bcz;
  const axes = [[1, 0], [0, 1], [fx, fz], [rx, rz]];
  let best = Infinity, nx = 0, nz = 0;
  for (const [ax, az] of axes) {
    const ra = hl * Math.abs(fx * ax + fz * az) + hw * Math.abs(rx * ax + rz * az);
    const rb = bhx * Math.abs(ax) + bhz * Math.abs(az);
    const d = dx * ax + dz * az;
    const ov = ra + rb - Math.abs(d);
    if (ov <= 0) return false;
    if (ov < best) { best = ov; const s = d >= 0 ? 1 : -1; nx = ax * s; nz = az * s; }
  }
  out.depth = best; out.nx = nx; out.nz = nz;
  return true;
}

// OBB 대 원(기둥/나무)
export function obbCircle(cx, cz, h, hl, hw, px, pz, r, out) {
  const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
  const dx = px - cx, dz = pz - cz;
  const lf = clamp(dx * fx + dz * fz, -hl, hl), lr = clamp(dx * rx + dz * rz, -hw, hw);
  const qx = cx + fx * lf + rx * lr, qz = cz + fz * lf + rz * lr;
  let ex = qx - px, ez = qz - pz;
  const d2 = ex * ex + ez * ez;
  if (d2 > r * r) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-4) { ex = cx - px; ez = cz - pz; const l = Math.hypot(ex, ez) || 1; out.nx = ex / l; out.nz = ez / l; out.depth = r; return true; }
  out.nx = ex / d; out.nz = ez / d; out.depth = r - d;
  return true;
}

// OBB 대 OBB
export function obbObb(ax, az, ah, ahl, ahw, bx, bz, bh, bhl, bhw, out) {
  const A = [[Math.sin(ah), Math.cos(ah)], [-Math.cos(ah), Math.sin(ah)]];
  const B = [[Math.sin(bh), Math.cos(bh)], [-Math.cos(bh), Math.sin(bh)]];
  const dx = ax - bx, dz = az - bz;
  let best = Infinity, nx = 0, nz = 0;
  for (const [x, z] of [...A, ...B]) {
    const ra = ahl * Math.abs(A[0][0] * x + A[0][1] * z) + ahw * Math.abs(A[1][0] * x + A[1][1] * z);
    const rb = bhl * Math.abs(B[0][0] * x + B[0][1] * z) + bhw * Math.abs(B[1][0] * x + B[1][1] * z);
    const d = dx * x + dz * z;
    const ov = ra + rb - Math.abs(d);
    if (ov <= 0) return false;
    if (ov < best) { best = ov; const s = d >= 0 ? 1 : -1; nx = x * s; nz = z * s; }
  }
  out.depth = best; out.nx = nx; out.nz = nz;
  return true;
}
