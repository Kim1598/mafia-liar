// 교통 법규 판정, 도로주행 시험 경로/내비게이션, 주차 판정
import { DIRS, STOP, CG, LANE, SP, N, turnOf } from './world.js';
import { rng } from './util.js';

// [이름, 감점, 실격]
export const RULES = {
  belt: ['안전띠 미착용', 5], hand: ['주차 브레이크 미해제 주행', 5], startSig: ['출발 시 방향지시등 미사용', 5],
  turnSig: ['회전 시 방향지시등 미사용', 5], wrongSig: ['방향지시등 방향 잘못 켬', 3], lcSig: ['진로변경 시 방향지시등 미사용', 5],
  solid: ['진로변경 제한선(백색 실선) 위반', 7], speed: ['제한속도 초과', 10], yellow: ['황색 신호에 무리한 진입', 10],
  stopLine: ['정지선 침범', 5], ror: ['적색 신호 우회전 일시정지 위반', 7], curb: ['연석 접촉', 5], walk: ['보도 침범', 10],
  stall: ['엔진 꺼짐', 5], route: ['지정 경로 이탈', 5], laneTurn: ['회전 차로 위반', 5], hardBrake: ['급제동', 3], uturn: ['유턴 금지 장소 유턴', 10],
  line: ['주차 구획선 접촉', 10],
  crash: ['사고 (충돌)', 0, true], red: ['신호 위반', 0, true], center: ['중앙선 침범', 0, true], wrong: ['역주행', 0, true],
  school: ['어린이 보호구역 속도 위반', 0, true], timeout: ['시간 초과', 0, true],
};
const TURN_KO = { s: '직진', l: '좌회전', r: '우회전', u: '유턴' };
export { TURN_KO };

const facingOf = h => { const fx = Math.sin(h), fz = Math.cos(h); let best = 0, bd = -2; for (let d = 0; d < 4; d++) { const v = fx * DIRS[d][0] + fz * DIRS[d][1]; if (v > bd) { bd = v; best = d; } } return best; };
export { facingOf };

export class Rules {
  constructor(world, mode) {
    this.world = world; this.mode = mode;
    this.score = 100; this.log = []; this.failed = null; this.t = 0; this.cool = {};
    this.loc = {}; this.prevKind = 'off'; this.sigHist = { l: -99, r: -99 };
    this.entry = null; this.lane = -1; this.segKey = ''; this.appr = null;
    this.overT = 0; this.walkT = 0; this.handT = 0; this.moved = false; this.limit = 50 / 3.6; this.road = null; this.school = false; this.slowT = 0; this.onZone = null;
    this.onFlag = null; this.onTurn = null; this.corners = [[2.3, 0.91], [2.3, -0.91], [-2.3, 0.91], [-2.3, -0.91]];
    this.wrongT = 0;
  }

  flag(key, cool = 6) {
    const R = RULES[key]; if (!R || this.failed) return;
    if ((this.cool[key] || -1) > this.t) return;
    this.cool[key] = this.t + (R[2] ? 1e9 : cool);
    const item = { key, name: R[0], pts: R[1], fail: !!R[2], t: this.t };
    this.log.push(item);
    if (this.mode !== 'free') { if (item.fail) this.failed = item; else this.score = Math.max(0, this.score - item.pts); }
    if (this.onFlag) this.onFlag(item);
  }

