'use strict';
// 🗜️ 압축 테스트: 내용은 그대로이고 크기만 줄어야 해요
const { spawn } = require('node:child_process'), http = require('node:http'), zlib = require('node:zlib'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict'), WebSocket = require('ws');
const root = path.join(__dirname, '..'), PORT = 3501, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sq-')); let p, cookie = '';
const get = (u, enc, more = {}) => new Promise((ok, no) => http.get({ port: PORT, path: u, headers: { cookie, ...(enc ? { 'accept-encoding': enc } : {}), ...more } }, (r) => { const b = []; r.on('data', (d) => b.push(d)); r.on('end', () => ok({ s: r.statusCode, h: r.headers, b: Buffer.concat(b) })); }).on('error', no));
const open = (r) => (r.h['content-encoding'] === 'br' ? zlib.brotliDecompressSync(r.b) : r.h['content-encoding'] === 'gzip' ? zlib.gunzipSync(r.b) : r.b);
(async () => {
  p = spawn(process.execPath, [path.join(root, 'server.js')], { env: { ...process.env, TURSO_DATABASE_URL: '', ASSET_BASE: '', PORT, DB_PATH: path.join(dir, 'a.db') } });
  await new Promise((ok) => p.stdout.on('data', (d) => String(d).includes('실행 중') && ok()));
  const j = await fetch(`http://127.0.0.1:${PORT}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'kid_a', nickname: 'kid_a', password: 'password1' }) }); const ck = j.headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/pop/hpbar.js', 'br')).s, 401, '로그인 확인은 그대로'); cookie = ck;
  for (const u of ['/', '/app.js', '/style.css', '/pop/hpbar.js', '/manifest.webmanifest', '/vendor/three/build/three.module.js']) {
    const raw = await get(u); assert.equal(raw.s, 200, u); assert.ok(!raw.h['content-encoding']);
    for (const enc of ['br', 'gzip', 'gzip, deflate, br']) {
      const r = await get(u, enc); assert.ok(open(r).equals(raw.b), u + ' 내용이 같아요'); assert.equal(r.h['content-type'], raw.h['content-type']); if (raw.b.length < 1024) continue;
      assert.ok(r.b.length < raw.b.length * 0.6, u + ' 작아졌어요'); assert.match(r.h.vary, /Accept-Encoding/i);
      const n = await get(u, enc, { 'if-none-match': r.h.etag }); assert.equal(n.s, 304, '안 바뀌면 다시 안 보내요'); assert.equal(n.b.length, 0);
    }
  }
  assert.ok(fs.readFileSync(path.join(root, 'public/app.js')).equals(open(await get('/app.js', 'br')))); assert.match((await get('/pop/hpbar.js', 'br')).h['cache-control'], /private/);
  for (const u of ['/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/..%5cserver.js', '//server.js', '/%00.js', '/none.js']) assert.ok([400, 403, 404].includes((await get(u, 'br')).s), u);
  const s0 = await get('/api/pop/me'), s1 = await get('/api/pop/me', 'gzip'); if (s0.b.length > 1024) assert.equal(s1.h['content-encoding'], 'gzip'); assert.deepEqual(Object.keys(JSON.parse(open(s1))), Object.keys(JSON.parse(s0.b)));
  // 실시간: 같은 경기를 압축으로 받으면 훨씬 작아야 해요
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie } }); let raw = 0, n = 0, net0 = 0;
  await new Promise((ok) => ws.on('open', ok)); assert.match(ws.extensions, /permessage-deflate/);
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.a === 't') { if (!n) net0 = ws._socket.bytesRead; raw += d.length; n++; } });
  const tx = (o) => ws.send(JSON.stringify({ type: 'pop', ...o })), wait = (ms) => new Promise((r) => setTimeout(r, ms)); tx({ a: 'mk', mode: 'gem' }); await wait(200); tx({ a: 'go' }); await wait(9000);
  const net = ws._socket.bytesRead - net0; assert.ok(n > 60, '경기 신호 ' + n); assert.ok(net < raw * 0.5, `실시간 ${raw} → ${net}`); ws.close();
  console.log(`압축 테스트 통과 (실시간 ${Math.round(net / raw * 100)}%로 줄어요)`);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => p.kill());
