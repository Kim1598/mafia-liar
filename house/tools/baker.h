// 빛 그림, 꼭짓점 빛, 빛 격자를 계산한다. 층: 0 낮(하늘+해가 튕긴 빛) 1 노을 2 밤하늘 3 내 방 등 4 다른 방 등
static const int NL = 5;
struct E5 { V c[NL]; E5() {} }; static inline void add(E5& a, const E5& b, float k = 1) { for (int i = 0; i < NL; i++) a.c[i] += b.c[i] * k; }
struct ChartMap { V o, a, b, n; vector<int> t; };
struct Rec { V p[4]; V n; int g, k; };   // 빛을 받는 자리: 표본 자리 최대 넷
static vector<Rec> RC; static vector<int> TX, VX;   // 칸 -> 자리, 꼭짓점 -> 자리
static vector<E5> B;                                // 자리마다 내보내는 빛 (칸 전체 + 꼭짓점 전체)
static size_t VB; static vector<vector<double>> LT; // 방에서 방으로 넘어가는 등불의 몫
static inline E5 cacheAt(const Hit& h) { const int* i = &IX[h.id * 3]; E5 r; float w = 1 - h.u - h.v; if (CH[i[0]] >= 0) { float x = LM[i[0] * 2] * w + LM[i[1] * 2] * h.u + LM[i[2] * 2] * h.v - .5f, y = LM[i[0] * 2 + 1] * w + LM[i[1] * 2 + 1] * h.u + LM[i[2] * 2 + 1] * h.v - .5f; const Chart& c = C[CH[i[0]]]; int X = min(max(int(floorf(x + .5f)), c.x), c.x + c.w - 1), Y = min(max(int(floorf(y + .5f)), c.y), c.y + c.h - 1); return B[size_t(Y) * AW + X]; }
  add(r, B[VB + i[0]], w); add(r, B[VB + i[1]], h.u); add(r, B[VB + i[2]], h.v); return r; }
static inline float vdc(uint32_t b) { b = (b << 16) | (b >> 16); b = ((b & 0x55555555u) << 1) | ((b & 0xAAAAAAAAu) >> 1); b = ((b & 0x33333333u) << 2) | ((b & 0xCCCCCCCCu) >> 2); b = ((b & 0x0F0F0F0Fu) << 4) | ((b & 0xF0F0F0F0u) >> 4); b = ((b & 0x00FF00FFu) << 8) | ((b & 0xFF00FF00u) >> 8); return b * 2.3283064365386963e-10f; }
static inline float fr1(float x) { return x - floorf(x); }
static void shade(const Hit& h, V d, int g, E5& r, float k, double* lt) { const Slot& m = S[SL[IX[h.id * 3]]]; if (h.back) return; E5 e = cacheAt(h); int hg = GR[IX[h.id * 3]]; for (int i = 0; i < 3; i++) r.c[i] += e.c[i] * m.a * k; if (hg == g) { r.c[3] += e.c[3] * m.a * k; r.c[4] += e.c[4] * m.a * k; } else { V q = (e.c[3] + e.c[4]) * m.a; r.c[4] += q * k; if (lt) lt[hg] += lum(e.c[3] * m.a) * k; } }
static inline void sky3(V d, E5& r, float k) { for (int i = 0; i < 3; i++) r.c[i] += eqs(TM[i], d) * k; }
// 한 자리에 모이는 빛 (E/파이)
static E5 gather(const Rec& q, int n, Rng& g, double* lt) { E5 r; float u0 = g.u(), v0 = g.u(); for (int i = 0; i < n; i++) { V o = q.p[i % q.k] + q.n * 1.2e-3f, d = cosdir(q.n, fr1((i + .5f) / n + u0), fr1(vdc(i) + v0)); Hit h; if (trace(o, d, 1e5f, h)) shade(h, d, q.g, r, 1.f / n, lt); else sky3(d, r, 1.f / n); } return r; }
// 바로 오는 빛: 해 셋, 내 방 등, 다른 방 등
static E5 direct(const Rec& q, Rng& g, double* lt) { E5 r; for (int s = 0; s < q.k; s++) { V o = q.p[s] + q.n * 1.2e-3f; float w = 1.f / q.k / PI; for (int i = 0; i < 3; i++) { float c = dot(q.n, TM[i].sun); if (c > 0 && !occ(o, TM[i].sun, 1e5f)) r.c[i] += TM[i].col * (c * w); }
    for (int i = 0; i < nL; i++) { const Lamp& l = L[i]; V d = l.p - q.p[s]; float d2 = dot(d, d), big = l.w * (l.dir > .5f ? (l.n + 1) / (2 * PI) : 1 / (4 * PI)); if (big < 3e-4f * d2) continue; bool own = int(l.g) == q.g; bool strip = dot(l.u, l.u) > .02f; int m = strip ? (own ? 12 : 4) : (l.r > .06f ? 4 : 2); m = max(1, m / (q.k > 1 ? 2 : 1)); V e(0); float u0 = g.u(), v0 = g.u(); for (int j = 0; j < m; j++) { V wi; float ds; V c = lampAt(l, o, q.n, fr1((j + u0) / m), fr1(vdc(j) + v0), wi, ds); if (lum(c) < 1e-5f) continue; if (!occ(o, wi, ds - .014f)) e += c; } e = e * (w / m); r.c[own ? 3 : 4] += e; if (!own && lt) lt[int(l.g)] += lum(e); } } return r; }
