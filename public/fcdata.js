'use strict';
// 디톡 일레븐: 선수와 팀. 능력치는 공식 기록과 뛰는 모습을 보고 디톡이 직접 매겼어요
(function (root, make) { if (typeof module === 'object') module.exports = make(); else root.FcData = make(); })(typeof self !== 'undefined' ? self : this, () => {
  // 이름|등 이름|나라|포지션|번호|키|빠르기 슛 패스 드리블 수비 몸싸움 (골키퍼는 막기)|머리 모양|피부|머리색|수염
  const RAW = `조현우|조현우|KR|GK|21|189|78|short|3|0|0
설영우|설영우|KR|RB|22|180|80 58 74 77 75 71|short|3|0|0
김민재|김민재|KR|CB|4|190|79 40 73 68 88 89|short|3|0|0
이한범|이한범|KR|CB|15|188|72 38 66 60 76 79|short|3|0|0
이명재|이명재|KR|LB|13|182|75 55 74 72 73 71|short|3|0|0
황인범|황인범|KR|CM|6|177|73 72 82 80 73 70|short|3|0|0
백승호|백승호|KR|CDM|8|180|70 70 77 77 75 75|short|3|0|0
이재성|이재성|KR|CAM|10|180|76 76 79 81 68 74|short|3|0|0
이강인|이강인|KR|RW|18|173|75 77 85 87 48 60|quiff|3|1|0
손흥민|손흥민|KR|LW|7|183|85 87 81 84 43 68|short|3|0|0
오현규|오현규|KR|ST|9|186|78 78 66 73 38 82|short|3|0|0
황희찬|황희찬|KR|ST|11|177|84 76 70 78 45 77|buzz|3|0|0
알리송|ALISSON|BR|GK|1|193|89|short|2|1|0.9
하키미|HAKIMI|MA|RB|2|181|92 76 81 83 79 77|short|4|0|0.3
반다이크|VAN DIJK|NL|CB|4|195|76 60 73 72 90 87|bun|5|0|0.8
살리바|SALIBA|FR|CB|12|192|81 40 71 68 88 84|buzz|7|0|0.2
누누 멘데스|N. MENDES|PT|LB|25|180|93 66 77 82 81 79|short|7|0|0.2
벨링엄|BELLINGHAM|EN|CM|5|186|79 85 83 88 78 84|short|5|0|0.2
페드리|PEDRI|ES|CM|8|174|77 72 88 90 73 66|short|2|1|0
비티냐|VITINHA|PT|CM|17|172|76 76 87 89 72 65|quiff|2|1|0.2
야말|YAMAL|ES|RW|10|180|87 83 86 92 32 56|curly|4|0|0
홀란|HAALAND|NO|ST|9|195|87 92 68 80 45 88|bun|0|4|0
음바페|MBAPPÉ|FR|LW|10|178|97 91 81 92 36 76|buzz|6|0|0
메시|MESSI|AR|RW|10|170|76 87 90 92 34 62|short|1|2|0.8
케인|KANE|EN|ST|9|188|66 93 85 82 48 82|short|1|3|0.5
로드리|RODRI|ES|CDM|16|191|64 75 86 83 86 84|short|1|1|0.2`;
  const SKIN = ['#f3cdb4', '#ecc0a2', '#dfae8b', '#e3b591', '#b98260', '#9a6848', '#6d4530', '#543426'], HAIR = ['#17110e', '#2f1f15', '#5a3a22', '#7d5a36', '#d6b06a', '#9b4a26'];
  const PL = RAW.split('\n').map((l, i) => { const [name, back, nat, pos, num, h, st, style, sk, hr, beard] = l.split('|'), s = st.split(' ').map(Number), gk = pos === 'GK'; const S = gk ? { pac: 58, sho: 30, pas: 62, dri: 50, def: 30, phy: 74, gk: s[0] } : { pac: s[0], sho: s[1], pas: s[2], dri: s[3], def: s[4], phy: s[5], gk: 10 }; return { id: i, name, back, nat, pos, num: +num, h: +h, s: S, look: { style, skin: SKIN[sk], hair: HAIR[hr], beard: +beard, h: +h } }; });
  const BY = new Map(PL.map((p) => [p.name, p]));
  const W = { ST: [2.2, 4.6, 1, 2, 0, 0.9], LW: [2.8, 2.6, 1.8, 3.4, 0, 0.3], CAM: [1.4, 2.4, 3.2, 3.2, 0.2, 0.5], CM: [1, 1.4, 3.6, 2.6, 1.7, 1.2], CDM: [0.7, 0.4, 2.7, 1.5, 3.9, 2], LB: [2.2, 0.3, 2, 1.7, 3.4, 1.4], CB: [1, 0, 0.9, 0.5, 5.4, 2.8] }; W.RW = W.LW; W.LM = W.RM = [2.2, 1.8, 2.8, 3, 0.8, 0.5]; W.RB = W.LB;
  // 포지션마다 중요한 능력이 달라요
  const ovr = (p, pos = p.pos) => { const s = p.s; if (pos === 'GK') return p.pos === 'GK' ? s.gk : 25; if (p.pos === 'GK') return 25; const w = W[pos], v = [s.pac, s.sho, s.pas, s.dri, s.def, s.phy]; return Math.round(v.reduce((a, x, i) => a + x * w[i], 0) / w.reduce((a, x) => a + x, 0) + 1.5); };
  const TEAMS = [
    { id: 'kr', name: '코리아 스타즈', tag: 'KOR', form: '4-2-3-1', kit: { a: '#d81e34', b: '#141821', s: '#141821', k: '#d81e34', n: '#ffffff', pat: 0, gk: { a: '#f4c20d', b: '#141821', s: '#141821', k: '#f4c20d', n: '#141821' } }, xi: ['조현우', '이명재', '김민재', '이한범', '설영우', '황인범', '백승호', '손흥민', '이재성', '이강인', '오현규'] },
    { id: 'wd', name: '월드 일레븐', tag: 'WLD', form: '4-3-3', kit: { a: '#f7f8fc', b: '#2456d6', s: '#1b2f7a', k: '#f7f8fc', n: '#1b2f7a', pat: 3, gk: { a: '#18b26b', b: '#0b2a1c', s: '#0f3d28', k: '#18b26b', n: '#ffffff' } }, xi: ['알리송', '누누 멘데스', '반다이크', '살리바', '하키미', '페드리', '로드리', '벨링엄', '음바페', '홀란', '야말'] }
  ];
  const team = (id) => { const T = TEAMS.find((t) => t.id === id) || TEAMS[0]; return { ...T, players: T.xi.map((n) => ({ ...BY.get(n) })) }; };
  return { PL, BY, TEAMS, team, ovr };
});
