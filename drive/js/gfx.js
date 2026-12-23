// 그래픽 엔진: HDR 렌더링, 2단 그림자, 대기 안개, 후처리(블룸·톤매핑·속도감), 물리 기반 재질, 동적 해상도
import * as THREE from '../lib/three.module.min.js';
import { clamp } from './util.js';

const V3 = THREE.Vector3;

// ───────── 모든 재질이 공유하는 유니폼 ─────────
export const U = {
  uSkyCube: { value: null }, // 배경 하늘 큐브 (안개 색으로도 사용)
  uFog: { value: new THREE.Vector4(0.0006, 0.012, 3.0, 1.0) }, // 밀도, 높이 감쇠, LOD, 하늘 밝기
  uSunDir: { value: new V3(0, 1, 0) }, uSunGlow: { value: new THREE.Color(0) },
  uShN: { value: null }, uShF: { value: null }, uShSoft: { value: new THREE.Vector2(1 / 1024, 1 / 1024) },
  uLampMap: { value: null }, uLampXf: { value: new THREE.Vector4(0, 0, 0, 0) }, uNight: { value: 0 },
  uHeadPos: { value: new V3() }, uHeadDir: { value: new V3(0, 0, 1) }, uHeadCol: { value: new THREE.Color(0) }, uHeadOn: { value: 0 },
  uWet: { value: 0 }, uTime: { value: 0 },
  uRefl: { value: null }, uReflMat: { value: new THREE.Matrix4() }, uReflOn: { value: 0 },
  uCarCube: { value: null }, uCarCubeOn: { value: 0 },
};
const HEAD_DECL = `
uniform vec3 uHeadPos; uniform vec3 uHeadDir; uniform vec3 uHeadCol; uniform float uHeadOn;
uniform sampler2D uLampMap; uniform vec4 uLampXf; uniform float uNight;
#define LAMPK 0.85`;

function patchChunks() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vWPos;\n#endif\n';
  C.fog_vertex = `#ifdef USE_FOG
  { vec4 wp_ = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    wp_ = instanceMatrix * wp_;
  #endif
  vWPos = ( modelMatrix * wp_ ).xyz; }
#endif\n`;
  C.fog_pars_fragment = `#ifdef USE_FOG
  varying vec3 vWPos;
  uniform samplerCube uSkyCube; uniform vec4 uFog; uniform vec3 uSunDir; uniform vec3 uSunGlow;
  ${HEAD_DECL}
  vec4 airFog( vec3 wp ) {
    vec3 d = wp - cameraPosition; float l = max( length( d ), 0.001 ); d /= l;
    float k = uFog.y, y = d.y * k;
    float amt = uFog.x * exp( - max( cameraPosition.y, 0.0 ) * k ) * ( abs( y ) > 1e-5 ? ( 1.0 - exp( - clamp( l * y, -20.0, 20.0 ) ) ) / y : l );
    float f = 1.0 - exp( - amt );
    vec3 c = textureLod( uSkyCube, normalize( vec3( d.x, max( d.y, 0.0 ) * 0.7 + 0.035, d.z ) ), uFog.z ).rgb * uFog.w;
    float s = max( dot( d, uSunDir ), 0.0 );
    c += uSunGlow * ( pow( s, 8.0 ) * 0.35 + pow( s, 64.0 ) * 0.6 );
    return vec4( c, f );
  }
#endif\n`;
  // 안개는 톤매핑 전에(선형 공간) 적용
  C.tonemapping_fragment = `#ifdef USE_FOG
  { vec4 af_ = airFog( vWPos );
  #ifdef FOG_ADD
    gl_FragColor.rgb *= 1.0 - af_.a;
  #else
    gl_FragColor.rgb = mix( gl_FragColor.rgb, af_.rgb, af_.a );
  #endif
  }
#endif
` + C.tonemapping_fragment;
  C.fog_fragment = '';
  // 하드웨어 비교 필터를 쓰는 2단 그림자 (가까이: 매 프레임, 멀리: 정적)
  C.shadowmap_pars_fragment = `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  uniform highp sampler2DShadow uShN; uniform highp sampler2DShadow uShF; uniform vec2 uShSoft;
  varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
  float pcf5( highp sampler2DShadow m, vec3 c, float t ) {
    float s = texture( m, c ) * 2.0;
    s += texture( m, c + vec3( -0.4, -1.3, 0.0 ) * t ) + texture( m, c + vec3( 1.3, -0.4, 0.0 ) * t );
    s += texture( m, c + vec3( 0.4, 1.3, 0.0 ) * t ) + texture( m, c + vec3( -1.3, 0.4, 0.0 ) * t );
    s += texture( m, c + vec3( -1.7, -1.7, 0.0 ) * t ) * 0.6 + texture( m, c + vec3( 1.7, 1.7, 0.0 ) * t ) * 0.6 + texture( m, c + vec3( 1.7, -1.7, 0.0 ) * t ) * 0.6 + texture( m, c + vec3( -1.7, 1.7, 0.0 ) * t ) * 0.6;
    return s / 8.4;
  }
  float sunShadow() {
    vec3 a = vDirectionalShadowCoord[ 0 ].xyz, b = vDirectionalShadowCoord[ 1 ].xyz;
    vec2 e = abs( a.xy * 2.0 - 1.0 ), g = abs( b.xy * 2.0 - 1.0 );
    float m = max( e.x, e.y ), s = 1.0, f = 1.0;
    if ( m < 1.0 && a.z < 1.0 ) s = pcf5( uShN, a - vec3( 0.0, 0.0, 0.0004 ), uShSoft.x );
    if ( m > 0.8 ) {
      if ( max( g.x, g.y ) < 0.99 && b.z < 1.0 ) f = pcf5( uShF, b - vec3( 0.0, 0.0, 0.0008 ), uShSoft.y );
      s = m >= 1.0 ? f : mix( s, f, smoothstep( 0.8, 1.0, m ) );
    }
    return s;
  }
#endif\n`;
  const L = C.lights_fragment_begin;
  const i0 = L.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const i1 = L.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  const dir = `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  { DirectionalLight dl_ = directionalLights[ 0 ];
    getDirectionalLightInfo( dl_, directLight );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      if ( receiveShadow ) directLight.color *= sunShadow();
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  }
#endif
#if defined( USE_FOG ) && defined( RE_Direct )
  if ( uHeadOn > 0.0 ) { // 전조등 (하향등 배광)
    vec3 hd = vWPos - uHeadPos; float hl = length( hd ); hd /= max( hl, 0.01 );
    float ax = dot( hd, uHeadDir );
    if ( ax > 0.3 && hl < 120.0 ) {
      vec3 hr = normalize( vec3( uHeadDir.z, 0.0, - uHeadDir.x ) );
      float sd = dot( hd, hr ) / ax, vt = ( hd.y - uHeadDir.y ) / ax;
      float cone = exp( - sd * sd * 3.2 ) * smoothstep( 0.035, -0.02, vt ) * ( 0.35 + 0.65 * smoothstep( -0.5, -0.03, vt ) ) + exp( - sd * sd * 6.0 - vt * vt * 90.0 ) * 0.5;
      directLight.color = uHeadCol * uHeadOn * cone * 420.0 / ( 14.0 + hl * hl ) * smoothstep( 120.0, 60.0, hl );
      directLight.direction = ( viewMatrix * vec4( - hd, 0.0 ) ).xyz; directLight.visible = true;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  }
#endif
`;
  C.lights_fragment_begin = L.slice(0, i0) + dir + L.slice(i1);
  // 가로등 빛 지도 + 환경광
  C.lights_fragment_maps = `#if defined( RE_IndirectDiffuse ) && defined( USE_FOG )
  if ( uNight > 0.0 ) {
    vec2 luv = vWPos.xz * uLampXf.xy + uLampXf.zw;
    vec3 wn_ = inverseTransformDirection( geometryNormal, viewMatrix );
    if ( luv.x > 0.0 && luv.x < 1.0 && luv.y > 0.0 && luv.y < 1.0 )
      irradiance += texture2D( uLampMap, luv ).rgb * uNight * ( 0.42 + 0.58 * max( wn_.y, 0.0 ) ) * LAMPK * exp( - max( vWPos.y - 1.0, 0.0 ) * 0.16 );
  }
#endif
` + C.lights_fragment_maps;
}
patchChunks();

