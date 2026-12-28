// 캡틴 실드 모델: 큰 방패를 든 영웅. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 방패는 오른팔(-x)에 들어요. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.76, 0], Torso: ['Hip', 0, 0.86, 0], Head: ['Torso', 0, 1.3, 0.02], Cape: ['Torso', 0, 1.27, -0.15],
  Arm_L: ['Torso', 0.35, 1.2, 0], Fore_L: ['Arm_L', 0.46, 0.96, 0], Arm_R: ['Torso', -0.35, 1.2, 0], Fore_R: ['Arm_R', -0.46, 0.96, 0], Shield: ['Fore_R', -0.49, 0.72, 0.02],
  Thigh_L: ['Hip', 0.14, 0.72, 0], Shin_L: ['Thigh_L', 0.18, 0.42, 0.02], Thigh_R: ['Hip', -0.14, 0.72, 0], Shin_R: ['Thigh_R', -0.18, 0.42, 0.02]
};
const NAMES = Object.keys(JOINT), SHIELD_R = 0.43;
const C = { suit: 0x2463c4, deep: 0x173f8c, navy: 0x14233f, red: 0xd92f3a, dark: 0x9c1b2a, white: 0xf3f5fa, steel: 0xc3ccd9, iron: 0x7d899b, skin: 0xffc79a, blush: 0xf0a47c, gold: 0xffc93a, pale: 0xfff0a8, brown: 0x80502e, tan: 0xa8713f, ink: 0x0d1424 };

export class Bag { // 여러 도형을 모아 뼈마다 한 덩어리로 만들어요. line이 있으면 뒤집은 껍질을 덧대서 만화 같은 테두리를 그려요
  constructor(THREE) { this.T = THREE; this.p = []; this.n = []; this.c = []; this.g = []; }
  vert(v, n, c, g) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.g.push(g); }
  put(geo, col, at = [0, 0, 0], size = [1, 1, 1], rot = [0, 0, 0], { glow = 0, line = 0.011, tone = null, m = null } = {}) {
    const T = this.T, M = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new T.Vector3(...size)); if (m) M.premultiply(m); const N = new T.Matrix3().getNormalMatrix(M), s = geo.index ? geo.toNonIndexed() : geo, P = s.attributes.position, Q = s.attributes.normal, base = new T.Color(col), edge = new T.Color(C.ink), L = [];
    for (let i = 0; i < P.count; i++) { const v = new T.Vector3().fromBufferAttribute(P, i).applyMatrix4(M), n = new T.Vector3().fromBufferAttribute(Q, i).applyMatrix3(N).normalize(), c = tone ? new T.Color(tone(new T.Vector3().fromBufferAttribute(P, i), Math.floor(i / 3))) : base.clone(); c.multiplyScalar(0.88 + 0.14 * n.y); this.vert(v, n, c, glow); L.push([v, n]); }
    if (line) for (let i = 0; i < L.length; i += 3) for (const k of [0, 2, 1]) { const [v, n] = L[i + k]; this.vert(v.clone().addScaledVector(n, line), n.clone().negate(), edge, 0); }
    if (s !== geo) s.dispose(); return this;
  }
}

// ----- S 글자: 양쪽 끝이 뾰족한 별빛 모양. 높이 1 -----
function letter(THREE, depth = 0.14, bevel = 0.035) {
  const mid = [], r = 0.235, N = 16; for (let i = 0; i <= N; i++) { const a = (28 + (270 - 28) * i / N) * Math.PI / 180; mid.push([Math.cos(a) * r * 1.12, 0.235 + Math.sin(a) * r, Math.abs(a - Math.PI / 2) < 0.14 ? 1 : 0]); }
  const half = mid.slice(0, -1), pts = [...half, [0, 0, 0], ...half.map(([x, y, k]) => [-x, -y, -k]).reverse()], A = [], B = [];
  pts.forEach(([x, y, k], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, u = Math.abs(i / (pts.length - 1) - 0.5) * 2, w = 0.1 + 0.02 * u; A.push([x + nx * w, y + ny * w + (k > 0 ? 0.14 : 0)]); B.push([x - nx * w, y - ny * w - (k < 0 ? 0.14 : 0)]); });
  const e0 = [[0.36, 0.5], [0.41, 0.2]], e1 = [[-0.36, -0.5], [-0.41, -0.2]], P = [...A, ...e1, ...B.reverse(), ...e0], S = new THREE.Shape(P.map((v) => new THREE.Vector2(...v)));
  const g = new THREE.ExtrudeGeometry(S, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1, steps: 1 }); g.translate(0, 0, -depth / 2); return g;
}
function star(THREE) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 + 1.5708, q = i % 2 ? 0.45 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); }

