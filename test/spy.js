'use strict';
// 🕵️ 밤의 학교 서버 규칙 테스트 (시간은 SPY_FAST로 10배 빠르게)
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const M = require('../public/spymap.js');

const PORT = 4100 + Math.floor(Math.random() * 400);
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-spy-'));
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db'), SPY_FAST: '1' }, stdio: ['ignore', 'ignore', 'inherit']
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
const lastSpy = (ws) => ws.events.filter((e) => e.type === 'game_spy').pop()?.s;

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const U = [];
  for (const [n, u] of [['가온', 'gaon01'], ['나래', 'narae01'], ['다솜', 'dasom01'], ['라온', 'raon01'], ['마루', 'maru01']]) {
    const r = await call('', '/api/signup', { nickname: n, username: u, password: 'password123' });
    U.push({ cookie: r.cookie, nick: n });
  }
  const st0 = (await call(U[0].cookie, '/api/state')).json;
  for (const u of U) u.id = st0.users.find((x) => x.nickname === u.nick).id;
  const room = (await call(U[0].cookie, '/api/rooms', { name: '밤의 학교 테스트', visibility: 'public', invite: U.slice(1).map((u) => u.id) })).json.id;
  for (const u of U) u.ws = await connect(u.cookie);
  const send = (u, o) => u.ws.send(JSON.stringify({ type: 'game', convId: room, ...o }));

  send(U[0], { action: 'create', kind: 'spy' });
  await sleep(200);
  const gid = U[0].ws.events.find((e) => e.type === 'game_open').id;
  send(U[0], { action: 'start', id: gid });
  await sleep(150);
  assert.ok(U[0].ws.events.some((e) => e.type === 'game_error' && e.text.includes('4명')), '4명 미만이면 시작 불가');
  for (const u of U.slice(1, 4)) send(u, { action: 'join', id: gid });
  await sleep(150);
  send(U[0], { action: 'start', id: gid });
  await sleep(300);
  const P = U.slice(0, 4);
  for (const u of P) u.s = lastSpy(u.ws);
  assert.ok(P.every((u) => u.s && u.s.phase === 'intro'), '시작하면 역할 소개');
  const imps = P.filter((u) => u.s.me.role === 'imp');
  assert.equal(imps.length, 1, '4명이면 임포스터 1명');
  const imp = imps[0], crew = P.filter((u) => u !== imp);
  assert.ok(crew.every((u) => u.s.players.every((p) => !p.imp)), '크루원은 임포스터가 누군지 몰라요');
  assert.ok(imp.s.players.find((p) => p.id === imp.id).imp, '임포스터는 자기 편을 알아요');
  assert.ok(!U[4].ws.events.some((e) => e.type === 'game_spy'), '참가하지 않은 사람은 비밀 상태를 못 받아요');
  const pub = U[4].ws.events.filter((e) => e.type === 'game' && e.game.id === gid).pop().game;
  { const { opt, ...rest } = pub; assert.ok(opt && !JSON.stringify(rest).includes('imp') && !JSON.stringify(rest).includes('role'), '공개 정보에 역할 없음'); }
  assert.ok(crew[0].s.me.tasks.length === 5, '임무 5개');

  await sleep(700); // 소개 끝 (0.55초)
  for (const u of P) u.s = lastSpy(u.ws);
  assert.equal(crew[0].s.phase, 'play');

  // 이동: 순간이동은 되돌려요
  const c0 = crew[0];
  c0.ws.events = [];
  send(c0, { action: 'mv', id: gid, x: 5, y: 5 });
  await sleep(120);
  assert.ok(c0.ws.events.some((e) => e.type === 'game_spypos'), '순간이동 거부');
  // 벽 안으로 이동 거부
  const here = { x: c0.s.me.x, y: c0.s.me.y };
  c0.ws.events = [];
  send(c0, { action: 'mv', id: gid, x: 31.5, y: 1.5 });
  await sleep(120);
  assert.ok(c0.ws.events.some((e) => e.type === 'game_spypos'), '벽 안 거부');

  // 사람 사이를 걸어서 이동하는 도우미
  const pos = new Map(P.map((u) => [u.id, { x: u.s.me.x, y: u.s.me.y }]));
  // 벽을 피해 칸 단위로 길을 찾는 BFS
  function route(sx, sy, tx, ty) {
    const key = (x, y) => y * M.W + x, start = [Math.floor(sx), Math.floor(sy)], goal = key(Math.floor(tx), Math.floor(ty));
    const prev = new Map([[key(...start), null]]), q = [start];
    while (q.length) {
      const [x, y] = q.shift();
      if (key(x, y) === goal) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (prev.has(k) || !M.free(nx + 0.5, ny + 0.5)) continue;
        prev.set(k, key(x, y)); q.push([nx, ny]);
      }
    }
    const path = [];
    for (let k = goal; k != null && prev.has(k); k = prev.get(k)) path.unshift([(k % M.W) + 0.5, Math.floor(k / M.W) + 0.5]);
    path.push([tx, ty]);
    return path;
  }
  async function walk(u, tx, ty) {
    for (const [wx, wy] of route(pos.get(u.id).x, pos.get(u.id).y, tx, ty)) await walkStraight(u, wx, wy);
  }
  async function walkStraight(u, tx, ty) {
    const p = pos.get(u.id);
    for (let i = 0; i < 200; i++) {
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d < 0.05) break;
      const step = Math.min(0.35, d);
      const [nx, ny] = M.move(p.x, p.y, (dx / d) * step, (dy / d) * step);
      if (nx === p.x && ny === p.y) break;
      p.x = nx; p.y = ny;
      send(u, { action: 'mv', id: gid, x: nx, y: ny });
      await sleep(100);
    }
  }
  // 임무: 바로 끝내면 거부, 시간이 지나야 완료
  const t0 = c0.s.me.tasks[0], S0 = M.STATIONS[t0.st];
  send(c0, { action: 'task_done', id: gid, st: t0.st });
  await walk(c0, S0.x, S0.y);
  c0.ws.events = [];
  send(c0, { action: 'task_begin', id: gid, st: t0.st });
  send(c0, { action: 'task_done', id: gid, st: t0.st });
  await sleep(150);
  assert.ok(c0.ws.events.some((e) => e.type === 'game_error' && e.text.includes('끝까지')), '임무를 너무 빨리 끝내면 거부 ' + JSON.stringify(c0.ws.events.filter((e) => e.type === 'game_error')) + JSON.stringify([pos.get(c0.id), S0]));
  send(c0, { action: 'task_begin', id: gid, st: t0.st });
  await sleep(M.taskMinMs(S0) + 100);
  send(c0, { action: 'task_done', id: gid, st: t0.st });
  await sleep(150);
  const s1 = lastSpy(crew[1].ws);
  assert.ok(s1.taskBar > 0, '임무를 끝내면 전체 임무 막대가 올라가요');
  assert.ok(lastSpy(c0.ws).me.tasks[0].done);

  // 살아 있을 때 채팅 불가
  crew[1].ws.events = [];
  send(crew[1], { action: 'chat', id: gid, text: '안녕' });
  await sleep(120);
  assert.ok(crew[1].ws.events.some((e) => e.type === 'game_error' && e.text.includes('회의')), '살아 있으면 회의 때만 대화');

  // 처치: 임포스터가 크루원(c1)에게 걸어가서 처치
  const v = crew[1];
  const vp = pos.get(v.id);
  await walk(imp, vp.x + 0.6, vp.y);
  await sleep(1300); // 첫 처치 쿨타임(1.2초)
  send(imp, { action: 'kill', id: gid, target: v.id });
  await sleep(200);
  const vs = lastSpy(v.ws);
  assert.equal(vs.me.alive, false, '처치당하면 유령');
  const ws2 = lastSpy(crew[2].ws);
  assert.equal(ws2.players.find((p) => p.id === v.id).alive, true, '신고 전에는 다른 사람은 죽은 걸 몰라요');
  send(imp, { action: 'kill', id: gid, target: crew[2].id });
  await sleep(120);
  assert.ok(imp.ws.events.some((e) => e.type === 'game_error' && (e.text.includes('아직') || e.text.includes('멀어요'))), '쿨타임 중엔 처치 불가');

  // 유령 채팅은 유령끼리만
  crew[2].ws.events = [];
  send(v, { action: 'chat', id: gid, text: '나 당했어' });
  await sleep(150);
  assert.ok(!crew[2].ws.events.some((e) => e.type === 'game_spychat'), '살아 있는 사람은 유령 채팅을 못 봐요');
  assert.ok(v.ws.events.some((e) => e.type === 'game_spychat' && e.c.dead), '유령은 유령 채팅을 봐요');

  // 신고: crew[2]가 시체 쪽으로 걸어가서 신고
  const reporter = crew[2];
  await walk(reporter, vp.x - 0.8, vp.y);
  await sleep(150);
  assert.ok(reporter.ws.events.some((e) => e.type === 'game_spytick' && e.bs.some((b) => b[0] === v.id)), '가까이 가면 쓰러진 친구가 보여요');
  send(reporter, { action: 'report', id: gid, body: v.id });
  await sleep(200);
  let rs = lastSpy(reporter.ws);
  assert.equal(rs.phase, 'meeting'); assert.equal(rs.meeting.body, v.id, '신고하면 회의');
  assert.equal(rs.players.find((p) => p.id === v.id).alive, false, '회의가 열리면 죽은 사람이 공개돼요');
  send(reporter, { action: 'vote', id: gid, target: imp.id });
  send(reporter, { action: 'chat', id: gid, text: '빨강 수상해' });
  await sleep(150);
  assert.ok(imp.ws.events.some((e) => e.type === 'game_spychat' && e.c.text === '빨강 수상해'), '회의 중 대화');
  assert.equal(lastSpy(reporter.ws).meeting.myVote, null, '토론 시간엔 투표 불가');
  await sleep(1600); // 토론 1.5초
  for (const u of [c0, reporter]) send(u, { action: 'vote', id: gid, target: imp.id });
  send(v, { action: 'vote', id: gid, target: c0.id });
  send(imp, { action: 'vote', id: gid, target: 'skip' });
  await sleep(250);
  rs = lastSpy(reporter.ws);
  assert.equal(rs.sub, 'result', '모두 투표하면 바로 결과');
  assert.equal(Object.keys(rs.meeting.tally).length, 3, '유령 표는 무시');
  await sleep(700);
  rs = lastSpy(reporter.ws);
  assert.equal(rs.phase, 'eject'); assert.equal(rs.eject.uid, imp.id); assert.equal(rs.eject.wasImp, true, '임포스터 추방');
  await sleep(900);
  rs = lastSpy(reporter.ws);
  assert.equal(rs.phase, 'end'); assert.equal(rs.winner, 'crew', '크루원 승리');
  assert.ok(rs.players.find((p) => p.id === imp.id).imp, '끝나면 역할 공개');
  const msgs = (await call(U[4].cookie, `/api/convs/${room}/messages`)).json.messages;
  assert.ok(msgs.some((m) => m.sys && m.text.includes('크루원 승리')), '결과가 채팅방에 남아요');

  // 둘째 판: 임포스터 수가 크루원만큼 되면 임포스터 승리 (나가기 포함)
  send(U[0], { action: 'create', kind: 'spy' });
  await sleep(200);
  const g2 = U[0].ws.events.filter((e) => e.type === 'game_open').pop().id;
  for (const u of U.slice(1, 4)) send(u, { action: 'join', id: g2 });
  await sleep(150);
  send(U[0], { action: 'start', id: g2 });
  await sleep(800);
  const r2 = U.slice(0, 4).map((u) => ({ u, s: lastSpy(u.ws) }));
  const im2 = r2.find((x) => x.s.me.role === 'imp').u;
  const cr2 = r2.filter((x) => x.u !== im2).map((x) => x.u);
  // 사보타주: 보일러는 두 밸브를 동시에 잡아야 고쳐져요
  await sleep(3100); // 사보타주 쿨타임 3초
  send(im2, { action: 'sab', id: g2, kind: 'boiler' });
  await sleep(150);
  assert.equal(lastSpy(cr2[0].ws).sab.kind, 'boiler', '보일러 과열');
  send(cr2[0], { action: 'button', id: g2 });
  await sleep(150);
  assert.ok(cr2[0].ws.events.some((e) => e.type === 'game_error' && e.text.includes('보일러')) || cr2[0].ws.events.some((e) => e.type === 'game_error'), '과열 중엔 비상 회의 불가');
  await sleep(4800); // 4.5초 안에 못 고치면 임포스터 승리
  const e2 = lastSpy(cr2[0].ws);
  assert.equal(e2.phase, 'end'); assert.equal(e2.winner, 'imp', '보일러 폭발 → 임포스터 승리');

  // 셋째 판: 크루원이 나가서 수가 같아지면 임포스터 승리
  send(U[0], { action: 'create', kind: 'spy' });
  await sleep(200);
  const g3 = U[0].ws.events.filter((e) => e.type === 'game_open').pop().id;
  for (const u of U.slice(1, 4)) send(u, { action: 'join', id: g3 });
  await sleep(150);
  send(U[0], { action: 'start', id: g3 });
  await sleep(800);
  const r3 = U.slice(0, 4).map((u) => ({ u, s: lastSpy(u.ws) }));
  const cr3 = r3.filter((x) => x.s.me.role === 'crew').map((x) => x.u);
  send(cr3[0], { action: 'resign', id: g3 });
  await sleep(150);
  assert.equal(lastSpy(cr3[1].ws).phase, 'play', '3명 남아도 계속');
  send(cr3[1], { action: 'resign', id: g3 });
  await sleep(200);
  const e3 = lastSpy(cr3[2].ws);
  assert.equal(e3.phase, 'end'); assert.equal(e3.winner, 'imp', '1대1이 되면 임포스터 승리');

  // 방 설정, 색, 대기실 걷기, 초대, 다시 하기
  const last = (u, id) => u.ws.events.filter((e) => e.type === 'game' && e.game.id === id).pop().game;
  const wild = M.cleanOpt({ imps: 99, crewV: -3, tasks: 'x', vote: 1e9, anon: 'yes', hack: 1, killCd: NaN }); assert.equal(wild.imps, 3); assert.equal(wild.crewV, 0.5); assert.equal(wild.tasks, 5); assert.equal(wild.vote, 180); assert.equal(wild.anon, false); assert.equal(wild.killCd, 22); assert.ok(!('hack' in wild), '이상한 값은 안 받아요');
  assert.deepEqual([4, 6, 7, 9].map((n) => M.impCount(n, { imps: 3 })), [1, 1, 2, 3]); assert.deepEqual([4, 7, 10].map((n) => M.impCount(n, { imps: 0 })), [1, 2, 2], '자동은 원래 규칙');
  send(U[0], { action: 'create', kind: 'spy', opt: { tasks: 2, reveal: false, anon: true, bar: 2, meetings: 0, imps: 3, vote: 15, discuss: 0 } }); await sleep(200);
  const g4 = U[0].ws.events.filter((e) => e.type === 'game_open').pop().id; for (const u of U.slice(1, 4)) send(u, { action: 'join', id: g4 }); await sleep(200);
  send(U[1], { action: 'opt', id: g4, opt: { tasks: 9 } }); await sleep(100); assert.equal(last(U[1], g4).opt.tasks, 2, '방장만 바꿔요'); send(U[0], { action: 'opt', id: g4, opt: { tasks: 3 } }); await sleep(100); assert.equal(last(U[1], g4).opt.tasks, 3); assert.equal(last(U[1], g4).opt.reveal, false, '나머지 설정은 그대로');
  const c4 = last(U[0], g4).colors, uid = (u) => Number(Object.keys(c4)[U.indexOf(u)]); assert.equal(new Set(Object.values(c4)).size, 4, '색이 안 겹쳐요'); const free = M.COLORS.map((c) => c.id).find((c) => !Object.values(c4).includes(c)), p4 = last(U[0], g4).players;
  send(U[1], { action: 'color', id: g4, c: free }); send(U[2], { action: 'color', id: g4, c: free }); await sleep(150); assert.equal(last(U[0], g4).colors[p4[1]], free); assert.notEqual(last(U[0], g4).colors[p4[2]], free, '남의 색은 못 골라요'); void uid;
  send(U[1], { action: 'mv', id: g4, x: 3, y: 9 }); send(U[1], { action: 'mv', id: g4, x: 999, y: 9 }); await sleep(250); const w4 = U[2].ws.events.filter((e) => e.type === 'game_spywalk').pop(); assert.deepEqual(w4.p, [[p4[1], 3, 9]], '대기실 걸음이 보여요');
  send(U[0], { action: 'start', id: g4 }); await sleep(800); const s4 = U.slice(0, 4).map((u) => lastSpy(u.ws)); assert.equal(s4.filter((x) => x.me.role === 'imp').length, 1, '4명이면 임포스터는 1명까지'); assert.ok(s4.every((x) => x.me.tasks.length === 3 && x.impN === 1 && x.taskBar === null && x.me.btn === 0), '설정대로 시작'); assert.equal(s4[0].players.find((x) => x.id === p4[1]).color, free, '고른 색 그대로');
  const im4 = U[s4.findIndex((x) => x.me.role === 'imp')], cr4 = U.slice(0, 4).filter((u) => u !== im4); for (const u of cr4.slice(0, 2)) send(u, { action: 'resign', id: g4 }); await sleep(250); assert.equal(lastSpy(im4.ws).phase, 'end');
  send(im4, { action: 'again', id: g4 }); await sleep(200); const g5 = im4.ws.events.filter((e) => e.type === 'game_open').pop().id; assert.notEqual(g5, g4); assert.equal(last(im4, g5).opt.tasks, 3, '같은 설정으로'); send(cr4[2], { action: 'again', id: g4 }); await sleep(200); assert.equal(last(im4, g5).players.length, 2, '다시 하기로 같은 방에 모여요'); send(im4, { action: 'cancel', id: g5 });

  console.log('밤의 학교 테스트 통과');
})().then(() => { srv.kill(); process.exit(0); }, (e) => { console.error(e); srv.kill(); process.exit(1); });
