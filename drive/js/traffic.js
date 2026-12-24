// AI 교통: 차로 추종(IDM), 신호 준수, 우회전 일시정지, 차로 변경(방향지시등), 인스턴스 렌더링
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, rng, smooth, obbObb } from './util.js';
import { CAR_TYPES, buildInstancedGeo } from './carmodel.js';
import { buildInstanced, instancedMat, CarPool, blobPool, lampSet, L_PROXY } from './carbody.js';
import { L_NEAR } from './fx.js';
import { mat, hook, U } from './gfx.js';
import { laneOff, LANE } from './world.js';

const PAL = [0xf3f3f1, 0xeeeeec, 0xe6e6e4, 0x1a1b1d, 0x26282c, 0x8e9296, 0xb7bbbe, 0x5b6167, 0x1c3a6e, 0x6e1a1c, 0xa8232b, 0x2c4a36, 0x34589a, 0x7f6a4c, 0xd9d4c7];
const TAXI = [0xe8792a, 0xf1f1ef, 0xd8d8d6];
const BUS = [0x2e9a55, 0x2862c2, 0xcf3b2f, 0xe8b628];
const TRUCK = [0x2b58a6, 0xefefed, 0x1e4b8f];
const TYPE_W = [0.4, 0.22, 0.12, 0.1, 0.06, 0.1];
const A_MAX = 1.6, B_COMF = 2.2, S0 = 2.4, TH = 1.35;

