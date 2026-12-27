// 경기 진행 (방장 기기에서만 돈다): 라운드, 경제, 피해, 스킬, 울림쇠
import { WEAPONS, ARMOR, OPS, OP_IDS, RULES, GUN, MOVE, BOT_NAMES } from './config.js';
import { SPAWN, BUY_AREA, ZONES, AI, setGates, groundAt, ray, clear, cellAt, openYaw } from './map.js';
import { crTo, moveBody, damageOf, dirOf, eyeOf } from './combat.js';
import { Bots } from './bots.js';

const R = Math.random, ORBS = [[36, 1.4, 21.2 + 1.2], [25.8, .9, 40]];
const inBox = (p, z, m = 0) => p.x > z.x0 - m && p.x < z.x1 + m && p.z > z.z0 - m && p.z < z.z1 + m;

export class Sim {
  constructor({ size = 5, toWin = 7, level = 'normal', fill = true, mode = 'plan' } = {}) {
    Object.assign(this, { size, toWin, level, fill }); this.gun = mode === 'gun'; this.half = this.gun ? 1e9 : toWin - 1; this.players = []; this.time = 0; this.ev = []; this.score = [0, 0]; this.roundNo = 0; this.att = 0; this.phase = 'wait'; this.until = 0;
    this.ents = []; this.smokes = []; this.zones = []; this.drops = []; this.core = null; this.loss = [0, 0]; this.nid = 1; this.log = []; this.bots = new Bots(this);
  }
  emit(e) { this.ev.push(e); }
  get(id) { return this.players.find(p => p.id === id); }
  addPlayer(o) {
    const p = { id: o.id, name: o.name, team: o.team, op: o.op || OP_IDS[0], skin: o.skin || {}, bot: !!o.bot, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, ground: true, crouch: false, cr: 0, walk: false, ads: false, hp: 100, armor: 0, alive: false, prim: null, sec: 'pebble', cur: 'pebble', ammo: {}, credits: RULES.start, sk: { q: 0, e: 0 }, ult: 0, k: 0, d: 0, a: 0, blind: 0, reveal: 0, slow: 0, core: false, act: null, prog: 0, next: 0, reload: 0, heat: 0, dmgBy: {}, dashT: 0, slT: 0, slC: 0, mom: 0, sld: false, ping: 0, spent: 0, online: true };
    this.players.push(p); if (p.bot) this.bots.add(p); return p;
  }
  removePlayer(id) { const p = this.get(id); if (!p) return; if (p.core) this.dropCore(p); this.players = this.players.filter(q => q !== p); this.bots.remove(p); }
  // 돌아온 사람에게 자리를 돌려준다
  toHuman(id, name) { const p = this.get(id); if (!p) return false; if (p.bot) { p.bot = false; this.bots.remove(p); } p.name = name || p.name.replace(' (봇)', ''); p.act = null; return true; }
  // 나간 자리는 봇이 이어받는다
  toBot(id) { const p = this.get(id); if (!p || p.bot) return; p.bot = true; p.skin = {}; p.name += ' (봇)'; this.bots.add(p); }
  fillBots() { if (!this.fill) return; let n = 0; for (const t of [0, 1]) { let c = this.players.filter(p => p.team === t).length; for (; c < this.size; c++) { const used = this.players.filter(p => p.team === t).map(p => p.op), free = OP_IDS.filter(o => !used.includes(o)), nm = BOT_NAMES.filter(b => !this.players.some(p => p.name === b)); this.addPlayer({ id: 'b' + t + '_' + (this.nid++), name: nm[Math.floor(R() * nm.length)] || '물새' + n++, team: t, op: free.length ? free[Math.floor(R() * free.length)] : OP_IDS[Math.floor(R() * 4)], bot: true }); } } }
  start() { this.fillBots(); this.score = [0, 0]; this.roundNo = 0; this.att = 0; this.nextRound(); }
  isAtt(p) { return p.team === this.att; }
  baseKit(p) { p.prim = null; p.sec = 'pebble'; p.armor = 0; p.ammo = {}; p.sk = { q: 0, e: 0 }; }
  fillAmmo(p) { for (const w of [p.prim, p.sec]) if (w) p.ammo[w] = [WEAPONS[w].mag, WEAPONS[w].res]; }

