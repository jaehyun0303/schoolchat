'use strict';
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { createClient } = require('@libsql/client');
const express = require('express');
const { WebSocketServer } = require('ws');
const webpush = require('web-push');
const BadName = require('./badname');
const createGames = require('./games');
const createKartShop = require('./kartshop');
const createRacerR = require('./racerr');
const createSnow = require('./snowrank');
const createSkyIsle = require('./skyisle');
const createPlaza = require('./plaza');
const createPop = require('./popgame');
const createFc = require('./fcgame');
const createTactic = require('./tactic');
const createStock = require('./stock');
const createYtMini = require('./ytmini');
const createTetris = require('./tetris');
const { cdn } = require('./cdn');
const squeeze = require('./squeeze');
const links = require('./linkpreview');

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_DAYS = 30;
const MAX_MSG = 1000;
const MAX_IMG = 2 * 1024 * 1024;
const MAX_FILE = 3 * 1024 * 1024;

// ---------- 데이터베이스 ----------
// TURSO_DATABASE_URL 이 있으면 Turso(무료 클라우드 DB)에, 없으면 내 컴퓨터의 파일에 저장해요.
const REMOTE = !!process.env.TURSO_DATABASE_URL;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'schoolchat.db');
if (!REMOTE) fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const client = createClient({
  url: REMOTE ? process.env.TURSO_DATABASE_URL : 'file:' + DB_PATH,
  authToken: process.env.TURSO_AUTH_TOKEN
});

const toRows = (res) => res.rows.map((r) => Object.fromEntries(res.columns.map((c, i) => [c, r[i]])));
const all = async (sql, args = []) => toRows(await client.execute({ sql, args }));
const get = async (sql, args = []) => (await all(sql, args))[0];
const run = async (sql, args = []) => {
  const r = await client.execute({ sql, args });
  return { id: Number(r.lastInsertRowid), changes: r.rowsAffected };
};
// 여러 조회를 DB에 한 번만 다녀와서 끝내요. DB가 멀리 있어서(한 번에 약 80ms) 왕복 횟수가 곧 속도예요.
const many = async (list) => (await client.batch(list.map(([sql, args = []]) => ({ sql, args })), 'read')).map(toRows);
const kartShop = createKartShop({ client, get, run, all });
const snow = createSnow({ client, get, run, all });
const racerR = createRacerR({ client, get, run, all, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id), isOnline: (id) => isOnline(id), isBlocked: (a, b) => isBlocked(a, b) });
const pop = createPop({ client, get, run, all, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id), isAdmin: (id) => kartShop.isAdmin(id), isOnline: (id) => isOnline(id) });
const fc = createFc({ client, get, run, all, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id), isAdmin: (id) => kartShop.isAdmin(id), isOnline: (id) => isOnline(id) });
const tactic = createTactic({ client, get, run, all, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id), isOnline: (id) => isOnline(id) });
const stock = createStock({ get });
const skyIsle = createSkyIsle({ client, get, run, all, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id) });
const plaza = createPlaza({ client, get, run, sendTo: (...a) => sendTo(...a), nickOf: (id) => nickOf(id), isBlocked: (a, b) => isBlocked(a, b) });

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  pw_hash TEXT NOT NULL,
  last_seen INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS convs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT,
  visibility TEXT,
  code TEXT UNIQUE,
  owner_id INTEGER,
  dm_key TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  conv_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  last_read INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (conv_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user ON members(user_id);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conv_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  edited_at INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0,
  image TEXT
);
CREATE INDEX IF NOT EXISTS messages_conv ON messages(conv_id, id);
CREATE TABLE IF NOT EXISTS images (
  name TEXT PRIMARY KEY,
  conv_id INTEGER NOT NULL,
  mime TEXT NOT NULL,
  data BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
CREATE TABLE IF NOT EXISTS bans (conv_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (conv_id, user_id));
CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, target_id INTEGER NOT NULL, PRIMARY KEY (user_id, target_id));
CREATE TABLE IF NOT EXISTS stickers (id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS my_stickers (user_id INTEGER NOT NULL, sticker_id TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (user_id, sticker_id));
CREATE TABLE IF NOT EXISTS reactions (message_id INTEGER NOT NULL, user_id INTEGER NOT NULL, emoji TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (message_id, user_id, emoji));
CREATE TABLE IF NOT EXISTS msg_stickers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  sticker_id TEXT NOT NULL,
  x REAL NOT NULL, y REAL NOT NULL, rot REAL NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS msg_stickers_msg ON msg_stickers(message_id);
CREATE TABLE IF NOT EXISTS dol_ideas (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL, pw_hash TEXT NOT NULL,
  token TEXT NOT NULL, user_id INTEGER, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS votes (
  conv_id INTEGER NOT NULL,
  target_id INTEGER NOT NULL,
  voter_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (conv_id, target_id, voter_id)
);
`;

async function initDb() {
  await client.executeMultiple(SCHEMA);
  // 예전 버전에서 만든 DB를 위한 열 추가 (이미 있으면 무시)
  const cols = [['messages', 'edited_at INTEGER'], ['messages', 'deleted INTEGER NOT NULL DEFAULT 0'], ['messages', 'image TEXT'],
    ['messages', 'file TEXT'], ['messages', 'file_name TEXT'], ['messages', 'file_size INTEGER'],
    ['messages', 'reply_to INTEGER'], ['messages', 'sys INTEGER NOT NULL DEFAULT 0'], ['messages', 'sticker TEXT'], ['messages', 'mentions TEXT'],
    ['users', 'avatar TEXT'], ['users', 'nick_must INTEGER NOT NULL DEFAULT 0'], ['users', 'nick_old TEXT'], ['members', 'muted_until INTEGER NOT NULL DEFAULT 0'], ['push_subs', 'hide INTEGER NOT NULL DEFAULT 0']];
  for (const [t, col] of cols) {
    try { await client.execute(`ALTER TABLE ${t} ADD COLUMN ${col}`); } catch { /* 이미 있음 */ }
  }
  await initPush();
  await kartShop.init();
  await racerR.init();
  await snow.init();
  await skyIsle.init();
  await plaza.init();
  await pop.init();
  await fc.init();
  await tactic.init();
  await fixNicks();
}

// ---------- 푸시 알림 (Web Push) ----------
// 암호 키(VAPID)는 처음 켜질 때 자동으로 만들어 DB에 저장해요. 환경 변수로 직접 지정할 수도 있어요.
let VAPID_PUBLIC = '';
async function initPush() {
  let pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    const a = await get("SELECT value FROM kv WHERE key = 'vapid_public'");
    const b = await get("SELECT value FROM kv WHERE key = 'vapid_private'");
    if (a && b) { pub = a.value; priv = b.value; }
    else {
      const k = webpush.generateVAPIDKeys();
      await run("INSERT OR IGNORE INTO kv (key, value) VALUES ('vapid_public', ?)", [k.publicKey]);
      await run("INSERT OR IGNORE INTO kv (key, value) VALUES ('vapid_private', ?)", [k.privateKey]);
      pub = (await get("SELECT value FROM kv WHERE key = 'vapid_public'")).value;
      priv = (await get("SELECT value FROM kv WHERE key = 'vapid_private'")).value;
    }
  }
  VAPID_PUBLIC = pub;
  webpush.setVapidDetails('mailto:' + (process.env.CONTACT_EMAIL || 'admin@example.com'), pub, priv);
}
// 구독 주소로 서버가 요청을 보내므로, 알려진 푸시 서비스 주소만 허용해요 (내부망 접근 방지)
function allowedPushEndpoint(ep) {
  let u;
  try { u = new URL(ep); } catch { return false; }
  if (process.env.PUSH_TEST_HOST && u.host === process.env.PUSH_TEST_HOST) return true;
  if (u.protocol !== 'https:' || u.port) return false;
  return /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|push\.samsung\.com)$/.test(u.hostname);
}

// ---------- 비밀번호 / 세션 ----------
// 암호 계산은 무거워서 뒤쪽 스레드에서 해요 (Sync 함수를 쓰면 계산하는 동안 모두의 채팅이 멈춰요)
const scrypt = promisify(crypto.scrypt);
async function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  return salt.toString('hex') + ':' + (await scrypt(pw, salt, 64)).toString('hex');
}
async function checkPw(pw, stored) {
  const [s, h] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(pw, Buffer.from(s, 'hex'), 64), Buffer.from(h, 'hex'));
}
const DUMMY_HASH = '00'.repeat(16) + ':' + '00'.repeat(64); // 없는 아이디도 똑같은 시간이 걸리게

function parseCookies(header) {
  const out = {};
  for (const part of (header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
// 로그인 확인은 10분 동안 기억해요. 앱을 열면 요청이 한꺼번에 오니까 같은 확인은 한 번만 해요.
const sessCache = new Map(); // token -> { p: Promise<{ user, exp } | null>, until }
async function userFromReq(req) {
  const tok = parseCookies(req.headers.cookie).sid;
  if (!tok) return null;
  const now = Date.now();
  let c = sessCache.get(tok);
  if (!c || c.until <= now) {
    c = { until: now + 600000, p: get(`SELECT u.id, u.username, u.nickname, s.expires_at AS exp FROM sessions s JOIN users u ON u.id = s.user_id
                       WHERE s.token = ? AND s.expires_at > ?`, [tok, now]).then((u) => (u ? { user: { id: u.id, username: u.username, nickname: u.nickname }, exp: u.exp } : null)) };
    sessCache.set(tok, c);
    const drop = () => { if (sessCache.get(tok) === c) sessCache.delete(tok); };
    c.p.then((v) => { if (!v) drop(); else c.uid = v.user.id; }, drop);
  }
  const v = await c.p;
  return v && v.exp > now ? v.user : null;
}
async function startSession(res, userId, remember) {
  const token = crypto.randomBytes(32).toString('hex');
  await run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)', [token, userId, Date.now() + SESSION_DAYS * 86400000]);
  const parts = [`sid=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (remember) parts.push(`Max-Age=${SESSION_DAYS * 86400}`);
  if (IS_PROD) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// 가입/로그인 시도 제한 (IP당 10분에 30회)
const attempts = new Map();
function limited(req) {
  const ip = req.ip || 'x';
  const now = Date.now();
  const rec = attempts.get(ip) || { n: 0, reset: now + 600000 };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + 600000; }
  rec.n++;
  attempts.set(ip, rec);
  return rec.n > 30;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of attempts) if (now > v.reset) attempts.delete(k);
  for (const [k, v] of sessCache) if (now > v.until) sessCache.delete(k);
  run('DELETE FROM sessions WHERE expires_at <= ?', [now]).catch(() => {});
  run('DELETE FROM signups WHERE created_at <= ?', [now - WAIT_DAYS * 86400000]).catch(() => {});
}, 600000).unref();

// ---------- 접속 상태 / 실시간 전송 ----------
const sockets = new Map(); // userId -> Set<ws>
const isOnline = (id) => (sockets.get(id)?.size || 0) > 0;
// 디톡 화면을 지금 보고 있는지 (앱이 앞에 떠 있으면 클라이언트가 focus로 알려 줘요)
const isActive = (id) => [...(sockets.get(id) || [])].some((w) => w.active && w.readyState === 1);
const sendRaw = (userId, data) => { for (const ws of sockets.get(userId) || []) if (ws.readyState === 1) ws.send(data); };
function sendTo(userId, payload) { if (sockets.has(userId)) sendRaw(userId, JSON.stringify(payload)); }
// 여러 사람에게 같은 내용을 보낼 때는 글로 바꾸는 일을 한 번만 해요
function sendMany(ids, payload) {
  let data;
  for (const id of ids) if (sockets.has(id)) sendRaw(id, data || (data = JSON.stringify(payload)));
}
const broadcast = (payload) => sendMany([...sockets.keys()], payload);

