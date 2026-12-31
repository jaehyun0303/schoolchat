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

// 차 물리: 버튼(눌렀다/뗐다)만으로 운전해도 세 대 모두 안 돌고 완주하고, 그 기록이 서버 검사를 통과해요
function physics() {
  const P = require('../public/rrphys.js'), dt = 1 / 120, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (const id of ['p12', 's16', 'k18', 'n20', 'd14', 'b15']) for (const car of M.CARS) {
    const T = M.track(id), mu = T.mu;
    const phy = P.make(car), s = T.startI - 3, c = P.fresh(T.X[s], T.Z[s], T.H[s]), ghost = []; let i = s, t = 0, hits = 0, slide = 0, key = 0, wait = 0;
    while (i < T.finishI && t < 400) {
      const v = Math.hypot(c.vx, c.vy), j = Math.min(T.N - 1, i + Math.round((5 + v * 0.42) / 2)), err = wrap(Math.atan2(T.X[j] - c.x, T.Z[j] - c.z) - c.h - (v > 4 ? Math.atan2(c.vy, c.vx) : 0)); let vt = 80;
      for (let k = i; k < Math.min(T.N, i + 90); k++) if (Math.abs(T.K[k]) > 1e-3) vt = Math.min(vt, Math.sqrt(6.2 * mu / Math.abs(T.K[k]) + 2 * 6 * mu * Math.max(0, (k - i) * 2 - 6)));
      if ((wait -= dt) <= 0) { wait = 0.09; key = Math.abs(err) < 0.045 ? 0 : Math.sign(err); if (key && Math.abs(err) < 0.2 && c.sv * key > Math.abs(err) * 2.6) key = 0; }
      const inp = { thr: v < vt ? 1 : 0, brk: v > vt + 1.5 ? 1 : 0, steer: P.steer(c, key, dt), hb: false, assist: true };
      while (ghost.length * 100 <= t * 1000) ghost.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]);
      P.step(phy, c, inp, dt, { mu, grade: Math.atan2(T.Y[Math.min(T.N - 1, i + 1)] - T.Y[i], 2) }); if (P.wall(M, T, c, i, dt) > 1) hits++;
      i = M.nearest(T, c.x, c.z, i, 12).i; t += dt; slide = Math.max(slide, Math.abs(c.beta)); assert.ok(Number.isFinite(c.x + c.z + c.h + c.vx + c.rpm), car.id + ' 숫자가 깨졌어요');
    }
    ghost.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]);
    assert.ok(i >= T.finishI, `${car.id} 완주`); assert.ok(slide < 0.6, `${car.id} 안 돌아요 (${slide.toFixed(2)})`); assert.ok(hits <= 2, `${car.id} 벽에 안 부딪혀요 (${hits})`); assert.equal(M.checkRun(id, Math.round(t * 1000), ghost), null);
    // 아주 빠를 때 핸들을 끝까지 꺾어도 안 돌고, 사이드브레이크는 드리프트가 걸렸다가 돌아와요
    const f = Object.assign(P.fresh(0, 0, 0), { vx: 50 }); let b = 0; for (let k = 0; k < 240; k++) { P.step(phy, f, { thr: 0.4, brk: 0, steer: P.steer(f, 1, dt), assist: true }, dt, {}); b = Math.max(b, Math.abs(f.beta)); } assert.ok(b < 0.35, `${car.id} 빠를 때 (${b.toFixed(2)})`);
    const d = Object.assign(P.fresh(0, 0, 0), { vx: 24 }); b = 0; for (let k = 0; k < 600; k++) { const hb = k < 48; P.step(phy, d, { thr: hb ? 0.2 : 1, brk: 0, steer: P.steer(d, k < 60 ? 1 : 0, dt), hb, assist: true }, dt, {}); b = Math.max(b, Math.abs(d.beta)); } assert.ok(b > 0.12 && b < 1, `${car.id} 드리프트 (${b.toFixed(2)})`); assert.ok(Math.abs(d.beta) < 0.1, `${car.id} 드리프트에서 돌아와요`);
    console.log('  물리', id, car.id, t.toFixed(1) + '초', '벽', hits, '최대 미끄럼', slide.toFixed(2), '드리프트', b.toFixed(2));
  }
}

