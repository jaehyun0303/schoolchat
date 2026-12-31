// ⚾ 디톡 야구: 규칙과 물리 (화면이 없어도 돌아가요). 서버와 브라우저가 같이 써요
// 좌표(m): 홈플레이트가 (0,0,0), 마운드와 외야는 -z, 1루는 +x. 공 하나마다 '던지기 → 치기 → 플레이 전체'를 시간표로 한 번에 계산해요
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.BBSim = make(); })(typeof self !== 'undefined' ? self : this, function () {
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hy = Math.hypot, D2R = Math.PI / 180;
  const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.999999)) * Math.cos(6.28318 * r());
  const B = 27.43, S = B / Math.SQRT2, BASE = [[0, 0], [S, -S], [0, -2 * S], [-S, -S], [0, 0]], MOUND = -18.44, REL = [-0.55, 1.86, -16.7], WALL = 3; // 1루까지 27.43m
  const ZONE = { x: 0.25, y0: 0.5, y1: 1.06 }, fence = (a) => 99 + 22 * Math.max(0, Math.cos(2 * a)); // a: 가운데에서 벌어진 각도
  // 구종. v km/h, b: 곧게 갈 때보다 휘는 양(m), k: 클수록 늦게 휘어요
  const PITCH = { fast: { name: '직구', v: 148, b: [0.12, 0.5], k: 2, col: '#ff5a4d', tip: '가장 빨라요' }, slider: { name: '슬라이더', v: 135, b: [-0.5, 0.85], k: 2.7, col: '#ffd23f', tip: '옆으로 휘어요' }, curve: { name: '커브', v: 117, b: [-0.28, 1.75], k: 2.1, col: '#4bd0ff', tip: '크게 떨어져요' }, change: { name: '체인지업', v: 126, b: [0.42, 1.15], k: 2.5, col: '#6be08a', tip: '직구 같은데 느려요' } };
  const PK = Object.keys(PITCH), LV = [{ name: '쉬움', slow: 2.05, win: 1.35, bat: 0.66, arm: 0.5 }, { name: '보통', slow: 1.6, win: 1.1, bat: 1.08, arm: 1 }, { name: '어려움', slow: 1.22, win: 0.95, bat: 1.45, arm: 1.3 }];

  // ----- 팀과 선수 (모두 지어낸 이름이에요) -----
  // [이름, 정확, 힘, 발, 치는 쪽] 1~10
  const POS = ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'], POSN = { P: '투수', C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수' };
  const T = (id, name, a, b, s, n, bats, pit) => ({ id, name, kit: { a, b, s, n }, bat: bats.map(([nm, con, pow, spd, L, pos], i) => ({ i, name: nm, con, pow, spd, hand: L ? -1 : 1, pos, num: [7, 1, 24, 44, 10, 33, 5, 22, 18][i] })), pit });
  const TEAMS = [
    T('whale', '파도 고래단', '#1767c4', '#0b2c63', '#f3f6fb', '#ffffff', [['물보라', 8, 3, 9, 1, 'CF'], ['잔물결', 8, 4, 7, 0, '2B'], ['너울', 7, 7, 6, 1, 'RF'], ['큰파도', 6, 10, 3, 0, '1B'], ['등대', 7, 8, 4, 0, 'LF'], ['소용돌이', 6, 7, 5, 0, '3B'], ['닻별', 6, 6, 4, 0, 'C'], ['갯바람', 6, 4, 8, 1, 'SS'], ['조약돌', 4, 3, 5, 0, 'P']], { v: 1, c: 7, col: '#1767c4' }),
    T('rabbit', '번개 토끼단', '#ffcc1f', '#2a2140', '#fffaf0', '#2a2140', [['깡충', 9, 2, 10, 1, 'SS'], ['쌩쌩', 7, 4, 10, 0, 'CF'], ['반짝', 8, 6, 7, 1, '2B'], ['우르릉', 6, 9, 5, 0, '3B'], ['번쩍', 7, 7, 6, 0, 'RF'], ['찌릿', 6, 7, 5, 1, '1B'], ['당근', 6, 5, 6, 0, 'LF'], ['토실', 5, 6, 4, 0, 'C'], ['귀쫑긋', 4, 2, 7, 0, 'P']], { v: 1.03, c: 6, col: '#ffcc1f' }),
    T('camel', '모래 낙타단', '#d9622b', '#5b2410', '#fbf2e4', '#ffffff', [['신기루', 8, 5, 7, 0, '2B'], ['오아시스', 7, 5, 7, 1, 'CF'], ['모래바람', 7, 8, 5, 0, 'LF'], ['쌍봉이', 6, 10, 2, 0, '1B'], ['선인장', 6, 9, 3, 1, 'RF'], ['달구지', 6, 7, 4, 0, '3B'], ['사막별', 7, 5, 5, 0, 'SS'], ['뚜벅이', 5, 7, 3, 0, 'C'], ['햇살', 4, 4, 4, 0, 'P']], { v: 0.97, c: 8, col: '#d9622b' }),
    T('fox', '구름 여우단', '#7a4fd6', '#251447', '#f6f1ff', '#ffffff', [['솜구름', 9, 3, 8, 1, 'CF'], ['살금', 8, 4, 8, 0, 'SS'], ['노을', 8, 7, 6, 1, '1B'], ['뭉게', 6, 9, 4, 0, 'RF'], ['꼬리별', 7, 8, 5, 0, 'LF'], ['안개', 7, 6, 6, 0, '3B'], ['이슬비', 7, 5, 6, 1, '2B'], ['소나기', 5, 7, 4, 0, 'C'], ['새벽', 4, 3, 6, 0, 'P']], { v: 1.01, c: 7, col: '#7a4fd6' })];

  // ----- 투구 -----
  // want: 겨눈 자리 [x,y], miss: 흔들리는 정도(m), pw: 구속 배수. dur: 화면에서 날아오는 시간(초)
  function pitch(type, want, miss, pw, slow, r) {
    const p = PITCH[type], at = [want[0] + gauss(r) * miss, Math.max(0.08, want[1] + gauss(r) * miss * 0.9)], kmh = p.v * pw * (1 + gauss(r) * 0.008), real = 16.9 / (kmh / 3.6 * 0.955); return { type, at, kmh: Math.round(kmh), dur: real * slow, slow, b: p.b, k: p.k };
  }
  // u: 0(놓을 때) ~ 1(홈플레이트). 1이 넘으면 포수 쪽
  function ballAt(p, u) { const w = Math.max(0, u - u ** p.k * 1), x = REL[0] + (p.at[0] - REL[0]) * u, y = REL[1] + (p.at[1] - REL[1]) * u, q = u > 1 ? -(u - 1) * (p.k - 1) : w; return [x + p.b[0] * q, Math.max(0.06, y + p.b[1] * q), REL[2] * (1 - u)]; }
  const inZone = (at) => Math.abs(at[0]) <= ZONE.x + 0.035 && at[1] >= ZONE.y0 - 0.035 && at[1] <= ZONE.y1 + 0.035;

  // ----- 타격 -----
  // aim: 방망이를 댄 자리, late: 맞는 순간과의 차이(초, 늦으면 +). 돌려주는 값: 헛스윙 null 또는 { ev, la, sp(치우친 각도), q, tag }
  const reach = (b) => 0.115 + b.con * 0.0085, windowOf = (b, win = 1) => (0.062 + b.con * 0.0036) * win;
  function contact(bat, pit, aim, late, win, r) {
    const R = reach(bat) * (win > 1.2 ? 1.25 : 1), W = windowOf(bat, win) * Math.sqrt(pit.slow), dx = aim[0] - pit.at[0], dy = aim[1] - pit.at[1], d = hy(dx / 1.7, dy) / R, tm = late / W; if (d > 1 || Math.abs(tm) > 1) return { miss: 1, d, tm };
    const sq = Math.max(0, 1 - Math.max(0, d - 0.22) ** 1.7 * 1.05) * (1 - Math.max(0, Math.abs(tm) - 0.18) ** 2 * 0.62), top = 38.5 + bat.pow * 0.95, ev = Math.max(12, top * (0.36 + 0.64 * sq) * (1 + gauss(r) * 0.025)), la = 12 - dy / R * 56 + gauss(r) * 3.5, sp = (tm * 64 * bat.hand + dx / R * -7 + gauss(r) * 3.5);
    return { ev, la: cl(la, -55, 82), sp, q: sq, d, tm, spin: cl(1 + (la - 14) / 60, 0.3, 1.5), tag: sq > 0.93 ? 'best' : sq > 0.72 ? 'good' : 'weak' };
  }
  // 맞은 공이 날아가는 길. 1/60초마다 한 점 (공기 저항과 회전으로 뜨는 힘까지)
  const DT = 1 / 60;
  function flight(h, y0 = 0.8) {
    const a = h.sp * D2R, c = Math.cos(h.la * D2R), v = [h.ev * c * Math.sin(a), h.ev * Math.sin(h.la * D2R), -h.ev * c * Math.cos(a)], p = [0, y0, -0.3], pts = [], hit = []; let ground = -1, home = 0, wall = -1, over = 0, roll = 0;
    for (let i = 0; i < 60 * 9; i++) {
      pts.push([p[0], p[1], p[2]]); const s = hy(v[0], v[1], v[2]); if (s < 0.25 && roll) break;
      if (!roll) { const f = 0.0062 * s, L = ground < 0 ? 0.0036 * h.spin * s : 0, hs = hy(v[0], v[2]) || 1; v[0] += (-f * v[0] - L * v[1] * v[0] / hs) * DT; v[2] += (-f * v[2] - L * v[1] * v[2] / hs) * DT; v[1] += (-9.8 - f * v[1] + L * hs) * DT; } else { const k = Math.max(0, 1 - (3.4 / Math.max(s, 0.2) + 0.12) * DT); v[0] *= k; v[2] *= k; }
      p[0] += v[0] * DT; p[1] += v[1] * DT; p[2] += v[2] * DT;
      if (p[1] < 0.04) { p[1] = 0.04; if (ground < 0) { ground = i + 1; hit.push(p[0], p[2]); } if (Math.abs(v[1]) < 1.3) { roll = 1; v[1] = 0; } else { v[1] *= -0.46; v[0] *= 0.76; v[2] *= 0.76; } }
      const rr = hy(p[0], p[2]), an = Math.atan2(p[0], -p[2]); if (!over && p[2] < 0 && Math.abs(an) < Math.PI / 4 + 0.02 && rr > fence(an) - 0.15) { if (p[1] > WALL) { over = ground < 0 ? 1 : 2; home = i; } else if (wall < 0) wall = i, v[0] *= -0.32, v[2] *= -0.32, p[0] *= (fence(an) - 0.4) / rr, p[2] *= (fence(an) - 0.4) / rr; }
      if (over && (p[1] < 1 && ground >= 0 || i > home + 100)) break;
    }
    const foul = ground >= 0 && ground < pts.length && over !== 1 ? isFoul(pts, ground) : Math.abs(h.sp) > 45, far = hy(...(hit.length ? hit : [pts.at(-1)[0], pts.at(-1)[2]])); return { pts, ground: ground < 0 ? pts.length : ground, over: foul ? 0 : over, foul, wall, dist: far };
  }
  function isFoul(pts, g) { const out = (p) => Math.abs(p[0]) > -p[2] + 0.05; if (hy(pts[g][0], pts[g][2]) > S * 1.41) return out(pts[g]); for (let i = g; i < pts.length; i++) { if (hy(pts[i][0], pts[i][2]) > B) return out(pts[i]); } return out(pts.at(-1)); }

  // ----- 수비: 누가 언제 어디서 잡는지 -----
  const HOMEPOS = { P: [0, -17.4], C: [0, 1.5], '1B': [16.5, -23.5], '2B': [9.5, -36], '3B': [-16.5, -23.5], SS: [-9.5, -36], LF: [-33, -78], CF: [0, -90], RF: [33, -78] };
  const OUTF = { LF: 1, CF: 1, RF: 1 }, runV = (pos) => (OUTF[pos] ? 6.1 : pos === 'C' ? 4.6 : pos === 'P' ? 3.6 : 4.7);
  function chase(f, r) { // 가장 먼저 닿는 수비수
    let best = null; for (const pos of POS) { const [x, z] = HOMEPOS[pos], v = runV(pos), lag = (OUTF[pos] ? 0.62 : 0.42) + r() * 0.18; for (let i = 6; i < f.pts.length; i++) { const p = f.pts[i], t = i * DT; if (p[1] > 2.5) continue; if (best && i >= best.i) break; if (f.foul && (Math.abs(p[0]) > -p[2] + 15 || p[2] > 13 || i >= f.ground)) break; const need = hy(p[0] - x, p[2] - z), can = Math.max(0, t - lag) * v; if (need > can + 1.75) continue; const dive = need > can + 0.7, air = i < f.ground; if (dive && !(p[1] < 1.3)) continue; best = { pos, i, t, at: [p[0], p[2]], y: p[1], dive, air, need }; break; } } return best;
  }
  const THROW = 34, legs = (b) => 6.05 + b.spd * 0.17; // 주루 빠르기 m/s
  function play(h, st, r) { // st: { outs, on: [1루,2루,3루 주자 또는 null], bat }
    const f = flight(h), ev = [], out = { hit: h, f, ev, outs: 0, runs: 0, on: [null, null, null], kind: '', scored: [] }, end = (t) => { out.t = Math.max(t, 1.2); return out; };
    const R = st.on.map((b, i) => b && { b, from: i + 1 }).filter(Boolean), me = { b: st.bat, from: 0 }, all = [me, ...R], keep = () => { for (const q of R) if (!q.out && !q.home) out.on[(q.to || q.from) - 1] = q.b; };
    const paths = out.paths = all.map((q) => { const p = { b: q.b, from: q.from, seg: [] }; q.p = p; return p; });
    const arrive = (q, base, t0 = null) => { const n = base - q.from, v = legs(q.b), s = t0 != null ? t0 : q.from ? 0.12 : 0.55, lead = q.from && t0 == null ? 3.2 : 0; return s + Math.max(0, n * B - lead) / v + (n - 1) * 0.12; };
    const go = (q, base, t0 = null) => { q.to = base; q.p.seg.push({ t0: t0 != null ? t0 : q.from ? 0.12 : 0.55, t1: arrive(q, base, t0), to: base }); };
    const score = (q, t) => { q.home = 1; out.runs++; out.scored.push(q.b); ev.push({ t, k: 'run', b: q.b }); };
    if (f.over === 1 && !f.foul) { out.kind = 'hr'; let t = 0; for (const q of all) { q.to = 4; const s = q.from ? 1 : 0.55, v = 6.4; q.p.seg.push({ t0: s, t1: s + (4 - q.from) * B / v, to: 4 }); score(q, s + (4 - q.from) * B / v); t = Math.max(t, s + (4 - q.from) * B / v); } return end(Math.min(t, 13)); }
    const c = chase(f, r); out.catch = c;
    if (f.foul && !(c && c.air)) { out.kind = 'foul'; keep(); return end(Math.min(2.2, f.pts.length * DT)); }
    if (c && c.air) { // 뜬공
      out.kind = f.foul ? 'foulfly' : h.la < 14 ? 'liner' : 'fly'; out.outs = 1; me.out = 1; go(me, 1); ev.push({ t: c.t, k: 'catch', pos: c.pos }); let t = c.t + 0.8;
      if (st.outs < 2 && !f.foul) for (const q of R.slice().sort((a, b) => b.from - a.from)) { const nx = q.from + 1, d = hy(c.at[0] - BASE[nx][0], c.at[1] - BASE[nx][1]), ta = c.t + 0.08 + B / legs(q.b), th = c.t + 0.85 + d / THROW + (d > 70 ? 0.35 : 0) + r() * 0.3; if (nx < 3 || (nx === 3 && R.some((x) => x !== q && x.from === 3 && !x.home)) || d < 45 || ta > th - 0.12) continue; q.p.seg.push({ t0: c.t + 0.08, t1: ta, to: nx }); q.to = nx; if (nx === 4) { score(q, ta); ev.push({ t: c.t + 0.7, k: 'throw', from: c.at, to: 4, t1: th }); out.sac = 1; } t = Math.max(t, ta, nx === 4 ? th : 0); }
      keep(); ev.sort((a, b) => a.t - b.t); return end(t + 0.5);
    }
    if (!c) { out.kind = 'h2'; }
    const got = c || { t: f.pts.length * DT, at: [f.pts.at(-1)[0], f.pts.at(-1)[2]], pos: 'CF' }, dirt = hy(...got.at) < 43 && !OUTF[got.pos], quick = (got.dive ? 1.35 : 0.72) + r() * 0.12;
    const forced = [me]; for (let b = 1; b <= 3 && R.some((q) => q.from === b); b++) forced.push(R.find((q) => q.from === b)); const ba = (k) => BASE[k], th = (at, k, t) => { const d = hy(at[0] - ba(k)[0], at[1] - ba(k)[1]), own = t + Math.max(0.05, d / 5.8 - 0.35), fly = t + quick + d / THROW; return own < fly ? { t1: own, own: 1 } : { t1: fly, own: 0 }; };
    ev.push({ t: got.t, k: 'field', pos: got.pos, dive: got.dive });
    if (f.over === 2) { out.kind = 'h2'; for (const q of all.sort((a, b) => b.from - a.from)) { const to = Math.min(4, q.from + 2); go(q, to); if (to === 4) score(q, arrive(q, 4)); } keep(); out.on[1] = me.b; return end(5); }
    if (dirt) { // 내야 땅볼
      const pick = (q) => { const k = q.from + 1, x = th(got.at, k, got.t), a = arrive(q, k); return { q, k, ...x, a, gap: a - x.t1 }; }, L = forced.map(pick).filter((o) => o.gap > 0); let first = null, dp = null;
      if (L.length) { if (st.outs < 2 && forced.length > 1) for (const o of L.filter((v) => v.k > 1)) { const rel = o.t1 + 0.62 + hy(ba(o.k)[0] - ba(1)[0], ba(o.k)[1] - ba(1)[1]) / THROW, a = arrive(me, 1); if (rel < a && (!dp || o.k === 2)) dp = { o, rel }; } first = dp ? dp.o : st.outs === 2 ? L.reduce((a, b) => (b.gap > a.gap ? b : a)) : L.filter((v) => v.gap > 0.25).sort((a, b) => b.k - a.k)[0] || L[0]; }
      const three = () => st.outs + out.outs >= 3; let t = got.t + quick;
      if (first) { if (!first.own) ev.push({ t: got.t + quick, k: 'throw', from: got.at, to: first.k, t1: first.t1 }); first.q.out = 1; out.outs++; ev.push({ t: first.t1, k: 'out', b: first.q.b, base: first.k }); t = first.t1; if (dp) { ev.push({ t: first.t1 + 0.5, k: 'throw', from: ba(first.k), to: 1, t1: dp.rel }); me.out = 1; out.outs++; ev.push({ t: dp.rel, k: 'out', b: me.b, base: 1 }); t = dp.rel; } } else { const x = th(got.at, 1, got.t); ev.push({ t: got.t + quick, k: 'throw', from: got.at, to: 1, t1: Math.max(x.t1, got.t + quick + 0.3) }); }
      out.kind = dp ? 'dp' : first ? (first.q === me ? 'ground' : 'force') : 'h1'; if (!first) out.infield = 1;
      for (const q of all) { const f1 = forced.includes(q); if (f1) go(q, q.from + 1); else if (q.from === 2 && got.at[0] > 2 && !R.some((x) => x.from === 3) && !three()) go(q, 3); else if (q.from === 3 && st.outs + out.outs < 3 && !first) { const a = arrive(q, 4); if (a < got.t + quick + 0.9) go(q, 4); } if (q.to) t = Math.max(t, arrive(q, q.to)); }
      if (!three() || (first && first.q !== me && dp && false)) for (const q of all) if (!q.out && q.to === 4) score(q, arrive(q, 4)); keep(); if (!me.out) out.on[0] = me.b; ev.sort((a, b) => a.t - b.t); return end(t + 0.6);
    }
    // 외야로 빠진 안타: 앞선 주자부터, 공보다 먼저 닿을 만큼 달려요
    const back = (k) => { const d = hy(got.at[0] - ba(k)[0], got.at[1] - ba(k)[1]); return got.t + quick + 0.15 + d / THROW + (d > 62 ? 0.55 : 0); }; let cap = 5, tmax = 0, tag = null; const order = all.slice().sort((a, b) => b.from - a.from);
    order.forEach((q, i) => { const behind = order.length - 1 - i, nerve = 0.22 - r() * 0.34 - (st.outs === 2 ? 0.12 : 0); let to = q.from + 1; while (to < 4 && to + 1 < cap && to + 1 - q.from <= 3 && arrive(q, to + 1) < back(to + 1) - nerve) to++; to = Math.min(to, 4, cap - 1); to = Math.max(to, q.from + 1); go(q, to); const a = arrive(q, to); q.a = a; if (to < 4) cap = to; else cap = 5; tmax = Math.max(tmax, a); if (!tag && to - q.from > 1 && a > back(to)) tag = q; void behind; });
    const aimq = tag || order.filter((q) => q.to - q.from > 1).sort((a, b) => (a.a - back(a.to)) - (b.a - back(b.to))).pop() || me, tb = back(aimq.to); ev.push({ t: got.t + quick, k: 'throw', from: got.at, to: aimq.to, t1: tb }); if (tag) { tag.out = 1; out.outs++; ev.push({ t: Math.max(tb, tag.a - 0.12), k: 'out', b: tag.b, base: tag.to, tag: 1 }); }
    const three = st.outs + out.outs >= 3; for (const q of order) if (!q.out && q.to === 4 && !(three && q.a > tb)) score(q, q.a);
    out.kind = 'h' + (me.to === 4 ? (me.out ? 3 : 4) : me.out ? Math.max(1, me.to - 1) : me.to); keep(); if (!me.out && !me.home) out.on[me.to - 1] = me.b; ev.sort((a, b) => a.t - b.t); return end(Math.max(tmax, tb) + 0.6);
  }

  // ----- 로봇 -----
  function aiPitch(g, r) { // 볼카운트를 보고 구종과 자리를 골라요
    const L = LV[g.lv], two = g.s === 2, need = g.b === 3, type = need ? (r() < 0.7 ? 'fast' : 'change') : r() < 0.42 ? 'fast' : PK[1 + Math.floor(r() * 3)], bad = !need && r() < (two ? 0.5 : 0.34), sx = r() < 0.5 ? -1 : 1, edge = 0.35 + L.arm * 0.28; let x = sx * ZONE.x * (edge * (0.5 + r() * 0.7)), y = ZONE.y0 + (ZONE.y1 - ZONE.y0) * (r() < 0.6 ? 0.12 + r() * 0.35 : 0.55 + r() * 0.4); if (bad) { if (type === 'fast') y = ZONE.y1 + 0.13; else if (type === 'slider') { x = ZONE.x + 0.14; y = 0.55; } else y = ZONE.y0 - 0.16; } if (need) { x *= 0.5; } return { type, want: [x, y], miss: 0.12 - L.arm * 0.025 };
  }
  function aiBat(g, p, bat, r) { // 칠지 말지, 어디에 대고 언제 휘두를지. 안 치면 null
    const L = LV[g.lv], z = inZone(p.at), sk = L.bat, eye = (bat.con - 5) * 0.012, off = Math.max(Math.abs(p.at[0]) - ZONE.x, ZONE.y0 - p.at[1], p.at[1] - ZONE.y1); let go = z ? 0.55 + (g.s === 2 ? 0.33 : 0) + eye : Math.max(0.02, 0.34 - off * 2 - sk * 0.07 + (g.s === 2 ? 0.14 : 0)); if (g.b === 3 && g.s < 2) go *= 0.55; if (r() > go) return null;
    const fool = (p.type === 'fast' ? 1 : 1.3) * (g.last && g.last !== p.type ? 1.15 : 0.92), e = 0.088 / (0.45 + sk * 0.55) * (1.25 - bat.con * 0.035) * fool; return { aim: [p.at[0] + gauss(r) * e * 1.4, p.at[1] + gauss(r) * e - 0.012], late: gauss(r) * 0.046 / (0.5 + sk * 0.5) * fool * Math.sqrt(p.slow) };
  }

  // ----- 경기 진행 -----
  function game(o) { return { inn: 1, bot: 0, outs: 0, b: 0, s: 0, on: [null, null, null], score: [0, 0], line: [[], []], hits: [0, 0], bi: [0, 0], pc: [0, 0], teams: o.teams, lv: o.lv ?? 1, max: o.max || 3, over: null, last: '', log: [], bx: [{}, {}] }; } // teams[0]이 먼저 공격(초), teams[1]이 말
  const atBat = (g) => g.bot, batter = (g) => g.teams[g.bot].bat[g.bi[g.bot] % 9], fielding = (g) => g.teams[1 - g.bot];
  const box = (g, b) => (g.bx[g.bot][b.i] = g.bx[g.bot][b.i] || { ab: 0, h: 0, hr: 0, rbi: 0, k: 0, bb: 0 });
  const endBat = (g) => { g.b = g.s = 0; g.bi[g.bot]++; g.last = ''; };
  function addRuns(g, n) { if (!n) return; g.score[g.bot] += n; g.line[g.bot][g.inn - 1] = (g.line[g.bot][g.inn - 1] || 0) + n; }
  function flip(g) { // 공수 교대. 돌려주는 값: 교대했으면 'side', 끝났으면 'end'
    if (g.line[g.bot][g.inn - 1] == null) g.line[g.bot][g.inn - 1] = 0; g.outs = g.b = g.s = 0; g.on = [null, null, null]; g.last = '';
    if (!g.bot) { g.bot = 1; if (g.inn >= g.max && g.score[1] > g.score[0]) return done(g); } else { if (g.inn >= g.max && (g.score[0] !== g.score[1] || g.inn >= g.max + 2)) return done(g); g.bot = 0; g.inn++; }
    if (g.inn > g.max) g.on[1] = g.teams[g.bot].bat[(g.bi[g.bot] + 8) % 9]; return 'side'; // 연장은 2루에 주자를 두고 시작해요
  }
  const done = (g) => { g.over = { win: g.score[0] === g.score[1] ? -1 : g.score[0] > g.score[1] ? 0 : 1 }; return 'end'; };
  // 공 하나의 결과를 경기에 적어요. sw: { aim, late } 또는 null
  function resolve(g, p, sw, r, win = 1) {
    const bat = batter(g), R = { p, sw, bat, k: '', bot: g.bot, inn: g.inn }; g.pc[1 - g.bot]++; g.last = p.type; let fin = false;
    if (!sw) { if (inZone(p.at)) { g.s++; R.k = 'look'; } else { g.b++; R.k = 'ball'; } }
    else { const c = R.c = contact(bat, p, sw.aim, sw.late, win, r); if (c.miss) { g.s++; R.k = 'miss'; } else { const q = R.play = play(c, { outs: g.outs, on: g.on, bat }, r); if (q.kind === 'foul') { R.k = 'foul'; if (g.s < 2) g.s++; } else { R.k = 'play'; fin = true; const x = box(g, bat), hit = /^h[r1-4]/.test(q.kind); if (!q.sac) x.ab++; if (hit) { x.h++; g.hits[g.bot]++; } if (q.kind === 'hr') x.hr++; x.rbi += q.kind === 'dp' ? 0 : q.runs; g.outs += q.outs; g.on = g.outs >= 3 ? [null, null, null] : q.on; addRuns(g, q.runs); R.runs = q.runs; endBat(g); } } }
    if (g.s >= 3) { const x = box(g, bat); x.ab++; x.k++; R.so = 1; g.outs++; endBat(g); fin = true; }
    if (g.b >= 4) { const x = box(g, bat); x.bb++; R.bb = 1; let c = bat; for (let i = 0; i < 3 && c; i++) { const n = g.on[i]; g.on[i] = c; c = n; } if (c) { addRuns(g, 1); x.rbi++; R.runs = 1; } endBat(g); fin = true; }
    R.fin = fin; if (g.bot && g.inn >= g.max && g.score[1] > g.score[0]) { if (g.line[1][g.inn - 1] == null) g.line[1][g.inn - 1] = 0; R.next = done(g); R.walkoff = 1; } else if (g.outs >= 3) R.next = flip(g); return R;
  }
  // 도루: 던지는 순간 뛰어요. base = 지금 있는 베이스(1·2). 빠를수록, 공이 느릴수록 잘 돼요
  const canSteal = (g, base) => (base === 1 || base === 2) && !!g.on[base - 1] && !g.on[base] && g.outs < 3;
  function steal(g, base, p, r) { const b = g.on[base - 1], run = (B - 4.2) / legs(b) + 0.18, arm = p.dur / p.slow + 0.85 + (base === 1 ? 38.8 : 27.4) / 36 + 0.3 + gauss(r) * 0.22 + (base === 2 ? 0.25 : 0), ok = run < arm; g.on[base - 1] = null; if (ok) g.on[base] = b; else g.outs++; return { ok, b, base, run, arm, next: g.outs >= 3 ? flip(g) : '' }; }
  // 로봇끼리 한 공 (수비를 건너뛸 때와 시험할 때 써요)
  function auto(g, r) { const L = LV[g.lv], a = aiPitch(g, r), t = fielding(g).pit, p = pitch(a.type, a.want, a.miss, t.v, L.slow, r); return resolve(g, p, aiBat(g, p, batter(g), r), r, L.win); }
  return { PITCH, PK, LV, TEAMS, POS, POSN, ZONE, BASE, B, S, MOUND, REL, WALL, HOMEPOS, DT, fence, cl, rng, gauss, pitch, ballAt, inZone, reach, windowOf, contact, flight, play, legs, aiPitch, aiBat, game, batter, fielding, atBat, resolve, canSteal, steal, auto, flip, box };
});
