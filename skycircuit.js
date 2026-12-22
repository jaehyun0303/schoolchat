'use strict';
// ⚡ 디톡 하늘섬 — 반디 회로와 명령 블록
// 신호: 스위치·단추·발판이 켜지면 옆의 반디줄을 타고 흘러서 등·문·밀대·사라짐 블록·소리·명령 블록을 움직여요.
// 거꾸로 등불과 느림 등불은 "바로 아래" 칸의 신호를 읽고 옆과 위로 내보내요.
const M = require('./public/skymap.js');
const { W, HT, B, I, idx, inside } = M, WW = W * W;
const isC = (b) => (b >= 50 && b <= 78) || b === 36 || b === 37;
const DIR = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
const xyz = (i) => [i % W, Math.floor(i / WW), Math.floor(i / W) % W];
const flat = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const BLOCK = Object.assign(Object.create(null), { 빈칸: 0, 공기: 0, air: 0 }); for (const k in B) if (B[k].hard !== Infinity && !(k >= 73 && k <= 78)) BLOCK[flat(B[k].name)] ??= +k;
const ITEM = Object.create(null); for (const k in I) if (!(I[k].block && (I[k].block === 4 || B[k].hard === Infinity || (k >= 73 && k <= 78)))) ITEM[flat(I[k].name)] ??= +k;
const FX = Object.assign(Object.create(null), { 빠르게: 'speed', 회복: 'heal', 깃털: 'feather', 밤눈: 'night', 단단: 'tough', 점프: 'jump' });
const MOB = Object.assign(Object.create(null), { 몽실이: 'mong', 통통이: 'tong', 폴짝여우: 'fox', 솔솔이: 'sol', 바람사슴: 'deer', 그늘이: 'geu', 가시둥이: 'gasi', 종나방: 'bang' });

