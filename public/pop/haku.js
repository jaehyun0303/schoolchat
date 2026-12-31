// 하쿠 모델: 분홍 머리의 맨주먹 무술가. 모양, 뼈대, 동작을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 주먹이 닿는 높이와 때리는 시각은 haku_vfx3d.js, popmap.js의 HAKU와 맞췄어요
import { Bag, pack } from './captain.js';
import { shape, pipe, skin, cloth, steps } from './magus.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.72, 0], Torso: ['Hip', 0, 0.82, 0], Head: ['Torso', 0, 1.28, 0.02],
  Arm_L: ['Torso', 0.31, 1.17, 0], Fore_L: ['Arm_L', 0.43, 0.95, 0], Arm_R: ['Torso', -0.31, 1.17, 0], Fore_R: ['Arm_R', -0.43, 0.95, 0],
  Thigh_L: ['Hip', 0.14, 0.68, 0], Shin_L: ['Thigh_L', 0.19, 0.39, 0.02], Thigh_R: ['Hip', -0.14, 0.68, 0], Shin_R: ['Thigh_R', -0.19, 0.39, 0.02]
};
const NAMES = Object.keys(JOINT);
const C = { skin: 0xffb3b8, skinL: 0xffcaca, skinD: 0xe88796, hair: 0xff5c94, hairL: 0xff8fb8, hairD: 0xd63a76, navy: 0x25386b, navyL: 0x3a539a, navyD: 0x18254a, pants: 0x22335f, pantsL: 0x2f4680, belt: 0xe0588a, beltL: 0xff86ae, ice: 0x8fe4ff, gold: 0xffc93a, white: 0xffffff, ink: 0x0d1424 };

