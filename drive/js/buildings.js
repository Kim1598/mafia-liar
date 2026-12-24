// 도시 건물의 모양: 외벽 면, 상가 1층(유리·기둥·간판·차양), 위층 간판, 옥상 설비
import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder } from './util.js';
import { WALL, BLANK, SHOP, GROUND, boardUV, shopTag } from './facade.js';

export const GF = 4.4; // 상가 1층 높이
const DARK = 0x2b2e31, STONE = [0xb9b2a6, 0x8f8a82, 0x55575a, 0xd6d2c8], ROOF = [0x5f8a6c, 0x5f8a6c, 0x8d8d88, 0x7d8580];

export class Buildings {
  constructor(r, y0) { Object.assign(this, { r, Y: y0, walls: {}, sid: 1, beacons: [] }); for (const k of ['roof', 'mass', 'trim', 'boards', 'shops']) this[k] = new GeoBuilder(); }
  wall(kind) { return this.walls[kind] || (this.walls[kind] = new GeoBuilder()); }
  quad(B, p, n, uv, color) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return B.add(g, { color });
  }
  // 세로로 선 판. 밖에서 볼 때 오른쪽이 +u. (nx, nz) = 바라보는 쪽
  panel(B, x, y, z, nx, nz, w, h, [u0, v0, u1, v1], color = 0xffffff) { const a = nz * w / 2, b = -nx * w / 2, t = h / 2; return this.quad(B, [[x - a, y - t, z - b], [x + a, y - t, z + b], [x + a, y + t, z + b], [x - a, y + t, z - b]], [nx, 0, nz], [u0, v0, u1, v0, u1, v1, u0, v1], color); }

  // 네 면의 이름: n s w e. shops: 상가가 있는 면, plain: 창 없는 면, base: 바닥 단 높이
  add(x0, z0, x1, z1, floors, style, tint, { shops = [], plain = [], base = 0.5, roof = null } = {}) {
    const r = this.r, Y = this.Y, [bw, fh] = WALL[style].bay, uo = r.int(0, 60) * 4, bl = BLANK[style], v0 = shops.length ? GF : base, H = v0 + floors * fh + (style === 'office' ? 0 : 0.35), B = this.wall(style), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const S = { n: [x1, z0, x0, z0, 0, -1], s: [x0, z1, x1, z1, 0, 1], w: [x0, z0, x0, z1, -1, 0], e: [x1, z1, x1, z0, 1, 0] }, BL = [bl[0], bl[1], bl[0], bl[1], bl[0], bl[1], bl[0], bl[1]];
    for (const f in S) {
      const [ax, az, bx, bz, nx, nz] = S[f], len = Math.hypot(bx - ax, bz - az), tx = nz, tz = -nx, n = [nx, 0, nz], nb = Math.max(1, Math.round(len / bw)), uv = [uo, 0, uo + nb / 4, 0, uo + nb / 4, floors / 4, uo, floors / 4];
      const F = { len, nx, nz, tx, tz, at: (u, out) => [ax + tx * u + nx * out, az + tz * u + nz * out], box: (G, u, y, out, w, h, d, color, o) => { const [x, z] = F.at(u, out); G.box(Math.abs(tx) * w + Math.abs(nx) * d, h, Math.abs(tz) * w + Math.abs(nz) * d, { x, y: Y + y, z, color, ...o }); }, panel: (G, u, y, out, w, h, q, color) => { const [x, z] = F.at(u, out); return this.panel(G, x, Y + y, z, nx, nz, w, h, q, color); } };
      const rect = (a, b, q) => this.quad(B, [[ax, Y + a, az], [bx, Y + a, bz], [bx, Y + b, bz], [ax, Y + b, az]], n, q, tint), pl = plain.includes(f), shop = shops.includes(f);
      if (pl && style === 'apt') { const u = bl[0]; rect(0, v0, BL); rect(v0, v0 + floors * fh, [u, 0, u, 0, u, floors / 4, u, floors / 4]); rect(v0 + floors * fh, H, BL); } else if (pl) rect(0, H, BL); else { // 아파트 옆벽은 층 줄만 보인다
        if (!shop && v0 > 0) rect(0, v0, BL); rect(v0, v0 + floors * fh, uv); if (H > v0 + floors * fh) rect(v0 + floors * fh, H, BL); }
      if (shop) this.shopRow(F, tint);
      if (shop) this.signs(F, floors, fh, H);
      if (style !== 'office' && style !== 'apt') { // 빗물받이 홈통, 실외기, 층 띠
        F.box(this.trim, 0.16, (H + (shop ? GF : 0)) / 2, 0.07, 0.11, H - (shop ? GF : 0), 0.11, 0x8d9296);
        if (!shop && !pl) for (let k = 0; k < len / 7; k++) { const fl = r.int(0, floors - 1), u = (r.int(0, nb - 1) + 0.5) * len / nb; F.box(this.trim, u, v0 + fl * fh + 0.42, 0.2, 0.84, 0.6, 0.32, 0xd6d8d6); F.box(this.trim, u + 0.12, v0 + fl * fh + 0.42, 0.365, 0.44, 0.44, 0.01, 0x54585b); }
      }
      if (style === 'house' && !pl) F.box(this.trim, len / 2, v0 + floors * fh + 0.1, 0.06, len + 0.12, 0.22, 0.14, 0xd8d4ca);
      if (style === 'tile' || style === 'school') for (let k = 1; k <= floors; k += 2) F.box(this.trim, len / 2, v0 + k * fh, 0.05, len + 0.1, 0.14, 0.12, 0xc3c2bc);
    }
    this.quad(this.roof, [[x0, Y + H, z1], [x1, Y + H, z1], [x1, Y + H, z0], [x0, Y + H, z0]], [0, 1, 0], [x0 / 5, z1 / 5, x1 / 5, z1 / 5, x1 / 5, z0 / 5, x0 / 5, z0 / 5], roof ?? (style === 'office' || style === 'school' ? 0x9a9a96 : r.pick(ROOF)));
    const M = this.mass, ph = style === 'office' ? 1.6 : 0.95, pt = 0.24, pc = style === 'office' ? 0x7f8a91 : style === 'panel' ? 0x9b9d9e : 0xd2cec5, py = Y + H + ph / 2 - 0.02;
    M.box(x1 - x0, ph, pt, { x: cx, y: py, z: z0 + pt / 2, color: pc }); M.box(x1 - x0, ph, pt, { x: cx, y: py, z: z1 - pt / 2, color: pc }); M.box(pt, ph, z1 - z0, { x: x0 + pt / 2, y: py, z: cz, color: pc }); M.box(pt, ph, z1 - z0, { x: x1 - pt / 2, y: py, z: cz, color: pc });
    this.rooftop(x0, z0, x1, z1, Y + H, style);
    if (style === 'office') { for (let y = v0 + 4 * fh; y < H - 2; y += 4 * fh) M.box(x1 - x0 + 0.34, 0.3, z1 - z0 + 0.34, { x: cx, y: Y + y, z: cz, color: 0x98a2a8 }); for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) M.box(0.5, H + 0.8, 0.5, { x: a, y: Y + H / 2 + 0.4, z: b, color: 0x87929a }); }
    if (style === 'apt') for (const q of [0.0106, 0.25, 0.5, 0.75, 0.9894]) M.box(1.1, H, z1 - z0 + 0.7, { x: x0 + (x1 - x0) * q, y: Y + H / 2, z: cz, color: 0xe2ded5 });
    return H;
  }

  shopRow(F, tint) {
    const r = this.r, n = Math.max(1, Math.round(F.len / 5)), w = F.len / n, band = r.pick([DARK, 0xd4d1c9, 0x7e8488, 0x5e4a3d]), col = r.pick(STONE); void tint; let last = -1;
    F.box(this.mass, F.len / 2, GF - 0.5, -0.1, F.len, 1.02, 0.4, band); F.box(this.mass, F.len / 2, 0.06, -0.12, F.len, 0.12, 0.42, 0x77736b);
    for (let k = 0; k <= n; k++) F.box(this.mass, Math.min(F.len - 0.2, Math.max(0.2, k * w)), 1.72, -0.02, k % 2 ? 0.3 : 0.46, 3.4, 0.5, col);
    for (let k = 0; k < n; k++) {
      const c = (k + 0.5) * w, gw = w - 0.36; let i; do i = r.int(0, GROUND - 1); while (i === last); last = i;
      const shut = r() < 0.06, type = shut ? 4 : SHOP[i][3]; shopTag(F.panel(this.shops, c, 1.72, -0.27, gw, 3.4, [0, 0, gw, 3.4]), this.sid++, type, gw);
      if (shut && r() < 0.5) continue;
      const sw = Math.min(5.6, w * r.range(0.8, 0.95)), sh = r.range(0.7, 0.84); F.box(this.trim, c, GF - 0.5, 0.16, sw + 0.06, sh + 0.06, 0.18, DARK); F.panel(this.boards, c, GF - 0.5, 0.256, sw, sh, boardUV(i, 0, sw / sh));
      if (r() < 0.32) this.awning(F, c, w * 0.88, r.pick([0xa8322a, 0x2f6b4a, 0x27466e, 0x6a5a48, 0x8a6a2a, 0x3a3d40]), r() < 0.45);
      if (r() < 0.42) this.hang(F, (k + 0.94) * w, GF + 0.62, 0.86, 0.86, boardUV(i, 2));
    }
  }
  // 벽에서 튀어나온 양면 간판
  hang(F, u, y, w, h, uv) { const [x, z] = F.at(u, 0.24 + w / 2), Y = this.Y; F.box(this.trim, u, y, 0.24 + w / 2, 0.16, h + 0.05, w + 0.05, DARK); F.box(this.trim, u, y + h * 0.3, 0.13, 0.06, 0.06, 0.26, 0x6b7074); F.box(this.trim, u, y - h * 0.3, 0.13, 0.06, 0.06, 0.26, 0x6b7074); for (const s of [1, -1]) this.panel(this.boards, x + F.tx * s * 0.086, Y + y, z + F.tz * s * 0.086, F.tx * s, F.tz * s, w, h, uv); }
  signs(F, floors, fh, H) {
    const r = this.r; for (let f = 1; f <= Math.min(3, floors - 1); f++) if (r() < 0.55 && F.len > 9) { const i = r.int(GROUND, SHOP.length - 1), sw = Math.min(F.len - 2, r.range(3, 5.2)), u = r.range(sw / 2 + 0.7, F.len - sw / 2 - 0.7); F.box(this.trim, u, GF + f * fh + 0.16, 0.09, sw + 0.06, 0.8, 0.16, DARK); F.panel(this.boards, u, GF + f * fh + 0.16, 0.176, sw, 0.74, boardUV(i, 0, sw / 0.74)); }
    for (const s of [0, 1]) if (r() < 0.36 && floors > 1) { const h = r.range(2.6, 3.5), i = r.int(GROUND - 4, SHOP.length - 1), y = Math.min(H - h / 2 - 0.3, GF + 1.35 + h / 2 + r() * 2.2); this.hang(F, s ? F.len - 0.55 : 0.75, y, h / 4, h, boardUV(i, 1)); }
  }
  // 천막: 비스듬한 윗면과 앞자락. 줄무늬면 두 색을 번갈아
  awning(F, u, w, color, stripe) {
    const Y = this.Y, n = stripe ? Math.max(5, Math.round(w / 0.55)) | 1 : 1, P = (a, y, o) => { const [x, z] = F.at(a, o); return [x, Y + y, z]; }, { nx, nz } = F, up = [nx * 0.45, 0.89, nz * 0.45], fr = [nx, 0, nz], z8 = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) { const a = u - w / 2 + w * k / n, b = a + w / n, c = k % 2 ? 0xeeeae0 : color, A = P(a, 3.36, 0.24), D = P(b, 3.36, 0.24), E = P(a, 2.86, 1.2), G = P(b, 2.86, 1.2), e = P(a, 2.66, 1.2), g = P(b, 2.66, 1.2); this.quad(this.trim, [E, G, D, A], up, z8, c); this.quad(this.trim, [e, g, G, E], fr, z8, c); this.quad(this.trim, [A, D, G, E], up.map(v => -v), z8, 0x4a4a48); this.quad(this.trim, [E, G, g, e], fr.map(v => -v), z8, 0x5a5a58); }
  }
  rooftop(x0, z0, x1, z1, y, style) {
    const r = this.r, M = this.mass, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, px = m => x0 + m + r() * Math.max(0.1, w - 2 * m), pz = m => z0 + m + r() * Math.max(0.1, d - 2 * m);
    if (style === 'office') { M.box(w * 0.6, 4.2, d * 0.6, { x: cx, y: y + 2.1, z: cz, color: 0x8b949a }); for (let k = 0; k < 5; k++) M.box(w * 0.6 + 0.1, 0.12, d * 0.6 + 0.1, { x: cx, y: y + 0.6 + k * 0.8, z: cz, color: 0x6f787e }); M.cyl(0.08, 0.16, 12, 6, { x: cx, y: y + 10, z: cz, color: 0xb0b5b8 }); this.beacons.push({ x: cx, y: y + 16, z: cz, c: [2.2, 0.12, 0.08] }); return; }
    if (style === 'apt') { for (const q of [0.25, 0.75]) { M.box(7, 3.4, d * 0.7, { x: x0 + w * q, y: y + 1.7, z: cz, color: 0xe2ded5 }); M.box(8.4, 0.35, d * 0.86, { x: x0 + w * q, y: y + 3.6, z: cz, color: 0xb9b5ac }); } return; }
    if (w < 7 || d < 7) return;
    { const a = px(2.4), b = pz(2.6); M.box(3.2, 2.6, 4, { x: a, y: y + 1.3, z: b, color: 0xcfcac0 }); M.box(3.6, 0.18, 4.4, { x: a, y: y + 2.68, z: b, color: 0xa8a49b }); if (r() < 0.55) { const c = r.pick([0xe0b52a, 0x2f7fc0, 0xb8bcbe]); this.trim.cyl(0.8, 0.86, 1.5, 10, { x: a, y: y + 3.5, z: b, color: c }); this.trim.cyl(0.3, 0.8, 0.3, 10, { x: a, y: y + 4.4, z: b, color: c }); } }
    for (let k = r.int(1, 4); k-- > 0;) { const a = px(1.4), b = pz(1.2); this.trim.box(0.95, 1.1, 0.42, { x: a, y: y + 0.6, z: b, color: 0xcfd1cf }); this.trim.box(0.6, 0.6, 0.44, { x: a, y: y + 0.72, z: b, color: 0x565a5d }); }
    if (r() < 0.3) { const a = px(1), b = pz(1); this.trim.cyl(0.03, 0.04, 4, 4, { x: a, y: y + 2, z: b, color: 0x8f9598 }); for (let k = 0; k < 4; k++) this.trim.box(1.1 - k * 0.14, 0.03, 0.03, { x: a, y: y + 3.9 - k * 0.32, z: b, color: 0x8f9598 }); }
  }
}
