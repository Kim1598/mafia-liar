// 봇: 팀 작전(공격 진입, 수비 배치, 되찾기)과 한 명씩의 눈·귀·손
import { WEAPONS, OPS, BOT_LEVEL, RULES, GUN, TOSS, gait } from './config.js';
import { MAP, ZONES, BUY_AREA, POSTS, AI, GATES, NW, ND, navH, findPath, clear, ray, blocked, WALLS, wallAt } from './map.js';
import { moveBody, trace, recoil, spreadOf, cone, dirOf, eyeOf } from './combat.js';

const R = Math.random, pick = a => a[0 | R() * a.length], rnd = (a, b) => a + (b - a) * R();
const wrap = a => { while (a > Math.PI) a -= 6.283185; while (a < -Math.PI) a += 6.283185; return a; };
const SITE0 = {
  A: { stage: [[10.5, 33.5], [8, 35], [12.6, 36.5]], stage2: [[31.5, 21.5], [31.2, 24]], plant: [[11.4, 20.6], [9.2, 16.2], [14.4, 16.4], [11, 16]], def: [[20.4, 11.8], [8.2, 11.4], [16.4, 14.8], [5.6, 17.2], [20.8, 23.2], [16.4, 25.6]], hold: [[20.2, 12.4], [6, 18.4], [16.2, 24.6], [8.2, 29.4], [9.4, 12.2]], watch: [[8.2, 28.6], [23, 22], [13, 9]], smoke: [[17, 13.5], [8, 12], [19, 18]], flash: [11, 22] },
  B: { stage: [[60.9, 34.6], [57.3, 35.6], [61.9, 37.2]], stage2: [[43.5, 26], [41, 25]], plant: [[58.8, 16.4], [62.8, 15], [59.4, 19.4], [57.4, 17.2]], def: [[64.8, 14.6], [57.6, 12.9], [53.2, 13], [66.5, 19.8], [52.2, 19.2], [61, 10.6]], hold: [[66.4, 16.4], [53.2, 12.6], [57, 25.4], [58.2, 29.6], [64.4, 12.8]], watch: [[58.4, 28.6], [50, 26], [59, 9]], smoke: [[57, 13], [64, 13], [53, 14]], flash: [60, 21] },
};
const MID0 = { def: [[34.4, 25.4], [37.6, 25.4], [30.7, 25.6], [41.3, 25.6], [31.2, 21.4], [40.8, 22]], watch: [[33.4, 35], [38.6, 35], [36, 31]], look: [36, 14] };
Object.assign(SITE0.A, { c: [11, 18], re: [[14, 7], [24.5, 22]] }); Object.assign(SITE0.B, { c: [60, 18], re: [[58, 9], [46.5, 26]] });
let SITE = SITE0, MID = MID0; const useSites = () => { SITE = AI || SITE0; MID = AI ? AI.M : MID0; }; // 맵마다 봇이 아는 자리가 다르다
const nearSite = p => Math.hypot(p.x - SITE.A.c[0], p.z - SITE.A.c[1]) < Math.hypot(p.x - SITE.B.c[0], p.z - SITE.B.c[1]) ? 'A' : 'B';

/* ---------- 설 자리 고르기 ---------- */
// 위에 적은 자리는 실마리일 뿐이다. 그 둘레와 구역 안의 빈칸을 뽑아 엄폐물 곁이면 점수를 더하고, 동료 자리와 요즘 쓴 자리는 피한다
const cell = (x, z) => { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= NW || j >= ND ? -1 : navH[j * NW + i]; };
const memo = new Map(); // 칸마다 한 번만 잰다: cov 바로 곁이 가려진 방향 수, open 멀리 트인 방향 수, far 그 방향들의 끝
function trait(x, z) { const i = Math.floor(x), j = Math.floor(z), k = MAP + (j * NW + i); let t = memo.get(k); if (t) return t; const y = Math.max(0, navH[j * NW + i]) + 1.05, far = []; let cov = 0; for (let n = 0; n < 12; n++) { const a = n * .5236, u = Math.sin(a), v = Math.cos(a), h = ray(i + .5, y, j + .5, u, 0, v, 24), d = h ? h.t : 24; if (d < 1.35) cov++; else if (d > 9) far.push([i + .5 + u * d, j + .5 + v * d, d]); } t = { cov, open: far.length, far }; if (!WALLS.length) memo.set(k, t); return t; }
// p 둘레 r 안에서 p가 보이는 빈칸 하나 [x, z, 바닥]
function around(p, r) { const y = Math.max(0, cell(p[0], p[1])); for (let n = 0; n < 6; n++) { const a = R() * 6.2832, d = r * Math.sqrt(R()), i = Math.floor(p[0] + Math.cos(a) * d) + .5, j = Math.floor(p[1] + Math.sin(a) * d) + .5, h = cell(i, j); if (h < 0 || Math.abs(h - y) > 1.4 || !clear(p[0], y + 1.35, p[1], i, h + 1.35, j)) continue; const x = i + rnd(-.34, .34), z = j + rnd(-.34, .34); return blocked(x, z, h, 1.75, .4) ? [i, j, h] : [x, z, h]; } return null; }
// 길마다 조금씩 다른 값을 매겨 같은 곳으로 가도 늘 같은 줄로 걷지 않는다
const stray = (s, x, z) => { let n = ((x >> 2) * 374761393 + (z >> 2) * 668265263 + s) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n = ((n ^ (n >>> 16)) >>> 24) / 255; return n * n * 1.5; };
const sees = (x, y, z, q) => clear(x, y + 1.5, z, q[0], Math.max(0, cell(q[0], q[1])) + 1.3, q[1]);

class Brain {
  constructor(p) { this.p = p; this.path = null; this.pi = 0; this.goal = null; this.aimErr = [0, 0]; this.think = R() * .2; this.reset(); }
  reset() { Object.assign(this, { path: null, goal: null, tgt: null, seenAt: 0, last: null, react: 0, burst: 0, pause: 0, strafe: 0, strafeT: 0, stuck: 0, role: '', site: '', lookAt: null, holdT: 0, usedQ: 0, usedE: 0, k: undefined, wait: undefined, wantAct: 0, repath: 0, hearT: 0, spot: null, spotK: '', mv: 0, push: 0, out: 0, lag: 0, plantAt: null, seed: R() * 1e9 | 0, buyAt: 0 }); }
}
export class Bots {
  constructor(sim) { this.sim = sim; this.b = new Map(); this.team = [{}, {}]; this.used = new Map(); }
  add(p) { const b = new Brain(p), S = this.sim, c = S.core; this.b.set(p.id, b); if (!S.roundNo) return; if (S.gun) { b.lane = pick([-1, 0, 1]); if (S.phase === 'buy') b.buyAt = S.time + rnd(.4, 1.6); return; } // 라운드 도중에 자리를 이어받으면 맡을 일을 정해 준다
    if (c && c.st === 'set') { b.site = c.site; b.role = S.isAtt(p) ? 'post' : 'retake'; } else if (S.isAtt(p)) { b.site = this.team[p.team].site || pick(['A', 'B']); b.role = 'main'; } else { b.site = pick(['A', 'B', 'M']); b.role = 'hold'; } if (S.phase === 'buy') b.buyAt = S.time + rnd(.4, 1.6); }
  remove(p) { this.b.delete(p.id); }
  get lv() { return BOT_LEVEL[this.sim.level] || BOT_LEVEL.normal; }
  mates(t) { return this.sim.players.filter(p => p.team === t && p.alive); }

