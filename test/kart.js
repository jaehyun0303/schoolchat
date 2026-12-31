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

// 1등 뒤에 기다리는 시간, 휴대폰 버튼 자리
assert.deepEqual([30000, 94000, 300000].map(K.retireMs), [20000, 28200, 40000], '1등 기록에 맞춰 20~40초');
{
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'kart-client.js'), 'utf8'), pre = eval('(' + src.match(/const PRESETS = (\{[\s\S]*?\n {2}\});/)[1] + ')');
  for (const [W, H] of [[320, 500], [360, 640], [390, 712], [667, 319], [844, 334], [1024, 700]]) for (const k in pre) {
    const small = H <= 520, L = K.spread(Object.entries(pre[k].p).map(([id, [x, y]]) => ({ id, r: (/down|up|drop/.test(id) ? (small ? 44 : 52) : /drift|item/.test(id) ? (small ? 66 : 78) : small ? 58 : 70) / 2, x: x * W, y: y * H })), W, H);
    for (const a of L) { assert.ok(a.x >= a.r && a.x <= W - a.r && a.y >= a.r && a.y <= H - a.r, `${k} ${W}x${H} ${a.id} 화면 안`); for (const b of L) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${k} ${W}x${H} ${a.id}·${b.id} 안 겹침`); }
  }
}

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
  assert.deepEqual(pub().opt, { mode: 'speed', track: 2, ranked: false, team: false, boat: false });
  for (const u of U.slice(1)) send(u, { action: 'join', id: gid });
  send(U[1], { action: 'opt', id: gid, mode: 'item' });
  await sleep(150);
  assert.equal(pub().opt.mode, 'speed', '방 연 사람만 모드를 바꿔요');
  send(U[0], { action: 'opt', id: gid, mode: 'item', track: 0 });
  await sleep(150);
  assert.deepEqual(pub().opt, { mode: 'item', track: 0, ranked: false, team: false, boat: false });
  send(U[0], { action: 'opt', id: gid, ranked: true }); await sleep(80); send(U[0], { action: 'opt', id: gid, boat: true }); await sleep(120); assert.equal(pub().opt.boat, false, '랭크전은 보트로 못 해요');
  send(U[0], { action: 'opt', id: gid, ranked: false }); await sleep(80); send(U[0], { action: 'opt', id: gid, boat: true }); await sleep(120); assert.equal(pub().opt.boat, true, '보트 모드 켜기');
  send(U[0], { action: 'start', id: gid });
  await sleep(250);
  const init = U[0].ws.events.find((e) => e.type === 'game_kart');
  assert.ok(init && init.phase === 'count' && init.players.length === 3 && init.mode === 'item' && init.laps === 1, '시작하면 카운트다운');
  assert.ok(init.players.every((p) => p.kart === 'basic') && init.ranked === false, '처음엔 기본 카트 · 일반전');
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

  // --- 보상 · 재화 ---
  const rwA = end.rewards[A.id], rwB = end.rewards[B.id], rwC = end.rewards[C.id];
  assert.equal(rwA.coins, 90, '3명 중 1등 코인 (30 + 15×2 + 우승 30)');
  assert.equal(rwA.gems, 5, '오늘의 첫 레이스 젬');
  assert.equal(rwB.coins, 15, '리타이어도 조금 받아요');
  assert.equal(rwC.coins, 0, '나간 사람은 보상 없음');
  let meA = (await call(A.cookie, '/api/kart/me')).json;
  assert.equal(meA.coins, 590); assert.equal(meA.gems, 35); assert.equal(meA.equipped, 'basic'); assert.deepEqual(meA.owned, ['basic']);
  assert.equal((await call(A.cookie, '/api/kart/buy', { kart: 'bolt' })).status, 400, '코인이 모자라면 못 사요');
  assert.equal((await call(A.cookie, '/api/kart/buy', { kart: 'phantom' })).status, 400, '젬이 모자라면 못 사요');
  assert.equal((await call(A.cookie, '/api/kart/buy', { kart: 'basic' })).status, 400, '기본 카트는 안 팔아요');
  assert.equal((await call(A.cookie, '/api/kart/equip', { kart: 'comet' })).status, 400, '없는 카트는 장착 못 해요');
  assert.equal((await call(A.cookie, '/api/kart/ranking')).json.list.length, 0, '랭크전 전에는 순위 없음');
  // --- 꾸미기 · 펫 · 조작 설정 ---
  assert.equal((await call(A.cookie, '/api/kart/item/buy', { item: 'dino' })).status, 400, '젬이 모자라면 펫 못 사요');
  let it = (await call(A.cookie, '/api/kart/item/buy', { item: 's_star' })).json;
  assert.equal(it.coins, 290, '스티커 300코인'); assert.deepEqual(it.items, ['s_star']); assert.equal(it.look.sticker, 's_star', '사면 바로 장착');
  assert.equal((await call(A.cookie, '/api/kart/item/buy', { item: 's_star' })).status, 400, '두 번은 못 사요');
  assert.equal((await call(A.cookie, '/api/kart/item/equip', { slot: 'pet', item: 'puppy' })).status, 400, '없는 펫은 장착 못 해요');
  assert.equal((await call(A.cookie, '/api/kart/item/equip', { slot: 'paint', item: 's_star' })).status, 400, '칸이 안 맞으면 안 돼요');
  it = (await call(A.cookie, '/api/kart/item/equip', { slot: 'sticker', item: null })).json; assert.ok(!it.look.sticker, '빼기');
  it = (await call(A.cookie, '/api/kart/item/equip', { slot: 'sticker', item: 's_star' })).json; assert.equal(it.look.sticker, 's_star');
  await call(A.cookie, '/api/kart/settings', { settings: { steer: 8, layout: 'flip' } });
  assert.equal((await call(A.cookie, '/api/kart/me')).json.settings.steer, 8, '조작 설정은 계정에 저장');
  assert.deepEqual(K.lookOf({ kart: 'nope', pet: 's_star', sticker: 's_star' }), { kart: 'basic', sticker: 's_star' }, '이상한 값은 버려요');
  assert.equal(K.petEff({ pet: 'dino', fly: 'owl' }, true).block, 0, '랭크전엔 펫 막기 꺼짐');
  assert.ok(K.petEff({ pet: 'dino', fly: 'owl' }, true).coin > 0, '랭크전에도 코인 보너스는 남아요');

  // --- 랭크전 (2명 이상) ---
  const lastGame = () => [...A.ws.events].reverse().find((e) => e.type === 'game_open').id;
  send(A, { action: 'create', kind: 'kart', mode: 'speed', track: 0, ranked: true });
  await sleep(200);
  const rg = lastGame();
  send(B, { action: 'join', id: rg });
  await sleep(100);
  send(A, { action: 'start', id: rg });
  await sleep(250);
  const rinit = [...A.ws.events].reverse().find((e) => e.type === 'game_kart' && e.id === rg);
  assert.equal(rinit.ranked, true, '랭크전 시작'); assert.equal(rinit.players.length, 6, '빈자리는 AI가 채워요'); assert.equal(rinit.players.filter((p) => p.bot && p.uid < 0 && p.bot.name).length, 4);
  const rs = rinit.players.find((p) => p.uid === A.id);
  assert.equal(rs.look.sticker, 's_star', '다른 사람에게도 내 꾸미기가 보여요');
  A.fi = N + rs.dist; A.lat = K.nearest(T, rs.x, rs.z, A.fi % N).lat;
  await sleep(800);
  while (A.fi < N * 2 + 3) {
    A.fi = Math.min(N * 2 + 3, A.fi + 1.5); A.lat += Math.max(-0.8, Math.min(0.8, -A.lat));
    const p = K.at(T, A.fi, A.lat);
    send(A, { action: 'mv', id: rg, x: p.x, y: p.y, z: p.z, yaw: p.yaw, spd: 45, f: 0 });
    await sleep(66);
  }
  await sleep(3000);
  const rend = A.ws.events.find((e) => e.type === 'game_kartend' && e.id === rg);
  assert.ok(rend && rend.ranked, '랭크전 끝');
  assert.equal(rend.results[0].uid, A.id);
  assert.ok(rend.rewards[A.id].drp > 0 && rend.rewards[B.id].drp < 0, 'RP: 이긴 사람 +, 진 사람 -');
  assert.equal(rend.rewards[A.id].coins, Math.round((30 + 15 * 5 + 30) * 1.5), '랭크전 코인 1.5배');
  assert.equal(rend.rewards[A.id].gems, 3, '랭크전 1등 젬 (오늘 첫 레이스 보상은 이미 받음)');
  const rk = (await call(B.cookie, '/api/kart/ranking')).json;
  assert.equal(rk.list.length, 0, '배치전을 마쳐야 순위에 올라가요'); assert.equal(rk.me.place, 1); assert.equal(rk.me.tier, null);
  // 빠른 랭크전: 혼자면 AI와 출발하고, 기다리는 방이 있으면 같이 들어가요
  send(C, { action: 'quick', kind: 'kart', mode: 'item' }); await sleep(150); const qg = C.ws.events.filter((e) => e.type === 'game_open').pop().id; send(B, { action: 'quick', kind: 'kart', mode: 'item' }); await sleep(150);
  assert.equal(B.ws.events.filter((e) => e.type === 'game_open').pop().id, qg, '같은 방으로'); send(C, { action: 'opt', id: qg, ranked: false }); await sleep(900);
  const qi = [...B.ws.events].reverse().find((e) => e.type === 'game_kart' && e.id === qg); assert.ok(qi && qi.ranked && qi.players.length === 6, '저절로 출발해요'); await sleep(900); const q0 = C.ws.events.filter((e) => e.type === 'game_karttick' && e.id === qg).pop().P.filter((x) => x[0] < 0); assert.ok(q0.length === 4 && q0.every((x) => x[5] > 0), 'AI가 달려요');
  send(C, { action: 'leave', id: qg }); send(B, { action: 'leave', id: qg }); await sleep(300); assert.ok(C.ws.events.some((e) => e.type === 'game_kartend' && e.id === qg), '사람이 다 나가면 끝나요');

  // --- 맵 장치: 모든 맵에 하이퍼루프 1개, 점프 패드 2개, 가속 패드가 있고 서로 안 겹쳐요 ---
  K.TRACKS.forEach((d, k) => {
    const M = K.track(k), rows = [...new Set(M.boxes.map((b) => b.i))], L = M.loop;
    assert.ok(L && L.i >= 14 && L.i + L.n <= M.N - 30, d.id + ' 하이퍼루프');
    assert.equal(M.pads.filter((q) => q.t === 'jump').length, 2, d.id + ' 점프 패드'); assert.ok(M.pads.filter((q) => q.t === 'boost').length >= 3, d.id + ' 가속 패드');
    for (const q of M.pads) {
      assert.ok(q.i + q.n < L.i || q.i > L.i + L.n, d.id + ' 패드는 하이퍼루프 밖');
      assert.ok(rows.every((b) => Math.abs(b - q.i) >= 4), d.id + ' 패드와 상자는 떨어져 있어요');
      assert.ok(Math.abs(q.lat) + q.w / 2 <= M.half, d.id + ' 패드는 길 안'); assert.equal(K.padAt(M, q.i + 1, q.lat).id, q.id);
    }
    assert.ok(K.tube(M, L.i + 30, 6).h > 1 && Math.abs(K.tube(M, L.i, 6).h) < 0.01 && !K.tube(M, L.i - 3, 0), d.id + ' 하이퍼루프 바닥은 가운데만 둥글어요');
  });
  // 하이퍼루프·가속 패드 속도는 서버 속도 검사에 안 걸려요
  for (const q of K.KARTS) { const ph = K.physFor(q.id); assert.ok(ph.loop < ph.boost * 1.3, q.id + ' 하이퍼루프 속도'); }

  // 관리자(leegen)는 모든 카트를 가지고 있어요
  const adm = await call('', '/api/signup', { nickname: '관리', username: 'leegen', password: 'password123' });
  const am = (await call(adm.cookie, '/api/kart/me')).json;
  assert.equal(am.owned.length, K.KARTS.length, '관리자는 모든 카트 보유');
  assert.equal(am.items.length, K.DECOS.length + K.PETS.length, '관리자는 모든 꾸미기·펫 보유');
  assert.equal((await call(adm.cookie, '/api/kart/item/equip', { slot: 'pet', item: 'dino' })).json.look.pet, 'dino');
  assert.equal((await call(adm.cookie, '/api/kart/equip', { kart: 'phantom' })).json.equipped, 'phantom', '관리자는 팬텀 장착 가능');
  assert.ok(!(await call(A.cookie, '/api/kart/me')).json.admin, '일반 사용자는 관리자가 아님');
  // 레이서 로비: 누구나 같은 방으로 들어가요
  const l1 = (await call(A.cookie, '/api/kart/lobby', {})).json.id, l2 = (await call(adm.cookie, '/api/kart/lobby', {})).json.id;
  assert.ok(l1 && l1 === l2, '레이서 로비는 하나');
  // 팬텀이 제일 좋은 카트이고 유료(젬)
  const best = K.KARTS.filter((k) => !k.g).sort((x, y) => (y.spd + y.acc + y.gauge + (y.boost || 1)) - (x.spd + x.acc + x.gauge + (x.boost || 1)))[0];
  assert.equal(best.id, 'phantom'); assert.ok(best.price.gem, '최고 카트는 젬 카트');

  // --- 팀전 · 초대 ---
  assert.deepEqual(K.teamScore([{ team: 0, rank: 1, fin: true }, { team: 1, rank: 2, fin: true }, { team: 1, rank: 3, fin: true }]), { score: [10, 8], win: 0 }, '인원이 다르면 적은 쪽 수만큼만 더해요');
  assert.deepEqual(K.teamScore([{ team: 1, rank: 1, fin: false }, { team: 0, rank: 2, fin: false }]), { score: [0, 0], win: 1 }, '동점이면 제일 앞선 사람의 팀');
  assert.equal(K.levelOf(0, 0).lv, 1); assert.ok(K.levelOf(30, 10).lv > K.levelOf(5, 0).lv);
  const game = (u, id) => u.ws.events.filter((e) => e.type === 'game' && e.game.id === id).pop().game, errs = (u) => u.ws.events.filter((e) => e.type === 'game_error').length;
  for (const u of U) u.ws.events = [];
  send(A, { action: 'create', kind: 'kart', mode: 'item', track: 0, team: true }); await sleep(200);
  const tg = A.ws.events.find((e) => e.type === 'game_open').id;
  send(A, { action: 'invite', id: tg, uid: B.id }); await sleep(120);
  const iv = B.ws.events.find((e) => e.type === 'game_kartinv');
  assert.ok(iv && iv.id === tg && iv.uid === A.id && iv.opt.team, '초대가 도착해요'); assert.ok(has(A, (e) => e.type === 'game_kartinvok'));
  B.ws.events = B.ws.events.filter((e) => e.type !== 'game_kartinv');
  send(A, { action: 'invite', id: tg, uid: B.id }); await sleep(100);
  assert.ok(!has(B, (e) => e.type === 'game_kartinv'), '초대를 연달아 보낼 수 없어요');
  send(B, { action: 'invite', id: tg, uid: C.id }); await sleep(100);
  assert.ok(!has(C, (e) => e.type === 'game_kartinv'), '방에 없는 사람은 초대할 수 없어요');
  send(B, { action: 'join', id: tg }); await sleep(120);
  assert.notEqual(game(A, tg).teams[A.id], game(A, tg).teams[B.id], '들어오면 인원이 적은 팀으로');
  const at = game(A, tg).teams[A.id];
  send(B, { action: 'team', id: tg, t: at }); await sleep(100);
  assert.equal(game(A, tg).teams[B.id], at, '팀 옮기기');
  let e0 = errs(A); send(A, { action: 'start', id: tg }); await sleep(120);
  assert.equal(game(A, tg).status, 'lobby', '한 팀이 비면 시작할 수 없어요'); assert.ok(errs(A) > e0);
  send(C, { action: 'join', id: tg }); await sleep(120);
  assert.equal(game(A, tg).teams[C.id], 1 - at);
  send(B, { action: 'mix', id: tg }); await sleep(80); assert.equal(game(A, tg).teams[B.id], at, '팀 섞기는 방장만');
  send(A, { action: 'start', id: tg }); await sleep(250);
  const ti = A.ws.events.find((e) => e.type === 'game_kart' && e.id === tg);
  assert.ok(ti.team && ti.players.find((p) => p.uid === A.id).team === ti.players.find((p) => p.uid === B.id).team && ti.players.find((p) => p.uid === C.id).team !== ti.players.find((p) => p.uid === A.id).team, '레이스에도 팀이 남아요');
  await sleep(800); for (const u of [C, B, A]) { send(u, { action: 'resign', id: tg }); await sleep(120); }
  await sleep(300);
  const te = A.ws.events.find((e) => e.type === 'game_kartend' && e.id === tg);
  assert.ok(te && te.teams && te.teams.score.length === 2 && te.results.every((r) => r.team != null && r.win === (r.team === te.teams.win)), '팀 결과');
  // 방에서 기다리다가 디톡을 끄면 자리를 비워요
  send(C, { action: 'create', kind: 'kart', mode: 'item', track: 0 }); await sleep(150);
  const cg = C.ws.events.filter((e) => e.type === 'game_open').pop().id; C.ws.close(); await sleep(800);
  assert.ok(!(((await call(A.cookie, '/api/state')).json.games || []).some((g) => g.id === cg)), '나간 사람의 빈 방은 사라져요');
  assert.ok(A.ws.events.some((e) => /game/.test(e.type) && (e.id === cg || (e.game && e.game.id === cg))));

  // '.pop'은 디톡 팡팡의 전체 화면 배경이라, 다른 게임이 이 이름을 붙이면 화면이 주황색으로 덮여요
  for (const f of ['kart-client.js', 'kart-lobby.js', 'racer-r.js', 'spy-client.js', 'sky-client.js', 'fc-client.js', 'app.js']) { const q = path.join(__dirname, '..', 'public', f); if (fs.existsSync(q)) assert.ok(!/classList\.\w+\('pop'|class: '(?:[^']* )?pop[ ']|badge\([^)]*'pop'\)/.test(fs.readFileSync(q, 'utf8')), `${f}: 'pop' 클래스는 팡팡 전용`); }

  console.log('디톡 레이서 테스트 통과');
  srv.kill(); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