// ----- 자주 쓰는 정보는 서버가 기억해요 (바꾸는 곳에서 꼭 지워 주세요) -----
// 한 번만 불러와서 약속(Promise)을 나눠 쓰고, 혹시 몰라 5분마다 새로 읽어요.
function memo(load, ttl = 300000) {
  const m = new Map();
  const f = (k) => {
    const c = m.get(k);
    if (c && c.until > Date.now()) return c.p;
    const e = { until: Date.now() + ttl, p: load(k) };
    m.set(k, e);
    e.p.catch(() => { if (m.get(k) === e) m.delete(k); });
    return e.p;
  };
  f.drop = (k) => m.delete(k);
  f.clear = () => m.clear();
  f.sweep = () => { const now = Date.now(); for (const [k, e] of m) if (e.until <= now) m.delete(k); };
  return f;
}
// 방 멤버: Map<userId, { read, mute }>
const members = memo(async (convId) => {
  const rows = await all('SELECT user_id, last_read, muted_until FROM members WHERE conv_id = ? ORDER BY rowid', [convId]);
  return new Map(rows.map((r) => [r.user_id, { read: Math.max(r.last_read, reads.get(convId + ':' + r.user_id)?.id || 0), mute: r.muted_until }]));
});
const memberIds = async (convId) => [...(await members(convId)).keys()];
const isMember = async (convId, uid) => (await members(convId)).has(uid);
const convInfo = memo((convId) => get('SELECT kind, name FROM convs WHERE id = ?', [convId]));
const blocksAll = memo(() => all('SELECT user_id, target_id FROM blocks'));
const isBlocked = async (uid, target) => (await blocksAll(0)).some((r) => r.user_id === uid && r.target_id === target);
const lastMsg = memo(async (convId) => ({ id: (await get('SELECT COALESCE(MAX(id),0) AS m FROM messages WHERE conv_id = ?', [convId])).m }));
const nickMemo = memo(async (id) => (await get('SELECT nickname FROM users WHERE id = ?', [id]))?.nickname || null);
setInterval(() => { for (const f of [members, convInfo, lastMsg, nickMemo]) f.sweep(); }, 600000).unref();

async function addMember(convId, uid) {
  // 새로 들어온 멤버는 이전 메시지를 읽은 것으로 쳐요 (예전 메시지의 '안 읽음' 숫자가 늘지 않게)
  await run('INSERT OR IGNORE INTO members (conv_id, user_id, last_read) VALUES (?,?,(SELECT COALESCE(MAX(id),0) FROM messages WHERE conv_id = ?))', [convId, uid, convId]);
  members.drop(convId);
}
// 읽음 처리: 바뀌었을 때만 같은 방 멤버들에게 바로 알리고, DB에는 1초쯤 모아서 한꺼번에 저장해요
const reads = new Map(); // 'convId:userId' -> { convId, uid, id } (아직 저장 안 된 읽음)
let readTimer = null, readJob = Promise.resolve();
function flushReads() {
  clearTimeout(readTimer); readTimer = null;
  readJob = readJob.then(async () => {
    const list = [...reads.entries()];
    if (!list.length) return;
    await client.batch(list.map(([, r]) => ({ sql: 'UPDATE members SET last_read = ? WHERE conv_id = ? AND user_id = ? AND last_read < ?', args: [r.id, r.convId, r.uid, r.id] })), 'write');
    for (const [k, r] of list) if (reads.get(k) === r) reads.delete(k);
  }).catch((e) => { console.error('읽음 저장 오류:', e.message); later(); });
  return readJob;
}
const later = () => { if (!readTimer) { readTimer = setTimeout(flushReads, 1000); readTimer.unref(); } };
async function markRead(convId, uid, upTo) {
  const mem = await members(convId), me = mem.get(uid);
  const id = upTo || (await lastMsg(convId)).id;
  if (!me || me.read >= id) return;
  me.read = id;
  reads.set(convId + ':' + uid, { convId, uid, id });
  later();
  sendMany(mem.keys(), { type: 'read', convId, userId: uid, lastRead: id });
}

// ---------- 직렬화 ----------
const USER_COLS = 'id, username, nickname, last_seen, avatar';
// 아이디는 로그인할 때 써서 바꿀 수 없으니, 욕이나 놀리는 말이 든 아이디는 다른 사람에게 보이지 않게 해요
const idSeen = new Map();
const idOk = (name) => { if (!idSeen.has(name)) idSeen.set(name, name === 'leegen' || !BadName.check(name)); return idSeen.get(name); };
const pubUser = (u) => ({ id: u.id, username: idOk(u.username) ? u.username : '', nickname: u.nickname, online: isOnline(u.id), lastSeen: u.last_seen,
  avatar: u.avatar ? '/api/avatars/' + u.avatar : null });
const pubMsg = (m) => ({
  id: m.id, convId: m.conv_id, userId: m.user_id, at: m.created_at,
  text: m.deleted ? '' : m.text, deleted: !!m.deleted, editedAt: m.edited_at || null,
  image: !m.deleted && m.image ? '/api/images/' + m.image : null,
  file: !m.deleted && m.file ? { url: '/api/files/' + m.file, name: m.file_name, size: m.file_size } : null,
  replyTo: m.reply_to || null, sys: !!m.sys,
  mentions: !m.deleted && m.mentions ? m.mentions.split(',').filter(Boolean).map(Number) : [],
  sticker: !m.deleted && m.sticker ? { id: m.sticker, url: stickerUrl(m.sticker) } : null
});
// 기본 스티커(public/stickers/b01.svg …)와 사용자가 만든 스티커
const BUILTIN_STICKERS = Array.from({ length: 12 }, (_, i) => 'b' + String(i + 1).padStart(2, '0'));
const stickerUrl = (id) => (BUILTIN_STICKERS.includes(id) ? `/stickers/${id}.svg` : `/api/stickers/${id}/img`);
const STICKER_ID = /^[a-f0-9]{24}$/;
async function stickerExists(id) {
  if (BUILTIN_STICKERS.includes(id)) return true;
  return STICKER_ID.test(id) && !!(await get('SELECT 1 AS x FROM stickers WHERE id = ?', [id]));
}
const Q_REACT = 'SELECT message_id, user_id, emoji FROM reactions WHERE message_id IN ', Q_STUCK = 'SELECT id, message_id, user_id, sticker_id, x, y, rot FROM msg_stickers WHERE message_id IN ';
const Q_REPLY = 'SELECT id, user_id, text, deleted, image, file_name, sticker FROM messages WHERE id IN ';
// 메시지를 화면용으로: 공감(이모지 반응), 붙인 스티커, 답장한 원래 메시지의 짧은 미리보기를 붙여요
function dress(rows, orig, rs, ss) {
  return rows.map((r) => {
    const m = pubMsg(r);
    const o = r.reply_to && orig.find((x) => x.id === r.reply_to);
    if (o) m.reply = { id: o.id, userId: o.user_id, deleted: !!o.deleted, text: o.deleted ? '' : o.text.slice(0, 120), image: !o.deleted && !!o.image, file: o.deleted ? null : o.file_name, sticker: !o.deleted && !!o.sticker };
    if (m.sys || m.deleted) return m;
    const mine = rs.filter((x) => x.message_id === m.id);
    if (mine.length) { m.reactions = {}; for (const x of mine) (m.reactions[x.emoji] = m.reactions[x.emoji] || []).push(x.user_id); }
    const st = ss.filter((x) => x.message_id === m.id);
    if (st.length) m.stuck = st.map((x) => ({ id: x.id, userId: x.user_id, sticker: x.sticker_id, url: stickerUrl(x.sticker_id), x: x.x, y: x.y, rot: x.rot }));
    return m;
  });
}
async function pubOne(row) {
  const [orig, rs, ss] = await many([[Q_REPLY + '(?)', [row.reply_to || 0]], [Q_REACT + '(?) ORDER BY created_at', [row.id]], [Q_STUCK + '(?) ORDER BY id', [row.id]]]);
  return dress([row], orig, rs, ss)[0];
}

// 내가 속한 대화 목록(멤버·마지막 메시지·안 읽은 수 포함)을 DB에 한 번만 다녀와서 만들어요
async function loadConvs(me, onlyId) {
  if (reads.size) await flushReads(); // 아직 저장 안 한 '읽음'이 있으면 먼저 저장
  const mine = '(SELECT conv_id FROM members WHERE user_id = ?' + (onlyId ? ' AND conv_id = ?' : '') + ')', a = onlyId ? [me, onlyId] : [me];
  const [convs, mem, last, unr, vts] = await many([
    [`SELECT * FROM convs WHERE id IN ${mine} ORDER BY id`, a],
    [`SELECT conv_id, user_id, last_read, muted_until FROM members WHERE conv_id IN ${mine} ORDER BY rowid`, a],
    [`SELECT * FROM messages WHERE id IN (SELECT MAX(id) FROM messages WHERE conv_id IN ${mine} GROUP BY conv_id)`, a],
    [`SELECT x.conv_id, COUNT(*) AS n, SUM(CASE WHEN x.mentions LIKE ? THEN 1 ELSE 0 END) AS mn
      FROM members mm JOIN messages x ON x.conv_id = mm.conv_id AND x.id > mm.last_read
      WHERE mm.user_id = ?${onlyId ? ' AND mm.conv_id = ?' : ''} AND x.user_id != ? AND x.deleted = 0 GROUP BY x.conv_id`, [`%,${me},%`, ...a, me]],
    [`SELECT conv_id, target_id, voter_id FROM votes WHERE conv_id IN ${mine} AND created_at > ?`, [...a, Date.now() - VOTE_TTL]]
  ]);
  const now = Date.now();
  return convs.map((c) => {
    const mm = mem.filter((x) => x.conv_id === c.id);
    const votes = {};
    for (const v of vts) if (v.conv_id === c.id) (votes[v.target_id] = votes[v.target_id] || []).push(v.voter_id);
    const l = last.find((x) => x.conv_id === c.id);
    return {
      id: c.id, kind: c.kind, name: c.name, visibility: c.visibility,
      code: c.kind === 'room' && c.visibility === 'public' ? c.code : null,
      ownerId: c.owner_id, createdAt: c.created_at,
      members: mm.map((x) => x.user_id),
      reads: Object.fromEntries(mm.map((x) => [x.user_id, x.last_read])),
      mutes: Object.fromEntries(mm.filter((x) => x.muted_until > now).map((x) => [x.user_id, x.muted_until])),
      votes,
      last: l ? pubMsg(l) : null,
      unread: unr.find((x) => x.conv_id === c.id)?.n || 0,
      mention: unr.find((x) => x.conv_id === c.id)?.mn || 0
    };
  });
}
async function notifyConv(convId, userIds) {
  // 접속한 사람 것만, 동시에 만들어요 (접속 안 한 사람은 다음에 열 때 새로 받아요)
  await Promise.all(userIds.filter(isOnline).map(async (uid) => {
    const [conv] = await loadConvs(uid, convId);
    if (conv) sendTo(uid, { type: 'conv', conv });
  }));
}
async function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += alphabet[crypto.randomInt(alphabet.length)];
    if (!(await get('SELECT 1 AS x FROM convs WHERE code = ?', [c]))) return c;
  }
}
// 새 메시지: 저장(DB 한 번)하자마자 모두에게 보내요. orig는 답장한 원래 메시지예요.
async function postMessage(convId, f, orig) {
  const cols = Object.keys(f);
  const [row] = await all(`INSERT INTO messages (conv_id, created_at, ${cols.join(', ')}) VALUES (?,?${',?'.repeat(cols.length)}) RETURNING *`, [convId, Date.now(), ...Object.values(f)]);
  const top = await lastMsg(convId);
  top.id = Math.max(top.id, row.id);
  const [msg] = dress([row], orig ? [orig] : [], [], []);
  sendMany(await memberIds(convId), { type: 'message', message: msg });
  await markRead(convId, row.user_id, row.id);
  notifyPush(convId, msg).catch((e) => console.error('푸시 오류:', e.message));
}
async function pushUpdate(convId, row) {
  const msg = await pubOne(row);
  sendMany(await memberIds(convId), { type: 'message_update', message: msg });
}