export class Traffic {
  constructor(world, scene, count = 70, seed = 4242) {
    this.world = world; this.scene = scene; this.r = rng(seed);
    this.cars = []; this.events = [];
    const r = this.r;
    // 차종 배정
    const types = [];
    for (let i = 0; i < count; i++) {
      let x = r(), t = 0; while (x > TYPE_W[t] && t < TYPE_W.length - 1) { x -= TYPE_W[t]; t++; }
      types.push(t);
    }
    // 차종별 묶음: 가까우면 정밀 모델, 멀면 간단 모델
    this.root = new THREE.Group(); this.root.name = 'traffic'; scene.add(this.root);
    const q = world.q, nearN = q === 'high' ? 26 : 14, IDS = ['sedan', 'suv', 'hatch', 'sedan'], total = count + world.parked.length;
    this.farD = q === 'low' ? 190 : q === 'mid' ? 280 : 420; this.nearD = q === 'low' ? 14 : q === 'mid' ? 26 : 42;
    const busM = hook(mat({ vertexColors: true, roughness: 0.42, metalness: 0.15 }), 'bus', { vpars: 'attribute float paint;', vcolor: 'vColor.xyz=color*mix(vec3(1.),instanceColor,paint);' });
    this.pools = CAR_TYPES.map((T, t) => {
      if (t > 3) return { far: new CarPool(this.root, buildInstancedGeo(t), busM, count) };
      const m = instancedMat(IDS[t]);
      return { near: new CarPool(this.root, buildInstanced(IDS[t], q === 'high' ? 0.62 : 0.5, t === 3), m, nearN, false, L_NEAR), prox: new CarPool(this.root, buildInstanced(IDS[t], 0.2, t === 3), m, nearN, true, L_PROXY), far: new CarPool(this.root, buildInstanced(IDS[t], 0.14, t === 3), m, total) };
    });
    this.blob = blobPool(this.root, total);
    const col = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
    this._m = M; this._q = Q; this._p = P; this._e = E; this._one = ONE; this._s = new THREE.Vector3();
    this.parkedCars = world.parked.map(pc => ({ type: pc.type, x: pc.x, z: pc.z, h: pc.h, len: CAR_TYPES[pc.type].L, wid: CAR_TYPES[pc.type].W, col: new THREE.Color(PAL[Math.floor(pc.color * PAL.length) % PAL.length]) }));
    // 버스·트럭 램프 (가산 혼합 사각형)
    this.lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.38, 0.15), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), count * 4);
    this.lamps.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000); this.lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.lamps.count = 0; this.lamps.setColorAt(0, col.set(0)); this.root.add(this.lamps);
    this.lampLocal = CAR_TYPES.map(T => {
      const lx = T.W / 2 - 0.22, out = [];
      for (const [x, y, z, ry] of [[lx, T.tailY, -T.L / 2 - 0.04, Math.PI], [-lx, T.tailY, -T.L / 2 - 0.04, Math.PI], [lx, T.headY, T.L / 2 + 0.04, 0], [-lx, T.headY, T.L / 2 + 0.04, 0]]) {
        const m = new THREE.Matrix4(); E.set(0, ry, 0); Q.setFromEuler(E); P.set(x, y, z); m.compose(P, Q, ONE); out.push(m);
      }
      return out;
    });
    this.eye = { x: 0, z: 0 };
    // AI 차량 생성
    for (let i = 0; i < count; i++) {
      const t = types[i], T = CAR_TYPES[t];
      const pal = t === 3 ? TAXI : t === 4 ? BUS : t === 5 ? TRUCK : PAL;
      const car = {
        id: i, type: t, T, len: T.L, wid: T.W,
        path: null, s: 0, v: 0, lat: 0, ghost: null, plan: 's', wantLC: false, lcBlink: 0,
        f: t === 4 ? 0.85 : r.range(0.86, 1.08), stopT: 0, waitT: 0, crash: 0, honkT: 0, brake: false, blink: 0,
        x: 0, z: 0, h: 0, color: pal[Math.floor(r() * pal.length)], rorOk: false, aMem: 0,
      };
      car.col = new THREE.Color(car.color);
      this.cars.push(car);
    }
    this.blinkT = 0;
    this._pp = {}; this._o = {};
  }

  // 플레이어 주변을 피해 무작위 배치
  spawnAll(avoidX, avoidZ) {
    const r = this.r, lanes = this.world.lanes;
    for (const c of this.cars) {
      if (c.path) this.leave(c);
      for (let tries = 0; tries < 60; tries++) {
        const L = lanes[Math.floor(r() * lanes.length)], s = r.range(6, L.len - 12);
        const p = L.point(s, 0, this._pp);
        if (Math.hypot(p.x - avoidX, p.z - avoidZ) < 45) continue;
        if (L.cars.some(o => Math.abs(o.s - s) < (o.len + c.len) / 2 + 6)) continue;
        this.enter(c, L, s); c.v = Math.min(L.limit * c.f, 8 + r() * 6);
        break;
      }
    }
  }
  enter(c, path, s) {
    c.path = path; c.s = s; path.cars.push(c);
    if (path.isLane) this.plan(c);
  }
  leave(c) {
    const a = c.path.cars, i = a.indexOf(c); if (i >= 0) a.splice(i, 1);
    if (c.ghost) { const g = c.ghost.cars, j = g.indexOf(c); if (j >= 0) g.splice(j, 1); c.ghost = null; }
  }
  plan(c) {
    const L = c.path, rd = L.road, r = this.r;
    const opts = new Set([...Object.keys(rd.lanes[0].conns), ...Object.keys(rd.lanes[1].conns)]);
    const w = { s: 0.56, l: 0.22, r: 0.22 };
    let tot = 0; for (const k of opts) tot += w[k];
    let x = r() * tot, pick = 's';
    for (const k of opts) { x -= w[k]; if (x <= 0) { pick = k; break; } }
    if (c.type === 4 && pick !== 's' && opts.has('s') && r() < 0.5) pick = 's';
    c.plan = pick; c.wantLC = !L.conns[pick]; c.rorOk = false; c.stopT = 0;
  }

  // 앞차/장애 탐색 (현재 경로 → 다음 연결로 → 다음 차로)
  leader(c, player) {
    let gap = 1e9, vl = 0, isPlayer = false;
    const consider = (g, v, p = false) => { if (g < gap) { gap = g; vl = v; isPlayer = p; } };
    let path = c.path, base = -c.s, look = 75 + c.v * 2;
    for (let step = 0; step < 3 && path; step++) {
      for (const o of path.cars) {
        if (o === c) continue;
        const d = base + o.s;
        if (d > 0.01 && d < look) consider(d - (o.len + c.len) / 2, o.crash > 0 ? 0 : o.v);
      }
      // 플레이어
      if (player) {
        const pr = path.project(player.cx, player.cz, this._o);
        if (pr.s > -3 && pr.s < path.len + 3 && Math.abs(pr.lat) < 2.25) {
          const d = base + pr.s;
          if (d > -1 && d < look) {
            const ph = path.point(clamp(pr.s, 0, path.len), 0, this._pp2 || (this._pp2 = {})).h;
            const va = player.wvx * Math.sin(ph) + player.wvz * Math.cos(ph);
            consider(d - (c.len / 2 + 2.3), Math.max(0, va), true);
          }
        }
      }
      base += path.len;
      if (base > look) break;
      path = path.isLane ? path.conns[c.plan] : path.to;
    }
    return { gap, vl, isPlayer };
  }

  // 우회전 시 합류 차로가 비었는지
  rightClear(c, conn, player) {
    const W = this.world, nd = conn.node, dout = conn.dout;
    const st = W.sig(nd, dout);
    const inc = nd.inn[dout];
    if (inc && (st === 'G' || st === 'Y')) {
      const L1 = inc.lanes[1];
      for (const o of L1.cars) if (o.s > L1.len - 48 && o.v > 0.5 && o.plan === 's') return false;
      const sc = L1.conns.s; if (sc) for (const o of sc.cars) if (o.s < sc.len * 0.8) return false;
    }
    const out = conn.to; for (const o of out.cars) if (o.s < o.len + 4) return false;
    if (player) {
      const pr = conn.project(player.cx, player.cz, this._o);
      if (pr.s > -2 && pr.s < conn.len + 8 && Math.abs(pr.lat) < 3.2) return false;
      if (inc) { const p2 = inc.lanes[1].project(player.cx, player.cz, this._o); if (p2.s > inc.lanes[1].len - 40 && Math.abs(p2.lat) < 2.4 && player.speed > 1) return false; }
    }
    return true;
  }

  update(dt, player) {
    const W = this.world;
    this.blinkT += dt;
    const blinkOn = (this.blinkT % 0.8) < 0.42;
    for (const c of this.cars) {
      if (!c.path) continue;
      if (c.crash > 0) { c.crash -= dt; c.v = Math.max(0, c.v - 8 * dt); c.brake = true; c.blink = 2; this.place(c); continue; }
      const L = c.path;
      let v0 = L.limit * c.f;
      if (!L.isLane && L.arc) v0 = Math.min(v0, L.vmax);
      let { gap, vl, isPlayer } = this.leader(c, player);
      // 정차한 플레이어(갓길 출발 등)는 옆 차로로 피해 간다
      if (isPlayer && player.speed < 0.5 && gap < 35 && L.isLane && !c.ghost && !c.wantLC && c.s < L.len - 55) { c.wantLC = true; c.lcBlink = 0; }
      // 다음 연결로(회전) 감속
      if (L.isLane) {
        const conn = L.conns[c.plan];
        const dEnd = L.len - c.s;
        if (conn && conn.arc) v0 = Math.min(v0, Math.sqrt(conn.vmax * conn.vmax + 2 * 1.4 * Math.max(0, dEnd - 2)));
        // 신호
        const nd = L.to, st = W.sig(nd, L.d);
        const dStop = L.stopS - (c.s + c.len / 2);
        let mustStop = false;
        if (st === 'R') mustStop = true;
        else if (st === 'Y') mustStop = dStop > c.v * c.v / (2 * 4.0) - 0.5 && dStop > 1.0;
        if (conn && !mustStop && (st === 'G' || st === 'Y' || st === 'N')) { // 교차로 꼬리물기 방지
          const out = conn.to;
          const jam = out.cars.some(o => o.s < o.len / 2 + 7 && o.v < 2 && o !== c);
          if (jam && dStop > -0.5) mustStop = true;
        }
        if (c.plan === 'r' && st === 'R' && conn) { // 우회전: 일시정지 후 진행
          if (dStop < 3.5 && c.v < 0.4) c.stopT += dt;
          if (c.stopT > 1.0 && this.rightClear(c, conn, player)) c.rorOk = true;
          mustStop = !c.rorOk;
          if (c.rorOk && !this.rightClear(c, conn, player) && dStop > 0.5) mustStop = true;
        }
        if (st === 'N' && conn && c.plan !== 's') { /* 코너: 정지 불필요 */ }
        if (mustStop && dStop > -1.0) { const g2 = dStop + 1.2; if (g2 < gap) { gap = g2; vl = 0; isPlayer = false; } }
        // 차로 변경
        if (c.wantLC && !c.ghost) {
          if (c.s > 8 && c.s < L.len - 50) {
            const other = L.road.lanes[1 - L.k];
            const free = !other.cars.some(o => o.s > c.s - 14 - o.len / 2 && o.s < c.s + 10 + o.len / 2);
            let pFree = true;
            if (player) { const pr = other.project(player.cx, player.cz, this._o); if (Math.abs(pr.lat) < 2.6 && pr.s > c.s - 16 && pr.s < c.s + 12) pFree = false; }
            c.lcBlink += dt;
            if (free && pFree && c.lcBlink > 1.2) {
              c.ghost = L; other.cars.push(c); c.path = other;
              c.lat = laneOff(L.k) - laneOff(other.k); c.wantLC = false; c.lcBlink = 0;
              if (!other.conns[c.plan]) c.plan = other.conns.s ? 's' : Object.keys(other.conns)[0];
            }
          } else if (c.s >= L.len - 50) { // 포기하고 현재 차로에서 가능한 방향으로
            const ks = Object.keys(L.conns); c.plan = ks.includes('s') ? 's' : ks[0]; c.wantLC = false;
          }
        }
      }
      // IDM
      const v = c.v, dv = v - vl;
      const sStar = S0 + Math.max(0, v * TH + v * dv / (2 * Math.sqrt(A_MAX * B_COMF)));
      let a = A_MAX * (1 - (v / Math.max(v0, 0.1)) ** 4 - (sStar / Math.max(gap, 0.1)) ** 2);
      a = clamp(a, -7.5, A_MAX);
      if (gap < 0.4) a = Math.min(a, -6), c.v = Math.min(c.v, 0.5);
      c.v = Math.max(0, c.v + a * dt);
      c.brake = a < -0.6 || (c.v < 0.3 && gap < 8);
      c.aMem = a;
      // 경적: 플레이어가 녹색 신호에 막고 있을 때
      if (isPlayer && c.v < 0.3 && gap < 6) { c.waitT += dt; if (c.waitT > 5 && c.honkT <= 0) { this.events.push({ type: 'honk', x: c.x, z: c.z }); c.honkT = 7; } }
      else c.waitT = Math.max(0, c.waitT - dt);
      c.honkT -= dt;
      // 이동
      c.s += c.v * dt;
      if (c.ghost) {
        c.lat = c.lat * Math.exp(-dt * 0.9) - Math.sign(c.lat) * Math.min(Math.abs(c.lat), 0.45 * dt);
        if (Math.abs(c.lat) < 1.0) { const g = c.ghost.cars, j = g.indexOf(c); if (j >= 0) g.splice(j, 1); c.ghost = null; }
      } else c.lat = c.lat * Math.exp(-dt * 1.2);
      while (c.s > c.path.len) {
        const P = c.path, rest = c.s - P.len;
        const next = P.isLane ? (P.conns[c.plan] || P.conns.s || Object.values(P.conns)[0]) : P.to;
        this.leave(c);
        if (!next) { this.enter(c, P, 0); break; }
        this.enter(c, next, rest); c.lat = 0;
      }
      // 깜빡이
      const Lp = c.path;
      c.blink = 0;
      if (Lp.isLane) {
        if (c.ghost || (c.wantLC && c.lcBlink > 0)) c.blink = Lp.k > (c.ghost ? c.ghost.k : Lp.k) || (c.wantLC && Lp.k === 0) ? 1 : -1;
        else if (Lp.len - c.s < 45 && (c.plan === 'l' || c.plan === 'r')) c.blink = c.plan === 'l' ? -1 : 1;
      } else if (Lp.turn === 'l' || Lp.turn === 'r') c.blink = Lp.turn === 'l' ? -1 : 1;
      // 정체 감지: 너무 오래 멈추면 재배치
      if (c.v < 0.1) c.stopT2 = (c.stopT2 || 0) + dt; else c.stopT2 = 0;
      if (c.stopT2 > 70 && player && Math.hypot(c.x - player.cx, c.z - player.cz) > 140) { this.respawn(c, player); }
      this.place(c);
    }
    this.render(blinkOn);
  }

  respawn(c, player) {
    this.leave(c);
    const lanes = this.world.lanes, r = this.r;
    for (let k = 0; k < 40; k++) {
      const L = lanes[Math.floor(r() * lanes.length)], s = r.range(5, 30);
      const p = L.point(s, 0, this._pp);
      if (Math.hypot(p.x - player.cx, p.z - player.cz) < 150) continue;
      if (L.cars.some(o => o.s < s + o.len + 6)) continue;
      this.enter(c, L, s); c.v = 0; c.stopT2 = 0; c.lat = 0; this.place(c); return;
    }
    this.enter(c, lanes[0], 0);
  }

  place(c) {
    const p = c.path.point(c.s, c.lat, this._pp);
    let h = p.h;
    if (c.ghost && c.v > 0.5) h -= clamp(Math.sign(c.lat) * 0.45 / Math.max(c.v, 2), -0.2, 0.2) * -1;
    c.x = p.x; c.z = p.z; c.h = h;
  }

  render(blinkOn) {
    const M = this._m, Q = this._q, P = this._p, E = this._e, ONE = this._one, SC = this._s, LM = this._lm || (this._lm = new THREE.Matrix4()), col = this._col || (this._col = new THREE.Color());
    const night = U.uNight.value > 0.05, ex = this.eye.x, ez = this.eye.z, F2 = this.farD ** 2, N2 = this.nearD ** 2; let li = 0;
    const draw = c => {
      const d2 = (c.x - ex) ** 2 + (c.z - ez) ** 2; if (d2 > F2) return;
      E.set(0, c.h, 0); Q.setFromEuler(E); P.set(c.x, 0, c.z); M.compose(P, Q, ONE);
      const p = this.pools[c.type], live = c.path !== undefined, l = blinkOn && (c.blink === 2 || c.blink === -1), r = blinkOn && (c.blink === 2 || c.blink === 1);
      const near = p.near && d2 < N2 && p.near.n < p.near.cap, la = live ? lampSet(c.brake, night, l, r) : [0, 0, 0, 0]; (near ? p.near : p.far).put(M, c.col, la); if (near) p.prox.put(M, c.col, la);
      if (c.type > 3 && live) for (let k = 0; k < 4; k++) {
        LM.multiplyMatrices(M, this.lampLocal[c.type][k]); this.lamps.setMatrixAt(li, LM); const rear = k < 2;
        if (k % 2 === 0 ? l : r) col.setRGB(5, 1.9, 0); else if (rear) col.setRGB(c.brake ? 4 : night ? 0.9 : 0.1, 0.05, 0.03); else col.setRGB(night ? 6 : 0, night ? 5.6 : 0, night ? 5 : 0);
        this.lamps.setColorAt(li++, col);
      }
      SC.set(c.wid, 1, c.len); P.y = 0.018; M.compose(P, Q, SC); this.blob.put(M);
    };
    for (const c of this.cars) draw(c); for (const c of this.parkedCars) draw(c);
    for (const p of this.pools) { if (p.near) { p.near.end(); p.prox.end(); } p.far.end(); } this.blob.end();
    this.lamps.count = li; this.lamps.instanceMatrix.needsUpdate = true; this.lamps.instanceColor.needsUpdate = true;
  }

  // 플레이어 차량과 충돌 처리
  collide(veh) {
    const pc = veh.centerPos(this._pc || (this._pc = {})), o = this._co || (this._co = {});
    const out = [];
    for (const c of this.cars) {
      const dx = c.x - pc.x, dz = c.z - pc.z;
      if (dx * dx + dz * dz > 64 + c.len * c.len) continue;
      if (obbObb(pc.x, pc.z, veh.h, veh.S.half.l, veh.S.half.w, c.x, c.z, c.h, c.len / 2, c.wid / 2, o)) {
        // 상대 속도 반영: AI 차량을 정지 장애물로 보고 밀어냄 + AI 속도만큼 충격
        const aiVx = Math.sin(c.h) * c.v, aiVz = Math.cos(c.h) * c.v;
        const imp = veh.resolve(o.nx, o.nz, o.depth, 0.18, { m: 1500 * (c.len > 7 ? 5 : 1), Iz: 2600 * (c.len > 7 ? 14 : 1), x: c.x, z: c.z, vx: aiVx, vz: aiVz, r: 0 });
        if (c.crash <= 0 && (imp > 0.3 || c.v > 1)) { out.push({ car: c, imp }); c.crash = 14; }
        c.v = 0;
      }
    }
    return out;
  }
}
