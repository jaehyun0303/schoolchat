'use strict';
// 🛡️ 디톡 팡팡 클랜: 만들기, 들어가기, 나가기, 클랜 채팅, 클랜 순위
const MAX = 30, ICONS = ['🦊', '🐯', '🐻', '🐰', '🐸', '🐧', '🦄', '🐲', '⚡', '🔥', '🌙', '⭐', '🍀', '🍓', '🎮', '👑'];
const SCHEMA = `
CREATE TABLE IF NOT EXISTS pop_clans (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, ic TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', need INTEGER NOT NULL DEFAULT 0, owner INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pop_clan_members (user_id INTEGER PRIMARY KEY, clan_id INTEGER NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pop_clan_members_c ON pop_clan_members(clan_id);
CREATE TABLE IF NOT EXISTS pop_clan_chat (id INTEGER PRIMARY KEY AUTOINCREMENT, clan_id INTEGER NOT NULL, user_id INTEGER NOT NULL, t TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pop_clan_chat_c ON pop_clan_chat(clan_id, id);`;
const text = (v, n) => [...String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('');

module.exports = ({ client, get, run, all, S, lock, isOnline }) => {
  const init = () => client.executeMultiple(SCHEMA), said = new Map();
  const of = (uid) => get('SELECT c.* FROM pop_clan_members m JOIN pop_clans c ON c.id = m.clan_id WHERE m.user_id = ?', [uid]);
  const ids = async (id) => (await all('SELECT user_id FROM pop_clan_members WHERE clan_id = ? ORDER BY at, user_id', [id])).map((r) => r.user_id);
  async function info(uid) {
    const c = await of(uid), list = await all('SELECT c.id, c.name, c.ic, c.about, c.need, COUNT(m.user_id) AS n, COALESCE(SUM(p.trophies), 0) AS tr FROM pop_clans c JOIN pop_clan_members m ON m.clan_id = c.id LEFT JOIN pop_players p ON p.user_id = m.user_id GROUP BY c.id ORDER BY tr DESC, c.id LIMIT 50'); let mine = null;
    if (c) { const ms = await all('SELECT m.user_id AS id, u.nickname AS nick, COALESCE(p.trophies, 0) AS tr FROM pop_clan_members m JOIN users u ON u.id = m.user_id LEFT JOIN pop_players p ON p.user_id = m.user_id WHERE m.clan_id = ? ORDER BY tr DESC, m.at', [c.id]), chat = await all('SELECT x.id, x.user_id AS uid, u.nickname AS nick, x.t, x.at FROM pop_clan_chat x JOIN users u ON u.id = x.user_id WHERE x.clan_id = ? ORDER BY x.id DESC LIMIT 50', [c.id]); mine = { id: c.id, name: c.name, ic: c.ic, about: c.about, need: c.need, owner: c.owner, ms: ms.map((m) => ({ ...m, online: isOnline(m.id) })), chat: chat.reverse() }; }
    return { mine, list, icons: ICONS, max: MAX };
  }
  const note = async (id) => { for (const u of await ids(id)) S(u, { a: 'clan' }); };
  // 나가기: 클랜장이 나가면 가장 오래된 사람이 이어받고, 아무도 없으면 클랜이 사라져요 (ex: 실행 함수)
  async function leave(ex, uid) {
    const c = (await ex('SELECT c.id, c.owner FROM pop_clan_members m JOIN pop_clans c ON c.id = m.clan_id WHERE m.user_id = ?', [uid])).rows[0]; if (!c) return 0;
    await ex('DELETE FROM pop_clan_members WHERE user_id = ?', [uid]); const n = (await ex('SELECT user_id FROM pop_clan_members WHERE clan_id = ? ORDER BY at, user_id LIMIT 1', [c.id])).rows[0];
    if (!n) { await ex('DELETE FROM pop_clan_chat WHERE clan_id = ?', [c.id]); await ex('DELETE FROM pop_clans WHERE id = ?', [c.id]); } else if (c.owner === uid) await ex('UPDATE pop_clans SET owner = ? WHERE id = ?', [n.user_id, c.id]);
    return c.id;
  }
  const direct = (sql, args) => client.execute({ sql, args });
  function routes(app, auth, wrap, bad) {
    app.get('/api/pop/clan', auth, wrap(async (req, res) => res.json(await info(req.user.id))));
    const act = (path, fn) => app.post('/api/pop/clan/' + path, auth, wrap(async (req, res) => { const e = await lock('clan', () => fn(req.user.id, req.body || {})); if (typeof e === 'string') return bad(res, e); res.json(await info(req.user.id)); }));
    const form = (b) => ({ name: text(b.name, 12), about: text(b.about, 60), ic: ICONS.includes(b.ic) ? b.ic : ICONS[0], need: Math.max(0, Math.min(5000, Math.floor(Number(b.need)) || 0)) });
    act('new', async (uid, b) => { const f = form(b); if ([...f.name].length < 2) return '클랜 이름은 2~12글자로 지어 주세요.'; if (await of(uid)) return '이미 클랜에 있어요.'; if (await get('SELECT 1 AS x FROM pop_clans WHERE name = ?', [f.name])) return '이미 있는 이름이에요.'; const r = await direct('INSERT INTO pop_clans (name, ic, about, need, owner, at) VALUES (?,?,?,?,?,?)', [f.name, f.ic, f.about, f.need, uid, Date.now()]); await run('INSERT INTO pop_clan_members (user_id, clan_id, at) VALUES (?,?,?)', [uid, Number(r.lastInsertRowid), Date.now()]); });
    act('edit', async (uid, b) => { const c = await of(uid), f = form(b); if (!c || c.owner !== uid) return '클랜장만 바꿀 수 있어요.'; await run('UPDATE pop_clans SET ic = ?, about = ?, need = ? WHERE id = ?', [f.ic, f.about, f.need, c.id]); await note(c.id); });
    act('join', async (uid, b) => { const c = await get('SELECT * FROM pop_clans WHERE id = ?', [Number(b.id) || 0]); if (!c) return '없어진 클랜이에요.'; if (await of(uid)) return '이미 클랜에 있어요. 먼저 나와야 해요.'; if ((await ids(c.id)).length >= MAX) return '클랜이 꽉 찼어요.'; const p = await get('SELECT trophies FROM pop_players WHERE user_id = ?', [uid]); if (((p && p.trophies) || 0) < c.need) return `트로피가 ${c.need}개 있어야 들어갈 수 있어요.`; await run('INSERT INTO pop_clan_members (user_id, clan_id, at) VALUES (?,?,?)', [uid, c.id, Date.now()]); await note(c.id); });
    act('leave', async (uid) => { const id = await leave(direct, uid); if (!id) return '들어간 클랜이 없어요.'; await note(id); });
    act('kick', async (uid, b) => { const c = await of(uid), t = Number(b.uid); if (!c || c.owner !== uid || t === uid) return '클랜장만 할 수 있어요.'; if (!(await ids(c.id)).includes(t)) return '우리 클랜 사람이 아니에요.'; await leave(direct, t); S(t, { a: 'clan' }); await note(c.id); });
    act('say', async (uid, b) => { const c = await of(uid), t = text(b.t, 200); if (!c) return '들어간 클랜이 없어요.'; if (!t) return '내용을 써 주세요.'; if (Date.now() - (said.get(uid) || 0) < 700) return '조금만 천천히 써 주세요.'; said.set(uid, Date.now()); await run('INSERT INTO pop_clan_chat (clan_id, user_id, t, at) VALUES (?,?,?,?)', [c.id, uid, t, Date.now()]); await run('DELETE FROM pop_clan_chat WHERE clan_id = ? AND id NOT IN (SELECT id FROM pop_clan_chat WHERE clan_id = ? ORDER BY id DESC LIMIT 100)', [c.id, c.id]); await note(c.id); });
  }
  async function removeUser(t, uid) { const ex = (sql, args) => t.execute({ sql, args }); await leave(ex, uid); await ex('DELETE FROM pop_clan_chat WHERE user_id = ?', [uid]); said.delete(uid); }
  return { init, routes, removeUser, of };
};
