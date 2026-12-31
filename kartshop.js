'use strict';
// 디톡 레이서 재화·차고·랭크전 — 코인(레이스로 벌기)과 젬(유료 재화), 카트 사기·장착, 랭킹 점수(RP).
const K = require('./public/kartmap.js');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kart_profile (
  user_id INTEGER PRIMARY KEY,
  coins INTEGER NOT NULL DEFAULT 0,
  gems INTEGER NOT NULL DEFAULT 0,
  equipped TEXT NOT NULL DEFAULT 'basic',
  rp INTEGER NOT NULL DEFAULT 1000,
  best_rp INTEGER NOT NULL DEFAULT 1000,
  ranked_games INTEGER NOT NULL DEFAULT 0,
  ranked_wins INTEGER NOT NULL DEFAULT 0,
  races INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  daily_day TEXT NOT NULL DEFAULT '',
  solo_day TEXT NOT NULL DEFAULT '',
  solo_n INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS kart_profile_rp ON kart_profile(rp);
CREATE TABLE IF NOT EXISTS kart_owned (
  user_id INTEGER NOT NULL,
  kart_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kart_id)
);
CREATE TABLE IF NOT EXISTS kart_items (
  user_id INTEGER NOT NULL,
  item_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, item_id)
);`;
// 예전 DB에 없는 칸은 나중에 붙여요 (look: 꾸미기·펫 장착, settings: 조작 설정)
const ADD_COLS = ["ALTER TABLE kart_profile ADD COLUMN look TEXT NOT NULL DEFAULT '{}'", "ALTER TABLE kart_profile ADD COLUMN settings TEXT NOT NULL DEFAULT ''", 'ALTER TABLE kart_profile ADD COLUMN place INTEGER NOT NULL DEFAULT -1'];
const START = { coins: 500, gems: 30, rp: 1000 };
const SOLO_PER_DAY = 10; // 혼자 달려서 코인을 받는 횟수 (하루)
const ADMINS = new Set(['leegen']); // 관리자: 모든 카트를 가지고 있어요
const kstDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

module.exports = function createKartShop({ client, get, run, all }) {
  async function init() {
    await client.executeMultiple(SCHEMA);
    for (const sql of ADD_COLS) { try { await client.execute(sql); } catch { /* 이미 있어요 */ } }
    // place: 배치전을 몇 판 했는지. 예전에 달린 랭크전도 쳐줘요
    await run('UPDATE kart_profile SET place = MIN(?, ranked_games) WHERE place < 0', [K.PLACE]);
    // 배치전에서 한 번도 못 이기면 브론즈까지만이에요(PLACE_ZERO). 규칙이 생기기 전에 더 높이 간 기록은 처음 점수로 돌려요
    await run('UPDATE kart_profile SET rp = ?, best_rp = ? WHERE ranked_wins = 0 AND ranked_games <= ? AND rp > ?', [START.rp, START.rp, K.PLACE, K.PLACE_ZERO]);
  }
  const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
  async function items(uid) {
    if (await isAdmin(uid)) return [...K.DECOS, ...K.PETS].map((x) => x.id);
    return (await all('SELECT item_id FROM kart_items WHERE user_id = ?', [uid])).map((r) => r.item_id);
  }
  // 장착한 꾸미기·펫 (가지고 있는 것만)
  async function lookFor(uid, p) {
    p = p || await profile(uid);
    const own = new Set(await items(uid)), raw = parse(p.look, {}), look = {};
    for (const sl of K.SLOTS) if (raw[sl] && own.has(raw[sl])) look[sl] = raw[sl];
    return K.lookOf(look);
  }

  async function profile(uid) {
    let p = await get('SELECT * FROM kart_profile WHERE user_id = ?', [uid]);
    if (!p) {
      await run('INSERT OR IGNORE INTO kart_profile (user_id, coins, gems, rp, best_rp, place) VALUES (?,?,?,?,?,0)', [uid, START.coins, START.gems, START.rp, START.rp]);
      p = await get('SELECT * FROM kart_profile WHERE user_id = ?', [uid]);
    }
    return p;
  }
  const adminCache = new Map();
  async function isAdmin(uid) {
    if (!adminCache.has(uid)) { const u = await get('SELECT username FROM users WHERE id = ?', [uid]); adminCache.set(uid, !!u && ADMINS.has(String(u.username).toLowerCase())); }
    return adminCache.get(uid);
  }
  async function owned(uid) {
    if (await isAdmin(uid)) return K.KARTS.map((k) => k.id);
    return ['basic', ...(await all('SELECT kart_id FROM kart_owned WHERE user_id = ?', [uid])).map((r) => r.kart_id)];
  }
  async function pub(uid) {
    const p = await profile(uid), own = await owned(uid), look = await lookFor(uid, p);
    delete look.kart;
    return {
      coins: p.coins, gems: p.gems, equipped: own.includes(p.equipped) ? p.equipped : 'basic', owned: own,
      items: await items(uid), look, settings: parse(p.settings, null),
      admin: await isAdmin(uid) || undefined, rp: p.rp, tier: p.place < K.PLACE ? null : K.tierOf(p.rp).name, place: p.place, bestRp: p.best_rp, rankedGames: p.ranked_games, rankedWins: p.ranked_wins, races: p.races, wins: p.wins,
      rank: p.place >= K.PLACE ? (await get('SELECT COUNT(*) AS n FROM kart_profile WHERE place >= ? AND rp > ?', [K.PLACE, p.rp])).n + 1 : null
    };
  }
  // 로비에서 보이는 모습: 카트·꾸미기·레벨·티어
  async function card(uid) { const m = await pub(uid); return { look: { ...m.look, kart: m.equipped }, lv: K.levelOf(m.races, m.wins).lv, rp: m.rp, place: m.place }; }
  // 레이스를 시작할 때 각자 장착한 카트
  async function equipped(uids) {
    const out = {};
    for (const u of uids) { const m = await pub(u); out[u] = { ...m.look, kart: m.equipped }; }
    return out;
  }

  // ----- 레이스가 끝나면 보상 -----
  // results: [{ uid, rank, time, left, team?, win? }] (순위 순서). ranked: 랭크전인지. 팀전은 이긴 팀 모두가 우승이에요
  async function reward(results, ranked) {
    const n = results.length, team = n > 1 && results.some((r) => r.team != null), won = (r) => !r.left && (team ? !!r.win : r.rank === 1), day = kstDay(), out = {};
    const prof = {}, alone = ranked && results.filter((r) => r.bot == null).length < 2; // alone: AI하고만 달린 랭크전
    for (const r of results) prof[r.uid] = r.bot != null ? { rp: r.bot } : await profile(r.uid);
    // 랭크전 RP: 모든 상대와 1:1로 비교하는 엘로 방식. 나간 사람은 꼴찌로 쳐요.
    const drp = {};
    if (ranked && n >= 2) {
      for (const a of results) {
        if (a.bot != null) continue;
        const placing = prof[a.uid].place < K.PLACE, Kf = (placing ? 100 : 40) / (team ? n / 2 : n - 1); // 배치전은 두 배 반으로 크게 움직여요
        let d = 0;
        for (const b of results) {
          if (a === b || (team && a.team === b.team)) continue; // 팀전은 상대 팀하고만 비교해요
          const ra = prof[a.uid].rp, rb = prof[b.uid].rp;
          const E = 1 / (1 + 10 ** ((rb - ra) / 400));
          const S = team ? (won(a) ? 1 : 0) : a.rank < b.rank ? 1 : 0;
          d += Kf * (S - E);
        }
        d = Math.round(d);
        if ((team ? won(a) : a.rank === 1) && d < 5) d = 5; // 1등은 최소 +5
        drp[a.uid] = d;
      }
    }
    for (const r of results) {
      if (r.bot != null) continue;
      const p = prof[r.uid], rw = { coins: 0, gems: 0, notes: [] };
      if (!r.left) {
        if (n === 1) {
          const used = p.solo_day === day ? p.solo_n : 0;
          if (used < SOLO_PER_DAY) { rw.coins = r.time ? 20 : 5; await run('UPDATE kart_profile SET solo_day = ?, solo_n = ? WHERE user_id = ?', [day, used + 1, r.uid]); }
          else rw.notes.push('혼자 달리기 보상은 하루 10번까지예요');
        } else {
          rw.coins = r.time ? 30 + 15 * (n - r.rank) + (won(r) ? 30 : 0) : won(r) ? 30 : 15;
          if (ranked) rw.coins = Math.round(rw.coins * (alone ? 0.75 : 1.5)); // AI하고만 달리면 절반
        }
        const bonus = K.petEff(K.lookOf(parse(p.look, {})), ranked).coin;
        if (bonus > 0 && rw.coins > 0) { const add = Math.round(rw.coins * bonus); rw.coins += add; rw.notes.push(`🐾 펫 보너스 +${add}🪙`); }
        if (p.daily_day !== day) { rw.gems += 5; rw.notes.push('오늘의 첫 레이스 +5💎'); await run('UPDATE kart_profile SET daily_day = ? WHERE user_id = ?', [day, r.uid]); }
      }
      let rp = p.rp, tierUp = null, place = p.place, done = false;
      if (ranked && n >= 2) {
        rp = Math.max(0, p.rp + drp[r.uid]);
        if (won(r) && !alone) rw.gems += 3;
        const placing = place < K.PLACE; if (placing) { rp = Math.min(p.ranked_wins || won(r) ? Math.max(K.PLACE_MAX, p.rp) : K.PLACE_ZERO, rp); place++; done = place === K.PLACE; }
        drp[r.uid] = rp - p.rp;
        const top = place < K.PLACE ? p.best_rp : Math.max(p.best_rp, rp), n0 = K.TIERS.indexOf(K.tierOf(p.best_rp)), n1 = K.TIERS.indexOf(K.tierOf(top)); // 배치전이 끝나야 최고 기록이 돼요
        if (n1 > n0) { const g = 50 * (n1 - n0); rw.gems += g; rw.notes.push(`${K.TIERS[n1].name} 첫 달성 +${g}💎`); }
        if (!placing && K.tierOf(rp).rp > K.tierOf(p.rp).rp) tierUp = K.tierOf(rp).name;
        await run('UPDATE kart_profile SET rp = ?, best_rp = ?, place = ?, ranked_games = ranked_games + 1, ranked_wins = ranked_wins + ? WHERE user_id = ?',
          [rp, top, place, won(r) ? 1 : 0, r.uid]);
      }
      await run('UPDATE kart_profile SET coins = coins + ?, gems = gems + ?, races = races + 1, wins = wins + ? WHERE user_id = ?',
        [rw.coins, rw.gems, n > 1 && won(r) ? 1 : 0, r.uid]);
      out[r.uid] = { coins: rw.coins, gems: rw.gems, notes: rw.notes, rp: ranked && n >= 2 ? rp : null, drp: ranked && n >= 2 ? drp[r.uid] : null, tier: K.tierOf(rp).name, tierUp, ...(ranked && n >= 2 ? { place, done } : {}) };
    }
    return out;
  }

  // ----- API -----
  function routes(app, auth, wrap, bad) {
    app.get('/api/kart/me', auth, wrap(async (req, res) => res.json(await pub(req.user.id))));
    app.post('/api/kart/buy', auth, wrap(async (req, res) => {
      const k = K.KARTS.find((x) => x.id === String(req.body.kart || ''));
      if (!k || !k.price) return bad(res, '살 수 없는 카트예요.');
      const uid = req.user.id, p = await profile(uid);
      if ((await owned(uid)).includes(k.id)) return bad(res, '이미 가지고 있는 카트예요.');
      if (k.need && p.best_rp < k.need) return bad(res, `${K.tierOf(k.need).name} 랭크가 되어야 살 수 있어요.`);
      const cur = k.price.gem ? 'gems' : 'coins', cost = k.price.gem || k.price.coin;
      const r = await run(`UPDATE kart_profile SET ${cur} = ${cur} - ? WHERE user_id = ? AND ${cur} >= ?`, [cost, uid, cost]);
      if (!r.changes) return bad(res, cur === 'gems' ? '젬이 부족해요.' : '코인이 부족해요. 레이스를 달려서 모아 보세요!');
      await run('INSERT OR IGNORE INTO kart_owned (user_id, kart_id, created_at) VALUES (?,?,?)', [uid, k.id, Date.now()]);
      await run('UPDATE kart_profile SET equipped = ? WHERE user_id = ?', [k.id, uid]);
      res.json(await pub(uid));
    }));
    app.post('/api/kart/equip', auth, wrap(async (req, res) => {
      const id = String(req.body.kart || '');
      if (!(await owned(req.user.id)).includes(id)) return bad(res, '가지고 있지 않은 카트예요.');
      await profile(req.user.id);
      await run('UPDATE kart_profile SET equipped = ? WHERE user_id = ?', [id, req.user.id]);
      res.json(await pub(req.user.id));
    }));
    // 꾸미기·펫 사기
    app.post('/api/kart/item/buy', auth, wrap(async (req, res) => {
      const it = K.shopItem(String(req.body.item || ''));
      if (!it) return bad(res, '살 수 없는 물건이에요.');
      const uid = req.user.id;
      await profile(uid);
      if ((await items(uid)).includes(it.id)) return bad(res, '이미 가지고 있어요.');
      const cur = it.price.gem ? 'gems' : 'coins', cost = it.price.gem || it.price.coin;
      const r = await run(`UPDATE kart_profile SET ${cur} = ${cur} - ? WHERE user_id = ? AND ${cur} >= ?`, [cost, uid, cost]);
      if (!r.changes) return bad(res, cur === 'gems' ? '젬이 부족해요.' : '코인이 부족해요. 레이스를 달려서 모아 보세요!');
      await run('INSERT OR IGNORE INTO kart_items (user_id, item_id, created_at) VALUES (?,?,?)', [uid, it.id, Date.now()]);
      await setLook(uid, it.slot, it.id);
      res.json(await pub(uid));
    }));
    // 장착 / 빼기 (item: null)
    app.post('/api/kart/item/equip', auth, wrap(async (req, res) => {
      const uid = req.user.id, slot = String(req.body.slot || ''), id = req.body.item == null ? null : String(req.body.item);
      if (!K.SLOTS.includes(slot)) return bad(res, '잘못된 칸이에요.');
      if (id) { const it = K.shopItem(id); if (!it || it.slot !== slot || !(await items(uid)).includes(id)) return bad(res, '가지고 있지 않은 물건이에요.'); }
      await profile(uid);
      await setLook(uid, slot, id);
      res.json(await pub(uid));
    }));
    // 조작 설정 저장 (계정에 저장해서 다른 기기에서도 같아요)
    app.post('/api/kart/settings', auth, wrap(async (req, res) => {
      const txt = JSON.stringify(req.body.settings || {});
      if (txt.length > 4000) return bad(res, '설정이 너무 커요.');
      await profile(req.user.id);
      await run('UPDATE kart_profile SET settings = ? WHERE user_id = ?', [txt, req.user.id]);
      res.json({ ok: true });
    }));
    app.get('/api/kart/ranking', auth, wrap(async (req, res) => {
      const rows = await all(`SELECT k.user_id, k.rp, k.ranked_games, k.ranked_wins, k.equipped, u.nickname FROM kart_profile k JOIN users u ON u.id = k.user_id
                              WHERE k.place >= ? ORDER BY k.rp DESC, k.ranked_wins DESC, k.user_id LIMIT 50`, [K.PLACE]);
      res.json({ list: rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, nickname: r.nickname, rp: r.rp, tier: K.tierOf(r.rp).name, games: r.ranked_games, wins: r.ranked_wins, kart: r.equipped })),
        me: await pub(req.user.id) });
    }));
  }
  async function setLook(uid, slot, id) {
    const p = await profile(uid), look = parse(p.look, {});
    if (id) look[slot] = id; else delete look[slot];
    await run('UPDATE kart_profile SET look = ? WHERE user_id = ?', [JSON.stringify(look), uid]);
  }
  // 사람들 RP 평균: AI를 얼마나 빠르게 할지 정해요
  async function avgRp(uids) { let s = 0; for (const u of uids) s += (await profile(u)).rp; return uids.length ? s / uids.length : START.rp; }
  async function removeUser(t, uid) {
    await t.execute({ sql: 'DELETE FROM kart_items WHERE user_id = ?', args: [uid] });
    adminCache.delete(uid);
    await t.execute({ sql: 'DELETE FROM kart_profile WHERE user_id = ?', args: [uid] });
    await t.execute({ sql: 'DELETE FROM kart_owned WHERE user_id = ?', args: [uid] });
  }
  return { init, avgRp, pub, card, equipped, reward, routes, removeUser, isAdmin };
};
