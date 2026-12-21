// Procedural textures: haute-horlogerie finishes encoded as normal + anisotropy maps,
// plus canvas artwork (dial, engraving, leather). No image files are loaded.
import * as THREE from 'three';

let MAXA = 8;
export const setMaxAniso = (n) => { MAXA = n; };
export function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function finish(t, wrap) {
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = MAXA; t.needsUpdate = true;
  return t;
}
function dataTex(size, fill, wrap = false) {
  const d = new Uint8Array(size * size * 4);
  let o = 0;
  for (let j = 0; j < size; j++) { const v = (j + 0.5) / size; for (let i = 0; i < size; i++) { fill((i + 0.5) / size, v, d, o); o += 4; } }
  return finish(new THREE.DataTexture(d, size, size, THREE.RGBAFormat), wrap);
}
const enc = (x) => Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255)));
function putN(d, o, nx, ny) { const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)); const l = Math.hypot(nx, ny, nz); d[o] = enc(nx / l); d[o + 1] = enc(ny / l); d[o + 2] = enc(nz / l); d[o + 3] = 255; }
function putA(d, o, dx, dy, s = 1) { const l = Math.hypot(dx, dy) || 1; d[o] = enc(dx / l); d[o + 1] = enc(dy / l); d[o + 2] = Math.round(Math.min(1, s) * 255); d[o + 3] = 255; }
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function canvasTex(c, wrap = false, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return finish(t, wrap); }

// Sunburst (radial) and circular graining (tangential), centred, clamped
export const anisoRadial = () => dataTex(256, (u, v, d, o) => { const x = u - 0.5, y = v - 0.5; putA(d, o, x, y, Math.hypot(x, y) * 30); });
export const anisoCircular = () => dataTex(256, (u, v, d, o) => { const x = u - 0.5, y = v - 0.5; putA(d, o, -y, x, Math.hypot(x, y) * 30); });

// Côtes de Genève: parallel bands, each a shallow concave sweep with arched grain
export function cotes() {
  const nb = 5;
  const normal = dataTex(512, (u, v, d, o) => {
    const b = u * nb, t = b - Math.floor(b) - 0.5;
    const grain = 0.035 * Math.sin((v * 46 + t * t * 9) * Math.PI * 2);
    putN(d, o, 0.36 * 2 * t, grain);
  }, true);
  const aniso = dataTex(256, (u, v, d, o) => { const b = u * nb, t = b - Math.floor(b) - 0.5; putA(d, o, t * 0.9, 1, 0.9); }, true);
  return { normal, aniso };
}

// Perlage: overlapping circular graining spots in staggered rows (tileable, 3.6 mm)
export function perlage() {
  const T = 3.6, sx = 0.72, sy = 0.6, R = 0.56, size = 512;
  const n = new Uint8Array(size * size * 4), a = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size) * T, y = ((j + 0.5) / size) * T;
    let bx = 0, by = 0, bcy = -1e9, bcx = -1e9, hit = false;
    const r0 = Math.floor(y / sy);
    for (let r = r0 - 2; r <= r0 + 1; r++) {
      const cy = r * sy + sy / 2, off = (((r % 2) + 2) % 2) * sx / 2, k0 = Math.floor((x - off) / sx);
      for (let k = k0 - 1; k <= k0 + 2; k++) {
        const cx = off + k * sx + sx / 2, dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy < R * R && (cy > bcy || (cy === bcy && cx > bcx))) { bcy = cy; bcx = cx; bx = dx; by = dy; hit = true; }
      }
    }
    const o = (j * size + i) * 4;
    if (!hit) { putN(n, o, 0, 0); putA(a, o, 1, 0, 0); continue; }
    const dd = Math.hypot(bx, by) || 1e-6, ux = bx / dd, uy = by / dd;
    const tilt = 0.2 * (dd / R) + 0.09 * Math.sin((dd / 0.05) * Math.PI * 2);
    putN(n, o, ux * tilt, uy * tilt);
    putA(a, o, -uy, ux, 0.85);
  }
  return {
    normal: finish(new THREE.DataTexture(n, size, size, THREE.RGBAFormat), true),
    aniso: finish(new THREE.DataTexture(a, size, size, THREE.RGBAFormat), true),
    tile: T,
  };
}

