// 천년나무 쿠키 모델 준비: 뼈대는 namu.glb에 들어 있고, 동작은 모두 여기서 만들어요
// 처음 자세에서 뼈가 돌아가 있지 않아요. 앞 = +z, 왼쪽 = +x. 팔은 가리킬 쪽으로, 나머지는 각도(라디안)로 적어요
const ARM = { ra: ['R_Upperarm', 'R_Forearm'], rf: ['R_Forearm', 'R_Hand'], la: ['L_Upperarm', 'L_Forearm'], lf: ['L_Forearm', 'L_Hand'] }, ROOTS = [75, 125, 180, 235, 285].map((d) => d * Math.PI / 180);
const mix = (a, b, k) => a + (b - a) * k, ss = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
let REST = null, NAMES = [], HIP = 0; // 팔이 처음에 가리키는 쪽
// g = { Hip, Spine01 … 각도, ra·rf·la·lf 팔이 가리킬 쪽, h 높이, up 뿌리를 드는 각도, wv 뿌리 물결, sl 소매 흔들림 }
const RELAX = { ra: [-0.55, -0.72, 0.55], rf: [0.45, -0.1, 0.9], la: [0.75, -0.55, 0.4], lf: [0.45, 0.1, 0.75] };
export const MOVES = {
  // 평타: 두 손을 모았다가 앞으로 뻗으면서 땅의 뿌리를 불러요
  1: { d: 0.62, k: [[0, RELAX], [0.2, { Spine01: [-0.1, 0, 0], Spine02: [-0.16, 0, 0], Head: [0.02, 0, 0], ra: [-0.7, 0.75, 0.25], rf: [0.1, 1, 0.4], la: [0.7, 0.75, 0.25], lf: [-0.1, 1, 0.4], h: 0.03, up: 0.5 }], [0.42, { Spine01: [0.2, 0, 0], Spine02: [0.22, 0, 0], Head: [-0.3, 0, 0], ra: [-0.35, -0.3, 1], rf: [0.05, -0.12, 1], la: [0.35, -0.3, 1], lf: [-0.05, -0.12, 1], h: -0.035, up: -0.12 }], [0.75, { Spine01: [0.16, 0, 0], Spine02: [0.18, 0, 0], Head: [-0.26, 0, 0], ra: [-0.45, -0.25, 1], rf: [-0.05, -0.05, 1], la: [0.45, -0.25, 1], lf: [0.05, -0.05, 1], h: -0.03, up: -0.08 }], [1, RELAX]] },
  // 궁극기: 하늘을 보며 두 팔을 활짝 벌리고 살짝 떠올라요
  ult: { d: 1.5, k: [[0, RELAX], [0.16, { Spine01: [0.24, 0, 0], Spine02: [0.26, 0, 0], Head: [0.12, 0, 0], ra: [-0.3, -0.7, 0.8], rf: [0.75, -0.1, 0.6], la: [0.3, -0.7, 0.8], lf: [-0.75, -0.1, 0.6], h: -0.05, up: -0.1 }], [0.36, { Spine01: [-0.14, 0, 0], Spine02: [-0.18, 0, 0], Head: [-0.3, 0, 0], ra: [-0.95, 0.55, 0.15], rf: [-0.6, 0.95, 0.2], la: [0.95, 0.55, 0.15], lf: [0.6, 0.95, 0.2], h: 0.13, up: 0.75 }], [0.8, { Spine01: [-0.12, 0, 0], Spine02: [-0.16, 0, 0], Head: [-0.26, 0, 0], ra: [-1, 0.45, 0.2], rf: [-0.7, 0.85, 0.3], la: [1, 0.45, 0.2], lf: [0.7, 0.85, 0.3], h: 0.12, up: 0.65 }], [1, RELAX]] },
  // 가젯 1: 숨을 모았다가 두 손 사이로 빛을 쏴요
  beam: { d: 1.5, k: [[0, RELAX], [0.2, { Spine01: [-0.08, -0.25, 0], Spine02: [-0.1, -0.3, 0], Head: [0, 0.45, 0], ra: [-0.75, -0.35, -0.1], rf: [0.5, 0.15, 0.85], la: [0.25, -0.35, 0.8], lf: [-0.75, 0.05, 0.5], h: 0.01, up: 0.25 }], [0.31, { Spine01: [0.16, 0, 0], Spine02: [0.14, 0, 0], Head: [-0.2, 0, 0], ra: [-0.3, 0.05, 1], rf: [0.2, 0.02, 1], la: [0.3, 0.05, 1], lf: [-0.2, 0.02, 1], h: -0.02, up: 0.1 }], [0.82, { Spine01: [0.1, 0, 0], Spine02: [0.08, 0, 0], Head: [-0.14, 0, 0], ra: [-0.32, 0.08, 1], rf: [0.2, 0.05, 1], la: [0.32, 0.08, 1], lf: [-0.2, 0.05, 1], h: -0.01, up: 0.15 }], [1, RELAX]] },
  // 가젯 2: 두 손으로 땅에서 고목을 끌어 올려요
  grow: { d: 0.95, k: [[0, RELAX], [0.25, { Spine01: [0.3, 0, 0], Spine02: [0.32, 0, 0], Head: [-0.15, 0, 0], ra: [-0.3, -0.9, 0.6], rf: [0.1, -0.7, 0.8], la: [0.3, -0.9, 0.6], lf: [-0.1, -0.7, 0.8], h: -0.055, up: -0.12 }], [0.55, { Spine01: [-0.12, 0, 0], Spine02: [-0.14, 0, 0], Head: [-0.1, 0, 0], ra: [-0.5, 0.5, 0.7], rf: [0, 1, 0.45], la: [0.5, 0.5, 0.7], lf: [0, 1, 0.45], h: 0.05, up: 0.5 }], [0.8, { Spine01: [-0.1, 0, 0], Spine02: [-0.1, 0, 0], Head: [-0.08, 0, 0], ra: [-0.55, 0.4, 0.7], rf: [0, 0.95, 0.5], la: [0.55, 0.4, 0.7], lf: [0, 0.95, 0.5], h: 0.04, up: 0.4 }], [1, RELAX]] },
};
const lerp = (A, B, k) => { const o = {}; for (const n of new Set([...Object.keys(A), ...Object.keys(B)])) { const z = ARM[n] ? RELAX[n] : null, a = A[n] ?? z, b = B[n] ?? z; o[n] = Array.isArray(a) || Array.isArray(b) ? [0, 1, 2].map((i) => mix((a || [0, 0, 0])[i], (b || [0, 0, 0])[i], k)) : mix(a || 0, b || 0, k); } return o; };
// 자세 → 뼈마다 회전값. 소매는 팔을 들어도 아래로 늘어지게 되돌려요
function solve(THREE, g) {
  const E = new THREE.Euler(), Q = (r) => new THREE.Quaternion().setFromEuler(E.set(r[0], r[1], r[2], 'YXZ')), o = {}, V = (d) => new THREE.Vector3(...d).normalize();
  for (const n in g) if (REST[n] === undefined && !ARM[n] && Array.isArray(g[n])) o[n] = Q(g[n]);
  for (const s of ['r', 'l']) {
    const K = s === 'r' ? 'R' : 'L', a = new THREE.Quaternion().setFromUnitVectors(REST[s + 'a'], V(g[s + 'a'] || RELAX[s + 'a'])), f = new THREE.Quaternion().setFromUnitVectors(REST[s + 'f'], V(g[s + 'f'] || RELAX[s + 'f']));
    o[K + '_Upperarm'] = a; o[K + '_Forearm'] = a.clone().invert().multiply(f); const sw = (g.sl || 0) * (s === 'r' ? 1 : 0.85); o[K + '_Sleeve'] = f.clone().invert().slerp(new THREE.Quaternion(), 0.3).multiply(Q([sw, 0, sw * 0.4]));
  }
  ROOTS.forEach((a, i) => { const t = (g.up || 0) + (g.wv ? g.wv(i) : 0); o['Root' + i] = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-Math.cos(a), 0, Math.sin(a)), t); }); return o;
}
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const M = MOVES[m], q = t / M.d; if (q >= 1) return false; let i = 0; while (i < M.k.length - 2 && q > M.k[i + 1][0]) i++; const [a, A] = M.k[i], [b, B] = M.k[i + 1], g = lerp(A, B, ss((q - a) / (b - a))), w = Math.min(1, q / 0.12, (1 - q) / 0.2), hip = D.bones.Hip;
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  g.sl = Math.sin(t * 9) * 0.12; g.wv = (k) => Math.sin(t * 8 + k * 1.3) * 0.06; const P = solve(THREE, g); for (const n in P) D.bones[n].quaternion.slerp(P[n], w); hip.position.y = mix(hip.position.y, HIP + (g.h || 0), w); return true;
}
function clip(THREE, rest, name, d, n, pose) {
  const T = [], H = [], q = {}; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, g = pose(a), P = solve(THREE, g); T.push((i / n) * d); H.push(rest.x, HIP + (g.h || 0), rest.z); for (const b of NAMES) (P[b] || new THREE.Quaternion()).toArray(q[b] || (q[b] = []), i * 4); }
  return new THREE.AnimationClip(name, d, [new THREE.VectorKeyframeTrack('Hip.position', T, H), ...NAMES.map((b) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', T, q[b]))]);
}
const wob = (v, x, y, z) => [v[0] + x, v[1] + y, v[2] + z];
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.9); return { h: s * 0.006, Spine01: [s * 0.015, 0, c * 0.012], Spine02: [s * 0.02, 0, c * 0.015], Head: [0.02 - s * 0.03, c * 0.05, -c * 0.02], Ant_R: [0, 0, s * 0.02], Ant_L: [0, 0, -s * 0.02], ra: wob(RELAX.ra, 0, s * 0.05, 0), rf: wob(RELAX.rf, 0, c * 0.08, 0), la: wob(RELAX.la, 0, s * 0.05, 0), lf: wob(RELAX.lf, 0, c * 0.08, 0), Hair1: [c * 0.01, 0, 0], Hair2: [c * 0.02, 0, 0], sl: c * 0.08, wv: (i) => 0.05 + Math.sin(a + i * 1.4) * 0.07 }; };
// 걷기: 밑동의 뿌리들이 차례로 땅을 짚으면서 몸을 좌우로 흔들며 나아가요
const run = (a) => { const s = Math.sin(a), c = Math.cos(a), b = Math.abs(c); return { h: 0.012 + b * 0.03, Hip: [0.07, s * 0.1, s * 0.07], Spine01: [0.06, -s * 0.08, -s * 0.06], Spine02: [0.06, -s * 0.08, -s * 0.05], Head: [-0.12, s * 0.06, s * 0.04], Ant_R: [0, 0, c * 0.03], Ant_L: [0, 0, c * 0.03], ra: [-0.7, -0.6, 0.2 + s * 0.4], rf: [0.2, -0.2, 0.9 + s * 0.3], la: [0.75, -0.55, 0.2 - s * 0.4], lf: [0.2, -0.1, 0.9 - s * 0.3], Hair1: [0.04 + b * 0.03, 0, -s * 0.02], Hair2: [0.06 + b * 0.05, 0, -s * 0.03], R_Thigh: [-0.15 - s * 0.45, 0, 0], R_Foot: [0.2 + Math.max(0, c) * 0.4, 0, 0], sl: 0.25 + c * 0.18, wv: (i) => 0.12 + Math.sin(a * (i === 2 ? 2 : 1) + i * 2.1) * 0.24 }; };

