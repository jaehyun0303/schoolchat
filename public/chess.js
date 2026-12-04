'use strict';
// 체스 규칙 엔진 — 서버(검증)와 브라우저(움직일 수 있는 칸 표시)가 같이 써요.
// 칸 번호: 0 = a8(왼쪽 위) … 63 = h1(오른쪽 아래). 말은 'wK'처럼 색(w/b) + 종류(p n b r q k).
(function (root) {
  const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const ALL = DIAG.concat(ORTH);

  function initial() {
    const b = Array(64).fill(null);
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let i = 0; i < 8; i++) { b[i] = 'b' + back[i]; b[8 + i] = 'bp'; b[48 + i] = 'wp'; b[56 + i] = 'w' + back[i]; }
    return { b, turn: 'w', castle: 'KQkq', ep: -1, half: 0, moves: 0 };
  }
  const opp = (c) => (c === 'w' ? 'b' : 'w');

  function attacked(s, sq, by) {
    const r = sq >> 3, c = sq & 7, b = s.b;
    const at = (rr, cc) => (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? b[rr * 8 + cc] : undefined);
    const pd = by === 'w' ? 1 : -1;
    if (at(r + pd, c - 1) === by + 'p' || at(r + pd, c + 1) === by + 'p') return true;
    for (const [dr, dc] of KN) if (at(r + dr, c + dc) === by + 'n') return true;
    for (const [dr, dc] of ALL) if (at(r + dr, c + dc) === by + 'k') return true;
    const slide = (dirs, a, q) => {
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        for (;;) {
          const p = at(rr, cc);
          if (p === undefined) break;
          if (p) { if (p === a || p === q) return true; break; }
          rr += dr; cc += dc;
        }
      }
      return false;
    };
    return slide(DIAG, by + 'b', by + 'q') || slide(ORTH, by + 'r', by + 'q');
  }

  function pseudo(s, from) {
    const p = s.b[from];
    if (!p) return [];
    const col = p[0], t = p[1], r = from >> 3, c = from & 7, out = [];
    const enemy = (i) => s.b[i] && s.b[i][0] !== col;
    const add = (i, extra) => out.push(Object.assign({ from, to: i }, extra || {}));
    const ray = (dirs, far) => {
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const i = rr * 8 + cc;
          if (!s.b[i]) add(i); else { if (enemy(i)) add(i); break; }
          if (!far) break;
          rr += dr; cc += dc;
        }
      }
    };
    if (t === 'p') {
      const d = col === 'w' ? -1 : 1, start = col === 'w' ? 6 : 1, last = col === 'w' ? 0 : 7;
      const nr = r + d;
      if (nr < 0 || nr > 7) return out;
      const promo = nr === last ? { promo: true } : null;
      const one = nr * 8 + c;
      if (!s.b[one]) {
        add(one, promo);
        if (r === start && !s.b[(r + 2 * d) * 8 + c]) add((r + 2 * d) * 8 + c, { double: true });
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc;
        if (cc < 0 || cc > 7) continue;
        const i = nr * 8 + cc;
        if (enemy(i)) add(i, promo);
        else if (i === s.ep) add(i, { ep: true });
      }
    } else if (t === 'n') ray(KN, false);
    else if (t === 'b') ray(DIAG, true);
    else if (t === 'r') ray(ORTH, true);
    else if (t === 'q') ray(ALL, true);
    else if (t === 'k') {
      ray(ALL, false);
      const home = col === 'w' ? 60 : 4, o = opp(col);
      if (from === home && !attacked(s, home, o)) {
        const K = col === 'w' ? 'K' : 'k', Q = col === 'w' ? 'Q' : 'q';
        if (s.castle.includes(K) && !s.b[home + 1] && !s.b[home + 2] && s.b[home + 3] === col + 'r' &&
          !attacked(s, home + 1, o) && !attacked(s, home + 2, o)) add(home + 2, { castle: 'K' });
        if (s.castle.includes(Q) && !s.b[home - 1] && !s.b[home - 2] && !s.b[home - 3] && s.b[home - 4] === col + 'r' &&
          !attacked(s, home - 1, o) && !attacked(s, home - 2, o)) add(home - 2, { castle: 'Q' });
      }
    }
    return out;
  }

  function apply(s, m, promoTo) {
    const b = s.b.slice();
    const p = b[m.from], col = p[0];
    const captured = b[m.to] || (m.ep ? b[m.to + (col === 'w' ? 8 : -8)] : null);
    b[m.to] = p; b[m.from] = null;
    if (m.ep) b[m.to + (col === 'w' ? 8 : -8)] = null;
    if (m.promo) b[m.to] = col + (['q', 'r', 'b', 'n'].includes(promoTo) ? promoTo : 'q');
    if (m.castle === 'K') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; }
    if (m.castle === 'Q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; }
    let castle = s.castle;
    const strip = (ch) => { castle = castle.replace(ch, ''); };
    if (p === 'wk') { strip('K'); strip('Q'); }
    if (p === 'bk') { strip('k'); strip('q'); }
    for (const [sq, ch] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.from === sq || m.to === sq) strip(ch);
    return {
      b, turn: opp(col), castle, ep: m.double ? (m.from + m.to) / 2 : -1,
      half: p[1] === 'p' || captured ? 0 : s.half + 1, moves: s.moves + 1
    };
  }

  const kingSq = (s, col) => s.b.indexOf(col + 'k');
  const inCheck = (s, col) => attacked(s, kingSq(s, col), opp(col));
  function legal(s, from) {
    const p = s.b[from];
    if (!p || p[0] !== s.turn) return [];
    return pseudo(s, from).filter((m) => !inCheck(apply(s, m), p[0]));
  }
  function allLegal(s) {
    const out = [];
    for (let i = 0; i < 64; i++) if (s.b[i] && s.b[i][0] === s.turn) out.push(...legal(s, i));
    return out;
  }
  // 'play' | 'mate' | 'stalemate' | 'draw50' | 'material'
  function status(s) {
    if (!allLegal(s).length) return inCheck(s, s.turn) ? 'mate' : 'stalemate';
    if (s.half >= 100) return 'draw50';
    const rest = s.b.filter((p) => p && p[1] !== 'k');
    if (!rest.length || (rest.length === 1 && (rest[0][1] === 'n' || rest[0][1] === 'b'))) return 'material';
    return 'play';
  }
  function perft(s, depth) {
    if (!depth) return 1;
    let n = 0;
    for (const m of allLegal(s)) {
      if (m.promo) for (const q of ['q', 'r', 'b', 'n']) n += perft(apply(s, m, q), depth - 1);
      else n += perft(apply(s, m), depth - 1);
    }
    return n;
  }
  const api = { initial, legal, apply, status, inCheck, allLegal, perft };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChessEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
