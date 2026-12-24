// 메인: 게임 루프, 카메라, HUD, 모드(도로주행 시험·자유 주행·주차 연습·서킷 타임어택·레이스), 차고/기록 화면
import * as THREE from '../lib/three.module.min.js';
import { World, STOP } from './world.js';
import { Vehicle, CARS, CAR_ORDER, tuned, klass, PARTS } from './vehicle.js';
import { brakeAid, driftAid, lineAid } from './driver.js';
import { Traffic } from './traffic.js';
import { buildCar } from './carbody.js';
import { Gfx, U, setLow, TIMES, TIME_ORDER } from './gfx.js';
import { Track, TRACKS, trackById } from './track.js';
import { shape, thumb, drawBig, mapBase } from './trackmenu.js';
import { LapTimer, Ghost, Rivals, Records, fmt, fmtD, DriftScore } from './race.js';
import { Cockpit, Mirrors, L_COCKPIT, L_EXTERIOR } from './cockpit.js';
import { TRIM_TXT } from './trim.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { isComputer, Pad, PadSetup, navFocus, navMove, KEYS, ACTS, BIND0, FIXED, cleanBinds, keyName, canBind } from './pc.js';
import { Access } from './sensor.js';
import { FX, L_NEAR, L_FX } from './fx.js';
import { Rules, Course, parkCheck, curbStart, pickStartRoad, TURN_KO } from './rules.js';
import { clamp, lerp, DEG, damp, wrap } from './util.js';
import { setAniso } from './textures.js';

const $ = id => document.getElementById(id);
const DEF = { trans: 'auto', steer: 'tilt', sens: 1.25, quality: '', traffic: 'normal', color: '#e9e9e6', sound: true, mirrors: true, voice: true, full: true,
  car: 'sedan', colors: {}, time: 'day', track: 'nuri', trackTime: 'auto', level: 'normal', laps: 3, assist: 2, setup: 'race', brakeHelp: true, tune: {}, line: true, ghost: true, haptic: true, mblur: true, paddle: false, pedals: 'touch', dev: 'auto', pcSteer: 'keys', padMap: {}, binds: null };
let S = DEF;
let saved = {};
try { saved = JSON.parse(localStorage.getItem('drive.settings') || '{}') || {}; } catch (e) { saved = {}; }
S = Object.assign({}, DEF, saved); if (typeof S.assist === 'boolean') S.assist = S.assist ? 2 : 0; if (!S.tune || typeof S.tune !== 'object') S.tune = {};
if (!S.padMap || typeof S.padMap !== 'object') S.padMap = {};
const PC = isComputer(S.dev), DEV0 = S.dev; // 컴퓨터용 화면·조작
const isTouch = !PC && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
if (!PC && !isTouch && !saved.steer) S.steer = 'touch';
if (!PC && S.quality === 'ultra') S.quality = 'high';
if (!S.quality) S.quality = isTouch ? 'mid' : 'high';
const saveS = () => { try { localStorage.setItem('drive.settings', JSON.stringify(S)); } catch (e) { /* 저장 불가 */ } };

const game = $('game'), cv = $('c');
const Q0 = S.quality, Q = Q0 === 'ultra' ? 'high' : Q0, TRAF0 = S.traffic; // 화질·교통량은 페이지를 새로 열어야 바뀐다
const needReload = () => S.quality !== Q0 || S.traffic !== TRAF0 || S.dev !== DEV0;
setLow(Q === 'low');
let gfx;
try { gfx = new Gfx(cv, Q0); } catch (e) {
  $('loadTxt').textContent = '이 기기/브라우저에서 3D 그래픽(WebGL2)을 사용할 수 없습니다.';
  throw e;
}
const renderer = gfx.renderer, scene = gfx.scene;
setAniso(Math.min(renderer.capabilities.getMaxAnisotropy(), Q0 === 'ultra' ? 16 : Q === 'high' ? 8 : 4));

const camera = new THREE.PerspectiveCamera(50, 2, 0.05, 6500);

// ───────── 월드/차량 ─────────
$('loadTxt').textContent = '도시를 만드는 중…';
if (!CARS[S.car]) S.car = 'sedan';
if (!saved.setup && CARS[S.car].kind === '드리프트카') { S.setup = 'drift'; S.setAuto = true; } // 드리프트 전용차는 드리프트 세팅이 기본
if (S.color && !S.colors.sedan) S.colors.sedan = S.color;
const colorOf = id => S.colors[id] || CARS[id].color || '#e9e9e6';
const city = new World(scene, Q); let world = city;
const veh = new Vehicle(city);
const yawG = new THREE.Group(); scene.add(yawG);
const mirrors = new Mirrors(gfx, Q); const fx = new FX(scene, Q);
let car = null, cockpit = null;
function setCar(id) {
  if (car && car.id === id) { car.setPaint(colorOf(id)); return; }
  if (car) { gfx.removeDyn(car.root); yawG.remove(car.root, car.blob); cockpit.dispose(car.body.material); car.dispose(); }
  car = buildCar(id, colorOf(id), CARS[id].eye);
  car.root.traverse(o => o.layers.set(L_EXTERIOR)); yawG.add(car.root, car.blob);
  car.half = [car.D.W / 2 + 0.08, car.D.can ? Math.max(...car.D.can.map(q => q[3])) + 0.04 : 0.8, car.D.L / 2 + 0.08]; // 빗줄기가 들어오지 못하는 차 안
  cockpit = new Cockpit(car); car.root.add(cockpit.group);
  mirrors.setRearMaterial(cockpit.rearMirror); cockpit.setSideMirrors(mirrors.rtL.texture, mirrors.rtR.texture); cockpit.group.traverse(o => o.layers.set(L_COCKPIT));
  // 내 차와 운전석은 움직임 흐림·빗방울 굴절에서 빼고 그린다 (알파 0 표시)
  car.root.traverse(o => { if (o.material && !(o.material.defines && 'SELF' in o.material.defines)) { o.material.defines = { ...o.material.defines, SELF: '' }; o.material.needsUpdate = true; } });
  gfx.addDyn(car.root); applySpec(); cockpit.setExposure(gfx.P ? gfx.P.exp : 1, gfx.P ? gfx.P.night : 0); if (sound) voice();
}
const voice = () => { const C = CARS[S.car]; sound.setEngine(C.snd, C.redline, !!(car.D.open || car.D.cabrio)); };
const applySpec = () => veh.setCar(S.car, tuned(S.car, S.tune[S.car]));
let sound = null;
const NTRAF = { low: 35, normal: 70, high: 110 }[S.traffic] || 70;
const traffic = new Traffic(city, scene, NTRAF); gfx.addDyn(traffic.root);
sound = new Sound(); sound.on = S.sound;
setCar(S.car); voice();
// ───────── 무대 전환 (도시 ↔ 서킷), 시간대 ─────────
let track = null, rivals = null, timer = null; const ghost = new Ghost(scene);
function applyTime(key) {
  const az = world.isCity ? 0 : world.D.theme === 'coast' ? 62 : 25; gfx.aurora = !world.isCity && world.D.theme === 'snow';
  gfx.setTime(key, az); const P = gfx.P, n = P.night;
  U.uLampMap.value = world.lamp.tex; U.uLampXf.value = world.lamp.xf; world.setNight(n);
  if (world.isCity) world.grip = P.wet ? 0.76 : P.white ? 0.42 : 1; else { world.setWet(P.wet, P.white); world.blurLine(n > 0.5); }
  cockpit.setExposure(P.exp, n); sound.rain = P.drops || 0; fx.env(P, gfx.sunColor, world); wipe.on = !!P.drops || !!P.fall; wipe.amt = P.drops || 0;
}
const wipe = { on: false, amt: 0, a: 1.5, dir: -1, wait: 0 }; // 와이퍼
function clearRace() { if (rivals) { rivals.dispose(); rivals = null; gfx.dyn = gfx.dyn.filter(o => { let q = o; while (q.parent) q = q.parent; return q === scene; }); } ghost.set(null); timer = null; }
function useCity() {
  clearRace(); if (track) { track.dispose(); track = null; }
  city.root.visible = traffic.root.visible = true; world = veh.world = city; applyTime(S.time);
}
function useTrack(id) {
  clearRace(); const D = trackById(id);
  if (!track || track.D !== D) { if (track) track.dispose(); track = new Track(D, scene, Q); }
  city.root.visible = traffic.root.visible = false; world = veh.world = track; applyTime(S.trackTime === 'auto' ? D.time : S.trackTime);
}
const input = new Input(game);
const pad = PC ? new Pad(S.padMap) : null; game.classList.toggle('pcMode', PC);
input.pc = PC; input.pad = pad; if (PC) input.binds = S.binds = cleanBinds(S.binds);
input.sens = S.sens; input.mode = PC ? S.pcSteer : S.steer; input.pedals = PC ? 'touch' : S.pedals; input.manualMode = S.trans === 'manual';

// 주차 목표 표시
const target = new THREE.Group();
{
  const g = new THREE.PlaneGeometry(2.5, 5.0); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffa800, transparent: true, opacity: 0.28, depthWrite: false }));
  m.position.y = 0.02; target.add(m);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xffc400 }));
  cone.rotation.x = Math.PI; cone.position.y = 3.2; target.add(cone); target.userData.cone = cone;
  target.visible = false; scene.add(target);
}

// ───────── 상태 ─────────
const G = {
  state: 'menu', mode: 'free', view: 0, sig: 0, haz: false, belt: false, lights: false, horn: false,
  blinkT: 0, blinkOn: false, sigPeak: 0, chimeT: 0, engT: 0, rules: null, course: null, stall: null, t: 0, hudT: 0, gT: 0, nT: 0,
  ended: false, endT: 0, msgs: [], parkT: 0, startPos: null, circuit: false, trans: 'auto', cnt: 0, go: false, raceT: 0, place: 0, wrongT: 0, shake: 0, lapToast: 0, said: {}, failT: 0, sensT: 0, finishT: 0,
};
const proxy = { cx: 0, cz: 0, wvx: 0, wvz: 0, speed: 0 };

// ───────── 소리/음성/진동 ─────────
let koVoice = null;
const pickVoice = () => { try { const vs = speechSynthesis.getVoices(); koVoice = vs.find(v => /ko[-_]KR/i.test(v.lang)) || vs.find(v => /^ko/i.test(v.lang)) || null; } catch (e) { koVoice = null; } };
try { if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } } catch (e) { /* 음성 미지원 */ }
function say(text, interrupt = false) {
  if (!S.voice || !('speechSynthesis' in window)) return;
  try {
    if (interrupt) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; if (koVoice) u.voice = koVoice; u.rate = 1.05; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) { /* 음성 미지원 */ }
}
const buzz = ms => { if (pad && S.haptic) pad.rumble(ms); try { S.haptic && navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 무시 */ } };

// ───────── 토스트 ─────────
function toast(text, kind = 'info', ms = 2600) {
  const box = $('toasts'), d = document.createElement('div');
  d.className = 'toast ' + kind; d.textContent = text; box.prepend(d);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, ms);
}

// ───────── 버튼 ─────────
input.onButton = (name, down, el, arg) => {
  if (G.state !== 'play') { if (name === 'pause' && down && G.state === 'pause') resume(); return; }
  if (!down) { if (name === 'horn') G.horn = false; else if (name === 'drift' && G.circuit) veh.hand = false; return; }
  switch (name) {
    case 'sigL': if (PC && G.circuit) { if (veh.paddle) veh.paddleShift(-1); break; } G.sig = G.sig === -1 ? 0 : -1; G.sigPeak = 0; if (G.sig) G.blinkT = 0; break;
    case 'sigR': if (PC && G.circuit) { if (veh.paddle) veh.paddleShift(1); break; } G.sig = G.sig === 1 ? 0 : 1; G.sigPeak = 0; if (G.sig) G.blinkT = 0; break;
    case 'haz': G.haz = !G.haz; G.blinkT = 0; break;
    case 'horn': G.horn = true; break;
    case 'belt': G.belt = !G.belt; sound.play(sound.tockBuf, 1.2, 0.6); toast(G.belt ? '안전띠를 맸습니다' : '안전띠를 풀었습니다'); break;
    case 'light': G.lights = !G.lights; sound.tick(true); break;
    case 'engine': veh.toggleEngine(); break;
    case 'hand': if (G.circuit) { veh.hand = true; break; } veh.hand = !veh.hand; sound.play(sound.tickBuf, 1.0, 0.5); toast(veh.hand ? '주차 브레이크 체결' : '주차 브레이크 해제'); break;
    case 'drift': if (G.circuit) veh.hand = true; break;
    case 'padUp': if (!PC || veh.paddle) veh.paddleShift(1); break;
    case 'padDn': if (!PC || veh.paddle) veh.paddleShift(-1); break;
    case 'respawn': respawn(); break;
    case 'view': G.view = (G.view + 1) % 3; input.look = 0; applyView(); break;
    case 'full': fullScreen(); break;
    case 'cal': if (PC) break; if (input.calibrate()) toast('핸들 영점을 맞췄습니다'); else toast('기울기 센서 신호가 없습니다', 'warn'); break;
    case 'pause': pause(); break;
    case 'mute': S.sound = !S.sound; sound.setEnabled(S.sound); saveS(); break;
    case 'gear': if (G.trans === 'auto') { veh.shiftAuto(arg || el.dataset.g); } break;
    case 'gearD': if (G.trans === 'auto' && veh.sel === 'P' && veh.brake > 0.1) veh.shiftAuto('D'); break; // D 키는 오른쪽 핸들이기도 하다
    case 'mgear': if (G.trans === 'manual') { veh.shiftManual(Number(arg ?? el.dataset.g)); } break;
  }
};

