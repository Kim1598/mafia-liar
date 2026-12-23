// 서킷: 랩타임/구간 측정, 기록 저장, 고스트, 상대 차량(AI)
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, rng, obbObb, wrap } from './util.js';
import { CARS, maxForce } from './vehicle.js';
import { speedPlan } from './track.js';
import { buildInstanced, instancedMat, CarPool, blobPool, lampSet } from './carbody.js';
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
  add(track, car, t, sec, wet) {
    const A = this.all(), r = this.get(track), pb = r.top[0], cb = r.cars[car], e = { t, sec, car, wet: !!wet, d: Date.now() };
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
    const m = this.mesh = new THREE.Mesh(buildInstanced(CARS[data.car] ? data.car : 'sedan', 0.45, data.car === 'sedan' ? 0 : 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.75, 1.1), transparent: true, opacity: 0.26, depthWrite: false })); m.rotation.order = 'YXZ'; this.scene.add(m);
  }
  update(t, on, near) { if (!this.mesh) return; const P = this.data.p, f = t / 0.2, i = Math.floor(f) * 4; if (!on || i < 0 || i + 7 >= P.length) { this.mesh.visible = false; return; } const k = f - Math.floor(f), h0 = P[i + 3] / 100, h1 = P[i + 7] / 100, m = this.mesh; m.visible = true; const x = lerp(P[i], P[i + 4], k) / 10, z = lerp(P[i + 2], P[i + 6], k) / 10, h = h0 + wrap(h1 - h0) * k, c = CARS[this.data.car] ? CARS[this.data.car].centerOff : 0; m.position.set(x + Math.sin(h) * c, lerp(P[i + 1], P[i + 5], k) / 10, z + Math.cos(h) * c); m.rotation.y = h; const d = Math.hypot(m.position.x - near.x, m.position.z - near.z); m.material.opacity = 0.3 * clamp((d - 3) / 9, 0, 1); }
}