// ----- 방패: 은빛 테두리와 못, 빨강과 파랑 햇살, 가운데 빛나는 금빛 S. 앞 = +z -----
function shield(THREE, B, m = null) {
  const R = SHIELD_R, up = (q) => 0.03 + 0.045 * (1 - q * q), o = { m }, face = new THREE.BufferGeometry(), p = [], n = [], col = [], K = 72, J = [0, 0.3, 0.58, 0.82], add = (q, a, c) => { const x = Math.cos(a) * q, y = Math.sin(a) * q, v = new THREE.Vector3(x * 0.55, y * 0.55, 1).normalize(); p.push(x * R, y * R, up(q)); n.push(v.x, v.y, v.z); col.push(c); };
  for (let i = 0; i < K; i++) { const a = i / K * Math.PI * 2, b = (i + 1) / K * Math.PI * 2, w = i % 12, c = w === 0 || w === 6 ? 0xffe9b0 : w < 6 ? C.red : 0x1f56be; for (let j = 0; j < 3; j++) { const [q, r] = [J[j], J[j + 1]]; add(q, a, c); add(r, a, c); add(r, b, c); if (j) { add(q, a, c); add(r, b, c); add(q, b, c); } } }
  face.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); face.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); let k = 0; B.put(face, 0, undefined, undefined, undefined, { ...o, line: 0, tone: () => col[k++] });
  const lathe = (l) => new THREE.LatheGeometry(l.map((v) => new THREE.Vector2(...v)), 40), flat = [Math.PI / 2, 0, 0];
  B.put(lathe([[0.8 * R, up(0.8) - 0.004], [0.825 * R, up(0.82) + 0.016], [0.86 * R, up(0.86) + 0.014], [0.875 * R, up(0.88) + 0.004]].reverse()), C.gold, undefined, undefined, flat, { ...o, line: 0, glow: 0.15 }); // 금빛 선
  B.put(lathe([[0.0, -0.028], [0.6 * R, -0.032], [0.94 * R, -0.03], [1.0 * R, -0.012], [1.015 * R, 0.012], [0.985 * R, 0.036], [0.93 * R, 0.042], [0.87 * R, up(0.87) + 0.006]]), C.steel, undefined, undefined, flat, { ...o, line: 0.014, tone: (v) => (v.y < -0.02 ? 0x5b4030 : Math.hypot(v.x, v.z) > R * 0.99 ? 0xe9eef6 : C.steel) }); // 은빛 테두리와 뒷면
  const bolt = new THREE.SphereGeometry(1, 8, 6); for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; B.put(bolt, 0xf7faff, [Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94, 0.044], [0.021, 0.021, 0.014], undefined, { ...o, line: 0.006 }); }
  B.put(new THREE.CylinderGeometry(1, 1, 1, 32), C.navy, [0, 0, 0.052], [R * 0.45, 0.05, R * 0.45], flat, { ...o, line: 0, tone: null }); B.put(new THREE.TorusGeometry(1, 0.07, 6, 32), C.gold, [0, 0, 0.076], [R * 0.45, R * 0.45, R * 0.35], undefined, { ...o, line: 0, glow: 0.2 });
  B.put(letter(THREE), C.gold, [0, 0, 0.088], [0.4, 0.4, 0.2], undefined, { ...o, line: 0.012, glow: 0.62, tone: (v) => (v.z > 0.08 ? 0xffd44f : 0xf09a1c) });
  for (const y of [-0.12, 0.12]) B.put(new THREE.TorusGeometry(0.075, 0.016, 5, 10, Math.PI), C.brown, [0, y, -0.03], undefined, [-Math.PI / 2, 0, 0], { ...o, line: 0 });
}

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 14, 9), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 10) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1, !!o.open), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head, S = letter(THREE, 0.12, 0.03), S5 = star(THREE);
  // 몸통: 넓은 어깨, 두꺼운 가슴, 잘록한 허리
  T.put(ball, C.suit, [0, 1.13, 0], [0.33, 0.2, 0.2]); T.put(ball, C.suit, [0, 1.0, 0], [0.245, 0.2, 0.165]); for (const s of [1, -1]) { T.put(ball, 0x2f74da, [s * 0.125, 1.145, 0.115], [0.145, 0.115, 0.1], [0, s * 0.25, 0]); T.put(low, C.deep, [s * 0.17, 0.985, 0.07], [0.075, 0.11, 0.09], [0, 0, s * 0.2], { line: 0 }); for (let i = 0; i < 2; i++) T.put(low, 0x2f74da, [s * 0.058, 1.01 - i * 0.085, 0.142 - i * 0.008], [0.055, 0.042, 0.03], undefined, { line: 0.005 }); T.put(ball, C.deep, [s * 0.19, 1.27, -0.01], [0.15, 0.07, 0.12], [0, 0, -s * 0.45]); }
  tube(T, [0, 1.22, 0], [0, 1.34, 0.02], 0.12, 0.1, C.deep);
  { // 왼쪽 어깨에서 오른쪽 허리로 내려오는 빨간 띠
    const W = 22, g = new THREE.BufferGeometry(), p = [], n = [], pt = (a, k) => { const u = Math.cos(a), z = Math.sin(a), y = 1.1 + u * 0.19 + k * 0.05, w = 0.255 + Math.max(0, Math.min(1, (y - 0.93) / 0.2)) * 0.09, x = u * w * 0.92 - k * 0.028; return [x, y, z * (0.215 + (y > 1.05 ? 0.018 : -0.012))]; };
    for (let i = 0; i < W; i++) { const a = 0.12 + i / W * 2.9, b = 0.12 + (i + 1) / W * 2.9, q = [pt(a, 1), pt(b, 1), pt(b, -1), pt(a, -1)]; for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...q[k]); const l = Math.hypot(q[k][0], q[k][2]) || 1; n.push(q[k][0] / l, 0, q[k][2] / l); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.computeBoundingBox(); const G2 = g.clone(), P2 = G2.attributes.position; for (let i = 0; i < P2.count; i++) P2.setXYZ(i, P2.getX(i) * 0.985, P2.getY(i) + (i % 6 === 0 || i % 6 === 1 || i % 6 === 3 ? 0.013 : -0.013), P2.getZ(i) * 0.985); T.put(G2, C.ink, undefined, undefined, undefined, { line: 0 }); T.put(g, C.red, undefined, undefined, undefined, { line: 0 });
  }
  T.put(new THREE.CylinderGeometry(1, 0.8, 1, 6), C.red, [0, 1.15, 0.212], [0.115, 0.045, 0.125], [Math.PI / 2 - 0.08, 0, 0], { line: 0.012 }); T.put(S, C.white, [0, 1.152, 0.246], [0.165, 0.165, 0.12], [-0.08, 0, 0], { line: 0.008, glow: 0.12 }); // 가슴의 S
  H.put(ball, C.suit, [0, 0.79, 0], [0.225, 0.115, 0.165]); H.put(new THREE.CylinderGeometry(1, 1, 1, 20), C.brown, [0, 0.865, 0], [0.247, 0.065, 0.178]); H.put(new THREE.CylinderGeometry(1, 1, 1, 6), C.steel, [0, 0.865, 0.185], [0.066, 0.03, 0.06], [Math.PI / 2, 0, 0], { line: 0.008 }); H.put(S5, C.gold, [0, 0.865, 0.2], [0.036, 0.036, 0.05], undefined, { line: 0.004, glow: 0.3 }); for (const s of [1, -1]) H.put(box, C.tan, [s * 0.165, 0.85, 0.135], [0.08, 0.09, 0.055], [0, s * 0.75, 0], { line: 0.008 });
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    A.put(ball, C.suit, q(0.365, 1.215, 0), [0.135, 0.13, 0.135]); A.put(new THREE.TorusGeometry(1, 0.11, 6, 18), C.steel, q(0.385, 1.13, 0), [0.115, 0.115, 0.12], [Math.PI / 2, s * 0.35, 0], { line: 0.006 }); tube(A, q(0.385, 1.13, 0), q(0.455, 0.97, 0), 0.096, 0.082, C.white); A.put(ball, C.white, q(0.43, 1.07, 0.02), [0.1, 0.105, 0.105]);
    tube(F, q(0.46, 0.97, 0), q(0.475, 0.9, 0), 0.082, 0.09, C.white); tube(F, q(0.488, 0.755, 0.01), q(0.468, 0.9, 0), 0.078, 0.108, C.red); tube(F, q(0.47, 0.885, 0), q(0.466, 0.92, 0), 0.118, 0.118, C.deep); F.put(ball, C.red, q(0.495, 0.695, 0.02), [0.092, 0.092, 0.098]); for (let i = 0; i < 4; i++) F.put(low, 0xe5444e, q(0.495 + (i - 1.5) * 0.004, 0.655, -0.045 + i * 0.043), [0.05, 0.045, 0.026], undefined, { line: 0.006 }); F.put(low, 0xe5444e, q(0.42, 0.69, 0.07), [0.032, 0.055, 0.032], [0.3, 0, 0], { line: 0.006 });
    tube(U, q(0.145, 0.74, 0), q(0.18, 0.44, 0.01), 0.125, 0.094, C.suit); tube(U, q(0.232, 0.7, 0.02), q(0.252, 0.5, 0.02), 0.036, 0.03, C.red, { line: 0.006 }, 8);
    L.put(ball, C.suit, q(0.18, 0.425, 0.01), [0.098, 0.09, 0.1]); L.put(ball, C.red, q(0.183, 0.43, 0.075), [0.076, 0.086, 0.05]); L.put(low, 0x5c97ee, q(0.184, 0.434, 0.103), [0.046, 0.054, 0.034], undefined, { line: 0.004 }); tube(L, q(0.19, 0.12, 0), q(0.184, 0.35, 0), 0.086, 0.106, C.deep); tube(L, q(0.184, 0.32, 0), q(0.183, 0.37, 0), 0.122, 0.122, C.suit); tube(L, q(0.189, 0.15, 0), q(0.188, 0.18, 0), 0.1, 0.1, C.red, { line: 0.006 }); L.put(ball, C.deep, q(0.197, 0.07, 0.055), [0.1, 0.075, 0.155]); L.put(box, C.ink, q(0.197, 0.018, 0.05), [0.17, 0.036, 0.27], undefined, { line: 0 });
  }
  // 머리: 투구와 눈 가리개, 자신 있는 얼굴
  M.put(ball, C.skin, [0, 1.515, 0.01], [0.205, 0.225, 0.2], undefined, { glow: 0.16 }); M.put(ball, C.skin, [0, 1.4, 0.055], [0.142, 0.1, 0.14], undefined, { glow: 0.16 }); M.put(low, C.blush, [0, 1.487, 0.216], [0.024, 0.03, 0.026], undefined, { line: 0.005 }); for (const s of [1, -1]) M.put(low, C.blush, [s * 0.208, 1.485, 0], [0.034, 0.055, 0.04], undefined, { line: 0.007 });
  M.put(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), C.suit, [0, 1.535, -0.005], [0.236, 0.25, 0.236], [-0.16, 0, 0], { line: 0.013 }); // 투구
  M.put(ball, C.navy, [0, 1.532, 0.014], [0.214, 0.074, 0.211], undefined, { line: 0.006 }); // 눈 가리개
  for (const s of [1, -1]) { M.put(box, C.suit, [s * 0.19, 1.42, 0.03], [0.045, 0.2, 0.13], [0.12, 0, -s * 0.16], { line: 0.009 }); M.put(low, C.white, [s * 0.082, 1.528, 0.207], [0.056, 0.036, 0.024], [0, s * 0.36, s * 0.16], { line: 0.008 }); M.put(low, 0x2a6fd6, [s * 0.075, 1.526, 0.226], [0.024, 0.029, 0.013], [0, s * 0.3, 0], { line: 0 }); M.put(low, C.ink, [s * 0.073, 1.526, 0.235], [0.013, 0.017, 0.009], undefined, { line: 0 }); M.put(low, C.white, [s * 0.073 + 0.008, 1.536, 0.242], [0.006, 0.006, 0.005], undefined, { line: 0, glow: 0.5 }); M.put(box, 0xf0b53c, [s * 0.085, 1.578, 0.212], [0.105, 0.026, 0.026], [0, s * 0.38, s * 0.3], { line: 0.007 }); }
  M.put(low, 0x6b1f24, [0.012, 1.418, 0.183], [0.066, 0.034, 0.016], [0.15, 0.06, 0.14], { line: 0.007 }); M.put(low, C.white, [0.01, 1.427, 0.192], [0.055, 0.016, 0.014], [0.15, 0.06, 0.14], { line: 0 }); // 씩 웃는 입
  M.put(new THREE.TorusGeometry(1, 0.075, 6, 28), C.steel, [0, 1.6, -0.012], [0.226, 0.212, 0.2], [Math.PI / 2 - 0.16, 0, 0], { line: 0.005 }); M.put(new THREE.CylinderGeometry(1, 1, 1, 18), C.red, [0, 1.672, 0.205], [0.074, 0.03, 0.074], [Math.PI / 2 - 0.5, 0, 0], { line: 0.009 }); M.put(S, C.white, [0, 1.682, 0.228], [0.115, 0.115, 0.1], [-0.5, 0, 0], { line: 0.006, glow: 0.2 }); // 이마의 S
  for (let i = 0; i < 9; i++) { const a = 0.35 - i * 0.29, y = 1.545 + Math.cos(a) * 0.25, z = -0.01 + Math.sin(a) * 0.245, h = 0.08 + Math.sin((i + 1) / 10 * Math.PI) * 0.07; M.put(low, i % 2 ? C.red : 0xef5058, [0, y + Math.cos(a - 0.35) * h * 0.55, z + Math.sin(a - 0.35) * h * 0.55], [0.036, h, 0.062], [a - 0.35, 0, 0], { line: 0.009 }); } // 빨간 깃털 장식
  tube(M, [0, 1.78, 0.09], [0, 1.6, -0.24], 0.036, 0.036, C.gold, { line: 0.004 }, 8);
  { // 망토: 겉은 짙은 파랑, 안은 빨강, 가장자리는 빨간 줄
    const W = 10, N = 9, at = (u, v) => { const w = 0.27 + v * 0.17, fold = Math.sin(u * 9.5) * 0.028 * v; return [u * w, 1.28 - v * 0.98 - (1 - u * u) * 0.03 * v, -0.155 - v * 0.15 - (1 - u * u) * 0.055 + fold + Math.abs(u) ** 3 * 0.06]; }, build = (off, rev) => { const p = [], g = new THREE.BufferGeometry(); for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) { const u = (k) => k / W * 2 - 1, q = [at(u(i), j / N), at(u(i + 1), j / N), at(u(i + 1), (j + 1) / N), at(u(i), (j + 1) / N)].map((v) => [v[0], v[1], v[2] + off]); for (const k of rev ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) p.push(...q[k]); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; };
    const cell = (i) => { const k = Math.floor(i / 2), x = k % W, y = Math.floor(k / W); return x === 0 || x === W - 1 || y === N - 1; }; P.Cape.put(build(-0.006, false), 0, undefined, undefined, undefined, { line: 0, tone: (v, i) => (cell(i) ? C.red : 0x1a4596) }); P.Cape.put(build(0.006, true), C.dark, undefined, undefined, undefined, { line: 0 });
    for (const s of [1, -1]) P.Torso.put(low, C.gold, [s * 0.215, 1.285, 0.075], [0.04, 0.04, 0.03], undefined, { line: 0.007, glow: 0.2 });
  }
  const j = JOINT.Shield; shield(THREE, P.Shield, new THREE.Matrix4().makeTranslation(j[1], j[2], j[3] + 0.13)); return P;
}