// Colimaçonnage (snailing): spiral bands over circular grain, centred
export function snail() {
  const normal = dataTex(512, (u, v, d, o) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) + 1e-6, an = Math.atan2(y, x);
    const s = 0.2 * Math.sin(an * 9 + r * 70);
    putN(d, o, (-y / r) * s, (x / r) * s);
  });
  return { normal, aniso: anisoCircular() };
}

// Fine sandblast grain for opaline dials
export const grain = () => dataTex(512, (u, v, d, o) => { putN(d, o, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22); }, true);

function heightToNormal(ctx, w, h, k) {
  const src = ctx.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = -(H(x + 1, y) - H(x - 1, y)) * k, ny = (H(x, y + 1) - H(x, y - 1)) * k;
    const l = Math.hypot(nx, ny, 1), o = ((h - 1 - y) * w + x) * 4;
    out[o] = enc(nx / l); out[o + 1] = enc(ny / l); out[o + 2] = enc(1 / l); out[o + 3] = 255;
  }
  return finish(new THREE.DataTexture(out, w, h, THREE.RGBAFormat), true);
}

// Alligator: belly tiles across the strap width, tinted by material colour
export function alligator() {
  const W = 1024, H = 512, R = rng(11);
  const [hc, hx] = canvas(W, H), [cc, cx] = canvas(W, H), [rc, rx] = canvas(W, H);
  hx.fillStyle = '#000'; hx.fillRect(0, 0, W, H);
  cx.fillStyle = '#6d6d6d'; cx.fillRect(0, 0, W, H);
  rx.fillStyle = '#c8c8c8'; rx.fillRect(0, 0, W, H);
  const rows = []; let acc = 0; for (let i = 0; i < 13; i++) { const w = 0.8 + R() * 0.5; rows.push(w); acc += w; }
  let u = 0;
  const across = [0.5, 0.36, 0.25, 0.165, 0.1, 0.05, 0.0];
  for (let r = 0; r < rows.length; r++) {
    const rw = (rows[r] / acc) * W, jit = (R() - 0.5) * 0.02;
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < across.length - 1; k++) {
        let a = 0.5 + side * (0.5 - across[k]) + jit, b = 0.5 + side * (0.5 - across[k + 1]) + jit;
        if (k === 0) a = 0.5 + jit * 0.5;
        const y0 = Math.min(a, b) * H, y1 = Math.max(a, b) * H;
        const sub = k > 2 ? 2 : 1;
        for (let s = 0; s < sub; s++) {
          const x0 = u + (rw / sub) * s, x1 = x0 + rw / sub;
          tile(x0, y0, x1, y1);
          if (x1 > W) tile(x0 - W, y0, x1 - W, y1);
        }
      }
    }
    u += rw;
  }
  function tile(x0, y0, x1, y1) {
    const g = 3.2, w = x1 - x0 - g * 2, h = y1 - y0 - g * 2, cxp = (x0 + x1) / 2, cyp = (y0 + y1) / 2;
    if (w <= 2 || h <= 2) return;
    const rr = Math.min(w, h) * 0.32;
    const path = () => { const p = new Path2D(); p.roundRect(x0 + g, y0 + g, w, h, rr); return p; };
    const grd = hx.createRadialGradient(cxp, cyp, 0, cxp, cyp, Math.max(w, h) * 0.62);
    grd.addColorStop(0, '#fff'); grd.addColorStop(0.7, '#b9b9b9'); grd.addColorStop(1, '#4a4a4a');
    hx.fillStyle = grd; hx.fill(path());
    const l = 112 + Math.round(R() * 26);
    cx.fillStyle = `rgb(${l},${l},${l})`; cx.fill(path());
    rx.fillStyle = '#6e6e6e'; rx.fill(path());
  }
  // edge stitching (follows normalised width)
  for (const vy of [0.075, 0.925]) {
    for (let x = 0; x < W; x += 11) {
      cx.fillStyle = '#a9a39a'; cx.fillRect(x, vy * H - 1.6, 6.5, 3.2);
      hx.fillStyle = '#d0d0d0'; hx.fillRect(x, vy * H - 1.6, 6.5, 3.2);
    }
  }
  const map = canvasTex(cc, true);
  const normal = heightToNormal(hx, W, H, 2.4);
  const rough = canvasTex(rc, true, false);
  return { map, normal, rough, tileLength: 46 };
}

