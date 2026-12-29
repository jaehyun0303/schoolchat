'use strict';
// 🔫 FPS 테스트 모드: 파일이 다 있고 보안 규칙(CSP)에 막히는 코드가 없는지 봐요
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..', 'public'), dir = path.join(root, 'fps'), html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/i, '페이지 안에 직접 적은 스타일과 스크립트는 막혀요');
for (const [, f] of html.matchAll(/(?:src|href)="([\w-]+\.\w+)"/g)) assert.ok(fs.existsSync(path.join(dir, f)), f);
const js = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
for (const f of js) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8'); execFileSync(process.execPath, ['--check', '--input-type=module'], { input: s });
  for (const [, u] of s.matchAll(/from '([^']+)'/g)) assert.ok(u.startsWith('./') ? js.includes(u.slice(2)) : u === '/vendor/three/build/three.module.js', f + ' → ' + u);
}
const { PATCH_NOTES } = new Function(fs.readFileSync(path.join(root, 'patchnotes.js'), 'utf8') + ';return { PATCH_NOTES }')();
for (let i = 1; i < PATCH_NOTES.length; i++) assert.ok(PATCH_NOTES[i - 1].v > PATCH_NOTES[i].v, '패치노트 순서 ' + PATCH_NOTES[i - 1].v);
console.log('FPS 테스트 모드 점검 통과');