function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Bag(THREE); const ball = new THREE.SphereGeometry(1, 16, 10), low = new THREE.SphereGeometry(1, 9, 6), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]), face = { glow: 0.12 };
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 12) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const T = P.Torso, H = P.Hip, M = P.Head;
  // 눈송이 무늬: 여섯 갈래 막대와 작은 가지. at 자리에 r 크기로, rot 방향으로 붙여요
  const flake = (B, at, r, rot, col = C.ice, glow = 0.55) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), bar = new THREE.BoxGeometry(1, 1, 1); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; for (const [d, l, w, t] of [[0.5, 1, 0.15, 0], [0.66, 0.4, 0.12, 0.9], [0.66, 0.4, 0.12, -0.9]]) { const u = t ? [Math.sin(a) * d * r + Math.sin(a + t) * l * r / 2, Math.cos(a) * d * r + Math.cos(a + t) * l * r / 2] : [Math.sin(a) * d * r, Math.cos(a) * d * r], m = new THREE.Matrix4().compose(V([u[0], u[1], 0]).applyQuaternion(q).add(V(at)), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V([0, 0, 1]), -(a + t))), new THREE.Vector3(w * r, l * r, 0.012)); B.put(bar, col, undefined, undefined, undefined, { m, line: 0, glow }); } } };
  // 몸통: 탄탄한 가슴과 배
  T.put(ball, C.skin, [0, 1.11, 0], [0.27, 0.18, 0.165], undefined, { glow: 0.05 }); T.put(ball, C.skin, [0, 0.94, 0], [0.2, 0.19, 0.142], undefined, { glow: 0.05 }); tube(T, [0, 1.22, 0], [0, 1.33, 0.015], 0.098, 0.09, C.skin, { glow: 0.04 });
  for (const s of [1, -1]) { T.put(ball, C.skinL, [s * 0.098, 1.13, 0.098], [0.112, 0.086, 0.076], [0, s * 0.25, 0], { line: 0.005, glow: 0.05 }); for (let i = 0; i < 3; i++) T.put(low, C.skinL, [s * 0.046, 1.0 - i * 0.062, 0.128 - i * 0.004], [0.043, 0.029, 0.021], undefined, { line: 0.004, glow: 0.05 }); }
  // 앞이 열린 남색 조끼. 뒤에는 큰 눈송이
  { const at = (u, v, k) => { const y = 0.86 + 0.41 * v, open = (0.62 - 0.1 * v), a = open + (Math.PI * 2 - 2 * open) * (u + 1) / 2, c = Math.max(0, 1 - Math.abs(v - 0.62) * 1.5), rx = 0.222 + 0.066 * c - k - Math.max(0, v - 0.8) * 0.42, rz = 0.168 + 0.024 * c - k - Math.max(0, v - 0.8) * 0.16; return [Math.sin(a) * rx * (1 + (1 - v) * 0.12), y, Math.cos(a) * rz * (1 + (1 - v) * 0.14)]; };
    cloth(THREE, T, at, steps(-1, 1, 30), steps(0, 1, 9), (u, v) => (Math.abs(u) > 0.94 ? C.navyL : v < 0.1 ? C.navyL : C.navy), C.navyD, 0.012); for (const u of [-1, 1]) T.put(pipe(THREE, steps(0, 1, 6).map((v) => at(u, v, 0.004)), () => 0.0125, 12, 6), C.ink, undefined, undefined, undefined, { line: 0 }); T.put(pipe(THREE, steps(-1, 1, 20).map((u) => at(u, 0, 0.004)), () => 0.0125, 40, 6), C.ink, undefined, undefined, undefined, { line: 0 });
    for (const s of [1, -1]) T.put(shape(THREE, [[-0.02, -0.17], [0.05, -0.06], [0.062, 0.1], [-0.012, 0.13], [-0.03, 0]].map(([x, y]) => [s * x, y])[s > 0 ? 'slice' : 'reverse'](), 0.02, 0.006), C.navyL, [s * 0.152, 1.135, 0.142], [1, 1, 1], [-0.02, s * 0.52, s * 0.04], { line: 0.007 }); // 옷깃
    flake(T, [0, 1.07, -0.206], 0.13, [0, Math.PI, 0]); }
  // 허리: 분홍 띠와 옆으로 늘어진 매듭
  H.put(ball, C.pants, [0, 0.73, 0], [0.215, 0.13, 0.175]); H.put(new THREE.CylinderGeometry(1, 1.03, 1, 26), C.belt, [0, 0.815, 0], [0.206, 0.072, 0.156], undefined, { glow: 0.06 }); H.put(new THREE.TorusGeometry(1, 0.05, 5, 28), C.beltL, [0, 0.846, 0], [0.204, 0.154, 0.2], [Math.PI / 2, 0, 0], { line: 0, glow: 0.08 });
  H.put(ball, C.beltL, [0.12, 0.81, 0.142], [0.04, 0.036, 0.032], undefined, { line: 0.008, glow: 0.08 }); for (const [x, y, r] of [[0.105, 0.72, -0.12], [0.152, 0.735, 0.22]]) H.put(shape(THREE, [[-0.026, -0.085], [0.03, -0.075], [0.02, 0.08], [-0.02, 0.08]], 0.012, 0.005), C.belt, [x, y, 0.168], [1, 1, 1], [-0.14, 0.3, r], { line: 0.007, glow: 0.06 });
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 근육진 팔. 팔뚝 아래부터 손끝까지 남색
    A.put(ball, C.skin, q(0.325, 1.165, 0), [0.108, 0.106, 0.106], undefined, { glow: 0.05 }); tube(A, q(0.345, 1.12, 0), q(0.428, 0.95, 0), 0.088, 0.07, C.skin, { glow: 0.05 }); A.put(ball, C.skinL, q(0.392, 1.045, 0.03), [0.07, 0.092, 0.064], [0, 0, s * 0.45], { line: 0, glow: 0.05 }); flake(A, q(0.42, 1.17, 0.03), 0.062, [-0.2, s * 1.2, 0]);
    F.put(ball, C.skin, q(0.432, 0.94, 0), [0.075, 0.076, 0.075], undefined, { glow: 0.05 }); tube(F, q(0.45, 0.8, 0.004), q(0.434, 0.93, 0), 0.08, 0.076, C.skin, { glow: 0.05 }); tube(F, q(0.462, 0.72, 0.006), q(0.45, 0.83, 0.004), 0.062, 0.084, C.navy); F.put(new THREE.TorusGeometry(0.081, 0.012, 6, 20), C.ice, q(0.45, 0.832, 0.004), undefined, [Math.PI / 2, s * 0.13, 0], { line: 0, glow: 0.5 });
    F.put(ball, C.navy, q(0.468, 0.645, 0.012), [0.078, 0.082, 0.088]); for (let i = 0; i < 4; i++) { const z = 0.068 - i * 0.041; F.put(low, C.navyL, q(0.452, 0.588, z + 0.008), [0.05, 0.036, 0.0225], undefined, { line: 0.006 }); F.put(low, C.navy, q(0.418, 0.622, z + 0.008), [0.028, 0.042, 0.0215], undefined, { line: 0.005 }); } F.put(ball, C.navyL, q(0.424, 0.655, 0.075), [0.03, 0.05, 0.03], [0.5, 0, 0], { line: 0.007 }); // 꽉 쥔 주먹
    // 풍성한 바지. 종아리에서 오므라져요
    U.put(ball, C.pants, q(0.15, 0.63, 0), [0.145, 0.155, 0.158]); tube(U, q(0.186, 0.4, 0.012), q(0.15, 0.64, 0), 0.158, 0.146, C.pants, {}, 16); U.put(low, C.pantsL, q(0.196, 0.53, 0.106), [0.05, 0.14, 0.05], [0, 0, s * 0.12], { line: 0 });
    L.put(ball, C.pants, q(0.19, 0.38, 0.012), [0.158, 0.125, 0.16]); tube(L, q(0.193, 0.25, 0.004), q(0.19, 0.38, 0.012), 0.102, 0.156, C.pants, {}, 16); L.put(ball, C.pants, q(0.192, 0.285, 0.006), [0.132, 0.065, 0.134]); L.put(low, C.pantsL, q(0.225, 0.36, 0.125), [0.045, 0.075, 0.035], [0.2, 0, 0], { line: 0 }); L.put(new THREE.TorusGeometry(0.092, 0.018, 6, 20), C.navyL, q(0.193, 0.236, 0.003), undefined, [Math.PI / 2, 0, 0], { line: 0.006 });
    // 맨발
    tube(L, q(0.195, 0.07, 0), q(0.193, 0.24, 0.002), 0.056, 0.07, C.skin, { glow: 0.05 }); L.put(ball, C.skin, q(0.198, 0.056, 0.035), [0.076, 0.055, 0.115], undefined, { glow: 0.05 }); for (let i = 0; i < 5; i++) L.put(low, C.navy, q(0.148 + i * 0.026, 0.034, 0.152 - i * 0.012), [i ? 0.017 : 0.022, i ? 0.02 : 0.024, 0.028], undefined, { line: 0.005 });
  }
  // 얼굴: 치켜뜬 금빛 눈과 자신만만한 웃음
  M.put(ball, C.skin, [0, 1.575, 0.01], [0.228, 0.242, 0.212], undefined, face); M.put(ball, C.skin, [0, 1.462, 0.05], [0.158, 0.115, 0.155], undefined, face);
  for (const s of [1, -1]) {
    M.put(ball, C.skin, [s * 0.23, 1.54, 0], [0.034, 0.056, 0.042], [0, s * 0.3, 0], { ...face, line: 0.009 }); M.put(low, C.skinD, [s * 0.246, 1.54, 0.016], [0.013, 0.032, 0.02], undefined, { line: 0, glow: 0.1 });
    const eye = shape(THREE, [[-0.066, -0.026], [-0.02, -0.044], [0.036, -0.034], [0.07, 0.03], [0.012, 0.03], [-0.052, 0.004]].map(([x, y]) => [s * x, y])[s > 0 ? 'slice' : 'reverse'](), 0.03, 0.006); M.put(eye, C.white, [s * 0.09, 1.562, 0.196], [1.0, 1.02, 1], [0, s * 0.38, 0], { line: 0.012, glow: 0.4 });
    M.put(low, C.gold, [s * 0.082, 1.558, 0.222], [0.031, 0.036, 0.012], [0, s * 0.36, 0], { line: 0.004, glow: 0.65 }); M.put(low, C.ink, [s * 0.082, 1.558, 0.232], [0.012, 0.022, 0.008], [0, s * 0.36, 0], { line: 0 }); M.put(low, C.white, [s * 0.082 + 0.011, 1.572, 0.24], [0.007, 0.008, 0.004], undefined, { line: 0, glow: 0.8 });
    M.put(shape(THREE, [[-0.074, -0.024], [0.0, -0.004], [0.082, 0.034], [0.07, 0.052], [-0.01, 0.026], [-0.07, 0.006]].map(([x, y]) => [s * x, y])[s > 0 ? 'slice' : 'reverse'](), 0.03, 0.007), C.hairD, [s * 0.092, 1.62, 0.2], [1, 1, 1], [-0.08, s * 0.4, 0], { line: 0.006, glow: 0.08 });
    M.put(low, 0xff8c9c, [s * 0.15, 1.5, 0.158], [0.036, 0.018, 0.012], [0, s * 0.75, 0], { line: 0, glow: 0.15 }); flake(M, [s * 0.183, 1.47, 0.139], 0.034, [0, s * 0.9, 0], C.ice, 0.6);
  }
  M.put(low, C.skinL, [0, 1.512, 0.226], [0.02, 0.016, 0.016], undefined, { line: 0, glow: 0.06 });
  { const g = shape(THREE, [[-0.08, 0.026], [0, 0.002], [0.086, 0.034], [0.06, -0.026], [0, -0.044], [-0.05, -0.028]].reverse(), 0.02, 0.005); M.put(g, 0x7a2440, [0.004, 1.447, 0.197], [0.95, 1, 1], undefined, { line: 0.007 }); M.put(g, C.white, [0.004, 1.448, 0.206], [0.8, 0.72, 0.8], undefined, { line: 0, glow: 0.35 }); }
  // 짧고 삐죽삐죽한 분홍 머리
  { M.put(ball, C.hair, [0, 1.665, -0.035], [0.244, 0.19, 0.222], undefined, { glow: 0.06 }); M.put(ball, C.hairD, [0, 1.56, -0.075], [0.226, 0.19, 0.17], undefined, { glow: 0.05 });
    const spike = (a, b, r, col, w = 1) => { const d = V(b).sub(V(a)), l = d.length(), g = new THREE.ConeGeometry(1, 1, 7, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, k = 1 + 0.45 * Math.sin(Math.PI * t); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(r * w, l, r)); M.put(g, col, undefined, undefined, undefined, { m, line: 0.01, glow: 0.07 }); };
    const cols = [C.hair, C.hairL, C.hairD]; let i = 0;
    for (const [n, e, up, len, r] of [[8, 1.12, 0.02, 0.15, 0.078], [8, 0.78, 0.5, 0.17, 0.085], [6, 0.42, 0.85, 0.17, 0.085], [1, 0, 1, 0.16, 0.085]]) for (let k = 0; k < n; k++) { const a = (k + (n === 8 && e < 1 ? 0.5 : 0)) / n * Math.PI * 2 + 0.2, f = Math.cos(a), sx = Math.sin(a); if (e > 1 && f > 0.55) continue; const o = [sx * 0.2 * e, 1.665 + 0.13 * up, -0.035 + f * 0.18 * e], d = [sx * e * 0.8 + 0.1, 0.35 + up * 0.75, f * e * 0.65 - 0.2], l = Math.hypot(...d); spike(o, o.map((v, j) => v + d[j] / l * len * (0.9 + 0.2 * (i % 3) / 2)), r, cols[i++ % 3]); }
    for (const [x, y, dx, dy, r, c] of [[-0.15, 1.72, -0.05, -0.075, 0.05, C.hair], [-0.085, 1.745, -0.035, -0.095, 0.052, C.hairL], [-0.01, 1.755, 0.02, -0.085, 0.052, C.hair], [0.07, 1.745, 0.045, -0.1, 0.053, C.hairL], [0.145, 1.72, 0.06, -0.08, 0.05, C.hair]]) spike([x, y, 0.145 - Math.abs(x) * 0.35], [x + dx, y + dy, 0.226 - Math.abs(x) * 0.42], r, c, 1); // 이마로 내려온 앞머리
    for (const s of [1, -1]) spike([s * 0.212, 1.65, 0.045], [s * 0.236, 1.52, 0.075], 0.042, C.hairD, 0.7); }
  return P;
}
export function prep(THREE) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = skin(THREE);
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); if (n === 'Head') { b.scale.setScalar(1.1); b.position.y -= 0.035; } (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(pack(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.6, 16, idle), run: clip(THREE, 'run', 0.6, 16, run), strike };
}

