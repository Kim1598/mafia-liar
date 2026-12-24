// 서킷: 랩타임/구간 측정, 기록 저장, 고스트, 상대 차량(AI)
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, rng, obbObb, wrap } from './util.js';
import { CARS, CAR_ORDER, Vehicle, tuned } from './vehicle.js';
import { Driver } from './driver.js';
import { speedPlan } from './track.js';
import { buildInstanced, instancedMat, CarPool, blobPool, lampSet, L_PROXY } from './carbody.js';
import { L_NEAR } from './fx.js';
import { DESIGNS } from './cardesign.js';
import { U } from './gfx.js';

export const fmt = t => { if (t == null || !isFinite(t)) return '--:--.---'; const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
export const fmtD = d => (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(3);

// ───────── 기록 (휴대폰에 저장) ─────────
const KEY = 'drive.records.v1', mem = {};
const load = k => { try { const v = JSON.parse(localStorage.getItem(k)); if (v) return v; } catch (e) { /* 저장소 사용 불가 */ } return mem[k] || null; };
const store = (k, v) => { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const Records = {
  all() { const a = load(KEY); return a && typeof a === 'object' ? a : {}; },
  get(track) { const r = this.all()[track]; return r && Array.isArray(r.top) ? r : { top: [], cars: {}, wins: {} }; },
  // 돌려주는 값: { track: 서킷 신기록 여부, car: 차종 신기록 여부, saved }
  add(track, car, t, sec, wet, pi) {
    const A = this.all(), r = this.get(track), pb = r.top[0], cb = r.cars[car], e = { t, sec, car, wet: wet | 0, d: Date.now(), pi };
    const out = { track: !pb || t < pb.t, car: !cb || t < cb.t }; if (out.car) r.cars[car] = e;
    r.top.push(e); r.top.sort((a, b) => a.t - b.t); r.top.length = Math.min(r.top.length, 10); A[track] = r; out.saved = store(KEY, A); return out;
  },
  win(track, pos) { const A = this.all(), r = this.get(track); r.wins[pos] = (r.wins[pos] || 0) + 1; A[track] = r; store(KEY, A); },
  ghost(track) { const g = load('drive.ghost.' + track); return g && Array.isArray(g.p) && Array.isArray(g.tp) ? g : null; },
  saveGhost(track, g) { store('drive.ghost.' + track, g); },
  clear() { for (const k of Object.keys(mem)) delete mem[k]; try { for (const k of Object.keys(localStorage)) if (k === KEY || k.startsWith('drive.ghost.')) localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
};

// ───────── 랩 타이머 ─────────
const TP = 16; // 진행 거리 간격(m)마다 시각 기록 → 실시간 차이 계산
// 드리프트 점수: 실제 드리프트 경기의 기계 채점처럼 각도 × 속도 × 시간. 1초 안에 다시 이으면 한 번으로 치고, 트랙을 벗어나거나 부딪히면 없던 일이 된다
export class DriftScore {
  constructor() { this.reset(true); }
  reset(all) { this.pts = this.gap = this.ang = 0; this.on = false; if (all) this.sum = this.best = 0; }
  // 끝난 드리프트의 점수(+), 무효(−1), 아니면 0
  step(dt, v) {
    const sp = Math.hypot(v.vx, v.vy), a = v.vx > 1 ? Math.abs(Math.atan2(v.vy, v.vx)) * 57.2958 : 0;
    if (this.on && (v.offCount >= 4 || v.scr > 1.5)) { const p = this.pts; this.reset(); return p > 150 ? -1 : 0; }
    if (v.dft > 0.3 && a > 12 && sp > 7 && v.offCount < 3) { this.on = true; this.gap = 0; this.ang += (a - this.ang) * Math.min(1, dt * 12); this.pts += a * sp * 0.36 * dt; return 0; }
    if (!this.on) return 0; this.ang += (a - this.ang) * Math.min(1, dt * 12); this.gap += dt; if (this.gap < 1) return 0;
    const p = Math.round(this.pts); this.reset(); if (p < 150) return 0; this.sum += p; if (p > this.best) this.best = p; return p;
  }
}
export class LapTimer {
  constructor(track, bestGhost, standing) {
    this.T = track; this.L = track.L; this.B = [track.L / 3, track.L * 2 / 3, track.L]; this.best = bestGhost; this.standing = standing;
    this.lap = 0; this.laps = []; this.t = 0; this.total = 0; this.running = false; this.valid = true; this.sec = []; this.idx = 0; this.prog = 0; this.last = null; this.sb = null; this.delta = null; this.tp = []; this.rec = []; this.recT = 0; this.sBest = [null, null, null];
    this.onLap = () => {}; this.onSector = () => {}; this.onCut = () => {}; this.onStart = () => {};
  }
  place(s) { this.s = s; this.prog = s > this.L / 2 ? s - this.L : s; }
  go() { this.total = 0; if (this.standing) { this.running = true; this.begin(0); this.lap = 1; } }
  begin(over) { this.t = over; this.sec = []; this.idx = 0; this.valid = true; this.tp = []; this.rec = []; this.recT = 0; this.delta = null; }
  resync(s) { this.s = s; } // 트랙 복귀 후 위치 맞춤
  step(dt, s, v, off, veh) {
    let d = s - this.s; if (d > this.L / 2) d -= this.L; else if (d < -this.L / 2) d += this.L; this.s = s; this.prog += d; this.total += dt;
    if (!this.running) { if (this.prog >= 0 && d > 0) { this.running = true; this.lap = 1; this.begin(this.prog / Math.max(v, 1)); this.onStart(); } return; }
    this.t += dt;
    if (off && this.valid) { this.valid = false; this.onCut(); }
    // 진행 거리별 시각
    while (this.prog >= this.tp.length * TP && this.tp.length * TP < this.L) { this.tp.push(Math.round((this.t - Math.max(0, this.prog - this.tp.length * TP) / Math.max(v, 3)) * 1000) / 1000); const k = this.tp.length - 1; if (this.best && this.best.tp[k] != null && k > 0) this.delta = this.tp[k] - this.best.tp[k]; }
    this.recT -= dt; if (this.recT <= 0) { this.recT += 0.2; this.rec.push(Math.round(veh.x * 10), Math.round(veh.y * 10), Math.round(veh.z * 10), Math.round(veh.h * 100)); }
    while (this.idx < 3 && this.prog >= this.B[this.idx]) {
      const at = this.t - (this.prog - this.B[this.idx]) / Math.max(v, 1), t = at - this.sec.reduce((a, b) => a + b, 0), k = this.idx, ref = this.best && this.best.sec ? this.best.sec[k] : null, cum = ref != null ? at - this.best.sec.slice(0, k + 1).reduce((a, b) => a + b, 0) : null;
      this.sec.push(t); this.idx++; const pb = this.sBest[k] == null || t < this.sBest[k]; if (this.valid && pb) this.sBest[k] = t; this.onSector(k, t, ref != null ? t - ref : null, cum);
      if (this.idx === 3) { // 랩 완주
        const over = this.t - at, lap = { t: at, sec: this.sec, valid: this.valid, tp: this.tp, p: this.rec, n: this.lap }; this.laps.push(lap); this.last = lap; if (lap.valid && (!this.sb || at < this.sb.t)) this.sb = lap;
        this.prog -= this.L; this.lap++; this.begin(over); this.onLap(lap); break;
      }
    }
  }
}

// ───────── 고스트 ─────────
export class Ghost {
  constructor(scene) { this.scene = scene; this.data = null; this.mesh = null; this.o = {}; }
  set(data) { // {car, p, t}
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } this.data = data; if (!data) return;
    const m = this.mesh = new THREE.Mesh(buildInstanced(CARS[data.car] ? data.car : 'sedan', 0.45), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.75, 1.1), transparent: true, opacity: 0.26, depthWrite: false })); m.rotation.order = 'YXZ'; this.scene.add(m);
  }
  update(t, on, near) { if (!this.mesh) return; const P = this.data.p, f = t / 0.2, i = Math.floor(f) * 4; if (!on || i < 0 || i + 7 >= P.length) { this.mesh.visible = false; return; } const k = f - Math.floor(f), h0 = P[i + 3] / 100, h1 = P[i + 7] / 100, m = this.mesh; m.visible = true; const x = lerp(P[i], P[i + 4], k) / 10, z = lerp(P[i + 2], P[i + 6], k) / 10, h = h0 + wrap(h1 - h0) * k, c = CARS[this.data.car] ? CARS[this.data.car].centerOff : 0; m.position.set(x + Math.sin(h) * c, lerp(P[i + 1], P[i + 5], k) / 10, z + Math.cos(h) * c); m.rotation.y = h; const d = Math.hypot(m.position.x - near.x, m.position.z - near.z); m.material.opacity = 0.3 * clamp((d - 3) / 9, 0, 1); }
}

// ───────── 차끼리 부딪힘: 두 차 모두 같은 물리로 밀리고 돈다 ─────────
const HO = {}, HA = {}, HB = {}, OB = {};
export function bump(a, b, e = 0.12) {
  a.centerPos(HA); b.centerPos(HB); const dx = HA.x - HB.x, dz = HA.z - HB.z; if (dx * dx + dz * dz > 40) return 0; const p = a.S.half, q = b.S.half; if (!obbObb(HA.x, HA.z, a.h, p.l, p.w, HB.x, HB.z, b.h, q.l, q.w, HO)) return 0;
  const nx = HO.nx, nz = HO.nz, k = b.S.m / (a.S.m + b.S.m); a.x += nx * HO.depth * k; a.z += nz * HO.depth * k; b.x -= nx * HO.depth * (1 - k); b.z -= nz * HO.depth * (1 - k); a.held = b.held = false;
  // 접촉점: 면끼리 닿으면 겹친 부분의 가운데, 아니면 모서리
  const flat = v => Math.max(Math.abs(nx * Math.sin(v.h) + nz * Math.cos(v.h)), Math.abs(nx * Math.cos(v.h) - nz * Math.sin(v.h))) > 0.998, fa = flat(a), fb = flat(b), P = fa && fb ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : fa ? b.support(-nx, -nz, OB.p || (OB.p = {})) : a.support(nx, nz, OB.p || (OB.p = {}));
  const s = Math.sin(b.h), c = Math.cos(b.h); OB.m = b.S.m; OB.Iz = b.S.Iz; OB.x = b.x; OB.z = b.z; OB.vx = b.vx * s + b.vy * c; OB.vz = b.vx * c - b.vy * s; OB.r = b.r;
  const imp = a.hit(P.x, P.z, nx, nz, e, 0.25, OB); if (imp > 0) { b.vx = OB.vx * s + OB.vz * c; b.vy = OB.vx * c - OB.vz * s; b.r = clamp(OB.r, -6, 6); } return imp;
}
// 앞차 뒤 공기 저항 감소: 0~1
function draftOf(v, all) {
  if (v.vx < 22) return 0; let best = 0; const s = Math.sin(v.h), c = Math.cos(v.h); for (const o of all) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z, f = dx * s + dz * c; if (f < 3 || f > 45) continue; const l = Math.abs(dx * c - dz * s), w = 1.1 + f * 0.035; if (l > w * 1.6) continue; best = Math.max(best, clamp(1.15 - f / 42, 0, 1) * clamp(1.6 - l / w, 0, 1) * clamp((o.vx - 18) / 15, 0, 1)); } return best;
}

