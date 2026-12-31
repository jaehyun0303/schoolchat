'use strict';
// 오픈채팅방 미니게임 (체스, 오목, 끝말잇기, 도트 서바이버, 밤의 학교, 디톡 레이서)
// 게임 상태는 서버 메모리에만 있어요 (서버가 다시 켜지면 진행 중인 게임은 사라져요).
const Chess = require('./public/chess.js');
const createSpy = require('./spy');
const createKart = require('./kart');
const Words = require('./wordlist');
const KartMap = require('./public/kartmap.js');
const SpyMap = require('./public/spymap.js');

const TYPES = {
  omok: { name: '오목', icon: '⚫', min: 2, max: 2 },
  chess: { name: '체스', icon: '♟️', min: 2, max: 2 },
  word: { name: '끝말잇기', icon: '🔤', min: 2, max: 8 },
  survivor: { name: '도트 서바이버', icon: '👾', min: 1, max: 8 },
  spy: { name: '밤의 학교', icon: '🕵️', min: Number(process.env.SPY_MIN) || 4, max: 10 },
  kart: { name: '디톡 레이서', icon: '🏎️', min: 1, max: 8 }
};
const CHESS_AI = [null, '쉬움', '보통', '어려움', '고수', '마스터']; // 난도 이름 (생각은 플레이어 기기의 public/chess-ai.js가 해요). AI의 사람 번호는 0
const aiLevel = (v) => Math.max(1, Math.min(5, Math.trunc(Number(v)) || 2));
const MAX_PER_ROOM = 10;
const FAST = process.env.KART_FAST === '1';
const OMOK = 15;
const SURVIVE_MS = 5 * 60000;
const START_WORDS = ['학교', '사과', '기차', '바다', '나무', '가방', '하늘', '연필', '고양이', '우유', '토끼', '자동차', '도서관', '축구', '노래', '구름', '시계', '바나나'];

