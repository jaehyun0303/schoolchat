'use strict';
// 끝말잇기 사전: 사전에 있는 명사만 인정해요. 처음 쓸 때 한 번 읽고, 큰 글 하나로 들고 있어서 메모리를 거의 안 써요
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { hardWord } = require('./badname');
let all = null;
const load = () => all || (all = '\n' + zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'words', 'nouns.txt.gz'))).toString('utf8') + '\n');
module.exports = { load, has: (w) => load().includes('\n' + w + '\n') && !hardWord(w) };