async function notifyPush(convId, msg) {
  const blockers = new Set((await blocksAll(0)).filter((r) => r.target_id === msg.userId).map((r) => r.user_id));
  // 지금 디톡 화면을 보고 있는 사람은 앱 안에서 바로 보이니까 휴대폰 알림을 보내지 않아요
  const targets = (await memberIds(convId)).filter((id) => id !== msg.userId && (msg.sys || !blockers.has(id)) && !isActive(id));
  if (!targets.length) return;
  const subs = await all(`SELECT * FROM push_subs WHERE user_id IN (${targets.map(() => '?').join(',')})`, targets);
  if (!subs.length) return;
  const conv = await convInfo(convId);
  const sender = (await nickMemo(msg.userId)) || '친구';
  const preview = msg.image ? '사진을 보냈어요' : msg.file ? '파일을 보냈어요: ' + msg.file.name : msg.sticker ? '스티커를 보냈어요' : msg.text.replace(/\s+/g, ' ').slice(0, 120);
  const title = conv.kind === 'dm' ? sender : conv.name;
  const normal = JSON.stringify({ title, body: msg.sys ? msg.text : conv.kind === 'dm' ? preview : sender + ': ' + preview, convId });
  const mentioned = JSON.stringify({ title, body: `${sender}님이 회원님을 언급했어요: ${preview}`, convId, mention: true });
  const ment = new Set(msg.mentions || []);
  const quiet = JSON.stringify({ title: '디톡', body: '새 메시지가 왔어요', convId });
  await pushAll(subs, (sub) => (sub.hide ? quiet : ment.has(sub.user_id) ? mentioned : normal));
}
async function pushAll(subs, bodyOf) {
  await Promise.all(subs.map(async (sub) => {
    try {
      // urgency 'high': 휴대폰이 잠자기(절전) 중이어도 바로 깨워서 알림을 띄워요. 'normal'이면 앱을 열 때까지 미뤄질 수 있어요.
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, bodyOf(sub),
        { TTL: 12 * 3600, urgency: 'high', timeout: 8000 });
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await run('DELETE FROM push_subs WHERE endpoint = ?', [sub.endpoint]).catch(() => {});
    }
  }));
}

// ---------- HTTP ----------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.get('/healthz', (req, res) => res.type('text').send('ok')); // 잠들지 않게 외부에서 주기적으로 두드리는 주소
// 디톡 레이서 R 기록에는 주행 기록(고스트)이 같이 와서 조금 커요
app.use('/api/rr/record', express.json({ limit: '800kb' }));
app.use('/api/snow/record', express.json({ limit: '90kb' }));
app.use(express.json({ limit: '20kb' }));
const assets = cdn({ base: process.env.ASSET_BASE, pub: path.join(__dirname, 'public') }), CDN = assets.origin ? ' ' + assets.origin : '';
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self' ws: wss: blob: data: https://www.tradingview-widget.com" + CDN + "; " +
    "img-src 'self' data: blob: https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com" + CDN + "; frame-src https://www.youtube-nocookie.com https://www.instagram.com https://www.tradingview-widget.com https://0602leeha.github.io; media-src 'self' blob:");
  next();
});
// 3D 라이브러리(three.js) — 디톡 레이서 화면을 열 때만 내려받아요.
// examples 폴더 파일은 import 'three'를 쓰는데 브라우저는 그 이름을 몰라서, 실제 주소로 바꿔서 보내요.
const THREE_DIR = path.join(__dirname, 'node_modules', 'three');
const threeCache = new Map();
app.get(/^\/vendor\/three\/(build|jsm)\/([\w\/.-]+\.js)$/, (req, res) => {
  const kind = req.params[0], rel = req.params[1];
  if (rel.includes('..')) return res.status(404).end();
  const key = kind + '/' + rel;
  let body = threeCache.get(key);
  if (body === undefined) {
    try {
      body = fs.readFileSync(path.join(THREE_DIR, kind === 'build' ? 'build' : 'examples/jsm', rel), 'utf8');
      if (kind === 'jsm') body = body.replace(/from\s*['"]three['"]/g, "from '/vendor/three/build/three.module.js'");
      body = Buffer.from(body);
      body.tag = '"' + crypto.createHash('sha1').update(body).digest('base64url') + '"'; // 큰 파일이라 표식 계산은 한 번만
    } catch { body = null; }
    threeCache.set(key, body);
  }
  if (body === null) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=604800').type('application/javascript');
  squeeze.send(req, res, 'three/' + key, body.tag, body).catch(() => res.destroy());
});
// 파일 표식(ETag)은 내용으로 만들어요. 기본 표식은 저장된 시각이라, 서버를 새로 올릴 때마다
// 바뀌지 않은 그림까지 모두 다시 내려받게 돼요.
const etags = new Map();
function contentTag(file, stat) {
  const key = stat.size + ':' + stat.mtimeMs;
  let c = etags.get(file);
  if (!c || c.key !== key) etags.set(file, (c = { key, tag: '"' + crypto.createHash('sha1').update(fs.readFileSync(file)).digest('base64url') + '"' }));
  return c.tag;
}
// 게임 파일은 허락받고 가입한 사람만 받을 수 있어요
app.use((req, res, next) => {
  let p; try { p = path.posix.normalize(decodeURIComponent(req.path).replace(/\\/g, '/').replace(/\/+/g, '/')); } catch { return res.status(400).end(); } // %70op, //pop 처럼 바꿔 적어도 똑같이 막아요
  if (!/^\/pop(\/|$)/i.test(p)) return next();
  userFromReq(req).then((u) => { if (!u) return res.status(401).end(); res.set('Cache-Control', 'private, no-cache'); next(); }, next);
});
app.use(assets.use);
app.use(squeeze.files(path.join(__dirname, 'public'), contentTag));
app.use('/api', squeeze.api);
app.use(express.static(path.join(__dirname, 'public'), { lastModified: false, setHeaders: (res, file, stat) => res.setHeader('ETag', contentTag(file, stat)) }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => {
  console.error(e);
  res.status(500).json({ error: '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
});
const USERNAME_RE = /^[a-z0-9_]{4,20}$/;
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const auth = wrap(async (req, res, next) => {
  const u = await userFromReq(req);
  if (!u) return bad(res, '로그인이 필요해요.', 401);
  req.user = u;
  next();
});

const ytMini = createYtMini({ app, auth, bad });

// ---------- 가입 허락 ----------
// 가입하면 바로 계정이 생기지 않고, 관리자가 허락해야 생겨요. (허락해 줄 관리자가 아직 없으면 바로 가입돼요)
// 기다리는 사람은 users에 없어서 친구 목록에도 안 보이고 아무 기능도 쓸 수 없어요
const WAIT_DAYS = 30, WAIT_MAX = 100;
const bossId = async () => (await get("SELECT id FROM users WHERE username = 'leegen'"))?.id;
const idTaken = async (u) => !!(await get('SELECT 1 AS x FROM users WHERE username = ? UNION SELECT 1 FROM signups WHERE username = ? AND user_id IS NULL', [u, u]));
const waitCount = async () => (await get('SELECT COUNT(*) AS n FROM signups WHERE user_id IS NULL')).n;
const waitCookie = (tok) => `wait=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${tok ? WAIT_DAYS * 86400 : 0}${IS_PROD ? '; Secure' : ''}`;
async function addUser(username, nickname, hash) {
  const id = (await run('INSERT INTO users (username, nickname, pw_hash, created_at) VALUES (?,?,?,?)', [username, nickname, hash, Date.now()])).id;
  broadcast({ type: 'user', user: pubUser(await get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, [id])) });
  return id;
}
async function askBoss(boss, nickname) {
  const n = await waitCount(); sendTo(boss, { type: 'signup', n, nick: nickname });
  if (isActive(boss)) return;
  const body = JSON.stringify({ title: '🙋 디톡 가입 신청', body: `${nickname} 님이 가입 허락을 기다려요.`, notice: 'signup' });
  await pushAll(await all('SELECT * FROM push_subs WHERE user_id = ?', [boss]), () => body);
}
// 기다리는 화면이 물어봐요: wait(기다리는 중) / ok(허락, 바로 로그인) / no(거절됐거나 신청이 없음)
app.get('/api/signup/status', wrap(async (req, res) => {
  const tok = parseCookies(req.headers.cookie).wait, r = tok && await get('SELECT * FROM signups WHERE token = ?', [tok]);
  if (r && !r.user_id) return res.json({ state: 'wait', nickname: r.nickname });
  if (!r || !(await get('SELECT 1 AS x FROM users WHERE id = ?', [r.user_id]))) { if (tok) res.setHeader('Set-Cookie', waitCookie('')); return res.json({ state: tok ? 'no' : 'none' }); }
  await run('DELETE FROM signups WHERE id = ?', [r.id]);
  await startSession(res, r.user_id, true);
  res.setHeader('Set-Cookie', [res.getHeader('Set-Cookie'), waitCookie('')].flat());
  res.json({ state: 'ok' });
}));
// 신청 취소: 적었던 정보를 바로 지워요
app.post('/api/signup/cancel', wrap(async (req, res) => {
  const tok = parseCookies(req.headers.cookie).wait; if (tok) await run('DELETE FROM signups WHERE token = ? AND user_id IS NULL', [tok]);
  const boss = await bossId(); if (boss) sendTo(boss, { type: 'signup', n: await waitCount() });
  res.setHeader('Set-Cookie', waitCookie('')); res.json({ ok: true });
}));

app.get('/api/username-check', wrap(async (req, res) => {
  const u = String(req.query.u || '').toLowerCase();
  if (!USERNAME_RE.test(u)) return res.json({ ok: false, reason: '영문 소문자, 숫자, _ 로 4~20자여야 해요.' });
  if (u !== 'leegen' && BadName.check(u)) return res.json({ ok: false, reason: '이 아이디는 쓸 수 없어요. 다른 아이디를 골라 주세요.' });
  if (await idTaken(u)) return res.json({ ok: false, reason: '이미 사용 중인 아이디예요.' });
  res.json({ ok: true });
}));

app.post('/api/signup', wrap(async (req, res) => {
  if (limited(req)) return bad(res, '잠시 후 다시 시도해 주세요.', 429);
  const username = String(req.body.username || '').toLowerCase();
  const nickname = String(req.body.nickname || '').trim();
  const password = String(req.body.password || '');
  if (!nickname || [...nickname].length > 12) return bad(res, '닉네임은 1~12자로 입력해 주세요.');
  if (username !== 'leegen') {
    const why = BadName.check(nickname, { others: [...await nicksExcept(0), ...(await all('SELECT nickname FROM signups WHERE user_id IS NULL')).map((r) => r.nickname)] }) || (BadName.check(username) && '이 아이디는 쓸 수 없어요. 다른 아이디를 골라 주세요.');
    if (why) return bad(res, why);
  }
  if (!USERNAME_RE.test(username)) return bad(res, '아이디는 영문 소문자, 숫자, _ 로 4~20자여야 해요.');
  if (password.length < 8 || password.length > 100) return bad(res, '비밀번호는 8자 이상이어야 해요.');
  const boss = username === 'leegen' ? null : await bossId(), hash = await hashPw(password);
  let id;
  try {
    if (await idTaken(username)) return bad(res, '이미 사용 중인 아이디예요.', 409);
    if (boss) {
      if (await waitCount() >= WAIT_MAX) return bad(res, '지금은 가입 신청이 너무 많아요. 나중에 다시 해 주세요.', 429);
      const tok = crypto.randomBytes(32).toString('hex');
      await run('DELETE FROM signups WHERE username = ? AND user_id IS NOT NULL', [username]);
      await run('INSERT INTO signups (username, nickname, pw_hash, token, created_at) VALUES (?,?,?,?,?)', [username, nickname, hash, tok, Date.now()]);
      res.setHeader('Set-Cookie', waitCookie(tok));
      askBoss(boss, nickname).catch((e) => console.error('가입 알림 오류:', e.message));
      return res.json({ ok: true, wait: true });
    }
    id = await addUser(username, nickname, hash);
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e.message))) return bad(res, '이미 사용 중인 아이디예요.', 409);
    throw e;
  }
  await startSession(res, id, true);
  res.json({ ok: true });
}));

app.post('/api/login', wrap(async (req, res) => {
  if (limited(req)) return bad(res, '잠시 후 다시 시도해 주세요.', 429);
  const username = String(req.body.username || '').toLowerCase();
  const password = String(req.body.password || '');
  const u = await get('SELECT * FROM users WHERE username = ?', [username]);
  const w = u ? null : await get('SELECT * FROM signups WHERE username = ? AND user_id IS NULL', [username]);
  const ok = (await checkPw(password, (u || w)?.pw_hash || DUMMY_HASH)) && (u || w);
  if (ok && w) { res.setHeader('Set-Cookie', waitCookie(w.token)); return res.json({ ok: true, wait: true }); } // 아직 허락을 기다리는 사람
  if (!ok) return bad(res, '아이디 또는 비밀번호가 맞지 않아요.', 401);
  await startSession(res, u.id, !!req.body.remember);
  res.json({ ok: true });
}));

app.post('/api/logout', wrap(async (req, res) => {
  const tok = parseCookies(req.headers.cookie).sid;
  if (tok) { sessCache.delete(tok); await run('DELETE FROM sessions WHERE token = ?', [tok]); }
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  res.json({ ok: true });
}));

app.get('/api/config', (req, res) => res.json({
  operator: process.env.OPERATOR_NAME || '', contact: process.env.CONTACT_EMAIL || ''
}));

// 회원 탈퇴: 내 계정, 내가 보낸 메시지·사진, 내 1:1 대화를 모두 삭제해요
app.post('/api/me/delete', auth, wrap(async (req, res) => {
  const u = await get('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!(await checkPw(String(req.body.password || ''), u.pw_hash))) return bad(res, '비밀번호가 맞지 않아요.', 401);
  const id = u.id;
  const dms = (await all(`SELECT c.id FROM convs c JOIN members m ON m.conv_id = c.id WHERE c.kind = 'dm' AND m.user_id = ?`, [id])).map((r) => r.id);
  const rooms = (await all(`SELECT c.id FROM convs c JOIN members m ON m.conv_id = c.id WHERE c.kind = 'room' AND m.user_id = ?`, [id])).map((r) => r.id);
  await skyIsle.leave(id);
  await plaza.leave(id);
  const t = await client.transaction('write');
  try {
    await t.execute({ sql: 'DELETE FROM images WHERE name IN (SELECT image FROM messages WHERE user_id = ? AND image IS NOT NULL)', args: [id] });
    await t.execute({ sql: 'DELETE FROM images WHERE name IN (SELECT file FROM messages WHERE user_id = ? AND file IS NOT NULL)', args: [id] });
    await t.execute({ sql: 'DELETE FROM push_subs WHERE user_id = ?', args: [id] });
    await t.execute({ sql: 'DELETE FROM dol_ideas WHERE user_id = ?', args: [id] });
    await kartShop.removeUser(t, id);
    await racerR.removeUser(t, id);
    await snow.removeUser(t, id);
    await skyIsle.removeUser(t, id);
    await plaza.removeUser(t, id);
    await pop.removeUser(t, id);
    await fc.removeUser(t, id);
    await tactic.removeUser(t, id);
    await stock.removeUser(t, id);
    if (u.avatar) await t.execute({ sql: 'DELETE FROM images WHERE name = ?', args: [u.avatar] });
    await t.execute({ sql: 'DELETE FROM blocks WHERE user_id = ? OR target_id = ?', args: [id, id] });
    await t.execute({ sql: 'DELETE FROM votes WHERE voter_id = ? OR target_id = ?', args: [id, id] });
    await t.execute({ sql: 'DELETE FROM bans WHERE user_id = ?', args: [id] });
    await t.execute({ sql: 'DELETE FROM reactions WHERE user_id = ? OR message_id IN (SELECT id FROM messages WHERE user_id = ?)', args: [id, id] });
    await t.execute({ sql: 'DELETE FROM msg_stickers WHERE user_id = ? OR message_id IN (SELECT id FROM messages WHERE user_id = ?) OR sticker_id IN (SELECT id FROM stickers WHERE owner_id = ?)', args: [id, id, id] });
    await t.execute({ sql: 'DELETE FROM my_stickers WHERE user_id = ? OR sticker_id IN (SELECT id FROM stickers WHERE owner_id = ?)', args: [id, id] });
    await t.execute({ sql: 'DELETE FROM stickers WHERE owner_id = ?', args: [id] });
    for (const c of dms) {
      await t.execute({ sql: 'DELETE FROM images WHERE conv_id = ?', args: [c] });
      await t.execute({ sql: 'DELETE FROM messages WHERE conv_id = ?', args: [c] });
      await t.execute({ sql: 'DELETE FROM members WHERE conv_id = ?', args: [c] });
      await t.execute({ sql: 'DELETE FROM convs WHERE id = ?', args: [c] });
    }
    await t.execute({ sql: 'DELETE FROM messages WHERE user_id = ?', args: [id] });
    await t.execute({ sql: 'DELETE FROM members WHERE user_id = ?', args: [id] });
    await t.execute({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [id] });
    await t.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [id] });
    await t.commit();
  } catch (e) { await t.rollback(); throw e; } finally { t.close(); }
  for (const [k, v] of sessCache) if (v.uid === id) sessCache.delete(k);
  for (const f of [members, blocksAll, lastMsg, nickMemo, convInfo]) f.clear();
  for (const r of rooms) await afterLeave(r).catch((e) => console.error(e));
  for (const ws of sockets.get(id) || []) ws.close();
  res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
  broadcast({ type: 'user_removed', userId: id });
  res.json({ ok: true });
}));

