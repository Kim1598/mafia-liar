// 서킷 무대: 노면·연석·방호벽·지형·숲·관중석과 코스마다 다른 풍경을 만든다 (주행 계산은 track.js)
import * as THREE from '../lib/three.module.min.js';
import { rng, clamp, lerp, smooth, GeoBuilder, wrap, flatGrid } from './util.js';
import * as TX from './textures.js';
import { mat, hook, isLow, U } from './gfx.js';
import { NOISE, SNOWP, snowC, facadeMat, glows, lampMap } from './scenery.js';
import { roadSurface, kerbMat, groundSurface, wallMat, tyreTex, waterMat, adTex, adUV, crowdMat, fenceTex, signTex } from './surface.js';
import { woods, LodSet, rocks, grassMat, grassPatch, PAL } from './flora.js';
import * as P3 from './props.js';
import { real } from './realtracks.js';

// 테마: 지형 높낮이 amp, 나무 간격 gs(m)과 밀도 cv(잡음, 벽까지 거리), 나무 종류 비율 k, 지면 g, 벽 wall, 연석 색 kerb, 먼 산 ridge
export const L_FLAT = 6; // 바닥 층: 젖은 노면의 평면 반사에는 그리지 않는다
export const THEME = {
  park: { amp: 10, gs: 10.5, cv: n => 0.04 + 0.86 * smooth(0.49, 0.59, n), k: [[0, 0.78], [1, 0.22]], g: 'grass', wall: 'conc', kerb: 'red', mow: 1, ridge: ['green', 170], bush: 90, flower: 0xf4e27a },
  gp: { amp: 14, gs: 11, cv: (n, d) => 0.02 + 0.86 * smooth(0.52, 0.61, n) * smooth(8, 26, d), k: [[0, 0.7], [1, 0.3]], g: 'grass', wall: 'conc', kerb: 'red', mow: 1, ridge: ['green', 190], bush: 40, tyre: 1 },
  coast: { amp: 26, gs: 12, cv: n => 0.05 + 0.7 * smooth(0.49, 0.61, n), k: [[0, 0.4], [1, 0.32], [3, 0.28]], g: 'grass', wall: 'armco', kerb: 'blue', ridge: ['green', 170], bush: 130, dry: 0xd9cf9a, dryK: 0.7, rock: 40, tyre: 1 },
  mountain: { amp: 95, gs: 11.5, cv: n => 0.30 + 0.65 * smooth(0.40, 0.56, n), k: [[1, 0.5], [7, 0.5]], g: 'grass', wall: 'armco', kerb: 'red', ridge: ['autumn', 380], bush: 160, dry: 0xc9a35a, dryK: 0.8, rock: 110, rel: 1, rk: 1, grass: [0x8a8a42, 0xc9a85a] },
  street: { amp: 0, near: 60, k: [[0, 1]], g: 'pave', wall: 'led', kerb: 'blue', ridge: ['green', 130], flat: 1 },
  oval: { amp: 5, gs: 11.5, cv: (n, d) => 0.84 * smooth(0.53, 0.62, n) * smooth(20, 60, d), k: [[0, 0.85], [1, 0.15]], g: 'grass', wall: 'safer', kerb: 'red', mow: 1, ridge: ['green', 130] },
  harbor: { amp: 0, k: [[0, 1]], g: 'pave', wall: 'jersey', kerb: 'yellow', ridge: ['green', 170], flat: 1 },
  airfield: { amp: 0, gs: 12, cv: (n, d) => 0.86 * smooth(0.51, 0.59, n) * smooth(66, 90, d), k: [[0, 0.8], [1, 0.2]], g: 'conc', wall: 'plastic', kerb: 'orange', ridge: ['green', 150], flat: 1, outer: 'grass' },
  blossom: { amp: 46, gs: 12, cv: n => 0.30 + 0.6 * smooth(0.42, 0.57, n), k: [[2, 0.5], [0, 0.3], [1, 0.2]], g: 'grass', wall: 'stone', kerb: 'red', ridge: ['spring', 330], bush: 150, rel: 1, rk: 1, rock: 60, flower: 0xf7b9cf, dryK: 0.25, grass: [0x86a94e, 0xb8c46a] },
  forest: { amp: 52, gs: 9.5, cv: n => 0.34 + 0.63 * smooth(0.34, 0.48, n), k: [[1, 0.72], [0, 0.28]], g: 'grass', wall: 'armco', kerb: 'red', ridge: ['green', 300], bush: 260, rel: 1, rk: 1, rock: 90, tyre: 1, dryK: 0.3 },
  snow: { amp: 34, gs: 12, cv: n => 0.16 + 0.7 * smooth(0.42, 0.56, n), k: [[4, 1]], g: 'snow', wall: 'bank', ridge: ['snow', 420], rel: 1, rk: 1, rock: 60, dryBush: 40 },
  desert: { amp: 12, k: [[3, 1]], g: 'sand', wall: 'berm', ridge: ['mesa', 210], rk: 1, rock: 170, dryBush: 420, rel: 1 },
};

// ───────── 띠 만들기 ─────────
// 코너에서는 표본 사이를 더 잘게 나눠 곡선을 매끈하게
function rowsOf(T, i0, i1) {
  const { o, N } = T, R = []; for (let i = i0; i < i1; i++) { const j = i % N, k = (j + 1) % N, c = Math.max(Math.abs(o.k[j]), Math.abs(o.k[k])), n = isLow() ? (c > 0.03 ? 2 : 1) : c > 0.03 ? 4 : c > 0.012 ? 2 : 1; for (let q = 0; q < n; q++) R.push(row(T, i, q / n)); } R.push(row(T, i1, 0)); return R;
}
function row(T, i, t) { const { o, N } = T, a = i % N, b = (a + 1) % N, h = o.h[a] + wrap(o.h[b] - o.h[a]) * t; return { i: a, t, s: (i + t) * o.ds, x: lerp(o.x[a], o.x[b], t), z: lerp(o.z[a], o.z[b], t), y: lerp(o.y[a], o.y[b], t), b: lerp(o.b[a], o.b[b], t), g: (o.y[(a + 2) % N] - o.y[(a + N - 1) % N]) / (3 * o.ds), c: Math.cos(h), n: Math.sin(h), h }; }
const at = (F, r, N) => lerp(F[r.i], F[(r.i + 1) % N], r.t);
// cols: [{ l(row) 가로 위치, d(row) 높이 차, c: 색 }], rw(row, lat, 열) → 셰이더용 값 4개. hard: 열마다 각진 법선
function strip(T, R, cols, { rw = null, uv = 3.6, skip = null, hard = false, flip = false, back = false } = {}) {
  const pos = [], nor = [], uvs = [], col = [], aux = [], idx = [], C = cols.map(c => new THREE.Color(c.c ?? 0xffffff)), m = cols.length, seg = hard ? m - 1 : 0, W = hard ? seg * 2 : m; let n = 0;
  R.forEach((r, q) => {
    const L = cols.map(c => c.l(r)), Y = cols.map((c, j) => r.y - T.cross(L[j], r.b) + (c.d ? c.d(r) : 0)); let u = 0;
    const put = (j, sl, ln) => { const x = r.x + r.c * L[j], z = r.z - r.n * L[j]; pos.push(x, Y[j], z); let nl = -sl, ny = 1, ng = -r.g; if (ln) { nl = ln[0]; ny = ln[1]; ng = 0; } const nx = nl * r.c + ng * r.n, nz = -nl * r.n + ng * r.c, l = 1 / Math.hypot(nx, ny, nz); nor.push(nx * l, ny * l, nz * l); if (uv) uvs.push(x / uv, z / uv); else uvs.push(r.s, u); const k = C[j], f = cols[j].f ? cols[j].f(r) : 1; col.push(k.r * f, k.g * f, k.b * f); if (rw) aux.push(...rw(r, L[j], j, u)); };
    if (hard) for (let j = 0; j < seg; j++) { const dl = L[j + 1] - L[j], dy = Y[j + 1] - Y[j], l = Math.hypot(dl, dy) || 1, sg = back ? -1 : 1; let ln = [-dy / l * sg, dl / l * sg]; put(j, 0, ln); u += l; put(j + 1, 0, ln); }
    else for (let j = 0; j < m; j++) { const a = Math.max(0, j - 1), b = Math.min(m - 1, j + 1), dl = L[b] - L[a]; put(j, Math.abs(dl) > 1e-4 ? (Y[b] - Y[a]) / dl : 0, null); if (j + 1 < m) u += Math.hypot(L[j + 1] - L[j], Y[j + 1] - Y[j]); }
    if (q && !(skip && skip(R[q - 1]))) for (let j = 0; j < (hard ? seg : m - 1); j++) { const w = hard ? j * 2 : j, a = n - W + w, b = a + 1, d = n + w, e = d + 1; if (flip) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e); }
    n += W;
  });
  if (!idx.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (rw) g.setAttribute('rw', new THREE.Float32BufferAttribute(aux, 4)); g.setIndex(idx); return g;
}
// 여러 띠를 한 메시로
function join(list) {
  list = list.filter(Boolean); if (!list.length) return null; if (list.length === 1) return list[0]; const names = Object.keys(list[0].attributes), out = new THREE.BufferGeometry(); let n = 0; for (const g of list) n += g.attributes.position.count;
  for (const k of names) { const s = list[0].attributes[k].itemSize, A = new Float32Array(n * s); let o = 0; for (const g of list) { A.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(A, s)); }
  const I = []; let b = 0; for (const g of list) { for (const v of g.index.array) I.push(v + b); b += g.attributes.position.count; g.dispose(); } out.setIndex(I); return out;
}

