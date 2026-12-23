// 운전석 실내: 대시보드, 회전하는 핸들, 계기판(캔버스), 내비 화면, 룸미러/사이드미러
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, clamp, DEG } from './util.js';
import { FONT, canvas } from './textures.js';
import { mat, hudTexMaterial } from './gfx.js';
import { CARS } from './vehicle.js';
import { DESIGNS, hoodGeo } from './carbody.js';

export const EYE = new THREE.Vector3(0.37, 1.13, -0.36);
export const L_COCKPIT = 1, L_EXTERIOR = 2;

export class Cockpit {
  // car: buildCar() 결과 (보닛이 같은 도장 재질을 쓴다)
  constructor(car) {
    const root = this.group = new THREE.Group(), g = this.inner = new THREE.Group(), S = CARS[car.id], D = DESIGNS[car.id], sport = this.sport = car.id !== 'sedan', ev = this.ev = S.box === 'ev';
    this.S = S; this.eye = new THREE.Vector3(0.37, S.eye[0], S.eye[1]); g.position.set(0, S.eye[0] - EYE.y, S.eye[1] - EYE.z); root.add(g);
    const zE = D.can[D.can.length - 1][0] - g.position.z - 0.04;
    const b = new GeoBuilder();
    const ACC = { seraphin: 0x54161a, acheron: 0x5a120c, grantino: 0x8a5a34, voltega: 0x7c838a, oberon: 0x22252a }[car.id];
    const DASH = sport ? 0x1a1b1e : 0x3a3c41, DASH_TOP = sport ? 0x111214 : 0x232529, TRIM = sport ? ACC : 0x4a4e54, ROOF = sport ? 0x17181a : 0xc4beb2, SILVER = 0xaab0b6, PIL = sport ? 0x141517 : 0x34363a;
    // 대시보드 (측면 프로파일 압출) — 운전자 시선보다 충분히 낮게
    {
      const pts = [[zE, 0.9], [0.52, 0.935], [0.3, 0.915], [0.22, 0.875], [0.2, 0.55], [zE, 0.55]].map(([z, y]) => new THREE.Vector2(z, y));
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 1.58, bevelEnabled: false });
      geo.rotateY(-Math.PI / 2); geo.translate(0.79, 0, 0);
      const n = geo.attributes.normal, cols = new Float32Array(n.count * 3), c1 = new THREE.Color(DASH_TOP), c2 = new THREE.Color(DASH);
      for (let i = 0; i < n.count; i++) { const c = n.getY(i) > 0.5 ? c1 : c2; cols.set([c.r, c.g, c.b], i * 3); }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      b.add(geo, {});
    }
    // 계기판 차양(비너클)
    b.box(0.46, 0.022, 0.15, { x: 0.37, y: 1.035, z: 0.335, rx: -0.1, color: DASH_TOP });
    for (const sx of [-1, 1]) b.box(0.022, 0.15, 0.15, { x: 0.37 + sx * 0.225, y: 0.965, z: 0.335, color: DASH_TOP });
    b.box(0.44, 0.13, 0.02, { x: 0.37, y: 0.95, z: 0.405, color: 0x141519 });
    // 센터 스택, 송풍구
    b.box(0.3, 0.3, 0.1, { x: 0.0, y: 0.74, z: 0.22, color: TRIM });
    for (const vx of [-0.07, 0.07]) b.box(0.11, 0.05, 0.02, { x: vx, y: 0.84, z: 0.165, color: 0x16171a });
    for (const vx of [0.66, -0.66]) b.box(0.12, 0.06, 0.04, { x: vx, y: 0.86, z: 0.19, color: 0x16171a });
    for (let k = 0; k < 4; k++) b.box(0.035, 0.02, 0.012, { x: -0.09 + k * 0.06, y: 0.68, z: 0.168, color: SILVER });
    // 기어 콘솔 / 레버
    b.box(0.22, 0.18, 0.6, { x: 0.0, y: 0.56, z: -0.15, color: TRIM });
    b.cyl(0.012, 0.016, 0.16, 8, { x: 0.0, y: 0.72, z: -0.12, rx: -0.2, color: 0x1a1a1a });
    b.add(new THREE.SphereGeometry(0.035, 10, 8), { x: 0.0, y: 0.8, z: -0.14, sy: 1.25, color: 0x2a2c30 });
    // A필러, 헤더, 루프, 선바이저
    const pillar = (x0, y0, z0, x1, y1, z1, w) => {
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
      const geo = new THREE.BoxGeometry(w, len, 0.09);
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(0, 0, 1));
      geo.rotateX(Math.PI / 2); geo.applyMatrix4(m); geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      b.add(geo, { color: PIL });
    };
    pillar(0.78, 0.89, zE - 0.12, 0.66, 1.37, 0.12, sport ? 0.075 : 0.09);
    pillar(-0.78, 0.89, zE - 0.12, -0.66, 1.37, 0.12, sport ? 0.075 : 0.09);
    if (sport) { b.box(1.5, 0.03, 0.02, { x: 0, y: 0.9, z: 0.21, color: ACC }); for (const sx of [1, -1]) b.box(0.1, 0.2, 1.1, { x: sx * 0.75, y: 0.78, z: -0.1, color: ACC }); }
    b.box(1.42, 0.07, 0.14, { x: 0, y: 1.37, z: 0.11, color: ROOF });
    b.add(new THREE.PlaneGeometry(1.5, 1.5), { x: 0, y: 1.405, z: -0.62, rx: Math.PI / 2, color: ROOF });
    b.box(0.34, 0.025, 0.17, { x: 0.37, y: 1.36, z: 0.0, rx: 0.12, color: sport ? 0x1c1d20 : 0xb0aa9e });
    b.box(0.34, 0.025, 0.17, { x: -0.37, y: 1.36, z: 0.0, rx: 0.12, color: sport ? 0x1c1d20 : 0xb0aa9e });
    // 도어 (운전석/조수석)
    for (const sx of [1, -1]) {
      b.box(0.08, 0.5, 1.5, { x: sx * 0.8, y: 0.68, z: -0.15, color: 0x3a3c40 });
      b.box(0.14, 0.05, 1.5, { x: sx * 0.76, y: 0.94, z: -0.15, color: 0x2c2e31 });
      b.box(0.1, 0.06, 0.38, { x: sx * 0.74, y: 0.76, z: -0.25, color: 0x55585d });
      b.box(0.06, 0.42, 0.08, { x: sx * 0.76, y: 1.18, z: -0.9, color: PIL }); // B필러
    }
    // 조수석 시트 등받이
    b.box(0.5, 0.62, 0.12, { x: -0.38, y: 0.86, z: -0.72, rx: -0.15, color: 0x34353a });
    b.box(0.26, 0.18, 0.1, { x: -0.38, y: 1.25, z: -0.78, color: 0x34353a });
    const hoodMesh = new THREE.Mesh(hoodGeo(car.id), car.body.material);
    const mesh = new THREE.Mesh(b.build(), mat({ vertexColors: true, side: THREE.DoubleSide, roughness: sport ? 0.62 : 0.78, envMapIntensity: 0.55 })); mesh.receiveShadow = true;
    g.add(mesh); root.add(hoodMesh);
    // 앞유리 상단 차양 띠
    {
      const c = canvas(4, 64), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64);
      gr.addColorStop(0, 'rgba(10,20,30,0.5)'); gr.addColorStop(0.45, 'rgba(10,20,30,0.15)'); gr.addColorStop(1, 'rgba(10,20,30,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const band = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.22), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      band.position.set(0, 1.27, 0.32); band.rotation.set(-0.95, Math.PI, 0);
      g.add(band);
    }
    // 핸들 (계기판은 핸들 위쪽 틈으로 보이도록)
    const wheel = this.wheel = new THREE.Group();
    {
      const wb = new GeoBuilder();
      { const t = new THREE.TorusGeometry(sport ? 0.178 : 0.185, sport ? 0.0215 : 0.0205, 14, 64); if (sport) { const p = t.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.118) p.setY(i, -0.118 + (p.getY(i) + 0.118) * 0.32); t.computeVertexNormals(); } wb.add(t, { color: sport ? 0x141416 : 0x1d1f22 }); }
      wb.add(new THREE.CylinderGeometry(0.072, 0.078, 0.07, 24), { rx: Math.PI / 2, z: 0.02, color: 0x34373c });
      wb.add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16), { rx: Math.PI / 2, z: -0.018, color: SILVER });
      for (const [a, len] of [[0, 0.12], [Math.PI, 0.12], [-Math.PI / 2, 0.11]]) {
        wb.box(len, 0.05, 0.024, { x: Math.cos(a) * (0.072 + len / 2) , y: Math.sin(a) * (0.072 + len / 2) * (sport && a < 0 ? 0.86 : 1), rz: a, color: sport ? 0x26282c : 0x5a5e64 });
      }
      wb.box(0.05, 0.014, 0.03, { y: sport ? 0.179 : 0.186, z: -0.006, color: sport ? 0xd21f1a : 0xff8a3d }); // 12시 표시
      const wm = new THREE.Mesh(wb.build(), mat({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.8 }));
      wheel.add(wm);
    }
    this.wheelBase = new THREE.Group();
    this.wheelBase.position.set(0.37, 0.88, 0.1);
    this.wheelBase.rotation.set(0.38, 0, 0);
    this.wheelBase.add(wheel);
    if (sport && !ev) { const pb = new GeoBuilder(); for (const sx of [1, -1]) pb.box(0.045, 0.13, 0.008, { x: sx * 0.125, y: 0.05, z: 0.045, rz: -sx * 0.18, color: 0x0c0d0e }); this.wheelBase.add(new THREE.Mesh(pb.build(), mat({ vertexColors: true, roughness: 0.3 }))); }
    // 스티어링 칼럼
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 10), mat({ color: 0x2a2c30 }));
    col.rotation.x = Math.PI / 2; col.position.z = 0.17; this.wheelBase.add(col);
    g.add(this.wheelBase);
    // 계기판 (캔버스)
    this.gc = canvas(512, 192); this.gctx = this.gc.getContext('2d');
    this.gtex = new THREE.CanvasTexture(this.gc); this.gtex.colorSpace = THREE.SRGBColorSpace; this.gtex.anisotropy = 4;
    this.screens = [];
    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.135), new THREE.MeshBasicMaterial({ map: this.gtex }));
    gauge.position.set(0.37, 0.955, 0.3); gauge.lookAt(EYE.x, EYE.y, EYE.z); g.add(gauge); this.screens.push(gauge.material);
    // 내비 화면
    this.nc = canvas(320, 192); this.nctx = this.nc.getContext('2d');
    this.ntex = new THREE.CanvasTexture(this.nc); this.ntex.colorSpace = THREE.SRGBColorSpace;
    const nav = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.132), new THREE.MeshBasicMaterial({ map: this.ntex }));
    nav.position.set(0.0, 0.93, 0.3); nav.lookAt(EYE.x, EYE.y, EYE.z); g.add(nav); this.screens.push(nav.material);
    const navFrame = new THREE.Mesh(new THREE.BoxGeometry(0.236, 0.146, 0.02), mat({ color: 0x141517 }));
    navFrame.position.copy(nav.position); navFrame.quaternion.copy(nav.quaternion); navFrame.translateZ(-0.012); g.add(navFrame);
    // 룸미러
    this.rearMirror = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.07), new THREE.MeshBasicMaterial({ color: 0x777777 }));
    this.rearMirror.position.set(0.06, 1.25, 0.2);
    this.rearMirror.lookAt(EYE.x + 0.1, EYE.y + 0.02, EYE.z);
    const rmFrame = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.085, 0.03), mat({ color: 0x1b1c1e }));
    rmFrame.position.copy(this.rearMirror.position); rmFrame.quaternion.copy(this.rearMirror.quaternion); rmFrame.translateZ(-0.017);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 6), mat({ color: 0x1b1c1e }));
    stem.position.set(0.06, 1.31, 0.22);
    g.add(this.rearMirror, rmFrame, stem);
    root.traverse(o => { o.layers.set(L_COCKPIT); });
    this.lastG = 0; this.lastN = 0;
  }

  // 화면 밝기를 노출에 맞춤 (밤에 눈부시지 않게)
  setExposure(e) { for (const m of this.screens) m.color.setScalar(0.72 / e); }
  dispose(keep) { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== keep) o.material.dispose(); }); this.gtex.dispose(); this.ntex.dispose(); }

  update(veh, steerDeg) {
    this.wheel.rotation.z = steerDeg * DEG;
  }

  // 계기판 그리기
  drawGauges(st) {
    if (this.sport) return this.drawSport(st);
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
    this.gtex.needsUpdate = true;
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
    this.gtex.needsUpdate = true;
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
    for (const rt of [this.rtRear]) { rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.x = -1; rt.texture.offset.x = 1; }
    this.camRear = new THREE.PerspectiveCamera(15, 4, 0.5, 6000);
    this.camL = new THREE.PerspectiveCamera(24, 256 / 176, 0.3, 6000);
    this.camR = new THREE.PerspectiveCamera(24, 256 / 176, 0.3, 6000);
    this.camRear.layers.set(0);
    for (const c of [this.camL, this.camR]) { c.layers.set(0); c.layers.enable(L_EXTERIOR); }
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
  setRearMaterial(mesh) { mesh.material.dispose(); mesh.material = new THREE.MeshBasicMaterial({ map: this.rtRear.texture }); this.rear = mesh; }

  // car: 플레이어 차체 Object3D (월드 행렬)
  render(car, cockpitView, D) {
    if (!this.enabled) return;
    const f = this.frame++, G = this.gfx, hw = D.W / 2, zt = -D.L / 2 - 0.15, zm = D.can[D.can.length - 1][0] - 0.4;
    const place = (cam, x, y, z, yaw, pitch) => {
      cam.position.set(x, y, z).applyMatrix4(car.matrixWorld);
      cam.quaternion.setFromRotationMatrix(car.matrixWorld);
      cam.rotateY(yaw); cam.rotateX(pitch); // 카메라는 -z를 보므로 차체 방향 그대로면 후방을 본다
    };
    const every = this.q === 'low' ? 3 : 2;
    if (f % every === 0 || !cockpitView) { place(this.camRear, 0, 1.15, zt, 0, -0.02); G.pass(this.rtRear, this.camRear); }
    if (cockpitView && this.showSide) {
      if (f % every === 1 % every) { place(this.camL, hw + 0.1, 1.0, zm, -0.2, -0.06); G.pass(this.rtL, this.camL); }
      if (f % every === (every === 2 ? 1 : 2)) { place(this.camR, -hw - 0.1, 1.0, zm, 0.26, -0.06); G.pass(this.rtR, this.camR); }
    }
    G.renderer.setRenderTarget(null);
  }
  renderOverlay() {
    if (!this.enabled || !this.showSide) return;
    this.gfx.overlay(this.oScene, this.oCam);
  }
}
