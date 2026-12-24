// 절차적 캔버스 텍스처 (외부 이미지 없이 생성)
import * as THREE from '../lib/three.module.min.js';
import { rng } from './util.js';

export const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "WenQuanYi Zen Hei", sans-serif';
export let ANISO = 4;
export const setAniso = a => { ANISO = a; };

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function toTex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = ANISO;
  return t;
}

// 교통표지 아틀라스 (4x4, 셀 128px)
export const SIGN = { L50: 0, L30: 1, L60: 2, CHILD: 3, ZONE: 4, XWALK: 6, PARK: 8, STOP: 9, L40: 10, NOUTURN: 11 };
export function signTex() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  const cell = (i) => [(i % 4) * 128, Math.floor(i / 4) * 128];
  const limit = (i, n) => {
    const [x, y] = cell(i);
    g.fillStyle = '#d7261e'; g.beginPath(); g.arc(x + 64, y + 64, 60, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 64, y + 64, 45, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = `800 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + 64, y + 67);
  };
  limit(SIGN.L50, '50'); limit(SIGN.L30, '30'); limit(SIGN.L60, '60'); limit(SIGN.L40, '40');
  { // 어린이 보호 (삼각)
    const [x, y] = cell(SIGN.CHILD);
    g.fillStyle = '#d7261e'; g.beginPath(); g.moveTo(x + 64, y + 6); g.lineTo(x + 124, y + 116); g.lineTo(x + 4, y + 116); g.closePath(); g.fill();
    g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(x + 64, y + 24); g.lineTo(x + 108, y + 106); g.lineTo(x + 20, y + 106); g.closePath(); g.fill();
    g.fillStyle = '#111';
    for (const [cx, s] of [[52, 1], [76, 0.85]]) {
      g.beginPath(); g.arc(x + cx, y + 58, 7 * s, 0, Math.PI * 2); g.fill();
      g.fillRect(x + cx - 5 * s, y + 66, 10 * s, 22 * s);
      g.fillRect(x + cx - 5 * s, y + 86, 4 * s, 14 * s); g.fillRect(x + cx + 1 * s, y + 86, 4 * s, 14 * s);
    }
  }
  { // 어린이 보호구역 글자판 (2칸)
    const [x, y] = cell(SIGN.ZONE);
    g.fillStyle = '#ffd400'; g.fillRect(x + 4, y + 24, 248, 80);
    g.strokeStyle = '#111'; g.lineWidth = 5; g.strokeRect(x + 8, y + 28, 240, 72);
    g.fillStyle = '#111'; g.font = `800 38px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('어린이 보호구역', x + 128, y + 66);
  }
  { // 횡단보도
    const [x, y] = cell(SIGN.XWALK);
    g.fillStyle = '#1d5fbf'; g.fillRect(x + 8, y + 8, 112, 112);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + 64, y + 16); g.lineTo(x + 112, y + 108); g.lineTo(x + 16, y + 108); g.closePath(); g.fill();
    g.fillStyle = '#111';
    g.beginPath(); g.arc(x + 66, y + 50, 7, 0, Math.PI * 2); g.fill();
    g.fillRect(x + 61, y + 58, 10, 24);
    g.save(); g.translate(x + 63, y + 82); g.rotate(0.35); g.fillRect(-2, 0, 5, 18); g.restore();
    g.save(); g.translate(x + 69, y + 82); g.rotate(-0.35); g.fillRect(-2, 0, 5, 18); g.restore();
    for (let k = 0; k < 4; k++) g.fillRect(x + 34 + k * 17, y + 100, 9, 6);
  }
  { // 주차
    const [x, y] = cell(SIGN.PARK);
    g.fillStyle = '#1d5fbf'; g.fillRect(x + 8, y + 8, 112, 112);
    g.fillStyle = '#fff'; g.font = `900 84px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', x + 64, y + 68);
  }
  { // 정지 (역삼각)
    const [x, y] = cell(SIGN.STOP);
    g.fillStyle = '#d7261e'; g.beginPath(); g.moveTo(x + 4, y + 12); g.lineTo(x + 124, y + 12); g.lineTo(x + 64, y + 120); g.closePath(); g.fill();
    g.fillStyle = '#fff'; g.font = `800 34px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('정지', x + 64, y + 46);
  }
  { // 유턴 금지
    const [x, y] = cell(SIGN.NOUTURN);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 64, y + 64, 58, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#111'; g.lineWidth = 9; g.beginPath(); g.moveTo(x + 76, y + 96); g.lineTo(x + 76, y + 52); g.arc(x + 62, y + 52, 14, 0, Math.PI, true); g.lineTo(x + 48, y + 80); g.stroke();
    g.fillStyle = '#111'; g.beginPath(); g.moveTo(x + 36, y + 78); g.lineTo(x + 60, y + 78); g.lineTo(x + 48, y + 96); g.closePath(); g.fill();
    g.strokeStyle = '#d7261e'; g.lineWidth = 11; g.beginPath(); g.arc(x + 64, y + 64, 52, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(x + 27, y + 27); g.lineTo(x + 101, y + 101); g.stroke();
  }
  const t = toTex(c, false);
  return t;
}
// 아틀라스 셀 UV [u0, v0, u1, v1] (three는 flipY라 v=1이 위)
export function cellUV(i, wcells = 1) {
  const x = (i % 4) / 4, y = Math.floor(i / 4) / 4;
  return [x, 1 - y - 0.25, x + 0.25 * wcells, 1 - y];
}

// 아파트 동 번호
export function aptNumTex() {
  const c = canvas(1024, 512), g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 256;
    g.fillStyle = '#1d3557'; g.font = `900 128px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${101 + i}`, x + 128, y + 92);
    g.font = `800 66px ${FONT}`; g.fillText('동', x + 128, y + 200);
  }
  return toTex(c, false);
}

// 신호등 좌회전 화살표 (흰색, 알파)
export function arrowTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(8, 32); g.lineTo(28, 14); g.lineTo(28, 25); g.lineTo(54, 25); g.lineTo(54, 39); g.lineTo(28, 39); g.lineTo(28, 50); g.closePath(); g.fill();
  const t = toTex(c, false); return t;
}

// 부드러운 빛 번짐
export function glowTex() {
  const c = canvas(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return toTex(c, false);
}

// 노면 문자 (어린이보호구역 등)
export function roadTextTex() {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.scale(1, 1.9); g.font = `800 62px ${FONT}`; g.fillText('어린이', 128, 33); g.fillText('보호구역', 384, 33); g.restore();
  g.save(); g.scale(1, 1.9); g.font = `800 86px ${FONT}`; g.fillText('30', 128, 100); g.fillText('천천히', 384, 100); g.restore();
  return toTex(c, false);
}