kartShop.routes(app, auth, wrap, bad);
racerR.routes(app, auth, wrap, bad);
snow.routes(app, auth, wrap, bad);
skyIsle.routes(app, auth, wrap, bad);
pop.routes(app, auth, wrap, bad);
fc.routes(app, auth, wrap, bad);
tactic.routes(app, auth, wrap, bad);
stock.routes(app, auth, wrap, bad);
app.get('/api/push/key', auth, (req, res) => res.json({ key: VAPID_PUBLIC }));
app.post('/api/push/subscribe', auth, wrap(async (req, res) => {
  const { endpoint, keys } = req.body.subscription || {};
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') {
    return bad(res, '알림 정보가 올바르지 않아요.');
  }
  if (!allowedPushEndpoint(endpoint)) return bad(res, '지원하지 않는 알림 서비스예요.');
  await run(`INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at, hide) VALUES (?,?,?,?,?,?)
             ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, hide = excluded.hide`,
    [endpoint, req.user.id, keys.p256dh, keys.auth, Date.now(), req.body.hide ? 1 : 0]);
  res.json({ ok: true });
}));
// 알림 내용 숨기기: 이 기기 알림에는 누가 뭐라고 했는지 싣지 않아요 (서버가 처음부터 안 보내요)
app.post('/api/push/hide', auth, wrap(async (req, res) => {
  await run('UPDATE push_subs SET hide = ? WHERE endpoint = ? AND user_id = ?', [req.body.hide ? 1 : 0, String(req.body.endpoint || ''), req.user.id]);
  res.json({ ok: true });
}));
app.post('/api/push/unsubscribe', auth, wrap(async (req, res) => {
  await run('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?', [String(req.body.endpoint || ''), req.user.id]);
  res.json({ ok: true });
}));

// ---------- 닉네임 바꾸기 ----------
const nicksExcept = async (id) => (await all('SELECT nickname FROM users WHERE id <> ? AND nick_must = 0', [id])).map((r) => r.nickname);
async function setNick(id, nick, must) {
  const u = await get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, [id]);
  if (!u) return;
  await run(`UPDATE users SET nickname = ?, nick_must = ?${must ? ', nick_old = ?' : ''} WHERE id = ?`, must ? [nick, 1, u.nickname, id] : [nick, 0, id]);
  // "○○ 님이 들어왔어요" 같은 지난 안내 글에 남은 이름도 바꿔요
  if (u.nickname !== nick) await run('UPDATE messages SET text = REPLACE(text, ?, ?) WHERE sys = 1 AND instr(text, ?) > 0', [u.nickname + ' 님', nick + ' 님', u.nickname + ' 님']);
  nickMemo.drop(id);
  for (const [k, v] of sessCache) if (v.uid === id) sessCache.delete(k);
  broadcast({ type: 'user', user: pubUser({ ...u, nickname: nick }) });
  sendTo(id, { type: 'nick', nickname: nick, must: !!must });
}
// 서버가 켜질 때 지금 있는 닉네임을 모두 검사해서, 걸리면 임시 이름으로 바꾸고 들어올 때 새로 정하게 해요
async function fixNicks() {
  const us = await all('SELECT id, username, nickname, nick_must FROM users');
  let n = 0;
  for (const u of us) {
    if (u.nick_must || await kartShop.isAdmin(u.id)) continue;
    if (!BadName.check(u.nickname, { others: us.filter((o) => o.id !== u.id).map((o) => o.nickname) })) continue;
    await setNick(u.id, '친구' + u.id, true); n++;
  }
  if (n) console.log(`닉네임 ${n}개를 임시 이름으로 바꿨어요.`);
}
const nickForm = (req) => String(req.body.nickname || '').trim();
app.post('/api/me/nickname', auth, wrap(async (req, res) => {
  const u = await get('SELECT nick_must FROM users WHERE id = ?', [req.user.id]), nick = nickForm(req);
  if (!u || !u.nick_must) return bad(res, '지금은 닉네임을 바꿀 수 없어요.', 403);
  if (!nick || [...nick].length > 12) return bad(res, '닉네임은 1~12자로 입력해 주세요.');
  const why = BadName.check(nick, { others: await nicksExcept(req.user.id) });
  if (why) return bad(res, why);
  await setNick(req.user.id, nick, false);
  res.json({ ok: true });
}));
const adminOnly = wrap(async (req, res, next) => ((await kartShop.isAdmin(req.user.id)) ? next() : bad(res, '관리자만 할 수 있어요.', 403)));
// 관리자: 이름을 비우면 임시 이름으로 바꾸고 본인이 새로 정하게 해요
app.post('/api/admin/nickname', auth, adminOnly, wrap(async (req, res) => {
  const id = Number(req.body.id), nick = nickForm(req);
  if (!(await get('SELECT 1 AS x FROM users WHERE id = ?', [id]))) return bad(res, '없는 친구예요.');
  if ([...nick].length > 12) return bad(res, '닉네임은 12자까지예요.');
  if (!nick && await kartShop.isAdmin(id)) return bad(res, '관리자 이름은 직접 적어서 바꿔 주세요.');
  await setNick(id, nick || '친구' + id, !nick);
  res.json({ ok: true });
}));
app.get('/api/admin/nicknames', auth, adminOnly, wrap(async (req, res) => {
  res.json({ list: (await all('SELECT id, nickname, nick_old, nick_must FROM users WHERE nick_old IS NOT NULL ORDER BY nick_must DESC, id')).map((r) => ({ id: r.id, now: r.nickname, old: r.nick_old, must: !!r.nick_must })) });
}));

