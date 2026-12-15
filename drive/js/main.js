// 메인: 렌더러/씬/카메라, 게임 루프, HUD, 모드(도로주행 시험·자유 주행·주차 연습)
import * as THREE from '../lib/three.module.min.js';
import { World, STOP } from './world.js';
import { Vehicle } from './vehicle.js';
import { Traffic } from './traffic.js';
import { buildPlayerCar } from './carmodel.js';
import { Cockpit, Mirrors, EYE, L_COCKPIT, L_EXTERIOR } from './cockpit.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Rules, Course, parkCheck, curbStart, pickStartRoad, TURN_KO } from './rules.js';
import { clamp, DEG, damp } from './util.js';
import { setAniso } from './textures.js';

const $ = id => document.getElementById(id);
const DEF = { trans: 'auto', steer: 'tilt', sens: 1.25, quality: '', traffic: 'normal', color: '#e9e9e6', sound: true, mirrors: true, voice: true, full: true };
let S = DEF;
let saved = {};
try { saved = JSON.parse(localStorage.getItem('drive.settings') || '{}') || {}; } catch (e) { saved = {}; }
S = Object.assign({}, DEF, saved);
const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
if (!isTouch && !saved.steer) S.steer = 'touch';
if (!S.quality) S.quality = isTouch ? 'mid' : 'high';
const saveS = () => { try { localStorage.setItem('drive.settings', JSON.stringify(S)); } catch (e) { /* 저장 불가 */ } };

const game = $('game'), cv = $('c');
const Q = S.quality;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: Q !== 'low', powerPreference: 'high-performance' });
} catch (e) {
  $('loadTxt').textContent = '이 기기/브라우저에서 3D 그래픽(WebGL)을 사용할 수 없습니다.';
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q === 'high' ? 2 : Q === 'mid' ? 1.5 : 1));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = Q !== 'low'; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
setAniso(Math.min(renderer.capabilities.getMaxAnisotropy(), Q === 'high' ? 8 : 4));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe2f1);
scene.fog = new THREE.Fog(0xcfe2f1, Q === 'low' ? 170 : 300, Q === 'low' ? 700 : 2300);
const hemi = new THREE.HemisphereLight(0xe4f0ff, 0x76695a, 1.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2de, 2.7);
const SUN = new THREE.Vector3(0.45, 0.6, -0.65).normalize();
sun.castShadow = renderer.shadowMap.enabled;
const SH_E = Q === 'high' ? 75 : 55, SH_N = Q === 'high' ? 2048 : 1024;
if (sun.castShadow) {
  sun.shadow.mapSize.set(SH_N, SH_N);
  Object.assign(sun.shadow.camera, { left: -SH_E, right: SH_E, top: SH_E, bottom: -SH_E, near: 20, far: 420 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
}
scene.add(sun, sun.target);
const camera = new THREE.PerspectiveCamera(50, 2, 0.05, 3300);

// ───────── 월드/차량 ─────────
$('loadTxt').textContent = '도시를 만드는 중…';
const world = new World(scene, Q);
const veh = new Vehicle(world);
const yawG = new THREE.Group(); scene.add(yawG);
const car = buildPlayerCar(new THREE.Color(S.color));
yawG.add(car.root);
car.root.traverse(o => o.layers.set(L_EXTERIOR));
const cockpit = new Cockpit(new THREE.Color(S.color));
car.root.add(cockpit.group);
const mirrors = new Mirrors(renderer, scene, Q);
mirrors.setRearMaterial(cockpit.rearMirror);
cockpit.rearMirror.layers.set(L_COCKPIT);
const NTRAF = { low: 35, normal: 70, high: 110 }[S.traffic] || 70;
const traffic = new Traffic(world, scene, NTRAF);
const sound = new Sound(); sound.on = S.sound;
const input = new Input(game);
input.sens = S.sens; input.mode = S.steer; input.manualMode = S.trans === 'manual';

// 주차 목표 표시
const target = new THREE.Group();
{
  const g = new THREE.PlaneGeometry(2.5, 5.0); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, opacity: 0.28, depthWrite: false }));
  m.position.y = 0.02; target.add(m);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xffc400 }));
  cone.rotation.x = Math.PI; cone.position.y = 3.2; target.add(cone); target.userData.cone = cone;
  target.visible = false; scene.add(target);
}

