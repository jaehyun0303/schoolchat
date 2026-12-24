'use strict';
/* 🏁 디톡 레이서 R (DTalk Racer Reality) — 진짜 차처럼 달리는 산길 고개 타임어택.
   디톡 레이서(카트)와는 다른 게임이에요. 타이어 미끄러짐을 계산하는 물리로 그립 주행과 드리프트를 해요.
   차 물리는 rrphys.js(RRPhys), 세상·차 모양·효과는 rr/*.js(출발할 때 불러와요), 코스·차·기록 검사는 rrmap.js(RRMap)를 서버와 같이 써요. app.js의 h, fill, api, toast, S를 같이 써요. */
const RR = (() => {
  const M = window.RRMap;
  const PH = window.RRPhys;
  let THREE = null, L = null; // L: 세상(W) · 차(C) · 효과(F)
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

  async function libs() { if (L) return; const [t, W, C, F] = await Promise.all(['/vendor/three/build/three.module.js', '/rr/world.js', '/rr/car.js', '/rr/fx.js'].map((u) => import(u))); THREE = t; L = { W, C, F }; }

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
            h('div', { class: 'rr-opt' }, h('span', null, '카메라'), seg('cam', CAMS)),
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
  //  판 시작 / 진행   (차 물리 = rrphys.js, 세상·차·효과 모양 = rr/*.js)
  // =========================================================
  const CAMS = [['chase', '뒤에서'], ['bumper', '범퍼 (56cm)'], ['hood', '보닛'], ['cockpit', '운전석']];
  async function start(courseId) {
    stop();
    const T = M.track(courseId), car = M.carOf(CFG.car), paint = paintOf(), low = !!CFG.low;
    const wrap = h('div', { class: 'rr-game' }, h('div', { class: 'rr-load' }, h('div', { class: 'rr-spin' }), h('b', null, '산길을 만드는 중…'), h('i', null, `${T.corners.length}굽이 · ${(T.len / 1000).toFixed(1)}km`)));
    fill(root, wrap);
    try { await libs(); } catch { if (root && root.contains(wrap)) fill(wrap, h('div', { class: 'rr-load' }, h('b', null, '게임 파일을 불러오지 못했어요'), h('i', null, '인터넷을 확인하고 다시 열어 주세요'), h('button', { type: 'button', class: 'rr-sec', style: 'width:auto', onclick: menu }, '메뉴로'))); return; }
    if (!root || !root.contains(wrap)) return;
    await new Promise((r) => setTimeout(r, 30));
    if (!root || !root.contains(wrap)) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false; }
    catch { fill(wrap, h('div', { class: 'rr-load' }, h('b', null, '이 기기에서는 3D 화면을 쓸 수 없어요'))); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const world = L.W.build(THREE, renderer, M, T, low); renderer.toneMappingExposure = world.K.expo;
    const camera = new THREE.PerspectiveCamera(62, 1, 0.06, 3000), scene = world.scene;
    const mine = L.C.carMesh(THREE, car, paint, { low }); scene.add(mine.g);
    const cock = L.C.cockpit(THREE, car, paint); cock.g.visible = false; mine.body.parent.add(cock.g);
    const sI = T.startI - 3;
    G = { T, car, paint, low, P: PH.make(car), c: PH.fresh(T.X[sI], T.Z[sI], T.H[sI]), y: T.Y[sI], renderer, camera, scene, world, mine, cock, wrap, keys: {}, ghostRec: [], splits: [], idx: sI, maxIdx: sI, cornerNext: 0, phase: 'count', t0: 0, last: now(), acc: 0, time: 0, cam: CAMS.some((q) => q[0] === CFG.cam) ? CFG.cam : 'chase', tilt: 0, shake: 0, hit: 0, wrongT: 0, dr: { pts: 0, t: 0, idle: 0, mul: 1, total: 0 } };
    G.post = low ? null : L.F.post(THREE, renderer); G.fx = L.F.particles(THREE, scene, low, T.def.sky === 'dusk' ? 0xffd6c4 : 0xffffff); G.wind = L.F.wind(THREE, scene, low); G.skid = L.F.skids(THREE, scene);
    wrap.replaceChildren(renderer.domElement);
    renderer.domElement.className = 'rr-cv';
    hud();
    if (!CFG.mute) { try { G.au = L.F.sound(car); } catch { /* 소리 없이 */ } }
    input();
    loadGhost();
    G.resize = () => { const r = wrap.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
    addEventListener('resize', G.resize); G.resize(); G.pace = DPerf.auto(renderer, G.resize);
    G.last = now(); G.goAt = now() + 3600;
    G.loop = () => { if (!G || !G.loop) return; G.raf = requestAnimationFrame(G.loop); const pt = performance.now(); if (G.paceT) G.pace((pt - G.paceT) / 1000); G.paceT = pt; frame(); };
    G.raf = requestAnimationFrame(G.loop);
  }
  function stop() {
    if (!G) return;
    const g = G; G = null;
    cancelAnimationFrame(g.raf); g.loop = null;
    removeEventListener('resize', g.resize);
    if (g.kd) { removeEventListener('keydown', g.kd); removeEventListener('keyup', g.ku); removeEventListener('blur', g.blur); }
    if (g.ori) removeEventListener('deviceorientation', g.ori);
    if (g.au) { try { g.au.ctx.close(); } catch { /* */ } }
    g.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); } });
    for (const o of g.world.owned) o.dispose(); if (g.post) g.post.dispose();
    g.renderer.dispose(); g.renderer.forceContextLoss();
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
    G.blur = () => { if (G) G.keys = {}; }; // 다른 창으로 가면 누르고 있던 버튼을 놓아요
    addEventListener('keydown', G.kd); addEventListener('keyup', G.ku); addEventListener('blur', G.blur);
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
  function cycleCam() { const i = CAMS.findIndex((q) => q[0] === G.cam), n = CAMS[(i + 1) % CAMS.length]; G.cam = n[0]; CFG.cam = G.cam; save(); flash('📷 ' + n[1], 900); }
  function resetCar() {
    if (!G || G.phase !== 'race') return;
    const T = G.T, i = clamp(G.idx, 2, T.N - 3);
    G.c = PH.fresh(T.X[i], T.Z[i], T.H[i]); G.camYaw = null; G.dr.pts = 0;
    flash('도로로 돌아왔어요', 900);
  }
  function quitAsk() { if (!G) return; if (G.phase === 'done' || confirm('달리기를 그만두고 메뉴로 갈까요?')) menu(); }

  // ----- 고스트 -----
  async function loadGhost() {
    if (CFG.ghost === 'off') return;
    try {
      const r = await api(`/api/rr/ghost?course=${G.T.id}&who=${CFG.ghost}`);
      if (!G || !r.ghost) return;
      const gm = L.C.carMesh(THREE, M.carOf(r.car), r.paint || M.carOf(r.car).color, { ghost: true });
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
    const H = (G.H = {}), T = G.T;
    H.time = h('b', null, '0:00.000'); H.best = h('i'); H.ghostName = h('i', { class: 'rr-gn' }); H.note = h('div', { class: 'rr-note' }); H.count = h('div', { class: 'rr-cn' }); H.prog = h('u');
    H.spd = h('b', null, '0'); H.gear = h('em', null, 'N'); H.rpm = h('div', { class: 'rr-rpm' }, Array.from({ length: 20 }, (_, i) => h('i', { class: i > 16 ? 'r' : i > 11 ? 'y' : 'g' })));
    H.msg = h('div', { class: 'rr-msg' }); H.pop = h('div', { class: 'rr-pops' }); H.lights = h('div', { class: 'rr-lights' }, [0, 1, 2].map(() => h('i')));
    H.drift = h('div', { class: 'rr-drift' }, h('i', null, 'DRIFT'), h('b'), h('em')); H.map = h('canvas', { class: 'rr-map', width: 220, height: 220 }); H.vig = h('div', { class: 'rr-vig' });
    G.wrap.append(H.vig,
      h('div', { class: 'rr-tl' }, H.time, H.best, H.ghostName), H.note,
      h('div', { class: 'rr-tr' }, H.count, h('div', { class: 'rr-pb' }, H.prog),
        h('div', { class: 'rr-tools' },
          h('button', { type: 'button', title: '카메라 (C)', onclick: (e) => { e.currentTarget.blur(); cycleCam(); } }, '📷'),
          h('button', { type: 'button', title: '도로로 돌아가기 (R)', onclick: (e) => { e.currentTarget.blur(); resetCar(); } }, '↺'),
          h('button', { type: 'button', title: '메뉴 (Esc)', onclick: (e) => { e.currentTarget.blur(); quitAsk(); } }, '≡'))),
      H.map, h('div', { class: 'rr-dash' }, H.rpm, h('div', { class: 'rr-dr' }, H.gear, h('div', { class: 'rr-sp' }, H.spd, h('span', null, 'km/h')))),
      H.drift, H.lights, H.msg, H.pop);
    getBest(); void T;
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
  function audioWake() { if (G && G.au && G.au.ctx.state === 'suspended') G.au.ctx.resume(); }

  // ----- 매 프레임 -----
  const wob = (x) => Math.sin(x) * 0.5 + Math.sin(x * 2.17 + 1.3) * 0.3 + Math.sin(x * 4.63 + 4) * 0.2; // 부드럽게 떨리는 값 (-1~1)
  function frame() {
    const t = now(), T = G.T, c = G.c, k = G.keys, dt = Math.min(0.05, (t - G.last) / 1000); G.last = t; G.time += dt;
    if (G.phase === 'count') {
      const left = G.goAt - t, on = left < 3000 ? Math.min(3, Math.floor((3000 - left) / 1000) + 1) : 0;
      [...G.H.lights.children].forEach((el, i) => el.classList.toggle('on', i < on));
      if (left <= 0) { G.phase = 'race'; G.t0 = t; const l = G.H.lights; l.classList.add('go'); setTimeout(() => l.remove(), 900); flash('GO!', 900, 'go'); }
    }
    const racing = G.phase === 'race', analog = CFG.tilt && isTouch(), want = analog ? G.tilt : (k.left ? 1 : 0) - (k.right ? 1 : 0);
    const inp = { thr: racing && k.up ? 1 : 0, brk: (!racing && G.phase !== 'done') || k.down ? 1 : 0, steer: 0, hb: racing && !!k.hb, assist: CFG.assist, rev: racing && !!k.down };
    if (G.phase === 'done') { inp.thr = 0; inp.brk = 0.35; inp.hb = false; }
    // 물리: 1/120초씩. 오르막, 노면의 잔 굴곡, 연석을 밟는지도 같이 알려 줘요
    let hit = 0, shifted = 0; G.acc += dt;
    while (G.acc >= 1 / 120) {
      const s = 1 / 120, n = M.nearest(T, c.x, c.z, G.idx, 12), i = clamp(n.i, 0, T.N - 2), bit = n.lat > 0 ? 1 : 2, v = Math.abs(c.vx); G.idx = n.i;
      const curb = Math.abs(n.lat) > M.HALF - 1.55 && (G.world.curb[i] & bit) ? 1 : 0, m = i * M.STEP + v * G.acc; G.curb = curb; G.run = (G.run || 0) + v * s;
      const bump = (wob(G.run * 0.55) * 0.3 + wob(G.run * 2.1) * 0.16 + (curb ? wob(G.run * 9) * 0.75 : 0)) * clamp(v / 22, 0, 1); void m;
      inp.steer = PH.steer(c, want, s, analog);
      PH.step(G.P, c, inp, s, { grade: Math.atan2(T.Y[i + 1] - T.Y[i], M.STEP), bump });
      if (c.shifted) { shifted = c.shifted; c.shifted = 0; }
      hit = Math.max(hit, PH.wall(M, T, c, G.idx, s)); G.acc -= s;
    }
    const spd = Math.hypot(c.vx, c.vy), i0 = clamp(G.idx, 0, T.N - 2);
    if (racing) {
      if (G.idx > G.maxIdx) G.maxIdx = G.idx;
      G.wrongT = Math.cos(angWrap(c.h - T.H[G.idx])) < -0.3 && c.vx > 3 ? G.wrongT + dt : 0;
      const rt = t - G.t0;
      while (G.ghostRec.length * M.GHOST_DT <= rt) G.ghostRec.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]);
      while (G.cornerNext < T.corners.length && G.maxIdx >= T.corners[G.cornerNext].i1) {
        const ci = G.cornerNext; G.splits[ci] = rt; G.cornerNext++;
        const gs = G.ghost && G.ghost.splits && G.ghost.splits[ci];
        if (gs != null && ((ci + 1) % 3 === 0 || ci === T.corners.length - 1)) { const dd = rt - gs; flash(`${ci + 1}굽이 ${dd <= 0 ? '−' : '+'}${(Math.abs(dd) / 1000).toFixed(2)}`, 1500, dd <= 0 ? 'fast' : 'slow'); }
      }
      if (G.maxIdx >= T.finishI) finish(rt);
    }
    // 높이·기울기는 도로를 따라가요
    const roadY = (x, z, i) => { i = clamp(i, 0, T.N - 2); return T.Y[i] + (T.Y[i + 1] - T.Y[i]) * clamp(((x - T.X[i]) * Math.sin(T.H[i]) + (z - T.Z[i]) * Math.cos(T.H[i])) / M.STEP, -0.5, 1.5); };
    G.y = lerp(G.y, roadY(c.x, c.z, i0) + 0.02, 1 - Math.exp(-dt * 40));
    const slope = Math.atan2(T.Y[Math.min(T.N - 1, i0 + 2)] - T.Y[Math.max(0, i0 - 2)], 4 * M.STEP) * Math.cos(angWrap(c.h - T.H[i0])); G.slope = lerp(G.slope || 0, slope, 1 - Math.exp(-dt * 14));
    placeCar(c, inp, dt, spd);
    ghostTick(t, racing);
    effects(c, inp, dt, spd, hit, shifted);
    camera(c, inp, dt, spd);
    G.world.update(c.x, G.y, c.z, G.idx);
    const fast = clamp((spd - 20) / 45, 0, 1), inside = G.cam === 'cockpit';
    if (G.post) { const u = G.post.u; u.blur.value = fast * fast * (inside ? 0.05 : G.cam === 'chase' ? 0.085 : 0.13); u.vig.value = 0.24 + fast * 0.22; u.hit.value = G.hit; u.c.value.set(0.5, G.cam === 'chase' ? 0.5 : 0.52); G.post.render(G.scene, G.camera); } else G.renderer.render(G.scene, G.camera);
    hudTick(t, spd, c, fast);
  }
  function ghostTick(t, racing) {
    if (!G.ghost || !(racing || G.phase === 'done')) return;
    const T = G.T, c = G.c, gd = G.ghost.data, ft = (G.phase === 'done' ? G.endMs : t - G.t0) / M.GHOST_DT, a = gd[Math.min(gd.length - 1, Math.floor(ft))], b = gd[Math.min(gd.length - 1, Math.floor(ft) + 1)], f = ft - Math.floor(ft);
    const gx = lerp(a[0], b[0], f) / 10, gz = lerp(a[1], b[1], f) / 10, gh = a[2] / 100 + angWrap(b[2] / 100 - a[2] / 100) * f, i = (G.ghost.idx = M.nearest(T, gx, gz, G.ghost.idx, 40).i), gm = G.ghost.mesh.g;
    gm.position.set(gx, T.Y[i] + 0.02, gz); gm.rotation.set(-Math.atan2(T.Y[Math.min(T.N - 1, i + 1)] - T.Y[Math.max(0, i - 1)], 2 * M.STEP), gh, 0, 'YXZ'); gm.visible = Math.hypot(gx - c.x, gz - c.z) > (G.cam === 'chase' ? 1.5 : 4.5); G.ghost.at = [gx, gz];
  }
  // 연기 · 자국 · 불꽃 · 배기 불 · 소리
  function effects(c, inp, dt, spd, hit, shifted) {
    const sn = Math.sin(c.h), cs = Math.cos(c.h), W = (x, z) => [c.x + sn * z + cs * x, c.z + cs * z - sn * x], vel = [sn * c.vx + cs * c.vy, cs * c.vx - sn * c.vy], fxOn = G.low ? 0.4 : 1;
    const rear = spd > 4 ? clamp((Math.abs(c.slipR) - 0.11) * 6, 0, 1) + (inp.hb && spd > 5 ? 0.55 : 0) + clamp(c.spin - 0.25, 0, 0.5) : inp.thr ? clamp(c.spin, 0, 0.6) : 0, brk = inp.brk && c.vx > 14 && !inp.thr && G.phase === 'race' ? 0.22 : 0, front = spd > 6 ? clamp((Math.abs(c.slipF) - 0.14) * 4, 0, 0.6) : 0;
    G.mine.wheels.forEach((w, k) => { const p = W(w.pivot.position.x, w.pivot.position.z), a = clamp((w.front ? front : rear) + brk, 0, 1); G.skid(k, p[0], G.y + Math.tan(G.slope) * w.pivot.position.z - 0.01, p[1], c.h, a); if (!w.front && a > 0.3 && Math.random() < a * 60 * dt * fxOn) G.fx.smoke([p[0], G.y + 0.22, p[1]], vel, clamp(a, 0.35, 1)); });
    if (G.curb && spd > 12 && Math.random() < 25 * dt * fxOn) { const s = M.nearest(G.T, c.x, c.z, G.idx, 8).lat > 0 ? 1 : -1, p = W(s * 0.9, -1.2); G.fx.dust([p[0], G.y + 0.15, p[1]], vel); }
    if (c.wallS && hit > 0.25 && spd > 5) { const h0 = G.T.H[G.idx], lx = Math.cos(h0) * c.wallS, lz = -Math.sin(h0) * c.wallS, n = Math.min(14, 2 + hit * 2) * fxOn; for (let i = 0; i < n; i++) { const z = Math.random() * 3 - 1.2; G.fx.spark([c.x + lx * 0.95 + Math.sin(h0) * z, G.y + 0.45 + Math.random() * 0.25, c.z + lz * 0.95 + Math.cos(h0) * z], vel); } }
    if (hit > 1.5) { G.shake = Math.max(G.shake, Math.min(1, hit / 11)); G.hit = Math.min(1, hit / 9); if (G.au && !(G.hitAt > G.time - 0.18)) { G.hitAt = G.time; G.au.hit(hit / 12, 500); } if (hit > 3 && navigator.vibrate) try { navigator.vibrate(30); } catch { /* */ } if (hit > 2.5) endDrift(true); }
    G.hit = Math.max(0, G.hit - dt * 2.2);
    if ((shifted === 1 && c.rpm > 5200) || (G.lift && c.rpm > 5600 && !inp.thr)) { for (const p of G.mine.pipes) { const q = W(p[0], p[2]); G.fx.flame([q[0], G.y + p[1] + 0.04, q[1]], [vel[0] * 0.97, vel[1] * 0.97]); } if (G.au) G.au.pop(); if (shifted) G.kick = 1; }
    G.lift = inp.thr > 0;
    G.fx.tick(dt, G.renderer.domElement.height / (2 * Math.tan((G.camera.fov * Math.PI) / 360)));
    G.wind(dt, G.camera, [vel[0] || sn, 0, vel[1] || cs], G.cam === 'cockpit' ? 0 : spd);
    // 드리프트 점수 (재미로 보는 점수예요. 기록에는 상관없어요)
    if (hit > 0) G.rub = G.time; const d = G.dr, on = !(G.rub > G.time - 0.25) && G.phase === 'race' && spd > 9 && Math.abs(c.beta) > 0.13 && Math.abs(c.beta) < 1.2; if (on) { d.t += dt; d.idle = 0; d.pts += dt * spd * Math.abs(c.beta) * 38 * d.mul; d.mul = Math.min(5, 1 + Math.floor(d.t / 1.3)); } else if (d.pts) { d.idle += dt; if (d.idle > 1.1) endDrift(false); }
    if (G.au) { const thr = inp.thr || (G.phase === 'count' && G.keys.up) ? 1 : 0, rpm = (G.rpm = G.phase === 'count' ? lerp(G.rpm || 950, G.keys.up ? 6300 : 950, 1 - Math.exp(-dt * 7)) : c.rpm); G.au.tick({ rpm, thr, cut: c.cut > 0, spd, skid: clamp(rear + front * 0.8 + brk, 0, 1) * clamp(spd / 14, 0, 1), curb: G.curb ? clamp(spd / 25, 0, 1) : 0 }); } else G.rpm = c.rpm;
  }
  function endDrift(bad) { const d = G.dr; if (d.pts > 150) { if (bad) flash('드리프트 끊김!', 900, 'slow'); else { d.total += d.pts; flash(`드리프트 +${Math.round(d.pts).toLocaleString()}`, 1300, 'fast'); } } d.pts = d.t = d.idle = 0; d.mul = 1; }
  function placeCar(c, inp, dt, spd) {
    const cm = G.mine; cm.g.position.set(c.x, G.y, c.z); cm.g.rotation.set(-G.slope, c.h, 0, 'YXZ');
    cm.body.rotation.set(c.pit, 0, c.roll); cm.body.position.y = c.hv;
    for (const w of cm.wheels) { w.spin.rotation.x += (c.vx * dt) / cm.K.wheel * (!w.front && inp.hb && spd > 4 ? 0.05 : 1); w.pivot.position.y = w.y + clamp(-c.hv * 0.4 - c.roll * w.s * 0.25, -0.03, 0.03); if (w.front) w.pivot.rotation.y = c.delta || 0; }
    const st = clamp(c.sv * 1.05 + (c.delta || 0) * 1.3, -1.9, 1.9); G.cock.hub.rotation.z = lerp(G.cock.hub.rotation.z, -st, 1 - Math.exp(-dt * 18));
    cm.mats.tail.color.setRGB(...(inp.brk ? [3.2, 0.12, 0.08] : [0.75, 0.02, 0.02]));
  }
  const V = () => (V.a || (V.a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Quaternion()]));
  function camera(c, inp, dt, spd) {
    const cam = G.camera, cm = G.mine, [p, look, up, eu, q] = V(), f = clamp(spd / 68, 0, 1), mode = G.cam, was = G.camWas; G.camWas = mode; if (was !== mode) G.wrap.classList.toggle('in-car', mode === 'cockpit');
    const inside = mode === 'cockpit', bump = mode === 'bumper'; G.cock.g.visible = inside; cm.body.visible = !inside && !bump; for (const w of cm.wheels) w.pivot.visible = cm.body.visible;
    // 흔들림: 평소에는 아주 조금, 노면이 거칠면 가끔 툭툭, 부딪히면 크게
    G.shake = Math.max(0, G.shake - dt * 2.4); G.kick = Math.max(0, (G.kick || 0) - dt * 5); const s = G.run || 0, burst = Math.max(0, wob(s * 0.031) - 0.25) * 1.6, am = (f * f * (0.35 + burst) + (G.curb ? 0.9 * clamp(spd / 20, 0, 1) : 0)) * (mode === 'chase' ? 0.5 : inside ? 0.6 : 1) + G.shake * 3, tt = G.time;
    const sx = wob(tt * 31) * am * 0.0042, sy = wob(tt * 37 + 5) * am * 0.0048, sr = wob(tt * 23 + 9) * am * 0.0028;
    let fov;
    if (mode === 'chase') {
      const vdir = spd > 4 && c.vx > 0 ? c.h + clamp(Math.atan2(c.vy, c.vx), -0.9, 0.9) : c.h; // 차가 실제로 가는 쪽을 봐서 드리프트 각도가 보여요
      if (was !== mode || G.camYaw == null) { G.camYaw = c.h; G.camD = 5.3; }
      G.camYaw += angWrap(lerp(c.h, vdir, 0.6) - G.camYaw) * (1 - Math.exp(-dt * 6.5)); G.camD = lerp(G.camD, 5.9 + f * 0.7 + clamp(c.ax / 9.8, -0.9, 0.7) * 0.75, 1 - Math.exp(-dt * 5));
      const a = G.camYaw + c.w * 0.05, d = G.camD, y = 1.78 - f * 0.2, sl = Math.tan(G.slope); p.set(c.x - Math.sin(a) * d, G.y + y - sl * d, c.z - Math.cos(a) * d);
      const nb = M.nearest(G.T, p.x, p.z, G.idx, 14), lim = M.HALF + 0.15; if (Math.abs(nb.lat) > lim) { const o = Math.abs(nb.lat) - lim, sg = Math.sign(nb.lat), hh = G.T.H[nb.i]; p.x -= Math.cos(hh) * sg * o; p.z += Math.sin(hh) * sg * o; } p.y = Math.max(p.y, G.T.Y[nb.i] + 0.9);
      const la = 7 + f * 5; look.set(c.x + Math.sin(a) * la + Math.cos(a) * c.w * 0.5, G.y + 0.2 + sl * la, c.z + Math.cos(a) * la - Math.sin(a) * c.w * 0.5); fov = 56 + f * 25; G.lean = lerp(G.lean || 0, clamp((c.vx * c.w) / 9.8, -1, 1) * 0.022, 1 - Math.exp(-dt * 4));
    } else {
      const K = cm.K; if (inside) { p.set(...G.cock.eye); look.set(...G.cock.look); p.x += clamp((c.ay || 0) / 9.8, -1, 1) * -0.03; p.z -= clamp(c.ax / 9.8, -1, 1) * 0.035; } else if (bump) { p.set(0, 0.54, K.zf + 0.02); look.set(0, 0.62, 14); } else { p.set(0, G.car.id === 'volt' ? 1.27 : G.car.id === 'atlas' ? 1.05 : 1.14, 0.98); look.set(0, 0.72, 14); }
      eu.set(c.pit * (inside ? 0.6 : 1), 0, c.roll * (inside ? 0.45 : 0.8)); q.setFromEuler(eu); p.applyQuaternion(q); look.applyQuaternion(q); p.y += c.hv * (inside ? 0.7 : 1); look.y += c.hv;
      look.x += clamp(c.vy * 0.35 + c.w * 0.9, -2.5, 2.5) * 0.8; cm.g.updateMatrixWorld(); p.applyMatrix4(cm.g.matrixWorld); look.applyMatrix4(cm.g.matrixWorld); if (inside) { G.cock.g.position.y = c.hv * 0.7; G.cock.g.rotation.set(c.pit * 0.6, 0, c.roll * 0.45); }
      fov = (inside ? 62 : bump ? 68 : 62) + f * (inside ? 12 : bump ? 26 : 22); G.lean = c.roll * (inside ? 0.3 : 0.55);
    }
    cam.position.copy(p); cam.position.y += sy * 0.6; up.set(0, 1, 0); cam.up.copy(up); cam.lookAt(look); cam.rotateX(sy); cam.rotateY(sx); cam.rotateZ((G.lean || 0) + sr);
    fov = clamp(fov + (cam.aspect < 1 ? 14 : 0) - G.kick * 1.2, 40, 104); cam.fov = was !== mode ? fov : lerp(cam.fov, fov, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); void inp;
  }
  // 굽이마다 '이 정도 속도면 돌아 나갈 수 있어요'
  const safeV = (cn) => Math.sqrt(1.0 * 9.81 * G.car.rear * (cn.radius + 2.2));
  function hudTick(t, spd, c, fast) {
    const H = G.H, T = G.T, on = Math.round(clamp((G.rpm - 1200) / (PH.RED - 1200), 0, 1) * 20); if (H.on !== on) { H.on = on; [...H.rpm.children].forEach((e, i) => e.classList.toggle('on', i < on)); H.rpm.classList.toggle('red', on >= 19); }
    const gear = c.vx < -0.5 ? 'R' : G.phase === 'count' ? 'N' : String(c.gear); if (G.cam === 'cockpit') G.cock.gauge(G.rpm, PH.RED, spd * 3.6, gear);
    if (G.hudAt && t - G.hudAt < 50) return; G.hudAt = t;
    H.time.textContent = M.fmt(G.phase === 'race' ? t - G.t0 : G.phase === 'done' ? G.endMs : 0);
    H.spd.textContent = Math.round(spd * 3.6); H.gear.textContent = gear; if (!G.post) H.vig.style.opacity = (0.25 + fast * 0.6).toFixed(2);
    H.count.textContent = `${Math.min(Math.min(G.cornerNext, T.corners.length) + 1, T.corners.length)} / ${T.corners.length} 굽이`;
    H.prog.style.width = clamp((G.maxIdx - T.startI) / (T.finishI - T.startI), 0, 1) * 100 + '%';
    const d = G.dr; H.drift.classList.toggle('on', d.pts > 60); if (d.pts > 60) { H.drift.children[1].textContent = Math.round(d.pts).toLocaleString(); H.drift.children[2].textContent = '×' + d.mul; }
    const cn = T.corners[G.cornerNext];
    if (cn && G.phase !== 'done') {
      const dist = Math.max(0, (cn.i0 - G.idx) * M.STEP), inC = G.idx >= cn.i0, nx = T.corners[G.cornerNext + 1], chain = nx && (nx.i0 - cn.i1) * M.STEP < 40, sv = safeV(cn), fastIn = cn.sev < 5 && spd > sv * 1.05 && (inC || dist < (spd * spd - sv * sv) / (2 * 8.2) + spd * 0.45);
      const key = [G.cornerNext, inC, fastIn].join(); if (H.key !== key) { H.key = key; H.note.className = 'rr-note s' + cn.sev + (inC ? ' in' : '') + (fastIn ? ' brk' : ''); H.dist = h('i'); fill(H.note, h('b', { class: cn.dir > 0 ? 'l' : 'r' }, cn.sev === 0 ? (cn.dir > 0 ? '↶' : '↷') : cn.dir > 0 ? '↰' : '↱'), h('span', null, h('em', null, fastIn ? '브레이크!' : `${cn.dir > 0 ? '왼쪽' : '오른쪽'} ${cn.sev === 0 ? '헤어핀' : cn.sev <= 2 ? '급커브' : cn.sev <= 4 ? '커브' : '완만한 커브'}`), H.dist), chain && h('span', { class: 'rr-chain' }, `→ 바로 ${nx.dir > 0 ? '왼쪽' : '오른쪽'}`)); }
      H.dist.textContent = `${inC ? '굽이 안' : Math.round(dist) + 'm'}${cn.sev < 5 ? ` · ${Math.round((sv * 3.6) / 5) * 5}km/h 정도로` : ''}`;
    } else if (H.key !== 'x') { H.key = 'x'; fill(H.note); }
    H.msg.textContent = G.wrongT > 1 ? '⚠️ 거꾸로 가고 있어요!' : '';
    minimap(c);
  }
  function minimap(c) {
    const cv = G.H.map, x = cv.getContext('2d'), T = G.T, W = cv.width, sn = Math.sin(c.h), cs = Math.cos(c.h), z = 0.62, P = (px, pz) => { const dx = px - c.x, dz = pz - c.z; return [W / 2 - (dx * cs - dz * sn) * z, W * 0.72 - (dx * sn + dz * cs) * z]; };
    x.clearRect(0, 0, W, W); const a = Math.max(0, G.idx - 50), b = Math.min(T.N - 1, G.idx + 150); x.lineJoin = x.lineCap = 'round';
    for (const [w, col] of [[15, 'rgba(8,10,16,.65)'], [8, '#f1f4fa']]) { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); for (let i = a; i <= b; i += 2) { const q = P(T.X[i], T.Z[i]); if (i === a) x.moveTo(...q); else x.lineTo(...q); } x.stroke(); }
    if (T.finishI <= b) { const q = P(T.X[T.finishI], T.Z[T.finishI]); x.fillStyle = '#ff4a4a'; x.beginPath(); x.arc(...q, 8, 0, 7); x.fill(); }
    if (G.ghost && G.ghost.at) { const q = P(...G.ghost.at); x.fillStyle = '#7fc0ff'; x.beginPath(); x.arc(...q, 7, 0, 7); x.fill(); }
    x.fillStyle = '#ff4a3a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(W / 2, W * 0.72 - 14); x.lineTo(W / 2 + 10, W * 0.72 + 10); x.lineTo(W / 2, W * 0.72 + 5); x.lineTo(W / 2 - 10, W * 0.72 + 10); x.closePath(); x.stroke(); x.fill();
  }
  async function finish(ms) {
    G.phase = 'done'; G.endMs = ms;
    G.ghostRec.push([Math.round(G.c.x * 10), Math.round(G.c.z * 10), Math.round(G.c.h * 100)]); // 결승선을 넘은 순간도 남겨요
    const g = G, prevPb = G.pb;
    if (G.dr.pts) endDrift(false); const drift = Math.round(G.dr.total);
    flash('FINISH!', 2000, 'go');
    const box = h('div', { class: 'rr-fin' }, h('h2', null, '🏁 완주!'), h('b', { class: 'rr-ft' }, M.fmt(ms)),
      h('p', { class: 'rr-fs' }, prevPb ? (ms < prevPb ? `🎉 내 최고 기록! ${((prevPb - ms) / 1000).toFixed(3)}초 단축` : `내 최고보다 +${((ms - prevPb) / 1000).toFixed(3)}초`) : '첫 완주 기록이에요!'),
      drift > 0 && h('p', { class: 'rr-fs' }, `드리프트 점수 ${drift.toLocaleString()}`),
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

  return { open, close, debug: () => G };
})();
