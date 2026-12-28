'use strict';
// ♟️ 디톡 전략전 — 규칙과 전투 계산. 서버(tactic.js), 화면(tactic-client.js), 시험(test/tactic.js)이 같이 써요.
// 같은 씨앗(seed)이면 언제나 같은 결과가 나와서, 서버는 씨앗과 자리만 보내고 전투 장면은 각자 기기에서 계산해요.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TacticSim = make(); })(this, () => {
  const COLS = 7, ROWS = 8, BENCH = 9, DT = 0.05, MAXT = 32;
  const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ---------- 말 ----------
  // 역할마다 기본 능력치가 있고, 비용이 비쌀수록 세져요. mana: 이만큼 모이면 기술을 써요
  const ROLE = {
    tank: { hp: 820, ad: 48, as: 0.6, ar: 45, range: 1, mana: 80 }, brute: { hp: 700, ad: 60, as: 0.7, ar: 32, range: 1, mana: 70 }, sneak: { hp: 580, ad: 68, as: 0.8, ar: 24, range: 1, mana: 60 },
    gun: { hp: 500, ad: 52, as: 0.75, ar: 18, range: 4, mana: 60 }, snipe: { hp: 470, ad: 72, as: 0.6, ar: 16, range: 6, mana: 70 }, toss: { hp: 530, ad: 46, as: 0.65, ar: 20, range: 3, mana: 60 }, help: { hp: 570, ad: 40, as: 0.65, ar: 22, range: 3, mana: 70 }
  };
  // k: 기술 종류, p: 세기, r: 범위(칸), stun: 기절(초)
  const U = [
    ['pencil', '보라매', 1, 'snipe', ['night', 'snipe'], '화살 폭풍', { k: 'volley', n: 4, p: 0.42 }, '일반, 불, 폭탄, 자기장 화살을 적 4명에게 하나씩 쏴요'],
    ['popcorn', '팝콘', 1, 'brute', ['snack', 'rush'], '왕팝콘', { k: 'nova', r: 1, p: 1.1, at: 0.38 }, '둘레의 적에게 팝콘을 터뜨려요'],
    ['eraser', '캡틴 실드', 1, 'tank', ['rush', 'tank'], '방패 내려찍기', { k: 'stamp', r: 1, p: 0.45, stun: 1, shield: 0.18, at: 0.36 }, '방패로 땅을 찍어 앞의 적들을 기절시키고 보호막을 얻어요'],
    ['glue', '풀이', 1, 'toss', ['pen', 'toss'], '풀바다', { k: 'zone', r: 1, p: 0.95, slow: 0.7, at: 0.4, pool: 5 }, '적이 모인 곳에 풀 장판을 깔아요. 밟고 있으면 느려지고 계속 아파요'],
    ['ruler', '자로', 1, 'snipe', ['pen', 'snipe'], '30cm 일직선', { k: 'line', p: 1, at: 0.34 }, '한 줄로 서 있는 적을 모두 꿰뚫어요'],
    ['snip', '싹둑이', 1, 'gun', ['pen', 'gun'], '가위 바람', { k: 'cut', p: 1.35, ats: [0.24, 0.5] }, '앞의 적에게 싹둑싹둑 두 번 가위질해요'],
    ['bung', '붕붕이', 2, 'toss', ['snack', 'toss'], '붕어빵 한 봉지', { k: 'zone', r: 1, p: 1.2, at: 0.42 }, '적이 모인 곳에 붕어빵을 쏟아요'],
    ['splash', '물총이', 2, 'help', ['make', 'help'], '시원한 소나기', { k: 'heal', n: 3, p: 0.95 }, '가장 다친 우리 편 3명을 치료해요'],
    ['quill', '피터퀼', 2, 'gun', ['space', 'gun'], '은하 난사', { k: 'volley', n: 6, p: 0.38 }, '적 6명에게 마구 쏴요'],
    ['horn', '나팔이', 2, 'brute', ['make', 'rush'], '응원가', { k: 'cheer', as: 0.3, t: 4, p: 0.5 }, '우리 편 모두의 공격이 빨라져요'],
    ['stapler', '호치', 2, 'gun', ['pen', 'gun'], '꼬마 호치키스', { k: 'staple', n: 9, p: 0.6, as: 0.5, t: 3 }, '철심 9발을 다다다 박고, 3초 동안 빨리 쏴요'],
    ['magnet', '자석이', 3, 'tank', ['make', 'tank'], '찰싹!', { k: 'pull', p: 0.7, stun: 1.3 }, '가장 먼 적을 끌어와 기절시켜요'],
    ['cotton', '솜사', 3, 'help', ['snack', 'help'], '솜사탕 기계', { k: 'heal', n: 4, p: 0.9, shield: 1 }, '우리 편 4명을 치료하고 보호막을 줘요'],
    ['tteok', '감마거인', 3, 'tank', ['space', 'tank'], '운석 낙하', { k: 'leap', r: 1, p: 0.85, stun: 1.2 }, '적이 모인 곳에 뛰어내려 기절시켜요'],
    ['compa', '콤파', 3, 'sneak', ['pen', 'sneak'], '끝없는 동그라미', { k: 'sweep', r: 1, p: 1.15 }, '빙글 돌며 둘레의 적을 베어요'],
    ['froggy', '플라즈마 프로기', 3, 'gun', ['space', 'gun'], '개구리 연못', { k: 'zone', r: 1, p: 1.1, slow: 3 }, '적이 모인 곳에 플라즈마 연못을 만들어요'],
    ['ink', '먹물이', 3, 'gun', ['pen', 'gun'], '먹구름', { k: 'zone', r: 1, p: 0.85, stun: 0.8, at: 0.42, pool: 5 }, '먹물을 터뜨려 기절시켜요. 먹물 장판을 밟고 있으면 계속 아파요'],
    ['bulb', '반짝이', 3, 'gun', ['make', 'gun'], '정전!', { k: 'chain', n: 5, p: 0.6, stun: 0.5 }, '번개가 적 5명에게 튀어요'],
    ['shadow', '살금이', 4, 'sneak', ['night', 'sneak'], '살금살금', { k: 'stab', p: 2.1 }, '가장 약한 적의 뒤로 가서 크게 때려요'],
    ['tick', '미스틱플라워 쿠키', 4, 'help', ['snack', 'help'], '허무의 손길', { k: 'heal', n: 9, p: 0.6, hurt: 0.35 }, '우리 편 모두를 치료하고 적 모두에게 피해를 줘요'],
    ['curls', '컬스', 4, 'brute', ['night', 'rush'], '먹빛 신사', { k: 'nova', r: 2, p: 0.85, stun: 0.8 }, '넓게 먹빛을 터뜨려요'],
    ['shibuki', '시부키', 4, 'toss', ['night', 'toss'], '보랏빛 죽순', { k: 'zone', r: 2, p: 0.95, stun: 0.8 }, '죽순이 솟아 넓게 피해를 줘요'],
    ['comet', '별하', 4, 'snipe', ['space', 'snipe'], '초신성', { k: 'line', p: 1.15, wide: 1 }, '별빛 광선으로 한 줄을 쓸어버려요'],
    ['book', '바다요정 쿠키', 5, 'gun', ['snack', 'gun'], '바다 그 자체', { k: 'zone', r: 2, p: 0.95, stun: 1.2 }, '커다란 파도가 덮쳐요'],
    ['bang', '레제', 5, 'brute', ['night', 'rush'], '폭탄 변신', { k: 'leap', r: 2, p: 1, stun: 0.8, rage: 0.6 }, '뛰어들어 폭발하고 공격이 빨라져요'],
    ['silent', '사일런트 솔트 쿠키', 5, 'sneak', ['snack', 'sneak'], '검은 달', { k: 'zone', r: 2, p: 1.15 }, '검은 달이 떨어져요'],
    ['namu', '천년나무 쿠키', 5, 'tank', ['snack', 'tank'], '천 겹의 맥', { k: 'roots', p: 0.5, stun: 1.5, heal: 0.16 }, '모든 적을 뿌리로 묶고 우리 편을 치료해요']
  ].map(([id, name, cost, role, traits, skill, sk, desc]) => ({ id, name, cost, role, traits, skill, sk, desc }));
  const BY = Object.fromEntries(U.map((u) => [u.id, u]));
  const COSTM = [0, 1, 1.15, 1.32, 1.55, 1.9], SKILL = [0, 230, 270, 320, 410, 560], STARM = [0, 1, 1.8, 3.24], STARS = [0, 1, 1.5, 2.5];

  // ---------- 기술 이펙트의 시간표 ----------
  // public/pop/ditok_vfx3d.js의 fx.hits와 똑같아요 (test/tactic.js가 둘을 맞대 봐요). d는 화면 거리, i는 몇 번째
  const HIT = {
    pencil: (d, i) => i * 0.12 + 0.05 + Math.min(0.22, 0.06 + d * 0.03), stapler: (d, i) => i * 0.065 + 0.04 + Math.min(0.16, 0.05 + d * 0.02),
    bulb: (d, i) => 0.12 + i * 0.12 + 0.07, cotton: (d, i) => 0.1 + i * 0.07 + 0.5, splash: (d, i) => 0.05 + i * 0.05 + 0.26, horn: () => 0.45, shadow: () => 0.86, blink: () => 0.62, magnet: () => 0.78, pull: () => 0.28,
    compa: (b) => { const k = b / 6.283185307179586; return 0.22 + 0.56 * (k < 0.5 ? Math.sqrt(k / 2) : 1 - Math.sqrt((1 - k) / 2)); } // b: 바늘이 도는 각도. 선이 지나가는 순간 맞아요
  };

  // ---------- 특성: 서로 다른 말이 모이면 켜져요 ----------
  const T = {
    pen: { name: '문구점', ic: '✏️', at: [2, 4, 6], d: '문구점 팡이의 공격력이 올라요', v: ['+20%', '+45%', '+90%'] },
    snack: { name: '간식', ic: '🍪', at: [2, 4, 6], d: '간식 팡이가 1초마다 체력을 회복해요', v: ['2%', '4%', '7%'] },
    make: { name: '발명품', ic: '💡', at: [2, 4], d: '우리 편 모두 마나를 채우고 시작해요', v: ['15', '30'] },
    space: { name: '우주', ic: '🪐', at: [2, 4], d: '우주 팡이가 보호막을 얻고 시작해요', v: ['20%', '45%'] },
    night: { name: '밤의 무리', ic: '🌙', at: [2, 4], d: '밤의 무리가 준 피해만큼 회복해요', v: ['25%', '55%'] },
    tank: { name: '탱커', ic: '🛡️', at: [2, 4], d: '우리 편 모두의 방어력이 올라요 (탱커는 두 배)', v: ['+15', '+40'] },
    gun: { name: '사수', ic: '🎯', at: [2, 4, 6], d: '사수의 공격이 빨라져요', v: ['+15%', '+30%', '+55%'] },
    snipe: { name: '저격', ic: '🔭', at: [2], d: '저격수의 피해가 올라요', v: ['+30%'] },
    toss: { name: '던지기', ic: '🧨', at: [2, 3], d: '평타가 둘레 적에게도 피해를 줘요', v: ['50%', '100%'] },
    rush: { name: '돌격', ic: '💥', at: [2, 4], d: '돌격 팡이의 체력이 올라요', v: ['+20%', '+50%'] },
    sneak: { name: '암살', ic: '🗡️', at: [2, 3], d: '암살자의 치명타 확률이 올라요', v: ['+25%', '+55%'] },
    help: { name: '지원', ic: '💗', at: [2, 3], d: '치료와 기술이 세져요 (우리 편 모두)', v: ['+15%', '+35%'] }
  };
  const lvOf = (k, n) => T[k].at.filter((a) => n >= a).length;
  function traitsOf(list) { const seen = new Set(), n = {}; for (const u of list) { if (seen.has(u.id)) continue; seen.add(u.id); for (const t of BY[u.id].traits) n[t] = (n[t] || 0) + 1; } return Object.entries(n).map(([k, c]) => ({ k, n: c, lv: lvOf(k, c) })).sort((a, b) => b.lv - a.lv || b.n - a.n); }

  // ---------- 도구 ----------
  const ITEMS = {
    sauce: { name: '매운 소스', ic: '🌶️', d: '공격력 +35%' }, soda: { name: '에너지 소다', ic: '🥤', d: '공격 속도 +35%' }, lunch: { name: '든든한 도시락', ic: '🍱', d: '체력 +35%' }, book: { name: '두꺼운 책', ic: '📚', d: '방어력 +45' },
    wand: { name: '형광펜', ic: '🖍️', d: '기술 세기 +40%' }, clock: { name: '알람 시계', ic: '⏰', d: '마나 +40 채우고 시작, 마나가 더 빨리 차요' }, juice: { name: '딸기 주스', ic: '🧃', d: '준 피해의 25%만큼 회복' }, lens: { name: '돋보기', ic: '🔍', d: '치명타 확률 +35%' }
  };
  const IK = Object.keys(ITEMS);

  // ---------- 육각 칸 ----------
  const cube = (c, r) => { const x = c - (r - (r & 1)) / 2; return [x, r, -x - r]; };
  const dist = (a, b) => { const p = cube(a.c, a.r), q = cube(b.c, b.r); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); };
  const near = (c, r) => (r & 1 ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]]).map(([x, y]) => ({ c: c + x, r: r + y })).filter((p) => p.c >= 0 && p.c < COLS && p.r >= 0 && p.r < ROWS);
  const xy = (p) => [(p.c + (p.r & 1) * 0.5 - 3.25) * 1.5, (p.r - 3.5) * 1.3]; // 화면 좌표
  const key = (p) => p.c + p.r * COLS;

  // ---------- 전투 ----------
  // a, b: [{ id, star, items, c, r }] (둘 다 자기 쪽에서 본 자리, r은 4~7). b는 건너편으로 뒤집어요
  class Fight {
    constructor(a, b, seed = 1) {
      this.R = rng(seed); this.t = 0; this.ev = []; this.later = []; this.over = null; this.u = []; this.occ = new Map();
      [a, b].forEach((L, team) => { const tr = Object.fromEntries(traitsOf(L).map((x) => [x.k, x.lv])); for (const q of L) this.add(q, team, tr); });
      for (const u of this.u) if (u.d.role === 'sneak') u.wait = 0.25; // 암살자는 시작하자마자 뒤로 뛰어요
    }
    add(q, team, tr) {
      const d = BY[q.id], B = ROLE[d.role], s = q.star, has = (k) => d.traits.includes(k), L = (k, v) => (tr[k] ? v[tr[k] - 1] : 0), n = (k) => (q.items || []).filter((x) => x === k).length, w = q.w || 1;
      const hp = B.hp * COSTM[d.cost] * STARM[s] * w * (1 + n('lunch') * 0.35 + (has('rush') ? L('rush', [0.2, 0.5]) : 0));
      const u = { i: this.u.length, uid: q.uid, id: q.id, d, star: s, team, items: q.items || [], c: team ? COLS - 1 - q.c : q.c, r: team ? ROWS - 1 - q.r : q.r, hp, max: hp, sh: 0, mana: Math.min(B.mana - 10, L('make', [15, 30]) + n('clock') * 40), need: B.mana, range: B.range,
        ad: B.ad * COSTM[d.cost] * STARM[s] * w * (1 + n('sauce') * 0.35 + (has('pen') ? L('pen', [0.2, 0.45, 0.9]) : 0)) * (has('snipe') && tr.snipe ? 1.3 : 1), as: B.as * (1 + n('soda') * 0.35 + (has('gun') ? L('gun', [0.15, 0.3, 0.55]) : 0)),
        ar: B.ar + n('book') * 45 + L('tank', [15, 40]) * (has('tank') ? 2 : 1), pw: SKILL[d.cost] * STARS[s] * w * (1 + n('wand') * 0.4 + L('help', [0.15, 0.35])) * (has('snipe') && tr.snipe ? 1.3 : 1), crit: 0.12 + n('lens') * 0.35 + (has('sneak') ? L('sneak', [0.25, 0.55]) : 0),
        ls: n('juice') * 0.25 + (has('night') ? L('night', [0.25, 0.55]) : 0), reg: has('snack') ? L('snack', [0.02, 0.04, 0.07]) : 0, splash: has('toss') ? L('toss', [0.5, 1]) : 0, mg: 10 * (1 + n('clock') * 0.4), wait: 0, stun: 0, slow: 0, rage: 0, ras: 0, cheer: 0, tgt: null, dealt: 0, took: 0, healed: 0, dead: false };
      if (has('space')) u.sh = hp * L('space', [0.2, 0.45]);
      if (this.occ.has(key(u))) { const f = this.free(u); u.c = f.c; u.r = f.r; } this.occ.set(key(u), u); this.u.push(u);
    }
    foes(u) { return this.u.filter((x) => !x.dead && x.team !== u.team); }
    pals(u) { return this.u.filter((x) => !x.dead && x.team === u.team); }
    free(p, max = 6) { const seen = new Set([key(p)]), Q = [p]; while (Q.length) { const a = Q.shift(); if (!this.occ.has(key(a))) return a; for (const b of near(a.c, a.r)) if (!seen.has(key(b))) { seen.add(key(b)); Q.push(b); } if (seen.size > COLS * ROWS * max) break; } return p; }
    put(u, p) { this.occ.delete(key(u)); u.c = p.c; u.r = p.r; this.occ.set(key(u), u); }
    // 가장 가까운 "때릴 수 있는 칸"까지 길을 찾아 한 칸 가요
    walk(u, t) {
      const from = new Map([[key(u), null]]), Q = [{ c: u.c, r: u.r }]; let end = null, best = null, bd = dist(u, t);
      while (Q.length) { const a = Q.shift(), d = dist(a, t); if (d <= u.range) { end = a; break; } if (d < bd) { bd = d; best = a; } for (const b of near(a.c, a.r)) { const k = key(b); if (from.has(k) || this.occ.has(k)) continue; from.set(k, a); Q.push(b); } }
      let a = end || best; if (!a) return false; while (from.get(key(a)) && key(from.get(key(a))) !== key(u)) a = from.get(key(a)); if (key(a) === key(u)) return false;
      this.put(u, a); u.wait = 0.32; this.ev.push(['mv', u.i, a.c, a.r]); return true;
    }
    hurt(e, n, by, crit, magic) {
      if (e.dead || n <= 0) return; n *= magic ? 0.8 : 100 / (100 + e.ar); const all = n; if (e.sh > 0) { const s = Math.min(e.sh, n); e.sh -= s; n -= s; } const real = Math.min(e.hp, n); e.hp -= n; e.took += all; e.mana += Math.min(12, (all / e.max) * 55);
      if (by) { by.dealt += real + (all - n); if (by.ls && !by.dead) this.heal(by, (real + all - n) * by.ls, by, 1); } this.ev.push(['h', e.i, Math.round(all), crit ? 1 : 0, magic ? 1 : 0]);
      if (e.hp <= 0) { e.hp = 0; e.dead = true; this.occ.delete(key(e)); this.ev.push(['x', e.i]); }
    }
    heal(u, n, by, quiet) { if (u.dead) return; const k = Math.min(n, u.max - u.hp); if (k <= 0) return; u.hp += k; if (by) by.healed += k; if (!quiet) this.ev.push(['H', u.i, Math.round(k)]); }
    stun(u, t) { if (!u.dead && t) { u.stun = Math.max(u.stun, this.t + t); this.ev.push(['st', u.i, t]); } }
    at(t, f) { this.later.push([this.t + t, f]); }
    on(t, f) { this.at(Math.round(t / DT) * DT, f); } // 이펙트의 시각에 가장 가까운 박자에
    far(a, b) { const [x, y] = xy(a), [p, q] = xy(b); return Math.max(0.6, Math.sqrt((p - x) ** 2 + (q - y) ** 2)); }
    spot(c, x, y) { let best = null, bd = 1e9; for (const f of near(c.c, c.r)) { if (this.occ.has(key(f))) continue; const [p, q] = xy(f), d = (p - x) ** 2 + (q - y) ** 2; if (d < bd - 1e-9) { bd = d; best = f; } } return best; } // c 옆의 빈칸 중 (x, y)에 가장 가까운 칸
    swing(u, t) {
      const far = u.range > 1, crit = this.R() < u.crit, n = u.ad * (crit ? 1.6 : 1) * (0.95 + this.R() * 0.1), fly = far ? 0.1 + dist(u, t) * 0.045 : 0.14; u.mana += u.mg; this.ev.push(['a', u.i, t.i, fly]);
      this.at(fly, () => { this.hurt(t, n, u, crit); if (u.splash) for (const e of this.foes(u)) if (e !== t && dist(e, t) <= 1) this.hurt(e, n * u.splash, u); });
    }
    // 적이 가장 많이 모인 곳
    crowd(u, r) { let best = null, bn = -1; for (const e of this.foes(u)) { const n = this.foes(u).filter((x) => dist(x, e) <= r).length + (e === u.tgt ? 0.5 : 0); if (n > bn) { bn = n; best = e; } } return best; }
    cast(u) {
      const s = u.d.sk, F = this.foes(u), p = u.pw * (s.p || 0), M = (e, n = p) => { this.hurt(e, n, u, 0, 1); if (s.stun) this.stun(e, s.stun); if (s.slow) e.slow = this.t + s.slow; }; if (!F.length) return; u.mana = 0; u.wait = 0.55;
      const t = u.tgt && !u.tgt.dead ? u.tgt : F.reduce((a, b) => (dist(u, b) < dist(u, a) ? b : a)), area = (c, r) => { for (const e of this.foes(u)) if (dist(e, c) <= r) M(e); }, go = (c, extra = []) => this.ev.push(['c', u.i, c.c, c.r, extra]);
      if (s.k === 'nova') { go(u); if (s.shield) u.sh += u.max * s.shield; this.on(s.at || 0.25, () => { if (!u.dead) area(u, s.r); }); }
      else if (s.k === 'stamp') { const at = { c: t.c, r: t.r }; go(at); this.on(s.at, () => { area(at, s.r); if (!u.dead) u.sh += u.max * s.shield; }); }
      else if (s.k === 'zone') { const c = this.crowd(u, s.r), at = { c: c.c, r: c.r }, n = s.pool || 0, tick = () => { for (const e of this.foes(u)) if (dist(e, at) <= s.r) { this.hurt(e, p * 0.55 / n, u, 0, 1); if (s.slow) e.slow = this.t + s.slow; } }; go(at);
        this.on(s.at || 0.45, () => { for (const e of this.foes(u)) if (dist(e, at) <= s.r) M(e, n ? p * 0.5 : p); }); for (let i = 1; i <= n; i++) this.on(s.at + i * 0.5, tick); } // 장판은 0.5초마다
      else if (s.k === 'sweep') { const [x, y] = xy(u), ang = (e) => { const [a, b] = xy(e); return Math.atan2(a - x, b - y); }, g = ang(t); go(t); u.wait = 0.8; for (const e of F) if (dist(e, u) <= s.r) { let b = ang(e) - g; b -= Math.floor(b / 6.283185307179586) * 6.283185307179586; if (b > 6.28318) b = 0; this.on(HIT.compa(b), () => { if (!u.dead) M(e); }); } }
      else if (s.k === 'cut') { go(t, [t.i]); for (const a of s.ats) this.on(a, () => M(t, p / s.ats.length)); }
      else if (s.k === 'staple') { const d = this.far(u, t); go(t, [t.i]); u.wait = 0.65; u.rage = this.t + s.t; u.ras = s.as * STARS[u.star]; for (let i = 0; i < s.n; i++) this.on(HIT.stapler(d, i), () => M(t, p / s.n)); }
      else if (s.k === 'stab') { // 그림자로 가라앉았다가 가장 약한 적의 등 뒤에서 솟아요
        let e = F.reduce((a, b) => (b.hp < a.hp ? b : a)); const d = this.far(u, e), [ax, ay] = xy(u), [bx, by] = xy(e), x = bx + (bx - ax) / d * 0.95, y = by + (by - ay) / d * 0.95; go(e, [e.i]); u.tgt = e; u.wait = 0.95;
        this.on(HIT.blink(), () => { if (u.dead) return; const f = this.spot(e, x, y); if (f) this.put(u, f); this.ev.push(['bk', u.i, u.c, u.r]); if (e.dead) { const L = this.foes(u).filter((q) => dist(q, u) <= 1); if (L.length) u.tgt = e = L.reduce((a, b) => (b.hp < a.hp ? b : a)); } }); this.on(HIT.shadow(), () => { if (!u.dead) M(e); }); }
      else if (s.k === 'volley') { const L = [...F].sort((a, b) => dist(u, a) - dist(u, b)), E = Array.from({ length: s.n }, (_, i) => L[i % L.length]); go(t, E.map((e) => e.i)); const h = HIT[u.id]; E.forEach((e, i) => (h ? this.on(h(this.far(u, e), i), () => M(e)) : this.at(0.2 + i * 0.07, () => M(e)))); }
      else if (s.k === 'line') { const far = F.reduce((a, b) => { const c = (e) => this.onLine(u, e, s.wide).length; return c(b) > c(a) ? b : a; }), L = this.onLine(u, far, s.wide); go(far, L.map((e) => e.i)); this.on(s.at || 0.35, () => L.forEach((e) => M(e))); }
      else if (s.k === 'chain') { const L = [t]; while (L.length < s.n) { const z = L.at(-1), nx = F.filter((e) => !L.includes(e)).sort((a, b) => dist(z, a) - dist(z, b))[0]; if (!nx) break; L.push(nx); } go(t, L.map((e) => e.i)); L.forEach((e, i) => this.on(HIT.bulb(0, i), () => M(e))); }
      else if (s.k === 'heal') { const L = this.pals(u).sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, s.n); const h = HIT[u.id]; go(u, L.map((e) => e.i)); if (h) L.forEach((e, i) => this.on(h(0, i), () => { this.heal(e, p, u); if (s.shield && !e.dead) e.sh += p * 0.5; })); else this.at(0.3, () => { for (const e of L) this.heal(e, p, u); if (s.hurt) for (const e of this.foes(u)) this.hurt(e, u.pw * s.hurt, u, 0, 1); }); }
      else if (s.k === 'cheer') { go(u, this.pals(u).map((e) => e.i)); this.on(HIT.horn(), () => { for (const e of this.pals(u)) { e.cheer = this.t + s.t; e.cas = s.as * STARS[u.star]; } if (!u.dead) area(u, 1); }); }
      else if (s.k === 'pull') { const e = F.reduce((a, b) => (dist(u, b) > dist(u, a) ? b : a)); go(e, [e.i]); u.wait = 0.85; let on = false; this.on(HIT.pull(), () => { if (e.dead || u.dead) return; on = true; const f = this.spot(u, ...xy(e)); if (f) { this.put(e, f); this.ev.push(['lp', e.i, f.c, f.r, 2]); } e.stun = Math.max(e.stun, this.t + 0.5); u.tgt = e; }); this.on(HIT.magnet(), () => { if (on) M(e); }); } // 끌려오는 0.5초 동안은 못 움직여요
      else if (s.k === 'leap') { const c = this.crowd(u, s.r), f = near(c.c, c.r).find((q) => !this.occ.has(key(q))) || u; this.put(u, f); this.ev.push(['lp', u.i, f.c, f.r, 1]); go(f); u.tgt = c; if (s.rage) { u.rage = this.t + 5; u.ras = s.rage; } this.at(0.5, () => { if (!u.dead) area(u, s.r); }); }
      else if (s.k === 'roots') { go(u, F.map((e) => e.i)); this.at(0.45, () => { for (const e of this.foes(u)) M(e); for (const e of this.pals(u)) this.heal(e, e.max * s.heal, u); }); }
    }
    onLine(u, t, wide) { const [ax, ay] = xy(u), [bx, by] = xy(t), l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1, dx = (bx - ax) / l, dy = (by - ay) / l; return this.foes(u).filter((e) => { const [x, y] = xy(e), a = (x - ax) * dx + (y - ay) * dy; return a > 0 && Math.abs((x - ax) * dy - (y - ay) * dx) < (wide ? 1.15 : 0.7); }); }
    step() {
      this.ev = []; if (this.over) return this.ev; this.t += DT; const now = this.later.filter((q) => q[0] <= this.t + 1e-9); if (now.length) { this.later = this.later.filter((q) => q[0] > this.t + 1e-9); for (const q of now) q[1](); }
      const sec = Math.floor(this.t + 1e-9) !== Math.floor(this.t - DT + 1e-9);
      for (const u of this.u) {
        if (u.dead) continue; if (sec && u.reg) this.heal(u, u.max * u.reg, u, 1); if (this.t > MAXT - 8 && sec) this.hurt(u, u.max * 0.1 * (1 + u.ar / 100), null); if (u.dead) continue;
        if (u.stun > this.t) continue; u.wait -= DT; if (u.wait > 1e-9) continue;
        if (!u.tgt || u.tgt.dead || (dist(u, u.tgt) > u.range && !u.stick)) { const F = this.foes(u); if (!F.length) continue;
          if (!u.first && u.d.role === 'sneak') { const e = F.reduce((a, b) => (dist(u, b) > dist(u, a) ? b : a)), f = near(e.c, e.r).find((q) => !this.occ.has(key(q))); if (f) { this.put(u, f); this.ev.push(['lp', u.i, f.c, f.r]); u.wait = 0.35; } u.tgt = e; u.first = 1; continue; }
          u.first = 1; u.tgt = F.reduce((a, b) => (dist(u, b) < dist(u, a) ? b : a)); }
        if (u.mana >= u.need && u.d.sk) { this.cast(u); continue; }
        if (dist(u, u.tgt) <= u.range) { this.swing(u, u.tgt); u.wait = 1 / (u.as * (1 + (u.rage > this.t ? u.ras : 0) + (u.cheer > this.t ? u.cas : 0)) * (u.slow > this.t ? 0.65 : 1)); } else if (!this.walk(u, u.tgt)) u.wait = 0.15;
      }
      const L = [0, 1].map((k) => this.u.filter((x) => !x.dead && x.team === k)); if (!L[0].length || !L[1].length || this.t >= MAXT) this.over = { win: L[0].length && !L[1].length ? 0 : L[1].length && !L[0].length ? 1 : -1, left: L.map((x) => x.length), power: L.map((x) => x.reduce((a, y) => a + (y.d.cost > 3 ? 2 : 1), 0)) };
      return this.ev;
    }
    run() { while (!this.over) this.step(); return this.over; }
  }

  // ---------- 한 판: 돈, 상점, 레벨, 8명 ----------
  const ODDS = [null, [100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [75, 25, 0, 0, 0], [55, 30, 15, 0, 0], [40, 35, 22, 3, 0], [27, 35, 30, 8, 0], [19, 30, 34, 15, 2], [15, 22, 30, 25, 8], [9, 15, 26, 30, 20]];
  const XP = [0, 2, 2, 6, 10, 20, 32, 46, 66], MAXLV = 9, COPIES = [0, 22, 20, 16, 12, 9], CREEP = { 1: 1, 2: 1, 7: 1, 13: 1, 19: 1, 25: 1 };
  const MOB = { 1: [['popcorn', 1, 3, 4]], 2: [['popcorn', 1, 2, 4], ['popcorn', 1, 4, 4]], 7: [['tteok', 1, 3, 4], ['froggy', 1, 2, 6], ['froggy', 1, 4, 6]], 13: [['magnet', 2, 2, 4], ['magnet', 2, 4, 4], ['bulb', 2, 3, 7], ['bulb', 1, 1, 7]], 19: [['namu', 1, 3, 4], ['tteok', 2, 1, 4], ['tteok', 2, 5, 4], ['comet', 2, 3, 7], ['ink', 2, 2, 7]], 25: [['namu', 2, 3, 4], ['curls', 2, 1, 4], ['curls', 2, 5, 4], ['book', 2, 3, 7], ['comet', 2, 5, 7]] };
  const BOTN = ['몽당연필', '젤리곰', '초코우유', '달고나', '새콤이', '콩떡', '바나나킥', '말랑이', '호두과자', '알사탕', '깍두기', '왕눈이', '소다팝', '감자칩'];
  const price = (u) => BY[u.id].cost * 3 ** (u.star - 1) - (u.star > 1 && BY[u.id].cost > 1 ? 1 : 0);

  class Game {
    constructor(seed = 1, { humans = [{ uid: 0, name: '나' }], hard = 1 } = {}) {
      this.R = rng(seed); this.hard = hard; this.round = 0; this.n = 0; this.pool = Object.fromEntries(U.map((u) => [u.id, COPIES[u.cost]])); const N = [...BOTN].sort(() => this.R() - 0.5);
      this.p = Array.from({ length: 8 }, (_, i) => ({ i, uid: humans[i] ? humans[i].uid : null, name: humans[i] ? humans[i].name : N[i], bot: !humans[i], pick: null, hp: 100, gold: 0, lv: 1, xp: 0, bench: Array(BENCH).fill(null), board: [], shop: [], items: [], lock: false, streak: 0, dead: 0, last: -1, love: null, skill: this.R() })); this.out = [];
      for (const p of this.p) this.gain(p, this.rand(1)); this.next();
    }
    live() { return this.p.filter((p) => !p.dead); }
    rand(c) { const L = U.filter((u) => u.cost === c && this.pool[u.id] > 0), s = L.reduce((a, u) => a + this.pool[u.id], 0); let k = this.R() * s; for (const u of L) if ((k -= this.pool[u.id]) < 0) return u.id; return L.length ? L.at(-1).id : null; }
    all(p) { return [...p.board, ...p.bench.filter(Boolean)]; }
    // ----- 상점 -----
    back(p) { for (const id of p.shop) if (id) this.pool[id]++; p.shop = []; }
    fill(p) { this.back(p); const O = ODDS[p.lv]; for (let i = 0; i < 5; i++) { let k = this.R() * 100, c = 0; while (c < 4 && (k -= O[c]) >= 0) c++; let id = this.rand(c + 1); for (let q = c; !id && q > 0; q--) id = this.rand(q); if (id) this.pool[id]--; p.shop.push(id); } }
    make(id) { return { uid: ++this.n, id, star: 1, items: [], c: 0, r: 0 }; }
    gain(p, id) { if (!id) return false; this.pool[id]--; return this.join(p, id); }
    join(p, id) { const at = p.bench.indexOf(null), same = this.all(p).filter((u) => u.id === id && u.star === 1).length; if (at < 0 && same < 2) return false; const u = this.make(id); if (at < 0) p.bench.push(u); else p.bench[at] = u; this.merge(p, id); return true; }
    merge(p, id) {
      for (let s = 1; s < 3; s++) { const L = this.all(p).filter((u) => u.id === id && u.star === s); if (L.length < 3) continue; const on = p.board.find((u) => L.includes(u)), k = on || L[0], rest = L.filter((u) => u !== k).slice(0, 2); k.star++; k.fresh = 1;
        for (const u of rest) { for (const x of u.items) if (k.items.length < 2) k.items.push(x); else p.items.push(x); this.drop(p, u); } }
      if (p.bench.length > BENCH) { const x = p.bench.pop(); if (x) { const at = p.bench.indexOf(null); if (at >= 0) p.bench[at] = x; else p.bench.push(x); } }
    }
    drop(p, u) { const i = p.bench.indexOf(u); if (i >= 0) p.bench[i] = null; else p.board.splice(p.board.indexOf(u), 1); }
    buy(p, i) { const id = p.shop[i]; if (!id || p.gold < BY[id].cost) return false; if (!this.join(p, id)) return false; p.gold -= BY[id].cost; p.shop[i] = null; return true; }
    sell(p, u) { if (!this.all(p).includes(u)) return false; p.gold += price(u); p.items.push(...u.items); this.pool[u.id] += 3 ** (u.star - 1); this.drop(p, u); return true; }
    roll(p) { if (p.gold < 2) return false; p.gold -= 2; this.fill(p); return true; }
    addXp(p, n) { if (p.lv >= MAXLV) return; p.xp += n; while (p.lv < MAXLV && p.xp >= XP[p.lv]) { p.xp -= XP[p.lv]; p.lv++; } if (p.lv >= MAXLV) p.xp = 0; }
    study(p) { if (p.gold < 4 || p.lv >= MAXLV) return false; p.gold -= 4; this.addXp(p, 4); return true; }
    // ----- 자리 옮기기: to = { c, r } 판 위, { b } 대기석 -----
    move(p, u, to) {
      const from = p.bench.indexOf(u), on = from < 0; if (on && !p.board.includes(u)) return false;
      if (to.b != null) { if (to.b < 0 || to.b >= BENCH) return false; const o = p.bench[to.b]; if (o === u) return true; if (on) { p.board.splice(p.board.indexOf(u), 1); if (o) { o.c = u.c; o.r = u.r; p.board.push(o); } } else p.bench[from] = o; p.bench[to.b] = u; return true; }
      if (to.r < 4 || to.r > 7 || to.c < 0 || to.c >= COLS) return false; const o = p.board.find((x) => x.c === to.c && x.r === to.r); if (o === u) return true;
      if (on) { if (o) { o.c = u.c; o.r = u.r; } } else { if (!o && p.board.length >= p.lv) return false; p.bench[from] = o || null; if (o) p.board.splice(p.board.indexOf(o), 1); p.board.push(u); } u.c = to.c; u.r = to.r; return true;
    }
    equip(p, k, u) { const it = p.items[k]; if (!it || u.items.length >= 2 || !this.all(p).includes(u)) return false; p.items.splice(k, 1); u.items.push(it); return true; }
    // ----- 라운드 -----
    next() { // 준비 시간 시작: 돈, 경험치, 새 상점
      this.round++; const r = this.round; for (const p of this.live()) { const base = r === 1 ? 3 : r === 2 ? 3 : r === 3 ? 4 : 5, it = Math.min(5, Math.floor(p.gold / 10)), st = Math.abs(p.streak) >= 5 ? 3 : Math.abs(p.streak) >= 4 ? 2 : Math.abs(p.streak) >= 2 ? 1 : 0; p.pay = { base, it, st }; p.gold += base + it + st; if (r > 1) this.addXp(p, 2); if (p.lock) p.lock = false; else this.fill(p); }
      for (const p of this.live()) { if (r === 1) this.give(p); if (p.bot) this.think(p); }
    }
    offer() { const L = [...IK].sort(() => this.R() - 0.5); return L.slice(0, 3); }
    give(p) { if (p.bot) p.items.push(IK[Math.floor(this.R() * IK.length)]); else { if (p.pick) p.items.push(p.pick[0]); p.pick = this.offer(); } } // 도구: 로봇은 아무거나, 사람은 셋 중 하나를 골라요
    choose(p, k) { if (!p.pick || !p.pick.includes(k)) return false; p.items.push(k); p.pick = null; return true; }
    creep() { return !!CREEP[this.round]; }
    // 준비 끝: 남은 자리가 있으면 대기석에서 채우고, 상대를 정하고, 모든 전투를 끝까지 계산해요
    start() {
      for (const p of this.live()) this.fillBoard(p); const L = this.live(), add = (a, b, mob, ghost) => { const seed = Math.floor(this.R() * 2 ** 31), snap = (B) => B.map((u) => ({ uid: u.uid, id: u.id, star: u.star, items: [...u.items], c: u.c, r: u.r, w: u.w })), A = snap(a.board), B = snap(mob || b.board), f = new Fight(A, B, seed); f.run(); this.fights.push({ a, b, ghost, seed, A, B, t: f.t, over: f.over, f }); }; this.fights = [];
      if (this.creep()) { const M = MOB[this.round].map(([id, star, c, r]) => ({ id, star, c, r, items: [], w: this.round < 3 ? 0.55 : 0.8 })); for (const p of L) add(p, null, M); }
      else { const Q = [...L].sort(() => this.R() - 0.5); for (let t = 0; t < 12 && Q.some((p, i) => i % 2 === 0 && Q[i + 1] && p.last === Q[i + 1].i && L.length > 2); t++) Q.sort(() => this.R() - 0.5); if (Q.length % 2) { const g = Q.slice(0, -1)[Math.floor(this.R() * (Q.length - 1))]; Q.push({ ghost: g }); }
        for (let i = 0; i < Q.length; i += 2) { let [a, b] = [Q[i], Q[i + 1]]; const g = b.ghost; if (g) b = g; a.last = b.i; if (!g) b.last = a.i; add(a, b, null, !!g); } }
      return this.fights;
    }
    fillBoard(p) { const L = p.bench.filter(Boolean).sort((a, b) => price(b) - price(a)); while (p.board.length < p.lv && L.length) { const u = L.shift(), front = ROLE[BY[u.id].role].range === 1; let at = null; for (const r of front ? [4, 5, 6, 7] : [7, 6, 5, 4]) { for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!p.board.some((x) => x.c === c && x.r === r)) { at = { c, r }; break; } if (at) break; } if (!at || !this.move(p, u, at)) break; } }
    // 전투 결과대로 체력을 깎고 다음 라운드로 가요
    fightOf(p) { return this.fights.find((x) => x.a === p) || this.fights.find((x) => x.b === p && !x.ghost) || null; }
    finish() {
      const r = this.round, hit = (p, n) => { p.hp -= n; p.lost = n; }, res = [];
      for (const x of this.fights) { const o = x.over, D = (k) => (x.b ? 2 + Math.floor(r / 3) + o.power[k] : Math.min(6, o.power[k] * 2)), done = (p, w, n) => { p.lost = 0; if (w) { if (x.b) { p.gold++; p.streak = p.streak > 0 ? p.streak + 1 : 1; } } else { if (x.b) p.streak = p.streak < 0 ? p.streak - 1 : -1; hit(p, n); } }; done(x.a, o.win === 0, o.win < 0 ? 2 + Math.floor(r / 3) : D(1)); if (x.b && !x.ghost) done(x.b, o.win === 1, o.win < 0 ? 2 + Math.floor(r / 3) : D(0)); res.push({ a: x.a.i, b: x.b ? x.b.i : -1, win: o.win }); }
      const D = this.p.filter((p) => !p.dead && p.hp <= 0).sort((a, b) => a.hp - b.hp); let left = this.live().length; for (const p of D) { p.dead = left--; p.hp = 0; for (const u of this.all(p)) this.pool[u.id] += 3 ** (u.star - 1); this.back(p); this.out.push(p.i); } if (left === 1) this.live()[0].dead = 1; else if (left < 1) D.at(-1).dead = 1;
      if (this.creep()) for (const p of this.live()) this.give(p); this.over = this.p.some((p) => p.dead === 1); if (!this.over) this.next(); return res;
    }
    // ----- 로봇의 생각 -----
    power(p, L) { return L.reduce((a, u) => a + BY[u.id].cost ** 0.7 * STARM[u.star] * (1 + u.items.length * 0.15), 0) * (1 + traitsOf(L).reduce((a, t) => a + t.lv * 0.11, 0)); }
    best(p, n) { const L = this.all(p), T0 = []; while (T0.length < n && T0.length < L.length) { let b = null, bv = -1; for (const u of L) { if (T0.includes(u)) continue; const v = this.power(p, [...T0, u]) - (T0.some((x) => x.id === u.id) ? 0.6 : 0); if (v > bv) { bv = v; b = u; } } T0.push(b); } return T0; }
    arrange(p) { // 가장 센 조합을 골라 앞뒤로 세워요 ("자동 배치" 단추도 이걸 써요)
      const best = this.best(p, p.lv), rest = this.all(p).filter((u) => !best.includes(u)); if (rest.length > BENCH) return; p.bench = [...rest, ...Array(BENCH)].slice(0, BENCH).map((x) => x || null); p.board = []; const F = [3, 2, 4, 1, 5, 0, 6], cnt = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const u of best.sort((a, b) => price(b) - price(a))) { const R = BY[u.id].role; let r = { tank: 4, brute: 4, sneak: 5, gun: 7, snipe: 7, toss: 6, help: 6 }[R]; while (cnt[r] >= 7) r = r === 4 ? 5 : r - 1; u.r = r; u.c = R === 'gun' || R === 'snipe' ? [0, 6, 1, 5, 2, 4, 3][cnt[r]] : F[cnt[r]]; cnt[r]++; p.board.push(u); }
    }
    think(p) {
      const hard = this.hard, own = () => this.all(p), cnt = (id) => own().filter((u) => u.id === id).reduce((a, u) => a + 3 ** (u.star - 1), 0), tr = () => { const o = {}; for (const u of this.best(p, p.lv)) for (const t of BY[u.id].traits) o[t] = (o[t] || 0) + 1; return o; };
      const want = (id) => { const c = cnt(id), d = BY[id]; if (c >= 9) return 0; const o = tr(); return (c ? 2 + (c % 3) * 1.5 : 0) + d.traits.reduce((a, t) => a + Math.min(3, o[t] || 0) * 0.55, 0) + (d.cost - p.lv / 2.4) * 0.35 + (own().length < p.lv + 2 ? 2 : 0); };
      const shop = () => { for (let i = 0; i < 5; i++) { const id = p.shop[i]; if (!id) continue; if (want(id) > (hard ? 2.1 : 2.9) && p.gold >= BY[id].cost) { if (!this.buy(p, i)) { const w = p.bench.filter(Boolean).sort((a, b) => want(a.id) + a.star * 3 - want(b.id) - b.star * 3)[0]; if (w && want(w.id) + w.star * 3 - 3 < want(id)) { this.sell(p, w); this.buy(p, i); } } } } };
      shop(); const r = this.round, goal = r < 4 ? 3 : r < 6 ? 4 : r < 10 ? 5 : r < 14 ? 6 : r < 19 ? 7 : 8, need = p.hp < 40 || r > 16 ? 4 : hard ? 30 : 16; while (p.lv < goal && p.gold >= 4 + (p.lv < goal - 1 ? 0 : need / 2)) this.study(p);
      for (let n = 0; n < 14 && p.gold >= Math.max(6, need + 2); n++) { this.roll(p); shop(); } this.arrange(p);
      for (const u of p.bench.filter(Boolean)) if (r > 8 && cnt(u.id) === 1 && want(u.id) < 2 && p.bench.filter(Boolean).length > 5) this.sell(p, u);
      while (p.items.length) { const u = [...p.board].filter((x) => x.items.length < 2).sort((a, b) => price(b) - price(a))[0]; if (!u) break; const it = p.items[0], front = ROLE[BY[u.id].role].range === 1, fit = p.board.filter((x) => x.items.length < 2 && ((it === 'lunch' || it === 'book') === (BY[x.id].role === 'tank'))).sort((a, b) => price(b) - price(a))[0]; this.equip(p, 0, fit || u); if (front) continue; }
    }
  }
  return { COLS, ROWS, BENCH, DT, HIT, U, BY, ROLE, T, ITEMS, IK, ODDS, XP, MAXLV, CREEP, STARM, Fight, Game, traitsOf, lvOf, dist, near, xy, price, rng };
});
