'use strict';
// 🌇 광장 서버 규칙 테스트: 들어오기, 위치, 채팅, 맞기, 안전한 곳, 탈것, 저장
const assert = require('node:assert/strict'), createPlaza = require('../plaza.js');
(async () => {
  let T = 1e6; const out = [], db = new Map(), blocked = new Set();
  const Z = createPlaza({ client: { executeMultiple: async () => {} }, get: async (q, [id]) => db.get(id), run: async (q, [id, data, at]) => { db.set(id, { data, at }); }, sendTo: (id, m) => out.push([id, m]), nickOf: async (id) => '사람' + id, isBlocked: async (a, b) => blocked.has(a + '>' + b), now: () => T });
  const got = (id, a) => out.filter(([i, m]) => i === id && m.a === a).map(([, m]) => m), clr = () => { out.length = 0; }, at = (x, z, k = '', g = 'ar') => [x, 0, z, 0, 0, 0, k, 0, g, []];
  await Z.ws(1, { a: 'in' }); assert.equal(got(1, 'hi')[0].d.m, 500); await Z.ws(2, { a: 'in', look: [5, 5, 99, -1, 3, 1, 1, 1, 1] }); assert.deepEqual(got(2, 'hi')[0].d.look, [5, 5, 0, 0, 3, 1, 1, 1, 1]); assert.equal(got(1, 'in')[0].p.n, '사람2'); assert.equal(got(2, 'hi')[0].l.length, 1);
  // 위치는 남에게만, 이상한 숫자는 막아요
  Z.tick(); clr(); await Z.ws(1, { a: 's', s: [NaN, 1e9, 5, 0, 0, 0, '우주선', 3, 'x', 'x'] }); Z.tick(); assert.equal(got(1, 's').length, 0); assert.deepEqual(got(2, 's')[0].l[0], [1, 0, 4000, 5, 0, 0, 0, '', 3, '', []]);
  // 채팅: 욕은 막고, 차단한 사람에게는 안 가고, 너무 빠르면 막아요
  clr(); await Z.ws(1, { a: 'say', t: ' 안녕   하세요 ' }); assert.equal(got(2, 'say')[0].t, '안녕 하세요'); clr(); await Z.ws(1, { a: 'say', t: '시발' }); assert.equal(got(2, 'say').length, 0); assert.equal(got(1, 'no').length, 1); blocked.add('2>1'); clr(); await Z.ws(1, { a: 'say', t: '들려?' }); assert.equal(got(2, 'say').length, 0); assert.equal(got(1, 'say').length, 1); for (let i = 0; i < 6; i++) await Z.ws(1, { a: 'say', t: 'ㅎ' + i }); assert.ok(got(1, 'no').length);
  // 광장 안과 갓 들어온 사람은 안 다쳐요
  await Z.ws(1, { a: 's', s: at(0, 200) }); await Z.ws(2, { a: 's', s: at(10, 200) }); clr(); T += 1000; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); assert.equal(got(2, 'hp').length, 0); T += 4000; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 999 }); assert.equal(got(2, 'hp')[0].hp, 70); await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); assert.equal(got(2, 'hp').length, 1, '너무 빠른 연사는 안 돼요');
  await Z.ws(2, { a: 's', s: at(-82, 0) }); T += 200; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); assert.equal(got(2, 'hp').length, 1); await Z.ws(2, { a: 's', s: at(10, 200) }); await Z.ws(2, { a: 'peace', on: 1 }); T += 200; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); assert.equal(got(2, 'hp').length, 1); await Z.ws(2, { a: 'peace', on: 0 });
  // 방탄조끼, 쓰러짐, 다시 일어나기
  await Z.ws(2, { a: 'arm' }); clr(); T += 200; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); assert.deepEqual([got(2, 'hp')[0].hp, got(2, 'hp')[0].ar], [58, 82]); for (let i = 0; i < 6; i++) { T += 200; await Z.ws(1, { a: 'hit', to: 2, w: 'ar', d: 30 }); } assert.equal(got(1, 'ko')[0].by, 1); T += 5000; await Z.ws(1, { a: 's', s: at(0, 200) }); await Z.ws(2, { a: 's', s: at(10, 200) }); Z.tick(); assert.equal(got(1, 're')[0].id, 2); assert.equal(Z._.P.get(2).hp, 100);
  // 탈것: 둘이 한 대를 못 타요. 내리면 그 자리에 남아요
  clr(); await Z.ws(1, { a: 'take', k: 'p12', d: ['atlas', 3, 1, 2, 3, 4] }); assert.equal(got(1, 'mine')[0].k, 'p12'); await Z.ws(2, { a: 'take', k: 'p12', d: ['atlas', 3, 1, 2, 3, 4] }); assert.equal(got(2, 'busy').length, 1); await Z.ws(1, { a: 's', s: at(50, 60, 'atlas') }); await Z.ws(1, { a: 'drop' }); assert.deepEqual(got(2, 'cl')[0].d.slice(2, 5), [50, 0, 60]); await Z.ws(2, { a: 'take', k: 'p12', d: ['atlas', 3, 50, 0, 60, 0] }); assert.equal(got(2, 'mine').length, 1); for (let i = 0; i < 60; i++) await Z.ws(1, { a: 'take', k: 'n1', d: ['taxi', 0, 0, 0, 0, 0] }); assert.ok(Z._.cars.size <= 40);
  // 저장: 돈이 갑자기 늘지 않고, 모르는 물건은 버려요
  await Z.ws(1, { a: 'save', now: 1, d: { m: 9e9, g: ['ar', 'ar', '대포'], sh: [3, 3, 99, 1], best: { car: 61.234, x: 5 }, look: [1] } }); let d = JSON.parse(db.get(1).data); assert.ok(d.m <= 500 + 30000 * 30); assert.deepEqual([d.g, d.sh, d.best], [['ar'], [1, 3], { car: 61.23 }]); T += 60e3; await Z.ws(1, { a: 'save', d: { m: d.m + 100, sh: [5] } }); await Z.leave(1); d = JSON.parse(db.get(1).data); assert.deepEqual(d.sh, [1, 3, 5]); assert.equal(got(2, 'out')[0].id, 1);
  T += 1e5; Z.tick(); await new Promise((r) => setTimeout(r, 20)); assert.equal(Z._.P.size, 0);
  // 지도와 운전 규칙
  const F = await import('../public/plaza/map.js'), D = await import('../public/plaza/drive.js'), C = { wb: 2.7, top: 74, acc: 16.5, grip: 1.1, m: 1.2 };
  assert.ok(F.GAMES.length === 12 && F.GAMES.every((g) => F.safe(g.x, g.z)), '게임 문은 모두 광장 안에'); assert.ok(F.SHELLS.length === 24 && F.SHELLS.every((s) => s[1] > F.SEA)); for (const k of ['gear', 'garage', 'police', 'hospital', 'start']) { const s = F.SPOT[k], p = { x: s.x, y: F.ground(s.x, s.z, 5), z: s.z }; assert.equal(F.push(p, 0.34, 1.7), null, k + ' 앞은 비어 있어야 해요'); } for (const [x, z, h, k] of F.PARKED) assert.ok(k && !F.near(x, z).some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1), '세워 둔 차가 벽 속에 있어요 ' + x + ',' + z);
  let o = D.newCar('atlas', C, -12, -470, 0); for (let i = 0; i < 360; i++) D.carStep(o, { gas: 1, st: 0 }, 1 / 60); assert.ok(o.sp > 55 && o.sp < 75 && Math.abs(o.x + 12) < 0.1); o = D.newCar('atlas', C, -16, -290, Math.PI); o.vz = -34; let fly = 0; for (let i = 0; i < 200; i++) { D.carStep(o, { gas: 1, st: 0 }, 1 / 60); fly = Math.max(fly, o.land || 0); } assert.ok(fly > 0.7, '점프대에서 날아야 해요');
  const j = D.newJet(-770, -380, 0); for (let i = 0; i < 700; i++) D.jetStep(j, { aim: j.gnd ? [0, 0.2, 0.98] : [0, 0.3, 0.95], roll: 0, thr: 1, ab: 0 }, 1 / 60); assert.ok(!j.gnd && !j.boom && j.y > 60, '전투기가 떠야 해요');
  // 도시 밖 큰길: 끊기지 않고, 땅에 안 묻히고, 가파르지 않아요. 고속도로 위를 달려도 안 튀어요
  for (const r of F.ROUTES) for (let i = 1; i < r.len; i++) { const p = r.s[i - 1], q = r.s[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]); assert.ok(d < 9 && Math.abs(q[2] - p[2]) / Math.max(d, 1) < (r.mud ? 0.42 : 0.16), r.n + ' ' + i); assert.ok(Math.abs(F.ground(q[0], q[1], q[2] + 0.5) - q[2]) < 0.35, r.n + ' 바닥 ' + i); }
  // 큰길 차선 위에는 아무것도 서 있지 않아요
  for (const r of F.ROUTES) for (let i = 4; i < r.len - 4; i++) { const q = r.s[i]; for (const o of [-r.w * 0.55, 0, r.w * 0.55]) { const x = q[0] - q[4] * o, z = q[1] + q[3] * o; assert.equal(F.push({ x, y: q[2] + 0.3, z }, 0.9, 1.4), null, r.n + ' 길막 ' + i); } }
  for (const s of F.SHOPSPOT) assert.equal(F.push({ x: s.x, y: F.ground(s.x, s.z, 5), z: s.z }, 0.34, 1.7), null, '가게 앞은 비어 있어야 해요'); assert.ok(F.ground(500, 120, 0) < F.SEA && F.ground(500, 120, 30) > 20, '다리 밑으로 배가 지나가요');
  o = D.newCar('atlas', C, 80, 121, Math.PI / 2); o.y = F.ground(80, 121); for (let i = 0; i < 600; i++) D.carStep(o, { gas: 1, st: 0 }, 1 / 60); assert.ok(o.x > 500 && !o.air && o.y > 18, '다리를 건너요');
  console.log('plaza ok');
})().catch((e) => { console.error(e); process.exit(1); });
