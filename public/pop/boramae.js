// 보라매 모델: 보라색 옷을 입고 빛나는 활을 든 활잡이. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 활은 왼손(+x)에 들어요. 팔은 각도 대신 손이 갈 자리(몸 기준 좌표)를 적으면 알아서 굽혀요
import { Bag, pack, skin } from './captain.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.8, 0], Torso: ['Hip', 0, 0.9, 0], Head: ['Torso', 0, 1.33, 0.02],
  Arm_L: ['Torso', 0.27, 1.23, 0], Fore_L: ['Arm_L', 0.36, 0.98, 0], Arm_R: ['Torso', -0.27, 1.23, 0], Fore_R: ['Arm_R', -0.36, 0.98, 0], Bow: ['Fore_L', 0.4, 0.71, 0.02],
  StrU: ['Bow', 0.4, 1.31, -0.1], StrD: ['Bow', 0.4, 0.11, -0.1], Arrow: ['Bow', 0.4, 0.71, -0.1],
  Thigh_L: ['Hip', 0.12, 0.76, 0], Shin_L: ['Thigh_L', 0.15, 0.44, 0.02], Thigh_R: ['Hip', -0.12, 0.76, 0], Shin_R: ['Thigh_R', -0.15, 0.44, 0.02]
};
const NAMES = Object.keys(JOINT), HALF = 0.6; // HALF: 활 손잡이에서 줄이 걸린 끝까지
const C = { suit: 0x6a45b8, deep: 0x46307f, night: 0x2b2440, vest: 0x3a3548, plate: 0x8a63d6, pale: 0xb79bf2, gold: 0xe0a32e, tan: 0xa9743a, brown: 0x6d4526, skin: 0xf6bd92, blush: 0xe29a70, hair: 0x2c2636, shine: 0x4d4362, steel: 0xb9c0d0, glow: 0xc65bff, light: 0xf0c8ff, white: 0xf6f4fb, ink: 0x120d1e };
export const TINT = [0xc65bff, 0xff7a1f, 0xff3b4e, 0x35a8ff]; // 일반, 불, 폭탄, 자기장

