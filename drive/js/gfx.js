// 그래픽 엔진: HDR 렌더링, 2단 그림자, 대기 안개, 구름 그림자, 후처리(주변광 차폐·움직임 흐림·블룸·렌즈 빛·앞유리 빗방울·톤매핑), 물리 기반 재질, 동적 해상도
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
  uNz: { value: null }, uDrops: { value: 0 }, uSnow: { value: 0 }, uCloudS: { value: new THREE.Vector4(0, 0.5, 0, 0) }, // 구름 그림자: 세기, 문턱, 흐름
};
{ // 모든 셰이더가 함께 쓰는 노이즈 (한 번 읽기로 부드러운 값 노이즈)
  const n = 256, a = new Uint8Array(n * n); let q = 1234567; for (let i = 0; i < a.length; i++) { q = (Math.imul(q, 1664525) + 1013904223) | 0; a[i] = (q >>> 13) & 255; }
  const t = new THREE.DataTexture(a, n, n, THREE.RedFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.userData.keep = true; U.uNz.value = t;
}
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
  C.fog_pars_fragment = `uniform sampler2D uNz;
#ifdef USE_FOG
  varying vec3 vWPos;
  uniform samplerCube uSkyCube; uniform vec4 uFog; uniform vec3 uSunDir; uniform vec3 uSunGlow;
  ${HEAD_DECL}
  uniform vec4 uCloudS;
  float cloudSh_( vec3 w ) {
    if ( uCloudS.x <= 0.0 ) return 1.0;
    vec2 p = ( w.xz - uSunDir.xz / max( uSunDir.y, 0.25 ) * w.y ) * 0.0046 + uCloudS.zw, i = floor( p ), f = p - i; f = f * f * ( 3.0 - 2.0 * f );
    float a = textureLod( uNz, ( i + f + 0.5 ) * 0.00390625, 0.0 ).r; p = p * 2.3 + 7.0; i = floor( p ); f = p - i; f = f * f * ( 3.0 - 2.0 * f );
    a = a * 0.66 + textureLod( uNz, ( i + f + 0.5 ) * 0.00390625, 0.0 ).r * 0.34;
    return 1.0 - uCloudS.x * smoothstep( uCloudS.y, uCloudS.y + 0.17, a );
  }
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
    #ifdef USE_FOG
      directLight.color *= cloudSh_( vWPos );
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
      directLight.color = uHeadCol * uHeadOn * cone * 420.0 / ( 62.0 + hl * hl ) * smoothstep( 120.0, 60.0, hl );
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
  // 알파 = 움직임 흐림 가림막: 내 차와 운전석(SELF)은 0, 나머지는 1. A2C: 잎 가장자리를 멀티샘플로 부드럽게
  C.opaque_fragment = `#if defined( OPAQUE ) && ! defined( A2C )
  diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
  diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );
#if defined( SELF ) && defined( OPAQUE )
  gl_FragColor.a = 0.0;
