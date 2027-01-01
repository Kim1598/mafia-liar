// 스킬이 어떻게 보이고 들리는지. 경기(game.js)와 요원함의 시연(demo.js)이 함께 쓴다
import { audio } from './audio.js';
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, now = () => performance.now() / 1000;
// 스킬을 쓸 때 나는 소리
const CASTS = { snare: 'throw', frost: 'throw', hawk: 'hawk', hunt: 'hawk', plate: 'plate', fort: 'plate', temper: 'temper', decoy: 'pop', leap: 'leap', masks: 'masks', cocoon: 'cocoon', storm: 'storm', fog: 'throw', ember: 'throw', drum: 'throw', wisp: 'throw', veil: 'veil', tide: 'tide', bell: 'bell', gale: 'gale', herb: 'herb', comet: 'comet', bigdrum: 'buk', gust: 'gust' };
export class CastFx {
  // fx 효과, shake(x, z, 닿는 거리, 세기) 화면 흔들림, vol 소리 크기
  constructor(fx, shake, vol = 1) { this.fx = fx; this.shake = shake || (() => {}); this.vol = vol; this.S = new Set(); this.ck = 0; }
  at(k, x, y, z, o = {}) { audio.at(k, x, y, z, this.vol === 1 ? o : { ...o, g: (o.g ?? 1) * this.vol }); }
  clear() { this.S.clear(); }
  // 일어난 일을 그린다. p 쓴 사람, v 당한 사람, own 내 눈으로 보는 내 스킬인지, al 우리 편 것인지
  event(e, p, v, own, al) {
    const F = this.fx; switch (e.e) {
      case 'cast': { if (!p) break; const x = e.k === 'x'; if (!own) { this.at(CASTS[e.id], p.x, p.y + 1.3, p.z, { g: x ? 1 : .7, far: x ? 90 : p.op === 'raon' ? 14 : 34, ref: x ? 10 : 4 }); const f = [-Math.sin(p.yaw), -Math.cos(p.yaw)]; if (e.id === 'gale') F.gust(p.x, p.y, p.z, -f[0], -f[1]); if (e.id === 'leap') F.rope(p.x, p.y, p.z, ...f); } if (e.id === 'cocoon') F.shard(p.x, p.y, p.z, 10); break; }
      case 'gust': F.gust(e.x, e.y, e.z, e.dx, e.dz); F.twist(e.x, e.y, e.z, e.dx, e.dz); this.shake(e.x, e.z, 14, .02); break;
      case 'pulse': F.pulse(e.x, e.y + .8, e.z, Math.min(62, e.r), al ? [.8, .55, 1.6] : [1.7, .45, .35], e.r > 50 ? 1.6 : .95); this.at('buk', e.x, e.y + .5, e.z, { g: 1, far: e.r > 50 ? 200 : 60, ref: e.r > 50 ? 26 : 7 }); break;
      case 'blast': F.blast(e.x, e.y, e.z, e.r); this.at('blast', e.x, e.y + .5, e.z, { g: 1.2, far: 120, ref: 9 }); this.shake(e.x, e.z, 14, .03); break;
      case 'ring': F.pulse(e.x, e.y + .3, e.z, 2.4, [1, .7, 1.8], .5); this.at('bell', e.x, e.y + .3, e.z, { g: 1, far: 45, ref: 6 }); break;
      case 'flash': F.flash(e.x, e.y, e.z); this.at('wisp', e.x, e.y, e.z, { g: 1, far: 55, ref: 6 }); break;
      // 스킬이 부딪치고 터지고 깨지는 일
      case 'snap': if (v) v.fz = 0; this.at('snap', e.x, e.y + .3, e.z, { g: 1.1, far: 40, ref: 5 }); F.light(e.x, e.y + .5, e.z, 5, [4, 3, 1], .25); break;
      case 'freeze': if (v) v.fz = 1; this.at('freeze', e.x, e.y + 1, e.z, { g: 1.1, far: 40, ref: 5 }); F.shard(e.x, e.y, e.z, 12); break;
      case 'clink': if (now() - this.ck > .06) { this.ck = now(); this.at('clink', e.x, e.y, e.z, { g: .8, far: 36, ref: 5, rate: .9 + Math.random() * .25 }); F.shard(e.x, e.y - 1, e.z, 4); } break;
      case 'crash': F.crash(e.x, e.y, e.z, e.a); this.at('crash', e.x, e.y + 1, e.z, { g: 1, far: 60, ref: 7 }); this.shake(e.x, e.z, 8, .02); break;
      case 'pop': F.popout(e.x, e.y, e.z); this.at('pop', e.x, e.y + 1.2, e.z, { g: 1, far: 40, ref: 5 }); break;
      case 'temper': F.forge(e.x, e.y, e.z); break;
      case 'masks': for (let i = 0; i < 6; i++) F.poof(e.x, e.y, e.z, i % 2 ? [1, .45, .62] : [.95, .75, .3], 9); F.pulse(e.x, e.y + 1, e.z, 5, [1.6, .7, 1.1], .6); break;
      case 'hiss': F.steam(e.x, e.y, e.z); this.at('hiss', e.x, e.y + .3, e.z, { g: 1, far: 34, ref: 5 }); break;
      case 'splash': F.splash(e.x, e.y, e.z); this.at('splash', e.x, e.y + 1, e.z, { g: .9, far: 34, ref: 5 }); break;
      case 'perch': F.feathers(e.x, e.y, e.z, 10); this.at('perch', e.x, e.y, e.z, { g: .7, far: 30, ref: 4 }); break;
      case 'claw': F.claw(e.x, e.y, e.z, e.roof); this.at('claw', e.x, e.y + 1, e.z, { g: 1.1, far: 60, ref: 7 }); if (!e.roof) this.shake(e.x, e.z, 7, .02); break;
    }
  }
  // 새로 생긴 안개, 불, 덫의 소리. 때가 정해진 소리: 떨어지는 불꽃의 휘파람, 이어지는 눈보라
  seen(s, team, x, z) {
    const S = this.S, one = k => !S.has(k) && !!S.add(k);
    for (const q of s.sm) if (one('m' + q.id) && q.k === 'fog') this.at('fog', q.x, q.y + 1, q.z, { g: .8, far: 45 });
    for (const q of s.zn) {
      const k = q[1]; if (one(q[0])) { if (k === 'ember') { this.at('fire', q[2], q[3], q[4], { g: 1, far: 40 }); this.fx.light(q[2], q[3] + 1, q[4], 9, [8, 3.4, 1], .4); } else if (k === 'frost') this.at('frost', q[2], q[3] + .3, q[4], { g: .9, far: 36 }); else if (k === 'snare' && (q[6] === team || Math.hypot(q[2] - x, q[4] - z) < 8)) this.at('arm', q[2], q[3] + .2, q[4], { g: .5, far: 14, rate: 1.4 }); else if (k === 'dive') this.at('hawk', q[2], q[3] + 8, q[4], { g: 1, far: 60, ref: 8, rate: .92 + Math.random() * .16 }); }
      if (k === 'comet' && q[8] - s.t < .7 && one('c' + q[0])) this.at('zip', q[2], q[3] + 5, q[4], { g: 1.2, far: 60, ref: 9, rate: .34 });
      if (k === 'storm' && one('s' + q[0] + '.' + Math.floor((s.t - q[7]) / 2.3))) this.at('storm', q[2], q[3] + 1.5, q[4], { g: 1, far: 50, ref: 8 });
    }
  }
  // 몸에 걸린 것: 얼음, 올가미
  body(p, f, x, y, z, dt, self) { const F = this.fx, ice = f & 2048; if (!ice && p.icP && p.alive) { F.shard(x, y, z, 22); this.at('freeze', x, y + 1, z, { g: .9, far: 34, ref: 5, rate: .85 }); } p.icP = ice ? (p.icP || 0) + dt : 0; if (ice && !self) F.rime(p.id, x, y, z, dt, 1, cl(p.icP / .22)); else if (f & 4096) { if (p.fz) F.rime(p.id, x, y, z, dt, 0); else F.tied(p.id, x, y, z, dt); } }
}