// 관리자: 가입 신청 허락하기 / 거절하기
app.get('/api/admin/signups', auth, adminOnly, wrap(async (req, res) => {
  res.json({ list: (await all('SELECT id, username, nickname, created_at FROM signups WHERE user_id IS NULL ORDER BY id')).map((r) => ({ id: r.id, username: r.username, nick: r.nickname, at: r.created_at })) });
}));
app.post('/api/admin/signup', auth, adminOnly, wrap(async (req, res) => {
  const id = Number(req.body.id) || 0;
  if (req.body.ok === true) {
    // 두 번 눌러도 한 번만: 먼저 자리를 잡은 요청만 계정을 만들어요
    const [r] = await all('UPDATE signups SET user_id = 0 WHERE id = ? AND user_id IS NULL RETURNING *', [id]);
    if (!r) return bad(res, '이미 처리했거나 취소한 신청이에요.', 409);
    try { await run('UPDATE signups SET user_id = ?, pw_hash = ? WHERE id = ?', [await addUser(r.username, r.nickname, r.pw_hash), '', id]); }
    catch (e) { await run('UPDATE signups SET user_id = NULL WHERE id = ?', [id]); throw e; }
  } else if (!(await all('DELETE FROM signups WHERE id = ? AND user_id IS NULL RETURNING id', [id])).length) return bad(res, '이미 처리했거나 취소한 신청이에요.', 409);
  const n = await waitCount(); sendTo(req.user.id, { type: 'signup', n });
  res.json({ ok: true, n });
}));

// ---------- 전체 공지 ----------
// 접속한 사람에게는 바로 화면 위에 띄우고, 지금 안 보고 있는 사람에게는 휴대폰 알림을 보내요. 나중에 들어온 사람도 일주일 안의 최근 공지는 볼 수 있어요
const NOTICE_DAYS = 7;
let topNotice; // 가장 최근 공지 (undefined: 아직 안 읽음, null: 없음)
const pubNotice = (r) => (r ? { id: r.id, text: r.text, at: r.created_at } : null);
const latestNotice = async () => { if (topNotice === undefined) topNotice = pubNotice(await get('SELECT * FROM notices ORDER BY id DESC LIMIT 1')); return topNotice && topNotice.at > Date.now() - NOTICE_DAYS * 86400000 ? topNotice : null; };
app.get('/api/notices', auth, wrap(async (req, res) => { res.json({ list: (await all('SELECT * FROM notices ORDER BY id DESC LIMIT 30')).map(pubNotice) }); }));
app.post('/api/admin/notice', auth, adminOnly, wrap(async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return bad(res, '공지 내용을 적어 주세요.');
  if ([...text].length > 500) return bad(res, '공지는 500자까지 적을 수 있어요.');
  const [row] = await all('INSERT INTO notices (text, created_at) VALUES (?,?) RETURNING *', [text, Date.now()]);
  topNotice = pubNotice(row);
  broadcast({ type: 'notice', notice: topNotice });
  const subs = (await all('SELECT * FROM push_subs')).filter((s) => s.user_id !== req.user.id && !isActive(s.user_id)), body = JSON.stringify({ title: '📣 디톡 전체 공지', body: text.replace(/\s+/g, ' ').slice(0, 160), notice: row.id });
  pushAll(subs, () => body).catch((e) => console.error('공지 알림 오류:', e.message));
  res.json({ ok: true, notice: topNotice, online: sockets.size });
}));
app.post('/api/admin/notice/delete', auth, adminOnly, wrap(async (req, res) => {
  const id = Number(req.body.id) || 0;
  await run('DELETE FROM notices WHERE id = ?', [id]);
  topNotice = undefined;
  broadcast({ type: 'notice_removed', id });
  res.json({ ok: true });
}));

// ---------- 디톡 오브 레전드(DOL) 캐릭터 아이디어 ----------
const DOL_KINDS = ['탱커', '전사', '암살자', '마법사', '원거리 딜러', '서포터', '기타'], DOL_DAY = 5;
app.post('/api/dol/ideas', auth, wrap(async (req, res) => {
  const one = (v, n) => [...String(v || '').trim()].slice(0, n).join(''), name = one(req.body.name, 20), text = one(req.body.text, 500), kind = DOL_KINDS.includes(req.body.kind) ? req.body.kind : '기타';
  if (!name) return bad(res, '캐릭터 이름을 적어 주세요.');
  if ([...text].length < 5) return bad(res, '어떤 캐릭터인지 조금 더 적어 주세요. (5글자 이상)');
  if (BadName.hardWord(name) || BadName.hardWord(text)) return bad(res, '욕설은 빼고 적어 주세요.');
  if ((await get('SELECT COUNT(*) AS n FROM dol_ideas WHERE user_id = ? AND created_at > ?', [req.user.id, Date.now() - 86400000])).n >= DOL_DAY) return bad(res, `아이디어는 하루에 ${DOL_DAY}개까지 보낼 수 있어요. 내일 또 보내 주세요!`, 429);
  await run('INSERT INTO dol_ideas (user_id, name, kind, text, created_at) VALUES (?,?,?,?,?)', [req.user.id, name, kind, text, Date.now()]);
  res.json({ ok: true });
}));
app.get('/api/dol/ideas', auth, adminOnly, wrap(async (req, res) => {
  res.json({ list: (await all('SELECT i.id, i.user_id, i.name, i.kind, i.text, i.created_at, u.nickname FROM dol_ideas i JOIN users u ON u.id = i.user_id ORDER BY i.id DESC LIMIT 500')).map((r) => ({ id: r.id, uid: r.user_id, nick: r.nickname, name: r.name, kind: r.kind, text: r.text, at: r.created_at })) });
}));

app.get('/api/state', auth, wrap(async (req, res) => {
  const me = req.user.id;
  const [users, convs, blk, mine, admin, notice] = await Promise.all([
    all(`SELECT ${USER_COLS} FROM users ORDER BY nickname`),
    loadConvs(me),
    blocksAll(0),
    get('SELECT nick_must FROM users WHERE id = ?', [me]),
    kartShop.isAdmin(me),
    latestNotice()
  ]);
  const signups = admin ? await waitCount() : undefined;
  const blocked = blk.filter((r) => r.user_id === me).map((r) => r.target_id);
  res.json({ me: { id: me, nickname: req.user.nickname, username: req.user.username, nickMust: !!(mine && mine.nick_must), admin: admin || undefined, signups }, users: users.map(pubUser), convs, blocked, yt: ytMini.on(), notice });
}));

app.get('/api/convs/:id/messages', auth, wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!(await isMember(id, req.user.id))) return bad(res, '참여 중인 채팅이 아니에요.', 403);
  const before = Number(req.query.before) || 0;
  const page = 'FROM messages WHERE conv_id = ? AND id < ? ORDER BY id DESC LIMIT 50', a = [id, before || Number.MAX_SAFE_INTEGER];
  const [rows, orig, rs, ss] = await many([[`SELECT * ${page}`, a], [`${Q_REPLY}(SELECT reply_to FROM (SELECT reply_to ${page}))`, a],
    [`${Q_REACT}(SELECT id FROM (SELECT id ${page})) ORDER BY created_at`, a], [`${Q_STUCK}(SELECT id FROM (SELECT id ${page})) ORDER BY id`, a]]);
  res.json({ messages: dress(rows.reverse(), orig, rs, ss) });
}));

app.post('/api/rooms', auth, wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const visibility = req.body.visibility === 'private' ? 'private' : 'public';
  if (!name || [...name].length > 30) return bad(res, '채팅방 이름은 1~30자로 입력해 주세요.');
  const wanted = [...new Set((Array.isArray(req.body.invite) ? req.body.invite : []).map(Number))]
    .filter((id) => id && id !== req.user.id).slice(0, 100);
  const valid = wanted.length
    ? (await all(`SELECT id FROM users WHERE id IN (${wanted.map(() => '?').join(',')})`, wanted)).map((r) => r.id) : [];
  const code = visibility === 'public' ? await newCode() : null;
  const t = await client.transaction('write');
  let convId;
  try {
    const r = await t.execute({ sql: 'INSERT INTO convs (kind, name, visibility, code, owner_id, created_at) VALUES (?,?,?,?,?,?)',
      args: ['room', name, visibility, code, req.user.id, Date.now()] });
    convId = Number(r.lastInsertRowid);
    for (const u of [req.user.id, ...valid]) {
      await t.execute({ sql: 'INSERT OR IGNORE INTO members (conv_id, user_id, last_read) VALUES (?,?,0)', args: [convId, u] });
    }
    await t.commit();
  } catch (e) { await t.rollback(); throw e; } finally { t.close(); }
  members.drop(convId);
  await notifyConv(convId, await memberIds(convId));
  res.json({ id: convId });
}));

app.post('/api/rooms/join', auth, wrap(async (req, res) => {
  const code = String(req.body.code || '').trim().toUpperCase();
  const c = req.body.id ? await get("SELECT * FROM convs WHERE id = ? AND kind = 'room'", [Number(req.body.id)])
    : await get('SELECT * FROM convs WHERE code = ?', [code]);
  if (!c || c.visibility !== 'public') return bad(res, req.body.id ? '들어갈 수 없는 채팅방이에요.' : '초대 코드를 찾을 수 없어요.', 404);
  if (await get('SELECT 1 AS x FROM bans WHERE conv_id = ? AND user_id = ?', [c.id, req.user.id])) return bad(res, '이 채팅방에서 내보내져서 다시 들어갈 수 없어요.', 403);
  if (await isMember(c.id, req.user.id)) return res.json({ id: c.id });
  await addMember(c.id, req.user.id);
  await sysMessage(c.id, req.user.id, `👋 ${req.user.nickname} 님이 들어왔어요.`);
  await notifyConv(c.id, await memberIds(c.id));
  res.json({ id: c.id });
}));

// 게임 로비: 모두가 같이 쓰는 오픈채팅방 하나씩 (없으면 만들어요). 초대 코드는 고정이에요
const LOBBIES = {
  kart: { code: 'RACERS', name: '🏎️ 디톡 레이서 로비', hi: '🏎️', place: '레이서 로비' },
  spy: { code: 'NIGHTS', name: '🕵️ 밤의 학교 로비', hi: '🕵️', place: '밤의 학교 로비' }
};
for (const [kind, L] of Object.entries(LOBBIES)) app.post(`/api/${kind}/lobby`, auth, wrap(async (req, res) => {
  let c = await get('SELECT * FROM convs WHERE code = ?', [L.code]);
  if (!c) {
    const admin = await get("SELECT id FROM users WHERE username = 'leegen'");
    await run('INSERT OR IGNORE INTO convs (kind, name, visibility, code, owner_id, created_at) VALUES (?,?,?,?,?,?)',
      ['room', L.name, 'public', L.code, admin ? admin.id : req.user.id, Date.now()]);
    c = await get('SELECT * FROM convs WHERE code = ?', [L.code]);
  }
  if (await get('SELECT 1 AS x FROM bans WHERE conv_id = ? AND user_id = ?', [c.id, req.user.id])) return bad(res, `${L.place}에서 내보내져서 들어갈 수 없어요.`, 403);
  if (!(await isMember(c.id, req.user.id))) {
    await addMember(c.id, req.user.id);
    await sysMessage(c.id, req.user.id, `${L.hi} ${req.user.nickname} 님이 ${L.place}에 들어왔어요.`);
    await notifyConv(c.id, await memberIds(c.id));
  }
  res.json({ id: c.id });
}));

app.post('/api/dm', auth, wrap(async (req, res) => {
  const other = Number(req.body.userId);
  if (!other || other === req.user.id || !(await get('SELECT 1 AS x FROM users WHERE id = ?', [other]))) {
    return bad(res, '대화할 친구를 찾을 수 없어요.', 404);
  }
  if (await isBlocked(req.user.id, other)) return bad(res, '차단한 친구예요. 차단을 풀면 대화할 수 있어요.', 403);
  const key = [req.user.id, other].sort((a, b) => a - b).join('-');
  let c = await get('SELECT id FROM convs WHERE dm_key = ?', [key]);
  if (!c) {
    try {
      const id = (await run('INSERT INTO convs (kind, dm_key, created_at) VALUES (?,?,?)', ['dm', key, Date.now()])).id;
      await addMember(id, req.user.id); await addMember(id, other);
      c = { id };
      await notifyConv(id, [req.user.id, other]);
    } catch (e) { // 동시에 만들어졌다면 기존 것을 사용
      c = await get('SELECT id FROM convs WHERE dm_key = ?', [key]);
      if (!c) throw e;
    }
  }
  res.json({ id: c.id });
}));

