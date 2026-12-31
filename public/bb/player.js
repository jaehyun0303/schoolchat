// 디톡 야구: 선수 몸(일레븐의 몸을 야구 선수로), 모자·글러브·방망이, 던지고 치고 잡는 동작
// 손과 발이 갈 곳을 정하면 팔꿈치와 무릎은 계산해요. 그래서 방망이를 쥔 손도, 땅을 디딘 발도 어긋나지 않아요
import { THREE, Footballer, loadBodies, decals } from '/fc/player3d.js';
export { THREE, loadBodies, decals };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ez = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
const J = { hips: V(0, 0.95, 0), spine: V(0, 1.06, 0), chest: V(0, 1.26, -0.005), head: V(0, 1.515, -0.005), L: { ua: V(0.168, 1.43, -0.01), fa: V(0.338, 1.214, -0.01), th: V(0.092, 0.92, 0), sn: V(0.1, 0.5, 0.012), ft: V(0.105, 0.085, -0.015) } };
J.R = Object.fromEntries(Object.entries(J.L).map(([k, v]) => [k, V(-v.x, v.y, v.z)]));
const HAND = { L: V(0.53, 0.97, 0), R: V(-0.53, 0.97, 0) }, ID = { L: { ua: 4, fa: 5, th: 6, sn: 7, ft: 8 }, R: { ua: 9, fa: 10, th: 11, sn: 12, ft: 13 } };
const sub = (a, b) => a.clone().sub(b), OFF = { sp: sub(J.spine, J.hips), ch: sub(J.chest, J.spine), hd: sub(J.head, J.chest) }, LIMB = {};
for (const s of 'LR') LIMB[s] = { sh: sub(J[s].ua, J.chest), a1: sub(J[s].fa, J[s].ua), a2: sub(HAND[s], J[s].fa), hp: sub(J[s].th, J.hips), l1: sub(J[s].sn, J[s].th), l2: sub(J[s].ft, J[s].sn) };
for (const s of 'LR') for (const k of ['a1', 'a2', 'l1', 'l2']) LIMB[s][k + 'n'] = LIMB[s][k].clone().normalize();
const E = new THREE.Euler(), q0 = new THREE.Quaternion(), qi = new THREE.Quaternion(), qh = new THREE.Quaternion(), qs = new THREE.Quaternion(), qc = new THREE.Quaternion(), qu = new THREE.Quaternion(), ql = new THREE.Quaternion(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), pc = V(), ph = V();

// ----- 붙이는 물건 -----
let GEO = null;
function geos() {
  if (GEO) return GEO; const dome = new THREE.SphereGeometry(0.114, 22, 12, 0, 6.2832, 0, 1.62); dome.scale(0.93, 1, 1.06); const brim = new THREE.CylinderGeometry(0.098, 0.098, 0.009, 24, 1, false, -1.35, 2.7); brim.scale(0.98, 1, 1.18); const flap = new THREE.SphereGeometry(0.06, 12, 8); flap.scale(0.42, 1.15, 0.95);
  const P = [[0, 0], [0.026, 0.002], [0.027, 0.012], [0.0135, 0.03], [0.0128, 0.2], [0.016, 0.36], [0.026, 0.52], [0.0325, 0.64], [0.0335, 0.78], [0.03, 0.835], [0.018, 0.852], [0, 0.854]].map(([x, y]) => new THREE.Vector2(x, y)), bat = new THREE.LatheGeometry(P, 18);
  const palm = new THREE.SphereGeometry(0.105, 14, 10); palm.scale(1, 1.12, 0.42); const web = new THREE.TorusGeometry(0.095, 0.026, 7, 16, 4.2); const ball = new THREE.SphereGeometry(0.037, 14, 10), bars = [0, 1, 2].map((i) => { const g = new THREE.TorusGeometry(0.105, 0.006, 5, 14, 2.6); g.rotateX(Math.PI / 2); g.rotateY(-0.27); g.translate(0, -0.03 - i * 0.034, 0.012); return g; });
  const pad = new THREE.SphereGeometry(0.2, 16, 12); pad.scale(0.86, 1.15, 0.62); const hip = new THREE.SphereGeometry(1, 18, 12); hip.scale(0.158, 0.125, 0.112); const butt = new THREE.SphereGeometry(1, 14, 10); butt.scale(0.083, 0.13, 0.098); return (GEO = { hip, butt, dome, brim, flap, bat, palm, web, ball, bars, pad });
}
const std = (c, r = 0.75, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
export function ballMesh() { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fbf8f0'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#d3263a'; x.lineWidth = 2.6; for (const o of [0, 64]) { x.beginPath(); for (let i = 0; i <= 64; i++) { const y = 32 + Math.sin(i / 64 * 6.283 + (o ? Math.PI : 0)) * 17; i ? x.lineTo(o + i, y) : x.moveTo(o, y); } x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(geos().ball, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.22 })); m.castShadow = true; return m; }

