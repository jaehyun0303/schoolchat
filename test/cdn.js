'use strict';
// 📦 큰 파일을 Vercel로 보내는 기능 테스트 (가짜 Vercel로 확인해요)
const { spawn, execFileSync } = require('node:child_process'), http = require('node:http'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), PORT = 3499, B = `http://127.0.0.1:${PORT}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdn-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { scan } = require('../cdn'), files = scan(path.join(root, 'public')), G = '/pop/reze.glb';
execFileSync(process.execPath, [path.join(root, 'tools', 'cdn-build.js')]);
const fake = http.createServer((q, s) => { const f = path.join(root, 'cdn-dist', path.basename(q.url)); if (!fs.existsSync(f) || q.url.endsWith(files.get('/pop/curls.glb').name)) { s.setHeader('content-type', 'text/html; charset=utf-8'); return s.end(q.method === 'HEAD' ? '' : '안내 글'); } // 진짜 Vercel처럼 없는 주소에도 200으로 답해요
  s.setHeader('Access-Control-Allow-Origin', '*'); s.end(q.method === 'HEAD' ? '' : fs.readFileSync(f)); }).listen(PORT + 1);
let p;
(async () => {
  p = spawn(process.execPath, [path.join(root, 'server.js')], { env: { ...process.env, TURSO_DATABASE_URL: '', PORT, ASSET_BASE: `http://127.0.0.1:${PORT + 1}`, DB_PATH: path.join(dir, 'a.db') } });
  await new Promise((ok) => p.stdout.on('data', (d) => String(d).includes('실행 중') && ok()));
  const cookie = (await fetch(B + '/api/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'kid_a', nickname: 'kid_a', password: 'password1' }) })).headers.get('set-cookie').split(';')[0];
  const get = (u, c = cookie) => fetch(B + u, { headers: c ? { cookie: c } : {}, redirect: 'manual' });
  assert.equal((await get(G)).status, 200, '확인하기 전에는 직접 보내요'); await wait(200);
  let r = await get(G); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), `http://127.0.0.1:${PORT + 1}/${files.get(G).name}`);
  const a = Buffer.from(await (await fetch(r.headers.get('location'))).arrayBuffer()); assert.ok(a.equals(fs.readFileSync(path.join(root, 'public', G))), '내용이 같아요');
  assert.equal((await get(G, '')).status, 401, '로그인 안 하면 주소도 안 알려 줘요');
  for (const u of ['/pop/curls.glb', '/pop/curls.glb']) { assert.equal((await get(u)).status, 200, 'Vercel에 없는 파일은 직접 보내요'); await wait(150); }
  r = await get('/pop-client.js'); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), new RegExp(`connect-src [^;]*:${PORT + 1};`)); assert.match(r.headers.get('content-security-policy'), new RegExp(`img-src [^;]*:${PORT + 1};`)); assert.doesNotMatch(r.headers.get('content-security-policy'), new RegExp(`default-src [^;]*${PORT + 1}`));
  console.log('큰 파일 나누기 테스트 통과');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => { p && p.kill(); fake.close(); fake.closeAllConnections(); });
