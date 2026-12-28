// 블랙 재규어 모델: 검은 갑옷에 보랏빛 점무늬가 빛나는 재규어 싸움꾼. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 팔은 각도 대신 손이 갈 자리(몸 기준 좌표)를 적으면 알아서 굽혀요
import { Bag, pack, skin } from './captain.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.8, 0], Torso: ['Hip', 0, 0.9, 0], Head: ['Torso', 0, 1.33, 0.03],
  Arm_L: ['Torso', 0.27, 1.21, 0], Fore_L: ['Arm_L', 0.37, 0.97, 0], Arm_R: ['Torso', -0.27, 1.21, 0], Fore_R: ['Arm_R', -0.37, 0.97, 0], Blade_L: ['Fore_L', 0.41, 0.66, 0.03], Blade_R: ['Fore_R', -0.41, 0.66, 0.03],
  Thigh_L: ['Hip', 0.13, 0.76, 0], Shin_L: ['Thigh_L', 0.17, 0.44, 0.03], Thigh_R: ['Hip', -0.13, 0.76, 0], Shin_R: ['Thigh_R', -0.17, 0.44, 0.03],
  Tail1: ['Hip', 0, 0.86, -0.14], Tail2: ['Tail1', 0, 0.72, -0.44], Tail3: ['Tail2', 0, 0.86, -0.74]
};
const NAMES = Object.keys(JOINT);
const C = { suit: 0x1d1a2b, deep: 0x121019, plate: 0x34304a, edge: 0x4a4468, glow: 0xb044ff, light: 0xe6b0ff, fur: 0x2a2030, tan: 0xb8743c, cream: 0xf0c08a, brown: 0x5e3520, eye: 0xffa51e, ink: 0x0b0911, white: 0xfffaf2, mouth: 0x7a1f38, tongue: 0xf0708a, steel: 0x8d8aa6 };

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 18, 12), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]), G = { line: 0, glow: 0.9 };
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()); B.put(g, col, undefined, undefined, undefined, { ...o, m: new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)) }); };
  const wire = (B, l, r = 0.0085, col = C.glow) => { for (let i = 1; i < l.length; i++) tube(B, l[i - 1], l[i], r, r, col, G, 5); };
  // 타원체 겉면의 한 점 (중심, 반지름, 옆각, 높이각)
  const on = (c, r, a, e, k = 1.02) => [c[0] + Math.sin(a) * Math.cos(e) * r[0] * k, c[1] + Math.sin(e) * r[1] * k, c[2] + Math.cos(a) * Math.cos(e) * r[2] * k];
  // 재규어 점무늬: 끊어진 고리 하나와 가운데 점
  const spot = (B, c, r, a, e, s, dotted = 1) => { for (let i = 0; i < 3; i++) { const l = []; for (let j = 0; j <= 3; j++) { const t = (i * 2.094 + j * 0.45 + a) , v = 0.85 + 0.2 * Math.sin(i * 5 + a * 3); l.push(on(c, r, a + Math.cos(t) * s * v, e + Math.sin(t) * s * v, 1.012)); } wire(B, l, 0.0072); } if (dotted) B.put(low, C.light, on(c, r, a, e, 1.0), [0.011, 0.011, 0.011], undefined, G); };
  const T = P.Torso, H = P.Hip, M = P.Head;
  // ----- 몸통 -----
  T.put(ball, C.suit, [0, 1.13, 0], [0.235, 0.18, 0.16]); T.put(ball, C.suit, [0, 0.99, 0], [0.172, 0.17, 0.132]); tube(T, [0, 1.24, 0], [0, 1.36, 0.02], 0.1, 0.095, C.deep);
  for (const s of [1, -1]) { T.put(ball, C.plate, [s * 0.098, 1.165, 0.085], [0.112, 0.092, 0.085], [0, s * 0.3, 0]); for (let i = 0; i < 3; i++) T.put(low, C.plate, [s * 0.047, 1.05 - i * 0.062, 0.123 - i * 0.004], [0.045, 0.031, 0.024], undefined, { line: 0.005 }); wire(T, [[s * 0.195, 1.225, 0.115], [s * 0.115, 1.095, 0.176], [s * 0.105, 1.0, 0.137], [s * 0.15, 0.93, 0.085]]); wire(T, [[s * 0.2, 1.12, 0.09], [s * 0.165, 1.03, 0.1], [s * 0.17, 0.95, 0.05]], 0.0065); }
  for (const [x, l] of [[-0.05, 0.085], [0, 0.12], [0.05, 0.085]]) tube(T, [x + 0.022, 1.165 + l / 2, 0.18], [x - 0.022, 1.165 - l / 2, 0.184], 0.004, 0.013, C.light, G, 5); // 가슴의 발톱 자국
  T.put(new THREE.TorusGeometry(1, 0.2, 7, 22), C.edge, [0, 1.285, 0.005], [0.13, 0.12, 0.14], [Math.PI / 2 + 0.1, 0, 0], { line: 0.008 }); T.put(new THREE.OctahedronGeometry(0.038), C.glow, [0, 1.265, 0.158], [1, 1.2, 0.6], undefined, { line: 0.006, glow: 0.95 }); // 목걸이 대신 두꺼운 목 보호대와 보석
  spot(T, [0, 1.13, 0], [0.235, 0.18, 0.16], 2.6, 0.3, 0.26); spot(T, [0, 1.13, 0], [0.235, 0.18, 0.16], -2.6, 0.3, 0.26); spot(T, [0, 1.13, 0], [0.235, 0.18, 0.16], 3.14, -0.35, 0.24); wire(T, [[0, 1.27, -0.12], [0, 1.1, -0.166], [0, 0.92, -0.125]], 0.007);
  // ----- 허리: 띠와 작은 주머니 -----
  H.put(ball, C.suit, [0, 0.81, 0], [0.182, 0.1, 0.138]); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.edge, [0, 0.885, 0], [0.19, 0.055, 0.146]); H.put(new THREE.CylinderGeometry(1, 0.8, 1, 6), C.plate, [0, 0.885, 0.147], [0.052, 0.035, 0.044], [Math.PI / 2, 0, 0], { line: 0.007 }); H.put(new THREE.OctahedronGeometry(0.022), C.glow, [0, 0.885, 0.168], [1, 1, 0.5], undefined, G);
  for (const [a, w] of [[0.75, 0.07], [-0.75, 0.07], [1.35, 0.08], [-1.35, 0.08], [2.2, 0.07]]) { const x = Math.sin(a) * 0.196, z = Math.cos(a) * 0.152; H.put(box, C.plate, [x, 0.865, z], [w, 0.092, 0.05], [0, a, 0], { line: 0.008 }); H.put(box, C.steel, [Math.sin(a) * 0.222, 0.882, Math.cos(a) * 0.178], [0.018, 0.018, 0.01], [0, a, 0], { line: 0.003 }); }
  // ----- 팔과 다리 -----
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], K = P['Blade' + E], q = (x, y, z) => [x * s, y, z];
    A.put(ball, C.plate, q(0.305, 1.225, 0), [0.122, 0.108, 0.122], [0, 0, -s * 0.25]); A.put(ball, C.edge, q(0.33, 1.265, 0), [0.088, 0.07, 0.092], [0, 0, -s * 0.4], { line: 0.008 }); wire(A, [q(0.24, 1.3, 0.08), q(0.345, 1.275, 0.105), q(0.42, 1.2, 0.05), q(0.42, 1.19, -0.05), q(0.34, 1.27, -0.105)], 0.009); tube(A, q(0.315, 1.17, 0), q(0.366, 0.98, 0), 0.077, 0.066, C.suit); wire(A, [q(0.36, 1.13, 0.068), q(0.375, 1.06, 0.068), q(0.35, 1.01, 0.066)], 0.007);
    F.put(ball, C.plate, q(0.372, 0.97, -0.012), [0.07, 0.068, 0.074]); tube(F, q(0.402, 0.76, 0.012), q(0.374, 0.945, 0), 0.07, 0.088, C.plate); tube(F, q(0.402, 0.755, 0.012), q(0.398, 0.79, 0.01), 0.083, 0.083, C.edge, { line: 0.006 }); for (const [z, y] of [[0.078, 0.87], [-0.06, 0.87]]) wire(F, [q(0.42, 0.94, z * 0.8), q(0.4, y, z + 0.008), q(0.43, 0.8, z * 0.9)], 0.0075); F.put(new THREE.ConeGeometry(0.04, 0.15, 4), C.edge, q(0.452, 0.9, -0.03), [0.5, 1, 1], [0, 0, -s * 0.35], { line: 0.007 }); // 팔꿈치 지느러미
    F.put(ball, C.suit, q(0.408, 0.7, 0.022), [0.07, 0.066, 0.082]); for (let i = 0; i < 4; i++) { const z = -0.046 + i * 0.044; tube(F, q(0.414, 0.675, z), q(0.424, 0.612, z + 0.012), 0.026, 0.021, C.plate, { line: 0.005 }, 7); F.put(new THREE.ConeGeometry(0.0145, 0.085, 6), C.light, q(0.416, 0.572, z + 0.018), undefined, [Math.PI - 0.15, 0, s * 0.18], { line: 0.004, glow: 0.8 }); } tube(F, q(0.372, 0.7, 0.07), q(0.345, 0.645, 0.095), 0.024, 0.019, C.plate, { line: 0.005 }, 7); F.put(new THREE.ConeGeometry(0.013, 0.07, 6), C.light, q(0.332, 0.612, 0.106), undefined, [Math.PI - 0.3, 0, -s * 0.3], { line: 0.004, glow: 0.8 });
    // 에너지 발톱: 때릴 때 길게 솟아요
    for (let i = 0; i < 3; i++) { const z = -0.035 + i * 0.055, l = [0, 1, 2, 3, 4, 5].map((k) => q(0.415 - k * k * 0.0068, 0.64 - k * 0.088, z + k * 0.011 + k * k * 0.004)); for (let k = 0; k < 5; k++) tube(K, l[k], l[k + 1], 0.021 - k * 0.0038, 0.0172 - k * 0.0038, k < 3 ? C.glow : C.light, { line: 0, glow: 1 }, 5); }
    tube(U, q(0.128, 0.79, 0), q(0.168, 0.46, 0.012), 0.112, 0.08, C.suit); U.put(ball, C.plate, q(0.175, 0.665, 0.04), [0.07, 0.115, 0.082], [0, s * 0.4, s * 0.1], { line: 0.009 }); wire(U, [q(0.12, 0.74, 0.112), q(0.165, 0.64, 0.125), q(0.215, 0.7, 0.085)], 0.0075); wire(U, [q(0.155, 0.6, 0.107), q(0.17, 0.53, 0.09)], 0.0075); tube(U, q(0.153, 0.565, 0.007), q(0.158, 0.535, 0.008), 0.1, 0.095, C.edge, { line: 0.006 });
    L.put(ball, C.suit, q(0.17, 0.44, 0.02), [0.084, 0.08, 0.086]); L.put(new THREE.CylinderGeometry(1, 0.72, 1, 6), C.plate, q(0.174, 0.45, 0.09), [0.07, 0.05, 0.09], [Math.PI / 2 - 0.1, 0, 0], { line: 0.009 }); wire(L, [q(0.174, 0.51, 0.115), q(0.132, 0.45, 0.112), q(0.174, 0.39, 0.108), q(0.216, 0.45, 0.112), q(0.174, 0.51, 0.115)], 0.008); tube(L, q(0.182, 0.13, 0.005), q(0.174, 0.38, 0.005), 0.076, 0.092, C.plate); wire(L, [q(0.176, 0.35, 0.097), q(0.15, 0.25, 0.085), q(0.18, 0.15, 0.08)], 0.0075); wire(L, [q(0.262, 0.33, 0.01), q(0.262, 0.2, 0.01)], 0.0075); tube(L, q(0.183, 0.13, 0.005), q(0.182, 0.165, 0.005), 0.09, 0.09, C.edge, { line: 0.006 });
    L.put(ball, C.suit, q(0.19, 0.068, 0.06), [0.092, 0.07, 0.145]); L.put(ball, C.plate, q(0.19, 0.095, 0.05), [0.075, 0.055, 0.1], undefined, { line: 0.007 }); for (let i = 0; i < 3; i++) { const x = 0.19 + (i - 1) * 0.056; L.put(ball, C.suit, q(x, 0.045, 0.18), [0.032, 0.036, 0.046], undefined, { line: 0.007 }); L.put(new THREE.ConeGeometry(0.0155, 0.08, 6), C.light, q(x, 0.036, 0.244), undefined, [Math.PI / 2 + 0.25, 0, 0], { line: 0.004, glow: 0.75 }); }
  }
  // ----- 꼬리: 마디 갑옷과 털 뭉치 -----
  const tail = [[0, 0.86, -0.14], [0, 0.76, -0.28], [0, 0.72, -0.44], [0, 0.75, -0.6], [0, 0.86, -0.74], [0, 1.0, -0.83], [0, 1.15, -0.87]], TB = [P.Tail1, P.Tail1, P.Tail2, P.Tail2, P.Tail3, P.Tail3];
  for (let i = 0; i < 6; i++) { const r = 0.05 - i * 0.003, a = tail[i], b = tail[i + 1], m = a.map((v, k) => v * 0.55 + b[k] * 0.45), n = a.map((v, k) => v * 0.45 + b[k] * 0.55); tube(TB[i], a, b, r, r - 0.003, C.suit, { line: 0.009 }); TB[i].put(ball, C.suit, b, [r, r, r]); tube(TB[i], a.map((v, k) => v * 0.7 + b[k] * 0.3), a.map((v, k) => v * 0.3 + b[k] * 0.7), r + 0.013, r + 0.011, C.plate, { line: 0.007 }); tube(TB[i], m, n, r + 0.017, r + 0.016, C.glow, G); }
  P.Tail3.put(ball, C.fur, [0, 1.22, -0.88], [0.075, 0.12, 0.075]); for (let i = 0; i < 7; i++) { const a = i * 0.9; P.Tail3.put(new THREE.ConeGeometry(0.036, 0.19, 5), i % 2 ? C.fur : C.brown, [Math.cos(a) * 0.035, 1.31, -0.88 + Math.sin(a) * 0.035], undefined, [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], { line: 0.008 }); }
  // ----- 머리: 귀 달린 투구, 호박색 눈, 갈색 주둥이 -----
  const hc = [0, 1.6, 0.01], hr = [0.285, 0.255, 0.255]; M.put(ball, C.suit, hc, hr); M.put(ball, C.suit, [0, 1.48, 0.06], [0.215, 0.13, 0.19]);
  for (const s of [1, -1]) {
    M.put(new THREE.ConeGeometry(0.112, 0.24, 4), C.suit, [s * 0.19, 1.86, -0.02], [1, 1, 0.55], [-0.12, s * 0.35, -s * 0.36], { line: 0.012 }); M.put(new THREE.ConeGeometry(0.066, 0.165, 4), 0x6b3fae, [s * 0.183, 1.842, 0.026], [1, 1, 0.3], [-0.12, s * 0.35, -s * 0.36], { line: 0, glow: 0.35 });
    // 볼 옆 털
    for (const [y, r, l] of [[1.6, 0.35, 0.17], [1.535, 0.0, 0.19], [1.465, -0.4, 0.17]]) { M.put(new THREE.ConeGeometry(0.052, l, 5), C.fur, [s * 0.292, y, -0.02], [1, 1, 0.6], [0, 0, -s * (Math.PI / 2 - r)], { line: 0.009 }); M.put(new THREE.ConeGeometry(0.03, l * 0.75, 5), C.brown, [s * 0.295, y + 0.01, 0.012], [1, 1, 0.5], [0, 0, -s * (Math.PI / 2 - r)], { line: 0 }); }
    // 눈: 치켜 올라간 테두리, 흰자 없이 호박색, 세로 눈동자
    M.put(ball, C.ink, [s * 0.118, 1.605, 0.208], [0.09, 0.066, 0.045], [0, s * 0.42, s * 0.3], { line: 0.006 }); M.put(ball, C.eye, [s * 0.119, 1.6, 0.224], [0.073, 0.05, 0.04], [0, s * 0.42, s * 0.3], { line: 0, glow: 0.75 }); M.put(low, 0xffdc66, [s * 0.121, 1.582, 0.247], [0.044, 0.02, 0.018], [0, s * 0.42, s * 0.3], { line: 0, glow: 0.9 }); M.put(ball, C.ink, [s * 0.112, 1.602, 0.256], [0.0135, 0.04, 0.013], [0, s * 0.35, s * 0.08], { line: 0 }); M.put(low, 0xffffff, [s * 0.112 + 0.02, 1.622, 0.265], [0.0105, 0.0105, 0.007], undefined, { line: 0, glow: 1 });
    M.put(box, C.plate, [s * 0.122, 1.674, 0.222], [0.17, 0.036, 0.055], [0.1, s * 0.45, s * 0.42], { line: 0.008 }); wire(M, [[s * 0.036, 1.637, 0.268], [s * 0.12, 1.698, 0.248], [s * 0.222, 1.728, 0.166]], 0.0085); wire(M, [[s * 0.208, 1.625, 0.187], [s * 0.2, 1.53, 0.19], [s * 0.155, 1.47, 0.212]], 0.008); // 눈썹 갑옷과 볼 줄
    // 주둥이
    M.put(ball, C.cream, [s * 0.048, 1.502, 0.262], [0.066, 0.05, 0.056], undefined, { line: 0.008 }); for (const [a, b] of [[0.07, 1.507], [0.082, 1.49], [0.066, 1.485]]) M.put(low, C.brown, [s * a, b, 0.31], [0.0055, 0.0055, 0.004], undefined, { line: 0 }); for (const [y, r] of [[1.522, 0.14], [1.5, -0.04], [1.478, -0.22]]) tube(M, [s * 0.085, y - 0.008, 0.292], [s * 0.29, y + r * 0.24, 0.255], 0.0038, 0.0018, 0xffcf8a, { line: 0 }, 4); // 수염
    M.put(new THREE.ConeGeometry(0.0155, 0.062, 7), C.white, [s * 0.052, 1.437, 0.272], undefined, [Math.PI, 0, 0], { line: 0.004 }); M.put(new THREE.ConeGeometry(0.0115, 0.036, 7), C.white, [s * 0.036, 1.388, 0.262], undefined, undefined, { line: 0.004 });
    for (const [a, e, z] of [[0.42, 0.98, 0.15], [1.35, 0.62, 0.17], [1.9, 0.12, 0.2], [2.5, 0.6, 0.2], [2.6, -0.08, 0.2]]) spot(M, hc, hr, s * a, e, z);
  }
  M.put(ball, C.tan, [0, 1.54, 0.25], [0.052, 0.062, 0.05], undefined, { line: 0.006 }); M.put(ball, C.ink, [0, 1.542, 0.302], [0.034, 0.022, 0.02], undefined, { line: 0.004 }); M.put(low, 0x9a90b0, [0.008, 1.55, 0.318], [0.011, 0.006, 0.005], undefined, { line: 0, glow: 0.4 }); // 코
  M.put(ball, C.mouth, [0, 1.43, 0.218], [0.075, 0.05, 0.055], undefined, { line: 0.006 }); M.put(low, C.tongue, [0, 1.405, 0.245], [0.042, 0.018, 0.034], undefined, { line: 0 }); M.put(ball, C.tan, [0, 1.372, 0.205], [0.082, 0.036, 0.07], [0.2, 0, 0], { line: 0.008 }); M.put(low, C.cream, [0, 1.365, 0.245], [0.046, 0.022, 0.03], undefined, { line: 0 }); // 벌린 입과 턱
  wire(M, [on(hc, hr, 0, 0.42), on(hc, hr, 0, 0.75), on(hc, hr, 0, 1.1), [0, 1.862, -0.03], on(hc, hr, Math.PI, 1.0), on(hc, hr, Math.PI, 0.5)], 0.0105); for (const s of [1, -1]) wire(M, [on(hc, hr, s * 0.2, 0.5), on(hc, hr, s * 0.38, 0.72), on(hc, hr, s * 0.7, 0.98)], 0.0085); // 이마 줄
  return P;
}

