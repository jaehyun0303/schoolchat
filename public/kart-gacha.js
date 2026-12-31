'use strict';
/* 🔑 디톡 레이서 카트 뽑기 — 대장 카트 센터, 일반 뽑기, 건전지·키, 일일·주간 미션.
   서버(kartshop.js)와 화면(kart-center.js)이 같은 표를 써요. 돈으로는 살 수 없고, 달려서 모은 건전지로 키를 만들어요. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./kartmap.js')); else root.KartGacha = make(root.KartMap); })(typeof self !== 'undefined' ? self : this, function (K) {
  // ----- 대장 카트 시즌 -----
  // 기간이 끝나면 이 센터에서는 더 뽑을 수 없어요
  const SEASON = { id: 'dragon', kart: 'dragon', name: '적룡 센터', start: Date.parse('2027-01-01T00:00:00+09:00'), end: Date.parse('2027-02-01T00:00:00+09:00'), label: '01.01-01.31' };
  const open = (t) => (t == null ? Date.now() : t) < SEASON.end;
  // 상품 한 칸: t 종류(kart·deco·bat·kn 일반 키·kb 대장 키·coin·gem), id/n, w 확률(만 분의 몇)
  const BOSS = [ // 고리에 왼쪽 가운데부터 시계 방향으로 놓여요
    { t: 'deco', id: 'dragonet', w: 120 }, { t: 'deco', id: 's_dragon', w: 400 }, { t: 'bat', n: 50, w: 1000 }, { t: 'kn', n: 1, w: 900 },
    { t: 'coin', n: 300, w: 1900 }, { t: 'kart', id: 'meteor', w: 120 }, { t: 'kart', id: 'tiger', w: 120 }, { t: 'gem', n: 10, w: 200 },
    { t: 'kb', n: 3, w: 100 }, { t: 'kart', id: 'dragon', w: 80 }, { t: 'deco', id: 'f_dragon', w: 200 }, { t: 'deco', id: 'w_dragon', w: 250 },
    { t: 'deco', id: 'p_dragon', w: 200 }, { t: 'kart', id: 'thief', w: 120 }, { t: 'kn', n: 3, w: 300 },
    { t: 'bat', n: 150, w: 240 }, { t: 'coin', n: 1000, w: 500 }, { t: 'kb', n: 1, w: 500 }, { t: 'bat', n: 20, w: 2600 }, { t: 'deco', id: 'orb', w: 150 }
  ];
  // 누적으로 뽑으면 꼭 주는 상품
  const MILE = [{ at: 30, t: 'kb', n: 3 }, { at: 60, t: 'kart', id: 'meteor' }, { at: 100, t: 'kart', id: 'dragon' }];
  // ----- 일반 뽑기 -----
  const NORMAL = [
    { t: 'kart', r: 'L', w: 80 }, { t: 'kart', r: 'E', w: 320 }, { t: 'kart', r: 'R', w: 900 }, { t: 'deco', r: 'D', w: 1500 },
    { t: 'kb', n: 1, w: 150 }, { t: 'kn', n: 2, w: 450 }, { t: 'bat', n: 15, w: 2100 }, { t: 'bat', n: 40, w: 900 }, { t: 'coin', n: 150, w: 2300 }, { t: 'coin', n: 500, w: 1200 }, { t: 'gem', n: 5, w: 100 }
  ];
  const PITY = { E: 30, L: 100 }; // 30번 안에 영웅 카트, 100번 안에 전설 카트가 꼭 나와요
  const pool = (r) => K.KARTS.filter((k) => k.g === 'n' && k.rar === r), decoPool = () => K.DECOS.filter((d) => d.price && d.price.coin);
  const RAR = { R: { n: '희귀', c: '#4aa8ff' }, E: { n: '영웅', c: '#b56bff' }, L: { n: '전설', c: '#ffb52e' }, B: { n: '대장', c: '#ff4a3a' } };
  const DUP = { R: 40, E: 100, L: 250, B: 400, D: 25 }; // 이미 있는 게 나오면 건전지로 바꿔 줘요
  const pick = (list, rnd) => { let s = 0; for (const x of list) s += x.w; let v = (rnd || Math.random)() * s; for (let i = 0; i < list.length; i++) { v -= list[i].w; if (v < 0) return i; } return list.length - 1; };
  // ----- 키 합성 -----
  const CRAFT = { kn: { bat: 40 }, kb: { kn: 2, bat: 20 } }; // 일반 키: 건전지 40, 대장 키: 일반 키 2 + 건전지 20
  // 모자란 일반 키까지 한꺼번에 만들 때 드는 건전지
  function cost(kind, n, have) { if (kind === 'kn') return { bat: 40 * n, kn: 0 }; const use = Math.min(have.kn || 0, 2 * n); return { bat: 20 * n + (2 * n - use) * 40, kn: use }; }
  const maxCraft = (kind, h) => { let n = 0; while (n < 99 && cost(kind, n + 1, h).bat <= h.bat) n++; return n; };
  // ----- 건전지 얻는 곳 -----
  const RACE = (n, rank, fin, ranked, friends) => (!fin ? 3 : n === 1 ? 4 : 8 + Math.round(12 * (n - rank) / (n - 1)) + (ranked ? 4 : 0) + (friends ? 5 : 0));
  const FIRST = 30, LEVEL = 30, TIER = 100;
  const ATTEND = [30, 30, 40, 40, 50, 50, 100];
  const EX = { coin: 500, bat: 40, day: 3 }; // 코인 → 건전지 바꾸기
  const DAILY = [
    { id: 'fin', n: 3, bat: 30, name: '레이스 3판 완주' }, { id: 'item', n: 1, bat: 20, name: '아이템전 1판 완주' }, { id: 'speed', n: 1, bat: 20, name: '스피드전 1판 완주' },
    { id: 'top', n: 2, bat: 30, name: '3등 안에 2번 들기' }, { id: 'win', n: 1, bat: 30, name: '1등 1번 하기' }, { id: 'rank', n: 1, bat: 30, name: '랭크전 1판 완주' }];
  const ALL = 40; // 일일 미션을 다 하면
  const WEEKLY = [{ id: 'fin', n: 20, bat: 150, name: '레이스 20판 완주' }, { id: 'win', n: 5, bat: 150, name: '1등 5번 하기' }, { id: 'cls', n: 3, bat: 80, name: '스피드·아이템·하이브리드 카트로 한 판씩' }];
  const WHERE = [['🏁', '레이스 완주', '한 판에 8~29개 (등수가 높을수록 많이, 친구와 달리면 +5)'], ['🌅', '오늘의 첫 레이스', '+30'], ['📅', '출석', '하루 30~100'], ['✅', '일일 미션 6개', '모두 하면 200'], ['🗓️', '주간 미션 3개', '모두 하면 380'], ['⬆️', '레이서 레벨 업', '+30'], ['🏆', '새 랭크 첫 달성', '+100'], ['🪙', '코인과 바꾸기', '500코인 → 40개, 하루 3번'], ['♻️', '이미 있는 카트·꾸미기가 나오면', '25~400']];
  // 화면에 쓸 이름
  function nameOf(x) { if (x.t === 'kart') return x.id ? K.kartOf(x.id).name : RAR[x.r].n + ' 카트'; if (x.t === 'deco') { const d = x.id && K.shopItem(x.id); return d ? d.name : '카트 꾸미기'; } return { bat: '건전지', kn: '일반 키', kb: '대장 키', coin: '코인', gem: '젬' }[x.t]; }
  const rarOf = (x) => (x.t === 'kart' ? (x.id ? K.kartOf(x.id).rar || 'R' : x.r) : x.t === 'deco' ? (/dragon|orb/.test(x.id || '') ? 'E' : 'R') : x.t === 'kb' ? 'R' : '');
  const pct = (list, i) => (list[i].w / list.reduce((s, x) => s + x.w, 0) * 100).toFixed(1) + '%';
  return { SEASON, open, BOSS, MILE, NORMAL, PITY, pool, decoPool, RAR, DUP, pick, CRAFT, cost, maxCraft, RACE, FIRST, LEVEL, TIER, ATTEND, EX, DAILY, ALL, WEEKLY, WHERE, nameOf, rarOf, pct };
});