// ----- 동작 -----
const WIDE = { Thigh_L: [-0.62, 0, 0.34], Shin_L: [0.72, 0, -0.26], Thigh_R: [0.3, 0, -0.34], Shin_R: [0.5, 0, 0.26] };
const BASE = { h: -0.075, Hip: [0, -0.3, 0], Torso: [0.06, -0.14, 0], Head: [-0.02, 0.4, 0], Arm_L: [-0.95, 0, 0.5], Fore_L: [-1.05, 0, 0.1], Arm_R: [0.1, 0, -0.62], Fore_R: [-1.45, 0, 0], ...WIDE }; // 넓게 버티고 선 무술 자세
const pose = (o) => ({ ...BASE, Hip: [0, 0, 0], Head: [0, 0, 0], ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.9); return { ...BASE, h: BASE.h + s * 0.014, Torso: [0.06 + s * 0.02, -0.14, 0], Head: [-0.02 - s * 0.012, 0.4 + c * 0.03, 0], Arm_L: [-0.95 + s * 0.07, 0, 0.5 + c * 0.03], Fore_L: [-1.05 + c * 0.08, 0, 0.1], Arm_R: [0.1 + c * 0.05, 0, -0.62 - s * 0.03], Fore_R: [-1.45 + s * 0.06, 0, 0] }; };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return { h: -0.05 + Math.abs(c) * 0.055, Hip: [0.08, s * 0.14, 0], Torso: [0.36, -s * 0.24, 0], Head: [-0.34, s * 0.12, 0], Arm_L: [s * 0.95 + 0.15, 0, 0.32], Fore_L: [-1.35, 0, 0], Arm_R: [-s * 0.95 + 0.15, 0, -0.32], Fore_R: [-1.35, 0, 0], Thigh_L: [-s * 1.0 - 0.2, 0, 0.08], Thigh_R: [s * 1.0 - 0.2, 0, -0.08], Shin_L: [0.35 + Math.max(0, c) * 1.15, 0, 0], Shin_R: [0.35 + Math.max(0, -c) * 1.15, 0, 0] }; };
function turn(THREE, p, n, out) { return out.setFromEuler(new THREE.Euler(...(p[n] || [0, 0, 0]))); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const flip = (p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k.endsWith('_L') ? k.slice(0, -1) + 'R' : k.endsWith('_R') ? k.slice(0, -1) + 'L' : k, Array.isArray(v) ? [v[0], -v[1], -v[2]] : v]));
const COCK = pose({ h: -0.09, Torso: [0.02, -0.62, 0], Head: [0, 0.55, 0], Arm_R: [0.75, 0, -0.4], Fore_R: [-2.0, 0, 0], Arm_L: [-1.4, 0, 0.1], Fore_L: [-0.5, 0, 0] }), PUNCH = pose({ h: -0.13, Hip: [0, 0.2, 0], Torso: [0.2, 0.5, 0], Head: [-0.12, -0.6, 0], Arm_R: [-1.72, 0, 0.42], Fore_R: [0, 0, 0], Arm_L: [0.6, 0, 0.42], Fore_L: [-2.0, 0, 0], ...WIDE, Thigh_L: [-0.95, 0, 0.2], Shin_L: [0.95, 0, -0.1], Thigh_R: [0.6, 0, -0.26] });
const COCK2 = flip(COCK), PUNCH2 = flip(PUNCH);
const KNEE = pose({ h: -0.02, Hip: [0, -0.9, 0], Torso: [0, -0.35, 0], Head: [0, 0.8, 0], Arm_L: [-0.5, 0, 0.9], Arm_R: [-0.4, 0, -0.9], Fore_L: [-1.2, 0, 0], Fore_R: [-1.2, 0, 0], Thigh_R: [-1.25, 0, -0.3], Shin_R: [1.7, 0, 0], Thigh_L: [0.05, 0, 0.05], Shin_L: [0.12, 0, 0] });
const KICK = (y, up = -1.68) => pose({ h: 0.03, Hip: [-0.16, y, 0], Torso: [-0.22, -0.3, 0], Head: [0.1, 0, 0], Arm_L: [-0.3, 0, 1.25], Arm_R: [0.4, 0, -1.1], Fore_L: [-0.7, 0, 0], Fore_R: [-0.7, 0, 0], Thigh_R: [up, 0, -0.1], Shin_R: [0.04, 0, 0], Thigh_L: [0.14, 0, 0.05], Shin_L: [0.1, 0, 0] }), K1 = KICK(-0.5), K2 = KICK(0.95), K3 = KICK(2.5, -1.35), K4 = pose({ h: -0.08, Hip: [0, 4.3, 0], Thigh_R: [-0.5, 0, -0.3], Shin_R: [0.8, 0, 0], Thigh_L: [-0.2, 0, 0.2], Shin_L: [0.4, 0, 0] }), K5 = pose({ h: -0.12, Hip: [0, 6.0, 0], Torso: [0.15, 0, 0], ...WIDE });
const READY = pose({ h: -0.17, Torso: [0.16, -0.35, 0], Head: [-0.12, 0.35, 0], Arm_L: [-1.35, 0, 0.35], Fore_L: [-0.55, 0, 0], Arm_R: [0.35, 0, -0.75], Fore_R: [-1.9, 0, 0], Thigh_L: [-0.85, 0, 0.5], Shin_L: [1.05, 0, -0.42], Thigh_R: [0.05, 0, -0.62], Shin_R: [0.9, 0, 0.45] }), DEEP = { h: -0.16, Thigh_L: [-0.95, 0, 0.42], Shin_L: [1.1, 0, -0.34], Thigh_R: [0.4, 0, -0.5], Shin_R: [0.72, 0, 0.36] };
const RUSH1 = { ...PUNCH, ...DEEP }, RUSH2 = { ...PUNCH2, ...DEEP }, PULL = pose({ ...DEEP, h: -0.2, Torso: [-0.12, 0, 0], Head: [0.06, 0, 0], Arm_R: [0.8, 0, -0.5], Fore_R: [-2.0, 0, 0], Arm_L: [0.8, 0, 0.5], Fore_L: [-2.0, 0, 0] }), BOTH = pose({ ...DEEP, Torso: [0.34, 0, 0], Head: [-0.28, 0, 0], Arm_R: [-1.88, 0, 0.14], Fore_R: [0, 0, 0], Arm_L: [-1.88, 0, -0.14], Fore_L: [0, 0, 0] });
const LEAN = pose({ h: -0.12, Torso: [0.65, 0, 0], Head: [-0.55, 0, 0], Arm_L: [0.95, 0, 0.35], Fore_L: [-0.4, 0, 0], Arm_R: [0.95, 0, -0.35], Fore_R: [-0.4, 0, 0], Thigh_L: [-1.25, 0, 0.1], Shin_L: [1.15, 0, 0], Thigh_R: [0.75, 0, -0.1], Shin_R: [0.5, 0, 0] }), STOP = pose({ h: -0.2, Torso: [0.24, -0.4, 0], Head: [-0.15, 0.4, 0], ...DEEP });
const GUARD = pose({ h: -0.13, Torso: [0.05, 0, 0], Head: [-0.02, 0, 0], Arm_L: [-1.25, 0, 0.12], Fore_L: [-1.3, 0, 0.75], Arm_R: [-1.25, 0, -0.12], Fore_R: [-1.3, 0, -0.75], Thigh_L: [-0.5, 0, 0.48], Shin_L: [0.75, 0, -0.38], Thigh_R: [-0.3, 0, -0.48], Shin_R: [0.75, 0, 0.38] }), BLAST = pose({ h: -0.17, Torso: [0.12, 0, 0], Head: [-0.12, 0, 0], Arm_L: [-0.35, 0, 1.45], Fore_L: [-0.1, 0, 0], Arm_R: [-0.35, 0, -1.45], Fore_R: [-0.1, 0, 0], ...DEEP });
// [시각, 자세(없으면 평소 자세)]. 1 정권, 2 쌍권, 3 돌려차기, ult 난타, dash 순보, guard 막는 자세, counter 되받아치기
const MOVES = {
  1: [[0, null], [0.07, COCK], [0.14, PUNCH], [0.27, PUNCH], [0.55, null]], 2: [[0, null], [0.05, COCK2], [0.12, PUNCH2], [0.21, PUNCH], [0.34, PUNCH], [0.62, null]], 3: [[0, null], [0.05, KNEE], [0.09, K1], [0.15, K2], [0.24, K3], [0.34, K4], [0.44, K5], [0.75, null]],
  ult: [[0, null], [0.16, READY], [0.44, READY], ...Array.from({ length: 20 }, (_, i) => [0.5 + 1.32 * (i / 19) ** 0.8, i % 2 ? RUSH2 : RUSH1]), [1.92, PULL], [1.99, PULL], [2.05, BOTH], [2.5, BOTH], [2.85, null]],
  dash: [[0, null], [0.05, LEAN], [0.17, LEAN], [0.24, STOP], [0.34, STOP], [0.55, null]], guard: [[0, null], [0.08, GUARD], [0.8, GUARD], [1, null]], counter: [[0, GUARD], [0.07, BLAST], [0.32, BLAST], [0.6, null]]
}, SHARP = new Set([PUNCH, PUNCH2, BOTH, BLAST]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