// ───────── 상태 ─────────
const G = {
  state: 'menu', mode: 'free', view: 0, sig: 0, haz: false, belt: false, lights: false, horn: false,
  blinkT: 0, blinkOn: false, sigPeak: 0, chimeT: 0, engT: 0, rules: null, course: null, stall: null, t: 0, hudT: 0, gT: 0, nT: 0,
  ended: false, endT: 0, msgs: [], parkT: 0, startPos: null, said: {}, failT: 0, sensT: 0, finishT: 0,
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
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 무시 */ } };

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
  if (!down) { if (name === 'horn') G.horn = false; return; }
  switch (name) {
    case 'sigL': G.sig = G.sig === -1 ? 0 : -1; G.sigPeak = 0; if (G.sig) G.blinkT = 0; break;
    case 'sigR': G.sig = G.sig === 1 ? 0 : 1; G.sigPeak = 0; if (G.sig) G.blinkT = 0; break;
    case 'haz': G.haz = !G.haz; G.blinkT = 0; break;
    case 'horn': G.horn = true; break;
    case 'belt': G.belt = !G.belt; sound.play(sound.tockBuf, 1.2, 0.6); toast(G.belt ? '안전띠를 맸습니다' : '안전띠를 풀었습니다'); break;
    case 'light': G.lights = !G.lights; sound.tick(true); break;
    case 'engine': veh.toggleEngine(); break;
    case 'hand': veh.hand = !veh.hand; sound.play(sound.tickBuf, 1.0, 0.5); toast(veh.hand ? '주차 브레이크 체결' : '주차 브레이크 해제'); break;
    case 'view': G.view = (G.view + 1) % 3; input.look = 0; applyView(); break;
    case 'cal': if (input.calibrate()) toast('핸들 영점을 맞췄습니다'); else toast('기울기 센서 신호가 없습니다', 'warn'); break;
    case 'pause': pause(); break;
    case 'mute': S.sound = !S.sound; sound.setEnabled(S.sound); saveS(); break;
    case 'gear': if (S.trans === 'auto') { veh.shiftAuto(arg || el.dataset.g); } break;
    case 'mgear': if (S.trans === 'manual') { veh.shiftManual(Number(arg ?? el.dataset.g)); } break;
  }
};

// ───────── 레이아웃/시점 ─────────
function viewSetup() {
  const W = input.W, H = input.H, asp = W / H;
  renderer.setSize(W, H);
  const hf = G.view === 0 ? 92 : 80;
  camera.fov = clamp(2 * Math.atan(Math.tan(hf / 2 * DEG) / asp) / DEG, 40, G.view === 0 ? 64 : 60);
  camera.aspect = asp; camera.updateProjectionMatrix();
  const u = Math.min(H / 100, W / 190);
  game.style.setProperty('--u', u + 'px');
  const mw = Math.min(46 * u, W * 0.2), mh = mw * 0.62;
  const my = (input.mode === 'touch' ? 14 : 26) * u;
  mirrors.layout(W, H, [{ x: 1.5 * u, y: my, w: mw, h: mh }, { x: W - 1.5 * u - mw, y: my, w: mw, h: mh }]);
}
input.onResize = () => viewSetup();
function applyView() {
  camera.layers.set(0);
  if (G.view === 0) { camera.layers.enable(L_COCKPIT); camera.near = 0.05; }
  else { camera.layers.enable(L_EXTERIOR); camera.near = 0.3; }
  game.classList.toggle('cockpitView', G.view === 0);
  viewSetup();
}

