// 가디언 소서러 모델: 뒤틀린 나무 지팡이를 든 수염 난 마법사. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 지팡이는 왼손(+x), 마법은 오른손(-x)으로 써요. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
import { Bag, pack } from './captain.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.78, 0], Torso: ['Hip', 0, 0.88, 0], Head: ['Torso', 0, 1.33, 0.02], Cape: ['Torso', 0, 1.3, -0.15], Cloth: ['Hip', 0, 0.86, 0.19], Skirt_L: ['Hip', 0.1, 0.86, 0], Skirt_R: ['Hip', -0.1, 0.86, 0],
  Arm_L: ['Torso', 0.35, 1.23, 0], Fore_L: ['Arm_L', 0.47, 0.98, 0], Staff: ['Fore_L', 0.5, 0.7, 0.03], Arm_R: ['Torso', -0.35, 1.23, 0], Fore_R: ['Arm_R', -0.47, 0.98, 0], Hand_R: ['Fore_R', -0.49, 0.76, 0.01],
  Thigh_L: ['Hip', 0.14, 0.74, 0], Shin_L: ['Thigh_L', 0.18, 0.43, 0.02], Thigh_R: ['Hip', -0.14, 0.74, 0], Shin_R: ['Thigh_R', -0.18, 0.43, 0.02]
};
const NAMES = Object.keys(JOINT);
const C = { teal: 0x1f6f74, deep: 0x124a52, dark: 0x0c3239, purple: 0x5b3488, plum: 0x3a1f5e, wine: 0x7a2f6e, gold: 0xe9ab3c, pale: 0xffdf8a, sky: 0x4fc3e8, ice: 0x8ff2ff, skin: 0xf0b088, blush: 0xd98a62, hair: 0x35343f, hairD: 0x24232c, grey: 0x9a9aa8, leather: 0x7a4c2c, bark: 0x5a3822, wood: 0xa07c56, woodD: 0x7a5a3c, trouser: 0x2c2c3c, white: 0xf3f7fc, ink: 0x0d1424 };

const shape = (THREE, l, depth, bevel = 0.012) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(l.map((v) => new THREE.Vector2(...v))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1, steps: 1 }); g.translate(0, 0, -depth / 2); return g; };
// 굽은 관: 점들을 잇고 굵기는 rad(0~1)로 정해요
function pipe(THREE, pts, rad, N = 14, S = 7) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, N, 1, S, false), p = g.attributes.position; for (let i = 0; i <= N; i++) { const o = c.getPointAt(i / N), r = rad(i / N); for (let k = 0; k <= S; k++) { const j = i * (S + 1) + k; p.setXYZ(j, o.x + (p.getX(j) - o.x) * r, o.y + (p.getY(j) - o.y) * r, o.z + (p.getZ(j) - o.z) * r); } } g.computeVertexNormals(); return g;
}
// 천: at(u, v)로 모양을, U와 V로 칸을 정해요. 칸마다 색을 고를 수 있게 [모양, 칠하기]를 돌려줘요. thick만큼 떨어진 안쪽 면도 같이 만들어요
function cloth(THREE, B, at, U, V, paint, inner, thick = 0.012, opt = {}) {
  for (const back of [0, 1]) { const p = [], cell = []; for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < U.length; i++) { const q = [[U[i], V[j]], [U[i + 1], V[j]], [U[i + 1], V[j + 1]], [U[i], V[j + 1]]].map(([u, v]) => at(u, v, back ? thick : 0)); for (const k of back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) p.push(...q[k]); const c = back && inner != null ? inner : paint((U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2); cell.push(c, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); B.put(g, 0, undefined, undefined, undefined, { line: 0, tone: (_, t) => cell[t], ...opt }); }
}
const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), rim = (e, n) => [-1, ...steps(-1 + e, 1 - e, n), 1];
const RUNE = [[[0, 0.5, 0, -0.5], [0, 0.35, 0.3, 0.1], [0, 0, 0.3, -0.25]], [[-0.25, -0.5, -0.25, 0.5], [-0.25, 0.5, 0.25, 0], [0.25, 0, 0.25, -0.5]], [[0, 0.5, 0.3, 0], [0.3, 0, 0, -0.5], [0, -0.5, -0.3, 0], [-0.3, 0, 0, 0.5]], [[-0.3, 0.5, 0.3, 0.2], [0.3, 0.2, -0.3, -0.1], [-0.3, -0.1, 0.3, -0.5]]];
function rune(THREE, B, k, at, s, rot, col, o = {}) { // 룬 문자 하나. 짧은 막대 몇 개로 그려요
  const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(s, s, s)), b = new THREE.BoxGeometry(1, 1, 1); if (o.m) M.premultiply(o.m);
  for (const [x, y, x2, y2] of RUNE[k % 4]) B.put(b, col, [(x + x2) / 2, (y + y2) / 2, 0], [0.12, Math.hypot(x2 - x, y2 - y) + 0.08, 0.12], [0, 0, Math.atan2(y2 - y, x2 - x) - Math.PI / 2], { line: 0, glow: 0.45, ...o, m: M });
}