export function buildTrack(T) {
  const { D, o, N, w, q, root: S } = T, H = { ...THEME[D.theme], ...(D.H || {}) }, e = w / 2, low = isLow(), hi = q === 'high', r = T.r; T.H = H; noise(T, H); T.anim = []; T.block = []; T.patches = []; T.lod = new LodSet(); const near1 = low ? 80 : hi ? 210 : 140;
  const mesh = (g, m, { cast = false, recv = true, name = '', flat = false, d1 = 0, d0 = 0, detail = false } = {}) => { if (!g) return null; const h = new THREE.Mesh(g, m); h.castShadow = cast; h.receiveShadow = recv; h.name = name || 'prop'; h.matrixAutoUpdate = false; if (flat) h.layers.set(L_FLAT); if (detail) h.layers.set(3); S.add(h); if (d1) T.lod.add(h, d1, d0); return h; };
  const add = (b, m, o2) => (b.empty ? null : mesh(b.build(), m, o2)); T.add = add; T.mesh = mesh;
  const base = D.base, kind = base === 'dirt' ? 'dirt' : base === 'snow' ? 'snow' : D.theme === 'oval' ? 'oval' : D.theme === 'street' ? 'street' : 'asphalt';
  // 제동 세기: 표준 차의 속도 계획에서
  const br = T.brk = new Float32Array(N); { const v = T.refPlan.v; for (let i = 0; i < N; i++) { const a = v[i], b = v[(i + 1) % N]; br[i] = clamp((a * a - b * b) / (2 * o.ds) / 9, 0, 1); } for (let k = 0; k < 3; k++) { const B = br.slice(); for (let i = 0; i < N; i++) br[i] = (B[(i + N - 1) % N] + B[i] * 2 + B[(i + 1) % N]) / 4; } }
  const M = T.M = {
    road: roadSurface(kind, w, H.g === 'sand' ? [0.60, 0.42, 0.26] : undefined), kerb: H.kerb ? kerbMat(H.kerb) : null, verge: H.g === 'pave' ? P3.paveMat(D.theme) : H.g === 'conc' ? P3.apronMat() : groundSurface(H.g, { verge: true, mow: H.mow, dry: H.dry, dryK: H.dryK, key: D.theme, extra: D.theme === 'blossom' ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.55,.64),step(.80,hs_(floor(g*17.)))*smoothstep(.35,.7,m3)*.8*smoothstep(40.,8.,dv)+smoothstep(.45,.8,m3)*.16);' : '' }),
    gravel: groundSurface('gravel', { verge: true, key: 'trap' }), pave: P3.runoffMat(), prop: P3.propMat(), glass: P3.glassMat(), ad: hook(mat({ map: adTex(), color: 0xcfcfcf, vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }), 'ad2' + low, { emissive: `totalEmissiveRadiance+=diffuseColor.rgb*${D.theme === 'street' ? '.55' : '.30'}*uNight;` }),
    // 철망: 가까이서는 철사, 멀리서는 비치는 막
    fence: (() => { const m = mat({ map: fenceTex(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.15 }); if (!low) { m.alphaToCoverage = true; m.defines = { ...m.defines, A2C: '', A2CR: '' }; }
      return hook(m, 'fence2' + low, { color: `{ vec2 mx=dFdx(vMapUv)*128., my=dFdy(vMapUv)*128.; float l=max(0.,.5*log2(max(dot(mx,mx),dot(my,my)))), f=smoothstep(.5,2.,l), a=diffuseColor.a; a=clamp((a-.4)/max(fwidth(a),1e-4)+.5,0.,1.); diffuseColor.a=mix(a,${low ? 'step(mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.),.5)' : '.30'},f); }`, normal: 'normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),.7));' }); })(),
    tyre: mat({ ...tyreTex(), vertexColors: true, roughness: 0.9 }),
  };
  const WM = {}, wm = k => WM[k] || (WM[k] = wallMat(k));

  terrain(T, H);
  // 코스 조각 (약 190m씩): 가까이는 자세한 벽과 기둥, 멀리는 단순한 벽만
  const CH = 48, nC = Math.ceil(N / CH), F = T.off, VC = D.theme === 'desert' ? 0xf3cda4 : 0xffffff, wk = wallKinds(T, H);
  for (let c = 0; c < nC; c++) {
    const i0 = c * CH, i1 = Math.min(N, i0 + CH), R = rowsOf(T, i0, i1), G = { verge: [], gravel: [], pave: [], kerb: [], skirt: [], ad: [], fence: [], prop: new GeoBuilder(), tyre: [] }, W = {}, WF = {}, R1 = R.filter(a => a.t === 0);
    mesh(strip(T, R, (low ? [-1, 0, 1] : [-1, -0.6, -0.2, 0.2, 0.6, 1]).map(f => ({ l: () => f * e })), { rw: (a, l) => [l, a.s, at(T.line.lat, a, N), at(br, a, N)], flip: false }), M.road, { name: 'road', flat: true });
    for (let s = 0; s < 2; s++) {
      const g = s ? -1 : 1, fl = !s, K = T.kerb[s], GV = T.grav[s], off = a => at(F[s], a, N), ord = A => (g > 0 ? A : A.slice().reverse()), rwV = (a, l) => [l, a.s, e, 0]; void fl;
      const L = f => ({ l: a => g * f(a) });
      if (M.kerb) G.kerb.push(strip(T, R, ord([[e - 0.03, 0.005], [e + 0.14, 0.014], [e + 0.98, 0.055], [e + 1.25, -0.035]].map(([a, d]) => ({ l: () => g * a, d: () => d }))), { rw: (a, l) => [Math.abs(l) - e, a.s, 0, 0], skip: a => !(K[a.i] && K[(a.i + 1) % N]), uv: 2 }));
      G.verge.push(strip(T, R, ord([L(() => e - 0.02), L(() => e + 0.5), L(() => e + 2)].map((c2, j) => ({ ...c2, c: VC, d: () => (j ? -0.03 : -0.014) }))), { rw: rwV, skip: T.over ? a => T.deck[a.i] : null }));
      if (T.over) G.pave.push(strip(T, R, ord([L(() => e - 0.02), L(a => off(a) + 0.35)].map(c2 => ({ ...c2, c: 0xffffff, d: () => -0.014 }))), { rw: rwV, skip: a => !T.deck[a.i] }));
      const outer = ord([L(() => e + 2), L(a => lerp(e + 2, off(a), 0.35)), L(a => lerp(e + 2, off(a), 0.7)), L(a => off(a) + 0.35)].map(c2 => ({ ...c2, c: VC, d: () => -0.03 })));
      for (const [t, key] of [[0, 'verge'], [1, 'gravel'], [2, 'pave']]) G[key].push(strip(T, R, outer, { rw: rwV, skip: a => GV[a.i] !== t || T.deck[a.i] === 1 }));
      // 벽 바깥 비탈: 지형 아래로 파고들어 이음매를 감춘다
      if (!H.flat) G.skirt.push(strip(T, R, ord([L(a => off(a) + 0.2), L(a => off(a) + 4), L(a => off(a) + 10), L(a => off(a) + 19)].map((c2, j) => ({ ...c2, c: TINT[D.theme], f: r => { const l = c2.l(r); return T.shade ? T.shade(r.x + r.c * l, r.z - r.n * l, [0, 4, 10, 19][j]) : 1; }, d: a => [-0.02, -0.25, -0.95, -3.2][j] }))), { rw: rwV, skip: T.over ? a => T.deck[a.i] : null }));
      walls(T, R, s, g, W, G, wk[s], M); walls(T, R1, s, g, WF, G, wk[s], M, true);
    }
    mesh(join(G.verge), M.verge, { name: 'verge', flat: true, d1: 1300 }); mesh(join(G.gravel), M.gravel, { name: 'trap', flat: true, d1: 900 }); mesh(join(G.pave), M.pave, { name: 'runoff', flat: true, d1: 900 }); if (M.kerb) mesh(join(G.kerb), M.kerb, { name: 'kerb', flat: true, d1: 420 });
    if (G.skirt.length) mesh(join(G.skirt), M.skirt || (M.skirt = groundSurface(H.g === 'conc' || H.g === 'pave' ? 'grass' : H.g, { verge: true, dry: H.dry, dryK: H.dryK, key: D.theme + 'sk' })), { name: 'skirt', flat: true, d1: 1000 });
    for (const k in W) mesh(join(W[k]), wm(k), { cast: true, name: 'wall', d1: near1 }); for (const k in WF) mesh(join(WF[k]), wm(k), { cast: true, name: 'wallfar', d1: 1700, d0: near1 });
    mesh(join(G.fence), M.fence, { recv: false, name: 'fence', d1: 480 }); mesh(join(G.ad), M.ad, { name: 'ad', d1: 520 }); mesh(join(G.tyre), M.tyre, { cast: true, name: 'tyre', d1: 520 }); add(G.prop, M.prop, { cast: true, name: 'posts', d1: near1 * 0.9 });
  }
  if (T.over) bridge(T, M); startLine(T, M); standsAndPits(T, H, M); signs(T, H, M); (P3.THEMES[D.sc || D.theme] || (() => {}))(T, H, M); lights(T, H, M); plants(T, H); T.lineMesh();
}

// ───────── 입체 교차 다리: 상판 옆면·밑면과 기둥 ─────────
function bridge(T, M) {
  const { o, N, over: V } = T, R = rowsOf(T, V.up - V.n - 1 + N, V.up + V.n + 2 + N), F = s => a => (s ? -1 : 1) * (at(T.off[s], a, N) + 0.5), D = 1.45, c = 0xb9b6ae, cols = [{ l: F(0), d: () => 0.02, c }, { l: F(0), d: () => -D * 0.72, c }, { l: a => F(0)(a) * 0.82, d: () => -D, c }, { l: a => F(1)(a) * 0.82, d: () => -D, c }, { l: F(1), d: () => -D * 0.72, c }, { l: F(1), d: () => 0.02, c }], g = strip(T, R, cols, { hard: true, uv: 0, rw: (a, l, j) => [0, a.s, j, 0.4] });
  if (g) { T.mesh(g, wallMat('conc'), { cast: true, name: 'deck' }); const f = strip(T, R, cols.slice().reverse(), { hard: true, uv: 0, rw: (a, l, j) => [0, a.s, j, 0.4] }); void f; }
  // 기둥은 아래 길의 벽 바깥에, 아래 길과 나란히
  const b = new GeoBuilder(), hl = o.h[V.lo]; for (let j = -V.n + 1; j < V.n; j++) { const i = (V.up + j + N) % N; if (((j % 4) + 4) % 4) continue; const p = T.point(i * o.ds, 0), q = { hint: V.lo }, r = T.project(p.x, p.z, {}, q), i2 = r.i, cl = Math.abs(r.lat) - T.off[r.lat > 0 ? 0 : 1][i2]; if (cl < 1.6) continue;
    for (const s of [-1, 1]) for (const f of [0.55]) { const l = s * (T.off[s > 0 ? 0 : 1][i]) * f, u = T.point(i * o.ds, l), pr = T.project(u.x, u.z, {}, { hint: V.lo }); if (Math.abs(pr.lat) - T.off[pr.lat > 0 ? 0 : 1][pr.i] < 0.9) continue; const y0 = T.groundY(u.x, u.z) - 0.6, y1 = u.y - D + 0.05; if (y1 - y0 < 0.8) continue; b.cyl(0.55, 0.62, y1 - y0, 14, { x: u.x, y: (y0 + y1) / 2, z: u.z, color: 0xaeaba3 }); }
    const a = T.point(i * o.ds, 0), W = T.off[0][i] + T.off[1][i]; if (T.point(i * o.ds, 0).y - T.groundY(a.x, a.z) > 2.6) b.box(W * 0.8, 0.7, 1.1, { x: a.x, y: a.y - D - 0.3, z: a.z, ry: a.h, color: 0xa9a69e }); }
  T.add(b, M.prop, { cast: true, name: 'piers' }); void hl;
}

// ───────── 방호벽 ─────────
// 구간마다 벽 종류를 정한다: 기본 벽 + 코너 바깥의 타이어 벽, 추락 방지 철망
function wallKinds(T, H) {
  const { N, o, D } = T, out = [0, 1].map(() => ({ tyre: new Uint8Array(N), fence: new Uint8Array(N) })), th = D.theme;
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) {
    const g = s ? -1 : 1, d = Math.min(i, N - i) * o.ds, outer = o.k[i] * g < -0.007; if (H.tyre && T.grav[s][i] && outer) out[s].tyre[i] = 1;
    out[s].fence[i] = th === 'street' || th === 'harbor' || (th === 'oval' && s !== T.inner) || (d < 190 && !D.base && th !== 'blossom') || (T.grav[s][i] && outer && (th === 'gp' || th === 'park')) ? 1 : 0;
  }
  for (let s = 0; s < 2; s++) { const A = out[s].tyre, B = A.slice(); for (let i = 0; i < N; i++) if (B[i]) for (let j = -3; j <= 5; j++) A[(i + j + N) % N] = 1; }
  return out;
}
const PROF = { // [바깥쪽 거리, 높이]
  conc: [[0, -0.35], [0, 0.98], [0.26, 0.98], [0.26, -1.6]], led: [[0, -0.2], [0, 1.08], [0.24, 1.08], [0.24, -0.4]], safer: [[0, -0.25], [0, 1.12], [0.5, 1.12], [0.5, -1.4]],
  jersey: [[0.0, -0.1], [0.0, 0.08], [0.16, 0.34], [0.22, 0.92], [0.44, 0.92], [0.5, 0.34], [0.66, 0.08], [0.66, -0.4]], stone: [[0, -0.5], [0.05, 0.82], [0.12, 0.9], [0.42, 0.9], [0.5, 0.8], [0.55, -1.6]],
  bank: [[0, -0.12], [0.12, 0.34], [0.42, 0.78], [0.95, 1.12], [1.7, 1.2], [2.8, 0.86], [4.6, 0.1], [6, -0.7]], berm: [[0, -0.12], [0.3, 0.36], [0.85, 0.82], [1.5, 1.02], [2.3, 0.92], [3.6, 0.35], [5.2, -0.5]],
  beam: [[0.02, 0.30], [0.085, 0.345], [0.085, 0.385], [0.0, 0.435], [0.0, 0.475], [0.085, 0.525], [0.085, 0.565], [0.02, 0.61]],
};
const FAR = { conc: ['conc', [[0, -0.35], [0, 0.98], [0.26, 0.98]]], led: ['conc', [[0, -0.2], [0, 1.08], [0.24, 1.08]]], safer: ['safer', [[0, -0.25], [0, 1.12], [0.5, 1.12]]], jersey: ['conc', [[0, -0.1], [0.19, 0.6], [0.22, 0.92], [0.44, 0.92]]], stone: ['stone', [[0, -0.5], [0.06, 0.9], [0.5, 0.88]]], armco: ['armco', [[0, 0.28], [0, 0.97]]], bank: ['snow', [[0, -0.12], [0.5, 0.86], [1.5, 1.2], [3.2, 0.8], [6, -0.7]]], berm: ['sand', [[0, -0.12], [0.7, 0.8], [1.7, 1.0], [5.2, -0.5]]] };
function walls(T, R, s, g, W, G, wk, M, far = false) {
  const { D, N, H, o } = T, F = T.off[s], kind = H.wall, off = a => at(F, a, N), put = (m, x) => { if (x) (W[m] = W[m] || []).push(x); }, NL = (a, j) => { const v = Math.sin(a.s * 0.9 + j * 2.1) * 0.5 + Math.sin(a.s * 0.37 + j) * 0.5; return v; };
  const prof = (P, m, cf, o2 = {}) => { const A = P.map(([d, h], j) => ({ l: a => g * (off(a) + d + (o2.wob ? NL(a, j) * o2.wob * Math.min(1, j) : 0)), d: a => h + (o2.wob && j > 1 ? NL(a, j + 4) * o2.wob * 0.5 : 0) + (o2.y || 0), c: cf ? cf(j) : 0xffffff })); put(m, strip(T, R, g > 0 ? A : A.slice().reverse(), { hard: !o2.soft, back: false, uv: o2.uv ?? 0, skip: o2.skip, rw: (a, l, j) => { const jj = g > 0 ? j : P.length - 1 - j; return [0, a.s, P[jj][1], (o.k[a.i] * g < -0.001 ? 1 : 0.35)]; } })); };
  if (far) { // 멀리서 보이는 단순한 벽
    if (kind === 'plastic') { for (let q = 0; q < 2; q++) prof(FAR.jersey[1], 'safer', () => [0xc4301f, 0xecebe6][q], { skip: a => (a.i & 1) !== q }); return; }
    const [m, P] = FAR[kind], c = { conc: 0xcfcdc6, led: 0xcfcdc6, safer: 0xf4f5f4, jersey: 0xd2cfc7, armco: 0xa9aeb2, berm: 0xe9b98c }[kind] || 0xffffff; prof(kind === 'armco' && (D.theme === 'forest' || D.theme === 'coast') ? [[0, 0.28], [0, 1.33]] : P, m, () => c, { soft: kind === 'bank' || kind === 'berm', uv: kind === 'bank' || kind === 'berm' ? 2.6 : 0 }); return;
  }
  if (kind === 'conc' || kind === 'led' || kind === 'safer') {
    const m = kind === 'led' ? 'conc' : kind; prof(PROF[kind], m, j => (kind === 'safer' ? 0xf4f5f4 : 0xcfcdc6)); // 도색: 코너는 두 색 줄무늬
    const c1 = { coast: 0x1f4f9c, street: 0x15387a }[D.theme] || 0xb02a1e; for (let q = 0; q < 2; q++) { const A = [{ l: a => g * (off(a) - 0.012), d: () => (kind === 'safer' ? 0.86 : 0.70), c: q ? 0xe6e4de : c1 }, { l: a => g * (off(a) - 0.012), d: () => (kind === 'safer' ? 0.98 : 0.965), c: q ? 0xe6e4de : c1 }]; put(m, strip(T, R, g > 0 ? A : A.slice().reverse(), { hard: true, uv: 0, skip: a => (kind === 'safer' ? q === 1 : (a.i & 1) !== q || Math.abs(o.k[a.i]) < 0.004), rw: a => [0, a.s, 0.8, 0.4] })); }
  } else if (kind === 'armco') { for (const y of [0, 0.36]) prof(PROF.beam, 'armco', () => 0xb9bec2, { y }); if (D.theme === 'forest' || D.theme === 'coast') prof(PROF.beam, 'armco', () => 0xb9bec2, { y: 0.72 }); const hh = D.theme === 'mountain' ? 0.95 : 1.3; for (const a of R) if (a.t === 0 && a !== R[R.length - 1]) for (const d of [0, 0.5]) { const p = T.xyz(a.s + d * o.ds, g * (F[a.i] + 0.15)); G.prop.box(0.09, hh + 0.5, 0.14, { x: p.x, y: p.y + hh / 2 - 0.25, z: p.z, ry: a.h, color: 0x7f868b }); } } else if (kind === 'stone') prof(PROF.stone, 'stone', () => 0xffffff, { uv: 0 });
  else if (kind === 'jersey' || kind === 'plastic') prof(PROF.jersey, 'conc', () => (kind === 'jersey' ? 0xd2cfc7 : 0xffffff));
  else if (kind === 'bank') prof(PROF.bank, 'snow', () => 0xffffff, { soft: 1, wob: 0.14, uv: 2.6 }); else if (kind === 'berm') prof(PROF.berm, 'sand', () => 0xe9b98c, { soft: 1, wob: 0.16, uv: 2.6 });
  if (kind === 'plastic' || (kind === 'jersey' && !isLow())) { // 플라스틱 방호벽·줄무늬 덧칠
    const cs = kind === 'plastic' ? [0xc4301f, 0xecebe6] : [0xe0ac1c, 0x1c1d20], P = PROF.jersey; for (let q2 = 0; q2 < 2; q2++) { const A = (kind === 'plastic' ? [0, 1, 2, 3, 4, 5, 6] : [3, 4]).map(j => ({ l: a => g * (off(a) + P[j][0] + (j < 4 ? -0.008 : 0.008)), d: () => P[j][1] + (j > 2 && j < 5 ? 0.008 : 0), c: cs[q2] })); put('safer', strip(T, R, g > 0 ? A : A.slice().reverse(), { hard: true, uv: 0, skip: a => (a.i & 1) !== q2 || (kind === 'jersey' && Math.abs(o.k[a.i]) < 0.006), rw: a => [0, a.s, 0.5, 0.2] })); }
  }
  // 타이어 벽 (앞면이 충돌면)
  { const A = [[0, -0.1], [0, 1.22], [0.62, 1.22]].map(([d, h], j) => ({ l: a => g * (off(a) - 0.02 + d), d: () => h, c: j === 2 ? 0x3a3a3c : 0xffffff })); const x = strip(T, R, g > 0 ? A : A.slice().reverse(), { hard: true, uv: 0, skip: a => !(wk.tyre[a.i] && wk.tyre[(a.i + 1) % N]) }); if (x) { const u = x.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 1.24, u.getY(i) / 1.32); G.tyre.push(x);
    const c = { coast: [0x1f4f9c, 0xe8e6e0], forest: [0xb02a1e, 0xe8e6e0] }[D.theme] || [0xb02a1e, 0xe8e6e0]; for (let q = 0; q < 2; q++) { const B = [[0, 0.62], [0, 0.94]].map(([d, h]) => ({ l: a => g * (off(a) - 0.035 + d), d: () => h, c: c[q] })); put('safer', strip(T, R, g > 0 ? B : B.slice().reverse(), { hard: true, uv: 0, skip: a => !(wk.tyre[a.i] && wk.tyre[(a.i + 1) % N]) || (a.i & 1) !== q, rw: a => [0, a.s, 0.5, 0.6] })); } } }
  // 철망: 위쪽이 트랙 쪽으로 살짝 굽는다
  { const y0 = PROF[kind === 'plastic' ? 'jersey' : kind === 'armco' ? 'beam' : kind] ? { conc: 0.98, led: 1.08, safer: 1.12, jersey: 0.92, plastic: 0.92 }[kind] || 0.9 : 0.9, hF = D.theme === 'oval' ? 4.6 : D.theme === 'street' ? 3.1 : 2.7, A = [[0.13, 0], [0.13, hF * 0.75], [-0.35, hF]].map(([d, h]) => ({ l: a => g * (off(a) + d), d: () => y0 + h, c: 0xffffff })), sk = a => !wk.fence[a.i];
    const x = strip(T, R, g > 0 ? A : A.slice().reverse(), { hard: true, uv: 0, skip: sk }); if (x) { const u = x.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 0.62, u.getY(i) / 0.62); G.fence.push(x); }
    for (const a of R) if (a.t === 0 && !sk(a) && a !== R[R.length - 1]) { const p = T.xyz(a.s, g * (F[a.i] + 0.2)); G.prop.box(0.09, hF * 0.78, 0.09, { x: p.x, y: p.y + y0 + hF * 0.38, z: p.z, ry: a.h, color: 0x6d7276 }); if (!isLow()) { const p2 = T.xyz(a.s, g * (F[a.i] - 0.04)); G.prop.box(0.62, 0.07, 0.07, { x: p2.x, y: p2.y + y0 + hF * 0.87, z: p2.z, ry: a.h, rz: g * -0.95, color: 0x6d7276 }); } } }
  // 광고판
  if (['conc', 'led', 'safer', 'jersey', 'armco'].includes(kind) && D.theme !== 'forest' && D.theme !== 'mountain') for (const a of R) { if (a.t !== 0 || a === R[R.length - 1]) continue; const i = a.i, led = kind === 'led', near = Math.min(i, N - i) * o.ds < 260; if (wk.tyre[i] || wk.tyre[(i + 2) % N] || i % 2 || !(led ? i % 12 < 10 : near ? i % 10 < 8 : i % 26 < 10)) continue; const h0 = kind === 'armco' ? 0.12 : 0.1, h1 = kind === 'armco' ? 0.92 : led ? 1.0 : 0.66, p = T.xyz(a.s, g * (F[i] - 0.035)), p2 = T.xyz(a.s + 2 * o.ds, g * (F[(i + 2) % N] - 0.035)), uv = adUV(Math.floor(i / 2) * 5 + s * 7), A = g > 0 ? p : p2, B = g > 0 ? p2 : p; // 트랙에서 바로 읽히게
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([A.x, A.y + h0, A.z, B.x, B.y + h0, B.z, B.x, B.y + h1, B.z, A.x, A.y + h1, A.z], 3)); const vm = uv[1] + (uv[3] - uv[1]) * (0.5 - (h1 - h0) / 8 * 1), vM = uv[1] + (uv[3] - uv[1]) * (0.5 + (h1 - h0) / 8 * 1), k = led ? 1.35 : 1.7; const mid = (vm + vM) / 2, hv = (vM - vm) / 2 * k * 1.9; q.setAttribute('uv', new THREE.Float32BufferAttribute([uv[0], mid - hv, uv[2], mid - hv, uv[2], mid + hv, uv[0], mid + hv], 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeVertexNormals(); G.ad.push(q); }
  void M;
}