  nextRound() {
    this.roundNo++; if (this.gun) return this.nextGun();
    if (this.roundNo === this.half + 1 || (this.roundNo > this.half * 2 && this.roundNo > 1)) { this.att = 1 - this.att; for (const p of this.players) { p.credits = this.roundNo > this.half * 2 ? 5000 : RULES.start; this.baseKit(p); p.alive = false; } this.loss = [0, 0]; this.emit({ e: 'swap', att: this.att }); }
    const first = this.roundNo === 1 || this.roundNo === this.half + 1;
    this.ents = []; this.smokes = []; this.zones = []; this.drops = []; this.orbs = (AI ? AI.orbs : ORBS).map((o, i) => ({ id: i, x: o[0], y: o[1], z: o[2], on: true })); this.core = { st: 'none', x: 0, y: 0, z: 0, t: 0, half: false }; this.first = null;
    const idx = [0, 0];
    for (const p of this.players) {
      const s = this.isAtt(p) ? 0 : 1, sp = SPAWN[s][idx[p.team]++ % 5]; if (!p.alive) this.baseKit(p);
      Object.assign(p, { x: sp[0], y: 0, z: sp[1], yaw: openYaw(s, sp[0], sp[1]), pitch: 0, vx: 0, vy: 0, vz: 0, ground: true, hp: 100, alive: true, blind: 0, reveal: 0, slow: 0, core: false, act: null, prog: 0, reload: 0, next: 0, heat: 0, crouch: false, cr: 0, dmgBy: {}, dashT: 0, slT: 0, slC: 0, mom: 0, sld: false, seen: 0, spent: 0, burn: 0, ready: false });
      this.fillAmmo(p); p.sk.q = Math.max(p.sk.q, OPS[p.op].q.free || 0); p.cur = p.prim || p.sec;
    }
    const c = this.players.filter(p => this.isAtt(p)); if (c.length) { const h = c.filter(p => !p.bot); const k = (h.length && R() < .5 ? h : c)[0 | R() * (h.length && R() < .5 ? h.length : c.length)] || c[0]; k.core = true; }
    this.phase = 'buy'; this.until = this.time + (first ? RULES.buyFirst : RULES.buy); this.bots.roundStart(); this.emit({ e: 'round', n: this.roundNo, att: this.att });
  }
  // 총싸움 한 라운드: 지난번에 고른 총을 그대로 들고 온전한 몸으로 시작한다
  nextGun() {
    this.ents = []; this.smokes = []; this.zones = []; this.drops = []; this.orbs = []; this.core = { st: 'none', x: 0, y: 0, z: 0, t: 0, half: false }; this.first = null; const idx = [0, 0]; if (AI) this.att = 1 - this.roundNo % 2; // 새 맵은 두 자리가 달라서 라운드마다 바꾼다
    for (const p of this.players) {
      const g = p.pick ||= { prim: GUN.prim, sec: GUN.sec }, side = this.isAtt(p) ? 0 : 1, sp = SPAWN[side][idx[p.team]++ % 5];
      Object.assign(p, { x: sp[0], y: 0, z: sp[1], yaw: openYaw(side, sp[0], sp[1]), pitch: 0, vx: 0, vy: 0, vz: 0, ground: true, hp: 100, armor: GUN.armor, alive: true, prim: g.prim, sec: g.sec, cur: g.prim, ammo: {}, sk: { q: 0, e: 0 }, ult: 0, blind: 0, reveal: 0, slow: 0, core: false, act: null, prog: 0, reload: 0, next: 0, heat: 0, crouch: false, cr: 0, dmgBy: {}, dashT: 0, slT: 0, slC: 0, mom: 0, sld: false, burn: 0, ready: false }); this.fillAmmo(p);
    }
    this.phase = 'buy'; this.until = this.time + (this.roundNo === 1 ? GUN.ready : GUN.readyNext); this.bots.roundStart(); this.emit({ e: 'round', n: this.roundNo, att: this.att });
  }
  // 시간이 다 되면 남은 사람, 그다음 남은 체력으로 가린다. 그마저 같으면 비긴 라운드
  gunTime() { const c = t => { const l = this.players.filter(p => p.alive && p.team === t); return l.length * 1000 + l.reduce((s, p) => s + p.hp + p.armor, 0); }, a = c(0), b = c(1); this.endRound(a === b ? -1 : a > b ? 0 : 1, a === b ? 'draw' : 'time'); }
  endGun(team, why) { this.phase = 'end'; this.until = this.time + GUN.end; if (team >= 0) this.score[team]++; let mvp = null; for (const p of this.players) if (p.team === team && p.rk && (!mvp || p.rk > mvp.rk)) mvp = p; this.log.push({ w: team, why }); this.emit({ e: 'end', w: team, why, mvp: mvp && mvp.id, mk: mvp ? mvp.rk : 0, score: [...this.score] }); for (const p of this.players) p.rk = 0; }
  endRound(team, why) {
    if (this.gun && this.phase === 'live') return this.endGun(team, why);
    if (this.phase === 'end' || this.phase === 'over') return; this.phase = 'end'; this.until = this.time + RULES.end; this.score[team]++; const lose = 1 - team; this.loss[team] = 0; const l = RULES.loss[Math.min(2, this.loss[lose]++)];
    for (const p of this.players) { p.act = null; const pay = p.team === team ? RULES.win : (l - (why === 'time' && p.alive && this.isAtt(p) ? 900 : 0)); p.credits = Math.min(RULES.max, p.credits + pay); }
    let mvp = null; for (const p of this.players) if (p.team === team && (!mvp || (p.rk || 0) > (mvp.rk || 0))) mvp = p;
    this.log.push({ w: team, why }); this.emit({ e: 'end', w: team, why, mvp: mvp && mvp.id, mk: mvp && mvp.rk || 0, score: [...this.score] }); for (const p of this.players) p.rk = 0;
  }