// ----- 지팡이: 위(+y)는 갈라진 나무와 푸른 구슬, 아래는 얼음 날. 손으로 잡는 곳이 원점 -----
function staff(THREE, B, m) {
  const o = { m }, wood = (pts, rad, col = C.wood) => B.put(pipe(THREE, pts, rad), col, undefined, undefined, undefined, { ...o, line: 0.009, tone: (v) => (Math.sin(v.y * 34 + v.x * 60) > 0.35 ? C.woodD : col) });
  wood([[0.012, -0.4, 0], [-0.014, -0.2, 0.01], [0.012, 0, -0.008], [-0.012, 0.2, 0.01], [0.008, 0.37, 0]], (t) => 0.026 + t * 0.012);
  for (const [a, r] of [[0, 0.02], [Math.PI, 0.017]]) wood(steps(0, 1, 9).map((t) => { const w = a + t * 9; return [Math.cos(w) * 0.031, -0.33 + t * 0.7, Math.sin(w) * 0.031]; }), () => r * 0.75, 0xb8946a); // 감아 오르는 줄기
  wood([[0, 0.34, 0], [-0.085, 0.44, 0.02], [-0.115, 0.56, 0], [-0.05, 0.68, -0.01], [-0.02, 0.79, 0]], (t) => 0.04 * (1 - t * 0.85)); wood([[0, 0.34, 0], [0.08, 0.42, -0.02], [0.12, 0.53, 0], [0.095, 0.64, 0.01], [0.13, 0.72, 0]], (t) => 0.038 * (1 - t * 0.85)); wood([[0, 0.36, 0], [0.01, 0.43, -0.07], [0, 0.52, -0.085], [0.02, 0.6, -0.05]], (t) => 0.028 * (1 - t * 0.85));
  B.put(new THREE.IcosahedronGeometry(1, 2), C.ice, [0.002, 0.545, 0.01], [0.068, 0.068, 0.068], undefined, { ...o, line: 0.004, glow: 1 }); B.put(new THREE.IcosahedronGeometry(1, 1), 0xffffff, [0.012, 0.56, 0.055], [0.026, 0.026, 0.02], undefined, { ...o, line: 0, glow: 1 });
  B.put(new THREE.TorusGeometry(0.032, 0.012, 6, 12), C.gold, [0.01, -0.37, 0], undefined, [Math.PI / 2, 0, 0], { ...o, line: 0.005 });
  B.put(new THREE.ConeGeometry(1, 1, 5, 1).rotateX(Math.PI), 0x6fdcff, [0.012, -0.61, 0], [0.036, 0.48, 0.022], undefined, { ...o, line: 0.007, glow: 0.85, tone: (v) => (v.y < 0 ? 0xf0feff : 0x6fdcff) }); B.put(new THREE.OctahedronGeometry(1), 0xb8f6ff, [-0.02, -0.42, 0.01], [0.026, 0.07, 0.02], [0, 0, 0.35], { ...o, line: 0.004, glow: 0.8 });
}
// ----- 손 앞에 떠 있는 금빛 마법진. 앞 = -z -----
function circle(THREE, B, at) {
  const m = new THREE.Matrix4().makeTranslation(...at), o = { m, line: 0, glow: 1 }, ring = (r, w, c) => B.put(new THREE.TorusGeometry(r, w, 4, 40), c, undefined, [1, 1, 0.6], undefined, o), b = new THREE.BoxGeometry(1, 1, 1);
  ring(0.27, 0.0075, C.gold); ring(0.222, 0.005, C.pale); ring(0.125, 0.005, C.ice); ring(0.06, 0.006, C.ice);
  for (const s of [0, Math.PI]) for (let i = 0; i < 3; i++) { const a = s + Math.PI / 2 + i * 2.0944, c = a + 2.0944, x = Math.cos(a) * 0.222, y = Math.sin(a) * 0.222, x2 = Math.cos(c) * 0.222, y2 = Math.sin(c) * 0.222; B.put(b, C.pale, [(x + x2) / 2, (y + y2) / 2, 0], [0.007, Math.hypot(x2 - x, y2 - y), 0.007], [0, 0, Math.atan2(y2 - y, x2 - x) - Math.PI / 2], o); }
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; rune(THREE, B, i, [Math.cos(a) * 0.246, Math.sin(a) * 0.246, 0], 0.03, [0, 0, a - Math.PI / 2], C.gold, o); }
}

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 14, 9), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1, !!o.open), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head, face = { glow: 0.13 };
  // 몸통: 청록 튜닉, 금빛 깃 선, 가슴에서 빛나는 푸른 무늬
  T.put(ball, C.teal, [0, 1.15, 0], [0.33, 0.2, 0.2]); T.put(ball, C.deep, [0, 1.0, 0], [0.24, 0.2, 0.17]); T.put(ball, C.teal, [0, 1.13, 0.07], [0.225, 0.15, 0.145]); T.put(ball, C.deep, [0, 0.99, 0.045], [0.19, 0.14, 0.135], undefined, { line: 0 });
  { const n = { line: 0, glow: 0.95 }, bar = (x, y, x2, y2, w = 0.017, c = C.ice) => { const z = (a, b) => 0.226 - a * a * 1.7 - Math.max(0, 1.06 - b) * 0.24, d = new THREE.Vector3(x2 - x, y2 - y, z(x2, y2) - z(x, y)); tube(T, [x, y, z(x, y)], [x2, y2, z(x2, y2)], w * 0.6, w * 0.6, c, n, 5); return d; };
    bar(0, 1.13, 0, 0.945, 0.03); for (const s of [1, -1]) { bar(0, 1.03, s * 0.055, 1.12, 0.02); bar(s * 0.055, 1.12, s * 0.1, 1.14, 0.016); bar(0, 0.985, s * 0.05, 1.03, 0.016); bar(s * 0.05, 1.03, s * 0.09, 1.02, 0.013); bar(0, 0.96, s * 0.04, 0.935, 0.014); for (const [w, c] of [[0.022, C.gold]]) { bar(s * 0.125, 1.2, s * 0.14, 1.08, w, c); bar(s * 0.14, 1.08, s * 0.085, 1.0, w, c); bar(s * 0.085, 1.0, s * 0.095, 0.93, w, c); } } }
  // 어깨 위로 넓게 덮은 보라색 깃 망토: 금빛 테두리와 룬, 둥근 단추
  for (const s of [1, -1]) {
    const at = (u, v, t) => { const a = s * (0.3 + (u + 1) / 2 * 2.3), r = 0.13 + v * (0.265 + 0.035 * Math.cos(a)), dy = v * v * 0.1; return [Math.sin(a) * (r - t) * 1.12, 1.355 - dy - v * 0.035 - t, Math.cos(a) * (r - t) * 0.72 + 0.01]; }, U = s < 0 ? rim(0.1, 8) : rim(0.1, 8).map((x) => -x);
    cloth(THREE, T, at, U, [0, 0.45, 0.86, 1], (u, v) => (v > 0.86 || Math.abs(u) > 0.9 ? C.gold : C.purple), C.plum, 0.018);
    for (let i = 0; i < 4; i++) { const u = -0.5 + i * 0.4, p = at(u, 0.62, -0.012), a = s * (0.3 + (u + 1) / 2 * 2.3); rune(THREE, T, i + (s > 0 ? 1 : 0), p, 0.075, [-1.15, a, 0, 'YXZ'], C.pale); }
    T.put(new THREE.CylinderGeometry(1, 1, 1, 12), C.gold, [s * 0.135, 1.235, 0.235], [0.05, 0.022, 0.05], [Math.PI / 2 - 0.25, 0, -s * 0.3], { line: 0.008 }); T.put(new THREE.CylinderGeometry(1, 1, 1, 12), 0xc79be0, [s * 0.137, 1.238, 0.246], [0.034, 0.02, 0.034], [Math.PI / 2 - 0.25, 0, -s * 0.3], { line: 0 }); T.put(box, C.plum, [s * 0.137, 1.239, 0.257], [0.01, 0.036, 0.008], [0, 0, s * 0.5], { line: 0 });
  }
  // 높게 세운 깃: 앞은 열려 있고, 앞쪽 끝이 뾰족해요
  { const at = (u, v, t) => { const a = Math.PI + u * 2.42, k = Math.abs(u), top = 0.215 + k ** 5 * 0.075 - (1 - k) * 0.015, r = 0.15 + v * (0.135 + k ** 4 * 0.035) - t; return [Math.sin(a) * r * 1.12, 1.33 + v * top, Math.cos(a) * r * 0.98 - 0.012 + k ** 6 * v * 0.02]; }; cloth(THREE, T, at, rim(0.06, 14), [0, 0.4, 0.86, 1], (u, v) => (v > 0.86 || Math.abs(u) > 0.94 ? C.gold : C.purple), null, 0.016);
    cloth(THREE, T, (u, v, t) => { const p = at(u * 0.93, v * 0.85, 0.02 + t * 0.1); return p; }, steps(1, -1, 12), [0, 1], () => C.wine, C.wine, 0.002); }
  tube(T, [0, 1.25, 0], [0, 1.37, 0.02], 0.11, 0.095, C.skin, face);
  // 목걸이: 금줄과 둥근 하늘색 보석
  for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.1, x = Math.sin(a) * 0.125; T.put(low, C.gold, [x, 1.295 - Math.cos(a) * 0.1 + 0.02, 0.232 - x * x * 3], [0.014, 0.014, 0.012], undefined, { line: 0.004 }); }
  T.put(new THREE.CylinderGeometry(1, 1, 1, 16), C.gold, [0, 1.185, 0.238], [0.057, 0.026, 0.057], [Math.PI / 2 - 0.1, 0, 0], { line: 0.009 }); T.put(ball, C.ice, [0, 1.186, 0.253], [0.034, 0.034, 0.02], undefined, { line: 0.004, glow: 0.95 }); for (const s of [1, -1]) T.put(low, C.gold, [s * 0.062, 1.19, 0.232], [0.02, 0.014, 0.012], [0, 0, s * 0.4], { line: 0.004 });
  // 보라색 허리띠, 가죽 띠, 마름모 버클
  H.put(ball, C.deep, [0, 0.82, 0], [0.235, 0.12, 0.175]); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.purple, [0, 0.895, 0], [0.25, 0.115, 0.185]); for (const y of [0.945, 0.845]) H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.plum, [0, y, 0], [0.256, 0.018, 0.191], undefined, { line: 0.006 }); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.leather, [0, 0.893, 0], [0.258, 0.042, 0.193], undefined, { line: 0.007 });
  for (const s of [1, -1]) { H.put(box, C.gold, [s * 0.135, 0.893, 0.17], [0.05, 0.062, 0.02], [0, s * 0.62, 0], { line: 0.007 }); H.put(box, C.bark, [s * 0.136, 0.893, 0.176], [0.028, 0.036, 0.02], [0, s * 0.62, 0], { line: 0 }); }
  for (const [k, c, z, g] of [[0.082, C.gold, 0.2, 0.05], [0.056, C.purple, 0.217, 0], [0.032, C.pale, 0.228, 0.3], [0.016, C.wine, 0.238, 0]]) H.put(box, c, [0, 0.895, z], [k * 1.42, k * 1.42, 0.022], [0, 0, Math.PI / 4], { line: k > 0.07 ? 0.01 : 0, glow: g });
  { // 앞자락: 보라색 천, 금빛 톱니 테두리와 빛나는 룬
    const L = P.Cloth, f = (k) => [[-0.085, 0.02], [0.085, 0.02], [0.125, -0.3], [0.075, -0.36], [0.055, -0.33], [0, -0.45], [-0.055, -0.33], [-0.075, -0.36], [-0.125, -0.3]].map(([x, y]) => [x * k, (y + 0.17) * k - 0.17]).reverse(), at = [0, 0.86, 0.215], r = [-0.1, 0, 0];
    L.put(shape(THREE, f(1), 0.014, 0.006), C.gold, at, undefined, r, { line: 0.011, glow: 0.08 }); L.put(shape(THREE, f(0.8), 0.014, 0.004), C.purple, [0, 0.86, 0.224], undefined, r, { line: 0 }); L.put(new THREE.TorusGeometry(0.034, 0.009, 5, 14, 5), C.ice, [0, 0.655, 0.256], undefined, [-0.1, 0, 0.9], { line: 0, glow: 0.9 }); L.put(box, C.ice, [0.012, 0.605, 0.262], [0.012, 0.05, 0.01], [-0.1, 0, 0.3], { line: 0, glow: 0.9 }); for (const s of [1, -1]) { L.put(box, C.pale, [s * 0.05, 0.765, 0.247], [0.008, 0.08, 0.008], [-0.1, 0, s * 0.2], { line: 0, glow: 0.3 }); L.put(box, C.pale, [s * 0.036, 0.55, 0.268], [0.008, 0.06, 0.008], [-0.1, 0, -s * 0.6], { line: 0, glow: 0.3 }); }
  }
  for (const s of [1, -1]) { // 튜닉 자락: 앞뒤가 트여서 다리를 따라 움직여요
    const S = P[s > 0 ? 'Skirt_L' : 'Skirt_R'], at = (u, v, t) => { const a = s * (0.2 + (u + 1) / 2 * 2.86), k = 1 - Math.max(0, u - 0.4) * 0.3, r = 0.215 + v * 0.145 * k - t, d = Math.abs(u) ** 4 * v * 0.05; return [Math.sin(a) * r * 1.12, 0.87 - v * 0.345 - d, Math.cos(a) * r * 0.92 + 0.005]; }, U = s < 0 ? rim(0.09, 9) : rim(0.09, 9).map((x) => -x);
    cloth(THREE, S, at, U, [0, 0.5, 0.8, 0.9, 1], (u, v) => (v > 0.9 || Math.abs(u) > 0.91 ? C.sky : v > 0.8 ? 0x1c4f86 : C.teal), C.dark, 0.016);
    for (const u of [-0.45, 0.25]) { const a = s * (0.2 + (u + 1) / 2 * 2.86), p = at(u, 0.6, -0.008); S.put(box, C.sky, p, [0.012, 0.11, 0.008], [-0.38, a, 0.45, 'YXZ'], { line: 0, glow: 0.35 }); S.put(box, C.sky, at(u + 0.07, 0.66, -0.008), [0.01, 0.07, 0.008], [-0.38, a, -0.5, 'YXZ'], { line: 0, glow: 0.35 }); }
  }
  for (let i = 0; i < 2; i++) { const w = i ? 0.34 : 0.26; P.Skirt_L.put(pipe(THREE, [[0.23, 0.88, 0.06], [0.33, 0.84, 0.05 - i * 0.08], [0.41, 0.76 - i * 0.05, -i * 0.08], [0.38 + i * 0.09, 0.88 - w, 0.02 - i * 0.14]], (t) => 0.03 + t * 0.022, 8, 6), 0, undefined, [1, 1, 0.8], undefined, { line: 0.007, tone: (v) => (v.x + v.y > 1.2 ? 0xe07a3a : C.wine) }); } // 바람에 날리는 허리끈
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 넉넉한 청록 소매와 보라색 팔 보호대
    A.put(ball, C.teal, q(0.36, 1.235, 0), [0.15, 0.135, 0.145]); A.put(ball, C.teal, q(0.405, 1.13, 0.005), [0.122, 0.14, 0.125], [0, 0, s * 0.35]); tube(A, q(0.42, 1.1, 0), q(0.472, 0.96, 0), 0.115, 0.104, C.teal); for (const [y, r] of [[1.13, 0.5], [1.03, 0.4]]) A.put(new THREE.TorusGeometry(0.112, 0.01, 5, 14), C.deep, q(0.42 + (1.13 - y) * 0.4, y, 0), undefined, [Math.PI / 2, s * r, 0], { line: 0 });
    F.put(ball, C.teal, q(0.472, 0.965, 0), [0.108, 0.09, 0.108]); tube(F, q(0.488, 0.79, 0.01), q(0.474, 0.93, 0), 0.077, 0.108, C.purple); for (const y of [0.925, 0.795]) tube(F, q(0.488 - (y - 0.79) * 0.1, y - 0.015, 0.005), q(0.486 - (y - 0.79) * 0.1, y + 0.015, 0.005), y > 0.85 ? 0.115 : 0.088, y > 0.85 ? 0.117 : 0.092, C.gold, { line: 0.007 });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; rune(THREE, F, i, [s * 0.48 + Math.sin(a) * 0.102, 0.86, 0.005 + Math.cos(a) * 0.102], 0.075, [0.18, a, 0], C.pale); }
    if (s > 0) { F.put(ball, C.skin, q(0.5, 0.715, 0.02), [0.082, 0.085, 0.09], undefined, face); for (let i = 0; i < 4; i++) F.put(low, C.skin, q(0.55, 0.755 - i * 0.034, 0.075), [0.04, 0.024, 0.045], [0, -0.5, 0], { line: 0.006, glow: 0.13 }); F.put(low, C.skin, q(0.44, 0.75, 0.075), [0.028, 0.05, 0.032], [0.5, 0, 0.5], { line: 0.006, glow: 0.13 }); }
    else { const W = P.Hand_R; W.put(ball, C.skin, [-0.49, 0.7, 0.01], [0.078, 0.082, 0.046], undefined, face); W.put(ball, C.blush, [-0.49, 0.695, -0.022], [0.05, 0.05, 0.022], undefined, { line: 0, glow: 0.15 }); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.043, a = (i - 1.5) * 0.2; tube(W, [-0.49 + x, 0.65, 0.01], [-0.49 + x + Math.sin(a) * 0.085, 0.65 - Math.cos(a) * 0.078, 0.004], 0.024, 0.021, C.skin, { line: 0.006, glow: 0.13 }, 7); W.put(low, C.skin, [-0.49 + x + Math.sin(a) * 0.095, 0.65 - Math.cos(a) * 0.088, -0.006], [0.0225, 0.03, 0.0225], [0, 0, a], { line: 0.006, glow: 0.13 }); } tube(W, [-0.43, 0.715, -0.005], [-0.372, 0.665, -0.02], 0.027, 0.023, C.skin, { line: 0.006, glow: 0.13 }, 7); W.put(low, C.skin, [-0.368, 0.66, -0.021], [0.025, 0.025, 0.024], undefined, { line: 0.006, glow: 0.13 }); }
    // 통 넓은 바지, 청록 천을 감은 종아리, 뾰족한 가죽 신
    tube(U, q(0.145, 0.77, 0), q(0.18, 0.47, 0.01), 0.135, 0.135, C.trouser); L.put(ball, C.trouser, q(0.18, 0.43, 0.015), [0.14, 0.115, 0.14]); L.put(ball, C.trouser, q(0.183, 0.35, 0.01), [0.128, 0.08, 0.128], undefined, { line: 0.009 }); tube(L, q(0.184, 0.285, 0), q(0.184, 0.315, 0), 0.105, 0.112, C.plum, { line: 0.006 });
    tube(L, q(0.19, 0.11, 0), q(0.184, 0.29, 0), 0.075, 0.096, C.deep); for (const [y, r] of [[0.255, 0.35], [0.215, -0.35], [0.175, 0.35], [0.14, -0.3]]) L.put(new THREE.TorusGeometry(0.075 + (y - 0.11) * 0.118, 0.013, 5, 14), 0x3fa9b4, q(0.187, y, 0), undefined, [Math.PI / 2, r, 0], { line: 0.004 });
    L.put(ball, C.leather, q(0.195, 0.08, 0.035), [0.098, 0.08, 0.125]); L.put(pipe(THREE, [q(0.196, 0.075, 0.08), q(0.2, 0.06, 0.18), q(0.202, 0.065, 0.25), q(0.202, 0.105, 0.29)], (t) => 0.08 * (1 - t * 0.86), 8, 8), C.leather, undefined, undefined, undefined, { line: 0.009 }); tube(L, q(0.192, 0.115, 0.01), q(0.19, 0.145, 0.005), 0.1, 0.104, C.wine, { line: 0.006 }); L.put(box, C.bark, q(0.197, 0.012, 0.055), [0.165, 0.026, 0.27], undefined, { line: 0.004 });
  }
  // 머리: 각진 얼굴, 빛나는 눈, 찌푸린 눈썹
  M.put(ball, C.skin, [0, 1.545, 0.01], [0.202, 0.225, 0.198], undefined, face); M.put(ball, C.skin, [0, 1.44, 0.045], [0.15, 0.1, 0.142], undefined, face); M.put(low, 0xe6a078, [0, 1.507, 0.212], [0.023, 0.047, 0.032], [-0.1, 0, 0], { line: 0.005, glow: 0.14 });
  for (const s of [1, -1]) {
    M.put(low, C.skin, [s * 0.207, 1.52, 0], [0.034, 0.055, 0.04], undefined, { ...face, line: 0.007 }); M.put(low, 0x9ff4ff, [s * 0.082, 1.55, 0.184], [0.054, 0.026, 0.024], [0, s * 0.36, s * 0.24], { line: 0.009, glow: 1 }); M.put(low, 0xffffff, [s * 0.078, 1.55, 0.2], [0.032, 0.014, 0.015], [0, s * 0.34, s * 0.24], { line: 0, glow: 1 });
    M.put(box, C.hairD, [s * 0.086, 1.6, 0.197], [0.125, 0.034, 0.032], [0, s * 0.38, s * 0.36], { line: 0.007 }); M.put(box, C.blush, [s * 0.017, 1.618, 0.203], [0.006, 0.03, 0.008], [0, 0, s * 0.15], { line: 0 }); M.put(box, C.blush, [s * 0.055, 1.658, 0.182], [0.09, 0.006, 0.01], [-0.3, s * 0.25, s * 0.08], { line: 0 }); M.put(low, C.skin, [s * 0.118, 1.495, 0.145], [0.055, 0.028, 0.045], [0, s * 0.5, -s * 0.3], { line: 0, glow: 0.18 });
  }
  { // 머리카락과 수염 다발: 아래는 도톰하고 끝은 뾰족해요
    const lock = (h, w, bend) => { const g = new THREE.SphereGeometry(1, 7, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), v = (y + 1) / 2, k = 1 - v * v * 0.62; p.setXYZ(i, p.getX(i) * w * k + bend * v * v, y * h / 2 + h / 2, p.getZ(i) * w * k); } g.computeVertexNormals(); return g; };
    M.put(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), C.hairD, [0, 1.58, -0.025], [0.222, 0.215, 0.213], [-0.6, 0, 0], { line: 0.01 });
    const row = [[-0.15, 1.65, 5, 0.13, 0.15, -1.25], [-0.09, 1.71, 6, 0.14, 0.17, -1.05], [-0.02, 1.74, 6, 0.15, 0.19, -0.85], [0.05, 1.755, 7, 0.16, 0.2, -0.68], [0.115, 1.735, 7, 0.155, 0.19, -0.5]]; let i = 0;
    for (const [z, y, n, w, h, tilt] of row) for (let k = 0; k < n; k++) { const u = k / (n - 1) * 2 - 1; M.put(lock(h * (1.08 - Math.abs(u) * 0.3 + (i % 2) * 0.14), Math.abs(u) > 0.9 ? 0.036 : 0.044, 0.05), Math.abs(u) > 0.9 ? C.grey : [C.hair, 0x41404d, 0x2c2b35][i % 3], [u * w - 0.01, y - u * u * 0.06 - 0.03, z], undefined, [tilt, 0, -u * 0.42 - 0.14], { line: 0.007 }); i++; }
    M.put(lock(0.12, 0.022, 0.05), C.hair, [0.03, 1.765, 0.165], undefined, [2.3, 0, 0.35], { line: 0.006 }); // 이마로 흘러내린 한 가닥
    for (const s of [1, -1]) { for (let k = 0; k < 6; k++) M.put(lock(0.14, 0.028, 0), k % 2 ? 0xb9b9c6 : C.grey, [s * (0.192 - (k % 3) * 0.002), 1.655 - (k % 3) * 0.05, (k < 3 ? 0.1 : 0) - (k % 3) * 0.012], undefined, [-1.15 - (k % 3) * 0.12, 0, s * 0.04], { line: 0.005 }); M.put(box, C.grey, [s * 0.196, 1.525, 0.07], [0.026, 0.11, 0.055], [0, 0, -s * 0.04], { line: 0.006 }); M.put(box, C.hair, [s * 0.183, 1.45, 0.085], [0.036, 0.1, 0.065], [0, 0, -s * 0.22], { line: 0.006 }); }
    M.put(ball, C.hair, [0, 1.41, 0.075], [0.142, 0.085, 0.125], undefined, { line: 0.01 }); // 턱수염
    for (const [x, y, z, h, r, c] of [[0, 1.4, 0.165, 0.19, 0, C.hair], [0.045, 1.41, 0.16, 0.165, 0.1, 0x41404d], [-0.045, 1.41, 0.16, 0.165, -0.1, 0x41404d], [0.09, 1.42, 0.135, 0.14, 0.2, C.hair], [-0.09, 1.42, 0.135, 0.14, -0.2, C.hair], [0.128, 1.44, 0.1, 0.12, 0.28, 0x41404d], [-0.128, 1.44, 0.1, 0.12, -0.28, 0x41404d], [0.024, 1.39, 0.18, 0.14, 0.05, 0x6b6a77], [-0.026, 1.39, 0.18, 0.14, -0.07, 0x55545f]]) M.put(lock(h, 0.042, 0), c, [x, y, z], undefined, [Math.PI - 0.12, 0, r], { line: 0.007 });
    M.put(low, 0x5a2420, [0, 1.434, 0.19], [0.058, 0.024, 0.016], undefined, { line: 0.006 }); M.put(low, C.white, [0, 1.436, 0.198], [0.047, 0.015, 0.012], undefined, { line: 0 }); for (const s of [1, -1]) M.put(lock(0.13, 0.03, 0), C.hair, [s * 0.006, 1.472, 0.203], undefined, [0.2, 0, -s * 2.05], { line: 0.007 }); // 콧수염과 악문 이
  }
  { // 망토: 보라색, 금빛 테두리와 룬. 안쪽은 어두워요
    const at = (u, v, t) => { const w = 0.27 + v * 0.26, L = v > 0.99 ? Math.cos(u * 9) * 0.035 - Math.abs(u) ** 3 * 0.07 : 0; return [u * w, 1.33 - v * 0.98 + L - (1 - u * u) * 0.03 * v, -0.15 - v * 0.19 - (1 - u * u) * 0.06 + Math.sin(u * 9.5) * 0.032 * v + Math.abs(u) ** 3 * 0.09 + t]; };
    cloth(THREE, P.Cape, at, rim(0.1, 12), [...steps(0, 0.9, 7), 1], (u, v) => (v > 0.9 || Math.abs(u) > 0.9 ? C.gold : v > 0.62 ? 0x55307f : C.purple), 0x331a55, 0.014); let k = 0; for (const u of [-0.7, -0.35, 0, 0.35, 0.7]) { const p = at(u, 0.8, -0.012); rune(THREE, P.Cape, k++, p, 0.1, [0.19, Math.PI, 0], C.gold); } for (const s of [1, -1]) for (const v of [0.3, 0.5]) { const p = at(s * 0.76, v, -0.012); rune(THREE, P.Cape, k++, p, 0.075, [0.19, Math.PI, 0], C.gold); }
  }
  staff(THREE, P.Staff, new THREE.Matrix4().makeTranslation(...JOINT.Staff.slice(1))); circle(THREE, P.Hand_R, [-0.49, 0.67, -0.12]); return P;
}

