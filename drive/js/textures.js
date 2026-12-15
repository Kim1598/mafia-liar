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

function noiseFill(g, S, base, amp, seed, speck = 0) {
  const img = g.createImageData(S, S), r = rng(seed), d = img.data;
  for (let i = 0; i < S * S; i++) {
    const n = (r() - 0.5) * amp + (r() < speck ? amp * 1.2 : 0);
    d[i * 4] = base[0] + n; d[i * 4 + 1] = base[1] + n; d[i * 4 + 2] = base[2] + n; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
// 이음새 없는 반복을 위해 경계를 넘는 도형은 9번 그린다
function tiled(S, fn) { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) fn(dx, dy); }

export function asphaltTex() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(11);
  noiseFill(g, S, [66, 67, 70], 26, 3, 0.02);
  for (let k = 0; k < 14; k++) {
    const x = r() * S, y = r() * S, a = 20 + r() * 80, b = 10 + r() * 40, rot = r() * 3, al = 0.05 + r() * 0.1;
    tiled(S, (dx, dy) => { g.fillStyle = `rgba(28,28,30,${al})`; g.beginPath(); g.ellipse(x + dx, y + dy, a, b, rot, 0, Math.PI * 2); g.fill(); });
  }
  for (let k = 0; k < 7; k++) {
    const pts = []; let x = r() * S, y = r() * S; pts.push([x, y]);
    for (let s = 0; s < 9; s++) { x += r() * 34 - 17; y += r() * 34 - 17; pts.push([x, y]); }
    tiled(S, (dx, dy) => { g.strokeStyle = 'rgba(30,30,30,0.35)'; g.lineWidth = 1.2; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy))); g.stroke(); });
  }
  return toTex(c);
}

export function paverTex() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#8b8580'; g.fillRect(0, 0, S, S);
  const bw = 64, bh = 32;
  for (let row = 0; row < S / bh; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < S + bw; x += bw) {
      const warm = r() < 0.5;
      const v = 150 + r() * 30;
      g.fillStyle = warm ? `rgb(${v + 22},${v - 2},${v - 12})` : `rgb(${v},${v},${v + 2})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const img = g.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return toTex(c);
}

export function grassTex() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d'), r = rng(9);
  noiseFill(g, S, [86, 116, 58], 30, 4);
  for (let k = 0; k < 700; k++) {
    const x = r() * S, y = r() * S;
    g.strokeStyle = r() < 0.5 ? 'rgba(60,90,35,0.5)' : 'rgba(130,160,80,0.45)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 3 - 1.5, y - 3 - r() * 4); g.stroke();
  }
  return toTex(c);
}

export function concreteTex() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  noiseFill(g, S, [176, 174, 168], 14, 8);
  g.strokeStyle = 'rgba(90,90,90,0.45)'; g.lineWidth = 2;
  for (let i = 0; i <= S; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  return toTex(c);
}

export function dirtTex() {
  const S = 256, c = canvas(S, S), g = c.getContext('2d');
  noiseFill(g, S, [184, 160, 122], 26, 12, 0.03);
  return toTex(c);
}

// 건물 외벽: 4베이 x 4층, 벽 부분은 밝게 (정점색으로 틴트)
export function facadeTex(kind) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(kind.length * 31 + 7);
  const C = 128;
  if (kind === 'office') {
    for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
      for (let p = 0; p < 2; p++) {
        const x = bx * C + p * 64, y = fy * C;
        const gr = g.createLinearGradient(x, y, x + 40, y + C);
        const l = r() * 25;
        gr.addColorStop(0, `rgb(${70 + l},${110 + l},${135 + l})`);
        gr.addColorStop(0.55, `rgb(${40 + l},${70 + l},${92 + l})`);
        gr.addColorStop(1, `rgb(${95 + l},${130 + l},${150 + l})`);
        g.fillStyle = gr; g.fillRect(x, y, 64, C);
      }
    }
    g.fillStyle = '#cfd6da';
    for (let i = 0; i <= S; i += 64) g.fillRect(i - 2, 0, 4, S);
    for (let fy = 0; fy < 4; fy++) { g.fillRect(0, fy * C + C - 18, S, 18); }
  } else if (kind === 'apt') {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
      const x = bx * C, y = fy * C;
      // 큰 거실창 + 작은 창
      g.fillStyle = '#3d4a55'; g.fillRect(x + 10, y + 30, 70, 70);
      g.fillStyle = 'rgba(160,190,210,0.55)'; g.fillRect(x + 12, y + 32, 30, 66);
      g.fillStyle = '#e8e4dc'; g.fillRect(x + 44, y + 30, 3, 70);
      g.fillStyle = '#3d4a55'; g.fillRect(x + 92, y + 40, 26, 40);
      // 발코니 난간
      g.fillStyle = '#c9c4ba'; g.fillRect(x, y + 98, C, 10);
      g.fillStyle = 'rgba(120,120,120,0.35)'; g.fillRect(x, y + 108, C, 3);
    }
  } else if (kind === 'house') {
    g.fillStyle = '#efe6d8'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,110,90,${r() * 0.12})`; g.fillRect(r() * S, r() * S, 16, 6); }
    for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
      const x = bx * C, y = fy * C;
      g.fillStyle = '#fbfaf7'; g.fillRect(x + 28, y + 32, 72, 62);
      g.fillStyle = '#34404a'; g.fillRect(x + 33, y + 37, 62, 52);
      g.fillStyle = 'rgba(170,195,215,0.5)'; g.fillRect(x + 35, y + 39, 28, 48);
      g.fillStyle = '#fbfaf7'; g.fillRect(x + 62, y + 37, 3, 52);
    }
  } else { // school / generic
    g.fillStyle = '#f0ebe2'; g.fillRect(0, 0, S, S);
    for (let fy = 0; fy < 4; fy++) {
      g.fillStyle = '#c8bfb2'; g.fillRect(0, fy * C + 112, S, 16);
      for (let bx = 0; bx < 4; bx++) {
        const x = bx * C, y = fy * C;
        g.fillStyle = '#2f3b46'; g.fillRect(x + 8, y + 26, 112, 72);
        g.fillStyle = 'rgba(180,205,220,0.45)'; g.fillRect(x + 10, y + 28, 50, 68);
        g.fillStyle = '#f0ebe2'; g.fillRect(x + 62, y + 26, 4, 72);
      }
    }
  }
  return toTex(c);
}

