// 사일런트 솔트 쿠키 모델: 모양, 뼈대, 동작을 모두 코드로 빚어요 (받은 모델 파일이 없어요)
// 키 약 1.15, 앞 = +z, 왼쪽 = +x. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요
const BONES = { // 이름: [부모, x, y, z]
  Hip: [null, 0, 0.36, 0], Spine01: ['Hip', 0, 0.42, 0], Spine02: ['Spine01', 0, 0.51, 0], Head: ['Spine02', 0, 0.655, 0.005],
  R_Upperarm: ['Spine02', -0.135, 0.605, 0], R_Forearm: ['R_Upperarm', -0.172, 0.5, 0], R_Hand: ['R_Forearm', -0.19, 0.395, 0.01],
  L_Upperarm: ['Spine02', 0.135, 0.605, 0], L_Forearm: ['L_Upperarm', 0.172, 0.5, 0], L_Hand: ['L_Forearm', 0.19, 0.395, 0.01],
  R_Thigh: ['Hip', -0.066, 0.335, 0], R_Calf: ['R_Thigh', -0.072, 0.19, 0.005], R_Foot: ['R_Calf', -0.075, 0.05, 0],
  L_Thigh: ['Hip', 0.066, 0.335, 0], L_Calf: ['L_Thigh', 0.072, 0.19, 0.005], L_Foot: ['L_Calf', 0.075, 0.05, 0],
  Cape1: ['Spine02', 0, 0.6, -0.1], Cape2: ['Cape1', 0, 0.45, -0.13], Cape3: ['Cape2', 0, 0.3, -0.155], Cape4: ['Cape3', 0, 0.16, -0.175],
  Hair1: ['Head', 0, 0.93, -0.15], Hair2: ['Hair1', 0, 0.77, -0.2], Hair3: ['Hair2', 0, 0.61, -0.215], Hair4: ['Hair3', 0, 0.45, -0.21],
  Skirt: ['Hip', 0, 0.39, 0],
};
const NAMES = Object.keys(BONES), at = (n) => BONES[n].slice(1), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, bump = (x, w) => Math.exp(-(x / w) * (x / w)), hex = (c) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255].map((v) => v ** 2.2), blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const STEEL = hex(0x1c1e2b), DEEP = hex(0x0c0d14), EDGE = hex(0x8b91a8), CLOTH = hex(0x17182a), INNER = hex(0x4b3f78), SALT = hex(0xb3abdc), HAIR = hex(0xc9cbdc), BLADE = hex(0x9ca3b8), GLOW = hex(0x5b2ee0);
const SHINE = { steel: 1, trim: 1.5, cloth: 0.12, hair: 0.45, salt: 1.7, blade: 2, dark: 0 };