function skin(THREE) { // 눈, 가슴 무늬, 구슬, 마법진은 스스로 빛나요
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;'); };
  m.customProgramCacheKey = () => 'captain'; return m;
}
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE);
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.8, 16, idle), run: clip(THREE, 'run', 0.72, 16, run), strike };
}

// ----- 동작 -----
// Staff와 Hand_R은 몸통 기준으로 적어요. 팔 각도는 알아서 빼 줘요. 치맛자락은 허벅지를 반쯤 따라가요
const BASE = { Torso: [0.04, 0.16, 0], Head: [-0.02, -0.14, 0], Cape: [0.06, 0, 0], Cloth: [0, 0, 0], Arm_L: [-0.32, 0, 0.62], Fore_L: [-0.75, 0, 0.12], Staff: [0.12, 0, -0.2], Arm_R: [-0.6, 0, -0.62], Fore_R: [-0.95, 0, -0.1], Hand_R: [-2.95, 0.1, 0], Thigh_L: [-0.1, 0, 0.15], Thigh_R: [0.06, 0, -0.15], Shin_L: [0.12, 0, -0.1], Shin_R: [0.1, 0, 0.1] };
const pose = (o) => { const p = { ...BASE, ...o }; for (const e of ['L', 'R']) { const t = p['Thigh_' + e]; p['Skirt_' + e] = [t[0] * 0.6, 0, t[2] * 0.7]; } return p; };
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.007, Torso: [0.04 + s * 0.018, 0.16, 0], Head: [-0.02 - s * 0.012, -0.14 + c * 0.05, 0], Cape: [0.1 + c * 0.07, 0, s * 0.03], Cloth: [c * 0.03, 0, 0], Arm_L: [-0.32 + c * 0.03, 0, 0.62], Arm_R: [-0.6 + s * 0.05, 0, -0.62 + c * 0.03], Hand_R: [-2.95 + c * 0.05, 0.1, s * 0.1] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.045, Hip: [0.04, s * 0.1, s * 0.03], Torso: [0.2, -s * 0.14, -s * 0.03], Head: [-0.15, s * 0.07, 0], Cape: [0.34 + Math.sin(a * 2) * 0.12, 0, s * 0.06], Cloth: [-0.2 - Math.abs(s) * 0.4, 0, 0], Arm_L: [-0.3 + s * 0.3, 0, 0.5], Fore_L: [-0.85, 0, 0.1], Staff: [0.45 + s * 0.1, 0, -0.25], Arm_R: [-0.35 - s * 0.35, 0, -0.45], Fore_R: [-1.0, 0, 0], Hand_R: [-3.0 - s * 0.15, 0.1, 0], Thigh_L: [-s * 0.8 - 0.12, 0, 0.04], Thigh_R: [s * 0.8 - 0.12, 0, -0.04], Shin_L: [0.3 + Math.max(0, c) * 0.95, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 0.95, 0, 0] }); };
const HELD = { Staff: ['Arm_L', 'Fore_L'], Hand_R: ['Arm_R', 'Fore_R'] };
function turn(THREE, p, n, out) { const e = new THREE.Euler(), q = (k) => new THREE.Quaternion().setFromEuler(e.set(...(p[k] || BASE[k] || [0, 0, 0]))), h = HELD[n]; return h ? out.copy(q(h[0]).multiply(q(h[1])).invert().multiply(q(n))) : out.copy(q(n)); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.55, 0, 0.14], Thigh_R: [0.32, 0, -0.14], Shin_L: [0.55, 0, 0], Shin_R: [0.32, 0, 0] }, WIDE = { Thigh_L: [-0.35, 0, 0.32], Thigh_R: [-0.1, 0, -0.34], Shin_L: [0.45, 0, -0.22], Shin_R: [0.35, 0, 0.24] };
const DRAW = pose({ h: -0.03, Torso: [-0.04, -0.6, 0], Head: [0.02, 0.5, 0], Arm_R: [-0.35, 0, -0.7], Fore_R: [-1.75, 0, 0], Hand_R: [-2.9, 0.2, 0], Cape: [0.1, 0, 0], ...LOW }), PUSH = pose({ h: -0.06, Torso: [0.24, 0.55, 0], Head: [-0.14, -0.45, 0], Arm_R: [-1.55, 0, -0.02], Fore_R: [-0.05, 0, 0], Hand_R: [-3.38, 0, 0], Arm_L: [0.3, 0, 0.8], Cape: [0.25, 0, 0], ...LOW });
const DRAW2 = pose({ h: -0.03, Torso: [-0.02, 0.6, 0], Head: [0, -0.5, 0], Arm_R: [-1.15, 0, 0.5], Fore_R: [-1.5, 0, 0], Hand_R: [-2.7, 0.4, 0], ...LOW }), PUSH2 = pose({ h: -0.05, Torso: [0.2, 0.1, 0], Head: [-0.12, -0.08, 0], Arm_R: [-1.6, 0, -0.18], Fore_R: [-0.05, 0, 0], Hand_R: [-3.38, 0, 0], Arm_L: [0.1, 0, 0.75], Cape: [0.25, 0, 0], ...LOW });
const DRAW3 = pose({ h: 0.02, Torso: [-0.22, 0, 0], Head: [0.05, 0, 0], Arm_R: [-0.5, 0, -1.1], Fore_R: [-1.6, 0, 0], Hand_R: [-3.0, 0, 0], Arm_L: [-0.6, 0, 1.0], Fore_L: [-1.4, 0, 0], Staff: [-0.3, 0, -0.35], Cape: [0.1, 0, 0], ...WIDE }), PUSH3 = pose({ h: -0.13, Torso: [0.4, 0, 0], Head: [-0.28, 0, 0], Arm_R: [-1.5, 0, 0.1], Fore_R: [-0.05, 0, 0], Hand_R: [-3.38, 0, 0], Arm_L: [-1.45, 0, 0.15], Fore_L: [-0.1, 0, 0], Staff: [0.9, 0, -0.1], Cape: [0.3, 0, 0], Cloth: [-0.4, 0, 0], ...LOW });
const SKY = pose({ h: 0.04, Torso: [-0.2, 0, 0], Head: [-0.28, 0, 0], Arm_R: [-2.7, 0, -0.35], Fore_R: [-0.2, 0, 0], Hand_R: [-3.1, 0, 0], Arm_L: [-2.6, 0, 0.35], Fore_L: [-0.2, 0, 0], Staff: [0, 0, -0.05], Cape: [0.5, 0, 0], Cloth: [-0.4, 0, 0], ...WIDE }), SLAM = pose({ h: -0.15, Torso: [0.45, 0.1, 0], Head: [-0.32, -0.08, 0], Arm_R: [-1.2, 0, -0.1], Fore_R: [-0.15, 0, 0], Hand_R: [-1.7, 0, 0], Arm_L: [-1.1, 0, 0.3], Fore_L: [-0.3, 0, 0], Staff: [0.25, 0, -0.1], Cape: [0.35, 0, 0], ...LOW });
const R1 = pose({ Torso: [0, -0.3, 0], Arm_R: [-1.9, 0, -0.9], Fore_R: [-0.3, 0, 0], Hand_R: [-3.0, 0, -0.6], ...WIDE }), R2 = pose({ Torso: [0.05, 0.4, 0], Arm_R: [-1.7, 0, 0.45], Fore_R: [-0.2, 0, 0], Hand_R: [-3.0, 0, 0.6], Cape: [0.4, 0, 0], ...WIDE }), HOLD = pose({ h: -0.08, Torso: [0.12, 0.3, 0], Head: [-0.08, -0.25, 0], Arm_R: [-1.45, 0, -0.1], Fore_R: [-0.3, 0, 0], Hand_R: [-3.05, 0, 0], Arm_L: [-1.1, 0, 0.55], Fore_L: [-0.8, 0, 0], Staff: [0.05, 0, -0.35], Cape: [0.5, 0, 0], ...WIDE });
// [시각, 자세(없으면 평소 자세)]. 1·2 손바닥, 3 두 손으로 크게, ult 필살기, gate 차원문, ward 방패, bolt 반격. 손바닥은 0.15초에 뻗어요
const MOVES = {
  1: [[0, null], [0.06, DRAW], [0.14, PUSH], [0.28, PUSH], [0.46, null]], 2: [[0, null], [0.06, DRAW2], [0.14, PUSH2], [0.28, PUSH2], [0.46, null]], 3: [[0, null], [0.07, DRAW3], [0.15, PUSH3], [0.4, PUSH3], [0.62, null]],
  ult: [[0, null], [0.16, SKY], [0.7, SKY], [0.84, SLAM], [1.05, SLAM], [1.35, null]], gate: [[0, null], [0.1, R1], [0.26, R2], [0.4, R2], [0.62, null]], ward: [[0, null], [0.1, HOLD], [0.55, HOLD], [0.8, null]], bolt: [[0, null], [0.05, DRAW3], [0.13, PUSH3], [0.3, PUSH3], [0.52, null]]
}, SHARP = new Set([PUSH, PUSH2, PUSH3, SLAM]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin|Skirt/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
