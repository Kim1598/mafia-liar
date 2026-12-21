// Geometry toolkit: 2D signed-distance shapes → marching squares → beveled extrusions.
// Plan coordinates are millimetres, x toward 3 o'clock, y toward 12 o'clock.
import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

// ---------- SDF primitives ----------
export const circ = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) - r;
export const ring = (cx, cy, r, w) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w;
export function seg(ax, ay, bx, by, ra, rb = ra) {
  const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1e-9;
  return (x, y) => {
    const h = clamp(((x - ax) * vx + (y - ay) * vy) / L2, 0, 1);
    return Math.hypot(x - ax - vx * h, y - ay - vy * h) - mix(ra, rb, h);
  };
}
export function rbox(cx, cy, hw, hh, r = 0, a = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  return (x, y) => {
    const dx = x - cx, dy = y - cy;
    const px = Math.abs(dx * c + dy * s) - hw + r, py = Math.abs(-dx * s + dy * c) - hh + r;
    return Math.hypot(Math.max(px, 0), Math.max(py, 0)) + Math.min(Math.max(px, py), 0) - r;
  };
}
export const U = (...f) => (x, y) => { let d = 1e9; for (const g of f) d = Math.min(d, g(x, y)); return d; };
export const SU = (k, ...f) => (x, y) => {
  let d = f[0](x, y);
  for (let i = 1; i < f.length; i++) { const b = f[i](x, y), h = clamp(0.5 + 0.5 * (b - d) / k, 0, 1); d = mix(b, d, h) - k * h * (1 - h); }
  return d;
};
export const SUB = (a, ...f) => (x, y) => { let d = a(x, y); for (const g of f) d = Math.max(d, -g(x, y)); return d; };
export const SSUB = (k, a, ...f) => (x, y) => {
  let d = a(x, y);
  for (const g of f) { const b = g(x, y), h = clamp(0.5 - 0.5 * (d + b) / k, 0, 1); d = mix(d, -b, h) + k * h * (1 - h); }
  return d;
};
export const polar = (r, deg) => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];

// ---------- marching squares ----------
export function contours(f, x0, y0, x1, y1, step) {
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let d = f(x0 + i * step, y0 + j * step);
    if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) d = Math.max(d, 1e-4);
    if (d === 0) d = 1e-7;
    v[j * nx + i] = d;
  }
  const adj = new Map();
  const link = (a, b) => {
    (adj.get(a) || adj.set(a, []).get(a)).push(b);
    (adj.get(b) || adj.set(b, []).get(b)).push(a);
  };
  const ek = (i, j, dir) => (j * nx + i) * 2 + dir;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v[j * nx + i], b = v[j * nx + i + 1], c = v[(j + 1) * nx + i + 1], d = v[(j + 1) * nx + i];
    const code = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const B = ek(i, j, 0), T = ek(i, j + 1, 0), L = ek(i, j, 1), R = ek(i + 1, j, 1);
    switch (code) {
      case 1: case 14: link(L, B); break;
      case 2: case 13: link(B, R); break;
      case 3: case 12: link(L, R); break;
      case 4: case 11: link(R, T); break;
      case 6: case 9: link(B, T); break;
      case 7: case 8: link(L, T); break;
      case 5: if ((a + b + c + d) < 0) { link(B, R); link(T, L); } else { link(L, B); link(R, T); } break;
      case 10: if ((a + b + c + d) < 0) { link(L, B); link(R, T); } else { link(B, R); link(T, L); } break;
    }
  }
  const pos = (k) => {
    const dir = k & 1, idx = k >> 1, i = idx % nx, j = (idx / nx) | 0;
    const a = v[idx], b = dir ? v[idx + nx] : v[idx + 1], t = a / (a - b);
    return dir ? [x0 + i * step, y0 + (j + t) * step] : [x0 + (i + t) * step, y0 + j * step];
  };
  const loops = [], seen = new Set();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let prev = -1, cur = start;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur); loop.push(pos(cur));
      const nb = adj.get(cur); const nxt = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur; cur = nxt;
    }
    if (loop.length > 3) loops.push(simplify(loop, step * 0.04));
  }
  return loops;
}

function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    let md = 0, mi = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function simplify(loop, eps) {
  let m = 0, md = 0;
  for (let i = 1; i < loop.length; i++) { const d = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1]); if (d > md) { md = d; m = i; } }
  const a = rdp(loop.slice(0, m + 1), eps), b = rdp(loop.slice(m).concat([loop[0]]), eps);
  return a.concat(b.slice(1, -1));
}
const area = (l) => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += (l[j][0] + l[i][0]) * (l[j][1] - l[i][1]); return s / 2; };
function inside(p, l) {
  let c = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
    if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < (l[j][0] - l[i][0]) * (p[1] - l[i][1]) / (l[j][1] - l[i][1]) + l[i][0]) c = !c;
  }
  return c;
}
const v2 = (l) => l.map((p) => new THREE.Vector2(p[0], p[1]));