// ----- 조각 모으기: 모든 조각을 한 덩어리(그리기 한 번)로 합쳐요 -----
function sculptor(THREE) {
  const P = [], N = [], C = [], I = [], W = [], X = [], idx = [], M4 = THREE.Matrix4, V = THREE.Vector3;
  // geo를 옮겨 붙여요. col: 색 또는 (x,y,z)=>색, bone: 뼈 이름 또는 (x,y,z)=>[뼈, 뼈, 섞는 정도], shine: 광택, glow: 스스로 빛나는 정도
  function add(geo, col, bone, { m, shine = SHINE.steel, glow = 0 } = {}) {
    if (m) geo.applyMatrix4(m); const p = geo.attributes.position, n = geo.attributes.normal, o = P.length / 3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = typeof col === 'function' ? col(x, y, z, i) : col, b = typeof bone === 'function' ? bone(x, y, z) : [bone, bone, 0];
      P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c); I.push(NAMES.indexOf(b[0]), NAMES.indexOf(b[1]), 0, 0); W.push(1 - b[2], b[2], 0, 0); X.push(typeof shine === 'function' ? shine(x, y, z) : shine, typeof glow === 'function' ? glow(x, y, z) : glow);
    }
    const q = geo.index; if (q) for (let i = 0; i < q.count; i++) idx.push(q.getX(i) + o); else for (let i = 0; i < p.count; i++) idx.push(i + o); geo.dispose();
  }
  // u, v 격자로 만든 면. closed면 u의 양 끝 법선을 이어서 이음매가 안 보여요
  // 겉면은 저절로 바깥을 봐요: 닫힌 모양은 제 가운데에서, 열린 판은 몸의 축에서 바깥 (inside면 반대)
  function surf(nu, nv, fn, closed, inside) {
    const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    { const n = g.attributes.normal, c = new V(), k = p.length / 3; let q = 0; if (closed) for (let i = 0; i < k; i++) c.add(new V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); c.divideScalar(k); for (let i = 0; i < k; i++) q += n.getX(i) * (p[i * 3] - c.x) + (closed ? n.getY(i) * (p[i * 3 + 1] - c.y) : 0) + n.getZ(i) * (p[i * 3 + 2] - c.z); if (q < 0 !== !!inside) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); } }
    if (closed) { const n = g.attributes.normal, v = new V(), w = new V(); for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } } return g;
  }
  // 옆모습([반지름, 높이])을 돌려 만든 갑옷 조각. sz = 앞뒤 납작함, f(각도, 높이비율) = 덧붙이는 두께 (각도 0 = 앞)
  function turn(prof, seg, { sx = 1, sz = 1, f = null, from = 0, to = 1 } = {}) {
    const K = prof.length - 1, at2 = (v) => { const q = v * K, i = Math.min(K - 1, Math.floor(q)), t = q - i, a = prof[Math.max(0, i - 1)], b = prof[i], c = prof[i + 1], d = prof[Math.min(K, i + 2)], cr = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return [Math.max(0.0005, cr(0)), cr(1)]; };
    return surf(seg, K * 3, (u, v) => { const a = mix(from, to, u) * Math.PI * 2, [r, y] = at2(v), e = f ? f(Math.atan2(Math.sin(a), Math.cos(a)), v) : 0; return [Math.sin(a) * (r + e) * sx, y, Math.cos(a) * (r + e) * sz]; }, to - from === 1);
  }
  // 납작한 판(옆모습 곡선)을 두께 있게. 모서리를 깎아서 빛이 걸려요
  function slab(pts, depth, bevel = 0.006) { const s = new THREE.Shape(pts.map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return g; }
  // 끝이 가늘어지는 납작한 가닥 (머리카락, 천 끈)
  function lock(pts, w, h, n = 16, m = 7, tw = 0) {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => new V(...q))), o = new V(), t = new V(), s = new V(), k = new V();
    return surf(m, n, (u, v) => { c.getPointAt(Math.min(1, v), o); c.getTangentAt(Math.min(1, v), t); s.set(1, 0, 0).applyAxisAngle(t, tw * v); s.addScaledVector(t, -s.dot(t)).normalize(); k.crossVectors(t, s); const a = u * Math.PI * 2, q = (v < 0.12 ? 0.55 + 0.45 * v / 0.12 : 1) * (1 - ss(0.45, 1, v) * 0.97); return [0, 1, 2].map((i) => o.getComponent(i) + s.getComponent(i) * Math.cos(a) * w * q + k.getComponent(i) * Math.sin(a) * h * q); }, true);
  }
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new M4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(sx, sy, sz));
  function build() { const g = new THREE.BufferGeometry(); for (const [n, l, k] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aShine', X, 2], ['skinWeight', W, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, k)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setIndex(idx); return g; }
  return { add, surf, turn, slab, lock, place, build };
}

function sculpt(THREE) {
  const S = sculptor(THREE), { add, surf, turn, slab, lock, place } = S, low = (c, y0, y1) => (x, y) => blend(DEEP, c, ss(y0, y1, y));
  // ----- 투구: 어두운 속, 이마 판, 얼굴 가리개, 그 사이 가느다란 눈구멍 -----
  const HY = 0.835, HR = 0.178, H = [0, HY, 0.005];
  const shell = (v0, v1, r, nu, nv, f, a0 = -Math.PI, a1 = Math.PI) => surf(nu, nv, (u, v) => { const a = mix(a0, a1, u), t = mix(v0, v1, v), e = f ? f(a, t) : 0, q = r + (typeof e === 'number' ? e : e[0]), y = Math.cos(t) * q * 1.04 + (e[1] || 0); return [H[0] + Math.sin(a) * Math.sin(t) * q, H[1] + y, H[2] + Math.cos(a) * Math.sin(t) * q * 1.03]; }, a1 - a0 > 6.28);
  add(shell(0.02, 2.75, HR * 0.93, 26, 16), hex(0x05050a), 'Head', { shine: 0 });
  // 이마 판: 가운데 날이 서고, 앞은 눈구멍 위에서 뾰족하게 내려와요
  const brow = (a) => 1.50 + 0.17 * bump(a, 0.2) - 0.05 * bump(Math.abs(a) - 0.55, 0.3) + 0.62 * ss(1.0, 1.55, Math.abs(a));
  add(surf(48, 18, (u, v) => { const a = mix(-Math.PI, Math.PI, u), t = mix(0.02, brow(a), v), r = HR * 1.02 + 0.016 * bump(a, 0.13) * ss(0.1, 0.6, t) + 0.010 * ss(0.86, 1, v) + 0.004 * bump(Math.abs(a) - 0.62, 0.09); return [Math.sin(a) * Math.sin(t) * r, HY + Math.cos(t) * r * 1.07, 0.005 + Math.cos(a) * Math.sin(t) * r * 1.05]; }, true), (x, y, z) => { const a = Math.atan2(x, z), t = Math.acos(clamp((y - HY) / (HR * 1.1), -1, 1)); return blend(blend(DEEP, STEEL, ss(0.72, 1.0, y)), EDGE, clamp(0.85 * ss(0.10, 0.03, brow(a) - t) + 0.5 * bump(a, 0.05) * ss(0.2, 0.6, t))); }, 'Head', { shine: 1.15 });
  // 얼굴 가리개: 턱이 뾰족한 부리 모양. 숨구멍 줄무늬가 있어요
  const lip = (a) => 1.72 + 0.10 * bump(a, 0.24) - 0.05 * ss(0.5, 1.25, Math.abs(a));
  add(surf(34, 14, (u, v) => { const a = mix(-1.5, 1.5, u), t = mix(lip(a), 2.62 - 0.12 * Math.abs(a), v), b = bump(a, 0.34), r = HR * 1.05 + 0.040 * b * ss(0, 0.4, v) * (1 - 0.35 * v) + 0.007 * ss(0.12, 0, v); return [Math.sin(a) * Math.sin(t) * r * (1 - 0.10 * v), HY + Math.cos(t) * r * 1.10 - 0.012 * b * v, 0.005 + Math.cos(a) * Math.sin(t) * r * 1.05]; }), (x, y, z) => { const a = Math.atan2(x, z), t = Math.acos(clamp((y - HY) / (HR * 1.13), -1, 1)), gill = Math.abs(a) > 0.28 && Math.abs(a) < 0.82 && t > 1.86 && t < 2.24 ? ss(0.35, 0.8, Math.sin((a - Math.sign(a) * (t - 2) * 0.5) * 58)) : 0; return blend(blend(blend(STEEL, DEEP, ss(1.9, 2.6, t) * 0.7), EDGE, clamp(0.8 * ss(0.10, 0.02, t - lip(a)) + 0.6 * bump(a, 0.035))), [0.002, 0.002, 0.004], gill * 0.92); }, 'Head', { shine: 1.1 });
  // 눈: 눈구멍 속에서 비스듬히 빛나요
  for (const s of [-1, 1]) add(surf(10, 4, (u, v) => { const a = s * mix(0.17, 0.66, u), w = 0.052 * Math.sin(Math.PI * (0.12 + 0.86 * u)) ** 0.7, t = 1.655 - 0.055 * (u - 0.3) + (v - 0.5) * w * 1.5, r = HR * 0.985; return [Math.sin(a) * Math.sin(t) * r, HY + Math.cos(t) * r * 1.05, 0.005 + Math.cos(a) * Math.sin(t) * r * 1.05]; }), (x, y, z, i) => blend(GLOW, [0.5, 0.36, 0.75], [0, 0.35, 1, 0.35, 0][Math.floor(i / 11)]), 'Head', { shine: 0, glow: 0.55 });
  // 관자놀이 원판과 위로 뻗은 날개 뿔
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.037, 0.044, 0.022, 20), EDGE, 'Head', { m: place(s * 0.186, 0.835, 0.02, 0, 0, s * -Math.PI / 2), shine: 1.5 }); add(new THREE.SphereGeometry(0.019, 12, 8), SALT, 'Head', { m: place(s * 0.2, 0.835, 0.02), shine: 1.7, glow: 0.25 });
    add(slab([[0, -0.02], [0.045, 0.01], [0.075, 0.09], [0.062, 0.2], [0.03, 0.13], [0.008, 0.075], [-0.026, 0.03]], 0.008, 0.005), (x, y) => blend(STEEL, EDGE, ss(0.9, 1.03, y)), 'Head', { m: place(s * 0.192, 0.86, 0.0, -0.42, s > 0 ? 0.62 : Math.PI - 0.62, 0), shine: 1.5 });
  }
  // 이마의 그믐달
  { const p = [], n = 22; for (let i = 0; i <= n; i++) { const a = mix(-2.25, 2.25, i / n) - Math.PI / 2; p.push([Math.cos(a) * 0.068, Math.sin(a) * 0.068]); } for (let i = n; i >= 0; i--) { const a = mix(-2.0, 2.0, i / n) - Math.PI / 2; p.push([Math.cos(a) * 0.053, Math.sin(a) * 0.053 + 0.021]); } add(slab(p, 0.008, 0.004), hex(0xb9bdd2), 'Head', { m: place(0, 1.012, 0.128, -0.5), shine: 2, glow: 0.22 }); }
  // ----- 머리카락: 투구 뒤로 흘러내리는 소금빛 긴 머리 -----
  const hairBone = (x, y) => { const L = [['Hair1', 0.93], ['Hair2', 0.77], ['Hair3', 0.61], ['Hair4', 0.45]]; if (y >= 0.93) return ['Head', 'Hair1', clamp((1 - y) / 0.07)]; for (let i = 0; i < 3; i++) if (y >= L[i + 1][1]) return [L[i][0], L[i + 1][0], ss(0.25, 1, (L[i][1] - y) / 0.16)]; return ['Hair4', 'Hair4', 0]; };
  for (const [x, d, l, w, k] of [[0, 0, 0.66, 0.052, 0], [-0.055, 0.004, 0.60, 0.046, -0.3], [0.055, 0.004, 0.62, 0.046, 0.3], [-0.105, 0.028, 0.50, 0.040, -0.7], [0.105, 0.028, 0.47, 0.040, 0.7], [-0.03, -0.03, 0.55, 0.036, -0.15], [0.032, -0.03, 0.51, 0.036, 0.2], [-0.142, 0.07, 0.36, 0.028, -1], [0.142, 0.07, 0.33, 0.028, 1]])
    add(lock([[x * 0.8, 0.945 - Math.abs(x) * 0.35, -0.12 + d], [x * 1.05, 0.865, -0.185 + d], [x * 1.2 + k * 0.012, 0.93 - l * 0.5, -0.215 + d * 0.7], [x * 1.25 + k * 0.03, 0.93 - l * 0.8, -0.215 + d * 0.5], [x * 1.15 + k * 0.055, 0.93 - l, -0.25 + d * 0.4]], w, w * 0.42, 18, 8, k * 0.5), (px, y, z, i) => blend(blend(HAIR, hex(0x8f8bc0), ss(0.62, 0.3, y)), hex(0xaab0cc), (i % 9) % 3 === 1 ? 0.35 : 0), hairBone, { shine: SHINE.hair });
  add(new THREE.TorusGeometry(0.115, 0.014, 8, 24, Math.PI), EDGE, 'Head', { m: place(0, 0.885, -0.085, 1.2, 0, Math.PI, 1, 0.62, 1), shine: 1.5 });
  // ----- 몸통: 가슴 갑옷, 목 가리개, 허리 -----
  const chest = (x, y) => ['Spine01', 'Spine02', ss(0.44, 0.54, y)];
  add(turn([[0.082, 0.395], [0.080, 0.43], [0.094, 0.475], [0.118, 0.53], [0.121, 0.575], [0.100, 0.615], [0.066, 0.64]], 40, { sz: 0.8, f: (a, v) => 0.016 * bump(a, 0.16) * ss(0.12, 0.5, v) * (1 - ss(0.8, 1, v)) + 0.007 * bump(Math.abs(a) - 0.62, 0.32) * bump(v - 0.62, 0.22) }), (x, y, z) => { const a = Math.atan2(x, z), v = Math.abs(a) < 1.35 ? bump(y - 0.45 - Math.abs(a) * 0.055, 0.007) : 0; return blend(blend(DEEP, STEEL, ss(0.42, 0.56, y)), EDGE, clamp(0.75 * bump(a, 0.03) * ss(0.43, 0.46, y) + 0.8 * v)); }, chest);
  add(turn([[0.070, 0.625], [0.098, 0.634], [0.108, 0.664], [0.100, 0.692], [0.094, 0.69]], 30, { sz: 0.92, f: (a) => 0.012 * bump(a, 0.4) }), (x, y) => blend(STEEL, EDGE, ss(0.672, 0.69, y)), 'Spine02');
  add(new THREE.OctahedronGeometry(0.026, 0), SALT, 'Spine02', { m: place(0, 0.572, 0.122, 0, 0, 0, 0.8, 1.3, 0.5), shine: 1.7, glow: 0.5 });
  add(turn([[0.086, 0.372], [0.097, 0.38], [0.097, 0.404], [0.086, 0.412]], 28, { sz: 0.86 }), EDGE, 'Hip', { shine: 1.5 }); add(slab([[0, 0.03], [0.026, 0], [0, -0.036], [-0.026, 0]], 0.012, 0.004), SALT, 'Hip', { m: place(0, 0.391, 0.09), shine: 1.7, glow: 0.3 });
  // 허리 갑옷 조각 여섯과 앞뒤로 늘어진 천
  for (const [a, w, l] of [[0.62, 0.066, 0.155], [-0.62, 0.066, 0.155], [1.42, 0.078, 0.185], [-1.42, 0.078, 0.185], [2.35, 0.07, 0.155], [-2.35, 0.07, 0.155]])
    add(surf(8, 8, (u, v) => { const t = (u - 0.5) * 2, W2 = w * (1 + 0.22 * v) * (1 - ss(0.62, 1, v) * Math.abs(t) ** 1.2 * 0.35), y = 0.392 - l * v * (1 - 0.18 * t * t * ss(0.5, 1, v)), r = 0.096 + 0.062 * v ** 0.8 - t * t * 0.012, x = t * W2; return [Math.sin(a) * r + Math.cos(a) * x, y, (Math.cos(a) * r - Math.sin(a) * x) * 0.94]; }), (x, y) => blend(blend(STEEL, DEEP, 0.25), EDGE, clamp(ss(0.05, 0.0, Math.abs(y - (0.392 - l * 0.93)) - 0.002) * 0.7 + 0.0)), 'Skirt', { shine: 1 });
  for (const s of [1, -1]) add(surf(6, 14, (u, v) => { const t = (u - 0.5) * 2, tip = ss(0.72, 1, v); return [t * (0.044 + 0.014 * v) * (1 - tip * Math.abs(t) * 0.75), 0.385 - 0.27 * v * (1 - tip * Math.abs(t) * 0.16), s * (0.092 + 0.05 * v + 0.006 * Math.cos(t * 5))]; }), (x, y) => blend(blend(CLOTH, INNER, ss(0.28, 0.12, y) * 0.8), EDGE, ss(0.034, 0.043, Math.abs(x)) * 0.55 * ss(0.14, 0.2, y)), (x, y) => ['Skirt', s > 0 ? 'Skirt' : 'Cape3', s > 0 ? 0 : ss(0.35, 0.15, y) * 0.4], { shine: SHINE.cloth });
  // ----- 팔: 어깨 갑옷, 팔, 팔꿈치, 큰 팔목 갑옷, 손 -----
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'R' : 'L', U = `${k}_Upperarm`, F = `${k}_Forearm`, Hn = `${k}_Hand`, big = s > 0 ? 1.16 : 1; const [ux, uy] = at(U), [fx, fy] = at(F), [hx, hy, hz] = at(Hn);
    for (let i = 0; i < 3; i++) add(surf(22, 7, (u, v) => { const a = mix(-Math.PI, Math.PI, u), t = mix(0.03, 1.38 - i * 0.05, v), r = (0.074 - i * 0.008) * big, pt = 0.02 * bump(a - Math.PI / 2, 0.7) * ss(0.4, 1, v); return [ux + s * (0.018 + i * 0.013 + Math.sin(a) * Math.sin(t) * (r + pt) * 1.05), uy + 0.022 - i * 0.036 + Math.cos(t) * r * 0.86 - 0.012 * ss(0.6, 1, v), Math.cos(a) * Math.sin(t) * r]; }, true), (x, y) => blend(STEEL, EDGE, ss(0.018, 0.004, Math.abs(y - (uy + 0.022 - i * 0.036 + Math.cos(1.38 - i * 0.05) * 0.055 * big))) * 0.8), i < 2 ? U : (x, y) => [U, F, 0.15], { shine: 1.1 });
    const limb = (a, b, r0, r1, bone, col, f) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), g = turn([[r0 * 0.6, 0], [r0, L * 0.1], [mix(r0, r1, 0.5), L * 0.5], [r1, L * 0.9], [r1 * 0.6, L]], 18, { f }); add(g, col, bone, { m: new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1)) }); };
    limb([fx, fy - 0.01, 0], [ux, uy, 0], 0.031, 0.036, U, DEEP); add(new THREE.SphereGeometry(0.036, 16, 10), STEEL, F, { m: place(fx, fy, 0) }); add(new THREE.ConeGeometry(0.02, 0.055, 10), EDGE, F, { m: place(fx + s * 0.01, fy + 0.006, -0.045, -1.75), shine: 1.5 });
    limb([hx, hy + 0.012, hz], [fx, fy, 0], 0.036, 0.050, F, (x, y) => blend(blend(STEEL, DEEP, 0.2), EDGE, clamp(ss(fy - 0.026, fy - 0.012, y) * 0.9 + ss(hy + 0.032, hy + 0.02, y) * 0.8))); add(slab([[-0.017, -0.045], [0.017, -0.045], [0.023, 0.03], [0, 0.072], [-0.023, 0.03]], 0.008, 0.005), EDGE, F, { m: place(mix(hx, fx, 0.55) + s * 0.044, mix(hy, fy, 0.55), 0, 0, s * Math.PI / 2, s * 0.17), shine: 1.5 });
    add(new THREE.SphereGeometry(0.036, 14, 10), DEEP, Hn, { m: place(hx, hy - 0.022, hz + 0.004, 0, 0, 0, 0.92, 1.02, 1.08) }); for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.0095, 0.022, 3, 8), blend(STEEL, EDGE, 0.25), Hn, { m: place(hx + s * 0.021 - s * 0.003, hy - 0.022 + (i - 1.5) * 0.0145, hz + 0.022, 1.57, 0, s * 0.35), shine: 1.2 }); add(new THREE.CapsuleGeometry(0.011, 0.02, 3, 8), STEEL, Hn, { m: place(hx - s * 0.018, hy - 0.012, hz + 0.03, 1.2, 0, s * -0.5) });
  }
  // 왼쪽 어깨에서 자란 소금 결정
  for (const [x, y, z, rx, rz, l, r] of [[0.182, 0.70, 0, 0, -0.45, 0.15, 0.026], [0.212, 0.675, 0.03, 0.4, -0.85, 0.11, 0.021], [0.15, 0.70, -0.03, -0.45, -0.12, 0.10, 0.019], [0.208, 0.67, -0.04, -0.6, -0.95, 0.09, 0.018], [0.166, 0.695, 0.04, 0.55, -0.25, 0.075, 0.016], [0.232, 0.65, 0, 0, -1.25, 0.075, 0.016]]) { const g = new THREE.LatheGeometry([[0, -l * 0.35], [r, -l * 0.2], [r * 0.92, l * 0.55], [0.0002, l]].map((q) => new THREE.Vector2(...q)), 6).toNonIndexed(); g.computeVertexNormals(); add(g, (px, py, pz, i) => blend(SALT, hex(0x8f86cf), i % 5 === 0 ? 0.5 : 0.15), 'L_Upperarm', { m: place(x, y, z, rx, 0, rz), shine: 1.7, glow: 0.16 }); }
  // ----- 다리: 허벅지, 무릎, 정강이, 뾰족한 발 -----
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'R' : 'L', T = `${k}_Thigh`, K = `${k}_Calf`, Ft = `${k}_Foot`, [tx, ty] = at(T), [cx, cy, cz] = at(K), [ox, oy, oz] = at(Ft), leg = (prof, x, f) => { const g = turn(prof, 20, { f }); g.translate(x, 0, 0); return g; };
    add(leg([[0.045, cy - 0.01], [0.050, cy + 0.04], [0.058, cy + 0.1], [0.054, ty + 0.02]], (tx + cx) / 2), DEEP, (x, y) => [T, K, ss(cy + 0.03, cy - 0.01, y) * 0.6], { shine: 0.7 });
    add(leg([[0.040, 0.045], [0.044, 0.08], [0.052, 0.13], [0.055, 0.172], [0.046, 0.196]], (cx + ox) / 2, (a, v) => 0.016 * bump(a, 0.22) + 0.004 * ss(0.8, 1, v)), (x, y, z) => blend(blend(DEEP, STEEL, ss(0.04, 0.16, y)), EDGE, clamp(0.7 * ss(0.05, 0.06, z) * (Math.abs(x - (cx + ox) / 2) < 0.009 ? 1 : 0) + 0.8 * ss(0.176, 0.19, y))), K);
    add(slab([[-0.034, -0.014], [0, -0.052], [0.034, -0.014], [0.027, 0.026], [0, 0.058], [-0.027, 0.026]], 0.014, 0.007), blend(STEEL, EDGE, 0.45), K, { m: place(cx, cy + 0.012, cz + 0.055, -0.12), shine: 1.4 });
    add(surf(18, 12, (u, v) => { const a = u * Math.PI * 2, z = mix(-0.048, 0.135, v), w = v < 0.17 ? Math.sqrt(1 - (1 - v / 0.17) ** 2) : 1 - ss(0.4, 1, v) * 0.93, hgt = mix(0.058, 0.012, ss(0.15, 1, v)) * (v < 0.17 ? Math.sqrt(1 - (1 - v / 0.17) ** 2) : 1); return [ox + Math.sin(a) * 0.046 * w, Math.max(0.004, 0.018 + Math.cos(a) * hgt + 0.014 * ss(0.8, 1, v)), oz + z]; }, true), (x, y, z) => blend(blend(DEEP, STEEL, ss(0.01, 0.05, y)), EDGE, 0.6 * ss(0.4, 0.9, Math.sin(z * 105)) * ss(0.02, 0.05, y)), Ft);
  }
  // ----- 망토: 찢어진 밑단, 안쪽은 보랏빛 -----
  const rag = (u) => 0.035 * Math.abs(Math.sin(u * 17.3)) + 0.05 * Math.abs(Math.sin(u * 7.1 + 1)) ** 3 + 0.03 * Math.abs(Math.sin(u * 41));
  const cape = (o, inside) => surf(40, 22, (u, v) => { const t = (u - 0.5) * 2, w = mix(0.128, 0.235, v ** 0.8), len = 0.565 - rag(u), y = 0.63 - len * v, fold = 0.013 * Math.sin(t * 13) * ss(0.1, 0.9, v), z = -0.085 - 0.115 * v ** 0.75 - fold - o + (0.075 * (1 - v) + 0.05) * t * t; return [Math.sin(t * 1.25) * w * 1.03, y + 0.012 * (1 - t * t) * (1 - v), z]; }, false, inside);
  const capeBone = (x, y) => { const L = [['Cape1', 0.6], ['Cape2', 0.45], ['Cape3', 0.3], ['Cape4', 0.16]]; if (y >= 0.6) return ['Spine02', 'Cape1', 0.4]; for (let i = 0; i < 3; i++) if (y >= L[i + 1][1]) return [L[i][0], L[i + 1][0], ss(0.2, 1, (L[i][1] - y) / (L[i][1] - L[i + 1][1]))]; return ['Cape4', 'Cape4', 0]; };
  add(cape(0), (x, y) => blend(blend(CLOTH, hex(0x0c0c14), ss(0.4, 0.62, y)), hex(0x39305c), ss(0.26, 0.06, y) * 0.85), capeBone, { shine: SHINE.cloth });
  add(cape(-0.004, true), (x, y) => blend(INNER, hex(0x241d40), ss(0.2, 0.6, y)), capeBone, { shine: SHINE.cloth });
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.021, 12, 8), EDGE, 'Spine02', { m: place(s * 0.098, 0.622, 0.052, 0, 0, 0, 1, 1, 0.6), shine: 1.5 });
  // ----- 검: 길고 가느다란 외날, 고리 모양 코등이. 오른손에서 앞(+z)으로 뻗어요 -----
  const [sx, sy0, sz] = at('R_Hand'), sw = (g, col, o = {}) => add(g, col, 'R_Hand', { ...o, m: new THREE.Matrix4().makeTranslation(sx, sy0 - 0.022, sz + 0.012).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(o.m || new THREE.Matrix4()) });
  { const L = 0.8, E = [[-0.020, 0.012], [0, 0.0135], [0.024, 0.0], [0, -0.0135], [-0.020, -0.012]], n = 26, g = surf(5, n, (u, v) => { const i = Math.round(u * 5) % 5, t = v, tip = 1 - ss(0.84, 1, t) * 0.985, c = 0.055 * t * t, e = E[i]; return [e[1] * tip, 0.075 + L * t, -(e[0] * tip + c - (1 - tip) * 0.018)]; }).toNonIndexed(); g.computeVertexNormals(); sw(g, (x, y, z) => blend(BLADE, hex(0x565b70), x * x < 1e-6 ? 0.1 : 0.35), { shine: SHINE.blade, glow: 0.07 }); }
  sw(new THREE.TorusGeometry(0.047, 0.0085, 10, 28, 5.3), EDGE, { m: place(0, 0.062, 0, 0, Math.PI / 2, 0.5), shine: 1.8 }); sw(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 12), SALT, { m: place(0, 0.066, 0), shine: 1.7, glow: 0.3 });
  sw(turn([[0.0125, -0.115], [0.0145, -0.06], [0.0125, 0], [0.0145, 0.055]], 12, { f: (a, v) => 0.0018 * Math.sin(v * 70 + a) }), hex(0x2a2442), { shine: 0.4 }); sw(new THREE.OctahedronGeometry(0.022, 0), SALT, { m: place(0, -0.132, 0, 0, 0, 0, 0.8, 1.2, 0.8), shine: 1.7, glow: 0.3 });
  return S.build();
}