export class Player extends Footballer {
  // kit: { a 윗옷, b 두 번째 색, s 바지, n 등번호 }, gear: { cap, helmet, glove, bat, mask }
  constructor(bodies, p, kit, dec, i, gear = {}) {
    super(bodies, { ...p, look: { style: 'none', ...p.look } }, { a: kit.a, b: kit.b, s: kit.s, k: kit.a, n: kit.n, pat: 0, gk: { a: kit.a, b: kit.b, s: kit.s, k: kit.a, n: kit.n } }, dec, i, false);
    const old = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (s) => { old(s); s.vertexShader = s.vertexShader.replace('vPart=part;', 'vPart=part;if(part>2.5&&part<3.5&&position.y<.86){float k=smoothstep(.86,.66,position.y);float cx=sign(position.x)*.099;transformed.x=mix(position.x,cx+(position.x-cx)*.8,k);transformed.z*=1.-.2*k;}if(part>3.5&&part<4.5)transformed.xz=mix(vec2(sign(position.x)*.102,-.01),position.xz,1.13);'); s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb=c;', 'if(P==0&&vB.y<1.24&&abs(vB.x)<.23||P==2&&vB.y<.97&&abs(vB.x)<.23||P==3||P==4){c=uC[3]*(.97+.03*sin(vB.y*700.));rough=.86;float sd=abs(abs(vB.x)-.098);if(vB.y<.9&&abs(vBN.x)>.75)c=mix(c,uC2,smoothstep(.02,.0,abs(vB.z))*.85);if(vB.y<.2)c=uC[4];}if((P==2||P==3)&&abs(vB.y-.985)<.017)c=vec3(.05);diffuseColor.rgb=c;'); }; this.mat.customProgramCacheKey = () => 'bbp';
    const g = geos(), hd = this.b[3], add = (par, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.frustumCulled = false; par.add(m); return m; }; this.gear = []; const own = (m) => { this.gear.push(m); return m; };
    if (gear.cap || gear.helmet) { const m = own(std(gear.helmet ? kit.b : kit.a, gear.helmet ? 0.22 : 0.85)), k = gear.helmet ? 1.09 : 1; const d = add(hd, g.dome, m, 0, 0.182, 0.004); d.scale.setScalar(k); const b = add(hd, g.brim, gear.helmet ? m : own(std(kit.b, 0.8)), 0, 0.189, 0.082); b.rotation.x = 0.13; if (gear.back) b.position.z = -0.075, b.rotation.set(-0.13, Math.PI, 0, 'YXZ'); if (gear.helmet) add(hd, g.flap, m, p.hand < 0 ? -0.108 : 0.108, 0.135, 0.005); }
    { const m = own(std(kit.s, 0.86)); m.color.multiplyScalar(0.94); add(this.b[0], g.hip, m, 0, -0.035, -0.012); for (const s of 'LR') add(this.b[ID[s].th], g.butt, m, s === 'L' ? -0.004 : 0.004, -0.04, -0.012); } // 허리를 크게 돌려도 옷 사이가 비지 않게
    if (gear.mask) { const m = own(std('#20242e', 0.4, 0.5)); for (const b of g.bars) add(hd, b, m, 0, 0.17, 0.01); add(this.b[2], g.pad, own(std(kit.b, 0.7)), 0, 0.02, 0.035); }
    if (gear.glove) { const m = own(std(gear.mask ? '#5a2f17' : '#8a4a20', 0.7)), s = p.lefty ? 'R' : 'L', w = new THREE.Group(); w.position.copy(sub(HAND[s], J[s].fa)).multiplyScalar(1.08); add(w, g.palm, m, 0, 0, 0); const t = add(w, g.web, m, 0, 0.01, 0.012); t.rotation.z = -0.55; w.scale.setScalar(gear.mask ? 1.15 : 1); this.b[ID[s].fa].add(w); this.glove = w; w.rotation.z = s === 'L' ? -2.4 : 2.4; }
    if (gear.bat) { const m = own(std('#c98d4b', 0.42)); this.bat = new THREE.Mesh(g.bat, m); this.bat.castShadow = true; this.bat.frustumCulled = false; this.root.add(this.bat); }
    this.hold = null;
  }
  limb(o, par, p1, s, leg, to, pole) { // 두 마디를 구부려서 끝이 to에 닿게
    const L = LIMB[s], A = leg ? L.l1 : L.a1, B = leg ? L.l2 : L.a2, a = A.length(), b = B.length(), i = ID[s], d = v2.copy(to).sub(p1), D = Math.min(a + b - 0.004, Math.max(0.12, d.length())); d.normalize(); const c = (a * a + D * D - b * b) / (2 * a * D), h = a * Math.sqrt(Math.max(0, 1 - c * c)), n = v3.copy(pole).addScaledVector(d, -pole.dot(d)); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
    const el = v4.copy(d).multiplyScalar(a * c).addScaledVector(n, h), d2 = v5.copy(d).multiplyScalar(D).sub(el).normalize(); el.normalize(); qi.copy(par).invert(); el.applyQuaternion(qi); const b1 = this.b[leg ? i.th : i.ua], b2 = this.b[leg ? i.sn : i.fa]; b1.quaternion.setFromUnitVectors(leg ? L.l1n : L.a1n, el); qu.copy(par).multiply(b1.quaternion); qi.copy(qu).invert(); d2.applyQuaternion(qi); b2.quaternion.setFromUnitVectors(leg ? L.l2n : L.a2n, d2); ql.copy(qu).multiply(b2.quaternion); return ql;
  }
  // o: { pel, hip, sp, hd, hL, hR, fL, fR, pL, pR } 모두 이 선수 기준. m이면 좌우를 뒤집어요
  body(o, m = false) {
    const x = m ? -1 : 1, set = (q, e) => q.setFromEuler(E.set(e[0], e[1] * x, e[2] * x, 'YXZ')), b = this.b, P = (a) => v1.set(a[0] * x, a[1], a[2]); b[0].position.set(o.pel[0] * x, o.pel[1], o.pel[2]); set(b[0].quaternion, o.hip); qh.copy(b[0].quaternion); ph.copy(b[0].position); const h = o.sp.map((v) => v / 2); set(b[1].quaternion, h); qs.copy(qh).multiply(b[1].quaternion); set(b[2].quaternion, h); qc.copy(qs).multiply(b[2].quaternion); pc.copy(OFF.sp).applyQuaternion(qh).add(ph).add(v1.copy(OFF.ch).applyQuaternion(qs));
    if (o.look) { v1.set(o.look[0] * x, o.look[1], o.look[2]).normalize(); q0.setFromUnitVectors(v2.set(0, 0, 1), v1); qi.copy(qc).invert(); b[3].quaternion.copy(qi.multiply(q0)); } else set(b[3].quaternion, o.hd || [0, 0, 0]);
    for (const s of 'LR') { const k = m ? (s === 'L' ? 'R' : 'L') : s, H = o['h' + k], F = o['f' + k], sd = s === 'L' ? 1 : -1; if (H) { const p1 = LIMB[s].sh.clone().applyQuaternion(qc).add(pc), pole = o['p' + k] ? V(o['p' + k][0] * x, o['p' + k][1], o['p' + k][2]) : V(sd * 0.5, -1, -0.35).applyQuaternion(qc); this.limb(o, qc, p1, s, false, P(H), pole); }
      if (F) { const p1 = LIMB[s].hp.clone().applyQuaternion(qh).add(ph), yw = (F[3] || 0) * x, pole = V(Math.sin(yw) + sd * 0.12, 0.1, Math.cos(yw)), q = this.limb(o, qh, p1, s, true, v1.set(F[0] * x, F[1] + 0.085, F[2]), pole); b[ID[s].ft].quaternion.copy(qi.copy(q).invert().multiply(q0.setFromEuler(E.set(F[4] || 0, yw, 0, 'YXZ')))); } }
    const bt = (performance.now() / 1000 + this.U.uSeed.value * 7) % 3.7; this.U.uBlink.value = bt < 0.13 ? 1 : 0;
  }
  // 달리기 자세 위에 손만 따로 (잡기, 던지기)
  arms(o) { const b = this.b; qh.copy(b[0].quaternion); ph.copy(b[0].position); qs.copy(qh).multiply(b[1].quaternion); qc.copy(qs).multiply(b[2].quaternion); pc.copy(OFF.sp).applyQuaternion(qh).add(ph).add(v1.copy(OFF.ch).applyQuaternion(qs)); for (const s of 'LR') if (o[s]) this.limb(o, qc, LIMB[s].sh.clone().applyQuaternion(qc).add(pc), s, false, v1.set(...o[s]), V(s === 'L' ? 0.6 : -0.6, -1, -0.4)); }
  setBat(g, d, m) { const x = m ? -1 : 1; this.bat.position.set(g[0] * x, g[1], g[2]); this.bat.quaternion.setFromUnitVectors(v1.set(0, 1, 0), v2.set(d[0] * x, d[1], d[2]).normalize()); this.bat.translateY(-0.05); }
  handAt(s, out) { this.root.updateWorldMatrix(true, false); this.b[ID[s].fa].updateWorldMatrix(true, false); return out.copy(LIMB[s].a2).applyMatrix4(this.b[ID[s].fa].matrixWorld); }
  dispose() { super.dispose(); this.gear.forEach((m) => m.dispose()); }
}

// ----- 동작표: [시각, 자세]. 사이는 부드럽게 이어요 -----
const lerp = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => v + ((b[i] ?? v) - v) * k) : a + (b - a) * k);
export function track(T, t) { if (t <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (t < T[i][0]) { const A = T[i - 1], B = T[i], k = (t - A[0]) / (B[0] - A[0]), e = B[2] === 'l' ? k : B[2] === 'in' ? k * k : B[2] === 'out' ? 1 - (1 - k) ** 2 : k * k * (3 - 2 * k), o = {}; for (const n in A[1]) o[n] = B[1][n] ? lerp(A[1][n], B[1][n], e) : A[1][n]; return o; } return T.at(-1)[1]; }
const chain = (T) => { for (let i = 1; i < T.length; i++) T[i][1] = { ...T[i - 1][1], ...T[i][1] }; return T; };
// 오른손 투수. 0에서 시작해 REL에서 공을 놓아요
export const RELEASE = 1.12;
export const PITCHER = chain([
  [0, { pel: [0, 0.9, 0], hip: [0.02, -0.5, 0], sp: [0.06, 0.1, 0], hd: [0.05, 0.4, 0], hL: [0.08, 1.24, 0.27], hR: [-0.02, 1.22, 0.24], fL: [0.14, 0, 0.06, -0.3, 0], fR: [-0.14, 0, -0.02, -0.7, 0] }],
  [0.42, { pel: [-0.03, 0.9, -0.03], hip: [-0.04, -1.25, 0.02], sp: [0.12, -0.12, 0], hd: [0, 1.1, 0], hL: [0.02, 1.3, 0.25], hR: [-0.08, 1.27, 0.2], fL: [0.03, 0.62, 0.3, -0.9, 0.5], fR: [-0.14, 0, -0.02, -1.3, 0] }],
  [0.72, { pel: [0.0, 0.83, 0.28], hip: [0, -1.15, 0.1], sp: [0, -0.2, 0], hd: [0, 1.15, 0], hL: [0.1, 1.32, 0.86], hR: [-0.2, 1.02, -0.42], fL: [0.08, 0.2, 0.92, -0.5, 0.2], fR: [-0.14, 0.02, 0, -1.3, 0.1] }, 'in'],
  [0.93, { pel: [0.02, 0.72, 0.74], hip: [0.05, -0.35, 0.04], sp: [-0.16, -0.75, 0], hd: [0.05, 0.95, 0], hL: [0.24, 1.2, 1.2], hR: [-0.5, 1.62, 0.12], fL: [0.12, 0, 1.36, 0, 0], fR: [-0.12, 0.08, 0.05, -0.8, 0.75] }, 'l'],
  [1.12, { pel: [0.04, 0.72, 0.93], hip: [0.2, 0.18, -0.05], sp: [0.36, 0.42, -0.16], hd: [-0.35, -0.3, 0], hL: [0.3, 1.02, 1.0], hR: [-0.42, 1.62, 1.42], fL: [0.12, 0, 1.36, 0, 0], fR: [-0.14, 0.2, 0.25, -0.3, 1.1] }, 'in'],
  [1.36, { pel: [0.08, 0.7, 1.05], hip: [0.5, 0.55, -0.1], sp: [0.62, 0.35, 0], hd: [-0.75, -0.4, 0], hL: [0.36, 1.0, 0.86], hR: [0.36, 0.62, 1.45], fL: [0.12, 0, 1.36, 0, 0], fR: [-0.26, 0.42, 0.72, 0, 0.9] }, 'out'],
  [1.85, { pel: [0, 0.84, 1.1], hip: [0.14, 0.1, 0], sp: [0.28, 0, 0], hd: [-0.25, 0, 0], hL: [0.24, 1.02, 1.5], hR: [-0.26, 0.98, 1.42], fL: [0.2, 0, 1.3, 0.1, 0], fR: [-0.24, 0, 1.12, -0.1, 0] }]]);
// 오른손 타자. 휘두르기는 HIT에서 공과 만나요. g 손잡이 자리, d 방망이 방향
export const HIT = 0.16;
export const STANCE = { pel: [-0.04, 0.84, -0.02], hip: [0.1, 0, 0], sp: [0.16, -0.18, 0], look: [1, -0.03, 0.22], fL: [0.31, 0, 0.02, 0.35, 0], fR: [-0.34, 0, -0.02, 0.02, 0], g: [-0.2, 1.37, 0.17], d: [-0.34, 0.86, -0.36] };
export const LOAD = { pel: [-0.1, 0.83, -0.02], hip: [0.1, -0.2, 0], sp: [0.16, -0.36, 0], look: [1, -0.03, 0.22], fL: [0.38, 0.06, 0.02, 0.35, 0.1], fR: [-0.34, 0, -0.02, 0.02, 0], g: [-0.31, 1.4, 0.08], d: [-0.2, 0.86, -0.46] };
export const swing = (y, x) => { const Y = 0.97 + (y - 0.78) * 0.4, dy = (y - Y) / 0.55; return chain([
  [0, LOAD], [0.075, { pel: [0.0, 0.81, 0.02], hip: [0.08, 0.55, 0], sp: [0.14, -0.35, 0.05], fL: [0.44, 0, 0.02, 0.8, 0], fR: [-0.32, 0.02, 0, 0.5, 0.25], g: [-0.12, 1.16, 0.3], d: [-0.9, 0.22, 0.05] }, 'in'],
  [HIT, { pel: [0.05, 0.8, 0.02], hip: [0.02, 1.15, 0], sp: [0.18, 0.05, 0.1], look: [0.6, -0.42, 0.7], fR: [-0.3, 0.06, 0.02, 1.1, 0.75], g: [0.09, Y, 0.45 + x * 0.35], d: [0.1, dy, 1] }, 'l'],
  [0.235, { hip: [-0.04, 1.5, 0], sp: [0.08, 0.35, 0.08], g: [0.34, Y + 0.12, 0.4], d: [1, 0.12, 0.3] }, 'l'],
  [0.4, { pel: [0.07, 0.82, 0.02], hip: [-0.08, 1.75, 0], sp: [-0.04, 0.6, 0], look: [1, 0.1, 0.1], g: [0.24, 1.42, 0.0], d: [0.25, 0.45, -0.95] }, 'out'], [0.75, { g: [0.2, 1.42, -0.06], d: [-0.05, 0.1, -1] }]]); };
// 포수와 심판
export const CATCH = { pel: [0, 0.4, -0.1], hip: [0.18, 0, 0], sp: [0.2, 0, 0], hd: [-0.3, 0, 0], hL: [0.1, 0.62, 0.52], hR: [-0.24, 0.42, 0.05], fL: [0.3, 0, 0.04, 0.6, 0.1], fR: [-0.3, 0, 0.04, -0.6, 0.1] };
export const UMP = { pel: [0, 0.68, -0.12], hip: [0.35, 0, 0], sp: [0.32, 0, 0], hd: [-0.55, 0, 0], hL: [0.2, 0.62, 0.22], hR: [-0.2, 0.62, 0.22], fL: [0.3, 0, 0.06, 0.4, 0], fR: [-0.3, 0, -0.06, -0.4, 0] };
export const UMPS = { strike: [['hR', [-0.42, 1.72, 0.3]], ['hL', [0.2, 0.9, 0.1]]], out: [['hR', [-0.34, 1.62, 0.34]], ['hL', [0.16, 0.95, 0.12]]], safe: [['hR', [-0.72, 1.22, 0.24]], ['hL', [0.72, 1.22, 0.24]]] };
// 야수가 던지기 (오른손). 0.34초에 놓아요
export const TOSS = 0.34;
export const toss = (t) => { const w = ez(t / 0.2), h = ez((t - 0.2) / 0.14), e = ez((t - 0.4) / 0.3); return { R: [-0.45 + 0.35 * h - 0.05 * e, 1.55 + 0.1 * h - 0.7 * e, -0.3 * w + (0.95 * h) - 0.4 * e], L: [0.3, 1.25 - 0.3 * h, 0.45 - 0.3 * h] }; };
export { cl, ez };