static bool buried(V p, V n) { V a, b; onb(n, a, b); int k = 0; for (int i = 0; i < 8; i++) { float t = (i + .37f) * PI / 4; Hit h; if (trace(p + n * .004f, a * cosf(t) + b * sinf(t), .45f, h) && h.back) k++; } return k >= 3; }
static void setup() {
  vector<ChartMap> M(nC); for (int i = 0; i < nT; i++) { int c = CH[IX[i * 3]]; if (c >= 0) M[c].t.push_back(i); }
  TX.assign(size_t(AW) * AH, -1); VB = size_t(AW) * AH; VX.assign(nV, -1); vector<vector<pair<int, Rec>>> loc(nC);
#pragma omp parallel for schedule(dynamic, 1)
  for (int c = 0; c < nC; c++) { ChartMap& m = M[c]; float best = 0; int bi = m.t[0]; auto lm = [&](int v, int k) { return LM[v * 2 + k]; }; for (int t : m.t) { int* i = &IX[t * 3]; float a = fabsf((lm(i[1], 0) - lm(i[0], 0)) * (lm(i[2], 1) - lm(i[0], 1)) - (lm(i[1], 1) - lm(i[0], 1)) * (lm(i[2], 0) - lm(i[0], 0))); if (a > best) best = a, bi = t; }
    { int* i = &IX[bi * 3]; float x1 = lm(i[1], 0) - lm(i[0], 0), y1 = lm(i[1], 1) - lm(i[0], 1), x2 = lm(i[2], 0) - lm(i[0], 0), y2 = lm(i[2], 1) - lm(i[0], 1), D = x1 * y2 - x2 * y1; V e1 = P[i[1]] - P[i[0]], e2 = P[i[2]] - P[i[0]]; m.a = (e1 * y2 - e2 * y1) * (1 / D); m.b = (e2 * x1 - e1 * x2) * (1 / D); m.o = P[i[0]] - m.a * lm(i[0], 0) - m.b * lm(i[0], 1); m.n = N[i[0]]; }
    const Chart& k = C[c]; for (int y = k.y; y < k.y + k.h; y++) for (int x = k.x; x < k.x + k.w; x++) { Rec r; r.n = m.n; r.g = k.g; r.k = 0; float nd = 1e9f, nx = 0, ny = 0; auto test = [&](float px, float py) { for (int t : m.t) { int* i = &IX[t * 3]; float ax = lm(i[0], 0), ay = lm(i[0], 1), bx = lm(i[1], 0), by = lm(i[1], 1), cx = lm(i[2], 0), cy = lm(i[2], 1); float d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (fabsf(d) < 1e-9f) continue; float u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / d, v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / d; if (u >= -1e-4f && v >= -1e-4f && u + v <= 1.0001f) return true;
            float E[3][4] = {{ax, ay, bx, by}, {bx, by, cx, cy}, {cx, cy, ax, ay}}; for (auto& e : E) { float dx = e[2] - e[0], dy = e[3] - e[1], q = cl(((px - e[0]) * dx + (py - e[1]) * dy) / max(1e-9f, dx * dx + dy * dy)), sx = e[0] + dx * q, sy = e[1] + dy * q, dd = (sx - px) * (sx - px) + (sy - py) * (sy - py); if (dd < nd) nd = dd, nx = sx, ny = sy; } } return false; };
        static const float J[4][2] = {{-.18f, -.33f}, {.33f, -.18f}, {.18f, .33f}, {-.33f, .18f}}; for (auto& j : J) { float px = x + .5f + j[0], py = y + .5f + j[1]; if (test(px, py)) { V p = m.o + m.a * px + m.b * py; if (!buried(p, m.n)) r.p[r.k++] = p; } }
        if (!r.k && nd < 1.7f) { float cx = nx + (x + .5f < nx ? .04f : -.04f), cy = ny + (y + .5f < ny ? .04f : -.04f); V p = m.o + m.a * cx + m.b * cy; if (!buried(p, m.n)) r.p[r.k++] = p; }
        if (r.k) loc[c].push_back({y * AW + x, r}); } }
  for (auto& v : loc) for (auto& q : v) { TX[q.first] = RC.size(); RC.push_back(q.second); }
  vector<V> ce(nV, V(0)); vector<float> cw(nV, 0); for (int t = 0; t < nT; t++) { int* i = &IX[t * 3]; if (CH[i[0]] >= 0) continue; V m = (P[i[0]] + P[i[1]] + P[i[2]]) * (1 / 3.f); float a = len(cross(P[i[1]] - P[i[0]], P[i[2]] - P[i[0]])); for (int k = 0; k < 3; k++) { ce[i[k]] += m * a; cw[i[k]] += a; } }
  vector<Rec> vr(nV); vector<char> ok(nV, 0);
#pragma omp parallel for schedule(dynamic, 256)
  for (int v = 0; v < nV; v++) { if (CH[v] >= 0 || cw[v] <= 0) continue; V d = ce[v] * (1 / cw[v]) - P[v]; float l = len(d); Rec r; r.n = norm(N[v]); r.g = GR[v]; r.k = 0; for (float k : {min(.012f, l * .12f), min(.05f, l * .4f), l * .8f}) { V p = P[v] + (l > 0 ? d * (k / l) : V(0)); if (!buried(p, r.n)) { r.p[r.k++] = p; break; } } if (r.k) { vr[v] = r; ok[v] = 1; } }
  for (int v = 0; v < nV; v++) if (ok[v]) { VX[v] = RC.size(); RC.push_back(vr[v]); }
  B.assign(VB + nV, E5()); LT.assign(nG, vector<double>(nG, 0)); }
