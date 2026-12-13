'use strict';
// 🏎️ 디톡 레이서 서버 규칙 테스트 (KART_FAST: 1바퀴, 짧은 대기)
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const K = require('../public/kartmap.js');

const PORT = 4500 + Math.floor(Math.random() * 400);
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-kart-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db'), KART_FAST: '1', KART_ITEM: 'banana,missile' }, stdio: ['ignore', 'ignore', 'inherit']
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(cookie, p, body) {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() };
}
function connect(cookie) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie } });
    ws.events = [];
    ws.on('message', (d) => ws.events.push(JSON.parse(d)));
    ws.on('open', () => res(ws)); ws.on('error', rej);
  });
}
const has = (u, f) => u.ws.events.some(f);

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const U = [];
  for (const [n, u] of [['가온', 'gaon01'], ['나래', 'narae01'], ['다솜', 'dasom01']]) {
    const r = await call('', '/api/signup', { nickname: n, username: u, password: 'password123' });
    U.push({ cookie: r.cookie, nick: n });
  }
  const st0 = (await call(U[0].cookie, '/api/state')).json;
  for (const u of U) u.id = st0.users.find((x) => x.nickname === u.nick).id;
  const room = (await call(U[0].cookie, '/api/rooms', { name: '레이서 테스트', visibility: 'public', invite: U.slice(1).map((u) => u.id) })).json.id;
  for (const u of U) u.ws = await connect(u.cookie);
  const send = (u, o) => u.ws.send(JSON.stringify({ type: 'game', convId: room, ...o }));

  // 3D 라이브러리 주소
  const lib = await fetch(base + '/vendor/three/build/three.module.js');
  assert.equal(lib.status, 200, 'three.js 제공');
  const gl = await (await fetch(base + '/vendor/three/jsm/loaders/GLTFLoader.js')).text();
  assert.ok(gl.includes("from '/vendor/three/build/three.module.js'") && !/from\s*['"]three['"]/.test(gl), 'GLTFLoader의 three 주소를 바꿔서 보내요');
  assert.equal((await fetch(base + '/vendor/three/build/../../package.json')).status, 404);

  send(U[0], { action: 'create', kind: 'kart', mode: 'speed', track: 2 });
  await sleep(200);
  const gid = U[0].ws.events.find((e) => e.type === 'game_open').id;
  const pub = () => U[1].ws.events.filter((e) => e.type === 'game' && e.game.id === gid).pop().game;
  assert.deepEqual(pub().opt, { mode: 'speed', track: 2 });
  for (const u of U.slice(1)) send(u, { action: 'join', id: gid });
  send(U[1], { action: 'opt', id: gid, mode: 'item' });
  await sleep(150);
  assert.equal(pub().opt.mode, 'speed', '방 연 사람만 모드를 바꿔요');
  send(U[0], { action: 'opt', id: gid, mode: 'item', track: 0 });
  await sleep(150);
  assert.deepEqual(pub().opt, { mode: 'item', track: 0 });
  send(U[0], { action: 'start', id: gid });
  await sleep(250);
  const init = U[0].ws.events.find((e) => e.type === 'game_kart');
  assert.ok(init && init.phase === 'count' && init.players.length === 3 && init.mode === 'item' && init.laps === 1, '시작하면 카운트다운');
  const T = K.track(0), N = T.N;
  const [A, B, C] = U;
  const me = (u) => init.players.find((p) => p.uid === u.id);
  for (const u of U) u.fi = N + me(u).dist, u.lat = K.nearest(T, me(u).x, me(u).z, (N + me(u).dist) % N).lat;

  // 출발 전 움직임은 무시
  send(A, { action: 'mv', id: gid, ...K.at(T, A.fi + 2, A.lat), yaw: 0, spd: 10 });
  await sleep(800);
  assert.ok(has(A, (e) => e.type === 'game_kartfx' && e.k === 'go'), '출발!');
  const tick = (u) => u.ws.events.filter((e) => e.type === 'game_karttick').pop();
  const row = (u, who) => tick(u).P.find((r) => r[0] === who.id);

  // 순간이동·벽 넘기 거부
  A.ws.events = [];
  send(A, { action: 'mv', id: gid, ...K.at(T, A.fi + 60, 0), yaw: 0 });
  await sleep(120);
  assert.ok(has(A, (e) => e.type === 'game_kartpos'), '순간이동 거부');
  A.ws.events = [];
  send(A, { action: 'mv', id: gid, ...K.at(T, A.fi + 1, T.half + 5), yaw: 0 });
  await sleep(120);
  assert.ok(has(A, (e) => e.type === 'game_kartpos'), '벽 밖 거부');

  // 트랙을 따라 달리는 도우미 (초당 약 45m)
  async function drive(u, toFi, lat, opt = {}) {
    while (u.fi < toFi) {
      u.fi = Math.min(toFi, u.fi + 1.5);
      if (lat != null) u.lat += Math.max(-0.8, Math.min(0.8, lat - u.lat));
      const p = K.at(T, u.fi, u.lat);
      send(u, { action: 'mv', id: gid, x: p.x, y: p.y, z: p.z, yaw: p.yaw, spd: 45, f: 0 });
      await sleep(66);
      if (opt.until && opt.until()) return;
    }
  }
  // A: 첫 번째 상자 줄로 가서 바나나
  const box0 = T.boxes[0];
  await drive(A, N + box0.i, K.nearest(T, box0.x, box0.z, box0.i).lat);
  send(A, { action: 'box', id: gid, b: 0 });
  await sleep(150);
  assert.deepEqual(A.ws.events.filter((e) => e.type === 'game_kartitems').pop().items, ['banana'], '상자에서 아이템');
  send(A, { action: 'box', id: gid, b: 0 });
  await sleep(100);
  assert.equal(A.ws.events.filter((e) => e.type === 'game_kartitems').length, 1, '방금 깬 상자는 잠깐 사라져요');
  assert.ok(has(B, (e) => e.type === 'game_kartfx' && e.k === 'box' && e.b === 0), '다른 사람도 상자가 깨진 걸 봐요');
  await drive(A, A.fi + 8);
  send(A, { action: 'use', id: gid });
  await sleep(150);
  const hz = B.ws.events.find((e) => e.type === 'game_kartfx' && e.k === 'hz');
  assert.ok(hz && hz.hz.t === 'banana', '바나나가 깔려요');

  // B: 바나나 밟기 (멀리서 신고하면 무시)
  send(B, { action: 'hz', id: gid, h: hz.hz.id });
  await sleep(100);
  assert.ok(!has(B, (e) => e.type === 'game_kartfx' && e.k === 'hit'), '멀리서는 못 밟아요');
  const hzN = K.nearest(T, hz.hz.x, hz.hz.z, (A.fi - 3) % N);
  await drive(B, N + hzN.i - 1 + (B.fi > N + hzN.i ? N : 0), hzN.lat);
  send(B, { action: 'hz', id: gid, h: hz.hz.id });
  await sleep(150);
  assert.ok(has(A, (e) => e.type === 'game_kartfx' && e.k === 'hit' && e.uid === B.id && e.eff === 'spin'), '바나나 밟으면 빙글');
  assert.ok(has(A, (e) => e.type === 'game_kartfx' && e.k === 'hzdel' && e.h === hz.hz.id));

  // B: 두 번째 상자 줄에서 미사일 → 앞에 있는 A에게
  await drive(A, N + T.boxes[4].i + 20, 0);
  const box4 = T.boxes[4];
  await drive(B, N + box4.i, K.nearest(T, box4.x, box4.z, box4.i).lat);
  send(B, { action: 'box', id: gid, b: 4 });
  await sleep(150);
  assert.deepEqual(B.ws.events.filter((e) => e.type === 'game_kartitems').pop().items, ['missile']);
  assert.ok(row(B, A)[8] < row(B, B)[8], 'A가 B보다 앞');
  A.ws.events = [];
  send(B, { action: 'use', id: gid });
  await sleep(150);
  const ms = A.ws.events.find((e) => e.type === 'game_kartfx' && e.k === 'missile');
  assert.ok(ms && ms.to === A.id, '미사일은 바로 앞 사람을 노려요');
  assert.ok(has(A, (e) => e.k === 'lock'), '노려진 사람에게 경고');
  await sleep(ms.ms + 150);
  assert.ok(has(A, (e) => e.k === 'hit' && e.uid === A.id && e.eff === 'flip'), '미사일 명중');

  // C 기권 → 나감 표시
  send(C, { action: 'resign', id: gid });
  await sleep(150);
  assert.ok(row(A, C)[6] & 32, '나간 사람 표시');

  // A 골인 → 남은 시간 뒤 끝
  await drive(A, N * 2 + 3, 0);
  await sleep(150);
  const fin = A.ws.events.find((e) => e.k === 'finish');
  assert.ok(fin && fin.uid === A.id && fin.rank === 1, '1등 골인');
  assert.ok(tick(A).endIn > 0, '리타이어 카운트다운');
  await sleep(2800);
  const end = A.ws.events.find((e) => e.type === 'game_kartend');
  assert.ok(end, '레이스 끝');
  assert.equal(end.results[0].uid, A.id);
  assert.ok(end.results[0].time > 0);
  assert.equal(end.results.find((r) => r.uid === B.id).time, null, 'B 리타이어');
  assert.ok(end.results.find((r) => r.uid === C.id).left);
  await sleep(200);
  assert.equal(pub().status, 'done');
  const msgs = (await call(A.cookie, `/api/convs/${room}/messages`)).json;
  const list = Array.isArray(msgs) ? msgs : msgs.messages || [];
  assert.ok(list.some((m) => String(m.text || m.body || '').includes('디톡 레이서') && String(m.text || m.body || '').includes('1등 가온')), '결과가 채팅방에 남아요');

  console.log('디톡 레이서 테스트 통과');
  srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
