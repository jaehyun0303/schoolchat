'use strict';
/* ☁️ 디톡 하늘섬 — 구름 위 섬에서 캐고, 쌓고, 만들고, 모험하는 블록 놀이터 (친구와 같이)
   규칙은 skymap.js(SkyMap), 블록이 바뀌는 순서는 서버(skyisle.js)가 정해요. app.js의 h, fill, api, toast, S를 같이 써요. */
const Sky = (() => {
  const M = window.SkyMap, { W, HT, B, I, idx, inside } = M, WW = W * W;
  const CS = 16, CN = W / CS;
  let THREE = null, root = null, G = null;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const isTouch = () => DTouch.on();
  const skyTouch = () => { if (!G || !G.wrap) return; const on = isTouch(); G.wrap.classList.toggle('mouse', !on); G.mouse = null; G.pad = [0, 0]; if (on && document.pointerLockElement) { G.drag = false; document.exitPointerLock(); } };
  addEventListener('dt-touch', skyTouch); // 디벗: 화면을 누르면 조이스틱이 나오고, 마우스를 쓰면 들어가요
  let CFG = { low: null, mute: false, sens: 1 };
  try { CFG = { ...CFG, ...JSON.parse(localStorage.getItem('sky-cfg') || '{}') }; } catch { /* 기본값 */ }
  if (CFG.low == null) CFG.low = DPerf.weak();
  const saveCfg = () => { try { localStorage.setItem('sky-cfg', JSON.stringify(CFG)); } catch { /* */ } };
  const MODE = { survival: ['🌙 모험', '밤에 그늘이가 나와요. 재료를 모아서 만들어요'], peaceful: ['🌼 평화', '적이 없어요. 느긋하게 모으고 지어요'], creative: ['🎨 자유', '블록이 끝없이 있고 날 수 있어요'] };

  // =========================================================  메뉴
  function open() {
    if (root) return;
    root = h('div', { class: 'sky' }); document.body.append(root); menu();
  }
  function close() { stop(); if (root) root.remove(); root = null; }
  async function menu(note) {
    stop(); if (!root) return;
    const box = h('div', { class: 'sky-menu' }); fill(root, box);
    let mode = 'survival', list = null;
    const go = async (path, body) => { try { const r = await api(path, body); if (r.id) start(r.id); } catch (ex) { toast(ex.message); } };
    const name = h('input', { type: 'text', maxlength: 16, placeholder: '세계 이름', 'aria-label': '세계 이름' }), code = h('input', { type: 'text', maxlength: 6, placeholder: '초대 코드 6자', 'aria-label': '초대 코드', class: 'sky-code' });
    const draw = () => fill(box,
      h('div', { class: 'sky-top' }, h('div', { class: 'sky-logo' }, h('b', null, '디톡 하늘섬'), h('i', null, '구름 위에서 캐고, 쌓고, 모험해요')), h('button', { type: 'button', class: 'sky-x', 'aria-label': '닫기', onclick: close }, '✕')),
      note && h('p', { class: 'sky-note' }, note),
      h('div', { class: 'sky-cols' },
        h('section', null, h('h3', null, '내 세계'),
          list === null ? h('p', { class: 'sky-dim' }, '불러오는 중…') : !list.length ? h('p', { class: 'sky-dim' }, '아직 세계가 없어요. 새로 만들거나 친구의 초대 코드로 들어가요.')
            : list.map((w) => h('div', { class: 'sky-w' },
              h('button', { type: 'button', class: 'sky-wgo', onclick: () => start(w.id) }, h('b', null, w.name), h('i', null, `${MODE[w.mode][0]} · ${w.mine ? '내가 만든 세계' : w.owner + '의 세계'} · ${w.members}명`), w.on > 0 && h('em', null, `지금 ${w.on}명 노는 중`)),
              h('button', { type: 'button', title: '초대 코드 복사', onclick: () => { navigator.clipboard?.writeText(w.code).catch(() => {}); toast(`초대 코드: ${w.code}`); } }, '초대 ' + w.code),
              h('button', { type: 'button', class: 'del', onclick: async () => { if (!confirm(w.mine ? `'${w.name}' 세계를 지울까요? 모두의 건물이 사라지고 되돌릴 수 없어요.` : '이 세계를 내 목록에서 뺄까요?')) return; try { await api('/api/sky/remove', { id: w.id }); menu(); } catch (ex) { toast(ex.message); } } }, w.mine ? '지우기' : '빼기')))),
        h('section', null, h('h3', null, '새 세계 만들기'), name,
          h('div', { class: 'sky-modes' }, Object.entries(MODE).map(([k, [t, d]]) => h('button', { type: 'button', class: k === mode ? 'on' : '', onclick: () => { mode = k; draw(); } }, h('b', null, t), h('i', null, d)))),
          h('button', { type: 'button', class: 'sky-go', onclick: () => go('/api/sky/worlds', { name: name.value.trim() || '우리 하늘섬', mode }) }, '만들고 들어가기'),
          h('h3', null, '친구 세계로 가기'), h('div', { class: 'sky-join' }, code, h('button', { type: 'button', class: 'sky-go', onclick: () => go('/api/sky/join', { code: code.value }) }, '들어가기')),
          h('h3', null, '설정'), opt('low', '저사양 모드 (멀리는 안 보이지만 부드러워요)'), opt('mute', '소리 끄기'))),
      h('p', { class: 'sky-dim' }, isTouch() ? '왼쪽 원을 밀어서 걷고, 화면을 끌어서 둘러봐요.' : 'WASD 걷기 · Shift 달리기 · Space 뛰기 · 왼쪽 클릭 캐기/공격 · 오른쪽 클릭 놓기/열기 · E 가방 · 1~9 고르기 · F 날기(자유) · Esc 메뉴'));
    draw();
    try { list = (await api('/api/sky/worlds')).list; } catch (ex) { list = []; toast(ex.message); }
    if (root && root.contains(box)) draw();
  }
  const opt = (k, label) => h('label', { class: 'sky-opt' }, h('input', { type: 'checkbox', checked: !!CFG[k], onchange: (e) => { CFG[k] = e.target.checked; saveCfg(); } }), label);

  // =========================================================  그림 (모두 코드로 그려요)
  const TS = 64, TILE = {}, tiles = [];
  function tile(name, draw) {
    const c = document.createElement('canvas'); c.width = c.height = TS;
    const g = c.getContext('2d', { willReadFrequently: true }), r = M.mulberry(tiles.length * 77 + 5);
    draw(g, r); TILE[name] = tiles.length; tiles.push(c);
  }
  const wash = (g, a, b) => { const l = g.createLinearGradient(0, 0, 0, TS); l.addColorStop(0, a); l.addColorStop(1, b || a); g.fillStyle = l; g.fillRect(0, 0, TS, TS); };
  // 가장자리를 넘는 점은 반대쪽에도 그려서 이어지게 해요
  const blob = (g, x, y, rx, ry, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; for (const dx of [-TS, 0, TS]) for (const dy of [-TS, 0, TS]) { g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, 0, 0, 7); g.fill(); } g.globalAlpha = 1; };
  const spots = (g, r, n, col, a, lo, hi) => { for (let i = 0; i < n; i++) { const s = lo + r() * (hi - lo); blob(g, r() * TS, r() * TS, s, s * (0.6 + r() * 0.4), col, a); } };
  const pillow = (g, x, y, w, hh, rad, col, hi) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, hh, rad); g.fill(); g.globalAlpha = 0.4; g.fillStyle = hi || '#fff'; g.beginPath(); g.roundRect(x + 4, y + 3, w - 8, Math.max(3, hh * 0.16), 3); g.fill(); g.globalAlpha = 1; };
  const stone = (a, b, d) => (g, r) => { wash(g, a); spots(g, r, 7, b, 0.55, 8, 16); spots(g, r, 9, d, 0.35, 2, 5); };
  const gemOn = (base, cols) => (g, r) => { base(g, r); for (let i = 0; i < 5; i++) { const x = 12 + r() * 40, y = 12 + r() * 40, s = 5 + r() * 5; g.fillStyle = cols[1]; g.beginPath(); g.moveTo(x, y - s - 2); g.lineTo(x + s, y); g.lineTo(x, y + s + 2); g.lineTo(x - s, y); g.fill(); g.fillStyle = cols[0]; g.beginPath(); g.moveTo(x, y - s - 2); g.lineTo(x + s * 0.4, y); g.lineTo(x, y + s * 0.5); g.lineTo(x - s, y); g.fill(); } };
  const FACE = {}; // 블록 → [위, 옆, 아래]
  function paint() {
    if (tiles.length) return;
    const moon = stone('#b3add9', '#c6c1e8', '#8f88bd'), echo = stone('#3f5f74', '#4f7488', '#2d4659'), night = stone('#3c3a63', '#4c4a7c', '#a9a5ff');
    const meadow = (a, b, c) => (g, r) => { wash(g, a); spots(g, r, 10, b, 0.6, 6, 13); for (let i = 0; i < 16; i++) { const x = r() * TS, y = r() * TS; g.strokeStyle = c; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.arc(x, y, 3, 3.6, 5.8); g.stroke(); } };
    const soil = (g, r) => { wash(g, '#c98f74', '#b87d66'); spots(g, r, 9, '#d8a48a', 0.6, 4, 9); spots(g, r, 7, '#9d6655', 0.5, 2, 4); };
    const skirt = (a, b) => (g, r) => { soil(g, r); g.fillStyle = a; g.fillRect(0, 0, TS, 14); for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(8 + i * 16, 14, 9, 7 + (i % 2) * 5, 0, 0, 7); g.fill(); } g.fillStyle = b; g.fillRect(0, 0, TS, 5); };
    const brick = (a, b, hi) => (g) => { wash(g, a); for (let y = 0; y < 2; y++) for (let x = -1; x < 2; x++) pillow(g, x * 32 + (y ? 18 : 2), y * 32 + 2, 28, 28, 8, b, hi); };
    const leaf = (a, b, c) => (g, r) => { for (let i = 0; i < 34; i++) blob(g, r() * TS, r() * TS, 7, 6, [a, b, c][i % 3]); };
    const clear = (f) => (g, r) => f(g, r);
    const plank = (g) => { wash(g, '#e79a80'); for (let i = 0; i < 3; i++) pillow(g, 1, i * 21.3 + 1, TS - 2, 19, 6, i % 2 ? '#f0ab92' : '#eda289', '#ffd9c9'); };
    tile('grass', meadow('#7edcc0', '#95e8cf', '#4fb89c')); tile('grassS', skirt('#7edcc0', '#a5efd9')); tile('soil', soil);
    tile('frost', meadow('#dfeaff', '#f4f8ff', '#a9bfe8')); tile('frostS', skirt('#dfeaff', '#ffffff'));
    tile('moon', moon); tile('water', (g, r) => { wash(g, '#5fc4e8', '#4db3e0'); spots(g, r, 8, '#9be4f7', 0.4, 6, 14); });
    tile('trunk', (g) => { wash(g, '#b8566b'); for (let i = 0; i < 4; i++) { pillow(g, i * 16 + 1, -8, 14, 80, 7, i % 2 ? '#c9667a' : '#d27486', '#f0a3ae'); } for (let i = 0; i < 5; i++) blob(g, 8 + (i * 27) % 56, 8 + i * 13, 3, 3, '#f7c3c4', 0.8); });
    tile('trunkT', (g) => { wash(g, '#c9667a'); for (const [r, c] of [[26, '#f2b3b5'], [19, '#e39199'], [12, '#f7c9c6'], [5, '#d27486']]) blob(g, 32, 32, r, r, c); });
    tile('leaf', clear(leaf('#ff9e9a', '#ffb5a6', '#f58390'))); tile('leafF', clear(leaf('#8fb6f2', '#b3d0fb', '#7399e0'))); tile('plank', plank);
    tile('sand', (g, r) => { wash(g, '#ffe3a1', '#fbd98d'); spots(g, r, 6, '#fff0c2', 0.6, 6, 14); for (let i = 0; i < 5; i++) star(g, r() * 50 + 7, r() * 50 + 7, 4, '#f2b95c'); });
    tile('glass', (g) => { g.strokeStyle = '#d6fbff'; g.lineWidth = 6; g.beginPath(); g.roundRect(3, 3, 58, 58, 14); g.stroke(); g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(16, 28); g.lineTo(28, 16); g.stroke(); });
    tile('ember', gemOn(moon, ['#ffd27a', '#ff8a4c'])); tile('green', gemOn(moon, ['#a6f5cf', '#3fa97f'])); tile('starO', (g, r) => { moon(g, r); star(g, 22, 24, 12, '#ffe07a'); star(g, 44, 44, 9, '#fff0b3'); });
    tile('benchT', (g, r) => { plank(g, r); g.strokeStyle = '#7b5bd6'; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 18, 0, 7); g.stroke(); star(g, 32, 32, 9, '#fff4c9'); });
    tile('benchS', (g, r) => { plank(g, r); pillow(g, 0, 0, TS, 16, 4, '#8d6fe0', '#c4b1ff'); pillow(g, 14, 26, 36, 26, 8, '#fff4e2'); blob(g, 32, 39, 4, 4, '#8d6fe0'); });
    tile('kiln', (g, r) => { brick('#8a6f8f', '#a98aa9', '#d9bfd6')(g, r); g.fillStyle = '#3a2540'; g.beginPath(); g.ellipse(32, 46, 19, 20, 0, 0, 7); g.fill(); blob(g, 32, 52, 13, 12, '#ff9a4d'); blob(g, 32, 56, 7, 8, '#ffe28a'); });
    tile('kilnT', brick('#8a6f8f', '#a98aa9', '#d9bfd6'));
    tile('box', (g) => { wash(g, '#5aa9c9'); pillow(g, 3, 3, 58, 24, 9, '#7cc7e3'); pillow(g, 3, 30, 58, 31, 9, '#69b8d6'); star(g, 32, 29, 10, '#ffe59a'); });
    tile('lamp', (g) => { wash(g, '#fff1b8', '#ffd278'); blob(g, 32, 34, 18, 18, '#fffbe6'); g.fillStyle = '#7b5bd6'; g.fillRect(0, 0, TS, 9); g.fillRect(0, 55, TS, 9); });
    tile('bed', (g) => { wash(g, '#ffc2d8'); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) pillow(g, x * 16 + 1, y * 16 + 1, 14, 14, 5, (x + y) % 2 ? '#ffd9e6' : '#ff9fc2'); });
    tile('beacon', (g) => { wash(g, '#fff7d1', '#c9b6ff'); star(g, 32, 32, 26, '#ffd95c'); star(g, 32, 32, 13, '#ffffff'); });
    tile('wind', (g) => { wash(g, '#c9fff1', '#8fe6e0'); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.lineCap = 'round'; for (const k of [0, 1]) { g.beginPath(); for (let t = 0; t < 26; t++) { const a = t * 0.32 + k * Math.PI; g.lineTo(32 + Math.cos(a) * t, 32 + Math.sin(a) * t); } g.stroke(); } });
    tile('cloud', (g, r) => { wash(g, '#ffffff', '#eef4ff'); spots(g, r, 8, '#dbe7ff', 0.5, 7, 15); }); tile('mbrick', brick('#8f88bd', '#b3add9', '#e2defa'));
    [['#ff8fa3', '#ff7490'], ['#ffb066', '#fb9d49'], ['#ffe36e', '#f8d548'], ['#9be37d', '#83d463'], ['#6fc3ff', '#51aef5'], ['#b79bff', '#a183f5']].forEach(([a, b], i) => tile('wall' + i, (g) => { wash(g, b); pillow(g, 3, 3, 58, 58, 14, a); }));
    const stalk = (g, c, x, t) => { g.strokeStyle = c; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(32, 64); g.quadraticCurveTo(32, 46, x, t); g.stroke(); };
    tile('crop0', (g) => { for (const x of [18, 32, 46]) { g.strokeStyle = '#59c48f'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 2, 48); g.stroke(); } });
    tile('crop1', (g) => { for (const x of [12, 25, 38, 51]) { g.strokeStyle = '#6fce86'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 3, 30); g.stroke(); } });
    tile('crop2', (g) => { for (const x of [12, 25, 38, 51]) { g.strokeStyle = '#d9b24a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 2, 24); g.stroke(); for (let k = 0; k < 3; k++) blob(g, x + 2, 14 + k * 9, 5, 5, k % 2 ? '#ffd96b' : '#ffe89c'); } });
    tile('flower', (g) => { stalk(g, '#59c48f', 32, 26); ['#ff8fa3', '#ffd166', '#7cc7ff', '#b79bff'].forEach((c, i) => { const a = i * 1.571 + 0.5; blob(g, 32 + Math.cos(a) * 9, 20 + Math.sin(a) * 9, 7, 7, c); }); blob(g, 32, 20, 4, 4, '#fff'); });
    tile('shroom', (g) => { for (const [x, y, s] of [[22, 40, 12], [42, 30, 15]]) { g.fillStyle = '#eafcff'; g.fillRect(x - 3, y, 6, 64 - y); g.fillStyle = '#5fe0e6'; g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, Math.PI, 0); g.fill(); blob(g, x - 3, y - 5, 3, 2, '#eafcff'); } });
    tile('sapling', (g) => { stalk(g, '#b8566b', 32, 30); blob(g, 22, 26, 11, 7, '#ff9e9a'); blob(g, 42, 24, 11, 7, '#ffb5a6'); blob(g, 32, 14, 9, 7, '#f58390'); });
    tile('ruin', (g, r) => { stone('#8fa7a0', '#a7beb6', '#6d857e')(g, r); g.strokeStyle = '#d7efe6'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 16, 0.6, 5.4); g.stroke(); blob(g, 32, 32, 4, 4, '#d7efe6'); });
    tile('door', (g, r) => { plank(g, r); g.clearRect(20, 8, 24, 18); g.strokeStyle = '#b8566b'; g.lineWidth = 5; g.beginPath(); g.roundRect(3, 3, 58, 58, 12); g.stroke(); g.beginPath(); g.roundRect(19, 7, 26, 20, 8); g.stroke(); blob(g, 50, 42, 4, 4, '#ffe59a'); });
    tile('echo', echo); tile('moss', (g, r) => { wash(g, '#2f8f8a'); spots(g, r, 12, '#46c2ae', 0.6, 5, 11); spots(g, r, 8, '#b8fff0', 0.8, 1.5, 3); }); tile('mossS', (g, r) => { echo(g, r); g.fillStyle = '#2f8f8a'; g.fillRect(0, 0, TS, 11); for (let i = 0; i < 4; i++) blob(g, 8 + i * 16, 12, 8, 5 + (i % 2) * 6, '#2f8f8a'); });
    tile('song', (g) => { wash(g, '#c98bff', '#ff9ad5'); for (const [x, w] of [[2, 18], [22, 20], [44, 18]]) pillow(g, x, -6, w, 76, 8, '#e3b0ff', '#fff'); });
    tile('echoO', gemOn(echo, ['#e2f6ff', '#6fc6ff'])); tile('night', (g, r) => { night(g, r); star(g, 20, 40, 4, '#fff6cc'); star(g, 47, 17, 3, '#fff6cc'); });
    tile('lampOff', (g) => { wash(g, '#55527f'); star(g, 32, 32, 24, '#38355e'); }); tile('lampOn', (g) => { wash(g, '#ffe9a3'); star(g, 32, 32, 26, '#ffb84d'); star(g, 32, 32, 14, '#fff'); });
    const bell = (a, b, c) => (g) => { g.fillStyle = a; g.beginPath(); g.moveTo(10, 54); g.quadraticCurveTo(18, 44, 18, 28); g.arc(32, 26, 14, Math.PI, 0); g.quadraticCurveTo(46, 44, 54, 54); g.fill(); g.fillStyle = b; g.fillRect(10, 48, 44, 6); blob(g, 32, 58, 6, 5, c); blob(g, 32, 9, 4, 4, c); blob(g, 26, 28, 4, 8, '#fff', 0.5); };
    tile('bell', bell('#6fd3c7', '#3e9e98', '#ffe59a')); tile('sbell', bell('#8d7bff', '#5c49d6', '#ffe07a'));
    tile('pot', (g) => { wash(g, '#5b5fa8'); pillow(g, 0, 4, TS, 12, 5, '#8186d6', '#c9ccff'); star(g, 32, 38, 13, '#ffd1ec'); });
    tile('potT', (g, r) => { wash(g, '#5b5fa8'); blob(g, 32, 32, 25, 25, '#ff9fd0'); spots(g, r, 1, '#ffd1ec', 0.9, 6, 8); blob(g, 24, 26, 6, 5, '#ffe3f3'); blob(g, 41, 38, 4, 4, '#ffe3f3'); });
    tile('rune', (g) => { wash(g, '#3f3a86', '#5a4fb8'); star(g, 32, 34, 15, '#ffe59a'); }); tile('runeT', (g) => { wash(g, '#4a43a0'); g.strokeStyle = '#ffe59a'; g.lineWidth = 3; for (const r of [27, 17]) { g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); } for (let i = 0; i < 6; i++) blob(g, 32 + Math.cos(i * 1.047) * 22, 32 + Math.sin(i * 1.047) * 22, 4, 4, '#fff'); star(g, 32, 32, 8, '#fff'); });
    const wireT = (a, b, on) => (g) => { wash(g, '#3b3566'); g.strokeStyle = a; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 32); g.lineTo(64, 32); g.moveTo(32, 0); g.lineTo(32, 64); g.stroke(); blob(g, 32, 32, 13, 13, b); if (on) for (const [x, y] of [[10, 32], [54, 32], [32, 10], [32, 54]]) blob(g, x, y, 4, 4, '#fff'); };
    tile('wire', wireT('#6b8f7a', '#87ab93')); tile('wireOn', wireT('#c6ff5e', '#f4ffc9', 1));
    const knob = (a, b, x) => (g) => { wash(g, a); pillow(g, 6, 6, 52, 52, 14, '#fff6e4'); blob(g, x, 32, 15, 15, b); };
    tile('swOff', knob('#7a6fb0', '#87ab93', 22)); tile('swOn', knob('#7a6fb0', '#a8ec3f', 42)); tile('btOff', knob('#c9677a', '#ff9fb0', 32)); tile('btOn', knob('#8f3f55', '#ffe59a', 32));
    tile('plOff', (g) => { wash(g, '#d8a48a'); pillow(g, 5, 5, 54, 54, 14, '#f0c3ab'); star(g, 32, 32, 13, '#c98f74'); }); tile('plOn', (g) => { wash(g, '#b98468'); pillow(g, 9, 9, 46, 46, 12, '#dcae95'); star(g, 32, 32, 13, '#c6ff5e'); });
    tile('blOff', (g) => { wash(g, '#5d6f66'); pillow(g, 6, 6, 52, 52, 18, '#7f9488'); blob(g, 32, 34, 11, 11, '#9db3a6'); }); tile('blOn', (g) => { wash(g, '#c6e95c'); pillow(g, 6, 6, 52, 52, 18, '#eaffa8'); blob(g, 32, 34, 14, 14, '#ffffff'); });
    const torch = (a, m) => (g) => { wash(g, a); blob(g, 32, 28, 17, 17, '#ffffff', 0.7); g.fillStyle = '#4a4470'; g.font = '900 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m, 32, 30); };
    tile('invOff', torch('#8a8399', '!')); tile('invOn', torch('#ff9f5e', '!')); tile('dlOff', torch('#8397a8', '…')); tile('dlOn', torch('#5ec8ff', '…'));
    tile('ghost', (g) => { wash(g, '#b9a9f0'); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) pillow(g, x * 32 + 3, y * 32 + 3, 26, 26, 9, (x + y) % 2 ? '#d5caff' : '#c7b9fa'); });
    tile('ghostO', (g) => { g.strokeStyle = '#d5caff'; g.lineWidth = 5; for (const [x, y] of [[6, 6], [46, 6], [6, 46], [46, 46]]) { g.beginPath(); g.roundRect(x, y, 12, 12, 4); g.stroke(); } });
    tile('note', (g, r) => { plank(g, r); blob(g, 32, 32, 20, 20, '#fff4e2'); g.fillStyle = '#7b5bd6'; g.font = '900 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', 32, 34); });
    tile('cmd', (g) => { wash(g, '#ff8f5e', '#ff6f91'); pillow(g, 7, 11, 50, 42, 10, '#3a2a5e', '#6d559e'); g.strokeStyle = '#ffe59a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(17, 24); g.lineTo(26, 32); g.lineTo(17, 40); g.moveTo(32, 42); g.lineTo(46, 42); g.stroke(); });
    tile('pushF', (g) => { wash(g, '#6fc3ff'); pillow(g, 5, 5, 54, 54, 14, '#a6dcff'); g.fillStyle = '#3b7fc4'; g.beginPath(); g.moveTo(32, 15); g.lineTo(49, 36); g.lineTo(38, 36); g.lineTo(38, 49); g.lineTo(26, 49); g.lineTo(26, 36); g.lineTo(15, 36); g.fill(); }); tile('pushS', (g) => { wash(g, '#8f88bd'); pillow(g, 4, 4, 56, 24, 8, '#b3add9'); pillow(g, 4, 34, 56, 26, 8, '#a59ecf'); });
    const same = (id, t) => { FACE[id] = [t, t, t].map((k) => TILE[k]); };
    const three = (id, a, b, c) => { FACE[id] = [a, b, c].map((k) => TILE[k]); };
    three(1, 'grass', 'grassS', 'soil'); same(2, 'soil'); same(3, 'moon'); same(4, 'water'); three(5, 'trunkT', 'trunk', 'trunkT'); same(6, 'leaf'); same(7, 'plank'); same(8, 'sand'); same(9, 'glass'); same(10, 'ember'); same(11, 'green'); same(12, 'starO');
    three(13, 'benchT', 'benchS', 'plank'); three(14, 'kilnT', 'kiln', 'kilnT'); same(15, 'box'); same(16, 'lamp'); same(17, 'bed'); same(18, 'beacon'); three(19, 'wind', 'ruin', 'ruin'); same(20, 'cloud'); same(21, 'mbrick'); for (let i = 0; i < 6; i++) same(22 + i, 'wall' + i);
    same(28, 'crop0'); same(29, 'crop1'); same(30, 'crop2'); same(31, 'flower'); same(32, 'shroom'); three(33, 'frost', 'frostS', 'soil'); same(34, 'leafF'); same(35, 'ruin'); same(36, 'door'); same(37, 'door'); same(38, 'sapling');
    same(39, 'echo'); same(40, 'song'); same(41, 'echoO'); three(42, 'moss', 'mossS', 'echo'); same(43, 'night'); same(44, 'lampOff'); same(45, 'lampOn'); same(46, 'bell'); same(47, 'sbell'); three(48, 'potT', 'pot', 'pot'); three(49, 'runeT', 'rune', 'rune');
    ['wire', 'wireOn', 'swOff', 'swOn', 'btOff', 'btOn', 'plOff', 'plOn', 'blOff', 'blOn', 'invOff', 'invOn', 'dlOff', 'dlOn', 'ghost', 'ghostO', 'note', 'cmd'].forEach((t, i) => same(50 + i, t)); same(78, 'pushF');
    for (let d = 0; d < 10; d++) { three(68 + d, 'pushS', 'pushF', 'pushS'); const f = [0, 1, 4, 5, 2][d % 5]; FACE[68 + d].six = [0, 1, 2, 3, 4, 5].map((k) => TILE[k === f ? 'pushF' : 'pushS']); }
  }
  function star(g, x, y, r, c) { g.fillStyle = c; g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = r * 0.35; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.5708, q = i % 2 ? r * 0.45 : r * 0.85; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke(); }
  // 물건 그림 (가방·손)
  const ICON = new Map(), ICONC = new Map();
  function icon(id) {
    if (ICON.has(id)) return ICON.get(id);
    paint();
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), it = I[id];
    if (it.block && !['cross', 'open', 'flat', 'stub'].includes(B[id].shape) && id !== 46 && id !== 47) {
      const [t, s] = FACE[id], low = B[id].shape === 'low' ? 0.5 : 1;
      const face = (k, m, dark) => { g.save(); g.setTransform(...m); g.drawImage(tiles[k], 0, 0, 64, 64); if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(35,20,70,${dark})`; g.fillRect(0, 0, 64, 64); } g.restore(); };
      const k = 26 / 64, y0 = 5 + (1 - low) * 26;
      face(s, [k, k / 2, 0, k * low * 1.05, 6, y0 + 13], 0.12); face(s, [k, -k / 2, 0, k * low * 1.05, 32, y0 + 26], 0.28); face(t, [k, -k / 2, k, k / 2, 6, y0 + 13], 0);
    } else if (it.block) g.drawImage(tiles[FACE[id][1]], 4, 4, 56, 56);
    else if (it.kind != null) {
      g.translate(32, 32); g.rotate(0.7); g.lineCap = 'round';
      const st = (x, y, x2, y2, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); };
      if (it.kind !== 3) st(0, 26, 0, -16, 6, '#8d5a6d');
      g.fillStyle = it.col; g.strokeStyle = 'rgba(50,30,80,.45)'; g.lineWidth = 2; g.beginPath();
      if (it.kind === 0) { g.moveTo(-25, -4); g.quadraticCurveTo(0, -36, 25, -4); g.quadraticCurveTo(0, -20, -25, -4); } else if (it.kind === 1) { g.moveTo(-3, -24); g.quadraticCurveTo(26, -32, 22, -2); g.quadraticCurveTo(10, -10, -3, -8); } else if (it.kind === 2) g.ellipse(0, -18, 10, 13, 0, 0, 7); else { g.moveTo(-6, 10); g.lineTo(-6, -20); g.quadraticCurveTo(0, -34, 6, -20); g.lineTo(6, 10); }
      g.closePath(); g.fill(); g.stroke();
      if (it.kind === 3) { st(-12, 12, 12, 12, 6, '#7b5bd6'); st(0, 14, 0, 26, 6, '#8d5a6d'); }
    } else if (it.vial) { g.fillStyle = '#eefaff'; g.beginPath(); g.roundRect(25, 8, 14, 16, 4); g.fill(); g.beginPath(); g.arc(32, 38, 19, 0, 7); g.fill(); g.fillStyle = it.vial; g.beginPath(); g.arc(32, 38, 15, -0.3, 3.44); g.fill(); g.fillStyle = '#b8566b'; g.fillRect(26, 5, 12, 7); g.strokeStyle = 'rgba(48,34,92,.5)'; g.lineWidth = 2.5; g.beginPath(); g.arc(32, 38, 19, 0, 7); g.stroke(); } else if (it.gem) { g.fillStyle = it.gem; g.strokeStyle = 'rgba(50,30,80,.4)'; g.lineWidth = 3; g.beginPath(); g.roundRect(12, 20, 40, 26, 11); g.fill(); g.stroke(); g.globalAlpha = 0.6; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(19, 25, 18, 5, 3); g.fill(); } else { g.font = '44px "Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.emo, 32, 35); }
    const url = c.toDataURL(); ICON.set(id, url); ICONC.set(id, c); return url;
  }

  // =========================================================  세계 화면 (빛 + 덩어리)
  const VERT = `in vec3 uvl; in vec3 lit; out vec3 vU; out vec3 vL; out float vF;
    void main(){ vU=uvl; vL=lit; vec4 p=modelViewMatrix*vec4(position,1.0); vF=length(p.xyz); gl_Position=projectionMatrix*p; }`;
  const FRAG = `precision highp sampler2DArray; uniform sampler2DArray map; uniform vec3 sun; uniform vec3 amb; uniform vec3 fogC; uniform vec2 fog; uniform float alpha; uniform float t; in vec3 vU; in vec3 vL; in float vF; out vec4 outC;
    void main(){ vec2 u=vU.xy; if(alpha<1.0) u+=vec2(sin(t+vU.y*6.0),cos(t*0.8+vU.x*6.0))*0.03; vec4 c=texture(map,vec3(u,floor(vU.z+0.5))); if(alpha==1.0&&c.a<0.45) discard;
      vec3 l=max(sun*pow(vL.x,1.5),amb)+vec3(1.0,0.84,0.62)*pow(vL.y,1.5); l=min(l,vec3(1.12))*vL.z;
      outC=vec4(mix(min(c.rgb,1.0)*l,fogC,smoothstep(fog.x,fog.y,vF)),alpha); }`;
  const DIRS = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const SHADE = [0.86, 0.86, 1, 0.62, 0.78, 0.78], CORNER = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const BOX = { lamp: [0.32, 0, 0.32, 0.68, 0.55, 0.68], low: [0, 0, 0, 1, 0.45, 1], flat: [0, 0, 0, 1, 0.07, 1], stub: [0.25, 0, 0.25, 0.75, 0.3, 0.75], arm: [0.2, 0.2, 0.2, 0.8, 0.8, 0.8] };
  const OPQ = new Uint8Array(256), SOL = new Uint8Array(256), EMI = new Uint8Array(256);
  for (const k in B) { OPQ[k] = B[k].opaque ? 1 : 0; SOL[k] = B[k].solid ? 1 : 0; EMI[k] = B[k].light; }
  const at = (x, y, z) => (inside(x, y, z) ? G.D[idx(x, y, z)] : 0);
  // 빛: 위 4비트 = 하늘빛, 아래 4비트 = 등불빛. box만 다시 계산할 수 있어요
  function light(x0, z0, x1, z1) {
    const D = G.D, L = G.L, sky = G.dim !== 1, qs = [], qb = [];
    x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(W - 1, x1); z1 = Math.min(W - 1, z1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { let open = sky; for (let y = HT - 1; y >= 0; y--) { const i = idx(x, y, z), b = D[i]; if (OPQ[b]) open = false; L[i] = (open ? 240 : 0) | EMI[b]; if (EMI[b]) qb.push(i); } }
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let y = 0; y < HT; y++) { // 하늘빛이 옆으로 번지는 경계
      const i = idx(x, y, z); if (L[i] >> 4 !== 15) continue;
      if ((x > x0 && L[i - 1] < 240 && !OPQ[D[i - 1]]) || (x < x1 && L[i + 1] < 240 && !OPQ[D[i + 1]]) || (z > z0 && L[i - W] < 240 && !OPQ[D[i - W]]) || (z < z1 && L[i + W] < 240 && !OPQ[D[i + W]])) qs.push(i);
    }
    const edge = (x, z) => { for (let y = 0; y < HT; y++) { const i = idx(x, y, z); if (L[i] >> 4 > 1) qs.push(i); if ((L[i] & 15) > 1) qb.push(i); } };
    for (let z = z0; z <= z1; z++) { if (x0 > 0) edge(x0 - 1, z); if (x1 < W - 1) edge(x1 + 1, z); }
    for (let x = x0; x <= x1; x++) { if (z0 > 0) edge(x, z0 - 1); if (z1 < W - 1) edge(x, z1 + 1); }
    const run = (q, sh) => {
      for (let k = 0; k < q.length; k++) {
        const i = q[k], v = ((L[i] >> sh) & 15) - 1; if (v <= 0) continue;
        const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / WW);
        const go = (j) => { if (!OPQ[D[j]] && ((L[j] >> sh) & 15) < v) { L[j] = (L[j] & (sh ? 15 : 240)) | (v << sh); q.push(j); } };
        if (x > x0) go(i - 1); if (x < x1) go(i + 1); if (z > z0) go(i - W); if (z < z1) go(i + W); if (y > 0) go(i - WW); if (y < HT - 1) go(i + WW);
      }
    };
    run(qs, 4); run(qb, 0);
  }
  function mesh(cx, cz) {
    const D = G.D, L = G.L, out = [new Buf(), new Buf()];
    const lAt = (x, y, z) => (inside(x, y, z) ? L[idx(x, y, z)] : G.dim === 1 ? 0 : 240);
    for (let y = 0; y < HT; y++) for (let z = cz * CS; z < cz * CS + CS; z++) for (let x = cx * CS; x < cx * CS + CS; x++) {
      const b = D[idx(x, y, z)]; if (!b) continue;
      const d = B[b], F = FACE[b], o = out[b === 4 ? 1 : 0];
      if (d.shape === 'cross' || d.shape === 'open' || b === 46 || b === 47) {
        const l = lAt(x, y, z), s = (l >> 4) / 15, e = (l & 15) / 15, q = d.shape === 'open' ? [[0.06, 0, 0.06, 1]] : [[0.12, 0.12, 0.88, 0.88], [0.12, 0.88, 0.88, 0.12]];
        for (const [ax, az, bx, bz] of q) for (const f of [0, 1]) o.quad([[ax, 0, az], [bx, 0, bz], [bx, 1, bz], [ax, 1, az]].map((p) => [x + p[0], y + p[1], z + p[2]]), F[1], [s, s, s, s], [e, e, e, e], [1, 1, 1, 1], f);
        continue;
      }
      const box = BOX[d.shape] || (b === 4 && at(x, y + 1, z) !== 4 ? [0, 0, 0, 1, 0.86, 1] : null);
      for (let f = 0; f < 6; f++) {
        const [n, u, v] = DIRS[f], nx = x + n[0], ny = y + n[1], nz = z + n[2], nb = at(nx, ny, nz);
        if (!(box && b !== 4) && (OPQ[nb] || nb === b)) continue;
        if (box && b === 4 && f !== 2 && OPQ[nb]) continue;
        const P = [], sl = [], bl = [], ao = [];
        for (const [su, sv] of CORNER) {
          const p = [0, 1, 2].map((k) => 0.5 + n[k] / 2 + u[k] * (su - 0.5) + v[k] * (sv - 0.5));
          P.push(box ? [x + (p[0] ? box[3] : box[0]), y + (p[1] ? box[4] : box[1]), z + (p[2] ? box[5] : box[2])] : [x + p[0], y + p[1], z + p[2]]);
          if (box) { const l = Math.max(lAt(x, y, z), 0); sl.push((l >> 4) / 15); bl.push((l & 15) / 15); ao.push(SHADE[f]); continue; }
          const a = su * 2 - 1, c = sv * 2 - 1, ux = u[0] * a, uy = u[1] * a, uz = u[2] * a, vx = v[0] * c, vy = v[1] * c, vz = v[2] * c;
          const s1 = OPQ[at(nx + ux, ny + uy, nz + uz)], s2 = OPQ[at(nx + vx, ny + vy, nz + vz)], s3 = OPQ[at(nx + ux + vx, ny + uy + vy, nz + uz + vz)];
          let S1 = 0, B1 = 0, c1 = 0; const inc = (l) => { S1 += l >> 4; B1 += l & 15; c1++; };
          inc(lAt(nx, ny, nz)); if (!s1) inc(lAt(nx + ux, ny + uy, nz + uz)); if (!s2) inc(lAt(nx + vx, ny + vy, nz + vz)); if (!s3 && !(s1 && s2)) inc(lAt(nx + ux + vx, ny + uy + vy, nz + uz + vz));
          sl.push(S1 / c1 / 15); bl.push(Math.max(B1 / c1, EMI[b] * 0.8) / 15); ao.push(SHADE[f] * (1 - (s1 && s2 ? 3 : s1 + s2 + s3) * 0.13));
        }
        o.quad(P, F.six ? F.six[f] : F[f === 2 ? 0 : f === 3 ? 2 : 1], sl, bl, ao, 0);
      }
    }
    const ch = G.chunks[cx + cz * CN];
    out.forEach((o, k) => {
      if (ch[k]) { G.scene.remove(ch[k]); ch[k].geometry.dispose(); ch[k] = null; }
      if (!o.i.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uvl', new THREE.Float32BufferAttribute(o.u, 3)); g.setAttribute('lit', new THREE.Float32BufferAttribute(o.l, 3)); g.setIndex(o.i);
      ch[k] = new THREE.Mesh(g, G.mat[k]); ch[k].renderOrder = k; ch[k].matrixAutoUpdate = false; G.scene.add(ch[k]);
    });
  }
  class Buf {
    constructor() { this.p = []; this.u = []; this.l = []; this.i = []; }
    quad(P, t, s, b, a, flip) {
      const n = this.p.length / 3;
      for (let k = 0; k < 4; k++) { this.p.push(...P[k]); this.u.push(CORNER[k][0], 1 - CORNER[k][1], t); this.l.push(s[k], b[k], a[k]); }
      const w = a[0] + a[2] < a[1] + a[3]; // 그늘이 매끈하게 이어지는 쪽으로 나눠요
      const t2 = w ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
      if (flip) t2.reverse(); for (const q of t2) this.i.push(n + q);
    }
  }
  function setAt(i, b, quiet) {
    if (G.D[i] === b) return;
    const old = G.D[i]; G.D[i] = b;
    const x = i % W, z = Math.floor(i / W) % W, y = Math.floor(i / WW);
    if (OPQ[old] !== OPQ[b] || EMI[old] !== EMI[b]) G.relit.push([x, z]); else touch(x, z, 1);
    if (!b && old !== 4 && !quiet) puff(x + 0.5, y + 0.5, z + 0.5, old);
  }
  function touch(x, z, r) { for (let cz = Math.max(0, (z - r) >> 4); cz <= Math.min(CN - 1, (z + r) >> 4); cz++) for (let cx = Math.max(0, (x - r) >> 4); cx <= Math.min(CN - 1, (x + r) >> 4); cx++) G.dirty.add(cx + cz * CN); }

  // =========================================================  생물 · 친구 모습
  function mat(col, glow) {
    const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector3((col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255) }, l: { value: 1 }, hurt: { value: 0 }, glow: { value: glow || 0 }, fogC: G.uni.fogC, fog: G.uni.fog },
      vertexShader: 'varying vec3 n; varying float f; void main(){ n=normalize(mat3(modelMatrix)*normal); vec4 p=modelViewMatrix*vec4(position,1.0); f=length(p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform vec3 c; uniform float l; uniform float hurt; uniform float glow; uniform vec3 fogC; uniform vec2 fog; varying vec3 n; varying float f; void main(){ float s=0.78+0.22*dot(normalize(n),normalize(vec3(0.4,1.0,0.3))); vec3 k=c*max(l*s,glow); gl_FragColor=vec4(mix(mix(k,vec3(1.0,0.35,0.4),hurt*0.6),fogC,smoothstep(fog.x,fog.y,f)),1.0); }' });
    return m;
  }
  function model(kind, seed) {
    const g = new THREE.Group(), mats = [], mk = (c, gl) => { const m = mat(c, gl); mats.push(m); return m; };
    const ball = (m, x, y, z, a, b, c) => { const o = new THREE.Mesh(G.geo.ball, m); o.position.set(x, y, z); o.scale.set(a, b ?? a, c ?? a); g.add(o); return o; };
    const eyes = (y, z, d, s) => { const k = mk(0x2b2142, 0.15); ball(k, d, y, z, s, s * 1.4, s * 0.6); ball(k, -d, y, z, s, s * 1.4, s * 0.6); };
    const legs = [];
    if (kind === 'mong') { const w = mk(0xfff3fb), f = mk(0xffb8cf); ball(w, 0, 0.55, 0, 0.42, 0.38, 0.45); for (const [a, b, c] of [[0.25, 0.75, 0.1], [-0.25, 0.72, -0.1], [0, 0.85, -0.2], [0.2, 0.6, -0.3], [-0.22, 0.6, 0.2]]) ball(w, a, b, c, 0.22); ball(f, 0, 0.55, 0.42, 0.2, 0.18, 0.14); eyes(0.6, 0.53, 0.09, 0.03); for (const [a, c] of [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) legs.push(ball(f, a, 0.12, c, 0.09, 0.14)); const ant = ball(mk(0xffd166, 0.7), 0, 1.15, 0.15, 0.08); ant.userData.bob = 1; } // 솜사탕 같은 몽실이
    if (kind === 'tong') { const s = mk(0x7fd6c2), c = mk(0xff8f86), d = mk(0xfff1d0); ball(s, 0, 0.35, 0, 0.36, 0.3, 0.42); ball(c, 0, 0.58, -0.04, 0.48, 0.32, 0.5); for (const [a, b, e] of [[0.25, 0.82, 0.1], [-0.2, 0.84, -0.15], [0, 0.88, 0.2]]) ball(d, a, b, e, 0.09, 0.05, 0.09); ball(s, 0, 0.4, 0.45, 0.2); eyes(0.46, 0.62, 0.1, 0.035); for (const [a, e] of [[0.25, 0.25], [-0.25, 0.25], [0.25, -0.25], [-0.25, -0.25]]) legs.push(ball(s, a, 0.1, e, 0.1, 0.12)); } // 버섯 등딱지 통통이
    const paws = (m, w2, l, y) => { for (const [a, b] of [[w2, l], [-w2, l], [w2, -l], [-w2, -l]]) legs.push(ball(m, a, y, b, 0.07, y, 0.07)); };
    if (kind === 'fox') { const s = mk(0x5fb7d9), w = mk(0xf6fbff), e = mk(0xffc552); ball(s, 0, 0.42, 0, 0.23, 0.22, 0.38); ball(s, 0, 0.66, 0.36, 0.24, 0.21, 0.22); ball(w, 0, 0.6, 0.55, 0.11, 0.08, 0.1); eyes(0.69, 0.55, 0.11, 0.032); ball(s, 0.17, 0.95, 0.3, 0.08, 0.22, 0.06); ball(s, -0.17, 0.95, 0.3, 0.08, 0.22, 0.06); for (let i = 0; i < 3; i++) ball(i === 2 ? w : s, 0, 0.55 + i * 0.16, -0.42 - i * 0.12, 0.13 + i * 0.03).userData.bob = 1 + i; ball(e, 0, 0.45, 0.42, 0.06); paws(s, 0.13, 0.22, 0.13); } // 하늘색 방울꼬리 폴짝여우
    if (kind === 'sol') { const s = mk(0xc9b2f5), w = mk(0xfff6df), y = mk(0xffe07a, 0.8); for (let i = 0; i < 4; i++) ball(i % 2 ? w : s, 0, 0.27, -0.36 + i * 0.22, 0.19, 0.18, 0.17); ball(s, 0, 0.42, 0.45, 0.22, 0.2, 0.2); eyes(0.46, 0.62, 0.09, 0.032); ball(s, 0.16, 0.6, 0.42, 0.08); ball(s, -0.16, 0.6, 0.42, 0.08); const q = ball(s, 0, 0.5, -0.6, 0.07, 0.28, 0.07); q.rotation.x = -0.4; ball(y, 0, 0.82, -0.72, 0.13).userData.bob = 1; paws(w, 0.13, 0.25, 0.08); } // 꼬리에 등불을 단 솔솔이
    if (kind === 'deer') { const s = mk(0x8fd9b6), w = mk(0xfdfcea), y = mk(0xff9fb0); ball(s, 0, 0.95, 0, 0.33, 0.32, 0.62); ball(w, 0, 0.82, 0.05, 0.27, 0.24, 0.5); const n = ball(s, 0, 1.3, 0.55, 0.16, 0.38, 0.17); n.rotation.x = 0.4; ball(s, 0, 1.65, 0.75, 0.19, 0.17, 0.27); eyes(1.7, 0.93, 0.12, 0.035); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) ball(i === 2 ? y : w, q * (0.12 + i * 0.12), 1.9 + i * 0.14, 0.62 - i * 0.03, i === 2 ? 0.11 : 0.045, i === 2 ? 0.08 : 0.12, 0.05); ball(w, 0, 1.12, -0.6, 0.13); paws(s, 0.19, 0.38, 0.33); } // 뿔 끝에 꽃이 핀 바람사슴
    if (kind === 'geu') { const s = mk(0x4a3a7a, 0.25), e = mk(0xfff2a8, 1); ball(s, 0, 0.5, 0, 0.42); for (let i = 0; i < 5; i++) ball(s, Math.sin(i * 1.26) * 0.25, 0.12, Math.cos(i * 1.26) * 0.25, 0.1, 0.24).userData.bob = 1 + i; ball(e, 0, 0.55, 0.34, 0.17, 0.2, 0.1); ball(mk(0x2b2142), 0, 0.55, 0.43, 0.06, 0.14, 0.04); } // 외눈 그늘이
    if (kind === 'gasi') { const s = mk(0xe0705f), k = mk(0xffe3b0); const r = new THREE.Group(); r.position.y = 0.45; g.add(r); const b = new THREE.Mesh(G.geo.ball, s); b.scale.setScalar(0.36); r.add(b); for (let i = 0; i < 18; i++) { const c = new THREE.Mesh(G.geo.cone, k), y = 1 - (i + 0.5) / 9, q = Math.sqrt(1 - y * y), a = i * 2.4; c.position.set(Math.cos(a) * q, y, Math.sin(a) * q).multiplyScalar(0.42); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.position.clone().normalize()); c.scale.set(0.07, 0.24, 0.07); r.add(c); } g.userData.roll = r; eyes(0.55, 0.4, 0.13, 0.05); }
    if (kind === 'bang') { const s = mk(0xf0c65a, 0.35), w = mk(0x9ff0ff, 0.5); ball(s, 0, 0.45, 0, 0.26, 0.34, 0.26); ball(s, 0, 0.2, 0, 0.34, 0.08, 0.34); ball(mk(0x2b2142), 0, 0.1, 0, 0.09); eyes(0.52, 0.25, 0.1, 0.04); g.userData.wing = [ball(w, 0.5, 0.6, -0.05, 0.42, 0.04, 0.28), ball(w, -0.5, 0.6, -0.05, 0.42, 0.04, 0.28)]; }
    if (kind === 'whale') { const s = mk(0x4d5bd1, 0.45), b = mk(0xcfd8ff, 0.6), y = mk(0xffe48a, 1); ball(s, 0, 1.2, 0, 1.7, 1.35, 3); ball(b, 0, 0.75, 0.3, 1.45, 1.05, 2.6); ball(mk(0x1d1740), 1.45, 1.5, 1.6, 0.16, 0.22, 0.2); ball(mk(0x1d1740), -1.45, 1.5, 1.6, 0.16, 0.22, 0.2); ball(s, 1.9, 0.9, 0.3, 1.1, 0.14, 0.5).userData.bob = 1; ball(s, -1.9, 0.9, 0.3, 1.1, 0.14, 0.5).userData.bob = 1; ball(s, 0, 1.6, -3.1, 0.5, 0.4, 1); ball(s, 0.8, 1.9, -4, 0.9, 0.12, 0.5); ball(s, -0.8, 1.9, -4, 0.9, 0.12, 0.5); for (let i = 0; i < 14; i++) ball(y, Math.sin(i * 2.1) * 1.1, 2.25 + Math.cos(i * 2.1) * 0.12, 1.7 - i * 0.28, 0.08); }
    if (kind === 'me') { // 동그란 헬멧을 쓴 꼬마 탐험가
      const c = [0xff8f86, 0x5fc7b5, 0xf5b84d, 0x7c9cff, 0xc58bf2, 0xff8fbd, 0x7ccf6b, 0x57bfe8][Math.abs(seed | 0) % 8], w = mk(0xfaf6ff), s = mk(c);
      ball(w, 0, 0.62, 0, 0.27, 0.34, 0.22); ball(w, 0, 1.28, 0, 0.36); ball(mk(0x3a3560, 0.2), 0, 1.29, 0.1, 0.29, 0.25, 0.28); const e = mk(0xfff6cc, 0.9); ball(e, 0.1, 1.31, 0.36, 0.035, 0.06, 0.03); ball(e, -0.1, 1.31, 0.36, 0.035, 0.06, 0.03);
      ball(s, 0, 0.95, 0, 0.28, 0.1, 0.26); const tail = ball(s, 0.08, 0.85, -0.32, 0.08, 0.08, 0.24); tail.userData.bob = 2; ball(s, 0, 1.68, 0, 0.07);
      legs.push(ball(s, 0.13, 0.15, 0, 0.12, 0.17, 0.15), ball(s, -0.13, 0.15, 0, 0.12, 0.17, 0.15)); ball(w, 0.32, 0.7, 0.06, 0.09, 0.2, 0.1); g.userData.arm = ball(w, -0.32, 0.72, 0.12, 0.09, 0.2, 0.1);
    }
    g.userData.legs = legs; G.scene.add(g);
    return { g, mats, x: 0, y: 0, z: 0, r: 0, tx: 0, ty: 0, tz: 0, tr: 0, ph: Math.random() * 9, hurt: 0, first: true };
  }
  function label(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '700 30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = Math.min(240, g.measureText(text).width + 32); g.fillStyle = 'rgba(48,34,92,.72)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 24); g.fill(); g.fillStyle = '#fff'; g.fillText(text, 128, 33);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, transparent: true })); s.scale.set(1.8, 0.45, 1); s.position.y = 2.05; return s;
  }
  function drop(o) { G.scene.remove(o.g); o.mats.forEach((m) => m.dispose()); o.g.traverse((q) => { if (q.isSprite) { q.material.map.dispose(); q.material.dispose(); } }); }
  function moveEnt(o, dt, t) {
    const k = 1 - Math.exp(-dt * 9), ox = o.x, oz = o.z;
    o.x = lerp(o.x, o.tx, k); o.y = lerp(o.y, o.ty, k); o.z = lerp(o.z, o.tz, k); o.r += Math.atan2(Math.sin(o.tr - o.r), Math.cos(o.tr - o.r)) * k;
    if (o.first) { o.x = o.tx; o.y = o.ty; o.z = o.tz; o.r = o.tr; o.first = false; }
    const v = Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 0.001); o.ph += Math.min(v, 6) * dt * 3;
    o.g.position.set(o.x, o.y + Math.abs(Math.sin(o.ph)) * Math.min(v, 2) * 0.05, o.z); o.g.rotation.y = o.r; const U = o.g.userData;
    U.legs.forEach((l, i) => { l.position.z = (l.userData.z0 ??= l.position.z) + Math.sin(o.ph + (i % 2 ? 3.14 : 0)) * 0.12 * Math.min(1, v); });
    if (U.roll) U.roll.rotation.x += v * dt * 2.4; if (U.wing) U.wing.forEach((w, i) => { w.rotation.z = Math.sin(t * 22) * 0.6 * (i ? -1 : 1); });
    for (const c of o.g.children) if (c.userData.bob) c.position.y = (c.userData.y0 ??= c.position.y) + Math.sin(t * 3 + c.userData.bob) * 0.05;
    o.hurt = Math.max(0, o.hurt - dt * 3);
    const l = inside(Math.floor(o.x), Math.floor(o.y + 0.6), Math.floor(o.z)) ? G.L[idx(Math.floor(o.x), Math.floor(o.y + 0.6), Math.floor(o.z))] : 240, li = Math.max((l >> 4) / 15 * G.sunV, (l & 15) / 15, G.dim ? 0.45 : 0.22);
    for (const m of o.mats) { m.uniforms.l.value = Math.min(1, li); m.uniforms.hurt.value = o.hurt; }
  }
  function spark(x, y, z) { const P = G.dust, j = P.n++ % P.max; P.pos.set([x, y, z], j * 3); P.col.set([1, 0.93, 0.6], j * 3); P.v[j] = [0, 0.5, 0, 0.25]; P.g.attributes.color.needsUpdate = true; }
  function puff(x, y, z, b) {
    if (!G.dust || !FACE[b]) return;
    const c = tiles[FACE[b][1]].getContext('2d').getImageData(20, 20, 1, 1).data, P = G.dust, n = CFG.low ? 6 : 12;
    for (let k = 0; k < n; k++) { const j = P.n++ % P.max; P.pos.set([x + Math.random() * 0.8 - 0.4, y + Math.random() * 0.8 - 0.4, z + Math.random() * 0.8 - 0.4], j * 3); P.col.set([c[0] / 255, c[1] / 255, c[2] / 255], j * 3); P.v[j] = [(Math.random() - 0.5) * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 3, 0.7]; }
    P.g.attributes.color.needsUpdate = true;
  }

  // =========================================================  들어가기
  const tx = (o) => wsSend({ type: 'sky', ...o });
  async function start(id) {
    stop(); if (!root) return;
    const wrap = h('div', { class: 'sky-game' }), load = h('div', { class: 'sky-load' }, h('div', { class: 'sky-spin' }), h('b', null, '하늘섬으로 가는 중…')); wrap.append(load); fill(root, wrap);
    G = { id, wrap, load, keys: {}, pad: [0, 0], raf: 0, off: [], ready: false, ui: null, sel: 0, msgs: [] };
    const g = G;
    try { if (!THREE) THREE = await import('/vendor/three/build/three.module.js'); } catch { return menu('3D 파일을 불러오지 못했어요. 인터넷을 확인해 주세요.'); }
    if (G !== g) return;
    paint();
    try { scene(); } catch (ex) { console.error(ex); return menu('이 기기에서는 3D 화면을 쓸 수 없어요.'); }
    if (!tx({ a: 'enter', w: id })) return menu('연결이 끊겼어요. 잠시 후 다시 해 주세요.');
    G.sock = S.ws;
    g.wait = setTimeout(() => { if (G === g && !g.ready) menu('세계에 들어가지 못했어요. 다시 해 주세요.'); }, 15000);
  }
  function scene() {
    const r = G.gl = new THREE.WebGLRenderer({ antialias: !CFG.low, powerPreference: 'high-performance' }); G.gl.debug.checkShaderErrors = false; r.setPixelRatio(Math.min(devicePixelRatio || 1, CFG.low ? 1 : 1.75)); r.outputColorSpace = THREE.LinearSRGBColorSpace;
    G.wrap.prepend(r.domElement); r.domElement.className = 'sky-cv';
    G.scene = new THREE.Scene(); G.cam = new THREE.PerspectiveCamera(72, 1, 0.05, 700); G.cam.rotation.order = 'YXZ'; G.scene.add(G.cam);
    const buf = new Uint8Array(TS * TS * 4 * tiles.length); tiles.forEach((c, k) => {
      const d = c.getContext('2d').getImageData(0, 0, TS, TS).data; let n = 0; const a = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; a[0] += d[i]; a[1] += d[i + 1]; a[2] += d[i + 2]; }
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 60 && n) { d[i] = a[0] / n; d[i + 1] = a[1] / n; d[i + 2] = a[2] / n; } // 빈 곳도 비슷한 색이라 테두리가 안 생겨요
      buf.set(d, k * TS * TS * 4);
    });
    const tex = G.tex = new THREE.DataArrayTexture(buf, TS, TS, tiles.length); tex.format = THREE.RGBAFormat; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
    const V3 = () => ({ value: new THREE.Vector3(1, 1, 1) });
    G.uni = { map: { value: tex }, sun: V3(), amb: V3(), fogC: V3(), fog: { value: new THREE.Vector2(50, 100) }, t: { value: 0 } };
    const mk = (alpha, o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...G.uni, alpha: { value: alpha } }, vertexShader: VERT, fragmentShader: FRAG, ...o });
    G.mat = [mk(1, {}), mk(0.72, { transparent: true, depthWrite: false, side: THREE.DoubleSide })];
    G.geo = { ball: new THREE.SphereGeometry(1, 16, 12), cone: new THREE.ConeGeometry(1, 1, 6) };
    G.dome = new THREE.Mesh(new THREE.SphereGeometry(500, 20, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: V3(), b: G.uni.fogC, n: { value: 0 }, sd: V3(), sc: V3() },
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform float n; uniform vec3 sd; uniform vec3 sc; varying vec3 d; float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); } void main(){ vec3 q=normalize(d); vec3 c=mix(b,a,smoothstep(-0.05,0.6,q.y)); vec3 g=floor(q*90.0); vec3 f=fract(q*90.0)-0.5; float s=step(0.988,h(g))*smoothstep(0.35,0.05,length(f)); c+=s*n; float m=dot(q,normalize(sd)); c=mix(c,sc,smoothstep(0.9935,0.9945,m)); c+=sc*0.18*pow(max(m,0.0),40.0); float au=sin(q.x*6.0+q.z*4.0)*0.5+0.5; gl_FragColor=vec4(c+vec3(0.1,0.5,0.4)*au*smoothstep(0.25,0.5,q.y)*smoothstep(0.9,0.5,q.y)*max(n-1.0,0.0),1.0); }' }));
    G.dome.renderOrder = -2; G.dome.frustumCulled = false; G.scene.add(G.dome);
    const cc = document.createElement('canvas'); cc.width = cc.height = 256; const cg = cc.getContext('2d'); for (let i = 0; i < 60; i++) { const x = Math.random() * 256, y = Math.random() * 256, q = 12 + Math.random() * 26; for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) { const gr = cg.createRadialGradient(x + dx, y + dy, 1, x + dx, y + dy, q); gr.addColorStop(0, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cg.fillStyle = gr; cg.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
    const ct = new THREE.CanvasTexture(cc); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(7, 7);
    G.sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.85, depthWrite: false })); G.sea.rotation.x = -Math.PI / 2; G.sea.renderOrder = -1; G.scene.add(G.sea);
    G.sel3 = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); G.sel3.visible = false; G.scene.add(G.sel3);
    const max = 200, pos = new Float32Array(max * 3).fill(-999), col = new Float32Array(max * 3), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.13, vertexColors: true })); pts.frustumCulled = false; G.scene.add(pts); G.dust = { g: dg, pos, col, v: [], n: 0, max };
    G.hand = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, depthTest: false, side: THREE.DoubleSide })); G.hand.renderOrder = 9; G.cam.add(G.hand); G.icons = {};
    G.chunks = Array.from({ length: CN * CN }, () => [null, null]); G.dirty = new Set(); G.relit = []; G.mobs = new Map(); G.ps = new Map();
    const size = () => { const b = G.wrap.getBoundingClientRect(); r.setSize(b.width, b.height, false); G.cam.aspect = b.width / Math.max(1, b.height); G.cam.updateProjectionMatrix(); };
    listen(window, 'resize', size); size(); G.pace = DPerf.auto(r, size);
  }
  const listen = (el2, ev, f, o) => { el2.addEventListener(ev, f, o); G.off.push(() => el2.removeEventListener(ev, f, o)); };
  function stop() {
    if (!G) return; const g = G;
    cancelAnimationFrame(g.raf); clearTimeout(g.wait); clearInterval(g.saver);
    if (g.ready) { saveMe(); } tx({ a: 'leave' });
    g.off.forEach((f) => f());
    if (document.pointerLockElement) document.exitPointerLock();
    if (g.au) g.au.close().catch(() => {});
    if (g.gl) { g.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); g.tex && g.tex.dispose(); for (const k in g.icons || {}) g.icons[k].dispose(); g.gl.dispose(); g.gl.forceContextLoss(); }
    G = null;
  }
  // 서버에서 온 소식
  function on(d) {
    if (!G) return;
    const f = { init, tick, set: () => setAt(d.i, d.b), sets: () => { for (let k = 0; k < d.l.length; k += 2) setAt(d.l[k], d.l[k + 1], 1); }, note: () => tone(d), tp: () => { const m = G.me; [m.x, m.y, m.z] = d.p; m.vx = m.vy = m.vz = 0; m.peak = m.y; }, heal: () => { G.hp = G.en = 20; }, fx: () => { G.fx = G.fx || {}; G.fx[d.k] = performance.now() + d.s * 1000; }, cmd: () => { G.cmd = d; openUi('cmd'); }, cmdr: () => { G.cmdOut = d.t; if (G.ui === 'con') drawUi(); else say(d.t); }, give: () => { d.items.forEach(gain); }, join: () => { addP(d.p); say(`👋 ${d.p.nick} 등장!`); }, left: () => { const o = G.ps.get(d.id); if (o) { drop(o); G.ps.delete(d.id); } },
      hurt: () => hurt(d.n, d.from), mhit: () => { const o = G.mobs.get(d.id); if (o) o.hurt = 1; sfx('hit'); }, say: () => say(d.t), chest: () => { G.chest = d; if (G.ui !== 'chest') openUi('chest'); else drawUi(); },
      flags: () => { G.flags = d.f; if (d.party) say(`🌟 ${d.party}이(가) 별등대를 켰어요! 밤하늘에 빛이 흘러요`, 6000); if (d.won) say('🎼 밤고래가 별이 되었어요! 하늘섬의 전설 완성!', 9000); },
      ride: () => { G.ride = d.id; G.H.off.hidden = false; say('🦌 바람사슴을 탔어요! C 키나 내리기 버튼으로 내려요'); }, tamed: () => { const o = G.mobs.get(d.id); if (o) for (let q = 0; q < 10; q++) spark(o.x + Math.random() - 0.5, o.y + 0.6 + Math.random() * 0.6, o.z + Math.random() - 0.5); sfx('good'); },
      wake: () => { G.time = d.t; G.sleep = false; G.hp = 20; say('☀️ 푹 잤어요! 아침이에요'); }, kick: () => menu(d.t) }[d.a];
    if (!f || (!G.ready && !['init', 'kick'].includes(d.a))) return;
    f(d);
  }
  function init(d) {
    const first = !G.me; clearTimeout(G.wait);
    G.mobs.forEach(drop); G.mobs.clear(); G.ps.forEach(drop); G.ps.clear(); G.chest = null;
    G.dim = d.dim; G.mode = d.mode; G.own = d.own; G.flags = d.f; G.time = d.t; G.day = d.day; G.name = d.name; G.code = d.code; G.wspawn = d.spawn;
    G.D = M.generate(d.seed, d.dim).data; for (let i = 0; i < d.e.length; i += 2) G.D[d.e[i]] = d.e[i + 1];
    G.L = new Uint8Array(G.D.length); light(0, 0, W - 1, W - 1); G.relit = [];
    for (let k = 0; k < CN * CN; k++) G.dirty.add(k);
    const p = d.d.p || d.spawn;
    if (first || !G.inv) { G.inv = d.d.inv; G.hp = d.d.hp || 20; G.en = d.d.en; G.home = d.d.spawn; G.q = d.d.q; G.me = { r: d.d.r[0], rp: d.d.r[1] }; }
    Object.assign(G.me, { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, fly: G.mode === 'creative' && G.me.fly, ground: false, peak: p[1] });
    for (let k = 0; k < 40 && blocked(G.me.x, G.me.y, G.me.z); k++) G.me.y++; // 블록 속에 끼지 않게
    G.me.peak = G.me.y; G.dig = null;
    d.ps.forEach(addP); mobs(d.ms);
    for (const [k] of nearChunks()) { mesh(k % CN, Math.floor(k / CN)); G.dirty.delete(k); } // 가까운 곳은 바로 그려요
    G.ready = true; G.ride = 0; if (G.H) G.H.off.hidden = true;
    if (first) { G.load.remove(); hud(); input(); audio(); G.last = performance.now(); const g = G; const loop = () => { if (G !== g) return; g.raf = requestAnimationFrame(loop); const pt = performance.now(); if (g.paceT) g.pace((pt - g.paceT) / 1000); g.paceT = pt; frame(); }; g.raf = requestAnimationFrame(loop); g.saver = setInterval(saveMe, 5000); }
    G.H.dim.textContent = ['🏝️ 하늘섬', '🔔 울림골', '🌌 별바다'][G.dim]; closeUi();
    if (!first) say(['🏝️ 하늘섬으로 돌아왔어요', '🔔 울림골 — 몸이 가벼워요! 종을 다시 누르면 돌아가요', '🌌 별바다 — 별등 3개를 켜면 밤고래가 내려와요'][G.dim], 5000);
    bar(); quest();
  }
  function nearChunks() { const cx = G.me.x / CS - 0.5, cz = G.me.z / CS - 0.5; return [...G.dirty].map((k) => [k, Math.hypot(k % CN - cx, Math.floor(k / CN) - cz)]).filter((a) => a[1] < 1.6); }
  function addP(p) { if (p.id === S.me.id || G.ps.has(p.id)) return; const o = model('me', p.id); o.g.add(label(p.nick)); Object.assign(o, { tx: p.p[0], ty: p.p[1], tz: p.p[2], tr: p.r[0] + Math.PI, nick: p.nick }); G.ps.set(p.id, o); }
  function mobs(ms) {
    const seen = new Set();
    for (const [id, k, x, y, z, r, , pet, sit] of ms) { seen.add(id); let o = G.mobs.get(id); if (!o) { o = model(k, id); o.k = k; G.mobs.set(id, o); } if (pet && !o.pet) { const s = new THREE.Mesh(G.geo.ball, mat(0xffd95c, 0.9)); o.mats.push(s.material); s.scale.setScalar(0.07); s.position.set(0, { fox: 0.42, sol: 0.27, deer: 1.05 }[k] || 0.5, { fox: 0.5, sol: 0.66, deer: 0.72 }[k] || 0.4); o.g.add(s); } o.pet = pet; o.sit = sit; o.g.scale.y = sit ? 0.78 : 1; o.g.visible = id !== G.ride; o.tx = x; o.ty = y; o.tz = z; o.tr = r; }
    for (const [id, o] of G.mobs) if (!seen.has(id)) { puff(o.x, o.y + 0.5, o.z, 20); drop(o); G.mobs.delete(id); }
  }
  function tick(d) { G.time = d.t; mobs(d.ms); for (const [id, x, y, z, r, , held] of d.ps) { const o = G.ps.get(id); if (o) { o.tx = x; o.ty = y; o.tz = z; o.tr = r + Math.PI; if (o.held !== held) { o.held = held; if (o.hs) { o.g.remove(o.hs); o.hs = null; } if (held) { o.hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(held) })); o.hs.scale.setScalar(0.45); o.hs.position.set(-0.42, 0.72, 0.3); o.g.add(o.hs); } } } } }
  function iconTex(id) { if (!G.icons[id]) { icon(id); G.icons[id] = new THREE.CanvasTexture(ICONC.get(id)); } return G.icons[id]; }
  function saveMe() { if (!G || !G.ready) return; const m = G.me; tx({ a: 'save', dim: G.dim, d: { p: [+m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2)], r: [+m.r.toFixed(2), +m.rp.toFixed(2)], inv: G.inv, hp: G.hp, en: +G.en.toFixed(1), spawn: G.home, q: G.q } }); }

  // =========================================================  가방
  const free = () => G.mode === 'creative';
  const count = (id) => G.inv.reduce((n, s) => n + (s && s[0] === id ? s[1] : 0), 0);
  function gain([id, n, dur, u]) {
    const it = I[id]; if (!it) return; let left = n;
    if (it.max > 1) for (const s of G.inv) if (left && s && s[0] === id && s[1] < it.max) { const k = Math.min(left, it.max - s[1]); s[1] += k; left -= k; }
    for (let i = 0; i < 36 && left > 0; i++) if (!G.inv[i]) { const k = Math.min(left, it.max); G.inv[i] = it.max === 1 ? [id, 1, dur || it.dur || 0, ...(u ? [u] : [])] : [id, k]; left -= k; }
    if (left) say('🎒 가방이 가득 차서 못 담았어요'); else pop(id, n); bar(); quest(); if (G.ui) drawUi();
  }
  function take(id, n) { for (let i = 35; i >= 0 && n; i--) { const s = G.inv[i]; if (s && s[0] === id) { const k = Math.min(n, s[1]); s[1] -= k; n -= k; if (!s[1]) G.inv[i] = null; } } }
  const held = () => G.inv[G.sel];
  function wear() { const s = held(); if (!s || !I[s[0]].dur || free() || Math.random() < 1 - 1 / (1 + M.runeLv(s[3], 3))) return; if (--s[2] <= 0) { G.inv[G.sel] = null; say(`💥 ${I[s[0]].name}이(가) 다 닳았어요`); sfx('hurt'); } bar(); }
  function stations() { const s = new Set([0]), m = G.me; for (let y = -3; y <= 4; y++) for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) { const b = at(Math.floor(m.x) + x, Math.floor(m.y) + y, Math.floor(m.z) + z); if (b === 13 || b === 14 || b === 48) s.add(b); } return s; }
  function quest() {
    if (!G.H) return; const g = { has: (id) => count(id) > 0, dim: G.dim, lit: G.flags.lit };
    let n = 0; while (!free() && M.QUESTS[G.q] && M.QUESTS[G.q][1](g)) { G.q++; n++; }
    if (n) { sfx('good'); say('✅ 목표 달성!'); }
    const q = M.QUESTS[G.q]; G.H.quest.hidden = free() || !q; if (q) fill(G.H.quest, h('i', null, `길잡이 ${G.q + 1}/${M.QUESTS.length}`), h('span', null, q[0]));
  }

  // =========================================================  화면 글자
  function hud() {
    const H = G.H = {}; const add2 = (k, cls, ...kids) => (H[k] = h('div', { class: cls }, ...kids));
    H.cross = h('div', { class: 'sky-cross' }, h('i')); H.hp = h('u'); H.en = h('u'); H.dim = h('span'); H.clock = h('span'); H.inv = h('div', { class: 'sky-bar' });
    G.wrap.append(H.cross, add2('info', 'sky-info', H.dim, H.clock), add2('quest', 'sky-quest'), add2('say', 'sky-says'), add2('pops', 'sky-pops'), add2('red', 'sky-red'), add2('fx', 'sky-fx'), H.off = h('button', { type: 'button', class: 'sky-off', hidden: true, onclick: () => unride() }, '🦌 내리기'),
      h('div', { class: 'sky-btns' }, h('button', { type: 'button', title: '가방 (E)', onclick: () => (G.ui ? closeUi() : openUi('bag')) }, '🎒'), h('button', { type: 'button', title: '메뉴 (Esc)', onclick: () => (G.ui ? closeUi() : openUi('menu')) }, '≡')),
      h('div', { class: 'sky-low' }, add2('stat', 'sky-stat', h('span', { class: 'hp', title: '체력' }, h('b', null, '체력'), H.hp), h('span', { class: 'en', title: '기운 (먹으면 차요)' }, h('b', null, '기운'), H.en)), H.name = h('div', { class: 'sky-name' }), H.inv), H.ui = h('div', { class: 'sky-ui', hidden: true }));
    H.stat.hidden = free();
  }
  const nameOf = (s) => I[s[0]].name + (s[3] ? ` ✦${M.RUNES[Math.floor(s[3] / 10)][0]} ${s[3] % 10}` : '');
  function cell(s, sel, fn) { return h('button', { type: 'button', class: 'sky-cell' + (sel ? ' on' : ''), title: s ? nameOf(s) : '', 'aria-label': s ? `${I[s[0]].name} ${s[1]}개` : '빈칸', onclick: fn }, s && h('img', { src: icon(s[0]), alt: '', draggable: 'false' }), s && s[3] && h('b', { class: 'sky-ru' }, '✦'), s && s[1] > 1 && h('em', null, s[1]), s && I[s[0]].dur && s[2] < I[s[0]].dur && h('u', { style: `width:${Math.round(s[2] / I[s[0]].dur * 80)}%` })); }
  function bar() {
    if (!G.H) return;
    fill(G.H.inv, G.inv.slice(0, 9).map((s, i) => cell(s, i === G.sel, () => pick(i))));
    const s = held(), id = s ? s[0] : 0;
    G.H.name.textContent = s ? nameOf(s) : ''; if (G.heldId !== id) { G.heldId = id; G.hand.visible = !!s; if (s) { G.hand.material.map = iconTex(id); G.hand.material.needsUpdate = true; } }
  }
  const pick = (i) => { G.sel = (i + 9) % 9; G.dig = null; bar(); };
  function say(t, ms = 3000) { if (!G || !G.H) return; const e = h('p', null, t); G.H.say.append(e); while (G.H.say.children.length > 3) G.H.say.firstChild.remove(); setTimeout(() => e.remove(), ms); }
  function pop(id, n) { if (!G.H) return; const e = h('p', null, h('img', { src: icon(id), alt: '' }), `${I[id].name} +${n}`); G.H.pops.append(e); while (G.H.pops.children.length > 4) G.H.pops.firstChild.remove(); setTimeout(() => e.remove(), 1700); }

  // ----- 가방 · 만들기 · 보관함 · 메뉴 창 -----
  function openUi(k) { if (!G.H) return; G.ui = k; G.keys = {}; G.mouse = null; G.dig = null; G.cur = null; if (document.pointerLockElement) document.exitPointerLock(); G.H.ui.hidden = false; drawUi(); }
  function closeUi() { if (!G || !G.H) return; G.ui = null; G.H.ui.hidden = true; G.chest = null; if (G.sleep) { G.sleep = false; tx({ a: 'sleep', on: 0 }); } bar(); }
  function tapSlot(i) { // 한 번 누르면 집고, 다른 칸을 누르면 옮겨요
    if (G.cur == null) { if (G.inv[i]) G.cur = i; } else { const a = G.inv[G.cur], b = G.inv[i]; if (G.cur !== i) { if (a && b && a[0] === b[0] && I[a[0]].max > 1) { const k = Math.min(a[1], I[a[0]].max - b[1]); b[1] += k; a[1] -= k; if (!a[1]) G.inv[G.cur] = null; } else { G.inv[i] = a; G.inv[G.cur] = b; } } G.cur = null; }
    drawUi(); bar();
  }
  const armorOf = (s) => (s && I[s[0]].armor ? I[s[0]].armor + M.runeLv(s[3], 5) * 0.08 : 0);
  function armorText() { const a = G.inv.filter((s) => s && I[s[0]].armor).sort((p, q) => armorOf(q) - armorOf(p))[0]; return a ? `🦺 입고 있어요: ${I[a[0]].name} (받는 피해 ${Math.round(armorOf(a) * 100)}% 줄어요)` : '🦺 갑옷은 가방에 넣으면 저절로 입어요'; }
  function drawUi() {
    const box = G.H.ui, scroll = [...box.querySelectorAll('.sky-scroll')].map((e) => e.scrollTop);
    const bag = (fn) => h('div', { class: 'sky-grid' }, G.inv.map((s, i) => cell(s, G.cur === i, () => fn(i))));
    const win = (title, ...k) => fill(box, h('div', { class: 'sky-win', role: 'dialog', 'aria-label': title }, h('div', { class: 'sky-wh' }, h('b', null, title), h('button', { type: 'button', class: 'sky-x', 'aria-label': '닫기', onclick: closeUi }, '✕')), ...k));
    if (G.ui === 'menu') {
      win(G.name, h('p', { class: 'sky-dim' }, `초대 코드 `, h('b', null, G.code), ' — 친구가 이 코드로 들어와요. 자동으로 저장돼요.'),
        h('div', { class: 'sky-mbtn' }, h('button', { type: 'button', class: 'sky-go', onclick: closeUi }, '계속하기'), h('button', { type: 'button', onclick: () => { navigator.clipboard?.writeText(G.code).catch(() => {}); toast('초대 코드: ' + G.code); } }, '초대 코드 복사'), G.own ? h('button', { type: 'button', onclick: () => openUi('con') }, '⌨️ 명령 쓰기') : null, h('button', { type: 'button', onclick: () => menu() }, '저장하고 나가기')),
        h('label', { class: 'sky-opt' }, '둘러보기 속도', h('input', { type: 'range', min: 0.4, max: 2, step: 0.1, value: CFG.sens, oninput: (e) => { CFG.sens = +e.target.value; saveCfg(); } })));
    } else if (G.ui === 'chest' && G.chest) {
      const i = G.chest.i, pos = { x: i % W, y: Math.floor(i / WW), z: Math.floor(i / W) % W };
      win('보관함', h('div', { class: 'sky-grid' }, G.chest.c.map((s, k) => cell(s, false, () => { if (s) tx({ a: 'ctake', ...pos, k }); }))), h('h4', null, '내 가방 (누르면 넣어요)'), bag((k) => { const s = G.inv[k]; if (!s) return; G.inv[k] = null; tx({ a: 'cput', ...pos, s }); bar(); drawUi(); }));
    } else if (G.ui === 'cmd' || G.ui === 'con') {
      const con = G.ui === 'con', inp = h('input', { type: 'text', maxlength: 200, value: con ? '' : G.cmd.t, placeholder: '예: 시간 밤', 'aria-label': '명령' });
      const go = () => { if (con) { if (inp.value.trim()) tx({ a: 'say!', t: inp.value }); } else { tx({ a: 'cmd', i: G.cmd.i, t: inp.value }); closeUi(); } };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); if (e.key === 'Escape') closeUi(); });
      const out = con ? G.cmdOut : G.cmd.last, m = G.me;
      win(con ? '명령 쓰기' : '명령 블록', h('p', { class: 'sky-dim' }, con ? `지금 자리: ${Math.floor(m.x)} ${Math.floor(m.y)} ${Math.floor(m.z)}` : '반디 신호가 들어올 때마다 이 명령을 한 번 실행해요.'), h('div', { class: 'sky-join' }, inp, h('button', { type: 'button', class: 'sky-go', onclick: go }, con ? '실행' : '저장')), out && h('p', { class: 'sky-note' }, (con ? '' : '지난 결과: ') + out),
        h('h4', null, '쓸 수 있는 명령'), h('ul', { class: 'sky-cmds sky-scroll' }, [['시간 밤', '아침·낮·저녁·밤'], ['말 문이 열렸어요!', '모두에게 보여요'], ['이동 @가까이 ~ ~5 ~', '~는 이 자리에서 몇 칸'], ['주기 @모두 별조각 5', '아이템 주기'], ['회복 @모두', '체력과 기운 채우기'], ['효과 @가까이 점프 30', '빠르게·회복·깃털·밤눈·단단·점프'], ['소환 바람사슴 ~ ~1 ~', '생물 부르기'], ['몹지우기', '길들이지 않은 생물 보내기'], ['블록 ~ ~2 ~ 등불', '블록 하나 놓기 (빈칸이면 지워요)'], ['채우기 80 32 80 84 35 84 맑은유리', '한 번에 2000칸까지'], ['만약 80 32 80 등불 이면 말 켜졌다!', '조건이 맞을 때만']].map(([c, d]) => h('li', null, h('button', { type: 'button', onclick: () => { inp.value = c; inp.focus(); } }, c), h('span', null, d))), h('li', null, h('span', null, '대상: @모두 · @가까이 · @나 · 친구 이름'))));
      if (!isTouch()) inp.focus();
    } else if (G.ui === 'rune') {
      const L = G.inv.map((s, i) => [s, i]).filter(([s]) => s && M.runesFor(s[0]).length), cur = L.find(([, i]) => i === G.cur) || L[0];
      win('별무늬 새기기', h('p', { class: 'sky-dim' }, '도구나 갑옷에 무늬를 하나 새겨요. 같은 무늬는 3단계까지 올리고, 다른 무늬를 고르면 바뀌어요.'),
        !cur ? h('p', null, '새길 수 있는 도구나 갑옷이 없어요.') : [h('div', { class: 'sky-grid' }, L.map(([s, i]) => cell(s, i === cur[1], () => { G.cur = i; drawUi(); }))), h('h4', null, nameOf(cur[0])),
          h('div', { class: 'sky-rec' }, M.runesFor(cur[0][0]).map((k) => { const lv = M.runeLv(cur[0][3], k) + 1; if (lv > 3) return h('button', { type: 'button', disabled: true }, h('span', null, h('b', null, `✦ ${M.RUNES[k][0]} 3`), h('i', null, '끝까지 새겼어요'))); const c = M.runeCost(lv), ok = free() || c.every(([i, n]) => count(i) >= n);
            return h('button', { type: 'button', class: ok ? 'ok' : '', disabled: !ok, onclick: () => { if (!free()) c.forEach(([i, n]) => take(i, n)); const s = cur[0]; s[2] = s[2] || 0; s[3] = k * 10 + lv; sfx('good'); bar(); saveMe(); drawUi(); } }, h('span', null, h('b', null, `✦ ${M.RUNES[k][0]} ${lv}`), h('i', null, M.RUNES[k][1]), h('i', null, c.map(([i, n]) => `${I[i].name} ${count(i)}/${n}`).join(' · ')))); }))]);
    } else if (G.ui === 'bed') {
      win('포근 이불', h('p', null, '😴 자는 중… 하늘섬에 있는 모두가 누우면 아침이 와요.'), h('button', { type: 'button', class: 'sky-go', onclick: closeUi }, '일어나기'));
    } else if (free()) {
      win('모든 블록', h('div', { class: 'sky-grid sky-scroll' }, Object.values(I).filter((it) => !it.block || B[it.id].place).map((it) => cell([it.id, 1], false, () => { G.inv[G.sel] = it.max === 1 ? [it.id, 1, it.dur || 0] : [it.id, it.max]; bar(); say(`${I[it.id].name}을(를) 들었어요`); }))), h('h4', null, '내 가방'), bag(tapSlot));
    } else {
      const st = stations(), WH = { 13: '공방 탁자', 14: '가마', 48: '향기솥' };
      const L = M.R.map((r) => ({ r, near: st.has(r.at), ok: st.has(r.at) && r.need.every(([i, n]) => count(i) >= n), some: r.need.some(([i]) => count(i)) })).filter((o) => o.some).sort((a, b) => b.ok - a.ok);
      const make = (r) => { if (!r.need.every(([i, n]) => count(i) >= n)) return; const room = G.inv.some((s) => !s) || G.inv.some((s) => s && s[0] === r.out && s[1] + r.n <= I[r.out].max); if (!room) return say('🎒 가방에 빈칸이 필요해요'); r.need.forEach(([i, n]) => take(i, n)); gain([r.out, r.n]); sfx('good'); drawUi(); };
      win('가방과 만들기', h('div', { class: 'sky-two' }, h('div', null, h('h4', null, '내 가방 (윗줄이 손에 드는 칸)'), bag(tapSlot), h('p', { class: 'sky-dim' }, armorText()), h('div', { class: 'sky-mbtn' }, G.cur != null && G.inv[G.cur] && h('button', { type: 'button', onclick: () => { const s = G.inv[G.cur], e = G.inv.indexOf(null); if (s && s[1] > 1 && e >= 0) { const k = s[1] >> 1; s[1] -= k; G.inv[e] = [s[0], k]; } G.cur = null; drawUi(); bar(); } }, '반으로 나누기'), G.cur != null && G.inv[G.cur] && h('button', { type: 'button', onclick: () => { if (confirm(`${I[G.inv[G.cur][0]].name}을(를) 버릴까요?`)) { G.inv[G.cur] = null; G.cur = null; drawUi(); bar(); } } }, '버리기'))),
        h('div', null, h('h4', null, '만들기'), h('div', { class: 'sky-rec sky-scroll' }, L.length ? L.map(({ r, near, ok }) => h('button', { type: 'button', class: ok ? 'ok' : '', disabled: !ok, onclick: () => make(r) }, h('img', { src: icon(r.out), alt: '' }), h('span', null, h('b', null, I[r.out].name + (r.n > 1 ? ` ×${r.n}` : '')), h('i', null, r.need.map(([i, n]) => `${I[i].name} ${count(i)}/${n}`).join(' · ')), !near && h('em', null, `${WH[r.at]} 옆에서`)))) : h('p', { class: 'sky-dim' }, '재료를 모으면 만들 수 있는 게 여기 보여요. 먼저 산호나무를 캐 보세요!')))));
    }
    [...box.querySelectorAll('.sky-scroll')].forEach((e, i) => { e.scrollTop = scroll[i] || 0; });
  }

  // =========================================================  조작
  function input() {
    const cv = G.gl.domElement, K = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'up', ShiftLeft: 'run', KeyC: 'down' };
    listen(window, 'keydown', (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return;
      if (e.key === '/' && !G.ui && G.own) { e.preventDefault(); return openUi('con'); }
      if (e.code === 'Escape') { if (G.ui) closeUi(); else openUi('menu'); return e.preventDefault(); }
      if (e.code === 'KeyE' && !e.repeat) { if (G.ui) closeUi(); else openUi('bag'); return; }
      if (G.ui) return; wake();
      if (/^Digit[1-9]$/.test(e.code)) return pick(+e.code[5] - 1);
      if (e.code === 'KeyF' && !e.repeat) return fly();
      if (e.code === 'KeyC' && G.ride) return unride();
      const k = K[e.code]; if (!k) return; e.preventDefault();
      if (k === 'up' && !e.repeat) { const n = performance.now(); if (n - (G.spT || 0) < 280) fly(); G.spT = n; }
      G.keys[k] = true;
    });
    listen(window, 'keyup', (e) => { const k = K[e.code]; if (k) G.keys[k] = false; });
    listen(window, 'blur', () => { G.keys = {}; G.mouse = null; });
    listen(document, 'visibilitychange', () => { if (document.hidden) saveMe(); });
    const turn = (dx, dy, s) => { G.me.r -= dx * s * CFG.sens; G.me.rp = clamp(G.me.rp - dy * s * CFG.sens, -1.55, 1.55); };
    { // 손가락: 화면을 끌어서 둘러보고 왼쪽 원으로 걸어요
      let id = null, px = 0, py = 0;
      listen(cv, 'pointerdown', (e) => { if (!isTouch()) return; wake(); if (id == null) { id = e.pointerId; px = e.clientX; py = e.clientY; } });
      listen(window, 'pointermove', (e) => { if (e.pointerId === id && !G.ui) { turn(e.clientX - px, e.clientY - py, 0.006); px = e.clientX; py = e.clientY; } });
      const end = (e) => { if (e.pointerId === id) id = null; }; listen(window, 'pointerup', end); listen(window, 'pointercancel', end);
      const knob = h('i'), stick = h('div', { class: 'sky-stick', 'aria-label': '걷기' }, knob); let sid = null;
      const mv = (e) => { const b = stick.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } G.pad = [x, y]; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; };
      stick.addEventListener('pointerdown', (e) => { wake(); sid = e.pointerId; stick.setPointerCapture(sid); mv(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === sid) mv(e); });
      const up = () => { sid = null; G.pad = [0, 0]; knob.style.transform = ''; }; stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
      const btn = (cls, t, down, off) => { const b = h('button', { type: 'button', class: 'sky-pad ' + cls }, t); b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); wake(); down(); }); const u = () => { b.classList.remove('on'); off && off(); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); return b; };
      G.wrap.insertBefore(h('div', { class: 'sky-touch' }, stick, btn('dig', '캐기', () => { G.mouse = 'dig'; attack(); }, () => { G.mouse = null; }), btn('put', '놓기', () => { G.mouse = 'put'; G.putT = 0; }, () => { G.mouse = null; }), btn('jump', '뛰기', () => { const n = performance.now(); if (n - (G.spT || 0) < 280) fly(); G.spT = n; G.keys.up = true; }, () => { G.keys.up = false; }), free() && btn('down', '아래', () => { G.keys.down = true; }, () => { G.keys.down = false; })), G.H.ui);
      skyTouch();
    }
    { // 마우스
      listen(cv, 'mousedown', (e) => { if (isTouch()) return; wake(); if (document.pointerLockElement !== cv && cv.requestPointerLock) { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => {}); if (!G.drag) { G.drag = true; return; } } G.mouse = e.button === 2 ? 'put' : 'dig'; G.putT = 0; if (e.button === 0) attack(); });
      listen(window, 'mouseup', () => { if (!isTouch()) G.mouse = null; }); listen(cv, 'contextmenu', (e) => e.preventDefault());
      listen(document, 'mousemove', (e) => { if (G.skip) { G.skip--; return; } if (!G.ui && (document.pointerLockElement === cv)) turn(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), 0.0024); });
      listen(document, 'pointerlockchange', () => { G.skip = 1; if (!document.pointerLockElement && G && !G.ui && G.drag) { G.drag = false; openUi('menu'); } });
      listen(cv, 'wheel', (e) => { e.preventDefault(); pick(G.sel + Math.sign(e.deltaY)); }, { passive: false });
    }
  }
  function unride() { if (!G.ride) return; G.ride = 0; G.H.off.hidden = true; tx({ a: 'off' }); }
  function fly() { if (!free()) return; G.me.fly = !G.me.fly; G.me.vy = 0; say(G.me.fly ? '🪽 날기 켜짐 (Space 위 · C 아래)' : '날기 꺼짐'); }

  // ----- 소리 -----
  function audio() { if (CFG.mute) return; try { G.au = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* 소리 없이 */ } }
  function wake() { if (G.au && G.au.state === 'suspended') G.au.resume(); }
  function sfx(k) {
    const a = G && G.au; if (!a || a.state !== 'running') return;
    const N = { dig: [[190, 0.05]], brk: [[240, 0.07], [160, 0.08]], put: [[330, 0.06]], hit: [[140, 0.09]], hurt: [[170, 0.12], [110, 0.16]], good: [[523, 0.09], [659, 0.09], [784, 0.16]], eat: [[300, 0.06], [380, 0.06]], wind: [[420, 0.2]] }[k];
    let t = a.currentTime; for (const [f, d] of N) { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), t); g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.06); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.08); t += d; }
  }

  function tone(d) { const a = G.au, x = d.i % W + 0.5, y = Math.floor(d.i / WW) + 0.5, z = Math.floor(d.i / W) % W + 0.5, dist = Math.hypot(x - G.me.x, y - G.me.y, z - G.me.z); spark(x, y + 0.8, z); if (!a || a.state !== 'running' || dist > 32) return; const f = 261.63 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][d.n] / 12), o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.22 * (1 - dist / 34), a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.8); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.85); }

  // =========================================================  움직임
  const HW = 0.3, TALL = 1.7, EYE = 1.5;
  const topOf = (b) => (b === 17 ? 0.45 : 1);
  function blocked(x, y, z) {
    for (let by = Math.floor(y); by <= Math.floor(y + TALL); by++) for (let bz = Math.floor(z - HW); bz <= Math.floor(z + HW); bz++) for (let bx = Math.floor(x - HW); bx <= Math.floor(x + HW); bx++) { const b = at(bx, by, bz); if (SOL[b] && y < by + topOf(b)) return true; }
    return false;
  }
  function walk(dt) {
    const m = G.me, k = G.keys, low = G.dim === 1;
    if (blocked(m.x, m.y, m.z)) for (const [a, b, c] of [[0, 0.55, 0], [0, 1.01, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [1.01, 0, 0], [-1.01, 0, 0], [0, 0, 1.01], [0, 0, -1.01], [0, 2.01, 0]]) if (!blocked(m.x + a, m.y + b, m.z + c)) { m.x += a; m.y += b; m.z += c; m.peak = m.y; break; } // 밀대가 밀면 옆으로 비켜요
    let fx = (k.r ? 1 : 0) - (k.l ? 1 : 0) + G.pad[0], fz = (k.b ? 1 : 0) - (k.f ? 1 : 0) + G.pad[1]; const d = Math.hypot(fx, fz); if (d > 1) { fx /= d; fz /= d; }
    const wet = at(Math.floor(m.x), Math.floor(m.y + 0.5), Math.floor(m.z)) === 4, run = (k.run || Math.hypot(...G.pad) > 0.95) && G.en > 3;
    const glide = !m.ground && !m.fly && !wet && k.up && m.vy < 0 && count(140) > 0;
    const v = (m.fly ? 11 : wet ? 3 : glide ? 9.5 : G.ride ? 10 : run ? 6.4 : 4.4) * (eff('speed') ? 1.4 : 1), hop = (G.ride ? 10.4 : 8.3) + (eff('jump') ? 2.6 : 0), c = Math.cos(m.r), s = Math.sin(m.r), ac = 1 - Math.exp(-dt * (m.ground || m.fly ? 14 : 4));
    m.vx = lerp(m.vx, (fx * c + fz * s) * v, ac); m.vz = lerp(m.vz, (fz * c - fx * s) * v, ac);
    m.moving = d > 0.1; G.glide = glide;
    if (m.fly) m.vy = lerp(m.vy, ((k.up ? 1 : 0) - (k.down ? 1 : 0)) * 9, ac);
    else {
      m.vy -= (low ? 11 : 25) * dt;
      if (wet) { m.vy = Math.max(m.vy, -2.5); if (k.up) m.vy = Math.min(m.vy + 40 * dt, 4.2); m.peak = m.y; } else if (k.up && m.ground) { m.vy = hop; m.ground = false; if (!free()) G.en -= 0.04; }
      if (eff('feather')) { m.vy = Math.max(m.vy, -6); m.peak = m.y; }
      if (glide) { m.vy = Math.max(m.vy, -1.7); m.peak = Math.min(m.peak, m.y + 2); }
      const bx = Math.floor(m.x), bz = Math.floor(m.z); // 바람꽃 돌 위에서는 위로 떠올라요
      for (let q = 1; q < 15; q++) { const b = at(bx, Math.floor(m.y + 0.1) - q, bz); if (b === 19) { m.vy = Math.min(m.vy + 52 * dt, 7.5 - q * 0.25); m.peak = m.y; if (!G.windT || performance.now() - G.windT > 900) { G.windT = performance.now(); sfx('wind'); } break; } if (SOL[b]) break; }
    }
    m.vy = clamp(m.vy, -38, 20);
    const mvA = (ax, d2) => { // 한 축씩 조금씩 움직여요
      let left = d2; while (Math.abs(left) > 1e-6) { const st = clamp(left, -0.2, 0.2), p = [m.x, m.y, m.z]; p[ax] += st; if (blocked(...p)) return true; m.x = p[0]; m.y = p[1]; m.z = p[2]; left -= st; } return false;
    };
    const hx = mvA(0, m.vx * dt), hz = mvA(2, m.vz * dt);
    if ((hx || hz) && isTouch() && m.ground && m.moving && !blocked(m.x + (hx ? Math.sign(m.vx) * 0.3 : 0), m.y + 1.05, m.z + (hz ? Math.sign(m.vz) * 0.3 : 0))) { m.vy = 8.3; m.ground = false; } // 태블릿은 한 칸은 저절로 뛰어요
    if (hx) m.vx = 0; if (hz) m.vz = 0;
    const vy = m.vy, hy = mvA(1, vy * dt); m.ground = false;
    if (hy) {
      if (vy < 0) {
        m.ground = true; while (!blocked(m.x, m.y - 0.01, m.z)) m.y -= 0.01;
        const fall = m.peak - m.y, b = at(Math.floor(m.x), Math.floor(m.y - 0.2), Math.floor(m.z)); m.vy = 0;
        if (b === 20 && fall > 1.5) { m.vy = Math.min(13, Math.sqrt(fall) * 5); m.ground = false; } else if (fall > (low ? 9 : 4.2) && !free() && !G.ride) hurt(Math.floor(fall - (low ? 8 : 3.2)));
        m.peak = m.y;
      } else m.vy = 0;
    } else m.peak = Math.max(m.peak, m.y);
    if (m.fly) m.peak = m.y;
    if (m.y < -14) { if (G.dim) { say('🌠 별빛이 하늘섬으로 데려다줬어요'); m.y = 30; m.vy = 0; m.peak = 30; tx({ a: 'void' }); } else { say('☁️ 구름이 받아서 섬으로 올려 줬어요'); home(); if (!free()) hurt(4, null, true); } }
  }
  function home() { const m = G.me, p = G.home && !blocked(...G.home) ? G.home : G.wspawn; Object.assign(m, { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, fly: false }); for (let k = 0; k < 40 && blocked(m.x, m.y, m.z); k++) m.y++; m.peak = m.y; }
  function hurt(n, from, soft) {
    if (free() || !n || G.dead) return;
    const a = Math.max(0, ...G.inv.map(armorOf)); if (from) n *= (1 - a) * (eff('tough') ? 0.65 : 1);
    if (soft) n = Math.min(n, G.hp - 1);
    G.hp -= n; G.hurtT = performance.now(); sfx('hurt'); G.H.red.classList.remove('on'); void G.H.red.offsetWidth; G.H.red.classList.add('on'); if (navigator.vibrate) try { navigator.vibrate(30); } catch { /* */ }
    if (from) { const dx = G.me.x - from[0], dz = G.me.z - from[1], d = Math.hypot(dx, dz) || 1; G.me.vx += dx / d * 7; G.me.vz += dz / d * 7; G.me.vy = Math.max(G.me.vy, 4); }
    if (G.hp > 0) return;
    G.dead = true; G.hp = 20; G.en = Math.max(G.en, 10); closeUi(); say('💫 정신을 잃었어요. 포근한 곳에서 다시 일어나요 (가방은 그대로예요)', 5000);
    if (G.dim) tx({ a: 'void' }); else home(); setTimeout(() => { if (G) G.dead = false; }, 1500);
  }
  const eff = (k) => (G.fx && G.fx[k] > performance.now());
  // ----- 보고 있는 블록 -----
  function look() { const m = G.me, c = Math.cos(m.rp); return [-Math.sin(m.r) * c, Math.sin(m.rp), -Math.cos(m.r) * c]; }
  function ray(max = 5) {
    const o = [G.me.x, G.me.y + EYE, G.me.z], d = look(), c = o.map(Math.floor), st = d.map(Math.sign), td = d.map((v) => Math.abs(1 / v)), t = d.map((v, i) => (v > 0 ? c[i] + 1 - o[i] : o[i] - c[i]) * td[i]); let ax = 1, dist = 0;
    while (dist < max) { const b = at(...c); if (b && b !== 4) return { x: c[0], y: c[1], z: c[2], b, n: [0, 1, 2].map((i) => (i === ax ? -st[i] : 0)), dist }; ax = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : t[1] < t[2] ? 1 : 2; dist = t[ax]; c[ax] += st[ax]; t[ax] += td[ax]; }
    return null;
  }
  function target(far) { // 겨눈 생물
    const o = [G.me.x, G.me.y + EYE, G.me.z], d = look(); let best = null, bd = (ray(far || 5) || { dist: 99 }).dist;
    for (const [id, m] of G.mobs) { if (id === G.ride) continue; const R = m.k === 'whale' ? 2.6 : 0.65, c = [m.x - o[0], m.y + (m.k === 'whale' ? 1.2 : 0.5) - o[1], m.z - o[2]], t = c[0] * d[0] + c[1] * d[1] + c[2] * d[2]; if (t < 0 || t > (far || (m.k === 'whale' ? 7.5 : 4))) continue; if (Math.hypot(c[0] - d[0] * t, c[1] - d[1] * t, c[2] - d[2] * t) < R && Math.max(0, t - R) < bd) { best = id; bd = t - R; } }
    return best;
  }
  const rune = () => (held() && held()[3]) || 0;
  function attack() { G.swing = 1; const id = target(); if (id == null || performance.now() - (G.atkT || 0) < 270) return; G.atkT = performance.now(); G.dig = null; tx({ a: 'hit', id, h: G.heldId, u: rune() }); wear(); }
  function work(dt, now) {
    const r = ray(), D = G.dig; G.sel3.visible = !!r; if (r) G.sel3.position.set(r.x + 0.5, r.y + 0.5, r.z + 0.5);
    let pr = 0;
    if (G.mouse === 'dig' && r && B[r.b].hard !== Infinity && target() == null) {
      const i = idx(r.x, r.y, r.z); if (!D || D.i !== i) G.dig = { i, t: 0, s: 0 };
      const q = G.dig, need = free() ? 0.18 : M.digTime(r.b, G.heldId, rune()); q.t += dt; pr = q.t / need; G.swing = Math.max(G.swing || 0, 0.4); if (q.t - q.s > 0.22) { q.s = q.t; sfx('dig'); G.swing = 1; }
      if (q.t >= need) { tx({ a: 'set', x: r.x, y: r.y, z: r.z, b: 0, h: G.heldId, u: rune() }); setAt(i, 0); sfx('brk'); if (!free()) { if (!M.canGet(r.b, G.heldId)) say(`${B[r.b].name}은(는) ${['나무', '달돌', '초록쇠'][B[r.b].tier]} 곡괭이부터 얻을 수 있어요`); wear(); G.en -= 0.03; } G.dig = null; pr = 0; }
    } else G.dig = null;
    G.H.cross.style.setProperty('--p', clamp(pr, 0, 1) * 360 + 'deg'); G.H.cross.classList.toggle('dig', pr > 0);
    if (G.mouse === 'put' && now > (G.putT || 0)) { G.putT = now + 240; use(r); }
  }
  function use(r) {
    const s = held(), it = s && I[s[0]]; G.swing = 1; const now = performance.now();
    const mob = target(), mo = G.mobs.get(mob);
    if (mo && ['fox', 'sol', 'deer'].includes(mo.k)) { // 먹이 주기 · 앉히기 · 타기
      G.mouse = null; const feed = !mo.pet && it && (it.food || it.id === 106); if (feed && !free() && !--s[1]) G.inv[G.sel] = null; bar();
      return void tx({ a: 'mob', id: mob, item: feed ? it.id : 0, sit: G.keys.run ? 1 : 0 });
    }
    if (it && it.fx) { G.fx = G.fx || {}; G.fx[it.fx[0]] = now + it.fx[1] * 1000; if (!free() && !--s[1]) G.inv[G.sel] = null; G.mouse = null; sfx('eat'); say(`✨ ${it.name} 효과 (${it.fx[1]}초)`); bar(); return; }
    if (it && it.id === 143) { // 별새총
      if (now - (G.atkT || 0) < 600) return; if (!free() && !count(3)) return say('달돌이 있어야 쏠 수 있어요');
      G.atkT = now; if (!free()) take(3, 1); const id = target(25), d = look(), e = id != null ? Math.hypot(G.mobs.get(id).x - G.me.x, G.mobs.get(id).z - G.me.z) : 18; for (let q = 1.5; q < e; q += 1.2) spark(G.me.x + d[0] * q, G.me.y + EYE - 0.1 + d[1] * q, G.me.z + d[2] * q);
      sfx('put'); if (id != null) tx({ a: 'hit', id, h: 143, far: 1 }); wear(); return bar();
    }
    if (it && it.id === 144) { // 낚시: 물을 보고 던지고, 입질이 오면 다시 눌러요
      G.mouse = null; const f = G.fish;
      if (f) { G.fish = null; if (f.bite && now < f.bite + 1500) { tx({ a: 'fish' }); wear(); sfx('good'); } else say(f.bite ? '늦었어요! 다시 던져 봐요' : '너무 일찍 당겼어요'); return; }
      const d = look(); for (let q = 0.5; q < 7; q += 0.25) { const b = at(Math.floor(G.me.x + d[0] * q), Math.floor(G.me.y + EYE + d[1] * q), Math.floor(G.me.z + d[2] * q)); if (b === 4) { G.fish = { at: now + 2500 + Math.random() * 5000 }; sfx('eat'); return say('🎣 던졌어요. 입질이 오면 바로 눌러요!'); } if (b) break; }
      return say('물을 보고 던져요');
    }
    if (r && B[r.b].use && !(G.keys.run && it && it.block)) {
      const u = B[r.b].use, pos = { x: r.x, y: r.y, z: r.z }; G.mouse = null;
      if (u === 'craft') return openUi('bag');
      if (u === 'rune') return openUi('rune');
      if (u === 'bed') { G.home = [r.x + 0.5, r.y + 1, r.z + 0.5]; const t = (G.time % G.day) / G.day; saveMe(); if (G.dim) return say('여기서는 잠이 안 와요'); if (t < 0.62 || t > 0.96) return say('🛏️ 여기서 다시 태어나요. 잠은 밤에만 잘 수 있어요'); openUi('bed'); G.sleep = true; tx({ a: 'sleep', on: 1 }); return; }
      if (u === 'bell') { saveMe(); say('🔔 데엥—'); sfx('good'); } else if (u !== 'chest') sfx('put');
      return void tx({ a: 'use', ...pos });
    }
    if (it && it.food) { if (free()) return; if (G.en >= 19.5 && G.hp >= 20) return say('지금은 배가 불러요'); G.en = Math.min(20, G.en + it.food); G.hp = Math.min(20, G.hp + it.food * 0.25); if (!--s[1]) G.inv[G.sel] = null; sfx('eat'); bar(); return; }
    const b = it ? (it.block && B[it.id].place ? it.id : it.plant) : 0; if (!r || !b) return;
    const over = B[r.b].shape === 'cross', x = r.x + (over ? 0 : r.n[0]), y = r.y + (over ? 0 : r.n[1]), z = r.z + (over ? 0 : r.n[2]);
    if (!inside(x, y, z)) return say('여기는 하늘의 끝이에요');
    const cur = at(x, y, z); if (cur && cur !== 4 && B[cur].shape !== 'cross') return;
    if (B[b].shape === 'cross') { const u = at(x, y - 1, z); if (![1, 2, 33].includes(u) && !(b === 32 && OPQ[u])) return say('흙이나 풀 위에 심어요'); }
    const m = G.me; if (B[b].solid && x < m.x + HW && x + 1 > m.x - HW && z < m.z + HW && z + 1 > m.z - HW && y < m.y + TALL && y + topOf(b) > m.y + 0.01) return;
    tx({ a: 'set', x, y, z, b, item: it.id }); setAt(idx(x, y, z), b); sfx('put'); if (!free() && !--s[1]) G.inv[G.sel] = null; bar(); quest();
  }

  // =========================================================  매 프레임
  const mixC = (v, a, b, t) => v.set(...[16, 8, 0].map((s) => lerp((a >> s & 255) / 255, (b >> s & 255) / 255, t)));
  function sky(t) {
    const U = G.uni, d = (G.time % G.day) / G.day, up = Math.sin((d + 0.04) / 0.66 * Math.PI), day = d > 0.62 ? clamp((d - 0.96) / 0.04, 0, 1) * 0.5 : clamp(up * 2.6, 0, 1), dawn = clamp(1 - Math.abs(day - 0.45) * 2.4, 0, 1);
    const D = G.dome.material.uniforms, far = G.dim === 1 ? 46 : CFG.low ? 62 : 118; U.fog.value.set(far * 0.5, far); U.t.value = t;
    if (G.dim === 0) {
      G.sunV = 0.2 + day * 0.8; mixC(U.sun.value, 0x3d4486, 0xffffff, day); mixC(U.amb.value, 0x1b1a3a, 0x3d3a66, day); mixC(U.fogC.value, 0x2a2a5e, 0xcdeefb, day); mixC(D.a.value, 0x121236, 0x6cb8f2, day); const w = new THREE.Vector3(); mixC(w, 0xffa98f, 0xffa98f, 0); U.fogC.value.lerp(w, dawn * 0.65);
      const a = d < 0.66 ? (d + 0.04) / 0.7 * Math.PI : (d - 0.66) / 0.34 * Math.PI; D.sd.value.set(Math.cos(a), Math.sin(a), 0.35); mixC(D.sc.value, d < 0.66 ? 0xfff2b8 : 0xdfe4ff, 0xffffff, 0.2); D.n.value = (1 - day) * (G.flags.lit || G.flags.whale ? 1.6 : 1);
    } else if (G.dim === 1) { G.sunV = 0; U.sun.value.set(0, 0, 0); mixC(U.amb.value, 0x5a7a96, 0, 0); mixC(U.fogC.value, 0x17303f, 0, 0); D.a.value.copy(U.fogC.value); D.sc.value.copy(U.fogC.value); D.n.value = 0; } else { G.sunV = 0.8; mixC(U.sun.value, 0xb9b4ff, 0, 0); mixC(U.amb.value, 0x4a4690, 0, 0); mixC(U.fogC.value, 0x2b1f66, 0, 0); mixC(D.a.value, 0x0c0830, 0, 0); D.sc.value.set(1, 0.75, 0.95); D.sd.value.set(0.4, 0.5, -0.7); D.n.value = 1.9; }
    if (eff('night')) U.amb.value.set(0.72, 0.8, 0.88);
    G.dome.position.copy(G.cam.position); G.sea.visible = G.dim !== 1; G.sea.position.set(G.me.x, -9, G.me.z); G.sea.material.map.offset.set(t * 0.002 + G.me.x / 900 * 7, -G.me.z / 900 * 7); G.sea.material.color.setRGB(...(G.dim ? [0.5, 0.4, 0.9] : [lerp(U.fogC.value.x, 1, 0.4), lerp(U.fogC.value.y, 1, 0.4), lerp(U.fogC.value.z, 1, 0.4)]));
  }
  function frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - G.last) / 1000), t = now / 1000; G.last = now; const m = G.me;
    if (S.ws !== G.sock) { if (S.ws && S.ws.readyState === 1) { G.sock = S.ws; saveMe(); tx({ a: 'enter', w: G.id }); say('다시 연결됐어요'); } return G.gl.render(G.scene, G.cam); } // 끊겼다 이어지면 다시 들어가요
    G.time += dt; walk(dt); if (!G.ui) work(dt, now); else G.sel3.visible = false;
    if (!free()) { // 기운과 체력
      G.en = clamp(G.en - dt * (m.moving ? (G.keys.run ? 0.035 : 0.018) : 0.006), 0, 20);
      if (now - (G.hurtT || 0) > 5000 && G.en > 12 && G.hp < 20) { G.hp = Math.min(20, G.hp + dt * 0.7); G.en -= dt * 0.12; }
      if (G.en <= 0 && now - (G.hungT || 0) > 4000) { G.hungT = now; say('🍞 배가 고파요! 열매나 빵을 먹어요'); hurt(1, null, true); }
      G.H.hp.style.width = G.hp * 5 + '%'; G.H.en.style.width = G.en * 5 + '%';
    }
    if (eff('heal')) G.hp = Math.min(20, G.hp + dt);
    if (G.fish && !G.fish.bite && now > G.fish.at) { G.fish.bite = now; sfx('hit'); say('❗ 입질이 왔어요! 지금 눌러요', 1500); } if (G.fish && (G.heldId !== 144 || (G.fish.bite && now > G.fish.bite + 1600))) { if (G.heldId === 144) say('물고기가 도망갔어요'); G.fish = null; }
    // 바뀐 블록 다시 그리기
    if (G.relit.length) { let a = 1e9, b = 1e9, c = -1, e = -1; for (const [x, z] of G.relit) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); e = Math.max(e, z); } G.relit = []; light(a - 15, b - 15, c + 15, e + 15); const cx = (a + c) / 2, cz = (b + e) / 2, R = Math.max(c - a, e - b) / 2; touch(Math.floor(cx), Math.floor(cz), Math.ceil(R) + 1); for (const [k] of nearChunks()) { mesh(k % CN, Math.floor(k / CN)); G.dirty.delete(k); } touch(Math.floor(cx), Math.floor(cz), Math.ceil(R) + 14); }
    if (G.dirty.size) { let bk = -1, bd = 1e9; for (const k of G.dirty) { const d = Math.hypot(k % CN * CS + 8 - m.x, Math.floor(k / CN) * CS + 8 - m.z); if (d < bd) { bd = d; bk = k; } } G.dirty.delete(bk); mesh(bk % CN, Math.floor(bk / CN)); }
    for (const o of G.mobs.values()) moveEnt(o, dt, t); for (const o of G.ps.values()) moveEnt(o, dt, t);
    const P = G.dust; for (let j = 0; j < P.max; j++) { const v = P.v[j]; if (!v) continue; v[3] -= dt; v[1] -= 12 * dt; if (v[3] <= 0) { P.pos[j * 3 + 1] = -999; P.v[j] = null; continue; } for (let q = 0; q < 3; q++) P.pos[j * 3 + q] += v[q] * dt; } P.g.attributes.position.needsUpdate = true;
    const bob = m.ground && m.moving ? Math.sin(t * 11) * 0.035 : 0; G.cam.position.set(m.x, m.y + EYE + bob + (G.ride ? 0.75 : 0), m.z); G.cam.rotation.set(m.rp, m.r, 0); const fov = 72 + (G.keys.run && m.moving ? 5 : 0) + (G.glide ? 8 : 0); if (Math.abs(G.cam.fov - fov) > 0.2) { G.cam.fov = lerp(G.cam.fov, fov, 0.15); G.cam.updateProjectionMatrix(); }
    G.swing = Math.max(0, (G.swing || 0) - dt * 4.5); const sw = Math.sin(G.swing * Math.PI); G.hand.position.set(Math.min(0.44, G.cam.aspect * 0.29) - sw * 0.12, -0.2 + bob * 0.5 + sw * 0.08, -0.6 - sw * 0.1); G.hand.rotation.set(-sw * 0.8, -0.35, sw * 0.5);
    sky(t); G.gl.render(G.scene, G.cam);
    if (now - (G.mvT || 0) > 110) { G.mvT = now; const k = [m.x, m.y, m.z].map((v) => +v.toFixed(2)), r = [+m.r.toFixed(2), +m.rp.toFixed(2)], key = k + '|' + r + '|' + G.heldId; if (key !== G.mvK || now - G.mvS > 5000) { G.mvK = key; G.mvS = now; tx({ a: 'mv', dim: G.dim, p: k, r, h: G.heldId }); } const on2 = Object.values(I).filter((q) => q.fx && eff(q.fx[0])).map((q) => `${q.name} ${Math.ceil((G.fx[q.fx[0]] - now) / 1000)}초`).join('  '); if (G.H.fx.textContent !== on2) G.H.fx.textContent = on2; const d = (G.time % G.day) / G.day; G.H.clock.textContent = G.dim ? '' : d < 0.3 ? '☀️ 아침' : d < 0.5 ? '🌤️ 낮' : d < 0.62 ? '🌇 저녁' : '🌙 밤'; }
  }
  return { open, close, on, debug: () => G };
})();