// ───────── 상대 차량 ─────────
const NAMES = ['한별', '도윤', '서아', '이안', '하람', '지우', '태오', '다온'];
const COLS = [0xd9b11c, 0x15803d, 0x0e7490, 0xb91c1c, 0x1f2937, 0xe5e7eb, 0x7c3aed, 0xc2410c];
export const LEVELS = { easy: 0.56, normal: 0.72, hard: 0.9 };
export class Rivals {
  constructor(track, n, level, playerCar, seed = 1) {
    this.T = track; const r = this.r = rng(seed * 97 + 5), pool = playerCar === 'sedan' ? ['sedan'] : ['seraphin', 'acheron', 'grantino', 'voltega', playerCar === 'oberon' ? 'oberon' : 'acheron'], base = LEVELS[level] || LEVELS.normal, plans = {};
    this.cars = []; const scene = track.root; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(0, 0, 0, 'YXZ'); this.P = new THREE.Vector3(); this.O = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const id = pool[(i + seed) % pool.length], S = CARS[id], sk = base * (1.04 - i * 0.022), pl = speedPlan(track.o, track.line, S, track.grip, sk); plans[id] = 1;
      const g = track.grid[i]; this.cars.push({ i, id, S, name: NAMES[(i + seed) % NAMES.length], col: new THREE.Color(COLS[(i * 3 + seed) % COLS.length]), plan: pl.v, s: g.s, prog: g.s, lat: g.lat, off: g.lat - track.lerpAt(track.line.lat, g.s), v: 0, react: 0.15 + r() * 0.35, brake: false, x: 0, z: 0, h: 0, y: 0, hitT: 0, laps: 0, done: 0, len: S.half.l * 2, wid: S.half.w * 2 });
    }
    this.pools = {}; for (const id of Object.keys(plans)) this.pools[id] = new CarPool(scene, buildInstanced(id, track.q === 'low' ? 0.4 : 0.8, id === 'sedan' ? 0 : 1), instancedMat(id), n);
    this.blob = blobPool(scene, n); this.pt = {}; this.pose();
  }
  update(dt, go, t, pl) {
    const T = this.T, L = T.L, all = this.cars;
    for (const c of all) {
      if (!go || t < c.react) { c.brake = true; continue; }
      const S = c.S, mu = S.mu * T.grip, line = T.lerpAt(T.line.lat, c.s); let vt = T.lerpAt(c.plan, c.s + c.v * 0.08), want = 0, blocked = 0;
      if (c.done) vt = Math.min(vt, 32);
      const see = (s, lat, v, len, wid, isP) => { // 앞차 피하기
        let g = s - c.s; g = ((g % L) + L * 1.5) % L - L / 2; const gap = g - (len + c.len) / 2, dl = lat - c.lat, clear = (wid + c.wid) / 2 + 0.45;
        if (g > 0 && gap < 5 + c.v * 0.75 && v < c.v + 1.5 && Math.abs(dl) < clear + 0.5) { const side = lat > 0 ? -1 : 1; want = lat + side * (clear + 0.5) - line; if (gap < 2 + Math.max(0, c.v - v) * 0.9 && Math.abs(dl) < clear) blocked = Math.max(blocked, 1), vt = Math.min(vt, Math.max(0, v + (gap - 1.5) * 0.8)); }
        else if (Math.abs(g) < (len + c.len) / 2 + 0.8 && Math.abs(dl) < clear + 0.6) want = lat + (dl > 0 ? -1 : 1) * (clear + 0.4) - line; // 나란히 달릴 때 공간 두기
        void isP;
      };
      for (const o of all) if (o !== c) see(o.s, o.lat, o.v, o.len, o.wid, false); if (pl) see(pl.s, pl.lat, pl.v, pl.len, pl.wid, true);
      const acc = Math.min(maxForce(S, Math.max(c.v, 3)) / S.m, mu * 9.81 * (S.drive === 'A' ? 0.95 : 0.66)) - 0.6 * S.cdA * c.v * c.v / S.m, dv = vt - c.v; c.brake = dv < -0.35;
      if (c.hitT > 0) { c.hitT -= dt; c.v = Math.max(0, c.v - 3 * dt); } else c.v = Math.max(0, c.v + clamp(dv, -mu * 11 * dt, Math.max(0.3, acc) * dt));
      const rate = clamp(c.v * 0.09, 0, 2.6) * dt; c.off += clamp(want - c.off, -rate, rate); const m = T.w / 2 - 1.15; c.lat = clamp(line + c.off, -m, m); c.off = c.lat - line;
      const d = c.v * dt; c.prog += d; c.s += d;
    }
    this.pose();
  }
  pose() {
    const T = this.T, p = this.pt, night = U.uNight.value > 0.05;
    for (const c of this.cars) {
      T.point(c.s, c.lat, p); const dl = (T.lerpAt(T.line.lat, c.s + 3) - T.lerpAt(T.line.lat, c.s - 3)) / 6; c.x = p.x; c.z = p.z; c.y = p.y; c.h = p.h + Math.atan(dl); c.g = p.g;
      this.E.set(-Math.atan(p.g) + (c.brake ? 0.012 : 0), c.h, -Math.atan(p.b)); this.Q.setFromEuler(this.E); this.P.set(c.x, c.y, c.z); this.M.compose(this.P, this.Q, this.O); this.pools[c.id].put(this.M, c.col, lampSet(c.brake, night, 0, 0));
      this.P.y += 0.02; this._s = this._s || new THREE.Vector3(); this.M.compose(this.P, this.Q, this._s.set(c.wid, 1, c.len)); this.blob.put(this.M);
    }
    for (const k in this.pools) this.pools[k].end(); this.blob.end();
  }
  collide(veh) { // 서로 밀려나는 접촉
    const o = this._o || (this._o = {}), pc = veh.centerPos({}), out = [], H = veh.S.half;
    for (const c of this.cars) {
      if ((c.x - pc.x) ** 2 + (c.z - pc.z) ** 2 > 36) continue; if (!obbObb(pc.x, pc.z, veh.h, H.l, H.w, c.x, c.z, c.h, c.len / 2, c.wid / 2, o)) continue;
      const fx = Math.sin(veh.h), fz = Math.cos(veh.h), lx = fz, lz = -fx, cx = Math.sin(c.h), cz = Math.cos(c.h); let wx = veh.vx * fx + veh.vy * lx, wz = veh.vx * fz + veh.vy * lz;
      const vn = (wx - cx * c.v) * o.nx + (wz - cz * c.v) * o.nz; veh.x += o.nx * o.depth; veh.z += o.nz * o.depth;
      if (vn < 0) { const j = -vn * 0.6; wx += j * o.nx; wz += j * o.nz; veh.vx = wx * fx + wz * fz; veh.vy = (wx * lx + wz * lz) * 0.8; veh.r *= 0.85; veh.held = false; c.v = clamp(c.v - j * (o.nx * cx + o.nz * cz), 0, 110); c.off -= (o.nx * Math.cos(c.h) - o.nz * Math.sin(c.h)) * 0.12; if (j > 3) c.hitT = 0.5; out.push({ car: c, imp: -vn }); }
    }
    return out;
  }
  dispose() { for (const k in this.pools) this.pools[k].dispose(); this.blob.dispose(); }
}