// ───────── 레이아웃/시점 ─────────
function viewSetup() {
  const W = input.W, H = input.H, asp = W / H;
  gfx.setSize(W, H);
  const hf = G.view === 0 ? 92 : 80; G.fovK = 1;
  camera.fov = clamp(2 * Math.atan(Math.tan(hf / 2 * DEG) / asp) / DEG, PC && G.view === 0 ? 52 : PC ? 46 : 40, G.view === 0 ? 64 : 60);
  G.fov0 = camera.fov; camera.aspect = asp; camera.updateProjectionMatrix();
  const u = Math.min(H / 100, W / 190);
  game.style.setProperty('--u', u + 'px'); game.classList.toggle('narrow', W / u < 172); // 폭이 좁으면 코너 안내를 숨긴다
  const hu = Math.max(u * 0.72, Math.min(u, 4.1)); if (PC) { game.style.setProperty('--hu', hu + 'px'); game.style.setProperty('--mu', Math.max(u * 0.8, Math.min(u, 4.6)) + 'px'); }
  const mw = PC ? Math.min(40 * u, W * 0.17) : Math.min(46 * u, W * 0.2), mh = mw * 0.62;
  const my = PC ? 14 * hu : (input.mode === 'touch' ? 14 : 26) * u;
  mirrors.layout(W, H, [{ x: 1.5 * u, y: my, w: mw, h: mh }, { x: W - 1.5 * u - mw, y: my, w: mw, h: mh }]);
}
input.onResize = () => { viewSetup(); if (G.state === 'garage') garCam(); };
function applyView() {
  camera.layers.set(0); camera.layers.enable(L_NEAR); camera.layers.enable(L_FX); camera.layers.enable(6); gfx.hasPrev = false; sound.view = G.view;
  mirrors.showSide = !G.circuit;
  if (G.view === 0) { camera.layers.enable(L_COCKPIT); camera.near = 0.05; }
  else { camera.layers.enable(L_EXTERIOR); camera.near = 0.3; }
  game.classList.toggle('cockpitView', G.view === 0);
  viewSetup();
}

// ───────── 세션 ─────────
let seed = (Date.now() % 100000) | 0;
// 운전 보조와 서킷 세팅을 차에 넣는다. slide: 드리프트 세팅, aid: 앞쪽 길에 맞춰 핸들과 드리프트를 도와줌
function setupVeh() {
  const c = G.circuit; veh.assist = S.assist; veh.steerHelp = c; veh.slide = c && S.setup === 'drift'; veh.aid = c && S.assist > 0; veh.paddle = !!S.paddle && c && ['dct', 'seq'].includes(CARS[S.car].box);
}
function newSession(mode) {
  G.mode = mode; seed++; G.circuit = mode === 'lap' || mode === 'race'; sound.quiet();
  G.trans = CARS[S.car].G ? 'auto' : S.trans; setCar(S.car);
  setupVeh(); veh.draft = 0; applySpec();
  for (const [c, on] of [['circuit', G.circuit], ['paddle', veh.paddle], ['race', mode === 'race'], ['manual', G.trans === 'manual'], ['touchMode', input.mode === 'touch']]) game.classList.toggle(c, on);
  input.soft = PC && !G.circuit; G.hintT = PC ? 14 : 0; if (PC) pcKeys();
  if (G.circuit) return newCircuit(mode);
  if (world !== city || rivals) useCity(); else if (gfx.time !== S.time) applyTime(S.time);
  G.rules = new Rules(city, mode); G.course = null; G.stall = null; target.visible = false;
  G.rules.onFlag = onFlag; G.rules.onTurn = onTurn; G.rules.onZone = () => { toast('어린이 보호구역 — 시속 30km 이하로 줄이세요', 'warn', 3200); say('어린이 보호구역입니다. 시속 30킬로미터 이하로 줄이세요.', false); };
  Object.assign(G, { sig: 0, haz: false, belt: false, lights: false, horn: false, ended: false, endT: 0, t: 0, parkT: 0, said: {}, failT: 0, finishT: 0 });
  veh.trans = G.trans; input.manualMode = G.trans === 'manual'; G.lights = gfx.P.night > 0.5;
  let st;
  if (mode === 'park') {
    const cand = world.stalls.filter(s => s.row === 0 && s.k >= 18 && s.k <= 24 && !s.occ);
    const sl = G.stall = cand[seed % cand.length];
    const lot = world.lot;
    st = { x: sl.x - 15, z: lot.aisles[0], h: Math.PI / 2 };
    target.position.set(sl.x, 0, sl.z); target.visible = true;
  } else {
    const rd = pickStartRoad(world, seed);
    st = curbStart(world, rd, 22);
    if (mode === 'test') G.course = new Course(city, rd, seed);
  }
  G.startPos = st;
  veh.reset(st.x, st.z, st.h);
  if (G.trans === 'manual') { veh.mgear = 0; }
  traffic.spawnAll(st.x, st.z); city.peopled = false;
  G.view = 0; applyView();
  $('gearAuto').style.display = G.trans === 'auto' ? '' : 'none';
  $('gearMan').style.display = G.trans === 'manual' ? '' : 'none';
  $('pClutch').style.display = G.trans === 'manual' ? '' : 'none';
  viewSetup();
  $('scoreBox').style.display = mode === 'free' ? 'none' : '';
  $('navBox').style.display = mode === 'test' ? '' : 'none';
  $('warnCnt').textContent = '';
}

// ───────── 서킷 ─────────
const DUMMY = mode => ({ log: [], mode, moved: true, limit: 1e3, score: 100, failed: null, update() {}, flag() {} });
function newCircuit(mode) {
  useTrack(S.track); const L = track.L, T = track;
  T.setPlan(veh.S); T.lineObj.visible = !!S.line;
  G.rules = DUMMY(mode); G.course = null; G.stall = null; target.visible = false;
  Object.assign(G, { sig: 0, haz: false, belt: true, lights: gfx.P.night > 0.05, horn: false, ended: false, endT: 0, t: 0, said: {}, failT: 0, finishT: 0, go: false, cnt: 0, raceT: 0, raceEnd: null, wrongT: 0, goAt: 1e9, newBest: false });
  veh.trans = G.trans; input.manualMode = G.trans === 'manual'; G.laps = Number(S.laps) || 3;
  const nR = mode === 'race' ? (Q === 'low' ? 4 : 5) : 0, g = mode === 'race' ? T.grid[nR] : { s: L - 170, lat: T.lerpAt(T.line.lat, L - 170) };
  const p = T.point(g.s, g.lat); T.hint = p.i; T._x = NaN;
  G.startPos = { x: p.x, z: p.z, h: p.h }; veh.reset(p.x, p.z, p.h);
  veh.engineOn = true; veh.we = veh.S.idle / 9.55 + 1; veh.hand = false; veh.hold = mode === 'race'; if (G.trans === 'auto') veh.sel = 'D'; else veh.mgear = 0;
  const best = Records.ghost(T.D.id); timer = new LapTimer(T, best, mode === 'race'); timer.place(((g.s % L) + L) % L);
  timer.onLap = onLap; timer.onSector = onSector; timer.onStart = () => { toast('랩 측정 시작', 'info', 1500); ghostFrom(); };
  timer.onCut = () => toast('트랙 이탈 — 이번 랩은 기록에 남지 않습니다', 'warn', 2600);
  G.best = Records.get(T.D.id).top[0] || null; G.pb = Records.get(T.D.id).cars[S.car] || null;
  if (mode === 'lap') { G.go = true; ghostFrom(); } else { rivals = new Rivals(T, nR, S.level, veh, seed); for (const k in rivals.pools) for (const q in rivals.pools[k]) gfx.addDyn(rivals.pools[k][q].mesh); sound.prepare([...new Map(rivals.cars.map(c => [c.v.S.snd + c.v.S.redline, [c.v.S.snd, c.v.S.redline]])).values()]); }
  aidReset(); drift.reset(true); $('dft').className = '';
  T.setStartLamps(0); G.view = 0; G.snapCam = true; applyView();
  $('gearAuto').style.display = G.trans === 'auto' ? '' : 'none'; $('gearMan').style.display = G.trans === 'manual' ? '' : 'none'; $('pClutch').style.display = G.trans === 'manual' ? '' : 'none';
  $('scoreBox').style.display = $('navBox').style.display = 'none'; $('warnCnt').textContent = ''; for (const k of [0, 1, 2]) { $('sec' + k).textContent = '–'; $('sec' + k).className = ''; }
  { const m = mapBase(track); mapB = m.canvas; mapF = m.f; }; viewSetup();
}
const ghostFrom = () => { const g = timer && timer.best; ghost.set(S.ghost && g ? g : null); };
function onSector(k, t, d, cum) {
  const e = $('sec' + k); if (k === 0) for (const j of [1, 2]) { $('sec' + j).textContent = '–'; $('sec' + j).className = ''; }
  e.textContent = t.toFixed(2); e.className = d == null ? '' : d <= 0 ? 'good' : 'slow';
  if (k < 2 && cum != null) flash(fmtD(cum), cum <= 0 ? 'good' : 'slow');
}
let flashT = 0; function flash(txt, cls) { const e = $('flash'); e.textContent = txt; e.className = 'on ' + cls; clearTimeout(flashT); flashT = setTimeout(() => { e.className = ''; }, 2200); }
function onLap(lap) {
  const id = track.D.id, old = G.best ? G.best.t : null;
  if (lap.valid) {
    const r = Records.add(id, S.car, lap.t, lap.sec, gfx.P.white ? 2 : gfx.P.wet > 0 ? 1 : 0, veh.S.pi); G.best = Records.get(id).top[0]; G.pb = Records.get(id).cars[S.car];
    if (!r.saved && !G.said.nosave) { G.said.nosave = 1; toast('이 브라우저에서는 기록을 저장할 수 없습니다 (화면을 닫으면 사라짐)', 'warn', 4000); }
    if (r.track) { const g = { car: S.car, t: lap.t, sec: lap.sec, tp: lap.tp, p: lap.p }; Records.saveGhost(id, g); timer.best = g; ghostFrom(); G.newBest = true; flash(fmt(lap.t), 'best'); toast(old ? `서킷 신기록! ${fmtD(lap.t - old)}` : '첫 기록이 저장되었습니다', 'good', 3600); sound.dingdong(); say(old ? '신기록입니다.' : '기록이 저장되었습니다.'); }
    else { flash(fmt(lap.t), 'slow'); toast(r.car ? `${CARS[S.car].name} 최고 기록!` : `최고 기록과 ${fmtD(lap.t - G.best.t)}`, r.car ? 'good' : 'info', 3000); }
  } else { flash(fmt(lap.t), 'bad'); toast('무효 랩 (트랙 이탈)', 'warn', 2400); }
  if (G.mode === 'race') { if (timer.lap > G.laps) finishRace(); else if (timer.lap === G.laps) { toast('마지막 랩!', 'info', 2600); say('마지막 랩입니다.'); } }
}
const racePos = () => { const me = (timer.lap - 1) * track.L + timer.prog; return 1 + rivals.cars.filter(c => c.prog > me).length; };
function finishRace() {
  if (G.raceEnd) return; const pos = racePos(); G.raceEnd = { pos, t: timer.laps.reduce((a, l) => a + l.t, 0) }; Records.win(track.D.id, pos);
  G.endT = G.t + 2.2; say(pos === 1 ? '우승입니다! 축하합니다.' : `${pos}위로 완주했습니다.`, true); toast(pos === 1 ? '🏁 우승!' : `🏁 ${pos}위 완주`, pos <= 3 ? 'good' : 'info', 3000);
}
function endCircuit() { // 결과 화면
  if (G.ended) return; G.ended = true; G.state = 'result'; G.horn = false;
  const race = G.raceEnd, sb = timer.sb, ul = $('resList'); ul.innerHTML = '';
  $('resTitle').textContent = race ? (race.pos === 1 ? '우승!' : `${race.pos}위`) : '타임어택 결과'; $('resTitle').className = race && race.pos > 3 ? '' : 'pass';
  $('resSub').textContent = `${track.D.name} · ${CARS[S.car].name}` + (race ? ` · 총 ${fmt(race.t)}` : '') + ` · 서킷 최고 ${G.best ? fmt(G.best.t) : '없음'}`;
  const row = (a, b, c) => { const li = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; if (c) y.className = c; li.append(x, y); ul.append(li); };
  if (!timer.laps.length) row('완주한 랩이 없습니다', '');
  if (drift.best) row('드리프트 점수 (한 번 최고)', `${Math.round(drift.sum).toLocaleString()} (${Math.round(drift.best).toLocaleString()})`, 'plain');
  for (const l of timer.laps) row(`${l.n}랩  (${l.sec.map(x => x.toFixed(2)).join(' / ')})`, fmt(l.t) + (l.valid ? '' : ' 무효'), l === sb ? 'good' : l.valid ? 'plain' : '');
  show('resultM');
}
function respawn() {
  if (!G.circuit || !G.go) return; const p = track.project(veh.x, veh.z, {}), s = p.s, q = track.point(s, track.lerpAt(track.line.lat, s)); veh.reset(q.x, q.z, q.h); veh.engineOn = true; veh.we = veh.S.idle / 9.55 + 1; veh.hand = false; if (G.trans === 'auto') { veh.sel = 'D'; veh.roll2(clamp(track.lerpAt(track.plan.v, s) * 0.6, 6, 17)); } // 그 자리에 맞는 속도로 바로 이어 달린다
  aidReset(); drift.reset(); timer.resync(s); if (timer.running && timer.valid) { timer.valid = false; toast('트랙 복귀 — 이번 랩은 기록에 남지 않습니다', 'warn'); } G.snapCam = true; gfx.hasPrev = false;
}
// 미니맵 (바탕은 한 번만 그림)
let mapB = null, mapF = null;
function drawMap() {
  const cvm = $('map'), g = cvm.getContext('2d'); g.clearRect(0, 0, 200, 150); g.drawImage(mapB, 0, 0); const dot = (x, z, r, col) => { const p = mapF(x, z); g.fillStyle = '#000'; g.beginPath(); g.arc(p[0], p[1], r + 1.5, 0, 6.3); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 6.3); g.fill(); };
  if (rivals) for (const c of rivals.cars) dot(c.x, c.z, 4, '#ffb21e'); if (ghost.mesh && ghost.mesh.visible) dot(ghost.mesh.position.x, ghost.mesh.position.z, 3.5, '#5fd0ff'); dot(veh.x, veh.z, 5.5, '#2f8bff');
}