  /* ---------- 피해 ---------- */
  hurt(v, n, by, w, part, x, z) {
    if (!v.alive || this.phase === 'buy' || this.phase === 'over') return 0; n = Math.max(1, Math.round(n));
    let abs = 0; if (v.armor > 0) { abs = Math.min(v.armor, Math.round(n * .66)); v.armor -= abs; } const d = Math.min(v.hp, n - abs); v.hp -= d;
    if (by && by !== v) v.dmgBy[by.id] = (v.dmgBy[by.id] || 0) + d + abs; v.lastHurt = this.time;
    if (by) this.emit({ e: 'hit', to: by.id, v: v.id, part, d: d + abs, dead: v.hp <= 0 }); this.emit({ e: 'ouch', to: v.id, by: by ? by.id : null, x: by ? by.x : x, z: by ? by.z : z, d: d + abs }); if (v.bot && by) this.bots.hurt(v, by);
    if (v.hp <= 0) this.kill(v, by, w, part); return d;
  }
  kill(v, by, w, part) {
    v.alive = false; v.d++; v.act = null; if (!this.gun) v.ult = Math.min(OPS[v.op].x.pts, v.ult + 1); let as = null;
    if (by && by !== v && by.team !== v.team) { by.k++; by.rk = (by.rk || 0) + 1; if (!this.gun) by.credits = Math.min(RULES.max, by.credits + RULES.kill); if (!this.gun) by.ult = Math.min(OPS[by.op].x.pts, by.ult + 1); }
    for (const id in v.dmgBy) if ((!by || id !== by.id) && v.dmgBy[id] >= 35) { const a = this.get(id); if (a) { a.a++; as = a.id; } }
    if (v.core) this.dropCore(v); if (v.prim && !this.gun) this.drops.push({ id: this.nid++, w: v.prim, am: v.ammo[v.prim], x: v.x + R() - .5, y: v.y, z: v.z + R() - .5 }); v.prim = null; const fb = !this.first && by ? (this.first = by.id, true) : false;
    this.emit({ e: 'kill', v: v.id, by: by ? by.id : null, w, hs: part === 'head', as, fb }); this.check();
  }
  dropCore(p) { p.core = false; this.core = { st: 'drop', x: p.x, y: groundAt(p.x, p.z, p.y + .3), z: p.z, t: this.time, half: false }; this.emit({ e: 'core', k: 'drop' }); }
  check() {
    if (this.phase !== 'live') return; const a = this.players.filter(p => p.alive && this.isAtt(p)).length, d = this.players.filter(p => p.alive && !this.isAtt(p)).length;
    if (this.core.st === 'set') { if (!d) this.endRound(this.att, 'wipe'); return; } if (!a) this.endRound(1 - this.att, 'wipe'); else if (!d) this.endRound(this.att, 'wipe');
  }