// ───────── 세션 ─────────
let seed = (Date.now() % 100000) | 0;
function newSession(mode) {
  G.mode = mode; seed++;
  G.rules = new Rules(world, mode); G.course = null; G.stall = null; target.visible = false;
  G.rules.onFlag = onFlag; G.rules.onTurn = onTurn;
  Object.assign(G, { sig: 0, haz: false, belt: false, lights: false, horn: false, ended: false, endT: 0, t: 0, parkT: 0, said: {}, failT: 0, finishT: 0 });
  veh.trans = S.trans; input.manualMode = S.trans === 'manual';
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
    if (mode === 'test') G.course = new Course(world, rd, seed);
  }
  G.startPos = st;
  veh.reset(st.x, st.z, st.h);
  if (S.trans === 'manual') { veh.mgear = 0; }
  traffic.spawnAll(st.x, st.z);
  G.view = 0; applyView();
  $('gearAuto').style.display = S.trans === 'auto' ? '' : 'none';
  $('gearMan').style.display = S.trans === 'manual' ? '' : 'none';
  $('pClutch').style.display = S.trans === 'manual' ? '' : 'none';
  game.classList.toggle('manual', S.trans === 'manual');
  game.classList.toggle('touchMode', input.mode === 'touch');
  viewSetup();
  $('scoreBox').style.display = mode === 'free' ? 'none' : '';
  $('navBox').style.display = mode === 'test' ? '' : 'none';
  $('warnCnt').textContent = '';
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
  // 사용자 제스처 안: 센서 권한, 소리, 전체화면
  const sensP = input.mode === 'tilt' ? input.enableSensors() : Promise.resolve(false);
  sound.init();
  say(mode === 'test' ? '도로주행 시험을 시작합니다.' : mode === 'park' ? '주차 연습을 시작합니다.' : '자유 주행을 시작합니다.', true);
  if (S.full && isTouch && document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
  }
  requestWake();
  newSession(mode);
  show(null);
  if (input.mode === 'tilt') { G.state = 'calib'; show('calib'); G.sensT = performance.now(); G.sensDenied = false; }
  else G.state = 'play';
  const ok = await sensP;
  if (!ok) G.sensDenied = true;
}
let wake = null;
async function requestWake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* 무시 */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (G.state === 'play' || G.state === 'calib') requestWake(); } else if (G.state === 'play') pause(); });

function show(id) {
  for (const m of document.querySelectorAll('.screen')) m.classList.toggle('on', m.id === id);
  game.classList.toggle('inMenu', !!id && id !== 'calib');
}
function pause() { if (G.state !== 'play') return; G.state = 'pause'; show('pauseM'); G.horn = false; }
function resume() { show(null); G.state = 'play'; last = performance.now(); }

function endSession(title, sub, pass) {
  if (G.ended) return; G.ended = true; G.state = 'result';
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
  if (G.mode !== 'park' && G.rules.moved) return '';
  if (G.mode === 'park' && G.rules.moved) return '';
  if (!G.belt) return '① 안전띠를 매세요 (안전띠 버튼)';
  if (!veh.engineOn) return S.trans === 'auto' ? '② 브레이크를 밟은 채 시동 버튼을 누르세요' : '② 클러치를 끝까지 밟고 시동 버튼을 누르세요';
  if (S.trans === 'auto' && veh.sel !== 'D') return '③ 브레이크를 밟고 기어를 D(주행)로 바꾸세요';
  if (S.trans === 'manual' && veh.mgear !== 1) return '③ 클러치를 밟고 1단을 넣으세요';
  if (veh.hand) return '④ 주차 브레이크를 해제하세요';
  if (G.mode === 'test' && G.sig !== -1) return '⑤ 왼쪽 방향지시등을 켜고 출발하세요';
  if (G.mode === 'park') return '⑤ 노란색 구획에 주차하세요 (후진 주차 권장)';
  return S.trans === 'auto' ? '⑥ 브레이크를 떼고 가속 페달로 천천히 출발' : '⑥ 클러치를 천천히 떼면서 가속 페달을 살짝';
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

// ───────── 프레임 ─────────
let last = performance.now(), acc = 0;
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), qq = new THREE.Quaternion();
const chase = new THREE.Vector3(), chaseL = new THREE.Vector3();

