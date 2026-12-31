// 부채춤 여울 '꽃부채': 촤악, 촤악 부채가 펼쳐져 큰 꽃을 이루고 물결이 한 바퀴 돈다. 착착착 접혀 부채 하나가 되더니 탁, 소매 속으로 사라진다
import * as T from '../../lib/three.module.min.js';
import { canvas } from '../skin/brush.js';
import { texOf } from '../skin/kit.js';
import { butterfly, petalFan } from './figs.js';
import { Motion, Atlas, Fans, R, TAU, cl, ss, mix, out } from './kit.js';
const PET = [[1.05, .30, .55], [1.1, .62, .78], [1.1, .95, 1.0]], X = new T.Vector3(), Q = new T.Quaternion(), M4 = new T.Matrix4(), CY = 2.35, FOLD = [2.45, 2.57, 2.69, 2.81], HP = Math.PI / 2;
export class Fan extends Motion {
  async make(rest) {
    const k = this.low ? .5 : 1, v = canvas(768 * k, 1152 * k), c = v.getContext('2d'), w = canvas(768 * k, 384 * k), d = w.getContext('2d'); d.scale(k, k); for (let i = 0; i < 3; i++) { d.clearRect(0, 0, 768, 384); petalFan(d, 768, 384, i); c.drawImage(w, 0, (2 - i) * 384 * k); await rest(); } this.ft = texOf(v); this.tx.push(this.ft); await rest(1);
    this.f = new Fans(this, this.ft, 24); const A = new Atlas(656, 128, this.low); A.add('b0', 164, 126, q => butterfly(q, 1), 1.08, .5, .52); A.add('b1', 164, 126, q => butterfly(q, .42), 1.08, .5, .52); A.add('d0', 164, 126, q => butterfly(q, 1, { a: '#7fc8ff', b: '#eaf6ff', l: '#1c3f86' }), 1.08, .5, .52); A.add('d1', 164, 126, q => butterfly(q, .42, { a: '#7fc8ff', b: '#eaf6ff', l: '#1c3f86' }), 1.08, .5, .52); this.c = this.cards(A, 6); this.c.u.uEd.value.set(0, 0, 0);
  }
  beat(i) { const P = this.fix(0, CY, .2); this.leaves(7, ...P, 3.4, 1.6, PET, { add: 0, life: 1.4, g: .9 }); this.fx.light(P[0], P[1], P[2], 8, [2.6, 1.3, 1.7], .3); void i; }
  play(t, dt) {
    const f = this.fx, { x, y, z } = this, s0 = this.s0, H = this.cue.hit; void dt;
    // 꽃은 처음 본 쪽을 마주 본다. 눕힌 꽃을 일으켜 세운다
    X.set(s0[0], 0, s0[1]); Q.setFromAxisAngle(X, 1.38); this.f.u.uM3.value.setFromMatrix4(M4.makeRotationFromQuaternion(Q)); this.f.u.uC.value.set(x, y + CY, z);
    const top = Math.atan2(-s0[3], -s0[2]), wv = t - 1.55, env = ss(0, .25, wv) * (1 - ss(.75, 1.05, wv)), join = ss(2.45, 2.92, t), snap = Math.max(0, t - 3.0), gone = snap > .17;
    // 큰 부채 넷이 박자마다 하나씩 위, 왼쪽, 오른쪽, 아래로 펼쳐진다. 그 사이와 안쪽은 촤르르 이어서 핀다. 접힐 때는 네 묶음이 차례로 맨 위로 모인다
    const put = (ang, s, base, at, k, lay, ti, grp) => { const v = t - at; if (v <= 0 || gone) return; const o = out(v / .22), fo = ss(0, .15, t - FOLD[grp]), mv = ss(.04, .22, t - FOLD[grp]), a0 = top + ang, da = Math.atan2(Math.sin(top - a0), Math.cos(top - a0)), a = a0 + da * mv + (1 - o) * -.6, wave = .42 * Math.sin(wv * 7.2 - ang * 2) * env, S = s * mix(.45, 1, o) * mix(1, 2.2 / s, mv), b = mix(base, .02, mv); this.f.put(x + Math.cos(a) * b, y + CY + lay * .10 * (1 - mv), z + Math.sin(a) * b, S, a, HP + ti * (1 - mv) - wave, Math.max(.02, o * (1 - fo)), k, { l: 1, g: .10 + .25 * Math.exp(-v * 6) + .12 * env }); };
    if (snap <= 0) { [0, 2, 1, 3].forEach((q, i) => put(q * HP, 1.95, .42, H[i], 0, 0, .06, i)); for (let i = 0; i < 4; i++) put((i + .5) * HP, 2.02, .42, 1.10 + i * .055, 2, -1, .16, i); for (let i = 0; i < 7; i++) put(i / 7 * TAU, 1.22, .20, 1.24 + i * .05, 1, 1, -.30, i % 4); }
    else if (!gone) { const p = snap / .17, C = this.f.u.uC.value, dir = p * p * 5; C.set(x + s0[0] * dir, y + CY + p * .4, z + s0[1] * dir); this.f.put(C.x, C.y, C.z, 2.2, top + p * 1.3, HP, .02, 0, { l: 1, g: .3 }); this.beam(C.x - s0[0] * dir * .8, C.y + .6, C.z - s0[1] * dir * .8, .10, s0[0], .05, s0[1], dir * .8 + .1, [2.6, 1.2, 1.7], .7 * (1 - p)); }
    // 꽃술 위에 나비가 잠깐 앉았다가 접히기 전에 날아간다
    for (const i of [0, 1]) { const v = t - 1.25 - i * .16; if (v < 0) continue; const e = out(v / .75), go = Math.max(0, t - 2.30 - i * .07), s = i ? 1 : -1, flap = go || v < .8 ? Math.floor(t * 12 + i) & 1 : (t * 2.2 + i * .5) % 1 < .25 ? 1 : 0; this.c.put((i ? 'd' : 'b') + flap, ...this.fix(mix(s * 3.2, s * .30, e) + s * go * go * 6, CY + mix(1.5, .18 - i * .42, e) + go * 2.6, .75), .60, { r: s * (.25 + .3 * (1 - e)), a: cl(v * 6) * (1 - ss(.45, .8, go)), g: .08, o: -9 }); }
    if (R() < dt * 26 * f.k && t > 1.5 && t < 2.6) { const n = R() * TAU, r = 1 + R() * 1.6, P = this.fix(Math.cos(n) * r, CY + Math.sin(n) * r, .3); f.p({ x: P[0], y: P[1], z: P[2], vx: (R() - .5) * .6, vy: -.3, vz: (R() - .5) * .6, g: .5, k: 6, add: 0, s0: .05 + R() * .03, s1: .04, life: 1.3, c: PET[R() * 3 | 0], vr: 5, fi: .1 }); }
    const e = 1 - ss(2.7, 3.1, t); f.steady('fin', ...this.fix(0, 2.0, 1.4), 9, [1.7 * e, 1.1 * e, 1.3 * e], 2); void join;
  }
}
