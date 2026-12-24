'use strict';
/* 디톡 미니게임 화면 — 오픈채팅방에서 방 사람들끼리 하는 체스, 오목, 끝말잇기, 도트 서바이버
   app.js의 도우미(h, fill, svg, S, user, avatar, wsSend, toast, openSheet …)를 그대로 써요. */

const GT = {
  omok: { name: '오목', icon: '⚫', desc: '먼저 다섯 개를 한 줄로 놓으면 승리', who: '2명' },
  chess: { name: '체스', icon: '♟️', desc: '친구나 AI와 한 판! 정식 규칙', who: '1~2명' },
  word: { name: '끝말잇기', icon: '🔤', desc: '두음법칙 OK, 시간 안에 못 이으면 탈락', who: '2~8명' },
  survivor: { name: '도트 서바이버', icon: '👾', desc: '몰려오는 몬스터를 5분 동안 버텨라!', who: '1~8명' },
  spy: { name: '밤의 학교', icon: '🕵️', desc: '크루원 사이에 숨은 임포스터를 찾아라!', who: '4~10명' },
  kart: { name: '디톡 레이서', icon: '🏎️', desc: '드리프트·부스터 3D 카트 레이스', who: '1~8명' }
};
const GMIN = { omok: 2, chess: 2, word: 2, survivor: 1, spy: 4, kart: 1 };
const GMAX = { omok: 2, chess: 2, word: 8, survivor: 8, spy: 10, kart: 8 };
const G = { list: new Map(), stage: null };

const gamesOf = (convId) => [...G.list.values()].filter((g) => g.convId === convId).sort((a, b) => a.id - b.id);
const gsend = (g, o) => wsSend({ type: 'game', convId: g.convId, id: g.id, ...o });
const nick = (id) => (id === S.me.id ? '나' : id === 0 ? '🤖 AI' : user(id).nickname);
const statusLabel = (g) => (g.status === 'lobby' ? `모집 중 ${g.players.length}/${GMAX[g.type]}` : g.status === 'playing' ? '진행 중' : '끝남');

function requestGames(convId) { wsSend({ type: 'game', convId, action: 'list' }); }

// ---------- 체스 AI ----------
// 생각은 이 기기의 워커(chess-ai.js)가 하고, 고른 수를 서버에 보내요. 게임 화면을 닫아도 계속 둬요
const AI_LV = [['쉬움', '이제 막 배운 친구'], ['보통', '규칙을 잘 아는 친구'], ['어려움', '세 수 앞을 봐요'], ['고수', '실수를 거의 안 해요'], ['마스터', '있는 힘껏 생각해요']];
const Ai = { w: null, busy: '' };
function aiThink(g) {
  if (g.type !== 'chess' || !g.ai || g.status !== 'playing' || !g.players.includes(S.me.id) || (g.chess.turn === 'w' ? g.white : g.black) !== 0) return;
  const key = g.id + ':' + g.chess.moves; if (Ai.busy === key) return;
  Ai.busy = key;
  if (!Ai.w) {
    Ai.w = new Worker('/chess-ai.js');
    Ai.w.onerror = () => { Ai.w = null; Ai.busy = ''; toast('AI를 불러오지 못했어요. 새로고침해 주세요.'); };
    Ai.w.onmessage = ({ data }) => {
      const now = G.list.get(data.id); if (Ai.busy === data.id + ':' + data.at) Ai.busy = ''; if (!now || !data.mv || now.status !== 'playing' || now.chess.moves !== data.at) return;
      setTimeout(() => gsend(now, { action: 'aimove', at: data.at, from: data.mv.from, to: data.mv.to, promo: data.mv.promo }), Math.max(0, 650 - (Date.now() - Ai.t))); // 너무 빨리 두면 뭘 뒀는지 안 보여요
    };
  }
  Ai.t = Date.now(); Ai.w.postMessage({ id: g.id, at: g.chess.moves, s: g.chess, level: g.ai });
}
const aiPref = () => { try { return { level: 2, col: 'r', ...JSON.parse(localStorage.getItem('chess-ai') || '{}') }; } catch { return { level: 2, col: 'r' }; } };
function aiPicker(g) {
  const p = aiPref(), set = (o) => { try { localStorage.setItem('chess-ai', JSON.stringify({ ...p, ...o })); } catch { /* 무시 */ } renderStage(); };
  return h('div', { class: 'ai-pick' }, h('b', null, '🤖 AI와 대결'),
    h('div', { class: 'seg' }, AI_LV.map(([n], i) => h('button', { type: 'button', class: p.level === i + 1 ? 'act' : '', 'aria-pressed': String(p.level === i + 1), onclick: () => set({ level: i + 1 }) }, n))),
    h('p', { class: 'seg-hint' }, AI_LV[p.level - 1][1]),
    h('div', { class: 'seg' }, [['w', '백 (먼저)'], ['r', '랜덤'], ['b', '흑 (나중)']].map(([k, n]) => h('button', { type: 'button', class: p.col === k ? 'act' : '', 'aria-pressed': String(p.col === k), onclick: () => set({ col: k }) }, n))),
    h('button', { class: 'btn-install g-big', onclick: () => gsend(g, { action: 'ai', level: p.level, col: p.col }) }, `AI(${AI_LV[p.level - 1][0]})와 시작하기`));
}

function onGameEvent(d) {
  if (d.type === 'game') { G.list.set(d.game.id, d.game); aiThink(d.game); }
  else if (d.type === 'game_removed') { G.list.delete(d.id); if (G.stage && G.stage.id === d.id) closeStage(true); }
  else if (d.type === 'game_list') {
    for (const [k, g] of G.list) if (g.convId === d.convId) G.list.delete(k);
    for (const g of d.games) { G.list.set(g.id, g); aiThink(g); }
  } else if (d.type === 'game_tick') return Surv.onTick(d);
  else if (d.type.startsWith('game_spy')) return Spy.on(d);
  else if (d.type.startsWith('game_kart')) return Kart.on(d);
  else if (d.type === 'game_error') return toast(d.text);
  else if (d.type === 'game_open') return openStage(d.id);
  renderGameBar();
  refreshSheet();
  if (G.stage) renderStage();
}

// ---------- 채팅방 위 게임 막대 ----------
function renderGameBar() {
  const bar = el.gameBar;
  if (!bar) return;
  const c = activeConv();
  const list = c && isOpenRoom(c) ? gamesOf(c.id).filter((g) => g.status !== 'done') : [];
  bar.hidden = !list.length;
  fill(bar, h('span', { class: 'gb-l' }, '🎮'),
    list.map((g) => h('button', { class: 'gb-chip' + (g.players.includes(S.me.id) ? ' mine' : ''), onclick: () => openStage(g.id) },
      `${GT[g.type].icon} ${GT[g.type].name}`, h('i', null, statusLabel(g)))));
}