function onFlag(item) {
  const free = G.mode === 'free';
  toast(item.name + (item.fail ? (free ? '' : ' — 실격') : free ? '' : `  −${item.pts}점`), item.fail ? 'bad' : 'warn', 3200);
  if (item.fail && !free) { sound.buzzer(); say(item.name + '. 실격입니다.', true); G.failT = G.t + 2.2; }
  else { sound.chime(330, 0.25); if (!free) say(item.name, false); }
  if (free) $('warnCnt').textContent = `위반 ${G.rules.log.length}`;
}
function onTurn(nd, din, dout) {
  if (!G.course || G.ended) return;
  const r = G.course.passed(nd, din, dout);
  if (r === 'off' || r === 'over') { G.rules.flag('route', 5); say('경로를 이탈했습니다. 경로를 다시 안내합니다.'); }
}

// ───────── 시작/일시정지/종료 ─────────
async function startMode(mode) {
  // 미리보기 안: 움직임 센서를 아직 허용하지 않았으면 먼저 물어본다 (허용하면 페이지가 새로 열린다)
  if (input.mode === 'tilt' && isTouch && Access.api && (Access.state === 'prompt' || Access.state === 'denied') && !G.asked) { G.asked = true; await askMotion(); }
  // 사용자 제스처 안: 센서 권한, 소리, 전체화면
  const sensP = input.mode === 'tilt' ? input.enableSensors() : Promise.resolve(false);
  sound.init();
  say(mode === 'race' ? '레이스를 시작합니다.' : mode === 'lap' ? '타임어택을 시작합니다.' : mode === 'test' ? '도로주행 시험을 시작합니다.' : mode === 'park' ? '주차 연습을 시작합니다.' : '자유 주행을 시작합니다.', true);
  if (S.full && isTouch && document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
  }
  requestWake();
  if (mode === 'lap' || mode === 'race') { $('loadTxt').textContent = trackById(S.track).name + ' 준비 중…'; show('loading'); await new Promise(r => setTimeout(r, 40)); }
  newSession(mode);
  show(null);
  if (input.mode === 'tilt') { calibFrom = false; G.state = 'calib'; show('calib'); G.sensT = performance.now(); G.sensDenied = false; }
  else G.state = 'play';
  last = performance.now(); gfx.resetDyn(); gfx.hasPrev = false; fx.clear();
  const ok = await sensP;
  if (!ok) G.sensDenied = true;
}
let wake = null;
async function requestWake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* 무시 */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (G.state === 'play' || G.state === 'calib') requestWake(); } else if (G.state === 'play') pause(); });

let cur = 'loading';
function show(id) {
  cur = id; guardBack();
  for (const m of document.querySelectorAll('.screen')) m.classList.toggle('on', m.id === id);
  game.classList.toggle('inMenu', !!id && id !== 'calib');
}
// 휴대폰 뒤로가기: 게임을 닫지 않고 한 화면 앞으로 돌아간다. 처음 화면에서만 게임을 나간다
function guardBack() { if (cur === 'menu' || cur === 'loading') return; try { if (!(history.state && history.state.drive)) history.pushState({ drive: 1 }, ''); } catch (e) { /* 기록을 못 쓰는 화면 */ } }
function goBack() {
  if (cur === 'setM') setClose(false);
  else if (cur === 'garM') { if (G.garIn) garView(false); else garClose(); }
  else if (cur === 'recM') { if (recFrom === 'trackM') fillTracks(); show(recFrom); }
  else if (cur === 'pauseM') resume();
  else if (cur === 'calib' && calibFrom) { G.state = 'pause'; show('pauseM'); }
  else if (cur === 'helpM') show(helpFrom);
  else if (cur === 'padM') padClose();
  else if (cur === 'keyM') { keyWait = null; fillKeys(); fillKeysRow(); show('setM'); }
  else if (cur === null) pause();
  else if (cur !== 'menu' && cur !== 'loading') goMenu();
}
addEventListener('popstate', () => { if (history.state && history.state.drive) return; if (cur === 'menu') history.back(); else { goBack(); guardBack(); } });
addEventListener('keydown', e => { if (e.code === 'Escape' && !keyWait && ['keyM', 'setM', 'helpM', 'recM', 'trackM', 'garM', 'padM'].includes(cur)) { e.stopImmediatePropagation(); goBack(); } }, true);
function goMenu() {
  if (needReload()) { location.reload(); return; }
  if (world !== city) useCity(); G.circuit = false; game.classList.remove('circuit', 'race', 'paddle'); G.state = 'menu'; show('menu'); sound.setEnabled(false); setTimeout(() => sound.setEnabled(S.sound), 50); veh.stopEngine(); veh.starting = 0;
}
function pause() { if (G.state !== 'play') return; G.state = 'pause'; show('pauseM'); G.horn = false; }
function resume() { show(null); G.state = 'play'; last = performance.now(); }

function endSession(title, sub, pass) {
  if (G.ended || G.circuit) return; G.ended = true; G.state = 'result';
  const R = G.rules;
  $('resTitle').textContent = title; $('resTitle').className = pass ? 'pass' : 'fail';
  $('resSub').textContent = sub;
  const ul = $('resList'); ul.innerHTML = '';
  if (!R.log.length) { const li = document.createElement('li'); li.textContent = '위반 사항 없음 👍'; ul.appendChild(li); }
  for (const it of R.log) { const li = document.createElement('li'); li.innerHTML = `<span>${it.name}</span><b>${it.fail ? '실격' : G.mode === 'free' ? '' : '−' + it.pts}</b>`; ul.appendChild(li); }
  show('resultM');
  if (pass) sound.dingdong(); else sound.buzzer();
}

// ───────── 신호등/깜빡이 ─────────
function updateBlink(dt) {
  const active = G.sig !== 0 || G.haz;
  if (!active) { if (G.blinkOn) { G.blinkOn = false; sound.tick(false); } G.blinkT = 0; return; }
  G.blinkT += dt;
  const on = (G.blinkT % 0.7) < 0.37;
  if (on !== G.blinkOn) { G.blinkOn = on; sound.tick(on); }
  // 핸들이 크게 돌았다가 돌아오면 자동 해제
  if (G.sig !== 0) {
    const s = input.steer * G.sig;
    G.sigPeak = Math.max(G.sigPeak, s);
    if (G.sigPeak > 110 && s < 25) { G.sig = 0; G.sigPeak = 0; }
  }
}

// ───────── 시작 안내 ─────────
function guideText() {
  if (G.circuit) return G.wrongT > 0.8 ? '역주행입니다 — 차를 돌리세요' : G.mode === 'race' && !G.go ? '신호등이 꺼지면 출발!' : timer && !timer.running && G.go ? (veh.slide ? '드리프트 세팅 — 가속을 누른 채 코너에서 핸들을 크게 꺾으세요' : S.brakeHelp && G.t < 5 ? '가속을 계속 누르고 핸들만 돌리세요 — 브레이크는 알아서 밟습니다' : '출발선을 지나면 랩타임 측정이 시작됩니다') : '';
  if (G.mode !== 'park' && G.rules.moved) return '';
  if (G.mode === 'park' && G.rules.moved) return '';
  if (PC) {
    const k = n => !pad.used && S.binds[n] ? bindTxt(n) : KEYS[n][pad.used ? 1 : 0], m = input.mode === 'mouse' && !pad.used, brk = m ? '오른쪽 버튼' : k('brake'), gas = m ? '왼쪽 버튼' : k('gas');
    if (!G.belt) return `① 안전띠를 매세요  [${k('belt')}]`;
    if (!veh.engineOn) return G.trans === 'auto' ? `② 브레이크 [${brk}] 를 누른 채 시동 [${k('engine')}]` : `② 클러치 [${k('clutch')}] 를 누른 채 시동 [${k('engine')}]`;
    if (G.trans === 'auto' && veh.sel !== 'D') return `③ 브레이크 [${brk}] 를 누른 채 기어 D [${k('drive')}]`;
    if (G.trans === 'manual' && veh.mgear !== 1) return `③ 클러치 [${k('clutch')}] 를 누른 채 1단 [${k('first')}]`;
    if (veh.hand) return `④ 주차 브레이크 해제  [${k('hand')}]`;
    if (G.mode === 'test' && G.sig !== -1) return `⑤ 왼쪽 방향지시등을 켜고 출발하세요  [${k('sigL')}]`;
    if (G.mode === 'park') return '⑤ 노란색 구획에 주차하세요 (후진 주차 권장)';
    return G.trans === 'auto' ? `⑥ 가속 [${gas}] 으로 천천히 출발` : `⑥ 클러치를 천천히 떼면서 가속 [${gas}]`;
  }
  if (!G.belt) return '① 안전띠를 매세요 (안전띠 버튼)';
  if (!veh.engineOn) return G.trans === 'auto' ? '② 브레이크를 밟은 채 시동 버튼을 누르세요' : '② 클러치를 끝까지 밟고 시동 버튼을 누르세요';
  if (G.trans === 'auto' && veh.sel !== 'D') return '③ 브레이크를 밟고 기어를 D(주행)로 바꾸세요';
  if (G.trans === 'manual' && veh.mgear !== 1) return '③ 클러치를 밟고 1단을 넣으세요';
  if (veh.hand) return '④ 주차 브레이크를 해제하세요';
  if (G.mode === 'test' && G.sig !== -1) return '⑤ 왼쪽 방향지시등을 켜고 출발하세요';
  if (G.mode === 'park') return '⑤ 노란색 구획에 주차하세요 (후진 주차 권장)';
  return G.trans === 'auto' ? '⑥ 브레이크를 떼고 가속 페달로 천천히 출발' : '⑥ 클러치를 천천히 떼면서 가속 페달을 살짝';
}

// ───────── 내비 ─────────
function navInfo() {
  const C = G.course; if (!C) return null;
  const leg = C.next();
  const c = veh.centerPos({});
  if (!leg) {
    const [dx, dz] = C.dest, d = Math.hypot(dx - c.x, dz - c.z);
    return { turn: 'dest', text: '목적지', dist: d, final: true };
  }
  const A = G.rules.appr;
  let d = (A && A.nd === leg.nd && A.dist !== undefined) ? A.dist : Math.max(0, Math.hypot(leg.nd.x - c.x, leg.nd.z - c.z) - STOP);
  return { turn: leg.turn, text: TURN_KO[leg.turn], dist: Math.max(0, d), leg };
}
function navVoice(ni) {
  if (!ni || !G.course) return;
  const C = G.course, k = C.idx, sd = G.said;
  if (ni.final) { if (!sd['fin' + k]) { sd['fin' + k] = 1; say('목적지 부근입니다. 우측 가장자리에 정차한 뒤 기어를 P로 놓으세요.'); } return; }
  if (ni.turn === 's') { if (ni.dist < 110 && !sd['s' + k]) { sd['s' + k] = 1; say('다음 교차로에서 직진입니다.'); } return; }
  if (ni.dist < 170 && ni.dist > 70 && !sd['a' + k]) { sd['a' + k] = 1; say(`${Math.round(ni.dist / 10) * 10}미터 앞에서 ${ni.text}입니다.`); }
  if (ni.dist < 45 && !sd['b' + k]) { sd['b' + k] = 1; sd['a' + k] = 1; say(`잠시 후 ${ni.text}입니다.`); }
}