let MAT = null;
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = MAT = skin(THREE);
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0], bl = n.startsWith('Blade'); b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = !bl; m.frustumCulled = false; b.add(m); if (bl) b.scale.setScalar(0.0001); }
  return { scene: S, idle: clip(THREE, 'idle', 2.4, 16, idle), run: clip(THREE, 'run', 0.56, 16, run), strike };
}

// ----- 동작 -----
const BASE = { Torso: [0.16, 0.12, 0], Head: [-0.12, -0.1, 0], HL: [0.42, 0.93, 0.3], HR: [-0.42, 0.88, 0.26], Thigh_L: [-0.34, 0, 0.16], Thigh_R: [0.02, 0, -0.16], Shin_L: [0.42, 0, -0.1], Shin_R: [0.3, 0, 0.1], Tail1: [0, 0.35, 0], Tail2: [0, 0.35, 0], Tail3: [0, 0.3, 0] };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.9); return pose({ h: -0.05 + s * 0.008, Torso: [0.16 + s * 0.02, 0.12, 0], Head: [-0.12 - s * 0.015, -0.1 + c * 0.05, 0], HL: [0.42, 0.93 + c * 0.016, 0.3], HR: [-0.42, 0.88 + s * 0.016, 0.26], Tail1: [s * 0.06, 0.35 * c, 0], Tail2: [0, 0.45 * Math.sin(a - 1.2), 0], Tail3: [0.1 * s, 0.5 * Math.sin(a - 1.9), 0] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.07 + Math.abs(c) * 0.06, Hip: [0.1, s * 0.12, s * 0.03], Torso: [0.42, -s * 0.26, -s * 0.04], Head: [-0.42, s * 0.14, 0], HL: [0.36, 0.93 - s * 0.06, 0.1 - s * 0.36], HR: [-0.36, 0.93 + s * 0.06, 0.1 + s * 0.36], Thigh_L: [s * 1.05 - 0.2, 0, 0.05], Thigh_R: [-s * 1.05 - 0.2, 0, -0.05], Shin_L: [0.35 + Math.max(0, -c) * 1.2, 0, 0], Shin_R: [0.35 + Math.max(0, c) * 1.2, 0, 0], Tail1: [-0.35 + c * 0.1, s * 0.2, 0], Tail2: [0.15, s * 0.3, 0], Tail3: [0.2 - c * 0.15, Math.sin(a - 0.8) * 0.4, 0] }); };
// 한 자세의 모든 뼈 회전. 팔은 두 마디를 굽혀 손을 그 자리에 놓고, 손목은 앞을 할퀴는 쪽으로 돌려요
function solve(THREE, p) {
  const Q = (e) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...(e || [0, 0, 0]))), v = (n) => new THREE.Vector3(JOINT[n][1], JOINT[n][2], JOINT[n][3]), out = {}, get = (k) => p[k] || BASE[k];
  for (const n of ['Hip', 'Torso', 'Head', 'Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R', 'Tail1', 'Tail2', 'Tail3']) out[n] = Q(get(n)); const W = out.Torso, base = v('Torso');
  for (const [E, s] of [['_L', 1], ['_R', -1]]) {
    const S0 = v('Arm' + E), E0 = v('Fore' + E), H0 = v('Blade' + E), S = S0.clone().sub(base).applyQuaternion(W).add(base), T = new THREE.Vector3(...get(s > 0 ? 'HL' : 'HR')), a = E0.distanceTo(S0), b = H0.distanceTo(E0), d = T.clone().sub(S), L = Math.min(a + b - 0.004, Math.max(0.14, d.length())); d.normalize();
    const pole = new THREE.Vector3(...(get('P' + E) || [s * 1.0, -0.6, -0.5])); pole.addScaledVector(d, -pole.dot(d)).normalize(); const k = (a * a + L * L - b * b) / (2 * L), el = S.clone().addScaledVector(d, k).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - k * k))), hand = S.clone().addScaledVector(d, L);
    const inv = W.clone().invert(), q1 = new THREE.Quaternion().setFromUnitVectors(E0.clone().sub(S0).normalize(), el.clone().sub(S).normalize().applyQuaternion(inv)), W1 = W.clone().multiply(q1); out['Arm' + E] = q1; out['Fore' + E] = new THREE.Quaternion().setFromUnitVectors(H0.clone().sub(E0).normalize(), hand.clone().sub(el).normalize().applyQuaternion(W1.clone().invert())); out['Blade' + E] = Q();
  }
  return out;
}
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [];
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2), q = solve(THREE, p); for (const n of NAMES) q[n].toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const STEP = { Thigh_L: [-0.75, 0, 0.12], Shin_L: [0.6, 0, 0], Thigh_R: [0.55, 0, -0.14], Shin_R: [0.35, 0, 0] };
const mir = (p) => { const f = (a) => a && [a[0], -a[1], -a[2]], g = (a) => a && [-a[0], a[1], a[2]], o = { ...p, Torso: f(p.Torso), Head: f(p.Head), HL: g(p.HR), HR: g(p.HL), Thigh_L: f(p.Thigh_R), Thigh_R: f(p.Thigh_L), Shin_L: f(p.Shin_R), Shin_R: f(p.Shin_L) }; for (const k in o) if (!o[k]) delete o[k]; return o; };
const UP = { h: -0.05, Torso: [-0.12, -0.75, 0], Head: [0.05, 0.6, 0], HR: [-0.5, 1.6, -0.02], HL: [0.4, 0.95, 0.3], ...STEP }, CUT = { h: -0.12, Torso: [0.42, 0.75, 0], Head: [-0.3, -0.55, 0], HR: [0.2, 0.85, 0.56], HL: [0.5, 0.95, -0.08], ...STEP };
const CROUCH = { h: -0.26, Torso: [0.65, 0, 0], Head: [-0.6, 0, 0], HL: [0.4, 0.62, 0.42], HR: [-0.4, 0.62, 0.42], Thigh_L: [-1.25, 0, 0.3], Thigh_R: [-1.0, 0, -0.3], Shin_L: [1.7, 0, 0], Shin_R: [1.6, 0, 0], Tail1: [-0.5, 0, 0] }, LEAP = { h: 0.12, Torso: [0.55, 0, 0], Head: [-0.6, 0, 0], HL: [0.4, 1.55, 0.42], HR: [-0.4, 1.55, 0.42], Thigh_L: [-0.9, 0, 0.12], Shin_L: [1.3, 0, 0], Thigh_R: [0.7, 0, -0.12], Shin_R: [0.6, 0, 0], Tail1: [-0.6, 0, 0] }, RIP = { h: -0.2, Torso: [0.75, 0, 0], Head: [-0.6, 0, 0], HL: [0.22, 0.66, 0.6], HR: [-0.22, 0.66, 0.6], Thigh_L: [-1.1, 0, 0.3], Thigh_R: [-0.7, 0, -0.3], Shin_L: [1.4, 0, 0], Shin_R: [1.3, 0, 0] }, ROAR = { h: -0.02, Torso: [-0.25, 0, 0], Head: [-0.4, 0, 0], HL: [0.55, 1.12, 0.28], HR: [-0.55, 1.12, 0.28], Thigh_L: [-0.2, 0, 0.26], Thigh_R: [-0.2, 0, -0.26], Shin_L: [0.3, 0, 0], Shin_R: [0.3, 0, 0] };
// [시각, 자세(없으면 평소 자세), 에너지 발톱 길이 왼쪽·오른쪽]
const MOVES = { 1: [[0, null, 0, 0], [0.07, UP, 0, 0.8], [0.17, CUT, 0, 1], [0.27, CUT, 0, 0.8], [0.44, null, 0, 0]], 2: [[0, null, 0, 0], [0.07, mir(UP), 0.8, 0], [0.17, mir(CUT), 1, 0], [0.27, mir(CUT), 0.8, 0], [0.44, null, 0, 0]], leap: [[0, null, 0, 0], [0.12, CROUCH, 0.3, 0.3], [0.24, LEAP, 1.2, 1.2], [0.5, LEAP, 1.2, 1.2], [0.6, RIP, 1.3, 1.3], [0.8, RIP, 1, 1], [1.02, null, 0, 0]], ult: [[0, null, 0, 0], [0.16, CROUCH, 0.4, 0.4], [0.34, ROAR, 1.4, 1.4], [0.85, ROAR, 1.4, 1.4], [1.1, null, 0, 0]] };
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], B = D.bones, hip = B.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4 && (m === 1 || m === 2);
  if (!D.undo) { const l = NAMES.map((n) => [B[n], B[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; B.Blade_L.scale.setScalar(0.0001); B.Blade_R.scale.setScalar(0.0001); }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a, al, ar] = K[i - 1], [t1, b, bl, br] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = b === CUT || b === RIP || m === 2 && i === 2 ? 1 - (1 - u) ** 3 : u * u * (3 - 2 * u), C1 = D.poses || (D.poses = new Map()), at = (p) => { if (!C1.has(p)) C1.set(p, solve(THREE, p)); return C1.get(p); }, qa = a ? at(a) : i === 1 && D.from ? D.from : null, qb = b ? at(b) : null, q = new THREE.Quaternion();
  for (const n of NAMES) { q.copy(qa ? qa[n] : B[n].quaternion).slerp(qb ? qb[n] : B[n].quaternion, k); if (!(walk && /Thigh|Shin/.test(n))) B[n].quaternion.copy(q); now[n] = B[n].quaternion.clone(); } D.was = now;
  const y = hip.position.y, h = (p) => (p ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; B.Blade_L.scale.setScalar(Math.max(0.0001, al + (bl - al) * k)); B.Blade_R.scale.setScalar(Math.max(0.0001, ar + (br - ar) * k)); return true;
}
