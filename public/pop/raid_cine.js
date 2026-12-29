// 보스 레이드 시작 애니메이션: 우주에서 초록 빛에 싸인 두 지구가 서로 끌려와요
// raidStory(ctx, { clock, vote, ready }) clock() = 서버가 알려 준 시각(모두 같은 장면을 봐요). vote = 건너뛰기를 눌렀을 때
import { stage, E, L, C, fr } from './gods_cine.js';
import { earth } from './earth.js';
export const LEN = 9.4;
export async function raidStory(ctx, o) {
  const { h, low } = ctx, ttl = h('div', { class: 'gi-ttl rd' }, h('i', null, '보스 레이드'), h('b', null, '인커전을 막아라!'));
  const Z = stage(ctx, { bare: true, html: [ttl], sky: 0x05050f, fog: 0x05050f, sun: 0xffe2c4, clock: o.clock, vote: o.vote, far: 2 }); if (!Z) throw new Error('3D를 켤 수 없어요');
  const { THREE, s, K } = Z; s.fog.near = 200; s.fog.far = 400; Z.skip.textContent = '건너뛰기'; if (o.ready) o.ready(Z.skip);
  const N = low ? 500 : 1300, sp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = fr(i) * 6.283, y = fr(i + 5000) * 2 - 1, q = Math.sqrt(1 - y * y); sp.set([Math.cos(a) * q * 80, y * 80, Math.sin(a) * q * 80], i * 3); } const sg = K(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const stars = new THREE.Points(sg, K(new THREE.PointsMaterial({ color: 0xcfd8ff, size: 0.28, fog: false }))); stars.frustumCulled = false; s.add(stars);
  const A = earth(THREE, { low, seed: 0 }), B = earth(THREE, { low, seed: 1.9 }); for (const e of [A, B]) { K(e); s.add(e.object); }
  // 두 지구 사이의 초록 번개
  const arcs = Array.from({ length: low ? 5 : 9 }, () => { const g = K(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3)); const m = new THREE.Line(g, K(new THREE.LineBasicMaterial({ color: 0x8dffb0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); m.frustumCulled = false; s.add(m); return m; });
  const arc = (t, a, b, k) => arcs.forEach((m, i) => { const q = Math.floor(t * 14) + i * 31; m.visible = k > 0 && fr(q) < 0.35 + k * 0.6; if (!m.visible) return; const p = m.geometry.attributes.position, sy = (fr(q + 1) - 0.5) * 1.3, sz = (fr(q + 2) - 0.2) * 0.9; for (let j = 0; j < 26; j++) { const u = j / 25, w = Math.sin(u * 3.14); p.setXYZ(j, L(a + 0.82, b - 0.82, u), sy * (0.6 + 0.4 * w) + (fr(q + j * 7) - 0.5) * 0.24 * w, sz + (fr(q + j * 11) - 0.5) * 0.24 * w); } p.needsUpdate = true; m.material.opacity = 0.5 + fr(q + 3) * 0.5; });
  const draw = (t) => {
    const k = E(0, LEN, t) * 0.55 + C(0, 1, t / LEN) * 0.45, x = L(3.7, 1.3, k), y = 0.12 * Math.sin(t * 0.5); stars.rotation.y = t * 0.004; ttl.classList.toggle('on', t > 6.7); A.object.position.set(-x, -y, 0); B.object.position.set(x, y, 0); A.object.rotation.z = 0.3; B.object.rotation.z = -0.5;
    for (const [e, d] of [[A, 0], [B, 9]]) { e.u.uH.value = E(3, LEN, t) * 0.8; e.u.uG.value = 0.5 + E(1, 6, t) * 0.8; e.px.value = Z.r.domElement.height * 1.1; e.update(t + d); } arc(t, -x, x, E(2.6, 7.5, t)); Z.wh.style.opacity = E(LEN - 0.4, LEN, t);
  };
  const cams = [[0, [0, 1.6, 12], [0, 0, 0]], [3.6, [1.5, 0.8, 9], [0, 0, 0]], [3.6, [-4.4, 1.5, 4.6], [0.6, 0, 0]], [6.6, [-1.9, 0.6, 4.8], [0.1, 0, 0]], [6.6, [0, 0.6, 9], [0, 0.5, 0]], [LEN, [0, 0.4, 7], [0, 0.4, 0]]];
  return Z.run({ end: LEN, draw, cams, shakes: [[6.6, 0.06, 1], [8.4, 0.12, 1]], snd: [[0.2, 'sea'], [3.2, 'zap'], [4.6, 'zap'], [5.8, 'zap'], [6.6, 'boom'], [8.4, 'boom']], fade: 0 });
}