function step(dt) {
  G.t += dt;
  input.update(dt, veh.kmh);
  veh.steerDeg = input.steer; veh.throttle = input.thr; veh.brake = input.brk;
  veh.clutch = S.trans === 'manual' ? input.clu : 0;
  const h = 1 / 120; acc += dt; let n = 0;
  while (acc >= h && n < 10) { veh.step(h); acc -= h; n++; }
  if (n >= 10) acc = 0;
  world.update(dt);
  // AI 교통
  const c = veh.centerPos({}), fx = Math.sin(veh.h), fz = Math.cos(veh.h), lx = Math.cos(veh.h), lz = -Math.sin(veh.h);
  proxy.cx = c.x; proxy.cz = c.z; proxy.wvx = veh.vx * fx + veh.vy * lx; proxy.wvz = veh.vx * fz + veh.vy * lz; proxy.speed = Math.abs(veh.vx);
  traffic.update(dt, proxy);
  for (const hit of traffic.collide(veh)) { sound.crash(hit.imp + 2); buzz(200); G.rules.flag('crash'); }
  for (const e of traffic.events) if (e.type === 'honk') sound.otherHorn(Math.hypot(e.x - c.x, e.z - c.z));
  traffic.events.length = 0;
  // 차량 이벤트
  for (const e of veh.events) {
    switch (e.type) {
      case 'msg': toast(e.text, 'info', 2400); break;
      case 'engineon': G.engT = G.t; break;
      case 'stall': toast('시동이 꺼졌습니다 (엔진 꺼짐)', 'warn'); G.rules.flag('stall', 3); buzz(80); break;
      case 'shift': sound.play(sound.tockBuf, 0.7, 0.7); break;
      case 'grind': sound.grind(); buzz(60); break;
      case 'crash': sound.crash(e.imp); buzz(Math.min(300, 60 + e.imp * 40)); if (e.imp > 1.2) G.rules.flag('crash'); break;
      case 'curb': sound.curb(e.v); buzz(40); if (G.mode !== 'park' || e.v > 1) G.rules.flag('curb', 4); break;
    }
  }
  veh.events.length = 0;
  updateBlink(dt);
  G.rules.update(dt, veh, { sig: G.haz ? 0 : G.sig, belt: G.belt });
  // 안전띠 경고음
  if (veh.engineOn && !G.belt) {
    const moving = Math.abs(veh.kmh) > 9, early = G.t - G.engT < 6;
    if ((moving || early) && G.t > G.chimeT) { sound.chime(1046, 0.22); G.chimeT = G.t + (moving ? 0.9 : 1.3); }
  }
  sound.update(veh, dt, G.horn);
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
  r.position.y = veh.y; r.rotation.set(veh.pitch, 0, veh.roll, 'YXZ');
  for (const w of car.wheels) { if (w.front) w.pivot.rotation.y = veh.delta; w.mesh.rotation.x = veh.spin; }
  const L = car.lamps, bl = G.blinkOn;
  const brakeOn = veh.brake > 0.05;
  L.brakeL.material.opacity = L.brakeR.material.opacity = brakeOn ? 1 : G.lights ? 0.45 : 0;
  const lOn = bl && (G.haz || G.sig === -1), rOn = bl && (G.haz || G.sig === 1);
  L.sigFL.material.opacity = L.sigRL.material.opacity = lOn ? 1 : 0;
  L.sigFR.material.opacity = L.sigRR.material.opacity = rOn ? 1 : 0;
  L.headL.material.opacity = L.headR.material.opacity = G.lights ? 1 : 0.15;
  const rev = veh.trans === 'auto' ? veh.sel === 'R' : veh.mgear === -1;
  L.rev.material.opacity = rev && veh.engineOn ? 1 : 0;
  cockpit.update(veh, input.steer);
  yawG.updateMatrixWorld(true);
}

function placeCamera(dt) {
  const c = yawG.position, h = veh.h, fx = Math.sin(h), fz = Math.cos(h);
  camera.up.set(0, 1, 0);
  if (G.view === 0) {
    tmpV.copy(EYE); car.root.localToWorld(tmpV); camera.position.copy(tmpV);
    const look = input.look * DEG + clamp(-input.steer / 470, -1, 1) * 0.12 * clamp(1 - Math.abs(veh.kmh) / 60, 0, 1);
    eul.set(-0.08 - veh.pitch * 0.5, h + Math.PI + look, -veh.roll * 0.5, 'YXZ');
    camera.quaternion.setFromEuler(eul);
  } else if (G.view === 1) {
    const yaw = h + input.look * DEG;
    const dist = 7.0, hgt = 2.6;
    tmpV.set(c.x - Math.sin(yaw) * dist, hgt + veh.y, c.z - Math.cos(yaw) * dist);
    if (chase.lengthSq() === 0 || G.snapCam) { chase.copy(tmpV); G.snapCam = false; }
    chase.x = damp(chase.x, tmpV.x, 7, dt); chase.y = damp(chase.y, tmpV.y, 7, dt); chase.z = damp(chase.z, tmpV.z, 7, dt);
    camera.position.copy(chase);
    chaseL.set(c.x + fx * 2.5, 1.0 + veh.y, c.z + fz * 2.5);
    camera.lookAt(chaseL);
  } else {
    const hgt = 19;
    camera.position.set(c.x - fx * 3.5, hgt, c.z - fz * 3.5);
    camera.up.set(fx, 0, fz);
    camera.lookAt(c.x + fx * 1.5, 0, c.z + fz * 1.5);
  }
  camera.updateMatrixWorld();
  world.sky.position.copy(camera.position);
}