#endif`;
  C.alphatest_fragment = `#if defined( A2CR )
  if ( diffuseColor.a < 0.04 ) discard;
#elif defined( A2C )
  diffuseColor.a = clamp( ( diffuseColor.a - alphaTest ) / max( fwidth( diffuseColor.a ), 1e-4 ) + 0.5, 0.0, 1.0 ); if ( diffuseColor.a < 0.04 ) discard;
#else
` + C.alphatest_fragment + '\n#endif';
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
    if (parts.phys) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + parts.phys);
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
const SKY_FS = `varying vec3 vD; uniform float uAur; uniform vec3 uAnti; uniform float uWarm;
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
float bil(vec3 p){ float a=.55,s=0.; for(int i=0;i<3;i++){ s+=a*abs(2.*n3(p)-1.); p=p*2.13+11.3; a*=.5; } return s; } // 뭉게구름의 볼록한 결
float dens(vec3 p, float hi){ float k=p.y/1.1, b=fbm3(vec3(p.x,p.y*.7,p.z)*.55+uSeed); float d=b-(1.-uCover)-k*k*.17; if(hi>0.&&d>-.16){ d+=(.40-bil(p*1.55+uSeed))*.27; d+=(.40-bil(p*5.1+uSeed*2.))*.115; } return d; }
void main(){
  vec3 d=normalize(vD); vec3 u=normalize(vec3(d.x,max(d.y,.004),d.z));
  vec3 c=uSunE>0. ? atmos(u) : vec3(0.);
  if(uSunE>0.){ float hz=1.-smoothstep(0.,.30,u.y), l=dot(c,vec3(.2126,.7152,.0722)), ms=max(dot(normalize(vec3(u.x,0.,u.z)),normalize(vec3(uSun.x,0.,uSun.z))),0.); c=mix(c,l*uAnti,hz*.82*(1.-.75*ms*ms*ms*uWarm)); }
  c+=mix(uHaze,uBase,pow(clamp(u.y,0.,1.),.42));
  if(uStars>0.&&d.y>0.){ float mw=dot(d,normalize(vec3(.42,.38,-.82))); float mb=exp(-mw*mw*11.); c+=uStars*mb*pow(fbm(d*5.+3.),2.2)*(1.-.75*smoothstep(.45,.7,fbm(d*8.+9.)))*vec3(.055,.058,.085)*smoothstep(.03,.4,d.y); vec3 q=d*170.; vec3 i=floor(q); float r=h3(i); vec3 o=vec3(h3(i+7.),h3(i+13.),h3(i+19.)); float s=smoothstep(.16,.0,length(fract(q)-.25-.5*o)); c+=uStars*step(.985,r)*s*(.4+3.*fract(r*917.))*smoothstep(.02,.35,d.y); }
  if(uAur>0.&&u.y>.03){ vec3 a=vec3(0.); float j=h3(vec3(gl_FragCoord.xy,3.)); for(int i=0;i<26;i++){ float k=(float(i)+j)/26.; vec2 q=u.xz/(u.y+.10)*(1.+k*.9)*.62; float w=fbm(vec3(q*vec2(.55,.8),2.))*7.; float r=pow(1.-abs(sin(q.x*.9+w+q.y*.35)),11.); r*=.45+.9*n3(vec3(q*9.,1.)); a+=r*mix(vec3(.06,1.,.40),vec3(.50,.16,.95),smoothstep(.15,.9,k))*(1.-k); } c+=a/26.*uAur*smoothstep(.03,.25,u.y)*smoothstep(1.,.45,u.y); }
  // 구름: 얇은 층을 여러 단계로 통과하며 적분
  if(u.y>.01&&uCover>0.){
    float mu=max(dot(u,uSun),0.); vec3 acc=vec3(0.); float T=1.;
    float far=1.32/(u.y+.06), jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for(int i=0;i<CSTEP;i++){ float k=(float(i)+fract(jt+float(i)*.618)*.55)/float(CSTEP); float h=mix(1.,1.55,k); vec3 p=vec3(u.x,0.,u.z)*h*far*1.15; p.y=k*1.1;
      float prof=smoothstep(0.,.06,k)*smoothstep(1.,.75,k); float dn=dens(p,1.)*prof;
      if(dn>0.){ dn=dn*dn/(dn+.035); float a=1.-exp(-dn*330./float(CSTEP)); float ld=max(dens(p+uSun*.10,1.),0.)*1.0+max(dens(p+uSun*.28,0.),0.)+max(dens(p+uSun*.62,0.),0.)*.8; float lit=mix(exp(-ld*7.),exp(-ld*1.7)*.40,.42)*1.75*(1.-.42*exp(-dn*16.));
        vec3 col=uCloudSun*lit*(.80+2.1*pow(mu,12.)+.5*pow(mu,3.))+uCloudAmb*(.40+.80*k); acc+=T*a*col; T*=1.-a; if(T<.03) break; } }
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
  dawn: { name: '이른 아침', az: 96, el: 13, E: 6.6, skyE: 27, mie: 1.15, cover: 0.46, over: 0, base: 0x080a10, haze: 0x1c1618, ground: 0x4c463e, fog: [0.0021, 0.030], glow: 0.16, exp: 1.08, night: 0.05, wet: 0, bloom: 0.055, sat: 1.05, tint: [1.02, 0.99, 1.0], cAmb: [0.36, 0.36, 0.47], cSun: 1.2, env: 1, cloud: 0.35, anti: [1.06, 0.96, 1.14] },
  day: { name: '맑은 낮', az: 145, el: 46, E: 8.5, skyE: 26, mie: 0.8, cover: 0.47, over: 0, base: 0, haze: 0x4a5a70, ground: 0x5a564e, fog: [0.00055, 0.010], glow: 0.05, exp: 0.8, night: 0, wet: 0, bloom: 0.045, sat: 1.15, tint: [1.0, 1.0, 1.0], cAmb: [0.58, 0.68, 0.84], cSun: 1.6, env: 1, cloud: 0.72 },
  golden: { name: '해 질 녘', az: 118, el: 9.5, E: 8.4, skyE: 27, mie: 1.15, cover: 0.48, over: 0, base: 0x05070c, haze: 0x140d08, ground: 0x4a3c30, fog: [0.0010, 0.014], glow: 0.15, exp: 1.12, night: 0.12, wet: 0, bloom: 0.06, sat: 1.1, tint: [1.05, 1.0, 0.95], cAmb: [0.30, 0.30, 0.40], cSun: 1.25, env: 1, cloud: 0.3, anti: [1.14, 0.95, 1.04] },
  night: { name: '밤', az: 215, el: 42, E: 0.22, skyE: 0, mie: 1, cover: 0.42, over: 0, base: 0x060a14, haze: 0x1a2130, ground: 0x14120f, fog: [0.0009, 0.018], glow: 0, exp: 2.0, night: 1, wet: 0, bloom: 0.13, sat: 1.06, tint: [0.98, 1.0, 1.05], cAmb: [0.020, 0.022, 0.032], cSun: 0.12, stars: 0.35, moon: true, env: 1 },
  overcast: { name: '흐린 날', az: 150, el: 50, E: 1.5, skyE: 0, mie: 1, cover: 0, over: 1, base: 0x8a93a2, haze: 0xb2b6bc, ground: 0x55534e, fog: [0.0016, 0.010], glow: 0, exp: 0.92, night: 0, wet: 0, bloom: 0.05, sat: 1.0, tint: [0.99, 1.0, 1.02], cAmb: [0.92, 0.98, 1.08], cSun: 0.9, env: 1 },
  shower: { name: '비 오는 낮', az: 150, el: 48, E: 0.55, skyE: 0, mie: 1, cover: 0, over: 1, base: 0x59626e, haze: 0x737a84, ground: 0x3b3d3e, fog: [0.0040, 0.014], glow: 0, exp: 1.22, night: 0.1, wet: 1, bloom: 0.09, sat: 0.98, tint: [0.97, 1.0, 1.04], cAmb: [0.42, 0.46, 0.53], cSun: 0.5, env: 1, drops: 1 },
  rain: { name: '비 오는 밤', az: 215, el: 50, E: 0.05, skyE: 0, mie: 1, cover: 0, over: 1, base: 0x0a0d13, haze: 0x2c2422, ground: 0x100f0e, fog: [0.0021, 0.022], glow: 0, exp: 2.0, night: 1, wet: 1, bloom: 0.17, sat: 1.05, tint: [0.97, 1.0, 1.06], cAmb: [0.045, 0.043, 0.050], cSun: 0.05, moon: true, env: 1, drops: 0.75 },
  snow: { name: '눈 오는 날', az: 150, el: 40, E: 2.6, skyE: 0, mie: 1, cover: 0, over: 1, base: 0x6f7d92, haze: 0x9aa7b8, ground: 0x8f99a8, fog: [0.0019, 0.006], glow: 0, exp: 0.70, night: 0, wet: 0, bloom: 0.07, sat: 0.96, tint: [0.98, 1.0, 1.03], cAmb: [0.56, 0.63, 0.75], cSun: 0.8, env: 1, fall: 1, white: 1 },
};
export const TIME_ORDER = ['dawn', 'day', 'golden', 'night', 'overcast', 'shower', 'rain', 'snow'];

const GRADE = `uniform float uExp; uniform float uSat; uniform vec3 uTint;
vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; vec3 a=x*(x+.0245786)-.000090537, b=x*(.983729*x+.432951)+.238081; x=a/b; x=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x; return clamp(x,0.,1.); }
vec3 grade(vec3 c){ c=aces(c*uExp*uTint*1.72); float l=dot(c,vec3(.2126,.7152,.0722)); c=clamp(mix(vec3(l),c,uSat),0.,1.); c=mix(c,c*c*(3.-2.*c),.20); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }`;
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

export const ctx = { renderer: null, type: 0 }; // 나무 그림판처럼 화면 밖에서 미리 그려 둘 때 쓴다
export class Gfx {
  constructor(canvas, quality) {
    this.ultra = quality === 'ultra'; if (this.ultra) quality = 'high'; this.q = quality;
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    if (!R.capabilities.isWebGL2) throw new Error('WebGL2 필요');
    this.maxPR = this.ultra ? clamp((devicePixelRatio || 1) * 1.25, 1.5, 2) : Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1);
    R.setPixelRatio(this.maxPR);
    R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping; // 톤매핑은 합성 단계에서 직접
    R.info.autoReset = false;
    const ex = R.extensions;
    this.hdr = ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float');
    this.type = this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    ctx.renderer = R; ctx.type = this.type;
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
    this.nE = q === 'high' ? 62 : 48; this.fE = 340; this.nN = this.ultra ? 4096 : q === 'high' ? 2048 : 1024; this.fN = q === 'high' ? 4096 : 2048;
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
      this.dummyCam = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02); this.dummyCam.position.set(0, -99999, 0); this.dummyCam.lookAt(0, -199999, 1); this.dummyCam.layers.enableAll(); this.dummyCam.updateMatrixWorld();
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
      uniforms: { uSun: { value: new V3() }, uSunE: { value: 20 }, uMie: { value: 1 }, uCloudSun: c3(), uCloudAmb: c3(), uCover: { value: 0.5 }, uOver: { value: 0 }, uBase: c3(), uHaze: c3(), uGround: c3(), uStars: { value: 0 }, uSeed: { value: 3.7 }, uAur: { value: 0 }, uAnti: { value: new V3(0.9, 1.0, 1.16) }, uWarm: { value: 0 } }, defines: { CSTEP: q === 'high' ? 26 : q === 'mid' ? 18 : 10 } });
    this.bakeScene = new THREE.Scene(); this.bakeScene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.skyM));
    this.cubeCam = new THREE.CubeCamera(0.1, 10, this.skyRT); this.bakeScene.add(this.cubeCam);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    // 화면에 그리는 하늘: 구운 큐브 + 선명한 해/달
    this.domeU = { uSkyCube: U.uSkyCube, uSunDir: U.uSunDir, uDisc: { value: new THREE.Color(0) }, uMoon: { value: 0 }, uTx: { value: 2 / size } };
    const dome = this.dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, depthFunc: THREE.LessEqualDepth, uniforms: this.domeU,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uTx; uniform samplerCube uSkyCube; uniform vec3 uSunDir; uniform vec3 uDisc; uniform float uMoon;
        void main(){ vec3 d=normalize(vD); vec3 a_=normalize(cross(d,vec3(.13,.02,.99)))*uTx, b_=cross(d,a_); vec3 c=(textureLod(uSkyCube,d+a_*.35+b_*.8,0.).rgb+textureLod(uSkyCube,d-a_*.35-b_*.8,0.).rgb+textureLod(uSkyCube,d+a_*.8-b_*.35,0.).rgb+textureLod(uSkyCube,d-a_*.8+b_*.35,0.).rgb)*.25; float m=dot(d,uSunDir);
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
    s.uAur.value = this.aurora && key === 'night' ? 0.55 : 0; s.uWarm.value = P.el < 20 ? 1 : 0; s.uAnti.value.set(...(P.anti || [0.90, 1.0, 1.16]));
    U.uDrops.value = P.drops || 0; U.uSnow.value = P.white || 0; U.uCloudS.value.set(this.q === 'low' ? 0 : P.cloud || 0, 0.52, 0, 0);
    s.uBase.value.set(P.base); s.uHaze.value.set(P.haze); s.uGround.value.set(P.ground).multiplyScalar(P.moon ? 1 : 0.55 * Math.min(1, E * Math.sin(el) / 5 + 0.25));
    this.domeU.uDisc.value.copy(sc).multiplyScalar(P.moon ? (P.over ? 0 : 5) : 700); this.domeU.uMoon.value = P.moon ? 1 : 0;
    const R = this.renderer, rt0 = R.getRenderTarget();
    this.cubeCam.update(R, this.bakeScene);
    if (this.q !== 'low') { if (this.envRT) this.envRT.dispose(); this.envRT = this.pmrem.fromCubemap(this.skyRT.texture); this.scene.environment = this.envRT.texture; }
    else { const k = P.moon ? 0.12 : 1.9; this.hemi.intensity = k; this.hemi.color.set(P.moon ? 0x8fa0c8 : key === 'golden' ? 0xffdcc0 : 0xcfe0ff); this.hemi.groundColor.set(P.moon ? 0x403830 : 0x80786c); }
    R.setRenderTarget(rt0);
    gradeU.uExp.value = P.exp; gradeU.uSat.value = P.sat; gradeU.uTint.value.set(...P.tint);
    this.farDirty = true; this.crFirst = true; this.adF = true;
  }

  // ───── 후처리 ─────
  buildPost() {
    const g = this.tri = new THREE.BufferGeometry(), q = this.q;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.ps = new THREE.Scene(); this.pm = new THREE.Mesh(g); this.pm.frustumCulled = false; this.ps.add(this.pm); this.pc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mk = (u, fs, vs = FS_VS, defines = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false, defines });
    this.downM = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, th: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first; uniform float th;
      vec3 s(vec2 o){ vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(60.)); return c; }
      void main(){ vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.)),f=s(vec2(-2.,0.)),g=s(vec2(2.,0.)),h=s(vec2(0.,-2.)),i=s(vec2(0.,2.));
      vec3 r=(a+b+c+d)*.15+e*.16+(f+g+h+i)*.06; if(first>0.){ float l=max(r.r,max(r.g,r.b)); r*=smoothstep(th*.35,th*1.6,l)/(1.+l*.012); } gl_FragColor=vec4(r,1.); }`);
    this.upM = mk({ t: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 r=texture2D(t,vUv).rgb*4.;
      r+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.;
      r+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(r/16.,1.); }`);
    this.upM.blending = THREE.AdditiveBlending; this.upM.transparent = true;
    // 주변광 차폐: 깊이만으로 구석진 곳을 어둡게 (절반 해상도 → 깊이를 보며 뭉개기)
    const DZ = 'uniform sampler2D dt; uniform vec4 uPj; uniform vec2 px; float vz(vec2 u){ float d=textureLod(dt,u,0.).r; return uPj.z*uPj.w/(uPj.w-d*(uPj.w-uPj.z)); } vec3 vp(vec2 u){ float z=vz(u); return vec3((u*2.-1.)*uPj.xy*z,z); }\n';
    this.aoU = { dt: { value: null }, uPj: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, uAsp: { value: 1 }, t: { value: null } };
    this.aoM = mk(this.aoU, 'varying vec2 vUv; uniform float uAsp;\n' + DZ + `void main(){ vec3 p=vp(vUv); if(p.z>120.){ gl_FragColor=vec4(1.); return; }
      vec3 r=vp(vUv+vec2(px.x,0.))-p, l=p-vp(vUv-vec2(px.x,0.)), t=vp(vUv+vec2(0.,px.y))-p, b=p-vp(vUv-vec2(0.,px.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b)); if(n.z>0.) n=-n;
      float R=mix(.16,1.15,smoothstep(.4,5.,p.z)), sr=clamp(R/(p.z*uPj.y*2.),px.y*3.,.16), a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, o=0.; float j=fract(a*7.31);
      for(int i=0;i<AOS;i++){ float f=(float(i)+.35+.6*j)/float(AOS); a+=2.39996; vec2 q=vec2(cos(a),sin(a))*sr*f*vec2(1./uAsp,1.); vec3 v=vp(vUv+q)-p; float vv=dot(v,v), vn=dot(v,n)-.0035*p.z; o+=max(0.,1.-vv/(R*R))*max(0.,vn)/(sqrt(vv)+.015); }
      gl_FragColor=vec4(clamp(1.-o*2.5/float(AOS),0.,1.),0.,0.,1.); }`, FS_VS, { AOS: this.ultra ? 20 : q === 'high' ? 12 : 7 });
    this.aoB = mk(this.aoU, 'varying vec2 vUv; uniform sampler2D t;\n' + DZ + `void main(){ float z=vz(vUv), s=0., w=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec2 u=vUv+(vec2(float(x),float(y))-1.5)*px; float k=max(0.,1.-abs(vz(u)-z)*7./(z*.35+.4))+.001; s+=texture2D(t,u).r*k; w+=k; } float a=s/w; gl_FragColor=vec4(mix(a,1.,smoothstep(70.,120.,z)),0.,0.,1.); }`);
    // 눈의 밝기 적응: 화면 48곳의 평균 밝기를 1픽셀에 모아 천천히 따라간다
    this.adU = { t: { value: null }, p0: { value: null }, uK: { value: 1 }, uE: { value: 1 } };
    this.adM = mk(this.adU, `uniform sampler2D t; uniform sampler2D p0; uniform float uK; uniform float uE; void main(){ float s=0.,w=0.; for(int y=0;y<6;y++) for(int x=0;x<8;x++){ vec4 c=textureLod(t,(vec2(float(x),float(y))+.5)/vec2(8.,6.),0.); float k=.25+.75*min(c.a,1.); s+=log(dot(min(c.rgb,vec3(12.)),vec3(.2126,.7152,.0722))*uE+.004)*k; w+=k; }
      float g=clamp(pow(.17/exp(s/w),.30),.80,1.30), p=texture2D(p0,vec2(.5)).r; gl_FragColor=vec4(p<=0.?g:mix(p,g,uK),0.,0.,1.); }`);
    this.compU = { ...gradeU, t: { value: null }, b: { value: null }, ao: { value: null }, dt: { value: null }, ad: { value: null }, bk: { value: 0.05 }, uSeed: { value: 0 }, uAsp: { value: 2 }, uShaft: { value: new THREE.Vector4(0.5, 0.5, 0, 0) }, uShaftC: { value: new THREE.Color(1, 1, 1) }, uEdge: { value: 0.19 }, uFade: { value: 1 },
      uRep: { value: new THREE.Matrix4() }, uMB: { value: new THREE.Vector2(0, 0.05) }, uAO: { value: 1 }, px: { value: new THREE.Vector2() }, uSharp: { value: 0.5 }, uFlare: { value: 0 }, uNz: U.uNz, uTime: U.uTime,
      uGl: { value: new THREE.Matrix3() }, uGe: { value: new V3() }, uGp: { value: new THREE.Vector4(0, 1, 1.2, 0.5) }, uGr: { value: new THREE.Vector4(0, 0, 0, 0) }, uGw: { value: new THREE.Vector4(-9, 0, 0, 0) }, uGs: { value: 0.75 }, uTan: { value: new THREE.Vector2(1, 1) } };
    this.compM = mk(this.compU, GRADE + `varying vec2 vUv; varying float vAd; varying float vOcc; uniform sampler2D t; uniform sampler2D b; uniform sampler2D ao; uniform sampler2D dt; uniform sampler2D uNz; uniform float bk; uniform float uSeed; uniform float uAsp; uniform vec4 uShaft; uniform vec3 uShaftC; uniform float uEdge; uniform float uFade; uniform mat4 uRep; uniform vec2 uMB; uniform float uAO; uniform vec2 px; uniform float uSharp; uniform float uFlare; uniform float uTime;
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      #ifdef GLASS
      uniform mat3 uGl; uniform vec3 uGe; uniform vec4 uGp; uniform vec4 uGr; uniform vec4 uGw; uniform vec2 uTan; uniform float uGs;
      #define WP0 -.12
      #define WP1 1.5
      // 앞유리의 빗방울. p: 유리 위 위치(m), 반환: 굴절 방향 xy, 물의 두께
      vec3 drop1(vec2 p, float s, float dens, float t, float cl){ vec2 q=p*s, c=floor(q), f=q-c; float h=h2(c+s), k=h2(c*1.7+s+9.); if(k>dens*cl) return vec3(0.); float lf=fract(t*(.05+.08*h)+h*7.), r=(.13+.27*h*h)*smoothstep(0.,.04,lf)*(1.-smoothstep(.72,1.,lf)); vec2 o=vec2(.3+.4*h2(c+31.),.3+.4*h2(c+57.)), d=(f-o)*vec2(1.,.82+.3*k); d.x+=.05*sin(f.y*9.+h*20.); float l=length(d)/max(r,1e-3); return l<1.?vec3(d/max(r,1e-3)*(.35+.65*l),1.-l*l*l):vec3(0.); }
      vec3 run1(vec2 p, float s, float t, float dir){ vec2 q=vec2(p.x*s,p.y*s*.22); float cx=floor(q.x), h=h2(vec2(cx,s)); if(h>.42) return vec3(0.); q.y+=(t*(.10+.24*h)+h*13.)*dir; float cy=floor(q.y); vec2 f=vec2(q.x-cx,q.y-cy); float w=.5+.22*sin(q.y*5.+h*30.)*sin(q.y*2.3+h*11.); float hd=dir>0.?f.y:1.-f.y; vec2 d=vec2(f.x-w,(hd-.12)*4.2); float r=.15+.08*h, l=length(d)/r; if(l<1.) return vec3(d/r*vec2(1.,dir)*(.35+.65*l),1.-l*l*l); float tr=smoothstep(.05,.0,abs(f.x-w)-.035)*step(.12,hd)*smoothstep(.95,.2,hd); return vec3((f.x-w)*9.*tr,0.,tr*.35); }
      vec3 glass(vec2 uv){ vec3 dc=uGl*vec3((uv*2.-1.)*uTan,-1.); float ca=uGp.z, sa=uGp.w; vec3 N=vec3(0.,-sa,-ca), D=vec3(0.,ca,-sa), P=vec3(0.,uGp.y,uGp.x); // P: 유리 아래 끝, D: 유리를 따라 위로(뒤로), N: 안쪽
        float dn=dot(dc,N), cl=1., sd=1., dir=1.; vec2 p=vec2(0.); if(dn<-.02){ vec3 h=uGe+dc*(dot(P-uGe,N)/dn); p=vec2(-h.x,dot(h-P,D)); if(p.y<1.35&&abs(p.x)<uGs) sd=0.; }
        if(sd>.5){ if(abs(dc.x)<.02) return vec3(0.); vec3 h=uGe+dc*((sign(dc.x)*uGs-uGe.x)/dc.x); p=uGr.z>.5?vec2(h.y,h.z):vec2(h.z,h.y); }
        else { if(p.y<-.05) return vec3(0.); dir=uGr.z>.5?-1.:1.;
          if(uGw.x>-5.) for(int i=0;i<2;i++){ vec2 d=p-vec2(i==0?-uGw.w:uGw.w*.12,-.03); float r=length(d); if(r>.10&&r<uGw.z){ float a=atan(d.x,d.y), w=uGw.x; if(a>WP0&&a<WP1){ float ts=uGw.y<0.?(a>=w?a-w:(WP1-a)+(WP1-w)):(a<=w?w-a:(a-WP0)+(w-WP0)); cl=min(cl,.06+.94*smoothstep(.1,3.4,ts+max(0.,uGr.w))); } } } }
        float tm=uTime; vec3 a=drop1(p,34.,.40*uGr.x,tm,cl)+drop1(p+3.3,58.,.55*uGr.x,tm*1.2+3.,cl)*.8+drop1(p+7.1,104.,.60*uGr.x,tm*1.5+7.,cl)*.5; if(uGr.y>0.) a+=run1(p,17.,tm*(1.+uGr.z*2.),dir)*cl*uGr.y; return a; }
      #endif
      vec3 T(vec2 u){ return texture2D(t,u).rgb; }
      void main(){ vec2 uv=vUv, d=vUv-.5; float r2=dot(d,d), n=h2(gl_FragCoord.xy+uSeed*91.); vec4 c0=texture2D(t,uv); float self=min(c0.a,1.), wet=0.;
      #ifdef GLASS
      if(uGr.x>0.&&self>.5){ vec3 g=glass(uv); if(g.z>0.){ vec2 o=g.xy*vec2(-.045,-.045*uAsp)*g.z; vec4 c1=texture2D(t,uv+o); c0=mix(c0,c1,min(c1.a,1.)); c0.rgb*=1.+.35*g.z*g.y-.22*g.z; wet=g.z; uv+=o; } }
      #endif
      vec3 c=c0.rgb; float mbl=0.;
      #ifdef MBS
      if(uMB.x>0.&&self>.02){ vec4 p=uRep*vec4(uv*2.-1.,textureLod(dt,uv,0.).r*2.-1.,1.); vec2 v=(uv-(p.xy/p.w*.5+.5))*uMB.x; float l=length(v*vec2(uAsp,1.)); v*=min(1.,uMB.y/max(l,1e-5)); if(l>.0014){ vec4 a=vec4(c,1.); for(int i=0;i<MBS;i++){ vec4 s=texture2D(t,uv+v*((float(i)+n)/float(MBS)-.5)); a+=vec4(s.rgb,1.)*min(s.a,1.); } mbl=smoothstep(.0014,.004,l)*self; c=mix(c,a.rgb/a.a,mbl); } }
      #endif
      if(mbl<.5){ vec2 ca=d*r2*.0042; c=mix(vec3(T(uv+ca).r,c.g,T(uv-ca).b),c,wet>0.?1.:mbl*2.);
      #ifdef SHARP
        vec3 k0=c/(1.+c), nb=vec3(0.),x; x=T(uv+vec2(px.x,0.)); nb+=x/(1.+x); x=T(uv-vec2(px.x,0.)); nb+=x/(1.+x); x=T(uv+vec2(0.,px.y)); nb+=x/(1.+x); x=T(uv-vec2(0.,px.y)); nb+=x/(1.+x); vec3 df=clamp((k0-nb*.25)*uSharp,-.06,.06)*(1.-2.*mbl); k0=clamp(k0+df,0.,.985); c=k0/(1.-k0);
      #endif
      }
      #ifdef AO
      { float a=texture2D(ao,uv).r, l=dot(c,vec3(.3,.6,.1))*uExp; c*=mix(1.,a,uAO*(1.-smoothstep(1.2,5.,l))); }
      #endif
      vec3 bl=texture2D(b,uv).rgb;
      if(uShaft.z>.001){ vec2 q=uv,s=(uShaft.xy-uv)*.085; float w=1.; vec3 a=vec3(0.); q+=s*n; for(int i=0;i<10;i++){ a+=texture2D(b,q).rgb*w; w*=.88; q+=s; } bl+=a*.1*uShaft.z*uShaftC; }
      c+=bl*bk;
      #ifdef FLARE
      if(uFlare*vOcc>.002){ vec2 sp=uShaft.xy-.5, asp=vec2(uAsp,1.); vec3 f=vec3(0.); for(int i=0;i<6;i++){ float k=float(i), s=-.35+k*.42+.13*sin(k*4.1); vec2 q=(d+sp*s*(i==0?-1.4:1.))*asp; float R=.03+.055*fract(k*.618+.2)+(i==4?.11:0.); float l=length(q)/R; vec3 co=mix(vec3(1.,.55,.25),mix(vec3(.35,.9,.55),vec3(.4,.55,1.),fract(k*.37)),fract(k*.53)); f+=co*(smoothstep(1.,.82,l)*(.25+.75*l*l*l))*(i==4?.35:.8); }
        vec2 q=(d-sp)*asp; float rr=length(q); f+=vec3(1.,.8,.55)*(.030/(rr*rr*40.+.02)*.02+smoothstep(.02,.0,abs(rr-.30))*.35*vec3(.9,.5,1.)*(.4+.6*smoothstep(.0,.3,abs(q.x)))); float an=atan(q.y,q.x); f+=vec3(1.,.85,.6)*pow(abs(sin(an*3.+.6)),60.)*.55*exp(-rr*7.); c+=f*uShaftC*uFlare*vOcc*.045/uExp; }
      #endif
      c=grade(c*vAd); float v=dot(vUv-.5,vUv-.5); c*=1.-uEdge*v*1.7; c+=(n-.5)*.016; gl_FragColor=vec4(c*uFade,1.); }`,
    `varying vec2 vUv; varying float vAd; varying float vOcc; uniform sampler2D ad; uniform sampler2D t; uniform vec4 uShaft; uniform float uFlare; uniform float uAsp;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); vAd=1.; vOcc=0.;
      #ifdef ADAPT
        vAd=textureLod(ad,vec2(.5),0.).r; if(vAd<=0.) vAd=1.;
      #endif
      #ifdef FLARE
        if(uFlare>0.){ for(int i=0;i<9;i++){ float a=float(i)*2.4; vec2 q=uShaft.xy+vec2(cos(a)/uAsp,sin(a))*.0035*sqrt(float(i)); vec4 s=textureLod(t,q,0.); vOcc+=step(9.,s.r)*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.); } vOcc/=9.; }
      #endif
      }`);
    this.bloomOn = q !== 'low'; this.lv = q === 'high' ? 3 : q === 'mid' ? 2 : 0; this.prevVP = new THREE.Matrix4(); this.hasPrev = false; this.feats();
  }
  // 기기가 버거워하면 무거운 효과부터 끈다 (lv 3 → 0)
  feats() {
    const l = this.lv, D = this.compM.defines; for (const k in D) delete D[k];
    this.aoOn = this.hdr && l >= 2; this.mbOn = this.hdr && l >= 1; if (this.aoOn) D.AO = ''; if (this.mbOn) D.MBS = l > 2 && this.ultra ? 13 : this.q === 'high' && l > 2 ? 9 : 6; if (l >= 1) { D.SHARP = ''; D.FLARE = ''; D.ADAPT = ''; } if (this.q !== 'low') D.GLASS = ''; this.adOn = l >= 1 && this.hdr;
    this.compM.needsUpdate = true;
  }
  setSize(w, h) { this.W = w; this.H = h; this.renderer.setPixelRatio(this.maxPR); this.renderer.setSize(w, h); this.alloc(); }
  alloc() {
    const pr = this.maxPR * this.scale, w = Math.max(2, Math.round(this.W * pr)), h = Math.max(2, Math.round(this.H * pr));
    if (this.rt && this.rt.width === w && this.rt.height === h) return;
    const o = { type: this.type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    if (!this.rt) { const dt = this.q === 'low' ? null : new THREE.DepthTexture(w, h, THREE.UnsignedIntType); if (dt) dt.minFilter = dt.magFilter = THREE.NearestFilter; this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples, depthTexture: dt }); } else this.rt.setSize(w, h);
    if (this.q !== 'low') { const aw = Math.max(2, w >> 1), ah = Math.max(2, h >> 1); if (!this.aoRT) this.aoRT = [0, 1].map(() => new THREE.WebGLRenderTarget(aw, ah, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })); else this.aoRT.forEach(t => t.setSize(aw, ah)); if (!this.adRT) this.adRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: this.type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })); }
    if (this.bloomOn) {
      const N = 5; let bw = w >> 1, bh = h >> 1; this.bl = this.bl || [];
      for (let i = 0; i < N; i++) { bw = Math.max(2, bw); bh = Math.max(2, bh); if (!this.bl[i]) this.bl[i] = new THREE.WebGLRenderTarget(bw, bh, { ...o, depthBuffer: false }); else this.bl[i].setSize(bw, bh); bw >>= 1; bh >>= 1; }
    } else if (!this.blackT) { this.blackT = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blackT.needsUpdate = true; }
    this.compU.uAsp.value = w / h; this.compU.px.value.set(1 / w, 1 / h); this.hasPrev = false;
  }
  quad(m, rt) { const R = this.renderer; this.pm.material = m; R.setRenderTarget(rt); R.render(this.ps, this.pc); }
  render(camera, dt = 1 / 60) {
    const R = this.renderer, C = this.compU, P = this.P; U.uCloudS.value.z = (U.uTime.value * 0.011) % 256; U.uCloudS.value.w = (U.uTime.value * 0.006) % 256;
    this.pass(this.rt, camera);
    this.lastInfo = { calls: R.info.render.calls, tris: R.info.render.triangles };
    const p = this._sp || (this._sp = new V3()); p.copy(this.sunDir).multiplyScalar(1000).add(camera.position).project(camera); const ahead = p.z < 1 && !P.moon && !P.over, ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect;
    const ac = R.autoClear; R.autoClear = false;
    if (this.aoOn) { const A = this.aoU; A.dt.value = this.rt.depthTexture; A.uPj.value.set(tx, ty, camera.near, camera.far); A.px.value.set(1 / this.aoRT[0].width, 1 / this.aoRT[0].height); A.uAsp.value = C.uAsp.value; A.t.value = null; this.quad(this.aoM, this.aoRT[0]); A.t.value = this.aoRT[0].texture; this.quad(this.aoB, this.aoRT[1]); C.ao.value = this.aoRT[1].texture; }
    // 카메라 움직임: 지난 화면의 위치로 되짚는 행렬 (배정도로 계산해 떨림을 막는다)
    const vp = (this._vp || (this._vp = new THREE.Matrix4())).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.mbOn && this.blur > 0 && this.hasPrev) { C.uRep.value.copy(vp).invert().premultiply(this.prevVP); C.uMB.value.set(this.blur * Math.min(2.2, 0.0085 / Math.max(dt, 0.004)) * 1.0, 0.055 * Math.min(1, this.blur * 1.2)); } else C.uMB.value.x = 0;
    this.prevVP.copy(vp); this.hasPrev = true;
    if (this.adOn) { const A = this.adU, a = this.adRT; A.t.value = this.rt.texture; A.p0.value = a[0].texture; A.uE.value = gradeU.uExp.value; A.uK.value = this.adF ? 1 : 1 - Math.exp(-dt * 1.8); this.adF = false; this.quad(this.adM, a[1]); C.ad.value = a[1].texture; a.reverse(); }
    if (this.bloomOn) {
      const b = this.bl; let src = this.rt;
      this.downM.uniforms.th.value = 1 / gradeU.uExp.value;
      for (let i = 0; i < b.length; i++) { this.downM.uniforms.t.value = src.texture; this.downM.uniforms.px.value.set(1 / src.width, 1 / src.height); this.downM.uniforms.first.value = i === 0 ? 1 : 0; this.quad(this.downM, b[i]); src = b[i]; }
      for (let i = b.length - 1; i > 0; i--) { this.upM.uniforms.t.value = b[i].texture; this.upM.uniforms.px.value.set(1 / b[i].width, 1 / b[i].height); this.quad(this.upM, b[i - 1]); }
      C.b.value = b[0].texture; C.bk.value = P.bloom;
      // 햇살과 렌즈 빛 (해가 화면 안에 있을 때)
      const vis = ahead ? clamp(1.35 - Math.max(Math.abs(p.x), Math.abs(p.y)), 0, 1) : 0;
      C.uShaft.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, vis * (P.glow > 0.2 ? 1.1 : 0.4), 0); C.uShaftC.value.copy(this.sunColor); C.uFlare.value = vis > 0.35 ? clamp((vis - 0.35) * 4, 0, 1) : 0;
    } else { C.b.value = this.blackT; C.bk.value = 0; C.uShaft.value.z = 0; C.uFlare.value = 0; }
    R.autoClear = ac;
    C.t.value = this.rt.texture; C.dt.value = this.rt.depthTexture; C.uSeed.value = (U.uTime.value * 7.13) % 10; C.uSharp.value = this.scale < 0.95 ? 0.85 : 0.55; C.uTan.value.set(tx, ty);
    this.quad(this.compM, null);
  }
  overlay(scene, cam) { const R = this.renderer, a = R.autoClear; R.autoClear = false; R.setRenderTarget(null); R.render(scene, cam); R.autoClear = a; }

  // ───── 차체 반사 (주변을 실시간 큐브맵으로) ─────
  carReflect(pos, hide) {
    if (this.q === 'low') return;
    if (!this.crRT) {
      const n = this.q === 'high' ? 256 : 128;
      this.crRT = new THREE.WebGLCubeRenderTarget(n, { type: this.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.crCam = new THREE.CubeCamera(0.4, 420, this.crRT); this.crCam.layers.enable(6); this.crCam.layers.enable(7); // 7: 간단한 차 모양
      this.crCam.updateCoordinateSystem ? (this.crCam.coordinateSystem = this.renderer.coordinateSystem, this.crCam.updateCoordinateSystem()) : 0;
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

  // ───── 젖은 노면 평면 반사: 차 밑 노면(기울어진 평면)을 거울로 삼는다 ─────
  // pl: { n: 법선(V3), d } — n·p + d = 0. 생략하면 y = 0
  planar(camera, on, pl = null) {
    U.uReflOn.value = 0;
    if (!on || this.q === 'low' || (this.lv < 1 && !pl)) return;
    if (!this.plRT) { this.plRT = new THREE.WebGLRenderTarget(this.q === 'high' ? 768 : 512, this.q === 'high' ? 384 : 256, { type: this.type, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.plCam = new THREE.PerspectiveCamera(); U.uRefl.value = this.plRT.texture; }
    const c = this.plCam, p = camera.position, N = pl ? pl.n : new V3(0, 1, 0), dd = pl ? pl.d : 0; c.layers.set(0); c.layers.enable(7); c.fov = camera.fov; c.aspect = camera.aspect; c.near = Math.max(camera.near, 0.3); c.far = 380; c.updateProjectionMatrix();
    const f = new V3(0, 0, -1).applyQuaternion(camera.quaternion), u = new V3(0, 1, 0).applyQuaternion(camera.quaternion), h = p.dot(N) + dd; if (h < 0.05) return;
    f.addScaledVector(N, -2 * f.dot(N)); u.addScaledVector(N, -2 * u.dot(N)); c.position.copy(p).addScaledVector(N, -2 * h); c.up.copy(u).negate(); c.lookAt(c.position.x + f.x, c.position.y + f.y, c.position.z + f.z); c.updateMatrixWorld();
    // 평면 아래를 잘라내는 비스듬한 근평면
    const cl = new THREE.Plane(N.clone(), dd - (pl ? 0.12 : 0.02)).applyMatrix4(c.matrixWorldInverse), q = new THREE.Vector4(), cp = new THREE.Vector4(cl.normal.x, cl.normal.y, cl.normal.z, cl.constant), e = c.projectionMatrix.elements;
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
    if (a > 1 / 47) { if (D.up) D.cap = s - 0.01; D.up = false; D.good = 0;
      if (s <= 0.66 && this.lv > 0) { this.lv--; this.feats(); D.hold = 2.5; return false; } // 해상도를 더 낮추기 전에 효과부터 줄인다
      s = Math.max(0.5, s - (a > 1 / 32 ? 0.2 : 0.1)); }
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