// 상가 간판 아틀라스 (16줄)
export const SHOPS = [
  ['편의점', '#1f8a4c', '#fff'], ['카페', '#5b3a29', '#f6e7d0'], ['약국', '#2bb673', '#fff'], ['치킨', '#f2b705', '#2a1a00'],
  ['병원', '#1d5fbf', '#fff'], ['은행', '#0b3d6b', '#ffd54a'], ['분식', '#e94e3c', '#fff'], ['마트', '#ff7a00', '#fff'],
  ['부동산', '#2e2e2e', '#ffe066'], ['학원', '#7b3fbf', '#fff'], ['미용실', '#d6336c', '#fff'], ['꽃집', '#f7f3ea', '#c2185b'],
  ['안경원', '#00796b', '#fff'], ['베이커리', '#8d5524', '#fff4e0'], ['서점', '#1b1f3b', '#f4d35e'], ['세탁소', '#3a86ff', '#fff'],
];
export function signboardTex() {
  const W = 512, H = 1024, c = canvas(W, H), g = c.getContext('2d');
  SHOPS.forEach(([t, bg, fg], i) => {
    const y = i * 64;
    g.fillStyle = bg; g.fillRect(0, y, W, 64);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y, W, 6);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y + 58, W, 6);
    g.fillStyle = fg; g.font = `800 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, W / 2, y + 33);
  });
  const t = toTex(c, false); t.generateMipmaps = true;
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
  const c = canvas(512, 256), g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    const x = (i % 4) * 128, y = Math.floor(i / 4) * 128;
    g.fillStyle = '#2b4c7e'; g.font = `800 50px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${101 + i}`, x + 64, y + 50);
    g.font = `700 30px ${FONT}`; g.fillText('동', x + 64, y + 96);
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
