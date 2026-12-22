'use strict';
// 💥 디톡 팡팡 서버 테스트: 규칙, 상자, 트로피 길, 짝 찾기, 방, 경기, 다시 들어오기
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict'), WebSocket = require('ws');
const P = require('../public/popmap.js'), { Match } = require('../popsim.js');
const mk = (mode, fs2 = []) => { const M = P.MODES[mode], ps = []; for (let k = 0; k < M.n; k++) ps.push({ uid: k + 1, nick: 'u' + k, f: fs2[k] || 'pencil', lv: 1, team: Math.floor(k / M.team) }); const m = new Match(mode, 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map((c) => (c === 'B' ? c : '.'))); m.boxes.clear(); return m; };
const go = (m, s) => { const ev = []; for (let k = 0; k < s * 20; k++) { m.step(); ev.push(...m.ev); } return ev; };
// 모든 팡이의 공격과 필살기가 실제로 뭔가를 해요
for (const f of P.F) for (const sup of [false, true]) {
  const m = mk('star', [f.id]), [a, b, , e] = m.u; m.u.forEach((u, k) => { if (![0, 1, 3].includes(k)) { u.x = 1; u.y = 1 + k; } }); go(m, 1.6);
  a.x = 10.5; a.y = 18; b.x = 10.5; b.y = 16.8; b.hp = 1000; e.x = 10.5; e.y = 16; a.hp = 1500; a.sup = 1; e.hp = e.max = 9000; e.fx = {}; if (!sup) b.x = f.atk.heal ? 10.5 : 3;
  assert.ok(m.fire(a, 0, -2, sup, false), f.id); const ev = go(m, 2.2);
  const did = ev.some((q) => (q[0] === 'h' && q[3] === 0) || q[0] === 'H') || a.fx.hide > 0; assert.ok(did, `${f.name} ${sup ? '필살기' : '공격'}`);
}
{ // 레제: 크게 터지고 10초 동안 변신
  const m = mk('star', ['bang']), [a, , , e] = m.u; m.u.forEach((u, k) => { if (k !== 0 && k !== 3) { u.x = 1; u.y = 1 + k; } }); a.x = e.x = 10.5; a.y = 18; e.y = 15; e.hp = e.max = 50000; go(m, 0.2);
  assert.ok(!m.fire(a, 0, -1, true, false), '안 차면 못 써요'); a.sup = 1; assert.ok(m.fire(a, 0, -1, true, false)); const Q = P.BY.bang.sup; assert.equal(e.hp, 50000 - Q.dmg); e.y = 13; e.kx = e.ky = 0;
  go(m, 0.4); assert.ok(m.fire(a, 0, -5, false, false)); go(m, 1); assert.equal(e.hp, 50000 - Q.dmg - Q.atk.dmg, '멀리 던지는 폭탄'); assert.equal(a.sup, 0); go(m, 8); assert.ok(m.view(a).u[0][6] & 512); go(m, 1); assert.ok(!(m.view(a).u[0][6] & 512), '10초 뒤엔 원래대로'); assert.equal(m.atkOf(a).k, 'arc');
}
{ // 사람이 쏜 소식이 다음 계산 때 빠짐없이 나가요
  const m = mk('star', ['ruler']), a = m.u[0]; go(m, 0.2); assert.ok(m.act(() => m.fire(a, 0, -3, false, false))); m.step(); assert.ok(m.ev.some((q) => q[0] === 'p' && q[2] === 0) && m.ev.some((q) => q[0] === 's')); m.step(); assert.ok(!m.ev.some((q) => q[0] === 'p'), '한 번만');
}
{ // 풀숲
  const m = mk('gem'), [a, , , e] = m.u; m.u.forEach((u, k) => { u.x = 1 + k; u.y = k < 3 ? 30 : 2; }); go(m, 0.1); a.x = 10; a.y = 20; e.x = 10; e.y = 12; m.g[12][10] = '"'; m.t = 50;
  assert.ok(!m.view(a).u.some((v) => v[0] === 3), '풀숲에 숨은 상대는 보내지 않아요'); a.y = 13.5; assert.ok(m.view(a).u.some((v) => v[0] === 3)); a.y = 20; m.fire(e, 0, 5, false); assert.ok(m.view(a).u.some((v) => v[0] === 3), '쏘면 보여요');
  // 구슬 10개를 15초 지키면 승리, 쓰러지면 떨어뜨려요
  a.gems = 10; m.step(); assert.equal(m.hold.team, 0); m.hurt(a, 99999, e); assert.equal(a.gems, 0); assert.ok(m.items.size >= 10); m.step(); assert.equal(m.hold, null);
}
{ const m = mk('ball'); m.ball.x = 10.5; m.ball.y = 3; m.ball.vy = -14; go(m, 1); assert.equal(m.score[0], 1); go(m, 3); assert.equal(m.ball.y, m.H / 2); m.ball.y = 3; m.ball.vy = -14; go(m, 1); assert.equal(m.over.win, 0); }
{ const m = mk('safe'); m.hitSafe(m.safes[1], 1e6, m.u[0]); assert.equal(m.over.win, 0); }
{ const m = mk('duo'); m.hurt(m.u[0], 1e6, m.u[2]); assert.ok(m.u[0].back > 0 && !m.rank.length); m.hurt(m.u[1], 1e6, m.u[2]); assert.deepEqual(m.rank, [0]); for (const k of [2, 3, 4, 5, 6, 7]) m.hurt(m.u[k], 1e6, null); assert.deepEqual(m.over.rank, [4, 3, 2, 1, 0]); }
// 로봇끼리 끝까지
for (const mode in P.MODES) { const M = P.MODES[mode], ps = []; for (let k = 0; k < M.n; k++) ps.push({ uid: 0, nick: 'b', f: P.F[(k * 7 + 3) % 20].id, lv: 5, team: Math.floor(k / M.team) }); const m = new Match(mode, 3, ps); for (let k = 0; k < 8000 && !m.over; k++) m.step(); assert.ok(m.over, mode); if (M.surv) assert.equal(new Set(m.over.rank).size, M.teams); }
// 상자 확률이 화면에 보여 주는 숫자와 같아요
{ let n = [0, 0, 0, 0, 0, 0]; const N = 60000; for (let k = 0; k < N; k++) { const p = { f: {}, coins: 0, dry: 0 }; for (const g of P.roll(p, 's', Math.random)) if (g.k === 'f') n[P.BY[g.f].rar]++; } for (let r = 1; r < 6; r++) assert.ok(Math.abs(n[r] / N - P.ODDS[r]) < 0.004, '등급 ' + r); assert.equal(n[0], 0);
  const p = { f: {}, coins: 0, dry: P.PITY }; assert.ok(P.roll(p, 's', () => 0.99).some((g) => g.k === 'f'), '천장'); }

