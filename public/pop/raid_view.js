// 레이드 경기장: 맵 위로 점점 다가오는 또 하나의 지구, 남은 거리를 보여 주는 막대, 시간이 다 되면 부딪히는 장면
// 지구는 카메라에 붙어 있고, 바닥보다는 위 · 벽과 사람보다는 아래에 그려서 싸움을 가리지 않아요
import { earth } from './earth.js';
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
export function raidView(THREE, { G, h, low, say, sfx }) {
  const e = earth(THREE, { low, seed: 1.9, under: true, bands: low ? 3 : 4 }), D = 30, V = new THREE.Vector3(), tint = new THREE.Color(0x9dffb4), sun = G.sun.color.clone(), sunI = G.sun.intensity; e.u.uA.value = 0; G.scene.add(e.object); G.scene.traverse((o) => { if (o.userData.under) o.renderOrder = -20; });
  const a = h('i', null, '🌏'), b = h('i', null, '🌍'), bar = h('u'), box = h('div', { class: 'rd-m', 'aria-hidden': 'true' }, bar, a, b); G.wrap.append(box);
  let k0 = 0, warned = 0, quake = 0, crash = 0, over = null, bolt = 0; const N = [[60, '🌍 지구가 가까워지고 있어요! 1분 남았어요'], [30, '⚠️ 30초 뒤에 부딪혀요!'], [10, '🚨 곧 부딪혀요!!']];
  return {
    // k: 0(멀다) → 1(부딪힌다), left: 남은 초
    frame(now, dt, k, left) {
      k0 += (k - k0) * (1 - Math.exp(-dt * 2)); const t = now / 1000, cam = G.cam, half = Math.tan(cam.fov * Math.PI / 360) * D, w = half * cam.aspect, q = k0 ** 1.35; while (warned < 3 && left <= N[warned][0] && !crash) { if (left > N[warned][0] - 3) { say(N[warned][1], 2400); sfx('roar'); } warned++; quake = 0; }
      let r = half * (0.2 + q * 0.62), x = w * 0.5 * (1 - q), y = half * (0.62 + 0.18 * q), sh = 0;
      if (crash) { const c = (now - crash) / 1000, z = c / 2.6; r += half * 3.2 * clamp(z) ** 2.6; x *= 1 - ease(z); y *= 1 - ease(z); sh = clamp(z) * 0.3; over.style.setProperty('--c', ease((c - 2.35) / 0.3) * (1 - ease((c - 3.1) / 1.6) * 0.75)); if (c > 1.7 && !over.dataset.on) { over.dataset.on = 1; over.classList.add('on'); } if (c > 2.5 && !over.dataset.b) { over.dataset.b = 1; sfx('boom'); setTimeout(() => sfx('boom'), 180); } }
      e.object.position.copy(V.set(x, y, -D).applyMatrix4(cam.matrixWorld)); e.object.quaternion.copy(cam.quaternion); e.object.scale.setScalar(r); e.update(t); e.u.uL.value.set(-0.45, 0.55, 0.7).applyQuaternion(cam.quaternion); e.u.uH.value = crash ? 1 : 0.1 + q * 0.75; e.u.uG.value = 0.55 + q * 0.7; e.u.uA.value += ((crash ? 1 : 0.78 + q * 0.2) - e.u.uA.value) * Math.min(1, dt * 2); e.px.value = G.gl.domElement.height * 1.1;
      G.sun.color.copy(sun).lerp(tint, q * 0.55); G.sun.intensity = sunI * (1 - q * 0.22) + (bolt > 0 ? 1.6 : 0); bolt -= dt; quake -= dt; if (k0 > 0.45 && quake <= 0 && !G.done) { quake = 14 - k0 * 10; bolt = 0.09; G.shake = Math.max(G.shake || 0, 0.15 + q * 0.3); sfx('boom'); } if (sh) G.shake = Math.max(G.shake || 0, sh * 3);
      const p = Math.round(k0 * 100); if (box.dataset.p !== String(p)) { box.dataset.p = p; box.style.setProperty('--p', k0.toFixed(3)); box.classList.toggle('hot', left <= 60); }
    },
    crash(now) { if (crash) return; crash = now; box.hidden = true; over = h('div', { class: 'rd-c' }, h('b', null, '두 지구가 부딪혔어요'), h('i', null, '시간 안에 닥터둠을 쓰러뜨려야 해요')); G.wrap.append(over); sfx('roar'); for (const m of e.object.children) m.traverse((o) => { o.renderOrder += 60; }); },
    clear() { if (over) over.remove(); }, // 결과창이 나올 때 글자를 치워요
    dispose() { e.dispose(); }
  };
}