  roundStart() {
    useSites(); const S = this.sim, at = S.att;
    for (const br of this.b.values()) { br.reset(); br.buyAt = S.time + rnd(.6, 5); br.p.vx = br.p.vz = 0; }
    if (S.gun) { for (const t of [0, 1]) { const l = [...this.b.values()].filter(b => b.p.team === t).sort(() => R() - .5), ln = [-1, 0, 1].sort(() => R() - .5); l.forEach((b, i) => { b.lane = R() < .7 ? ln[i % 3] : pick([-1, 0, 1]); b.goT = R() < .4 ? rnd(0, 1) : rnd(1, 8); b.buyAt = S.time + rnd(.3, 2.5); }); } return; }
    const site = R() < .5 ? 'A' : 'B', T = this.team;
    // 공격: 보통 · 몰아치기 · 두 길로 나누기 · 반대쪽을 건드려 속이기 · 천천히. 울림쇠를 든 봇은 늘 본대에 선다 (m 본대, c 가운데 길, l 반대쪽)
    const q = R(), plan = q < .32 ? 'even' : q < .5 ? 'rush' : q < .7 ? 'split' : q < .85 ? 'fake' : 'slow', way = pick({ even: ['mmmcl', 'mmmml', 'mmmmc'], rush: ['mmmmm', 'mmmmc'], split: ['mmccc', 'mmmcc'], fake: ['mmcll', 'mmmll'], slow: ['mmccl', 'mmcll', 'mmmcl'] }[plan]);
    T[at] = { site, plan, exec: plan === 'rush' ? rnd(4, 9) : plan === 'slow' ? rnd(24, 40) : rnd(11, 30), go: false, swap: false }; T[1 - at] = { info: { A: 0, B: 0 }, rot: null, retake: 0 };
    const ab = [...this.b.values()].filter(b => b.p.team === at).sort(() => R() - .5), db = [...this.b.values()].filter(b => b.p.team !== at).sort(() => R() - .5), n = db.length;
    ab.sort((a, b) => (b.p.core ? 1 : 0) - (a.p.core ? 1 : 0)).forEach((b, i) => { const k = ab.length > 2 ? way[i % 5] : 'm'; b.site = site; b.role = k === 'c' ? 'mid' : k === 'l' ? 'lurk' : 'main'; b.out = plan === 'rush' ? 0 : R() < .5 ? 0 : rnd(.3, 3.5); b.lag = k === 'l' ? rnd(1, 8) : k === 'c' ? rnd(0, 3) : rnd(0, 1.8); });
    // 수비: 절반쯤은 고르게, 나머지는 한쪽에 몰거나 가운데를 두껍게. 가끔 한 명은 앞으로 나가 본다
    const split = n >= 5 ? (R() < .5 ? 'ABMAB' : pick(['AAABM', 'ABBBM', 'ABMMA', 'ABMMB', 'AABBB', 'AAABB'])) : n === 4 ? pick(['ABMA', 'ABMB', 'ABMA', 'ABMB', 'ABMM', 'AABB']) : n === 3 ? pick(['ABM', 'ABM', 'ABA', 'ABB']) : n === 2 ? pick(['AB', 'AB', 'MA', 'MB']) : pick(['A', 'B', 'M']);
    db.forEach((b, i) => { b.site = split[i % split.length]; b.role = 'hold'; b.out = R() < .5 ? 0 : rnd(.2, 2); }); if (n && R() < .35) pick(db).push = S.time + 60;
  }
  // 자리 하나: 실마리 list 둘레 near 안이나 한가운데 c 둘레 r 안에서 여럿 뽑아 가장 나은 곳. see(x, y, z)가 참이면 좋은 곳
  place(b, key, list, { c, r = 12, near = 4, see } = {}) {
    const k = MAP + key; let old = this.used.get(k), best = null, bs = -99; if (!old) this.used.set(k, old = []);
    for (let n = 0; n < 9; n++) {
      const a = c && R() < .42 ? c : pick(list), q = around(a, a === c ? r : near); if (!q) continue; const t = trait(q[0], q[1]); let s = R() * 1.2 + Math.min(3, t.cov) * .32 - Math.max(0, t.open - 4) * .1;
      for (const m of this.b.values()) if (m !== b && m.spot && m.p.alive && m.p.team === b.p.team) { const d = Math.hypot(m.spot[0] - q[0], m.spot[1] - q[1]); if (d < 5) s -= (5 - d) * .32; }
      for (let i = 0; i < old.length; i++) { const d = Math.hypot(old[i][0] - q[0], old[i][1] - q[1]); if (d < 2.6) s -= (2.6 - d) * (.6 - i * .035); }
      if (see && see(q[0], q[2], q[1])) s += 1.1; if (s > bs) { bs = s; best = q; }
    }
    best ||= [...pick(list), 0]; old.unshift(best); if (old.length > 14) old.length = 14; return best;
  }
  // 한 번 고른 자리는 stay초쯤 지키다가 같은 구역의 다른 자리로 옮긴다
  keep(b, key, list, o, stay) { const T = this.sim.time; if (!b.spot || b.spotK !== key || T > b.mv) { b.spot = this.place(b, key, list, o); b.spotK = key; b.mv = T + rnd(...stay); } return b.spot; }
  // 울림쇠를 놓을 곳: 구역 안 아무 빈칸이나, 가려진 쪽을 조금 더 좋아한다
  bed(k) { const z = ZONES[k], u = MAP + 'bed' + k; let old = this.used.get(u), best = null, bs = -99; if (!old) this.used.set(u, old = []); for (let n = 0; n < 14; n++) { const x = rnd(z.x0 + .5, z.x1 - .5), v = rnd(z.z0 + .5, z.z1 - .5), h = cell(x, v); if (h < 0 || blocked(x, v, h, 1.75, .4)) continue; let s = R() + Math.min(3, trait(x, v).cov) * .3; old.forEach((o, i) => { const d = Math.hypot(o[0] - x, o[1] - v); if (d < 3) s -= (3 - d) * (.4 - i * .05); }); if (s > bs) { bs = s; best = [x, v]; } } best ||= pick(SITE[k].plant); old.unshift(best); if (old.length > 5) old.length = 5; return best; }
  // 바라볼 곳: 보려는 곳이 보이면 그곳, 아니면 그쪽으로 트인 방향
  gaze(p, c) { if (cell(p.x, p.z) < 0) return c; if (c && sees(p.x, p.y, p.z, c)) return R() < .7 ? c : [c[0] + rnd(-3, 3), c[1] + rnd(-3, 3)]; const f = trait(p.x, p.z).far; if (!f.length) return c; if (!c) return pick(f); const a = Math.atan2(c[0] - p.x, c[1] - p.z); let best = null, bs = -9; for (const q of f) { const s = Math.cos(Math.atan2(q[0] - p.x, q[1] - p.z) - a) + R() * .8 + q[2] * .015; if (s > bs) { bs = s; best = q; } } return best; }
  route(b, g) { const S = this.sim, p = b.p, pen = S.zones.filter(z => z.k === 'ember' ? z.t - S.time > 1 : z.team !== p.team && (z.k === 'frost' || z.k === 'storm')), wl = WALLS.length, s = b.seed, far = Math.hypot(g.x - p.x, g.z - p.z) > 7; b.path = findPath(p.x, p.z, g.x, g.z, far || pen.length || wl ? (x, z) => (far ? stray(s, x, z) : 0) + (pen.some(q => Math.hypot(q.x - x, q.z - z) < q.r + .5) ? 12 : 0) + (wl && wallAt(x + .5, 1 + Math.max(0, cell(x + .5, z + .5)), z + .5, .5) ? 40 : 0) : null); b.pi = 0; }
  planted() { const S = this.sim, c = S.core; for (const b of this.b.values()) { b.path = null; b.goal = null; b.site = c.site; b.role = S.isAtt(b.p) ? 'post' : 'retake'; b.spot = null; } this.team[1 - S.att].retake = S.time + rnd(4, 11); }
  noise(src, range, kind) { const S = this.sim; if (kind === 'step' && src.mist > S.time) return; for (const b of this.b.values()) { const p = b.p; if (!p.alive || p.team === src.team) continue; const d = Math.hypot(p.x - src.x, p.z - src.z), hr = Math.min(range, kind === 'shot' ? range : this.lv.hear); if (d < hr) { if (!b.tgt) { b.last = { x: src.x + rnd(-1, 1) * d * .08, y: src.y, z: src.z + rnd(-1, 1) * d * .08, t: S.time, snd: 1 }; } if (kind === 'shot' && d < 30) this.report(p.team, src, .6); } } }
  intel(team, foe) { this.report(team, foe, 1.2); for (const b of this.b.values()) if (b.p.team === team && b.p.alive && !b.tgt && Math.hypot(b.p.x - foe.x, b.p.z - foe.z) < 26) b.last = { x: foe.x, y: foe.y, z: foe.z, t: this.sim.time }; }
  report(team, foe, w) { const S = this.sim; if (S.gun || team === S.att) return; const t = this.team[team]; if (!t.info) return; if (AI) { const k = nearSite(foe); if (Math.hypot(foe.x - SITE[k].c[0], foe.z - SITE[k].c[1]) < 20) t.info[k] += w; } else if (foe.x < 27 && foe.z < 44) t.info.A += w; else if (foe.x > 48 && foe.z < 44) t.info.B += w; }
  hurt(v, by) { const b = this.b.get(v.id); if (b && !b.tgt) { b.last = { x: by.x, y: by.y, z: by.z, t: this.sim.time, hot: 1 }; b.alert = this.sim.time + 1.5; } }