// ---------- 게임 고르기 ----------
function openGameLobby(convId) {
  openSheet('🎮 미니게임', () => {
    const c = S.convs.get(convId);
    if (!c || !isOpenRoom(c)) return null;
    const list = gamesOf(convId);
    return [
      h('p', { class: 'seg-hint', style: 'margin:0 0 12px' }, '이 방 사람들끼리 같이 할 수 있어요. 게임을 열면 채팅방에 알림이 가요.'),
      h('div', { class: 'g-tiles' }, Object.entries(GT).map(([k, t]) => h('button', { class: 'g-tile g-' + k, onclick: () => { closeSheet(); wsSend({ type: 'game', convId, action: 'create', kind: k }); } },
        h('span', { class: 'gt-ic' }, t.icon), h('b', null, t.name), h('i', null, t.desc), h('em', null, t.who)))),
      list.length > 0 && h('div', { class: 'lab' }, `이 방의 게임 · ${list.length}`),
      list.map((g) => h('button', { class: 'g-card', onclick: () => { closeSheet(); openStage(g.id); } },
        h('span', { class: 'gt-ic sm' }, GT[g.type].icon),
        h('span', { class: 'mem-t' }, h('b', null, GT[g.type].name, h('span', { class: 'tag ' + (g.status === 'lobby' ? 'tag-owner' : g.status === 'playing' ? 'tag-vote' : 'tag-block') }, statusLabel(g))),
          h('span', { class: 'uid', style: 'margin:0;white-space:normal' }, g.players.map(nick).join(', '))),
        h('span', { class: 'btn-sm ' + (g.status === 'lobby' && !g.players.includes(S.me.id) ? '' : 'ghost') },
          g.status === 'lobby' && !g.players.includes(S.me.id) ? '참여' : g.status === 'done' ? '결과' : g.players.includes(S.me.id) ? '열기' : '구경')))
    ];
  });
}

// ---------- 디톡 레이서 로비 ----------
// 모두가 같이 쓰는 '🏎️ 디톡 레이서 로비' 방으로 가서, 열린 레이스에 참여하거나 새 레이스를 열어요
async function openRacerLobby() {
  let convId;
  try { convId = (await api('/api/kart/lobby', {})).id; await refreshState(); } catch (ex) { return toast(ex.message); }
  if (S.convs.has(convId)) openConv(convId);
  requestGames(convId);
  openSheet('🏎️ 디톡 레이서 로비', () => {
    const list = gamesOf(convId).filter((g) => g.type === 'kart' && g.status !== 'done');
    return [
      h('p', { class: 'seg-hint', style: 'margin:0 0 12px' }, '디톡 친구들 누구나 모이는 레이스 대기실이에요. 열린 레이스에 참여하거나 새 레이스를 열어 보세요!'),
      h('button', { class: 'g-tile g-kart', style: 'width:100%;margin-bottom:12px', onclick: () => { closeSheet(); wsSend({ type: 'game', convId, action: 'create', kind: 'kart' }); } },
        h('span', { class: 'gt-ic' }, '🏁'), h('b', null, '새 레이스 열기'), h('i', null, '아이템전 · 스피드전 · 랭킹전'), h('em', null, '최대 8명')),
      h('div', { class: 'lab' }, list.length ? `열린 레이스 · ${list.length}` : '아직 열린 레이스가 없어요'),
      list.map((g) => h('button', { class: 'g-card', onclick: () => { closeSheet(); if (g.status === 'lobby' && !g.players.includes(S.me.id)) wsSend({ type: 'game', convId, action: 'join', id: g.id }); openStage(g.id); } },
        h('span', { class: 'gt-ic sm' }, '🏎️'),
        h('span', { class: 'mem-t' }, h('b', null, (g.opt && g.opt.ranked ? '랭킹전' : '레이스') + ' · ' + (g.opt && g.opt.mode === 'speed' ? '스피드전' : '아이템전'),
          h('span', { class: 'tag ' + (g.status === 'lobby' ? 'tag-owner' : 'tag-vote') }, statusLabel(g))),
          h('span', { class: 'uid', style: 'margin:0;white-space:normal' }, g.players.map(nick).join(', '))),
        h('span', { class: 'btn-sm ' + (g.status === 'lobby' && !g.players.includes(S.me.id) ? '' : 'ghost') },
          g.status === 'lobby' && !g.players.includes(S.me.id) ? '참여' : g.players.includes(S.me.id) ? '열기' : '구경')))
    ];
  });
}

// ---------- 게임 화면(스테이지) ----------
function openStage(id) {
  const g = G.list.get(id);
  if (!g) return;
  if (G.stage && G.stage.id === id) return;
  closeStage(true);
  closeSheet();
  const body = h('div', { class: 'stage-b' });
  const head = h('div', { class: 'stage-h' });
  const root = h('div', { class: 'stage stage-' + g.type, role: 'dialog', 'aria-label': GT[g.type].name }, head, body);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && g.type !== 'survivor' && g.type !== 'spy' && g.type !== 'kart') closeStage(); });
  G.stage = { id, root, body, head, mode: '' };
  el.app.append(root);
  renderStage();
}
function closeStage(silent) {
  if (!G.stage) return;
  const g = G.list.get(G.stage.id);
  if (!silent && g && g.type === 'survivor' && g.status === 'playing' && Surv.alive()) {
    if (!confirm('나가면 쓰러진 것으로 처리돼요. 나갈까요?')) return;
    gsend(g, { action: 'resign' });
  }
  if (!silent && g && g.type === 'spy' && g.status === 'playing' && g.players.includes(S.me.id) && Spy.alive()) {
    if (!confirm('지금 나가면 이번 판에서 빠져요. 나갈까요?')) return;
    gsend(g, { action: 'resign' });
  }
  if (!silent && g && g.type === 'kart' && g.status === 'playing' && g.players.includes(S.me.id) && Kart.alive()) {
    if (!confirm('지금 나가면 이번 레이스는 리타이어예요. 나갈까요?')) return;
    gsend(g, { action: 'resign' });
  }
  Surv.stop();
  Spy.stop();
  Kart.stop();
  G.stage.root.remove();
  G.stage = null;
}
function renderStage() {
  const st = G.stage;
  const g = st && G.list.get(st.id);
  if (!g) return closeStage(true);
  const t = GT[g.type];
  fill(st.head,
    h('button', { class: 'icon-b', 'aria-label': '채팅으로 돌아가기', onclick: () => closeStage() }, svg(IC.back, 20, '#3A3F52', 2)),
    h('div', { class: 'mid' }, h('h2', null, `${t.icon} ${t.name}`), h('div', { class: 'sub' }, statusLabel(g) + ' · ' + g.players.map(nick).join(', '))),
    g.status === 'playing' && g.players.includes(S.me.id) && g.type !== 'survivor' && g.type !== 'spy' && g.type !== 'kart' &&
      h('button', { class: 'btn-sm danger', onclick: () => { if (confirm(g.type === 'word' ? '기권하면 탈락해요. 기권할까요?' : '기권하면 상대가 이겨요. 기권할까요?')) gsend(g, { action: 'resign' }); } }, '기권'));
  const mode = g.type + ':' + g.status;
  const first = st.mode !== mode;
  if (first) { st.mode = mode; fill(st.body); st.sel = null; st.promo = null; }
  if (g.status === 'lobby') return lobbyView(g, st.body);
  if (g.type === 'omok') omokView(g, st.body);
  else if (g.type === 'chess') chessView(g, st.body);
  else if (g.type === 'word') wordView(g, st.body, first);
  else if (g.type === 'survivor') Surv.view(g, st.body, first);
  else if (g.type === 'spy') return Spy.view(g, st.body, first);
  else if (g.type === 'kart') return Kart.view(g, st.body, first);
  if (g.status === 'done') resultBanner(g, st.body);
}
function resultBanner(g, body) {
  body.querySelector('.g-result')?.remove();
  body[g.type === 'survivor' ? 'append' : 'prepend'](h('div', { class: 'g-result' }, h('b', null, '게임 끝!'), h('p', null, g.result || ''),
    h('div', { class: 'g-row' },
      h('button', { class: 'btn-sm', onclick: () => { closeStage(true); wsSend({ type: 'game', convId: g.convId, action: 'create', kind: g.type, ...(g.ai ? { ai: g.ai, col: g.white === 0 ? 'w' : 'b' } : {}) }); } }, g.ai ? '색 바꿔서 한 판 더' : '한 판 더 열기'),
      g.ai && h('button', { class: 'btn-sm', onclick: () => { closeStage(true); wsSend({ type: 'game', convId: g.convId, action: 'create', kind: g.type }); } }, '난도 바꾸기'),
      h('button', { class: 'btn-sm ghost', onclick: () => closeStage(true) }, '채팅으로'))));
}