function placeSun() {
  if (!sun.castShadow) return;
  const c = yawG.position;
  // 빛 공간에서 텍셀 단위로 맞춰 그림자 떨림 방지
  const fwd = tmpV.copy(SUN).negate(), right = tmpV2.set(0, 1, 0).cross(fwd).normalize(), up = new THREE.Vector3().crossVectors(fwd, right);
  const texel = (2 * SH_E) / SH_N;
  const tx = new THREE.Vector3(c.x + Math.sin(veh.h) * SH_E * 0.35, 0, c.z + Math.cos(veh.h) * SH_E * 0.35);
  const a = tx.dot(right), b = tx.dot(up);
  tx.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
  sun.target.position.copy(tx); sun.position.copy(tx).addScaledVector(SUN, 200);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
}

function updateHud(dt) {
  if (!G.rules) return;
  G.hudT -= dt; G.gT -= dt; G.nT -= dt;
  const kmh = Math.abs(veh.kmh);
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
    const gl = S.trans === 'auto' ? veh.sel : String(veh.mgear);
    document.querySelectorAll('[data-btn="gear"],[data-btn="mgear"]').forEach(b => b.classList.toggle('act', b.dataset.g === gl));
    if (G.mode !== 'free' && G.rules) { $('scoreN').textContent = G.mode === 'park' ? `${Math.max(0, 240 - G.parkT).toFixed(0)}s` : G.rules.score; }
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
  $('wheelImg').style.transform = wr; $('tiltWheel').style.transform = wr;
  for (const [k, id] of [['gas', 'pGas'], ['brake', 'pBrake'], ['clutch', 'pClutch']]) {
    const v = input.pedVal[k]; const el = $(id);
    el.firstElementChild.style.transform = `scaleY(${v.toFixed(3)})`;
    el.classList.toggle('down', v > 0.02);
  }
  // 계기판/내비 캔버스
  if (G.view === 0 && G.gT <= 0) {
    G.gT = 1 / 15;
    cockpit.drawGauges({ kmh: veh.kmh, rpm: veh.rpm, gear: veh.gearLabel, odo: veh.odo, blinkOn: G.blinkOn, sig: G.haz ? 2 : G.sig, hand: veh.hand, belt: G.belt, engineOn: veh.engineOn, lights: G.lights, abs: veh.brake > 0.9 && Math.abs(veh.kmh) > 8 });
  }
  if (G.view === 0 && G.nT <= 0) {
    G.nT = 1 / 6;
    const c = yawG.position, ni = G.mode === 'test' ? navInfo() : null;
    cockpit.drawNav({ x: c.x, z: c.z, h: veh.h, navText: ni ? (ni.final ? '목적지' : ni.text) : G.mode === 'park' ? '주차 연습' : '자유 주행', navDist: ni ? Math.round(ni.dist) + 'm' : '', limit: Math.round(G.rules.limit * 3.6), target: G.stall ? [G.stall.x, G.stall.z] : null }, world, G.course ? G.course.polyline(c.x, c.z) : null);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (G.state === 'play') step(dt);
  else if (G.state === 'calib') {
    input.update(dt, 0);
    const alive = input.tiltAlive;
    $('calibState').textContent = alive ? (input.tilt.flat ? '휴대폰이 너무 눕혀져 있어요. 화면이 보이도록 세워 주세요.' : '센서 연결됨 ✔  휴대폰을 반듯하게 든 채 아래 버튼을 누르세요.') : '기울기 센서를 기다리는 중…';
    if (!alive && performance.now() - G.sensT > 2500) $('calibState').textContent = G.sensDenied ? '센서 사용이 거부되었습니다. (아이폰: Safari를 완전히 닫고 다시 열어 \'허용\'을 누르세요) 지금은 터치 핸들을 사용하세요.' : '센서 신호가 없습니다. 휴대폰(HTTPS 주소)에서 열었는지 확인하거나 터치 핸들을 사용하세요.';
    sound.update(veh, dt, false);
  }
  if (G.state === 'menu') { // 메뉴 배경: 천천히 도는 카메라
    const t = now / 1000 * 0.05;
    camera.position.set(Math.cos(t) * 120, 60, Math.sin(t) * 120);
    camera.up.set(0, 1, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    world.sky.position.copy(camera.position);
    world.update(dt);
  } else {
    placeCar(dt);
    placeCamera(dt);
  }
  yawG.visible = G.state !== 'menu';
  if (G.state !== 'menu') updateHud(dt);
  placeSun();
  if (G.view === 0 && G.state !== 'menu' && S.mirrors) mirrors.render(car.root, true);
  else if (G.state !== 'menu' && S.mirrors) { /* 룸미러는 1인칭에서만 */ }
  renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  if (G.view === 0 && G.state !== 'menu' && S.mirrors) mirrors.renderOverlay();
  target.userData.cone.position.y = 3.0 + Math.sin(now / 300) * 0.25;
  if (window.__stats) window.__stats(dt);
}

// ───────── 메뉴/설정 UI ─────────
function fillSettings() {
  $('sTrans').value = S.trans; $('sSteer').value = S.steer; $('sSens').value = S.sens; $('sQual').value = S.quality;
  $('sTraf').value = S.traffic; $('sColor').value = S.color; $('sSound').checked = S.sound; $('sMirror').checked = S.mirrors; $('sVoice').checked = S.voice;
  $('sSensV').textContent = Number(S.sens).toFixed(2);
}
function readSettings() {
  const old = { ...S };
  S.trans = $('sTrans').value; S.steer = $('sSteer').value; S.sens = Number($('sSens').value); S.quality = $('sQual').value;
  S.traffic = $('sTraf').value; S.color = $('sColor').value; S.sound = $('sSound').checked; S.mirrors = $('sMirror').checked; S.voice = $('sVoice').checked;
  saveS();
  input.sens = S.sens; input.mode = S.steer; input.manualMode = S.trans === 'manual'; sound.setEnabled(S.sound);
  car.paintMat.color.set(S.color); cockpit.setPaint(S.color);
  game.classList.toggle('touchMode', input.mode === 'touch');
  viewSetup();
  return old.quality !== S.quality || old.traffic !== S.traffic;
}
$('sSens').addEventListener('input', () => { $('sSensV').textContent = Number($('sSens').value).toFixed(2); input.sens = Number($('sSens').value); });
let setFrom = 'menu';
for (const b of document.querySelectorAll('[data-go]')) {
  b.addEventListener('click', () => {
    const go = b.dataset.go;
    if (go === 'test' || go === 'free' || go === 'park') startMode(go);
    else if (go === 'settings') { setFrom = G.state === 'pause' ? 'pauseM' : 'menu'; fillSettings(); show('setM'); }
    else if (go === 'setDone') { const reload = readSettings(); if (reload) { location.reload(); return; } show(setFrom); }
    else if (go === 'help') show('helpM');
    else if (go === 'menu') { G.state = 'menu'; show('menu'); sound.setEnabled(false); setTimeout(() => sound.setEnabled(S.sound), 50); veh.stopEngine(); veh.starting = 0; }
    else if (go === 'resume') resume();
    else if (go === 'retry') startMode(G.mode);
    else if (go === 'recal') { show('calib'); G.state = 'calib'; G.sensT = performance.now(); }
    else if (go === 'calibDone') { input.calibrate(); show(null); G.state = 'play'; last = performance.now(); toast('핸들 영점 완료 — 휴대폰을 핸들처럼 돌려 조향하세요'); }
    else if (go === 'useTouch') { input.mode = 'touch'; game.classList.add('touchMode'); viewSetup(); show(null); G.state = 'play'; }
    else if (go === 'reset') { veh.reset(G.startPos.x, G.startPos.z, G.startPos.h); G.snapCam = true; resume(); }
    else if (go === 'freeOn') { G.mode = 'free'; G.rules.mode = 'free'; G.ended = false; $('scoreBox').style.display = 'none'; $('navBox').style.display = 'none'; target.visible = false; show(null); G.state = 'play'; }
  });
}
input.bindTouch({
  gas: $('pGas'), brake: $('pBrake'), clutch: $('pClutch'), wheel: $('wheelPad'), look: $('lookSurf'),
  buttons: [...document.querySelectorAll('[data-btn]')],
});

// 시작
applyView();
viewSetup();
$('loading').classList.remove('on');
show('menu');
requestAnimationFrame(frame);
window.__game = { G, veh, world, traffic, input, renderer, scene, camera, S, startMode, sound, step, newSession };
