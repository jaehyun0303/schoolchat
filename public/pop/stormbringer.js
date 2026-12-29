// 스톰브링어 모델: 번개 도끼와 육각 방패를 든 폭풍의 전사. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 도끼는 오른손(-x), 방패는 왼팔(+x)에 들어요. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
import { Bag, pack } from './captain.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.78, 0], Torso: ['Hip', 0, 0.88, 0], Head: ['Torso', 0, 1.33, 0.02], Cape: ['Torso', 0, 1.3, -0.15], Cloth: ['Hip', 0, 0.84, 0.17],
  Arm_L: ['Torso', 0.35, 1.23, 0], Fore_L: ['Arm_L', 0.47, 0.98, 0], Shield: ['Fore_L', 0.52, 0.76, 0.02], Arm_R: ['Torso', -0.35, 1.23, 0], Fore_R: ['Arm_R', -0.47, 0.98, 0], Axe: ['Fore_R', -0.5, 0.71, 0.03],
  Thigh_L: ['Hip', 0.14, 0.74, 0], Shin_L: ['Thigh_L', 0.18, 0.43, 0.02], Thigh_R: ['Hip', -0.14, 0.74, 0], Shin_R: ['Thigh_R', -0.18, 0.43, 0.02]
};
const NAMES = Object.keys(JOINT);
const C = { navy: 0x2f3f66, deep: 0x1d2742, plate: 0x3b4d7a, red: 0xc22f3f, wine: 0x8a1f2d, steel: 0xc4cfdd, iron: 0x8793a6, gold: 0xe2aa3e, bolt: 0xffd23c, skin: 0xf6b98a, blush: 0xe29a6d, hair: 0xffc63f, hairD: 0xe59a22, leather: 0x8a5530, bark: 0x5f3a22, glove: 0x2b2f3e, ice: 0x8fe9ff, blue: 0x36b8ff, white: 0xf3f7fc, ink: 0x0d1424 };

const shape = (THREE, l, depth, bevel = 0.012) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(l.map((v) => new THREE.Vector2(...v))), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1, steps: 1 }); g.translate(0, 0, -depth / 2); return g; };
const bolt = (THREE, d = 0.12) => shape(THREE, [[0.1, 0.5], [-0.24, -0.06], [-0.02, -0.03], [-0.12, -0.5], [0.25, 0.1], [0.03, 0.08]].reverse(), d, 0.02); // 번개 무늬. 높이 1

