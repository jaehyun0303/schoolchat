'use strict';
/* ☁️ 디톡 하늘섬 — 구름 위 섬에서 캐고, 쌓고, 만들고, 모험하는 블록 놀이터 (친구와 같이)
   규칙은 skymap.js(SkyMap), 블록이 바뀌는 순서는 서버(skyisle.js)가 정해요. app.js의 h, fill, api, toast, S를 같이 써요. */
const Sky = (() => {
  const M = window.SkyMap, WILD = M.wild, { W, HT, B, I, idx, inside } = M, CS = 16, AREA = 256;
  const ix = (i) => i & 4095, iz = (i) => i >> 12 & 4095, iy = (i) => i >> 24, ck = (cx, cz) => cx + cz * 256;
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
    let mode = 'survival', kind = 'wild', list = null;
    const go = async (path, body) => { try { const r = await api(path, body); if (r.id) start(r.id); } catch (ex) { toast(ex.message); } };
    const name = h('input', { type: 'text', maxlength: 16, placeholder: '세계 이름', 'aria-label': '세계 이름' }), code = h('input', { type: 'text', maxlength: 6, placeholder: '초대 코드 6자', 'aria-label': '초대 코드', class: 'sky-code' });
    const draw = () => fill(box,
      h('div', { class: 'sky-top' }, h('div', { class: 'sky-logo' }, h('b', null, '디톡 하늘섬'), h('i', null, '구름 위에서 캐고, 쌓고, 모험해요')), h('button', { type: 'button', class: 'sky-x', 'aria-label': '닫기', onclick: close }, '✕')),
      note && h('p', { class: 'sky-note' }, note),
      h('div', { class: 'sky-cols' },
        h('section', null, h('h3', null, '내 세계'),
          list === null ? h('p', { class: 'sky-dim' }, '불러오는 중…') : !list.length ? h('p', { class: 'sky-dim' }, '아직 세계가 없어요. 새로 만들거나 친구의 초대 코드로 들어가요.')
            : list.map((w) => h('div', { class: 'sky-w' },
              h('button', { type: 'button', class: 'sky-wgo', onclick: () => start(w.id) }, h('b', null, w.name), h('i', null, `${w.kind === 'wild' ? '🌍 야생' : '☁️ 하늘섬'} · ${MODE[w.mode][0]} · ${w.mine ? '내가 만든 세계' : w.owner + '의 세계'} · ${w.members}명`), w.on > 0 && h('em', null, `지금 ${w.on}명 노는 중`)),
              h('button', { type: 'button', title: '초대 코드 복사', onclick: () => { navigator.clipboard?.writeText(w.code).catch(() => {}); toast(`초대 코드: ${w.code}`); } }, '초대 ' + w.code),
              h('button', { type: 'button', class: 'del', onclick: async () => { if (!confirm(w.mine ? `'${w.name}' 세계를 지울까요? 모두의 건물이 사라지고 되돌릴 수 없어요.` : '이 세계를 내 목록에서 뺄까요?')) return; try { await api('/api/sky/remove', { id: w.id }); menu(); } catch (ex) { toast(ex.message); } } }, w.mine ? '지우기' : '빼기')))),
        h('section', null, h('h3', null, '새 세계 만들기'), name,
          h('div', { class: 'sky-modes two' }, [['wild', '🌍 야생', '끝이 안 보이는 땅. 만들 때마다 지형이 달라요. 마을·동굴·신전을 찾고 어둠용을 물리쳐요'], ['sky', '☁️ 하늘섬', '처음 버전의 작은 섬. 지형이 아담해서 집 짓기에 좋아요']].map(([k, t, d]) => h('button', { type: 'button', class: k === kind ? 'on' : '', onclick: () => { kind = k; draw(); } }, h('b', null, t), h('i', null, d)))),
          h('div', { class: 'sky-modes' }, Object.entries(MODE).map(([k, [t, d]]) => h('button', { type: 'button', class: k === mode ? 'on' : '', onclick: () => { mode = k; draw(); } }, h('b', null, t), h('i', null, d)))),
          h('button', { type: 'button', class: 'sky-go', onclick: () => go('/api/sky/worlds', { name: name.value.trim() || (kind === 'wild' ? '우리 야생' : '우리 하늘섬'), mode, kind }) }, '만들고 들어가기'),
          h('h3', null, '친구 세계로 가기'), h('div', { class: 'sky-join' }, code, h('button', { type: 'button', class: 'sky-go', onclick: () => go('/api/sky/join', { code: code.value }) }, '들어가기')),
          h('h3', null, '설정'), opt('low', '저사양 모드 (멀리는 안 보이지만 부드러워요)'), opt('mute', '소리 끄기'))),
      h('p', { class: 'sky-dim' }, isTouch() ? '왼쪽 원을 밀어서 걷고, 화면을 끌어서 둘러봐요.' : 'WASD 걷기 · Shift 달리기 · Space 뛰기 · 왼쪽 클릭 캐기/공격 · 오른쪽 클릭 놓기/열기 · E 가방 · M 지도 · 1~9 고르기 · F 날기(자유) · Esc 메뉴'));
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
    // 야생
    const logT = (a, b, c) => (g) => { wash(g, a); for (let i = 0; i < 4; i++) pillow(g, i * 16 + 1, -8, 14, 80, 5, i % 2 ? b : c, '#c9a27c'); for (let i = 0; i < 4; i++) blob(g, 8 + (i * 27) % 56, 10 + i * 15, 2.5, 4, a, 0.8); }, ringT = (a, b) => (g) => { wash(g, a); for (const [q, c] of [[25, b], [18, a], [11, b], [5, a]]) blob(g, 32, 32, q, q, c); };
    tile('oak', logT('#7a5238', '#94694a', '#a37755')); tile('oakT', ringT('#a37755', '#d9b48a')); tile('leafO', leaf('#6cc06a', '#86d67c', '#53a659')); tile('leafP', leaf('#3f8f6c', '#55a881', '#2f7759'));
    tile('sstone', (g, r) => { wash(g, '#f3c98c', '#e8b877'); for (let y = 0; y < 4; y++) { g.fillStyle = y % 2 ? '#f9d9a4' : '#e2ad6b'; g.globalAlpha = 0.6; g.fillRect(0, y * 16 + 3, 64, 5); } g.globalAlpha = 1; spots(g, r, 6, '#d99c5a', 0.35, 2, 4); });
    tile('lava', (g, r) => { wash(g, '#ff8a3a', '#ff7430'); spots(g, r, 9, '#ffc552', 0.75, 6, 13); spots(g, r, 7, '#fff0a8', 0.8, 2, 5); spots(g, r, 5, '#d9482a', 0.5, 4, 8); });
    tile('cact', (g) => { wash(g, '#4fae78'); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#5fc288' : '#459c6b'; g.fillRect(i * 16, 0, 13, 64); } for (let i = 0; i < 9; i++) blob(g, 7 + (i % 4) * 16, 6 + (i * 23) % 60, 2, 2, '#fff4d0'); }); tile('cactT', (g) => { wash(g, '#5fc288'); blob(g, 32, 32, 22, 22, '#76d49b'); star(g, 32, 32, 9, '#ffb3c7'); });
    tile('ice', (g) => { wash(g, '#bfe6fb', '#a9d8f5'); g.strokeStyle = '#eafaff'; g.lineWidth = 4; g.lineCap = 'round'; for (const [a, b, c, d] of [[10, 40, 30, 18], [34, 52, 52, 34], [40, 14, 50, 8]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); } });
    tile('tuft', (g) => { for (const [x, t, c] of [[10, 34, '#4fb887'], [20, 22, '#63cf9c'], [31, 14, '#4fb887'], [42, 24, '#63cf9c'], [53, 32, '#4fb887']]) { g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(32 + (x - 32) * 0.5, 66); g.quadraticCurveTo(x, 46, x, t); g.stroke(); } });
    const deep = stone('#5f5a8a', '#6f6aa0', '#48436f'); tile('deep', deep); tile('bed0', (g, r) => { stone('#2f2b4a', '#45406a', '#1c1930')(g, r); spots(g, r, 6, '#5a5488', 0.5, 4, 8); });
    tile('bloom', (g) => { stalk(g, '#4fb887', 32, 24); for (let i = 0; i < 6; i++) blob(g, 32 + Math.cos(i * 1.047) * 10, 20 + Math.sin(i * 1.047) * 10, 6, 6, '#fff'); blob(g, 32, 20, 6, 6, '#ffd166'); blob(g, 42, 44, 7, 4, '#63cf9c'); });
    tile('holy', brick('#3f5f6c', '#55808c', '#8fd0d0')); const fr = (on) => (g, r) => { brick('#3f5f6c', '#55808c', '#8fd0d0')(g, r); blob(g, 32, 32, 21, 21, '#c9a24a'); blob(g, 32, 32, 15, 15, on ? '#8dfff0' : '#1d2f3a'); if (on) { blob(g, 32, 32, 7, 11, '#1d3a4a'); blob(g, 28, 27, 3, 3, '#fff'); } }; tile('frame0', fr(0)); tile('frame1', fr(1));
    tile('gate', (g, r) => { wash(g, '#140c33'); spots(g, r, 8, '#4a2fa0', 0.6, 5, 12); spots(g, r, 14, '#8dfff0', 0.9, 1, 2.4); spots(g, r, 8, '#ff9ae8', 0.9, 1, 2.2); });
    tile('obs', (g, r) => { wash(g, '#241a45', '#1b1338'); spots(g, r, 8, '#3a2b6e', 0.7, 5, 12); spots(g, r, 5, '#8f6bff', 0.7, 1.5, 3); }); tile('nest', (g) => { g.strokeStyle = '#3b2f5c'; g.lineWidth = 7; g.strokeRect(4, 4, 56, 56); g.lineWidth = 4; for (const q of [20, 32, 44]) { g.beginPath(); g.moveTo(q, 4); g.lineTo(q, 60); g.moveTo(4, q); g.lineTo(60, q); g.stroke(); } blob(g, 32, 32, 9, 9, '#ff8a4c'); blob(g, 32, 32, 4, 4, '#ffe28a'); });
    tile('straw', (g, r) => { wash(g, '#e8c069', '#d9ab52'); for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? '#f6dc93' : '#c4933f'; g.lineWidth = 2.5; const x = r() * 64, y = r() * 64; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 13); g.stroke(); } }); tile('path', (g, r) => { wash(g, '#d9b08a'); spots(g, r, 10, '#e8c7a4', 0.7, 4, 9); spots(g, r, 8, '#b98d68', 0.5, 2, 4); });
    tile('egg', (g, r) => { wash(g, '#2c2450'); spots(g, r, 10, '#6ff0ff', 0.8, 2, 5); spots(g, r, 6, '#8f6bff', 0.7, 3, 6); }); tile('oakS', (g) => { stalk(g, '#7a5238', 32, 30); blob(g, 22, 26, 11, 8, '#6cc06a'); blob(g, 42, 24, 11, 8, '#86d67c'); blob(g, 32, 13, 10, 8, '#53a659'); });
    tile('ladder', (g) => { g.strokeStyle = '#a37755'; g.lineWidth = 7; g.lineCap = 'round'; for (const x of [12, 52]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); } g.strokeStyle = '#c99a70'; for (const y of [8, 24, 40, 56]) { g.beginPath(); g.moveTo(12, y); g.lineTo(52, y); g.stroke(); } });
    tile('bomb', (g) => { wash(g, '#ff7a5c'); for (let i = 0; i < 4; i++) pillow(g, i * 16 + 1, 0, 14, 64, 5, i % 2 ? '#ff947a' : '#ff866a'); pillow(g, 0, 20, 64, 24, 3, '#fff4e2'); star(g, 18, 32, 8, '#ff5a3c'); star(g, 46, 32, 8, '#ff5a3c'); }); tile('bombT', (g) => { wash(g, '#ff866a'); blob(g, 32, 32, 14, 14, '#fff4e2'); blob(g, 32, 32, 6, 6, '#4a3a4a'); });
    tile('books', (g, r) => { plank(g, r); for (const y of [6, 36]) { g.fillStyle = '#6a4630'; g.fillRect(3, y, 58, 23); for (let i = 0; i < 7; i++) { g.fillStyle = ['#ff8fa3', '#7cc7ff', '#ffd166', '#9be37d', '#b79bff'][(i + y) % 5]; g.fillRect(5 + i * 8, y + 3 + (i % 3) * 2, 6.5, 20 - (i % 3) * 2); } } });
    const pum = (f) => (g) => { wash(g, '#f29a3c'); for (let i = 0; i < 4; i++) pillow(g, i * 16 + 1, 0, 14, 64, 6, i % 2 ? '#f7ac52' : '#f5a145'); if (f) { g.fillStyle = f; g.beginPath(); g.moveTo(12, 30); g.lineTo(20, 16); g.lineTo(28, 30); g.moveTo(36, 30); g.lineTo(44, 16); g.lineTo(52, 30); g.fill(); g.beginPath(); g.roundRect(14, 38, 36, 12, 5); g.fill(); } }; tile('pump', pum()); tile('pumpL', pum('#fff3a8')); tile('pumpT', (g) => { wash(g, '#f5a145'); for (const q of [24, 15]) blob(g, 32, 32, q, q, q > 20 ? '#f7ac52' : '#f29a3c'); blob(g, 32, 32, 6, 6, '#6a8a4a'); });
    tile('fire', (g, r) => { stone('#a8434a', '#c2595a', '#7f2d3c')(g, r); spots(g, r, 7, '#ff9d5c', 0.45, 1.5, 3); }); tile('fireB', brick('#4a1c2c', '#74303f', '#e08a6a'));
    tile('hyd', (g, r) => { brick('#2c574e', '#3f7a6a', '#8fd0b0')(g, r); [['#ff7a4d', 14], ['#9c7bff', 32], ['#6fd8ff', 50]].forEach(([c, x]) => { blob(g, x, 32, 7, 11, c); blob(g, x, 32, 2.5, 8, '#1b2f2a'); }); });
    const met = (a, b, c) => (g) => { wash(g, a); pillow(g, 4, 4, 56, 56, 9, b, '#fff'); pillow(g, 16, 16, 32, 32, 7, c, '#fff'); }; tile('met1', met('#4fae86', '#7fe3b4', '#a6f5cf')); tile('met2', met('#e0a63a', '#ffd766', '#fff0b3'));
    const same = (id, t) => { FACE[id] = [t, t, t].map((k) => TILE[k]); };
    const three = (id, a, b, c) => { FACE[id] = [a, b, c].map((k) => TILE[k]); };
    three(1, 'grass', 'grassS', 'soil'); same(2, 'soil'); same(3, 'moon'); same(4, 'water'); three(5, 'trunkT', 'trunk', 'trunkT'); same(6, 'leaf'); same(7, 'plank'); same(8, 'sand'); same(9, 'glass'); same(10, 'ember'); same(11, 'green'); same(12, 'starO');
    three(13, 'benchT', 'benchS', 'plank'); three(14, 'kilnT', 'kiln', 'kilnT'); same(15, 'box'); same(16, 'lamp'); same(17, 'bed'); same(18, 'beacon'); three(19, 'wind', 'ruin', 'ruin'); same(20, 'cloud'); same(21, 'mbrick'); for (let i = 0; i < 6; i++) same(22 + i, 'wall' + i);
    same(28, 'crop0'); same(29, 'crop1'); same(30, 'crop2'); same(31, 'flower'); same(32, 'shroom'); three(33, 'frost', 'frostS', 'soil'); same(34, 'leafF'); same(35, 'ruin'); same(36, 'door'); same(37, 'door'); same(38, 'sapling');
    same(39, 'echo'); same(40, 'song'); same(41, 'echoO'); three(42, 'moss', 'mossS', 'echo'); same(43, 'night'); same(44, 'lampOff'); same(45, 'lampOn'); same(46, 'bell'); same(47, 'sbell'); three(48, 'potT', 'pot', 'pot'); three(49, 'runeT', 'rune', 'rune');
    ['wire', 'wireOn', 'swOff', 'swOn', 'btOff', 'btOn', 'plOff', 'plOn', 'blOff', 'blOn', 'invOff', 'invOn', 'dlOff', 'dlOn', 'ghost', 'ghostO', 'note', 'cmd'].forEach((t, i) => same(50 + i, t)); same(78, 'pushF');
    ['bed0', 'sstone', 'lava'].forEach((t, i) => same(79 + i, t)); three(82, 'cactT', 'cact', 'cactT'); three(83, 'oakT', 'oak', 'oakT'); ['leafO', 'leafP', 'ice', 'tuft', 'deep', 'bloom', 'holy'].forEach((t, i) => same(84 + i, t)); three(91, 'frame0', 'holy', 'holy'); three(92, 'frame1', 'holy', 'holy'); ['gate', 'obs', 'nest', 'straw', 'path', 'egg', 'oakS'].forEach((t, i) => same(93 + i, t));
    same(160, 'ladder'); three(161, 'bombT', 'bomb', 'bombT'); three(162, 'plank', 'books', 'plank'); three(163, 'pumpT', 'pump', 'pumpT'); three(164, 'pumpT', 'pumpL', 'pumpT'); same(165, 'hyd'); same(168, 'fire'); same(169, 'fireB'); same(166, 'met1'); same(167, 'met2');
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
  const FRAG = () => `#define LAVA ${TILE.lava}.0
    precision highp sampler2DArray; uniform sampler2DArray map; uniform vec3 sun; uniform vec3 amb; uniform vec3 fogC; uniform vec2 fog; uniform float alpha; uniform float t; in vec3 vU; in vec3 vL; in float vF; out vec4 outC;
    void main(){ vec2 u=vU.xy; if(alpha<1.0||floor(vU.z+0.5)==LAVA) u+=vec2(sin(t+vU.y*6.0),cos(t*0.8+vU.x*6.0))*0.03; vec4 c=texture(map,vec3(u,floor(vU.z+0.5))); if(alpha==1.0&&c.a<0.45) discard;
      vec3 l=max(sun*pow(vL.x,1.5),amb)+vec3(1.0,0.84,0.62)*pow(vL.y,1.5); l=min(l,vec3(1.12))*vL.z;
      outC=vec4(mix(min(c.rgb,1.0)*l,fogC,smoothstep(fog.x,fog.y,vF)),alpha); }`;
  const DIRS = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const SHADE = [0.86, 0.86, 1, 0.62, 0.78, 0.78], CORNER = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const BOX = { lamp: [0.32, 0, 0.32, 0.68, 0.55, 0.68], low: [0, 0, 0, 1, 0.45, 1], flat: [0, 0, 0, 1, 0.07, 1], stub: [0.25, 0, 0.25, 0.75, 0.3, 0.75], arm: [0.2, 0.2, 0.2, 0.8, 0.8, 0.8], post: [0.08, 0, 0.08, 0.92, 1, 0.92], egg: [0.2, 0, 0.2, 0.8, 0.85, 0.8] };
  const OPQ = new Uint8Array(256), SOL = new Uint8Array(256), EMI = new Uint8Array(256);
  for (const k in B) { OPQ[k] = B[k].opaque ? 1 : 0; SOL[k] = B[k].solid ? 1 : 0; EMI[k] = B[k].light; }
  const at = (x, y, z) => (inside(x, y, z) ? G.sp.at(x, y, z) : 0);
  // 덩어리마다 빛을 따로 둬요. 위 4비트 = 하늘빛, 아래 4비트 = 등불빛
  const lumC = (cx, cz) => G.lum.get(ck(cx, cz));
  const lAt = (x, y, z) => { if (y >= HT || y < 0) return G.dim === 1 ? 0 : 240; const L = lumC(x >> 4, z >> 4); return L ? L[(x & 15) | (z & 15) << 4 | y << 8] : G.dim === 1 ? 0 : 240; };
  // 빛 퍼뜨리기. q = [x, y, z, …], lim이 있으면 그 네모 안에서만
  function spread(q, sh, lim) {
    let kx = -1, kz = -1, D = null, L = null; const keep = sh ? 15 : 240;
    for (let n = 0; n < q.length; n += 3) {
      const x = q[n], y = q[n + 1], z = q[n + 2]; if (x >> 4 !== kx || z >> 4 !== kz) { kx = x >> 4; kz = z >> 4; D = G.sp.chunk(kx, kz); L = lumC(kx, kz); }
      if (!L) continue; const v = ((L[(x & 15) | (z & 15) << 4 | y << 8] >> sh) & 15) - 1; if (v <= 0) continue;
      for (let f = 0; f < 6; f++) {
        const a = x + (f === 0) - (f === 1), b = y + (f === 2) - (f === 3), c = z + (f === 4) - (f === 5); if (b < 0 || b >= HT || (lim && (a < lim[0] || a > lim[2] || c < lim[1] || c > lim[3]))) continue;
        let D2 = D, L2 = L; if (a >> 4 !== kx || c >> 4 !== kz) { L2 = lumC(a >> 4, c >> 4); if (!L2) continue; D2 = G.sp.chunk(a >> 4, c >> 4); }
        const i = (a & 15) | (c & 15) << 4 | b << 8; if (OPQ[D2[i]] || ((L2[i] >> sh) & 15) >= v) continue;
        L2[i] = (L2[i] & keep) | v << sh; q.push(a, b, c);
      }
    }
  }
  function column(D, L, x, z, qb, X, Z, top) { let open = G.dim !== 1; const k = x | z << 4; for (let y = top; y >= 0; y--) { const i = k | y << 8, b = D[i]; if (OPQ[b]) open = false; L[i] = (open ? 240 : 0) | EMI[b]; if (EMI[b]) qb.push(X, y, Z); } }
  // 새 덩어리의 빛: 스스로 밝히고, 이미 있는 옆 덩어리와 서로 나눠요
  function lightChunk(cx, cz) {
    const D = G.sp.chunk(cx, cz), L = new Uint8Array(AREA * HT), qs = [], qb = [], x0 = cx * CS, z0 = cz * CS; if (G.dim !== 1) L.fill(240);
    let top = HT - 1; while (top > 0) { let any = 0; for (let i = top << 8, e = i + 256; i < e; i++) if (D[i]) { any = 1; break; } if (any) break; top--; } G.top.set(ck(cx, cz), top);
    G.lum.set(ck(cx, cz), L); for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) column(D, L, x, z, qb, x0 + x, z0 + z, top);
    if (G.dim !== 1) for (let y = 0; y <= top; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) { const i = x | z << 4 | y << 8; if (L[i] < 240) continue; if ((x && L[i - 1] < 240 && !OPQ[D[i - 1]]) || (x < 15 && L[i + 1] < 240 && !OPQ[D[i + 1]]) || (z && L[i - 16] < 240 && !OPQ[D[i - 16]]) || (z < 15 && L[i + 16] < 240 && !OPQ[D[i + 16]])) qs.push(x0 + x, y, z0 + z); }
    for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { // 맞닿은 면: 더 밝은 쪽에서 퍼져요
      const L2 = lumC(cx + a, cz + c); if (!L2) continue; const hi = Math.max(top, G.top.get(ck(cx + a, cz + c)));
      for (let y = 0; y <= hi; y++) for (let k = 0; k < CS; k++) { const x = a < 0 ? 0 : a > 0 ? 15 : k, z = c < 0 ? 0 : c > 0 ? 15 : k, X = a ? (a < 0 ? 15 : 0) : k, Z = c ? (c < 0 ? 15 : 0) : k, p = L[x | z << 4 | y << 8], q = L2[X | Z << 4 | y << 8]; if (p === q) continue; const P = [x0 + x, y, z0 + z], Q = [x0 + x + a, y, z0 + z + c]; if ((p >> 4) > (q >> 4) + 1) qs.push(...P); else if ((q >> 4) > (p >> 4) + 1) qs.push(...Q); if ((p & 15) > (q & 15) + 1) qb.push(...P); else if ((q & 15) > (p & 15) + 1) qb.push(...Q); }
    }
    spread(qs, 4); spread(qb, 0);
  }
  // 블록이 바뀐 곳 둘레만 빛을 다시 계산해요
  function light(x0, z0, x1, z1) {
    const qs = [], qb = [], lim = [x0, z0, x1, z1];
    for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) { const L = lumC(cx, cz); if (!L) continue; const D = G.sp.chunk(cx, cz); let top = G.top.get(ck(cx, cz)); while (top < HT - 1 && D.subarray((top + 1) << 8, (top + 2) << 8).some((v) => v)) top++; G.top.set(ck(cx, cz), top); for (let z = Math.max(z0, cz * CS); z <= Math.min(z1, cz * CS + 15); z++) for (let x = Math.max(x0, cx * CS); x <= Math.min(x1, cx * CS + 15); x++) column(D, L, x & 15, z & 15, qb, x, z, HT - 1); }
    const hi = (x, z) => G.top.get(ck(x >> 4, z >> 4)) ?? -1;
    if (G.dim !== 1) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let y = 0, e = hi(x, z); y <= e; y++) { if (lAt(x, y, z) < 240) continue; if ((x > x0 && lAt(x - 1, y, z) < 240) || (x < x1 && lAt(x + 1, y, z) < 240) || (z > z0 && lAt(x, y, z - 1) < 240) || (z < z1 && lAt(x, y, z + 1) < 240)) qs.push(x, y, z); }
    const edge = (x, z) => { if (!lumC(x >> 4, z >> 4)) return; for (let y = 0, e = Math.max(hi(x, z), hi(clamp(x, x0, x1), clamp(z, z0, z1))); y <= e; y++) { const v = lAt(x, y, z); if (v >> 4 > 1) qs.push(x, y, z); if ((v & 15) > 1) qb.push(x, y, z); } };
    for (let z = z0; z <= z1; z++) { edge(x0 - 1, z); edge(x1 + 1, z); } for (let x = x0; x <= x1; x++) { edge(x, z0 - 1); edge(x, z1 + 1); }
    spread(qs, 4, lim); spread(qb, 0, lim);
  }
  // 덩어리 그리기: 가장자리 한 칸을 더 담은 상자(18×18)에 옮겨서 빠르게 훑어요
  const PB = new Uint8Array(324 * (HT + 2)), PL = new Uint8Array(324 * (HT + 2));
  function mesh(cx, cz) {
    const out = [new Buf(0), new Buf(1)], x0 = cx * CS, z0 = cz * CS; let top = 0; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) top = Math.max(top, G.top.get(ck(cx + a, cz + c)) || 0); top = Math.min(HT, top + 2);
    const dark = G.dim === 1 ? 0 : 240; PL.fill(dark, 0, 324 * (top + 2)); PB.fill(0, 0, 324 * (top + 2));
    for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) { const L = lumC(cx + a, cz + c); if (!L) continue; const D = G.sp.chunk(cx + a, cz + c), xa = a < 0 ? 15 : 0, xb = a > 0 ? 0 : 15, za = c < 0 ? 15 : 0, zb = c > 0 ? 0 : 15; for (let y = 0; y < top; y++) for (let z = za; z <= zb; z++) for (let x = xa, i = xa | z << 4 | y << 8, o = (x + a * 16 + 1) + (z + c * 16 + 1) * 18 + (y + 1) * 324; x <= xb; x++, i++, o++) { PB[o] = D[i]; PL[o] = L[i]; } }
    for (let y = 0; y < top; y++) for (let z = 0; z < CS; z++) for (let x = 0, i = 1 + (z + 1) * 18 + (y + 1) * 324; x < CS; x++, i++) {
      const b = PB[i]; if (!b) continue; const wet = b === 4 || b === 81;
      if (OPQ[b] && OPQ[PB[i + 1]] && OPQ[PB[i - 1]] && OPQ[PB[i + 18]] && OPQ[PB[i - 18]] && OPQ[PB[i + 324]] && OPQ[PB[i - 324]]) continue;
      const d = B[b], F = FACE[b], o = out[b === 4 ? 1 : 0], X = x0 + x, Z = z0 + z;
      if (d.shape === 'cross' || d.shape === 'open' || d.shape === 'ladder' || b === 46 || b === 47) {
        const l = PL[i], p = (l >> 4) / 15, e = (l & 15) / 15, q = d.shape === 'open' ? [[0.06, 0, 0.06, 1]] : d.shape === 'ladder' ? [SOL[PB[i + 1]] ? [0.92, 0, 0.92, 1] : SOL[PB[i - 1]] ? [0.08, 0, 0.08, 1] : SOL[PB[i + 18]] ? [0, 0.92, 1, 0.92] : [0, 0.08, 1, 0.08]] : [[0.12, 0.12, 0.88, 0.88], [0.12, 0.88, 0.88, 0.12]];
        for (const [ax, az, bx, bz] of q) for (const f of [0, 1]) o.quad([[X + ax, y, Z + az], [X + bx, y, Z + bz], [X + bx, y + 1, Z + bz], [X + ax, y + 1, Z + az]], F[1], [p, p, p, p], [e, e, e, e], [1, 1, 1, 1], f);
        continue;
      }
      const box = BOX[d.shape] || (wet && PB[i + 324] !== b ? [0, 0, 0, 1, 0.86, 1] : null);
      for (let f = 0; f < 6; f++) {
        const [n, u, v] = DIRS[f], ni = i + n[0] + n[2] * 18 + n[1] * 324, nb = PB[ni];
        if (y === 0 && f === 3) continue;
        if (!(box && !wet) && (OPQ[nb] || nb === b)) continue; if (box && wet && f !== 2 && OPQ[nb]) continue;
        const P = [], sl = [], bl = [], ao = [], ui = u[0] + u[2] * 18 + u[1] * 324, vi = v[0] + v[2] * 18 + v[1] * 324;
        for (const [su, sv] of CORNER) {
          const px = 0.5 + n[0] / 2 + u[0] * (su - 0.5) + v[0] * (sv - 0.5), py = 0.5 + n[1] / 2 + u[1] * (su - 0.5) + v[1] * (sv - 0.5), pz = 0.5 + n[2] / 2 + u[2] * (su - 0.5) + v[2] * (sv - 0.5);
          P.push(box ? [X + (px ? box[3] : box[0]), y + (py ? box[4] : box[1]), Z + (pz ? box[5] : box[2])] : [X + px, y + py, Z + pz]);
          if (box) { const l = PL[i]; sl.push((l >> 4) / 15); bl.push(Math.max(l & 15, EMI[b]) / 15); ao.push(SHADE[f]); continue; }
          const A = ni + (su ? ui : -ui), C = ni + (sv ? vi : -vi), E = A + C - ni, s1 = OPQ[PB[A]], s2 = OPQ[PB[C]], s3 = OPQ[PB[E]];
          let S1 = PL[ni] >> 4, B1 = PL[ni] & 15, c1 = 1; if (!s1) { S1 += PL[A] >> 4; B1 += PL[A] & 15; c1++; } if (!s2) { S1 += PL[C] >> 4; B1 += PL[C] & 15; c1++; } if (!s3 && !(s1 && s2)) { S1 += PL[E] >> 4; B1 += PL[E] & 15; c1++; }
          sl.push(S1 / c1 / 15); bl.push(Math.max(B1 / c1, EMI[b] * 0.8) / 15); ao.push(SHADE[f] * (1 - (s1 && s2 ? 3 : s1 + s2 + s3) * 0.13));
        }
        o.quad(P, F.six ? F.six[f] : F[f === 2 ? 0 : f === 3 ? 2 : 1], sl, bl, ao, 0);
      }
    }
    const k = ck(cx, cz), ch = G.chunks.get(k) || [null, null]; G.chunks.set(k, ch);
    out.forEach((o, j) => {
      if (ch[j]) { G.scene.remove(ch[j]); ch[j].geometry.dispose(); ch[j] = null; } if (!o.n) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.p.slice(0, o.n * 3), 3)); g.setAttribute('uvl', new THREE.BufferAttribute(o.u.slice(0, o.n * 3), 3)); g.setAttribute('lit', new THREE.BufferAttribute(o.l.slice(0, o.n * 3), 3)); g.setIndex(new THREE.BufferAttribute(o.i.slice(0, o.m), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + 8, top / 2, z0 + 8), Math.hypot(11.4, top / 2 + 1));
      ch[j] = new THREE.Mesh(g, G.mat[j]); ch[j].renderOrder = j; ch[j].matrixAutoUpdate = false; G.scene.add(ch[j]);
    });
  }
  const POOL = [null, null];
  class Buf { // 큰 배열을 돌려써서 덩어리를 그릴 때마다 새로 만들지 않아요
    constructor(k) { const o = POOL[k] ||= { p: new Float32Array(90000), u: new Float32Array(90000), l: new Float32Array(90000), i: new Uint32Array(45000) }; Object.assign(this, o); this.k = k; this.n = 0; this.m = 0; }
    quad(P, t, s, b, a, flip) {
      const n = this.n; if ((n + 4) * 3 > this.p.length || this.m + 6 > this.i.length) for (const q of ['p', 'u', 'l', 'i']) { const w = new this[q].constructor(this[q].length * 2); w.set(this[q]); this[q] = POOL[this.k][q] = w; }
      for (let k = 0; k < 4; k++) { const o = (n + k) * 3; this.p[o] = P[k][0]; this.p[o + 1] = P[k][1]; this.p[o + 2] = P[k][2]; this.u[o] = CORNER[k][0]; this.u[o + 1] = 1 - CORNER[k][1]; this.u[o + 2] = t; this.l[o] = s[k]; this.l[o + 1] = b[k]; this.l[o + 2] = a[k]; }
      const w = a[0] + a[2] < a[1] + a[3], T = w ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3]; // 그늘이 매끈하게 이어지는 쪽으로 나눠요
      for (let q = 0; q < 6; q++) this.i[this.m++] = n + T[flip ? 5 - q : q]; this.n += 4;
    }
  }
  function setAt(i, b, quiet) {
    const x = ix(i), y = iy(i), z = iz(i), old = G.sp.has(x >> 4, z >> 4) ? G.sp.get(i) : -1; if (old === b) return;
    G.sp.set(i, b); if (old < 0 || !lumC(x >> 4, z >> 4)) return;
    const k = ck(x >> 4, z >> 4); if (b && y > G.top.get(k)) G.top.set(k, y);
    if (OPQ[old] !== OPQ[b] || EMI[old] !== EMI[b]) G.relit.push([x, z]); else touch(x, z, 1);
    if (!b && old !== 4 && !quiet) puff(x + 0.5, y + 0.5, z + 0.5, old);
  }
  function touch(x, z, r) { for (let cz = (z - r) >> 4; cz <= (z + r) >> 4; cz++) for (let cx = (x - r) >> 4; cx <= (x + r) >> 4; cx++) if (G.chunks.has(ck(cx, cz))) G.dirty.add(ck(cx, cz)); }
  // 걸어가는 쪽의 덩어리를 만들고 그려요. 한 장면에 조금씩만 해서 끊기지 않게요
  const RING = []; for (let a = -12; a <= 12; a++) for (let b = -12; b <= 12; b++) RING.push([a, b, Math.hypot(a, b)]); RING.sort((p, q) => p[2] - q[2]);
  function ready(cx, cz) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!lumC(cx + a, cz + b)) return false; return true; }
  function stream(ms) {
    const t0 = performance.now(), cx = Math.floor(G.me.x) >> 4, cz = Math.floor(G.me.z) >> 4, R = G.view; let done = 0;
    if (G.dirty.size) { const near = [...G.dirty].sort((p, q) => Math.hypot(p % 256 - cx, (p >> 8) - cz) - Math.hypot(q % 256 - cx, (q >> 8) - cz)); for (const k of near) { G.dirty.delete(k); if (ready(k % 256, k >> 8)) { mesh(k % 256, k >> 8); done++; } if (performance.now() - t0 > ms) return done; } }
    for (const [a, b, d] of RING) {
      if (d > R + 1.5) break; const x = cx + a, z = cz + b; if (x < 0 || z < 0 || x > 255 || z > 255) continue;
      if (!lumC(x, z)) { lightChunk(x, z); done++; } else if (d <= R && !G.chunks.has(ck(x, z)) && ready(x, z)) { mesh(x, z); done++; }
      if (performance.now() - t0 > ms) return done;
    }
    for (const [a, b, d] of RING) { if (d > R) break; const x = cx + a, z = cz + b; if (!G.chunks.has(ck(x, z)) && lumC(x, z) && ready(x, z)) { mesh(x, z); done++; if (performance.now() - t0 > ms) return done; } }
    return done;
  }
  function trim() { // 멀어진 덩어리는 지워요
    const cx = Math.floor(G.me.x) >> 4, cz = Math.floor(G.me.z) >> 4, R = G.view + 3, far = (k, r) => Math.hypot(k % 256 - cx, (k >> 8) - cz) > r;
    for (const [k, ch] of G.chunks) if (far(k, R)) { for (const m of ch) if (m) { G.scene.remove(m); m.geometry.dispose(); } G.chunks.delete(k); G.dirty.delete(k); }
    for (const k of G.lum.keys()) if (far(k, R + 2)) { G.lum.delete(k); G.top.delete(k); } G.sp.trim((a, b) => Math.hypot(a - cx, b - cz) <= R + 2);
  }
  function wipe() { if (!G.chunks) return; for (const ch of G.chunks.values()) for (const m of ch) if (m) { G.scene.remove(m); m.geometry.dispose(); } G.chunks.clear(); G.lum.clear(); G.top.clear(); G.dirty.clear(); G.relit = []; }

  // =========================================================  생물 · 친구 모습
  function model(kind, seed) { const o = SkyMobs.build(THREE, kind, seed, G.uni); G.scene.add(o.g); return { ...o, seed: seed % 7, mats: [o.m], x: 0, y: 0, z: 0, r: 0, tx: 0, ty: 0, tz: 0, tr: 0, ph: Math.random() * 9, hurt: 0, act: 0, first: true }; }
  function label(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '700 30px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = Math.min(240, g.measureText(text).width + 32); g.fillStyle = 'rgba(48,34,92,.72)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 48, 24); g.fill(); g.fillStyle = '#fff'; g.fillText(text, 128, 33);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, transparent: true })); s.scale.set(1.8, 0.45, 1); s.position.y = 2.35; return s;
  }
  function drop(o) { G.scene.remove(o.g); o.mats.forEach((m) => m.dispose()); o.g.traverse((q) => { if (q.isSprite) { q.material.map.dispose(); q.material.dispose(); } }); }
  function moveEnt(o, dt, t) {
    const k = 1 - Math.exp(-dt * 9), ox = o.x, oz = o.z; if (Math.hypot(o.tx - o.x, o.tz - o.z) > 24) o.first = true;
    o.x = lerp(o.x, o.tx, k); o.y = lerp(o.y, o.ty, k); o.z = lerp(o.z, o.tz, k); o.r += Math.atan2(Math.sin(o.tr - o.r), Math.cos(o.tr - o.r)) * k;
    if (o.first) { o.x = o.tx; o.y = o.ty; o.z = o.tz; o.r = o.tr; o.first = false; }
    const v = Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 0.001), far = Math.hypot(o.x - G.me.x, o.z - G.me.z); o.v = lerp(o.v || 0, v, 0.2); o.ph += Math.min(o.v, 7) * dt * 3.4; o.act = Math.max(0, o.act - dt * 3);
    o.g.position.set(o.x, o.y, o.z); o.g.rotation.y = o.r; if (far < 50 || o.k === 'dragon' || o.k === 'hydra') SkyMobs.pose(o, t, o.v, o.ph, o.act);
    o.hurt = Math.max(0, o.hurt - dt * 3); const code = o.sit, fuse = o.k === 'puff' && code === 1; o.fuse = clamp((o.fuse || 0) + (fuse ? dt : -dt * 2), 0, 1.3);
    const base = o.k === 'hydra' ? 1.6 : o.k === 'dragon' ? 1.35 : code === 3 ? (o.k === 'slime' ? 0.55 : 0.52) : 1, sw = 1 + o.fuse * 0.32 + (o.fuse ? Math.sin(t * 26) * 0.03 : 0); o.g.scale.set(base * sw, base * sw * (code === 1 && !fuse && o.k !== 'hydra' && o.k !== 'puff' ? 0.8 : 1), base * sw); o.heads = o.k === 'hydra' ? code : null;
    if (code === 4 && Math.random() < dt * 3) heart(o.x, o.y + 1.4, o.z);
    const l = lAt(Math.floor(o.x), Math.floor(o.y + 0.6), Math.floor(o.z)), li = Math.max((l >> 4) / 15 * G.sunV, (l & 15) / 15, G.dim ? 0.45 : 0.2);
    o.m.uniforms.l.value = Math.min(1, li); o.m.uniforms.hurt.value = o.hurt; o.m.uniforms.flash.value = o.fuse ? Math.max(0, Math.sin(t * (10 + o.fuse * 14))) * o.fuse : 0;
  }
  function heart(x, y, z) { const P = G.dust, j = P.n++ % P.max; P.pos.set([x + Math.random() - 0.5, y, z + Math.random() - 0.5], j * 3); P.col.set([1, 0.45, 0.6], j * 3); P.v[j] = [0, 5, 0, 0.8]; P.g.attributes.color.needsUpdate = true; }
  function spark(x, y, z) { const P = G.dust, j = P.n++ % P.max; P.pos.set([x, y, z], j * 3); P.col.set([1, 0.93, 0.6], j * 3); P.v[j] = [0, 0.5, 0, 0.25]; P.g.attributes.color.needsUpdate = true; }
  function puff(x, y, z, b) {
    if (!G.dust || !FACE[b]) return;
    const c = tiles[FACE[b][1]].getContext('2d').getImageData(20, 20, 1, 1).data, P = G.dust, n = CFG.low ? 6 : 12;
    for (let k = 0; k < n; k++) { const j = P.n++ % P.max; P.pos.set([x + Math.random() * 0.8 - 0.4, y + Math.random() * 0.8 - 0.4, z + Math.random() * 0.8 - 0.4], j * 3); P.col.set([c[0] / 255, c[1] / 255, c[2] / 255], j * 3); P.v[j] = [(Math.random() - 0.5) * 3, Math.random() * 3 + 1, (Math.random() - 0.5) * 3, 0.7]; }
    P.g.attributes.color.needsUpdate = true;
  }

  // =========================================================  야생 화면: 먼 산 · 비 · 지도 · 보스
  const BIG = { whale: [2.6, 1.2, 7.5], dragon: [3, 2, 8], hydra: [3.2, 3.4, 9], lant: [1.3, 2, 5], golem: [0.8, 1.3, 4], blink: [0.6, 1.5, 4], guard: [0.75, 1.2, 4], ward: [1, 1.7, 4.5], squid: [0.6, 0.8, 4], fin: [0.7, 0.5, 4], dokk: [0.65, 0.9, 4], deer: [0.8, 1, 4], crys: [0.9, 0.7, 5] };
  function wildScene() {
    const U = G.uni; G.hole = { value: 0 };
    G.far = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { sun: U.sun, amb: U.amb, fogC: U.fogC, fog: U.fog, hole: G.hole, me: { value: new THREE.Vector2() } },
      vertexShader: 'attribute vec3 tint; varying vec3 c; varying float f; varying vec2 w; void main(){ c=tint; w=position.xz; vec4 p=modelViewMatrix*vec4(position,1.0); f=length(p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform vec3 sun; uniform vec3 amb; uniform vec3 fogC; uniform vec2 fog; uniform float hole; uniform vec2 me; varying vec3 c; varying float f; varying vec2 w; void main(){ if(distance(w,me)<hole) discard; gl_FragColor=vec4(mix(c*max(sun,amb),fogC,smoothstep(fog.x,fog.y,f)),1.0); }' }));
    G.far.frustumCulled = false; G.far.visible = false; G.scene.add(G.far);
    const n = CFG.low ? 160 : 420, p = new Float32Array(n * 6), g = new THREE.BufferGeometry(); G.rain = { n, at: Array.from({ length: n }, () => [Math.random() * 30 - 15, Math.random() * 18, Math.random() * 30 - 15]), p }; g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    G.rain.m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.55 })); G.rain.m.frustumCulled = false; G.rain.m.visible = false; G.scene.add(G.rain.m); G.wet = 0;
    G.shotGeo = new THREE.BoxGeometry(1, 1, 1);
  }
  // 먼 산: 높이만 대충 계산한 큰 그물. 걸어가면 조금씩 다시 만들어요
  function farStep(ms) {
    if (!G.wild || G.dim) return; const st = CFG.low ? 14 : 8, N = CFG.low ? 40 : 108, sx = Math.round(G.me.x / 48) * 48, sz = Math.round(G.me.z / 48) * 48;
    if (!G.farJob && (!G.farAt || G.farAt[0] !== sx || G.farAt[1] !== sz)) { G.farAt = [sx, sz]; G.farJob = { k: 0, sx, sz, H: new Float32Array((N + 1) * (N + 1)), C: new Uint8Array((N + 1) * (N + 1)) }; }
    const J = G.farJob; if (!J) return; const t0 = performance.now(), T = (N + 1) * (N + 1);
    while (J.k < T) { const x = J.sx + (J.k % (N + 1) - N / 2) * st, z = J.sz + (Math.floor(J.k / (N + 1)) - N / 2) * st, q = WILD.col(G.seed, x, z); J.H[J.k] = Math.max(q[0], WILD.SEA - 0.2); J.C[J.k] = q[1]; J.k++; if ((J.k & 63) === 0 && performance.now() - t0 > ms) return; }
    const pos = [], tint = [], idx2 = []; for (let c = 0; c < N; c++) for (let a = 0; a < N; a++) { // 칸마다 한 색이라 네모네모해 보여요
      const k = a + c * (N + 1), q = [k, k + 1, k + N + 2, k + N + 1], hs = q.map((i) => J.H[i]), m = pos.length / 3, sl = 1 + clamp((hs[0] + hs[3] - hs[1] - hs[2]) * 0.03 + (hs[0] + hs[1] - hs[2] - hs[3]) * 0.015, -0.28, 0.12), r = J.C[k] === 6 ? [138, 198, 238] : WILD.MAPC[J.C[k]], y = hs[0], snow = J.C[k] === 5 && y > 58;
      q.forEach((i, e) => { const x = a + (e === 1 || e === 2), z = c + (e > 1); pos.push(J.sx + (x - N / 2) * st, J.H[i] - 0.6, J.sz + (z - N / 2) * st); tint.push(...(snow ? [240, 246, 255] : r).map((v) => Math.min(1, v / 255 * sl * (J.C[k] === 1 ? 0.95 : 1)))); });
      idx2.push(m, m + 2, m + 1, m, m + 3, m + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3)); g.setIndex(idx2); G.far.geometry.dispose(); G.far.geometry = g; G.far.visible = true; G.farJob = null;
  }
  function boom(d) {
    const [x, y, z] = d.p, col = [0xffa04d, 0x8dfff0, 0xb9a5ff, 0xff8fe8, 0xffe07a][d.k] || 0xffffff, dist = Math.hypot(x - G.me.x, y - G.me.y, z - G.me.z);
    const m = new THREE.Mesh(d.k === 2 ? new THREE.RingGeometry(0.86, 1, 40) : new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.position.set(x, y + 0.15, z); if (d.k === 2) m.rotation.x = -Math.PI / 2; G.scene.add(m); G.booms.push({ m, t: 0, r: d.r, o: dist < d.r + 1.5 && d.k !== 2 ? 0.16 : 0.7 });
    const P = G.dust, c = new THREE.Color(col); for (let k = 0; k < (CFG.low ? 20 : d.k === 4 ? 140 : 46); k++) { const j = P.n++ % P.max, a = Math.random() * 6.28, e = Math.random() * 3 - 1.2, s = d.r * (1 + Math.random() * 1.6); P.pos.set([x + Math.sin(a) * 1.6, y + 0.4 + e * 0.5, z + Math.cos(a) * 1.6], j * 3); const q = Math.random(); P.col.set([lerp(c.r, 1, q * 0.6), lerp(c.g, 1, q * 0.6), lerp(c.b, 1, q * 0.6)], j * 3); P.v[j] = [Math.sin(a) * s, e * s * 0.6 + 2, Math.cos(a) * s, 0.9 + Math.random() * (d.k === 4 ? 1.6 : 0.4), d.k === 4 ? 3 : 9]; }
    P.g.attributes.color.needsUpdate = true; if (dist < d.r + 16) G.shake = Math.max(G.shake || 0, clamp(1 - (dist - d.r) / 18, 0, 1) * (d.k === 4 ? 1.3 : 0.8)); sfx('boom');
  }
  const SHOT = { 0: [0xeee7d6, 0.14, 0.7], 1: [0x8dfff0, 0.5, 0.5], 4: [0xff8fd0, 0.28, 0.28], 5: [0xff9a3c, 0.32, 0.32] };
  function shots(l) {
    const seen = new Set(); for (const [id, x, y, z, k] of l || []) { seen.add(id); let o = G.shots.get(id); if (!o) { const [c, w, len] = SHOT[k] || SHOT[1], g = new THREE.Mesh(G.shotGeo, new THREE.MeshBasicMaterial({ color: c })); g.scale.set(w, w, len); G.scene.add(g); o = { g, k, x, y, z, at: performance.now(), vx: 0, vy: 0, vz: 0 }; G.shots.set(id, o); } else { const dt = Math.max(0.05, (performance.now() - o.at) / 1000); o.vx = (x - o.tx) / dt; o.vy = (y - o.ty) / dt; o.vz = (z - o.tz) / dt; o.at = performance.now(); } o.tx = x; o.ty = y; o.tz = z; }
    for (const [id, o] of G.shots) if (!seen.has(id)) { G.scene.remove(o.g); o.g.material.dispose(); G.shots.delete(id); }
  }
  const lev = () => WILD.level(G.xp || 0);
  function addXp(n) { if (!G.wild || free()) return; const a = lev()[0]; G.xp = (G.xp || 0) + n; const b = lev()[0]; if (b > a) { say(`✨ 레벨 ${b}! 별무늬 새기기에 쓸 수 있어요`); sfx('good'); } }
  const raining = () => (G.wild && !G.dim ? (G.flags.rain ?? WILD.rainAt(G.seed, G.time)) : 0);
  function nearSite() { let out = null; if (!G.wild || G.dim) return out; for (const o of WILD.sites(G.seed, G.me.x, G.me.z, G.me.x, G.me.z)) if (!['den', 'isle', 'ruin'].includes(o.kind) && (o.kind !== 'city' || G.me.y < 20) && Math.hypot(o.x - G.me.x, o.z - G.me.z) < 26) out = o; return out; }
  const seenKey = () => 'sky-seen-' + G.id;
  function discover(o) {
    if (!G.seen) { try { G.seen = JSON.parse(localStorage.getItem(seenKey()) || '[]'); } catch { G.seen = []; } } if (!o || G.seen.some((q) => q[0] === o.x && q[1] === o.z)) return;
    G.seen.push([o.x, o.z, o.kind]); G.seen = G.seen.slice(-200); try { localStorage.setItem(seenKey(), JSON.stringify(G.seen)); } catch { /* */ } say({ town: '🏘️ 마을을 찾았어요! 마을 사람과 이야기하면 물건을 바꿀 수 있어요', tower: '🗼 옛 망루를 찾았어요', pyramid: '🔺 노을 피라미드를 찾았어요', reef: '🔱 바닷속 신전이에요! 숨을 잘 보면서 들어가요', city: '🏛️ 고대 도시예요… 울림지기는 소리로 찾아요. C를 누르고 살금살금 걸어요', temple: '🌀 별문 신전이에요! 땅속 깊은 곳에 별문이 있어요' }[o.kind], 5000); addXp(15);
  }
  function wildFrame(dt, t, now) {
    const m = G.me; if (G.arrows) G.arrows = G.arrows.filter((a) => { const s = dt * 70; a.left -= s; for (let q = 0; q < 3; q++) a.p[q] += a.d[q] * s; a.g.position.set(...a.p); a.g.lookAt(a.p[0] + a.d[0], a.p[1] + a.d[1], a.p[2] + a.d[2]); if (a.left > 0) return true; G.scene.remove(a.g); a.g.material.dispose(); return false; }); farStep(CFG.low ? 1.5 : 2.5);
    if (G.far.visible) { G.far.material.uniforms.me.value.set(m.x, m.z); if (now - (G.holeT || 0) > 300) { G.holeT = now; let h2 = (G.view - 0.6) * CS; const cx = Math.floor(m.x) >> 4, cz = Math.floor(m.z) >> 4; for (const [a, b, d] of RING) { if (d > G.view) break; if (!G.chunks.has(ck(cx + a, cz + b))) { h2 = Math.max(0, (d - 1.5) * CS); break; } } G.hole.value = h2; } }
    // 날아가는 것
    for (const o of G.shots.values()) { const e = Math.min(0.25, (now - o.at) / 1000), k = 1 - Math.exp(-dt * 16), px = o.x, py = o.y, pz = o.z; o.x = lerp(o.x, o.tx + o.vx * e, k); o.y = lerp(o.y, o.ty + o.vy * e, k); o.z = lerp(o.z, o.tz + o.vz * e, k); o.g.position.set(o.x, o.y, o.z); if (o.k) { o.g.rotation.set(t * 5, t * 7, 0); if (Math.random() < 0.5) spark(o.x, o.y, o.z); } else if (Math.hypot(o.x - px, o.y - py, o.z - pz) > 1e-3) o.g.lookAt(o.x * 2 - px, o.y * 2 - py, o.z * 2 - pz); }
    G.booms = G.booms.filter((b) => { b.t += dt * 2.2; const e = 1 - (1 - Math.min(1, b.t)) ** 3; b.m.scale.setScalar(0.2 + b.r * e); b.m.material.opacity = b.o * (1 - b.t); if (b.t < 1) return true; G.scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); return false; });
    // 비와 눈
    const R = G.rain, want = raining(); G.wet = lerp(G.wet, want, Math.min(1, dt * 0.6)); const [hy, bio] = G.wild && !G.dim ? WILD.col(G.seed, Math.floor(m.x), Math.floor(m.z)) : [0, 0], on2 = G.wet > 0.05 && bio !== 3 && m.y > hy - 6; R.m.visible = on2;
    if (on2) { const snow = bio === 4 || hy > 56, v = snow ? 3 : 24, len = snow ? 0.08 : 0.7; R.m.material.color.setHex(snow ? 0xffffff : 0xbfd8ff); R.at.forEach((q, i) => { q[1] -= v * dt; if (q[1] < 0) { q[1] += 18; q[0] = Math.random() * 30 - 15; q[2] = Math.random() * 30 - 15; } const o = i * 6, x = m.x + q[0] + (snow ? Math.sin(t + i) * 0.4 : 0), z = m.z + q[2], y = m.y - 6 + q[1], show = i < R.n * G.wet && lAt(Math.floor(x), Math.floor(y), Math.floor(z)) >= 240; R.p[o] = x; R.p[o + 1] = show ? y : -999; R.p[o + 2] = z; R.p[o + 3] = x; R.p[o + 4] = show ? y + len : -999; R.p[o + 5] = z; }); R.m.geometry.attributes.position.needsUpdate = true; }
    const fx = Math.floor(m.x), fy = Math.floor(m.y + 0.2), fz = Math.floor(m.z), foot = at(fx, fy, fz), eye = at(fx, Math.floor(m.y + EYE), fz);
    if (foot === 93 && now - (G.gateT || 0) > 3000) { G.gateT = now; saveMe(); tx({ a: 'gate' }); sfx('gate'); }
    G.H.water.hidden = eye !== 4 && eye !== 81; G.H.water.classList.toggle('hot', eye === 81);
    if (!free()) { // 물속 숨, 녹은빛, 가시기둥, 불
      if (eye === 4) { G.air -= dt; if (G.air <= 0 && now - (G.drT || 0) > 1000) { G.drT = now; hurt(2); say('🫧 숨이 막혀요! 위로 올라가요', 1200); } } else G.air = Math.min(20, G.air + dt * 6);
      if ((foot === 81 || at(fx, Math.floor(m.y + 0.9), fz) === 81) && now - (G.lvT || 0) > 600) { G.lvT = now; hurt(4); G.burn = now + 3000; } if (foot === 4 || (on2 && G.wet > 0.4)) G.burn = 0;
      if ((G.burn || 0) > now && now - (G.brT || 0) > 1000) { G.brT = now; hurt(1); } if ((G.burn || 0) > now && Math.random() < 0.4) spark(m.x + Math.random() - 0.5, m.y + Math.random() * 1.2, m.z + Math.random() - 0.5);
      if (now - (G.caT || 0) > 900) for (const [a, c] of [[0.42, 0], [-0.42, 0], [0, 0.42], [0, -0.42], [0, 0]]) if (at(Math.floor(m.x + a), Math.floor(m.y + (a || c ? 0.5 : -0.1)), Math.floor(m.z + c)) === 82) { G.caT = now; hurt(1); say('🌵 따가워요!', 1000); break; }
    }
    G.H.air.hidden = free() || G.air > 19.5; if (!G.H.air.hidden) G.H.airU.style.width = Math.max(0, G.air * 5) + '%';
    if (G.wild && now - (G.siteT || 0) > 1200) { G.siteT = now; const o = nearSite(); G.near = o && o.kind; discover(o); quest(); mini(); const [l, p] = lev(); G.H.xpT.textContent = l; G.H.xpU.style.width = p * 100 + '%'; }
    tileStep();
  }
  // ----- 지도 -----
  const TILES = new Map();
  function mapTile(a, b) { // 64칸을 32점으로 그린 조각. 화면이 멈추지 않게 한 번에 하나씩
    const k = G.seed + ':' + a + ':' + b, c = TILES.get(k); if (c) return c; if (!(G.mapQ ||= []).some((q) => q[2] === k)) G.mapQ.push([a, b, k]); return null;
  }
  function tileStep() {
    const t0 = performance.now(); do { tileOne(); } while (G.mapQ && G.mapQ.length && performance.now() - t0 < (G.ui === 'map' ? 14 : 2));
  }
  function tileOne() {
    const q = G.mapQ && G.mapQ.pop(); if (!q) { if (G.mapDirty) { G.mapDirty = 0; mini(); if (G.ui === 'map') drawMap(); } return; }
    if (TILES.size > 900) TILES.clear(); const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), im = g.createImageData(32, 32);
    for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) { const p = WILD.col(G.seed, q[0] * 64 + x * 2, q[1] * 64 + z * 2), y = p[0], b = p[1], r = WILD.MAPC[b], s = b === 6 ? 0.72 + clamp((y - 12) / 18, 0, 1) * 0.3 : y > 58 ? 1.35 : 0.84 + (y - 30) * 0.008 + (y & 1) * 0.03, o = (x + z * 32) * 4; for (let e = 0; e < 3; e++) im.data[o + e] = r[e] * s; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0); TILES.set(q[2], c); G.mapDirty = 1; if (G.ui === 'map' && G.mapQ.length % 40 === 0) drawMap();
  }
  function paintMap(cv, cx, cz, per, all) { // per = 점 하나가 몇 칸인지
    const g = cv.getContext('2d'), w = cv.width, hh = cv.height; g.fillStyle = '#2f3b57'; g.fillRect(0, 0, w, hh); g.imageSmoothingEnabled = false; const x0 = cx - w / 2 * per, z0 = cz - hh / 2 * per;
    for (let b = Math.floor(z0 / 64); b * 64 < z0 + hh * per; b++) for (let a = Math.floor(x0 / 64); a * 64 < x0 + w * per; a++) { if (a < 0 || b < 0 || a > 63 || b > 63) continue; const c = mapTile(a, b); if (c) g.drawImage(c, Math.floor((a * 64 - x0) / per), Math.floor((b * 64 - z0) / per), Math.ceil(64 / per), Math.ceil(64 / per)); }
    const put = (x, z, e, s) => { const X = (x - x0) / per, Y = (z - z0) / per; if (X < -8 || Y < -8 || X > w + 8 || Y > hh + 8) return; g.font = `${s}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, X, Y); }, z = all ? 22 : 15;
    const mark = { town: '🏘️', tower: '🗼', pyramid: '🔺', isle: '☁️', reef: '🔱', city: '🏛️' }; for (const o of WILD.sites(G.seed, Math.floor(x0), Math.floor(z0), Math.ceil(x0 + w * per), Math.ceil(z0 + hh * per))) if (mark[o.kind] && o.kind !== 'city' && (all || o.kind === 'town')) put(o.x, o.z, mark[o.kind], z); for (const [x, y, k] of G.seen || []) if (k === 'temple' || k === 'city') put(x, y, k === 'city' ? '🏛️' : '🌀', z);
    if (G.home) put(G.home[0], G.home[2], '🛏️', z); if (G.pin) put(G.pin[0], G.pin[1], '📍', z); for (const o of G.ps.values()) { const X = (o.x - x0) / per, Y = (o.z - z0) / per; g.fillStyle = '#fff'; g.beginPath(); g.arc(X, Y, 6, 0, 7); g.fill(); g.fillStyle = '#ff6f91'; g.beginPath(); g.arc(X, Y, 4, 0, 7); g.fill(); if (all) { g.font = '700 14px system-ui,sans-serif'; g.fillStyle = '#30225c'; g.fillText(o.nick, X, Y - 15); } }
    const X = (G.me.x - x0) / per, Y = (G.me.z - z0) / per, s = all ? 11 : 8; g.save(); g.translate(X, Y); g.rotate(-G.me.r); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.7, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.7, s * 0.8); g.closePath(); g.fillStyle = '#6a48cf'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fill(); g.restore();
  }
  function mini() { if (!G.H.mini) return; const on2 = G.wild && !G.dim; G.H.miniB.hidden = !on2; if (on2) paintMap(G.H.mini, G.me.x, G.me.z, 1.5, false); }
  function drawMap() { const cv = G.H.ui.querySelector('canvas'); if (cv) paintMap(cv, G.mapC[0], G.mapC[1], G.mapZ, true); }
  function mapWin(win) {
    G.mapC ||= [G.me.x, G.me.z]; G.mapZ ||= 1.5; const cv = h('canvas', { width: 760, height: 460, class: 'sky-map' }), zoom = (k) => { G.mapZ = clamp(G.mapZ * k, 0.75, 4); drawMap(); }; let d = null;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); d = [e.clientX, e.clientY, ...G.mapC, 0]; }); cv.addEventListener('pointermove', (e) => { if (!d) return; const s = cv.width / cv.getBoundingClientRect().width * G.mapZ, a = e.clientX - d[0], b = e.clientY - d[1]; if (Math.hypot(a, b) > 6) d[4] = 1; if (d[4]) { G.mapC = [clamp(d[2] - a * s, 0, W), clamp(d[3] - b * s, 0, W)]; drawMap(); } });
    cv.addEventListener('pointerup', (e) => { if (d && !d[4]) { const b = cv.getBoundingClientRect(), s = cv.width / b.width * G.mapZ; G.pin = [G.mapC[0] + (e.clientX - b.left - b.width / 2) * s, G.mapC[1] + (e.clientY - b.top - b.height / 2) * s]; drawMap(); } d = null; }); cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8); }, { passive: false });
    win('지도', cv, h('div', { class: 'sky-mbtn' }, h('button', { type: 'button', onclick: () => zoom(0.75) }, '＋ 크게'), h('button', { type: 'button', onclick: () => zoom(1.35) }, '－ 넓게'), h('button', { type: 'button', onclick: () => { G.mapC = [G.me.x, G.me.z]; drawMap(); } }, '내 자리로'), G.pin && h('button', { type: 'button', onclick: () => { G.pin = null; drawUi(); } }, '📍 지우기')), h('p', { class: 'sky-dim' }, `지금 자리: ${Math.floor(G.me.x)}, ${Math.floor(G.me.y)}, ${Math.floor(G.me.z)} · 끌어서 옮기고, 콕 누르면 📍를 꽂아요. 🏘️ 마을 🗼 망루 🔺 피라미드 🔱 바닷속 신전 ☁️ 하늘 위 섬 🛏️ 내 이불`)); drawMap();
  }
  // ----- 마을 사람과 바꾸기 -----
  function tradeWin(win) {
    const [name, L] = WILD.JOBS[G.npc]; win(`${['👨‍🌾', '🔨', '📚', '🏹'][G.npc]} ${name}`, h('p', { class: 'sky-dim' }, ['잘 왔어요! 밭에서 난 걸 바꿔 줄게요.', '튼튼한 도구가 필요하죠?', '신기한 걸 모으고 있어요. 별문 이야기를 아나요?', '밤에는 조심해요. 뼛조각을 가져오면 화살을 줄게요.'][G.npc]),
      h('div', { class: 'sky-rec' }, L.map(([a, n, b, k]) => { const ok = free() || count(a) >= n; return h('button', { type: 'button', class: ok ? 'ok' : '', disabled: !ok, onclick: () => { if (!G.inv.some((s) => !s) && !G.inv.some((s) => s && s[0] === b && s[1] + k <= I[b].max)) return say('🎒 가방에 빈칸이 필요해요'); if (!free()) take(a, n); gain([b, k]); addXp(3); sfx('good'); saveMe(); drawUi(); } }, h('img', { src: icon(a), alt: '' }), h('span', null, h('b', null, `${I[a].name} ${n}개`), h('i', null, `가진 것 ${count(a)}개`)), h('b', null, '→'), h('img', { src: icon(b), alt: '' }), h('span', null, h('b', null, `${I[b].name} ${k}개`))); })));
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
    G.scene = new THREE.Scene(); G.cam = new THREE.PerspectiveCamera(72, 1, 0.08, 900); G.cam.rotation.order = 'YXZ'; G.scene.add(G.cam);
    const buf = new Uint8Array(TS * TS * 4 * tiles.length); tiles.forEach((c, k) => {
      const d = c.getContext('2d').getImageData(0, 0, TS, TS).data; let n = 0; const a = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { n++; a[0] += d[i]; a[1] += d[i + 1]; a[2] += d[i + 2]; }
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 60 && n) { d[i] = a[0] / n; d[i + 1] = a[1] / n; d[i + 2] = a[2] / n; } // 빈 곳도 비슷한 색이라 테두리가 안 생겨요
      buf.set(d, k * TS * TS * 4);
    });
    const tex = G.tex = new THREE.DataArrayTexture(buf, TS, TS, tiles.length); tex.format = THREE.RGBAFormat; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
    const V3 = () => ({ value: new THREE.Vector3(1, 1, 1) });
    G.uni = { map: { value: tex }, sun: V3(), amb: V3(), fogC: V3(), fog: { value: new THREE.Vector2(50, 100) }, t: { value: 0 } };
    const mk = (alpha, o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...G.uni, alpha: { value: alpha } }, vertexShader: VERT, fragmentShader: FRAG(), ...o });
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
    const max = 420, pos = new Float32Array(max * 3).fill(-999), col = new Float32Array(max * 3), dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.13, vertexColors: true })); pts.frustumCulled = false; G.scene.add(pts); G.dust = { g: dg, pos, col, v: [], n: 0, max };
    G.hand = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.21), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, depthTest: false, side: THREE.DoubleSide })); G.hand.renderOrder = 9; G.cam.add(G.hand); G.icons = {};
    G.chunks = new Map(); G.lum = new Map(); G.top = new Map(); G.dirty = new Set(); G.relit = []; G.mobs = new Map(); G.ps = new Map(); G.shots = new Map(); G.booms = []; wildScene();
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
    const f = { init, tick, set: () => setAt(d.i, d.b), sets: () => { for (let k = 0; k < d.l.length; k += 2) setAt(d.l[k], d.l[k + 1], 1); }, note: () => tone(d), tp: () => { const m = G.me; [m.x, m.y, m.z] = d.p; m.vx = m.vy = m.vz = 0; m.peak = m.y; }, heal: () => { G.hp = G.en = 20; }, fx: () => { G.fx = G.fx || {}; G.fx[d.k] = performance.now() + d.s * 1000; }, cmd: () => { G.cmd = d; openUi('cmd'); }, cmdr: () => { G.cmdOut = d.t; if (G.ui === 'con' || G.ui === 'free') drawUi(); else say(d.t); }, give: () => { d.items.forEach(gain); }, join: () => { addP(d.p); say(`👋 ${d.p.nick} 등장!`); }, left: () => { const o = G.ps.get(d.id); if (o) { drop(o); G.ps.delete(d.id); } },
      hurt: () => hurt(d.n, d.from), mhit: () => { const o = G.mobs.get(d.id); if (o) o.hurt = 1; sfx('hit'); }, say: () => say(d.t), chest: () => { G.chest = d; if (G.ui !== 'chest') openUi('chest'); else drawUi(); },
      flags: () => { G.flags = d.f; if (d.party) say(`🌟 ${d.party}이(가) 별등대를 켰어요! 밤하늘에 빛이 흘러요`, 6000); if (d.won) say('🎼 밤고래가 별이 되었어요! 하늘섬의 전설 완성!', 9000); if (d.slain) { say('🐉 어둠용을 물리쳤어요! 야생의 영웅이 됐어요!', 9000); say('🌀 가운데 별문으로 뛰어들면 야생으로 돌아가요', 9000); sfx('good'); } if (d.hydra) { say('🐍 히드라를 물리쳤어요! 가방에 히드라의 심장이 있어요', 8000); sfx('good'); } quest(); },
      boom: () => boom(d), roar: () => { sfx('roar'); G.shake = 0.6; }, xp: () => addXp(d.n), burn: () => { G.burn = performance.now() + 3000; }, fuse: () => { sfx('hiss'); say('🧨 치이익… 뒤로 물러나요!', 1500); }, hiss: () => sfx('hiss'), baby: () => { for (let q = 0; q < 6; q++) heart(d.p[0], d.p[1] + 0.6, d.p[2]); }, blink: () => { for (const c of [d.p, d.q]) for (let q = 0; q < 8; q++) spark(c[0] + Math.random() - 0.5, c[1] + Math.random() * 2.4, c[2] + Math.random() - 0.5); sfx('gate'); },
      ride: () => { G.ride = d.id; G.H.off.hidden = false; say('🦌 바람사슴을 탔어요! C 키나 내리기 버튼으로 내려요'); }, tamed: () => { const o = G.mobs.get(d.id); if (o) for (let q = 0; q < 10; q++) spark(o.x + Math.random() - 0.5, o.y + 0.6 + Math.random() * 0.6, o.z + Math.random() - 0.5); sfx('good'); },
      wake: () => { G.time = d.t; G.sleep = false; G.hp = 20; say('☀️ 푹 잤어요! 아침이에요'); }, kick: () => menu(d.t) }[d.a];
    if (!f || (!G.ready && !['init', 'kick'].includes(d.a))) return;
    f(d);
  }
  function init(d) {
    const first = !G.me; clearTimeout(G.wait); if (!first && G.H) G.H.boss.hidden = true;
    G.mobs.forEach(drop); G.mobs.clear(); G.ps.forEach(drop); G.ps.clear(); G.chest = null;
    G.dim = d.dim; G.mode = d.mode; G.own = d.own; G.flags = d.f; G.time = d.t; G.day = d.day; G.name = d.name; G.code = d.code; G.wspawn = d.spawn;
    wipe(); G.kind = d.kind; G.wild = d.kind === 'wild'; G.seed = d.seed; G.sp = WILD.space(d.kind, d.seed, d.dim); for (let i = 0; i < d.e.length; i += 2) G.sp.remember(d.e[i], d.e[i + 1]);
    G.view = CFG.low ? 4.6 : G.wild && !G.dim ? 8.5 : 7.4; G.shots.forEach((o) => G.scene.remove(o.g)); G.shots.clear(); G.boss = null; G.farAt = null; G.farJob = null; G.far.visible = false; G.gateT = 0;
    const p = d.d.p || d.spawn;
    if (first || !G.inv) { G.inv = d.d.inv; G.hp = d.d.hp || 20; G.en = d.d.en; G.home = d.d.spawn; G.q = d.d.q; G.xp = d.d.xp || 0; G.air = 20; G.me = { r: d.d.r[0], rp: d.d.r[1] }; }
    Object.assign(G.me, { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, fly: G.mode === 'creative' && G.me.fly, ground: false, peak: p[1] });
    for (let k = 0; k < 40 && blocked(G.me.x, G.me.y, G.me.z); k++) G.me.y++; // 블록 속에 끼지 않게
    G.me.peak = G.me.y; G.dig = null;
    d.ps.forEach(addP); mobs(d.ms);
    { const v = G.view; G.view = 1.5; for (let k = 0; k < 40 && stream(400); k++); G.view = v; } // 가까운 곳은 바로 그려요
    G.ready = true; G.ride = 0; if (G.H) G.H.off.hidden = true;
    if (first) { G.load.remove(); hud(); input(); audio(); G.last = performance.now(); const g = G; const loop = () => { if (G !== g) return; g.raf = requestAnimationFrame(loop); const pt = performance.now(); if (g.paceT) g.pace((pt - g.paceT) / 1000); g.paceT = pt; frame(); }; g.raf = requestAnimationFrame(loop); g.saver = setInterval(saveMe, 5000); }
    G.H.dim.textContent = [G.wild ? '🌍 야생' : '🏝️ 하늘섬', G.wild ? '🔥 불꽃골' : '🔔 울림골', G.wild ? '🌀 별끝' : '🌌 별바다'][G.dim]; closeUi();
    if (!first) say([G.wild ? '🌍 야생으로 돌아왔어요' : '🏝️ 하늘섬으로 돌아왔어요', G.wild ? '🔥 불꽃골 — 녹은빛 바다를 조심해요! 종을 누르면 돌아가요' : '🔔 울림골 — 몸이 가벼워요! 종을 다시 누르면 돌아가요', G.wild ? '🌀 별끝 — 기둥 위의 수정을 깨고 어둠용을 물리쳐요!' : '🌌 별바다 — 별등 3개를 켜면 밤고래가 내려와요'][G.dim], 5000);
    G.seen = null; discover(null); mini(); bar(); quest();
  }
  function addP(p) { if (p.id === S.me.id || G.ps.has(p.id)) return; const o = model('me', p.id); o.g.add(label(p.nick)); Object.assign(o, { tx: p.p[0], ty: p.p[1], tz: p.p[2], tr: p.r[0] + Math.PI, nick: p.nick }); G.ps.set(p.id, o); }
  function mobs(ms) {
    const seen = new Set();
    for (const [id, k, x, y, z, r, hp, pet, sit] of ms) { seen.add(id); let o = G.mobs.get(id); if (!o) { o = model(k, k === 'npc' ? sit - 10 : id); o.k = k; G.mobs.set(id, o); } if (pet && !o.pet) { const q = label(pet === S.me.id ? '💛' : '🤍'); q.position.y = { deer: 3 }[k] || 1.4; o.g.add(q); } o.pet = pet; o.sit = sit; o.g.visible = id !== G.ride; o.tx = x; o.ty = y; o.tz = z; o.tr = r; }
    for (const [id, o] of G.mobs) if (!seen.has(id)) { puff(o.x, o.y + 0.5, o.z, 20); drop(o); G.mobs.delete(id); }
  }
  function tick(d) { G.time = d.t; mobs(d.ms); shots(d.sh); const B2 = G.H && G.H.boss; if (B2) { B2.hidden = !d.bs; if (d.bs) { G.H.bossT.textContent = d.bs[2] === 'hydra' ? '🐍 히드라' : '🐉 어둠용'; G.H.bossU.style.width = d.bs[0] / d.bs[1] * 100 + '%'; } } for (const [id, x, y, z, r, , held] of d.ps) { const o = G.ps.get(id); if (o) { o.tx = x; o.ty = y; o.tz = z; o.tr = r + Math.PI; if (o.held !== held) { o.held = held; if (o.hs) { o.g.remove(o.hs); o.hs = null; } if (held) { o.hs = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(held) })); o.hs.scale.setScalar(0.5); o.hs.position.set(-0.4, 0.85, 0.4); o.g.add(o.hs); } } } } }
  function iconTex(id) { if (!G.icons[id]) { icon(id); G.icons[id] = new THREE.CanvasTexture(ICONC.get(id)); } return G.icons[id]; }
  function saveMe() { if (!G || !G.ready) return; const m = G.me; tx({ a: 'save', dim: G.dim, d: { p: [+m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2)], r: [+m.r.toFixed(2), +m.rp.toFixed(2)], inv: G.inv, hp: G.hp, en: +G.en.toFixed(1), spawn: G.home, q: G.q, xp: G.xp } }); }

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
    if (!G.H) return; const QS = G.wild ? WILD.QUESTS : M.QUESTS, g = { has: (id) => count(id) > 0, dim: G.dim, lit: G.flags.lit, near: G.near, flags: G.flags };
    let n = 0; while (!free() && QS[G.q] && QS[G.q][1](g)) { G.q++; n++; }
    if (n) { sfx('good'); say('✅ 목표 달성!'); }
    if (n && G.wild) addXp(10 * n); const q = QS[G.q]; G.H.quest.hidden = free() || !q; if (q) fill(G.H.quest, h('i', null, `길잡이 ${G.q + 1}/${QS.length}`), h('span', null, q[0]));
  }

  // =========================================================  화면 글자
  function hud() {
    const H = G.H = {}; const add2 = (k, cls, ...kids) => (H[k] = h('div', { class: cls }, ...kids));
    H.cross = h('div', { class: 'sky-cross' }, h('i')); H.hp = h('u'); H.en = h('u'); H.dim = h('span'); H.clock = h('span'); H.inv = h('div', { class: 'sky-bar' });
    G.wrap.append(H.water = h('div', { class: 'sky-water', hidden: true }), H.cross, add2('info', 'sky-info', H.dim, H.clock), add2('quest', 'sky-quest'), add2('say', 'sky-says'), add2('pops', 'sky-pops'), add2('red', 'sky-red'), add2('fx', 'sky-fx'), H.boss = h('div', { class: 'sky-boss', hidden: true }, H.bossT = h('b'), h('span', null, H.bossU = h('u'))), H.miniB = h('button', { type: 'button', class: 'sky-mini', title: '지도 (M)', 'aria-label': '지도 열기', hidden: true, onclick: () => (G.ui ? closeUi() : openUi('map')) }, H.mini = h('canvas', { width: 128, height: 128 })), H.off = h('button', { type: 'button', class: 'sky-off', hidden: true, onclick: () => unride() }, '🦌 내리기'),
      h('div', { class: 'sky-btns' }, h('button', { type: 'button', title: '가방 (E)', onclick: () => (G.ui ? closeUi() : openUi('bag')) }, '🎒'), h('button', { type: 'button', title: '메뉴 (Esc)', onclick: () => (G.ui ? closeUi() : openUi('menu')) }, '≡')),
      h('div', { class: 'sky-low' }, add2('stat', 'sky-stat', h('span', { class: 'hp', title: '체력' }, h('b', null, '체력'), H.hp), h('span', { class: 'en', title: '기운 (먹으면 차요)' }, h('b', null, '기운'), H.en), H.air = h('span', { class: 'air', hidden: true }, h('b', null, '숨'), H.airU = h('u'))), H.xp = h('div', { class: 'sky-xp', title: '레벨', hidden: !G.wild || free() }, H.xpU = h('u'), H.xpT = h('b', null, '0')), H.name = h('div', { class: 'sky-name' }), H.inv), H.ui = h('div', { class: 'sky-ui', hidden: true }));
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
    if (G.ui === 'free') { // 자유 모드: 눌러서 쓰는 명령
      const go = (t, close2) => () => { tx({ a: 'say!', t }); if (close2) closeUi(); }, m = G.me, f = [Math.floor(m.x - Math.sin(m.r) * 5), Math.floor(m.y) + 1, Math.floor(m.z - Math.cos(m.r) * 5)].join(' '), row = (t, l) => [h('h4', null, t), h('div', { class: 'sky-mbtn' }, l.map(([n, c, x]) => h('button', { type: 'button', onclick: go(c, x) }, n)))];
      win('날씨·이동·소환', h('div', { class: 'sky-scroll tall' }, ...row('시간', ['아침', '낮', '저녁', '밤'].map((n) => [n, '시간 ' + n])), ...(G.wild ? row('날씨', [['☀️ 맑음', '날씨 맑음'], ['🌧️ 비', '날씨 비'], ['🔄 저절로', '날씨 자동']]) : []), ...row('다른 월드로', (G.wild ? [['🌍 야생', '야생'], ['🔥 불꽃골', '불꽃골'], ['🌀 별끝', '별끝']] : [['🏝️ 하늘섬', '하늘섬'], ['🔔 울림골', '울림골'], ['🌌 별바다', '별바다']]).map(([n, c]) => [n, '가기 @나 ' + c, 1])),
        ...(G.wild ? [...row('가까운 지역으로', WILD.BIOME.map((n) => [n, '가기 @나 ' + n, 1])), ...row('가까운 유적으로', Object.keys(WILD.PLACES).map((n) => [n, '가기 @나 ' + n, 1]))] : []), ...row('앞에 부르기', ['꿀꿀', '음매', '꼬꼬', '몽실이', '깡총', '늑돌이', '폴짝여우', '솔솔이', '바람사슴', '박쥐', '먹물둥이', '터벅이', '달그락', '등불거미', '펑펑이', '말캉이', '물약할매', '깜빡이', '풍등이', '불도깨비', '도깨비', '울림지기', '돌쇠', '그늘이', '가시둥이', '종나방'].map((n) => [n, `소환 ${n} ${f}`])), G.cmdOut && h('p', { class: 'sky-note' }, G.cmdOut)));
    } else if (G.ui === 'map') { mapWin(win); } else if (G.ui === 'npc') { tradeWin(win); } else if (G.ui === 'menu') {
      win(G.name, h('p', { class: 'sky-dim' }, `초대 코드 `, h('b', null, G.code), ' — 친구가 이 코드로 들어와요. 자동으로 저장돼요.'),
        h('div', { class: 'sky-mbtn' }, h('button', { type: 'button', class: 'sky-go', onclick: closeUi }, '계속하기'), h('button', { type: 'button', onclick: () => { navigator.clipboard?.writeText(G.code).catch(() => {}); toast('초대 코드: ' + G.code); } }, '초대 코드 복사'), G.own ? h('button', { type: 'button', onclick: () => openUi('con') }, '⌨️ 명령 쓰기') : null, G.wild && !G.dim && h('button', { type: 'button', onclick: () => openUi('map') }, '🗺️ 지도'), G.dim ? h('button', { type: 'button', onclick: () => { closeUi(); tx({ a: 'void' }); } }, G.wild ? '🌍 야생으로 돌아가기' : '🏝️ 하늘섬으로 돌아가기') : null, h('button', { type: 'button', onclick: () => menu() }, '저장하고 나가기')),
        h('label', { class: 'sky-opt' }, '둘러보기 속도', h('input', { type: 'range', min: 0.4, max: 2, step: 0.1, value: CFG.sens, oninput: (e) => { CFG.sens = +e.target.value; saveCfg(); } })));
    } else if (G.ui === 'chest' && G.chest) {
      const i = G.chest.i, pos = { x: ix(i), y: iy(i), z: iz(i) };
      win('보관함', h('div', { class: 'sky-grid' }, G.chest.c.map((s, k) => cell(s, false, () => { if (s) tx({ a: 'ctake', ...pos, k }); }))), h('h4', null, '내 가방 (누르면 넣어요)'), bag((k) => { const s = G.inv[k]; if (!s) return; G.inv[k] = null; tx({ a: 'cput', ...pos, s }); bar(); drawUi(); }));
    } else if (G.ui === 'cmd' || G.ui === 'con') {
      const con = G.ui === 'con', inp = h('input', { type: 'text', maxlength: 200, value: con ? '' : G.cmd.t, placeholder: '예: 시간 밤', 'aria-label': '명령' });
      const go = () => { if (con) { if (inp.value.trim()) tx({ a: 'say!', t: inp.value }); } else { tx({ a: 'cmd', i: G.cmd.i, t: inp.value }); closeUi(); } };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) go(); if (e.key === 'Escape') closeUi(); });
      const out = con ? G.cmdOut : G.cmd.last, m = G.me;
      win(con ? '명령 쓰기' : '명령 블록', h('p', { class: 'sky-dim' }, con ? `지금 자리: ${Math.floor(m.x)} ${Math.floor(m.y)} ${Math.floor(m.z)}` : '반디 신호가 들어올 때마다 이 명령을 한 번 실행해요.'), h('div', { class: 'sky-join' }, inp, h('button', { type: 'button', class: 'sky-go', onclick: go }, con ? '실행' : '저장')), out && h('p', { class: 'sky-note' }, (con ? '' : '지난 결과: ') + out),
        h('h4', null, '쓸 수 있는 명령'), h('ul', { class: 'sky-cmds sky-scroll' }, [['시간 밤', '아침·낮·저녁·밤'], ['날씨 비', '맑음·비·자동 (야생)'], ['가기 @나 노을사막', '지역·유적·월드로 순간이동 (이름을 틀리면 목록이 나와요)'], ['찾기 마을', '제일 가까운 곳의 자리'], ['말 문이 열렸어요!', '모두에게 보여요'], ['이동 @가까이 ~ ~5 ~', '~는 이 자리에서 몇 칸'], ['주기 @모두 별조각 5', '아이템 주기'], ['회복 @모두', '체력과 기운 채우기'], ['효과 @가까이 점프 30', '빠르게·회복·깃털·밤눈·단단·점프'], ['소환 바람사슴 ~ ~1 ~', '생물 부르기'], ['몹지우기', '길들이지 않은 생물 보내기'], ['블록 ~ ~2 ~ 등불', '블록 하나 놓기 (빈칸이면 지워요)'], ['채우기 80 32 80 84 35 84 맑은유리', '한 번에 2000칸까지'], ['만약 80 32 80 등불 이면 말 켜졌다!', '조건이 맞을 때만']].map(([c, d]) => h('li', null, h('button', { type: 'button', onclick: () => { inp.value = c; inp.focus(); } }, c), h('span', null, d))), h('li', null, h('span', null, '대상: @모두 · @가까이 · @나 · 친구 이름'))));
      if (!isTouch()) inp.focus();
    } else if (G.ui === 'rune') {
      const L = G.inv.map((s, i) => [s, i]).filter(([s]) => s && M.runesFor(s[0]).length), cur = L.find(([, i]) => i === G.cur) || L[0];
      win('별무늬 새기기', h('p', { class: 'sky-dim' }, '도구나 갑옷에 무늬를 하나 새겨요. 같은 무늬는 3단계까지 올리고, 다른 무늬를 고르면 바뀌어요.'),
        !cur ? h('p', null, '새길 수 있는 도구나 갑옷이 없어요.') : [h('div', { class: 'sky-grid' }, L.map(([s, i]) => cell(s, i === cur[1], () => { G.cur = i; drawUi(); }))), h('h4', null, nameOf(cur[0])),
          h('div', { class: 'sky-rec' }, M.runesFor(cur[0][0]).map((k) => { const lv = M.runeLv(cur[0][3], k) + 1; if (lv > 3) return h('button', { type: 'button', disabled: true }, h('span', null, h('b', null, `✦ ${M.RUNES[k][0]} 3`), h('i', null, '끝까지 새겼어요'))); const c = M.runeCost(lv), lv0 = G.wild ? lv * 2 : 0, ok = free() || (c.every(([i, n]) => count(i) >= n) && lev()[0] >= lv0);
            return h('button', { type: 'button', class: ok ? 'ok' : '', disabled: !ok, onclick: () => { if (!free()) { c.forEach(([i, n]) => take(i, n)); if (lv0) G.xp = WILD.spend(G.xp, lv); } const s = cur[0]; s[2] = s[2] || 0; s[3] = k * 10 + lv; sfx('good'); bar(); saveMe(); drawUi(); } }, h('span', null, h('b', null, `✦ ${M.RUNES[k][0]} ${lv}`), h('i', null, M.RUNES[k][1]), h('i', null, c.map(([i, n]) => `${I[i].name} ${count(i)}/${n}`).join(' · ') + (lv0 ? ` · 레벨 ${lv0} 필요 (지금 ${lev()[0]}, ${lv}레벨을 써요)` : '')))); }))]);
    } else if (G.ui === 'bed') {
      win('포근 이불', h('p', null, '😴 자는 중… 하늘섬에 있는 모두가 누우면 아침이 와요.'), h('button', { type: 'button', class: 'sky-go', onclick: closeUi }, '일어나기'));
    } else if (free()) {
      const q = h('input', { type: 'text', maxlength: 12, value: G.find || '', placeholder: '이름으로 찾기 (예: 유리)', 'aria-label': '아이템 찾기' }); q.addEventListener('input', (e) => { if (e.isComposing) return; G.find = q.value.replace(/ /g, ''); drawUi(); const n = G.H.ui.querySelector('input'); n.focus(); n.setSelectionRange(99, 99); }); q.addEventListener('compositionend', () => { G.find = q.value.replace(/ /g, ''); drawUi(); G.H.ui.querySelector('input').focus(); });
      win('모든 블록과 아이템', h('div', { class: 'sky-join' }, q, G.own && h('button', { type: 'button', class: 'sky-go', onclick: () => openUi('free') }, '✨ 날씨·이동·소환')), h('div', { class: 'sky-grid sky-scroll' }, Object.values(I).filter((it) => (!it.block || M.pickable(it.id)) && (!G.find || it.name.replace(/ /g, '').includes(G.find))).map((it) => cell([it.id, 1], false, () => { G.inv[G.sel] = it.max === 1 ? [it.id, 1, it.dur || 0] : [it.id, it.max]; bar(); say(`${I[it.id].name}을(를) 들었어요`); }))), h('h4', null, '내 가방'), bag(tapSlot));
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
      if (e.code === 'KeyM' && !e.repeat && G.wild && !G.dim) { if (G.ui === 'map') closeUi(); else if (!G.ui) { G.mapC = null; openUi('map'); } return; }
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
    const N = { dig: [[190, 0.05]], brk: [[240, 0.07], [160, 0.08]], put: [[330, 0.06]], hit: [[140, 0.09]], hurt: [[170, 0.12], [110, 0.16]], good: [[523, 0.09], [659, 0.09], [784, 0.16]], eat: [[300, 0.06], [380, 0.06]], wind: [[420, 0.2]], boom: [[90, 0.16], [55, 0.3]], roar: [[120, 0.2], [82, 0.35], [60, 0.4]], hiss: [[900, 0.05], [820, 0.05], [760, 0.08]], gate: [[392, 0.08], [587, 0.08], [880, 0.2]] }[k];
    let t = a.currentTime; for (const [f, d] of N) { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), t); g.gain.setValueAtTime(0.13, t); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.06); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.08); t += d; }
  }

  function tone(d) { const a = G.au, x = ix(d.i) + 0.5, y = iy(d.i) + 0.5, z = iz(d.i) + 0.5, dist = Math.hypot(x - G.me.x, y - G.me.y, z - G.me.z); spark(x, y + 0.8, z); if (!a || a.state !== 'running' || dist > 32) return; const f = 261.63 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][d.n] / 12), o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.22 * (1 - dist / 34), a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.8); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.85); }

  // =========================================================  움직임
  const HW = 0.3, TALL = 1.7, EYE = 1.5;
  const topOf = (b) => (b === 17 ? 0.45 : 1);
  function blocked(x, y, z) {
    for (let by = Math.floor(y); by <= Math.floor(y + TALL); by++) for (let bz = Math.floor(z - HW); bz <= Math.floor(z + HW); bz++) for (let bx = Math.floor(x - HW); bx <= Math.floor(x + HW); bx++) { const b = at(bx, by, bz); if (SOL[b] && y < by + topOf(b)) return true; }
    return false;
  }
  function walk(dt) {
    const m = G.me, k = G.keys, low = G.dim === 1 && !G.wild;
    if (blocked(m.x, m.y, m.z)) for (const [a, b, c] of [[0, 0.55, 0], [0, 1.01, 0], [0.7, 0, 0], [-0.7, 0, 0], [0, 0, 0.7], [0, 0, -0.7], [1.01, 0, 0], [-1.01, 0, 0], [0, 0, 1.01], [0, 0, -1.01], [0, 2.01, 0]]) if (!blocked(m.x + a, m.y + b, m.z + c)) { m.x += a; m.y += b; m.z += c; m.peak = m.y; break; } // 밀대가 밀면 옆으로 비켜요
    let fx = (k.r ? 1 : 0) - (k.l ? 1 : 0) + G.pad[0], fz = (k.b ? 1 : 0) - (k.f ? 1 : 0) + G.pad[1]; const d = Math.hypot(fx, fz); if (d > 1) { fx /= d; fz /= d; }
    const mid = at(Math.floor(m.x), Math.floor(m.y + 0.5), Math.floor(m.z)), wet = mid === 4 || mid === 81, climb = !m.fly && (at(Math.floor(m.x), Math.floor(m.y + 0.1), Math.floor(m.z)) === 160 || mid === 160), boat = mid === 4 && G.heldId === 173, wing = count(147) > 0, run = (k.run || Math.hypot(...G.pad) > 0.95) && G.en > 3;
    const glide = !m.ground && !m.fly && !wet && k.up && m.vy < (wing ? 3 : 0) && (wing || count(140) > 0);
    const v = (m.fly ? 11 : boat ? 8.5 : mid === 81 ? 1.6 : wet ? 3 : glide ? (wing ? 17 : 9.5) : G.ride ? 10 : k.down && m.ground ? 1.7 : run ? 6.4 : 4.4) * (eff('speed') ? 1.4 : 1), hop = (G.ride ? 10.4 : 8.3) + (eff('jump') ? 2.6 : 0), c = Math.cos(m.r), s = Math.sin(m.r), ac = 1 - Math.exp(-dt * (m.ground || m.fly ? 14 : 4));
    m.vx = lerp(m.vx, (fx * c + fz * s) * v, ac); m.vz = lerp(m.vz, (fz * c - fx * s) * v, ac);
    m.moving = d > 0.1; G.glide = glide;
    if (m.fly) m.vy = lerp(m.vy, ((k.up ? 1 : 0) - (k.down ? 1 : 0)) * 9, ac);
    else {
      m.vy -= (low ? 11 : 25) * dt;
      if (climb) { m.vy = k.up || (d > 0.1 && fz < 0) ? 3.2 : k.down ? 0 : -1.6; m.peak = m.y; } else if (boat) { m.vy = lerp(m.vy, at(Math.floor(m.x), Math.floor(m.y + 1), Math.floor(m.z)) === 4 ? 5 : 0.6, 0.2); m.peak = m.y; if (d > 0.1 && Math.random() < 0.3) spark(m.x - m.vx * 0.1, m.y + 0.6, m.z - m.vz * 0.1); } else if (wet) { m.vy = Math.max(m.vy, -2.5); if (k.up) m.vy = Math.min(m.vy + 40 * dt, 4.2); m.peak = m.y; } else if (k.up && m.ground) { m.vy = hop; m.ground = false; if (!free()) G.en -= 0.04; }
      if (eff('feather')) { m.vy = Math.max(m.vy, -6); m.peak = m.y; }
      if (glide) { m.vy = wing ? lerp(m.vy, Math.sin(m.rp) * 9 - 0.8, 0.12) : Math.max(m.vy, -1.7); m.peak = Math.min(m.peak, m.y + 2); }
      const bx = Math.floor(m.x), bz = Math.floor(m.z); // 바람꽃 돌 위에서는 위로 떠올라요
      for (let q = 1; q < 15; q++) { const b = at(bx, Math.floor(m.y + 0.1) - q, bz); if (b === 19) { m.vy = Math.min(m.vy + 52 * dt, 7.5 - q * 0.25); m.peak = m.y; if (!G.windT || performance.now() - G.windT > 900) { G.windT = performance.now(); sfx('wind'); } break; } if (SOL[b]) break; }
    }
    m.vy = clamp(m.vy, -38, 20);
    const mvA = (ax, d2) => { // 한 축씩 조금씩 움직여요
      let left = d2; while (Math.abs(left) > 1e-6) { const st = clamp(left, -0.2, 0.2), p = [m.x, m.y, m.z]; p[ax] += st; if (blocked(...p)) return true; m.x = p[0]; m.y = p[1]; m.z = p[2]; left -= st; } return false;
    };
    const hx = mvA(0, m.vx * dt), hz = mvA(2, m.vz * dt);
    if ((hx || hz) && isTouch() && m.ground && m.moving && !blocked(m.x + (hx ? Math.sign(m.vx) * 0.3 : 0), m.y + 1.05, m.z + (hz ? Math.sign(m.vz) * 0.3 : 0))) { m.vy = 8.3; m.ground = false; } // 태블릿은 한 칸은 저절로 뛰어요
    // 물에서 둑에 부딪히면 위로 올려 줘요. 예전에는 물 위로 조금밖에 안 떠올라서 영영 못 나왔어요
    if ((hx || hz) && !m.fly && m.moving && (wet || [4, 81].includes(at(Math.floor(m.x), Math.floor(m.y), Math.floor(m.z))))) { m.vy = Math.max(m.vy, 7.5); m.peak = m.y; }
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
    if (m.y < -14) { if (G.wild && G.dim === 2) { say('🌠 별빛이 섬으로 올려 줬어요'); home(); if (!free()) hurt(6, null, true); } else if (G.dim) { say('🌠 별빛이 하늘섬으로 데려다줬어요'); m.y = 30; m.vy = 0; m.peak = 30; tx({ a: 'void' }); } else { say('☁️ 구름이 받아서 섬으로 올려 줬어요'); home(); if (!free()) hurt(4, null, true); } }
  }
  function home() { const m = G.me, p = !G.dim && G.home ? G.home : G.wspawn; Object.assign(m, { x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0, fly: false }); for (let k = 0; k < 40 && blocked(m.x, m.y, m.z); k++) m.y++; m.peak = m.y; }
  function hurt(n, from, soft) {
    if (free() || !n || G.dead) return;
    const a = Math.max(0, ...G.inv.map(armorOf)); if (from) n *= (1 - a) * (eff('tough') ? 0.65 : 1); if (from && G.heldId === 176 && G.mouse === 'put') { n *= 0.2; say('🛡️ 막았어요!', 900); sfx('put'); }
    if (soft) n = Math.min(n, G.hp - 1);
    G.hp -= n; G.hurtT = performance.now(); sfx('hurt'); G.H.red.classList.remove('on'); void G.H.red.offsetWidth; G.H.red.classList.add('on'); if (navigator.vibrate) try { navigator.vibrate(30); } catch { /* */ }
    if (from) { const dx = G.me.x - from[0], dz = G.me.z - from[1], d = Math.hypot(dx, dz) || 1; G.me.vx += dx / d * 7; G.me.vz += dz / d * 7; G.me.vy = Math.max(G.me.vy, 4); }
    if (G.hp > 0) return;
    if (count(175)) { take(175, 1); G.hp = 20; G.burn = 0; for (let q = 0; q < 14; q++) heart(G.me.x, G.me.y + 1, G.me.z); bar(); sfx('good'); return void say('💚 히드라의 심장이 지켜 줬어요!', 5000); }
    G.dead = true; G.hp = 20; G.air = 20; G.burn = 0; G.en = Math.max(G.en, 10); closeUi(); say('💫 정신을 잃었어요. 포근한 곳에서 다시 일어나요 (가방은 그대로예요)', 5000);
    if (G.dim && !(G.wild && G.dim === 2)) tx({ a: 'void' }); else home(); setTimeout(() => { if (G) G.dead = false; }, 1500);
  }
  const eff = (k) => (G.fx && G.fx[k] > performance.now());
  // ----- 보고 있는 블록 -----
  function look() { const m = G.me, c = Math.cos(m.rp); return [-Math.sin(m.r) * c, Math.sin(m.rp), -Math.cos(m.r) * c]; }
  function ray(max = 5, wetToo) {
    const o = [G.me.x, G.me.y + EYE, G.me.z], d = look(), c = o.map(Math.floor), st = d.map(Math.sign), td = d.map((v) => Math.abs(1 / v)), t = d.map((v, i) => (v > 0 ? c[i] + 1 - o[i] : o[i] - c[i]) * td[i]); let ax = 1, dist = 0;
    while (dist < max) { const b = at(...c); if (b && (wetToo || (b !== 4 && b !== 81))) return { x: c[0], y: c[1], z: c[2], b, n: [0, 1, 2].map((i) => (i === ax ? -st[i] : 0)), dist }; ax = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : t[1] < t[2] ? 1 : 2; dist = t[ax]; c[ax] += st[ax]; t[ax] += td[ax]; }
    return null;
  }
  function target(far) { // 겨눈 생물
    const o = [G.me.x, G.me.y + EYE, G.me.z], d = look(); let best = null, bd = (ray(far || 5) || { dist: 99 }).dist;
    for (const [id, m] of G.mobs) { if (id === G.ride) continue; const [R, up, far2] = BIG[m.k] || [0.65, ['zomb', 'bone', 'witch', 'npc', 'ember'].includes(m.k) ? 0.9 : 0.5, 4], c = [m.x - o[0], m.y + up - o[1], m.z - o[2]], t = c[0] * d[0] + c[1] * d[1] + c[2] * d[2]; if (t < 0 || t > (far || far2)) continue; if (Math.hypot(c[0] - d[0] * t, c[1] - d[1] * t, c[2] - d[2] * t) < R && Math.max(0, t - R) < bd) { best = id; bd = t - R; } }
    return best;
  }
  const rune = () => (held() && held()[3]) || 0;
  function attack() { G.swing = 1; const id = target(); if (id == null || performance.now() - (G.atkT || 0) < 270) return; G.atkT = performance.now(); G.dig = null; tx({ a: 'hit', id, h: G.heldId, u: rune() }); wear(); }
  function work(dt, now) {
    const r = ray(), D = G.dig; G.sel3.visible = !!r; if (r) G.sel3.position.set(r.x + 0.5, r.y + 0.5, r.z + 0.5);
    let pr = 0;
    if (G.mouse === 'dig' && r && (B[r.b].hard !== Infinity || (free() && G.wild)) && target() == null) {
      const i = idx(r.x, r.y, r.z); if (!D || D.i !== i) G.dig = { i, t: 0, s: 0 };
      const q = G.dig, need = free() ? 0.18 : M.digTime(r.b, G.heldId, rune()); q.t += dt; pr = q.t / need; G.swing = Math.max(G.swing || 0, 0.4); if (q.t - q.s > 0.22) { q.s = q.t; sfx('dig'); G.swing = 1; }
      if (q.t >= need) { tx({ a: 'set', x: r.x, y: r.y, z: r.z, b: 0, h: G.heldId, u: rune() }); setAt(i, 0); sfx('brk'); if (!free()) { if (B[r.b].tier >= 0 && [10, 11, 12, 41, 95].includes(r.b) && M.canGet(r.b, G.heldId)) addXp({ 10: 2, 11: 3, 12: 7, 41: 6, 95: 25 }[r.b]); if (!M.canGet(r.b, G.heldId)) say(`${B[r.b].name}은(는) ${['나무', '달돌', '초록쇠'][B[r.b].tier]} 곡괭이부터 얻을 수 있어요`); wear(); G.en -= 0.03; } G.dig = null; pr = 0; }
    } else G.dig = null;
    G.H.cross.style.setProperty('--p', clamp(pr, 0, 1) * 360 + 'deg'); G.H.cross.classList.toggle('dig', pr > 0);
    if (G.mouse === 'put' && now > (G.putT || 0)) { G.putT = now + 240; use(r); }
  }
  function use(r) {
    const s = held(), it = s && I[s[0]]; G.swing = 1; const now = performance.now();
    const mob = target(), mo = G.mobs.get(mob);
    if (mo && mo.k === 'dokk' && it && it.id === 103) { G.mouse = null; if (!free() && !--s[1]) G.inv[G.sel] = null; bar(); return void tx({ a: 'mob', id: mob, item: 103 }); }
    if (mo && mo.k === 'npc') { G.mouse = null; G.npc = clamp(mo.sit - 10, 0, 3); return openUi('npc'); }
    const FEED = { cow: 106, pig: 106, mong: 106, hen: 105, rabb: 31, tong: 108 }; if (mo && it && FEED[mo.k] === it.id) { G.mouse = null; if (!free() && !--s[1]) G.inv[G.sel] = null; bar(); return void tx({ a: 'mob', id: mob, item: it.id }); }
    if (mo && ['fox', 'sol', 'deer', 'wolf'].includes(mo.k)) { // 먹이 주기 · 앉히기 · 타기
      G.mouse = null; const feed = !mo.pet && it && (it.food || it.id === 106 || it.id === 149); if (feed && !free() && !--s[1]) G.inv[G.sel] = null; bar();
      return void tx({ a: 'mob', id: mob, item: feed ? it.id : 0, sit: G.keys.run ? 1 : 0 });
    }
    if (it && it.fx) { G.fx = G.fx || {}; G.fx[it.fx[0]] = now + it.fx[1] * 1000; if (!free() && !--s[1]) G.inv[G.sel] = null; G.mouse = null; sfx('eat'); say(`✨ ${it.name} 효과 (${it.fx[1]}초)`); bar(); return; }
    if (it && it.id === 145) { // 활: 멀리까지 날아가요
      if (now - (G.atkT || 0) < 750) return; if (!free() && !count(119)) return say('화살이 있어야 쏠 수 있어요');
      G.atkT = now; if (!free()) take(119, 1); const id = target(60), d = look(), e = id != null ? Math.hypot(G.mobs.get(id).x - G.me.x, G.mobs.get(id).y - G.me.y, G.mobs.get(id).z - G.me.z) : Math.min(50, (ray(50) || { dist: 50 }).dist);
      const g = new THREE.Mesh(G.shotGeo, new THREE.MeshBasicMaterial({ color: 0xfff3d0 })); g.scale.set(0.07, 0.07, 0.8); G.scene.add(g); G.arrows ||= []; G.arrows.push({ g, p: [G.me.x, G.me.y + EYE - 0.15, G.me.z], d, left: e }); sfx('wind'); if (id != null) tx({ a: 'hit', id, h: 145, far: 1 }); wear(); return bar();
    }
    if (it && it.id === 176) return; // 방패는 누르고 있으면 막아요
    if (it && [170, 171, 172, 149].includes(it.id)) { // 양동이와 뼛조각
      const q = ray(5, it.id === 170); G.mouse = null; if (!q || (it.id === 170 && q.b !== 4 && q.b !== 81)) return it.id === 170 ? say('물이나 녹은빛을 보고 떠요') : undefined;
      const c = it.id === 170 || it.id === 149 ? [q.x, q.y, q.z] : [q.x + q.n[0], q.y + q.n[1], q.z + q.n[2]]; if (it.id === 149 && !B[q.b].crop && ![1, 33].includes(q.b)) return; if (!inside(...c)) return; if (!free() && !--s[1]) G.inv[G.sel] = null; bar(); sfx('put'); return void tx({ a: 'tool', id: it.id, x: c[0], y: c[1], z: c[2] });
    }
    if (it && it.id === 174) { // 깜빡구슬: 보는 곳으로 순간이동
      const q = ray(26), d = look(), e = q ? q.dist : 24; G.mouse = null; let x = G.me.x + d[0] * (e - 0.5), y = G.me.y + EYE + d[1] * (e - 0.5) - 0.5, z = G.me.z + d[2] * (e - 0.5); for (let k = 0; k < 4 && blocked(x, y, z); k++) y += 0.6; if (blocked(x, y, z)) return say('그쪽으로는 갈 수 없어요');
      if (!free() && !--s[1]) G.inv[G.sel] = null; for (let k = 0; k < 10; k++) spark(G.me.x, G.me.y + Math.random() * 1.6, G.me.z); Object.assign(G.me, { x, y, z, vx: 0, vy: 0, vz: 0, peak: y }); sfx('gate'); return bar();
    }
    if (it && it.id === 118 && !(r && B[r.b].use)) { // 별눈: 별문 신전 쪽으로 날아가요
      G.mouse = null; if (!G.wild || G.dim) return say('별눈은 야생에서 던져요'); const T = WILD.plan(G.seed).temples.map((q) => [q, Math.hypot(q.x - G.me.x, q.z - G.me.z)]).sort((a, b) => a[1] - b[1])[0]; if (!T) return; sfx('gate');
      if (T[1] < 12) return say('🧿 별눈이 땅 아래로 내려가요. 신전이 바로 아래에 있어요!', 4000); const a = Math.atan2(T[0].x - G.me.x, T[0].z - G.me.z); for (let k = 0; k < 26; k++) setTimeout(() => G && spark(G.me.x + Math.sin(a) * k * 0.7, G.me.y + 1.6 + k * 0.16, G.me.z + Math.cos(a) * k * 0.7), k * 40);
      const face = Math.atan2(-Math.sin(G.me.r), -Math.cos(G.me.r)), off = Math.atan2(Math.sin(a - face), Math.cos(a - face)), way = Math.abs(off) < 0.5 ? '앞쪽' : Math.abs(off) > 2.6 ? '뒤쪽' : off > 0 ? '왼쪽' : '오른쪽'; say(`🧿 ${way}으로 날아가요. 신전까지 약 ${Math.round(T[1] / 10) * 10}칸`, 4500); if (!free() && Math.random() < 0.2) { if (!--s[1]) G.inv[G.sel] = null; say('별눈이 빛이 되어 사라졌어요'); bar(); } return;
    }
    if (it && it.id === 173) return say('🛶 물 위에서 들고 있으면 배를 타고 빠르게 가요');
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
      if (u === 'gate' && it && it.id === 118 && !free() && !--s[1]) G.inv[G.sel] = null; bar(); return void tx({ a: 'use', ...pos, item: it ? it.id : 0 });
    }
    if (it && it.food) { if (free()) return; if (G.en >= 19.5 && G.hp >= 20) return say('지금은 배가 불러요'); G.en = Math.min(20, G.en + it.food); G.hp = Math.min(20, G.hp + it.food * 0.25); if (!--s[1]) G.inv[G.sel] = null; sfx('eat'); bar(); return; }
    const b = it ? (it.block && (B[it.id].place || (free() && M.pickable(it.id))) ? it.id : it.plant) : 0; if (!r || !b) return;
    const over = B[r.b].shape === 'cross', x = r.x + (over ? 0 : r.n[0]), y = r.y + (over ? 0 : r.n[1]), z = r.z + (over ? 0 : r.n[2]);
    if (!inside(x, y, z)) return say('여기는 하늘의 끝이에요');
    const cur = at(x, y, z); if (cur && cur !== 4 && cur !== 81 && B[cur].shape !== 'cross') return;
    if (b === 160 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => SOL[at(x + a, y, z + c)])) return say('사다리는 벽에 붙여요');
    if (B[b].shape === 'cross') { const u = at(x, y - 1, z); if (![1, 2, 33].includes(u) && !(b === 32 && OPQ[u])) return say('흙이나 풀 위에 심어요'); }
    const m = G.me; if (B[b].solid && x < m.x + HW && x + 1 > m.x - HW && z < m.z + HW && z + 1 > m.z - HW && y < m.y + TALL && y + topOf(b) > m.y + 0.01) return;
    tx({ a: 'set', x, y, z, b, item: it.id }); setAt(idx(x, y, z), b); sfx('put'); if (!free() && !--s[1]) G.inv[G.sel] = null; bar(); quest();
  }

  // =========================================================  매 프레임
  const mixC = (v, a, b, t) => v.set(...[16, 8, 0].map((s) => lerp((a >> s & 255) / 255, (b >> s & 255) / 255, t)));
  function sky(t) {
    const U = G.uni, d = (G.time % G.day) / G.day, up = Math.sin((d + 0.04) / 0.66 * Math.PI), day = d > 0.62 ? clamp((d - 0.96) / 0.04, 0, 1) * 0.5 : clamp(up * 2.6, 0, 1), dawn = clamp(1 - Math.abs(day - 0.45) * 2.4, 0, 1);
    const D = G.dome.material.uniforms, land = G.wild && !G.dim, far = G.dim === 1 ? (G.wild ? 78 : 46) : land ? (CFG.low ? 250 : 410) : CFG.low ? 62 : 118; U.fog.value.set(far * (land ? 0.3 : 0.5), far); if (land && G.wet > 0.02) U.fog.value.multiplyScalar(1 - G.wet * 0.45); if (at(Math.floor(G.me.x), Math.floor(G.me.y + EYE), Math.floor(G.me.z)) === 4 && !eff('night')) U.fog.value.set(2, 26); U.t.value = t;
    if (G.dim === 0) {
      G.sunV = 0.2 + day * 0.8; mixC(U.sun.value, 0x3d4486, 0xffffff, day); mixC(U.amb.value, 0x1b1a3a, 0x3d3a66, day); mixC(U.fogC.value, 0x2a2a5e, 0xcdeefb, day); mixC(D.a.value, 0x121236, 0x6cb8f2, day); const w = new THREE.Vector3(); mixC(w, 0xffa98f, 0xffa98f, 0); U.fogC.value.lerp(w, dawn * 0.65);
      const a = d < 0.66 ? (d + 0.04) / 0.7 * Math.PI : (d - 0.66) / 0.34 * Math.PI; D.sd.value.set(Math.cos(a), Math.sin(a), 0.35); mixC(D.sc.value, d < 0.66 ? 0xfff2b8 : 0xdfe4ff, 0xffffff, 0.2); D.n.value = (1 - day) * (G.flags.lit || G.flags.whale ? 1.6 : 1);
    } else if (G.dim === 1) { G.sunV = 0; U.sun.value.set(0, 0, 0); mixC(U.amb.value, G.wild ? 0xc08a78 : 0x5a7a96, 0, 0); mixC(U.fogC.value, G.wild ? 0x5e211f : 0x17303f, 0, 0); D.a.value.copy(U.fogC.value); D.sc.value.copy(U.fogC.value); D.n.value = 0; } else { G.sunV = 0.8; mixC(U.sun.value, 0xb9b4ff, 0, 0); mixC(U.amb.value, 0x4a4690, 0, 0); mixC(U.fogC.value, 0x2b1f66, 0, 0); mixC(D.a.value, 0x0c0830, 0, 0); D.sc.value.set(1, 0.75, 0.95); D.sd.value.set(0.4, 0.5, -0.7); D.n.value = 1.9; }
    if (land && G.wet > 0.02) { const k = G.wet * 0.55, l = (U.fogC.value.x + U.fogC.value.y + U.fogC.value.z) / 3 * 0.86, w = new THREE.Vector3(l, l * 1.02, l * 1.1); U.fogC.value.lerp(w, k); D.a.value.lerp(w, k); U.sun.value.multiplyScalar(1 - G.wet * 0.3); }
    if (eff('night')) U.amb.value.set(0.72, 0.8, 0.88);
    G.dome.position.copy(G.cam.position); G.sea.visible = G.dim !== 1; G.sea.position.set(G.me.x, land ? 128 : -9, G.me.z); G.sea.material.side = land ? THREE.DoubleSide : THREE.FrontSide; G.sea.material.opacity = land ? 0.5 : 0.85; G.sea.material.map.offset.set(t * 0.002 + G.me.x / 900 * 7, -G.me.z / 900 * 7); G.sea.material.color.setRGB(...(G.dim ? [0.5, 0.4, 0.9] : [lerp(U.fogC.value.x, 1, 0.4), lerp(U.fogC.value.y, 1, 0.4), lerp(U.fogC.value.z, 1, 0.4)]));
  }
  function frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - G.last) / 1000), t = now / 1000; G.last = now; const m = G.me;
    if (S.ws !== G.sock) { if (S.ws && S.ws.readyState === 1) { G.sock = S.ws; saveMe(); tx({ a: 'enter', w: G.id }); say('다시 연결됐어요'); } return G.gl.render(G.scene, G.cam); } // 끊겼다 이어지면 다시 들어가요
    G.time += dt; if (lumC(Math.floor(m.x) >> 4, Math.floor(m.z) >> 4)) walk(dt); if (!G.ui) work(dt, now); else G.sel3.visible = false;
    if (!free()) { // 기운과 체력
      G.en = clamp(G.en - dt * (m.moving ? (G.keys.run ? 0.035 : 0.018) : 0.006), 0, 20);
      if (now - (G.hurtT || 0) > 5000 && G.en > 12 && G.hp < 20) { G.hp = Math.min(20, G.hp + dt * 0.7); G.en -= dt * 0.12; }
      if (G.en <= 0 && now - (G.hungT || 0) > 4000) { G.hungT = now; say('🍞 배가 고파요! 열매나 빵을 먹어요'); hurt(1, null, true); }
      G.H.hp.style.width = G.hp * 5 + '%'; G.H.en.style.width = G.en * 5 + '%';
    }
    if (eff('heal')) G.hp = Math.min(20, G.hp + dt);
    if (G.fish && !G.fish.bite && now > G.fish.at) { G.fish.bite = now; sfx('hit'); say('❗ 입질이 왔어요! 지금 눌러요', 1500); } if (G.fish && (G.heldId !== 144 || (G.fish.bite && now > G.fish.bite + 1600))) { if (G.heldId === 144) say('물고기가 도망갔어요'); G.fish = null; }
    // 바뀐 블록 다시 그리기
    if (G.relit.length) { // 바뀐 곳의 빛: 가까운 것끼리 묶어서 다시 계산해요
      const L = G.relit; G.relit = []; while (L.length) { let [a, b] = L.pop(), c = a, e = b; for (let k = L.length - 1; k >= 0; k--) { const [x, z] = L[k]; if (x >= a - 8 && x <= c + 8 && z >= b - 8 && z <= e + 8) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); e = Math.max(e, z); L.splice(k, 1); } } light(a - 15, b - 15, c + 15, e + 15); const cx = (a + c) >> 1, cz = (b + e) >> 1, R = Math.ceil(Math.max(c - a, e - b) / 2); touch(cx, cz, R + 1); if (G.dirty.size < 5) for (const k of [...G.dirty]) if (ready(k % 256, k >> 8)) { G.dirty.delete(k); mesh(k % 256, k >> 8); } touch(cx, cz, R + 14); }
    }
    stream(CFG.low ? 5 : 7); if ((G.trimT = (G.trimT || 0) + dt) > 3) { G.trimT = 0; trim(); } wildFrame(dt, t, now);
    for (const o of G.mobs.values()) moveEnt(o, dt, t); for (const o of G.ps.values()) moveEnt(o, dt, t);
    const P = G.dust; for (let j = 0; j < P.max; j++) { const v = P.v[j]; if (!v) continue; v[3] -= dt; v[1] -= (v[4] ?? 12) * dt; if (v[3] <= 0) { P.pos[j * 3 + 1] = -999; P.v[j] = null; continue; } for (let q = 0; q < 3; q++) P.pos[j * 3 + q] += v[q] * dt; } P.g.attributes.position.needsUpdate = true;
    const bob = m.ground && m.moving ? Math.sin(t * 11) * 0.035 : 0; G.cam.position.set(m.x, m.y + EYE + bob + (G.ride ? 0.75 : 0), m.z); G.shake = Math.max(0, (G.shake || 0) - dt * 1.6); const sk = G.shake * 0.05; G.cam.rotation.set(m.rp + Math.sin(t * 47) * sk, m.r + Math.sin(t * 39) * sk, 0); const fov = 72 + (G.keys.run && m.moving ? 5 : 0) + (G.glide ? 8 : 0); if (Math.abs(G.cam.fov - fov) > 0.2) { G.cam.fov = lerp(G.cam.fov, fov, 0.15); G.cam.updateProjectionMatrix(); }
    G.swing = Math.max(0, (G.swing || 0) - dt * 4.5); const sw = Math.sin(G.swing * Math.PI); G.hand.position.set(Math.min(0.44, G.cam.aspect * 0.29) - sw * 0.12, -0.2 + bob * 0.5 + sw * 0.08, -0.6 - sw * 0.1); G.hand.rotation.set(-sw * 0.8, -0.35, sw * 0.5);
    sky(t); G.gl.render(G.scene, G.cam);
    if (now - (G.mvT || 0) > 110) { G.mvT = now; const k = [m.x, m.y, m.z].map((v) => +v.toFixed(2)), r = [+m.r.toFixed(2), +m.rp.toFixed(2)], key = k + '|' + r + '|' + G.heldId; if (key !== G.mvK || now - G.mvS > 5000) { G.mvK = key; G.mvS = now; tx({ a: 'mv', dim: G.dim, p: k, r, h: G.heldId }); } const on2 = Object.values(I).filter((q) => q.fx && eff(q.fx[0])).map((q) => `${q.name} ${Math.ceil((G.fx[q.fx[0]] - now) / 1000)}초`).join('  '); if (G.H.fx.textContent !== on2) G.H.fx.textContent = on2; const d = (G.time % G.day) / G.day; G.H.clock.textContent = G.dim ? '' : G.wet > 0.3 && d < 0.62 ? '🌧️ 비' : d < 0.3 ? '☀️ 아침' : d < 0.5 ? '🌤️ 낮' : d < 0.62 ? '🌇 저녁' : '🌙 밤'; }
  }
  return { open, close, on, debug: () => G };
})();