// ───────── 차량 이벤트 (소리·진동·안내) ─────────
function vehEvents() {
  for (const e of veh.events) {
    switch (e.type) {
      case 'msg': toast(e.text, 'info', 2400); break;
      case 'engineon': G.engT = G.t; break;
      case 'stall': toast('시동이 꺼졌습니다 (엔진 꺼짐)', 'warn'); G.rules.flag('stall', 3); buzz(80); break;
      case 'shift': sound.play(sound.tockBuf, 0.7, 0.7); break;
      case 'dct': sound.dctShift(e.d, veh.throttle); break;
      case 'grind': sound.grind(); buzz(60); break;
      case 'crash': if (e.x != null) fx.burst(e.x, veh.y, e.z, e.imp, veh.vx * Math.sin(veh.h), veh.vx * Math.cos(veh.h)); sound.crash(e.imp); buzz(Math.min(300, 60 + e.imp * 40)); G.shake = Math.min(1, G.shake + e.imp * 0.08); if (e.imp > 1.2) G.rules.flag('crash'); break;
      case 'curb': sound.curb(e.v); buzz(40); if (G.mode !== 'park' || e.v > 1) G.rules.flag('curb', 4); break;
    }
  }
  veh.events.length = 0;
}
// 손에 전해지는 진동: 연석, 코스 밖, ABS, 큰 미끄러짐 (진동을 지원하는 휴대폰만)
let feelT = 0;
function feel(dt) {
  feelT -= dt; if (feelT > 0 || !S.haptic) return; const v = Math.abs(veh.vx); let ms = 0; if (v > 3) { let k = 0; for (const q of veh.surf) k += q.id === 1 ? 1 : q.loose ? 1.4 : 0; if (k) ms = 8 + k * 5; else if (veh.absOn && veh.brake > 0.3) ms = 9; else if (veh.skid > 0.75) ms = 7; }
  if (ms) { buzz(ms); feelT = veh.absOn ? 0.09 : clamp(3 / v, 0.07, 0.2); } else feelT = 0.03;
}
// 옆으로 지나가는 차의 바람 소리 (도심)
function passBy(c, fx, fz) {
  let bd = 16, b = null; for (const q of traffic.cars) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < bd) { bd = d; b = q; } } if (!b) return sound.passing(99, 0, 0);
  const rx = Math.sin(b.h) * b.v - proxy.wvx, rz = Math.cos(b.h) * b.v - proxy.wvz; sound.passing(bd, -((b.x - c.x) * fz - (b.z - c.z) * fx) / Math.max(bd, 1), Math.hypot(rx, rz));
}
// ───────── 서킷 진행 ─────────
const pj = {}, me = {};
const AID = { hint: -1 }, BRK = { on: false, b: 0, v: 0 }, drift = new DriftScore(); // 핸들·제동 도우미의 기억 (BRK.v: 도우미가 밟는 양), 드리프트 점수
const brkOff = () => { BRK.on = false; BRK.b = BRK.l = BRK.f = BRK.v = 0; }, aidReset = () => { brkOff(); AID.hint = -1; AID.g = AID.e = AID.n = 0; };
function driftHud(dt) {
  const d = drift, e = $('dft'), on = d.on && d.pts > 40; if (on) { $('dftA').textContent = Math.round(d.ang) + '°'; $('dftP').textContent = Math.round(d.pts).toLocaleString(); }
  const end = d.step(dt, veh); if (end > 0) { $('dftP').textContent = '+' + end.toLocaleString(); G.dftT = 1.6; } else if (end < 0) { $('dftP').textContent = '이탈'; G.dftT = 1.2; } G.dftT = on ? 0 : Math.max(0, (G.dftT || 0) - dt); if (end) G.dftC = end > 0 ? ' end' : ' bad';
  const c = on ? 'on' : G.dftT > 0 ? 'on' + G.dftC : ''; if (e.className !== c) e.className = c;
}
function lapStep(h) { track.project(veh.x, veh.z, pj); if (!G.raceEnd) timer.step(h, pj.s, veh.vx, veh.offCount >= 4, veh); }
function circuitPre(dt) {
  if (G.raceEnd) { veh.throttle = 0; veh.brake = Math.max(veh.brake, 0.25); }
  if (G.mode !== 'race' || G.go) { if (G.go && G.mode === 'race') G.raceT += dt; return; }
  G.cnt += dt; const n = Math.min(5, Math.floor((G.cnt - 1.2) / 0.85) + 1);
  if (G.cnt > 1.2 && n !== G.lampN) { G.lampN = n; track.setStartLamps(n); if (n > 0) sound.chime(440, 0.3); if (n === 5) G.goAt = G.cnt + 1.3 + Math.random() * 1.2; }
  if (G.cnt >= G.goAt) { G.go = true; G.lampN = -1; track.setStartLamps(0); veh.hold = false; if (G.trans === 'manual' && !veh.mgear) toast('클러치를 밟고 1단!', 'warn'); timer.go(); sound.chime(880, 0.45); flash('출발!', 'good'); buzz(120); }
}
function circuitPost(dt) {
  const T = track; T.project(veh.x, veh.z, pj); const c = veh.centerPos({});
  if (rivals) {
    rivals.render(); for (const hit of rivals.hits) if (!hit.far && hit.imp > 0.5) { fx.burst((veh.x + hit.car.x) / 2, veh.y, (veh.z + hit.car.z) / 2, hit.imp * 0.6, veh.vx * Math.sin(veh.h), veh.vx * Math.cos(veh.h)); sound.crash(hit.imp); buzz(Math.min(200, 40 + hit.imp * 30)); G.shake = Math.min(1, G.shake + hit.imp * 0.06); } rivals.hits.length = 0;
    if (!G.raceEnd) G.place = racePos();
  }
  ghost.update(timer.t, timer.running && !!S.ghost, c); vehEvents(); driftHud(dt); updateBlink(dt); sound.update(veh, dt, G.horn); if (rivals) sound.others(veh, rivals.cars); feel(dt);
  const wrong = Math.cos(wrap(veh.h - pj.h)) < -0.2 && veh.vx > 3; G.wrongT = wrong ? G.wrongT + dt : 0;
  if (G.raceEnd && G.t > G.endT) endCircuit();
}

// ───────── 프레임 ─────────
let last = performance.now(), acc = 0, frameN = 0;
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), qq = new THREE.Quaternion();
const chase = new THREE.Vector3(), chaseL = new THREE.Vector3();

function step(dt) {
  if (G.hintT > 0) G.hintT -= dt;
  G.t += dt; input.lock = veh.steerLock();
  input.update(dt, veh.kmh);
  veh.steerDeg = input.steer; veh.throttle = input.thr; veh.brake = input.brk;
  veh.clutch = G.trans === 'manual' ? input.clu : 0;
  if (G.circuit) circuitPre(dt);
  input.autoGas = !PC && S.pedals === 'auto' && G.circuit && G.go && !G.raceEnd;
  const h = 1 / 120; acc += dt; let n = 0;
  if (G.circuit) { track.project(veh.x, veh.z, pj); Object.assign(me, { s: pj.s, lat: pj.lat, v: Math.max(0, veh.vx * Math.cos(veh.h - pj.h)), len: veh.S.half.l * 2, wid: veh.S.half.w * 2 }); AID.cars = rivals ? rivals.cars : null; if (S.brakeHelp && G.go && !G.raceEnd && track.plan && Math.cos(wrap(veh.h - pj.h)) > 0.3) BRK.v = brakeAid(track, veh, pj.s, BRK, dt, AID, AID.cars, pj.lat); else brkOff(); }
  while (acc >= h && n < 10) { if (veh.aid) driftAid(track, veh, AID); if (G.circuit) lineAid(track, veh, AID, h); veh.step(h); if (rivals) rivals.step(h, G.go, me); acc -= h; n++; if (G.circuit && G.go) lapStep(h); }
  if (n >= 10) acc = 0;
  if (world.isCity) { const c = G.carAt || (G.carAt = {}), H = veh.S.half, sn = Math.sin(veh.h), cs = Math.cos(veh.h); veh.centerPos(c); c.off = false; for (const a of [H.l, -H.l]) for (const b of [H.w, -H.w]) if (world.surface(c.x + sn * a + cs * b, c.z + cs * a - sn * b) === 1) c.off = true; world.update(dt, camera.position, c); }
  if (G.circuit) return circuitPost(dt);
  // AI 교통
  const c = veh.centerPos({}), fx = Math.sin(veh.h), fz = Math.cos(veh.h), lx = Math.cos(veh.h), lz = -Math.sin(veh.h);
  proxy.cx = c.x; proxy.cz = c.z; proxy.wvx = veh.vx * fx + veh.vy * lx; proxy.wvz = veh.vx * fz + veh.vy * lz; proxy.speed = Math.abs(veh.vx);
  traffic.update(dt, proxy);
  for (const hit of traffic.collide(veh)) { sound.crash(hit.imp + 2); buzz(200); G.rules.flag('crash'); }
  for (const e of traffic.events) if (e.type === 'honk') sound.otherHorn(Math.hypot(e.x - c.x, e.z - c.z));
  traffic.events.length = 0;
  vehEvents();
  updateBlink(dt);
  G.rules.update(dt, veh, { sig: G.haz ? 0 : G.sig, belt: G.belt });
  // 안전띠 경고음
  if (veh.engineOn && !G.belt) {
    const moving = Math.abs(veh.kmh) > 9, early = G.t - G.engT < 6;
    if ((moving || early) && G.t > G.chimeT) { sound.chime(1046, 0.22); G.chimeT = G.t + (moving ? 0.9 : 1.3); }
  }
  sound.update(veh, dt, G.horn); passBy(c, fx, fz); feel(dt);
  // 모드별 판정
  if (G.mode === 'test' && !G.ended) {
    if (G.rules.failed && G.t > G.failT) endSession('불합격', `실격: ${G.rules.failed.name}`, false);
    const C = G.course;
    if (C && C.idx >= C.legs.length && G.rules.road === C.finalRoad) {
      const [dx, dz] = C.dest, d = Math.hypot(dx - c.x, dz - c.z);
      const parked = Math.abs(veh.vx) < 0.1 && (veh.trans === 'auto' ? veh.sel === 'P' : veh.hand) && G.rules.lane === 1;
      if (d < 40 && parked) { G.finishT += dt; if (G.finishT > 0.6) finishTest(); } else G.finishT = 0;
    }
  } else if (G.mode === 'park' && !G.ended) {
    G.parkT += dt;
    if (G.rules.failed) { if (G.t > G.failT) endSession('주차 실패', `원인: ${G.rules.failed.name}`, false); }
    else if (G.parkT > 240) { G.rules.flag('timeout'); }
    else {
      const pc = parkCheck(veh, G.stall);
      G.park = pc;
      const stopped = Math.abs(veh.vx) < 0.05 && (veh.trans === 'auto' ? veh.sel === 'P' || veh.hand : veh.hand);
      if (pc.inside && pc.aligned && stopped) {
        const sc = G.rules.score, tm = G.parkT;
        G.rules.score = sc;
        endSession('주차 성공!', `${tm.toFixed(1)}초 · 각도 오차 ${pc.angle.toFixed(1)}° · 점수 ${sc}`, true);
        say('주차 성공입니다.');
      }
    }
  }
}
function finishTest() {
  const R = G.rules, pass = R.score >= 70 && !R.failed;
  endSession(pass ? '합격' : '불합격', `점수 ${R.score}점 (70점 이상 합격)`, pass);
  say(pass ? `합격입니다. 점수는 ${R.score}점입니다.` : `불합격입니다. 점수는 ${R.score}점입니다.`, true);
}

function placeCar(dt) {
  const c = veh.centerPos({});
  yawG.position.set(c.x, 0, c.z);
  yawG.rotation.set(0, veh.h, 0);
  const r = car.root;
  r.position.y = veh.y; r.rotation.set(veh.pitch + veh.sp, 0, veh.roll + veh.sr, 'YXZ');
  car.blob.position.y = Math.min(...veh.wheelH) + 0.016; car.blob.rotation.set(veh.sp, 0, veh.sr, 'YXZ');
  for (let i = 0; i < 4; i++) { const w = car.wheels[i]; w.pivot.position.y = w.y0 + clamp(veh.sus[i], -0.09, 0.07); if (i < 2) w.pivot.rotation.y = i ? veh.dR : veh.dL; w.mesh.rotation.x = veh.rot[i]; }
  const bl = G.blinkOn, lOn = bl && (G.haz || G.sig === -1), rOn = bl && (G.haz || G.sig === 1);
  car.uLamp.value.set(veh.brake > 0.05 ? 5 : G.lights ? 1.1 : 0, lOn ? 6 : 0, rOn ? 6 : 0, G.lights ? 7 : 0.25);
  car.spin(veh.w); G.whl = damp(G.whl || 0, veh.dft > 0 ? veh.dft : 0, 12, dt); cockpit.update(veh, G.state === 'garage' ? 0 : G.whl > 0.01 ? lerp(input.steer, G.wd = damp(G.wd ?? input.steer, -veh.delta * veh.S.ratio / DEG, 16, dt), Math.min(1, G.whl)) : (G.wd = input.steer), dt); // 드리프트 중에는 앞바퀴를 따라 핸들이 저절로 풀린다 (카운터 스티어)
  yawG.updateMatrixWorld(true);
  // 전조등 불빛
  U.uHeadOn.value = G.lights ? 1 : 0;
  if (G.lights) { U.uHeadPos.value.set(0, 0.62, car.D.L / 2 - 0.3).applyMatrix4(r.matrixWorld); U.uHeadDir.value.set(0, -0.045, 1).normalize().transformDirection(r.matrixWorld); U.uHeadCol.value.setRGB(1, 0.95, 0.86).multiplyScalar(U.uNight.value > 0.5 ? 1 : 0.35); }
}

function placeCamera(dt) {
  const c = yawG.position, h = veh.h, fx = Math.sin(h), fz = Math.cos(h);
  camera.up.set(0, 1, 0); const circ = !world.isCity, sp = veh.sp, sr = veh.sr, dl = G.dl = damp(G.dl || 0, veh.dft > 0 && veh.vx > 1 ? veh.dft * clamp(Math.atan2(veh.vy, veh.vx), -0.95, 0.95) : 0, 5, dt); // dl: 드리프트 중 차가 실제로 나아가는 쪽
  if (G.view === 0) {
    tmpV.copy(cockpit.eye); car.root.localToWorld(tmpV); camera.position.copy(tmpV);
    const look = input.look * DEG + clamp(-input.steer / 470, -1, 1) * 0.12 * clamp(1 - Math.abs(veh.kmh) / 60, 0, 1) * (circ ? 0 : 1) + (circ ? clamp(veh.r * 0.16, -0.12, 0.12) * (1 - veh.dft) + dl * 0.56 : 0);
    eul.set(-0.08 - veh.pitch * 0.5 - sp, h + Math.PI + look, -veh.roll * 0.5 - sr * 0.8, 'YXZ');
    camera.quaternion.setFromEuler(eul);
  } else if (G.view === 1) {
    const yaw = h + input.look * DEG + dl * 0.8, gx = Math.sin(h + dl * 0.8), gz = Math.cos(h + dl * 0.8);
    const dist = (circ ? 5.9 : 6.6) + Math.min(1.2, Math.abs(veh.vx) * 0.014) + Math.abs(dl) * 2.2, hgt = (circ ? 1.85 : 2.3) + Math.abs(dl) * 0.5;
    tmpV.set(c.x - Math.sin(yaw) * dist, hgt + veh.y + (circ ? Math.max(0, -Math.tan(-sp) * dist * 0.5) : 0), c.z - Math.cos(yaw) * dist);
    if (chase.lengthSq() === 0 || G.snapCam) { chase.copy(tmpV); G.snapCam = false; }
    // 위치는 차와 함께 움직이고 방향만 부드럽게 따라간다 (고속에서 멀어지지 않게)
    chase.x += (veh.vx * fx + veh.vy * fz) * dt; chase.z += (veh.vx * fz - veh.vy * fx) * dt;
    chase.x = damp(chase.x, tmpV.x, 7, dt); chase.y = damp(chase.y, tmpV.y, 9, dt); chase.z = damp(chase.z, tmpV.z, 7, dt);
    camera.position.copy(chase);
    chaseL.set(c.x + gx * 2.5, 0.95 + veh.y - Math.tan(sp) * 2.5, c.z + gz * 2.5);
    camera.lookAt(chaseL);
  } else {
    const hgt = 19;
    camera.position.set(c.x - fx * 3.5, hgt + veh.y, c.z - fz * 3.5);
    camera.up.set(fx, 0, fz);
    camera.lookAt(c.x + fx * 1.5, veh.y, c.z + fz * 1.5);
  }
  // 속도감: 시야각·흔들림·가장자리 흐림
  const v = Math.abs(veh.vx), k = clamp((v - 22) / 60, 0, 1), sh = (k * 0.0022 + (veh.bump || 0) * clamp(v / 25, 0, 1) * 0.0035 + G.shake * 0.02) * (G.view === 2 || G.state !== 'play' ? 0 : 1); G.shake = Math.max(0, G.shake - dt * 2.4);
  if (sh > 1e-5) { camera.rotateX((Math.random() - 0.5) * sh * 2); camera.rotateZ((Math.random() - 0.5) * sh); }
  const f = G.fov0 * (1 + (G.view === 2 ? 0 : k * 0.13)); if (Math.abs(f - camera.fov) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); }
  gfx.blur = Q === 'low' || G.view === 2 || !S.mblur || G.state !== 'play' ? 0 : clamp(v / 16, 0, 1) * 0.9;
  camera.updateMatrixWorld();
}

