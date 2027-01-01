'use strict';
// 🏂 디톡 스노우 레이서 테스트: 코스 · 기술 · 착지 · 로봇 · 기록 검사 · 순위와 고스트
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
const S = require('../public/snowsim.js');
const IDS = S.COURSES.map((c) => c.id);

// 한 번 달리고 기록까지. drive(r, t)가 없으면 로봇이 몰아요
function ride(id, lv, seed, drive) {
  const T = S.track(id), r = S.put(T, S.rider({ k: 1 }), 0), b = { lv, R: S.rng(seed), off: 0 }, g = []; let t = 0, n = 0; const ev = {};
  while (!r.fin && t < 400) { if (n++ % Math.round(S.GHOST_DT / S.DT) === 0) g.push([Math.round(r.x * 10), Math.round(r.z * 10), Math.round(r.y * 10), Math.round(r.yaw * 100)]); S.step(T, r, drive ? drive(r, t, T, b) : S.bot(T, r, b, t)); t += S.DT; for (const e of r.ev) ev[e.k] = (ev[e.k] || 0) + 1; r.ev.length = 0; for (const k of ['x', 'y', 'z', 'v', 'yaw']) assert(Number.isFinite(r[k]), `${id} ${k} 숫자가 아님`); }
  g.push([Math.round(r.x * 10), Math.round(r.z * 10), Math.round(r.y * 10), Math.round(r.yaw * 100)]); return { T, r, g, t, ms: Math.round(t * 1000), ev };
}
(async () => {
  // 코스: 늘 같은 모양, 기문은 길 안에, 나무는 길을 막지 않아요
  for (const id of IDS) { const T = S.track(id); assert(T.L > 1000 && T.gates.length >= 15 && T.ramps.length >= 3); for (const g of T.gates) assert(Math.abs(g.x - T.cx(g.z)) + g.w / 2 < T.C.W + 2, `${id} 기문이 길 밖`); for (const t of T.trees) assert(Math.abs(t.x - T.cx(t.z)) > T.C.W - 1, `${id} 나무가 길 위`); for (let z = 0; z < T.L; z += 5) assert(T.H(T.cx(z), z + 5) < T.H(T.cx(z), z) + 4.5, `${id} 오르막 ${z}`); }
  assert.equal(S.track('없음') || null, null);

  // 로봇은 모두 완주하고, 어려울수록 빨라요. 정직한 기록은 모두 통과해요
  for (const id of IDS) { const avg = [0, 1, 2].map((lv) => { let s = 0; for (let i = 0; i < 6; i++) { const T = S.track(id), q = ride(id, lv, i * 7 + lv, (r, t, TT, b) => { r.k = S.LV[lv].k; return S.bot(TT, r, b, t); }); assert(q.r.fin, `${id} ${lv} 완주 못 함`); assert(q.ms > 50000 && q.ms < 140000, `${id} ${q.ms}`); assert.equal(q.r.hit + q.r.miss, T.gates.length); assert.equal(S.check(id, q.ms, q.r.miss, q.g), null, `${id} 정직한 기록이 막힘`); s += q.t / 6; } return s; }); assert(avg[0] > avg[1] + 1 && avg[1] > avg[2] + 1, `${id} 난이도 ${avg.map((v) => v.toFixed(1))}`); if (process.env.V) console.log(id, avg.map((v) => v.toFixed(1)).join(' / ')); }
  // 삐뚤빼뚤 숲까지 들어가며 달려도 정직한 기록은 통과해요
  for (const id of IDS) for (let i = 0; i < 5; i++) { const R = S.rng(90 + i); let st = 0, n = 0; const q = ride(id, 1, i, (r, t, T) => { if (n++ % 45 === 0) st = R() * 2.4 - 1.2; const d = r.x - T.cx(r.z); return { st: Math.abs(d) > 40 ? Math.sign(d) : Math.max(-1, Math.min(1, st)), up: 0, dn: 0, jump: 0, boost: 0, grab: 0 }; }); assert(q.r.fin, `${id} 숲에서 갇힘`); assert.equal(S.check(id, q.ms, q.r.miss, q.g), null, `${id} 숲 기록이 막힘`); }

  // 기술과 착지
  const T = S.track('dusk'), N = { st: 0, up: 0, dn: 0, jump: 0, boost: 0, grab: 0 }; const fly = (o, easy = true, sec = 2.6) => { const r = S.put(T, S.rider({ easy }), 0, 60); Object.assign(r, { v: 22, y: r.y + 9, air: 1, vx: 0, vz: 22, vy: 5, big: 1 }); for (let t = 0; t < sec && r.air; t += S.DT) S.step(T, r, { ...N, ...o(t, r) }); return r; };
  let r = fly((t) => (t < 0.9 ? { dn: 1 } : {})); let e = r.ev.find((x) => x.k === 'trick'); assert(e && e.name.includes('백플립'), '백플립'); assert(!r.down);
  r = fly((t) => (t < 0.9 ? { st: 1, grab: 1 } : {})); e = r.ev.find((x) => x.k === 'trick'); assert(e && /스핀/.test(e.name) && /그랩/.test(e.name) && e.n > 100, '스핀 그랩'); const g0 = r.gauge; assert(g0 > 0.25);
  r = S.put(T, S.rider({ easy: false }), 0, 60); Object.assign(r, { v: 20, y: r.y + 0.05, air: 1, at: 1, vz: 20, vy: -6, flip: 2.4, fv: 0 }); for (let i = 0; i < 20 && r.air; i++) { r.flip = 2.4; S.step(T, r, N); } assert(r.down > 0 && r.ev.some((x) => x.k === 'crash'), '뒤집힌 채 떨어지면 넘어져요'); for (let t = 0; t < 2; t += S.DT) S.step(T, r, N); assert(!r.down && r.v > 4, '다시 일어나요');
  assert(S.score({ spin: 360, flip: 1, grab: 1, air: 1.5, clean: true }) > S.score({ spin: 360, flip: 0, grab: 0, air: 1.5, clean: false }));
  // 부스트는 빨라지고 닳아요, 왼쪽 키는 화면 왼쪽(+x)으로 가요
  const go = (o) => { const q = S.put(T, S.rider({ gauge: 1 }), 0, 5); q.v = 15; for (let t = 0; t < 1.5; t += S.DT) S.step(T, q, { ...N, ...o }); return q; }; assert(go({ boost: 1 }).v > go({}).v + 2 && go({ boost: 1 }).gauge < 0.7); assert(go({ st: -1 }).x > go({}).x + 3 && go({ st: 1 }).x < go({}).x - 3); assert(go({ dn: 1 }).v < go({}).v - 4);

  // 가짜 기록
  const q = ride('dusk', 2, 3), ok = (ms, miss, g) => S.check('dusk', ms, miss, g); assert.equal(ok(q.ms, q.r.miss, q.g), null);
  assert(S.check('없음', q.ms, 0, q.g)); assert(ok(q.ms / 2 | 0, 0, q.g)); assert(ok(q.ms, -1, q.g)); assert(ok(1.5, 0, q.g)); assert(ok(q.ms, 0, null)); assert(ok(q.ms, 0, [])); assert(ok(q.ms, 0, q.g.map(() => 'x'))); assert(ok(q.ms, q.r.miss, q.g.map(([x, ...a]) => [x + 90, ...a])), '기문을 안 지난 기록'); assert(ok(q.ms, q.r.miss, q.g.map((p, i) => (i > 50 ? q.g[q.g.length - 1] : p))), '순간 이동'); assert(ok(q.ms, 0, q.g.slice(0, -40).concat(Array(40).fill(q.g[q.g.length - 41]))), '중간에 멈춤');

  // 서버
  const PORT = 5300 + Math.floor(Math.random() * 300), base = `http://127.0.0.1:${PORT}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-snow-')), srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db') }, stdio: ['ignore', 'ignore', 'inherit'] });
  const call = async (cookie, p, body) => { const x = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) }); return { status: x.status, cookie: (x.headers.get('set-cookie') || '').split(';')[0], json: await x.json() }; };
  try {
    for (let i = 0; ; i++) { try { await fetch(base); break; } catch (x) { if (i > 100) throw x; await new Promise((z) => setTimeout(z, 100)); } }
    const sign = async (u) => { const x = await call('', '/api/signup', { username: u, nickname: u, password: 'abcd1234!' }); assert(x.cookie, JSON.stringify(x.json)); return x.cookie; }, A = await sign('leegen'), ap = async (u) => { const s = await call('', '/api/signup', { username: u, nickname: u, password: 'abcd1234!' }); return s.cookie; }, B = await ap('snowb');
    assert.equal((await call('', '/api/snow/ranking?course=dusk&mode=slalom')).status, 401);
    const rec = (c, k, o = {}) => call(c, '/api/snow/record', { course: 'dusk', mode: 'slalom', ms: k.ms, miss: k.r.miss, pts: k.r.pts, ghost: k.g, ...o }), slow = ride('dusk', 0, 5);
    let x = await rec(A, slow); assert.equal(x.status, 200, JSON.stringify(x.json)); assert(x.json.best && x.json.rank === 1 && x.json.prev === null); const first = x.json.score; assert.equal(first, slow.ms + slow.r.miss * S.MISS);
    x = await rec(A, slow); assert(!x.json.best); assert.equal((await rec(A, q, { ms: 9000 })).status, 400); assert.equal((await rec(A, q, { course: '__proto__' })).status, 400); assert.equal((await rec(A, q, { mode: 'race' })).status, 400);
    x = await call(A, '/api/snow/ranking?course=dusk&mode=slalom'); assert.equal(x.json.list.length, 1); assert.equal(x.json.me.userId, x.json.list[0].userId); assert.equal(x.json.me.rank, 1);
    x = await call(A, '/api/snow/ghost?course=dusk&who=me'); assert.equal(x.json.ghost.g.length, slow.g.length); assert.equal(x.json.ghost.name, '내 최고'); assert.equal((await call(A, '/api/snow/ghost?course=night&who=top')).json.ghost, null);
    assert.equal((await rec(A, q, { mode: 'trick', pts: 1e7 })).status, 400); assert((await rec(A, q, { mode: 'trick', pts: 1200 })).json.best); assert(!(await rec(A, q, { mode: 'trick', pts: 900 })).json.best); x = await rec(A, q, { mode: 'trick', pts: 1500 }); assert(x.json.best && x.json.prev === 1200);
    if (B) { const y = await rec(B, q); if (y.status === 200) { assert.equal((await call(A, '/api/snow/ranking?course=dusk&mode=slalom')).json.list.length, 2); } }
  } finally { srv.kill(); }
  console.log('snow ok'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