// 기본: 모든 재질에 공유 유니폼 연결
const addU = sh => { for (const k in U) sh.uniforms[k] = U[k]; };
THREE.Material.prototype.onBeforeCompile = addU;

// 재질에 셰이더 조각 추가. parts: {pars, vpars, vert, color, rough, normal, emissive, end}
export function hook(m, key, parts = {}, uniforms = {}) {
  m.onBeforeCompile = sh => {
    addU(sh); Object.assign(sh.uniforms, uniforms);
    let v = sh.vertexShader, f = sh.fragmentShader;
    if (parts.vpars) v = v.replace('#include <common>', '#include <common>\n' + parts.vpars);
    if (parts.vert) v = v.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + parts.vert);
    if (parts.vbegin) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + parts.vbegin);
    if (parts.vcolor) v = v.replace('#include <color_vertex>', '#include <color_vertex>\n' + parts.vcolor);
    // 안개 변수(vWPos)를 쓰므로 fog_pars 뒤에 선언
    if (parts.pars) f = f.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + parts.pars);
    if (parts.color) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + parts.color);
    if (parts.rough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + parts.rough);
    if (parts.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + parts.normal);
    if (parts.emissive) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + parts.emissive);
    if (parts.end) f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + parts.end);
    sh.vertexShader = v; sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'hk:' + key;
  return m;
}

