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
  const DEF = { course: 'p12', car: 'swan', paint: null, cam: 'chase', ghost: 'me', assist: true, low: null, tilt: false, mute: false, toon: false, boat: false, river: 'r9' };
  let CFG = { ...DEF };
  try { CFG = { ...DEF, ...JSON.parse(localStorage.getItem('rr-cfg') || '{}') }; } catch { /* 기본값 */ }
  if (CFG.low == null) CFG.low = DPerf.weak();
  const save = () => { try { localStorage.setItem('rr-cfg', JSON.stringify(CFG)); } catch { /* */ } };
  const paintOf = () => (CFG.paint != null ? CFG.paint : M.carOf(CFG.car).color);

  async function libs() { if (L) return; const [t, W, C, F, TN, R] = await Promise.all(['/vendor/three/build/three.module.js', '/rr/world.js', '/rr/car.js', '/rr/fx.js', '/toon.js', '/rr/river.js'].map((u) => import(u))); THREE = t; L = { W, C, F, TN, R }; }
  // 만화 모드면 그리는 도구를 만들고, 아니면 아무것도 안 해요
  const toonOf = (T, low) => (CFG.toon ? L.TN.make(THREE, T.def.sky, { low }) : null), tone = () => (CFG.toon ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping);

  // =========================================================
  //  로비: 고른 코스의 도로 위에 내 차가 서 있고, 메뉴가 둘러싸요 (모양은 디톡 레이서 로비와 같은 kl-*)
  // =========================================================
  let LB = null; // { el, rank, pane, w(세상), ren, … }
  let rival = null; // 도전장: { uid, nick, course, ms }
  function open() {
    if (root) return;
    root = h('div', { class: 'rr' });
    document.body.append(root);
    root.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || G) return; if (LB && LB.pane) shut(); else close(); });
    menu();
  }
  function close() {
    stop(); unlobby();
    if (root) root.remove();
    root = null;
  }
  // 보트 모드에서는 강 코스만, 차 모드에서는 길 코스만 보여요
  const courseNow = () => { const L = M.coursesOf(CFG.boat); return L.find((c) => c.id === (CFG.boat ? CFG.river : CFG.course)) || L[0]; };
  const pickCourse = (id) => { const c = M.courseOf(id); CFG.boat = !!c.boat; CFG[c.boat ? 'river' : 'course'] = id; save(); };
  const NO = { me: '07', bots: ['12', '31', '58'] };
  const rows = (d) => `${(d.len / 1000).toFixed(1)}km · ${d.corners.length}굽이 · ${d.boat ? '보트 4대' : `헤어핀 ${d.corners.filter((k) => k.sev === 0).length}개`}`;
  const stat = (label, v) => h('div', { class: 'rr-st' }, h('span', null, label), h('i', null, h('u', { style: `width:${Math.round(clamp(v, 0.05, 1) * 100)}%` })));
  const stats = (c) => CFG.boat ? ((b) => [stat('가속', (b.acc - 6.6) / 1.1), stat('최고 속도', (b.top - 31) / 8), stat('방향 돌리기', (b.turn - 0.9) / 0.3), stat('다루기 쉬움', (b.grip - 2) / 1.4)])(PH.boatOf(c)) : [stat('출력', (c.power - 80000) / 140000), stat('최고 속도', (c.top - 52) / 22), stat('그립', (c.rear - 0.84) / 0.25), stat('다루기 쉬움', c.drive === 'AWD' ? 0.9 : (c.rear - 0.82) / 0.2)];
  function unlobby() {
    if (!LB) return; const l = LB; LB = null; cancelAnimationFrame(l.raf); if (l.ro) l.ro.disconnect(); clearWorld(l); if (l.ren) { if (l.post) l.post.dispose(); l.ren.dispose(); l.ren.forceContextLoss(); }
  }
  const freeCar = (m) => m.g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach((q) => q.dispose()); } });
  function clearWorld(l) { if (!l.world) return; if (l.car) { l.world.scene.remove(l.car.g); freeCar(l.car); l.car = null; } l.world.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); if (o.isInstancedMesh) o.dispose(); }); l.world.sun.dispose(); for (const o of l.world.owned) o.dispose(); if (l.tn) { l.tn.dispose(); l.tn = null; } l.world = null; }
  function menu() {
    stop(); unlobby();
    const ic = KartLobby.ic, btn = KartLobby.btn, bar = (i, l, f) => btn('kl-bt', i, l, f, 24), round = (i, l, f) => btn('kl-rd', i, l, f, 24), sq = (i, l, f) => h('button', { type: 'button', class: 'kl-sq', 'aria-label': l, title: l, onclick: f }, ic(i, 20));
    const l = LB = { el: h('div', { class: 'kl kl-rr' }), yaw: 0.62, spin: 0 };
    l.card = h('div', { class: 'kl-card' }); l.side = h('div', { class: 'rl-info' }); l.top = h('div', { class: 'kl-chat rl-top' }); l.rv = h('div', { class: 'rl-rival' });
    fill(l.el, h('div', { class: 'kl-shade' }),
      h('div', { class: 'kl-tl' }, l.card, h('div', { class: 'kl-rds' }, round('trophy', '랭킹', () => pane('rank')), round('friends', '도전장', () => pane('friends')), round('flag', '카트 로비', () => { close(); KartLobby.open(); }))),
      h('div', { class: 'rl-logo' }, h('b', null, '디톡 레이서 ', h('em', null, 'R')), l.rv),
      h('div', { class: 'kl-tr' }, sq('gear', '설정', () => pane('set')), sq('close', '닫기', close)), l.side,
      h('div', { class: 'kl-bl' }, l.top),
      h('div', { class: 'kl-foot' }, h('nav', { class: 'kl-bar' }, bar('map', '코스', () => pane('course')), bar('garage', '차고', () => pane('car')), bar('trophy', '랭킹', () => pane('rank')), bar('friends', '도전장', () => pane('friends')), bar('gear', '설정', () => pane('set'))),
        KartLobby.art(CFG.toon, (v) => { CFG.toon = v; save(); view3d(); }), KartLobby.art(CFG.boat, (v) => { CFG.boat = v; save(); shut(); hud2(); loadRank(); view3d(); }, ['차', '보트 모드', '탈것'], ' b2'),
        h('button', { type: 'button', class: 'kl-go rr-go', onclick: () => start(courseNow().id) }, h('b', null, '출발'))));
    fill(root, l.el); hud2(); loadRank(); view3d();
  }
  function hud2() {
    const l = LB; if (!l) return; const C = courseNow(), T = M.track(C.id), car = M.carOf(CFG.car), r = l.rank, my = r && r.me;
    fill(l.card, avatar('dm', S.me.id, S.me.nickname, 58), h('div', null, h('b', null, S.me.nickname), h('i', null, my ? `내 최고 ${M.fmt(my.ms)}` : r ? '아직 완주 기록이 없어요' : '기록 불러오는 중…'), my && h('i', null, `${my.rank}위 · ${my.runs}번 완주`)));
    fill(l.side, h('button', { type: 'button', class: 'rl-course ' + C.sky, onclick: () => pane('course') }, h('i', null, '코스'), h('b', null, C.name), h('span', null, rows(T))), h('button', { type: 'button', class: 'rl-car', onclick: () => pane('car') }, h('i', null, CFG.boat ? '보트' : `차 · ${car.drive}`), h('b', null, car.name), stats(car)));
    const t = r && r.list[0]; fill(l.top, KartLobby.ic('trophy', 20), h('div', null, h('p', null, t ? [h('b', null, '1위 ' + t.nickname), M.fmt(t.ms)] : r ? '첫 기록의 주인공이 되어 보세요!' : '…')));
    if (rival && rival.course !== C.id) rival = null;
    l.rv.hidden = !rival; if (rival) fill(l.rv, h('span', null, `${rival.nick} 님의 ${M.fmt(rival.ms)}에 도전 중`), h('button', { type: 'button', 'aria-label': '도전 그만하기', onclick: () => { rival = null; hud2(); } }, '✕'));
  }
  async function loadRank() { const l = LB, id = courseNow().id; l.rank = null; let r; try { r = await api('/api/rr/ranking?course=' + id); } catch (ex) { r = { list: [], me: null }; toast(ex.message); } if (LB !== l || courseNow().id !== id) return; l.rank = r; hud2(); if (l.pane) l.pane.draw(); }
  function shut() { if (LB && LB.pane) { LB.pane.el.remove(); LB.pane = null; } }
  function pane(name) {
    const l = LB; if (!l) return; if (l.pane && l.pane.name === name) return shut(); shut();
    const T = { course: CFG.boat ? '강 고르기' : '코스 고르기', car: CFG.boat ? '보트 고르기' : '차고', rank: `${courseNow().name} 랭킹`, friends: '도전장 보내기', set: '설정' }[name], b = h('div', { class: 'kl-pb' });
    const back = h('div', { class: 'kl-back', onpointerdown: (e) => { if (e.target === back) shut(); } }, h('div', { class: 'kl-pane', role: 'dialog', 'aria-label': T }, h('div', { class: 'kl-ph' }, h('b', null, T), h('button', { type: 'button', class: 'kl-sq', 'aria-label': '닫기', onclick: shut }, KartLobby.ic('close', 18))), b));
    const draw = () => { const y = b.scrollTop; PANES[name](b); b.scrollTop = y; }; l.pane = { name, el: back, draw }; l.el.append(back); draw();
  }
  const sentR = new Map();
  const PANES = {
    course: (b) => fill(b, h('div', { class: 'rr-courses' }, M.coursesOf(CFG.boat).map((c) => h('button', { type: 'button', class: 'rr-course ' + c.sky + (c.id === courseNow().id ? ' on' : ''), onclick: () => { if (courseNow().id === c.id) return shut(); pickCourse(c.id); hud2(); PANES.course(b); loadRank(); view3d(); } }, h('span', { class: 'rr-pic', style: `background-image:url(/rr/${c.id}.jpg)` }), h('b', null, c.name), h('i', null, c.sub), h('em', null, rows(M.track(c.id))))))),
    car: (b) => fill(b, h('div', { class: 'rr-cars' }, M.CARS.map((c) => h('button', { type: 'button', class: 'rr-car' + (c.id === M.carOf(CFG.car).id ? ' on' : ''), onclick: () => { CFG.car = c.id; CFG.paint = null; save(); hud2(); PANES.car(b); putCar(); } }, h('b', null, c.name), h('em', null, CFG.boat ? '보트' : c.drive), h('i', null, CFG.boat ? c.bdesc : c.desc), stats(c)))),
      h('h4', null, '색'), h('div', { class: 'rr-paints' }, M.PAINTS.map((p) => h('button', { type: 'button', class: 'rr-paint' + (paintOf() === p ? ' on' : ''), style: `--c:${hex(p)}`, 'aria-label': '색', onclick: () => { CFG.paint = p; save(); PANES.car(b); putCar(); } })))),
    rank: (b) => { const r = LB.rank; fill(b, r === null ? h('p', { class: 'kl-dim' }, '불러오는 중…') : [
      h('div', { class: 'rr-me' }, r.me ? [h('b', null, `내 기록 ${M.fmt(r.me.ms)}`), h('i', null, `${r.me.rank}위 · ${M.carOf(r.me.car).name} · ${r.me.runs}번 완주`)] : [h('b', null, '아직 완주 기록이 없어요'), h('i', null, '끝까지 달리면 기록이 올라가요')]),
      r.list.length ? h('div', { class: 'rr-rank' }, h('ol', null, r.list.map((x) => h('li', { class: x.userId === S.me.id ? 'me' : '' }, h('b', null, x.rank), h('span', { class: 'rr-dot', style: `--c:${hex(x.paint || M.carOf(x.car).color)}` }), h('span', null, x.nickname), h('em', null, M.fmt(x.ms)), x.userId !== S.me.id && h('button', { type: 'button', class: 'rl-vs', onclick: () => { rival = { uid: x.userId, nick: x.nickname, ms: x.ms, course: courseNow().id }; shut(); hud2(); } }, '도전'))))) : h('p', { class: 'kl-dim' }, '첫 기록의 주인공이 되어 보세요!')]); },
    friends: (b) => {
      const my = LB.rank && LB.rank.me, us = [...S.users.values()].filter((u) => u.id !== S.me.id && !S.blocked.has(u.id)).sort((x, y) => y.online - x.online || x.nickname.localeCompare(y.nickname, 'ko'));
      fill(b, h('p', { class: 'kl-dim' }, my ? `내 기록 ${M.fmt(my.ms)}을 깨 보라고 친구에게 보내요. 친구 화면에는 내 차가 반투명하게 같이 달려요.` : `${courseNow().name}를 한 번 완주하면 그 기록으로 도전장을 보낼 수 있어요.`),
        h('div', { class: 'kl-fr' }, us.slice(0, 200).map((u) => { const w = Date.now() - (sentR.get(u.id) || 0) < 8000; return h('div', { class: u.online ? '' : 'off' }, avatar('dm', u.id, u.nickname, 40, u.online), h('span', null, h('b', null, u.nickname), h('i', null, u.online ? '접속 중' : '쉬는 중')), h('button', { type: 'button', disabled: !my || !u.online || w, onclick: () => { sentR.set(u.id, Date.now()); wsSend({ type: 'rr', a: 'inv', uid: u.id, course: courseNow().id }); PANES.friends(b); setTimeout(() => { if (LB && LB.pane && LB.pane.name === 'friends') LB.pane.draw(); }, 8100); } }, w ? '보냈어요' : '보내기')); })));
    },
    set: (b) => {
      const seg = (key, opts) => h('div', { class: 'rr-seg' }, opts.map(([v, l]) => h('button', { type: 'button', class: CFG[key] === v ? 'on' : '', onclick: () => { CFG[key] = v; save(); PANES.set(b); } }, l)));
      const tog = (key, label, hint, fn) => h('label', { class: 'rr-tog' }, h('input', { type: 'checkbox', checked: !!CFG[key], onchange: (e) => { CFG[key] = e.target.checked; save(); if (fn) fn(); } }), h('span', null, h('b', null, label), hint && h('i', null, hint)));
      fill(b, h('div', { class: 'rr-opt' }, h('span', null, '카메라'), seg('cam', CAMS)), h('div', { class: 'rr-opt' }, h('span', null, '고스트'), seg('ghost', [['me', '내 최고 기록'], ['top', '1위'], ['off', '끄기']])),
        tog('assist', '카운터 보조', '미끄러질 때 자세를 잡아 줘요. 처음엔 켜 두세요'), tog('low', '저사양 모드', '나무·그림자를 줄여서 태블릿에서도 부드럽게', () => { const l = LB; if (l && l.ren) { l.ren.domElement.remove(); clearWorld(l); if (l.post) l.post.dispose(); l.ren.dispose(); l.ren.forceContextLoss(); l.ren = l.post = null; cancelAnimationFrame(l.raf); if (l.ro) l.ro.disconnect(); view3d(); } }),
        isTouch() && tog('tilt', '기울여서 핸들 조작', '태블릿을 좌우로 기울이면 핸들이 돌아가요'), tog('mute', '소리 끄기'),
        h('h4', null, '조작'), h('p', { class: 'kl-dim' }, CFG.boat ? (isTouch() ? '왼쪽 ◀ ▶ 방향 · 오른쪽 가속/브레이크 · 사이드를 누르면 옆으로 미끄러지며 더 빨리 돌아요' : '↑ 가속 · ↓ 브레이크/후진 · ← → 방향 · Space 옆으로 미끄러지며 급하게 돌기 · C 카메라 · R 강 가운데로 · Esc 메뉴') : isTouch() ? '왼쪽 ◀ ▶ 핸들 · 오른쪽 가속/브레이크 · 사이드브레이크로 드리프트' : '↑ 가속 · ↓ 브레이크/후진 · ← → 핸들 · Space 사이드브레이크(드리프트) · C 카메라 · R 도로로 돌아가기 · Esc 메뉴'));
    }
  };
  // ----- 로비의 3D -----
  async function view3d() {
    const l = LB, id = courseNow().id, n = (l.turn = (l.turn || 0) + 1), ok = () => LB === l && l.turn === n;
    const w = h('div', { class: 'kl-wait' }, h('div', { class: 'rr-spin' }), h('b', null, '달릴 곳을 만드는 중…')); l.el.querySelector('.kl-wait')?.remove(); l.el.prepend(w); l.el.classList.add('wait');
    try {
      await libs(); await new Promise((r) => setTimeout(r, 40)); if (!ok()) return;
      const low = !!CFG.low;
      if (!l.ren) {
        const r = l.ren = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' }); r.debug.checkShaderErrors = false; r.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.5)); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = !low; r.shadowMap.type = THREE.PCFSoftShadowMap; r.domElement.className = 'kl-cv';
        l.cam = new THREE.PerspectiveCamera(36, 1.6, 0.1, 3000);
        const size = () => { const q = l.el.getBoundingClientRect(); if (q.width) { r.setSize(q.width, q.height, false); l.cam.aspect = q.width / q.height; l.cam.updateProjectionMatrix(); } }; l.ro = new ResizeObserver(size); l.ro.observe(l.el); size(); l.pace = DPerf.auto(r, size);
        let x = null; r.domElement.onpointerdown = (e) => { x = e.clientX; try { r.domElement.setPointerCapture(e.pointerId); } catch { /* */ } }; r.domElement.onpointermove = (e) => { if (x != null) { l.spin -= (e.clientX - x) * 0.008; x = e.clientX; } }; r.domElement.onpointerup = r.domElement.onpointercancel = () => { x = null; };
        l.el.prepend(r.domElement); l.last = now(); const loop = () => { if (LB !== l || !l.ren) return; l.raf = requestAnimationFrame(loop); draw3d(l); }; l.raf = requestAnimationFrame(loop);
      }
      clearWorld(l); const T = M.track(id); l.T = T; if (l.post) l.post.dispose(); l.tn = toonOf(T, low); l.ren.toneMapping = tone(); l.post = l.tn ? l.tn.post() : low ? null : L.F.post(THREE, l.ren); l.world = L.W.build(THREE, l.ren, M, T, low, l.tn); l.fall = L.F.weather(THREE, l.world.scene, T.def.sky, low); if (l.post && !l.tn) l.post.look(l.world); l.ren.toneMappingExposure = l.world.K.expo; putCar(); w.remove(); l.el.classList.remove('wait');
    } catch { if (ok()) fill(w, h('b', null, '이 기기에서는 3D 화면을 볼 수 없어요'), h('i', null, '메뉴는 그대로 쓸 수 있어요')); }
  }
  function putCar() { const l = LB; if (!l || !l.world) return; if (l.car) { l.world.scene.remove(l.car.g); freeCar(l.car); } const T = l.T, i = l.at = T.startI + 8; l.car = L.C.carMesh(THREE, M.carOf(CFG.car), paintOf(), { low: !!CFG.low, snow: T.def.sky === 'snow' }); if (T.boat) L.R.dress(THREE, l.car, { no: NO.me, low: !!CFG.low, wing: !M.carOf(CFG.car).spoiler }); l.car.g.position.set(T.X[i], T.Y[i] + 0.02, T.Z[i]); l.car.g.rotation.set(-Math.atan2(T.Y[i + 1] - T.Y[i - 1], 2 * M.STEP), T.H[i], 0, 'YXZ'); for (const w of l.car.wheels) if (w.front) w.pivot.rotation.y = 0.32; l.world.scene.add(l.car.g); }
  function draw3d(l) {
    const t = now(), dt = (t - l.last) / 1000; l.last = t; if (!l.world || document.hidden) return; l.pace(dt);
    const p = l.car.g.position, wide = l.cam.aspect > 1, a = l.T.H[l.at] + 0.62 + Math.sin(t / 5200) * 0.16 + l.spin, r = wide ? 6.7 : 9.2, sx = Math.cos(a) * (wide ? 0.15 : 0), sz = -Math.sin(a) * (wide ? 0.15 : 0);
    if (l.world.water) { const f = l.world.water.wave(p.x, p.z), g = l.world.water.wave(p.x + 2, p.z + 2); p.y = 0.5 * f + l.car.draft; l.car.body.rotation.set(g * 0.12, 0, (f - g) * 0.14); } l.cam.position.set(p.x + Math.sin(a) * r, p.y + (wide ? 1.35 : 1.9), p.z + Math.cos(a) * r); l.cam.lookAt(p.x + sx, p.y + (wide ? 0.72 : 0.55), p.z + sz);
    l.world.update(p.x, p.y, p.z, l.at, dt); if (l.fall) l.fall(dt, l.cam, l.ren.domElement.height / (2 * Math.tan((l.cam.fov * Math.PI) / 360))); l.world.reflect(l.cam, l.at);
    if (l.tn) l.post.render(l.ren, l.world.scene, l.cam); else if (l.post) { l.post.u.blur.value = 0; l.post.u.vig.value = 0.26; l.post.render(l.world.scene, l.cam); } else l.ren.render(l.world.scene, l.cam);
  }
  // ----- 도전장 받기 -----
  let inv = null;
  function on(d) {
    if (d.a === 'ok' || d.a === 'no') return toast(d.t);
    if (d.a !== 'inv' || G || Kart.alive() || S.blocked.has(d.uid) || !M.courseOf(d.course)) return;
    if (inv) inv.remove(); const e = inv = h('div', { class: 'kl-inv rr-i', role: 'alert' }, avatar('dm', d.uid, d.nick, 44), h('div', null, h('b', null, `${d.nick} 님의 도전장`), h('i', null, `레이서 R${M.courseOf(d.course).boat ? ' 보트' : ''} · ${M.courseOf(d.course).name} · ${M.fmt(d.ms)} 깨 보기`)), h('span', null, h('button', { type: 'button', class: 'no', onclick: () => e.remove() }, '다음에'), h('button', { type: 'button', class: 'yes', onclick: () => { e.remove(); for (const X of [Pop, FC, Sky, KartLobby]) try { X.close(); } catch { /* */ } pickCourse(d.course); rival = { uid: d.uid, nick: d.nick, ms: d.ms, course: d.course }; if (root) menu(); else open(); } }, '도전하기')));
    document.body.append(e); setTimeout(() => e.remove(), 25000);
  }

  // =========================================================
  //  판 시작 / 진행   (차 물리 = rrphys.js, 세상·차·효과 모양 = rr/*.js)
  // =========================================================
  const CAMS = [['chase', '뒤에서'], ['bumper', '범퍼 (56cm)'], ['hood', '보닛'], ['cockpit', '운전석']];
  async function start(courseId) {
    stop(); unlobby();
    const T = M.track(courseId), car = M.carOf(CFG.car), paint = paintOf(), low = !!CFG.low;
    const wrap = h('div', { class: 'rr-game' }, h('div', { class: 'rr-load' }, h('div', { class: 'rr-spin' }), h('b', null, '달릴 곳을 만드는 중…'), h('i', null, `${T.corners.length}굽이 · ${(T.len / 1000).toFixed(1)}km`)));
    fill(root, wrap);
    try { await libs(); } catch { if (root && root.contains(wrap)) fill(wrap, h('div', { class: 'rr-load' }, h('b', null, '게임 파일을 불러오지 못했어요'), h('i', null, '인터넷을 확인하고 다시 열어 주세요'), h('button', { type: 'button', class: 'rr-sec', style: 'width:auto', onclick: menu }, '메뉴로'))); return; }
    if (!root || !root.contains(wrap)) return;
    await new Promise((r) => setTimeout(r, 30));
    if (!root || !root.contains(wrap)) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: !low, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false; }
    catch { fill(wrap, h('div', { class: 'rr-load' }, h('b', null, '이 기기에서는 3D 화면을 쓸 수 없어요'))); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.5));
    renderer.toneMapping = tone();
    renderer.shadowMap.enabled = !low; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const tn = toonOf(T, low), world = L.W.build(THREE, renderer, M, T, low, tn); renderer.toneMappingExposure = world.K.expo;
    const camera = new THREE.PerspectiveCamera(62, 1, 0.06, 3000), scene = world.scene;
    const kind = T.def.sky, mine = L.C.carMesh(THREE, car, paint, { low, snow: kind === 'snow' }); scene.add(mine.g); if (world.K.neon) mine.red = L.F.tailGlow(THREE, mine.g, mine.K); L.F.beams(THREE, mine.g, mine.K, low, world.K.head != null ? world.K.head : kind === 'dusk' ? 0.55 : 0);
    if (T.boat) L.R.dress(THREE, mine, { no: NO.me, low, wing: !car.spoiler });
    const cock = L.C.cockpit(THREE, car, paint); cock.g.visible = false; mine.body.parent.add(cock.g); if (tn) tn.obj(mine.g);
    const sI = T.startI - 3;
    G = { T, car, paint, low, P: PH.make(car), c: PH.fresh(T.X[sI], T.Z[sI], T.H[sI]), y: T.Y[sI], renderer, camera, scene, world, mine, cock, wrap, keys: {}, ghostRec: [], splits: [], idx: sI, maxIdx: sI, cornerNext: 0, phase: 'count', t0: 0, last: now(), acc: 0, time: 0, cam: CAMS.some((q) => q[0] === CFG.cam) ? CFG.cam : 'chase', tilt: 0, shake: 0, hit: 0, wrongT: 0, dr: { pts: 0, t: 0, idle: 0, mul: 1, total: 0 } };
    G.boat = T.boat; if (G.boat) { G.spray = L.R.spray(THREE, scene, low, tn); rivals(sI); }
    G.tn = tn; G.puffs = tn ? tn.puffs(scene) : null; G.post = tn ? tn.post() : low ? null : L.F.post(THREE, renderer); G.fx = L.F.particles(THREE, scene, low, kind === 'dusk' ? 0xffd6c4 : kind === 'snow' ? 0xffeee6 : 0xffffff); G.kick2 = { snow: 1, canyon: 1, city: 1, spring: 1 }[kind] ? kind : null; if (G.boat) G.y = mine.draft; G.fall = L.F.weather(THREE, scene, kind, low); if (G.post && !tn) G.post.look(world); G.wind = L.F.wind(THREE, scene, low); G.skid = L.F.skids(THREE, scene, kind === 'snow');
    wrap.replaceChildren(renderer.domElement);
    renderer.domElement.className = 'rr-cv';
    hud();
    if (!CFG.mute) { try { G.au = L.F.sound(car); } catch { /* 소리 없이 */ } }
    input();
    loadGhost();
    G.resize = () => { const r = wrap.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
    addEventListener('resize', G.resize); G.resize(); G.pace = DPerf.auto(renderer, G.resize); G.easy = { t: 0, n: 0 };
    G.last = now(); G.goAt = now() + 3600;
    G.loop = () => { if (!G || !G.loop) return; G.raf = requestAnimationFrame(G.loop); const pt = performance.now(); if (G.paceT) { const d = (pt - G.paceT) / 1000; G.pace(d); easy(d); } G.paceT = pt; frame(); };
    G.raf = requestAnimationFrame(G.loop);
  }
  // 점 수를 줄여도 느리면(초당 40장 아래) 바닥 반사 → 숲 그림자 순서로 꺼요
  function easy(d) { const e = G.easy, w = G.world; if (G.low || w.cheap > 1 || document.hidden || !(d < 0.5)) return; e.t += d; e.n++; if (e.t < 6) return; const v = e.n / e.t; e.t = e.n = 0; if (v < 40 && e.was) w.cheap++; e.was = v < 40; }
  function stop() {
    if (!G) return;
    const g = G; G = null;
    cancelAnimationFrame(g.raf); g.loop = null;
    removeEventListener('resize', g.resize);
    if (g.kd) { removeEventListener('keydown', g.kd); removeEventListener('keyup', g.ku); removeEventListener('blur', g.blur); }
    if (g.ori) removeEventListener('deviceorientation', g.ori);
    if (g.au) { try { g.au.ctx.close(); } catch { /* */ } }
    g.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); } });
    for (const o of g.world.owned) o.dispose(); if (g.post) g.post.dispose(); if (g.tn) g.tn.dispose();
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
    G.c = PH.fresh(T.X[i], T.Z[i], T.H[i]); G.camYaw = null; G.dr.pts = 0; if (G.boat) G.world.water.clear();
    flash(G.boat ? '강 가운데로 돌아왔어요' : '도로로 돌아왔어요', 900);
  }
  function quitAsk() { if (!G) return; if (G.phase === 'done' || confirm('달리기를 그만두고 메뉴로 갈까요?')) menu(); }

  // ----- 고스트 -----
  async function loadGhost() {
    const vs = rival && rival.course === G.T.id ? rival : null; if (CFG.ghost === 'off' && !vs) return;
    try {
      const r = await api(`/api/rr/ghost?course=${G.T.id}&who=${vs ? vs.uid : CFG.ghost}`);
      if (!G || !r.ghost) return;
      const gm = L.C.carMesh(THREE, M.carOf(r.car), r.paint || M.carOf(r.car).color, { ghost: true }); if (G.boat) L.R.dress(THREE, gm, { low: true, wing: !M.carOf(r.car).spoiler });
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
          h('button', { type: 'button', title: G.boat ? '강 가운데로 (R)' : '도로로 돌아가기 (R)', onclick: (e) => { e.currentTarget.blur(); resetCar(); } }, '↺'),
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
      const curb = !G.boat && Math.abs(n.lat) > M.HALF - 1.55 && (G.world.curb[i] & bit) ? 1 : 0, m = i * M.STEP + v * G.acc; G.curb = curb; G.run = (G.run || 0) + v * s;
      const bump = (wob(G.run * 0.55) * 0.3 + wob(G.run * 2.1) * 0.16 + (curb ? wob(G.run * 9) * 0.75 : 0)) * clamp(v / 22, 0, 1); void m;
      inp.steer = PH.steer(c, want, s, analog);
      if (G.boat) PH.boatStep(G.P, c, inp, s, {}); else PH.step(G.P, c, inp, s, { grade: Math.atan2(T.Y[i + 1] - T.Y[i], M.STEP), bump, mu: T.mu });
      if (c.shifted) { shifted = c.shifted; c.shifted = 0; }
      hit = Math.max(hit, PH.wall(M, T, c, G.idx, s)); G.acc -= s; if (G.boat) hit = Math.max(hit, botStep(s, racing || G.phase === 'done'));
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
    if (G.boat) { floatOn(G.me || (G.me = { m: G.mine }), c, dt); G.y = G.me.y; } else G.y = lerp(G.y, roadY(c.x, c.z, i0) + 0.02, 1 - Math.exp(-dt * 40));
    const slope = Math.atan2(T.Y[Math.min(T.N - 1, i0 + 2)] - T.Y[Math.max(0, i0 - 2)], 4 * M.STEP) * Math.cos(angWrap(c.h - T.H[i0])); G.slope = lerp(G.slope || 0, slope, 1 - Math.exp(-dt * 14));
    placeCar(c, inp, dt, spd); if (G.boat) botDraw(dt);
    ghostTick(t, racing);
    effects(c, inp, dt, spd, hit, shifted);
    camera(c, inp, dt, spd);
    G.world.update(c.x, G.y, c.z, G.idx, dt); G.fall(dt, G.camera, G.renderer.domElement.height / (2 * Math.tan((G.camera.fov * Math.PI) / 360))); G.world.reflect(G.camera, G.idx);
    const fast = clamp((spd - 20) / 45, 0, 1), inside = G.cam === 'cockpit';
    if (G.tn) { const u = G.post.u; u.sp.value = fast * (inside ? 0.45 : 1); u.hit.value = G.hit; G.post.render(G.renderer, G.scene, G.camera); } else if (G.post) { const u = G.post.u; u.blur.value = fast * fast * (inside ? 0.05 : G.cam === 'chase' ? 0.12 : 0.15); u.vig.value = 0.24 + fast * 0.22; u.hit.value = G.hit; u.c.value.set(0.5, G.cam === 'chase' ? 0.5 : 0.52); G.post.render(G.scene, G.camera); } else G.renderer.render(G.scene, G.camera);
    hudTick(t, spd, c, fast);
  }
  // ----- 🚤 보트 모드: 같이 달리는 로봇 보트 3대. 나는 맨 뒤(P4)에서 출발해요 -----
  function rivals(sI) {
    const T = G.T, cs = M.CARS.filter((c) => c.id !== G.car.id), use = [G.car, ...cs], cols = M.PAINTS.filter((p) => p !== G.paint && p !== 0x1E1F24);
    G.bots = [0, 1, 2].map((k) => { const car = use[(k + 1) % use.length], paint = cols[(k * 3 + 1) % cols.length], i = sI + 5 + k * 4, lat = [4, -4, 2.5][k], m = L.C.carMesh(THREE, car, paint, { low: true }); L.R.dress(THREE, m, { no: NO.bots[k], low: G.low, wing: !car.spoiler }); G.scene.add(m.g);
      return { m, car, paint, P: PH.make(G.car), // 성능은 내 보트와 똑같이 맞춰요 (어떤 보트를 골라도 해볼 만하게)
         c: PH.fresh(T.X[i] + Math.cos(T.H[i]) * lat, T.Z[i] - Math.sin(T.H[i]) * lat, T.H[i]), i, lat, base: lat, pace: [0.9, 0.93, 0.965][k], seed: k * 2.3, end: 0 }; });
    G.c.x += Math.cos(T.H[sI]) * -2.5; G.c.z -= Math.sin(T.H[sI]) * -2.5;
  }
  const progress = (c, i) => { const T = G.T; return i * M.STEP + (c.x - T.X[i]) * Math.sin(T.H[i]) + (c.z - T.Z[i]) * Math.cos(T.H[i]); };
  function place() { const me = progress(G.c, G.idx); return 1 + G.bots.filter((b) => b.end || progress(b.c, b.i) > me).length; }
  // 로봇도 나와 똑같은 규칙으로 움직여요. 너무 벌어지면 조금 기다려 주고, 뒤처지면 조금 서둘러요
  function botStep(s, go) {
    const T = G.T, c = G.c, me = progress(c, G.idx); let hit = 0;
    for (const b of G.bots) {
      const gap = progress(b.c, b.i) - me; b.lat = b.base * 0.7 + Math.sin(G.time * 0.23 + b.seed) * 3.2; let lat = b.lat;
      for (const o of [G, ...G.bots]) if (o !== b) { const d = progress(o.c, o === G ? G.idx : o.i) - progress(b.c, b.i); if (d > -4 && d < 16) { const ol = M.nearest(T, o.c.x, o.c.z, o === G ? G.idx : o.i, 6).lat; if (Math.abs(ol - lat) < 3) lat = clamp(ol + (lat >= ol ? 3.4 : -3.4), -T.half + 3, T.half - 3); } }
      b.tl = lerp(b.tl == null ? b.base : b.tl, lat, 1 - Math.exp(-s * 1.4)); const inp = go ? PH.boatBot(M, T, b.c, b.i, b.tl, G.car.id) : { steer: 0, thr: 0, brk: 0, assist: true }; if (b.end) { inp.thr = 0; inp.brk = 0.25; }
      PH.boatStep(b.P, b.c, inp, s, { pace: b.pace * (gap > 70 ? 0.9 : gap > 30 ? 0.965 : gap < -35 ? 1.05 : 1) }); PH.wall(M, T, b.c, b.i, s); b.i = M.nearest(T, b.c.x, b.c.z, b.i, 12).i; if (!b.end && b.i >= T.finishI) b.end = G.time;
    }
    // 배끼리 부딪히면 서로 밀려나요 (앞뒤 두 개의 동그라미로 재요)
    const all = [G, ...G.bots]; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const A = all[i].c, B = all[j].c; if (Math.hypot(A.x - B.x, A.z - B.z) > 6) continue; for (const p of [1.15, -1.15]) for (const q of [1.15, -1.15]) { const dx = B.x + Math.sin(B.h) * q - A.x - Math.sin(A.h) * p, dz = B.z + Math.cos(B.h) * q - A.z - Math.cos(A.h) * p, d = Math.hypot(dx, dz) || 0.01, o = 2.15 - d; if (o <= 0) continue; const nx = dx / d, nz = dz / d; for (const [C, sg] of [[A, -1], [B, 1]]) { C.x += nx * o * 0.5 * sg; C.z += nz * o * 0.5 * sg; } const V = (C) => [Math.sin(C.h) * C.vx + Math.cos(C.h) * C.vy, Math.cos(C.h) * C.vx - Math.sin(C.h) * C.vy], va = V(A), vb = V(B), rel = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz; if (rel > 0) { for (const [C, v, sg] of [[A, va, -1], [B, vb, 1]]) { const x = v[0] + nx * rel * 0.62 * sg, z = v[1] + nz * rel * 0.62 * sg; const f = Math.sin(C.h) * x + Math.cos(C.h) * z; C.vx = Math.abs(nx * Math.sin(C.h) + nz * Math.cos(C.h)) < 0.75 ? Math.max(f, C.vx) : f; /* 옆으로 스치면 안 느려져요 */ C.vy = Math.cos(C.h) * x - Math.sin(C.h) * z; } if (i === 0) hit = Math.max(hit, rel); } } }
    return hit;
  }
  // 물결을 타고 오르내리고 기울어요: 뱃머리·꽁무니·양옆의 물 높이를 재요
  function floatOn(o, c, dt) {
    const w = G.world.water, sn = Math.sin(c.h), cs = Math.cos(c.h), at = (x, z) => w.wave(c.x + sn * z + cs * x, c.z + cs * z - sn * x), a = at(0, 1.8), b = at(0, -1.8), l = at(0.9, 0), r = at(-0.9, 0), f = clamp(Math.abs(c.vx) / 30, 0, 1), k = 1 - Math.exp(-dt * 9);
    o.y = lerp(o.y == null ? o.m.draft : o.y, (a + b + l + r) / 4 + o.m.draft + 0.16 * f + Math.abs(wob(G.time * 5.3 + c.x * 0.01)) * 0.05 * f, k); o.p = lerp(o.p || 0, -(a - b) / 3.6 * (0.9 + f * 0.6) - wob(G.time * 4.1) * 0.016 * f, k); o.r = lerp(o.r || 0, (l - r) / 1.8 * 0.6 + wob(G.time * 3.3 + 2) * 0.012 * f, k);
  }
  function botDraw(dt) {
    const w = G.world.water, tr = (k, c) => w.trail(k, c.x, c.z, c.h, Math.max(0, Math.hypot(c.vx, c.vy) - 1)); tr(0, G.c);
    G.bots.forEach((b, k) => { floatOn(b, b.c, dt); b.m.g.position.set(b.c.x, b.y, b.c.z); b.m.g.rotation.set(0, b.c.h, 0, 'YXZ'); b.m.body.rotation.set(b.c.pit + b.p, 0, b.c.roll + b.r); tr(k + 1, b.c); });
  }
  function ghostTick(t, racing) {
    if (!G.ghost || !(racing || G.phase === 'done')) return;
    const T = G.T, c = G.c, gd = G.ghost.data, ft = (G.phase === 'done' ? G.endMs : t - G.t0) / M.GHOST_DT, a = gd[Math.min(gd.length - 1, Math.floor(ft))], b = gd[Math.min(gd.length - 1, Math.floor(ft) + 1)], f = ft - Math.floor(ft);
    const gx = lerp(a[0], b[0], f) / 10, gz = lerp(a[1], b[1], f) / 10, gh = a[2] / 100 + angWrap(b[2] / 100 - a[2] / 100) * f, i = (G.ghost.idx = M.nearest(T, gx, gz, G.ghost.idx, 40).i), gm = G.ghost.mesh.g;
    gm.position.set(gx, G.boat ? G.world.water.wave(gx, gz) + G.ghost.mesh.draft : T.Y[i] + 0.02, gz); gm.rotation.set(-Math.atan2(T.Y[Math.min(T.N - 1, i + 1)] - T.Y[Math.max(0, i - 1)], 2 * M.STEP), gh, 0, 'YXZ'); gm.visible = Math.hypot(gx - c.x, gz - c.z) > (G.cam === 'chase' ? 1.5 : 4.5); G.ghost.at = [gx, gz];
  }
  // 연기 · 자국 · 불꽃 · 배기 불 · 소리
  function effects(c, inp, dt, spd, hit, shifted) {
    const sn = Math.sin(c.h), cs = Math.cos(c.h), W = (x, z) => [c.x + sn * z + cs * x, c.z + cs * z - sn * x], vel = [sn * c.vx + cs * c.vy, cs * c.vx - sn * c.vy], fxOn = G.low ? 0.4 : 1;
    const rear = spd > 4 ? clamp((Math.abs(c.slipR) - 0.11) * 6, 0, 1) + (inp.hb && spd > 5 ? 0.55 : 0) + clamp(c.spin - 0.25, 0, 0.5) : inp.thr ? clamp(c.spin, 0, 0.6) : 0, brk = inp.brk && c.vx > 14 && !inp.thr && G.phase === 'race' ? 0.22 : 0, front = spd > 6 ? clamp((Math.abs(c.slipF) - 0.14) * 4, 0, 0.6) : 0;
    if (G.boat) { const [w, hh] = [G.renderer.domElement.width, G.renderer.domElement.height]; const on = G.low ? 0.32 : 1; L.R.splash(G.fx, G.spray, G.puffs, { x: c.x, z: c.z, h: c.h, y: G.y - G.mine.draft, vx: c.vx, vy: c.vy, w: c.w }, dt, on); for (const b of G.bots) { const d = Math.hypot(b.c.x - c.x, b.c.z - c.z); if (d < 70) L.R.splash(G.fx, G.spray, G.puffs, { x: b.c.x, z: b.c.z, h: b.c.h, y: 0, vx: b.c.vx, vy: b.c.vy, w: b.c.w }, dt, on * (d < 28 ? 0.6 : 0.3)); } G.spray.tick(dt, w, hh); }
    else G.mine.wheels.forEach((w, k) => { const p = W(w.pivot.position.x, w.pivot.position.z), a = clamp((w.front ? front : rear) + brk, 0, 1); if (G.kick2 && spd > 7 && !(G.world.inLake(G.idx) && G.idx % 40 > 14)) { const n = clamp(spd / 34, 0.2, 1) * (w.front ? 0.35 : 1) + clamp(Math.abs(c.slipR) * 3, 0, 1) * (w.front ? 0 : 0.8), side = G.kick2 === 'canyon' ? clamp((Math.abs(M.nearest(G.T, p[0], p[1], G.idx, 6).lat) - 2.6) / 1.4, 0.12, 1) : 1; if (G.puffs) { if (Math.random() < n * side * 16 * dt * fxOn) G.puffs.put([p[0], G.y + 0.12, p[1]], vel, 0.45 + n * 0.35); } else if (Math.random() < n * side * 46 * dt * fxOn) G.fx.kick([p[0], G.y + 0.16, p[1]], vel, clamp(0.35 + n * 0.5, 0.35, 1) * side, G.kick2); }
      G.skid(k, p[0], G.y + Math.tan(G.slope) * w.pivot.position.z - 0.01, p[1], c.h, G.kick2 === 'snow' && !G.world.inLake(G.idx) ? Math.max(a, 0.6) : a); if (G.puffs) { if (!w.front && a > 0.3 && Math.random() < a * 24 * dt * fxOn) G.puffs.put([p[0], G.y + 0.2, p[1]], vel, 0.7 + a * 0.5); } else if (!w.front && G.kick2 !== 'snow' && a > 0.3 && Math.random() < a * 60 * dt * fxOn) G.fx.smoke([p[0], G.y + 0.22, p[1]], vel, clamp(a, 0.35, 1)); });
    if (G.curb && spd > 12 && Math.random() < 25 * dt * fxOn) { const s = M.nearest(G.T, c.x, c.z, G.idx, 8).lat > 0 ? 1 : -1, p = W(s * 0.9, -1.2); G.fx.dust([p[0], G.y + 0.15, p[1]], vel); }
    if (G.boat && c.wallS && hit > 1.5 && G.phase !== 'count') { const h0 = G.T.H[G.idx], lx = Math.cos(h0) * c.wallS, lz = -Math.sin(h0) * c.wallS; for (let i = 0; i < 26 * fxOn; i++) G.spray.put(c.x + lx + Math.sin(h0) * (Math.random() * 3 - 1.5), 0.2, c.z + lz + Math.cos(h0) * (Math.random() * 3 - 1.5), vel[0] * 0.5 - lx * Math.random() * 4, 2 + Math.random() * 4, vel[1] * 0.5 - lz * Math.random() * 4, 0.7, 0.04); }
    if (!G.boat && c.wallS && hit > 0.25 && spd > 5) { const h0 = G.T.H[G.idx], lx = Math.cos(h0) * c.wallS, lz = -Math.sin(h0) * c.wallS, n = Math.min(14, 2 + hit * 2) * fxOn; for (let i = 0; i < n; i++) { const z = Math.random() * 3 - 1.2; G.fx.spark([c.x + lx * 0.95 + Math.sin(h0) * z, G.y + 0.45 + Math.random() * 0.25, c.z + lz * 0.95 + Math.cos(h0) * z], vel); } }
    if (hit > 1.5) { G.shake = Math.max(G.shake, Math.min(1, hit / 11)); G.hit = Math.min(1, hit / 9); if (G.au && !(G.hitAt > G.time - 0.18)) { G.hitAt = G.time; G.au.hit(hit / 12, 500); } if (hit > 3 && navigator.vibrate) try { navigator.vibrate(30); } catch { /* */ } if (hit > 2.5) endDrift(true); }
    G.hit = Math.max(0, G.hit - dt * 2.2);
    if (!G.boat && (shifted === 1 && c.rpm > 5200) || (G.lift && c.rpm > 5600 && !inp.thr)) { for (const p of G.mine.pipes) { const q = W(p[0], p[2]); G.fx.flame([q[0], G.y + p[1] + 0.04, q[1]], [vel[0] * 0.97, vel[1] * 0.97]); } if (G.au) G.au.pop(); if (shifted) G.kick = 1; }
    G.lift = inp.thr > 0;
    if (G.puffs) G.puffs.tick(dt);
    G.fx.tick(dt, G.renderer.domElement.height / (2 * Math.tan((G.camera.fov * Math.PI) / 360)));
    G.wind(dt, G.camera, [vel[0] || sn, 0, vel[1] || cs], G.cam === 'cockpit' || G.tn ? 0 : spd);
    // 드리프트 점수 (재미로 보는 점수예요. 기록에는 상관없어요)
    if (hit > 0) G.rub = G.time; const d = G.dr, on = !(G.rub > G.time - 0.25) && G.phase === 'race' && spd > 9 && Math.abs(c.beta) > (G.boat ? 0.3 : 0.13) && Math.abs(c.beta) < 1.2; if (on) { d.t += dt; d.idle = 0; d.pts += dt * spd * Math.abs(c.beta) * 38 * d.mul; d.mul = Math.min(5, 1 + Math.floor(d.t / 1.3)); } else if (d.pts) { d.idle += dt; if (d.idle > 1.1) endDrift(false); }
    if (G.au) { const thr = inp.thr || (G.phase === 'count' && G.keys.up) ? 1 : 0, rpm = (G.rpm = G.phase === 'count' ? lerp(G.rpm || 950, G.keys.up ? 6300 : 950, 1 - Math.exp(-dt * 7)) : c.rpm); G.au.tick({ rpm, thr, cut: c.cut > 0, spd, skid: G.boat ? 0 : clamp(rear + front * 0.8 + brk, 0, 1) * clamp(spd / 14, 0, 1), curb: G.curb ? clamp(spd / 25, 0, 1) : 0, water: G.boat ? clamp(spd / 30, 0, 1) * (1 + Math.min(0.8, Math.abs(c.beta) * 2)) : 0 }); } else G.rpm = c.rpm;
  }
  function endDrift(bad) { const d = G.dr; if (d.pts > 150) { if (bad) flash('드리프트 끊김!', 900, 'slow'); else { d.total += d.pts; flash(`드리프트 +${Math.round(d.pts).toLocaleString()}`, 1300, 'fast'); } } d.pts = d.t = d.idle = 0; d.mul = 1; }
  function placeCar(c, inp, dt, spd) {
    const cm = G.mine; cm.g.position.set(c.x, G.y, c.z); cm.g.rotation.set(-G.slope, c.h, 0, 'YXZ'); if (G.boat) { cm.body.rotation.set(c.pit + G.me.p, 0, c.roll + G.me.r); cm.body.position.y = 0; G.cock.hub.rotation.z = lerp(G.cock.hub.rotation.z, -c.sv * 1.3, 1 - Math.exp(-dt * 18)); cm.mats.tail.color.setRGB(...(inp.brk ? [3.6, 0.14, 0.09] : [1.5, 0.05, 0.04])); return; }
    cm.body.rotation.set(c.pit, 0, c.roll); cm.body.position.y = c.hv;
    for (const w of cm.wheels) { w.spin.rotation.x += (c.vx * dt) / cm.K.wheel * (!w.front && inp.hb && spd > 4 ? 0.05 : 1); w.pivot.position.y = w.y + clamp(-c.hv * 0.4 - c.roll * w.s * 0.25, -0.03, 0.03); if (w.front) w.pivot.rotation.y = c.delta || 0; }
    const st = clamp(c.sv * 1.05 + (c.delta || 0) * 1.3, -1.9, 1.9); G.cock.hub.rotation.z = lerp(G.cock.hub.rotation.z, -st, 1 - Math.exp(-dt * 18));
    cm.mats.tail.color.setRGB(...(inp.brk ? [3.6, 0.14, 0.09] : G.world.K.neon ? [2.3, 0.05, 0.05] : [0.75, 0.02, 0.02]));
  }
  const V = () => (V.a || (V.a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Quaternion()]));
  function camera(c, inp, dt, spd) {
    const cam = G.camera, cm = G.mine, [p, look, up, eu, q] = V(), f = clamp(spd / 68, 0, 1), mode = G.cam, was = G.camWas; G.camWas = mode; if (was !== mode) G.wrap.classList.toggle('in-car', mode === 'cockpit');
    const inside = mode === 'cockpit', bump = mode === 'bumper'; G.cock.g.visible = inside; cm.body.visible = !inside && !bump; for (const w of cm.wheels) w.pivot.visible = cm.body.visible && !G.boat;
    // 흔들림: 평소에는 아주 조금, 노면이 거칠면 가끔 툭툭, 부딪히면 크게
    G.shake = Math.max(0, G.shake - dt * 2.4); G.kick = Math.max(0, (G.kick || 0) - dt * 5); const s = G.run || 0, burst = Math.max(0, wob(s * 0.031) - 0.25) * 1.6, am = (f * f * (0.35 + burst) + (G.curb ? 0.9 * clamp(spd / 20, 0, 1) : 0)) * (mode === 'chase' ? 0.5 : inside ? 0.6 : 1) + G.shake * 3, tt = G.time;
    const sx = wob(tt * 31) * am * 0.0042, sy = wob(tt * 37 + 5) * am * 0.0048, sr = wob(tt * 23 + 9) * am * 0.0028;
    let fov;
    if (mode === 'chase') {
      const vdir = spd > 4 && c.vx > 0 ? c.h + clamp(Math.atan2(c.vy, c.vx), -0.9, 0.9) : c.h; // 차가 실제로 가는 쪽을 봐서 드리프트 각도가 보여요
      if (was !== mode || G.camYaw == null) { G.camYaw = c.h; G.camD = G.boat ? 7 : 5.3; }
      G.camYaw += angWrap(lerp(c.h, vdir, 0.6) - G.camYaw) * (1 - Math.exp(-dt * 6.5)); G.camD = lerp(G.camD, (G.boat ? 7.3 : 5.9) + f * 0.7 + clamp(c.ax / 9.8, -0.9, 0.7) * 0.75, 1 - Math.exp(-dt * 5));
      const a = G.camYaw + c.w * 0.05, d = G.camD, y = G.boat ? 2.95 : 1.78 - f * 0.2, sl = Math.tan(G.slope); p.set(c.x - Math.sin(a) * d, G.y + y - sl * d, c.z - Math.cos(a) * d);
      const nb = M.nearest(G.T, p.x, p.z, G.idx, 14), lim = G.T.half + 0.15; if (Math.abs(nb.lat) > lim) { const o = Math.abs(nb.lat) - lim, sg = Math.sign(nb.lat), hh = G.T.H[nb.i]; p.x -= Math.cos(hh) * sg * o; p.z += Math.sin(hh) * sg * o; } p.y = Math.max(p.y, G.T.Y[nb.i] + 0.9);
      const la = G.boat ? 9 : 7 + f * 5; look.set(c.x + Math.sin(a) * la + Math.cos(a) * c.w * 0.5, G.y + (G.boat ? 0.35 : 0.2) + sl * la, c.z + Math.cos(a) * la - Math.sin(a) * c.w * 0.5); fov = 56 + f * 25; G.lean = lerp(G.lean || 0, clamp((c.vx * c.w) / 9.8, -1, 1) * 0.022, 1 - Math.exp(-dt * 4));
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
  const safeV = (cn) => G.boat ? PH.boatV(G.car, cn.radius * 0.9) : Math.sqrt(G.T.mu * 9.81 * G.car.rear * (cn.radius + 2.2));
  function hudTick(t, spd, c, fast) {
    const H = G.H, T = G.T, on = Math.round(clamp((G.rpm - 1200) / (PH.RED - 1200), 0, 1) * 20); if (H.on !== on) { H.on = on; [...H.rpm.children].forEach((e, i) => e.classList.toggle('on', i < on)); H.rpm.classList.toggle('red', on >= 19); }
    const gear = G.boat ? `P${G.done || place()}` : c.vx < -0.5 ? 'R' : G.phase === 'count' ? 'N' : String(c.gear); if (G.cam === 'cockpit') G.cock.gauge(G.rpm, PH.RED, spd * 3.6, gear);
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
      H.dist.textContent = `${inC ? '굽이 안' : Math.round(dist) + 'm'}${cn.sev < 5 && !(G.boat && sv >= PH.boatOf(G.car).top) ? ` · ${Math.round((sv * 3.6) / 5) * 5}km/h 정도로` : ''}`;
    } else if (H.key !== 'x') { H.key = 'x'; fill(H.note); }
    H.msg.textContent = G.wrongT > 1 ? '⚠️ 거꾸로 가고 있어요!' : '';
    minimap(c);
  }
  function minimap(c) {
    const cv = G.H.map, x = cv.getContext('2d'), T = G.T, W = cv.width, sn = Math.sin(c.h), cs = Math.cos(c.h), z = 0.62, P = (px, pz) => { const dx = px - c.x, dz = pz - c.z; return [W / 2 - (dx * cs - dz * sn) * z, W * 0.72 - (dx * sn + dz * cs) * z]; };
    x.clearRect(0, 0, W, W); const a = Math.max(0, G.idx - 50), b = Math.min(T.N - 1, G.idx + 150); x.lineJoin = x.lineCap = 'round';
    for (const [w, col] of [[G.boat ? 21 : 15, 'rgba(8,10,16,.65)'], [G.boat ? 14 : 8, G.boat ? '#58c4cf' : '#f1f4fa']]) { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); for (let i = a; i <= b; i += 2) { const q = P(T.X[i], T.Z[i]); if (i === a) x.moveTo(...q); else x.lineTo(...q); } x.stroke(); }
    if (T.finishI <= b) { const q = P(T.X[T.finishI], T.Z[T.finishI]); x.fillStyle = '#ff4a4a'; x.beginPath(); x.arc(...q, 8, 0, 7); x.fill(); }
    if (G.ghost && G.ghost.at) { const q = P(...G.ghost.at); x.fillStyle = '#7fc0ff'; x.beginPath(); x.arc(...q, 7, 0, 7); x.fill(); }
    if (G.bots) for (const b of G.bots) { const q = P(b.c.x, b.c.z); x.fillStyle = hex(b.paint); x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(...q, 6, 0, 7); x.fill(); x.stroke(); }
    x.fillStyle = '#ff4a3a'; x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(W / 2, W * 0.72 - 14); x.lineTo(W / 2 + 10, W * 0.72 + 10); x.lineTo(W / 2, W * 0.72 + 5); x.lineTo(W / 2 - 10, W * 0.72 + 10); x.closePath(); x.stroke(); x.fill();
  }
  async function finish(ms) {
    if (G.boat) G.done = place(); G.phase = 'done'; G.endMs = ms;
    G.ghostRec.push([Math.round(G.c.x * 10), Math.round(G.c.z * 10), Math.round(G.c.h * 100)]); // 결승선을 넘은 순간도 남겨요
    const g = G, prevPb = G.pb;
    if (G.dr.pts) endDrift(false); const drift = Math.round(G.dr.total);
    flash('FINISH!', 2000, 'go');
    const box = h('div', { class: 'rr-fin' }, h('h2', null, g.boat ? `${['🥇', '🥈', '🥉', '🏁'][g.done - 1]} ${g.done}등으로 들어왔어요!` : '🏁 완주!'), h('b', { class: 'rr-ft' }, M.fmt(ms)),
      h('p', { class: 'rr-fs' }, prevPb ? (ms < prevPb ? `🎉 내 최고 기록! ${((prevPb - ms) / 1000).toFixed(3)}초 단축` : `내 최고보다 +${((ms - prevPb) / 1000).toFixed(3)}초`) : '첫 완주 기록이에요!'),
      drift > 0 && h('p', { class: 'rr-fs' }, `드리프트 점수 ${drift.toLocaleString()}`),
      h('p', { class: 'rr-fr' }, '기록 확인 중…'),
      h('div', { class: 'rr-fb' },
        h('button', { type: 'button', class: 'rr-go', onclick: () => start(g.T.id) }, '다시 달리기'),
        h('button', { type: 'button', class: 'rr-sec', onclick: () => menu() }, '로비로')));
    setTimeout(() => { if (G === g) G.wrap.append(box); }, 1200);
    const vs = rival && rival.course === g.T.id ? rival : null; if (vs) box.querySelector('.rr-ft').after(h('p', { class: 'rr-fs' }, ms < vs.ms ? `🥇 ${vs.nick} 님을 ${((vs.ms - ms) / 1000).toFixed(3)}초 차이로 이겼어요!` : `${vs.nick} 님보다 ${((ms - vs.ms) / 1000).toFixed(3)}초 늦었어요`));
    try {
      const r = await api('/api/rr/record', { course: g.T.id, ms: Math.round(ms), car: g.car.id, paint: g.paint, ghost: g.ghostRec });
      box.querySelector('.rr-fr').textContent = r.best ? `🏆 랭킹 ${r.rank}위에 올랐어요!` : `지금 랭킹 ${r.rank}위 (최고 기록 ${M.fmt(r.bestMs)})`;
    } catch (ex) { box.querySelector('.rr-fr').textContent = ex.message; }
  }

  return { open, close, on, debug: () => G, lobby: () => LB };
})();
