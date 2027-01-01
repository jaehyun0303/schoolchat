// 레미 모델: 긴 가죽 코트를 걸친 카드 마법사. 모양, 뼈대, 동작, 재질을 모두 여기서 만들어요 (모델 파일 없음)
// 앞 = +z, 왼쪽 = +x. 시각은 remy_vfx3d.js, popmap.js의 REMY와 맞췄어요
// 재질: 꼭짓점마다 surf 번호(0 천, 1 가죽, 2 갑옷·금속, 3 살갗, 4 머리카락)가 있어서, 거칠기와 잔주름과 반짝임이 서로 달라요
import { Bag, pack } from './captain.js';
import { shape, pipe, skin, cloth, steps } from './magus.js';
const JOINT = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.72, 0], Torso: ['Hip', 0, 0.82, 0], Head: ['Torso', 0, 1.28, 0.02], Staff: ['Torso', 0, 1.08, -0.25],
  Arm_L: ['Torso', 0.29, 1.17, 0], Fore_L: ['Arm_L', 0.41, 0.95, 0], Cards: ['Fore_L', 0.445, 0.6, 0.02], Arm_R: ['Torso', -0.29, 1.17, 0], Fore_R: ['Arm_R', -0.41, 0.95, 0],
  Thigh_L: ['Hip', 0.125, 0.68, 0], Shin_L: ['Thigh_L', 0.165, 0.39, 0.02], Thigh_R: ['Hip', -0.125, 0.68, 0], Shin_R: ['Thigh_R', -0.165, 0.39, 0.02],
  Tail_L: ['Hip', 0.02, 0.84, -0.1], Hem_L: ['Tail_L', 0.14, 0.5, -0.24], Tail_R: ['Hip', -0.02, 0.84, -0.1], Hem_R: ['Tail_R', -0.14, 0.5, -0.24]
};
const NAMES = Object.keys(JOINT), CLOTH = 0, HIDE = 1, PLATE = 2, FLESH = 3, HAIR = 4;
const C = { skin: 0xf4b48e, skinD: 0xd98b6b, hair: 0x221a30, hairL: 0x3a2c54, streak: 0x9b3fd6, coat: 0x6a4230, coatL: 0x875843, coatD: 0x3c2433, trim: 0x33264f, trimL: 0x4a3873, pink: 0xff5ce0, suit: 0x2c2450, suitL: 0x40356f, plate: 0xb04fd0, plateL: 0xcf74e8, plateD: 0x7a35a6, black: 0x1a1524, belt: 0x4b3029, steel: 0x8d86a8, steelL: 0xc9c3de, boot: 0x3a2833, staff: 0xa044f0, card: 0xfff3ff, magic: 0xff3fd2, white: 0xffffff, ink: 0x0d1424 };

class Mix extends Bag { // 재질 번호도 같이 담는 Bag
  constructor(T) { super(T); this.s = []; this.k = CLOTH; }
  vert(...a) { super.vert(...a); this.s.push(this.k); }
  of(k) { this.k = k; return this; }
}
function wrap(THREE, B, at) { const g = pack(THREE, B, at); g.setAttribute('surf', new THREE.Float32BufferAttribute(B.s, 1)); return g; }

// ----- 재질: 가죽 결, 천 짜임, 갑옷 긁힘을 무늬 파일 없이 셰이더에서 만들어요. 멀어지면 저절로 옅어져서 지글거리지 않아요 -----
function stuff(THREE) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow, surf; varying float vGlow, vSurf; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow; vSurf = surf; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vGlow, vSurf; varying vec3 vAt; float gRough, gGrain;
float h3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float grain(vec3 p, float k) { if (k < .5) return .5 + .25 * (sin(p.y * 420.) + sin((p.x + p.z) * 420.)); if (k < 1.5) { mat3 R = mat3(.36, .48, -.8, -.8, .6, 0., .48, .64, .6); vec3 q = R * p; float a = vn(q * 62. + 2. * vn(q * 24.)), b = vn(R * q * 15. + 7.); return abs(a - .5) * 1.1 + b * .9; } if (k < 2.5) return vn(vec3(p.x * 30., p.y * 190., p.z * 30.)) * .5; if (k < 3.5) return .5; return vn(vec3(p.x * 130., p.y * 14., p.z * 130.)) * 1.2; }`)
      .replace('#include <roughnessmap_fragment>', `float kS = floor(vSurf + .5), px = length(fwidth(vAt)), near_ = 1. - smoothstep(.006, .03, px); gGrain = mix(.5, grain(vAt, kS), near_);