function lobbyView(g, body) {
  const me = g.players.includes(S.me.id), host = g.hostId === S.me.id, t = GT[g.type];
  const slots = [];
  for (let i = 0; i < GMAX[g.type]; i++) {
    const p = g.players[i];
    slots.push(p ? h('div', { class: 'slot on' }, avatar('dm', p, user(p).nickname, 48, user(p).online), h('b', null, nick(p)), p === g.hostId && h('i', null, '방 연 사람'))
      : h('div', { class: 'slot' }, h('span', { class: 'slot-q' }, '?'), h('b', null, '빈 자리')));
  }
  const rules = {
    omok: '흑이 먼저 둬요. 가로·세로·대각선으로 5개를 먼저 이으면 승리! 두 명이 모이면 바로 시작해요.',
    chess: '정식 규칙 체스예요. 말을 누르면 갈 수 있는 칸이 보여요. 친구가 들어오면 바로 시작하고, 이때 흑백은 랜덤이에요. 혼자라면 AI와 둘 수 있어요.',
    word: '앞 단어의 끝 글자로 시작하는 단어를 이어요. 두음법칙(리→이, 력→역)을 쓸 수 있고, 한 번 나온 단어는 안 돼요. 제한 시간(15초부터 점점 짧아져요) 안에 못 이으면 탈락, 마지막까지 남으면 우승! 사전에 있는 명사만 쓸 수 있어요.',
    spy: '밤의 학교에 크루원과 임포스터(4~6명이면 1명, 7명 이상이면 2명)가 섞여 있어요. 크루원은 학교 곳곳의 임무를 끝내거나, 회의에서 임포스터를 찾아 쫓아내면 이겨요. 임포스터는 몰래 크루원을 처치하고 환기구로 숨고, 정전·보일러 과열로 방해해요. 쓰러진 친구를 발견하면 신고, 급식실 비상벨로 회의를 열 수 있어요. 살아 있는 동안엔 회의 때만 대화할 수 있어요!',
    kart: '3D 카트 레이스! ↑ 가속, ↓ 브레이크, ← → 방향, Shift 드리프트, Ctrl 아이템/부스터, R 트랙 복귀. 방향키+Shift를 짧게 톡 치면 짧은 드리프트(게이지 약 20%), 길게 누르면 크게 돌아요. 반대 방향키로 차체를 바로 세우고, 드리프트 중에 ↑를 뗐다가 카트가 똑바로 서는 순간 다시 누르면 순간 부스터! 출발 신호에 맞춰 ↑를 누르면 출발 부스터, 앞 카트 바로 뒤에 붙으면 드래프트. 스피드전은 게이지로 부스터를 모으고(최대 2개), 아이템전은 ? 상자에서 아이템을 얻어요. 휴대폰은 가속이 자동이에요.',
    survivor: '방향키/WASD 또는 화면을 끌어서 움직여요. 연필은 자동으로 날아가요. 경험치를 모아 레벨업하면 능력을 골라요. 같이 들어온 친구들도 화면에 보여요. 오래 버틴 순서로 순위가 정해져요!'
  }[g.type];
  fill(body, h('div', { class: 'lobby' },
    h('div', { class: 'lobby-ic' }, t.icon), h('h3', null, t.name), h('p', { class: 'lobby-rule' }, rules),
    g.type === 'kart' && Kart.lobbyOpts(g),
    g.type === 'chess' && host && g.players.length === 1 && aiPicker(g),
    h('div', { class: 'slots' }, slots),
    h('div', { class: 'g-row' },
      !me && g.players.length < GMAX[g.type] && h('button', { class: 'btn-install g-big', onclick: () => gsend(g, { action: 'join' }) }, '참여하기'),
      me && host && GMAX[g.type] > 2 && h('button', { class: 'btn-install g-big', disabled: g.players.length < GMIN[g.type], onclick: () => gsend(g, { action: 'start' }) },
        g.players.length < GMIN[g.type] ? `${GMIN[g.type]}명부터 시작할 수 있어요` : `${g.players.length}명으로 시작하기`),
      me && !host && h('p', { class: 'seg-hint' }, GMAX[g.type] > 2 ? '방을 연 사람이 시작하기를 기다리는 중…' : '상대를 기다리는 중…'),
      me && host && GMAX[g.type] === 2 && h('p', { class: 'seg-hint' }, '상대가 들어오면 바로 시작해요. 채팅방에 알림이 갔어요!')),
    h('div', { class: 'g-row' },
      me && h('button', { class: 'btn-sm ghost', onclick: () => gsend(g, { action: 'leave' }) }, '참여 취소'),
      host && h('button', { class: 'btn-sm ghost', onclick: () => gsend(g, { action: 'cancel' }) }, '게임 닫기'))));
}

// ---------- 오목 ----------
function omokView(g, body) {
  const N = 15, myIdx = g.players.indexOf(S.me.id);
  const myTurn = g.status === 'playing' && myIdx === g.turn;
  const win = new Set(g.win || []);
  const board = h('div', { class: 'omok', style: `--n:${N}` });
  for (let i = 0; i < N * N; i++) {
    const r = Math.floor(i / N), c = i % N, v = g.board[i];
    const star = [3, 7, 11].includes(r) && [3, 7, 11].includes(c);
    board.append(h('button', {
      class: 'oc' + (r === 0 ? ' t' : '') + (r === N - 1 ? ' b' : '') + (c === 0 ? ' l' : '') + (c === N - 1 ? ' r' : '') + (star ? ' star' : '') + (myTurn && !v ? ' can' : '') + (myTurn ? ' p' + (myIdx + 1) : ''),
      'aria-label': `${r + 1}행 ${c + 1}열${v ? (v === 1 ? ' 흑돌' : ' 백돌') : ''}`, disabled: !myTurn || !!v,
      onclick: () => gsend(g, { action: 'move', i })
    }, v ? h('span', { class: 'stone s' + v + (i === g.last ? ' last' : '') + (win.has(i) ? ' win' : '') }) : null));
  }
  const pl = (k) => h('div', { class: 'op' + (g.turn === k && g.status === 'playing' ? ' turn' : '') },
    h('span', { class: 'stone mini s' + (k + 1) }), avatar('dm', g.players[k], user(g.players[k]).nickname, 32), h('b', null, nick(g.players[k])));
  fill(body, h('div', { class: 'g-wrap' },
    h('div', { class: 'g-players' }, pl(0), h('span', { class: 'vs' }, 'VS'), pl(1)),
    h('div', { class: 'g-turn' }, g.status !== 'playing' ? '' : myTurn ? '내 차례예요! 놓을 곳을 눌러요' : myIdx < 0 ? `${nick(g.players[g.turn])} 차례 (구경 중)` : `${nick(g.players[g.turn])} 님이 생각 중…`),
    board));
}

