// Material factory. Every call to get() returns a fresh material so each part can glow on its own.
import * as THREE from 'three';
import * as TX from './textures.js';

export const METALS = {
  rose: { hex: '#f1bca4', ko: '18K 로즈 골드', fr: 'Or rose 18 ct', ui: '#e9b49b' },
  gris: { hex: '#e4e4e1', ko: '18K 화이트 골드', fr: 'Or gris 18 ct', ui: '#dfe2e6' },
  platine: { hex: '#c9ccd1', ko: '플래티넘 950', fr: 'Platine 950', ui: '#c3ccd8' },
};
export const DIAL_INFO = {
  bleu: { ko: '미드나잇 블루 선레이', fr: 'Bleu nuit soleillé' },
  opalin: { ko: '오팔린 실버', fr: 'Argenté opalin' },
  ebene: { ko: '에보니 블랙 래커', fr: 'Laque ébène' },
};
export const STRAPS = {
  marine: { hex: '#1f2b45', ko: '네이비 앨리게이터', fr: 'Alligator marine' },
  chocolat: { hex: '#4a2a1a', ko: '초콜릿 앨리게이터', fr: 'Alligator chocolat' },
  noir: { hex: '#151515', ko: '블랙 앨리게이터', fr: 'Alligator noir' },
};