// Leather desk mat (tileable)
export function deskLeather() {
  const S = 512, R = rng(3), [hc, hx] = canvas(S), [cc, cx] = canvas(S);
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const x = R() * S, y = R() * S, r = 0.6 + R() * 2.4, v = Math.round(90 + R() * 80);
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { hx.fillStyle = `rgba(${v},${v},${v},0.5)`; hx.beginPath(); hx.ellipse(x + ox, y + oy, r, r * (0.6 + R() * 0.6), R() * 3, 0, 7); hx.fill(); }
  }
  cx.fillStyle = '#1a1716'; cx.fillRect(0, 0, S, S);
  const id = hx.getImageData(0, 0, S, S);
  const cd = cx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i++) { const h = id.data[i * 4] / 255; const k = 0.82 + h * 0.3; cd.data[i * 4] *= k; cd.data[i * 4 + 1] *= k; cd.data[i * 4 + 2] *= k; }
  cx.putImageData(cd, 0, 0);
  return { map: canvasTex(cc, true), normal: heightToNormal(hx, S, S, 1.2) };
}

// Walnut desk (tileable along both axes)
export function walnut() {
  const S = 1024, R = rng(5), [c, x] = canvas(S);
  const id = x.createImageData(S, S);
  const waves = Array.from({ length: 6 }, () => [R() * 6.28, 1 + Math.floor(R() * 3), R() * 0.04]);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S;
    let w = v * 38; for (const [p, f, a] of waves) w += Math.sin(u * 6.283 * f + p) * a * 38;
    const g = 0.5 + 0.5 * Math.sin(w * 6.283), fine = 0.5 + 0.5 * Math.sin(w * 6.283 * 7 + u * 40);
    const k = 0.55 + g * 0.3 + fine * 0.15;
    const o = (j * S + i) * 4;
    id.data[o] = 68 * k; id.data[o + 1] = 42 * k; id.data[o + 2] = 27 * k; id.data[o + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  return canvasTex(c, true);
}

// ---------- typography helpers ----------
export function spaced(ctx, text, x, y, track) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((s, w) => s + w, 0) + track * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((ch, i) => { ctx.fillText(ch, cx, y); cx += widths[i] + track; });
}
function arcText(ctx, text, cx, cy, r, mid, track, inward) {
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width + track);
  const total = widths.reduce((s, w) => s + w, 0);
  let a = mid - (total / r) / 2 * (inward ? -1 : 1);
  ctx.textAlign = 'center';
  chars.forEach((ch, i) => {
    const w = widths[i], da = (w / r) * (inward ? -1 : 1);
    a += da / 2;
    ctx.save(); ctx.translate(cx + r * Math.cos(a), cy + r * Math.sin(a));
    ctx.rotate(a + (inward ? -Math.PI / 2 : Math.PI / 2)); ctx.fillText(ch, 0, 0); ctx.restore();
    a += da / 2;
  });
}

// Maison emblem: a ring, a V monogram and a four-point star (original mark)
export function emblem(ctx, x, y, s, color, lw = 0.07) {
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2); ctx.lineWidth = s * lw * 0.45; ctx.stroke();
  ctx.lineWidth = s * lw * 1.5;
  ctx.beginPath(); ctx.moveTo(-s * 0.42, -s * 0.28); ctx.lineTo(0, s * 0.5); ctx.lineTo(s * 0.42, -s * 0.28); ctx.stroke();
  const st = (r) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; ctx.lineTo(Math.cos(a) * rr, -s * 0.5 + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
  st(s * 0.2);
  ctx.restore();
}

