'use strict';
// 가입 허락제: 신청, 기다리기, 허락, 거절, 취소, 게임 파일 막기
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http'), assert = require('node:assert/strict'), WebSocket = require('ws');
const PORT = 6200 + Math.floor(Math.random() * 200), base = `http://127.0.0.1:${PORT}`, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-join-')), 't.db') }, stdio: ['ignore', 'ignore', 'inherit'] });
async function call(cookie, p, body) { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) }), ck = {}; for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) ck[k] = `${k}=${v}`; } return { status: r.status, ck, json: await r.json() }; }
const raw = (p, cookie = '') => new Promise((res, rej) => http.get({ port: PORT, host: '127.0.0.1', path: p, headers: { cookie } }, (r) => { r.resume(); res(r.statusCode); }).on('error', rej));
const join = (nickname, username) => call('', '/api/signup', { nickname, username, password: 'password123' }), login = (username, password = 'password123') => call('', '/api/login', { username, password });
(async () => {
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/api/config'); break; } catch { await sleep(100); } }
  const old = await join('먼저온', 'early001'); assert.ok(old.ck.sid && !old.json.wait, '관리자가 없으면 바로 가입');
  const adm = (await join('관리', 'leegen')).ck.sid; assert.ok(adm); assert.equal((await call(old.ck.sid, '/api/state')).status, 200, '있던 사람은 그대로');
  const ev = [], ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: adm } }); ws.on('message', (d) => ev.push(JSON.parse(d))); await new Promise((r) => ws.on('open', r));
  const a = await join('하늘', 'haneul01'); assert.equal(a.status, 200); assert.ok(a.json.wait && a.ck.wait && !a.ck.sid, '계정 대신 기다림표만'); await sleep(100); assert.ok(ev.some((e) => e.type === 'signup' && e.n === 1 && e.nick === '하늘')); assert.ok(!ev.some((e) => e.type === 'user'));
  assert.equal((await call(a.ck.wait, '/api/state')).status, 401); assert.equal((await call(a.ck.wait, '/api/signup/status')).json.state, 'wait'); assert.equal((await call('', '/api/signup/status')).json.state, 'none');
  let st = (await call(adm, '/api/state')).json; assert.equal(st.me.signups, 1); assert.ok(!st.users.some((u) => u.nickname === '하늘'), '친구 목록에 안 보여요'); assert.equal((await call(old.ck.sid, '/api/state')).json.me.signups, undefined);
  assert.equal((await join('다른애', 'haneul01')).status, 409, '기다리는 아이디'); assert.equal((await call('', '/api/username-check?u=haneul01')).json.ok, false); assert.equal((await login('haneul01', 'wrong-pass')).status, 401); const l = await login('haneul01'); assert.ok(l.json.wait && l.ck.wait === a.ck.wait && !l.ck.sid, '다른 기기에서도 기다리는 화면');
  for (const c of ['', a.ck.wait, old.ck.sid]) { assert.ok([401, 403].includes((await call(c, '/api/admin/signups')).status)); assert.ok([401, 403].includes((await call(c, '/api/admin/signup', { id: 1, ok: true })).status), '아무나 허락 못 해요'); }
  let list = (await call(adm, '/api/admin/signups')).json.list; assert.deepEqual(Object.keys(list[0]).sort(), ['at', 'id', 'nick', 'username'], '비밀번호는 안 보내요');
  const two = await Promise.all([1, 2].map(() => call(adm, '/api/admin/signup', { id: list[0].id, ok: true }))); assert.deepEqual(two.map((r) => r.status).sort(), [200, 409], '두 번 눌러도 한 번');
  assert.ok((await login('haneul01')).ck.sid, '비밀번호로 로그인'); const ok = await call(a.ck.wait, '/api/signup/status'); assert.ok(ok.json.state === 'ok' && ok.ck.sid); assert.equal((await call(ok.ck.sid, '/api/state')).json.me.nickname, '하늘'); assert.equal((await call(a.ck.wait, '/api/signup/status')).json.state, 'no', '기다림표는 한 번만');
  const b = await join('민준', 'minjun01'); list = (await call(adm, '/api/admin/signups')).json.list; assert.equal(list.length, 1); assert.equal((await call(adm, '/api/admin/signup', { id: list[0].id })).status, 200); assert.equal((await call(b.ck.wait, '/api/signup/status')).json.state, 'no'); assert.equal((await login('minjun01')).status, 401, '거절되면 계정이 없어요'); assert.equal((await call(adm, '/api/admin/signup', { id: list[0].id, ok: true })).status, 409);
  const c = await join('서연', 'seoyeon1'); await call(c.ck.wait, '/api/signup/cancel', {}); assert.equal((await call(adm, '/api/admin/signups')).json.list.length, 0); assert.equal((await call('', '/api/username-check?u=seoyeon1')).json.ok, true);
  for (const p of ['/pop/hpbar.js', '/%70op/hpbar.js', '//pop/hpbar.js', '/x/../pop/hpbar.js', '/POP/hpbar.js', '/pop%2fhpbar.js', '/./pop/hpbar.js', '/pop\\hpbar.js']) for (const k of ['', a.ck.wait]) assert.notEqual(await raw(p, k), 200, '게임 파일: ' + p);
  assert.equal(await raw('/pop/hpbar.js', ok.ck.sid), 200); for (const p of ['/', '/app.js', '/popmap.js', '/sw.js']) assert.equal(await raw(p), 200, p);
  console.log('가입 허락제 테스트 통과');
})().then(() => { srv.kill(); process.exit(0); }, (e) => { console.error(e); srv.kill(); process.exit(1); });
