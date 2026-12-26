// 감마거인 모델: 운석이 감마 결정을 머금고 깨어난 바위 거인. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.8, 0], Torso: ['Hip', 0, 0.86, 0], Head: ['Torso', 0, 1.48, 0.05],
  Arm_L: ['Torso', 0.52, 1.4, 0], Fore_L: ['Arm_L', 0.645, 0.97, 0], Arm_R: ['Torso', -0.52, 1.4, 0], Fore_R: ['Arm_R', -0.645, 0.97, 0],
  Thigh_L: ['Hip', 0.2, 0.74, 0], Shin_L: ['Thigh_L', 0.275, 0.47, 0.03], Thigh_R: ['Hip', -0.2, 0.74, 0], Shin_R: ['Thigh_R', -0.275, 0.47, 0.03]
};
const NAMES = Object.keys(JOINT), rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const lin = (h) => [16, 8, 0].map((k) => (((h >> k) & 255) / 255) ** 2.2), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const STONE = lin(0x585a69), EDGE = lin(0x979cb2), PIT = lin(0x22222a), MINT = lin(0x3df5a4), TEAL = lin(0x18b57c), VIOLET = lin(0x8a45f5), PALE = lin(0xc8ffe6);

// ----- 각진 바위: 여러 평면으로 깎은 돌. 모서리는 비스듬히 깎여서 밝아요 -----
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
function hewn(n, R) { // 단위 크기의 다면체: [면의 방향, 꼭짓점 번호들], 꼭짓점들
  const D = Array.from({ length: n }, (_, i) => { const y = 1 - (i + 0.5) * 2 / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + R() * 0.7; return [...nrm([Math.cos(a) * r + (R() - 0.5) * 0.34, y + (R() - 0.5) * 0.34, Math.sin(a) * r + (R() - 0.5) * 0.34]), 0.9 + R() * 0.09]; }), V = [], F = D.map((d) => [d, []]);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) { const a = D[i], b = D[j], c = D[k], bc = cross(b, c), det = dt(a, bc); if (Math.abs(det) < 1e-4) continue; const ca = cross(c, a), ab = cross(a, b), p = [0, 1, 2].map((q) => (a[3] * bc[q] + b[3] * ca[q] + c[3] * ab[q]) / det); if (D.every((d) => dt(d, p) <= d[3] + 1e-6)) { V.push(p); for (const q of [i, j, k]) F[q][1].push(V.length - 1); } }
  for (const f of F) { const d = f[0], m = [0, 1, 2].map((q) => f[1].reduce((s, v) => s + V[v][q], 0) / (f[1].length || 1)), u = nrm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(d, u); f.push(m); f[1].sort((a, b) => Math.atan2(dt(sub(V[a], m), w), dt(sub(V[a], m), u)) - Math.atan2(dt(sub(V[b], m), w), dt(sub(V[b], m), u))); }
  return [F.filter((f) => f[1].length > 2), V];
}
class Bag { // 삼각형을 모아 한 덩어리로 만들어요
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; }
  tri(a, b, c, col, g = 0, out) { let n = nrm(cross(sub(b, a), sub(c, a))); if (out && dt(n, out) < 0) { [b, c] = [c, b]; col = Array.isArray(col[0]) ? [col[0], col[2], col[1]] : col; n = n.map((v) => -v); } const C = Array.isArray(col[0]) ? col : [col, col, col], Gg = Array.isArray(g) ? g : [g, g, g]; [a, b, c].forEach((v, i) => { this.p.push(...v); this.n.push(...(this.soft ? nrm(n.map((q, k) => q + (v[k] - this.soft[0][k]) / this.soft[1][k] * 0.75)) : n)); this.c.push(...C[i]); this.g.push(Gg[i]); }); }
}
const spin = ([x, y, z], [a, b, c]) => { let t = y * Math.cos(a) - z * Math.sin(a); z = y * Math.sin(a) + z * Math.cos(a); y = t; t = x * Math.cos(b) + z * Math.sin(b); z = -x * Math.sin(b) + z * Math.cos(b); x = t; return [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c), z]; };
function rock(B, at, r, { rot = [0, 0, 0], n = 19, seed = 1, pits = 0, tone = 0, bevel = 0.12 } = {}) {
  r = r.map((v) => v * 1.06); const R = rng(seed * 7919 + 13), [F, V] = hewn(n, R), W = (p) => { const q = spin(p.map((v, i) => v * r[i]), rot); return q.map((v, i) => v + at[i]); }, inset = new Map(), key = (f, v) => f + ',' + v, dark = (y) => 0.86 + 0.16 * Math.max(-1, Math.min(1, (y - at[1]) / (r[1] || 1)));
  F.forEach(([, L, m], f) => L.forEach((v) => inset.set(key(f, v), W(mix(V[v], m, bevel)))));
  const own = V.map(() => []), out = (p) => sub(p, at); F.forEach(([, L], f) => L.forEach((v) => own[v].push(f)));
  B.soft = [at, [Math.max(...r), Math.max(...r), Math.max(...r)]];
  F.forEach(([, L, m], f) => { const c = W(m), k = 0.82 + R() * 0.36 + tone, col = STONE.map((v) => v * k * dark(c[1])), rim = mix(col, EDGE, 0.1); L.forEach((v, i) => B.tri(c, inset.get(key(f, v)), inset.get(key(f, L[(i + 1) % L.length])), [col, rim, rim], 0, out(c))); });
  F.forEach(([, L], f) => L.forEach((v, i) => { const w = L[(i + 1) % L.length], g = own[v].find((q) => q > f && own[w].includes(q)); if (g == null) return; const a = inset.get(key(f, v)), b = inset.get(key(f, w)), c = inset.get(key(g, w)), d = inset.get(key(g, v)), o = out(W(V[v])), col = mix(STONE, EDGE, (0.22 + R() * 0.34) * dark(a[1])); B.tri(a, b, c, col, 0, o); B.tri(a, c, d, col, 0, o); }));
  own.forEach((L, v) => { for (let i = 1; i + 1 < L.length; i++) B.tri(...[0, i, i + 1].map((q) => inset.get(key(L[q], v))), mix(STONE, EDGE, 0.5), 0, out(W(V[v]))); });
  B.soft = null; const big = F.map((f, i) => [i, f]).filter(([, f]) => f[0][2] > 0.1).sort((a, b) => b[1][1].length - a[1][1].length).slice(0, pits); // 운석 구덩이
  for (const [, [d, , m]] of big) { const o = nrm(sub(W(d), at)), u = nrm(cross(o, [0.2, 1, 0.1])), w = cross(o, u), s = Math.min(...r) * (0.16 + R() * 0.12), c = W(m).map((v, i) => v + o[i] * 0.004), P = (a, q, h) => c.map((v, i) => v + (u[i] * Math.cos(a) + w[i] * Math.sin(a)) * s * q + o[i] * h); for (let i = 0; i < 8; i++) { const a = i * 0.7854, b = a + 0.7854; B.tri(c, P(a, 0.8, 0), P(b, 0.8, 0), [PIT, mix(PIT, STONE, 0.4), mix(PIT, STONE, 0.4)], 0, o); const e = mix(STONE, EDGE, i < 4 ? 0.6 : 0.2); B.tri(P(a, 0.8, 0), P(a, 1.05, 0.004), P(b, 1.05, 0.004), e, 0, o); B.tri(P(a, 0.8, 0), P(b, 1.05, 0.004), P(b, 0.8, 0), e, 0, o); } }
}
function gem(B, at, to, r, seed = 1) { // 결정: 여섯모 기둥에 뾰족한 끝. 아래는 민트, 끝은 보라
  const R = rng(seed * 977 + 5), d = sub(to, at), L = Math.hypot(...d), z = nrm(d), u = nrm(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), w = cross(z, u), P = (i, h, q) => at.map((v, k) => v + z[k] * L * h + (u[k] * Math.cos(i * 1.0472) + w[k] * Math.sin(i * 1.0472)) * r * q), top = [0, 1, 2, 3, 4, 5].map(() => 0.68 + R() * 0.1);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, o = sub(P(i + 0.5, 0.5, 1), P(0, 0.5, 0)), k = 0.72 + 0.4 * R(), a = TEAL.map((v) => v * k), b = mix(MINT, VIOLET, 0.62).map((v) => v * k), v = VIOLET.map((q) => q * (k + 0.1)), A = P(i, 0, 0.82), Bq = P(j, 0, 0.82), M1 = P(i, 0.42, 1), M2 = P(j, 0.42, 1), C = P(i, top[i], 0.95), D = P(j, top[j], 0.95), mm = MINT.map((q) => q * k); B.tri(A, Bq, M2, [a, a, mm], 0.5, o); B.tri(A, M2, M1, [a, mm, mm], 0.5, o); B.tri(M1, M2, D, [mm, mm, b], 0.55, o); B.tri(M1, D, C, [mm, b, b], 0.55, o); B.tri(C, D, to, [b, b, v], 0.5, o); }
}
function glow(B, at, r, g = 0.5, col = MINT) { const [F, V] = hewn(14, rng(77)), W = (p) => p.map((v, i) => v * r[i] + at[i]); for (const [, L, m] of F) L.forEach((v, i) => B.tri(W(m), W(V[v]), W(V[L[(i + 1) % L.length]]), [col.map((q) => q * 0.8), col, col], g, sub(W(m), at))); }
function vein(B, pts, w, z0 = 1) { // 갈라진 틈: 앞쪽 바위 겉면에 붙여서 그려요
  const T = B.p.length / 9, hit = (x, y) => { let best = null; for (let i = 0; i < T; i++) { const k = i * 9, p = B.p, [ax, ay, az, bx, by, bz, cx, cy, cz] = [p[k], p[k + 1], p[k + 2], p[k + 3], p[k + 4], p[k + 5], p[k + 6], p[k + 7], p[k + 8]], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue; const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d; if (u < 0 || v < 0 || u + v > 1) continue; const z = u * az + v * bz + (1 - u - v) * cz; if (z < z0 && (best == null || z > best)) best = z; } return best; };
  const Q = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.022)); for (let k = i > 1 ? 1 : 0; k <= n; k++) Q.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  const S = Q.map(([x, y], i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = w * (1 - 0.75 * i / Q.length), nx = -(b[1] - a[1]) / l * k, ny = (b[0] - a[0]) / l * k; return [[x + nx, y + ny], [x - nx, y - ny], [x, y]].map(([u, v]) => { const z = hit(u, v); return z == null ? null : [u, v, z + 0.007]; }); });
  for (let i = 1; i < S.length; i++) { const [a, b, m] = S[i - 1], [c, d, e] = S[i]; if ([a, b, c, d, m, e].includes(null) || Math.abs(m[2] - e[2]) > 0.09) continue; const f = [0, 0, 1]; B.tri(a, m, e, [MINT, PALE, PALE], 0.5, f); B.tri(a, e, c, [MINT, PALE, MINT], 0.5, f); B.tri(b, m, e, [MINT, PALE, PALE], 0.5, f); B.tri(b, e, d, [MINT, PALE, MINT], 0.5, f); }
}
function slab(B, L, z, col, g) { L.forEach((p, i) => { const q = L[(i + 1) % L.length], c = [0, 1].map((k) => L.reduce((s, v) => s + v[k], 0) / L.length); const f = (v) => [v[0], v[1], v[2] ?? z]; B.tri([...c, L.reduce((s, v) => s + (v[2] ?? z), 0) / L.length + 0.004], f(p), f(q), col, g, [0, 0, 1]); }); }

