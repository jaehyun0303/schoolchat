'use strict';
// ♟️ 디톡 전략전 — 규칙과 전투 계산. 서버(tactic.js), 화면(tactic-client.js), 시험(test/tactic.js)이 같이 써요.
// 같은 씨앗(seed)이면 언제나 같은 결과가 나와서, 서버는 씨앗과 자리만 보내고 전투 장면은 각자 기기에서 계산해요.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TacticSim = make(); })(this, () => {
  const COLS = 7, ROWS = 8, BENCH = 9, DT = 0.05, OVER = 30, MAXT = 45; // 30초가 지나면 연장전(공격 3배 빠름), 45초면 비겨요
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
    ['magnet', '사이보그맨', 3, 'tank', ['make', 'tank'], '해머 내려찍기', { k: 'stamp', r: 1, p: 0.8, stun: 1.3, shield: 0.2, at: 0.34 }, '해머 수트로 앞을 내려찍어 적들을 기절시키고 보호막을 얻어요'],
    ['cotton', '솜사', 3, 'help', ['snack', 'help'], '솜사탕 기계', { k: 'heal', n: 4, p: 0.9, shield: 1 }, '우리 편 4명을 치료하고 보호막을 줘요'],
    ['tteok', '감마거인', 3, 'tank', ['space', 'tank'], '운석 낙하', { k: 'leap', r: 1, p: 0.85, stun: 1.2 }, '적이 모인 곳에 뛰어내려 기절시켜요'],
    ['compa', '콤파', 3, 'sneak', ['pen', 'sneak'], '끝없는 동그라미', { k: 'sweep', r: 1, p: 1.15 }, '빙글 돌며 둘레의 적을 베어요'],
    ['froggy', '플라즈마 프로기', 3, 'gun', ['space', 'gun'], '개구리 연못', { k: 'zone', r: 1, p: 1.1, slow: 3 }, '적이 모인 곳에 플라즈마 연못을 만들어요'],
    ['ink', '가디언 소서러', 3, 'gun', ['pen', 'gun'], '천지의 문', { k: 'zone', r: 1, p: 0.95, stun: 0.8, at: 1 }, '적이 모인 곳의 땅이 열리고, 1초 뒤 하늘에서 마법진이 떨어져 폭발해요. 맞으면 기절해요'],
    ['bulb', '스톰브링어', 3, 'gun', ['make', 'gun'], '하늘의 번개', { k: 'chain', n: 5, p: 0.6, stun: 0.5 }, '하늘에서 번개를 불러 적 5명을 차례로 내려치고 잠깐 기절시켜요'],
    ['shadow', '블랙 재규어', 4, 'sneak', ['night', 'sneak'], '밤의 습격', { k: 'stab', p: 2.1 }, '밤 안개로 사라졌다가 가장 약한 적의 뒤에서 크게 할퀴어요'],
    ['tick', '미스틱플라워 쿠키', 4, 'help', ['snack', 'help'], '허무의 손길', { k: 'heal', n: 9, p: 0.6, hurt: 0.35 }, '우리 편 모두를 치료하고 적 모두에게 피해를 줘요'],
    ['curls', '컬스', 4, 'brute', ['night', 'rush'], '먹빛 신사', { k: 'nova', r: 2, p: 0.85, stun: 0.8 }, '넓게 먹빛을 터뜨려요'],
    ['shibuki', '시부키', 4, 'toss', ['night', 'toss'], '보랏빛 죽순', { k: 'zone', r: 2, p: 0.95, stun: 0.8 }, '죽순이 솟아 넓게 피해를 줘요'],
    ['comet', '별하', 4, 'snipe', ['space', 'snipe'], '초신성', { k: 'line', p: 1.15, wide: 1 }, '별빛 광선으로 한 줄을 쓸어버려요'],
    ['book', '바다요정 쿠키', 5, 'gun', ['snack', 'gun'], '바다 그 자체', { k: 'zone', r: 2, p: 0.95, stun: 1.2 }, '커다란 파도가 덮쳐요'],
    ['bang', '레제', 5, 'brute', ['night', 'rush'], '폭탄 변신', { k: 'leap', r: 2, p: 1, stun: 0.8, rage: 0.6 }, '뛰어들어 폭발하고 공격이 빨라져요'],
    ['silent', '사일런트 솔트 쿠키', 5, 'sneak', ['snack', 'sneak'], '검은 달', { k: 'zone', r: 2, p: 1.15 }, '검은 달이 떨어져요'],
    ['namu', '천년나무 쿠키', 5, 'tank', ['snack', 'tank'], '천 겹의 맥', { k: 'roots', p: 0.5, stun: 1.5, heal: 0.16 }, '모든 적을 뿌리로 묶고 우리 편을 치료해요'],
    ['magnes', '매그네스', 5, 'toss', ['make', 'toss'], '고철 덩어리', { k: 'roll', p: 2.2, at: 1, sp: 12 }, '고철을 모아 커다란 덩어리로 뭉쳐서 굴려요. 지나가는 길의 적에게 큰 피해를 주고 보호막을 바로 깨요']
  ].map(([id, name, cost, role, traits, skill, sk, desc]) => ({ id, name, cost, role, traits, skill, sk, desc }));
  const BY = Object.fromEntries(U.map((u) => [u.id, u]));
  const COSTM = [0, 1, 1.15, 1.32, 1.55, 1.9], SKILL = [0, 230, 270, 320, 410, 560], STARM = [0, 1, 1.8, 3.24], STARA = [0, 1, 1.5, 2.25], STARS = [0, 1, 1.5, 2.5];

  // ---------- 기술 이펙트의 시간표 ----------
  // public/pop/ditok_vfx3d.js의 fx.hits와 똑같아요 (test/tactic.js가 둘을 맞대 봐요). d는 화면 거리, i는 몇 번째
  const HIT = {
    pencil: (d, i) => i * 0.12 + 0.05 + Math.min(0.22, 0.06 + d * 0.03), stapler: (d, i) => i * 0.065 + 0.04 + Math.min(0.16, 0.05 + d * 0.02),
    bulb: (d, i) => 0.12 + i * 0.12 + 0.07, cotton: (d, i) => 0.1 + i * 0.07 + 0.5, splash: (d, i) => 0.05 + i * 0.05 + 0.26, horn: () => 0.45, shadow: () => 0.86, blink: () => 0.62,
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
  // 별 스티커로 만든 배지는 특성을 하나 더해 줘요. 같은 팡이가 둘이면 한 번만 세요
  const tagsOf = (u) => [...new Set([...BY[u.id].traits, ...(u.items || []).map((k) => ITEMS[k] && ITEMS[k].tag).filter(Boolean)])];
  function traitsOf(list) { const seen = new Set(), n = {}; for (const u of list) for (const t of tagsOf(u)) { if (seen.has(u.id + t)) continue; seen.add(u.id + t); n[t] = (n[t] || 0) + 1; } return Object.entries(n).map(([k, c]) => ({ k, n: c, lv: lvOf(k, c) })).sort((a, b) => b.lv - a.lv || b.n - a.n); }

  // ---------- 도구: 재료 9개. 둘을 한 팡이에게 끼우면 완성 도구가 돼요 ----------
  // m: 능력치. ad·as·ap·ls(피해 흡수)·amp(주는 피해)·dr(받는 피해)·hpp(체력)는 비율, hp·ar·mr·mana는 그대로 더해요. fx: 특별한 힘
  const PARTS = {
    sauce: ['매운 소스', '🌶️', { ad: 0.1 }], soda: ['에너지 소다', '🥤', { as: 0.1 }], wand: ['형광펜', '🖍️', { ap: 0.1 }], clock: ['알람 시계', '⏰', { mana: 15 }], book: ['두꺼운 책', '📚', { ar: 20 }], coat: ['우산', '☂️', { mr: 20 }], lunch: ['도시락', '🍱', { hp: 150 }], lens: ['돋보기', '🔍', { crit: 0.2 }], star: ['별 스티커', '⭐', {}]
  };
  const MADE = {
    'sauce+sauce': ['불꽃 소스', '🔥', { ad: 0.55, amp: 0.08 }], 'sauce+soda': ['거인 사냥꾼', '🥊', { ad: 0.25, as: 0.1, ap: 0.2 }, 'giant', '체력이 많은 적에게 피해 +20%'], 'sauce+wand': ['나눔 찻잔', '🍵', { ad: 0.15, ap: 0.15, ls: 0.2 }, 'share', '흡수한 만큼 가장 다친 우리 편도 치료해요'],
    'sauce+clock': ['돌격 팽이', '🌀', { ad: 0.15, ap: 0.15, mana: 15 }, 'spin', '평타마다 마나 +5'], 'sauce+book': ['그림자 망토', '🌑', { ad: 0.1, as: 0.15, ar: 20 }, 'veil', '체력이 60% 아래가 되면 한 번, 잠깐 숨어서 아무도 못 때려요'], 'sauce+coat': ['딸기 주스', '🧃', { ad: 0.2, ap: 0.2, mr: 20, ls: 0.2 }, 'berry', '체력이 40% 아래가 되면 한 번, 최대 체력 25% 보호막'],
    'sauce+lunch': ['힘센 벨트', '💪', { ad: 0.15, hp: 200 }, 'belt', '체력이 60% 아래가 되면 한 번, 체력 +25%와 공격력 +35%'], 'sauce+lens': ['끝없는 가위', '✂️', { ad: 0.35, crit: 0.35 }, 'skc', '기술도 치명타가 터져요'],
    'soda+soda': ['빨간 폭죽', '🧨', { as: 0.35, amp: 0.06 }, 'burn', '때린 적이 5초 동안 불타고 회복이 줄어요'], 'soda+wand': ['폭주 바람개비', '🎡', { as: 0.1, ap: 0.1 }, 'stack', '평타마다 공격 속도 +5% (끝없이 쌓여요)'], 'soda+clock': ['정전기 풍선', '🎈', { as: 0.15, ap: 0.35, mana: 15 }, 'mrs', '때린 적의 마법 저항력 -30%'], 'soda+book': ['거인의 의지', '🏆', { as: 0.1, ar: 20 }, 'titan', '때리거나 맞을 때마다 공격력과 기술 +2% (25번까지)'],
    'soda+coat': ['두 갈래 화살', '🏹', { ad: 0.15, as: 0.1, mr: 20 }, 'bolt', '평타가 다른 적 하나도 55%로 맞혀요'], 'soda+lunch': ['게임기', '🎮', { as: 0.1, ap: 0.15, hp: 150 }, 'nash', '기술을 쓰면 5초 동안 공격 속도 +40%'], 'soda+lens': ['귓속말', '🤫', { ad: 0.15, as: 0.25, crit: 0.2 }, 'ars', '때린 적의 방어력 -30%'],
    'wand+wand': ['마법사 모자', '🎩', { ap: 0.5, amp: 0.15 }], 'wand+clock': ['천사 스탬프', '🪽', { ap: 0.2, mana: 15 }, 'arch', '5초마다 기술 세기 +20%'], 'wand+book': ['종이 왕관', '👑', { ap: 0.25, ar: 20, hp: 100 }, 'crown', '최대 체력 25% 보호막을 갖고 시작해요'], 'wand+coat': ['짜릿 건전지', '🔋', { ap: 0.15, mr: 35, hp: 200 }, 'ionic', '2칸 안의 적은 마법 저항력 -30%, 기술을 쓰면 감전돼요'],
    'wand+lunch': ['뜨거운 냄비', '🍲', { ap: 0.25, as: 0.1, hp: 150 }, 'burn', '때린 적이 5초 동안 불타고 회복이 줄어요'], 'wand+lens': ['보석 장갑', '💎', { ap: 0.35, crit: 0.35 }, 'skc', '기술도 치명타가 터져요'],
    'clock+clock': ['파란 물감', '💧', { mana: 20, ad: 0.15, ap: 0.15 }, 'blue', '기술에 필요한 마나 -10'], 'clock+book': ['구명조끼', '🦺', { mana: 20, ar: 20, hp: 100 }, 'vow', '체력이 40% 아래가 되면 한 번, 최대 체력 25% 보호막과 방어력 +20'], 'clock+coat': ['안전모', '⛑️', { mana: 15, mr: 25, ap: 0.15 }, 'helm', '맞을 때마다 마나가 더 차고, 평타마다 마나 +2'], 'clock+lunch': ['회복 분수', '⛲', { mana: 15, hp: 250 }, 'well', '5초마다 1칸 안의 우리 편이 잃은 체력의 12%를 회복해요'],
    'clock+lens': ['정의의 주먹', '⚖️', { mana: 15, crit: 0.2, ad: 0.15, ap: 0.15, ls: 0.12 }],
    'book+book': ['선인장 갑옷', '🌵', { ar: 65, hpp: 0.07 }, 'thorn', '평타를 맞으면 둘레의 적을 찔러요'], 'book+coat': ['돌하르방', '🗿', { ar: 30, mr: 30, hp: 100 }, 'garg', '나를 노리는 적 하나마다 방어력과 마법 저항력 +10'], 'book+lunch': ['손난로', '☀️', { ar: 20, hp: 250, hpp: 0.07 }, 'sun', '2초마다 2칸 안의 적 하나를 불태워요'], 'book+lens': ['굳센 심장', '❤️‍🔥', { ar: 20, crit: 0.2, hp: 250, dr: 0.1 }],
    'coat+coat': ['용 비늘', '🐲', { mr: 75, hpp: 0.09 }, 'scale', '2초마다 최대 체력의 2.5%를 회복해요'], 'coat+lunch': ['안개 장막', '🌫️', { mr: 20, hp: 250 }, 'mist', '2칸 안의 적은 방어력 -30%'], 'coat+lens': ['미끌 비누', '🧼', { as: 0.3, crit: 0.2, mr: 20 }, 'slip', '14초 동안 기절하거나 느려지지 않아요'],
    'lunch+lunch': ['5단 도시락', '🧺', { hp: 600, hpp: 0.12 }], 'lunch+lens': ['뿅망치', '🔨', { hp: 150, as: 0.1, crit: 0.2, ap: 0.1, amp: 0.15 }],
    'lens+lens': ['요술 장갑', '🧤', { crit: 0.2, hp: 150 }, 'magic', '전투마다 완성 도구 2개가 나와요 (다른 도구는 못 끼워요)'],
    'sauce+star': ['돌격 배지', '💥', { hp: 150 }, 0, 0, 'rush'], 'soda+star': ['사수 배지', '🎯', { as: 0.1 }, 0, 0, 'gun'], 'wand+star': ['우주 배지', '🪐', { ap: 0.1 }, 0, 0, 'space'], 'clock+star': ['발명품 배지', '💡', { mana: 15 }, 0, 0, 'make'], 'book+star': ['탱커 배지', '🛡️', { ar: 20 }, 0, 0, 'tank'], 'coat+star': ['밤의 배지', '🌙', { mr: 20 }, 0, 0, 'night'], 'lunch+star': ['간식 배지', '🍪', { hp: 150 }, 0, 0, 'snack'], 'lens+star': ['암살 배지', '🗡️', { crit: 0.2 }, 0, 0, 'sneak'],
    'star+star': ['대장 왕관', '🏅', { hp: 150 }, 'cap', '판에 한 명 더 올릴 수 있어요']
  };
  const MW = { ad: '공격력', as: '공격 속도', ap: '기술 세기', ls: '피해 흡수', amp: '주는 피해', dr: '받는 피해', hpp: '체력', crit: '치명타', hp: '체력', ar: '방어력', mr: '마법 저항력', mana: '시작 마나' };
  const words = (m) => Object.entries(m).map(([k, v]) => `${MW[k]} ${k === 'dr' ? '-' : '+'}${['hp', 'ar', 'mr', 'mana'].includes(k) ? v : Math.round(v * 100) + '%'}`).join(', ');
  const ITEMS = {}; for (const [k, [name, ic, m]] of Object.entries(PARTS)) ITEMS[k] = { name, ic, m, part: 1, d: words(m) || '재료와 합치면 특성 배지가 돼요' };
  for (const [k, [name, ic, m, fx, t, tag]] of Object.entries(MADE)) ITEMS[k] = { name, ic, m, fx: fx || null, tag: tag || null, of: k.split('+'), d: [words(m), t, tag && `${T[tag].name} 특성이 생겨요`].filter(Boolean).join('. ') };
  const PK = Object.keys(PARTS), mix = (a, b) => (ITEMS[a] && ITEMS[a].part && ITEMS[b] && ITEMS[b].part ? [a, b].sort((x, y) => PK.indexOf(x) - PK.indexOf(y)).join('+') : null), BASIC = PK.slice(0, 8), FULL = Object.keys(MADE).filter((k) => !k.includes('star')), SLOTS = 3;

  // ---------- 증강: 2-1, 3-2, 4-2에 셋 중 하나를 골라요. t: 1 실버, 2 골드, 3 프리즘. m은 우리 편 모두의 능력치 ----------
  const A = (t, name, ic, d, o) => ({ t, name, ic, d, ...o }), AUG = {
    meal1: A(1, '든든한 아침', '🍚', '우리 편 체력 +120', { m: { hp: 120 } }), spicy1: A(1, '매콤한 간식', '🌶️', '우리 편 공격력과 기술 +8%', { m: { ad: 0.08, ap: 0.08 } }), shoes1: A(1, '가벼운 운동화', '👟', '우리 편 공격 속도 +10%', { m: { as: 0.1 } }), coat1: A(1, '두툼한 겉옷', '🧥', '우리 편 방어력과 마법 저항력 +12', { m: { ar: 12, mr: 12 } }),
    cash1: A(1, '용돈 봉투', '💵', '바로 10골드', { gold: 10 }), part1: A(1, '재료 상자', '📦', '재료 1개와 3골드', { gold: 3, part: 1 }), xp1: A(1, '예습', '📖', '바로 경험치 8', { xp: 8 }), roll1: A(1, '단골손님', '🛒', '라운드마다 새로고침 1번 공짜', { roll: 1 }), pal1: A(1, '단짝 친구', '🤝', '2성 1골드 팡이 한 명', { unit: [1, 2] }), band1: A(1, '반창고', '🩹', '라운드마다 내 체력 +2', { mend: 2 }),
    meal2: A(2, '특대 급식', '🍛', '우리 편 체력 +250', { m: { hp: 250 } }), spicy2: A(2, '불타는 의지', '🔥', '우리 편 공격력과 기술 +15%', { m: { ad: 0.15, ap: 0.15 } }), shoes2: A(2, '바람 신발', '💨', '우리 편 공격 속도 +20%', { m: { as: 0.2 } }), bubble2: A(2, '비눗방울', '🫧', '우리 편 모두 체력 18% 보호막으로 시작', { m: { sh: 0.18 } }), straw2: A(2, '흡수 빨대', '🥤', '우리 편 피해 흡수 +14%', { m: { ls: 0.14 } }), mana2: A(2, '미리 준비', '⏰', '우리 편 시작 마나 +20', { m: { mana: 20 } }),
    cash2: A(2, '두둑한 지갑', '👛', '바로 22골드', { gold: 22 }), item2: A(2, '완성품 상자', '🎁', '완성 도구 1개', { full: 1 }), bank2: A(2, '부자 저금통', '🐷', '이자를 7골드까지 받아요', { bank: 7 }), star2: A(2, '별 스티커 묶음', '⭐', '별 스티커 1개와 재료 1개', { star: 1, part: 1 }), study2: A(2, '보충 수업', '✏️', '경험치를 살 때마다 +2', { study: 2 }),
    size3: A(3, '한 자리 더', '🪑', '판에 한 명 더 올려요', { size: 1 }), meal3: A(3, '거인의 식탁', '🍗', '우리 편 체력 +450', { m: { hp: 450 } }), spicy3: A(3, '한계 돌파', '☄️', '우리 편 공격력과 기술 +28%', { m: { ad: 0.28, ap: 0.28 } }), wall3: A(3, '단단한 마음', '🧱', '우리 편이 받는 피해 -15%', { m: { dr: 0.15 } }), cash3: A(3, '황금 돼지', '🪙', '바로 50골드', { gold: 50 }), item3: A(3, '보물 상자', '🧰', '완성 도구 2개', { full: 2 }), roll3: A(3, 'VIP 카드', '💳', '라운드마다 새로고침 3번 공짜', { roll: 3 }), boss3: A(3, '전설의 친구', '🌟', '5골드 팡이 한 명과 6골드', { unit: [5, 1], gold: 6 }), xp3: A(3, '월반', '🎓', '바로 경험치 28', { xp: 28 })
  };
  const sumM = (o, m) => { for (const k in m) o[k] = (o[k] || 0) + m[k]; return o; };

  // ---------- 육각 칸 ----------
  const cube = (c, r) => { const x = c - (r - (r & 1)) / 2; return [x, r, -x - r]; };
  const dist = (a, b) => { const p = cube(a.c, a.r), q = cube(b.c, b.r); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); };
  const near = (c, r) => (r & 1 ? [[1, 0], [-1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[1, 0], [-1, 0], [-1, -1], [0, -1], [-1, 1], [0, 1]]).map(([x, y]) => ({ c: c + x, r: r + y })).filter((p) => p.c >= 0 && p.c < COLS && p.r >= 0 && p.r < ROWS);
  const xy = (p) => [(p.c + (p.r & 1) * 0.5 - 3.25) * 1.5, (p.r - 3.5) * 1.3]; // 화면 좌표
  const key = (p) => p.c + p.r * COLS;

  // ---------- 전투 ----------
  // a, b: [{ id, star, items, c, r }] (둘 다 자기 쪽에서 본 자리, r은 4~7). b는 건너편으로 뒤집어요
  class Fight {
    constructor(a, b, seed = 1, augs = [[], []]) { // augs: 두 편의 증강
      this.R = rng(seed); this.t = 0; this.ev = []; this.later = []; this.over = null; this.u = []; this.occ = new Map();
      [a, b].forEach((L, team) => { const tr = Object.fromEntries(traitsOf(L).map((x) => [x.k, x.lv])), am = {}; for (const k of augs[team] || []) if (AUG[k]) sumM(am, AUG[k].m || {}); for (const q of L) this.add(q, team, tr, am); });
      for (const u of this.u) if (u.d.role === 'sneak') u.wait = 0.25; // 암살자는 시작하자마자 뒤로 뛰어요
    }
    add(q, team, tr, am = {}) {
      const d = BY[q.id], B = ROLE[d.role], s = q.star, tags = tagsOf(q), has = (k) => tags.includes(k), L = (k, v) => (tr[k] ? v[tr[k] - 1] : 0), w = q.w || 1, items = [...(q.items || [])]; if (items.includes('lens+lens')) { const P = FULL.filter((k) => k !== 'lens+lens'), i = Math.floor(this.R() * P.length); items.push(P[i], P[(i + 1 + Math.floor(this.R() * (P.length - 1))) % P.length]); }
      const m = sumM({}, q.w ? {} : am), fx = {}; for (const k of items) { const it = ITEMS[k]; if (!it) continue; sumM(m, it.m); if (it.fx) fx[it.fx] = 1; } const g = (k) => m[k] || 0, sn = has('snipe') && tr.snipe ? 1.3 : 1;
      const hp = (B.hp * COSTM[d.cost] * STARM[s] * w + g('hp')) * (1 + g('hpp') + (has('rush') ? L('rush', [0.2, 0.5]) : 0));
      const u = { i: this.u.length, uid: q.uid, id: q.id, d, star: s, team, items, fx, c: team ? COLS - 1 - q.c : q.c, r: team ? ROWS - 1 - q.r : q.r, hp, max: hp, sh: 0, need: B.mana - (fx.blue ? 10 : 0), range: B.range,
        ad: B.ad * COSTM[d.cost] * STARA[s] * w * (1 + g('ad') + (has('pen') ? L('pen', [0.2, 0.45, 0.9]) : 0)) * sn, as: B.as * (1 + g('as') + (has('gun') ? L('gun', [0.15, 0.3, 0.55]) : 0)),
        ar: B.ar + g('ar') + L('tank', [15, 40]) * (has('tank') ? 2 : 1), mr: (d.role === 'tank' ? 35 : 22) + g('mr'), pw: SKILL[d.cost] * STARS[s] * w * (1 + g('ap') + L('help', [0.15, 0.35])) * sn, amp: 1 + g('amp'), dr: g('dr'), crit: 0.25 + g('crit') + (has('sneak') ? L('sneak', [0.25, 0.55]) : 0),
        ls: g('ls') + (has('night') ? L('night', [0.25, 0.55]) : 0), reg: has('snack') ? L('snack', [0.02, 0.04, 0.07]) : 0, splash: has('toss') ? L('toss', [0.5, 1]) : 0, mg: 10 + (fx.spin ? 5 : 0) + (fx.helm ? 2 : 0), wait: 0, stun: 0, slow: 0, rage: 0, ras: 0, cheer: 0, tgt: null, dealt: 0, took: 0, healed: 0, dead: false, used: {}, st: 0, tn: 0, burn: 0, arS: 0, mrS: 0, hide: 0, nash: 0, prick: 0 };
      u.mana = Math.min(u.need - 10, L('make', [15, 30]) + g('mana')); if (u.crit > 1) { u.cd = 1.4 + (u.crit - 1) * 0.5; u.crit = 1; } else u.cd = 1.4;
      u.sh = hp * ((has('space') ? L('space', [0.2, 0.45]) : 0) + g('sh') + (fx.crown ? 0.25 : 0));
      if (this.occ.has(key(u))) { const f = this.free(u); u.c = f.c; u.r = f.r; } this.occ.set(key(u), u); this.u.push(u);
    }
    foes(u) { return this.u.filter((x) => !x.dead && x.team !== u.team); }
    seen(u) { const L = this.foes(u), V = L.filter((x) => x.hide <= this.t); return V.length ? V : L; }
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
    // magic: 0 물리, 1 마법, 2 고정 피해
    hurt(e, n, by, crit, magic) {
      if (e.dead || n <= 0) return; const t = this.t;
      if (by) { n *= by.amp; if (by.fx.giant && e.max > 1700) n *= 1.2; if (by.fx.titan && by.tn) n *= 1 + by.tn * 0.02; if (magic === 1 && by.fx.arch) n *= 1 + Math.floor(t / 5) * 0.2; if (magic === 1 && by.fx.skc && this.R() < by.crit) { n *= by.cd; crit = 1; } }
      if (magic !== 2) { const plus = e.fx.garg ? this.u.reduce((a, x) => a + (!x.dead && x.tgt === e ? 10 : 0), 0) : 0, k = magic ? (e.mr + plus) * (e.mrS > t ? 0.7 : 1) : (e.ar + plus) * (e.arS > t ? 0.7 : 1); n *= 100 / (100 + k); } n *= 1 - Math.min(0.6, e.dr);
      const all = n; if (e.sh > 0) { const s = Math.min(e.sh, n); e.sh -= s; n -= s; } const real = Math.min(e.hp, n); e.hp -= n; e.took += all; e.mana += Math.min(12, (all / e.max) * 55) * (e.fx.helm ? 1.5 : 1); if (e.fx.titan && e.tn < 25) e.tn++;
      if (by) { by.dealt += real + (all - n); if (by.ls && !by.dead) { const h = (real + all - n) * by.ls; this.heal(by, h, by, 1); if (by.fx.share) { const L = this.pals(by).filter((x) => x !== by); if (L.length) this.heal(L.reduce((a, b) => (b.hp / b.max < a.hp / a.max ? b : a)), h, by, 1); } } if (magic !== 2) { if (by.fx.burn) this.fire(e, by); if (by.fx.mrs) e.mrS = t + 5; if (by.fx.ars) e.arS = t + 5; } }
      this.ev.push(['h', e.i, Math.round(all), crit ? 1 : 0, magic === 1 ? 1 : 0]);
      if (e.hp <= 0) { e.hp = 0; e.dead = true; this.occ.delete(key(e)); this.ev.push(['x', e.i]); return; }
      const p = e.hp / e.max, once = (k) => !e.used[k] && (e.used[k] = 1); if (p < 0.6) { if (e.fx.veil && once('veil')) { e.hide = t + 1; e.burn = 0; for (const x of this.u) if (x.tgt === e) x.tgt = null; this.ev.push(['hd', e.i, 1]); } if (e.fx.belt && once('belt')) { e.hp += e.max * 0.25; e.max *= 1.25; e.ad *= 1.35; this.ev.push(['H', e.i, Math.round(e.max * 0.2)]); } }
      if (p < 0.4) { if (e.fx.berry && once('berry')) e.sh += e.max * 0.25; if (e.fx.vow && once('vow')) { e.sh += e.max * 0.25; e.ar += 20; e.mr += 20; } }
    }
    fire(e, by) { e.burn = this.t + 5; e.burnBy = by; }
    heal(u, n, by, quiet) { if (u.dead) return; n *= (u.burn > this.t ? 0.67 : 1) * (this.t > OVER ? 0.34 : 1); const k = Math.min(n, u.max - u.hp); if (k <= 0) return; u.hp += k; if (by) by.healed += k; if (!quiet) this.ev.push(['H', u.i, Math.round(k)]); }
    stun(u, t) { if (!u.dead && t && !(u.fx.slip && this.t < 14)) { u.stun = Math.max(u.stun, this.t + t); this.ev.push(['st', u.i, t]); } }
    at(t, f) { this.later.push([this.t + t, f]); }
    on(t, f) { this.at(Math.round(t / DT) * DT, f); } // 이펙트의 시각에 가장 가까운 박자에
    far(a, b) { const [x, y] = xy(a), [p, q] = xy(b); return Math.max(0.6, Math.sqrt((p - x) ** 2 + (q - y) ** 2)); }
    spot(c, x, y) { let best = null, bd = 1e9; for (const f of near(c.c, c.r)) { if (this.occ.has(key(f))) continue; const [p, q] = xy(f), d = (p - x) ** 2 + (q - y) ** 2; if (d < bd - 1e-9) { bd = d; best = f; } } return best; } // c 옆의 빈칸 중 (x, y)에 가장 가까운 칸
    swing(u, t) {
      const far = u.range > 1, crit = this.R() < u.crit, n = u.ad * (crit ? u.cd : 1) * (0.95 + this.R() * 0.1), fly = far ? 0.1 + dist(u, t) * 0.045 : 0.14; u.mana += u.mg; this.ev.push(['a', u.i, t.i, fly]);
      if (u.fx.stack) u.st++; if (u.fx.titan && u.tn < 25) u.tn++;
      this.at(fly, () => { this.hurt(t, n, u, crit); if (t.fx.thorn && !t.dead && this.t >= t.prick) { t.prick = this.t + 2; for (const e of this.foes(t)) if (dist(e, t) <= 1) this.hurt(e, 100 * t.star, null, 0, 1); } if (u.fx.bolt) { const o = this.foes(u).filter((e) => e !== t && dist(e, u) <= u.range + 1); if (o.length) this.hurt(o[Math.floor(this.R() * o.length)], n * 0.55, u); } if (u.splash) for (const e of this.foes(u)) if (e !== t && dist(e, t) <= 1) this.hurt(e, n * u.splash, u); });
    }
    // 적이 가장 많이 모인 곳
    crowd(u, r) { let best = null, bn = -1; for (const e of this.foes(u)) { const n = this.foes(u).filter((x) => dist(x, e) <= r).length + (e === u.tgt ? 0.5 : 0); if (n > bn) { bn = n; best = e; } } return best; }
    cast(u) {
      const s = u.d.sk, F = this.foes(u), p = u.pw * (s.p || 0), M = (e, n = p) => { this.hurt(e, n, u, 0, 1); if (s.stun) this.stun(e, s.stun); if (s.slow && !(e.fx.slip && this.t < 14)) e.slow = this.t + s.slow; }; if (!F.length) return; u.mana = 0; u.wait = 0.55; if (u.fx.nash) u.nash = this.t + 5; for (const e of F) if (e.fx.ionic && dist(e, u) <= 2) this.hurt(u, u.need * 1.6, e, 0, 1); if (u.dead) return;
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
      else if (s.k === 'roll') { // 고철을 모으는 동안 겨눈 쪽은 그대로예요. 굴리는 순간 길 위에 있는 적이 가까운 순서로 맞아요
        const far = F.reduce((a, b) => { const c = (e) => this.onLine(u, e, 1).length; return c(b) > c(a) ? b : a; }), to = { c: far.c, r: far.r }; go(to); u.wait = s.at + 0.5;
        this.on(s.at, () => { if (u.dead) return; this.ev.push(['rl', u.i, to.c, to.r]); for (const e of this.onLine(u, to, 1)) this.on(this.far(u, e) / s.sp, () => { if (e.dead) return; if (e.sh > 0) { e.sh = 0; this.ev.push(['sb', e.i]); } M(e); }); }); }
      else if (s.k === 'chain') { const L = [t]; while (L.length < s.n) { const z = L.at(-1), nx = F.filter((e) => !L.includes(e)).sort((a, b) => dist(z, a) - dist(z, b))[0]; if (!nx) break; L.push(nx); } go(t, L.map((e) => e.i)); L.forEach((e, i) => this.on(HIT.bulb(0, i), () => M(e))); }
      else if (s.k === 'heal') { const L = this.pals(u).sort((a, b) => a.hp / a.max - b.hp / b.max).slice(0, s.n); const h = HIT[u.id]; go(u, L.map((e) => e.i)); if (h) L.forEach((e, i) => this.on(h(0, i), () => { this.heal(e, p, u); if (s.shield && !e.dead) e.sh += p * 0.5; })); else this.at(0.3, () => { for (const e of L) this.heal(e, p, u); if (s.hurt) for (const e of this.foes(u)) this.hurt(e, u.pw * s.hurt, u, 0, 1); }); }
      else if (s.k === 'cheer') { go(u, this.pals(u).map((e) => e.i)); this.on(HIT.horn(), () => { for (const e of this.pals(u)) { e.cheer = this.t + s.t; e.cas = s.as * STARS[u.star]; } if (!u.dead) area(u, 1); }); }
      else if (s.k === 'leap') { const c = this.crowd(u, s.r), f = near(c.c, c.r).find((q) => !this.occ.has(key(q))) || u; this.put(u, f); this.ev.push(['lp', u.i, f.c, f.r, 1]); go(f); u.tgt = c; if (s.rage) { u.rage = this.t + 5; u.ras = s.rage; } this.at(0.5, () => { if (!u.dead) area(u, s.r); }); }
      else if (s.k === 'roots') { go(u, F.map((e) => e.i)); this.at(0.45, () => { for (const e of this.foes(u)) M(e); for (const e of this.pals(u)) this.heal(e, e.max * s.heal, u); }); }
    }
    onLine(u, t, wide) { const [ax, ay] = xy(u), [bx, by] = xy(t), l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1, dx = (bx - ax) / l, dy = (by - ay) / l; return this.foes(u).filter((e) => { const [x, y] = xy(e), a = (x - ax) * dx + (y - ay) * dy; return a > 0 && Math.abs((x - ax) * dy - (y - ay) * dx) < (wide ? 1.15 : 0.7); }); }
    // 1초마다: 특성 회복, 불타기, 둘레에 퍼지는 도구들
    pulse(u) {
      const s = Math.round(this.t), F = () => this.foes(u); if (u.reg) this.heal(u, u.max * u.reg, u, 1); if (u.fx.scale && s % 2 === 0) this.heal(u, u.max * 0.025, u, 1);
      if (u.fx.mist || u.fx.ionic) for (const e of F()) if (dist(e, u) <= 2) { if (u.fx.mist) e.arS = this.t + 1.2; if (u.fx.ionic) e.mrS = this.t + 1.2; } if (u.fx.sun && s % 2 === 0) { const L = F().filter((e) => dist(e, u) <= 2); if (L.length) this.fire(L[Math.floor(this.R() * L.length)], u); }
      if (u.fx.well && s % 5 === 0) for (const e of this.pals(u)) if (dist(e, u) <= 1) this.heal(e, (e.max - e.hp) * 0.12, u); if (u.burn > this.t) this.hurt(u, u.max * 0.01, u.burnBy && !u.burnBy.dead ? u.burnBy : null, 0, 2);
    }
    step() {
      this.ev = []; if (this.over) return this.ev; this.t += DT; const now = this.later.filter((q) => q[0] <= this.t + 1e-9); if (now.length) { this.later = this.later.filter((q) => q[0] > this.t + 1e-9); for (const q of now) q[1](); }
      const sec = Math.floor(this.t + 1e-9) !== Math.floor(this.t - DT + 1e-9);
      for (const u of this.u) {
        if (u.dead) continue; if (sec) this.pulse(u); if (u.dead) continue;
        if (u.stun > this.t) continue; u.wait -= DT; if (u.wait > 1e-9) continue;
        if (!u.tgt || u.tgt.dead || u.tgt.hide > this.t || dist(u, u.tgt) > u.range) { const F = this.seen(u); if (!F.length) continue;
          if (!u.first && u.d.role === 'sneak') { const e = F.reduce((a, b) => (dist(u, b) > dist(u, a) ? b : a)), f = near(e.c, e.r).find((q) => !this.occ.has(key(q))); if (f) { this.put(u, f); this.ev.push(['lp', u.i, f.c, f.r]); u.wait = 0.35; } u.tgt = e; u.first = 1; continue; }
          u.first = 1; u.tgt = F.reduce((a, b) => (dist(u, b) < dist(u, a) ? b : a)); }
        if (u.mana >= u.need && u.d.sk) { this.cast(u); continue; }
        if (dist(u, u.tgt) <= u.range) { this.swing(u, u.tgt); u.wait = 1 / Math.min(5, u.as * (1 + (u.rage > this.t ? u.ras : 0) + (u.cheer > this.t ? u.cas : 0) + u.st * 0.05 + (u.nash > this.t ? 0.4 : 0)) * (u.slow > this.t ? 0.65 : 1) * (this.t > OVER ? 3 : 1)); } else if (!this.walk(u, u.tgt)) u.wait = 0.15;
      }
      const L = [0, 1].map((k) => this.u.filter((x) => !x.dead && x.team === k)); if (!L[0].length || !L[1].length || this.t >= MAXT) this.over = { win: L[0].length && !L[1].length ? 0 : L[1].length && !L[0].length ? 1 : -1, left: L.map((x) => x.length) };
      return this.ev;
    }
    run() { while (!this.over) this.step(); return this.over; }
  }

  // ---------- 한 판: 돈, 상점, 레벨, 8명 ----------
  const ODDS = [null, [100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [75, 25, 0, 0, 0], [55, 30, 15, 0, 0], [45, 33, 20, 2, 0], [30, 40, 25, 5, 0], [19, 30, 40, 10, 1], [15, 20, 32, 30, 3], [10, 17, 25, 33, 15], [5, 10, 20, 40, 25]];
  const XP = [0, 2, 2, 6, 10, 20, 36, 60, 68, 68], MAXLV = 10, COPIES = [0, 30, 25, 18, 10, 9], HURT = [0, 0, 2, 6, 7, 10, 12, 17];
  // 라운드 번호 → [스테이지, 칸]. 1스테이지는 4칸(초밥, 몬스터 셋), 다음부터 7칸: 4번째는 회전초밥, 7번째는 몬스터
  const at = (r) => (r <= 4 ? [1, r] : [2 + Math.floor((r - 5) / 7), (r - 5) % 7 + 1]), kind = (r) => { const [s, k] = at(r); return s === 1 ? (k === 1 ? 'car' : 'pve') : k === 4 ? 'car' : k === 7 ? 'pve' : 'pvp'; }, label = (r) => at(r).join('-'), AUGR = ['2-1', '3-2', '4-2'], streakPay = (n) => { n = Math.abs(n); return n >= 6 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0; };
  const MOB = { '1-2': [['popcorn', 1, 3, 4]], '1-3': [['popcorn', 1, 2, 4], ['popcorn', 1, 4, 4]], '1-4': [['popcorn', 1, 2, 4], ['popcorn', 1, 4, 4], ['snip', 1, 3, 6]], '2-7': [['tteok', 1, 3, 4], ['froggy', 1, 2, 6], ['froggy', 1, 4, 6]], '3-7': [['magnet', 2, 2, 4], ['magnet', 2, 4, 4], ['bulb', 1, 3, 7], ['bulb', 1, 1, 7]], '4-7': [['namu', 1, 3, 4], ['tteok', 2, 1, 4], ['tteok', 2, 5, 4], ['comet', 1, 3, 7], ['ink', 2, 2, 7]], '5-7': [['namu', 2, 3, 4], ['curls', 2, 1, 4], ['curls', 2, 5, 4], ['book', 1, 3, 7], ['comet', 2, 5, 7]], '6-7': [['namu', 2, 3, 4], ['namu', 2, 1, 4], ['curls', 2, 5, 4], ['book', 2, 3, 7], ['comet', 2, 5, 7], ['silent', 2, 1, 6]] };
  // 몬스터를 이기면 나오는 것: p 재료, f 완성 도구 고르기, g 골드. 지면 첫 번째 것만
  const LOOT = { '1-2': ['p'], '1-3': ['p', 2], '1-4': ['p', 3], '2-7': ['p', 'p', 4], '3-7': ['p', 'p', 6], '4-7': ['p', 'p', 'p', 6], '5-7': ['f', 10], '6-7': ['f', 15] };
  const BOTN = ['몽당연필', '젤리곰', '초코우유', '달고나', '새콤이', '콩떡', '바나나킥', '말랑이', '호두과자', '알사탕', '깍두기', '왕눈이', '소다팝', '감자칩'];
  const price = (u) => BY[u.id].cost * 3 ** (u.star - 1) - (u.star > 1 && BY[u.id].cost > 1 ? 1 : 0);

  class Game {
    constructor(seed = 1, { humans = [{ uid: 0, name: '나' }], hard = 1 } = {}) {
      this.R = rng(seed); this.hard = hard; this.round = 0; this.n = 0; this.pool = Object.fromEntries(U.map((u) => [u.id, COPIES[u.cost]])); const N = [...BOTN].sort(() => this.R() - 0.5);
      this.p = Array.from({ length: 8 }, (_, i) => ({ i, uid: humans[i] ? humans[i].uid : null, name: humans[i] ? humans[i].name : N[i], bot: !humans[i], pick: null, hp: 100, gold: 0, lv: 1, xp: 0, bench: Array(BENCH).fill(null), board: [], shop: [], items: [], augs: [], free: 0, loot: [], lock: false, streak: 0, dead: 0, met: [], log: {}, skill: this.R() })); this.out = [];
      this.tiers = AUGR.map(() => { const k = this.R(); return k < 0.3 ? 1 : k < 0.78 ? 2 : 3; }); this.next();
    }
    get stage() { return at(this.round)[0]; }
    get kind() { return kind(this.round); }
    get label() { return label(this.round); }
    aug(p, k) { return p.augs.reduce((a, x) => a + (AUG[x][k] || 0), 0); }
    cap(p) { return p.lv + this.aug(p, 'size') + this.all(p).reduce((a, u) => a + u.items.filter((k) => k === 'star+star').length, 0); }
    rich(p) { return Math.min(p.augs.reduce((a, x) => Math.max(a, AUG[x].bank || 5), 5), Math.floor(p.gold / 10)); }
    live() { return this.p.filter((p) => !p.dead); }
    rand(c) { const L = U.filter((u) => u.cost === c && this.pool[u.id] > 0), s = L.reduce((a, u) => a + this.pool[u.id], 0); let k = this.R() * s; for (const u of L) if ((k -= this.pool[u.id]) < 0) return u.id; return L.length ? L.at(-1).id : null; }
    all(p) { return [...p.board, ...p.bench.filter(Boolean)]; }
    // ----- 상점 -----
    back(p) { for (const id of p.shop) if (id) this.pool[id]++; p.shop = []; }
    fill(p) { this.back(p); const O = ODDS[p.lv]; for (let i = 0; i < 5; i++) { let k = this.R() * 100, c = 0; while (c < 4 && (k -= O[c]) >= 0) c++; let id = this.rand(c + 1); for (let q = c; !id && q > 0; q--) id = this.rand(q); if (id) this.pool[id]--; p.shop.push(id); } }
    make(id) { return { uid: ++this.n, id, star: 1, items: [], c: 0, r: 0 }; }
    gain(p, id) { if (!id || !this.join(p, id)) return false; this.pool[id]--; return true; }
    join(p, id, item) { const at = p.bench.indexOf(null), same = this.all(p).filter((u) => u.id === id && u.star === 1).length; if (at < 0 && same < 2) return false; const u = this.make(id); if (item) u.items.push(item); if (at < 0) p.bench.push(u); else p.bench[at] = u; this.merge(p, id); return true; }
    merge(p, id) {
      for (let s = 1; s < 3; s++) { const L = this.all(p).filter((u) => u.id === id && u.star === s); if (L.length < 3) continue; const on = p.board.find((u) => L.includes(u)), k = on || L[0], rest = L.filter((u) => u !== k).slice(0, 2); k.star++; k.fresh = 1;
        for (const u of rest) { for (const x of u.items) if (!this.fits(k, x)) p.items.push(x); else this.put(k, x); this.drop(p, u); } }
      if (p.bench.length > BENCH) { const x = p.bench.pop(); if (x) { const at = p.bench.indexOf(null); if (at >= 0) p.bench[at] = x; else p.bench.push(x); } }
    }
    drop(p, u) { const i = p.bench.indexOf(u); if (i >= 0) p.bench[i] = null; else p.board.splice(p.board.indexOf(u), 1); }
    buy(p, i) { const id = p.shop[i]; if (!id || p.gold < BY[id].cost) return false; if (!this.join(p, id)) return false; p.gold -= BY[id].cost; p.shop[i] = null; return true; }
    sell(p, u) { if (!this.all(p).includes(u)) return false; p.gold += price(u); p.items.push(...u.items); this.pool[u.id] += 3 ** (u.star - 1); this.drop(p, u); return true; }
    roll(p) { if (p.free > 0) p.free--; else if (p.gold < 2) return false; else p.gold -= 2; this.fill(p); return true; }
    addXp(p, n) { if (p.lv >= MAXLV) return; p.xp += n; while (p.lv < MAXLV && p.xp >= XP[p.lv]) { p.xp -= XP[p.lv]; p.lv++; } if (p.lv >= MAXLV) p.xp = 0; }
    study(p) { if (p.gold < 4 || p.lv >= MAXLV) return false; p.gold -= 4; this.addXp(p, 4 + this.aug(p, 'study')); return true; }
    // ----- 자리 옮기기: to = { c, r } 판 위, { b } 대기석 -----
    move(p, u, to) {
      const from = p.bench.indexOf(u), on = from < 0; if (on && !p.board.includes(u)) return false;
      if (to.b != null) { if (to.b < 0 || to.b >= BENCH) return false; const o = p.bench[to.b]; if (o === u) return true; if (on) { p.board.splice(p.board.indexOf(u), 1); if (o) { o.c = u.c; o.r = u.r; p.board.push(o); } } else p.bench[from] = o; p.bench[to.b] = u; return true; }
      if (to.r < 4 || to.r > 7 || to.c < 0 || to.c >= COLS) return false; const o = p.board.find((x) => x.c === to.c && x.r === to.r); if (o === u) return true;
      if (on) { if (o) { o.c = u.c; o.r = u.r; } } else { if (!o && p.board.length >= this.cap(p)) return false; p.bench[from] = o || null; if (o) p.board.splice(p.board.indexOf(o), 1); p.board.push(u); } u.c = to.c; u.r = to.r; return true;
    }
    // 재료는 그 팡이가 가진 다른 재료와 바로 합쳐져요. 완성 도구까지 3칸
    fits(u, it) { if (u.items.includes('lens+lens')) return false; const j = ITEMS[it].part ? u.items.findIndex((x) => ITEMS[x].part) : -1, made = j >= 0 ? mix(u.items[j], it) : it; if ((made === 'lens+lens') && u.items.length > (j >= 0 ? 1 : 0)) return false; if (ITEMS[made].tag && tagsOf(u).includes(ITEMS[made].tag)) return false; return j >= 0 || u.items.length < SLOTS; }
    put(u, it) { const j = ITEMS[it].part ? u.items.findIndex((x) => ITEMS[x].part) : -1; if (j >= 0) u.items[j] = mix(u.items[j], it); else u.items.push(it); }
    equip(p, k, u) { const it = p.items[k]; if (!it || !this.all(p).includes(u) || !this.fits(u, it)) return false; p.items.splice(k, 1); this.put(u, it); return true; }
    // ----- 라운드 -----
    next() { // 다음 칸: 회전초밥이면 초밥을 차리고, 아니면 돈과 경험치와 새 상점
      this.round++; const L = this.label; this.car = null; for (const p of this.live()) p.pick = p.pick && p.pick.t === 'item' ? p.pick : null; if (this.kind === 'car') return this.serve();
      const base = { '1-2': 2, '1-3': 2, '1-4': 3, '2-1': 4 }[L] || 5, k = AUGR.indexOf(L);
      for (const p of this.live()) { const it = this.rich(p), st = streakPay(p.streak); p.pay = { base, it, st }; p.gold += base + it + st; p.hp = Math.min(100, p.hp + this.aug(p, 'mend')); p.free = this.aug(p, 'roll'); if (this.round > 2) this.addXp(p, 2); if (p.lock) p.lock = false; else this.fill(p); if (k >= 0) this.offer(p, this.tiers[k]); if (p.bot) this.think(p); }
    }
    part() { return this.R() < 0.04 ? 'star' : BASIC[Math.floor(this.R() * BASIC.length)]; }
    some(L, n, no = []) { const O = L.filter((x) => !no.includes(x)), o = []; while (o.length < n && O.length) o.push(O.splice(Math.floor(this.R() * O.length), 1)[0]); return o; }
    offer(p, t) { if (p.pick) this.choose(p, p.pick.l[0]); p.pick = { t: 'aug', tier: t, l: this.some(Object.keys(AUG).filter((k) => AUG[k].t === t && !p.augs.includes(k)), 3), re: [1, 1, 1] }; if (p.bot) this.choose(p, p.pick.l[Math.floor(this.R() * 3)]); }
    again(p, i) { const k = p.pick; if (!k || k.t !== 'aug' || !k.re[i]) return false; const n = this.some(Object.keys(AUG).filter((x) => AUG[x].t === k.tier && !p.augs.includes(x)), 1, k.l)[0]; if (!n) return false; k.re[i] = 0; k.l[i] = n; return true; } // 증강은 칸마다 한 번씩 바꿀 수 있어요
    choose(p, k) {
      if (!p.pick || !p.pick.l.includes(k)) return false; const t = p.pick.t; p.pick = null; if (t === 'item') { p.items.push(k); return true; } const a = AUG[k]; p.augs.push(k); p.gold += a.gold || 0; for (let i = 0; i < (a.part || 0); i++) p.items.push(this.part()); for (let i = 0; i < (a.full || 0); i++) p.items.push(FULL[Math.floor(this.R() * FULL.length)]); if (a.star) p.items.push('star'); if (a.xp) this.addXp(p, a.xp); if (a.roll) p.free += a.roll;
      if (a.unit) { const [c, s] = a.unit, n = 3 ** (s - 1), L = U.filter((u) => u.cost === c && this.pool[u.id] >= n); const u = L[Math.floor(this.R() * L.length)]; if (u) for (let i = 0; i < n; i++) if (this.pool[u.id] > 0 && !this.gain(p, u.id)) p.gold += c; } return true;
    }
    // ----- 회전초밥(공동 선택): 도구를 든 팡이 9명이 돌아요. 체력이 낮은 사람부터 두 명씩 나가요 -----
    serve() {
      const s = this.stage, W = s === 1 ? [1, 0, 0, 0, 0] : s === 2 ? [0.35, 0.4, 0.25, 0, 0] : s === 3 ? [0.1, 0.35, 0.4, 0.15, 0] : s === 4 ? [0, 0.2, 0.4, 0.35, 0.05] : [0, 0, 0.3, 0.45, 0.25], used = [], l = []; const I = s > 4 ? this.some(FULL, 9) : [...BASIC, 'star'].sort(() => this.R() - 0.5);
      for (let i = 0; i < 9; i++) { let k = this.R(), c = 0; while (c < 4 && (k -= W[c]) >= 0) c++; const L = U.filter((u) => u.cost === c + 1 && this.pool[u.id] > 0), N = L.filter((u) => !used.includes(u.id)), u = (N.length ? N : L.length ? L : U.filter((x) => this.pool[x.id] > 0))[Math.floor(this.R() * (N.length || L.length || 1))]; used.push(u.id); this.pool[u.id]--; l.push({ id: u.id, item: I[i % I.length], by: -1 }); }
      const O = [...this.live()].sort((a, b) => a.hp - b.hp || a.skill - b.skill), wave = {}; O.forEach((p, i) => { wave[p.i] = s === 1 ? 0 : Math.floor(i / 2); }); this.car = { l, wave, waves: Math.max(...Object.values(wave)) + 1 };
    }
    grab(p, i) { const C = this.car; if (!C || !C.l[i] || C.l[i].by >= 0 || p.dead || C.l.some((x) => x.by === p.i)) return false; C.l[i].by = p.i; return true; }
    fancy(p) { const C = this.car, own = (id) => this.all(p).filter((u) => u.id === id).length; let b = -1, bv = -1; C.l.forEach((x, i) => { if (x.by >= 0) return; const v = own(x.id) * 2 + BY[x.id].cost * 0.6 + this.R() * 1.5; if (v > bv) { bv = v; b = i; } }); return b; } // 로봇이 고르는 것
    clear() { // 초밥 끝: 못 고른 사람은 남은 것 중 아무거나
      const C = this.car; if (!C) return; for (const p of this.live()) if (!C.l.some((x) => x.by === p.i)) { const L = C.l.map((x, i) => i).filter((i) => C.l[i].by < 0); if (L.length) this.grab(p, L[Math.floor(this.R() * L.length)]); }
      for (const x of C.l) { const p = this.p[x.by]; if (!p || p.dead) { this.pool[x.id]++; continue; } if (!this.join(p, x.id, x.item)) { this.pool[x.id]++; p.items.push(x.item); p.gold += BY[x.id].cost; } } this.car = null; this.next();
    }
    creep() { return this.kind === 'pve'; }
    // 준비 끝: 남은 자리가 있으면 대기석에서 채우고, 상대를 정하고, 모든 전투를 끝까지 계산해요
    start() {
      for (const p of this.live()) if (p.pick && p.pick.t === 'aug') this.choose(p, p.pick.l[0]); // 안 고르면 첫 번째 것
      for (const p of this.live()) this.fillBoard(p); const L = this.live(), add = (a, b, mob, ghost) => { const seed = Math.floor(this.R() * 2 ** 31), snap = (B) => B.map((u) => ({ uid: u.uid, id: u.id, star: u.star, items: [...u.items], c: u.c, r: u.r, w: u.w })), A = snap(a.board), B = snap(mob || b.board), G = [[...a.augs], b ? [...b.augs] : []], f = new Fight(A, B, seed, G); f.run(); this.fights.push({ a, b, ghost, seed, A, B, G, t: f.t, over: f.over, f }); }; this.fights = [];
      if (this.creep()) { const M = (MOB[this.label] || MOB['6-7']).map(([id, star, c, r]) => ({ id, star, c, r, items: [], w: this.stage === 1 ? 0.5 : this.stage > 6 ? 1.2 : 0.85 })); for (const p of L) add(p, null, M); }
      else { // 최근에 만난 세 명은 되도록 피해요
        const far = (p, q) => { const i = p.met.lastIndexOf(q.i); return i < 0 ? 0 : Math.max(0, 4 - (p.met.length - i)); }; let Q = null, bv = 1e9; for (let t = 0; t < 40 && bv > 0; t++) { const X = [...L].sort(() => this.R() - 0.5); let v = 0; for (let i = 0; i + 1 < X.length; i += 2) v += far(X[i], X[i + 1]) ** 2; if (v < bv) { bv = v; Q = X; } }
        for (let i = 0; i < Q.length; i += 2) { const a = Q[i], g = !Q[i + 1], O = L.filter((x) => x !== a), b = Q[i + 1] || O[Math.floor(this.R() * O.length)]; a.met.push(b.i); if (!g) b.met.push(a.i); add(a, b, null, g); } }
      return this.fights;
    }
    fillBoard(p) { const L = p.bench.filter(Boolean).sort((a, b) => price(b) - price(a)); while (p.board.length < this.cap(p) && L.length) { const u = L.shift(), front = ROLE[BY[u.id].role].range === 1; let at = null; for (const r of front ? [4, 5, 6, 7] : [7, 6, 5, 4]) { for (const c of [3, 2, 4, 1, 5, 0, 6]) if (!p.board.some((x) => x.c === c && x.r === r)) { at = { c, r }; break; } if (at) break; } if (!at || !this.move(p, u, at)) break; } }
    // 전투 결과대로 체력을 깎고 다음 라운드로 가요
    fightOf(p) { return this.fights.find((x) => x.a === p) || this.fights.find((x) => x.b === p && !x.ghost) || null; }
    finish() { // 깎이는 체력 = 스테이지 피해 + 살아남은 상대 팡이 수. 비기면 둘 다 깎여요
      const st = this.stage, H = HURT[Math.min(st, HURT.length - 1)], res = [];
      for (const x of this.fights) { const o = x.over, done = (p, w, n) => { p.lost = 0; p.log[this.label] = w ? 1 : -1; if (w) { if (x.b) { p.gold++; p.streak = p.streak > 0 ? p.streak + 1 : 1; } } else { if (x.b) p.streak = p.streak < 0 ? p.streak - 1 : -1; p.hp -= H + n; p.lost = H + n; } }; done(x.a, o.win === 0, o.left[1]); if (x.b && !x.ghost) done(x.b, o.win === 1, o.left[0]); if (!x.b) this.drops(x.a, o.win === 0); res.push({ a: x.a.i, b: x.b ? x.b.i : -1, win: o.win }); }
      const D = this.p.filter((p) => !p.dead && p.hp <= 0).sort((a, b) => a.hp - b.hp); let left = this.live().length; for (const p of D) { p.dead = left--; p.hp = 0; for (const u of this.all(p)) this.pool[u.id] += 3 ** (u.star - 1); this.back(p); this.out.push(p.i); } if (left === 1) this.live()[0].dead = 1; else if (left < 1) D.at(-1).dead = 1;
      this.over = this.p.some((p) => p.dead === 1); if (!this.over) this.next(); return res;
    }
    drops(p, won) { const L = LOOT[this.label] || LOOT['6-7']; p.loot = []; for (const x of won ? L : L.slice(0, 1)) { if (x === 'p') { const k = this.part(); p.items.push(k); p.loot.push(k); } else if (x === 'f') { if (p.bot) p.items.push(FULL[Math.floor(this.R() * FULL.length)]); else { if (p.pick) this.choose(p, p.pick.l[0]); p.pick = { t: 'item', l: this.some(FULL, 3) }; } } else { p.gold += x; p.loot.push(x); } } }
    // ----- 로봇의 생각 -----
    power(p, L) { return L.reduce((a, u) => a + BY[u.id].cost ** 0.7 * STARM[u.star] * (1 + u.items.length * 0.15), 0) * (1 + traitsOf(L).reduce((a, t) => a + t.lv * 0.11, 0)); }
    best(p, n) { const L = this.all(p), T0 = []; while (T0.length < n && T0.length < L.length) { let b = null, bv = -1; for (const u of L) { if (T0.includes(u)) continue; const v = this.power(p, [...T0, u]) - (T0.some((x) => x.id === u.id) ? 0.6 : 0); if (v > bv) { bv = v; b = u; } } T0.push(b); } return T0; }
    arrange(p) { // 가장 센 조합을 골라 앞뒤로 세워요 ("자동 배치" 단추도 이걸 써요)
      const best = this.best(p, this.cap(p)), rest = this.all(p).filter((u) => !best.includes(u)); if (rest.length > BENCH) return; p.bench = [...rest, ...Array(BENCH)].slice(0, BENCH).map((x) => x || null); p.board = []; const F = [3, 2, 4, 1, 5, 0, 6], cnt = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const u of best.sort((a, b) => price(b) - price(a))) { const R = BY[u.id].role; let r = { tank: 4, brute: 4, sneak: 5, gun: 7, snipe: 7, toss: 6, help: 6 }[R]; while (cnt[r] >= 7) r = r === 4 ? 5 : r - 1; u.r = r; u.c = R === 'gun' || R === 'snipe' ? [0, 6, 1, 5, 2, 4, 3][cnt[r]] : F[cnt[r]]; cnt[r]++; p.board.push(u); }
    }
    think(p) {
      const hard = this.hard, own = () => this.all(p), cnt = (id) => own().filter((u) => u.id === id).reduce((a, u) => a + 3 ** (u.star - 1), 0), tr = () => { const o = {}; for (const u of this.best(p, this.cap(p))) for (const t of BY[u.id].traits) o[t] = (o[t] || 0) + 1; return o; };
      const want = (id) => { const c = cnt(id), d = BY[id]; if (c >= 9) return 0; const o = tr(); return (c ? 2 + (c % 3) * 1.5 : 0) + d.traits.reduce((a, t) => a + Math.min(3, o[t] || 0) * 0.55, 0) + (d.cost - p.lv / 2.4) * 0.35 + (own().length < p.lv + 2 ? 2 : 0); };
      const shop = () => { for (let i = 0; i < 5; i++) { const id = p.shop[i]; if (!id) continue; if (want(id) > (hard ? 2.1 : 2.9) && p.gold >= BY[id].cost) { if (!this.buy(p, i)) { const w = p.bench.filter(Boolean).sort((a, b) => want(a.id) + a.star * 3 - want(b.id) - b.star * 3)[0]; if (w && want(w.id) + w.star * 3 - 3 < want(id)) { this.sell(p, w); this.buy(p, i); } } } } };
      shop(); const r = this.round, goal = r < 5 ? 3 : r < 8 ? 4 : r < 13 ? 5 : r < 19 ? 6 : r < 24 ? 7 : r < 31 ? 8 : 9, need = p.hp < 40 || r > 24 ? 6 : hard ? (r < 12 ? 20 : 34) : 14; while (p.lv < goal && p.gold >= 4 + (p.lv < goal - 1 ? 0 : need / 2)) this.study(p);
      for (let n = 0; n < 14 && p.gold >= Math.max(6, need + 2); n++) { this.roll(p); shop(); } this.arrange(p);
      for (const u of p.bench.filter(Boolean)) if (r > 8 && cnt(u.id) === 1 && want(u.id) < 2 && p.bench.filter(Boolean).length > 5) this.sell(p, u);
      // 도구: 막는 재료는 앞줄에, 나머지는 가장 센 뒷줄에
      const G = [...p.board].sort((a, b) => price(b) - price(a)), tough = (k) => ['book', 'coat', 'lunch'].some((x) => k.split('+').every((y) => y === x || ['book', 'coat', 'lunch', 'clock'].includes(y)) && k.includes(x)); for (let i = p.items.length - 1; i >= 0; i--) { const k = p.items[i], T1 = G.filter((u) => this.fits(u, k)), f = tough(k), M = T1.filter((u) => (ROLE[BY[u.id].role].ar > 30) === f), u = M.find((x) => ITEMS[k].part && x.items.some((y) => ITEMS[y].part)) || M[0] || (r > 12 && T1[0]); if (u) this.equip(p, i, u); }
    }
  }
  return { COLS, ROWS, BENCH, DT, OVER, HIT, U, BY, ROLE, T, ITEMS, PK, BASIC, FULL, SLOTS, mix, AUG, AUGR, ODDS, XP, MAXLV, COPIES, HURT, LOOT, at, kind, label, streakPay, tagsOf, STARM, STARA, COSTM, Fight, Game, traitsOf, lvOf, dist, near, xy, price, rng };
});