// ----- 이미지 (DB에 저장 → 서버 디스크가 없어도 유지됨) -----
function sniffImage(b) {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.length > 6 && b.subarray(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}
const MIME = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };

app.post('/api/convs/:id/images', auth, express.raw({ type: () => true, limit: MAX_IMG }), wrap(async (req, res) => {
  const convId = Number(req.params.id);
  if (!(await isMember(convId, req.user.id))) return bad(res, '참여 중인 채팅이 아니에요.', 403);
  const why = await cannotSend(convId, req.user.id);
  if (why) return bad(res, why, 403);
  const reply = await replyOf(convId, req.query.replyTo);
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return bad(res, '이미지를 선택해 주세요.');
  const ext = sniffImage(buf);
  if (!ext) return bad(res, 'JPG, PNG, GIF, WEBP 이미지만 보낼 수 있어요.');
  const name = crypto.randomBytes(16).toString('hex') + '.' + ext;
  await run('INSERT INTO images (name, conv_id, mime, data) VALUES (?,?,?,?)', [name, convId, MIME[ext], buf]);
  await postMessage(convId, { user_id: req.user.id, text: '', image: name, reply_to: reply ? reply.id : null }, reply);
  res.json({ ok: true });
}));

app.get('/api/images/:name', auth, wrap(async (req, res) => {
  const name = req.params.name;
  if (!/^[a-f0-9]{32}\.(jpg|png|gif|webp)$/.test(name)) return bad(res, '없는 이미지예요.', 404);
  const row = await get(`SELECT i.conv_id, i.mime, i.data FROM images i JOIN messages m ON m.image = i.name
                         WHERE i.name = ? AND m.deleted = 0`, [name]);
  if (!row) return bad(res, '없는 이미지예요.', 404);
  if (!(await isMember(row.conv_id, req.user.id))) return bad(res, '볼 수 없는 이미지예요.', 403);
  res.setHeader('Content-Type', row.mime);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(Buffer.from(row.data));
}));

// ----- 파일 (문서 등). 허용한 확장자만 받고, 내려받을 때는 항상 "다운로드"로만 내려줘요 -----
const FILE_TYPES = {
  pdf: 'application/pdf', hwp: 'application/x-hwp', hwpx: 'application/hwp+zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain', csv: 'text/csv', rtf: 'application/rtf', md: 'text/plain',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation',
  zip: 'application/zip', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav'
};
const cleanName = (n) => String(n || '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_').replace(/^\.+/, '').trim().slice(0, 100);

app.post('/api/convs/:id/files', auth, express.raw({ type: () => true, limit: MAX_FILE }), wrap(async (req, res) => {
  const convId = Number(req.params.id);
  if (!(await isMember(convId, req.user.id))) return bad(res, '참여 중인 채팅이 아니에요.', 403);
  const why = await cannotSend(convId, req.user.id);
  if (why) return bad(res, why, 403);
  const reply = await replyOf(convId, req.query.replyTo);
  const name = cleanName(req.query.name);
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (!name || !FILE_TYPES[ext] || name.split('.').length < 2) return bad(res, '보낼 수 없는 파일 형식이에요. (문서, 압축, 음성 파일만 가능)');
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return bad(res, '파일을 선택해 주세요.');
  const blob = crypto.randomBytes(16).toString('hex') + '.' + ext;
  await run('INSERT INTO images (name, conv_id, mime, data) VALUES (?,?,?,?)', [blob, convId, FILE_TYPES[ext], buf]);
  await postMessage(convId, { user_id: req.user.id, text: '', file: blob, file_name: name, file_size: buf.length, reply_to: reply ? reply.id : null }, reply);
  res.json({ ok: true });
}));

app.get('/api/files/:name', auth, wrap(async (req, res) => {
  const name = req.params.name;
  if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(name)) return bad(res, '없는 파일이에요.', 404);
  const row = await get(`SELECT i.conv_id, i.mime, i.data, m.file_name FROM images i JOIN messages m ON m.file = i.name
                         WHERE i.name = ? AND m.deleted = 0`, [name]);
  if (!row) return bad(res, '없는 파일이에요.', 404);
  if (!(await isMember(row.conv_id, req.user.id))) return bad(res, '볼 수 없는 파일이에요.', 403);
  res.setHeader('Content-Type', row.mime);
  const star = encodeURIComponent(row.file_name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  // 표준(RFC 6266) 방식: 대체 이름 + 한글 이름(filename*). 최신 브라우저는 filename*를 써요.
  res.setHeader('Content-Disposition', `attachment; filename="file.${name.split('.').pop()}"; filename*=UTF-8''${star}`);
  res.setHeader('Content-Security-Policy', 'sandbox');
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(Buffer.from(row.data));
}));

// ---------- 채팅방 관리 (오픈채팅 방장 / 일반 채팅방 투표) ----------
// visibility 'public' = 오픈채팅방 (방장이 관리), 'private' = 일반 채팅방 (방장 없이 투표로 내보내기)
const VOTE_TTL = 24 * 3600000; // 내보내기 투표는 24시간 동안 유효
const JUDGE_MINUTES = [1, 5, 10, 30, 60];
const nickOf = async (id) => (await nickMemo(id)) || '알 수 없음';
const nickList = async (ids) => (await Promise.all(ids.map(nickOf))).join(', ');

async function sysMessage(convId, uid, text) {
  await postMessage(convId, { user_id: uid, text, sys: 1 });
}
// 보낼 수 없는 이유 (침묵의 심판 중이거나, 1:1 대화에서 차단 관계일 때)
async function cannotSend(convId, uid) {
  const mem = (await members(convId)).get(uid);
  if (mem && mem.mute > Date.now()) {
    const min = Math.ceil((mem.mute - Date.now()) / 60000);
    return `⚖️ 침묵의 심판 중이에요. ${min}분 뒤에 다시 말할 수 있어요.`;
  }
  const conv = await convInfo(convId);
  if (conv && conv.kind === 'dm') {
    const other = (await memberIds(convId)).find((x) => x !== uid);
    if (other && await isBlocked(uid, other)) return '차단한 친구예요. 차단을 풀면 다시 보낼 수 있어요.';
    if (other && await isBlocked(other, uid)) return '지금은 이 친구에게 메시지를 보낼 수 없어요.';
  }
  return null;
}
// 답장할 원래 메시지 (같은 방의 보통 메시지일 때만)
async function replyOf(convId, v) {
  const id = Number(v);
  if (!id) return null;
  return (await get(Q_REPLY + '(?) AND conv_id = ? AND sys = 0', [id, convId])) || null;
}
async function roomOf(req, res, { ownerOnly = false, kind } = {}) {
  const c = await get("SELECT * FROM convs WHERE id = ? AND kind = 'room'", [Number(req.params.id)]);
  if (!c || !(await isMember(c.id, req.user.id))) { bad(res, '참여 중인 채팅방이 아니에요.', 403); return null; }
  if (kind && c.visibility !== kind) { bad(res, kind === 'public' ? '오픈채팅방에서만 할 수 있어요.' : '일반 채팅방에서만 할 수 있어요.', 400); return null; }
  if (ownerOnly && c.owner_id !== req.user.id) { bad(res, '방장만 할 수 있어요.', 403); return null; }
  return c;
}
async function targetOf(req, res, c) {
  const t = Number(req.body.userId);
  if (!t || t === req.user.id || !(await isMember(c.id, t))) { bad(res, '대상 친구를 찾을 수 없어요.', 404); return null; }
  return t;
}
async function deleteConv(convId) {
  for (const t of ['images', 'messages', 'members', 'bans', 'votes']) await run(`DELETE FROM ${t} WHERE conv_id = ?`, [convId]);
  await run('DELETE FROM convs WHERE id = ?', [convId]);
  members.drop(convId); convInfo.drop(convId); lastMsg.drop(convId);
}
async function removeMember(convId, uid, { ban = false } = {}) {
  await run('DELETE FROM members WHERE conv_id = ? AND user_id = ?', [convId, uid]);
  await run('DELETE FROM votes WHERE conv_id = ? AND (target_id = ? OR voter_id = ?)', [convId, uid, uid]);
  if (ban) await run('INSERT OR IGNORE INTO bans (conv_id, user_id) VALUES (?,?)', [convId, uid]);
  members.drop(convId);
  sendTo(uid, { type: 'conv_removed', convId });
  games.onLeave(convId, uid).catch(() => {});
}
// 누가 나간 뒤: 아무도 없으면 방을 지우고, 오픈채팅 방장이 나갔으면 가장 오래된 멤버에게 넘겨요
async function afterLeave(convId) {
  members.drop(convId);
  const c = await get('SELECT * FROM convs WHERE id = ?', [convId]);
  if (!c) return false;
  const ids = await memberIds(convId);
  if (!ids.length) { await deleteConv(convId); return false; }
  if (c.visibility === 'public' && !ids.includes(c.owner_id)) {
    const next = (await get('SELECT user_id FROM members WHERE conv_id = ? ORDER BY rowid LIMIT 1', [convId])).user_id;
    await run('UPDATE convs SET owner_id = ? WHERE id = ?', [next, convId]);
    await run('UPDATE members SET muted_until = 0 WHERE conv_id = ? AND user_id = ?', [convId, next]);
    members.drop(convId);
    await sysMessage(convId, next, `👑 ${await nickOf(next)} 님이 새 방장이 되었어요.`);
  }
  await checkVotes(convId);
  return true;
}
// 일반 채팅방: 내보내기 투표가 과반수(대상 빼고 남은 사람의 절반 초과)를 넘으면 내보내요
async function checkVotes(convId) {
  const ids = await memberIds(convId);
  const rows = await all('SELECT target_id, voter_id FROM votes WHERE conv_id = ? AND created_at > ?', [convId, Date.now() - VOTE_TTL]);
  const by = new Map();
  for (const r of rows) if (ids.includes(r.voter_id)) by.set(r.target_id, (by.get(r.target_id) || 0) + 1);
  for (const [target, n] of by) {
    if (!ids.includes(target)) continue;
    const voters = ids.length - 1;
    if (n > voters / 2) {
      await removeMember(convId, target, { ban: true });
      await sysMessage(convId, ids.find((x) => x !== target), `🗳️ 투표 결과 ${await nickOf(target)} 님이 내보내졌어요. (찬성 ${n}/${voters})`);
      return checkVotes(convId);
    }
  }
}
const finish = async (c, res) => { await notifyConv(c.id, await memberIds(c.id)); res.json({ ok: true }); };

// 나가기 (모든 채팅방)
app.post('/api/convs/:id/leave', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res);
  if (!c) return;
  await removeMember(c.id, req.user.id);
  if (await afterLeave(c.id)) {
    await sysMessage(c.id, (await memberIds(c.id))[0], `👋 ${req.user.nickname} 님이 나갔어요.`);
    await notifyConv(c.id, await memberIds(c.id));
  }
  res.json({ ok: true });
}));

// 친구 초대 (일반 채팅방은 누구나, 오픈채팅방은 방장만 / 코드로도 입장 가능)
app.post('/api/convs/:id/invite', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res);
  if (!c) return;
  if (c.visibility === 'public' && c.owner_id !== req.user.id) return bad(res, '오픈채팅방은 방장만 초대할 수 있어요. 초대 코드를 알려 주세요.', 403);
  const ids = [...new Set((Array.isArray(req.body.userIds) ? req.body.userIds : []).map(Number))].filter(Boolean).slice(0, 50);
  const added = [];
  for (const u of ids) {
    if (await isMember(c.id, u) || !(await get('SELECT 1 AS x FROM users WHERE id = ?', [u]))) continue;
    if (await get('SELECT 1 AS x FROM bans WHERE conv_id = ? AND user_id = ?', [c.id, u])) continue;
    await addMember(c.id, u); added.push(u);
  }
  if (!added.length) return bad(res, '초대할 수 있는 친구가 없어요. (이미 있거나 내보내진 친구)');
  await sysMessage(c.id, req.user.id, `🙌 ${req.user.nickname} 님이 ${await nickList(added)} 님을 초대했어요.`);
  await finish(c, res);
}));