export function createMaterials(renderer) {
  TX.setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const T = {
    circular: TX.anisoCircular(), radial: TX.anisoRadial(), cotes: TX.cotes(), perl: TX.perlage(), snail: TX.snail(),
    grain: TX.grain(), gator: TX.alligator(), desk: TX.deskLeather(), walnut: TX.walnut(),
    engr: TX.engraving(), cap: TX.crownCap(), bridgeTxt: TX.bridgeEngraving(),
  };
  const [dialCanvas] = TX.canvas(2048);
  const dialMap = TX.canvasTex(dialCanvas);
  dialMap.repeat.set(1 / 33.2, 1 / 33.2); dialMap.offset.set(0.5, 0.5);
  const state = { metal: METALS.rose.hex, dial: 'bleu', strap: STRAPS.marine.hex };
  const tracked = { metal: [], leather: [], dial: [], print: [] };
  const C = (h) => new THREE.Color(h);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const track = (k, m) => { tracked[k].push(m); return m; };
  const centred = (tex, R) => { const t = tex.clone(); t.repeat.set(1 / (2 * R), 1 / (2 * R)); t.offset.set(0.5, 0.5); t.needsUpdate = true; return t; };
  const tiled = (tex, mm, rot = 0) => { const t = tex.clone(); t.repeat.set(1 / mm, 1 / mm); t.rotation = rot; t.needsUpdate = true; return t; };

  const defs = {
    metal: () => track('metal', phys({ color: C(state.metal), metalness: 1, roughness: 0.12 })),
    metalSatin: () => track('metal', phys({ color: C(state.metal), metalness: 1, roughness: 0.3 })),
    metalCap: () => track('metal', phys({ color: C(state.metal), metalness: 1, roughness: 0.22, map: T.cap })),
    engraving: () => phys({ color: C('#2a2622'), roughness: 0.7, metalness: 0.4, alphaMap: T.engr, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    goldText: () => phys({ color: C('#e9c27a'), roughness: 0.35, metalness: 1, alphaMap: T.bridgeTxt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    gilt: (R = 3) => phys({ color: C('#e8c179'), metalness: 1, roughness: 0.3, anisotropy: 0.7, anisotropyMap: R ? centred(T.circular, R) : T.circular }),
    giltPolish: () => phys({ color: C('#f0d08f'), metalness: 1, roughness: 0.08 }),
    cotes: () => phys({ color: C('#d8dadd'), metalness: 1, roughness: 0.27, normalMap: tiled(T.cotes.normal, 8.2, 0.38), normalScale: new THREE.Vector2(0.75, 0.75), anisotropy: 0.75, anisotropyMap: tiled(T.cotes.aniso, 8.2, 0.38) }),
    rhodium: () => phys({ color: C('#e6e8ea'), metalness: 1, roughness: 0.06 }),
    plate: () => phys({ color: C('#c9ccd0'), metalness: 1, roughness: 0.36, normalMap: tiled(T.perl.normal, T.perl.tile), normalScale: new THREE.Vector2(0.85, 0.85), anisotropy: 0.7, anisotropyMap: tiled(T.perl.aniso, T.perl.tile) }),
    plateSide: () => phys({ color: C('#c4c7cb'), metalness: 1, roughness: 0.42 }),
    steel: () => phys({ color: C('#dadde1'), metalness: 1, roughness: 0.08 }),
    satin: () => phys({ color: C('#c9ccd1'), metalness: 1, roughness: 0.34, anisotropy: 0.6, anisotropyMap: T.radial }),
    black: () => phys({ color: C('#c4c8ce'), metalness: 1, roughness: 0.012 }),
    blued: () => phys({ color: C('#2d52c8'), metalness: 0.92, roughness: 0.2, iridescence: 0.45, iridescenceIOR: 1.8, iridescenceThicknessRange: [260, 420] }),
    snail: (R = 2) => phys({ color: C('#dfe2e5'), metalness: 1, roughness: 0.2, normalMap: centred(T.snail.normal, R), normalScale: new THREE.Vector2(0.9, 0.9), anisotropy: 0.8, anisotropyMap: centred(T.snail.aniso, R) }),
    ruby: () => phys({ color: C('#b0102e'), metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, emissive: C('#4a0012'), ior: 1.76 }),
    glass: () => phys({ color: C('#ffffff'), metalness: 0, roughness: 0, transparent: true, opacity: 0.13, depthWrite: false, ior: 1.77, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0 }),
    hole: () => new THREE.MeshBasicMaterial({ color: '#070707' }),
    dial: () => track('dial', phys({ map: dialMap, metalness: 0.5, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.06, anisotropy: 0.85, anisotropyMap: centred(T.radial, 16.6) })),
    leather: () => track('leather', phys({ color: C(state.strap), map: T.gator.map, normalMap: T.gator.normal, roughnessMap: T.gator.rough, roughness: 0.9, metalness: 0, clearcoat: 0.28, clearcoatRoughness: 0.5, normalScale: new THREE.Vector2(1.1, 1.1), sheen: 0.25, sheenRoughness: 0.7, sheenColor: C('#3a3a3a'), envMapIntensity: 0.7 })),
    lining: () => phys({ color: C('#2a2420'), roughness: 0.85 }),
    deskMat: () => phys({ color: C('#ffffff'), map: tiled(T.desk.map, 140), normalMap: tiled(T.desk.normal, 140), roughness: 0.82, metalness: 0, envMapIntensity: 0.35, sheen: 0.3, sheenColor: C('#3a3430') }),
    wood: () => phys({ map: tiled(T.walnut, 700), roughness: 0.48, clearcoat: 0.55, clearcoatRoughness: 0.3, envMapIntensity: 0.45 }),
    stitch: () => phys({ color: C('#6e655b'), roughness: 0.7 }),
    brass: () => phys({ color: C('#d4b06a'), metalness: 1, roughness: 0.32 }),
    anodized: () => phys({ color: C('#16171a'), metalness: 0.7, roughness: 0.42, envMapIntensity: 0.8 }),
    felt: () => phys({ color: C('#a7a299'), roughness: 0.96, metalness: 0, envMapIntensity: 0.55 }),
    alu: () => phys({ color: C('#b8bcc1'), metalness: 1, roughness: 0.36 }),
    cushion: () => phys({ color: C('#2a201b'), map: tiled(T.desk.map, 90), normalMap: tiled(T.desk.normal, 60), roughness: 0.75, sheen: 0.5, sheenColor: C('#5a4636'), envMapIntensity: 0.5 }),
    latex: () => phys({ color: C('#e9d7c6'), roughness: 0.48, metalness: 0, sheen: 0.6, sheenColor: C('#fff1e6'), clearcoat: 0.3, transparent: true, opacity: 0.96 }),
    handle: (hex) => phys({ color: C(hex || '#1b1c20'), metalness: 0.75, roughness: 0.38 }),
    wood2: () => phys({ map: tiled(T.walnut, 160), roughness: 0.4, clearcoat: 0.6 }),
  };
  const get = (name, ...a) => defs[name](...a);

  function setMetal(key) {
    state.metal = METALS[key].hex;
    tracked.metal.forEach((m) => m.color.set(state.metal));
    redrawDial();
  }
  function setStrap(key) { state.strap = STRAPS[key].hex; tracked.leather.forEach((m) => m.color.set(state.strap)); }
  function setDial(key) {
    state.dial = key;
    for (const m of tracked.dial) {
      if (key === 'bleu') Object.assign(m, { metalness: 0.5, roughness: 0.3, anisotropy: 0.85, clearcoat: 0.9 });
      if (key === 'opalin') Object.assign(m, { metalness: 0.25, roughness: 0.55, anisotropy: 0.0, clearcoat: 0.15 });
      if (key === 'ebene') Object.assign(m, { metalness: 0.0, roughness: 0.18, anisotropy: 0.0, clearcoat: 1.0 });
      m.normalMap = key === 'opalin' ? T.grain : null;
      m.needsUpdate = true;
    }
    redrawDial();
  }
  function redrawDial() {
    TX.drawDial(dialCanvas, state.dial, state.metal);
    dialMap.needsUpdate = true;
  }
  T.grain.repeat.set(1 / 6, 1 / 6);
  return { get, setMetal, setStrap, setDial, redrawDial, T };
}
