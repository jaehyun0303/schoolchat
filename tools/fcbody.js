'use strict';
// 디톡 일레븐 선수 몸 만들기: 부드럽게 이어 붙인 덩어리(SDF)를 그물로 바꿔서 public/fc/body*.bin 으로 저장해요.
// 실행: node tools/fcbody.js
const fs = require('fs'), path = require('path');
const V = (x, y, z) => [x, y, z], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const sm = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; }, SM = (l, k) => l.reduce((a, b) => sm(a, b, k)), smax = (a, b, k) => -sm(-a, -b, k);
const cone = (p, a, b, r1, r2) => { const ba = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ba) / dot(ba, ba))); return len(sub(p, add(a, ba, t))) - (r1 + (r2 - r1) * t); };
const ell = (p, c, r) => { const q = sub(p, c), k0 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]), k1 = Math.hypot(q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(...r); };
// 뼈대 (왼쪽 = +x, 앞 = +z)
const AD = [0.62, -0.7846, 0], SH = V(0.168, 1.43, -0.01), EL = add(SH, AD, 0.275), WR = add(EL, AD, 0.25), HP = V(0.092, 0.92, 0), KN = V(0.1, 0.5, 0.012), AN = V(0.105, 0.085, -0.015);
const J = [['hips', -1, V(0, 0.95, 0)], ['spine', 0, V(0, 1.06, 0)], ['chest', 1, V(0, 1.26, -0.005)], ['head', 2, V(0, 1.515, -0.005)]];
for (const s of [1, -1]) { const m = (p) => V(p[0] * s, p[1], p[2]), b = J.length; J.push(['ua', 2, m(SH)], ['fa', b, m(EL)], ['th', 0, m(HP)], ['sn', b + 2, m(KN)], ['ft', b + 3, m(AN)]); }
const SEG = [[V(0, 0.9, 0), V(0, 1.0, 0)], [V(0, 1.06, 0), V(0, 1.2, 0)], [V(0, 1.26, 0), V(0, 1.45, 0)], [V(0, 1.55, 0), V(0, 1.78, 0)]];
for (const s of [1, -1]) { const m = (p) => V(p[0] * s, p[1], p[2]); SEG.push([m(SH), m(EL)], [m(EL), m(add(WR, AD, 0.12))], [m(HP), m(KN)], [m(KN), m(AN)], [m(AN), m(V(0.11, 0.03, 0.12))]); }
const M = (p) => [Math.abs(p[0]), p[1], p[2]]; // 좌우 대칭
const H = V(0, 1.69, 0.01);
const head = (p) => { const q = M(p); let d = SM([ell(p, H, V(0.077, 0.108, 0.096)), ell(p, V(0, 1.625, 0.036), V(0.054, 0.05, 0.056)), ell(p, V(0, 1.6, 0.066), V(0.024, 0.02, 0.022))], 0.045);
  d = sm(d, ell(q, V(0.045, 1.655, 0.062), V(0.026, 0.024, 0.026)), 0.03); d = sm(d, cone(p, V(0, 1.74, 0.098), V(0, 1.725, 0.1), 0.012, 0.01), 0.03); // 광대, 눈썹뼈
  d = smax(d, -ell(q, V(0.03, 1.703, 0.112), V(0.02, 0.012, 0.014)), 0.018); d = sm(d, cone(p, V(0, 1.7, 0.1), V(0, 1.665, 0.117), 0.007, 0.012), 0.014); d = sm(d, ell(p, V(0, 1.632, 0.088), V(0.024, 0.009, 0.012)), 0.012);
  d = sm(d, ell(q, V(0.081, 1.68, 0), V(0.01, 0.03, 0.018)), 0.01); return sm(d, cone(p, V(0, 1.45, -0.02), V(0, 1.6, -0.005), 0.062, 0.053), 0.04); };
