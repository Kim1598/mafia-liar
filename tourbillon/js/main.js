// Atelier controller. Renders the bench, keeps the calibre running, and choreographs every
// disassembly and assembly step in first person: the tool in hand, the part in the tweezers.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMaterials, METALS, DIAL_INFO, STRAPS } from './materials.js';
import { buildWatch, updateHair, H } from './watch.js';
import { buildBench, CELL, DISH_C } from './bench.js';
import { TOOLS, TOOL, ORDER, BLOCK, SUPPORT, ESSENTIAL, PARTS, TRAY, DISH, partTitle, specOf, josa } from './data.js';
import { createSound } from './sound.js';
import * as UI from './ui.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const sine = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k);
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer: coarse)').matches;
const SPD = RM ? 0.6 : 1;
const KEY = 'vauclair-atelier-v1';
const UP = new V3(0, 1, 0);
const WIND_TURNS = 4;                 // visual ratchet turns for a full wind
const STRAP_IDS = ['strap12', 'strap6'];
const MIN_D = 30, MAX_D = 1700;

function nowSec() { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; }

// ---------------------------------------------------------------- state
const S = {
  cfg: { metal: 'rose', dial: 'bleu', strap: 'marine' }, mode: 'guide', removed: new Set(),
  power: 0.86, flipped: false, phase: 'demontage', handled: 0, elapsed: 0, started: false,
  wt: nowSec(), tool: null, slow: false, sound: true, demo: false,
};
const MECH = { psi: 0, kLast: 0, beats: 0, s: 1, amp: 1, rt: 0, wind: 0, click: 0, hold: false, winding: false, was: false, timeSet: false };

let renderer, scene, camera, canvas, M, W, B, pivot, sound, keyLight, rimLight, cardEl;
let inWork = false, introOpen = false, busy = false;
const inFlight = new Set();
const jobs = new Set();
let toolAct = null, hoverId = null, hoverPoint = null, cardSig = '';
let view = 'hero', loupeOn = false, loupeHold = false, savedPose = null;
let pickList = [], pickAll = [];
const GLOW = new THREE.Color('#e9b49b');
const glowState = new Map();
const toolSeen = new Set();

function serialize() {
  return {
    v: 1, cfg: { ...S.cfg }, mode: S.mode, removed: [...S.removed], power: S.power, flipped: S.flipped, phase: S.phase,
    handled: S.handled, elapsed: Math.round(S.elapsed), started: S.started, slow: S.slow, sound: S.sound, inWork,
  };
}
function readLocal() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(serialize())); } catch { /* storage unavailable */ } }
function load(d) {
  if (!d || d.v !== 1) return;
  const c = d.cfg || {};
  if (METALS[c.metal]) S.cfg.metal = c.metal;
  if (DIAL_INFO[c.dial]) S.cfg.dial = c.dial;
  if (STRAPS[c.strap]) S.cfg.strap = c.strap;
  if (d.mode === 'guide' || d.mode === 'libre') S.mode = d.mode;
  const r = new Set((Array.isArray(d.removed) ? d.removed : []).filter((id) => ORDER.includes(id)));
  // keep a consistent set only: anything off must have had its blockers off first
  for (let changed = true; changed;) { changed = false; for (const id of [...r]) if (BLOCK[id].some((b) => !r.has(b))) { r.delete(id); changed = true; } }
  S.removed = r;
  S.power = r.has('ressort') ? 0 : clamp(Number(d.power) || 0, 0, 1);
  S.flipped = !!d.flipped;
  S.phase = ['demontage', 'remontage', 'termine'].includes(d.phase) ? d.phase : 'demontage';
  if (S.phase === 'termine' && r.size) S.phase = 'demontage';
  if (S.phase === 'remontage' && !r.size) S.phase = 'termine';
  S.handled = Math.max(0, d.handled | 0); S.elapsed = Math.max(0, Number(d.elapsed) || 0);
  S.started = !!d.started; S.slow = !!d.slow; S.sound = d.sound !== false;
}

// ---------------------------------------------------------------- tweens
function tween(dur, fn) {
  return new Promise((res) => {
    const d = dur * SPD;
    if (d <= 0) { fn(1); res(); return; }
    jobs.add({ t: 0, d, fn, res });
  });
}
const wait = (s) => tween(s, () => {});
function runJobs(dt) {
  for (const j of [...jobs]) {
    j.t += dt; const k = Math.min(1, j.t / j.d);
    j.fn(k);
    if (k >= 1) { jobs.delete(j); j.res(); }
  }
}

// ---------------------------------------------------------------- boot (invoked at the end of the module)
function boot(data) {
  start(data && typeof data === 'object' ? data : {}).catch((e) => {
    console.error(e);
    UI.fatal('공방을 준비하는 중 문제가 생겼습니다. 페이지를 새로 고쳐 주세요.');
  });
}

const PR = { max: Math.min(window.devicePixelRatio || 1, COARSE ? 1.75 : 2), v: 1, avg: 16, t: 0 };
PR.v = PR.max;

async function start(data) {
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const fromHot = data.v === 1;
  load(fromHot ? data : readLocal());
  UI.loader(0.06, '공방의 불을 켜는 중');
  if (!document.createElement('canvas').getContext('webgl2')) { UI.fatal(); return; }
  canvas = document.getElementById('scene');
  cardEl = document.getElementById('card');
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { UI.fatal(); return; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(PR.v);
  renderer.setSize(innerWidth, innerHeight, false);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0a09');
  scene.fog = new THREE.Fog('#0b0a09', 760, 2100);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.8;
  scene.environmentRotation.set(0, 0.7, 0);
  camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 2, 5000);
  addLights();
  sound = createSound(); sound.on = S.sound;
  await frame();

  UI.loader(0.2, '서체와 문양을 새기는 중'); await frame();
  await loadFonts();
  M = createMaterials(renderer);
  M.setMetal(S.cfg.metal); M.setDial(S.cfg.dial); M.setStrap(S.cfg.strap);
  GLOW.set(METALS[S.cfg.metal].ui); UI.setAccent(METALS[S.cfg.metal].ui);

  UI.loader(0.42, '케이스와 무브먼트를 깎는 중'); await frame();
  W = buildWatch(M);
  pivot = new THREE.Group(); pivot.name = 'pivot'; pivot.position.set(0, H, 0); pivot.add(W.root); scene.add(pivot);

  UI.loader(0.7, '작업대를 정리하는 중'); await frame();
  B = buildBench(M); scene.add(B.group);
  for (const t of Object.values(B.tools)) scene.add(t);
  for (const p of Object.values(W.parts)) pickList.push(...p.meshes);
  pickAll = [...pickList, ...B.surfaces];
  placeAll();
  initMech();

  UI.loader(0.88, '셰이더를 데우는 중'); await frame();
  applyPose(poseOf('hero'), true);
  updateCamera(0);
  for (const t of Object.values(B.tools)) t.visible = true;
  try { if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera); } catch { /* compiled lazily */ }
  for (const t of Object.values(B.tools)) t.visible = false;
  renderer.render(scene, camera);
  UI.loader(1, '');

  bind();
  requestAnimationFrame(loop);
  UI.hideLoader();
  if (fromHot && data.inWork) enterWork(true); else openIntro();
}