function updateHud(dt) {
  if (!G.rules) return;
  G.hudT -= dt; G.gT -= dt; G.nT -= dt;
  const kmh = G.circuit ? veh.kmhG : Math.abs(veh.kmh);
  if (G.circuit) hudCircuit();
  if (G.hudT <= 0) {
    G.hudT = 0.1;
    $('spdN').textContent = Math.round(kmh);
    $('gearN').textContent = veh.gearLabel;
    const lim = Math.round((G.rules ? G.rules.limit : 50 / 3.6) * 3.6);
    $('limitN').textContent = lim;
    $('limitBox').classList.toggle('over', kmh > lim + 2);
    $('icoBelt').classList.toggle('on', !G.belt);
    $('icoHand').classList.toggle('on', veh.hand);
    $('icoEng').classList.toggle('on', !veh.engineOn);
    document.querySelectorAll('[data-btn="belt"]').forEach(b => b.classList.toggle('act', G.belt));
    document.querySelectorAll('[data-btn="light"]').forEach(b => b.classList.toggle('act', G.lights));
    document.querySelectorAll('[data-btn="hand"]').forEach(b => b.classList.toggle('act', veh.hand));
    document.querySelectorAll('[data-btn="haz"]').forEach(b => b.classList.toggle('act', G.haz));
    document.querySelectorAll('[data-btn="engine"]').forEach(b => b.classList.toggle('act', veh.engineOn));
    const gl = G.trans === 'auto' ? veh.sel : String(veh.mgear);
    document.querySelectorAll('[data-btn="gear"],[data-btn="mgear"]').forEach(b => b.classList.toggle('act', b.dataset.g === gl));
    if (G.mode !== 'free' && !G.circuit && G.rules) { $('scoreN').textContent = G.mode === 'park' ? `${Math.max(0, 240 - G.parkT).toFixed(0)}s` : G.rules.score; }
    const gt = G.state === 'play' ? guideText() : '';
    $('guide').textContent = gt; $('guide').style.display = gt ? '' : 'none';
    // 내비
    if (G.mode === 'test') {
      const ni = navInfo();
      if (ni) {
        $('navTxt').textContent = ni.final ? '목적지에 정차' : ni.text;
        $('navDist').textContent = ni.dist >= 1000 ? (ni.dist / 1000).toFixed(1) + 'km' : Math.round(ni.dist / 5) * 5 + 'm';
        $('navIco').className = 'ico ' + (ni.final ? 'dest' : ni.turn);
        navVoice(ni);
      }
    }
    if (G.mode === 'park' && G.park) {
      const p = G.park;
      $('navBox').style.display = '';
      $('navTxt').textContent = p.inside ? (p.aligned ? '정렬 OK · 정차 후 P' : `각도 ${p.angle.toFixed(0)}°`) : '목표 구획까지';
      $('navDist').textContent = p.inside ? '' : p.dist.toFixed(1) + 'm';
      $('navIco').className = 'ico park';
    }
    // 기울기 표시
    if (input.mode === 'tilt') {
      const T = input.tilt;
      $('tiltTxt').textContent = !input.tiltAlive ? '센서 없음' : T.flat ? '휴대폰을 세우세요' : `${T.phi > 0 ? '▶' : T.phi < 0 ? '◀' : ''}${Math.abs(T.phi).toFixed(0)}°`;
    }
  }
  $('icoSigL').classList.toggle('on', G.blinkOn && (G.haz || G.sig === -1));
  $('icoSigR').classList.toggle('on', G.blinkOn && (G.haz || G.sig === 1));
  $('bSigL').classList.toggle('act', G.sig === -1); $('bSigR').classList.toggle('act', G.sig === 1);
  const wr = `rotate(${input.steer.toFixed(1)}deg)`;
  if (PC) pcHud(); $('wheelImg').style.transform = wr; $('tiltWheel').style.transform = wr;
  for (const [k, id] of [['gas', 'pGas'], ['brake', 'pBrake'], ['clutch', 'pClutch']]) {
    const v = PC ? (k === 'gas' ? input.thr : k === 'brake' ? input.brk : input.clu) : input.pedVal[k], b = k === 'brake' && G.circuit ? Math.max(v, BRK.v) : v; const el = $(id);
    el.firstElementChild.style.transform = `scaleY(${b.toFixed(3)})`;
    el.classList.toggle('down', b > 0.02);
  }
  // 계기판/내비 캔버스
  if (G.view === 0 && G.gT <= 0) {
    G.gT = 1 / 15;
    cockpit.drawGauges({ thr: veh.throttle, brk: veh.brake, temp: veh.temp, tc: veh.tcOn || veh.escOn, lap: G.circuit && timer ? (timer.running ? fmt(timer.t).slice(0, -2) : '준비') : '', delta: G.circuit && timer ? timer.delta : null, kmh: G.circuit ? veh.kmhG : veh.kmh, rpm: veh.rpm, gear: veh.gearLabel, odo: veh.odo, blinkOn: G.blinkOn, sig: G.haz ? 2 : G.sig, hand: veh.hand, belt: G.belt, engineOn: veh.engineOn, lights: G.lights, abs: veh.absOn });
  }
  if (G.view === 0 && G.nT <= 0) {
    G.nT = 1 / 6;
    const c = yawG.position, ni = G.mode === 'test' ? navInfo() : null;
    cockpit.drawNav({ x: c.x, z: c.z, h: veh.h, navText: ni ? (ni.final ? '목적지' : ni.text) : G.circuit ? track.D.name : G.mode === 'park' ? '주차 연습' : '자유 주행', navDist: ni ? Math.round(ni.dist) + 'm' : '', limit: G.circuit ? 0 : Math.round(G.rules.limit * 3.6), cars: rivals ? rivals.cars : null, target: G.stall ? [G.stall.x, G.stall.z] : null }, world, G.course ? G.course.polyline(c.x, c.z) : null);
  }
}

function hudCircuit() {
  const T = timer; $('curT').textContent = T.running ? fmt(T.t) : '--:--.---'; $('curT').classList.toggle('bad', T.running && !T.valid);
  const r = veh.S.redline, k = veh.S.box === 'ev' ? Math.abs(veh.kmh) / veh.S.max : veh.rpm / r; $('rpmF').style.transform = `scaleX(${clamp(k, 0, 1).toFixed(3)})`; $('rpmF').classList.toggle('red', veh.S.box !== 'ev' && k > 0.93);
  if (G.hudT > 0) return;
  $('delta').textContent = T.delta == null ? '' : fmtD(T.delta).slice(0, -1); $('delta').className = T.delta == null ? '' : T.delta <= 0 ? 'good' : 'slow';
  $('lapN').textContent = G.mode === 'race' ? `랩 ${clamp(T.lap || 1, 1, G.laps)}/${G.laps}` : `랩 ${Math.max(T.lap, 0) || '–'}`; $('lastT').textContent = T.last ? fmt(T.last.t) : '--:--.---'; $('lastT').className = T.last && !T.last.valid ? 'bad' : ''; $('bestT').textContent = G.best ? fmt(G.best.t) : '--:--.---';
  $('posN').textContent = G.mode === 'race' ? `${(G.raceEnd ? G.raceEnd.pos : G.place) || rivals.cars.length + 1}` : ''; $('posA').textContent = G.mode === 'race' ? `/${rivals.cars.length + 1}위` : '';
  // 다음 코너: 번호와 이름, 방향, 남은 거리, 내 차에 맞는 통과 속도
  { const M = track.marks, L = track.L, box = $('cnr'); let b = null, bd = 1e9; for (const m of M) { const d = ((m.s - pj.s + 12) % L + L) % L - 12; if (d < bd) { bd = d; b = m; } }
    const on = !!b && bd < 900; box.classList.toggle('off', !on); if (on) { $('cnrA').textContent = b.dir > 0 ? '◀' : '▶'; $('cnrN').textContent = !b.t ? `${b.no}번 코너` : /^\d+코너$/.test(b.t) ? b.t : `${b.no} ${b.t}`; const v = Math.min(...[-3, 0, 3].map(d => track.plan.v[(b.i + d + track.N) % track.N])) * 3.6; $('cnrD').textContent = (bd < 15 ? '지금' : Math.round(bd / 10) * 10 + 'm') + ` · 약 ${Math.round(v / 5) * 5}km/h`; box.classList.toggle('near', bd < 130); } }
  drawMap();
}

// 차 밑 노면을 이루는 평면 (젖은 노면 반사용)
const plane = { n: new THREE.Vector3(0, 1, 0), d: 0 };
function roadPlane() {
  const p = track.point(pj.s || 0, pj.lat || 0), s = Math.sin(p.h), c = Math.cos(p.h), gx = p.g * s - p.b * c, gz = p.g * c + p.b * s; plane.n.set(-gx, 1, -gz).normalize(); plane.d = -(plane.n.x * p.x + plane.n.y * p.y + plane.n.z * p.z); return plane;
}
// 앞유리: 빗방울이 맺히고 흐르며 와이퍼가 닦는다
const glM = new THREE.Matrix4(), W0 = -0.12, W1 = 1.5;
function windshield(on, dt) {
  const C = gfx.compU, k = cockpit; if (!on || !wipe.on || !k.glass) { C.uGr.value.x = 0; if (k.wipers) k.wipers.visible = on && !!k.glass; if (k.wipers && !wipe.on) k.setWiper(W1); return; }
  const [z0, y0, ra, len, off, hw] = k.glass, v = Math.abs(veh.vx); glM.copy(car.root.matrixWorld).invert().multiply(camera.matrixWorld); C.uGl.value.setFromMatrix4(glM); C.uGe.value.setFromMatrixPosition(glM); C.uGp.value.set(z0, y0, Math.cos(ra), Math.sin(ra)); C.uGs.value = hw;
  const heavy = wipe.amt > 0.6, run = G.state === 'play' && veh.engineOn; if (run && len) { if (wipe.wait > 0) wipe.wait -= dt; else { wipe.a += wipe.dir * dt * (heavy ? 5.2 : 3.6); if (wipe.a < W0) { wipe.a = W0; wipe.dir = 1; } else if (wipe.a > W1) { wipe.a = W1; wipe.dir = -1; wipe.wait = heavy ? 0.08 : wipe.amt ? 0.9 : 1.6; } } } // 0: 세움, +: 오른쪽으로 눕힘
  C.uGr.value.set(wipe.amt, heavy ? 1 : 0.7, clamp(v / 22, 0, 2), (wipe.wait > 0 ? (heavy ? 0.08 : 0.9) - wipe.wait : 0) * 1.5); C.uGw.value.set(len ? wipe.a : -9, wipe.dir, len, off); if (k.wipers) { k.wipers.visible = true; k.setWiper(wipe.a); }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (pad) { pad.poll(); if (cur === 'padM') padStep(Math.min(0.25, (performance.now() - (G.padT || 0)) / 1000)); G.padT = performance.now(); }
  if (G.state === 'play') step(dt);
  else if (G.state === 'calib') {
    input.update(dt, 0);
    const alive = input.tiltAlive, T = input.tilt;
    $('calibState').textContent = alive ? (T.flat ? '휴대폰이 너무 눕혀져 있어요. 화면이 보이도록 세워 주세요.' : `센서 작동 중 ✔  지금 ${Math.abs(T.phi).toFixed(0)}°${Math.abs(T.phi) < 1 ? '' : T.phi > 0 ? ' 오른쪽' : ' 왼쪽'} — 똑바로 들고 아래 버튼을 누르세요.`) : '기울기 센서를 기다리는 중…';
    $('calib').classList.toggle('live', alive); if (alive) $('calibWheel').style.transform = `rotate(${T.phi.toFixed(1)}deg)`;
    const silent = !alive && performance.now() - G.sensT > 1800; $('calibHelp').style.display = silent && (Access.hosted || Access.state !== 'none') ? '' : 'none';
    if (silent) $('calibState').textContent = Access.hosted ? '이 화면에서는 센서 신호가 오지 않습니다.' : G.sensDenied ? '센서 사용이 거부되었습니다. (아이폰: Safari를 완전히 닫고 다시 열어 \'허용\'을 누르세요) 지금은 터치 핸들을 사용하세요.' : '센서 신호가 없습니다. 휴대폰에서 https 주소로 열었는지 확인하거나 터치 핸들을 사용하세요.';
    sound.update(veh, dt, false);
  }
  U.uTime.value += dt;
  const inMenu = G.state === 'menu', gar = G.state === 'garage';
  if (inMenu) { // 메뉴 배경: 도심을 천천히 도는 카메라
    const t = now / 1000 * 0.04; U.uHeadOn.value = 0; gfx.blur = 0;
    camera.position.set(Math.cos(t) * 92, 34, Math.sin(t) * 92); camera.up.set(0, 1, 0); camera.lookAt(0, 6, 0); camera.updateMatrixWorld();
    if (world === city) { city.update(dt, camera.position); traffic.eye.x = camera.position.x; traffic.eye.z = camera.position.z; proxy.cx = proxy.cz = 1e5; proxy.speed = 0; traffic.update(dt, proxy); traffic.events.length = 0; }
  } else {
    placeCar(dt);
    if (gar && G.garIn) garLook(dt, now); else if (gar) { const a = veh.h + 0.75 + Math.sin(now / 1000 * 0.22) * 0.95, c = yawG.position, d = 3.7 + car.D.L * 1.02; camera.position.set(c.x + Math.sin(a) * d, 1.55, c.z + Math.cos(a) * d); camera.up.set(0, 1, 0); camera.lookAt(c.x, 0.55, c.z); camera.rotateY(0.27); camera.updateMatrixWorld(); gfx.blur = 0; }
    else placeCamera(dt);
    if (world === city) { traffic.eye.x = veh.x; traffic.eye.z = veh.z; if (gar || G.state !== 'play') traffic.render(false); }
  }
  yawG.visible = !inMenu; const play = G.state === 'play';
  if (track && world === track) track.update(U.uTime.value, play ? dt : 0, camera.position);
  fx.update(dt, { cam: camera, veh, D: car.D, car: inMenu ? null : car.root, half: car.half, rivals, play: play || inMenu });
  if (!inMenu && !gar) updateHud(dt);
  renderer.info.reset(); frameN++;
  tmpV.copy(inMenu ? tmpV2.set(0, 0, 0) : yawG.position); if (!inMenu && !gar) { tmpV.x += Math.sin(veh.h) * 16; tmpV.z += Math.cos(veh.h) * 16; tmpV.y = veh.y; } gfx.shadows(tmpV);
  U.uReflOn.value = 0;
  const cv0 = G.view === 0 && !inMenu && (!gar || G.garIn);
  if (!inMenu && !cv0 && (Q === 'high' || frameN % 2 === 0)) gfx.carReflect(tmpV2.set(yawG.position.x, veh.y + 0.9, yawG.position.z), [yawG]); else if (cv0) U.uCarCubeOn.value = 0;
  if (cv0 && S.mirrors) mirrors.render(car.root, true, car.D);
  gfx.planar(camera, gfx.P.wet > 0 && !gar && !inMenu && (world.flat || G.circuit), world.flat ? null : roadPlane());
  windshield(cv0, dt); gfx.render(camera, dt); if (play || inMenu) gfx.tune(dt);
  if (cv0 && S.mirrors && !gar) mirrors.renderOverlay();
  target.userData.cone.position.y = 3.0 + Math.sin(now / 300) * 0.25;
  if (window.__stats) window.__stats(dt);
}

