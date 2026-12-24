'use strict';
// 🏁 디톡 레이서 R — 타임어택 기록 · 랭킹 · 고스트(가장 좋은 주행을 따라 달리는 반투명 차)
const R = require('./public/rrmap.js');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS rr_records (
  user_id INTEGER NOT NULL,
  course TEXT NOT NULL,
  ms INTEGER NOT NULL,
  car TEXT NOT NULL,
  paint INTEGER NOT NULL DEFAULT 0,
  ghost TEXT NOT NULL,
  runs INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, course)
);
CREATE INDEX IF NOT EXISTS rr_records_rank ON rr_records(course, ms);`;

module.exports = function createRacerR({ client, get, run, all, sendTo, nickOf, isOnline, isBlocked }) {
  async function init() { await client.executeMultiple(SCHEMA); }

  async function rankOf(course, ms) { return (await get('SELECT COUNT(*) AS n FROM rr_records WHERE course = ? AND ms < ?', [course, ms])).n + 1; }

  function routes(app, auth, wrap, bad) {
    // 순위표 (상위 50 + 내 기록)
    app.get('/api/rr/ranking', auth, wrap(async (req, res) => {
      const course = String(req.query.course || '');
      if (!R.courseOf(course)) return bad(res, '없는 코스예요.');
      const rows = await all(`SELECT r.user_id, r.ms, r.car, r.paint, r.runs, u.nickname FROM rr_records r JOIN users u ON u.id = r.user_id
                              WHERE r.course = ? ORDER BY r.ms, r.created_at LIMIT 50`, [course]);
      const mine = await get('SELECT ms, car, runs FROM rr_records WHERE user_id = ? AND course = ?', [req.user.id, course]);
      res.json({
        list: rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, nickname: r.nickname, ms: r.ms, car: r.car, paint: r.paint, runs: r.runs })),
        me: mine ? { ms: mine.ms, car: mine.car, runs: mine.runs, rank: await rankOf(course, mine.ms) } : null
      });
    }));
    // 고스트: 내 최고 기록 또는 1위 (who=me|top|userId)
    app.get('/api/rr/ghost', auth, wrap(async (req, res) => {
      const course = String(req.query.course || ''), who = String(req.query.who || 'me');
      if (!R.courseOf(course)) return bad(res, '없는 코스예요.');
      const row = who === 'top' ? await get('SELECT r.*, u.nickname FROM rr_records r JOIN users u ON u.id = r.user_id WHERE course = ? ORDER BY ms, created_at LIMIT 1', [course])
        : await get('SELECT r.*, u.nickname FROM rr_records r JOIN users u ON u.id = r.user_id WHERE course = ? AND user_id = ?', [course, who === 'me' ? req.user.id : Number(who)]);
      if (!row) return res.json({ ghost: null });
      res.json({ ghost: JSON.parse(row.ghost), ms: row.ms, car: row.car, paint: row.paint, nickname: row.nickname, userId: row.user_id });
    }));
    // 완주 기록 올리기: 서버가 주행 기록(고스트)을 다시 따라가 보고 이상하면 받지 않아요
    app.post('/api/rr/record', auth, wrap(async (req, res) => {
      const course = String(req.body.course || ''), ms = Math.round(Number(req.body.ms)), ghost = req.body.ghost;
      if (!R.CARS.some((c) => c.id === req.body.car)) return bad(res, '없는 차예요.');
      const car = String(req.body.car), paint = R.PAINTS.includes(Number(req.body.paint)) ? Number(req.body.paint) : 0;
      const why = R.checkRun(course, ms, ghost);
      if (why) return bad(res, `기록을 저장하지 못했어요: ${why}`);
      const uid = req.user.id, old = await get('SELECT ms FROM rr_records WHERE user_id = ? AND course = ?', [uid, course]);
      const best = !old || ms < old.ms;
      if (!old) await run('INSERT INTO rr_records (user_id, course, ms, car, paint, ghost, runs, created_at) VALUES (?,?,?,?,?,?,1,?)', [uid, course, ms, car, paint, JSON.stringify(ghost), Date.now()]);
      else if (best) await run('UPDATE rr_records SET ms = ?, car = ?, paint = ?, ghost = ?, runs = runs + 1, created_at = ? WHERE user_id = ? AND course = ?', [ms, car, paint, JSON.stringify(ghost), Date.now(), uid, course]);
      else await run('UPDATE rr_records SET runs = runs + 1 WHERE user_id = ? AND course = ?', [uid, course]);
      const bestMs = best ? ms : old.ms;
      res.json({ ok: true, best, prev: old ? old.ms : null, bestMs, rank: await rankOf(course, bestMs) });
    }));
  }
  // 도전장: 내 최고 기록을 친구에게 보내요
  const invT = new Map();
  async function ws(uid, m) {
    if (m.a !== 'inv') return;
    const S = (o) => sendTo(uid, { type: 'rr', ...o }), to = Number(m.uid), course = String(m.course || '');
    if (!Number.isInteger(to) || to === uid || !R.courseOf(course)) return;
    if (!isOnline(to)) return S({ a: 'no', t: '지금 디톡에 없는 친구예요.' });
    const k = uid + '>' + to;
    if (Date.now() - (invT.get(k) || 0) < 8000) return S({ a: 'no', t: '방금 보냈어요. 조금만 기다려 주세요.' });
    const mine = await get('SELECT ms FROM rr_records WHERE user_id = ? AND course = ?', [uid, course]);
    if (!mine) return S({ a: 'no', t: '이 코스를 먼저 완주해야 도전장을 보낼 수 있어요.' });
    if (await isBlocked(uid, to) || await isBlocked(to, uid)) return S({ a: 'no', t: '지금은 보낼 수 없는 친구예요.' });
    if (invT.size > 5000) invT.clear();
    invT.set(k, Date.now());
    sendTo(to, { type: 'rr', a: 'inv', uid, nick: await nickOf(uid), course, ms: mine.ms });
    return S({ a: 'ok', t: '도전장을 보냈어요!' });
  }
  async function removeUser(t, uid) { await t.execute({ sql: 'DELETE FROM rr_records WHERE user_id = ?', args: [uid] }); }
  return { init, routes, ws, removeUser };
};