static void wr(string f, const void* p, size_t n) { FILE* o = fopen(f.c_str(), "wb"); fwrite(p, 1, n, o); fclose(o); }
// 비어 있는 칸을 이웃 색으로 채운다 (조각 안에서만)
static void fill(vector<V>& I, vector<char>& M) { for (int it = 0; it < 64; it++) { vector<char> M2 = M; vector<V> I2 = I; bool any = false;
#pragma omp parallel for schedule(dynamic, 4) reduction(|| : any)
    for (int c = 0; c < nC; c++) { const Chart& k = C[c]; for (int y = k.y; y < k.y + k.h; y++) for (int x = k.x; x < k.x + k.w; x++) { size_t i = size_t(y) * AW + x; if (M[i]) continue; V s(0); float w = 0; for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { int X = x + a, Y = y + b; if (X < k.x || X >= k.x + k.w || Y < k.y || Y >= k.y + k.h) continue; size_t j = size_t(Y) * AW + X; if (M[j]) { float q = a && b ? .5f : 1; s += I[j] * q; w += q; } } if (w > 0) { I2[i] = s * (1 / w); M2[i] = 1; any = true; } } } I.swap(I2); M.swap(M2); if (!any) break; } }
static void bakeAll(string D, int spp) {
  double t0 = omp_get_wtime(); auto say = [&](const char* s) { printf("%6.1f초 %s\n", omp_get_wtime() - t0, s); fflush(stdout); }; setup(); size_t R = RC.size(); printf("받는 자리 %zu (칸 %zu)\n", R, VB); vector<E5> E0(R), E1(R); vector<size_t> tg(R); for (size_t i = 0; i < VB; i++) if (TX[i] >= 0) tg[TX[i]] = i; for (int v = 0; v < nV; v++) if (VX[v] >= 0) tg[VX[v]] = VB + v; say("준비 끝");
  auto acc = [&](vector<vector<double>>& l) { for (int a = 0; a < nG; a++) for (int b = 0; b < nG; b++) LT[a][b] += l[a][b]; };
#pragma omp parallel
  { vector<vector<double>> lt(nG, vector<double>(nG, 0));
#pragma omp for schedule(dynamic, 512)
    for (size_t i = 0; i < R; i++) { Rng g(i * 31 + 7); E0[i] = direct(RC[i], g, lt[RC[i].g].data()); }
#pragma omp critical
    acc(lt); }
  say("바로 오는 빛");
  // 자리에서 나가는 빛을 칸과 꼭짓점에 적는다 (물건 색은 읽을 때 곱한다)
  auto put = [&](bool ind) {
#pragma omp parallel for
    for (size_t i = 0; i < R; i++) { E5 e = E0[i]; if (ind) add(e, E1[i]); B[tg[i]] = e; }
  }; put(false);
  vector<char> hole; { for (size_t i = 0; i < VB; i++) hole.push_back(TX[i] < 0); }
  int its = 7; for (int it = 0; it <= its; it++) { bool last = it == its; int n = last ? spp : 48 + it * 8; vector<E5> X(R);
#pragma omp parallel
    { vector<vector<double>> lt(nG, vector<double>(nG, 0));
#pragma omp for schedule(dynamic, 256)
      for (size_t i = 0; i < R; i++) { Rng g(i * 97 + it * 1000003ull + 13); X[i] = gather(RC[i], n, g, last ? lt[RC[i].g].data() : nullptr); }
#pragma omp critical
      if (last) acc(lt); }
    E1.swap(X); if (!last) put(true); char s[64]; snprintf(s, 64, "튕김 %d (표본 %d)", it + 1, n); say(s); }
  // 저장: 해의 바로 오는 빛은 빼고(화면에서 그린다), 등은 바로 오는 빛까지
  OIDNDevice od = oidnNewDevice(OIDN_DEVICE_TYPE_CPU); oidnCommitDevice(od);
  for (int l = 0; l < NL; l++) { vector<V> I(VB, V(0)); vector<char> M(VB, 0); for (size_t i = 0; i < VB; i++) if (TX[i] >= 0) { V e = E1[TX[i]].c[l]; if (l >= 3) e += E0[TX[i]].c[l]; I[i] = e; M[i] = 1; } fill(I, M);
    { OIDNFilter f = oidnNewFilter(od, "RTLightmap"); size_t Z = VB * 12; OIDNBuffer a = oidnNewBuffer(od, Z), b = oidnNewBuffer(od, Z); vector<V> J = I; for (int it = 0; it < 3; it++) { vector<V> K = J; for (int y = 0; y < AH; y++) for (int x = 0; x < AW; x++) { size_t i = size_t(y) * AW + x; if (M[i]) continue; V s(0); float w = 0; for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) { int X = x + p, Y = y + q; if (X < 0 || Y < 0 || X >= AW || Y >= AH) continue; size_t j = size_t(Y) * AW + X; if (M[j] || lum(J[j]) > 0) { s += J[j]; w++; } } if (w) K[i] = s * (1 / w); } J.swap(K); }
      oidnWriteBuffer(a, 0, Z, J.data()); oidnSetFilterImage(f, "color", a, OIDN_FORMAT_FLOAT3, AW, AH, 0, 0, 0); oidnSetFilterImage(f, "output", b, OIDN_FORMAT_FLOAT3, AW, AH, 0, 0, 0); oidnCommitFilter(f); oidnExecuteFilter(f); const char* e; if (oidnGetDeviceError(od, &e) != OIDN_ERROR_NONE) puts(e); vector<V> O(VB); oidnReadBuffer(b, 0, Z, O.data()); oidnReleaseBuffer(a); oidnReleaseBuffer(b); oidnReleaseFilter(f);
      for (size_t i = 0; i < VB; i++) if (M[i]) I[i] = V(max(0.f, O[i].x), max(0.f, O[i].y), max(0.f, O[i].z)); }
    wr(D + "/lm_" + to_string(l) + ".f32", I.data(), VB * 12);
    vector<V> VL(nV, V(0)); for (int v = 0; v < nV; v++) if (VX[v] >= 0) { V e = E1[VX[v]].c[l]; if (l >= 3) e += E0[VX[v]].c[l]; VL[v] = e; } else if (CH[v] < 0) VL[v] = V(-1); wr(D + "/vl_" + to_string(l) + ".f32", VL.data(), nV * 12);
    if (l < 3) { // 미리보기용: 해의 바로 오는 빛도 따로
      vector<V> S0(VB, V(0)); for (size_t i = 0; i < VB; i++) if (TX[i] >= 0) S0[i] = E0[TX[i]].c[l]; wr(D + "/ls_" + to_string(l) + ".f32", S0.data(), VB * 12); } }
  oidnReleaseDevice(od); put(true); say("빛 그림 저장");
  // 빛 격자: 방마다 칸칸이. 한 점에 4(평균, 방향 셋) x 색 셋 x 5층
  FILE* f = fopen((D + "/probes.bin").c_str(), "rb"); int np = 0; if (f && fread(&np, 4, 1, f) == 1) { struct Pr { float x, y, z; int g; }; vector<Pr> pr; rd(f, pr, np); fclose(f); vector<float> out(size_t(np) * 60, 0); vector<float> bad(np, 0); vector<vector<long>> vis(nG, vector<long>(nG + 1, 0));
#pragma omp parallel for schedule(dynamic, 8)
    for (int i = 0; i < np; i++) { Rng g(i * 57 + 3); V o(pr[i].x, pr[i].y, pr[i].z); E5 r[4]; int nb = 0; const int n = 1536; float u0 = g.u(), v0 = g.u(); vector<long> vz(nG + 1, 0); for (int k = 0; k < n; k++) { float z = 1 - 2 * fr1((k + .5f) / n + u0), q = sqrtf(max(0.f, 1 - z * z)), t = 2 * PI * fr1(vdc(k) + v0); V d(q * cosf(t), z, q * sinf(t)); Hit h; E5 e; if (trace(o, d, 1e5f, h)) { if (h.back && h.t < 1.5f) nb++; shade(h, d, pr[i].g, e, 1.f / n, nullptr); vz[GR[IX[h.id * 3]]]++; } else { sky3(d, e, 1.f / n); vz[0]++; } add(r[0], e); add(r[1], e, d.x * 2); add(r[2], e, d.y * 2); add(r[3], e, d.z * 2); }
      for (int j = 0; j < nL; j++) { const Lamp& l = L[j]; V d = l.p - o; float big = l.w * (l.dir > .5f ? (l.n + 1) / (2 * PI) : 1 / (4 * PI)); if (big < 3e-4f * dot(d, d)) continue; V e(0), dd(0); int m = dot(l.u, l.u) > .02f ? 8 : 2; for (int s = 0; s < m; s++) { V wi; float ds; V c = lampAt(l, o, V(0), fr1((s + .5f) / m), fr1(vdc(s) + v0), wi, ds); float lim = 2.2f; float lu = lum(c); if (lu > lim) c = c * (lim / lu); if (lu > 1e-5f && !occ(o, wi, ds - .014f)) { e += c * (1.f / m); dd = wi; E5 q; q.c[int(l.g) == pr[i].g ? 3 : 4] = c * (1.f / m / (4 * PI)); add(r[0], q); add(r[1], q, wi.x * 2); add(r[2], q, wi.y * 2); add(r[3], q, wi.z * 2); } } }
      bad[i] = nb / float(n); float* q = &out[size_t(i) * 60]; for (int l = 0; l < NL; l++) for (int k = 0; k < 4; k++) for (int c = 0; c < 3; c++) q[l * 12 + k * 3 + c] = r[k].c[l][c];
      if (bad[i] < .2f)
#pragma omp critical
        for (int k = 0; k <= nG; k++) vis[pr[i].g][k] += vz[k]; }
    wr(D + "/pr.f32", out.data(), out.size() * 4); wr(D + "/prbad.f32", bad.data(), np * 4); FILE* o = fopen((D + "/vis.txt").c_str(), "w"); for (int a = 0; a < nG; a++) { for (int b = 0; b < nG; b++) fprintf(o, "%ld ", vis[a][b]); fprintf(o, "\n"); } for (int a = 0; a < nG; a++) { double s = 0; for (int b = 0; b < nG; b++) s += b == a ? 0 : LT[a][b]; for (int b = 0; b < nG; b++) fprintf(o, "%.4f ", b == a ? 0 : LT[a][b] / max(1e-12, s)); fprintf(o, "\n"); } fclose(o); say("빛 격자"); }
}
