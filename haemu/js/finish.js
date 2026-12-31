// 마지막 처치 연출: 스킨마다 다른 연출을, 그 경기에 나올 것만 미리 만들어 두었다가 튼다
import { Dragon } from './fin/dragon.js';
import { Moon } from './fin/moon.js';
import { Mask } from './fin/mask.js';
import { Tiger } from './fin/tiger.js';
import { Fire } from './fin/fire.js';
import { Turtle } from './fin/turtle.js';
import { Lotus } from './fin/lotus.js';
import { Goblin } from './fin/goblin.js';
import { Jangseung } from './fin/jangseung.js';
import { Fan } from './fin/fan.js';
import { Jogak } from './fin/jogak.js';
import { Celadon } from './fin/celadon.js';
import { Najeon } from './fin/najeon.js';
import { Ilwol } from './fin/ilwol.js';
import { Hunt } from './fin/hunt.js';
import { Star } from './fin/star.js';
import { Jade } from './fin/jade.js';
import { Blaze } from './fin/blaze.js';
import { Frost } from './fin/frost.js';
import { Warm } from './fin/warm.js';
import { CUE } from './fin/cue.js';
export { CUE };
const KIND = { dawn_champ: Dragon, pebble_moon: Moon, pebble_mask: Mask, bolt_tiger: Tiger, bolt_fire: Fire, ripple_turtle: Turtle, ripple_dancheong: Lotus, gravel_goblin: Goblin, gravel_jangseung: Jangseung, rapids_fan: Fan, rapids_jogak: Jogak, swell_celadon: Celadon, swell_najeon: Najeon, dawn_ilwol: Ilwol, beacon_hunt: Hunt, beacon_star: Star, hook_jade: Jade, hook_blaze: Blaze, hook_frost: Frost };
export class Finish {
  constructor(fx) { this.fx = fx; this.K = {}; this.q = []; this.m = null; this.W = []; this.base = null; }
  get t() { return this.m ? this.m.t : -1; }
  // 필요한 연출을 앞에 적힌 차례로 만든다. 화면이 멈추지 않게 조금씩 나눠 그린다. max개까지 들고 있다가, 넘치면 쓴 지 오래된 것부터 비운다
  need(L, max = 12) {
    const K = this.K; L = L.filter(k => KIND[k]).slice(0, max); for (const k of this.q) if (!L.includes(k)) this.drop(k); this.q = [];
    for (const k of L) { const m = K[k] || Object.assign(new KIND[k](this.fx), { cue: CUE[k], wait: 1 }); delete K[k]; K[k] = m; if (m.wait) this.q.push(k); }
    let n = Object.keys(K).length; for (const k in K) { if (n <= max) break; const m = K[k]; if (L.includes(k) || !m.ok || this.m === m) continue; this.drop(k); n--; } return this.work ||= this.run().finally(() => { this.work = null; });
  }
  drop(k) { const m = this.K[k]; delete this.K[k]; this.W = this.W.filter(q => q !== m); m.free(); }
  async run() {
    const g = this.fx.g, G = g.R, par = G.getContext().getExtension('KHR_parallel_shader_compile'); let w = performance.now(); const rest = async f => { const live = g.viewOn && !this.fast; if (f || performance.now() - w > (this.fast ? 30 : live ? 2 : 8)) { await new Promise(r => setTimeout(r, this.fast ? 0 : live ? 20 : 12)); w = performance.now(); } }; // 경기 중에는 더 잘게 나눈다
    while (!this.base || this.q.length) { const m = this.base ? this.K[this.q.splice(Math.max(0, this.q.indexOf(this.want)), 1)[0]] : this.base = new Warm(this.fx); if (!m) continue; m.wait = 0; // 다 같이 쓰는 셰이더가 먼저. want: 지금 든 총의 것부터
      try { await rest(1); await m.make(rest); if (g.lost) return; for (const o of m === this.base ? [...m.G.children] : [m.G]) { await rest(1); await Promise.race([par ? G.compileAsync(o, g.cam, g.scene) : G.compile(o, g.cam, g.scene), new Promise(r => setTimeout(r, 6000))]); } for (const t of m.tx) { await rest(1); G.initTexture(t); t.image.width = t.image.height = 1; } /* 화면으로 넘긴 그림의 원본은 놓아준다 */ m.ok = 1; this.W.push(m); } catch (e) { console.error(e); } }
  }
  ready(k) { return !!(this.K[k] && this.K[k].ok); }
  start(x, y, z, k, face) { this.stop(); const m = this.K[k]; if (!m || !m.ok) return false; this.m = m; m.start(x, y, z, face); return true; } // face: 보는 눈이 갈 쪽 [x, z]
  stop() { if (this.m) this.m.stop(); this.m = null; if (this.W[0]) this.W[0].stop(); }
  update(dt) {
    // 막 만든 연출은 땅속에서 한 조각씩 그려 본다. 처음 그릴 때 드는 일을 여러 화면에 나눈다
    const w = this.W[0]; if (w && !this.m) { const L = w.G.children, i = w.wr || 0; w.wr = i + 1; w.stop(); if (i < L.length) { const o = L[i]; w.O.value.set(0, -400, 0); for (const d of w.sol) d.u.uM.value.makeTranslation(0, -400, 0); o.visible = true; if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = 1; } else this.W.shift(); }
    if (this.m) { let on = false; try { on = this.m.step(dt); } catch (e) { console.error(e); this.m.stop(); } if (!on) this.m = null; }
  }
}