// 보상: 시계를 빠르게 돌려서 경기를 끝까지 해 봐요
async function rewards() {
  const { createClient } = require('@libsql/client'), client = createClient({ url: 'file:' + path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-popr-')), 'r.db') }), q = async (sql, args = []) => (await client.execute({ sql, args })).rows, ends = [];
  const pop = require('../popgame.js')({ client, get: async (s, a) => (await q(s, a))[0], run: q, all: q, sendTo: (u, o) => { if (o.a === 'end') ends.push({ u, ...o }); if (o.a === 'room') code = o.code; }, nickOf: async (u) => 'n' + u, isAdmin: async (u) => u === 3, speed: 30 }); let code = '';
  await pop.init();
  { await pop.ws(3, { a: 'mk', mode: 'gem', f: 'bang' }); await pop.ws(3, { a: 'go' }); await pop.ws(3, { a: 'quit' }); for (let k = 0; k < 1500 && !(await q('SELECT 1 FROM pop_players WHERE user_id = 3')).length; k++) await sleep(10); assert.equal(Object.keys((JSON.parse((await q('SELECT data FROM pop_players WHERE user_id = 3'))[0].data)).f).length, P.F.length, '운영자는 다 있어요'); }
  const play = async (mode, vs) => { ends.length = 0; await pop.ws(1, { a: 'mk', mode, f: 'pencil' }); await pop.ws(2, { a: 'jn', code, f: 'pencil' }); if (vs) await pop.ws(1, { a: 'set', vs: true }); await pop.ws(1, { a: 'go' }); for (let k = 0; k < 3000 && ends.length < 2; k++) { await pop.ws(1, { a: 'in', x: k % 2 ? 1 : -1, y: k % 4 < 2 ? 1 : -1, n: k }); await pop.ws(1, { a: 'f', q: 1 }); await sleep(10); } assert.equal(ends.length, 2, mode + ' 끝'); return [1, 2].map((u) => ends.find((e) => e.u === u)); };
  const data = async (u) => JSON.parse((await q('SELECT data FROM pop_players WHERE user_id = ?', [u]))[0].data);
  let tok = 0, coins = 50; const won = new Set();
  for (const mode of ['gem', 'solo', 'star']) { const [a, b] = await play(mode); assert.ok(a.tok >= 8 && a.coins >= 3, '움직이면 보상'); assert.equal(b.tok, 0, '가만히 있으면 없어요'); assert.equal(b.idle, 1); assert.ok(b.tr <= 0); assert.equal(a.star, a.res > 0 && !won.has(mode) ? 1 : 0); if (a.res > 0) won.add(mode); tok += a.tok; coins += a.coins; }
  const d = await data(1); assert.equal(d.tok + (d.box.s - 1) * P.BOX.s.tok, tok); assert.equal(d.coins, coins); assert.equal(d.plays, 3); assert.equal(d.stars, won.size); assert.ok(d.f.pencil.tr >= 0);
  const [v] = await play('ball', true); assert.ok(v.vs && v.tr === 0 && v.tok === 0); assert.equal((await data(1)).plays, 3, '친선 경기는 저장 안 해요');
}

const PORT = 5800 + Math.floor(Math.random() * 300), base = `http://127.0.0.1:${PORT}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-pop-')), DBP = path.join(tmp, 't.db');
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: DBP }, stdio: ['ignore', 'ignore', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(c, p, body) { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: c || '' }, body: body && JSON.stringify(body) }); return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() }; }
const connect = (u) => new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: u.cookie } }); u.ev = []; u.ws = ws; ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'pop') u.ev.push(e); }); ws.on('open', res); ws.on('error', rej); });
const send = (u, o) => u.ws.send(JSON.stringify({ type: 'pop', ...o }));
async function wait(u, f, why, s = 12) { for (let i = 0; i < s * 20; i++) { const k = u.ev.findIndex(f); if (k >= 0) return u.ev.splice(k, 1)[0]; await sleep(50); } throw new Error('안 왔어요: ' + why); }
(async () => {
  await rewards();
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const U = []; for (const [n, u] of [['가온', 'gaon01'], ['나래', 'narae01']]) U.push({ cookie: (await call('', '/api/signup', { nickname: n, username: u, password: 'password123' })).cookie }); const [a, b] = U;
  assert.equal((await call('', '/api/pop/me')).status, 401);
  const me = (await call(a.cookie, '/api/pop/me')).json; assert.deepEqual(Object.keys(me.f), ['pencil']); assert.equal(me.box.s, 1);
  const two = await Promise.all([call(a.cookie, '/api/pop/box', { k: 's' }), call(a.cookie, '/api/pop/box', { k: 's' })]); assert.deepEqual(two.map((r) => r.status).sort(), [200, 400], '상자 하나는 한 번만');
  for (const [p, d] of [['box', { k: '__proto__' }], ['up', { f: 'constructor' }], ['road', { i: 0 }], ['road', { i: -1 }], ['sel', { f: 'comet' }], ['up', { f: 'comet' }]]) assert.equal((await call(a.cookie, '/api/pop/' + p, d)).status, 400, p + JSON.stringify(d));
  await connect(a); await connect(b);
  // 같이하기 방
  send(a, { a: 'mk', mode: 'gem', f: 'comet' }); const r = await wait(a, (e) => e.a === 'room', '방'); assert.equal(r.ps[0].f, 'pencil', '없는 팡이는 못 써요');
  send(b, { a: 'jn', code: 'ZZZZZ' }); await wait(b, (e) => e.a === 'no', '없는 방'); send(b, { a: 'jn', code: r.code.toLowerCase(), f: 'pencil' }); await wait(a, (e) => e.a === 'room' && e.ps.length === 2, '친구');
  send(b, { a: 'go' }); await sleep(200); assert.ok(!b.ev.some((e) => e.a === 'start'), '방장만 시작'); send(a, { a: 'go' });
  const sa = await wait(a, (e) => e.a === 'start', '시작'), sb = await wait(b, (e) => e.a === 'start', '시작'); assert.equal(sa.team, sb.team); assert.equal(sa.ps.filter((p) => p.bot).length, 4);
  await wait(a, (e) => e.a === 't' && !e.w, '경기 시작'); const p0 = (await wait(a, (e) => e.a === 't', '틱')).u.find((q) => q[0] === sa.you);
  for (let k = 0; k < 14; k++) { send(a, { a: 'in', x: 0, y: -1e9, n: k + 1 }); await sleep(50); } a.ev = []; const t1 = await wait(a, (e) => e.a === 't', '틱'), p1 = t1.u.find((q) => q[0] === sa.you); const mv = Math.hypot(p1[1] - p0[1], p1[2] - p0[2]); assert.ok(mv > 1 && mv < 5, '빠르기 ' + mv); assert.equal(t1.me[0], 14);
  send(a, { a: 'f', x: 0, y: -3 }); await wait(a, (e) => e.a === 't' && e.ev.some((q) => q[0] === 'p' && q[2] === sa.you), '쏘기');
  // 끊겼다가 다시
  a.ws.close(); await sleep(300); await connect(a); send(a, { a: 'hi' }); const re = await wait(a, (e) => e.a === 'start', '다시 들어오기'); assert.equal(re.you, sa.you); send(a, { a: 'quit' }); await sleep(100); send(a, { a: 'hi' }); await wait(a, (e) => e.a === 'room', '방으로'); send(a, { a: 'out' }); await wait(a, (e) => e.a === 'idle', '나가기');
  // 짝 찾기: 혼자여도 로봇과 시작
  send(a, { a: 'q', mode: 'solo', f: 'pencil' }); await wait(a, (e) => e.a === 'q', '기다리기'); const st = await wait(a, (e) => e.a === 'start', '로봇과 시작', 14); assert.equal(st.ps.length, 10);
  srv.kill(); console.log('디톡 팡팡 테스트 통과'); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
