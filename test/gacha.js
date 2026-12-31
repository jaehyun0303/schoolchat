'use strict';
// 🔑 카트 센터: 확률표, 뽑기, 천장, 누적 보상, 키 합성, 미션, 출석, 바꾸기, 관리자 주기, 기간 끝
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), { createClient } = require('@libsql/client'), K = require('../public/kartmap.js'), G = require('../public/kart-gacha.js');
(async () => {
  // 표
  assert.equal(G.BOSS.length, 20); for (const L of [G.BOSS, G.NORMAL]) assert.equal(L.reduce((s, x) => s + x.w, 0), 10000, '확률 합은 100%');
  for (const x of [...G.BOSS, ...G.MILE]) if (x.id) assert.ok(x.t === 'kart' ? K.KARTS.some((k) => k.id === x.id) : K.shopItem(x.id), x.id);
  for (const r of ['R', 'E', 'L']) assert.ok(G.pool(r).length >= 5); assert.ok(!['R', 'E', 'L'].some((r) => G.pool(r).some((k) => k.id === 'dragon')), '대장 카트는 일반 뽑기에 없어요');
  for (const c of ['speed', 'item', 'hybrid']) assert.ok(K.KARTS.filter((k) => k.cls === c).length >= 7, c);
  for (const k of K.KARTS) { assert.ok(K.CLS[k.cls], k.id); assert.ok(fs.existsSync(path.join(__dirname, '../public/kart/shot', k.id + '.webp')), k.id + ' 그림'); if (k.cls !== 'speed') assert.ok(!k.g || K.abilText(k.id).length, k.id + ' 능력'); if (k.g) assert.ok(!k.price, '뽑기 카트는 안 팔아요'); }

  const client = createClient({ url: ':memory:' }), all = async (s, a = []) => (await client.execute({ sql: s, args: a })).rows, get = async (s, a) => (await all(s, a))[0], run = async (s, a = []) => { const r = await client.execute({ sql: s, args: a }); return { changes: r.rowsAffected }; };
  await client.executeMultiple("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, nickname TEXT); INSERT INTO users VALUES (1,'a','가'),(2,'b','나'),(3,'leegen','운영'),(4,'d','라');");
  const shop = require('../kartshop.js')({ client, get, run, all }); await shop.init(); await shop.init();
  const R = {}, app = { get: (p, a, f) => { R['GET ' + p] = f; }, post: (p, a, f) => { R[p] = f; } }; shop.routes(app, null, (f) => f, (res, m, c) => res.json({ error: m, code: c || 400 }));
  const call = (uid, p, body) => new Promise((ok, no) => { R[p] ? R[p]({ user: { id: uid }, body: body || {}, params: {}, query: {} }, { json: ok }).catch(no) : no(new Error(p)); }), P = '/api/kart/';
  const set = (uid, o) => run(`UPDATE kart_bank SET ${Object.keys(o).map((k) => k + ' = ?').join()} WHERE user_id = ?`, [...Object.values(o), uid]);

  // 처음: 맛보기 건전지 60, 일반 키 1
  let m = await shop.pub(1); assert.deepEqual([m.bank.bat, m.bank.kn, m.bank.kb], [60, 1, 0]);
  assert.match((await call(1, P + 'draw', { kind: 'boss', n: 1 })).error, /키가 모자라요/); let r = await call(1, P + 'draw', { kind: 'normal', n: 1 }); assert.equal(r.list.length, 1); assert.match((await call(1, P + 'draw', { kind: 'normal', n: 10 })).error, /모자라요/);
  // 합성
  await set(1, { bat: 1000, kn: 3, kb: 0 }); r = await call(1, P + 'craft', { kind: 'kb', n: 2 }); assert.deepEqual([r.me.bank.bat, r.me.bank.kn, r.me.bank.kb], [1000 - 40 - 40, 0, 2], '모자란 일반 키는 건전지로');
  assert.match((await call(1, P + 'craft', { kind: 'kn', n: 99 })).error, /모자라요/); assert.equal((await call(1, P + 'craft', { kind: 'kn', n: -5 })).me.bank.kn, 1);
  // 동시에 여러 번 눌러도 키만큼만
  await set(1, { kn: 3, kb: 0 }); const many = await Promise.all(Array.from({ length: 8 }, () => call(1, P + 'draw', { kind: 'normal', n: 1 }))); assert.ok(many.filter((x) => !x.error).length >= 3); const back = many.flatMap((x) => x.list || []).filter((x) => x.t === 'kn').length * 2; assert.ok(many.filter((x) => !x.error).length <= 3 + back);
  // 대장 센터: 60번에 유성우, 100번에 적룡
  await set(1, { kb: 200 }); const miles = []; for (let i = 0; i < 10; i++) { r = await call(1, P + 'draw', { kind: 'boss', n: 10 }); assert.equal(r.list.length, 10); for (const o of r.list) { const s = G.BOSS[o.slot]; assert.ok(s.t === o.t && s.id === o.id && s.n === o.n); } miles.push(...r.miles); }
  assert.deepEqual(miles.map((x) => x.at), [30, 60, 100]); assert.equal(r.me.bank.total, 100); assert.ok(r.me.owned.includes('dragon') && r.me.owned.includes('meteor')); assert.ok(r.news.some((n) => n.kart === 'dragon' || n.kart === 'meteor'));
  // 일반 뽑기 천장
  await set(2, {}).catch(() => {}); await shop.pub(2); await set(2, { kn: 2000 }); let e = 0, l = 0, dup = 0; for (let i = 0; i < 60; i++) { r = await call(2, P + 'draw', { kind: 'normal', n: 10 }); for (const o of r.list) { e++; l++; if (o.t === 'kart' && o.r === 'L') { l = 0; e = 0; } else if (o.t === 'kart' && o.r === 'E') e = 0; if (o.dup) dup++; assert.ok(e < 30 && l < 100, `천장 ${e} ${l}`); assert.ok(o.id !== 'dragon'); } }
  assert.ok(dup > 0); assert.equal(new Set(r.me.owned).size, r.me.owned.length);
  // 출석·바꾸기
  r = await call(2, P + 'attend'); assert.equal(r.got, 30); assert.match((await call(2, P + 'attend')).error, /이미/); await run('UPDATE kart_profile SET coins = 1200 WHERE user_id = 2'); assert.equal((await call(2, P + 'exchange')).got, 40); assert.equal((await call(2, P + 'exchange')).me.coins, 200); assert.match((await call(2, P + 'exchange')).error, /코인/);
  // 레이스를 하면 건전지와 미션
  await shop.pub(4); await run('UPDATE kart_profile SET place = 5 WHERE user_id = 4'); const race = (rank, ranked, mode) => shop.reward(Array.from({ length: 6 }, (_, i) => (i + 1 === rank ? { uid: 4, rank, time: 90000 } : { uid: -1 - i, rank: i + 1, time: 90000, bot: 1000 })), ranked, mode);
  const b0 = (await shop.pub(4)).bank.bat; let w = (await race(1, true, 'speed'))[4]; assert.ok(w.bat >= G.RACE(6, 1, true, true, false) + G.FIRST); assert.equal((await shop.pub(4)).bank.bat, b0 + w.bat); assert.match((await call(1, P + 'mission')).error, /없어요/);
  await race(3, false, 'item'); await race(6, false, 'item'); m = await shop.pub(4); assert.ok(m.bank.day.every((x, i) => x.v >= G.DAILY[i].n), JSON.stringify(m.bank.day)); r = await call(4, P + 'mission'); assert.equal(r.got, G.DAILY.reduce((s, x) => s + x.bat, 0) + G.ALL); assert.equal(r.me.bank.all, 2); assert.match((await call(4, P + 'mission')).error, /없어요/);
  // 운영자: 키가 안 줄고, 소식에 안 나오고, 카트를 줄 수 있어요
  r = await call(3, P + 'draw', { kind: 'boss', n: 10 }); assert.equal(r.list.length, 10); assert.equal(r.me.bank.kb, 999); for (let i = 0; i < 12; i++) r = await call(3, P + 'draw', { kind: 'boss', n: 10 }); assert.ok(r.news.every((n) => n.nick !== '운영'));
  assert.equal((await call(1, P + 'grant', { user: 4, kart: 'dragon' })).code, 403); assert.ok(!(await shop.pub(4)).owned.includes('dragon'));
  // 기간이 끝나면: 못 뽑고, 대장 키도 못 만들고, 운영자만 줄 수 있어요. 가진 건 그대로
  const now = Date.now; Date.now = () => G.SEASON.end + 5000; await set(1, { kb: 5, bat: 500 }); assert.match((await call(1, P + 'draw', { kind: 'boss', n: 1 })).error, /끝났어요/); assert.match((await call(1, P + 'craft', { kind: 'kb', n: 1 })).error, /만들 수 없어요/); assert.ok(!(await shop.pub(1)).bank.open); assert.ok((await shop.pub(1)).owned.includes('dragon'));
  await call(3, P + 'grant', { user: 4, kart: 'dragon' }); assert.ok((await shop.pub(4)).owned.includes('dragon')); await call(3, P + 'grant', { user: 4, kart: 'dragon', take: true }); assert.ok(!(await shop.pub(4)).owned.includes('dragon')); Date.now = now;
  assert.match((await call(4, P + 'buy', { kart: 'dragon' })).error, /살 수 없는/); assert.match((await call(4, P + 'equip', { kart: 'dragon' })).error, /가지고 있지 않은/);
  // 배치전 기준: 다 이기면 골드, 다 지면 몇 판을 해도 브론즈. 예전 기록도 고쳐요
  const rk = async (id, ranks) => { await run('INSERT INTO users VALUES (?,?,?)', [id, 'r' + id, 'r']); let o; for (const k of ranks) o = (await shop.reward(Array.from({ length: 6 }, (_, i) => (i + 1 === k ? { uid: id, rank: k, time: 9e4 } : { uid: -1 - i, rank: i + 1, time: 9e4, bot: 1000 + (i - 2) * 50 })), true, 'item'))[id]; return o.tier; };
  assert.equal(await rk(21, [1, 1, 1, 1, 1]), '골드'); assert.equal(await rk(22, [1, 1, 6, 1, 1]), '골드'); assert.equal(await rk(23, [1, 6, 1, 6, 1]), '실버'); assert.equal(await rk(24, [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]), '브론즈');
  await run("DELETE FROM kart_meta"); await run('UPDATE kart_profile SET rp = 1249 WHERE user_id = 21'); await run('UPDATE kart_profile SET rp = 1350, best_rp = 1350 WHERE user_id = 24'); await shop.init(); assert.equal((await shop.pub(21)).tier, '골드'); assert.equal((await shop.pub(24)).tier, '브론즈');
  assert.equal((await call(1, P + 'rank', { user: 21, tier: 'bronze' })).code, 403); await call(3, P + 'rank', { user: 21, tier: 'bronze' }); await shop.init(); assert.equal((await shop.pub(21)).tier, '브론즈', '고친 랭크는 서버가 다시 켜져도 그대로');
  // 특별 능력
  for (const k of K.KARTS) { const a = K.abilOf(k.id); if (a.slots) assert.equal(K.slotsOf(k.id), a.slots); for (const [x, y] of a.conv || []) { assert.ok(K.ITEMS[x] && K.ITEMS[y]); assert.equal(K.conv(k.id, x, () => 0), y); } }
  console.log('카트 센터 테스트 통과'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