// 쇠, 천, 소금이 서로 다르게 반짝이는 재질. 조명 하나로도 갑옷 느낌이 나게 하늘빛 반사와 테두리 빛을 더해요
function skin(THREE) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.customProgramCacheKey = () => 'silent1';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aShine;varying vec2 vSh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSh=aShine;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSh;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 n=normalize(vNormal),v=normalize(vViewPosition);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),2.6),h=r.y*.5+.5,hz=exp(-pow((r.y-.18)*5.,2.)),sp=pow(max(dot(r,normalize(vec3(-.35,.8,.5))),0.),26.),sh=vSh.x;
vec3 env=mix(vec3(.030,.030,.055),vec3(.30,.34,.50),smoothstep(.35,1.,h))+vec3(.34,.36,.50)*hz*.55;totalEmissiveRadiance+=(env*(.10+diffuseColor.rgb*1.5)+vec3(.95,.97,1.)*sp*(.16+diffuseColor.rgb*.9))*sh+vec3(.40,.38,.72)*f*(.16+.34*min(sh,1.))+diffuseColor.rgb*(.16+vSh.y*1.4);}`);
  }; return m;
}

// ----- 동작 -----
// 각도 [x, y, z]. 팔다리는 x가 -면 앞으로, 오른팔은 z가 -면 바깥으로(왼팔은 +). h = 몸 높이
const GUARD = { Spine01: [0.10, -0.12, 0], Spine02: [0.08, -0.18, 0], Head: [-0.12, 0.28, 0], R_Upperarm: [0.32, 0, -0.42], R_Forearm: [-0.55, 0, 0.1], R_Hand: [0.38, 0.15, 0.1], L_Upperarm: [-0.15, 0, 0.32], L_Forearm: [-0.75, 0, -0.35], L_Hand: [0, 0, 0], R_Thigh: [0.24, 0, -0.12], R_Calf: [0.30, 0, 0.05], R_Foot: [-0.38, 0, 0.05], L_Thigh: [-0.36, 0, 0.14], L_Calf: [0.42, 0, -0.08], L_Foot: [-0.08, 0, -0.05], h: -0.022 };
const LUNGE = { R_Thigh: [0.75, 0, -0.12], R_Calf: [0.32, 0, 0], R_Foot: [-0.2, 0, 0], L_Thigh: [-1.05, 0, 0.1], L_Calf: [1.05, 0, 0], L_Foot: [-0.05, 0, 0], h: -0.085 };
const FLY = { Cape1: [0.55, 0, 0], Cape2: [0.35, 0, 0], Cape3: [0.2, 0, 0], Cape4: [0.15, 0, 0], Hair1: [0.55, 0, 0], Hair2: [0.3, 0, 0], Hair3: [0.2, 0, 0], Hair4: [0.15, 0, 0] };
export const MOVES = {
  1: { d: 0.40, k: [[0, { ...GUARD, Spine01: [0.1, -0.5, 0], Spine02: [0.05, -0.6, 0], Head: [-0.1, 0.9, 0], R_Upperarm: [0.2, 0, -1.35], R_Forearm: [-0.4, 0, 0], R_Hand: [1.2, 0, 0] }], [0.18, { ...LUNGE, ...FLY, Spine01: [0.25, -0.55, 0], Spine02: [0.2, -0.65, 0], Head: [-0.35, 1.0, 0], R_Upperarm: [-0.1, -0.5, -1.45], R_Forearm: [-0.35, 0, 0], R_Hand: [1.3, 0, 0], L_Upperarm: [-0.9, 0, 0.3], L_Forearm: [-0.6, 0, 0] }], [0.48, { ...LUNGE, ...FLY, Spine01: [0.35, 0.45, 0], Spine02: [0.25, 0.55, 0], Head: [-0.45, -0.8, 0], R_Upperarm: [-1.45, 0.55, 0.15], R_Forearm: [-0.12, 0, 0], R_Hand: [1.45, 0, -0.5], L_Upperarm: [0.75, 0, 0.75], L_Forearm: [-0.3, 0, 0] }], [0.78, { ...LUNGE, ...FLY, Spine01: [0.32, 0.5, 0], Spine02: [0.22, 0.6, 0], Head: [-0.4, -0.9, 0], R_Upperarm: [-1.25, 0.7, 0.35], R_Forearm: [-0.25, 0, 0], R_Hand: [1.45, 0, -0.7], L_Upperarm: [0.8, 0, 0.8], L_Forearm: [-0.3, 0, 0] }], [1, GUARD]] },
  2: { d: 0.40, k: [[0, { ...GUARD, Spine02: [0.1, 0.6, 0], Head: [-0.1, -0.5, 0], R_Upperarm: [-1.2, 0.8, 0.4], R_Forearm: [-0.6, 0, 0], R_Hand: [1.3, 0, -0.8] }], [0.18, { ...LUNGE, ...FLY, Spine01: [0.25, 0.5, 0], Spine02: [0.2, 0.65, 0], Head: [-0.35, -0.95, 0], R_Upperarm: [-1.35, 0.85, 0.45], R_Forearm: [-0.7, 0, 0], R_Hand: [1.3, 0, -0.9], L_Upperarm: [0.5, 0, 0.6], L_Forearm: [-0.4, 0, 0] }], [0.5, { ...LUNGE, ...FLY, Spine01: [0.3, -0.5, 0], Spine02: [0.2, -0.6, 0], Head: [-0.4, 0.95, 0], R_Upperarm: [-1.1, -0.5, -0.95], R_Forearm: [-0.08, 0, 0], R_Hand: [1.4, 0, 0.4], L_Upperarm: [0.5, 0, 0.9], L_Forearm: [-0.5, 0, 0] }], [0.8, { ...LUNGE, ...FLY, Spine01: [0.28, -0.6, 0], Spine02: [0.18, -0.7, 0], Head: [-0.4, 1.1, 0], R_Upperarm: [-0.7, -0.6, -1.25], R_Forearm: [-0.1, 0, 0], R_Hand: [1.3, 0, 0.5], L_Upperarm: [0.4, 0, 0.9], L_Forearm: [-0.5, 0, 0] }], [1, GUARD]] },
  ult: { d: 1.15, k: [[0, GUARD], [0.2, { ...GUARD, Spine01: [-0.1, 0, 0], Spine02: [-0.15, 0, 0], Head: [-0.35, 0, 0], R_Upperarm: [-2.75, 0, -0.18], R_Forearm: [-0.15, 0, 0], R_Hand: [1.35, 0, 0], L_Upperarm: [0.35, 0, 0.75], L_Forearm: [-0.35, 0, 0], h: 0.012, ...FLY }], [0.74, { ...GUARD, Spine01: [-0.12, 0, 0], Spine02: [-0.18, 0, 0], Head: [-0.4, 0, 0], R_Upperarm: [-2.85, 0, -0.14], R_Forearm: [-0.08, 0, 0], R_Hand: [1.4, 0, 0], L_Upperarm: [0.4, 0, 0.8], L_Forearm: [-0.35, 0, 0], h: 0.012, Cape1: [0.75, 0, 0], Cape2: [0.4, 0, 0], Hair1: [0.7, 0, 0], Hair2: [0.35, 0, 0] }], [1, GUARD]] },
  plant: { d: 0.85, k: [[0, GUARD], [0.13, { ...GUARD, Spine02: [-0.2, 0, 0], Head: [0.1, 0, 0], R_Upperarm: [-2.3, 0.3, 0.05], R_Forearm: [-0.7, 0, 0.2], R_Hand: [3.0, 0, 0], L_Upperarm: [-2.2, -0.35, 0], L_Forearm: [-0.9, 0, -0.25], h: 0.02, ...FLY }], [0.26, { ...LUNGE, Spine01: [0.45, 0, 0], Spine02: [0.35, 0, 0], Head: [-0.2, 0, 0], R_Upperarm: [-1.15, 0.35, 0.15], R_Forearm: [-0.35, 0, 0.15], R_Hand: [2.55, 0, 0], L_Upperarm: [-1.15, -0.45, -0.1], L_Forearm: [-0.4, 0, -0.2], Cape1: [0.9, 0, 0], Cape2: [0.4, 0, 0], Hair1: [0.5, 0, 0], h: -0.1 }], [0.78, { ...LUNGE, Spine01: [0.42, 0, 0], Spine02: [0.32, 0, 0], Head: [-0.05, 0, 0], R_Upperarm: [-1.15, 0.35, 0.15], R_Forearm: [-0.35, 0, 0.15], R_Hand: [2.55, 0, 0], L_Upperarm: [-1.15, -0.45, -0.1], L_Forearm: [-0.4, 0, -0.2], h: -0.1 }], [1, GUARD]] },
  call: { d: 0.8, k: [[0, GUARD], [0.28, { ...GUARD, Spine02: [-0.15, 0.25, 0], Head: [-0.3, 0, 0], L_Upperarm: [-2.7, 0, 0.3], L_Forearm: [-0.25, 0, 0], L_Hand: [-0.4, 0, 0], ...FLY, h: 0.01 }], [0.46, { ...GUARD, Spine01: [0.22, 0.2, 0], Spine02: [0.2, 0.25, 0], Head: [-0.2, -0.3, 0], L_Upperarm: [-1.35, 0, 0.1], L_Forearm: [-0.15, 0, 0], L_Hand: [0.4, 0, 0], h: -0.04 }], [0.76, { ...GUARD, Spine01: [0.2, 0.2, 0], Spine02: [0.18, 0.25, 0], Head: [-0.2, -0.3, 0], L_Upperarm: [-1.3, 0, 0.1], L_Forearm: [-0.15, 0, 0], L_Hand: [0.4, 0, 0], h: -0.04 }], [1, GUARD]] },
};
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const M = MOVES[m], q = t / M.d; if (q >= 1) return false; let i = 0; while (i < M.k.length - 2 && q > M.k[i + 1][0]) i++; const [a, A] = M.k[i], [b, B] = M.k[i + 1], f = ss(0, 1, (q - a) / (b - a)), w = Math.min(1, q / 0.09, (1 - q) / 0.2), hip = D.bones.Hip;
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  const e = new THREE.Euler(), Q = (r) => new THREE.Quaternion().setFromEuler(e.set(...(r || [0, 0, 0]), 'YXZ')); for (const n of NAMES) if (A[n] || B[n]) D.bones[n].quaternion.slerp(Q(A[n]).slerp(Q(B[n]), f), w);
  hip.position.y = mix(hip.position.y, BONES.Hip[2] + mix(A.h || 0, B.h || 0, f), w); return true;
}
function clip(THREE, name, d, n, pose) { // pose(0~1) → 뼈마다 각도
  const T = [], q = {}, H = [], e = new THREE.Euler(), k = new THREE.Quaternion(); for (let i = 0; i <= n; i++) { const p = pose((i / n) * Math.PI * 2); T.push((i / n) * d); H.push(0, BONES.Hip[2] + (p.h || 0), 0); for (const b of NAMES) k.setFromEuler(e.set(...(p[b] || [0, 0, 0]), 'YXZ')).toArray(q[b] || (q[b] = []), i * 4); }
  return new THREE.AnimationClip(name, d, [new THREE.VectorKeyframeTrack('Hip.position', T, H), ...NAMES.map((b) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', T, q[b]))]);
}
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.7), g = {}; for (const n in GUARD) g[n] = Array.isArray(GUARD[n]) ? [...GUARD[n]] : GUARD[n]; g.h += s * 0.005; g.Spine02[0] += s * 0.02; g.Head[0] -= s * 0.015; g.R_Upperarm[2] -= s * 0.03; g.R_Hand[0] += c * 0.03; g.L_Upperarm[2] += s * 0.03; return { ...g, Cape1: [0.06 + c * 0.03, 0, 0], Cape2: [0.02 + Math.sin(a - 1.2) * 0.05, 0, c * 0.02], Cape3: [Math.sin(a - 1.8) * 0.06, 0, c * 0.03], Cape4: [Math.sin(a - 2.4) * 0.09, 0, c * 0.03], Hair1: [0.02 + c * 0.02, 0, c * 0.02], Hair2: [Math.sin(a - 1.2) * 0.04, 0, c * 0.03], Hair3: [Math.sin(a - 1.8) * 0.06, 0, c * 0.05], Hair4: [Math.sin(a - 2.4) * 0.08, 0, c * 0.06] }; };
// 달리기: 몸을 낮게 숙이고 두 팔은 뒤로. 검은 뒤로 끌려요
const run = (a) => { const s = Math.sin(a), c = Math.cos(a), up = (v) => Math.max(0, v), leg = (q) => [[-0.15 - Math.sin(q) * 0.85, 0, 0], [0.25 + up(Math.cos(q)) * 1.25, 0, 0], [-0.1 + Math.sin(q) * 0.3, 0, 0]], R = leg(a), L = leg(a + Math.PI), w = Math.sin(a * 2);
  return { h: -0.035 + Math.abs(c) * 0.028, Hip: [0.12, s * 0.12, 0], Spine01: [0.26, -s * 0.12, 0], Spine02: [0.2, -s * 0.12, 0], Head: [-0.5, s * 0.1, 0], R_Upperarm: [0.95 + w * 0.05, 0, -0.42], R_Forearm: [-0.2, 0, 0], R_Hand: [2.0, 0, 0.15], L_Upperarm: [0.85 - w * 0.05, 0, 0.45], L_Forearm: [-0.3, 0, 0], R_Thigh: R[0], R_Calf: R[1], R_Foot: R[2], L_Thigh: L[0], L_Calf: L[1], L_Foot: L[2], Skirt: [-0.05 + w * 0.04, 0, 0],
    Cape1: [0.42 + w * 0.05, 0, 0], Cape2: [0.22 + Math.sin(a * 2 - 0.9) * 0.12, 0, s * 0.04], Cape3: [0.1 + Math.sin(a * 2 - 1.7) * 0.18, 0, s * 0.05], Cape4: [Math.sin(a * 2 - 2.5) * 0.26, 0, 0], Hair1: [0.75 + w * 0.05, 0, 0], Hair2: [0.2 + Math.sin(a * 2 - 0.9) * 0.12, 0, s * 0.08], Hair3: [0.08 + Math.sin(a * 2 - 1.7) * 0.18, 0, s * 0.1], Hair4: [Math.sin(a * 2 - 2.5) * 0.25, 0, s * 0.1] }; };

export function prep(THREE) {
  const S = new THREE.Group(), B = {}, bones = NAMES.map((n) => { const b = B[n] = new THREE.Bone(), [p, x, y, z] = BONES[n], o = p ? at(p) : [0, 0, 0]; b.name = n; b.position.set(x - o[0], y - o[1], z - o[2]); (p ? B[p] : S).add(b); return b; }); S.updateMatrixWorld(true);
  const m = new THREE.SkinnedMesh(sculpt(THREE), skin(THREE)); m.name = 'silent'; m.castShadow = true; m.frustumCulled = false; S.add(m); m.bind(new THREE.Skeleton(bones)); return { scene: S, idle: clip(THREE, 'idle', 2.6, 20, idle), run: clip(THREE, 'run', 0.56, 16, run), strike };
}