// ----- 화살 하나. 뒤끝(시위에 거는 곳)이 0, 촉이 +z -----
function dart(THREE, B, k, L = 0.72) {
  const T = TINT[k], ball = new THREE.SphereGeometry(1, 12, 8), flat = [Math.PI / 2, 0, 0], o = { line: 0.007 }, G = { line: 0, glow: 0.95 };
  B.put(new THREE.CylinderGeometry(0.014, 0.014, L, 7), k ? 0x4a3b63 : C.light, [0, 0, L / 2], undefined, flat, k ? o : G); for (let i = 0; i < 3; i++) B.put(new THREE.BoxGeometry(0.008, 0.075, 0.13), k ? T : C.glow, [Math.sin(i * 2.094) * 0.034, Math.cos(i * 2.094) * 0.034, 0.1], undefined, [0, 0, -i * 2.094], { line: 0.004, glow: 0.5 });
  if (k === 0) { B.put(new THREE.ConeGeometry(0.07, 0.24, 4), C.glow, [0, 0, L + 0.06], [1, 1, 0.45], flat, G); B.put(new THREE.ConeGeometry(0.036, 0.18, 4), 0xffffff, [0, 0.005, L + 0.05], [1, 1, 0.9], flat, G); for (const s of [1, -1]) B.put(new THREE.ConeGeometry(0.03, 0.15, 4), C.light, [s * 0.066, 0, L - 0.04], [1, 1, 0.4], [Math.PI / 2, 0, s * 0.5], G); }
  if (k === 1) { B.put(ball, 0xffe27a, [0, 0, L + 0.01], [0.058, 0.058, 0.08], undefined, G); for (let i = 0; i < 5; i++) { const a = i * 1.257; B.put(new THREE.ConeGeometry(0.04, 0.2, 5), i % 2 ? 0xff5a1a : 0xff9a2a, [Math.cos(a) * 0.05, Math.sin(a) * 0.05, L - 0.06], undefined, [-Math.PI / 2 - Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35], G); } B.put(new THREE.ConeGeometry(0.034, 0.12, 6), C.steel, [0, 0, L + 0.11], undefined, flat, o); }
  if (k === 2) { B.put(ball, 0x34303f, [0, 0, L], [0.088, 0.088, 0.1]); B.put(new THREE.TorusGeometry(0.089, 0.017, 6, 18), T, [0, 0, L], undefined, undefined, { line: 0, glow: 0.8 }); for (const a of [0, 1.571, 3.142, 4.712]) B.put(ball, 0xffb0a0, [Math.cos(a) * 0.066, Math.sin(a) * 0.066, L + 0.055], [0.016, 0.016, 0.016], undefined, G); B.put(new THREE.ConeGeometry(0.034, 0.1, 6), C.steel, [0, 0, L + 0.13], undefined, flat, o); }
  if (k === 3) { B.put(new THREE.TorusGeometry(0.068, 0.027, 7, 14, Math.PI), 0xe8344a, [0, 0, L - 0.02], undefined, [-Math.PI / 2, 0, 0], { line: 0.007, glow: 0.2 }); for (const s of [1, -1]) { B.put(new THREE.CylinderGeometry(0.027, 0.027, 0.1, 8), 0xe8344a, [s * 0.068, 0, L + 0.03], undefined, flat, { line: 0.007, glow: 0.2 }); B.put(new THREE.CylinderGeometry(0.029, 0.029, 0.05, 8), 0xf2f6ff, [s * 0.068, 0, L + 0.1], undefined, flat, { line: 0.007, glow: 0.35 }); } B.put(ball, 0x7fd4ff, [0, 0, L + 0.07], [0.03, 0.03, 0.03], undefined, G); }
}

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 14, 9), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]), G = { line: 0, glow: 0.95 };
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()); B.put(g, col, undefined, undefined, undefined, { ...o, m: new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) }); };
  const T = P.Torso, H = P.Hip, M = P.Head;
  // 몸통: 보라 가슴 갑옷, 검은 조끼, 금빛 멜빵, 화살 무늬
  T.put(ball, C.suit, [0, 1.14, 0], [0.245, 0.18, 0.165]); T.put(ball, C.vest, [0, 1.0, 0], [0.19, 0.19, 0.142]); for (const s of [1, -1]) { T.put(ball, C.plate, [s * 0.095, 1.16, 0.09], [0.115, 0.095, 0.085], [0, s * 0.3, 0]); for (let i = 0; i < 2; i++) T.put(low, 0x575068, [s * 0.05, 1.035 - i * 0.07, 0.122 - i * 0.004], [0.047, 0.034, 0.026], undefined, { line: 0.005 }); }
  tube(T, [0, 1.24, 0], [0, 1.37, 0.02], 0.09, 0.08, C.skin); T.put(new THREE.TorusGeometry(1, 0.22, 6, 18), C.deep, [0, 1.285, 0.005], [0.12, 0.11, 0.13], [Math.PI / 2, 0, 0], { line: 0.008 }); // 옷깃
  for (const s of [1, -1]) { tube(T, [s * 0.17, 1.27, 0.09], [s * 0.115, 0.95, 0.142], 0.024, 0.024, C.gold, { line: 0.006 }, 6); T.put(box, C.steel, [s * 0.146, 1.09, 0.166], [0.062, 0.05, 0.022], [0, s * 0.3, 0], { line: 0.006 }); tube(T, [s * 0.17, 1.27, 0.09], [s * 0.15, 1.24, -0.14], 0.026, 0.026, C.gold, { line: 0.006 }, 6); }
  T.put(new THREE.ConeGeometry(0.05, 0.075, 3), C.light, [0, 1.205, 0.178], [1, 1, 0.3], [-0.2, 0, 0], { line: 0.005, glow: 0.85 }); T.put(box, C.light, [0, 1.13, 0.182], [0.02, 0.09, 0.014], [-0.05, 0, 0], { line: 0.005, glow: 0.85 }); for (const s of [1, -1]) T.put(box, C.light, [s * 0.023, 1.092, 0.183], [0.016, 0.055, 0.012], [0, 0, s * 0.7], { line: 0.004, glow: 0.85 }); // 가슴의 화살 무늬
  for (const s of [1, -1]) { // 등 뒤 양쪽 화살통. 화살 촉마다 색이 달라요
    const a = [s * 0.1, 0.93, -0.2], b = [s * 0.225, 1.38, -0.22]; tube(T, a, b, 0.072, 0.09, C.night); tube(T, [s * 0.2, 1.29, -0.219], [s * 0.212, 1.335, -0.22], 0.097, 0.099, C.gold, { line: 0.006 }); tube(T, [s * 0.125, 1.02, -0.205], [s * 0.134, 1.055, -0.206], 0.085, 0.087, C.gold, { line: 0.006 });
    [[-0.035, 0.02], [0.035, 0.015], [0, -0.035]].forEach(([x, z], i) => { const p = [s * 0.225 + x, 1.36, -0.22 + z], q = [s * 0.27 + x * 1.7, 1.56 + (i === 2 ? 0.06 : i * 0.03), -0.23 + z * 1.6]; tube(T, p, q, 0.011, 0.011, C.brown, { line: 0.004 }, 6); const c = [[C.steel, 0xff8a2a, C.steel], [0x59b8ff, C.steel, 0xff4a5c]][s > 0 ? 0 : 1][i]; T.put(new THREE.ConeGeometry(0.035, 0.09, 4), c, [q[0], q[1] + 0.04, q[2]], [1, 1, 0.55], [0, 0, -s * 0.2], { line: 0.007, glow: c === C.steel ? 0 : 0.7 }); });
  }
  H.put(ball, C.suit, [0, 0.81, 0], [0.185, 0.1, 0.14]); H.put(new THREE.CylinderGeometry(1, 1, 1, 18), C.brown, [0, 0.885, 0], [0.198, 0.062, 0.15]); H.put(box, C.steel, [0, 0.885, 0.152], [0.085, 0.062, 0.026], undefined, { line: 0.007 }); H.put(box, C.glow, [0, 0.885, 0.168], [0.04, 0.022, 0.01], undefined, G); for (const s of [1, -1]) for (const [a, w] of [[0.62, 0.075], [1.15, 0.065]]) H.put(box, C.tan, [s * Math.sin(a) * 0.2, 0.862, Math.cos(a) * 0.155], [w, 0.088, 0.05], [0, s * a, 0], { line: 0.008 });
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    A.put(ball, C.plate, q(0.29, 1.245, 0), [0.112, 0.1, 0.112]); A.put(ball, C.suit, q(0.31, 1.18, 0), [0.088, 0.1, 0.09]); tube(A, q(0.31, 1.17, 0), q(0.357, 0.99, 0), 0.072, 0.063, s > 0 ? C.skin : C.suit); A.put(new THREE.TorusGeometry(1, 0.16, 6, 16), C.gold, q(0.325, 1.11, 0), [0.077, 0.077, 0.09], [Math.PI / 2, s * 0.25, 0], { line: 0.005 });
    F.put(ball, s > 0 ? C.skin : C.suit, q(0.36, 0.98, 0), [0.066, 0.066, 0.066]); tube(F, q(0.392, 0.79, 0.01), q(0.363, 0.95, 0), 0.066, 0.08, s > 0 ? C.night : C.plate); for (const y of [0.83, 0.905]) tube(F, q(0.392 - (y - 0.79) * 0.18, y, 0.008), q(0.388 - (y - 0.79) * 0.18, y + 0.026, 0.008), 0.08, 0.082, C.gold, { line: 0.005 }); F.put(ball, C.night, q(0.4, 0.725, 0.02), [0.07, 0.072, 0.076]); for (let i = 0; i < 4; i++) F.put(low, i > 1 ? C.skin : C.night, q(0.4 + (i - 1.5) * 0.003, 0.69, -0.034 + i * 0.033), [0.04, 0.038, 0.021], undefined, { line: 0.005 });
    tube(U, q(0.12, 0.78, 0), q(0.15, 0.46, 0.01), 0.104, 0.08, C.suit); tube(U, q(0.134, 0.63, 0.004), q(0.138, 0.59, 0.005), 0.103, 0.1, C.gold, { line: 0.006 }); if (s < 0) { U.put(box, C.night, q(0.235, 0.6, 0.01), [0.055, 0.17, 0.1], [0, 0, s * 0.1], { line: 0.008 }); U.put(box, 0xff5a4a, q(0.265, 0.635, 0.012), [0.012, 0.035, 0.05], undefined, G); U.put(box, 0x4be08a, q(0.262, 0.585, 0.012), [0.012, 0.035, 0.05], undefined, G); }
    L.put(ball, C.suit, q(0.15, 0.44, 0.01), [0.083, 0.08, 0.085]); L.put(new THREE.CylinderGeometry(1, 0.78, 1, 6), C.plate, q(0.153, 0.445, 0.078), [0.07, 0.045, 0.088], [Math.PI / 2, 0, 0], { line: 0.009 }); tube(L, q(0.158, 0.12, 0), q(0.152, 0.37, 0), 0.077, 0.087, C.night); tube(L, q(0.153, 0.335, 0), q(0.152, 0.38, 0), 0.098, 0.1, C.suit); for (const y of [0.17, 0.25]) tube(L, q(0.157, y, 0), q(0.156, y + 0.028, 0), 0.09, 0.091, y < 0.2 ? C.gold : C.plate, { line: 0.005 }); L.put(ball, C.deep, q(0.165, 0.07, 0.05), [0.088, 0.072, 0.14]); L.put(box, C.ink, q(0.165, 0.018, 0.045), [0.15, 0.036, 0.245], undefined, { line: 0 }); L.put(low, C.gold, q(0.165, 0.105, 0.105), [0.066, 0.03, 0.04], [0.4, 0, 0], { line: 0.005 });
  }
  // 얼굴: 한쪽 눈은 보랏빛으로 빛나는 눈, 뺨의 흉터, 씩 웃는 입
  M.put(ball, C.skin, [0, 1.535, 0.01], [0.2, 0.215, 0.195], undefined, { glow: 0.16 }); M.put(ball, C.skin, [0, 1.425, 0.05], [0.135, 0.095, 0.135], undefined, { glow: 0.16 }); M.put(low, C.blush, [0, 1.5, 0.21], [0.021, 0.028, 0.025], undefined, { line: 0.005 }); for (const s of [1, -1]) M.put(low, C.blush, [s * 0.2, 1.505, 0], [0.032, 0.05, 0.038], undefined, { line: 0.007 });
  M.put(ball, C.night, [0.088, 1.545, 0.15], [0.086, 0.066, 0.066], [0, 0.42, 0.1], { line: 0.007 }); M.put(low, C.glow, [0.09, 1.545, 0.211], [0.042, 0.036, 0.018], [0, 0.4, 0], { line: 0, glow: 1 }); M.put(low, 0xffffff, [0.089, 1.547, 0.226], [0.018, 0.018, 0.01], undefined, { line: 0, glow: 1 }); // 빛나는 눈
  M.put(low, C.white, [-0.078, 1.545, 0.186], [0.054, 0.044, 0.024], [0, -0.36, -0.1], { line: 0.008 }); M.put(low, 0x5a3422, [-0.071, 1.543, 0.206], [0.024, 0.031, 0.012], [0, -0.3, 0], { line: 0 }); M.put(low, C.ink, [-0.07, 1.543, 0.215], [0.013, 0.017, 0.008], undefined, { line: 0 }); M.put(low, 0xffffff, [-0.062, 1.554, 0.221], [0.007, 0.007, 0.005], undefined, { line: 0, glow: 0.6 });
  for (const s of [1, -1]) M.put(box, C.hair, [s * 0.082, 1.607, 0.19], [0.108, 0.026, 0.026], [0, s * 0.38, s * 0.27], { line: 0.005 }); M.put(low, 0x7c2f33, [0.012, 1.432, 0.176], [0.052, 0.018, 0.014], [0.15, 0.06, 0.2], { line: 0.006 }); M.put(low, C.white, [0.012, 1.437, 0.184], [0.042, 0.009, 0.01], [0.15, 0.06, 0.2], { line: 0 }); for (const [x, y, r] of [[-0.128, 1.468, 0.6], [-0.146, 1.488, 0.6]]) M.put(box, 0xc8705a, [x, y, 0.147], [0.05, 0.009, 0.01], [0, -0.75, r], { line: 0 });
  // 헝클어진 짙은 머리
  M.put(new THREE.SphereGeometry(1, 18, 11, 0, Math.PI * 2, 0, Math.PI * 0.52), C.hair, [0, 1.575, -0.022], [0.222, 0.21, 0.218], [-0.28, 0, 0], { line: 0.011 }); M.put(ball, C.hair, [0, 1.535, -0.075], [0.21, 0.195, 0.165]);
  const lock = (x, y, z, rx, rz, h, w = 0.062, c = C.hair) => M.put(new THREE.ConeGeometry(1, 1, 5), c, [x, y, z], [w, h, w * 0.8], [rx, 0, rz], { line: 0.009 });
  for (const [x, y, z, rx, rz, h, w] of [[-0.14, 1.7, 0.15, 2.5, 0.35, 0.17], [-0.06, 1.725, 0.175, 2.65, 0.25, 0.19], [0.03, 1.73, 0.175, 2.65, -0.2, 0.17], [0.12, 1.7, 0.15, 2.5, -0.5, 0.18], [0.185, 1.62, 0.06, 2.9, -0.3, 0.17], [-0.19, 1.61, 0.06, 2.9, 0.3, 0.17], [0, 1.81, 0.06, 0.55, 0.1, 0.17], [-0.1, 1.795, 0.03, 0.35, 0.5, 0.18], [0.1, 1.795, 0.03, 0.35, -0.55, 0.18], [0.02, 1.8, -0.06, -0.4, -0.15, 0.2], [-0.14, 1.75, -0.08, -0.4, 0.8, 0.18], [0.15, 1.745, -0.08, -0.4, -0.85, 0.18], [0, 1.72, -0.18, -1.0, 0, 0.18], [-0.13, 1.6, -0.18, -1.5, 0.5, 0.18], [0.13, 1.6, -0.18, -1.5, -0.5, 0.18], [0, 1.52, -0.22, -2.1, 0, 0.17]]) lock(x, y, z, rx, rz, h, w);
  for (const [x, y, z, rx, rz] of [[-0.075, 1.765, 0.115, 1.2, 0.3], [0.05, 1.77, 0.115, 1.2, -0.25]]) M.put(low, C.shine, [x, y, z], [0.022, 0.06, 0.014], [rx, 0, rz], { line: 0 });
  { // 활: 검은 몸통에 보랏빛 줄. 손잡이가 (hx, hy, hz)
    const [, hx, hy, hz] = JOINT.Bow, B = P.Bow, at = (u) => [hx, hy + u * HALF * 0.97, hz + 0.09 - (Math.abs(u) ** 2.2) * 0.22 + Math.max(0, Math.abs(u) - 0.88) * 0.5]; const N = 7;
    for (const s of [1, -1]) { for (let i = 0; i < N; i++) { const a = at(s * i / N), b = at(s * (i + 1) / N), w = 0.046 - i * 0.004; tube(B, a, b, w, w - 0.004, i === 2 || i === 3 ? C.suit : C.night, { line: 0.008 }, 6); } for (const u of [0.24, 0.36, 0.5]) { const p = at(s * u); B.put(low, C.glow, [p[0], p[1], p[2] + 0.034], [0.018, 0.034, 0.014], undefined, G); } for (const x of [1, -1]) { const p = at(s * 0.42); B.put(box, C.glow, [p[0] + x * 0.034, p[1], p[2]], [0.008, 0.16, 0.014], [s * 0.35, 0, 0], G); } const e = at(s * 0.97); B.put(new THREE.CylinderGeometry(1, 1, 1, 14), C.plate, [hx, e[1], hz - 0.1], [0.052, 0.036, 0.052], [0, 0, Math.PI / 2], { line: 0.008 }); B.put(low, C.light, [hx, e[1], hz - 0.1], [0.03, 0.02, 0.02], undefined, G); }
    tube(B, [hx, hy - 0.09, hz + 0.05], [hx, hy + 0.09, hz + 0.05], 0.03, 0.03, C.brown, { line: 0.007 }, 8); tube(B, [hx, hy - 0.12, hz + 0.1], [hx, hy - 0.12, hz + 0.26], 0.013, 0.013, C.steel, { line: 0.006 }, 6); B.put(ball, C.plate, [hx, hy - 0.12, hz + 0.27], [0.028, 0.028, 0.034], undefined, { line: 0.006 });
    for (const [n, s] of [['StrU', 1], ['StrD', -1]]) { const [, x, y, z] = JOINT[n]; P[n].put(new THREE.CylinderGeometry(0.0085, 0.0085, HALF, 5), C.light, [x, y - s * HALF / 2, z], undefined, undefined, { line: 0, glow: 1 }); }
  }
  return P;
}

