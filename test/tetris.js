'use strict';
// 🧱 테트리스 온라인 대전 서버 테스트
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict'), WebSocket = require('ws');
const PORT = 3497, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tetris-')), ORIGIN = 'https://tetris-arcade-w55w.vercel.app';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let p;
const boot = () => new Promise((ok, no) => { p = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, TETRIS_HOSTS: '', TURSO_DATABASE_URL: '', PORT, DB_PATH: path.join(dir, 'a.db') } }); p.stdout.on('data', (d) => String(d).includes('실행 중') && ok()); p.stderr.on('data', (d) => process.stderr.write(d)); p.on('exit', () => no(new Error('서버가 꺼졌어요'))); });
const stop = () => new Promise((r) => { p.removeAllListeners('exit'); p.once('exit', r); p.kill('SIGTERM'); });
const join = (origin = ORIGIN) => new Promise((ok, no) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/tetris`, origin ? { origin } : {}), box = [];
  ws.on('message', (d) => box.push(JSON.parse(d))); ws.on('error', no);
  ws.say = (o) => ws.send(JSON.stringify(o));
  ws.need = async (t, f = () => true) => { for (let i = 0; i < 150; i++) { const k = box.findIndex((m) => m.t === t && f(m)); if (k >= 0) return box.splice(0, k + 1).pop(); await wait(20); } throw new Error(t + ' 소식이 안 왔어요'); };
  ws.has = (t) => box.some((m) => m.t === t);
  ws.on('open', () => ok(ws));
});
(async () => {
  await boot();
  for (const o of ['https://evil.example', '']) await assert.rejects(join(o), /403/, '다른 사이트는 못 들어와요');
  const a = await join(), b = await join(), c = await join();
  assert.deepEqual((await a.need('scores')).list, []);
  a.say({ t: 'hello', name: '하나' }); b.say({ t: 'hello', name: '<b>둘' }); c.say({ t: 'hello', name: '씨발' });
  a.say({ t: 'create', mode: '1v1', name: '우리 방' });
  const room = (await b.need('rooms', (m) => m.list.length)).list[0]; assert.equal(room.host, '하나');
  b.say({ t: 'join', id: room.id }); await b.need('room', (m) => m.room);
  c.say({ t: 'join', id: room.id }); await c.need('err');
  a.say({ t: 'ready', v: true }); b.say({ t: 'ready', v: true });
  const s = await a.need('start'), s2 = await b.need('start'); assert.equal(s.seed, s2.seed); assert.deepEqual(s.names, ['하나', 'b둘']); assert.equal(s2.you, 1);
  a.say({ t: 'state', s: { g: '1' } }); assert.equal((await b.need('state')).s.g, '1');
  b.say({ t: 'attack', n: 99 }); assert.equal((await a.need('attack')).n, 20);
  b.say({ t: 'dead' }); assert.equal((await a.need('over')).won, true); assert.equal((await b.need('over')).won, false);
  a.say({ t: 'state', s: {} }); await wait(80); assert.ok(!b.has('state'), '끝난 뒤에는 안 전해요');
  a.say({ t: 'leave' }); b.say({ t: 'leave' }); await b.need('room', (m) => !m.room);
  a.say({ t: 'quick', mode: '2v2' }); await a.need('room', (m) => m.room); b.say({ t: 'quick', mode: '2v2' }); await b.need('start');
  b.close(); assert.equal((await a.need('over')).reason, 'opp_left');
  a.say({ t: 'leave' }); await a.need('room', (m) => !m.room);
  { // 새 화면끼리는 먼저 3판을 이겨야 끝나요
    const x = await join(), y = await join(); x.say({ t: 'hello', name: '가', v: 2 }); y.say({ t: 'hello', name: '나', v: 2 }); x.say({ t: 'create', mode: '1v1', name: '세 판' }); const id = (await y.need('rooms', (m) => m.list.some((r) => r.name === '세 판'))).list.find((r) => r.name === '세 판').id; y.say({ t: 'join', id }); await y.need('room', (m) => m.room); x.say({ t: 'ready', v: true }); y.say({ t: 'ready', v: true });
    const seeds = new Set(); for (let k = 1; k <= 3; k++) { const s = await x.need('start'); await y.need('start'); assert.deepEqual([s.first, s.round, s.wins], [3, k, [k - 1, 0]]); seeds.add(s.seed); y.say({ t: 'dead' }); if (k < 3) { const r = await x.need('round'); assert.ok(r.won); assert.deepEqual(r.wins, [k, 0]); x.say({ t: 'dead' }); y.say({ t: 'attack', n: 3 }); await wait(60); assert.ok(!x.has('attack'), '쉬는 동안은 공격 못 해요'); await wait(3200); } }
    assert.equal(seeds.size, 3, '판마다 블록 순서가 달라요'); const o = await x.need('over'); assert.ok(o.won); assert.deepEqual(o.wins, [3, 0]);
    x.say({ t: 'ready', v: true }); y.say({ t: 'ready', v: true }); await x.need('start'); y.say({ t: 'dead' }); await x.need('round'); y.close(); assert.equal((await x.need('over')).reason, 'opp_left', '쉬는 동안 나가면 끝나요'); x.close();
  }
  // 배틀로얄: 세 명이 싸우면 먼저 탈락한 사람이 3등
  const e = await join(), f = await join(), P = [a, c, e]; await e.need('scores'); await f.need('scores');
  a.say({ t: 'create', mode: 'ffa', name: '모두의 방' }); const big = (await c.need('rooms', (m) => m.list.some((r) => r.mode === 'ffa'))).list.find((r) => r.mode === 'ffa'); assert.equal(big.max, 8);
  for (const x of [c, e]) { x.say({ t: 'join', id: big.id }); await x.need('room', (m) => m.room && m.room.members.length >= 2); }
  for (const x of P) x.say({ t: 'ready', v: true }); const st = []; for (const x of P) st.push(await x.need('start')); assert.deepEqual(st.map((x) => x.you), [0, 1, 2]); assert.deepEqual(st[0].teams, [0, 1, 2]);
  f.say({ t: 'join', id: big.id }); await f.need('err');
  c.say({ t: 'state', s: { g: '7' } }); assert.equal((await a.need('state')).i, 1); assert.equal((await e.need('state')).i, 1);
  c.say({ t: 'dead' }); assert.equal((await e.need('out')).i, 1); c.say({ t: 'attack', n: 3 }); await wait(60); assert.ok(!a.has('attack') && !e.has('attack'), '탈락하면 공격 못 해요');
  a.say({ t: 'attack', n: 5 }); assert.deepEqual([(await e.need('attack')).n, (await c.need('hit')).to], [5, 2], '살아 있는 사람에게만 가요');
  const row = (h) => '0'.repeat((20 - h) * 10) + '1'.repeat(h * 10);
  for (const x of P) x.say({ t: 'leave' }); await wait(80); { const big2 = 'xx'; a.say({ t: 'create', mode: 'ffa', name: big2 }); const q = (await c.need('rooms', (m) => m.list.some((r) => r.name === big2))).list.find((r) => r.name === big2); for (const x of [c, e]) { x.say({ t: 'join', id: q.id }); await x.need('room', (m) => m.room && m.room.members.length >= 2); } for (const x of P) x.say({ t: 'ready', v: true }); for (const x of P) await x.need('start'); }
  { // 공격할 상대 고르기: 위험한 사람, 되갚기, 골고루, 직접
    const to = async () => { a.say({ t: 'attack', n: 1 }); for (let k = 0; k < 100; k++) { for (const [x, i] of [[c, 1], [e, 2]]) if (x.has('attack')) { await x.need('attack'); return i; } await wait(10); } throw new Error('공격이 안 왔어요'); }, many = async (n) => { const l = []; for (let k = 0; k < n; k++) l.push(await to()); return l; };
    c.say({ t: 'state', s: { g: row(3) } }); e.say({ t: 'state', s: { g: row(12) } }); await wait(60); a.say({ t: 'aim', k: 'ko' }); assert.deepEqual(new Set(await many(6)), new Set([2]), '제일 높이 쌓인 사람'); a.say({ t: 'aim', i: 1 }); assert.deepEqual(new Set(await many(6)), new Set([1]), '직접 고른 사람'); a.say({ t: 'aim', k: 'even' }); assert.deepEqual((await many(6)).filter((x) => x === 1).length, 3, '골고루');
    for (;;) { c.say({ t: 'attack', n: 1 }); await wait(40); if (a.has('attack')) break; } while (e.has('attack')) await e.need('attack'); a.say({ t: 'aim', k: 'back' }); assert.deepEqual(new Set(await many(6)), new Set([1]), '되갚기'); a.say({ t: 'aim', k: '이상해' }); a.say({ t: 'aim', i: 99 }); a.say({ t: 'aim', k: 'rand' });
  }
  c.say({ t: 'dead' }); await e.need('out'); a.say({ t: 'attack', n: 1 }); await e.need('attack');
  e.say({ t: 'dead' }); const ov = []; for (const x of P) ov.push(await x.need('over')); assert.deepEqual(ov.map((x) => x.rank), [1, 3, 2]); assert.deepEqual(ov.map((x) => x.won), [true, false, false]); assert.equal(ov[0].res[0].ko, 2);
  for (const x of P) x.say({ t: 'leave' });
  // 온라인 팀전: 2명 대 2명이 되어야 시작하고, 우리 팀은 공격하지 않아요
  const T = [a, c, e, f]; a.say({ t: 'create', mode: 'team', name: '팀전 방' }); const tm = (await f.need('rooms', (m) => m.list.some((r) => r.mode === 'team'))).list.find((r) => r.mode === 'team');
  for (const x of [c, e, f]) { x.say({ t: 'join', id: tm.id }); await x.need('room', (m) => m.room && m.room.mode === 'team'); }
  f.say({ t: 'team' }); await a.need('room', (m) => m.room && m.room.members.filter((x) => x.team === 0).length === 3); for (const x of T) x.say({ t: 'ready', v: true }); await wait(120); assert.ok(!a.has('start'), '3 대 1이면 시작 안 해요');
  f.say({ t: 'team' }); f.say({ t: 'ready', v: true }); const s4 = await a.need('start'); assert.deepEqual(s4.teams, [0, 1, 0, 1]); for (const x of [c, e, f]) await x.need('start');
  for (let k = 0; k < 12; k++) a.say({ t: 'attack', n: 1 }); await c.need('hit'); assert.ok(!e.has('attack'), '같은 팀은 안 맞아요');
  c.say({ t: 'dead' }); await a.need('out'); assert.ok(!a.has('over')); f.close(); assert.equal((await a.need('over')).won, true); assert.equal((await e.need('over')).won, true); assert.equal((await c.need('over')).won, false); e.close();
  c.say({ t: 'score', name: '씨발', score: 500, lines: 3 }); const r = await c.need('scores', (m) => m.rank === 0); assert.equal(r.list[0].name, '손님', '욕설 이름은 바꿔요');
  c.say({ t: 'score', name: '또', score: 900, lines: 3 }); c.say({ t: 'score', name: '또', score: 9e9, lines: 3 }); c.send('이상한 글'); c.say(null); await wait(100);
  assert.equal((await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).text()), 'ok');
  await stop(); await boot();
  const d = await join(); assert.deepEqual((await d.need('scores')).list.map((x) => x.score), [500], '순위는 서버를 다시 켜도 남아요');
  d.close(); await stop(); console.log('테트리스 대전 테스트 통과');
})().catch((e) => { console.error(e); process.exitCode = 1; p.kill(); });
