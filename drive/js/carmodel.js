// 절차적 자동차 모델 (외부 모델 파일 없음)
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder } from './util.js';

export const CAR_TYPES = [
  { name: 'sedan', L: 4.6, W: 1.82, H: 1.45, wr: 0.32, wz: [1.35, -1.35], tailY: 0.8, headY: 0.62 },
  { name: 'suv', L: 4.7, W: 1.9, H: 1.74, wr: 0.36, wz: [1.375, -1.375], tailY: 0.98, headY: 0.82 },
  { name: 'hatch', L: 4.05, W: 1.76, H: 1.5, wr: 0.31, wz: [1.3, -1.3], tailY: 0.86, headY: 0.62 },
  { name: 'taxi', L: 4.6, W: 1.82, H: 1.45, wr: 0.32, wz: [1.35, -1.35], tailY: 0.8, headY: 0.62 },
  { name: 'bus', L: 11.0, W: 2.5, H: 3.25, wr: 0.5, wz: [3.3, -2.6], tailY: 0.95, headY: 0.8 },
  { name: 'truck', L: 5.1, W: 1.74, H: 1.98, wr: 0.3, wz: [1.85, -0.8], tailY: 0.7, headY: 0.78 },
];

const GLASS = 0x1b2630, DARK = 0x18191b, TRIM = 0x2a2c2f, TIRE = 0x161616, RIM = 0xb8bcc0, PLATE = 0xf2f2ee, HEAD = 0xdfe6ea, TAIL = 0x8e1414;

function arch(pts, zc, r, y0) {
  pts.push([zc - r, y0]);
  for (let k = 0; k <= 8; k++) { const a = Math.PI - Math.PI * k / 8; pts.push([zc + r * Math.cos(a), y0 + 0.05 + r * Math.sin(a)]); }
  pts.push([zc + r, y0]);
}
function profiles(type) {
  const lower = [], T = CAR_TYPES[type];
  if (type === 0 || type === 3) {
    lower.push([-2.27, 0.26]); arch(lower, -1.35, 0.4, 0.26); arch(lower, 1.35, 0.4, 0.26);
    lower.push([2.27, 0.26], [2.33, 0.5], [2.26, 0.7], [0.98, 0.9], [-1.66, 0.96], [-2.2, 0.94], [-2.31, 0.64]);
    return { lower, cabin: [[-1.66, 0.94], [0.98, 0.88], [0.04, 1.4], [-0.9, 1.43]], belt: 0.92, roof: 1.43, cw: 0.84 };
  }
  if (type === 1) {
    lower.push([-2.3, 0.3]); arch(lower, -1.375, 0.45, 0.3); arch(lower, 1.375, 0.45, 0.3);
    lower.push([2.3, 0.3], [2.36, 0.62], [2.27, 0.92], [1.12, 1.06], [-2.18, 1.1], [-2.34, 1.04], [-2.35, 0.6]);
    return { lower, cabin: [[-2.18, 1.08], [1.12, 1.04], [0.32, 1.72], [-2.02, 1.74]], belt: 1.06, roof: 1.74, cw: 0.86 };
  }
  // hatch
  lower.push([-1.97, 0.25]); arch(lower, -1.3, 0.39, 0.25); arch(lower, 1.3, 0.39, 0.25);
  lower.push([1.98, 0.25], [2.03, 0.5], [1.96, 0.7], [0.84, 0.9], [-1.88, 0.98], [-2.02, 0.95], [-2.03, 0.55]);
  void T;
  return { lower, cabin: [[-1.88, 0.96], [0.84, 0.88], [-0.06, 1.48], [-1.72, 1.5]], belt: 0.92, roof: 1.5, cw: 0.85 };
}

function extrudeSide(pts, width, bevel) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.05, width - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.rotateY(-Math.PI / 2);
  g.computeBoundingBox();
  const bb = g.boundingBox; g.translate(-(bb.min.x + bb.max.x) / 2, 0, 0);
  return g;
}
// 비인덱스 지오메트리를 법선 조건으로 두 개로 분리
function splitByNormal(g, test) {
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = g.attributes.uv ? g.attributes.uv.array : null;
  const A = { p: [], n: [], uv: [] }, B = { p: [], n: [], uv: [] };
  for (let t = 0; t < p.length / 9; t++) {
    const ny = (n[t * 9 + 1] + n[t * 9 + 4] + n[t * 9 + 7]) / 3;
    const D = test(ny) ? A : B;
    for (let k = 0; k < 9; k++) { D.p.push(p[t * 9 + k]); D.n.push(n[t * 9 + k]); }
    for (let k = 0; k < 6; k++) D.uv.push(uv ? uv[t * 6 + k] : 0);
  }
  const mk = D => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(D.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(D.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(D.uv, 2)); return q; };
  return [mk(A), mk(B)];
}