// SDF → THREE.Shape[] (outer contours with holes)
export function sdfShapes(f, bounds, step) {
  const [x0, y0, x1, y1] = bounds;
  const items = contours(f, x0, y0, x1, y1, step).map((l) => ({ l, a: Math.abs(area(l)) })).sort((p, q) => q.a - p.a);
  for (const it of items) {
    it.depth = 0; it.parent = null;
    for (const o of items) {
      if (o === it || o.a <= it.a) continue;
      if (inside(it.l[0], o.l)) { it.depth++; if (!it.parent || o.a < it.parent.a) it.parent = o; }
    }
  }
  const shapes = [];
  for (const it of items) if (it.depth % 2 === 0) { it.shape = new THREE.Shape(v2(it.l)); shapes.push(it.shape); }
  for (const it of items) if (it.depth % 2 === 1 && it.parent && it.parent.shape) it.parent.shape.holes.push(new THREE.Path(v2(it.l)));
  return shapes;
}
// Auto bounds from a rough radius around a centre
export const sdf = (f, cx, cy, r, step) => sdfShapes(f, [cx - r, cy - r, cx + r, cy + r], step || r / 180);

// Extrude plan shapes into a slab from y=0 to y=thick (watch frame), with 45° polished anglage.
export function extrude(shapes, thick, bevel = 0.06, segs = 1) {
  const b = Math.min(bevel, thick * 0.32);
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(thick - 2 * b, 0.002), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b,
    bevelOffset: -b, bevelSegments: segs, curveSegments: 24,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, b, 0);
  return g;
}
export function circleShape(r, holeR = 0, cx = 0, cy = 0) {
  const s = new THREE.Shape(); s.absarc(cx, cy, r, 0, TAU, false);
  if (holeR > 0) { const h = new THREE.Path(); h.absarc(cx, cy, holeR, 0, TAU, true); s.holes.push(h); }
  return s;
}

// ---------- gear outlines ----------
const pol = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
export function gearPts(N, rp, add, ded, o = {}) {
  const P = TAU / N, rr = rp - ded, wr = (o.wr ?? 0.27) * P, wp = (o.wp ?? 0.2) * P, tip = o.tip ?? 5, ph = o.phase || 0, pts = [];
  for (let k = 0; k < N; k++) {
    const c = k * P + ph;
    pts.push(pol(rr, c - 0.5 * P), pol(rr, c - wr));
    for (let i = 0; i <= tip + 1; i++) {
      const t = i / (tip + 1);
      pts.push(pol(rp + add * Math.pow(Math.sin(Math.PI * t), 0.6), c - wp + 2 * wp * t));
    }
    pts.push(pol(rr, c + wr));
  }
  return pts;
}
export function ratchetPts(N, ro, ri) {
  const P = TAU / N, pts = [];
  for (let k = 0; k < N; k++) { const c = k * P; pts.push(pol(ri, c), pol(ro, c + 0.02 * P), pol(ro, c + 0.16 * P)); }
  return pts;
}
export function escapePts(N, ro, ri) {
  const P = TAU / N, pts = [];
  for (let k = 0; k < N; k++) {
    const c = k * P;
    pts.push(pol(ri, c), pol(ri, c + 0.38 * P), pol(ro * 0.97, c + 0.8 * P), pol(ro, c + 0.86 * P), pol(ro, c + 0.95 * P), pol(ri * 1.02, c + 0.99 * P));
  }
  return pts;
}
// Wheel: toothed outline + rounded crossings (spokes) cut by SDF
export function wheelShape(outer, rim, hub, spokes, sw, phase = 0, k = 0.12) {
  const shape = new THREE.Shape(v2(outer));
  if (spokes > 0) {
    const fs = [circ(0, 0, hub)];
    for (let i = 0; i < spokes; i++) { const a = phase + i * TAU / spokes; fs.push(seg(0, 0, rim * 1.2 * Math.cos(a), rim * 1.2 * Math.sin(a), sw, sw * 0.75)); }
    const holes = SSUB(k, circ(0, 0, rim), U(...fs));
    for (const l of contours(holes, -rim - 0.2, -rim - 0.2, rim + 0.2, rim + 0.2, rim / 110)) shape.holes.push(new THREE.Path(v2(l)));
  }
  return shape;
}
export const lathe = (pts, n = 160) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
