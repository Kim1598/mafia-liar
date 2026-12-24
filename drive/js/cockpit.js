// 운전석: 실내 모델(cabin.js), 돌아가는 핸들과 손(steer.js), 계기판·가운데 화면(gauges.js), 룸미러·사이드미러
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, DEG } from './util.js';
import { canvas } from './textures.js';
import { mat, hudTexMaterial, isLow } from './gfx.js';
import { CARS } from './vehicle.js';
import { canopyShell, canP, hoodOf } from './carbody.js';
import { cabin, cabinMat, shellMat, reveal, cabU } from './cabin.js';
import { steering, hand, forearm } from './steer.js';
import { Gauge, Panel, passFace } from './gauges.js';

export const L_COCKPIT = 1, L_EXTERIOR = 2;
// 아주 어두운 천장·필러 색은 형태가 보일 만큼 밝힌다
const lift = c => { _c.set(c); const l = _c.r * 0.3 + _c.g * 0.6 + _c.b * 0.1; if (l < 0.07) _c.multiplyScalar(lerp(1.75, 1, l / 0.07)); return _c.getHex(); };
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color();

const roundBox = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d, 6, 4, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setX(i, p.getX(i) * (1 - 0.05 * v * v * v * v)); p.setY(i, p.getY(i) * (1 - 0.22 * Math.pow(Math.abs(u), 6))); } g.computeVertexNormals(); return g; };

