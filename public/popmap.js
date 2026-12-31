'use strict';
/* 💥 디톡 팡팡 — 서버와 화면이 같이 쓰는 규칙: 팡이(캐릭터), 등급, 모드, 맵, 상자 확률, 트로피 길 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PopMap = make(); })(this, () => {
  const RAR = [['기본', '#8fb7d9'], ['희귀', '#57c96f'], ['초희귀', '#4b9bff'], ['영웅', '#b06bff'], ['신화', '#ff5470'], ['전설', '#ffc531']].map(([name, col]) => ({ name, col }));
  // 공격 k: shot 쏘기 · lob 던지기(벽을 넘어요) · arc 휘두르기 / 필살기는 그 밖에 dash, jump, aura, pull, hide, spin, turret, rewind, morph, grove
  // 거리는 칸, 시간은 초. need = 필살기를 채우는 데 필요한 피해량
  const F = [];
  const f = (id, name, rar, role, say, hp, spd, rel, atk, need, sup, star) => { F.push({ id, name, rar, role, say, hp, spd, rel, atk, need, sup, star }); };
  // 보라매: 연필이 자리(pencil)를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4
  //   arrows = 쏠 때마다 차례로 나가는 화살(없는 값은 atk의 값) · mk 화면에서 화살을 알아보는 번호 · hot 불(t초 동안 0.5초마다, 모두 dmg) · blast 닿은 자리에서 터져요
  f('pencil', '보라매', 0, '저격', '일반, 불, 폭탄 화살을 차례로 쏘는 활잡이예요', 4200 / 1.4, 3.0, 2.1, { k: 'shot', dmg: 1200 / 1.4, sp: 15, range: 9.5, r: 0.22, arrows: [{ mk: 10 }, { mk: 11, hot: { t: 3, dmg: 600 / 1.4 } }, { mk: 12, dmg: 1000 / 1.4, blast: { dmg: 700 / 1.4, r: 1.7 } }] }, 5600, { k: 'quiver', name: '끝없는 화살통', t: 5, cool: 0.4 }, { t: '네 번째 화살: 총알이 4칸이 돼요. 네 번째로 자기장 화살이 나가서 1200 피해를 주고 1.5초 동안 40% 느리게 해요 (최고 레벨 기준)', mag: 4, arrow: { mk: 13, slow: 0.4 } });
  f('popcorn', '팝콘', 0, '돌격', '뜨거운 팝콘을 부채꼴로 튀겨요. 가까울수록 아파요', 5400, 3.3, 2.05, { k: 'shot', dmg: 190, n: 6, spread: 34, sp: 10, range: 5.4, r: 0.2 }, 5200, { k: 'shot', name: '왕팝콘', dmg: 220, n: 10, spread: 46, sp: 11, range: 6.5, r: 0.28, brk: 1, knock: 1.6 }, { t: '고소한 냄새: 체력이 늘어요', hp: 1.12 });
  // 캡틴 실드: 지우 자리(eraser)를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4
  //   guard = 나올 때 갖고 있는 보호막 · gmax 보호막이 쌓이는 한도 · sup.slam 돌진이 끝나는 자리에서 방패로 땅 찍기(shield 얻는 보호막)
  f('eraser', '캡틴 실드', 0, '탱커', '커다란 방패로 가까이서 세게 후려쳐요. 보호막을 두르고 나와요', 8400 / 1.4, 3.4, 1.65, { k: 'arc', dmg: 1700 / 1.4, range: 2.5, ang: 110, wait: 0.14 }, 6000, { k: 'dash', name: '방패 돌격', dmg: 1000 / 1.4, range: 9, sp: 7.5, r: 0.9, brk: 1, box: 1, knock: 1.1, slam: { dmg: 1000 / 1.4, r: 2.4, knock: 0.8, brk: 1, shield: 1000 / 1.4 } }, { t: '꺾이지 않는 방패: 상대를 쓰러뜨릴 때마다 보호막 500을 얻어요 (최고 레벨 기준)', ksh: 500 / 1.4 });
  f('glue', '풀이', 0, '던지기', '끈적한 풀을 던져서 바닥을 끈끈하게 만들어요', 3200, 2.6, 2.2, { k: 'lob', dmg: 560, range: 7, t: 0.75, r: 1.3, area: { t: 1.6, dps: 190, slow: 0.35 } }, 4600, { k: 'lob', name: '풀바다', dmg: 700, range: 7.5, t: 0.9, r: 2.6, area: { t: 5, dps: 260, slow: 0.5 } }, { t: '더 끈끈하게: 필살기가 빨리 차요', sup: 1.25 });
  f('ruler', '자로', 0, '저격', '멀리 있을수록 아픈 긴 눈금 한 발', 2900, 2.35, 2.6, { k: 'shot', dmg: 1020, sp: 15, range: 10, r: 0.22, far: 0.45 }, 5000, { k: 'shot', name: '30cm 일직선', dmg: 1450, sp: 18, range: 13, r: 0.5, pierce: 1, brk: 1 }, { t: '정확한 눈금: 더 빨리 다시 쏴요', rel: 0.86 });
  f('snip', '싹둑이', 1, '사수', '가위가 날아갔다가 돌아오며 두 번 베어요', 3700, 2.95, 2.0, { k: 'shot', dmg: 535, sp: 9.5, range: 7, r: 0.38, boom: 1, pierce: 1 }, 5200, { k: 'shot', name: '가위 바람', dmg: 460, n: 5, spread: 120, sp: 9, range: 7.5, r: 0.4, boom: 1, pierce: 1 }, { t: '날 세우기: 공격이 세져요', dmg: 1.08 });
  f('bung', '붕붕이', 1, '던지기', '팥이 가득한 붕어빵을 던지면 펑!', 3300, 2.55, 2.25, { k: 'lob', dmg: 900, range: 7.2, t: 0.8, r: 1.5 }, 5000, { k: 'lob', name: '붕어빵 한 봉지', dmg: 640, n: 5, range: 7.5, t: 0.9, r: 1.6, brk: 1, knock: 1 }, { t: '앙금 가득: 더 멀리 던져요', rng: 1.15 });
  f('splash', '물총이', 1, '지원', '물줄기로 적은 밀고 친구는 채워요', 3900, 3.1, 1.42, { k: 'shot', dmg: 300, burst: 2, gap: 0.1, sp: 11, range: 6.8, r: 0.32, heal: 320, pierce: 1 }, 4400, { k: 'aura', name: '시원한 소나기', r: 4, heal: 1500, spd: 1.15, t: 3 }, { t: '물통 두 개: 더 빨리 다시 쏴요', rel: 0.85 });
  f('quill', '피터퀼', 1, '사수', '쌍권총으로 여섯 발을 다다다! 잘 겨눠서 모두 맞히면 아주 아파요', 3400, 3.05, 1.7, { k: 'shot', dmg: 255, burst: 6, gap: 0.09, sp: 14, range: 8.4, r: 0.18 }, 5200, { k: 'shot', name: '은하 난사', dmg: 290, burst: 12, gap: 0.07, sp: 16, range: 10, r: 0.28, brk: 1 }, { t: '긴 총열: 사거리가 길어져요', rng: 1.1 });
  f('tteok', '감마거인', 2, '탱커', '운석에서 깨어난 바위 거인! 두 팔로 쿵쿵쿵 내려찍어요', 7500, 3.25, 1.3, { k: 'slam', dmg: 440 / 1.4, burst: 3, gap: 0.26, wait: 0.16, range: 2.6, ang: 85 }, 5600, { k: 'jump', name: '운석 낙하', dmg: 1000, range: 7.5, r: 2.6, t: 0.95, brk: 1, knock: 1.1, roar: { wait: 0.4, dmg: 500, r: 3.8, slow: 0.35 } }, { t: '긴 팔: 평타가 더 멀리 닿고, 체력이 40%보다 적으면 빨라져요', rng: 1.25, quick: [0.4, 1.3] });
  f('horn', '나팔이', 2, '돌격', '뿌우— 소리로 밀어내고 벽 뒤까지 울려요', 4500, 3.15, 1.65, { k: 'arc', dmg: 880, range: 4, ang: 55, knock: 0.7 }, 5600, { k: 'aura', name: '응원가', r: 5.5, heal: 700, spd: 1.35, shield: 0.25, t: 4.5 }, { t: '긴 숨: 소리가 더 멀리 가요', rng: 1.15 });
  f('stapler', '호치', 2, '사수', '철침을 촤르르 — 많이 맞힐수록 아파요', 3600, 2.65, 1.38, { k: 'shot', dmg: 142, burst: 7, gap: 0.06, spread: 6, sp: 13, range: 7.8, r: 0.17 }, 5000, { k: 'turret', name: '꼬마 호치키스', hp: 3200, dmg: 180, rate: 0.35, range: 6.5 }, { t: '철침 상자: 더 빨리 다시 쏴요', rel: 0.86 });
// 사이보그맨: 자석이 자리(magnet)를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4
  //   수트(모드) 네 벌은 아래 BY.magnet.modes에 있어요. 필살기와 가젯 1은 다른 수트 가운데 하나로 갈아입어요(무작위). sup.dmg = 벗은 수트가 하는 일의 세기(배)
  f('magnet', '사이보그맨', 4, '변신', '수트 네 벌을 갈아입으며 싸우는 조종사! 벗어 둔 수트도 끝까지 싸워요', 7400 / 1.4, 3.0, 1.6, { k: 'shot', dmg: 1550 / 1.4, sp: 60, range: 6.5, r: 0.26, pierce: 1, mk: 20 }, 4700, { k: 'swap', name: '수트 체인지', dmg: 1, r: 3 }, { t: '튼튼한 프레임: 체력이 늘어요', hp: 1.08 });
  f('cotton', '솜사', 3, '지원', '솜사탕 구름이 적을 느리게, 친구를 튼튼하게', 4100, 2.9, 1.6, { k: 'shot', dmg: 860, sp: 8.5, range: 7, r: 0.45, slow: 0.3, heal: 700 }, 4800, { k: 'turret', name: '솜사탕 기계', hp: 3400, healr: 380, rate: 1, range: 4 }, { t: '달콤해: 필살기가 빨리 차요', sup: 1.25 });
  f('compa', '콤파', 3, '암살', '한 발로 빙글 돌며 주위를 모두 베어요', 5000, 3.45, 1.28, { k: 'arc', dmg: 860, range: 2.4, ang: 360 }, 5600, { k: 'spin', name: '끝없는 동그라미', t: 3, r: 2.4, dps: 1250, spd: 1.3 }, { t: '매끈한 바늘: 더 빨라져요', spd: 1.07 });
  f('froggy', '플라즈마 프로기', 3, '사수', '플라즈마 구체를 쏴요. 세 번째 공격마다 적들이 전기로 이어져서 함께 감전돼요', 5600, 3.3, 1.6, { k: 'shot', dmg: 820, sp: 11, range: 6.8, r: 0.36, link: 1, fe: 2 }, 5800, { k: 'pond', name: '개구리 연못', range: 4.5, r: 3.2, t: 6, atk: { k: 'dash', dmg: 700, range: 3.4, sp: 15, r: 0.75, link: 1 } }, { t: '고압 전류: 감전이 더 아파요', shock: 1.3 });
  // 가디언 소서러는 먹물이의 자리(id 'ink')를 이어받았어요. id가 같아서 가지고 있던 레벨·트로피·부품이 그대로예요. 숫자는 최고 레벨 기준 ÷ 1.4
  // 이펙트(pop/magus_vfx3d.js)의 크기와 시간도 여기 값을 써요. atk: wait초 뒤 앞으로 곧게, 세 번째는 third(더 넓게 wide배) · sup: wait~until초 동안 끌어당기고 until에 폭발
  f('ink', '가디언 소서러', 4, '파이터', '마법진에서 빛의 창을 뻗어 뚫고 지나가요. 세 번째 공격은 마법진이 세 겹이라 더 크고 아파요', 7200 / 1.4, 2.95, 1.5, { k: 'palm', dmg: 1400 / 1.4, third: 2100 / 1.4, range: 4.2, w: 0.62, wide: 1.35, wait: 0.15 }, 6800, { k: 'pit', name: '천지의 문', dmg: 3200 / 1.4, range: 6.5, r: 3.1, wait: 0.5, until: 1.9, pull: 2.6 }, { t: '남겨진 룬: 일반 공격이 끝난 자리에 룬이 남아요. 1.1초 뒤에 터져서 700 피해를 줘요 (최고 레벨 기준)', rune: { dmg: 700 / 1.4, r: 1.25, wait: 1.1 } });
  // 스톰브링어: 반짝이 자리(bulb)를 이어받았어요. 번개 도끼를 부메랑처럼 던져요. 숫자는 최고 레벨 기준 ÷ 1.4
  //   mag 총알 1칸 · atk.back 도끼를 받은 뒤 다시 던질 때까지(초). 도끼가 날아가 있는 동안은 다시 못 던져요
  //   sup.dmg·r 둘레에 waves번 내려치는 번개 · sup.atk 폭풍 동안의 일반 공격(하늘에서 번개) · t 폭풍 시간
  f('bulb', '스톰브링어', 4, '사수', '번개 도끼를 부메랑처럼 던져요. 갈 때 한 번, 돌아올 때 한 번 맞아요. 도끼는 하나뿐이라 돌아와야 다시 던질 수 있어요', 8700 / 1.4, 2.95, 1.7, { k: 'shot', axe: 1, dmg: 700 / 1.4, sp: 9.5, range: 7, r: 0.55, boom: 1, pierce: 1, mk: 24, back: 0.45 }, 7000, { k: 'storm', name: '폭풍의 부름', dmg: 400 / 1.4, r: 3.2, waves: 3, wait: 0.38, gap: 0.35, t: 6, atk: { k: 'lob', bolt: 1, dmg: 1000 / 1.4, range: 7.5, t: 0.6, r: 1.45, rel: 0.85 } }, { t: '가속 도끼: 도끼가 더 빨리 날아가고, 날아갈수록 점점 빨라져요. 빠를수록 더 아파요 (최대 40%)', axe: { sp: 1.2, acc: 9, max: 20, dmg: 0.4 } });
// 블랙 재규어: 살금이 자리(shadow)를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4
  //   meter = 데미지 미터가 가득 차는 데 드는 받은 피해 · sup: dmg·r 미터가 비었을 때, full·far 가득일 때, heal 가득일 때 회복. 그 사이는 미터에 비례해요
  f('shadow', '블랙 재규어', 4, '암살', '겨눈 쪽으로 파고들며 할퀴어요. 맞을수록 갑옷에 힘이 쌓여요', 7600 / 1.4, 3.6, 1.9, { k: 'dash', dmg: 1450 / 1.4, range: 3.2, sp: 14, r: 0.8, box: 1, claw: 1 }, 5400, { k: 'vent', name: '재규어의 포효', r: 2.2, far: 3.6, dmg: 500 / 1.4, full: 3600 / 1.4, heal: 3800 / 1.4, knock: 1.1, wait: 0.2 }, { t: '가벼운 발: 더 빨라져요', spd: 1.07 });
// 별하는 별똥이의 자리(id 'comet')를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4
  f('comet', '별하', 3, '저격', '우주 마법으로 혜성을 멀리 쏴요. 아주 아프지만 가늘어서 맞히기 어려워요', 3400 / 1.4, 2.7, 2.2, { k: 'shot', dmg: 2150 / 1.4, sp: 18, range: 11, r: 0.17 }, 7000, { k: 'nova', name: '초신성', dmg: 850 / 1.4, gap: 0.15, n: 7, w: 1.3, range: 99, brk: 1, wind: 0.95, life: 1.05, sky: { r: 4.5, t: 4, wait: 0.45, link: 1.4, stun: 1.5, dmg: 2000 / 1.4 } }, { t: '별빛 보호막: 60초마다 보호막이 500으로 채워져요 (최고 레벨 기준)', wsh: 500 / 1.4, wT: 60, w0: 1, fill: 1 });
  // 미스틱플라워 쿠키는 째깍이의 자리(id 'tick')를 이어받았어요. id가 같아서 가지고 있던 레벨·트로피·부품이 그대로예요
  f('tick', '미스틱플라워 쿠키', 5, '지원', '밀가루 안개를 부채꼴로 뿌려요. 적은 계속 아프고, 우리 편은 계속 회복해요. 멀리 겨눌수록 좁아져요', 7800 / 1.4, 2.6, 1.75, { k: 'mist', dmg: 200 / 1.4, dps: 240 / 1.4, heal: 480 / 1.4, range: 6.5, near: 3.2, h: 0.76, h2: 0.23, t: 7, hold: 2 }, 7600, { k: 'arms', name: '허무의 손길', dmg: 700 / 1.4, gap: 0.5, r: 4.8, t: 5 }, { t: '끝없는 손길: 필살기가 2초 더 길어져요', armsT: 2 });
  // 바다요정 쿠키. 예전 '책마루' 자리라서 id가 book이에요 (가진 사람의 레벨·트로피·부품이 그대로 이어져요). 숫자는 최고 레벨 기준 ÷ 1.4
  f('book', '바다요정 쿠키', 5, '사수', '꾹 누르면 바닷물이 끊기지 않고 뿜어져 나와요. 물결은 적을 뚫고 지나가요', 5600 / 1.4, 3.0, 1.35, { k: 'hose', dmg: 340 / 1.4, cost: 1 / 9, gap: 0.15, sp: 11, range: 6, r: 0.7, pierce: 1 }, 6000, { k: 'tide', name: '바다 그 자체', dmg: 320 / 1.4, trail: 160 / 1.4, r: 1.7, range: 7, sp: 7, t: 4, stay: 2, end: { dmg: 1100 / 1.4, r: 4.2, knock: 1.4 } }, { t: '깊은 바다: 필살기가 1.5초 길어지고, 물줄기를 40% 더 오래 쏴요', tideT: 1.5, hose: 1 / 1.4 });
  f('bang', '레제', 5, '무술가', '폭탄 무술가! 붙어서 치고, 크게 터뜨리면 변신해요', 5400, 3.75, 1.05, { k: 'arc', dmg: 1500, range: 2.8, ang: 120 }, 6200, { k: 'morph', name: '폭탄 변신', dmg: 2600, r: 4.4, brk: 1, t: 10, atk: { k: 'lob', dmg: 1500, range: 6.2, t: 0.45, r: 1.9, rel: 1.9, fe: 3 } }, { t: '마지막 폭탄: 나를 쓰러뜨린 적에게 폭탄 표식이 붙어요. 3초 뒤에 터져요 (최고 레벨에서 피해 300)', bomb: 300 / 1.4, bombT: 3 });
  f('shibuki', '시부키', 5, '사수', '유부초밥을 던져요. 끝까지 날아가면 여러 조각으로 퍼져요', 5500, 3.1, 1.5, { k: 'shot', dmg: 1500, sp: 10, range: 6.4, r: 0.34, split: { n: 5, spread: 150, dmg: 143, sp: 9, range: 2.2, r: 0.2 } }, 5600, { k: 'grove', name: '보랏빛 죽순', dmg: 321, range: 7.8, w: 3.6, t: 4 }, { t: '죽순 표식: 필살기에 맞은 상대에게 표식이 남아 일반 공격이 30% 더 아파요. 죽순 안에서는 느려져요', mark: 0.3, gslow: 0.25 });
  // 컬스: 근접 무술가. 숫자는 최고 레벨 기준 ÷ 1.4. 평타는 세 번이 한 묶음이고 세 번째(cut)는 날아가는 참격이에요
  f('curls', '컬스', 3, '돌격', '가까이 붙어서 주먹, 돌려차기! 세 번째 공격에는 먹빛 참격이 날아가요', 7500 / 1.4, 3.4, 1.3, { k: 'fist', range: 2.3, hits: [{ dmg: 1150 / 1.4, range: 2.3, ang: 115 }, { dmg: 1250 / 1.4, range: 2.6, ang: 155 }], cut: { k: 'shot', dmg: 1600 / 1.4, sp: 13, range: 6.5, r: 1, pierce: 1, mk: 7 } }, 7600, { k: 'shrine', name: '먹빛 신사', dmg: 490 / 1.4, gap: 0.3, hits: 14, wait: 0.8, r: 5, end: { dmg: 1800 / 1.4 } }, { t: '신사의 공포: 필살기에 맞은 상대는 겁을 먹어요. 2초 동안 30% 느려지고, 주는 피해가 30% 줄어요', fear: { t: 2, slow: 0.3 } });
// 사일런트 솔트 쿠키: 숫자는 최고 레벨 기준 ÷ 1.4. 이펙트(pop/geum_vfx3d.js)의 크기와 시간도 모두 여기 값을 써요
//   sup.dark 달이 다 검어지는 때(초) · mark 표식(지속, 추가 피해, auto 저절로 터질 때의 비율) · red 하이퍼차지 붉은 달(chain 사슬로 묶는 때, hold 갈라진 뒤 더 묶는 시간, cut 갈라지는 때, ammo 남기는 탄약 비율)
  f('silent', '사일런트 솔트 쿠키', 5, '암살', '말없이 다가가 베고 지나가요. 벤 자리에는 차원의 균열이 벌어져요', 6300 / 1.4, 3.6, 1.35, { k: 'slash', dmg: 1500 / 1.4, sp: 17, range: 2.6, r: 1.1, box: 1 }, 7400, { k: 'moon', name: '검은 달', r: 5, dark: 1, life: 2.6, mark: { t: 3, dmg: 2500 / 1.4, auto: 0.5 }, red: { r: 6, chain: 0.35, hold: 0.4, cut: 1.1, life: 2.6, dmg: 3000 / 1.4, ammo: 0.5 } }, { t: '달의 무게: 달 표식이 있는 상대는 25% 느려지고, 공격이 30% 천천히 다시 차요', moon: { slow: 0.25, lag: 0.3 } });
  f('namu', '천년나무 쿠키', 5, '탱커', '천 년을 산 숲의 수호자. 땅에서 신성한 뿌리를 뻗고, 뿌리는 벽에 튕겨요', 11200 / 1.4, 2.2, 2.5, { k: 'roots', n: 4, dmg: 560 / 1.4, sp: 6.2, range: 7.5, w: 0.85, gap: 0.95, fan: 0.22, bounce: 3, life: 4.8, near: 0.8, heal: 300 / 1.4 }, 7600, { k: 'vein', name: '천 겹의 맥', r: 6, dmg: 800 / 1.4, waves: 3, wait: 0.55, gap: 0.5, life: 3.4, knock: 0.35 }, { t: '깊은 뿌리: 뿌리가 4개에서 6개로 늘고, 맞은 상대가 1.5초 동안 30% 느려져요', roots: 2, rslow: 0.3 });
  // 매그네스: 숫자는 최고 레벨 기준 ÷ 1.4
  //   fe 매그네스가 붙잡을 수 있는 공격 (1 쇠, 2 전기, 3 폭탄)
  //   emp 전자기파: 벽·쇠로 된 상대·쇠 총알을 맞히면 붙잡아 띄워요. grab = 붙잡은 것을 던질 때(fly초 날아가서 r칸), hold·lift 들고 있을 수 있는 시간(물건·사람), slab 벽돌·steel 철제 벽·body 던져진 상대·near 그 둘레, back 쇠 총알을 되던질 때의 배수(적어도 low)
  //   scrap 고철을 wait초 동안 모아서 쏴요. shatter = 보호막을 바로 깨요
  f('magnes', '매그네스', 5, '마법사', '전자기파로 벽과 쇠붙이를 띄워서 던져요. 쇠로 된 상대도, 날아오는 쇠 총알과 전기, 폭탄도 붙잡아요', 5800 / 1.4, 2.65, 3.1, { k: 'shot', emp: 1, dmg: 700 / 1.4, sp: 13.5, range: 7.5, r: 0.42, mk: 26, grab: { range: 7.5, fly: 0.5, r: 1.6, hold: 6, lift: 1.7, slab: 1600 / 1.4, steel: 2100 / 1.4, body: 1700 / 1.4, near: 1100 / 1.4, back: 1.3, low: 1200 / 1.4 } }, 6800, { k: 'scrap', name: '고철 덩어리', dmg: 3600 / 1.4, sp: 9.5, range: 6.2, r: 1.55, wait: 1, pierce: 1, knock: 1.3, shatter: 1, mk: 27 }, { t: '자기장 여운: 일반 공격에 맞은 상대가 2초 동안 35% 느려져요', lag: { slow: 0.35, t: 2 } });
  // 리자: 자로 자리(ruler)를 이어받았어요. 숫자는 최고 레벨 기준 ÷ 1.4. 팔이 닿고 끌고 놓는 시간은 pop/riza_vfx3d.js와 똑같이 popsim.js의 RZ가 계산해요
  //   reach 팔을 뻗어서 처음 맞은 적을 거리의 pull만큼 끌어와요(내 앞 stop칸에서 멈춤) · coil 온몸으로 감아서 네 번 조여요(dmg는 한 번) · gum 공격한 피해가 need만큼 쌓이면 고무 게이지가 가득
  f('riza', '리자', 0, '탱커', '고무처럼 늘어나는 팔로 적을 붙잡아 끌어와요. 필살기는 온몸으로 칭칭 감아서 조여요', 7600 / 1.4, 3.0, 1.75, { k: 'reach', dmg: 1300 / 1.4, range: 4.8, r: 0.5, pull: 0.72, stop: 1.3 }, 6200, { k: 'coil', name: '칭칭 조이기', dmg: 650 / 1.4, range: 6, r: 0.6 }, { t: '고무 게이지: 적을 공격하면 게이지가 차요. 가득 찼을 때 8칸 안의 벽을 겨눠서 일반 공격을 하면 고무줄 점프처럼 그 벽으로 날아가요', gum: { need: 4500 / 1.4, range: 8 } });
  // 하쿠: 숫자는 최고 레벨 기준 ÷ 1.4
  //   trio = 정권(dmg) → 쌍권(two가 두 번) → 돌려차기(kick, 앞 반원 kr칸 또는 앞으로 권압). keep초 안에 다시 때리면 다음 단계 · w 주먹 너비, ww 권압 너비 · cool 단계마다 다음 공격까지
  //   gale = 돌려차기 뒤에 날아가는 눈꽃 바람, wrap = 돌려차기로 맞힌 적마다 생기는 보호막(max까지), frost = 평타를 n번 맞으면(t초 안에) 터지는 서리
  //   snow = 난타하는 동안 발밑의 눈꽃 진(끌어당기고 느리게), ice = 마지막에 앞으로 솟는 얼음(얼려서 멈춤), cut = 쓰는 동안 덜 아파요
  //   step = 돌려차기 때 앞으로 파고드는 칸(적 앞에서는 멈춰요), walk = 난타하면서 걷는 빠르기(배)
  //   barrage = 앞을 cnt번 난타(dmg)하고 마지막에 크게(last). 때리는 시각은 P.HAKU
  f('haku', '하쿠', 5, '무술가', '맨주먹으로 싸우는 무술가예요. 정권, 쌍권, 돌려차기를 이어서 때리고 눈꽃 바람을 날려요', 7600 / 1.4, 3.35, 1.4, { k: 'trio', dmg: 1100 / 1.4, two: 600 / 1.4, kick: 1700 / 1.4, range: 3.4, kr: 2.3, w: 1.1, ww: 2.2, keep: 1.2, cool: [0.34, 0.38, 0.5], gale: { dmg: 1000 / 1.4, range: 7, w: 1.8, sp: 15 }, frost: { n: 4, t: 3, dmg: 600 / 1.4, r: 1.8, slow: 0.35, slowT: 1.2 }, wrap: { n: 900 / 1.4, max: 1800 / 1.4 }, step: 1.2 }, 6800, { k: 'barrage', name: '눈꽃 난타', dmg: 250 / 1.4, cnt: 10, last: 1800 / 1.4, range: 5, w: 3, knock: 0.95, cut: 0.3, walk: 0.45, snow: { r: 4, pull: 1.3, slow: 0.35 }, ice: { dmg: 900 / 1.4, range: 8, w: 2.4, stun: 0.6 } }, { t: '투기 감지: 7칸 안에 체력이 40% 이하인 적이 있으면 풀숲에 숨어도 우리 팀에게 보여요. 가장 가까운 한 명에게 표식이 붙고, 그쪽으로 움직일 때 15% 빨라져요', sense: { r: 7, hp: 0.4, spd: 1.15 } });
  // 관리자만 쓰는 팡이. F에 없어서 상자·뽑기·로봇·도감에는 나오지 않아요
  f('scarlet', '스칼렛 위치', 5, '마법사', '붉은 염력 구체를 던져요. 맞으면 염력이 남아 계속 아파요', 3000, 2.95, 1.6, { k: 'shot', dmg: 1700 / 1.4, sp: 10.5, range: 7.6, r: 0.4, burn: 340 / 1.4 }, 5600, { k: 'hex', name: '카오스 매직', dmg: 1, r: 1.7, t: 5, back: { k: 'shot', sp: 13, range: 15, r: 0.34, home: 99, thru: 1 } }, { t: '염력 보호막: 10초마다 보호막 500을 얻어요 (최고 레벨 기준)', wsh: 500 / 1.4, wT: 10 });
  f('doom', '닥터둠', 5, '마법사', '주위의 땅에서 초록 에너지가 솟구쳐요. 벽 너머까지 닿아요', 6000 / 1.4, 2.5, 1.9, { k: 'erupt', dmg: 1400 / 1.4, r: 3.8, range: 3.8, t: 0.05 }, 7500, { k: 'incursion', name: '인커전', dmg: 2200 / 1.4, r: 8, t: 1.7 }, { t: '마녀 소환: 1분마다 마녀 한 명을 불러요. 마녀는 상대를 따라가며 마법을 쏴요 (체력 2000, 공격 350, 셋까지)', witch: { hp: 2000 / 1.4, dmg: 350 / 1.4, rate: 1.3, range: 5.5, spd: 2.5, every: 60, max: 3 } });
  const ADM = F.splice(F.findIndex((x) => x.id === 'scarlet')); for (const x of ADM) x.adm = 1;
  const SOON = [].map((id) => F.splice(F.findIndex((x) => x.id === id), 1)[0]); // 아직 안 나온 팡이: 상자·도감·로봇·관리자 어디에도 안 나와요. 낼 때 이 목록에서만 빼면 돼요
  // 자리를 물려준 팡이: 이제 팡팡에는 안 나와요(전략전에는 그대로). 가지고 있던 사람의 레벨·트로피·부품은 SWAP의 새 팡이가 이어받아요
  const SWAP = { cotton: 'comet', compa: 'curls', ruler: 'riza' }, GONE = Object.keys(SWAP).map((id) => F.splice(F.findIndex((x) => x.id === id), 1)[0]);
  const BY = Object.create(null); [...F, ...ADM, ...SOON, ...GONE].forEach((x, i) => { x.i = i; BY[x.id] = x; });
  // 보스 레이드에 나오는 상대. 사람이 고를 수는 없어요 (hp는 1레벨 셋이 싸울 때 기준)
  const CREW = [
    // 보스 레이드의 보스(storm)는 닥터둠, 부하(stormling)는 마녀예요. 관리자의 닥터둠(doom)과는 숫자가 달라요
    // lance 창 한 줄, rain 지구 조각 비.
    { id: 'storm', name: '닥터둠', rar: 5, role: '보스', say: '지구까지 끌어당기는 초록 마법의 지배자', boss: 1, erupt: { r: 1.6, t: 1.1, dmg: 800 }, slam: { r: 3.6, t: 1.2, dmg: 1300, knock: 1.6 }, inc: { r: 6, t: 2.6, dmg: 1800 }, spirit: { k: 'spirits', n: 3, dmg: 150, sp: 6, range: 10, r: 0.34, home: 5, thru: 1, mk: 3, curse: { t: 3, dps: 100 } }, lance: { len: 18, w: 1.2, t: 1.05, gap: 0.5, dmg: 750 }, rain: { n: 8, r: 1.5, t: 1.2, gap: 0.17, dmg: 800 }, beam: { n: 3, tele: 1.1, t: 3.3, w: 0.8, len: 14, spin: 0.6, gap: 0.5, dmg: 520 }, safe: { R: 13, t: 3.1, r: 2, n: 2, dmg: 2300 }, warp: { t: 0.75, r: 3.4, hit: 1, dmg: 1300, knock: 1.6 }, spiral: { n: 12, arms: 4, gap: 0.13, turn: 0.21 },
      big: 1.1, hp: 140000, spd: 1.7, rel: 1, atk: { k: 'shot', dmg: 260, sp: 7, range: 10, r: 0.3 }, need: 1e9, sup: { k: 'shot', dmg: 260, sp: 7, range: 10, r: 0.3 }, gad: [], stars: [] },
    { id: 'stormling', name: '마녀', rar: 0, role: '보스', say: '닥터둠이 부르면 나타나요', hp: 1700, spd: 2.6, rel: 2.2, atk: { k: 'shot', dmg: 170, sp: 8, range: 5, r: 0.2 }, need: 1e9, sup: { k: 'shot', dmg: 170, sp: 8, range: 5, r: 0.2 }, gad: [], stars: [] }
  ];
  // 심연의 암흑: 달의 칼날(MOON)만 써요. 단계마다 쓰는 스킬과 쉬는 시간이 달라요
  CREW.push({ id: 'abyss', name: '심연의 암흑', rar: 5, role: '보스', say: '빛도, 소리도, 달도 삼켜 버린 블랙홀', boss: 1, big: 1.5, hp: 170000, spd: 1.55, rel: 1, atk: { k: 'shot', dmg: 1, sp: 7, range: 10, r: 0.3 }, need: 1e9, sup: { k: 'shot', dmg: 1, sp: 7, range: 10, r: 0.3 }, gad: [], stars: [],
    ph: [
      { hp: 1, gap: 1.35, k: ['crescent', 'twin_chain', 'moon_tide', 'shadow_rift', 'halo_guard', 'moon_rain'] },
      { hp: 0.66, gap: 1, say: '🌘 달이 기울어요! 새로운 칼날이 나타나요', k: ['silver_tail', 'full_flurry', 'moon_tide', 'triple_saw', 'crescent', 'moon_rain', 'shadow_rift', 'halo_guard'] },
      { hp: 0.33, gap: 0.65, say: '🌑 월식이 시작돼요! 끌려가지 않게 도망쳐요', k: ['eclipse', 'silver_tail', 'moon_tide', 'six_fall', 'twin_chain', 'triple_saw', 'full_flurry', 'moon_rain', 'shadow_rift'] }
    ] });
  for (const x of CREW) BY[x.id] = x;
  // 안개 공격: 멀리 겨눌수록 길고 좁은 부채꼴 [거리, 절반 각도(라디안), k]. flour_vfx3d.js의 FAN(k)와 같은 식이에요. k는 다섯 단계 (화면이 미리 만들어 둘 수 있게)
  const mist = (a, len) => { const k = Math.round(Math.max(0, Math.min(1, (len - a.near) / (a.range - a.near))) * 4) / 4; return [a.near + (a.range - a.near) * k, a.h + (a.h2 - a.h) * k, k]; };

  BY.bulb.mag = 1; BY.eraser.guard = 500 / 1.4; BY.eraser.gmax = 2800 / 1.4;
  BY.shibuki.leech = 0.22; BY.shibuki.pas = '일반 공격을 맞히면 체력을 채워요';
  // 하이퍼차지 동안: 체력 +hp, 빠르기 spd배, 공격할 때마다 그쪽으로 step만큼 대쉬(피해 없음, 벽은 못 지나가요)하고 late초 뒤에 던져요
  BY.shibuki.hyp = { hp: 1000, spd: 1.5, late: 0.1, step: { k: 'dash', range: 1.6, sp: 1.6 / 0.15, r: 0, free: 1 }, t: '여우로 변해요! 체력 +1000, 아주 빨라지고, 공격할 때마다 그쪽으로 대쉬해요. 필살기 죽순이 훨씬 빨리, 넓게 돋아요' };

  BY.froggy.pas = '세 번째 공격이 맞으면 가까운 적들이 이어지고, 1초 동안 감전돼요 (모두 640)';
  const LINK = { every: 3, reach: 3.6, max: 4, dmg: 160, ticks: 4, gap: 0.25 }, BLIND = 2.6; // 감전 연결: 몇 번째마다, 이어지는 거리, 몇 명까지, gap초마다 피해 / 상대 연못 안에서 보이는 거리

  // ----- 가젯 · 스타파워 · 기어 · 하이퍼차지 -----
  // 가젯 k: heal 회복 · gdash 돌진(벽도 지나가요) · shield 보호 · speed 빠르기 · reload 장전 · ring 둘레 공격 · hide 숨기 · zone 바닥 · power 세지기 · pull 당기기
  const H = (t, n) => ({ t, k: 'heal', n }), Q = (t, range, dmg) => ({ t, k: 'gdash', range, dmg, sp: 15, r: 0.8 }), D = (t, s, n) => ({ t, k: 'shield', s, n }), V = (t, s, spd) => ({ t, k: 'speed', s, spd }), L = (t) => ({ t, k: 'reload' }), O = (t, r, dmg, o) => ({ t, k: 'ring', r, dmg, ...o }), I = (t, s) => ({ t, k: 'hide', s }), Z = (t, r, s, dps, slow) => ({ t, k: 'zone', r, s, dps, slow }), W = (t, s, m) => ({ t, k: 'power', s, m }), U = (t, r) => ({ t, k: 'pull', r });
  const KIT = { // [가젯1, 가젯2, 스타파워2, 하이퍼차지 이름]
    pencil: [{ t: '자기장 화살: 겨눈 곳에 화살을 꽂아요(300). 2.5초 동안 둘레 3칸의 적을 끌어당기고 조금씩 아프게 해요 (최고 레벨 기준)', k: 'snare', aim: 1, dmg: 300 / 1.4, sp: 15, range: 8, r: 0.3, mk: 14, field: { r: 3, s: 2.5, pull: 3.2, dps: 200 / 1.4 } }, { t: '폭탄 화살통: 5초 동안 폭탄 화살만 나가요', k: 'bombs', s: 5 }, { t: '백발백중: 마지막 화살을 적에게 맞히면 총알 1칸이 바로 차요', last: 1 }, '화살 폭풍 (필살기가 6.5초로 길어지고, 화살을 더 빨리 쏴요)'],
    popcorn: [O('팡!: 둘레를 밀어내요', 2.6, 500, { knock: 1.6 }), H('버터 한 입: 체력 1200 회복', 1200), { t: '바삭바삭: 더 빨리 다시 쏴요', rel: 0.88 }, '초대형 팝콘통'],
    eraser: [{ t: '방패 던지기: 방패를 던져요. 부메랑처럼 돌아오면서 갈 때 500, 올 때 500 피해를 줘요. 벽에 부딪히면 부수지 못하고 바로 돌아와요 (최고 레벨 기준)', k: 'toss', aim: 1, dmg: 500 / 1.4, sp: 13, range: 6.5, r: 0.55, boom: 1, pierce: 1, mk: 9 }, { t: '방패 표식: 4.5칸 안의 적에게 5초 동안 방패 표식을 남겨요. 표식이 있는 적을 때릴 때마다 체력을 600 회복해요 (최고 레벨 기준)', k: 'brand', r: 4.5, s: 5, heal: 600 / 1.4 }, { t: '멈추지 않는 돌격: 돌진이 30% 빨라지고, 땅을 찍을 때 얻는 보호막이 1000에서 1600으로 늘어요 (최고 레벨 기준)', charge: { sp: 1.3, shield: 1600 / 1.4 } }, '무적의 방패 (돌격이 더 세지고, 땅을 더 넓게 찍고, 보호막도 1.5배로 얻어요)'],
    glue: [Z('풀 흘리기: 겨눈 바닥이 끈끈해져요 (톡 누르면 발밑)', 2.4, 4, 160, 0.45), H('풀칠: 체력 1000 회복', 1000), { t: '단단히 붙기: 체력이 늘어요', hp: 1.12 }, '순간접착제'],
    ruler: [W('정밀 조준: 4초 동안 공격이 세져요', 4, 1.3), Q('쓱 밀기: 짧게 미끄러져요', 3.2, 300), { t: '긴 자: 사거리가 길어져요', rng: 1.1 }, '1미터 자'],
    snip: [W('날카롭게: 4초 동안 공격이 세져요', 4, 1.25), O('빙글 가위: 둘레를 베어요', 2.2, 800), { t: '사각사각: 더 빨리 다시 쏴요', rel: 0.88 }, '황금 가위'],
    bung: [H('팥 한 입: 체력 1200 회복', 1200), O('뜨거운 김: 둘레를 밀어내요', 2.6, 500, { knock: 1.6 }), { t: '두 봉지: 필살기를 쓰면 총알이 가득 차요', supAmmo: 1 }, '슈크림 폭탄'],
    splash: [V('물 미끄럼: 3초 동안 빨라져요', 3, 1.35), H('물 한 컵: 체력 1200 회복', 1200), { t: '시원한 바람: 필살기를 쓰면 체력 900 회복', supHeal: 900 }, '큰 파도'],
    quill: [O('탄창 폭발: 총알 3칸을 모두 써서 둘레를 터뜨려요', 3, 1300, { ammo: 3, wait: 0.3, knock: 1 }), { t: '유령 탄환: 4초 동안 일반 공격이 벽을 통과해요', k: 'ghost', s: 4 }, { t: '가벼운 부츠: 더 빨라져요', spd: 1.07 }, '우주 최강 난사'],
    tteok: [{ t: '붙잡아 쿵!: 돌진해서 부딪힌 적을 붙잡아 내려찍어요', k: 'seize', aim: 1, range: 5, sp: 15, r: 0.6, s: 0.6, dmg: 800 }, { t: '벽 뽑아 던지기: 둘레의 벽을 3개까지 뽑아 던져요', k: 'hurl', aim: 1, range: 6.5, n: 3, near: 2.8, dmg: 400, r: 1.3, up: 0.35, fly: 0.6 }, { t: '끓는 분노: 때리거나 맞으면 분노가 차서 세지지만, 조종하기 어려워져요', rage: { dmg: 0.4, brk: 0.6, cool: 0.2, sway: 0.75, miss: 0.45 } }, '감마 대폭발'],
    horn: [O('빵!: 둘레를 크게 밀어내요', 3, 350, { knock: 2.2 }), V('행진곡: 3초 동안 빨라져요', 3, 1.35), { t: '우렁차게: 공격이 세져요', dmg: 1.08 }, '오케스트라'],
    stapler: [L('철침 갈기: 총알을 바로 모두 채워요'), Q('찰칵 구르기: 짧게 굴러가요', 3.2, 300), { t: '긴 철침: 사거리가 길어져요', rng: 1.1 }, '왕 호치키스'],
    magnet: [{ t: '긴급 환복: 바로 다른 수트로 갈아입어요. 벗은 수트의 효과도 그대로 나와요', k: 'swap', dmg: 1 }, { t: '꼬마 수트: 레이저를 쏘는 작은 수트를 불러요. 12초 동안 따라다녀요 (체력 2500, 공격 450, 최고 레벨 기준)', k: 'drone', hp: 2500 / 1.4, dmg: 450 / 1.4, rate: 0.9, range: 6, spd: 3.4, s: 12 }, { t: '보조 배터리: 필살기가 빨리 차요', sup: 1.2 }, '오버클럭'],
    cotton: [H('솜사탕 한 입: 체력 1200 회복', 1200), Z('구름 깔기: 겨눈 바닥에 구름을 깔아 상대를 느리게 해요 (톡 누르면 발밑)', 2.8, 4, 100, 0.45), { t: '폭신폭신: 체력이 늘어요', hp: 1.12 }, '무지개 솜사탕'],
    compa: [Q('콕 돌진: 벽을 지나 돌진해요', 3.6, 500), D('둥근 방패: 2초 동안 덜 아파요', 2, 0.5), { t: '돌고 돌기: 때리면 체력을 조금 채워요', leech: 0.1 }, '원의 달인'],
    froggy: [Q('폴짝: 벽을 넘어 뛰어요', 3.6, 400), W('과충전: 4초 동안 공격이 세져요', 4, 1.25), { t: '미끌미끌: 필살기를 쓰면 체력 1200 회복', supHeal: 1200 }, '천둥 연못'],
    ink: [{ t: '차원문: 내 앞과 겨눈 자리(최대 5칸)에 문을 하나씩 열어요. 4.5초 동안 나와 우리 편이 한쪽으로 들어가면 다른 쪽으로 나와요. 벽 너머도 돼요', k: 'gate', aim: 1, range: 5, near: 1.2, r: 0.7, wait: 0.45, s: 4.5 }, { t: '되돌림 마법진: 2.6초 동안 앞에서 날아오는 총알을 삼켜요. 끝나면 삼킨 피해의 60%를 룬 탄환으로 되돌려 쏴요', k: 'mirror', s: 2.6, r: 1.45, back: 0.6, max: 5, gap: 0.12, shot: { k: 'shot', dmg: 0, sp: 13, range: 8, r: 0.4, mk: 25 } }, { t: '수호 룬: 일반 공격으로 적을 맞히면 룬이 하나씩 생겨 몸 둘레를 돌아요(최대 3개). 맞을 때 하나씩 깨지면서 그 피해를 30% 줄여 줘요', orbs: { max: 3, cut: 0.3, min: 200 } }, '천지개벽 (필살기가 20% 더 넓고 25% 더 아파요)'],
    bulb: [{ t: '번개 부채: 겨눈 쪽 부채꼴로 번개를 쏴요(1000). 맞은 적은 2.5초 동안 40% 느려져요 (최고 레벨 기준)', k: 'fan', aim: 1, dmg: 1000 / 1.4, range: 5.5, ang: 70, wait: 0.2, slow: 0.4, slowT: 2.5 }, { t: '먹구름: 겨눈 곳에 5초 동안 먹구름을 불러요. 구름 아래의 적은 번개를 맞아 계속 아프고(0.5초에 250), 35% 느려져요 (최고 레벨 기준)', k: 'cloud', aim: 1, range: 6.5, r: 2.6, s: 5, dps: 500 / 1.4, slow: 0.35 }, { t: '감전 도끼: 일반 공격에 맞은 적이 1.5초 동안 감전돼요. 모두 450 피해를 받고 20% 느려져요. 폭풍 동안의 번개도 감전시켜요 (최고 레벨 기준)', zap: { dmg: 450 / 1.4, n: 6, slow: 0.2 } }, '천둥의 왕 (필살기가 8초로 길어지고, 번개가 더 세고 넓게 내려쳐요)'],
    shadow: [I('밤의 장막: 3.5초 동안 모습을 감춰요. 공격하면 풀려요', 3.5), { t: '참격 폭주: 5초 동안 25% 빨라지고, 일반 공격이 대쉬 대신 날아가는 참격으로 바뀌어요. 참격은 적을 뚫고 지나가요(1300) (최고 레벨 기준)', k: 'claws', s: 5, spd: 1.25, atk: { k: 'shot', dmg: 1300 / 1.4, sp: 13, range: 6.8, r: 0.8, pierce: 1, mk: 7, own: 1 } }, { t: '사냥 본능: 상대를 쓰러뜨리면 체력 1500 회복', kill: 1500 }, '한밤의 포효'],
    comet: [{ t: '꼬마 블랙홀: 블랙홀을 던져요. 떨어진 자리에서 2.4초 동안 2.6칸 안의 적을 끌어당기고 0.5초마다 아프게 해요(300) (최고 레벨 기준)', k: 'gravity', aim: 1, range: 7, fly: 0.45, r: 2.6, s: 2.4, dps: 600 / 1.4, pull: 3.4 }, { t: '행성 고리: 3초 동안 고리가 돌며 모든 공격을 막아요. 날아온 공격은 절반의 피해로 쏜 쪽에 튕겨 보내요', k: 'orbit', s: 3, r: 1.6, back: 0.5 }, { t: '별똥 불꽃: 초신성 빛줄기 옆 1칸 안에 있는 적에게도 불꽃이 튀어요. 0.3초마다 400, 최대 3번 (최고 레벨 기준)', spark: { r: 1, dmg: 400 / 1.4, gap: 0.3, max: 3 } }, '별자리 천문대 (필살기가 천문대로 바뀌어요. 4.5칸 안의 적을 별자리로 묶어 2000 피해를 주고 1.5초 동안 멈춰요)'],
    tick: [{ t: '허무의 찜기: 만두 찜기를 던져 적을 3초 동안 가둬요. 갇힌 적은 움직이지 못하고, 다치지도 회복하지도 않아요', k: 'steam', aim: 1, range: 6.5, r: 1.3, wait: 0.25, s: 3 }, { t: '허무의 안개: 넓게 안개를 뿌려 적을 밀쳐내요(400). 4.5초 동안 안개 속의 적은 계속 아프고(1초에 300), 느려지고, 앞이 잘 안 보여요 (최고 레벨 기준)', k: 'haze', r: 5.2, s: 4.5, dmg: 400 / 1.4, dps: 300 / 1.4, slow: 0.35, knock: 1.5 }, { t: '맑은 밀가루: 공격이 우리 편에게 닿으면 멈춤, 느려짐, 묶임 같은 나쁜 효과를 모두 없애 줘요', cleanse: 1 }, '만물의 허무'],
    book: [{ t: '얼어붙은 바다: 파도로 적을 끌어들이며(500) 1.2초 동안 얼어붙어요. 얼음 속에서는 무적이고, 깨질 때 둘레를 밀쳐내요(800) (최고 레벨 기준)', k: 'freeze', s: 1.2, r: 4.6, dps: 500 / 1.4, slow: 0.25, pull: 3.4, r2: 3.2, dmg: 800 / 1.4, knock: 1.7 }, { t: '얼음 벽: 칼로 5초 동안 얼음 벽을 세워요. 부딪힌 적은 아프고(600), 튕겨 나가고, 느려져요. 상대 총알도 막아요 (최고 레벨 기준)', k: 'icewall', aim: 1, range: 4.5, at: 1.9, w: 5, s: 5, dmg: 600 / 1.4, slow: 0.4, knock: 1.3 }, { t: '바다의 진주: 맵에 내 진주가 나와요. 먹으면 물이 가득 차요 (9초마다, 최대 2개)', pearl: { every: 9, max: 2 } }, '끝없는 바다'],
    bang: [{ t: '고리 던지기: 맞은 상대를 1.5초 동안 묶어요. 묶이면 움직이거나 대쉬할 수 없어요 (최고 레벨에서 피해 250)', k: 'bind', aim: 1, dmg: 250 / 1.4, range: 7, sp: 13, r: 0.5, root: 1.5 }, { t: '태풍 부르기: 5초 동안 도는 태풍을 불러요. 안에 든 상대는 빨려 들고, 느려지고, 계속 아파요', k: 'typhoon', aim: 1, range: 5, r: 2.4, s: 5, dps: 170, slow: 0.2, pull: 1 }, { t: '큰 폭탄: 필살기가 터지는 범위가 15% 넓어지고, 변신이 3초 길어져요', supR: 1.15, supT: 3 }, '연쇄 폭발'],
    curls: [{ t: '불화살: 활을 당겨 불화살을 쏴요(400). 어디든 닿으면 크게 터져서 2.6칸 안의 적이 모두 아파요(1400) (최고 레벨 기준)', k: 'arrow', aim: 1, wait: 0.25, dmg: 400 / 1.4, sp: 15, range: 8.5, r: 0.35, mk: 8, blast: { dmg: 1400 / 1.4, r: 2.6, knock: 0.8 } }, { t: '붉은 한 모금: 피를 마시고 5초 동안 35% 빨라지고 공격이 35% 세져요', k: 'blood', wait: 0.6, s: 5, m: 1.35, spd: 1.35 }, { t: '큰 참격: 세 번째 공격의 참격이 60% 커져요', cut: 1.6 }, '끝없는 참격'],
    silent: [{ t: '침묵의 심판: 검을 땅에 꽂아 2.7칸의 침묵의 공간을 만들어요. 꽂는 순간 안에 있던 적은 1.2초 동안 멈추고, 2초 동안 0.5초마다 아파요(250) (최고 레벨 기준)', k: 'hush', r: 2.7, plant: 0.22, s: 2, dps: 500 / 1.4, stun: 1.2 }, { t: '카타콤의 분노: 2.5칸 안에 검은 기운이 하늘에서 세 번 쏟아져요(450씩). 맞은 적은 3초 동안 35% 느려지고, 공격이 40% 천천히 다시 차요 (최고 레벨 기준)', k: 'inkfall', aim: 1, range: 6.5, r: 2.5, s: 1.9, at: 0.5, gap: 0.4, n: 3, dmg: 450 / 1.4, ink: { t: 3, slow: 0.35, lag: 0.4 } }, { t: '갈라진 하늘: 검은 달이 다 물들면 공간까지 베어져요. 차원의 균열이 벌어지며 안에 있는 적에게 1000 피해를 줘요 (최고 레벨 기준)', rift: { dmg: 1000 / 1.4 } }, '붉은 달 (필살기가 붉은 달로 바뀌어요. 6칸 안의 적을 사슬로 묶고, 달이 갈라질 때 함께 갈라서 3000 피해를 줘요. 남은 공격도 절반이 돼요)'],
    riza: [{ t: '고무줄 점프: 8칸 안의 벽을 겨누면 팔을 뻗어 붙잡고 그 앞으로 날아가요. 중간에 있는 벽은 뛰어넘어요. 겨눈 곳에 벽이 있어야 해요', k: 'sling', aim: 1, range: 8 }, { t: '고무 난타: 팔을 길게 늘려서 1.5초 동안 앞쪽 3.6칸을 마구 때려요. 다 맞으면 2600 피해를 주고, 마지막 두 방은 밀쳐내요 (최고 레벨 기준)', k: 'flurry', aim: 1, range: 3.6, w: 1.5, n: 26, dmg: 80 / 1.4, last: 340 / 1.4, knock: 0.9 }, { t: '길이 조절: 일반 공격을 겨눌 때 끄는 길이로 3.2칸부터 6.4칸까지 팔 길이를 정해요. 짧을수록 아프고(최대 1690), 길수록 약해요(최소 910) (최고 레벨 기준)', rng: 4 / 3, slide: { min: 3.2, max: 6.4, near: 1.3, far: 0.7 } }, '왕고무 팔'],
    haku: [{ t: '순보: 겨눈 쪽으로 3.5칸을 순식간에 파고들어요. 벽 앞에서는 멈춰요. 도착한 뒤 2초 안에 때리면 바로 돌려차기가 나가요', k: 'shift', aim: 1, range: 3.5, r: 0.5, s: 2 }, { t: '눈꽃 반격: 0.8초 동안 자세를 잡아요. 그동안은 움직이거나 공격할 수 없어요. 처음 맞은 공격을 피해 없이 막고, 3칸 안의 적에게 1500 피해를 주면서 밀쳐내요 (최고 레벨 기준)', k: 'stance', s: 0.8, r: 3, dmg: 1500 / 1.4, knock: 0.83 }, { t: '끝없는 단련: 정권, 쌍권, 돌려차기를 같은 적에게 모두 맞히면 체력을 900 회복해요. 필살기가 끝나면 맞힌 적 한 명마다 600씩 회복해요 (최고 레벨 기준)', train: { trio: 900 / 1.4, each: 600 / 1.4 } }, '한계 돌파 (필살기가 20% 더 넓고 25% 더 아파요. 쓰는 동안 받는 피해도 40% 줄어요)'],
    magnes: [{ t: '분쇄 자기장: 1.25초 동안 둘레 4.2칸 안에 들어온 상대 공격을 모두 공중에 멈추고, 하나씩 갈아서 없애요. 총알도, 던진 것도 다 부서져요', k: 'grind', r: 4.2, s: 1.25, shred: 0.36 }, { t: '무기 조종: 4.2칸 안에서 쇠 무기를 든 상대를 2.8초 동안 조종해요. 조종당하면 자기 편을 공격해요. 가까이에 쇠 무기를 든 상대가 있어야 해요', k: 'puppet', r: 4.2, s: 2.8, wait: 0.15 }, { t: '찌그러뜨리기: 쇠로 된 상대를 맞히면 띄우는 대신 세 번 짓눌러 우그러뜨려요. 피해를 모두 2200 주고, 우그러지는 동안과 그 뒤 2초 동안 공격하지 못하게 해요 (최고 레벨 기준)', crush: { dmg: 2200 / 1.4, wait: 1.35, s: 2, hits: [[0.28, 0.4], [0.54, 0.25], [0.8, 0.35]] } }, '자석 폭풍'],
    namu: [{ t: '천년의 숨결: 꿈, 바다, 불, 바람, 얼음의 힘이 섞인 자연의 레이저를 쏴요. 8.5칸 안의 적을 뚫고 벽도 지나가요. 다섯 힘이 차례로 맞아서 모두 2600 피해를 주고, 마지막 얼음에 맞으면 느려져요 (최고 레벨 기준)', k: 'breath', aim: 1, range: 8.5, w: 1.2, n: 5, dmg: 520 / 1.4, fire: 0.42, gap: 0.15, life: 1.55, slow: 0.35 }, { t: '천년의 고목: 겨눈 자리에 9초 동안 체력 4200짜리 고목을 세워요. 상대 총알을 막아 주고, 2.8칸 안의 우리 편은 1초마다 400씩 회복해요. 우리 편이 맞는 피해의 40%도 대신 받아요. 체력이 다하면 부서져요 (최고 레벨 기준)', k: 'tree', r: 2.8, range: 2.8, hp: 4200 / 1.4, s: 9, rate: 0.5, healr: 200 / 1.4, take: 0.4 }, { t: '고목의 축복: 필살기를 쓰면 6칸 안의 우리 편에게 4초 동안 고목의 생명력 방어막을 줘요. 피해를 1800까지 막아요 (최고 레벨 기준)', sap: { n: 1800 / 1.4, s: 4 } }, '세계수의 부름 (필살기가 더 넓어지고 에너지파가 한 번 더 와요)'],
    shibuki: [{ ...H('유부초밥 먹기: 총알 1칸을 써서 체력 회복 (최고 레벨에서 1000)', 1000), ammo: 1 }, { ...Q('여우 돌진: 벽을 부수며 짧게 돌진해요 (최고 레벨에서 피해 518)', 3, 518), k: 'bdash', brk: 1 }, { t: '딸기 모으기: 맵에 내 딸기가 나와요. 하나마다 체력 +100, 일반 공격 +100, 필살기 +0.4초 (최대 5개, 쓰러지면 처음부터)', berry: { hp: 100, dmg: 100, t: 0.4 } }, '죽순 숲']
  };
  BY.shadow.meter = 5200 / 1.4;
  // 쇠붙이(매그네스): body = 몸이나 갑옷이 쇠라서 띄울 수 있어요, arm = 쇠 무기를 들어서 조종할 수 있어요. 공격에 fe가 있으면 날아가는 쇠라서 붙잡혀요
  for (const id of ['magnet', 'eraser', 'stapler', 'snip', 'bulb', 'shadow']) BY[id].metal = { body: 1, arm: 1 }; BY.doom.metal = { body: 1 }; BY.quill.metal = BY.silent.metal = { arm: 1 };
  // 사이보그맨의 수트. atk 그 수트의 공격(rel 다시 채우는 시간) · out 그 수트를 벗을 때 · use 로봇이 갈아입는 거리
  //   cleave 앞으로 곧게 내려베기(w 너비) · hammer 앞쪽 at칸을 내려찍기 · out.k: blast 남은 수트가 터져요, rain 로켓이 쏟아져요, burst 둘레로 에너지, ram 벗은 수트가 달려들어 싸워요
  BY.magnet.modes = [
    { name: '레이저 모드', ic: '🔷', hp: 7400 / 1.4, atk: BY.magnet.atk, use: 3, out: { k: 'blast', dmg: 2600 / 1.4, r: 3, wait: 0.7, knock: 1, brk: 1 } },
    { name: '로켓 모드', ic: '🚀', hp: 5600 / 1.4, atk: { k: 'shot', own: 1, dmg: 0, sp: 12, range: 9.8, r: 0.3, rel: 2.8, mk: 21, blast: { dmg: 2000 / 1.4, r: 1.6 } }, use: 5, out: { k: 'rain', dmg: 800 / 1.4, r: 1.5, n: 12, wait: 0.95, gap: 0.12, far: 5 } },
    { name: '에너지 블레이드 모드', ic: '⚔️', hp: 6500 / 1.4, atk: { k: 'cleave', own: 1, dmg: 1700 / 1.4, range: 5.2, w: 1.5, wait: 0.22, rel: 1.2 }, use: 3.4, out: { k: 'burst', dmg: 1800 / 1.4, r: 4, wait: 0.22, knock: 1.2 } },
    { name: '해머 모드', ic: '🔨', hp: 8000 / 1.4, atk: { k: 'hammer', own: 1, dmg: 1800 / 1.4, range: 3.3, at: 1.9, r: 1.4, wait: 0.34, rest: 0.53, rel: 1.75, stun: 0.5 }, use: 7, out: { k: 'ram', hp: 4000 / 1.4, dmg: 800 / 1.4, rate: 0.7, range: 1.5, spd: 4.6, s: 6 } }
  ];
  for (const x of [...F, ...SOON, ...GONE]) { const [a, b, s, h] = KIT[x.id]; x.gad = [a, b]; x.stars = [x.star, s]; x.hyper = h; }
  for (const a of [BY.quill.atk, BY.quill.sup, BY.snip.atk, BY.snip.sup, BY.stapler.atk, BY.stapler.sup, BY.bulb.atk, BY.pencil.atk, BY.pencil.gad[0], BY.eraser.gad[0], BY.magnet.modes[1].atk]) a.fe = 1;
  Object.assign(BY.scarlet, { stars: [BY.scarlet.star], hyper: '혼돈의 마법', gad: [{ t: '염력 내려찍기: 가까운 적을 밀쳐내고(500), 들어올렸다가 내려찍어요(900). 가까이에 적이 있어야 해요 (최고 레벨 기준)', k: 'lift', r: 3.4, dmg: 500 / 1.4, slam: 900 / 1.4, knock: 1.1, wait: 0.3, s: 0.95 }] });
  Object.assign(BY.doom, { stars: [BY.doom.star, { t: '생명 흡수: 공격이 맞을 때마다 준 피해의 25%만큼 체력을 빼앗아요', leech: 0.25 }], hyper: '둠의 심판', gad: [
    { t: '악령 쏘기: 악령 셋이 적을 쫓아가요(200씩). 맞으면 4초 동안 계속 아프고(800) 앞이 잘 안 보여요 (최고 레벨 기준)', k: 'spirits', aim: 1, n: 3, dmg: 200 / 1.4, sp: 7.5, range: 10, r: 0.34, home: 7, thru: 1, mk: 3, curse: { t: 4, dps: 200 / 1.4 } },
    { t: '악령 방패: 3초 동안 악령들이 내 둘레를 돌며 상대의 공격을 모두 막아요', k: 'ward', s: 3 }] });
  // 물 위를 걷는 팡이(swim). wat = 물 위에서 바뀌는 일반 공격
  BY.froggy.swim = BY.book.swim = 1; BY.froggy.wat = BY.froggy.sup.atk; BY.book.wat = { k: 'shot', wave: 1, mk: 5, dmg: 1450 / 1.4, sp: 9, range: 7, r: 0.9, pierce: 1, knock: 0.5, rel: 1.4 };
  // 빠르기와 재장전은 다섯 단계예요. 같은 단계라도 팡이마다 조금씩 달라요
  const TIER = ['매우 느림', '느림', '보통', '빠름', '매우 빠름'], spdTier = (v) => (v < 2.45 ? 0 : v < 2.8 ? 1 : v < 3.2 ? 2 : v < 3.6 ? 3 : 4), relTier = (v) => (v > 2.1 ? 0 : v > 1.85 ? 1 : v > 1.45 ? 2 : v > 1.15 ? 3 : 4);
  { // 시부키 숫자는 최고 레벨(9레벨 = 1.4배) 기준으로 적었어요. 1레벨 값으로 바꿔 둬요
    const x = BY.shibuki, M = 1 + (9 - 1) * 0.05; x.hp /= M; for (const a of [x.atk, x.atk.split, x.sup, x.gad[1]]) a.dmg /= M; x.gad[0].n /= M; x.stars[1].berry.dmg /= M;
  }
  const GEAR = [['spd', '👟', '빠르기 기어', '풀숲에서 20% 빨라져요'], ['pow', '💪', '힘 기어', '체력이 절반보다 적으면 공격이 15% 세져요'], ['shd', '🛡️', '보호막 기어', '피해 900을 막는 보호막. 10초 동안 안 맞으면 다시 생겨요'], ['heal', '💚', '회복 기어', '저절로 차는 체력이 50% 늘어요'], ['rel', '🔄', '장전 기어', '12% 빨리 다시 쏴요'], ['eye', '👁️', '눈 기어', '맞힌 상대가 2.5초 동안 숨지 못해요']].map(([id, ic, name, t]) => ({ id, ic, name, t }));
  const PART = { g: { name: '가젯', lv: 4, coin: 100, n: 2 }, r: { name: '기어', lv: 6, coin: 80, n: GEAR.length }, s: { name: '스타파워', lv: 7, coin: 200, n: 2 }, h: { name: '하이퍼차지', lv: 9, coin: 400, n: 1 } };
  const GADCD = 16, HYPT = 6; // 가젯 다시 쓰기까지, 하이퍼차지 시간(초)
  const slots = (lv) => (lv >= 8 ? 2 : lv >= PART.r.lv ? 1 : 0);
  const owns = (o, k, i, all) => !!all || ((k === 'g' || k === 's') && i === 0) || ((o.own && o.own[k]) || []).includes(i);
  // 지금 끼고 있는 것. all = 운영자 (레벨과 상관없이 다 써요)
  function kitOf(o, all) { const lv = all ? 9 : o.lv, u = o.use || {}, one = (k) => (lv < PART[k].lv ? -1 : owns(o, k, u[k] || 0, all) ? u[k] || 0 : 0); return { g: one('g'), s: one('s'), r: (u.r || []).filter((i) => owns(o, 'r', i, all)).slice(0, slots(lv)).map((i) => GEAR[i].id), h: lv >= PART.h.lv && owns(o, 'h', 0, all) ? 1 : 0 }; }
  function botKit(lv, rnd) { const c = () => Math.floor(rnd() * 2), a = Math.floor(rnd() * GEAR.length); return { g: lv >= PART.g.lv ? c() : -1, s: lv >= PART.s.lv ? c() : -1, r: [a, (a + 2) % GEAR.length].slice(0, slots(lv)).map((i) => GEAR[i].id), h: lv >= PART.h.lv ? 1 : 0 }; }
  function hyperSup(a) { const c = { ...a }, up = (k, m) => { if (c[k]) c[k] *= m; }; up('dmg', 1.25); up('dps', 1.25); up('heal', 1.3); up('healr', 1.3); up('hp', 1.4); up('r', 1.2); if (c.n > 1) c.n = Math.ceil(c.n * 1.4); if (c.burst > 1) c.burst = Math.ceil(c.burst * 1.4); if (c.k === 'hide' || c.k === 'spin') c.t *= 1.3; if (c.k === 'arms') c.t += 1; if (c.k === 'barrage') { c.last *= 1.25; c.range *= 1.2; c.w *= 1.2; c.cut = 0.4; c.snow = { ...a.snow, r: a.snow.r * 1.2 }; c.ice = { ...a.ice, dmg: a.ice.dmg * 1.25, range: a.ice.range * 1.2, w: a.ice.w * 1.2 }; } if (c.k === 'storm') { c.t = 8; c.atk = { ...a.atk, dmg: a.atk.dmg * 1.15, r: a.atk.r * 1.15 }; } if (c.k === 'quiver') { c.t = 6.5; c.cool = 0.3; } if (c.k === 'shrine') c.end = { dmg: a.end.dmg * 1.25 }; if (c.k === 'tide') { c.trail *= 1.25; c.end = { ...a.end, dmg: a.end.dmg * 1.25, r: a.end.r * 1.15 }; } if (c.k === 'grove') { c.dmg = a.dmg; c.w = 5.2; c.range = 9.4; c.fast = 1; } if (c.slam) { c.r = a.r; c.slam = { ...a.slam, dmg: a.slam.dmg * 1.25, r: a.slam.r * 1.25, shield: a.slam.shield * 1.5 }; } if (c.k === 'scrap') c.range = 7.4; if (c.full) { c.full *= 1.25; c.far *= 1.2; } if (c.roar) c.roar = { ...a.roar, dmg: a.roar.dmg * 1.25, r: a.roar.r * 1.2 }; return c; }
  // 분노한 몸의 휘청거림: 입력 번호로만 정해져서 화면과 서버가 똑같이 흔들려요
  function sway(x, y, n, rage, k) { const a = k * rage ** 1.4 * (Math.sin(n * 0.17) + 0.6 * Math.sin(n * 0.41 + 1)), c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }

  // ----- 레벨 -----
  const MAXLV = 9, STARLV = 7; // 7레벨이 되면 스타파워가 열려요
  const UP = [[20, 20], [30, 35], [50, 75], [80, 140], [130, 290], [210, 480], [340, 800], [550, 1250]].map(([pp, coin]) => ({ pp, coin }));
  function statOf(x, lv, kit) { kit = kit || kitOf({ lv }); const k = 1 + (lv - 1) * 0.05, s = x.stars[kit.s] || {}; return { hp: Math.round(x.hp * k * (s.hp || 1)), dmg: k * (s.dmg || 1), spd: x.spd * (s.spd || 1), rel: x.rel * (s.rel || 1) * (kit.r.includes('rel') ? 0.88 : 1), rng: s.rng || 1, sup: s.sup || 1, leech: (x.leech || 0) + (s.leech || 0), st: s }; }

  // 팡이마다 트로피로 오르는 랭크 (1~35)
  const RANKS = [0, 10, 20, 30, 40, 60, 80, 100, 120, 140, 160, 180, 220, 260, 300, 340, 380, 420, 460, 500, 550, 600, 650, 700, 750, 800, 850, 900, 950, 1000, 1050, 1100, 1150, 1200, 1250];
  const rankOf = (tr) => RANKS.filter((n) => tr >= n).length;

  // ----- 상자 (플레이로만 얻어요. 돈으로는 못 사요) -----
  const BOX = { s: { name: '팡 상자', rolls: 1, tok: 100 }, b: { name: '큰 상자', rolls: 3, star: 3 }, m: { name: '왕 상자', rolls: 10 } };
  const ODDS = [0, 0.045, 0.022, 0.012, 0.006, 0.003]; // 한 번 뽑을 때 등급별로 새 팡이가 나올 확률
  const PITY = 25; // 이만큼 새 팡이가 없으면 다음 뽑기에서는 꼭 나와요
  const DAYTOK = 800, TOK = { win: 45, draw: 32, lose: 20 }, survTok = (rank, teams) => Math.round(52 - (rank - 1) / (teams - 1) * 36);
  const rare = (x) => (x.id === 'bang' ? 0.3 : 1); // 레제는 전설 중에서도 제일 드물어요
  const pick = (l, rnd) => { let s = rnd() * l.reduce((a, x) => a + rare(x), 0); return l.find((x) => (s -= rare(x)) < 0) || l[0]; };
  // 빌린 팡이(lend)는 내 것이 아니에요. grant: 진짜 내 팡이로 만들기 (빌려 쓰던 레벨과 트로피는 이어져요)
  const own = (p, id) => !!(Object.hasOwn(p.f, id) && !p.f[id].lend), grant = (p, id) => { if (p.f[id]) delete p.f[id].lend; else { p.f[id] = (p.kept && p.kept[id]) || { lv: 1, pp: 0, tr: 0 }; if (p.kept) delete p.kept[id]; } };
  function swap(p) { // 솜사 → 별하, 콤파 → 컬스, 자로 → 리자. 둘 다 있으면 합쳐요: 레벨은 높은 쪽, 트로피와 파워 포인트는 더하고, 낮은 쪽에 쓴 코인은 돌려줘요
    for (const [a, b] of Object.entries(SWAP)) {
      for (const k of ['f', 'kept']) {
        const x = p[k] && Object.hasOwn(p[k], a) && p[k][a]; if (!x) continue; delete p[k][a]; const lent = k === 'kept' || !!x.lend; delete x.lend; const box = p.f[b] || !lent ? p.f : (p.kept = p.kept || {}), y = box[b] || (box === p.f && p.kept && p.kept[b]) || null; if (box === p.f && p.kept) delete p.kept[b];
        if (!y) { box[b] = x; continue; } const [hi, lo] = x.lv > y.lv ? [x, y] : [y, x], own = {}; for (const o of [x, y]) for (const g in o.own || {}) own[g] = [...new Set([...(own[g] || []), ...o.own[g]])];
        const n = { ...hi, tr: x.tr + y.tr, pp: 0 }; if (Object.keys(own).length) n.own = own; n.pp = Math.min(ppLeft(n), hi.pp + lo.pp + UP.slice(0, lo.lv - 1).reduce((s, u) => s + u.pp, 0)); if (y.lend && lent) n.lend = 1; else delete n.lend; p.coins += UP.slice(0, lo.lv - 1).reduce((s, u) => s + u.coin, 0); box[b] = n;
      }
      if (p.sel === a) p.sel = Object.hasOwn(p.f, b) ? b : 'pencil';
    }
    return p;
  }
  const oddsOf = (p, id) => { const x = BY[id], l = F.filter((y) => y.rar === x.rar && !own(p, y.id)); return own(p, id) ? 0 : ODDS[x.rar] * rare(x) / l.reduce((a, y) => a + rare(y), 0); };
  function roll(p, k, rnd) { // 가진 것(p.f)을 바꾸고 나온 것 목록을 돌려줘요
    const out = [];
    for (let q = 0; q < BOX[k].rolls; q++) {
      const left = (r) => F.filter((x) => x.rar === r && !own(p, x.id));
      let r = rnd(), got = null; const tiers = [5, 4, 3, 2, 1].filter((t) => left(t).length);
      for (const t of tiers) { if (r < ODDS[t]) { got = t; break; } r -= ODDS[t]; }
      if (got == null && tiers.length && (p.dry || 0) >= PITY) { let s = rnd() * tiers.reduce((a, t) => a + ODDS[t], 0); got = tiers[tiers.length - 1]; for (const t of tiers) { if (s < ODDS[t]) { got = t; break; } s -= ODDS[t]; } }
      if (got != null) { const l = left(got), x = pick(l, rnd); grant(p, x.id); p.dry = 0; out.push({ k: 'f', f: x.id }); } else if (tiers.length) p.dry = (p.dry || 0) + 1;
      const c = 12 + Math.floor(rnd() * 24); p.coins += c; out.push({ k: 'c', n: c });
      const need = F.filter((x) => p.f[x.id] && p.f[x.id].lv < MAXLV && p.f[x.id].pp < ppLeft(p.f[x.id]));
      if (need.length) { const x = need[Math.floor(rnd() * need.length)], n = 8 + Math.floor(rnd() * 16); p.f[x.id].pp += n; out.push({ k: 'p', f: x.id, n }); } else { p.coins += 20; out.push({ k: 'c', n: 20 }); }
    }
    return out;
  }
  const ppLeft = (o) => UP.slice(o.lv - 1).reduce((a, u) => a + u.pp, 0);

  // ----- 트로피 길 -----
  const ROAD = [[5, 'c', 50], [10, 'f', 'popcorn'], [25, 's', 1], [40, 'f', 'eraser'], [60, 'b', 1], [85, 'f', 'glue'], [115, 'c', 100], [150, 'b', 1], [190, 'f', 'riza'], [240, 'm', 1], [300, 'c', 150], [360, 'b', 2], [430, 'b', 2], [500, 'm', 1], [600, 'c', 250], [700, 'b', 3], [800, 'm', 1], [1000, 'm', 2], [1250, 'c', 500], [1500, 'm', 2], [2000, 'm', 3], [2500, 'm', 3], [3000, 'm', 5]].map(([at, k, v]) => ({ at, k, v }));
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
    ko: { name: '녹아웃', ic: '🥊', team: 3, time: 460, ko: 1, how: '쓰러지면 그 라운드에는 다시 못 나와요. 상대 셋을 모두 쓰러뜨리면 한 라운드! 두 라운드를 먼저 따면 이겨요. 오래 끌면 보라 안개가 와요', th: 2 },
    solo: { name: '혼자 살아남기', ic: '👑', team: 1, teams: 10, time: 240, how: '10명 중 마지막까지 살아남아요. 상자를 부수면 힘 조각이 나와요. 보라 안개를 조심!', th: 4 },
    duo: { name: '둘이 살아남기', ic: '👯', team: 2, teams: 5, time: 240, how: '둘이 한 팀! 짝이 살아 있으면 15초 뒤에 다시 나와요', th: 4 }
  };
  for (const k in MODES) { MODES[k].id = k; MODES[k].teams = MODES[k].teams || 2; MODES[k].n = MODES[k].team * MODES[k].teams; MODES[k].surv = MODES[k].team < 3; }
  // 보스 레이드는 서로 싸우는 모드가 아니라서 모드 목록(퀘스트, 친선 전투)을 훑을 때는 안 나와요
  Object.defineProperty(MODES, 'raid', { value: { id: 'raid', raid: 1, name: '보스 레이드', ic: '🦹', team: 3, teams: 1, n: 3, surv: false, time: 180, th: 3, how: '셋이 닥터둠을 쓰러뜨려요. 빨간 표시는 피하고, 셋이 한꺼번에 쓰러지면 져요. 다른 지구가 부딪히기 전에 끝내야 해요!' } });
  // 레이드 난이도: hp 보스 체력, dmg 피해, gap 공격 사이 시간, time 두 지구가 부딪힐 때까지
  const RAID = { DEF: 1, cut: 9.8, LV: [
    { name: '하', how: '처음이라면 여기부터! 공격이 약하고 느려요 · 공격 6가지', hp: 0.6, dmg: 0.7, gap: 1.3, time: 180, k: ['fan', 'bolt', 'slam', 'spiral', 'bolt', 'ring'] },
    { name: '중', how: '빛의 창, 도는 광선, 지구 조각 비까지 · 공격 10가지', hp: 1, dmg: 1, gap: 1, time: 180, k: ['fan', 'bolt', 'lance', 'slam', 'spiral', 'spirit', 'beam', 'ring', 'rain'] },
    { name: '상', how: '튼튼하고 아파요. 순간이동에 모두 터지기까지 · 공격 12가지', hp: 1.3, dmg: 1.25, gap: 0.85, time: 180, k: ['fan', 'lance', 'warp', 'bolt', 'beam', 'spirit', 'slam', 'safe', 'rain', 'spiral', 'ring'] },
    { name: '심연', boss: 'abyss', how: '모든 것을 삼키는 블랙홀이에요. 달의 칼날 11가지를 피하고, 체력이 줄수록 거세지는 공격을 버텨요. 아주 어려워요!', hp: 1.3, dmg: 1.3, gap: 1, time: 240 }
  ] };
  RAID.ABYSS = 3; // 심연의 암흑은 레이드 난이도 목록의 네 번째 칸을 써요. 줄 서기와 파티가 레이드와 똑같이 돼요
  // ----- 심연의 암흑의 스킬 11가지 (그림은 moon_vfx3d.js의 같은 이름) -----
  // s 크기, w 예고 시간, d 이펙트가 시작된 뒤 서 있는 시간, back 표적보다 이만큼 뒤에서 시작(없으면 보스 자리에서)
  // h 맞는 곳: c 동그라미(f 앞, x 옆, r) · f 부채꼴(r 바깥, r0 안쪽은 안전, h 절반 각도) · l 길(f 시작, len, w, x 옆, a 각도). t 이펙트가 시작된 뒤 몇 초, dmg 피해, g 같은 묶음은 한 번만 맞아요. 길이에는 s를 곱해요
  const saw = [-1, 0, 1].flatMap((l, i) => Array.from({ length: 9 }, (_, j) => ({ k: 'l', x: l * 6.5, f: 3 + j * 4.1, len: 4.1, w: 3.6, t: 0.12 + i * 0.07 + 1.25 * ((j + 0.5) / 9) ** 0.8, dmg: 950, g: 's' + i })));
  const MOON = {
    crescent: { name: '초승 가르기', s: 0.45, w: 0.8, d: 1.1, h: [{ k: 'f', r: 20, h: 1.8, t: 0.46, dmg: 1050 }] },
    halo_guard: { name: '달무리 막기', s: 0.6, w: 0.5, d: 1.2, guard: 0.7, h: [0.26, 0.49, 0.72].map((t) => ({ k: 'f', r: 9.6, h: 2.05, t, dmg: 420 })) },
    twin_chain: { name: '쌍월 사슬', s: 0.42, w: 0.8, d: 1, h: [{ k: 'l', f: 0, len: 24, w: 13, t: 0.4, dmg: 600 }, { k: 'c', f: 28, x: 0, r: 10.5, t: 0.64, dmg: 900 }] },
    moon_tide: { name: '달물결 회오리', s: 0.62, w: 0.9, d: 1.3, pull: [9, 1.5], h: [0.3, 0.65, 1].map((t) => ({ k: 'c', f: 0, x: 0, r: 11, t, dmg: 480 })) },
    full_flurry: { name: '만월 난도', s: 0.45, w: 0.95, d: 1.1, h: [...[0.25, 0.45, 0.65].map((t) => ({ k: 'c', f: 18, x: 0, r: 13, t, dmg: 260 })), { k: 'c', f: 18, x: 0, r: 13, t: 0.88, dmg: 900 }] },
    shadow_rift: { name: '달그림자 지열', s: 0.5, w: 0.85, d: 1.1, h: [{ k: 'c', f: 6, x: 0, r: 8.5, t: 0.26, dmg: 800 }, ...[-2, -1, 0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => ({ k: 'l', a: i * 0.2967, f: 4 + j * 11, len: 11, w: 3.4, t: 0.38 + j * 0.16, dmg: 800, g: 'r' })))] },
    silver_tail: { name: '은빛 큰꼬리', s: 0.45, w: 1.2, d: 1.3, h: [{ k: 'f', r: 27, r0: 10.5, h: 2.1, t: 0.62, dmg: 1500, knock: 0.6 }] },
    moon_rain: { name: '달비 연참', s: 0.5, w: 0.5, d: 1.8, back: 22.5, h: Array.from({ length: 17 }, (_, i) => ({ k: 'c', f: 14 + (i % 6) * 3.4, x: ((i * 5) % 7 - 3) * 2.5, r: 3.7, t: 0.46 + i * 0.08, dmg: 520 })) },
    triple_saw: { name: '세 달 톱바퀴', s: 0.5, w: 0.8, d: 1.4, h: saw },
    eclipse: { name: '월식 소용돌이', s: 0.42, w: 1.3, d: 3.3, pull: [13, 1.75], h: [...[0.9, 1.5, 2.1, 2.7].map((t) => ({ k: 'c', f: 0, x: 0, r: 22, t, dmg: 300 })), { k: 'c', f: 0, x: 0, r: 11, t: 3, dmg: 2200 }] },
    six_fall: { name: '여섯 달 낙하', s: 0.45, w: 0.5, d: 2.6, back: 24, h: [[-13, 12], [12, 15], [0, 24], [-18, 30], [17, 34], [0, 42]].map(([x, f], i) => ({ k: 'c', f, x, r: 10.2, t: 0.84 + i * 0.25, dmg: 900 })) }
  };
  // 이펙트가 놓인 자리와 방향에서 (px, py)가 맞는 곳 안인지. ex 몸 크기만큼 여유
  const moonIn = (q, s, h, px, py, ex = 0) => {
    const c = Math.cos(q.a), n = Math.sin(q.a), dx = px - q.x, dy = py - q.y, f = dx * c + dy * n, x = -dx * n + dy * c;
    if (h.k === 'c') return Math.hypot(f - h.f * s, x - h.x * s) < h.r * s + ex;
    if (h.k === 'f') { const d = Math.hypot(f, x); return d < h.r * s + ex && d > (h.r0 || 0) * s - ex * 0.4 && Math.abs(Math.atan2(x, f)) < h.h + 0.05; }
    const w = h.a || 0, u = f * Math.cos(w) + x * Math.sin(w), v = -f * Math.sin(w) + x * Math.cos(w) - (h.x || 0) * s; return u > h.f * s - ex && u < (h.f + h.len) * s + ex && Math.abs(v) < h.w * s / 2 + ex;
  };

  // ----- 맵: '.' 바닥 '#' 벽 'B' 안 부서지는 벽 'M' 철제 벽(닥터둠의 필살기로만 없어져요) '"' 풀숲 '~' 물 'x' 힘 상자 -----
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // 맵 번호마다 풍경(biome)과 땅 모양(style)이 정해져 있어요
  const MAPN = 24, BIO = ['초원', '바닷가', '사막', '눈마을', '정글 유적', '과자 나라', '달빛 교실', '화산'], STY = [['자유로운', '들판'], ['굽이치는', '강'], ['두', '호수'], ['세 갈래', '길'], ['숨바꼭질', '숲'], ['오래된', '방'], ['징검다리', '기둥'], ['물 두른', '성'], ['갈지자', '담'], ['둥근', '요새']];
  // 뱀의 초원: 벽도 물도 없이 풀숲만 있는 맵. 별 사냥과 녹아웃에만 있고 맨 마지막 번호예요
  const SNAKE = { star: 1, ko: 1 }, mapN = (mode) => MAPN + (SNAKE[mode] || 0);
  function snake(W, H) {
    const cx = (W - 1) / 2, cy = (H - 1) / 2, g = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => {
      const d = Math.hypot(x - cx, y - cy), s = Math.min(y, H - 1 - y); if (s < 5 || d < 2.6) return '.'; // 나오는 곳과 한가운데는 비워 둬요
      const [a, b] = y <= cy ? [x, y] : [W - 1 - x, H - 1 - y], w = cx + Math.sin(b * 0.34) * 8.5; // 구불구불한 뱀 길에만 풀이 없어요
      return Math.abs(a - w) < 1.35 || Math.abs(a - (W - 1 - w)) < 1.35 || [[6, 12], [28, 15], [5, 22], [29, 25]].some(([p, q]) => Math.hypot(a - p, b - q) < 1.9) ? '.' : '"';
    }));
    return { W, H, g: g.map((l) => l.join('')), spawns: [[cx + 0.5, H - 1.8], [cx + 0.5, 1.8]], tr: 0 };
  }
  const look = (mode, seed) => { if (seed > MAPN && SNAKE[mode]) return { b: 0, k: 4, name: '뱀의 초원' }; const m = Math.max(0, [...Object.keys(MODES), 'raid'].indexOf(mode)), b = (seed * 3 + m * 5) % BIO.length, k = (seed - 1) % STY.length; return { b, k, name: `${BIO[b]} · ${STY[k].join(' ')}` }; };
  // 맵 번호마다 몇 번째 시도에서 알맞은 맵이 나오는지 적어 둔 표. 앞의 시도를 건너뛰어서 바로 만들어요 (gen을 고치면 test/pop.js가 새 표를 알려 줘요)
  const FIRST = { gem: [2, 13, 88, 0, 80, 0, 0, 4, 0, 1, 0, 36, 15, 1, 75, 0, 0, 7, 11, 0, 4, 15, 149, 3], ball: [2, 8, 128, 1, 30, 0, 0, 0, 2, 0, 0, 36, 65, 2, 86, 0, 1, 1, 3, 1, 2, 0, 87, 2], safe: [2, 8, 135, 1, 84, 0, 0, 0, 2, 0, 2, 36, 65, 2, 86, 2, 1, 1, 3, 1, 2, 0, 87, 2], star: [2, 8, 91, 1, 30, 0, 0, 0, 2, 0, 0, 36, 65, 2, 86, 0, 1, 1, 3, 1, 2, 0, 87, 1], zone: [2, 8, 91, 1, 30, 0, 0, 0, 1, 0, 0, 36, 65, 2, 86, 0, 1, 1, 3, 1, 2, 0, 87, 1], ko: [0, 15, 131, 2, 123, 0, 0, 12, 2, 2, 0, 1, 5, 0, 135, 2, 0, 2, 24, 1, 0, 2, 62, 1], solo: [2, 5, 31, 0, 12, 0, 0, 1, 14, 6, 3, 1, 62, 2, 72, 0, 0, 0, 49, 3, 3, 0, 34, 2], duo: [0, 5, 20, 0, 32, 4, 1, 0, 35, 1, 6, 1, 30, 0, 71, 1, 3, 11, 81, 0, 0, 15, 63, 0], raid: [2, 8, 91, 1, 30, 0, 0, 0, 2, 0, 0, 71, 65, 2, 86, 0, 1, 1, 3, 1, 1, 2, 87, 1] };
  function gen(mode, seed, all) {
    const S = MODES[mode].surv, W = S ? 70 : 35, H = S ? 70 : 53; if (seed > MAPN && SNAKE[mode]) return snake(W, H);
    for (let tr = all ? 0 : (FIRST[mode] || [])[seed - 1] || 0; tr < 200; tr++) {
      const ez = tr < 40 ? 1 : tr < 110 ? 0.75 : 0.5, rnd = mulberry(seed * 1009 + tr * 7919 + mode.length * 31), g = Array.from({ length: H }, () => Array(W).fill('.')), R = (n) => Math.floor(rnd() * n);
      const twins = (x, y) => (S ? [[x, y], [W - 1 - y, x], [W - 1 - x, H - 1 - y], [y, H - 1 - x]] : [[x, y], [W - 1 - x, H - 1 - y]]);
      const cx = (W - 1) / 2, cy = (H - 1) / 2;
      const ok = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; if (S) return Math.hypot(x - cx, y - cy) > 2.6; if (y < 5 || y > H - 6) return false; const rx = Math.abs(x - cx), ry = Math.abs(y - cy); if (mode === 'zone' ? Math.hypot(rx, ry) < 3.6 : Math.hypot(rx, ry) < 2.3) return false; if (mode === 'raid' && Math.hypot(rx, ry - 7) < 3) return false; return !(mode === 'safe' && rx < 2.5 && (y < 8 || y > H - 9)) && !(mode === 'ball' && rx < 2 && (y < 9 || y > H - 10)); };
      const put = (x, y, c) => { if (ok(x, y) && g[y][x] === '.') for (const [a, b] of twins(x, y)) if (ok(a, b)) g[b][a] = c; };
      const sty = look(mode, seed).k, half = S ? H / 2 : cy + 1, n = Math.round(ez * (S ? 110 : 64) * [1, 0.65, 0.6, 0.5, 0.55, 0.45, 0.4, 0.55, 0.5, 0.5][sty]);
      const box = (x, y, w, h2, c) => { for (let j = 0; j < h2; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); }, disc = (x, y, q, c) => { for (let j = Math.floor(y - q); j <= y + q; j++) for (let i = Math.floor(x - q); i <= x + q; i++) if (Math.hypot(i - x, (j - y) * 1.1) <= q) put(i, j, c); };
      const X0 = S ? 2 : 1, X1 = S ? W / 2 - 1 : W - 2, Y0 = S ? 2 : 6, Y1 = S ? H / 2 - 1 : cy, at = () => [X0 + R(X1 - X0), Y0 + R(Y1 - Y0)], many = (S ? 5 : 2.7) * ez;
      if (sty === 1) { // 강: 굽이치면서 가로질러요. 건널 자리를 남겨요
        if (S) { const a0 = rnd() * 1.5; for (let a = 0; a < 1.571; a += 0.02) { const q = 20 + Math.sin(a * 4 + a0) * 1.6, gap = Math.abs(a - 0.4) < 0.16 || Math.abs(a - 1.2) < 0.13; if (!gap) for (let k = 0; k < 2.6; k += 0.5) put(Math.round(cx - Math.cos(a) * (q + k)), Math.round(cy - Math.sin(a) * (q + k)), '~'); } }
        else { const a0 = rnd() * 6, br = 3 + R(5), b2 = W - 6 - R(4); for (let x = 0; x < W; x++) { if ((x >= br && x < br + 3) || (x >= b2 && x < b2 + 3)) continue; const y = Math.round(cy - 1 + Math.sin(x * 0.55 + a0) * 1.3); for (let k = 0; k < 2; k++) put(x, y + k, '~'); } box(br - 1, Y1 - 4, 1, 2, '#'); box(br + 3, Y1 - 4, 1, 2, '#'); }
      } else if (sty === 2) { for (let k = 0; k < many; k++) { const x = S ? 6 + R(22) : k % 2 ? W - 7 - R(5) : 4 + R(6), y = S ? 6 + R(22) : cy - 1 - R(5) - (k >> 1) * 8, q = 2.3 + rnd() * 0.9; disc(x, y, q, '~'); disc(x, y, q + 1.2, '"'); } } // 호수와 갈대밭
      else if (sty === 3) { for (const x of S ? [8, 17, 26] : [7, W - 8]) { let y = Y0; while (y < Y1) { const L = 3 + R(3); box(x, y, 1, L, '#'); y += L + 2; } } for (let k = 0; k < 2 * many; k++) box((S ? [11, 20, 3, 13, 22, 5, 29] : [2, 13, 23, 10, 29])[k % (S ? 7 : 5)], Y0 + R(Y1 - Y0 - 3), 3, 4, '"'); }
      else if (sty === 4) for (let k = 0; k < 5 * many; k++) disc(...at(), 1.6 + rnd() * 1.6, '"');
      else if (sty === 5) for (let k = 0; k < 3 * many; k++) { const [x, y] = at(), w = 5 + R(2), h2 = 4 + R(2), d1 = 1 + R(w - 3), d2 = 1 + R(h2 - 3); for (let i = 0; i < w; i++) { if (i !== d1 && i !== d1 + 1) put(x + i, y, '#'); if (i !== w - 2 - d1 && i !== w - 1 - d1) put(x + i, y + h2 - 1, '#'); } for (let j = 1; j < h2 - 1; j++) { if (j !== d2 && j !== d2 + 1) put(x, y + j, '#'); if (rnd() < 0.5) put(x + 1, y + j, '"'); } }
      else if (sty === 6) for (let y = Y0; y < Y1; y += 4) for (let x = X0 + (y / 4 | 0) % 2 * 2; x < X1; x += 4) { const q = rnd(); if (q > 0.84) box(x, y, 3, 2, '~'); else box(x + R(2), y, q < 0.5 ? 2 : 1, q < 0.3 ? 2 : 1, '#'); }
      else if (sty === 7) for (let k = 0; k < 2 * many; k++) { const [x, y] = at(); box(x + 1, y + 1, 2, 2, '#'); box(x, y, 4, 1, '~'); box(x, y + 3, 4, 1, '~'); box(x, y, 1, 4, '~'); box(x + 3, y, 1, 4, '~'); }
      else if (sty === 8) for (let k = 0; k < 4 * many; k++) { const [x, y] = at(), d = rnd() < 0.5 ? 1 : -1; for (let i = 0; i < 4; i++) { put(x + i * d, y + i, '#'); put(x + i * d + d, y + i, '#'); } }
      else if (sty === 9) { const q = S ? 15 : 9, g0 = 0.35 + rnd() * 0.3; for (let a = 0; a < 3.1416; a += 0.05) if (Math.abs(Math.sin(a * 2 + g0)) > 0.42) put(Math.round(cx - Math.cos(a) * q), Math.round(cy - Math.sin(a) * q), '#'); disc(cx - q + 2, cy - 1, 1.4, '"'); }
      for (let k = 0; k < n; k++) {
        const x = R(S ? W / 2 : W), y = S ? R(half) : 4 + R(half - 4), t = rnd(), L = 2 + R(4), v = rnd() < 0.4;
        if (t < 0.42) { for (let q = 0; q < L; q++) put(v ? x : x + q, v ? y + q : y, '#'); if (rnd() < 0.45) for (let q = 1; q < 3; q++) put(v ? x + q : x, v ? y : y + q, '#'); } else if (t < 0.87) { const a = 2 + R(3), b = 2 + R(3); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) if ((i && i < a - 1) || (j && j < b - 1) || rnd() < 0.7) put(x + i, y + j, '"'); } else { const a = 2 + R(2), b = 2 + R(2); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) put(x + i, y + j, '~'); }
      }
      if (S) for (let k = 0, m = 0; k < 300 && m < 15; k++) { const x = 2 + R(W / 2 - 3), y = 2 + R(H / 2 - 3); if (ok(x, y) && [-1, 0, 1].every((j) => [-1, 0, 1].every((i) => g[y + j][x + i] === '.' || g[y + j][x + i] === '"'))) { g[y][x] = '.'; put(x, y, 'x'); m++; } }
      if (mode === 'ball') for (const y of [0, H - 1]) for (let x = 0; x < W; x++) if (Math.abs(x - cx) > 3) g[y][x] = 'B';
      if (mode === 'ball') for (const y of [1, H - 2]) for (const x of [cx - 4, cx + 4]) g[y][x] = 'B';
      if (mode === 'safe') for (const y of [5, H - 6]) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) g[y + b][cx + a] = 'S'; // 금고 자리
      const spawns = [];
      if (S) { const m = MODES[mode].teams; for (let q = 0; q < m; q++) { const a = q / m * 6.2832 + 0.3, x = Math.round(cx + Math.sin(a) * (cx - 3.5)), y = Math.round(cy + Math.cos(a) * (cy - 3.5)); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (g[y + j] && g[y + j][x + i]) g[y + j][x + i] = '.'; spawns.push([x + 0.5, y + 0.5]); } } else spawns.push([cx + 0.5, H - (mode === 'ball' ? 4.5 : 1.8)], [cx + 0.5, mode === 'ball' ? 4.5 : mode === 'raid' ? cy - 6.5 : 1.8]); // 축구는 벽이 생기는 줄(5칸째부터)에 몸이 걸치지 않게
      // 한 칸짜리 길은 지나가기 힘들어요. 모든 바닥이 2×2 빈자리에 들어가게 벽을 깎아요
      const free = (c) => c === '.' || c === '"', at2 = (x, y) => free((g[y] || [])[x]), room = (x, y) => at2(x, y) && at2(x + 1, y) && at2(x, y + 1) && at2(x + 1, y + 1);
      const in2 = (x, y) => room(x, y) || room(x - 1, y) || room(x, y - 1) || room(x - 1, y - 1), rt = (x, y) => !at2(x + 1, y) || room(x, y) || room(x, y - 1), dn = (x, y) => !at2(x, y + 1) || room(x, y) || room(x - 1, y); let thin = 1; // 옆 칸, 아래 칸으로 넘어가는 자리도 두 칸 넓이여야 해요
      for (let t = 0; t < 40 && thin; t++) { thin = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (!at2(x, y)) continue; const go = !in2(x, y) ? [[0, 0], [-1, 0], [0, -1], [-1, -1]] : !rt(x, y) ? [[0, 0], [0, -1]] : !dn(x, y) ? [[0, 0], [-1, 0]] : null; if (!go) continue; thin++; let best = null, n = 9; for (const [a, b] of go) { const c = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => [x + a + i, y + b + j]).filter(([i, j]) => !at2(i, j)); if (c.length < n && c.every(([i, j]) => g[j] && g[j][i] && !'BS'.includes(g[j][i]))) { n = c.length; best = c; } } if (best) for (const [i, j] of best) for (const [a, b] of twins(i, j)) if (!'BS'.includes(g[b][a])) g[b][a] = '.'; } }
      if (thin) continue;
      { // 벽 몇 덩어리는 철제 벽이 돼요 (짝이 되는 자리도 같이)
        const did = new Set(), L = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (g[y][x] !== '#' || did.has(y * W + x)) continue; const l = [[x, y]]; did.add(y * W + x); for (let k = 0; k < l.length; k++) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = l[k][0] + i, b = l[k][1] + j; if ((g[b] || [])[a] === '#' && !did.has(b * W + a)) { did.add(b * W + a); l.push([a, b]); } } if (l.length > 1) L.push(l); }
        let left = Math.round(g.flat().filter((c) => c === '#').length * 0.24); while (left > 0 && L.length) { const l = L.splice(R(L.length), 1)[0].slice(0, 5); if (g[l[0][1]][l[0][0]] !== '#') continue; for (const [x, y] of l) for (const [a, b] of twins(x, y)) if (g[b][a] === '#') { g[b][a] = 'M'; left--; } }
      }
      // 두 칸 넓이로 모든 곳이 이어져 있는지 확인
      const seen = new Set(), q = [Math.floor(spawns[0][1]) * W + Math.floor(spawns[0][0])]; if (!room(q[0] % W, Math.floor(q[0] / W))) continue; seen.add(q[0]); let open = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (room(x, y)) open++;
      for (let k = 0; k < q.length; k++) { const x = q[k] % W, y = Math.floor(q[k] / W); for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < W && b < H && room(a, b) && !seen.has(b * W + a)) { seen.add(b * W + a); q.push(b * W + a); } }
      const walls = g.flat().filter((c) => c === '#' || c === 'M').length / (W * H); if (seen.size !== open || walls < (tr < 60 ? 0.065 : tr < 120 ? 0.052 : 0.04) || walls > 0.21) continue;
      return { W, H, g: g.map((l) => l.join('')), spawns, tr };
    }
    throw new Error('맵을 만들지 못했어요');
  }

  // ----- 움직임 (서버와 화면이 똑같이 써요) -----
  const HALF = 0.36;
  // 오토에임: 거리 안에서 제일 가까운 상대. g(맵)를 주면 벽에 안 가린 상대를 먼저 골라요. 서버와 화면이 같이 써서 표시와 실제가 같아요
  const straight = (a) => (a.k === 'shot' && !a.bounce && !a.brk) || a.k === 'slash' || a.k === 'reach' || a.k === 'coil' || a.k === 'trio' || a.k === 'barrage' || a.k === 'cleave' || a.k === 'palm' || a.k === 'hammer' || (a.k === 'dash' && !a.brk) || a.k === 'hose';
  const clear = (g, a, b) => { const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 0.3); for (let i = 1; i < n; i++) { const c = (g[Math.floor(a.y + (b.y - a.y) * i / n)] || [])[Math.floor(a.x + (b.x - a.x) * i / n)]; if (c !== '~' && c !== 'S' && solid(c)) return false; } return true; };
  // 리자의 시간표(초). pop/riza_vfx3d.js의 식 그대로라서 서버의 피해와 화면의 팔이 꼭 맞아요
  // 하쿠의 때리는 시각(초). haku_vfx3d.js의 그림과 맞춰 뒀어요
  const HAKU = { one: [[0.15, 0]], two: [[0.13, -0.34], [0.21, 0.34]], kick: 0.12, wave: 0.22, dash: [0.07, 0.19], at: (k) => 1 - (1 - k) ** 2.2, counter: 0.08, heal: 0.42, hits: (n) => Array.from({ length: n }, (_, i) => 0.52 + 1.33 * (i / (n - 1)) ** 0.72), last: 2.28, free: 2.5, gale: 0.24, ice: [2.32, 30] };
  const RIZA = {
    grab: (len, dist, pull) => { const hit = dist != null, T1 = 0.09 + 0.075 + (hit ? Math.max(1.1, dist - 0.35) : len) * 0.016, T2 = T1 + (hit ? 0.09 : 0.04), T3 = hit ? T2 + 0.16 + pull * 0.035 : T2; return { hit: T1, pull: T2, release: T3, end: T3 + 0.24 }; },
    ult: { catch: 0.24, hide: 0.3, wrap: 0.92, hits: [1.08, 1.48, 1.88, 2.3], release: 2.62, show: 3.05, end: 3.35, exit: 1.35 },
    sling: (d) => { const g = 0.16 + d * 0.014, l = g + 0.16; return { grip: g, launch: l, land: l + 0.24 + d * 0.03 }; }, back: 0.85,
    slingAt: (T, d, t) => { if (t < T.grip) return [0, 0]; if (t < T.launch) { const q = (t - T.grip) / (T.launch - T.grip); return [-0.32 * q * q * (3 - 2 * q), 0]; } const x = Math.min(1, (t - T.launch) / (T.land - T.launch)), e = x * x * (1.6 - 0.6 * x); return [-0.32 + (d - 0.85 + 0.32) * e, 1.9 * 4 * x * (1 - x) * (0.6 + 0.4 * x)]; },
    flurry: (n) => Array.from({ length: n }, (_, i) => (i >= n - 2 ? 1.485 : 0.145 + (i / (n - 2)) ** 0.85 * 1.16)),
    // 겨눈 자리의 벽을 찾아요: 겨눈 점에 가장 가까운 벽(앞뒤 0.7칸까지)의 앞면까지 거리. 없으면 null
    wall(g, x, y, dx, dy, len, range) {
      const at = (s) => { const c = (g[Math.floor(y + dy * s)] || [])[Math.floor(x + dx * s)]; return c === '#' || c === 'B' || c === 'M' || c === 'x' || c === '^'; }, L = Math.min(len, range); let s = null; for (let q = 0; q <= 0.7 && s == null; q += 0.05) s = L - q > 0 && at(L - q) ? L - q : L + q <= range + 0.3 && at(L + q) ? L + q : null;
      if (s == null) return null; while (s > 0 && at(s)) s -= 0.04; return s > 1.5 ? s : null;
    }
  };
  const nearest = (me, list, rg, g) => { let best = null, bs = 1e9; for (const o of list) { const d = Math.hypot(o.x - me.x, o.y - me.y); if (d >= rg) continue; const s = d + (g && !clear(g, me, o) ? 100 : 0); if (s < bs) { bs = s; best = o; } } return best; };
  // 겨눠서 놓는 것(포탑, 장판, 고목)은 이만큼 멀리까지
  const CAST = 4;
  const solid = (c) => c === '#' || c === 'B' || c === 'M' || c === '~' || c === 'x' || c === 'S' || c === '^' || c === undefined;
  function free(g, x, y, swim) { for (const a of [-HALF, HALF]) for (const b of [-HALF, HALF]) { const l = g[Math.floor(y + b)], c = l && l[Math.floor(x + a)]; if (!l || (solid(c) && !(swim && c === '~'))) return false; } return true; } // swim = 물 위도 걸어요
  function out(g, o) { // 벽에 끼었으면 가장 가까운 빈 곳으로 빼 줘요
    for (let r = 0.1; r < 3; r += 0.1) for (let k = 0; k < 16; k++) { const x = o.x + Math.cos(k * Math.PI / 8) * r, y = o.y + Math.sin(k * Math.PI / 8) * r; if (free(g, x, y, o.swim)) { o.x = x; o.y = y; return; } }
  }
  function move(g, o, dx, dy) { // 벽을 만나면 미끄러져요. 모서리에 살짝 걸리면 비켜 가요
    const w = o.swim; if (!free(g, o.x, o.y, w)) out(g, o);
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2)); dx /= n; dy /= n;
    for (let k = 0; k < n; k++) {
      if (free(g, o.x + dx, o.y, w)) o.x += dx; else if (Math.abs(dx) > Math.abs(dy) * 2) for (const s of [0.2, -0.2, 0.45, -0.45]) if (free(g, o.x + dx, o.y + s, w) && free(g, o.x, o.y + Math.sign(s) * 0.05, w)) { o.y += Math.sign(s) * Math.min(0.09, Math.abs(dx)); break; }
      if (free(g, o.x, o.y + dy, w)) o.y += dy; else if (Math.abs(dy) > Math.abs(dx) * 2) for (const s of [0.2, -0.2, 0.45, -0.45]) if (free(g, o.x + s, o.y + dy, w) && free(g, o.x + Math.sign(s) * 0.05, o.y, w)) { o.x += Math.sign(s) * Math.min(0.09, Math.abs(dy)); break; }
    }
  }
  // 축구공: [처음 빠르기, 0.05초마다 남는 빠르기, 굴러가는 칸]. 보통 슛은 짧게, 필살기 슛은 멀리
  const KICK = { n: [16, 0.885, 6.8], s: [20, 0.955, 21] }, BALLR = 0.46;
  // 천년나무 쿠키: 뿌리 하나가 지나갈 길. 벽에 닿으면 튕겨서 이어져요. P = 꺾이는 점들, at = 점마다 지나온 길이, bump = 부딪힌 자리 [길이, x, y]
  function trace(wall, x, y, an, L, max) {
    let dx = Math.cos(an), dy = Math.sin(an), s = 0, b = 0; const G = 0.3, P = [[x, y]], bump = [], put = (nx, ny) => { const q = P[P.length - 1]; if (Math.hypot(nx - q[0], ny - q[1]) > 0.05) P.push([nx, ny]); };
    while (s < L) {
      const nx = x + dx * 0.1, ny = y + dy * 0.1, ex = nx + Math.sign(dx) * G, ey = ny + Math.sign(dy) * G; let hx = wall(ex, y), hy = wall(x, ey); if (!hx && !hy && wall(ex, ey)) { if (Math.abs(dx) > Math.abs(dy)) hx = true; else hy = true; }
      if (hx || hy) { bump.push([s, hx ? ex : x, hy ? ey : y]); put(x, y); if (++b > max) break; if (hx) dx = -dx; if (hy) dy = -dy; s += 0.02; continue; }
      x = nx; y = ny; s += 0.1;
    }
    put(x, y); if (P.length < 2) P.push([x + dx * 0.3, y + dy * 0.3]); const at = [0]; for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, at, T: at[at.length - 1], bump };
  }
  function rootLines(wall, x, y, an, a, n, L) { // 옆으로 벌어져서 시작해요. 옆이 벽이면 벽 앞까지만
    const c = -Math.sin(an), d = Math.cos(an), out = [];
    for (let i = 0; i < n; i++) { const k = i / (n - 1) - 0.5, o = k * (n - 1) * a.gap, g = Math.sign(o); let m = 0; while (m < Math.abs(o) && !wall(x + c * g * (m + 0.4), y + d * g * (m + 0.4))) m += 0.1; m = Math.min(m, Math.abs(o)) * g; out.push(trace(wall, x + c * m, y + d * m, an + k * a.fan, L, a.bounce)); }
    return out;
  }
  return { RIZA, HAKU, rootLines, KICK, BALLR, MAPN, mapN, BIO, look, RAR, F, ADM, SOON, GONE, swap, CREW, mist, BY, MAXLV, STARLV, UP, RANKS, rankOf, GEAR, PART, GADCD, HYPT, LINK, BLIND, RAID, MOON, moonIn, TIER, spdTier, relTier, slots, owns, kitOf, botKit, hyperSup, sway, statOf, BOX, ODDS, PITY, DAYTOK, TOK, survTok, own, grant, oddsOf, roll, ppLeft, ROAD, teamTr, survTr, MODES, gen, straight, nearest, CAST, solid, free, move, HALF, mulberry };
});
