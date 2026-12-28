'use strict';
// ♟️ 디톡 전략전 서버: 방 만들기, 라운드 진행, 기록. 규칙과 전투 계산은 public/tactic-sim.js에 있어요
const crypto = require('node:crypto'), { Game } = require('./public/tactic-sim.js');
const SCHEMA = 'CREATE TABLE IF NOT EXISTS tac_rank (user_id INTEGER PRIMARY KEY, pts INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, top4 INTEGER NOT NULL DEFAULT 0);';
const PTS = { solo: [15, 9, 6, 3, 0, 0, 0, 0], multi: [40, 26, 16, 8, -4, -10, -15, -20] };
const mkCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...crypto.randomBytes(5)].map((x) => A[x % A.length]).join(''); };

module.exports = function createTactic({ client, run, all, get, sendTo, nickOf: findNick, isOnline = () => false, fast = Number(process.env.TAC_FAST) || 1 }) {
  const init = () => client.executeMultiple(SCHEMA), S = (uid, o) => sendTo(uid, { type: 'tac', ...o }), rooms = new Map(), inRoom = new Map(), names = new Map(), nickOf = (id) => names.get(id) || '친구', MAXR = 40;
  const human = (r) => r.g.p.filter((p) => !p.bot && !p.gone), pOf = (r, uid) => r.g && r.g.p.find((p) => p.uid === uid && !p.gone);
  const info = (r) => ({ code: r.code, host: r.host, hard: r.hard, us: r.us.map((id) => ({ id, nick: nickOf(id) })), on: !!r.g });
  const opens = () => [...rooms.values()].filter((r) => !r.g && !r.solo && r.us.length < 8).slice(0, 20).map((r) => ({ code: r.code, nick: nickOf(r.host), n: r.us.length }));
  const tell = (r) => { for (const id of r.us) S(id, { a: 'room', room: info(r) }); };
  const seat = (u) => u && { uid: u.uid, id: u.id, star: u.star, items: u.items, c: u.c, r: u.r };
  function state(r, p) { const g = r.g; return { a: 'st', phase: r.phase, left: Math.max(0, r.end - Date.now()), round: g.round, creep: g.creep(), solo: r.solo, you: p.i, me: { gold: p.gold, lv: p.lv, xp: p.xp, hp: p.hp, streak: p.streak, lock: p.lock, shop: p.shop, items: p.items, pay: p.pay, pick: p.pick, ready: !!p.ready, bench: p.bench.map(seat), board: p.board.map(seat) }, ps: g.p.map((q) => ({ i: q.i, name: q.name, bot: q.bot, hp: q.hp, lv: q.lv, dead: q.dead, gone: !!q.gone, lost: q.lost || 0 })) }; }
  const push = (r, p) => S(p.uid, state(r, p));
  const wire = (x, p) => ({ a: 'fight', seed: x.seed, A: x.A, B: x.B, flip: x.a !== p, foe: x.b ? (x.a === p ? x.b : x.a).name : null, ghost: !!x.ghost, t: x.t });

  // ---------- 라운드 ----------
  const timer = (r, ms, fn) => { clearTimeout(r.t); r.end = Date.now() + ms; r.t = setTimeout(() => { try { fn(); } catch (e) { console.error('전략전:', e.message); shut(r); } }, ms / fast); if (r.t.unref) r.t.unref(); };
  const alone = (r) => human(r).filter((p) => !p.dead && isOnline(p.uid)).length === 0;
  function prep(r) { r.phase = 'prep'; for (const p of human(r)) p.ready = false; timer(r, r.solo ? 120e3 : r.g.round < 3 ? 30e3 : 38e3, () => battle(r)); for (const p of human(r)) push(r, p); }
  function battle(r) {
    if (r.phase !== 'prep') return; if (alone(r)) { r.idle = (r.idle || 0) + 1; if (r.idle > 5) { for (const p of human(r)) quit(r, p); return; } return timer(r, 30e3, () => battle(r)); } r.idle = 0; // 아무도 없으면 잠깐 기다려요
    r.phase = 'fight'; r.g.start(); r.at = Date.now(); const L = human(r).filter((p) => !p.dead), T = Math.max(...L.map((p) => r.g.fightOf(p).t)); timer(r, (T + 3.6) * 1000, () => after(r)); for (const p of L) { S(p.uid, wire(r.g.fightOf(p), p)); push(r, p); }
  }
  function after(r) { const live = human(r).filter((p) => !p.dead); r.g.finish(); for (const p of live) if (p.dead) end(r, p); if (!human(r).some((p) => !p.dead)) return shut(r); prep(r); }
  function end(r, p) {
    const uid = p.uid, rank = p.dead, many = r.start > 1, d = (many ? PTS.multi : PTS.solo)[rank - 1]; inRoom.delete(p.uid); p.gone = true; r.us = r.us.filter((x) => x !== p.uid);
    run('INSERT INTO tac_rank (user_id, pts, games, wins, top4) VALUES (?,?,1,?,?) ON CONFLICT(user_id) DO UPDATE SET pts = MAX(0, pts + ?), games = games + 1, wins = wins + excluded.wins, top4 = top4 + excluded.top4', [uid, Math.max(0, d), rank === 1 ? 1 : 0, rank < 5 ? 1 : 0, d]).then(() => S(uid, { a: 'end', rank, d, round: r.g.round, board: p.board.map(seat), ps: r.g.p.map((q) => ({ i: q.i, name: q.name, dead: q.dead, hp: q.hp })) })).catch((e) => console.error('전략전 기록:', e.message));
  }
  // 하다가 나가면 지금 남은 사람 중 꼴찌로 끝나고, 자리는 로봇이 이어받아요
  function quit(r, p) { if (!p.dead) p.dead = r.g.live().length; const rank = p.dead; end(r, p); p.dead = 0; p.bot = true; p.uid = null; p.name += ' (로봇)'; p.pick = null; p.rank = rank; if (!human(r).some((x) => !x.dead)) shut(r); }
  function shut(r) { clearTimeout(r.t); rooms.delete(r.code); for (const id of r.us) if (inRoom.get(id) === r.code) inRoom.delete(id); }
  function begin(r) { r.start = r.us.length; r.g = new Game(crypto.randomInt(2 ** 31), { humans: r.us.map((uid) => ({ uid, name: nickOf(uid) })), hard: r.hard }); prep(r); }
  function out(uid) { const r = rooms.get(inRoom.get(uid)); if (!r) return inRoom.delete(uid); const p = pOf(r, uid); if (p) return quit(r, p); inRoom.delete(uid); r.us = r.us.filter((x) => x !== uid); if (!r.us.length) return shut(r); if (r.host === uid) r.host = r.us[0]; tell(r); }
  function make(uid, solo, hard) { if (rooms.size >= MAXR) return S(uid, { a: 'no', m: '지금은 방이 꽉 찼어요. 조금 뒤에 다시 해 주세요.' }); out(uid); let code; do code = mkCode(); while (rooms.has(code)); const r = { code, host: uid, us: [uid], solo, hard: hard ? 1 : 0 }; rooms.set(code, r); inRoom.set(uid, code); return r; }

  const ACT = {
    buy: (g, p, m) => g.buy(p, m.i | 0) || '자리가 없거나 돈이 부족해요.', roll: (g, p) => g.roll(p) || '돈이 부족해요.', xp: (g, p) => g.study(p) || '돈이 부족해요.', lock: (g, p) => { p.lock = !p.lock; return true; }, pick: (g, p, m) => g.choose(p, String(m.k)),
    sell: (g, p, m, fight) => { const u = unit(g, p, m.u); return u && !(fight && p.board.includes(u)) && g.sell(p, u); },
    move: (g, p, m, fight) => { const u = unit(g, p, m.u), n = (v) => Number.isInteger(v), to = m.to || {}; if (!u || !(n(to.b) || (n(to.c) && n(to.r)))) return false; if (fight && (p.board.includes(u) || !n(to.b))) return '전투가 끝나면 옮길 수 있어요.'; return g.move(p, u, n(to.b) ? { b: to.b } : { c: to.c, r: to.r }) || (p.board.length >= p.lv ? `레벨 ${p.lv}이라 ${p.lv}명까지 올릴 수 있어요.` : false); },
    equip: (g, p, m) => { const u = unit(g, p, m.u); return u && (g.equip(p, m.i | 0, u) || '도구는 2개까지 끼울 수 있어요.'); }, auto: (g, p, m, fight) => { if (fight) return '전투가 끝나면 할 수 있어요.'; g.arrange(p); return true; }
  };
  const unit = (g, p, id) => g.all(p).find((u) => u.uid === id);
  async function ws(uid, m) {
    if (!names.has(uid) || m.a === 'hi') names.set(uid, await findNick(uid));
    const r = rooms.get(inRoom.get(uid)), a = String(m.a);
    if (a === 'hi') { if (r && r.g) { const p = pOf(r, uid); if (p) { if (r.phase === 'fight') S(uid, { ...wire(r.g.fightOf(p), p), skip: (Date.now() - r.at) / 1000 }); return push(r, p); } } S(uid, { a: 'room', room: r ? info(r) : null }); return S(uid, { a: 'open', l: opens() }); }
    if (a === 'list') return S(uid, { a: 'open', l: opens() });
    if (a === 'solo') { if (r && r.g) return; const n = make(uid, true, m.hard); if (n) begin(n); return; }
    if (a === 'make') { if (r && r.g) return; const n = make(uid, false, m.hard); if (n) tell(n); return; }
    if (a === 'join') { if (r && r.g) return; const n = rooms.get(String(m.code || '').toUpperCase().trim()); if (!n || n.solo) return S(uid, { a: 'no', m: '없는 방이에요.' }); if (n.g) return S(uid, { a: 'no', m: '이미 시작한 방이에요.' }); if (n.us.includes(uid)) return tell(n); if (n.us.length >= 8) return S(uid, { a: 'no', m: '방이 꽉 찼어요.' }); out(uid); if (!rooms.has(n.code)) return S(uid, { a: 'no', m: '없는 방이에요.' }); n.us.push(uid); inRoom.set(uid, n.code); return tell(n); }
    if (!r) return a === 'out' ? undefined : S(uid, { a: 'room', room: null });
    if (a === 'out') { out(uid); return S(uid, { a: 'room', room: null }); }
    if (!r.g) { if (r.host !== uid) return; if (a === 'hard') { r.hard = m.v ? 1 : 0; return tell(r); } if (a === 'go') return begin(r); if (a === 'inv') { const to = Number(m.uid); r.inv = r.inv || new Map(); if (!Number.isInteger(to) || r.us.includes(to) || Date.now() - (r.inv.get(to) || 0) < 8000) return; r.inv.set(to, Date.now()); S(to, { a: 'inv', code: r.code, nick: nickOf(uid) }); } return; }
    const p = pOf(r, uid); if (!p || p.dead) return;
    if (a === 'ready') { if (r.phase !== 'prep') return; p.ready = true; push(r, p); if (human(r).every((x) => x.dead || x.ready || !isOnline(x.uid))) battle(r); return; }
    if (a === 'look') { const q = r.g.p[m.i | 0]; if (q) S(uid, { a: 'look', i: q.i, name: q.name, lv: q.lv, hp: q.hp, board: q.board.map(seat) }); return; }
    if (!Object.hasOwn(ACT, a)) return; const ok = ACT[a](r.g, p, m, r.phase === 'fight'); if (typeof ok === 'string') S(uid, { a: 'no', m: ok }); push(r, p);
  }
  function drop(uid) { const r = rooms.get(inRoom.get(uid)); if (r && !r.g) out(uid); } // 경기 중에 끊기면 자리를 남겨 두고, 다시 들어오면 이어서 해요
  function routes(app, auth, wrap) { app.get('/api/tac/rank', auth, wrap(async (req, res) => { const l = await all('SELECT t.user_id AS id, t.pts, t.games, t.wins, t.top4, u.nickname AS nick FROM tac_rank t JOIN users u ON u.id = t.user_id ORDER BY t.pts DESC, t.wins DESC, t.user_id LIMIT 50'); res.json({ l, me: await get('SELECT pts, games, wins, top4 FROM tac_rank WHERE user_id = ?', [req.user.id]) || { pts: 0, games: 0, wins: 0, top4: 0 } }); })); }
  async function removeUser(t, uid) { out(uid); names.delete(uid); await t.execute({ sql: 'DELETE FROM tac_rank WHERE user_id = ?', args: [uid] }); }
  return { init, routes, ws, drop, removeUser, rooms };
};
