'use strict';
// 💥 디톡 팡팡 서버 테스트: 규칙, 상자, 트로피 길, 짝 찾기, 방, 경기, 다시 들어오기
const { spawn } = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict'), WebSocket = require('ws');
const P = require('../public/popmap.js'), { Match } = require('../popsim.js');
const mk = (mode, fs2 = []) => { const M = P.MODES[mode], ps = []; for (let k = 0; k < M.n; k++) ps.push({ uid: k + 1, nick: 'u' + k, f: fs2[k] || 'pencil', lv: 1, team: Math.floor(k / M.team) }); const m = new Match(mode, 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map((c) => (c === 'B' ? c : '.'))); m.boxes.clear(); return m; };
const go = (m, s) => { const ev = []; for (let k = 0; k < s * 20; k++) { m.step(); ev.push(...m.ev); } return ev; };
// 모든 팡이의 공격과 필살기가 실제로 뭔가를 해요
for (const f of P.F) for (const sup of [false, true]) {
  const m = mk('star', [f.id]), [a, b, , e] = m.u; m.u.forEach((u, k) => { if (![0, 1, 3].includes(k)) { u.x = 1; u.y = 1 + k; } }); go(m, 1.6);
  a.x = 10.5; a.y = 18; b.x = 10.5; b.y = 16.8; b.hp = 1000; e.x = 10.5; e.y = 16; a.hp = 1500; a.sup = 1; e.hp = e.max = 9000; e.fx = {}; if (!sup) b.x = f.atk.heal ? 10.5 : 3;
  assert.ok(m.fire(a, 0, -2, sup, false), f.id); const ev = go(m, 2.2);
  const did = ev.some((q) => (q[0] === 'h' && q[3] === 0) || q[0] === 'H') || a.fx.hide > 0; assert.ok(did, `${f.name} ${sup ? '필살기' : '공격'}`);
}
{ // 레제: 크게 터지고 10초 동안 변신
  const m = mk('star', ['bang']), [a, , , e] = m.u; m.u.forEach((u, k) => { if (k !== 0 && k !== 3) { u.x = 1; u.y = 1 + k; } }); a.x = e.x = 10.5; a.y = 18; e.y = 15; e.hp = e.max = 50000; go(m, 0.2);
  assert.ok(!m.fire(a, 0, -1, true, false), '안 차면 못 써요'); a.sup = 1; assert.ok(m.fire(a, 0, -1, true, false)); const Q = P.BY.bang.sup; assert.equal(e.hp, 50000 - Q.dmg); e.y = 13; e.kx = e.ky = 0;
  go(m, 0.4); assert.ok(m.fire(a, 0, -5, false, false)); go(m, 1); assert.equal(e.hp, 50000 - Q.dmg - Q.atk.dmg, '멀리 던지는 폭탄'); assert.equal(a.sup, 0); go(m, 8); assert.ok(m.view(a).u[0][6] & 512); go(m, 1); assert.ok(!(m.view(a).u[0][6] & 512), '10초 뒤엔 원래대로'); assert.equal(m.atkOf(a).k, 'arc');
}
{ // 레제 가젯: 고리에 맞으면 1.5초 묶이고, 태풍은 5초 동안 끌어당겨요
  const mk3 = (g) => { const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? k === 4 ? 'quill' : 'pencil' : 'bang', lv: 9, team: k / 3 | 0, kit: k ? undefined : { g, s: 0, r: [], h: 0 } }); const m = new Match('star', 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); m.u.forEach((u, k) => { u.x = 1; u.y = 1 + k; }); const a = m.u[0], e = m.u[3]; a.x = e.x = 10.5; a.y = 20; e.y = 16; e.hp = e.max = 50000; return [m, a, e]; };
  let [m, a, e] = mk3(0); assert.ok(m.act(() => m.gadget(a, 0, -1))); let ev = go(m, 0.5); assert.ok(ev.some((q) => q[0] === 'p' && q[10] === 2), '고리가 날아가요'); assert.equal(e.hp, 49750, '만렙 250'); assert.ok(e.fx.root > m.t && m.view(a).u.find((q) => q[0] === 3)[6] & 2097152);
  e.dx = 1; const x0 = e.x; go(m, 0.5); assert.equal(e.x, x0, '못 움직여요'); assert.equal(m.view(e).me[4], 0); assert.ok(m.fire(e, 0, 3, false), '공격은 할 수 있어요'); go(m, 1.2); assert.ok(e.x > x0 + 0.2, '풀리면 움직여요');
  [m, a, e] = mk3(0); m.g[18][10] = '#'; m.gadget(a, 0, -1); go(m, 0.8); assert.equal(e.hp, 50000, '벽에 막혀요'); [m, a, e] = mk3(0); m.gadget(a, 0, 0); go(m, 0.5); assert.equal(e.hp, 49750, '저절로 조준');
  [m, a, e] = mk3(1); e.x = 12.3; assert.ok(m.act(() => m.gadget(a, 0, -4))); ev = go(m, 0.1); const z = ev.find((q) => q[0] === 'ty'); assert.deepEqual(z.slice(2), [10.5, 16, 2.4, 5]); go(m, 2); assert.ok(e.x < 11.2, '빨려 들어요 ' + e.x); assert.ok(e.fx.slow > m.t); go(m, 3.2); assert.equal(m.zones.length, 0, '5초 뒤 사라져요'); const lost = 50000 - e.hp; assert.ok(Math.abs(lost - 170 * 1.4 * 5) < 130, '태풍 피해 ' + lost);
}
{ // 레제 스타파워: 쓰러뜨린 적은 3초 뒤에 터지고(300), 두 번째는 필살기가 넓고 길어져요. 변신하면 천천히 채워요
  const mk4 = (s) => { const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? 'pencil' : 'bang', lv: 9, team: k / 3 | 0, kit: k ? undefined : { g: 0, s, r: [], h: 0 } }); const m = new Match('star', 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); const a = m.u[0], e = m.u[3]; a.x = e.x = 10.5; a.y = 20; e.y = 15; e.hp = e.max = 50000; return [m, a, e]; };
  let [m, a, e] = mk4(0); m.hurt(a, 99999, e); assert.ok(a.dead); go(m, 2.8); assert.ok(m.view(e).u.find((q) => q[0] === 3)[6] & 4194304, '표식'); assert.equal(e.hp, 50000); const ev = go(m, 0.4); assert.ok(ev.some((q) => q[0] === 'vb')); assert.equal(e.hp, 49700, '만렙 300'); go(m, 1); assert.equal(e.hp, 49700, '한 번만');
  [m, a, e] = mk4(0); m.hurt(a, 99999, e); go(m, 1); m.kill(e, null); go(m, 3.4); assert.equal(e.hp, e.max, '먼저 쓰러지면 표식도 사라져요'); [m, a, e] = mk4(1); m.hurt(a, 99999, e); go(m, 3.5); assert.equal(e.hp, 50000);
  [m, a, e] = mk4(1); e.y = 15; a.sup = 1; m.fire(a, 0, -1, true); assert.ok(e.hp < 50000, '5칸까지 닿아요'); a.ammo = 0; go(m, 1.9); assert.ok(Math.abs(a.ammo - 1) < 0.05, '변신 중 한 칸 1.9초 ' + a.ammo); go(m, 10.9); assert.ok(a.fx.morph > m.t); go(m, 0.4); assert.ok(!(a.fx.morph > m.t), '13초'); a.ammo = 0; go(m, 1.05); assert.ok(Math.abs(a.ammo - 1) < 0.06);
  assert.equal(P.BY.bang.spd, 3.75); assert.equal(P.BY.pencil.spd, 2.94); assert.ok(P.F.every((f) => f.id === 'bang' || f.spd < 3.75));
}
{ // 이벤트 '악마와 신': 확률, 퀘스트 보상, 기간, 250번 고르기
  const E = require('../public/popevent.js'), T = E.at(E.START + 1e6), np = () => ({ coins: 0, f: { pencil: { lv: 1, pp: 0, tr: 0 } } }), D = 864e5, sum = (l) => l.reduce((a, x) => a + x.b, 0);
  assert.ok(Math.abs(E.RATE.reduce((a, b) => a + b) - 100) < 1e-9); assert.ok(Math.abs(E.LEG.bang + E.LEG.shibuki - 0.45) < 1e-9 && E.RATE[5] === 0.45); assert.equal(E.at(E.START - 1), null); assert.equal(E.at(E.START + 14 * D), null); assert.equal(E.at(E.START + 14 * D - 1).d, 13);
  for (let d = 0; d < 14; d++) { const l = E.daily(d); assert.equal(l.length, 4); assert.equal(sum(l), 70); assert.equal(l[3].k, 'dq'); } for (const w of [0, 1]) { assert.equal(E.weekly(w).length, 4); assert.equal(sum(E.weekly(w)), 1000); } assert.ok(E.ones.every((x) => x.b === 50)); assert.equal(new Set(E.ones.map((x) => x.id)).size, E.ones.length); assert.ok(E.ones.length > 14 * 4);
  let p = np(); E.sync(p, T); const seq = (...v) => () => (v.length > 1 ? v.shift() : v[0]); assert.deepEqual(E.pull(p, 1, seq(0.001))[0], { r: 5, f: 'bang', nw: 1 }); assert.equal(E.pull(p, 1, seq(0.004))[0].f, 'shibuki'); assert.equal(E.pull(p, 1, seq(0.0046, 0))[0].r, 4); assert.equal(E.pull(p, 1, seq(0.9999, 0))[0].r, 0); assert.ok(!E.pull(p, 10, Math.random).some((g) => !P.BY[g.f] || (P.BY[g.f].rar === 5 && !E.PICKS.includes(g.f)))); assert.equal(p.ev.n, 14); const g2 = E.give(p, 'bang'); assert.equal(g2.pp, 200); p.f.bang.lv = 9; const g3 = E.give(p, 'bang'); assert.deepEqual([g3.pp, g3.c], [0, 400]);
  p.ev.n = 249; assert.ok(!E.canPick(p.ev)); p.ev.n = 250; assert.ok(E.canPick(p.ev)); p.ev.k = 1; assert.ok(!E.canPick(p.ev)); p.ev.n = 500; assert.ok(E.canPick(p.ev));
  p = np(); const T1 = E.at(E.START + D + 1), g = (o = {}) => E.count(p, T1, { mode: 'gem', win: true, kills: 12, deaths: 1, dealt: 60000, sup: 6, gad: 0, best: true, rank: 0, f: 'pencil', party: false, score: [10, 0], safe: 0, ...o }); assert.equal(g().b, 0); assert.equal(g({ mode: 'star', f: 'popcorn' }).b, 20); assert.equal(g({ mode: 'ball' }).b, 50, '남은 셋'); assert.equal(p.ev.d.done.length, 4); assert.equal(p.ev.w.s.da, 1); assert.equal(g().b, 0); assert.equal(g().b, 50, '5연승'); assert.equal(g().b, 0, '한 번만 받아요'); assert.equal(p.ev.b, 120); g({ win: false }); assert.equal(p.ev.run, 0); assert.equal(E.val(p.ev.s, 'str'), 6);
  const b = p.ev.b; E.sync(p, E.at(E.START + 2 * D + 1)); assert.deepEqual(p.ev.d.done, []); assert.equal(p.ev.w.s.win, 6); assert.equal(p.ev.b, b); E.sync(p, E.at(E.START + 7 * D)); assert.deepEqual(p.ev.w.s, {}); assert.equal(p.ev.s.win, 6, '도전은 안 지워져요'); assert.equal(E.count(p, null, {}), null);
}
{ // 시작 자리: 어떤 모드, 어떤 맵에서도 벽에 끼지 않아요
  for (const md of Object.keys(P.MODES)) for (let k = 1; k <= 12; k++) { const M = P.MODES[md], m = new Match(md, k, Array.from({ length: M.n }, (_, i) => ({ uid: i + 1, nick: 'u', f: 'pencil', lv: 1, team: Math.floor(i / M.team) }))); const ok = (t) => { for (const u of m.u) assert.ok(P.free(m.g, u.x, u.y), `${t} ${md} 맵 ${k}`); }; ok('시작'); if (md === 'ball') { for (const u of m.u) { u.x = m.spawns[u.team][0] + (u.slot - 1) * 1.6; u.y = m.spawns[u.team][1]; } ok('골 다음'); } }
  const g = ['.....', '.....', '..#..', '.....', '.....'].map((l) => [...l]), o = { x: 2.5, y: 2 }; P.move(g, o, 0, 0); assert.ok(P.free(g, o.x, o.y) && Math.hypot(o.x - 2.5, o.y - 2) < 0.6, '끼면 빠져나와요');
}
{ // 스칼렛 위치(관리자만): 공격 1700 + 도트, 공격을 멈췄다가 되돌리기, 들어올려 내려찍기, 10초마다 보호막
  assert.ok(!P.F.some((f) => f.adm) && P.BY.scarlet.adm); const mk5 = () => { const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? 'pencil' : 'scarlet', lv: 9, team: k / 3 | 0, kit: k ? undefined : { g: 0, s: 0, r: [], h: 0 } }); const m = new Match('star', 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); m.u.forEach((u, k) => { u.x = 1; u.y = 1 + k; }); const a = m.u[0], e = m.u[3]; a.x = e.x = 10.5; a.y = 20; e.y = 15; e.hp = e.max = 50000; return [m, a, e]; };
  let [m, a, e] = mk5(); assert.equal(a.max, 4200); m.fire(a, 0, -5, false); go(m, 0.6); assert.equal(e.hp, 48300); go(m, 2.4); assert.equal(e.hp, 47960, '남은 염력 340');
  [m, a, e] = mk5(); a.sup = 1; assert.ok(m.fire(a, 0, -1, true)); assert.ok(m.view(e).u.find((q) => q[0] === 0)[6] & 8388608); m.fire(e, 0, 5, false); go(m, 1); m.boom(e, { dmg: 500, r: 2, knock: 2, stun: 1 }, a.x, a.y, false); m.hurt(a, 300, null); assert.equal(a.hp, 3900, '안개는 못 막아요'); assert.ok(!(a.fx.stun > m.t) && !a.kx, '기절도 밀림도 없어요'); assert.equal(a.hex.held.length, 4); a.sup = 1; assert.ok(!m.fire(a, 0, -1, true)); const sum = a.hex.held.reduce((q, h) => q + h.n, 0); for (let x = 5; x < 16; x++) m.g[17][x] = '#'; e.hp = 50000; go(m, 5.3); assert.ok(!a.hex); assert.ok(Math.abs(50000 - e.hp - sum) <= 4, '그대로 되돌려요 ' + (50000 - e.hp) + '/' + sum);
  [m, a, e] = mk5(); a.sup = 1; m.fire(a, 0, -1, true); for (let k = 0; k < 60; k++) m.hurt(a, 10, e); assert.equal(a.hex.held.length, 24); assert.equal(a.hex.held.reduce((q, h) => q + h.n, 0), 600, '많아도 힘은 그대로');
  [m, a, e] = mk5(); assert.ok(!m.gadget(a) && !a.gadT, '적이 없으면 안 써져요'); e.y = 18; assert.ok(m.gadget(a)); assert.equal(e.hp, 49500); const ev = go(m, 1.3); assert.ok(e.y < 17.5, '밀려나요'); assert.equal(e.hp, 48600); assert.ok(ev.some((q) => q[0] === 'lf') && ev.some((q) => q[0] === 'sl')); go(m, 9); assert.equal(a.sh, 500); const sv = () => m.view(a).u.find((q) => q[0] === 0)[6] >> 24 & 3; assert.equal(sv(), 3); m.hurt(a, 200, e); assert.equal(sv(), 2, '보호막이 남은 만큼'); a.sh = 500; a.hp = 4200; m.hurt(a, 700, e); assert.equal(sv(), 0); assert.deepEqual([a.hp, a.sh], [4000, 0]); go(m, 10); assert.equal(a.sh, 500);
}
{ // 사람이 쏜 소식이 다음 계산 때 빠짐없이 나가요
  const m = mk('star', ['ruler']), a = m.u[0]; go(m, 0.2); assert.ok(m.act(() => m.fire(a, 0, -3, false, false))); m.step(); assert.ok(m.ev.some((q) => q[0] === 'p' && q[2] === 0) && m.ev.some((q) => q[0] === 's')); m.step(); assert.ok(!m.ev.some((q) => q[0] === 'p'), '한 번만');
}
{ // 시부키: 끝까지 가면 퍼지고, 맞히면 회복, 죽순은 321씩 아프고 벽이 돼요
  const full = { g: 0, s: 0, r: [], h: 1 }, mk2 = (kit) => { const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? 'pencil' : 'shibuki', lv: k ? 1 : 9, team: k / 3 | 0, kit: k ? undefined : { ...full, ...kit } }); const m = new Match('star', 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); m.u.forEach((u, k2) => { u.x = 1; u.y = 1 + k2 * 1.2; }); m.u[0].x = 10.5; m.u[0].y = 20; return m; };
  let m = mk2(), [a, , , e] = m.u; assert.equal(a.max, 5500); m.act(() => m.fire(a, 0, -3, false)); let ev = go(m, 1.5); assert.equal(ev.filter((q) => q[0] === 'p').length, 6, '다섯 조각'); assert.equal(m.shots.size, 0);
  a.hp = 3000; e.x = 10.5; e.y = 17; e.hp = e.max = 50000; m.fire(a, 0, -3, false); go(m, 0.6); assert.equal(e.hp, 48500); assert.equal(a.hp, 3330, '맞히면 회복');
  a.sup = 1; m.fire(a, 0, -3, true); ev = go(m, 0.3); assert.equal(e.hp, 48500 - 321); assert.ok(e.fx.slow > m.t, '궁극기 슬로우'); ev = go(m, 3); const w = m.g.flat().filter((c) => c === '^').length; assert.ok(w >= 5, '죽순 벽 ' + w); assert.ok(P.free(m.g, e.x, e.y) && P.free(m.g, a.x, a.y), '사람은 안 끼어요'); const c = m.g.flatMap((l, y) => l.map((v, x) => [v, x, y])).find((q) => q[0] === '^'); assert.ok(!P.free(m.g, c[1] + 0.5, c[2] + 0.5) && m.wall(c[1] + 0.5, c[2] + 0.5));
  go(m, 1.2); assert.equal(m.g.flat().filter((q) => q === '^').length, 0, '사라져요'); assert.ok(e.fx.mark > m.t); const h0 = e.hp; e.last = m.t; m.hurt(e, 1000, a); assert.equal(h0 - e.hp, 1300, '표식 추가 피해');
  a.hp = 2000; assert.ok(m.gadget(a)); assert.equal(a.hp, 3000); assert.ok(a.ammo < 2.1, '총알 1칸'); assert.ok(!m.gadget(a), '다시 쓰려면 기다려요'); a.gadT = 0; a.ammo = 0.5; assert.ok(!m.gadget(a), '총알이 없으면 못 써요');
  m = mk2({ g: 1, s: 1 }); a = m.u[0]; for (let x = 0; x < m.W; x++) m.g[18][x] = '#'; e = m.u[3]; e.x = 10.5; e.y = 17.6; const hp = e.hp; assert.ok(m.gadget(a, 0, -1)); go(m, 0.5); assert.ok(a.y < 18 && P.free(m.g, a.x, a.y), '벽을 부수며 가요 ' + a.y); assert.equal(m.g[18][10], '.'); assert.equal(m.g[18][3], '#'); assert.equal(hp - e.hp, 518);
  e.x = e.y = 1; go(m, 60); for (let k = 0; k < 300; k++) { const i = [...m.items.values()].find((q) => q.k === 'b'); if (i) { a.x = i.x; a.y = i.y; } else a.bt = 0; m.step(); if (m.over) break; } assert.equal(a.berry, 5, '딸기는 다섯 개까지'); assert.equal(a.max, 6000); assert.equal(Math.round(m.dmgOf(a, a.d.atk)), 2000); assert.equal(Math.round(m.dmgOf(a, a.d.atk.split)), 143); assert.equal(P.statOf(P.BY.shibuki, 1).hp, 3929, '1레벨'); m.over = null; a.fx = {}; a.sup = 1; m.fire(a, 0, -3, true); assert.equal(m.groves.at(-1).a.t, 6); m.hurt(a, 99999, e); assert.equal(a.berry, 0); assert.equal(a.max, 5500, '쓰러지면 다시 모아요');
  // 하이퍼차지
  m = mk2(); a = m.u[0]; assert.ok(!m.hyper(a)); a.hyp = 1; assert.ok(m.hyper(a)); assert.equal(Math.round(m.dmgOf(a, { dmg: 1000 })), 1680); go(m, 1); assert.ok(m.view(a).u[0][6] & 1024); go(m, 6); assert.ok(!(m.view(a).u[0][6] & 1024));
  // 기어
  m = mk2({ r: ['shd', 'pow'] }); a = m.u[0]; m.hurt(a, 1000, null); assert.equal(a.hp, 5400); a.hp = 2000; assert.equal(Math.round(m.dmgOf(a, { dmg: 1000 })), 1610);
}
{ // 플라즈마 프로기: 세 번째 공격은 적들을 이어서 감전, 연못 안에서는 숨고 대쉬해요
  const m = mk('star', ['froggy']), [a, , , e, e2, e3] = m.u, L = P.LINK, A = P.BY.froggy; assert.equal(a.max, 5600); assert.equal(A.rar, 3);
  const calm = () => { for (const o of [e, e2, e3]) { o.hp = o.max = 50000; o.last = m.t + 99; } }; m.u[1].x = 1; m.u[1].y = 1; m.u[2].x = 1; m.u[2].y = 3; a.x = e.x = 10.5; a.y = 20; e.y = 17; e2.x = 13; e2.y = 16; e3.x = 15.5; e3.y = 15; go(m, 0.2); calm();
  const shoot = () => { a.ammo = 3; assert.ok(m.fire(a, 0, -3, false)); return go(m, 0.5); };
  shoot(); shoot(); assert.equal(e.hp, 50000 - A.atk.dmg * 2); assert.equal(e2.hp, 50000); assert.ok(m.view(a).u[0][6] & 524288, '다음이 세 번째');
  const ev = shoot(); assert.equal(ev.filter((q) => q[0] === 'z' && q[5]).length, 2, '세 명이 이어져요'); assert.ok(e.shock && e2.shock && e3.shock); go(m, 3); assert.equal(e.hp, 50000 - A.atk.dmg * 3 - L.dmg * L.ticks); assert.equal(e3.hp, 50000 - L.dmg * L.ticks, '멀리 있는 적도 줄줄이');
  e3.x = 20; calm(); shoot(); shoot(); shoot(); go(m, 3); assert.equal(e3.hp, 50000, '너무 멀면 안 이어져요');
  // 연못
  a.sup = 1; assert.ok(m.fire(a, 0, -0.5, true)); go(m, 0.7); assert.ok(m.inPond(a)); assert.equal(m.atkOf(a).k, 'dash'); assert.ok(!m.view(e).u.some((v) => v[0] === 0), '연못 안에서는 안 보여요'); e.y = 18.3; assert.ok(m.view(e).u.some((v) => v[0] === 0), '바로 앞에서는 보여요');
  e.y = 17.5; m.u[1].x = 10.5; m.u[1].y = 22.5; assert.ok(m.blind(e) && !m.view(e).u.some((v) => v[0] === 1), '연못에 빠진 상대는 멀리 못 봐요'); assert.ok(m.view(e2).u.some((v) => v[0] === 1));
  calm(); e.y = 18; a.ammo = 3; const y0 = a.y; assert.ok(m.fire(a, 0, -1, false)); go(m, 0.4); assert.ok(y0 - a.y > 2, '대쉬'); assert.equal(e.hp, 50000 - A.sup.atk.dmg); assert.equal(a.sup, 0, '연못 대쉬로는 필살기가 안 차요');
  for (let k = 0; k < 2; k++) { a.x = 10.5; a.y = 20; a.combo = 1 + k; a.ammo = 3; go(m, 0.3); m.fire(a, 0, -1, false); go(m, 0.35); } assert.ok(e.shock && e2.shock, '세 번째 대쉬도 감전');
  go(m, 8); assert.ok(!m.ponds.length && !m.blind(e)); assert.equal(m.atkOf(a).k, 'shot');
}
for (const g of [0, 1]) { // 피터퀼: 6발, 필살기 12발은 벽을 부수고, 가젯은 총알 폭발과 벽 통과
  const m = mk('star', ['quill']), [a, , , e] = m.u, Q = P.BY.quill; assert.equal(Q.rar, 1); a.kit = { ...a.kit, g }; m.u.forEach((u, k) => { u.x = 1; u.y = 1 + k * 1.2; }); a.x = e.x = 10.5; a.y = 22; e.y = 17; const calm = () => { e.hp = e.max = 50000; e.last = m.t + 99; }, wall = () => { for (let x = 0; x < m.W; x++) m.g[19][x] = '#'; }; go(m, 0.2);
  if (g) { wall(); calm(); assert.ok(m.fire(a, 0, -5, false)); go(m, 1.5); assert.equal(e.hp, 50000, '벽에 막혀요'); a.ammo = 3; assert.ok(m.gadget(a)); assert.ok(m.view(a).u[0][6] & 1048576); m.fire(a, 0, -5, false); const ev = go(m, 1.5); assert.equal(e.hp, 50000 - Q.atk.dmg * 6, '벽을 통과해요'); assert.equal(ev.filter((q) => q[0] === 'q').length, 12, '들어갈 때와 나올 때'); assert.equal(m.g[19][10], '#'); go(m, 3); calm(); a.ammo = 3; m.fire(a, 0, -5, false); go(m, 1.5); assert.equal(e.hp, 50000, '4초 뒤엔 다시 막혀요'); continue; }
  calm(); m.fire(a, 0, -5, false); go(m, 1.5); assert.equal(e.hp, 50000 - Q.atk.dmg * 6, '6발');
  wall(); calm(); a.sup = 1; m.act(() => m.fire(a, 0, -5, true)); const ev = go(m, 2); assert.equal(ev.filter((q) => q[0] === 'p').length, 12, '12발'); assert.equal(m.g[19][10], '.', '벽을 부숴요'); assert.ok(ev.some((q) => q[0] === 'K')); assert.equal(e.hp, 50000 - Q.sup.dmg * 12);
  calm(); e.y = 20; a.ammo = 2; assert.ok(!m.gadget(a), '총알 3칸이 있어야 해요'); a.ammo = 3; assert.ok(m.gadget(a)); assert.equal(a.ammo, 0); assert.equal(e.hp, 50000); go(m, 0.5); assert.equal(e.hp, 50000 - Q.gad[0].dmg);
}
for (const f of P.F) for (const g of [0, 1]) { // 모든 가젯이 뭔가를 해요
  assert.ok(f.gad[g] && f.stars[g] && f.hyper, f.id); const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? 'pencil' : f.id, lv: 1, team: k / 3 | 0, kit: { g, s: 1, r: [], h: 1 } }); const m = new Match('star', 1, ps), a = m.u[0]; m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); a.x = 10.5; a.y = 20; m.u[3].x = 10.5; m.u[3].y = 18.5; a.hp = 1000; a.ammo = f.gad[g].ammo || 0; assert.ok(m.gadget(a, 0, -1), f.name + ' 가젯' + (g + 1)); go(m, 0.6); a.hyp = 1; m.hyper(a); a.sup = 1; assert.ok(m.fire(a, 0, -2, true), f.name + ' 하이퍼 필살기'); go(m, 6);
}
{ // 시부키 하이퍼차지: 여우폼
  const ps = []; for (let k = 0; k < 6; k++) ps.push({ uid: k + 1, nick: 'u', f: k ? 'pencil' : 'shibuki', lv: k ? 1 : 9, team: k / 3 | 0, kit: k ? undefined : { g: 0, s: 0, r: [], h: 1 } }); const m = new Match('star', 1, ps); m.wait = 0; m.g = m.g.map((l) => l.map(() => '.')); m.boxes.clear(); m.u.forEach((u, k) => { u.x = 1; u.y = 1 + k * 1.2; }); const a = m.u[0]; a.x = 10.5; a.y = 24;
  a.hyp = 1; a.hp = 3000; assert.ok(m.hyper(a)); assert.equal(a.max, 6500); assert.equal(a.hp, 4000); m.step(); assert.ok(a.v > a.s.spd * 1.4, '아주 빨라요');
  const y0 = a.y; assert.ok(m.act(() => m.fire(a, 0, -3, false))); const ev = go(m, 0.3); assert.ok(Math.abs(y0 - a.y - 1.6) < 0.01, '공격한 쪽으로 대쉬 ' + (y0 - a.y)); assert.ok(!a.dash && ev.some((q) => q[0] === 'p') && ev.some((q) => q[0] === 'd')); { const b = m.u[3]; b.hp = b.max = 90000; b.x = 10.5; b.y = a.y - 1.2; const h = b.hp; go(m, 0.5); a.x = 10.5; a.y = 24; b.y = 21; b.fx = {}; const h1 = b.hp; m.fire(a, 0, -3, false); go(m, 0.1); assert.equal(b.hp, h1, '대쉬는 안 아파요'); go(m, 0.7); assert.equal(h1 - b.hp, 1800, '유부초밥 피해'); for (let x = 0; x < m.W; x++) m.g[23][x] = '#'; a.y = 24.6; m.fire(a, 0, -3, false); go(m, 0.3); assert.ok(a.y > 24.3, '벽은 못 지나가요'); for (let x = 0; x < m.W; x++) m.g[23][x] = '.'; b.x = b.y = 1; void h; }
  const w = () => m.g.flat().filter((c) => c === '^').length; a.sup = 1; a.y = 24; assert.ok(m.fire(a, 0, -3, true)); go(m, 0.25); const fast = w(); assert.ok(fast >= 12, '빠른 죽순 ' + fast); assert.ok(m.groves[0].a.w === 5.2 && m.groves[0].a.range === 9.4);
  a.hp = a.max; go(m, 6); assert.equal(a.max, 5500); assert.equal(a.hp, 5500, '끝나면 원래대로'); assert.equal(w(), 0); const y1 = a.y; m.fire(a, 0, -3, false); go(m, 0.3); assert.equal(a.y, y1, '하이퍼가 아니면 대쉬 없음');
  m.act(() => { a.hyp = 1; m.hyper(a); m.hurt(a, 99999, m.u[3]); }); go(m, 3.2); assert.ok(!a.dead); assert.equal(a.max, 5500); assert.ok(a.fx.safe > m.t, '다시 나오면 보호막'); const h = a.hp; m.hurt(a, 500, m.u[3]); assert.equal(a.hp, h);
}
{ // 풀숲
  const m = mk('gem'), [a, , , e] = m.u; m.u.forEach((u, k) => { u.x = 1 + k; u.y = k < 3 ? 30 : 2; }); go(m, 0.1); a.x = 10; a.y = 20; e.x = 10; e.y = 12; m.g[12][10] = '"'; m.t = 50;
  assert.ok(!m.view(a).u.some((v) => v[0] === 3), '풀숲에 숨은 상대는 보내지 않아요'); a.y = 13.5; assert.ok(m.view(a).u.some((v) => v[0] === 3)); a.y = 20; m.fire(e, 0, 5, false); assert.ok(m.view(a).u.some((v) => v[0] === 3), '쏘면 보여요');
  // 구슬 10개를 15초 지키면 승리, 쓰러지면 떨어뜨려요
  a.gems = 10; m.step(); assert.equal(m.hold.team, 0); m.hurt(a, 99999, e); assert.equal(a.gems, 0); assert.ok(m.items.size >= 10); m.step(); assert.equal(m.hold, null);
}
{ const m = mk('ball'); m.ball.x = 10.5; m.ball.y = 3; m.ball.vy = -14; go(m, 1); assert.equal(m.score[0], 1); go(m, 3); assert.equal(m.ball.y, m.H / 2); m.ball.y = 3; m.ball.vy = -14; go(m, 1); assert.equal(m.over.win, 0); }
{ const m = mk('safe'); m.hitSafe(m.safes[1], 1e6, m.u[0]); assert.equal(m.over.win, 0); }
{ const m = mk('duo'); m.hurt(m.u[0], 1e6, m.u[2]); assert.ok(m.u[0].back > 0 && !m.rank.length); m.hurt(m.u[1], 1e6, m.u[2]); assert.deepEqual(m.rank, [0]); for (const k of [2, 3, 4, 5, 6, 7]) m.hurt(m.u[k], 1e6, null); assert.deepEqual(m.over.rank, [4, 3, 2, 1, 0]); }
// 로봇끼리 끝까지
for (const mode in P.MODES) { const M = P.MODES[mode], ps = []; for (let k = 0; k < M.n; k++) ps.push({ uid: 0, nick: 'b', f: P.F[(k * 7 + 3) % 20].id, lv: 5, team: Math.floor(k / M.team) }); const m = new Match(mode, 3, ps); for (let k = 0; k < 8000 && !m.over; k++) m.step(); assert.ok(m.over, mode); if (M.surv) assert.equal(new Set(m.over.rank).size, M.teams); }
// 상자 확률이 화면에 보여 주는 숫자와 같아요
{ let n = [0, 0, 0, 0, 0, 0]; const N = 60000; for (let k = 0; k < N; k++) { const p = { f: {}, coins: 0, dry: 0 }; for (const g of P.roll(p, 's', Math.random)) if (g.k === 'f') n[P.BY[g.f].rar]++; } for (let r = 1; r < 6; r++) assert.ok(Math.abs(n[r] / N - P.ODDS[r]) < 0.004, '등급 ' + r); assert.equal(n[0], 0);
  const p = { f: {}, coins: 0, dry: P.PITY }; assert.ok(P.roll(p, 's', () => 0.99).some((g) => g.k === 'f'), '천장'); }