  // ctl: { sig: -1|0|1, haz, belt }
  update(dt, veh, ctl) {
    const W = this.world, t = (this.t += dt);
    if (ctl.sig === -1) this.sigHist.l = t;
    if (ctl.sig === 1) this.sigHist.r = t;
    const c = veh.centerPos(this._c || (this._c = {})), h = veh.h, fx = Math.sin(h), fz = Math.cos(h);
    const v = veh.vx, kmh = v * 3.6;
    const fd = facingOf(h);
    const front = { x: c.x + fx * 2.3, z: c.z + fz * 2.3 };
    const L = W.locate(c.x, c.z, this.loc);
    const surf = W.surface(c.x, c.z);

    // 출발 시점 점검
    if (!this.moved && Math.abs(v) > 0.8) {
      this.moved = true;
      if (!ctl.belt) this.flag('belt', 1e9);
      if (this.mode === 'test' && t - this.sigHist.l > 6) this.flag('startSig', 1e9);
    }
    if (this.moved && !ctl.belt && Math.abs(kmh) > 10) this.flag('belt', 1e9);
    // 주차 브레이크 채운 채 주행
    if (veh.hand && Math.abs(kmh) > 6) { this.handT += dt; if (this.handT > 1.5) this.flag('hand', 20); } else this.handT = 0;
    // 보도 침범
    if (veh.onCurb >= 2 && surf !== 2) { this.walkT += dt; if (this.walkT > 0.4) this.flag('walk', 8); } else this.walkT = 0;
    // 급제동
    if (veh.axF < -6.8 && kmh > 15) this.flag('hardBrake', 8);

    if (L.kind === 'seg') this.onSeg(dt, veh, L, fd, front, c, ctl);
    else if (L.kind !== 'node') { this.lane = -1; this.appr = null; }
    // 교차로 진입/진출
    if (L.kind === 'node' && this.prevKind !== 'node') {
      const a = this.appr && this.appr.nd === L.node ? this.appr : null;
      this.entry = { nd: L.node, din: fd, t, lane: this.lane, cross: a ? a.cross : null, t30: a ? a.t30 : t - 3 };
    }
    if (L.kind === 'seg' && this.prevKind === 'node' && this.entry) this.exitNode(fd);
    if (L.kind === 'off' && this.prevKind === 'node') this.entry = null;
    this.prevKind = L.kind;

    // 속도
    if (surf === 2) this.limit = 20 / 3.6;
    const lim = this.limit * 3.6;
    if (t < this.slowT) this.overT = 0; // 제한속도가 낮아진 직후에는 줄일 시간을 준다
    else if (this.school && kmh > 31) { this.overT += dt; if (this.overT > 1.0) this.flag(this.mode === 'test' ? 'school' : 'speed', 10); }
    else if (kmh > lim + 2) { this.overT += dt; if (this.overT > 2.0) this.flag('speed', 10); }
    else this.overT = Math.max(0, this.overT - dt);
  }

  onSeg(dt, veh, L, fd, front, c, ctl) {
    const W = this.world, t = this.t;
    const ax = L.axis, perp = ax === 0 ? (fd === 0 || fd === 2) : (fd === 1 || fd === 3);
    if (perp) { this.lane = -1; return; }
    const sgn = ax === 0 ? (fd === 1 ? 1 : -1) : (fd === 0 ? 1 : -1);
    const roadC = ax === 0 ? L.a.z : L.a.x;
    const toB = ax === 0 ? fd === 1 : fd === 2; // 진행 방향 앞쪽 노드가 b인가
    const nd = toB ? L.b : L.a, din = fd;
    const road = toB ? L.a.out[fd] : L.b.out[fd];
    if (road) { if (road.limit < this.limit - 0.5 || (road.school && !this.school)) { this.slowT = t + 3.5; if (road.school && !this.school && this.onZone) this.onZone(); } this.limit = road.limit; this.school = road.school; this.road = road; }
    // 중앙선
    const along = L.along, inLine = along > STOP + 0.5 && along < SP - STOP - 0.5;
    let minC = 99;
    const h = veh.h, cs = Math.cos(h), sn = Math.sin(h);
    for (const [lo, la] of this.corners) {
      // 차량 로컬 (앞 lo, 왼쪽 la) → 월드
      const x = c.x + sn * lo + cs * la, z = c.z + cs * lo - sn * la;
      const cc = sgn * ((ax === 0 ? z : x) - roadC);
      if (cc < minC) minC = cc;
    }
    const centerC = sgn * ((ax === 0 ? c.z : c.x) - roadC);
    if (inLine && Math.abs(veh.vx) > 0.3) {
      if (centerC < -0.4) { this.wrongT += dt; if (this.wrongT > 0.6) this.flag('wrong'); }
      else this.wrongT = 0;
      if (minC < -0.2) this.flag('center');
    }
    // 차로 (중심 기준, 히스테리시스)
    const segKey = `${L.a.id}-${L.b.id}-${fd}`;
    if (segKey !== this.segKey) { this.segKey = segKey; this.lane = -1; }
    let lane = this.lane;
    const div = CG + LANE;
    if (centerC < div - 0.35) lane = 0; else if (centerC > div + 0.35) lane = 1;
    // 정지선까지 거리 (앞범퍼 기준)
    const [dx, dz] = DIRS[din];
    const s = (front.x - nd.x) * dx + (front.z - nd.z) * dz;
    const dist = -(s + STOP);
    if (this.lane >= 0 && lane !== this.lane && centerC > 0) {
      const right = lane > this.lane;
      if (!(this.entry && t - this.entry.tExit < 2.5)) {
        if (t - (right ? this.sigHist.r : this.sigHist.l) > 3.5) this.flag('lcSig', 4);
        if (dist > -2 && dist < 30 && W.sig(nd, din) !== 'N') this.flag('solid', 6);
      }
    }
    this.lane = lane;
    // 접근 추적
    const key = nd.id * 4 + din;
    if (!this.appr || this.appr.key !== key) this.appr = { key, nd, din, prevDist: dist, prevSt: W.sig(nd, din), minV: 99, yellow: null, cross: null, t30: dist < 30 ? t : null, slFlag: false, stopT: 0 };
    const A = this.appr, st = W.sig(nd, din);
    A.dist = dist; A.st = st;
    if (A.t30 === null && dist < 30) A.t30 = t;
    if (dist < 25 && dist > -1) A.minV = Math.min(A.minV, Math.abs(veh.vx));
    if (A.prevSt === 'G' && st === 'Y' && dist > 0) A.yellow = { dist, v: Math.max(veh.vx, 0) };
    if (A.prevDist >= 0 && dist < 0 && veh.vx > 0 && !A.cross) {
      A.cross = { st, minV: A.minV, t };
      if (st === 'Y' && A.yellow) { const v = A.yellow.v; if (A.yellow.dist > v * v / (2 * 4.5) + v * 0.4 + 3) this.flag('yellow', 10); }
    }
    // 정지선을 살짝 넘겨 멈춘 뒤 다시 출발: 교차로 진입 판정은 다시 출발한 순간의 신호로 (넘어 선 것은 정지선 침범으로 따로 처리)
    if (A.cross && dist < 0) {
      if (Math.abs(veh.vx) < 0.2) A.cross.held = true;
      else if (A.cross.held && veh.vx > 0.3) A.cross = { st, minV: 0, t };
    }
    // 적색 신호에 정지선을 넘어 정지
    if (st === 'R' && Math.abs(veh.vx) < 0.2 && dist < -0.5 && dist > -7) { A.stopT += dt; if (A.stopT > 1.0 && !A.slFlag) { A.slFlag = true; this.flag('stopLine', 3); } }
    else A.stopT = 0;
    A.prevDist = dist; A.prevSt = st;
  }