export class Cockpit {
  // car: buildCar() 결과 (보닛이 같은 도장 재질과 버퍼를 쓴다)
  constructor(car) {
    const root = this.group = new THREE.Group(), S = this.S = CARS[car.id], C = cabin(car, S), M = this.M = C.M, T = this.T = M.T, D = car.D, low = isLow(), open = !D.can;
    this.car = car; this.st = M.st; this.ev = S.box === 'ev'; this.eye = new THREE.Vector3(M.ex, M.ey, M.ez); cabU.uAmb.value.set(T.am);
    const cm = this.mat = cabinMat(), add = (g, m, p = root) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; p.add(o); return o; };
    add(C.geo, cm);
    if (open) { this.shared = [car.body, ...car.wheels.flatMap(w => [w.mesh, ...w.pivot.children])]; for (const o of this.shared) o.layers.enable(L_COCKPIT); }
    else { add(hoodOf(car), car.body.material); add(canopyShell.geo(D, 1.2, -0.028), shellMat(car.lm, lift(T.rf), lift(T.pl), T.up, M.race ? lift(T.pl) : T.me)); add(reveal(car, 0.028), mat({ color: _c.set(T.pl).multiplyScalar(0.3).getHex(), side: THREE.DoubleSide, roughness: 0.8 })); }
    // 핸들과 손
    const w = this.wheel = new THREE.Group(), wb = this.wheelBase = new THREE.Group(), sw = steering(M); wb.position.copy(M.wheel); wb.rotation.x = M.tilt; root.add(wb); wb.add(w); add(sw.geo, cm, w);
    this.hands = []; for (const s of [1, -1]) { const h = hand(M, s, sw.grip, sw.rr), g = new THREE.Group(); wb.add(g); add(h.geo, cm, g); const arm = add(forearm(h.suit), cm); this.hands.push({ g, arm, wrist: h.wrist, elbow: new THREE.Vector3(M.ex + s * (M.one ? 0.2 : 0.25), M.ey - 0.5, M.ez + 0.03), s }); }
    // 계기판 (캔버스). 경주용 프로토타입·포뮬러는 핸들 위 화면
    this.screens = []; const tx = (c, aniso = 4) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }, scr = (tex, W, H) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex })); this.screens.push(m.material); return m; }, on = sw.disp && sw.disp[0], gw = on ? sw.disp[0] : C.cl[0], gh = on ? sw.disp[1] : C.cl[1];
    this.gauge = new Gauge(T.cl, car.id, T, S, Math.round(512 * gh / gw), low ? 1 : 1.5); this.gtex = tx(this.gauge.c, 8); const gm = scr(this.gtex, gw, gh); if (on) { gm.rotation.y = Math.PI; gm.position.set(0, sw.disp[2], -0.0122); w.add(gm); } else { gm.applyMatrix4(C.F); root.add(gm); }
    // 가운데 화면과 조수석 화면
    if (C.nav) { this.panel = new Panel(C.nav.kind, T, S, C.nav.w, C.nav.h); this.ntex = tx(this.panel.c); const n = scr(this.ntex, C.nav.w, C.nav.h); n.applyMatrix4(C.nav.m); root.add(n); }
    if (C.pass) { this.ptex = tx(passFace(T, S, C.pass.w, C.pass.h)); const n = scr(this.ptex, C.pass.w, C.pass.h); n.applyMatrix4(C.pass.m); root.add(n); }
    // 룸미러
    this.rearMirror = null;
    if (M.st !== 'formula') { const z = clamp((M.hz ?? M.zE) + 0.03, M.ez + 0.42, M.ez + 0.74), y = (D.can ? canP(D, z, Math.PI / 2)[1] : M.yh) - (D.can ? 0.062 : 0.05), x = M.one ? 0 : 0.02, W = (M.one ? 0.16 : 0.215) * clamp((z - M.ez) / 0.62, 0.72, 1.1); const r = this.rearMirror = new THREE.Mesh(new THREE.PlaneGeometry(W, W * 0.27), new THREE.MeshBasicMaterial({ color: 0x777777 })); r.position.set(x, y, z); r.lookAt(M.ex * 0.75, M.ey + 0.02, M.ez); const f = new THREE.Mesh(roundBox(W + 0.016, W * 0.27 + 0.014, 0.022), mat({ color: 0x1a1c1f, roughness: 0.35 })); f.position.copy(r.position); f.quaternion.copy(r.quaternion); f.translateZ(-0.013); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.07, 8), f.material); st.position.set(x, y + 0.055, z + 0.03); st.rotation.x = 0.5; root.add(r, f, st); }
    // 사이드미러 유리 (실제 거울 화면을 함께 쓴다)
    this.side = []; const mr = (D.x || {}).mir, mg = (D.x || {}).glass; if (mg) for (const s of [1, -1]) { const g = new THREE.CircleGeometry(1, 28); g.scale(mg[3], mg[4], 1); g.rotateY(Math.PI); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x777777 })); m.position.set(s * mg[0], mg[1], mg[2]); root.add(m); this.side.push(m); }
    if (mr) for (const s of [1, -1]) { const g = new THREE.CircleGeometry(1, 28); g.scale(0.103, 0.057, 1); g.rotateY(Math.PI); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x777777 })); m.position.set(s * (D.W / 2 + (mr[2] ?? 0.03)), mr[1] + 0.05, mr[0] - 0.0315); root.add(m); this.side.push(m); }
    this.windshield(D, M, add); root.traverse(o => { o.layers.set(L_COCKPIT); });
    this.reach = 0; this.update({ sel: 'P' }, 0, 0.016); this.last = null;
  }
  // 앞유리를 평면으로 어림해 빗방울과 와이퍼에 쓴다. glass: [아래 끝 z, y, 눕은 각, 와이퍼 길이, 축 위치, 반폭]
  windshield(D, M, add) {
    const X = D.x || {}, sc = X.screen; this.glass = null; let z0, y0, z1, y1, hw = 0.75;
    if (D.can) { const e = D.can[D.can.length - 1], zt = M.ez + 0.12; z0 = e[0] - 0.02; y0 = canP(D, z0, Math.PI / 2)[1]; z1 = Math.max(zt, z0 - 0.75); y1 = canP(D, z1, Math.PI / 2)[1]; hw = canP(D, (z0 + z1) / 2, 0.35)[0]; } else if (sc) { [z0, y0, y1, hw] = sc; z1 = z0 - sc[4]; } else return;
    const lg = Math.hypot(z0 - z1, y1 - y0), ra = Math.atan2(z0 - z1, y1 - y0), one = X.wiper === 1 || M.one, len = D.can && X.wiper !== 0 ? clamp(lg * (one ? 0.92 : 0.8), 0.34, 0.66) : 0, off = one ? 0 : clamp(M.ex, 0.3, 0.44); this.glass = [z0, y0, ra, len, off, hw]; if (!len) return;
    const g = this.wipers = new THREE.Group(), m = mat({ color: 0x08090a, roughness: 0.55 }); g.position.set(0, y0, z0); g.rotation.x = -ra; this.group.add(g); this.wip = (one ? [0] : [off, -off * 0.12]).map(x => { const w = new THREE.Group(); w.position.set(x, -0.03, 0.02); add(new THREE.BoxGeometry(0.016, len * 0.6, 0.01).translate(0, len * 0.3, 0.006), m, w); add(new THREE.BoxGeometry(0.011, len * 0.86, 0.02).translate(0, len * 0.56, -0.006), m, w); g.add(w); return w; }); g.visible = false;
  }
  setWiper(a) { for (const w of this.wip) w.rotation.z = a; }
  setSideMirrors(l, r) { this.side.forEach((m, i) => { const t = i ? r : l; m.material.dispose(); m.material = new THREE.MeshBasicMaterial({ map: t }); }); }

  // 화면 밝기를 노출에 맞춤 (밤에 눈부시지 않게)
  setExposure(e, night = 0) { const n = Math.min(1, night); for (const m of this.screens) m.color.setScalar(lerp(0.78, 0.6, n) / e); cabU.uGlow.value = lerp(0.34, 0.85, n) / e; cabU.uFill.value = lerp(0.56, 0.085, n) / e; }
  dispose(keep) { if (this.shared) for (const o of this.shared) o.layers.disable(L_COCKPIT); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== keep) o.material.dispose(); }); for (const t of [this.gtex, this.ntex, this.ptex]) if (t) t.dispose(); }

  update(veh, steerDeg, dt = 0.016) {
    this.wheel.rotation.z = steerDeg * DEG;
    // 손은 어느 각도까지 핸들과 함께 돌고, 더 돌리면 핸들이 손 안에서 미끄러진다
    const a = Math.abs(steerDeg), lim = this.M.race ? 150 : 82, f = Math.sign(steerDeg) * (a < lim ? a : lim + 30 * (1 - Math.exp(-(a - lim) / 30))) * DEG;
    this.wheelBase.updateMatrix(); for (const h of this.hands) { h.g.rotation.z = f; _a.copy(h.wrist).applyAxisAngle(_b.set(0, 0, 1), f).applyMatrix4(this.wheelBase.matrix); h.arm.position.copy(_a); _b.copy(h.elbow).sub(_a); const l = _b.length(); h.arm.quaternion.setFromUnitVectors(UP, _b.divideScalar(l)); h.arm.scale.set(1, l, 1); }
  }
  // 손과 팔 보이기 (차고 실내 보기에서는 숨긴다)
  showHands(v) { for (const h of this.hands) h.g.visible = h.arm.visible = v; }
  drawGauges(st) { this.last = st; this.gauge.draw(st); this.gtex.needsUpdate = true; }
  drawNav(st, world, route) { if (!this.panel) return; st.veh = this.last; this.panel.draw(st, world, route); this.ntex.needsUpdate = true; }
}

