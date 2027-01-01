// 요원함의 시연: 경기를 돌리는 규칙(sim.js)을 작게 열어 진짜 스킬을 쓰고, 경기와 같은 효과(cast.js, fx.js)로 그린다. 장면은 scenes.js에 있다
import * as T from '../lib/three.module.min.js';
import { OPS, WEAPONS, TOSS, PLATE, gait } from './config.js';
import { Sim } from './sim.js';
import { moveBody, trace, dirOf, eyeOf } from './combat.js';
import { setWalls, groundAt, ray } from './map.js';
import { SIGN, SIGNS } from './signs.js';
import { CastFx } from './cast.js';
import { crowd } from './actors.js';
import { GUNS, thingGeo } from './guns.js';
import { HELD } from './view.js';
import { lin } from './fx.js';
import { audio } from './audio.js';
import { SCENES } from './scenes.js';
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2, wrap = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI, D2 = Math.PI / 180;
const GC = {}; for (const k in GUNS) GC[k] = lin(GUNS[k].c);
// 선창의 한 자리. 장면은 f(앞으로 몇 m), s(요원의 왼쪽, 곧 바다 쪽으로 몇 m)로 적는다
const O = { x: 43, z: 55.8 }, XZ = (f, s = 0) => [O.x - f, O.z + s], yawOf = (df, ds) => Math.atan2(df, -ds);
const STILL = { dyaw: 0, dpitch: 0, speed: 0, mx: 0, mz: 0, vy: 0, ground: true, land: 0, jump: 0, ads: false, reload: 0, act: null, crouch: 0, slide: 0, hidden: false };
const NAME = { blind: '눈부심', slow: '느려짐', root: '묶임', ice: '얼음 속', frz: '얼어붙음', reveal: '드러남', hide: '숨음', mist: '발소리 없음' };
const el = (tag, cls, html) => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; };
export class Demo {
  constructor(stage, vm) { this.st = stage; this.g = stage.g; this.fx = stage.fx; this.vm = vm; this.cf = new CastFx(this.fx); this.rate = 1; this.eyes = 0; this.on = false; this.who = []; this.nums = []; this.ears = []; this.rings = []; this.GH = new Map(); this.runs = 0; }
  // el: { over 이름표를 얹을 곳, caps 설명 한 줄, veil 장면이 바뀔 때 덮는 막, bar 얼마나 지났는지 알리는 줄, used(칸) 스킬을 쓴 순간 }
  mount(e) { this.el = e; }
  set(op, k) { if (this.on && this.op === op && this.k === k) return; this.op = op; this.k = k; this.id = OPS[op][k].id; this.runs = 0; this.begin(); }
  again() { this.runs = 0; this.begin(); }
  look(v) { this.eyes = v ? 1 : 0; this.again(); }
  begin() {
    this.clean(); this.on = true; this.g.world.open(1); this.T = 0; this.out = 0; this.cf.vol = this.runs++ ? .3 : .65; // 되풀이할 때는 소리를 줄인다
    const S = this.S = new Sim({ fill: false }); S.bots = new Proxy({}, { get: () => () => {} }); S.check = () => {}; Object.assign(S, { phase: 'live', until: 1e9, time: 100, orbs: [], roundNo: 1, core: { st: 'none', x: 0, y: 0, z: 0, t: 0, half: false } });
    this.L = []; this.C = []; this.Z = []; this.pose = null; this.len = 6; this.free = Object.values(this.st.A); this.me = this.pawn(this.op, 0, 0, 0);
    SCENES[this.id](this); this.L.sort((a, b) => a[0] - b[0]); this.C.sort((a, b) => a.t - b.t); for (const w of this.who) { w.hp = w.p.hp + w.p.armor; w.ar = w.p.armor; } this.el.caps.textContent = '';
    if (this.eyes) { const v = this.vm; v.look.stop(2); v.setOp(this.op); v.setGun(this.me.p.cur, 1, {}); v.eq = 1; v.dr = 9; this.yw = this.me.p.yaw; for (let i = 0; i < 12; i++) v.update(1 / 60, STILL); }
  }
  stop() { if (!this.on) return; this.clean(); this.on = false; this.g.world.open(0); this.g.cam.aspect = -1; } // 다음 화면이 렌즈를 다시 맞춘다
  clean() { setWalls([]); this.fx.clear(); this.cf.clear(); for (const e of this.nums) e.remove(); for (const q of this.ears) q.n && q.n.remove(); for (const w of this.who) w.tag && w.tag.remove(); this.nums = []; this.ears = []; this.rings = []; this.who = []; this.GH.clear(); for (const [op, a] of Object.entries(this.st.A)) { a.setOp(op); a.alive(); a.cg = a.hk = ''; a.full = 0; a.sure = false; a.hide(); } }
  /* ---------- 장면을 적는 말 ---------- */
  // 사람을 세운다. team 0 우리 편, 1 적
  pawn(op, team, f, s, o = {}) {
    const S = this.S, id = this.who.length ? 'w' + this.who.length : 'me', i = this.free.indexOf(this.st.A[op]), A = this.free.splice(i < 0 ? this.free.length - 1 : i, 1)[0], p = S.addPlayer({ id, name: OPS[op].name, team, op, skin: {}, bot: true }), cur = o.gun || 'swell';
    Object.assign(p, { alive: true, hp: 100, armor: op === 'taegeon' ? 20 : 0, cur, prim: null, ammo: { [cur]: [99, 99] }, sk: { q: 9, e: 9 }, ult: 7, actor: A, pitch: 0 }); const w = { p, A, id, path: [], aim: null, gun: 0, yaw: 0 }; this.put(w, f, s); p.yaw = w.yaw = yawOf(...(o.dir || (team ? [-1, 0] : [1, 0]))); if (o.hp) p.hp = o.hp; A.setOp(op); A.alive(); A.cg = A.hk = ''; A.pd = undefined; A.vt = 0; A.show = A.sure = true; this.who.push(w); return w;
  }
  foe(op, f, s, o) { return this.pawn(op, 1, f, s, o); }
  pal(op, f, s, o) { return this.pawn(op, 0, f, s, o); }
  put(w, f, s = 0) { const [x, z] = XZ(f, s); Object.assign(w.p, { x, y: groundAt(x, z, 1), z }); }
  xyz(f, y, s) { const [x, z] = XZ(f, s); return { x, y, z }; }
  way(f, y, s) { const l = Math.hypot(f, y, s); return [-f / l, y / l, s / l]; }
  at(t, f) { this.L.push([t, f]); }
  say(t, s) { this.at(t, () => { const c = this.el.caps; c.textContent = s; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); }); }
  // 카메라: 점들 P가 화면에 꽉 차게 잡는다. a 돌린 각도(0 뒤에서, 90 바다에서 옆을, 180 앞에서), e 내려다보는 각도, d 옮겨 가는 시간
  // lo, hi: 선창 양 끝의 모퉁이 집에 가리지 않는 각도. 땅에 놓인 점마다 집 모서리를 비켜 가는 각도를 잰다
  cam(t, P, a, e, d = .9) { const G = P.filter(q => q[1] < .1), ok = a > 30, lo = ok ? Math.max(...G.map(q => Math.atan2(4.45 - q[2], 4.8 + q[0]))) / D2 : -90, hi = ok ? 180 - Math.max(...G.map(q => Math.atan2(4.45 - q[2], 18.8 - q[0]))) / D2 : 180; this.C.push({ t, P, a, e, d, lo, hi }); }
  go(t, w, path, o = {}) { this.at(t, () => { w.path = path.map(q => XZ(...q)); w.last = null; w.walk = !!o.walk; if (!o.keep) w.aim = null; }); }
  slow(a, b, k) { this.Z.push([a, b, k]); } // a초부터 b초까지 k배로 느리게
  watch(t, w, q) { this.at(t, () => { w.aim = q; }); }
  turn(t, w, df, ds) { this.at(t, () => { w.aim = null; w.yaw = yawOf(df, ds); }); }
  // n발을 쏜다. off 옆으로 빗나가게, loose 흩어짐
  fire(t, w, q, n = 3, o = {}) { const gap = o.gap || 1 / WEAPONS[w.p.cur].rate; this.at(t - .3, () => { w.aim = q; w.gun = 1; }); for (let i = 0; i < n; i++) this.at(t + i * gap, () => this.shoot(w, q, o)); this.at(t + n * gap + .45, () => { w.gun = 0; }); }
  // 스킬: 몸짓을 먼저 하고, 손을 떠나는 순간에 진짜 스킬이 나간다. 그 순간을 돌려준다
  cast(t, k, d, o = {}) {
    const w = o.by || this.me, p = w.p, id = OPS[p.op][k].id, G = SIGN[SIGNS[id]], F = this.fx; if (id === 'hawk') w.perch = 1; if (w === this.me) this.slow(t, t + G.r + .06, .62); // 몸짓이 눈에 들어오게
    this.at(t, () => { w.A.sign(id, 1); w.A.hk = HELD[id] || ''; w.gun = 0; w.use = id; if (d && !(id === 'gale' && this.self(w))) { const q = this.dir(w, d, id); w.aim = null; w.yaw = Math.atan2(-q[0], -q[2]); } });
    this.at(t + G.r, () => {
      w.A.hk = ''; w.use = ''; w.perch = 0; if (!p.alive || p.ice > this.S.time) return; const n = this.S.nid, h = w.A.palm(); this.S.cast(p, k, this.dir(w, d, id), o.c || 0); if (w === this.me) { this.el.used && this.el.used(k); if (this.eyes) this.vm.throwIt(id); }
      const e = this.S.ents.find(x => x.id >= n); if (!e) return; if (e.type === 'hawk') { const a = F.obj.get('pre' + w.id); if (a) { const { at, yw, pt, rl, ph } = a; Object.assign(F.thing('e' + e.id, thingGeo('hawk')), { at, yw, pt, rl, ph }); } } else F.thing('e' + e.id, thingGeo(HELD[id] || e.type), { noShadow: 1 }).last = h && !(this.eyes && w === this.me) ? [h.x, h.y, h.z] : [e.x, e.y, e.z];
    }); return t + G.r;
  }
  // 어디로 던질지. [f, s] 그 자리에 떨어지도록 올려 잡는다. [f, 위, s] 그쪽으로 곧장
  dir(w, d, id) {
    const p = w.p; if (!d) return dirOf(p.yaw, 0); if (d.length === 3) return this.way(...d); const [x, z] = XZ(...d), dx = x - p.x, dz = z - p.z, L = Math.hypot(dx, dz) || 1, ey = eyeOf(p), q = TOSS[id]; if (!q || id === 'wisp') { const y = groundAt(x, z, 1) - ey, l = Math.hypot(L, y); return [dx / l, y / l, dz / l]; }
    let b = 0, bd = 9; for (let a = -.9; a < .9; a += .02) { let r = .5 * Math.cos(a), y = ey - .1, t = 0, u = Math.sin(a) * q[0] + q[1]; const v = Math.cos(a) * q[0]; while (y > .05 && t < q[3]) { u -= q[2] * .02; y += u * .02; r += v * .02; t += .02; } const e = Math.abs(r - L) + (t >= q[3] ? .8 : 0); if (e < bd) { bd = e; b = a; } } const c = Math.cos(b); return [dx / L * c, Math.sin(b), dz / L * c];
  }
  // 미리 세워 둔 쇠벽, 안개, 바닥
  wall(f, s, yaw = 90, team = 0) { this.S.walls.push({ id: this.S.nid++, own: 'x', team, ...this.xyz(f, 0, s), yaw: yaw * D2, w: PLATE.w, h: PLATE.h, b: this.S.time - 3, t: 1e9, hp: PLATE.hp, max: PLATE.hp, k: 'plate' }); }
  smoke(t, k, f, s, team, old = 0) { this.at(t, () => this.S.smokes.push({ id: this.S.nid++, k, own: 'x', team, ...this.xyz(f, 0, s), r: 4.1, b: this.S.time - old, t: this.S.time + 15 })); }
  zone(t, k, f, s, team, life, r, old = 0) { this.at(t, () => this.S.zones.push({ id: this.S.nid++, k, own: 'x', team, ...this.xyz(f, 0, s), r, b: this.S.time - old, t: this.S.time + life })); }
  /* ---------- 한 걸음 ---------- */
  self(w) { return this.eyes && w === this.me; } // 내 눈으로 볼 때의 나: 옆으로 움직여도 눈은 적에게 둔다
  // 겨눌 곳: 사람의 가슴, 허깨비('ghost'), [f, 위, s]
  spot(q) { if (q === 'ghost') q = this.S.decoys[0]; if (!q) return null; if (Array.isArray(q)) { const v = this.xyz(...q); return [v.x, v.y, v.z]; } const p = q.p || q; return [p.x, p.y + 1.2 - .34 * (p.cr || 0), p.z]; }
  shoot(w, q, o) {
    const S = this.S, p = w.p, m = this.spot(q); if (!p.alive || !m || p.ice > S.time || p.blind > S.time) return; const g = WEAPONS[p.cur], e = [p.x, eyeOf(p), p.z], L = o.loose ?? .10, n = [m[0] - e[0], m[1] - e[1], m[2] - e[2]], l = Math.hypot(...n), k = ((o.off || 0) + (Math.random() - .5) * L) / l, [x, , z] = n; n[0] -= z * k; n[2] += x * k; n[1] += (Math.random() - .5) * L; const r = Math.hypot(...n); for (let i = 0; i < 3; i++) n[i] /= r;
    const h = trace(S.decoys.length ? S.players.concat(S.decoys) : S.players, p, ...e, ...n, g, 60); S.fire(p, { o: e, r: [[h.x, h.y, h.z]], h: h.p ? [[h.p.id, h.part, h.d, h.mul]] : [] });
  }
  step(h) {
    const S = this.S, t = this.T += h; while (this.L.length && this.L[0][0] <= t) this.L.shift()[1](); const n = S.time;
    for (const w of this.who) {
      const p = w.p; if (!p.alive) continue; w.every && w.every(t, h); const o = { crouch: false, walk: !!w.walk, jump: !!w.hop, mul: (WEAPONS[p.cur].speed || 1) * gait(p.op, p.slow > n, p.mist > n, p.hide > n) }; w.hop = 0; let mx = 0, mz = 0;
      const q = w.path[0]; if (q && !(p.root > n) && !(p.ice > n)) { const dx = q[0] - p.x, dz = q[1] - p.z, l = Math.hypot(dx, dz), b = w.last; if (l < .2 || b && b[2] === q && b[0] * dx + b[1] * dz < 0) { w.path.shift(); w.last = null; } else { mx = dx / l; mz = dz / l; w.last = [mx, mz, q]; } }
      let pt = 0; const a = w.aim && !(p.blind > n) && this.spot(w.aim); if (a) { const ax = a[0] - p.x, az = a[2] - p.z; w.yaw = Math.atan2(-ax, -az); pt = Math.atan2(a[1] - eyeOf(p), Math.hypot(ax, az)); } else if (this.self(w)) { if (!w.use && (mx || mz || w.path.length || w.back)) { const f = this.who.find(q => q.p.team === 1 && q.p.alive), F = this.xyz(40, 0, 0), g = f ? f.p : F; w.back = 1; w.yaw = Math.atan2(p.x - g.x, p.z - g.z); } } else if (mx || mz) w.yaw = Math.atan2(-mx, -mz); const k = 1 - Math.exp(-h * 12); p.yaw = wrap(p.yaw + wrap(w.yaw - p.yaw) * k); p.pitch += (pt - p.pitch) * k;
      if (p.ice > n) { p.vx = p.vz = 0; mx = mz = 0; } moveBody(p, mx, mz, o, h);
    }
    S.step(h); for (const e of S.ev.splice(0)) this.event(e);
  }
  event(e) {
    const S = this.S, p = S.get(e.by), v = S.get(e.v), F = this.fx, own = this.eyes && p === this.me.p; this.log && this.log(e); this.cf.event(e, p, v, false, (e.team ?? (p ? p.team : 0)) === 0);
    if (e.e === 'kill' && v) v.actor.die(p ? v.x - p.x : 1, p ? v.z - p.z : 0); if (e.e !== 'shot' || !p) return;
    const w = WEAPONS[e.w], A = p.actor, c = GC[e.w], o = e.o, m = own ? this.muzzle() : [A.mz.x, A.mz.y, A.mz.z]; A.flash = .3; A.rig.kick = 1; if (own) this.vm.kick(w.kick, false); this.cf.at(e.w, ...o, { g: w.quiet ? .6 : .8, far: 70, ref: 7 });
    for (const r of e.r) { const d = [r[0] - o[0], r[1] - o[1], r[2] - o[2]], L = Math.hypot(...d) || 1; for (let i = 0; i < 3; i++) d[i] /= L; F.muzzle(...m, d, c, false, own); F.tracer(...m, ...r, c, w.quiet); const q = ray(...o, ...d, L + .35); if (q && Math.abs(q.t - L) < .4) F.impact(o[0] + d[0] * q.t, o[1] + d[1] * q.t, o[2] + d[2] * q.t, q.nx, q.ny, q.nz, q.s.mat); else if (L < 55) F.hit(...r, d, 0); }
  }
  muzzle() { const c = this.g.cam, m = this.vm.mz, k = Math.tan(this.fov * D2 / 2) / Math.tan(26 * D2), q = new T.Vector3(m.x * k, m.y * k, m.z).applyMatrix4(c.matrixWorld); return [q.x, q.y, q.z]; }
  /* ---------- 화면 ---------- */
  // 점들이 모두 들어오는 가장 가까운 카메라 자리를 바로 셈한다. 가장자리에는 이름표가 들어갈 여유를 둔다
  fit(P, a, e, h, asp) {
    const x1 = h * asp * (1 - Math.max(.07, 76 / this.g.cw)), y1 = h * .86, y0 = -h * Math.min(.88, 1 - 66 / this.g.ch), yaw = Math.atan2(Math.cos(a * D2), Math.sin(a * D2)), pit = -e * D2, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), d = [-sy * cp, sp, -cy * cp], r = [cy, 0, -sy], u = [sy * sp, cp, cy * sp];
    let A1 = -1e9, A0 = 1e9, B1 = -1e9, B0 = 1e9; for (const q of P) { const m = this.xyz(...q), R = m.x * r[0] + m.z * r[2], U = m.x * u[0] + m.y * u[1] + m.z * u[2], D = m.x * d[0] + m.y * d[1] + m.z * d[2]; A1 = Math.max(A1, R - x1 * D); A0 = Math.min(A0, R + x1 * D); B1 = Math.max(B1, U - y1 * D); B0 = Math.min(B0, U - y0 * D); }
    const D = Math.min((A0 - A1) / (2 * x1), (B0 - B1) / (y1 - y0)), X = (A1 + A0) / 2, Y = (B1 + y1 * D + B0 + y0 * D) / 2; return [r[0] * X + u[0] * Y + d[0] * D, u[1] * Y + d[1] * D, r[2] * X + u[2] * Y + d[2] * D, yaw, pit];
  }
  camera() {
    const g = this.g, t = this.T, asp = g.cw / g.ch, fov = this.fov = this.eyes ? 62 : 44;
    // 구도를 옮길 때는 두 구도를 늘 같은 각도로 셈해 자리만 섞는다. 그러면 양쪽에 다 있는 사람은 옮기는 내내 화면 안에 남는다
    const nw = .62 + .38 * ss(.95, 1.55, asp), W = []; let a = 0, e = 0; for (const c of this.C) { if (W.length && t < c.t) break; const k = W.length && c.d ? ss(0, c.d, t - c.t) : 1, b = cl(c.a < 0 ? c.a : c.a < 90 ? c.a * nw : 180 - (180 - c.a) * nw, c.lo, c.hi); a += (b - a) * k; e += (c.e - e) * k; for (const w of W) w.k *= 1 - k; W.push({ P: c.P, k }); } const L = W.filter(w => w.k > .001);
    if (this.eyes) { const w = this.me.p; g.setCam(w.x, eyeOf(w), w.z, w.yaw, w.pitch, 0, fov); } else { const B = this.pose = [0, 0, 0, 0, 0], w = Math.sin(t * .6) * .05; for (const q of L) { const f = this.fit(q.P, a, e, Math.tan(fov * D2 / 2), asp); for (let i = 0; i < 3; i++) B[i] += f[i] * q.k; B[3] = f[3]; B[4] = f[4]; } g.setCam(B[0] + w, Math.max(.35, B[1]), B[2] + w * .6, B[3], B[4], 0, fov); }
    const c = g.cam, p = c.position; c.updateProjectionMatrix(); audio.ear(p.x, p.y, p.z, c.rotation.y); this.vp = (this.vp || new T.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
  project(x, y, z) { const e = this.vp.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15]; return [((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * .5 + .5) * this.g.cw, (.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * .5) * this.g.ch, w > .1]; }
  frame(dt) {
    if (!this.on) return; const g = this.g, f = this.fx, V = this.el.veil; const z = this.Z.find(q => this.T >= q[0] && this.T < q[1]), sl = z ? z[2] : 1; this.sl = this.runs && this.sl ? this.sl + (sl - this.sl) * Math.min(1, dt * 14) : sl; dt = this.hold ? 0 : dt * this.rate * this.sl; for (let r = dt; r > 1e-5;) { const h = Math.min(r, 1 / 40); this.step(h); r -= h; }
    if (this.T > this.len && (this.out += dt) > .3) this.begin(); V.style.opacity = this.T > this.len ? cl(this.out / .26) : cl(1 - this.T / .3); if (this.el.bar) this.el.bar.style.transform = `scaleX(${cl(this.T / this.len).toFixed(4)})`;
    const S = this.S, me = this.me, n = S.time, s = S.snap('me'), d1 = Math.max(dt, 1e-4); s.far = !this.eyes; f.tick(d1); this.camera(); this.ghosts(s.dc || []); this.cf.seen(s, 0, me.p.x, me.p.z);
    for (const w of this.who) { const p = w.p, q = (p.ice > n ? 2048 : 0) | (p.root > n ? 4096 : 0), h = w.perch && !(this.eyes && w === me) && w.A.palm(); if (h) f.bird('pre' + w.id, h.x, h.y + .17, h.z, d1, [1.5, 1.1, .4], 0, 1); if (p.alive && (q || p.icP)) this.cf.body(p, q, p.x, p.y, p.z, dt, this.eyes && w === me); const c = q & 2048 && f.obj.get('ic' + p.id); if (c) c.u.uDis.value = -.5; } // 얼음 속에 웅크린 몸이 비쳐 보이게
    f.world(s, s.t, { team: 0, x: me.p.x, z: me.p.z }, d1); crowd([...this.who.map(w => w.p), ...this.GH.values()]);
    for (const w of this.who) {
      const p = w.p, A = w.A; A.show = !(this.eyes && w === me); if (w === me) A.nr = 0; if (p.healT > n && p.alive && Math.random() < dt * 12) f.heal(p.x, p.y + .4, p.z);
      A.update({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vz: p.vz, cr: p.cr, ground: p.ground, ads: false, reload: false, act: false, ice: p.ice > n, cur: p.cur, skin: p.skin, enemy: p.team === 1, ally: false, reveal: p.team === 1 && (p.reveal > n || s.sm.some(q => q.k === 'tide' && Math.hypot(p.x - q.x, p.z - q.z) < q.r)), dim: p.hide > n && !(p.reveal > n) ? .42 : 0, aim: w.gun ? 1 : 0 }, d1, f, (a, i) => this.stride(w, a, i)); if (w === me && A.d.mesh.visible) A.setLod(0);
    }
    for (const p of this.GH.values()) p.actor.update({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: 0, vx: p.vx, vz: p.vz, cr: 0, ground: true, cur: p.cur, skin: {}, enemy: false, ally: false, aim: 0 }, d1, f, null);
    for (let i = this.rings.length; i--;) { const q = this.rings[i], k = (q.t += dt) / .75; if (k >= 1) this.rings.splice(i, 1); else f.ring(q.x, q.y + .03, q.z, q.r * (1 - (1 - k) ** 2), q.c, .8 * (1 - k), .05); }
    f.update(dt); this.tagsAt(dt); if (this.eyes) this.mine(d1); g.viewOn = !!this.eyes; const m = g.mOut; if (m) { m.uniforms.uHurt.value = 0; m.uniforms.uSat.value = 1; } g.render(dt); g.viewOn = false;
  }
  // 내 눈으로 보기: 경기에서 보이는 손과 총. 던지는 것은 먼저 손에 꺼내 든다
  mine(dt) { const v = this.vm, w = this.me, p = w.p, a = Math.cos(p.yaw), b = Math.sin(p.yaw), dy = wrap(p.yaw - this.yw); this.yw = p.yaw; v.update(dt, { ...STILL, dyaw: dy, speed: Math.hypot(p.vx, p.vz), mx: p.vx * a - p.vz * b, mz: -(p.vx * b + p.vz * a), vy: p.vy || 0, ground: p.ground, hold: w.use && HELD[w.use] ? w.use : 0 }); }
  ghosts(L) { const seen = new Set(); for (const [id, x, y, z, yaw, vx, vz, , , cur] of L) { seen.add(id); let p = this.GH.get(id); if (!p) { const A = this.free.pop(); if (!A) continue; A.setOp(this.op); A.alive(); A.cg = A.hk = ''; A.pd = undefined; A.vt = 0; A.show = A.sure = true; this.GH.set(id, p = { id, actor: A, alive: true }); } Object.assign(p, { x, y, z, yaw, vx, vz, cur }); } for (const [id, p] of this.GH) if (!seen.has(id)) { p.actor.hide(); this.free.push(p.actor); this.GH.delete(id); } }
  // 발소리와, 그 소리가 어디까지 퍼지는지 보여 주는 고리
  stride(w, A, i) { const p = w.p, k = audio.floor(A.x, A.y, A.z, i), l = p.op === 'raon'; if (A.on && A.dn < 18 && k[0] === 's') { const F = A.rig.F[i]; this.fx.puff(F.x, F.y, F.z, p.vx, p.vz); } if (p.mist > this.S.time) return; this.cf.at(k, A.x, A.y + .1, A.z, { g: l ? .3 : .5, far: l ? 16 : 30, ref: l ? 3 : 4 }); if (w.ring) this.rings.push({ x: p.x, y: groundAt(p.x, p.z, p.y + .3), z: p.z, r: l ? 1.3 : 2.6, c: l ? [1, .55, .8] : [1, .78, .4], t: 0 }); }
  /* ---------- 몸 위의 체력과 상태, 튀어 오르는 숫자, 귀로 보이는 발소리 ---------- */
  tagsAt(dt) {
    const n = this.S.time, E = this.el.over, put = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
    for (const w of this.who) {
      const p = w.p, v = p.hp + p.armor, d = w.hp - v; if (Math.abs(d) >= .9 && (d > 0 || -d >= 6)) { this.num(w, (d > 0 ? '-' : '+') + Math.round(Math.abs(d)), d > 0 ? '' : p.armor !== w.ar ? 'arm' : 'heal'); w.hp = v; w.ar = p.armor; }
      if (!w.tag) { w.tag = el('div', 'dtag ' + (p.team ? 'foe' : w === this.me ? 'own' : 'us'), '<em></em><span><i></i><u></u></span>'); E.append(w.tag); w.q = {}; w.b = [...w.tag.querySelectorAll('em, i, u')]; } const q = w.q, set = (k, v, f) => { if (q[k] !== v) { q[k] = v; f(v); } };
      const [x, y, on] = this.project(p.x, p.y + 2.14 - .42 * Math.min(1, p.cr || 0), p.z), see = on && p.alive && !(this.eyes && w === this.me) && (!p.team || w.A.see || p.reveal > n), st = w.say || (p.ice > n ? 'ice' : p.root > n ? p.fz ? 'frz' : 'root' : p.blind > n ? 'blind' : p.slow > n ? 'slow' : p.team && p.reveal > n ? 'reveal' : p.hide > n ? 'hide' : w.ring && p.mist > n ? 'mist' : '');
      set('v', see, v => { w.tag.hidden = !v; }); if (!see) continue; put(w.tag, x, y); set('h', Math.ceil(p.hp), v => { w.b[1].style.width = v + '%'; }); set('a', Math.round(p.armor), v => { w.b[2].style.width = v + '%'; }); set('s', st, v => { w.b[0].textContent = NAME[v] || v; w.b[0].className = NAME[v] ? v : v ? 'say' : ''; });
    }
    for (let i = this.nums.length; i--;) { const e = this.nums[i], k = (e.t += dt) / .95, q = e.at; if (k >= 1) { e.remove(); this.nums.splice(i, 1); continue; } const [x, y, on] = this.project(q[0], q[1] + .7 * (1 - (1 - k) ** 2), q[2]); e.hidden = !on; put(e, x + e.dx, y); e.style.opacity = k < .6 ? 1 : (1 - k) / .4; }
    for (let i = this.ears.length; i--;) { const e = this.ears[i]; if (!e.n) { e.n = el('div', 'dear', '<i></i><i></i>'); E.append(e.n); } if ((e.t += dt) > .9) { e.n.remove(); this.ears.splice(i, 1); continue; } const [x, y] = this.project(e.x, e.y, e.z); put(e.n, x, y); e.n.style.opacity = 1 - e.t / .9; }
  }
  num(w, s, c) { const e = el('b', 'dnum ' + c, s); e.t = 0; /* 잇따라 맞은 숫자는 좌우로 번갈아 벌린다 */ const o = this.nums.filter(q => q.w === w && q.t < .5).length; e.w = w; e.dx = -12 + (o ? (o % 2 ? 1 : -1) * (s.length > 3 ? 46 : 32) * Math.ceil(o / 2) : 0); e.at = [w.p.x, w.p.y + 1.75, w.p.z]; this.el.over.append(e); this.nums.push(e); }
}
