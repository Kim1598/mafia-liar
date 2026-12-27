// 손: 마디 자리와 굽히기. 손목이 원점, x 손끝 쪽, y 손바닥 쪽, z 엄지 쪽 (tools/chars.cpp의 손과 같은 수)
const D = Math.PI / 180;
export const FK = [[.0885, -.001, .0315], [.0915, -.0025, .0105], [.0885, -.0015, -.0100], [.0820, .0010, -.0295]], FL = [[.042, .026, .021], [.046, .029, .022], [.043, .027, .021], [.034, .021, .019]], FR = [.0104, .0107, .0102, .0092], REST = [22, 28, 18];
export const TH = [[.014, .006, .022], [.042, .016, .046], [.066, .023, .058], [.087, .028, .064]], TR = [.0158, .0124, .0110, .0084];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mm = (a, b) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }, mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
export const about = (x, a) => { const c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [c + x[0] * x[0] * k, x[0] * x[1] * k - x[2] * s, x[0] * x[2] * k + x[1] * s, x[1] * x[0] * k + x[2] * s, c + x[1] * x[1] * k, x[1] * x[2] * k - x[0] * s, x[2] * x[0] * k - x[1] * s, x[2] * x[1] * k + x[0] * s, c + x[2] * x[2] * k]; };
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
// 손가락 i의 관절 자리(처음 자세): 0 뿌리, 1, 2, 3 끝
export const JF = FK.map((k, i) => { const o = [k]; let a = 0, p = k; for (let j = 0; j < 3; j++) { a += REST[j] * D; p = [p[0] + Math.cos(a) * FL[i][j], p[1] + Math.sin(a) * FL[i][j], p[2]]; o.push(p); } return o; });
// 엄지가 굽는 축: 손바닥을 가로질러 새끼 쪽으로
const TA = [1, 2].map(k => { const d = nrm(sub(TH[k + 1], TH[k])); let f = [-.3, .42, -.86]; f = nrm(f.map((v, i) => v - d[i] * dot(f, d))); return nrm(cross(d, f)); });
// 자세 {f: [[뿌리, 가운데, 끝, 벌림] 넷], t: [맞섬, 벌림, 굽힘, 끝 굽힘]} (도) → 마디 열다섯의 [회전, 자리]. 순서는 엄지, 검지, 중지, 약지, 새끼
export function joints(H) {
  const o = [], t = H.t; let R = mm(about(X, -t[0] * D), about(Y, -t[1] * D)), P = TH[0]; o.push([R, P]); for (let k = 1; k < 3; k++) { P = P.map((v, i) => v + mv(R, sub(TH[k], TH[k - 1]))[i]); R = mm(R, about(TA[k - 1], t[k + 1] * D)); o.push([R, P]); }
  for (let i = 0; i < 4; i++) { const f = H.f[i], S = about(Y, (f[3] || 0) * D); let a = 0; P = JF[i][0]; for (let k = 0; k < 3; k++) { a += (f[k] - REST[k]) * D; R = mm(S, about(Z, a)); o.push([R, P]); P = P.map((v, q) => v + mv(R, sub(JF[i][k + 1], JF[i][k]))[q]); } } return o; }
export const J15 = [TH[0], TH[1], TH[2], ...JF.flatMap(j => j.slice(0, 3))];
const lp = (a, b, t) => a + (b - a) * t;
export const mixH = (a, b, t) => t <= 0 ? a : t >= 1 ? b : { f: a.f.map((q, i) => q.map((v, k) => lp(v, b.f[i][k] ?? 0, t))), t: a.t.map((v, k) => lp(v, b.t[k], t)) };
// 자주 쓰는 손 모양
export const HANDS = {
  rest: { f: [[24, 32, 20, 2], [28, 36, 22, 0], [32, 40, 24, -1], [36, 42, 26, -3]], t: [18, 0, 8, 10] },
  open: { f: [[2, 10, 6, 7], [2, 9, 6, 1], [4, 11, 7, -4], [7, 14, 8, -9]], t: [6, 14, -6, 0] },
  fist: { f: [[72, 92, 52, 0], [76, 94, 54, 0], [78, 94, 54, 0], [80, 92, 52, 0]], t: [58, -10, 34, 40] },
  mag: { f: [[34, 46, 24, 3], [38, 50, 28, 0], [40, 52, 30, -2], [42, 52, 30, -4]], t: [58, 6, 6, 14] },
  pinch: { f: [[44, 46, 22, 2], [50, 54, 28, 0], [62, 70, 38, -1], [68, 74, 40, -3]], t: [52, 4, 12, 16] },
};
// 1인칭 팔의 뼈 열여덟: 0 팔뚝, 1 손목 쪽 팔뚝, 2 손, 3~17 마디. e: 손에서 본 팔꿈치 쪽, tw: 팔뚝 비틀림
export function armBones(H, e, tw, o, L) {
  const put = (b, R, P, J) => { const q = b * 12, s = L ? -1 : 1; o[q] = R[0]; o[q + 1] = R[1]; o[q + 2] = R[2] * s; o[q + 3] = P[0] - (R[0] * J[0] + R[1] * J[1] + R[2] * J[2]); o[q + 4] = R[3]; o[q + 5] = R[4]; o[q + 6] = R[5] * s; o[q + 7] = P[1] - (R[3] * J[0] + R[4] * J[1] + R[5] * J[2]); o[q + 8] = R[6] * s; o[q + 9] = R[7] * s; o[q + 10] = R[8]; o[q + 11] = (P[2] - (R[6] * J[0] + R[7] * J[1] + R[8] * J[2])) * s; };
  const d = nrm(e), c = Math.max(-1, Math.min(1, -d[0])), ax = cross([-1, 0, 0], d), l = Math.hypot(...ax), F = l > 1e-5 ? about(ax.map(v => v / l), Math.acos(c)) : about(X, 0), O = [0, 0, 0]; put(0, mm(F, about(X, tw)), O, O); put(1, mm(F, about(X, tw * .45)), O, O); put(2, about(X, 0), O, O); joints(H).forEach(([R, P], i) => put(3 + i, R, P, J15[i])); }