  buyNow() { for (const b of this.b.values()) if (b.buyAt) { b.buyAt = 0; this.buy(b); } }
  // 사람이 부르면 봇 동료가 따른다
  order(p, k) { const S = this.sim, t = this.team[p.team]; for (const b of this.b.values()) { if (b.p.team !== p.team || !b.p.alive) continue; if (k === 'A' || k === 'B') { b.site = k; b.spot = null; b.path = null; b.goal = null; b.plantAt = null; b.repath = 0; } } if ((k === 'A' || k === 'B') && S.isAtt(p)) { t.site = k; t.swap = true; } if (k === 'go' && S.isAtt(p)) { t.go = true; t.goT = S.time; for (const b of this.b.values()) if (b.p.team === p.team) { b.path = null; b.goal = null; b.repath = 0; } } }
  buy(b) {
    const S = this.sim, p = b.p, B = (k, id) => S.buy(p, k, id); if (S.gun) { B('w', pick(['swell', 'swell', 'dawn', 'dawn', 'rapids', 'ripple', 'gravel', 'beacon'])); return; } const c = p.credits, first = S.roundNo === 1 || S.roundNo === S.half + 1;
    if (first) { if (R() < .5) B('a', 'light'); else if (R() < .3) B('w', 'bolt'); B('s', 'q'); B('s', 'e'); return; }
    if (!p.prim) {
      if (c >= 5600 && R() < .3) B('w', 'beacon'); else if (c >= 3300) B('w', R() < .55 ? 'swell' : 'dawn'); else if (c >= 2500 && R() < .6) B('w', R() < .5 ? 'rapids' : 'ripple'); else if (c >= 1900 && S.loss[p.team] < 2) B('w', R() < .7 ? 'ripple' : 'gravel'); else if (c >= 1200 && c < 1900 && R() < .5) B('w', 'bolt');
    }
    if (p.credits >= 1000 && p.prim) B('a', 'heavy'); else if (p.credits >= 400 && (p.prim || R() < .5)) B('a', 'light'); for (const k of ['q', 'e', 'q']) if (p.credits >= 300) B('s', k);
  }

