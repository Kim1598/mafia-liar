// 도시 생성: 격자 도로망, 교차로/신호등, 차선, 건물, 가로수, 주차장 + 위치/노면/장애물 질의
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, rng, clamp, wrap, rrectPath, inRRect, flatGrid } from './util.js';
import * as TX from './textures.js';
import { mat, hook, glowMat } from './gfx.js';
import { roadMat, groundMat, glows, lampMap } from './scenery.js';
import { groundSurface, TEX } from './surface.js';
import { woods, LodSet, L_DETAIL } from './flora.js';
import { facadeMat, shopMat, boardMat, boardUV } from './facade.js';
import { Buildings } from './buildings.js';
import { walkMat, curbMat } from './pavement.js';
import { People } from './people.js';

export const N = 5, SP = 150, LANE = 3.3, CG = 0.2, W = CG + 2 * LANE, SIDE = 4, RC = 8;
export const BOX = W + RC, STOP = 20.5, XW0 = 15.4, XW1 = 19.4, CURB = 0.15;
export const HALF = (N - 1) / 2 * SP;
export const OX = HALF + W, OR = RC + 2 * W;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 북 동 남 서 (x, z)
export const laneOff = k => CG + LANE * k + LANE / 2;
export const headingOf = d => Math.atan2(DIRS[d][0], DIRS[d][1]);
export const turnOf = (din, dout) => (dout === din ? 's' : dout === (din + 1) % 4 ? 'r' : dout === (din + 3) % 4 ? 'l' : 'u');
const G_T = 11, Y_T = 3, AR_T = 1.5, PER = G_T + Y_T + AR_T;

// ───────── 경로 (차로 / 교차로 연결로) ─────────
class Lane {
  constructor(road, k) {
    const d = road.d, [dx, dz] = DIRS[d], [rx, rz] = DIRS[(d + 1) % 4], off = laneOff(k);
    Object.assign(this, { road, k, d, dx, dz, rx, rz, from: road.from, to: road.to });
    this.x0 = road.from.x + dx * BOX + rx * off; this.z0 = road.from.z + dz * BOX + rz * off;
    this.len = SP - 2 * BOX; this.h = headingOf(d);
    this.stopS = this.len - (STOP - BOX);
    this.cars = []; this.conns = {}; this.isLane = true;
  }
  get limit() { return this.road.limit; }
  point(s, lat, o) { o.x = this.x0 + this.dx * s + this.rx * lat; o.z = this.z0 + this.dz * s + this.rz * lat; o.h = this.h; return o; }
  // 임의 점을 이 차로 좌표로 (s, lat)
  project(x, z, o) { const ex = x - this.x0, ez = z - this.z0; o.s = ex * this.dx + ez * this.dz; o.lat = ex * this.rx + ez * this.rz; return o; }
}

class Conn {
  constructor(node, inL, outL, turn) {
    Object.assign(this, { node, from: inL, to: outL, turn, cars: [], isLane: false, k: inL.k, din: inL.d, dout: outL.d });
    const sx = inL.x0 + inL.dx * inL.len, sz = inL.z0 + inL.dz * inL.len, ex = outL.x0, ez = outL.z0;
    this.sx = sx; this.sz = sz; this.ex = ex; this.ez = ez;
    if (turn === 's') { this.arc = false; this.len = Math.hypot(ex - sx, ez - sz); this.h = inL.h; }
    else {
      const t = (ex - sx) * inL.rx + (ez - sz) * inL.rz;
      this.cx = sx + t * inL.rx; this.cz = sz + t * inL.rz; this.R = Math.abs(t);
      this.a0 = Math.atan2(sz - this.cz, sx - this.cx);
      this.da = wrap(Math.atan2(ez - this.cz, ex - this.cx) - this.a0);
      this.len = this.R * Math.abs(this.da); this.arc = true;
    }
    this.vmax = this.arc ? Math.sqrt(2.4 * this.R) : 99;
  }
  get limit() { return this.to.road.limit; }
  point(s, lat, o) {
    if (!this.arc) {
      const u = s / this.len;
      o.x = this.sx + (this.ex - this.sx) * u + this.from.rx * lat; o.z = this.sz + (this.ez - this.sz) * u + this.from.rz * lat; o.h = this.h;
      return o;
    }
    const a = this.a0 + this.da * clamp(s / this.len, -0.5, 1.5), sg = Math.sign(this.da);
    const tx = -Math.sin(a) * sg, tz = Math.cos(a) * sg;
    o.x = this.cx + this.R * Math.cos(a) - tz * lat; o.z = this.cz + this.R * Math.sin(a) + tx * lat;
    o.h = Math.atan2(tx, tz);
    return o;
  }
  project(x, z, o) {
    if (!this.arc) { const L = this.from; const ex = x - this.sx, ez = z - this.sz; o.s = ex * L.dx + ez * L.dz; o.lat = ex * L.rx + ez * L.rz; return o; }
    const a = Math.atan2(z - this.cz, x - this.cx), sg = Math.sign(this.da);
    const da = wrap(a - this.a0) * sg;
    o.s = da * this.R;
    const dist = Math.hypot(x - this.cx, z - this.cz);
    o.lat = sg > 0 ? this.R - dist : dist - this.R; // 오른쪽(+)
    return o;
  }
}