  exitNode(fdOut) {
    const E = this.entry, t = this.t;
    E.tExit = t;
    if (E.done) return; E.done = true;
    const turn = turnOf(E.din, fdOut);
    const nd = E.nd, signaled = !!nd.sig;
    if (turn === 'u') this.flag('uturn', 10);
    if (turn === 'l' || turn === 'r') {
      const side = turn === 'l' ? 'l' : 'r', other = side === 'l' ? 'r' : 'l';
      const since = (E.t30 ?? E.t - 3) - 0.5;
      if (this.sigHist[side] < since) this.flag(this.sigHist[other] >= since ? 'wrongSig' : 'turnSig', 3);
      if (signaled && E.lane >= 0 && ((turn === 'l' && E.lane !== 0) || (turn === 'r' && E.lane !== 1))) this.flag('laneTurn', 5);
    }
    if (E.cross && E.cross.st === 'R') {
      if (turn !== 'r') this.flag('red');
      else if (E.cross.minV > 0.35) this.flag('ror', 5);
    }
    if (this.onTurn) this.onTurn(nd, E.din, fdOut, turn);
  }
}

// ───────── 도로주행 시험 경로 ─────────
export class Course {
  constructor(world, startRoad, seed = 1) {
    this.world = world; this.r = rng(seed);
    this.legs = this.plan(startRoad, 7);
    this.idx = 0; this.done = false; this.said = {};
  }
  // 무작위 후보 중 좌/우회전이 고르게 섞이고 어린이 보호구역을 지나는 경로 선택
  plan(startRoad, K) {
    const W = this.world, r = this.r;
    let best = null, bestScore = -1e9;
    for (let n = 0; n < 300; n++) {
      const legs = []; let road = startRoad; const seen = new Set([road.from.id]); let sc = 0, school = road.school;
      for (let k = 0; k < K; k++) {
        const nd = road.to, din = road.d;
        const opts = [0, 1, 2, 3].filter(d => d !== (din + 2) % 4 && nd.out[d]);
        if (!opts.length) break;
        const dout = opts[Math.floor(r() * opts.length)];
        const turn = turnOf(din, dout);
        legs.push({ nd, din, dout, turn });
        if (seen.has(nd.id)) sc -= 12; seen.add(nd.id);
        if (nd.kind === 'corner') sc -= 3;
        road = nd.out[dout];
        if (road.school) school = true;
      }
      const nl = legs.filter(l => l.turn === 'l').length, nr = legs.filter(l => l.turn === 'r').length;
      sc += Math.min(nl, 3) * 4 + Math.min(nr, 3) * 4 + (school ? 8 : 0) - Math.abs(nl - nr) * 2;
      if (legs.length && legs[legs.length - 1].nd.kind === 'corner') sc -= 5;
      if (sc > bestScore) { bestScore = sc; best = legs; }
    }
    return best;
  }
  get finalRoad() { const l = this.legs[this.legs.length - 1]; return l.nd.out[l.dout]; }
  // 목적지 지점 (마지막 도로 오른쪽 차로)
  get dest() {
    const rd = this.finalRoad, ln = rd.lanes[1], p = ln.point(Math.min(70, ln.len - 20), 0.45, {});
    return [p.x, p.z];
  }
  // 현재 다음 지시
  next() { return this.idx < this.legs.length ? this.legs[this.idx] : null; }