// 짝 찾기: 트로피가 비슷한 사람끼리, 기다릴수록 넓게
{ const { near } = require('../popgame.js'), T = 1e6, q = [[1, 0], [2, 500], [3, 30], [4, 540], [5, 180]].map(([uid, tr]) => ({ uid, tr, t: T })), ids = (x, dt, max = 6) => near(q, x, T + dt, max).map((y) => y.uid);
  assert.deepEqual(ids(q[0], 0), [1, 3]); assert.deepEqual(ids(q[1], 0), [2, 4]); assert.deepEqual(ids(q[0], 6000), [1, 3, 5], '기다리면 더 넓게'); assert.deepEqual(ids(q[0], 6000, 2), [1, 3], '가까운 사람부터'); }

// 보상: 시계를 빠르게 돌려서 경기를 끝까지 해 봐요
async function rewards() {
  const { createClient } = require('@libsql/client'), client = createClient({ url: 'file:' + path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-popr-')), 'r.db') }), q = async (sql, args = []) => (await client.execute({ sql, args })).rows, ends = [], msgs = [];
  const pop = require('../popgame.js')({ client, get: async (s, a) => (await q(s, a))[0], run: q, all: q, sendTo: (u, o) => { msgs.push({ ...o, to: u }); if (msgs.length > 4000) msgs.splice(0, 2000); if (o.a === 'end') ends.push({ u, ...o }); if (o.a === 'room') code = o.code; }, nickOf: async (u) => 'n' + u, isAdmin: async (u) => u === 3, speed: 30, evStart: Date.now() - 1000 }); let code = '';
  await q('CREATE TABLE users (id INTEGER PRIMARY KEY, nickname TEXT)'); await q("INSERT INTO users VALUES (7, '서울한우'), (8, '서울 한우')");
  await pop.init(); { const p = await pop.load(7); assert.deepEqual(p.f.shibuki, { lv: 1, pp: 0, tr: 0 }, '선물은 팡이만'); assert.equal((await pop.load(8)).f.shibuki, undefined); assert.equal(p.f.bang, undefined); await q("INSERT INTO users VALUES (9, '서울한우')"); await pop.init(); assert.equal((await pop.load(9)).f.shibuki, undefined, '나중에 같은 이름을 만들어도 안 줘요'); assert.deepEqual((await pop.load(7)).f.shibuki, p.f.shibuki); }
  { await pop.ws(3, { a: 'mk', mode: 'gem', f: 'bang' }); await pop.ws(3, { a: 'go' }); await pop.ws(3, { a: 'quit' }); for (let k = 0; k < 1500 && !(await q('SELECT 1 FROM pop_players WHERE user_id = 3')).length; k++) await sleep(10); assert.equal(Object.keys((JSON.parse((await q('SELECT data FROM pop_players WHERE user_id = 3'))[0].data)).f).length, P.F.length + P.ADM.length, '운영자는 다 있어요'); assert.equal((await pop.load(3)).f.scarlet.lv, 9);
    await q("INSERT INTO pop_players (user_id, data, trophies) VALUES (5, '{\"f\":{\"pencil\":{\"lv\":1,\"pp\":0,\"tr\":0},\"scarlet\":{\"lv\":9,\"pp\":0,\"tr\":0}},\"sel\":\"scarlet\"}', 0)"); const p5 = await pop.load(5); assert.ok(!p5.f.scarlet && p5.sel === 'pencil', '관리자가 아니면 못 가져요'); }
  const play = async (mode, vs) => { ends.length = 0; await pop.ws(1, { a: 'mk', mode, f: 'pencil' }); await pop.ws(2, { a: 'jn', code, f: 'pencil' }); if (vs) await pop.ws(1, { a: 'set', vs: true }); await pop.ws(1, { a: 'go' }); for (let k = 0; k < 3000 && ends.length < 2; k++) { await pop.ws(1, { a: 'in', x: k % 2 ? 1 : -1, y: k % 4 < 2 ? 1 : -1, n: k }); await pop.ws(1, { a: 'f', q: 1 }); await sleep(10); } assert.equal(ends.length, 2, mode + ' 끝'); return [1, 2].map((u) => ends.find((e) => e.u === u)); };
  const data = async (u) => JSON.parse((await q('SELECT data FROM pop_players WHERE user_id = ?', [u]))[0].data);
  let tok = 0, coins = 50; const won = new Set();
  for (const mode of ['gem', 'solo', 'star']) { const [a, b] = await play(mode); assert.ok(a.tok >= 8 && a.coins >= 3, '움직이면 보상'); assert.equal(b.tok, 0, '가만히 있으면 없어요'); assert.equal(b.idle, 1); assert.ok(b.tr <= 0); assert.equal(a.star, a.res > 0 && !won.has(mode) ? 1 : 0); if (a.res > 0) won.add(mode); tok += a.tok; coins += a.coins; }
  { // 부품 사기와 끼우기
    const kit = P.kitOf({ lv: 9, own: { g: [1], r: [0, 2, 4], h: [0] }, use: { g: 1, s: 1, r: [2, 4, 0] } }); assert.deepEqual(kit, { g: 1, s: 0, r: ['shd', 'rel'], h: 1 }); assert.deepEqual(P.kitOf({ lv: 1 }), { g: -1, s: -1, r: [], h: 0 }); assert.equal(P.kitOf({ lv: 1 }, true).h, 1); }
  const d = await data(1); assert.equal(d.tok + (d.box.s - 1) * P.BOX.s.tok, tok); assert.equal(d.coins, coins); assert.equal(d.plays, 3); assert.equal(d.stars, won.size); assert.ok(d.f.pencil.tr >= 0);
  { // 친선 전투: 자리 옮기기, 관전, 로봇, 내보내기
    msgs.length = 0; const last = (u, a) => [...msgs].reverse().find((o) => o.to === u && o.a === a), W = (u, m) => pop.ws(u, m), seats = () => Object.fromEntries(last(1, 'room').ps.map((p) => [p.uid, p.s])); await W(1, { a: 'mk', mode: 'star', f: 'pencil', vs: 1 }); await W(2, { a: 'jn', code, f: 'pencil' }); await W(4, { a: 'jn', code, f: 'pencil' }); assert.deepEqual(seats(), { 1: 0, 2: 3, 4: 1 }, '양 팀에 번갈아');
    await W(2, { a: 'seat', s: 0 }); assert.equal(seats()[2], 3, '남의 자리는 못 앉아요'); await W(2, { a: 'seat', s: 1, uid: 4 }); await W(2, { a: 'seat', s: 99 }); await W(2, { a: 'seat', s: 1.5 }); assert.deepEqual(seats(), { 1: 0, 2: 3, 4: 1 }); await W(1, { a: 'seat', s: 3, uid: 4 }); assert.deepEqual(seats(), { 1: 0, 2: 1, 4: 3 }, '방장은 서로 바꿔요'); await W(2, { a: 'seat', s: -1 }); await W(2, { a: 'pick', f: 'pencil' }); assert.equal(seats()[2], -1, '팡이를 바꿔도 자리는 그대로');
    await W(1, { a: 'seat', s: 1, uid: 4 }); await W(1, { a: 'set', bots: 0, map: 5 }); await W(1, { a: 'go' }); assert.match(last(1, 'no').t, /상대 팀/); await W(2, { a: 'set', bots: 3 }); assert.equal(last(1, 'room').bots, 0, '방장만 바꿔요'); await W(1, { a: 'seat', s: 3, uid: 4 }); await W(1, { a: 'go' });
    const st = last(2, 'start'); assert.ok(st.spec && st.ps.length === 2 && st.ps.every((p) => !p.bot), '로봇 없이 둘이'); assert.deepEqual(st.g, P.gen('star', 5).g, '고른 맵'); await sleep(200); const t = last(2, 't'); assert.equal(t.u.length, 2, '관전은 다 보여요'); assert.equal(t.you, st.you); await W(2, { a: 'sp', d: 1 }); await sleep(120); assert.notEqual(last(2, 't').you, st.you, '다른 사람 보기'); { const n = msgs.filter((o) => o.a === 'start').length; await W(1, { a: 'go' }); await W(2, { a: 'go' }); assert.equal(msgs.filter((o) => o.a === 'start').length, n, '경기 중엔 또 시작 못 해요'); }
    await W(2, { a: 'in', x: 1, y: 0 }); for (let k = 0; k < 1500 && !last(2, 'end'); k++) await sleep(10); const e = last(2, 'end'); assert.ok(e.spec && e.st.length === 2); assert.ok(last(1, 'end').vs && !(await q('SELECT 1 FROM pop_players WHERE user_id = 4')).length, '친선은 저장 안 해요');
    await W(1, { a: 'set', mode: 'solo', bots: 1 }); await W(1, { a: 'seat', s: 9, uid: 2 }); await W(1, { a: 'set', mode: 'gem' }); assert.ok(seats()[2] >= 0 && seats()[2] < 6, '모드가 바뀌면 자리를 다시 잡아요'); await W(1, { a: 'go' }); assert.equal(last(1, 'start').ps.filter((p) => p.bot).length, 3); assert.ok(last(1, 'start').ps.filter((p) => p.bot).every((p) => p.lv === 2)); for (const u of [1, 2, 4]) await W(u, { a: 'quit' }); await sleep(50);
    await W(1, { a: 'kick', uid: 2 }); assert.match(last(2, 'no').t, /내보냈어요/); assert.equal(last(1, 'room').ps.length, 2); await W(4, { a: 'kick', uid: 1 }); assert.equal(last(1, 'room').ps.length, 2); await W(4, { a: 'out' }); await W(1, { a: 'out' });
  }
  const [v] = await play('ball', true); assert.ok(v.vs && v.tr === 0 && v.tok === 0); assert.equal((await data(1)).plays, 3, '친선 경기는 저장 안 해요');
}

const PORT = 5800 + Math.floor(Math.random() * 300), base = `http://127.0.0.1:${PORT}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-pop-')), DBP = path.join(tmp, 't.db');
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT, DB_PATH: DBP, POP_EVENT_START: Date.now() - 1000 }, stdio: ['ignore', 'ignore', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(c, p, body) { const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: c || '' }, body: body && JSON.stringify(body) }); return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() }; }
const connect = (u) => new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie: u.cookie } }); u.ev = []; u.ws = ws; ws.on('message', (d) => { const e = JSON.parse(d); if (e.type === 'pop') u.ev.push(e); }); ws.on('open', res); ws.on('error', rej); });
const send = (u, o) => u.ws.send(JSON.stringify({ type: 'pop', ...o }));
async function wait(u, f, why, s = 12) { for (let i = 0; i < s * 20; i++) { const k = u.ev.findIndex(f); if (k >= 0) return u.ev.splice(k, 1)[0]; await sleep(50); } throw new Error('안 왔어요: ' + why); }
(async () => {
  await rewards();
  for (let i = 0; i < 80; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const U = []; for (const [n, u] of [['가온', 'gaon01'], ['나래', 'narae01']]) U.push({ cookie: (await call('', '/api/signup', { nickname: n, username: u, password: 'password123' })).cookie }); const [a, b] = U;
  assert.equal((await call('', '/api/pop/me')).status, 401);
  const me = (await call(a.cookie, '/api/pop/me')).json; assert.deepEqual(Object.keys(me.f), ['pencil']); assert.equal(me.box.s, 1);
  const two = await Promise.all([call(a.cookie, '/api/pop/box', { k: 's' }), call(a.cookie, '/api/pop/box', { k: 's' })]); assert.deepEqual(two.map((r) => r.status).sort(), [200, 400], '상자 하나는 한 번만');
  for (const [p, d] of [['box', { k: '__proto__' }], ['up', { f: 'constructor' }], ['road', { i: 0 }], ['road', { i: -1 }], ['sel', { f: 'comet' }], ['up', { f: 'comet' }], ['part', { f: 'pencil', k: 'g', i: 1 }], ['part', { f: 'pencil', k: '__proto__', i: 0 }], ['part', { f: 'pencil', k: 'r', i: 99 }]]) assert.equal((await call(a.cookie, '/api/pop/' + p, d)).status, 400, p + JSON.stringify(d));
  { // 이벤트 뽑기: 구슬이 없으면 못 뽑고, 동시에 눌러도 한 번만
    assert.ok(me.evt && me.ev.b === 0); for (const [q, d] of [['pull', { n: 1 }], ['pull', { n: 3 }], ['pull', { n: -10 }], ['pick', { f: 'bang' }], ['pick', { f: '__proto__' }]]) assert.equal((await call(a.cookie, '/api/pop/ev/' + q, d)).status, 400, q); assert.equal((await call(a.cookie, '/api/pop/ev/seen', {})).json.me.ev.seen, 1);
    const { createClient } = require('@libsql/client'), db = createClient({ url: 'file:' + DBP }), row = (await db.execute('SELECT user_id, data FROM pop_players LIMIT 1')).rows[0], dd = JSON.parse(row.data); dd.ev.b = 1050; dd.ev.n = 240; await db.execute({ sql: 'UPDATE pop_players SET data = ? WHERE user_id = ?', args: [JSON.stringify(dd), row.user_id] }); db.close();
    const l = await Promise.all([call(a.cookie, '/api/pop/ev/pull', { n: 10 }), call(a.cookie, '/api/pop/ev/pull', { n: 10 })]), ok = l.find((x) => x.status === 200); assert.deepEqual(l.map((x) => x.status).sort(), [200, 400]); assert.equal(ok.json.got.length, 10); assert.equal(ok.json.me.ev.b, 50); assert.equal(ok.json.me.ev.n, 250); assert.equal((await call(a.cookie, '/api/pop/ev/pick', { f: 'comet' })).status, 400); assert.ok((await call(a.cookie, '/api/pop/ev/pick', { f: 'bang' })).json.me.f.bang); assert.equal((await call(a.cookie, '/api/pop/ev/pick', { f: 'bang' })).status, 400, '한 번만 골라요');
  }
  await connect(a); await connect(b);
  // 같이하기 방
  send(a, { a: 'mk', mode: 'gem', f: 'comet' }); const r = await wait(a, (e) => e.a === 'room', '방'); assert.equal(r.ps[0].f, 'pencil', '없는 팡이는 못 써요');
  send(b, { a: 'jn', code: 'ZZZZZ' }); await wait(b, (e) => e.a === 'no', '없는 방'); send(b, { a: 'jn', code: r.code.toLowerCase(), f: 'pencil' }); await wait(a, (e) => e.a === 'room' && e.ps.length === 2, '친구');
  send(b, { a: 'go' }); await sleep(200); assert.ok(!b.ev.some((e) => e.a === 'start'), '방장만 시작'); send(a, { a: 'go' });
  const sa = await wait(a, (e) => e.a === 'start', '시작'), sb = await wait(b, (e) => e.a === 'start', '시작'); assert.equal(sa.team, sb.team); assert.equal(sa.ps.filter((p) => p.bot).length, 4);
  await wait(a, (e) => e.a === 't' && !e.w, '경기 시작'); const p0 = (await wait(a, (e) => e.a === 't', '틱')).u.find((q) => q[0] === sa.you);
  for (let k = 0; k < 14; k++) { send(a, { a: 'in', x: 0, y: -1e9, n: k + 1 }); await sleep(50); } a.ev = []; const t1 = await wait(a, (e) => e.a === 't', '틱'), p1 = t1.u.find((q) => q[0] === sa.you); const mv = Math.hypot(p1[1] - p0[1], p1[2] - p0[2]); assert.ok(mv > 1 && mv < 5, '빠르기 ' + mv); assert.equal(t1.me[0], 14);
  send(a, { a: 'f', x: 0, y: -3 }); await wait(a, (e) => e.a === 't' && e.ev.some((q) => q[0] === 'p' && q[2] === sa.you), '쏘기');
  // 끊겼다가 다시
  a.ws.close(); await sleep(300); await connect(a); send(a, { a: 'hi' }); const re = await wait(a, (e) => e.a === 'start', '다시 들어오기'); assert.equal(re.you, sa.you); send(a, { a: 'quit' }); await sleep(100); send(a, { a: 'hi' }); await wait(a, (e) => e.a === 'room', '방으로'); send(a, { a: 'out' }); await wait(a, (e) => e.a === 'idle', '나가기');
  // 파티 초대
  const ids = {}; for (const u of [a, b]) { const st = (await call(u.cookie, '/api/state')).json; ids[u === a ? 'a' : 'b'] = st.me.id; }
  send(a, { a: 'inv', uid: ids.b }); await wait(a, (e) => e.a === 'no' && /경기 중/.test(e.t), '경기 중인 친구'); send(b, { a: 'quit' }); await sleep(100);
  send(a, { a: 'inv', uid: ids.b, mode: 'gem', f: 'pencil' }); const iv = await wait(b, (e) => e.a === 'inv', '초대'); assert.equal(iv.nick, '가온'); send(a, { a: 'inv', uid: ids.b }); await wait(a, (e) => e.a === 'no', '연달아 초대 막기'); send(a, { a: 'inv', uid: 9999 }); await wait(a, (e) => e.a === 'no', '없는 사람'); send(b, { a: 'jn', code: iv.code, f: 'pencil' }); await wait(a, (e) => e.a === 'room' && e.ps.length === 2, '초대로 들어오기'); send(b, { a: 'out' }); send(a, { a: 'out' }); await sleep(150);
  // 클랜
  const C = (u, p, d) => call(u.cookie, '/api/pop/clan' + p, d); assert.equal((await C(a, '/new', { name: 'x' })).status, 400); let c = (await C(a, '/new', { name: '별별 클랜', ic: '🦊', about: '같이 해요', need: 0 })).json; assert.equal(c.mine.name, '별별 클랜'); assert.equal((await C(b, '/new', { name: '별별 클랜' })).status, 400, '같은 이름'); assert.equal((await C(b, '/say', { t: '안녕' })).status, 400);
  assert.equal((await C(b, '/join', { id: c.mine.id })).json.mine.ms.length, 2); assert.equal((await C(b, '/kick', { uid: ids.a })).status, 400, '클랜장만'); assert.equal((await C(b, '/say', { t: ' 안녕  <b> ' })).json.mine.chat[0].t, '안녕 <b>'); assert.equal((await call(a.cookie, '/api/pop/me')).json.clan.name, '별별 클랜');
  await C(a, '/leave', {}); c = (await C(b, '')).json; assert.equal(c.mine.owner, ids.b, '이어받기'); await C(b, '/leave', {}); assert.equal((await C(b, '')).json.list.length, 0, '빈 클랜은 사라져요');
  // 짝 찾기: 혼자여도 로봇과 시작
  send(a, { a: 'q', mode: 'solo', f: 'pencil' }); await wait(a, (e) => e.a === 'q', '기다리기'); const st = await wait(a, (e) => e.a === 'start', '로봇과 시작', 14); assert.equal(st.ps.length, 10);
  // 트로피가 크게 다르면 따로, 비슷하면 같은 경기
  { const { createClient } = require('@libsql/client'), db = createClient({ url: 'file:' + DBP }), set = (id, tr) => db.execute({ sql: 'INSERT INTO pop_players (user_id, data, trophies) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data', args: [id, JSON.stringify({ f: { pencil: { lv: 1, pp: 0, tr } } }), tr] }); send(a, { a: 'quit' }); await sleep(300);
    const race = async (tb) => { await set(ids.b, tb); a.ev = []; b.ev = []; send(a, { a: 'q', mode: 'gem', f: 'pencil' }); send(b, { a: 'q', mode: 'gem', f: 'pencil' }); const [x, y] = await Promise.all([a, b].map((u) => wait(u, (e) => e.a === 'start', '트로피 짝', 14))); for (const u of [a, b]) send(u, { a: 'quit' }); await sleep(300); return [x, y]; };
    await set(ids.a, 0); let [x, y] = await race(900); assert.equal(x.ps.filter((p) => p.bot).length, 5, '차이가 크면 따로'); assert.ok(x.ps.every((p) => !p.bot || P.BY[p.f].rar <= 1) && y.ps.filter((p) => p.bot).every((p) => p.lv >= 4), '로봇도 트로피에 맞게'); [x, y] = await race(20); assert.equal(x.ps.filter((p) => p.bot).length, 4, '비슷하면 같이'); assert.notEqual(x.team, y.team, '서로 상대로'); }
  srv.kill(); console.log('디톡 팡팡 테스트 통과'); process.exit(0);
})().catch((e) => { console.error(e); srv.kill(); process.exit(1); });