let MAT = null;
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = MAT = skin(THREE), A = [0, 1, 2, 3].map((k) => { const b = new Bag(THREE); dart(THREE, b, k); return pack(THREE, b, [0, 0, 0]); });
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); if (n === 'Arrow') { A.forEach((g) => { const m = new THREE.Mesh(g, M); m.frustumCulled = false; b.add(m); }); b.scale.setScalar(0.0001); continue; } const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = n !== 'StrU' && n !== 'StrD'; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.8, 16, idle), run: clip(THREE, 'run', 0.7, 16, run), strike, dart: (k) => new THREE.Mesh(A[k] || A[0], M) };
}

// ----- 동작 -----
// HL, HR = 왼손과 오른손이 갈 자리(골반 기준이 아니라 몸 전체 좌표). Bow = 활이 보는 쪽. pull = 시위를 당긴 만큼
const BASE = { Torso: [0.04, -0.3, 0], Head: [-0.02, 0.26, 0], HL: [0.4, 0.86, 0.3], HR: [-0.36, 0.8, 0.14], Bow: [0.35, 0.1, -0.5], Thigh_L: [-0.12, 0, 0.1], Thigh_R: [0.08, 0, -0.1], Shin_L: [0.1, 0, -0.06], Shin_R: [0.1, 0, 0.06], pull: 0 };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.006, Torso: [0.04 + s * 0.015, -0.3, 0], Head: [-0.02 - s * 0.01, 0.26 + c * 0.06, 0], HL: [0.4, 0.86 + c * 0.012, 0.3], HR: [-0.36, 0.8 + s * 0.01, 0.14] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.045, Hip: [0.04, s * 0.1, s * 0.03], Torso: [0.22, -s * 0.18 - 0.1, -s * 0.03], Head: [-0.17, s * 0.09 + 0.08, 0], HL: [0.4, 0.93 - s * 0.03, 0.3 - s * 0.1], HR: [-0.32, 0.93 - s * 0.07, 0.12 + s * 0.26], Bow: [0.75, 0.15, -0.75], Thigh_L: [-s * 0.9 - 0.12, 0, 0.03], Thigh_R: [s * 0.9 - 0.12, 0, -0.03], Shin_L: [0.3 + Math.max(0, c) * 1.0, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 1.0, 0, 0] }); };
// 한 자세의 모든 뼈 회전. 팔은 두 마디를 굽혀 손을 그 자리에 놓아요
function solve(THREE, p) {
  const Q = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(e || [0, 0, 0]))), v = (n) => new THREE.Vector3(JOINT[n][1], JOINT[n][2], JOINT[n][3]), out = {}, get = (k) => p[k] || BASE[k];
  for (const n of ['Hip', 'Torso', 'Head', 'Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R']) out[n] = Q(get(n)); for (const n of ['StrU', 'StrD', 'Arrow']) out[n] = Q(); const W = out.Torso, base = v('Torso');
  for (const [E, s] of [['_L', 1], ['_R', -1]]) {
    const S0 = v('Arm' + E), E0 = v('Fore' + E), H0 = new THREE.Vector3(0.4 * s, 0.71, 0.02), S = S0.clone().sub(base).applyQuaternion(W).add(base), T = new THREE.Vector3(...get(E === '_L' ? 'HL' : 'HR')), a = E0.distanceTo(S0), b = H0.distanceTo(E0), d = T.clone().sub(S), L = Math.min(a + b - 0.004, Math.max(0.12, d.length())); d.normalize();
    const pole = new THREE.Vector3(...(get('P' + E) || [s * 0.9, -0.7, -0.6])); pole.addScaledVector(d, -pole.dot(d)).normalize(); const k = (a * a + L * L - b * b) / (2 * L), el = S.clone().addScaledVector(d, k).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - k * k))), hand = S.clone().addScaledVector(d, L);
    const inv = W.clone().invert(), q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S0).normalize(), el.clone().sub(S).normalize().applyQuaternion(inv)), W1 = W.clone().multiply(q1), q2 = new THREE.Quaternion().setFromUnitVectors(H0.clone().sub(E0).normalize(), hand.clone().sub(el).normalize().applyQuaternion(W1.clone().invert())); out['Arm' + E] = q1; out['Fore' + E] = q2; if (s > 0) out.Bow = W1.multiply(q2).invert().multiply(Q(get('Bow')));
  }
  return out;
}
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [];
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2), q = solve(THREE, p); for (const n of NAMES) q[n].toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.5, 0, 0.12], Thigh_R: [0.34, 0, -0.14], Shin_L: [0.42, 0, 0], Shin_R: [0.22, 0, 0] }, AIM = { h: -0.03, Torso: [0.03, -0.95, 0], Head: [0, 0.9, 0], HL: [0.05, 1.23, 0.78], Bow: [0, 0, -0.12], P_L: [0.7, -0.8, 0], P_R: [-1, 0.25, -0.5], ...LOW };
const PULL = { ...AIM, HR: [0.03, 1.22, 0.24], pull: 0.4 }, FREE = { ...AIM, h: -0.04, Torso: [-0.05, -1.05, 0], Head: [0.02, 1.0, 0], HR: [-0.3, 1.24, -0.12], pull: -0.05 };
const SKY = { h: 0.02, Torso: [-0.22, -0.55, 0], Head: [-0.25, 0.45, 0], HL: [0.3, 1.66, 0.32], HR: [-0.38, 1.05, 0.16], Bow: [-0.5, 0, -0.35], P_L: [0.8, -0.3, 0], ...LOW }, REACH = { ...pose({}), Torso: [0.08, 0.2, 0], Head: [0, -0.15, 0], HR: [-0.2, 1.42, -0.2], P_R: [-1, 0.6, 0.2], ...LOW };
// [시각, 자세(없으면 평소 자세)] — 화살은 누르자마자 나가서, 당기는 동작은 아주 짧게 보여 줘요
const MOVES = { 1: [[0, null], [0.05, PULL], [0.085, FREE], [0.24, AIM], [0.44, null]], ult: [[0, null], [0.12, SKY], [0.46, SKY], [0.66, null]], load: [[0, null], [0.1, REACH], [0.3, REACH], [0.5, null]], aim: [[0, null], [0.35, PULL], [9, PULL], [9.1, null]] };
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], B = D.bones, hip = B.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) { D.from = D.was; D.fromP = D.pull || 0; } D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4;
  if (!D.undo) { const l = NAMES.map((n) => [B[n], B[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; B.StrU.scale.y = B.StrD.scale.y = 1; B.Arrow.scale.setScalar(0.0001); }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = b === FREE ? Math.sqrt(u) : u * u * (3 - 2 * u), C1 = D.poses || (D.poses = new Map()), at = (p) => { if (!C1.has(p)) C1.set(p, solve(THREE, p)); return C1.get(p); }, qa = a ? at(a) : i === 1 && D.from ? D.from : null, qb = b ? at(b) : null, q = new THREE.Quaternion();
  for (const n of NAMES) { q.copy(qa ? qa[n] : B[n].quaternion).slerp(qb ? qb[n] : B[n].quaternion, k); if (!(walk && /Thigh|Shin/.test(n))) B[n].quaternion.copy(q); now[n] = B[n].quaternion.clone(); } D.was = now;
  const y = hip.position.y, h = (p) => (p ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; const pa = a ? a.pull || 0 : i === 1 && D.from ? D.fromP : 0, pull = D.pull = pa + ((b && b.pull || 0) - pa) * k, c = Math.hypot(pull, HALF) / HALF, w = Math.atan2(pull, HALF);
  B.StrU.rotation.x = w; B.StrD.rotation.x = -w; B.StrU.scale.y = B.StrD.scale.y = c; now.StrU = B.StrU.quaternion.clone(); now.StrD = B.StrD.quaternion.clone(); // 시위와 메긴 화살
  if (b === PULL) { B.Arrow.scale.setScalar(1); B.Arrow.position.z = JOINT.Arrow[3] - JOINT.Bow[3] - pull; B.Arrow.children.forEach((o, j) => { o.visible = j === (D.ar || 0); }); } else B.Arrow.scale.setScalar(0.0001);
  return true;
}
