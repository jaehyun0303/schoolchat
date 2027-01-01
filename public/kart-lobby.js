'use strict';
/* 🏁 디톡 레이서 로비 — 캐릭터와 내 카트가 서 있는 전체 화면 로비, 레이스 방(개인전·팀전), 친구 초대.
   3D 장면은 kart/scene.js(처음 열 때 불러와요), 카트 모양·차고·꾸미기는 kart-client.js(Kart), 방 상태는 games.js(G)를 같이 써요. */
const KartLobby = (() => {
  const KM = window.KartMap;
  let root = null, convId = 0; // 로비 홈 화면과 레이서 로비 채팅방
  let D = null, loading = false; // 3D 장면
  let pend = 0; // 방을 만들고 나서 초대할 친구
  let panel = null; // 옆으로 열리는 창 { name, el, draw }
  let NEW = { mode: 'item', team: false, ranked: false, track: 0, boat: false };
  try { NEW = { ...NEW, ...JSON.parse(localStorage.getItem('kart-room') || '{}') }; } catch { /* 기본값 */ }
  const fmtN = (n) => Number(n || 0).toLocaleString('ko-KR');
  const sent = new Map(); // 초대한 시간

  // ---------- 아이콘 ----------
  const P = {
    garage: '<path d="M3 20V9.5L12 4l9 5.5V20" /><path d="M7 20v-7h10v7M7 16.5h10" class="a"/>', paint: '<path d="M12 3a9 9 0 1 0 0 18c1.7 0 2-1 1.6-2.1-.5-1.4.3-2.6 1.9-2.6H18a3 3 0 0 0 3-3C21 7.3 17 3 12 3z"/><path d="M7.5 12h.01M9 8h.01M13.5 7h.01M17 10h.01" class="a d"/>',
    paw: '<path d="M12 12c-3 0-5.5 2.6-5.5 5 0 1.8 1.4 2.6 2.8 2.6 1.1 0 1.7-.5 2.7-.5s1.6.5 2.7.5c1.4 0 2.8-.8 2.8-2.6 0-2.4-2.5-5-5.5-5z"/><path d="M5 10.500v.6M9 6.200v.8M15 6.200v.8M19 10.500v.6" class="a d"/>',
    friends: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M18.5 8v6M15.5 11h6" class="a"/>', trophy: '<path d="M7 4h10v5.500a5 5 0 0 1-10 0z"/><path d="M7 6H3.500c0 3 1.3 4.8 3.9 5M17 6h3.500c0 3-1.3 4.8-3.9 5" class="a"/><path d="M12 14.500V18M8 20.500h8"/>',
    gear: '<circle cx="12" cy="12" r="3.2" class="a"/><path d="M12 2.800l1 2.7 2.6 1 2.6-1.2 1.5 1.5-1.2 2.6 1 2.6 2.7 1-2.7 1-1 2.6 1.2 2.6-1.5 1.5-2.6-1.2-2.6 1-1 2.7-1-2.7-2.6-1-2.6 1.2-1.5-1.5 1.2-2.6-1-2.6-2.7-1 2.7-1 1-2.600L4.3 6.800l1.5-1.5 2.6 1.2 2.6-1z" transform="translate(0 0)"/>',
    cart: '<path d="M2.5 4H5l2.3 11h10.900l2.3-8H6"/><path d="M9.5 19.500h.01M16.5 19.500h.01" class="a d"/>', gift: '<path d="M4 11h16v9H4zM3 7.500h18V11H3z"/><path d="M12 7.500V20M12 7.500C9 7.5 7.5 6.3 7.5 5S9 3 10 3.700s2 3.8 2 3.8 1-3.1 2-3.8 2.5 0 2.5 1.3-1.5 2.5-4.5 2.500z" class="a"/>',
    news: '<path d="M4 10v4l3 .5L15 19V5L7 9.500z"/><path d="M18 9.500c1.3 1.3 1.3 3.7 0 5M8 15l1 4.5" class="a"/>', chat: '<path d="M21 11.500a8.5 7.5 0 0 1-12 6.700L4 20l1.3-4A7.3 7.3 0 0 1 3.5 11.500a8.7 7.7 0 0 1 17.5 0z"/><path d="M8.5 11.500h.01M12.2 11.500h.01M16 11.500h.01" class="a d"/>',
    wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5" class="a"/><path d="M3.3 10.500l6.3.7M20.7 10.500l-6.3.7M12 14.500V21" class="a"/>', mix: '<path d="M3 7h4l9 10h5M3 17h4l2.5-2.800M13.5 9.800L16 7h5"/><path d="M18.5 4.500L21 7l-2.5 2.500M18.5 14.500L21 17l-2.5 2.5" class="a"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4.500c5-2.5 8 2.5 14 0v9c-6 2.5-9-2.5-14 0" class="a"/>', mount: '<path d="M2.5 19L9 7l4 7 2.5-4 6 9z"/><path d="M9 7l1.5 5-2.2 1.2" class="a"/>', map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14" class="a"/>',
    key: '<circle cx="8" cy="8" r="4.600"/><path d="M11.400 11.400L20 20M16.500 16.500l2.500-2.500M19 19l1.800-1.800" class="a"/>', solo: '<path d="M13 2.500L5 13.500h6L10 21.500l8.5-11.500H12.500z"/>', link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.700L12 7"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3A4 4 0 0 0 10.7 18.300L12 17" class="a"/>', back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const ic = (n, s = 26) => { const e = svg(P[n], s, 'currentColor', 2); e.classList.add('kl-ic'); return e; };
  const btn = (cls, icon, label, fn, sz) => h('button', { type: 'button', class: cls, onclick: (e) => { e.currentTarget.blur(); fn(e); } }, ic(icon, sz), h('span', null, label));

  // ---------- 3D ----------
  // 캔버스 하나를 로비와 방 화면이 돌려 써요. 붙어 있는 곳이 없으면 잠시 뒤에 지워요
  async function stage3d(host, view) {
    if (D) { host.prepend(D.cv); D.s.setView(view); D.goneAt = 0; D.s.resize(); dress(); return; }
    const wait = h('div', { class: 'kl-wait' }, h('div', { class: 'kt-spin' }), h('b', null, '서킷 준비 중…')); host.prepend(wait);
    if (loading) return; loading = true;
    try {
      const [THREE, S3] = await Promise.all([Kart.lib(), import('/kart/scene.js')]);
      const now = hostNow(); if (!now) return;
      const cv = h('canvas', { class: 'kl-cv' }); now.el.prepend(cv);
      let low = DPerf.weak(); try { const v = localStorage.getItem('kart-low'); if (v !== null) low = v === '1'; } catch { /* */ }
      D = { cv, s: S3.create(THREE, cv, { low }), THREE, last: performance.now(), goneAt: 0, key: '' };
      D.s.setView(now.view); D.s.resize(); D.ro = new ResizeObserver(() => D && D.s.resize()); D.ro.observe(cv); D.pace = DPerf.auto(D.s.gl, () => D && D.s.resize());
      let drag = null;
      cv.addEventListener('pointerdown', (e) => { drag = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch { /* */ } });
      cv.addEventListener('pointermove', (e) => { if (!D) return; D.s.look((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2); if (drag != null) { D.s.spin((e.clientX - drag) * 0.012); drag = e.clientX; } });
      for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { drag = null; });
      dress(); const loop = () => { if (!D) return; D.raf = requestAnimationFrame(loop); tick(); }; loop();
    } catch { fill(wait, h('b', null, '3D 화면을 불러오지 못했어요'), h('i', null, '메뉴와 레이스는 그대로 쓸 수 있어요')); return; } finally { loading = false; }
    document.querySelectorAll('.kl-wait').forEach((w) => w.remove());
  }
  const roomEl = () => document.querySelector('.kl-room');
  const hostNow = () => { const r = roomEl(); return r ? { el: r, view: 'room' } : root ? { el: root, view: 'home' } : null; };
  function tick() {
    const t = performance.now(), dt = Math.min(0.05, (t - D.last) / 1000), real = (t - D.last) / 1000; D.last = t;
    const now = hostNow();
    if (!now || Kart.debug()) { if (Kart.debug() || (D.goneAt && t - D.goneAt > 4000)) return drop(); D.goneAt = D.goneAt || t; return; } // 경기를 시작하면 바로 비워요
    if (D.cv.parentNode !== now.el) { now.el.prepend(D.cv); D.s.setView(now.view); D.s.resize(); dress(); }
    D.goneAt = 0; if (document.hidden || KartCenter.isOpen()) return; // 카트 센터가 화면을 다 덮으면 쉬어요
    if (Kart.me() !== D.me) { D.me = Kart.me(); dress(); if (root) top(); const g = roomOf(); if (g && g.players.includes(S.me.id) && g.status === 'lobby') { const l = (g.looks || {})[S.me.id]; if (D.me && l && l.look.kart !== D.me.equipped) gsend(g, { action: 'look' }); } }
    if (root) chatLine();
    D.pace(real); D.s.frame(dt);
  }
  function drop() { if (!D) return; const d = D; D = null; cancelAnimationFrame(d.raf); d.ro.disconnect(); d.s.dispose(); d.cv.remove(); }
  // 누가 서 있는지, 어떤 카트인지
  function dress() {
    if (!D) return; const g = roomEl() ? roomOf() : null, m = Kart.me();
    const look = m ? { ...m.look, kart: m.equipped } : null, key = JSON.stringify(look);
    let col = KM.COLORS[0].c;
    if (g) {
      const c = (u) => KM.COLORS[g.players.indexOf(u) % KM.COLORS.length].c, suit = (u) => (g.opt.team && g.teams ? KM.TEAMS[g.teams[u] ? 1 : 0].c : null);
      const ps = g.players.includes(S.me.id) ? [S.me.id, ...g.players.filter((u) => u !== S.me.id)] : g.players.slice(); if (ps.includes(S.me.id)) col = suit(S.me.id) || c(S.me.id);
      D.s.setRacers(ps.map((u, i) => ({ color: suit(u) || c(u), suit: suit(u), me: i === 0 })));
    } else D.s.setRacers([{ color: col, suit: null, me: true }]);
    if (key !== D.key) { D.key = key; const k = Kart.kartMesh(col, look || {}, false, { stage: true }); k.drv.visible = k.shape; k.sh.visible = false; k.body.children.forEach((o) => { if (o.geometry && o.geometry.type === 'RingGeometry') o.visible = false; }); const w = new D.THREE.Group(); k.g.rotation.y = Math.PI; w.add(k.g); if (k.petM) { k.petM.position.set(-0.5, 0, 2.3); k.petM.rotation.y = 0.2; w.add(k.petM); } if (k.flyM) { k.flyM.position.set(0, 2.35, 0); w.add(k.flyM); } D.s.setKart(w); }
  }

  // ---------- 로비 홈 ----------
  let H = {};
  async function open() {
    if (root) return; root = h('div', { class: 'kl' });
    el.app.append(root); home(); stage3d(root, 'home');
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (panel) shut(); else close(); } });
    Kart.loadMe(true).then(() => root && top());
    try { convId = (await api('/api/kart/lobby', {})).id; await refreshState(); } catch (ex) { toast(ex.message); return; }
    if (!root) return;
    requestGames(convId); if (!S.msgs.has(convId)) await loadMessages(convId); markRead(convId); if (panel) panel.draw();
  }
  function close() { if (!root) return; shut(); root.remove(); root = null; H = {}; }
  function home() {
    H = { card: h('div', { class: 'kl-card' }), cash: h('div', { class: 'kl-cash' }), news: h('div', { class: 'kl-tick' }, h('span')), chat: h('button', { type: 'button', class: 'kl-chat', onclick: () => pane('chat') }), rooms: h('em', { class: 'kl-n' }) };
    const round = (i, l, f) => btn('kl-rd', i, l, f, 24), side = (i, l, f, c) => btn('kl-sd ' + (c || ''), i, l, f, 30), bar = (i, l, f) => btn('kl-bt', i, l, f, 24);
    fill(root,
      h('div', { class: 'kl-shade' }),
      h('div', { class: 'kl-tl' }, H.card, h('div', { class: 'kl-rds' }, round('trophy', '랭킹', () => Kart.openRanking()), round('paw', '펫', () => Kart.openDeco('pet')), round('solo', '혼자 연습', solo), round('mount', '레이서 R', () => { close(); RR.open(); }))),
      h('div', { class: 'kl-tr' }, H.cash, h('button', { type: 'button', class: 'kl-sq', 'aria-label': '레이서 채팅방', title: '레이서 채팅방', onclick: () => pane('chat') }, ic('chat', 20)), h('button', { type: 'button', class: 'kl-sq', 'aria-label': '조작 설정', title: '조작 설정', onclick: () => Kart.openSettings() }, ic('gear', 20)), h('button', { type: 'button', class: 'kl-sq', 'aria-label': '로비 닫기', title: '닫기', onclick: close }, ic('close', 20))),
      H.news,
      h('div', { class: 'kl-side' }, side('trophy', '랭크전', () => pane('rank'), 'r'), side('key', '카트 센터', () => KartCenter.open(), 'k'), side('cart', '카트 상점', () => Kart.openGarage(), 'y'), side('gift', '보상', () => Kart.openCharge(), 'p'), side('friends', '친구 초대', () => pane('friends'), 'b')),
      h('div', { class: 'kl-bl' }, h('button', { type: 'button', class: 'kl-tag', onclick: () => showPatchNotes(true) }, ic('news', 18), h('span', null, '새 소식')), H.chat),
      h('div', { class: 'kl-foot' }, h('nav', { class: 'kl-bar' }, bar('garage', '차고', () => Kart.openGarage()), bar('paint', '꾸미기', () => Kart.openDeco()), bar('friends', '친구', () => pane('friends')), bar('trophy', '랭킹', () => Kart.openRanking()), bar('map', '트랙', () => pane('new')), bar('gear', '조작', () => Kart.openSettings())),
        art(Kart.toon(), (v) => { Kart.toon(v); toast(v ? '다음 레이스부터 만화 그림으로 달려요' : '다음 레이스부터 원래 그림으로 달려요'); }), H.boat = boatArt(),
        h('button', { type: 'button', class: 'kl-go', onclick: () => pane('new') }, h('b', null, '게임 시작'), H.rooms)));
    H.lastMsg = null; top(); count(); chatLine();
  }
  function top() {
    if (!H.card) return; const m = Kart.me(), l = KM.levelOf(m && m.races, m && m.wins), t = Kart.placing(m) ? null : KM.tierOf(m.rp);
    fill(H.card, avatar('dm', S.me.id, S.me.nickname, 58), h('div', null, h('b', null, S.me.nickname), h('div', { class: 'kl-xp', title: `다음 레벨까지 ${l.need - l.xp}` }, h('u', { style: `width:${Math.round(l.p * 100)}%` })), h('i', null, `Lv.${l.lv}`, h('span', { class: 'kl-tn' }, Kart.badge(t), t ? t.name : '배치 전'))));
    fill(H.cash, h('span', { class: 'c' }, h('i', null, '🪙'), m ? fmtN(m.coins) : '…'), h('button', { type: 'button', class: 'g', 'aria-label': '젬 모으는 법', onclick: () => Kart.openCharge() }, h('i', null, '💎'), m ? fmtN(m.gems) : '…', ic('plus', 13)), h('button', { type: 'button', class: 'b', 'aria-label': '건전지로 카트 뽑기', onclick: () => KartCenter.open() }, h('i', null, '🔋'), m ? fmtN(m.bank.bat) : '…', ic('plus', 13)));
  }
  const openRooms = () => (convId ? gamesOf(convId).filter((g) => g.type === 'kart' && g.status === 'lobby') : []);
  function count() { if (!H.rooms) return; const n = openRooms().length; H.rooms.textContent = n ? `열린 방 ${n}` : ''; H.rooms.hidden = !n; }
  // 아래 왼쪽 채팅 두 줄 + 위쪽 소식 줄
  const who = (id) => (id === S.me.id ? S.me.nickname : user(id).nickname);
  function chatLine() {
    const list = S.msgs.get(convId) || [], last = list[list.length - 1], key = last ? last.id + ':' + (last.deleted ? 1 : 0) : '-'; if (H.lastMsg === key) return; H.lastMsg = key;
    const say = list.filter((m) => !m.sys && !m.deleted && m.text).slice(-2), news = list.filter((m) => m.sys && m.text).slice(-1)[0];
    fill(H.chat, ic('chat', 20), h('div', null, say.length ? say.map((m) => h('p', null, h('b', null, who(m.userId)), m.text)) : h('p', { class: 'dim' }, '레이서들과 이야기해 보세요')));
    H.news.hidden = !news; if (news) { const s = h('span', null, news.text); fill(H.news, s); }
    if (panel && panel.name === 'chat') panel.draw();
  }
  // 그림체 고르기: 원래 그림 / 만화 (레이서 R도 같이 써요)
  function art(on, set, L = ['기본', '만화 모드', '그림체'], cls = '') {
    const e = h('div', { class: 'kl-art' + cls, role: 'group', 'aria-label': L[2] }), draw = () => fill(e, [[false, L[0]], [true, L[1]]].map(([v, l]) => h('button', { type: 'button', class: on === v ? 'on' : '', 'aria-pressed': String(on === v), onclick: () => { if (on === v) return; on = v; draw(); set(v); } }, l))); on = !!on; draw(); return e;
  }
  const keep = () => { try { localStorage.setItem('kart-room', JSON.stringify({ ...NEW, solo: undefined })); } catch { /* */ } };
  const boatArt = () => art(NEW.boat, (v) => { NEW.boat = v; if (v) NEW.ranked = false; keep(); toast(v ? '혼자 연습과 새로 만드는 방이 보트 모드가 돼요' : '다시 카트로 달려요'); }, ['카트', '보트 모드', '탈것'], ' b2');
  function solo() { NEW.solo = true; make({ mode: NEW.mode, track: NEW.track, boat: NEW.boat }); }
  function make(o) { if (!convId) return toast('로비에 들어가는 중이에요. 잠깐만요!'); wsSend({ type: 'game', convId, action: 'create', kind: 'kart', ...o }); }

  // ---------- 옆으로 열리는 창 ----------
  function shut() { if (panel) panel.el.remove(); panel = null; }
  function pane(name, arg) {
    const host = roomEl() || root; if (!host) return; if (panel && panel.name === name && panel.el.isConnected) return shut(); shut();
    const body = h('div', { class: 'kl-pb' }), T = { rank: '랭크전', new: '레이스 시작', friends: '친구 초대', chat: '레이서 채팅', opt: '방 설정' }[name];
    const e = h('div', { class: 'kl-pane k-' + name, role: 'dialog', 'aria-label': T }, h('div', { class: 'kl-ph' }, h('b', null, T), h('button', { type: 'button', class: 'kl-sq', 'aria-label': '닫기', onclick: shut }, ic('close', 18))), body), back = h('div', { class: 'kl-back', onpointerdown: (ev) => { if (ev.target === back) shut(); } }, e);
    const draw = () => { const y = body.scrollTop; PANE[name](body, arg); body.scrollTop = y; }; panel = { name, el: back, draw, body }; host.append(back); draw();
  }
  const seg = (list, cur, set, dis) => h('div', { class: 'kl-seg' }, list.map(([k, l, d]) => h('button', { type: 'button', class: cur === k ? 'on' : '', disabled: !!dis, onclick: () => set(k) }, h('b', null, l), d && h('i', null, d))));
  const tracks = (cur, set, dis) => h('div', { class: 'kl-trks' }, [-1, ...KM.TRACKS.keys()].map((i) => { const t = KM.TRACKS[i]; return h('button', { type: 'button', class: cur === i ? 'on' : '', disabled: !!dis, style: t ? `--a:${t.theme.sky};--b:${t.theme.ground};--c:${t.theme.road}` : '--a:#c9b8ff;--b:#8b5cf6;--c:#5b3fd0', onclick: () => set(i) }, h('span', null, t ? t.icon : '🎲'), h('b', null, t ? t.name : '랜덤 트랙'), h('i', null, t ? `${t.laps}바퀴 · ${(KM.track(i).len / 1000).toFixed(1)}km` : '시작할 때 골라요')); }));
  const optForm = (o, set, dis) => [
    h('h4', null, '모드'), seg([['item', '아이템전', '아이템으로 방해하며 달려요'], ['speed', '스피드전', '드리프트로 부스터를 모아요']], o.mode, (v) => set({ mode: v }), dis),
    h('h4', null, '탈것'), seg([[false, '카트', '늘 달리던 그 카트'], [true, '보트 모드', '길이 물길로! 출렁이고 더 미끄러져요']], !!o.boat, (v) => set(v ? { boat: true, ranked: false } : { boat: false }), dis),
    h('h4', null, '편 나누기'), seg([[false, '개인전', '모두가 라이벌'], [true, '팀전', '레드 대 블루, 점수 합으로 승부']], !!o.team, (v) => set({ team: v }), dis),
    h('h4', null, '종류'), seg([[false, '일반전', '편하게 한 판'], [true, '랭크전', '빈자리는 AI · RP가 오르내려요']], !!o.ranked, (v) => set(v ? { ranked: true, boat: false } : { ranked: false }), dis),
    h('h4', null, '트랙'), tracks(o.track, (v) => set({ track: v }), dis)];
  const optText = (o) => `${o.mode === 'speed' ? '스피드전' : '아이템전'} · ${o.team ? '팀전' : '개인전'}${o.boat ? ' · 보트' : ''}${o.ranked ? ' · 랭크전' : ''}`;
  const trackName = (i) => (i === -1 ? '🎲 랜덤 트랙' : `${KM.TRACKS[i].icon} ${KM.TRACKS[i].name}`);
  const quick = () => { if (!convId) return toast('로비에 들어가는 중이에요. 잠깐만요!'); wsSend({ type: 'game', convId, action: 'quick', kind: 'kart', mode: NEW.mode }); };
  const PANE = {
    rank: (b) => {
      const m = Kart.me(), on = openRooms().find((g) => g.quick && g.opt.mode === NEW.mode), set = (p) => { Object.assign(NEW, p); panel.draw(); };
      fill(b, m && Kart.rankCard(m), h('h4', null, '모드'), seg([['item', '아이템전', '아이템으로 방해하며 달려요'], ['speed', '스피드전', '드리프트로 부스터를 모아요']], NEW.mode, (v) => set({ mode: v })),
        h('p', { class: 'kl-dim' }, on ? `지금 ${who(on.hostId)} 님이 상대를 기다리고 있어요!` : '10초 동안 친구를 기다리고, 빈자리는 내 실력에 맞는 AI가 채워요. 혼자여도 바로 달릴 수 있어요.'),
        h('div', { class: 'kl-pf' }, h('button', { type: 'button', class: 'kl-go sm', onclick: quick }, h('b', null, on ? '같이 달리기' : '랭크전 시작'))),
        h('h4', null, '랭크'), Kart.ladder(m), h('p', { class: 'kl-dim' }, `처음 ${KM.PLACE}판은 배치전이에요. 순위가 높을수록 높은 랭크에서 시작해요. 트랙은 무작위이고, 펫 능력과 자동 조향은 꺼져요.`),
        h('button', { type: 'button', class: 'kl-link', onclick: () => Kart.openRanking() }, ic('trophy', 20), h('span', null, '전체 순위 보기')));
    },
    new: (b) => {
      const list = openRooms();
      const set = (p) => { Object.assign(NEW, p); keep(); if (H.boat) { const e = boatArt(); H.boat.replaceWith(e); H.boat = e; } panel.draw(); };
      fill(b, list.length > 0 && h('div', { class: 'kl-open' }, h('h4', null, `열린 방 ${list.length}`), list.map((g) => h('button', { type: 'button', class: 'kl-rm', onclick: () => enter(g) }, h('span', { class: 'kl-avs' }, g.players.slice(0, 4).map((u) => avatar('dm', u, who(u), 30))), h('span', null, h('b', null, `${who(g.hostId)}의 방`), h('i', null, `${optText(g.opt)} · ${trackName(g.opt.track)}`)), h('em', null, g.players.includes(S.me.id) ? '돌아가기' : `${g.players.length}/8 참여`)))),
        h('div', { class: 'kl-mk' }, optForm(NEW, set), h('div', { class: 'kl-pf' }, h('button', { type: 'button', class: 'kl-go sm', onclick: () => make({ mode: NEW.mode, team: NEW.team, ranked: NEW.ranked, track: NEW.track, boat: NEW.boat }) }, h('b', null, '방 만들기')))));
    },
    opt: (b) => { const g = roomOf(); if (!g) return shut(); const host = g.hostId === S.me.id && !g.quick; fill(b, !host && h('p', { class: 'kl-dim' }, g.quick ? '빠른 랭크전은 설정이 정해져 있어요. 트랙은 시작할 때 무작위로 골라요.' : '방 설정은 방장이 바꿀 수 있어요.'), optForm(g.opt, (p) => gsend(g, { action: 'opt', ...p }), !host)); },
    friends: (b) => {
      const g = roomOf(), us = [...S.users.values()].filter((u) => u.id !== S.me.id && !S.blocked.has(u.id)).sort((x, y) => y.online - x.online || x.nickname.localeCompare(y.nickname, 'ko')), c = S.convs.get(g ? g.convId : convId);
      const on = us.filter((u) => u.online).length;
      fill(b, h('p', { class: 'kl-dim' }, on ? '초대하면 친구가 디톡 어디에 있든 바로 보여요. 방이 없으면 새로 만들어요.' : '지금 접속한 친구가 없어요. 링크를 보내 불러 보세요.'),
        c && c.code && h('button', { type: 'button', class: 'kl-link', onclick: () => shareInvite(c) }, ic('link', 20), h('span', null, '초대 링크 보내기 (카톡 등)')),
        h('div', { class: 'kl-fr' }, us.slice(0, 200).map((u) => { const w = Date.now() - (sent.get(u.id) || 0) < 8000, inn = g && g.players.includes(u.id); return h('div', { class: u.online ? '' : 'off' }, avatar('dm', u.id, u.nickname, 40, u.online), h('span', null, h('b', null, u.nickname), h('i', null, u.online ? '접속 중' : '쉬는 중')), inn ? h('em', null, '방에 있어요') : h('button', { type: 'button', disabled: !u.online || w, onclick: () => invite(u.id) }, w ? '보냈어요' : '초대')); })));
    },
    chat: (b) => {
      const g = roomOf(), id = g && roomEl() ? g.convId : convId, old = b.querySelector('input'), list = (S.msgs.get(id) || []).filter((m) => !m.deleted && (m.text || m.sticker || m.image || m.file)).slice(-40);
      const box = h('div', { class: 'kl-log' }, list.map((m) => (m.sys ? h('p', { class: 'sys' }, m.text) : h('p', { class: m.userId === S.me.id ? 'me' : '' }, h('b', null, who(m.userId)), m.text || (m.sticker ? '(스티커)' : '(파일)')))));
      const inp = old || h('input', { type: 'text', maxlength: 200, placeholder: '메시지 쓰기', 'aria-label': '메시지' });
      const go = () => { const t = inp.value.trim(); if (!t) return; wsSend({ type: 'send', convId: id, text: t }); inp.value = ''; inp.focus(); };
      if (old) b.querySelector('.kl-log').replaceWith(box); else { inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); if (e.key === 'Escape') shut(); }; fill(b, box, h('div', { class: 'kl-say' }, inp, h('button', { type: 'button', onclick: go }, '보내기'))); }
      box.scrollTop = box.scrollHeight;
    }
  };
  function invite(uid) {
    const g = roomOf(); sent.set(uid, Date.now()); setTimeout(() => { if (panel && panel.name === 'friends') panel.draw(); }, 8100);
    if (g && g.players.includes(S.me.id)) gsend(g, { action: 'invite', uid }); else { pend = uid; make({ mode: NEW.mode, team: NEW.team, ranked: NEW.ranked, track: NEW.track, boat: NEW.boat }); }
    if (panel) panel.draw();
  }
  function enter(g) { shut(); if (!g.players.includes(S.me.id)) gsend(g, { action: 'join' }); openStage(g.id); }

  // ---------- 레이스 방 (games.js의 스테이지 안에 그려요) ----------
  const roomOf = () => { const g = G.stage && G.list.get(G.stage.id); return g && g.type === 'kart' && g.status === 'lobby' ? g : null; };
  let cdT = 0;
  function room(g, body) {
    const inn = g.players.includes(S.me.id), host = g.hostId === S.me.id;
    if (NEW.solo) { NEW.solo = false; if (host && g.players.length === 1) { gsend(g, { action: 'start' }); } }
    if (pend && inn) { const u = pend; pend = 0; gsend(g, { action: 'invite', uid: u }); }
    let R = body.querySelector('.kl-room');
    if (!R) { shut(); R = h('div', { class: 'kl-room' }, h('div', { class: 'kl-shade' }), h('div', { class: 'kl-rh' }), h('div', { class: 'kl-mid' }), h('div', { class: 'kl-slots' }), h('div', { class: 'kl-foot' })); fill(body, R); Kart.loadMe(); if (!S.msgs.has(g.convId)) loadMessages(g.convId); stage3d(R, 'room'); }
    const o = g.opt, t = KM.TRACKS[o.track], q = (s) => R.querySelector(':scope > ' + s);
    fill(q('.kl-rh'), h('button', { type: 'button', class: 'kl-sq big', 'aria-label': '방에서 나가기', onclick: () => leave(g) }, ic('back', 22)), h('div', { class: 'kl-rt' }, h('b', null, g.quick ? '랭크전 상대 찾는 중' : `${who(g.hostId)}의 방`), h('i', null, optText(o))), h('span', { class: 'kl-cnt' }, `${g.players.length}/${o.ranked ? Math.max(6, g.players.length) : 8}`));
    fill(q('.kl-mid'), h('button', { type: 'button', class: 'kl-trk', style: t ? `--a:${t.theme.sky};--b:${t.theme.ground}` : '--a:#c9b8ff;--b:#8b5cf6', onclick: () => pane('opt') }, h('span', null, t ? t.icon : '🎲'), h('div', null, h('b', null, t ? t.name : '랜덤 트랙'), h('i', null, t ? `${t.laps}바퀴 · ${(KM.track(o.track).len / 1000).toFixed(1)}km` : '시작할 때 골라요')), h('em', null, host && !g.quick ? '바꾸기' : '보기')));
    const slot = (u, team) => { if (!u) return h('button', { type: 'button', class: 'kl-sl no', disabled: !inn, onclick: () => (team != null && g.teams[S.me.id] !== team ? gsend(g, { action: 'team', t: team }) : pane('friends')) }, h('span', null, ic('plus', 20)), h('i', null, team != null && inn && g.teams[S.me.id] !== team ? '이 팀으로' : o.ranked ? 'AI · 초대' : '초대'));
      const l = (g.looks || {})[u] || { lv: 1, look: { kart: 'basic' }, rp: 1000, place: 0 }, c = team != null ? KM.TEAMS[team].c : KM.COLORS[g.players.indexOf(u) % 8].c; return h('div', { class: 'kl-sl' + (u === S.me.id ? ' me' : ''), style: `--c:${c}` }, avatar('dm', u, who(u), 38), h('div', null, h('b', null, who(u)), h('i', null, o.ranked && Kart.badge(Kart.placing(l) ? null : KM.tierOf(l.rp)), `Lv.${l.lv} · ${KM.kartOf(l.look.kart).name}`)), u === g.hostId && h('em', null, '방장')); };
    const grp = (ps, n, team) => h('div', { class: 'kl-grp' + (team == null ? '' : ' t' + team) }, team != null && h('h4', null, KM.TEAMS[team].name, h('span', null, `${ps.length}명`)), h('div', null, Array.from({ length: n }, (_, i) => slot(ps[i], team))));
    fill(q('.kl-slots'), o.team && g.teams ? [0, 1].map((k) => grp(g.players.filter((u) => (g.teams[u] ? 1 : 0) === k), 4, k)) : grp(g.players, o.ranked ? Math.max(6, g.players.length) : 8, null)); q('.kl-slots').classList.toggle('team', !!o.team); q('.kl-slots').classList.toggle('r6', !!o.ranked && g.players.length <= 6);
    const bar = (i, l, f) => btn('kl-bt', i, l, f, 24), n = o.team && g.teams ? g.players.reduce((a, u) => { a[g.teams[u] ? 1 : 0]++; return a; }, [0, 0]) : null;
    const why = o.team && !o.ranked && (!n[0] || !n[1]) ? '두 팀에 한 명씩 필요해요' : '';
    fill(q('.kl-foot'), h('nav', { class: 'kl-bar' }, inn && bar('friends', '초대', () => pane('friends')), bar('flag', '방 설정', () => pane('opt')), o.team && host && bar('mix', '팀 섞기', () => gsend(g, { action: 'mix' })), bar('garage', '차고', () => Kart.openGarage()), bar('paint', '꾸미기', () => Kart.openDeco()), bar('chat', '채팅', () => pane('chat'))),
      !inn ? h('button', { type: 'button', class: 'kl-go', disabled: g.players.length >= 8, onclick: () => gsend(g, { action: 'join' }) }, h('b', null, g.players.length >= 8 ? '자리 없음' : '참여하기'))
        : host ? h('button', { type: 'button', class: 'kl-go', disabled: !!why, onclick: () => gsend(g, { action: 'start' }) }, h('b', null, g.quick ? '바로 출발' : '게임 시작'), h('em', { class: 'kl-n' + (g.quick ? ' cd' : ''), hidden: !why && !g.quick }, why)) : h('div', { class: 'kl-go wait' }, h('b', null, '곧 출발해요'), h('em', { class: 'kl-n' + (g.quick ? ' cd' : '') }, '방장을 기다리는 중')));
    // 빠른 랭크전: 몇 초 뒤 출발하는지
    if (g.quick) { if (g.due == null) g.due = Date.now() + (g.goIn || 0); clearInterval(cdT); const tickCd = () => { const e = R.querySelector('.cd'); if (!e || !e.isConnected) return clearInterval(cdT); const s = Math.max(0, Math.ceil((g.due - Date.now()) / 1000)); e.textContent = s ? `${s}초 뒤 출발` : '출발!'; }; cdT = setInterval(tickCd, 250); tickCd(); }
    if (panel && panel.name !== 'chat') { if (!panel.el.isConnected) panel = null; else { panel.draw(); } }
    dress();
  }
  function leave(g) { shut(); if (g.players.includes(S.me.id)) gsend(g, { action: 'leave' }); closeStage(true); }

  // ---------- 초대 알림 ----------
  let inv = null;
  function on(d) {
    if (d.type === 'game_kartinvok') return toast(`${who(d.uid)} 님에게 초대를 보냈어요!`);
    if (d.type !== 'game_kartinv' || Kart.alive() || RR.debug() || S.blocked.has(d.uid)) return; // 달리는 중에는 방해하지 않아요
    if (inv) inv.remove(); const e = inv = h('div', { class: 'kl-inv', role: 'alert' }, avatar('dm', d.uid, d.nick, 44), h('div', null, h('b', null, `${d.nick} 님의 초대`), h('i', null, `디톡 레이서 · ${optText(d.opt)} · ${d.n}/8`)), h('span', null, h('button', { type: 'button', class: 'no', onclick: () => e.remove() }, '다음에'), h('button', { type: 'button', class: 'yes', onclick: () => { e.remove(); accept(d); } }, '같이 달리기')));
    document.body.append(e); setTimeout(() => e.remove(), 25000);
  }
  async function accept(d) {
    try { await api('/api/rooms/join', { id: d.convId }); await refreshState(); } catch (ex) { return toast(ex.message); }
    for (const X of [Pop, FC, BB, Snow, Sky, RR]) try { X.close(); } catch { /* 안 열려 있었어요 */ }
    const cur = roomOf(); if (cur && cur.id !== d.id && cur.players.includes(S.me.id)) gsend(cur, { action: 'leave' });
    requestGames(d.convId); for (let i = 0; i < 30 && !G.list.has(d.id); i++) await new Promise((r) => setTimeout(r, 100));
    const g = G.list.get(d.id); if (!g || g.status !== 'lobby') return toast('이미 시작했거나 닫힌 방이에요.');
    if (!g.players.includes(S.me.id)) gsend(g, { action: 'join' }); openStage(d.id);
  }
  function back() { if (root && !D && !G.stage) stage3d(root, 'home'); } // 경기를 마치고 로비로 돌아왔어요
  function changed() { if (root) count(); if (panel && panel.name === 'new' && panel.el.isConnected) panel.draw(); } // 방 목록이 바뀌었어요
  function reset() { close(); drop(); convId = 0; if (inv) inv.remove(); }
  return { open, close, room, on, changed, back, ic, btn, art, reset, isOpen: () => !!root, watching: (id) => !!root && id === convId, debug: () => D };
})();