// ---------- dial artwork ----------
export const DIALS = {
  bleu: { c0: '#1d3f86', c1: '#0a1736', ink: null },
  opalin: { c0: '#e6e3dc', c1: '#c9c5bc', ink: '#17213a' },
  ebene: { c0: '#18181b', c1: '#060607', ink: null },
};
export function drawDial(cv, dialKey, metalHex) {
  const S = cv.width, ctx = cv.getContext('2d'), mm = S / 33.2, c = S / 2;
  const X = (x) => c + x * mm, Y = (y) => c - y * mm;
  const pal = DIALS[dialKey], ink = pal.ink || metalHex;
  ctx.clearRect(0, 0, S, S);
  const g = ctx.createRadialGradient(c, c, 0, c, c, 16.6 * mm);
  g.addColorStop(0, pal.c0); g.addColorStop(0.75, pal.c1); g.addColorStop(1, pal.c1);
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  if (dialKey === 'opalin') {
    const R = rng(9);
    for (let i = 0; i < 60000; i++) { ctx.fillStyle = R() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)'; ctx.fillRect(R() * S, R() * S, 1.5, 1.5); }
  }
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'butt';
  // railway minute track
  ctx.lineWidth = 0.05 * mm;
  for (const r of [15.25, 15.95]) { ctx.beginPath(); ctx.arc(c, c, r * mm, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    ctx.lineWidth = (big ? 0.16 : 0.07) * mm;
    const r0 = big ? 15.05 : 15.25, r1 = 15.95;
    ctx.beginPath(); ctx.moveTo(X(Math.sin(a) * r0), Y(Math.cos(a) * r0)); ctx.lineTo(X(Math.sin(a) * r1), Y(Math.cos(a) * r1)); ctx.stroke();
  }
  // tourbillon aperture: seconds scale
  const ty = -7.6;
  ctx.lineWidth = 0.05 * mm; ctx.beginPath(); ctx.arc(X(0), Y(ty), 6.0 * mm, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    ctx.lineWidth = (big ? 0.11 : 0.05) * mm;
    const r0 = 6.05, r1 = big ? 6.62 : 6.34;
    ctx.beginPath(); ctx.moveTo(X(Math.sin(a) * r0), Y(ty + Math.cos(a) * r0)); ctx.lineTo(X(Math.sin(a) * r1), Y(ty + Math.cos(a) * r1)); ctx.stroke();
  }
  for (const q of [0, 1, 3]) { const a = (q / 4) * Math.PI * 2; ctx.beginPath(); ctx.arc(X(Math.sin(a) * 6.95), Y(ty + Math.cos(a) * 6.95), 0.13 * mm, 0, 7); ctx.fill(); }
  // lettering
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${2.05 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(ctx, 'VAUCLAIR', X(0), Y(8.7), 0.42 * mm);
  ctx.font = `500 ${0.82 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(ctx, 'GENÈVE', X(0), Y(7.05), 0.3 * mm);
  ctx.font = `italic 500 ${1.02 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(ctx, 'Tourbillon', X(0), Y(3.55), 0.08 * mm);
  ctx.font = `500 ${0.5 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(ctx, 'SWISS  MADE', X(0), Y(-14.62), 0.16 * mm);
}

// Caseback engraving (ring text), black on transparent, used as alpha decal
export function engraving() {
  const S = 1024, [c, x] = canvas(S), mm = S / (17.6 * 2), cx = S / 2;
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.fillStyle = '#fff'; x.textBaseline = 'middle';
  x.font = `600 ${0.92 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  arcText(x, 'VAUCLAIR · GENÈVE · TOURBILLON · CALIBRE 28·T', cx, cx, 15.55 * mm, -Math.PI / 2, 0.28 * mm, false);
  x.font = `500 ${0.72 * mm}px "Cormorant Garamond", "Times New Roman", serif`;
  arcText(x, 'SAPHIR · ÉTANCHE 30 M · Nº 0001 · PIÈCE UNIQUE D’ATELIER', cx, cx, 15.6 * mm, Math.PI / 2, 0.2 * mm, true);
  const t = canvasTex(c, false, false);
  return t;
}
// Crown end cap: engraved emblem (white field, grey lines) — tinted by the metal colour
export function crownCap() {
  const S = 256, [c, x] = canvas(S);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, S, S);
  emblem(x, S / 2, S / 2, S * 0.34, '#7a7a7a', 0.06);
  return canvasTex(c);
}
// Gold engraving for the barrel bridge
export function bridgeEngraving() {
  const S = 1024, [c, x] = canvas(S, S / 4);
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S / 4); x.fillStyle = '#fff'; x.textBaseline = 'middle';
  x.font = `600 70px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(x, 'VAUCLAIR', S / 2, 78, 22);
  x.font = `500 44px "Cormorant Garamond", "Times New Roman", serif`;
  spaced(x, 'CALIBRE 28·T · GENÈVE', S / 2, 170, 9);
  return canvasTex(c, false, false);
}