// ----- 오픈채팅 방장 기능 -----
// 침묵의 심판: 고른 친구들을 정해진 시간 동안 말 못 하게 해요 (minutes = 0 이면 풀어주기)
app.post('/api/convs/:id/judge', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res, { ownerOnly: true, kind: 'public' });
  if (!c) return;
  const minutes = Number(req.body.minutes);
  if (minutes !== 0 && !JUDGE_MINUTES.includes(minutes)) return bad(res, '시간을 골라 주세요.');
  const mem = await memberIds(c.id);
  const targets = [...new Set((Array.isArray(req.body.userIds) ? req.body.userIds : []).map(Number))]
    .filter((u) => u !== req.user.id && mem.includes(u)).slice(0, 50);
  if (!targets.length) return bad(res, '조용히 시킬 친구를 골라 주세요.');
  const until = minutes ? Date.now() + minutes * 60000 : 0;
  await run(`UPDATE members SET muted_until = ? WHERE conv_id = ? AND user_id IN (${targets.map(() => '?').join(',')})`, [until, c.id, ...targets]);
  members.drop(c.id);
  const names = await nickList(targets);
  await sysMessage(c.id, req.user.id, minutes
    ? `⚖️ 침묵의 심판! ${names} 님은 ${minutes === 60 ? '1시간' : minutes + '분'} 동안 말할 수 없어요.`
    : `🔔 ${names} 님의 침묵이 풀렸어요.`);
  await finish(c, res);
}));
app.post('/api/convs/:id/kick', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res, { ownerOnly: true, kind: 'public' });
  if (!c) return;
  const t = await targetOf(req, res, c);
  if (!t) return;
  await removeMember(c.id, t, { ban: true });
  await sysMessage(c.id, req.user.id, `🚪 방장이 ${await nickOf(t)} 님을 내보냈어요.`);
  await finish(c, res);
}));
app.post('/api/convs/:id/owner', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res, { ownerOnly: true, kind: 'public' });
  if (!c) return;
  const t = await targetOf(req, res, c);
  if (!t) return;
  await run('UPDATE convs SET owner_id = ? WHERE id = ?', [t, c.id]);
  await run('UPDATE members SET muted_until = 0 WHERE conv_id = ? AND user_id = ?', [c.id, t]);
  members.drop(c.id);
  await sysMessage(c.id, req.user.id, `👑 ${await nickOf(t)} 님이 새 방장이 되었어요.`);
  await finish(c, res);
}));
app.post('/api/convs/:id/rename', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res);
  if (!c) return;
  if (c.visibility === 'public' && c.owner_id !== req.user.id) return bad(res, '방장만 이름을 바꿀 수 있어요.', 403);
  const name = String(req.body.name || '').trim();
  if (!name || [...name].length > 30) return bad(res, '채팅방 이름은 1~30자로 입력해 주세요.');
  if (name === c.name) return res.json({ ok: true });
  await run('UPDATE convs SET name = ? WHERE id = ?', [name, c.id]);
  convInfo.drop(c.id);
  await sysMessage(c.id, req.user.id, `✏️ ${req.user.nickname} 님이 채팅방 이름을 '${name}'(으)로 바꿨어요.`);
  await finish(c, res);
}));

// ----- 일반 채팅방: 내보내기 투표 -----
app.post('/api/convs/:id/vote-kick', auth, wrap(async (req, res) => {
  const c = await roomOf(req, res, { kind: 'private' });
  if (!c) return;
  const t = await targetOf(req, res, c);
  if (!t) return;
  if (req.body.cancel) {
    await run('DELETE FROM votes WHERE conv_id = ? AND target_id = ? AND voter_id = ?', [c.id, t, req.user.id]);
    return finish(c, res);
  }
  await run('DELETE FROM votes WHERE conv_id = ? AND created_at <= ?', [c.id, Date.now() - VOTE_TTL]);
  const had = (await get('SELECT COUNT(*) AS n FROM votes WHERE conv_id = ? AND target_id = ?', [c.id, t])).n;
  const r = await run('INSERT OR IGNORE INTO votes (conv_id, target_id, voter_id, created_at) VALUES (?,?,?,?)', [c.id, t, req.user.id, Date.now()]);
  if (r.changes) {
    const n = had + 1, voters = (await memberIds(c.id)).length - 1;
    const need = Math.floor(voters / 2) + 1;
    if (n < need) await sysMessage(c.id, req.user.id, had
      ? `🗳️ ${await nickOf(t)} 님 내보내기 투표: 찬성 ${n}명 (${need}명이 찬성하면 내보내져요)`
      : `🗳️ ${await nickOf(t)} 님을 내보낼지 투표가 시작됐어요. 찬성 ${n}명 / ${need}명 필요 · 참여자 목록에서 투표할 수 있어요.`);
    await checkVotes(c.id);
  }
  await finish(c, res);
}));

// 오픈채팅 둘러보기
app.get('/api/rooms/open', auth, wrap(async (req, res) => {
  const rows = await all(`SELECT c.id, c.name, c.created_at, u.nickname AS owner,
      (SELECT COUNT(*) FROM members m WHERE m.conv_id = c.id) AS n,
      (SELECT MAX(created_at) FROM messages x WHERE x.conv_id = c.id) AS last,
      EXISTS(SELECT 1 FROM members m WHERE m.conv_id = c.id AND m.user_id = ?) AS joined,
      EXISTS(SELECT 1 FROM bans b WHERE b.conv_id = c.id AND b.user_id = ?) AS banned
    FROM convs c LEFT JOIN users u ON u.id = c.owner_id
    WHERE c.kind = 'room' AND c.visibility = 'public' ORDER BY COALESCE(last, c.created_at) DESC LIMIT 100`, [req.user.id, req.user.id]);
  res.json({ rooms: rows.map((r) => ({ id: r.id, name: r.name, owner: r.owner || '', members: r.n, last: r.last || r.created_at, joined: !!r.joined, banned: !!r.banned })) });
}));

// ----- 차단 -----
app.post('/api/blocks', auth, wrap(async (req, res) => {
  const t = Number(req.body.userId);
  if (!t || t === req.user.id || !(await get('SELECT 1 AS x FROM users WHERE id = ?', [t]))) return bad(res, '친구를 찾을 수 없어요.', 404);
  if (req.body.block === false) await run('DELETE FROM blocks WHERE user_id = ? AND target_id = ?', [req.user.id, t]);
  else await run('INSERT OR IGNORE INTO blocks (user_id, target_id) VALUES (?,?)', [req.user.id, t]);
  blocksAll.clear();
  const blocked = (await blocksAll(0)).filter((r) => r.user_id === req.user.id).map((r) => r.target_id);
  sendTo(req.user.id, { type: 'blocked', blocked });
  res.json({ blocked });
}));

// ----- 프로필 사진 -----
app.post('/api/me/avatar', auth, express.raw({ type: () => true, limit: 512 * 1024 }), wrap(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return bad(res, '사진을 선택해 주세요.');
  const ext = sniffImage(buf);
  if (!ext) return bad(res, 'JPG, PNG, GIF, WEBP 사진만 올릴 수 있어요.');
  const name = crypto.randomBytes(16).toString('hex') + '.' + ext;
  const old = (await get('SELECT avatar FROM users WHERE id = ?', [req.user.id]))?.avatar;
  await run('INSERT INTO images (name, conv_id, mime, data) VALUES (?,0,?,?)', [name, MIME[ext], buf]);
  await run('UPDATE users SET avatar = ? WHERE id = ?', [name, req.user.id]);
  if (old) await run('DELETE FROM images WHERE name = ?', [old]);
  const u = pubUser(await get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, [req.user.id]));
  broadcast({ type: 'user', user: u });
  res.json({ user: u });
}));
app.post('/api/me/avatar/remove', auth, wrap(async (req, res) => {
  const old = (await get('SELECT avatar FROM users WHERE id = ?', [req.user.id]))?.avatar;
  await run('UPDATE users SET avatar = NULL WHERE id = ?', [req.user.id]);
  if (old) await run('DELETE FROM images WHERE name = ?', [old]);
  const u = pubUser(await get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, [req.user.id]));
  broadcast({ type: 'user', user: u });
  res.json({ user: u });
}));
app.get('/api/avatars/:name', auth, wrap(async (req, res) => {
  const name = req.params.name;
  if (!/^[a-f0-9]{32}\.(jpg|png|gif|webp)$/.test(name)) return bad(res, '없는 사진이에요.', 404);
  const row = await get('SELECT i.mime, i.data FROM images i JOIN users u ON u.avatar = i.name WHERE i.name = ?', [name]);
  if (!row) return bad(res, '없는 사진이에요.', 404);
  res.setHeader('Content-Type', row.mime);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(Buffer.from(row.data));
}));

// ----- 스티커 -----
const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|⃣|[#*0-9])+$/u;
app.get('/api/stickers', auth, wrap(async (req, res) => {
  const rows = await all(`SELECT m.sticker_id, s.owner_id FROM my_stickers m JOIN stickers s ON s.id = m.sticker_id
                          WHERE m.user_id = ? ORDER BY m.added_at DESC`, [req.user.id]);
  res.json({ builtin: BUILTIN_STICKERS.map((id) => ({ id, url: stickerUrl(id) })),
    mine: rows.map((r) => ({ id: r.sticker_id, url: stickerUrl(r.sticker_id), own: r.owner_id === req.user.id })) });
}));
app.post('/api/stickers', auth, express.raw({ type: () => true, limit: 300 * 1024 }), wrap(async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) return bad(res, '스티커 이미지가 없어요.');
  const ext = sniffImage(buf);
  if (!ext) return bad(res, 'PNG, WEBP, GIF, JPG 이미지만 스티커로 만들 수 있어요.');
  const n = (await get('SELECT COUNT(*) AS n FROM stickers WHERE owner_id = ?', [req.user.id])).n;
  if (n >= 100) return bad(res, '스티커는 100개까지 만들 수 있어요.');
  const id = crypto.randomBytes(12).toString('hex');
  await run('INSERT INTO stickers (id, owner_id, mime, data, created_at) VALUES (?,?,?,?,?)', [id, req.user.id, MIME[ext], buf, Date.now()]);
  await run('INSERT INTO my_stickers (user_id, sticker_id, added_at) VALUES (?,?,?)', [req.user.id, id, Date.now()]);
  res.json({ sticker: { id, url: stickerUrl(id), own: true } });
}));
app.post('/api/stickers/:id/save', auth, wrap(async (req, res) => {
  const id = req.params.id;
  if (!STICKER_ID.test(id) || !(await stickerExists(id))) return bad(res, '저장할 수 없는 스티커예요.', 404);
  if ((await get('SELECT COUNT(*) AS n FROM my_stickers WHERE user_id = ?', [req.user.id])).n >= 300) return bad(res, '스티커 보관함이 가득 찼어요. (300개)');
  await run('INSERT OR IGNORE INTO my_stickers (user_id, sticker_id, added_at) VALUES (?,?,?)', [req.user.id, id, Date.now()]);
  res.json({ ok: true });
}));
app.post('/api/stickers/:id/remove', auth, wrap(async (req, res) => {
  await run('DELETE FROM my_stickers WHERE user_id = ? AND sticker_id = ?', [req.user.id, req.params.id]);
  res.json({ ok: true });
}));
app.get('/api/stickers/:id/img', auth, wrap(async (req, res) => {
  const id = req.params.id;
  if (!STICKER_ID.test(id)) return bad(res, '없는 스티커예요.', 404);
  const row = await get('SELECT mime, data FROM stickers WHERE id = ?', [id]);
  if (!row) return bad(res, '없는 스티커예요.', 404);
  res.setHeader('Content-Type', row.mime);
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.send(Buffer.from(row.data));
}));