// sink.paint(geo, opt) / sink.detail(geo, opt) / sink.wheel(x, y, z, r, w)
export function buildCar(type, sink) {
  const T = CAR_TYPES[type], W = T.W, L = T.L;
  const box = (w, h, d, o, paint) => (paint ? sink.paint : sink.detail)(new THREE.BoxGeometry(w, h, d), o);
  if (type === 4) { // 버스
    box(W, 2.6, L - 0.1, { y: 0.45 + 1.3 }, true);
    box(W - 0.15, 0.22, L - 0.4, { y: 3.12 }, true);
    box(W + 0.02, 1.15, L - 2.0, { y: 2.05, z: -0.4, color: GLASS });
    box(W - 0.3, 1.7, 0.04, { y: 1.95, z: L / 2 - 0.02, color: GLASS });
    box(W - 0.4, 0.28, 0.04, { y: 2.92, z: L / 2 - 0.01, color: 0x111111 });
    box(W - 0.3, 0.9, 0.04, { y: 2.3, z: -L / 2 + 0.02, color: GLASS });
    box(0.04, 1.9, 1.1, { x: -W / 2 - 0.01, y: 1.45, z: L / 2 - 1.2, color: GLASS });
    box(0.04, 1.9, 1.1, { x: -W / 2 - 0.01, y: 1.45, z: -0.6, color: GLASS });
    box(W + 0.04, 0.35, 0.25, { y: 0.55, z: L / 2 - 0.05, color: TRIM });
    box(W + 0.04, 0.35, 0.25, { y: 0.55, z: -L / 2 + 0.05, color: TRIM });
    box(0.5, 0.12, 0.05, { x: 0.6, y: 0.75, z: L / 2 + 0.03, color: HEAD }); box(0.5, 0.12, 0.05, { x: -0.6, y: 0.75, z: L / 2 + 0.03, color: HEAD });
    box(0.35, 0.18, 0.05, { x: 0.95, y: 0.95, z: -L / 2 - 0.03, color: TAIL }); box(0.35, 0.18, 0.05, { x: -0.95, y: 0.95, z: -L / 2 - 0.03, color: TAIL });
    box(0.1, 0.25, 0.2, { x: W / 2 + 0.12, y: 2.4, z: L / 2 - 0.25, color: DARK }); box(0.1, 0.25, 0.2, { x: -W / 2 - 0.12, y: 2.4, z: L / 2 - 0.25, color: DARK });
  } else if (type === 5) { // 1톤 트럭
    box(W, 1.2, 1.7, { y: 0.62 + 0.6, z: L / 2 - 0.85 }, true);
    box(W - 0.08, 0.12, 1.5, { y: 1.88, z: L / 2 - 0.9 }, true);
    box(W - 0.2, 0.55, 0.04, { y: 1.5, z: L / 2 + 0.005, color: GLASS });
    box(W + 0.02, 0.45, 0.9, { y: 1.5, z: L / 2 - 0.7, color: GLASS });
    box(W, 0.12, 3.35, { y: 0.86, z: -L / 2 + 1.68, color: 0x8e9396 });
    box(0.06, 0.42, 3.35, { x: W / 2 - 0.03, y: 1.13, z: -L / 2 + 1.68 }, true);
    box(0.06, 0.42, 3.35, { x: -W / 2 + 0.03, y: 1.13, z: -L / 2 + 1.68 }, true);
    box(W, 0.42, 0.06, { y: 1.13, z: -L / 2 + 0.03 }, true);
    box(W - 0.1, 0.3, L - 0.3, { y: 0.48, color: DARK });
    box(W + 0.04, 0.22, 0.15, { y: 0.55, z: L / 2 - 0.02, color: TRIM });
    box(0.3, 0.14, 0.05, { x: 0.62, y: 0.82, z: L / 2 + 0.02, color: HEAD }); box(0.3, 0.14, 0.05, { x: -0.62, y: 0.82, z: L / 2 + 0.02, color: HEAD });
    box(0.25, 0.14, 0.05, { x: 0.68, y: 0.7, z: -L / 2 - 0.02, color: TAIL }); box(0.25, 0.14, 0.05, { x: -0.68, y: 0.7, z: -L / 2 - 0.02, color: TAIL });
    box(0.06, 0.18, 0.14, { x: W / 2 + 0.1, y: 1.5, z: L / 2 - 0.15, color: DARK }); box(0.06, 0.18, 0.14, { x: -W / 2 - 0.1, y: 1.5, z: L / 2 - 0.15, color: DARK });
  } else { // 승용 (세단/SUV/해치/택시)
    const P = profiles(type);
    sink.paint(extrudeSide(P.lower, W, 0.05), {});
    const cab = extrudeSide(P.cabin, W * P.cw, 0.04);
    { // 텀블홈 (지붕으로 갈수록 좁게)
      const a = cab.attributes.position;
      for (let i = 0; i < a.count; i++) { const t = Math.max(0, (a.getY(i) - P.belt) / (P.roof - P.belt)); a.setX(i, a.getX(i) * (1 - 0.15 * t)); }
      cab.computeVertexNormals();
    }
    const [roof, glass] = splitByNormal(cab, ny => ny > 0.8);
    sink.paint(roof, {});
    sink.detail(glass, { color: GLASS });
    const cw = W * P.cw * 0.93;
    const bz = type === 1 ? -0.5 : -0.38;
    box(cw + 0.03, P.roof - P.belt - 0.06, 0.12, { y: (P.roof + P.belt) / 2, z: bz }, true);
    const fz = L / 2, rz = -L / 2;
    box(W * 0.42, 0.15, 0.05, { y: T.headY - 0.04, z: fz + 0.02, color: DARK });
    box(W * 0.24, 0.11, 0.06, { x: W / 2 - W * 0.16, y: T.headY + 0.02, z: fz - 0.02, color: HEAD });
    box(W * 0.24, 0.11, 0.06, { x: -W / 2 + W * 0.16, y: T.headY + 0.02, z: fz - 0.02, color: HEAD });
    box(W * 0.26, 0.12, 0.06, { x: W / 2 - W * 0.16, y: T.tailY, z: rz + 0.03, color: TAIL });
    box(W * 0.26, 0.12, 0.06, { x: -W / 2 + W * 0.16, y: T.tailY, z: rz + 0.03, color: TAIL });
    box(0.52, 0.12, 0.03, { y: T.headY - 0.28, z: fz + 0.05, color: PLATE });
    box(0.52, 0.12, 0.03, { y: T.tailY - 0.22, z: rz - 0.04, color: PLATE });
    box(W + 0.02, 0.14, 0.12, { y: 0.33, z: fz - 0.04, color: TRIM });
    box(W + 0.02, 0.14, 0.12, { y: 0.33, z: rz + 0.04, color: TRIM });
    box(W - 0.2, 0.08, L - 0.6, { y: 0.24, color: DARK });
    const mz = (type === 1 ? 1.12 : type === 2 ? 0.84 : 0.98) - 0.12;
    box(0.2, 0.13, 0.11, { x: W / 2 + 0.07, y: P.belt + 0.08, z: mz }, true);
    box(0.2, 0.13, 0.11, { x: -W / 2 - 0.07, y: P.belt + 0.08, z: mz }, true);
    if (type === 3) { // 택시 표시등
      box(0.62, 0.2, 0.26, { y: P.roof + 0.1, z: -0.4, color: 0xf6e9a8 });
      box(0.66, 0.04, 0.3, { y: P.roof + 0.01, z: -0.4, color: DARK });
    }
  }
  const tw = W / 2 - (type === 4 ? 0.2 : 0.12);
  for (const z of T.wz) for (const sx of [1, -1]) sink.wheel(sx * tw, T.wr, z, T.wr, type === 4 ? 0.3 : 0.22, sx);
}

