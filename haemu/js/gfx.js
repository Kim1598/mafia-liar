// 화면 그리기의 뼈대: 품질 단계, 카메라, 그림자, 번짐, 톤
import * as T from '../lib/three.module.min.js';
import { U, mats, loadWorld, COMMON, SUN } from './world.js';

export const TIERS = {
  low:  { name: '하', tex: 512, aniso: 1, low: 1, near: 3, post: 0, shadow: 0, px: 1.15e6, minS: .46, fx: .5 },
  mid:  { name: '중', tex: 1024, aniso: 2, low: 0, near: 4, post: 0, shadow: 1024, px: 1.7e6, minS: .48, fx: .8 },
  high: { name: '상', tex: 1024, aniso: 4, low: 0, near: 8, post: 1, shadow: 1536, px: 2.6e6, minS: .5, fx: 1 },
};
// 해상도를 낮추는 계단
const HZ = [2.78, 4.17, 5.56, 6.06, 6.94, 8.33, 10, 11.11, 13.33, 16.67]; // 360, 240, 180, 165, 144, 120, 100, 90, 75, 60Hz
const STEP = [1, .9, .8, .71, .63, .56, .5, .45];
const Q = `#version 300 es
precision highp float; in vec2 vUv; layout(location=0) out vec4 o;`;
const FSV = `in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const fs = (frag, uni, o = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float;' + FSV, fragmentShader: 'precision highp float; precision highp sampler2DArray; precision highp sampler2DShadow; in vec2 vUv; layout(location=0) out vec4 o;' + frag, uniforms: uni, depthTest: false, depthWrite: false, ...o });

export class Gfx {
  constructor(canvas, tier = 'mid') {
    this.canvas = canvas; this.tier = tier; this.q = { ...TIERS[tier] };
    const R = this.R = new T.WebGLRenderer({ canvas, antialias: !this.q.post, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.HAEMU_KEEP });
    R.autoClear = false; R.info.autoReset = false; R.outputColorSpace = T.LinearSRGBColorSpace; R.setPixelRatio(1);
    const gl = R.getContext(); this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); if (this.q.post && !this.hdr) this.q.post = 0;
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); this.q.aniso = Math.min(this.q.aniso, an ? gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1);
    this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = true; this.view = new T.Scene(); this.shadowScene = new T.Scene();
    this.cam = new T.PerspectiveCamera(62, 1, .07, 2600); this.vcam = new T.PerspectiveCamera(52, 1, .02, 8); this.cam.rotation.order = 'YXZ'; this.vcam.rotation.order = 'YXZ';
    this.scale = 1; this.ms = 16; this.cpu = 0; this.lite = 0; this.per = 16.67; this.dw = []; this.fw = []; this.bad = this.good = this.dead = 0; this.wait = 0; this.back = 40; this.lv = this.kept(); this.fovy = 62; this.time = 0; this.draws = 0; this.tris = 0;
    R.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.object.userData.d - b.object.userData.d || a.z - b.z || a.id - b.id);
    this.quad = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    if (this.q.shadow) this.initShadow(this.q.shadow);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; this.onLost && this.onLost(); });
  }
  async load(prog) { this.world = await loadWorld(this.R, new URL('../assets/', import.meta.url).href, this.q, prog); this.scene.add(this.world.G); this.R.resetState(); }
  get lands() { return this.world.lands; }
  async loadLand(n) { await this.world.load(n); this.R.resetState(); }
  land(n) { this.world.use(n); }
  initShadow(n) { const d = new T.DepthTexture(n, n, T.UnsignedIntType); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; const t = this.sh = new T.WebGLRenderTarget(n, n, { depthTexture: d, depthBuffer: true, stencilBuffer: false, generateMipmaps: false }); t.texture.minFilter = t.texture.magFilter = T.NearestFilter; this.shSize = 17; this.shCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.R.setRenderTarget(t); this.R.clear(true, true, false); this.R.setRenderTarget(null); U.tSh.value = d; }
  initPost(w, h) {
    const ty = T.HalfFloatType; this.rt?.dispose(); this.bl?.forEach(b => b.forEach(t => t.dispose()));
    this.rt = new T.WebGLRenderTarget(w, h, { type: ty, samples: 4, depthBuffer: true, stencilBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.bl = [];
    let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const mk = () => new T.WebGLRenderTarget(a, b, { type: ty, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); this.bl.push([mk(), mk()]); }
    if (!this.mDown) {
      this.mDown = fs(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 d){ vec3 c = texture(t, vUv + d * px).rgb; if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.1, 3.2, l) ; c = c / (1. + .02 * l * l); } return min(c, vec3(30.)); } void main(){ vec3 c = s(vec2(0.)) * .125; c += (s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) * .125; c += (s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., -2.)) + s(vec2(0., 2.))) * .0625; c += (s(vec2(-2., -2.)) + s(vec2(2., -2.)) + s(vec2(-2., 2.)) + s(vec2(2., 2.))) * .03125; o = vec4(c, 1.); }`, { t: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } });
      this.mUp = fs(`uniform sampler2D t, b; uniform vec2 px; uniform float k; void main(){ vec3 c = texture(t, vUv).rgb * .25; c += (texture(t, vUv + vec2(-px.x, 0.)).rgb + texture(t, vUv + vec2(px.x, 0.)).rgb + texture(t, vUv + vec2(0., -px.y)).rgb + texture(t, vUv + vec2(0., px.y)).rgb) * .125; c += (texture(t, vUv - px).rgb + texture(t, vUv + px).rgb + texture(t, vUv + vec2(-px.x, px.y)).rgb + texture(t, vUv + vec2(px.x, -px.y)).rgb) * .0625; o = vec4(texture(b, vUv).rgb + c * k, 1.); }`, { t: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, k: { value: .8 } });
      this.mOut = fs(`uniform sampler2D t, b; uniform float uExp2, uVig, uHurt, uSat, uT; uniform vec2 px; ${COMMON.replace('#ifdef TONE', '#if 1').replace('uniform vec3 uCam, uSun, uDisc, uSunC; uniform float uTime, uExp;', 'uniform vec3 uCam, uSun, uDisc, uSunC; uniform float uTime, uExp;')}
        void main(){ vec3 c = texture(t, vUv).rgb, n = texture(t, vUv + vec2(0., px.y)).rgb, s = texture(t, vUv - vec2(0., px.y)).rgb, e = texture(t, vUv + vec2(px.x, 0.)).rgb, w = texture(t, vUv - vec2(px.x, 0.)).rgb; vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w))); vec3 sh = c + (c * 4. - n - s - e - w) * .11; c = clamp(sh, mn * .92, mx * 1.06); c += texture(b, vUv).rgb * .13; vec2 q = vUv - .5; float r = dot(q, q); c *= 1. - r * uVig; c = tone(c); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uSat); c = mix(c, vec3(.55, .04, .02), smoothstep(.12, .52, r) * uHurt); float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453); c += (g - .5) / 200.; o = vec4(c, 1.); }`, { ...U, t: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, uExp2: { value: 1 }, uVig: { value: .5 }, uHurt: { value: 0 }, uSat: { value: 1 }, uT: { value: 0 } });
    }
  }
  resize(w, h, dpr) {
    const px = Math.min(1, Math.sqrt(this.q.px / (w * h * dpr * dpr))), s = dpr * px * (this.scale = Math.max(this.q.minS, STEP[this.lv])), W = Math.max(64, Math.round(w * s)), H = Math.max(64, Math.round(h * s)); this.cw = w; this.ch = h; this.dpr = dpr; if (W === this.W && H === this.H) return; this.W = W; this.H = H;
    if (this.q.post) { const f = Math.min(dpr, Math.sqrt(3.4e6 / (w * h))); this.R.setSize(Math.round(w * f), Math.round(h * f), false); this.initPost(W, H); } else this.R.setSize(W, H, false);
  }
  // 경기 중에 그래픽 단계를 바꾸면 선명도만 먼저 따라간다 (그림자와 빛 번짐은 다시 불러와야 바뀐다)
  sharp(t) { const q = TIERS[t]; this.q.px = q.px; this.q.minS = q.minS; this.lv = this.lite = this.bad = this.good = this.wait = 0; this.back = 40; this.resize(this.cw, this.ch, this.dpr); }
  /* ---------- 끊기지 않게 ---------- */
  // 화면이 몇 밀리초마다 바뀌는 기기인지 알아낸다
  beat(d) { if (!(d > 2 && d < 60)) return; const w = this.dw; w.push(d); if (w.length < 40) return; w.sort((a, b) => a - b); const m = w[16]; let s = 0, n = 0; for (const d of w) { const k = Math.round(d / m); if (k) { s += d; n += k; } } const p = s / n; w.length = 0; const r = HZ.reduce((a, b) => Math.abs(p - b) < Math.abs(p - a) ? b : a); if (Math.abs(p - r) < r * .04) { this.now = r; if (r < this.per) this.per = r; } }
  // 브라우저가 알려 주는 시각은 조금씩 떨린다. 화면은 똑같은 간격으로 바뀌므로 그 배수에 맞춰 고르게 흐르게 하고, 어긋난 만큼은 천천히 갚는다
  even(ms) { const v = this.now; if (!v || ms > v * 6) { this.owe = 0; return ms; } const n = Math.max(1, Math.round(ms / v)); if (Math.abs(ms - n * v) > v * .22) return ms; this.owe = (this.owe || 0) + ms - n * v; const q = this.owe * .08; this.owe -= q; return n * v + q; }
  // 몇 번에 한 번 그릴까: 60과 90은 매번, 120과 144와 165는 두 번에 한 번
  get every() { return Math.max(1, Math.floor(16.7 / this.per + .15)); }
  kept() { try { const [t, v] = (localStorage.getItem('haemu.lv') || '').split(':'); return t === this.tier && +v > 0 && +v < STEP.length ? +v : 0; } catch { return 0; } } // 지난번에 알맞던 선명도에서 시작한다
  step(n) { const v = Math.max(0, Math.min(STEP.length - 1, this.lv + n)); if (v === this.lv) return false; const s = this.scale; this.lv = v; this.fw.length = 0; this.resize(this.cw, this.ch, this.dpr); try { localStorage.setItem('haemu.lv', this.tier + ':' + this.lv); } catch { } return this.scale !== s; }
  // 버벅이면 얼른 해상도를 낮춘다. 되돌리는 일은 총싸움이 멎은 때(calm)에만 하고, 되돌렸다 또 버벅이면 한참 뒤에나 다시 해 본다
  adapt(ms, calm, n = 1) {
    if (this.fixed) return; this.ms += (Math.min(ms, 60) - this.ms) * .06; if (ms > 300) { this.fw.length = 0; return; } const w = this.fw; w.push(ms); this.wait -= ms / 1000; if (this.cpu > 0) this.cpu -= ms / 1000; if (w.length < 30) return; const m = w.sort((a, b) => a - b)[18]; w.length = 0;
    const v = Math.max(6.94, this.per, this.now || 0), goal = v * Math.max(1, Math.ceil(this.per * (n - .5) / v - .02)), t = goal < 15 && this.scale < .75 ? 16.67 : goal; // 60보다 빠른 화면이라도 선명함을 너무 버리지는 않는다
    if (m > t * 1.16) { this.good = 0; if (++this.bad < 2 && m < t * 1.6) return; this.bad = 0; if (this.up) { this.up = 0; if (this.wait > -15) this.back = Math.min(600, this.back * 2); } this.wait = this.back;
      if (this.was && m > this.was * .95) this.dead++; else this.dead = 0; this.was = m; if (this.lv >= 3 || this.dead > 1) this.lite = 1;
      if (this.cpu > 0) return; if (this.dead > 2) { this.dead = this.was = 0; this.cpu = 90; if (this.lv > 2) this.step(2 - this.lv); return; } // 해상도를 낮춰도 그대로면 그림 탓이 아니다. 선명함을 돌려놓고 한동안 두었다가 다시 살핀다
      this.step(m > t * 1.6 ? 2 : 1); }
    else if (m < t * 1.07) { this.bad = 0; this.was = 0; this.dead = 0; if (++this.good > 8 && calm && this.wait <= 0 && this.lv > 0) { this.good = 0; this.up = 1; this.wait = 0; this.step(-1); if (this.lv < 2 && !(this.cpu > 0)) this.lite = 0; } } else this.good = Math.max(0, this.good - 1);
  }
  setCam(x, y, z, yaw, pitch, roll = 0, fov = 62) { const c = this.cam; c.position.set(x, y, z); c.rotation.set(pitch, yaw, roll); if (fov !== this.fovy || c.aspect !== this.cw / this.ch) { this.fovy = fov; c.fov = fov; c.aspect = this.cw / this.ch; c.updateProjectionMatrix(); this.vcam.aspect = c.aspect; this.vcam.updateProjectionMatrix(); } c.matrixWorldAutoUpdate = false; c.updateMatrix(); c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrixWorld).invert(); U.uCam.value.copy(c.position); }
  pass(m, target) { this.quad.material = m; this.R.setRenderTarget(target); this.R.render(this.qs, this.qc); }
  render(dt) {
    const R = this.R, c = this.cam, vp = U.uVP.value; if (this.lost) return; this.time += dt; U.uTime.value = this.time; R.info.reset();
    if (this.lite) U.uShOn.value = 0; else if (this.sh && this.shadowScene.children.length) { // 움직이는 사람만 그림자 지도에 그린다
      const f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion), S = this.shSize, cx = c.position.x + f.x * S * .62, cz = c.position.z + f.z * S * .62, k = this.shCam; k.left = -S; k.right = S; k.top = S * .72; k.bottom = -S * .72; k.near = 0; k.far = 90; k.position.set(cx, 1, cz).addScaledVector(SUN, 45); k.up.set(0, 1, 0); k.lookAt(cx, 1, cz); k.updateMatrix(); k.matrixWorld.copy(k.matrix); k.matrixWorldInverse.copy(k.matrixWorld).invert(); const m = new T.Matrix4().copy(k.matrixWorld).invert(), tx = S * 2 / this.q.shadow; m.elements[12] = Math.round(m.elements[12] / tx) * tx; m.elements[13] = Math.round(m.elements[13] / tx) * tx; k.updateProjectionMatrix(); U.uShM.value.multiplyMatrices(k.projectionMatrix, m); vp.copy(U.uShM.value); U.uShOn.value = 0; R.setRenderTarget(this.sh); R.clear(true, true, false); k.matrixWorldAutoUpdate = false; this.onShadow && this.onShadow(true); R.render(this.shadowScene, k); this.onShadow && this.onShadow(false); U.uShOn.value = 1; }
    vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.world) this.world.see(c.position.x, c.position.z); if (this.world) for (const m of this.world.chunks) { if (!m.visible) continue; const b = m.geometry.boundingBox, p = c.position; const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z); m.userData.d = Math.sqrt(dx * dx + dy * dy + dz * dz); }
    const t = this.q.post ? this.rt : null; R.setRenderTarget(t); R.setClearColor(0x000000, 1); R.clear(true, true, false); c.matrixWorldAutoUpdate = false; R.render(this.scene, c);
    if (this.view.children.length && this.viewOn) { vp.multiplyMatrices(this.vcam.projectionMatrix, c.matrixWorldInverse); R.clear(false, true, false); this.onView && this.onView(true); this.vcam.matrixWorld.copy(c.matrixWorld); this.vcam.matrixWorldAutoUpdate = false; this.vcam.matrixAutoUpdate = false; this.vcam.matrixWorldInverse.copy(c.matrixWorldInverse); R.render(this.view, this.vcam); this.onView && this.onView(false); }
    this.draws = R.info.render.calls; this.tris = R.info.render.triangles;
    if (this.q.post) { const B = this.bl, d = this.mDown, u = this.mUp; let src = this.rt; d.uniforms.first.value = 1; for (let i = 0; i < B.length; i++) { d.uniforms.t.value = src.texture; d.uniforms.px.value.set(1 / src.width, 1 / src.height); this.pass(d, B[i][0]); d.uniforms.first.value = 0; src = B[i][0]; } let up = B[B.length - 1][0]; for (let i = B.length - 2; i >= 0; i--) { u.uniforms.t.value = up.texture; u.uniforms.b.value = B[i][0].texture; u.uniforms.px.value.set(1 / up.width, 1 / up.height); this.pass(u, B[i][1]); up = B[i][1]; } const m = this.mOut.uniforms; m.t.value = this.rt.texture; m.b.value = up.texture; m.px.value.set(1 / this.W, 1 / this.H); m.uT.value = this.time; this.pass(this.mOut, null); }
  }
}
