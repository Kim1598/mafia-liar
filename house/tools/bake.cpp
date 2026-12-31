// 집의 빛을 미리 계산하는 도구 (Embree)
//   bake <폴더> pt <그림.ppm> x y z yaw pitch fov 가로 세로 표본 때(0낮 1노을 2밤) [가릴 높이]   미리보기
//   bake <폴더> light <표본수>                                                           빛 그림, 꼭짓점 빛, 빛 격자
#include <embree4/rtcore.h>
#include "oidn_min.h"
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <string>
#include <algorithm>
#include <omp.h>
using namespace std;
struct V { float x, y, z; V(float a = 0) : x(a), y(a), z(a) {} V(float a, float b, float c) : x(a), y(b), z(c) {} float& operator[](int i) { return (&x)[i]; } };
static inline V operator+(V a, V b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); } static inline V operator-(V a, V b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); } static inline V operator*(V a, V b) { return V(a.x * b.x, a.y * b.y, a.z * b.z); } static inline V operator*(V a, float s) { return V(a.x * s, a.y * s, a.z * s); } static inline V& operator+=(V& a, V b) { a = a + b; return a; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static inline V cross(V a, V b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); } static inline float len(V a) { return sqrtf(dot(a, a)); } static inline V norm(V a) { float l = len(a); return l > 0 ? a * (1 / l) : a; } static inline V mix(V a, V b, float t) { return a * (1 - t) + b * t; }
static inline float cl(float x, float a = 0, float b = 1) { return x < a ? a : x > b ? b : x; } static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); } static inline float lum(V c) { return c.x * .25f + c.y * .6f + c.z * .15f; }
struct Rng { uint64_t s; Rng(uint64_t a) : s(a * 0x9E3779B97F4A7C15ull + 0x1234567) { n(); n(); } inline uint32_t n() { s = s * 6364136223846793005ull + 1442695040888963407ull; uint32_t x = ((s >> 18) ^ s) >> 27, r = s >> 59; return (x >> r) | (x << ((-r) & 31)); } inline float u() { return (n() >> 8) * (1.f / 16777216); } };
static const float PI = 3.14159265f;
static void onb(V n, V& a, V& b) { float s = n.z >= 0 ? 1.f : -1.f, k = -1 / (s + n.z), m = n.x * n.y * k; a = V(1 + s * n.x * n.x * k, s * m, -s * n.x); b = V(m, s + n.y * n.y * k, -n.y); }
// ── 장면
static int nV, nT, nS, nC, nL, nG, AW, AH; static vector<V> P, N; static vector<int> SL, CH, GR, IX; static vector<float> LM;
struct Slot { V a, e; float g, r; }; struct Chart { int x, y, w, h, g; }; struct Lamp { V p, c; float w, r; V d; float n; V u, v; float g, dir; };
static vector<Slot> S; static vector<Chart> C; static vector<Lamp> L; static RTCDevice dev; static RTCScene sc;
template <class T> static void rd(FILE* f, vector<T>& v, size_t n) { v.resize(n); if (n && fread(v.data(), sizeof(T), n, f) != n) { puts("읽기 실패"); exit(1); } }
static void load(string D) {
  FILE* f = fopen((D + "/scene.bin").c_str(), "rb"); int h[8]; if (!f || fread(h, 4, 8, f) != 8) exit(1); nV = h[0]; nT = h[1]; nS = h[2]; nC = h[3]; nL = h[4]; nG = h[5]; AW = h[6]; AH = h[7];
  rd(f, P, nV); rd(f, N, nV); rd(f, SL, nV); rd(f, CH, nV); rd(f, LM, nV * 2); rd(f, GR, nV); rd(f, IX, nT * 3); rd(f, S, nS); rd(f, C, nC); rd(f, L, nL); fclose(f);
  dev = rtcNewDevice(nullptr); sc = rtcNewScene(dev); RTCGeometry g = rtcNewGeometry(dev, RTC_GEOMETRY_TYPE_TRIANGLE); float* vb = (float*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, 12, nV); memcpy(vb, P.data(), nV * 12); unsigned* ib = (unsigned*)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, 12, nT); memcpy(ib, IX.data(), nT * 12);
  rtcCommitGeometry(g); rtcAttachGeometry(sc, g); rtcReleaseGeometry(g); rtcSetSceneBuildQuality(sc, RTC_BUILD_QUALITY_HIGH); rtcCommitScene(sc); }
