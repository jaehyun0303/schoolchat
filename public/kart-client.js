'use strict';
/* 🏎️ 디톡 레이서 — 3D 화면과 운전. games.js(G, gsend, nick, closeStage …)와 app.js(h, fill, S, user, toast …)를 같이 써요.
   트랙·규칙은 kartmap.js(KartMap)를 서버와 똑같이 써요. 3D 라이브러리(three.js)는 이 화면을 처음 열 때 내려받아요.
   모델(선택): public/kart/models/ 에 kart.glb 같은 파일을 넣으면 기본 도형 대신 그 모델을 써요. */
const Kart = (() => {
  const KM = window.KartMap;
  let PH = KM.PHYS; // 레이스 중에는 내가 장착한 카트 성능으로 바뀌어요
  let V = null;
  let THREE = null, GLTF = null, KS = null; // KS: 뽑기 카트 모양(kart-shapes.js)
  const MODELS = {}; // 이름 → THREE.Object3D | false
  const MODEL_FILES = ['kart', 'kart_lite', 'itembox', 'banana', 'balloon', 'missile', 'tree'];
  const MODEL_SIZE = { kart: 2.6, kart_lite: 2.6, itembox: 1.7, banana: 1.1, balloon: 1.6, missile: 1.6, tree: 7 };
  const isTouch = () => DTouch.on();
  addEventListener('dt-touch', () => { if (V && V.H && !V.H.pad && V.st && isTouch()) { touchPad(); renderItems(); if (V.H.help) V.H.help.hidden = true; } }); // 디벗: 경기 중에 화면을 누르면 버튼이 나와요
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const angWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const now = () => performance.now();
  const fmtT = (ms) => { if (ms == null || ms < 0) ms = 0; const s = ms / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
  let muted = false;
  try { muted = localStorage.getItem('kart-mute') === '1'; } catch { /* 저장 안 돼도 괜찮아요 */ }

  // ---------- 조작 설정 (이 기기에 바로 저장하고, 계정에도 저장해서 다른 기기에서도 같아요) ----------
  const DEF_CFG = { steer: 5, drift: 5, restore: 5, cam: 'mid', vib: true, autoGas: true, assist: false, btnSize: 100, btnAlpha: 70, layout: 'basic', custom: null, keys: {} };
  let CFG = { ...DEF_CFG };
  let toonOn = false; try { toonOn = localStorage.getItem('kart-toon') === '1'; } catch { /* 저장 안 돼도 괜찮아요 */ } // 만화 모드
  try { CFG = { ...DEF_CFG, ...JSON.parse(localStorage.getItem('kart-cfg') || '{}') }; } catch { /* 기본값 */ }
  let cfgTimer = 0;
  function saveCfg(remote = true) {
    try { localStorage.setItem('kart-cfg', JSON.stringify(CFG)); } catch { /* */ }
    if (!remote) return;
    clearTimeout(cfgTimer);
    cfgTimer = setTimeout(() => api('/api/kart/settings', { settings: CFG }).catch(() => {}), 600);
  }
  // 키보드 동작: [이름, 화면 글자, 게임 안에서 쓰는 이름, 기본 키들]
  const ACTIONS = [['up', '가속', 'ArrowUp', ['ArrowUp']], ['down', '브레이크 · 후진', 'ArrowDown', ['ArrowDown']], ['left', '왼쪽', 'ArrowLeft', ['ArrowLeft']],
    ['right', '오른쪽', 'ArrowRight', ['ArrowRight']], ['drift', '드리프트', 'Shift', ['ShiftLeft', 'ShiftRight']], ['item', '아이템 · 부스터', 'Control', ['ControlLeft', 'ControlRight']],
    ['drop', '아이템 버리기', 'Alt', ['AltLeft', 'AltRight']], ['reset', '트랙 복귀 (리셋)', 'KeyR', ['KeyR']]];
  const keysOf = (a) => (CFG.keys && CFG.keys[a[0]] ? [CFG.keys[a[0]]] : a[3]);
  function keyMap() { const m = {}; for (const a of ACTIONS) for (const c of keysOf(a)) m[c] = a[2]; return m; }
  const keyName = (c) => ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: '오른쪽 Shift', ControlLeft: 'Ctrl', ControlRight: '오른쪽 Ctrl',
    AltLeft: 'Alt', AltRight: '오른쪽 Alt', Space: '스페이스', Enter: 'Enter' })[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, '숫자판 ');
  const sens = (v) => 1 + ((v == null ? 5 : v) - 5) * 0.05; // 1~10 → 0.8~1.25
  const CAM = { near: 0.82, mid: 1, far: 1.22 };
  function buzz(ms) { if (CFG.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* */ } }
  // 내 카트 성능 + 조작 감도 + 플라잉펫 보너스 (랭크전에서는 펫 성능 효과가 꺼져요)
  function makePH(look) {
    const b = { ...KM.physFor(look.kart) }, e = KM.petEff(look, V && V.st && V.st.ranked);
    if (V && V.st && V.st.boat) Object.assign(b, { accel: b.accel * 0.92, turn: b.turn * 0.95, snap: b.snap * 1.25, maxSlip: b.maxSlip * 1.12, releaseRate: b.releaseRate * 0.72, counterRate: b.counterRate * 0.8 }); // 물 위에서는 더 오래 미끄러져요
    return Object.assign({}, b, {
      turn: b.turn * sens(CFG.steer), steerRate: 16 * sens(CFG.steer),
      snap: b.snap * sens(CFG.drift), slipRate: b.slipRate * sens(CFG.drift),
      counterRate: b.counterRate * sens(CFG.restore), releaseRate: b.releaseRate * sens(CFG.restore),
      startTime: b.startTime + e.start, instTime: b.instTime + e.inst, boostTime: b.boostTime + e.boost
    });
  }

  // ---------- 3D 라이브러리와 모델 불러오기 ----------
  let loading = null;
  function loadLibs() {
    if (loading) return loading;
    loading = (async () => {
      THREE = await import('/vendor/three/build/three.module.js');
      const ks = import('/kart-shapes.js').catch(() => null);
      const have = await Promise.all(MODEL_FILES.map((n) => fetch(`/kart/models/${n}.glb`, { method: 'HEAD' }).then((r) => r.ok).catch(() => false)));
      if (have.some(Boolean)) {
        try {
          const mod = await import('/vendor/three/jsm/loaders/GLTFLoader.js');
          GLTF = new mod.GLTFLoader();
          // Tripo 모델은 meshopt로 압축돼 올 때가 있어서 풀어 주는 도구를 달아 둬요
          try { const mo = await import('/vendor/three/jsm/libs/meshopt_decoder.module.js'); await mo.MeshoptDecoder.ready; GLTF.setMeshoptDecoder(mo.MeshoptDecoder); } catch { /* 압축 안 된 모델은 그냥 읽어요 */ }
          let cfg = {};
          try { const r = await fetch('/kart/models/config.json'); if (r.ok) cfg = await r.json(); } catch { /* 없어도 돼요 */ }
          await Promise.all(MODEL_FILES.map((n, i) => (have[i] ? GLTF.loadAsync(`/kart/models/${n}.glb`).then((gl) => { MODELS[n] = fitModel(gl.scene, n, cfg[n.replace('_lite', '')] || {}); }).catch(() => { MODELS[n] = false; }) : null)));
        } catch { /* 모델 없이 기본 도형으로 */ }
      }
      KS = await ks;
    })();
    return loading;
  }
  // 모델 크기와 방향을 자동으로 맞춰요 (Tripo 모델은 크기가 제각각이라)
  function fitModel(obj, name, cfg) {
    const wrap = new THREE.Group();
    obj.rotation.y = ((cfg.rotY || 0) * Math.PI) / 180;
    wrap.add(obj);
    let box = new THREE.Box3().setFromObject(wrap);
    const size = box.getSize(new THREE.Vector3());
    // 길쭉한 쪽이 앞뒤(z)가 되게
    if (name !== 'tree' && name !== 'itembox' && cfg.rotY == null && size.x > size.z * 1.15) obj.rotation.y += Math.PI / 2;
    box = new THREE.Box3().setFromObject(wrap);
    const s2 = box.getSize(new THREE.Vector3());
    const want = (cfg.size || MODEL_SIZE[name]) / Math.max(name === 'tree' ? s2.y : Math.max(s2.x, s2.z, s2.y), 1e-3);
    obj.scale.multiplyScalar(want);
    box = new THREE.Box3().setFromObject(wrap);
    const c = box.getCenter(new THREE.Vector3());
    obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= box.min.y;
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return wrap;
  }
  const model = (n) => (MODELS[n] ? MODELS[n].clone(true) : null);

  // ---------- 캔버스로 만드는 무늬 ----------
  function canvasTex(w, hgt, draw, rep) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt;
    draw(cv.getContext('2d'), w, hgt);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 4;
    return t;
  }
  function roadTex(th) {
    return canvasTex(256, 256, (c, w, hh) => {
      c.fillStyle = th.road; c.fillRect(0, 0, w, hh);
      for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.06})`; c.fillRect(Math.random() * w, Math.random() * hh, 2, 2); }
      c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(6, 0, 5, hh); c.fillRect(w - 11, 0, 5, hh);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(w / 2 - 3, 0, 6, hh * 0.5);
    }, true);
  }
  function stripeTex(a, b) {
    return canvasTex(64, 64, (c, w, hh) => { c.fillStyle = a; c.fillRect(0, 0, w, hh); c.fillStyle = b; c.fillRect(0, 0, w, hh / 2); }, true);
  }
  function checkerTex() {
    return canvasTex(128, 32, (c, w, hh) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * 8, y * 8, 8, 8); } });
  }
  function groundTex(th) {
    return canvasTex(128, 128, (c, w, hh) => { c.fillStyle = th.ground; c.fillRect(0, 0, w, hh); c.fillStyle = th.ground2; c.fillRect(0, 0, w / 2, hh / 2); c.fillRect(w / 2, hh / 2, w / 2, hh / 2); }, true);
  }
  function boxTex() {
    return canvasTex(128, 128, (c, w, hh) => {
      const gr = c.createLinearGradient(0, 0, w, hh); gr.addColorStop(0, '#FF6FB5'); gr.addColorStop(0.5, '#FFD84D'); gr.addColorStop(1, '#5AC8FA');
      c.fillStyle = gr; c.fillRect(0, 0, w, hh); c.strokeStyle = '#fff'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, hh - 10);
      c.fillStyle = '#fff'; c.font = 'bold 88px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', w / 2, hh / 2 + 6);
    });
  }
  function labelSprite(text, color) {
    const tex = canvasTex(256, 64, (c, w, hh) => {
      c.font = 'bold 34px Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 7; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(text, w / 2, hh / 2); c.fillStyle = color || '#fff'; c.fillText(text, w / 2, hh / 2);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(4, 1, 1); sp.renderOrder = 10;
    return sp;
  }

  // 안 움직이는 조각들을 색을 품은 큰 덩어리로 합쳐요. 하나씩 그리면 느린 노트북에서 버벅여요. cell: 합치는 구역 크기(m)
  function bake(objs, cell) {
    const B = new Map(), out = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const o of objs) {
      o.updateMatrixWorld(true); const c = o.position, key = cell ? Math.floor(c.x / cell) + ',' + Math.floor(c.z / cell) + ',' : '', left = [];
      o.traverse((m) => {
        if (!m.isMesh) return; const mt = m.material; if (Array.isArray(mt) || mt.map || mt.transparent) { left.push(m); return; }
        const k = key + (mt.isMeshBasicMaterial ? 'b' : 'l'), b = B.get(k) || { basic: !!mt.isMeshBasicMaterial, p: [], n: [], c: [], i: [] }; B.set(k, b);
        const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, at = b.p.length / 3; nm.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(mt.color.r, mt.color.g, mt.color.b); }
        if (g.index) for (const i of g.index.array) b.i.push(at + i); else for (let i = 0; i < P.count; i++) b.i.push(at + i);
      });
      if (left.length) out.push(o); // 그림이 붙은 모델은 그대로 둬요
    }
    if (out.length) return objs;
    for (const b of B.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); out.push(new THREE.Mesh(g, b.basic ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }))); }
    return out;
  }

  // ---------- 트랙 만들기 ----------
  function ribbon(T, offA, offB, yA, yB, mat, vScale) {
    // 중심선을 따라 띠를 깔아요. off*: 옆으로 얼마나(오른쪽 +), y*: 높이 더하기
    const N = T.N, pos = new Float32Array((N + 1) * 2 * 3), uv = new Float32Array((N + 1) * 2 * 2), idx = [];
    for (let k = 0; k <= N; k++) {
      const s = T.S[k % N];
      const oA = typeof offA === 'function' ? offA(s) : offA, oB = typeof offB === 'function' ? offB(s) : offB;
      const ya = typeof yA === 'function' ? yA(s) : s.y + yA, yb = typeof yB === 'function' ? yB(s) : s.y + yB;
      pos.set([s.x + s.rx * oA, ya, s.z + s.rz * oA, s.x + s.rx * oB, yb, s.z + s.rz * oB], k * 6);
      const v = (k * KM.STEP) / (vScale || 8);
      uv.set([0, v, 1, v], k * 4);
      if (k < N) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    mat.side = THREE.DoubleSide;
    return new THREE.Mesh(geo, mat);
  }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function buildTrack(scene, T) {
    const tn = V.tn, TP = tn && tn.P, half = T.half, th = tn ? { ...T.def.theme, sky: TP.sky[1], fog: TP.fog, ground: { palm: '#ffdc96', cloud: '#ffe3ee' }[T.def.theme.deco] || TP.grass[0], road: TP.road } : T.def.theme;
    scene.background = new THREE.Color(th.sky);
    scene.fog = new THREE.Fog(th.fog, 120, th.night ? 380 : 560);
    scene.add(new THREE.HemisphereLight(th.night ? 0xa3b0ff : 0xffffff, th.night ? 0x3a4a66 : 0x667755, th.night ? 3 : 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, th.night ? 0.6 : 1.6); sun.position.set(80, 160, 40); scene.add(sun);
    if (tn) { // 만화 모드: 붓으로 칠한 하늘 + 진짜 그림자
      const d = new THREE.Vector3(-0.55, 0.62, 0.5).normalize(), k = V.sky = tn.sky(V.renderer, V.low ? 340 : 1200); scene.add(k.dome); tn.light(d, 0xffffff, sun.intensity); sun.position.copy(d).multiplyScalar(120); V.sun = { sun, d }; scene.add(sun.target);
      if (!V.low) { sun.castShadow = true; sun.shadow.mapSize.setScalar(isTouch() ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 320 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.05; }
    }
    // 바닥
    const gt = groundTex(th); gt.repeat.set(120, 120);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000, 60, 60), tn ? tn.ground(new THREE.MeshLambertMaterial({ color: th.ground, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 200 })) : new THREE.MeshLambertMaterial({ map: gt, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 200 })); ground.userData.noCast = 1;
    // 바닥이 도로를 덮어 버리던 문제: 큰 판을 잘게 나누고, 조금 낮추고, 늘 도로보다 뒤에 있는 것으로 쳐요
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.12; scene.add(ground);
    // 길·연석·벽
    const bt = V.boat, rt = bt ? null : tn ? tn.road(rng(7), { half, W: half, len: 40 }) : roadTex(th);
    scene.add(ribbon(T, -half, half, 0.03, 0.03, bt ? bt.mat : new THREE.MeshLambertMaterial({ map: rt }), tn ? 40 : 10));
    const curb = new THREE.MeshLambertMaterial({ map: stripeTex('#ffffff', th.wall2) });
    if (bt) { bt.floats(T, half); const bk = new THREE.MeshLambertMaterial({ color: new THREE.Color(th.ground2 || th.ground).lerp(new THREE.Color(0xffffff), 0.25), side: THREE.DoubleSide }); scene.add(ribbon(T, -half - 1, -half - 0.05, 0.42, 0, bk, 4)); scene.add(ribbon(T, half + 0.05, half + 1, 0, 0.42, bk, 4)); }
    else { scene.add(ribbon(T, -half - 0.9, -half, 0.08, 0.05, curb, 4)); scene.add(ribbon(T, half, half + 0.9, 0.05, 0.08, curb, 4)); }
    const wallM = new THREE.MeshLambertMaterial({ map: stripeTex(th.wall, th.wall2), side: THREE.DoubleSide });
    scene.add(ribbon(T, -half - 1, -half - 1, 0, bt ? 0.42 : 1.15, wallM, 6));
    scene.add(ribbon(T, half + 1, half + 1, bt ? 0.42 : 1.15, 0, wallM, 6));
    // 공중 도로면 아래를 막아요
    if (T.def.bank) {
      // 언덕길: 길 양옆을 땅까지 비스듬히 덮어요
      const bm = new THREE.MeshLambertMaterial({ color: th.ground2 });
      scene.add(ribbon(T, (s) => -half - 1 - s.y * 1.8, -half - 1, () => -0.02, 0, bm, 6));
      scene.add(ribbon(T, half + 1, (s) => half + 1 + s.y * 1.8, 0, () => -0.02, bm, 6));
    } else if (T.S.some((s) => s.y > 1)) {
      const sk = new THREE.MeshLambertMaterial({ color: th.night ? 0x2a3350 : 0xd9d4f0, side: THREE.DoubleSide });
      // 아래로 다른 길이 지나가는 곳은 옆면을 땅까지 내리지 않아요 (아래 길을 벽처럼 막아 보였어요)
      const open = T.S.map((s, i) => s.y > 5 && T.S.some((o, j) => Math.abs(KM.wrap(j - i, T.N)) > 20 && s.y - o.y > 4 && Math.hypot(o.x - s.x, o.z - s.z) < T.def.w * 1.6 + 4));
      T.S.forEach((s, i) => { s.under = open[i]; });
      const low = (s) => (s.under ? s.y - 0.9 : 0);
      scene.add(ribbon(T, -half - 1, -half - 1, low, 0.02, sk, 6));
      scene.add(ribbon(T, half + 1, half + 1, 0.02, low, sk, 6));
      const bottom = ribbon(T, half + 1, -half - 1, -0.3, -0.3, sk, 6); scene.add(bottom);
      const pil = new THREE.MeshLambertMaterial({ color: th.night ? 0x3a4466 : 0xc8c2e8 });
      for (let i = 0; i < T.N; i += 12) { const s = T.S[i]; if (s.y < 3 || s.under) continue; const hh = s.y - 0.6; const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, hh, 8), pil); m.position.set(s.x, hh / 2, s.z); scene.add(m); }
    }
    // 출발선과 아치
    const s0 = T.S[0];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(T.def.w, 2.2), new THREE.MeshBasicMaterial({ map: checkerTex() }));
    line.rotation.x = -Math.PI / 2; line.rotation.z = -s0.yaw; line.position.set(s0.x, s0.y + 0.06, s0.z); scene.add(line);
    const archM = new THREE.MeshLambertMaterial({ color: 0x5b5bd6 });
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 1), archM); p.position.set(s0.x + s0.rx * sd * (half + 1.6), s0.y + 4, s0.z + s0.rz * sd * (half + 1.6)); scene.add(p); }
    const banTex = new THREE.MeshBasicMaterial({ map: canvasTex(512, 64, (c, w, hh) => { c.fillStyle = '#5b5bd6'; c.fillRect(0, 0, w, hh); c.fillStyle = '#fff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DTALK RACER', w / 2, hh / 2 + 2); }) });
    const ban = new THREE.Mesh(new THREE.BoxGeometry(T.def.w + 4.2, 1.8, 0.6), [archM, archM, archM, archM, banTex, banTex]);
    ban.position.set(s0.x, s0.y + 7.6, s0.z); ban.rotation.y = s0.yaw; scene.add(ban);
    // 장식
    const R = rng(T.N * 31 + T.def.w);
    const decoMats = {
      trunk: new THREE.MeshLambertMaterial({ color: 0x8a5a3c }), leaf: new THREE.MeshLambertMaterial({ color: 0x2f9e5a }), leaf2: new THREE.MeshLambertMaterial({ color: 0x4cc27a }),
      pole: new THREE.MeshLambertMaterial({ color: 0x555b70 }), bulb: new THREE.MeshBasicMaterial({ color: 0xfff2a8 }),
      cloud: new THREE.MeshLambertMaterial({ color: 0xffffff }), win: new THREE.MeshBasicMaterial({ color: 0xffe08a }), bld: new THREE.MeshLambertMaterial({ color: 0x46507a }),
      palm: new THREE.MeshLambertMaterial({ color: 0x2fae5a }), pine: new THREE.MeshLambertMaterial({ color: 0x2c6e4f }), snow: new THREE.MeshLambertMaterial({ color: 0xffffff }),
      cactus: new THREE.MeshLambertMaterial({ color: 0x4f9a4a }), rock: new THREE.MeshLambertMaterial({ color: 0xb8743f }),
      ...(tn ? { leaf: new THREE.MeshLambertMaterial({ color: TP.leaf[0] }), leaf2: new THREE.MeshLambertMaterial({ color: TP.leaf[1] }), palm: new THREE.MeshLambertMaterial({ color: TP.leaf[1] }), pine: new THREE.MeshLambertMaterial({ color: TP.leaf[0] }), rock: new THREE.MeshLambertMaterial({ color: TP.rock }), bld: new THREE.MeshLambertMaterial({ color: TP.hill[1] }), trunk: new THREE.MeshLambertMaterial({ color: 0x8a5a4c }) } : {}),
      neon: [0xff4fd8, 0x33e1ff, 0xffe14f, 0x7cff6b].map((c) => new THREE.MeshBasicMaterial({ color: c })), dark: new THREE.MeshLambertMaterial({ color: 0x1d2140 })
    };
    const still = [];
    const far = (x, z, m) => { const n = KM.nearest(T, x, z); return n.d > half + m; };
    for (let i = 0; i < T.N; i += 7) {
      const s = T.S[i];
      for (const sd of [-1, 1]) {
        if (R() < 0.35) continue;
        const off = sd * (half + 4 + R() * 12), x = s.x + s.rx * off, z = s.z + s.rz * off;
        if (!far(x, z, { cloud: 9, cactus: 6, palm: 4.5 }[th.deco] || 4)) continue;
        still.push(deco(th.deco, x, z, R, decoMats, s));
      }
    }
    for (let i = 0; i < 90; i++) {
      const a = R() * Math.PI * 2, r = 60 + R() * 380, c = T.S[Math.floor(R() * T.N)];
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      const bld = th.deco === 'neon' || (th.night && R() < 0.5);
      if (!far(x, z, bld ? 24 : 16)) continue; // 건물 모서리가 길 안으로 들어오지 않게
      const o = bld ? building(x, z, R, decoMats, th.deco === 'neon') : deco(th.deco, x, z, R, decoMats, null, 1.6);
      still.push(o);
    }
    for (const o of bake(still, 160)) scene.add(o);
  }
  // ---------- 맵 장치 (가속 패드 · 점프 패드 · 하이퍼루프) ----------
  // 트랙 위에 휘어진 판을 붙여요. f(앞뒤 0~1, 옆 0~1) → [옆 거리, 높이]
  function patch(T, i0, n, nx, f, mat, sub = 1) {
    const nz = n * sub, pos = [], uv = [], idx = [];
    for (let a = 0; a <= nz; a++) for (let b = 0; b <= nx; b++) { const [lat, y] = f(a / nz, b / nx), p = KM.at(T, i0 + a / sub, lat); pos.push(p.x, p.y + y, p.z); uv.push(b / nx, a / sub); }
    for (let a = 0; a < nz; a++) for (let b = 0; b < nx; b++) { const k = a * (nx + 1) + b; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
  function buildGimmicks(scene, T) {
    const arrows = (bg, fg, lw = 20, edge) => canvasTex(128, 128, (c, w, hh) => { c.fillStyle = bg; c.fillRect(0, 0, w, hh); if (edge) { c.fillStyle = edge; c.fillRect(0, 0, 5, hh); c.fillRect(w - 5, 0, 5, hh); } c.strokeStyle = fg; c.lineWidth = lw; c.lineJoin = 'round'; for (const y of [18, 82]) { c.beginPath(); c.moveTo(20, y + 34); c.lineTo(64, y); c.lineTo(108, y + 34); c.stroke(); } }, true);
    const anim = V.gim = { tex: [], rings: [] };
    const bt = arrows('#0b7bd6', '#d9fbff'), jt = arrows('#2b2f45', '#ff9a1f', 11, '#ff9a1f'); // 점프 패드 바닥은 어둡게: 휴대폰 세로 화면에서 위를 지나면 화면 반이 바닥색이 돼요
    anim.tex.push(bt, jt);
    const bm = new THREE.MeshBasicMaterial({ map: bt, side: THREE.DoubleSide }), jm = new THREE.MeshBasicMaterial({ map: jt, side: THREE.DoubleSide }), sideM = new THREE.MeshLambertMaterial({ color: 0x3a3f5c, side: THREE.DoubleSide });
    for (const q of T.pads) {
      const x = (u) => q.lat - q.w / 2 + u * q.w;
      if (q.t === 'boost') { scene.add(patch(T, q.i, q.n, 1, (a, u) => [x(u), 0.1], bm)); continue; }
      const H = 0.8; // 점프대: 앞이 낮고 끝이 높은 경사
      scene.add(patch(T, q.i, q.n, 1, (a, u) => [x(u), 0.08 + a * H], jm));
      for (const u0 of [0, 1]) scene.add(patch(T, q.i, q.n, 1, (a, u) => [x(u0), 0.02 + u * (0.06 + a * H)], sideM));
      const e = KM.at(T, q.i + q.n, q.lat), back = new THREE.Mesh(new THREE.PlaneGeometry(q.w, H + 0.06), sideM); back.position.set(e.x, e.y + H / 2 + 0.03, e.z); back.rotation.y = e.yaw; scene.add(back);
    }
    const L = T.loop; if (!L) return;
    const R = T.tubeR, th0 = Math.asin((T.half + 1.4) / R), ease = (a) => { const d = a * L.n, e = clamp(Math.min(d / 8, (L.n - d) / 8), 0, 1); return e * e * (3 - 2 * e); };
    // 바닥: 둥글게 올라가는 길
    const ft = canvasTex(256, 128, (c, w, hh) => { c.fillStyle = '#1b1f4a'; c.fillRect(0, 0, w, hh); c.fillStyle = '#2a3070'; for (let k = 0; k < 8; k++) c.fillRect(k * 32, 0, 2, hh); c.fillStyle = '#3ff0ff'; c.fillRect(8, 0, 6, hh); c.fillRect(w - 14, 0, 6, hh); c.strokeStyle = '#ff5fd2'; c.lineWidth = 9; c.beginPath(); c.moveTo(w / 2 - 34, 84); c.lineTo(w / 2, 44); c.lineTo(w / 2 + 34, 84); c.stroke(); }, true);
    ft.repeat.set(1, 0.25); anim.tex.push(ft);
    scene.add(patch(T, L.i, L.n, 20, (a, u) => { const t = (u * 2 - 1) * th0; return [Math.sin(t) * R, 0.07 + (R - Math.cos(t) * R) * ease(a)]; }, new THREE.MeshBasicMaterial({ map: ft, side: THREE.DoubleSide })));
    // 유리 관
    scene.add(patch(T, L.i + 4, L.n - 8, 20, (a, u) => { const t = th0 + u * (Math.PI * 2 - th0 * 2); return [Math.sin(t) * R, R - Math.cos(t) * R]; }, new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })));
    // 빛나는 고리들. 가운데가 높은 문 모양이라 바닥은 안 가려요
    const rg = new THREE.TorusGeometry(R + 0.1, 0.22, 6, 40, Math.PI * 2 - th0 * 2), big = new THREE.TorusGeometry(R + 0.5, 0.75, 8, 44, Math.PI * 2 - th0 * 2);
    for (let k = 4; k <= L.n - 4; k += 4) {
      const p = KM.at(T, L.i + k, 0), door = k === 4 || k + 4 > L.n - 4, m = new THREE.Mesh(door ? big : rg, new THREE.MeshBasicMaterial({ color: 0x3ff0ff }));
      m.rotation.order = 'YXZ'; m.rotation.set(0, p.yaw, -Math.PI / 2 + th0); m.position.set(p.x, p.y + R, p.z); scene.add(m); anim.rings.push(m);
    }
    const p = KM.at(T, L.i + 3.4, 0), sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(512, 88, (c, w, hh) => { c.fillStyle = '#14173a'; c.fillRect(0, 0, w, hh); c.strokeStyle = '#ff5fd2'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, hh - 8); c.fillStyle = '#7ff6ff'; c.font = 'bold 50px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HYPER LOOP', w / 2, hh / 2 + 3); }) }));
    sign.position.set(p.x, p.y + R * 2 + 2.6, p.z); sign.rotation.y = p.yaw + Math.PI; scene.add(sign);
  }
  function deco(kind, x, z, R, M, s, big) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const sc = (big || 1) * (0.8 + R() * 0.6);
    if (V.tn && (kind === 'tree' || kind === 'pine' || (kind === 'cloud' && !big))) { // 만화 모드: 나뭇잎을 둥근 덩어리로
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.6, 7), M.trunk), pine = kind === 'pine'; tr.position.y = 1.2; g.add(tr);
      const G = V.treeG || (V.treeG = [V.tn.lumps([[0, 4.7, 0, 1.75], [1.4, 3.7, 0.4, 1.35], [-1.3, 3.9, 0.6, 1.4], [0.2, 3.6, -1.4, 1.3], [-0.6, 3.2, -0.5, 1.2]], { seg: 1 }), V.tn.lumps([[0, 3.9, 0, 1.5], [1.7, 4.6, -0.3, 1.2], [-1.5, 4.9, 0.3, 1.25], [0.2, 5.5, 0.2, 1.4]], { seg: 1, flat: 0.62 }), V.tn.pine(1.2, 7.2, 2.3, 4)]);
      g.add(new THREE.Mesh(G[pine ? 2 : R() < 0.6 ? 0 : 1], pine ? M.pine : R() < 0.5 ? M.leaf : M.leaf2)); g.rotation.y = R() * 6.3; g.scale.setScalar(sc); return g;
    }
    if (kind === 'tree') {
      const md = model('tree');
      if (md) { md.scale.multiplyScalar(sc); g.add(md); return g; }
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.2, 6), M.trunk); tr.position.y = 1.1; g.add(tr);
      const lf = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), R() < 0.5 ? M.leaf : M.leaf2); lf.position.y = 3.6; g.add(lf);
      g.scale.setScalar(sc);
    } else if (kind === 'lamp') {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 6, 6), M.pole); p.position.y = 3; g.add(p);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), M.bulb); b.position.y = 6.2; g.add(b);
      if (!big) { const tr = new THREE.Mesh(new THREE.ConeGeometry(1.6, 4.5, 6), M.leaf); tr.position.set(1.8, 2.2, 0.8); tr.material = new THREE.MeshLambertMaterial({ color: 0x1f5a4a }); g.add(tr); }
    } else if (kind === 'palm') {
      const lean = (R() - 0.5) * 0.4;
      for (let k = 0; k < 5; k++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.3, 6), M.trunk); seg.position.set(lean * k * 1.2, 0.65 + k * 1.25, 0); seg.rotation.z = -lean; g.add(seg); }
      if (V.tn) { const lf = new THREE.Mesh(V.palmG || (V.palmG = V.tn.palm()), M.palm); lf.position.set(lean * 6, 6.4, 0); lf.rotation.y = R() * 6.3; g.add(lf); }
      else for (let k = 0; k < 6; k++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.4, 4), M.palm); const a = (k / 6) * Math.PI * 2; lf.position.set(lean * 6 + Math.cos(a) * 1.3, 6.3, Math.sin(a) * 1.3); lf.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(lf); }
      g.scale.setScalar(sc);
    } else if (kind === 'pine') {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.6, 6), M.trunk); tr.position.y = 0.8; g.add(tr);
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(2.3 - k * 0.6, 2.4, 7), M.pine); c.position.y = 2.2 + k * 1.5; g.add(c);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.0 - k * 0.25, 0.9, 7), M.snow); cap.position.y = 3.05 + k * 1.5; g.add(cap);
      }
      g.scale.setScalar(sc);
    } else if (kind === 'cactus') {
      if (R() < 0.35) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6 + R() * 2.2, 0), M.rock); r.position.y = 0.8; r.scale.y = 0.6 + R() * 0.6; g.add(r); }
      else {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 4.2, 8), M.cactus); b.position.y = 2.1; g.add(b);
        for (const sd of [-1, 1]) { if (R() < 0.3) continue; const h1 = 1.4 + R(); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 8), M.cactus); arm.rotation.z = Math.PI / 2; arm.position.set(sd * 0.95, h1, 0); g.add(arm); const up = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.5, 8), M.cactus); up.position.set(sd * 1.5, h1 + 0.6, 0); g.add(up); }
      }
      g.scale.setScalar(sc);
    } else if (kind === 'neon') {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 6), M.pole); p.position.y = 2.5; g.add(p);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 0.2), M.neon[Math.floor(R() * 4)]); sign.position.y = 5.2; sign.rotation.y = R() * Math.PI; g.add(sign);
    } else {
      // 구름 덩어리
      for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + R() * 1.6, 1), M.cloud); c.position.set((R() - 0.5) * 5, 0.8 + R() * 1.5, (R() - 0.5) * 5); g.add(c); }
      g.scale.setScalar(sc);
      if (big) g.position.y = R() * 30;
    }
    return g;
  }
  function building(x, z, R, M, neon) {
    const g = new THREE.Group(), w = 10 + R() * 16, hh = (neon ? 20 : 10) + R() * (neon ? 50 : 26), d2 = 10 + R() * 14;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d2), neon ? M.dark : M.bld); b.position.y = hh / 2; g.add(b);
    for (let k = 0; k < 10; k++) { const wn = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), M.win); wn.position.set((R() - 0.5) * (w - 3), 2 + R() * (hh - 4), d2 / 2 + 0.05); g.add(wn); }
    if (neon) for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.5, d2 + 0.2), M.neon[Math.floor(R() * 4)]); st.position.y = hh * (0.3 + k * 0.3); g.add(st); }
    g.position.set(x, 0, z); g.rotation.y = R() * Math.PI;
    return g;
  }

  // ---------- 카트 ----------
  // lite: 가벼운 기기에서 다른 사람 카트는 조각이 적은 모델로 그려요 (모양은 같아요)
  // stage: 로비·카트 센터처럼 반사가 있는 전시 화면. own: 내가 타는 카트
  function kartMesh(color, lookRaw, lite, { stage = false, own = false } = {}) {
    const look = KM.lookOf(lookRaw), kd = KM.kartOf(look.kart);
    const paintIt = KM.shopItem(look.paint), wheelIt = KM.shopItem(look.wheel), stickIt = KM.shopItem(look.sticker), flameIt = KM.shopItem(look.flame);
    const tint = paintIt ? paintIt.v : kd.tint, glowOn = paintIt ? !!paintIt.glow : !!kd.glow;
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const col = new THREE.Color(color);
    const paint = new THREE.MeshLambertMaterial({ color: col }), dark = new THREE.MeshLambertMaterial({ color: 0x23252f }), metal = new THREE.MeshLambertMaterial({ color: 0xc9ccd6 });
    const wheels = [];
    const sp = KS && KS.has(kd.id) ? KS.make(kd.id, { tint, glow: glowOn && !!paintIt, rim: wheelIt ? wheelIt.v : null, stage }) : null;
    const md = !sp && ((lite && model('kart_lite')) || model('kart'));
    if (md && lite) md.traverse((o) => { if (o.isMesh) o.material = liteMat(o.material); });
    if (sp) {
      body.add(sp.mesh, ...sp.wheels); wheels.push(...sp.wheels);
      const glow = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.8, 30), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.05; body.add(glow);
    } else if (md) {
      body.add(md);
      // 카트마다 몸체 색과 빛을 다르게 (같은 모델을 같이 쓰니까 재질은 복사해서 바꿔요)
      if (tint != null) md.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone();
        o.material.color = new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.3);
        if (glowOn && o.material.emissive) { o.material.emissive = new THREE.Color(tint); o.material.emissiveIntensity = 0.35; }
      });
      const glow = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.08; body.add(glow);
    } else {
      const shell = tint != null ? new THREE.MeshLambertMaterial({ color: tint, emissive: glowOn ? tint : 0x000000, emissiveIntensity: 0.3 }) : paint;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.32, 2.6), shell); base.position.y = 0.42; body.add(base);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.9), shell); nose.position.set(0, 0.5, 1.45); nose.rotation.x = 0.25; body.add(nose);
      const bump = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.3), dark); bump.position.set(0, 0.36, 1.9); body.add(bump);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.35), dark); seat.position.set(0, 0.85, -0.75); body.add(seat);
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), shell); spoiler.position.set(0, 0.92, -1.3); body.add(spoiler);
      for (const sx of [-0.7, 0.7]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.1), dark); st.position.set(sx, 0.75, -1.3); body.add(st); }
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 12), dark); wheel.position.set(0, 0.95, 0.35); wheel.rotation.x = -0.9; body.add(wheel);
      for (const [wx, wz] of [[-0.95, 0.95], [0.95, 0.95], [-0.95, -0.9], [0.95, -0.9]]) {
        const w = new THREE.Group(); w.position.set(wx, 0.38, wz);
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.36, 12), dark); t.rotation.z = Math.PI / 2; w.add(t);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.38, 8), wheelIt ? wheelMat(wheelIt) : metal); hub.rotation.z = Math.PI / 2; w.add(hub);
        body.add(w); wheels.push(w);
      }
      for (const ex of [-0.35, 0.35]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.4, 8), metal); p.rotation.x = Math.PI / 2; p.position.set(ex, 0.5, -1.4); body.add(p); }
    }
    // 휠 커버 (모델 카트는 바퀴가 몸체와 한 덩어리라 바깥쪽에 덮개를 붙여요)
    if (md && wheelIt) {
      const wm = wheelMat(wheelIt);
      for (const [wx, wz] of [[-1.2, 0.8], [1.2, 0.8], [-1.2, -0.74], [1.2, -0.74]]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.06, 16), wm); cap.rotation.z = Math.PI / 2; cap.position.set(wx, 0.38, wz); body.add(cap);
        const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8), new THREE.MeshLambertMaterial({ color: 0x23252f })); dot.rotation.z = Math.PI / 2; dot.position.set(wx * 1.02, 0.38, wz); body.add(dot);
      }
    }
    // 스티커: 카트 뒤쪽(내 화면에서 보이는 쪽)과 앞쪽에 붙여요
    if (stickIt) {
      const tex = canvasTex(128, 128, (c, w, hh) => { c.font = '96px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(stickIt.v, w / 2, hh / 2 + 6); });
      const sm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      if (sp) { // 뽑기 카트는 모양이 제각각이라 뒤쪽 깃발에 붙여요
        const card = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.03), new THREE.MeshLambertMaterial({ color: 0xffffff })), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.3, 6), metal); pole.position.set(-0.92, 1.25, -1.25); card.position.set(-0.6, 1.62, -1.25); body.add(pole, card);
        for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), sm); p.position.set(-0.6, 1.62, -1.25 + s * 0.025); p.rotation.y = s > 0 ? 0 : Math.PI; body.add(p); }
      } else {
      const back = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), sm); back.position.set(0, md ? 0.95 : 0.98, md ? -1.12 : -1.57); back.rotation.y = Math.PI; body.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), sm); top.position.set(0, md ? 0.82 : 0.66, md ? 1.0 : 1.3); top.rotation.x = -Math.PI / 2 + 0.3; body.add(top);
      }
    }
    // 운전하는 디톡 마스코트
    const drv = new THREE.Group(); drv.position.set(0, sp ? 1.42 : 1.3, sp ? -0.12 : md ? 0.48 : -0.3); body.add(drv);
    if (md || sp) drv.scale.setScalar(0.86); // 모델 속 운전자의 헬멧 자리에 마스코트 머리를 씌워요
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), paint); head.scale.y = 0.92; drv.add(head);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), black = new THREE.MeshBasicMaterial({ color: 0x1b1d2a }), pinkM = new THREE.MeshBasicMaterial({ color: 0xff9db8 });
    for (const sx of sp && sp.helm ? [] : [-0.2, 0.2]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), white); e.position.set(sx, 0.08, 0.47); drv.add(e);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), black); pu.position.set(sx, 0.08, 0.58); drv.add(pu);
      const ch = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), pinkM); ch.position.set(sx * 1.7, -0.1, 0.43); ch.scale.set(1, 0.6, 0.4); drv.add(ch);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 8), dark); horn.position.set(sx * 1.3, 0.52, 0); horn.rotation.z = -sx * 1.2; drv.add(horn);
    }
    { const keep = [drv.position.clone(), drv.scale.clone()], up = drv.parent; up.remove(drv); drv.position.set(0, 0, 0); drv.scale.setScalar(1); const l = bake([drv]); if (l[0] !== drv) { drv.clear(); drv.add(...l); } drv.position.copy(keep[0]); drv.scale.copy(keep[1]); up.add(drv); }
    if (sp && sp.helm) drv.add(sp.helm);
    // 바닥 그림자
    const sh = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.06; sh.scale.set(0.8, 1.15, 1); g.add(sh);
    // 부스터 불꽃
    const flameM = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const flame = new THREE.Group();
    for (const [ex, ey, ez] of sp ? sp.exh : [[-0.35, 0.5, -1.5], [0.35, 0.5, -1.5]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.4, 8), flameM); f.rotation.x = -Math.PI / 2; f.position.set(ex, ey, ez - 0.7); flame.add(f); }
    flame.visible = false; body.add(flame);
    // 방어막·물방울
    const shield = new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 12), new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.25, depthWrite: false }));
    shield.position.y = 0.9; shield.visible = false; g.add(shield);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(2.0, 18, 12), new THREE.MeshLambertMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.45, depthWrite: false }));
    bubble.position.y = 1; bubble.visible = false; g.add(bubble);
    const km = { g, body, sh, wheels, flame, flameM, shield, bubble, drv, flameC: flameIt ? flameIt.v : kd.flame, look, shape: !!sp };
    if (sp && kd.id === 'dragon') { km.wing = KS.dragonRig(sp.rig, { low: lite || !!(V && V.low), own, lin: !!(V && V.post && !stage) }); body.add(km.wing.g); } // 🐉 부스터를 쓰면 카트가 불의 용으로 감싸여요
    km.petM = petMesh(look.pet); km.flyM = petMesh(look.fly);
    return km;
  }
  const liteM = new Map();
  function liteMat(m) { if (!liteM.has(m)) liteM.set(m, new THREE.MeshLambertMaterial({ map: m.map, color: m.color })); return liteM.get(m); }
  function wheelMat(it) { return new THREE.MeshLambertMaterial({ color: it.v, emissive: it.glow ? it.v : 0x000000, emissiveIntensity: it.glow ? 0.6 : 0 }); }

  // ---------- 펫 · 플라잉펫 (직접 만든 작은 3D 모형) ----------
  function petMesh(id) {
    const it = KM.shopItem(id);
    if (!it || (it.slot !== 'pet' && it.slot !== 'fly')) return null;
    const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
    const M = (c, glow) => new THREE.MeshLambertMaterial({ color: c, emissive: glow ? c : 0x000000, emissiveIntensity: glow ? 0.45 : 0 });
    const Sg = (r) => new THREE.SphereGeometry(r, 14, 10);
    const add = (geo, mat, x, y, z, sc, rot) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sc) m.scale.set(sc[0], sc[1], sc[2]); if (rot) m.rotation.set(rot[0], rot[1], rot[2]); inner.add(m); return m; };
    const blk = new THREE.MeshBasicMaterial({ color: 0x1b1d2a }), wht = new THREE.MeshBasicMaterial({ color: 0xffffff }), pink = new THREE.MeshBasicMaterial({ color: 0xff9db8 });
    const face = (y, z, sp, r) => { for (const sx of [-sp, sp]) { add(Sg(r || 0.055), blk, sx, y, z); add(Sg(0.05), pink, sx * 1.7, y - 0.09, z - 0.03, [1, 0.6, 0.5]); } };
    const body = M(it.c);
    if (id === 'puppy') {
      const ear = M(0x8a5a33);
      add(Sg(0.36), body, 0, 0.36, -0.05, [1, 0.85, 1.25]);
      add(Sg(0.3), body, 0, 0.74, 0.3);
      for (const sx of [-1, 1]) add(Sg(0.12), ear, sx * 0.26, 0.72, 0.28, [0.6, 1.5, 0.5], [0, 0, sx * 0.3]);
      add(Sg(0.12), wht, 0, 0.66, 0.56, [1.1, 0.8, 0.8]); add(Sg(0.045), blk, 0, 0.7, 0.66);
      face(0.8, 0.55, 0.11);
      add(new THREE.ConeGeometry(0.07, 0.35, 6), body, 0, 0.55, -0.48, null, [-0.9, 0, 0]);
      for (const [lx, lz] of [[-0.18, 0.2], [0.18, 0.2], [-0.18, -0.3], [0.18, -0.3]]) add(Sg(0.09), body, lx, 0.08, lz);
    } else if (id === 'cat') {
      add(Sg(0.33), body, 0, 0.34, -0.05, [0.95, 0.85, 1.25]);
      add(Sg(0.3), body, 0, 0.72, 0.3, [1.05, 0.95, 1]);
      for (const sx of [-1, 1]) { add(new THREE.ConeGeometry(0.1, 0.22, 4), body, sx * 0.16, 1.0, 0.3, null, [0, 0, -sx * 0.25]); add(new THREE.ConeGeometry(0.05, 0.12, 4), pink, sx * 0.16, 0.99, 0.34, null, [0, 0, -sx * 0.25]); }
      face(0.76, 0.57, 0.11);
      add(Sg(0.04), pink, 0, 0.68, 0.6);
      add(new THREE.CylinderGeometry(0.045, 0.035, 0.7, 6), body, 0, 0.55, -0.5, null, [-0.5, 0, 0]);
      for (const [lx, lz] of [[-0.16, 0.2], [0.16, 0.2], [-0.16, -0.28], [0.16, -0.28]]) add(Sg(0.08), wht, lx, 0.07, lz);
    } else if (id === 'hamster') {
      add(Sg(0.42), body, 0, 0.42, 0, [1, 0.92, 1.05]);
      add(Sg(0.3), wht, 0, 0.34, 0.2, [1, 0.9, 0.8]);
      for (const sx of [-1, 1]) add(Sg(0.1), M(0xE59C6A), sx * 0.24, 0.8, 0.05, [1, 1, 0.5]);
      face(0.56, 0.38, 0.13, 0.06);
      add(Sg(0.04), pink, 0, 0.48, 0.42);
    } else if (id === 'dino') {
      const belly = M(0xF4E7B8), spike = M(0xFFD34D);
      add(Sg(0.38), body, 0, 0.42, -0.05, [1, 0.95, 1.3]);
      add(Sg(0.26), belly, 0, 0.36, 0.18, [1, 1, 0.6]);
      add(Sg(0.28), body, 0, 0.85, 0.42, [1, 0.9, 1.15]);
      face(0.92, 0.7, 0.12, 0.06);
      add(new THREE.ConeGeometry(0.16, 0.6, 8), body, 0, 0.36, -0.62, null, [-1.35, 0, 0]);
      for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.07, 0.18, 4), spike, 0, 0.82 - i * 0.07, 0.1 - i * 0.2);
      for (const [lx, lz] of [[-0.2, 0.15], [0.2, 0.15], [-0.2, -0.3], [0.2, -0.3]]) add(Sg(0.1), body, lx, 0.08, lz);
    } else if (id === 'star') {
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.48, a = (i / 10) * Math.PI * 2; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }); geo.translate(0, 0, -0.08);
      add(geo, M(it.c, true), 0, 0, 0);
      face(0.04, 0.14, 0.09, 0.045);
    } else if (id === 'plane') {
      const wing = new THREE.BufferGeometry();
      wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.7, -0.55, 0, -0.5, 0, 0.12, -0.4, 0, 0, 0.7, 0, 0.12, -0.4, 0.55, 0, -0.5, 0, 0, 0.7, 0, -0.18, -0.45, 0, 0.12, -0.4], 3));
      wing.computeVertexNormals();
      add(wing, new THREE.MeshLambertMaterial({ color: it.c, side: THREE.DoubleSide }), 0, 0, 0);
      add(new THREE.BoxGeometry(0.02, 0.1, 0.9), M(0x7FB4FF), 0, -0.04, 0.12);
    } else if (id === 'cloud') {
      const wm = M(it.c);
      for (const [x, y, r] of [[0, 0.05, 0.32], [-0.3, -0.04, 0.24], [0.3, -0.04, 0.24], [-0.14, 0.18, 0.2], [0.16, 0.2, 0.22]]) add(Sg(r), wm, x, y, 0);
      face(0.05, 0.3, 0.1, 0.05);
    } else if (id === 'owl') {
      const dark = M(0xC48A12), beak = M(0xFF8A3D);
      add(Sg(0.34), M(it.c, true), 0, 0, 0, [1, 1.15, 0.95]);
      add(Sg(0.22), M(0xFFF1B8), 0, -0.08, 0.17, [1, 1.1, 0.5]);
      for (const sx of [-1, 1]) {
        add(Sg(0.2), dark, sx * 0.34, -0.02, -0.02, [0.35, 0.9, 0.8], [0, 0, sx * 0.4]);
        add(new THREE.ConeGeometry(0.07, 0.2, 4), dark, sx * 0.2, 0.42, 0.02, null, [0, 0, -sx * 0.35]);
        add(Sg(0.11), wht, sx * 0.13, 0.15, 0.27); add(Sg(0.055), blk, sx * 0.13, 0.15, 0.36);
      }
      add(new THREE.ConeGeometry(0.05, 0.14, 4), beak, 0, 0.03, 0.34, null, [Math.PI / 2, 0, 0]);
    }
    if (KS && (id === 'dragonet' || id === 'orb')) inner.add(KS.pet(id));
    g.scale.setScalar(it.slot === 'fly' ? 0.7 : 0.8);
    g.userData = { slot: it.slot, id, init: false, jump: 0 };
    return g;
  }
  // 펫은 카트 뒤 옆에서 0.2~0.3초 늦게 따라오고, 플라잉펫은 카트 위에서 둥실둥실 떠다녀요
  function petFollow(km, x, y, z, yaw, dt) {
    const t = now() / 1000, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const m of [km.petM, km.flyM]) {
      if (!m) continue;
      const u = m.userData, fly = u.slot === 'fly';
      // 펫은 카트 왼쪽 옆, 플라잉펫은 오른쪽 위 (카메라 시야를 가리지 않게)
      const side = fly ? -1.25 : 1.75, back = fly ? -0.2 : 0.5;
      const tx = x - fx * back - rx * side, tz = z - fz * back - rz * side, ty = y + (fly ? 2.0 : 0.05);
      if (!u.init || Math.hypot(m.position.x - tx, m.position.z - tz) > 30) { m.position.set(tx, ty, tz); m.rotation.y = yaw; u.init = true; }
      const k = 1 - Math.exp(-dt * (fly ? 3.5 : 4.5)), ox = m.position.x, oz = m.position.z;
      m.position.x = lerp(ox, tx, k); m.position.z = lerp(oz, tz, k);
      // 살짝만 늦게 따라와요 (빨리 달려도 최대 1m 정도만 뒤처져요)
      const lagX = m.position.x - tx, lagZ = m.position.z - tz, lag = Math.hypot(lagX, lagZ), maxLag = fly ? 0.7 : 1.0;
      if (lag > maxLag) { m.position.x = tx + (lagX / lag) * maxLag; m.position.z = tz + (lagZ / lag) * maxLag; }
      const mv = Math.hypot(m.position.x - ox, m.position.z - oz) / Math.max(dt, 1e-3);
      u.jump = Math.max(0, u.jump - dt);
      const hop = u.jump > 0 ? Math.sin((u.jump / 0.6) * Math.PI) * 1.2 : 0;
      m.position.y = lerp(m.position.y, ty, 1 - Math.exp(-dt * 8));
      m.children[0].position.y = fly ? Math.sin(t * 2.2 + (u.id === 'owl' ? 1 : 0)) * 0.25 + hop : Math.abs(Math.sin(t * 10)) * 0.14 * clamp(mv / 10, 0, 1) + hop;
      const want = mv > 1 ? Math.atan2(m.position.x - ox, m.position.z - oz) : yaw;
      m.rotation.y += angWrap(want + (fly ? Math.sin(t * 1.3) * 0.35 : 0) - m.rotation.y) * (1 - Math.exp(-dt * 6));
      m.children[0].rotation.y = u.jump > 0 ? (1 - u.jump / 0.6) * Math.PI * 2 : 0;
    }
  }

  // ---------- 소리 (Web Audio로 직접 만들어요) ----------
  function audioInit() {
    if (V.au || muted) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const master = ac.createGain(); master.gain.value = 0.35; master.connect(ac.destination);
      const eng = ac.createGain(); eng.gain.value = 0; eng.connect(master);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(eng);
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = 12;
      const g2 = ac.createGain(); g2.gain.value = 0.35; o1.connect(lp); o2.connect(g2); g2.connect(lp); o1.start(); o2.start();
      const nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), ch = nb.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      const noise = ac.createBufferSource(); noise.buffer = nb; noise.loop = true;
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 6;
      const skid = ac.createGain(); skid.gain.value = 0; noise.connect(bp); bp.connect(skid); skid.connect(master); noise.start();
      V.au = { ac, master, eng, o1, o2, lp, skid, nb };
    } catch { V.au = null; }
  }
  function sfx(kind) {
    const au = V && V.au; if (!au || muted) return;
    const ac = au.ac, t = ac.currentTime, g = ac.createGain(); g.connect(au.master);
    const tone = (f, f2, dur, type, vol) => { const o = ac.createOscillator(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol || 0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); o.start(t); o.stop(t + dur + 0.02); };
    const whoosh = (dur, f, vol) => { const s = ac.createBufferSource(); s.buffer = au.nb; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f, t); bp.frequency.exponentialRampToValueAtTime(f * 3, t + dur); g.gain.setValueAtTime(vol || 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(bp); bp.connect(g); s.start(t); s.stop(t + dur); };
    if (kind === 'beep') tone(520, 0, 0.18, 'square', 0.18);
    else if (kind === 'go') tone(1040, 0, 0.45, 'square', 0.22);
    else if (kind === 'boost') whoosh(0.7, 500, 0.7);
    else if (kind === 'inst') whoosh(0.35, 900, 0.5);
    else if (kind === 'jump') tone(260, 900, 0.35, 'triangle', 0.32);
    else if (kind === 'item') tone(660, 1320, 0.18, 'triangle', 0.3);
    else if (kind === 'wall') tone(120, 50, 0.22, 'sawtooth', 0.35);
    else if (kind === 'hit') tone(300, 60, 0.5, 'sawtooth', 0.35);
    else if (kind === 'lap') tone(880, 1760, 0.3, 'triangle', 0.3);
    else if (kind === 'gauge') tone(990, 1480, 0.2, 'triangle', 0.3);
  }

  // ---------- 화면 열기 ----------
  function view(g, body, first) {
    if (g.status === 'playing' && !g.players.includes(S.me.id)) {
      if (first) fill(body, h('div', { class: 'kt-spec' }, h('div', { class: 'lobby-ic' }, '🏎️'), h('h3', null, '레이스 진행 중'), h('p', null, '지금 달리는 중이에요. 끝나면 결과가 채팅방에 올라와요. 다음 판에 같이 달려요!')));
      return;
    }
    if (g.status === 'done' && (!V || V.id !== g.id)) {
      if (first) fill(body, h('div', { class: 'kt-spec' }, h('div', { class: 'lobby-ic' }, '🏁'), h('h3', null, '레이스 끝!'), h('p', null, g.result || ''),
        h('div', { class: 'g-row' }, h('button', { class: 'btn-sm', onclick: () => again(g) }, '한 판 더 열기'), h('button', { class: 'btn-sm ghost', onclick: () => closeStage(true) }, '채팅으로'))));
      return;
    }
    if (V && V.id === g.id) {
      V.g = g;
      if (!body.contains(V.wrap)) fill(body, V.wrap); // 상태가 바뀌면 바깥 화면이 비워져서 다시 붙여요
      if (g.status === 'done' && !V.results) showResults(null);
      return;
    }
    build(g, body);
  }
  function again(g) { const o = g.opt || {}; closeStage(true); if (g.quick) return wsSend({ type: 'game', convId: g.convId, action: 'quick', kind: 'kart', mode: o.mode }); wsSend({ type: 'game', convId: g.convId, action: 'create', kind: 'kart', mode: o.mode, track: o.track, ranked: o.ranked, team: o.team, boat: o.boat }); }

  function build(g, body) {
    stop();
    scrollTo(0, 0);
    const wrap = h('div', { class: 'kt-wrap' });
    const loadEl = h('div', { class: 'kt-load' }, h('div', { class: 'kt-spin' }), h('b', null, '트랙 준비 중…'), h('i', null, '처음 한 번은 3D 파일을 내려받느라 조금 걸려요'));
    wrap.append(loadEl);
    fill(body, wrap);
    V = { id: g.id, g, wrap, body, st: null, ready: false, keys: {}, others: new Map(), items: [], fx: [], feed: [], boxesHid: [], hz: new Map(), pending: [], sent: 0, last: now() };
    V.kd = (e) => onKey(e, true); V.ku = (e) => onKey(e, false);
    addEventListener('keydown', V.kd); addEventListener('keyup', V.ku);
    V.blur = () => { V.keys = {}; }; addEventListener('blur', V.blur);
    gsend(g, { action: 'sync' });
    const mine = V;
    loadLibs().then(async () => { if (toonOn) mine.TN = await import('/toon.js'); if (V === mine) setup(); }).catch(() => { if (V === mine) fill(loadEl, h('b', null, '3D 화면을 불러오지 못했어요'), h('i', null, '인터넷 연결을 확인하고 다시 열어 주세요')); });
  }

  function setup() {
    const st0 = V.st;
    if (!st0) { V.waitSetup = true; return; }
    if (st0.boat && !V.KB) { const mine = V; import('/kart-boat.js').then((k) => { mine.KB = k; if (V === mine) setup(); }).catch((e) => { console.warn('보트 모드를 불러오지 못했어요:', e.message); if (V === mine) fill(V.wrap, h('div', { class: 'kt-load' }, h('b', null, '3D 화면을 불러오지 못했어요'), h('i', null, '인터넷 연결을 확인하고 다시 열어 주세요'))); }); return; }
    const T = KM.track(st0.track);
    V.T = T;
    let renderer;
    const make = (aa) => { renderer = new THREE.WebGLRenderer({ antialias: aa, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false; };
    try { make(!isTouch()); }
    catch { fill(V.wrap, h('div', { class: 'kt-load' }, h('b', null, '이 기기에서는 3D 화면을 쓸 수 없어요'), h('i', null, '브라우저 설정에서 하드웨어 가속을 켜 주세요'))); return; }
    V.low = (() => { try { const v = localStorage.getItem('kart-low'); return v === null ? DPerf.weak() : v === '1'; } catch { return false; } })();
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, V.low ? 1 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(72, 1, 0.3, 1400);
    V.renderer = renderer; V.scene = scene; V.camera = camera;
    // 폰이 3D 그리기를 꺼 버리면(배경색만 보여요) 잠깐 기다렸다가 새 캔버스로 다시 켜요
    V.heal = (now) => {
      if (!renderer.getContext().isContextLost()) { V.goneT = 0; return false; }
      if (!V.goneT) V.goneT = now; if (now - V.goneT < 700 || now - (V.madeT || -1e9) < 2500 || (V.tries || 0) > 4) return true;
      V.madeT = now; V.tries = (V.tries || 0) + 1; const old = renderer, p = Math.min(1, old.getPixelRatio());
      try { make(false); } catch { renderer = old; return true; }
      renderer.setPixelRatio(p); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.domElement.className = 'kt-cv'; old.domElement.replaceWith(renderer.domElement); old.dispose(); V.renderer = renderer; if (V.sky) V.sky.paint(renderer); V.goneT = 0; V.resize(); return false;
    };
    if (V.TN) { // 만화 모드
      const sh = new Set(); for (const k in MODELS) if (MODELS[k]) MODELS[k].traverse((o) => { for (const m of [].concat(o.material || [])) sh.add(m); });
      V.tn = V.TN.make(THREE, { tree: 'day', lamp: 'night', cloud: 'spring', palm: 'coast', pine: 'snow', cactus: 'canyon', neon: 'city' }[T.def.theme.deco] || 'day', { low: V.low, shared: { has: (m) => sh.has(m) || [...liteM.values()].includes(m) }, aa: !V.low && !isTouch() }); V.post = V.tn.post(); renderer.shadowMap.enabled = !V.low; renderer.shadowMap.type = THREE.PCFSoftShadowMap; V.wrap.classList.add('kt-toon');
    }
    if (V.KB) V.boat = V.KB.make(THREE, V, { theme: T.def.theme, low: V.low, toon: V.tn && V.tn.P, night: !!T.def.theme.night });
    buildTrack(scene, T); buildGimmicks(scene, T); if (V.tn) { V.tn.watch(scene, !V.low); V.puffs = V.tn.puffs(scene); }
    if (V.low) { camera.far = scene.fog.far + 20; camera.updateProjectionMatrix(); } // 안개에 가려 안 보이는 곳은 안 그려요
    // 아이템 상자
    V.boxMeshes = [];
    if (st0.mode === 'item') {
      const mat = new THREE.MeshLambertMaterial({ map: boxTex(), transparent: true, opacity: 0.92 });
      for (const b of T.boxes) {
        const m = model('itembox') || new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), mat);
        m.position.set(b.x, b.y + 1.3, b.z); scene.add(m); V.boxMeshes.push(m);
      }
    }
    // 스키드 자국
    V.skidN = 500; V.skidI = 0;
    V.skid = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 0.7), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.35, depthWrite: false }), V.skidN);
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < V.skidN; i++) V.skid.setMatrixAt(i, hide);
    V.skid.frustumCulled = false; scene.add(V.skid);
    // 불꽃 입자
    V.sparkGeo = new THREE.BufferGeometry(); V.sparkN = 160; V.sparkPos = new Float32Array(V.sparkN * 3); V.sparkVel = new Float32Array(V.sparkN * 3); V.sparkLife = new Float32Array(V.sparkN); V.sparkI = 0;
    V.sparkGeo.setAttribute('position', new THREE.BufferAttribute(V.sparkPos, 3));
    V.sparkMat = new THREE.PointsMaterial({ color: 0xffd34d, size: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, alphaMap: canvasTex(32, 32, (c) => { const gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); }) });
    const pts = new THREE.Points(V.sparkGeo, V.sparkMat); pts.frustumCulled = false; scene.add(pts);

    // 카트들
    for (const p of st0.players) addKart(p);
    for (const hz of st0.hz) addHz(hz);
    // 내 카트 물리 상태
    const mp = st0.players.find((p) => p.uid === S.me.id);
    V.me = { x: mp.x, y: mp.y, z: mp.z, yaw: mp.yaw, vx: 0, vz: 0, idx: KM.nearest(T, mp.x, mp.z).i, dist: mp.dist, gauge: 0, boostT: 0, instT: 0, drift: 0, driftT: 0, relAt: -1, endAt: -9, instUsed: true, stun: null, shrinkT: 0, inkT: 0, shieldT: 0, wrongT: 0, resetT: 0, lapShown: 1, fin: !!mp.fin, steerV: 0, camYaw: mp.yaw, shake: 0, upAt: -1e9, startBoost: false, spinVis: 0, gy: mp.y, h: 0, vy: 0, air: false, padT: 0, startT: 0, instCombo: 0, instLast: -1e9, shortEnd: -1e9, combo: false, catchF: 0 };
    V.items = st0.mode === 'item' ? (st0.items || []) : [];
    hud();
    V.ready = true;
    V.wrap.querySelector('.kt-load')?.remove();
    V.wrap.prepend(renderer.domElement);
    renderer.domElement.className = 'kt-cv';
    V.resize = () => { const r = V.wrap.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); fitPad(); };
    V.ro = new ResizeObserver(V.resize); V.ro.observe(V.wrap); V.resize();
    V.wrap.classList.toggle('kt-low', !!V.low);
    // 부스터 불꽃·방어막·미사일처럼 나중에 나오는 것도 카운트다운 전에 그래픽 장치에 미리 올려요 (처음 나올 때 뚝 끊기던 것)
    try {
      const hid = [], tmp = ['banana', 'water', 'missile'].map((k) => { const m = hzMesh(k); m.position.set(V.me.x, V.me.y, V.me.z); scene.add(m); return m; }), off = [V.mine, ...[...V.others.values()].map((o) => o.km)].filter((k) => k && k.wing).map((k) => k.wing.warm(scene)); scene.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } });
      camera.position.set(V.me.x - Math.sin(V.me.yaw) * 9, V.me.y + 4, V.me.z - Math.cos(V.me.yaw) * 9); camera.lookAt(V.me.x, V.me.y, V.me.z); scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.map && m.map.image) renderer.initTexture(m.map); });
      if (V.post) V.post.render(renderer, scene, camera); else { renderer.compile(scene, camera); renderer.render(scene, camera); } for (const o of hid) o.visible = false; for (const m of tmp) scene.remove(m); for (const f of off) f();
    } catch (e) { console.warn('미리 준비하지 못했어요:', e.message); }
    V.introAt = now();
    V.loop = (t) => { if (!V || !V.ready) return; frame(t); V.raf = requestAnimationFrame(V.loop); };
    V.raf = requestAnimationFrame(V.loop);
    if (V.st.results) showResults(V.st.results);
  }

  function colorOf(k) { return KM.COLORS[k % KM.COLORS.length].c; }
  // AI 레이서 이름은 서버가 정해 줘요 (번호가 0보다 작아요)
  const nm = (uid) => { if (uid >= 0) return nick(uid); const p = V && V.st && V.st.players.find((q) => q.uid === uid); return p && p.bot ? p.bot.name : 'AI'; };
  const teamOf = (uid) => { const p = V && V.st && V.st.team ? V.st.players.find((q) => q.uid === uid) : null; return p ? p.team : null; };
  const colOf = (uid, k) => { const t = teamOf(uid); return t == null ? colorOf(k) : KM.TEAMS[t].c; }; // 팀전에서는 팀 색
  function addKart(p) {
    const addPets = (km) => { if (km.petM) V.scene.add(km.petM); if (km.flyM) V.scene.add(km.flyM); };
    if (p.uid === S.me.id) { const km = kartMesh(colOf(p.uid, p.k), p.look || p.kart, false, { own: true }); if (V.boat) V.boat.dress(km, colOf(p.uid, p.k)); V.scene.add(km.g); addPets(km); V.mine = km; V.mine.k = p.k; PH = makePH(km.look); return; }
    if (V.others.has(p.uid)) return;
    const km = kartMesh(colOf(p.uid, p.k), p.look || p.kart, V.low); addPets(km); if (V.boat) V.boat.dress(km, colOf(p.uid, p.k));
    const lab = labelSprite(nm(p.uid), colOf(p.uid, p.k)); lab.position.y = 2.6; km.g.add(lab);
    V.scene.add(km.g);
    V.others.set(p.uid, { km, k: p.k, kart: p.kart, buf: [{ t: -1e9, x: p.x, y: p.y, z: p.z, yaw: p.yaw, spd: 0, f: 0 }], rank: p.rank, dist: p.dist, fin: p.fin, left: p.left, stun: null, shieldT: 0, shrinkT: 0 });
  }
  function addHz(hz) {
    if (!V.scene || V.hz.has(hz.id)) return;
    const m = hzMesh(hz.t);
    { const n = KM.nearest(V.T, hz.x, hz.z), tu = KM.tube(V.T, n.i, n.lat); if (tu) { hz = { ...hz, y: hz.y + tu.h }; m.rotation.z = tu.roll; } }
    m.position.set(hz.x, hz.y, hz.z);
    V.scene.add(m);
    V.hz.set(hz.id, { ...hz, m, sent: false });
  }
  // 바나나·물웅덩이·미사일 모양은 한 번만 만들고 베껴 써요. 나올 때마다 새로 만들면 그 순간 화면이 멈칫해요
  function hzMesh(t) { const K = V.kit || (V.kit = {}); if (!K[t]) K[t] = t === 'missile' ? missileMesh() : makeHz(t); const m = K[t].clone(true); if (t === 'water') m.userData.bob = m.children[1]; return m; }
  const missileMesh = () => model('missile') || (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 8), new THREE.MeshLambertMaterial({ color: 0xe5484d })); b.rotation.x = Math.PI / 2; g.add(b); const n = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 8), new THREE.MeshLambertMaterial({ color: 0xffffff })); n.rotation.x = Math.PI / 2; n.position.z = 0.8; g.add(n); return g; })();
  function makeHz(t) {
    let m;
    if (t === 'banana') {
      m = model('banana');
      if (!m) {
        m = new THREE.Group();
        const peel = new THREE.MeshLambertMaterial({ color: 0xffd84d });
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.18, 8, 14, Math.PI * 1.2), peel); arc.rotation.x = -Math.PI / 2; arc.position.y = 0.2; m.add(arc);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), new THREE.MeshLambertMaterial({ color: 0x5a3b1c })); tip.position.set(0.5, 0.2, 0); m.add(tip);
      }
    } else {
      m = new THREE.Group();
      const pud = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.45, depthWrite: false }));
      pud.rotation.x = -Math.PI / 2; pud.position.y = 0.07; m.add(pud);
      const bub = model('balloon') || new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshLambertMaterial({ color: 0x7cc8ff, transparent: true, opacity: 0.7 }));
      bub.position.y = 0.9; m.add(bub);
    }
    return m;
  }

  // ---------- HUD ----------
  function hud() {
    const st = V.st;
    const H = V.H = {};
    H.rank = h('div', { class: 'kt-rank' });
    H.lap = h('div', { class: 'kt-lap' });
    H.time = h('div', { class: 'kt-time' });
    H.board = h('div', { class: 'kt-board' });
    if (st.team) H.team = h('div', { class: 'kt-team' });
    H.mini = h('canvas', { class: 'kt-mini', width: 300, height: 300 });
    H.items = h('div', { class: 'kt-items' });
    H.spd = h('div', { class: 'kt-spd' });
    H.gauge = h('div', { class: 'kt-gauge' }, h('i'));
    H.msg = h('div', { class: 'kt-msg' });
    H.sub = h('div', { class: 'kt-submsg' });
    H.feed = h('div', { class: 'kt-feed' });
    H.ink = h('div', { class: 'kt-ink' });
    H.lines = h('div', { class: 'kt-lines' });
    H.warn = h('div', { class: 'kt-warn' });
    H.help = h('div', { class: 'kt-help' }, isTouch() ? (CFG.autoGas ? '가속은 자동 · GO에 맞춰 드리프트 버튼 = 출발 부스터 · 드리프트 버튼을 떼면 순간 부스터' : '⬆ 가속 · 드리프트 중 ⬆를 뗐다가 다시 누르면 순간 부스터')
      : '↑ 가속 · ↓ 브레이크 · ← → 방향 · Shift 드리프트 · Ctrl ' + (st.mode === 'item' ? '아이템 · Alt 버리기' : '부스터') + ' · R 복귀');
    H.tools = h('div', { class: 'kt-tools' },
      h('button', { type: 'button', class: 'kt-tb', title: '소리', onclick: (e) => { muted = !muted; try { localStorage.setItem('kart-mute', muted ? '1' : '0'); } catch { /* */ } if (V.au) V.au.master.gain.value = muted ? 0 : 0.35; else audioInit(); e.currentTarget.textContent = muted ? '🔇' : '🔊'; e.currentTarget.blur(); } }, muted ? '🔇' : '🔊'),
      h('button', { type: 'button', class: 'kt-tb', title: '조작 설정', onclick: (e) => { e.currentTarget.blur(); V.keys = {}; openSettings(); } }, '⚙️'),
      h('button', { type: 'button', class: 'kt-tb', title: '저사양 모드', onclick: (e) => { V.low = !V.low; try { localStorage.setItem('kart-low', V.low ? '1' : '0'); } catch { /* */ } V.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, V.low ? 1 : 1.75)); V.wrap.classList.toggle('kt-low', V.low); V.resize(); e.currentTarget.classList.toggle('on', V.low); e.currentTarget.blur(); } }, '🐢'));
    H.tools.lastChild.classList.toggle('on', !!V.low);
    H.rs = h('button', { type: 'button', class: 'kt-rs', title: '트랙 복귀 (R)', onpointerdown: (e) => { e.preventDefault(); audioInit(); reset(); } }, h('i', null, '↺'), h('b', null, '복귀'));
    V.wrap.append(H.lines, H.ink, H.rs,
      h('div', { class: 'kt-tl' }, H.rank, h('div', null, H.lap, H.time)), H.board, H.team || '',
      h('div', { class: 'kt-tr' }, H.mini, H.tools), H.items,
      h('div', { class: 'kt-bc' }, H.spd, st.mode === 'speed' && H.gauge), H.msg, H.sub, H.feed, H.warn, H.help);
    if (isTouch()) touchPad();
    drawMiniBase();
    renderItems();
  }
  // ---------- 터치 버튼 (배치 프리셋 · 커스텀 · 크기 · 투명도) ----------
  // 좌표는 화면 비율(0~1)로 저장해요. 그래야 태블릿과 폰처럼 화면 크기가 달라도 배치가 유지돼요
  const PAD_BTNS = { left: ['◀', 'ArrowLeft', ''], right: ['▶', 'ArrowRight', ''], down: ['⬇', 'ArrowDown', 'sm'], up: ['⬆', 'ArrowUp', 'sm'],
    drift: ['드리프트', 'Shift', 'drift'], drift2: ['드리프트', 'Shift', 'drift'], item: ['아이템', 'Control', 'item'], drop: ['버리기', 'Alt', 'sm txt'] };
  const PRESETS = {
    basic: { name: '기본형', p: { left: [0.08, 0.86], right: [0.22, 0.86], down: [0.6, 0.92], up: [0.6, 0.76], drift: [0.76, 0.87], item: [0.91, 0.8], drop: [0.91, 0.6] } },
    flip: { name: '좌우 반전형', p: { left: [0.78, 0.86], right: [0.92, 0.86], down: [0.4, 0.92], up: [0.4, 0.76], drift: [0.24, 0.87], item: [0.09, 0.8], drop: [0.09, 0.6] } },
    split: { name: '양손 분리형', p: { left: [0.07, 0.86], drift: [0.22, 0.88], drift2: [0.78, 0.88], right: [0.93, 0.86], down: [0.07, 0.66], up: [0.22, 0.7], item: [0.93, 0.64], drop: [0.78, 0.68] } }
  };
  // 지금 쓸 배치: { id: {x, y, s} }
  function padLayout(mode) {
    const base = PRESETS[CFG.layout] ? PRESETS[CFG.layout].p : CFG.custom || PRESETS.basic.p;
    const out = {};
    for (const id in base) {
      const v = base[id];
      if (id === 'up' && CFG.autoGas) continue;
      if (id === 'drop' && mode !== 'item') continue;
      out[id] = Array.isArray(v) ? { x: v[0], y: v[1], s: 1 } : { x: v.x, y: v.y, s: v.s || 1 };
    }
    return out;
  }
  function padButton(id, pos, mode) {
    const [label0, , cls] = PAD_BTNS[id];
    const label = id === 'item' && mode === 'speed' ? '부스터' : label0;
    const b = h('button', { type: 'button', class: 'kt-pad ' + cls, 'data-id': id }, label);
    b.style.cssText = `left:${pos.x * 100}%;top:${pos.y * 100}%;--ps:${((CFG.btnSize || 100) / 100) * (pos.s || 1)};opacity:${(CFG.btnAlpha || 70) / 100}`;
    return b;
  }
  function touchPad() {
    if (V.H.pad) V.H.pad.remove();
    V.autoGas = !!CFG.autoGas;
    const mode = V.st.mode, lay = padLayout(mode);
    const box = h('div', { class: 'kt-touch' });
    for (const id in lay) {
      const b = padButton(id, lay[id], mode), key = PAD_BTNS[id][1];
      // 손가락이 버튼 밖으로 살짝 미끄러져도 끊기지 않게 손가락을 붙잡아 둬요 (판정 영역도 보이는 것보다 넓어요)
      const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* */ } audioInit(); press(key, true); b.classList.add('on'); };
      const off = (e) => { e.preventDefault(); press(key, false); b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
      box.append(b);
    }
    V.H.pad = box;
    V.wrap.append(box);
    V.padLay = lay; fitPad();
  }
  // 좁은 화면(휴대폰 세로)에서도 버튼이 화면 밖으로 나가거나 겹치지 않게 살짝 밀어요. 안 겹치면 정한 자리 그대로예요
  function fitPad() {
    const box = V && V.H && V.H.pad; if (!box || !V.padLay) return;
    const W = box.clientWidth, Hh = box.clientHeight; if (!W || !Hh) return;
    const L = [...box.children].map((b) => { const p = V.padLay[b.dataset.id], r = b.offsetWidth / 2; return { b, r, x: p.x * W, y: p.y * Hh }; });
    KM.spread(L, W, Hh);
    for (const o of L) { o.b.style.left = o.x.toFixed(1) + 'px'; o.b.style.top = o.y.toFixed(1) + 'px'; }
  }
  function renderItems() {
    if (!V.H) return;
    const it = V.items, n = V.st.mode === 'speed' || !V.mine ? 2 : KM.slotsOf(V.mine.look.kart);
    fill(V.H.items, Array.from({ length: n }, (_, i) => h('div', { class: 'kt-slot' + (i === 0 ? ' main' : '') + (it[i] ? ' has' : '') }, it[i] ? KM.ITEMS[it[i]].icon : '')),
      !isTouch() && h('span', { class: 'kt-key' }, 'Ctrl'));
  }
  function drawMiniBase() {
    const T = V.T, xs = T.S.map((s) => s.x), zs = T.S.map((s) => s.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const sc = 260 / Math.max(x1 - x0, z1 - z0);
    V.mm = { x0, z0, sc, ox: (300 - (x1 - x0) * sc) / 2, oz: (300 - (z1 - z0) * sc) / 2 };
    const cv = document.createElement('canvas'); cv.width = cv.height = 300;
    const c = cv.getContext('2d');
    c.lineJoin = 'round'; c.lineCap = 'round';
    const path = () => { c.beginPath(); T.S.forEach((s, i) => { const [x, y] = mmXY(s.x, s.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); };
    path(); c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 16; c.stroke();
    path(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 8; c.stroke();
    if (T.loop) { c.beginPath(); for (let k = 0; k <= T.loop.n; k += 3) { const s = T.S[(T.loop.i + k) % T.N], [x, y] = mmXY(s.x, s.z); k ? c.lineTo(x, y) : c.moveTo(x, y); } c.strokeStyle = '#d946ef'; c.lineWidth = 8; c.stroke(); }
    for (const q of T.pads) { const p = KM.at(T, q.i + 1, q.lat), [x, y] = mmXY(p.x, p.z); c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fillStyle = q.t === 'jump' ? '#ff8a00' : '#0b9bff'; c.fill(); }
    const [sx, sy] = mmXY(T.S[0].x, T.S[0].z); c.fillStyle = '#111'; c.fillRect(sx - 6, sy - 6, 12, 12); c.fillStyle = '#fff'; c.fillRect(sx - 6, sy - 6, 6, 6); c.fillRect(sx, sy, 6, 6);
    V.mmBase = cv;
  }
  // 미니맵은 내가 달리는 방향이 위쪽이 아니라 북쪽 고정이에요 (z가 위)
  function mmXY(x, z) { const m = V.mm; return [m.ox + (x - m.x0) * m.sc, 300 - (m.oz + (z - m.z0) * m.sc)]; }
  function drawMini() {
    const c = V.H.mini.getContext('2d');
    c.clearRect(0, 0, 300, 300); c.drawImage(V.mmBase, 0, 0);
    const dot = (x, z, col, r, ring) => { const [px, py] = mmXY(x, z); c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = ring ? 4 : 2; c.strokeStyle = ring ? '#fff' : '#000'; c.stroke(); };
    for (const [uid, o] of V.others) { if (o.left) continue; const p = o.km.g.position; dot(p.x, p.z, colOf(uid, o.k), 8); }
    dot(V.me.x, V.me.z, colOf(S.me.id, V.mine.k), 11, true);
  }

  // ---------- 입력 ----------
  function onKey(e, down) {
    if (!V || !V.ready || S.sheet) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = (V.keymap || (V.keymap = keyMap()))[e.code];
    if (!k) return;
    e.preventDefault();
    if (down) audioInit();
    if (down && e.repeat) return;
    press(k, down);
  }
  function press(k, down) {
    if (!V || !V.me) return;
    const t = now();
    // 자동 가속(휴대폰): 가속 버튼이 없어요. GO에 맞춰 드리프트 버튼을 누르면 출발 부스터,
    // 드리프트 버튼을 떼고 카트가 펴지면 순간 부스터가 나가요
    if (V.autoGas && k === 'Shift') {
      if (down && !V.keys.Shift && !V.me.startTried && t < V.goAt + 600) onUpPress(t);
      if (!down && V.me.drift && V.me.driftT >= 0.12) V.me.autoInst = true;
    }
    if (down && !V.keys[k]) {
      if (k === 'ArrowUp') onUpPress(t);
      if (k === 'Control') useItem();
      if (k === 'Alt') dropItem();
      // 물풍선에 갇혔을 때 ←→를 번갈아 연타하면 빨리 빠져나와요
      if ((k === 'ArrowLeft' || k === 'ArrowRight') && V.me.stun && V.me.stun.eff === 'trap' && V.me.lastMash !== k) {
        V.me.lastMash = k; V.me.stun.t = Math.max(0.05, V.me.stun.t - 0.14); gsend(V.g, { action: 'esc' });
      }
      if (k === 'KeyR') reset();
    }
    V.keys[k] = down;
  }
  // 트랙 복귀(리셋): 갇히거나 거꾸로 갈 때, 마지막으로 제대로 달리던 자리로 돌아가 앞을 봐요. 속도는 0부터예요
  function reset() {
    const me = V.me, t = now(); if (V.phase !== 'race' || t < V.goAt || me.fin || V.results || me.resetT > 0 || t < (me.resetOk || 0)) return;
    me.resetT = 0.5; me.resetOk = t + 2000; V.wrap.classList.add('kt-back'); sfx('jump');
  }
  function onUpPress(t) {
    const me = V.me, goAt = V.goAt;
    // 출발 부스터: 출발 신호(GO)에 맞춰 ↑ — ±0.1초 안이면 1.5초(+30%), 어긋날수록 짧아져요. ↑를 떼면 끝나요
    if (!me.startTried && goAt && t > goAt - 2000 && t < goAt + 600) {
      me.startTried = true;
      const off = Math.abs(t - goAt) / 1000;
      const dur = off <= 0.1 ? PH.startTime : off <= 0.5 ? PH.startTime * (1 - (off - 0.1) / 0.4) * 0.8 : 0;
      if (dur > 0.15) { me.startT = dur; sfx('boost'); flash(off <= 0.1 ? '퍼펙트 출발 부스터!' : '출발 부스터!', 'blue'); }
      return;
    }
    if (V.phase !== 'race') return;
    // 순간 부스터: 드리프트 중에 ↑를 뗐다가, 카트가 다시 똑바로 서는 순간(드리프트가 끝나기 직전~끝나고 0.5초) ↑를 다시 눌러요
    // 연달아 성공하면(콤보) 타이밍 창이 조금씩 넓어져요
    if (me.instUsed || me.driftT < 0.12) return;
    const win = Math.min(PH.instComboMax, PH.instWindow + PH.instComboAdd * me.instCombo);
    const nearEnd = me.drift && me.relAt > 0 && Math.abs(me.slip || 0) < 0.3;
    if (nearEnd || (!me.drift && t - me.endAt <= win * 1000)) {
      me.instCombo = t - me.instLast < 4000 ? me.instCombo + 1 : 0; me.instLast = t;
      me.instUsed = true; me.instT = Math.max(me.instT, PH.instTime); sfx('inst'); buzz(25);
      flash(me.instCombo ? `순간 부스터 x${me.instCombo + 1}` : '순간 부스터!', 'cyan', 600);
    }
  }
  function useItem() {
    const me = V.me, st = V.st;
    if (V.phase !== 'race' || me.fin) return;
    if (me.stun && me.stun.eff !== 'ink') return;
    if (st.mode === 'speed') {
      if (!V.items.length) return;
      V.items.shift(); renderItems();
      useBoost();
      return;
    }
    const it = V.items[0];
    if (!it) return;
    if (it === 'boost') useBoost();
    V.items.shift(); renderItems();
    gsend(V.g, { action: 'use' });
  }
  // 부스터 2.5초. 쓰는 중에 또 쓰면 시간이 더해져요
  function useBoost() { const me = V.me; me.boostT = Math.min(PH.boostStack, Math.max(0, me.boostT) + PH.boostTime * (V.st.mode === 'speed' ? 1 : KM.abilOf(V.mine.look.kart).long || 1)); sfx('boost'); }
  // Alt: 맨 앞 아이템 버리기 (아이템전)
  function dropItem() {
    if (V.phase !== 'race' || V.me.fin || V.st.mode !== 'item' || !V.items.length) return;
    V.items.shift(); renderItems(); gsend(V.g, { action: 'drop' });
  }
  function addGauge(v) {
    const me = V.me;
    me.gauge += v;
    if (me.gauge >= 1) {
      me.gauge = 0;
      if (V.items.length < 2) { V.items.push('boost'); renderItems(); sfx('gauge'); }
    }
  }

  // ---------- 서버에서 온 것 ----------
  function on(d) {
    if (!V || d.id !== V.id) return;
    if (d.type === 'game_kart') {
      const first = !V.st;
      V.st = d; V.phase = d.phase;
      V.goAt = now() + d.goIn;
      if (d.endIn > 0) V.endAt = now() + d.endIn;
      if (first && V.waitSetup) setup();
      if (V.ready) {
        V.items = d.mode === 'item' ? d.items : V.items; renderItems();
        d.boxes.forEach((ms, b) => { V.boxesHid[b] = ms > 0 ? now() + ms : 0; });
        for (const hz of d.hz) addHz(hz);
        for (const p of d.players) if (p.uid !== S.me.id && V.others.has(p.uid)) Object.assign(V.others.get(p.uid), { rank: p.rank, fin: p.fin, left: p.left });
        if (d.results) showResults(d.results);
      }
      return;
    }
    if (!V.ready) return;
    const t = now(), me = V.me;
    if (d.type === 'game_karttick') {
      // 와이파이가 들쭉날쭉해도 부드럽게: 받은 때가 아니라 서버가 보낸 때를 기준으로 그려요
      const off = t - d.s; V.off = V.off == null || off < V.off ? off : V.off + (off - V.off) * 0.01; V.late = Math.max((V.late || 0) * 0.97, off - V.off);
      for (const r of d.P) {
        const [uid, x, y, z, yaw, spd, f, dist, rank] = r;
        if (uid === S.me.id) { V.myRank = rank; V.srvDist = dist; V.myFlags = f; continue; }
        const o = V.others.get(uid); if (!o) continue;
        o.buf.push({ t: d.s, x, y, z, yaw, spd, f }); if (o.buf.length > 12) o.buf.shift();
        o.rank = rank; o.dist = dist; o.left = !!(f & 32); o.fin = o.fin || !!(f & 16);
      }
      V.endAt = d.endIn > 0 ? t + d.endIn : 0;
      V.nPlayers = d.P.filter((r) => !(r[6] & 32)).length;
      return;
    }
    if (d.type === 'game_kartpos') { Object.assign(me, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, gy: d.y, h: 0, vy: 0, air: false, vx: 0, vz: 0, drift: 0 }); me.idx = KM.nearest(V.T, me.x, me.z, me.idx).i; return; }
    if (d.type === 'game_kartitems') {
      V.items = d.items.slice(); renderItems();
      if (d.got) { sfx('item'); V.H.items.classList.remove('kt-got'); void V.H.items.offsetWidth; V.H.items.classList.add('kt-got'); /* 'pop'은 디톡 팡팡의 전체 화면 배경 이름이라 쓰면 화면 반이 주황색으로 덮여요 */ }
      return;
    }
    if (d.type === 'game_kartend') { V.rewards = d.rewards; V.st.teams = d.teams; V.ranked = d.ranked; showResults(d.results); return; }
    if (d.type !== 'game_kartfx') return;
    const who = (u) => (u === S.me.id ? '나' : nm(u));
    if (d.k === 'go') { V.phase = 'race'; return; }
    if (d.k === 'box') { V.boxesHid[d.b] = t + d.ms; return; }
    if (d.k === 'hz') return addHz(d.hz);
    if (d.k === 'hzdel') { const hz = V.hz.get(d.h); if (hz) { V.scene.remove(hz.m); V.hz.delete(d.h); } return; }
    if (d.k === 'shield') { if (d.uid === S.me.id) me.shieldT = d.ms / 1000; else { const o = V.others.get(d.uid); if (o) o.shieldT = d.ms / 1000; } return; }
    if (d.k === 'throw') { throwFx(d); return; }
    if (d.k === 'missile') { missileFx(d); feed(`🎯 ${who(d.uid)} → ${d.to ? who(d.to) : '허공'}`); return; }
    if (d.k === 'lock') { V.lockT = d.ms / 1000; return; }
    if (d.k === 'ink') { feed(`🦑 ${who(d.uid)} 님의 먹물!`); return; }
    if (d.k === 'zap') { feed(`⚡ ${who(d.uid)} 님의 번개!`); V.flashT = 0.35; return; }
    if (d.k === 'abil') { // 카트 특별 능력
      const mine = d.uid === S.me.id, kn = KM.kartOf(mine ? V.mine.look.kart : (V.others.get(d.uid) || {}).kart || 'basic').name, I = (x) => (KM.ITEMS[x] ? KM.ITEMS[x].icon : '');
      if (d.t === 'steal' && d.to === S.me.id) flash(`${I(d.it)} ${who(d.uid)} 님이 아이템을 가져갔어요!`, 'blue', 1300);
      else if (d.t === 'back' && d.to === S.me.id) flash(`${who(d.uid)} 님의 되갚기!`, 'blue', 1100);
      else if (mine) { flash({ def: `✨ ${kn}이(가) 공격을 막았어요!`, back: '✨ 되갚기! 공격한 사람도 빙글', more: '✨ 아이템 하나 더!', steal: `✨ ${I(d.it)} 아이템을 가져왔어요!`, conv: `✨ ${I(d.it)}(으)로 바뀌었어요!` }[d.t] || '✨ 특별 능력!', 'cyan', 1100); if (d.t !== 'conv') sfx('inst'); }
      else if (d.t === 'def' || d.t === 'steal') feed(`✨ ${who(d.uid)} 님의 ${kn}: ${d.t === 'def' ? '공격을 막았어요' : '아이템 가져가기'}`);
      return;
    }
    if (d.k === 'petblock') {
      const it = KM.shopItem(d.pet), km = d.uid === S.me.id ? V.mine : V.others.get(d.uid) && V.others.get(d.uid).km;
      if (km && km.petM) km.petM.userData.jump = 0.6;
      if (d.uid === S.me.id) { flash(`${it ? it.icon + ' ' + it.name : '펫'}이(가) 막아 줬어요!`, 'cyan', 1200); sfx('inst'); }
      else feed(`${it ? it.icon : '🐾'} ${who(d.uid)} 님의 펫이 공격을 막았어요!`);
      return;
    }
    if (d.k === 'block') { if (d.uid === S.me.id) { me.shieldT = 0; flash('방어막이 막아 줬어요!', 'cyan', 900); } else { const o = V.others.get(d.uid); if (o) o.shieldT = 0; } return; }
    if (d.k === 'hit') {
      if (d.uid === S.me.id) {
        if (d.eff === 'ink') { me.inkT = d.ms / 1000; renderInk(); }
        else if (d.eff === 'shrink') { me.shrinkT = d.ms / 1000; sfx('hit'); }
        else { if (d.eff === 'trap') flash('←→ 번갈아 연타해서 탈출!', 'blue', 1600); me.stun = { eff: d.eff, t: d.ms / 1000, max: d.ms / 1000 }; me.drift = 0; me.boostT = 0; me.instT = 0; me.startT = 0; sfx('hit'); buzz(70); me.shake = 0.5; }
        if (d.eff === 'flip') V.lockT = 0;
      } else {
        const o = V.others.get(d.uid);
        if (o) { if (d.eff === 'shrink') o.shrinkT = d.ms / 1000; else if (d.eff !== 'ink') o.stun = { eff: d.eff, t: d.ms / 1000, max: d.ms / 1000 }; }
      }
      if (d.eff === 'flip' || d.eff === 'trap') feed(`${d.eff === 'flip' ? '💥' : '💧'} ${who(d.uid)} ${d.eff === 'flip' ? '맞았어요!' : '물풍선에 갇혔어요!'}`);
      return;
    }
    if (d.k === 'finish') {
      if (d.uid === S.me.id) { me.fin = true; finishFx(d.rank, d.time); }
      else { const o = V.others.get(d.uid); if (o) o.fin = true; feed(`🏁 ${who(d.uid)} 골인! ${d.rank}등 · ${fmtT(d.time)}`); }
    }
  }
  function feed(text) {
    if (!V.H) return;
    const el = h('div', null, text);
    V.H.feed.append(el);
    setTimeout(() => el.remove(), 4000);
    while (V.H.feed.children.length > 4) V.H.feed.firstChild.remove();
  }
  function flash(text, cls, ms) {
    if (!V.H) return;
    const el = h('div', { class: 'kt-pop ' + (cls || '') }, text);
    V.H.sub.append(el);
    setTimeout(() => el.remove(), ms || 1100);
  }
  function renderInk() {
    fill(V.H.ink, Array.from({ length: 6 }, (_, i) => h('i', { style: `left:${10 + ((i * 37) % 75)}%;top:${15 + ((i * 53) % 60)}%;width:${120 + (i % 3) * 60}px;height:${110 + (i % 2) * 70}px` })));
    V.H.ink.classList.add('on');
  }
  function throwFx(d) {
    const src = d.uid === S.me.id ? V.me : V.others.get(d.uid) ? V.others.get(d.uid).km.g.position : null;
    if (!src) return;
    const m = model('balloon') || new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), new THREE.MeshLambertMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.8 }));
    V.scene.add(m);
    V.fx.push({ m, t: 0, dur: d.ms / 1000, a: { x: src.x, y: src.y + 1.5, z: src.z }, b: { x: d.x, y: d.y + 0.8, z: d.z }, arc: 7 });
  }
  function missileFx(d) {
    const srcO = d.uid === S.me.id ? null : V.others.get(d.uid);
    const a = srcO ? srcO.km.g.position.clone() : new THREE.Vector3(V.me.x, V.me.y, V.me.z);
    const m = hzMesh('missile');
    V.scene.add(m);
    V.fx.push({ m, t: 0, dur: d.ms / 1000, a: { x: a.x, y: a.y + 1.6, z: a.z }, to: d.to, arc: 4, missile: true });
  }

  // ---------- 운전 (내 카트) ----------
  function physics(dt) {
    const me = V.me, T = V.T, k = V.keys, t = now();
    const racing = V.phase === 'race' && t >= V.goAt;
    const autoFin = me.fin;
    let up = (k.ArrowUp || V.autoGas) && racing, down = k.ArrowDown && racing;
    let steer = ((k.ArrowLeft ? 1 : 0) - (k.ArrowRight ? 1 : 0)) * (racing ? 1 : 0);
    let shift = !!k.Shift && racing;
    if (autoFin) { // 골인 뒤에는 천천히 알아서 달려요
      const ah = KM.at(T, me.idx + 6, 0), want = Math.atan2(ah.x - me.x, ah.z - me.z);
      steer = clamp(angWrap(want - me.yaw) * 2, -1, 1); up = Math.hypot(me.vx, me.vz) < 16; down = false; shift = false;
    }
    // 자동 조향 보조: 방향키를 안 누르면 트랙 가운데 쪽으로 살짝 (랭크전에서는 꺼져요)
    if (CFG.assist && !V.st.ranked && racing && !autoFin && Math.abs(steer) < 0.1 && !me.drift) {
      const ah = KM.at(T, me.idx + 6, 0);
      steer = clamp(angWrap(Math.atan2(ah.x - me.x, ah.z - me.z) - me.yaw) * 1.2, -0.35, 0.35);
    }
    // 1등과의 거리 (따라잡기 부스트에 써요)
    let lead = -1e9;
    for (const [, o] of V.others) if (!o.left && o.dist != null) lead = Math.max(lead, o.dist);
    me.catchF = racing && !me.fin && lead > -1e9 && V.srvDist != null ? clamp(((lead - V.srvDist) * KM.STEP) / PH.catchGap, 0, 1) : 0;
    if (me.stun) { me.stun.t -= dt; if (me.stun.t <= 0) me.stun = null; else { up = false; down = false; steer = 0; shift = false; } }
    me.boostT = Math.max(0, me.boostT - dt); me.instT = Math.max(0, me.instT - dt); me.startT = Math.max(0, me.startT - dt);
    me.shrinkT = Math.max(0, me.shrinkT - dt); me.shieldT = Math.max(0, me.shieldT - dt);
    if (me.startT > 0 && racing && !up) me.startT = 0; // 출발 부스터는 ↑를 떼면 끝나요
    if (me.inkT > 0) { me.inkT -= dt; if (me.inkT <= 0) V.H.ink.classList.remove('on'); }
    me.padT = Math.max(0, me.padT - dt);
    const tb = racing ? KM.tube(T, me.idx, me.lat || 0) : null, looping = !!tb && !me.stun;
    // 부드러운 핸들
    me.steerV = lerp(me.steerV, steer, 1 - Math.exp(-dt * (PH.steerRate || 16)));
    // 지금 속도를 '달리는 방향(velYaw) + 빠르기(spd)'와 '카트가 옆으로 돌아간 각도(slip)'로 나눠요
    const hv = Math.hypot(me.vx, me.vz), yfx = Math.sin(me.yaw), yfz = Math.cos(me.yaw);
    let spd, velYaw, slip;
    // 문턱(0.02)은 한 걸음에 붙는 속도보다 작아야 해요. 크면 출발이나 후진이 매번 0으로 돌아가 버려요
    if (hv > 0.02 && (me.vx * yfx + me.vz * yfz) >= 0) { velYaw = Math.atan2(me.vx, me.vz); spd = hv; slip = clamp(angWrap(me.yaw - velYaw), -1.1, 1.1); }
    else { velYaw = me.yaw; spd = hv > 0.02 ? -hv : 0; slip = 0; }
    const shrink = me.shrinkT > 0 ? 0.72 : 1;
    const boosting = me.boostT > 0, inst = me.instT > 0 || me.startT > 0 || me.padT > 0 || looping;
    // 따라잡기: 1등과 멀리 떨어질수록 최고 속도가 조금 올라가요 (아이템전 최대 +10%, 스피드전 최대 +5%)
    const catchUp = 1 + (me.catchF || 0) * (V.st.mode === 'item' ? PH.catchItem : PH.catchSpeed);
    const maxF = (boosting ? PH.boost : Math.max(PH.max * catchUp, me.startT > 0 ? PH.start : 0, me.instT > 0 ? PH.inst : 0, me.padT > 0 ? PH.start : 0, looping ? PH.loop : 0)) * shrink;
    // 가속·브레이크 (드리프트 중엔 가속이 약해요)
    if (up) {
      if (spd < maxF) {
        let acc = boosting || inst ? 46 : PH.accel * (1.35 - 0.9 * clamp(spd / PH.max, 0, 1));
        if (me.drift && !boosting && !inst) acc *= 0.45;
        spd = Math.min(maxF, spd + acc * dt);
      }
    } else if (down) {
      spd = spd > 0 ? Math.max(0, spd - PH.brake * dt) : Math.max(-PH.reverse, spd - 12 * dt);
    } else {
      spd -= Math.sign(spd) * Math.min(Math.abs(spd), (PH.drag + Math.abs(spd) * 0.035) * dt * 6);
      if ((boosting || inst) && spd < maxF) spd = Math.min(maxF, spd + 30 * dt);
    }
    if (spd > maxF) spd -= (spd - maxF) * Math.min(1, 1.6 * dt) + 2 * dt;
    const spdF = clamp(Math.abs(spd) / 7, 0, 1) * (1 - 0.2 * clamp(spd / PH.boost, 0, 1));
    // 드리프트 시작: Shift + 방향키 → 카트 뒤가 살짝 빠지면서 미끄러지기 시작해요 (각도는 서서히 커져요)
    if (!me.drift && shift && !me.air && Math.abs(steer) > 0.5 && spd > 11) {
      me.drift = Math.sign(steer); me.driftT = 0; me.instUsed = false; me.relAt = -1; me.autoInst = false;
      slip = me.drift * Math.max(Math.abs(slip), PH.snap) * 1;
      // 숏-풀 콤보: 짧은 드리프트 뒤 0.5초 안에 다시 드리프트하면 게이지가 더 빨리 차요
      me.combo = t - me.shortEnd <= PH.comboGap * 1000;
      if (me.combo) flash('숏-풀 콤보!', 'cyan', 600);
    }
    if (me.drift) {
      const d = me.drift;
      me.driftT += dt;
      if (!shift && me.relAt < 0) me.relAt = t;
      if (shift && me.relAt > 0) me.relAt = -1; // 다시 꾹 누르면 드리프트를 이어가요
      const into = me.steerV * d > 0.3, counter = me.steerV * d < -0.3;
      // 미끄러지는 각도: 꾹 누르고 안쪽 방향키 → 커져요, 반대 방향키 → 빨리 바로 서요, Shift를 떼면 천천히 바로 서요
      let want, rate;
      if (counter) { want = shift ? d * 0.18 : 0; rate = PH.counterRate; }
      else if (shift) { want = d * (into ? PH.maxSlip : PH.maxSlip * 0.6); rate = into ? PH.slipRate : 1.3; }
      else { want = 0; rate = PH.releaseRate; }
      slip += clamp(want - slip, -rate * dt, rate * dt);
      // 미끄러지는 만큼 길이 휘어요 (드리프트로 도는 힘)
      velYaw += d * PH.driftTurn * clamp(Math.abs(slip) / PH.maxSlip, 0, 1) * spdF * dt + me.steerV * 0.2 * spdF * dt;
      // 많이 미끄러질수록, Shift를 오래 누를수록 느려져요
      // 드리프트 중엔 1초마다 최고 속도의 8%씩 느려져요 (각도가 작으면 덜)
      if (Math.abs(slip) > 0.05) spd -= PH.max * PH.driftDrag * (0.6 + 0.4 * Math.min(Math.abs(slip) / PH.maxSlip, 1)) * dt;
      // 게이지: 미끄러지는 동안 1초마다 (지금 속도/최고 속도) × 35%
      if (V.st.mode === 'speed' && Math.abs(slip) > 0.05) addGauge(PH.gaugeRate * clamp(spd / PH.max, 0, 1.35) * (me.combo ? PH.comboGauge : 1) * dt);
      if ((!shift && Math.abs(slip) < 0.04) || spd < 4) {
        me.drift = 0; me.endAt = t; if (me.relAt < 0) me.relAt = t; if (spd < 4) me.instUsed = true;
        me.shortEnd = me.driftT <= PH.shortDrift ? t : -1e9;
        if (V.autoGas && me.autoInst && spd >= 4) { me.autoInst = false; onUpPress(t); }
      }
    } else {
      velYaw += me.steerV * PH.turn * spdF * Math.sign(spd || 1) * dt;
      if (V.boat) slip = lerp(slip, me.steerV * 0.17 * spdF, 1 - Math.exp(-dt * 4.5)); // 보트는 뱃머리가 먼저 돌고 몸이 뒤따라 미끄러져요
      else slip *= Math.exp(-12 * dt);
    }
    me.slip = slip;
    // 드래프트: 앞 카트 바로 뒤에 붙어 달리면 바람을 덜 받아 빨라져요
    if (racing && !me.fin && spd > 22) {
      let behind = false;
      for (const [, o] of V.others) {
        if (o.left) continue;
        const p = o.km.g.position, dx = p.x - me.x, dz = p.z - me.z, dd = Math.hypot(dx, dz);
        if (dd > 4 && dd < 22 && Math.abs(angWrap(Math.atan2(dx, dz) - velYaw)) < 0.2) { behind = true; break; }
      }
      me.draftT = behind ? (me.draftT || 0) + dt : Math.max(0, (me.draftT || 0) - dt * 2);
      if (me.draftT > PH.draftNeed) { me.draftT = -1.5; me.instT = Math.max(me.instT, PH.draftTime); flash('드래프트!', 'cyan', 700); sfx('inst'); }
    }
    if (me.stun && me.stun.eff === 'spin') { me.spinVis += dt * 13; }
    if (me.stun && me.stun.eff === 'trap') spd *= Math.exp(-9 * dt);
    else if (me.stun) spd *= Math.exp(-2.6 * dt);
    me.yaw = velYaw + slip;
    me.vx = Math.sin(velYaw) * spd; me.vz = Math.cos(velYaw) * spd;
    const nfx = Math.sin(me.yaw), nfz = Math.cos(me.yaw);
    const vf = spd;
    me.x += me.vx * dt; me.z += me.vz * dt;
    // 벽
    let n = KM.nearest(T, me.x, me.z, me.idx, 30);
    const lim = T.half - PH.kartR - (V.boat ? 0.45 : 0);
    if (Math.abs(n.lat) > lim) {
      const sg = Math.sign(n.lat), over = Math.abs(n.lat) - lim, nx = n.s.rx * sg, nz = n.s.rz * sg;
      me.x -= nx * over; me.z -= nz * over;
      const out = me.vx * nx + me.vz * nz;
      if (out > 0) {
        me.vx -= nx * out * 1.35; me.vz -= nz * out * 1.35;
        // 벽에 세게 부딪히면 지금 속도의 40%를 잃어요. 정면으로 박을수록 더 많이 (최대 70%)
        if (out > 5) { const head = clamp(out / Math.max(1, Math.abs(spd)), 0, 1), sp = 1 - Math.min(0.7, PH.wallLoss + 0.3 * head); me.vx *= sp; me.vz *= sp; me.shake = Math.min(0.6, out / 20); sfx('wall'); buzz(40); if (me.drift) { me.drift = 0; me.instUsed = true; me.endAt = t; } me.boostT *= 0.5; me.startT = 0; me.instCombo = 0; }
      }
      me.vx *= Math.exp(-1.2 * dt); me.vz *= Math.exp(-1.2 * dt);
      n = KM.nearest(T, me.x, me.z, n.i, 4);
    }
    // 다른 카트와 부딪힘 (몸싸움): 무거운 카트일수록 덜 밀리고, 가벼운 카트는 많이 튕겨 나가요
    if (!(me.ghostT > 0)) for (const [, o] of V.others) { // 막 돌아온 동안은 안 부딪혀요
      if (o.left) continue;
      const p = o.km.g.position, dx = me.x - p.x, dz = me.z - p.z, dd = Math.hypot(dx, dz);
      if (dd < 2.3 && dd > 0.01 && Math.abs(me.y - p.y) < 2.5) {
        const wMe = PH.weight || 1, wO = KM.physFor(o.kart).weight || 1;
        const share = wO / (wMe + wO); // 내가 밀리는 몫 (0.5면 똑같이 밀려요)
        const nx = dx / dd, nz = dz / dd, push = 2.3 - dd;
        me.x += nx * push * share * 1.2; me.z += nz * push * share * 1.2;
        // 상대 속도는 마지막으로 받은 위치의 방향·빠르기로 어림해요
        const lb = o.buf[o.buf.length - 1] || {}, ovx = Math.sin(lb.yaw || 0) * (lb.spd || 0), ovz = Math.cos(lb.yaw || 0) * (lb.spd || 0);
        const vin = (me.vx - ovx) * nx + (me.vz - ovz) * nz; // 서로 다가가는 빠르기 (음수)
        if (vin < 0) {
          const k = 2.6 * share;
          me.vx -= nx * vin * k; me.vz -= nz * vin * k;
          if (-vin > 9) { me.shake = Math.max(me.shake || 0, Math.min(0.5, -vin * share / 25)); if (me.drift && share > 0.55) { me.drift = 0; me.instUsed = true; me.endAt = t; } }
        }
        me.vx += nx * 2 * share * 2; me.vz += nz * 2 * share * 2;
      }
    }
    // 높이와 진행
    const back = KM.wrap(n.i - me.idx, T.N);
    me.idx = n.i;
    if (V.phase === 'race') me.dist += back;
    // 2m 간격 점 사이도 이어서 계산해요 (언덕에서 카트가 덜덜 떨리지 않게)
    const along = clamp((me.x - n.s.x) * n.s.tx + (me.z - n.s.z) * n.s.tz, -KM.STEP, KM.STEP), tu = KM.tube(T, n.i + along / KM.STEP, n.lat);
    me.lat = n.lat; me.slope = n.s.slope; me.roll = tu ? tu.roll : 0;
    me.gy = lerp(me.gy, n.s.y + n.s.slope * along + (tu ? tu.h : 0), 1 - Math.exp(-dt * 24));
    gimmick(dt, n, tu, racing);
    me.y = me.gy + me.h;
    // 트랙 복귀(R)
    if (me.resetT > 0) {
      me.resetT -= dt;
      if (me.resetT <= 0 && me.stun) me.resetT = 0.05; // 아이템에 맞은 동안은 풀릴 때까지 기다려요
      else if (me.resetT <= 0 && racing) {
        const d = me.safe == null ? -2 : clamp(KM.wrap(me.safe - me.idx, T.N), -40, 0), p = KM.at(T, me.idx + d, 0);
        me.dist += d; me.idx = ((me.idx + d) % T.N + T.N) % T.N;
        Object.assign(me, { x: p.x, z: p.z, y: p.y, yaw: p.yaw, gy: p.y, h: 0, vy: 0, air: false, padT: 0, vx: 0, vz: 0, steerV: 0, slip: 0, drift: 0, boostT: 0, instT: 0, startT: 0, stuckT: 0, wrongT: 0, ghostT: 1.6 });
        me.rs = true; me.camYaw = me.yaw; V.camera.position.set(p.x - Math.sin(p.yaw) * 7, p.y + 2.8, p.z - Math.cos(p.yaw) * 7); V.wrap.classList.remove('kt-back');
      }
    }
    me.ghostT = Math.max(0, (me.ghostT || 0) - dt);
    // 역주행
    const tangentDot = nfx * n.s.tx + nfz * n.s.tz;
    me.wrongT = tangentDot < -0.35 && vf > 3 ? me.wrongT + dt : 0;
    // 제대로 달리던 자리 기억하기, 갇혔는지 보기 (가속하는데 1초 넘게 안 나가요)
    if (racing && !me.stun && tangentDot > 0.6 && vf > 9 && Math.abs(n.lat) < lim - 1) { me.safeT = (me.safeT || 0) + dt; if (me.safeT > 0.5) { me.safeT = 0; me.safe = me.idx; } }
    me.stuckT = racing && !me.fin && !me.stun && !(me.resetT > 0) && t > V.goAt + 2500 && ((up && Math.abs(vf) < 3) || (tangentDot < 0.2 && Math.abs(vf) < 3)) ? (me.stuckT || 0) + dt : 0;
    if (me.stuckT > 4) reset(); // 오래 갇혀 있으면 알아서 돌아가요
    // 아이템 상자·위험물
    if (racing && !me.fin && V.st.mode === 'item') {
      T.boxes.forEach((b, i) => {
        if ((V.boxesHid[i] || 0) > t) return;
        if (Math.hypot(b.x - me.x, b.z - me.z) < 2.5 && Math.abs(b.y - me.y) < 3) { V.boxesHid[i] = t + 2500; gsend(V.g, { action: 'box', b: i }); }
      });
      for (const [, hz] of V.hz) {
        if (hz.sent || (hz.tm != null && hz.tm === teamOf(S.me.id)) || me.h > 1.2 || Math.hypot(hz.x - me.x, hz.z - me.z) > (hz.t === 'banana' ? 1.9 : 3.2) || Math.abs(hz.y - me.y) > 3) continue;
        hz.sent = true; gsend(V.g, { action: 'hz', h: hz.id });
      }
    }
    // 랩 표시
    const lap = Math.floor(me.dist / T.N) + 1;
    if (V.phase === 'race' && lap > me.lapShown && lap <= V.st.laps && me.dist >= 0) {
      me.lapShown = lap; sfx('lap');
      flash(lap === V.st.laps ? 'FINAL LAP' : `LAP ${lap}`, 'lap', 1500);
    }
    // 스키드·불꽃
    me.skidAcc = (me.skidAcc || 0) + dt;
    if (me.drift && !me.air && me.skidAcc > 0.035) { me.skidAcc = 0; skidMark(); sparks(); }
  }
  // 가속 패드 · 점프 패드 · 하이퍼루프를 밟았을 때
  function gimmick(dt, n, tu, racing) {
    const me = V.me, t = now();
    if (me.air) {
      me.vy -= PH.gravity * dt; me.h += me.vy * dt;
      if (me.h <= 0) { me.h = 0; me.vy = 0; me.air = false; me.shake = Math.max(me.shake, 0.16); if (racing && !me.stun) { me.padT = Math.max(me.padT, PH.landTime); sfx('inst'); } sparks(); sparks(); buzz(20); if (V.boat) V.boat.burst(me.x, me.y, me.z, 60); }
    }
    if (!racing || me.stun) return;
    const q = me.air ? null : KM.padAt(V.T, n.i, n.lat), fwd = me.vx * n.s.tx + me.vz * n.s.tz; // 거꾸로 달리면 안 돼요
    if (q && fwd > 6 && (me.padId !== q.id || t - me.padAt > 1500)) {
      me.padId = q.id; me.padAt = t;
      if (q.t === 'jump') { me.air = true; me.h = Math.max(me.h, 0.3); me.vy = PH.jumpV; me.padT = Math.max(me.padT, 0.5); sfx('jump'); if (!me.fin) flash('점프!', 'cyan', 700); }
      else { me.padT = PH.padTime; sfx('boost'); if (!me.fin) flash('가속!', 'blue', 600); }
      buzz(25);
    }
    if (tu && !me.inLoop && fwd > 0) { sfx('boost'); if (!me.fin) flash('하이퍼루프!', 'cyan', 1100); }
    me.inLoop = !!tu;
  }
  const fast = (me) => me.boostT > 0 || me.instT > 0 || me.startT > 0 || me.padT > 0 || !!me.inLoop;
  const _m4 = () => new THREE.Matrix4();
  function skidMark() {
    if (V.boat) return;
    const me = V.me, m = V.skidM || (V.skidM = _m4()), q = new THREE.Quaternion(), e = new THREE.Euler(-Math.PI / 2, 0, 0, 'YXZ');
    for (const sx of [-0.95, 0.95]) {
      const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), rx = -fz, rz = fx;
      const x = me.x + rx * sx - fx * 0.9, z = me.z + rz * sx - fz * 0.9;
      e.set(-Math.PI / 2, me.yaw, 0, 'YXZ'); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, me.y + 0.06, z), q, new THREE.Vector3(1, 1, 1));
      V.skid.setMatrixAt(V.skidI, m); V.skidI = (V.skidI + 1) % V.skidN;
    }
    V.skid.instanceMatrix.needsUpdate = true;
  }
  function sparks() {
    if (V.boat) return;
    const me = V.me, fx = Math.sin(me.yaw), fz = Math.cos(me.yaw), rx = -fz, rz = fx;
    for (let k = 0; k < 2; k++) {
      const i = V.sparkI; V.sparkI = (i + 1) % V.sparkN;
      const sx = (k ? 1 : -1) * 0.95;
      V.sparkPos.set([me.x + rx * sx - fx * 1.1, me.y + 0.2, me.z + rz * sx - fz * 1.1], i * 3);
      V.sparkVel.set([(Math.random() - 0.5) * 4 - fx * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 4 - fz * 3], i * 3);
      V.sparkLife[i] = 0.35;
    }
  }

  // ---------- 매 프레임 ----------
  function frame() {
    const t = now();
    const dt = clamp((t - V.last) / 1000, 0, 0.25); V.last = t;
    const me = V.me, T = V.T;
    if (V.phase === 'count' && t >= V.goAt) V.phase = 'race';
    if (!V.results) {
      const steps = Math.max(1, Math.ceil(dt * 60 - 0.2)); // 화면이 느린 기기도 1/60초씩 나눠 달려서, 빠른 기기와 같은 속도가 나와요
      for (let i = 0; i < steps; i++) physics(dt / steps);
    }
    // 서버로 위치 보내기
    if (V.phase === 'race' && t - V.sent > 66 && !V.results) {
      V.sent = t;
      const f = (me.drift ? 1 : 0) | (fast(me) ? 2 : 0) | (me.boostT > 0 ? 64 : 0);
      gsend(V.g, { action: 'mv', x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), yaw: +me.yaw.toFixed(3), spd: +(Math.hypot(me.vx, me.vz)).toFixed(1), f, rs: me.rs ? 1 : 0 });
      me.rs = false;
    }
    // 내 카트 그리기
    placeKart(V.mine, me.x, me.y, me.z, me.yaw, me.slope || 0, { drift: me.drift, steer: me.steerV, boost: fast(me), inst: fast(me) && me.boostT <= 0, main: me.boostT, stun: me.stun, shield: me.shieldT > 0, shrink: me.shrinkT > 0, spd: Math.hypot(me.vx, me.vz), spin: me.spinVis, dt, me: 1, h: me.h, vy: me.vy, roll: me.roll });
    V.mine.g.visible = !(me.ghostT > 0) || Math.floor(t / 110) % 2 === 0; // 돌아온 직후에는 깜빡여요
    // 다른 카트 (0.12초 늦게 부드럽게)
    const rt = t - (V.off || 0) - clamp(95 + (V.late || 0) * 1.3, 110, 320);
    for (const [, o] of V.others) {
      o.km.g.visible = !o.left;
      if (o.left) { if (o.km.wing && o.km.wing.on) o.km.wing.drop(); continue; }
      const b = o.buf;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && b[i + 1].t >= rt) { a = b[i]; c = b[i + 1]; break; }
      const f = c.t > a.t ? clamp((rt - a.t) / (c.t - a.t), 0, 1) : 1;
      const yaw = a.yaw + angWrap(c.yaw - a.yaw) * f, ex = b.length > 2 && rt > c.t ? Math.min(rt - c.t, 200) / 1000 * c.spd : 0, X = lerp(a.x, c.x, f) + Math.sin(c.yaw) * ex, Z = lerp(a.z, c.z, f) + Math.cos(c.yaw) * ex, Y = lerp(a.y, c.y, f); // 소식이 늦으면 가던 쪽으로 조금 더 가요
      if (o.stun) { o.stun.t -= dt; if (o.stun.t <= 0) o.stun = null; }
      o.shieldT = Math.max(0, o.shieldT - dt); o.shrinkT = Math.max(0, o.shrinkT - dt);
      o.spin = (o.spin || 0) + (o.stun && o.stun.eff === 'spin' ? dt * 13 : 0);
      const ni = KM.nearest(T, X, Z, o.ni, 20); o.ni = ni.i;
      placeKart(o.km, X, Y, Z, yaw, ni.s.slope, { ...ground(T, ni, X, Y, Z), drift: c.f & 1 ? 1 : 0, boost: !!(c.f & 2), main: c.f & 64 ? 1 : 0, stun: o.stun, shield: !!(c.f & 4) || o.shieldT > 0, shrink: o.shrinkT > 0, spd: c.spd, spin: o.spin, dt, steer: 0 });
    }
    if (V.boat) { // 보트: 물살과 물보라
      V.boat.tick(dt); const w = (me.yaw - (me.yaw0 == null ? me.yaw : me.yaw0)) / Math.max(0.001, dt); me.yaw0 = me.yaw; const sp = Math.hypot(me.vx, me.vz), fw = me.vx * Math.sin(me.yaw) + me.vz * Math.cos(me.yaw), go = !me.stun || me.stun.eff !== 'flip';
      V.boat.wake('me', me.x, me.y, me.z, me.yaw, fw > 0 && go ? sp : 0, me.h > 0.2); if (me.h < 0.2 && go) V.boat.splash({ x: me.x, y: me.y, z: me.z, h: me.yaw, vx: fw, vy: me.vx * Math.cos(me.yaw) - me.vz * Math.sin(me.yaw), w: clamp(w, -3, 3) }, dt, fast(me) || me.drift ? 1.5 : 1);
      for (const [uid, o] of V.others) { if (o.left) continue; const c = o.buf[o.buf.length - 1], p = o.km.g.position, y = p.y - o.km.boat.bob, air = ground(T, KM.nearest(T, p.x, p.z, o.ni, 4), p.x, y, p.z).h > 0; V.boat.wake(uid, p.x, y, p.z, c.yaw, c.spd, air); const D = Math.hypot(p.x - me.x, p.z - me.z); if (D < 60 && !air) V.boat.splash({ x: p.x, y, z: p.z, h: c.yaw, vx: c.spd, vy: 0, w: 0 }, dt, D < 25 ? 0.6 : 0.3); }
    }
    // 맵 장치 반짝이기
    if (V.gim) { V.gim.tex.forEach((x, i) => { x.offset.y = -(t / (i === 1 ? 700 : 420)) % 1; }); V.gim.rings.forEach((m, i) => m.material.color.setHSL(0.52 + 0.36 * (0.5 + 0.5 * Math.sin(t / 260 - i * 0.7)), 1, 0.62)); }
    // 상자 돌리기
    V.boxMeshes.forEach((m, i) => { const hid = (V.boxesHid[i] || 0) > t; m.visible = !hid; if (!hid) { m.rotation.y += dt * 1.6; m.rotation.x = 0.3; m.position.y = T.boxes[i].y + 1.3 + Math.sin(t / 300 + i) * 0.15; } });
    for (const [, hz] of V.hz) { if (hz.m.userData.bob) hz.m.userData.bob.position.y = 0.9 + Math.sin(t / 250 + hz.id) * 0.2; else hz.m.rotation.y += dt; }
    // 날아가는 것들
    V.fx = V.fx.filter((f) => {
      f.t += dt;
      const p = clamp(f.t / f.dur, 0, 1);
      let b = f.b;
      if (f.missile) {
        const tgt = f.to === S.me.id ? { x: me.x, y: me.y + 1, z: me.z } : f.to && V.others.get(f.to) ? V.others.get(f.to).km.g.position : null;
        b = tgt ? { x: tgt.x, y: tgt.y + 1, z: tgt.z } : { x: f.a.x + 40, y: f.a.y + 10, z: f.a.z };
      }
      const x = lerp(f.a.x, b.x, p), z = lerp(f.a.z, b.z, p), y = lerp(f.a.y, b.y, p) + Math.sin(p * Math.PI) * f.arc;
      if (f.missile) f.m.lookAt(x + (b.x - f.a.x) * 0.01, y, z + (b.z - f.a.z) * 0.01);
      f.m.position.set(x, y, z);
      if (p >= 1) { V.scene.remove(f.m); return false; }
      return true;
    });
    // 불꽃 입자
    for (let i = 0; i < V.sparkN; i++) {
      if (V.sparkLife[i] <= 0) { V.sparkPos[i * 3 + 1] = -999; continue; }
      V.sparkLife[i] -= dt;
      V.sparkVel[i * 3 + 1] -= 18 * dt;
      for (let k = 0; k < 3; k++) V.sparkPos[i * 3 + k] += V.sparkVel[i * 3 + k] * dt;
    }
    V.sparkGeo.attributes.position.needsUpdate = true;
    V.sparkMat.color.set(V.st.mode === 'speed' && me.gauge > 0.7 ? 0x7fe3ff : 0xffd34d);
    camera(dt, t);
    clearView();
    if (V.tn) { // 만화 모드: 뭉게 먼지, 따라오는 그림자, 속도선
      const sp = Math.hypot(me.vx, me.vz), k = clamp(sp / PH.max, 0, 1.5), puff = (x, y, z, yaw, vx, vz, s) => { const a = Math.random() < 0.5 ? 0.75 : -0.75; V.puffs.put([x - Math.sin(yaw) * 1.1 + Math.cos(yaw) * a, y + 0.2, z - Math.cos(yaw) * 1.1 - Math.sin(yaw) * a], [vx, vz], s); };
      if (!V.boat && V.phase === 'race' && !me.h && Math.random() < dt * (me.drift ? 26 : fast(me) ? 20 : sp > 4 && k < 0.6 ? 12 : k * 3)) puff(me.x, me.y, me.z, me.yaw, me.vx, me.vz, me.drift || fast(me) ? 1.15 : 0.8);
      for (const [, o] of V.others) if (!V.boat && o.km.g.visible && !o.left) { const c = o.buf[o.buf.length - 1], g = o.km.g.position; if (c && (c.f & 3) && Math.random() < dt * 14) puff(g.x, g.y, g.z, c.yaw, Math.sin(c.yaw) * c.spd, Math.cos(c.yaw) * c.spd, 1); }
      V.puffs.tick(dt); V.sky.dome.position.copy(V.camera.position); V.sun.sun.target.position.set(me.x + Math.sin(me.yaw) * 22, me.y, me.z + Math.cos(me.yaw) * 22); V.sun.sun.position.copy(V.sun.sun.target.position).addScaledVector(V.sun.d, 120); V.post.u.sp.value = lerp(V.post.u.sp.value, fast(me) ? 1 : clamp((k - 0.8) * 2, 0, 0.45), 1 - Math.exp(-dt * 6));
    }
    if (!V.heal(performance.now())) { if (V.post) V.post.render(V.renderer, V.scene, V.camera); else V.renderer.render(V.scene, V.camera); }
    pace(t);
    hudTick(t);
    audioTick();
  }
  // 초당 40장 아래가 4초 이어지면 그리는 점 수를 줄여요. 줄여도 안 빨라지면(절전 모드 등) 되돌려요
  function pace(t) {
    if (V.cool) { V.cool(); V.cool = null; }
    const f = V.fps || (V.fps = { at: t, n: 0, slow: 0 }), d = t - f.at; f.n++; if (document.hidden || d > 4000) { f.at = t; f.n = 0; f.slow = 0; return; } if (d < 2000) return;
    const v = f.n * 1000 / d, p = V.renderer.getPixelRatio(), set = (q) => { V.renderer.setPixelRatio(q); V.resize(); }; f.at = t; f.n = 0;
    if (f.was) { const was = f.was; f.was = 0; if (v < was * 1.1) { f.stop = true; set(f.old); return; } }
    f.slow = v < 40 ? f.slow + 1 : 0; if (V.tn && f.slow >= 2 && (f.stop || p <= 0.7) && V.sun.sun.castShadow) { V.sun.sun.castShadow = false; const k = [V.mine, ...[...V.others.values()].map((o) => o.km)].filter((q) => q.wing).map((q) => q.wing.warm(V.scene)); V.cool = () => k.forEach((q) => q()); } // 만화 모드에서 그래도 느리면 그림자를 꺼요
    if (f.stop || f.slow < 2 || p <= 0.7) return; f.slow = 0; f.was = v; f.old = p; set(Math.max(0.7, p * 0.75));
  }
  // 다른 카트가 땅에서 얼마나 떠 있는지, 하이퍼루프에서 얼마나 기울었는지
  function ground(T, n, x, y, z) {
    const along = clamp((x - n.s.x) * n.s.tx + (z - n.s.z) * n.s.tz, -KM.STEP, KM.STEP), tu = KM.tube(T, n.i + along / KM.STEP, n.lat), h = y - (n.s.y + n.s.slope * along + (tu ? tu.h : 0));
    return { h: h > 0.35 ? h : 0, roll: tu ? tu.roll : 0 };
  }
  function placeKart(km, x, y, z, yaw, slope, o) {
    const g = km.g;
    g.position.set(x, y, z);
    petFollow(km, x, y, z, yaw, o.dt || 0.016);
    const flip = o.stun && o.stun.eff === 'flip' ? 1 - o.stun.t / o.stun.max : 0;
    const trap = o.stun && o.stun.eff === 'trap';
    g.rotation.order = 'YXZ';
    g.rotation.set(-Math.atan(slope || 0), yaw + (o.stun && o.stun.eff === 'spin' ? o.spin : 0), o.roll || 0);
    if (km.sh) { const hh = o.h || 0; km.sh.position.y = 0.09 - hh; km.sh.material.opacity = 0.28 / (1 + hh * 0.35); } // 점프하면 그림자는 땅에 남아요
    km.body.rotation.set(flip ? -flip * Math.PI * 2 : o.h > 0.1 ? clamp(-(o.vy || 0) * 0.035, -0.35, 0.3) : 0, o.drift ? o.drift * 0.12 : 0, -(o.steer || 0) * 0.06 - (o.drift || 0) * 0.07);
    km.body.position.y = flip ? Math.sin(flip * Math.PI) * 3 : trap ? 1 + Math.sin(now() / 200) * 0.2 : 0;
    if (km.boat && V && V.boat) { const b = V.boat.bob(km, x, z, yaw, o); g.position.y += b.bob; if (!flip) { km.body.rotation.x += b.p; km.body.rotation.z += b.r - (o.steer || 0) * 0.07; } }
    km.bubble.visible = !!trap;
    km.shield.visible = !!o.shield;
    if (o.shield) km.shield.material.opacity = 0.2 + Math.sin(now() / 90) * 0.06;
    const s = o.shrink ? 0.6 : 1; g.scale.setScalar(lerp(g.scale.x, s, 0.2));
    if (km.wing) { km.wing.tick(o.main > 0, o.dt || 0.016, o.main > (km.main || 0) + 0.05); km.main = o.main; } km.flame.visible = !!o.boost && !(km.wing && km.wing.on);
    if (o.boost) { const fl = 0.8 + Math.random() * 0.5; km.flame.scale.set(1, 1, fl * (o.inst ? 0.6 : 1)); km.flameM.color.set(o.inst ? 0xfff07a : km.flameC === 'rainbow' ? new THREE.Color().setHSL((now() / 900) % 1, 0.9, 0.62) : km.flameC); }
    const spin = (o.spd || 0) * o.dt * 2.6;
    for (const w of km.wheels) w.children.forEach((c) => { c.rotation.x += spin; });
    if (km.wheels.length) { km.wheels[0].rotation.y = (o.steer || 0) * 0.4; km.wheels[1].rotation.y = (o.steer || 0) * 0.4; }
  }
  // 카메라 코앞에 온 것은 화면을 통째로 가려요(아이템 상자의 주황색 면 등). 가까워지면 작아지다가 숨어요
  function clearView() {
    const c = V.camera.position, s = (p, up) => clamp((Math.hypot(p.x - c.x, p.y + up - c.y, p.z - c.z) - 2.8) / 1.8, 0, 1);
    for (const m of V.boxMeshes) { if (!m.visible) continue; const k = clamp((m.position.distanceTo(c) - 4) / 3, 0, 1); m.visible = k > 0; if (k > 0) m.scale.setScalar(k); }
    for (const [, hz] of V.hz) hz.m.visible = s(hz.m.position, 0.9) > 0;
    for (const f of V.fx) f.m.visible = s(f.m.position, 0) > 0;
    for (const [, o] of V.others) if (o.km.g.visible && s(o.km.g.position, 0.9) <= 0) o.km.g.visible = false;
  }
  function camera(dt, t) {
    const me = V.me, cam = V.camera, T = V.T;
    if (V.phase === 'count' && t < V.goAt - 3000) {
      // 출발 전: 트랙을 빙 둘러봐요
      const k = clamp((t - V.introAt) / Math.max(1, V.goAt - 3000 - V.introAt), 0, 1);
      const a = me.yaw + Math.PI * (1 - k) * 1.2, r = lerp(26, 7, k);
      cam.position.set(me.x - Math.sin(a) * r, me.y + lerp(14, 2.8, k), me.z - Math.cos(a) * r);
      cam.lookAt(me.x, me.y + 1, me.z);
      cam.fov = 72; cam.updateProjectionMatrix();
      return;
    }
    // 카메라는 '달리는 방향'을 따라가요. 차체가 옆으로 돌아가도 화면이 같이 확 돌지 않고, 미끄러지는 각도가 보여요
    const fwd = me.vx * Math.sin(me.yaw) + me.vz * Math.cos(me.yaw);
    const vYaw = Math.hypot(me.vx, me.vz) > 3 && fwd > 0 ? Math.atan2(me.vx, me.vz) : me.yaw;
    const want = vYaw + angWrap(me.yaw - vYaw) * 0.3;
    me.camYaw += angWrap(want - me.camYaw) * (1 - Math.exp(-dt * (me.drift ? 4 : 6)));
    const boost = fast(me);
    const spd = Math.hypot(me.vx, me.vz);
    const cm = CAM[CFG.cam] || 1;
    const dist = (6.2 + clamp(spd / PH.max, 0, 1.4) * 1.0 + (boost ? 0.8 : 0)) * cm, hgt = 2.5 * (0.75 + 0.25 * cm);
    const fx = Math.sin(me.camYaw), fz = Math.cos(me.camYaw);
    const tx = me.x - fx * dist, tz = me.z - fz * dist, ty = me.y + hgt;
    const k = 1 - Math.exp(-dt * 10);
    cam.position.x = lerp(cam.position.x, tx, k); cam.position.z = lerp(cam.position.z, tz, k); cam.position.y = lerp(cam.position.y, ty, 1 - Math.exp(-dt * 6));
    if (me.shake > 0) { me.shake = Math.max(0, me.shake - dt); cam.position.x += (Math.random() - 0.5) * me.shake; cam.position.y += (Math.random() - 0.5) * me.shake; }
    const W = V.mine.wing, sk = W ? W.shake() * 0.5 : 0; if (sk) { cam.position.x += (Math.random() - 0.5) * sk; cam.position.y += (Math.random() - 0.5) * sk; } // 적룡 부스터의 흔들림
    cam.lookAt(me.x + fx * 4, me.y + 1.1, me.z + fz * 4);
    const fov = 70 + clamp(spd / PH.max, 0, 1.4) * 8 + (W && W.on ? W.fov() : boost ? 9 : 0);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 5)); cam.updateProjectionMatrix(); }
    void T;
  }
  function hudTick(t) {
    const H = V.H, me = V.me, st = V.st;
    if (!H) return;
    V.hudAt = V.hudAt || 0;
    if (V.phase === 'count' || (t < V.goAt + 900)) {
      const left = V.goAt - t;
      const txt = left > 3000 ? '' : left > 2000 ? '3' : left > 1000 ? '2' : left > 0 ? '1' : 'GO!';
      if (H.msg.dataset.v !== txt) { H.msg.dataset.v = txt; H.msg.textContent = txt; H.msg.className = 'kt-msg' + (txt ? ' on' : '') + (txt === 'GO!' ? ' go' : ''); if (txt) sfx(txt === 'GO!' ? 'go' : 'beep'); }
    } else if (H.msg.dataset.v && !me.fin && H.msg.dataset.v !== 'retire') { H.msg.dataset.v = ''; H.msg.textContent = ''; H.msg.className = 'kt-msg'; }
    if (!me.fin && V.endAt && V.endAt > t && !V.results) {
      const s = Math.ceil((V.endAt - t) / 1000), txt = s > 10 ? `${s}초 안에 들어오세요` : `리타이어까지 ${s}`;
      if (H.msg.textContent !== txt) { H.msg.dataset.v = 'retire'; H.msg.textContent = txt; H.msg.className = 'kt-msg on retire' + (s > 10 ? ' far' : ''); }
    }
    if (t - V.hudAt < (V.low ? 130 : 90)) return;
    V.hudAt = t;
    const n = V.nPlayers || st.players.length;
    const rank = V.myRank || 1;
    const put = (e, k, html) => { if (e.dataset.k !== k) { e.dataset.k = k; e.innerHTML = html; } }; // 바뀐 것만 다시 써요
    put(H.rank, rank + '/' + n, `<b>${rank}</b><i>/${n}</i>`);
    const lap = clamp(Math.floor(me.dist / V.T.N) + 1, 1, st.laps);
    H.lap.textContent = `LAP ${lap}/${st.laps}`;
    H.time.textContent = me.fin ? '🏁' : V.phase === 'race' ? fmtT(t - V.goAt) : '0:00.00';
    { const v = Math.round(Math.hypot(me.vx, me.vz) * KM.KMH); put(H.spd, String(v), `<b>${v}</b><i>km/h</i>`); }
    H.spd.classList.toggle('boost', fast(me));
    if (st.mode === 'speed') H.gauge.firstChild.style.width = Math.round(me.gauge * 100) + '%';
    H.lines.classList.toggle('on', fast(me));
    H.warn.textContent = V.lockT > 0 ? '🎯 미사일이 날아와요!' : me.wrongT > 1 ? '⛔ 역주행!' : '';
    const lost = V.phase === 'race' && !me.fin && !V.results && (me.wrongT > 1 || me.stuckT > 1.2); if (H.rs.classList.contains('big') !== lost) { H.rs.classList.toggle('big', lost); H.rs.lastChild.textContent = lost ? '트랙으로 돌아가기' : '복귀'; }
    H.warn.className = 'kt-warn' + (H.warn.textContent ? ' on' : '');
    if (V.lockT > 0) V.lockT -= 0.09;
    H.help.classList.toggle('off', V.phase === 'race' && t > V.goAt + 8000);
    // 순위표
    const rows = [{ uid: S.me.id, rank, k: V.mine.k, fin: me.fin }];
    for (const [uid, o] of V.others) if (!o.left) rows.push({ uid, rank: o.rank || 9, k: o.k, fin: o.fin });
    rows.sort((a, b) => a.rank - b.rank);
    const key = rows.map((r) => r.uid + ':' + r.rank + (r.fin ? 'f' : '')).join(',');
    if (H.board.dataset.k !== key) {
      H.board.dataset.k = key;
      fill(H.board, rows.map((r) => h('div', { class: r.uid === S.me.id ? 'me' : '' }, h('b', null, r.rank), h('i', { style: `background:${colOf(r.uid, r.k)}` }), h('span', null, r.uid === S.me.id ? '나' : nm(r.uid)), r.fin && h('em', null, '🏁'))));
    }
    if (H.team && !V.results) { // 지금 순위대로 끝나면 몇 대 몇인지
      const all = [{ team: teamOf(S.me.id), rank, fin: true }]; for (const [uid, o] of V.others) all.push({ team: teamOf(uid), rank: o.rank || 9, fin: !o.left });
      const ts = KM.teamScore(all), k = ts.score.join(':') + ts.win;
      if (H.team.dataset.k !== k) { H.team.dataset.k = k; fill(H.team, [0, 1].map((i) => h('span', { class: 't' + i + (ts.win === i ? ' up' : '') + (teamOf(S.me.id) === i ? ' mine' : '') }, h('i', null, KM.TEAMS[i].name), h('b', null, ts.score[i])))); }
    }
    drawMini();
    if (V.flashT > 0) { V.flashT -= 0.09; V.wrap.classList.toggle('kt-zap', V.flashT > 0); }
  }
  function audioTick() {
    const au = V.au; if (!au || muted) return;
    const me = V.me, spd = Math.hypot(me.vx, me.vz), boost = fast(me);
    const t = au.ac.currentTime;
    au.o1.frequency.setTargetAtTime(48 + spd * 3.4 + (boost ? 30 : 0), t, 0.05);
    au.o2.frequency.setTargetAtTime(49 + spd * 3.4 + (boost ? 30 : 0), t, 0.05);
    au.lp.frequency.setTargetAtTime(500 + spd * 40, t, 0.1);
    au.eng.gain.setTargetAtTime(V.results ? 0 : 0.11 + spd * 0.004, t, 0.1);
    au.skid.gain.setTargetAtTime(me.drift ? 0.06 : 0, t, 0.05);
  }
  function finishFx(rank, time) {
    flash('FINISH!', 'fin', 2600);
    sfx('lap');
    V.H.msg.dataset.v = 'fin';
    V.H.msg.className = 'kt-msg on fin'; V.H.msg.textContent = `${rank}등 · ${fmtT(time)}`;
  }

  // ---------- 결과 ----------
  function showResults(results) {
    if (!V) return;
    if (results) V.results = results;
    const list = V.results;
    const g = V.g;
    V.wrap.querySelector('.kt-res')?.remove();
    const myR = list && list.find((r) => r.uid === S.me.id), tw = V.st.team && V.st.teams;
    const box = h('div', { class: 'kt-res' },
      h('div', { class: 'kt-res-card' },
        h('h3', null, tw ? (myR && myR.win && !myR.left ? '🏆 우리 팀 승리!' : '🏁 상대 팀 승리') : myR && myR.rank === 1 && myR.time ? '🏆 우승!' : '🏁 레이스 끝!'),
        tw && h('div', { class: 'kt-ts' }, [0, 1].map((i) => h('span', { class: 't' + i + (tw.win === i ? ' up' : '') }, h('i', null, KM.TEAMS[i].name), h('b', null, tw.score[i])))),
        list ? h('ol', null, list.map((r) => h('li', { class: r.uid === S.me.id ? 'me' : '' },
          h('b', null, r.time ? r.rank : '-'), h('i', { style: `background:${colOf(r.uid, (V.st.players.find((p) => p.uid === r.uid) || {}).k || 0)}` }),
          h('span', null, r.uid === S.me.id ? '나' : nm(r.uid)), r.pts != null && h('u', null, `+${r.pts}점`), h('em', null, r.time ? fmtT(r.time) : r.left ? '나감' : '리타이어'))))
          : h('p', null, g.result || ''),
        rewardBox(),
        h('div', { class: 'g-row' },
          h('button', { class: 'btn-sm', onclick: () => again(g) }, '한 판 더 열기'),
          h('button', { class: 'btn-sm ghost', onclick: () => closeStage(true) }, KartLobby.isOpen() ? '로비로' : '채팅으로'))));
    V.wrap.append(box);
  }

  function stop() {
    PH = KM.PHYS;
    if (!V) return;
    cancelAnimationFrame(V.raf);
    removeEventListener('keydown', V.kd); removeEventListener('keyup', V.ku); removeEventListener('blur', V.blur);
    if (V.ro) V.ro.disconnect();
    if (V.au) { try { V.au.ac.close(); } catch { /* */ } }
    if (V.post) V.post.dispose(); if (V.tn) V.tn.dispose();
    if (V.renderer) { V.renderer.dispose(); V.renderer.forceContextLoss?.(); }
    for (const k of [V.mine, ...[...(V.others || new Map()).values()].map((o) => o.km)]) if (k && k.wing) k.wing.free();
    if (KS) KS.fresh();
    if (V.scene) V.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
    V.ready = false;
    V = null;
  }
  // ---------- 재화 · 차고 · 랭킹 ----------
  const W = { me: null, at: 0 };
  const fmtN = (n) => Number(n || 0).toLocaleString('ko-KR');
  async function loadMe(force) {
    if (!force && W.me && Date.now() - W.at < 15000) return W.me;
    try { W.me = await api('/api/kart/me'); W.at = Date.now(); } catch { /* 무시 */ }
    // 계정에 저장한 조작 설정을 처음 한 번 가져와요 (다른 기기에서 바꾼 것도 같이 써요)
    if (W.me && W.me.settings && !W.cfgSynced) { CFG = { ...DEF_CFG, ...W.me.settings }; saveCfg(false); }
    if (W.me) W.cfgSynced = true;
    return W.me;
  }
  // ---------- 랭크 ----------
  const badge = (t, cls) => h('img', { class: 'rk-b ' + (cls || ''), src: `/kart/rank/${t ? t.id : 'none'}.svg`, alt: t ? t.name : '배치 전', draggable: 'false' });
  const placing = (m) => !m || (m.place || 0) < KM.PLACE;
  const pips = (n, now) => h('div', { class: 'rk-p' }, Array.from({ length: KM.PLACE }, (_, i) => h('i', { class: (i < n ? 'on' : '') + (now && i === n - 1 ? ' now' : '') })));
  const rkBar = (from, to) => { const u = h('u', { style: `width:${from * 100}%` }); if (to !== from) setTimeout(() => { u.style.width = to * 100 + '%'; }, 500); return h('div', { class: 'rk-bar' }, u); };
  // 내 랭크 카드 (로비와 순위 창)
  function rankCard(m) {
    if (placing(m)) { const n = (m && m.place) || 0; return h('div', { class: 'rk-c', style: '--tc:#7C86A0' }, badge(null), h('div', null, h('b', null, `배치전 ${n}/${KM.PLACE}`), pips(n), h('i', null, `${KM.PLACE - n}판만 더 달리면 내 랭크가 정해져요`))); }
    const b = KM.tierBar(m.rp); return h('div', { class: 'rk-c', style: `--tc:${b.t.c}` }, badge(b.t), h('div', null, h('b', null, b.t.name, h('em', null, `${m.rp} RP`)), rkBar(b.p, b.p), h('i', null, b.n ? `${b.n.name}까지 ${b.left} RP` : '가장 높은 랭크예요!')));
  }
  const ladder = (m) => h('div', { class: 'rk-l' }, KM.TIERS.map((x) => h('span', { class: !placing(m) && KM.tierOf(m.rp) === x ? 'on' : '', style: `--tc:${x.c}` }, badge(x), h('b', null, x.name), h('i', null, x.rp ? `${x.rp}` : '0'))));
  // 경기가 끝나고 랭크가 움직이는 모습
  function rankMove(r) {
    if (r.place < KM.PLACE) return h('div', { class: 'rk-c', style: '--tc:#7C86A0' }, badge(null), h('div', null, h('b', null, `배치전 ${r.place}/${KM.PLACE}`), pips(r.place, true), h('i', null, `${KM.PLACE - r.place}판 남았어요`)));
    const b = KM.tierBar(r.rp), a = KM.tierBar(r.rp - r.drp), same = a.t === b.t;
    if (r.done) return h('div', { class: 'rk-c done', style: `--tc:${b.t.c}` }, badge(b.t, 'rk-pop'), h('div', null, h('i', null, '배치전 끝! 내 랭크는'), h('b', null, b.t.name, h('em', null, `${r.rp} RP`)), rkBar(0, b.p)));
    return h('div', { class: 'rk-c' + (same ? '' : ' done'), style: `--tc:${b.t.c}` }, badge(b.t, same ? '' : 'rk-pop'), h('div', null, h('b', null, b.t.name, h('em', { class: r.drp >= 0 ? 'up' : 'down' }, `${r.drp >= 0 ? '+' : ''}${r.drp} RP`)), rkBar(same ? a.p : r.drp >= 0 ? 0 : 1, b.p), h('i', null, !same ? (r.drp > 0 ? `🎉 ${b.t.name}(으)로 올라갔어요!` : `${b.t.name}(으)로 내려왔어요. 다시 올라가 봐요!`) : b.n ? `${b.n.name}까지 ${b.left} RP` : `${r.rp} RP`)));
  }
  function rewardBox() {
    const rw = V && (V.rewards || V.st.rewards), r = rw && rw[S.me.id];
    if (!r) return null;
    loadMe(true);
    return h('div', { class: 'kt-rw' }, r.drp != null && rankMove(r),
      h('div', { class: 'kt-rw-row' }, r.coins > 0 && h('b', null, `🪙 +${r.coins}`), r.gems > 0 && h('b', null, `💎 +${r.gems}`), r.bat > 0 && h('b', null, `🔋 +${r.bat}`),
        ),
      (r.notes || []).map((n) => h('p', null, n)));
  }
  // 막대 길이: 카트들 사이에서 어느 정도인지 (lo~hi 범위를 15~100%로)
  const RANGE = { spd: [0.99, 1.07], acc: [0.97, 1.07], turn: [0.96, 1.06], gauge: [0.99, 1.1], boost: [0.99, 1.1], weight: [0.75, 1.42], drift: [0.78, 1.3] };
  const statBar = (label, key, v, word) => h('div', { class: 'kt-st' }, h('span', null, label),
    h('i', null, h('u', { style: `width:${Math.round(15 + 85 * clamp((v - RANGE[key][0]) / (RANGE[key][1] - RANGE[key][0]), 0, 1))}%` })), h('em', null, word || ''));
  // 카트 이름표: 등급과 종류
  const kartTags = (k) => { const R = k.rar && KartGacha.RAR[k.rar], c = KM.CLS[k.cls]; return h('span', { class: 'kt-tags' }, R && h('em', { style: `--c:${R.c}` }, R.n), h('em', { class: 'c', style: `--c:${c.c}` }, `${c.icon} ${c.name}`)); };
  const kartStats = (k) => [statBar('속도', 'spd', k.spd), statBar('가속', 'acc', k.acc), statBar('핸들', 'turn', k.turn), statBar('게이지', 'gauge', k.gauge), statBar('부스터', 'boost', k.boost || 1),
    statBar('몸싸움', 'weight', k.weight, KM.weightWord(k.weight)), statBar('드리프트', 'drift', k.drift, KM.driftWord(k.drift))];
  let garTab = 'own';
  async function openGarage(tab0) {
    if (typeof tab0 === 'string') garTab = tab0;
    await loadMe(true);
    let sel = null; const pv = decoPreview();
    const act = async (url, k, msg) => { try { W.me = await api(url, { kart: k.id }); W.at = Date.now(); toast(msg); refreshSheet(); } catch (ex) { toast(ex.message); } };
    const TABS = [['own', '내 카트'], ['all', '전체'], ...Object.entries(KM.CLS).map(([k, c]) => [k, `${c.icon} ${c.name}`])], ORD = { B: 0, L: 1, E: 2, R: 3 };
    const draw = () => {
      const m = W.me;
      if (!m) return h('p', null, '정보를 불러오지 못했어요.');
      const own = new Set(m.owned), list = KM.KARTS.filter((k) => (garTab === 'own' ? own.has(k.id) : garTab === 'all' || k.cls === garTab)).sort((a, b) => (ORD[a.rar] ?? 4) - (ORD[b.rar] ?? 4)), k = list.find((x) => x.id === sel) || list.find((x) => x.id === m.equipped) || list[0]; sel = k && k.id;
      if (k) pv.look = { ...(m.look || {}), kart: k.id };
      const button = () => {
        if (m.equipped === k.id) return h('button', { type: 'button', class: 'kt-gb on', disabled: true }, '장착 중');
        if (own.has(k.id)) return h('button', { type: 'button', class: 'kt-gb', onclick: () => act('/api/kart/equip', k, '장착했어요!') }, '장착');
        if (k.g) return k.g === 'boss' && !KartGacha.open() ? h('button', { type: 'button', class: 'kt-gb', disabled: true }, '기간 끝') : h('button', { type: 'button', class: 'kt-gb buy', onclick: () => { closeSheet(); KartCenter.open(k.g === 'boss' ? 'boss' : 'normal'); } }, '🔑 뽑으러 가기');
        if (k.need && Math.max(m.rp, m.bestRp || 0) < k.need) return h('button', { type: 'button', class: 'kt-gb', disabled: true }, `🔒 ${KM.tierOf(k.need).name} 이상`);
        const cost = k.price.gem ? `💎 ${k.price.gem}` : `🪙 ${fmtN(k.price.coin)}`;
        return h('button', { type: 'button', class: 'kt-gb buy' + (k.price.gem ? ' gem' : ''), onclick: () => { if (confirm(`'${k.name}'을(를) ${cost}에 살까요?`)) act('/api/kart/buy', k, `'${k.name}' 구매 완료! 바로 장착했어요.`); } }, cost);
      };
      const ab = k ? KM.abilText(k.id) : [];
      return [
        h('div', { class: 'kt-gh' }, h('span', { class: 'kt-coin' }, '🪙 ' + fmtN(m.coins)), h('span', { class: 'kt-gem' }, '💎 ' + fmtN(m.gems)), h('span', { class: 'kt-bat' }, '🔋 ' + fmtN(m.bank.bat)),
          h('button', { type: 'button', class: 'kt-charge', onclick: () => { closeSheet(); KartCenter.open(); } }, '🔑 카트 센터')),
        h('div', { class: 'kt-dtabs' }, TABS.map(([id, l]) => h('button', { type: 'button', class: garTab === id ? 'on' : '', onclick: () => { garTab = id; refreshSheet(); } }, id === 'own' ? `${l} ${own.size}/${KM.KARTS.length}` : l))),
        garTab !== 'own' && garTab !== 'all' && h('p', { class: 'kt-gnote' }, KM.CLS[garTab].desc),
        k && h('div', { class: 'kt-gd' }, h('div', { class: 'kt-gdv' }, pv.el), h('div', { class: 'kt-gi' }, h('b', null, k.name), kartTags(k), h('i', null, k.desc),
          ab.length > 0 && h('div', { class: 'kt-ab' }, h('strong', null, '아이템전 특별 능력'), ab.map((x) => h('span', null, x))), kartStats(k), button(), m.admin && k.id !== 'basic' && h('button', { type: 'button', class: 'kt-gb kt-grant', onclick: () => openGrant(k) }, '🎁 이 카트 주기'))),
        h('div', { class: 'kt-gg' }, list.map((x) => h('button', { type: 'button', class: 'kt-gt' + (x.id === sel ? ' on' : '') + (own.has(x.id) ? '' : ' no'), style: `--c:${x.rar ? KartGacha.RAR[x.rar].c : '#9aa3bd'}`, onclick: () => { sel = x.id; refreshSheet(); } },
          h('img', { src: `/kart/shot/${x.id}.webp`, alt: '', loading: 'lazy' }), h('b', null, x.name), h('i', null, KM.CLS[x.cls].icon), m.equipped === x.id && h('u', null, '장착'))))
      ];
    };
    openSheet('🏁 차고 · 카트 상점', draw, 'kt-gsheet');
  }
  // 운영자: 카트 주기·돌려받기
  function openGrant(k) {
    let q = '';
    const go = async (u, take) => { if (!confirm(`${u.nickname} 님${take ? `의 '${k.name}'을(를) 돌려받을까요?` : `에게 '${k.name}'을(를) 줄까요?`}`)) return; try { await api('/api/kart/grant', { user: u.id, kart: k.id, take }); toast(take ? '돌려받았어요.' : '줬어요!'); } catch (ex) { toast(ex.message); } };
    openSheet(`🎁 ${k.name} 주기`, () => [
      h('input', { class: 'kt-gq', type: 'search', placeholder: '이름 찾기', value: q, oninput: (e) => { q = e.target.value; const v = q.trim().toLowerCase(); for (const r of e.target.nextSibling.children) r.hidden = !r.dataset.n.includes(v); } }),
      h('div', { class: 'kt-gu' }, [...S.users.values()].map((u) => h('div', { 'data-n': `${u.nickname} ${u.username || ''}`.toLowerCase() }, h('b', null, u.nickname), h('button', { type: 'button', class: 'kt-gb', onclick: () => go(u, false) }, '주기'), h('button', { type: 'button', class: 'kt-gb', onclick: () => go(u, true) }, '돌려받기'))))
    ], 'sheet-sm');
  }
  // ---------- 🎨 꾸미기 · 펫 ----------
  const DECO_TABS = [['paint', '🎨 도색'], ['wheel', '🛞 휠'], ['sticker', '⭐ 스티커'], ['flame', '🔥 불꽃'], ['pet', '🐶 펫'], ['fly', '🦉 플라잉펫']];
  const hex = (v) => '#' + Number(v).toString(16).padStart(6, '0');
  const price = (it) => (!it.price ? '🔑 대장 센터' : it.price.gem ? `💎 ${it.price.gem}` : `🪙 ${fmtN(it.price.coin)}`);
  // 3D 미리보기: 장착한 것 + 지금 눌러 본 것을 빙글빙글 돌려서 보여 줘요
  function decoPreview() {
    const el = h('div', { class: 'kt-pv' }, h('div', { class: 'kt-spin' }));
    const pv = { el, look: null, km: null };
    loadLibs().then(() => {
      if (!el.isConnected && !el.parentNode) { /* 아직 안 붙었어도 만들어 둬요 */ }
      let r;
      try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.debug.checkShaderErrors = false; } catch { fill(el, h('i', null, '이 기기에서는 3D 미리보기를 볼 수 없어요')); return; }
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.outputColorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 2, 0.1, 100);
      sc.add(new THREE.HemisphereLight(0xffffff, 0x8890aa, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(4, 8, 6); sc.add(dl);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(3.6, 40), new THREE.MeshBasicMaterial({ color: 0xE9ECF5 })); floor.rotation.x = -Math.PI / 2; sc.add(floor);
      cam.position.set(0, 3.4, 7.6); cam.lookAt(0, 1.0, 0);
      fill(el, r.domElement);
      let a = 0.6, last = now();
      const loop = () => {
        if (!el.isConnected) { r.dispose(); return; }
        requestAnimationFrame(loop);
        const t = now(), dt = Math.min(0.05, (t - last) / 1000); last = t;
        const w = el.clientWidth, hh = el.clientHeight;
        if (w && (r.domElement.width !== Math.round(w * r.getPixelRatio()))) { r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); }
        const want = JSON.stringify(pv.look);
        if (want !== pv.lookKey) {
          pv.lookKey = want;
          if (pv.km) { sc.remove(pv.km.g); if (pv.km.petM) sc.remove(pv.km.petM); if (pv.km.flyM) sc.remove(pv.km.flyM); }
          pv.km = kartMesh('#E5484D', pv.look); sc.add(pv.km.g); if (pv.km.petM) sc.add(pv.km.petM); if (pv.km.flyM) sc.add(pv.km.flyM);
        }
        a += dt * 0.6;
        if (pv.km) {
          // 미리보기에선 카트가 제자리에서 돌고, 펫은 옆에 앉아 있어요
          pv.km.g.rotation.y = a; pv.km.flame.visible = true; pv.km.flame.scale.set(1, 1, 0.8 + Math.random() * 0.4);
          pv.km.flameM.color.set(pv.km.flameC === 'rainbow' ? new THREE.Color().setHSL((t / 900) % 1, 0.9, 0.62) : pv.km.flameC);
          if (pv.km.petM) { pv.km.petM.position.set(Math.sin(a + 2.2) * 2.3, 0, Math.cos(a + 2.2) * 2.3); pv.km.petM.rotation.y = a + 2.2 + Math.PI / 2; pv.km.petM.children[0].position.y = Math.abs(Math.sin(t / 260)) * 0.12; }
          if (pv.km.flyM) { pv.km.flyM.position.set(Math.sin(a - 0.4) * 0.6, 3.0 + Math.sin(t / 450) * 0.2, Math.cos(a - 0.4) * 0.6); pv.km.flyM.rotation.y = a; }
        }
        r.render(sc, cam);
      };
      loop();
    });
    return pv;
  }
  async function openDeco(startTab) {
    await loadMe(true);
    let tab = startTab || 'paint', trying = null;
    const pv = decoPreview();
    const curLook = () => { const m = W.me || {}; const lk = { ...(m.look || {}), kart: m.equipped || 'basic' }; if (trying) lk[trying.slot] = trying.id; return lk; };
    const act = async (url, body, msg) => {
      try { W.me = await api(url, body); W.at = Date.now(); trying = null; toast(msg); refreshSheet(); }
      catch (ex) { toast(ex.message); }
    };
    const draw = () => {
      const m = W.me;
      if (!m) return h('p', null, '정보를 불러오지 못했어요.');
      pv.look = curLook();
      const own = new Set(m.items || []), on = (m.look || {})[tab];
      const list = tab === 'pet' || tab === 'fly' ? KM.PETS.filter((x) => x.slot === tab) : KM.DECOS.filter((x) => x.slot === tab);
      const swatch = (it) => (it.slot === 'paint' || it.slot === 'wheel' ? h('span', { class: 'kt-dsw' + (it.glow ? ' glow' : ''), style: `--sw:${hex(it.v)}` })
        : it.slot === 'flame' ? h('span', { class: 'kt-dsw flame', style: it.v === 'rainbow' ? '--sw:conic-gradient(#f55,#fd5,#5f8,#5af,#a5f,#f55)' : `--sw:${hex(it.v)}` })
          : h('span', { class: 'kt-dsw ic' }, it.v && it.slot === 'sticker' ? it.v : it.icon));
      return [
        h('div', { class: 'kt-gh' }, h('span', { class: 'kt-coin' }, '🪙 ' + fmtN(m.coins)), h('span', { class: 'kt-gem' }, '💎 ' + fmtN(m.gems)),
          h('button', { type: 'button', class: 'kt-charge', onclick: openCharge }, '💎 충전')),
        pv.el,
        trying && !own.has(trying.id) && h('p', { class: 'kt-try' }, `미리 보는 중: ${trying.name}`),
        h('div', { class: 'kt-dtabs' }, DECO_TABS.map(([k, l]) => h('button', { type: 'button', class: tab === k ? 'on' : '', onclick: () => { tab = k; trying = null; refreshSheet(); } }, l))),
        (tab === 'pet' || tab === 'fly') && h('p', { class: 'kt-gnote' }, tab === 'pet'
          ? '펫은 카트 뒤를 졸졸 따라 달려요. 아이템전에서 공격을 막아 주거나 코인을 더 받게 해 줘요. (랭크전에서는 막기 효과가 꺼져요)'
          : '플라잉펫은 카트 위에 둥실 떠서 따라와요. 부스터가 아주 조금 길어져요. (랭크전에서는 성능 효과가 꺼지고 코인 보너스만 남아요)'),
        h('div', { class: 'kt-deco' },
          h('div', { class: 'kt-dc' + (!on ? ' on' : '') }, h('span', { class: 'kt-dsw ic' }, '✖️'), h('b', null, tab === 'pet' || tab === 'fly' ? '데려가지 않기' : '기본'),
            h('button', { type: 'button', class: 'kt-gb' + (!on ? ' on' : ''), disabled: !on, onclick: () => act('/api/kart/item/equip', { slot: tab, item: null }, '기본으로 바꿨어요.') }, !on ? '사용 중' : '사용')),
          list.map((it) => {
            const has = own.has(it.id), using = on === it.id;
            return h('div', { class: 'kt-dc' + (using ? ' on' : '') + (!it.price || it.price.gem ? ' premium' : '') + (trying && trying.id === it.id ? ' try' : ''),
              onclick: (e) => { if (e.target.closest('button')) return; trying = has ? null : it; refreshSheet(); } },
              swatch(it), h('b', null, it.name), it.desc && h('i', null, it.desc),
              using ? h('button', { type: 'button', class: 'kt-gb on', disabled: true }, '장착 중')
                : has ? h('button', { type: 'button', class: 'kt-gb', onclick: () => act('/api/kart/item/equip', { slot: tab, item: it.id }, `'${it.name}' 장착!`) }, '장착')
                  : !it.price ? h('button', { type: 'button', class: 'kt-gb buy', disabled: !KartGacha.open(), onclick: () => { closeSheet(); KartCenter.open('boss'); } }, KartGacha.open() ? price(it) : '기간 끝')
                  : h('button', { type: 'button', class: 'kt-gb buy' + (it.price.gem ? ' gem' : ''), onclick: () => { if (confirm(`'${it.name}'을(를) ${price(it)}에 살까요?`)) act('/api/kart/item/buy', { item: it.id }, `'${it.name}' 구매 완료! 바로 장착했어요.`); } }, price(it)));
          }))
      ];
    };
    openSheet('🎨 꾸미기 · 펫', draw);
  }

  // ---------- ⚙️ 조작 설정 ----------
  function cfgChanged() {
    saveCfg();
    if (V && V.me && V.mine) { PH = makePH(V.mine.look); V.keymap = null; if (V.H && isTouch()) touchPad(); }
  }
  function openSettings() {
    let sel = null, listening = null;
    const slider = (label, key, lo, hi, step, fmt, hint) => {
      const out = h('em', null, fmt(CFG[key]));
      const inp = h('input', { type: 'range', min: lo, max: hi, step, value: CFG[key] });
      inp.addEventListener('input', () => { CFG[key] = Number(inp.value); out.textContent = fmt(CFG[key]); cfgChanged(); });
      return h('label', { class: 'kt-set' }, h('span', null, h('b', null, label), hint && h('i', null, hint)), inp, out);
    };
    const toggle = (label, key, hint) => h('label', { class: 'kt-set tg' }, h('span', null, h('b', null, label), hint && h('i', null, hint)),
      h('input', { type: 'checkbox', checked: !!CFG[key], onchange: (e) => { CFG[key] = e.target.checked; cfgChanged(); refreshSheet(); } }));
    const seg = (opts, key) => h('div', { class: 'kt-seg3' }, opts.map(([v, l]) => h('button', { type: 'button', class: CFG[key] === v ? 'on' : '', onclick: () => { CFG[key] = v; cfgChanged(); refreshSheet(); } }, l)));
    // 버튼 편집: 끌어서 옮기고, 고른 버튼의 크기를 바꿔요
    const editor = () => {
      const lay = padLayout('item'), ratio = Math.max(1.3, Math.min(2.2, innerWidth / Math.max(1, innerHeight) > 1 ? innerWidth / innerHeight : 16 / 9));
      const stage = h('div', { class: 'kt-ed', style: `aspect-ratio:${ratio}` });
      const toCustom = () => { if (CFG.layout !== 'custom') { CFG.custom = {}; for (const id in lay) CFG.custom[id] = { ...lay[id] }; if (CFG.autoGas && !CFG.custom.up) CFG.custom.up = { x: 0.6, y: 0.76, s: 1 }; CFG.layout = 'custom'; } };
      const overlaps = () => {
        const bs = [...stage.querySelectorAll('.kt-pad')], rs = bs.map((b) => b.getBoundingClientRect());
        bs.forEach((b, i) => b.classList.toggle('bad', rs.some((r, j) => j !== i && Math.hypot(r.x + r.width / 2 - rs[i].x - rs[i].width / 2, r.y + r.height / 2 - rs[i].y - rs[i].height / 2) < (r.width + rs[i].width) / 2 - 2)));
      };
      for (const id in lay) {
        const b = padButton(id, lay[id], 'item');
        if (sel === id) b.classList.add('sel');
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault(); sel = id; stage.querySelectorAll('.kt-pad').forEach((x) => x.classList.toggle('sel', x === b));
          try { b.setPointerCapture(e.pointerId); } catch { /* */ }
          const r = stage.getBoundingClientRect();
          const mv = (ev) => {
            toCustom();
            const snap = (v) => Math.round(clamp(v, 0.04, 0.96) * 50) / 50; // 2% 격자에 붙어요
            const x = snap((ev.clientX - r.left) / r.width), y = snap((ev.clientY - r.top) / r.height);
            CFG.custom[id] = { ...(CFG.custom[id] || { s: 1 }), x, y };
            b.style.left = x * 100 + '%'; b.style.top = y * 100 + '%'; overlaps();
          };
          const up = () => { b.removeEventListener('pointermove', mv); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up); cfgChanged(); refreshSheet(); };
          b.addEventListener('pointermove', mv); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
        });
        stage.append(b);
      }
      // 미리보기 버튼 크기는 실제 화면(가로로 눕힌 폰) 대비 비율로 줄여서 보여 줘요
      requestAnimationFrame(() => { stage.style.setProperty('--k', String(stage.clientWidth / Math.max(innerWidth, innerHeight, 640))); overlaps(); });
      const cur = sel && lay[sel];
      return h('div', null, stage,
        cur ? h('label', { class: 'kt-set' }, h('span', null, h('b', null, `'${PAD_BTNS[sel][0]}' 버튼 크기`)),
          h('input', { type: 'range', min: 70, max: 150, step: 5, value: Math.round((cur.s || 1) * 100), oninput: (e) => { toCustom(); CFG.custom[sel] = { ...CFG.custom[sel], s: Number(e.target.value) / 100 }; e.target.nextSibling.textContent = e.target.value + '%'; const b = stage.querySelector(`[data-id="${sel}"]`); if (b) b.style.setProperty('--ps', ((CFG.btnSize || 100) / 100) * (Number(e.target.value) / 100)); overlaps(); cfgChanged(); } }),
          h('em', null, Math.round((cur.s || 1) * 100) + '%'))
          : h('p', { class: 'kt-gnote' }, '버튼을 끌어서 옮기고, 버튼을 누르면 그 버튼 크기만 따로 바꿀 수 있어요. 빨갛게 보이면 버튼끼리 겹친 거예요.'));
    };
    const keyRow = (a) => h('div', { class: 'kt-key-r' }, h('span', null, a[1]),
      h('button', { type: 'button', class: 'kt-kb' + (listening === a[0] ? ' on' : ''), onclick: () => { listening = listening === a[0] ? null : a[0]; refreshSheet(); } },
        listening === a[0] ? '바꿀 키를 누르세요…' : keysOf(a).map(keyName).join(' / ')));
    const onKeyBind = (e) => {
      if (!listening) return;
      if (!S.sheet || !S.sheet.overlay.isConnected) { removeEventListener('keydown', onKeyBind, true); return; }
      if (e.code === 'Escape') { listening = null; refreshSheet(); e.preventDefault(); e.stopPropagation(); return; }
      e.preventDefault(); e.stopPropagation();
      // 다른 동작이 쓰던 키면 그 동작은 기본 키로 돌아가요
      for (const a of ACTIONS) if (a[0] !== listening && keysOf(a).includes(e.code)) delete CFG.keys[a[0]];
      CFG.keys = { ...(CFG.keys || {}), [listening]: e.code };
      listening = null; cfgChanged(); refreshSheet();
    };
    addEventListener('keydown', onKeyBind, true);
    const draw = () => [
      h('div', { class: 'kt-sec' }, h('h3', null, '🎮 운전 감도'),
        slider('조향 감도', 'steer', 1, 10, 1, (v) => v, '방향키를 눌렀을 때 도는 빠르기'),
        slider('드리프트 감도', 'drift', 1, 10, 1, (v) => v, '높을수록 확 꺾이고, 낮을수록 부드럽게 꺾여요'),
        slider('드리프트 복원력', 'restore', 1, 10, 1, (v) => v, '반대 방향키(카운터)로 차체가 펴지는 빠르기')),
      h('div', { class: 'kt-sec' }, h('h3', null, '📷 화면'),
        h('div', { class: 'kt-set' }, h('span', null, h('b', null, '카메라 거리'), h('i', null, '멀수록 시야가 넓어요'))),
        seg([['near', '가까움'], ['mid', '보통'], ['far', '멀리']], 'cam'),
        toggle('진동', 'vib', '순간 부스터 성공, 충돌, 공격 맞았을 때 짧게 (휴대폰)')),
      h('div', { class: 'kt-sec' }, h('h3', null, '📱 터치 조작'),
        toggle('자동 가속', 'autoGas', '켜면 가속 버튼이 사라지고, 드리프트 버튼을 뗄 때 순간 부스터가 나가요'),
        toggle('자동 조향 보조', 'assist', '손을 떼면 트랙 가운데 쪽으로 살짝 도와줘요. 초보 추천 · 랭크전에서는 꺼져요'),
        slider('버튼 크기', 'btnSize', 70, 150, 5, (v) => v + '%'),
        slider('버튼 투명도', 'btnAlpha', 20, 100, 5, (v) => v + '%', '낮을수록 트랙이 잘 보여요'),
        h('div', { class: 'kt-set' }, h('span', null, h('b', null, '버튼 배치'))),
        h('div', { class: 'kt-seg3 four' }, [...Object.entries(PRESETS).map(([k, v]) => [k, v.name]), ['custom', '커스텀']].map(([k, l]) =>
          h('button', { type: 'button', class: CFG.layout === k ? 'on' : '', onclick: () => { if (k === 'custom' && !CFG.custom) { const lay = padLayout('item'); CFG.custom = lay; } CFG.layout = k; sel = null; cfgChanged(); refreshSheet(); } }, l))),
        editor()),
      h('div', { class: 'kt-sec' }, h('h3', null, '⌨️ 키보드 (키 다시 지정)'), h('p', { class: 'kt-gnote' }, '버튼을 누르고 쓰고 싶은 키를 누르세요. 태블릿에 키보드를 연결했을 때도 써요.'),
        ACTIONS.map(keyRow)),
      h('button', { type: 'button', class: 'kt-xb kt-reset', onclick: () => { if (!confirm('조작 설정을 모두 기본값으로 되돌릴까요?')) return; CFG = { ...DEF_CFG, keys: {} }; sel = null; cfgChanged(); refreshSheet(); } }, '↺ 기본값으로 되돌리기')
    ];
    openSheet('⚙️ 조작 설정', draw);
  }

  function openCharge() {
    openSheet('💎 젬 충전', () => [
      h('p', { class: 'kt-gnote' }, '젬 결제(현금 충전)는 아직 준비 중이에요. 지금은 이렇게 모을 수 있어요:'),
      h('ul', { class: 'kt-earn' },
        h('li', null, '오늘의 첫 레이스: 💎 5'),
        h('li', null, '랭크전 1등: 💎 3'),
        h('li', null, '랭크전에서 새 랭크 첫 달성: 💎 50')),
      h('p', { class: 'kt-gnote' }, '카트를 뽑는 건전지는 이렇게 모아요:'), h('ul', { class: 'kt-earn' }, KartGacha.WHERE.map(([i, n, t]) => h('li', null, `${i} ${n}: ${t}`)))
    ], 'sheet-sm');
  }
  // 관리자: 랭크 바로잡기
  function fixRank(r) {
    openSheet(`${r.nickname} 님 랭크 바꾸기`, () => [h('p', { class: 'kt-gnote' }, `지금 ${KM.tierOf(r.rp).name} ${r.rp}점 · ${r.games}판 ${r.wins}승. 고른 랭크의 시작 점수로 바뀌어요.`),
      ...KM.TIERS.map((t) => h('button', { type: 'button', class: 'kt-gb', style: 'width:100%;height:42px;margin-top:8px', onclick: async () => { try { await api('/api/kart/rank', { user: r.userId, tier: t.id }); toast(`${r.nickname} 님을 ${t.name}(으)로 바꿨어요.`); openRanking(); } catch (ex) { toast(ex.message); } } }, `${t.icon} ${t.name}`))], 'sheet-sm');
  }
  async function openRanking() {
    let data = null;
    try { data = await api('/api/kart/ranking'); } catch (ex) { return toast(ex.message); }
    W.me = data.me; W.at = Date.now();
    openSheet('🏆 랭크전 순위', () => {
      const m = data.me;
      return [
        rankCard(m),
        h('p', { class: 'kt-gnote' }, m.rank ? `전체 ${m.rank}위 · ${m.rankedGames}판 ${m.rankedWins}승` : '배치전을 마치면 순위에 올라가요.'),
        ladder(m),
        data.list.length ? h('ol', { class: 'kt-rlist' }, data.list.map((r) => {
          const rt = KM.tierOf(r.rp);
          return h('li', { class: r.userId === S.me.id ? 'me' : '' }, h('b', null, r.rank), h('span', null, r.nickname),
            h('em', { style: `color:${rt.c}` }, badge(rt), `${rt.name} ${r.rp}`), h('i', null, `${r.games}판 ${r.wins}승`), m.admin && h('button', { type: 'button', class: 'kt-rfix', onclick: () => fixRank(r) }, '바꾸기'));
        })) : h('p', { class: 'kt-gnote' }, '아직 순위가 없어요. 첫 랭크전의 주인공이 되어 보세요!')
      ];
    });
  }

  // 로비(kart-lobby.js)가 같이 쓰는 것
  const lib = async () => { await loadLibs(); return THREE; };
  return { kartTags, kartStats, setMe: (m) => { W.me = m; W.at = Date.now(); }, KS: () => KS, sfxOff: () => muted, debug: () => V, toon: (v) => { if (v != null) { toonOn = !!v; try { localStorage.setItem('kart-toon', v ? '1' : '0'); } catch { /* */ } } return toonOn; }, view, stop, on, lib, kartMesh, loadMe, me: () => W.me, rankCard, ladder, badge, placing, reset, openGarage, openRanking, openCharge, openDeco, openSettings, alive: () => !!(V && V.st && !V.results && V.g.status === 'playing'), press };
})();