  /* ---------- 사람의 요청 ---------- */
  handle(id, m) {
    const p = this.get(id); if (!p || !m) return; const live = p.alive; if (this.gun && (m.t === 'u' || m.t === 'i' || m.t === 'g' || m.t === 'd' || m.w === 'hook')) return;
    switch (m.t) {
      case 'm': if (!live || p.bot || (m.n !== undefined && m.n !== this.roundNo) || !(isFinite(m.x) && isFinite(m.y) && isFinite(m.z) && isFinite(m.a) && isFinite(m.b))) return; if (Math.hypot(m.x - p.x, m.z - p.z) > 12) { this.emit({ e: 'tp', to: id, x: p.x, y: p.y, z: p.z }); return; } p.vx = m.vx || 0; p.vz = m.vz || 0; p.x = +m.x; p.y = +m.y; p.z = +m.z; p.yaw = +m.a; p.pitch = +m.b; p.crouch = !!(m.f & 1); p.walk = !!(m.f & 2); p.ground = !(m.f & 4); p.ads = !!(m.f & 8); if ((m.f & 16) && !p.sld && this.phase !== 'buy') this.bots.noise(p, 17, 'step'); p.sld = !!(m.f & 16); break;
      case 'f': if (live) { if (m.w && m.w !== p.cur && (m.w === p.prim || m.w === p.sec || m.w === 'hook')) p.cur = m.w; this.fire(p, m); } break;
      case 's': if (live && (m.w === p.prim || m.w === p.sec || m.w === 'hook')) { p.cur = m.w; p.reload = 0; p.next = Math.max(p.next, this.time + .1); } break;
      case 'r': if (live) this.reload(p); break;
      case 'b': this.buy(p, m.k, m.id); break;
      case 'v': this.sell(p, m.k, m.id); break;
      case 'u': if (live) this.cast(p, m.k, m.d, m.c); break;
      case 'i': if (live) { if (m.on) this.beginAct(p); else p.act = null; } break;
      case 'g': if (live) this.pickup(p, m.id); break;
      case 'd': if (live) this.dropGun(p); break;
      case 'p': this.emit({ e: 'ping', tm: p.team, by: p.id, team: p.team, x: +m.x, y: +m.y, z: +m.z, k: m.k }); break;
      case 'ok': p.ready = !!m.on; this.readyUp(); break;
      case 'say': this.emit({ e: 'say', tm: p.team, by: p.id, team: p.team, m: String(m.m || '').slice(0, 40) }); if (m.k) this.bots.order(p, m.k); break;
      case 'op': if (OPS[m.op] && (this.phase === 'wait' || (this.phase === 'buy' && this.roundNo === 1))) { if (m.op !== p.op && !this.gun) { const g = this.gotOf(p); for (const k of ['q', 'e']) { p.credits += g[k] * OPS[p.op][k].price; g[k] = 0; } } p.op = m.op; p.sk = { q: OPS[m.op].q.free || 0, e: 0 }; } break;
    }
  }
  // 사람이 모두 준비하면 구매 시간을 바로 끝낸다
  readyUp() { if (this.phase !== 'buy') return; const h = this.players.filter(p => !p.bot); if (!h.length || !h.every(p => p.ready)) return; this.bots.buyNow(); this.until = Math.min(this.until, this.time + 1.2); }
  fire(p, m) {
    const w = WEAPONS[p.cur]; if (!w || this.phase === 'buy' || p.act || this.phase === 'over') return;
    if (w.kind !== 'melee') { const a = p.ammo[p.cur]; if (!a || a[0] <= 0) return; a[0]--; } p.reload = 0; p.shotAt = this.time;
    this.emit({ e: 'shot', by: p.id, w: p.cur, o: m.o, r: m.r, q: w.quiet ? 1 : 0 }); this.bots.noise(p, w.loud || 6, 'shot');
    const seen = new Set(); for (const h of m.h || []) { const v = this.get(h[0]); if (!v || !v.alive || v.team === p.team) continue; const k = h[0]; if (!seen.has(k) || w.pellets) { seen.add(k); if (w.kind === 'melee' && Math.hypot(v.x - p.x, v.z - p.z) > 3.6) continue; const back = w.kind === 'melee' && Math.cos(p.yaw - v.yaw) > .6 ? 2.2 : 1; this.hurt(v, damageOf(w, h[1], +h[2] || 0, Math.min(1, +h[3] || 1)) * back, p, p.cur, h[1]); } }
  }
  reload(p) { const w = WEAPONS[p.cur], a = p.ammo[p.cur]; if (!w || !a || p.reload || a[0] >= w.mag || a[1] <= 0) return; p.reload = this.time + w.reload; this.emit({ e: 'rl', by: p.id, w: p.cur }); }
  buy(p, k, id) {
    if (this.phase !== 'buy' || !p.alive) return; let ok = false; if (this.gun) { const w = k === 'w' && id !== 'hook' && WEAPONS[id]; if (!w) return; const s = w.slot === 1 ? 'prim' : 'sec'; (p.pick ||= { prim: GUN.prim, sec: GUN.sec })[s] = id; p[s] = id; p.ammo[id] = [w.mag, w.res]; p.cur = id; p.reload = 0; if (!p.bot) this.emit({ e: 'buy', to: p.id, ok: true }); return; } const pay = c => { if (p.credits < c) return false; p.credits -= c; p.spent += c; return true; };
    const got = this.gotOf(p);
    if (k === 'w' && WEAPONS[id] && WEAPONS[id].price !== undefined && id !== 'hook') { const w = WEAPONS[id], slot = w.slot === 1 ? 'prim' : 'sec', old = p[slot], g = got[slot]; if (old === id) return; const back = g ? WEAPONS[g.w].price : 0; if (p.credits + back >= w.price) { p.credits += back - w.price; got[slot] = { w: id, old: g ? g.old : old, am: g ? g.am : p.ammo[old] }; p[slot] = id; p.ammo[id] = [w.mag, w.res]; p.cur = id; p.reload = 0; ok = true; } }
    else if (k === 'a' && ARMOR[id]) { const a = ARMOR[id], g = got.arm, back = g ? ARMOR[g.id].price : 0; if (p.armor < a.v && p.credits + back >= a.price) { p.credits += back - a.price; got.arm = { id, old: g ? g.old : p.armor }; p.armor = a.v; ok = true; } }
    else if (k === 's' && (id === 'q' || id === 'e')) { const s = OPS[p.op][id]; if (p.sk[id] < s.max && pay(s.price)) { p.sk[id]++; got[id]++; ok = true; } }
    if (!p.bot) this.emit({ e: 'buy', to: p.id, ok });
  }
  // 되팔기: 준비 시간에, 이번 라운드에 산 것만. 값을 모두 돌려받고 사기 전에 들고 있던 것으로 되돌아간다
  gotOf(p) { return p.got && p.got.r === this.roundNo ? p.got : p.got = { r: this.roundNo, prim: null, sec: null, arm: null, q: 0, e: 0 }; }
  sell(p, k, id) {
    if (this.phase !== 'buy' || !p.alive || this.gun) return; const got = this.gotOf(p); let back = 0;
    if (k === 'w' && WEAPONS[id]) { const slot = WEAPONS[id].slot === 1 ? 'prim' : 'sec', g = got[slot]; if (g && g.w === id && p[slot] === id) { back = WEAPONS[id].price; got[slot] = null; delete p.ammo[id]; p[slot] = g.old || null; if (g.old) p.ammo[g.old] = g.am || [WEAPONS[g.old].mag, WEAPONS[g.old].res]; if (p.cur === id) p.cur = p[slot] || p.prim || p.sec; p.reload = 0; } }
    else if (k === 'a' && got.arm && got.arm.id === id) { back = ARMOR[id].price; p.armor = got.arm.old; got.arm = null; }
    else if (k === 's' && (id === 'q' || id === 'e') && got[id] > 0 && p.sk[id] > 0) { back = OPS[p.op][id].price; got[id]--; p.sk[id]--; }
    p.credits += back; if (!p.bot) this.emit({ e: 'buy', to: p.id, ok: back > 0, sell: 1 });
  }
  pickup(p, id) { const d = this.drops.find(q => q.id === id); if (!d || Math.hypot(d.x - p.x, d.z - p.z) > 2.6) return; this.drops = this.drops.filter(q => q !== d); this.gotOf(p).prim = null; if (p.prim) this.drops.push({ id: this.nid++, w: p.prim, am: p.ammo[p.prim], x: p.x, y: p.y, z: p.z }); p.prim = d.w; p.ammo[d.w] = d.am || [WEAPONS[d.w].mag, WEAPONS[d.w].res]; p.cur = d.w; p.reload = 0; this.emit({ e: 'get', by: p.id, w: d.w }); }
  dropGun(p) { if (!p.prim) return; this.gotOf(p).prim = null; const [dx, , dz] = dirOf(p.yaw, 0); let x = p.x + dx * 1.6, z = p.z + dz * 1.6; if (cellAt(x, z) !== 0) { x = p.x; z = p.z; } this.drops.push({ id: this.nid++, w: p.prim, am: p.ammo[p.prim], x, y: groundAt(x, z, p.y + .3), z }); p.prim = null; p.cur = p.sec; }

