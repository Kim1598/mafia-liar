// 마지막 처치 연출: 스킨마다 다른 연출을, 그 경기에 나올 것만 미리 만들어 두었다가 튼다
import { Dragon } from './fin/dragon.js';
import { Celadon } from './fin/celadon.js';
import { Hunt } from './fin/hunt.js';
import { Goblin } from './fin/goblin.js';
import { Moon } from './fin/moon.js';
import { Tiger } from './fin/tiger.js';
import { Turtle } from './fin/turtle.js';
import { Fan } from './fin/fan.js';
import * as S from './fin/show.js';
export { FIN } from './fin/kit.js';
const KIND = { dawn_champ: Dragon, swell_celadon: Celadon, beacon_hunt: Hunt, gravel_goblin: Goblin, pebble_moon: Moon, bolt_tiger: Tiger, ripple_turtle: Turtle, rapids_fan: Fan, pebble_mask: S.Mask, bolt_fire: S.Fire, ripple_dancheong: S.Dancheong, gravel_jangseung: S.Jangseung, rapids_jogak: S.Jogak, swell_najeon: S.Najeon, dawn_ilwol: S.Ilwol, beacon_star: S.Star, hook_jade: S.Jade, hook_blaze: S.Blaze, hook_frost: S.Frost };
// 쓰러진 사람의 움직임: [떠오르는 높이, 도는 각도, 사라지기 시작, 다 사라짐]
export const BODY = { dawn_champ: [1.25, 2.6, 1.15, 2.0], swell_celadon: [.12, 7, .55, 1.0], beacon_hunt: [1.0, -5, 1.2, 1.9], gravel_goblin: [.18, 3, 1.80, 2.12], pebble_moon: [.95, 5, .82, 1.12], bolt_tiger: [.9, 2.2, 1.15, 1.72], ripple_turtle: [.9, 7, .42, .92], rapids_fan: [.85, 6, 1.15, 1.75], pebble_mask: [.8, 6, 1.1, 1.6], bolt_fire: [.5, 4, .9, 1.7], ripple_dancheong: [1.3, 5, 1.1, 1.75], gravel_jangseung: [.4, 2, 1.2, 1.85], rapids_jogak: [.9, 7, 1.0, 1.5], swell_najeon: [1.2, 5, 1.1, 1.7], dawn_ilwol: [1.0, 3, 1.1, 1.8], beacon_star: [1.5, 3, 1.1, 1.9], hook_jade: [.7, 4, 1.1, 1.6], hook_blaze: [1.1, 6, .9, 1.6], hook_frost: [.35, 1, 1.1, 1.85] };
export class Finish {
  constructor(fx) { this.fx = fx; this.K = {}; this.q = []; this.m = null; this.w = null; }
  get t() { return this.m ? this.m.t : -1; }
  // 필요한 연출을 만든다. 화면이 멈추지 않게 조금씩 나눠 그린다. 이번에 쓰지 않는 것은 비운다
  need(L) { for (const k in this.K) if (!L.includes(k) && this.K[k].ok && this.m !== this.K[k]) { this.K[k].free(); delete this.K[k]; } for (const k of L) if (KIND[k] && !this.K[k]) { this.K[k] = new KIND[k](this.fx); this.q.push(k); } return this.work ||= this.run().finally(() => { this.work = null; }); }
  async run() {
    const g = this.fx.g, G = g.R, par = G.getContext().getExtension('KHR_parallel_shader_compile'); let w = performance.now(); const rest = async f => { const live = g.viewOn && !this.fast; if (f || performance.now() - w > (this.fast ? 30 : live ? 3.5 : 8)) { await new Promise(r => setTimeout(r, this.fast ? 0 : live ? 20 : 12)); w = performance.now(); } }; // 경기 중에는 더 잘게 나눈다
    while (this.q.length) { const m = this.K[this.q.splice(Math.max(0, this.q.indexOf(this.want)), 1)[0]]; if (!m) continue; // want: 지금 든 총의 것부터
      try { await rest(1); await m.make(rest); if (g.lost) return; await Promise.race([par ? G.compileAsync(m.G, g.cam, g.scene) : G.compile(m.G, g.cam, g.scene), new Promise(r => setTimeout(r, 6000))]); for (const t of m.tx) { await rest(1); G.initTexture(t); } m.ok = 1; this.w = m; } catch (e) { console.error(e); } }
  }
  ready(k) { return !!(this.K[k] && this.K[k].ok); }
  start(x, y, z, k) { this.stop(); const m = this.K[k]; if (!m || !m.ok) return false; this.m = m; m.start(x, y, z); return true; }
  stop() { if (this.m) this.m.stop(); this.m = null; if (this.w) { this.w.stop(); this.w = null; } }
  update(dt) {
    if (this.w) { const m = this.w; if (m.wr) { m.stop(); m.wr = 0; this.w = null; } else if (!this.m) { m.O.value.set(0, -400, 0); for (const o of m.G.children) { o.visible = true; if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = 1; } m.wr = 1; } } // 막 만든 연출을 땅속에서 한 번 그려 본다
    if (this.m && !this.m.step(dt)) this.m = null;
  }
}