  step(dt) {
    { const k = WALLS.map(q => q.id).join(); if (k !== this.wk) { this.wk = k; for (const b of this.b.values()) { b.path = null; b.repath = 0; } } } // 쇠벽이 서거나 무너지면 길을 다시 찾는다
    this.turn = null; for (const b of this.b.values()) if (b.due && b.p.alive && (!this.turn || b.due < this.turn.due)) this.turn = b; // 길찾기는 한 걸음에 한 사람만, 먼저 기다린 사람부터
    if (GATES) { const k = GATES.map(s => s.y0 >= 1.9 ? 1 : 0).join(''); if (k !== this.gk) { this.gk = k; for (const b of this.b.values()) { b.path = null; b.repath = 0; } } } // 수문이 움직이면 길을 다시 찾는다
    for (const b of this.b.values()) if (b.p.alive) try { this.one(b, dt); } catch (e) { if (!this.er) { this.er = 1; console.error(e); } }
  } // 봇 하나가 헷갈려도 경기는 이어진다
  one(b, dt) {
    const S = this.sim, p = b.p, T = S.time, lv = this.lv; const o = { crouch: false, walk: false, jump: false, mul: (WEAPONS[p.cur].speed || 1) * (S.gun ? 1 : gait(p.op, p.slow > T, p.mist > T, p.hide > T)) }; if (p.ice > T) { p.vx = p.vz = 0; moveBody(p, 0, 0, o, dt); return; }
    if (S.phase === 'buy') { if (b.buyAt && T > b.buyAt) { b.buyAt = 0; this.buy(b); } o.area = BUY_AREA[S.isAtt(p) ? 0 : 1]; if (!b.goal) this.decide(b); }
    b.think -= dt; if (b.think <= 0) { b.think = .1 + R() * .05; this.look(b); } if (b === this.turn) { b.due = 0; this.decide(b); }
    let mx = 0, mz = 0, wantYaw = p.yaw, wantPitch = 0, fire = false; const t = b.tgt && b.tgt.alive ? b.tgt : null, blind = p.blind > T;
    if (p.act) { if (t && T - b.seenAt < .3 && p.act === 'plant' && p.prog < RULES.plant * .6) p.act = null; if (t && p.act === 'defuse' && RULES.defuse - p.prog > 1.6 && p.prog !== RULES.defuse / 2) p.act = null; }
    if (t && !blind) {
      const w = WEAPONS[p.cur], d = Math.hypot(t.x - p.x, t.z - p.z), ey = eyeOf(p);
      const hy = t.y + (b.head ? 1.6 - .42 * t.cr : 1.18 - .34 * t.cr); const lead = .05; let ax = t.x + t.vx * lead - p.x, az = t.z + t.vz * lead - p.z;
      const s = Math.exp(-lv.settle * Math.max(.4, Math.min(1, 24 / d)) * dt); b.aimErr[0] = b.aimErr[0] * s + (R() - .5) * lv.err * .35 * Math.sqrt(dt * 30) * .5; b.aimErr[1] = b.aimErr[1] * s + (R() - .5) * lv.err * .2 * Math.sqrt(dt * 30) * .5;
      wantYaw = Math.atan2(-ax, -az) + b.aimErr[0]; wantPitch = Math.atan2(hy - ey, Math.hypot(ax, az)) + b.aimErr[1];
      const off = Math.hypot(wrap(wantYaw - p.yaw), wantPitch - p.pitch); fire = T > b.react && off < .035 + .35 / Math.max(3, d);
      // 멈춰 쏘고, 쉬는 틈에 옆으로 움직인다
      if (T > b.strafeT) { b.strafe = b.strafe ? 0 : (R() < .75 ? pick([-1, 1]) : 0); b.strafeT = T + (b.strafe ? rnd(.22, .5) : rnd(.45, 1)); b.duck = R() < .22; }
      const firing = b.burst > 0 && fire; if (!firing || w.kind === 'smg') { const c = Math.cos(p.yaw), q = Math.sin(p.yaw); mx = c * b.strafe; mz = -q * b.strafe; }
      if (w.kind === 'shotgun' && d > 9 || p.cur === 'hook') { mx = ax / d; mz = az / d; } o.crouch = b.duck && d > 9 && w.kind !== 'smg'; p.ads = w.kind === 'sniper' || (d > 24 && w.kind === 'rifle');
      if (p.reload && d < 25) { const c = this.coverDir(p, t); mx = c[0]; mz = c[1]; o.crouch = false; }
    } else {
      p.ads = false; b.aimErr[0] = (R() - .5) * lv.err * 2; b.aimErr[1] = (R() - .5) * lv.err;
      const v = this.travel(b, dt, o); mx = v[0]; mz = v[1]; wantYaw = v[2]; wantPitch = v[3] || 0;
      const a = p.ammo[p.cur], w = WEAPONS[p.cur]; if (a && !p.reload && (a[0] < w.mag * .5 && T - b.seenAt > 2.2 || a[0] === 0)) S.reload(p); if (a && a[0] === 0 && a[1] === 0 && p.cur !== p.sec) p.cur = p.sec;
      const q = WALLS.length && Math.hypot(mx, mz) > .5 && b.stuck > .25 && wallAt(p.x + mx * .8, p.y + 1, p.z + mz * .8, .3); if (q) { wantYaw = Math.atan2(-mx, -mz); wantPitch = 0; fire = Math.abs(wrap(wantYaw - p.yaw)) < .3; b.path = null; } // 쇠벽에 막히면 부순다
      if (p.prim && p.cur !== p.prim && p.ammo[p.prim] && p.ammo[p.prim][0] + p.ammo[p.prim][1] > 0 && T - b.seenAt > 1.5) p.cur = p.prim;
    }
    if (blind) { fire = false; mx *= .4; mz *= .4; if (R() < dt * 1.2 && t) fire = true; }
    const k = 1 - Math.exp(-lv.turn * dt * (t ? 1 : .8)); p.yaw = wrap(p.yaw + wrap(wantYaw - p.yaw) * k); p.pitch += (wantPitch - p.pitch) * k;
    if (p.act || p.root > T) { mx = mz = 0; o.jump = false; b.stuck = 0; }
    // 미끄러지기: 싸우며 옆으로 피하거나, 적을 본 지 얼마 안 됐을 때 앞이 트여 있으면
    if (p.slT > 0) { o.crouch = true; o.walk = false; }
    else if (T > (b.slN || 0)) { const l = Math.hypot(mx, mz), [q0, q1] = S.level === 'hard' ? [2.5, 6] : S.level === 'easy' ? [8, 16] : [4, 10]; if (!b.slN) b.slN = T + rnd(q0, q1); else if (l > .9 && p.ground && !o.walk && !o.crouch && !p.act && !(p.root > T) && !p.ads && S.phase === 'live' && (t ? Math.hypot(t.x - p.x, t.z - p.z) > 5 : T - b.seenAt < 5 || S.gun) && Math.hypot(p.vx, p.vz) > 4.4 && clear(p.x, p.y + .6, p.z, p.x + mx / l * 4.6, p.y + .6, p.z + mz / l * 4.6)) { o.slide = o.crouch = true; b.slN = T + rnd(q0, q1); } }
    p.crouch = o.crouch; p.walk = o.walk; moveBody(p, mx, mz, o, dt);
    p.heat = Math.max(0, p.heat - dt * (T - (p.shotAt || 0) > .16 ? 14 : 0));
    if (fire && !p.act && S.phase !== 'buy') this.shoot(b); else if (!fire) b.burst = 0;
    if (!S.gun) this.skills(b, t);
  }
  coverDir(p, t) { let best = [0, 0], bs = -1e9; for (let i = 0; i < 8; i++) { const a = i * .7854, x = Math.cos(a), z = Math.sin(a), nx = p.x + x * 3, nz = p.z + z * 3; if (!clear(p.x, p.y + .7, p.z, nx, p.y + .7, nz)) continue; const s = (clear(nx, p.y + 1.4, nz, t.x, t.y + 1.4, t.z) ? 0 : 5) - (x * (t.x - p.x) + z * (t.z - p.z)) * .1; if (s > bs) { bs = s; best = [x, z]; } } return best; }
  look(b) {
    const S = this.sim, p = b.p, T = S.time, lv = this.lv; if (p.blind > T) return; const ey = eyeOf(p), f = dirOf(p.yaw, 0); let best = null, bd = 1e9;
    for (const q of S.decoys.length ? S.players.concat(S.decoys) : S.players) { if (!q.alive || q.team === p.team || (q.hide > T && !(q.reveal > T) && Math.hypot(q.x - p.x, q.z - p.z) > 2.2) || q.ice > T + .3 || (q.decoy && this.wise(b, q))) continue; const ax = q.x - p.x, az = q.z - p.z, d = Math.hypot(ax, az); if (d > 75) continue; const dot = (ax * f[0] + az * f[2]) / (d || 1); if (dot < (b.tgt === q ? -.2 : d < 5 ? .1 : .34)) continue; if (!S.sees(p.x, ey, p.z, q.x, q.y + 1.5 - .42 * q.cr, q.z) && !S.sees(p.x, ey, p.z, q.x, q.y + .9 - .2 * q.cr, q.z)) continue; const s = d - (b.tgt === q ? 6 : 0); if (s < bd) { bd = s; best = q; } }
    if (best) { if (b.tgt !== best) { const warm = b.last && T - b.last.t < 2.5 && Math.hypot(b.last.x - best.x, b.last.z - best.z) < 6; b.react = T + rnd(...lv.react) * (1 + .7 * Math.max(0, Math.min(1, (bd - 18) / 28))) * (warm ? .62 : 1) * (T < (b.alert || 0) ? .75 : 1); b.head = R() < lv.head; const e = lv.err * (1 + Math.min(1.5, 14 / Math.max(4, Math.hypot(best.x - p.x, best.z - p.z)))); b.aimErr = [(R() - .5) * 2 * e, (R() - .5) * e]; } b.tgt = best; b.seenAt = T; b.last = { x: best.x, y: best.y, z: best.z, t: T, eye: 1 }; this.report(p.team, best, .25); for (const o of this.b.values()) if (o.p.team === p.team && o !== b && !o.tgt && o.p.alive && Math.hypot(o.p.x - p.x, o.p.z - p.z) < 16 && !(o.last && T - o.last.t < 1)) o.last = { ...b.last }; }
    else if (b.tgt && T - b.seenAt > .35) { b.tgt = null; b.chase = T + rnd(.8, 2.4); }
    if ((!b.goal || T > b.repath) && !b.due) b.due = T + R() * .05;
  }
  // 허깨비를 알아보는가: 만날 때마다 한 번 정한다
  wise(b, d) { const m = b.know ||= new Map(); let v = m.get(d.id); if (v === undefined) m.set(d.id, v = R() < { easy: .1, normal: .3, hard: .5 }[this.sim.level]); return v; }
  shoot(b) {
    const S = this.sim, p = b.p, T = S.time, w = WEAPONS[p.cur]; if (T < p.next || p.reload) return; const a = p.ammo[p.cur]; if (w.kind !== 'melee') { if (!a) return; if (a[0] <= 0) { if (a[1] > 0) { if (p.sec !== p.cur && p.ammo[p.sec] && p.ammo[p.sec][0] > 0 && b.tgt && Math.hypot(b.tgt.x - p.x, b.tgt.z - p.z) < 16 && R() < .5) { p.cur = p.sec; p.next = T + .45; } else S.reload(p); } return; } }
    const v = Math.hypot(p.vx, p.vz); if (v > 2.2 && w.kind !== 'smg' && w.kind !== 'shotgun' && w.kind !== 'melee') { p.vx *= .55; p.vz *= .55; return; }
    if (b.burst <= 0) { if (T < b.pause) return; const lv = this.lv; b.burst = w.auto ? Math.round(rnd(...lv.burst) + (b.tgt && Math.hypot(b.tgt.x - p.x, b.tgt.z - p.z) < 9 ? 5 : 0)) : 2; } b.burst--; if (b.burst <= 0) b.pause = T + (w.auto ? rnd(.16, .36) : rnd(.05, .14));
    const n = w.pellets || (w.burst || 1), o = [p.x, eyeOf(p), p.z], h = [], ends = []; const rc = recoil(w, p.heat), comp = .72 + (this.sim.level === 'hard' ? .18 : 0);
    for (let i = 0; i < n; i++) { const d0 = dirOf(p.yaw + rc.y * (1 - comp), p.pitch + rc.p * (1 - comp)), d = cone(...d0, spreadOf(w, p)), r = trace(S.decoys.length ? S.players.concat(S.decoys) : S.players, p, ...o, ...d, w, w.range || 120); if (r.p) h.push([r.p.id, r.part, r.d, r.mul]); ends.push([+r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2)]); if (w.burst) { p.heat++; if (a) a[0] = Math.max(1, a[0] - (i ? 1 : 0)); } }
    p.next = T + 1 / w.rate; p.heat = Math.min(14, p.heat + 1); S.fire(p, { o, r: ends, h });
  }

  /* ---------- 어디로 갈까 ---------- */
  // 총싸움: 맡은 길로 나가 잠깐 노리다가 밀고 들어간다. 본 적이 있으면 그리로, 오래 끌면 찾아 나선다
  hunt(b) {
    const S = this.sim, p = b.p, T = S.time; b.repath = T + rnd(.7, 1.2); if (S.phase === 'buy') return; const el = GUN.round - (S.until - T), sg = p.team ? -1 : 1, foes = this.mates(1 - p.team); let g = null;
    if (b.last && !b.tgt && T - b.last.t < 5 && (b.last.eye || b.last.hot || R() < .5)) g = { x: b.last.x, z: b.last.z, run: 1 };
    else if (el > 28 && foes.length) { const f = foes.sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z))[0]; g = { x: f.x + rnd(-3, 3), z: f.z + rnd(-3, 3), run: 1 }; }
    else { // 맡은 길의 점들을 차례로 밟되, 점은 둘레만 정해 준다. 머무는 때와 다음 걸음, 갈아타는 길도 그때그때 다르다
      const at = AI ? S.isAtt(p) : !p.team, L = AI ? AI.lanes[b.lane + 1] : POSTS[b.lane + 1], n = L.length; if (b.k === undefined || el < .5) { b.k = b.goT < 1 ? 1 : 0; b.spot = null; b.wait = undefined; }
      const pt = i => { const q = L[AI && !at ? n - 1 - i : i]; return AI ? q : [36 + sg * q[0], 32 + sg * q[1]]; }, k = Math.min(b.k, n - 1); b.spot ||= this.place(b, 'lane' + at + b.lane + k, [pt(k)], { near: 4.4 });
      if (Math.hypot(p.x - b.spot[0], p.z - b.spot[1]) < 1.1) { b.wait ??= T + (b.k ? (R() < .16 ? rnd(2.5, 6) : rnd(.3, 2.4)) : b.goT || 1); if (T > b.wait) { const r = R(); b.wait = undefined; b.spot = null; b.k += r < .22 ? 2 : r < .32 && b.k > 1 ? 0 : 1; if (R() < .2) b.lane = b.lane ? 0 : pick([-1, 1]); if (b.k >= n) { b.k = 1 + (R() * 2 | 0); b.lane = pick([-1, 0, 1]); } } }
      const q = b.spot || pt(k), v = AI ? pt(Math.min(n - 1, k + 1)) : [36 + sg * L[k][2], 32 + sg * L[k][3]]; g = { x: q[0], z: q[1], hold: 1, run: 1, look: v };
    }
    const same = b.goal && Math.hypot(b.goal.x - g.x, b.goal.z - g.z) < .7; b.goal = g; if (!same || !b.path) { if (!same && R() < .5) b.seed = R() * 1e9 | 0; this.route(b, g); }
  }
  decide(b) {
    if (this.sim.gun) return this.hunt(b); const S = this.sim, p = b.p, T = S.time, me = this.team[p.team], left = S.until - T, el = RULES.round - left; b.repath = T + rnd(.8, 1.4); let g = null;
    const G = (x, z, o = {}) => ({ x, z, ...o });
    if (S.isAtt(p)) {
      const st = SITE[b.site || me.site] || SITE.A;
      if (S.core.st === 'drop' && !p.core) { const near = this.mates(p.team).filter(q => q.bot).sort((a, c) => Math.hypot(a.x - S.core.x, a.z - S.core.z) - Math.hypot(c.x - S.core.x, c.z - S.core.z))[0]; if (near === p) g = G(S.core.x, S.core.z, { run: 1 }); }
      if (!g && S.core.st === 'set') { const c = S.core, q = this.keep(b, 'post' + c.site, st.hold, { c: [c.x, c.z], r: 14, near: 3.6, see: (x, y, z) => clear(x, y + 1.4, z, c.x, c.y + .8, c.z) }, [9, 26]); g = G(q[0], q[1], { hold: 1, look: [c.x, c.z], watch: st.watch }); }
      if (!g) {
        if (S.phase === 'live' && !me.go) { const bots = this.mates(p.team).filter(q => q.bot && this.b.get(q.id).role === 'main'), ready = bots.filter(q => { const g = this.b.get(q.id).goal; return g && g.stg && Math.hypot(q.x - g.x, q.z - g.z) < 5; }).length; if (el > me.exec && (ready >= Math.min(2, bots.length) || me.plan === 'rush') || el > 46 || this.mates(1 - p.team).length <= 2 && el > 15) { me.go = true; me.goT = T; } if (!me.swap && el > 14 && el < 30 && this.mates(p.team).length < this.mates(1 - p.team).length && R() < .04) { me.swap = true; me.site = me.site === 'A' ? 'B' : 'A'; for (const q of this.b.values()) if (q.p.team === p.team) { q.site = me.site; q.spot = q.path = q.goal = null; } } }
        const human = this.mates(p.team).find(q => !q.bot && q.core);
        if (human && me.go) { const s = AI ? nearSite(human) : human.x < 34 ? 'A' : human.x > 46 ? 'B' : me.site; if (Math.hypot(human.x - SITE[s].c[0], human.z - SITE[s].c[1]) < 22) b.site = s; }
        const go = me.go && T > (me.goT || 0) + (p.core ? 0 : b.lag), wait = (key, l, look) => { const q = this.keep(b, key, l, { near: 3.4 }, [7, 18]); return G(q[0], q[1], { hold: 1, stg: 1, look }); }, home = () => wait('stage' + b.site, SITE[b.site].stage, SITE[b.site].flash);
        if (go || p.core && left < 34) {
          if (p.core) { if (!b.plantAt || b.plantK !== b.site) { b.plantAt = this.bed(b.site); b.plantK = b.site; } g = T - (me.goT || 0) < 2.2 && this.mates(p.team).length > 1 ? home() : G(b.plantAt[0], b.plantAt[1], { plant: 1, run: 1 }); }
          else { const s = SITE[b.site], q = this.keep(b, 'in' + b.site, [...s.plant, ...s.def], { c: s.c, r: 10 }, [8, 20]); g = G(q[0], q[1], { run: 1, hold: 1, watch: s.watch }); }
        } else if (S.phase === 'live' && el < b.out) g = null; // 모두 한꺼번에 나서지 않는다
        else { const o = b.site === 'A' ? 'B' : 'A'; g = b.role === 'mid' ? wait('mid' + b.site, st.stage2, MID.look) : b.role === 'lurk' ? wait('stage' + o, SITE[o].stage, SITE[o].flash) : home(); }
      }
    } else {
      if (S.core.st === 'set') {
        const c = S.core, mates = this.mates(p.team), d = Math.hypot(p.x - c.x, p.z - c.z), someone = S.players.some(q => q.alive && q.team === p.team && q.act === 'defuse' && q !== p), closest = mates.filter(q => q.bot).sort((a, e) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(e.x - c.x, e.z - c.z))[0] === p, need = c.t - T;
        if (need < 5 && d > 6 && this.mates(1 - p.team).length === 0) g = null;
        const s = SITE[c.site]; if (T < (me.retake || 0) && d > 13) { const q = this.keep(b, 're' + c.site, s.re, { near: 4.6 }, [20, 30]); g = G(q[0], q[1], { hold: 1, re: 1, look: [c.x, c.z] }); }
        else if (!someone && closest) g = G(c.x + .6, c.z + .4, { defuse: 1, run: 1 }); else { const q = this.keep(b, 'cov' + c.site, s.def, { c: [c.x, c.z], r: 13, see: (x, y, z) => clear(x, y + 1.4, z, c.x, c.y + .9, c.z) }, [8, 18]); g = G(q[0], q[1], { hold: 1, run: 1, look: [c.x, c.z], watch: s.watch }); }
      } else {
        const i = me.info || { A: 0, B: 0 }; i.A *= .97; i.B *= .97; const hot = i.A > i.B + 3 ? 'A' : i.B > i.A + 3 ? 'B' : null;
        if (hot && hot !== b.site) { const there = [...this.b.values()].filter(q => q.p.team === p.team && q.p.alive && q.site === hot).length, stay = [...this.b.values()].filter(q => q.p.team === p.team && q.p.alive && q.site === b.site).length; if (there < 4 && (stay > 1 || i[hot] > 9 || b.site === 'M')) { b.site = hot; b.spot = null; b.push = 0; } }
        const l = b.site === 'M' ? MID : SITE[b.site]; if (S.phase === 'live') { if (b.push > T + 20) b.push = T + rnd(6, 11); else if (b.spot && T > b.mv && el < 70 && R() < .16) b.push = T + rnd(5, 9); } // 앞으로 나가 보고 돌아온다
        const f = b.push > T && b.push < T + 20, q = f ? this.keep(b, 'push' + b.site, l.watch, { near: 3 }, [5, 9]) : this.keep(b, 'def' + b.site, l.def, { c: l.c || (l.c = [0, 1].map(i => l.def.reduce((s, q) => s + q[i], 0) / l.def.length)), r: 12, see: (x, y, z) => l.watch.some(w => sees(x, y, z, w)) }, [9, 26]);
        g = S.phase === 'live' && el < b.out ? null : G(q[0], q[1], { hold: 1, watch: l.watch, look: l.look });
      }
    }
    if (b.last && !b.tgt && T - b.last.t < 4 && b.last.eye && T < (b.chase || 0) && !(g && (g.plant || g.defuse)) && R() < .4 && this.mates(p.team).length >= this.mates(1 - p.team).length) g = G(b.last.x, b.last.z, { run: 1 });
    if (S.phase === 'buy') g = null; if (!g) { if (S.phase !== 'buy') { b.goal = null; b.path = null; } return; }
    const same = b.goal && Math.hypot(b.goal.x - g.x, b.goal.z - g.z) < .7; b.goal = g; if (!same || !b.path) { if (!same && R() < .5) b.seed = R() * 1e9 | 0; this.route(b, g); }
  }
  travel(b, dt, o) {
    const S = this.sim, p = b.p, T = S.time, g = b.goal; let mx = 0, mz = 0, yaw = p.yaw, pit = 0; const recent = b.last && T - b.last.t < (b.last.snd ? 1.6 : 2.6) ? b.last : null; let arrived = true;
    if (g && b.path && b.pi < b.path.length) {
      let q = b.path[b.pi], d = Math.hypot(q[0] - p.x, q[1] - p.z); while (d < .55 && b.pi < b.path.length - 1) { b.pi++; q = b.path[b.pi]; d = Math.hypot(q[0] - p.x, q[1] - p.z); } arrived = b.pi >= b.path.length - 1 && d < .5;
      if (!arrived) { mx = (q[0] - p.x) / d; mz = (q[1] - p.z) / d; yaw = Math.atan2(-mx, -mz); const n = b.path[b.pi + 1]; if (n && d < 3.5) yaw = Math.atan2(-(n[0] - p.x), -(n[1] - p.z)); else if (d > 8 && Math.sin(T * 1.7 + p.id.length + b.pi) > .8) yaw += .5 * Math.sin(T * 3);
        if (Math.hypot(p.vx, p.vz) < .7 && S.phase === 'live') { b.stuck += dt; if (b.stuck > .45) { o.jump = b.stuck > .9; const s = Math.sin(T * 5 + p.x) > 0 ? 1 : -1; const ox = mx; mx = mx * .3 - mz * s; mz = mz * .3 + ox * s; } if (b.stuck > 1.6) { b.path = null; b.stuck = 0; b.repath = 0; } } else b.stuck = Math.max(0, b.stuck - dt * 2);
        for (const m of S.players) if (m !== p && m.alive) { const ax = p.x - m.x, az = p.z - m.z, l = Math.hypot(ax, az); if (l < .9 && l > .01) { mx += ax / l * .7; mz += az / l * .7; } }
        const foe = this.mates(1 - p.team).some(q => Math.hypot(q.x - p.x, q.z - p.z) < 16); o.walk = !g.run && foe && S.level !== 'easy' && !S.isAtt(p); }
    }
    if (arrived && g) {
      if (g.plant && p.core) S.beginAct(p); if (g.defuse) S.beginAct(p); const w = g.watch || null;
      if (g.hold) { if (!b.lookAt || T > b.holdT) { b.holdT = T + rnd(1.2, 3.8); const c = this.gaze(p, w && R() < .75 ? pick(w) : g.look || (w && pick(w))); if (c) b.lookAt = c; if (R() < .25) b.sq = R() < .6; } if (b.lookAt) { yaw = Math.atan2(-(b.lookAt[0] - p.x), -(b.lookAt[1] - p.z)); pit = 0; } if (b.sq && !recent) o.crouch = true; }
    }
    if (recent && (arrived || recent.hot || Math.hypot(recent.x - p.x, recent.z - p.z) < 14)) { yaw = Math.atan2(-(recent.x - p.x), -(recent.z - p.z)); pit = Math.atan2(recent.y - p.y, Math.hypot(recent.x - p.x, recent.z - p.z)) * .7; }
    return [mx, mz, yaw, pit];
  }

  /* ---------- 스킬 쓰기 ---------- */
  toss(p, x, z, type) { const [v, up] = TOSS[type], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, a = Math.min(.9, Math.max(-.3, d * 13 / (2 * v * v) - up / v * .55)); return [dx / d * Math.cos(a), Math.sin(a), dz / d * Math.cos(a)]; }
  skills(b, t) {
    const S = this.sim, p = b.p, T = S.time; if (S.phase !== 'live' || p.act || p.ice > T || p.blind > T || T < (b.skT || 0)) return; b.skT = T + .35 + R() * .3; const me = this.team[p.team], at = S.isAtt(p), sk = p.sk, ult = p.ult >= OPS[p.op].x.pts, d = t ? Math.hypot(t.x - p.x, t.z - p.z) : 99, C = S.core, set = C.st === 'set';
    const site = SITE[set ? C.site : at ? b.site : b.site === 'M' ? (me.info.A > me.info.B ? 'A' : 'B') : b.site] || SITE.A, F = site.flash, use = (k, dir, c) => { S.cast(p, k, dir, c); b.skT = T + 1.4; }, to = (x, z, up = 0, o = 0) => dirOf(Math.atan2(-(x - p.x), -(z - p.z)) + o, up), lob = (k, type, x, z) => use(k, this.toss(p, x, z, type));
    const push = at ? me.go && !set && T - (me.goT || 0) < 14 : set, near = Math.hypot(p.x - F[0], p.z - F[1]) < 24, go = push && near, h = b.last && T - b.last.t < 1.6 && !t ? b.last : null, hd = h ? Math.hypot(h.x - p.x, h.z - p.z) : 99, still = b.goal && b.goal.hold && b.path && b.pi >= b.path.length - 1, post = at && set && Math.hypot(p.x - C.x, p.z - C.z) < 7, hot = h ? [h.x, h.z] : F, mates = this.mates(p.team).filter(m => m !== p && Math.hypot(m.x - p.x, m.z - p.z) < 7);
    switch (p.op) {
      case 'haena':
        if (sk.q > 0 && go && R() < .5) { const s = pick(site.smoke).map(v => v + rnd(-1.3, 1.3)); if (Math.hypot(s[0] - p.x, s[1] - p.z) > 7) lob('q', 'fog', s[0], s[1]); }
        else if (sk.q > 0 && S.zones.some(z => z.k === 'ember' && z.team !== p.team && z.t - T > 2 && Math.hypot(z.x - p.x, z.z - p.z) < 12) && R() < .4) { const z = S.zones.find(z => z.k === 'ember' && z.team !== p.team && Math.hypot(z.x - p.x, z.z - p.z) < 12); if (z) lob('q', 'fog', z.x, z.z); }
        else if (sk.q > 0 && !at && h && hd > 9 && hd < 22 && R() < .25) lob('q', 'fog', h.x, h.z); else if (sk.e > 0 && go && R() < .3) use('e', to(F[0], F[1], 0, .12)); else if (ult && (go || post && h) && R() < .4) use('x', post ? to(...hot, -.3) : to(F[0], F[1], -.08)); break;
      case 'doyun':
        if (sk.q > 0 && !t && (go && R() < .5 || h && hd > 5 && hd < 18 && R() < .4)) { const c = R() < .5 ? -1 : 1; use('q', to(...hot, .1, c < 0 ? -.3 : .3), c); }
        else if (sk.e > 0 && h && hd > 7 && hd < 20 && R() < .4) lob('e', 'ember', h.x, h.z); else if (sk.e > 0 && set && !t && at && S.players.some(q => q.act === 'defuse') && Math.hypot(C.x - p.x, C.z - p.z) < 20) lob('e', 'ember', C.x, C.z); else if (ult && h && hd > 11 && hd < 34 && R() < .5) use('x', to(h.x, h.z, -.06)); break;
      case 'sea':
        if (sk.q > 0 && !t && (go && R() < .4 || h && hd < 20 && R() < .25)) lob('q', 'drum', ...hot); else if (sk.e > 0 && (!at && still && R() < .15 || post)) use('e', dirOf(p.yaw, 0)); else if (ult && push && R() < .3) use('x'); break;
      case 'mujin':
        if (sk.e > 0 && !t && T - b.seenAt > 1.5 && (p.hp < 65 || mates.some(m => m.hp < 45) && R() < .5)) use('e'); else if (sk.q > 0 && t && p.hp < 45 && d < 22 && R() < .5) { const c = this.coverDir(p, t); use('q', [c[0], 0, c[1]]); }
        else if (ult && (t && d < 14 || go && S.smokes.some(s => s.team !== p.team)) && R() < .5) use('x', t ? to(t.x, t.z) : dirOf(p.yaw, 0)); break;
      case 'sanha':
        if (sk.q > 0 && !t && (go && R() < .45 || h && hd > 5 && hd < 26 && R() < .3)) { const v = to(...hot, .08); p.hk = v; use('q', v); }
        else if (sk.e > 0 && !t && (!at && still && R() < .2 || post && still)) { const q = b.lookAt || site.watch && pick(site.watch); if (q) { const l = Math.hypot(q[0] - p.x, q[1] - p.z) || 1, m = Math.min(l, rnd(4, 8)); lob('e', 'snare', p.x + (q[0] - p.x) / l * m, p.z + (q[1] - p.z) / l * m); } } else if (ult && (go || h || set && !at) && R() < .3) use('x'); break;
      case 'taegeon':
        if (sk.e > 0 && !t && p.armor < 26 && (mates.some(m => m.armor < 26) || p.armor < 5) && T - b.seenAt > .8 && R() < .6) use('e'); else if (sk.q > 0 && t && d > 7 && (p.hp < 55 || p.reload) && R() < .5) use('q', to(t.x, t.z)); else if (sk.q > 0 && !t && (h && hd > 6 && still && R() < .25 || post && still && R() < .3)) use('q', to(...(h ? hot : b.lookAt || F)));
        else if (ult && (post || !at && set && Math.hypot(p.x - C.x, p.z - C.z) < 4 || p.core && go && Math.hypot(p.x - F[0], p.z - F[1]) < 9) && R() < .6) use('x', dirOf(p.yaw, 0)); break;
      case 'raon':
        if (sk.q > 0 && !t && (go && R() < .5 || h && hd > 6 && hd < 28 && R() < .3)) use('q', to(...hot)); else if (sk.e > 0 && p.ground && (t && d > 5 && d < 18 && R() < .18 || go && !t && R() < .15)) { const v = t ? pick([1, -1]) * 1.2 : 0, q = t ? to(t.x, t.z, 0, v) : dirOf(p.yaw, 0), x = p.x + q[0] * 7, z = p.z + q[2] * 7; if (cell(x, z) >= 0 && clear(p.x, p.y + 1.8, p.z, x, p.y + 2.6, z)) use('e', q); } else if (ult && (go || t && p.hp < 50 || set && !at) && R() < .35) use('x', to(...(t ? [t.x, t.z] : hot))); break;
      case 'eunseol':
        if (sk.e > 0 && p.hp < 42 && (t && mates.length && R() < .5 || !t && T - b.seenAt > .5)) use('e'); else if (sk.q > 0 && !t && (h && hd > 5 && hd < 18 && R() < .4 || go && R() < .25)) lob('q', 'frost', ...hot); else if (sk.q > 0 && set && at && S.players.some(q => q.act === 'defuse') && Math.hypot(C.x - p.x, C.z - p.z) < 18) lob('q', 'frost', C.x, C.z); else if (ult && (go || h && hd < 22 && (set || !at)) && R() < .4) use('x', to(...hot)); break;
    }
  }
}