// 이미 기록이 있는 두 코스는 길이 바뀌면 안 돼요(고스트·랭킹이 어긋나요). 새 코스는 길끼리 겹치지 않아야 해요
function courses() {
  const sig = (T) => require('node:crypto').createHash('sha256').update([T.X, T.Y, T.Z, T.H].map((a) => a.map((v) => v.toFixed(4)).join()).join('|')).digest('hex').slice(0, 16);
  assert.equal(sig(M.track('p12')), 'b1223ccb1917e102'); assert.equal(sig(M.track('c99')), '5f0cdee926240028');
  assert.equal(new Set(M.COURSES.map((c) => c.id)).size, M.COURSES.length);
  for (const c of M.COURSES) { const T = M.track(c.id); assert.ok(fs.existsSync(path.join(__dirname, '../public/rr', c.id + '.jpg')), c.name + ' 사진'); assert.equal(T.corners.length, c.corners); for (let i = 0; i < T.N; i += 4) for (let j = i + 40; j < Math.min(T.N, i + 400); j += 4) assert.ok(Math.hypot(T.X[i] - T.X[j], T.Z[i] - T.Z[j]) > 26, `${c.name} 길이 너무 가까워요`); }
  const L = M.track('s16'); assert.ok(L.lake); for (let i = L.lake[0]; i <= L.lake[1]; i++) assert.equal(L.Y[i], L.Y[L.lake[0]], '호수는 평평해요');
}

// 보트: 로봇이 강둑에 안 부딪히고 완주해요. 그 기록도 서버 검사를 통과하고, 차 코스와 강 코스는 서로 안 섞여요
function boats() {
  const P = require('../public/rrphys.js'), dt = 1 / 120; assert.deepEqual(M.coursesOf(true).map((c) => c.id), ['r6', 'r9']); assert.ok(M.coursesOf(false).every((c) => !c.boat));
  for (const { id } of M.coursesOf(true)) for (const car of M.CARS) { const T = M.track(id), phy = P.make(car); assert.ok(Math.max(...T.Y) - Math.min(...T.Y) < 0.01, '강물은 평평해요'); for (const lat of [0, 3.5]) {
    let i = T.startI - 3, t = 0, hits = 0; const c = P.fresh(T.X[i], T.Z[i], T.H[i]), g = []; while (i < T.finishI && t < 300) { while (g.length * 100 <= t * 1000) g.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]); P.boatStep(phy, c, P.boatBot(M, T, c, i, lat, car.id), dt, {}); if (P.wall(M, T, c, i, dt) > 1) hits++; i = M.nearest(T, c.x, c.z, i, 12).i; t += dt; assert.ok(Number.isFinite(c.x + c.h + c.vx)); }
    g.push([Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.h * 100)]); assert.ok(i >= T.finishI && hits <= 1, `${id} ${car.id} 벽 ${hits}`); assert.equal(M.checkRun(id, Math.round(t * 1000), g), null); if (!lat) console.log('  보트', id, car.id, t.toFixed(1) + '초'); } }
}

(async () => {
  courses(); physics(); boats();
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

  // 도전장
  const WebSocket = require('ws'), W = [];
  for (const u of U.slice(0, 2)) { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: u.cookie } }); w.ev = []; w.on('message', (d) => w.ev.push(JSON.parse(d))); await new Promise((r) => w.on('open', r)); W.push(w); }
  const us = (await call(U[0].cookie, '/api/state')).json.users, uidOf = (n) => us.find((x) => x.nickname === n).id, inv = (w, uid, course) => w.send(JSON.stringify({ type: 'rr', a: 'inv', uid, course })), last = (w, a) => w.ev.filter((e) => e.type === 'rr' && e.a === a);
  inv(W[1], uidOf('라온'), 'c99'); await sleep(200);
  assert.equal(last(W[0], 'inv')[0].ms, c99.length * 100, '도전장에는 내 최고 기록이 담겨요'); assert.equal(last(W[1], 'ok').length, 1);
  inv(W[1], uidOf('라온'), 'c99'); inv(W[0], uidOf('마루'), 'c99'); await sleep(200);
  assert.equal(last(W[0], 'inv').length, 1, '연달아 못 보내요'); assert.equal(last(W[1], 'inv').length, 0, '완주 안 한 코스는 못 보내요');

  // 클라이언트 파일이 내려가요
  for (const f of ['/rrmap.js', '/rrphys.js', '/racer-r.js', '/rr/world.js', '/rr/place.js', '/rr/car.js', '/rr/fx.js', '/rr/river.js', '/kart-boat.js']) assert.equal((await fetch(base + f)).status, 200, f);

  console.log('rr ok');
  srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
