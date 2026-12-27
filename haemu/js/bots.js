// 봇: 팀 작전(공격 진입, 수비 배치, 되찾기)과 한 명씩의 눈·귀·손
import { WEAPONS, OPS, BOT_LEVEL, RULES, GUN } from './config.js';
import { ZONES, BUY_AREA, POSTS, AI, GATES, gateOpen, findPath, clear, groundAt } from './map.js';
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

class Brain {
  constructor(p) { this.p = p; this.path = null; this.pi = 0; this.goal = null; this.aimErr = [0, 0]; this.think = R() * .2; this.reset(); }
  reset() { Object.assign(this, { path: null, goal: null, tgt: null, seenAt: 0, last: null, react: 0, burst: 0, pause: 0, strafe: 0, strafeT: 0, stuck: 0, role: '', site: '', lookAt: null, holdT: 0, usedQ: 0, usedE: 0, k: undefined, wait: undefined, wantAct: 0, repath: 0, hearT: 0, spot: null, buyAt: 0 }); }
}
export class Bots {
  constructor(sim) { this.sim = sim; this.b = new Map(); this.team = [{}, {}]; }
  add(p) { const b = new Brain(p), S = this.sim, c = S.core; this.b.set(p.id, b); if (!S.roundNo) return; if (S.gun) { b.lane = pick([-1, 0, 1]); if (S.phase === 'buy') b.buyAt = S.time + rnd(.4, 1.6); return; } // 라운드 도중에 자리를 이어받으면 맡을 일을 정해 준다
    if (c && c.st === 'set') { b.site = c.site; b.role = S.isAtt(p) ? 'post' : 'retake'; } else if (S.isAtt(p)) { b.site = this.team[p.team].site || pick(['A', 'B']); b.role = 'main'; } else { b.site = pick(['A', 'B', 'M']); b.role = 'hold'; } if (S.phase === 'buy') b.buyAt = S.time + rnd(.4, 1.6); }
  remove(p) { this.b.delete(p.id); }
  get lv() { return BOT_LEVEL[this.sim.level] || BOT_LEVEL.normal; }
  mates(t) { return this.sim.players.filter(p => p.team === t && p.alive); }