// ───────── 상대 차량: 플레이어와 같은 물리 엔진을 AI가 운전한다 ─────────
const NAMES = ['한별', '도윤', '서아', '이안', '하람', '지우', '태오', '다온', '시우', '아린'];
const COLS = [0xd9b11c, 0x15803d, 0x0e7490, 0xb91c1c, 0x1f2937, 0xe5e7eb, 0x7c3aed, 0xc2410c];
export const LEVELS = { easy: 0.62, normal: 0.78, hard: 0.92, pro: 1 };
export class Rivals {
  constructor(track, n, level, player, seed = 1) { // player: 플레이어의 Vehicle
    this.T = track; const r = this.r = rng(seed * 97 + 5), base = LEVELS[level] || LEVELS.normal, scene = track.root, pi = player.S.pi, me = CARS[player.id]; this.t = 0; this.hits = []; this.n = 0;
    // 성능이 비슷한 차를 고르고, 차이는 튜닝 단계로 맞춘다
    const cand = []; for (const id of CAR_ORDER) { if (Math.abs(CARS[id].pi - pi) > 260 && id !== player.id || !!CARS[id].open !== !!me.open) continue; let b = { id, S: CARS[id], d: Math.abs(CARS[id].pi - pi) }; for (let k = 1; k < 4; k++) { const S = tuned(id, { eng: k, tyre: k, light: k, aero: k }), d = Math.abs(S.pi - pi); if (d < b.d) b = { id, S, d }; } cand.push(b); }
    cand.sort((a, b) => a.d - b.d); const pool = cand.filter((c, i) => i < 2 || (i < 5 && c.d < 75)), plans = {};
    this.cars = []; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.P = new THREE.Vector3(); this.O = new THREE.Vector3(1, 1, 1); this._s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const { id, S } = pool[(i + seed) % pool.length], skill = base * (1.03 - i * 0.02), key = id + skill.toFixed(3), pl = plans[key] || (plans[key] = speedPlan(track.o, track.line, S, track.grip * track.muRoad(S), Math.min(1.02, skill))), g = track.grid[i], p = track.point(g.s, g.lat), v = new Vehicle(track);
      v.setCar(id, S); v.assist = 2; v.steerHelp = true; v.reset(p.x, p.z, p.h); v.engineOn = true; v.we = S.idle / 9.55 + 1; v.hand = false; v.hold = true; v.sel = 'D';
      const d = new Driver(track, v, pl.v, 1); d.gasMax = lerp(0.72, 1, clamp((skill - 0.6) / 0.35, 0, 1)); d.sync(); d.off = d.want = d.lat - track.lerpAt(track.line.lat, d.s);
      this.cars.push({ i, id, S, v, d, D: DESIGNS[id], name: NAMES[(i + seed) % NAMES.length], col: new THREE.Color(COLS[(i * 3 + seed) % COLS.length]), prog: d.s > track.L / 2 ? d.s - track.L : d.s, s: d.s, lat: d.lat, react: 0.14 + r() * 0.3 + (1 - base) * 0.25, brake: false, side: 0, sideT: 0, done: 0, len: S.half.l * 2, wid: S.half.w * 2, x: p.x, y: p.y, z: p.z, h: p.h });
    }
    this.all = this.cars.map(c => c.v); this.all.push(player); this.me = player; this.pools = {}; for (const c of this.cars) if (!this.pools[c.id]) { const m = instancedMat(c.id), g = d => buildInstanced(c.id, d); this.pools[c.id] = { near: new CarPool(scene, g(track.q === 'low' ? 0.4 : 0.8), m, n, false, L_NEAR), prox: new CarPool(scene, g(0.25), m, n, true, L_PROXY), far: new CarPool(scene, g(0.25), m, n) }; }
    this.blob = blobPool(scene, n); this.render();
  }
  // 앞차·옆차를 보고 옆으로 비키거나 속도를 맞춘다
  think(c, pl) {
    const T = this.T, L = T.L, vx = Math.max(0, c.v.vx), line = T.lerpAt(T.line.lat, c.s + vx * 0.3), lim = T.w / 2 - c.wid / 2 - 0.2; let want = 0, vmax = c.done ? 30 : 999;
    const see = (s, lat, v, len, wid) => {
      let g = s - c.s; g = ((g % L) + L * 1.5) % L - L / 2; const gap = g - (len + c.len) / 2, dl = lat - c.lat, clear = (wid + c.wid) / 2 + 0.4;
      if (g > 0 && gap < 6 + vx * 0.85 && v < vx + 1.5) {
        if (Math.abs(dl) < clear + 0.5 || Math.abs(lat - line) < clear) { // 덜 움직이고도 지나갈 자리가 있는 쪽으로
          const a = lat + clear + 0.35, b = lat - clear - 0.35, okA = a <= lim, okB = b >= -lim; if (c.sideT <= 0) { c.side = okA && okB ? (Math.abs(a - c.lat) < Math.abs(b - c.lat) ? 1 : -1) : okA ? 1 : okB ? -1 : 0; c.sideT = 1.2; } if (c.side) want = (c.side > 0 ? Math.min(a, lim) : Math.max(b, -lim)) - line;
        }
        if (Math.abs(dl) < clear && gap < 1.5 + Math.max(0, vx - v) * 0.8) vmax = Math.min(vmax, Math.max(0, v + (gap - 1.2) * 1.2));
      } else if (Math.abs(g) < (len + c.len) / 2 + 1 && Math.abs(dl) < clear + 0.6) want = clamp(lat + (dl > 0 ? -1 : 1) * (clear + 0.35), -lim, lim) - line; // 나란히 달릴 때 공간 두기
    };
    for (const o of this.cars) if (o !== c) see(o.s, o.lat, o.v.vx, o.len, o.wid); if (pl) see(pl.s, pl.lat, pl.v, pl.len, pl.wid); c.d.want = want; c.d.vmax = vmax;
  }
  // 물리와 같은 간격(1/120초)으로 부른다
  step(h, go, pl) {
    this.n++; if (go) this.t += h; const L = this.T.L;
    for (const c of this.cars) {
      const v = c.v, d = c.d; if (!go || this.t < c.react) { v.hold = true; v.throttle = go ? 1 : 0.35 + 0.25 * Math.sin(this.n * 0.02 + c.i); v.brake = 0; v.steerDeg = 0; v.step(h); c.brake = true; continue; }
      v.hold = false; if ((this.n + c.i) % 6 === 0) { c.sideT -= h * 6; this.think(c, pl); v.draft = draftOf(v, this.all); }
      d.update(h); v.step(h); v.events.length = 0; c.brake = d.brake; let q = d.s - c.s; if (q > L / 2) q -= L; else if (q < -L / 2) q += L; c.prog += q; c.s = d.s; c.lat = d.lat;
      if (d.stuck > 3 || (Math.cos(v.h - d.p.h) < -0.3 && v.vx > 2)) this.reput(c);
    }
    if (go && this.n % 12 === 0) this.me.draft = draftOf(this.me, this.all);
    for (let i = 0; i < this.cars.length; i++) { const a = this.cars[i], m = bump(this.me, a.v); if (m > 0) this.hits.push({ car: a, imp: m }); for (let j = i + 1; j < this.cars.length; j++) { const m2 = bump(a.v, this.cars[j].v); if (m2 > 1.5) this.hits.push({ car: a, imp: m2, far: true }); } }
  }
  reput(c) { const T = this.T, v = c.v, q = T.point(c.s, T.lerpAt(T.line.lat, c.s)), odo = v.odo; v.reset(q.x, q.z, q.h); v.engineOn = true; v.hand = false; v.sel = 'D'; v.we = 200; v.odo = odo; v.roll2(8); c.d.stuck = 0; c.d.off = 0; c.d.st = 0; }
  render() {
    const night = U.uNight.value > 0.05, C = {};
    for (const c of this.cars) {
      const v = c.v; v.centerPos(C); c.x = C.x; c.z = C.z; c.y = v.y; c.h = v.h; this.E.set(v.pitch + v.sp, v.h, v.roll + v.sr); this.Q.setFromEuler(this.E); this.P.set(c.x, c.y, c.z); this.M.compose(this.P, this.Q, this.O); const p = this.pools[c.id], la = lampSet(c.brake, night, 0, 0); if (Math.hypot(c.x - this.me.x, c.z - this.me.z) < 70) { p.near.put(this.M, c.col, la); p.prox.put(this.M, c.col, la); } else p.far.put(this.M, c.col, la);
      this.E.set(v.sp, v.h, v.sr); this.Q.setFromEuler(this.E); this.P.y += 0.02; this.M.compose(this.P, this.Q, this._s.set(c.wid, 1, c.len)); this.blob.put(this.M);
    }
    for (const k in this.pools) for (const q in this.pools[k]) this.pools[k][q].end(); this.blob.end();
  }
  dispose() { for (const k in this.pools) for (const q in this.pools[k]) this.pools[k][q].dispose(); this.blob.dispose(); }
}