// 겹겹이 이어지는 산 능선 (원경)
export function addRidges(scene, r, { base = 1150, hgt = 190, cols = [0x3f5236, 0x46583f, 0x4d5d4a], cx = 0, cz = 0, y = -3, mask = null } = {}) {
  const b = new GeoBuilder();
  cols.forEach((col, L) => {
    const n = 180, R0 = base + L * 380, pos = [], idx = [], ph = [r() * 9, r() * 9, r() * 9, r() * 9];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, h = hgt * (0.55 + L * 0.42) * (0.62 + 0.3 * Math.sin(a * 5 + ph[0]) + 0.2 * Math.sin(a * 11 + ph[1]) + 0.1 * Math.sin(a * 27 + ph[2]) + 0.05 * Math.sin(a * 61 + ph[3]));
      for (const [k, f] of [[0, 0], [0.45, 0.42], [1, 1], [1.7, 0.1]]) { const R = R0 + k * 260 + 30 * Math.sin(a * 23 + k * 5), mk = mask ? mask(cx + Math.cos(a) * R, cz + Math.sin(a) * R) : 1; pos.push(cx + Math.cos(a) * R, y + Math.max(2, h) * f * mk - (1 - mk) * 40, cz + Math.sin(a) * R); }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const p = i * 4 + k; idx.push(p, p + 1, p + 4, p + 1, p + 5, p + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(g, { color: col });
  });
  const m = new THREE.Mesh(b.build(), hook(mat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'ridge', { pars: 'float rh_(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); } float rn_(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(rh_(i),rh_(i+vec2(1,0)),f.x),mix(rh_(i+vec2(0,1)),rh_(i+vec2(1,1)),f.x),f.y); }', color: 'diffuseColor.rgb*=.55+.9*(rn_(vWPos.xz*.035)*.6+rn_(vWPos.xz*.12)*.4);' }));
  m.name = 'mountains'; scene.add(m); return m;
}

export class World {
  constructor(scene, quality = 'mid', seed = 20261215) {
    this.root = new THREE.Group(); this.root.name = 'city'; scene.add(this.root);
    this.scene = this.root; this.q = quality; this.r = rng(seed); this.isCity = true; this.flat = true;
    this.t = 0;
    this.nodes = []; this.roads = []; this.lanes = []; this.conns = [];
    this.obst = []; this.hash = new Map(); this.blocks = []; this.parked = []; this.stalls = []; this.trees = [];
    this.lampPts = []; this.bush = []; this.stops = [];
    this.lod = new LodSet(); this.far = quality === 'high' ? 1.7 : quality === 'mid' ? 1 : 0.75; // 작은 물건이 보이는 거리 배율
    this.buildGraph();
    this.planBlocks();
    this.buildMeshes();
    this.buildHash();
    const E = 3.35; // 보도에서 사람이 걷는 자리(연석에서 떨어진 거리)
    this.people = new People(this.root, this.blocks.filter(b => b.type !== 'parking').map(b => ({ x0: b.x0 + E, z0: b.z0 + E, x1: b.x1 - E, z1: b.z1 - E, r: RC - E, w: b.type === 'comm' ? 1 : b.type === 'office' ? 0.7 : 0.4, kid: b.type === 'school' })), this.stops, quality, CURB);
  }

  // ───────── 도로 그래프 ─────────
  buildGraph() {
    const r = this.r;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      this.nodes.push({ id: j * N + i, i, j, x: i * SP - HALF, z: j * SP - HALF, links: [-1, -1, -1, -1], out: [null, null, null, null], inn: [null, null, null, null] });
    }
    for (const nd of this.nodes) {
      DIRS.forEach(([dx, dz], d) => {
        const ni = nd.i + dx, nj = nd.j + dz;
        if (ni >= 0 && ni < N && nj >= 0 && nj < N) nd.links[d] = nj * N + ni;
      });
      const deg = nd.links.filter(l => l >= 0).length;
      nd.kind = deg === 4 ? 'cross' : deg === 3 ? 'tee' : 'corner';
    }
    for (const nd of this.nodes) for (let d = 0; d < 4; d++) {
      if (nd.links[d] < 0) continue;
      const to = this.nodes[nd.links[d]];
      const ring = (nd.i === 0 && to.i === 0) || (nd.i === N - 1 && to.i === N - 1) || (nd.j === 0 && to.j === 0) || (nd.j === N - 1 && to.j === N - 1);
      const road = { id: this.roads.length, from: nd, to, d, limit: (ring ? 60 : 50) / 3.6, school: false, ring };
      road.lanes = [new Lane(road, 0), new Lane(road, 1)];
      road.lanes.forEach(l => { l.id = this.lanes.length; this.lanes.push(l); });
      this.roads.push(road);
      nd.out[d] = road; to.inn[d] = road;
    }
    for (const nd of this.nodes) {
      for (let din = 0; din < 4; din++) {
        const ir = nd.inn[din]; if (!ir) continue;
        for (let k = 0; k < 2; k++) for (let dout = 0; dout < 4; dout++) {
          if (dout === (din + 2) % 4 || !nd.out[dout]) continue;
          const tn = turnOf(din, dout);
          if (nd.kind !== 'corner' && ((tn === 'l' && k !== 0) || (tn === 'r' && k !== 1))) continue;
          const c = new Conn(nd, ir.lanes[k], nd.out[dout].lanes[k], tn);
          c.id = this.conns.length; this.conns.push(c);
          ir.lanes[k].conns[tn] = c;
        }
      }
      if (nd.kind !== 'corner') {
        const ap = [0, 1, 2, 3].filter(din => nd.inn[din]);
        nd.sig = { ap, cycle: ap.length * PER, off: r() * ap.length * PER };
      }
    }
  }

  // 신호 상태: 'G' (녹색+좌회전), 'Y', 'R'.  코너(신호 없음)는 'N'
  sig(nd, din, t = this.t) {
    const s = nd.sig; if (!s) return 'N';
    const idx = s.ap.indexOf(din); if (idx < 0) return 'R';
    const tt = (((t + s.off) % s.cycle) + s.cycle) % s.cycle;
    const slot = Math.floor(tt / PER), w = tt - slot * PER;
    if (slot !== idx) return 'R';
    return w < G_T ? 'G' : w < G_T + Y_T ? 'Y' : 'R';
  }
  // 현재 상태가 시작된 후 경과 시간
  sigAge(nd, din, t = this.t) {
    const s = nd.sig; if (!s) return 99;
    const st = this.sig(nd, din, t);
    let a = 0; while (a < s.cycle && this.sig(nd, din, t - a - 0.05) === st) a += 0.1;
    return a;
  }
  // 다음 상태까지 남은 시간
  sigLeft(nd, din, t = this.t) {
    const s = nd.sig; if (!s) return 99;
    const st = this.sig(nd, din, t);
    let a = 0; while (a < s.cycle && this.sig(nd, din, t + a + 0.05) === st) a += 0.1;
    return a;
  }

  // ───────── 블록 계획 ─────────
  planBlocks() {
    const plan = [
      ['apt', 'comm', 'office', 'apt'],
      ['comm', 'office', 'comm', 'house'],
      ['school', 'park', 'parking', 'comm'],
      ['house', 'comm', 'apt', 'comm'],
    ];
    for (let bj = 0; bj < N - 1; bj++) for (let bi = 0; bi < N - 1; bi++) {
      const x0 = bi * SP - HALF + W, x1 = (bi + 1) * SP - HALF - W, z0 = bj * SP - HALF + W, z1 = (bj + 1) * SP - HALF - W;
      this.blocks.push({ bi, bj, x0, z0, x1, z1, type: plan[bj][bi] });
    }
    // 어린이 보호구역: 학교 블록 북쪽 도로
    const sb = this.blocks.find(b => b.type === 'school');
    const na = this.nodes[sb.bj * N + sb.bi], nb = this.nodes[sb.bj * N + sb.bi + 1];
    for (const rd of [na.out[1], nb.out[3]]) { rd.school = true; rd.limit = 30 / 3.6; }
    this.schoolSeg = { a: na, b: nb };
  }

  // ───────── 메쉬 ─────────
  buildMeshes() {
    const S = this.scene, r = this.r;
    const T = this.tex = {
      signs: TX.signTex(), aptnum: TX.aptNumTex(), arrow: TX.arrowTex(), roadText: TX.roadTextTex(),
    };
    const lam = o => mat({ vertexColors: true, ...o });
    // 블록 단위로 나눠 합쳐서 화면 밖은 그리지 않는다
    const addMesh = (b, m, { cast = false, recv = true, name, whole = false, far = 0, cell = 1, detail = false } = {}) => {
      if (b.empty) return null;
      const cells = new Map();
      for (const g of b.parts) {
        let k = 'w';
        if (!whole) { g.computeBoundingBox(); const bb = g.boundingBox; if (bb.max.x - bb.min.x < 260 && bb.max.z - bb.min.z < 260) { const q = v => Math.floor((v + 2 * SP) / SP / cell); k = q((bb.min.x + bb.max.x) / 2) + ',' + q((bb.min.z + bb.max.z) / 2); } }
        let a = cells.get(k); if (!a) cells.set(k, a = new GeoBuilder()); a.parts.push(g);
      }
      let out = null;
      for (const a of cells.values()) { const o = out = new THREE.Mesh(a.build(), m); o.castShadow = cast; o.receiveShadow = recv; o.name = name || ''; o.matrixAutoUpdate = false; if (detail) o.layers.set(L_DETAIL); S.add(o); if (far) this.lod.add(o, far * this.far); }
      return out;
    };
    const ext = (shape, depth = CURB) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
    const rshape = (x0, z0, x1, z1, rr) => rrectPath(new THREE.Shape(), x0, z0, x1, z1, rr);
    const rpath = (x0, z0, x1, z1, rr) => rrectPath(new THREE.Path(), x0, z0, x1, z1, rr);
    const FL = -Math.PI / 2;

    // 지면 아스팔트
    const gb = new GeoBuilder(), GS = 2 * HALF + 80;
    gb.add(flatGrid(-GS / 2, -GS / 2, GS / 2, GS / 2, 70), {});
    addMesh(gb, roadMat('city', `float trk_=0.; { vec2 g_=abs(mod(vWPos.xz+${(HALF + SP / 2).toFixed(1)},${SP.toFixed(1)})-${(SP / 2).toFixed(1)}); float l_=g_.x<7.?(g_.y>16.?g_.x:99.):(g_.y<7.?g_.y:99.);
      float w_=min(min(abs(l_-${(laneOff(0) - 0.78).toFixed(2)}),abs(l_-${(laneOff(0) + 0.78).toFixed(2)})),min(abs(l_-${(laneOff(1) - 0.78).toFixed(2)}),abs(l_-${(laneOff(1) + 0.78).toFixed(2)}))); trk_=smoothstep(.42,.05,w_)*(.6+.4*vn_(vWPos.xz*.2)); }`), { name: 'ground', whole: true });

    // 블록 슬래브 (연석/보도/대지)
    const curbB = new GeoBuilder(), walkB = new GeoBuilder(), lotC = new GeoBuilder(), lotG = new GeoBuilder();
    for (const b of this.blocks) {
      if (b.type === 'parking') continue;
      const s1 = rshape(b.x0, b.z0, b.x1, b.z1, RC); s1.holes.push(rpath(b.x0 + 0.3, b.z0 + 0.3, b.x1 - 0.3, b.z1 - 0.3, RC - 0.3));
      curbB.add(ext(s1), { rx: FL, color: 0xcfcdc8 });
      const s2 = rshape(b.x0 + 0.3, b.z0 + 0.3, b.x1 - 0.3, b.z1 - 0.3, RC - 0.3); s2.holes.push(rpath(b.x0 + SIDE, b.z0 + SIDE, b.x1 - SIDE, b.z1 - SIDE, RC - SIDE));
      walkB.add(ext(s2), { rx: FL });
      const s3 = rshape(b.x0 + SIDE, b.z0 + SIDE, b.x1 - SIDE, b.z1 - SIDE, RC - SIDE);
      const green = b.type === 'park' || b.type === 'apt' || b.type === 'house';
      (green ? lotG : lotC).add(ext(s3), { rx: FL, uvs: green ? [1 / 3.2, 1 / 3.2] : [0.2, 0.2] });
    }
    // 외곽 (보도 + 잔디)
    {
      const s1 = rshape(-OX - 0.3, -OX - 0.3, OX + 0.3, OX + 0.3, OR + 0.3); s1.holes.push(rpath(-OX, -OX, OX, OX, OR));
      curbB.add(ext(s1), { rx: FL, color: 0xcfcdc8 });
      const s2 = rshape(-OX - 3.8, -OX - 3.8, OX + 3.8, OX + 3.8, OR + 3.8); s2.holes.push(rpath(-OX - 0.3, -OX - 0.3, OX + 0.3, OX + 0.3, OR + 0.3));
      walkB.add(ext(s2), { rx: FL });
      const s3 = new THREE.Shape(); const E = 1700;
      s3.moveTo(-E, E); s3.lineTo(E, E); s3.lineTo(E, -E); s3.lineTo(-E, -E); s3.closePath();
      s3.holes.push(rpath(-OX - 3.8, -OX - 3.8, OX + 3.8, OX + 3.8, OR + 3.8));
      lotG.add(ext(s3), { rx: FL, uvs: [1 / 3.2, 1 / 3.2] });
    }
    addMesh(curbB, curbMat({ SP, HALF, W }), { name: 'curb', cell: 2 });
    addMesh(walkB, walkMat({ SP, HALF, W, RC, x0: XW0, x1: XW1 }), { name: 'walk', cell: 2 });
    // 건물 사이 바닥: 큰 판석 무늬
    addMesh(lotC, groundSurface('conc', { key: 'city', extra: 'vec2 p9=vWPos.xz/1.2, c9=floor(p9), f9=abs(fract(p9)-.5); float k9=smoothstep(70.,18.,length(vViewPosition)); diffuseColor.rgb*=vec3(.60,.58,.55)*(.86+.26*hs_(c9))*(mod(c9.x+c9.y*2.,7.)<1.?.80:1.)*(1.-.35*k9*step(.488,max(f9.x,f9.y)));' }), { name: 'lotC', whole: true });
    addMesh(lotG, groundSurface('grass', { key: 'city', dryK: 0.45, n: 0.7, extra: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),.22);' }), { name: 'lotG' }); void T;

    this.buildBlocksContent(lam, addMesh);
    this.buildMarkings(lam, addMesh);
    this.buildStreet(lam, addMesh);
    this.buildSignals(lam, addMesh);
    this.buildScenery(lam, addMesh);
  }

  buildMarkings(lam, addMesh) {
    const T = this.tex, mk = new GeoBuilder(), red = new GeoBuilder(), txt = new GeoBuilder();
    const Y = 0.012, WH = 0xc9c9c3, YE = 0xd9980c;
    const arrowShapes = {};
    const mkShape = pts => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const S_ = [[-0.11, 0], [0.11, 0], [0.11, 3.6], [0.38, 3.6], [0, 5.0], [-0.38, 3.6], [-0.11, 3.6]];
    const L_ = [[-0.11, 0], [0.11, 0], [0.11, 2.8], [-0.9, 2.8], [-0.9, 3.2], [-1.7, 2.6], [-0.9, 2.0], [-0.9, 2.4], [-0.11, 2.4]];
    const R_ = L_.map(([x, y]) => [-x, y]).reverse();
    arrowShapes.s = [S_]; arrowShapes.l = [L_]; arrowShapes.r = [R_];
    const addArrow = (kinds, x, z, h) => {
      for (const k of kinds) for (const pts of arrowShapes[k]) mk.add(new THREE.ShapeGeometry(mkShape(pts)), { x, y: Y + 0.001, z, rx: -Math.PI / 2, ry: h + Math.PI, color: WH });
    };
    for (const a of this.nodes) for (const d of [1, 2]) {
      if (a.links[d] < 0) continue;
      const b = this.nodes[a.links[d]], [dx, dz] = DIRS[d], [rx, rz] = DIRS[(d + 1) % 4], h = Math.atan2(dx, dz);
      const L = SP - 2 * STOP;
      const P = (u, o) => [a.x + dx * (STOP + u) + rx * o, a.z + dz * (STOP + u) + rz * o];
      const road = a.out[d];
      // 중앙선 (황색 복선)
      for (const o of [-0.13, 0.13]) { const [x, z] = P(L / 2, o); mk.flat(x, z, L, 0.13, h, Y, YE); }
      // 차선 (백색 점선 + 정지선 앞 실선)
      for (const sd of [1, -1]) {
        const o = sd * (CG + LANE);
        const solid0 = sd > 0 ? L - 30 : 0, solid1 = sd > 0 ? L : 30;
        { const [x, z] = P((solid0 + solid1) / 2, o); mk.flat(x, z, 30, 0.14, h, Y, WH); }
        const d0 = sd > 0 ? 0 : 30, d1 = sd > 0 ? L - 30 : L;
        for (let u = d0 + 2; u + 3 <= d1 - 1; u += 8) { const [x, z] = P(u + 1.5, o); mk.flat(x, z, 3, 0.14, h, Y, WH); }
        // 정지선
        const uStop = sd > 0 ? L - 0.25 : 0.25;
        { const [x, z] = P(uStop, sd * (CG + W) / 2); mk.flat(x, z, 0.45, W - CG, h, Y, WH); }
      }
      // 노면 화살표
      for (const [sd, endNode, hh, inRoad] of [[1, b, h, road], [-1, a, h + Math.PI, b.out[(d + 2) % 4]]]) {
        for (let k = 0; k < 2; k++) {
          const lane = inRoad.lanes[k], kinds = Object.keys(lane.conns).filter(t => t !== 'u');
          if (!kinds.length) continue;
          const u = sd > 0 ? L - 13 : 13 - 5 * 0;
          const o = sd * laneOff(k);
          const [x, z] = P(sd > 0 ? L - 14 : 14, o);
          addArrow(kinds, x, z, hh);
          const [x2, z2] = P(sd > 0 ? L - 48 : 48, o);
          addArrow(kinds, x2, z2, hh);
          void u;
        }
      }
      // 어린이 보호구역: 붉은 노면 + 글자
      if (road.school) {
        const [x, z] = P(L / 2, 0);
        red.flat(x, z, L - 8, 2 * W - 0.2, h, Y - 0.004, 0xb8392f);
        for (const [sd, hh, uu] of [[1, h, 10], [-1, h + Math.PI, L - 10]]) {
          const [tx, tz] = P(uu, sd * (CG + LANE));
          txt.add(new THREE.PlaneGeometry(2 * LANE - 0.4, 5.6), { x: tx, y: Y + 0.002, z: tz, rx: -Math.PI / 2, ry: hh + Math.PI });
        }
      }
    }
    // 횡단보도
    for (const nd of this.nodes) for (let d = 0; d < 4; d++) {
      if (nd.links[d] < 0) continue;
      const [dx, dz] = DIRS[d], [rx, rz] = DIRS[(d + 1) % 4], h = Math.atan2(dx, dz), c = (XW0 + XW1) / 2;
      for (let o = -W + 0.7; o <= W - 0.6; o += 1.0) mk.flat(nd.x + dx * c + rx * o, nd.z + dz * c + rz * o, XW1 - XW0, 0.5, h, Y, WH);
    }
    // 주차장 구획선
    for (const st of this.stallLines || []) mk.flat(st[0], st[1], st[2], st[3], st[4], Y, st[5] ?? WH);
    const mm = groundMat('mark', { roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    addMesh(mk, mm, { name: 'marks', cell: 2 });
    addMesh(red, groundMat('red', { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { name: 'schoolzone' });
    addMesh(txt, lam({ map: T.roadText, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { name: 'roadtext' });
  }

  // 건물/공원/학교/주차장
  buildBlocksContent(lam, addMesh) {
    const r = this.r, T = this.tex, B = this.bld = new Buildings(r, CURB), nums = new GeoBuilder(), dirt = new GeoBuilder(), misc = this.misc = new GeoBuilder(), Y0 = CURB;
    const put = (x0, z0, x1, z1, floors, style, tint, opt) => { this.addBox(x0, z0, x1, z1); return B.add(x0, z0, x1, z1, floors, style, tint, opt); };
    // 상가·빌라 겉모습 (외벽 종류, 색). 이웃한 건물이 같은 모습이 되지 않게 고른다
    const LOOK = [['house', 0xa3705e], ['tile', 0xffffff], ['panel', 0xffffff], ['house', 0xe0cbab], ['tile', 0xc9d2d6], ['house', 0x86695a], ['panel', 0x878e94], ['tile', 0xdccab0], ['house', 0xf1ece2], ['panel', 0xc4b39c]]; let last = -1;
    const look = n => { let i; do i = r.int(0, n - 1); while (i === last); last = i; return LOOK[i]; };
    for (const b of this.blocks) {
      const lx0 = b.x0 + SIDE, lz0 = b.z0 + SIDE, lx1 = b.x1 - SIDE, lz1 = b.z1 - SIDE, tree = (x, z, s0, s1, pine = 0) => this.trees.push({ x, z, s: r.range(s0, s1), y: Y0, k: r() < pine ? 1 : 0 });
      if (b.type === 'comm' || b.type === 'house') {
        const shop = b.type === 'comm';
        const row = (f0, f1, a0, a1, axis, face) => {
          let a = a0;
          while (a < a1 - 9) {
            let w = r.range(12, 24); if (a + w > a1 - 8) w = a1 - a; if (w < 8) break;
            const dep = r.range(13, 20), floors = shop ? r.int(2, 6) : r.int(3, 5), [style, tint] = look(shop ? LOOK.length : 6), first = a === a0, end = a + w > a1 - 1, X = axis === 'x';
            // 모퉁이 건물은 옆길 쪽에도 가게가 있다
            const shops = shop ? [face, ...(X && first ? ['w'] : []), ...(X && end ? ['e'] : [])] : [], lo = face === 'n' || face === 'w', p0 = lo ? f0 : f1 - dep, p1 = lo ? f0 + dep : f1;
            if (X) put(a, p0, a + w, p1, floors, style, tint, { shops }); else put(p0, a, p1, a + w, floors, style, tint, { shops });
            if (!shop) { const X0 = X ? a : p0, X1 = X ? a + w : p1, Z0 = X ? p0 : a, Z1 = X ? p1 : a + w, cx = face === 'w' ? X0 - 0.3 : face === 'e' ? X1 + 0.3 : (X0 + X1) / 2, cz = face === 'n' ? Z0 - 0.3 : face === 's' ? Z1 + 0.3 : (Z0 + Z1) / 2; misc.box(X ? 3 : 1.3, 0.16, X ? 1.3 : 3, { x: cx, y: Y0 + 2.7, z: cz, color: 0x6c6a66 }); misc.box(X ? 1.7 : 0.12, 2.3, X ? 0.12 : 1.7, { x: cx + (X ? 0 : face === 'w' ? 0.28 : -0.28), y: Y0 + 1.15, z: cz + (X ? (face === 'n' ? 0.28 : -0.28) : 0), color: 0x2b2f33 }); }
            a += w + r.range(1, 3.5);
          }
        };
        row(lz0 + 0.6, lz1 - 0.6, lx0 + 0.6, lx1 - 0.6, 'x', 'n'); row(lz0 + 0.6, lz1 - 0.6, lx0 + 0.6, lx1 - 0.6, 'x', 's');
        row(lx0 + 0.6, lx1 - 0.6, lz0 + 24, lz1 - 24, 'z', 'w'); row(lx0 + 0.6, lx1 - 0.6, lz0 + 24, lz1 - 24, 'z', 'e');
        for (let k = 0; k < 10; k++) tree(r.range(lx0 + 30, lx1 - 30), r.range(lz0 + 30, lz1 - 30), 0.8, 1.2, 0.2);
      } else if (b.type === 'office') {
        const G = [0xffffff, 0xe6f0ff, 0xdfe8ee, 0xf2f2f2], h = (m, x) => Math.round(r.range(m, x) / 3.8);
        put(lx0 + 8, lz0 + 8, lx0 + 38, lz0 + 40, h(62, 96), 'office', r.pick(G)); put(lx1 - 40, lz1 - 36, lx1 - 8, lz1 - 8, h(40, 70), 'office', r.pick(G)); put(lx1 - 34, lz0 + 10, lx1 - 8, lz0 + 44, h(24, 40), 'office', r.pick(G));
        put(lx0 + 10, lz1 - 30, lx0 + 46, lz1 - 10, 3, 'panel', 0xe9e3d8, { shops: ['s', 'w', 'n', 'e'] });
        for (let k = 0; k < 14; k++) tree(r.range(lx0 + 45, lx1 - 45), r.range(lz0 + 50, lz1 - 45), 0.8, 1.1, 0.25);
        // 사옥 앞 광장: 가운데 분수 못과 나무 의자, 화단
        { const mx = (lx0 + lx1) / 2 - 2, mz = (lz0 + lz1) / 2; misc.cyl(6.2, 6.4, 0.5, 28, { x: mx, y: Y0 + 0.25, z: mz, color: 0x8f8a82 }); misc.cyl(5.7, 5.7, 0.04, 28, { x: mx, y: Y0 + 0.5, z: mz, color: 0x24414a }); misc.cyl(0.9, 1.2, 1.3, 14, { x: mx, y: Y0 + 0.9, z: mz, color: 0xa7a299 }); misc.add(new THREE.TorusGeometry(1.5, 0.22, 8, 28), { x: mx, y: Y0 + 3.0, z: mz, ry: 0.6, color: 0x9aa4aa }); this.addCircle(mx, mz, 6.4);
          for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.39, x = mx + Math.cos(a) * 11, z = mz + Math.sin(a) * 11; misc.box(2.2, 0.55, 2.2, { x, y: Y0 + 0.27, z, ry: -a, color: 0x8f8a82 }); misc.box(1.9, 0.06, 1.9, { x, y: Y0 + 0.55, z, ry: -a, color: 0x3d3226 }); this.trees.push({ x, z, s: 0.8, y: Y0 + 0.5, k: 0 }); for (const s of [-1, 1]) misc.box(0.5, 0.08, 2.0, { x: x - Math.cos(a) * 1.45, y: Y0 + 0.45, z: z - Math.sin(a) * 1.45, ry: -a, color: 0x8b5e3c }); } }
        // 출입구 차양
        for (const [x, z, ry] of [[lx0 + 38.8, lz0 + 24, 0], [lx1 - 40.8, lz1 - 22, 0], [lx1 - 21, lz0 + 44.8, 1]]) { misc.box(ry ? 9 : 2.6, 0.3, ry ? 2.6 : 9, { x, y: Y0 + 3.6, z, color: 0x4a5258 }); misc.box(ry ? 6 : 0.1, 3.2, ry ? 0.1 : 6, { x: x + (ry ? 0 : x > (lx0 + lx1) / 2 ? 0.85 : -0.85), y: Y0 + 1.6, z: z - (ry ? 0.85 : 0), color: 0x1d2428 }); }
        // 화단
        for (const [x, z, w, d] of [[lx0 + 23, lz0 + 4.4, 24, 1.8], [lx0 + 4.4, lz0 + 24, 1.8, 26], [lx1 - 4.4, lz0 + 27, 1.8, 26], [lx1 - 24, lz1 - 4.4, 24, 1.8]]) { misc.box(w + 0.4, 0.45, d + 0.4, { x, y: Y0 + 0.22, z, color: 0xa29c92 }); misc.box(w, 0.06, d, { x, y: Y0 + 0.45, z, color: 0x3f3326 }); this.shrubs(x - w / 2 + 0.5, z - d / 2 + 0.5, x + w / 2 - 0.5, z + d / 2 - 0.5, 0.9, Y0 + 0.42, 0.95); }
      } else if (b.type === 'apt') {
        let n = 0; const base = b.bi === 0 && b.bj === 0 ? 0 : 4, ci = (b.bi + b.bj) % 3, acc = [0x5f8fb5, 0x6d9f85, 0xc58f5e][ci], dk = [0x2c4a68, 0x2f5a47, 0x7c4a26][ci];
        for (const zz of [lz0 + 16, lz0 + 72]) for (const xx of [lx0 + 8, lx0 + 68]) {
          const H = put(xx, zz, xx + 52, zz + 12.5, r.int(15, 23), 'apt', r.pick([0xffffff, 0xf6efe2, 0xedf1f3]), { plain: ['w', 'e'], base: 0.8 }), idx = (base + n++) % 8, cu = (idx % 4) / 4, cv = Math.floor(idx / 4), uv = [cu, 1 - (cv + 1) / 2, cu + 0.25, 1 - cv / 2], zc = zz + 6.25;
          for (const s of [-1, 1]) { const x = s < 0 ? xx - 0.02 : xx + 52.02; B.panel(nums, x + s * 0.05, Y0 + H - 5.6, zc, s, 0, 7.6, 7.6, uv); const st = (w, z, y0, y1, c) => B.mass.box(0.1, y1 - y0, w, { x, y: Y0 + (y0 + y1) / 2, z: zc + z, color: c }); st(1.9, 3.3, 7.4, H - 10.4, acc); st(0.45, 1.75, 7.4, H - 10.4, dk); st(0.45, 0.95, 7.4, H - 15, 0xb4b8bb); st(12.5, 0, H - 10.4, H - 9.7, acc); st(12.5, 0, H - 10.75, H - 10.55, dk); st(12.5, 0, 0, 7, 0xa79d8e); st(12.5, 0, 7, 7.35, 0xe9e4da); }
          for (const q of [0.125, 0.375, 0.625, 0.875]) { const x = xx + 52 * q; misc.box(3.4, 0.22, 2.4, { x, y: Y0 + 3.1, z: zz - 1.1, color: 0xb9b5ac }); for (const s of [-1.4, 1.4]) misc.box(0.24, 3, 0.24, { x: x + s, y: Y0 + 1.5, z: zz - 2, color: 0xcfcac0 }); misc.box(2.2, 2.4, 0.1, { x, y: Y0 + 1.2, z: zz - 0.05, color: 0x2a2f34 }); }
          this.shrubs(xx + 1, zz + 13.4, xx + 51, zz + 13.4, 0.95, Y0 - 0.02, 0.9);
        }
        for (let k = 0; k < 46; k++) { const x = r.range(lx0 + 3, lx1 - 3), z = r.range(lz0 + 3, lz1 - 3); if (!this.hitsBox(x, z, 2.7)) tree(x, z, 0.8, 1.3, 0.3); }
      } else if (b.type === 'park') {
        // 산책로, 정자, 긴 의자
        const pc = 0xb8ab92, mx = (lx0 + lx1) / 2, mz = (lz0 + lz1) / 2, cx = mx + 30, cz = mz - 30;
        misc.box(lx1 - lx0 - 6, 0.03, 3, { x: mx, y: Y0 + 0.015, z: mz, color: pc }); misc.box(3, 0.03, lz1 - lz0 - 6, { x: mx, y: Y0 + 0.016, z: mz, color: pc }); misc.cyl(7, 7, 0.03, 32, { x: mx, y: Y0 + 0.018, z: mz, color: 0xa9a08d }); misc.cyl(2.6, 2.8, 0.55, 20, { x: mx, y: Y0 + 0.27, z: mz, color: 0x9c958b }); this.addCircle(mx, mz, 2.8); for (let k = 0; k < 9; k++) this.bush.push({ x: mx + Math.cos(k * 0.698) * 1.7, z: mz + Math.sin(k * 0.698) * 1.7, y: Y0 + 0.5, s: 0.95, k: 5 }); this.trees.push({ x: mx, z: mz, s: 0.85, y: Y0 + 0.5, k: 1 });
        for (const [px, pz] of [[-2.5, -2.5], [2.5, -2.5], [2.5, 2.5], [-2.5, 2.5]]) { misc.cyl(0.14, 0.16, 3, 10, { x: cx + px, y: Y0 + 1.5, z: cz + pz, color: 0x7a3b22 }); this.addCircle(cx + px, cz + pz, 0.2); }
        misc.box(5.6, 0.25, 5.6, { x: cx, y: Y0 + 0.5, z: cz, color: 0x8a5a3a }); misc.add(new THREE.ConeGeometry(5.4, 1.9, 4), { x: cx, y: Y0 + 4.05, z: cz, ry: Math.PI / 4, color: 0x4a5560 }); misc.box(7.4, 0.14, 7.4, { x: cx, y: Y0 + 3.1, z: cz, color: 0x3d4650 }); misc.box(6.2, 0.3, 6.2, { x: cx, y: Y0 + 2.9, z: cz, color: 0x2f6b4f });
        for (let k = 0; k < 10; k++) { const bx = r.range(lx0 + 10, lx1 - 10), bz = mz + (k % 2 ? 2.6 : -2.6); for (let j = 0; j < 3; j++) misc.box(1.8, 0.05, 0.13, { x: bx, y: Y0 + 0.46, z: bz + (j - 1) * 0.16, color: 0x8b5e3c }); misc.box(1.8, 0.13, 0.04, { x: bx, y: Y0 + 0.72, z: bz + (k % 2 ? 0.27 : -0.27), color: 0x8b5e3c }); misc.box(1.8, 0.13, 0.04, { x: bx, y: Y0 + 0.88, z: bz + (k % 2 ? 0.29 : -0.29), color: 0x8b5e3c }); for (const s of [-0.75, 0.75]) misc.box(0.05, 0.9, 0.5, { x: bx + s, y: Y0 + 0.45, z: bz, color: 0x3a3d40 }); }
        for (let k = 0; k < 110; k++) { const x = r.range(lx0 + 3, lx1 - 3), z = r.range(lz0 + 3, lz1 - 3); if (Math.abs(x - mx) < 3.5 || Math.abs(z - mz) < 3.5 || Math.hypot(x - cx, z - cz) < 6.5 || Math.hypot(x - mx, z - mz) < 9) continue; tree(x, z, 0.9, 1.5, 0.28); }
        for (let k = 0; k < 90; k++) { const x = r.range(lx0 + 2, lx1 - 2), z = r.range(lz0 + 2, lz1 - 2); if (Math.abs(x - mx) < 2.6 || Math.abs(z - mz) < 2.6 || Math.hypot(x - cx, z - cz) < 5 || Math.hypot(x - mx, z - mz) < 8) continue; this.bush.push({ x, z, y: Y0 - 0.04, s: r.range(0.8, 1.6), k: 5 }); }
      } else if (b.type === 'school') {
        const gx = (lx0 + lx1) / 2; put(lx0 + 25, lz0 + 6, lx1 - 25, lz0 + 21, 4, 'school', 0xe6d8c0); misc.box(9, 0.3, 3.6, { x: gx, y: Y0 + 3.4, z: lz0 + 22.6, color: 0xcfc6b6 }); for (const s of [-4, 4]) misc.box(0.4, 3.3, 0.4, { x: gx + s, y: Y0 + 1.6, z: lz0 + 24, color: 0xe6dcc8 }); misc.box(6, 2.6, 0.12, { x: gx, y: Y0 + 1.3, z: lz0 + 21.06, color: 0x2a2f34 });
        dirt.add(new THREE.PlaneGeometry(lx1 - lx0 - 24, lz1 - lz0 - 46), { x: gx, y: Y0 + 0.012, z: (lz0 + lz1) / 2 + 14, rx: -Math.PI / 2, uvs: [(lx1 - lx0 - 24) / 4, (lz1 - lz0 - 46) / 4] });
        for (const sz of [lz0 + 34, lz1 - 12]) { misc.box(7.3, 0.12, 0.12, { x: gx, y: Y0 + 2.4, z: sz, color: 0xf0f0f0 }); for (const s of [-3.6, 3.6]) misc.box(0.12, 2.4, 0.12, { x: gx + s, y: Y0 + 1.2, z: sz, color: 0xf0f0f0 }); }
        for (let k = 0; k < 26; k++) tree(k % 2 ? lx0 + 4 : lx1 - 4, lz0 + 26 + (k >> 1) * 7.5, 0.9, 1.2);
        for (const x of [lx0 + 1, lx1 - 1]) this.shrubs(x, lz0 + 4, x, lz1 - 4, 1, Y0 - 0.02, 1.05); this.shrubs(lx0 + 4, lz1 - 1, lx1 - 4, lz1 - 1, 1, Y0 - 0.02, 1.05);
      } else if (b.type === 'parking') this.buildParking(b, put, misc);
    }
    const lit = { office: 0.34, apt: 0.4, house: 0.4, tile: 0.34, panel: 0.36, school: 0.12 };
    for (const k in B.walls) addMesh(B.walls[k], facadeMat(k, lit[k]), { cast: true, name: 'walls_' + k, cell: 2 });
    addMesh(B.shops, shopMat(), { name: 'shops', cell: 2 }); addMesh(B.boards, boardMat(), { recv: false, name: 'boards', cell: 2 });
    addMesh(B.roof, lam({ map: TEX.conc().map }), { name: 'roofs', whole: true }); addMesh(B.mass, lam({}), { cast: true, name: 'mass', cell: 2 }); addMesh(B.trim, lam({ roughness: 0.6 }), { cast: this.q === 'high', name: 'trim', far: 200, cell: 0.5, detail: true });
    addMesh(nums, lam({ map: T.aptnum, transparent: true, depthWrite: false }), { recv: false, name: 'aptnum' });
    addMesh(dirt, groundSurface('dirt', { key: 'yard' }), { name: 'dirt' });
  }

  // 주차장 블록 (도로 높이, 울타리, 구획선, 마트)
  buildParking(b, put, misc) {
    this.stallLines = [];
    // 울타리(산울타리): 둥근 사각 둘레를 따라, 출입구 제외
    const gaps = [{ side: 'n', a: b.x0 + 52, b: b.x0 + 64 }, { side: 'w', a: b.z0 + 40, b: b.z0 + 52 }];
    const perim = [];
    const step = 1.0, hr = rng(31);
    for (let x = b.x0 + RC; x <= b.x1 - RC; x += step) { perim.push([x, b.z0 + 0.5, 'n', x]); perim.push([x, b.z1 - 0.5, 's', x]); }
    for (let z = b.z0 + RC; z <= b.z1 - RC; z += step) { perim.push([b.x0 + 0.5, z, 'w', z]); perim.push([b.x1 - 0.5, z, 'e', z]); }
    for (const [x, z, sd, t] of perim) {
      if (gaps.some(g => g.side === sd && t > g.a && t < g.b)) continue;
      this.addCircle(x, z, 0.55); this.bush.push({ x: x + hr.range(-0.1, 0.1), z: z + hr.range(-0.1, 0.1), y: 0.02, s: hr.range(0.95, 1.15), k: 5 }); // 산울타리
    }
    for (const [ax, az, bx, bz] of [[b.x0 + RC, b.z0 + 0.5, gaps[0].a, b.z0 + 0.5], [gaps[0].b, b.z0 + 0.5, b.x1 - RC, b.z0 + 0.5], [b.x0 + RC, b.z1 - 0.5, b.x1 - RC, b.z1 - 0.5], [b.x0 + 0.5, b.z0 + RC, b.x0 + 0.5, gaps[1].a], [b.x0 + 0.5, gaps[1].b, b.x0 + 0.5, b.z1 - RC], [b.x1 - 0.5, b.z0 + RC, b.x1 - 0.5, b.z1 - RC]]) { misc.box(bx - ax + 0.9, 0.5, bz - az + 0.9, { x: (ax + bx) / 2, y: 0.25, z: (az + bz) / 2, color: 0x24331a }); misc.box(bx - ax + 1.2, 0.14, bz - az + 1.2, { x: (ax + bx) / 2, y: 0.07, z: (az + bz) / 2, color: 0xa9a59c }); }
    // 모서리 화분
    for (const [cx, cz] of [[b.x0 + 6.5, b.z0 + 6.5], [b.x1 - 6.5, b.z0 + 6.5], [b.x0 + 6.5, b.z1 - 6.5], [b.x1 - 6.5, b.z1 - 6.5]]) { // 모서리 곡선(반경 RC) 안쪽에 들어오도록
      misc.box(3.8, 0.7, 3.8, { x: cx, y: 0.35, z: cz, color: 0x9c958b }); misc.box(3.4, 0.06, 3.4, { x: cx, y: 0.71, z: cz, color: 0x3f3326 }); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1.3], [0, -1.3], [1.3, 0], [-1.3, 0]]) this.bush.push({ x: cx + p, z: cz + q, y: 0.7, s: 0.8, k: 5 }); this.addBox(cx - 1.9, cz - 1.9, cx + 1.9, cz + 1.9);
      this.trees.push({ x: cx, z: cz, s: 0.7, y: 0.7 });
    }
    // 주차 구획 (직각주차 2.5 x 5.0)
    const SW = 2.5, SD = 5.0, xs0 = b.x0 + 26, xs1 = b.x1 - 20;
    const rows = [ // [z 시작(통로쪽), 방향 +1: 남쪽으로 깊어짐]
      { z: b.z0 + 17, dir: 1 }, { z: b.z0 + 17 + 2 * SD, dir: -1 },
      { z: b.z0 + 17 + 2 * SD + 7.5, dir: 1 }, { z: b.z0 + 17 + 4 * SD + 7.5, dir: -1 },
    ];
    this.lot = { b, aisles: [b.z0 + 13, b.z0 + 17 + 2 * SD + 3.75, b.z0 + 17 + 4 * SD + 7.5 + 3.75], xs0, xs1 };
    for (const row of rows) {
      const zIn = row.z, zOut = row.z + row.dir * SD, zc = (zIn + zOut) / 2;
      const n = Math.floor((xs1 - xs0) / SW);
      for (let k = 0; k <= n; k++) this.stallLines.push([xs0 + k * SW, zc, SD, 0.12, 0]);
      this.stallLines.push([(xs0 + xs0 + n * SW) / 2, zOut, 0.12, n * SW, 0]);
      for (let k = 0; k < n; k++) {
        const cx = xs0 + (k + 0.5) * SW;
        // 주차 차량의 앞이 통로 반대쪽(벽 쪽)을 향하게: 통로 → 안쪽 방향
        const h = row.dir > 0 ? 0 : Math.PI;
        this.stalls.push({ x: cx, z: zc, h, w: SW, d: SD, zIn, row: rows.indexOf(row), k, occ: false });
      }
    }
    // 주차 차량 (40%) — 목표 구획 후보는 비워 둔다
    const r2 = rng(77);
    for (const st of this.stalls) {
      if (r2() < 0.42 && !(st.row === 0 && st.k >= 18 && st.k <= 24)) {
        st.occ = true;
        const h = st.h + (r2() < 0.5 ? 0 : Math.PI) + (r2() - 0.5) * 0.06;
        const px = st.x + (r2() - 0.5) * 0.25, pz = st.z + (r2() - 0.5) * 0.3;
        this.parked.push({ x: px, z: pz, h, type: r2() < 0.7 ? 0 : r2() < 0.6 ? 1 : 2, color: r2() });
        this.addBox(px - 0.92, pz - 2.3, px + 0.92, pz + 2.3);
      }
    }
    // 마트 건물
    put(b.x0 + 18, b.z1 - 58, b.x1 - 18, b.z1 - 12, 3, 'panel', 0xffffff, { shops: ['n', 'w', 'e', 's'], roof: 0x9a9a96 });
    // 주차 표지
    this.signs = this.signs || [];
    this.signs.push({ x: b.x0 + 50, z: b.z0 - 0.0 + 1.2, h: Math.PI, kind: TX.SIGN.PARK, y: 2.6 });
  }

  // 떨기나무 줄
  shrubs(x0, z0, x1, z1, step, y, s) { const r = this.r, nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step)); for (let i = 0; i <= (x1 > x0 + 0.1 ? nx : 0); i++) for (let j = 0; j <= (z1 > z0 + 0.1 ? nz : 0); j++) this.bush.push({ x: x0 + (x1 - x0) * i / nx + r.range(-0.12, 0.12), z: z0 + (z1 - z0) * j / nz + r.range(-0.12, 0.12), y, s: s * r.range(0.88, 1.12), k: 5 }); }
  // 가로수 밑 흙 구덩이
  pit(x, z) { this.misc.flat(x, z, 1.5, 1.5, 0, CURB + 0.006, 0x6f6c66); this.misc.flat(x, z, 1.26, 1.26, 0, CURB + 0.010, 0x3d3226); }
  // 보도 한 변: 나무 사이 화단, 버스 정류장, 분전함, 쓰레기통
  dressEdge(b, ax, az, ux, uz, nx, nz, len) {
    const r = this.r, m = this.misc, at = (t, d) => [ax + ux * t - nx * d, az + uz * t - nz * d], box = (t, d, w, h, dp, y, color) => { const [x, z] = at(t, d); m.box(Math.abs(ux) * w + Math.abs(nx) * dp, h, Math.abs(uz) * w + Math.abs(nz) * dp, { x, y: CURB + y, z, color }); };
    for (const q of [9, 10.6, 12.2]) for (const t of [q, len - q]) { const [x, z] = at(t, 0.45); m.cyl(0.062, 0.07, 0.86, 7, { x, y: CURB + 0.43, z, color: 0x4a5157 }); m.cyl(0.069, 0.07, 0.1, 7, { x, y: CURB + 0.7, z, color: 0xd8b23a }); this.addCircle(x, z, 0.08); } // 횡단보도 앞 말뚝
    const green = r() < (b.type === 'comm' ? 0.4 : 0.75), stop = (b.type === 'comm' || b.type === 'office' || b.type === 'apt') && r() < 0.4 ? 21 + 13 * r.int(2, 5) : -1;
    for (let t = 21; t + 13 < len - 20; t += 13) {
      const c = t + 6.5;
      if (t === stop) { // 버스 정류장
        box(c, 2.0, 4.6, 0.12, 1.7, 2.55, 0x3a4147); box(c, 2.0, 4.7, 0.05, 1.8, 2.63, 0x59636b); for (const s of [-2.1, 2.1]) for (const d of [1.35, 2.65]) box(c + s, d, 0.09, 2.5, 0.09, 1.25, 0x3a4147); box(c - 0.3, 2.62, 3.2, 0.07, 0.42, 0.46, 0x9a7a52); for (const s of [-1.5, 0.9]) box(c + s, 2.62, 0.08, 0.44, 0.36, 0.22, 0x3a4147);
        { const [x, z] = at(c - 2.1, 2.0), B = this.bld, i = r.pick([1, 2, 3, 5, 6, 7, 9, 12, 14, 18]); box(c - 2.1, 2.0, 0.14, 2.0, 1.24, 1.38, 0x3a4147); for (const s of [1, -1]) { B.panel(B.boards, x + ux * s * 0.08, CURB + 1.98, z + uz * s * 0.08, ux * s, uz * s, 1.1, 0.55, boardUV(i, 0, 2)); B.panel(B.boards, x + ux * s * 0.08, CURB + 1.1, z + uz * s * 0.08, ux * s, uz * s, 1.1, 1.1, [0.008, 0.953, 0.02, 0.958]); } }
        const [x, z] = at(c + 3.4, 0.75); m.cyl(0.04, 0.04, 2.9, 6, { x, y: CURB + 1.45, z, color: 0x7d858b }); m.cyl(0.3, 0.3, 0.05, 16, { x, y: CURB + 2.75, z, rx: Math.PI / 2, ry: ux ? Math.PI / 2 : 0, color: 0x2467b2 }); m.box(ux ? 0.05 : 0.5, 0.7, ux ? 0.5 : 0.05, { x, y: CURB + 2.0, z, color: 0xe8ecee }); const [x9, z9] = at(c, 2.7); this.stops.push({ x: at(c, 1.5)[0], z: at(c, 1.5)[1], ux, uz, nx, nz }); this.addBox(x9 - (Math.abs(ux) * 2.3 + 0.1), z9 - (Math.abs(uz) * 2.3 + 0.1), x9 + Math.abs(ux) * 2.3 + 0.1, z9 + Math.abs(uz) * 2.3 + 0.1);
      } else if (green && r() < 0.85) { const L = 9.4, [x0, z0] = at(c - L / 2 + 0.6, 1.5), [x1, z1] = at(c + L / 2 - 0.6, 1.5); box(c, 1.5, L, 0.16, 1.05, 0.07, 0xa7a39a); box(c, 1.5, L - 0.24, 0.17, 0.82, 0.08, 0x3d3226); this.shrubs(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 0.78, CURB + 0.1, 0.74); }
      else if (r() < 0.16) { // 배전함: 받침, 문 두 짝, 통풍구, 손잡이
        const gc = r.pick([0x6d7f78, 0x8b9190]); box(c, 0.95, 1.2, 0.12, 0.6, 0.06, 0x9a968d); box(c, 0.95, 1.1, 1.24, 0.5, 0.74, gc); box(c, 0.95, 1.18, 0.07, 0.58, 1.39, 0x59655f); for (const s of [-1, 1]) for (const o of [0.695, 1.205]) { box(c + s * 0.27, o, 0.5, 1.12, 0.02, 0.74, 0x7f928a); for (let k = 0; k < 4; k++) box(c + s * 0.27, o + Math.sign(o - 0.95) * 0.008, 0.34, 0.025, 0.012, 1.1 + k * 0.06, 0x3c4642); } box(c - 0.05, 0.68, 0.03, 0.14, 0.03, 0.78, 0x2b3033); box(c + 0.27, 0.682, 0.2, 0.17, 0.012, 0.86, 0xd9b52a); } else if (r() < 0.2) { const [x, z] = at(c, 1.0); m.cyl(0.26, 0.24, 0.9, 12, { x, y: CURB + 0.45, z, color: 0x4d5458 }); m.cyl(0.29, 0.29, 0.07, 12, { x, y: CURB + 0.92, z, color: 0x2f3437 }); }
    }
  }

  // 가로수, 가로등, 표지판, 외곽 가드레일
  buildStreet(lam, addMesh) {
    const r = this.r, misc = this.misc, T = this.tex;
    const signB = new GeoBuilder();
    this.signs = this.signs || [];
    for (const b of this.blocks) {
      const edges = [ // [x0,z0,x1,z1, 법선(도로쪽)]
        [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x0, b.z1, b.x1, b.z1, 0, 1], [b.x0, b.z0, b.x0, b.z1, -1, 0], [b.x1, b.z0, b.x1, b.z1, 1, 0],
      ];
      for (const [ax, az, bx, bz, nx, nz] of edges) {
        const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
        if (b.type !== 'parking') for (let t = 21; t < len - 20; t += 13) {
          const x = ax + ux * t - nx * 1.5, z = az + uz * t - nz * 1.5;
          this.trees.push({ x, z, s: r.range(0.92, 1.14), y: CURB }); this.pit(x, z);
        }
        if (b.type !== 'parking') this.dressEdge(b, ax, az, ux, uz, nx, nz, len);
        for (let t = 30; t < len - 25; t += 34) { // 가로등
          const x = ax + ux * t - nx * 0.7, z = az + uz * t - nz * 0.7;
          misc.cyl(0.07, 0.12, 8, 8, { x, y: CURB + 4, z, color: 0x5d646a });
          misc.cyl(0.18, 0.2, 0.6, 8, { x, y: CURB + 0.3, z, color: 0x4a5055 });
          misc.box(Math.abs(nx) * 2.6 + 0.09, 0.09, Math.abs(nz) * 2.6 + 0.09, { x: x + nx * 1.3, y: CURB + 8, z: z + nz * 1.3, color: 0x5d646a });
          misc.box(Math.abs(nx) * 0.7 + 0.28, 0.12, Math.abs(nz) * 0.7 + 0.28, { x: x + nx * 2.5, y: CURB + 7.95, z: z + nz * 2.5, color: 0x3c4246 });
          this.lampPts.push({ x: x + nx * 2.5, y: CURB + 7.86, z: z + nz * 2.5, nx, nz });
          this.addCircle(x, z, 0.16);
        }
      }
    }
    // 외곽 가로수/가드레일
    for (let k = 0; k < 4; k++) {
      const s = k < 2 ? -1 : 1, axis = k % 2;
      const edge = s * (OX + 3.8);
      for (let t = -HALF + 20; t <= HALF - 20; t += 13) {
        const x = axis ? edge - s * 1.4 : t, z = axis ? t : edge - s * 1.4;
        this.trees.push({ x, z, s: r.range(0.95, 1.25), y: CURB }); this.pit(x, z);
      }
      const L = 2 * (OX + 3.8);
      misc.box(axis ? 0.25 : L, 0.6, axis ? L : 0.25, { x: axis ? edge : 0, y: CURB + 0.45, z: axis ? 0 : edge, color: 0xd9dcdf });
      for (let t = -L / 2; t <= L / 2; t += 4) misc.box(0.12, 0.75, 0.12, { x: axis ? edge : t, y: CURB + 0.37, z: axis ? t : edge, color: 0x9aa0a6 });
      this.addBox(axis ? edge - 0.3 : -L / 2, axis ? -L / 2 : edge - 0.3, axis ? edge + 0.3 : L / 2, axis ? L / 2 : edge + 0.3);
    }
    // 속도 제한 표지: 각 도로 시작부 오른쪽
    for (const rd of this.roads) {
      const [dx, dz] = DIRS[rd.d], [rx, rz] = DIRS[(rd.d + 1) % 4];
      const t = BOX + 26, x = rd.from.x + dx * t + rx * (W + 1.0), z = rd.from.z + dz * t + rz * (W + 1.0);
      const kmh = Math.round(rd.limit * 3.6);
      const kind = kmh === 30 ? TX.SIGN.L30 : kmh === 60 ? TX.SIGN.L60 : TX.SIGN.L50;
      this.signs.push({ x, z, h: Math.atan2(-dx, -dz), kind, y: 2.7 });
      if (rd.school) {
        this.signs.push({ x, z, h: Math.atan2(-dx, -dz), kind: TX.SIGN.ZONE, y: 1.95, w: 1.5, hgt: 0.75, wcells: 2 });
        const t2 = BOX + 60;
        this.signs.push({ x: rd.from.x + dx * t2 + rx * (W + 1.0), z: rd.from.z + dz * t2 + rz * (W + 1.0), h: Math.atan2(-dx, -dz), kind: TX.SIGN.CHILD, y: 2.6 });
      }
    }
    // 표지판 메쉬
    for (const s of this.signs) {
      const w = s.w || 0.9, hh = s.hgt || 0.9;
      let [u0, v0, u1, v1] = TX.cellUV(s.kind, s.wcells || 1);
      if (s.kind === TX.SIGN.ZONE) { u0 = 4 / 512; u1 = 252 / 512; v1 = 1 - 152 / 512; v0 = 1 - 232 / 512; }
      const g = new THREE.PlaneGeometry(w, hh);
      g.attributes.uv.array.set([u0, v1, u1, v1, u0, v0, u1, v0]);
      signB.add(g, { x: s.x, y: CURB + s.y, z: s.z, ry: s.h });
      const bx = s.x - Math.sin(s.h) * 0.025, bz = s.z - Math.cos(s.h) * 0.025;
      const round = s.kind === TX.SIGN.L50 || s.kind === TX.SIGN.L30 || s.kind === TX.SIGN.L60 || s.kind === TX.SIGN.L40 || s.kind === TX.SIGN.NOUTURN;
      if (round) misc.cyl(w * 0.47, w * 0.47, 0.03, 18, { x: bx, y: CURB + s.y, z: bz, rx: Math.PI / 2, ry: s.h, color: 0x8d9398 });
      else if (s.kind !== TX.SIGN.CHILD && s.kind !== TX.SIGN.STOP) misc.box(w * 0.95, hh * (s.kind === TX.SIGN.ZONE ? 0.65 : 0.95), 0.03, { x: bx, y: CURB + s.y, z: bz, ry: s.h, color: 0x8d9398 });
      if (!s.noPole) { misc.cyl(0.04, 0.04, s.y + 0.4, 6, { x: s.x - Math.sin(s.h) * 0.05, y: CURB + (s.y + 0.4) / 2, z: s.z - Math.cos(s.h) * 0.05, color: 0x9aa0a6 }); this.addCircle(s.x, s.z, 0.08); }
    }
    addMesh(signB, lam({ map: T.signs, alphaTest: 0.5 }), { recv: false, name: 'signs', far: 240, cell: 2 });

    // 나무와 떨기나무
    for (const t of this.trees) t.near = true;
    woods(this.scene, this.trees.concat(this.bush), this.q, { seed: 7, lod: this.lod });
    for (const t of this.trees) this.addCircle(t.x, t.z, 0.28 * t.s);
    // 가로등 불빛 + 상점에서 새어 나오는 빛
    const lights = this.lampPts.map(l => ({ x: l.x, z: l.z, r: 9.5, c: [6.4, 4.6, 2.7] }));
    for (const b of this.blocks) if (b.type === 'comm') for (let t = 18; t < b.x1 - b.x0 - 14; t += 9) for (const [x, z] of [[b.x0 + t, b.z0 + 3], [b.x0 + t, b.z1 - 3], [b.x0 + 3, b.z0 + t], [b.x1 - 3, b.z0 + t]]) lights.push({ x, z, r: 3.2, c: r() < 0.5 ? [1.5, 1.25, 0.9] : [1.0, 1.2, 1.5] });
    if (this.lot) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) lights.push({ x: this.lot.xs0 + 8 + i * 24, z: this.lot.b.z0 + 22 + j * 22, r: 9, c: [3.4, 3.4, 3.1] });
    this.lamp = lampMap(lights, 0, 0, 2 * (OX + 25), this.q === 'high' ? 1536 : 1024);
    const hg = new GeoBuilder();
    for (const l of this.lampPts) hg.box(Math.abs(l.nx) * 0.55 + 0.2, 0.03, Math.abs(l.nz) * 0.55 + 0.2, { x: l.x, y: l.y, z: l.z });
    this.lampHeads = addMesh(hg, new THREE.MeshBasicMaterial({ color: 0xffffff }), { recv: false, name: 'lampheads', whole: true });
    this.lampGlow = glows(this.scene, this.lampPts.map(l => ({ x: l.x, y: l.y - 0.1, z: l.z, c: [2.6, 1.8, 1.0] })), 3.4);
    this.beaconGlow = glows(this.scene, this.bld.beacons, 7);
  }
  // 시간대에 맞춰 조명 켜기
  setNight(n) {
    const on = n > 0.05; this.lampGlow.visible = this.beaconGlow.visible = on;
    this.lampHeads.material.color.setRGB(on ? 14 : 0.7, on ? 10 : 0.7, on ? 6 : 0.7);
  }

  // 신호등 (기둥/암/등화 인스턴스)
  buildSignals(lam, addMesh) {
    const misc = this.misc, T = this.tex;
    const heads = [];
    for (const nd of this.nodes) {
      if (!nd.sig) continue;
      for (const din of nd.sig.ap) {
        const [dx, dz] = DIRS[din], [rx, rz] = DIRS[(din + 1) % 4];
        const px = nd.x + dx * (BOX + 2.2) + rx * (W + 1.2), pz = nd.z + dz * (BOX + 2.2) + rz * (W + 1.2);
        misc.cyl(0.13, 0.17, 6.4, 10, { x: px, y: CURB + 3.2, z: pz, color: 0x9ba2a8 });
        this.addCircle(px, pz, 0.22);
        const armLen = W + 1.2 - 2.0;
        const ax = px - rx * armLen / 2, az = pz - rz * armLen / 2;
        misc.box(Math.abs(rx) * armLen + 0.14, 0.14, Math.abs(rz) * armLen + 0.14, { x: ax, y: CURB + 6.1, z: az, color: 0x9ba2a8 });
        const hx = nd.x + dx * (BOX + 2.2) + rx * 3.4, hz = nd.z + dz * (BOX + 2.2) + rz * 3.4, hy = CURB + 5.55;
        const h = Math.atan2(-dx, -dz); // 접근 차량을 향함
        misc.box(2.25, 0.62, 0.42, { x: hx, y: hy, z: hz, ry: h, color: 0x24282c });
        misc.box(0.08, 0.5, 0.08, { x: hx, y: hy + 0.5, z: hz, color: 0x24282c });
        // 차양
        for (let k = 0; k < 4; k++) {
          const o = (k - 1.5) * 0.52;
          misc.box(0.44, 0.04, 0.22, { x: hx + rx * o - dx * 0.3, y: hy + 0.27, z: hz + rz * o - dz * 0.3, ry: h, color: 0x1a1d20 });
        }
        heads.push({ nd, din, x: hx - dx * 0.215, y: hy, z: hz - dz * 0.215, h, rx, rz });
      }
    }
    this.heads = heads;
    const n = heads.length;
    const lampG = new THREE.CircleGeometry(0.19, 16);
    const lamps = new THREE.InstancedMesh(lampG, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) }), n * 4);
    const arrows = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5), map: T.arrow, transparent: true, depthWrite: false }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const gpos = new Float32Array(n * 4 * 3), gcol = new Float32Array(n * 4 * 3);
    heads.forEach((hd, i) => {
      e.set(0, hd.h, 0); q.setFromEuler(e);
      for (let k = 0; k < 4; k++) {
        const o = (k - 1.5) * 0.52; // 운전자 기준 왼→오: 적 황 좌 녹
        const x = hd.x + hd.rx * o, z = hd.z + hd.rz * o;
        pv.set(x, hd.y, z); m.compose(pv, q, one); lamps.setMatrixAt(i * 4 + k, m);
        if (k === 2) { pv.set(x - Math.sin(hd.h) * -0.01, hd.y, z - Math.cos(hd.h) * -0.01); m.compose(pv, q, one); arrows.setMatrixAt(i, m); }
        gpos.set([x + Math.sin(hd.h) * 0.08, hd.y, z + Math.cos(hd.h) * 0.08], (i * 4 + k) * 3);
      }
    });
    lamps.instanceMatrix.needsUpdate = true; arrows.instanceMatrix.needsUpdate = true;
    const black = new THREE.Color(0);
    for (let i = 0; i < n * 4; i++) lamps.setColorAt(i, black);
    for (let i = 0; i < n; i++) arrows.setColorAt(i, black);
    lamps.computeBoundingSphere(); arrows.computeBoundingSphere();
    this.scene.add(lamps, arrows);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
    gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    const glow = new THREE.Points(gg, glowMat({ size: 2.2, map: TX.glowTex(), vertexColors: true, sizeAttenuation: true }, THREE.PointsMaterial));
    this.scene.add(glow);
    this.lampMesh = lamps; this.arrowMesh = arrows; this.glow = glow;
    this.headState = new Array(n).fill('');
  }

  updateSignals() {
    const C = {
      R: new THREE.Color(0xff2a1a), Roff: new THREE.Color(0x2a0c0a), Y: new THREE.Color(0xffb000), Yoff: new THREE.Color(0x2a1d06),
      G: new THREE.Color(0x19f08a), Goff: new THREE.Color(0x082016), A: new THREE.Color(0x19f08a), Aoff: new THREE.Color(0x0b1d14), body: new THREE.Color(0x101214),
    };
    this._C = this._C || C;
    const c = this._C;
    let dirty = false;
    const gc = this.glow.geometry.attributes.color;
    this.heads.forEach((hd, i) => {
      const st = this.sig(hd.nd, hd.din);
      if (st === this.headState[i]) return;
      this.headState[i] = st; dirty = true;
      const lamp = [st === 'R' ? c.R : c.Roff, st === 'Y' ? c.Y : c.Yoff, c.body, st === 'G' ? c.G : c.Goff];
      lamp.forEach((cc, k) => this.lampMesh.setColorAt(i * 4 + k, cc));
      this.arrowMesh.setColorAt(i, st === 'G' ? c.A : c.Aoff);
      const gl = [st === 'R' ? c.R : null, st === 'Y' ? c.Y : null, st === 'G' ? c.A : null, st === 'G' ? c.G : null];
      gl.forEach((cc, k) => gc.setXYZ(i * 4 + k, cc ? cc.r * 0.55 : 0, cc ? cc.g * 0.55 : 0, cc ? cc.b * 0.55 : 0));
    });
    if (dirty) { this.lampMesh.instanceColor.needsUpdate = true; this.arrowMesh.instanceColor.needsUpdate = true; gc.needsUpdate = true; }
  }

  // 원경: 산, 하늘
  buildScenery(lam, addMesh) {
    const misc = this.misc, r = rng(99);
    addMesh(misc, lam({}), { cast: true, name: 'misc', far: 240, cell: 0.5 });
    addRidges(this.scene, r);
    void addMesh;
  }

  // ───────── 충돌체 / 공간 해시 ─────────
  addBox(x0, z0, x1, z1) { this.obst.push({ t: 0, x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) }); }
  addCircle(x, z, rr) { this.obst.push({ t: 1, x, z, r: rr, x0: x - rr, z0: z - rr, x1: x + rr, z1: z + rr }); }
  hitsBox(x, z, pad) { return this.obst.some(o => o.t === 0 && x > o.x0 - pad && x < o.x1 + pad && z > o.z0 - pad && z < o.z1 + pad); }
  buildHash() {
    const C = 16;
    for (const o of this.obst) {
      for (let i = Math.floor(o.x0 / C); i <= Math.floor(o.x1 / C); i++) for (let j = Math.floor(o.z0 / C); j <= Math.floor(o.z1 / C); j++) {
        const k = i * 4096 + j; let a = this.hash.get(k); if (!a) this.hash.set(k, a = []); a.push(o);
      }
    }
    this._stamp = 0;
  }
  query(x0, z0, x1, z1, out = []) {
    const C = 16; out.length = 0; const st = ++this._stamp;
    for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) {
      const a = this.hash.get(i * 4096 + j); if (!a) continue;
      for (const o of a) if (o._s !== st) { o._s = st; out.push(o); }
    }
    return out;
  }

  // 노면: 0 도로, 1 보도/연석 위, 2 주차장(도로높이)
  surface(x, z) {
    if (!inRRect(x, z, -OX, -OX, OX, OX, OR)) return 1;
    const bi = Math.floor((x + HALF) / SP), bj = Math.floor((z + HALF) / SP);
    if (bi >= 0 && bi < N - 1 && bj >= 0 && bj < N - 1) {
      const b = this.blocks[bj * (N - 1) + bi];
      if (inRRect(x, z, b.x0, b.z0, b.x1, b.z1, RC)) return b.type === 'parking' ? 2 : 1;
    }
    return 0;
  }
  heightAt(x, z) { return this.surface(x, z) === 1 ? CURB : 0; }

  // 위치 → 도로 구간/교차로
  locate(x, z, o = {}) {
    const fi = (x + HALF) / SP, fj = (z + HALF) / SP, i = Math.round(fi), j = Math.round(fj);
    if (i >= 0 && i < N && j >= 0 && j < N) {
      const nd = this.nodes[j * N + i];
      if (Math.abs(x - nd.x) <= BOX && Math.abs(z - nd.z) <= BOX) { o.kind = 'node'; o.node = nd; return o; }
    }
    if (j >= 0 && j < N && Math.abs(z - (j * SP - HALF)) <= W + 0.8 && fi >= 0 && fi <= N - 1) {
      const i0 = Math.min(Math.floor(fi), N - 2);
      o.kind = 'seg'; o.axis = 0; o.a = this.nodes[j * N + i0]; o.b = this.nodes[j * N + i0 + 1]; o.c = z - (j * SP - HALF); o.along = x - o.a.x; return o;
    }
    if (i >= 0 && i < N && Math.abs(x - (i * SP - HALF)) <= W + 0.8 && fj >= 0 && fj <= N - 1) {
      const j0 = Math.min(Math.floor(fj), N - 2);
      o.kind = 'seg'; o.axis = 1; o.a = this.nodes[j0 * N + i]; o.b = this.nodes[(j0 + 1) * N + i]; o.c = x - (i * SP - HALF); o.along = z - o.a.z; return o;
    }
    o.kind = 'off'; return o;
  }

  // car: { x, z, off(보도 위) } 보도로 올라온 내 차를 사람들이 피한다
  update(dt, eye, car) {
    this.t += dt; if (eye) { this.lod.update(eye); this.people.update(dt, eye, car, !this.peopled); this.peopled = true; }
    this.updateSignals();
  }
}
