'use strict';
// ☁️ 디톡 하늘섬 서버 테스트: 만들기·초대·블록·보관함·차원·저장
const { spawn } = require('node:child_process');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const M = require('../public/skymap.js'), WILD = require('../public/skywild.js');
const PORT = 5300 + Math.floor(Math.random() * 400), base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-sky-'));
const boot = () => spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db') }, stdio: ['ignore', 'ignore', 'inherit'] });
let srv = boot();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => { for (let i = 0; i < 80; i++) { try { await fetch(base + '/'); return; } catch { await sleep(100); } } };
async function call(c, p, body) {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: c || '' }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() };
}
const connect = (u) => new Promise((res, rej) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: u.cookie } });
  u.ev = []; u.ws = ws; ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'sky') u.ev.push(e); }); ws.on('open', res); ws.on('error', rej);
});
const send = (u, o) => u.ws.send(JSON.stringify({ type: 'sky', ...o }));
async function wait(u, f, why) { for (let i = 0; i < 100; i++) { const k = u.ev.findIndex(f); if (k >= 0) return u.ev.splice(k, 1)[0]; await sleep(50); } throw new Error('안 왔어요: ' + why); }

(async () => {
  // 규칙 검사: 만드는 재료와 결과가 모두 있는 아이템이고, 마지막 목표까지 갈 수 있어요
  const can = new Set([0]); let more = true;
  const best = () => { let b = 0; for (const t of [120, 124, 128, 132, 136]) if (can.has(t)) b = t; return b; };
  const wild = new Set(); for (const d of [0, 1]) M.generate(777, d).data.forEach((b) => wild.add(b + d * 1000));
  { const sp = WILD.space('wild', 777, 0), fire = WILD.space('wild', 777, 1); for (let a = 118; a < 140; a++) for (let c = 118; c < 140; c++) { sp.chunk(a, c).forEach((b) => wild.add(b)); if (a % 4 === 0) fire.chunk(a, c).forEach((b) => wild.add(b + 1000)); } }
  while (more) {
    const n = can.size;
    for (const k of wild) { const d = k >= 1000 ? 1 : 0, b = k % 1000; if (!b || b === 4 || (d && !can.has(46)) || !M.canGet(b, best())) continue; for (let q = 0; q < 40; q++) for (const [i] of M.dropOf(b, best(), Math.random)) can.add(i); }
    can.add(109); can.add(114); for (const i of [116, 149, 156, 174, 177, 178]) can.add(i); /* 생물이 떨어뜨리는 것 */ if (can.has(105)) can.add(106);
    for (const r of M.R) { for (const [i] of [[r.out], ...r.need]) assert.ok(M.I[i], '아이템 ' + i); if ((!r.at || can.has(r.at)) && r.need.every(([i]) => can.has(i))) can.add(r.out); }
    more = can.size > n;
  }
  for (const r of M.R) assert.ok(can.has(r.out), '만들 수 없는 것: ' + M.I[r.out].name);

  await up();
  const U = [];
  for (const [n, u] of [['가온', 'gaon01'], ['나래', 'narae01'], ['다솜', 'dasom01']]) U.push({ cookie: (await call('', '/api/signup', { nickname: n, username: u, password: 'password123' })).cookie });
  const [a, b, c] = U;
  assert.equal((await call('', '/api/sky/worlds')).status, 401);
  assert.equal((await call(a.cookie, '/api/sky/worlds', { name: '우리 섬', mode: 'x' })).status, 400);
  const id = (await call(a.cookie, '/api/sky/worlds', { name: '우리 섬', mode: 'survival', kind: 'sky' })).json.id;
  const code = (await call(a.cookie, '/api/sky/worlds')).json.list[0].code;
  assert.equal((await call(b.cookie, '/api/sky/join', { code: 'NOPE99' })).status, 404);
  assert.equal((await call(b.cookie, '/api/sky/join', { code: code.toLowerCase() })).json.id, id);
  for (const u of U) await connect(u);
  send(c, { a: 'enter', w: id }); await wait(c, (e) => e.a === 'kick', '초대받지 않은 사람');
  send(a, { a: 'enter', w: id }); const ia = await wait(a, (e) => e.a === 'init', 'init');
  send(b, { a: 'enter', w: id }); await wait(b, (e) => e.a === 'init', 'init'); await wait(a, (e) => e.a === 'join', 'join');
  const g = WILD.space('sky', ia.seed, 0), X = 81, Z = 82, Y = 31; assert.equal(g.at(X, Y, Z), 1);

  // 캐기: 한 번만 얻고, 둘 다에게 보여요
  send(a, { a: 'set', x: X, y: Y, z: Z, b: 0, h: 0 }); await wait(a, (e) => e.a === 'give', '캔 것');
  send(b, { a: 'set', x: X, y: Y, z: Z, b: 0, h: 0 }); await wait(b, (e) => e.a === 'set' && e.b === 0, '친구에게도');
  await sleep(200); assert.ok(!b.ev.some((e) => e.a === 'give'), '같은 블록을 두 명이 얻으면 안 돼요');
  // 너무 멀거나 이상한 블록은 거절하고 돌려줘요
  send(a, { a: 'set', x: 5, y: 5, z: 5, b: 3 }); assert.deepEqual((await wait(a, (e) => e.a === 'give', '환불')).items, [[3, 1]]);
  send(a, { a: 'set', x: X, y: Y, z: Z, b: 45 }); await wait(a, (e) => e.a === 'give', '켜진 별등은 못 놔요');
  // 보관함: 둘이 동시에 꺼내도 하나만
  send(a, { a: 'set', x: X, y: Y, z: Z, b: 15 }); await wait(a, (e) => e.a === 'set' && e.b === 15, '보관함');
  a.ev = []; send(a, { a: 'cput', x: X, y: Y, z: Z, s: [104, 5] }); await wait(a, (e) => e.a === 'chest' && e.c[0][1] === 5, '넣기');
  b.ev = []; a.ev = [];
  send(a, { a: 'ctake', x: X, y: Y, z: Z, k: 0 }); send(b, { a: 'ctake', x: X, y: Y, z: Z, k: 0 }); await sleep(400);
  assert.equal([...a.ev, ...b.ev].filter((e) => e.a === 'give').length, 1, '복사 버그');
  // 길들이기: 야생 동물이 나올 때까지 기다렸다가 먹이를 줘요
  let pet = null;
  for (let k = 0; k < 500 && !pet; k++) {
    await sleep(100); const ms = (a.ev.filter((e) => e.a === 'tick').pop() || { ms: [] }).ms, f = ms.find((m) => ['fox', 'sol', 'deer'].includes(m[1]));
    if (k === 200 && !f) { const q = (a.ev.filter((e) => e.a === 'tick').pop() || { ms: [] }).ms[0]; if (q) send(a, { a: 'say!', t: `소환 폴짝여우 ${q[2] | 0} ${q[3] | 0} ${q[4] | 0}` }); } // 운이 나빠 안 나오면 불러요
    if (f) { send(a, { a: 'mv', dim: 0, p: [f[2], f[3], f[4]], r: [0, 0], h: 0 }); send(a, { a: 'mob', id: f[0], item: { fox: 108, sol: 114, deer: 106 }[f[1]] }); pet = ms.find((m) => m[7]); }
  }
  assert.ok(pet, '길들이기: ' + JSON.stringify((a.ev.filter((e) => e.a === 'tick').pop() || {}).ms)); a.ev = [];
  send(a, { a: 'hit', id: pet[0], h: 131 }); await wait(a, (e) => e.a === 'say' && e.t.includes('친구'), '친구는 못 때려요');
  send(a, { a: 'mob', id: pet[0], item: 0 });
  if (pet[1] === 'deer') { await wait(a, (e) => e.a === 'ride', '타기'); send(a, { a: 'off' }); } else await wait(a, (e) => e.a === 'say' && e.t.includes('기다릴'), '앉히기');
  // 낚시: 물가에서만 돼요
  let wp = null; for (let x = 0; x < 160 && !wp; x++) for (let z = 0; z < 160 && !wp; z++) for (let y = 0; y < 64; y++) if (g.at(x, y, z) === 4) { wp = [x + 0.5, y + 1, z + 0.5]; break; } assert.ok(wp);
  a.ev = []; send(a, { a: 'mv', dim: 0, p: wp, r: [0, 0], h: 144 }); send(a, { a: 'fish' }); await wait(a, (e) => e.a === 'give', '낚시');
  // 별새총: 멀리서도 맞아요
  let shotOk = false;
  for (let k = 0; k < 20 && !shotOk; k++) {
    const t = a.ev.filter((e) => e.a === 'tick').pop(), f = t && t.ms.find((m) => !m[7]); a.ev = [];
    if (f) { send(a, { a: 'mv', dim: 0, p: [f[2] + 12, f[3] + 3, f[4]], r: [0, 0], h: 143 }); send(a, { a: 'hit', id: f[0], h: 143, far: 1 }); }
    await sleep(650); shotOk = a.ev.some((e) => e.a === 'mhit');
  }
  assert.ok(shotOk, '별새총');
  send(a, { a: 'mv', dim: 0, p: [80.5, 31, 80.5], r: [0, 0], h: 0 });
  // 종: 울림골 → 돌아오기
  send(a, { a: 'cput', x: X, y: Y, z: Z, s: [101, 9] });
  const put = async (u, x, y, z, bl) => { send(u, { a: 'set', x, y, z, b: bl }); await wait(u, (e) => e.a === 'set' && e.b === bl, '놓기 ' + bl); };
  const y2 = 31;
  await put(a, 80, y2 + 1, 82, 46);
  send(a, { a: 'use', x: 80, y: y2 + 1, z: 82 }); const i1 = await wait(a, (e) => e.a === 'init', '울림골'); assert.equal(i1.dim, 1);
  send(a, { a: 'use', x: 82, y: 25, z: 82 }); assert.equal((await wait(a, (e) => e.a === 'init', '돌아오기')).dim, 0);
  // 별바다: 별등 3개를 켜면 밤고래가 내려와요
  await sleep(300); await put(a, 79, y2 + 1, 82, 47); a.ev = [];
  send(a, { a: 'use', x: 79, y: y2 + 1, z: 82 }); assert.equal((await wait(a, (e) => e.a === 'init', '별바다')).dim, 2);
  for (const i of M.LAMPS) { const x = i & 4095, y = i >> 24, z = i >> 12 & 4095; send(a, { a: 'mv', dim: 2, p: [x + 1.5, 31, z + 0.5], r: [0, 0], h: 139 }); send(a, { a: 'use', x, y, z }); }
  await wait(a, (e) => e.a === 'say' && e.t.includes('내려와요'), '고래');
  let song = null;
  for (let k = 0; k < 120 && !song; k++) {
    await sleep(270); const t = a.ev.filter((e) => e.a === 'tick').pop(), w = t && t.ms.find((m) => m[1] === 'whale');
    if (w) { send(a, { a: 'mv', dim: 2, p: [w[2], w[3] - 2, w[4]], r: [0, 0], h: 139 }); send(a, { a: 'hit', id: w[0], h: 139 }); }
    song = a.ev.find((e) => e.a === 'give' && e.items.some((i) => i[0] === 113)); a.ev = a.ev.slice(-12);
  }
  assert.ok(song, '밤고래를 물리치면 선물을 받아요');
  // 가방 저장 (이상한 값은 걸러요)
  send(a, { a: 'save', dim: 2, d: { inv: [[3, 9999], [999, 1], [120, 5, 10, 13], [141, 1, 0, 52], [123, 1, 9, 13]], hp: 500, en: 7, p: [80, 31, 80], r: [0, 0] } }); await sleep(100);
  // 서버를 껐다 켜도 그대로
  await new Promise((r) => { srv.on('exit', r); srv.kill('SIGTERM'); }); srv = boot(); await sleep(300); await up();
  await connect(a); send(a, { a: 'enter', w: id }); const re = await wait(a, (e) => e.a === 'init', '다시 들어오기');
  assert.equal(re.dim, 2); assert.equal(re.f.whale, 1); assert.deepEqual(re.d.inv.slice(0, 5), [[3, 64], null, [120, 1, 10, 13], [141, 1, 0, 52], [123, 1, 9]]); assert.equal(re.d.hp, 20);
  send(a, { a: 'void' }); const home = await wait(a, (e) => e.a === 'init', '집'); assert.equal(home.dim, 0);
  assert.ok([...home.ms, ...re.ms].some((m) => m[7]), '친구 동물도 저장돼요');
  const k = home.e.indexOf(M.idx(X, Y, Z)); assert.equal(home.e[k + 1], 15, '블록 저장');
  // ===== 야생 =====
  send(b, { a: 'leave' }); const wid = (await call(b.cookie, '/api/sky/worlds', { name: '우리 야생', mode: 'creative' })).json.id;
  assert.equal((await call(b.cookie, '/api/sky/worlds')).json.list.find((w) => w.id === wid).kind, 'wild');
  await connect(b); send(b, { a: 'enter', w: wid }); let iw = await wait(b, (e) => e.a === 'init', '야생'); assert.equal(iw.kind, 'wild');
  const sp = WILD.space('wild', iw.seed, 0); assert.deepEqual(iw.spawn, sp.spawn); const [sx, sy, sz] = sp.spawn.map(Math.floor); assert.ok(M.B[sp.at(sx, sy - 1, sz)].solid);
  const cmd = async (t) => { b.ev = []; send(b, { a: 'say!', t }); return (await wait(b, (e) => e.a === 'cmdr', t)).t; };
  assert.match(await cmd('날씨 비'), /비/); assert.match(await cmd('날씨 이상함'), /쓰는 법/); assert.match(await cmd('가기 @나 없는곳'), /갈 수 있는 곳/); await sleep(750);
  // 지역·유적마다 순간이동하면 단단한 땅이나 물 위에 서요
  for (const n of [...WILD.BIOME, ...Object.keys(WILD.PLACES).filter((q) => q !== '불꽃요새')]) { b.ev = []; send(b, { a: 'say!', t: '가기 @나 ' + n }); const e = await wait(b, (q) => q.a === 'tp' || q.a === 'cmdr', n); assert.equal(e.a, 'tp', n + ': ' + e.t); const [x, y, z] = e.p.map(Math.floor); assert.ok(!M.B[sp.at(x, y, z)]?.solid && !M.B[sp.at(x, y + 1, z)]?.solid, n + ' 도착한 곳이 막혀 있어요'); await sleep(720); }
  // 마을: 사람들과 돌쇠가 있어요
  await cmd('가기 @나 마을'); await wait(b, (e) => e.a === 'tick' && e.ms.filter((m) => m[1] === 'npc').length >= 4 && e.ms.some((m) => m[1] === 'golem'), '마을 사람');
  // 소환, 터뜨리기, 양동이
  await sleep(750); b.ev = []; send(b, { a: 'say!', t: '가기 @나 초원' }); const pp = (await wait(b, (e) => e.a === 'tp', '초원')).p.map(Math.floor), [px, py, pz] = pp; send(b, { a: 'mv', dim: 0, p: [px + 0.5, py, pz + 0.5], r: [0, 0], h: 0 });
  await cmd(`채우기 ${px - 3} ${py} ${pz - 3} ${px + 4} ${py + 7} ${pz + 4} 빈칸`); // 나무가 있으면 못 놓으니 비워 둬요
  for (const k of ['도깨비', '말캉이', '깜빡이', '풍등이', '물약할매', '울림지기', '늑돌이']) assert.match(await cmd(`소환 ${k} ~ ~3 ~`), /./); await wait(b, (e) => e.a === 'tick' && ['dokk', 'slime', 'blink', 'lant', 'witch', 'ward', 'wolf'].every((k) => e.ms.some((m) => m[1] === k)), '새 생물');
  send(b, { a: 'set', x: px + 2, y: py + 3, z: pz, b: 161 }); await wait(b, (e) => e.a === 'set' && e.b === 161, '펑펑 상자'); send(b, { a: 'use', x: px + 2, y: py + 3, z: pz }); await wait(b, (e) => e.a === 'fuse', '치이익'); await wait(b, (e) => e.a === 'boom', '펑');
  send(b, { a: 'tool', id: 171, x: px, y: py + 4, z: pz }); await wait(b, (e) => e.a === 'set' && e.b === 4, '물 붓기'); send(b, { a: 'tool', id: 170, x: px, y: py + 4, z: pz }); await wait(b, (e) => e.a === 'set' && e.b === 0, '물 뜨기');
  // 히드라
  send(b, { a: 'set', x: px, y: py + 4, z: pz + 2, b: 165 }); await wait(b, (e) => e.a === 'set' && e.b === 165, '제단'); send(b, { a: 'use', x: px, y: py + 4, z: pz + 2 }); await wait(b, (e) => e.a === 'tick' && e.bs && e.bs[2] === 'hydra', '히드라');
  let win = null; for (let k = 0; k < 160 && !win; k++) { await sleep(260); const t = b.ev.filter((e) => e.a === 'tick').pop(), h = t && t.ms.find((m) => m[1] === 'hydra'); if (h) { send(b, { a: 'mv', dim: 0, p: [h[2], h[3], h[4]], r: [0, 0], h: 139 }); send(b, { a: 'hit', id: h[0], h: 139 }); } win = b.ev.find((e) => e.a === 'give' && e.items.some((i) => i[0] === 175)); if (!win) b.ev = b.ev.slice(-10); } assert.ok(win, '히드라의 심장');
  // 불꽃골과 별끝, 어둠용
  b.ev = []; send(b, { a: 'say!', t: '가기 @나 불꽃골' }); assert.equal((await wait(b, (e) => e.a === 'init', '불꽃골')).dim, 1); await sleep(750); b.ev = []; send(b, { a: 'say!', t: '가기 @나 불꽃요새' }); await wait(b, (e) => e.a === 'tp', '불꽃요새');
  send(b, { a: 'say!', t: '가기 @나 별끝' }); assert.equal((await wait(b, (e) => e.a === 'init', '별끝')).dim, 2); await wait(b, (e) => e.a === 'tick' && e.bs && e.bs[2] === 'dragon' && e.ms.filter((m) => m[1] === 'crys').length === 6, '어둠용');
  let slain = null; for (let k = 0; k < 260 && !slain; k++) { await sleep(260); const t = b.ev.filter((e) => e.a === 'tick').pop(), o = t && (t.ms.find((m) => m[1] === 'crys') || t.ms.find((m) => m[1] === 'dragon')); if (o) { send(b, { a: 'mv', dim: 2, p: [o[2], o[3], o[4]], r: [0, 0], h: 139 }); send(b, { a: 'hit', id: o[0], h: 139 }); } slain = b.ev.find((e) => e.a === 'flags' && e.slain); if (!slain) b.ev = b.ev.slice(-10); } assert.ok(slain, '어둠용을 물리치면 끝나요');
  send(b, { a: 'mv', dim: 2, p: [80, 32, 80], r: [0, 0], h: 0 }); await sleep(100); send(b, { a: 'gate' }); assert.equal((await wait(b, (e) => e.a === 'init', '돌아오기')).dim, 0);
  send(b, { a: 'leave' }); await sleep(200); assert.equal((await call(b.cookie, '/api/sky/remove', { id: wid })).status, 200);
  // 탈퇴하면 세계도 지워져요
  assert.equal((await call(a.cookie, '/api/me/delete', { password: 'password123' })).status, 200);
  assert.equal((await call(b.cookie, '/api/sky/worlds')).json.list.length, 0);
  console.log('디톡 하늘섬 테스트 통과'); srv.kill('SIGKILL'); process.exit(0);
})().catch((e) => { console.error(e); srv.kill('SIGKILL'); process.exit(1); });
