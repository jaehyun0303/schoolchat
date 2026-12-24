'use strict';
// 체스 AI — 플레이어 기기의 워커에서 돌아요 (서버는 규칙만 검사해요). chess.js의 판 {b, turn, castle, ep}를 받아 둘 수를 골라요.
// 알파베타 + 반복 심화 + 정지 탐색 + 치환표. 안쪽 판은 0x88 방식: 칸 = 줄*16 + 칸, 백은 양수, 흑은 음수 (1폰 2나이트 3비숍 4룩 5퀸 6킹)
(function (root) {
  const LEVELS = [null,
    { name: '쉬움', depth: 1, noise: 140, wild: 0.22 }, // wild: 아무 수나 두는 확률, noise: 수를 잘못 볼 수 있는 정도(100 = 폰 하나)
    { name: '보통', depth: 2, noise: 55, wild: 0.04 },
    { name: '어려움', depth: 3, noise: 15, wild: 0 },
    { name: '고수', depth: 30, ms: 700, noise: 0, wild: 0 },
    { name: '마스터', depth: 30, ms: 2500, noise: 0, wild: 0 }];
  const KN = [-33, -31, -18, -14, 14, 18, 31, 33], DI = [-17, -15, 15, 17], OR = [-16, -1, 1, 16], AL = DI.concat(OR), STEP = [0, 0, KN, DI, OR, AL, AL];
  const VAL = [0, 100, 320, 330, 500, 900, 0], MATE = 30000, INF = 32000;
  // 백 기준 자리 점수 (위 = 8번 줄)
  const T = [null,
    [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]];
  const KE = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  const PASS = [0, 0, 10, 15, 25, 45, 80, 0]; // 막는 폰이 없는 폰: 많이 나갈수록 커요

  // ----- 판 -----
  const B = new Int8Array(128); let side = 1, castle = 0, ep = -1, half = 0, kW = 0, kB = 0, h1 = 0, h2 = 0; const st = [];
  let seed = 20261224; const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const Z1 = new Int32Array(13 * 128).map(rnd32), Z2 = new Int32Array(13 * 128).map(rnd32), C1 = new Int32Array(16).map(rnd32), C2 = new Int32Array(16).map(rnd32), E1 = new Int32Array(129).map(rnd32), E2 = new Int32Array(129).map(rnd32), S1 = rnd32(), S2 = rnd32();
  const zi = (p, q) => (p + 6) * 128 + q, to88 = (i) => (i >> 3) * 16 + (i & 7), to64 = (q) => (q >> 4) * 8 + (q & 7);
  const MASK = new Int8Array(128).fill(15); MASK[0x74] = 12; MASK[0x77] = 14; MASK[0x70] = 13; MASK[0x04] = 3; MASK[0x07] = 11; MASK[0x00] = 7; // K1 Q2 k4 q8
  function load(s) {
    B.fill(0); st.length = 0; h1 = h2 = 0;
    for (let i = 0; i < 64; i++) { const p = s.b[i]; if (!p) continue; const q = to88(i), v = (' pnbrqk'.indexOf(p[1])) * (p[0] === 'w' ? 1 : -1); B[q] = v; h1 ^= Z1[zi(v, q)]; h2 ^= Z2[zi(v, q)]; if (v === 6) kW = q; if (v === -6) kB = q; }
    side = s.turn === 'w' ? 1 : -1; castle = 0; for (const [c, b] of [['K', 1], ['Q', 2], ['k', 4], ['q', 8]]) if (s.castle.includes(c)) castle |= b;
    ep = s.ep >= 0 ? to88(s.ep) : -1; half = s.half | 0; h1 ^= C1[castle] ^ E1[ep + 1]; h2 ^= C2[castle] ^ E2[ep + 1]; if (side < 0) { h1 ^= S1; h2 ^= S2; }
  }
  function hit(q, by) { // by 편이 q칸을 노리나요?
    let t = q + 16 * by + 1; if (!(t & 0x88) && B[t] === by) return true; t -= 2; if (!(t & 0x88) && B[t] === by) return true;
    for (let i = 0; i < 8; i++) { t = q + KN[i]; if (!(t & 0x88) && B[t] === 2 * by) return true; }
    for (let i = 0; i < 8; i++) { const d = AL[i], s = i < 4 ? 3 * by : 4 * by; t = q + d; if (!(t & 0x88) && B[t] === 6 * by) return true; for (; !(t & 0x88); t += d) { const p = B[t]; if (p) { if (p === s || p === 5 * by) return true; break; } } }
    return false;
  }
  // 수: from | to<<7 | 승진<<14 | 종류<<17 (1 두 칸, 2 앙파상, 3 캐슬링)
  const mk = (f, t, p = 0, k = 0) => f | t << 7 | p << 14 | k << 17;
  function gen(cap) {
    const L = [], s = side, o = -s;
    for (let f = 0; f < 120; f++) {
      if (f & 0x88) { f += 7; continue; } const p = B[f] * s; if (p <= 0) continue;
      if (p === 1) {
        const last = s > 0 ? 0 : 7, put = (t) => { if (t >> 4 === last) for (const q of [5, 2, 4, 3]) L.push(mk(f, t, q)); else L.push(mk(f, t)); }, a = f - 16 * s;
        if (!B[a] && (!cap || a >> 4 === last)) { put(a); if (!cap && f >> 4 === (s > 0 ? 6 : 1) && !B[a - 16 * s]) L.push(mk(f, a - 16 * s, 0, 1)); }
        for (const d of [-1, 1]) { const t = a + d; if (t & 0x88) continue; if (B[t] * s < 0) put(t); else if (t === ep) L.push(mk(f, t, 0, 2)); }
        continue;
      }
      const D = STEP[p], far = p > 2 && p < 6;
      for (let i = 0; i < D.length; i++) for (let t = f + D[i]; !(t & 0x88); t += D[i]) { const q = B[t] * s; if (q > 0) break; if (q < 0) { L.push(mk(f, t)); break; } if (!cap) L.push(mk(f, t)); if (!far) break; }
      if (p === 6 && !cap) {
        const K = s > 0 ? 1 : 4, Q = s > 0 ? 2 : 8;
        if (castle & (K | Q) && !hit(f, o)) {
          if (castle & K && !B[f + 1] && !B[f + 2] && B[f + 3] === 4 * s && !hit(f + 1, o)) L.push(mk(f, f + 2, 0, 3));
          if (castle & Q && !B[f - 1] && !B[f - 2] && !B[f - 3] && B[f - 4] === 4 * s && !hit(f - 1, o)) L.push(mk(f, f - 2, 0, 3));
        }
      }
    }
    return L;
  }
  const set = (q, v) => { const o = B[q]; if (o) { h1 ^= Z1[zi(o, q)]; h2 ^= Z2[zi(o, q)]; } B[q] = v; if (v) { h1 ^= Z1[zi(v, q)]; h2 ^= Z2[zi(v, q)]; } };
  function make(m) { // 내 왕이 잡히는 수면 되돌리고 false
    const f = m & 127, t = m >> 7 & 127, pr = m >> 14 & 7, k = m >> 17, p = B[f], s = side; st.push(m, B[t], castle, ep, half, h1, h2);
    h1 ^= C1[castle] ^ E1[ep + 1] ^ S1; h2 ^= C2[castle] ^ E2[ep + 1] ^ S2; half = p === s || B[t] || k === 2 ? 0 : half + 1;
    set(f, 0); set(t, pr ? pr * s : p); if (k === 2) set(t + 16 * s, 0); if (k === 3) { if (t > f) { set(t + 1, 0); set(t - 1, 4 * s); } else { set(t - 2, 0); set(t + 1, 4 * s); } }
    if (p === 6) kW = t; else if (p === -6) kB = t;
    castle &= MASK[f] & MASK[t]; ep = k === 1 ? (f + t) >> 1 : -1; h1 ^= C1[castle] ^ E1[ep + 1]; h2 ^= C2[castle] ^ E2[ep + 1]; side = -s;
    if (hit(s > 0 ? kW : kB, -s)) { undo(); return false; } return true;
  }
  function undo() {
    const H2 = st.pop(), H1 = st.pop(); half = st.pop(); ep = st.pop(); castle = st.pop(); const c = st.pop(), m = st.pop(), f = m & 127, t = m >> 7 & 127, k = m >> 17; side = -side; const s = side;
    const p = m >> 14 & 7 ? s : B[t]; B[f] = p; B[t] = c; if (k === 2) B[t + 16 * s] = -s; if (k === 3) { if (t > f) { B[t + 1] = 4 * s; B[t - 1] = 0; } else { B[t - 2] = 4 * s; B[t + 1] = 0; } }
    if (p === 6) kW = f; else if (p === -6) kB = f; h1 = H1; h2 = H2;
  }
  const chk = () => hit(side > 0 ? kW : kB, -side);
  function perft(n) { if (!n) return 1; let c = 0; for (const m of gen(false)) if (make(m)) { c += perft(n - 1); undo(); } return c; }

  // ----- 점수 (둘 차례인 쪽에서 본 값) -----
  const pw = new Int8Array(8), pb = new Int8Array(8);
  function evalu() {
    let v = 0, ph = 0, bw = 0, bb = 0, mw = 0, mb = 0; pw.fill(-1); pb.fill(8); const P = [];
    for (let q = 0; q < 120; q++) {
      if (q & 0x88) { q += 7; continue; } const p = B[q]; if (!p) continue; const a = p > 0 ? p : -p, i = to64(p > 0 ? q : q ^ 0x70), r = q >> 4, c = q & 7;
      if (a === 6) continue; const w = VAL[a] + T[a][i]; if (p > 0) v += w; else v -= w;
      if (a === 1) { P.push(q); if (p > 0) { if (r > pw[c]) pw[c] = r; } else if (r < pb[c]) pb[c] = r; } else { ph += a === 5 ? 4 : a === 4 ? 2 : 1; if (p > 0) mw += VAL[a]; else mb += VAL[a]; if (p === 3) bw++; if (p === -3) bb++; }
    }
    if (bw > 1) v += 30; if (bb > 1) v -= 30;
    for (const q of P) { const r = q >> 4, c = q & 7; let ok = true; if (B[q] > 0) { for (let x = Math.max(0, c - 1); x <= Math.min(7, c + 1); x++) if (pb[x] < r) ok = false; if (ok) v += PASS[7 - r]; if (pw[c] !== r) v -= 12; } else { for (let x = Math.max(0, c - 1); x <= Math.min(7, c + 1); x++) if (pw[x] > r) ok = false; if (ok) v -= PASS[r]; if (pb[c] !== r) v += 12; } }
    const e = 1 - Math.min(24, ph) / 24, w = to64(kW), b = to64(kB ^ 0x70); v += (T[6][w] * (1 - e) + KE[w] * e) - (T[6][b] * (1 - e) + KE[b] * e);
    if (e > 0.6 && Math.abs(mw - mb) > 300) { // 끝내기: 진 쪽 왕을 구석으로 몰고 내 왕은 다가가요
      const lose = mw > mb ? kB : kW, r = lose >> 4, c = lose & 7, far = Math.max(3 - r, r - 4) + Math.max(3 - c, c - 4), near = Math.abs((kW >> 4) - (kB >> 4)) + Math.abs((kW & 7) - (kB & 7)); v += (mw > mb ? 1 : -1) * (far * 12 + (14 - near) * 5);
    }
    return Math.round(v * side) + 8;
  }

  // ----- 찾기 -----
  const N = 1 << 18, tk = new Int32Array(N * 2), tm = new Int32Array(N), ts = new Int16Array(N), td = new Int8Array(N), tf = new Uint8Array(N), hist = new Int32Array(128 * 128), killer = new Int32Array(256);
  let nodes = 0, end = 0, stop = false, seen = new Set(), game, path = [];
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const key = () => h1 + ',' + h2;
  function order(L, best, ply) {
    const S = L.map((m) => { const f = m & 127, t = m >> 7 & 127, c = Math.abs(B[t]), pr = m >> 14 & 7; return m === best ? 1e9 : c || pr ? 1e7 + VAL[c] * 10 - VAL[Math.abs(B[f])] / 10 + VAL[pr] * 10 : m === killer[ply] ? 9e6 : hist[f * 128 + t]; });
    for (let i = 1; i < L.length; i++) { const m = L[i], s = S[i]; let j = i - 1; for (; j >= 0 && S[j] < s; j--) { L[j + 1] = L[j]; S[j + 1] = S[j]; } L[j + 1] = m; S[j + 1] = s; } return L;
  }
  function quiet(a, b, ply) {
    if ((++nodes & 1023) === 0 && now() > end) stop = true; if (stop) return 0;
    const v = evalu(); if (v >= b || ply > 60) return v; if (v > a) a = v;
    for (const m of order(gen(true), 0, 255)) { const c = Math.abs(B[m >> 7 & 127]), pr = m >> 14 & 7; if (pr && pr !== 5) continue; if (v + VAL[c] + (pr ? 800 : 0) + 200 < a && m >> 17 !== 2) continue; if (!make(m)) continue; const x = -quiet(-b, -a, ply + 1); undo(); if (stop) return 0; if (x >= b) return x; if (x > a) a = x; }
    return a;
  }
  function find(d, a, b, ply, nul) {
    if (stop) return 0; const inC = chk(); if (inC && ply < 40) d++; if (d <= 0) return quiet(a, b, ply); if ((++nodes & 1023) === 0 && now() > end) { stop = true; return 0; }
    if (half >= 100) return 0; for (let i = path.length - 4; i >= 0 && i >= path.length - half * 2 - 2; i -= 4) if (path[i] === h1 && path[i + 1] === h2) return 0;
    const ix = h1 & (N - 1); let bm = 0; if (tk[ix * 2] === h1 && tk[ix * 2 + 1] === h2) { bm = tm[ix]; if (td[ix] >= d && Math.abs(ts[ix]) < MATE - 200) { const s = ts[ix], f = tf[ix]; if (f === 1 || (f === 2 && s >= b) || (f === 3 && s <= a)) return s; } }
    if (nul && !inC && d >= 3 && Math.abs(b) < MATE - 200) { let big = false; for (let q = 0; q < 120 && !big; q++) if (!(q & 0x88) && B[q] * side > 1 && B[q] * side < 6) big = true; // 한 번 쉬어도 좋으면 더 안 봐요
      if (big) { const oe = ep, H1 = h1, H2 = h2; h1 ^= E1[ep + 1] ^ E1[0] ^ S1; h2 ^= E2[ep + 1] ^ E2[0] ^ S2; ep = -1; side = -side; const x = -find(d - 3, -b, -b + 1, ply + 1, false); side = -side; ep = oe; h1 = H1; h2 = H2; if (stop) return 0; if (x >= b) return b; } }
    let best = -INF, bestM = 0, n = 0; const a0 = a; path.push(h1, h2);
    for (const m of order(gen(false), bm, ply)) {
      const pr = m >> 14 & 7; if (pr === 3 || pr === 4) continue; const cap = B[m >> 7 & 127] || pr; if (!make(m)) continue; n++; let x;
      if (n === 1) x = -find(d - 1, -b, -a, ply + 1, true); else { const r = d >= 3 && n > 4 && !cap && !inC ? (n > 12 ? 2 : 1) : 0; x = -find(d - 1 - r, -a - 1, -a, ply + 1, true); if (x > a && (r || x < b)) x = -find(d - 1, -b, -a, ply + 1, true); }
      undo(); if (stop) { path.length -= 2; return 0; }
      if (x > best) { best = x; bestM = m; } if (x > a) a = x; if (a >= b) { if (!cap) { killer[ply] = m; const i = (m & 127) * 128 + (m >> 7 & 127); hist[i] = Math.min(8e6, hist[i] + d * d); } break; }
    }
    path.length -= 2; if (!n) return inC ? -MATE + ply : 0;
    tk[ix * 2] = h1; tk[ix * 2 + 1] = h2; tm[ix] = bestM; ts[ix] = best; td[ix] = d; tf[ix] = best >= b ? 2 : best > a0 ? 1 : 3; return best;
  }

  // s: chess.js의 판, level: 1~5. opt: { ms, rand } (시험용). 돌려주는 값: { from, to, promo }
  function pick(s, level, opt = {}) {
    const L = LEVELS[level] || LEVELS[2], R = opt.rand || Math.random; load(s); hist.fill(0); killer.fill(0); tk.fill(0); path = []; nodes = 0; stop = false; const ms = opt.ms || L.ms || 4000; end = now() + ms; const t0 = now();
    if (s.moves < 2 || opt.game !== game) { seen = new Set(); game = opt.game; } // 새 판
    seen.add(key());
    let root = gen(false).filter((m) => { if ((m >> 14 & 7) === 3 || (m >> 14 & 7) === 4) return false; if (!make(m)) return false; undo(); return true; }); if (!root.length) return null;
    const out = (m) => ({ from: to64(m & 127), to: to64(m >> 7 & 127), promo: ' pnbrqk'[m >> 14 & 7] === ' ' ? 'q' : ' pnbrqk'[m >> 14 & 7], nodes }); if (R() < L.wild) return out(root[Math.floor(R() * root.length)]);
    root.sort(() => R() - 0.5); let ans = root[0], depth = 0;
    const one = (m, d, a, b) => { make(m); const old = seen.has(key()); path.push(0, 0); const x = -find(d - 1, -b, -a, 1, true); path.length = 0; undo(); return old && Math.abs(x) < MATE - 200 ? -5 : x; }; // 전에 나온 모양으로 돌아가면 비긴 것으로 쳐요
    for (let d = 1; d <= L.depth; d++) {
      let best = -INF, bm = 0; const sc = new Map();
      for (const m of root) {
        let x; if (L.noise) { x = one(m, d, -INF, INF); if (Math.abs(x) < MATE - 200) x += (R() * 2 - 1) * L.noise; } else { x = best === -INF ? one(m, d, -INF, INF) : one(m, d, best, best + 1); if (!stop && x > best && best > -INF) x = one(m, d, best, INF); }
        if (stop) break; sc.set(m, x); if (x > best) { best = x; bm = m; }
      }
      if (bm && (!stop || d === 1 || sc.size > 0)) { ans = bm; root = [bm, ...root.filter((m) => m !== bm)]; } if (stop) break; depth = d; if (Math.abs(best) > MATE - 200 || (root.length === 1 && d > 3) || (!L.noise && now() - t0 > ms * 0.55)) break;
    }
    make(ans); seen.add(key()); undo(); return { ...out(ans), depth };
  }
  const api = { LEVELS, pick, perft: (s, n) => { load(s); return perft(n); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (typeof WorkerGlobalScope !== 'undefined') root.onmessage = (e) => root.postMessage({ id: e.data.id, at: e.data.at, mv: pick(e.data.s, e.data.level, { game: e.data.id }) });
  else root.ChessAI = api;
})(typeof self !== 'undefined' ? self : globalThis);