// ───────── 지형 ─────────
function terrain(T, H) {
  const { D, N, o, q, root: S } = T, th = D.theme; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, o.x[i]); x1 = Math.max(x1, o.x[i]); z0 = Math.min(z0, o.z[i]); z1 = Math.max(z1, o.z[i]); } T.bb = { x0, x1, z0, z1 }; const mx = T.mx = (x0 + x1) / 2, mz = T.mz = (z0 + z1) / 2;
  const pad = T.pad = 460, C = q === 'high' ? 11 : q === 'mid' ? 14 : 20, nx = Math.ceil((x1 - x0 + 2 * pad) / C) + 1, nz = Math.ceil((z1 - z0 + 2 * pad) / C) + 1, X0 = x0 - pad, Z0 = z0 - pad, I = new Int32Array(nx * nz).fill(-1), E = new Float32Array(nx * nz).fill(1e9);
  // 가장 가까운 코스 표본을 격자 전체로 퍼뜨린다 (두 방향 훑기)
  const tr = (c, x, z, i) => { if (i < 0) return; const d = Math.hypot(o.x[i] - x, o.z[i] - z); if (d < E[c]) { E[c] = d; I[c] = i; } };
  for (let i = 0; i < N; i++) { const a = Math.round((o.x[i] - X0) / C), b = Math.round((o.z[i] - Z0) / C); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = a + u, z = b + v; if (x >= 0 && z >= 0 && x < nx && z < nz) tr(z * nx + x, X0 + x * C, Z0 + z * C, i); } }
  for (let it = 0; it < 2; it++) { for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const c = z * nx + x, X = X0 + x * C, Z = Z0 + z * C; if (x) tr(c, X, Z, I[c - 1]); if (z) { tr(c, X, Z, I[c - nx]); if (x) tr(c, X, Z, I[c - nx - 1]); if (x < nx - 1) tr(c, X, Z, I[c - nx + 1]); } } for (let z = nz - 1; z >= 0; z--) for (let x = nx - 1; x >= 0; x--) { const c = z * nx + x, X = X0 + x * C, Z = Z0 + z * C; if (x < nx - 1) tr(c, X, Z, I[c + 1]); if (z < nz - 1) { tr(c, X, Z, I[c + nx]); if (x) tr(c, X, Z, I[c + nx - 1]); if (x < nx - 1) tr(c, X, Z, I[c + nx + 1]); } } }
  if (T.over) { const V = T.over; for (let c = 0; c < nx * nz; c++) { const x = X0 + (c % nx) * C, z = Z0 + ((c / nx) | 0) * C; if (Math.hypot(x - V.x, z - V.z) > 90) continue; let b = V.lo, bd = 1e9; for (let j = -34; j <= 34; j++) { const i = (V.lo + j + N) % N, d = Math.hypot(o.x[i] - x, o.z[i] - z); if (d < bd) { bd = d; b = i; } } if (bd - Math.max(T.off[0][b], T.off[1][b]) < C + 4) { I[c] = b; E[c] = bd; } } }
  const RT = D.real ? real(D.real) : null;
  const refine = (x, z, i) => { let b = i, bd = 1e12; for (let k = -5; k <= 5; k++) { const j = (i + k + N) % N, d = (o.x[j] - x) ** 2 + (o.z[j] - z) ** 2; if (d < bd) { bd = d; b = j; } } const lat = (x - o.x[b]) * Math.cos(o.h[b]) - (z - o.z[b]) * Math.sin(o.h[b]); return { i: b, d: Math.sqrt(bd) - T.off[lat > 0 ? 0 : 1][b], lat, c: Math.sqrt(bd) }; };
  // 벽에서 바깥으로 잰 거리 d (음수면 코스 안)
  T.dist = (x, z) => { const a = clamp(Math.round((x - X0) / C), 0, nx - 1), b = clamp(Math.round((z - Z0) / C), 0, nz - 1); return refine(x, z, I[b * nx + a]); };
  const vn = T.vn;
  const fb = T.fb = (x, z) => vn(x * 0.004, z * 0.004) * 0.56 + vn(x * 0.011, z * 0.011) * 0.27 + vn(x * 0.03, z * 0.03) * 0.12 + vn(x * 0.075, z * 0.075) * 0.05;
  T.sea = th === 'coast' ? (x, z) => smooth(-70, -190, z + 18 * Math.sin(x * 0.012) + (x > 330 && x < 640 ? 70 : 0)) : th === 'harbor' ? (x, z) => smooth(-74, -78, z) : null;
  const HY = new Float32Array(nx * nz), DD = new Float32Array(nx * nz), TY = new Float32Array(nx * nz);
  if (!H.flat) {
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const c = z * nx + x, n = refine(X0 + x * C, Z0 + z * C, I[c]); DD[c] = n.d; TY[c] = o.y[n.i] - T.cross(clamp(n.lat, -60, 60), o.b[n.i]); }
    // 코스 높이를 바깥으로 매끄럽게 잇는다 (헤어핀 사이의 단차도 비탈로)
    for (let it = 0; it < 70; it++) { const f = it & 1; for (let k = 0; k < nx * nz; k++) { const c = f ? nx * nz - 1 - k : k; if (DD[c] < 14) continue; const x = c % nx, z = (c / nx) | 0, l = x ? c - 1 : c, rr = x < nx - 1 ? c + 1 : c, u = z ? c - nx : c, d = z < nz - 1 ? c + nx : c; TY[c] += ((TY[l] + TY[rr] + TY[u] + TY[d]) * 0.25 - TY[c]) * 1.55; } }
    const ym = o.y.reduce((a, b) => a + b, 0) / N, rel = H.rel, lakeF = T.lakeF;
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const c = z * nx + x, X = X0 + x * C, Z = Z0 + z * C, d = DD[c]; let ad = (fb(X, Z) - (rel ? 0.42 : 0.36)) * H.amp;
      if (th === 'desert') { const m = vn(X * 0.0032 + 9, Z * 0.0032) * 0.7 + vn(X * 0.011, Z * 0.011) * 0.3; ad = Math.abs(vn(X * 0.012 + Z * 0.006, Z * 0.019 - X * 0.004) - 0.5) * 11 + (smooth(0.60, 0.645, m) * 34 + smooth(0.70, 0.735, m) * 26) * smooth(45, 120, d); } else if (th === 'mountain' || th === 'forest') ad += Math.max(0, vn(X * 0.0021 + 3, Z * 0.0021) - 0.45) * H.amp * 1.6 * smooth(60, 300, d);
      const bs = lerp(TY[c], rel ? TY[c] : ym * 0.6, smooth(60, 340, d)) + ad, f = smooth(13, rel ? 105 : 130, d); let y = RT ? lerp(TY[c] - 1.75, lerp(TY[c], RT.dem(X, Z) + (fb(X, Z) - 0.42) * 7, smooth(16, 150, d)), f) : lerp(TY[c] - 1.75, bs, f); if (T.sea) { const k = T.sea(X, Z); if (k > 0) y = lerp(y, -9, k * smooth(9, 42, d)); } if (lakeF) y = lakeF(X, Z, y, d);
      const ed = Math.min(x, z, nx - 1 - x, nz - 1 - z); HY[c] = ed < 6 && !(T.sea && T.sea(X, Z) > 0.5) ? lerp(-9, y, smooth(0, 6, ed)) : y;
    }
    for (let i = 0; i < N; i++) { const k = i; void k; }
  } else for (let c = 0; c < nx * nz; c++) { const x = c % nx, z = (c / nx) | 0; DD[c] = refine(X0 + x * C, Z0 + z * C, I[c]).d; HY[c] = T.sea && T.sea(X0 + x * C, Z0 + z * C) > 0.5 ? -8 : -0.14; }
  const hAt = T.groundY = (x, z) => { const u = clamp((x - X0) / C, 0, nx - 1.001), v = clamp((z - Z0) / C, 0, nz - 1.001), a = u | 0, b = v | 0, f = u - a, g = v - b, c = b * nx + a; return lerp(lerp(HY[c], HY[c + 1], f), lerp(HY[c + nx], HY[c + nx + 1], f), g); };
  T.ground = (x, z) => ({ y: hAt(x, z), n: T.dist(x, z) });
  const kind = H.flat ? (H.outer || 'conc') : H.g, desert = th === 'desert', gm = T.M.ground = groundSurface(kind, { key: th + 'T', rk: H.rk || th === 'coast', dry: H.dry, dryK: H.dryK, r0: desert ? 0.14 : H.g === 'snow' ? 0.22 : 0.15, r1: desert ? 0.26 : 0.36, rock: desert ? 0xe08a58 : th === 'snow' ? 0x9aa4b4 : 0xb9ab98, extra: th === 'coast' ? 'float sb=smoothstep(3.4,1.6,vWPos.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.50,.34)*(.8+.3*m3),sb); diffuseColor.rgb*=1.-.45*smoothstep(.9,.1,vWPos.y);' : desert ? 'float bd=.5+.5*sin(vWPos.y*.9+m2*3.); diffuseColor.rgb*=mix(1.,.72+.4*bd,wk_);' : th === 'airfield' ? '' : '' });
  if (!(H.flat && th !== 'airfield')) {
    const B = Math.max(3, Math.round(nx * C / 420)), BZ = Math.max(3, Math.round(nz * C / 420)), c = new THREE.Color(), tint = new THREE.Color(TINT[th] || 0xffffff);
    for (let bj = 0; bj < BZ; bj++) for (let bi = 0; bi < B; bi++) {
      const i0 = Math.floor((nx - 1) * bi / B), i1 = Math.floor((nx - 1) * (bi + 1) / B), j0 = Math.floor((nz - 1) * bj / BZ), j1 = Math.floor((nz - 1) * (bj + 1) / BZ), W = i1 - i0 + 1, pos = [], nor = [], uv = [], col = [], idx = [], g_ = (i, j) => HY[clamp(j, 0, nz - 1) * nx + clamp(i, 0, nx - 1)];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = X0 + i * C, z = Z0 + j * C, sx = (g_(i - 1, j) - g_(i + 1, j)) / (2 * C), sz = (g_(i, j - 1) - g_(i, j + 1)) / (2 * C), l = 1 / Math.hypot(sx, 1, sz); pos.push(x, g_(i, j), z); nor.push(sx * l, l, sz * l); uv.push(x / 3.6, z / 3.6); const v = T.shade ? T.shade(x, z, DD[j * nx + i]) : 1; c.copy(tint).multiplyScalar(v); if (RT) landTint(c, T.cls(x, z), T.vn(Math.floor(x / 90) * 3.1 + 5, Math.floor(z / 70) * 2.3), smooth(6, 30, DD[j * nx + i])); col.push(c.r, c.g, c.b); }
      for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); T.mesh(g, gm, { cast: H.amp > 30, name: 'terrain' });
    }
  }
  // 지평선까지의 땅과 먼 산
  const big = new GeoBuilder(); big.add(flatGrid(x0 - pad, z0 - pad, x1 + pad, z1 + pad, 90, 6200), { y: H.flat && th !== 'airfield' ? -0.16 : -9.4, color: { snow: 0xb9c2cc, desert: 0xa87850, harbor: 0x55585c, street: 0x54575b, mountain: 0x4f5636 }[th] || 0x4a5a34 }); if (th !== 'harbor') T.add(big, mat({ vertexColors: true, roughness: 1 }), { name: 'plain' });
  else { const b = new GeoBuilder(); b.add(flatGrid(mx - 2100, -76, mx + 2100, 2524, 90), { y: -0.16, color: 0xffffff }); T.add(b, P3.yardMat(), { name: 'plain' }); }
  mountains(T, H.ridge[0], H.ridge[1]);
  if (T.sea) { const m = new THREE.Mesh(flatGrid(mx - 1500, -1300, mx + 1500, th === 'harbor' ? -76 : -30, 130, 5500), waterMat()); m.position.y = th === 'harbor' ? -2.4 : 0; m.name = 'sea'; S.add(m); }
}
// 실제 토지피복에 따른 땅 색: 농경지는 밭마다 다르게, 시가지는 회색, 맨땅은 밝게
function landTint(c, k, n, f) { const m = k === 2 ? (n < 0.35 ? [2.1, 1.35, 1.1] : n < 0.6 ? [1.35, 1.25, 0.8] : [1.7, 1.45, 1.0]) : k === 3 ? [2.0, 1.4, 2.9] : k === 4 ? [2.6, 1.7, 2.6] : k === 5 ? [0.5, 0.6, 1.4] : null; if (!m) return; c.r *= lerp(1, m[0], f); c.g *= lerp(1, m[1], f); c.b *= lerp(1, m[2], f); }
const TINT = { mountain: 0xd6cfa0, coast: 0xeee8c8, forest: 0xc4d0a4, blossom: 0xe4ecc8, desert: 0xf0c49a };
function noise(T, H) {
  const sd = T.D.seed, h2 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + sd) * 43758.5; return v - Math.floor(v); }, vn = T.vn = (x, z) => { const a = Math.floor(x), b = Math.floor(z), f = x - a, g = z - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(a, b), h2(a + 1, b), u), lerp(h2(a, b + 1), h2(a + 1, b + 1), u), v); };
  const wood = T.wood = (x, z) => vn(x * 0.0065 + 11, z * 0.0065) * 0.68 + vn(x * 0.021, z * 0.021 + 5) * 0.32, dk = T.D.theme === 'snow' ? 0.12 : 0.5; 
  if (T.D.real) { const R = real(T.D.real), C = H.cover; T.cls = (x, z) => R.cover(x + (vn(x * 0.045, z * 0.045) - 0.5) * 44, z + (vn(x * 0.045 + 30, z * 0.045 + 9) - 0.5) * 44); T.cv = (x, z) => C[T.cls(x, z)]; } else if (H.cv) T.cv = (x, z, d) => H.cv(wood(x, z), d);
  if (T.cv) T.shade = (x, z, d) => 1 - dk * Math.min(1, T.cv(x, z, d)) * smooth(1, 14, d);
}
// 먼 산줄기: 능선 노이즈로 만든 고리 모양 지형
function mountains(T, style, h) {
  const { D, q } = T, B = T.bb, r0 = Math.hypot(B.x1 - B.x0, B.z1 - B.z0) / 2 + 520, r1 = r0 + 2100, na = q === 'high' ? 340 : q === 'mid' ? 250 : 110, nr = q === 'high' ? 26 : q === 'low' ? 9 : 20, pos = [], idx = [], col = [], c = new THREE.Color(), vn = T.vn, sea = D.theme === 'coast' || D.theme === 'harbor';
  const ridged = (x, z) => { let s = 0, a = 1, f = 0.0011, t = 0; for (let i = 0; i < 5; i++) { const e = i < 2 ? 0.045 : 0.02, v = 2 * vn(x * f + i * 7, z * f) - 1, n = 1 - Math.sqrt(v * v + e) + Math.sqrt(e) * 0.5; s += n * n * a; t += a; a *= 0.48; f *= 2.13; } return s / t; };
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
    const a = (i % na) / na * 6.28318, f = j / nr, R = lerp(r0, r1, Math.pow(f, 1.25)), x = T.mx + Math.cos(a) * R, z = T.mz + Math.sin(a) * R; let y = ridged(x, z), env = smooth(0, 0.42, f) * (1 - 0.35 * smooth(0.7, 1, f));
    if (style === 'mesa') { const m = vn(x * 0.0017, z * 0.0017) * 0.7 + vn(x * 0.006, z * 0.006) * 0.3; y = (smooth(0.44, 0.475, m) * 0.5 + smooth(0.56, 0.59, m) * 0.34 + smooth(0.67, 0.695, m) * 0.3) * (0.9 + 0.1 * vn(x * 0.02, z * 0.02)); env = smooth(0, 0.12, f); } else y = Math.pow(y, 1.35) * 1.55; const mk = sea ? smooth(-250, 500, z) : 1; pos.push(x, -11 + y * h * env * mk - (1 - mk) * 40, z);
    const ao = style === 'mesa' ? 1 : 0.62 + 0.62 * y; col.push(ao, ao, ao);
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + 1, d = a + na + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const cc = { green: 'vec3 a=vec3(.052,.092,.030),b=vec3(.100,.135,.045);', spring: 'vec3 a=vec3(.085,.135,.045),b=mix(vec3(.15,.18,.07),vec3(.55,.33,.38),step(.62,n2)*.6);', autumn: 'vec3 a=vec3(.060,.085,.030),b=mix(vec3(.26,.10,.035),vec3(.30,.20,.05),n3);', snow: 'vec3 a=vec3(.62,.68,.78),b=vec3(.09,.12,.11);', mesa: 'vec3 a=vec3(.44,.20,.10),b=vec3(.56,.30,.17);' }[style];
  const m = hook(mat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'mount2' + style + isLow(), { pars: NOISE + SNOWP + '\n#define T3(f) (vn_(vWPos.zy*(f)+3.1)*w3.x+vn_(vWPos.xz*(f))*w3.y+vn_(vWPos.xy*(f)+7.7)*w3.z)', normal: isLow() ? '' : `{ vec3 w3=abs(inverseTransformDirection(normalize(vNormal),viewMatrix)); w3*=w3*w3; w3/=w3.x+w3.y+w3.z; float dd_=length(vViewPosition), hh=T3(.021)*26.+T3(.055)*13.*smoothstep(3200.,1100.,dd_)+T3(.15)*${style === 'mesa' ? '3.' : '5.5'}*smoothstep(1200.,350.,dd_); vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition), r1=cross(dy,normal), r2=cross(normal,dx); float dt=dot(dx,r1); vec2 dh=clamp(vec2(dFdx(hh),dFdy(hh)),-60.,60.); normal=normalize(mix(normal,normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2)),.75)); }`, color: `{ vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); vec3 w3=abs(wn); w3*=w3*w3; w3/=w3.x+w3.y+w3.z; float n1=T3(.013), n2=T3(.043), n3=T3(.12); ${cc} float st=1.-abs(wn.y);
      ${style === 'mesa' ? 'float bd=.5+.5*sin(vWPos.y*.30+n1*3.); diffuseColor.rgb=mix(a,b,bd)*(.65+.6*n3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.40,.24)*(.8+.4*n2),smoothstep(.10,.03,st)); diffuseColor.rgb*=vColor;' : style === 'snow' ? 'float tr=smoothstep(150.,40.,vWPos.y+n1*60.)*smoothstep(.38,.62,n2*.5+n3*.5); diffuseColor.rgb=mix(mix(a,vec3(.20,.22,.25),smoothstep(.24,.44,st+(n3-.5)*.25)),b,tr*.9)*vColor;' : `float n4=T3(.42), fz=smoothstep(2600.,500.,length(vViewPosition)); diffuseColor.rgb=mix(a,b,smoothstep(.3,.7,n1*.4+n2*.35+n3*.25))*(.70+.55*n3)*mix(1.,.55+.9*n4,fz*.8)*vColor; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.185,.165)*(.55+.9*n3),smoothstep(.44,.62,st+(n2-.5)*.36+(n3-.5)*.12)*.75);`} ${snowC(0.8)} }` });
  T.mesh(g, m, { recv: false, name: 'mountains' });
}