// ───────── 움직임 센서 권한 안내 ─────────
const appLink = (document.querySelector('meta[name="app-link"]') || {}).content || '';
function sensorCard() {
  const c = $('sensCard'), st = Access.state; if (!isTouch || S.steer !== 'tilt' || !['prompt', 'denied', 'unavailable'].includes(st)) { c.style.display = 'none'; return; }
  c.style.display = '';
  $('sensMsg').textContent = st === 'unavailable' ? '지금 화면(클로드 앱 안)에서는 휴대폰 센서를 쓸 수 없습니다. 크롬이나 사파리 같은 인터넷 앱에서 이 주소를 열면 휴대폰을 돌려 운전할 수 있습니다.' : st === 'denied' ? '움직임 센서가 차단되어 있습니다. 아래 버튼으로 다시 허용해 주세요.' : '휴대폰을 핸들처럼 돌려 운전하려면 움직임 센서를 한 번 허용해 주세요.';
  $('sensOn').style.display = st === 'unavailable' ? 'none' : ''; $('sensCopy').style.display = st === 'unavailable' && appLink ? '' : 'none';
}
async function askMotion() {
  try { sessionStorage.setItem('drive.sens', '1'); } catch (e) { /* 저장 불가 */ }
  const st = await Access.request(); sensorCard();
  toast(st === 'granted' ? '센서가 켜졌습니다' : st === 'unavailable' ? '이 화면에서는 센서를 쓸 수 없습니다' : '센서가 허용되지 않았습니다', st === 'granted' ? 'good' : 'warn', 3000);
}
async function copyLink(b) { const t = b.textContent; try { await navigator.clipboard.writeText(appLink); b.textContent = '복사했습니다 — 인터넷 앱 주소창에 붙여넣으세요'; } catch (e) { b.textContent = appLink; } setTimeout(() => { b.textContent = t; }, 5000); }
Access.init(st => {
  sensorCard(); let back = false; try { back = sessionStorage.getItem('drive.sens') === '1'; sessionStorage.removeItem('drive.sens'); } catch (e) { /* 저장 불가 */ }
  if (back && st === 'granted') toast('움직임 센서가 켜졌습니다. 휴대폰을 핸들처럼 돌려 운전하세요', 'good', 4000);
});

// ───────── 메뉴/설정 UI ─────────
function fillSettings() {
  $('sDev').value = S.dev; padInfo();
  const drv = setFrom === 'pauseM'; $('setOk').textContent = drv ? '운전 계속하기' : '확인'; $('setNote').textContent = drv ? '그래픽·교통량·변속기·화면 종류는 지금 운전을 마친 뒤부터 적용됩니다.' : '그래픽·교통량·화면 종류를 바꾸면 화면을 다시 불러옵니다.';
  $('sTrans').value = S.trans; $('sSteer').value = drv ? input.mode : PC ? S.pcSteer : S.steer; $('sPed').value = S.pedals; $('sSens').value = S.sens; $('sQual').value = S.quality;
  $('sTraf').value = S.traffic; $('sTime').value = S.time; $('sAssist').value = String(S.assist); $('sSetup').value = S.setup; $('sABrake').checked = S.brakeHelp; $('sLine').checked = S.line; $('sGhost').checked = S.ghost; $('sPaddle').checked = S.paddle; $('sSound').checked = S.sound; $('sMirror').checked = S.mirrors; $('sVoice').checked = S.voice; $('sHaptic').checked = S.haptic; $('sBlur').checked = S.mblur;
  $('sSensV').textContent = Number(S.sens).toFixed(2);
}
function readSettings() {
  const drv = setFrom === 'pauseM', mode0 = input.mode, steer = $('sSteer').value;
  S.trans = $('sTrans').value; S.dev = $('sDev').value; if (PC) S.pcSteer = steer; else { if (!drv || steer !== mode0) S.steer = steer; S.pedals = $('sPed').value; } S.sens = Number($('sSens').value); S.quality = $('sQual').value;
  S.traffic = $('sTraf').value; S.time = $('sTime').value; S.assist = Number($('sAssist').value); if (S.setup !== $('sSetup').value) S.setAuto = false; S.setup = $('sSetup').value; S.brakeHelp = $('sABrake').checked; S.line = $('sLine').checked; S.ghost = $('sGhost').checked; S.paddle = $('sPaddle').checked; S.sound = $('sSound').checked; S.mirrors = $('sMirror').checked; S.voice = $('sVoice').checked; S.haptic = $('sHaptic').checked; S.mblur = $('sBlur').checked;
  saveS();
  input.pedals = PC ? 'touch' : S.pedals; input.sens = S.sens; input.mode = steer; input.manualMode = drv ? G.trans === 'manual' : S.trans === 'manual' && !CARS[S.car].G; sound.setEnabled(S.sound);
  if (world === city && gfx.time !== S.time) applyTime(S.time);
  if (track) track.lineObj.visible = S.line; setupVeh(); aidReset(); game.classList.toggle('paddle', veh.paddle);
  game.classList.toggle('touchMode', input.mode === 'touch');
  viewSetup(); sensorCard();
  return drv && steer === 'tilt' && mode0 !== 'tilt';
}
// 설정 닫기. go: 일시정지 화면을 거치지 않고 바로 운전으로
function setClose(go) {
  const drv = setFrom === 'pauseM', tilt = readSettings();
  if (!drv) { if (needReload()) location.reload(); else show(setFrom); return; }
  if (tilt) {
    if (isTouch && Access.api && Access.state !== 'granted') { input.mode = 'touch'; game.classList.add('touchMode'); viewSetup(); toast('기울기 핸들은 처음 화면에서 센서를 켠 뒤 쓸 수 있습니다', 'warn', 3600); }
    else { input.enableSensors().then(ok => { if (!ok) G.sensDenied = true; }); G.sensDenied = false; calibFrom = true; G.state = 'calib'; show('calib'); G.sensT = performance.now(); return; }
  } else if (needReload()) toast('그래픽·교통량은 처음 화면으로 나갈 때 적용됩니다', 'info', 3200);
  if (go) resume(); else show('pauseM');
}
function garClose() { garView(false); applyView(); G.state = 'menu'; if (garFrom === 'trackM') fillTracks(); show(garFrom); }
$('sSens').addEventListener('input', () => { $('sSensV').textContent = Number($('sSens').value).toFixed(2); input.sens = Number($('sSens').value); });
let setFrom = 'menu', garFrom = 'menu', recFrom = 'menu', helpFrom = 'menu', calibFrom = false;
// ───────── 서킷 선택 / 차고 / 기록 화면 ─────────
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function fillTracks() {
  const box = $('trkList'); box.innerHTML = ''; let cur = null;
  const pick = (D, b) => { S.track = D.id; saveS(); for (const q of box.querySelectorAll('.trk')) q.classList.toggle('sel', q === b); trackInfo(D); };
  for (const [title, real] of [['실제 서킷', true], ['창작 서킷', false]]) {
    box.append(el('h4', '', title));
    for (const D of TRACKS) { if (!!D.real !== real) continue; const b = el('button', 'trk'), km = el('small'), r = Records.get(D.id).top[0]; b.append(thumb(D, q => { km.textContent = (q.o.L / 1000).toFixed(2) + 'km'; if (r) km.append(' · ', el('i', '', fmt(r.t))); }), el('b', '', D.name), km); b.addEventListener('click', () => pick(D, b)); box.append(b); if (S.track === D.id) cur = b; }
  }
  if (cur) { cur.classList.add('sel'); setTimeout(() => { const a = cur.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.height && (a.top < b.top || a.bottom > b.bottom)) cur.scrollIntoView({ block: 'center' }); }, 0); }
  trackInfo(trackById(S.track)); $('tTime').value = S.trackTime; $('tLevel').value = S.level; $('tLaps').value = String(S.laps); $('tSet').value = S.setup; $('tBrk').value = S.brakeHelp ? '1' : '0'; carBtn();
}
function trackInfo(D) {
  const q = shape(D), r = Records.get(D.id).top[0], st = $('trkS'); $('trkN').textContent = D.name; $('trkI').textContent = D.sub; $('trkNote').style.display = D.real ? '' : 'none'; st.innerHTML = '';
  for (const [a, b] of [['길이', (q.o.L / 1000).toFixed(2) + 'km'], ['코너', q.nC + '개'], ['고저차', Math.round(q.rise) + 'm'], ['최고 기록', r ? fmt(r.t) : '없음']]) { const e = el('div'); e.append(el('small', '', a), el('b', '', b)); st.append(e); }
  drawBig($('trkMap'), D);
}
for (const [id, k] of [['tTime', 'trackTime'], ['tLevel', 'level'], ['tLaps', 'laps'], ['tSet', 'setup']]) $(id).addEventListener('change', () => { S[k] = k === 'laps' ? Number($(id).value) : $(id).value; if (k === 'setup') S.setAuto = false; saveS(); });
$('tBrk').addEventListener('change', () => { S.brakeHelp = $('tBrk').value === '1'; saveS(); });
// 드리프트 전용차를 고르면 드리프트 세팅으로, 다른 차로 바꾸면 원래대로 (직접 고른 세팅은 건드리지 않는다)
function carSetup() { const d = CARS[S.car].kind === '드리프트카'; if (d && S.setup !== 'drift') { S.setup = 'drift'; S.setAuto = true; } else if (!d && S.setAuto) { S.setup = 'race'; S.setAuto = false; } saveS(); }
const SWATCH = ['#e9e9e6', '#b3b8bd', '#6d747b', '#23272e', '#0e0f11', '#d2281a', '#8c1d18', '#e07a10', '#e6b80f', '#b6d33a', '#1d7a45', '#0b3d2c', '#22b0c8', '#2f7ae5', '#0f4fb0', '#101c3a', '#5b1fa8', '#c43a78', '#e8b7c3', '#c9a227', '#7a4a2b'];
const FILTER = [['전체', () => true], ['일반·스포츠', C => ['일반', '경차', '핫해치', '스포츠카', '고성능 세단', '고성능 SUV', '머슬카', '클래식'].includes(C.kind)], ['슈퍼·하이퍼카', C => ['슈퍼카', '전기차', '하이퍼카', '전기 하이퍼카'].includes(C.kind)], ['레이스카', C => ['드리프트카', '랠리카', '트랙 전용', 'GT 레이스카', '프로토타입', '포뮬러'].includes(C.kind)]];
let garTab = 'car', garFil = 0;
const badge = (S0, cls = 'pi') => { const k = klass(S0.pi), b = el('span', `${cls} k${k}`); b.append(el('b', '', k), el('i', '', String(S0.pi))); return b; };
const mine = id => tuned(id, S.tune[id]);
function carBtn() { const b = $('tCar'); b.textContent = CARS[S.car].name + ' '; b.append(badge(mine(S.car))); }
function openGarage() {
  if (world !== city) useCity(); G.circuit = false; G.state = 'garage'; game.classList.remove('circuit'); Object.assign(G, { sig: 0, haz: false, lights: gfx.P.night > 0.05, blinkOn: false, view: 1 }); sound.view = 1; garView(false);
  const f = $('garFil'); f.innerHTML = ''; FILTER.forEach(([n], i) => { const b = el('button', 'chip' + (i === garFil ? ' sel' : ''), n); b.addEventListener('click', () => { garFil = i; for (const q of f.children) q.classList.toggle('sel', q === b); garCars(); }); f.append(b); });
  garCars(); setTab(garTab); pickCar(); show('garM');
}
// 차고 카메라: 밖에서 도는 카메라 / 운전석에서 끌어서 둘러보기
function garCam() {
  const inn = G.garIn, a = input.W / input.H; camera.fov = inn ? clamp(2 * Math.atan(Math.tan(44 * DEG) / a) / DEG, 42, 64) : 34; camera.near = inn ? 0.05 : 0.3; camera.updateProjectionMatrix();
  camera.layers.set(0); for (const l of [L_NEAR, L_FX, 6, inn ? L_COCKPIT : L_EXTERIOR]) camera.layers.enable(l); gfx.hasPrev = false;
}
function garView(inn) {
  G.garIn = inn; G.view = inn ? 0 : 1; mirrors.showSide = true; $('garM').classList.toggle('in', inn); garCam(); cockpit.showHands(!inn); if (!inn) return;
  G.giT = 0; G.gyT = null; $('giName').textContent = CARS[S.car].name; $('giTxt').textContent = TRIM_TXT[S.car] || ''; $('giHint').classList.remove('off');
}
const garGauge = k => { const C = veh.S, ev = C.box === 'ev'; cockpit.drawGauges({ thr: k, brk: 0, temp: null, tc: false, lap: '', delta: null, kmh: C.max * k, rpm: C.idle + (C.redline - C.idle) * k, gear: ev || C.box === 'auto' ? 'P' : 'N', odo: 12400, blinkOn: false, sig: 0, hand: false, belt: true, engineOn: true, lights: G.lights, abs: false }); };
function garLook(dt, now) {
  if (G.gyT == null) { const t = now / 1000; G.gy = -0.42 + Math.sin(t * 0.4) * 0.5; G.gp = -0.22 + Math.sin(t * 0.27) * 0.06; }
  tmpV.copy(cockpit.eye); tmpV.z -= 0.07; tmpV.y += 0.02; car.root.localToWorld(tmpV); camera.position.copy(tmpV); camera.up.set(0, 1, 0); eul.set(G.gp - veh.sp, veh.h + Math.PI + G.gy, 0, 'YXZ'); camera.quaternion.setFromEuler(eul); camera.updateMatrixWorld(); gfx.blur = 0;
  // 계기판 바늘이 한 번 끝까지 올라갔다 내려온다
  if (G.giT < 1.7) { const first = !G.giT; G.giT = Math.min(1.7, G.giT + Math.min(dt, 0.05)); garGauge(Math.sin(G.giT / 1.7 * Math.PI) ** 1.4); if (first) cockpit.drawNav({ x: yawG.position.x, z: yawG.position.z, h: veh.h, navText: '출발 준비', navDist: '' }, world, null); }
}
{ const g = $('garDrag'), P = {}; let id = null, x0, y0, a0, b0;
  g.addEventListener('pointerdown', e => { if (id != null) return; id = e.pointerId; try { g.setPointerCapture(id); } catch (q) { /* 무시 */ } input.toLocal(e.clientX, e.clientY, P); x0 = P.x; y0 = P.y; a0 = G.gy; b0 = G.gp; G.gyT = 1; $('giHint').classList.add('off'); });
  g.addEventListener('pointermove', e => { if (e.pointerId !== id) return; input.toLocal(e.clientX, e.clientY, P); const k = 1.9 / input.W; G.gy = clamp(a0 + (P.x - x0) * k, -2.15, 2.15); G.gp = clamp(b0 + (P.y - y0) * k, -1.0, 0.55); });
  for (const t of ['pointerup', 'pointercancel']) g.addEventListener(t, e => { if (e.pointerId === id) id = null; }); }
