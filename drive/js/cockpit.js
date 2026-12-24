// 운전석: 실내 모델(cabin.js), 돌아가는 핸들과 손, 계기판·내비 화면(캔버스), 룸미러·사이드미러
import * as THREE from '../lib/three.module.min.js';
import { clamp, lerp, DEG } from './util.js';
import { FONT, canvas } from './textures.js';
import { mat, hudTexMaterial, isLow } from './gfx.js';
import { CARS } from './vehicle.js';
import { canopyShell, canP, hoodOf } from './carbody.js';
import { cabin, cabinMat, shellMat, steering, hand, forearm, reveal, cabU } from './cabin.js';

export const L_COCKPIT = 1, L_EXTERIOR = 2;
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4();

const roundBox = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d, 6, 4, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / h * 2; p.setX(i, p.getX(i) * (1 - 0.05 * v * v * v * v)); p.setY(i, p.getY(i) * (1 - 0.22 * Math.pow(Math.abs(u), 6))); } g.computeVertexNormals(); return g; };

export class Cockpit {
  // car: buildCar() 결과 (보닛이 같은 도장 재질과 버퍼를 쓴다)
  constructor(car) {
    const root = this.group = new THREE.Group(), S = this.S = CARS[car.id], C = cabin(car, S), M = this.M = C.M, D = car.D, I = D.int || {}, low = isLow(), open = !D.can;
    this.car = car; this.st = M.st; this.ev = S.box === 'ev'; this.eye = new THREE.Vector3(M.ex, M.ey, M.ez); this.kind = { std: 'std', gt: 'sport', super: 'sport', ev: 'ev', classic: 'classic', race: 'race', proto: 'race', formula: 'race' }[M.st];
    const cm = this.mat = cabinMat(), add = (g, m, p = root) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; p.add(o); return o; };
    add(C.geo, cm);
    if (open) { this.shared = [car.body, ...car.wheels.flatMap(w => [w.mesh, ...w.pivot.children])]; for (const o of this.shared) o.layers.enable(L_COCKPIT); }
    else {
      add(hoodOf(car), car.body.material);
      const std = M.st === 'std', roof = std ? 0xc4bfb3 : M.race ? 0x2c2e32 : M.st === 'ev' && (I.c & 255) > 0x90 ? 0xb4b6b8 : 0x2b2c30, pil = std ? 0x7d7a73 : M.race ? 0x2c2e32 : 0x26272b; add(canopyShell.geo(D, 1.2, -0.028), shellMat(car.lm, roof, pil)); add(reveal(car, 0.028), mat({ color: M.race ? 0x101113 : std ? 0x2c2e31 : 0x0c0d0f, side: THREE.DoubleSide, roughness: 0.8 }));
    }
    // 핸들과 손
    const w = this.wheel = new THREE.Group(), wb = this.wheelBase = new THREE.Group(), sw = steering(M, I.a ?? 0xd21f1a); wb.position.copy(M.wheel); wb.rotation.x = M.tilt; root.add(wb); wb.add(w); add(sw.geo, cm, w);
    this.hands = []; for (const s of [1, -1]) { const h = hand(M, s, sw.grip, sw.yoke ? 0.0185 : 0.0178), g = new THREE.Group(); wb.add(g); add(h.geo, cm, g); const arm = add(forearm(h.suit), cm); this.hands.push({ g, arm, wrist: h.wrist, elbow: new THREE.Vector3(M.ex + s * (M.one ? 0.2 : 0.25), M.ey - 0.5, M.ez + 0.03), s }); }
    // 계기판 (캔버스). 경주용 프로토타입·포뮬러는 핸들 위 화면
    const onWheel = sw.disp && sw.disp[0], gw = onWheel ? sw.disp[0] : C.cl[0], gh = onWheel ? sw.disp[1] : C.cl[1], k = this.gk = low ? 1 : 1.5; this.GW = 512; this.GH = Math.round(512 * gh / gw);
    this.gc = canvas(this.GW * k, Math.round(this.GH * k)); this.gctx = this.gc.getContext('2d'); this.gtex = new THREE.CanvasTexture(this.gc); this.gtex.colorSpace = THREE.SRGBColorSpace; this.gtex.anisotropy = 4; this.screens = [];
    const scr = (tex, W, H) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex })); this.screens.push(m.material); return m; }, gauge = scr(this.gtex, gw, gh);
    if (onWheel) { gauge.rotation.y = Math.PI; gauge.position.set(0, sw.disp[2], -0.0122); w.add(gauge); } else { gauge.position.set(M.ex, C.gy, C.gz + (M.st === 'std' || M.st === 'classic' ? 0.016 : 0)); gauge.lookAt(this.eye); root.add(gauge); }
    // 내비 화면
    this.nc = canvas(320, 192); this.nctx = this.nc.getContext('2d'); this.ntex = new THREE.CanvasTexture(this.nc); this.ntex.colorSpace = THREE.SRGBColorSpace;
    if (!M.one && !M.race && M.st !== 'classic') { const W = M.st === 'ev' ? 0.27 : 0.235, H = W * 0.6, n = scr(this.ntex, W, H); n.position.set(0.0, M.yd + (M.st === 'super' ? 0.005 : 0.03), M.zD + 0.0); n.lookAt(this.eye.x * 0.7, this.eye.y, this.eye.z); root.add(n); const f = new THREE.Mesh(new THREE.BoxGeometry(W + 0.014, H + 0.014, 0.012), mat({ color: 0x0b0c0e, roughness: 0.25 })); f.position.copy(n.position); f.quaternion.copy(n.quaternion); f.translateZ(-0.0075); root.add(f); }
    // 룸미러
    this.rearMirror = null;
    if (M.st !== 'formula') { const z = clamp((M.hz ?? M.zE) + 0.03, M.ez + 0.42, M.ez + 0.74), y = (D.can ? canP(D, z, Math.PI / 2)[1] : M.yh) - (D.can ? 0.062 : 0.05), x = M.one ? 0 : 0.02, W = (M.one ? 0.16 : 0.215) * clamp((z - M.ez) / 0.62, 0.72, 1.1); const r = this.rearMirror = new THREE.Mesh(new THREE.PlaneGeometry(W, W * 0.27), new THREE.MeshBasicMaterial({ color: 0x777777 })); r.position.set(x, y, z); r.lookAt(M.ex * 0.75, M.ey + 0.02, M.ez); const f = new THREE.Mesh(roundBox(W + 0.018, W * 0.27 + 0.016, 0.022), mat({ color: 0x101113, roughness: 0.45 })); f.position.copy(r.position); f.quaternion.copy(r.quaternion); f.translateZ(-0.013); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.07, 8), f.material); st.position.set(x, y + 0.055, z + 0.03); st.rotation.x = 0.5; root.add(r, f, st); }
    // 사이드미러 유리 (실제 거울 화면을 함께 쓴다)
    this.side = []; const mr = (D.x || {}).mir, mg = (D.x || {}).glass; if (mg) for (const s of [1, -1]) { const g = new THREE.CircleGeometry(1, 28); g.scale(mg[3], mg[4], 1); g.rotateY(Math.PI); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x777777 })); m.position.set(s * mg[0], mg[1], mg[2]); root.add(m); this.side.push(m); }
    if (mr) for (const s of [1, -1]) { const g = new THREE.CircleGeometry(1, 28); g.scale(0.103, 0.057, 1); g.rotateY(Math.PI); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x777777 })); m.position.set(s * (D.W / 2 + (mr[2] ?? 0.03)), mr[1] + 0.05, mr[0] - 0.0315); root.add(m); this.side.push(m); }
    this.windshield(D, M, add); root.traverse(o => { o.layers.set(L_COCKPIT); });
    this.reach = 0; this.update({ sel: 'P' }, 0, 0.016); this.lastG = 0; this.lastN = 0;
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
  setExposure(e, night = 0) { for (const m of this.screens) m.color.setScalar(0.72 / e); cabU.uGlow.value = lerp(0.06, 0.55, night) / e; cabU.uFill.value = lerp(0.5, 0.07, Math.min(1, night)) / e; }
  dispose(keep) { if (this.shared) for (const o of this.shared) o.layers.disable(L_COCKPIT); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== keep) o.material.dispose(); }); this.gtex.dispose(); this.ntex.dispose(); }

  update(veh, steerDeg, dt = 0.016) {
    this.wheel.rotation.z = steerDeg * DEG;
    // 손은 어느 각도까지 핸들과 함께 돌고, 더 돌리면 핸들이 손 안에서 미끄러진다
    const a = Math.abs(steerDeg), lim = this.M.race ? 150 : 82, f = Math.sign(steerDeg) * (a < lim ? a : lim + 30 * (1 - Math.exp(-(a - lim) / 30))) * DEG;
    this.wheelBase.updateMatrix(); for (const h of this.hands) { h.g.rotation.z = f; _a.copy(h.wrist).applyAxisAngle(_b.set(0, 0, 1), f).applyMatrix4(this.wheelBase.matrix); h.arm.position.copy(_a); _b.copy(h.elbow).sub(_a); const l = _b.length(); h.arm.quaternion.setFromUnitVectors(UP, _b.divideScalar(l)); h.arm.scale.set(1, l, 1); }
  }

  // 계기판 그리기
  drawGauges(st) { const x = this.gctx; x.setTransform(this.gk, 0, 0, this.gk, 0, 0); ({ std: this.drawStd, sport: this.drawSport, ev: this.drawEV, classic: this.drawClassic, race: this.drawRace })[this.kind].call(this, st); this.gtex.needsUpdate = true; }
  drawStd(st) {
    const x = this.gctx, W = 512, H = 192;
    x.fillStyle = '#050608'; x.fillRect(0, 0, W, H);
    const gr = x.createRadialGradient(256, 96, 20, 256, 96, 260); gr.addColorStop(0, 'rgba(40,60,90,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    const dial = (cx, cy, R, max, val, step, label, red) => {
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
      x.lineWidth = 3; x.strokeStyle = '#2a3442'; x.beginPath(); x.arc(cx, cy, R, a0, a1); x.stroke();
      if (red) { x.strokeStyle = '#d8342a'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, R - 3, a0 + (a1 - a0) * red / max, a1); x.stroke(); }
      x.fillStyle = '#e8eef5'; x.font = `600 15px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      for (let v = 0; v <= max + 1e-6; v += step / 2) {
        const a = a0 + (a1 - a0) * v / max, major = Math.abs((v / step) - Math.round(v / step)) < 1e-6;
        x.strokeStyle = major ? '#e8eef5' : '#7d8794'; x.lineWidth = major ? 2.5 : 1.5;
        const r0 = R - (major ? 12 : 7);
        x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.stroke();
        if (major) x.fillText(label(v), cx + Math.cos(a) * (R - 25), cy + Math.sin(a) * (R - 25));
      }
      const a = a0 + (a1 - a0) * clamp(val / max, 0, 1.02);
      x.strokeStyle = '#ff4a2e'; x.lineWidth = 4; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10); x.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6)); x.stroke();
      x.fillStyle = '#1b2028'; x.beginPath(); x.arc(cx, cy, 9, 0, Math.PI * 2); x.fill();
    };
    dial(98, 100, 84, 240, Math.abs(st.kmh), 40, v => String(v));
    dial(414, 100, 84, 8, st.rpm / 1000, 1, v => String(v), 6.5);
    x.fillStyle = '#9aa6b5'; x.font = `500 12px ${FONT}`; x.textAlign = 'center';
    x.fillText('km/h', 98, 150); x.fillText('x1000rpm', 414, 150);
    // 가운데 정보창
    x.fillStyle = '#0d1117'; x.fillRect(196, 24, 120, 144);
    x.fillStyle = '#ffffff'; x.font = `700 46px ${FONT}`; x.textAlign = 'center'; x.fillText(String(Math.round(Math.abs(st.kmh))), 256, 74);
    x.fillStyle = '#7fd0ff'; x.font = `700 26px ${FONT}`; x.fillText(st.gear, 256, 118);
    x.fillStyle = '#8b96a3'; x.font = `500 13px ${FONT}`; x.fillText(`${(st.odo / 1000).toFixed(1)} km`, 256, 150);
    // 경고/표시등
    const blink = st.blinkOn;
    const arrow = (cx, dir, on) => {
      x.fillStyle = on ? '#2bff6a' : '#1b2a20';
      x.beginPath(); x.moveTo(cx + dir * 14, 14); x.lineTo(cx, 4); x.lineTo(cx, 9); x.lineTo(cx - dir * 10, 9); x.lineTo(cx - dir * 10, 19); x.lineTo(cx, 19); x.lineTo(cx, 24); x.closePath(); x.fill();
    };
    arrow(212, -1, blink && (st.sig === -1 || st.sig === 2));
    arrow(300, 1, blink && (st.sig === 1 || st.sig === 2));
    const lamp = (txt, cx, cy, col) => { x.fillStyle = col; x.font = `700 13px ${FONT}`; x.textAlign = 'center'; x.fillText(txt, cx, cy); };
    if (st.hand) lamp('(P)', 172, 176, '#ff3b30');
    if (!st.belt) lamp('안전띠', 236, 182, '#ff3b30');
    if (!st.engineOn) lamp('엔진', 290, 182, '#ffb020');
    if (st.lights) lamp('전조등', 340, 176, '#3fa0ff');
    if (st.abs) lamp('ABS', 130, 176, '#ffb020');
  }

  // 슈퍼카용 디지털 계기판: 가운데 큰 회전계 + 변속 표시등
  drawSport(st) {
    const x = this.gctx, S = this.S, ev = this.ev, W = 512, H = 192, red = S.redline, max = ev ? 100 : Math.ceil(red / 1000) + 1, val = ev ? st.thr * 100 : st.rpm / 1000, f = clamp(val / max, 0, 1);
    x.fillStyle = '#030405'; x.fillRect(0, 0, W, H); const cx = 256, cy = 112, R = 74, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
    x.lineWidth = 13; x.strokeStyle = '#1a1f26'; x.beginPath(); x.arc(cx, cy, R - 6, a0, a1); x.stroke();
    if (!ev) { x.strokeStyle = '#7a1512'; x.beginPath(); x.arc(cx, cy, R - 6, a0 + (a1 - a0) * (red - 400) / 1000 / max, a1); x.stroke(); }
    x.strokeStyle = ev ? '#38e0c8' : st.rpm > red * 0.93 ? '#ff3a28' : '#ffb21e'; x.beginPath(); x.arc(cx, cy, R - 6, a0, a0 + (a1 - a0) * Math.max(f, 0.004)); x.stroke();
    x.font = `700 14px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e8edf2'; for (let v = 0; v <= max; v += ev ? 20 : 1) { const a = a0 + (a1 - a0) * v / max; x.fillText(String(v), cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24)); }
    x.fillStyle = '#fff'; x.font = `800 50px ${FONT}`; x.fillText(String(st.gear).replace(/^[DM](?=\d)/, ''), cx, cy + 4); x.font = `600 13px ${FONT}`; x.fillStyle = '#97a3b0'; x.fillText(ev ? '출력 %' : 'x1000 rpm', cx, cy + 40);
    x.fillStyle = '#fff'; x.font = `800 46px ${FONT}`; x.fillText(String(Math.round(Math.abs(st.kmh))), 134, 100); x.font = `600 15px ${FONT}`; x.fillStyle = '#97a3b0'; x.fillText('km/h', 134, 134);
    const n = 12, on = ev ? 0 : clamp((st.rpm / red - 0.72) / 0.26, 0, 1) * n; for (let i = 0; i < n; i++) { x.fillStyle = i < on ? (i < 5 ? '#28e060' : i < 9 ? '#ffb21e' : '#ff2a1c') : '#15191e'; x.beginPath(); x.arc(cx - (n - 1) * 8.5 + i * 17, 9, 5.5, 0, 6.3); x.fill(); }
    x.textAlign = 'center'; x.fillStyle = '#97a3b0'; x.font = `600 14px ${FONT}`; x.fillText(st.lap ? '랩 타임' : '주행 거리', 384, 66); x.fillStyle = '#fff'; x.font = `800 26px ${FONT}`; x.fillText(st.lap || (st.odo / 1000).toFixed(1) + ' km', 384, 96); if (st.delta != null) { x.fillStyle = st.delta <= 0 ? '#3ff07c' : '#ff6a5a'; x.fillText((st.delta <= 0 ? '−' : '+') + Math.abs(st.delta).toFixed(2), 384, 126); }
    const blink = st.blinkOn; x.font = `800 24px ${FONT}`; x.fillStyle = blink && (st.sig === -1 || st.sig === 2) ? '#2bff6a' : '#10201a'; x.fillText('◀', 24, 22); x.fillStyle = blink && (st.sig === 1 || st.sig === 2) ? '#2bff6a' : '#10201a'; x.fillText('▶', 488, 22);
    let lx = 340; const lamp = (t, c) => { x.fillStyle = c; x.font = `700 14px ${FONT}`; x.fillText(t, lx, 176); lx += 48; }; if (st.hand) lamp('(P)', '#ff3b30'); if (!st.belt) lamp('안전띠', '#ff3b30'); if (!st.engineOn) lamp('시동', '#ffb020'); if (st.lights) lamp('전조등', '#3fa0ff'); if (st.abs) lamp('ABS', '#ffb020'); if (st.tc) lamp('TC', '#ffb020');
  }

  // 전기차: 가운데 큰 속도, 좌우로 출력·회생 막대
  drawEV(st) {
    const x = this.gctx, W = 512, H = this.GH, c = '#39d9e6'; x.fillStyle = '#04070a'; x.fillRect(0, 0, W, H); const g = x.createRadialGradient(256, H, 10, 256, H, 260); g.addColorStop(0, 'rgba(40,150,170,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = `800 78px ${FONT}`; x.fillText(String(Math.round(Math.abs(st.kmh))), 256, H * 0.44); x.font = `600 15px ${FONT}`; x.fillStyle = '#8fa6b0'; x.fillText('km/h', 256, H * 0.72);
    const p = st.thr, r = st.brk || 0; x.fillStyle = '#122029'; x.beginPath(); x.roundRect(376, H * 0.62, 112, 10, 5); x.roundRect(24, H * 0.62, 112, 10, 5); x.fill(); x.fillStyle = c; x.beginPath(); x.roundRect(376, H * 0.62, Math.max(1, 112 * p), 10, 5); x.fill(); x.fillStyle = '#5be36e'; x.beginPath(); x.roundRect(136 - 112 * r, H * 0.62, Math.max(1, 112 * r), 10, 5); x.fill();
    x.font = `600 14px ${FONT}`; x.fillStyle = '#8fa6b0'; x.fillText('출력', 432, H * 0.8); x.fillText('회생', 80, H * 0.8); x.fillStyle = '#fff'; x.font = `800 24px ${FONT}`; x.fillText(st.lap || (st.odo / 1000).toFixed(1) + ' km', 432, H * 0.4); x.fillText(String(st.gear), 80, H * 0.4); if (st.delta != null) { x.font = `800 20px ${FONT}`; x.fillStyle = st.delta <= 0 ? '#3ff07c' : '#ff6a5a'; x.fillText((st.delta <= 0 ? '−' : '+') + Math.abs(st.delta).toFixed(2), 432, H * 0.2); }
    this.lamps(st, 200, H - 14, 40); this.arrows(st, 18, 22, 494);
  }
  arrows(st, y0, xl, xr) { const x = this.gctx, b = st.blinkOn; x.textAlign = 'center'; x.font = `800 22px ${FONT}`; x.fillStyle = b && (st.sig === -1 || st.sig === 2) ? '#2bff6a' : '#10201a'; x.fillText('◀', xl, y0); x.fillStyle = b && (st.sig === 1 || st.sig === 2) ? '#2bff6a' : '#10201a'; x.fillText('▶', xr, y0); }
  lamps(st, lx, y, d) { const x = this.gctx, L = (t, c) => { x.fillStyle = c; x.font = `700 13px ${FONT}`; x.textAlign = 'center'; x.fillText(t, lx, y); lx += d; }; if (st.hand) L('(P)', '#ff3b30'); if (!st.belt) L('안전띠', '#ff3b30'); if (!st.engineOn) L('시동', '#ffb020'); if (st.lights) L('전조등', '#3fa0ff'); if (st.abs) L('ABS', '#ffb020'); if (st.tc) L('TC', '#ffb020'); }
  // 클래식: 크림색 바늘 계기 두 개와 작은 계기
  drawClassic(st) {
    const x = this.gctx, W = 512, H = this.GH; x.fillStyle = '#2a1509'; x.fillRect(0, 0, W, H); for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(${i % 2 ? 110 : 60},${i % 2 ? 58 : 28},18,.35)`; x.lineWidth = 3 + i % 4; x.beginPath(); x.moveTo(0, i * 15 + 4); x.bezierCurveTo(150, i * 15 - 6, 330, i * 15 + 16, W, i * 15 + 2); x.stroke(); }
    const dial = (cx, cy, R, max, val, step, t, red) => { const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25; x.fillStyle = '#d9dde0'; x.beginPath(); x.arc(cx, cy, R + 6, 0, 6.3); x.fill(); x.fillStyle = '#101214'; x.beginPath(); x.arc(cx, cy, R + 1, 0, 6.3); x.fill(); if (red) { x.strokeStyle = '#c03020'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, R - 5, a0 + (a1 - a0) * red / max, a1); x.stroke(); } x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = x.fillStyle = '#f1e7c9'; for (let v = 0; v <= max + 1e-6; v += step / 2) { const a = a0 + (a1 - a0) * v / max, M = Math.abs(v / step - Math.round(v / step)) < 1e-6, r0 = R - (M ? 12 : 7); x.lineWidth = M ? 2.6 : 1.4; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * (R - 2), cy + Math.sin(a) * (R - 2)); x.stroke(); if (M) { x.font = `600 ${R > 60 ? 14 : 9}px ${FONT}`; x.fillText(String(v), cx + Math.cos(a) * (R - 24), cy + Math.sin(a) * (R - 24)); } } x.font = `500 11px ${FONT}`; x.fillText(t, cx, cy + R * 0.5); const a = a0 + (a1 - a0) * clamp(val / max, 0, 1.03); x.strokeStyle = '#ff5a34'; x.lineWidth = 3.4; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - Math.cos(a) * 12, cy - Math.sin(a) * 12); x.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); x.stroke(); x.fillStyle = '#1a1c1e'; x.beginPath(); x.arc(cx, cy, 8, 0, 6.3); x.fill(); };
    dial(110, H / 2, 82, 240, Math.abs(st.kmh), 40, 'km/h'); dial(402, H / 2, 82, 8, st.rpm / 1000, 1, 'x1000', 6.8); dial(256, H * 0.34, 38, 120, 82 + Math.min(20, st.rpm / 500), 60, '수온'); x.fillStyle = '#f1e7c9'; x.font = `800 26px ${FONT}`; x.fillText(String(st.gear), 256, H * 0.72); x.font = `600 13px ${FONT}`; x.fillText(st.lap || (st.odo / 1000).toFixed(1) + ' km', 256, H * 0.88); this.arrows(st, 16, 210, 302); this.lamps(st, 226, H - 6, 34);
  }
  // 경주용: 변속등, 큰 단수, 랩 차이, 타이어 온도
  drawRace(st) {
    const x = this.gctx, W = 512, H = this.GH, red = this.S.redline, ev = this.ev; x.fillStyle = '#020303'; x.fillRect(0, 0, W, H); x.textAlign = 'center'; x.textBaseline = 'middle';
    const n = 15, on = ev ? st.thr * n : clamp((st.rpm / red - 0.7) / 0.28, 0, 1) * n, fl = !ev && st.rpm > red * 0.975 && (performance.now() / 60 | 0) % 2; for (let i = 0; i < n; i++) { x.fillStyle = fl ? '#2a7bff' : i < on ? (i < 6 ? '#28e060' : i < 11 ? '#ff2a1c' : '#2a7bff') : '#12161a'; x.beginPath(); x.roundRect(14 + i * 32.6, 8, 28, 16, 5); x.fill(); }
    x.fillStyle = '#fff'; x.font = `900 ${H * 0.52}px ${FONT}`; x.fillText(String(st.gear).replace(/^[DM](?=\d)/, ''), 256, H * 0.52); x.strokeStyle = '#2b3238'; x.lineWidth = 2; x.strokeRect(196, H * 0.2, 120, H * 0.62);
    x.font = `800 ${H * 0.2}px ${FONT}`; x.fillText(String(Math.round(Math.abs(st.kmh))), 98, H * 0.33); x.font = `600 14px ${FONT}`; x.fillStyle = '#7f8b96'; x.fillText('km/h', 98, H * 0.47); x.fillStyle = '#ffd21e'; x.font = `800 ${H * 0.115}px ${FONT}`; x.fillText(st.lap || '--:--.-', 414, H * 0.3); if (st.delta != null) { x.fillStyle = st.delta <= 0 ? '#0c8f3c' : '#b02418'; x.fillRect(334, H * 0.39, 160, H * 0.17); x.fillStyle = '#fff'; x.fillText((st.delta <= 0 ? '−' : '+') + Math.abs(st.delta).toFixed(2), 414, H * 0.48); }
    const T = st.temp || [70, 70, 70, 70], col = t => (t < 60 ? '#2f7bff' : t < 105 ? '#1fbf5a' : t < 122 ? '#f0a51e' : '#e5311f'); [[0, 40, 0.62], [1, 98, 0.62], [2, 40, 0.81], [3, 98, 0.81]].forEach(([i, X, Y]) => { x.fillStyle = col(T[i]); x.beginPath(); x.roundRect(X, H * Y, 50, H * 0.155, 5); x.fill(); x.fillStyle = '#fff'; x.font = `700 15px ${FONT}`; x.fillText(String(Math.round(T[i])), X + 25, H * (Y + 0.085)); });
    x.fillStyle = '#7f8b96'; x.font = `600 14px ${FONT}`; x.fillText('회전수', 414, H * 0.66); x.fillStyle = '#fff'; x.font = `800 ${H * 0.115}px ${FONT}`; x.fillText(ev ? Math.round(st.thr * 100) + '%' : String(Math.round(st.rpm / 50) * 50), 414, H * 0.78); this.lamps(st, 214, H * 0.92, 40); if (st.blinkOn) this.arrows(st, H * 0.92, 350, 490);
  }

  // 내비/미니맵
  drawNav(st, world, route) {
    const x = this.nctx, W = 320, H = 192;
    x.fillStyle = '#0f1720'; x.fillRect(0, 0, W, H);
    const sc = 0.55, cx = W / 2, cy = H * 0.62;
    x.save(); x.translate(cx, cy); x.rotate(st.h + Math.PI); x.scale(sc, sc); x.translate(-st.x, -st.z);
    // 블록
    x.fillStyle = '#26313d';
    for (const bk of world.blocks) x.fillRect(bk.x0, bk.z0, bk.x1 - bk.x0, bk.z1 - bk.z0);
    if (world.o) { const o = world.o; x.strokeStyle = '#e8edf2'; x.lineWidth = 15; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i <= o.N; i += 2) { const k = i % o.N; if (i) x.lineTo(o.x[k], o.z[k]); else x.moveTo(o.x[k], o.z[k]); } x.closePath(); x.stroke(); }
    if (st.cars) for (const c of st.cars) { x.fillStyle = '#ffb21e'; x.beginPath(); x.arc(c.x, c.z, 9, 0, 6.3); x.fill(); }
    // 경로
    if (route && route.length > 1) {
      x.strokeStyle = '#2f8bff'; x.lineWidth = 9; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath();
      route.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
      const e = route[route.length - 1]; x.fillStyle = '#ff4d4d'; x.beginPath(); x.arc(e[0], e[1], 9, 0, Math.PI * 2); x.fill();
    }
    if (st.target) { x.fillStyle = '#ffcc00'; x.beginPath(); x.arc(st.target[0], st.target[1], 8, 0, Math.PI * 2); x.fill(); }
    x.restore();
    // 내 차
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(cx, cy - 11); x.lineTo(cx + 8, cy + 8); x.lineTo(cx, cy + 4); x.lineTo(cx - 8, cy + 8); x.closePath(); x.fill();
    // 상단 안내
    x.fillStyle = 'rgba(8,12,18,0.85)'; x.fillRect(0, 0, W, 46);
    x.fillStyle = '#ffffff'; x.font = `700 21px ${FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(st.navText || '자유 주행', 12, 24);
    x.textAlign = 'right'; x.fillStyle = '#9fb3c8'; x.font = `600 17px ${FONT}`;
    x.fillText(st.navDist || '', W - 12, 24);
    if (!st.limit) { this.ntex.needsUpdate = true; return; }
    // 하단: 제한속도
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(W - 30, H - 30, 20, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#d7261e'; x.lineWidth = 5; x.beginPath(); x.arc(W - 30, H - 30, 18, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#111'; x.font = `800 17px ${FONT}`; x.textAlign = 'center'; x.fillText(String(st.limit), W - 30, H - 29);
    this.ntex.needsUpdate = true;
  }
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
    this.camRear.layers.set(0); this.camRear.layers.enable(4); this.camRear.layers.enable(6); // 4: 연기·먼지
    for (const c of [this.camL, this.camR]) { c.layers.set(0); c.layers.enable(L_EXTERIOR); c.layers.enable(4); c.layers.enable(6); }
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