const arm = (p) => { const q = M(p); return Math.max(SM([cone(q, SH, EL, 0.052, 0.039), ell(q, add(EL, AD, 0.06), V(0.042, 0.05, 0.04)), cone(q, EL, WR, 0.038, 0.026)], 0.03), 0.1 - dot(sub(q, SH), AD)); };
const hand = (p) => { const q = M(p), a = add(WR, AD, 0.01); return SM([cone(q, a, add(a, AD, 0.055), 0.024, 0.03), cone(q, add(a, AD, 0.06), add(add(a, AD, 0.12), [0, 0, 0.022]), 0.026, 0.015), cone(q, add(a, [0, 0, 0.02], 1), add(add(a, AD, 0.055), [-0.01, 0, 0.045]), 0.013, 0.011)], 0.018); };
const leg = (p) => { const q = M(p); return Math.max(SM([cone(q, HP, KN, 0.086, 0.054), ell(q, V(0.1, 0.505, 0.028), V(0.043, 0.05, 0.04)), cone(q, KN, V(0.1, 0.36, -0.005), 0.05, 0.05)], 0.035), q[1] - 0.72, 0.4 - q[1]); };
const TILT = (q) => q[1] - 0.915 + 0.05 * q[2];
const shirt = (p) => { const q = M(p); let d = SM([ell(p, V(0, 1.335, 0.002), V(0.172, 0.17, 0.118)), ell(q, V(0.07, 1.36, 0.045), V(0.085, 0.075, 0.068)), ell(p, V(0, 1.12, 0), V(0.146, 0.2, 0.106)), ell(p, V(0, 0.94, -0.004), V(0.166, 0.13, 0.126)), cone(q, V(0, 1.475, -0.02), V(0.15, 1.435, -0.01), 0.06, 0.066)], 0.07);
  const sl = Math.max(cone(q, SH, add(SH, AD, 0.2), 0.069, 0.073), dot(sub(q, SH), AD) - 0.17); d = sm(d, sl, 0.045);
  const w = 0.004 * Math.sin(p[1] * 46 + p[0] * 24 * Math.sign(p[2] + 0.001)) * Math.max(0, 1 - Math.abs(p[1] - 1.06) / 0.16); // 옷 주름
  return Math.max(d + w, -TILT(p), smax(-Infinity, -cone(p, V(0, 1.47, -0.005), V(0, 1.7, 0.03), 0.067, 0.1), 0.01)); };
