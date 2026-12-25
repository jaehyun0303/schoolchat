'use strict';
// Vercel에서 실행돼요: 큰 파일만 '내용표식.확장자' 이름으로 cdn-dist 폴더에 모아요 (자세한 설명은 cdn.js)
const fs = require('node:fs'), path = require('node:path'), { scan } = require('../cdn');
const root = path.join(__dirname, '..'), out = path.join(root, 'cdn-dist');
fs.mkdirSync(out, { recursive: true });
let n = 0, size = 0;
for (const { file, name } of scan(path.join(root, 'public')).values()) { fs.copyFileSync(file, path.join(out, name)); n++; size += fs.statSync(file).size; }
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="robots" content="noindex"><title>디톡 파일 창고</title><p>디톡의 그림과 3D 모델을 보내 주는 곳이에요.</p></html>');
console.log(`파일 ${n}개, ${(size / 1048576).toFixed(1)}MB`);
