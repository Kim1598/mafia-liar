// 마지막 모션들이 나눠 쓰는 셰이더 열 가지를 하나씩 작게 세워 둔다. 메뉴에서 미리 엮어 붙들고 있으면, 경기 중에 새 모션을 만들어도 화면이 멈추지 않는다
import * as T from '../../lib/three.module.min.js';
import { U } from '../world.js';
import { canvas } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { Motion, Atlas, Pot, Band, Fans, Sheet, Petals, Hoops } from './kit.js';
import { hide } from './dragon.js';
import { GLAZE } from './celadon.js';
import { WHITE } from './moon.js';
export class Warm extends Motion {
  make() {
    const t = texOf(canvas(4, 4)), g = new T.BufferGeometry(), tri = (k, n) => g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), n)); this.cards(new Atlas(4, 4), 1); this.tx.push(t); new Fans(this, t, 1); new Hoops(this, 1); new Petals(this, 1); new Band(this, t); new Sheet(this, t, { nx: 1, ny: 1 }); for (const b of [GLAZE, WHITE]) new Pot(this, b, { tS: { value: t } }, { shards: 1 });
    tri('position', 3); tri('aN', 3); tri('aC', 4); tri('aK', 1); this.add(g, hide(this, { ...U, uO: this.O, uA: { value: 0 }, uD: { value: 0 }, uW: { value: 0 } })); this.solid(new T.BoxGeometry(.01, .01, .01), { clip: 1 });
  }
}
