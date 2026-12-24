'use strict';
// 체스 AI 점검: 수 만들기가 규칙 엔진과 똑같은지, 규칙에 맞는 수만 두는지, 쉬운 체크메이트를 찾는지, 난도 차이가 나는지
const assert = require('node:assert/strict'), C = require('../public/chess.js'), AI = require('../public/chess-ai.js');
function fen(f) { const [b, t, c, e] = f.split(' '), B = []; for (const x of b.replace(/\//g, '')) if (/\d/.test(x)) for (let i = 0; i < +x; i++) B.push(null); else B.push((x === x.toUpperCase() ? 'w' : 'b') + x.toLowerCase()); return { b: B, turn: t, castle: c === '-' ? '' : c, ep: e === '-' ? -1 : (8 - e[1]) * 8 + 'abcdefgh'.indexOf(e[0]), half: 0, moves: 20 }; }
for (const [f, n, want] of [[null, 4, 197281], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', 5, 674624], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', 3, 9467], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -', 3, 62379]])
  assert.equal(AI.perft(f ? fen(f) : C.initial(), n), want, '수 세기 ' + f);
let sd = 7; const rand = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
const step = (s, m) => { const v = C.legal(s, m.from).find((x) => x.to === m.to); assert.ok(v, '규칙에 맞는 수'); return C.apply(s, v, m.promo); };
for (const lv of [3, 4, 5]) for (const [f, w] of [['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - -', 'mate'], ['7k/8/5K2/8/8/8/8/6Q1 w - -', 'mate']]) assert.equal(C.status(step(fen(f), AI.pick(fen(f), lv, { rand, ms: 300 }))), w, `난도 ${lv} 한 수 메이트`);
assert.equal(AI.pick(fen('7k/5Q2/6K1/8/8/8/8/8 b - -'), 4), null, '둘 수 없으면 null');
const val = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, mat = (s) => s.b.reduce((a, p) => a + (p ? (p[0] === 'w' ? 1 : -1) * val[p[1]] : 0), 0);
function game(a, b, ms) { let s = C.initial(); const seen = {}; for (let i = 0; i < 160; i++) { const st = C.status(s); if (st === 'mate') return s.turn === 'w' ? 0 : 1; if (st !== 'play') return 0.5; const k = s.b.join() + s.turn; if ((seen[k] = (seen[k] || 0) + 1) > 2) return 0.5; s = step(s, AI.pick(s, s.turn === 'w' ? a : b, { rand, ms: ms[s.turn === 'w' ? a : b] })); } const m = mat(s); return m > 2 ? 1 : m < -2 ? 0 : 0.5; }
// 높은 난도가 바로 아래 난도를 이겨야 해요 (시간을 쓰는 난도는 시험에서만 짧게)
const n = Number(process.env.AI_GAMES) || 2, ms = { 1: 100, 2: 200, 3: 300, 4: 40, 5: 160 }, only = process.argv[2] ? [Number(process.argv[2])] : [2, 3, 4];
for (const hi of only) { let p = 0; for (let i = 0; i < n; i++) p += i % 2 ? 1 - game(hi - 1, hi, ms) : game(hi, hi - 1, ms); console.log(`${AI.LEVELS[hi].name} vs ${AI.LEVELS[hi - 1].name}: ${p}/${n}`); if (hi < 5) assert.ok(p > n / 2, '난도 차이가 나야 해요'); else assert.ok(p >= n * 0.4); }
console.log('✅ 체스 AI 점검 통과');
