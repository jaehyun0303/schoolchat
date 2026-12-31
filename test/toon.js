'use strict';
// 만화 모드(public/toon.js): 화면 없이도 확인할 수 있는 것 — 그림 조각, 재질 바꾸기, 셰이더에 끼워 넣을 자리
const fs = require('fs'), os = require('os'), path = require('path'), ok = (c, m) => { if (!c) { console.error('실패:', m); process.exit(1); } console.log('✓', m); };
(async () => {
  const THREE = await import('three'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toon-')), f = path.join(dir, 'toon.mjs'); fs.copyFileSync(path.join(__dirname, '../public/toon.js'), f);
  const N = await import(f); fs.rmSync(dir, { recursive: true, force: true });
  const kinds = [...new Set(fs.readFileSync(path.join(__dirname, '../public/rrmap.js'), 'utf8').match(/sky: '(\w+)'/g).map((q) => q.slice(6, -1)))]; ok(kinds.every((k) => N.PAL[k]), '모든 코스에 만화 색이 있어요: ' + kinds.join(' '));
  for (const low of [false, true]) {
    const base = new THREE.MeshLambertMaterial({ color: 0xff0000 }), shared = new Set([base]), t = N.make(THREE, 'canyon', { low, shared });
    for (const g of [t.lumps([[0, 0, 0, 1], [1, 0, 0, 1]]), t.pine(), t.palm(), t.cards([{ c: [0, 1, 0], u: [1, 0, 0], v: [0, 1, 0], w: 1, h: 2, n: [0, 1, 0], kind: 1 }]), t.cards(Array.from({ length: 40 }, (_, i) => ({ c: [i % 5, 1, 0], u: [1, 0, 0], v: [0, 1, 0], w: 0.5, h: 1, n: [0, 1, 0], kind: 1 })))]) {
      const p = g.attributes.position; if (![...p.array, ...g.attributes.normal.array].every(Number.isFinite) || Math.max(...g.index.array) >= p.count) ok(false, '조각 모양이 깨졌어요');
    }
    const c = t.mat(base); ok(c !== base && c === t.mat(base) && !base.userData.toon && base.customProgramCacheKey() !== c.customProgramCacheKey(), '같이 쓰는 재질은 베껴서 바꾸고 원래 것은 그대로예요' + (low ? ' (저사양)' : ''));
    for (const [m, sh] of [[t.ground(new THREE.MeshLambertMaterial(), { cliff: 1 }), 'lambert'], [new THREE.MeshPhysicalMaterial({ clearcoat: 1 }), 'physical'], [new THREE.MeshBasicMaterial(), 'basic']]) {
      t.mat(m); const s = { vertexShader: THREE.ShaderLib[sh].vertexShader, fragmentShader: THREE.ShaderLib[sh].fragmentShader, uniforms: {} }; m.onBeforeCompile(s);
      ok(s.fragmentShader.includes('gl_FragColor.a=tId') && s.fragmentShader.includes('tFlat(') && (sh === 'basic' || s.fragmentShader.includes('tL=smoothstep')) && (sh !== 'physical' || s.fragmentShader.includes('TGLOSS')) && (sh !== 'lambert' || s.vertexShader.includes('tP=')), sh + ' 재질에 만화 그림자가 끼워졌어요');
    }
    const g = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending }); t.mat(g); ok(g.blending === THREE.CustomBlending && g.blendDst === THREE.OneFactor && g.blendSrcAlpha === THREE.ZeroFactor, '비치는 것은 외곽선을 망가뜨리지 않아요');
    const sc = new THREE.Scene(); t.watch(sc, true); const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()); sc.add(box); ok(box.castShadow && box.material.customProgramCacheKey().startsWith('toon'), '나중에 더한 것도 만화로 바뀌어요');
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