// ---------- 체스 ----------
const PIECE = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const pieceEl = (p) => h('span', { class: 'pc ' + (p[0] === 'w' ? 'pw' : 'pb') }, PIECE[p[1]] + '︎');
// 말이 움직이는 모습: 방금 둔 수를 이전 판과 비교해서 출발한 칸에서 미끄러져 와요 (캐슬링의 룩도 같이).
// 잡힌 말은 도착할 때 사라져요. 도중에 판을 다시 그려도 이어서 움직여요.
const SLIDE = 320;
function chessSlide(st, g, board, flip) {
  const s = g.chess, old = st.cb;
  if (!old || old.moves !== s.moves) {
    st.ca = null;
    if (old && s.moves === old.moves + 1 && g.last && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const a = { t: performance.now(), go: [], gone: [] };
      s.b.forEach((p, i) => {
        if (p && old.b[i] !== p) {
          const from = i === g.last.to ? g.last.from : old.b.findIndex((q, j) => q === p && s.b[j] !== q);
          if (from >= 0) a.go.push([from, i]);
        }
        const q = old.b[i];
        if (q && q[0] === s.turn && p !== q) a.gone.push([i, q]);
      });
      st.ca = a;
    }
    st.cb = { b: [...s.b], moves: s.moves };
  }
  const a = st.ca, at = a ? performance.now() - a.t : SLIDE;
  if (at >= SLIDE) return;
  const el = (i) => board.children[flip ? 63 - i : i], sign = flip ? -1 : 1;
  const run = (e, frames, easing) => { e.animate(frames, { duration: SLIDE, easing, fill: 'backwards' }).currentTime = at; };
  for (const [from, to] of a.go) {
    const sq = el(to), pc = sq.querySelector('.pc'), dx = ((from & 7) - (to & 7)) * sign, dy = ((from >> 3) - (to >> 3)) * sign;
    sq.classList.add('go');
    run(pc, [{ transform: `translate(calc(var(--s) * ${dx}),calc(var(--s) * ${dy}))` }, { transform: 'none' }], 'cubic-bezier(.3,.1,.25,1)');
  }
  for (const [i, q] of a.gone) {
    const sq = el(i), pc = pieceEl(q), end = () => pc.remove();
    pc.classList.add('gone'); sq.prepend(pc);
    run(pc, [{ opacity: 1, transform: 'none' }, { opacity: 1, transform: 'none', offset: 0.6 }, { opacity: 0, transform: 'scale(.6)' }], 'linear');
    setTimeout(end, SLIDE - at);
  }
}
function chessView(g, body) {
  const st = G.stage, s = g.chess;
  const myCol = g.white === S.me.id ? 'w' : g.black === S.me.id ? 'b' : null;
  const myTurn = g.status === 'playing' && myCol === s.turn;
  const flip = myCol === 'b';
  if (st.sel != null && (!myTurn || !s.b[st.sel] || s.b[st.sel][0] !== myCol)) st.sel = null;
  const moves = st.sel != null ? ChessEngine.legal(s, st.sel) : [];
  const targets = new Map(moves.map((m) => [m.to, m]));
  const kingSq = g.check ? s.b.indexOf(s.turn + 'k') : -1;
  const board = h('div', { class: 'chess' + (flip ? ' flip' : '') });
  for (let k = 0; k < 64; k++) {
    const i = flip ? 63 - k : k;
    const r = i >> 3, c = i & 7, p = s.b[i];
    const cls = ['sq', (r + c) % 2 ? 'dk' : 'lt'];
    if (g.last && (g.last.from === i || g.last.to === i)) cls.push('lm');
    if (st.sel === i) cls.push('sel');
    if (targets.has(i)) cls.push(p ? 'cap' : 'mv');
    if (i === kingSq) cls.push('chk');
    const label = `${'abcdefgh'[c]}${8 - r}`;
    board.append(h('button', { class: cls.join(' '), 'aria-label': label + (p ? ' ' + (p[0] === 'w' ? '백' : '흑') + p[1] : ''), disabled: !myTurn,
      onclick: () => {
        if (targets.has(i)) {
          const m = targets.get(i);
          if (m.promo) { st.promo = m; return renderStage(); }
          st.sel = null; gsend(g, { action: 'move', from: m.from, to: m.to });
          return;
        }
        st.sel = p && p[0] === myCol && st.sel !== i ? i : null;
        renderStage();
      } },
    (k % 8 === 0) && h('i', { class: 'rk' }, 8 - r), (k >= 56) && h('i', { class: 'fl' }, 'abcdefgh'[c]), p && pieceEl(p)));
  }
  chessSlide(st, g, board, flip);
  // 잡은 말
  const count = (col) => {
    const left = {};
    for (const p of s.b) if (p && p[0] === col) left[p[1]] = (left[p[1]] || 0) + 1;
    const full = { q: 1, r: 2, b: 2, n: 2, p: 8 }, out = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) for (let n = (left[t] || 0); n < full[t]; n++) out.push(pieceEl(col + t));
    return out;
  };
  const pl = (uid, col) => h('div', { class: 'op' + (s.turn === col && g.status === 'playing' ? ' turn' : '') },
    avatar('dm', uid, uid ? user(uid).nickname : 'AI', 32), h('b', null, nick(uid), !uid && ` (${AI_LV[g.ai - 1][0]})`, h('i', null, col === 'w' ? ' 백' : ' 흑')), h('span', { class: 'caps' }, count(col === 'w' ? 'b' : 'w')));
  const top = flip ? pl(g.white, 'w') : pl(g.black, 'b'), bottom = flip ? pl(g.black, 'b') : pl(g.white, 'w');
  fill(body, h('div', { class: 'g-wrap' }, top,
    h('div', { class: 'g-turn' + (g.check && g.status === 'playing' ? ' warn' : '') }, g.status !== 'playing' ? '' : (g.check ? '체크! ' : '') +
      (myTurn ? '내 차례예요' : myCol ? g.ai ? '🤖 AI가 생각 중…' : `${nick(s.turn === 'w' ? g.white : g.black)} 님 차례` : `${s.turn === 'w' ? '백' : '흑'} 차례 (구경 중)`)),
    h('div', { class: 'chess-wrap' }, board,
      st.promo && h('div', { class: 'promo' }, h('b', null, '무엇으로 바꿀까요?'),
        h('div', { class: 'g-row' }, ['q', 'r', 'b', 'n'].map((t) => h('button', { class: 'promo-b', onclick: () => {
          const m = st.promo; st.promo = null; st.sel = null; gsend(g, { action: 'move', from: m.from, to: m.to, promo: t });
        } }, pieceEl(myCol + t)))),
        h('button', { class: 'btn-sm ghost', onclick: () => { st.promo = null; renderStage(); } }, '취소'))),
    bottom));
}

