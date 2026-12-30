// 매그네스 모델: 투구와 자줏빛 강철 갑옷, 커다란 망토를 두른 자력의 지배자. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 오른손(-x)으로 가리키고, 왼손(+x) 손바닥 위에는 자석 소용돌이가 떠 있어요. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
import { Bag, pack } from './captain.js';
import { shape, pipe, cloth, steps, rim, skin } from './magus.js';
import { EFFECTS } from './magnes_vfx3d.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.78, 0], Torso: ['Hip', 0, 0.88, 0], Head: ['Torso', 0, 1.34, 0.02], Cape: ['Torso', 0, 1.3, -0.15], Skirt_L: ['Hip', 0.1, 0.86, 0], Skirt_R: ['Hip', -0.1, 0.86, 0],
  Arm_L: ['Torso', 0.37, 1.23, 0], Fore_L: ['Arm_L', 0.49, 0.98, 0], Orb: ['Fore_L', 0.52, 0.66, 0.03], Arm_R: ['Torso', -0.37, 1.23, 0], Fore_R: ['Arm_R', -0.49, 0.98, 0],
  Thigh_L: ['Hip', 0.15, 0.74, 0], Shin_L: ['Thigh_L', 0.19, 0.43, 0.02], Thigh_R: ['Hip', -0.15, 0.74, 0], Shin_R: ['Thigh_R', -0.19, 0.43, 0.02]
};
const NAMES = Object.keys(JOINT);
const C = { steel: 0x8f5fb8, lite: 0xb98ad8, mid: 0x6f4596, deep: 0x4a2c6e, dark: 0x2f1c4a, cape: 0x5d35a0, wine: 0x7d1530, red: 0xc8202f, hot: 0xff4a4a, gold: 0xf2b233, pale: 0xffe08a, brown: 0x7a4a2a, brownD: 0x543019, iron: 0xb9b4cc, skin: 0xf3bd98, blush: 0xd8906c, hair: 0xf2f3f8, hairD: 0xcfd3e2, white: 0xffffff };
// 가슴과 버클의 M. 높이 1
const EM = [[-0.62, -0.5], [-0.62, 0.5], [-0.3, 0.5], [0, 0.02], [0.3, 0.5], [0.62, 0.5], [0.62, -0.5], [0.34, -0.5], [0.34, 0.06], [0, -0.42], [-0.34, 0.06], [-0.34, -0.5]].reverse();