// 바퀴 지오메트리 (축 = x)
export function wheelGeo(r, w, sx = 1) {
  const b = new GeoBuilder();
  b.add(new THREE.CylinderGeometry(r, r, w, 18, 1), { rz: Math.PI / 2, color: TIRE });
  b.add(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.012, 12, 1), { rz: Math.PI / 2, x: sx * 0.004, color: RIM });
  b.add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w + 0.03, 8, 1), { rz: Math.PI / 2, x: sx * 0.01, color: 0x6d7276 });
  for (let k = 0; k < 5; k++) b.box(0.012, r * 1.05, 0.06, { x: sx * (w / 2 + 0.008), rx: k * Math.PI * 2 / 5, color: 0x5b6064 });
  return b.build();
}

// AI/주차 차량용 합쳐진 지오메트리 (paint 속성 포함)
export function buildInstancedGeo(type) {
  const b = new GeoBuilder();
  buildCar(type, {
    paint: (g, o) => b.add(g, { ...o, color: 0xffffff, p: 1 }),
    detail: (g, o) => b.add(g, { ...o, p: 0 }),
    wheel: (x, y, z, r, w, sx) => {
      b.add(new THREE.CylinderGeometry(r, r, w, 12, 1), { x, y, z, rz: Math.PI / 2, color: TIRE, p: 0 });
      b.add(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.01, 8, 1), { x: x + sx * 0.005, y, z, rz: Math.PI / 2, color: RIM, p: 0 });
    },
  });
  return b.build(true);
}