// ---------- 끝말잇기 ----------
function wordView(g, body, first) {
  const st = G.stage;
  if (first || !st.w) {
    st.w = {};
    st.w.chain = h('div', { class: 'w-chain', 'aria-live': 'polite' });
    st.w.turn = h('div', { class: 'w-turn' });
    st.w.bar = h('div', { class: 'w-bar' }, h('i'));
    st.w.input = h('input', { class: 'inp w-in', maxlength: 12, placeholder: '단어 입력', autocomplete: 'off', 'aria-label': '단어 입력' });
    st.w.hint = h('div', { class: 'w-hint' });
    st.w.form = h('form', { class: 'w-form', onsubmit: (e) => {
      e.preventDefault();
      const v = st.w.input.value.trim();
      if (!v) return;
      gsend(G.list.get(st.id), { action: 'move', word: v });
      st.w.input.value = '';
    } }, st.w.input, h('button', { class: 'btn-sm', style: 'height:48px;padding:0 20px' }, '내기'));
    st.w.players = h('div', { class: 'w-players' });
    fill(body, h('div', { class: 'g-wrap w-wrap' }, st.w.chain, st.w.turn, st.w.bar, st.w.form, st.w.hint, st.w.players));
  }
  const w = st.w;
  fill(w.chain, g.words.slice(-14).map((x, i, arr) => h('span', { class: 'w-word' + (i === arr.length - 1 ? ' cur' : '') + (x.uid === 0 ? ' start' : '') },
    h('b', null, x.w), h('i', null, x.uid === 0 ? '제시어' : nick(x.uid)))));
  w.chain.scrollLeft = w.chain.scrollWidth;
  const last = g.words[g.words.length - 1].w;
  const lc = last[last.length - 1];
  const alt = wordDueum(lc);
  const myTurn = g.status === 'playing' && g.turn === S.me.id;
  const playing = g.status === 'playing';
  w.turn.textContent = !playing ? '' : myTurn ? `내 차례! '${lc}'${alt ? ` 또는 '${alt}'` : ''}(으)로 시작하는 단어` : `${nick(g.turn)} 님 차례 — '${lc}'${alt ? `/'${alt}'` : ''}`;
  w.turn.classList.toggle('me', myTurn);
  const i = w.bar.firstChild;
  i.style.transition = 'none'; i.style.width = '100%';
  if (playing) {
    const left = Math.max(0, g.deadline - Date.now());
    const total = Math.max(left, 7000);
    i.style.width = (left / total * 100) + '%';
    void i.offsetWidth;
    i.style.transition = `width ${left}ms linear`; i.style.width = '0%';
  }
  w.bar.hidden = !playing;
  w.form.hidden = !playing || !g.alive.includes(S.me.id);
  w.input.disabled = !myTurn;
  w.input.placeholder = myTurn ? `'${lc}'(으)로 시작하는 단어` : '내 차례를 기다리는 중…';
  if (myTurn && document.activeElement !== w.input) w.input.focus();
  w.hint.textContent = g.alive.includes(S.me.id) || !playing ? '' : g.players.includes(S.me.id) ? '탈락했어요. 끝까지 구경해 보세요!' : '구경 중이에요.';
  fill(w.players, g.players.map((p) => {
    const out = g.out.find((x) => x.uid === p);
    return h('div', { class: 'w-p' + (out ? ' out' : '') + (g.turn === p && playing ? ' turn' : '') },
      avatar('dm', p, user(p).nickname, 28), h('b', null, nick(p)), h('i', null, out ? `탈락 (${out.why})` : g.turn === p && playing ? '차례' : `${g.words.filter((x) => x.uid === p).length}개`));
  }));
}
function wordDueum(ch) {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  const cho = Math.floor(code / 588), jung = Math.floor((code % 588) / 28), jong = code % 28;
  let n = null;
  if (cho === 5) n = [2, 6, 7, 12, 17, 20].includes(jung) ? 11 : [0, 1, 8, 11, 13, 18].includes(jung) ? 2 : null;
  else if (cho === 2 && [6, 12, 17, 20].includes(jung)) n = 11;
  return n === null ? null : String.fromCharCode(0xac00 + n * 588 + jung * 28 + jong);
}

