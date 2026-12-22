'use strict';
// 🏁 디톡 레이서 R 서버 테스트: 기록 검사 · 랭킹 · 고스트
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const M = require('../public/rrmap.js');

const PORT = 5070 + Math.floor(Math.random() * 220); // 5060·5061은 fetch가 막는 번호라 피해요
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-rr-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db') }, stdio: ['ignore', 'ignore', 'inherit']
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(cookie, p, body) {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() };
}
// 가운데 선을 따라 v m/s로 달린 고스트
function drive(course, v, opt = {}) {
  const T = M.track(course), out = [];
  let s = (T.startI - 3) * M.STEP;
  const end = opt.stopAt != null ? opt.stopAt : (T.finishI + 2) * M.STEP;
  while (s <= end) {
    const i = Math.min(T.N - 1, Math.floor(s / M.STEP));
    const lat = opt.lat || 0, h = T.H[i];
    out.push([Math.round((T.X[i] + Math.cos(h) * lat) * 10), Math.round((T.Z[i] - Math.sin(h) * lat) * 10), Math.round(h * 100)]);
    s += v * M.GHOST_DT / 1000;
  }
  return out;
}

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const U = [];
  for (const [n, u] of [['라온', 'raon01'], ['마루', 'maru01']]) {
    const r = await call('', '/api/signup', { nickname: n, username: u, password: 'password123' });
    U.push({ cookie: r.cookie, nick: n });
  }
  assert.equal((await call('', '/api/rr/ranking?course=p12')).status, 401, '로그인해야 해요');
  assert.equal((await call(U[0].cookie, '/api/rr/ranking?course=nope')).status, 400);
  let rk = (await call(U[0].cookie, '/api/rr/ranking?course=p12')).json;
  assert.deepEqual(rk.list, []); assert.equal(rk.me, null);

  // 정상 기록
  const g30 = drive('p12', 30);
  const ok = await call(U[0].cookie, '/api/rr/record', { course: 'p12', ms: g30.length * 100, car: 'swan', paint: 0xD63A2D, ghost: g30 });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.equal(ok.json.best, true); assert.equal(ok.json.rank, 1);

  // 더 느린 기록은 최고 기록을 안 바꿔요 (완주 횟수만 늘어요)
  const g25 = drive('p12', 25);
  const slow = (await call(U[0].cookie, '/api/rr/record', { course: 'p12', ms: g25.length * 100, car: 'volt', paint: null, ghost: g25 })).json;
  assert.equal(slow.best, false); assert.equal(slow.bestMs, g30.length * 100);

  // 다른 사람이 더 빨라요
  const g34 = drive('p12', 34);
  const b = (await call(U[1].cookie, '/api/rr/record', { course: 'p12', ms: g34.length * 100, car: 'atlas', paint: null, ghost: g34 })).json;
  assert.equal(b.rank, 1);
  rk = (await call(U[0].cookie, '/api/rr/ranking?course=p12')).json;
  assert.deepEqual(rk.list.map((r) => r.nickname), ['마루', '라온']);
  assert.equal(rk.me.rank, 2); assert.equal(rk.me.runs, 2); assert.equal(rk.me.car, 'swan');

  // 고스트
  const gm = (await call(U[0].cookie, '/api/rr/ghost?course=p12&who=me')).json;
  assert.equal(gm.ghost.length, g30.length); assert.equal(gm.car, 'swan');
  const gt = (await call(U[0].cookie, '/api/rr/ghost?course=p12&who=top')).json;
  assert.equal(gt.nickname, '마루'); assert.equal(gt.ghost.length, g34.length);
  assert.equal((await call(U[0].cookie, '/api/rr/ghost?course=c99&who=me')).json.ghost, null);

  // 이상한 기록은 거절해요
  const bad = async (body, why) => { const r = await call(U[0].cookie, '/api/rr/record', { course: 'p12', car: 'swan', ...body }); assert.equal(r.status, 400, why + ' ' + JSON.stringify(r.json)); };
  const g90 = drive('p12', 90);
  await bad({ ms: g90.length * 100, ghost: g90 }, '너무 빨라요');
  await bad({ ms: g30.length * 100 - 5000, ghost: g30 }, '시간이 고스트와 안 맞아요');
  const tele = g30.slice(0, 40).concat(g30.slice(-200));
  await bad({ ms: tele.length * 100, ghost: tele }, '순간이동');
  const off = drive('p12', 30, { lat: M.HALF + 4 });
  await bad({ ms: off.length * 100, ghost: off }, '도로 밖');
  const half = drive('p12', 30, { stopAt: 600 });
  await bad({ ms: half.length * 100, ghost: half }, '결승 전에 멈춤');
  await bad({ ms: g30.length * 100, ghost: 'x' }, '고스트 모양');
  await bad({ ms: g30.length * 100, ghost: g30, car: 'tank' }, '없는 차');
  await bad({ ms: g30.length * 100, ghost: g30, course: 'zzz' }, '없는 코스');

  // 99굽이 긴 코스도 저장돼요 (큰 고스트)
  const c99 = drive('c99', 40);
  const big = await call(U[1].cookie, '/api/rr/record', { course: 'c99', ms: c99.length * 100, car: 'volt', paint: null, ghost: c99 });
  assert.equal(big.status, 200, JSON.stringify(big.json));
  assert.equal((await call(U[0].cookie, '/api/rr/ranking?course=c99')).json.list[0].nickname, '마루');

  // 클라이언트 파일이 내려가요
  for (const f of ['/rrmap.js', '/racer-r.js']) assert.equal((await fetch(base + f)).status, 200, f);

  console.log('rr ok');
  srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