// ───────── 하늘 굽기 ─────────
const SKY_VS = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = `varying vec3 vD;
uniform vec3 uSun; uniform float uSunE; uniform float uMie; uniform vec3 uCloudSun; uniform vec3 uCloudAmb; uniform float uCover; uniform float uOver; uniform vec3 uBase; uniform vec3 uHaze; uniform vec3 uGround; uniform float uStars; uniform float uSeed;
float h3(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*n3(p); p=p*2.03+17.1; a*=.5; } return s*1.1; }
vec2 sph(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 atmos(vec3 d){ // 단일 산란 (레일리 + 미)
  const float Re=6371e3, Ra=6451e3; const vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6); float bM=21e-6*uMie;
  vec3 o=vec3(0.,Re+60.,0.); float t1=sph(o,d,Ra).y; float dt=t1/18.; vec3 R=vec3(0.),M=vec3(0.); float oR=0.,oM=0.,oO=0.; const vec3 bO=vec3(2.1e-6,4.4e-6,.25e-6);
  for(int i=0;i<18;i++){ vec3 p=o+d*(float(i)+.5)*dt; float h=length(p)-Re; float hr=exp(-h/8000.)*dt, hm=exp(-h/1200.)*dt; oR+=hr; oM+=hm; oO+=max(0.,1.-abs(h-25000.)/15000.)*dt;
    float lt=sph(p,uSun,Ra).y, ls=lt/7.; float lR=0.,lM=0.,lO=0.; bool sh=false;
    for(int j=0;j<7;j++){ float lh=length(p+uSun*(float(j)+.5)*ls)-Re; if(lh<-3000.){sh=true;break;} lh=max(lh,0.); lR+=exp(-lh/8000.)*ls; lM+=exp(-lh/1200.)*ls; lO+=max(0.,1.-abs(lh-25000.)/15000.)*ls; }
    if(!sh){ vec3 a=exp(-(bR*(oR+lR)+bM*1.1*(oM+lM)+bO*(oO+lO))); R+=a*hr; M+=a*hm; } }
  float mu=dot(d,uSun), g=.76; float pR=.0597*(1.+mu*mu), pM=.1194*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
  return uSunE*(R*bR*pR+M*bM*min(pM,2.2)); }
float dens(vec3 p, float hi){ float b=fbm3(p*.55+uSeed); float d=b-(1.-uCover); if(hi>0.) d-=(1.-fbm3(p*3.1+uSeed))*.16*hi; return d; }
void main(){
  vec3 d=normalize(vD); vec3 u=normalize(vec3(d.x,max(d.y,.004),d.z));
  vec3 c=uSunE>0. ? atmos(u) : vec3(0.);
  c+=mix(uHaze,uBase,pow(clamp(u.y,0.,1.),.42));
  if(uStars>0.&&d.y>0.){ vec3 q=d*170.; vec3 i=floor(q); float r=h3(i); vec3 o=vec3(h3(i+7.),h3(i+13.),h3(i+19.)); float s=smoothstep(.16,.0,length(fract(q)-.25-.5*o)); c+=uStars*step(.985,r)*s*(.4+3.*fract(r*917.))*smoothstep(.02,.35,d.y); }
  // 구름: 얇은 층을 여러 단계로 통과하며 적분
  if(u.y>.01&&uCover>0.){
    float mu=max(dot(u,uSun),0.); vec3 acc=vec3(0.); float T=1.;
    float far=1./(u.y+.06);
    for(int i=0;i<14;i++){ float k=(float(i)+h3(vec3(gl_FragCoord.xy,float(i)))*.7)/14.; float h=mix(1.,1.55,k); vec3 p=vec3(u.x,0.,u.z)*h*far*1.15; p.y=k*1.1;
      float prof=smoothstep(0.,.18,k)*smoothstep(1.,.35,k); float dn=dens(p,1.)*prof;
      if(dn>0.){ float a=1.-exp(-dn*7.5); float ld=max(dens(p+uSun*.22,0.),0.)+max(dens(p+uSun*.5,0.),0.)*.8; float lit=exp(-ld*4.2)*(1.-.45*exp(-dn*9.));
        vec3 col=uCloudSun*lit*(.75+1.8*pow(mu,10.))+uCloudAmb*(.55+.45*k); acc+=T*a*col; T*=1.-a; if(T<.03) break; } }
    float fade=smoothstep(.015,.16,u.y); c=mix(c,c*T+acc,fade);
    // 높은 새털구름
    float ci=smoothstep(.52,.86,fbm(vec3(u.x*far*.9,uSeed,u.z*far*2.6)))*.35*T*fade; c=mix(c,uCloudSun*.8+uCloudAmb*.6,ci);
  }
  if(uOver>0.){ float n=fbm(vec3(u.xz/(u.y+.25)*1.7,uSeed)); c=mix(c,uCloudAmb*(.55+.8*n)*mix(1.15,.85,u.y),uOver); }
  if(d.y<0.) c=mix(c,uGround,smoothstep(0.,-.06,d.y));
  gl_FragColor=vec4(max(c,0.),1.);
}`;