// 미러: 렌더 타깃 + HUD 사이드미러
export class Mirrors {
  constructor(gfx, quality) {
    this.gfx = gfx; this.q = quality;
    const sz = quality === 'high' ? 1 : quality === 'mid' ? 0.8 : 0.6;
    const opt = { type: gfx.type, samples: 0 };
    this.rtRear = new THREE.WebGLRenderTarget(Math.round(448 * sz), Math.round(112 * sz), opt);
    this.rtL = new THREE.WebGLRenderTarget(Math.round(256 * sz), Math.round(176 * sz), opt);
    this.rtR = new THREE.WebGLRenderTarget(Math.round(256 * sz), Math.round(176 * sz), opt);
    for (const rt of [this.rtRear, this.rtL, this.rtR]) { rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1; }
    this.camRear = new THREE.PerspectiveCamera(15, 4, 0.5, 6000);
    this.camL = new THREE.PerspectiveCamera(24, 256 / 176, 0.3, 6000);
    this.camR = new THREE.PerspectiveCamera(24, 256 / 176, 0.3, 6000);
    this.camRear.layers.set(0); this.camRear.layers.enable(4); this.camRear.layers.enable(6); this.camRear.layers.enable(7); // 4: 연기·먼지, 7: 간단한 차 모양
    for (const c of [this.camL, this.camR]) { c.layers.set(0); c.layers.enable(L_EXTERIOR); c.layers.enable(4); c.layers.enable(6); c.layers.enable(7); }
    // HUD 오버레이
    this.oScene = new THREE.Scene();
    this.oCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    const mask = (() => { const c = canvas(128, 96), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 96); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(4, 4, 120, 88, 26); x.fill(); const t = new THREE.CanvasTexture(c); return t; })();
    const frameMask = (() => { const c = canvas(128, 96), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 96); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(0, 0, 128, 96, 30); x.fill(); const t = new THREE.CanvasTexture(c); return t; })();
    this.insets = [this.rtL, this.rtR].map(rt => {
      const fr = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x15171a, alphaMap: frameMask, transparent: true }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hudTexMaterial(rt.texture, mask));
      m.position.z = 0.1;
      this.oScene.add(fr, m);
      return { fr, m };
    });
    this.frame = 0;
    this.enabled = true;
    this.showSide = true;
    this._v = new THREE.Vector3();
  }
  layout(w, h, rects) { // rects: [{x,y,w,h}] (CSS px, 위 기준)
    this.oCam.right = w; this.oCam.top = h; this.oCam.updateProjectionMatrix();
    rects.forEach((r, i) => {
      const { fr, m } = this.insets[i];
      const cx = r.x + r.w / 2, cy = h - (r.y + r.h / 2);
      fr.position.set(cx, cy, 0); fr.scale.set(r.w + 8, r.h + 8, 1);
      m.position.set(cx, cy, 0.1); m.scale.set(r.w, r.h, 1);
    });
  }
  setRearMaterial(mesh) { this.rear = mesh; if (!mesh) return; mesh.material.dispose(); mesh.material = new THREE.MeshBasicMaterial({ map: this.rtRear.texture }); }

  // car: 플레이어 차체 Object3D (월드 행렬)
  render(car, cockpitView, D) {
    if (!this.enabled) return;
    const f = this.frame++, G = this.gfx, hw = D.W / 2, zt = -D.L / 2 - 0.15, zm = D.can ? D.can[D.can.length - 1][0] - 0.4 : 0.6;
    const place = (cam, x, y, z, yaw, pitch) => {
      cam.position.set(x, y, z).applyMatrix4(car.matrixWorld);
      cam.quaternion.setFromRotationMatrix(car.matrixWorld);
      cam.rotateY(yaw); cam.rotateX(pitch); // 카메라는 -z를 보므로 차체 방향 그대로면 후방을 본다
    };
    // 한 프레임에 거울 하나씩 돌아가며 그린다. 서킷에서는 두 프레임에 하나만
    const every = this.q === 'low' ? 3 : 2, L = () => { place(this.camL, hw + 0.1, 1.0, zm, -0.2, -0.06); G.pass(this.rtL, this.camL); }, R = () => { place(this.camR, -hw - 0.1, 1.0, zm, 0.26, -0.06); G.pass(this.rtR, this.camR); };
    if (cockpitView && !this.showSide) { const k = f % 8, B = () => { place(this.camRear, 0, 1.15, zt, 0, -0.02); G.pass(this.rtRear, this.camRear); }; if (this.rear) { if (k === 0 || k === 4) B(); else if (k === 2) L(); else if (k === 6) R(); } else if (k % 4 === 0) L(); else if (k % 4 === 2) R(); G.renderer.setRenderTarget(null); return; }
    if ((f % every === 0 || !cockpitView) && this.rear) { place(this.camRear, 0, 1.15, zt, 0, -0.02); G.pass(this.rtRear, this.camRear); }
    if (cockpitView && this.showSide) {
      if (f % every === 1 % every) L();
      if (f % every === (every === 2 ? 1 : 2)) R();
    }
    G.renderer.setRenderTarget(null);
  }
  renderOverlay() {
    if (!this.enabled || !this.showSide) return;
    this.gfx.overlay(this.oScene, this.oCam);
  }
}
