// 스킨 연장통: 그림을 텍스처로 묶고, 총 옆면에 입히고, 그림 인형을 세상에 세운다
import * as T from '../../lib/three.module.min.js';
import { canvas } from './brush.js';
import { X } from '../shape.js';
const ctx = v => v.getContext('2d', { willReadFrequently: true });
export const texOf = (v, rep) => { const t = new T.CanvasTexture(v); t.colorSpace = T.NoColorSpace; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; if (rep) t.wrapS = T.RepeatWrapping; return t; };
// 총 옆면 그림: 앞 z0 ~ 뒤 z1, 아래 y0 ~ 위 y1. 그릴 때는 총구가 오른쪽이다
export const panel = (w, h, z0, z1, y0, y1, draw) => { let p; return () => { if (p) return p; const v = canvas(w, h); draw(ctx(v), w, h); return p = { t: texOf(v), r: [z1, y0, 1 / (z0 - z1), 1 / (y1 - y0)] }; }; };

// 갈아입히기: 원래 총 모양 그대로 두고 빛깔과 옆면 그림, 장식만 바꾼다. map: { 재료 이름: 새 빛깔 }, em: 빛나는 곳의 색
export const BASE = {}; // 원래 총들 (guns.js가 채운다)
export const dress = (id, map, em, extra) => s => { const L = new Map(Object.entries(map).map(([k, v]) => [X[k], v])), q = [((em >> 16) & 255) / 255, ((em >> 8) & 255) / 255, (em & 255) / 255]; s.pal = m => L.get(m) || (m[5] > 0 ? [...q, ...m.slice(3)] : m); BASE[id].make(s); s.pal = null; if (extra) extra(s); };
