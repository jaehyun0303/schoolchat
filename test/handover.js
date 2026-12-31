'use strict';
// 🔧 서버 바꾸기: 미리 알리고, 하던 판이 끝나면 넘겨주고, 지금 서버가 없으면 기다리지 않아요
const assert = require('node:assert/strict'), { createClient } = require('@libsql/client'), make = require('../handover.js');
(async () => {
  const c = createClient({ url: ':memory:' }), run = (s, a = []) => c.execute({ sql: s, args: a }), get = async (s, a = []) => (await run(s, a)).rows[0], U = 20, sleep = (n) => new Promise((r) => setTimeout(r, n)), on = [];
  const mk = (sent, online = () => 1) => make({ get, run, broadcast: (m) => sent.push(m), online, unit: U }), took = async (h) => { const t = Date.now(); return [await h.ask(), (Date.now() - t) / U]; };
  const A = mk(on); let [w, s] = await took(A); assert.equal(w, 'alone'); assert.ok(s < 25, '처음 켤 때는 금방 열어요'); let ta = A.watch();
  // 게임이 없으면 45초쯤, 새 판은 못 열어요
  const B = mk([]), pb = took(B); await sleep(8 * U); assert.ok(on.length === 1 && on[0].type === 'maint' && on[0].ms > 20 * U); assert.ok(A.note({ type: 'pop', a: 'q' })); assert.ok(A.note({ type: 'tac', a: 'go' })); assert.equal(A.note({ type: 'pop', a: 'in' }), ''); assert.equal(A.note({ type: 'send' }), ''); assert.ok(A.now().ms > 0);
  [w, s] = await pb; assert.equal(w, 'ok'); assert.ok(s > 15 && s < 80, '기다린 시간 ' + s); clearInterval(ta); const sentB = []; const B2 = B; void B2;
  // 게임 중이면 오래 기다리다가, 판이 끝나면 곧 넘겨줘요
  const C = mk(sentB); await run('UPDATE handover SET boot = ?', [C.boot]); ta = C.watch(); C.note({ type: 'pop', a: 'in' }); const iv = setInterval(() => C.note({ type: 'pop', a: 'in' }), 2 * U), D = mk([]), pd = took(D); await sleep(70 * U); assert.equal(sentB.length, 1); assert.ok(sentB[0].ms > 150 * U, '하던 판을 기다려요'); clearInterval(iv); [w, s] = await pd; assert.equal(w, 'ok'); assert.ok(s < 150, '판이 끝나면 빨리 ' + s); assert.ok(sentB.length >= 2); clearInterval(ta);
  // 지금 서버가 먼저 꺼지면 오래 기다리지 않아요
  const E = mk([]); await run('UPDATE handover SET boot = ?', [E.boot]); ta = E.watch(); const F = mk([]), pf = took(F); await sleep(8 * U); clearInterval(ta); [w, s] = await pf; assert.equal(w, 'gone'); assert.ok(s < 40);
  // 꺼지면서 남긴 말이 있으면 곧바로
  { const X = mk([]); await run('UPDATE handover SET boot = ?', [X.boot]); const Y = mk([]), py = took(Y); await sleep(3 * U); await X.bye(); [w, s] = await py; assert.equal(w, 'ok'); assert.ok(s < 7, '꺼지며 알리기 ' + s); }
  // 아무도 없으면 바로
  const G = mk([], () => 0); await run('UPDATE handover SET boot = ?', [G.boot]); ta = G.watch(); [w, s] = await took(mk([])); assert.equal(w, 'ok'); assert.ok(s < 15); clearInterval(ta);
  console.log('서버 바꾸기 테스트 통과'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
