// 리자 모델: 몸이 고무처럼 늘어나는 수염 난 천재 과학자. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 늘어나는 팔은 riza_vfx3d.js가 그려요. 그동안 게임이 Arm_L·Arm_R 뼈를 숨기고, 필살기에는 Head만 떼어서 써요. 팔 굵기와 색은 이펙트와 이어지게 맞췄어요
import { Bag, pack } from './captain.js';
import { shape, pipe, skin } from './magus.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.74, 0], Torso: ['Hip', 0, 0.84, 0], Head: ['Torso', 0, 1.3, 0.02],
  Arm_L: ['Torso', 0.33, 1.17, 0], Fore_L: ['Arm_L', 0.46, 0.95, 0], Arm_R: ['Torso', -0.33, 1.17, 0], Fore_R: ['Arm_R', -0.46, 0.95, 0],
  Thigh_L: ['Hip', 0.14, 0.7, 0], Shin_L: ['Thigh_L', 0.18, 0.41, 0.02], Thigh_R: ['Hip', -0.14, 0.7, 0], Shin_R: ['Thigh_R', -0.18, 0.41, 0.02]
};
const NAMES = Object.keys(JOINT);
const C = { suit: 0x2382dc, lite: 0x55aef2, deep: 0x15539c, band: 0xf58a1f, bandL: 0xffb050, glove: 0x272f4a, gloveL: 0x3d4970, dark: 0x1b2136, skin: 0xf6bd92, blush: 0xd98c62, hair: 0x9a6a40, hairL: 0xbd8a58, hairD: 0x74492a, grey: 0xc3bcb4, beard: 0xa48b74, beardL: 0xbfa88f, white: 0xffffff, ink: 0x0d1424 };

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 16, 10), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 12) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head, face = { glow: 0.14 }, slab = shape(THREE, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 0.7, 0.12);
  // 몸통: 역삼각형 한 겹 껍질에 옷 무늬를 칠해요. 앞은 파랑, 옆은 검정, 그 사이는 주황 줄
  { const R = 18, K = [0, 0.3, 0.6, 1], prof = [[0.8, 0.185, 0.14], [0.86, 0.192, 0.145], [0.94, 0.212, 0.152], [1.02, 0.25, 0.168], [1.1, 0.288, 0.182], [1.17, 0.3, 0.18], [1.23, 0.262, 0.155], [1.275, 0.17, 0.12], [1.3, 0.1, 0.1]], at = (y) => { let i = 1; while (i < prof.length - 1 && y > prof[i][0]) i++; const a = prof[i - 1], b = prof[i], k = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0]))), s = k * k * (3 - 2 * k); return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]; };
    // 칸을 무늬 경계에 맞춰 나눠서 줄이 매끈해요. 앞에서 뒤로: 파랑 | 주황 | 검정 | 주황 | 파랑
    const cols = (y) => { const e = Math.min(103, y < 1.08 ? 38 + (y - 0.8) * 50 : 52 + (y - 1.08) * 400), h = [...K.map((k) => k * e), e + 11, (e + 129) / 2, 118, 134, 146, 180].map((v, i, l) => (i > 5 ? v : Math.min(v, 118))); return [...h, ...h.slice(1, -1).reverse().map((v) => 360 - v)]; }, N = 18;
    const pt = (i, j) => { const y = 0.8 + 0.5 * j / R, a = cols(y)[i % N] * Math.PI / 180, [rx, rz] = at(y), s = Math.sin(a), c = Math.cos(a), chest = c > 0 ? Math.exp(-(((y - 1.13) / 0.075) ** 2)) * 0.026 * Math.min(1, Math.abs(s) * 2.6) * c : 0; return [Math.sign(s) * Math.abs(s) ** 0.86 * rx, y, Math.sign(c) * Math.abs(c) ** 0.9 * rz + chest]; }, p = [], cell = [];
    const paint = (i, j) => { const k = i < 9 ? i : 17 - i; if (j >= R - 1) return C.dark; return k < 3 ? C.suit : k === 3 ? C.band : k < 6 ? (j > 12 ? C.suit : C.dark) : k === 6 ? (j > 12 ? C.suit : C.dark) : k === 7 && j < 13 ? C.band : C.suit; };
    for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]; for (const k of [0, 1, 2, 0, 2, 3]) p.push(...q[k]); const c = paint(i, j); cell.push(c, c); }
    const flat = new THREE.BufferGeometry(); flat.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const n = []; for (let i = 0; i < p.length; i += 3) { const [rx, rz] = at(p[i + 1]), v = V([p[i] / rx, (p[i + 1] - 1.05) * 0.5, p[i + 2] / rz]).normalize(); n.push(v.x, v.y, v.z); } flat.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); T.put(flat, 0, undefined, undefined, undefined, { tone: (_, t) => cell[t], line: 0.012 }); }
  tube(T, [0, 1.24, 0], [0, 1.35, 0.015], 0.125, 0.112, C.dark); T.put(new THREE.TorusGeometry(0.128, 0.02, 7, 22), C.suit, [0, 1.268, 0.003], [1.12, 1, 1], [Math.PI / 2, 0, 0], { line: 0.007 });
  // 가슴 표식: 까만 동그라미 안에 하얀 고무줄 소용돌이
  T.put(new THREE.CylinderGeometry(1, 1.08, 1, 26), C.dark, [0, 1.105, 0.187], [0.078, 0.022, 0.078], [Math.PI / 2 - 0.05, 0, 0], { line: 0.006 });
  T.put(pipe(THREE, Array.from({ length: 15 }, (_, i) => { const a = 1.2 + i * 0.78, r = 0.01 + i * 0.0036; return [Math.cos(a) * r, 1.105 + Math.sin(a) * r, 0.203]; }), (t) => 0.0092 * (0.75 + t * 0.35), 40, 6), C.white, undefined, undefined, undefined, { line: 0, glow: 0.4 });
  // 허리: 짙은 띠, 주황 조각, 가운데 버클
  H.put(ball, C.dark, [0, 0.76, 0], [0.195, 0.115, 0.152]); H.put(new THREE.CylinderGeometry(1, 1, 1, 24), C.glove, [0, 0.832, 0], [0.206, 0.062, 0.16]); for (const a of [0.62, -0.62, 1.55, -1.55, 2.55, -2.55]) H.put(slab, C.band, [Math.sin(a) * 0.208, 0.832, Math.cos(a) * 0.163], [0.066, 0.046, 0.026], [0, a, 0], { line: 0.007, glow: 0.08 });
  H.put(shape(THREE, [[-0.6, 0.45], [0.6, 0.45], [0.72, 0.05], [0.25, -0.55], [-0.25, -0.55], [-0.72, 0.05]].reverse(), 0.3, 0.06), C.gloveL, [0, 0.828, 0.166], [0.085, 0.085, 0.08], undefined, { line: 0.008 });
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 어깨: 파란 판에 검정·주황 조각. 위팔은 주황
    A.put(ball, C.suit, q(0.345, 1.165, 0), [0.122, 0.118, 0.12]); A.put(ball, C.dark, q(0.372, 1.2, 0), [0.092, 0.078, 0.098], [0, 0, -s * 0.6], { line: 0.007 }); A.put(ball, C.band, q(0.383, 1.218, 0), [0.07, 0.062, 0.076], [0, 0, -s * 0.6], { line: 0.006, glow: 0.06 });
    tube(A, q(0.36, 1.12, 0), q(0.462, 0.95, 0), 0.1, 0.088, C.band, { glow: 0.05 }); for (const z of [0.08, -0.08]) A.put(low, C.bandL, q(0.385, 1.06, z), [0.03, 0.055, 0.024], [0, 0, s * 0.5], { line: 0, glow: 0.05 }); A.put(slab, C.suit, q(0.4, 1.09, 0.083), [0.07, 0.04, 0.045], [0, 0, s * 0.55], { line: 0.006 });
    // 주황 소매 끝과 긴 검은 장갑
    F.put(ball, C.band, q(0.463, 0.945, 0), [0.092, 0.09, 0.092], undefined, { glow: 0.05 }); tube(F, q(0.47, 0.895, 0), q(0.464, 0.935, 0), 0.104, 0.106, C.bandL, { line: 0.009, glow: 0.05 }); tube(F, q(0.488, 0.735, 0.006), q(0.47, 0.9, 0), 0.076, 0.094, C.glove); F.put(low, C.gloveL, q(0.51, 0.835, 0.06), [0.025, 0.05, 0.02], undefined, { line: 0 });
    // 큼직한 손. 늘어나는 손과 닮게 손가락을 넉넉히 벌려요
    F.put(ball, C.glove, q(0.492, 0.665, 0.012), [0.068, 0.088, 0.096]); F.put(low, C.gloveL, q(0.55, 0.675, 0.01), [0.014, 0.04, 0.05], undefined, { line: 0 });
    for (let i = 0; i < 4; i++) { const z = 0.074 - i * 0.047, sp = (1.5 - i) * 0.16; let p = [0.492, 0.605, 0.012 + z - 0.004], a = 0.05; for (let j = 0; j < 3; j++) { const l = [0.062, 0.05, 0.036][j] * (i === 3 ? 0.82 : 1), n = [p[0] - Math.sin(a) * l, p[1] - Math.cos(a) * l, p[2] + Math.sin(sp) * l]; tube(F, q(...p), q(...n), 0.0275 - j * 0.002, 0.0255 - j * 0.002, C.glove, { line: 0.008 }, 8); F.put(low, C.glove, q(...n), [0.0245 - j * 0.002, 0.0245 - j * 0.002, 0.0245 - j * 0.002], undefined, { line: 0.007 }); p = n; a += 0.36; } }
    tube(F, q(0.478, 0.69, 0.075), q(0.455, 0.632, 0.132), 0.033, 0.029, C.glove, { line: 0.008 }, 8); tube(F, q(0.455, 0.632, 0.132), q(0.44, 0.585, 0.148), 0.028, 0.023, C.glove, { line: 0.007 }, 8); F.put(low, C.glove, q(0.44, 0.583, 0.148), [0.024, 0.024, 0.024], undefined, { line: 0.006 });
    // 검은 바지에 주황 줄, 파란 목·주황 코 장화
    tube(U, q(0.135, 0.75, 0), q(0.18, 0.43, 0.012), 0.122, 0.092, C.dark); { const d = V(q(0.045, -0.32, 0.012)).normalize(); for (const [k, w, h, x] of [[0.3, 0.036, 0.17, 0.09], [0.62, 0.036, 0.1, 0.08]]) U.put(slab, C.band, [s * (0.135 + 0.045 * k + x), 0.75 - 0.32 * k, 0.062 - k * 0.006], [w, h, 0.055], [0, s * 0.92, -Math.asin(-d.x)], { line: 0.006, glow: 0.06 }); U.put(slab, C.band, [s * 0.165, 0.625, 0.107], [0.13, 0.034, 0.03], [-0.08, s * 0.35, s * 0.42], { line: 0.006, glow: 0.06 }); }
    L.put(ball, C.dark, q(0.18, 0.41, 0.012), [0.094, 0.09, 0.096]); tube(L, q(0.186, 0.12, 0), q(0.18, 0.35, 0.006), 0.084, 0.11, C.glove); tube(L, q(0.181, 0.325, 0.006), q(0.18, 0.372, 0.006), 0.118, 0.122, C.suit, { line: 0.009 }); L.put(slab, C.band, q(0.262, 0.255, 0.05), [0.075, 0.085, 0.04], [0, s * 0.95, 0], { line: 0.007, glow: 0.06 }); L.put(slab, C.band, q(0.257, 0.15, 0.045), [0.06, 0.05, 0.04], [0, s * 0.95, 0], { line: 0.006, glow: 0.06 });
    L.put(ball, C.glove, q(0.192, 0.082, 0.045), [0.102, 0.082, 0.145]); L.put(ball, C.band, q(0.195, 0.066, 0.145), [0.09, 0.066, 0.086], undefined, { line: 0.01, glow: 0.05 }); L.put(slab, C.dark, q(0.193, 0.016, 0.07), [0.165, 0.03, 0.27], undefined, { line: 0.005 });
  }
  const wedge = (l, s, d) => shape(THREE, s > 0 ? l : l.map(([x, y]) => [-x, y]).reverse(), d, 0.007), brow = (s) => wedge([[-0.066, -0.014], [0.02, -0.02], [0.07, -0.012], [0.058, 0.012], [0.0, 0.024], [-0.064, 0.018]], s, 0.03), stache = (s) => wedge([[-0.048, -0.012], [0.02, -0.016], [0.062, -0.006], [0.03, 0.013], [-0.048, 0.014]], s, 0.03);
  // 얼굴: 큰 머리, 자신만만한 눈썹과 활짝 웃는 이
  M.put(ball, C.skin, [0, 1.585, 0.01], [0.225, 0.245, 0.212], undefined, face); M.put(ball, C.skin, [0, 1.46, 0.045], [0.165, 0.112, 0.16], undefined, face);
  for (const s of [1, -1]) {
    M.put(ball, C.skin, [s * 0.232, 1.55, 0.0], [0.034, 0.058, 0.042], [0, s * 0.3, 0], { ...face, line: 0.009 }); M.put(low, C.blush, [s * 0.248, 1.55, 0.016], [0.014, 0.034, 0.022], undefined, { line: 0, glow: 0.1 });
    M.put(ball, C.white, [s * 0.084, 1.572, 0.188], [0.062, 0.05, 0.03], [0, s * 0.36, s * 0.1], { line: 0.009, glow: 0.4 }); M.put(low, 0x5a3a22, [s * 0.074, 1.57, 0.216], [0.027, 0.032, 0.012], [0, s * 0.3, 0], { line: 0, glow: 0.2 }); M.put(low, C.ink, [s * 0.073, 1.57, 0.224], [0.018, 0.022, 0.01], undefined, { line: 0 }); M.put(low, C.white, [s * 0.073 + 0.009, 1.582, 0.234], [0.007, 0.008, 0.004], undefined, { line: 0, glow: 0.8 });
    M.put(brow(s), C.hairD, [s * 0.092, 1.636, 0.2], [1, 1, 1], [-0.1, s * 0.4, s * 0.3], { line: 0.007, glow: 0.08 }); M.put(slab, C.skin, [s * 0.086, 1.612, 0.196], [0.12, 0.026, 0.03], [0, s * 0.38, s * 0.2], { line: 0, glow: 0.16 });
    // 볼을 감싸는 짧은 수염과 희끗한 구레나룻
    M.put(ball, C.beard, [s * 0.108, 1.448, 0.068], [0.095, 0.088, 0.118], [0, s * 0.3, s * 0.25], { line: 0.01, glow: 0.08 }); M.put(ball, C.beard, [s * 0.183, 1.5, 0.05], [0.045, 0.082, 0.075], [0, s * 0.2, s * 0.18], { line: 0.008, glow: 0.08 }); M.put(ball, C.grey, [s * 0.206, 1.612, 0.022], [0.038, 0.105, 0.095], [0, 0, s * 0.04], { line: 0.009, glow: 0.08 }); M.put(stache(s), C.beardL, [s * 0.05, 1.49, 0.212], [1, 1, 1], [0.1, s * 0.34, -s * 0.3], { line: 0.006, glow: 0.08 });
  }
  M.put(ball, C.beard, [0, 1.402, 0.092], [0.11, 0.072, 0.108], undefined, { line: 0.011, glow: 0.08 }); M.put(ball, C.beardL, [0, 1.392, 0.142], [0.06, 0.042, 0.066], undefined, { line: 0, glow: 0.1 }); M.put(low, 0xe39c70, [0, 1.528, 0.238], [0.034, 0.03, 0.03], undefined, { line: 0.007, glow: 0.14 }); M.put(low, C.skin, [0, 1.556, 0.222], [0.021, 0.045, 0.024], [-0.2, 0, 0], { line: 0, glow: 0.16 });
  { const g = shape(THREE, [...Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return [u, 0.32 + u * u * 0.26]; }), ...Array.from({ length: 9 }, (_, i) => { const u = 1 - i / 4; return [u * 0.96, -0.62 + Math.abs(u) ** 2.4 * 1.12]; })].reverse(), 0.3, 0.04); M.put(g, 0x6a2a24, [0, 1.445, 0.198], [0.082, 0.05, 0.05], [0.05, 0, 0], { line: 0.007 }); M.put(g, C.white, [0, 1.449, 0.207], [0.07, 0.036, 0.05], [0.05, 0, 0], { line: 0, glow: 0.35 }); for (const x of [-0.036, -0.012, 0.012, 0.036]) M.put(box, 0xc9c3c6, [x, 1.446, 0.2165], [0.0025, 0.03, 0.004], undefined, { line: 0 }); }
  // 머리카락: 뒤로 빗어 넘긴 갈색 다발
  { const lock = (pts, r, col, flat = 0.62) => { const c = pipe(THREE, pts, (t) => r * Math.max(0.05, Math.sin(Math.PI * (0.16 + 0.84 * t)) ** 0.7), 10, 8), p = c.attributes.position, mid = pts[pts.length >> 1]; M.put(c, col, undefined, undefined, undefined, { line: 0.009, glow: 0.07 }); return [p, mid, flat]; };
    M.put(ball, C.hair, [0, 1.69, -0.045], [0.225, 0.165, 0.205], undefined, { line: 0.011, glow: 0.05 }); M.put(ball, C.hairD, [0, 1.565, -0.095], [0.205, 0.19, 0.145], undefined, { line: 0.01, glow: 0.05 });
    for (const [x, c, k] of [[-0.165, C.hairD, 0.86], [-0.095, C.hair, 1], [-0.02, C.hairL, 1.12], [0.06, C.hair, 1.08], [0.135, C.hairL, 0.96], [0.19, C.hairD, 0.82]]) lock([[x * 0.9, 1.725, 0.15], [x * 1.02 + 0.012, 1.8 * 1 + 0.035 * (k - 1) * 4, 0.145], [x * 1.12 + 0.02, 1.86 + 0.04 * (k - 1) * 3, 0.03], [x * 1.15 + 0.02, 1.8, -0.12], [x * 1.05 + 0.01, 1.68, -0.235]], 0.062 * k, c);
    lock([[0.05, 1.76, 0.17], [0.085, 1.79, 0.19], [0.118, 1.75, 0.212], [0.108, 1.705, 0.215]], 0.026, C.hairL); for (const k of [1, -1]) { lock([[k * 0.19, 1.725, 0.12], [k * 0.226, 1.72, 0.06], [k * 0.235, 1.715, -0.03], [k * 0.21, 1.69, -0.13]], 0.05, C.hair); lock([[k * 0.17, 1.76, 0.14], [k * 0.215, 1.79, 0.06], [k * 0.22, 1.79, -0.04], [k * 0.19, 1.75, -0.16]], 0.055, C.hairD); } }
  return P;
}
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE);
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); if (n === 'Head') { b.scale.setScalar(1.12); b.position.y -= 0.045; } (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.4, 16, idle), run: clip(THREE, 'run', 0.68, 16, run), strike };
}