// 두음법칙: 끝 글자가 '력'이면 '역'으로도 시작할 수 있어요
function dueum(ch) {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  const cho = Math.floor(code / 588), jung = Math.floor((code % 588) / 28), jong = code % 28;
  let n = null;
  if (cho === 5) n = [2, 6, 7, 12, 17, 20].includes(jung) ? 11 : [0, 1, 8, 11, 13, 18].includes(jung) ? 2 : null;
  else if (cho === 2 && [6, 12, 17, 20].includes(jung)) n = 11;
  return n === null ? null : String.fromCharCode(0xac00 + n * 588 + jung * 28 + jong);
}
const QUICK = process.env.KART_FAST === '1' ? 700 : 10000; // 카트 랭크전에서 상대를 기다리는 시간
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmtSec = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`; };

module.exports = function createGames(d) {
  // d: { memberIds, sendTo, sysMessage, nickOf, convOf, mutedLeft }
  const games = new Map();
  let seq = 1;

  function view(g) {
    const v = { id: g.id, convId: g.convId, type: g.type, hostId: g.hostId, players: g.players, status: g.status, result: g.result || null, createdAt: g.createdAt };
    if (g.type === 'omok' && g.st) Object.assign(v, { board: g.st.board, turn: g.st.turn, last: g.st.last, win: g.st.win || null });
    if (g.type === 'chess' && g.st) Object.assign(v, { chess: g.st.s, white: g.st.white, black: g.st.black, last: g.st.last, check: g.st.check });
    if (g.ai) v.ai = g.ai;
    if (g.type === 'word' && g.st) Object.assign(v, { words: g.st.words, alive: g.st.alive, turn: g.st.turn, deadline: g.st.deadline, out: g.st.out });
    if (g.type === 'survivor' && g.st) Object.assign(v, { seed: g.st.seed, startAt: g.st.startAt, endAt: g.st.endAt, stats: g.st.stats });
    // 밤의 학교는 역할이 비밀이라 공개 정보에는 단계만 넣어요 (자세한 상태는 참가자에게 따로 보내요)
    if (g.type === 'spy') { v.opt = g.opt; if (g.status === 'lobby') { v.colors = spy.pickColors(g); v.pos = g.pos; } if (g.st) v.phase = g.st.phase; }
    if (g.type === 'kart') { v.opt = g.opt; if (g.opt.team) v.teams = teamsOf(g); v.looks = g.looks; if (g.goAt && g.status === 'lobby') v.goIn = Math.max(0, g.goAt - Date.now()); if (g.goAt) v.quick = true; if (g.st) v.phase = g.st.phase; }
    return v;
  }
  // 레이서 팀: 들어온 사람은 인원이 적은 팀으로. 한 팀은 최대 4명
  function teamsOf(g) {
    const t = g.teams || (g.teams = {});
    for (const u of Object.keys(t)) if (!g.players.includes(Number(u))) delete t[u];
    for (const u of g.players) if (t[u] == null) { const n = [0, 0]; for (const k of Object.values(t)) n[k]++; t[u] = n[1] < n[0] ? 1 : 0; }
    return t;
  }
  const teamCount = (g) => { const n = [0, 0], t = teamsOf(g); for (const u of g.players) n[t[u]]++; return n; };
  // 방에 서 있는 모습(카트·꾸미기)과 레벨
  async function lookIn(g, uid) { try { const l = await d.kartShop.card(uid); (g.looks = g.looks || {})[uid] = l; } catch { /* 기본 모습 */ } }
  // 밤의 학교 대기실: 모두가 걸어 다니는 자리. 바뀐 사람만 모아서 0.12초마다 보내요
  const seatIn = (g, uid) => { g.pos[uid] = SpyMap.LOB.spawn(g.players.indexOf(uid)); };
  function stroll(g, uid, m) {
    const x = Math.round(Number(m.x) * 100) / 100, y = Math.round(Number(m.y) * 100) / 100; if (!SpyMap.LOB.free(x, y)) return;
    g.pos[uid] = [x, y]; (g.moved = g.moved || new Set()).add(uid); if (g.walkT) return;
    g.walkT = setTimeout(() => { g.walkT = null; const p = [...g.moved].filter((u) => g.players.includes(u)).map((u) => [u, ...g.pos[u]]); g.moved.clear(); if (g.status === 'lobby' && p.length) d.sendMany(g.players, { type: 'game_spywalk', id: g.id, p }); }, 120);
  }
  const invT = new Map(); // 초대를 너무 자주 못 보내게
  async function broadcast(g) {
    const v = view(g);
    d.sendMany(await d.memberIds(g.convId), { type: 'game', game: v });
  }
  async function remove(g) {
    clearTimeout(g.timer);
    if (g.type === 'spy') spy.stop(g);
    if (g.type === 'kart') kart.stop(g);
    games.delete(g.id);
    d.sendMany(await d.memberIds(g.convId), { type: 'game_removed', id: g.id, convId: g.convId });
  }
  async function say(g, text) {
    const mem = await d.memberIds(g.convId);
    if (!mem.length) return;
    await d.sysMessage(g.convId, mem.includes(g.hostId) ? g.hostId : mem[0], text);
  }
  async function finish(g, text) {
    clearTimeout(g.timer);
    if (g.type === 'spy') spy.stop(g);
    if (g.type === 'kart') kart.stop(g);
    g.status = 'done';
    g.result = text;
    await broadcast(g);
    await say(g, text);
    g.timer = setTimeout(() => { if (games.get(g.id) === g) remove(g).catch(() => {}); }, 10 * 60000);
  }
  const nameIn = (g, uid) => (uid ? d.nickOf(uid) : `AI(${CHESS_AI[g.ai]})`);
  const err = (uid, text) => d.sendTo(uid, { type: 'game_error', text });
  const spy = createSpy(d, { finish: (g, text) => finish(g, text) });
  const kart = createKart(d, { finish: (g, text) => finish(g, text), reward: (results, ranked, mode) => d.kartShop.reward(results, ranked, mode) });

  // ----- 시작 -----
  async function start(g) {
    g.status = 'playing';
    if (g.type === 'omok') {
      shuffle(g.players);
      g.st = { board: Array(OMOK * OMOK).fill(0), turn: 0, last: -1 };
    } else if (g.type === 'chess') {
      if (!g.ai) shuffle(g.players);
      g.st = { s: Chess.initial(), white: g.players[0], black: g.players[1], last: null, check: false };
    } else if (g.type === 'word') {
      shuffle(g.players);
      Words.load();
      const first = START_WORDS[Math.floor(Math.random() * START_WORDS.length)];
      g.st = { words: [{ uid: 0, w: first }], alive: g.players.slice(), out: [], turn: g.players[0], deadline: 0 };
      wordTimer(g);
    } else if (g.type === 'survivor') {
      const now = Date.now();
      g.st = { seed: Math.floor(Math.random() * 2 ** 31), startAt: now + 3500, endAt: now + 3500 + SURVIVE_MS, stats: {} };
      for (const p of g.players) g.st.stats[p] = { x: 0, y: 0, hp: 100, lvl: 1, kills: 0, alive: true, time: 0 };
      g.timer = setTimeout(() => survivorEnd(g).catch(() => {}), SURVIVE_MS + 3500 + 4000);
    } else if (g.type === 'spy') {
      spy.start(g);
      await say(g, `🕵️ 밤의 학교 시작! ${g.players.length}명 중에 임포스터가 ${g.st.imps.length}명 숨어 있어요.`);
    } else if (g.type === 'kart') {
      try { g.karts = await d.kartShop.equipped(g.players); if (g.opt.ranked) g.avg = await d.kartShop.avgRp(g.players); } catch { g.karts = g.karts || {}; }
      kart.start(g);
      const tr = KartMap.TRACKS[g.st.trackK];
      await say(g, `🏎️ 디톡 레이서 출발! ${g.st.ranked ? '🏆 랭크전 · ' : ''}${tr.icon} ${tr.name} · ${g.st.mode === 'item' ? '아이템전' : '스피드전'}${g.st.team ? ' · 팀전' : ''} · ${g.players.length}명${g.st.all.length > g.players.length ? ` + AI ${g.st.all.length - g.players.length}명` : ''}`);
    }
    await broadcast(g);
  }

  // ----- 끝말잇기 -----
  function wordTimer(g) {
    clearTimeout(g.timer);
    const sec = Math.max(7, 15 - Math.floor((g.st.words.length - 1) / 4));
    g.st.deadline = Date.now() + sec * 1000;
    g.timer = setTimeout(() => wordTimeout(g).catch((e) => console.error(e)), sec * 1000 + 300);
  }
  function nextAlive(g, after) {
    const a = g.st.alive;
    const order = g.players.filter((p) => a.includes(p) || p === after);
    const i = order.indexOf(after);
    return order.slice(i + 1).concat(order.slice(0, i)).find((p) => a.includes(p) && p !== after) ?? a[0];
  }
  async function eliminate(g, uid, why) {
    const nxt = nextAlive(g, uid);
    g.st.alive = g.st.alive.filter((p) => p !== uid);
    g.st.out.push({ uid, why });
    if (g.st.alive.length <= 1) {
      const w = g.st.alive[0];
      return finish(g, w ? `🔤 끝말잇기: ${await d.nickOf(w)} 님 우승! (단어 ${g.st.words.length - 1}개 이어짐)` : '🔤 끝말잇기가 끝났어요.');
    }
    if (g.st.turn === uid) { g.st.turn = nxt; wordTimer(g); }
    await broadcast(g);
  }
  async function wordTimeout(g) {
    if (games.get(g.id) !== g || g.status !== 'playing') return;
    await eliminate(g, g.st.turn, '시간 초과');
  }
  function checkWord(g, w) {
    if (!/^[가-힣]{2,12}$/.test(w)) return '한글 단어 2~12글자로 입력해 주세요.';
    const prev = g.st.words[g.st.words.length - 1].w;
    const last = prev[prev.length - 1], alt = dueum(last);
    if (g.st.words.some((x) => x.w === w)) return '이미 나온 단어예요.';
    if (w[0] !== last && w[0] !== alt) return `'${last}'${alt ? ` 또는 '${alt}'` : ''}(으)로 시작해야 해요.`;
    if (!Words.has(w)) return `'${w}'은(는) 사전에 없는 말이에요. 표준어 명사만 쓸 수 있어요.`;
    return null;
  }

  // ----- 오목 -----
  function five(board, i, color) {
    const r = Math.floor(i / OMOK), c = i % OMOK;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const line = [i];
      for (const s of [1, -1]) {
        let rr = r + dr * s, cc = c + dc * s;
        while (rr >= 0 && rr < OMOK && cc >= 0 && cc < OMOK && board[rr * OMOK + cc] === color) { line.push(rr * OMOK + cc); rr += dr * s; cc += dc * s; }
      }
      if (line.length >= 5) return line;
    }
    return null;
  }

  // ----- 도트 서바이버 -----
  async function survivorEnd(g) {
    if (games.get(g.id) !== g || g.status !== 'playing') return;
    const now = Date.now();
    const rows = g.players.map((p) => {
      const s = g.st.stats[p];
      const time = s.alive ? Math.min(SURVIVE_MS, now - g.st.startAt) : s.time;
      return { p, time, kills: s.kills, clear: s.alive };
    }).sort((a, b) => b.time - a.time || b.kills - a.kills);
    const parts = [];
    for (const [i, r] of rows.entries()) parts.push(`${i + 1}등 ${await d.nickOf(r.p)} (${r.clear ? '끝까지 생존!' : fmtSec(r.time) + ' 생존'} · 처치 ${r.kills})`);
    await finish(g, `👾 도트 서바이버 결과 — ${parts.join(' / ')}`);
  }

  // ----- 체스 -----
  function startAi(g, m) {
    g.ai = aiLevel(m.level);
    const white = m.col === 'w' || (m.col !== 'b' && Math.random() < 0.5);
    g.players = white ? [g.hostId, 0] : [0, g.hostId];
    return start(g);
  }
  async function chessMove(g, who, mv, promo) {
    g.st.s = Chess.apply(g.st.s, mv, String(promo || 'q'));
    g.st.last = { from: mv.from, to: mv.to };
    g.st.check = Chess.inCheck(g.st.s, g.st.s.turn);
    const st = Chess.status(g.st.s), vs = g.ai ? ` · AI(${CHESS_AI[g.ai]})와 대결` : '';
    if (st === 'mate') return finish(g, `♟️ 체스: ${await nameIn(g, who)} ${who ? '님 ' : ''}승리! (체크메이트, ${Math.ceil(g.st.s.moves / 2)}수${who ? vs : ''})`);
    if (st !== 'play') return finish(g, `♟️ 체스: 무승부! (${{ stalemate: '스테일메이트', draw50: '50수 규칙', material: '기물 부족' }[st]}${vs})`);
    return broadcast(g);
  }

  // ----- 동작 처리 -----
  async function handle(uid, convId, m) {
    const conv = await d.convOf(convId);
    if (!conv || conv.kind !== 'room' || conv.visibility !== 'public') return err(uid, '미니게임은 오픈채팅방에서만 할 수 있어요.');
    const a = m.action;
    if (a === 'list') {
      return d.sendTo(uid, { type: 'game_list', convId, games: [...games.values()].filter((g) => g.convId === convId).map(view) });
    }
    if (a === 'create') {
      const T = TYPES[m.kind];
      if (!T) return;
      const mine = [...games.values()].filter((g) => g.convId === convId && g.status !== 'done');
      if (mine.length >= MAX_PER_ROOM) return err(uid, `한 방에서는 게임을 ${MAX_PER_ROOM}개까지 열 수 있어요.`);
      if (m.kind === 'word' && await d.mutedLeft(convId, uid)) return err(uid, '침묵의 심판 중에는 끝말잇기를 열 수 없어요.');
      const g = { id: seq++, convId, type: m.kind, hostId: uid, players: [uid], status: 'lobby', createdAt: Date.now() };
      if (m.kind === 'kart') g.opt = { mode: m.mode === 'speed' ? 'speed' : 'item', track: Math.max(-1, Math.min(KartMap.TRACKS.length - 1, Math.trunc(Number(m.track)) || 0)), ranked: !!m.ranked, team: !!m.team, boat: !!m.boat && !m.ranked };
      if (m.kind === 'kart') await lookIn(g, uid);
      if (m.kind === 'spy') { g.opt = SpyMap.cleanOpt(m.opt); g.pos = {}; seatIn(g, uid); }
      games.set(g.id, g);
      if (m.kind === 'chess' && m.ai) { await startAi(g, { level: m.ai, col: m.col }); return d.sendTo(uid, { type: 'game_open', id: g.id }); }
      await broadcast(g);
      d.sendTo(uid, { type: 'game_open', id: g.id });
      await say(g, `🎮 ${await d.nickOf(uid)} 님이 ${T.icon} ${T.name} 게임을 열었어요! 위쪽 🎮 버튼에서 참여할 수 있어요.`);
      return;
    }
    if (a === 'quick') { // 카트 랭크전 바로 시작: 기다리는 방이 있으면 들어가고, 없으면 새로 열어요. 10초 뒤 남은 자리는 AI가 채워요
      if (m.kind !== 'kart') return;
      const mode = m.mode === 'speed' ? 'speed' : 'item', open = [...games.values()].filter((g) => g.convId === convId && g.type === 'kart' && g.status === 'lobby');
      const mine = open.find((g) => g.goAt && g.players.includes(uid)), q = mine || open.find((g) => g.goAt && g.opt.mode === mode && g.players.length < TYPES.kart.max);
      if (q) { if (!mine) await handle(uid, convId, { action: 'join', id: q.id }); if (q.players.includes(uid)) d.sendTo(uid, { type: 'game_open', id: q.id }); return; }
      if ([...games.values()].filter((g) => g.convId === convId && g.status !== 'done').length >= MAX_PER_ROOM) return err(uid, `한 방에서는 게임을 ${MAX_PER_ROOM}개까지 열 수 있어요.`);
      const g = { id: seq++, convId, type: 'kart', hostId: uid, players: [uid], status: 'lobby', createdAt: Date.now(), opt: { mode, track: -1, ranked: true, team: false, boat: false }, goAt: Date.now() + QUICK };
      games.set(g.id, g); g.timer = setTimeout(() => { if (games.get(g.id) === g && g.status === 'lobby') start(g).catch(() => {}); }, QUICK);
      await lookIn(g, uid); await broadcast(g); d.sendTo(uid, { type: 'game_open', id: g.id });
      return say(g, `🏆 ${await d.nickOf(uid)} 님이 랭크전 상대를 찾고 있어요! 카트 로비에서 "랭크전"을 누르면 같이 달려요.`);
    }
    const g = games.get(Number(m.id));
    if (!g || g.convId !== convId) return err(uid, '게임을 찾을 수 없어요.');
    const T = TYPES[g.type];
    const me = g.players.includes(uid);

    if (a === 'join') {
      if (g.status !== 'lobby') return err(uid, '이미 시작한 게임이에요.');
      if (me) return;
      if (g.players.length >= T.max) return err(uid, '자리가 다 찼어요.');
      if (g.type === 'word' && await d.mutedLeft(convId, uid)) return err(uid, '침묵의 심판 중에는 끝말잇기에 참여할 수 없어요.');
      g.players.push(uid);
      if (g.type === 'spy') seatIn(g, uid);
      if (g.type === 'kart') await lookIn(g, uid);
      if (T.min === 2 && T.max === 2) return start(g); // 1:1 게임은 두 명이 모이면 바로 시작
      return broadcast(g);
    }
    if (a === 'ai') {
      if (g.type !== 'chess' || g.hostId !== uid || g.status !== 'lobby' || g.players.length !== 1) return;
      return startAi(g, m);
    }
    if (a === 'opt' && g.type === 'spy') { // 밤의 학교 방 설정: 방장만, 대기실에서만
      if (g.hostId !== uid || g.status !== 'lobby') return;
      g.opt = SpyMap.cleanOpt(m.opt, g.opt); return broadcast(g);
    }
    if (a === 'color') { // 대기실에서 색 고르기
      if (g.type !== 'spy' || !me || g.status !== 'lobby' || !SpyMap.COLORS.some((c) => c.id === m.c)) return;
      const c = spy.pickColors(g); if (c[uid] === m.c) return;
      if (Object.values(c).includes(m.c)) return err(uid, '다른 친구가 쓰고 있는 색이에요.');
      c[uid] = m.c; return broadcast(g);
    }
    if (a === 'again') { // 끝난 판의 '다시 하기': 먼저 누른 사람이 같은 설정으로 새 방을 열고, 나머지는 그 방으로 들어가요
      if (g.type !== 'spy' || g.status !== 'done' || !me) return;
      const n = games.get(g.next);
      if (n && n.status === 'lobby') { if (!n.players.includes(uid)) { if (g.colors && g.colors[uid] && !Object.values(n.colors || {}).includes(g.colors[uid])) (n.colors = n.colors || {})[uid] = g.colors[uid]; await handle(uid, convId, { action: 'join', id: n.id }); } if (n.players.includes(uid)) d.sendTo(uid, { type: 'game_open', id: n.id }); return; }
      if ([...games.values()].filter((x) => x.convId === convId && x.status !== 'done').length >= MAX_PER_ROOM) return err(uid, `한 방에서는 게임을 ${MAX_PER_ROOM}개까지 열 수 있어요.`);
      const q = { id: seq++, convId, type: 'spy', hostId: uid, players: [uid], status: 'lobby', createdAt: Date.now(), opt: { ...g.opt }, pos: {}, colors: g.colors && g.colors[uid] ? { [uid]: g.colors[uid] } : {} };
      seatIn(q, uid); g.next = q.id; games.set(q.id, q); await broadcast(q);
      return d.sendTo(uid, { type: 'game_open', id: q.id });
    }
    if (a === 'opt') {
      if (g.type !== 'kart' || g.hostId !== uid || g.status !== 'lobby' || g.goAt) return;
      if (m.mode === 'item' || m.mode === 'speed') g.opt.mode = m.mode;
      if (m.track != null) g.opt.track = Math.max(-1, Math.min(KartMap.TRACKS.length - 1, Math.trunc(Number(m.track)) || 0));
      if (m.ranked != null) { g.opt.ranked = !!m.ranked; if (g.opt.ranked) g.opt.boat = false; } // 랭크전은 카트로만 달려요
      if (m.boat != null) g.opt.boat = !!m.boat && !g.opt.ranked;
      if (m.team != null) { g.opt.team = !!m.team; g.teams = null; }
      return broadcast(g);
    }
    if (a === 'team' || a === 'mix') { // 팀 바꾸기(내 팀만) · 팀 섞기(방장)
      if (g.type !== 'kart' || !g.opt.team || g.status !== 'lobby' || !me) return;
      if (a === 'mix') { if (g.hostId !== uid) return; g.teams = {}; shuffle(g.players.slice()).forEach((u, i) => { g.teams[u] = i % 2; }); return broadcast(g); }
      const to = m.t ? 1 : 0, t = teamsOf(g);
      if (t[uid] === to) return;
      if (teamCount(g)[to] >= 4) return err(uid, '그 팀은 자리가 다 찼어요. (한 팀 4명)');
      t[uid] = to; return broadcast(g);
    }
    if (a === 'look') { if (g.type !== 'kart' || g.status !== 'lobby' || !me) return; await lookIn(g, uid); return broadcast(g); } // 방에 있는 동안 카트를 바꿨어요
    if (a === 'invite') { // 접속한 친구에게 바로 초대 보내기
      if ((g.type !== 'kart' && g.type !== 'spy') || !me) return;
      const to = Number(m.uid);
      if (g.status !== 'lobby') return err(uid, '이미 시작한 게임이에요.');
      if (!Number.isInteger(to) || to === uid || g.players.includes(to)) return;
      if (g.players.length >= T.max) return err(uid, '자리가 다 찼어요.');
      if (!d.isOnline(to)) return err(uid, '지금 디톡에 없는 친구예요.');
      const k = uid + '>' + to;
      if (Date.now() - (invT.get(k) || 0) < 8000) return err(uid, '방금 초대했어요. 조금만 기다려 주세요.');
      if (await d.isBlocked(uid, to) || await d.isBlocked(to, uid)) return err(uid, '지금은 초대할 수 없는 친구예요.');
      if (invT.size > 5000) invT.clear();
      invT.set(k, Date.now());
      const kind = g.type === 'spy' ? 'game_spyinv' : 'game_kartinv';
      d.sendTo(to, { type: kind, id: g.id, convId, uid, nick: await d.nickOf(uid), opt: g.opt, n: g.players.length });
      return d.sendTo(uid, { type: kind + 'ok', id: g.id, uid: to });
    }
    if (a === 'start') {
      if (g.hostId !== uid || g.status !== 'lobby') return;
      if (g.players.length < T.min) return err(uid, `${T.min}명 이상 모여야 시작할 수 있어요.`);
      if (g.type === 'kart' && g.opt.team && !g.opt.ranked) { // 랭크전은 모자란 자리를 AI가 채워요
        const n = teamCount(g);
        if (!n[0] || !n[1]) return err(uid, '팀전은 레드 팀과 블루 팀에 한 명씩은 있어야 해요.');
      }
      return start(g);
    }
    if (a === 'cancel') {
      if (g.hostId !== uid && g.status !== 'done') return err(uid, '게임을 연 사람만 닫을 수 있어요.');
      if (g.status === 'playing' && g.type !== 'survivor') return err(uid, '진행 중에는 기권으로 끝내 주세요.');
      return remove(g);
    }
    if (a === 'leave' || a === 'resign') {
      if (!me) return;
      if (g.status === 'lobby') {
        g.players = g.players.filter((p) => p !== uid);
        if (!g.players.length) return remove(g);
        if (g.hostId === uid) g.hostId = g.players[0];
        return broadcast(g);
      }
      if (g.status !== 'playing') return;
      if (g.type === 'omok' || g.type === 'chess') {
        const other = g.players.find((p) => p !== uid);
        return finish(g, `${T.icon} ${T.name}: ${await d.nickOf(uid)} 님 기권, ${await nameIn(g, other)} ${other ? '님 ' : ''}승리!`);
      }
      if (g.type === 'word') return g.st.alive.includes(uid) ? eliminate(g, uid, '기권') : undefined;
      if (g.type === 'spy') return spy.leave(g, uid);
      if (g.type === 'kart') return kart.leave(g, uid);
      if (g.type === 'survivor') {
        const s = g.st.stats[uid];
        if (s.alive) { s.alive = false; s.time = Math.min(SURVIVE_MS, Date.now() - g.st.startAt); }
        await broadcast(g);
        if (g.players.every((p) => !g.st.stats[p].alive)) return survivorEnd(g);
        return;
      }
    }
    if (g.status !== 'playing' || !me) {
      if (g.type === 'spy' && me && a === 'sync' && g.st) return spy.action(g, uid, m);
      if (g.type === 'kart' && me && a === 'sync' && g.st) return kart.action(g, uid, m);
      return;
    }
    if (g.type === 'spy') return spy.action(g, uid, m);
    if (g.type === 'kart') return kart.action(g, uid, m);

    if (g.type === 'omok' && a === 'move') {
      const i = Number(m.i);
      if (g.players[g.st.turn] !== uid) return err(uid, '상대 차례예요.');
      if (!Number.isInteger(i) || i < 0 || i >= OMOK * OMOK || g.st.board[i]) return;
      const color = g.st.turn + 1;
      g.st.board[i] = color; g.st.last = i;
      const line = five(g.st.board, i, color);
      if (line) { g.st.win = line; return finish(g, `⚫ 오목: ${await d.nickOf(uid)} 님 승리! (${color === 1 ? '흑' : '백'}, ${g.st.board.filter(Boolean).length}수)`); }
      if (g.st.board.every(Boolean)) return finish(g, '⚫ 오목: 무승부!');
      g.st.turn = 1 - g.st.turn;
      return broadcast(g);
    }
    if (g.type === 'chess' && a === 'move') {
      const s = g.st.s;
      if ((s.turn === 'w' ? g.st.white : g.st.black) !== uid) return err(uid, '상대 차례예요.');
      const mv = Chess.legal(s, Number(m.from)).find((x) => x.to === Number(m.to));
      if (!mv) return err(uid, '둘 수 없는 수예요.');
      return chessMove(g, uid, mv, m.promo);
    }
    // AI가 고른 수: 그 판을 두는 사람의 기기가 보내요. 규칙에 맞고 지금 판에 대한 수일 때만 받아요
    if (g.type === 'chess' && a === 'aimove') {
      const s = g.st.s;
      if (!g.ai || (s.turn === 'w' ? g.st.white : g.st.black) !== 0 || Number(m.at) !== s.moves) return;
      const mv = Chess.legal(s, Number(m.from)).find((x) => x.to === Number(m.to));
      return mv && chessMove(g, 0, mv, m.promo);
    }
    if (g.type === 'word' && a === 'move') {
      if (g.st.turn !== uid) return err(uid, '내 차례가 아니에요.');
      if (await d.mutedLeft(convId, uid)) return err(uid, '침묵의 심판 중이라 단어를 낼 수 없어요.');
      const w = String(m.word || '').trim();
      const why = checkWord(g, w);
      if (why) return err(uid, why);
      g.st.words.push({ uid, w });
      g.st.turn = nextAlive(g, uid);
      wordTimer(g);
      return broadcast(g);
    }
    if (g.type === 'survivor' && a === 'tick') {
      const s = g.st.stats[uid];
      const now = Date.now();
      if (!s.alive || now < g.st.startAt || (s.at && now - s.at < 90)) return;
      s.at = now;
      const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
      s.x = num(m.x, -1e5, 1e5); s.y = num(m.y, -1e5, 1e5);
      s.hp = num(m.hp, 0, 1000); s.lvl = num(m.lvl, 1, 999); s.kills = Math.max(s.kills, num(m.kills, 0, 1e5));
      const tick = { type: 'game_tick', id: g.id, uid, x: s.x, y: s.y, hp: s.hp, lvl: s.lvl, kills: s.kills };
      d.sendMany(g.players.filter((p) => p !== uid), tick);
      if (m.dead) {
        s.alive = false; s.hp = 0;
        s.time = Math.min(SURVIVE_MS, now - g.st.startAt);
        await broadcast(g);
        if (g.players.every((p) => !g.st.stats[p].alive)) await survivorEnd(g);
      } else if (now >= g.st.endAt) await survivorEnd(g);
    }
  }

  // 방에서 나가거나 내보내진 사람은 게임에서도 빠져요
  async function onLeave(convId, uid) {
    for (const g of [...games.values()]) {
      if (g.convId !== convId || !g.players.includes(uid)) continue;
      await handle(uid, convId, { action: 'leave', id: g.id }).catch(() => {});
    }
  }
  // 밤의 학교·레이서 이동 메시지는 1초에 열 번 넘게 와요 — DB를 거치지 않고 게임 참가자인지만 보고 바로 처리해요
  function fast(uid, m) {
    const g = games.get(Number(m.id));
    if (g && g.type === 'spy' && g.status === 'lobby' && g.convId === Number(m.convId) && g.players.includes(uid)) return stroll(g, uid, m);
    if (!g || (g.type !== 'spy' && g.type !== 'kart') || g.status !== 'playing' || g.convId !== Number(m.convId) || !g.players.includes(uid)) return;
    (g.type === 'spy' ? spy : kart).action(g, uid, m).catch(() => {});
  }
  // 레이서·밤의 학교 방에서 기다리다가 디톡을 꺼 버린 사람은 45초 뒤에 자리를 비워요 (빈 방이 목록에 남지 않게)
  function offline(uid) {
    if (![...games.values()].some((g) => (g.type === 'kart' || g.type === 'spy') && g.status === 'lobby' && g.players.includes(uid))) return;
    setTimeout(() => {
      if (d.isOnline(uid)) return;
      for (const g of [...games.values()]) if ((g.type === 'kart' || g.type === 'spy') && g.status === 'lobby' && g.players.includes(uid)) handle(uid, g.convId, { action: 'leave', id: g.id }).catch(() => {});
    }, FAST ? 300 : 45000).unref();
  }
  return { handle, onLeave, offline, fast, dueum, TYPES };
};