// ----- 왼손 위에 뜬 자석 소용돌이: 모형이 아니라 이펙트예요. 기술을 쓰면 커지면서 밝아져요 -----
export function wake(THREE, D) {
  const fx = EFFECTS.mag_hand(THREE, { r: 0.3, low: D.low }), o = fx.object; o.position.set(0, 0.3, 0.02); D.bones.Orb.add(o); let was = 0, t = Math.random() * 9, k = 0;
  const tick = () => { const now = performance.now(), dt = Math.min(0.1, was ? (now - was) / 1000 : 0); if (was && dt < 0.002) return; was = now; k += ((D.mv || D.grip ? 1 : 0) - k) * (1 - Math.exp(-dt * (D.mv ? 20 : 5))); t += dt * (1 + k * 2); fx.flare(k); fx.update(t); };
  o.children[0].onBeforeRender = tick; fx.update(t);
}
function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 14, 9), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1, !!o.open), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head, face = { glow: 0.13 }, em = shape(THREE, EM, 0.2, 0.05), gem = new THREE.CylinderGeometry(0.62, 1, 1, 6), slab = shape(THREE, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 0.7, 0.12);
  // 몸통: 붉은 옷 위에 자줏빛 가슴 갑옷, 여섯 조각 배 갑옷
  T.put(ball, C.red, [0, 1.16, -0.01], [0.335, 0.2, 0.2]); T.put(ball, C.wine, [0, 1.0, 0], [0.25, 0.2, 0.17]);
  T.put(ball, C.steel, [0, 1.17, 0.055], [0.268, 0.165, 0.175]); for (const s of [1, -1]) { T.put(ball, C.steel, [s * 0.122, 1.145, 0.125], [0.142, 0.115, 0.1], [0, s * 0.25, 0]); T.put(low, C.lite, [s * 0.15, 1.195, 0.192], [0.062, 0.028, 0.03], [0.2, s * 0.35, s * 0.25], { line: 0 }); }
  for (let j = 0; j < 3; j++) for (const s of [1, -1]) T.put(slab, j === 1 ? C.mid : C.steel, [s * (0.062 - j * 0.004), 1.02 - j * 0.062, 0.158 - j * 0.004], [0.106 - j * 0.008, 0.054, 0.055], [0.1, s * 0.3, s * 0.06], { line: 0.008 });
  for (const s of [1, -1]) { T.put(slab, C.deep, [s * 0.175, 0.99, 0.085], [0.085, 0.17, 0.07], [0, s * 0.9, s * 0.14], { line: 0.008 }); T.put(box, C.brown, [s * 0.222, 1.03, 0.05], [0.03, 0.04, 0.17], [0, s * 0.2, 0], { line: 0.006 }); T.put(box, C.iron, [s * 0.236, 1.03, 0.09], [0.02, 0.052, 0.045], [0, s * 0.35, 0], { line: 0.006 }); }
  // 목 둘레 강철 깃과 못
  { const g = new THREE.TorusGeometry(1, 0.26, 7, 26); T.put(g, C.mid, [0, 1.293, 0.03], [0.175, 0.15, 0.13], [Math.PI / 2 + 0.24, 0, 0], { line: 0.011 }); for (let i = -2; i <= 2; i++) { const a = i * 0.52; T.put(low, C.lite, [Math.sin(a) * 0.192, 1.262 + Math.abs(i) * 0.012, 0.03 + Math.cos(a) * 0.185], [0.024, 0.024, 0.018], [0, a, 0], { line: 0.007, glow: 0.12 }); } }
  T.put(em, C.gold, [0, 1.142, 0.222], [0.166, 0.15, 0.09], [-0.06, 0, 0], { line: 0.009, glow: 0.1 }); T.put(em, C.hot, [0, 1.142, 0.236], [0.136, 0.116, 0.09], [-0.06, 0, 0], { line: 0, glow: 0.35 }); // 가슴의 M
  tube(T, [0, 1.25, 0], [0, 1.38, 0.02], 0.12, 0.1, C.dark);
  // 높이 세운 깃: 금빛 테두리, 안은 붉은색
  { const at = (u, v, t) => { const a = Math.PI + u * 2.25, k = Math.abs(u), top = 0.2 + k ** 4 * 0.1, r = 0.17 + v * (0.15 + k ** 4 * 0.06) - t; return [Math.sin(a) * r * 1.12, 1.325 + v * top, Math.cos(a) * r - 0.012 + k ** 6 * v * 0.02]; }; cloth(THREE, T, at, rim(0.07, 14), [0, 0.45, 0.85, 1], (u, v) => (v > 0.85 || Math.abs(u) > 0.93 ? C.gold : C.cape), null, 0.016); cloth(THREE, T, (u, v, t) => at(u * 0.92, v * 0.84, 0.02 + t * 0.1), steps(1, -1, 12), [0, 1], () => C.wine, C.wine, 0.002); }
  // 허리: 갈색 띠, 주머니, M 버클
  H.put(ball, C.dark, [0, 0.8, 0], [0.235, 0.12, 0.172]); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.brown, [0, 0.878, 0], [0.258, 0.075, 0.19]); for (const y of [0.913, 0.843]) H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.brownD, [0, y, 0], [0.263, 0.012, 0.195], undefined, { line: 0.004 });
  for (const [a, w] of [[0.72, 0.075], [1.2, 0.085], [-0.72, 0.075], [-1.2, 0.085]]) { const x = Math.sin(a) * 0.268, z = Math.cos(a) * 0.202; H.put(slab, C.brown, [x, 0.862, z], [w, 0.095, 0.06], [0, a, 0], { line: 0.009 }); H.put(slab, 0x935c36, [x * 1.03, 0.893, z * 1.03], [w * 1.08, 0.04, 0.066], [0, a, 0], { line: 0.006 }); H.put(low, C.gold, [x * 1.16, 0.876, z * 1.17], [0.012, 0.012, 0.012], undefined, { line: 0.003, glow: 0.2 }); }
  H.put(slab, C.iron, [0, 0.878, 0.2], [0.125, 0.105, 0.045], undefined, { line: 0.01 }); H.put(slab, C.dark, [0, 0.878, 0.212], [0.095, 0.078, 0.04], undefined, { line: 0 }); H.put(em, C.hot, [0, 0.878, 0.23], [0.062, 0.058, 0.05], undefined, { line: 0, glow: 0.4 });
  for (const s of [1, -1]) { // 허리 아래 자락: 앞이 트이고 금빛 테두리를 둘렀어요
    const S = P[s > 0 ? 'Skirt_L' : 'Skirt_R'], at = (u, v, t) => { const a = s * (0.42 + (u + 1) / 2 * 2.6), k = 1 + Math.max(0, u) * 0.25, r = 0.22 + v * 0.13 - t; return [Math.sin(a) * r * 1.12, 0.85 - v * 0.29 * k - (1 - Math.abs(u)) * v * 0.03, Math.cos(a) * r * 0.9 + 0.005]; }, U = s < 0 ? rim(0.12, 7) : rim(0.12, 7).map((x) => -x);
    cloth(THREE, S, at, U, [0, 0.5, 0.86, 1], (u, v) => (v > 0.86 || Math.abs(u) > 0.88 ? C.gold : u < -0.2 ? C.red : C.cape), C.wine, 0.016);
  }
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 어깨 갑옷 두 겹, 굵은 붉은 팔
    A.put(ball, C.red, q(0.4, 1.17, 0), [0.135, 0.14, 0.135]); A.put(ball, C.red, q(0.447, 1.07, 0.012), [0.118, 0.13, 0.12], [0, 0, s * 0.35]); A.put(low, 0xe4414a, q(0.475, 1.09, 0.075), [0.05, 0.07, 0.045], undefined, { line: 0 }); tube(A, q(0.455, 1.06, 0), q(0.492, 0.96, 0), 0.108, 0.095, C.wine);
    const cap = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI * 0.5); A.put(cap, C.mid, q(0.415, 1.165, 0), [0.17, 0.12, 0.175], [0, 0, -s * 0.62], { line: 0.011 }); A.put(cap, C.steel, q(0.385, 1.225, 0), [0.172, 0.125, 0.18], [0, 0, -s * 0.42], { line: 0.012 }); for (const z of [0.11, -0.11]) A.put(low, C.lite, q(0.455, 1.262, z), [0.022, 0.022, 0.022], undefined, { line: 0.006 });
    // 붉은 줄이 들어간 강철 팔 보호대
    F.put(ball, C.wine, q(0.49, 0.965, 0), [0.098, 0.085, 0.098]); tube(F, q(0.515, 0.755, 0.01), q(0.494, 0.93, 0), 0.092, 0.128, C.steel, { line: 0.011 }); for (const [y, r] of [[0.925, 0.138], [0.765, 0.102]]) tube(F, q(0.494 + (0.93 - y) * 0.12, y - 0.018, 0.003), q(0.492 + (0.93 - y) * 0.12, y + 0.018, 0.003), r - 0.003, r, C.mid, { line: 0.008 });
    for (const y of [0.885, 0.845, 0.805]) { const r = 0.092 + (y - 0.755) * 0.205; for (const a of [0, Math.PI]) F.put(box, C.red, q(0.515 - (y - 0.755) * 0.12, y, a ? 0.004 - r : 0.008 + r), [r * 1.15, 0.021, 0.018], [a ? -0.2 : 0.2, 0, 0], { line: 0.004, glow: 0.12 }); } F.put(gem, C.red, q(0.515, 0.93, 0.135), [0.036, 0.03, 0.046], [Math.PI / 2, 0, 0], { line: 0.007, glow: 0.25 });
    // 강철 장갑. 왼손은 손바닥(앞쪽)을 펴고, 오른손은 검지로 가리켜요
    F.put(ball, C.mid, q(0.52, 0.69, 0.012), [0.078, 0.08, 0.052], undefined, { line: 0.01 }); F.put(slab, C.steel, q(0.52, 0.7, s > 0 ? -0.036 : 0.05), [0.092, 0.075, 0.03], undefined, { line: 0.007 });
    for (let i = 0; i < 4; i++) { const x = 0.52 + (i - 1.5) * 0.04, point = s < 0 && i === 0, z = s > 0 ? 1 : -1, k = point ? 0 : s > 0 ? 0.35 : 1.05, sp = (i - 1.5) * 0.17; let p = [x, 0.64, 0.012], a = 0.1; for (let j = 0; j < 3; j++) { const l = [0.052, 0.042, 0.034][j] * (point ? 1.2 : 1), n = [p[0] + Math.sin(sp) * l, p[1] - Math.cos(a) * l, p[2] + Math.sin(a) * l * z]; tube(F, q(...p), q(...n), 0.0235 - j * 0.002, 0.021 - j * 0.002, j % 2 ? C.mid : C.steel, { line: 0.006 }, 7); p = n; a += k; } }
    { const z = s > 0 ? 1 : -1; tube(F, q(0.452, 0.71, 0.012), q(0.41, 0.665, 0.012 + z * 0.035), 0.027, 0.023, C.steel, { line: 0.006 }, 7); tube(F, q(0.41, 0.665, 0.012 + z * 0.035), q(0.4, 0.63, 0.012 + z * 0.06), 0.022, 0.018, C.mid, { line: 0.006 }, 7); }
    // 짙은 보라 바지, 붉은 보석 무릎, 강철 장화
    tube(U, q(0.15, 0.77, 0), q(0.19, 0.46, 0.01), 0.132, 0.104, C.dark); U.put(low, C.deep, q(0.175, 0.62, 0.075), [0.07, 0.12, 0.05], undefined, { line: 0 }); U.put(new THREE.TorusGeometry(0.115, 0.017, 6, 16), C.brown, q(0.172, 0.6, 0), undefined, [Math.PI / 2, s * 0.12, 0], { line: 0.005 });
    L.put(ball, C.dark, q(0.19, 0.43, 0.01), [0.105, 0.095, 0.105]); tube(L, q(0.196, 0.14, 0), q(0.19, 0.38, 0.004), 0.088, 0.126, C.steel, { line: 0.011 }); tube(L, q(0.19, 0.355, 0.004), q(0.19, 0.395, 0.004), 0.133, 0.137, C.mid, { line: 0.008 }); for (const y of [0.29, 0.235, 0.18]) L.put(box, C.red, q(0.194, y, 0.008 + 0.088 + (y - 0.14) * 0.158), [0.085, 0.024, 0.02], [0.15, 0, 0], { line: 0.004, glow: 0.12 });
    L.put(gem, C.iron, q(0.19, 0.445, 0.098), [0.082, 0.05, 0.098], [Math.PI / 2 - 0.05, 0, 0], { line: 0.01 }); L.put(gem, C.red, q(0.19, 0.447, 0.122), [0.056, 0.045, 0.07], [Math.PI / 2 - 0.05, 0, 0], { line: 0.005, glow: 0.3 }); L.put(box, 0xff8a86, q(0.175, 0.468, 0.147), [0.012, 0.034, 0.006], [0, 0, -0.5], { line: 0, glow: 0.6 });
    L.put(ball, C.mid, q(0.2, 0.09, 0.04), [0.108, 0.085, 0.14], undefined, { line: 0.011 }); L.put(ball, C.steel, q(0.202, 0.075, 0.135), [0.094, 0.07, 0.092], undefined, { line: 0.01 }); tube(L, q(0.198, 0.115, 0.01), q(0.197, 0.15, 0.006), 0.107, 0.11, C.red, { line: 0.007 }); L.put(box, C.red, q(0.202, 0.13, 0.12), [0.12, 0.02, 0.07], [0.55, 0, 0], { line: 0.005 }); L.put(box, C.dark, q(0.202, 0.014, 0.07), [0.19, 0.03, 0.31], undefined, { line: 0.005 }); L.put(low, C.iron, q(0.302, 0.12, 0.02), [0.018, 0.034, 0.034], undefined, { line: 0.006 });
  }
  // 얼굴: 매서운 눈, 하얀 눈썹과 염소수염, 악문 이
  M.put(ball, C.skin, [0, 1.55, 0.012], [0.2, 0.225, 0.196], undefined, face); M.put(ball, C.skin, [0, 1.44, 0.05], [0.148, 0.1, 0.142], undefined, face); M.put(low, 0xe6a680, [0, 1.508, 0.216], [0.025, 0.05, 0.036], [-0.12, 0, 0], { line: 0.006, glow: 0.14 });
  for (const s of [1, -1]) {
    M.put(low, C.white, [s * 0.08, 1.546, 0.186], [0.05, 0.022, 0.024], [0, s * 0.34, s * 0.26], { line: 0.009, glow: 0.35 }); M.put(low, 0x3a5fb0, [s * 0.07, 1.545, 0.206], [0.014, 0.016, 0.011], [0, s * 0.3, 0], { line: 0.004, glow: 0.3 }); M.put(low, 0x0d1424, [s * 0.069, 1.545, 0.214], [0.008, 0.009, 0.006], undefined, { line: 0 });
    M.put(box, C.hair, [s * 0.08, 1.586, 0.206], [0.124, 0.038, 0.036], [0, s * 0.36, s * 0.42], { line: 0.008, glow: 0.12 }); M.put(box, C.blush, [s * 0.017, 1.612, 0.206], [0.006, 0.028, 0.008], [0, 0, s * 0.15], { line: 0 }); M.put(low, C.skin, [s * 0.11, 1.492, 0.152], [0.05, 0.028, 0.042], [0, s * 0.5, -s * 0.3], { line: 0, glow: 0.18 }); M.put(box, C.blush, [s * 0.098, 1.463, 0.178], [0.007, 0.055, 0.008], [0, s * 0.4, s * 0.5], { line: 0 });
  }
  M.put(low, 0x5a2420, [0, 1.435, 0.186], [0.066, 0.032, 0.02], undefined, { line: 0.007 }); M.put(low, C.white, [0, 1.437, 0.196], [0.055, 0.021, 0.014], undefined, { line: 0, glow: 0.15 }); for (let i = -2; i <= 2; i++) M.put(box, 0x8a6a62, [i * 0.02, 1.437, 0.21], [0.003, 0.03, 0.004], undefined, { line: 0 });
  { const lock = (h, w, bend) => { const g = new THREE.SphereGeometry(1, 7, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), v = (y + 1) / 2, k = 1 - v * v * 0.7; p.setXYZ(i, p.getX(i) * w * k + bend * v * v, y * h / 2 + h / 2, p.getZ(i) * w * k); } g.computeVertexNormals(); return g; }, w = { line: 0.007, glow: 0.12 };
    for (const [x, z, h, r, c] of [[0, 0.168, 0.2, 0, C.hair], [0.038, 0.16, 0.16, 0.12, C.hairD], [-0.038, 0.16, 0.16, -0.12, C.hairD], [0.02, 0.182, 0.15, 0.05, C.white], [-0.02, 0.18, 0.165, -0.05, C.hair]]) M.put(lock(h, 0.036, 0), c, [x, 1.405, z], undefined, [Math.PI - 0.16, 0, r], w); for (const s of [1, -1]) { M.put(lock(0.085, 0.015, 0), C.hair, [s * 0.01, 1.468, 0.2], undefined, [0.2, 0, -s * 2.0], w); M.put(lock(0.075, 0.018, 0), C.hairD, [s * 0.082, 1.45, 0.175], undefined, [Math.PI - 0.1, 0, s * 0.2], w); for (let k = 0; k < 1; k++) M.put(lock(0.13, 0.032, 0), k % 2 ? C.white : C.hair, [s * (0.17 - k * 0.055), 1.37 + k * 0.006, -0.09 - k * 0.05], undefined, [-2.3, 0, -s * (0.75 - k * 0.2)], w); } // 투구 밑으로 삐져나온 흰 머리
  }
  // 투구: 앞이 트인 둥근 강철. 이마 가운데와 볼 가리개가 내려오고, 붉은 불꽃 판과 금빛 뿔이 달렸어요
  { const front = 0.92, dome = (r, y0, col, o) => { // 얼굴 앞(±front)만 비워 둔 껍질
      const at = (u, v, t) => { const a = Math.PI + u * (Math.PI - front), y = 1.4 + v * 0.215, k = Math.sqrt(Math.max(0, 1 - ((y - 1.575) / 0.33) ** 2)), R = r * (0.86 + 0.14 * k) - t; return [Math.sin(a) * R, y, Math.cos(a) * R * 1.0]; }; cloth(THREE, M, at, steps(-1, 1, 20), steps(0, 1, 4), col, C.dark, 0.02, o); };
    dome(0.238, 1.4, (u, v) => (v < 0.1 ? C.mid : C.steel), {});
    cloth(THREE, M, (u, v, t) => { const a = Math.PI + u * Math.PI, e = v * Math.PI / 2, R = 0.242 - t; return [Math.sin(a) * Math.cos(e) * R, 1.61 + Math.sin(e) * (0.228 - t), Math.cos(a) * Math.cos(e) * R]; }, steps(-1, 1, 28), steps(0, 1, 7), (u, v) => { const w = Math.abs(u); return w > 0.62 && w < 0.86 && v < 0.6 + (w - 0.62) && v > 0.1 ? C.red : v > 0.88 ? C.mid : C.steel; }, C.dark, 0.012, { line: 0.012 });
    M.put(new THREE.TorusGeometry(1, 0.055, 6, 30), C.mid, [0, 1.612, 0.002], [0.243, 0.243, 0.26], [Math.PI / 2, 0, 0], { line: 0.007 }); M.put(new THREE.TorusGeometry(1, 0.07, 6, 24, Math.PI * 1.36), C.deep, [0, 1.405, 0], [0.226, 0.226, 0.26], [Math.PI / 2, 0, Math.PI * 0.82], { line: 0.007 });
    for (let i = 0; i < 7; i++) { const a = 0.75 + i * 0.36; M.put(slab, i % 2 ? C.lite : C.steel, [0, 1.612 + Math.sin(a) * 0.226, 0.002 + Math.cos(a) * 0.242], [0.05, 0.088, 0.045], [-a, 0, 0], { line: 0.008 }); }
    const guard = shape(THREE, [[0, 0.62], [0.34, 0.62], [0.36, -0.3], [0.16, -0.62], [-0.12, -0.5], [-0.05, -0.1], [-0.2, 0.18]], 0.12, 0.03), flame = shape(THREE, [[0.3, 0.5], [0.3, -0.3], [0.13, -0.5], [0.12, -0.15], [0, -0.02], [0.12, 0.08], [0.02, 0.32]], 0.06, 0.015), mir = new THREE.Matrix4().makeScale(-1, 1, 1);
    for (const s of [1, -1]) { // 볼 가리개
      const put = (g, c, at, k, o) => { let h = g; if (s < 0) { h = g.clone(); h.applyMatrix4(mir); const ix = h.index; if (ix) for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } else for (const n of ['position', 'normal']) { const p = h.attributes[n]; for (let i = 0; i < p.count; i += 3) { const a = [p.getX(i), p.getY(i), p.getZ(i)]; p.setXYZ(i, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...a); } } } M.put(h, c, [s * at[0], at[1], at[2]], [k, k, k], [0.02, s * 0.72, 0], o); };
      put(guard, C.steel, [0.142, 1.5, 0.19], 0.235, { line: 0.01 }); put(flame, C.red, [0.153, 1.5, 0.207], 0.22, { line: 0.004, glow: 0.18 }); M.put(low, C.lite, [s * 0.236, 1.52, 0.045], [0.02, 0.042, 0.042], undefined, { line: 0.007 });
    }
    M.put(shape(THREE, [[-0.5, 0.4], [0.5, 0.4], [0.62, 0.1], [0.12, -0.12], [0, -0.55], [-0.12, -0.12], [-0.62, 0.1]].reverse(), 0.1, 0.03), C.mid, [0, 1.636, 0.222], [0.2, 0.17, 0.2], [-0.1, 0, 0], { line: 0.009 });
    for (const s of [1, -1]) M.put(pipe(THREE, [[s * 0.016, 1.665, 0.262], [s * 0.062, 1.66, 0.268], [s * 0.1, 1.692, 0.262], [s * 0.098, 1.752, 0.25], [s * 0.07, 1.79, 0.246]], (t) => 0.026 * (1 - t * 0.82), 9, 7), C.gold, undefined, undefined, undefined, { line: 0.007, glow: 0.2 }); M.put(gem, C.gold, [0, 1.668, 0.262], [0.052, 0.035, 0.056], [Math.PI / 2 - 0.12, 0, 0], { line: 0.008, glow: 0.18 }); M.put(gem, C.hot, [0, 1.669, 0.279], [0.031, 0.03, 0.035], [Math.PI / 2 - 0.12, 0, 0], { line: 0, glow: 0.6 });
  }
  { // 커다란 망토: 겉은 보라, 안은 검붉은색, 금빛 테두리
    const at = (u, v, t) => { const w = 0.3 + v * 0.34, L = v > 0.99 ? Math.cos(u * 8) * 0.04 - Math.abs(u) ** 3 * 0.05 : 0; return [u * w, 1.335 - v * 1.03 + L - (1 - u * u) * 0.03 * v, -0.16 - v * 0.24 - (1 - u * u) * 0.07 + Math.sin(u * 9.5) * 0.04 * v + Math.abs(u) ** 3 * 0.12 + t]; };
    cloth(THREE, P.Cape, at, rim(0.09, 14), [...steps(0, 0.91, 7), 1], (u, v) => (v > 0.91 || Math.abs(u) > 0.91 ? C.gold : C.cape), C.wine, 0.016); for (const s of [1, -1]) T.put(gem, C.gold, [s * 0.235, 1.305, 0.095], [0.045, 0.03, 0.045], [Math.PI / 2 - 0.35, 0, -s * 0.4], { line: 0.008, glow: 0.2 });
  }
  return P;
}
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE);
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); if (!P[n].p.length) continue; const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.8, 16, idle), run: clip(THREE, 'run', 0.74, 16, run), strike, wake };
}