function garStep(d) { const L = CAR_ORDER.filter(q => FILTER[garFil][1](CARS[q])), i = L.indexOf(S.car); S.car = L[(i + d + L.length) % L.length]; carSetup(); garCars(); pickCar(); garView(true); }
function garCars() {
  const box = $('garList'); box.innerHTML = '';
  for (const id of CAR_ORDER) { const C = CARS[id]; if (!FILTER[garFil][1](C)) continue; const b = el('button', 'gcar' + (id === S.car ? ' sel' : '')); b.dataset.car = id; b.append(badge(mine(id)), el('b', '', C.name), el('small', '', C.kind)); b.addEventListener('click', () => { S.car = id; carSetup(); for (const q of box.children) q.classList.toggle('sel', q === b); pickCar(); }); box.append(b); }
}
function setTab(t) { garTab = t; for (const b of document.querySelectorAll('#garTabs [data-tab]')) { const on = b.dataset.tab === t; b.classList.toggle('sel', on); $('tab-' + b.dataset.tab).style.display = on ? '' : 'none'; } $('garM').querySelector('.side').scrollTop = 0; }
for (const b of document.querySelectorAll('#garTabs [data-tab]')) b.addEventListener('click', () => setTab(b.dataset.tab));
function pickCar() { setCar(S.car); veh.reset(1.5, -96, 2.6); gfx.crFirst = true; garInfo(); garTune(); garPaint(); }
function garInfo() {
  const B = CARS[S.car], C = mine(S.car), st = $('garStat'), dn = S0 => 0.6 * S0.ClA * (200 / 3.6) ** 2 / 9.81, gr = S0 => S0.mu * (1 + 0.6 * S0.ClA * 900 / (S0.m * 9.81)); st.innerHTML = '';
  $('garName').textContent = B.name; $('garKind').textContent = B.sub; const pi = $('garPi'); pi.innerHTML = ''; pi.append(badge(C, 'pi big'));
  for (const [n, v, f, b0] of [['최고 출력', C.hp.toLocaleString() + '마력', S0 => S0.hp / 1900], ['최고 속도', C.max + 'km/h', S0 => (S0.max - 100) / 390], ['0→100', C.zero.toFixed(1) + '초', S0 => 1.12 - S0.zero / 10], ['코너 접지력', gr(C).toFixed(2) + 'g', S0 => (gr(S0) - 0.7) / 1.75], ['다운포스', Math.round(Math.max(0, dn(C))).toLocaleString() + 'kg', S0 => dn(S0) / 1650], ['무게', C.m.toLocaleString() + 'kg', S0 => S0.m / 2200]].map(q => [...q, clamp(q[2](B), 0.03, 1)])) {
    const r = el('div', 'stat'), bar = el('i'), fl = el('u'), x = clamp(f(C), 0.03, 1), lo = Math.min(x, b0); fl.style.width = lo * 100 + '%'; bar.append(fl); if (Math.abs(x - b0) > 0.004) { const d = el('u', n === '무게' ? 'dn' : 'up'); d.style.width = Math.abs(x - b0) * 100 + '%'; bar.append(d); } r.append(el('span', '', n), bar, el('b', '', v)); st.append(r);
  }
}
function garTune() {
  const box = $('tab-tune'); box.innerHTML = ''; if (S.car === 'sedan') { box.append(el('p', '', '연습용 세단은 시험용 차라서 튜닝할 수 없습니다. 다른 차를 골라 주세요.')); return; }
  const T = S.tune[S.car] || {}, ev = CARS[S.car].box === 'ev';
  for (const [k, name, lab] of PARTS) { const r = el('div', 'tun'); r.append(el('span', '', k === 'eng' && ev ? '모터' : name)); const g = el('div', 'seg'); lab.forEach((t, i) => { const b = el('button', (T[k] | 0) === i ? 'sel' : '', t); b.addEventListener('click', () => { S.tune[S.car] = { ...S.tune[S.car], [k]: i }; saveS(); applySpec(); garInfo(); garTune(); const q = $('garList').querySelector(`[data-car="${S.car}"] .pi`); if (q) q.replaceWith(badge(mine(S.car))); }); g.append(b); }); r.append(g); box.append(r); }
  box.append(el('p', '', '단계를 올릴수록 성능 지수(등급)가 올라가고, 레이스 상대도 비슷한 등급으로 나옵니다.'));
}
function garPaint() {
  const sw = $('garCol'); sw.innerHTML = ''; const cur = String(colorOf(S.car)).toLowerCase(), set = (c, b) => { S.colors[S.car] = c; saveS(); car.setPaint(c); for (const q of sw.children) q.classList.toggle('sel', q === b); };
  for (const c of [...new Set([CARS[S.car].color, ...SWATCH])]) { const b = el('button', 'sw' + (cur === c ? ' sel' : '')); b.style.background = c; b.setAttribute('aria-label', '색상 ' + c); b.addEventListener('click', () => set(c, b)); sw.append(b); }
  const l = el('label', 'sw own' + ([...sw.children].some(q => q.classList.contains('sel')) ? '' : ' sel')), n = el('input'); n.type = 'color'; n.value = /^#[0-9a-f]{6}$/.test(cur) ? cur : '#888888'; n.setAttribute('aria-label', '색상 직접 고르기'); n.addEventListener('input', () => set(n.value, l)); l.append(n); sw.append(l);
}
function fillRecords() {
  const box = $('recList'); box.innerHTML = '';
  for (const D of TRACKS) { const r = Records.get(D.id), d = el('div', 'recT'); const h = el('h3', '', D.name); d.append(h); if (!r.top.length) d.append(el('p', '', '아직 기록이 없습니다')); r.top.slice(0, 5).forEach((e, i) => { const q = el('div', 'recR'), dt = new Date(e.d); q.append(el('span', '', `${i + 1}`), el('b', '', fmt(e.t)), el('span', 'c', `${CARS[e.car] ? CARS[e.car].name : e.car}${e.pi ? ` ${klass(e.pi)}${e.pi}` : ''}${e.wet === 2 ? ' · 눈' : e.wet ? ' · 비' : ''}`), el('small', '', `${e.sec.map(x => x.toFixed(1)).join(' / ')}  ·  ${dt.getMonth() + 1}.${dt.getDate()}`)); d.append(q); }); const w = r.wins || {}; if (w[1] || w[2] || w[3]) d.append(el('small', '', `레이스  우승 ${w[1] || 0} · 2위 ${w[2] || 0} · 3위 ${w[3] || 0}`)); box.append(d); }
}
for (const id of ['sTime', 'tTime']) for (const k of TIME_ORDER) { const o = el('option', '', TIMES[k].name); o.value = k; $(id).append(o); }
for (const b of document.querySelectorAll('[data-go]')) {
  b.addEventListener('click', () => {
    const go = b.dataset.go;
    if (go === 'test' || go === 'free' || go === 'park' || go === 'lap' || go === 'race') startMode(go);
    else if (go === 'track') { fillTracks(); show('trackM'); }
    else if (go === 'garage') { garFrom = b.closest('.screen').id; openGarage(); }
    else if (go === 'garIn' || go === 'garOut') garView(go === 'garIn');
    else if (go === 'garPrev' || go === 'garNext') garStep(go === 'garNext' ? 1 : -1);
    else if (go === 'garDone') garClose();
    else if (go === 'records') { recFrom = b.closest('.screen').id; fillRecords(); show('recM'); }
    else if (go === 'recClear') { if (b.dataset.sure) { Records.clear(); delete b.dataset.sure; b.textContent = '기록 모두 지우기'; fillRecords(); } else { b.dataset.sure = 1; b.textContent = '정말 지울까요? 한 번 더 누르기'; setTimeout(() => { delete b.dataset.sure; b.textContent = '기록 모두 지우기'; }, 3000); } }
    else if (go === 'endLap') endCircuit();
    else if (go === 'settings') { setFrom = G.state === 'pause' ? 'pauseM' : 'menu'; fillSettings(); show('setM'); }
    else if (go === 'setDone' || go === 'setBack') setClose(go === 'setDone');
    else if (go === 'setUndo') { fillSettings(); input.sens = S.sens; toast('바꾸기 전 설정으로 되돌렸습니다', 'info', 2000); }
    else if (go === 'recBack') goBack();
    else if (go === 'help') { helpFrom = G.state === 'pause' ? 'pauseM' : 'menu'; show('helpM'); }
    else if (go === 'helpBack' || go === 'padBack') goBack();
    else if (go === 'full') fullScreen();
    else if (go === 'padSet') padOpen();
    else if (go === 'keySet') { keyWait = null; fillKeys(); show('keyM'); }
    else if (go === 'keyBack') goBack();
    else if (go === 'keyReset') { keyWait = null; setBinds(BIND0); toast('기본 키로 되돌렸습니다', 'info', 2000); }
    else if (go === 'padSkip') { if (padSetup.canSkip) padSetup.next(); }
    else if (go === 'padReset') { delete S.padMap[pad.id]; saveS(); toast('기본값으로 되돌렸습니다', 'info', 2000); padClose(); }
    else if (go === 'menu') goMenu();
    else if (go === 'resume') resume();
    else if (go === 'retry') startMode(G.mode);
    else if (go === 'recal') { calibFrom = true; show('calib'); G.state = 'calib'; G.sensT = performance.now(); }
    else if (go === 'calibDone') { input.calibrate(); show(null); G.state = 'play'; last = performance.now(); toast('핸들 영점 완료 — 휴대폰을 핸들처럼 돌려 조향하세요'); }
    else if (go === 'sensOn') askMotion();
    else if (go === 'sensCopy') copyLink(b);
    else if (go === 'useTouch') { input.mode = 'touch'; game.classList.add('touchMode'); viewSetup(); show(null); G.state = 'play'; }
    else if (go === 'reset') { if (G.circuit) { newSession(G.mode); resume(); return; } veh.reset(G.startPos.x, G.startPos.z, G.startPos.h); G.snapCam = true; resume(); }
    else if (go === 'freeOn') { G.mode = 'free'; G.rules.mode = 'free'; G.ended = false; $('scoreBox').style.display = 'none'; $('navBox').style.display = 'none'; target.visible = false; show(null); G.state = 'play'; }
  });
}
// ───────── 컴퓨터용 ─────────
function fullScreen() {
  const d = document; if (!PC) return;
  if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
  else if (d.fullscreenEnabled) d.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('이 화면에서는 전체 화면을 쓸 수 없습니다', 'warn'));
  else toast('이 화면에서는 전체 화면을 쓸 수 없습니다. F11 키를 눌러 보세요', 'warn', 3200);
}
// 방향·가속·브레이크 키 바꾸기
let keyWait = null; // 새 키를 기다리는 칸 [동작, 몇 번째]
const bindTxt = n => { const a = S.binds[n]; return a.length ? a.map(keyName).join(' / ') : '없음'; };
function setBinds(b) { input.binds = S.binds = cleanBinds(b); input.keys.clear(); saveS(); fillKeys(); pcKeys(); }
function fillKeysRow() { $('keyTxt').textContent = ACTS.map(([k, n]) => `${n.replace('핸들 ', '').replace(' (악셀)', '')} ${bindTxt(k)}`).join('  ·  '); }
function fillKeys(msg) {
  const box = $('keyList'); box.innerHTML = '';
  for (const [k, n] of ACTS) { box.append(el('b', '', n)); for (let i = 0; i < 2; i++) { const c = S.binds[k][i], w = keyWait && keyWait[0] === k && keyWait[1] === i, b = el('button', 'mb alt sm' + (w ? ' wait' : ''), w ? '키를 누르세요…' : c ? keyName(c) : '+ 추가'); b.addEventListener('click', () => { keyWait = [k, i]; fillKeys(); box.querySelector('.wait').focus({ preventScroll: true }); }); box.append(b); } }
  const lost = [...new Set(ACTS.flatMap(([k]) => S.binds[k]).filter(c => FIXED[c]).map(c => `${keyName(c)} 키의 ${FIXED[c]}`))], none = ACTS.filter(([k]) => !S.binds[k].length).map(q => q[1]);
  $('keyMsg').textContent = msg || (keyWait ? '바꿀 키를 누르세요. Esc는 취소, Delete는 비우기입니다.' : none.length ? `${none.join(', ')}에 정해진 키가 없습니다.` : lost.length ? `${lost.join(', ')} 기능은 꺼집니다. 필요하면 화면의 버튼을 누르세요.` : '바꾸고 싶은 칸을 누른 뒤 새 키를 누르세요. 바로 저장됩니다.');
  for (const [k, id] of [['left', 'hkL'], ['right', 'hkR'], ['gas', 'hkG'], ['brake', 'hkB']]) $(id).textContent = bindTxt(k);
}
addEventListener('keydown', e => {
  if (!keyWait || cur !== 'keyM') return;
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
  const [k, i] = keyWait, c = e.code, b = cleanBinds(S.binds);
  if (c === 'Escape') { keyWait = null; fillKeys(); return; }
  if (c === 'Delete') { b[k].splice(i, 1); keyWait = null; setBinds(b); return; }
  if (!canBind(c)) { fillKeys('이 키는 쓸 수 없습니다. 다른 키를 누르세요.'); return; }
  const old = b[k][i]; let msg = '';
  for (const [q, n] of ACTS) { const j = b[q].indexOf(c); if (j < 0 || (q === k && j === i)) continue; if (old) b[q][j] = old; else b[q].splice(j, 1); if (q !== k) msg = `${keyName(c)} 키는 '${n}'에 쓰던 키라서 ${old ? '서로 바꿨습니다.' : '그쪽에서는 뺐습니다.'}`; }
  if (i < b[k].length) b[k][i] = c; else b[k].push(c);
  keyWait = null; setBinds(b); if (msg) fillKeys(msg);
}, true);
// 버튼에 붙는 키 글자와 아래쪽 조작 안내
const HKEY = { belt: 'KeyB', light: 'KeyL', view: 'KeyC', respawn: 'Backspace', engine: 'KeyF', hand: 'Space', sigL: 'KeyQ', haz: 'KeyZ', sigR: 'KeyE' }, GKEY = { P: 'Digit1', R: 'Digit2', N: 'Digit3', D: 'Digit4' };
function pcKeys() {
  const P = pad.used, man = G.trans === 'manual', K = { belt: P ? '↑' : 'B', light: P ? '↓' : 'L', view: P ? 'Y' : 'C', pause: P ? 'Start' : 'Esc', respawn: P ? 'Back' : '⌫', engine: P ? 'X' : 'F', hand: P ? 'A' : 'Space', sigL: P ? '←' : 'Q', haz: P ? 'Back' : 'Z', sigR: P ? '→' : 'E' };
  for (const b of document.querySelectorAll('#hud [data-btn]')) { const n = b.dataset.btn, g = b.dataset.g, k = !P && input.bound(n === 'gear' ? GKEY[g] : HKEY[n]) ? '' : n === 'gear' ? (P ? '' : { P: '1', R: '2', N: '3', D: '4' }[g]) : n === 'mgear' ? '' : K[n]; if (k) b.dataset.k = k; else delete b.dataset.k; }
  const M = input.mode === 'mouse', box = $('pcHint'); box.innerHTML = '';
  const L = P ? [['왼쪽 스틱', '핸들'], ['RT', '가속'], ['LT', '브레이크'], ...(G.circuit ? [['A', '사이드 브레이크'], ...(veh.paddle || man ? [['LB / RB', '변속']] : [])] : [['LB / RB', '기어'], ['A', '주차 브레이크']]), ['Y', '시점']]
    : [...(M ? [['마우스 좌우', '핸들'], ['왼쪽 버튼', '가속'], ['오른쪽 버튼', '브레이크']] : [[bindTxt('left'), '왼쪽'], [bindTxt('right'), '오른쪽'], [bindTxt('gas'), '가속'], [bindTxt('brake'), '브레이크']]), ...(man ? [['Shift', '클러치'], ['1~5 · N · R', '기어']] : G.circuit && veh.paddle ? [['Q / E', '변속']] : []), ...(G.circuit ? [['Space', '사이드 브레이크']] : man ? [] : [['X', '뒤 보기']]), ['C', '시점'], ...(man || !document.fullscreenEnabled ? [] : [['V', '전체 화면']])];
  for (const [k, t] of L) { const s = el('span'); s.append(el('kbd', '', k), t); box.append(s); }
  G.padUI = P + input.mode;
}
function pcHud() {
  if (G.padUI !== pad.used + input.mode) { if (G.hintT < 8) G.hintT = 8; pcKeys(); }
  $('pcHint').classList.toggle('on', G.state === 'play' && G.hintT > 0);
  const b = $('stBar'), on = G.view !== 0 || (input.mode === 'mouse' && !pad.used); b.classList.toggle('on', on);
  if (on) b.firstElementChild.style.left = 50 + clamp(input.steer / Math.max(60, input.soft ? Math.min(input.lock, Math.max(48, 470 / (1 + (veh.kmh / 27) ** 2))) : input.lock), -1, 1) * 48 + '%';
}
// 게임패드 버튼: 메뉴에서는 이동/선택/뒤로, 운전 중에는 차 조작
function padPress(i, down) {
  const scr = cur && $(cur);
  if (scr) {
    if (!down || cur === 'padM' || cur === 'loading') return; game.classList.add('kb');
    const d = { 12: [0, -1], 13: [0, 1], 14: [-1, 0], 15: [1, 0], 100: [0, -1], 101: [0, 1], 102: [-1, 0], 103: [1, 0] }[i];
    if (d) navMove(scr, ...d); else if (i === 0) { const f = navFocus(scr); if (f) { if (f.tagName === 'SELECT') navMove(scr, 1, 0); else f.click(); } } else if (i === 1 && cur !== 'menu') goBack(); else if (i === 9 && cur === 'pauseM') resume();
    return;
  }
  const M = pad.map, B = (n, a) => input.onButton(n, down, null, a);
  if (M && !pad.std) { const s = M.up && M.up.b === i ? 1 : M.dn && M.dn.b === i ? -1 : 0; if (s) padGear(s, down); return; }
  switch (i) {
    case 0: B('hand'); if (!down) B('drift'); break;
    case 1: if (G.trans !== 'manual') B('horn'); break;
    case 2: B('engine'); break;
    case 3: B('view'); break;
    case 4: padGear(-1, down); break;
    case 5: padGear(1, down); break;
    case 8: B(G.circuit ? 'respawn' : 'haz'); break;
    case 9: B('pause'); break;
    case 10: B('horn'); break;
    case 12: B('belt'); break;
    case 13: B('light'); break;
    case 14: if (!G.circuit) B('sigL'); break;
    case 15: if (!G.circuit) B('sigR'); break;
  }
}
function padGear(d, down) {
  if (!down) return;
  if (G.trans === 'manual') { const g = clamp(veh.mgear + d, -1, 5); if (g !== veh.mgear) input.onButton('mgear', true, null, g); }
  else if (G.circuit && veh.paddle) veh.paddleShift(d);
  else { const L = ['P', 'R', 'N', 'D'], n = L[clamp(L.indexOf(veh.sel) + d, 0, 3)]; if (n !== veh.sel) input.onButton('gear', true, null, n); }
}
let padSetup = null;
function padInfo() { if (pad) $('padTxt').textContent = pad.blocked ? '이 화면에서는 쓸 수 없음' : !pad.on ? '연결 안 됨 — 꽂은 뒤 아무 버튼이나 누르세요' : pad.map ? '연결됨 · 맞춤 설정 사용 중' : pad.std ? '연결됨 · 바로 사용 가능' : '연결됨 · 맞추기가 필요합니다'; }
function padOpen() { show('padM'); padSetup.start(); }
function padClose() { padSetup.done = true; fillSettingsPad(); show('setM'); }
const fillSettingsPad = () => padInfo();
function padStep(dt) {
  const s = padSetup; s.step(dt); $('padMsg').textContent = !pad.on ? '게임패드나 레이싱 휠을 연결하고 아무 버튼이나 누르세요' : s.text; $('padBar').style.width = pad.on ? s.level * 100 + '%' : '0'; $('padSkip').style.display = pad.on && s.canSkip ? '' : 'none';
  if (s.done && cur === 'padM') { S.padMap[pad.id] = s.M; saveS(); pad.release(); toast('핸들·페달을 저장했습니다', 'good'); padClose(); }
}
if (PC) {
  padSetup = new PadSetup(pad); pad.onPress = padPress;
  pad.onConnect = on => { padInfo(); if (!on) { toast('게임패드 연결이 끊겼습니다', 'warn'); if (G.state === 'play') pause(); } else toast(pad.std || pad.map ? '게임패드를 연결했습니다' : '레이싱 휠을 연결했습니다 — 설정에서 핸들·페달을 맞춰 주세요', 'good', 3600); };
  // 마우스가 멈춰 있으면 화살표를 숨긴다
  let t = 0; const wake = () => { game.classList.remove('nocur', 'kb'); clearTimeout(t); t = setTimeout(() => { if (G.state === 'play') game.classList.add('nocur'); }, 2200); };
  addEventListener('mousemove', wake); addEventListener('mousedown', wake);
  // 메뉴에서 방향키
  addEventListener('keydown', e => {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (e.code === 'Tab') game.classList.add('kb');
    if (e.code === 'Enter' && cur && cur !== 'loading' && cur !== 'padM' && document.activeElement === document.body) { const f = navFocus($(cur)); if (f && f.tagName === 'BUTTON') { e.preventDefault(); f.click(); } return; }
    if (!d || !cur || cur === 'loading' || cur === 'calib') return;
    game.classList.add('kb'); e.preventDefault(); navMove($(cur), ...d);
  }, true);
  // 전체 화면에서 Esc를 누르면 브라우저가 창으로 되돌린다 → 운전 중이면 일시정지
  document.addEventListener('fullscreenchange', () => { const f = !!document.fullscreenElement; document.querySelectorAll('[data-go=full]').forEach(b => { b.textContent = f ? '⛶ 창으로 보기' : '⛶ 전체 화면'; }); if (!f && G.state === 'play' && performance.now() - input.lastKeyT > 400) pause(); });
  if (!document.fullscreenEnabled) document.querySelectorAll('[data-go=full]').forEach(b => { b.style.display = 'none'; });
  const o = $('sSteer'); o.innerHTML = ''; for (const [v, n] of [['keys', '키보드'], ['mouse', '마우스 (좌우로 움직이기)']]) { const q = el('option', '', n); q.value = v; o.append(q); }
  const u = el('option', '', '최고 (좋은 그래픽카드용)'); u.value = 'ultra'; $('sQual').append(u);
  document.querySelector('label[for=sPaddle]').textContent = '서킷 수동 변속 (Q / E, 마우스 휠)'; document.querySelector('label[for=sHaptic]').textContent = '게임패드 진동';
  input.lastKeyT = 0; fillKeys(); fillKeysRow();
}
input.bindTouch({
  gas: $('pGas'), brake: $('pBrake'), clutch: $('pClutch'), wheel: $('wheelPad'), look: $('lookSurf'),
  buttons: [...document.querySelectorAll('[data-btn]')],
});

// 시작
applyTime(S.time);
applyView();
viewSetup();
$('loading').classList.remove('on');
show('menu');
requestAnimationFrame(frame);
window.__game = { fx, wipe, get cockpit() { return cockpit; }, get world() { return world; }, get track() { return track; }, get timer() { return timer; }, get rivals() { return rivals; }, get car() { return car; }, gfx, U, Records, applyTime, setCar, openGarage, useCity, respawn, endCircuit, G, veh, traffic, input, renderer, scene, camera, S, startMode, sound, step, newSession };