// ----- 동작 -----
const BASE = { Torso: [0.03, 0.16, 0], Head: [0, -0.14, 0], Arm_L: [-0.18, 0, 0.42], Fore_L: [-0.75, 0, 0], Arm_R: [-0.3, 0, -0.42], Fore_R: [-0.95, 0, 0], Thigh_L: [-0.12, 0, 0.16], Thigh_R: [0.06, 0, -0.16], Shin_L: [0.16, 0, -0.1], Shin_R: [0.12, 0, 0.1] };
const pose = (o) => ({ ...BASE, ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.8); return pose({ h: s * 0.01, Torso: [0.03 + s * 0.022, 0.16, 0], Head: [-s * 0.015, -0.14 + c * 0.06, c * 0.03], Arm_L: [-0.18 + s * 0.06, 0, 0.42 + s * 0.03], Arm_R: [-0.3 + c * 0.06, 0, -0.42 - c * 0.03], Fore_L: [-0.75 + c * 0.08, 0, 0], Fore_R: [-0.95 + s * 0.08, 0, 0] }); };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return pose({ h: -0.02 + Math.abs(c) * 0.05, Hip: [0.04, s * 0.12, s * 0.03], Torso: [0.2, -s * 0.2, -s * 0.03], Head: [-0.15, s * 0.12, 0], Arm_L: [s * 0.85, 0, 0.3], Fore_L: [-1.25, 0, 0], Arm_R: [-s * 0.85, 0, -0.3], Fore_R: [-1.25, 0, 0], Thigh_L: [-s * 0.85 - 0.12, 0, 0.05], Thigh_R: [s * 0.85 - 0.12, 0, -0.05], Shin_L: [0.3 + Math.max(0, c) * 1.0, 0, 0], Shin_R: [0.3 + Math.max(0, -c) * 1.0, 0, 0] }); };
function turn(THREE, p, n, out) { return out.setFromEuler(new THREE.Euler(...(p[n] || [0, 0, 0]))); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LOW = { Thigh_L: [-0.6, 0, 0.2], Thigh_R: [0.35, 0, -0.18], Shin_L: [0.6, 0, -0.1], Shin_R: [0.34, 0, 0] }, WIDE = { Thigh_L: [-0.35, 0, 0.36], Thigh_R: [-0.1, 0, -0.38], Shin_L: [0.45, 0, -0.24], Shin_R: [0.35, 0, 0.26] };
const DRAW = pose({ h: -0.03, Torso: [-0.05, -0.6, 0], Head: [0.02, 0.52, 0], Arm_R: [0.5, 0, -0.6], Fore_R: [-1.8, 0, 0], Arm_L: [-0.9, 0, 0.3], Fore_L: [-0.7, 0, 0], ...LOW }), THROW = pose({ h: -0.07, Torso: [0.22, 0.3, 0], Head: [-0.16, -0.26, 0], Arm_R: [-1.6, 0, 0], Fore_R: [0, 0, 0], Arm_L: [0.5, 0, 0.6], Fore_L: [-1.2, 0, 0], ...LOW });
const flip = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k.endsWith('_L') ? k.slice(0, -1) + 'R' : k.endsWith('_R') ? k.slice(0, -1) + 'L' : k, Array.isArray(v) ? [v[0], -v[1], -v[2]] : v])); // 왼팔로 뻗을 때는 자세도 좌우를 바꿔요
const PULL = pose({ h: -0.09, Torso: [-0.2, -0.25, 0], Head: [0.12, 0.22, 0], Arm_R: [-1.1, 0, -0.1], Fore_R: [-1.0, 0, 0], Arm_L: [0.2, 0, 0.8], Fore_L: [-1.3, 0, 0], ...LOW });
const COCK = pose({ h: -0.05, Torso: [-0.18, 0, 0], Head: [0.12, 0, 0], Arm_R: [0.45, 0, -0.8], Fore_R: [-1.7, 0, 0], Arm_L: [0.45, 0, 0.8], Fore_L: [-1.7, 0, 0], ...WIDE }), BOTH = pose({ h: -0.09, Torso: [0.24, 0, 0], Head: [-0.18, 0, 0], Arm_R: [-1.75, 0, 0.05], Fore_R: [0, 0, 0], Arm_L: [-1.75, 0, -0.05], Fore_L: [0, 0, 0], ...LOW });
const TUCK = pose({ h: 0, Torso: [0.35, 0, 0], Head: [-0.35, 0, 0], Arm_R: [-2.3, 0, 0.05], Fore_R: [0, 0, 0], Arm_L: [-2.3, 0, -0.05], Fore_L: [0, 0, 0], Thigh_L: [-1.2, 0, 0.12], Thigh_R: [-0.7, 0, -0.12], Shin_L: [1.5, 0, 0], Shin_R: [1.6, 0, 0] }), LAND = pose({ h: -0.17, Torso: [0.4, 0, 0], Head: [-0.35, 0, 0], Arm_R: [-0.5, 0, -0.7], Arm_L: [-0.5, 0, 0.7], Thigh_L: [-1.0, 0, 0.3], Thigh_R: [-0.8, 0, -0.32], Shin_L: [1.35, 0, 0], Shin_R: [1.25, 0, 0] });
const DRAW2 = flip(DRAW), THROW2 = flip(THROW), PULL2 = flip(PULL), HAM1 = pose({ h: -0.08, Torso: [0.26, 0.4, 0], Head: [-0.2, -0.36, 0], ...LOW }), HAM2 = pose({ h: -0.05, Torso: [0.26, -0.4, 0], Head: [-0.2, 0.36, 0], ...LOW });
// [시각, 자세(없으면 평소 자세)]. 1·2 늘어나는 오른손·왼손, ult 두 팔, sling 고무줄 점프(걸리는 시간이 거리마다 달라서 land는 따로 불러요), flurry 난타
const MOVES = {
  1: [[0, null], [0.08, DRAW], [0.15, THROW], [0.3, THROW], [0.5, PULL], [0.62, PULL], [0.85, null]], 2: [[0, null], [0.08, DRAW2], [0.15, THROW2], [0.3, THROW2], [0.5, PULL2], [0.62, PULL2], [0.85, null]], ult: [[0, null], [0.1, COCK], [0.17, BOTH], [0.6, BOTH], [0.8, null]], sling: [[0, null], [0.09, COCK], [0.18, BOTH], [0.3, BOTH], [0.42, TUCK], [2, TUCK]], land: [[0, LAND], [0.16, LAND], [0.4, null]],
  flurry: [[0, null], ...Array.from({ length: 10 }, (_, i) => [0.12 + i * 0.13, i % 2 ? HAM2 : HAM1]), [1.45, BOTH], [1.65, BOTH], [1.9, null]]
}, SHARP = new Set([THROW, THROW2, BOTH]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