  /* ---------- 설치와 해체 ---------- */
  beginAct(p) {
    if (this.phase !== 'live' && !(this.phase === 'end')) return; if (p.act) return;
    if (this.isAtt(p)) { if (p.core && this.core.st !== 'set' && this.phase === 'live' && p.ground && (inBox(p, ZONES.A) || inBox(p, ZONES.B))) { p.act = 'plant'; p.prog = 0; this.emit({ e: 'act', by: p.id, k: 'plant' }); } }
    else if (this.core.st === 'set' && Math.hypot(p.x - this.core.x, p.z - this.core.z) < 1.9 && Math.abs(p.y - this.core.y) < 1.2) { p.act = 'defuse'; p.prog = this.core.half ? RULES.defuse / 2 : 0; this.emit({ e: 'act', by: p.id, k: 'defuse' }); }
  }

  /* ---------- 스킬 ---------- */
  cast(p, k, d, c) {
    if (this.phase !== 'live' && this.phase !== 'end') return; const op = OPS[p.op], s = op[k]; if (!s || p.act) return;
    if (k === 'x') { if (p.ult < s.pts) return; p.ult = 0; } else { if (p.sk[k] <= 0) return; p.sk[k]--; }
    d = d && d.length === 3 ? d.map(Number) : dirOf(p.yaw, p.pitch); const ey = eyeOf(p), T = this.time, o = { own: p.id, team: p.team };
    const toss = (type, v, up, fuse) => this.ents.push({ id: this.nid++, type, ...o, x: p.x + d[0] * .5, y: ey - .1, z: p.z + d[2] * .5, vx: d[0] * v, vy: d[1] * v + up, vz: d[2] * v, t: T + fuse, c: c || 0, b: T });
    this.emit({ e: 'cast', by: p.id, id: s.id, k }); this.bots.noise(p, 14, 'cast');
    switch (s.id) {
      case 'fog': toss('fog', 17, 2.6, 1.6); break; case 'wisp': toss('wisp', 17, 0, .8); break; case 'ember': toss('ember', 15, 2.6, 2.5); break; case 'drum': toss('drum', 16, 2.4, 3); break;
      case 'veil': { const l = Math.hypot(d[0], d[2]) || 1; this.smokes.push({ id: this.nid++, k: 'veil', ...o, x: p.x + d[0] / l * 3.5, y: p.y, z: p.z + d[2] / l * 3.5, dx: d[0] / l, dz: d[2] / l, len: 22, b: T, t: T + 12 }); break; }
      case 'tide': { const h = ray(p.x, ey, p.z, d[0], d[1], d[2], 34), t = h ? Math.max(0, h.t - .5) : 34, x = p.x + d[0] * t, z = p.z + d[2] * t; this.smokes.push({ id: this.nid++, k: 'tide', ...o, x, y: 0, z, r: 9.5, b: T, t: T + 12 }); break; }
      case 'bell': { const x = p.x + d[0] * .9, z = p.z + d[2] * .9, ok = cellAt(x, z) === 0; this.zones.push({ id: this.nid++, k: 'bell', ...o, x: ok ? x : p.x, y: groundAt(ok ? x : p.x, ok ? z : p.z, p.y + .4), z: ok ? z : p.z, r: 2.2, b: T, t: T + 999 }); break; }
      case 'gale': if (p.bot) { const l = Math.hypot(d[0], d[2]) || 1; p.dashX = d[0] / l * 15; p.dashZ = d[2] / l * 15; p.dashT = .27; } break;
      case 'herb': this.zones.push({ id: this.nid++, k: 'herb', ...o, x: p.x, y: p.y, z: p.z, r: 5, b: T, t: T + 7 }); break;
      case 'comet': { const h = ray(p.x, ey, p.z, d[0], d[1], d[2], 42), t = h ? h.t - .4 : 42; const l = Math.hypot(d[0], d[2]) || 1; for (let i = 0; i < 3; i++) { const x = p.x + d[0] * t + d[0] / l * (i - 1) * 4.6 * (i ? 1 : 1), z = p.z + d[2] * t + d[2] / l * (i - 1) * 4.6; this.zones.push({ id: this.nid++, k: 'comet', ...o, x, y: 0, z, r: 4.6, b: T + i * .55, t: T + 1.5 + i * .55 }); } break; }
      case 'bigdrum': for (let i = 0; i < 3; i++) this.zones.push({ id: this.nid++, k: 'pulse', ...o, x: p.x, y: p.y, z: p.z, r: 99, b: T, t: T + .5 + i * 2 }); break;
      case 'gust': { const l = Math.hypot(d[0], d[2]) || 1, fx = d[0] / l, fz = d[2] / l; this.emit({ e: 'gust', x: p.x, y: p.y, z: p.z, dx: fx, dz: fz });
        this.smokes = this.smokes.filter(q => { const cx = q.k === 'veil' ? q.x + q.dx * 6 : q.x, cz = q.k === 'veil' ? q.z + q.dz * 6 : q.z, ax = cx - p.x, az = cz - p.z, L = Math.hypot(ax, az); return !(L < 22 && (L < 5 || (ax * fx + az * fz) / L > .6)); });
        for (const v of this.players) { if (!v.alive || v.team === p.team) continue; const ax = v.x - p.x, az = v.z - p.z, L = Math.hypot(ax, az); if (L < 17 && (ax * fx + az * fz) / (L || 1) > .74 && clear(p.x, ey, p.z, v.x, v.y + 1.2, v.z)) { v.slow = T + 2.2; this.hurt(v, 12, p, 'gust', 'body'); if (v.bot) { v.dashX = fx * 11; v.dashZ = fz * 11; v.dashT = .3; } else this.emit({ e: 'push', to: v.id, x: fx * 11, z: fz * 11 }); } } break; }
    }
  }
  smokeAt(x, y, z) { for (const s of this.smokes) { if (s.k === 'veil') continue; const a = x - s.x, b = y - s.y - (s.k === 'fog' ? .8 : 0), c = z - s.z; if (a * a + b * b + c * c < s.r * s.r) return s; } return null; }
  sees(ax, ay, az, bx, by, bz) { if (!clear(ax, ay, az, bx, by, bz)) return false; return !smokeCut(this.smokes, this.time, ax, ay, az, bx, by, bz); }
  land(e) {
    const T = this.time, o = { own: e.own, team: e.team }, by = this.get(e.own);
    if (e.type === 'fog') { this.smokes.push({ id: this.nid++, k: 'fog', ...o, x: e.x, y: Math.max(0, e.y - .3), z: e.z, r: 4.1, b: T, t: T + 15 }); }
    else if (e.type === 'ember') this.zones.push({ id: this.nid++, k: 'ember', ...o, x: e.x, y: groundAt(e.x, e.z, e.y + .2), z: e.z, r: 3.4, b: T, t: T + 6.5 });
    else if (e.type === 'drum') for (const q of [.5, 1.9]) this.zones.push({ id: this.nid++, k: 'pulse', ...o, x: e.x, y: e.y, z: e.z, r: 19, los: 1, b: T, t: T + q });
    else if (e.type === 'wisp') { this.emit({ e: 'flash', x: e.x, y: e.y, z: e.z }); for (const v of this.players) { if (!v.alive) continue; const ey = eyeOf(v), ax = e.x - v.x, ay = e.y - ey, az = e.z - v.z, L = Math.hypot(ax, ay, az), f = dirOf(v.yaw, v.pitch), dot = (ax * f[0] + ay * f[1] + az * f[2]) / (L || 1); if (L > 30 || dot < .05 || !this.sees(v.x, ey, v.z, e.x, e.y, e.z)) continue; const n = (.5 + 1.7 * Math.min(1, dot * 1.25)) * (L > 18 ? .7 : 1); v.blind = Math.max(v.blind, T + n); this.emit({ e: 'blind', to: v.id, n }); if (by && v.team !== by.team) by.fl = (by.fl || 0) + 1; } }
  }

