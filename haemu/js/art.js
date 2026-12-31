// 무기와 요원 그림: 게임 속 모양을 그대로 찍어 화면 곳곳에 쓴다.
// 기본 그림은 미리 찍어 assets/art/에 두고(tools/art.mjs), 스킨 그림만 쓸 때 찍는다. 켤 때마다 찍으면 여는 시간이 두 배가 된다
import * as T from '../lib/three.module.min.js';
import { U } from './world.js';
import { Dyn, setDynQ } from './dyn.js';
import { gunGeo, GUNS } from './guns.js';
import { charGeo } from './actors.js';
import { Rig } from './rig.js';
import { PS, PY } from './models.js';
import { OP_IDS } from './config.js';
export async function makeArt(gfx) {
  const R = gfx.R, art = { gun: {}, sil: {}, op: {} }, C = new T.Vector3(36, 1.3, 24), cam = new T.PerspectiveCamera(20, 1, .05, 30), sc = new T.Scene(), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  setDynQ({ ...gfx.q, post: 0, shadow: 0, low: 0 }); const keep = [U.uCam.value.clone(), U.uSmk.value.w]; U.uSmk.value.w = 0; const lum = (d, k, w) => { const A = [[.62, .55, .50], [.42, .50, .62], [1.05, .95, .95], [.30, .24, .22], [.55, .48, .46], [.75, .66, .60]]; d.u.uAmb.value.forEach((v, i) => v.set(A[i][0] * k, A[i][1] * k, A[i][2] * k)); d.u.uSv.value = w; d.u.uZi.value = 0; };
  const snap = async (w, h, s = 2) => { const W = w * s, H = h * s, rt = new T.WebGLRenderTarget(W, H, { samples: 4 }); cam.aspect = w / h; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.uCam.value.copy(cam.position); R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(true, true, false); R.render(sc, cam); const b = new Uint8Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, b); R.setRenderTarget(null); rt.dispose(); cv.width = W; cv.height = H; const im = cx.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(b.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); for (let i = 0; i < im.data.length; i += 4) { const a = im.data[i + 3]; if (a && a < 255) for (let q = 0; q < 3; q++) im.data[i + q] = Math.min(255, im.data[i + q] * 255 / a); } cx.putImageData(im, 0, 0); return url(); };
  const url = () => new Promise(ok => cv.toBlob(b => ok(URL.createObjectURL(b)), 'image/png')), rest = () => new Promise(r => setTimeout(r, 0));
  const bake = /[?&]bake\b/.test(location.search), at = f => new URL(`../assets/art/${f}.webp`, import.meta.url).href; if (!bake) { for (const id in GUNS) { art.gun[id] = at('g_' + id); art.sil[id] = at('s_' + id); } for (const op of OP_IDS) art.op[op] = at('o_' + op); }
  for (const id in bake ? GUNS : {}) {
    const g = gunGeo(id), d = new Dyn(g, { view: 1, two: 1, fill: [.24, .23, .22], aoMin: .3 }); lum(d, 1.15, .55); g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new T.Vector3()), W = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y; d.u.uM.value.makeTranslation(C.x - c.x, C.y - c.y, C.z - c.z); sc.add(d.mesh); const w = 220, h = 84, half = Math.max(W / 2 / (w / h), H / 2) * 1.10, dist = half / Math.tan(10 * Math.PI / 180); cam.fov = 20; cam.position.set(C.x + dist * .985, C.y + dist * .13, C.z - dist * .10); cam.lookAt(C); art.gun[id] = await snap(w, h); cx.globalCompositeOperation = 'source-in'; cx.fillStyle = '#f3ead8'; cx.fillRect(0, 0, cv.width, cv.height); cx.globalCompositeOperation = 'source-over'; art.sil[id] = await url(); sc.remove(d.mesh); d.dispose(); await rest();
  }
  for (const op of bake ? OP_IDS : []) {
    const d = new Dyn(charGeo(op, 0), { skin: 1, ps: PS, py: PY, two: 1, fill: [.20, .19, .18], aoMin: .4 }), r = new Rig(d.bones); for (let i = 0; i < 40; i++) r.pose({ vx: 0, vz: 0, yaw: 0, pitch: 0, cr: 0, ground: true, hold: null, act: false, reload: 0 }, .03); lum(d, 1.2, .8); const a = Math.PI + .42, c = Math.cos(a), n = Math.sin(a); d.u.uM.value.set(c, 0, n, C.x, 0, 1, 0, C.y - 1.56, -n, 0, c, C.z, 0, 0, 0, 1); sc.add(d.mesh); cam.fov = 20; cam.position.set(C.x - .25, C.y + .04, C.z + 1.92); cam.lookAt(C.x, C.y - .005, C.z); art.op[op] = await snap(120, 120); sc.remove(d.mesh); d.dispose(); await rest();
  }
  setDynQ(gfx.q); U.uCam.value.copy(keep[0]); U.uSmk.value.w = keep[1]; R.resetState();
  // 스킨을 낀 총 그림은 쓸 때 만든다. 만들어지면 그 자리에 바로 나타난다
  let line = Promise.resolve(); const W = {}; art.need = k => W[k] ||= line = line.then(async () => {
    await rest(); if (gfx.lost) return; const g = gunGeo(k); await rest(); const sv = [U.uCam.value.clone(), U.uSmk.value.w, U.uVP.value.clone()]; U.uSmk.value.w = 0; setDynQ({ ...gfx.q, post: 0, shadow: 0, low: 0 }); const d = new Dyn(g, { view: 1, two: 1, fill: [.26, .25, .24], aoMin: .35 }); lum(d, 1.25, .6); g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new T.Vector3()), half = Math.max((bb.max.z - bb.min.z) / 2 / 2.6, (bb.max.y - bb.min.y) / 2) * 1.08, D = half / Math.tan(10 * Math.PI / 180); d.u.uM.value.makeTranslation(C.x - c.x, C.y - c.y, C.z - c.z); sc.add(d.mesh); cam.fov = 20; cam.position.set(C.x + D * .97, C.y + D * .17, C.z - D * .16); cam.lookAt(C);
    const p = snap(260, 100, 1.5); sc.remove(d.mesh); d.dispose(); setDynQ(gfx.q); U.uCam.value.copy(sv[0]); U.uSmk.value.w = sv[1]; U.uVP.value.copy(sv[2]); art.gun[k] = await p; for (const e of document.querySelectorAll(`img[data-g="${k}"]`)) e.src = art.gun[k];
  }).catch(e => console.error(e)); if (bake) window.ART = art; return art;
}
