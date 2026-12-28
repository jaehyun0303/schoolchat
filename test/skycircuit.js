'use strict';
// ⚡ 반디 회로와 명령 블록 규칙 테스트 (서버 없이 바로 돌려요)
const assert = require('node:assert/strict');
const M = require('../public/skymap.js'), make = require('../skycircuit.js'), WILD = require('../public/skywild.js');
const idx = M.idx, out = [];
const sp = WILD.blank(), D = { data: sp, edits: sp.edits, mobs: new Map(), circ: new Set(), timer: new Map(), slow: new Map(), flip: new Map(), pw: new Set(), wake: true };
const w = { t: 100, cmds: {}, cmdLast: {}, tones: {}, players: new Map(), flags: {} };
const put = (w2, d, i, b) => { if (D.data.get(i) === b) return; D.data.set(i, b); C.reg(D, i, b); };
const C = make({ put, dimOf: () => D, cast: (a, b, o) => out.push(o), S: (u, o) => out.push({ u, ...o }), give: (u, items) => out.push({ u, a: 'give', items }), add: (a, b, k) => D.mobs.set(D.mobs.size + 1, { k, x: 0, y: 0, z: 0 }), DAY: 600, MAX_EDITS: 1e5 });
let ps = [];
const run = (s) => { for (let k = 0; k < s * 5; k++) { w.t += 0.2; C.step(w, 0, D, ps); } };
const at = (x, y, z) => D.data.at(x, y, z), set = (x, y, z, b) => put(w, 0, idx(x, y, z), b);
// 스위치 → 긴 줄 → 등·문·사라짐 블록
set(10, 10, 10, 52); for (let x = 11; x < 60; x++) set(x, 10, 10, 50); set(60, 10, 10, 58); set(59, 10, 11, 36); set(59, 10, 9, 64);
run(1); assert.equal(at(60, 10, 10), 58);
set(10, 10, 10, 53); run(1); assert.deepEqual([at(30, 10, 10), at(60, 10, 10), at(59, 10, 11), at(59, 10, 9)], [51, 59, 37, 65]);
set(10, 10, 10, 52); run(1); assert.deepEqual([at(30, 10, 10), at(60, 10, 10), at(59, 10, 11), at(59, 10, 9)], [50, 58, 36, 64]);
// 줄이 끊기면 꺼져요
set(10, 10, 10, 53); run(1); set(40, 10, 10, 0); run(1); assert.deepEqual([at(39, 10, 10), at(41, 10, 10)], [51, 50]);
// 단추는 잠깐만
set(5, 5, 5, 55); set(6, 5, 5, 58); run(0.4); assert.equal(at(6, 5, 5), 59); run(2); assert.deepEqual([at(5, 5, 5), at(6, 5, 5)], [54, 58]);
// 발판: 밟고 있는 동안
set(20, 5, 5, 56); set(21, 5, 5, 58); ps = [{ uid: 1, nick: '가온', dim: 0, p: [20.5, 5, 5.5] }]; run(3); assert.equal(at(21, 5, 5), 59); ps = []; run(2); assert.equal(at(21, 5, 5), 58);
// 거꾸로 등불: 아래가 꺼지면 켜져요
set(30, 20, 30, 52); set(30, 21, 30, 61); set(31, 21, 30, 58); run(1); assert.equal(at(31, 21, 30), 59); set(30, 20, 30, 53); run(1.5); assert.deepEqual([at(30, 21, 30), at(31, 21, 30)], [60, 58]);
// 느림 등불: 1초쯤 늦게
set(40, 20, 30, 52); set(40, 21, 30, 62); set(41, 21, 30, 58); run(2); set(40, 20, 30, 53); run(0.6); assert.equal(at(41, 21, 30), 58); run(1.2); assert.equal(at(41, 21, 30), 59);
// 밀대: 밀고, 데려오고, 보관함은 못 밀어요
set(50, 30, 50, 68); set(51, 30, 50, 3); set(52, 30, 50, 7); set(50, 30, 49, 52); run(1); set(50, 30, 49, 53); run(1);
assert.deepEqual([50, 51, 52, 53].map((x) => at(x, 30, 50)), [73, 78, 3, 7]); set(50, 30, 49, 52); run(1); assert.deepEqual([50, 51, 52, 53].map((x) => at(x, 30, 50)), [68, 3, 0, 7]);
set(52, 30, 50, 15); set(50, 30, 49, 53); run(1); assert.equal(at(50, 30, 50), 68); assert.equal(at(52, 30, 50), 15);
// 되먹임 고리도 멈추지 않고 돌아요 (시계)
set(70, 20, 70, 50); set(70, 21, 70, 61); set(71, 21, 70, 50); set(71, 20, 70, 50); let flips = 0, last = at(70, 21, 70); for (let k = 0; k < 50; k++) { run(0.2); if (at(70, 21, 70) !== last) { flips++; last = at(70, 21, 70); } } assert.ok(flips >= 4 && flips <= 20, '시계 ' + flips);
// 명령
const me = { uid: 1, nick: '가온', dim: 0, p: [20, 30, 20] }; w.players.set(1, me); const cmd = (t) => { w.cmdT = 0; return C.command(w, { dim: 0, at: [20, 30, 20], self: me }, t); };
cmd('시간 밤'); assert.ok(w.t % 600 / 600 > 0.62);
cmd('이동 ~ ~5 ~'); assert.equal(me.p[1], 35);
cmd('주기 @모두 달돌 벽돌 5'); assert.deepEqual(out.at(-1).items, [[21, 5]]); assert.match(cmd('주기 없는것'), /없어요/);
cmd('채우기 100 40 100 103 42 103 달돌'); assert.equal(at(103, 42, 103), 3); assert.match(cmd('채우기 0 0 0 100 50 100 달돌'), /2000/); assert.match(cmd('블록 -5 0 0 달돌'), /밖/);
cmd('만약 103 42 103 달돌 이면 블록 103 43 103 등불'); assert.equal(at(103, 43, 103), 16); cmd('소환 바람사슴'); assert.equal(D.mobs.get(1).k, 'deer'); assert.match(cmd('__proto__'), /명령/); assert.match(cmd('주기 constructor'), /없어요/); assert.match(cmd('효과 constructor'), /효과/); assert.match(cmd('소환 constructor'), /쓰는/); assert.match(cmd('시간 constructor'), /쓰는/); assert.match(cmd('블록 1 1 1 constructor'), /없어요/);
// 명령 블록: 신호가 켜질 때 한 번만
set(90, 10, 90, 67); w.cmds['0:' + idx(90, 10, 90)] = '말 안녕'; set(91, 10, 90, 52); run(1); out.length = 0; set(91, 10, 90, 53); run(2); assert.equal(out.filter((o) => o.a === 'say').length, 1);
console.log('반디 회로 테스트 통과');