  roundStart() {
    useSites(); const S = this.sim, at = S.att;
    for (const br of this.b.values()) { br.reset(); br.buyAt = S.time + rnd(.6, 5); br.p.vx = br.p.vz = 0; }
    if (S.gun) { for (const t of [0, 1]) { const l = [...this.b.values()].filter(b => b.p.team === t).sort(() => R() - .5), ln = [-1, 0, 1].sort(() => R() - .5); l.forEach((b, i) => { b.lane = ln[i % 3]; b.goT = rnd(0, 7); b.buyAt = S.time + rnd(.3, 2.5); }); } return; }
    const site = R() < .5 ? 'A' : 'B', T = this.team;
    T[at] = { site, exec: rnd(12, 34), go: false, swap: false }; T[1 - at] = { info: { A: 0, B: 0 }, rot: null, retake: 0 };
    const ab = [...this.b.values()].filter(b => b.p.team === at), db = [...this.b.values()].filter(b => b.p.team !== at);
    const viaMid = R() < .55; ab.sort((a, b) => (b.p.core ? 1 : 0) - (a.p.core ? 1 : 0)); ab.forEach((b, i) => { b.site = site; b.role = i === ab.length - 1 && ab.length > 2 ? (R() < .5 ? 'lurk' : 'mid') : viaMid && i >= 3 ? 'mid' : 'main'; });
    const plan = db.length >= 5 ? ['A', 'B', 'M', 'A', 'B'] : db.length === 4 ? ['A', 'B', 'M', pick(['A', 'B'])] : db.length === 3 ? ['A', 'B', 'M'] : db.length === 2 ? ['A', 'B'] : [pick(['A', 'B', 'M'])];
    const used = new Set(); db.sort(() => R() - .5).forEach((b, i) => { b.site = plan[i % plan.length]; b.role = 'hold'; const l = b.site === 'M' ? MID : SITE[b.site]; let s; for (let k = 0; k < 8; k++) { s = pick(l.def); if (!used.has(s)) break; } used.add(s); b.spot = s; });
  }
  planted() { const S = this.sim, c = S.core; for (const b of this.b.values()) { b.path = null; b.goal = null; b.site = c.site; if (S.isAtt(b.p)) { b.role = 'post'; b.spot = null; } else { b.role = 'retake'; b.spot = null; } } this.team[1 - S.att].retake = S.time + rnd(5, 9); }
  noise(src, range, kind) { const S = this.sim; for (const b of this.b.values()) { const p = b.p; if (!p.alive || p.team === src.team) continue; const d = Math.hypot(p.x - src.x, p.z - src.z), hr = Math.min(range, kind === 'shot' ? range : this.lv.hear); if (d < hr) { if (!b.tgt) { b.last = { x: src.x + rnd(-1, 1) * d * .08, y: src.y, z: src.z + rnd(-1, 1) * d * .08, t: S.time, snd: 1 }; } if (kind === 'shot' && d < 30) this.report(p.team, src, .6); } } }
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
    this.turn = null; for (const b of this.b.values()) if (b.due && b.p.alive && (!this.turn || b.due < this.turn.due)) this.turn = b; // 길찾기는 한 걸음에 한 사람만, 먼저 기다린 사람부터
    if (GATES) { const k = GATES.map(s => s.y0 >= 1.9 ? 1 : 0).join(''); if (k !== this.gk) { this.gk = k; for (const b of this.b.values()) { b.path = null; b.repath = 0; } } } // 수문이 움직이면 길을 다시 찾는다
    for (const b of this.b.values()) if (b.p.alive) try { this.one(b, dt); } catch (e) { if (!this.er) { this.er = 1; console.error(e); } }
  } // 봇 하나가 헷갈려도 경기는 이어진다
  one(b, dt) {
    const S = this.sim, p = b.p, T = S.time, lv = this.lv; const o = { crouch: false, walk: false, jump: false, mul: (WEAPONS[p.cur].speed || 1) * (p.slow > T ? .5 : 1) };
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
      if (p.prim && p.cur !== p.prim && p.ammo[p.prim] && p.ammo[p.prim][0] + p.ammo[p.prim][1] > 0 && T - b.seenAt > 1.5) p.cur = p.prim;
    }
    if (blind) { fire = false; mx *= .4; mz *= .4; if (R() < dt * 1.2 && t) fire = true; }
    const k = 1 - Math.exp(-lv.turn * dt * (t ? 1 : .8)); p.yaw = wrap(p.yaw + wrap(wantYaw - p.yaw) * k); p.pitch += (wantPitch - p.pitch) * k;
    if (p.act) { mx = mz = 0; }
    // 미끄러지기: 싸우며 옆으로 피하거나, 적을 본 지 얼마 안 됐을 때 앞이 트여 있으면
    if (p.slT > 0) { o.crouch = true; o.walk = false; }
    else if (T > (b.slN || 0)) { const l = Math.hypot(mx, mz), [q0, q1] = S.level === 'hard' ? [2.5, 6] : S.level === 'easy' ? [8, 16] : [4, 10]; if (!b.slN) b.slN = T + rnd(q0, q1); else if (l > .9 && p.ground && !o.walk && !o.crouch && !p.act && !p.ads && S.phase === 'live' && (t ? Math.hypot(t.x - p.x, t.z - p.z) > 5 : T - b.seenAt < 5 || S.gun) && Math.hypot(p.vx, p.vz) > 4.4 && clear(p.x, p.y + .6, p.z, p.x + mx / l * 4.6, p.y + .6, p.z + mz / l * 4.6)) { o.slide = o.crouch = true; b.slN = T + rnd(q0, q1); } }
    p.crouch = o.crouch; p.walk = o.walk; moveBody(p, mx, mz, o, dt);
    p.heat = Math.max(0, p.heat - dt * (T - (p.shotAt || 0) > .16 ? 14 : 0));
    if (fire && !p.act && S.phase !== 'buy') this.shoot(b); else if (!fire) b.burst = 0;
    if (!S.gun) this.skills(b, t);
  }
  coverDir(p, t) { let best = [0, 0], bs = -1e9; for (let i = 0; i < 8; i++) { const a = i * .7854, x = Math.cos(a), z = Math.sin(a), nx = p.x + x * 3, nz = p.z + z * 3; if (!clear(p.x, p.y + .7, p.z, nx, p.y + .7, nz)) continue; const s = (clear(nx, p.y + 1.4, nz, t.x, t.y + 1.4, t.z) ? 0 : 5) - (x * (t.x - p.x) + z * (t.z - p.z)) * .1; if (s > bs) { bs = s; best = [x, z]; } } return best; }
  look(b) {
    const S = this.sim, p = b.p, T = S.time, lv = this.lv; if (p.blind > T) return; const ey = eyeOf(p), f = dirOf(p.yaw, 0); let best = null, bd = 1e9;
    for (const q of S.players) { if (!q.alive || q.team === p.team) continue; const ax = q.x - p.x, az = q.z - p.z, d = Math.hypot(ax, az); if (d > 75) continue; const dot = (ax * f[0] + az * f[2]) / (d || 1); if (dot < (b.tgt === q ? -.2 : d < 5 ? .1 : .34)) continue; if (!S.sees(p.x, ey, p.z, q.x, q.y + 1.5 - .42 * q.cr, q.z) && !S.sees(p.x, ey, p.z, q.x, q.y + .9 - .2 * q.cr, q.z)) continue; const s = d - (b.tgt === q ? 6 : 0); if (s < bd) { bd = s; best = q; } }
    if (best) { if (b.tgt !== best) { const warm = b.last && T - b.last.t < 2.5 && Math.hypot(b.last.x - best.x, b.last.z - best.z) < 6; b.react = T + rnd(...lv.react) * (1 + .7 * Math.max(0, Math.min(1, (bd - 18) / 28))) * (warm ? .62 : 1) * (T < (b.alert || 0) ? .75 : 1); b.head = R() < lv.head; const e = lv.err * (1 + Math.min(1.5, 14 / Math.max(4, Math.hypot(best.x - p.x, best.z - p.z)))); b.aimErr = [(R() - .5) * 2 * e, (R() - .5) * e]; } b.tgt = best; b.seenAt = T; b.last = { x: best.x, y: best.y, z: best.z, t: T, eye: 1 }; this.report(p.team, best, .25); for (const o of this.b.values()) if (o.p.team === p.team && o !== b && !o.tgt && o.p.alive && Math.hypot(o.p.x - p.x, o.p.z - p.z) < 16 && !(o.last && T - o.last.t < 1)) o.last = { ...b.last }; }
    else if (b.tgt && T - b.seenAt > .35) { b.tgt = null; b.chase = T + rnd(.8, 2.4); }
    if ((!b.goal || T > b.repath) && !b.due) b.due = T + R() * .05;
  }
  shoot(b) {
    const S = this.sim, p = b.p, T = S.time, w = WEAPONS[p.cur]; if (T < p.next || p.reload) return; const a = p.ammo[p.cur]; if (w.kind !== 'melee') { if (!a) return; if (a[0] <= 0) { if (a[1] > 0) { if (p.sec !== p.cur && p.ammo[p.sec] && p.ammo[p.sec][0] > 0 && b.tgt && Math.hypot(b.tgt.x - p.x, b.tgt.z - p.z) < 16 && R() < .5) { p.cur = p.sec; p.next = T + .45; } else S.reload(p); } return; } }
    const v = Math.hypot(p.vx, p.vz); if (v > 2.2 && w.kind !== 'smg' && w.kind !== 'shotgun' && w.kind !== 'melee') { p.vx *= .55; p.vz *= .55; return; }
    if (b.burst <= 0) { if (T < b.pause) return; const lv = this.lv; b.burst = w.auto ? Math.round(rnd(...lv.burst) + (Math.hypot(b.tgt.x - p.x, b.tgt.z - p.z) < 9 ? 5 : 0)) : 2; } b.burst--; if (b.burst <= 0) b.pause = T + (w.auto ? rnd(.16, .36) : rnd(.05, .14));
    const n = w.pellets || (w.burst || 1), o = [p.x, eyeOf(p), p.z], h = [], ends = []; const rc = recoil(w, p.heat), comp = .72 + (this.sim.level === 'hard' ? .18 : 0);
    for (let i = 0; i < n; i++) { const d0 = dirOf(p.yaw + rc.y * (1 - comp), p.pitch + rc.p * (1 - comp)), d = cone(...d0, spreadOf(w, p)), r = trace(S.players, p, ...o, ...d, w, w.range || 120); if (r.p) h.push([r.p.id, r.part, r.d, r.mul]); ends.push([+r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2)]); if (w.burst) { p.heat++; if (a) a[0] = Math.max(1, a[0] - (i ? 1 : 0)); } }
    p.next = T + 1 / w.rate; p.heat = Math.min(14, p.heat + 1); S.fire(p, { o, r: ends, h });
  }

  /* ---------- 어디로 갈까 ---------- */
  // 총싸움: 맡은 길로 나가 잠깐 노리다가 밀고 들어간다. 본 적이 있으면 그리로, 오래 끌면 찾아 나선다
  hunt(b) {
    const S = this.sim, p = b.p, T = S.time; b.repath = T + rnd(.7, 1.2); if (S.phase === 'buy') return; const el = GUN.round - (S.until - T), sg = p.team ? -1 : 1, foes = this.mates(1 - p.team); let g = null;
    if (b.last && !b.tgt && T - b.last.t < 5 && (b.last.eye || b.last.hot || R() < .5)) g = { x: b.last.x, z: b.last.z, run: 1 };
    else if (el > 28 && foes.length) { const f = foes.sort((a, c) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(c.x - p.x, c.z - p.z))[0]; g = { x: f.x + rnd(-3, 3), z: f.z + rnd(-3, 3), run: 1 }; }
    else if (AI) { // 새 맵: 남쪽에서 시작하면 앞에서부터, 북쪽이면 거꾸로 밟는다
      const at = S.isAtt(p), L = AI.lanes[b.lane + 1], n = L.length; if (b.k === undefined || el < .5) b.k = 0; const i = at ? b.k : n - 1 - b.k, q = L[i], v = L[i + (at ? 1 : -1)] || L[at ? n - 1 : 0]; if (Math.hypot(p.x - q[0], p.z - q[1]) < 1.3) { b.wait ??= T + (b.k ? rnd(.6, 2.4) : b.goT || 1); if (T > b.wait) { b.wait = undefined; b.k++; if (b.k >= n) { b.k = 1; b.lane = pick([-1, 0, 1]); } } } g = { x: q[0], z: q[1], hold: 1, run: 1, look: [...v] }; }
    else { const L = POSTS[b.lane + 1], n = L.length; if (b.k === undefined || el < .5) b.k = 0; const q = L[b.k], x = 36 + sg * q[0], z = 32 + sg * q[1]; if (Math.hypot(p.x - x, p.z - z) < 1.3) { b.wait ??= T + (b.k ? rnd(.6, 2.4) : b.goT || 1); if (T > b.wait) { b.wait = undefined; b.k++; if (b.k >= n) { b.k = 1; b.lane = pick([-1, 0, 1]); } } } g = { x, z, hold: 1, run: 1, look: [36 + sg * q[2], 32 + sg * q[3]] }; }
    const same = b.goal && Math.hypot(b.goal.x - g.x, b.goal.z - g.z) < .7; b.goal = g; if (!same || !b.path) { b.path = findPath(p.x, p.z, g.x, g.z); b.pi = 0; }
  }
  decide(b) {
    if (this.sim.gun) return this.hunt(b); const S = this.sim, p = b.p, T = S.time, me = this.team[p.team], left = S.until - T; b.repath = T + rnd(.8, 1.4); let g = null;
    const G = (x, z, o = {}) => ({ x, z, ...o });
    if (S.isAtt(p)) {
      const st = SITE[b.site || me.site] || SITE.A;
      if (S.core.st === 'drop' && !p.core) { const near = this.mates(p.team).filter(q => q.bot).sort((a, c) => Math.hypot(a.x - S.core.x, a.z - S.core.z) - Math.hypot(c.x - S.core.x, c.z - S.core.z))[0]; if (near === p) g = G(S.core.x, S.core.z, { run: 1 }); }
      if (!g && S.core.st === 'set') { if (!b.spot) { const l = st.hold.filter(h => clear(h[0], groundAt(h[0], h[1], 3) + 1.4, h[1], S.core.x, S.core.y + .8, S.core.z)); b.spot = pick(l.length ? l : st.hold); } g = G(b.spot[0], b.spot[1], { hold: 1, look: [S.core.x, S.core.z], watch: st.watch }); }
      if (!g) {
        const el = RULES.round - left; if (S.phase === 'live' && !me.go) { const bots = this.mates(p.team).filter(q => q.bot && this.b.get(q.id).role === 'main'), ready = bots.filter(q => { const s = st.stage; return s.some(k => Math.hypot(q.x - k[0], q.z - k[1]) < 5); }).length; if (el > me.exec && ready >= Math.min(2, bots.length) || el > 46 || this.mates(1 - p.team).length <= 2 && el > 15) { me.go = true; me.goT = T; } if (!me.swap && el > 14 && el < 30 && this.mates(p.team).length < this.mates(1 - p.team).length && R() < .04) { me.swap = true; me.site = me.site === 'A' ? 'B' : 'A'; for (const q of this.b.values()) if (q.p.team === p.team) { q.site = me.site; q.path = null; q.goal = null; } } }
        const human = this.mates(p.team).find(q => !q.bot && q.core);
        if (human && me.go) { const s = AI ? nearSite(human) : human.x < 34 ? 'A' : human.x > 46 ? 'B' : me.site; if (Math.hypot(human.x - SITE[s].c[0], human.z - SITE[s].c[1]) < 22) b.site = s; }
        if (me.go || p.core && left < 34) { if (p.core) { const q = b.plantAt && SITE[b.site].plant.includes(b.plantAt) ? b.plantAt : (b.plantAt = pick(SITE[b.site].plant)); const lead = T - (me.goT || 0) < 2.2 && this.mates(p.team).length > 1; g = lead ? G(...pick(SITE[b.site].stage), { hold: 1 }) : G(q[0], q[1], { plant: 1, run: 1 }); } else { if (!b.spot) b.spot = pick([...SITE[b.site].plant, ...SITE[b.site].def]); g = G(b.spot[0], b.spot[1], { run: 1, hold: 1, watch: SITE[b.site].watch }); } }
        else if (b.role === 'main') g = b.goal && b.goal.stg ? b.goal : G(...pick(st.stage), { hold: 1, stg: 1, look: SITE[b.site === 'A' ? 'A' : 'B'].flash }); else if (b.role === 'mid') g = b.goal && b.goal.stg ? b.goal : G(...pick(st.stage2), { hold: 1, stg: 1, look: MID.look }); else { const l = SITE[b.site === 'A' ? 'B' : 'A'].stage; g = b.goal && b.goal.stg ? b.goal : G(...pick(l), { hold: 1, stg: 1, look: SITE[b.site === 'A' ? 'B' : 'A'].flash }); }
      }
    } else {
      if (S.core.st === 'set') {
        const c = S.core, mates = this.mates(p.team), d = Math.hypot(p.x - c.x, p.z - c.z), someone = S.players.some(q => q.alive && q.team === p.team && q.act === 'defuse' && q !== p), closest = mates.filter(q => q.bot).sort((a, e) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(e.x - c.x, e.z - c.z))[0] === p, need = c.t - T;
        if (need < 5 && d > 6 && this.mates(1 - p.team).length === 0) g = null;
        if (T < (me.retake || 0) && d > 13) { const s = SITE[c.site], q = pick(SITE[c.site].re); g = b.goal && b.goal.re ? b.goal : G(q[0], q[1], { hold: 1, re: 1, look: [c.x, c.z] }); }
        else if (!someone && closest) g = G(c.x + .6, c.z + .4, { defuse: 1, run: 1 }); else { if (!b.spot) b.spot = pick(SITE[c.site].def); g = G(b.spot[0], b.spot[1], { hold: 1, run: 1, look: [c.x, c.z], watch: SITE[c.site].watch }); }
      } else {
        const i = me.info || { A: 0, B: 0 }; i.A *= .97; i.B *= .97; const hot = i.A > i.B + 3 ? 'A' : i.B > i.A + 3 ? 'B' : null;
        if (hot && hot !== b.site) { const there = [...this.b.values()].filter(q => q.p.team === p.team && q.p.alive && q.site === hot).length, stay = [...this.b.values()].filter(q => q.p.team === p.team && q.p.alive && q.site === b.site).length; if (there < 4 && (stay > 1 || i[hot] > 9 || b.site === 'M')) { b.site = hot; b.spot = pick(SITE[hot].def); b.path = null; } }
        if (!b.spot) b.spot = pick((b.site === 'M' ? MID : SITE[b.site]).def); if (R() < .012 && S.phase === 'live') { b.spot = pick((b.site === 'M' ? MID : SITE[b.site]).def); b.path = null; }
        g = G(b.spot[0], b.spot[1], { hold: 1, watch: (b.site === 'M' ? MID : SITE[b.site]).watch });
      }
    }
    if (b.last && !b.tgt && T - b.last.t < 4 && b.last.eye && T < (b.chase || 0) && !(g && (g.plant || g.defuse)) && R() < .4 && this.mates(p.team).length >= this.mates(1 - p.team).length) g = G(b.last.x, b.last.z, { run: 1 });
    if (S.phase === 'buy') g = null; if (!g) { if (S.phase !== 'buy') { b.goal = null; b.path = null; } return; }
    const same = b.goal && Math.hypot(b.goal.x - g.x, b.goal.z - g.z) < .7; b.goal = g; if (!same || !b.path) { const pen = S.zones.filter(z => z.k === 'ember'); b.path = findPath(p.x, p.z, g.x, g.z, pen.length ? (x, z) => pen.some(q => Math.hypot(q.x - x, q.z - z) < q.r + .5) ? 12 : 0 : null); b.pi = 0; }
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
      if (g.hold) { if (!b.lookAt || T > b.holdT) { b.holdT = T + rnd(1.4, 3.6); const c = w && R() < .75 ? pick(w) : g.look || (w && pick(w)); if (c) b.lookAt = c; if (R() < .25) b.sq = R() < .6; } if (b.lookAt) { yaw = Math.atan2(-(b.lookAt[0] - p.x), -(b.lookAt[1] - p.z)); pit = 0; } if (b.sq && !recent) o.crouch = true; }
    }
    if (recent && (arrived || recent.hot || Math.hypot(recent.x - p.x, recent.z - p.z) < 14)) { yaw = Math.atan2(-(recent.x - p.x), -(recent.z - p.z)); pit = Math.atan2(recent.y - p.y, Math.hypot(recent.x - p.x, recent.z - p.z)) * .7; }
    return [mx, mz, yaw, pit];
  }

  /* ---------- 스킬 쓰기 ---------- */
  toss(p, x, z, v, up) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), a = Math.min(.9, Math.max(-.3, d * 13 / (2 * v * v) - up / v * .55)); return [dx / d * Math.cos(a), Math.sin(a), dz / d * Math.cos(a)]; }
  skills(b, t) {
    const S = this.sim, p = b.p, T = S.time; if (S.phase !== 'live' || p.act || p.blind > T || T < (b.skT || 0)) return; b.skT = T + .35 + R() * .3; const me = this.team[p.team], op = p.op, at = S.isAtt(p), ult = p.ult >= OPS[op].x.pts, d = t ? Math.hypot(t.x - p.x, t.z - p.z) : 99;
    const site = SITE[S.core.st === 'set' ? S.core.site : at ? b.site : b.site === 'M' ? (me.info.A > me.info.B ? 'A' : 'B') : b.site] || SITE.A, use = (k, dir, c) => { S.cast(p, k, dir, c); b.skT = T + 1.4; };
    const push = at ? me.go && S.core.st !== 'set' && T - (me.goT || 0) < 14 : S.core.st === 'set'; const near = Math.hypot(p.x - site.flash[0], p.z - site.flash[1]) < 24;
    const heard = b.last && T - b.last.t < 1.6 && !t ? b.last : null, hd = heard ? Math.hypot(heard.x - p.x, heard.z - p.z) : 99;
    if (op === 'haena') { if (p.sk.q > 0 && (push && near && R() < .5)) { const s = pick(site.smoke); if (Math.hypot(s[0] - p.x, s[1] - p.z) > 7) use('q', this.toss(p, s[0], s[1], 17, 2.6)); } else if (p.sk.q > 0 && !at && heard && hd > 9 && hd < 22 && R() < .25) use('q', this.toss(p, heard.x, heard.z, 17, 2.6)); else if (p.sk.e > 0 && push && near && R() < .3) use('e', dirOf(Math.atan2(-(site.flash[0] - p.x), -(site.flash[1] - p.z)) + .12, 0)); else if (ult && push && near && R() < .4) use('x', dirOf(Math.atan2(-(site.flash[0] - p.x), -(site.flash[1] - p.z)), -.08)); }
    else if (op === 'doyun') { if (p.sk.q > 0 && !t && ((push && near && R() < .5) || (heard && hd > 5 && hd < 18 && R() < .4))) { const c = heard || { x: site.flash[0], z: site.flash[1] }; use('q', dirOf(Math.atan2(-(c.x - p.x), -(c.z - p.z)) + (R() < .5 ? .3 : -.3), .1), R() < .5 ? -1 : 1); } else if (p.sk.e > 0 && heard && hd > 7 && hd < 20 && R() < .4) use('e', this.toss(p, heard.x, heard.z, 15, 2.6)); else if (ult && heard && hd > 11 && hd < 34 && R() < .5) use('x', dirOf(Math.atan2(-(heard.x - p.x), -(heard.z - p.z)), -.06)); }
    else if (op === 'sea') { if (p.sk.q > 0 && !t && ((push && near && R() < .4) || (heard && hd < 20 && R() < .25))) { const c = heard || { x: site.flash[0], z: site.flash[1] }; use('q', this.toss(p, c.x, c.z, 16, 2.4)); } else if (p.sk.e > 0 && !at && b.goal && b.goal.hold && b.path && b.pi >= b.path.length - 1 && R() < .15) use('e', dirOf(p.yaw, 0)); else if (p.sk.e > 0 && at && S.core.st === 'set' && Math.hypot(p.x - S.core.x, p.z - S.core.z) < 5) use('e', dirOf(p.yaw, 0)); else if (ult && push && R() < .3) use('x'); }
    else { if (p.sk.e > 0 && p.hp < 65 && !t && T - b.seenAt > 1.5) use('e'); else if (p.sk.q > 0 && t && p.hp < 45 && d < 22 && R() < .5) { const c = this.coverDir(p, t); use('q', [c[0], 0, c[1]]); } else if (ult && ((t && d < 14) || (push && near && S.smokes.some(s => s.team !== p.team))) && R() < .5) use('x', dirOf(t ? Math.atan2(-(t.x - p.x), -(t.z - p.z)) : p.yaw, 0)); }
  }
}