float roughnessFactor = kS < .5 ? .92 : kS < 1.5 ? .46 + .34 * (gGrain - .5) : kS < 2.5 ? .26 + .2 * gGrain : kS < 3.5 ? .62 : .4; roughnessFactor = clamp(roughnessFactor, .16, 1.); gRough = roughnessFactor; if (kS > .5 && kS < 1.5) diffuseColor.rgb *= .84 + .32 * gGrain; else if (kS < .5) diffuseColor.rgb *= .93 + .14 * gGrain;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float amp = (kS < .5 ? .0011 : kS < 1.5 ? .004 : kS < 2.5 ? .0011 : kS < 3.5 ? 0. : .0045) * near_; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1), hx = dFdx(gGrain) * amp, hy = dFdy(gGrain) * amp; vec3 gr = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 v = normalize(vViewPosition), r = reflect(-v, normal); float f = pow(1. - clamp(dot(v, normal), 0., 1.), 4.), sky = smoothstep(-.15, .9, r.y), soft = 1. - gRough; vec3 env = mix(vec3(.20, .12, .26), vec3(.92, .90, 1.), sky); totalEmissiveRadiance += diffuseColor.rgb * vGlow + env * soft * soft * (.10 + .8 * f) * (kS > 2.5 && kS < 3.5 ? .3 : 1.) * (kS > 1.5 && kS < 2.5 ? mix(vec3(1.), diffuseColor.rgb * 2.2, .6) : vec3(1.)); }`);
  };
  m.customProgramCacheKey = () => 'remy'; return m;
}

// ----- 모양 -----
const BACK = Math.PI, coatAt = (sd) => (u, v, k) => { // 코트 자락. u 0 = 등 가운데, 1 = 앞쪽 끝. v 0 = 허리, 1 = 밑단
  const a = BACK - sd * (u * 2.3 - 0.06), fl = v ** 1.25, wave = Math.sin(u * 8.5 + 0.6) * 0.032 * v * v, rx = 0.226 + 0.2 * fl + wave - k, rz = 0.178 + 0.25 * fl + wave - k, cut = 0.07 * u * v; return [Math.sin(a) * rx, 0.86 - 0.7 * v + cut + 0.03 * v * v * Math.sin(u * 6), Math.cos(a) * rz - 0.05 * fl];
};
function sculpt(THREE) {
  const P = {}; for (const n of NAMES) P[n] = new Mix(THREE); const ball = new THREE.SphereGeometry(1, 16, 10), low = new THREE.SphereGeometry(1, 9, 6), box = new THREE.BoxGeometry(1, 1, 1), V = (a) => new THREE.Vector3(...a), Y = V([0, 1, 0]);
  const tube = (B, a, b, ra, rb, col, o = {}, seg = 12) => { const d = V(b).sub(V(a)), L = d.length(), g = new THREE.CylinderGeometry(rb, ra, L, seg, 1), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), m = new THREE.Matrix4().compose(V(a).add(V(b)).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, o.flat || 1)); B.put(g, col, undefined, undefined, undefined, { ...o, m }); };
  const poly = (l, s, d, b) => shape(THREE, l.map(([x, y]) => [s * x, y])[s > 0 ? 'slice' : 'reverse'](), d, b);
  const stitch = (B, f, n, r = 0.0062) => { // 분홍 실로 박음질한 선
    for (let i = 0; i < n; i++) { const a = V(f((i + 0.2) / n)), b = V(f((i + 0.72) / n)), d = b.clone().sub(a), l = d.length(); if (l < 1e-5) continue; B.put(box, C.pink, undefined, undefined, undefined, { m: new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(r, l, r)), line: 0, glow: 0.5 }); } };
  const gem = (B, at, r, rot, glow = 0.75) => { B.of(PLATE).put(new THREE.OctahedronGeometry(1), C.magic, at, [r * 0.72, r, r * 0.35], rot, { line: 0.006, glow }); }; // 레미의 표식: 다이아
  const card = (B, at, rot, h, o = {}) => { const m = new THREE.Matrix4().compose(V(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(h, h, h)), w = 0.68; B.of(PLATE).put(box, C.card, [0, 0.5, 0], [w, 1, 0.035], undefined, { m, line: 0.006, glow: 0.35, ...o }); for (const z of [0.02, -0.02]) { B.put(box, 0x8f1fbf, [0, 0.5, z], [w * 0.8, 0.84, 0.02], undefined, { m, line: 0, glow: 0.3 }); B.put(new THREE.OctahedronGeometry(1), C.magic, [0, 0.5, z * 1.5], [0.17, 0.27, 0.02], undefined, { m, line: 0, glow: 0.95 }); } };
  const T = P.Torso, H = P.Hip, M = P.Head;
  // 몸통: 짙은 보라 옷 위에 자주색 갑옷
  T.of(CLOTH).put(ball, C.suit, [0, 1.1, 0], [0.232, 0.17, 0.15]); T.put(ball, C.suit, [0, 0.94, 0], [0.18, 0.19, 0.128]);
  for (const s of [1, -1]) { T.of(PLATE).put(poly([[-0.07, 0.05], [0.06, 0.056], [0.084, -0.006], [0.05, -0.052], [-0.066, -0.044]], s, 0.03, 0.016), C.plate, [s * 0.082, 1.098, 0.132], [1, 1, 1], [-0.1, s * 0.34, 0], { line: 0.006, glow: 0.05 }); for (let i = 0; i < 3; i++) T.put(poly([[-0.034, 0.02], [0.03, 0.026], [0.036, -0.012], [0.02, -0.026], [-0.034, -0.022]], s, 0.014, 0.008), i % 2 ? C.plate : C.plateL, [s * 0.041, 0.998 - i * 0.056, 0.13 - i * 0.006], [1, 1, 1], [-0.04, s * 0.22, 0], { line: 0.005, glow: 0.05 }); T.put(poly([[-0.018, -0.1], [0.026, -0.05], [0.03, 0.07], [-0.01, 0.09]], s, 0.016, 0.005), C.plateD, [s * 0.115, 0.95, 0.103], [1, 1, 1], [-0.06, s * 0.75, 0], { line: 0.006 }); }
  T.of(PLATE).put(shape(THREE, [[-0.075, 0.05], [-0.07, 0.012], [-0.03, -0.045], [0.03, -0.045], [0.07, 0.012], [0.075, 0.05]].reverse(), 0.02, 0.007), C.trim, [0, 1.185, 0.15], [1, 1, 1], [-0.3, 0, 0], { line: 0.007 }); gem(T, [0, 1.182, 0.173], 0.03, [-0.3, 0, 0]);
  for (let i = 0; i < 3; i++) T.of(CLOTH).put(new THREE.TorusGeometry(1, 0.27, 6, 20), i % 2 ? 0x2c2340 : C.black, [0, 1.245 + i * 0.036, 0.008], [0.098 - i * 0.004, 0.092 - i * 0.004, 0.1], [Math.PI / 2 + (i - 1) * 0.08, 0, 0], { line: 0.005 }); // 목도리
  { // 앞이 열린 코트 몸판과 크게 젖힌 깃
    const at = (u, v, k) => { const y = 0.83 + 0.42 * v, open = 0.74 - 0.12 * v, a = open + (Math.PI * 2 - 2 * open) * (u + 1) / 2, c = Math.max(0, 1 - Math.abs(v - 0.66) * 1.5), rx = 0.222 + 0.064 * c - k - Math.max(0, v - 0.82) * 0.5, rz = 0.172 + 0.024 * c - k - Math.max(0, v - 0.82) * 0.2; return [Math.sin(a) * rx, y, Math.cos(a) * rz]; };
    T.of(HIDE); cloth(THREE, T, at, steps(-1, 1, 30), steps(0, 1, 9), (u, v) => (v > 0.78 ? C.trim : Math.abs(u) > 0.93 ? C.coatD : C.coat), C.coatD, 0.014); for (const u of [-1, 1]) { T.put(pipe(THREE, steps(0, 1, 6).map((v) => at(u, v, 0.005)), () => 0.0125, 12, 6), C.ink, undefined, undefined, undefined, { line: 0 }); stitch(T, (t) => at(u * 0.9, t * 0.72, -0.006), 7); } stitch(T, (t) => at(-0.9 + t * 1.8, 0.775, -0.006), 22); stitch(T, (t) => at(0, t * 0.74, -0.006), 7);
    for (const s of [1, -1]) { T.of(HIDE).put(poly([[-0.05, -0.2], [0.03, -0.11], [0.02, -0.06], [0.082, -0.03], [0.085, 0.1], [0.012, 0.135], [-0.022, 0.03]], s, 0.022, 0.006), C.coatL, [s * 0.145, 1.145, 0.158], [1, 1, 1], [-0.1, s * 0.5, s * 0.06], { line: 0.008 }); stitch(T, (t) => [s * (0.198 - 0.01 * t), 1.1 + t * 0.13, 0.152 - t * 0.02], 4, 0.005); }
    const col = (u, v, k) => { const a = Math.PI + u * 1.95, r = 0.128 + 0.062 * v - k; return [Math.sin(a) * r * 1.12, 1.235 + v * (0.15 - 0.07 * u * u), 0.0 + Math.cos(a) * r * 0.98 - 0.012]; }; cloth(THREE, T.of(HIDE), col, steps(-1, 1, 20), steps(0, 1, 4), () => C.coatL, C.trim, 0.016); T.put(pipe(THREE, steps(-1, 1, 18).map((u) => col(u, 1, 0.008)), () => 0.0125, 34, 6), C.ink, undefined, undefined, undefined, { line: 0 }); // 세운 깃
    card(T, [0.158, 1.03, 0.18], [-0.12, 0.5, -0.22], 0.088);
    gem(T, [0, 1.06, -0.206], 0.07, [0, 0, 0]); for (const s of [1, -1]) stitch(T, (t) => { const a = t * Math.PI; return [s * Math.sin(a) * 0.085, 1.06 + Math.cos(a) * 0.11, -0.2]; }, 7, 0.006); // 등의 다이아
  }
  // 허리띠
  H.of(CLOTH).put(ball, C.suit, [0, 0.73, 0], [0.19, 0.12, 0.148]); H.of(HIDE).put(new THREE.CylinderGeometry(1, 1.03, 1, 26), C.belt, [0, 0.818, 0], [0.19, 0.056, 0.14]); H.of(PLATE).put(box, C.steel, [0, 0.818, 0.143], [0.085, 0.06, 0.02], undefined, { line: 0.007 }); gem(H, [0, 0.818, 0.158], 0.022);
  H.of(HIDE).put(new THREE.TorusGeometry(1, 0.09, 6, 26), C.belt, [0, 0.765, 0.004], [0.2, 0.158, 0.2], [Math.PI / 2, 0.16, 0], { line: 0.006 }); H.put(box, C.belt, [0.19, 0.69, 0.07], [0.06, 0.09, 0.075], [0, 0.6, 0.06], { line: 0.008 }); H.put(box, C.coatL, [0.196, 0.722, 0.075], [0.066, 0.035, 0.08], [0, 0.6, 0.06], { line: 0.006 }); card(H, [0.118, 0.67, 0.152], [-0.1, 0.35, 0.24], 0.105); card(H, [0.13, 0.672, 0.162], [-0.1, 0.4, -0.06], 0.105);
  // 코트 자락: 좌우로 갈라지고, 밑단은 한 번 더 꺾여요
  for (const s of [1, -1]) { const E = s > 0 ? '_L' : '_R', at = coatAt(s), U = steps(0, 1, 15), paint = (u, v) => (v > 0.9 || u > 0.94 ? C.trim : v > 0.66 && v < 0.69 ? C.coatD : C.coat), mid = 0.52;
    for (const [n, a, b] of [['Tail', 0, mid], ['Hem', mid - 0.03, 1]]) { const B = P[n + E].of(HIDE), F = (u, v, k) => at(u, v, k + (n === 'Hem' ? 0.006 * Math.max(0, 1 - (v - a) * 14) : 0)); if (s < 0) cloth(THREE, B, (u, v, k) => F(1 - u, v, k), U, steps(a, b, 7), (u, v) => paint(1 - u, v), C.coatD, 0.014); else cloth(THREE, B, F, U, steps(a, b, 7), paint, C.coatD, 0.014);
      for (const u of [0, 1]) B.put(pipe(THREE, steps(a, b, 6).map((v) => at(u, v, 0.006)), () => 0.0125, 12, 6), C.ink, undefined, undefined, undefined, { line: 0 }); if (b === 1) B.put(pipe(THREE, steps(0, 1, 14).map((u) => at(u, 1, 0.006)), () => 0.0125, 30, 6), C.ink, undefined, undefined, undefined, { line: 0 });
      stitch(B, (t) => at(0.9, a + (b - a) * t * 0.95, -0.006), 6); stitch(B, (t) => at(0.07, a + (b - a) * t * 0.95, -0.006), 6); if (b === 1) { stitch(B, (t) => at(0.05 + t * 0.86, 0.885, -0.006), 15); stitch(B, (t) => at(0.05 + t * 0.86, 0.64, -0.006), 15); } else stitch(B, (t) => at(0.46, 0.06 + t * (b - 0.1), -0.006), 7); } }
  // 등에 비스듬히 멘 봉
  { const S = P.Staff.of(PLATE), a = [0.36, 0.52, -0.25], b = [-0.42, 1.78, -0.25], L = (t) => a.map((v, i) => v + (b[i] - v) * t); tube(S, a, b, 0.027, 0.027, C.staff, { glow: 0.28 }); for (const t of [0.02, 0.31, 0.5, 0.69, 0.98]) tube(S, L(t - 0.016), L(t + 0.016), 0.037, 0.037, C.steelL, { glow: 0.05 }); for (const t of [0.17, 0.83]) tube(S, L(t - 0.09), L(t + 0.09), 0.0315, 0.0315, C.magic, { glow: 0.6, line: 0.008 }); tube(S.of(HIDE), L(0.455), L(0.545), 0.035, 0.035, C.belt); }
  // 손에 부채처럼 펼친 카드
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.3; card(P.Cards, [0.445 + Math.sin(a) * -0.01, 0.565, 0.045 + i * 0.0085], [Math.PI - 0.1, 0, a], 0.2); }
  for (const s of [1, -1]) {
    const E = s > 0 ? '_L' : '_R', A = P['Arm' + E], F = P['Fore' + E], U = P['Thigh' + E], L = P['Shin' + E], q = (x, y, z) => [x * s, y, z];
    // 가죽 소매: 어깨는 보라 덧댐, 팔꿈치에 주름, 소맷부리 아래로 손목 보호대
    A.of(HIDE).put(ball, C.trim, q(0.3, 1.17, 0), [0.108, 0.1, 0.108]); tube(A, q(0.322, 1.12, 0), q(0.408, 0.95, 0), 0.094, 0.083, C.coat); A.put(ball, C.trimL, q(0.325, 1.2, 0), [0.093, 0.064, 0.1], [0, 0, s * -0.5], { line: 0.006 }); gem(A, q(0.395, 1.175, 0.02), 0.036, [0, s * 1.35, 0]); stitch(A, (t) => q(0.33 + 0.075 * Math.cos((t - 0.5) * 2.6), 1.105 - 0.015 * Math.cos((t - 0.5) * 2.6), Math.sin((t - 0.5) * 2.6) * 0.104), 9);
    F.of(HIDE).put(ball, C.coat, q(0.412, 0.94, 0), [0.086, 0.082, 0.086]); tube(F, q(0.43, 0.82, 0.004), q(0.414, 0.93, 0), 0.088, 0.084, C.coat); for (const y of [0.985, 0.9]) F.put(new THREE.TorusGeometry(1, 0.11, 5, 18), C.coatL, q(0.409, y - 0.02, 0), [0.083, 0.083, 0.1], [Math.PI / 2, s * 0.14, 0], { line: 0.005 }); tube(F, q(0.433, 0.795, 0.004), q(0.428, 0.845, 0.004), 0.097, 0.095, C.trim); stitch(F, (t) => { const a = t * Math.PI * 2; return q(0.43 + Math.cos(a) * 0.097, 0.822, 0.004 + Math.sin(a) * 0.097); }, 12);
    tube(F, q(0.442, 0.69, 0.006), q(0.433, 0.8, 0.004), 0.058, 0.074, C.suit); for (const y of [0.772, 0.738, 0.704]) F.put(new THREE.TorusGeometry(1, 0.17, 5, 18), C.black, q(0.439, y, 0.005), [0.064, 0.064, 0.09], [Math.PI / 2, s * 0.1, 0], { line: 0.004 });
    F.of(HIDE).put(ball, C.black, q(0.446, 0.635, 0.01), [0.066, 0.07, 0.076]); for (let i = 0; i < 4; i++) { const z = 0.058 - i * 0.035; F.of(FLESH).put(low, C.skin, q(0.43, 0.578, z + 0.008), [0.038, 0.034, 0.019], undefined, { line: 0.006 }); F.of(HIDE).put(low, C.trim, q(0.44, 0.604, z + 0.008), [0.041, 0.024, 0.0205], undefined, { line: 0.005 }); } F.of(FLESH).put(low, C.skin, q(0.404, 0.622, 0.072), [0.024, 0.044, 0.024], [0.5, 0, 0], { line: 0.006 });
    // 바지와 허벅지 끈
    U.of(CLOTH).put(ball, C.suit, q(0.128, 0.63, 0), [0.112, 0.13, 0.122]); tube(U, q(0.162, 0.4, 0.014), q(0.13, 0.64, 0), 0.086, 0.11, C.suit); U.put(low, C.suitL, q(0.165, 0.55, 0.066), [0.035, 0.11, 0.045], [0, 0, s * 0.12], { line: 0 }); for (const [y, r] of [[0.575, 0.11], [0.515, 0.104]]) { U.of(HIDE).put(new THREE.TorusGeometry(1, 0.13, 6, 20), C.belt, q(0.146, y, 0.006), [r, r, 0.14], [Math.PI / 2, s * 0.12, 0], { line: 0.006 }); U.of(PLATE).put(box, C.steel, q(0.15 + 0.03, y, r * 0.97), [0.038, 0.036, 0.014], [0, s * 0.3, 0], { line: 0.005 }); } stitch(U, (t) => q(0.238 - 0.02 * t, 0.62 - t * 0.18, 0.045), 1, 0.009);
    // 무릎 보호대와 긴 부츠
    L.of(CLOTH).put(ball, C.suit, q(0.165, 0.385, 0.014), [0.088, 0.09, 0.09]); L.of(PLATE).put(poly([[0, -0.085], [0.068, -0.03], [0.062, 0.05], [0, 0.085], [-0.062, 0.05], [-0.068, -0.03]], s, 0.03, 0.012), C.steel, q(0.168, 0.39, 0.095), [1, 1, 1], [0, 0, 0], { line: 0.008 }); gem(L, q(0.168, 0.39, 0.13), 0.04, [0, 0, 0], 0.8);
    L.of(HIDE); tube(L, q(0.172, 0.1, 0.004), q(0.166, 0.34, 0.012), 0.072, 0.098, C.boot); L.put(new THREE.TorusGeometry(1, 0.15, 6, 20), C.coatD, q(0.166, 0.335, 0.012), [0.1, 0.1, 0.13], [Math.PI / 2, 0, 0], { line: 0.006 }); for (const y of [0.275, 0.215, 0.155]) { const r = 0.074 + (y - 0.1) * 0.108; L.of(HIDE).put(new THREE.TorusGeometry(1, 0.13, 6, 20), C.belt, q(0.17, y, 0.007), [r + 0.004, r + 0.004, 0.15], [Math.PI / 2, 0, 0], { line: 0.005 }); L.of(PLATE).put(box, C.steelL, q(0.2, y, r), [0.028, 0.03, 0.014], [0, s * 0.35, 0], { line: 0.004 }); }
    L.of(HIDE).put(ball, C.boot, q(0.178, 0.06, 0.05), [0.079, 0.066, 0.135]); L.put(ball, C.coatD, q(0.18, 0.055, 0.115), [0.072, 0.054, 0.075], undefined, { line: 0.006 }); L.put(box, C.black, q(0.178, 0.014, 0.045), [0.145, 0.028, 0.25], undefined, { line: 0.006 });
  }
  // 얼굴: 검은 머리띠와 옆얼굴 가리개, 빛나는 자홍색 눈, 한쪽만 올라간 웃음
  const face = { glow: 0.3 }; M.of(FLESH).put(ball, C.skin, [0, 1.57, 0.01], [0.214, 0.24, 0.205], undefined, face); M.put(ball, C.skin, [0, 1.445, 0.06], [0.135, 0.105, 0.14], undefined, face); M.put(low, 0xffbf98, [0, 1.508, 0.22], [0.019, 0.032, 0.02], undefined, { line: 0, glow: 0.34 }); M.put(low, C.skinD, [0, 1.484, 0.222], [0.02, 0.009, 0.014], undefined, { line: 0, glow: 0.2 });
  M.of(HIDE).put(new THREE.CylinderGeometry(1, 1.02, 1, 28, 1, true), C.black, [0, 1.682, 0.01], [0.212, 0.088, 0.204], [0.04, 0, 0], { line: 0.008 }); M.put(ball, C.black, [0, 1.53, -0.035], [0.224, 0.2, 0.19]); for (const s of [1, -1]) M.put(poly([[-0.04, 0.14], [0.05, 0.14], [0.058, -0.02], [0.02, -0.135], [-0.085, -0.118], [-0.05, -0.05]], s, 0.02, 0.008), C.black, [s * 0.172, 1.53, 0.1], [1, 1, 1], [0, s * 1.02, s * 0.06], { line: 0.007 });
  for (const s of [1, -1]) {
    M.of(FLESH).put(ball, C.skin, [s * 0.222, 1.545, -0.01], [0.03, 0.05, 0.038], [0, s * 0.3, 0], { ...face, line: 0.008 });
    M.of(PLATE).put(poly([[-0.056, -0.018], [-0.018, -0.034], [0.034, -0.026], [0.058, 0.018], [0.01, 0.018], [-0.046, 0.0]], s, 0.03, 0.005), 0xff9cec, [s * 0.086, 1.568, 0.191], [1, 1.02, 1], [0, s * 0.38, 0], { line: 0.012, glow: 0.75 }); M.put(low, C.magic, [s * 0.08, 1.565, 0.217], [0.026, 0.026, 0.012], [0, s * 0.36, 0], { line: 0.003, glow: 1 }); M.put(low, 0x5a0a66, [s * 0.08, 1.565, 0.227], [0.011, 0.014, 0.008], [0, s * 0.36, 0], { line: 0, glow: 0.3 }); M.put(low, C.white, [s * 0.08 + 0.01, 1.577, 0.233], [0.007, 0.008, 0.004], undefined, { line: 0, glow: 0.9 });
    M.of(HAIR).put(poly([[-0.07, -0.02], [0, -0.002], [0.078, 0.026], [0.066, 0.046], [-0.01, 0.026], [-0.068, 0.012]], s, 0.03, 0.007), C.hair, [s * 0.09, 1.606, 0.194], [1, 1, 1], [-0.08, s * 0.4, s * (s > 0 ? 0.06 : -0.05)], { line: 0.005 });
  }
  { const g = shape(THREE, [[-0.05, 0.002], [0, -0.006], [0.058, 0.022], [0.04, -0.012], [0, -0.024], [-0.03, -0.014]].reverse(), 0.02, 0.005); M.of(FLESH).put(g, 0x8a3048, [0.008, 1.442, 0.19], [1, 1, 1], undefined, { line: 0.005 }); M.put(g, C.white, [0.01, 1.443, 0.198], [0.8, 0.66, 0.8], undefined, { line: 0, glow: 0.35 }); }
  { // 위로 쓸어 올린 검은 머리. 보라색 브릿지와 이마 옆으로 길게 내려온 앞머리
    M.of(HAIR).put(ball, C.hair, [0, 1.735, -0.035], [0.222, 0.13, 0.208]); M.put(ball, C.hair, [0, 1.62, -0.085], [0.214, 0.17, 0.15]);
    const lock = (pts, r, col) => M.put(pipe(THREE, pts, (t) => r * Math.sin(Math.PI * (0.2 + 0.8 * t)) ** 0.8 * (1 - t * 0.35) + 0.002, 9, 6), col, undefined, undefined, undefined, { line: 0.01, glow: col === C.streak ? 0.22 : 0.03 });
    const cols = [C.hair, C.hairL, C.hair]; let i = 0; for (const [n, e, up, len] of [[7, 1.05, 0, 0.17], [7, 0.75, 0.55, 0.2], [5, 0.4, 0.9, 0.2]]) for (let k = 0; k < n; k++) { const a = (k + (e < 1 ? 0.5 : 0)) / n * Math.PI * 2 + 0.3, f = Math.cos(a), x = Math.sin(a); if (f > 0.35) continue; const o = [x * 0.19 * e, 1.72 + 0.1 * up, -0.035 + f * 0.18 * e], l = len * (0.85 + 0.3 * ((i * 7) % 5) / 5); lock([o, [o[0] + x * 0.09 * e, o[1] + 0.03 + up * 0.08, o[2] + f * 0.07 - 0.03], [o[0] + x * 0.12 * e + 0.02, o[1] + (up ? 0.13 : 0.01) * l * 6, o[2] + f * 0.1 - 0.1 * l * 5]], 0.066, cols[i++ % 3]); }
    for (const [x, h, sw, r, c] of [[-0.15, 0.05, -0.2, 0.06, C.hair], [-0.09, 0.1, -0.24, 0.064, C.hairL], [-0.045, 0.172, -0.25, 0.058, C.streak], [-0.01, 0.15, -0.24, 0.066, C.hair], [0.055, 0.17, -0.22, 0.066, C.hairL], [0.09, 0.2, -0.22, 0.05, C.streak], [0.115, 0.14, -0.15, 0.064, C.hair], [0.165, 0.08, -0.04, 0.058, C.hairL]]) lock([[x + 0.015, 1.73, 0.13], [x + sw * 0.08, 1.78 + h * 0.4, 0.2], [x + sw * 0.4, 1.8 + h, 0.13], [x + sw * 0.85, 1.8 + h, 0.0], [x + sw * 1.15, 1.83 + h * 0.7, -0.1]], r, c); // 이마에서 위로 부풀려 옆으로 넘긴 머리
    for (const [x, d, r, c] of [[-0.1, 0.24, 0.045, C.hair], [-0.15, 0.34, 0.05, C.hairL], [-0.128, 0.31, 0.042, C.streak], [-0.185, 0.28, 0.046, C.hair]]) lock([[x + 0.1, 1.79, 0.14], [x - 0.01, 1.79, 0.2], [x - 0.055, 1.79 - d * 0.5, 0.165 - Math.abs(x) * 0.2], [x - 0.03, 1.79 - d, 0.175 - Math.abs(x) * 0.25]], r, c);
    lock([[0.17, 1.75, 0.06], [0.235, 1.7, 0.08], [0.228, 1.58, 0.085]], 0.042, C.hair);
  }
  return P;
}
export function prep(THREE, _, o = {}) {
  const P = sculpt(THREE), S = new THREE.Group(), B = {}, M = o.low ? skin(THREE) : stuff(THREE); // 느린 기기는 다른 팡이와 같은 가벼운 재질
  for (const n of NAMES) { const [pa, x, y, z] = JOINT[n], b = B[n] = new THREE.Bone(), q = pa ? JOINT[pa] : [0, 0, 0, 0]; b.name = n; b.position.set(x - q[1], y - q[2], z - q[3]); if (n === 'Head') { b.scale.setScalar(1.1); b.position.y -= 0.03; } (pa ? B[pa] : S).add(b); const m = new THREE.Mesh(wrap(THREE, P[n], [x, y, z]), M); m.castShadow = true; m.frustumCulled = false; b.add(m); }
  return { scene: S, idle: clip(THREE, 'idle', 2.8, 16, idle), run: clip(THREE, 'run', 0.6, 16, run), strike };
}

// ----- 동작 -----
const FAN = { Arm_L: [-0.75, 0, 0.62], Fore_L: [-1.15, 0.3, 0.1], Cards: [0, 0, 0] }, STAND = { Thigh_L: [-0.3, 0, 0.2], Shin_L: [0.42, 0, -0.12], Thigh_R: [0.16, 0, -0.2], Shin_R: [0.26, 0, 0.12] };
const BASE = { h: -0.03, Hip: [0, -0.22, 0], Torso: [0.05, -0.08, 0], Head: [-0.02, 0.28, 0.04], Staff: [0, 0, 0], ...FAN, Arm_R: [0.12, 0, -0.34], Fore_R: [-0.5, 0, 0], ...STAND, Tail_L: [0.06, 0, 0.05], Hem_L: [0.05, 0, 0], Tail_R: [0.06, 0, -0.05], Hem_R: [0.05, 0, 0] }; // 카드를 펼쳐 들고 삐딱하게 선 자세
const coat = (k, sw = 0) => ({ Tail_L: [k * 0.75, 0, 0.05 + sw + k * 0.1], Hem_L: [k * 0.08, 0, sw * 0.8], Tail_R: [k * 0.75, 0, -0.05 + sw - k * 0.1], Hem_R: [k * 0.08, 0, sw * 0.8] }); // k: 뒤로 나부끼는 정도
const pose = (o) => ({ ...BASE, Hip: [0, 0, 0], Head: [0, 0, 0], ...o });
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.9); return { ...BASE, ...coat(0.1 + c * 0.05, s * 0.035), h: BASE.h + s * 0.01, Torso: [0.05 + s * 0.016, -0.08, 0], Head: [-0.02 - s * 0.01, 0.28 + c * 0.05, 0.04], Arm_L: [-0.75 + s * 0.05, 0, 0.62 + c * 0.03], Fore_L: [-1.15 + c * 0.06, 0.3, 0.1], Arm_R: [0.12 + c * 0.04, 0, -0.34 - s * 0.02] }; };
const run = (a) => { const s = Math.sin(a), c = Math.cos(a); return { ...BASE, ...coat(0.82 + Math.sin(a * 2) * 0.16, s * 0.09), h: -0.04 + Math.abs(c) * 0.055, Hip: [0.06, s * 0.14, 0], Torso: [0.34, -s * 0.22, 0], Head: [-0.32, s * 0.1, 0], Arm_L: [s * 0.55 - 0.15, 0, 0.45], Fore_L: [-1.2, 0.2, 0], Arm_R: [-s * 0.9 + 0.15, 0, -0.3], Fore_R: [-1.25, 0, 0], Thigh_L: [-s * 0.98 - 0.2, 0, 0.06], Thigh_R: [s * 0.98 - 0.2, 0, -0.06], Shin_L: [0.35 + Math.max(0, c) * 1.15, 0, 0], Shin_R: [0.35 + Math.max(0, -c) * 1.15, 0, 0] }; };
function turn(THREE, p, n, out) { return out.setFromEuler(new THREE.Euler(...(p[n] || [0, 0, 0]))); }
function clip(THREE, name, T, N, f) {
  const t = [], tr = Object.fromEntries(NAMES.map((n) => [n, []])), hp = [], q = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) { t.push(i / N * T); const p = f(i / N * Math.PI * 2); for (const n of NAMES) turn(THREE, p, n, q).toArray(tr[n], i * 4); hp.push(0, JOINT.Hip[2] + (p.h || 0), 0); }
  return new THREE.AnimationClip(name, T, [...NAMES.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, tr[n])), new THREE.VectorKeyframeTrack('Hip.position', t, hp)]);
}
const LUNGE = { Thigh_L: [-0.8, 0, 0.18], Shin_L: [0.85, 0, -0.1], Thigh_R: [0.55, 0, -0.24], Shin_R: [0.3, 0, 0.1] };
// 오른손을 왼쪽 카드로 가져갔다가(DRAW) 앞으로 휙 뿌려요(FLICK)
const DRAW = pose({ h: -0.06, ...coat(0.15, 0.2), Hip: [0, 0.2, 0], Torso: [0.08, 0.75, 0], Head: [0, -0.8, 0], Arm_R: [-1.25, 0, 0.75], Fore_R: [-1.35, 0, 0.2], Arm_L: [-0.5, 0, 0.5], Fore_L: [-1.5, 0.3, 0], ...LUNGE }), FLICK = pose({ h: -0.1, ...coat(0.5, -0.3), Hip: [0, -0.15, 0], Torso: [0.18, -0.55, 0], Head: [-0.1, 0.62, 0], Arm_R: [-1.5, 0, -0.55], Fore_R: [-0.06, 0, 0], Arm_L: [0.25, 0, 0.7], Fore_L: [-1.4, 0.2, 0], ...LUNGE }), FOLLOW = pose({ ...FLICK, Torso: [0.14, -0.75, 0], Head: [-0.08, 0.8, 0], Arm_R: [-1.1, 0, -1.05], ...coat(0.35, -0.2) });
const DRAW2 = pose({ ...DRAW, Torso: [0.1, 0.95, 0], Head: [0, -1, 0], Arm_R: [-1.6, 0, 0.9], h: -0.1 }), FLICK2 = pose({ ...FLICK, h: -0.15, Torso: [0.34, -0.7, 0], Arm_R: [-1.75, 0, -0.35], Arm_L: [0.7, 0, 0.9], Thigh_L: [-1.05, 0, 0.2], Shin_L: [1.05, 0, -0.1], Thigh_R: [0.75, 0, -0.26], ...coat(0.8, -0.35) });
const GATHER = pose({ h: -0.1, ...coat(0.2), Torso: [0.16, 0, 0], Head: [0, 0, 0], Arm_L: [-1.15, 0, 0.2], Fore_L: [-1.2, 0, 0.75], Arm_R: [-1.15, 0, -0.2], Fore_R: [-1.2, 0, -0.75], Thigh_L: [-0.45, 0, 0.3], Shin_L: [0.7, 0, -0.2], Thigh_R: [-0.2, 0, -0.34], Shin_R: [0.6, 0, 0.2] }), SPREAD = pose({ h: 0.0, ...coat(1.0), Torso: [-0.22, 0, 0], Head: [-0.16, 0, 0], Arm_L: [-2.1, 0, 0.75], Fore_L: [-0.3, 0, 0], Arm_R: [-2.1, 0, -0.75], Fore_R: [-0.3, 0, 0], Thigh_L: [-0.28, 0, 0.3], Shin_L: [0.3, 0, -0.2], Thigh_R: [0.16, 0, -0.3], Shin_R: [0.2, 0, 0.2] }), SNAP = pose({ h: -0.09, ...coat(0.55), Torso: [0.24, -0.2, 0], Head: [-0.15, 0.2, 0], Arm_R: [-1.7, 0, -0.1], Fore_R: [-0.1, 0, 0], Arm_L: [0.3, 0, 0.9], Fore_L: [-0.9, 0, 0], ...LUNGE });
const PLANT = pose({ h: -0.2, ...coat(0.2), Torso: [0.5, 0.2, 0], Head: [-0.4, -0.1, 0], Arm_R: [-1.1, 0, 0.1], Fore_R: [-0.3, 0, 0], Arm_L: [-1.25, 0, -0.2], Fore_L: [-0.35, 0, -0.3], Thigh_L: [-0.9, 0, 0.12], Shin_L: [1.3, 0, 0], Thigh_R: [-0.1, 0, -0.12], Shin_R: [1.0, 0, 0] }), FLY = pose({ h: 0, ...coat(1.15), Hip: [-0.35, 0, 0], Torso: [0.1, 0, 0], Head: [0.1, 0, 0], Arm_R: [-2.5, 0, 0.1], Fore_R: [-0.25, 0, 0], Arm_L: [-2.4, 0, -0.3], Fore_L: [-0.5, 0, -0.2], Thigh_L: [-1.35, 0, 0.2], Shin_L: [1.5, 0, 0], Thigh_R: [-0.7, 0, -0.2], Shin_R: [1.6, 0, 0] }), SLAM = pose({ h: -0.27, ...coat(1.1), Torso: [0.75, 0, 0], Head: [-0.6, 0, 0], Arm_R: [-1.25, 0, 0.1], Fore_R: [-0.1, 0, 0], Arm_L: [-1.2, 0, -0.35], Fore_L: [-0.2, 0, -0.2], Thigh_L: [-1.25, 0, 0.22], Shin_L: [1.5, 0, -0.1], Thigh_R: [0.35, 0, -0.3], Shin_R: [1.25, 0, 0.1] });
const DROP = pose({ h: -0.25, ...coat(0.3), Torso: [0.62, -0.3, 0], Head: [-0.35, 0.3, 0], Arm_R: [-1.15, 0, 0], Fore_R: [-0.15, 0, 0], Arm_L: [0.4, 0, 0.7], Fore_L: [-1.2, 0, 0], Thigh_L: [-1.15, 0, 0.2], Shin_L: [1.45, 0, -0.1], Thigh_R: [0.1, 0, -0.25], Shin_R: [1.3, 0, 0.1] });
// [시각, 자세(없으면 평소 자세)]. 1 카드 세 장, ace 에이스, ult 로열 플러시, vault 봉 도약, trap 함정 깔기
const MOVES = {
  1: [[0, null], [0.045, DRAW], [0.11, FLICK], [0.22, FOLLOW], [0.5, null]], ace: [[0, null], [0.05, DRAW2], [0.13, FLICK2], [0.32, FLICK2], [0.65, null]],
  ult: [[0, null], [0.13, GATHER], [0.24, GATHER], [0.36, SPREAD], [0.62, SPREAD], [0.72, SNAP], [1.0, SNAP], [1.35, null]], vault: [[0, null], [0.035, PLANT], [0.12, FLY], [0.34, FLY], [0.45, SLAM], [0.72, SLAM], [1.0, null]], trap: [[0, null], [0.1, DROP], [0.3, DROP], [0.55, null]]
}, SHARP = new Set([FLICK, FLICK2, SLAM, SNAP]);
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const K = MOVES[m], hip = D.bones.Hip; if (!K || t >= K[K.length - 1][0]) { D.was = null; return false; }
  if (D.wasM !== m || t < D.wasT) D.from = D.was; D.wasM = m; D.wasT = t; const now = {}, walk = D.w > 0.4 && m !== 'vault'; // 이어서 움직일 때는 방금 자세에서 시작하고, 걸으면서 하면 다리는 계속 걸어요
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  let i = 1; while (t > K[i][0]) i++; const [t0, a] = K[i - 1], [t1, b] = K[i], u = Math.max(0, (t - t0) / (t1 - t0 || 1)), k = SHARP.has(b) ? u * u : u * u * (3 - 2 * u), q = new THREE.Quaternion(), r = new THREE.Quaternion();
  const at = (o, p, n) => (p === null && i === 1 && o === q && D.from ? o.copy(D.from[n]) : p ? turn(THREE, p, n, o) : o.copy(D.bones[n].quaternion));
  for (const n of NAMES) { at(q, a, n); at(r, b, n); if (!(walk && /Thigh|Shin/.test(n))) D.bones[n].quaternion.copy(q.slerp(r, k)); now[n] = D.bones[n].quaternion.clone(); } D.was = now; const y = hip.position.y, h = (p) => (p && !walk ? JOINT.Hip[2] + (p.h || 0) : y); hip.position.y = h(a) + (h(b) - h(a)) * k; return true;
}