export function skin(THREE) { // 금빛 S와 별은 스스로 빛나요
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;'); };
  m.customProgramCacheKey = () => 'captain'; return m;
}
export function pack(THREE, k, o) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(k.p.map((v, i) => v - o[i % 3]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(k.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(k.g, 1)); return g; }
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE), k = new Bag(THREE); shield(THREE, k); const D = { g: pack(THREE, k, [0, 0, 0]), m: M }; // disc: 던진 방패와 표식에 쓰는 방패 하나
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.6, 16, idle), run: clip(THREE, 'run', 0.72, 16, run), strike, disc: () => new THREE.Mesh(D.g, D.m) };
}

// ----- 동작 -----
// Shield는 몸통 기준으로 방패가 보는 쪽을 적어요. 팔 각도는 알아서 빼 줘요
const BASE = { Torso: [0.06, 0.12, 0], Head: [-0.03, -0.1, 0], Cape: [0.05, 0, 0], Arm_L: [0.1, 0, 0.16], Fore_L: [-0.55, 0, 0], Arm_R: [-0.35, 0, -0.2], Fore_R: [-0.95, 0, 0], Shield: [0.02, -0.42, 0], Thigh_L: [-0.12, 0, 0.1], Thigh_R: [0.06, 0, -0.1], Shin_L: [0.12, 0, -0.06], Shin_R: [0.1, 0, 0.06] };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.007, Torso: [0.06 + s * 0.018, 0.12, 0], Head: [-0.03 - s * 0.012, -0.1 + c * 0.05, 0], Cape: [0.07 + c * 0.05, 0, s * 0.02], Arm_L: [0.1 + c * 0.03, 0, 0.16], Arm_R: [-0.35 + s * 0.025, 0, -0.2] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.045, Hip: [0.04, s * 0.1, s * 0.03], Torso: [0.2, -s * 0.16, -s * 0.03], Head: [-0.15, s * 0.08, 0], Cape: [0.42 + Math.sin(a * 2) * 0.12, 0, s * 0.05], Arm_L: [-0.1 + s * 0.75, 0, 0.18], Fore_L: [-1.05 + s * 0.25, 0, 0], Arm_R: [-0.5 - s * 0.18, 0, -0.18], Fore_R: [-0.95, 0, 0], Shield: [-0.1, -0.35, 0], Thigh_L: [-s * 0.85 - 0.12, 0, 0.03], Thigh_R: [s * 0.85 - 0.12, 0, -0.03], Shin_L: [0.3 + Math.max(0, c) * 0.95, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 0.95, 0, 0] }); };
function turn(THREE, p, n, out) { const e = new THREE.Euler(), q = (k) => new THREE.Quaternion().setFromEuler(e.set(...(p[k] || BASE[k] || [0, 0, 0]))); return n === 'Shield' ? out.copy(q('Arm_R').multiply(q('Fore_R')).invert().multiply(q('Shield'))) : out.copy(q(n)); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.62, 0, 0.12], Thigh_R: [0.32, 0, -0.12], Shin_L: [0.62, 0, 0], Shin_R: [0.35, 0, 0] };
const W1 = { h: -0.03, Torso: [0.02, -0.75, 0], Head: [0, 0.6, 0], Arm_R: [0.1, 0, -0.95], Fore_R: [-0.9, 0, 0], Shield: [0, -1.0, 0], Arm_L: [-0.5, 0, 0.2], Cape: [0.1, 0.2, 0], ...LOW }, H1 = { h: -0.08, Torso: [0.28, 0.85, 0], Head: [-0.18, -0.65, 0], Arm_R: [-1.35, 0, 0.35], Fore_R: [-0.25, 0, 0], Shield: [0.05, 0.2, 0], Arm_L: [0.75, 0, 0.35], Cape: [0.55, -0.3, 0], ...LOW }; // 옆에서 앞으로 크게 휘두르기
const W2 = { h: -0.05, Torso: [0.1, 0.8, 0], Head: [-0.05, -0.65, 0], Arm_R: [-1.0, 0, 0.75], Fore_R: [-1.2, 0, 0], Shield: [0, 0.45, 0], Arm_L: [0.4, 0, 0.3], Cape: [0.1, -0.2, 0], ...LOW }, H2 = { h: -0.07, Torso: [0.18, -0.7, 0], Head: [-0.1, 0.55, 0], Arm_R: [-1.45, 0, -0.55], Fore_R: [-0.12, 0, 0], Shield: [0.02, -0.1, 0], Arm_L: [-0.5, 0, 0.45], Cape: [0.5, 0.35, 0], ...LOW }; // 되돌려 치기
const RUSH = { h: -0.1, Torso: [0.52, 0.1, 0], Head: [-0.42, -0.05, 0], Arm_R: [-1.35, 0, 0.42], Fore_R: [-0.75, 0, 0], Shield: [-0.5, -0.08, 0], Arm_L: [0.95, 0, 0.3], Fore_L: [-0.8, 0, 0], Cape: [1.05, 0, 0] };
const LIFT = { h: 0.12, Torso: [-0.22, 0, 0], Head: [0.1, 0, 0], Arm_R: [-2.75, 0, 0.3], Fore_R: [-0.3, 0, 0], Shield: [-0.9, 0, 0], Arm_L: [-2.6, 0, -0.2], Fore_L: [-0.5, 0, 0], Cape: [0.9, 0, 0], Thigh_L: [-0.8, 0, 0.1], Thigh_R: [-0.2, 0, -0.1], Shin_L: [1.2, 0, 0], Shin_R: [0.9, 0, 0] };
const SLAM = { h: -0.26, Torso: [0.72, 0, 0], Head: [-0.5, 0, 0], Arm_R: [-0.95, 0, 0.42], Fore_R: [-0.35, 0, 0], Shield: [0.72, 0, 0], Arm_L: [-0.95, 0, -0.4], Fore_L: [-0.55, 0, 0], Cape: [0.75, 0, 0], Thigh_L: [-1.25, 0, 0.18], Thigh_R: [0.1, 0, -0.14], Shin_L: [1.3, 0, 0], Shin_R: [1.25, 0, 0] };
const WIND = { h: -0.05, Torso: [0, -0.95, 0], Head: [0, 0.8, 0], Arm_R: [0.55, 0, -0.75], Fore_R: [-0.7, 0, 0], Shield: [0, -1.4, 0], Arm_L: [-1.2, 0, 0.1], ...LOW }, TOSS = { h: -0.06, Torso: [0.3, 0.7, 0], Head: [-0.2, -0.55, 0], Arm_R: [-1.5, 0, 0.15], Fore_R: [-0.1, 0, 0], Arm_L: [0.7, 0, 0.35], Cape: [0.6, 0, 0], ...LOW };
const GUARD = { h: -0.1, Torso: [0.16, 0.1, 0], Head: [-0.1, -0.08, 0], Arm_R: [-1.25, 0, 0.45], Fore_R: [-0.85, 0, 0], Shield: [-0.12, 0, 0], Arm_L: [0.3, 0, 0.3], Fore_L: [-1.2, 0, 0], ...LOW };
// [시각, 자세(없으면 평소 자세)] — 휘두르기는 0.14초에 닿아요 (popmap.js의 atk.wait)
const MOVES = {
  1: [[0, null], [0.06, W1], [0.15, H1], [0.23, H1], [0.42, null]], 2: [[0, null], [0.06, W2], [0.15, H2], [0.23, H2], [0.42, null]], rush: [[0, null], [0.08, RUSH], [1.6, RUSH], [1.7, null]], slam: [[0, null], [0.06, LIFT], [0.13, SLAM], [0.42, SLAM], [0.68, null]],
  throw: [[0, null], [0.05, WIND], [0.13, TOSS], [0.26, TOSS], [0.45, null]], catch: [[0, null], [0.06, { ...BASE, Torso: [-0.1, -0.35, 0], Arm_R: [-0.7, 0, -0.45] }], [0.24, null]], mark: [[0, null], [0.1, GUARD], [0.42, GUARD], [0.62, null]]
}, SHARP = new Set([H1, H2, SLAM, TOSS]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = m !== 'rush' && m !== 'slam' && D.w > 0.4; // 이어서 때릴 때는 방금 자세에서 시작하고, 걸으면서 때리면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k;
  if (m === 'rush') { const s = Math.sin(t * 26), c = Math.cos(t * 26), B = D.bones; hip.position.y += Math.abs(c) * 0.04; B.Thigh_L.rotation.set(-s * 1.05 - 0.35, 0, 0.03); B.Thigh_R.rotation.set(s * 1.05 - 0.35, 0, -0.03); B.Shin_L.rotation.set(0.45 + Math.max(0, c) * 1.0, 0, 0); B.Shin_R.rotation.set(0.45 + Math.max(0, -c) * 1.0, 0, 0); B.Cape.rotateX(Math.sin(t * 40) * 0.08); } return true;
}
