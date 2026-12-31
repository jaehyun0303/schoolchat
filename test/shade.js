'use strict';
// 셰이더 숫자 빼기: 숫자만 다른 셰이더는 같은 글이 되고, 상수 자리는 건드리지 않아요
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
(async () => {
  const { lift } = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(path.join(__dirname, '../public/pop/shade.js'), 'utf8')));
  const f = (x, y, z) => `const float Q=0.500;\nvoid main(){vec3 H=vec3(${x},${y},0.258);float a=u-${z};const float k=0.125;}`, a = lift(f('0.177', '-2.621', '1.0471'), 'k'), b = lift(f('-0.324', '2.600', '0.3000'), 'k');
  assert.equal(a.src, b.src); assert.deepEqual(a.v.slice(0, 4), [0.177, -2.621, 0.258, 1.0471]); assert.deepEqual(b.v.slice(0, 4), [-0.324, 2.6, 0.258, 0.3]); assert.match(a.src, /Q=0\.500/); assert.match(a.src, /k=0\.125/); assert.match(a.src, /a=u-k\[0\]\.w/);
  assert.equal(lift('void main(){float a=.123+1.5;}', 'k').v, null); console.log('셰이더 숫자 빼기 테스트 통과');
})().catch((e) => { console.error(e); process.exit(1); });
