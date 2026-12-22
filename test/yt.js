'use strict';
// ▶ 유튜브 미니 서버 테스트 (가짜 유튜브로 확인해요)
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
const fake = require('./ytfake.js'), { CH, vid } = fake;
const calls = [], PORT = 3493, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-'));
const f = fake(PORT + 1, calls), kids = [];
const boot = async (port, env) => { let log = ''; const p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, YOUTUBE_API_KEY: '', ...env, PORT: port, DB_PATH: path.join(dir, port + '.db'), TURSO_DATABASE_URL: '' } }); kids.push(p); p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d)); for (let k = 0; k < 100; k++) { try { await fetch(`http://127.0.0.1:${port}/healthz`); return () => log; } catch { await new Promise((r) => setTimeout(r, 100)); } } throw new Error(log); };
const join = async (b, u) => (await fetch(b + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, nickname: u, password: 'password1' }) })).headers.get('set-cookie').split(';')[0];
(async () => {
  const log = await boot(PORT, { YOUTUBE_API_KEY: 'secret-key', YOUTUBE_API_BASE: `http://127.0.0.1:${PORT + 1}` });
  const a = await join(B, 'kid_a'), b = await join(B, 'kid_b');
  const ask = async (op, q = {}, cookie = a) => { const r = await fetch(`${B}/api/yt/${op}?${new URLSearchParams(q)}`, { headers: { cookie } }), t = await r.text(); assert.ok(!t.includes('secret-key')); return { s: r.status, ...JSON.parse(t) }; };
  assert.equal((await ask('popular', {}, '')).s, 401, '로그인한 사람만');
  assert.equal((await (await fetch(B + '/api/state', { headers: { cookie: a } })).json()).yt, true);
  let d = await ask('popular'); assert.equal(d.items.length, 10, '나이 제한과 재생 막힌 영상은 빼요'); assert.equal(d.items[0].title, '재미있는 과학 실험 & 놀이 1'); assert.equal(d.items[0].dur, 3723); assert.equal(calls[0][1].key, 'secret-key');
  d = await ask('search', { q: '과학', type: 'video' }); assert.equal(d.items.length, 10); assert.equal(d.next, 'P2'); const s = calls.find((c) => c[0] === 'search')[1]; assert.equal(s.safeSearch, 'strict'); assert.equal(s.videoEmbeddable, 'true');
  const n = calls.length; await ask('search', { q: ' 과학 ', type: 'video' }, b); assert.equal(calls.length, n, '같은 검색은 다시 묻지 않아요');
  assert.equal((await ask('search', { q: '과학', type: 'channel' })).items[0].subs, 1000);
  d = await ask('video', { id: vid(1) }); assert.equal(d.channel.handle, '@lab'); assert.equal(d.video.desc, '0:10 시작'); assert.equal((await ask('video', { id: vid(3) })).s, 403); assert.equal((await ask('video', { id: 'zzzzzzzzzzz' })).s, 404);
  assert.equal((await ask('channel', { id: CH })).title, '실험실'); assert.equal((await ask('channelVideos', { id: CH })).items.length, 3); assert.equal((await ask('channelPlaylists', { id: CH })).items[0].count, 5);
  d = await ask('playlist', { id: 'PLaaaaaaaaaaaa' }); assert.equal(d.info.title, '모음'); assert.equal(d.items.length, 3); assert.equal((await ask('feed', { ids: CH + ',이상한값' })).items.length, 3);
  assert.equal((await ask('comments', { id: vid(1) })).items[0].replies.length, 1); assert.equal((await ask('comments', { id: vid(2) })).disabled, true);
  for (const [op, q] of [['video', { id: '../x' }], ['channel', { id: 'x' }], ['search', { q: ' ' }], ['popular', { page: 'a&b' }]]) assert.equal((await ask(op, q)).s, 400, op);
  assert.equal((await ask('constructor')).s, 404); d = await ask('search', { q: '한도' }, b); assert.equal(d.s, 429); assert.match(d.error, /사용량/);
  let last; for (let k = 0; k < 11; k++) last = await ask('search', { q: '낱말' + k }); assert.equal(last.s, 429, '하루 검색 횟수'); assert.equal((await ask('search', { q: '낱말0' })).s, 200, '기억한 검색은 계속 돼요');
  assert.ok(!log().includes('secret-key'));
  await boot(PORT + 2, {}); const c = await join(`http://127.0.0.1:${PORT + 2}`, 'kid_c'), h = { headers: { cookie: c } }; assert.equal((await (await fetch(`http://127.0.0.1:${PORT + 2}/api/state`, h)).json()).yt, false); assert.equal((await fetch(`http://127.0.0.1:${PORT + 2}/api/yt/popular`, h)).status, 503);
  console.log('유튜브 미니 테스트 통과');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { kids.forEach((p) => p.kill()); f.close(); f.closeAllConnections(); });