// ---------- 도트 서바이버 (오리지널 픽셀 생존 게임) ----------
const Surv = (() => {
  // 픽셀 그림: 글자 하나 = 픽셀 하나
  const PAL = {
    h: '#3B2A20', s: '#F5C9A0', e: '#1B1B24', b: '#4F46E5', B: '#3730A3', l: '#2A2D3E', y: '#FACC15',
    w: '#F4F4F6', k: '#1B1B24', r: '#E5484D', g: '#7BC86C', G: '#3F8F3A', m: '#B4325A', p: '#F59EBD', P: '#D9467A',
    c: '#5EEAD4', C: '#0EA5A5', o: '#FB923C', O: '#C2410C', v: '#A78BFA', V: '#6D28D9', d: '#F9E79F', D: '#E2B93B', x: '#9AA0B4'
  };
  const SPR = {
    hero: ['..hhhh..', '.hhhhhhh', '.hssssh.', '.sesses.', '..ssss..', '.bbbbbb.', 's.bBBb.s', '..b..b..', '..l..l..'],
    paper: ['.wwwwww.', 'wwwwwwww', 'wkwwwwkw', 'wwwwwwww', 'wrrrrrrw', 'wwwwwwww', 'wrrrrwww', 'w.ww.ww.'],
    slime: ['...gg...', '..gggg..', '.gggggg.', 'gkggggkg', 'gggGGggg', 'gggggggg', 'GgGggGgG'],
    eraser: ['..pppp..', '.pppppp.', 'pkppppkp', 'pppppppp', 'PPPPPPPP', 'xxxxxxxx', 'x.xx.xx.'],
    boss: ['..oooooooo..', '.oooooooooo.', 'oOoooooooooO', 'ookkooookkoo', 'oorkoooorkoo', 'oooooooooooo', 'ooOOOOOOOOoo', 'ooO.O.O.O.Oo',
      'oooooooooooo', 'OoooooooooOO', '.OOOOOOOOOO.', '..O..OO..O..'],
    gem: ['.c.', 'cCc', '.c.'],
    big: ['.vv.', 'vVVv', 'vVVv', '.vv.'],
    pencil: ['y', 'y', 'y', 'D', 's'],
    eraserW: ['pp', 'PP'],
    heart: ['r.r', 'rrr', '.r.']
  };
  const cache = {};
  function sprite(name, tint) {
    const key = name + (tint || '');
    if (cache[key]) return cache[key];
    const rows = SPR[name], cv = document.createElement('canvas');
    cv.width = rows[0].length; cv.height = rows.length;
    const ctx = cv.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = tint || PAL[ch]; ctx.fillRect(x, y, 1, 1);
    }));
    return (cache[key] = cv);
  }
  const ENEMY = {
    paper: { hp: 12, sp: 30, dmg: 8, xp: 1, r: 4 },
    slime: { hp: 26, sp: 22, dmg: 10, xp: 2, r: 4 },
    eraser: { hp: 9, sp: 54, dmg: 6, xp: 1, r: 4 },
    boss: { hp: 500, sp: 20, dmg: 22, xp: 25, r: 7, scale: 2 }
  };
  const UPG = [
    { id: 'dmg', name: '✏️ 연필 깎기', d: '연필 공격력 +30%', f: (p) => { p.dmg *= 1.3; } },
    { id: 'rate', name: '⚡ 빠른 손', d: '연필 발사 속도 +20%', f: (p) => { p.cd *= 0.8; } },
    { id: 'multi', name: '🖐️ 두 자루 더', d: '연필 +1개 동시 발사', f: (p) => { p.shots += 1; } },
    { id: 'pierce', name: '🎯 관통 연필', d: '연필이 적 1마리 더 뚫고 지나가요', f: (p) => { p.pierce += 1; } },
    { id: 'speed', name: '👟 실내화 교체', d: '이동 속도 +15%', f: (p) => { p.speed *= 1.15; } },
    { id: 'hp', name: '🍙 급식 한 그릇', d: '최대 체력 +25, 체력 전부 회복', f: (p) => { p.maxHp += 25; p.hp = p.maxHp; } },
    { id: 'orbit', name: '🧽 지우개 방패', d: '내 주위를 도는 지우개 +1', f: (p) => { p.orbit += 1; } },
    { id: 'magnet', name: '🧲 자석 필통', d: '경험치를 더 멀리서 끌어와요', f: (p) => { p.magnet *= 1.5; } },
    { id: 'regen', name: '💤 쉬는 시간', d: '1초마다 체력 1 회복', f: (p) => { p.regen += 1; } }
  ];
  let G2 = null; // 진행 중인 판
  const ghosts = new Map();

  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function view(g, body, first) {
    const me = g.players.includes(S.me.id);
    if (first) {
      stop();
      const cv = h('canvas', { class: 'sv-cv', 'aria-label': '도트 서바이버 게임 화면' });
      const cards = h('div', { class: 'sv-cards', hidden: true });
      const over = h('div', { class: 'sv-over', hidden: true });
      const board = h('div', { class: 'sv-board' });
      fill(body, h('div', { class: 'sv-wrap' }, cv, board, cards, over));
      if (g.status === 'playing' && me && g.stats[S.me.id]?.alive) begin(g, cv, cards, over, board);
      else { G2 = { g, cv, board, over, watch: true }; spectate(g); }
    }
    if (G2) { G2.g = g; drawBoard(); if (G2.watch) spectate(g); }
  }
  function spectate(g) {
    const s = G2;
    s.over.hidden = g.status === 'done';
    if (g.status !== 'done') fill(s.over, h('b', null, g.players.includes(S.me.id) ? '쓰러졌어요…' : '구경 중'), h('p', null, '다른 친구들이 버티는 중이에요. 결과는 곧 나와요!'));
    const ctx = s.cv.getContext('2d');
    s.cv.width = s.cv.clientWidth; s.cv.height = s.cv.clientHeight;
    ctx.fillStyle = '#1E1B4B'; ctx.fillRect(0, 0, s.cv.width, s.cv.height);
  }
  function drawBoard() {
    if (!G2 || !G2.board) return;
    const g = G2.g;
    const rows = g.players.map((p) => {
      const t = ghosts.get(p) || g.stats[p] || {};
      const st = g.stats[p] || {};
      const kills = p === S.me.id && G2.p ? G2.p.kills : Math.max(t.kills || 0, st.kills || 0);
      return { p, kills, alive: p === S.me.id && G2.p ? !G2.p.dead : st.alive !== false, lvl: p === S.me.id && G2.p ? G2.p.lvl : (t.lvl || st.lvl || 1) };
    }).sort((a, b) => b.alive - a.alive || b.kills - a.kills);
    fill(G2.board, rows.map((r) => h('div', { class: 'sv-r' + (r.alive ? '' : ' dead') + (r.p === S.me.id ? ' me' : '') },
      h('b', null, nick(r.p)), h('i', null, r.alive ? `Lv${r.lvl} · ${r.kills}` : `💀 ${r.kills}`))));
  }

  function begin(g, cv, cards, over, board) {
    const R = rng(g.seed ^ S.me.id * 7919);
    const p = { x: (R() - 0.5) * 40, y: (R() - 0.5) * 40, hp: 100, maxHp: 100, speed: 64, dmg: 10, cd: 0.62, cdT: 0, shots: 1, pierce: 1,
      orbit: 0, magnet: 36, regen: 0, regenT: 0, inv: 0, xp: 0, lvl: 1, kills: 0, dead: false, face: 1, pending: 0 };
    const s = G2 = { g, cv, cards, over, board, p, R, en: [], bul: [], gems: [], fx: [], keys: new Set(), joy: null, t: 0, spawnT: 0, bossT: 80,
      sendT: 0, raf: 0, last: performance.now(), hitCd: new Map(), choices: null, ended: false };
    const ctx = cv.getContext('2d');
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      s.scale = Math.max(2, Math.round(Math.min(cv.width, cv.height) / 190));
      s.vw = cv.width / s.scale; s.vh = cv.height / s.scale;
    };
    resize();
    s.onResize = resize;
    addEventListener('resize', resize);
    s.kd = (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { s.keys.add(k); e.preventDefault(); }
      if (s.choices && ['1', '2', '3'].includes(k)) pick(+k - 1);
    };
    s.ku = (e) => s.keys.delete(e.key.toLowerCase());
    addEventListener('keydown', s.kd); addEventListener('keyup', s.ku);
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); s.joy = { x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY }; });
    cv.addEventListener('pointermove', (e) => { if (s.joy) { s.joy.x = e.offsetX; s.joy.y = e.offsetY; } });
    const up = () => { s.joy = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.tabIndex = 0; cv.focus();

    function pick(i) {
      if (!s.choices) return;
      s.choices[i].f(p);
      s.choices = null; cards.hidden = true;
      p.pending--;
      if (p.pending > 0) offer();
    }
    function offer() {
      const pool = UPG.slice();
      s.choices = [];
      for (let i = 0; i < 3; i++) s.choices.push(pool.splice(Math.floor(s.R() * pool.length), 1)[0]);
      fill(cards, h('b', { class: 'sv-lv' }, `레벨 ${p.lvl}! 능력 하나를 골라요`), h('div', { class: 'sv-cr' }, s.choices.map((u, i) => h('button', { class: 'sv-card', onclick: () => pick(i) },
        h('b', null, u.name), h('i', null, u.d), h('em', null, i + 1)))));
      cards.hidden = false;
    }
    function spawn(type) {
      const E = ENEMY[type], a = s.R() * Math.PI * 2, dist = Math.hypot(s.vw, s.vh) / 2 + 16;
      const k = 1 + s.t / 100;
      s.en.push({ type, x: p.x + Math.cos(a) * dist, y: p.y + Math.sin(a) * dist, hp: E.hp * k, max: E.hp * k, sp: E.sp * (0.9 + s.R() * 0.2), dmg: E.dmg, xp: E.xp, r: E.r, flash: 0 });
    }
    function kill(e) {
      e.dead = true; p.kills++;
      s.gems.push({ x: e.x, y: e.y, v: e.xp, big: e.xp >= 5 });
      for (let i = 0; i < 5; i++) s.fx.push({ x: e.x, y: e.y, vx: (s.R() - 0.5) * 70, vy: (s.R() - 0.5) * 70, t: 0.35, c: e.type === 'boss' ? '#FB923C' : '#E8E9FF' });
    }
    function hurt(e, dmg) {
      e.hp -= dmg; e.flash = 0.08;
      s.fx.push({ x: e.x, y: e.y - 6, vx: 0, vy: -24, t: 0.5, txt: String(Math.round(dmg)) });
      if (e.hp <= 0 && !e.dead) kill(e);
    }

    function update(dt) {
      s.t += dt;
      const endIn = g.endAt - Date.now();
      // 이동
      let mx = 0, my = 0;
      if (s.keys.has('arrowleft') || s.keys.has('a')) mx--; if (s.keys.has('arrowright') || s.keys.has('d')) mx++;
      if (s.keys.has('arrowup') || s.keys.has('w')) my--; if (s.keys.has('arrowdown') || s.keys.has('s')) my++;
      if (s.joy) { const dx = s.joy.x - s.joy.x0, dy = s.joy.y - s.joy.y0, l = Math.hypot(dx, dy); if (l > 6) { mx = dx / Math.max(l, 40); my = dy / Math.max(l, 40); } }
      const ml = Math.hypot(mx, my);
      if (ml > 1) { mx /= ml; my /= ml; }
      p.x += mx * p.speed * dt; p.y += my * p.speed * dt;
      if (mx) p.face = Math.sign(mx);
      // 생성
      s.spawnT -= dt;
      const rate = 0.6 + s.t / 26;
      while (s.spawnT <= 0 && s.en.length < 240) {
        s.spawnT += 1 / rate;
        const r = s.R();
        spawn(s.t > 50 && r < 0.25 ? 'eraser' : s.t > 20 && r < 0.55 ? 'slime' : 'paper');
      }
      s.bossT -= dt;
      if (s.bossT <= 0) { s.bossT = 75; spawn('boss'); s.banner = { t: 2.5, txt: '⚠️ 시험 대마왕 등장!' }; }
      // 적 이동 + 겹침 풀기
      const grid = new Map();
      for (const e of s.en) {
        const dx = p.x - e.x, dy = p.y - e.y, l = Math.hypot(dx, dy) || 1;
        e.x += dx / l * e.sp * dt; e.y += dy / l * e.sp * dt;
        e.flash = Math.max(0, e.flash - dt);
        const key = (Math.floor(e.x / 10)) + ',' + (Math.floor(e.y / 10));
        const cell = grid.get(key); if (cell) cell.push(e); else grid.set(key, [e]);
        if (l < e.r + 4 && p.inv <= 0) { p.hp -= e.dmg; p.inv = 0.6; s.shake = 0.15; }
      }
      for (const cell of grid.values()) for (let i = 0; i < cell.length; i++) for (let j = i + 1; j < cell.length; j++) {
        const a = cell[i], b = cell[j], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 0.01, min = a.r + b.r - 1;
        if (l < min) { const push = (min - l) / 2; a.x -= dx / l * push; a.y -= dy / l * push; b.x += dx / l * push; b.y += dy / l * push; }
      }
      // 연필 발사
      p.cdT -= dt;
      if (p.cdT <= 0) {
        let best = null, bd = 150;
        for (const e of s.en) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; best = e; } }
        if (best) {
          p.cdT = p.cd;
          const base = Math.atan2(best.y - p.y, best.x - p.x);
          for (let i = 0; i < p.shots; i++) {
            const a = base + (i - (p.shots - 1) / 2) * 0.16;
            s.bul.push({ x: p.x, y: p.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, a, t: 1.2, pierce: p.pierce, hit: new Set() });
          }
        }
      }
      for (const b of s.bul) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt;
        for (const e of s.en) {
          if (e.dead || b.hit.has(e) || Math.abs(e.x - b.x) > e.r + 2 || Math.abs(e.y - b.y) > e.r + 2) continue;
          b.hit.add(e); hurt(e, p.dmg); b.pierce--;
          if (b.pierce <= 0) { b.t = 0; break; }
        }
      }
      // 지우개 방패
      if (p.orbit) {
        for (let i = 0; i < p.orbit; i++) {
          const a = s.t * 3 + i * Math.PI * 2 / p.orbit, ox = p.x + Math.cos(a) * 26, oy = p.y + Math.sin(a) * 26;
          for (const e of s.en) {
            if (e.dead || Math.abs(e.x - ox) > e.r + 3 || Math.abs(e.y - oy) > e.r + 3) continue;
            const last = s.hitCd.get(e) || 0;
            if (s.t - last > 0.45) { s.hitCd.set(e, s.t); hurt(e, p.dmg * 0.8); }
          }
        }
      }
      s.en = s.en.filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 600);
      s.bul = s.bul.filter((b) => b.t > 0);
      // 경험치
      for (const gm of s.gems) {
        const d = Math.hypot(p.x - gm.x, p.y - gm.y);
        if (d < p.magnet) { gm.x += (p.x - gm.x) / d * 160 * dt; gm.y += (p.y - gm.y) / d * 160 * dt; }
        if (d < 7) {
          gm.got = true; p.xp += gm.v;
          while (p.xp >= 4 + p.lvl * 4) { p.xp -= 4 + p.lvl * 4; p.lvl++; p.pending++; if (!s.choices) offer(); }
        }
      }
      s.gems = s.gems.filter((gm) => !gm.got).slice(-400);
      for (const f of s.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.t -= dt; }
      s.fx = s.fx.filter((f) => f.t > 0);
      p.inv -= dt; s.shake = Math.max(0, (s.shake || 0) - dt);
      if (p.regen) { p.regenT += dt; if (p.regenT >= 1) { p.regenT = 0; p.hp = Math.min(p.maxHp, p.hp + p.regen); } }
      if (s.banner) { s.banner.t -= dt; if (s.banner.t <= 0) s.banner = null; }
      // 서버로 상태 보내기
      s.sendT -= dt;
      if (p.hp <= 0 && !p.dead) {
        p.dead = true; p.hp = 0;
        gsend(g, { action: 'tick', x: p.x, y: p.y, hp: 0, lvl: p.lvl, kills: p.kills, dead: true });
        cards.hidden = true; s.choices = null;
        fill(over, h('b', null, '쓰러졌어요…'), h('p', null, `${fmtClock(s.t)} 버티고 ${p.kills}마리 처치! 결과를 기다리는 중…`));
        over.hidden = false;
      } else if (s.sendT <= 0 && !p.dead) {
        s.sendT = 0.15;
        gsend(g, { action: 'tick', x: Math.round(p.x), y: Math.round(p.y), hp: Math.round(p.hp), lvl: p.lvl, kills: p.kills });
        drawBoard();
      }
      if (endIn <= 0 && !p.dead && !s.ended) {
        s.ended = true;
        fill(over, h('b', null, '🎉 생존 성공!'), h('p', null, `5분을 버텼어요! ${p.kills}마리 처치. 결과를 기다리는 중…`));
        over.hidden = false;
      }
    }

    function draw() {
      const sc = s.scale, W = s.vw, H = s.vh;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const shx = s.shake ? (Math.random() - 0.5) * 3 : 0, shy = s.shake ? (Math.random() - 0.5) * 3 : 0;
      ctx.setTransform(sc, 0, 0, sc, Math.round((W / 2 - p.x + shx) * sc), Math.round((H / 2 - p.y + shy) * sc));
      // 바닥 타일 (복도)
      const T = 16, x0 = Math.floor((p.x - W / 2) / T) - 1, y0 = Math.floor((p.y - H / 2) / T) - 1;
      for (let ty = y0; ty < y0 + H / T + 3; ty++) for (let tx = x0; tx < x0 + W / T + 3; tx++) {
        ctx.fillStyle = (tx + ty) & 1 ? '#2A2752' : '#26234A';
        ctx.fillRect(tx * T, ty * T, T, T);
        const hsh = (tx * 73856093 ^ ty * 19349663) >>> 0;
        if (hsh % 23 === 0) { ctx.fillStyle = '#3A3670'; ctx.fillRect(tx * T + 5, ty * T + 6, 2, 2); ctx.fillRect(tx * T + 9, ty * T + 9, 1, 1); }
      }
      const put = (img, x, y, flip, scale = 1, alpha = 1) => {
        ctx.globalAlpha = alpha;
        const w = img.width * scale, hgt = img.height * scale;
        if (flip) { ctx.save(); ctx.translate(Math.round(x), 0); ctx.scale(-1, 1); ctx.drawImage(img, -Math.round(w / 2), Math.round(y - hgt / 2), w, hgt); ctx.restore(); }
        else ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - hgt / 2), w, hgt);
        ctx.globalAlpha = 1;
      };
      for (const gm of s.gems) put(sprite(gm.big ? 'big' : 'gem'), gm.x, gm.y);
      // 친구들(유령)
      ctx.font = '5px sans-serif'; ctx.textAlign = 'center';
      for (const [uid, gh] of ghosts) {
        if (uid === S.me.id || !g.players.includes(uid) || gh.hp <= 0) continue;
        put(sprite('hero', null), gh.x, gh.y, false, 1, 0.45);
        ctx.fillStyle = 'rgba(232,233,255,.8)'; ctx.fillText(user(uid).nickname, gh.x, gh.y - 8);
      }
      for (const e of s.en) {
        const bob = Math.sin(s.t * 8 + e.x) * 0.6;
        put(sprite(e.type, e.flash > 0 ? '#FFFFFF' : null), e.x, e.y + bob, e.x > p.x, e.type === 'boss' ? 2 : 1);
        if (e.type === 'boss') { ctx.fillStyle = '#000a'; ctx.fillRect(e.x - 12, e.y - 16, 24, 2); ctx.fillStyle = '#FB923C'; ctx.fillRect(e.x - 12, e.y - 16, 24 * Math.max(0, e.hp / e.max), 2); }
      }
      if (p.orbit) for (let i = 0; i < p.orbit; i++) {
        const a = s.t * 3 + i * Math.PI * 2 / p.orbit;
        put(sprite('eraserW'), p.x + Math.cos(a) * 26, p.y + Math.sin(a) * 26, false, 2);
      }
      for (const b of s.bul) {
        ctx.save(); ctx.translate(Math.round(b.x), Math.round(b.y)); ctx.rotate(b.a + Math.PI / 2);
        ctx.drawImage(sprite('pencil'), -0.5, -2.5); ctx.restore();
      }
      if (!p.dead) {
        const blink = p.inv > 0 && Math.floor(p.inv * 20) % 2;
        const moving = s.keys.size > 0 || !!s.joy;
        put(sprite('hero', blink ? '#FFFFFF' : null), p.x, p.y + (moving ? Math.sin(s.t * 14) * 0.5 : 0), p.face < 0);
        ctx.fillStyle = '#000a'; ctx.fillRect(p.x - 7, p.y + 7, 14, 2);
        ctx.fillStyle = p.hp / p.maxHp > 0.3 ? '#4ADE80' : '#F87171'; ctx.fillRect(p.x - 7, p.y + 7, 14 * Math.max(0, p.hp / p.maxHp), 2);
      }
      for (const f of s.fx) {
        if (f.txt) { ctx.fillStyle = `rgba(253,224,71,${Math.min(1, f.t * 3)})`; ctx.font = 'bold 5px sans-serif'; ctx.fillText(f.txt, f.x, f.y); }
        else { ctx.fillStyle = f.c; ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1); }
      }
      // 화면 고정 표시(HUD)
      ctx.setTransform(sc, 0, 0, sc, 0, 0);
      ctx.fillStyle = '#0B0A1F'; ctx.fillRect(0, 0, W, 4);
      ctx.fillStyle = '#5EEAD4'; ctx.fillRect(0, 0, W * (p.xp / (4 + p.lvl * 4)), 4);
      ctx.textAlign = 'left'; ctx.font = 'bold 7px sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(`Lv ${p.lvl}  💀 ${p.kills}`, 4, 13);
      ctx.textAlign = 'center';
      const left = Math.max(0, g.endAt - Date.now());
      ctx.font = 'bold 9px sans-serif'; ctx.fillText(fmtClock(left / 1000), W / 2, 15);
      if (s.banner) { ctx.textAlign = 'center'; ctx.fillStyle = '#FDE047'; ctx.font = 'bold 9px sans-serif'; ctx.fillText(s.banner.txt, W / 2, 32); }
      const pre = g.startAt - Date.now();
      if (pre > 0) { ctx.fillStyle = '#0008'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#FDE047'; ctx.textAlign = 'center'; ctx.font = 'bold 26px sans-serif'; ctx.fillText(String(Math.ceil(pre / 1000)), W / 2, H / 2 + 8); }
      if (s.joy) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const k = cv.width / cv.clientWidth;
        ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(s.joy.x0 * k, s.joy.y0 * k, 40 * k, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(s.joy.x * k, s.joy.y * k, 14 * k, 0, 7); ctx.fill();
      }
    }

    const loop = (now) => {
      if (G2 !== s) return;
      const dt = Math.min(0.05, (now - s.last) / 1000);
      s.last = now;
      if (Date.now() >= g.startAt && !p.dead && !s.ended) update(dt);
      draw();
      s.raf = requestAnimationFrame(loop);
    };
    s.raf = requestAnimationFrame(loop);
    drawBoard();
  }
  function fmtClock(sec) { sec = Math.max(0, Math.floor(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
  function stop() {
    if (!G2) return;
    cancelAnimationFrame(G2.raf);
    if (G2.kd) { removeEventListener('keydown', G2.kd); removeEventListener('keyup', G2.ku); removeEventListener('resize', G2.onResize); }
    G2 = null;
    ghosts.clear();
  }
  function onTick(d) {
    ghosts.set(d.uid, d);
    if (G2 && G2.g.id === d.id) drawBoard();
  }
  return { view, stop, onTick, alive: () => !!(G2 && G2.p && !G2.p.dead && !G2.ended) };
})();
