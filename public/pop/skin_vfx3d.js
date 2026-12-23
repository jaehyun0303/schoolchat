// 스킨 이펙트: 원래 이펙트의 움직임은 그대로 두고 물빛으로 바꾼 다음, 물보라와 과일/비눗방울을 더해요
const HUE = { bang_swim: [[0.34, 0.34, 1], [0.16, 0.82, 1], [1, 0.98, 0.9]], shibuki_swim: [[0.2, 0.52, 1], [0.38, 1, 0.9], [1, 0.95, 0.99]], bang_galaxy: [[0.3, 0.1, 0.85], [0.78, 0.36, 1], [1, 0.93, 1]] }, FOE = [[1, 0.12, 0.42], [1, 0.42, 0.5], [1, 0.94, 0.9]];
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join()})`;
// 터지는 이펙트: [물방울 수, 퍼지는 크기(범위의 몇 배), 범위를 모를 때 크기]
const POP = { reze_ult: [40, 1, 4.4], reze_boom: [20, 1, 1.9], reze_hit: [8, 1, 0.8], reze_slash: [14, 0.8, 2.4], reze_ring: [24, 1, 2.5], shibuki_hit: [8, 1, 0.8], shibuki_split: [14, 1, 1.2], shibuki_mark_hit: [16, 1, 1.4], shibuki_bamboo_break: [12, 1, 1], shibuki_ult_zone: [34, 0.42, 7.8], shibuki_hyper_zone: [40, 0.42, 9.4], shibuki_hyper_attack: [18, 0.8, 2.2], shibuki_dash: [10, 1, 1] };
let GEO = null;
function water(api, skin, enemy) {
  const [a, b, c] = (enemy ? FOE : HUE[skin]).map(v3), seen = new Set();
  const fn = `\nvec3 skinHue(vec3 q){float L=max(q.r,max(q.g,q.b)),k=clamp(L,0.,1.);vec3 h=k<.55?mix(${a},${b},k/.55):mix(${b},${c},(k-.55)/.45);return mix(q,L*h,.88);}\nvoid main(){skinMain();gl_FragColor.rgb=skinHue(gl_FragColor.rgb)+${a}*${enemy ? '.06' : '.2'}*clamp(gl_FragColor.a,0.,1.);}`;
  api.object.traverse((o) => { for (const m of [].concat(o.material || [])) { if (seen.has(m)) continue; seen.add(m); if (m.isShaderMaterial) { const s = m.fragmentShader.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void skinMain()'); if (s !== m.fragmentShader) { m.fragmentShader = s + fn; m.needsUpdate = true; } } else if (m.color) m.color.setRGB(...(enemy ? FOE : HUE[skin])[1]); } });
}
// 나비 한 마리: 윗날개, 아랫날개, 꼬리. 가장자리로 갈수록 진해요
function wings(THREE) {
  const s = new THREE.Shape(); s.moveTo(0, 0.1); s.bezierCurveTo(0.3, 0.75, 0.95, 1.05, 1.05, 0.7); s.bezierCurveTo(1.12, 0.35, 0.7, 0.05, 0.42, 0); s.bezierCurveTo(0.85, -0.1, 0.85, -0.55, 0.62, -0.66); s.lineTo(0.66, -1); s.lineTo(0.46, -0.7); s.bezierCurveTo(0.22, -0.66, 0.05, -0.3, 0, -0.12);
  const r = new THREE.ShapeGeometry(s, 6), p = r.attributes.position, ix = r.index.array, pos = [], col = []; for (const k of [1, -1]) for (const i of ix) { const x = p.getX(i), y = p.getY(i), c = 1.15 - 0.6 * Math.min(1, Math.hypot(x, y) / 1.15); pos.push(x * k, y, 0); col.push(c, c, Math.min(1, c + 0.15)); }
  r.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
export function dress(THREE, api, k, p) {
  const skin = p.skin, cfg = POP[k]; if (!HUE[skin]) return api; water(api, skin, p.enemy); if (!cfg) return api;
  GEO = GEO || { d: new THREE.SphereGeometry(1, 8, 6), r: new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2) }; const R = (p.r || p.len || cfg[2]) * cfg[1], n = Math.round(cfg[0] * (p.low ? 0.5 : 1)), fruit = skin === 'bang_swim', fly = skin === 'bang_galaxy'; if (fly && !GEO.b) GEO.b = wings(THREE);
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, opacity: 0.95, side: fly ? THREE.DoubleSide : THREE.FrontSide, vertexColors: fly }), rm = new THREE.MeshBasicMaterial({ color: p.enemy ? 0xffb0b8 : fly ? 0xe6b8ff : 0xe8fdff, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(fly ? GEO.b : GEO.d, m, n), ring = new THREE.Mesh(GEO.r, rm), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), c = new THREE.Color(); im.frustumCulled = false; im.renderOrder = 11; ring.position.y = 0.07; ring.renderOrder = 3;
  const cols = p.enemy ? [0xff8a96, 0xffd0d4, 0xff5a78] : fly ? [0xc77bff, 0xffd9ff, 0x8a6bff, 0xff9be8, 0xffe6a8] : fruit ? [0x4fdcff, 0xe8fdff, 0x4fdcff, 0xffd23f, 0xe8fdff, 0xff5a6e, 0x5fd45a] : [0x8dffee, 0xffffff, 0x7fc8ff, 0xffc4e4, 0xffffff];
  const at = Array.from({ length: n }, (_, i) => { im.setColorAt(i, c.set(cols[i % cols.length])); const h = Math.sin(i * 78.23) * 4375.85, u = h - Math.floor(h); return [i * 2.39996, 0.35 + u * 0.7, 2.2 + (i * 7 % 5) * 0.7, (0.05 + u * 0.075) * (fruit && !p.enemy && [3, 5, 6].includes(i % 7) ? 1.5 : 1) * (R > 2 ? 1.35 : 1)]; });
  g.add(im, ring); api.object.add(g); const up = api.update.bind(api), dis = api.dispose.bind(api);
  api.update = (t, dt) => {
    const ok = up(t, dt), k2 = Math.max(0, Math.min(1, t / 0.65)), e = 1 - (1 - k2) ** 2; g.visible = t >= 0 && k2 < 1; if (!g.visible) return ok;
    if (fly) at.forEach(([a, d, v, s], i) => { const w = a + e * 1.5 + Math.sin(t * 5 + i) * 0.12, z = s * 2.9 * Math.min(1, t * 14) * (1 - k2 ** 4); M.compose(P.set(Math.cos(w) * R * d * e, 0.4 + v * 0.62 * e + Math.sin(t * 13 + i * 2) * 0.12, Math.sin(w) * R * d * e), Q.setFromEuler(E.set(-0.55, -w, Math.sin(t * 6 + i) * 0.35)), S.set(z * (0.25 + 0.75 * Math.abs(Math.sin(t * 17 + i * 1.7))), z, z)); im.setMatrixAt(i, M); }); // 나비: 날개를 접었다 펴며 휘돌아 올라가요
    else at.forEach(([a, d, v, s], i) => { const y = fruit ? 0.25 + v * t - 6.5 * t * t : 0.25 + v * 0.55 * e, z = s * (fruit ? 1 : 1.35) * (1 - k2 * k2); M.compose(P.set(Math.cos(a) * R * d * e, Math.max(0.05, y), Math.sin(a) * R * d * e), Q.setFromEuler(E.set(t * 9 + i, t * 7, 0)), S.set(z, z * (fruit ? 1.35 : 1), z)); im.setMatrixAt(i, M); });
    im.instanceMatrix.needsUpdate = true; ring.scale.setScalar(Math.max(0.01, R * (0.25 + 0.8 * e))); rm.opacity = (1 - k2) * 0.75; return ok;
  };
  api.dispose = () => { im.dispose(); m.dispose(); rm.dispose(); dis(); }; return api;
}