module.exports = ({ put, dimOf, cast, S, give, add, DAY, MAX_EDITS }) => {
  const near6 = (i) => { const [x, y, z] = xyz(i), o = []; if (x < W - 1) o.push(i + 1); if (x > 0) o.push(i - 1); if (z < W - 1) o.push(i + W); if (z > 0) o.push(i - W); if (y < HT - 1) o.push(i + WW); if (y > 0) o.push(i - WW); return o; };
  const SRC = new Set([53, 55, 57, 61, 63]);
  function reg(D, i, b) { if (isC(b)) D.circ.add(i); else D.circ.delete(i); D.wake = true; }

  function step(w, dim, D, ps) {
    if (!D.circ.size) return;
    const A = D.data, set = (i, b) => put(w, dim, i, b);
    // 발판과 단추
    const stand = new Set(), foot = (x, y, z) => { x = Math.floor(x); y = Math.floor(y + 0.05); z = Math.floor(z); if (inside(x, y, z)) stand.add(idx(x, y, z)); };
    for (const p of ps) foot(...p.p); for (const m of D.mobs.values()) foot(m.x, m.y, m.z);
    for (const i of stand) if (A[i] === 56) { set(i, 57); D.timer.set(i, w.t + 0.6); }
    for (const [i, at] of D.timer) { if (A[i] === 57 && stand.has(i)) { D.timer.set(i, w.t + 0.6); continue; } if (w.t >= at) { D.timer.delete(i); if (A[i] === 55) set(i, 54); else if (A[i] === 57) set(i, 56); } }
    for (const [i, q] of D.slow) if (w.t >= q.at) { D.slow.delete(i); if (A[i] === 62 || A[i] === 63) set(i, q.on ? 63 : 62); D.wake = true; }
    if (!D.wake) return;
    D.wake = false;
    const cells = [...D.circ], P = new Set(), q = [];
    for (const i of cells) if (SRC.has(A[i])) for (const n of near6(i)) { if (A[i] >= 60 && n === i - WW) continue; if ((A[n] === 50 || A[n] === 51) && !P.has(n)) { P.add(n); q.push(n); } }
    for (let k = 0; k < q.length; k++) for (const n of near6(q[k])) if ((A[n] === 50 || A[n] === 51) && !P.has(n)) { P.add(n); q.push(n); }
    const pow = (i) => near6(i).some((n) => P.has(n) || (SRC.has(A[n]) && !(A[n] >= 60 && i === n - WW)));
    const on = (i) => P.has(i) || SRC.has(A[i]);
    const jobs = [];
    for (const i of cells) {
      const b = A[i];
      if (b === 50 || b === 51) { const t = P.has(i) ? 51 : 50; if (t !== b) jobs.push(() => set(i, t)); continue; }
      if (b === 55 || b === 57) { if (!D.timer.has(i)) D.timer.set(i, w.t + 1); continue; }
      if (b === 60 || b === 61) { const t = i >= WW && on(i - WW) ? 60 : 61; if (t !== b) { if (w.t - (D.flip.get(i) || -9) < 0.55) D.again = true; else { D.flip.set(i, w.t); jobs.push(() => { if (A[i] === b) set(i, t); }); } } continue; }
      if (b === 62 || b === 63) { const t = i >= WW && on(i - WW); if (t !== (b === 63) && !D.slow.has(i)) D.slow.set(i, { on: t, at: w.t + 0.95 }); continue; }
      if (b >= 52 && b <= 57) continue;
      const p = pow(i), was = D.pw.has(i); if (p) D.pw.add(i); else D.pw.delete(i);
      if (b === 58 || b === 59) { if (p !== (b === 59)) jobs.push(() => set(i, p ? 59 : 58)); } else if (b === 64 || b === 65) { if (p !== (b === 65)) jobs.push(() => set(i, p ? 65 : 64)); } else if (b === 36 || b === 37) { if (p !== was) jobs.push(() => set(i, p ? 37 : 36)); } else if (b === 66) { if (p && !was) cast(w, dim, { a: 'note', i, n: w.tones[dim + ':' + i] || 0 }); } else if (b === 67) { if (p && !was) jobs.push(() => runBlock(w, dim, D, i)); } else if (b >= 68 && b <= 72) { if (p) jobs.push(() => push(w, dim, D, i, b - 68)); } else if (b >= 73 && b <= 77 && !p) jobs.push(() => pull(w, dim, D, i, b - 73));
    }
    jobs.forEach((f) => f());
    if (D.again) { D.again = false; D.wake = true; }
  }
  // ----- 밀대: 한 줄에 8개까지 밀고, 돌아올 때 앞의 블록 하나를 데려와요 -----
  const movable = (b) => b && B[b] && B[b].solid && B[b].hard !== Infinity && !B[b].use && !(b >= 67 && b <= 78) && B[b].shape === 'cube';
  const cell = (i, d, k) => { const [x, y, z] = xyz(i), a = x + DIR[d][0] * k, b = y + DIR[d][1] * k, c = z + DIR[d][2] * k; return inside(a, b, c) ? idx(a, b, c) : -1; };
  const loose = (b) => !b || b === 4 || (B[b] && B[b].shape === 'cross');
  function push(w, dim, D, i, d) {
    const A = D.data; if (A[i] !== 68 + d) return;
    let n = 1; for (; n <= 9; n++) { const c = cell(i, d, n); if (c < 0) return; if (loose(A[c])) break; if (n === 9 || !movable(A[c])) return; }
    for (let k = n; k > 1; k--) put(w, dim, cell(i, d, k), A[cell(i, d, k - 1)]);
    put(w, dim, cell(i, d, 1), 78); put(w, dim, i, 73 + d); D.pw.add(i);
  }
  function pull(w, dim, D, i, d) {
    const A = D.data; if (A[i] !== 73 + d) return; const a = cell(i, d, 1), c = cell(i, d, 2);
    put(w, dim, i, 68 + d); if (a < 0 || A[a] !== 78) return;
    if (c >= 0 && movable(A[c])) { put(w, dim, a, A[c]); put(w, dim, c, 0); } else put(w, dim, a, 0);
  }
  const armOf = (i, b) => (b >= 73 && b <= 77 ? cell(i, b - 73, 1) : -1);

  // ----- 명령 -----
  function runBlock(w, dim, D, i) {
    const text = w.cmds[dim + ':' + i]; if (!text) return;
    const [x, y, z] = xyz(i); const r = command(w, { dim, at: [x, y, z], self: null }, text); w.cmdLast[dim + ':' + i] = r;
  }
  // 결과 글을 돌려줘요. src = { dim, at:[x,y,z], self: 플레이어 또는 null }
  function command(w, src, text, deep = 0) {
    const now = Date.now(); if (now - (w.cmdT || 0) > 1000) { w.cmdT = now; w.cmdN = 0; w.cmdB = 0; } if (++w.cmdN > 40) return '명령이 너무 많아서 잠깐 쉬어요';
    let a = String(text).trim().replace(/^\//, '').split(/\s+/); const k = a.shift(), D = dimOf(w, src.dim);
    const xyzOf = (l) => { if (l.length < 3) return null; const v = l.slice(0, 3).map((s, j) => (s[0] === '~' ? src.at[j] + (Number(s.slice(1)) || 0) : s === '' ? NaN : Number(s))); return v.every(Number.isFinite) ? v : null; };
    const all = [...w.players.values()];
    const who = () => { // 맨 앞이 대상이면 떼어 내요
      const t = a[0] || '', here = all.filter((p) => p.dim === src.dim), dist = (p) => Math.hypot(...p.p.map((v, j) => v - src.at[j]));
      if (['@모두', '@a'].includes(t)) { a.shift(); return all; } if (['@가까이', '@p'].includes(t)) { a.shift(); return here.sort((p, q) => dist(p) - dist(q)).slice(0, 1); } if (['@나', '@s'].includes(t)) { a.shift(); return src.self ? [src.self] : []; }
      const n = all.find((p) => p.nick === t); if (n) { a.shift(); return [n]; } return src.self ? [src.self] : here.sort((p, q) => dist(p) - dist(q)).slice(0, 1);
    };
    const is = (...n) => n.includes(k), blockAt = (v) => { v = v.map(Math.floor); return inside(...v) ? idx(...v) : -1; };
    const tail = () => { const n = /^\d+$/.test(a[a.length - 1] || '') && a.length > 1 ? +a.pop() : null; return [flat(a.join('')), n]; };
    if (is('시간', 'time')) { if (a[0] === 'set') a.shift(); const T = Object.assign(Object.create(null), { 아침: 0.04, 낮: 0.3, day: 0.3, 저녁: 0.56, 밤: 0.66, night: 0.66 })[a[0]]; if (T == null) return '쓰는 법: 시간 아침·낮·저녁·밤'; w.t = (Math.floor(w.t / DAY) + (w.t % DAY / DAY > T ? 1 : 0)) * DAY + DAY * T; w.dirty = true; return `시간을 ${a[0]}으로 바꿨어요`; }
    if (is('말', 'say')) { const t = a.join(' ').slice(0, 80); if (!t) return '쓰는 법: 말 안녕!'; cast(w, null, { a: 'say', t: '📢 ' + t }); return '말했어요'; }
    if (is('이동', 'tp')) { const L = who(), v = xyzOf(a); if (!v) return '쓰는 법: 이동 @나 80 40 80 (~는 지금 자리)'; const g = [Math.max(0, Math.min(W, v[0])) + (v[0] % 1 ? 0 : 0.5), Math.max(0, Math.min(HT + 20, v[1])), Math.max(0, Math.min(W, v[2])) + (v[2] % 1 ? 0 : 0.5)]; let n = 0; for (const p of L) if (p.dim === src.dim) { p.p = g; n++; S(p.uid, { a: 'tp', p: g }); } return n ? `${n}명을 옮겼어요` : '옮길 사람이 없어요'; }
    if (is('주기', 'give')) { const L = who(), [name, n] = tail(), id = ITEM[name]; if (!id) return `"${a.join(' ')}" 아이템이 없어요`; const c = Math.max(1, Math.min(64, n || 1)); for (const p of L) give(p.uid, I[id].max === 1 ? [[id, 1]] : [[id, c]]); return `${I[id].name}을(를) ${L.length}명에게 줬어요`; }
    if (is('회복', 'heal')) { const L = who(); for (const p of L) S(p.uid, { a: 'heal' }); return `${L.length}명을 회복했어요`; }
    if (is('효과', 'effect')) { const L = who(), [name, n] = tail(), e = FX[name]; if (!e) return '효과: ' + Object.keys(FX).join('·'); for (const p of L) S(p.uid, { a: 'fx', k: e, s: Math.max(1, Math.min(600, n || 30)) }); return '효과를 걸었어요'; }
    if (is('소환', 'summon')) { const m = MOB[a.shift()], v = a.length ? xyzOf(a) : [src.at[0], src.at[1] + 1, src.at[2]]; if (!m || !v) return '쓰는 법: 소환 몽실이 ~ ~1 ~ (' + Object.keys(MOB).join('·') + ')'; if (D.mobs.size >= 60) return '생물이 너무 많아요'; if (blockAt(v) < 0) return '세계 밖이에요'; add(w, D, m, v[0] + (v[0] % 1 ? 0 : 0.5), v[1], v[2] + (v[2] % 1 ? 0 : 0.5)); return '소환했어요'; }
    if (is('몹지우기', 'killmobs')) { let n = 0; for (const [id, m] of D.mobs) if (!m.pet && m.k !== 'whale') { D.mobs.delete(id); n++; } return `${n}마리를 보냈어요`; }
    if (is('블록', 'setblock', '채우기', 'fill')) {
      const fill = is('채우기', 'fill'), v = xyzOf(a), u = fill ? xyzOf(a.slice(3)) : v; a = a.slice(fill ? 6 : 3); const b = BLOCK[flat(a.join(''))];
      if (!v || !u) return fill ? '쓰는 법: 채우기 80 32 80 84 32 84 산호판자' : '쓰는 법: 블록 ~ ~1 ~ 등불'; if (b == null) return `"${a.join(' ')}" 블록이 없어요`;
      const lo = v.map((q, j) => Math.floor(Math.min(q, u[j]))), hi = v.map((q, j) => Math.floor(Math.max(q, u[j])));
      if (!inside(...lo) || !inside(...hi)) return '세계 밖이에요'; const vol = (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1);
      if (vol > 2000) return '한 번에 2000칸까지 돼요'; if ((w.cmdB += vol) > 6000 || D.edits.size + vol > MAX_EDITS) return '블록이 너무 많아요. 잠시 후 다시 해 봐요';
      const l = []; for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) for (let x = lo[0]; x <= hi[0]; x++) { const i = idx(x, y, z), c = D.data[i]; if (c === b || (c && B[c].hard === Infinity)) continue; put(w, src.dim, i, b, true); l.push(i, b); }
      for (let q = 0; q < l.length; q += 1000) cast(w, src.dim, { a: 'sets', l: l.slice(q, q + 1000) }); return `${l.length / 2}칸을 바꿨어요`;
    }
    if (is('만약', 'if')) { const v = xyzOf(a), j = a.findIndex((s) => s === '이면' || s === 'then'); if (!v || j < 4 || deep > 3) return '쓰는 법: 만약 80 32 80 등불 이면 말 켜졌다!'; const b = BLOCK[flat(a.slice(3, j).join(''))]; if (b == null) return '없는 블록이에요'; const i = blockAt(v); return i >= 0 && D.data[i] === b ? command(w, src, a.slice(j + 1).join(' '), deep + 1) : '조건이 맞지 않아요'; }
    return '명령: 시간 · 말 · 이동 · 주기 · 회복 · 효과 · 소환 · 몹지우기 · 블록 · 채우기 · 만약';
  }
  return { isC, reg, step, command, armOf };
};
