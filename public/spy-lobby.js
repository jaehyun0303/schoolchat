'use strict';
/* 🕵️ 밤의 학교 로비 — 밤의 학교가 보이는 첫 화면, 걸어 다니는 대기실, 방 설정, 색 고르기, 친구 초대.
   캐릭터 그림은 spy-client.js(Spy), 방 상태는 games.js(G), 설정 목록과 대기실 지도는 spymap.js(SpyMap)를 같이 써요. */
const SpyLobby = (() => {
  const MP = window.SpyMap, L = MP.LOB, COL = Spy.COL, MAX = 10, MIN = 4;
  let root = null, convId = 0, panel = null, pend = 0, H = {}, sky = null, inv = null;
  let R = null; // 대기실 { g, el, cv, me, others, keys, joy, raf … }
  const sent = new Map(), ic = KartLobby.ic, btn = KartLobby.btn;
  const who = (id) => (id === S.me.id ? S.me.nickname : user(id).nickname);
  const saved = () => { try { return MP.cleanOpt(JSON.parse(localStorage.getItem('spy-room') || '{}')); } catch { return MP.cleanOpt({}); } };
  const keep = (o) => { try { localStorage.setItem('spy-room', JSON.stringify(o)); } catch { /* 이번만 */ } };
  const roomOf = () => { const g = G.stage && G.list.get(G.stage.id); return g && g.type === 'spy' && g.status === 'lobby' ? g : null; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 첫 화면: 달밤의 학교 ----------
  function night(cv) {
    const c = cv.getContext('2d'), t0 = performance.now(), ids = MP.COLORS.map((x) => x.id);
    const stars = Array.from({ length: 90 }, () => [Math.random(), Math.random() * 0.55, 0.5 + Math.random() * 1.3, Math.random() * 6]);
    const kids = Array.from({ length: 6 }, (_, i) => ({ x: 0.08 + i * 0.16 + Math.random() * 0.06, v: (i % 2 ? 1 : -1) * (0.016 + Math.random() * 0.014), c: ids[i], rest: Math.random() * 4 }));
    let W = 0, HH = 0, back = null, dpr = 1;
    const paint = () => { // 안 움직이는 배경은 한 번만 그려요
      back = document.createElement('canvas'); back.width = W; back.height = HH; const b = back.getContext('2d'), u = Math.min(W / 1500, HH / 720) * (W < HH ? 1.55 : 1), gy = HH * 0.8, cx = W / 2;
      let g = b.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, '#0B1036'); g.addColorStop(0.55, '#2A2F73'); g.addColorStop(1, '#6A5AA8'); b.fillStyle = g; b.fillRect(0, 0, W, HH);
      const mx = W * (W < HH ? 0.76 : 0.79), my = HH * (W < HH ? 0.27 : 0.3), mr = 62 * u; g = b.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 5); g.addColorStop(0, 'rgba(255,240,190,.5)'); g.addColorStop(1, 'rgba(255,240,190,0)'); b.fillStyle = g; b.fillRect(0, 0, W, gy);
      b.fillStyle = '#FFF3C9'; b.beginPath(); b.arc(mx, my, mr, 0, 7); b.fill(); b.fillStyle = 'rgba(214,190,130,.45)'; for (const [x, y, r] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.35, -0.35, 0.12]]) { b.beginPath(); b.arc(mx + x * mr, my + y * mr, r * mr, 0, 7); b.fill(); }
      // 먼 산과 마을
      b.fillStyle = '#232660'; b.beginPath(); b.moveTo(0, gy); for (let x = 0; x <= W; x += 20) b.lineTo(x, gy - (70 + Math.sin(x / W * 9) * 26 + Math.sin(x / W * 23 + 2) * 12) * u); b.lineTo(W, gy); b.fill();
      b.fillStyle = 'rgba(255,221,130,.55)'; for (let i = 0; i < 26; i++) b.fillRect(((i * 137.5) % 100) / 100 * W, gy - (12 + (i * 31) % 34) * u, 4 * u, 4 * u);
      // 학교
      const bw = 620 * u, bh = 230 * u, bx = cx - bw / 2, by = gy - bh, wall = (x, y, w, hh) => { const q = b.createLinearGradient(0, y, 0, y + hh); q.addColorStop(0, '#4B4F8C'); q.addColorStop(1, '#363A70'); b.fillStyle = q; b.fillRect(x, y, w, hh); }, roof = (x, y, w, hh) => { b.fillStyle = '#7A3550'; b.fillRect(x - 10 * u, y - hh, w + 20 * u, hh); b.fillStyle = 'rgba(255,255,255,.14)'; b.fillRect(x - 10 * u, y - hh, w + 20 * u, 3 * u); };
      wall(bx, by, bw, bh); roof(bx, by, bw, 15 * u); const tw = 150 * u, th = 330 * u, tx = cx - tw / 2, ty = gy - th; wall(tx, ty, tw, th); b.fillStyle = '#7A3550'; b.beginPath(); b.moveTo(tx - 14 * u, ty); b.lineTo(cx, ty - 74 * u); b.lineTo(tx + tw + 14 * u, ty); b.fill(); b.fillStyle = 'rgba(255,255,255,.12)'; b.beginPath(); b.moveTo(cx, ty - 74 * u); b.lineTo(tx + tw + 14 * u, ty); b.lineTo(cx + 8 * u, ty); b.fill();
      b.fillStyle = 'rgba(10,12,40,.28)'; b.fillRect(tx - 10 * u, by, 10 * u, bh); b.fillRect(tx + tw, by, 10 * u, bh);
      b.fillStyle = '#F6EBC8'; b.beginPath(); b.arc(cx, ty + 48 * u, 30 * u, 0, 7); b.fill(); b.strokeStyle = '#2A2C55'; b.lineWidth = 5 * u; b.stroke(); b.lineWidth = 4 * u; b.lineCap = 'round'; b.beginPath(); b.moveTo(cx, ty + 48 * u); b.lineTo(cx, ty + 30 * u); b.moveTo(cx, ty + 48 * u); b.lineTo(cx - 9 * u, ty + 34 * u); b.stroke();
      win.length = 0; for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) { const x = bx + (22 + k * 59) * u, y = by + (22 + r * 68) * u; if (x + 40 * u > tx - 4 * u && x < tx + tw + 4 * u) continue; win.push([x, y, 40 * u, 42 * u, (k * 7 + r * 5) % 4 === 0, k * 3 + r * 11]); } for (const k of [0, 1]) win.push([cx - 48 * u + k * 56 * u, ty + 104 * u, 40 * u, 48 * u, k === 0, 40 + k]);
      for (const [x, y, w, hh] of win) { b.fillStyle = '#1C1F4A'; b.fillRect(x, y, w, hh); b.strokeStyle = '#8086BE'; b.lineWidth = 3 * u; b.strokeRect(x, y, w, hh); }
      b.fillStyle = '#20224E'; b.beginPath(); b.roundRect(cx - 44 * u, gy - 92 * u, 88 * u, 92 * u, [44 * u, 44 * u, 0, 0]); b.fill(); g = b.createRadialGradient(cx, gy - 40 * u, 4 * u, cx, gy - 40 * u, 80 * u); g.addColorStop(0, 'rgba(255,205,110,.9)'); g.addColorStop(1, 'rgba(255,205,110,0)'); b.fillStyle = g; b.beginPath(); b.roundRect(cx - 38 * u, gy - 86 * u, 76 * u, 86 * u, [38 * u, 38 * u, 0, 0]); b.fill(); b.fillStyle = '#20224E'; b.fillRect(cx - 2 * u, gy - 86 * u, 4 * u, 86 * u);
      // 나무와 운동장
      const tree = (x, k) => { b.fillStyle = '#2B1F3D'; b.fillRect(x - 7 * u * k, gy - 74 * u * k, 14 * u * k, 78 * u * k); for (const [a, y, r, q] of [[0, -120, 54, '#1D3A4E'], [-34, -92, 40, '#1A3346'], [34, -92, 40, '#1A3346'], [-10, -132, 32, '#28506A']]) { b.fillStyle = q; b.beginPath(); b.arc(x + a * u * k, gy + y * u * k, r * u * k, 0, 7); b.fill(); } }; tree(bx - 76 * u, 1.25); tree(bx + bw + 82 * u, 1.35); tree(bx - 230 * u, 0.9); tree(bx + bw + 236 * u, 1);
      g = b.createLinearGradient(0, gy, 0, HH); g.addColorStop(0, '#3C4A78'); g.addColorStop(1, '#1B2148'); b.fillStyle = g; b.fillRect(0, gy, W, HH - gy); b.fillStyle = 'rgba(255,214,130,.2)'; b.beginPath(); b.moveTo(cx - 40 * u, gy); b.lineTo(cx + 40 * u, gy); b.lineTo(cx + 190 * u, HH); b.lineTo(cx - 190 * u, HH); b.fill();
      b.fillStyle = 'rgba(255,255,255,.1)'; b.fillRect(0, gy, W, 2 * u); K = { u, gy, cx, tx, tw };
    };
    const win = []; let K = null, raf = 0, last = 0;
    const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = cv.width = Math.max(1, Math.round(cv.clientWidth * dpr)); HH = cv.height = Math.max(1, Math.round(cv.clientHeight * dpr)); paint(); };
    const frame = (now) => {
      raf = requestAnimationFrame(frame); if (document.hidden || G.stage || now - last < 30) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; const t = calm ? 3 : (now - t0) / 1000, u = K.u;
      c.drawImage(back, 0, 0); for (const [x, y, r, p] of stars) { c.globalAlpha = 0.45 + Math.sin(t * 1.6 + p) * 0.35; c.fillStyle = '#fff'; c.beginPath(); c.arc(x * W, y * HH, r * dpr * 0.8, 0, 7); c.fill(); } c.globalAlpha = 1;
      for (const [x, y, w, hh, on, s] of win) { const f = Math.sin(t * 0.7 + s * 2.1); if (!(on ? f > -0.86 || Math.sin(t * 31 + s) > 0.3 : f > 0.955)) continue; c.fillStyle = on ? '#FFD982' : '#A9E8FF'; c.fillRect(x + 2, y + 2, w - 4, hh - 4); c.fillStyle = 'rgba(40,36,80,.8)'; c.fillRect(x + w / 2 - u, y, 2 * u, hh); c.fillRect(x, y + hh / 2 - u, w, 2 * u);
        const q = (t * 0.09 + s * 0.37) % 2; if (on && q < 1) { c.save(); c.beginPath(); c.rect(x + 2, y + 2, w - 4, hh - 4); c.clip(); c.fillStyle = 'rgba(28,24,62,.85)'; const X = x - 16 * u + q * (w + 32 * u), Y = y + hh * 0.72; c.beginPath(); c.arc(X, Y, 13 * u, 0, 7); c.fill(); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(X + d * 5 * u, Y - 10 * u); c.lineTo(X + d * 10 * u, Y - 20 * u); c.lineTo(X + d * 11 * u, Y - 6 * u); c.fill(); } c.restore(); } } // 창문에 지나가는 그림자
      for (const k of kids) { if (!calm) { k.rest -= dt; if (k.rest < -5) k.rest = 1 + Math.random() * 3; if (k.rest < 0) { k.x += k.v * dt; if (k.x < 0.04 || k.x > 0.96) { k.v *= -1; k.x = Math.max(0.04, Math.min(0.96, k.x)); } } } } [...kids].forEach((k, i) => Spy.drawMascot(c, k.x * W, K.gy + (22 + (i % 3) * 17) * u, 62 * u, k.c, { face: k.v > 0 ? 1 : -1, walk: !calm && k.rest < 0, t: t + i }));
      for (let i = 0; i < 4; i++) { const x = ((t * (6 + i * 3) * dpr + i * W * 0.31) % (W * 1.5)) - W * 0.25, y = K.gy + (30 + i * 20) * u, r = (260 + i * 60) * u, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(190,200,255,.1)'); g.addColorStop(1, 'rgba(190,200,255,0)'); c.fillStyle = g; c.save(); c.translate(0, y); c.scale(1, 0.3); c.translate(0, -y); c.fillRect(x - r, y - r, r * 2, r * 2); c.restore(); }
    };
    size(); const ro = new ResizeObserver(size); ro.observe(cv); raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }
  async function open() {
    if (root) return; const cv = h('canvas', { class: 'kl-cv', 'aria-hidden': 'true' }); root = h('div', { class: 'kl nl' }, cv); el.app.append(root); home(); sky = night(cv);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (panel) shut(); else close(); } });
    try { convId = (await api('/api/spy/lobby', {})).id; await refreshState(); } catch (ex) { toast(ex.message); return; }
    if (!root) return; requestGames(convId); if (!S.msgs.has(convId)) await loadMessages(convId); markRead(convId); if (root) changed(); if (panel) panel.draw();
  }
  function close() { if (!root) return; shut(); sky(); clearInterval(H.t); root.remove(); root = null; H = {}; }
  function home() {
    const bar = (i, l, f) => btn('kl-bt', i, l, f, 24);
    H = { rooms: h('div', { class: 'nl-rooms' }), chat: h('button', { type: 'button', class: 'kl-chat', onclick: () => pane('chat') }) };
    root.append(h('div', { class: 'kl-shade' }),
      h('div', { class: 'nl-logo' }, h('b', null, '밤의 학교'), h('span', null, '우리 중에 임포스터가 숨어 있어요')),
      h('div', { class: 'kl-tr' }, h('button', { type: 'button', class: 'kl-sq', 'aria-label': '로비 닫기', title: '닫기', onclick: close }, ic('close', 20))),
      H.rooms, h('div', { class: 'kl-bl' }, H.chat),
      h('div', { class: 'kl-foot' }, h('nav', { class: 'kl-bar' }, bar('friends', '친구 초대', () => pane('friends')), bar('flag', '게임 방법', () => pane('how')), bar('chat', '채팅', () => pane('chat'))),
        h('button', { type: 'button', class: 'kl-go', onclick: () => make() }, h('b', null, '방 만들기'))));
    H.t = setInterval(chatLine, 500); changed(); chatLine();
  }
  const openRooms = () => (convId ? gamesOf(convId).filter((g) => g.type === 'spy' && g.status !== 'done') : []);
  function changed() {
    if (panel && panel.name === 'friends' && panel.el.isConnected) panel.draw(); if (!H.rooms) return; const l = openRooms();
    fill(H.rooms, h('h4', null, l.length ? `열린 방 ${l.length}` : '열린 방이 없어요'), !l.length && h('p', null, '방을 만들고 친구를 초대해 보세요. 4명부터 시작할 수 있어요.'),
      l.map((g) => { const me = g.players.includes(S.me.id), play = g.status === 'playing', full = g.players.length >= MAX; return h('button', { type: 'button', class: 'kl-rm', disabled: !me && (play || full), onclick: () => enter(g) }, h('span', { class: 'nl-mcs' }, g.players.slice(0, 4).map((u, i) => Spy.mascotEl((g.colors || {})[u] || MP.COLORS[i].id, 32))), h('span', null, h('b', null, `${who(g.hostId)}의 방`), h('i', null, `임포스터 ${MP.optText(MP.OPTS[0], g.opt.imps)} · 임무 ${g.opt.tasks}개`)), h('em', null, me ? '돌아가기' : play ? '게임 중' : full ? '꽉 참' : `${g.players.length}/${MAX} 참여`)); }));
  }
  function chatLine() {
    if (!H.chat) return; const list = S.msgs.get(convId) || [], last = list[list.length - 1], key = last ? last.id + ':' + (last.deleted ? 1 : 0) : '-'; if (H.lastMsg === key) return; H.lastMsg = key;
    const say = list.filter((m) => !m.sys && !m.deleted && m.text).slice(-2); fill(H.chat, ic('chat', 20), h('div', null, say.length ? say.map((m) => h('p', null, h('b', null, who(m.userId)), m.text)) : h('p', { class: 'dim' }, '같이 할 친구를 찾아보세요')));
    if (panel && panel.name === 'chat') panel.draw();
  }
  function make() { if (!convId) return toast('로비에 들어가는 중이에요. 잠깐만요!'); wsSend({ type: 'game', convId, action: 'create', kind: 'spy', opt: saved() }); }
  function enter(g) { shut(); if (!g.players.includes(S.me.id)) gsend(g, { action: 'join' }); openStage(g.id); }

  // ---------- 옆으로 열리는 창 ----------
  function shut() { if (panel) panel.el.remove(); panel = null; if (R) R.cv.focus({ preventScroll: true }); }
  function pane(name) {
    const host = R ? R.el : root; if (!host) return; if (panel && panel.name === name && panel.el.isConnected) return shut(); shut();
    const body = h('div', { class: 'kl-pb' }), T = { friends: '친구 초대', chat: '채팅', opt: '방 설정', color: '내 색 고르기', how: '게임 방법' }[name];
    const e = h('div', { class: 'kl-pane k-' + name, role: 'dialog', 'aria-label': T }, h('div', { class: 'kl-ph' }, h('b', null, T), h('button', { type: 'button', class: 'kl-sq', 'aria-label': '닫기', onclick: shut }, ic('close', 18))), body), back = h('div', { class: 'kl-back', onpointerdown: (ev) => { if (ev.target === back) shut(); } }, e);
    const draw = () => { const y = body.scrollTop, f = document.activeElement && body.contains(document.activeElement) && document.activeElement.dataset.f; PANE[name](body); body.scrollTop = y; if (f) { const b = body.querySelector(`[data-f="${f}"]`); if (b) b.focus({ preventScroll: true }); } }; panel = { name, el: back, draw }; host.append(back); draw(); if (R) R.keys.clear();
  }
  const PRESETS = [['기본', '원래 규칙', {}], ['처음이에요', '넓은 시야, 적은 임무', { crewV: 1.25, tasks: 3, killCd: 30, discuss: 30, vote: 90, meetings: 2 }], ['빠른 한 판', '금방 끝나요', { speed: 1.25, tasks: 3, killCd: 16, discuss: 5, vote: 30, btnCd: 5 }], ['캄캄한 밤', '고수용', { crewV: 0.5, tasks: 6, killCd: 20, bar: 1, anon: true, reveal: false }]];
  const PANE = {
    opt: (b) => {
      const g = roomOf(); if (!g) return shut(); const host = g.hostId === S.me.id, o = g.opt, n = g.players.length, set = (p) => { if (!host) return; const x = MP.cleanOpt(p, g.opt); g.opt = x; keep(x); gsend(g, { action: 'opt', opt: p }); panel.draw(); side(g); };
      const same = (p) => { const x = MP.cleanOpt(p); return MP.OPTS.every((q) => x[q.k] === o[q.k]); }, out = []; let grp = '';
      for (const q of MP.OPTS) {
        if (q.g !== grp) { grp = q.g; out.push(h('h4', null, grp)); } const v = o[q.k], chip = (val, t) => h('button', { type: 'button', 'data-f': q.k + val, class: v === val ? 'on' : '', disabled: !host, 'aria-pressed': String(v === val), onclick: () => set({ [q.k]: val }) }, t);
        const step = (d) => h('button', { type: 'button', 'data-f': q.k + d, 'aria-label': q.n + (d > 0 ? ' 늘리기' : ' 줄이기'), disabled: !host || (d > 0 ? v >= q.max : v <= q.min), onclick: () => set({ [q.k]: Math.round((v + d * q.step) * 100) / 100 }) }, d > 0 ? '+' : '−');
        out.push(h('div', { class: 'nl-op' + (v !== q.d ? ' ch' : '') }, h('span', null, q.n), q.t === 'n' ? h('div', { class: 'nl-st' }, step(-1), h('b', null, MP.optText(q, v)), step(1)) : h('div', { class: 'nl-sg' }, q.t === 'b' ? [chip(true, '켜기'), chip(false, '끄기')] : q.v.map((t, i) => chip(i, t)))));
        if (q.k === 'imps') { const real = MP.impCount(Math.max(MIN, n), o), low = v > real; out.push(h('p', { class: 'kl-dim' + (low ? ' warn' : '') }, low ? `임포스터 ${v}명은 ${v === 3 ? 9 : 7}명부터 할 수 있어요. 지금 시작하면 ${real}명이에요.` : `지금 인원으로 시작하면 ${real}명이에요.`)); }
      }
      fill(b, h('p', { class: 'kl-dim' }, host ? '바꾸면 모두에게 바로 보여요. 다음에 방을 만들 때도 그대로예요.' : '방 설정은 방장만 바꿀 수 있어요.'), host && h('div', { class: 'kl-seg' }, PRESETS.map(([t, d, p]) => h('button', { type: 'button', 'data-f': 'p' + t, class: same(p) ? 'on' : '', onclick: () => set({ ...MP.cleanOpt({}), ...p }) }, h('b', null, t), h('i', null, d)))), out);
    },
    color: (b) => { const g = roomOf(); if (!g) return shut(); const c = g.colors || {}; fill(b, h('p', { class: 'kl-dim' }, '게임에서도 이 색으로 나와요.'), h('div', { class: 'nl-cols' }, MP.COLORS.map((q) => { const u = Object.keys(c).find((k) => c[k] === q.id), mine = Number(u) === S.me.id; return h('button', { type: 'button', 'data-f': q.id, class: mine ? 'on' : '', disabled: !!u && !mine, 'aria-label': q.name, onclick: () => { gsend(g, { action: 'color', c: q.id }); } }, Spy.mascotEl(q.id, 58), h('i', null, mine ? '내 색' : u ? who(Number(u)) : q.name)); }))); },
    how: (b) => fill(b, [['🧑‍🎓', '크루원', '학교 곳곳의 임무를 모두 끝내거나, 회의에서 임포스터를 찾아 쫓아내면 이겨요. 노란 점선을 따라가면 임무가 나와요.'], ['🔪', '임포스터', '크루원인 척하다가 몰래 처치해요. 환기구로 숨고, 정전과 보일러 과열로 방해해요. 크루원만큼 남으면 이겨요.'], ['📢', '신고와 비상벨', '쓰러진 친구를 발견하면 신고해요. 수상한 친구가 있으면 급식실 비상벨로 회의를 열 수 있어요.'], ['🗳️', '회의', '누가 수상한지 이야기하고 투표해요. 살아 있는 동안에는 회의 때만 말할 수 있어요!'], ['👻', '유령', '당해도 끝이 아니에요. 유령이 되어 벽을 지나다니며 임무를 계속할 수 있어요.'], ['⚙️', '방 설정', '방장은 임포스터 수, 시야, 임무 수, 투표 시간 등을 바꿀 수 있어요.']].map(([i, t, d]) => h('div', { class: 'nl-how' }, h('span', null, i), h('div', null, h('b', null, t), h('p', null, d))))),
    friends: (b) => {
      const g = roomOf(), us = [...S.users.values()].filter((u) => u.id !== S.me.id && !S.blocked.has(u.id)).sort((x, y) => y.online - x.online || x.nickname.localeCompare(y.nickname, 'ko')), c = S.convs.get(g ? g.convId : convId), on = us.some((u) => u.online);
      fill(b, h('p', { class: 'kl-dim' }, on ? '초대하면 친구가 디톡 어디에 있든 바로 보여요. 방이 없으면 새로 만들어요.' : '지금 접속한 친구가 없어요. 링크를 보내 불러 보세요.'), c && c.code && h('button', { type: 'button', class: 'kl-link', onclick: () => shareInvite(c) }, ic('link', 20), h('span', null, '초대 링크 보내기 (카톡 등)')),
        h('div', { class: 'kl-fr' }, us.slice(0, 200).map((u) => { const w = Date.now() - (sent.get(u.id) || 0) < 8000, inn = g && g.players.includes(u.id); return h('div', { class: u.online ? '' : 'off' }, avatar('dm', u.id, u.nickname, 40, u.online), h('span', null, h('b', null, u.nickname), h('i', null, u.online ? '접속 중' : '쉬는 중')), inn ? h('em', null, '방에 있어요') : h('button', { type: 'button', disabled: !u.online || w, onclick: () => invite(u.id) }, w ? '보냈어요' : '초대')); })));
    },
    chat: (b) => {
      const g = roomOf(), id = g ? g.convId : convId, old = b.querySelector('input'), list = (S.msgs.get(id) || []).filter((m) => !m.deleted && (m.text || m.sticker || m.image || m.file)).slice(-40);
      const box = h('div', { class: 'kl-log' }, list.map((m) => (m.sys ? h('p', { class: 'sys' }, m.text) : h('p', { class: m.userId === S.me.id ? 'me' : '' }, h('b', null, who(m.userId)), m.text || (m.sticker ? '(스티커)' : '(파일)')))));
      const inp = old || h('input', { type: 'text', maxlength: 200, placeholder: '메시지 쓰기', 'aria-label': '메시지' }), go = () => { const t = inp.value.trim(); if (!t) return; wsSend({ type: 'send', convId: id, text: t }); inp.value = ''; inp.focus(); };
      if (old) b.querySelector('.kl-log').replaceWith(box); else { inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); if (e.key === 'Escape') shut(); }; fill(b, box, h('div', { class: 'kl-say' }, inp, h('button', { type: 'button', onclick: go }, '보내기'))); }
      box.scrollTop = box.scrollHeight;
    }
  };
  function invite(uid) {
    const g = roomOf(); sent.set(uid, Date.now()); setTimeout(() => { if (panel && panel.name === 'friends') panel.draw(); }, 8100);
    if (g && g.players.includes(S.me.id)) gsend(g, { action: 'invite', uid }); else { pend = uid; make(); } if (panel) panel.draw();
  }

  // ---------- 대기실 ----------
  let ROOM = null; const RT = 64;
  function classroom() { // 교실 그림은 한 번만 그려요
    if (ROOM) return ROOM; const T = RT, cv = ROOM = document.createElement('canvas'); cv.width = (L.W + 2) * T; cv.height = (L.H + 3) * T; const c = cv.getContext('2d'); c.translate(T, T * 2.2);
    const box = (x, y, w, hh, r, q) => { c.fillStyle = q; c.beginPath(); c.roundRect(x * T, y * T, w * T, hh * T, r * T); c.fill(); }, glow = (x, y, r, q, a) => { const g = c.createRadialGradient(x * T, y * T, 0, x * T, y * T, r * T); g.addColorStop(0, `rgba(${q},${a})`); g.addColorStop(1, `rgba(${q},0)`); c.fillStyle = g; c.fillRect((x - r) * T, (y - r) * T, r * 2 * T, r * 2 * T); }, txt = (t, x, y, s, q, f = '"Nanum Pen Script",Pretendard,"Noto Sans KR",sans-serif') => { c.font = `800 ${s * T}px ${f}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = q; c.fillText(t, x * T, y * T); }, EM = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    box(-0.45, -2, L.W + 0.9, L.H + 2.4, 0.25, '#15183A'); for (let y = 0; y < L.H * 2; y++) for (let x = -1; x < L.W; x += 2) { const X = Math.max(0, x + (y % 2)), w = Math.min(L.W, x + (y % 2) + 2) - X; if (w <= 0) continue; const k = (x * 7 + y * 13) % 5; box(X, y / 2, w, 0.5, 0, ['#B98A5A', '#B18352', '#C09262', '#AD7F4F', '#B78857'][(k + 5) % 5]); box(X, y / 2 + 0.47, w, 0.03, 0, 'rgba(60,34,14,.35)'); box(X, y / 2, 0.03, 0.5, 0, 'rgba(60,34,14,.3)'); }
    // 뒷벽
    const g = c.createLinearGradient(0, -1.8 * T, 0, 0.3 * T); g.addColorStop(0, '#8E9AD0'); g.addColorStop(1, '#6B76B4'); c.fillStyle = g; c.fillRect(0, -1.8 * T, L.W * T, 2.1 * T); box(0, 0.12, L.W, 0.2, 0, '#4A4F87'); box(0, -1.8, L.W, 0.12, 0, '#B9C2EE');
    box(5.6, -1.5, 6.8, 1.45, 0.08, '#C79A62'); box(5.72, -1.38, 6.56, 1.2, 0.04, '#2F5D4B'); txt('밤의 학교 대기실', 9, -0.92, 0.5, 'rgba(255,255,255,.92)'); txt('다 모이면 시작해요!', 9, -0.46, 0.32, 'rgba(255,236,150,.9)'); box(5.9, -0.12, 6.2, 0.1, 0.03, '#9C7443');
    for (const x of [2.7, 4.05, 12.75, 14.1]) { box(x, -1.45, 1.15, 1.15, 0.05, '#EEF1FB'); const q = c.createLinearGradient(0, -1.4 * T, 0, -0.35 * T); q.addColorStop(0, '#1B2A66'); q.addColorStop(1, '#5673BF'); c.fillStyle = q; c.fillRect((x + 0.07) * T, -1.38 * T, 1.01 * T, 1.01 * T); c.fillStyle = '#EEF1FB'; c.fillRect((x + 0.55) * T, -1.4 * T, 0.05 * T, 1.05 * T); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(130,160,255,.12)'; c.beginPath(); c.moveTo(x * T, 0.3 * T); c.lineTo((x + 1.15) * T, 0.3 * T); c.lineTo((x + 2) * T, 3.6 * T); c.lineTo((x + 0.85) * T, 3.6 * T); c.fill(); c.restore(); } box(14.75, -1.2, 0.28, 0.28, 0.14, '#FFF3C9');
    // 옷장(색 고르기)과 문
    for (let i = 0; i < 3; i++) { box(0.35 + i * 0.66, -1.35, 0.62, 2, 0.06, ['#E5727A', '#5B9BE6', '#58B37A'][i]); box(0.41 + i * 0.66, -1.28, 0.5, 1.84, 0.04, 'rgba(255,255,255,.12)'); for (let q = 0; q < 3; q++) box(0.5 + i * 0.66, -1.12 + q * 0.12, 0.32, 0.05, 0.02, 'rgba(0,0,0,.3)'); box(0.84 + i * 0.66, -0.4, 0.06, 0.24, 0.03, '#F6F7FF'); }
    box(15.75, -1.4, 1.5, 1.72, 0.05, '#6E4A2E'); box(15.85, -1.3, 1.3, 1.62, 0.04, '#A97443'); box(16.1, -1.12, 0.8, 0.6, 0.04, '#BFE3FF'); box(16.95, -0.35, 0.1, 0.18, 0.05, '#FFE08A');
    // 깔개, 책상
    box(6.2, 8.5, 5.6, 1.75, 0.8, 'rgba(76,66,150,.75)'); c.strokeStyle = 'rgba(190,180,255,.8)'; c.lineWidth = 0.06 * T; c.beginPath(); c.roundRect(6.4 * T, 8.7 * T, 5.2 * T, 1.35 * T, 0.6 * T); c.stroke(); txt('🌙', 9, 9.4, 0.7, '#fff', EM);
    for (const { r, k } of L.FURN) { const [x, y, X, Y] = r, w = X - x, hh = Y - y; box(x + 0.08, y + 0.2, w, hh, 0.12, 'rgba(30,14,10,.35)');
      if (k === 'desk') { for (const a of [0.12, w - 0.72]) { box(x + a, y + hh - 0.05, 0.6, 0.42, 0.1, '#5F88C8'); box(x + a, y + hh + 0.22, 0.6, 0.14, 0.06, '#446BA8'); } box(x, y + 0.12, w, hh, 0.08, '#8A5F36'); box(x, y, w, hh - 0.05, 0.08, '#E2BB86'); box(x + 0.06, y + 0.05, w - 0.12, 0.08, 0.04, 'rgba(255,255,255,.4)'); const n = Math.round(x * 3 + y * 7) % 4; box(x + 0.25, y + 0.24, 0.55, 0.4, 0.03, ['#F06A74', '#6FB1F2', '#F7CF52', '#7BD19A'][n]); box(x + 0.52, y + 0.24, 0.02, 0.4, 0, 'rgba(0,0,0,.25)'); box(x + 1.3, y + 0.3, 0.6, 0.08, 0.04, ['#F7CF52', '#F06A74', '#7BD19A', '#6FB1F2'][n]); }
      else { box(x, y + 0.18, w, hh, 0.1, '#5E3E22'); box(x, y, w, hh - 0.1, 0.1, '#A5713F'); box(x + 0.08, y + 0.05, w - 0.16, 0.08, 0.04, 'rgba(255,255,255,.3)'); box(x + 0.4, y + 0.2, 0.7, 0.5, 0.03, '#F4F0E2'); box(x + 0.47, y + 0.15, 0.7, 0.5, 0.03, '#FFFDF5'); box(x + 3.2, y + 0.05, 0.34, 0.5, 0.05, '#58B37A'); glow(x + 2, y + 0.3, 1.8, '120,235,255', 0.55); box(x + 1.45, y + 0.02, 1.1, 0.66, 0.06, '#20254A'); box(x + 1.52, y + 0.08, 0.96, 0.52, 0.03, '#7DEBFF'); txt('⚙️', x + 2, y + 0.35, 0.36, '#fff', EM); box(x + 1.38, y + 0.68, 1.24, 0.24, 0.06, '#C9D2EE'); } }
    glow(9, 5, 9, '255,220,150', 0.16); c.strokeStyle = '#8E97C4'; c.lineWidth = 0.1 * T; c.strokeRect(-0.02 * T, -1.82 * T, (L.W + 0.04) * T, (L.H + 1.84) * T); return cv;
  }
  function room(g, body) {
    const inn = g.players.includes(S.me.id), host = g.hostId === S.me.id;
    if (pend && inn) { const u = pend; pend = 0; gsend(g, { action: 'invite', uid: u }); }
    if (!R || !R.el.isConnected || R.id !== g.id) build(g, body); R.g = g;
    for (const u of g.players) if (u !== S.me.id && !R.others.has(u)) { const p = (g.pos || {})[u] || L.spawn(g.players.indexOf(u)); R.others.set(u, { x: p[0], y: p[1], tx: p[0], ty: p[1], face: 1, pop: 0 }); } for (const u of [...R.others.keys()]) if (!g.players.includes(u)) R.others.delete(u);
    if (inn && !R.me) { const p = (g.pos || {})[S.me.id] || L.spawn(g.players.indexOf(S.me.id)); R.me = { x: p[0], y: p[1], face: 1, pop: 0 }; } if (!inn) R.me = null;
    fill(R.h.head, h('button', { type: 'button', class: 'kl-sq big', 'aria-label': '방에서 나가기', onclick: () => leave(g) }, ic('back', 22)), h('div', { class: 'kl-rt' }, h('b', null, `${who(g.hostId)}의 방`), h('i', null, '밤의 학교 대기실')), h('span', { class: 'kl-cnt' }, `${g.players.length}/${MAX}`)); side(g);
    const bar = (i, l, f) => btn('kl-bt', i, l, f, 24), need = MIN - g.players.length;
    fill(R.h.foot, h('nav', { class: 'kl-bar' }, inn && bar('friends', '초대', () => pane('friends')), inn && bar('paint', '내 색', () => pane('color')), bar('gear', '방 설정', () => pane('opt')), bar('chat', '채팅', () => pane('chat'))),
      !inn ? h('button', { type: 'button', class: 'kl-go', disabled: g.players.length >= MAX, onclick: () => gsend(g, { action: 'join' }) }, h('b', null, g.players.length >= MAX ? '자리 없음' : '참여하기'))
        : host ? h('button', { type: 'button', class: 'kl-go', disabled: need > 0, onclick: () => gsend(g, { action: 'start' }) }, h('b', null, '게임 시작'), h('em', { class: 'kl-n', hidden: need <= 0 }, `${need}명 더 필요해요`)) : h('div', { class: 'kl-go wait' }, h('b', null, need > 0 ? `${need}명 더!` : '곧 시작해요'), h('em', { class: 'kl-n' }, '방장을 기다리는 중')));
    if (panel && panel.name !== 'chat') { if (!panel.el.isConnected) panel = null; else panel.draw(); }
  }
  // 오른쪽 위: 지금 방 설정. 기본값과 다른 건 노랗게
  function side(g) {
    if (!R) return; const o = g.opt, Q = Object.fromEntries(MP.OPTS.map((q) => [q.k, q])), row = (k, n) => h('p', { class: o[k] !== Q[k].d ? 'ch' : '' }, h('span', null, n || Q[k].n), h('b', null, MP.optText(Q[k], o[k])));
    const main = ['imps', 'crewV', 'impV', 'tasks', 'killCd', 'vote'], more = MP.OPTS.filter((q) => !main.includes(q.k) && o[q.k] !== q.d);
    fill(R.h.side, h('button', { type: 'button', onclick: () => pane('opt') }, h('h4', null, '방 설정', h('em', null, g.hostId === S.me.id ? '바꾸기' : '보기')), row('imps'), row('crewV'), row('impV'), row('tasks', '임무 수'), row('killCd'), row('vote'), more.map((q) => row(q.k))));
  }
  function build(g, body) {
    end(); shut(); const cv = h('canvas', { class: 'nl-cv', tabindex: 0, 'aria-label': '대기실. 방향키로 걸어 다녀요' }), q = { head: h('div', { class: 'kl-rh' }), side: h('div', { class: 'nl-side' }), foot: h('div', { class: 'kl-foot' }), act: h('button', { type: 'button', class: 'nl-act', hidden: true, onclick: () => use() }) };
    const e = h('div', { class: 'kl-room nl nl-room' }, cv, q.head, q.side, q.act, q.foot); fill(body, e); R = { id: g.id, g, el: e, cv, h: q, me: null, others: new Map(), keys: new Set(), joy: null, last: performance.now(), t: 0, sendT: 0, at: null }; const r = R; if (!S.msgs.has(g.convId)) loadMessages(g.convId).then(() => panel && panel.name === 'chat' && panel.draw());
    const K = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' }, typing = (ev) => /INPUT|TEXTAREA/.test(ev.target && ev.target.tagName);
    const size = () => { const d = r.dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(1, Math.round(cv.clientWidth * d)); cv.height = Math.max(1, Math.round(cv.clientHeight * d)); }; size(); r.ro = new ResizeObserver(size); r.ro.observe(cv);
    r.kd = (ev) => { if (typing(ev)) return; if (ev.code === 'Escape') { if (panel) shut(); return; } if (panel) return; if (K[ev.code]) { r.keys.add(K[ev.code]); ev.preventDefault(); } else if (ev.code === 'KeyE' && !ev.repeat) use(); }; r.ku = (ev) => { if (K[ev.code]) r.keys.delete(K[ev.code]); }; r.off = () => { r.keys.clear(); r.joy = null; };
    addEventListener('keydown', r.kd); addEventListener('keyup', r.ku); addEventListener('blur', r.off);
    cv.addEventListener('pointerdown', (ev) => { if (r.joy) return; try { cv.setPointerCapture(ev.pointerId); } catch { /* 이미 뗐어요 */ } r.joy = { id: ev.pointerId, x0: ev.offsetX, y0: ev.offsetY, x: ev.offsetX, y: ev.offsetY, far: 0 }; cv.focus({ preventScroll: true }); });
    cv.addEventListener('pointermove', (ev) => { const j = r.joy; if (!j || j.id !== ev.pointerId) return; j.x = ev.offsetX; j.y = ev.offsetY; const dx = j.x - j.x0, dy = j.y - j.y0, l = Math.hypot(dx, dy); j.far = Math.max(j.far, l); if (l > 60) { j.x0 = j.x - dx / l * 60; j.y0 = j.y - dy / l * 60; } });
    const up = (ev) => { const j = r.joy; if (!j || j.id !== ev.pointerId) return; r.joy = null; if (ev.type === 'pointerup' && j.far < 8 && r.view) { const x = (j.x * r.dpr - r.view.x) / r.view.T, y = (j.y * r.dpr - r.view.y) / r.view.T; if (Math.hypot(x - 9, y - 1.6) < 1.1) pane('opt'); else if (r.me && x > 0.2 && x < 2.5 && y > -1.5 && y < 0.8) pane('color'); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.focus({ preventScroll: true });
    const loop = (now) => { if (R !== r) return; if (!r.el.isConnected) return end(); r.raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - r.last) / 1000); r.last = now; r.t += dt; step(r, dt); if (!document.hidden) draw(r); }; r.raf = requestAnimationFrame(loop);
  }
  function end() { if (!R) return; const r = R; R = null; cancelAnimationFrame(r.raf); r.ro.disconnect(); removeEventListener('keydown', r.kd); removeEventListener('keyup', r.ku); removeEventListener('blur', r.off); if (panel && !panel.el.isConnected) panel = null; }
  const spot = (r) => (!r.me ? null : Math.hypot(r.me.x - L.PC.x, r.me.y - L.PC.y) < 1.5 ? 'opt' : Math.hypot(r.me.x - L.LOCK.x, r.me.y - L.LOCK.y) < 1.4 ? 'color' : null);
  function use() { const s = R && spot(R); if (s) pane(s); }
  function step(r, dt) {
    const m = r.me; for (const o of r.others.values()) { const f = Math.min(1, dt * 11); o.walk = Math.hypot(o.tx - o.x, o.ty - o.y) > 0.05; o.x += (o.tx - o.x) * f; o.y += (o.ty - o.y) * f; o.pop = Math.min(1, o.pop + dt * 4); }
    if (!m) return; m.pop = Math.min(1, m.pop + dt * 4); m.walk = false; let x = (r.keys.has('r') ? 1 : 0) - (r.keys.has('l') ? 1 : 0), y = (r.keys.has('d') ? 1 : 0) - (r.keys.has('u') ? 1 : 0); if (r.joy) { const dx = r.joy.x - r.joy.x0, dy = r.joy.y - r.joy.y0, l = Math.hypot(dx, dy); if (l > 8) { x = dx / Math.max(l, 45); y = dy / Math.max(l, 45); } } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (l && !panel) { const v = Spy.SPEED * r.g.opt.speed * dt; [m.x, m.y] = L.move(m.x, m.y, x * v, y * v); if (x) m.face = x > 0 ? 1 : -1; m.walk = true; }
    r.sendT -= dt; if (r.sendT <= 0 && (!r.at || Math.hypot(r.at[0] - m.x, r.at[1] - m.y) > 0.02)) { r.sendT = 0.12; r.at = [m.x, m.y]; gsend(r.g, { action: 'mv', x: Math.round(m.x * 100) / 100, y: Math.round(m.y * 100) / 100 }); }
    const s = panel ? null : spot(r); if (s !== r.spot) { r.spot = s; r.h.act.hidden = !s; if (s) fill(r.h.act, s === 'opt' ? '⚙️ 방 설정 열기' : '🎨 색 고르기', matchMedia('(pointer: fine)').matches && h('kbd', null, 'E')); }
  }
  function draw(r) {
    const { cv } = r, c = cv.getContext('2d'), W = cv.width, HH = cv.height, d = r.dpr, img = classroom(), low = HH < 520 * d, port = W < HH, top = (port ? 210 : low ? 8 : 70) * d, bot = (port ? 170 : low ? 62 : 96) * d, rw = port || low ? 0 : 250 * d;
    // 교실이 다 보이면 가운데에, 작은 화면에서는 나를 따라가요
    const T = Math.max(port ? 38 * d : 34 * d, Math.min((W - rw - 30 * d) / (L.W + 1), (HH - top - bot) / (L.H + 2.1))), w = (L.W + 1) * T, hh = (L.H + 2.2) * T, f = r.me || { x: L.W / 2, y: L.H / 2 }; let x = (W - rw - w) / 2 + T * 0.5, y = top + Math.max(0, HH - top - bot - hh) / 2 + T * 1.9;
    if (w > W - rw) x = Math.min(T * 0.6, Math.max(W - (L.W + 0.6) * T, W / 2 - f.x * T)); if (hh > HH - top - bot) y = Math.min(top + T * 1.9, Math.max(HH - bot - (L.H + 0.3) * T, (top + HH - bot) / 2 - f.y * T)); r.view = { x, y, T };
    const g = c.createLinearGradient(0, 0, 0, HH); g.addColorStop(0, '#141842'); g.addColorStop(1, '#2A2A63'); c.fillStyle = g; c.fillRect(0, 0, W, HH); c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.globalAlpha = 0.2 + Math.abs(Math.sin(r.t * 0.8 + i)) * 0.4; c.fillRect(((i * 97.3) % 100) / 100 * W, ((i * 61.7) % 100) / 100 * HH, 2 * d, 2 * d); } c.globalAlpha = 1;
    c.imageSmoothingQuality = 'high'; c.drawImage(img, x - T, y - T * 2.2, (L.W + 2) * T, (L.H + 3) * T);
    if (r.me) for (const [q, X, Y] of [['opt', 9, 1.05], ['color', 1.3, -1.45]]) { const b = Math.sin(r.t * 4) * T * 0.07; c.fillStyle = r.spot === q ? '#7EF2FF' : '#FDE047'; c.strokeStyle = '#1B1D2A'; c.lineWidth = T * 0.06; c.beginPath(); c.moveTo(x + X * T, y + Y * T + b); c.lineTo(x + (X - 0.2) * T, y + (Y - 0.28) * T + b); c.lineTo(x + (X + 0.2) * T, y + (Y - 0.28) * T + b); c.closePath(); c.stroke(); c.fill(); }
    const l = [...r.others].map(([id, o]) => ({ id, ...o })); if (r.me) l.push({ id: S.me.id, ...r.me }); l.sort((a, b) => a.y - b.y); const col = r.g.colors || {};
    for (const o of l) { const q = o.pop < 1 ? 1 + Math.sin(o.pop * Math.PI) * 0.25 : 1, X = x + o.x * T, Y = y + (o.y - 0.28) * T; Spy.drawMascot(c, X, Y, T * 1.12 * Math.max(0.05, o.pop) * q, col[o.id], { face: o.face, walk: o.walk, t: r.t + o.id });
      const n = (o.id === r.g.hostId ? '👑 ' : '') + (o.id === S.me.id ? '나' : who(o.id)); c.font = `800 ${Math.max(12 * d, T * 0.3)}px Pretendard,"Noto Sans KR",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.lineWidth = Math.max(3 * d, T * 0.09); c.strokeStyle = 'rgba(16,12,30,.85)'; c.lineJoin = 'round'; c.strokeText(n, X, Y - T * 0.68); c.fillStyle = o.id === S.me.id ? '#FFE27A' : '#fff'; c.fillText(n, X, Y - T * 0.68); }
    if (port) { const q = c.createLinearGradient(0, top - 14 * d, 0, top + 10 * d); q.addColorStop(0, 'rgba(20,24,66,1)'); q.addColorStop(1, 'rgba(20,24,66,0)'); c.fillStyle = q; c.fillRect(0, 0, W, top + 10 * d); } // 위쪽 설정 칸과 교실이 겹쳐 보이지 않게
    if (r.joy && r.joy.far > 8) { c.strokeStyle = '#ffffff66'; c.lineWidth = 3 * d; c.beginPath(); c.arc(r.joy.x0 * d, r.joy.y0 * d, 45 * d, 0, 7); c.stroke(); c.fillStyle = '#ffffff88'; c.beginPath(); c.arc(r.joy.x * d, r.joy.y * d, 16 * d, 0, 7); c.fill(); }
  }
  function leave(g) { shut(); if (g.players.includes(S.me.id)) gsend(g, { action: 'leave' }); closeStage(true); }

  // ---------- 서버 소식 ----------
  function on(d) {
    if (d.type === 'game_spywalk') { if (R && R.id === d.id) for (const [u, x, y] of d.p) { const o = R.others.get(u); if (o) { if (Math.abs(x - o.tx) > 0.02) o.face = x > o.tx ? 1 : -1; o.tx = x; o.ty = y; } } return; }
    if (d.type === 'game_spyinvok') return toast(`${who(d.uid)} 님에게 초대를 보냈어요!`);
    if (d.type !== 'game_spyinv' || Kart.alive() || Spy.alive() || RR.debug() || S.blocked.has(d.uid)) return; // 게임 중에는 방해하지 않아요
    if (inv) inv.remove(); const e = inv = h('div', { class: 'kl-inv nl-inv', role: 'alert' }, avatar('dm', d.uid, d.nick, 44), h('div', null, h('b', null, `${d.nick} 님의 초대`), h('i', null, `밤의 학교 · 임포스터 찾기 · ${d.n}/${MAX}`)), h('span', null, h('button', { type: 'button', class: 'no', onclick: () => e.remove() }, '다음에'), h('button', { type: 'button', class: 'yes', onclick: () => { e.remove(); accept(d); } }, '같이 하기'))); document.body.append(e); setTimeout(() => e.remove(), 25000);
  }
  async function accept(d) {
    try { await api('/api/rooms/join', { id: d.convId }); await refreshState(); } catch (ex) { return toast(ex.message); }
    for (const X of [Pop, FC, BB, Snow, Sky, RR, Tactic, KartLobby]) try { X.close(); } catch { /* 안 열려 있었어요 */ }
    const cur = G.stage && G.list.get(G.stage.id); if (cur && cur.id !== d.id && cur.status === 'lobby' && cur.players.includes(S.me.id)) gsend(cur, { action: 'leave' });
    requestGames(d.convId); for (let i = 0; i < 30 && !G.list.has(d.id); i++) await new Promise((r) => setTimeout(r, 100));
    const g = G.list.get(d.id); if (!g || g.status !== 'lobby') return toast('이미 시작했거나 닫힌 방이에요.'); if (!g.players.includes(S.me.id)) gsend(g, { action: 'join' }); openStage(d.id);
  }
  function back() { end(); if (root) changed(); }
  function reset() { close(); end(); convId = 0; if (inv) inv.remove(); }
  return { open, close, room, on, changed, back, reset, saved, isOpen: () => !!root, watching: (id) => (!!root && id === convId) || !!(R && panel && panel.name === 'chat' && R.g.convId === id), debug: () => R };
})();
