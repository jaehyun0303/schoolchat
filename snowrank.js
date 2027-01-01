'use strict';
// 🏂 디톡 스노우 레이서 — 회전 기록과 기술 점수 순위, 고스트
const S = require('./public/snowsim.js');
const SCHEMA = `
CREATE TABLE IF NOT EXISTS snow_records (
  user_id INTEGER NOT NULL,
  course TEXT NOT NULL,
  mode TEXT NOT NULL,
  score INTEGER NOT NULL,
  ghost TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, course, mode)
);`;
const MODES = { slalom: 'ASC', trick: 'DESC' }; // 회전은 빠를수록, 기술은 높을수록 좋아요

module.exports = function createSnow({ client, get, run, all }) {
  async function init() { await client.executeMultiple(SCHEMA); }
  const okay = (c, m) => S.courseOf(c) && Object.hasOwn(MODES, m);
  const rankOf = async (c, m, v) => (await get(`SELECT COUNT(*) AS n FROM snow_records WHERE course = ? AND mode = ? AND score ${m === 'slalom' ? '<' : '>'} ?`, [c, m, v])).n + 1;
  function routes(app, auth, wrap, bad) {
    app.get('/api/snow/ranking', auth, wrap(async (req, res) => {
      const c = String(req.query.course || ''), m = String(req.query.mode || ''); if (!okay(c, m)) return bad(res, '없는 코스예요.');
      const rows = await all(`SELECT r.user_id, r.score, u.nickname FROM snow_records r JOIN users u ON u.id = r.user_id WHERE r.course = ? AND r.mode = ? ORDER BY r.score ${MODES[m]}, r.created_at LIMIT 30`, [c, m]);
      const mine = await get('SELECT score FROM snow_records WHERE user_id = ? AND course = ? AND mode = ?', [req.user.id, c, m]);
      res.json({ list: rows.map((r, i) => ({ rank: i + 1, userId: r.user_id, nickname: r.nickname, score: r.score })), me: mine ? { userId: req.user.id, score: mine.score, rank: await rankOf(c, m, mine.score) } : null });
    }));
    // 고스트: 내 최고(me)나 1위(top), 또는 고른 친구의 주행
    app.get('/api/snow/ghost', auth, wrap(async (req, res) => {
      const c = String(req.query.course || ''), who = String(req.query.who || 'me'); if (!S.courseOf(c)) return bad(res, '없는 코스예요.');
      const q = "SELECT r.score, r.ghost, u.nickname, r.user_id FROM snow_records r JOIN users u ON u.id = r.user_id WHERE r.mode = 'slalom' AND r.course = ?";
      const row = who === 'top' ? await get(q + ' ORDER BY r.score, r.created_at LIMIT 1', [c]) : await get(q + ' AND r.user_id = ?', [c, who === 'me' ? req.user.id : Number(who) || 0]);
      res.json({ ghost: row && row.ghost ? { g: JSON.parse(row.ghost), ms: row.score, name: row.user_id === req.user.id ? '내 최고' : row.nickname } : null });
    }));
    app.post('/api/snow/record', auth, wrap(async (req, res) => {
      const { course: c, mode: m, ms, miss, ghost } = req.body || {}; if (typeof c !== 'string' || typeof m !== 'string' || !okay(c, m)) return bad(res, '없는 코스예요.');
      const why = S.check(c, ms, miss, ghost); if (why) return bad(res, `기록을 저장하지 못했어요: ${why}`);
      const T = S.track(c), pts = req.body.pts; if (m === 'trick' && (!Number.isInteger(pts) || pts < 0 || pts > T.gates.length * 180 + T.ramps.length * 3500 + 6000)) return bad(res, '기록을 저장하지 못했어요: 점수가 이상해요');
      const v = m === 'slalom' ? ms + miss * S.MISS : pts, uid = req.user.id, old = await get('SELECT score FROM snow_records WHERE user_id = ? AND course = ? AND mode = ?', [uid, c, m]), best = !old || (m === 'slalom' ? v < old.score : v > old.score);
      if (best) await run('INSERT INTO snow_records (user_id, course, mode, score, ghost, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id, course, mode) DO UPDATE SET score = excluded.score, ghost = excluded.ghost, created_at = excluded.created_at', [uid, c, m, v, m === 'slalom' ? JSON.stringify(ghost) : null, Date.now()]);
      const b = best ? v : old.score; res.json({ ok: true, best, prev: old ? old.score : null, score: b, rank: await rankOf(c, m, b) });
    }));
  }
  const removeUser = (t, id) => t.execute({ sql: 'DELETE FROM snow_records WHERE user_id = ?', args: [id] });
  return { init, routes, removeUser };
};
