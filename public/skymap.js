'use strict';
/* ☁️ 디톡 하늘섬 — 서버와 화면이 같이 쓰는 규칙: 블록, 아이템, 만들기, 섬 생성.
   같은 seed면 어디서나 똑같은 세계가 나와요. 바뀐 블록만 따로 저장해요. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SkyMap = make(); })(this, () => {
  // 칸 번호: 세계는 4096×4096, 높이 96이에요. 처음 버전(160×160×64)에서 저장한 번호는 up()으로 바꿔요
  const W = 4096, HT = 96;
  const idx = (x, y, z) => x + z * 4096 + y * 16777216;
  const inside = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W && z < W && y < HT;
  const W0 = 160, H0 = 64, SIZE0 = W0 * W0 * H0, idx0 = (x, y, z) => x + z * W0 + y * W0 * W0, in0 = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < W0 && z < W0 && y < H0;
  const up = (i) => idx(i % W0, Math.floor(i / W0 / W0), Math.floor(i / W0) % W0);

  // ----- 블록 -----
  // hard: 맨손으로 캐는 시간(초) · tool: 0 곡괭이 1 도끼 2 삽 · tier: 이 등급 이상 곡괭이여야 얻어요 · shape: cube/cross/water/lamp/low
  const B = {};
  const def = (id, name, o) => { B[id] = { id, name, solid: true, opaque: true, hard: 1, tool: -1, tier: -1, light: 0, shape: 'cube', drop: id, place: true, ...o }; };
  const soft = { solid: false, opaque: false, shape: 'cross', hard: 0.1 };
  def(1, '구름풀', { hard: 0.8, tool: 2, drop: 2 });
  def(2, '포슬흙', { hard: 0.7, tool: 2 });
  def(3, '달돌', { hard: 2.4, tool: 0, tier: 0 });
  def(4, '이슬물', { solid: false, opaque: false, shape: 'water', hard: 0, drop: 0, place: false });
  def(5, '산호나무', { hard: 2, tool: 1 });
  def(6, '산호잎', { opaque: false, hard: 0.35, drop: 0 });
  def(7, '산호판자', { hard: 1.6, tool: 1 });
  def(8, '별모래', { hard: 0.7, tool: 2 });
  def(9, '맑은유리', { opaque: false, hard: 0.5 });
  def(10, '불씨 광석', { hard: 3, tool: 0, tier: 0, drop: 101, light: 5, place: false });
  def(11, '초록쇠 광석', { hard: 3.6, tool: 0, tier: 1, drop: 102, place: false });
  def(12, '별조각 광석', { hard: 5, tool: 0, tier: 2, drop: 104, light: 7, place: false });
  def(13, '공방 탁자', { hard: 1.6, tool: 1, use: 'craft' });
  def(14, '가마', { hard: 2.6, tool: 0, light: 8, use: 'craft' });
  def(15, '보관함', { hard: 1.6, tool: 1, use: 'chest' });
  def(16, '등불', { solid: false, opaque: false, shape: 'lamp', hard: 0.1, light: 14 });
  def(17, '포근 이불', { opaque: false, shape: 'low', hard: 0.5, use: 'bed' });
  def(18, '별등대', { opaque: false, hard: 4, tool: 0, light: 15 });
  def(19, '바람꽃 돌', { hard: 1.5, tool: 0, light: 6 });
  def(20, '구름 블록', { hard: 0.4 });
  def(21, '달돌 벽돌', { hard: 2.4, tool: 0, tier: 0 });
  ['딸기', '귤', '레몬', '새싹', '바다', '포도'].forEach((n, i) => def(22 + i, n + '색 벽', { hard: 1.6, tool: 0 }));
  def(28, '방울밀 싹', { ...soft, drop: 105, place: false, crop: 29 });
  def(29, '자라는 방울밀', { ...soft, drop: 105, place: false, crop: 30 });
  def(30, '다 자란 방울밀', { ...soft, drop: 106, place: false });
  def(31, '바람개비꽃', { ...soft });
  def(32, '빛버섯', { ...soft, light: 8 });
  def(33, '서리풀', { hard: 0.8, tool: 2, drop: 2 });
  def(34, '서리잎', { opaque: false, hard: 0.35, drop: 0 });
  def(35, '유적돌', { hard: 3, tool: 0, tier: 0 });
  def(36, '산호문', { opaque: false, hard: 1.2, tool: 1, use: 'door' });
  def(37, '열린 산호문', { solid: false, opaque: false, shape: 'open', hard: 1.2, tool: 1, drop: 36, place: false, use: 'door' });
  def(38, '산호 묘목', { ...soft, crop: 5 });
  // 다른 세계의 블록
  def(39, '울림석', { hard: 2, tool: 0, tier: 0 });
  def(40, '노래수정', { opaque: false, hard: 0.8, tool: 0, light: 12 });
  def(41, '울림수정 광석', { hard: 5, tool: 0, tier: 2, drop: 112, light: 8, place: false });
  def(42, '이끼빛', { hard: 0.8, tool: 2, light: 3 });
  def(43, '별돌', { hard: 4, tool: 0, tier: 1 });
  def(44, '꺼진 별등', { hard: Infinity, place: false, use: 'lamp' });
  def(45, '켜진 별등', { hard: Infinity, place: false, light: 15 });
  def(46, '울림종', { opaque: false, hard: 2, tool: 0, light: 9, use: 'bell' });
  def(47, '별종', { opaque: false, hard: 2, tool: 0, light: 13, use: 'bell' });
  def(48, '향기솥', { opaque: false, hard: 2.4, tool: 0, light: 6, use: 'craft' });
  def(49, '별무늬 탁자', { hard: 2.4, tool: 0, light: 9, use: 'rune' });
  // 반디 회로 (skycircuit.js)
  const wire = { solid: false, opaque: false, hard: 0.15 };
  def(50, '반디줄', { ...wire, shape: 'flat' }); def(51, '켜진 반디줄', { ...wire, shape: 'flat', drop: 50, place: false });
  def(52, '반디 스위치', { ...wire, shape: 'stub', use: 'flip' }); def(53, '켜진 반디 스위치', { ...wire, shape: 'stub', drop: 52, place: false, use: 'flip' });
  def(54, '반디 단추', { ...wire, shape: 'stub', use: 'flip' }); def(55, '눌린 반디 단추', { ...wire, shape: 'stub', drop: 54, place: false });
  def(56, '반디 발판', { ...wire, shape: 'flat' }); def(57, '눌린 반디 발판', { ...wire, shape: 'flat', drop: 56, place: false });
  def(58, '반디등', { hard: 0.6 }); def(59, '켜진 반디등', { hard: 0.6, light: 15, drop: 58, place: false });
  def(60, '꺼진 거꾸로 등불', { ...wire, shape: 'lamp', drop: 61, place: false }); def(61, '거꾸로 등불', { ...wire, shape: 'lamp' });
  def(62, '느림 등불', { ...wire, shape: 'lamp' }); def(63, '켜진 느림 등불', { ...wire, shape: 'lamp', drop: 62, place: false });
  def(64, '사라짐 블록', { hard: 1 }); def(65, '사라진 사라짐 블록', { solid: false, opaque: false, hard: 1, drop: 64, place: false });
  def(66, '소리 블록', { hard: 1, tool: 1, use: 'tone' }); def(67, '명령 블록', { hard: 3, use: 'cmd' });
  for (let d = 0; d < 5; d++) { def(68 + d, '밀대', { hard: 1.5, tool: 0, drop: 68, place: !d }); def(73 + d, '뻗은 밀대', { hard: 1.5, tool: 0, drop: 68, place: false }); }
  def(78, '밀대 팔', { opaque: false, hard: Infinity, place: false, shape: 'arm' });
  // 야생의 블록
  def(79, '바닥돌', { hard: Infinity, place: false });
  def(80, '노을사암', { hard: 1.8, tool: 0, tier: 0 });
  def(81, '녹은빛', { solid: false, opaque: false, shape: 'water', hard: 0, drop: 0, light: 15, place: false });
  def(82, '가시기둥', { opaque: false, hard: 0.6, shape: 'post' });
  def(83, '참나무', { hard: 2, tool: 1 });
  def(84, '참나무잎', { opaque: false, hard: 0.35, drop: 0 });
  def(85, '솔잎', { opaque: false, hard: 0.35, drop: 0 });
  def(86, '얼음', { opaque: false, hard: 0.5 });
  def(87, '들풀', { ...soft, drop: 0, place: false });
  def(88, '깊은돌', { hard: 3.2, tool: 0, tier: 0 });
  def(89, '들꽃', { ...soft });
  def(90, '신전돌', { hard: 4, tool: 0, tier: 1 });
  def(91, '빈 별문 틀', { hard: Infinity, place: false, use: 'gate' });
  def(92, '별눈 박힌 별문 틀', { hard: Infinity, place: false, light: 9 });
  def(93, '별문', { solid: false, opaque: false, shape: 'flat', hard: Infinity, place: false, light: 14 });
  def(94, '밤유리', { hard: 9, tool: 0, tier: 3 });
  def(95, '그늘 둥지', { opaque: false, hard: 3, tool: 0, drop: 101, light: 4, place: false });
  def(96, '밀짚', { hard: 0.6 });
  def(97, '흙길', { hard: 0.7, tool: 2, drop: 2 });
  def(98, '용알', { opaque: false, hard: 1, light: 9, shape: 'egg' });
  def(99, '참나무 묘목', { ...soft, crop: 83 });
  def(160, '사다리', { solid: false, opaque: false, hard: 0.4, tool: 1, shape: 'ladder' });
  def(161, '펑펑 상자', { hard: 0.3, use: 'bomb' });
  def(162, '책장', { hard: 1.4, tool: 1 });
  def(163, '호박', { hard: 0.9, tool: 1 }); def(164, '호박등', { hard: 0.9, tool: 1, light: 15 });
  def(165, '히드라 제단', { hard: 3, tool: 0, light: 10, use: 'hydra' });
  def(166, '초록쇠 블록', { hard: 4, tool: 0, tier: 1 }); def(167, '별조각 블록', { hard: 5, tool: 0, tier: 2, light: 6 });

  def(168, '불꽃돌', { hard: 1, tool: 0, tier: 0 }); def(169, '불꽃벽돌', { hard: 2.6, tool: 0, tier: 0 });
  // 자유 모드에서 고를 수 있는 블록: 다른 블록의 '켜진 모습' 같은 것만 빼고 모두
  const pickable = (b) => !!B[b] && !(b === 78 || (b > 68 && b < 78)) && (B[b].place || B[b].drop === undefined || B[b].drop === 0 || B[b].drop === b || B[b].drop >= 100 || [2].includes(B[b].drop));
  // ----- 아이템 (100번부터) -----
  const I = {};
  const item = (id, name, o) => { I[id] = { id, name, max: 64, ...o }; };
  for (const k in B) item(+k, B[k].name, { block: +k });
  item(100, '나뭇가지', { emo: '🥢' });
  item(101, '불씨', { emo: '🔥' });
  item(102, '초록쇠 덩이', { gem: '#4fae86' });
  item(103, '초록쇠', { gem: '#7fe3b4' });
  item(104, '별조각', { emo: '⭐' });
  item(105, '방울밀 씨', { emo: '🌱', plant: 28 });
  item(106, '방울밀', { emo: '🌾' });
  item(107, '방울빵', { emo: '🍞', food: 7 });
  item(108, '산호열매', { emo: '🍒', food: 3 });
  item(109, '솜털', { emo: '🧶' });
  item(110, '그늘가루', { emo: '🌑' });
  item(111, '빛버섯 수프', { emo: '🍲', food: 11 });
  item(112, '울림수정', { gem: '#8fd6ff' });
  item(113, '밤고래의 노래', { emo: '🎼' });
  const TIERS = ['나무', '달돌', '초록쇠', '별', '울림'], KINDS = ['곡괭이', '도끼', '삽', '검'], DUR = [60, 140, 320, 900, 2000], TCOL = ['#e59a82', '#a9a2d6', '#6fdcae', '#ffd766', '#8fd6ff'];
  for (let t = 0; t < 5; t++) for (let k = 0; k < 4; k++) item(120 + t * 4 + k, `${TIERS[t]} ${KINDS[k]}`, { max: 1, kind: k, tier: t, dur: DUR[t], col: TCOL[t] });
  item(114, '구름송사리', { emo: '🐟', food: 2 });
  item(115, '송사리 구이', { emo: '🍢', food: 9 });
  item(143, '별새총', { max: 1, emo: '🎯', dur: 220 });
  item(144, '낚싯대', { max: 1, emo: '🎣', dur: 90 });
  // 향: 향기솥에서 끓여요. fx = [효과, 몇 초]
  [['날쌘 향', 'speed', 150, '#ffb84d'], ['새살 향', 'heal', 25, '#ff8fa8'], ['깃털 향', 'feather', 180, '#d9e6ff'], ['밤눈 향', 'night', 240, '#8fe6e0'], ['단단 향', 'tough', 150, '#b79bff'], ['폴짝 향', 'jump', 150, '#9be37d']].forEach(([n, k, s, c], i) => item(150 + i, n, { max: 16, fx: [k, s], vial: c }));
  // 별무늬: 도구·검·갑옷에 하나씩 새겨요. 저장은 종류×10 + 단계(1~3)
  const RUNES = { 1: ['재빠름', '더 빨리 캐요'], 2: ['행운', '광석에서 더 많이 나와요'], 3: ['튼튼함', '천천히 닳아요'], 4: ['날카로움', '공격이 세져요'], 5: ['수호', '피해를 더 막아요'] };
  const runesFor = (id) => { const t = I[id]; return !t ? [] : t.armor ? [5] : t.kind === 3 ? [4, 3] : t.kind === 0 ? [1, 2, 3] : t.kind != null ? [1, 3] : t.dur ? [3] : []; };
  const runeLv = (u, k) => (Math.floor((u || 0) / 10) === k ? u % 10 : 0);
  const runeCost = (lv) => (lv === 3 ? [[112, 3], [104, 2]] : [[104, lv], [101, lv * 2]]);
  // 야생의 물건
  item(116, '말랑살', { emo: '🥩', food: 2 }); item(117, '노릇구이', { emo: '🍖', food: 11 });
  item(118, '별눈', { emo: '🧿' }); item(119, '화살', { emo: '➶' });
  item(145, '참나무 활', { max: 1, emo: '🏹', dur: 380 }); item(146, '사과', { emo: '🍎', food: 4 });
  item(147, '용날개', { max: 1, emo: '🐲' }); item(148, '용비늘 갑옷', { max: 1, emo: '🛡️', armor: 0.72 }); item(170, '빈 양동이', { max: 16, emo: '🪣' }); item(171, '물 양동이', { max: 1, emo: '💧' }); item(172, '녹은빛 양동이', { max: 1, emo: '🌋' });
  item(173, '조각배', { max: 1, emo: '🛶' }); item(174, '깜빡구슬', { max: 16, emo: '🔮' }); item(175, '히드라의 심장', { max: 1, emo: '💚' }); item(176, '방패', { max: 1, emo: '🛡️' }); item(177, '실', { emo: '🧵' }); item(178, '말캉볼', { emo: '🟢' });
  item(149, '뼛조각', { emo: '🦴' }); item(156, '용비늘', { emo: '🐉' });
  item(140, '바람날개', { max: 1, emo: '🪁' });
  item(141, '초록쇠 갑옷', { max: 1, emo: '🦺', armor: 0.35 });
  item(142, '별 갑옷', { max: 1, emo: '👘', armor: 0.6 });

  // ----- 만들기: at 0 = 손, 13 = 공방 탁자, 14 = 가마 근처 -----
  const R = [];
  const rec = (out, n, need, at = 0) => R.push({ out, n, need, at });
  rec(7, 4, [[5, 1]]); rec(100, 4, [[7, 2]]); rec(13, 1, [[7, 4]]);
  rec(16, 4, [[101, 1], [100, 1]]);
  const mats = [7, 3, 103, 104, 112];
  mats.forEach((m, t) => [3, 3, 1, 2].forEach((n, k) => rec(120 + t * 4 + k, 1, [[m, n], [100, k === 3 ? 1 : 2]], 13)));
  rec(14, 1, [[3, 8]], 13); rec(15, 1, [[7, 8]], 13); rec(17, 1, [[7, 3], [109, 3]], 13); rec(36, 2, [[7, 4]], 13);
  rec(107, 1, [[106, 3]]);
  rec(103, 2, [[102, 2], [101, 1]], 14); rec(9, 4, [[8, 4], [101, 1]], 14); rec(111, 1, [[32, 2], [108, 1]], 14);
  rec(110, 1, [[101, 2], [32, 2]], 14);
  rec(21, 4, [[3, 4]]); rec(20, 4, [[109, 2]]);
  for (let i = 0; i < 6; i++) rec(22 + i, 4, [[21, 4], [31, 1]]);
  rec(140, 1, [[109, 4], [100, 4], [103, 2]], 13);
  rec(19, 1, [[110, 2], [103, 2], [31, 1]], 13);
  rec(141, 1, [[103, 8]], 13); rec(142, 1, [[104, 8]], 13);
  rec(18, 1, [[104, 6], [9, 4], [35, 4], [110, 4]], 13);

  rec(46, 1, [[103, 6], [104, 2]], 13); rec(47, 1, [[112, 4], [104, 4], [110, 1]], 13);

  rec(48, 1, [[103, 4], [3, 4]], 13); rec(49, 1, [[104, 3], [21, 4], [7, 4]], 13);
  rec(143, 1, [[100, 3], [109, 2], [103, 1]], 13); rec(144, 1, [[100, 3], [109, 2]], 13); rec(115, 1, [[114, 1]], 14);
  [[[108, 2], [31, 1]], [[108, 3], [104, 1]], [[109, 2]], [[32, 2]], [[103, 1], [110, 1]], [[106, 2], [110, 1]]].forEach((n, i) => rec(150 + i, 2, [[9, 1], ...n], 48));

  rec(50, 8, [[101, 1], [102, 1]], 13); rec(52, 1, [[50, 1], [100, 1]], 13); rec(54, 1, [[50, 1], [3, 1]], 13); rec(56, 1, [[50, 1], [7, 2]], 13);
  rec(58, 1, [[50, 2], [16, 1]], 13); rec(61, 1, [[50, 1], [101, 1]], 13); rec(62, 1, [[50, 2], [8, 1]], 13); rec(64, 2, [[50, 1], [9, 2]], 13);
  rec(66, 1, [[50, 1], [7, 4]], 13); rec(68, 1, [[50, 2], [103, 1], [3, 4]], 13);

  rec(160, 4, [[100, 5]]); rec(161, 1, [[8, 4], [101, 5]], 13); rec(162, 1, [[7, 6], [106, 3]], 13); rec(164, 1, [[163, 1], [16, 1]]); rec(165, 1, [[90, 4], [104, 6], [110, 8]], 13);
  rec(169, 2, [[168, 4]], 13); rec(166, 1, [[103, 9]]); rec(103, 9, [[166, 1]]); rec(167, 1, [[104, 9]]); rec(104, 9, [[167, 1]]); rec(170, 1, [[103, 3]], 13); rec(173, 1, [[7, 5]], 13); rec(176, 1, [[7, 6], [103, 1]], 13); rec(118, 1, [[174, 1], [101, 1]]); rec(109, 1, [[177, 2]]); rec(20, 2, [[178, 2]]);
  rec(7, 4, [[83, 1]]); rec(117, 1, [[116, 1]], 14); rec(145, 1, [[100, 3], [109, 3]], 13); rec(119, 6, [[100, 1], [3, 1]]); rec(119, 8, [[100, 1], [149, 1]]);
  rec(118, 2, [[110, 2], [112, 1]], 13); rec(148, 1, [[156, 8]], 13); rec(96, 2, [[106, 2]]); rec(90, 4, [[21, 4], [110, 1]], 13);

  const canGet = (b, held) => { const d = B[b], t = I[held]; return d.tier < 0 || !!(t && t.kind === 0 && t.tier >= d.tier); };
  function digTime(b, held, u) {
    const d = B[b], t = I[held];
    const s = t && t.kind != null && t.kind === d.tool ? (2.2 + t.tier * 2) * (1 + runeLv(u, 1) * 0.35) : 1;
    return d.hard / s * (canGet(b, held) ? 1 : 2.5);
  }
  function dropOf(b, held, rnd, u) {
    const luck = [10, 11, 12, 41].includes(b) && rnd() < runeLv(u, 2) * 0.33 ? 1 : 0;
    if (!B[b] || !canGet(b, held)) return [];
    if (b === 6 || b === 34) return rnd() < 0.14 ? [[108, 1]] : rnd() < 0.12 ? [[38, 1]] : [];
    if (b === 84) return rnd() < 0.1 ? [[146, 1]] : rnd() < 0.12 ? [[99, 1]] : [];
    if (b === 85) return rnd() < 0.1 ? [[108, 1]] : [];
    if (b === 87) return rnd() < 0.3 ? [[105, 1]] : [];
    if (b === 95) return [[101, 3], [104, 1]];
    if (b === 1 || b === 33) return rnd() < 0.15 ? [[2, 1], [105, 1]] : [[2, 1]];
    if (b === 30) return [[106, 2], [105, 1 + (rnd() < 0.5 ? 1 : 0)]];
    if (b === 10) return [[101, 1 + luck + (rnd() < 0.4 ? 1 : 0)]];
    return B[b].drop ? [[B[b].drop, 1 + luck]] : [];
  }

  // ----- 섬 만들기 -----
  const mulberry = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function hash(s, x, y, z) { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1274126177) ^ s; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  const sm = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  function noise(s, x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
    const l = (yy, zz) => mix(hash(s, X, yy, zz), hash(s, X + 1, yy, zz), u);
    return mix(mix(l(Y, Z), l(Y + 1, Z), v), mix(l(Y, Z + 1), l(Y + 1, Z + 1), v), w);
  }
  function islandsOf(seed) {
    const r = mulberry(seed ^ 0x51f15e), out = [{ x: 80, z: 80, y: 30, r: 32, kind: 'coral', home: true }];
    const kinds = ['coral', 'sand', 'frost'];
    for (let t = 0; t < 600 && out.length < 16; t++) {
      const rr = 8 + r() * 11, x = rr + 4 + r() * (W0 - 2 * rr - 8), z = rr + 4 + r() * (W0 - 2 * rr - 8);
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rr + 4)) continue;
      out.push({ x, z, y: Math.round(22 + r() * 20), r: rr, kind: kinds[out.length % 3] });
    }
    // 가장 먼 섬 3개에는 유적이 있어요
    out.slice(1).sort((a, b) => Math.hypot(b.x - 80, b.z - 80) - Math.hypot(a.x - 80, a.z - 80)).slice(0, 3).forEach((o) => { o.ruin = true; });
    return out;
  }
  function tree(at, set, x, y, z, s, frost, top = H0) { // 우산처럼 넓게 퍼지는 산호나무
    const ht = 4 + Math.floor(hash(s, x, 1, z) * 3), leaf = frost ? 34 : 6;
    if (y + ht + 2 >= top) return;
    let cx = x, cz = z;
    const bx = hash(s, x, 2, z) < 0.5 ? 1 : -1, ax = hash(s, x, 3, z) < 0.5;
    const put = (a, b, c, v, only) => { if (!only || !at(a, b, c)) set(a, b, c, v); };
    for (let i = 0; i < ht; i++) { if (i === ht - 2) { put(cx, y + i, cz, 5); if (ax) cx += bx; else cz += bx; } put(cx, y + i, cz, 5); }
    for (const [dy, r] of [[-1, 2.6], [0, 3.3], [1, 1.9]]) for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
      const d = Math.hypot(a, c);
      if (d > r || (dy === -1 && d < 1.8) || (d > r - 0.7 && hash(s, cx + a, dy + 9, cz + c) < 0.3)) continue;
      put(cx + a, y + ht + dy, cz + c, leaf, true);
    }
  }
  // 울림골: 노래하는 수정이 자라는 커다란 동굴. 중력이 약해요
  function genEcho(seed) {
    const D = new Uint8Array(SIZE0), c = 80;
    for (let y = 0; y < H0; y++) for (let z = 0; z < W0; z++) for (let x = 0; x < W0; x++) {
      const edge = x < 3 || z < 3 || x > W0 - 4 || z > W0 - 4 || y < 3 || y > H0 - 4;
      const room = Math.hypot(x - c, (y - 30) * 1.6, z - c) < 11;
      const n = noise(seed + 21, x / 19, y / 12, z / 19) + (noise(seed + 22, x / 7, y / 7, z / 7) - 0.5) * 0.22;
      if (!edge && (room || n > 0.53)) continue;
      D[idx0(x, y, z)] = !edge && hash(seed + 23, x, y, z) > 0.992 ? 41 : 39;
    }
    for (let y = 3; y < H0 - 4; y++) for (let z = 3; z < W0 - 3; z++) for (let x = 3; x < W0 - 3; x++) {
      const i = idx0(x, y, z); if (D[i] !== 39) continue;
      const h = hash(seed + 24, x, y, z);
      if (!D[i + W0 * W0]) { D[i] = 42; if (h < 0.012 && Math.hypot(x - c, z - c) > 4) { const n = 1 + Math.floor(h * 300); for (let k = 1; k <= n; k++) if (!D[i + W0 * W0 * k]) D[i + W0 * W0 * k] = 40; else break; } }
      else if (!D[i - W0 * W0] && h < 0.01) for (let k = 1; k <= 2; k++) if (!D[i - W0 * W0 * k]) D[i - W0 * W0 * k] = 40;
    }
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { D[idx0(c + a, 24, c + b)] = 39; for (let y = 25; y < 30; y++) D[idx0(c + a, y, c + b)] = 0; }
    D[idx0(c + 2, 25, c + 2)] = 46;
    return { data: D, islands: [], loot: [], spawn: [80.5, 25, 80.5] };
  }
  // 별바다: 별 사이에 뜬 둥근 무대. 별등 3개를 켜면 밤고래가 내려와요
  const LAMPS = [0, 1, 2].map((k) => idx0(80 + Math.round(Math.sin(k * 2.094) * 19), 32, 80 + Math.round(Math.cos(k * 2.094) * 19)));
  function genStar(seed) {
    const D = new Uint8Array(SIZE0), c = 80;
    for (let z = 45; z < 116; z++) for (let x = 45; x < 116; x++) {
      const d = Math.hypot(x - c, z - c) + (noise(seed + 31, x / 6, 0, z / 6) - 0.5) * 6;
      if (d > 30) continue;
      for (let y = 30 - Math.floor((30 - d) * 0.5); y <= 30; y++) D[idx0(x, y, z)] = 43;
    }
    for (let k = 0; k < 9; k++) { const x = c + Math.round(Math.sin(k * 0.698 + 0.3) * 12), z = c + Math.round(Math.cos(k * 0.698 + 0.3) * 12); for (let q = 1; q <= 2 + (k % 3); q++) D[idx0(x, 30 + q, z)] = 43; }
    for (const i of LAMPS) { D[i - W0 * W0] = 43; D[i] = 44; }
    D[idx0(c + 2, 31, c + 2)] = 47;
    return { data: D, islands: [], loot: [], spawn: [80.5, 31, 80.5] };
  }
  function generate(seed, dim = 0) {
    seed |= 0;
    if (dim === 1) return genEcho(seed);
    if (dim === 2) return genStar(seed);
    const D = new Uint8Array(SIZE0), isl = islandsOf(seed), loot = [];
    const topAt = new Int16Array(W0 * W0).fill(-1);
    for (const o of isl) {
      const pond = o.home ? { x: Math.round(o.x + 13), z: Math.round(o.z - 8), r: 5 } : null;
      const [skin, under] = o.kind === 'sand' ? [8, 8] : o.kind === 'frost' ? [33, 2] : [1, 2];
      for (let z = Math.max(0, Math.floor(o.z - o.r * 1.2)); z < Math.min(W0, o.z + o.r * 1.2); z++) for (let x = Math.max(0, Math.floor(o.x - o.r * 1.2)); x < Math.min(W0, o.x + o.r * 1.2); x++) {
        const d = Math.hypot(x - o.x, z - o.z) / o.r + (noise(seed, x / 9, 0, z / 9) - 0.5) * 0.4;
        if (d >= 1) continue;
        const e = 1 - d;
        let top = Math.round(o.y + (noise(seed + 1, x / 13, 0, z / 13) * 9 - 2) * Math.min(1, e * 2.2));
        const pd = pond ? Math.hypot(x - pond.x, z - pond.z) : 99, sp = o.home ? Math.hypot(x - o.x, z - o.z) : 99;
        const ease = (q, y) => { if (q < 1) top = Math.round(mix(y, top, sm(Math.max(0, q)))); }; // 시작하는 곳과 연못가는 완만하게
        ease((sp - 4) / 12, o.y + 1); if (pond) { ease((pd - pond.r - 2) / 5, o.y); if (pd < pond.r + 2) top = o.y; }
        const bot = Math.max(1, Math.round(o.y - Math.pow(e, 0.7) * o.r * 0.9 - noise(seed + 2, x / 4, 0, z / 4) * 5 * e - 1));
        for (let y = bot; y <= top; y++) {
          let b = y === top ? skin : y > top - 4 ? under : 3;
          if (b === 3) {
            const cave = noise(seed + 3, x / 8, y / 6, z / 8), h = hash(seed + 4, x, y, z), v = noise(seed + 5, x / 3, y / 3, z / 3);
            if (cave > 0.66 && y > bot + 1 && pd > 9) b = 0;
            else if (v > 0.74 && h < 0.7) b = 10;
            else if (v < 0.25 && h < 0.6 && y < top - 5) b = 11;
            else if (y < top - (o.home ? 14 : 7) && h > 0.975) b = 12;
          }
          D[idx0(x, y, z)] = b;
        }
        if (pd < pond?.r) { D[idx0(x, top, z)] = 4; D[idx0(x, top - 1, z)] = pd < pond.r - 1.5 ? 4 : 8; D[idx0(x, top - 2, z)] = 8; }
        topAt[x + z * W0] = top;
      }
      // 풀·꽃·나무·동굴 버섯
      for (let z = Math.max(4, Math.floor(o.z - o.r)); z < Math.min(W0 - 4, o.z + o.r); z++) for (let x = Math.max(4, Math.floor(o.x - o.r)); x < Math.min(W0 - 4, o.x + o.r); x++) {
        const t = topAt[x + z * W0]; if (t < 0) continue;
        const h = hash(seed + 6, x, 0, z), sp = Math.hypot(x - o.x, z - o.z);
        if (D[idx0(x, t, z)] === skin && !D[idx0(x, t + 1, z)] && !(o.home && sp < 5) && !(o.ruin && sp < 6)) {
          if (skin !== 8 && h < 0.022 && sp < o.r - 4) tree((a, b, c) => (in0(a, b, c) ? D[idx0(a, b, c)] : 1), (a, b, c, v) => { if (in0(a, b, c)) D[idx0(a, b, c)] = v; }, x, t + 1, z, seed + 7, o.kind === 'frost');
          else if (skin !== 8 && h > 0.97) D[idx0(x, t + 1, z)] = 31;
        }
        for (let y = 3; y < t - 4; y++) if (D[idx0(x, y, z)] === 3 && !D[idx0(x, y + 1, z)] && hash(seed + 8, x, y, z) < 0.05) D[idx0(x, y + 1, z)] = 32;
      }
      const cx = Math.round(o.x), cz = Math.round(o.z);
      if (o.ruin) { // 유적: 둥근 바닥, 기둥 6개, 보물 보관함
        const y = topAt[cx + cz * W0];
        for (let a = -5; a <= 5; a++) for (let c = -5; c <= 5; c++) if (Math.hypot(a, c) < 5.4) { D[idx0(cx + a, y, cz + c)] = 35; for (let k = 1; k < 8; k++) if (y + k < H0) D[idx0(cx + a, y + k, cz + c)] = 0; }
        for (let k = 0; k < 6; k++) { const a = Math.round(Math.sin(k * 1.047) * 4), c = Math.round(Math.cos(k * 1.047) * 4), n = 2 + Math.floor(hash(seed, k, cx, cz) * 4); for (let q = 1; q <= n; q++) D[idx0(cx + a, y + q, cz + c)] = q === n ? 19 : 35; }
        D[idx0(cx, y + 1, cz)] = 15; loot.push(idx0(cx, y + 1, cz));
      }
      if (o.home) for (const a of [0.6, 2.7, 4.8]) { // 섬 끝의 바람꽃 돌
        for (let d = o.r; d > 10; d--) { const x = Math.round(o.x + Math.sin(a) * d), z = Math.round(o.z + Math.cos(a) * d), t = topAt[x + z * W0]; if (t > 0 && D[idx0(x, t, z)] === 1) { D[idx0(x, t, z)] = 19; for (let k = 1; k < 14 && t + k < H0; k++) D[idx0(x, t + k, z)] = 0; break; } }
      }
    }
    return { data: D, islands: isl, loot, spawn: [80.5, 32, 80.5] };
  }
  function lootOf(seed, i) {
    const r = mulberry(seed ^ i), out = [[104, 2 + Math.floor(r() * 2)], [107, 3], [110, 3 + Math.floor(r() * 3)], [103, 2 + Math.floor(r() * 4)]];
    if (r() < 0.4) out.push([140, 1]);
    return out;
  }
  // 길잡이: 처음 온 사람이 하나씩 따라 하는 목표
  const QUESTS = [
    ['산호나무를 캐요', (g) => g.has(5) || g.has(7)], ['가방(E)에서 산호판자를 만들어요', (g) => g.has(7) || g.has(13)], ['공방 탁자를 만들어요', (g) => g.has(13)],
    ['공방 탁자를 놓고, 그 옆에서 나무 곡괭이를 만들어요', (g) => g.has(120)], ['달돌을 8개 모아 가마를 만들어요', (g) => g.has(14)],
    ['불씨로 등불을 만들어 밤을 준비해요', (g) => g.has(16)], ['몽실이 솜털로 포근 이불을 만들어요', (g) => g.has(17)],
    ['달돌 곡괭이로 초록쇠를 캐서 가마에서 녹여요', (g) => g.has(103)], ['바람날개를 만들어 다른 섬으로 날아가요', (g) => g.has(140)],
    ['유적이나 섬 깊은 곳에서 별조각을 찾아요', (g) => g.has(104)], ['별등대를 만들어 하늘에 별빛을 켜요', (g) => g.has(18) || g.lit],
    ['울림종을 만들어 놓고 눌러서 울림골로 가요', (g) => g.dim === 1], ['울림골에서 울림수정을 캐요', (g) => g.has(112)],
    ['별종을 만들어 별바다로 가요', (g) => g.dim === 2], ['별등 3개를 켜고 내려온 밤고래를 물리쳐요', (g) => g.has(113)]
  ];
  const isBlock = (b) => b === 0 || !!B[b];
  return { pickable, W, HT, W0, H0, idx, inside, up, idx0, hash, noise, tree, B, I, R, RUNES, runesFor, runeLv, runeCost, QUESTS, canGet, digTime, dropOf, generate, lootOf, LAMPS: LAMPS.map(up), isBlock, mulberry };
});
