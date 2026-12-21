// The timepiece: 39 mm case, tourbillon dial and a manual-winding tourbillon calibre (28·T).
// Watch frame: +Y = dial side, +X = 3 o'clock, -Z = 12 o'clock. Units: millimetres.
import * as THREE from 'three';
import {
  V3, DEG, TAU, circ, ring, seg, rbox, SU, SUB, SSUB, polar, sdf, extrude, circleShape,
  gearPts, ratchetPts, escapePts, wheelShape, mix,
} from './geo.js';

export const H = 14.4;            // watch centre height above the bench
export const CAGE = [0, -7.6];    // tourbillon axis (plan)

// Lathe with crisp corners: a point written [r, y, 1] is doubled so normals do not smooth across it.
function latheH(pts, n = 160) {
  const out = [];
  for (const [r, y, c] of pts) { out.push(new THREE.Vector2(r, y)); if (c) out.push(new THREE.Vector2(r, y)); }
  return new THREE.LatheGeometry(out, n);
}

export function buildWatch(M) {
  const root = new THREE.Group(); root.name = 'watch';
  const caseG = new THREE.Group(); caseG.name = 'case';
  const mov = new THREE.Group(); mov.name = 'movement';
  root.add(mov);
  const parts = {}, anim = {};
  const RUBY = M.get('ruby'), HOLE = M.get('hole');
  RUBY.userData.shared = HOLE.userData.shared = true;

  const shade = (o) => { o.castShadow = true; o.receiveShadow = true; return o; };
  const mesh = (g, m) => shade(new THREE.Mesh(g, m));
  const at = (o, x, y, h = 0) => { o.position.set(x, h, -y); return o; };
  const grp = (x = 0, y = 0, h = 0) => at(new THREE.Group(), x, y, h);
  const slab = (shapes, thick, y0, mats, bevel = 0.06) => { const m = mesh(extrude(shapes, thick, bevel), mats); m.position.y = y0; return m; };

  function reg(id, obj, parent, o = {}) {
    parent.add(obj);
    const p = parts[id] || (parts[id] = { id, items: [], meshes: [], mats: new Set() });
    let spin = null; obj.traverse((x) => { if (!spin && x.userData.spin) spin = x; });
    p.items.push({ obj, parent, pos: obj.position.clone(), quat: obj.quaternion.clone(), scl: obj.scale.clone(), out: (o.out || new V3(0, 1, 0)).clone(), lift: o.lift ?? 3, spin, part: p });
    obj.traverse((m) => {
      if (!m.isMesh || m.userData.part || m.userData.glass) return;
      m.userData.part = id; p.meshes.push(m);
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => { if (!x.userData.shared) p.mats.add(x); });
    });
    return p;
  }

  // ---------- small hardware ----------
  const sgc = {};
  function screwGeo(r) {
    if (sgc[r]) return sgc[r];
    const h = Math.max(0.22, r * 0.5), hb = h * 0.55;
    const base = new THREE.CylinderGeometry(r, r * 0.98, hb, 40); base.translate(0, hb / 2, 0);
    const top = extrude(sdf(SUB(circ(0, 0, r), rbox(0, 0, r * 1.5, Math.max(0.045, r * 0.1))), 0, 0, r + 0.05, r / 70), h - hb, Math.min(0.06, r * 0.12));
    top.translate(0, hb, 0);
    return (sgc[r] = { base, top, h });
  }
  function screwMesh(r, mat, dir) {
    const g = new THREE.Group(), s = screwGeo(r), inner = new THREE.Group();
    inner.add(mesh(s.base, mat), mesh(s.top, mat));
    if (dir < 0) inner.rotation.x = Math.PI;
    inner.rotation.y = Math.random() * Math.PI;
    inner.userData.spin = true;
    g.add(inner);
    return g;
  }
  function screws(id, parent, list, surfaceY, dir, r = 0.6, o = {}) {
    const mat = M.get('blued');
    for (const [x, y] of list) {
      const g = screwMesh(r, mat, dir); at(g, x, y, surfaceY);
      reg(id, g, parent, { out: new V3(0, dir, 0), lift: 0.8 });
    }
    parts[id].screw = { r, lh: !!o.lh };
  }
  function jewel(parent, x, y, surfaceY, dir, r = 0.42, chaton = null) {
    const g = grp(x, y, surfaceY), inner = new THREE.Group();
    if (dir < 0) inner.rotation.x = Math.PI;
    g.add(inner);
    inner.add(mesh(new THREE.CylinderGeometry(r, r, 0.12, 32), RUBY));
    const h = new THREE.Mesh(new THREE.CircleGeometry(r * 0.2, 20), HOLE); h.rotation.x = -Math.PI / 2; h.position.y = 0.062; inner.add(h);
    if (chaton) { const c = mesh(extrude([circleShape(r * 1.9, r * 0.98)], 0.17, 0.05), chaton); c.position.y = -0.06; inner.add(c); }
    parent.add(g);
    return g;
  }

  // ================= CASE =================
  {
    const mt = M.get('metal');
    caseG.add(mesh(latheH([[16.85, -3.6, 1], [18.35, -3.6, 1], [18.85, -3.42], [19.25, -2.8], [19.48, -1.6], [19.52, -0.4], [19.45, 0.9], [19.28, 1.9], [19.05, 2.4, 1], [16.85, 2.4, 1], [16.85, -3.6]]), mt));
    caseG.add(mesh(latheH([[16.75, 2.4, 1], [19.05, 2.4, 1], [19.12, 2.75], [18.95, 3.3], [18.45, 3.72], [17.6, 3.95], [16.95, 3.88], [16.68, 3.55, 1], [16.62, 2.9], [16.75, 2.4]]), mt));
    const lug = new THREE.Shape();
    lug.moveTo(15.4, 2.05);
    lug.bezierCurveTo(18.6, 2.0, 21.6, 1.15, 23.35, -0.35);
    lug.quadraticCurveTo(24.25, -1.25, 23.6, -2.2);
    lug.bezierCurveTo(21.8, -2.6, 18.8, -2.95, 16.0, -3.15);
    lug.lineTo(15.4, -3.15);
    lug.closePath();
    const lg = new THREE.ExtrudeGeometry(lug, { depth: 1.7, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 4, curveSegments: 28 });
    lg.rotateY(-Math.PI / 2); lg.computeBoundingBox();
    lg.translate(-(lg.boundingBox.min.x + lg.boundingBox.max.x) / 2, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = mesh(lg, mt); l.position.x = sx * 11.2; l.scale.z = sz; caseG.add(l); }
    const tube = mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.2, 32), mt); tube.rotation.z = Math.PI / 2; tube.position.set(19.55, 0.6, 0); caseG.add(tube);
    const crystal = new THREE.Mesh(latheH([[0.001, 3.32], [16.62, 3.32, 1], [16.62, 3.72, 1], [15.5, 3.86], [12, 4.06], [7, 4.2], [0.001, 4.25]]), M.get('glass'));
    crystal.renderOrder = 10; crystal.userData.glass = true; caseG.add(crystal);
    reg('boite', caseG, root, { out: new V3(0, 1, 0), lift: 0 });
  }
  // caseback (screw-down, sapphire window, engraved)
  {
    const g = new THREE.Group(), mt = M.get('metal');
    const notches = [0, 1, 2, 3, 4, 5].map((i) => rbox(...polar(18.3, i * 60 + 30), 0.55, 0.9, 0.12, (i * 60 + 30) * DEG));
    g.add(slab(sdf(SUB(circ(0, 0, 18.25), circ(0, 0, 13.05), ...notches), 0, 0, 18.6, 0.05), 1.5, -5.1, [mt, mt], 0.22));
    const sap = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.2, 0.9, 96), M.get('glass'));
    sap.position.y = -4.45; sap.renderOrder = 10; sap.userData.glass = true; g.add(sap);
    const eg = new THREE.RingGeometry(13.35, 17.7, 160, 1); eg.rotateX(Math.PI / 2);
    const en = new THREE.Mesh(eg, M.get('engraving')); en.position.y = -5.103; en.rotation.y = Math.PI; g.add(en);
    reg('fond', g, caseG, { out: new V3(0, -1, 0), lift: 2.2 });
  }
  // crown and winding stem
  {
    const g = new THREE.Group(), mt = M.get('metal'), sm = M.get('steel');
    const stem = mesh(new THREE.CylinderGeometry(0.45, 0.45, 8.7, 16), sm); stem.rotation.z = Math.PI / 2; stem.position.set(15.85, 0.6, 0); g.add(stem);
    const wp = mesh(extrude([wheelShape(gearPts(14, 0.85, 0.12, 0.14), 0, 0, 0, 0)], 0.9, 0.05), sm); wp.rotation.z = -Math.PI / 2; wp.position.set(12.0, 0.6, 0); g.add(wp);
    const crown = new THREE.Group(); crown.position.set(20.15, 0.6, 0); g.add(crown);
    const cg = extrude([wheelShape(gearPts(30, 2.42, 0.1, 0.13, { wp: 0.3, wr: 0.34 }), 0, 0, 0, 0)], 2.4, 0.3, 3); cg.rotateZ(-Math.PI / 2);
    crown.add(mesh(cg, mt));
    const cap = new THREE.Mesh(new THREE.CircleGeometry(2.0, 48), M.get('metalCap')); cap.rotation.y = Math.PI / 2; cap.position.x = 2.405; crown.add(cap);
    reg('tige', g, caseG, { out: new V3(1, 0, 0), lift: 9 });
    anim.crown = crown;
  }
  // casing clamps (each with its screw)
  {
    const bm = M.get('blued'), sm = M.get('steel');
    const clampGeo = extrude(sdf(seg(-1.1, 0, 1.4, 0, 0.62, 0.52), 0.15, 0, 2.3, 0.012), 0.22, 0.05);
    for (const [x, y] of [[-12.9, -4.6], [12.4, 6.0]]) {
      const g = grp(x, y, 0); g.rotation.y = Math.atan2(y, x);
      const c = mesh(clampGeo, sm); c.rotation.x = Math.PI; g.add(c);
      const s = screwMesh(0.6, bm, -1); s.position.y = -0.22; g.add(s);
      reg('emb:vis', g, caseG, { out: new V3(0, -1, 0), lift: 0.8 });
    }
    parts['emb:vis'].screw = { r: 0.6 };
  }
  // straps
  {
    const tile = 46;
    function strapGeo(pts, w0, w1, t0, t1, dir) {
      const curve = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new V3(0, y, z * dir)), false, 'centripetal');
      const N = 150, K = 28, L = curve.getLength(), X = new V3(1, 0, 0);
      const pos = [], uv = [], idx = [];
      const p = new V3(), T = new V3(), Nn = new V3();
      for (let i = 0; i <= N; i++) {
        const s = i / N; curve.getPointAt(s, p); curve.getTangentAt(s, T);
        Nn.crossVectors(T, X).multiplyScalar(dir).normalize();
        const w = mix(w0, w1, Math.min(1, s * 1.1)), t = mix(t0, t1, Math.min(1, s * 4));
        for (let k = 0; k < K; k++) {
          const a = (k / K) * TAU, ca = Math.cos(a), sa = Math.sin(a);
          const ex = Math.sign(ca) * Math.pow(Math.abs(ca), 0.28) * w / 2, ey = Math.sign(sa) * Math.pow(Math.abs(sa), 0.35) * t / 2;
          pos.push(p.x + ex * dir, p.y + Nn.y * ey, p.z + Nn.z * ey);
          uv.push((s * L) / tile, ex / w + 0.5);
        }
      }
      for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
        const a = i * K + k, b = i * K + ((k + 1) % K), c = (i + 1) * K + k, d = (i + 1) * K + ((k + 1) % K);
        idx.push(a, b, c, b, d, c);
      }
      for (const [ring, s, flip] of [[N, 1, false], [0, 0, true]]) {
        const c0 = pos.length / 3; curve.getPointAt(s, p); pos.push(p.x, p.y, p.z); uv.push((s * L) / tile, 0.5);
        for (let k = 0; k < K; k++) { const a = ring * K + k, b = ring * K + ((k + 1) % K); if (flip) idx.push(c0, b, a); else idx.push(c0, a, b); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    }
    const head = [[0, 0], [2.6, -0.35], [6, -2.5], [9.5, -6.2], [13.2, -8.9], [18, -9.85], [26, -10.05]];
    const mk = (dir, len, w1) => {
      const g = new THREE.Group(); g.position.set(0, -1.0, 22.2 * dir);
      g.add(mesh(strapGeo([...head, [len * 0.55, -10.05], [len, -10.05]], 20, w1, 3.3, 2.35, dir), M.get('leather')));
      const bar = mesh(new THREE.CylinderGeometry(0.7, 0.7, 20.4, 16), M.get('steel')); bar.rotation.z = Math.PI / 2; g.add(bar);
      return g;
    };
    const s6 = mk(1, 112, 16);
    const hole = new THREE.CircleGeometry(0.85, 24); hole.rotateX(-Math.PI / 2); hole.scale(1, 1, 1.35);
    for (const z of [64, 71, 78, 85, 92]) { const h = new THREE.Mesh(hole, HOLE); h.position.set(0, -10.05 + 1.19, z); s6.add(h); }
    reg('strap6', s6, caseG, { out: new V3(0, 0, 1), lift: 2.5 });
    const s12 = mk(-1, 76, 18), mt = M.get('metal');
    const fr = SSUB(0.05, rbox(0, 0, 11.2, 3.4, 2.4), rbox(0, 0.5, 9.9, 2.3, 1.7));
    const buckle = mesh(extrude(sdf(fr, 0, 0, 12, 0.03), 1.4, 0.35, 2), mt); buckle.position.set(0, -11.2, -78); s12.add(buckle);
    const tang = mesh(new THREE.CylinderGeometry(0.42, 0.42, 7.2, 12), mt); tang.rotation.x = Math.PI / 2; tang.position.set(0, -8.45, -75.5); s12.add(tang);
    const keeperS = SSUB(0.04, rbox(0, 0, 10.9, 1.95, 1.0), rbox(0, 0, 10.15, 1.3, 0.7));
    const kg = new THREE.ExtrudeGeometry(sdf(keeperS, 0, 0, 11.5, 0.03), { depth: 2.6, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 });
    const keeper = mesh(kg, s12.children[0].material); keeper.position.set(0, -10.05, -66); s12.add(keeper);
    reg('strap12', s12, caseG, { out: new V3(0, 0, -1), lift: 2.5 });
  }
  root.add(caseG);

  // ================= MOVEMENT =================
  // mainplate (perlage), casing ring, fixed-wheel posts
  {
    const g = new THREE.Group(), st = M.get('steel');
    const s = new THREE.Shape(); s.absarc(0, 0, 14, 0, TAU, false);
    const h = new THREE.Path(); h.absarc(CAGE[0], CAGE[1], 5.75, 0, TAU, true); s.holes.push(h);
    g.add(slab([s], 1.35, 0, [M.get('plate'), M.get('plateSide')], 0.08));
    g.add(mesh(latheH([[14.02, 0, 1], [16.8, 0, 1], [16.8, 1.58, 1], [14.02, 1.58, 1], [14.02, 0]], 120), M.get('anodized')));
    for (const a of [-35, 215]) { const [px, py] = polar(6.3, a); const c = mesh(new THREE.CylinderGeometry(0.5, 0.55, 2.52, 24), st); at(c, CAGE[0] + px, CAGE[1] + py, -1.26); g.add(c); }
    const sl = screwMesh(0.5, M.get('blued'), -1); at(sl, 10.6, 1.8, 0); g.add(sl);
    jewel(g, -3.6, 4.6, 1.35, 1, 0.34, null); jewel(g, 3.0, -1.3, 1.35, 1, 0.3, null);
    reg('platine', g, mov, {});
  }
  // barrel (84 teeth) — drives the centre pinion (14 leaves)
  {
    const g = grp(0, 6.3), sp = new THREE.Group(); g.add(sp);
    const gp = M.get('giltPolish'), cap = M.get('gilt', 0);
    sp.add(slab([wheelShape(gearPts(84, 5.42, 0.13, 0.16), 0, 0, 0, 0)], 0.26, -0.88, [M.get('gilt', 5.5), gp], 0.03));
    const drum = mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.3, 120), [gp, cap, cap]); drum.position.y = -1.3; sp.add(drum);
    const hub = mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 48), M.get('steel')); hub.position.y = -2.0; sp.add(hub);
    reg('barillet', g, mov, { out: new V3(0, -1, 0), lift: 5 });
    anim.barrel = sp;
  }
  // centre wheel (one turn per hour)
  {
    const g = grp(0, 0), sp = new THREE.Group(), st = M.get('steel'); g.add(sp);
    sp.add(slab([wheelShape(gearPts(64, 2.0, 0.1, 0.12), 1.62, 0.42, 4, 0.13, 0.3)], 0.2, -0.56, [M.get('gilt', 2.1), M.get('giltPolish')], 0.03));
    sp.add(slab([wheelShape(gearPts(14, 0.88, 0.12, 0.14, { wp: 0.22, wr: 0.3 }), 0, 0, 0, 0)], 0.55, -1.0, [st, st], 0.03));
    const arb = mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.7, 16), st); arb.position.y = -0.35; sp.add(arb);
    reg('centre', g, mov, { out: new V3(0, -1, 0), lift: 6 });
    anim.centre = sp;
  }
  // third wheel (sits between the centre wheel and the plate, clear of the carriage)
  {
    const g = grp(2.46, 0), sp = new THREE.Group(), st = M.get('steel'); g.add(sp);
    sp.add(slab([wheelShape(gearPts(60, 1.9, 0.09, 0.11), 1.52, 0.38, 4, 0.12, 0.1)], 0.18, -0.3, [M.get('gilt', 2.0), M.get('giltPolish')], 0.03));
    sp.add(slab([wheelShape(gearPts(8, 0.46, 0.11, 0.13, { wp: 0.22, wr: 0.3 }), 0, 0, 0, 0)], 0.28, -0.6, [st, st], 0.03));
    const arb = mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.05, 12), st); arb.position.y = -1.03; sp.add(arb);
    reg('moyenne', g, mov, { out: new V3(0, -1, 0), lift: 5 });
    anim.third = sp;
  }
  // train bridge (Côtes de Genève, gold chatons)
  {
    const f = SU(0.7, circ(0, 0, 1.25), circ(2.46, 0, 1.05), circ(-3.8, -1.4, 1.3), circ(6.2, -1.2, 1.3),
      seg(-3.8, -1.4, 0, 0, 0.85, 0.8), seg(0, 0, 2.46, 0, 0.8, 0.72), seg(2.46, 0, 6.2, -1.2, 0.72, 0.85));
    const g = new THREE.Group(), ch = M.get('giltPolish');
    g.add(slab(sdf(f, 1.2, -0.6, 6.0, 0.03), 0.6, -2.65, [M.get('cotes'), M.get('rhodium')], 0.09));
    jewel(g, 0, 0, -2.65, -1, 0.4, ch); jewel(g, 2.46, 0, -2.65, -1, 0.34, ch);
    reg('prou', g, mov, { out: new V3(0, -1, 0), lift: 4 });
    screws('prou:vis', mov, [[-3.8, -1.4], [6.2, -1.2]], -2.65, -1, 0.62);
  }
  // barrel bridge (Côtes de Genève, gilt engraving)
  {
    const f = SUB(SU(0.9, circ(0, 6.3, 4.6), circ(4.5, 3.7, 2.3), circ(-8.2, 8.4, 1.4), circ(7.5, 8.9, 1.4), circ(-5.0, 1.9, 1.3),
      seg(0, 6.3, -8.2, 8.4, 2.5, 1.25), seg(0, 6.3, 7.5, 8.9, 2.5, 1.25), seg(0, 6.3, -5.0, 1.9, 1.9, 1.1)), (x, y) => 13.7 - Math.hypot(x, y));
    const g = new THREE.Group();
    g.add(slab(sdf(f, 0, 6.3, 10.6, 0.04), 0.6, -2.65, [M.get('cotes'), M.get('rhodium')], 0.09));
    const tg = new THREE.PlaneGeometry(4.0, 1.0); tg.rotateX(Math.PI / 2); tg.rotateY(Math.PI);
    const tx = new THREE.Mesh(tg, M.get('goldText')); at(tx, -5.3, 7.66, -2.652); tx.rotation.y = -14.4 * DEG; g.add(tx);
    reg('pbar', g, mov, { out: new V3(0, -1, 0), lift: 4 });
    screws('pbar:vis', mov, [[-8.2, 8.4], [7.5, 8.9], [-5.0, 1.9]], -2.65, -1, 0.66);
  }
  // ratchet wheel (snailed); its screw turns with it
  {
    const g = grp(0, 6.3), sp = new THREE.Group(); g.add(sp);
    sp.add(slab([wheelShape(ratchetPts(60, 3.35, 3.05), 0, 0, 0, 0)], 0.34, -2.99, [M.get('snail', 3.35), M.get('steel')], 0.05));
    reg('rochet', g, mov, { out: new V3(0, -1, 0), lift: 3 });
    anim.ratchet = sp;
    screws('rochet:vis', sp, [[0, 0]], -2.99, -1, 0.95);
  }
  // crown wheel (left-hand screw)
  {
    const g = grp(4.5, 3.7), sp = new THREE.Group(); g.add(sp);
    sp.add(slab([wheelShape(gearPts(36, 1.75, 0.09, 0.1), 0, 0, 0, 0)], 0.3, -2.95, [M.get('snail', 1.8), M.get('steel')], 0.05));
    reg('couronne', g, mov, { out: new V3(0, -1, 0), lift: 3 });
    anim.crownWheel = sp;
    screws('couronne:vis', mov, [[4.5, 3.7]], -2.95, -1, 0.62, { lh: true });
  }
  // click
  {
    const px = 4.0, py = 9.3, tx = 2.06 - px, ty = 8.75 - py;
    const f = SU(0.25, circ(0, 0, 0.8), seg(0, 0, tx, ty, 0.5, 0.17));
    const g = grp(px, py), sp = new THREE.Group(); g.add(sp);
    const sm = M.get('steel');
    sp.add(slab(sdf(f, -1.0, -0.3, 2.4, 0.012), 0.25, -2.9, [sm, sm], 0.05));
    reg('cliquet', g, mov, { out: new V3(0, -1, 0), lift: 3 });
    anim.click = sp;
    screws('cliquet:vis', mov, [[px, py]], -2.9, -1, 0.5);
  }
  // fixed seconds wheel (96 teeth, never turns; the escape pinion rolls around it)
  {
    const g = grp(CAGE[0], CAGE[1]);
    const ringS = wheelShape(gearPts(96, 3.0, 0.06, 0.07, { tip: 3 }), 0, 0, 0, 0);
    const hp = new THREE.Path(); hp.absarc(0, 0, 2.15, 0, TAU, true); ringS.holes.push(hp);
    g.add(slab([ringS], 0.14, -2.52, [M.get('gilt', 3.1), M.get('giltPolish')], 0.03));
    const arms = [-35, 215], sm = M.get('steel');
    const f = SUB(SU(0.3, ring(0, 0, 2.55, 0.3), ...arms.map((a) => seg(0, 0, ...polar(6.3, a), 0.32, 0.36)), ...arms.map((a) => circ(...polar(6.3, a), 0.72))), circ(0, 0, 2.2));
    g.add(slab(sdf(f, 0, 0, 7.2, 0.02), 0.12, -2.64, [sm, sm], 0.03));
    reg('fixe', g, mov, { out: new V3(0, -1, 0), lift: 4 });
    screws('fixe:vis', mov, arms.map((a) => { const [x, y] = polar(6.3, a); return [CAGE[0] + x, CAGE[1] + y]; }), -2.64, -1, 0.5);
  }
  // tourbillon bridge (black polish) with integral feet
  {
    const [cx, cy] = CAGE, L = [-6.9, cy], R = [6.9, cy];
    const f = SU(0.55, circ(L[0], L[1], 1.35), circ(R[0], R[1], 1.35), circ(cx, cy, 1.3), seg(L[0], L[1], cx, cy, 0.78, 0.5), seg(R[0], R[1], cx, cy, 0.78, 0.5));
    const g = new THREE.Group(), bm = M.get('black'), st = M.get('steel');
    g.add(slab(sdf(f, 0, cy, 8.6, 0.028), 0.5, -3.15, [bm, bm], 0.11));
    for (const [x, y] of [L, R]) { const c = mesh(new THREE.CylinderGeometry(0.95, 1.0, 2.66, 32), st); at(c, x, y, -1.33); g.add(c); }
    jewel(g, cx, cy, -3.15, -1, 0.45, M.get('giltPolish'));
    reg('ptb', g, mov, { out: new V3(0, -1, 0), lift: 5 });
    screws('ptb:vis', mov, [L, R], -3.15, -1, 0.66);
  }
  // ---- tourbillon carriage ----
  const cageMount = grp(CAGE[0], CAGE[1]); mov.add(cageMount);
  const A3 = [90, 210, 330];
  let cageSpin;
  {
    const g = new THREE.Group(), sp = new THREE.Group(); g.add(sp); cageSpin = sp;
    const sm = M.get('steel'), bl = M.get('blued');
    const fr = SU(0.35, ring(0, 0, 5.13, 0.22), circ(0, 0, 0.8), ...A3.map((a) => seg(0, 0, ...polar(5.0, a), 0.25, 0.17)), ...A3.map((a) => circ(...polar(4.95, a), 0.42)));
    sp.add(slab(sdf(fr, 0, 0, 5.6, 0.02), 0.25, 0.35, [sm, sm], 0.05));
    sp.add(slab(sdf(seg(...polar(4.6, 90), ...polar(5.68, 90), 0.21, 0.025), 0, 5.15, 0.8, 0.005), 0.07, 0.6, [bl, bl], 0.015));
    for (const a of A3) { const c = mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.45, 16), sm); at(c, ...polar(4.95, a), -0.875); sp.add(c); }
    jewel(sp, 0, 0, 0.6, 1, 0.36, M.get('giltPolish'));
    reg('cage', g, cageMount, { out: new V3(0, -1, 0), lift: 6 });
    anim.cage = sp;
  }
  // upper carriage bridge
  {
    const f = SU(0.5, circ(0, 0, 0.95), circ(0, -3.25, 0.55), seg(0, -0.5, 0, -3.25, 0.32, 0.3), ...A3.map((a) => circ(...polar(4.95, a), 0.52)), ...A3.map((a) => seg(0, 0, ...polar(4.95, a), 0.45, 0.3)));
    const g = new THREE.Group(), sm = M.get('steel');
    g.add(slab(sdf(f, 0, 0, 5.7, 0.02), 0.2, -2.3, [sm, sm], 0.05));
    jewel(g, 0, 0, -2.3, -1, 0.34, M.get('giltPolish'));
    reg('pcage', g, cageSpin, { out: new V3(0, -1, 0), lift: 4 });
    screws('pcage:vis', cageSpin, A3.map((a) => polar(4.95, a)), -2.3, -1, 0.42);
  }
  // balance with hairspring
  {
    const g = new THREE.Group(), sp = new THREE.Group(); g.add(sp);
    const gm = M.get('gilt', 2.95), gp = M.get('giltPolish'), sm = M.get('steel');
    sp.add(slab(sdf(SU(0.12, ring(0, 0, 2.85, 0.11), seg(-2.85, 0, 2.85, 0, 0.14), circ(0, 0, 0.4)), 0, 0, 3.1, 0.01), 0.26, -1.2, [gm, gp], 0.04));
    for (let k = 0; k < 4; k++) { const w = mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.36, 20), gp); at(w, ...polar(2.85, 45 + 90 * k), -1.07); sp.add(w); }
    const staff = mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.45, 10), sm); staff.position.y = -0.875; sp.add(staff);
    const roller = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 28), sm); roller.position.y = -0.42; sp.add(roller);
    const pin = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.2, 10), RUBY); at(pin, ...polar(0.33, 270), -0.32); sp.add(pin);
    const N = 720, pos = new Float32Array(N * 3);
    const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ color: '#9fb4f0' }));
    line.position.y = -1.55; line.frustumCulled = false; g.add(line);
    anim.hair = { line, pos, N, turns: 11, r0: 0.45, r1: 2.25 };
    updateHair(anim.hair, 0);
    const stud = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.55, 12), M.get('blued')); at(stud, ...polar(2.32, 30), -1.83); g.add(stud);
    reg('balancier', g, cageSpin, { out: new V3(0, -1, 0), lift: 4 });
    anim.balance = sp;
  }
  // pallet fork
  {
    const g = grp(0, -1.75), sp = new THREE.Group(), sm = M.get('steel'); g.add(sp);
    const f = SSUB(0.04, SU(0.12, circ(0, 0, 0.3), seg(0, 0, 0, 1.2, 0.16, 0.13), seg(0, 0, -0.95, -0.42, 0.15, 0.12), seg(0, 0, 0.95, -0.42, 0.15, 0.12), circ(-0.17, 1.22, 0.13), circ(0.17, 1.22, 0.13)), rbox(0, 1.36, 0.075, 0.2));
    sp.add(slab(sdf(f, 0, 0.3, 1.5, 0.006), 0.13, -0.33, [sm, sm], 0.025));
    for (const s of [-1, 1]) { const st = mesh(new THREE.BoxGeometry(0.13, 0.2, 0.32), RUBY); at(st, 0.95 * s, -0.52, -0.27); st.rotation.y = s * 0.42; sp.add(st); }
    const arb = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 8), sm); arb.position.y = -0.125; sp.add(arb);
    reg('ancre', g, cageSpin, { out: new V3(0, -1, 0), lift: 4 });
    anim.pallet = sp;
  }
  // escape wheel with its pinion (8 leaves, rolls on the fixed wheel)
  {
    const g = grp(0, -3.25), sp = new THREE.Group(), sm = M.get('steel'); g.add(sp);
    sp.add(slab([wheelShape(escapePts(15, 1.5, 1.2), 1.0, 0.28, 4, 0.1, 0.4)], 0.12, -0.32, [sm, sm], 0.02));
    sp.add(slab([wheelShape(gearPts(8, 0.25, 0.06, 0.07, { wp: 0.22, wr: 0.3 }), 0, 0, 0, 0)], 0.19, -2.5, [sm, sm], 0.02));
    const arb = mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 8), sm); arb.position.y = -1.25; sp.add(arb);
    reg('echap', g, cageSpin, { out: new V3(0, -1, 0), lift: 4 });
    anim.escape = sp;
  }

  // ================= DIAL SIDE =================
  // motion works
  {
    const g = new THREE.Group(), gp = M.get('giltPolish'), sm = M.get('steel');
    const hw = new THREE.Group(); g.add(hw);
    hw.add(slab([wheelShape(gearPts(48, 2.3, 0.09, 0.11), 1.85, 0.85, 4, 0.16, 0.2)], 0.16, 1.44, [M.get('gilt', 2.3), gp], 0.03));
    const pipe = mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.75, 24), gp); pipe.position.y = 1.97; hw.add(pipe);
    const cp = new THREE.Group(); g.add(cp);
    const can = mesh(new THREE.CylinderGeometry(0.38, 0.4, 1.4, 20), sm); can.position.y = 2.05; cp.add(can);
    const mw = grp(1.84, 1.84); g.add(mw);
    mw.add(slab([wheelShape(gearPts(36, 2.0, 0.09, 0.1), 1.55, 0.45, 4, 0.13, 0.5)], 0.13, 1.4, [M.get('gilt', 2.0), gp], 0.03));
    mw.add(slab([wheelShape(gearPts(10, 0.45, 0.1, 0.11, { wp: 0.22, wr: 0.3 }), 0, 0, 0, 0)], 0.14, 1.53, [sm, sm], 0.02));
    reg('minuterie', g, mov, { out: new V3(0, 1, 0), lift: 4 });
    anim.hourWheel = hw; anim.cannon = cp; anim.minuteWheel = mw;
  }
  // keyless works (cover, setting lever)
  {
    const f = SU(0.55, circ(7.0, 1.3, 1.55), circ(11.3, 0.5, 1.7), circ(9.0, -2.3, 1.2), seg(7.0, 1.3, 11.3, 0.5, 1.15, 1.25), seg(9.0, -2.3, 11.3, 0.5, 0.85, 1.0));
    const lever = SU(0.3, circ(9.6, 2.7, 0.9), seg(9.6, 2.7, 12.7, 1.3, 0.55, 0.45));
    const g = new THREE.Group(), sm = M.get('steel'), sa = M.get('satin');
    g.add(slab(sdf(lever, 11, 2.0, 3.2, 0.015), 0.16, 1.35, [sm, sm], 0.04));
    g.add(slab(sdf(f, 9.2, -0.3, 4.4, 0.02), 0.22, 1.36, [sa, sm], 0.05));
    reg('remontoir', g, mov, { out: new V3(0, 1, 0), lift: 3 });
    screws('remontoir:vis', mov, [[7.0, 1.3], [9.0, -2.3]], 1.58, 1, 0.5);
  }
  // dial with applied indices
  {
    const s = new THREE.Shape(); s.absarc(0, 0, 16.6, 0, TAU, false);
    const h1 = new THREE.Path(); h1.absarc(CAGE[0], CAGE[1], 5.9, 0, TAU, true);
    const h2 = new THREE.Path(); h2.absarc(0, 0, 0.92, 0, TAU, true);
    s.holes.push(h1, h2);
    const g = new THREE.Group(), mt = M.get('metal');
    g.add(slab([s], 0.35, 1.7, [M.get('dial'), mt], 0.06));
    const baton = extrude(sdf(rbox(0, 0, 0.3, 1.15, 0.1), 0, 0, 1.3, 0.01), 0.32, 0.12);
    for (let hr = 1; hr <= 12; hr++) {
      if (hr === 6) continue;
      const th = hr * 30 * DEG;
      for (const dx of hr === 12 ? [-0.48, 0.48] : [0]) {
        const r = 13.75, b = mesh(baton, mt);
        at(b, dx * Math.cos(th) + r * Math.sin(th), -dx * Math.sin(th) + r * Math.cos(th), 2.05); b.rotation.y = -th; g.add(b);
      }
    }
    reg('cadran', g, mov, { out: new V3(0, 1, 0), lift: 4 });
  }
  // hands (faceted dauphine)
  {
    const hm = M.get('metal');
    const dauphine = (L, w, tail, h, s) => {
      const P = ([x, y, z]) => [x, z, -y];
      const T = [0, L, 0], Sl = [-w, s, 0], Sr = [w, s, 0], B = [0, s, h], El = [-w * 0.42, -tail, 0], Er = [w * 0.42, -tail, 0], Et = [0, -tail, h * 0.55];
      const tris = [[T, Sl, B], [T, B, Sr], [B, Sl, El], [B, El, Et], [B, Et, Er], [B, Er, Sr], [T, Sr, Er], [T, Er, El], [T, El, Sl]];
      const pos = []; for (const t of tris) for (const v of t) pos.push(...P(v));
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      return geo;
    };
    const hand = (L, w, tail, h, s, y, hubR) => {
      const g = new THREE.Group(); g.position.y = y; const sp = new THREE.Group(); g.add(sp);
      sp.add(mesh(dauphine(L, w, tail, h, s), hm));
      sp.add(mesh(extrude([circleShape(hubR, 0)], h * 0.9, 0.05), hm));
      reg('aiguilles', g, mov, { out: new V3(0, 1, 0), lift: 3 });
      return sp;
    };
    anim.hour = hand(9.4, 0.8, 1.7, 0.25, 1.0, 2.34, 0.95);
    anim.minute = hand(14.9, 0.64, 2.1, 0.22, 1.15, 2.62, 0.74);
  }

  // local bounding boxes (for tray placement and markers)
  root.updateMatrixWorld(true);
  for (const p of Object.values(parts)) for (const it of p.items) {
    const inv = it.obj.matrixWorld.clone().invert(), box = new THREE.Box3(), m4 = new THREE.Matrix4();
    it.obj.traverse((m) => {
      if (!m.isMesh || m.userData.glass || m.userData.part !== p.id) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox.clone().applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld)));
    });
    it.box = box; it.center = box.getCenter(new V3()); it.size = box.getSize(new V3()).length();
  }
  return { root, caseG, mov, parts, anim, cageMount };
}

export function updateHair(h, phi) {
  const { pos, N, turns, r0, r1 } = h, end = 30 * DEG;
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1), k = 1 - s;
    const th = end - k * turns * TAU + phi * k;
    const r = (r0 + (r1 - r0) * s) * (1 + 0.02 * phi * k);
    pos[i * 3] = r * Math.cos(th); pos[i * 3 + 1] = 0; pos[i * 3 + 2] = -r * Math.sin(th);
  }
  h.line.geometry.attributes.position.needsUpdate = true;
}