  /* ---------- 한 걸음 ---------- */
  step(dt) {
    this.time += dt; const T = this.time; setGates(T);
    if (this.phase === 'wait' || this.phase === 'over') return;
    if (T >= this.until) {
      if (this.phase === 'buy') { this.phase = 'live'; this.until = T + (this.gun ? GUN.round : RULES.round); this.emit({ e: 'go' }); }
      else if (this.phase === 'live') { if (this.gun) this.gunTime(); else if (this.core.st === 'set') { this.boom(); } else if (this.players.some(p => p.act === 'plant')) this.until = T + .05; else this.endRound(1 - this.att, 'time'); }
      else if (this.phase === 'end') { const [a, b] = this.score; if (a >= this.toWin || b >= this.toWin) { this.phase = 'over'; this.emit({ e: 'over', w: a > b ? 0 : 1, score: [a, b] }); return; } this.nextRound(); }
    }
    this.bots.step(dt);
    for (const p of this.players) {
      if (p.bot) { if (p.slT > 0 && !p.sld && this.phase !== 'buy') this.bots.noise(p, 17, 'step'); p.sld = p.slT > 0; } p.cr += (crTo(p.sld, p.crouch || p.act) - p.cr) * Math.min(1, dt * 11); if (!p.alive) continue;
      if (p.reload && T >= p.reload) { const w = WEAPONS[p.cur], a = p.ammo[p.cur]; if (w && a) { const n = Math.min(w.mag - a[0], a[1]); a[0] += n; a[1] -= n; } p.reload = 0; }
      if (this.phase !== 'buy' && p.ground && !p.crouch && !p.walk) { const v = Math.hypot(p.vx, p.vz); if (v > 3.6) { p.stepD = (p.stepD || 0) + v * dt; if (p.stepD > 2.2) { p.stepD = 0; this.bots.noise(p, 15, 'step'); } } }
      if (this.core.st === 'drop' && this.isAtt(p) && Math.hypot(p.x - this.core.x, p.z - this.core.z) < 1.1 && Math.abs(p.y - this.core.y) < 1.4) { p.core = true; this.core.st = 'none'; this.emit({ e: 'core', k: 'get', by: p.id }); }
      for (const o of this.orbs) if (o.on && this.phase === 'live' && Math.hypot(p.x - o.x, p.z - o.z) < .9 && Math.abs(p.y - o.y + .6) < 1.6 && p.ult < OPS[p.op].x.pts) { o.on = false; p.ult++; this.emit({ e: 'orb', by: p.id }); }
      if (p.act) {
        p.prog += dt;
        if (p.act === 'plant') { if (!(inBox(p, ZONES.A, .3) || inBox(p, ZONES.B, .3)) || this.phase !== 'live') p.act = null; else if (p.prog >= RULES.plant) { p.act = null; p.core = false; p.ult = Math.min(OPS[p.op].x.pts, p.ult + 1); this.core = { st: 'set', x: p.x, y: p.y, z: p.z, t: T + RULES.fuse, half: false, site: inBox(p, ZONES.A, .4) ? 'A' : 'B' }; this.until = T + RULES.fuse; for (const q of this.players) if (this.isAtt(q)) q.credits = Math.min(RULES.max, q.credits + RULES.plantPay); this.emit({ e: 'core', k: 'set', by: p.id, site: this.core.site, x: p.x, y: p.y, z: p.z }); this.bots.planted(); this.check(); } }
        else if (Math.hypot(p.x - this.core.x, p.z - this.core.z) > 2.2 || this.core.st !== 'set') p.act = null;
        else { if (!this.core.half && p.prog >= RULES.defuse / 2) { this.core.half = true; this.emit({ e: 'half' }); } if (p.prog >= RULES.defuse) { p.act = null; this.core.st = 'off'; p.ult = Math.min(OPS[p.op].x.pts, p.ult + 1); this.emit({ e: 'core', k: 'off', by: p.id }); if (this.phase === 'live') this.endRound(1 - this.att, 'defuse'); } }
      }
    }
    // 던진 것들
    for (const e of this.ents) {
      const g = e.type === 'wisp' ? 0 : 13; if (e.type === 'wisp') { const a = T - e.b, k = a > .16 ? 3.1 * (e.c < 0 ? 1 : -1) * dt : 0, c = Math.cos(k), s = Math.sin(k), vx = e.vx; e.vx = vx * c + e.vz * s; e.vz = -vx * s + e.vz * c; }
      e.vy -= g * dt; const v = Math.hypot(e.vx, e.vy, e.vz), l = v * dt; if (l > 1e-5) { const h = ray(e.x, e.y, e.z, e.vx / v, e.vy / v, e.vz / v, l + .12);
        if (h) { if (h.ny > .5 && e.type !== 'wisp') { e.y += .02; e.dead = 1; if (e.type === 'fog' || e.type === 'ember' || e.type === 'drum') { this.land(e); } } else { const q = 2 * (e.vx * h.nx + e.vy * h.ny + e.vz * h.nz), b = .45; e.vx = (e.vx - q * h.nx) * b; e.vy = (e.vy - q * h.ny) * b; e.vz = (e.vz - q * h.nz) * b; } }
        else { e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; } }
      if (!e.dead && T >= e.t) { e.dead = 1; this.land(e); } if (e.y < -3) e.dead = 1;
    }
    this.ents = this.ents.filter(e => !e.dead); this.smokes = this.smokes.filter(s => s.t > T);
    // 바닥 효과
    for (const z of this.zones) {
      const own = this.get(z.own);
      if (z.k === 'ember') for (const p of this.players) { if (p.alive && Math.hypot(p.x - z.x, p.z - z.z) < z.r && Math.abs(p.y - z.y) < 1.4 && (p.team !== z.team || p.id === z.own)) { p.burn = (p.burn || 0) + dt; if (p.burn > .25) { p.burn = 0; this.hurt(p, 8, own, 'ember', 'body', z.x, z.z); } } }
      else if (z.k === 'herb') { for (const p of this.players) if (p.alive && p.team === z.team && Math.hypot(p.x - z.x, p.z - z.z) < z.r && p.hp < 100 && T - (p.lastHurt || 0) > .6) p.hp = Math.min(100, p.hp + 11 * dt); }
      else if (z.k === 'bell' && T > z.b + 1.2) { for (const p of this.players) if (p.alive && p.team !== z.team && Math.hypot(p.x - z.x, p.z - z.z) < z.r && Math.abs(p.y - z.y) < 1.5) { z.t = 0; p.slow = T + 3; p.reveal = T + 3; this.emit({ e: 'ring', x: z.x, y: z.y, z: z.z, v: p.id }); this.hurt(p, 15, own, 'bell', 'leg', z.x, z.z); this.bots.intel(z.team, p); break; } }
      else if (z.k === 'pulse' && T >= z.t) { this.emit({ e: 'pulse', x: z.x, y: z.y, z: z.z, r: z.r, team: z.team }); for (const p of this.players) if (p.alive && p.team !== z.team && Math.hypot(p.x - z.x, p.z - z.z) < z.r && (!z.los || clear(z.x, z.y + .5, z.z, p.x, p.y + 1.2, p.z))) { p.reveal = Math.max(p.reveal, T + (z.los ? 1 : 1.2)); this.bots.intel(z.team, p); } }
      else if (z.k === 'comet' && T >= z.t) { this.emit({ e: 'blast', x: z.x, y: .3, z: z.z, r: z.r }); for (const p of this.players) { if (!p.alive || (p.team === z.team && p.id !== z.own)) continue; const L = Math.hypot(p.x - z.x, p.z - z.z); if (L < z.r) this.hurt(p, 135 * (1 - L / z.r * .75), own, 'comet', 'body', z.x, z.z); } }
    }
    this.zones = this.zones.filter(z => z.t > T);
  }
  // 라운드를 먼저 끝낸 뒤 폭발에 휩쓸린 사람을 처리한다 (점수가 두 번 오르지 않게)
  boom() { const c = this.core; c.st = 'boom'; this.emit({ e: 'boom', x: c.x, y: c.y, z: c.z }); this.endRound(this.att, 'boom'); for (const p of [...this.players]) if (p.alive) { const L = Math.hypot(p.x - c.x, p.z - c.z); if (L < RULES.coreRadius) { p.hp = Math.max(0, p.hp - Math.round(260 * (1 - L / RULES.coreRadius))); if (p.hp <= 0) this.kill(p, null, 'core', 'body'); } } }

