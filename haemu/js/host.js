// 방장: 대기실과 경기 진행. 혼자 할 때도 같은 길로 돈다
import { Sim } from './sim.js';
import { Room } from './net.js';
import { OPS, OP_IDS, GUN, cleanSkin } from './config.js';
import { useMap, MAPS } from './map.js';
export const mapOf = o => { const l = MAPS[o && o.mode === 'gun' ? 'gun' : 'plan']; return o && l.includes(o.map) ? o.map : l[0]; }; // 그 방식에 없는 맵이면 첫 맵
export const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>&"]/g, '').trim().slice(0, 10);
const LOUD = new Set(['shot', 'hit', 'ouch', 'rl', 'cast', 'blast', 'flash', 'blind', 'pulse', 'ring', 'gust', 'push']); // 빨리 돌리는 동안에는 소리와 불꽃을 내지 않는다
export class Host {
  constructor({ name, key, op, opt, skin }) { this.me = 'p0'; this.opt = { mode: 'gun', size: 5, level: 'normal', toWin: 5, win: 10, aim: GUN.aim, cus: 0, hop: 1, still: 1, sure: 1, fill: true, ...opt }; this.L = [{ id: 'p0', name, team: 0, op, skin: cleanSkin(skin), host: true }]; this.keys = new Map([[key, 'p0']]); this.n = 1; this.st = 'lobby'; this.on = {}; this.sq = {}; this.acc = 0; this.la = 0; this.ra = 0; this.ev = 0; }
  async open(keep) { const r = this.room = new Room(); r.on.join = (q, m) => this.join(m); r.on.ready = id => this.hello(id); r.on.msg = (id, m) => this.msg(id, m); r.on.leave = id => this.leave(id); this.code = await r.open(keep); this.iv = setInterval(() => r.sweep(), 2000); this.push(); return this.code; }
  data(you) { return { t: 'lobby', you, code: this.code || '', st: this.st, opt: this.opt, L: this.L }; }
  push() { for (const t of [0, 1]) this.opt.size = Math.max(this.opt.size, this.L.filter(p => p.team === t).length); this.on.lobby && this.on.lobby(this.data(this.me)); if (this.room) for (const id of this.room.c.keys()) this.room.send(id, JSON.stringify(this.data(id))); }
  hello(id) { this.room.send(id, JSON.stringify(this.data(id))); if (this.st === 'game') this.room.send(id, JSON.stringify({ t: 'start', you: id, r: this.sim.roster(), opt: this.opt })); else this.push(); }
  join(m) { const id = this.seat(m); if (id) { const s = cleanSkin(m.skin), p = this.L.find(q => q.id === id), g = this.st === 'game' && this.sim.get(id); if (p) p.skin = s; if (g) g.skin = s; } return id; }
  seat(m) {
    const name = cleanName(m.name) || '손님', k0 = String(m.key || '').slice(0, 40), key = this.keys.get(k0) === this.me ? k0 + '+' : k0, old = this.keys.get(key); if (this.st === 'game') { const S = this.sim; if (old && S.get(old)) { S.toHuman(old, name); this.sq[old] = 0; this.rd = 1; if (!this.L.some(p => p.id === old)) { const p = S.get(old); this.L.push({ id: old, name, team: p.team, op: p.op }); } return old; } const hu = t => S.players.filter(p => p.team === t && !p.bot).length, B = S.players.filter(p => p.bot).sort((a, b) => hu(a.team) - hu(b.team))[0]; if (!B) { this.room.why = '경기가 이미 꽉 찼습니다. 끝나면 다시 들어와 주세요.'; return null; } S.toHuman(B.id, name); this.keys.set(key, B.id); this.L.push({ id: B.id, name, team: B.team, op: B.op }); this.sq[B.id] = 0; this.rd = 1; return B.id; }
    if (old && this.L.some(p => p.id === old)) { this.L.find(p => p.id === old).name = name; return old; } if (this.L.length >= 10) { this.room.why = '방이 가득 찼습니다.'; return null; } const id = 'p' + this.n++, c = t => this.L.filter(p => p.team === t).length, team = c(1) < c(0) ? 1 : c(0) < 5 ? 0 : 1, used = this.L.filter(p => p.team === team).map(p => p.op); this.keys.set(key, id); this.L.push({ id, name, team, op: OPS[m.op] && !used.includes(m.op) ? m.op : OP_IDS.find(o => !used.includes(o)) || OP_IDS[0] }); return id;
  }
  leave(id) { this.L = this.L.filter(p => p.id !== id); if (this.st === 'game') { this.sim.toBot(id); this.rd = 1; } this.push(); }
  msg(id, m) {
    if (this.st === 'game') { if (m.t === 'm') { if (!(m.i > (this.sq[id] || 0))) return; this.sq[id] = m.i; } this.sim.handle(id, m); if (m.t === 'op') this.rd = 1; return; }
    const p = this.L.find(q => q.id === id); if (!p) return; if (m.t === 'team' && (m.v === 0 || m.v === 1) && this.L.filter(q => q.team === m.v).length < 5) p.team = m.v; else if (m.t === 'op' && OPS[m.op]) p.op = m.op; else if (m.t === 'name') p.name = cleanName(m.v) || p.name; else return; this.push();
  }
  set(k, v) { this.opt[k] = v; this.push(); } kick(id) { const q = this.room && this.room.c.get(id); if (q) { this.room.send(id, '{"t":"no","why":"방장이 내보냈습니다."}'); setTimeout(() => { q.c.close(); q.end(); }, 250); } }
  canStart() { if (this.opt.fill) return true; return [0, 1].every(t => this.L.some(p => p.team === t)); }
  start() { const o = this.opt; useMap(mapOf(o)); const s = this.sim = new Sim({ ...o, toWin: o.mode === 'gun' ? o.win : o.toWin }); for (const p of this.L) s.addPlayer({ id: p.id, name: p.name, team: p.team, op: p.op, skin: p.skin }); s.start(); this.st = 'game'; this.acc = 0; this.la = this.ra = 1; this.sq = {}; const r = s.roster(); this.on.start && this.on.start({ you: this.me, r }); if (this.room) for (const id of this.room.c.keys()) this.room.send(id, JSON.stringify({ t: 'start', you: id, r, opt: this.opt })); }
  toLobby() { this.st = 'lobby'; this.sim = null; this.game = null; const ids = this.room ? new Set([...this.room.c.keys()]) : new Set(); this.L = this.L.filter(p => p.id === this.me || ids.has(p.id)); this.push(); }
  send(m) { if (this.st === 'game') { this.sim.handle(this.me, m); if (m.t === 'op') this.rd = 1; } }
  // fast: 봇 대전에서 쓰러진 뒤 남은 싸움을 빨리 돌린다. 라운드가 끝나면 저절로 풀린다
  tick(dt) {
    const s = this.sim; if (this.st !== 'game' || !s) return; if (this.fast && (this.room || s.phase !== 'live' || !this.game || this.game.alive)) this.fast = 0; if (this.fast) dt = Math.min(.3, dt * 10); this.acc = Math.min(.3, this.acc + dt); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; s.step(1 / 60); } const ev = this.fast ? s.ev.filter(e => !LOUD.has(e.e)) : s.ev; s.ev = []; const G = this.game, R = this.room && this.room.c.size ? this.room : null, fresh = ev.some(e => e.e === 'round'); if (ev.some(e => e.e === 'kill' || e.e === 'round' || e.e === 'orb')) this.rd = 1; this.la += dt; this.ra += dt;
    if (G && (this.la >= 1 / 30 || fresh)) { this.la = fresh ? 0 : Math.min(this.la - 1 / 30, .03); G.snap(s.snap(this.me), this.acc); } const sendS = R && (this.ra >= 1 / 20 || fresh); if (sendS) this.ra = fresh ? 0 : Math.min(this.ra - 1 / 20, .04);
    if (R) { const all = ev.filter(e => !e.to && e.tm === undefined), one = ev.filter(e => e.to || e.tm !== undefined), base = all.length ? JSON.stringify(all) : '', cache = {}; for (const id of R.c.keys()) { if (sendS) { R.send(id, JSON.stringify({ t: 's', s: s.snap(id) })); } const tm = (s.get(id) || {}).team, mine = one.filter(e => e.to === id || e.tm === tm && !e.to); if (mine.length) R.send(id, `{"t":"e","e":${JSON.stringify(all.concat(mine))}}`); else if (base) R.send(id, cache.b ||= `{"t":"e","e":${base}}`); } }
    if (G && ev.length) { const tm = (s.get(this.me) || {}).team; G.events(ev.filter(e => e.to ? e.to === this.me : e.tm === undefined || e.tm === tm)); } this.rt = (this.rt || 0) - dt; if (this.rd && this.rt <= 0) { this.rd = 0; this.rt = .4; const r = s.roster(); if (G) G.setRoster(r); if (R) R.all(JSON.stringify({ t: 'r', r })); }
  }
  close() { clearInterval(this.iv); this.room && this.room.close(); this.st = 'closed'; this.sim = null; }
}