// ----- 링크 미리보기 -----
const previewHits = new Map();
app.get('/api/link-preview', auth, wrap(async (req, res) => {
  const url = String(req.query.url || '').slice(0, 2000);
  const u = links.checkUrl(url);
  if (!u) return bad(res, '미리보기를 만들 수 없는 주소예요.');
  const now = Date.now(), rec = previewHits.get(req.user.id) || { n: 0, reset: now + 60000 };
  if (now > rec.reset) { rec.n = 0; rec.reset = now + 60000; }
  if (++rec.n > 40) return bad(res, '잠시 후 다시 시도해 주세요.', 429);
  previewHits.set(req.user.id, rec);
  try { res.json(await links.preview(u.href)); }
  catch { res.json({ url: u.href, kind: 'link', title: '', desc: '', site: u.hostname.replace(/^www\./, '') }); }
}));
setInterval(() => { const now = Date.now(); for (const [k, v] of previewHits) if (now > v.reset) previewHits.delete(k); }, 600000).unref();

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') return bad(res, req.path.endsWith('/files') ? '파일은 3MB 이하만 보낼 수 있어요.'
    : req.path.endsWith('/avatar') ? '프로필 사진은 512KB 이하만 올릴 수 있어요.' : req.path === '/api/stickers' ? '스티커는 300KB 이하만 만들 수 있어요.' : '이미지는 2MB 이하만 보낼 수 있어요.', 413);
  if (err) return bad(res, '요청을 처리하지 못했어요.');
  next();
});
app.use('/api', (req, res) => bad(res, '없는 요청이에요.', 404));

// ---------- WebSocket ----------
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024, perMessageDeflate: squeeze.WS });
const tetris = createTetris({ get, run });

server.on('upgrade', async (req, socket, head) => {
  try {
    if (req.url === '/tetris') return tetris.upgrade(req, socket, head);
    const user = req.url === '/ws' ? await userFromReq(req) : null;
    const origin = req.headers.origin; // 같은 사이트에서 연결한 경우만 허용 (CSWSH 방지)
    const sameOrigin = !origin || (() => { try { return new URL(origin).host === req.headers.host; } catch { return false; } })();
    if (!user || !sameOrigin) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy(); }
    wss.handleUpgrade(req, socket, head, (ws) => { ws.userId = user.id; wss.emit('connection', ws); });
  } catch { socket.destroy(); }
});

// ---------- 미니게임 ----------
const games = createGames({
  memberIds, sendTo, sendMany, sysMessage, nickOf, kartShop, isOnline, isBlocked,
  convOf: (id) => get('SELECT * FROM convs WHERE id = ?', [id]),
  mutedLeft: async (convId, uid) => {
    const r = (await members(convId)).get(uid);
    return r && r.mute > Date.now() ? r.mute - Date.now() : 0;
  }
});

// 멘션: 같은 방 사람이고 글에 '@닉네임'이 실제로 들어 있을 때만 인정해요. DB에는 ',3,5,' 모양으로 저장해요
async function validMentions(convId, uid, text, ids) {
  if (!Array.isArray(ids) || !ids.length || !text.includes('@')) return null;
  const mem = await memberIds(convId);
  const ok = [];
  for (const raw of ids.slice(0, 30)) {
    const id = Number(raw);
    if (!Number.isInteger(id) || id === uid || !mem.includes(id) || ok.includes(id)) continue;
    const nick = await nickOf(id);
    if (nick && text.includes('@' + nick)) ok.push(id);
  }
  return ok.length ? ',' + ok.join(',') + ',' : null;
}

async function handleWs(uid, m) {
  if (m.type === 'game' && m.action === 'mv') return games.fast(uid, m);
  if (m.type === 'sky') return skyIsle.ws(uid, m);
  if (m.type === 'plaza') return plaza.ws(uid, m);
  if (m.type === 'pop') return pop.ws(uid, m);
  if (m.type === 'fc') return fc.ws(uid, m);
  if (m.type === 'tac') return tactic.ws(uid, m);
  if (m.type === 'rr') return racerR.ws(uid, m);
  const convId = Number(m.convId);
  if (!convId || !(await isMember(convId, uid))) return;
  if (m.type === 'send') {
    const text = String(m.text || '').replace(/\r\n/g, '\n').trim();
    const sticker = m.sticker ? String(m.sticker) : null;
    if (sticker ? !(await stickerExists(sticker)) : (!text || [...text].length > MAX_MSG)) return;
    const why = await cannotSend(convId, uid);
    if (why) return sendTo(uid, { type: 'error', convId, text: why });
    const reply = await replyOf(convId, m.replyTo);
    const ment = sticker ? null : await validMentions(convId, uid, text, m.mentions);
    await postMessage(convId, { user_id: uid, text: sticker ? '' : text, reply_to: reply ? reply.id : null, sticker, mentions: ment }, reply);
  } else if (m.type === 'edit' || m.type === 'delete') {
    const row = await get('SELECT * FROM messages WHERE id = ?', [Number(m.id)]);
    if (!row || row.conv_id !== convId || row.user_id !== uid || row.deleted || row.sys) return;
    if (m.type === 'edit') {
      const text = String(m.text || '').replace(/\r\n/g, '\n').trim();
      if (row.image || row.file || row.sticker || !text || [...text].length > MAX_MSG) return;
      // 고친 글에 남아 있는 멘션만 유지해요 (수정으로 새 알림을 보내지는 않아요)
      const kept = await validMentions(convId, uid, text, (row.mentions || '').split(',').filter(Boolean));
      Object.assign(row, { text, edited_at: Date.now(), mentions: kept });
      await run('UPDATE messages SET text = ?, edited_at = ?, mentions = ? WHERE id = ?', [text, row.edited_at, kept, row.id]);
    } else {
      const blobs = [row.image, row.file].filter(Boolean);
      await client.batch([
        ["UPDATE messages SET deleted = 1, mentions = NULL, text = '', image = NULL, file = NULL, file_name = NULL, sticker = NULL WHERE id = ?", [row.id]],
        ['DELETE FROM reactions WHERE message_id = ?', [row.id]], ['DELETE FROM msg_stickers WHERE message_id = ?', [row.id]],
        ...blobs.map((b) => ['DELETE FROM images WHERE name = ?', [b]])
      ].map(([sql, args]) => ({ sql, args })), 'write');
      Object.assign(row, { deleted: 1, mentions: null, text: '', image: null, file: null, file_name: null, sticker: null });
    }
    await pushUpdate(convId, row);
  } else if (m.type === 'react' || m.type === 'stick' || m.type === 'unstick') {
    const row = await get('SELECT * FROM messages WHERE id = ?', [Number(m.id)]);
    if (!row || row.conv_id !== convId || row.deleted || row.sys) return;
    if (m.type === 'react') {
      // 공감: 같은 이모지를 다시 누르면 취소
      const emoji = String(m.emoji || '');
      if (!EMOJI_RE.test(emoji) || emoji.length > 16) return;
      const now = await all('SELECT user_id, emoji FROM reactions WHERE message_id = ?', [row.id]);
      if (now.some((r) => r.user_id === uid && r.emoji === emoji)) await run('DELETE FROM reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', [row.id, uid, emoji]);
      else {
        const kinds = new Set(now.map((r) => r.emoji));
        if (kinds.size >= 12 && !kinds.has(emoji)) return;
        await run('INSERT INTO reactions (message_id, user_id, emoji, created_at) VALUES (?,?,?,?)', [row.id, uid, emoji, Date.now()]);
      }
    } else if (m.type === 'stick') {
      // 메시지 위에 스티커 붙이기 (메시지당 6개, 한 사람당 2개까지)
      const sticker = String(m.sticker || '');
      if (!(await stickerExists(sticker))) return;
      const why = await cannotSend(convId, uid);
      if (why) return sendTo(uid, { type: 'error', convId, text: why });
      const cnt = await get('SELECT COUNT(*) AS n, SUM(user_id = ?) AS mine FROM msg_stickers WHERE message_id = ?', [uid, row.id]);
      if (cnt.n >= 6) return sendTo(uid, { type: 'error', convId, text: '한 메시지에는 스티커를 6개까지 붙일 수 있어요.' });
      if ((cnt.mine || 0) >= 2) return sendTo(uid, { type: 'error', convId, text: '한 메시지에 내 스티커는 2개까지 붙일 수 있어요.' });
      const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
      await run('INSERT INTO msg_stickers (message_id, user_id, sticker_id, x, y, rot, created_at) VALUES (?,?,?,?,?,?,?)',
        [row.id, uid, sticker, num(m.x, 0, 100), num(m.y, 0, 100), num(m.rot, -30, 30), Date.now()]);
    } else {
      // 떼기: 붙인 사람이나 메시지를 보낸 사람만
      const st = await get('SELECT * FROM msg_stickers WHERE id = ? AND message_id = ?', [Number(m.sid), row.id]);
      if (!st || (st.user_id !== uid && row.user_id !== uid)) return;
      await run('DELETE FROM msg_stickers WHERE id = ?', [st.id]);
    }
    await pushUpdate(convId, row);
  } else if (m.type === 'read') {
    await markRead(convId, uid);
  } else if (m.type === 'game') {
    await games.handle(uid, convId, m);
  }
}

wss.on('connection', (ws) => {
  const uid = ws.userId;
  ws.alive = true;
  let set = sockets.get(uid);
  if (!set) sockets.set(uid, (set = new Set()));
  set.add(ws);
  { const m = handover.now(); if (m) ws.send(JSON.stringify(m)); }
  if (set.size === 1) broadcast({ type: 'presence', userId: uid, online: true, lastSeen: Date.now() });

  let queue = Promise.resolve(); // 한 사람의 메시지는 보낸 순서대로 처리
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m && m.type === 'focus') { ws.active = !!m.on; return; }
    const no = handover.note(m); if (no) { if (m.type !== 'tac') sendTo(uid, { type: m.type, a: 'no', t: no }); return sendTo(uid, { type: 'error', text: no }); }
    queue = queue.then(() => handleWs(uid, m)).catch((e) => console.error('ws 처리 오류:', e.message));
  });
  ws.on('close', () => {
    set.delete(ws);
    if (set.size === 0) {
      sockets.delete(uid);
      skyIsle.leave(uid).catch(() => {});
      plaza.leave(uid).catch(() => {});
      pop.drop(uid);
      fc.drop(uid);
      tactic.drop(uid);
      games.offline(uid);
      const now = Date.now();
      run('UPDATE users SET last_seen = ? WHERE id = ?', [now, uid]).catch(() => {});
      broadcast({ type: 'presence', userId: uid, online: false, lastSeen: now });
    }
  });
  ws.on('error', () => {});
});

setInterval(() => { // 끊어진 연결 정리 (30초마다 ping)
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 30000).unref();

const handover = require('./handover')({ get, run, broadcast, online: () => sockets.size, unit: Number(process.env.HANDOVER_UNIT) || 1000 }), HANDOVER = !!process.env.RAILWAY_ENVIRONMENT_NAME || !!process.env.HANDOVER_UNIT;
const ready = initDb();
if (require.main === module) {
  ready.then(async () => {
    const n = (await get('SELECT COUNT(*) AS n FROM users')).n;
    if (HANDOVER) { console.log('서버 바꾸기:', await handover.ask().catch((e) => e.message)); handover.watch(); }
    server.listen(PORT, () => console.log(`디톡 서버 실행 중: http://localhost:${PORT} (사용자 ${n}명, 저장소: ${REMOTE ? 'Turso' : '로컬 파일'})`));
  }).catch((e) => { console.error('DB 연결 실패:', e.message); process.exit(1); });
  // 서버를 새로 올릴 때(배포) 하늘섬 세계를 저장하고 꺼요
  process.once('SIGTERM', () => { Promise.race([Promise.all([handover.bye(), skyIsle.saveAll(), plaza.saveAll(), flushReads(), tetris.flush()]), new Promise((r) => setTimeout(r, 8000))]).finally(() => process.exit(0)); });
}
module.exports = { server, ready };