struct Hit { float t, u, v; int id; V ng; bool back; };
static inline bool trace(V o, V d, float tm, Hit& h, float tn = 0) { RTCRayHit r; r.ray.org_x = o.x; r.ray.org_y = o.y; r.ray.org_z = o.z; r.ray.dir_x = d.x; r.ray.dir_y = d.y; r.ray.dir_z = d.z; r.ray.tnear = tn; r.ray.tfar = tm; r.ray.mask = -1; r.ray.flags = 0; r.ray.time = 0; r.hit.geomID = RTC_INVALID_GEOMETRY_ID; r.hit.instID[0] = RTC_INVALID_GEOMETRY_ID; rtcIntersect1(sc, &r); if (r.hit.geomID == RTC_INVALID_GEOMETRY_ID) return false; h.t = r.ray.tfar; h.u = r.hit.u; h.v = r.hit.v; h.id = r.hit.primID; h.ng = V(r.hit.Ng_x, r.hit.Ng_y, r.hit.Ng_z); h.back = dot(h.ng, d) > 0; return true; }
static inline bool occ(V o, V d, float tm) { RTCRay r; r.org_x = o.x; r.org_y = o.y; r.org_z = o.z; r.dir_x = d.x; r.dir_y = d.y; r.dir_z = d.z; r.tnear = 0; r.tfar = tm; r.mask = -1; r.flags = 0; r.time = 0; rtcOccluded1(sc, &r); return r.tfar < 0; }
// ── 하늘과 해
struct Time { V sun, col; vector<float> sky; int w = 0, h = 0; };
static Time TM[3];
static inline V eqs(const Time& t, V d) { if (!t.w) return mix(V(.45f, .5f, .6f), V(.16f, .28f, .55f), cl(d.y)) * (d.y > 0 ? 1.f : .35f); float u = (atan2f(d.x, -d.z) / (2 * PI) + .5f) * t.w, v = (acosf(cl(d.y, -1, 1)) / PI) * t.h; int x = min(t.w - 1, int(u)), y = min(t.h - 1, int(v)); const float* p = &t.sky[(y * t.w + x) * 3]; return V(p[0], p[1], p[2]); }
static void skies(string D) { FILE* f = fopen((D + "/sky.txt").c_str(), "r"); if (!f) { TM[0].sun = norm(V(-.45f, .72f, -.62f)); TM[0].col = V(1, .93f, .82f) * 3.2f; TM[1].sun = norm(V(-.12f, .085f, -1)); TM[1].col = V(1, .52f, .22f) * 1.6f; TM[2].sun = norm(V(.4f, .62f, -.75f)); TM[2].col = V(.6f, .75f, 1) * .02f; for (int i = 0; i < 3; i++) if (i) { TM[i].w = 1; TM[i].h = 1; TM[i].sky = i == 1 ? vector<float>{.35f, .25f, .25f} : vector<float>{.004f, .006f, .011f}; } return; }
  for (int i = 0; i < 3; i++) { Time& t = TM[i]; if (fscanf(f, "%f %f %f %f %f %f %d %d", &t.sun.x, &t.sun.y, &t.sun.z, &t.col.x, &t.col.y, &t.col.z, &t.w, &t.h) != 8) exit(1); t.sun = norm(t.sun); FILE* g = fopen((D + "/skylo_" + to_string(i) + ".f32").c_str(), "rb"); rd(g, t.sky, t.w * t.h * 3); fclose(g); } fclose(f); }