// ----- 도끼: 손잡이는 위(+y), 큰 날은 -x, 번개 무늬는 앞뒤. 손으로 잡는 곳이 원점 -----
function axe(THREE, B, m = null) {
  const o = { m }, cyl = (r0, r1, h, s = 10) => new THREE.CylinderGeometry(r1, r0, h, s), box = new THREE.BoxGeometry(1, 1, 1), Y = 0.47;
  B.put(cyl(0.031, 0.028, 0.62), C.leather, [0, 0.13, 0], undefined, undefined, { ...o, line: 0.01 }); for (let i = 0; i < 7; i++) B.put(new THREE.TorusGeometry(0.032, 0.008, 5, 10), C.bark, [0, -0.13 + i * 0.07, 0], undefined, [Math.PI / 2 + 0.28, 0, 0], { ...o, line: 0 });
  B.put(cyl(0.048, 0.04, 0.07, 6), C.steel, [0, -0.21, 0], undefined, undefined, { ...o, line: 0.01 }); B.put(cyl(0.05, 0.058, 0.07, 8), C.steel, [0, 0.33, 0], undefined, undefined, { ...o, line: 0.01 });
  // 네모난 망치 머리: 모서리를 깎고, 위에 둥근 못
  B.put(shape(THREE, [[-0.1, -0.13], [0.1, -0.13], [0.13, -0.1], [0.13, 0.1], [0.1, 0.13], [-0.1, 0.13], [-0.13, 0.1], [-0.13, -0.1]], 0.17, 0.022), C.steel, [0, Y, 0], undefined, undefined, { ...o, line: 0.013 });
  for (const s of [1, -1]) { B.put(shape(THREE, [[-0.075, -0.1], [0.075, -0.1], [0.09, -0.08], [0.09, 0.08], [0.075, 0.1], [-0.075, 0.1], [-0.09, 0.08], [-0.09, -0.08]], 0.012, 0), 0x3d5f8e, [0, Y, s * 0.111], undefined, undefined, { ...o, line: 0 }); B.put(bolt(THREE, 0.02), 0xd9fbff, [0, Y, s * 0.119], [0.19, 0.19, 0.5], [0, s < 0 ? Math.PI : 0, 0], { ...o, line: 0, glow: 0.95 }); for (const [x, y] of [[-0.105, 0.108], [0.105, 0.108], [-0.105, -0.108], [0.105, -0.108]]) B.put(new THREE.SphereGeometry(0.013, 6, 4), C.white, [x, Y + y, s * 0.105], undefined, undefined, { ...o, line: 0 }); }
  B.put(cyl(0.05, 0.05, 0.05, 10), C.steel, [0.02, Y + 0.17, 0], undefined, undefined, { ...o, line: 0.01 });
  // 빛나는 얼음빛 날: 안쪽은 푸르고 끝으로 갈수록 하얘요
  const big = [], a0 = 2.02, a1 = 4.62, N = 12; for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N; big.push([-0.02 + Math.cos(a) * 0.37, Math.sin(a) * 0.4 - 0.02]); } big.push([-0.17, -0.2], [-0.125, -0.085], [-0.125, 0.085], [-0.17, 0.17]);
  B.put(shape(THREE, big, 0.022, 0.012), C.ice, [0, Y, 0], undefined, undefined, { ...o, line: 0.012, glow: 0.6, tone: (v) => { const r = Math.hypot(v.x + 0.02, v.y + 0.02); return r > 0.35 ? 0xf4feff : r > 0.27 ? 0xa9efff : 0x4fb8ee; } });
  B.put(shape(THREE, [[0.125, 0.075], [0.21, 0.13], [0.24, 0.24], [0.31, 0.12], [0.325, 0], [0.3, -0.12], [0.24, -0.2], [0.2, -0.1], [0.125, -0.06]].reverse(), 0.02, 0.01), C.ice, [0, Y, 0], undefined, undefined, { ...o, line: 0.012, glow: 0.6, tone: (v) => (v.x > 0.27 ? 0xf4feff : v.x > 0.2 ? 0xa9efff : 0x4fb8ee) });
  for (const s of [1, -1]) for (const [x, y, k, r] of [[-0.25, 0.08, 0.2, 0.7], [-0.24, -0.14, 0.17, 2.2], [0.23, 0.02, 0.13, -0.3]]) B.put(bolt(THREE, 0.01), 0xffffff, [x, Y + y, s * 0.026], [k * 0.6, k, 0.4], [0, 0, r], { ...o, line: 0, glow: 1 }); // 날에 튀는 번개
}
// ----- 방패: 위아래로 긴 육각형. 앞 = +z -----
function shield(THREE, B, at) {
  const hex = (k) => [[0, 0.35], [0.2, 0.25], [0.235, -0.1], [0, -0.38], [-0.235, -0.1], [-0.2, 0.25]].map(([x, y]) => [x * k, y * k]).reverse(), o = { m: new THREE.Matrix4().makeTranslation(...at) };
  B.put(shape(THREE, hex(1), 0.04, 0.016), C.steel, undefined, undefined, undefined, { ...o, line: 0.014 }); B.put(shape(THREE, hex(0.84), 0.02, 0.008), 0x9a5f34, [0, 0, 0.034], undefined, undefined, { ...o, line: 0.004, tone: (v) => (Math.floor((v.x + 1) * 13) % 2 ? 0x9a5f34 : 0x86502b) }); B.put(shape(THREE, hex(0.84), 0.01, 0), C.bark, [0, 0, -0.04], undefined, undefined, { ...o, line: 0 });
  B.put(new THREE.CylinderGeometry(0.115, 0.13, 0.04, 6), C.steel, [0, 0.0, 0.06], undefined, [Math.PI / 2, 0, 0], { ...o, line: 0.009 }); B.put(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 6), 0x24457c, [0, 0.0, 0.066], undefined, [Math.PI / 2, 0, 0], { ...o, line: 0 }); B.put(bolt(THREE, 0.02), C.bolt, [0, 0, 0.09], [0.16, 0.16, 0.6], undefined, { ...o, line: 0.004, glow: 0.5 });
  for (const [x, y] of [[0, 0.3], [0.19, 0.2], [0.2, -0.1], [0, -0.32], [-0.2, -0.1], [-0.19, 0.2]]) B.put(new THREE.SphereGeometry(0.018, 7, 5), C.white, [x, y, 0.036], undefined, undefined, { ...o, line: 0.004 });
}

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 14, 9), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]), B1 = bolt(THREE);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1, !!o.open), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head, face = { glow: 0.14 };
  // 몸통: 남색 갑옷, 빨간 이음선, 가슴의 노란 번개와 파란 보석
  T.put(ball, C.navy, [0, 1.16, 0], [0.33, 0.2, 0.2]); T.put(ball, C.deep, [0, 1.02, 0], [0.24, 0.2, 0.165]);
  for (const s of [1, -1]) {
    T.put(ball, C.plate, [s * 0.128, 1.17, 0.112], [0.15, 0.12, 0.105], [0, s * 0.25, 0]); T.put(B1, C.bolt, [s * 0.158, 1.195, 0.215], [0.2 * s, 0.2, 0.12].map(Math.abs), [-0.1, s * 0.42, s * 0.42], { line: 0.008, glow: 0.42 });
    tube(T, [s * 0.05, 1.09, 0.2], [s * 0.21, 1.075, 0.135], 0.013, 0.013, C.red, { line: 0 }, 6); tube(T, [s * 0.05, 1.09, 0.2], [s * 0.085, 0.9, 0.16], 0.012, 0.012, C.red, { line: 0 }, 6); tube(T, [s * 0.21, 1.075, 0.135], [s * 0.185, 0.92, 0.115], 0.012, 0.012, C.red, { line: 0 }, 6); tube(T, [s * 0.075, 0.98, 0.172], [s * 0.195, 0.965, 0.11], 0.009, 0.009, C.red, { line: 0 }, 6);
    T.put(low, C.plate, [s * 0.05, 1.03, 0.15], [0.048, 0.045, 0.03], undefined, { line: 0.004 }); T.put(low, C.plate, [s * 0.052, 0.945, 0.143], [0.046, 0.04, 0.028], undefined, { line: 0.004 }); T.put(ball, C.deep, [s * 0.19, 1.3, -0.01], [0.15, 0.07, 0.12], [0, 0, -s * 0.45]);
    tube(T, [s * 0.045, 1.27, 0.165], [s * 0.115, 1.385, 0.02], 0.024, 0.03, C.red, { line: 0.007 }, 7); // 빨간 깃
  }
  tube(T, [0, 1.25, 0], [0, 1.37, 0.02], 0.11, 0.095, C.skin, face); T.put(new THREE.TorusGeometry(1, 0.2, 6, 18, Math.PI * 1.25), C.wine, [0, 1.335, -0.005], [0.125, 0.12, 0.17], [Math.PI / 2 - 0.25, 0, Math.PI * 0.875 + Math.PI], { line: 0.007 });
  T.put(shape(THREE, [[-0.5, -0.32], [-0.3, -0.6], [0.3, -0.6], [0.5, -0.32], [0.5, 0.32], [0.3, 0.6], [-0.3, 0.6], [-0.5, 0.32]], 0.3, 0.06), C.steel, [0, 1.155, 0.212], [0.125, 0.125, 0.12], [-0.06, 0, 0], { line: 0.01 }); T.put(shape(THREE, [[-0.34, -0.24], [-0.2, -0.44], [0.2, -0.44], [0.34, -0.24], [0.34, 0.24], [0.2, 0.44], [-0.2, 0.44], [-0.34, 0.24]], 0.2, 0.03), 0x35c6ff, [0, 1.155, 0.236], [0.125, 0.125, 0.1], [-0.06, 0, 0], { line: 0, glow: 0.8 }); T.put(B1, 0xffffff, [0, 1.157, 0.252], [0.085, 0.085, 0.06], [-0.06, 0, 0], { line: 0, glow: 1 }); // 가슴 보석
  // 허리띠, 주머니, 치마 갑옷, 앞자락
  H.put(ball, C.deep, [0, 0.81, 0], [0.225, 0.115, 0.165]); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.leather, [0, 0.885, 0], [0.247, 0.07, 0.178]); H.put(new THREE.CylinderGeometry(1, 1, 1, 6), C.steel, [0, 0.885, 0.186], [0.072, 0.03, 0.066], [Math.PI / 2, 0, 0], { line: 0.009 }); H.put(new THREE.CylinderGeometry(1, 0.6, 1, 5), C.gold, [0, 0.885, 0.203], [0.036, 0.02, 0.036], [Math.PI / 2, Math.PI, 0], { line: 0.004, glow: 0.3 });
  for (const [x, z, r] of [[-0.185, 0.115, -0.85], [-0.245, 0.01, -1.5], [0.2, 0.1, 0.95]]) { H.put(box, 0xa0673a, [x, 0.85, z], [0.095, 0.11, 0.065], [0, r, 0], { line: 0.009 }); H.put(box, C.leather, [x * 1.03, 0.888, z * 1.03], [0.1, 0.045, 0.072], [0, r, 0], { line: 0.006 }); H.put(low, C.steel, [x + Math.sin(r) * 0.04, 0.868, z + Math.cos(r) * 0.04], [0.013, 0.013, 0.013], undefined, { line: 0 }); }
  for (let i = 0; i < 7; i++) { // 겹쳐진 치마 갑옷. 앞은 비워 두고 앞자락이 내려와요
    const a = 0.62 + i * (Math.PI * 2 - 1.24) / 6, q = shape(THREE, [[-0.085, 0], [0.085, 0], [0.115, -0.24], [0, -0.275], [-0.115, -0.24]].reverse(), 0.02, 0.006), m = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * 0.222, 0.865, Math.cos(a) * 0.162), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.3, a, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    H.put(q, C.red, undefined, undefined, undefined, { m, line: 0.009 }); H.put(q, C.navy, [0, 0.004, 0.009], [0.84, 0.88, 1], undefined, { m, line: 0 });
  }
  { const L = P.Cloth, f = (k) => [[-0.095, 0.02], [0.095, 0.02], [0.112, -0.24], [0, -0.36], [-0.112, -0.24]].map(([x, y]) => [x * k, (y + 0.15) * k - 0.15]).reverse(), at = [0, 0.84, 0.205]; L.put(shape(THREE, f(1), 0.014, 0.006), C.gold, at, undefined, [-0.08, 0, 0], { line: 0.01, glow: 0.1 }); L.put(shape(THREE, f(0.82), 0.014, 0.004), 0x24407a, [0, 0.84, 0.215], undefined, [-0.08, 0, 0], { line: 0 }); L.put(B1, 0x9fefff, [0.012, 0.69, 0.241], [0.17, 0.25, 0.06], [-0.08, 0, 0.1], { line: 0, glow: 0.75 }); }
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 겹겹이 쌓은 은빛 어깨 갑옷과 금빛 테두리
    for (let i = 2; i >= 0; i--) { const cut = Math.PI * 0.4, g = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, cut), k = 0.178 - i * 0.006, m = new THREE.Matrix4().compose(new THREE.Vector3(...q(0.335 + i * 0.05, 1.285 - i * 0.055, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -s * (0.25 + i * 0.33))), new THREE.Vector3(k, k * 0.8, k * 1.02)); A.put(g, i ? C.steel : 0xdfe7f1, undefined, undefined, undefined, { m, line: 0.012 }); A.put(new THREE.TorusGeometry(Math.sin(cut), 0.085, 6, 22), C.gold, [0, Math.cos(cut), 0], undefined, [Math.PI / 2, 0, 0], { m, line: 0.008, glow: 0.08 }); } for (const z of [0.09, -0.09]) A.put(low, C.white, q(0.33, 1.4, z), [0.016, 0.014, 0.016], undefined, { line: 0.004 });
    A.put(ball, C.skin, q(0.39, 1.2, 0), [0.118, 0.13, 0.12], undefined, face); A.put(ball, C.skin, q(0.44, 1.09, 0.018), [0.104, 0.118, 0.108], [0, 0, s * 0.3], face); A.put(low, C.blush, q(0.465, 1.095, 0.085), [0.03, 0.06, 0.03], [0, 0, s * 0.3], { line: 0, glow: 0.1 }); tube(A, q(0.44, 1.08, 0), q(0.468, 0.98, 0), 0.09, 0.076, C.skin, face);
    // 가죽 팔 보호대와 번개, 손가락이 나온 장갑
    tube(F, q(0.468, 0.99, 0), q(0.476, 0.92, 0), 0.078, 0.085, C.skin, face); tube(F, q(0.488, 0.77, 0.01), q(0.472, 0.92, 0), 0.08, 0.108, C.leather); for (const y of [0.915, 0.785]) tube(F, q(0.488 - (y - 0.77) * 0.1, y - 0.014, 0.005), q(0.486 - (y - 0.77) * 0.1, y + 0.014, 0.005), y > 0.85 ? 0.116 : 0.092, y > 0.85 ? 0.118 : 0.096, C.gold, { line: 0.006 }); F.put(box, C.steel, q(0.555, 0.86, 0.045), [0.045, 0.085, 0.085], [0, -s * 0.5, s * 0.1], { line: 0.009 }); F.put(B1, 0xc9f8ff, q(0.507, 0.848, 0.102), [0.1, 0.13, 0.05], [0.14, s * 0.2, 0], { line: 0, glow: 0.95 });
    F.put(ball, C.glove, q(0.5, 0.71, 0.02), [0.085, 0.085, 0.092]); for (let i = 0; i < 4; i++) F.put(low, C.skin, q(0.505 + (i - 1.5) * 0.004, 0.66, -0.042 + i * 0.041), [0.046, 0.04, 0.025], undefined, { line: 0.006, glow: 0.14 }); F.put(low, C.skin, q(0.43, 0.7, 0.07), [0.03, 0.05, 0.03], [0.3, 0, 0], { line: 0.006, glow: 0.14 });
    // 바지, 은빛 무릎 갑옷, 접힌 갈색 장화
    tube(U, q(0.145, 0.76, 0), q(0.18, 0.45, 0.01), 0.128, 0.098, 0x2a3042); L.put(ball, 0x2a3042, q(0.18, 0.435, 0.01), [0.1, 0.09, 0.1]);
    L.put(shape(THREE, [[-0.07, 0.03], [0, 0.1], [0.07, 0.03], [0.06, -0.06], [0, -0.1], [-0.06, -0.06]].reverse(), 0.03, 0.02), 0xdbe4ef, q(0.183, 0.435, 0.105), undefined, undefined, { line: 0.01 }); L.put(shape(THREE, [[-0.035, 0.015], [0, 0.05], [0.035, 0.015], [0.03, -0.03], [0, -0.05], [-0.03, -0.03]].reverse(), 0.02, 0.012), C.iron, q(0.183, 0.435, 0.128), undefined, undefined, { line: 0 });
    tube(L, q(0.19, 0.12, 0), q(0.184, 0.35, 0), 0.09, 0.106, C.leather); tube(L, q(0.185, 0.275, 0), q(0.183, 0.355, 0), 0.118, 0.138, 0xa36a3c); tube(L, q(0.189, 0.125, 0.005), q(0.189, 0.165, 0.005), 0.106, 0.106, C.steel, { line: 0.007 }); for (const [y, r] of [[0.2, 0.5], [0.24, -0.5]]) L.put(box, C.bark, q(0.187, y, 0.098), [0.1, 0.014, 0.016], [0, 0, r], { line: 0 });
    L.put(ball, C.leather, q(0.197, 0.075, 0.055), [0.104, 0.08, 0.16]); L.put(low, C.steel, q(0.2, 0.09, 0.12), [0.09, 0.055, 0.05], undefined, { line: 0.006 }); L.put(box, C.bark, q(0.197, 0.018, 0.05), [0.18, 0.036, 0.28], undefined, { line: 0.004 });
  }
  // 머리: 굳센 턱, 파란 눈, 찌푸린 눈썹
  M.put(ball, C.skin, [0, 1.545, 0.01], [0.202, 0.225, 0.198], undefined, face); M.put(ball, C.skin, [0, 1.432, 0.05], [0.148, 0.1, 0.142], undefined, face); M.put(box, C.skin, [0, 1.38, 0.115], [0.12, 0.07, 0.09], [0.1, 0, 0], { ...face, line: 0 }); M.put(low, C.skin, [0, 1.368, 0.158], [0.052, 0.036, 0.034], undefined, { ...face, line: 0.004 }); M.put(low, 0xf0ab7a, [0, 1.508, 0.213], [0.024, 0.036, 0.03], undefined, { line: 0.005, glow: 0.14 });
  for (const s of [1, -1]) { M.put(low, C.skin, [s * 0.207, 1.515, 0], [0.034, 0.055, 0.04], undefined, { ...face, line: 0.007 }); M.put(low, C.white, [s * 0.08, 1.546, 0.186], [0.052, 0.036, 0.024], [0, s * 0.36, s * 0.14], { line: 0.008 }); M.put(low, 0x2f8de0, [s * 0.074, 1.544, 0.206], [0.024, 0.029, 0.013], [0, s * 0.3, 0], { line: 0, glow: 0.2 }); M.put(low, C.ink, [s * 0.072, 1.544, 0.215], [0.012, 0.017, 0.009], undefined, { line: 0 }); M.put(low, C.white, [s * 0.072 + 0.008, 1.555, 0.222], [0.006, 0.006, 0.005], undefined, { line: 0, glow: 0.6 }); M.put(box, C.hairD, [s * 0.084, 1.594, 0.2], [0.115, 0.032, 0.03], [0, s * 0.38, s * 0.34], { line: 0.007 }); M.put(box, C.hair, [s * 0.196, 1.51, 0.055], [0.028, 0.11, 0.05], [0, 0, -s * 0.05], { line: 0.006 }); }
  M.put(low, 0x7a2f2a, [0.008, 1.442, 0.186], [0.056, 0.018, 0.014], [0.1, 0.04, 0.06], { line: 0.006 }); M.put(low, C.white, [0.008, 1.444, 0.193], [0.046, 0.009, 0.012], [0.1, 0.04, 0.06], { line: 0 });
  // 짧고 위로 넘긴 금발: 뒤에서 앞으로 겹쳐 세워요
  const cap = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.6); M.put(cap, C.hairD, [0, 1.575, -0.025], [0.224, 0.22, 0.215], [-0.55, 0, 0], { line: 0.01 });
  { // 머리 다발 하나: 아래는 도톰하고 끝은 뾰족하게 휘어요
    const lock = (h, w, bend) => { const g = new THREE.SphereGeometry(1, 9, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), v = (y + 1) / 2, k = 1 - v * v * 0.55; p.setXYZ(i, p.getX(i) * w * k + bend * v * v, y * h / 2 + h / 2, p.getZ(i) * w * k); } g.computeVertexNormals(); return g; };
    const row = [[-0.15, 1.69, 3, 0.1, 0.15, -0.75], [-0.07, 1.735, 4, 0.13, 0.17, -0.45], [0.02, 1.75, 4, 0.145, 0.2, -0.12], [0.1, 1.735, 4, 0.14, 0.215, 0.2], [0.155, 1.7, 3, 0.1, 0.2, 0.42]]; let i = 0;
    for (const [z, y, n, w, h, tilt] of row) for (let k = 0; k < n; k++) { const u = k / (n - 1) * 2 - 1; M.put(lock(h * (1.08 - Math.abs(u) * 0.2), 0.066, 0.06), [C.hair, 0xffd873, 0xf9b838][i++ % 3], [u * w - 0.012, y - u * u * 0.05 - 0.03, z], undefined, [tilt, 0, -u * 0.5 - 0.16], { line: 0.009 }); }
    for (const s of [1, -1]) for (let k = 0; k < 2; k++) M.put(lock(0.13, 0.045, 0), C.hair, [s * 0.2, 1.5 + k * 0.01, -0.03 - k * 0.075], undefined, [0.1, 0, s * 0.05], { line: 0.007 });
  }
  // 은빛 꼰 머리띠와 가운데 호박 보석
  M.put(new THREE.TorusGeometry(1, 0.085, 6, 30), C.steel, [0, 1.642, 0], [0.212, 0.205, 0.2], [Math.PI / 2 - 0.1, 0, 0], { line: 0.007 }); for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const a = 0.42 + i * 0.5; M.put(box, i % 2 ? C.iron : 0xe6edf6, [s * Math.sin(a) * 0.219, 1.642 + Math.cos(a) * 0.02, Math.cos(a) * 0.212], [0.085, 0.022, 0.018], [0, s * a, (i % 2 ? 1 : -1) * 0.35], { line: 0.005 }); }
  M.put(shape(THREE, [[-0.055, 0.03], [0, 0.055], [0.055, 0.03], [0.03, -0.03], [0, -0.06], [-0.03, -0.03]].reverse(), 0.02, 0.01), C.steel, [0, 1.662, 0.212], undefined, [-0.1, 0, 0], { line: 0.008 }); M.put(new THREE.OctahedronGeometry(1), 0xffb52e, [0, 1.662, 0.232], [0.024, 0.027, 0.014], undefined, { line: 0.003, glow: 0.6 });
  { // 망토: 낡아서 끝이 찢어진 남색
    const W = 12, N = 9, tear = [0.1, -0.16, 0.05, -0.1, 0.12, -0.05, -0.2, 0.08, -0.12, 0.1, -0.04, -0.18, 0.06], at = (u, v, i) => { const w = 0.25 + v * 0.2, L = v > 0.99 ? tear[i] * 0.75 : 0; return [u * w, 1.31 - v * 0.88 + L - (1 - u * u) * 0.03 * v, -0.155 - v * 0.16 - (1 - u * u) * 0.055 + Math.sin(u * 9.5) * 0.028 * v + Math.abs(u) ** 3 * 0.06]; };
    const build = (off, rev) => { const p = [], g = new THREE.BufferGeometry(); for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { if ((i === 3 && j === 7) || (i === 8 && j === 6)) continue; const u = (k) => k / W * 2 - 1, q = [at(u(i), j / N, i), at(u(i + 1), j / N, i + 1), at(u(i + 1), (j + 1) / N, i + 1), at(u(i), (j + 1) / N, i)].map((v) => [v[0], v[1], v[2] + off]); for (const k of rev ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) p.push(...q[k]); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
    P.Cape.put(build(-0.006, false), 0, undefined, undefined, undefined, { line: 0, tone: (v) => (v.y < 0.52 ? 0x1b2a55 : v.y < 0.8 ? 0x22366a : 0x2a427d) }); P.Cape.put(build(0.006, true), 0x141d38, undefined, undefined, undefined, { line: 0 });
  }
  axe(THREE, P.Axe, new THREE.Matrix4().makeTranslation(...JOINT.Axe.slice(1))); const j = JOINT.Shield; shield(THREE, P.Shield, [j[1], j[2], j[3] + 0.12]); return P;
}

function skin(THREE) { // 도끼날과 번개 무늬는 스스로 빛나요
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;'); };
  m.customProgramCacheKey = () => 'captain'; return m;
}
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE), k = new Bag(THREE); axe(THREE, k); const D = { g: pack(THREE, k, [0, 0.4, 0]), m: M }; // disc: 던진 도끼 하나 (무게 중심이 원점)
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.6, 16, idle), run: clip(THREE, 'run', 0.72, 16, run), strike, disc: () => new THREE.Mesh(D.g, D.m) };
}

