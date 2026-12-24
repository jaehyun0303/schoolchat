'use strict';
// 이미 있는 나쁜 닉네임 바꾸기, 새로 정하기, 관리자 닉네임 바꾸기, DOL 아이디어, 게임 10개 점검
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict'), WebSocket = require('ws'), { createClient } = require('@libsql/client');
const PORT = 4300 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${PORT}`, db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-nick-')), 't.db');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let srv;
async function up() { srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: db }, stdio: ['ignore', 'ignore', 'inherit'] }); for (let i = 0; i < 80; i++) { try { await fetch(base + '/api/config'); return; } catch { await sleep(100); } } throw new Error('서버가 안 켜져요'); }
const down = () => new Promise((r) => { srv.on('exit', r); srv.kill(); });
async function call(cookie, p, body) { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) }); return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() }; }
let boss = ''; // 관리자가 있으면 허락까지 받아요
async function join(nickname, username) {
  const r = await call('', '/api/signup', { nickname, username, password: 'password123' }); if (username === 'leegen') boss = r.cookie; if (!r.json.wait) return r;
  const x = (await call(boss, '/api/admin/signups')).json.list.find((q) => q.username === username); assert.equal((await call(boss, '/api/admin/signup', { id: x.id, ok: true })).status, 200); return call('', '/api/login', { username, password: 'password123' });
}
(async () => {
  await up();
  const adm = await join('제현', 'leegen'); assert.equal(adm.status, 200, '관리자는 제현을 쓸 수 있어요');
  const a = await join('민준', 'minjun01'), b = await join('돌려요', 'dollyo01'), c = await join('초성이', 'chosung1'), d = await join('아기돼지', 'babypig1');
  for (const [n, u] of [['제현돼지', 'okname01'], ['ㅈㅎ', 'okname01'], ['민준바보', 'okname01'], ['ㅅㅂ', 'okname01'], ['괜찮아', 'jehyun_babo'], ['괜찮아', 'fuckyou1']]) assert.equal((await join(n, u)).status, 400, '가입 막기: ' + n + '/' + u);
  assert.equal((await call('', '/api/username-check?u=jehyun77')).json.ok, false);
  assert.equal((await call(a.cookie, '/api/me/nickname', { nickname: '새이름' })).status, 403, '걸리지 않은 사람은 못 바꿔요');
  const room = (await call(b.cookie, '/api/rooms', { name: '방', visibility: 'public' })).json.id;
  // 규칙이 생기기 전에 만든 이름 흉내
  await down();
  const cl = createClient({ url: 'file:' + db });
  await cl.execute("UPDATE users SET nickname = '제현돼지' WHERE username = 'dollyo01'"); await cl.execute("UPDATE users SET nickname = 'ㅈ.ㅎ' WHERE username = 'chosung1'"); await cl.execute("UPDATE users SET username = 'jehyunpig' WHERE username = 'chosung1'");
  await cl.execute({ sql: "INSERT INTO messages (conv_id, user_id, text, created_at, sys) VALUES (?, 3, '👋 제현돼지 님이 들어왔어요.', 1, 1), (?, 3, '제현돼지 님 안녕', 2, 0)", args: [room, room] }); cl.close();
  await up();
  const st = (await call(b.cookie, '/api/state')).json, name = (id) => st.users.find((u) => u.id === id).nickname;
  assert.equal(st.me.nickMust, true); assert.match(st.me.nickname, /^친구\d+$/); assert.equal(st.me.admin, undefined);
  assert.equal(name(1), '제현', '관리자 이름은 그대로'); assert.equal(name(2), '민준'); assert.equal(name(5), '아기돼지'); assert.match(name(4), /^친구/);
  assert.equal(st.users.find((u) => u.id === 4).username, '', '놀리는 아이디는 안 보여요');
  const ms = (await call(b.cookie, `/api/convs/${room}/messages`)).json, texts = JSON.stringify(ms); assert.ok(texts.includes(`👋 ${st.me.nickname} 님이`) && texts.includes('제현돼지 님 안녕'), '안내 글만 고쳐요');
  for (const n of ['제 현', '민준돼지', '', 'ㅂㅅ']) assert.equal((await call(b.cookie, '/api/me/nickname', { nickname: n })).status, 400, n);
  assert.equal((await call(b.cookie, '/api/me/nickname', { nickname: '구름이' })).status, 200);
  const s2 = (await call(b.cookie, '/api/state')).json.me; assert.equal(s2.nickname, '구름이'); assert.equal(s2.nickMust, false);
  // 관리자
  assert.equal((await call(a.cookie, '/api/admin/nickname', { id: 5, nickname: 'x' })).status, 403); assert.equal((await call(a.cookie, '/api/admin/nicknames')).status, 403);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: d.cookie } }), ev = []; ws.on('message', (m) => ev.push(JSON.parse(m))); await new Promise((r) => ws.on('open', r));
  assert.equal((await call(adm.cookie, '/api/admin/nickname', { id: 5 })).status, 200); await sleep(80);
  assert.ok(ev.some((e) => e.type === 'nick' && e.must), '접속 중이면 바로 알려요'); assert.equal((await call(d.cookie, '/api/state')).json.me.nickMust, true);
  assert.equal((await call(adm.cookie, '/api/admin/nickname', { id: 5, nickname: '꼬마돼지' })).status, 200); assert.equal((await call(d.cookie, '/api/state')).json.me.nickname, '꼬마돼지');
  assert.equal((await call(adm.cookie, '/api/admin/nicknames')).json.list.length, 3);
  // 전체 공지
  assert.equal((await call(a.cookie, '/api/admin/notice', { text: '안녕' })).status, 403); assert.equal((await call('', '/api/notices')).status, 401); assert.equal((await call(a.cookie, '/api/admin/notice/delete', { id: 1 })).status, 403);
  assert.equal((await call(adm.cookie, '/api/admin/notice', { text: '  ' })).status, 400); assert.equal((await call(adm.cookie, '/api/admin/notice', { text: '가'.repeat(501) })).status, 400); assert.equal((await call(a.cookie, '/api/state')).json.notice, null);
  assert.equal((await call(adm.cookie, '/api/admin/notice', { text: '첫 공지' })).status, 200); assert.equal((await call(adm.cookie, '/api/admin/notice', { text: ' 내일은 <b>점검</b>\n이에요 ' })).status, 200); await sleep(80);
  const nt = ev.filter((e) => e.type === 'notice'); assert.equal(nt.length, 2); assert.equal(nt[1].notice.text, '내일은 <b>점검</b>\n이에요'); assert.equal((await call(a.cookie, '/api/state')).json.notice.id, 2, '나중에 들어와도 보여요');
  assert.equal((await call(adm.cookie, '/api/admin/notice/delete', { id: 2 })).status, 200); await sleep(80); assert.ok(ev.some((e) => e.type === 'notice_removed' && e.id === 2)); assert.equal((await call(a.cookie, '/api/state')).json.notice.id, 1); assert.equal((await call(a.cookie, '/api/notices')).json.list.length, 1);
  // DOL 아이디어
  assert.equal((await call('', '/api/dol/ideas', { name: 'x', text: '아주 멋진 캐릭터' })).status, 401);
  assert.equal((await call(a.cookie, '/api/dol/ideas', { name: '', text: '아주 멋진 캐릭터' })).status, 400); assert.equal((await call(a.cookie, '/api/dol/ideas', { name: '번개', text: '짧' })).status, 400); assert.equal((await call(a.cookie, '/api/dol/ideas', { name: '번개', text: '이 병신 같은 캐릭터' })).status, 400);
  for (let i = 0; i < 5; i++) assert.equal((await call(a.cookie, '/api/dol/ideas', { name: '번개' + i, kind: i ? '마법사' : '없는역할', text: '번개를 부르는 <b>마법사</b>예요' })).status, 200);
  assert.equal((await call(a.cookie, '/api/dol/ideas', { name: '번개', text: '여섯 번째 아이디어' })).status, 429);
  assert.equal((await call(a.cookie, '/api/dol/ideas')).status, 403); const L = (await call(adm.cookie, '/api/dol/ideas')).json.list; assert.equal(L.length, 5); assert.equal(L[4].kind, '기타'); assert.equal(L[0].nick, '민준');
  assert.equal((await call(a.cookie, '/api/me/delete', { password: 'password123' })).status, 200); assert.equal((await call(adm.cookie, '/api/dol/ideas')).json.list.length, 0, '탈퇴하면 지워요');
  // 한 방에 게임 10개
  const w2 = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: b.cookie } }), e2 = []; w2.on('message', (m) => e2.push(JSON.parse(m))); await new Promise((r) => w2.on('open', r));
  for (let i = 0; i < 11; i++) { w2.send(JSON.stringify({ type: 'game', convId: room, action: 'create', kind: 'kart', mode: 'item', track: 0 })); await sleep(60); }
  assert.equal(e2.filter((e) => e.type === 'game_open').length, 10); assert.ok(e2.some((e) => e.type === 'game_error' && e.text.includes('10개')));
  // 체스 AI 대결: 수는 플레이어 기기가 골라 보내고 서버가 검사해요
  const C = require('../public/chess.js'), AI = require('../public/chess-ai.js'), S = (o) => w2.send(JSON.stringify({ type: 'game', convId: r2, ...o })), last = () => e2.filter((e) => e.type === 'game' && e.game.type === 'chess').pop().game;
  const r2 = (await call(b.cookie, '/api/rooms', { name: '체스방', visibility: 'public' })).json.id, me = (await call(b.cookie, '/api/state')).json.me.id;
  S({ action: 'create', kind: 'chess' }); await sleep(80); S({ action: 'ai', id: last().id, level: 99, col: 'b' }); await sleep(80);
  let g = last(); assert.equal(g.status, 'playing'); assert.equal(g.ai, 5); assert.equal(g.white, 0); assert.equal(g.black, me);
  S({ action: 'aimove', id: g.id, at: 0, from: 52, to: 20 }); S({ action: 'aimove', id: g.id, at: 3, from: 52, to: 36 }); await sleep(60); assert.equal(last().chess.moves, 0, '틀린 수, 지난 판의 수는 무시');
  S({ action: 'aimove', id: g.id, at: 0, from: 52, to: 36 }); await sleep(60); assert.equal(last().chess.moves, 1);
  S({ action: 'aimove', id: g.id, at: 1, from: 12, to: 28 }); await sleep(60); assert.equal(last().chess.moves, 1, '내 차례에는 AI 수를 안 받아요');
  S({ action: 'resign', id: g.id }); await sleep(80); assert.match(last().result, /기권, AI\(마스터\) 승리/);
  S({ action: 'create', kind: 'chess', ai: 1, col: 'w' }); await sleep(80); g = last(); assert.equal(g.status, 'playing'); assert.equal(g.white, me); assert.ok(e2.some((e) => e.type === 'game_open' && e.id === g.id));
  for (let i = 0; i < 160 && last().status === 'playing'; i++) { const q = last().chess, mine = q.turn === 'w', m = AI.pick(q, mine ? 4 : 1, { ms: 25 }); S({ action: mine ? 'move' : 'aimove', id: g.id, at: q.moves, from: m.from, to: m.to, promo: m.promo }); await sleep(12); }
  assert.match(last().result, /구름이 님 승리! \(체크메이트.*AI\(쉬움\)와 대결/);
  console.log('✅ 닉네임 바꾸기·DOL 아이디어·게임 10개 점검 통과'); srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