// ── 등: 한 점에서 한 등이 주는 빛(가려짐 전). wi는 등을 향한다
static inline V lampAt(const Lamp& l, V p, V n, float a, float b, V& wi, float& dist) { V q = l.p; if (l.dir > .5f && (dot(l.u, l.u) > 0 || dot(l.v, l.v) > 0)) q += l.u * (2 * a - 1) + l.v * (2 * b - 1); else if (l.r > 0) { float z = 1 - 2 * a, r = sqrtf(max(0.f, 1 - z * z)), t = 2 * PI * b; q += V(r * cosf(t), z, r * sinf(t)) * l.r; } V d = q - p; float d2 = max(dot(d, d), .0016f); dist = sqrtf(d2); wi = d * (1 / dist); float c = n.x == 0 && n.y == 0 && n.z == 0 ? 1 : dot(n, wi); if (c <= 0) return V(0); float I; if (l.dir > .5f) { float k = -dot(l.d, wi); if (k <= 0) return V(0); I = l.w * (l.n + 1) / (2 * PI) * powf(k, l.n); } else I = l.w / (4 * PI); return l.c * (I * c / d2); }
static inline V cosdir(V n, float u, float v) { V a, b; onb(n, a, b); float r = sqrtf(u), t = 2 * PI * v; return norm(a * (r * cosf(t)) + b * (r * sinf(t)) + n * sqrtf(max(0.f, 1 - u))); }
static V shN(const Hit& h) { const int* i = &IX[h.id * 3]; return norm(N[i[0]] * (1 - h.u - h.v) + N[i[1]] * h.u + N[i[2]] * h.v); }
static void denoise(int w, int h, vector<V>& c, vector<V>& a, vector<V>& n) { OIDNDevice d = oidnNewDevice(OIDN_DEVICE_TYPE_CPU); oidnCommitDevice(d); OIDNFilter f = oidnNewFilter(d, "RT"); size_t B = size_t(w) * h * 12; OIDNBuffer b[4]; const vector<V>* s[3] = {&c, &a, &n}; const char* nm[4] = {"color", "albedo", "normal", "output"}; for (int i = 0; i < 4; i++) { b[i] = oidnNewBuffer(d, B); if (i < 3) oidnWriteBuffer(b[i], 0, B, s[i]->data()); oidnSetFilterImage(f, nm[i], b[i], OIDN_FORMAT_FLOAT3, w, h, 0, 0, 0); } oidnSetFilterBool(f, "hdr", true); oidnCommitFilter(f); oidnExecuteFilter(f); const char* e; if (oidnGetDeviceError(d, &e) != OIDN_ERROR_NONE) puts(e); oidnReadBuffer(b[3], 0, B, c.data()); for (int i = 0; i < 4; i++) oidnReleaseBuffer(b[i]); oidnReleaseFilter(f); oidnReleaseDevice(d); }
static V aces(V x) { auto f = [](float x) { return cl((x * (2.51f * x + .03f)) / (x * (2.43f * x + .59f) + .14f)); }; return V(f(x.x), f(x.y), f(x.z)); }
static void ppm(string fn, int w, int h, const vector<V>& c, float ex) { vector<unsigned char> o(w * h * 3); for (int i = 0; i < w * h; i++) { V q = aces(c[i] * ex); for (int k = 0; k < 3; k++) o[i * 3 + k] = powf((&q.x)[k], 1 / 2.2f) * 255 + .5f; } FILE* f = fopen(fn.c_str(), "wb"); fprintf(f, "P6\n%d %d\n255\n", w, h); fwrite(o.data(), 1, o.size(), f); fclose(f); }
// ── 미리보기: 빛을 따라가며 그린다
static void view(string fn, V eye, float yaw, float pit, float fov, int w, int h, int spp, int tm, float cut, float ex) {
  yaw *= PI / 180; pit *= PI / 180; V fw(sinf(yaw) * cosf(pit), sinf(pit), -cosf(yaw) * cosf(pit)), rt = norm(cross(fw, V(0, 1, 0))), up = cross(rt, fw); float k = tanf(fov * PI / 360); const Time& T = TM[tm]; vector<V> c(w * h), al(w * h), no(w * h); bool lamps = tm > 0; float skyG = 1;
  vector<float> cdf(nL + 1, 0); for (int i = 0; i < nL; i++) cdf[i + 1] = cdf[i] + L[i].w;
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { Rng r(y * 7919ull * w + x); V sum(0), sa(0), sn(0);
    for (int s = 0; s < spp; s++) { V d = norm(fw + rt * ((2 * (x + r.u()) / w - 1) * k * w / h) + up * ((1 - 2 * (y + r.u()) / h) * k)), o = eye, th(1), acc(0);
      for (int b = 0; b < 7; b++) { Hit H; bool hit; float tn = 0; if (b == 0 && cut < 90) { if (o.y > cut) tn = d.y < 0 ? (cut - o.y) / d.y : 1e9f; } hit = trace(o, d, 1e5f, H, tn); if (!hit) { V e = eqs(T, d) * skyG; acc += th * e; if (!b) { sa += V(1); } break; }
        const Slot& m = S[SL[IX[H.id * 3]]]; V n = shN(H); if (dot(n, d) > 0) n = n * -1.f; V p = o + d * H.t + n * 1e-3f; if (!b) { sa += m.a; sn += n; } if (b == 0 || m.g < 0) { V e = m.e; if (m.g >= 0 && !lamps) e = e * .05f; acc += th * e * .4f; } if (H.back && b > 0) break;
        float F = .04f + .96f * powf(1 - max(0.f, -dot(n, d)), 5.f) * (m.r < .5f ? 1 : .3f); if (m.r < .5f && r.u() < F) { d = norm(d - n * (2 * dot(d, n)) + V(r.u() - .5f, r.u() - .5f, r.u() - .5f) * (m.r * m.r * .8f)); if (dot(d, n) <= 0) break; o = p; continue; }
        th = th * m.a; { float q = dot(n, T.sun); if (q > 0) { V j = norm(T.sun + V(r.u() - .5f, r.u() - .5f, r.u() - .5f) * .008f); if (!occ(p, j, 1e5f)) acc += th * T.col * (q / PI); } }
        if (lamps && nL) { // 후보 넷 중 하나를 고른다
          float ws = 0; V best(0), bw; float bd = 0; for (int q = 0; q < 8; q++) { float u = r.u() * cdf[nL]; int i = upper_bound(cdf.begin(), cdf.end(), u) - cdf.begin() - 1; i = min(max(i, 0), nL - 1); V wi; float ds; V e = lampAt(L[i], p, n, r.u(), r.u(), wi, ds) * (cdf[nL] / L[i].w); float l = lum(e); ws += l; if (l > 0 && r.u() * ws < l) { best = e * (1 / l); bw = wi; bd = ds; } } if (ws > 0 && !occ(p, bw, bd - .012f)) acc += th * best * (ws / 8 / PI); }
        if (b > 2) { float q = cl(max(th.x, max(th.y, th.z)) * 1.2f, .1f, .95f); if (r.u() > q) break; th = th * (1 / q); }
        d = cosdir(n, r.u(), r.u()); o = p; }
      float l = lum(acc); if (l > 30) acc = acc * (30 / l); sum += acc; }
    c[y * w + x] = sum * (1.f / spp); al[y * w + x] = sa * (1.f / spp); no[y * w + x] = sn * (1.f / spp); }
  denoise(w, h, c, al, no); ppm(fn, w, h, c, ex); }
#include "baker.h"
int main(int ac, char** av) { string D = av[1], m = av[2]; load(D); skies(D);
  if (m == "pt") { auto f = [&](int i, float d) { return ac > i ? (float)atof(av[i]) : d; }; view(av[3], V(f(4, 0), f(5, 1.6f), f(6, 0)), f(7, 0), f(8, 0), f(9, 70), f(10, 960), f(11, 540), f(12, 32), f(13, 0), f(14, 99), f(15, 1)); }
  if (m == "light") bakeAll(D, atoi(av[3]));
  return 0; }