  /* ---------- 화면으로 보내는 상태 ---------- */
  snap(forId) {
    const r = v => Math.round(v * 100) / 100, f = v => Math.round(v * 1000) / 1000, T = this.time, me = this.get(forId);
    const s = { t: Math.round(T * 1e4) / 1e4, ph: this.phase, u: r(this.until), rn: this.roundNo, sc: this.score, at: this.att, tw: this.toWin, g: this.gun ? 1 : 0,
      p: this.players.map(p => [p.id, f(p.x), f(p.y), f(p.z), f(p.yaw), f(p.pitch), (p.alive ? 1 : 0) | (p.crouch ? 2 : 0) | (p.ground ? 0 : 4) | (p.ads ? 8 : 0) | (p.core ? 16 : 0) | (p.act ? 32 : 0) | (p.reload ? 64 : 0) | (p.reveal > T ? 128 : 0) | (p.blind > T ? 256 : 0) | (p.sld ? 512 : 0), Math.ceil(p.hp), p.armor, p.cur, r(p.vx), r(p.vz)]),
      en: this.ents.map(e => [e.id, e.type, r(e.x), r(e.y), r(e.z), e.team]), sm: this.smokes.map(q => ({ id: q.id, k: q.k, x: r(q.x), y: r(q.y), z: r(q.z), r: q.r, dx: q.dx && r(q.dx), dz: q.dz && r(q.dz), len: q.len, b: r(q.b), e: r(q.t), tm: q.team })),
      zn: this.zones.filter(z => z.k !== 'pulse').map(z => [z.id, z.k, r(z.x), r(z.y), r(z.z), z.r, z.team, r(z.b), r(z.t)]), dr: this.drops.map(d => [d.id, d.w, r(d.x), r(d.y), r(d.z)]), or: this.orbs ? this.orbs.filter(o => o.on).map(o => [o.id, o.x, o.y, o.z]) : [],
      co: [this.core ? this.core.st : 'none', this.core ? r(this.core.x) : 0, this.core ? r(this.core.y) : 0, this.core ? r(this.core.z) : 0, this.core ? r(this.core.t) : 0, this.core && this.core.half ? 1 : 0, this.core && this.core.site || ''] };
    if (me) s.me = { hp: Math.ceil(me.hp), ar: me.armor, cr: me.credits, am: me.ammo[me.cur] || null, pr: me.prim, se: me.sec, cu: me.cur, got: this.phase === 'buy' && !this.gun ? (g => [g.prim ? g.prim.w : 0, g.sec ? g.sec.w : 0, g.arm ? g.arm.id : 0, g.q, g.e])(this.gotOf(me)) : 0, q: me.sk.q, e: me.sk.e, u: me.ult, act: me.act, pg: r(me.prog), rl: me.reload ? r(me.reload) : 0, sl: me.slow > T ? 1 : 0, tm: this.players.filter(p => p.team === me.team).map(p => [p.id, p.credits, p.prim || p.sec, p.ult]) };
    return s;
  }
  roster() { return this.players.map(p => ({ id: p.id, name: p.name, team: p.team, op: p.op, skin: p.skin, bot: p.bot, k: p.k, d: p.d, a: p.a, ult: p.ult })); }
}
// 안개가 시야를 가리는지 (화면과 봇이 함께 쓴다)
export function smokeCut(list, T, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1;
  for (const s of list) {
    if (s.k === 'veil') { const x = s.dx, z = s.dz, a = (ax - s.x) * -z + (az - s.z) * x, b = (bx - s.x) * -z + (bz - s.z) * x; if (a * b > 0) continue; const t = a / ((a - b) || 1e-6), hx = ax + dx * t, hz = az + dz * t, u = (hx - s.x) * x + (hz - s.z) * z; if (u > -.5 && u < Math.min(s.len, (T - s.b) * 30) && ay + dy * t < s.y + 4.6) return true; continue; }
    const r = s.r * Math.min(1, (T - s.b) * 2.2) * .92, cy = s.y + (s.k === 'fog' ? .8 : 0), t = Math.max(0, Math.min(1, ((s.x - ax) * dx + (cy - ay) * dy + (s.z - az) * dz) / (L * L))), ux = ax + dx * t - s.x, uy = ay + dy * t - cy, uz = az + dz * t - s.z; if (ux * ux + uy * uy + uz * uz < r * r) { if (L < 2.4) continue; return true; }
  }
  return false;
}
