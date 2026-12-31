'use strict';
// 디톡 레이서 재화·차고·랭크전 — 코인(레이스로 벌기)과 젬(유료 재화), 카트 사기·장착, 랭킹 점수(RP).
const K = require('./public/kartmap.js'), G = require('./public/kart-gacha.js');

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
);
CREATE TABLE IF NOT EXISTS kart_bank (
  user_id INTEGER PRIMARY KEY,
  bat INTEGER NOT NULL DEFAULT 0,
  kn INTEGER NOT NULL DEFAULT 0,
  kb INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS kart_meta (k TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS kart_draws (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  what TEXT NOT NULL,
  at INTEGER NOT NULL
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
    // 랭크전에서 한 번도 못 이기면 브론즈까지만이에요(PLACE_ZERO). 규칙이 생기기 전에 더 높이 간 기록은 몇 판을 했든 처음 점수로 돌려요
    await run('UPDATE kart_profile SET rp = ?, best_rp = ? WHERE ranked_wins = 0 AND rp > ?', [START.rp, START.rp, K.PLACE_ZERO]);
    // 배치전을 거의 다 이기고도 실버였던 사람을 새 기준으로 올려요 (한 번만)
    if ((await run("INSERT OR IGNORE INTO kart_meta (k) VALUES ('place-win')")).changes) {
      await run('UPDATE kart_profile SET rp = ? WHERE ranked_games >= ? AND ranked_wins = ranked_games AND rp < ?', [K.PLACE_WIN[5], K.PLACE, K.PLACE_WIN[5]]);
      for (const w of [3, 4]) await run('UPDATE kart_profile SET rp = ? WHERE ranked_games = ? AND ranked_wins = ? AND rp < ?', [K.PLACE_WIN[w], K.PLACE, w, K.PLACE_WIN[w]]);
    }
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
  // ----- 건전지·키 주머니 (kart_bank) -----
  // data: { pn 일반 뽑기 기록 {all,E,L}, ps { 시즌: 누적 }, day { d, 미션 수 …, got }, wk { w, … }, att { d, n }, ex { d, n }, lv }
  const locks = new Map(); // 한 사람의 일은 하나씩 차례로 (빠르게 두 번 눌러도 안 꼬여요)
  function locked(uid, fn) { const p = (locks.get(uid) || Promise.resolve()).catch(() => {}).then(fn); locks.set(uid, p); p.catch(() => {}).then(() => { if (locks.get(uid) === p) locks.delete(uid); }); return p; }
  const weekOf = (day) => { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
  async function bank(uid) {
    let r = await get('SELECT * FROM kart_bank WHERE user_id = ?', [uid]);
    if (!r) { await run('INSERT OR IGNORE INTO kart_bank (user_id, bat, kn, kb) VALUES (?,60,1,0)', [uid]); r = await get('SELECT * FROM kart_bank WHERE user_id = ?', [uid]); } // 처음 오면 맛보기로 건전지 60개와 일반 키 하나
    const b = { bat: r.bat, kn: r.kn, kb: r.kb, ...parse(r.data, {}) }, d = kstDay(), w = weekOf(d);
    b.pn = b.pn || { all: 0, E: 0, L: 0 }; b.ps = b.ps || {}; b.att = b.att || { d: '', n: 0 }; if (!b.ex || b.ex.d !== d) b.ex = { d, n: 0 };
    if (!b.day || b.day.d !== d) b.day = { d, got: [] }; if (!b.wk || b.wk.w !== w) b.wk = { w, got: [], cls: [] };
    return b;
  }
  const save = (uid, b) => { const { bat, kn, kb, ...data } = b; return run('UPDATE kart_bank SET bat = ?, kn = ?, kb = ?, data = ? WHERE user_id = ?', [bat, kn, kb, JSON.stringify(data), uid]); };
  const count = (o, m) => (m.id === 'cls' ? o.cls.length : o[m.id] || 0);
  function bankPub(b) {
    const d = kstDay(), day = G.DAILY.map((m) => ({ id: m.id, v: Math.min(m.n, count(b.day, m)), got: b.day.got.includes(m.id) })), y = new Date(Date.parse(d) - 86400000).toISOString().slice(0, 10);
    return { bat: b.bat, kn: b.kn, kb: b.kb, pn: b.pn, total: b.ps[G.SEASON.id] || 0, day, all: day.every((x) => x.got) ? (b.day.got.includes('all') ? 2 : 1) : 0, week: G.WEEKLY.map((m) => ({ id: m.id, v: Math.min(m.n, count(b.wk, m)), got: b.wk.got.includes(m.id) })),
      att: { can: b.att.d !== d, n: b.att.d === d || b.att.d === y ? b.att.n : 0 }, ex: G.EX.day - b.ex.n, open: G.open(), left: Math.max(0, G.SEASON.end - Date.now()) };
  }
  // 상품 주기. 이미 있는 것은 건전지로 바꿔 줘요
  async function give(uid, b, x, own) {
    const o = { t: x.t, id: x.id, n: x.n, r: G.rarOf(x) };
    if (x.t === 'bat' || x.t === 'kn' || x.t === 'kb') b[x.t] += x.n;
    else if (x.t === 'coin' || x.t === 'gem') await run(`UPDATE kart_profile SET ${x.t}s = ${x.t}s + ? WHERE user_id = ?`, [x.n, uid]);
    else if (own.has(x.id)) { o.dup = G.DUP[x.t === 'kart' ? K.kartOf(x.id).rar : 'D']; b.bat += o.dup; }
    else {
      own.add(x.id);
      if (x.t === 'kart') await run('INSERT OR IGNORE INTO kart_owned (user_id, kart_id, created_at) VALUES (?,?,?)', [uid, x.id, Date.now()]);
      else await run('INSERT OR IGNORE INTO kart_items (user_id, item_id, created_at) VALUES (?,?,?)', [uid, x.id, Date.now()]);
      o.isNew = true;
    }
    return o;
  }
  const rare = (o) => o.t === 'kart' && (o.r === 'L' || o.r === 'B' || o.r === 'E') && !o.dup;
  // 운영자는 이미 다 가지고 있어서, 뽑기 연출을 볼 수 있게 실제로 뽑은 것만 '있는 것'으로 쳐요
  async function ownSet(uid) { return new Set([...(await all('SELECT kart_id AS i FROM kart_owned WHERE user_id = ?', [uid])), ...(await all('SELECT item_id AS i FROM kart_items WHERE user_id = ?', [uid]))].map((r) => r.i)); }
  async function draw(uid, kind, n) {
    const key = kind === 'boss' ? 'kb' : 'kn'; n = n === 10 ? 10 : 1;
    if (kind === 'boss' && !G.open()) return { err: '적룡 센터 기간이 끝났어요.' };
    await profile(uid); const b = await bank(uid), own = await ownSet(uid), out = [], miles = [], adm = await isAdmin(uid); // 운영자는 키가 줄지 않아요
    if (b[key] < n && !adm) return { err: `${key === 'kb' ? '대장' : '일반'} 키가 모자라요. 건전지로 키를 합성해 보세요!` };
    if (!adm) b[key] -= n; await save(uid, b); // 키를 먼저 쓰고 나서 상품을 줘요
    for (let i = 0; i < n; i++) {
      if (kind === 'boss') {
        const at = G.pick(G.BOSS), o = await give(uid, b, G.BOSS[at], own); o.slot = at; out.push(o);
        const c = (b.ps[G.SEASON.id] = (b.ps[G.SEASON.id] || 0) + 1), m = G.MILE.find((x) => x.at === c); if (m) miles.push({ at: m.at, ...(await give(uid, b, m, own)) });
      } else {
        const p = b.pn; p.all++; p.E++; p.L++; let x = G.NORMAL[G.pick(G.NORMAL)];
        if (p.L >= G.PITY.L) x = { t: 'kart', r: 'L' }; else if (p.E >= G.PITY.E && !(x.t === 'kart' && x.r !== 'R')) x = { t: 'kart', r: 'E' };
        if (x.t === 'kart') { if (x.r === 'L') p.L = p.E = 0; else if (x.r === 'E') p.E = 0; const q = G.pool(x.r); x = { t: 'kart', id: q[Math.floor(Math.random() * q.length)].id }; } else if (x.t === 'deco') { const q = G.decoPool(); x = { t: 'deco', id: q[Math.floor(Math.random() * q.length)].id }; }
        out.push(await give(uid, b, x, own));
      }
    }
    await save(uid, b);
    if (!adm) for (const o of [...out, ...miles]) if (rare(o)) await run('INSERT INTO kart_draws (user_id, what, at) VALUES (?,?,?)', [uid, o.id, Date.now()]);
    return { list: out, miles };
  }
  const news = async () => (await all('SELECT d.what, d.at, u.nickname FROM kart_draws d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 12')).map((r) => ({ nick: r.nickname, kart: r.what, at: r.at }));

  async function pub(uid) {
    const p = await profile(uid), own = await owned(uid), look = await lookFor(uid, p);
    delete look.kart;
    return {
      bank: { ...bankPub(await bank(uid)), ...(await isAdmin(uid) ? { kn: 999, kb: 999, bat: 9999 } : {}) }, coins: p.coins, gems: p.gems, equipped: own.includes(p.equipped) ? p.equipped : 'basic', owned: own,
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
  async function reward(results, ranked, mode) {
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
      const p = prof[r.uid], rw = { coins: 0, gems: 0, bat: 0, notes: [] }, first = p.daily_day !== day;
      if (!r.left) {
        const soloOver = n === 1 && p.solo_day === day && p.solo_n >= SOLO_PER_DAY;
        if (!soloOver) rw.bat = G.RACE(n, r.rank, !!r.time, ranked, results.filter((x) => x.bot == null).length > 1);
        if (first) { rw.bat += G.FIRST; rw.notes.push(`오늘의 첫 레이스 +${G.FIRST}🔋`); }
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
        const placing = place < K.PLACE; if (placing) { rp = Math.min(p.ranked_wins || won(r) ? Math.max(K.PLACE_MAX, p.rp) : K.PLACE_ZERO, rp); place++; done = place === K.PLACE; if (done) rp = Math.max(rp, K.PLACE_WIN[Math.min(5, p.ranked_wins + (won(r) ? 1 : 0))]); }
        else if (!p.ranked_wins && !won(r)) rp = Math.min(rp, K.PLACE_ZERO);
        drp[r.uid] = rp - p.rp;
        const top = place < K.PLACE ? p.best_rp : Math.max(p.best_rp, rp), n0 = K.TIERS.indexOf(K.tierOf(p.best_rp)), n1 = K.TIERS.indexOf(K.tierOf(top)); // 배치전이 끝나야 최고 기록이 돼요
        if (n1 > n0) { const g = 50 * (n1 - n0); rw.gems += g; rw.bat += G.TIER * (n1 - n0); rw.notes.push(`${K.TIERS[n1].name} 첫 달성 +${g}💎 +${G.TIER * (n1 - n0)}🔋`); }
        if (!placing && K.tierOf(rp).rp > K.tierOf(p.rp).rp) tierUp = K.tierOf(rp).name;
        await run('UPDATE kart_profile SET rp = ?, best_rp = ?, place = ?, ranked_games = ranked_games + 1, ranked_wins = ranked_wins + ? WHERE user_id = ?',
          [rp, top, place, won(r) ? 1 : 0, r.uid]);
      }
      await run('UPDATE kart_profile SET coins = coins + ?, gems = gems + ?, races = races + 1, wins = wins + ? WHERE user_id = ?',
        [rw.coins, rw.gems, n > 1 && won(r) ? 1 : 0, r.uid]);
      const lv = K.levelOf(p.races + 1, p.wins + (n > 1 && won(r) ? 1 : 0)).lv - K.levelOf(p.races, p.wins).lv; if (lv > 0) { rw.bat += lv * G.LEVEL; rw.notes.push(`레이서 레벨 업! +${lv * G.LEVEL}🔋`); }
      await locked(r.uid, async () => {
        const b = await bank(r.uid); b.bat += rw.bat;
        if (r.time) {
          const up = (k) => { b.day[k] = (b.day[k] || 0) + 1; b.wk[k] = (b.wk[k] || 0) + 1; }, was = G.DAILY.filter((m) => count(b.day, m) >= m.n).length, c = K.kartOf(p.equipped).cls;
          up('fin'); up(mode === 'speed' ? 'speed' : 'item'); if (ranked) up('rank'); if (n > 1 && r.rank <= 3) up('top'); if (n > 1 && won(r)) up('win'); if (!b.wk.cls.includes(c)) b.wk.cls.push(c);
          const nw = G.DAILY.filter((m) => count(b.day, m) >= m.n).length - was; if (nw > 0) rw.notes.push(`일일 미션 ${nw}개 완료! 카트 센터에서 건전지를 받아요`);
        }
        await save(r.uid, b);
      });
      out[r.uid] = { coins: rw.coins, gems: rw.gems, bat: rw.bat, notes: rw.notes, rp: ranked && n >= 2 ? rp : null, drp: ranked && n >= 2 ? drp[r.uid] : null, tier: K.tierOf(rp).name, tierUp, ...(ranked && n >= 2 ? { place, done } : {}) };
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
    // ----- 카트 뽑기 -----
    const post = (path, fn) => app.post('/api/kart/' + path, auth, wrap(async (req, res) => { const uid = req.user.id, r = await locked(uid, () => fn(uid, req.body || {})); if (r && r.err) return bad(res, r.err); res.json({ ...(r || {}), me: await pub(uid) }); }));
    app.get('/api/kart/center', auth, wrap(async (req, res) => res.json({ me: await pub(req.user.id), news: await news() })));
    post('draw', async (uid, m) => { const r = await draw(uid, m.kind === 'boss' ? 'boss' : 'normal', Number(m.n)); return r.err ? r : { ...r, news: await news() }; });
    post('craft', async (uid, m) => {
      if (await isAdmin(uid)) return { made: 0 }; const kind = m.kind === 'kb' ? 'kb' : 'kn', n = Math.max(1, Math.min(99, Math.trunc(Number(m.n)) || 1)), b = await bank(uid), c = G.cost(kind, n, b);
      if (kind === 'kb' && !G.open()) return { err: '지금은 대장 키를 만들 수 없어요.' };
      if (b.bat < c.bat) return { err: `건전지가 ${c.bat - b.bat}개 모자라요.` };
      b.bat -= c.bat; b.kn -= c.kn; b[kind] += n; await save(uid, b); return { made: n, kind };
    });
    post('attend', async (uid) => { const b = await bank(uid), a = bankPub(b).att; if (!a.can) return { err: '오늘은 이미 받았어요.' }; const i = a.n % G.ATTEND.length; b.att = { d: kstDay(), n: a.n + 1 }; b.bat += G.ATTEND[i]; await save(uid, b); return { got: G.ATTEND[i] }; });
    post('mission', async (uid, m) => { // 끝낸 미션 보상을 한꺼번에 받아요
      const b = await bank(uid); let got = 0;
      for (const [o, L] of [[b.day, G.DAILY], [b.wk, G.WEEKLY]]) for (const x of L) if (!o.got.includes(x.id) && count(o, x) >= x.n) { o.got.push(x.id); got += x.bat; }
      if (!b.day.got.includes('all') && G.DAILY.every((x) => b.day.got.includes(x.id))) { b.day.got.push('all'); got += G.ALL; }
      if (!got) return { err: '받을 보상이 없어요.' }; b.bat += got; await save(uid, b); return { got };
    });
    post('exchange', async (uid) => {
      const b = await bank(uid); if (b.ex.n >= G.EX.day) return { err: '오늘은 다 바꿨어요. 내일 또 바꿀 수 있어요.' }; await profile(uid);
      const r = await run('UPDATE kart_profile SET coins = coins - ? WHERE user_id = ? AND coins >= ?', [G.EX.coin, uid, G.EX.coin]); if (!r.changes) return { err: '코인이 부족해요.' };
      b.ex.n++; b.bat += G.EX.bat; await save(uid, b); return { got: G.EX.bat };
    });
    // 관리자: 카트 주기 (기간이 끝난 대장 카트도)
    app.post('/api/kart/grant', auth, wrap(async (req, res) => {
      if (!await isAdmin(req.user.id)) return bad(res, '관리자만 할 수 있어요.', 403);
      const uid = Number(req.body.user), k = K.KARTS.find((x) => x.id === String(req.body.kart || '')), u = Number.isInteger(uid) && await get('SELECT id, nickname FROM users WHERE id = ?', [uid]);
      if (!u || !k || k.id === 'basic') return bad(res, '받을 사람과 카트를 골라 주세요.');
      if (req.body.take) { await run('DELETE FROM kart_owned WHERE user_id = ? AND kart_id = ?', [uid, k.id]); return res.json({ ok: true }); }
      const had = await get('SELECT 1 AS x FROM kart_owned WHERE user_id = ? AND kart_id = ?', [uid, k.id]); if (had) return bad(res, '이미 가지고 있어요.');
      await run('INSERT OR IGNORE INTO kart_owned (user_id, kart_id, created_at) VALUES (?,?,?)', [uid, k.id, Date.now()]); res.json({ ok: true });
    }));
    // 관리자: 랭크 바로잡기. 그 랭크의 시작 점수로 바꿔요
    app.post('/api/kart/rank', auth, wrap(async (req, res) => {
      if (!await isAdmin(req.user.id)) return bad(res, '관리자만 할 수 있어요.', 403);
      const uid = Number(req.body.user), t = K.TIERS.find((x) => x.id === String(req.body.tier || '')), p = Number.isInteger(uid) && await get('SELECT rp, best_rp FROM kart_profile WHERE user_id = ?', [uid]);
      if (!p || !t) return bad(res, '사람과 랭크를 골라 주세요.');
      const rp = t.rp || START.rp; await run('UPDATE kart_profile SET rp = ?, best_rp = ?, place = ? WHERE user_id = ?', [rp, rp < p.rp ? rp : Math.max(p.best_rp, rp), K.PLACE, uid]); res.json({ ok: true, rp });
    }));
    // 꾸미기·펫 사기
    app.post('/api/kart/item/buy', auth, wrap(async (req, res) => {
      const it = K.shopItem(String(req.body.item || ''));
      if (!it || !it.price) return bad(res, '살 수 없는 물건이에요.');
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
    for (const t2 of ['kart_bank', 'kart_draws']) await t.execute({ sql: `DELETE FROM ${t2} WHERE user_id = ?`, args: [uid] });
    await t.execute({ sql: 'DELETE FROM kart_profile WHERE user_id = ?', args: [uid] });
    await t.execute({ sql: 'DELETE FROM kart_owned WHERE user_id = ?', args: [uid] });
  }
  return { init, avgRp, pub, card, equipped, reward, routes, removeUser, isAdmin };
};
