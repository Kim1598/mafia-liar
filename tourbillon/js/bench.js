// The watchmaker's bench: walnut desk, leather mat, movement holder, parts tray, screw dish,
// cushion and the hand tools. World units are millimetres; the mat top is at y = 2.2.
import * as THREE from 'three';
import { V3, DEG, TAU, circ, seg, rbox, SU, SUB, polar, sdf, extrude, mix } from './geo.js';
import { canvas, canvasTex } from './textures.js';

export const MAT_Y = 2.2;
export const TRAY_C = [-118, -6];     // tray centre (world x, z), left of the holder
export const CELL = 27;
export const DISH_C = [-40, 76];
export const CUSH_C = [150, 8];
export const JAW_ANGLES = [160, 340]; // plan angles (x right, y away from the viewer)

export function buildBench(M) {
  const group = new THREE.Group(); group.name = 'bench';
  const surfaces = [];
  const shade = (o, cast = true) => { o.castShadow = cast; o.receiveShadow = true; return o; };
  const mesh = (g, m, cast = true) => shade(new THREE.Mesh(g, m), cast);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);

  // desk
  {
    const g = new THREE.PlaneGeometry(2600, 1800); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2600, uv.getY(i) * 1800);
    const desk = mesh(g, M.get('wood'), false); desk.position.y = -0.01; group.add(desk); surfaces.push(desk);
  }
  // leather mat with saddle stitching
  {
    const mat = mesh(extrude(sdf(rbox(0, 0, 280, 180, 16), 0, 0, 290, 0.6), MAT_Y, 0.7), [M.get('deskMat'), M.get('deskMat')], false);
    group.add(mat); surfaces.push(mat);
    const pts = []; const hw = 271, hh = 171, r = 10;
    const pushArc = (cx, cy, a0) => { for (let i = 0; i <= 8; i++) { const a = (a0 + i * 90 / 8) * DEG; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    pushArc(hw - r, hh - r, 0); pushArc(-hw + r, hh - r, 90); pushArc(-hw + r, -hh + r, 180); pushArc(hw - r, -hh + r, 270);
    const path = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, MAT_Y + 0.05, -y)), true, 'catmullrom', 0.1);
    const L = path.getLength(), n = Math.floor(L / 4.2);
    const st = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.35, 0.7), M.get('stitch'), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new V3(), t = new V3();
    for (let i = 0; i < n; i++) {
      path.getPointAt(i / n, p); path.getTangentAt(i / n, t);
      q.setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-t.z, t.x));
      m4.compose(p, q, new V3(1, 1, 1)); st.setMatrixAt(i, m4);
    }
    st.receiveShadow = true; group.add(st);
  }
  // warm light pool from the bench lamp (a soft additive decal on the mat)
  {
    const [c, x] = canvas(512);
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, 'rgba(255,214,160,0.55)'); g.addColorStop(0.45, 'rgba(255,190,130,0.18)'); g.addColorStop(1, 'rgba(255,170,110,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(-10, MAT_Y + 0.06, 0); pool.renderOrder = 1; group.add(pool);
  }

  // ---------------- movement holder ----------------
  const holder = new THREE.Group(); group.add(holder);
  const jaws = [];
  {
    const an = M.get('anodized'), alu = M.get('alu'), brass = M.get('brass');
    const base = SU(3, circ(0, 0, 21), ...JAW_ANGLES.map((a) => seg(...polar(14, a), ...polar(47, a), 6, 6)));
    const b = mesh(extrude(sdf(base, 0, 0, 50, 0.12), 2.0, 0.4), [an, an]); b.position.y = MAT_Y; holder.add(b);
    const ped = mesh(new THREE.CylinderGeometry(15.5, 16.5, 4.4, 72), an); ped.position.y = MAT_Y + 2 + 2.2; holder.add(ped);
    const top = mesh(new THREE.LatheGeometry([[11.5, 8.6], [15.6, 8.6], [15.6, 9.0], [15.2, 9.25], [11.8, 9.25], [11.5, 9.0], [11.5, 8.6]].map(([r, y]) => new THREE.Vector2(r, y)), 72), brass);
    holder.add(top);
    const felt = mesh(new THREE.CircleGeometry(11.5, 48), M.get('felt')); felt.rotation.x = -Math.PI / 2; felt.position.y = 8.9; holder.add(felt);
    const padM = phys({ color: '#e4dccd', roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    // rounded blocks: plan rectangle (x along the jaw, y across it) extruded upwards with a soft bevel
    const rblock = (cx, hw, hd, h, r, bev) => { const g = extrude(sdf(rbox(cx, 0, hw, hd, r), cx, 0, Math.max(hw, hd) + 1, 0.08), h, bev); return g; };
    const railG = rblock(31, 17, 1.6, 0.7, 0.8, 0.2), blkG = rblock(7, 5, 5, 3, 1.4, 0.5), postG = rblock(4.25, 1.75, 3.5, 12.2, 0.7, 0.45), padG = rblock(1.3, 1.3, 3.5, 3.4, 0.5, 0.35);
    const knG = new THREE.CylinderGeometry(2.6, 2.6, 3.4, 40); knG.rotateZ(Math.PI / 2);
    for (const a of JAW_ANGLES) {
      const J = new THREE.Group(); J.rotation.y = a * DEG; holder.add(J);
      const rail = mesh(railG, [an, an]); rail.position.y = MAT_Y + 2.0; J.add(rail);
      const S = new THREE.Group(); J.add(S);
      const blk = mesh(blkG, [an, an]); blk.position.y = MAT_Y + 2.0; S.add(blk);
      const post = mesh(postG, [an, an]); post.position.y = MAT_Y + 2.0 + 2.0; S.add(post);
      const pad = mesh(padG, [padM, padM]); pad.position.y = 12.9; S.add(pad);
      const knob = mesh(knG, brass); knob.position.set(8.0, 10.2, 0); S.add(knob);
      jaws.push(S);
    }
  }
  const setOpen = (t) => { for (const S of jaws) S.position.x = mix(16.95, 28, t); };
  setOpen(1);

  // ---------------- parts tray ----------------
  const tray = new THREE.Group(); tray.position.set(TRAY_C[0], 0, TRAY_C[1]); group.add(tray);
  const cols = 4, rows = 5, W = cols * CELL + 10, D = rows * CELL + 10;
  const cellPos = [];
  {
    const an = M.get('anodized');
    const base = mesh(extrude(sdf(rbox(0, 0, W / 2, D / 2, 6), 0, 0, Math.max(W, D) / 2 + 4, 0.25), 2.0, 0.5), [an, an]); base.position.y = MAT_Y; tray.add(base);
    const holes = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = -W / 2 + 5 + CELL * (c + 0.5), y = D / 2 - 5 - CELL * (r + 0.5);
      holes.push(rbox(x, y, CELL / 2 - 1.1, CELL / 2 - 1.1, 3.5));
      cellPos.push(new V3(TRAY_C[0] + x, MAT_Y + 2.8, TRAY_C[1] - y));
    }
    const frame = mesh(extrude(sdf(SUB(rbox(0, 0, W / 2, D / 2, 6), ...holes), 0, 0, Math.max(W, D) / 2 + 4, 0.2), 6.5, 0.6), [an, an]); frame.position.y = MAT_Y + 2; tray.add(frame);
    const feltM = phys({ color: '#23252b', roughness: 0.96, metalness: 0, sheen: 0.7, sheenRoughness: 0.5, sheenColor: '#6a7080', envMapIntensity: 0.5 });
    const fg = extrude(sdf(rbox(0, 0, CELL / 2 - 1.1, CELL / 2 - 1.1, 3.5), 0, 0, CELL / 2 + 1, 0.1), 0.8, 0.2);
    for (const p of cellPos) { const f = mesh(fg, feltM, false); f.position.set(p.x, MAT_Y + 2.0, p.z); group.add(f); surfaces.push(f); }
    surfaces.push(frame, base);
  }

  // ---------------- screw dish ----------------
  {
    const prof = [[0, 3.7], [16.8, 3.9], [18.4, 5.4], [19.4, 6.3], [20.3, 6.1], [20.8, 4.6], [20.6, 2.2], [0, 2.2]];
    const g = new THREE.LatheGeometry(prof.reverse().map(([r, y]) => new THREE.Vector2(r, y)), 72);
    const d = mesh(g, M.get('alu')); d.position.set(DISH_C[0], 0, DISH_C[1]); group.add(d); surfaces.push(d);
  }
  // ---------------- cushion ----------------
  {
    const prof = [[0, 10.2], [52, 10.2], [56.5, 9.4], [59.5, 7.6], [62, 4.6], [62, 2.2], [0, 2.2]];
    const g = new THREE.LatheGeometry(prof.reverse().map(([r, y]) => new THREE.Vector2(r, y)), 96);
    g.scale(95 / 62, 1, 1);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i), -pos.getZ(i));
    const c = mesh(g, M.get('cushion')); c.position.set(CUSH_C[0], 0, CUSH_C[1]); group.add(c); surfaces.push(c);
  }
  // ---------------- decor: eye loupe, dust blower, oiler stand ----------------
  {
    const black = phys({ color: '#0e0e10', roughness: 0.35, metalness: 0.2, clearcoat: 0.6 });
    const loupe = new THREE.Group(); loupe.position.set(214, MAT_Y, -112); loupe.rotation.y = 0.5; group.add(loupe);
    const lb = mesh(new THREE.LatheGeometry([[12, 0], [14, 0.5], [14.5, 3], [11, 22], [10.5, 24], [9.2, 24], [9.2, 2], [11, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 64), black);
    lb.rotation.z = Math.PI / 2; lb.position.y = 14.5; loupe.add(lb);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(9.2, 40), M.get('glass')); lens.rotation.y = Math.PI / 2; lens.position.set(-23.5, 14.5, 0); lens.userData.glass = true; loupe.add(lens);
    const bl = new THREE.Group(); bl.position.set(-238, MAT_Y, 98); bl.rotation.y = 2.4; group.add(bl);
    const rubber = phys({ color: '#5b1014', roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#ff9b8a') });
    const bulb = mesh(new THREE.SphereGeometry(22, 40, 28), rubber); bulb.scale.set(1, 0.82, 1); bulb.position.y = 18; bl.add(bulb);
    const nz = mesh(new THREE.CylinderGeometry(2.2, 6.5, 34, 24), black); nz.rotation.z = Math.PI / 2; nz.position.set(-36, 12, 0); bl.add(nz);
    const oil = new THREE.Group(); oil.position.set(-238, MAT_Y, -128); group.add(oil);
    const ob = mesh(new THREE.CylinderGeometry(26, 27, 5, 64), M.get('brass')); ob.position.y = 2.5; oil.add(ob);
    for (let i = 0; i < 3; i++) { const [x, y] = polar(14, 90 + i * 120); const cup = mesh(new THREE.CylinderGeometry(6, 6, 7, 32), M.get('glass')); cup.position.set(x, 8.5, -y); oil.add(cup); const ins = mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 24), phys({ color: '#c79a3c', roughness: 0.1, transmission: 0, clearcoat: 1 })); ins.position.set(x, 6, -y); oil.add(ins); }
  }

  // ---------------- slots for removed parts ----------------
  const slots = {
    cell: (i) => cellPos[i].clone(),
    dish: (k, i, n) => { const [x, y] = polar(9.5 - (i % 2) * 3.5, k * 36 + i * 15 - (n - 1) * 7); return new V3(DISH_C[0] + x, 3.85, DISH_C[1] - y); },
    cushion: { boite: new V3(190, 10.2, 2), fond: new V3(120, 10.2, -18), cadran: new V3(120, 10.2, 32), tige: new V3(185, 10.2, 47) },
    mat: { strap12: { pos: new V3(14, MAT_Y, -114), yaw: -Math.PI / 2 }, strap6: { pos: new V3(-6, MAT_Y, -148), yaw: Math.PI / 2 } },
  };

  return { group, surfaces, setOpen, slots, tools: buildTools(M) };
}

