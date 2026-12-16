'use strict';
// 디톡 레이서 재화·차고·랭킹전 — 코인(레이스로 벌기)과 젬(유료 재화), 카트 사기·장착, 랭킹 점수(RP).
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
);`;
const START = { coins: 500, gems: 30, rp: 1000 };
const SOLO_PER_DAY = 10; // 혼자 달려서 코인을 받는 횟수 (하루)
const ADMINS = new Set(['leegen']); // 관리자: 모든 카트를 가지고 있어요
const kstDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

module.exports = function createKartShop({ client, get, run, all }) {
  async function init() { await client.executeMultiple(SCHEMA); }

  async function profile(uid) {
    let p = await get('SELECT * FROM kart_profile WHERE user_id = ?', [uid]);
    if (!p) {
      await run('INSERT OR IGNORE INTO kart_profile (user_id, coins, gems, rp, best_rp) VALUES (?,?,?,?,?)', [uid, START.coins, START.gems, START.rp, START.rp]);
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
    const p = await profile(uid), own = await owned(uid);
    return {
      coins: p.coins, gems: p.gems, equipped: own.includes(p.equipped) ? p.equipped : 'basic', owned: own,
      admin: await isAdmin(uid) || undefined, rp: p.rp, tier: K.tierOf(p.rp).name, rankedGames: p.ranked_games, rankedWins: p.ranked_wins, races: p.races, wins: p.wins,
      rank: p.ranked_games ? (await get('SELECT COUNT(*) AS n FROM kart_profile WHERE ranked_games > 0 AND rp > ?', [p.rp])).n + 1 : null
    };
  }
  // 레이스를 시작할 때 각자 장착한 카트
  async function equipped(uids) {
    const out = {};
    for (const u of uids) out[u] = (await pub(u)).equipped;
    return out;
  }

  // ----- 레이스가 끝나면 보상 -----
  // results: [{ uid, rank, time, left }] (순위 순서). ranked: 랭킹전인지
  async function reward(results, ranked) {
    const n = results.length, day = kstDay(), out = {};
    const prof = {};
    for (const r of results) prof[r.uid] = await profile(r.uid);
    // 랭킹전 RP: 모든 상대와 1:1로 비교하는 엘로 방식. 나간 사람은 꼴찌로 쳐요.
    const drp = {};
    if (ranked && n >= 2) {
      const Kf = 40 / (n - 1);
      for (const a of results) {
        let d = 0;
        for (const b of results) {
          if (a === b) continue;
          const ra = prof[a.uid].rp, rb = prof[b.uid].rp;
          const E = 1 / (1 + 10 ** ((rb - ra) / 400));
          const S = a.rank < b.rank ? 1 : 0;
          d += Kf * (S - E);
        }
        d = Math.round(d);
        if (a.rank === 1 && d < 5) d = 5; // 1등은 최소 +5
        drp[a.uid] = d;
      }
    }
    for (const r of results) {
      const p = prof[r.uid], rw = { coins: 0, gems: 0, notes: [] };
      if (!r.left) {
        if (n === 1) {
          const used = p.solo_day === day ? p.solo_n : 0;
          if (used < SOLO_PER_DAY) { rw.coins = r.time ? 20 : 5; await run('UPDATE kart_profile SET solo_day = ?, solo_n = ? WHERE user_id = ?', [day, used + 1, r.uid]); }
          else rw.notes.push('혼자 달리기 보상은 하루 10번까지예요');
        } else {
          rw.coins = r.time ? 30 + 15 * (n - r.rank) + (r.rank === 1 ? 30 : 0) : 15;
          if (ranked) rw.coins = Math.round(rw.coins * 1.5);
        }
        if (p.daily_day !== day) { rw.gems += 5; rw.notes.push('오늘의 첫 레이스 +5💎'); await run('UPDATE kart_profile SET daily_day = ? WHERE user_id = ?', [day, r.uid]); }
      }
      let rp = p.rp, tierUp = null;
      if (ranked && n >= 2) {
        rp = Math.max(0, p.rp + drp[r.uid]);
        if (r.rank === 1 && !r.left) rw.gems += 3;
        const before = K.tierOf(p.best_rp), after = K.tierOf(rp);
        if (rp > p.best_rp && after.rp > before.rp) { tierUp = after.name; rw.gems += 50; rw.notes.push(`${after.icon} ${after.name} 첫 달성 +50💎`); }
        await run('UPDATE kart_profile SET rp = ?, best_rp = MAX(best_rp, ?), ranked_games = ranked_games + 1, ranked_wins = ranked_wins + ? WHERE user_id = ?',
          [rp, rp, r.rank === 1 && !r.left ? 1 : 0, r.uid]);
      }
      await run('UPDATE kart_profile SET coins = coins + ?, gems = gems + ?, races = races + 1, wins = wins + ? WHERE user_id = ?',
        [rw.coins, rw.gems, n > 1 && r.rank === 1 && !r.left ? 1 : 0, r.uid]);
      out[r.uid] = { coins: rw.coins, gems: rw.gems, notes: rw.notes, rp: ranked && n >= 2 ? rp : null, drp: ranked && n >= 2 ? drp[r.uid] : null, tier: K.tierOf(rp).name, tierUp };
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
      if (k.need && p.best_rp < k.need) return bad(res, `${K.tierOf(k.need).name} 티어를 달성해야 살 수 있어요.`);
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
    app.get('/api/kart/ranking', auth, wrap(async (req, res) => {
      const rows = await all(`SELECT k.user_id, k.rp, k.ranked_games, k.ranked_wins, k.equipped, u.nickname FROM kart_profile k JOIN users u ON u.id = k.user_id
                              WHERE k.ranked_games > 0 ORDER BY k.rp DESC, k.ranked_wins DESC, k.user_id LIMIT 50`);
      res.json({ list: rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, nickname: r.nickname, rp: r.rp, tier: K.tierOf(r.rp).name, games: r.ranked_games, wins: r.ranked_wins, kart: r.equipped })),
        me: await pub(req.user.id) });
    }));
  }
  async function removeUser(t, uid) {
    adminCache.delete(uid);
    await t.execute({ sql: 'DELETE FROM kart_profile WHERE user_id = ?', args: [uid] });
    await t.execute({ sql: 'DELETE FROM kart_owned WHERE user_id = ?', args: [uid] });
  }
  return { init, pub, equipped, reward, routes, removeUser, isAdmin };
};