// instanceColor를 차체(paint=1)에만 적용
export function paintMaterial(opts = {}) {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x3a3a3a, ...opts });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, paint);\n#endif');
  };
  m.customProgramCacheKey = () => 'paintmat';
  return m;
}

// 플레이어 차량 (외관): 도장/디테일 분리, 회전 바퀴, 램프
export function buildPlayerCar(color) {
  const root = new THREE.Group();
  const pb = new GeoBuilder(), db = new GeoBuilder(), wheels = [];
  buildCar(0, {
    paint: (g, o) => pb.add(g, { ...o, color: 0xffffff }),
    detail: (g, o) => db.add(g, o),
    wheel: (x, y, z, r, w, sx) => wheels.push({ x, y, z, r, w, sx }),
  });
  const paintMat = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.32, vertexColors: true });
  const detMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.5 });
  const body = new THREE.Mesh(pb.build(), paintMat), det = new THREE.Mesh(db.build(), detMat);
  body.castShadow = det.castShadow = true;
  root.add(body, det);
  const wobj = wheels.map(wd => {
    const pivot = new THREE.Group(); pivot.position.set(wd.x, wd.y, wd.z);
    const m = new THREE.Mesh(wheelGeo(wd.r, wd.w, wd.sx), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    m.castShadow = true; pivot.add(m); root.add(pivot);
    return { pivot, mesh: m, front: wd.z > 0 };
  });
  // 램프 (발광)
  const T = CAR_TYPES[0];
  const mkLamp = (w, h, x, y, z, col) => {
    const mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, opacity: 0 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z);
    if (z < 0) m.rotation.y = Math.PI;
    root.add(m); return m;
  };
  const lx = T.W / 2 - T.W * 0.16;
  const lamps = {
    brakeL: mkLamp(0.42, 0.11, lx, T.tailY, -T.L / 2 - 0.005, 0xff2020), brakeR: mkLamp(0.42, 0.11, -lx, T.tailY, -T.L / 2 - 0.005, 0xff2020),
    sigRL: mkLamp(0.18, 0.1, lx + 0.08, T.tailY, -T.L / 2 - 0.008, 0xffa000), sigRR: mkLamp(0.18, 0.1, -lx - 0.08, T.tailY, -T.L / 2 - 0.008, 0xffa000),
    sigFL: mkLamp(0.16, 0.08, lx + 0.12, T.headY + 0.02, T.L / 2 + 0.005, 0xffa000), sigFR: mkLamp(0.16, 0.08, -lx - 0.12, T.headY + 0.02, T.L / 2 + 0.005, 0xffa000),
    headL: mkLamp(0.4, 0.1, lx, T.headY + 0.02, T.L / 2 + 0.004, 0xffffff), headR: mkLamp(0.4, 0.1, -lx, T.headY + 0.02, T.L / 2 + 0.004, 0xffffff),
    rev: mkLamp(0.16, 0.08, 0, T.tailY - 0.05, -T.L / 2 - 0.006, 0xffffff),
  };
  return { root, body, wheels: wobj, lamps, paintMat };
}