// ---------------- tools: tip at the origin, body along +Y ----------------
function buildTools(M) {
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };
  const T = {};
  const steel = M.get('steel'), alu = M.get('alu');
  const black = phys({ color: '#141416', metalness: 0.5, roughness: 0.4 });

  { // tweezers: two tapered blades joined at the top
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(s * 0.12, 0); sh.lineTo(s * 0.45, 0); sh.lineTo(s * 3.9, 92); sh.lineTo(s * 2.0, 112); sh.lineTo(s * 0.4, 112); sh.lineTo(s * 1.6, 92); sh.lineTo(s * 0.12, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.18, bevelSegments: 2 });
      geo.translate(0, 0, -0.45); g.add(mesh(geo, steel));
    }
    const grip = mesh(new THREE.BoxGeometry(5.6, 26, 1.5), phys({ color: '#b7a07a', metalness: 1, roughness: 0.45 })); grip.position.y = 52; g.add(grip);
    T.brucelles = g;
  }
  { // screwdriver
    const g = new THREE.Group();
    const tip = mesh(new THREE.BoxGeometry(0.9, 1.6, 0.22), steel); tip.position.y = 0.8; g.add(tip);
    const blade = mesh(new THREE.CylinderGeometry(0.5, 0.5, 13, 16), steel); blade.position.y = 8; g.add(blade);
    const col = mesh(new THREE.CylinderGeometry(1.6, 2.2, 8, 24), steel); col.position.y = 18; g.add(col);
    const band = mesh(new THREE.CylinderGeometry(4.4, 4.4, 2.2, 32), phys({ color: '#2d4fbf', metalness: 0.8, roughness: 0.3 })); band.position.y = 23.1; g.add(band);
    const hd = mesh(new THREE.CylinderGeometry(4.5, 4.5, 68, 32), alu); hd.position.y = 58; g.add(hd);
    const cap = mesh(new THREE.CylinderGeometry(5.0, 5.0, 6, 32), black); cap.position.y = 95; g.add(cap);
    T.tournevis = g;
  }
  { // case-back wrench: three pins on a die with a bar handle
    const g = new THREE.Group();
    const die = mesh(new THREE.CylinderGeometry(20.5, 20.5, 4.5, 64), black); die.position.y = 7.6; g.add(die);
    for (let i = 0; i < 3; i++) { const [x, y] = polar(18.3, 30 + i * 120); const pin = mesh(new THREE.CylinderGeometry(0.85, 0.85, 6, 12), steel); pin.position.set(x, 3, -y); g.add(pin); }
    const bar = mesh(new THREE.CylinderGeometry(3.2, 3.2, 92, 24), alu); bar.rotation.z = Math.PI / 2; bar.position.y = 13; g.add(bar);
    const hub = mesh(new THREE.CylinderGeometry(6, 6, 6, 32), alu); hub.position.y = 12; g.add(hub);
    g.userData.centred = true;
    T.cle = g;
  }
  { // hand levers: two flat spatulas
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-1.1, 0); sh.quadraticCurveTo(0, -0.6, 1.1, 0); sh.lineTo(1.4, 60); sh.lineTo(-1.4, 60); sh.lineTo(-1.1, 0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 });
      const blade = mesh(geo, steel); blade.position.set(s * 2.6, 0, -0.25); blade.rotation.z = -s * 0.05; g.add(blade);
      const h = mesh(new THREE.CylinderGeometry(2.4, 2.6, 40, 20), black); h.position.set(s * 4.4, 78, 0); h.rotation.z = -s * 0.05; g.add(h);
    }
    T.leviers = g;
  }
  { // spring-bar tool
    const g = new THREE.Group();
    for (const s of [-1, 1]) { const p = mesh(new THREE.BoxGeometry(0.4, 3.2, 0.5), steel); p.position.set(s * 0.6, 1.6, 0); g.add(p); }
    const sh = mesh(new THREE.CylinderGeometry(0.9, 1.0, 15, 16), steel); sh.position.y = 10.5; g.add(sh);
    const body = mesh(new THREE.CylinderGeometry(3.8, 3.6, 86, 28), black); body.position.y = 61; g.add(body);
    const ring = mesh(new THREE.CylinderGeometry(3.95, 3.95, 3, 28), steel); ring.position.y = 22; g.add(ring);
    T.barrette = g;
  }
  { // finger in a latex cot
    const g = new THREE.Group();
    const f = mesh(new THREE.CapsuleGeometry(7.6, 46, 10, 24), M.get('latex')); f.scale.set(1, 1, 0.86); f.position.y = 7.6 + 23; g.add(f);
    const roll = mesh(new THREE.TorusGeometry(7.9, 1.0, 12, 40), M.get('latex')); roll.rotation.x = Math.PI / 2; roll.position.y = 46; roll.scale.set(1, 0.86, 1); g.add(roll);
    T.doigtier = g;
  }
  for (const g of Object.values(T)) { g.visible = false; g.traverse((o) => { if (o.isMesh) o.userData.tool = true; }); }
  return T;
}
