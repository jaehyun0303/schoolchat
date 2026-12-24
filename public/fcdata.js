'use strict';
// 디톡 일레븐: 선수, 팀 능력, 케미, 선수팩, 강화, 값, 리그 규칙 (브라우저와 서버가 같이 써요)
(function (root, make) { if (typeof module === 'object') { let P = null; try { P = require('./fcplayers.js'); } catch { /* 자료를 만드는 중 */ } module.exports = make(P, () => require('./fcsim.js').FORMS); } else root.FcData = make(root.FcPlayers, () => root.FcSim.FORMS); })(typeof self !== 'undefined' ? self : this, (P, forms) => {
  const SKIN = ['#f3cdb4', '#ecc0a2', '#dfae8b', '#e3b591', '#b98260', '#9a6848', '#6d4530', '#543426'], HAIR = ['#17110e', '#2f1f15', '#5a3a22', '#7d5a36', '#d6b06a', '#9b4a26'], cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const W = { ST: [2.2, 4.6, 1, 2, 0, 0.9], LW: [2.8, 2.6, 1.8, 3.4, 0, 0.3], CAM: [1.4, 2.4, 3.2, 3.2, 0.2, 0.5], CM: [1, 1.4, 3.6, 2.6, 1.7, 1.2], CDM: [0.7, 0.4, 2.7, 1.5, 3.9, 2], LB: [2.2, 0.3, 2, 1.7, 3.4, 1.4], CB: [1, 0, 0.9, 0.5, 5.4, 2.8] }; W.RW = W.LW; W.LM = W.RM = [2.2, 1.8, 2.8, 3, 0.8, 0.5]; W.RB = W.LB;
  // 포지션마다 중요한 능력이 달라요
  const ovr = (p, pos = p.pos) => { const s = p.s; if (pos === 'GK') return p.pos === 'GK' ? s.gk : 25; if (p.pos === 'GK') return 25; const w = W[pos], v = [s.pac, s.sho, s.pas, s.dri, s.def, s.phy]; return Math.round(v.reduce((a, x, i) => a + x * w[i], 0) / w.reduce((a, x) => a + x, 0) + 1.5); };
  if (!P) return { ovr };
  const PL = P.RAW.split('\n').map((l, id) => { const [name, back, nat, ps, num, h, st, club, lg, lk, caps, goals, by] = l.split('|'), S = st.split(' ').map(Number), c = lk.slice(-3), p = { id, name, back, nat, pos: ps.split('/')[0], alt: ps.split('/'), num: +num, h: +h, s: { pac: S[0], sho: S[1], pas: S[2], dri: S[3], def: S[4], phy: S[5], gk: S[6] }, club, lg, caps: +caps, goals: +goals, by: +by, look: { style: lk.slice(0, -3), skin: SKIN[c[0]], hair: HAIR[c[1]], beard: c[2] / 10, h: +h } }; p.o = ovr(p); return p; });
  const BY = new Map(PL.map((p) => [p.name, p])), NAT = P.NAT;

  // ---------- 등급과 값 ----------
  const TIER = [{ k: 'n', n: '브론즈', min: 0 }, { k: 's', n: '실버', min: 74 }, { k: 'g', n: '골드', min: 79 }, { k: 'e', n: '스타', min: 84 }, { k: 'w', n: '월드클래스', min: 88 }], tier = (o) => { let t = 0; TIER.forEach((x, i) => { if (o >= x.min) t = i; }); return t; };
  const UP = [0, 1, 2, 4, 6, 9], MAXE = 5, upPct = [90, 70, 50, 35, 20], ovrOf = (c) => PL[c.p].o + UP[c.e || 0];
  const nice = (v) => { const k = v < 1000 ? 10 : v < 10000 ? 50 : 500; return Math.max(10, Math.round(v / k) * k); }, value = (c) => nice(400 * Math.exp((PL[c.p].o - 75) * 0.27) * (1 + [0, 0.25, 0.6, 1.4, 2.8, 5][c.e || 0])), quick = (c) => Math.max(10, Math.round(value(c) * 0.17 / 10) * 10), range = (c) => [nice(value(c) * 0.3), nice(value(c) * 6)];
  // 강화: 재료로 넣은 선수의 능력치가 비슷하거나 높을수록 잘 돼요. 실패해도 선수는 그대로예요
  const upCost = (c) => nice(value({ p: c.p, e: 0 }) * 0.08 * ((c.e || 0) + 1)), upChance = (c, mats, luck = 0) => (c.e || 0) >= MAXE || !mats.length ? 0 : cl(Math.round(mats.reduce((a, m) => a + upPct[c.e || 0] / 2 * cl(1 + (ovrOf(m) - PL[c.p].o) * 0.12, 0.08, 1.7), 0) + luck), 1, 100);

  // ---------- 선수팩 (확률은 백 명에 몇 명) ----------
  const PACK = {
    b: { n: '스카우트 팩', c: 600, k: 4, w: [50, 38, 11, 0.95, 0.05], min: 0, d: '새 선수 4명' },
    g: { n: '프리미엄 팩', c: 2000, k: 5, w: [0, 55, 36, 8, 1], min: 2, pity: 30, d: '선수 5명, 골드 이상 1명 확정' },
    w: { n: '월드 스타 팩', c: 6000, k: 5, w: [0, 20, 55, 21, 4], min: 3, pity: 10, d: '선수 5명, 스타 이상 1명 확정' }
  };
  const POOL = TIER.map((_, i) => PL.filter((p) => tier(p.o) === i)), draw = (t, rnd) => ({ p: POOL[t][Math.floor(rnd() * POOL[t].length)].id, e: 0 });
  function roll(k, club, rnd) { const K = PACK[k], out = []; for (let i = 0; i < K.k; i++) { let r = rnd() * K.w.reduce((a, x) => a + x, 0), t = 0; while (t < 4 && (r -= K.w[t]) >= 0) t++; out.push(t); }
    if (Math.max(...out) < K.min) out[0] = K.min; if (K.pity) { club.pity = club.pity || {}; const n = (club.pity[k] || 0) + 1; if (n >= K.pity && !out.includes(4)) out[0] = 4; club.pity[k] = out.includes(4) ? 0 : n; } return out.map((t) => draw(t, rnd)); }

  // ---------- 자리와 케미 ----------
  const NEAR = { LB: ['RB', 'LM', 'CB'], RB: ['LB', 'RM', 'CB'], CB: ['CDM', 'LB', 'RB'], CDM: ['CM', 'CB'], CM: ['CDM', 'CAM', 'LM', 'RM'], CAM: ['CM', 'ST', 'LW', 'RW', 'LM', 'RM'], LW: ['LM', 'RW', 'ST', 'CAM'], RW: ['RM', 'LW', 'ST', 'CAM'], LM: ['LW', 'RM', 'LB', 'CM'], RM: ['RW', 'LM', 'RB', 'CM'], ST: ['LW', 'RW', 'CAM'], GK: [] };
  const same = (p, pos) => p.alt.includes(pos) || (pos === 'LM' && p.alt.includes('LW')) || (pos === 'RM' && p.alt.includes('RW')), fit = (p, pos) => ((p.pos === 'GK') !== (pos === 'GK') ? 2 : same(p, pos) ? 0 : (NEAR[pos] || []).some((q) => p.alt.includes(q)) ? 1 : 2);
  const STEP = [['club', '소속팀', [2, 4, 7]], ['nat', '나라', [2, 5, 8]], ['lg', '리그', [3, 5, 8]]];
  function chem(form, ps) { const F = forms()[form], ok = ps.map((p, i) => !!p && fit(p, F[i][0]) === 0), cnt = STEP.map(([k]) => { const m = {}; ps.forEach((p, i) => { if (ok[i]) m[p[k]] = (m[p[k]] || 0) + 1; }); return m; }); const each = ps.map((p, i) => (ok[i] ? Math.min(3, STEP.reduce((a, [k, , T], j) => a + T.filter((x) => cnt[j][p[k]] >= x).length, 0)) : 0)); return { each, sum: each.reduce((a, x) => a + x, 0), cnt }; }
  // 카드 → 경기에서 뛰는 선수 (강화 + 케미 - 낯선 자리)
  const boost = (p, d) => ({ ...p, s: Object.fromEntries(Object.entries(p.s).map(([k, v]) => [k, k === 'gk' && p.pos !== 'GK' ? v : cl(v + d, 15, 99)])) });
  function lineup(form, cards) { const F = forms()[form], ps = cards.map((c) => (c ? PL[c.p] : null)), C = chem(form, ps); const pl = cards.map((c, i) => { if (!c) return null; const f = fit(ps[i], F[i][0]), d = UP[c.e || 0] + C.each[i] - [0, 4, 14][f], q = boost(ps[i], d); q.show = cl(ovr(ps[i], f === 2 ? ps[i].pos : F[i][0] === 'GK' ? 'GK' : ps[i].pos) + d, 20, 99); q.e = c.e || 0; q.chem = C.each[i]; q.fit = f; return q; }); return { pl, chem: C, ovr: Math.round(pl.reduce((a, p) => a + (p ? p.show : 20), 0) / 11) }; }
  // 가진 선수로 가장 좋은 열한 명
  function best(form, cards) { const F = forms()[form], used = new Set(), out = Array(11).fill(null), L = [...cards].sort((a, b) => ovrOf(b) - ovrOf(a)); for (const lv of [0, 1, 2]) F.forEach(([pos], i) => { if (out[i]) return; const c = L.find((x) => !used.has(x.i) && !out.some((o) => o && o.p === x.p) && fit(PL[x.p], pos) <= lv && (lv < 2 || (PL[x.p].pos === 'GK') === (pos === 'GK'))); if (c) { used.add(c.i); out[i] = c; } }); return out; }

  // ---------- 리그 ----------
  const DIV = Array.from({ length: 10 }, (_, i) => { const d = i + 1, o = [89, 87, 85, 83, 81, 79, 77, 74, 71, 68][i]; return { d, o, lv: d <= 1 ? 4 : d <= 3 ? 3 : d <= 7 ? 2 : 1, up: 18, keep: 9, prize: [12000, 9000, 7500, 6200, 5200, 4300, 3500, 2800, 2200, 1700][i], n: d === 1 ? '챔피언십' : `${d}부 리그` }; }), GAMES = 10;
  const HALF = { 90: 0.7, 150: 1, 240: 1.4 }, reward = (w, gf, half, lv, league) => Math.round((w === 2 ? 420 : w === 1 ? 220 : 130) * (HALF[half] || 1) * (0.8 + lv * 0.12) * (league ? 1.25 : 1) / 10) * 10 + Math.min(5, gf) * 30;
  const QUEST = [{ k: 'play', n: '경기 한 판 끝내기', at: 1, c: 400 }, { k: 'goal', n: '골 3개 넣기', at: 3, c: 500 }, { k: 'win', n: '두 번 이기기', at: 2, c: 900 }];

  // ---------- 유니폼과 엠블럼 ----------
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) / 255; }, dark = (h, k) => '#' + [16, 8, 0].map((s) => Math.round((parseInt(h.slice(1), 16) >> s & 255) * k).toString(16).padStart(2, '0')).join('');
  const kitOf = (c) => { const n = lum(c.a) > 0.6 ? '#141821' : '#ffffff', g = lum(c.a) > 0.35 && lum(c.a) < 0.75 ? '#16a05d' : '#f4c20d'; return { a: c.a, b: c.b, s: c.s || c.b, k: c.a, n, pat: c.pat || 0, gk: { a: g, b: '#141821', s: '#141821', k: g, n: lum(g) > 0.6 ? '#141821' : '#ffffff' } }; };
  const far = (a, b) => { const f = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, x = f(a), y = f(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  // 옷 색이 비슷하면 상대가 원정 유니폼을 입어요
  const away = (home, k) => (far(home.a, k.a) > 120 ? k : { ...k, ...(lum(home.a) > 0.5 ? { a: '#1d2433', b: '#ffffff', s: '#1d2433', k: '#1d2433', n: '#ffffff', pat: 0 } : { a: '#f5f6fa', b: '#1d2433', s: '#f5f6fa', k: '#f5f6fa', n: '#141821', pat: 0 }) });
  const CREST = { shape: 5, mark: 10 }, HEX = /^#[0-9a-f]{6}$/;

  // ---------- 친선 경기 팀 ----------
  const NK = { kr: ['#d81e34', '#141821', 'KOR', '4-2-3-1'], br: ['#ffd800', '#1d5fc4', 'BRA', '4-3-3'], fr: ['#1c2f6e', '#ffffff', 'FRA', '4-2-3-1'], es: ['#c8102e', '#f4c20d', 'ESP', '4-3-3'], 'gb-eng': ['#f7f8fc', '#1b2f7a', 'ENG', '4-2-3-1'], pt: ['#b3122a', '#0b6b3a', 'POR', '4-3-3'], ar: ['#8fc7ee', '#ffffff', 'ARG', '4-4-2'], de: ['#f7f8fc', '#141821', 'GER', '4-2-3-1'], nl: ['#f36c21', '#141821', 'NED', '4-3-3'], jp: ['#1d3f9c', '#ffffff', 'JPN', '3-5-2'] };
  const TEAMS = [...Object.entries(NK).map(([k, [a, b, tag, form]]) => ({ id: k, name: NAT[k], tag, form, kit: kitOf({ a, b, pat: k === 'ar' ? 1 : 0 }), xi: best(form, PL.filter((p) => p.nat === k).map((p) => ({ i: p.id, p: p.id, e: 0 }))).map((c) => c && c.p) })), { id: 'wd', name: '월드 일레븐', tag: 'WLD', form: '4-3-3', kit: kitOf({ a: '#f7f8fc', b: '#2456d6', pat: 3 }), xi: best('4-3-3', PL.map((p) => ({ i: p.id, p: p.id, e: 0 }))).map((c) => c.p) }];
  const team = (id) => { const T = TEAMS.find((t) => t.id === id) || TEAMS[0], L = lineup(T.form, T.xi.map((p) => ({ p, e: 0 }))); return { ...T, players: L.pl, ovr: Math.round(T.xi.reduce((a, p) => a + PL[p].o, 0) / 11) }; };
  // 컴퓨터 구단: 원하는 세기에 맞춰서
  const CA = ['푸른', '붉은', '황금', '검은', '하얀', '번개', '새벽', '태양', '은하', '바람', '강철', '무지개'], CB2 = ['호랑이', '독수리', '늑대', '고래', '사자', '유니콘', '돌고래', '까치', '치타', '여우', '부엉이', '상어'], CC = ['#d81e34', '#1c4fc4', '#0f8a4f', '#f4b60d', '#6a2fc0', '#141821', '#f7f8fc', '#e8641b', '#12a5b8', '#8c1535'];
  function rival(target, rnd) { const pick = (l) => l[Math.floor(rnd() * l.length)], form = pick(Object.keys(forms())), used = new Set(); const ps = forms()[form].map(([pos]) => { const l = PL.filter((p) => !used.has(p.id) && fit(p, pos) === 0).sort((x, y) => Math.abs(x.o - target) - Math.abs(y.o - target)).slice(0, 7), p = pick(l); used.add(p.id); return p; }); const av = ps.reduce((a, p) => a + p.o, 0) / 11, d = cl(Math.round(target - av), -8, 6), a = pick(CC); let b = pick(CC); while (b === a) b = pick(CC);
    return { name: `${pick(CA)} ${pick(CB2)}`, form, ids: ps.map((p) => p.id), d, crest: { shape: Math.floor(rnd() * 5), mark: Math.floor(rnd() * 10), a, b }, kit: { a, b, s: b, pat: Math.floor(rnd() * 6) }, ovr: Math.round(av + d) }; }
  const rivalTeam = (r) => { const L = lineup(r.form, r.ids.map((p) => ({ p, e: 0 }))); return { name: r.name, tag: r.name.replace(/\s/g, '').slice(0, 3), form: r.form, kit: kitOf(r.kit), crest: r.crest, ovr: r.ovr, players: L.pl.map((p) => { const q = boost(PL[p.id], r.d); q.show = PL[p.id].o + r.d; return q; }) }; };
  return { PL, BY, NAT, TEAMS, team, ovr, TIER, tier, UP, MAXE, ovrOf, value, quick, range, upCost, upChance, PACK, POOL, roll, draw, fit, chem, lineup, best, STEP, DIV, GAMES, HALF, reward, QUEST, kitOf, away, CREST, HEX, rival, rivalTeam, boost };
});