async function loadFonts() {
  if (!document.fonts?.load) return;
  const faces = ['600 64px "Cormorant Garamond"', '500 64px "Cormorant Garamond"', 'italic 500 64px "Cormorant Garamond"'];
  await Promise.race([
    Promise.all(faces.map((f) => document.fonts.load(f, 'VAUCLAIR GENÈVE Tourbillon 0123456789'))).catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
}

// ---------------------------------------------------------------- lights
const KEY_DIR = new V3(-0.42, 1, 0.38).normalize(), RIM_DIR = new V3(0.55, 0.5, -0.9).normalize();
function addLights() {
  scene.add(new THREE.HemisphereLight('#fff3e4', '#2a2017', 0.32));
  keyLight = new THREE.DirectionalLight('#ffe6cc', 2.3);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.00025;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.camera.near = 40; keyLight.shadow.camera.far = 1500;
  scene.add(keyLight, keyLight.target);
  rimLight = new THREE.DirectionalLight('#aebfff', 0.65);
  scene.add(rimLight, rimLight.target);
}
function updateLights() {
  const f = O.focus, half = clamp(O.dist * 0.62, 48, 440);
  keyLight.target.position.copy(f); keyLight.position.copy(f).addScaledVector(KEY_DIR, 680);
  rimLight.target.position.copy(f); rimLight.position.copy(f).addScaledVector(RIM_DIR, 680);
  const c = keyLight.shadow.camera;
  if (Math.abs(c.right - half) > half * 0.05) { c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- camera
const O = { az: -0.5, el: 28 * DEG, dist: 100, fov: 30, focus: new V3(0, H, 0), sx: 0, sy: 0 };
const T = { az: -0.5, el: 28 * DEG, dist: 100, fov: 30, focus: new V3(0, H, 0) };
const loupeAnchor = new V3();
let clock = 0;
const narrow = () => innerWidth <= 760;

function poseOf(name) {
  const a = innerWidth / innerHeight;
  if (name === 'hero') return { focus: new V3(0, H + 1.5, 0), az: -0.5, el: 28 * DEG, dist: clamp(Math.max(100, 96 / a), 100, 270) };
  if (name === 'show') return { focus: new V3(0, H + 1, 0), az: O.az, el: 32 * DEG, dist: clamp(Math.max(125, 110 / a), 125, 300) };
  if (name === 'bench') return { focus: new V3(-6, 0, 4), az: 0, el: 60 * DEG, dist: clamp(Math.max(640, 540 / a), 640, 1500) };
  // work: frame the part of the bench the next step needs
  poseZone = workZone();
  if (poseZone === 'tray') return { focus: new V3(-66, 6, 8), az: 0, el: 56 * DEG, dist: clamp(Math.max(380, 270 / a), 380, 900) };
  if (poseZone === 'case') return { focus: new V3(84, 6, -30), az: 0, el: 58 * DEG, dist: clamp(Math.max(500, 330 / a), 500, 1100) };
  return { focus: new V3(0, H, 0), az: 0, el: 52 * DEG, dist: clamp(Math.max(150, 112 / a), 150, 400) };
}
let poseZone = 'mov';
function workZone() {
  if (S.phase !== 'remontage') return 'mov';
  const n = guidedNext(); if (!n) return 'mov';
  const pl = PARTS[n.id].place;
  return pl === 'cushion' || pl === 'mat' || ORDER.indexOf(n.id) < ORDER.indexOf('aiguilles') ? 'case' : 'tray';
}
function rezone() { if (inWork && view === 'work' && !loupeOn && workZone() !== poseZone) applyPose(poseOf('work')); }
function applyPose(p, instant = false) {
  T.focus.copy(p.focus); T.az = O.az + angDiff(O.az, p.az); T.el = p.el; T.dist = p.dist;
  if (instant) { O.focus.copy(p.focus); O.az = T.az; O.el = p.el; O.dist = p.dist; }
}
function goView(name) {
  if (loupeOn) setLoupe(false);
  view = name; applyPose(poseOf(name));
  UI.setFlags({ view: name === 'bench' });
}
function layoutShift() {
  const w = innerWidth, h = innerHeight;
  if (introOpen) return narrow() ? [0, h * 0.25] : [-Math.min(w * 0.21, 320), 0];
  if (narrow() || loupeOn) return [0, narrow() ? h * 0.05 : 0];
  return [cardEl && !cardEl.hidden && w > 900 ? 175 : 0, -18];
}
function updateCamera(dt) {
  clock += dt;
  if (view === 'hero' && introOpen && !RM) { T.az = -0.5 + 0.24 * Math.sin(clock * 0.085); T.el = (28 + 3 * Math.sin(clock * 0.061)) * DEG; }
  if (view === 'show' && !RM) T.az += dt * 0.07;
  if (loupeOn && ptr.inside && ptr.type === 'mouse') T.focus.copy(loupeAnchor).add(loupeOffset(ptr.x, ptr.y, tmpL));
  const k = dt ? 1 - Math.exp(-dt * (RM ? 10 : 5)) : 1;
  O.az += (T.az - O.az) * k; O.el += (T.el - O.el) * k; O.dist += (T.dist - O.dist) * k; O.fov += (T.fov - O.fov) * k;
  O.focus.lerp(T.focus, k);
  const [sx, sy] = layoutShift(); O.sx += (sx - O.sx) * k; O.sy += (sy - O.sy) * k;
  const ce = Math.cos(O.el);
  camera.position.set(O.focus.x + O.dist * Math.sin(O.az) * ce, O.focus.y + O.dist * Math.sin(O.el), O.focus.z + O.dist * Math.cos(O.az) * ce);
  camera.lookAt(O.focus);
  camera.fov = O.fov;
  const w = innerWidth, h = innerHeight;
  if (Math.abs(O.sx) > 0.5 || Math.abs(O.sy) > 0.5) camera.setViewOffset(w, h, O.sx, O.sy, w, h); else camera.clearViewOffset();
  camera.updateMatrixWorld();
}
const tmpL = new V3();
function loupeOffset(px, py, out) {
  const nx = (px / innerWidth) * 2 - 1, ny = (py / innerHeight) * 2 - 1;
  const span = T.dist * Math.tan(15 * DEG) * 0.9;
  out.set(Math.cos(O.az), 0, -Math.sin(O.az)).multiplyScalar(nx * span * camera.aspect);
  return out.addScaledVector(new V3(-Math.sin(O.az), 0, -Math.cos(O.az)), (-ny * span) / Math.max(0.4, Math.sin(O.el)));
}
function setLoupe(on, hold = false) {
  if (on === loupeOn || !inWork) return;
  loupeOn = on; loupeHold = on && hold;
  UI.loupe(on); UI.setFlags({ loupe: on });
  if (on) {
    savedPose = { focus: T.focus.clone(), dist: T.dist };
    const p = hoverPoint ? hoverPoint.clone() : guidedPoint() || T.focus.clone();
    if (ptr.inside && ptr.type === 'mouse') p.sub(loupeOffset(ptr.x, ptr.y, tmpL));
    loupeAnchor.copy(p); T.focus.copy(p);
    T.fov = 9.5;
  } else {
    T.fov = 30;
    if (savedPose) { T.focus.copy(savedPose.focus); T.dist = savedPose.dist; }
  }
}
function panBy(dx, dy) {
  const s = (2 * T.dist * Math.tan((O.fov * DEG) / 2)) / innerHeight;
  T.focus.addScaledVector(new V3(Math.cos(O.az), 0, -Math.sin(O.az)), -dx * s);
  T.focus.addScaledVector(new V3(-Math.sin(O.az), 0, -Math.cos(O.az)), (dy * s) / Math.max(0.35, Math.sin(O.el)));
  clampFocus();
}
function clampFocus() { T.focus.set(clamp(T.focus.x, -300, 300), clamp(T.focus.y, 0, 45), clamp(T.focus.z, -200, 200)); }
function zoomAt(x, y, f) {
  const nd = clamp(T.dist * f, MIN_D, MAX_D), r = nd / T.dist;
  if (loupeOn) { T.dist = nd; return; }
  const h = castAt(x, y);
  if (h) T.focus.sub(h.point).multiplyScalar(r).add(h.point);
  T.dist = nd; clampFocus(); freeView();
}
function freeView() { if (view === 'show' || view === 'hero') view = 'free'; }

// ---------------------------------------------------------------- picking
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function castAt(x, y) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObjects(pickAll, false)[0] || null;
}
function mapId(id) {
  if ((id === 'rochet' || id === 'rochet:vis') && inst('cliquet')) return 'ressort';
  return id;
}
function pick(x, y) {
  const h = castAt(x, y);
  if (!h) return null;
  const raw = h.object.userData.part;
  return { id: raw ? mapId(raw) : benchPart(h.point), point: h.point };
}
function fuzzyPick(x, y, R) {
  for (const r of [R * 0.5, R]) for (let a = 0; a < 8; a++) {
    const h = pick(x + Math.cos((a * Math.PI) / 4) * r, y + Math.sin((a * Math.PI) / 4) * r);
    if (h && h.id) return h;
  }
  return null;
}
const offIdle = (id) => S.removed.has(id) && !inFlight.has(id);
function benchPart(p) {
  for (let i = 0; i < TRAY.length; i++) {
    const c = B.slots.cell(i);
    if (Math.abs(c.x - p.x) < CELL / 2 && Math.abs(c.z - p.z) < CELL / 2) return offIdle(TRAY[i]) ? TRAY[i] : null;
  }
  if (Math.hypot(p.x - DISH_C[0], p.z - DISH_C[1]) < 22) {
    const n = guidedNext();
    if (S.mode === 'guide' && n && DISH.includes(n.id) && offIdle(n.id)) return n.id;
    let best = null, bd = Infinity; const v = new V3();
    for (const id of DISH) if (offIdle(id)) for (const it of W.parts[id].items) { it.obj.getWorldPosition(v); const d = Math.hypot(v.x - p.x, v.z - p.z); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  for (const [id, s] of Object.entries(B.slots.cushion)) if (offIdle(id) && Math.hypot(p.x - s.x, p.z - s.z) < 24) return id;
  return null;
}

// ---------------------------------------------------------------- rules
const inst = (id) => !S.removed.has(id) && !inFlight.has(id);
const isRunning = () => S.power > 0.0005 && inst('ressort') && ESSENTIAL.every(inst);
function needsFlip(id) { const s = PARTS[id].side; return (s === 'back' && !S.flipped) || (s === 'dial' && S.flipped); }
function firstBlocker(id) {
  const seen = new Set(), st = [...BLOCK[id]]; let best = null;
  while (st.length) {
    const x = st.pop(); if (seen.has(x) || S.removed.has(x)) continue;
    seen.add(x); if (best === null || ORDER.indexOf(x) < ORDER.indexOf(best)) best = x;
    st.push(...BLOCK[x]);
  }
  return best;
}
function firstSupport(id) {
  const seen = new Set(), st = [...SUPPORT[id]]; let best = null;
  while (st.length) {
    const x = st.pop(); if (seen.has(x) || !S.removed.has(x)) continue;
    seen.add(x); if (best === null || ORDER.indexOf(x) > ORDER.indexOf(best)) best = x;
    st.push(...SUPPORT[x]);
  }
  return best;
}
function status(id) {
  const P = PARTS[id];
  if (!P.act) return { ok: false, intent: null, reason: '홀더가 붙잡고 있는 고정 부품입니다' };
  const intent = S.removed.has(id) ? 'install' : 'remove';
  if (intent === 'remove') { const b = firstBlocker(id); if (b) return { ok: false, intent, reason: `먼저 「${partTitle(b, 'remove')}」를 해야 합니다` }; }
  else { const z = firstSupport(id); if (z) return { ok: false, intent, reason: `먼저 「${partTitle(z, 'install')}」를 해야 합니다` }; }
  if (needsFlip(id)) return { ok: false, intent, flip: true, reason: '반대쪽 면의 부품입니다 — 시계를 뒤집으세요 (F)' };
  return { ok: true, intent };
}
function guidedNext() {
  if (S.phase === 'termine') return null;
  if (S.phase === 'remontage') { for (let i = ORDER.length - 1; i >= 0; i--) if (S.removed.has(ORDER[i])) return { id: ORDER[i], intent: 'install' }; return null; }
  for (const id of ORDER) if (!S.removed.has(id)) return { id, intent: 'remove' };
  return null;
}
function itemsOf(id) { return id === 'ressort' ? W.parts.rochet.items : W.parts[id].items; }
function guidedPoint() {
  const n = guidedNext(); if (!n) return null;
  const it = itemsOf(n.id)[0];
  it.obj.updateWorldMatrix(true, false);
  return it.center.clone().applyMatrix4(it.obj.matrixWorld);
}

// ---------------------------------------------------------------- placement
const Q_FLIP = new Q4().setFromAxisAngle(new V3(0, 0, 1), Math.PI);
function slotPose(id, it, i, n) {
  const P = PARTS[id];
  let base, yaw = 0;
  if (P.place === 'tray') { base = B.slots.cell(TRAY.indexOf(id)); if (n > 1) base.x += (i - (n - 1) / 2) * 6; }
  else if (P.place === 'dish') base = B.slots.dish(DISH.indexOf(id), i, n);
  else if (P.place === 'cushion') base = B.slots.cushion[id].clone();
  else { base = B.slots.mat[id].pos.clone(); yaw = B.slots.mat[id].yaw; }
  const q = new Q4().setFromAxisAngle(UP, yaw);
  if (it.out.y < -0.5) q.multiply(Q_FLIP);
  const b = it.box, v = new V3(); let minY = Infinity;
  for (let c = 0; c < 8; c++) {
    v.set(c & 1 ? b.max.x : b.min.x, c & 2 ? b.max.y : b.min.y, c & 4 ? b.max.z : b.min.z).applyQuaternion(q);
    minY = Math.min(minY, v.y);
  }
  const ctr = it.center.clone().applyQuaternion(q);
  return { pos: new V3(base.x - ctr.x, base.y - minY + 0.03, base.z - ctr.z), quat: q, scl: new V3(1, 1, 1) };
}
const strapScale = () => new V3(1, S.flipped ? -1.2 : 1, 1);
function placeAll() {
  pivot.rotation.z = S.flipped ? Math.PI : 0; pivot.position.y = H;
  W.mov.position.set(0, 0, 0);
  for (const id of ORDER) {
    const p = W.parts[id]; if (!p) continue;
    p.items.forEach((it, i) => {
      if (S.removed.has(id)) {
        scene.attach(it.obj);
        const pose = slotPose(id, it, i, p.items.length);
        it.obj.position.copy(pose.pos); it.obj.quaternion.copy(pose.quat); it.obj.scale.copy(pose.scl);
        if (id === 'aiguilles') it.obj.children[0].rotation.y = 0;
      } else {
        if (it.obj.parent !== it.parent) it.parent.add(it.obj);
        it.obj.position.copy(it.pos); it.obj.quaternion.copy(it.quat);
        it.obj.scale.copy(STRAP_IDS.includes(id) ? strapScale() : it.scl);
      }
    });
  }
  B.setOpen(S.removed.has('boite') ? 0 : 1);
  scene.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- the tool in hand
function gripLocal(it) {
  const b = it.box, c = it.center.clone(), id = it.part.id;
  if (STRAP_IDS.includes(id)) return c.set(0, 0.9, it.out.z * 2.5);
  if (id === 'aiguilles') return c.set(0, b.max.y, 0);
  const o = it.out.clone().applyQuaternion(it.quat.clone().invert());
  if (Math.abs(o.y) > 0.7) c.y = o.y > 0 ? b.max.y : b.min.y;
  else if (Math.abs(o.x) > 0.7) c.x = o.x > 0 ? b.max.x : b.min.x;
  else c.z = o.z > 0 ? b.max.z : b.min.z;
  return c;
}
function holdTool(it, spin = 0, mode = 'tilt') {
  it.obj.updateWorldMatrix(true, false);
  const tip = gripLocal(it).applyMatrix4(it.obj.matrixWorld);
  let axis = null;
  if (mode === 'axis') { it.parent.updateWorldMatrix(true, false); axis = it.out.clone().transformDirection(it.parent.matrixWorld); }
  toolAct = { tip, axis, spin };
}
function holdAt(tip) { toolAct = { tip: tip.clone(), axis: null, spin: 0 }; }
const TS = { id: null, pos: new V3(), base: new Q4() };
const tA = new V3(), tB = new V3(), tC = new V3(), tD = new V3(), tE = new V3(), tF = new V3();
const qBase = new Q4(), qSpin = new Q4(), mBasis = new THREE.Matrix4();
function toolBaseQuat(id, axis, out) {
  const e = camera.matrixWorld.elements;
  const right = tA.set(e[0], e[1], e[2]), back = tB.set(e[8], e[9], e[10]);
  const Y = tC;
  if (axis) Y.copy(axis);
  else if (id === 'cle') Y.set(0, 1, 0);
  else {
    const [u, r, b] = id === 'doigtier' ? [1, 0.32, 0.5] : id === 'tournevis' ? [1, 0.3, 0.25] : [0.85, 0.62, 0.3];
    Y.set(0, u, 0).addScaledVector(right, r).addScaledVector(back, b);
  }
  Y.normalize();
  const Z = tD.copy(back).addScaledVector(Y, -back.dot(Y));
  if (Z.lengthSq() < 1e-6) Z.set(0, 0, 1);
  Z.normalize();
  const X = tE.crossVectors(Y, Z);
  mBasis.makeBasis(X, Y, Z);
  return out.setFromRotationMatrix(mBasis);
}
function updateTool(dt) {
  const id = inWork && !introOpen ? S.tool : null;
  let tip = null, axis = null, spin = 0;
  if (id) {
    if (toolAct) ({ tip, axis, spin } = toolAct);
    else if (!busy && !loupeOn && ptr.type === 'mouse' && ptr.inside && hoverPoint && !(drag && drag.moved)) tip = tF.copy(hoverPoint).addScaledVector(UP, 0.4);
  }
  for (const [k, g] of Object.entries(B.tools)) g.visible = !!tip && k === id;
  if (!tip) { TS.id = null; return; }
  toolBaseQuat(id, axis, qBase);
  if (TS.id !== id) { TS.id = id; TS.pos.copy(tip); TS.base.copy(qBase); }
  else { TS.pos.lerp(tip, 1 - Math.exp(-dt * 22)); TS.base.slerp(qBase, 1 - Math.exp(-dt * 12)); }
  const g = B.tools[id];
  g.position.copy(TS.pos);
  g.quaternion.copy(TS.base).multiply(qSpin.setFromAxisAngle(UP, spin));
  g.scale.setScalar(id === 'cle' || id === 'doigtier' ? 1 : 0.85);
}
function selectTool(id, silent = false) {
  S.tool = id; UI.setTool(id);
  if (!id) return;
  sound.ensure(); sound.pick();
  if (!silent && !toolSeen.has(id)) { toolSeen.add(id); const t = TOOL[id]; UI.toast(`${t.ko} · ${t.fr} — ${t.note}`); }
}

// ---------------------------------------------------------------- choreography
const lift = (it, e) => it.obj.position.copy(it.pos).addScaledVector(it.out, it.lift * e);
const twist = (it, a) => it.obj.quaternion.setFromAxisAngle(it.out, a).multiply(it.quat);
const handOf = (it) => (it.part.id === 'aiguilles' ? it.obj.children[0] : null);
const handAngle = (i) => (i === 0 ? -(S.wt / 43200) * TAU : -(S.wt / 3600) * TAU);

async function flyTo(it, pose, o = {}) {
  const obj = it.obj;
  scene.attach(obj);
  if (obj.scale.x < 0) obj.scale.x = -obj.scale.x; // mirrored strap: the copy looks identical
  const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), s0 = obj.scale.clone();
  const d = p0.distanceTo(pose.pos), arc = o.arc ?? 10 + d * 0.16;
  const hand = handOf(it), h0 = hand ? hand.rotation.y : 0, h1 = h0 + angDiff(h0, 0);
  await tween(0.62 + d * 0.0024, (k) => {
    const e = ease(k);
    obj.position.lerpVectors(p0, pose.pos, e); obj.position.y += arc * Math.sin(Math.PI * e);
    obj.quaternion.slerpQuaternions(q0, pose.quat, e);
    obj.scale.lerpVectors(s0, pose.scl, e);
    if (hand) hand.rotation.y = mix(h0, h1, e);
    if (o.carry) holdTool(it, 0, 'tilt');
  });
}
async function flyHome(it, o = {}) {
  const obj = it.obj, id = it.part.id;
  const lp = it.pos.clone().addScaledVector(it.out, it.lift);
  const lq = id === 'fond' ? new Q4().setFromAxisAngle(it.out, 1.25 * TAU).multiply(it.quat) : it.quat.clone();
  const scl = STRAP_IDS.includes(id) ? strapScale() : it.scl.clone();
  const m = new THREE.Matrix4(), P = new V3(), Q = new Q4(), Sc = new V3();
  const target = () => {
    it.parent.updateWorldMatrix(true, false);
    m.compose(lp, lq, scl).premultiply(it.parent.matrixWorld).decompose(P, Q, Sc);
    if (Sc.x < 0) Sc.x = -Sc.x;
  };
  target();
  const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), s0 = obj.scale.clone();
  const d = p0.distanceTo(P), arc = o.arc ?? 10 + d * 0.16;
  const hand = handOf(it), h0 = hand ? hand.rotation.y : 0, hi = hand ? it.part.items.indexOf(it) : 0;
  await tween(0.62 + d * 0.0024, (k) => {
    target();
    const e = ease(k);
    obj.position.lerpVectors(p0, P, e); obj.position.y += arc * Math.sin(Math.PI * e);
    obj.quaternion.slerpQuaternions(q0, Q, e);
    obj.scale.lerpVectors(s0, Sc, e);
    if (hand) hand.rotation.y = mix(h0, h0 + angDiff(h0, handAngle(hi)), e);
    if (o.carry) holdTool(it, 0, 'tilt');
  });
  it.parent.attach(obj);
  obj.position.copy(lp); obj.quaternion.copy(lq); obj.scale.copy(scl);
}

async function removeParts(id) {
  const p = W.parts[id], P = PARTS[id], items = p.items, n = items.length, lead = items[n - 1];
  const poses = items.map((it, i) => slotPose(id, it, i, n));
  if (p.screw) {
    const sg = p.screw.lh ? -1 : 1;
    for (const it of items) {
      const s0 = it.spin ? it.spin.rotation.y : 0;
      holdTool(it, 0, 'axis'); await wait(0.22);
      sound.screw(3, 0.6);
      await tween(0.62, (k) => {
        const a = sg * 3 * TAU * sine(k);
        if (it.spin) it.spin.rotation.y = s0 + a;
        lift(it, sine(k)); holdTool(it, a, 'axis');
      });
    }
    toolAct = null;
    await Promise.all(items.map((it, i) => wait(i * 0.07).then(() => flyTo(it, poses[i]))));
    sound.place();
    return;
  }
  if (id === 'fond') {
    holdTool(lead, 0, 'axis'); await wait(0.3);
    sound.thread(1.3);
    await tween(1.35, (k) => { const e = sine(k); twist(lead, 1.25 * TAU * e); lift(lead, e); holdTool(lead, 1.25 * TAU * e, 'axis'); });
    toolAct = null;
  } else {
    holdTool(lead, 0, 'tilt'); await wait(0.28);
    sound.pick();
    await tween(id === 'tige' ? 0.75 : 0.5, (k) => { const e = ease(k); for (const it of items) lift(it, e); holdTool(lead, 0, 'tilt'); });
  }
  const carry = P.tool === 'brucelles' || P.tool === 'leviers';
  if (!carry) toolAct = null;
  await Promise.all(items.map((it, i) => flyTo(it, poses[i], { carry: carry && it === lead })));
  toolAct = null;
  sound.place();
}

async function installParts(id) {
  const p = W.parts[id], P = PARTS[id], items = p.items, n = items.length, lead = items[n - 1];
  const carry = P.tool === 'brucelles' || P.tool === 'leviers';
  if (carry) { holdTool(lead, 0, 'tilt'); await wait(0.32); sound.pick(); }
  await Promise.all(items.map((it, i) => wait(p.screw ? i * 0.08 : 0).then(() => flyHome(it, { carry: carry && it === lead }))));
  toolAct = null;
  if (p.screw) {
    const sg = p.screw.lh ? -1 : 1;
    for (const it of items) {
      const s0 = it.spin ? it.spin.rotation.y : 0;
      holdTool(it, 0, 'axis'); await wait(0.2);
      sound.screw(3, 0.6);
      await tween(0.62, (k) => {
        const a = -sg * 3 * TAU * sine(k);
        if (it.spin) it.spin.rotation.y = s0 + a;
        lift(it, 1 - sine(k)); holdTool(it, a, 'axis');
      });
    }
  } else if (id === 'fond') {
    holdTool(lead, 0, 'axis'); await wait(0.25);
    sound.thread(1.3);
    await tween(1.35, (k) => { const e = sine(k); twist(lead, 1.25 * TAU * (1 - e)); lift(lead, 1 - e); holdTool(lead, -1.25 * TAU * e, 'axis'); });
  } else {
    await tween(id === 'tige' ? 0.7 : 0.45, (k) => { const e = ease(k); for (const it of items) lift(it, 1 - e); holdTool(lead, 0, 'tilt'); });
  }
  toolAct = null;
  sound.place();
}

const movTouch = () => { W.mov.updateWorldMatrix(true, false); return new V3(0, 0, 15.9).applyMatrix4(W.mov.matrixWorld); };
async function uncase() {
  const it = W.parts.boite.items[0], s = S.flipped ? -1 : 1, pose = slotPose('boite', it, 0, 1);
  holdAt(movTouch()); await wait(0.3);
  sound.pick();
  await tween(0.95, (k) => { W.mov.position.y = s * 34 * ease(k); holdAt(movTouch()); });
  toolAct = null;
  await flyTo(it, pose, { arc: 8 });
  sound.place();
  await tween(0.85, (k) => { W.mov.position.y = s * 34 * (1 - ease(k)); });
  W.mov.position.y = 0;
  await tween(0.4, (k) => B.setOpen(1 - ease(k)));
  sound.place();
}
async function encase() {
  const it = W.parts.boite.items[0], s = S.flipped ? -1 : 1;
  await tween(0.4, (k) => B.setOpen(ease(k)));
  holdAt(movTouch()); await wait(0.2);
  await tween(0.8, (k) => { W.mov.position.y = s * 34 * ease(k); holdAt(movTouch()); });
  toolAct = null;
  await flyHome(it, { arc: 8 });
  holdAt(movTouch());
  await tween(0.9, (k) => { W.mov.position.y = s * 34 * (1 - ease(k)); holdAt(movTouch()); });
  W.mov.position.y = 0;
  toolAct = null;
  sound.place();
}
async function letDown() {
  const sv = W.parts['rochet:vis'].items[0], p0 = S.power, w0 = MECH.wind;
  holdTool(sv, 0, 'axis'); await wait(0.3);
  MECH.hold = true; sound.whirr(1.9);
  await tween(1.9, (k) => {
    const e = 1 - (1 - k) * (1 - k);
    S.power = p0 * (1 - e); MECH.wind = w0 - p0 * WIND_TURNS * TAU * e;
    holdTool(sv, MECH.wind - w0, 'axis');
  });
  S.power = 0; MECH.hold = false;
}
async function windUp() {
  const sv = W.parts['rochet:vis'].items[0], p0 = S.power, w0 = MECH.wind;
  holdTool(sv, 0, 'axis'); await wait(0.3);
  MECH.winding = true; sound.ratchet(24, 0.1);
  await tween(2.4, (k) => {
    const e = ease(k);
    S.power = mix(p0, 1, e); MECH.wind = w0 + (1 - p0) * WIND_TURNS * TAU * e;
    holdTool(sv, MECH.wind - w0, 'axis');
  });
  S.power = 1; MECH.winding = false;
}
async function doFlip() {
  const to = !S.flipped, cased = inst('boite');
  if (!cased) await tween(0.38, (k) => B.setOpen(ease(k)));
  sound.ensure(); sound.swoosh();
  const a0 = pivot.rotation.z, a1 = to ? Math.PI : 0;
  const straps = STRAP_IDS.filter(inst).map((id) => W.parts[id].items[0].obj);
  const y0 = to ? 1 : -1.2, y1 = to ? -1.2 : 1;
  await tween(1.15, (k) => {
    const e = ease(k);
    pivot.rotation.z = mix(a0, a1, e);
    pivot.position.y = H + 30 * Math.sin(Math.PI * e);
    for (const o of straps) o.scale.y = mix(y0, y1, e);
  });
  pivot.position.y = H; S.flipped = to;
  if (!cased) await tween(0.38, (k) => B.setOpen(1 - ease(k)));
  sound.place();
}

// ---------------------------------------------------------------- actions
async function perform(id, intent) {
  if (busy) return false;
  busy = true; refreshUI();
  UI.tip(null); canvas.classList.remove('can-act');
  const P = PARTS[id];
  try {
    sound.ensure();
    if (P.tool && S.tool !== P.tool) selectTool(P.tool, true);
    if (needsFlip(id)) await doFlip();
    UI.card(cardInfo(id, { ok: true, intent })); cardSig = 'act';
    UI.voice(intent === 'remove' ? P.v : P.vi);
    inFlight.add(id);
    if (id === 'ressort') await (intent === 'remove' ? letDown() : windUp());
    else if (id === 'boite') await (intent === 'remove' ? uncase() : encase());
    else await (intent === 'remove' ? removeParts(id) : installParts(id));
    inFlight.delete(id);
    if (intent === 'remove') S.removed.add(id); else S.removed.delete(id);
    S.handled++;
    phaseCheck();
    if (S.phase === 'termine') await finish();
  } catch (e) {
    console.error(e);
    inFlight.delete(id);
  } finally {
    toolAct = null; busy = false; save(); refreshUI(); rezone();
  }
  return true;
}
function phaseCheck() {
  if (S.phase !== 'remontage' && S.removed.size === ORDER.length) {
    S.phase = 'remontage';
    UI.voice('서른다섯 개의 부품이 모두 트레이와 접시 위에 누웠다. 이제 거꾸로 — 시간을 다시 쌓아 올린다.', 7000);
    UI.toast('분해 완료 — 이제 조립 공정입니다', 'good');
    if (view === 'work') applyPose(poseOf('work'));
  } else if (S.phase === 'remontage' && S.removed.size === 0) {
    S.phase = 'termine';
  } else if (S.phase === 'termine' && S.removed.size > 0) S.phase = 'demontage';
}
async function finish() {
  stopDemo();
  toolAct = null;
  goView('show');
  if (S.flipped) { await wait(0.3); await doFlip(); }
  sound.chime();
  UI.voice('마지막 스트랩이 딸깍 걸린다. 케이지가 돈다. 내 손 안에서, 시계가 다시 살아났다.', 7000);
  setTimeout(showCert, 2600);
}
function showCert() {
  if (S.phase !== 'termine' || !inWork) return;
  const c = S.cfg;
  UI.cert({
    watch: `${METALS[c.metal].ko} · ${DIAL_INFO[c.dial].ko} · ${STRAPS[c.strap].ko}`,
    steps: `70 공정 · 손길 ${S.handled}번`,
    time: fmtDur(S.elapsed),
    date: new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' }).format(new Date()),
  });
}
function fmtDur(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h}시간 ${m}분` : m ? `${m}분 ${s}초` : `${s}초`;
}
function fmtTime(t) {
  const s = ((Math.floor(t) % 86400) + 86400) % 86400, p = (n) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
function deny(msg) { UI.toast(msg, 'warn'); sound.deny(); }

function actOn(id) {
  const P = PARTS[id];
  if (!P.act) { UI.card(cardInfo(id, status(id))); cardSig = 'info'; UI.toast('메인 플레이트는 홀더가 붙잡고 있는 바닥판입니다. 분해하지 않습니다.'); return; }
  const n = guidedNext();
  if (id === 'tige' && inst('tige') && S.tool === 'doigtier' && !(n && n.id === 'tige')) { windCrown(); return; }
  if (S.mode === 'guide') {
    if (S.phase === 'termine') { UI.toast('완성된 시계입니다. 「다시 분해하기」를 누르면 새 작업이 시작됩니다.'); return; }
    if (!n) return;
    if (n.id !== id) { deny(`가이드 — 지금은 「${partTitle(n.id, n.intent)}」 차례입니다. 자유 작업은 G`); return; }
    perform(id, n.intent);
    return;
  }
  const st = status(id);
  if (!st.ok) { deny(st.reason); if (st.flip) UI.setFlags({ flipPulse: true }); return; }
  if (S.tool !== P.tool) {
    const t = TOOL[P.tool];
    deny(`이 공정에는 「${t.ko}」${josa(t.ko, '이', '가').slice(t.ko.length)} 필요합니다 — ${t.key}번 공구`);
    UI.flashTool(P.tool);
    return;
  }
  perform(id, st.intent);
}
async function nextStep() {
  if (busy || !inWork) return;
  if (S.phase === 'termine') {
    S.phase = 'demontage'; save(); refreshUI();
    UI.voice('다시 처음부터. 스트랩의 스프링 바에 손끝을 댄다.');
    if (view === 'show') goView('work');
    return;
  }
  const n = guidedNext(); if (!n) return;
  await perform(n.id, n.intent);
}
async function userFlip() {
  if (busy || !inWork) return;
  stopDemo();
  busy = true; refreshUI();
  try { await doFlip(); } finally { busy = false; save(); refreshUI(); }
}
async function windCrown() {
  if (busy) return;
  if (!inst('ressort')) { deny('태엽이 풀려 있습니다 — 먼저 래칫 휠에서 메인스프링을 감아야 합니다.'); return; }
  if (!['remontoir', 'couronne', 'rochet', 'cliquet', 'barillet'].every(inst)) { deny('와인딩 기어가 빠져 있어 크라운이 헛돕니다.'); return; }
  if (S.power > 0.985) { UI.toast('태엽이 끝까지 감겨 있습니다. 더 감으면 안 됩니다.'); sound.deny(); return; }
  busy = true; refreshUI();
  const it = W.parts.tige.items[0], p0 = S.power, w0 = MECH.wind, d = clamp((1 - p0) * 5, 0.7, 2.6);
  UI.voice('크라운을 엄지와 검지 사이에 끼우고, 천천히 돌린다. 딸깍, 딸깍 — 태엽이 감긴다.');
  sound.ensure(); sound.ratchet(Math.round(d * 11), 0.09);
  MECH.winding = true;
  try {
    await tween(d, (k) => {
      const e = sine(k);
      S.power = mix(p0, 1, e); MECH.wind = w0 + (1 - p0) * WIND_TURNS * TAU * e;
      holdTool(it, 0, 'tilt');
    });
  } finally { MECH.winding = false; S.power = Math.max(S.power, 0.999); toolAct = null; busy = false; save(); refreshUI(); }
  UI.toast('파워 리저브 72시간 — 끝까지 감았습니다', 'good');
}
async function setTime() {
  if (MECH.timeSet || !inWork) return;
  MECH.timeSet = true;
  const w0 = S.wt; let d = (nowSec() - w0) % 43200;
  if (d < 0) d += 43200;
  if (d > 42600) d -= 43200;
  sound.ensure(); sound.thread(1.5);
  if (!inst('aiguilles')) UI.toast('바늘이 빠져 있어 모션 워크만 돌아갑니다');
  await tween(1.6, (k) => { S.wt = w0 + d * ease(k); });
  S.wt = nowSec(); MECH.timeSet = false;
  UI.toast(`${fmtTime(S.wt)} — 지금 시각에 맞췄습니다`, 'good');
}
function toggleMode() {
  S.mode = S.mode === 'guide' ? 'libre' : 'guide';
  UI.toast(S.mode === 'guide' ? '가이드 — 공정 순서대로 안내하고, 필요한 공구를 자동으로 집습니다.' : '자유 작업 — 공구를 직접 고르고, 원하는 부품부터 다룹니다.');
  save(); refreshUI();
}
async function startDemo() {
  if (S.demo || !inWork) return;
  S.demo = true; UI.setFlags({ demo: true });
  UI.toast('자동 시연 — 시계공의 손이 공정을 이어 갑니다. 화면을 누르면 멈춥니다.');
  if (S.phase === 'termine') { S.phase = 'demontage'; refreshUI(); }
  while (S.demo) {
    await wait(RM ? 0.5 : 0.9);
    if (!S.demo || !inWork) break;
    if (busy) continue;
    const n = guidedNext(); if (!n) break;
    await perform(n.id, n.intent);
    if (S.phase === 'termine') break;
  }
  stopDemo();
}
function stopDemo() { if (!S.demo) return; S.demo = false; UI.setFlags({ demo: false }); }
function resetAll() {
  if (busy) { UI.toast('지금 공정이 끝난 뒤에 초기화할 수 있습니다'); return; }
  stopDemo(); UI.cert(null);
  S.removed.clear(); S.power = 0.86; S.flipped = false; S.phase = 'demontage'; S.handled = 0; S.elapsed = 0;
  placeAll(); initMech();
  if (inWork) goView('work');
  save(); refreshUI();
  UI.toast('새 작업대 — 처음부터 다시 시작합니다', 'good');
}
function enterWork(instant) {
  sound.ensure();
  if (!instant) UI.hideIntro();
  introOpen = false; inWork = true; S.started = true;
  UI.showHUD(true);
  goView('work');
  refreshUI();
  if (!instant) setTimeout(() => UI.voice('루페를 눈에 끼운다. 작업대 위의 시계가 숨을 쉬고 있다. 오늘 이 시계를 완전히 분해했다가, 다시 살려낼 것이다.', 7000), 700);
  save();
}
function openIntro() {
  if (busy) return;
  stopDemo(); if (loupeOn) setLoupe(false);
  introOpen = true; inWork = false;
  UI.showHUD(false); UI.voice(null);
  UI.syncIntro(S.cfg, S.mode);
  document.getElementById('enter').textContent = S.handled > 0 || S.removed.size ? '작업 이어하기' : '공방에 들어가기';
  UI.showIntro();
  view = 'hero'; applyPose(poseOf('hero'));
  hoverId = null; hoverPoint = null; UI.tip(null);
  save();
}
function applyCfg(k) {
  if (k === 'metal') { M.setMetal(S.cfg.metal); GLOW.set(METALS[S.cfg.metal].ui); UI.setAccent(METALS[S.cfg.metal].ui); }
  if (k === 'dial') M.setDial(S.cfg.dial);
  if (k === 'strap') M.setStrap(S.cfg.strap);
}

// ---------------------------------------------------------------- UI glue
function cardInfo(id, st) {
  const P = PARTS[id], E = UI.esc;
  let act = '', no = false;
  if (!P.act) act = '<b>고정 부품</b> · 홀더가 붙잡고 있는 바닥판';
  else if (st.ok) { const t = TOOL[P.tool]; act = `<b>${E(P.act[st.intent === 'remove' ? 0 : 1])}</b> · ${E(t.ko)} (${t.key})`; }
  else { act = `<b>${E(st.reason)}</b>`; no = true; }
  const voice = !P.act ? '' : st.intent === 'install' ? P.vi : P.v;
  return { key: id, fr: P.fr, ko: P.ko, desc: P.desc, spec: specOf(id, S.cfg), voice, act, no };
}
function updateCard(force = false) {
  if (!inWork || busy) return;
  let id = hoverId, mode = 'hover';
  if (!id) { const n = guidedNext(); id = n ? n.id : null; mode = 'next'; }
  if (!id) { if (cardSig !== 'none') { UI.card(null); cardSig = 'none'; } return; }
  const st = status(id), sig = `${id}|${st.intent}|${st.ok}|${st.reason || ''}|${mode}`;
  if (sig === cardSig && !force) return;
  cardSig = sig; UI.card(cardInfo(id, st));
}
function tipHtml(id) {
  const P = PARTS[id], st = status(id), E = UI.esc, n = guidedNext();
  let a;
  if (!P.act) a = '<span class="a">고정 부품</span>';
  else if (S.mode === 'guide' && (!n || n.id !== id)) a = `<span class="a">${st.ok ? '가이드 순서가 아닙니다' : E(st.reason)}</span>`;
  else if (st.ok) { const t = TOOL[P.tool]; a = `<span class="a ok">${E(P.act[st.intent === 'remove' ? 0 : 1])} · ${E(t.ko)} (${t.key})</span>`; }
  else a = `<span class="a no">${E(st.reason)}</span>`;
  return `<span class="fr">${E(P.fr)}</span>${E(P.ko)}${a}`;
}
function refreshUI() {
  if (!W) return;
  const n = guidedNext();
  if (S.phase === 'termine') {
    UI.setStep({ num: 71, total: 70, phase: '완성', title: '시계가 다시 숨을 쉰다', tool: '', hint: '화면을 돌려 완성된 시계를 감상하세요. 다시 분해하려면 「다시 분해하기」.', next: busy ? 'disabled' : true, nextLabel: '다시 분해하기' });
  } else if (n) {
    const P = PARTS[n.id], t = TOOL[P.tool], flip = needsFlip(n.id);
    const num = S.phase === 'remontage' ? 71 - S.removed.size : S.removed.size + 1;
    const hint = busy ? '' : flip ? '반대쪽 면의 공정입니다 — F 또는 「뒤집기」로 시계를 뒤집으세요'
      : S.mode === 'guide' ? (COARSE ? '빛나는 부품을 누르거나 「다음 공정」' : '빛나는 부품을 클릭하거나 Enter')
        : '자유 작업 — 공구를 고르고 원하는 부품을 다루세요. 위는 추천 공정입니다.';
    UI.setStep({ num, total: 70, phase: S.phase === 'remontage' ? '조립' : '분해', title: partTitle(n.id, n.intent), tool: `${t.ko} · ${t.fr}`, hint, warn: flip && !busy, next: busy ? 'disabled' : true });
  }
  UI.setFlags({
    slow: S.slow, sound: S.sound, demo: S.demo, loupe: loupeOn, view: view === 'bench', mode: S.mode, busy,
    flipPulse: !busy && !!n && needsFlip(n.id) && S.mode === 'guide',
  });
  UI.setTool(S.tool);
  updateCard(true);
}
function updateMarker() {
  if (!inWork || busy || S.mode !== 'guide' || loupeOn || UI.certOpen()) { UI.marker(null); return; }
  const n = guidedNext();
  if (!n || needsFlip(n.id)) { UI.marker(null); return; }
  const it = itemsOf(n.id)[0];
  it.obj.updateWorldMatrix(true, false);
  const v = it.center.clone().applyMatrix4(it.obj.matrixWorld).project(camera);
  if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) { UI.marker(null); return; }
  const r = canvas.getBoundingClientRect();
  UI.marker(((v.x + 1) / 2) * r.width + r.left, ((1 - v.y) / 2) * r.height + r.top, PARTS[n.id].ko);
}
function glowIds(id) { return id === 'ressort' ? ['rochet', 'rochet:vis'] : [id]; }
function applyGlow(id, v) {
  const p = W.parts[id]; if (!p) return;
  const cur = glowState.get(id) || 0;
  if (Math.abs(cur - v) < 0.004 && !(v === 0 && cur !== 0)) return;
  for (const m of p.mats) { if (v > 0) m.emissive.copy(GLOW); m.emissiveIntensity = v; }
  if (v === 0) glowState.delete(id); else glowState.set(id, v);
}
function updateGlow(t) {
  const want = new Map();
  if (inWork && !busy && !UI.certOpen()) {
    if (S.mode === 'guide') {
      const n = guidedNext();
      if (n && !needsFlip(n.id)) { const v = 0.06 + 0.14 * (0.5 + 0.5 * Math.sin(t * 3.4)); for (const id of glowIds(n.id)) want.set(id, v); }
    }
    if (hoverId) { const v = status(hoverId).ok ? 0.26 : 0.09; for (const id of glowIds(hoverId)) want.set(id, Math.max(want.get(id) || 0, v)); }
  }
  for (const id of [...glowState.keys()]) if (!want.has(id)) applyGlow(id, 0);
  for (const [id, v] of want) applyGlow(id, v);
}

// ---------------------------------------------------------------- input
const ptr = { x: 0, y: 0, inside: false, type: 'mouse' };
const pointers = new Map();
let drag = null, pinch = null;
function doHover() {
  const can = inWork && !introOpen && ptr.type === 'mouse' && ptr.inside && !(drag && drag.moved) && !pinch && !UI.certOpen();
  const h = can ? pick(ptr.x, ptr.y) : null;
  hoverPoint = h ? h.point : null;
  const id = h ? h.id : null;
  if (id !== hoverId) { hoverId = id; updateCard(); }
  canvas.classList.toggle('can-act', !!(id && !busy && status(id).ok));
  if (id && !busy) UI.tip(ptr.x, ptr.y, tipHtml(id)); else UI.tip(null);
}
function onClick(x, y, type) {
  if (!inWork || busy || UI.certOpen()) return;
  stopDemo();
  sound.ensure();
  let h = pick(x, y);
  if (!h || !h.id) { const f = fuzzyPick(x, y, type === 'mouse' ? 8 : 22); if (f) h = f; }
  if (!h || !h.id) return;
  actOn(h.id);
}
function bind() {
  canvas.addEventListener('pointerdown', (e) => {
    if (!inWork || UI.certOpen()) return;
    UI.closePops();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    ptr.type = e.pointerType;
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, pan: e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey };
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: T.dist, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      drag = null;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    ptr.x = e.clientX; ptr.y = e.clientY; ptr.inside = true; ptr.type = e.pointerType;
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      T.dist = clamp((pinch.dist * pinch.d) / Math.max(d, 1), MIN_D, MAX_D);
      if (!loupeOn) panBy(mx - pinch.mx, my - pinch.my);
      pinch.mx = mx; pinch.my = my; freeView();
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > (e.pointerType === 'touch' ? 9 : 5)) { drag.moved = true; canvas.classList.add('dragging'); }
    if (!drag.moved) return;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan && !loupeOn) panBy(dx, dy);
    else { T.az -= dx * 0.0055; T.el = clamp(T.el + dy * 0.0045, 6 * DEG, 88 * DEG); }
    freeView();
  });
  const end = (e) => {
    const d = drag && pointers.size === 1 ? drag : null;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (d && !d.moved && e.type === 'pointerup' && performance.now() - d.t < 650) onClick(e.clientX, e.clientY, e.pointerType);
    if (pointers.size === 0) { drag = null; canvas.classList.remove('dragging'); }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') ptr.inside = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { if (!inWork) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (inWork) goView('work'); });

  UI.bindIntro({
    onCfg: (k, v) => { S.cfg[k] = v; applyCfg(k); UI.syncIntro(S.cfg, S.mode); sound.ensure(); sound.pick(); save(); },
    onMode: (m) => { S.mode = m; UI.syncIntro(S.cfg, S.mode); save(); },
    onEnter: () => enterWork(false),
  });
  UI.bindHUD({
    onTool: (id) => selectTool(S.tool === id ? null : id),
    onFlip: () => userFlip(),
    onLoupe: () => setLoupe(!loupeOn),
    onView: () => goView(view === 'bench' ? 'work' : 'bench'),
    onSlow: () => { S.slow = !S.slow; UI.setFlags({ slow: S.slow }); UI.toast(S.slow ? '슬로 모션 — 시간이 8분의 1로 흐릅니다. 루페로 이스케이프먼트를 들여다보세요.' : '정상 속도'); save(); },
    onTime: () => setTime(),
    onDemo: () => (S.demo ? stopDemo() : startDemo()),
    onMode: () => toggleMode(),
    onSound: () => { S.sound = !S.sound; sound.on = S.sound; if (S.sound) sound.ensure(); UI.setFlags({ sound: S.sound }); save(); },
    onNext: () => { stopDemo(); nextStep(); },
    onReset: () => resetAll(),
    onIntro: () => openIntro(),
    onCertClose: () => { UI.cert(null); goView('show'); },
  });
  // keep keyboard shortcuts working after a toolbar click
  document.addEventListener('click', (e) => { const b = e.target.closest?.('#hud-bottom button, #hud-top button'); if (b && e.detail > 0) b.blur(); });

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (UI.certOpen()) { if (e.key === 'Escape') { UI.cert(null); goView('show'); } return; }
    if (introOpen || !inWork) return;
    const onBtn = document.activeElement && document.activeElement.tagName === 'BUTTON';
    const c = e.code;
    if (e.key === 'Escape') { UI.closePops(); if (loupeOn) setLoupe(false); else if (view === 'bench') goView('work'); stopDemo(); return; }
    if (/^(Digit|Numpad)[1-6]$/.test(c)) { const t = TOOLS[Number(c.slice(-1)) - 1]; selectTool(S.tool === t.id ? null : t.id); return; }
    if (c === 'Space') { if (onBtn) return; e.preventDefault(); if (!e.repeat && !loupeOn) setLoupe(true, true); return; }
    if (c === 'Enter' || c === 'NumpadEnter') { if (onBtn) return; e.preventDefault(); stopDemo(); nextStep(); return; }
    const k = {
      KeyF: () => userFlip(), KeyV: () => goView(view === 'bench' ? 'work' : 'bench'),
      KeyS: () => document.getElementById('act-slow').click(), KeyT: () => setTime(),
      KeyA: () => (S.demo ? stopDemo() : startDemo()), KeyG: () => toggleMode(),
      KeyM: () => document.getElementById('act-sound').click(),
      ArrowLeft: () => { T.az -= 0.14; freeView(); }, ArrowRight: () => { T.az += 0.14; freeView(); },
      ArrowUp: () => { T.el = clamp(T.el + 0.07, 6 * DEG, 88 * DEG); }, ArrowDown: () => { T.el = clamp(T.el - 0.07, 6 * DEG, 88 * DEG); },
      Equal: () => { T.dist = clamp(T.dist * 0.85, MIN_D, MAX_D); }, NumpadAdd: () => { T.dist = clamp(T.dist * 0.85, MIN_D, MAX_D); },
      Minus: () => { T.dist = clamp(T.dist * 1.18, MIN_D, MAX_D); }, NumpadSubtract: () => { T.dist = clamp(T.dist * 1.18, MIN_D, MAX_D); },
    }[c];
    if (k) { if (c.startsWith('Arrow')) e.preventDefault(); k(); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space' && loupeHold) setLoupe(false); });
  addEventListener('resize', onWindowResize); lastAspect = innerWidth / innerHeight;
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('pagehide', save);
  setInterval(save, 15000);
}
function resize() {
  renderer.setPixelRatio(PR.v);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
}
let lastAspect = 0;
function onWindowResize() {
  resize();
  const a = innerWidth / innerHeight;
  if (lastAspect && Math.abs(a / lastAspect - 1) > 0.08 && !loupeOn && ['work', 'bench', 'hero', 'show'].includes(view)) applyPose(poseOf(view));
  lastAspect = a;
}

// ---------------------------------------------------------------- the running calibre
function initMech() {
  const t = nowSec();
  S.wt = t;
  MECH.beats = Math.floor((t % 60) * 6) + 1;
  MECH.rt = t;
  MECH.wind = S.power * WIND_TURNS * TAU;
  MECH.amp = isRunning() ? 1 : 0;
  MECH.was = isRunning();
}
function mechanism(dt) {
  const speed = S.slow ? 0.125 : 1;
  const running = isRunning();
  MECH.amp += ((running ? 1 : 0) - MECH.amp) * (1 - Math.exp(-dt * (running ? 1.6 : 0.8)));
  if (MECH.amp > 0.002) MECH.psi += dt * 6 * speed;
  const k = Math.floor(MECH.psi), f = MECH.psi - k;
  if (k !== MECH.kLast) {
    if (running) {
      MECH.beats += Math.min(3, k - MECH.kLast);
      if (!document.hidden) sound.tick(k % 2 === 0, clamp(150 / O.dist, 0.1, 1) * (loupeOn ? 1.3 : 1));
    }
    MECH.kLast = k;
  }
  if (running) {
    MECH.s = f < 0.12 ? easeOut(f / 0.12) : 1;
    MECH.rt += dt * speed;
    if (!MECH.timeSet) S.wt += dt * speed;
    S.power = Math.max(0, S.power - (dt * speed) / (72 * 3600));
  } else MECH.s = 1;
  if (running && !MECH.was && inWork && S.handled > 0) UI.voice('밸런스가 첫 숨을 쉰다. 째깍, 째깍 — 1분에 한 바퀴, 케이지가 다시 돌기 시작한다.', 6000);
  MECH.was = running;
  if (MECH.winding) MECH.click = (((MECH.wind / TAU) * 60) % 1 + 1) % 1;
  else MECH.click *= Math.exp(-dt * 10);

  const A = W.anim, cageDeg = MECH.beats - 1 + MECH.s;
  if (inst('cage')) A.cage.rotation.y = -cageDeg * DEG;
  if (inst('echap')) A.escape.rotation.y = -cageDeg * 12 * DEG;
  if (inst('ancre')) { const a = MECH.beats % 2 ? 1 : -1; A.pallet.rotation.y = 7 * DEG * mix(-a, a, MECH.s); }
  if (inst('balancier')) { const th = 285 * DEG * MECH.amp * Math.sin(Math.PI * MECH.psi); A.balance.rotation.y = th; updateHair(A.hair, th); }
  if (inst('centre')) A.centre.rotation.y = -(MECH.rt / 3600) * TAU;
  if (inst('moyenne')) A.third.rotation.y = (MECH.rt / 450) * TAU;
  if (inst('barillet')) A.barrel.rotation.y = (MECH.rt / 21600) * TAU;
  if (inst('aiguilles')) { A.hour.rotation.y = handAngle(0); A.minute.rotation.y = handAngle(1); }
  if (inst('minuterie')) { A.cannon.rotation.y = handAngle(1); A.hourWheel.rotation.y = handAngle(0); A.minuteWheel.rotation.y = (S.wt / 10800) * TAU; }
  if (inst('rochet')) A.ratchet.rotation.y = MECH.wind;
  if (inst('couronne')) A.crownWheel.rotation.y = -MECH.wind * (60 / 36);
  if (inst('tige')) A.crown.rotation.x = MECH.wind * 2.5;
  if (inst('cliquet')) A.click.rotation.y = MECH.hold ? -0.2 : -0.07 * MECH.click;
}

// ---------------------------------------------------------------- frame loop
let last = performance.now(), statusT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = now - last; last = now;
  const dt = Math.min(0.1, Math.max(0, raw / 1000));
  runJobs(dt);
  if (inWork && !document.hidden && !UI.certOpen()) S.elapsed += Math.min(1, raw / 1000);
  mechanism(dt);
  updateCamera(dt);
  if (ptr.inside && ptr.type === 'mouse') doHover();
  else if (hoverId || hoverPoint) { hoverId = null; hoverPoint = null; UI.tip(null); updateCard(); }
  updateTool(dt);
  updateGlow(clock);
  updateMarker();
  updateLights();
  statusT += dt;
  if (statusT > 0.25 && inWork) { statusT = 0; UI.setStatus({ time: fmtTime(S.wt), running: isRunning(), power: S.power }); }
  renderer.render(scene, camera);
  // adaptive resolution
  if (raw < 200) PR.avg = PR.avg * 0.95 + raw * 0.05;
  PR.t += dt;
  if (PR.t > 2.5) {
    PR.t = 0;
    if (PR.avg > 30 && PR.v > 1) { PR.v = Math.max(1, PR.v - 0.25); resize(); }
    else if (PR.avg < 13 && PR.v < PR.max) { PR.v = Math.min(PR.max, PR.v + 0.25); resize(); }
  }
}

// ---------------------------------------------------------------- go
const hot = window.claude?.hot;
hot?.snapshot?.(() => serialize());
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