// ───────── 출발선 ─────────
function startLine(T, M) {
  const { D, w, o, N } = T, e = w / 2, b = new GeoBuilder(), h = o.h[0], mk = hook(mat({ vertexColors: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'mark2' + isLow(), { pars: NOISE + SNOWP, color: 'diffuseColor.rgb*=.66+.5*vn_(vWPos.xz*2.7)*vn_(vWPos.xz*9.);' });
  for (let a = 0; a < 2; a++) for (let c = 0; c < 14; c++) b.box(w / 14, 0.004, 0.55, { ...T.xyz(a * 0.55, -e + (c + 0.5) * w / 14, 0.014), ry: h, color: (a + c) % 2 ? 0xe8e8e4 : 0x0c0c0c });
  T.grid = []; const gl = Math.min(2.9, e - 2.3); for (let k = 0; k < 8; k++) { const s = -9 - k * 8, l = k % 2 ? -gl : gl; T.grid.push({ s, lat: l }); const hh = T.point(s, 0).h; b.box(2.6, 0.004, 0.12, { ...T.xyz(s + 2.7, l, 0.014), ry: hh, color: 0xe8e8e4 }); for (const q of [1.3, -1.3]) b.box(0.12, 0.004, 1.4, { ...T.xyz(s + 2, l + q, 0.014), ry: hh, color: 0xe8e8e4 }); } T.add(b, mk);
  // 게이트
  const g = new GeoBuilder(), F0 = T.off[0][0], F1 = T.off[1][0], H = 7.6, wd = F0 + F1 + 1.6, mid = (F0 - F1) / 2, c0 = T.xyz(0, mid), K = P3.kit(g, c0.x, c0.y, c0.z, h);
  for (const s of [1, -1]) { for (const z of [-0.45, 0.45]) for (const x of [-0.4, 0.4]) K.box(0.11, H + 2.2, 0.11, s * (wd / 2 + x * 0.8), H / 2 - 0.4, z, 0x3a3f45); for (let y = 0; y < 7; y++) K.box(0.75, 0.07, 0.07, s * wd / 2, 0.6 + y * 1.15, y % 2 ? 0.45 : -0.45, 0x3a3f45, { rz: y % 2 ? 0.7 : -0.7 }); }
  K.box(wd + 0.6, 2.1, 0.75, 0, H, 0, 0x17191c); K.box(wd + 1.2, 0.14, 1.2, 0, H + 1.15, 0, 0xc8231d); T.add(g, M.prop, { cast: true });
  const c = TX.canvas(1024, 96), x = c.getContext('2d'); x.fillStyle = '#c8231d'; x.fillRect(0, 0, 1024, 96); x.fillStyle = '#fff'; x.font = `900 66px ${TX.FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(D.name, 512, 52); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) for (const s of [0, 1]) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(s ? 1000 - i * 24 : i * 24, j * 24, 24, 24); }
  const t = TX.toTex(c, false); for (const f of [0, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(20, wd - 1), 1.7), hook(mat({ map: t, roughness: 0.5 }), 'gate', { emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.7*uNight;' })), p = T.xyz(f ? 0.39 : -0.39, mid, H); m.position.set(p.x, p.y, p.z); m.rotation.y = h + (f ? 0 : Math.PI); T.root.add(m); }
  // 출발 신호등 5등
  T.startLamps = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), new THREE.MeshBasicMaterial({ color: 0x120202 })), p = T.xyz(-0.35, mid + (2 - i) * 0.9, H - 1.45); m.position.set(p.x, p.y, p.z); T.root.add(m); T.startLamps.push(m); } void N;
}

// ───────── 관중석과 피트 ─────────
function standsAndPits(T, H, M) {
  const { D, N, o } = T, th = D.theme, b = new GeoBuilder(), cw = new GeoBuilder(), ad = new GeoBuilder(), gl = new GeoBuilder(), fl = new GeoBuilder(), y0 = s => (H.flat ? -0.1 : T.point(s, 0).y - 1);
  const stand = (s, side, len, rows = 10, roof = true) => {
    const F = T.off[side > 0 ? 0 : 1], ii = ((Math.round(s / T.ds) % N) + N) % N, L0 = F[ii] + 5.5, dp = rows * 1.05, P = T.point(s, side * (L0 + dp / 2)), ry = P.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2), K = P3.kit(b, P.x, y0(s) + (th === 'oval' ? Math.max(0, T.point(s, side * L0).y - T.point(s, 0).y) : 0), P.z, ry), KC = P3.kit(cw, P.x, K.y, P.z, ry), KA = P3.kit(ad, P.x, K.y, P.z, ry), KF = P3.kit(fl, P.x, K.y, P.z, ry); // +z가 트랙 쪽
    T.block.push({ x: P.x, z: P.z, r: Math.hypot(len, dp) / 2 + 3 }); const top = 1.9 + rows * 0.62;
    K.box(len, 1.9, 0.25, 0, 0.75, dp / 2 + 0.2, 0xb9bcbe); K.box(len, 0.06, 0.06, 0, 2.6, dp / 2 + 0.2, 0xd5d8da); for (let x = -len / 2; x <= len / 2; x += 2.5) K.box(0.05, 0.9, 0.05, x, 2.15, dp / 2 + 0.2, 0xd5d8da);
    for (let k = 0; k < rows; k++) { const y = 1.7 + k * 0.62, z = dp / 2 - 0.5 - k * 1.05; K.box(len, 0.62, 1.06, 0, y - 0.31, z, k % 2 ? 0x7f858b : 0x8b9196); K.box(len - 0.6, 0.34, 0.4, 0, y + 0.17, z - 0.12, th === 'oval' ? 0x1d4e93 : th === 'coast' ? 0x2a6cb0 : 0xa3342b); const n = Math.max(1, Math.round(len / 17)); KC.plane(len - 0.8, 1.12, 0, y + 0.72, z + 0.06, 0xffffff, [k * 0.37, (k % 4) / 4 + 0.004, k * 0.37 + n, (k % 4) / 4 + 0.246]); }
    for (let x = -len / 2 + 8.5; x < len / 2 - 3; x += 17) for (let k = 0; k < rows; k++) K.box(1.15, 0.16, 1.02, x, 1.78 + k * 0.62, dp / 2 - 0.42 - k * 1.05, 0xc9cccd);
    for (const sx of [-1, 1]) K.box(0.25, top + 0.9, dp, sx * len / 2, (top + 0.9) / 2 - 0.4, 0, th === 'desert' ? 0xd2bb97 : 0xb4babd); const bh = roof ? top + 5.2 : top + 1.5, bc = th === 'desert' ? 0xcdb48f : 0xa7aeb3; K.box(len, bh, 0.3, 0, bh / 2 - 0.4, -dp / 2 - 0.1, bc); for (let y = 2.6; y < bh - 0.6; y += 1.3) K.box(len + 0.02, 0.08, 0.36, 0, y, -dp / 2 - 0.1, th === 'desert' ? 0xa58c66 : 0x7f878d); for (const sx of [-1, 1]) KA.plane(Math.min(9, dp * 0.86), Math.min(1.9, dp * 0.18), sx * (len / 2 + 0.15), top * 0.66, 0, 0xffffff, P3.cut(adUV(ii + (sx > 0 ? 3 : 8)), 0.8), { ry: sx * Math.PI / 2 });
    if (roof) { const ry2 = top + 5.4; K.box(len + 1.6, 0.18, dp + 4.6, 0, ry2, 1.7, 0xe3e6e8, { rx: -0.07 }); K.box(len + 1.6, 0.75, 0.2, 0, ry2 + 0.1, dp / 2 + 4.0, 0x2b3036); for (let x = -len / 2 + 0.6; x <= len / 2; x += 8.4) { K.box(0.32, top + 5.6, 0.42, x, (top + 5.6) / 2 - 0.4, -dp / 2 + 0.3, 0xc7ccd0); K.box(0.16, 0.5, dp + 3.6, x, ry2 - 0.35, 1.5, 0xb4babf, { rx: -0.07 }); K.box(0.12, 0.12, 5.6, x, ry2 - 1.6, -dp / 2 + 2.6, 0xb4babf, { rx: -0.5 }); } const m = Math.floor(len / 9); for (let i = 0; i < m; i++) KA.plane(8, 0.66, (i - (m - 1) / 2) * 9, ry2 + 0.1, dp / 2 + 4.12, 0xffffff, P3.cut(adUV(i * 5 + ii), 0.34)); for (const x of [-len / 2, 0, len / 2]) { K.cyl(0.04, 0.05, 3.4, 5, x, ry2 + 1.6, -dp / 2 + 1, 0xd9dcde); KF.flag(1.7, 1.0, x + 0.86, ry2 + 2.7, -dp / 2 + 1, [0xc8231d, 0x1f5fae, 0xf2c31b][(Math.round(x + ii) % 3 + 3) % 3], [0, 0, 1, 1]); } }
  };
  T.stand = stand; if (th === 'oval') { const sd = T.inner ? 1 : -1; for (let k = -4; k <= 4; k++) stand(k * 62 - 20, sd, 58, 16, true); } else if (!H.flat && !D.base && th !== 'blossom') { for (const s of [-98, -48, 2]) stand(s, 1, 47, 11); if (th === 'gp') for (const s of [-148, 52, 102]) stand(s, 1, 47, 13); } else if (th === 'street' || th === 'harbor') for (const s of [-62, -10]) stand(s, 1, 44, 9); else if (th === 'airfield') for (const s of [-70, -20, 30]) stand(s, 1, 44, 8, false); else for (const s of [-40, 6]) stand(s, 1, 30, 5, th !== 'desert');
  // 큰 코너 바깥의 관중석
  if (th === 'gp' || th === 'park' || th === 'coast') { let n = 0; for (const c of T.corners) { if (Math.min(c.a, N - c.a) * o.ds < 260 || c.ang < 0.8 || n >= (th === 'gp' ? 5 : 2)) continue; const sd = c.dir > 0 ? -1 : 1, s = c.a * o.ds, P = T.point(s, sd * (T.off[sd > 0 ? 0 : 1][c.a] + 12)); if (T.dist(P.x, P.z).d < 8 || (T.sea && T.sea(P.x, P.z) > 0)) continue; stand(s, sd, 32, 9, n % 2 === 0); n++; } }
  // 피트 건물
  if (th !== 'mountain' && th !== 'blossom' && th !== 'forest' && !D.base) {
    const sd = th === 'oval' && !T.inner ? 1 : -1, F = T.off[sd > 0 ? 0 : 1][N - 10], s = -40, P = T.point(s, sd * (F + 17)), len = th === 'gp' || th === 'oval' ? 168 : 120, n = Math.floor(len / 8), ry = P.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2), gy = H.flat ? -0.1 : T.point(s, sd * F).y - 0.35, K = P3.kit(b, P.x, gy, P.z, ry), KG = P3.kit(gl, P.x, gy, P.z, ry), KA = P3.kit(ad, P.x, gy, P.z, ry), KF = P3.kit(fl, P.x, gy, P.z, ry); T.block.push({ x: P.x, z: P.z, r: len / 2 + 4 });
    const TC = [0xc8231d, 0x0b5fb8, 0x0f7a4d, 0xe9500e, 0x5b2c86, 0xf2c31b, 0x13b5a6, 0x2b2f36]; K.box(len, 0.35, 26, 0, -0.1, 3, 0x7a7e82); K.box(len, 0.5, 13.5, 0, 4.55, 0, 0xe4e6e6); K.box(len, 4.6, 0.3, 0, 2.3, -6, 0xc9cccd); KG.box(len * 0.96, 3.3, 9.5, 0, 6.5, -0.6, 0xffffff); K.box(len, 0.4, 15.5, 0, 8.4, 0.4, 0xf0f1f0); K.box(len, 0.9, 0.12, 0, 9.0, 7.6, 0xd5d8da); K.box(len * 0.98, 0.25, 0.25, 0, 5.4, 6.6, 0x9aa0a4);
    for (let k = 0; k <= n; k++) K.box(0.5, 4.5, 12.4, -len / 2 + k * len / n, 2.2, 0, 0xdadcdc); for (let k = 0; k < n; k++) { const x = -len / 2 + (k + 0.5) * len / n, c = TC[(k >> 1) % 8]; K.box(len / n - 0.6, 0.75, 0.2, x, 4.0, 6.35, c); K.box(len / n - 0.8, 3.3, 0.15, x, 1.7, -5.2, 0x33383d); if (k % 3 !== 2) { K.box(1.7, 0.9, 0.6, x - 1.7, 0.45, -4.4, 0xb23a2a); K.box(1.1, 1.5, 0.6, x + 1.9, 0.75, -4.5, 0x3a4046); } else K.box(len / n - 0.7, 3.5, 0.12, x, 1.75, 6.2, 0xb9bdc0); K.box(len / n - 2, 0.02, 5, x, 0.1, 10.5, k % 2 ? 0x6f7478 : 0x8a8f93); KG.box(len / n - 1.2, 0.10, 8, x, 4.24, 1.2, 0xfffffe); }
    const m = Math.floor(len / 13); for (let i = 0; i < m; i++) KA.plane(8, 1.15, (i - (m - 1) / 2) * 13, 9.05, 7.68, 0xffffff, P3.cut(adUV(i * 3 + 2), 0.55)); // 관제탑
    K.box(8.5, 15, 8.5, len / 2 + 8, 7.3, -1, 0xe6e8e7); for (let y = 0; y < 4; y++) KG.box(8.7, 1.3, 5, len / 2 + 8, 3 + y * 3.2, -1, 0xffffff); KG.box(10.6, 2.9, 10.6, len / 2 + 8, 16.3, -1, 0xffffff); K.box(11.6, 0.45, 11.6, len / 2 + 8, 18, -1, 0xf0f1f0); K.box(11.2, 0.4, 11.2, len / 2 + 8, 14.7, -1, 0xf0f1f0); K.cyl(0.06, 0.1, 6, 6, len / 2 + 8, 21, -1, 0xd8dbdd); K.box(0.08, 1.2, 1.6, len / 2 + 8, 22.6, -1, 0xd8dbdd);
    for (let i = 0; i < 6; i++) { const x = -len / 2 + 6 + i * (len - 12) / 5; K.cyl(0.05, 0.07, 5, 6, x, 11, 6.9, 0xd9dcde); KF.flag(2.1, 1.3, x + 1.06, 12.6, 6.9, TC[i], [0, 0, 1, 1]); }
    // 피트 월 지휘대
    for (let k = 0; k < 6; k++) { const p = T.point(-86 + k * 16, sd * (F + 1.9)), Q = P3.kit(b, p.x, p.y - 0.1, p.z, p.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)), Q2 = P3.kit(gl, p.x, p.y - 0.1, p.z, p.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)); Q.box(4.6, 0.12, 1.9, 0, 3.1, 0, TC[k]); Q.box(4.4, 1.0, 0.5, 0, 0.9, 0.5, 0x2a2e33); for (const x of [-2.1, 2.1]) Q.box(0.09, 3, 0.09, x, 1.6, -0.7, 0x9aa0a4); for (let j = 0; j < 4; j++) Q2.box(0.8, 0.46, 0.05, -1.5 + j, 1.75, 0.5, 0xfffffe); for (let j = 0; j < 3; j++) P3.person(Q, -1.3 + j * 1.2, 0.1, -0.5, TC[k], j); }
  }
  T.add(b, M.prop, { cast: true, name: 'stands' }); T.add(cw, crowdMat(), { name: 'crowd' }); T.add(ad, M.ad); T.add(gl, M.glass, { cast: true }); T.add(fl, P3.flagMat(), {});
}

// ───────── 표지: 제동 거리, 코너 번호, 화살표, 감시 초소, 다리, 대형 화면 ─────────
function signs(T, H, M) {
  const { D, N, o, w } = T, b = new GeoBuilder(), sb = new GeoBuilder(), ad = new GeoBuilder(), gl = new GeoBuilder(), nC = T.corners.length, flat = H.flat, th = D.theme;
  const list = [150, 100, 50].map(n => ({ t: String(n), bg: '#f4f4f0' })); for (let i = 0; i < 24; i++) list.push({ t: `T${i + 1}`, bg: '#123a7a', fg: '#fff', k: 0.7 });
  list.push({ draw: (g, W, h) => { g.fillStyle = '#c8231d'; g.fillRect(0, 0, W, h); g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const x = 18 + i * W / 3; g.beginPath(); g.moveTo(x + 44, 12); g.lineTo(x + 66, 12); g.lineTo(x + 26, h / 2); g.lineTo(x + 66, h - 12); g.lineTo(x + 44, h - 12); g.lineTo(x + 4, h / 2); g.fill(); } } });
  const tx = signTex(list, 256, 128), nL = list.length, uvS = (i, fx = false) => { const v1 = 1 - i / nL, v0 = v1 - 1 / nL; return fx ? [1, v0, 0, v1] : [0, v0, 1, v1]; };
  T.corners.forEach((c, ci) => {
    const sd = c.dir > 0 ? -1 : 1, F = T.off[sd > 0 ? 0 : 1], s0 = c.i0 * o.ds; // 바깥쪽
    if (T.refPlan.v[c.a] < 62 && T.brk[(c.i0 - 6 + N) % N] + T.brk[(c.i0 - 12 + N) % N] > 0.12) [150, 100, 50].forEach((m, k) => { const s = s0 - m, i = ((Math.round(s / o.ds) % N) + N) % N, p = T.point(s, sd * Math.min(T.lerpAt(F, s) - 0.6, w / 2 + 3.4)); if (Math.abs(o.k[i]) > 0.012) return; const K = P3.kit(b, p.x, p.y, p.z, p.h + Math.PI), Q = P3.kit(sb, p.x, p.y, p.z, p.h + Math.PI); Q.plane(1.7, 0.85, 0, 1.35, 0.03, 0xffffff, uvS(k)); K.box(0.08, 1.4, 0.08, -0.6, 0.35, 0, 0x55595d); K.box(0.08, 1.4, 0.08, 0.6, 0.35, 0, 0x55595d); K.box(1.74, 0.9, 0.05, 0, 1.35, 0, 0x3a3f44); });
    // 급한 코너: 바깥 벽 위의 화살표
    if (c.r < 48 && !flat) for (let k = -1; k <= 1; k++) { const s = c.a * o.ds + k * Math.min(16, c.r * 0.5), p = T.point(s, sd * (T.lerpAt(F, s) + 0.7)), hh = o.h[(c.i0 - 3 + N) % N] + Math.PI; const Q = P3.kit(sb, p.x, p.y, p.z, hh), K = P3.kit(b, p.x, p.y, p.z, hh); Q.plane(2.6, 0.9, 0, 1.75, 0.04, 0xffffff, uvS(27, c.dir < 0)); K.box(2.66, 0.96, 0.05, 0, 1.75, 0, 0x3a3f44); for (const x of [-1, 1]) K.box(0.08, 2.4, 0.08, x, 0.9, -0.05, 0x6d7276); }
    // 감시 초소와 진행 요원
    if (!D.base && th !== 'blossom' && ci % (nC > 14 ? 2 : 1) === 0) { const s = s0 - 26, p = T.point(s, sd * (T.lerpAt(F, s) + 2.6)); if (T.dist(p.x, p.z).d > 1.6 && !(T.sea && T.sea(p.x, p.z) > 0.2)) { const gy = flat ? -0.1 : p.y - 0.4, K = P3.kit(b, p.x, gy, p.z, p.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)), Q = P3.kit(sb, p.x, gy, p.z, p.h + Math.PI), G = P3.kit(gl, p.x, gy, p.z, p.h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)); K.box(2.6, 0.2, 2.2, 0, 0.9, 0, 0x8a8f93); for (const x of [-1.2, 1.2]) for (const z of [-1, 1]) K.box(0.09, 3.6, 0.09, x, 1.2, z, 0xd5d8da); K.box(3, 0.12, 2.6, 0, 3.05, 0, 0xe9500e, { rx: 0.08 }); K.box(2.6, 1, 0.06, 0, 1.45, 1.05, 0xeceae4); P3.person(K, -0.5, 1, 0.3, 0xe9500e, 1); P3.person(K, 0.6, 1, 0.1, 0xe9500e, 2); Q.plane(1.5, 0.75, 0, 3.65, sd > 0 ? 0.1 : 0.1, 0xffffff, uvS(3 + (c.no - 1) % 24)); G.box(0.7, 0.7, 0.12, 1.75, 2.3, 1.1, 0xfffffd); } }
  });
  // 도로 위 광고 다리와 큰 간판
  if (!D.base && th !== 'blossom') { let n = 0; for (let i = 90; i < N - 60 && n < (th === 'street' ? 7 : th === 'gp' ? 3 : 2); i += 1) { let ok = true; for (let j = -16; j <= 16 && ok; j += 2) if (Math.abs(o.k[(i + j + N) % N]) > 0.0016) ok = false; if (T.over && (Math.abs(i - T.over.lo) < 40 || Math.abs(i - T.over.up) < 40)) ok = false; if (!ok) continue; const p = T.point(i * o.ds, 0), F0 = T.off[0][i], F1 = T.off[1][i], mid = (F0 - F1) / 2, c = T.xyz(i * o.ds, mid), W = F0 + F1 + 3, K = P3.kit(b, c.x, c.y, c.z, p.h), KA = P3.kit(ad, c.x, c.y, c.z, p.h); K.box(W, 0.5, 3.4, 0, 6.3, 0, 0x3b4147); for (const z of [-1.6, 1.6]) { K.box(W, 0.12, 0.1, 0, 8.7, z, 0xd9dcde); for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 10) K.box(0.08, 2.3, 0.08, x, 7.5, z, 0x9aa0a4); } K.box(W, 0.14, 3.6, 0, 9, 0, 0xe3e6e8); for (const s of [-1, 1]) { K.box(1.1, 8.6, 3.4, s * (W / 2 + 0.2), 2.4, 0, 0x565d64); } const m = Math.max(2, Math.floor(W / 8.4)); for (let k = 0; k < m; k++) for (const f of [1, -1]) KA.plane(7.6, 1.7, (k - (m - 1) / 2) * 8.2, 7.5, f * 1.72, 0xffffff, P3.cut(adUV(n * 5 + k + (f > 0 ? 3 : 0)), 0.86), { ry: f > 0 ? 0 : Math.PI }); n++; i += Math.round(N / (th === 'street' ? 8 : 4)); } }
  let hb = 0; for (const c of T.corners) { if (c.ang < 0.6 || hb > 9 || D.base || th === 'blossom' || th === 'forest') continue; const sd = c.dir > 0 ? -1 : 1, i = (c.i0 + 4) % N, h = o.h[(c.i0 - 4 + N) % N], p = T.point(i * o.ds, sd * (T.off[sd > 0 ? 0 : 1][i] + 7)), x = p.x, z = p.z; if (T.dist(x, z).d < 4 || T.block.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 6) || (T.sea && T.sea(x, z) > 0.1)) continue; const gy = flat ? -0.1 : p.y - 0.8, K = P3.kit(b, x, gy, z, h + Math.PI), A = P3.kit(ad, x, gy, z, h + Math.PI); K.box(9.2, 4.2, 0.2, 0, 4.2, 0, 0x33383d); for (const q of [-3, 0, 3]) { K.box(0.2, 6, 0.25, q, 1.9, -0.3, 0x5d646a); } A.plane(8.8, 3.9, 0, 4.2, 0.12, 0xffffff, P3.cut(adUV(hb * 3 + 4), 0.89)); T.block.push({ x, z, r: 5 }); hb++; }
  // 대형 화면
  if (['gp', 'oval', 'street', 'park', 'harbor'].includes(th)) { const sd = th === 'oval' ? (T.inner ? -1 : 1) : -1, p = T.point(70, sd * (T.off[sd > 0 ? 0 : 1][Math.round(70 / o.ds)] + 14)); if (T.dist(p.x, p.z).d > 7) { const gy = flat ? -0.1 : p.y - 0.9, ry = p.h + Math.PI + (sd > 0 ? 0.55 : -0.55), K = P3.kit(b, p.x, gy, p.z, ry); K.box(13.4, 7.7, 0.6, 0, 9.2, -0.4, 0x1c1f23); for (const x of [-4.5, 4.5]) K.box(0.5, 6.2, 0.5, x, 2.7, -0.4, 0x474d53); T.block.push({ x: p.x, z: p.z, r: 8 }); const m = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 7.1), P3.screenMat(D, o)), c = K.L(0, 9.2, 0); m.position.set(c.x, c.y, c.z); m.rotation.y = ry; T.root.add(m); } }
  T.add(sb, hook(mat({ map: tx, color: 0xc6c6c6, vertexColors: true, roughness: 0.5 }), 'sgn2' + isLow(), { emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.35*uNight;' })); T.add(b, M.prop, { cast: true }); T.add(ad, M.ad, { cast: true }); T.add(gl, M.glass);
}

// ───────── 조명탑 ─────────
function lights(T, H, M) {
  const { N, o, D } = T, th = D.theme, b = new GeoBuilder(), hd = new GeoBuilder(), pts = [], L = [], street = th === 'street' || th === 'harbor', big = th === 'gp' || th === 'oval' || th === 'airfield' || th === 'park', stp = Math.max(6, Math.round((street ? 30 : big ? 56 : 46) / o.ds)), warm = ['blossom', 'snow', 'forest', 'mountain', 'desert', 'coast'].includes(th);
  const col = warm ? [4.2, 3.4, 2.3] : [3.9, 3.8, 3.5], gc = warm ? [3.0, 2.3, 1.4] : [2.8, 2.7, 2.4];
  for (let i = 0; i < N; i += stp) {
    const sd = o.k[i] > 0.004 ? -1 : o.k[i] < -0.004 ? 1 : (i / stp) % 2 ? 1 : -1, F = T.off[sd > 0 ? 0 : 1][i], s = i * o.ds, h = o.h[i], Hh = big ? 15 : street ? 11 : 8.5, q = big ? 3.2 : 1.1, p = T.xyz(s, sd * (F + q)); if (T.over && (T.deck[i] || T.dist(p.x, p.z).d < 0.6)) continue; const K = P3.kit(b, p.x, p.y, p.z, h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)), KH = P3.kit(hd, p.x, p.y, p.z, h + (sd > 0 ? -Math.PI / 2 : Math.PI / 2)); // +z가 트랙 쪽
    K.cyl(big ? 0.13 : 0.08, big ? 0.24 : 0.14, Hh + 3, 7, 0, Hh / 2 - 1.5, 0, warm ? 0x4a4640 : 0x6a7077); if (big) { K.box(3.4, 0.14, 0.14, 0, Hh, 0.3, 0x6a7077); K.box(3.4, 0.14, 0.14, 0, Hh - 0.85, 0.3, 0x6a7077); for (let k = 0; k < 6; k++) KH.box(0.86, 0.56, 0.12, (k % 3 - 1) * 1.1, Hh - (k > 2 ? 0.85 : 0), 0.46, 0xffffff, { rx: 0.62 }); } else { K.box(0.1, 0.1, 2.6, 0, Hh, 1.2, 0x5a6066, { rx: -0.08 }); KH.box(0.42, 0.09, 1.1, 0, Hh + 0.02, 2.4, 0xffffff); }
    const a = K.L(0, Hh - 0.25, big ? 0.6 : 2.4); pts.push({ x: a.x, y: a.y, z: a.z, c: gc }); const t = T.xyz(s, sd * Math.min(F - 1.5, T.w / 2 + 1)); L.push({ x: t.x, z: t.z, r: big ? 17 : 13, c: big ? col.map(v => v * 1.1) : col });
  }
  for (const x of T.extraLamps || []) { L.push(x); if (x.y) pts.push({ x: x.x, y: x.y, z: x.z, c: x.g || gc }); }
  T.add(b, M.prop, { cast: true }); T.heads = T.add(hd, new THREE.MeshBasicMaterial({ color: 0xffffff }), { recv: false }); T.lampGlow = glows(T.root, pts, big ? 7 : 5);
  const B = T.bb, sz = Math.max(B.x1 - B.x0, B.z1 - B.z0) + 160; T.lamp = lampMap(L, (B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2, sz, T.q === 'high' ? 1536 : 1024);
}

// ───────── 나무·숲·풀·바위 ─────────
function plants(T, H) {
  const { D, N, o, q, w } = T, r = rng(D.seed * 7 + 1), th = D.theme, B = T.bb, qi = q === 'high' ? 1 : q === 'mid' ? 0.62 : 0.26, L = [], rk = [], bush = [], S = T.root;
  const free = (x, z, m) => !T.block.some(b => Math.hypot(b.x - x, b.z - z) < b.r + m), okY = (y, x, z) => !(T.sea && y < 2.4) && !(T.inLake && T.inLake(x, z, y, 0.4)), sz = k => (k === 2 ? r.range(0.95, 1.4) : k === 1 || k === 4 ? r.range(1.0, 2.0) : k === 3 ? r.range(0.8, 1.15) : r.range(0.9, 1.6)) * (H.big || (th === 'mountain' || th === 'forest' ? 1.12 : 1));
  // 같은 종끼리 모이도록 잡음을 섞어 고른다
  const pick = (x, z) => { let a = clamp(r() * 0.6 + T.vn(x * 0.012 + 40, z * 0.012) * 0.8 - 0.2, 0, 0.9999); for (const [k, p] of H.k) { if ((a -= p) <= 0) return k; } return H.k[0][0]; };
  if (th === 'street') for (let t = 0; t < 900 && L.length < H.near * qi + 20; t++) { const i = r.int(0, N - 1), sd = r() < 0.5 ? 1 : -1, p = T.point(i * o.ds, sd * (T.off[sd > 0 ? 0 : 1][i] + r.range(4.5, 8))); if (T.dist(p.x, p.z).d > 3.4 && free(p.x, p.z, 1)) L.push({ x: p.x, z: p.z, y: -0.15, s: r.range(0.9, 1.3), k: 0, near: true }); }
  if (T.cv) { // 흔들린 격자 위에 밀도만큼 심는다: 코스에서 멀어질수록 성기게
    const g = H.gs * (q === 'high' ? 1 : q === 'mid' ? 1.14 : 1.95), cap = q === 'high' ? 36000 : q === 'mid' ? 21000 : 4200, open = !D.base && !['mountain', 'forest', 'blossom'].includes(th), nd = q === 'high' ? 96 : q === 'mid' ? 66 : 40, F = [];
    for (let z = B.z0 - T.pad + 50; z < B.z1 + T.pad - 50; z += g) for (let x = B.x0 - T.pad + 50; x < B.x1 + T.pad - 50; x += g) {
      const X = x + (r() - 0.5) * g * 0.95, Z = z + (r() - 0.5) * g * 0.95, n = T.dist(X, Z), d = n.d; if (d < 5.2 || r() > T.cv(X, Z, d) * (d < 190 ? 1 : lerp(1, 0.42, smooth(190, 430, d)))) continue; if (open && d < 74 && Math.min(n.i, N - n.i) * o.ds < 200) continue;
      const k = pick(X, Z), s = sz(k); if (d < 4.2 + s * (k === 1 || k === 4 ? 0.9 : 1.6) || !free(X, Z, 3)) continue; const y = T.groundY(X, Z); if (!okY(y, X, Z)) continue; (d < nd ? L : F).push({ x: X, z: Z, y: y - 0.14, s, k, near: d < nd });
    }
    const keep = Math.max(0, cap - L.length) / Math.max(1, F.length); for (const t of F) if (keep >= 1 || r() < keep) L.push(t);
  }
  if (T.lineTrees) for (const t of T.lineTrees) L.push({ ...t, near: true });
  T.nTree = L.length;
  for (let t = 0; t < (H.bush || 0) * 8 && bush.length < (H.bush || 0) * qi; t++) { const i = r.int(0, N - 1), sd = r() < 0.5 ? 1 : -1, d = T.off[sd > 0 ? 0 : 1][i] + 2.4 + r() * 16, p = T.point(i * o.ds, sd * d); if (T.dist(p.x, p.z).d < 2 || !free(p.x, p.z, 1)) continue; const gy = T.groundY(p.x, p.z), y = Math.max(gy, p.y - lerp(0.25, 3.2, smooth(4, 19, d - T.off[sd > 0 ? 0 : 1][i]))); if (okY(y, p.x, p.z)) bush.push({ x: p.x, z: p.z, y: y - 0.1, s: r.range(0.8, 1.9), k: 5 }); }
  for (let t = 0; t < (H.dryBush || 0) * 8 && bush.length < (H.dryBush || 0) * qi; t++) { const i = r.int(0, N - 1), sd = r() < 0.5 ? 1 : -1, d = T.off[sd > 0 ? 0 : 1][i] + 5 + Math.pow(r(), 1.6) * 70, p = T.point(i * o.ds, sd * d); if (T.dist(p.x, p.z).d < 4.5 || !free(p.x, p.z, 1)) continue; const y = T.groundY(p.x, p.z); if (okY(y, p.x, p.z)) bush.push({ x: p.x, z: p.z, y: y - 0.05, s: r.range(0.6, 1.5), k: 6 }); }
  woods(S, L.concat(bush), q, { seed: D.seed + 3, pal: th === 'mountain' ? PAL.autumn : undefined, lod: T.lod });
  for (let t = 0; t < (H.rock || 0) * 10 && rk.length < (H.rock || 0) * (0.4 + 0.6 * qi); t++) { const i = r.int(0, N - 1), sd = r() < 0.5 ? 1 : -1, d = T.off[sd > 0 ? 0 : 1][i] + 7 + Math.pow(r(), 1.5) * 90, p = T.point(i * o.ds, sd * d), s = Math.pow(r(), 2.4) * 3.4 + 0.45; if (T.dist(p.x, p.z).d < 4 + s * 1.4 || !free(p.x, p.z, 2 + s)) continue; rk.push({ x: p.x, z: p.z, y: T.groundY(p.x, p.z) + s * 0.12, s, h: r.range(0.7, 1.3) }); }
  rocks(S, rk.concat(T.bigRocks || []), q, th === 'desert' ? 0xd98a5e : th === 'snow' ? 0x8f98a6 : 0x8f897d, D.seed, th === 'snow', T.lod);
  // 풀
  T.far = q === 'high' ? 78 : 56; if (q !== 'low' && H.g === 'grass') {
    const G = H.grass || [0x7d9a48, 0xb5b566], gm = grassMat(q, G[0], G[1], T.far, H.flower || 0), CH = 16, e = w / 2, den = q === 'high' ? 2.6 : 1.25;
    for (let c = 0; c < Math.ceil(N / CH); c++) { const A = []; for (let i = c * CH; i < Math.min(N, (c + 1) * CH); i++) for (let s = 0; s < 2; s++) { const g = s ? -1 : 1, F = T.off[s][i], gv = T.grav[s][i], a0 = T.kerb[s][i] ? e + 1.35 : e + 0.35, a1 = gv ? e + 2 : F - 0.05, n = Math.round((a1 - a0) * o.ds * den); for (let k = 0; k < n; k++) { const f = Math.sqrt(r()), l = lerp(a0, a1, f), p = T.point((i + r()) * o.ds, g * l), hh = H.mow ? 0.045 + 0.05 * r() + 0.14 * smooth(0.86, 1, f) : 0.07 + 0.10 * r() + 0.22 * smooth(0.55, 1, f); A.push(p.x, p.y - 0.035, p.z, hh, r() * 6.28, H.flower && r() < 0.05 && f > 0.4 ? 1 + r() : r() * 0.999); }
          // 벽 밑과 바깥쪽의 키 큰 풀
          for (let k = 0; k < o.ds * (H.mow ? 2 : 3.4) * (den / 2.6); k++) { const l = F + 0.5 + r() * r() * 6, p = T.point((i + r()) * o.ds, g * l); A.push(p.x, p.y - lerp(0.05, 0.42, clamp((l - F) / 6, 0, 1)), p.z, 0.22 + 0.34 * r(), r() * 6.28, H.flower && r() < 0.10 ? 1 + r() : r() * 0.999); } }
      const P = grassPatch(S, new Float32Array(A), gm); if (P) T.patches.push(P); }
  }
}
void U; void PAL; void facadeMat;