// ───────── 시간대/날씨 ─────────
// az/el: 해(달)의 방위·고도(도). E: 직사광 세기
export const TIMES = {
  day: { name: '맑은 낮', az: 145, el: 46, E: 8.5, skyE: 26, mie: 0.8, cover: 0.47, over: 0, base: 0, haze: 0x4a5a70, ground: 0x5a564e, fog: [0.00055, 0.010], glow: 0.05, exp: 0.8, night: 0, wet: 0, bloom: 0.045, sat: 1.07, tint: [1.0, 1.0, 1.0], cAmb: [0.42, 0.52, 0.68], cSun: 1.05, env: 1 },
  golden: { name: '해 질 녘', az: 118, el: 9.5, E: 9.5, skyE: 30, mie: 1.7, cover: 0.5, over: 0, base: 0x05070c, haze: 0x140d08, ground: 0x4a3c30, fog: [0.0010, 0.014], glow: 0.36, exp: 1.05, night: 0.12, wet: 0, bloom: 0.085, sat: 1.1, tint: [1.05, 1.0, 0.95], cAmb: [0.30, 0.30, 0.40], cSun: 1.25, env: 1 },
  night: { name: '밤', az: 215, el: 42, E: 0.22, skyE: 0, mie: 1, cover: 0.42, over: 0, base: 0x05080f, haze: 0x241c1a, ground: 0x14120f, fog: [0.0009, 0.018], glow: 0, exp: 2.0, night: 1, wet: 0, bloom: 0.13, sat: 1.06, tint: [0.98, 1.0, 1.05], cAmb: [0.020, 0.022, 0.032], cSun: 0.12, stars: 0.35, moon: true, env: 1 },
  rain: { name: '비 온 밤', az: 215, el: 50, E: 0.05, skyE: 0, mie: 1, cover: 0, over: 1, base: 0x0a0d13, haze: 0x2c2422, ground: 0x100f0e, fog: [0.0021, 0.022], glow: 0, exp: 2.0, night: 1, wet: 1, bloom: 0.17, sat: 1.05, tint: [0.97, 1.0, 1.06], cAmb: [0.045, 0.043, 0.050], cSun: 0.05, moon: true, env: 1 },
};
export const TIME_ORDER = ['day', 'golden', 'night', 'rain'];

