'use strict';
/* 💥 디톡 팡팡 — 서버와 화면이 같이 쓰는 규칙: 팡이(캐릭터), 등급, 모드, 맵, 상자 확률, 트로피 길 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PopMap = make(); })(this, () => {
  const RAR = [['기본', '#8fb7d9'], ['희귀', '#57c96f'], ['초희귀', '#4b9bff'], ['영웅', '#b06bff'], ['신화', '#ff5470'], ['전설', '#ffc531']].map(([name, col]) => ({ name, col }));
  // 공격 k: shot 쏘기 · lob 던지기(벽을 넘어요) · arc 휘두르기 / 필살기는 그 밖에 dash, jump, aura, pull, hide, spin, turret, rewind
  // 거리는 칸, 시간은 초. need = 필살기를 채우는 데 필요한 피해량
  const F = [];
  const f = (id, name, rar, role, say, hp, spd, rel, atk, need, sup, star) => { F.push({ id, name, rar, role, say, hp, spd, rel, atk, need, sup, star }); };
  f('pencil', '연필이', 0, '사수', '뾰족한 연필심을 세 번 연달아 쏴요', 3600, 3.2, 1.45, { k: 'shot', dmg: 450, burst: 3, gap: 0.12, sp: 11, range: 7.5, r: 0.2 }, 4200, { k: 'shot', name: '심 폭풍', dmg: 420, burst: 8, gap: 0.07, spread: 14, sp: 12, range: 9, r: 0.24, brk: 1 }, { t: '새 연필심: 사거리가 길어져요', rng: 1.12 });
  f('popcorn', '팝콘', 0, '돌격', '뜨거운 팝콘을 부채꼴로 튀겨요. 가까울수록 아파요', 4600, 3.2, 1.6, { k: 'shot', dmg: 300, n: 6, spread: 34, sp: 10, range: 5.2, r: 0.2 }, 5200, { k: 'shot', name: '왕팝콘', dmg: 340, n: 10, spread: 46, sp: 11, range: 6.5, r: 0.28, brk: 1, knock: 1.6 }, { t: '고소한 냄새: 체력이 늘어요', hp: 1.12 });
  f('eraser', '지우', 0, '탱커', '말랑한 몸으로 앞을 쓱쓱 지워요', 6400, 3.4, 0.9, { k: 'arc', dmg: 1150, range: 2.3, ang: 100 }, 6200, { k: 'dash', name: '미끄덩', dmg: 1100, range: 6, sp: 13, r: 0.9, knock: 1.5 }, { t: '지우개 가루: 때리면 체력을 조금 채워요', leech: 0.12 });
  f('glue', '풀이', 0, '던지기', '끈적한 풀을 던져서 바닥을 끈끈하게 만들어요', 3200, 3.0, 1.7, { k: 'lob', dmg: 700, range: 7, t: 0.75, r: 1.3, area: { t: 1.6, dps: 260, slow: 0.35 } }, 4600, { k: 'lob', name: '풀바다', dmg: 700, range: 7.5, t: 0.9, r: 2.6, area: { t: 5, dps: 420, slow: 0.5 } }, { t: '더 끈끈하게: 필살기가 빨리 차요', sup: 1.25 });
  f('ruler', '자로', 0, '저격', '멀리 있을수록 아픈 긴 눈금 한 발', 2900, 3.0, 1.9, { k: 'shot', dmg: 1500, sp: 15, range: 10, r: 0.22, far: 0.45 }, 5000, { k: 'shot', name: '30cm 일직선', dmg: 2100, sp: 18, range: 13, r: 0.5, pierce: 1, brk: 1 }, { t: '정확한 눈금: 더 빨리 다시 쏴요', rel: 0.86 });
  f('snip', '싹둑이', 1, '사수', '가위가 날아갔다가 돌아오며 두 번 베어요', 3700, 3.3, 1.7, { k: 'shot', dmg: 760, sp: 9.5, range: 7, r: 0.38, boom: 1, pierce: 1 }, 5200, { k: 'shot', name: '가위 바람', dmg: 700, n: 5, spread: 120, sp: 9, range: 7.5, r: 0.4, boom: 1, pierce: 1 }, { t: '날 세우기: 공격이 세져요', dmg: 1.08 });
  f('bung', '붕붕이', 1, '던지기', '팥이 가득한 붕어빵을 던지면 펑!', 3300, 3.1, 1.8, { k: 'lob', dmg: 1150, range: 7.2, t: 0.8, r: 1.5 }, 5000, { k: 'lob', name: '붕어빵 한 봉지', dmg: 900, n: 5, range: 7.5, t: 0.9, r: 1.6, brk: 1, knock: 1 }, { t: '앙금 가득: 더 멀리 던져요', rng: 1.15 });
  f('splash', '물총이', 1, '지원', '물줄기로 적은 밀고 친구는 채워요', 3900, 3.2, 1.4, { k: 'shot', dmg: 480, burst: 2, gap: 0.1, sp: 11, range: 6.8, r: 0.32, heal: 420, pierce: 1 }, 4400, { k: 'aura', name: '시원한 소나기', r: 4, heal: 2000, spd: 1.15, t: 3 }, { t: '물통 두 개: 더 빨리 다시 쏴요', rel: 0.85 });
  f('tteok', '떡순이', 2, '탱커', '매운 떡볶이! 맞으면 계속 매워요', 5400, 3.1, 1.55, { k: 'shot', dmg: 400, n: 3, spread: 22, sp: 9, range: 4.8, r: 0.32, burn: 420 }, 5600, { k: 'jump', name: '냄비 뒤집기', dmg: 1300, range: 6.5, r: 2.2, t: 0.8, area: { t: 3, dps: 420 } }, { t: '쫄깃한 떡: 체력이 늘어요', hp: 1.12 });
  f('horn', '나팔이', 2, '돌격', '뿌우— 소리로 밀어내고 벽 뒤까지 울려요', 4500, 3.2, 1.6, { k: 'arc', dmg: 1050, range: 4, ang: 55, knock: 0.7 }, 5600, { k: 'aura', name: '응원가', r: 5.5, heal: 700, spd: 1.35, shield: 0.25, t: 4.5 }, { t: '긴 숨: 소리가 더 멀리 가요', rng: 1.15 });
  f('stapler', '호치', 2, '사수', '철침을 촤르르 — 많이 맞힐수록 아파요', 3600, 3.2, 1.65, { k: 'shot', dmg: 250, burst: 7, gap: 0.06, spread: 6, sp: 13, range: 7.8, r: 0.17 }, 5000, { k: 'turret', name: '꼬마 호치키스', hp: 3200, dmg: 260, rate: 0.35, range: 6.5 }, { t: '철침 상자: 더 빨리 다시 쏴요', rel: 0.86 });
  f('magnet', '자석이', 3, '탱커', '쇠구슬을 굴리고, 필살기로 모두 끌어당겨요', 5900, 3.1, 1.6, { k: 'shot', dmg: 1150, sp: 8, range: 5.5, r: 0.45 }, 5800, { k: 'pull', name: '찰싹!', dmg: 700, r: 5.5 }, { t: '튼튼한 쇠: 체력이 늘어요', hp: 1.12 });
  f('cotton', '솜사', 3, '지원', '솜사탕 구름이 적을 느리게, 친구를 튼튼하게', 4100, 3.2, 1.4, { k: 'shot', dmg: 980, sp: 8.5, range: 7, r: 0.45, slow: 0.3, heal: 850 }, 4800, { k: 'turret', name: '솜사탕 기계', hp: 3400, healr: 380, rate: 1, range: 4 }, { t: '달콤해: 필살기가 빨리 차요', sup: 1.25 });
  f('compa', '콤파', 3, '암살', '한 발로 빙글 돌며 주위를 모두 베어요', 4700, 3.6, 1.1, { k: 'arc', dmg: 980, range: 2.4, ang: 360 }, 5600, { k: 'spin', name: '끝없는 동그라미', t: 3, r: 2.4, dps: 1250, spd: 1.3 }, { t: '매끈한 바늘: 더 빨라져요', spd: 1.07 });
  f('ink', '먹물이', 4, '사수', '벽에 튕기는 먹물 방울을 쏴요', 3500, 3.2, 1.6, { k: 'shot', dmg: 640, n: 2, spread: 10, sp: 10, range: 9.5, r: 0.28, bounce: 2 }, 5000, { k: 'lob', name: '먹구름', dmg: 600, range: 8, t: 0.8, r: 3, area: { t: 4.5, dps: 520, slow: 0.35 } }, { t: '진한 먹: 공격이 세져요', dmg: 1.08 });
  f('bulb', '반짝이', 4, '사수', '번쩍이는 빛이 옆 사람에게 옮겨 붙어요', 3300, 3.2, 1.6, { k: 'shot', dmg: 1080, sp: 12, range: 7.2, r: 0.3, chain: 3.2 }, 5200, { k: 'aura', name: '정전!', r: 5, dmg: 1300, stun: 1.2, t: 0 }, { t: '새 전구: 사거리가 길어져요', rng: 1.12 });
  f('shadow', '살금이', 4, '암살', '그림자처럼 다가가서 확!', 4200, 3.7, 1.3, { k: 'shot', dmg: 520, n: 4, spread: 26, sp: 12, range: 3.6, r: 0.22 }, 5000, { k: 'hide', name: '살금살금', t: 5.5, spd: 1.3, heal: 1200 }, { t: '가벼운 발: 더 빨라져요', spd: 1.07 });
  f('comet', '별똥이', 5, '던지기', '하늘에서 별똥별이 연달아 떨어져요', 3400, 3.2, 1.9, { k: 'lob', dmg: 620, n: 3, range: 7.8, t: 0.7, r: 1.3, line: 1 }, 5600, { k: 'lob', name: '유성우', dmg: 1000, n: 9, range: 9, t: 1, r: 1.7, brk: 1, wide: 3.2 }, { t: '소원 하나: 공격이 세져요', dmg: 1.08 });
  f('tick', '째깍이', 5, '암살', '시곗바늘로 찌르고, 3초 전으로 돌아가요', 4000, 3.6, 1.2, { k: 'shot', dmg: 640, burst: 2, gap: 0.15, sp: 14, range: 5.4, r: 0.3, pierce: 1 }, 4600, { k: 'rewind', name: '되감기', heal: 1500, r: 2.4, dmg: 1000 }, { t: '태엽 감기: 필살기가 빨리 차요', sup: 1.3 });
  f('book', '책마루', 5, '지원', '종이새가 적을 살짝 따라가요', 3600, 3.2, 1.6, { k: 'shot', dmg: 520, n: 3, spread: 40, sp: 8, range: 8, r: 0.28, home: 2.6 }, 5400, { k: 'shot', name: '종이새 떼', dmg: 460, n: 12, spread: 300, sp: 7.5, range: 11, r: 0.3, home: 3.4 }, { t: '두꺼운 표지: 체력이 늘어요', hp: 1.12 });
  f('bang', '레제', 5, '무술가', '폭탄 무술가! 붙어서 치고, 크게 터뜨리면 변신해요', 5400, 3.75, 1.05, { k: 'arc', dmg: 1500, range: 2.8, ang: 120 }, 6200, { k: 'morph', name: '폭탄 변신', dmg: 2600, r: 4.4, brk: 1, t: 10, atk: { k: 'lob', dmg: 1500, range: 6.2, t: 0.45, r: 1.9 } }, { t: '숨 고르기: 때린 만큼 조금 회복해요', leech: 0.12 });
  const BY = Object.create(null); F.forEach((x, i) => { x.i = i; BY[x.id] = x; });

  // ----- 레벨 -----
  const MAXLV = 9, STARLV = 7; // 7레벨이 되면 별능력이 열려요
  const UP = [[20, 20], [30, 35], [50, 75], [80, 140], [130, 290], [210, 480], [340, 800], [550, 1250]].map(([pp, coin]) => ({ pp, coin }));
  function statOf(x, lv) { const k = 1 + (lv - 1) * 0.05, s = lv >= STARLV ? x.star : {}; return { hp: Math.round(x.hp * k * (s.hp || 1)), dmg: k * (s.dmg || 1), spd: x.spd * (s.spd || 1), rel: x.rel * (s.rel || 1), rng: s.rng || 1, sup: s.sup || 1, leech: s.leech || 0 }; }

  // ----- 상자 (플레이로만 얻어요. 돈으로는 못 사요) -----
  const BOX = { s: { name: '팡 상자', rolls: 1, tok: 100 }, b: { name: '큰 상자', rolls: 3, star: 5 }, m: { name: '왕 상자', rolls: 10 } };
  const ODDS = [0, 0.045, 0.022, 0.012, 0.006, 0.003]; // 한 번 뽑을 때 등급별로 새 팡이가 나올 확률
  const PITY = 25; // 이만큼 새 팡이가 없으면 다음 뽑기에서는 꼭 나와요
  const DAYTOK = 500;
  const rare = (x) => (x.id === 'bang' ? 0.3 : 1); // 레제는 전설 중에서도 제일 드물어요
  const pick = (l, rnd) => { let s = rnd() * l.reduce((a, x) => a + rare(x), 0); return l.find((x) => (s -= rare(x)) < 0) || l[0]; };
  const oddsOf = (p, id) => { const x = BY[id], l = F.filter((y) => y.rar === x.rar && !p.f[y.id]); return p.f[id] ? 0 : ODDS[x.rar] * rare(x) / l.reduce((a, y) => a + rare(y), 0); };
  function roll(p, k, rnd) { // 가진 것(p.f)을 바꾸고 나온 것 목록을 돌려줘요
    const out = [];
    for (let q = 0; q < BOX[k].rolls; q++) {
      const left = (r) => F.filter((x) => x.rar === r && !p.f[x.id]);
      let r = rnd(), got = null; const tiers = [5, 4, 3, 2, 1].filter((t) => left(t).length);
      for (const t of tiers) { if (r < ODDS[t]) { got = t; break; } r -= ODDS[t]; }
      if (got == null && tiers.length && (p.dry || 0) >= PITY) { let s = rnd() * tiers.reduce((a, t) => a + ODDS[t], 0); got = tiers[tiers.length - 1]; for (const t of tiers) { if (s < ODDS[t]) { got = t; break; } s -= ODDS[t]; } }
      if (got != null) { const l = left(got), x = pick(l, rnd); p.f[x.id] = { lv: 1, pp: 0, tr: 0 }; p.dry = 0; out.push({ k: 'f', f: x.id }); } else if (tiers.length) p.dry = (p.dry || 0) + 1;
      const c = 12 + Math.floor(rnd() * 24); p.coins += c; out.push({ k: 'c', n: c });
      const need = F.filter((x) => p.f[x.id] && p.f[x.id].lv < MAXLV && p.f[x.id].pp < ppLeft(p.f[x.id]));
      if (need.length) { const x = need[Math.floor(rnd() * need.length)], n = 8 + Math.floor(rnd() * 16); p.f[x.id].pp += n; out.push({ k: 'p', f: x.id, n }); } else { p.coins += 20; out.push({ k: 'c', n: 20 }); }
    }
    return out;
  }
  const ppLeft = (o) => UP.slice(o.lv - 1).reduce((a, u) => a + u.pp, 0);

  // ----- 트로피 길 -----
  const ROAD = [[5, 'c', 50], [10, 'f', 'popcorn'], [25, 's', 1], [40, 'f', 'eraser'], [60, 'b', 1], [85, 'f', 'glue'], [115, 'c', 100], [150, 'b', 1], [190, 'f', 'ruler'], [240, 'm', 1], [300, 'c', 150], [360, 'b', 2], [430, 'b', 2], [500, 'm', 1], [600, 'c', 250], [700, 'b', 3], [800, 'm', 1], [1000, 'm', 2], [1250, 'c', 500], [1500, 'm', 2], [2000, 'm', 3], [2500, 'm', 3], [3000, 'm', 5]].map(([at, k, v]) => ({ at, k, v }));
  const loss = (t) => (t < 40 ? 0 : t < 100 ? 2 : t < 200 ? 4 : t < 400 ? 6 : 8);
  // 결과 → 트로피. 팀전 r: 1 이김, 0 비김, -1 짐 / 살아남기 rank 1~n
  const teamTr = (r, t) => (r > 0 ? 8 : r < 0 ? -loss(t) : 0);
  const survTr = (rank, n, t) => { const s = (rank - 1) / Math.max(1, n - 1); return s < 0.5 ? Math.round(10 - s * 14) : s === 0.5 ? 1 : -Math.round(loss(t) * (s - 0.4)); };

  // ----- 모드 -----
  const MODES = {
    gem: { name: '구슬 모으기', ic: '🔮', team: 3, time: 180, how: '가운데서 나오는 구슬을 우리 팀이 10개 모아서 15초 버티면 이겨요. 쓰러지면 떨어뜨려요', th: 0 },
    ball: { name: '팡팡 축구', ic: '⚽', team: 3, time: 150, how: '공을 상대 골대에 두 번 넣으면 이겨요. 공을 가지면 공격 버튼이 슛이에요', th: 1 },
    safe: { name: '금고 지키기', ic: '🗄️', team: 3, time: 150, how: '우리 금고를 지키면서 상대 금고를 부숴요', th: 2 },
    star: { name: '별 사냥', ic: '⭐', team: 3, time: 120, how: '상대를 쓰러뜨려 별을 모아요. 많이 쓰러뜨린 사람일수록 별이 커져요', th: 3 },
    zone: { name: '구역 차지', ic: '🎯', team: 3, time: 150, how: '가운데 동그라미 안에 우리 팀만 오래 서 있으면 점수가 올라요. 60점이 되면 이겨요', th: 0 },
    solo: { name: '혼자 살아남기', ic: '👑', team: 1, teams: 10, time: 240, how: '10명 중 마지막까지 살아남아요. 상자를 부수면 힘 조각이 나와요. 보라 안개를 조심!', th: 4 },
    duo: { name: '둘이 살아남기', ic: '👯', team: 2, teams: 5, time: 240, how: '둘이 한 팀! 짝이 살아 있으면 15초 뒤에 다시 나와요', th: 4 }
  };
  for (const k in MODES) { MODES[k].id = k; MODES[k].teams = MODES[k].teams || 2; MODES[k].n = MODES[k].team * MODES[k].teams; MODES[k].surv = MODES[k].team < 3; }

  // ----- 맵: '.' 바닥 '#' 벽 'B' 안 부서지는 벽 '"' 풀숲 '~' 물 'x' 힘 상자 -----
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function gen(mode, seed) {
    const S = MODES[mode].surv, W = S ? 42 : 21, H = S ? 42 : 33;
    for (let tr = 0; tr < 200; tr++) {
      const rnd = mulberry(seed * 1009 + tr * 7919 + mode.length * 31), g = Array.from({ length: H }, () => Array(W).fill('.')), R = (n) => Math.floor(rnd() * n);
      const twins = (x, y) => (S ? [[x, y], [W - 1 - y, x], [W - 1 - x, H - 1 - y], [y, H - 1 - x]] : [[x, y], [W - 1 - x, H - 1 - y]]);
      const cx = (W - 1) / 2, cy = (H - 1) / 2;
      const ok = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; if (S) return Math.hypot(x - cx, y - cy) > 2.6; if (y < 5 || y > H - 6) return false; const rx = Math.abs(x - cx), ry = Math.abs(y - cy); if (mode === 'zone' ? Math.hypot(rx, ry) < 3.6 : Math.hypot(rx, ry) < 2.3) return false; return !(mode === 'safe' && rx < 2.5 && (y < 8 || y > H - 9)) && !(mode === 'ball' && rx < 2 && (y < 9 || y > H - 10)); };
      const put = (x, y, c) => { if (ok(x, y) && g[y][x] === '.') for (const [a, b] of twins(x, y)) if (ok(a, b)) g[b][a] = c; };
      const n = S ? 30 : 17, half = S ? H / 2 : cy + 1;
      for (let k = 0; k < n; k++) {
        const x = R(S ? W / 2 : W), y = S ? R(half) : 4 + R(half - 4), t = rnd(), L = 2 + R(4), v = rnd() < 0.4;
        if (t < 0.42) { for (let q = 0; q < L; q++) put(v ? x : x + q, v ? y + q : y, '#'); if (rnd() < 0.45) for (let q = 1; q < 3; q++) put(v ? x + q : x, v ? y : y + q, '#'); } else if (t < 0.87) { const a = 2 + R(3), b = 2 + R(3); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) if ((i && i < a - 1) || (j && j < b - 1) || rnd() < 0.7) put(x + i, y + j, '"'); } else { const a = 2 + R(2), b = 2 + R(2); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) put(x + i, y + j, '~'); }
      }
      if (S) for (let k = 0, m = 0; k < 200 && m < 7; k++) { const x = R(W / 2), y = R(H / 2); if (g[y][x] === '.' && ok(x, y)) { put(x, y, 'x'); m++; } }
      if (mode === 'ball') for (const y of [0, H - 1]) for (let x = 0; x < W; x++) if (Math.abs(x - cx) > 3) g[y][x] = 'B';
      if (mode === 'ball') for (const y of [1, H - 2]) for (const x of [6, W - 7]) g[y][x] = 'B';
      if (mode === 'safe') for (const y of [5, H - 6]) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) g[y + b][cx + a] = 'S'; // 금고 자리
      const spawns = [];
      if (S) { const m = MODES[mode].teams; for (let q = 0; q < m; q++) { const a = q / m * 6.2832 + 0.3, x = Math.round(cx + Math.sin(a) * 18), y = Math.round(cy + Math.cos(a) * 18); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (g[y + j] && g[y + j][x + i]) g[y + j][x + i] = '.'; spawns.push([x + 0.5, y + 0.5]); } } else spawns.push([cx + 0.5, H - (mode === 'ball' ? 5 : 1.8)], [cx + 0.5, mode === 'ball' ? 5 : 1.8]);
      // 모든 곳이 이어져 있는지 확인
      const seen = new Set(), q = [Math.floor(spawns[0][1]) * W + Math.floor(spawns[0][0])]; seen.add(q[0]); let open = 0; const free = (c) => c === '.' || c === '"' || c === 'x';
      for (const l of g) for (const c of l) if (free(c)) open++;
      for (let k = 0; k < q.length; k++) { const x = q[k] % W, y = Math.floor(q[k] / W); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < W && b < H && free(g[b][a]) && !seen.has(b * W + a)) { seen.add(b * W + a); q.push(b * W + a); } }
      const walls = g.flat().filter((c) => c === '#').length / (W * H); if (seen.size !== open || walls < 0.07 || walls > 0.2) continue;
      return { W, H, g: g.map((l) => l.join('')), spawns };
    }
    throw new Error('맵을 만들지 못했어요');
  }

  // ----- 움직임 (서버와 화면이 똑같이 써요) -----
  const HALF = 0.36;
  const solid = (c) => c === '#' || c === 'B' || c === '~' || c === 'x' || c === 'S' || c === undefined;
  function free(g, x, y) { for (const a of [-HALF, HALF]) for (const b of [-HALF, HALF]) { const l = g[Math.floor(y + b)]; if (!l || solid(l[Math.floor(x + a)])) return false; } return true; }
  function move(g, o, dx, dy) { // 벽을 만나면 미끄러져요. 모서리에 살짝 걸리면 비켜 가요
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2)); dx /= n; dy /= n;
    for (let k = 0; k < n; k++) {
      if (free(g, o.x + dx, o.y)) o.x += dx; else if (Math.abs(dx) > Math.abs(dy) * 2) for (const s of [0.3, -0.3]) if (free(g, o.x + dx, o.y + s) && free(g, o.x, o.y + Math.sign(s) * 0.05)) { o.y += Math.sign(s) * Math.min(0.05, Math.abs(dx)); break; }
      if (free(g, o.x, o.y + dy)) o.y += dy; else if (Math.abs(dy) > Math.abs(dx) * 2) for (const s of [0.3, -0.3]) if (free(g, o.x + s, o.y + dy) && free(g, o.x + Math.sign(s) * 0.05, o.y)) { o.x += Math.sign(s) * Math.min(0.05, Math.abs(dy)); break; }
    }
  }
  return { RAR, F, BY, MAXLV, STARLV, UP, statOf, BOX, ODDS, PITY, DAYTOK, oddsOf, roll, ROAD, teamTr, survTr, MODES, gen, solid, free, move, HALF, mulberry };
});
