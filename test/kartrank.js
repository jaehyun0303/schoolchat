'use strict';
// 🏆 카트 랭크전: 배치전, 랭크, AI 레이서, 늦게 온 위치 소식
const assert = require('node:assert/strict'), { createClient } = require('@libsql/client'), K = require('../public/kartmap.js'), Bot = require('../kartbot.js');
(async () => {
  assert.deepEqual(K.TIERS.map((t) => t.name), ['브론즈', '실버', '골드', '플래티넘', '다이아', '오메가', '마스터']); assert.ok(K.TIERS.every((t, i) => !i || t.rp > K.TIERS[i - 1].rp));
  assert.equal(K.tierBar(1400).p, 0.5); assert.equal(K.tierBar(2500).n, null);
  const client = createClient({ url: ':memory:' }), all = async (s, a = []) => (await client.execute({ sql: s, args: a })).rows, get = async (s, a) => (await all(s, a))[0], run = all;
  await client.executeMultiple("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, nickname TEXT); INSERT INTO users VALUES (1,'a','가'),(2,'b','나'),(3,'c','다'),(9,'old','옛');");
  // 예전 표(place 칸이 없던 때)에서 넘어오기
  await client.executeMultiple("CREATE TABLE kart_profile (user_id INTEGER PRIMARY KEY, coins INTEGER NOT NULL DEFAULT 0, gems INTEGER NOT NULL DEFAULT 0, equipped TEXT NOT NULL DEFAULT 'basic', rp INTEGER NOT NULL DEFAULT 1000, best_rp INTEGER NOT NULL DEFAULT 1000, ranked_games INTEGER NOT NULL DEFAULT 0, ranked_wins INTEGER NOT NULL DEFAULT 0, races INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, daily_day TEXT NOT NULL DEFAULT '', solo_day TEXT NOT NULL DEFAULT '', solo_n INTEGER NOT NULL DEFAULT 0); INSERT INTO kart_profile (user_id, rp, best_rp, ranked_games, ranked_wins) VALUES (9, 1230, 1230, 7, 1);");
  const shop = require('../kartshop.js')({ client, get, run, all }); await shop.init(); await shop.init();
  assert.equal((await shop.pub(9)).tier, '실버', '예전에 5판 넘게 달린 사람은 배치전을 안 해도 돼요'); assert.equal((await shop.pub(1)).tier, null);
  const race = (uid, rank, rp, n = 6) => shop.reward(Array.from({ length: n }, (_, i) => (i + 1 === rank ? { uid, rank, time: 90000 } : { uid: -1 - i, rank: i + 1, time: 90000, bot: rp })), true);
  let r; for (let i = 1; i <= 5; i++) { r = (await race(1, 1, 1000 + (i - 1) * 100))[1]; assert.equal(r.place, i); assert.equal(!!r.done, i === 5); assert.equal(r.tierUp, null); }
  assert.equal(r.tier, '골드'); assert.ok(r.rp <= K.PLACE_MAX && K.tierOf(K.PLACE_MAX).name === '골드', '배치전으로는 골드까지'); assert.ok(r.gems >= 100, '새 랭크 두 개 첫 달성'); assert.equal(Object.keys(await race(1, 3, 1500)).join(), '1', 'AI는 보상이 없어요');
  for (let i = 0; i < 5; i++) r = (await race(2, 6, 500))[2]; assert.equal(r.tier, '브론즈'); assert.ok(r.rp >= 0 && r.rp < 700);
  for (let i = 0; i < 5; i++) r = (await race(3, i % 2 ? 3 : 4, 1000))[3]; assert.equal(r.tier === '실버' || r.tier === '브론즈', true); assert.ok(Math.abs(r.rp - 1000) < 60, '중간이면 그대로');
  await run("INSERT INTO users VALUES (4,'d','라'),(5,'e','마')"); for (let i = 0; i < 5; i++) r = (await race(4, 2, 1400))[4]; assert.equal(r.tier, '브론즈', '한 번도 못 이기면 2등만 해도 브론즈'); assert.equal(r.rp, K.PLACE_ZERO);
  await shop.profile?.(5); await shop.pub(5); await run('UPDATE kart_profile SET rp = 1420, best_rp = 1420, place = 5, ranked_games = 5, ranked_wins = 0 WHERE user_id = 5'); const keep = (await shop.pub(1)).rp; await shop.init(); assert.equal((await shop.pub(5)).tier, '브론즈', '0승 골드는 내려가요'); assert.equal((await shop.pub(1)).rp, keep, '이긴 사람은 그대로');
  const before = (await shop.pub(1)).rp; r = (await race(1, 1, before))[1]; assert.ok(r.drp >= 15 && r.drp <= 25, '배치전 뒤에는 조금씩'); assert.equal(r.gems, 0, 'AI만 이겨서는 젬이 없어요'); assert.equal(r.coins, Math.round((30 + 75 + 30) * 0.75));
  await run('UPDATE kart_profile SET rp = 1999 WHERE user_id = 1'); r = (await race(1, 1, 1999))[1]; assert.equal(r.tierUp, '오메가'); assert.ok(r.gems >= 50); r = (await race(1, 6, 2019))[1]; assert.equal(r.tier, '다이아', '지면 내려가기도 해요'); r = (await race(1, 1, 1999))[1]; assert.equal(r.gems, 0, '첫 달성 보상은 한 번만');

  // AI: 가짜 시계로 달려 봐요
  assert.equal(Bot.make(1, 1000, null).length, 5); assert.equal(Bot.make(7, 1000, null).length, 0); assert.deepEqual(Bot.make(3, 1000, [2, 1]).map((b) => b.team), [0, 1, 1]); assert.equal(Bot.make(5, 1000, [4, 1]).length, 3);
  const real = [Date.now, setInterval, setTimeout, clearInterval, clearTimeout]; let clk = 1e6, iv = [], to = []; Date.now = () => clk; global.setInterval = (f) => iv.push(f); global.clearInterval = () => { iv = []; }; global.setTimeout = (f, ms) => { to.push([clk + ms, f]); return 0; }; global.clearTimeout = () => {};
  const sim = async (rp, mode, track, me) => {
    iv = []; to = []; let out = null, res = null; const sent = [], kart = require('../kart.js')({ sendMany: (u, o) => { assert.ok(u.every((x) => x > 0), 'AI에게는 안 보내요'); sent.push(o); }, sendTo: (u, o) => sent.push({ to: u, ...o }), nickOf: async (u) => 'n' + u }, { reward: async (x, ranked) => { res = x; assert.ok(ranked); return {}; }, finish: async (g, t) => { out = t; } });
    const g = { id: 1, type: 'kart', players: [1], opt: { ranked: true, mode, track }, avg: rp }; kart.start(g); const st = g.st, T = K.track(track); assert.equal(st.all.length, 6);
    for (let n = 0; n < 9000 && st.phase !== 'end'; n++) { clk += 66; for (const x of to.filter((q) => q[0] <= clk)) { to.splice(to.indexOf(x), 1); x[1](); } for (const f of iv.slice()) f(); if (me) await me(kart, g, T); for (const u of st.all) { const p = st.P[u]; assert.ok([p.x, p.y, p.z, p.yaw, p.dist].every(Number.isFinite)); if (p.bot) assert.ok(Math.abs(K.nearest(T, p.x, p.z, p.idx, 10).lat) <= T.half, '길 안으로만 달려요'); } }
    for (let i = 0; i < 20 && !out; i++) await Promise.resolve(); return { st, res, out, T, sent };
  };
  const avg = {}; for (const rp of [500, 1000, 1800]) { const a = await sim(rp, 'item', 0), b = await sim(rp, 'speed', 5), v = (o) => { const t = o.st.all.filter((u) => u < 0 && o.st.P[u].fin).map((u) => o.st.P[u].fin / 1000).sort((x, y) => x - y); assert.ok(t.length >= 3, 'AI가 끝까지 달려요'); return o.st.laps * o.T.len / t[0]; }; avg[rp] = (v(a) + v(b)) / 2; assert.ok(a.sent.some((x) => x.k === 'box')); }
  assert.ok(avg[500] < avg[1000] && avg[1000] < avg[1800], '랭크가 높으면 빨라요'); assert.ok(avg[500] > 22 && avg[1800] < 38, JSON.stringify(avg));
  // 와이파이가 막혔다가 한꺼번에 와도 되돌리지 않고, 너무 빠른 건 여전히 막아요
  const bunch = (v) => { let fi = null, k = 0, q = []; return async (kart, g, T) => { const st = g.st, p = st.P[1]; if (st.phase !== 'race') return; if (fi == null) fi = T.N + p.dist; fi += v * 0.066 / K.STEP; const a = K.at(T, fi, 0); q.push({ action: 'mv', x: a.x, y: a.y, z: a.z, yaw: a.yaw, spd: v, f: 0 }); if (++k % 8 === 0) { for (const m of q) await kart.action(g, 1, m); q = []; } }; };
  let o = await sim(1000, 'speed', 0, bunch(38)); assert.equal(o.sent.filter((x) => x.type === 'game_kartpos').length, 0, '되돌림 없음'); assert.ok(o.st.P[1].fin); assert.equal(o.res.length, 6); assert.ok(o.res.every((x) => x.time), '사람이 끝나면 AI 기록도 채워요'); assert.match(o.out, /랭크전.*🤖/);
  o = await sim(1000, 'speed', 0, bunch(80)); assert.ok(o.sent.filter((x) => x.type === 'game_kartpos').length > 5, '너무 빠르면 막아요');
  [Date.now, global.setInterval, global.setTimeout, global.clearInterval, global.clearTimeout] = real;
  console.log('카트 랭크전 테스트 통과', JSON.stringify(avg)); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
