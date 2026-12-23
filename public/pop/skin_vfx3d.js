// 스킨 이펙트: 원래 이펙트의 움직임은 그대로 두고 물빛으로 바꾼 다음, 물보라와 과일/비눗방울을 더해요
const HUE = { bang_swim: [[0.34, 0.34, 1], [0.16, 0.82, 1], [1, 0.98, 0.9]], shibuki_swim: [[0.2, 0.52, 1], [0.38, 1, 0.9], [1, 0.95, 0.99]] }, FOE = [[1, 0.12, 0.42], [1, 0.42, 0.5], [1, 0.94, 0.9]];
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join()})`;
// 터지는 이펙트: [물방울 수, 퍼지는 크기(범위의 몇 배), 범위를 모를 때 크기]
const POP = { reze_ult: [40, 1, 4.4], reze_boom: [20, 1, 1.9], reze_hit: [8, 1, 0.8], reze_slash: [14, 0.8, 2.4], reze_ring: [24, 1, 2.5], shibuki_hit: [8, 1, 0.8], shibuki_split: [14, 1, 1.2], shibuki_mark_hit: [16, 1, 1.4], shibuki_bamboo_break: [12, 1, 1], shibuki_ult_zone: [34, 0.42, 7.8], shibuki_hyper_zone: [40, 0.42, 9.4], shibuki_hyper_attack: [18, 0.8, 2.2], shibuki_dash: [10, 1, 1] };
let GEO = null;
function water(api, skin, enemy) {
  const [a, b, c] = (enemy ? FOE : HUE[skin]).map(v3), seen = new Set();
  const fn = `\nvec3 skinHue(vec3 q){float L=max(q.r,max(q.g,q.b)),k=clamp(L,0.,1.);vec3 h=k<.55?mix(${a},${b},k/.55):mix(${b},${c},(k-.55)/.45);return mix(q,L*h,.88);}\nvoid main(){skinMain();gl_FragColor.rgb=skinHue(gl_FragColor.rgb)+${a}*${enemy ? '.06' : '.2'}*clamp(gl_FragColor.a,0.,1.);}`;
  api.object.traverse((o) => { for (const m of [].concat(o.material || [])) { if (seen.has(m)) continue; seen.add(m); if (m.isShaderMaterial) { const s = m.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void skinMain()'); if (s !== m.fragmentShader) { m.fragmentShader = s + fn; m.needsUpdate = true; } } else if (m.color) m.color.setRGB(...(enemy ? FOE : HUE[skin])[1]); } });
}
export function dress(THREE, api, k, p) {
  const skin = p.skin, cfg = POP[k]; if (!HUE[skin]) return api; water(api, skin, p.enemy); if (!cfg) return api;
  GEO = GEO || { d: new THREE.SphereGeometry(1, 8, 6), r: new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2) }; const R = (p.r || p.len || cfg[2]) * cfg[1], n = Math.round(cfg[0] * (p.low ? 0.5 : 1)), fruit = skin === 'bang_swim';
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, opacity: 0.95 }), rm = new THREE.MeshBasicMaterial({ color: p.enemy ? 0xffb0b8 : 0xe8fdff, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(GEO.d, m, n), ring = new THREE.Mesh(GEO.r, rm), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), c = new THREE.Color(); im.frustumCulled = false; im.renderOrder = 11; ring.position.y = 0.07; ring.renderOrder = 3;
  const cols = p.enemy ? [0xff8a96, 0xffd0d4, 0xff5a78] : fruit ? [0x4fdcff, 0xe8fdff, 0x4fdcff, 0xffd23f, 0xe8fdff, 0xff5a6e, 0x5fd45a] : [0x8dffee, 0xffffff, 0x7fc8ff, 0xffc4e4, 0xffffff];
  const at = Array.from({ length: n }, (_, i) => { im.setColorAt(i, c.set(cols[i % cols.length])); const h = Math.sin(i * 78.23) * 4375.85, u = h - Math.floor(h); return [i * 2.39996, 0.35 + u * 0.7, 2.2 + (i * 7 % 5) * 0.7, (0.05 + u * 0.075) * (fruit && !p.enemy && [3, 5, 6].includes(i % 7) ? 1.5 : 1) * (R > 2 ? 1.35 : 1)]; });
  g.add(im, ring); api.object.add(g); const up = api.update.bind(api), dis = api.dispose.bind(api);
  api.update = (t, dt) => {
    const ok = up(t, dt), k2 = Math.max(0, Math.min(1, t / 0.65)), e = 1 - (1 - k2) ** 2; g.visible = t >= 0 && k2 < 1; if (!g.visible) return ok;
    at.forEach(([a, d, v, s], i) => { const y = fruit ? 0.25 + v * t - 6.5 * t * t : 0.25 + v * 0.55 * e, z = s * (fruit ? 1 : 1.35) * (1 - k2 * k2); M.compose(P.set(Math.cos(a) * R * d * e, Math.max(0.05, y), Math.sin(a) * R * d * e), Q.setFromEuler(E.set(t * 9 + i, t * 7, 0)), S.set(z, z * (fruit ? 1.35 : 1), z)); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true; ring.scale.setScalar(Math.max(0.01, R * (0.25 + 0.8 * e))); rm.opacity = (1 - k2) * 0.75; return ok;
  };
  api.dispose = () => { im.dispose(); m.dispose(); rm.dispose(); dis(); }; return api;
}
