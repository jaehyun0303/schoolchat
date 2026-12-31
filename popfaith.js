'use strict';
// 신념의 체스말에서 서버만 아는 것. 다음 배너가 무엇인지 드러나니까 public 폴더에 두거나 화면에 보내지 마세요
const { FAITH, faithOf } = require('./public/popevent.js');
const KEY = 'bgbggbgbbg'; // D-12부터 열흘, 첫 번째 답의 색 (b 검정, g 초록). 마지막 이틀은 정수를 줘서 색이 없어요
const LEG = 0.9, OUT = ['silent', 'book', 'namu'];
// 다음 배너의 전설 확률(%). 합은 언제나 LEG: 검은 말마다 사일런트 솔트 쿠키가 0.04 오르고, 초록 말마다 0.008 내려가요. 남은 몫은 바다요정·천년나무 쿠키가 반씩
function odds(p) { const v = Object.values(faithOf(p).a), n = (c) => v.filter((x) => x === c).length, s = 100 + 40 * n('b') - 8 * n('g'), o = (LEG * 1000 - s) / 2; return { silent: s / 1000, book: o / 1000, namu: o / 1000 }; }
module.exports = { KEY, LEG, OUT, FAITH, odds };