// ----- 동작 -----
// Axe와 Shield는 몸통 기준으로 적어요. 팔 각도는 알아서 빼 줘요
const BASE = { Torso: [0.05, -0.12, 0], Head: [-0.03, 0.1, 0], Cape: [0.06, 0, 0], Cloth: [0, 0, 0], Arm_L: [0.02, 0, 0.3], Fore_L: [-1.0, 0, 0], Shield: [0.02, 0.5, 0], Arm_R: [-0.15, 0, -0.42], Fore_R: [-0.95, 0, 0], Axe: [0.35, 0, 0.42], Thigh_L: [-0.1, 0, 0.13], Thigh_R: [0.06, 0, -0.13], Shin_L: [0.12, 0, -0.08], Shin_R: [0.1, 0, 0.08] };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.007, Torso: [0.05 + s * 0.018, -0.12, 0], Head: [-0.03 - s * 0.012, 0.1 + c * 0.05, 0], Cape: [0.09 + c * 0.06, 0, s * 0.03], Cloth: [c * 0.03, 0, 0], Arm_L: [0.02 + c * 0.03, 0, 0.3], Arm_R: [-0.15 + s * 0.03, 0, -0.42], Axe: [0.35 + c * 0.03, 0, 0.42 + s * 0.02] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.045, Hip: [0.04, s * 0.1, s * 0.03], Torso: [0.2, -s * 0.16, -s * 0.03], Head: [-0.15, s * 0.08, 0], Cape: [0.6 + Math.sin(a * 2) * 0.14, 0, s * 0.06], Cloth: [-0.18 - Math.abs(s) * 0.35, 0, 0], Arm_L: [-0.1 + s * 0.4, 0, 0.3], Fore_L: [-1.05, 0, 0], Shield: [-0.05, 0.4, 0], Arm_R: [-0.25 - s * 0.45, 0, -0.32], Fore_R: [-0.9, 0, 0], Axe: [0.15 + s * 0.12, 0, 0.5], Thigh_L: [-s * 0.85 - 0.12, 0, 0.03], Thigh_R: [s * 0.85 - 0.12, 0, -0.03], Shin_L: [0.3 + Math.max(0, c) * 0.95, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 0.95, 0, 0] }); };
const HELD = { Axe: ['Arm_R', 'Fore_R'], Shield: ['Arm_L', 'Fore_L'] };
function turn(THREE, p, n, out) { const e = new THREE.Euler(), q = (k) => new THREE.Quaternion().setFromEuler(e.set(...(p[k] || BASE[k] || [0, 0, 0]))), h = HELD[n]; return h ? out.copy(q(h[0]).multiply(q(h[1])).invert().multiply(q(n))) : out.copy(q(n)); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.62, 0, 0.12], Thigh_R: [0.32, 0, -0.12], Shin_L: [0.62, 0, 0], Shin_R: [0.35, 0, 0] }, WIDE = { Thigh_L: [-0.4, 0, 0.3], Thigh_R: [-0.1, 0, -0.32], Shin_L: [0.5, 0, -0.2], Shin_R: [0.35, 0, 0.22] };
const WIND = { h: -0.05, Torso: [-0.12, -0.85, 0], Head: [0.05, 0.7, 0], Arm_R: [-2.3, 0, -0.7], Fore_R: [-0.8, 0, 0], Axe: [-0.9, 0, 0.3], Arm_L: [-0.9, 0, 0.35], Cape: [0.1, 0, 0], ...LOW }, TOSS = { h: -0.08, Torso: [0.36, 0.65, 0], Head: [-0.24, -0.5, 0], Arm_R: [-1.4, 0, 0.1], Fore_R: [-0.1, 0, 0], Axe: [1.4, 0, 0], Arm_L: [0.6, 0, 0.5], Cape: [0.7, 0, 0], ...LOW };
const CATCH = { Torso: [-0.12, -0.4, 0], Head: [0.03, 0.35, 0], Arm_R: [-1.35, 0, -0.35], Fore_R: [-0.35, 0, 0], Axe: [0.1, 0, 0.3], Arm_L: [0.1, 0, 0.4] };
const SKY = { h: 0.03, Torso: [-0.2, -0.1, 0], Head: [-0.25, 0.08, 0], Arm_R: [-2.95, 0, -0.12], Fore_R: [-0.12, 0, 0], Axe: [-0.05, 0, 0.08], Arm_L: [0.35, 0, 0.75], Fore_L: [-0.7, 0, 0], Shield: [0.1, 0.9, 0], Cape: [0.8, 0, 0], Cloth: [-0.4, 0, 0], ...WIDE };
const CALL = { h: -0.16, Torso: [0.45, 0.15, 0], Head: [-0.35, -0.1, 0], Arm_R: [-1.25, 0, 0.15], Fore_R: [-0.25, 0, 0], Axe: [1.5, 0, 0.05], Arm_L: [0.5, 0, 0.6], Cape: [0.95, 0, 0], ...LOW };
const SW1 = { h: -0.05, Torso: [0.02, -0.95, 0], Head: [0, 0.8, 0], Arm_R: [-0.9, 0, -1.1], Fore_R: [-0.5, 0, 0], Axe: [0.6, 0, 1.2], Arm_L: [-0.7, 0, 0.3], ...LOW }, SW2 = { h: -0.09, Torso: [0.25, 0.95, 0], Head: [-0.15, -0.75, 0], Arm_R: [-1.45, 0, 0.5], Fore_R: [-0.15, 0, 0], Axe: [1.45, 0, -0.5], Arm_L: [0.7, 0, 0.5], Cape: [0.65, -0.3, 0], ...LOW };
// [시각, 자세(없으면 평소 자세)]. throw 던지기, catch 받기, bolt 하늘에서 번개 부르기, storm 필살기, fan 번개 부채, cloud 먹구름
const MOVES = {
  throw: [[0, null], [0.05, WIND], [0.13, TOSS], [0.27, TOSS], [0.46, null]], catch: [[0, null], [0.06, CATCH], [0.14, CATCH], [0.3, null]], bolt: [[0, null], [0.09, SKY], [0.2, CALL], [0.32, CALL], [0.52, null]],
  storm: [[0, null], [0.12, SKY], [0.85, SKY], [0.98, CALL], [1.12, CALL], [1.4, null]], fan: [[0, null], [0.08, SW1], [0.2, SW2], [0.34, SW2], [0.56, null]], cloud: [[0, null], [0.12, SKY], [0.5, SKY], [0.72, null]]
}, SHARP = new Set([TOSS, CALL, SW2]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