  // 교차로 통과 처리: 경로 이탈이면 다시 계획
  passed(nd, din, dout) {
    const leg = this.next();
    if (leg && leg.nd === nd && leg.dout === dout) { this.idx++; return 'ok'; }
    const rest = this.replan(nd.out[dout], this.finalRoad);
    this.legs = this.legs.slice(0, this.idx).concat(rest);
    return leg ? 'off' : 'over';
  }
  // BFS: 도로(방향 포함) 그래프에서 target 도로까지 (유턴 없음)
  replan(fromRoad, target) {
    if (!fromRoad) return [];
    if (fromRoad === target) return [];
    const W = this.world, prev = new Map(), q = [fromRoad]; prev.set(fromRoad, null);
    while (q.length) {
      const rd = q.shift(); if (rd === target) break;
      const nd = rd.to;
      for (let d = 0; d < 4; d++) {
        if (d === (rd.d + 2) % 4 || !nd.out[d]) continue;
        const nr = nd.out[d]; if (prev.has(nr)) continue;
        prev.set(nr, rd); q.push(nr);
      }
    }
    if (!prev.has(target)) return [];
    const chain = []; for (let rd = target; rd; rd = prev.get(rd)) chain.unshift(rd);
    const legs = [];
    for (let i = 0; i + 1 < chain.length; i++) { const a = chain[i], b = chain[i + 1]; legs.push({ nd: a.to, din: a.d, dout: b.d, turn: turnOf(a.d, b.d) }); }
    void W;
    return legs;
  }
  // 경로 폴리라인 (미니맵용)
  polyline(fromX, fromZ) {
    const pts = [[fromX, fromZ]];
    for (let i = this.idx; i < this.legs.length; i++) pts.push([this.legs[i].nd.x, this.legs[i].nd.z]);
    pts.push(this.dest);
    return pts;
  }
}

// ───────── 주차 판정 ─────────
export function parkCheck(veh, stall) {
  const c = veh.centerPos({}), h = veh.h, cs = Math.cos(h), sn = Math.sin(h);
  const hw = stall.w / 2, hd = stall.d / 2;
  let inside = true, margin = 99;
  for (const [lo, la] of [[2.3, 0.91], [2.3, -0.91], [-2.3, 0.91], [-2.3, -0.91]]) {
    const x = c.x + sn * lo + cs * la, z = c.z + cs * lo - sn * la;
    const ex = Math.abs(x - stall.x), ez = Math.abs(z - stall.z);
    const mx = hw - ex, mz = hd + 0.25 - ez;
    margin = Math.min(margin, mx);
    if (mx < -0.02 || mz < 0) inside = false;
  }
  const ang = Math.abs(Math.sin(h - stall.h));
  return { inside, aligned: ang < Math.sin(7 * Math.PI / 180), angle: Math.asin(Math.min(1, ang)) * 180 / Math.PI, margin, dist: Math.hypot(c.x - stall.x, c.z - stall.z) };
}

// 주행 시작 위치: 지정 도로 바깥 차로 가장자리
export function curbStart(world, road, s = 22) {
  const ln = road.lanes[1], p = ln.point(s, 0.55, {});
  return { x: p.x, z: p.z, h: ln.h };
}
export function pickStartRoad(world, seed) {
  const r = rng(seed);
  const cands = world.roads.filter(rd => !rd.ring && !rd.school && rd.from.kind !== 'corner' && rd.to.kind === 'cross');
  return cands[Math.floor(r() * cands.length)];
}
export { N };
