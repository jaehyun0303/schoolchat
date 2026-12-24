'use strict';
// 닉네임 검사와 끝말잇기 사전 점검
const assert = require('node:assert/strict'), { check } = require('../badname'), W = require('../wordlist');
let bad = 0; const one = (f) => { try { f(); } catch (e) { bad++; console.error(e.message); } };
const others = ['민준', '서연', '가온', '아기돼지'];
for (const n of ['제현', '제현돼지', '돼지제현', '제 현', '제.현', '제1현', '제★현', 'ㅈㅎ', 'ㅈ ㅎ', 'ㅈ.ㅎ돼지', 'ㅈㅎ바보', 'ㅈㅔㅎㅕㄴ', '제ㅎㅕㄴ', '제혀니', '졔현', '줴현', '제횬', '제ㅎ', 'ㅈ현', 'jehyun', 'JeHyun', 'j e h y u n', '제hyun', 'je현', '이제현', 'ᄌᄒ', '제\u200b현', '제현'.normalize('NFD'), 'ﾡﾾ제현', 'ＪＥＨＹＵＮ', 'jehyeon'])
  one(() => assert.ok(check(n, { others }), '막아야 해요: ' + n));
for (const n of ['시발', '씨발', '씨1발', 'ㅅㅂ', 'ㅅ ㅂ', '병신', '병.신', 'ㅂㅅ', 'ㅄ', '개새끼', '새끼', '지랄', 'ㅈㄹ', 'ㅅㅣㅂㅏㄹ', '찐따', '꺼져', 'fuck', 'F.U.C.K', '민준돼지', '돼지민준', '민 준 바보', '서연못생김', '미친놈', '좆', '느금마', '개돼지', '쓰레기'])
  one(() => assert.ok(check(n, { others }), '막아야 해요: ' + n));
for (const n of ['민준', '서연', '아기돼지', '바보', '재현', '제헌절', '현재', '지훈', '정환', '제주도', '시바견', '슈바이처', '시발점', '새끼고양이', '보지마', '하늘별', '돼지', '곰돌이', '김민준', 'jaehyun', 'jihun', 'ㅋㅋㅋ', 'ㅎㅎ', '제하', '주현', '지현', '고구마', '감자', '행운의바퀴', '죽순이', 'hello', '준호', '자두', '슈퍼맨', '도윤', '신병', '다람쥐', '관리', '외부', '늦게', '시바', '떡볶이'])
  one(() => assert.equal(check(n, { others }), null, '괜찮아야 해요: ' + n));
assert.equal(check('제현', { others, owner: true }), null, '관리자는 쓸 수 있어요');
for (const w of ['학교', '사과', '기차', '고양이', '이슬', '산기슭', '나트륨', '컴퓨터', '국수', '수박', '축구공', '모세혈관']) assert.ok(W.has(w), '표준어: ' + w);
for (const w of ['가나다라', '킹왕짱', '학교가', '갑분싸', '먹방', '늠름', '예쁘다', '아무말', '뿡빵뿡', '시발', '병신', '디톡', '학', '학교\n사과']) assert.ok(!W.has(w), '안 되는 말: ' + w);
const games = require('fs').readFileSync(require('path').join(__dirname, '../games.js'), 'utf8'), start = eval(games.match(/START_WORDS = (\[.*?\]);/)[1]);
for (const w of start) assert.ok(W.has(w), '시작 단어: ' + w);
const t = process.hrtime.bigint(); for (let i = 0; i < 200; i++) W.has('힣힣'); console.log('사전 한 번 찾기', (Number(process.hrtime.bigint() - t) / 2e8).toFixed(2) + 'ms');
assert.equal(bad, 0);
console.log('✅ 닉네임·사전 점검 통과');