// ----- 동작 -----
// Orb(왼손 위 소용돌이)는 늘 똑바로 서 있게 팔 각도를 알아서 빼 줘요. 자락은 허벅지를 반쯤 따라가요
const BASE = { Torso: [0.03, 0.12, 0], Head: [-0.02, -0.1, 0], Cape: [0.08, 0, 0], Arm_L: [-0.55, 0, 0.5], Fore_L: [-1.05, 0, 0.25], Orb: [0, 0, 0], Arm_R: [-0.25, 0, -0.38], Fore_R: [-0.55, 0, 0], Thigh_L: [-0.1, 0, 0.16], Thigh_R: [0.06, 0, -0.16], Shin_L: [0.12, 0, -0.1], Shin_R: [0.1, 0, 0.1] };
const pose = (o) => { const p = { ...BASE, ...o }; for (const e of ['L', 'R']) { const t = p['Thigh_' + e]; p['Skirt_' + e] = [t[0] * 0.65, 0, t[2] * 0.7]; } return p; };
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.007, Torso: [0.03 + s * 0.018, 0.12, 0], Head: [-0.02 - s * 0.012, -0.1 + c * 0.05, 0], Cape: [0.12 + c * 0.08, 0, s * 0.03], Arm_L: [-0.55 + s * 0.04, 0, 0.5], Arm_R: [-0.25 + c * 0.04, 0, -0.38] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.045, Hip: [0.04, s * 0.1, s * 0.03], Torso: [0.18, -s * 0.14, -s * 0.03], Head: [-0.14, s * 0.07, 0], Cape: [0.5 + Math.sin(a * 2) * 0.12, 0, s * 0.06], Arm_L: [-0.6 + s * 0.12, 0, 0.5], Fore_L: [-1.1, 0, 0.2], Arm_R: [-0.1 - s * 0.6, 0, -0.3], Fore_R: [-0.95, 0, 0], Thigh_L: [-s * 0.8 - 0.12, 0, 0.05], Thigh_R: [s * 0.8 - 0.12, 0, -0.05], Shin_L: [0.3 + Math.max(0, c) * 0.95, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 0.95, 0, 0] }); };
const HELD = { Orb: ['Torso', 'Arm_L', 'Fore_L'] };
function turn(THREE, p, n, out) { const e = new THREE.Euler(), q = (k) => new THREE.Quaternion().setFromEuler(e.set(...(p[k] || BASE[k] || [0, 0, 0]))), h = HELD[n]; return h ? out.copy(h.map(q).reduce((a, b) => a.multiply(b)).invert().multiply(q(n))) : out.copy(q(n)); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.55, 0, 0.16], Thigh_R: [0.32, 0, -0.16], Shin_L: [0.55, 0, 0], Shin_R: [0.32, 0, 0] }, WIDE = { Thigh_L: [-0.35, 0, 0.34], Thigh_R: [-0.1, 0, -0.36], Shin_L: [0.45, 0, -0.24], Shin_R: [0.35, 0, 0.26] };
const DRAW = pose({ h: -0.03, Torso: [-0.06, -0.55, 0], Head: [0.02, 0.48, 0], Arm_R: [-0.4, 0, -0.75], Fore_R: [-1.7, 0, 0], ...LOW }), POINT = pose({ h: -0.06, Torso: [0.2, 0.5, 0], Head: [-0.12, -0.42, 0], Arm_R: [-1.78, 0, 0.12], Fore_R: [-0.05, 0, 0], Arm_L: [-0.2, 0, 0.85], Fore_L: [-1.2, 0, 0.3], Cape: [0.4, 0, 0], ...LOW });
const LIFT = pose({ h: 0.02, Torso: [-0.16, 0, 0], Head: [-0.12, 0, 0], Arm_R: [-2.1, 0, -0.35], Fore_R: [-0.35, 0, 0], Arm_L: [-1.5, 0, 0.55], Fore_L: [-0.9, 0, 0.1], Cape: [0.35, 0, 0], ...WIDE }), HURL = pose({ h: -0.12, Torso: [0.42, 0.2, 0], Head: [-0.3, -0.15, 0], Arm_R: [-1.95, 0, 0.12], Fore_R: [-0.05, 0, 0], Arm_L: [-1.4, 0, 0.35], Fore_L: [-0.6, 0, 0], Cape: [0.55, 0, 0], ...LOW });
const SKY = pose({ h: 0.05, Torso: [-0.24, 0, 0], Head: [-0.2, 0, 0], Arm_R: [-2.75, 0, -0.45], Fore_R: [-0.25, 0, 0], Arm_L: [-2.65, 0, 0.45], Fore_L: [-0.25, 0, 0], Cape: [0.7, 0, 0], ...WIDE }), SLAM = pose({ h: -0.14, Torso: [0.46, 0, 0], Head: [-0.32, 0, 0], Arm_R: [-2.0, 0, 0.16], Fore_R: [-0.05, 0, 0], Arm_L: [-2.0, 0, -0.16], Fore_L: [-0.1, 0, 0], Cape: [0.6, 0, 0], ...LOW });
const OPEN = pose({ h: 0.03, Torso: [-0.12, 0, 0], Head: [-0.08, 0, 0], Arm_R: [-1.1, 0, -1.15], Fore_R: [-0.35, 0, 0], Arm_L: [-1.1, 0, 1.15], Fore_L: [-0.45, 0, 0], Cape: [0.6, 0, 0], ...WIDE }), GRAB = pose({ h: -0.07, Torso: [0.14, 0.1, 0], Head: [-0.08, -0.08, 0], Arm_R: [-1.5, 0, -0.3], Fore_R: [-0.35, 0, 0], Arm_L: [-1.45, 0, 0.4], Fore_L: [-0.5, 0, 0], Cape: [0.4, 0, 0], ...WIDE });
// [시각, 자세(없으면 평소 자세)]. 1 전자기파, grab 붙잡기, hurl 던지기, ult 고철 덩어리(0.55초에 던져요), grind 분쇄, puppet 조종
const MOVES = {
  1: [[0, null], [0.05, DRAW], [0.12, POINT], [0.28, POINT], [0.48, null]], grab: [[0, null], [0.12, LIFT], [0.45, LIFT], [0.7, null]], hurl: [[0, null], [0.05, LIFT], [0.14, HURL], [0.32, HURL], [0.55, null]],
  ult: [[0, null], [0.14, SKY], [0.46, SKY], [0.57, SLAM], [0.82, SLAM], [1.12, null]], grind: [[0, null], [0.12, OPEN], [1.0, OPEN], [1.25, null]], puppet: [[0, null], [0.12, GRAB], [0.7, GRAB], [0.95, null]]
}, SHARP = new Set([POINT, HURL, SLAM]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin|Skirt/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