const GRADE = `uniform float uExp; uniform float uSat; uniform vec3 uTint;
vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; vec3 a=x*(x+.0245786)-.000090537, b=x*(.983729*x+.432951)+.238081; x=a/b; x=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x; return clamp(x,0.,1.); }
vec3 grade(vec3 c){ c=aces(c*uExp*uTint*1.35); float l=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(l),c,uSat),0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }`;
export const gradeU = { uExp: { value: 1 }, uSat: { value: 1 }, uTint: { value: new V3(1, 1, 1) } };
// HDR 텍스처를 화면(HUD)에 그릴 때 쓰는 재질
export function hudTexMaterial(tex, mask) {
  return new THREE.ShaderMaterial({
    uniforms: { ...gradeU, map: { value: tex }, mk: { value: mask } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: GRADE + 'varying vec2 vUv; uniform sampler2D map; uniform sampler2D mk; void main(){ gl_FragColor=vec4(grade(texture2D(map,vec2(1.-vUv.x,vUv.y)).rgb),texture2D(mk,vUv).r); }',
  });
}

const FS_VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export class Gfx {
  constructor(canvas, quality) {
    this.q = quality;
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (!R.capabilities.isWebGL2) throw new Error('WebGL2 필요');
    this.maxPR = Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1);
    R.setPixelRatio(this.maxPR);
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping; // 톤매핑은 합성 단계에서 직접
    R.info.autoReset = false;
    const ex = R.extensions;
    this.hdr = ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float');
    this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 1, 2); // USE_FOG 활성화용 (실제 계산은 airFog)
    this.samples = quality === 'low' ? 0 : Math.min(4, R.capabilities.maxSamples);
    this.scale = 1; this.W = 2; this.H = 2;
    this.dyn = []; // 움직이는 그림자 물체
    this.buildLights(); this.buildSky(); this.buildPost();
    this.resetDyn();
  }

  // ───── 빛/그림자 ─────
  buildLights() {
    const S = this.scene, q = this.q;
    this.near = new THREE.DirectionalLight(0xffffff, 1); this.far = new THREE.DirectionalLight(0xffffff, 0);
    S.add(this.near, this.near.target, this.far, this.far.target);
    this.renderer.shadowMap.enabled = q !== 'low'; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.nE = q === 'high' ? 62 : 48; this.fE = 340; this.nN = q === 'high' ? 2048 : 1024; this.fN = q === 'high' ? 4096 : 2048;
    if (q !== 'low') {
      const set = (l, E, n, far, nb) => {
        l.castShadow = true; const sh = l.shadow; sh.mapSize.set(n, n); sh.autoUpdate = false; sh.normalBias = nb; sh.bias = 0;
        Object.assign(sh.camera, { left: -E, right: E, top: E, bottom: -E, near: 1, far }); sh.camera.updateProjectionMatrix();
        const dt = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
        sh.map = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: dt });
        return dt;
      };
      U.uShN.value = set(this.near, this.nE, this.nN, 520, 0.05);
      U.uShF.value = set(this.far, this.fE, this.fN, 1500, 0.55);
      U.uShSoft.value.set(1 / this.nN, 0.8 / this.fN);
      // 그림자만 갱신할 때 쓰는 가짜 카메라 (아무것도 보이지 않음)
      this.dummyCam = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02); this.dummyCam.position.set(0, -9999, 0); this.dummyCam.lookAt(0, -19999, 1); this.dummyCam.layers.enableAll(); this.dummyCam.updateMatrixWorld();
      this.dummyRT = new THREE.WebGLRenderTarget(1, 1);
      this.farAnchor = new V3(1e9, 0, 1e9);
    }
    // 저사양: 환경맵 대신 반구광
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0); S.add(this.hemi);
    this.sunDir = new V3(0, 1, 0);
  }
  snap(light, c, E, n, dist) {
    const f = this._f || (this._f = new V3()), r = this._r || (this._r = new V3()), u = this._u || (this._u = new V3()), p = this._p || (this._p = new V3());
    f.copy(this.sunDir).negate(); r.set(0, 1, 0).cross(f).normalize(); u.crossVectors(f, r);
    const tx = 2 * E / n; p.copy(c); const a = p.dot(r), b = p.dot(u);
    p.addScaledVector(r, Math.round(a / tx) * tx - a).addScaledVector(u, Math.round(b / tx) * tx - b);
    light.target.position.copy(p); light.position.copy(p).addScaledVector(this.sunDir, dist);
    light.target.updateMatrixWorld(); light.updateMatrixWorld();
  }
  // 프레임마다: 초점(차량) 주변 그림자 갱신
  shadows(focus) {
    if (this.q === 'low') return;
    if (Math.hypot(focus.x - this.farAnchor.x, focus.z - this.farAnchor.z) > 110 || this.farDirty) {
      this.farAnchor.copy(focus); this.farDirty = false;
      this.snap(this.far, focus, this.fE, this.fN, 700);
      const sv = this.dyn.map(o => o.castShadow); this.dyn.forEach(o => { o.castShadow = false; });
      this.far.shadow.needsUpdate = true; this.near.shadow.needsUpdate = false; this.shadowPass();
      this.dyn.forEach((o, i) => { o.castShadow = sv[i]; });
    }
    this.snap(this.near, focus, this.nE, this.nN, 260);
    this.near.shadow.needsUpdate = true; this.shadowPass();
  }
  shadowPass() { const v = this.dome.visible; this.dome.visible = false; this.pass(this.dummyRT, this.dummyCam); this.dome.visible = v; }
  pass(rt, cam, face = 0) { const R = this.renderer; R.setRenderTarget(rt, face); R.clear(); R.render(this.scene, cam); }
  addDyn(root) { root.traverse(o => { if (o.isMesh) this.dyn.push(o); }); }
  removeDyn(root) { const s = new Set(); root.traverse(o => s.add(o)); this.dyn = this.dyn.filter(o => !s.has(o)); }

  // ───── 하늘/환경광 ─────
  buildSky() {
    const q = this.q, n = q === 'high' ? 1024 : q === 'mid' ? 640 : 384;
    const size = /[?&]fastsky/.test(location.search) ? 256 : n;
    this.skyRT = new THREE.WebGLCubeRenderTarget(size, { type: this.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    U.uSkyCube.value = this.skyRT.texture;
    const c3 = () => ({ value: new THREE.Color(0) });
    this.skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, vertexShader: SKY_VS, fragmentShader: SKY_FS,
      uniforms: { uSun: { value: new V3() }, uSunE: { value: 20 }, uMie: { value: 1 }, uCloudSun: c3(), uCloudAmb: c3(), uCover: { value: 0.5 }, uOver: { value: 0 }, uBase: c3(), uHaze: c3(), uGround: c3(), uStars: { value: 0 }, uSeed: { value: 3.7 } } });
    this.bakeScene = new THREE.Scene(); this.bakeScene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.skyM));
    this.cubeCam = new THREE.CubeCamera(0.1, 10, this.skyRT); this.bakeScene.add(this.cubeCam);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    // 화면에 그리는 하늘: 구운 큐브 + 선명한 해/달
    this.domeU = { uSkyCube: U.uSkyCube, uSunDir: U.uSunDir, uDisc: { value: new THREE.Color(0) }, uMoon: { value: 0 } };
    const dome = this.dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, uniforms: this.domeU,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform samplerCube uSkyCube; uniform vec3 uSunDir; uniform vec3 uDisc; uniform float uMoon;
        void main(){ vec3 d=normalize(vD); vec3 c=textureLod(uSkyCube,d,0.).rgb; float m=dot(d,uSunDir);
        if(uMoon>0.){ float a=acos(clamp(m,-1.,1.)); vec3 q=(d-uSunDir)*60.; float t=.82+.18*sin(q.x*5.+sin(q.y*7.)*2.)*sin(q.y*4.+1.); c+=uDisc*(smoothstep(.0135,.0125,a)*t+exp(-a*26.)*.018); }
        else c+=uDisc*(smoothstep(.99996,.99999,m)+pow(max(m,0.),1800.)*.05);
        gl_FragColor=vec4(c,1.); }` }));
    dome.frustumCulled = false; dome.renderOrder = 900; dome.matrixAutoUpdate = false; dome.name = 'sky';
    this.scene.add(dome);
  }
  setTime(key, azShift = 0) {
    const P = this.P = TIMES[key] || TIMES.day; this.time = key;
    const az = (P.az + azShift) * Math.PI / 180, el = P.el * Math.PI / 180;
    const d = this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    U.uSunDir.value.copy(d);
    // 대기를 지난 햇빛의 색
    const m = 1 / (Math.sin(el) + 0.15 * Math.pow(P.el + 3.885, -1.253)), tr = [0.046, 0.109, 0.238].map(t => Math.exp(-(t + 0.024 * P.mie) * m));
    const sc = new THREE.Color().setRGB(tr[0], tr[1], tr[2]); if (P.moon) sc.setRGB(0.62, 0.74, 1.0);
    const E = P.E; this.sunColor = sc;
    this.near.color.copy(sc); this.near.intensity = E; this.far.color.copy(sc); this.far.intensity = 0;
    U.uSunGlow.value.copy(sc).multiplyScalar(P.glow);
    U.uFog.value.set(P.fog[0], P.fog[1], Math.max(0, Math.log2(this.skyRT.width / 24)), 1);
    U.uNight.value = P.night; U.uWet.value = P.wet;
    const s = this.skyM.uniforms;
    s.uSun.value.copy(d); s.uSunE.value = P.skyE; s.uMie.value = P.mie; s.uCover.value = P.cover; s.uOver.value = P.over; s.uStars.value = P.stars || 0;
    s.uCloudSun.value.copy(sc).multiplyScalar(P.cSun); s.uCloudAmb.value.setRGB(...P.cAmb);
    s.uBase.value.set(P.base); s.uHaze.value.set(P.haze); s.uGround.value.set(P.ground).multiplyScalar(P.moon ? 1 : 0.55 * Math.min(1, E * Math.sin(el) / 5 + 0.25));
    this.domeU.uDisc.value.copy(sc).multiplyScalar(P.moon ? (P.over ? 0 : 5) : 700); this.domeU.uMoon.value = P.moon ? 1 : 0;
    const R = this.renderer, rt0 = R.getRenderTarget();
    this.cubeCam.update(R, this.bakeScene);
    if (this.q !== 'low') { if (this.envRT) this.envRT.dispose(); this.envRT = this.pmrem.fromCubemap(this.skyRT.texture); this.scene.environment = this.envRT.texture; }
    else { const k = P.moon ? 0.12 : 1.9; this.hemi.intensity = k; this.hemi.color.set(P.moon ? 0x8fa0c8 : key === 'golden' ? 0xffdcc0 : 0xcfe0ff); this.hemi.groundColor.set(P.moon ? 0x403830 : 0x80786c); }
    R.setRenderTarget(rt0);
    gradeU.uExp.value = P.exp; gradeU.uSat.value = P.sat; gradeU.uTint.value.set(...P.tint);
    this.farDirty = true; this.crFirst = true;
  }

  // ───── 후처리 ─────
  buildPost() {
    const g = this.tri = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.ps = new THREE.Scene(); this.pm = new THREE.Mesh(g); this.pm.frustumCulled = false; this.ps.add(this.pm); this.pc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (u, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS_VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.downM = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, th: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; uniform float th;
      vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(60.)); return c; }
      void main(){ vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.)),f=s(vec2(-2.,0.)),g=s(vec2(2.,0.)),h=s(vec2(0.,-2.)),i=s(vec2(0.,2.));
      vec3 r=(a+b+c+d)*.15+e*.16+(f+g+h+i)*.06; if(first>0.){ float l=max(r.r,max(r.g,r.b)); r*=smoothstep(th*.35,th*1.6,l)/(1.+l*.012); } gl_FragColor=vec4(r,1.); }`);
    this.upM = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 r=texture2D(t,vUv).rgb*4.;
      r+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.;
      r+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(r/16.,1.); }`);
    this.upM.blending = THREE.AdditiveBlending; this.upM.transparent = true;
    this.compU = { ...gradeU, t: { value: null }, b: { value: null }, bk: { value: 0.05 }, uBlur: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.55) }, uSeed: { value: 0 }, uAsp: { value: 2 }, uShaft: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, uShaftC: { value: new THREE.Color(1, 1, 1) }, uEdge: { value: 0.3 }, uFade: { value: 1 } };
    this.compM = mk(this.compU, GRADE + `varying vec2 vUv; uniform sampler2D t; uniform sampler2D b; uniform float bk; uniform float uBlur; uniform vec2 uC; uniform float uSeed; uniform float uAsp; uniform vec4 uShaft; uniform vec3 uShaftC; uniform float uEdge; uniform float uFade;
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec2 d=vUv-uC; float r2=dot(d*vec2(1.,.8),d*vec2(1.,.8)); vec3 c; float n=h2(gl_FragCoord.xy+uSeed*91.);
      if(uBlur>.002){ float k=uBlur*smoothstep(.03,.3,r2); c=vec3(0.); for(int i=0;i<6;i++) c+=texture2D(t,vUv-d*k*(float(i)+n)/6.).rgb; c/=6.; }
      else { vec2 ca=d*r2*.0045; c=vec3(texture2D(t,vUv+ca).r,texture2D(t,vUv).g,texture2D(t,vUv-ca).b); }
      vec3 bl=texture2D(b,vUv).rgb;
      if(uShaft.z>.001){ vec2 q=vUv,s=(uShaft.xy-vUv)*.085; float w=1.; vec3 a=vec3(0.); q+=s*n; for(int i=0;i<10;i++){ a+=texture2D(b,q).rgb*w; w*=.88; q+=s; } bl+=a*.1*uShaft.z*uShaftC; }
      c+=bl*bk; c=grade(c); float v=dot(vUv-.5,vUv-.5); c*=1.-uEdge*v*1.7; c+=(n-.5)*.018; gl_FragColor=vec4(c*uFade,1.); }`);
    this.bloomOn = this.q !== 'low'; this.blur = 0;
  }
  setSize(w, h) { this.W = w; this.H = h; this.renderer.setPixelRatio(this.maxPR); this.renderer.setSize(w, h); this.alloc(); }
  alloc() {
    const pr = this.maxPR * this.scale, w = Math.max(2, Math.round(this.W * pr)), h = Math.max(2, Math.round(this.H * pr));
    if (this.rt && this.rt.width === w && this.rt.height === h) return;
    const o = { type: this.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples }); else this.rt.setSize(w, h);
    if (this.bloomOn) {
      const N = 5; let bw = w >> 1, bh = h >> 1; this.bl = this.bl || [];
      for (let i = 0; i < N; i++) { bw = Math.max(2, bw); bh = Math.max(2, bh); if (!this.bl[i]) this.bl[i] = new THREE.WebGLRenderTarget(bw, bh, { ...o, depthBuffer: false }); else this.bl[i].setSize(bw, bh); bw >>= 1; bh >>= 1; }
    } else if (!this.blackT) { this.blackT = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blackT.needsUpdate = true; }
    this.compU.uAsp.value = w / h;
  }
  quad(m, rt) { const R = this.renderer; this.pm.material = m; R.setRenderTarget(rt); R.render(this.ps, this.pc); }
  render(camera) {
    const R = this.renderer, C = this.compU;
    this.pass(this.rt, camera);
    this.lastInfo = { calls: R.info.render.calls, tris: R.info.render.triangles };
    if (this.bloomOn) {
      const b = this.bl; let src = this.rt;
      const ac = R.autoClear; R.autoClear = false;
      this.downM.uniforms.th.value = 1 / gradeU.uExp.value;
      for (let i = 0; i < b.length; i++) { this.downM.uniforms.t.value = src.texture; this.downM.uniforms.px.value.set(1 / src.width, 1 / src.height); this.downM.uniforms.first.value = i === 0 ? 1 : 0; this.quad(this.downM, b[i]); src = b[i]; }
      for (let i = b.length - 1; i > 0; i--) { this.upM.uniforms.t.value = b[i].texture; this.upM.uniforms.px.value.set(1 / b[i].width, 1 / b[i].height); this.quad(this.upM, b[i - 1]); }
      R.autoClear = ac;
      C.b.value = b[0].texture; C.bk.value = this.P.bloom;
      // 햇살 (해가 화면 안에 있을 때)
      const p = this._sp || (this._sp = new V3()); p.copy(this.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
      const vis = p.z < 1 && !this.P.moon ? clamp(1.35 - Math.max(Math.abs(p.x), Math.abs(p.y)), 0, 1) : 0;
      C.uShaft.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, vis * (this.P.glow > 0.3 ? 1.1 : 0.4), 0); C.uShaftC.value.copy(this.sunColor);
    } else { C.b.value = this.blackT; C.bk.value = 0; C.uShaft.value.z = 0; }
    C.t.value = this.rt.texture; C.uBlur.value = this.blur; C.uSeed.value = (U.uTime.value * 7.13) % 10;
    this.quad(this.compM, null);
  }
  overlay(scene, cam) { const R = this.renderer, a = R.autoClear; R.autoClear = false; R.setRenderTarget(null); R.render(scene, cam); R.autoClear = a; }

  // ───── 차체 반사 (주변을 실시간 큐브맵으로) ─────
  carReflect(pos, hide) {
    if (this.q === 'low') return;
    if (!this.crRT) {
      const n = this.q === 'high' ? 256 : 128;
      this.crRT = new THREE.WebGLCubeRenderTarget(n, { type: this.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.crCam = new THREE.CubeCamera(0.4, 900, this.crRT); this.crCam.updateCoordinateSystem ? (this.crCam.coordinateSystem = this.renderer.coordinateSystem, this.crCam.updateCoordinateSystem()) : 0;
      this.crF = 0; this.crFirst = true; U.uCarCube.value = this.crRT.texture;
    }
    const cam = this.crCam; cam.position.copy(pos); cam.updateMatrixWorld(true);
    const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
    U.uCarCubeOn.value = 0; U.uCarCube.value = null;
    const n = this.crFirst ? 6 : 1;
    for (let i = 0; i < n; i++) { const f = this.crF; this.crRT.texture.generateMipmaps = f === 5; this.pass(this.crRT, cam.children[f], f); this.crF = (f + 1) % 6; }
    this.crFirst = false; hide.forEach((o, i) => { o.visible = vis[i]; });
    U.uCarCubeOn.value = 1; U.uCarCube.value = this.crRT.texture; this.renderer.setRenderTarget(null);
  }

  // ───── 젖은 노면 평면 반사 (평평한 도심 전용) ─────
  planar(camera, on) {
    U.uReflOn.value = 0;
    if (!on || this.q === 'low') return;
    if (!this.plRT) { this.plRT = new THREE.WebGLRenderTarget(this.q === 'high' ? 768 : 512, this.q === 'high' ? 384 : 256, { type: this.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.plCam = new THREE.PerspectiveCamera(); U.uRefl.value = this.plRT.texture; }
    const c = this.plCam, p = camera.position; c.layers.set(0); c.fov = camera.fov; c.aspect = camera.aspect; c.near = Math.max(camera.near, 0.3); c.far = 700; c.updateProjectionMatrix();
    const f = new V3(0, 0, -1).applyQuaternion(camera.quaternion), u = new V3(0, 1, 0).applyQuaternion(camera.quaternion);
    c.position.set(p.x, -p.y, p.z); c.up.set(u.x, -u.y, u.z).negate(); c.lookAt(p.x + f.x, -p.y - f.y, p.z + f.z); c.updateMatrixWorld();
    // 지면 아래를 잘라내는 비스듬한 근평면
    const pl = new THREE.Plane(new V3(0, 1, 0), -0.02).applyMatrix4(c.matrixWorldInverse), q = new THREE.Vector4(), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    U.uReflMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    q.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    U.uRefl.value = null; this.pass(this.plRT, c); U.uRefl.value = this.plRT.texture; U.uReflOn.value = 1; this.renderer.setRenderTarget(null);
  }

  // ───── 동적 해상도 ─────
  resetDyn() { this.dt = { sum: 0, n: 0, hold: 2.5, cap: 1, good: 0 }; }
  tune(dt) { // 프레임이 밀리면 내부 해상도를 낮춘다
    const D = this.dt; if (dt > 0.2) return false;
    if (D.hold > 0) { D.hold -= dt; return false; }
    D.sum += dt; D.n++; if (D.n < 40) return false;
    const a = D.sum / D.n; D.sum = 0; D.n = 0; let s = this.scale;
    if (a > 1 / 47) { if (D.up) D.cap = s - 0.01; D.up = false; s = Math.max(0.5, s - (a > 1 / 32 ? 0.2 : 0.1)); D.good = 0; }
    else if (a < 1 / 57) { if (++D.good > 14 && s + 0.1 <= D.cap + 0.001) { s = Math.min(1, s + 0.1); D.good = 0; D.up = true; } } else D.good = 0;
    if (Math.abs(s - this.scale) > 0.01) { this.scale = s; this.alloc(); D.hold = 1.2; return true; }
    return false;
  }
}

// ───────── 재질 공장 ─────────
let LOW = false;
export const setLow = v => { LOW = v; };
export const isLow = () => LOW;
// 일반 표면 재질 (저사양에서는 램버트)
export function mat(o = {}) {
  if (LOW) { const { roughness, metalness, roughnessMap, metalnessMap, normalMap, normalScale, envMapIntensity, ...r } = o; return new THREE.MeshLambertMaterial(r); }
  return new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
}
// 빛나는(가산) 재질: 안개에 맞춰 어두워짐
export function glowMat(o = {}, Cls = THREE.MeshBasicMaterial) {
  const m = new Cls({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, ...o });
  m.defines = { ...(m.defines || {}), FOG_ADD: '' };
  return m;
}
// 자동차 도장: 금속 플레이크 + 투명 코팅 반사
export function carPaint(o = {}, extra = {}) {
  if (LOW) return hook(new THREE.MeshPhongMaterial({ shininess: 80, specular: 0x555555, color: o.color ?? 0xffffff, map: o.map || null, vertexColors: !!o.vertexColors }), 'paintlow' + (extra.key || ''), extra, extra.uniforms);
  const m = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.38, ...o });
  return hook(m, 'paint' + (extra.key || ''), {
    ...extra,
    pars: 'uniform samplerCube uCarCube; uniform float uCarCubeOn;\n#define CARREFL\n#undef LAMPK\n#define LAMPK 0.4\n' + (extra.pars || ''),
    end: `{ vec3 V_ = normalize( vViewPosition ), N_ = normalize( vNormal ) * ( gl_FrontFacing ? 1.0 : 1.0 ); float nv = clamp( dot( N_, V_ ), 0.0, 1.0 );
      float F_ = 0.045 + 0.955 * pow( 1.0 - nv, 5.0 ); vec3 R_ = inverseTransformDirection( reflect( - V_, N_ ), viewMatrix );
      vec3 e_ = uCarCubeOn > 0.5 ? textureLod( uCarCube, R_, 0.0 ).rgb : textureLod( uSkyCube, R_, 1.0 ).rgb;
      float ck = COATK; reflectedLight.directDiffuse *= 1.0 - F_ * ck; reflectedLight.indirectDiffuse *= 1.0 - F_ * ck; reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * ( 1.0 - F_ * ck ) + min( e_, vec3( 30.0 ) ) * F_ * ck;
      #if NUM_DIR_LIGHTS > 0
      vec3 H_ = normalize( V_ + directionalLights[ 0 ].direction ); float sh_ = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      if ( receiveShadow ) sh_ = sunShadow();
      #endif
      reflectedLight.directSpecular += directionalLights[ 0 ].color * sh_ * pow( max( dot( N_, H_ ), 0.0 ), 900.0 ) * 6.0 * F_ * ck;
      #endif
    }`.replace(/COATK/g, extra.coat || '1.0'),
  }, extra.uniforms);
}
