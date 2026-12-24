'use strict';
/* 🏁 디톡 레이서 R (DTalk Racer Reality) — 진짜 차처럼 달리는 산길 고개 타임어택.
   디톡 레이서(카트)와는 다른 게임이에요. 타이어 미끄러짐을 계산하는 물리로 그립 주행과 드리프트를 해요.
   코스·차·기록 검사는 rrmap.js(RRMap)를 서버와 같이 써요. app.js의 h, fill, api, toast, S를 같이 써요. */
const RR = (() => {
  const M = window.RRMap;
  let THREE = null;
  let G = null; // 지금 달리는 판
  let root = null; // 화면 전체
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const angWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const now = () => performance.now();
  const isTouch = () => DTouch.on();
  addEventListener('dt-touch', () => { if (G && G.wrap && G.kd && isTouch()) pads(); }); // 디벗: 달리는 중에 화면을 누르면 버튼이 나와요
  const hex = (v) => '#' + Number(v).toString(16).padStart(6, '0');

  // ----- 설정 (이 기기에 저장) -----
  const DEF = { course: 'p12', car: 'swan', paint: null, cam: 'chase', ghost: 'me', assist: true, low: null, tilt: false, mute: false };
  let CFG = { ...DEF };
  try { CFG = { ...DEF, ...JSON.parse(localStorage.getItem('rr-cfg') || '{}') }; } catch { /* 기본값 */ }
  if (CFG.low == null) CFG.low = DPerf.weak();
  const save = () => { try { localStorage.setItem('rr-cfg', JSON.stringify(CFG)); } catch { /* */ } };
  const paintOf = () => (CFG.paint != null ? CFG.paint : M.carOf(CFG.car).color);

  async function libs() { if (!THREE) THREE = await import('/vendor/three/build/three.module.js'); }

  // =========================================================
  //  메뉴
  // =========================================================
  function open() {
    if (root) return;
    root = h('div', { class: 'rr' });
    document.body.append(root);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !G) close(); });
    menu();
  }
  function close() {
    stop();
    if (root) root.remove();
    root = null;
  }
  async function menu() {
    stop();
    const C = M.courseOf(CFG.course) || M.COURSES[0];
    let rank = null;
    const body = h('div', { class: 'rr-menu' });
    fill(root, body);
    const draw = () => {
      const car = M.carOf(CFG.car), T = M.track(C.id);
      const stat = (label, v) => h('div', { class: 'rr-st' }, h('span', null, label), h('i', null, h('u', { style: `width:${Math.round(clamp(v, 0.05, 1) * 100)}%` })));
      const seg = (key, opts) => h('div', { class: 'rr-seg' }, opts.map(([v, l]) => h('button', { type: 'button', class: CFG[key] === v ? 'on' : '', onclick: () => { CFG[key] = v; save(); draw(); } }, l)));
      const tog = (key, label, hint) => h('label', { class: 'rr-tog' }, h('input', { type: 'checkbox', checked: !!CFG[key], onchange: (e) => { CFG[key] = e.target.checked; save(); } }), h('span', null, h('b', null, label), hint && h('i', null, hint)));
      fill(body,
        h('div', { class: 'rr-top' },
          h('div', { class: 'rr-logo' }, h('b', null, '디톡 레이서 ', h('em', null, 'R')), h('i', null, 'DTalk Racer Reality')),
          h('button', { type: 'button', class: 'rr-x', 'aria-label': '닫기', onclick: close }, '✕')),
        h('div', { class: 'rr-grid' },
          h('section', { class: 'rr-col' },
            h('h3', null, '🏔️ 코스'),
            h('div', { class: 'rr-courses' }, M.COURSES.map((c) => {
              const t = M.track(c.id);
              return h('button', { type: 'button', class: 'rr-course ' + c.sky + (c.id === C.id ? ' on' : ''), onclick: () => { CFG.course = c.id; save(); menu(); } },
                h('b', null, c.name), h('i', null, c.sub), h('em', null, `${(t.len / 1000).toFixed(1)}km · 오르막 ${Math.round(t.Y[t.N - 1] - t.Y[0])}m · 헤어핀 ${t.corners.filter((k) => k.sev === 0).length}개`));
            })),
            h('h3', null, '🚗 차'),
            h('div', { class: 'rr-cars' }, M.CARS.map((c) => h('button', { type: 'button', class: 'rr-car' + (c.id === car.id ? ' on' : ''), onclick: () => { CFG.car = c.id; CFG.paint = null; save(); draw(); } },
              h('b', null, c.name), h('em', null, c.drive), h('i', null, c.desc),
              stat('출력', (c.power - 80000) / 140000), stat('최고 속도', (c.top - 52) / 22), stat('그립', (c.rear - 0.84) / 0.25), stat('다루기 쉬움', c.drive === 'AWD' ? 0.9 : (c.rear - 0.82) / 0.2)))),
            h('div', { class: 'rr-paints' }, M.PAINTS.map((p) => h('button', { type: 'button', class: 'rr-paint' + (paintOf() === p ? ' on' : ''), style: `--c:${hex(p)}`, 'aria-label': '색', onclick: () => { CFG.paint = p; save(); draw(); } }))),
            h('h3', null, '⚙️ 설정'),
            h('div', { class: 'rr-opt' }, h('span', null, '카메라'), seg('cam', [['chase', '뒤에서'], ['hood', '보닛'], ['cockpit', '운전석 (핸들)']])),
            h('div', { class: 'rr-opt' }, h('span', null, '고스트'), seg('ghost', [['me', '내 최고 기록'], ['top', '1위'], ['off', '끄기']])),
            tog('assist', '카운터 보조', '차가 미끄러지면 핸들을 반대로 살짝 돌려 줘요. 처음엔 켜 두세요'),
            tog('low', '저사양 모드', '나무·그림자를 줄여서 태블릿에서도 부드럽게'),
            isTouch() && tog('tilt', '기울여서 핸들 조작', '태블릿을 좌우로 기울이면 핸들이 돌아가요'),
            tog('mute', '소리 끄기')),
          h('section', { class: 'rr-col' },
            h('h3', null, `🏆 ${C.name} 랭킹`),
            h('div', { class: 'rr-rank' }, rank === null ? h('p', { class: 'rr-dim' }, '불러오는 중…')
              : [rank.me ? h('div', { class: 'rr-me' }, h('b', null, `내 기록 ${M.fmt(rank.me.ms)}`), h('i', null, `${rank.me.rank}위 · ${M.carOf(rank.me.car).name} · ${rank.me.runs}번 완주`))
                : h('div', { class: 'rr-me' }, h('b', null, '아직 완주 기록이 없어요'), h('i', null, '끝까지 달리면 기록이 올라가요')),
              rank.list.length ? h('ol', null, rank.list.map((r) => h('li', { class: r.userId === S.me.id ? 'me' : '' },
                h('b', null, r.rank), h('span', { class: 'rr-dot', style: `--c:${hex(r.paint || M.carOf(r.car).color)}` }), h('span', null, r.nickname), h('em', null, M.fmt(r.ms)))))
                : h('p', { class: 'rr-dim' }, '첫 기록의 주인공이 되어 보세요!')]),
            h('div', { class: 'rr-keys' }, isTouch()
              ? '왼쪽 ◀ ▶ 핸들 · 오른쪽 가속/브레이크 · 사이드브레이크로 드리프트'
              : '↑ 가속 · ↓ 브레이크/후진 · ← → 핸들 · Space 사이드브레이크(드리프트) · C 카메라 · R 도로로 돌아가기 · Esc 메뉴'),
            h('button', { type: 'button', class: 'rr-go', onclick: () => start(C.id) }, '출발 🏁'),
            h('p', { class: 'rr-dim' }, `총 ${T.corners.length}굽이 · 완주하면 서버가 주행 기록을 확인한 뒤 랭킹에 올려요`)))
      );
    };
    draw();
    try { rank = await api('/api/rr/ranking?course=' + C.id); } catch (ex) { rank = { list: [], me: null }; toast(ex.message); }
    if (root && root.contains(body)) draw();
  }

  // =========================================================
  //  3D 만들기
  // =========================================================
  function canvasTex(w, hh, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    draw(c.getContext('2d'), w, hh);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
    return t;
  }
  // 도로 바닥: 아스팔트 + 바깥 흰 선 + 가운데 노란 겹선
  function roadTex() {
    return canvasTex(256, 512, (c, w, hh) => {
      c.fillStyle = '#3b3d42'; c.fillRect(0, 0, w, hh);
      const r = M.rng(5);
      for (let i = 0; i < 9000; i++) { const g = 48 + r() * 40; c.fillStyle = `rgba(${g},${g},${g + 4},${0.35 + r() * 0.4})`; c.fillRect(r() * w, r() * hh, 1 + r() * 2, 1 + r() * 2); }
      // 바퀴 자국 (살짝 어둡게)
      for (const u of [0.27, 0.36, 0.64, 0.73]) { c.fillStyle = 'rgba(20,20,24,.12)'; c.fillRect(u * w - 8, 0, 16, hh); }
      const W = M.HALF + 0.5, uOf = (lat) => ((lat + W) / (2 * W)) * w;
      c.fillStyle = '#e8e8e0'; c.fillRect(uOf(-M.HALF + 0.35) - 3, 0, 6, hh); c.fillRect(uOf(M.HALF - 0.35) - 3, 0, 6, hh);
      c.fillStyle = '#e8b923'; c.fillRect(uOf(-0.12) - 2.5, 0, 5, hh); c.fillRect(uOf(0.12) - 2.5, 0, 5, hh);
    }, true);
  }
  // 그리드 해시: 다른 구간의 도로가 가까이 있는지 빨리 찾기 (헤어핀 근처 땅이 도로를 덮지 않게)
  function roadGrid(T) {
    const cell = 12, map = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    for (let i = 0; i < T.N; i++) { const k = key(T.X[i], T.Z[i]); if (!map.has(k)) map.set(k, []); map.get(k).push(i); }
    // (x,z)에서 가까운 '다른 구간' 도로: i에서 멀리 떨어진 점 중 가장 가까운 것
    return (x, z, i, gap) => {
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let bd = Infinity, bj = -1;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = map.get(`${cx + a},${cz + b}`); if (!l) continue;
        for (const j of l) { if (Math.abs(j - i) < gap) continue; const d = (T.X[j] - x) ** 2 + (T.Z[j] - z) ** 2; if (d < bd) { bd = d; bj = j; } }
      }
      return bj < 0 ? null : { j: bj, d: Math.sqrt(bd) };
    };
  }
  function buildWorld(T, low) {
    const scene = new THREE.Scene();
    const dusk = T.def.sky === 'dusk';
    const skyTop = dusk ? '#2d2a5e' : '#4b8fdc', skyMid = dusk ? '#d9785a' : '#a8d3f5', skyLow = dusk ? '#f4b56c' : '#e6f1f7';
    const fogC = new THREE.Color(dusk ? 0xe7a37a : 0xcfe3ee);
    scene.fog = new THREE.Fog(fogC, low ? 60 : 80, low ? 380 : 560);
    scene.background = fogC;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false,
      map: canvasTex(4, 256, (c, w, hh) => { const g = c.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, skyTop); g.addColorStop(0.42, skyMid); g.addColorStop(0.5, skyLow); g.addColorStop(1, skyLow); c.fillStyle = g; c.fillRect(0, 0, w, hh); }) }));
    scene.add(sky);
    const hemi = new THREE.HemisphereLight(dusk ? 0xffd2b0 : 0xdfefff, dusk ? 0x3a3448 : 0x5a6a4a, dusk ? 1.15 : 1.25); scene.add(hemi);
    const sun = new THREE.DirectionalLight(dusk ? 0xffb27a : 0xfff4e0, dusk ? 1.9 : 2.1);
    scene.add(sun); scene.add(sun.target);
    if (!low) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 80; sun.shadow.bias = -0.0008; }

    const N = T.N, H = T.H, X = T.X, Y = T.Y, Z = T.Z;
    const near = roadGrid(T);
    // 휘는 정도(안쪽으로 땅이 겹치지 않게): i 근처 몇 칸에서 가장 급한 휨
    const curv = new Float32Array(N);
    for (let i = 0; i < N; i++) { let m = 0, sgn = 0; for (let j = Math.max(0, i - 12); j < Math.min(N, i + 12); j++) if (Math.abs(T.K[j]) > m) { m = Math.abs(T.K[j]); sgn = Math.sign(T.K[j]); } curv[i] = m * sgn; }
    const leftOf = (i, off) => [X[i] + Math.cos(H[i]) * off, Z[i] - Math.sin(H[i]) * off];
    // 땅 모양: 한쪽은 산비탈(오르막), 반대쪽은 골짜기(내리막). 어느 쪽이 산인지는 길을 따라 천천히 바뀌어요
    const OFF = [M.HALF + 0.7, M.HALF + 3, M.HALF + 9, M.HALF + 22, M.HALF + 55];
    const UP = [0, 1.4, 6, 16, 38], DN = [-0.3, -1.2, -6, -18, -48];
    const sideF = (i) => Math.sin(i * M.STEP / 330) + 0.5 * Math.sin(i * M.STEP / 113 + 2);
    const groundAt = (i, side, k, off) => {
      // side: +1 왼쪽, -1 오른쪽. 왼쪽이 산이면 f=1
      const f = clamp(sideF(i) * side * 1.5, -1, 1) * 0.5 + 0.5;
      let y = Y[i] + lerp(DN[k], UP[k], f);
      if (k >= 2) y += Math.sin(i * 0.21 + k * 3 + side) * 1.3 * (k - 1);
      const [x, z] = leftOf(i, off * side);
      const o = near(x, z, i, 30);
      if (o && o.d < M.HALF + 7) y = Math.min(y, Y[o.j] - 0.6 - Math.max(0, (M.HALF + 7 - o.d) * 0.1)); // 다른 도로를 덮지 않게
      return [x, y, z];
    };
    const effOff = (i, side, off) => {
      const k = curv[i];
      if (k * side > 0.004) { const R = 0.85 / Math.abs(k); return R * (1 - Math.exp(-off / R)); } // 안쪽은 좁혀요
      return off;
    };
    // --- 도로 ---
    const W = M.HALF + 0.5;
    {
      const pos = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2), idx = [];
      for (let i = 0; i < N; i++) {
        for (let s = 0; s < 2; s++) { const [x, z] = leftOf(i, s ? -W : W); pos.set([x, Y[i] + 0.02, z], (i * 2 + s) * 3); uv.set([s ? 1 : 0, (i * M.STEP) / 8], (i * 2 + s) * 2); }
        if (i < N - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const road = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: roadTex() })); road.receiveShadow = !low; scene.add(road);
    }
    // --- 땅 (양쪽) ---
    for (const side of [1, -1]) {
      const cols = OFF.length, pos = new Float32Array(N * cols * 3), col = new Float32Array(N * cols * 3), idx = [];
      const r = M.rng(side > 0 ? 11 : 22), cA = new THREE.Color(dusk ? 0x5d7a3c : 0x5f8f3e), cB = new THREE.Color(dusk ? 0x7a6a45 : 0x86a04f), cR = new THREE.Color(0x8a8375);
      for (let i = 0; i < N; i++) for (let k = 0; k < cols; k++) {
        const p = groundAt(i, side, k, effOff(i, side, OFF[k]));
        pos.set(p, (i * cols + k) * 3);
        const steep = k >= 2 && p[1] - Y[i] > 8;
        const c = (k === 0 ? cR.clone() : cA.clone().lerp(cB, r() * 0.6)).lerp(cR, steep ? 0.45 : 0);
        col.set([c.r, c.g, c.b], (i * cols + k) * 3);
        if (i < N - 1 && k < cols - 1) { const a = i * cols + k, b = a + cols; if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = !low; scene.add(m);
    }
    // --- 가드레일 (띠 + 기둥) ---
    {
      const railM = new THREE.MeshLambertMaterial({ color: 0xc9ccd2, side: THREE.DoubleSide });
      const RL = M.HALF + 0.35;
      for (const side of [1, -1]) {
        const pos = new Float32Array(N * 2 * 3), idx = [];
        for (let i = 0; i < N; i++) { const [x, z] = leftOf(i, RL * side); pos.set([x, Y[i] + 0.48, z, x, Y[i] + 0.82, z], i * 6); if (i < N - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        scene.add(new THREE.Mesh(g, railM));
      }
      const every = 3, cnt = Math.ceil(N / every) * 2;
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), new THREE.MeshLambertMaterial({ color: 0x8d9097 }), cnt);
      const m4 = new THREE.Matrix4(); let n = 0;
      for (let i = 0; i < N; i += every) for (const side of [1, -1]) { const [x, z] = leftOf(i, (RL + 0.12) * side); m4.makeTranslation(x, Y[i] + 0.4, z); posts.setMatrixAt(n++, m4); }
      posts.count = n; scene.add(posts);
    }
    // --- 나무 (소나무) ---
    {
      const r = M.rng(77), want = Math.round(N * (low ? 0.25 : 0.8));
      const crown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 5.5, 7), new THREE.MeshLambertMaterial({ color: dusk ? 0x2f4a2c : 0x2f5a30 }), want);
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.25, 1.8, 5), new THREE.MeshLambertMaterial({ color: 0x5a3f2a }), want);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
      let n = 0;
      for (let t = 0; t < want * 2 && n < want; t++) {
        const i = Math.floor(r() * N), side = r() < 0.5 ? 1 : -1, off = M.HALF + 4 + r() * 46;
        const eo = effOff(i, side, off), [x, z] = leftOf(i, eo * side);
        if (near(x, z, i, 0) && near(x, z, i, 0).d < M.HALF + 3.5) continue; // 도로 위엔 안 심어요
        // 땅 높이: 가까운 두 줄 사이를 이어요
        let k = 0; while (k < OFF.length - 2 && OFF[k + 1] < off) k++;
        const a = groundAt(i, side, k, effOff(i, side, OFF[k])), b = groundAt(i, side, k + 1, effOff(i, side, OFF[k + 1]));
        const f = clamp((off - OFF[k]) / (OFF[k + 1] - OFF[k]), 0, 1), y = lerp(a[1], b[1], f);
        const s = 0.7 + r() * 0.9;
        sv.set(s, s * (0.8 + r() * 0.5), s); pv.set(x, y + 0.9 * s + 2.7 * sv.y, z); m4.compose(pv, q, sv); crown.setMatrixAt(n, m4);
        pv.set(x, y + 0.9 * s, z); m4.compose(pv, q, new THREE.Vector3(s, s, s)); trunk.setMatrixAt(n, m4); n++;
      }
      crown.count = trunk.count = n; scene.add(crown, trunk);
    }
    // --- 멀리 보이는 산 ---
    {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < N; i += 20) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
      const r = M.rng(3), mat = new THREE.MeshLambertMaterial({ color: dusk ? 0x5b4a6e : 0x7d93ad, fog: false, flatShading: true });
      const midY = Y[Math.floor(N / 2)];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + r() * 0.2, rad = 600 + r() * 300;
        const cx = (minX + maxX) / 2 + Math.sin(a) * (rad + (maxX - minX) / 2), cz = (minZ + maxZ) / 2 + Math.cos(a) * (rad + (maxZ - minZ) / 2);
        const hgt = 160 + r() * 260, m = new THREE.Mesh(new THREE.ConeGeometry(160 + r() * 200, hgt, 6), mat);
        m.position.set(cx, midY - 80 + hgt / 2, cz); m.rotation.y = r() * 3; scene.add(m);
      }
    }
    // --- 굽이 표지판 + 출발/결승 문 ---
    const signTex = {};
    const signOf = (dir, sev) => {
      const k = dir + ':' + sev;
      return signTex[k] || (signTex[k] = canvasTex(128, 128, (c, w, hh) => {
        c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(w / 2, 6); c.lineTo(w - 6, hh / 2); c.lineTo(w / 2, hh - 6); c.lineTo(6, hh / 2); c.closePath(); c.fill();
        c.lineWidth = 6; c.strokeStyle = '#1b1b1b'; c.stroke();
        c.fillStyle = '#1b1b1b'; c.font = 'bold 54px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(sev === 0 ? (dir > 0 ? '↶' : '↷') : dir > 0 ? '↰' : '↱', w / 2, hh / 2 - 4);
        c.font = 'bold 22px sans-serif'; c.fillText(sev === 0 ? 'U' : String(sev), w / 2, hh / 2 + 34);
      }));
    };
    const postM = new THREE.MeshLambertMaterial({ color: 0x7a7d84 });
    for (const cn of T.corners) {
      const i = Math.max(2, cn.i0 - 20), side = -cn.dir; // 바깥쪽(돌아 나가는 쪽)에 세워요
      const [x, z] = leftOf(i, (M.HALF + 1.4) * side);
      const g = new THREE.Group(); g.position.set(x, Y[i], z); g.rotation.y = H[i] + Math.PI;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 6), postM); p.position.y = 1; g.add(p);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: signOf(cn.dir, cn.sev), side: THREE.DoubleSide })); b.position.y = 2.2; g.add(b);
      scene.add(g);
      if (cn.sev <= 1) { // 급한 굽이: 바깥쪽 가드레일에 화살표 판
        const tex = canvasTex(128, 64, (c, w, hh) => { c.fillStyle = '#d8342b'; c.fillRect(0, 0, w, hh); c.fillStyle = '#fff'; c.font = 'bold 48px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(cn.dir > 0 ? '◀◀' : '▶▶', w / 2, hh / 2 + 2); });
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        for (let j = cn.i0; j <= cn.i1; j += 4) { const [cx, cz] = leftOf(j, (M.HALF + 0.55) * side); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), mat); m.position.set(cx, Y[j] + 1.2, cz); m.rotation.y = H[j] + Math.PI / 2 * side; scene.add(m); }
      }
    }
    const gate = (i, text, color) => {
      const g = new THREE.Group(), pm = new THREE.MeshLambertMaterial({ color: 0x2a2c33 });
      for (const s of [1, -1]) { const [x, z] = leftOf(i, (M.HALF + 1) * s); const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), pm); p.position.set(x, Y[i] + 3, z); g.add(p); }
      const tex = canvasTex(512, 96, (c, w, hh) => { c.fillStyle = color; c.fillRect(0, 0, w, hh); for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#111' : '#fff'; c.fillRect(k * 32, hh - 14, 32, 14); c.fillRect(k * 32 + 16, 0, 16, 14); } c.fillStyle = '#fff'; c.font = 'bold 50px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, hh / 2); });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2 * M.HALF + 2.4, 1.5), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      b.position.set(X[i], Y[i] + 5.6, Z[i]); b.rotation.y = H[i] + Math.PI; g.add(b);
      // 바닥 체크무늬 선
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(2 * M.HALF, 1.2), new THREE.MeshBasicMaterial({ map: canvasTex(256, 32, (c, w, hh) => { for (let k = 0; k < 16; k++) for (let l = 0; l < 2; l++) { c.fillStyle = (k + l) % 2 ? '#111' : '#eee'; c.fillRect(k * 16, l * 16, 16, 16); } }) }));
      ln.position.set(X[i], Y[i] + 0.04, Z[i]); ln.rotation.order = 'YXZ'; ln.rotation.set(-Math.PI / 2, H[i], 0); g.add(ln);
      scene.add(g);
    };
    gate(T.startI, 'START · 디톡 레이서 R', '#2b6de0');
    gate(T.finishI, 'FINISH', '#d8342b');
    return { scene, sun };
  }

  // ----- 차 모형 (실제 차가 아닌 디톡 레이서 R만의 모양) -----
  function carMesh(car, paint, ghost) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const mk = (m) => (ghost ? Object.assign(m, { transparent: true, opacity: 0.32, depthWrite: false }) : m);
    const paintM = mk(new THREE.MeshStandardMaterial({ color: paint, metalness: 0.45, roughness: 0.35 }));
    const glassM = mk(new THREE.MeshStandardMaterial({ color: 0x1a2230, metalness: 0.6, roughness: 0.15 }));
    const darkM = mk(new THREE.MeshLambertMaterial({ color: 0x18191d }));
    const W = 1.78, ext = (pts, w, mat) => {
      const sh = new THREE.Shape(); pts.forEach(([zz, yy], i) => (i ? sh.lineTo(zz, yy) : sh.moveTo(zz, yy)));
      const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2 });
      geo.translate(0, 0, -w / 2); geo.rotateY(-Math.PI / 2);
      const m = new THREE.Mesh(geo, mat); m.castShadow = !ghost; return m;
    };
    body.add(ext([[2.1, 0.3], [2.2, 0.52], [2.05, 0.66], [1.6, 0.76], [0.62, 0.88], [-1.6, 0.95], [-2.12, 0.95], [-2.2, 0.62], [-2.12, 0.3]], W - 0.1, paintM));
    body.add(ext([[0.62, 0.86], [-0.12, 1.3], [-0.95, 1.33], [-1.65, 0.97], [-1.6, 0.9], [0.62, 0.88]], W - 0.3, glassM));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.36, 0.05, 0.86), paintM); roof.position.set(0, 1.35, -0.54); body.add(roof);
    if (car.spoiler) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.05, 0.32), darkM); wing.position.set(0, 1.22, -1.95); body.add(wing);
      for (const s of [-0.55, 0.55]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.12), darkM); st.position.set(s, 1.06, -1.92); body.add(st); }
    }
    for (const s of [-1, 1]) { const mr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.16), paintM); mr.position.set(s * 0.95, 0.98, 0.62); body.add(mr); }
    // 불빛: 앞 전조등, 뒤 미등(브레이크 밟으면 밝아져요)
    const headM = mk(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 }));
    const tailM = mk(new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.5 }));
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.06), headM); hl.position.set(s * 0.6, 0.62, 2.17); hl.rotation.x = -0.4; body.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.05), tailM); tl.position.set(s * 0.58, 0.8, -2.2); body.add(tl);
    }
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.05), darkM); grille.position.set(0, 0.42, 2.22); body.add(grille);
    // 바퀴 (앞바퀴는 핸들 따라 돌아가요)
    const wheels = [], tireM = mk(new THREE.MeshLambertMaterial({ color: 0x141414 })), rimM = mk(new THREE.MeshStandardMaterial({ color: 0xb9bdc6, metalness: 0.8, roughness: 0.3 }));
    const fz = car.wb * 0.52, rz = -car.wb * 0.48;
    for (const [x, z, front] of [[0.8, fz, 1], [-0.8, fz, 1], [0.8, rz, 0], [-0.8, rz, 0]]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 0.33, z); g.add(pivot);
      const spin = new THREE.Group(); pivot.add(spin);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18), tireM); t.rotation.z = Math.PI / 2; spin.add(t);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.25, 10), rimM); rim.rotation.z = Math.PI / 2; spin.add(rim);
      for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), rimM); sp.position.x = Math.sign(x) * 0.02; sp.rotation.x = (k / 5) * Math.PI * 2; sp.geometry.translate(0, 0.1, 0); spin.add(sp); }
      wheels.push({ pivot, spin, front });
    }
    if (!ghost) {
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
      blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; g.add(blob);
    }
    // 운전석 안쪽 (운전석 카메라에서만 보여요): 계기판, 핸들, 두 손
    const cockpit = new THREE.Group(); cockpit.visible = false; g.add(cockpit);
    const dashM = new THREE.MeshLambertMaterial({ color: 0x34363d }), pilM = new THREE.MeshLambertMaterial({ color: 0x2a2b30 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.2, 0.55), dashM); dash.position.set(0, 0.9, 0.62); cockpit.add(dash);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.2), dashM); hood.position.set(0.37, 1.02, 0.45); cockpit.add(hood); // 계기판 덮개
    const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshBasicMaterial({ color: 0x0b0d12 })); gauge.position.set(0.37, 0.98, 0.36); gauge.rotation.x = -0.25; cockpit.add(gauge);
    for (const s of [-1, 1]) { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.07), pilM); pil.position.set(s * 0.8, 1.12, 0.6); pil.rotation.x = -0.75; pil.rotation.z = s * 0.12; cockpit.add(pil); }
    const header = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.06, 0.14), pilM); header.position.set(0, 1.33, 0.36); cockpit.add(header); // 앞유리 위 테두리
    const wheelPivot = new THREE.Group(); wheelPivot.position.set(0.37, 0.97, 0.16); wheelPivot.rotation.x = -0.3; cockpit.add(wheelPivot);
    const swM = new THREE.MeshLambertMaterial({ color: 0x1a1b1f });
    const rimW = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 28), swM); wheelPivot.add(rimW);
    const swHub = new THREE.Group(); wheelPivot.add(swHub);
    for (const a of [0, Math.PI * 0.5, Math.PI]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.02), swM); sp.geometry.translate(0.075, 0, 0); sp.rotation.z = a + Math.PI; swHub.add(sp); }
    const hubC = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 12), new THREE.MeshLambertMaterial({ color: 0xd63a2d })); hubC.rotation.x = Math.PI / 2; swHub.add(hubC);
    const skin = new THREE.MeshLambertMaterial({ color: 0xf1c7a1 }), sleeve = new THREE.MeshLambertMaterial({ color: 0x2b3550 });
    for (const s of [-1, 1]) {
      const hand = new THREE.Group(); hand.position.set(s * 0.17, 0, 0.02); swHub.add(hand);
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), skin); palm.scale.set(1, 1.3, 0.8); hand.add(palm);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.42, 8), sleeve); arm.position.set(s * 0.05, -0.12, 0.2); arm.rotation.x = 1.0; arm.rotation.z = s * 0.3; hand.add(arm);
    }
    return { g, body, roof, wheels, cockpit, wheelPivot, swHub, tailM, ghost };
  }

  // =========================================================
  //  물리: 타이어 미끄러짐(슬립 앵글)으로 계산하는 간단한 차 모델
  // =========================================================
  //  내 좌표: 앞 = +z, 왼쪽 = +x. h(방향)가 커지면 왼쪽으로 돌아요.
  function carPhys(car) {
    const m = car.mass, L = car.wb, a = L * 0.48, b = L * 0.52, g = 9.81;
    return { m, L, a, b, hcg: 0.5, Iz: m * a * b, Nf0: (m * g * b) / L, Nr0: (m * g * a) / L, cd: car.power / car.top ** 3, car };
  }
  const tire = (alpha, C, Fmax) => { // 부드럽게 꺾이는 타이어 힘 (한계를 넘으면 조금 줄어요 → 드리프트가 유지돼요)
    if (Fmax <= 0) return 0;
    const x = (C * alpha) / Fmax;
    return -Fmax * Math.tanh(x) * (1 - 0.08 * clamp((Math.abs(x) - 1.2) / 2, 0, 1));
  };
  function step(P, c, inp, dt) {
    const g = 9.81, car = P.car;
    const vx = c.vx, vy = c.vy, w = c.w;
    const spd = Math.abs(vx);
    // 핸들: 빠를수록 덜 꺾여요 + 카운터 보조
    const dmax = clamp(0.62 / (1 + spd / 13), 0.1, 0.62) * car.steer;
    let delta = inp.steer * dmax;
    const beta = Math.atan2(vy, Math.max(Math.abs(vx), 1));
    if (inp.assist && vx > 4 && Math.abs(beta) > 0.04) delta += clamp(beta * 1.05, -0.6, 0.6);
    delta = clamp(delta, -0.8, 0.8);
    // 보조: 차가 너무 옆으로 돌면 가속을 살짝 줄여서 한 바퀴 도는 걸 막아요
    let thr = inp.thr;
    if (inp.assist && !inp.hb && Math.abs(beta) > 0.3) thr *= clamp(1 - (Math.abs(beta) - 0.3) * 1.8, 0.25, 1);
    c.delta = lerp(c.delta || 0, delta, 1 - Math.exp(-dt * 14));
    const d = c.delta;
    // 하중 이동 (가속하면 뒤가, 브레이크 밟으면 앞이 눌려요)
    const tr = clamp((P.m * (c.ax || 0) * P.hcg) / P.L, -P.Nf0 * 0.6, P.Nr0 * 0.6);
    const Nf = P.Nf0 - tr, Nr = P.Nr0 + tr;
    // 앞뒤 힘
    let drive = 0;
    if (thr > 0) drive = Math.min(thr * car.power / Math.max(spd, 4), P.m * g * 1.15);
    if (inp.rev && inp.brk > 0 && vx < 1 && inp.thr === 0) drive = vx > -9 ? -inp.brk * 3200 : 0; // 후진
    const brakeF = inp.brk > 0 && vx > 0.5 ? inp.brk * P.m * g * 1.05 : 0;
    const roll = 0.012 * P.m * g + (inp.thr === 0 ? 0.035 * P.m * g : 0);
    const dirS = Math.sign(vx) || 0;
    const fShare = car.drive === 'AWD' ? 0.42 : 0;
    let Fxf = drive * fShare - brakeF * 0.64 * dirS;
    let Fxr = drive * (1 - fShare) - brakeF * 0.36 * dirS;
    let muF = 1.02 * car.grip, muR = 1.02 * car.rear;
    if (inp.hb) { muR *= 0.6; if (spd > 0.5) Fxr -= 0.3 * Nr * dirS; }
    // 보조가 켜져 있으면 바퀴가 헛돌지 않게 힘을 조금 줄여요 (트랙션 컨트롤)
    const tc = inp.assist && !inp.hb ? 0.85 : 1;
    Fxf = clamp(Fxf, -muF * Nf, muF * Nf * tc); Fxr = clamp(Fxr, -muR * Nr, muR * Nr * tc);
    // 옆으로 미끄러지는 각도 → 옆 힘
    const den = Math.max(Math.abs(vx), 2.5);
    const af = Math.atan2(vy + P.a * w, den) - d * (vx >= 0 ? 1 : -1);
    const ar = Math.atan2(vy - P.b * w, den);
    const Fyf = tire(af, 15 * P.Nf0, Math.sqrt(Math.max(0, (muF * Nf) ** 2 - Fxf ** 2)) || muF * Nf * 0.3);
    const Fyr = tire(ar, 19 * P.Nr0, Math.max(muR * Nr * 0.3, Math.sqrt(Math.max(0, (muR * Nr) ** 2 - Fxr ** 2))));
    const drag = P.cd * vx * Math.abs(vx) + roll * (Math.abs(vx) > 0.3 ? dirS : vx / 0.3);
    const cs = Math.cos(d), sn = Math.sin(d);
    const ax = (Fxr + Fxf * cs - Fyf * sn - drag) / P.m + vy * w;
    const ay = (Fyr + Fyf * cs + Fxf * sn) / P.m - vx * w;
    const wd = (P.a * (Fyf * cs + Fxf * sn) - P.b * Fyr) / P.Iz;
    c.vx += ax * dt; c.vy += ay * dt; c.w += wd * dt;
    // 아주 느릴 때는 바퀴 방향대로 굴러가게 (덜덜 떨리지 않게)
    const lowF = clamp(1 - spd / 4, 0, 1);
    if (lowF > 0) { c.vy *= 1 - lowF * Math.min(1, dt * 10); c.w = lerp(c.w, (c.vx * Math.tan(d)) / P.L, lowF * Math.min(1, dt * 12)); }
    if (inp.thr === 0 && Math.abs(c.vx) < 0.25 && inp.brk === 0) c.vx *= 0.9;
    c.ax = ax - vy * w;
    c.slipR = ar; c.slipF = af; c.beta = beta;
    // 세상 좌표로
    c.h += c.w * dt;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), lx = Math.cos(c.h), lz = -Math.sin(c.h);
    c.x += (fx * c.vx + lx * c.vy) * dt; c.z += (fz * c.vx + lz * c.vy) * dt;
  }

  // =========================================================
  //  판 시작 / 진행
  // =========================================================
  async function start(courseId) {
    stop();
    const T = M.track(courseId), car = M.carOf(CFG.car), paint = paintOf();
    const wrap = h('div', { class: 'rr-game' }, h('div', { class: 'rr-load' }, h('div', { class: 'rr-spin' }), h('b', null, '산길을 만드는 중…'), h('i', null, `${T.corners.length}굽이 · ${(T.len / 1000).toFixed(1)}km`)));
    fill(root, wrap);
    await libs();
    if (!root || !root.contains(wrap)) return;
    await new Promise((r) => setTimeout(r, 30));
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: !CFG.low, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false; }
    catch { fill(wrap, h('div', { class: 'rr-load' }, h('b', null, '이 기기에서는 3D 화면을 쓸 수 없어요'))); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, CFG.low ? 1 : 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !CFG.low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const world = buildWorld(T, CFG.low);
    const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 3000);
    const mine = carMesh(car, paint, false); world.scene.add(mine.g);
    G = { T, car, paint, P: carPhys(car), renderer, camera, scene: world.scene, sun: world.sun, mine, wrap, keys: {}, ghostRec: [], splits: [], idx: T.startI - 3, maxIdx: T.startI - 3, cornerNext: 0, phase: 'count', t0: 0, last: now(), acc: 0, cam: CFG.cam, steerV: 0, tilt: 0, shake: 0, wrongT: 0 };
    const sI = T.startI - 3;
    G.c = { x: T.X[sI], z: T.Z[sI], h: T.H[sI], vx: 0, vy: 0, w: 0, delta: 0, ax: 0 };
    G.y = T.Y[sI];
    wrap.replaceChildren(renderer.domElement);
    renderer.domElement.className = 'rr-cv';
    hud();
    skids();
    smoke();
    audio();
    input();
    loadGhost();
    G.resize = () => { const r = wrap.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
    addEventListener('resize', G.resize); G.resize(); G.pace = DPerf.auto(renderer, G.resize);
    G.goAt = now() + 3600;
    G.loop = () => { if (!G || !G.loop) return; G.raf = requestAnimationFrame(G.loop); const pt = performance.now(); if (G.paceT) G.pace((pt - G.paceT) / 1000); G.paceT = pt; frame(); };
    G.raf = requestAnimationFrame(G.loop);
  }
  function stop() {
    if (!G) return;
    cancelAnimationFrame(G.raf); G.loop = null;
    removeEventListener('resize', G.resize);
    if (G.kd) { removeEventListener('keydown', G.kd); removeEventListener('keyup', G.ku); }
    if (G.ori) removeEventListener('deviceorientation', G.ori);
    if (G.au) { try { G.au.ctx.close(); } catch { /* */ } }
    G.renderer.dispose();
    G.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    G = null;
  }

  // ----- 입력 -----
  function input() {
    const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hb', ShiftLeft: 'hb' };
    G.kd = (e) => {
      if (!G || e.target.tagName === 'INPUT') return;
      if (e.code === 'Escape') { e.preventDefault(); return quitAsk(); }
      if (e.code === 'KeyC' && !e.repeat) return cycleCam();
      if (e.code === 'KeyR' && !e.repeat) return resetCar();
      const k = map[e.code]; if (!k) return;
      e.preventDefault(); G.keys[k] = true; audioWake();
    };
    G.ku = (e) => { if (!G) return; const k = map[e.code]; if (k) G.keys[k] = false; };
    addEventListener('keydown', G.kd); addEventListener('keyup', G.ku);
    pads();
  }
  function pads() {
    if (isTouch() && !G.pads) {
      G.pads = true;
      const btn = (cls, label, k) => {
        const b = h('button', { type: 'button', class: 'rr-pad ' + cls }, label);
        const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* */ } G.keys[k] = true; b.classList.add('on'); audioWake(); };
        const off = (e) => { e.preventDefault(); G.keys[k] = false; b.classList.remove('on'); };
        b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
        return b;
      };
      G.wrap.append(h('div', { class: 'rr-touch' },
        !CFG.tilt && btn('l', '◀', 'left'), !CFG.tilt && btn('r', '▶', 'right'),
        btn('hb', '사이드', 'hb'), btn('brk', '브레이크', 'down'), btn('gas', '가속', 'up')));
      if (CFG.tilt) {
        G.ori = (e) => { const land = Math.abs(window.orientation || (screen.orientation && screen.orientation.angle) || 0) === 90; const v = land ? e.beta * (((screen.orientation && screen.orientation.angle) || window.orientation) === 90 ? 1 : -1) : e.gamma; G.tilt = clamp(-(v || 0) / 22, -1, 1); };
        const ask = window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission;
        if (ask) DeviceOrientationEvent.requestPermission().then((r) => { if (r === 'granted') addEventListener('deviceorientation', G.ori); }).catch(() => {});
        else addEventListener('deviceorientation', G.ori);
      }
    }
  }
  function cycleCam() { const order = ['chase', 'hood', 'cockpit']; G.cam = order[(order.indexOf(G.cam) + 1) % 3]; CFG.cam = G.cam; save(); flash({ chase: '📷 뒤에서', hood: '📷 보닛', cockpit: '📷 운전석' }[G.cam], 900); }
  function resetCar() {
    if (!G || G.phase !== 'race') return;
    const T = G.T, i = clamp(G.idx, 2, T.N - 3);
    Object.assign(G.c, { x: T.X[i], z: T.Z[i], h: T.H[i], vx: 0, vy: 0, w: 0, delta: 0 });
    flash('도로로 돌아왔어요', 900);
  }
  function quitAsk() { if (!G) return; if (G.phase === 'done' || confirm('달리기를 그만두고 메뉴로 갈까요?')) menu(); }

  // ----- 고스트 -----
  async function loadGhost() {
    if (CFG.ghost === 'off') return;
    try {
      const r = await api(`/api/rr/ghost?course=${G.T.id}&who=${CFG.ghost}`);
      if (!G || !r.ghost) return;
      const gm = carMesh(M.carOf(r.car), r.paint || M.carOf(r.car).color, true);
      G.scene.add(gm.g);
      G.ghost = { data: r.ghost, ms: r.ms, mesh: gm, idx: G.T.startI, name: r.userId === S.me.id ? '내 최고 기록' : r.nickname };
      // 고스트가 굽이를 빠져나간 시간 (구간 기록 비교용)
      const T = G.T, splits = []; let gi = T.startI, ci = 0;
      for (let k = 0; k < r.ghost.length && ci < T.corners.length; k++) {
        gi = M.nearest(T, r.ghost[k][0] / 10, r.ghost[k][1] / 10, gi, 45).i;
        while (ci < T.corners.length && gi >= T.corners[ci].i1) { splits[ci] = k * M.GHOST_DT; ci++; }
      }
      G.ghost.splits = splits;
      G.H.ghostName.textContent = `👻 ${G.ghost.name} ${M.fmt(r.ms)}`;
    } catch { /* 고스트 없이 */ }
  }

  // ----- 화면 위 글자 (HUD) -----
  function hud() {
    const H = (G.H = {});
    H.time = h('b', null, '0:00.000');
    H.best = h('i');
    H.ghostName = h('i', { class: 'rr-gn' });
    H.note = h('div', { class: 'rr-note' });
    H.count = h('div', { class: 'rr-cn' });
    H.prog = h('u');
    H.spd = h('b', null, '0');
    H.gear = h('em', null, 'N');
    H.rpm = h('u');
    H.msg = h('div', { class: 'rr-msg' });
    H.pop = h('div', { class: 'rr-pops' });
    H.lights = h('div', { class: 'rr-lights' }, [0, 1, 2].map(() => h('i')));
    G.wrap.append(
      h('div', { class: 'rr-tl' }, H.time, H.best, H.ghostName),
      H.note,
      h('div', { class: 'rr-tr' }, H.count, h('div', { class: 'rr-pb' }, H.prog),
        h('div', { class: 'rr-tools' },
          h('button', { type: 'button', title: '카메라 (C)', onclick: (e) => { e.currentTarget.blur(); cycleCam(); } }, '📷'),
          h('button', { type: 'button', title: '도로로 돌아가기 (R)', onclick: (e) => { e.currentTarget.blur(); resetCar(); } }, '↺'),
          h('button', { type: 'button', title: '메뉴 (Esc)', onclick: (e) => { e.currentTarget.blur(); quitAsk(); } }, '≡'))),
      h('div', { class: 'rr-dash' }, h('div', { class: 'rr-sp' }, H.spd, h('span', null, 'km/h')), h('div', { class: 'rr-gr' }, H.gear, h('div', { class: 'rr-rpm' }, H.rpm))),
      H.lights, H.msg, H.pop);
    getBest();
  }
  async function getBest() {
    try { const r = await api('/api/rr/ranking?course=' + G.T.id); if (G) { G.pb = r.me ? r.me.ms : null; G.H.best.textContent = r.me ? `내 최고 ${M.fmt(r.me.ms)} · ${r.me.rank}위` : '첫 완주에 도전!'; } } catch { /* */ }
  }
  function flash(text, ms, cls) {
    if (!G) return;
    const el = h('div', { class: 'rr-pop ' + (cls || '') }, text);
    G.H.pop.append(el); setTimeout(() => el.remove(), ms || 1200);
    while (G.H.pop.children.length > 3) G.H.pop.firstChild.remove();
  }

  // ----- 바퀴 자국 · 타이어 연기 -----
  function skids() {
    const MAX = 1600, pos = new Float32Array(MAX * 4 * 3), idx = [];
    for (let i = 0; i < MAX; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0c0c0c, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.frustumCulled = false; G.scene.add(m);
    G.skid = { g, pos, MAX, n: 0, last: [null, null] };
  }
  function addSkid(k, x, y, z, h) {
    const S2 = G.skid, prev = S2.last[k], lx = Math.cos(h) * 0.12, lz = -Math.sin(h) * 0.12;
    const cur = [x - lx, y + 0.03, z - lz, x + lx, y + 0.03, z + lz];
    if (prev) { const o = (S2.n % S2.MAX) * 12; S2.pos.set(prev, o); S2.pos.set(cur, o + 6); S2.n++; S2.g.attributes.position.needsUpdate = true; }
    S2.last[k] = cur;
  }
  function smoke() {
    const MAX = CFG.low ? 60 : 160, pos = new Float32Array(MAX * 3).fill(-9999);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = canvasTex(64, 64, (c, w, hh) => { const gr = c.createRadialGradient(w / 2, hh / 2, 2, w / 2, hh / 2, w / 2); gr.addColorStop(0, 'rgba(235,235,235,.9)'); gr.addColorStop(1, 'rgba(235,235,235,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, hh); });
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, map: tex, transparent: true, opacity: 0.5, depthWrite: false }));
    p.frustumCulled = false; G.scene.add(p);
    G.smoke = { g, pos, MAX, life: new Float32Array(MAX), vel: new Float32Array(MAX * 3), n: 0 };
  }

  // ----- 소리 (엔진 · 타이어 끽 · 바람) -----
  function audio() {
    if (CFG.mute) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), out = ctx.createGain(); out.gain.value = 0.3; out.connect(ctx.destination);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; const eg = ctx.createGain(); eg.gain.value = 0; lp.connect(eg); eg.connect(out);
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o2.detune.value = -1200 + 8; o1.connect(lp); o2.connect(lp); o1.start(); o2.start();
      const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 4; const sq = ctx.createGain(); sq.gain.value = 0; noise().connect(bp); bp.connect(sq); sq.connect(out);
      const wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 500; const wg = ctx.createGain(); wg.gain.value = 0; noise().connect(wl); wl.connect(wg); wg.connect(out);
      G.au = { ctx, eg, o1, o2, sq, wg, out, nb };
    } catch { /* 소리 없이 */ }
  }
  function audioWake() { if (G && G.au && G.au.ctx.state === 'suspended') G.au.ctx.resume(); }
  function bump(v) {
    if (!G || !G.au) return;
    const { ctx, out, nb } = G.au, s = ctx.createBufferSource(), gg = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = nb; f.type = 'lowpass'; f.frequency.value = 400; gg.gain.setValueAtTime(Math.min(0.9, v), ctx.currentTime); gg.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    s.connect(f); f.connect(gg); gg.connect(out); s.start(); s.stop(ctx.currentTime + 0.4);
  }

  // ----- 매 프레임 -----
  const GEARS = [0, 0.2, 0.34, 0.48, 0.63, 0.8, 1.3];
  function frame() {
    const t = now(), T = G.T, c = G.c, k = G.keys;
    let dt = Math.min(0.05, (t - G.last) / 1000); G.last = t;
    // 출발 신호
    if (G.phase === 'count') {
      const left = G.goAt - t, on = left < 3000 ? Math.min(3, Math.floor((3000 - left) / 1000) + 1) : 0;
      [...G.H.lights.children].forEach((el, i) => el.classList.toggle('on', i < on));
      if (left <= 0) { G.phase = 'race'; G.t0 = t; G.H.lights.classList.add('go'); setTimeout(() => G && G.H.lights.remove(), 900); flash('GO!', 900, 'go'); }
    }
    const racing = G.phase === 'race';
    // 입력 → 핸들은 부드럽게
    let sIn = (k.left ? 1 : 0) - (k.right ? 1 : 0);
    if (CFG.tilt && isTouch()) sIn = G.tilt;
    G.steerV += clamp(sIn - G.steerV, -dt * (sIn === 0 ? 5 : 3.2), dt * (sIn === 0 ? 5 : 3.2));
    if (CFG.tilt && isTouch()) G.steerV = sIn;
    const inp = { thr: racing && k.up ? 1 : 0, brk: (!racing && G.phase !== 'done') || k.down ? 1 : 0, steer: G.steerV, hb: racing && !!k.hb, assist: CFG.assist, rev: racing && !!k.down };
    if (G.phase === 'done') { inp.thr = 0; inp.brk = 0.35; inp.hb = false; }
    // 물리 (1/120초씩 잘게)
    G.acc += dt;
    while (G.acc >= 1 / 120) { step(G.P, c, inp, 1 / 120); walls(); G.acc -= 1 / 120; }
    // 진행 · 굽이 · 역주행
    const n = M.nearest(T, c.x, c.z, G.idx, 30);
    if (n.i - G.idx < 30) G.idx = n.i;
    if (racing) {
      if (G.idx > G.maxIdx) G.maxIdx = G.idx;
      const fwd = Math.cos(angWrap(Math.atan2(Math.sin(c.h) * c.vx + Math.cos(c.h) * c.vy, Math.cos(c.h) * c.vx - Math.sin(c.h) * c.vy) - T.H[G.idx]));
      void fwd;
      const back = Math.cos(angWrap(c.h - T.H[G.idx])) < -0.3 && c.vx > 3;
      G.wrongT = back ? G.wrongT + dt : 0;
      const rt = t - G.t0;
      // 고스트 기록
      while (G.ghostRec.length * M.GHOST_DT <= rt) G.ghostRec.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]);
      // 굽이를 빠져나갈 때 구간 기록
      while (G.cornerNext < T.corners.length && G.maxIdx >= T.corners[G.cornerNext].i1) {
        const ci = G.cornerNext; G.splits[ci] = rt; G.cornerNext++;
        const gs = G.ghost && G.ghost.splits && G.ghost.splits[ci];
        if (gs != null && ((ci + 1) % 3 === 0 || ci === T.corners.length - 1)) { const dd = rt - gs; flash(`${ci + 1}굽이 ${dd <= 0 ? '−' : '+'}${(Math.abs(dd) / 1000).toFixed(2)}`, 1500, dd <= 0 ? 'fast' : 'slow'); }
      }
      if (G.maxIdx >= T.finishI) finish(rt);
    }
    // 높이·기울기는 도로를 따라가요
    const i0 = clamp(n.i, 0, T.N - 2);
    const yRoad = T.Y[i0] + (T.Y[i0 + 1] - T.Y[i0]) * clamp(((c.x - T.X[i0]) * Math.sin(T.H[i0]) + (c.z - T.Z[i0]) * Math.cos(T.H[i0])) / M.STEP, 0, 1);
    G.y = yRoad;
    const pitch = Math.atan2(T.Y[Math.min(T.N - 1, i0 + 2)] - T.Y[Math.max(0, i0 - 2)], 4 * M.STEP);
    placeCar(G.mine, c, G.y, pitch, inp, dt);
    // 고스트
    if (G.ghost && (racing || G.phase === 'done')) {
      const gd = G.ghost.data, ft = ((G.phase === 'done' ? G.endMs : t - G.t0) / M.GHOST_DT);
      const a = gd[Math.min(gd.length - 1, Math.floor(ft))], b = gd[Math.min(gd.length - 1, Math.floor(ft) + 1)], f = ft - Math.floor(ft);
      const gx = lerp(a[0], b[0], f) / 10, gz = lerp(a[1], b[1], f) / 10, gh = a[2] / 100 + angWrap(b[2] / 100 - a[2] / 100) * f;
      G.ghost.idx = M.nearest(T, gx, gz, G.ghost.idx, 40).i;
      const gm = G.ghost.mesh.g; gm.position.set(gx, T.Y[G.ghost.idx], gz); gm.rotation.set(0, gh, 0); gm.visible = Math.hypot(gx - c.x, gz - c.z) > 3.2 || G.cam === 'chase';
    }
    // 연기 · 자국
    const spd = Math.hypot(c.vx, c.vy), skidAmt = clamp((Math.abs(c.slipR || 0) - 0.09) * 5, 0, 1) + (inp.hb && spd > 5 ? 0.6 : 0) + (inp.brk && c.vx > 15 && !inp.thr ? 0.2 : 0);
    const rearZ = -G.car.wb * 0.48;
    for (const [kk, side] of [[0, 0.8], [1, -0.8]]) {
      const wx = c.x + Math.sin(c.h) * rearZ + Math.cos(c.h) * side, wz = c.z + Math.cos(c.h) * rearZ - Math.sin(c.h) * side;
      if (skidAmt > 0.35 && spd > 4) {
        addSkid(kk, wx, G.y, wz, c.h);
        const sm = G.smoke; if (Math.random() < skidAmt * (CFG.low ? 0.35 : 0.8)) { const j = sm.n++ % sm.MAX; sm.pos.set([wx, G.y + 0.3, wz], j * 3); sm.vel.set([(Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5], j * 3); sm.life[j] = 1.4; }
      } else G.skid.last[kk] = null;
    }
    const sm = G.smoke;
    for (let j = 0; j < sm.MAX; j++) { if (sm.life[j] <= 0) { sm.pos[j * 3 + 1] = -9999; continue; } sm.life[j] -= dt; for (let q = 0; q < 3; q++) sm.pos[j * 3 + q] += sm.vel[j * 3 + q] * dt; }
    sm.g.attributes.position.needsUpdate = true;
    // 기어 · 회전수 (보이는 것과 소리용)
    const vr = c.vx / G.car.top;
    let gear = G.gear || 1;
    while (gear < 6 && vr > GEARS[gear] + 0.02) gear++;
    while (gear > 1 && vr < GEARS[gear - 1] - 0.03) gear--;
    G.gear = gear;
    const lo = GEARS[gear - 1], hi = GEARS[gear];
    const rpm = c.vx < -0.5 ? 1500 + Math.abs(c.vx) * 300 : clamp(1000 + ((vr - lo) / (hi - lo)) * 6400 + (inp.thr && Math.abs(c.slipR) > 0.15 ? 900 : 0), 900, 7800);
    G.rpm = lerp(G.rpm || 900, G.phase === 'count' && k.up ? 6500 : rpm, 1 - Math.exp(-dt * 10));
    if (G.au) {
      const a = G.au, at = a.ctx.currentTime;
      a.o1.frequency.setTargetAtTime(G.rpm / 30, at, 0.03); a.o2.frequency.setTargetAtTime(G.rpm / 30, at, 0.03);
      a.eg.gain.setTargetAtTime(0.06 + (inp.thr || (G.phase === 'count' && k.up) ? 0.1 : 0.02), at, 0.05);
      a.sq.gain.setTargetAtTime(clamp(skidAmt, 0, 1) * clamp(spd / 15, 0, 1) * 0.22, at, 0.05);
      a.wg.gain.setTargetAtTime(clamp(spd / 60, 0, 1) * 0.25, at, 0.1);
    }
    camera(dt, pitch);
    // 해는 차를 따라 움직여요 (그림자)
    G.sun.position.set(c.x + 30, G.y + 50, c.z - 20); G.sun.target.position.set(c.x, G.y, c.z);
    G.renderer.render(G.scene, G.camera);
    hudTick(t, spd);
  }
  // 가드레일에 부딪히기
  function walls() {
    const T = G.T, c = G.c;
    const n = M.nearest(T, c.x, c.z, G.idx, 12), lim = M.HALF + 0.35 - 0.95;
    if (Math.abs(n.lat) <= lim) return;
    const s = Math.sign(n.lat), h = T.H[n.i], lx = Math.cos(h) * s, lz = -Math.sin(h) * s; // 벽 쪽 방향
    const over = Math.abs(n.lat) - lim;
    c.x -= lx * over; c.z -= lz * over;
    const fx = Math.sin(c.h), fz = Math.cos(c.h), clx = Math.cos(c.h), clz = -Math.sin(c.h);
    let vx = fx * c.vx + clx * c.vy, vz = fz * c.vx + clz * c.vy;
    const into = vx * lx + vz * lz;
    if (into > 0) {
      vx -= lx * into * 1.3; vz -= lz * into * 1.3;
      const loss = 1 - Math.min(0.4, into * 0.035); vx *= loss; vz *= loss;
      c.w *= 0.55; c.w += -s * into * 0.02;
      if (into > 3) { G.shake = Math.min(0.5, into / 25); bump(into / 18); if (navigator.vibrate) try { navigator.vibrate(30); } catch { /* */ } }
    }
    c.vx = vx * fx + vz * fz; c.vy = vx * clx + vz * clz;
  }
  function placeCar(cm, c, y, pitch, inp, dt) {
    cm.g.position.set(c.x, y, c.z);
    cm.g.rotation.order = 'YXZ';
    cm.g.rotation.set(-pitch, c.h, 0);
    // 차체가 코너에서 기울고, 브레이크에 앞이 숙여져요
    const latG = clamp((c.vx * c.w) / 9.81, -1.3, 1.3), lonG = clamp((c.ax || 0) / 9.81, -1.2, 1.2);
    cm.roll = lerp(cm.roll || 0, latG * 0.045, 1 - Math.exp(-dt * 6)); cm.pit = lerp(cm.pit || 0, lonG * 0.025, 1 - Math.exp(-dt * 6));
    cm.body.rotation.set(cm.pit, 0, cm.roll);
    const spin = (c.vx * dt) / 0.33;
    for (const w of cm.wheels) { w.spin.rotation.x += spin; if (w.front) w.pivot.rotation.y = c.delta || 0; }
    cm.wheelPivot.rotation.z = lerp(cm.wheelPivot.rotation.z, 0, 0);
    cm.swHub.rotation.z = (c.delta || 0) * 6.5; // 핸들은 바퀴보다 많이 돌아가요
    cm.tailM.emissiveIntensity = inp.brk ? 2.4 : 0.5;
  }
  function camera(dt, pitch) {
    const c = G.c, cam = G.camera, cm = G.mine;
    const inside = G.cam === 'cockpit';
    cm.cockpit.visible = inside;
    cm.roof.visible = !inside; // 안에서 보면 지붕 아랫면이 화면을 가려요
    if (G.cam === 'chase') {
      // 달리는 방향을 따라가서 드리프트 각도가 보여요
      const vh = Math.hypot(c.vx, c.vy) > 4 && c.vx > 0 ? c.h + Math.atan2(c.vy, c.vx) * -1 * -1 : c.h;
      const vdir = Math.hypot(c.vx, c.vy) > 4 && c.vx > 0 ? c.h - Math.atan2(-c.vy, c.vx) : c.h;
      void vh;
      G.camYaw = G.camYaw == null ? c.h : G.camYaw + angWrap(lerp(c.h, vdir, 0.55) - G.camYaw) * (1 - Math.exp(-dt * 5));
      const spd = Math.hypot(c.vx, c.vy), dist = 5.6 + clamp(spd / 70, 0, 1) * 1.4, hgt = 1.9;
      const tx = c.x - Math.sin(G.camYaw) * dist, tz = c.z - Math.cos(G.camYaw) * dist, ty = G.y + hgt;
      const k = 1 - Math.exp(-dt * 9);
      if (!G.camInit) { cam.position.set(tx, ty, tz); G.camInit = true; }
      cam.position.set(lerp(cam.position.x, tx, k), lerp(cam.position.y, ty, 1 - Math.exp(-dt * 5)), lerp(cam.position.z, tz, k));
      cam.lookAt(c.x + Math.sin(G.camYaw) * 3, G.y + 1.0, c.z + Math.cos(G.camYaw) * 3);
      cam.fov = lerp(cam.fov, 60 + clamp(spd / 70, 0, 1) * 12, 1 - Math.exp(-dt * 3));
    } else {
      // 차 안 카메라: 차와 같이 움직여요 (운전석은 왼쪽 자리, 핸들과 손이 보여요)
      const off = inside ? new THREE.Vector3(0.37, 1.18, -0.42) : new THREE.Vector3(0, 1.08, 1.15);
      cm.g.updateMatrixWorld();
      const p = off.clone().applyMatrix4(cm.body.matrixWorld);
      const look = new THREE.Vector3(inside ? 0.37 : 0, inside ? 0.9 : 0.95, 12).applyMatrix4(cm.body.matrixWorld);
      cam.position.copy(p); cam.lookAt(look);
      cam.fov = inside ? 66 : 66;
      G.camInit = false;
    }
    if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt); cam.position.x += (Math.random() - 0.5) * G.shake * 0.5; cam.position.y += (Math.random() - 0.5) * G.shake * 0.5; }
    cam.updateProjectionMatrix();
    void pitch;
  }
  function hudTick(t, spd) {
    const H = G.H, T = G.T;
    if (G.hudAt && t - G.hudAt < 66) return; G.hudAt = t;
    const rt = G.phase === 'race' ? t - G.t0 : G.phase === 'done' ? G.endMs : 0;
    H.time.textContent = M.fmt(rt);
    H.spd.textContent = Math.round(spd * 3.6);
    H.gear.textContent = G.c.vx < -0.5 ? 'R' : G.c.vx < 0.5 && !G.keys.up ? 'N' : String(G.gear);
    H.rpm.style.width = clamp((G.rpm - 800) / 7200, 0, 1) * 100 + '%';
    H.rpm.classList.toggle('red', G.rpm > 7000);
    const done = Math.min(G.cornerNext, T.corners.length);
    H.count.textContent = `${Math.min(done + 1, T.corners.length)} / ${T.corners.length} 굽이`;
    H.prog.style.width = clamp((G.maxIdx - T.startI) / (T.finishI - T.startI), 0, 1) * 100 + '%';
    // 페이스노트: 다음 굽이 방향·급한 정도·거리
    const cn = T.corners[G.cornerNext];
    if (cn && G.phase !== 'done') {
      const dist = Math.max(0, (cn.i0 - G.idx) * M.STEP), inC = G.idx >= cn.i0;
      const nx = T.corners[G.cornerNext + 1], chain = nx && (nx.i0 - cn.i1) * M.STEP < 40;
      H.note.className = 'rr-note s' + cn.sev + (inC ? ' in' : '');
      fill(H.note, h('b', null, cn.sev === 0 ? (cn.dir > 0 ? '↶' : '↷') : cn.dir > 0 ? '↰' : '↱'),
        h('span', null, h('em', null, `${cn.dir > 0 ? '왼쪽' : '오른쪽'} ${cn.sev === 0 ? '헤어핀' : cn.sev}`), h('i', null, inC ? '굽이 안' : `${Math.round(dist)}m`)),
        chain && h('span', { class: 'rr-chain' }, `→ 바로 ${nx.dir > 0 ? '왼쪽' : '오른쪽'} ${nx.sev === 0 ? 'U' : nx.sev}`));
    } else fill(H.note);
    H.msg.textContent = G.wrongT > 1 ? '⚠️ 거꾸로 가고 있어요!' : '';
  }
  async function finish(ms) {
    G.phase = 'done'; G.endMs = ms;
    G.ghostRec.push([Math.round(G.c.x * 10), Math.round(G.c.z * 10), Math.round(G.c.h * 100)]); // 결승선을 넘은 순간도 남겨요
    const g = G, prevPb = G.pb;
    flash('FINISH!', 2000, 'go');
    const box = h('div', { class: 'rr-fin' }, h('h2', null, '🏁 완주!'), h('b', { class: 'rr-ft' }, M.fmt(ms)),
      h('p', { class: 'rr-fs' }, prevPb ? (ms < prevPb ? `🎉 내 최고 기록! ${((prevPb - ms) / 1000).toFixed(3)}초 단축` : `내 최고보다 +${((ms - prevPb) / 1000).toFixed(3)}초`) : '첫 완주 기록이에요!'),
      h('p', { class: 'rr-fr' }, '기록 확인 중…'),
      h('div', { class: 'rr-fb' },
        h('button', { type: 'button', class: 'rr-go', onclick: () => start(g.T.id) }, '다시 달리기'),
        h('button', { type: 'button', class: 'rr-sec', onclick: () => menu() }, '메뉴 · 랭킹')));
    setTimeout(() => { if (G === g) G.wrap.append(box); }, 1200);
    try {
      const r = await api('/api/rr/record', { course: g.T.id, ms: Math.round(ms), car: g.car.id, paint: g.paint, ghost: g.ghostRec });
      box.querySelector('.rr-fr').textContent = r.best ? `🏆 랭킹 ${r.rank}위에 올랐어요!` : `지금 랭킹 ${r.rank}위 (최고 기록 ${M.fmt(r.bestMs)})`;
    } catch (ex) { box.querySelector('.rr-fr').textContent = ex.message; }
  }

  return { open, close, debug: () => G, sim: { step, carPhys } };
})();
