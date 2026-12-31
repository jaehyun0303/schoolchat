// 디톡 야구 규칙과 물리 검사
const assert = require('assert'), S = require('../public/bbsim.js');
const far = (ev, la) => S.flight({ ev, la, sp: 0, spin: 1 }).dist;
assert(far(45, 28) > 108 && far(45, 28) < 132, '세게 맞은 공은 담장 근처까지 가요'); assert(far(30, 28) < far(38, 28) && far(38, 28) < far(45, 28), '세게 맞을수록 멀리 가요');
assert(S.flight({ ev: 48, la: 29, sp: 0, spin: 1.1 }).over === 1, '아주 잘 맞으면 홈런'); assert(S.flight({ ev: 40, la: 25, sp: 60, spin: 1 }).foul && !S.flight({ ev: 40, la: 25, sp: 30, spin: 1 }).foul, '45도를 넘으면 파울');
for (const k of S.PK) { const p = S.pitch(k, [0.1, 0.8], 0, 1, 1.5, S.rng(3)); const a = S.ballAt(p, 0), b = S.ballAt(p, 1); assert(Math.abs(a[0] - S.REL[0]) < 1e-6 && Math.abs(b[0] - 0.1) < 1e-6 && Math.abs(b[1] - 0.8) < 1e-6 && Math.abs(b[2]) < 1e-6, k + ': 겨눈 곳으로 와요'); }
{ const b = S.TEAMS[0].bat[2], p = S.pitch('fast', [0, 0.8], 0, 1, 1.5, S.rng(1)); assert(S.contact(b, p, [0, 0.8], 0, 1, S.rng(2)).q > 0.95); assert(S.contact(b, p, [0.6, 0.8], 0, 1, S.rng(2)).miss && S.contact(b, p, [0, 0.8], 0.4, 1, S.rng(2)).miss, '빗나가거나 늦으면 헛스윙'); const c = S.contact(b, p, [0, 0.72], 0, 1, S.rng(2)), d = S.contact(b, p, [0, 0.88], 0, 1, S.rng(2)); assert(c.la > d.la, '공 아래를 치면 떠요'); }
{ const g = S.game({ teams: [S.TEAMS[0], S.TEAMS[1]], lv: 1 }), r = S.rng(5), ball = { ...S.pitch('fast', [0, 0.8], 0, 1, 1, r), at: [0.6, 0.8] }, strike = { ...ball, at: [0, 0.8] }; for (let k = 0; k < 16; k++) S.resolve(g, ball, null, r); assert.deepStrictEqual([g.score[0], g.on.every(Boolean), g.outs], [1, true, 0], '볼넷 네 번이면 밀어내기'); for (let k = 0; k < 9; k++) S.resolve(g, strike, null, r); assert.deepStrictEqual([g.bot, g.outs, g.on.some(Boolean), g.bi[0]], [1, 0, false, 7], '삼진 셋이면 공수 교대'); }
let hits = 0, runs = 0, kinds = new Set();
for (let i = 0; i < 400; i++) {
  const r = S.rng(i * 7 + 1), g = S.game({ teams: [S.TEAMS[i % 4], S.TEAMS[(i + 1) % 4]], lv: i % 3 }); let n = 0;
  while (!g.over) {
    assert(n++ < 1200, '경기가 끝나야 해요'); const b = [2, 1].find((k) => S.canSteal(g, k)), before = g.on.filter(Boolean).length; if (b && r() < 0.05) { const q = S.steal(g, b, S.pitch('fast', [0, 0.8], 0, 1, 1.3, r), r); if (!q.next) assert.strictEqual(g.on.filter(Boolean).length, before - (q.ok ? 0 : 1)); if (g.over) break; }
    const on0 = g.on.filter(Boolean).length, out0 = g.outs, o = S.auto(g, r), on = g.on.filter(Boolean); assert.strictEqual(new Set(on).size, on.length, '한 사람이 두 베이스에 있을 수 없어요'); assert(g.outs < 3 && g.b < 4 && g.s < 3);
    if (o.play) { kinds.add(o.play.kind); const q = o.play; if (q.kind !== 'foul') assert(q.outs + q.runs + q.on.filter(Boolean).length === on0 + 1 || out0 + q.outs >= 3, q.kind + ': 주자 수가 맞아야 해요'); for (const e of q.ev) assert(isFinite(e.t) && e.t >= 0); assert(isFinite(q.t) && q.t < 20); }
  }
  assert.strictEqual(g.line[0].reduce((a, b) => a + (b || 0), 0), g.score[0]); assert.strictEqual(g.line[1].reduce((a, b) => a + (b || 0), 0), g.score[1]); assert(g.inn <= 5 && (g.over.win >= 0 || g.score[0] === g.score[1])); hits += g.hits[0] + g.hits[1]; runs += g.score[0] + g.score[1];
}
assert(hits / 800 > 1.8 && hits / 800 < 6 && runs / 800 > 0.8 && runs / 800 < 4, '너무 쉽지도 어렵지도 않게'); for (const k of ['h1', 'h2', 'hr', 'ground', 'fly', 'liner', 'dp', 'force', 'foul', 'foulfly']) assert(kinds.has(k), k + ' 장면이 나와야 해요');
for (const t of S.TEAMS) { assert.strictEqual(t.bat.length, 9); assert.deepStrictEqual(t.bat.map((b) => b.pos).sort(), S.POS.slice().sort()); }
console.log('야구: 통과 (한 팀 평균 안타 ' + (hits / 800).toFixed(1) + ', 점수 ' + (runs / 800).toFixed(1) + ')');
