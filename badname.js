'use strict';
// 닉네임·아이디 검사. 욕설, 놀리는 이름, 보호하는 이름(제현)을 띄어쓰기·기호·초성으로 돌려 써도 찾아내요.
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', V = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', T = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
// 한글·영문만 남겨요. 전각 글자, 자모로 풀어 쓴 글자(ᄌ), 투명 글자도 보통 글자로 바꿔요
const clean = (s) => String(s || '').normalize('NFKC').normalize('NFC').toLowerCase().replace(/\u1121/g, 'ㅄ')
  .replace(/[\u1100-\u1112]/g, (c) => L[c.charCodeAt(0) - 0x1100]).replace(/[\u1161-\u1175]/g, (c) => V[c.charCodeAt(0) - 0x1161]).replace(/[\u11a8-\u11c2]/g, (c) => T[c.charCodeAt(0) - 0x11a7])
  .replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, '');
const jamo = (s) => [...s].map((c) => { const n = c.charCodeAt(0) - 0xac00; return n < 0 || n > 11171 ? c : L[Math.floor(n / 588)] + V[Math.floor(n % 588 / 28)] + T[n % 28]; }).join('');
// ㅂㅏㅂㅗ → 바보
const join = (s) => s.replace(/([ㄱ-ㅎ])([ㅏ-ㅣ])([ㄱ-ㅎ](?![ㅏ-ㅣ]))?/g, (m, a, b, c) => { const l = L.indexOf(a), t = c ? T.indexOf(c) : 0; return l < 0 ? m : String.fromCharCode(0xac00 + l * 588 + V.indexOf(b) * 28 + Math.max(0, t)) + (t < 0 ? c : ''); });

// ----- 제현: 관리자만 쓸 수 있어요 -----
// 제현, 제.현, ㅈㅔㅎㅕㄴ, 제혀니, 졔현·줴현·제횬, ㅈㅎ, 제ㅎ, ㅈ현, jehyun, 제hyun …
const OWNER = /(?:ㅈ|ㅉ)(?:ㅔ|ㅖ|ㅞ)ㅎ(?:ㅕ|ㅛ)ㄴ|jeh(?:yu|yeo|you|yo|eo)n/;
const OWNER_RAW = /ㅈㅎ|[제졔줴쩨]ㅎ|ㅈ[현횬]|(?:제|je)h(?:yu|yeo|you|yo|eo)n|je현|[제졔줴쩨]ㅕㄴ/;
const isOwnerName = (s) => { const c = clean(s); return OWNER_RAW.test(c) || OWNER.test(jamo(c)); };

// ----- 욕설 -----
const SAFE = /시발점|시발역|새끼(?:손가락|발가락|고양이|강아지|곰|토끼|돼지|오리|양|펭귄|여우|호랑이|사자)|(?:보|자)지(?:마|말|않|못)|병신년|개(?:년|놈)이|자지러|졸라맨|슈발리에/g;
const HARD = /[시씨씌쉬싀슈][발벌빨팔]|십팔|씹|[시씨]ㅂ|ㅅ발|ㅆ발|ㅅㅂ|ㅆㅂ|ㅅㅃ|[병븅빙벙][신싄]|ㅂㅅ|ㅄ|지랄|쥐랄|ㅈㄹ|[좆좃줫]|ㅈ같|ㅈ밥|ㅈ까|존나|졸라|ㅈㄴ|개?[새색쉐섀][끼키뀌]|ㅅㄲ|ㅆㄲ|ㄱㅅㄲ|미친[놈년]|ㅁㅊ[ㄴ놈년]|[썅쌍]년|쌍놈|개년|개놈|썅|느금|니[애에]미|니[애에]비|[애에]미뒤|[애에]미없|엠창|엄창|꺼져|ㄲㅈ|닥쳐|ㄷㅊ|뒤져|뒤질|뒈져|죽어라|나가뒤|자살해|찐따|찐다|ㅉㄸ|왕따|은따|한남충|한녀|김치녀|된장녀|맘충|급식충|틀딱|장애인|장애새|애자새|걸레|창녀|창놈|보지|자지|섹스|ㅅㅅ해|야동|강간|성폭|개돼지|쓰레기|찌질이|저능아|fuck|fuk|shit|bitch|asshole|dick|pussy|nigg|sibal|ssibal|tlqkf|qudtls|gaesaekki/;
// 시바ㄹ → 시발 (받침 없는 글자 뒤에 홀로 선 자음 붙이기)
const merge = (s) => s.replace(/([가-힣])([ㄱ-ㅎ])/g, (m, a, b) => { const n = a.charCodeAt(0) - 0xac00, t = T.indexOf(b); return n % 28 || t < 0 ? m : String.fromCharCode(0xac00 + n + t); });
const hardWord = (c) => { const s = join(c).replace(SAFE, ''); return HARD.test(s) || HARD.test(merge(s)); };
// ----- 놀리는 말: 혼자 쓰면 괜찮지만(아기돼지), 다른 사람 이름에 붙이면 안 돼요(○○돼지) -----
const SOFT = /돼지|뚱|바보|멍청|못생|못난|원숭이|고릴라|오크|대머리|탈모|냄새|방구|방귀|똥|오줌|거지|노예|빵셔틀|셔틀|루저|패배자|호구|변태|또라이|돌아이|싸가지|극혐|혐오|싫어|죽|패드립|찌질|좀비|벌레|바퀴|쫄보|하남자|노답|멸망|안티|꼴찌|개못|짜증|재수|저주|병맛|관종|거짓말쟁이|도둑|pig|stupid|idiot|loser|ugly|hate/;

// others: 다른 사람 닉네임들. 문제가 없으면 null, 있으면 까닭
function check(name, { others = [], owner = false } = {}) {
  const c = clean(name), s = join(c);
  if (hardWord(c)) return '욕설이나 비하하는 말은 이름에 쓸 수 없어요.';
  if (owner) return null;
  if (isOwnerName(name)) return '이 이름은 쓸 수 없어요. 다른 이름을 골라 주세요.';
  if (SOFT.test(s)) for (const o of others) { const n = join(clean(o)); if (n.length >= 2 && s.includes(n) && SOFT.test(s.replace(n, '')) && !SOFT.test(n)) return '다른 사람을 놀리는 이름은 쓸 수 없어요.'; }
  return null;
}
module.exports = { check, isOwnerName, hardWord: (s) => hardWord(clean(s)), clean };