function sculpt() {
  const P = {}; for (const n of NAMES) P[n] = new Bag(); let sd = 1; const T = P.Torso, H = P.Hip;
  // 몸통: 속에서 빛나는 심 위에 바위판을 겹쳐요
  glow(T, [0, 1.17, 0], [0.36, 0.3, 0.2]); glow(T, [0, 0.94, 0.01], [0.19, 0.14, 0.14]); glow(H, [0, 0.79, 0], [0.2, 0.08, 0.13]);
  rock(T, [0, 1.22, -0.13], [0.41, 0.31, 0.19], { n: 20, seed: 3 }); rock(T, [0, 0.95, -0.07], [0.23, 0.17, 0.14], { seed: 4 });
  for (const s of [1, -1]) {
    const r = (b, x, y, z, a, e, f, o = {}) => rock(b, [x * s, y, z], [a, e, f], { ...o, rot: o.rot ? [o.rot[0], o.rot[1] * s, o.rot[2] * s] : [0, 0, 0], seed: 11 + sd++ }), g = (b, x, y, z, x2, y2, z2, q) => gem(b, [x * s, y, z], [x2 * s, y2, z2], q, 40 + sd++);
    r(T, 0.205, 1.27, 0.13, 0.195, 0.15, 0.14, { rot: [-0.1, 0.3, -0.12], pits: 3, n: 26 }); // 가슴
    r(T, 0.29, 1.09, 0.08, 0.15, 0.11, 0.14, { rot: [0, 0.4, 0.35] }); r(T, 0.12, 1.1, 0.15, 0.12, 0.07, 0.09, { rot: [0, 0.1, 0.12] }); r(T, 0.24, 0.98, 0.05, 0.09, 0.08, 0.11, { rot: [0, 0.4, 0.4] }); // 갈비
    r(T, 0.082, 1.0, 0.13, 0.08, 0.056, 0.07); r(T, 0.078, 0.9, 0.12, 0.075, 0.056, 0.066); r(T, 0.19, 0.89, 0.05, 0.07, 0.075, 0.1, { rot: [0, 0.3, -0.2] }); // 배
    r(T, 0.24, 1.44, -0.01, 0.19, 0.12, 0.16, { rot: [0, 0, -0.42], n: 16 }); r(T, 0.13, 1.41, 0.12, 0.12, 0.05, 0.08, { rot: [0.2, 0.3, -0.5] }); // 목과 어깨 사이
    r(H, 0.15, 0.81, 0.05, 0.14, 0.06, 0.12, { rot: [0, 0.2, 0.15] });
    // 어깨 위 결정: 왕관처럼 솟아요
    g(T, 0.31, 1.45, -0.08, 0.49, 1.98, -0.16, 0.072); g(T, 0.2, 1.5, -0.1, 0.23, 1.83, -0.17, 0.048); g(T, 0.27, 1.5, -0.02, 0.3, 1.73, -0.01, 0.035); g(T, 0.4, 1.46, -0.14, 0.58, 1.74, -0.26, 0.05); g(T, 0.13, 1.45, -0.16, 0.12, 1.72, -0.28, 0.042); g(T, 0.26, 1.35, -0.27, 0.34, 1.66, -0.5, 0.058); g(T, 0.1, 1.28, -0.3, 0.12, 1.5, -0.5, 0.048);
    // 팔: 둥근 어깨, 알통, 잘록한 팔꿈치, 아주 굵은 팔뚝과 주먹
    const A = P[s > 0 ? 'Arm_L' : 'Arm_R'], F = P[s > 0 ? 'Fore_L' : 'Fore_R']; glow(A, [0.575 * s, 1.18, 0], [0.12, 0.17, 0.1]); glow(F, [0.67 * s, 0.93, 0], [0.09, 0.1, 0.085]); glow(F, [0.86 * s, 0.68, 0.01], [0.13, 0.09, 0.12]);
    r(A, 0.585, 1.425, 0, 0.235, 0.22, 0.23, { pits: 4, n: 34 }); r(A, 0.565, 1.14, 0.06, 0.155, 0.155, 0.135, { rot: [0, 0, 0.3], n: 24 }); r(A, 0.65, 1.15, -0.05, 0.13, 0.16, 0.13, { rot: [0, 0, 0.3] }); r(A, 0.455, 1.2, -0.02, 0.07, 0.1, 0.09, { rot: [0, 0, 0.2] });
    r(F, 0.8, 0.965, 0.02, 0.165, 0.15, 0.165, { rot: [0, 0, 0.5], pits: 2, n: 24 }); r(F, 0.69, 0.85, 0.03, 0.1, 0.125, 0.13, { rot: [0, 0, 0.35] }); r(F, 0.87, 0.86, 0.02, 0.18, 0.085, 0.18, { rot: [0, 0, 0.42] }); r(F, 0.86, 0.765, 0.02, 0.17, 0.08, 0.17, { rot: [0, 0, 0.38] });
    r(F, 0.875, 0.61, 0.02, 0.165, 0.11, 0.155, { rot: [0, 0, 0.12], n: 16 }); for (let i = 0; i < 4; i++) r(F, 0.795 + i * 0.056, 0.5 + Math.abs(i - 1.4) * 0.012, 0.055, 0.044, 0.085, 0.1, { n: 12 }); r(F, 0.745, 0.57, 0.11, 0.055, 0.09, 0.06, { rot: [0, 0, -0.35], n: 12 });
    g(F, 0.87, 1.03, -0.02, 0.98, 1.27, -0.05, 0.05); g(F, 0.93, 0.98, 0, 1.06, 1.12, 0, 0.034); g(F, 0.81, 1.06, 0.05, 0.84, 1.16, 0.09, 0.028); g(F, 0.98, 0.62, 0.06, 1.09, 0.66, 0.11, 0.04); g(F, 0.98, 0.55, 0.05, 1.08, 0.53, 0.1, 0.032);
    // 다리: 굵은 허벅지, 무릎판, 종아리, 넓은 발
    const U = P[s > 0 ? 'Thigh_L' : 'Thigh_R'], L = P[s > 0 ? 'Shin_L' : 'Shin_R']; glow(U, [0.235 * s, 0.62, 0], [0.11, 0.16, 0.1]); glow(L, [0.3 * s, 0.36, 0], [0.085, 0.15, 0.085]);
    r(U, 0.295, 0.665, 0.035, 0.135, 0.165, 0.15, { rot: [0, 0, 0.25], pits: 2, n: 26 }); r(U, 0.165, 0.63, 0.02, 0.075, 0.13, 0.11, { rot: [0, 0, 0.3] }); r(U, 0.24, 0.65, -0.08, 0.13, 0.15, 0.08, { rot: [0, 0, 0.25] });
    r(L, 0.285, 0.48, 0.09, 0.115, 0.095, 0.085, { rot: [0, 0, 0.1] }); r(L, 0.35, 0.36, -0.015, 0.105, 0.13, 0.13, { rot: [0, 0, 0.2] }); r(L, 0.235, 0.35, -0.02, 0.085, 0.125, 0.115); r(L, 0.3, 0.29, 0.08, 0.095, 0.135, 0.07, { rot: [0, 0, 0.1] }); r(L, 0.33, 0.165, 0.02, 0.14, 0.06, 0.13); r(L, 0.35, 0.075, 0.03, 0.165, 0.078, 0.16, { n: 16 }); for (const i of [-1, 0, 1]) r(L, 0.35 + i * 0.09, 0.055, 0.185, 0.055, 0.056, 0.085, { n: 11 });
    g(L, 0.3, 0.5, 0.13, 0.35, 0.63, 0.19, 0.034); g(L, 0.33, 0.47, 0.12, 0.4, 0.53, 0.18, 0.024);
    vein(T, [[0.05 * s, 1.24], [0.13 * s, 1.29], [0.16 * s, 1.27], [0.24 * s, 1.34], [0.29 * s, 1.33]], 0.013); vein(T, [[0.13 * s, 1.29], [0.13 * s, 1.35], [0.18 * s, 1.39]], 0.009); vein(T, [[0.05 * s, 1.16], [0.12 * s, 1.13], [0.17 * s, 1.14], [0.25 * s, 1.08]], 0.011);
    vein(A, [[0.47 * s, 1.27], [0.52 * s, 1.21], [0.57 * s, 1.18], [0.58 * s, 1.1], [0.64 * s, 1.03]], 0.013); vein(A, [[0.57 * s, 1.18], [0.64 * s, 1.2], [0.68 * s, 1.25]], 0.009); vein(F, [[0.72 * s, 1.0], [0.79 * s, 0.98], [0.82 * s, 0.92], [0.9 * s, 0.9]], 0.011);
  }
  for (const [x, z, a] of [[0.13, 0.17, 0.5], [0.215, 0.07, 1.2], [-0.13, 0.17, -0.5], [-0.215, 0.07, -1.2]]) rock(T, [x, 1.47 + Math.abs(x) * 0.25, z], [0.1, 0.075, 0.045], { rot: [-0.25, a, -x * 1.6], n: 14, seed: 300 + Math.round(x * 100) }); // 목 둘레 돌깃
  rock(H, [0, 0.735, 0.1], [0.085, 0.075, 0.07], { seed: 91 }); glow(T, [0, 1.2, 0.235], [0.068, 0.068, 0.045], 0.75, lin(0x8dffcb));
  // 머리: 코와 입이 없는 돌 가면, 이마의 V자 결정, 가느다란 눈
  const M = P.Head, S = [[0.135, 1.63, 0.05], [0.14, 1.78, 0.04], [0.075, 1.86, 0.03]]; rock(M, [0, 1.71, 0.0], [0.155, 0.185, 0.16], { seed: 101, n: 18 });
  const face = [[0, 1.86, 0.13], [0.095, 1.83, 0.12], [0.135, 1.73, 0.095], [0.115, 1.6, 0.11], [0.06, 1.515, 0.135]], ridge = [[0, 1.86, 0.13], [0, 1.77, 0.195], [0, 1.69, 0.215], [0, 1.6, 0.2], [0, 1.515, 0.155]], shade = (k) => STONE.map((v) => v * k);
  for (const s of [1, -1]) { const f = (p) => [p[0] * s, p[1], p[2]], o = [s * 0.4, 0.1, 1]; for (let i = 0; i < 4; i++) { const a = f(face[i]), b = f(face[i + 1]), c = ridge[i], d = ridge[i + 1], k = [1.35, 1.2, 0.95, 1.15][i]; B2(M, a, b, c, d, shade(k), mix(shade(k), EDGE, 0.35), o); } for (let i = 1; i < 4; i++) { const a = f(face[i]), b = f(face[i + 1]), c = [a[0] * 1.02, a[1], a[2] - 0.12], d = [b[0] * 1.02, b[1], b[2] - 0.12]; B2(M, a, b, c, d, shade(0.8), shade(0.7), [s, 0, 0]); }
    B2(M, [0, 1.735, 0.225], [0, 1.755, 0.2], [0.13 * s, 1.765, 0.13], [0.125 * s, 1.795, 0.11], shade(0.55), mix(STONE, EDGE, 0.5), [0, 0.2, 1]); // 화난 눈썹
    slab(M, [[0.03 * s, 1.703, 0.217], [0.058 * s, 1.728, 0.2], [0.112 * s, 1.752, 0.158], [0.102 * s, 1.713, 0.166], [0.06 * s, 1.692, 0.196]], 0, lin(0x9dffd2), 0.9); slab(M, [[0.018 * s, 1.692, 0.217], [0.055 * s, 1.739, 0.196], [0.122 * s, 1.765, 0.148], [0.112 * s, 1.703, 0.156], [0.06 * s, 1.68, 0.194]], 0, PIT, 0);
    const V1 = [[0, 1.765, 0.232], [0, 1.835, 0.2], [0.075 * s, 1.935, 0.13], [0.118 * s, 1.915, 0.115]]; B2(M, V1[0], V1[1], V1[3], V1[2], MINT, mix(MINT, PALE, 0.4), [0, 0.2, 1], 0.6); B2(M, V1[1], [0, 1.83, 0.12], V1[2], [0.075 * s, 1.93, 0.07], TEAL, TEAL, [-s, 0.6, 0], 0.5); B2(M, V1[0], [0, 1.75, 0.12], V1[3], [0.118 * s, 1.905, 0.05], TEAL, TEAL, [s, -0.6, 0], 0.5); }
  void S; return P;
}
function B2(B, a, b, c, d, c1, c2, o, g = 0) { B.tri(a, b, d, [c2, c2, c1], g, o); B.tri(a, d, c, [c2, c1, c1], g, o); }

