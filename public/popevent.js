'use strict';
/* 🦊💣 디톡 팡팡 이벤트 "악마와 신" — 서버와 화면이 같이 쓰는 규칙: 기간, 뽑기 확률, 퀘스트
   여우폭탄 구슬은 퀘스트와 보스 레이드로만 얻어요. 돈으로는 살 수 없어요. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./popmap.js')); else root.PopEvent = make(root.PopMap); })(this, (P) => {
  const DAY = 864e5, ID = 'gods1', NAME = '악마와 신', DAYS = 21, START = Date.parse('2026-12-23T00:00:00+09:00');
  const ART = '/pop/gods_banner.webp'; // 배너 사진 주소 (예: '/pop/gods_banner.webp'). 비어 있으면 레제와 시부키 모습으로 그려요
  const COST = 100, GOAL = 150, PICKS = ['bang', 'shibuki'];
  const RAID = { b: 200, n: 3 }; // 보스 레이드에 성공하면 하루 n번까지 구슬 b개
  // 뽑기 한 번에 나올 확률(%). 전설은 레제와 시부키만 나와요. 더하면 꼭 100
  const RATE = [49.55, 28, 13.55, 6, 2, 0.9], LEG = { bang: 0.3, shibuki: 0.6 };
  const DUP = [8, 12, 18, 28, 60, 200]; // 이미 있는 팡이가 나오면 받는 파워 포인트. 넘치는 만큼은 코인(2배)으로

  // ----- 퀘스트: k = 세는 것, n = 목표, b = 구슬 -----
  // 더하기 win kill dmg sup best sv pw w:모드 r:역할 raid play … / 최고 기록 mk md str mf / 가짓수 sm sf
  const q = (id, t, k, n, b) => ({ id, t, k, n, b }), M = P.MODES;
  const A = [['a1', '경기에서 5번 이기기', 'win', 5], ['a2', '서로 다른 모드 3가지에서 이기기', 'sm', 3], ['a3', '팀 경기에서 최고의 팡이 2번 되기', 'best', 2]];
  const B = [['b1', '상대 35명 쓰러뜨리기', 'kill', 35], ['b2', '피해 150,000 주기', 'dmg', 150000], ['b3', '한 판에 상대 10명 쓰러뜨리기', 'mk', 10]];
  const C = [['c1', '필살기 18번 쓰기', 'sup', 18], ['c2', '살아남기에서 3등 안에 3번 들기', 'sv', 3], ['c3', '서로 다른 팡이 2명으로 이기기', 'sf', 2]];
  const daily = (d) => [q(...A[d % 3], 80), q(...B[(d + Math.floor(d / 3)) % 3], 80), q(...C[(d + 1 + 2 * Math.floor(d / 3)) % 3], 80), q('d5', '보스 레이드 성공하기', 'raid', 1, 80), q('d6', '경기 6번 하기', 'play', 6, 80), q('d4', '오늘의 퀘스트 5개 모두 깨기', 'dq', 5, 200)];
  const W = [
    [['w1', '경기에서 25번 이기기', 'win', 25], ['w2', '상대 200명 쓰러뜨리기', 'kill', 200], ['w3', '피해 1,000,000 주기', 'dmg', 1e6], ['w4', '오늘의 퀘스트를 모두 깬 날 5일', 'da', 5], ['w5', '보스 레이드 12번 성공하기', 'raid', 12], ['w6', '경기 45번 하기', 'play', 45]],
    [['w1', '서로 다른 모드 7가지에서 이기기', 'sm', 7], ['w2', '필살기 130번 쓰기', 'sup', 130], ['w3', '팀 경기에서 최고의 팡이 12번 되기', 'best', 12], ['w4', '오늘의 퀘스트를 모두 깬 날 5일', 'da', 5], ['w5', '보스 레이드 15번 성공하기', 'raid', 15], ['w6', '경기 45번 하기', 'play', 45]]
  ].map((l) => l.map((x) => q(...x, 500))), weekly = (w) => W[w % W.length];
  const num = (n) => n.toLocaleString('en-US'), many = (k, ns, t) => ns.map((n) => [k + '_' + n, t(num(n)), k, n]);
  const ONE = [
    ['모두 더해서', [...many('kill', [300, 700, 1200], (n) => `상대 ${n}명 쓰러뜨리기`), ...many('win', [40, 80, 120], (n) => `경기에서 ${n}번 이기기`), ...many('dmg', [2e6, 5e6, 9e6], (n) => `피해 ${n} 주기`), ...many('sup', [250, 600], (n) => `필살기 ${n}번 쓰기`), ...many('gad', [200], (n) => `가젯 ${n}번 쓰기`), ...many('best', [25, 60], (n) => `최고의 팡이 ${n}번 되기`)]],
    ['한 판의 기록', [...many('mk', [15, 20, 25], (n) => `한 판에 상대 ${n}명 쓰러뜨리기`), ...many('md', [80000, 120000, 180000], (n) => `한 판에 피해 ${n} 주기`), ...many('str', [5, 8, 12], (n) => `${n}번 이어서 이기기`), ...many('mf', [8, 15], (n) => `한 번도 안 쓰러지고 ${n}명 쓰러뜨리며 이기기`)]],
    ['모드 달인', Object.keys(M).flatMap((m) => many('w:' + m, [12, 30], (n) => `${M[m].name}에서 ${n}번 이기기`))],
    ['특별한 승리', [['shb', '팡팡 축구에서 한 골도 안 먹고 10번 이기기', 'x:ball', 10], ['shz', '구역 차지에서 상대를 10점 아래로 막고 5번 이기기', 'x:zone', 5], ['shs', '별 사냥에서 별 15개 넘게 앞서며 5번 이기기', 'x:star', 5], ['shf', '우리 금고를 80% 넘게 지키고 5번 이기기', 'x:safe', 5], ...many('k1:solo', [5, 15], (n) => `혼자 살아남기에서 1등 ${n}번`), ...many('k1:duo', [5, 15], (n) => `둘이 살아남기에서 1등 ${n}번`), ['sk', '혼자 살아남기에서 6명 넘게 쓰러뜨리고 1등', 'x:solo', 1]]],
    ['여러 팡이', [...['사수', '돌격', '탱커', '던지기', '저격', '지원', '암살'].flatMap((r) => many('r:' + r, [15], (n) => `${r} 팡이로 ${n}번 이기기`)), ...many('sf', [6, 10, 15], (n) => `서로 다른 팡이 ${n}명으로 이기기`)]],
    ['보스 레이드', [...many('raid', [5, 20, 40], (n) => `보스 레이드 ${n}번 성공하기`), ['rn', '한 번도 안 쓰러지고 보스 레이드 5번 성공하기', 'rn', 5], ['rb', '보스 레이드에서 최고의 팡이 10번 되기', 'rb', 10]]],
    ['함께', many('pw', [10, 30], (n) => `친구와 파티로 ${n}번 이기기`)]
  ].map(([name, l]) => ({ name, l: l.map((x) => q(...x, 100)) })), ones = ONE.flatMap((g) => g.l);

  // ----- 저장 (p.ev) -----
  const at = (now, start = START) => { const t = now - start; return t >= 0 && t < DAYS * DAY ? { d: Math.floor(t / DAY), w: Math.floor(t / DAY / 7), left: DAYS * DAY - t } : null; };
  function sync(p, T) { // 날이나 주가 바뀌면 그 퀘스트만 처음부터
    if (!T) return null; let e = p.ev; if (!e || e.id !== ID) e = p.ev = { id: ID, b: 0, n: 0, k: 0, s: {}, done: [], v: 2 };
    if (e.v !== 2) { // 보상이 커지기 전에 깬 퀘스트는 모자란 만큼 채워 줘요
      e.v = 2; const up = (L, o, was) => { for (const x of L) if (o && o.done.includes(x.id)) e.b += Math.max(0, x.b - was(x)); };
      up(ones, e, () => 50); if (e.d) { up(daily(e.d.i), e.d, (x) => (/^[ab]/.test(x.id) ? 15 : 20)); } if (e.w) up(weekly(e.w.i), e.w, () => 250);
    }
    if (!e.d || e.d.i !== T.d) e.d = { i: T.d, s: {}, done: [] }; if (!e.w || e.w.i !== T.w) e.w = { i: T.w, s: {}, done: [] }; return e;
  }
  const val = (s, k) => (Array.isArray(s[k]) ? s[k].length : s[k] || 0);
  // 경기 하나를 세요. r: { mode, win, kills, deaths, dealt, sup, gad, best, rank, f, party, score:[우리, 상대], safe }
  function count(p, T, r) {
    const e = sync(p, T); if (!e) return null; const md = M[r.mode], role = P.BY[r.f].role, add = { kill: r.kills, dmg: Math.round(r.dealt), sup: r.sup, gad: r.gad }, top = {}, set = {}, sc = r.score || [0, 0];
    add.play = 1; if (md.raid) { delete add.kill; delete add.dmg; if (r.win) { add.raid = 1; if (!r.deaths) add.rn = 1; if (r.best) add.rb = 1; } } else if (r.best) add.best = 1; if (md.surv && r.rank <= (md.team > 1 ? 2 : 3)) add.sv = 1; if (md.surv && r.rank === 1) { add['k1:' + r.mode] = 1; if (r.kills >= 6) add['x:' + r.mode] = 1; }
    if (r.win && !md.raid) { add.win = 1; add['w:' + r.mode] = 1; add['r:' + role] = 1; if (r.party) add.pw = 1; set.sm = r.mode; set.sf = r.f; if (!r.deaths) top.mf = r.kills; if ((r.mode === 'ball' && !sc[1]) || (r.mode === 'zone' && sc[1] < 10) || (r.mode === 'star' && sc[0] - sc[1] >= 15) || (r.mode === 'safe' && r.safe >= 0.8)) add['x:' + r.mode] = 1; }
    if (!md.raid) { e.run = r.win ? (e.run || 0) + 1 : 0; top.str = e.run; top.mk = r.kills; top.md = Math.round(r.dealt); }
    const got = []; let b = 0; if (md.raid && r.win && (e.d.r || 0) < RAID.n) { e.d.r = (e.d.r || 0) + 1; b += RAID.b; got.push({ t: `닥터둠을 쓰러뜨렸어요 (오늘 ${e.d.r}/${RAID.n})`, b: RAID.b }); } const pay = (L, o) => { for (const x of L) if (!o.done.includes(x.id) && val(o.s, x.k) >= x.n) { o.done.push(x.id); b += x.b; got.push({ t: x.t, b: x.b }); } };
    const tally = (L, o) => { const ks = new Set(L.map((x) => x.k)); for (const k in add) if (ks.has(k) && add[k]) o.s[k] = (o.s[k] || 0) + add[k]; for (const k in top) if (ks.has(k)) o.s[k] = Math.max(o.s[k] || 0, top[k]); for (const k in set) if (ks.has(k)) { const l = o.s[k] = o.s[k] || []; if (!l.includes(set[k])) l.push(set[k]); } pay(L, o); };
    const D = daily(T.d), was = e.d.done.length; tally(D, e.d); e.d.s.dq = e.d.done.filter((x) => x !== 'd4').length; pay(D, e.d);
    if (was < D.length && e.d.done.length === D.length) e.w.s.da = (e.w.s.da || 0) + 1; tally(weekly(T.w), e.w); tally(ones, e); e.b += b; return { b, got };
  }
  const canPick = (e) => !!e && Math.floor(e.n / GOAL) > e.k;
  const give = (p, f) => { // 새 팡이면 친구가 되고, 이미 있으면 파워 포인트
    const x = P.BY[f], o = p.f[f]; if (!o) { p.f[f] = { lv: 1, pp: 0, tr: 0 }; return { r: x.rar, f, nw: 1 }; }
    const room = Math.max(0, P.ppLeft(o) - o.pp), pp = Math.min(DUP[x.rar], room), c = (DUP[x.rar] - pp) * 2; o.pp += pp; p.coins += c; return { r: x.rar, f, pp, c };
  };
  function pull(p, n, rnd) {
    const e = p.ev, out = []; e.b -= COST * n; e.n += n;
    for (let i = 0; i < n; i++) {
      let v = rnd() * 100, r = 0; for (let k = 5; k >= 0; k--) { if (v < RATE[k]) { r = k; break; } v -= RATE[k]; }
      let f; if (r === 5) f = v < LEG.bang ? 'bang' : 'shibuki'; else { const l = P.F.filter((x) => x.rar === r); f = l[Math.min(l.length - 1, Math.floor(rnd() * l.length))].id; } out.push(give(p, f));
    }
    return out;
  }
  // ----- 다음 배너 예고: 날마다 들어와서 받는 출석 보상. 그날이 지나면 받을 수 없어요 -----
  // 재화는 p.life에 쌓이고, 이 이벤트가 끝나도 남아서 다음 배너에서 써요. FROM = 출석을 시작하는 D-며칠
  const NEXT = { ID: 'silence', LIFE: '압도하는 생명의 정수', FROM: 13, DAY: 1000, HERO: P.F.filter((x) => x.rar === 3).map((x) => x.id) };
  const dday = (T) => DAYS - 1 - T.d, gift = (d) => (d === 0 ? NEXT.DAY : d <= 3 ? 200 : 100); // 이벤트 마지막 날이 D-Day
  const nextOf = (p) => (p.nx && p.nx.id === NEXT.ID ? p.nx : (p.nx = { id: NEXT.ID, got: [] }));
  function claim(p, T, pick) { // 오늘 것만. D-Day는 정수(life)나 아직 없는 영웅 팡이 하나
    const d = dday(T), o = nextOf(p); if (d > NEXT.FROM) return '아직 출석 보상이 시작되지 않았어요.'; if (o.got.includes(d)) return '오늘 보상은 이미 받았어요.';
    let r; if (d === 0 && pick !== 'life') { if (!NEXT.HERO.includes(pick)) return '받을 보상을 골라 주세요.'; if (p.f[pick]) return '이미 있는 팡이예요.'; r = { f: pick }; give(p, pick); } else { const n = gift(d); p.life = (p.life || 0) + n; r = { n }; }
    o.got.push(d); return r;
  }
  return { NEXT, dday, gift, claim, ID, NAME, DAYS, START, ART, COST, GOAL, RAID, PICKS, RATE, LEG, DUP, daily, weekly, ONE, ones, at, sync, val, count, canPick, give, pull };
});