const collar = (p) => { const y = 1.485 + p[2] * -0.42, r = Math.hypot(p[0], (p[2] + 0.004) * 1.02); return Math.hypot(Math.max(Math.abs(r - 0.068) - 0.004, 0), Math.max(Math.abs(p[1] - y) - 0.008, 0)) - 0.006; };
const shorts = (p) => { const q = M(p); const c = SM([ell(p, V(0, 0.93, -0.008), V(0.157, 0.13, 0.12)), ell(q, V(0.07, 0.89, -0.055), V(0.082, 0.09, 0.075))], 0.05), l = cone(q, V(0.09, 0.88, 0), V(0.118, 0.58, 0.004), 0.096, 0.106); return Math.max(sm(c, l, 0.05), 0.6 + 0.25 * (q[0] - 0.1) * -1 - q[1], q[1] - 1.0, 0.004 - q[0] - Math.max(0, q[1] - 0.8) * 9); };
const sock = (p) => { const q = M(p); return Math.max(SM([cone(q, V(0.1, 0.46, 0.008), AN, 0.055, 0.041), ell(q, V(0.103, 0.35, -0.022), V(0.052, 0.12, 0.054))], 0.04), q[1] - 0.45, 0.06 - q[1]); };
const cuff = (p) => { const q = M(p), r = Math.hypot(q[0] - 0.1, q[2] - 0.004); return Math.hypot(Math.max(Math.abs(r - 0.054) - 0.004, 0), Math.max(Math.abs(q[1] - 0.442) - 0.014, 0)) - 0.005; };
const boot = (p) => { const q = M(p); return Math.max(SM([cone(q, V(0.106, 0.045, -0.045), V(0.112, 0.036, 0.135), 0.042, 0.034), cone(q, V(0.105, 0.1, -0.022), V(0.108, 0.05, 0.03), 0.047, 0.04), ell(q, V(0.11, 0.036, 0.08), V(0.047, 0.032, 0.07))], 0.03), 0.012 - q[1]); };
const sole = (p) => { const q = M(p), s = [[.09, -.06], [.122, -.06], [.09, .06], [.132, .06], [.098, .12], [.125, .12]].map(([x, z]) => Math.max(Math.hypot(q[0] - x, q[2] - z) - 0.009, Math.abs(q[1] - 0.008) - 0.01)); return Math.min(Math.max(ell(q, V(0.11, 0.02, 0.035), V(0.05, 0.035, 0.145)), Math.abs(q[1] - 0.015) - 0.005), ...s); };
const RW = (p) => Math.sin(p[0] * 130) * Math.sin(p[1] * 130 + 1) * Math.sin(p[2] * 130 + 2);
// 머리 모양: 머리보다 조금 큰 껍데기에서 얼굴 쪽을 파내요
const hairBase = (p, g, front, side) => { const c = ell(p, V(0, 1.7, 0.002), V(0.083 + g, 0.108 + g, 0.098 + g)); const q = M(p); const line = Math.min(front - p[1] + Math.max(0, 0.06 - p[2]) * -3, 9); return smax(c, Math.max(line, (side - q[1]) - Math.max(0, -q[2]) * 0.6 - 0), 0.012); };
const HAIR = {
  short: (p) => sm(hairBase(p, 0.006, 1.748, 1.69), ell(p, V(0.012, 1.795, 0.052), V(0.06, 0.024, 0.052)), 0.03) + Math.sin(p[0] * 210 + p[2] * 60) * 0.0018,
  buzz: (p) => hairBase(p, -0.003, 1.75, 1.7),
  curly: (p) => sm(hairBase(p, 0.016, 1.752, 1.7), ell(p, V(0, 1.785, 0.01), V(0.088, 0.052, 0.09)), 0.03) + RW(p) * 0.007,
  quiff: (p) => SM([hairBase(p, 0.001, 1.75, 1.72), cone(p, V(0, 1.785, 0.085), V(0.01, 1.822, 0.0), 0.028, 0.026), cone(p, V(0.03, 1.785, 0.075), V(0.03, 1.81, -0.02), 0.026, 0.022), cone(p, V(-0.03, 1.785, 0.075), V(-0.03, 1.81, -0.02), 0.026, 0.022)], 0.026) + Math.sin(p[0] * 240) * 0.0018,
  long: (p) => SM([hairBase(p, 0.007, 1.75, 1.63), cone(p, V(0, 1.68, -0.08), V(0, 1.55, -0.085), 0.062, 0.04)], 0.04) + Math.sin(p[0] * 190) * 0.002,
  bun: (p) => SM([hairBase(p, 0.002, 1.752, 1.69), ell(p, V(0, 1.765, -0.112), V(0.034, 0.034, 0.034))], 0.02) + Math.sin(p[0] * 200 + p[1] * 50) * 0.0015
};
function mesh(f, lo, hi, h) { // surface nets
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k), g = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) g[id(i, j, k)] = f([lo[0] + (i + 0.5) * h, lo[1] + j * h, lo[2] + k * h]);
  const vi = new Int32Array(g.length).fill(-1), P = [], I = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let s = [0, 0, 0], c = 0; const v = (a, b, d) => g[id(i + a, j + b, k + d)];
    for (let ax = 0; ax < 3; ax++) for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { const a = [0, 0, 0]; a[(ax + 1) % 3] = u; a[(ax + 2) % 3] = w; const b = [...a]; b[ax] = 1; const A = v(...a), B = v(...b); if ((A < 0) === (B < 0)) continue; const t = A / (A - B); for (let q = 0; q < 3; q++) s[q] += a[q] + (b[q] - a[q]) * t; c++; }
    if (!c) continue; vi[id(i, j, k)] = P.length; P.push([lo[0] + (i + 0.5 + s[0] / c) * h, lo[1] + (j + s[1] / c) * h, lo[2] + (k + s[2] / c) * h]);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const A = g[id(i, j, k)] < 0; for (let ax = 0; ax < 3; ax++) { const d = [0, 0, 0]; d[ax] = 1; if (A === g[id(i + d[0], j + d[1], k + d[2])] < 0) continue; const u = [0, 0, 0], w = [0, 0, 0]; u[(ax + 1) % 3] = 1; w[(ax + 2) % 3] = 1; const q = [vi[id(i, j, k)], vi[id(i - u[0], j - u[1], k - u[2])], vi[id(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])], vi[id(i - w[0], j - w[1], k - w[2])]]; if (A) I.push(q[0], q[1], q[2], q[0], q[2], q[3]); else I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const e = 0.003, gr = (p) => [0, 1, 2].map((a) => { const b = [...p], c = [...p]; b[a] += e; c[a] -= e; return (f(b) - f(c)) / (2 * e); });
  for (let it = 0; it < 4; it++) for (const p of P) { const d = f(p), m = gr(p), l = dot(m, m); if (l < 0.05) continue; const s = Math.max(-h * 0.4, Math.min(h * 0.4, d / l)); for (let a = 0; a < 3; a++) p[a] -= m[a] * s; } // 가장자리를 또렷하게
  const N = P.map((p) => { const m = [0, 1, 2].map((a) => { const b = [...p], c = [...p]; b[a] += e; c[a] -= e; return f(b) - f(c); }), l = len(m) || 1; return m.map((x) => x / l); });
  return { P, N, I };
}
const segD = (p, [a, b]) => cone(p, a, b, 0, 0);
function skin(p, cand, k) { const c = cand.filter((b) => b < 4 || (b < 9 ? p[0] >= -0.01 : p[0] <= 0.01)), d = c.map((b) => segD(p, SEG[b])), m = Math.min(...d); let w = c.map((b, i) => [b, Math.exp(-(d[i] - m) / k)]).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, x) => a + x[1], 0); w = w.map(([b, x]) => [b, x / s]); while (w.length < 4) w.push([0, 0]); return w; }
const band = (y, l) => { let i = 0; while (i < l.length - 1 && y > l[i + 1][0]) i++; if (y <= l[0][0]) return [[l[0][1], 1], [0, 0], [0, 0], [0, 0]]; if (i === l.length - 1) return [[l[i][1], 1], [0, 0], [0, 0], [0, 0]]; const t = (y - l[i][0]) / (l[i + 1][0] - l[i][0]); return [[l[i][1], 1 - t], [l[i + 1][1], t], [0, 0], [0, 0]]; };
const shirtW = (p) => { const b = band(p[1], [[0.96, 0], [1.1, 1], [1.28, 2]]), q = M(p), t = Math.max(0, Math.min(1, (dot(sub(q, SH), AD) + 0.035) / 0.1)), r = Math.max(0, Math.min(1, (0.15 - cone(q, SH, EL, 0, 0)) / 0.07)), s = t * t * (3 - 2 * t) * r * r * (3 - 2 * r), u = p[0] > 0 ? 4 : 9; return [[u, s], [b[0][0], b[0][1] * (1 - s)], [b[1][0], b[1][1] * (1 - s)], [0, 0]]; };
const shortW = (p) => { const u = p[0] > 0 ? 6 : 11, t = Math.max(0, Math.min(1, (0.885 - p[1]) / 0.17)) * Math.min(1, 0.45 + Math.abs(p[0]) / 0.07), s = t * t * (3 - 2 * t); return [[u, s], [0, 1 - s], [0, 0], [0, 0]]; };
const box = { all: [V(-0.6, 0, -0.2), V(0.6, 1.9, 0.2)] };
const R = (h, hh) => [ // [부위 번호, 모양, 범위, 칸 크기, 뼈 무게]
  [0, head, [V(-0.1, 1.46, -0.12), V(0.1, 1.82, 0.15)], hh, (p) => band(p[1], [[1.5, 2], [1.58, 3]])],
  [0, arm, [V(-0.56, 0.98, -0.08), V(0.56, 1.42, 0.08)], h * 0.85, (p) => skin(p, [4, 5, 9, 10], 0.012)],
  [1, hand, [V(-0.62, 0.86, -0.06), V(0.62, 1.06, 0.09)], h * 0.62, (p) => [[p[0] > 0 ? 5 : 10, 1], [0, 0], [0, 0], [0, 0]]],
  [0, leg, [V(-0.22, 0.38, -0.12), V(0.22, 0.74, 0.12)], h, (p) => skin(p, [6, 7, 11, 12], 0.022)],
  [2, shirt, [V(-0.42, 0.88, -0.17), V(0.42, 1.56, 0.17)], h, shirtW], [6, collar, [V(-0.1, 1.42, -0.1), V(0.1, 1.55, 0.1)], h * 0.6, (p) => band(p[1], [[1.5, 2], [1.7, 3]])],
  [3, shorts, [V(-0.27, 0.54, -0.16), V(0.27, 1.02, 0.16)], h, shortW],
  [4, sock, [V(-0.2, 0.04, -0.12), V(0.2, 0.48, 0.1)], h * 0.85, (p) => skin(p, [7, 8, 12, 13], 0.012)], [6, cuff, [V(-0.2, 0.4, -0.1), V(0.2, 0.48, 0.1)], h * 0.62, (p) => [[p[0] > 0 ? 7 : 12, 1], [0, 0], [0, 0], [0, 0]]],
  [5, boot, [V(-0.2, 0, -0.12), V(0.2, 0.17, 0.2)], h * 0.7, (p) => skin(p, [7, 8, 12, 13], 0.012)], [7, sole, [V(-0.2, -0.02, -0.14), V(0.2, 0.05, 0.2)], h * 0.6, (p) => [[p[0] > 0 ? 8 : 13, 1], [0, 0], [0, 0], [0, 0]]]
];
function pack(file, parts, joints) { // [정점 수, 색인 수, 뼈 수] 위치·법선·부위·뼈·무게·색인
  let nv = 0, ni = 0; const P = [], N = [], T = [], B = [], W = [], I = [];
  for (const [id, m, w] of parts) { m.P.forEach((p0, i) => { const p = [...p0]; if (id === 0 && p[1] > 1.46) p[1] -= 0.032 * Math.min(1, (p[1] - 1.46) / 0.1); P.push(...p.map((x) => Math.round(x * 16000))); N.push(...m.N[i].map((x) => Math.round(x * 127)), 0); T.push(id); const q = w ? w(p0) : []; for (let k = 0; k < 4; k++) { B.push(q[k] ? q[k][0] : 0); W.push(q[k] ? Math.round(q[k][1] * 255) : 0); } }); for (const i of m.I) I.push(i + nv); nv += m.P.length; ni += m.I.length; }
  while (P.length % 2) P.push(0); while (T.length % 4) T.push(0);
  const b = [new Uint32Array([nv, ni, joints ? J.length : 0, P.length, T.length]), new Float32Array(joints ? J.flatMap((j) => [j[1], ...j[2]]) : []), new Int16Array(P), new Int8Array(N), new Uint8Array(T), new Uint8Array(B), new Uint8Array(W), new Uint16Array(I)].map((a) => Buffer.from(a.buffer));
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'fc', file), Buffer.concat(b)); console.log(file, nv, '점', ni / 3, '면');
}
const bld = (h, hh) => R(h, hh).map(([id, f, b, s, w]) => [id, mesh(f, b[0], b[1], s), w]);
pack('body.bin', bld(0.032, 0.0125), true); pack('body_low.bin', bld(0.043, 0.0185), true);
const hb = [V(-0.13, 1.5, -0.17), V(0.13, 1.87, 0.14)]; for (const k in HAIR) { pack(`hair_${k}.bin`, [[8, mesh(HAIR[k], hb[0], hb[1], 0.0095)]]); pack(`hair_${k}_low.bin`, [[8, mesh(HAIR[k], hb[0], hb[1], 0.0165)]]); }