function skin(THREE, U) { // 빛나는 곳은 스스로 빛나고, 분노가 차면 진한 초록, 끝까지 차면 빨강이 돼요
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.userData.U = U;
  m.onBeforeCompile = (s) => { s.uniforms.uRage = U; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uRage;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * min(vGlow, 1.0) * (0.75 + uRage * 0.6);').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.0, 0.42, 0.09), vec3(1.0, 0.05, 0.03), smoothstep(0.97, 0.995, uRage)) * (0.35 + diffuseColor.g), min(1.0, uRage * 1.15) * 0.92 * step(0.01, vGlow));'); };
  m.customProgramCacheKey = () => 'gamma-giant'; return m;
}
export function prep(THREE) {
  const P = sculpt(), S = new THREE.Group(), B = {}, M = skin(THREE, { value: 0 });
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); const g = new THREE.BufferGeometry(), k = P[n]; g.setAttribute('position', new THREE.Float32BufferAttribute(k.p.map((v, i) => v - [x, y, z][i % 3]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(k.g, 1)); const m = new THREE.Mesh(g, M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.8, 16, idle), run: clip(THREE, 'run', 0.82, 16, run), strike, wake };
}
export function wake(THREE, D) { const U = { value: 0 }, m = skin(THREE, U); D.rage = U; D.o.traverse((x) => { if (x.isMesh) x.material = m; }); } // 분노 빛은 사람마다 달라요