export function prep(THREE, g) {
  const S = g.scene, B = {}, at = (n) => B[n].getWorldPosition(new THREE.Vector3()); S.updateMatrixWorld(true);
  S.traverse((o) => { if (o.isBone) B[o.name] = o; if (o.isMesh) { const map = o.material.map; map.anisotropy = 4; o.material = bark(THREE, map); o.castShadow = true; o.frustumCulled = false; } });
  NAMES = Object.keys(B); HIP = B.Hip.position.y; REST = {}; for (const k in ARM) REST[k] = at(ARM[k][1]).sub(at(ARM[k][0])).normalize();
  const h = B.Hip.position; return { scene: S, idle: clip(THREE, h, 'idle', 3.4, 20, idle), run: clip(THREE, h, 'run', 0.95, 20, run), strike };
}
// 나무껍질이 어두워서 하늘빛 테두리와 이끼빛을 조금 더해요. 눈의 흰빛은 그대로 빛나요
function bark(THREE, map) {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'namu2';
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 n=normalize(vNormal),v=normalize(vViewPosition);if(dot(n,v)<0.)n=-n;float f=pow(1.-max(dot(n,v),0.),2.),l=max(diffuseColor.r,diffuseColor.g);diffuseColor.rgb=pow(diffuseColor.rgb,vec3(.86))*1.75;totalEmissiveRadiance+=diffuseColor.rgb*(.34+.5*smoothstep(.55,.9,l))+vec3(.42,.66,.24)*f*.75;}`); }; return m;
}