// ----- 동작 -----
const BASE = { Torso: [0.1, 0, 0], Head: [-0.04, 0, 0], Arm_L: [-0.16, 0, -0.1], Arm_R: [-0.16, 0, 0.1], Fore_L: [-0.32, 0, 0], Fore_R: [-0.32, 0, 0] };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.008, Torso: [0.1 + s * 0.022, 0, 0], Head: [-0.04 - s * 0.015, c * 0.05, 0], Arm_L: [-0.16, 0, -0.1 + c * 0.035], Arm_R: [-0.16, 0, 0.1 - c * 0.035], Fore_L: [-0.32 + c * 0.03, 0, 0], Fore_R: [-0.32 + c * 0.03, 0, 0] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a), b = Math.abs(c); return pose({ h: -0.03 + b * 0.05, Hip: [0.05, s * 0.12, s * 0.05], Torso: [0.24, -s * 0.24, -s * 0.05], Head: [-0.18, s * 0.12, 0], Arm_L: [-0.2 + s * 0.55, 0, -0.12], Arm_R: [-0.2 - s * 0.55, 0, 0.12], Fore_L: [-0.55 + s * 0.2, 0, 0], Fore_R: [-0.55 - s * 0.2, 0, 0], Thigh_L: [-s * 0.62 - 0.08, 0, 0], Thigh_R: [s * 0.62 - 0.08, 0, 0], Shin_L: [0.22 + Math.max(0, c) * 0.75, 0, 0], Shin_R: [0.22 + Math.max(0, -c) * 0.75, 0, 0] }); };
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) q.setFromEuler(e.set(...(p[n] || [0, 0, 0]))).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const UP2 = { Arm_L: [-2.75, 0, 0.3], Arm_R: [-2.75, 0, -0.3], Fore_L: [-0.5, 0, 0], Fore_R: [-0.5, 0, 0], Torso: [-0.28, 0, 0], Head: [0.12, 0, 0] }, DOWN2 = { h: -0.16, Arm_L: [-1.02, 0, -0.5], Arm_R: [-1.02, 0, 0.5], Fore_L: [-0.12, 0, -0.1], Fore_R: [-0.12, 0, 0.1], Torso: [0.78, 0, 0], Head: [-0.5, 0, 0], Thigh_L: [-0.75, 0, 0.12], Thigh_R: [-0.75, 0, -0.12], Shin_L: [0.95, 0, 0], Shin_R: [0.95, 0, 0] };
const one = (s) => { const L = s > 0 ? '_L' : '_R', R = s > 0 ? '_R' : '_L'; return [{ Torso: [-0.1, s * 0.5, 0], Head: [0, -s * 0.35, 0], ['Arm' + L]: [-2.7, 0, s * 0.2], ['Fore' + L]: [-0.7, 0, 0], ['Arm' + R]: [0.3, 0, -s * 0.05], ['Fore' + R]: [-0.6, 0, 0] }, { h: -0.12, Torso: [0.66, -s * 0.42, 0], Head: [-0.42, s * 0.3, 0], ['Arm' + L]: [-1.05, 0, -s * 0.42], ['Fore' + L]: [-0.1, 0, 0], ['Arm' + R]: [0.55, 0, -s * 0.05], ['Fore' + R]: [-0.7, 0, 0], Thigh_L: [-0.55, 0, 0], Thigh_R: [-0.55, 0, 0], Shin_L: [0.75, 0, 0], Shin_R: [0.75, 0, 0] }]; };
const [L1, L2] = one(1), [R1, R2] = one(-1), DOWN = pose(DOWN2), WIDE = { h: -0.1, Torso: [-0.34, 0, 0], Head: [-0.42, 0, 0], Arm_L: [-0.5, 0, 0.75], Arm_R: [-0.5, 0, -0.75], Fore_L: [-1.25, 0, 0], Fore_R: [-1.25, 0, 0], Thigh_L: [-0.4, 0, 0.12], Thigh_R: [-0.4, 0, -0.12], Shin_L: [0.6, 0, 0], Shin_R: [0.6, 0, 0] };
const TUCK = { Torso: [0.3, 0, 0], Arm_L: [-2.9, 0, 0.3], Arm_R: [-2.9, 0, -0.3], Fore_L: [-0.5, 0, 0], Fore_R: [-0.5, 0, 0], Thigh_L: [-1.1, 0, 0.1], Thigh_R: [-0.8, 0, -0.1], Shin_L: [1.5, 0, 0], Shin_R: [1.3, 0, 0] }, RUSH = { h: -0.1, Torso: [0.72, 0, 0], Head: [-0.55, 0, 0], Arm_L: [-0.95, 0, 0.35], Arm_R: [-0.95, 0, -0.35], Fore_L: [-0.7, 0, 0], Fore_R: [-0.7, 0, 0] };
// [시각, 자세(없으면 평소 자세)] — 시각은 이펙트와 판정에 맞춰요 (평타는 0.16초에 땅에 닿아요)
const MOVES = {
  1: [[0, null], [0.07, R1], [0.16, R2], [0.24, R2], [0.42, null]], 2: [[0, null], [0.07, L1], [0.16, L2], [0.24, L2], [0.42, null]], 3: [[0, null], [0.08, UP2], [0.16, DOWN], [0.32, DOWN], [0.55, null]],
  leap: [[0, null], [0.1, DOWN], [0.24, TUCK], [0.8, TUCK], [0.95, DOWN], [1.3, null]], land: [[0, DOWN], [0.26, DOWN], [0.42, null]], roar: [[0, DOWN], [0.12, WIDE], [0.72, WIDE], [0.98, null]],
  rush: [[0, null], [0.07, RUSH], [0.6, RUSH], [0.75, null]], grab: [[0, RUSH], [0.18, UP2], [0.48, UP2], [0.6, DOWN], [0.7, DOWN]], pin: [[0, DOWN], [0.22, DOWN], [0.45, null]], throw: [[0, null], [0.1, DOWN], [0.32, UP2], [0.38, UP2], [0.5, DOWN], [0.62, DOWN], [0.85, null]]
};
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = m < 4 && D.w > 0.4; // 이어서 때릴 때는 방금 자세에서 시작하고, 걸으면서 때리면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = (t - t0) / (t1 - t0 || 1), k = b === DOWN || b === R2 || b === L2 ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion(), e = new THREE.Euler();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? o.setFromEuler(e.set(...(p[n] || BASE[n] || [0, 0, 0]))) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k;
  if (m === 'roar') { const s = Math.sin(t * 70) * 0.02; D.bones.Head.rotateY(s * 2); D.bones.Torso.rotateX(s); } return true;
}
