'use strict';
/* 🔑 디톡 레이서 카트 센터 — 대장 카트 뽑기, 일반 뽑기, 키 합성, 건전지 모으기.
   표와 확률은 kart-gacha.js(KartGacha)를 서버와 같이 써요. 결과는 서버가 정하고, 여기서는 보여 주기만 해요. */
const KartCenter = (() => {
  const KM = window.KartMap, G = window.KartGacha, N = (n) => Number(n || 0).toLocaleString('ko-KR'), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ez = (t) => t * t * (3 - 2 * t);
  let R = null, T3 = null, kind = 'boss', busy = false, skipAll = false, news = [], waits = [], skipNow = false, au = null;
  try { skipAll = localStorage.getItem('kc-skip') === '1'; } catch { /* 저장 안 돼도 괜찮아요 */ }
  const me = () => Kart.me(), bank = () => (me() && me().bank) || { bat: 0, kn: 0, kb: 0, pn: { E: 0, L: 0 }, total: 0, day: [], week: [], att: { can: false, n: 0 }, ex: 0, left: Math.max(0, G.SEASON.end - Date.now()) };
  const pic = (x) => `/kart/shot/${x.id || x.t}.webp`, CAR = (x) => x.t === 'kart';
  const picOf = (x) => { // 상품 그림. 상점에서 파는 꾸미기는 색과 그림글자로
    const d = x.t === 'deco' && KM.shopItem(x.id);
    if (d && d.price) return h('span', { class: 'kc-em', style: typeof d.v === 'number' ? `--sw:#${d.v.toString(16).padStart(6, '0')}` : '' }, d.slot === 'sticker' ? d.v : d.icon || { paint: '🎨', wheel: '🛞', flame: '🔥' }[d.slot] || '🎁');
    if (x.t === 'deco' && !x.id) return h('span', { class: 'kc-em' }, '🎨');
    return h('img', { src: pic(x), alt: '', draggable: 'false' });
  };
  const qty = (x) => (x.t === 'kart' || x.t === 'deco' ? '영구' : 'x' + N(x.n)), rc = (x) => (x.r && G.RAR[x.r] ? G.RAR[x.r].c : '#8fb4ff');
  const wait = (ms) => new Promise((r) => { if (skipNow) return r(); const o = { r, t: setTimeout(() => { waits = waits.filter((x) => x !== o); r(); }, ms) }; waits.push(o); });
  const hurry = () => { skipNow = true; for (const o of waits) { clearTimeout(o.t); o.r(); } waits = []; };

  // ---------- 고리 ----------
  // 가로 화면과 세로 화면의 고리 모양. S: 상품 20칸 자리 (왼쪽 가운데부터 시계 방향), 9번이 주인공 카트
  const WIDE = { w: 1640, h: 720, c: [810, 340], P: [[24, 233], [166, 30], [466, 30], [531, 77], [1091, 77], [1151, 30], [1461, 30], [1596, 233], [1391, 590], [1030, 690], [600, 690], [229, 585]],
    S: [[124, 240, 1.45], [186, 126], [286, 92], [412, 92], [552, 142], [688, 142], [920, 142], [1056, 142], [1180, 98], [1352, 110, 1.6], [1494, 226], [1462, 332], [1406, 430], [1342, 522], [1228, 588], [1104, 628], [506, 628], [382, 588], [272, 512], [204, 398]],
    B: ['M110 500 L200 655 L330 695', 'M1420 655 L1520 500'], r: 'M1300 690 L1345 677' };
  const TALL = { w: 900, h: 1120, c: [450, 560], P: [[30, 220], [130, 40], [290, 40], [340, 80], [560, 80], [610, 40], [770, 40], [870, 220], [870, 850], [760, 1040], [560, 1085], [340, 1085], [140, 1040], [30, 850]],
    S: [[120, 420, 1.2], [112, 292], [150, 150], [258, 126], [366, 166], [450, 166], [536, 166], [644, 126], [752, 150], [764, 292, 1.5], [788, 424], [788, 548], [788, 672], [788, 796], [736, 930], [600, 990], [300, 990], [164, 930], [112, 796], [112, 610]],
    B: ['M10 900 L110 1085 L260 1112', 'M790 1085 L890 900'], r: 'M640 1112 L700 1104' };
  const tall = () => innerWidth / innerHeight < 0.95;
  // 일반 뽑기 고리: 카트를 골고루 보여 줘요
  const normalSlots = () => { const L = G.pool('L'), E = G.pool('E'), r = G.pool('R'), k = (x) => ({ t: 'kart', id: x.id, r: x.rar }); return [k(E[0]), { t: 'bat', n: 40 }, k(r[1]), { t: 'coin', n: 500 }, k(L[1]), k(r[3]), k(E[5]), k(L[2]), { t: 'kb', n: 1 }, k(L[4]), k(E[2]), { t: 'gem', n: 5 }, k(L[0]), k(r[8]), { t: 'deco' }, { t: 'coin', n: 150 }, { t: 'bat', n: 15 }, k(E[7]), k(L[5]), { t: 'kn', n: 2 }]; };
  const slotsNow = () => (kind === 'boss' ? G.BOSS.map((x) => ({ ...x, r: G.rarOf(x) })) : R.ns || (R.ns = normalSlots()));
  // 뽑힌 상품이 놓인 칸
  function slotOf(o) { if (kind === 'boss' && o.slot != null) return o.slot; const L = slotsNow(); let i = L.findIndex((x) => x.t === o.t && (x.id ? x.id === o.id : x.t === 'deco' || x.n === o.n)); if (i < 0) i = L.findIndex((x) => x.t === o.t && (x.t !== 'kart' || x.r === o.r)); return Math.max(0, i); }
  function ring() {
    const g = tall() ? TALL : WIDE, pts = g.P.map((p) => p.join(' ')), path = 'M' + pts.join('L') + 'Z', C = g.c, out = (k) => 'M' + g.P.map(([x, y]) => `${(x + (x - C[0]) * k).toFixed(1)} ${(y + (y - C[1]) * k * 1.6).toFixed(1)}`).join('L') + 'Z';
    // 빛이 지나가는 길: 아래 가운데에서 양쪽으로 올라가 위에서 만나요
    const lo = [C[0], g.P.reduce((m, p) => Math.max(m, p[1]), 0)], hi = [C[0], g === WIDE ? 77 : 80], L = g.P.filter((p) => p[0] < C[0]), li = L.findIndex((p) => p[1] === lo[1]);
    const run = (a) => 'M' + [lo, ...a, hi].map((p) => p.join(' ')).join('L'), Ls = run([...L.slice(li), ...L.slice(0, li)]), Rs = run(g.P.filter((p) => p[0] > C[0]).reverse());
    const s = slotsNow(), svgS = g.S.map(([x, y], i) => { const [x2, y2] = g.S[(i + 1) % g.S.length], mx = (x + x2) / 2, my = (y + y2) / 2, dx = mx - C[0], dy = my - C[1], k = Math.hypot(dx, dy * 1.4); return i === 15 && g === WIDE ? '' : `<line x1="${mx - dx / k * 46}" y1="${my - dy / k * 46}" x2="${mx + dx / k * 60}" y2="${my + dy / k * 60}"/>`; }).join('');
    const box = h('div', { class: 'kc-ring' + (g === TALL ? ' tall' : ''), style: `aspect-ratio:${g.w + 80}/${g.h + 80};--ar:${(g.w + 80) / (g.h + 80)}` });
    box.innerHTML = `<svg viewBox="-40 -40 ${g.w + 80} ${g.h + 80}" preserveAspectRatio="none"><defs><radialGradient id="kcg" cx="50%" cy="62%" r="66%"><stop offset="0" stop-color="#5a6dff" stop-opacity=".5"/><stop offset=".55" stop-color="#3f2fd0" stop-opacity=".46"/><stop offset="1" stop-color="#5b3df0" stop-opacity=".78"/></radialGradient><filter id="kcb" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter><clipPath id="kcc"><path d="${path}"/></clipPath></defs>
<path class="o" d="${out(0.022)}"/><path class="gl" d="${path}" filter="url(#kcb)"/><path class="p" d="${path}"/><g clip-path="url(#kcc)" class="dv">${svgS}</g><path class="e" d="${path}"/><g class="br"><path d="${g.B[0]}"/><path class="c" d="${g.B[1]}"/><path class="r" d="${g.r}"/></g>
<g class="arc"><path class="b" pathLength="1" d="${Ls}" filter="url(#kcb)"/><path class="b" pathLength="1" d="${Rs}" filter="url(#kcb)"/><path pathLength="1" d="${Ls}"/><path pathLength="1" d="${Rs}"/></g></svg>`;
    R.sl = g.S.map(([x, y, z = 1], i) => { const it = s[i], e = h('button', { type: 'button', class: 'kc-sl' + (CAR(it) ? ' car' : '') + (it.r ? ' r' + it.r : ''), style: `left:${(x + 40) / (g.w + 80) * 100}%;top:${(y + 40) / (g.h + 80) * 100}%;--z:${z}`, title: G.nameOf(it), onclick: () => info(it) }, picOf(it), h('i', null, it.t === 'deco' && !it.id ? '꾸미기' : qty(it))); box.append(e); return e; });
    R.arc = [...box.querySelectorAll('.arc path')]; R.geo = g; return box;
  }

  // ---------- 화면 ----------
  const key = (k, n) => h('span', { class: 'kc-k' }, h('img', { src: `/kart/shot/${k}.webp`, alt: { kb: '대장 키', kn: '일반 키', bat: '건전지' }[k] }), N(n));
  const add = (label, fn) => h('button', { type: 'button', class: 'kc-add', 'aria-label': label, title: label, onclick: fn }, '+');
  async function open(k) {
    if (R) { if (k && k !== kind) { kind = k; draw(); hero(); } return; }
    kind = k || (G.open() ? 'boss' : 'normal'); skipNow = false; busy = false;
    R = { el: h('div', { class: 'kc', role: 'dialog', 'aria-modal': 'true', 'aria-label': '카트 센터', tabindex: '-1' }), sl: [] };
    R.bg = h('canvas', { class: 'kc-bg' }); R.cv = h('canvas', { class: 'kc-cv' }); R.ui = h('div', { class: 'kc-ui' }); R.fx = h('div', { class: 'kc-fx' }); R.over = h('div', { class: 'kc-over' });
    R.el.append(R.bg, R.ui, R.cv, R.fx, R.over); document.body.append(R.el);
    R.key = (e) => { if (S.sheet) return; if (e.key === 'Escape') { e.stopPropagation(); if (busy) hurry(); else if (R.pop) shut(); else close(); } }; addEventListener('keydown', R.key, true);
    R.size = () => { if (R) { stars(); draw(); fit(); } }; addEventListener('resize', R.size);
    R.el.addEventListener('pointerdown', (e) => { if (busy && !e.target.closest('button')) hurry(); });
    stars(); draw(); R.el.focus(); three();
    try { const r = await api('/api/kart/center'); Kart.setMe(r.me); news = r.news; if (R) { draw(); if (bank().att.can && !busy) { /* 출석이 남아 있으면 + 버튼에 점을 보여 줘요 */ } } } catch (ex) { toast(ex.message); }
  }
  function close() {
    if (!R) return; hurry(); removeEventListener('keydown', R.key, true); removeEventListener('resize', R.size); clearInterval(R.tk); R.el.remove(); R = null; busy = false;
    if (T3) { const t = T3; T3 = null; cancelAnimationFrame(t.raf); if (t.k && t.k.wing) t.k.wing.free(); t.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); t.gl.dispose(); t.gl.forceContextLoss?.(); }
    if (au) { try { au.close(); } catch { /* */ } au = null; }
    Kart.loadMe(true);
  }
  // 우주 배경
  function stars() {
    const c = R.bg, w = (c.width = Math.min(1600, innerWidth)), hh = (c.height = Math.round(w * innerHeight / innerWidth)), x = c.getContext('2d'); let s = 7; const r = () => ((s = s * 16807 % 2147483647) / 2147483647);
    const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#140a3e'); g.addColorStop(0.45, '#1b1a63'); g.addColorStop(1, '#0a0c2c'); x.fillStyle = g; x.fillRect(0, 0, w, hh); x.globalCompositeOperation = 'lighter';
    for (const [u, v, q, k] of [[0.5, 0.55, 0.42, '70,70,255,.34'], [0.12, 0.2, 0.34, '150,40,220,.26'], [0.92, 0.3, 0.36, '40,90,230,.26'], [0.78, 0.95, 0.4, '150,40,200,.16'], [0.2, 0.9, 0.3, '30,110,220,.2']]) { const f = x.createRadialGradient(w * u, hh * v, 0, w * u, hh * v, w * q); f.addColorStop(0, `rgba(${k})`); f.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = f; x.fillRect(0, 0, w, hh); }
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${r() < 0.3 ? '255,190,255' : '190,220,255'},${0.2 + r() * 0.7})`; const z = r() ** 3 * 2 + 0.5; x.fillRect(r() * w, r() * hh, z, z); }
    x.lineWidth = 1; for (let i = 0; i < 16; i++) { const y = hh * (0.62 + r() * 0.36), a = r() * w, l = 60 + r() * 260; x.strokeStyle = `rgba(90,150,255,${0.05 + r() * 0.13})`; x.beginPath(); x.moveTo(a, y); x.lineTo(a + l, y); x.stroke(); } // 바닥에 흐르는 빛줄기
  }
  function draw() {
    if (!R) return; const b = bank(), boss = kind === 'boss', on = !boss || G.open(), k = boss ? 'kb' : 'kn', can = b.att.can || b.all === 1 || b.day.some((x, i) => !x.got && x.v >= G.DAILY[i].n) || b.week.some((x, i) => !x.got && x.v >= G.WEEKLY[i].n);
    const left = b.left / 864e5, cost = (n) => h('span', { class: 'kc-cost' }, h('img', { src: `/kart/shot/${k}.webp`, alt: '' }), n);
    const pull = (n) => h('button', { type: 'button', class: 'kc-go' + (n === 10 ? ' ten' : ''), disabled: busy || !on, onclick: () => pullIt(n) }, h('span', null, on ? `${n}회 뽑기` : '기간 끝'));
    R.ring = ring();
    const mile = boss ? h('div', { class: 'kc-mi' }, h('div', null, h('b', { class: 'n' }, N(b.total)), h('i', null, '누적 횟수')), G.MILE.map((m) => h('button', { type: 'button', class: b.total >= m.at ? 'ok' : '', title: G.nameOf(m), onclick: () => info({ ...m, r: G.rarOf(m) }, `${m.at}번 뽑으면 꼭 받아요. ${b.total >= m.at ? '받았어요!' : `${m.at - b.total}번 남았어요.`}`) }, h('b', null, picOf(m), h('u', null, m.t === 'kart' ? '확정' : 'x' + m.n)), h('i', null, m.at))))
      : h('div', { class: 'kc-pi' }, [['E', G.PITY.E - b.pn.E], ['L', G.PITY.L - b.pn.L]].map(([r, n]) => h('div', { style: `--c:${G.RAR[r].c}` }, h('b', null, Math.max(1, n)), h('i', null, `번 안에 ${G.RAR[r].n} 카트 확정`))));
    fill(R.ui,
      h('header', { class: 'kc-top' }, h('button', { type: 'button', class: 'kc-back', 'aria-label': '나가기', onclick: close }), h('h2', null, boss ? G.SEASON.name : '일반 센터'), h('button', { type: 'button', class: 'kc-i', 'aria-label': '확률과 안내', onclick: odds }, '!'),
        h('span', { class: 'kc-date' }, boss ? (on ? `${G.SEASON.label} · ${left >= 1 ? Math.floor(left) + '일' : '하루도 안'} 남음` : '기간이 끝났어요') : '언제나 열려 있어요'), h('span', { class: 'kc-sp' }),
        h('div', { class: 'kc-cash' }, key('kb', b.kb), key('kn', b.kn), add('키 합성', () => craft()), key('bat', b.bat), h('span', { class: 'kc-dot' + (can ? ' on' : '') }, add('건전지 모으기', () => earn())))),
      h('nav', { class: 'kc-tabs' }, [['boss', '🐉 대장 센터'], ['normal', '🔑 일반 센터']].map(([id, l]) => h('button', { type: 'button', class: kind === id ? 'on' : '', disabled: busy, onclick: () => { if (kind !== id) { kind = id; draw(); hero(); } } }, l))),
      h('div', { class: 'kc-mid' }, R.ring),
      h('footer', { class: 'kc-bot' },
        h('div', { class: 'kc-l' }, h('label', { class: 'kc-sk' }, h('input', { type: 'checkbox', checked: skipAll, onchange: (e) => { skipAll = e.target.checked; try { localStorage.setItem('kc-skip', skipAll ? '1' : '0'); } catch { /* */ } } }), h('i'), '동영상 스킵'), mile),
        h('div', { class: 'kc-c' }, h('div', null, cost(1), pull(1)), h('div', null, cost(10), pull(10))),
        h('div', { class: 'kc-r' }, boss && h('button', { type: 'button', class: 'kc-vd', disabled: busy, onclick: show }, h('i'), '영상 보기'), R.news = h('div', { class: 'kc-news' }))));
    R.ui.querySelector('.kc-back').innerHTML = '<svg viewBox="0 0 92 56"><path d="M4 28 L34 4 V17 L88 11 L84 28 L88 45 L34 39 V52 Z"/></svg>';
    tick(); fit();
  }
  let nk = 0;
  function tick() { // 오른쪽 아래: 누가 뭘 뽑았는지
    clearInterval(R.tk); const f = () => { if (!R || !R.news) return; const n = news[nk++ % Math.max(1, news.length)]; fill(R.news, n ? h('p', null, h('b', null, n.nick), ' 님이 ', h('em', { style: `color:${G.RAR[KM.kartOf(n.kart).rar].c}` }, KM.kartOf(n.kart).name), '을(를) 획득했습니다!') : h('p', null, '첫 카트의 주인공이 되어 보세요!')); }; f(); R.tk = setInterval(f, 3600);
  }
  // ---------- 창 ----------
  function pop(title, body, cls) { shut(); R.pop = h('div', { class: 'kc-pop ' + (cls || ''), onpointerdown: (e) => { if (e.target === R.pop) shut(); } }, h('section', null, h('header', null, h('h3', null, title), h('button', { type: 'button', 'aria-label': '닫기', onclick: shut }, '✕')), h('div', { class: 'kc-pb' }, body))); R.el.append(R.pop); }
  function shut() { if (R && R.pop) { R.pop.remove(); R.pop = null; } }
  function info(x, note) {
    if (busy) return; const k = CAR(x) && x.id && KM.kartOf(x.id), d = x.t === 'deco' && x.id && KM.shopItem(x.id);
    pop(G.nameOf(x), [h('div', { class: 'kc-if' }, h('div', { class: 'kc-ip' + (x.r ? ' r' + x.r : '') }, picOf(x)), h('div', null, k && Kart.kartTags(k), h('p', null, k ? k.desc : d ? d.desc || '카트를 꾸미는 아이템이에요.' : { bat: '키를 합성할 때 써요.', kn: '일반 센터에서 쓰거나 대장 키를 합성해요.', kb: '대장 센터에서 써요.', coin: '카트 상점에서 써요.', gem: '카트 상점에서 써요.', deco: '색·휠·스티커·불꽃 가운데 하나가 나와요.' }[x.t]), note && h('p', { class: 'hl' }, note))),
      k && KM.abilText(k.id).length > 0 && h('div', { class: 'kt-ab' }, h('strong', null, '아이템전 특별 능력'), KM.abilText(k.id).map((t) => h('span', null, t))), k && h('div', { class: 'kc-st' }, Kart.kartStats(k))]);
  }
  function odds() {
    if (busy) return; const row = (L) => L.map((x, i) => h('li', { style: `--c:${rc({ r: x.t === 'kart' && !x.id ? x.r : G.rarOf(x) })}` }, h('span', null, G.nameOf(x), x.n > 1 && ` x${N(x.n)}`), h('b', null, G.pct(L, i))));
    const sort = (L) => { const o = L.map((x, i) => [x, i]).sort((a, b) => a[0].w - b[0].w); return o.map(([x]) => x); };
    pop(kind === 'boss' ? `${G.SEASON.name} 확률` : '일반 센터 확률', [
      h('p', null, kind === 'boss' ? `대장 키로 뽑아요. ${G.MILE.map((m) => `${m.at}번째에 ${G.nameOf(m)}${m.n ? ' x' + m.n : ''}`).join(', ')}을(를) 꼭 받아요. 적룡은 이 기간에만 뽑을 수 있어요.` : `일반 키로 뽑아요. ${G.PITY.E}번 안에 영웅 카트, ${G.PITY.L}번 안에 전설 카트가 꼭 나와요. 같은 등급 카트는 모두 같은 확률이에요.`),
      h('p', null, `이미 있는 카트나 꾸미기가 나오면 건전지로 바뀌어요. (희귀 ${G.DUP.R}, 영웅 ${G.DUP.E}, 전설 ${G.DUP.L}, 대장 ${G.DUP.B}, 꾸미기 ${G.DUP.D})`),
      h('p', { class: 'hl' }, '키와 건전지는 돈으로 살 수 없어요. 달려서 모아요!'), h('ul', { class: 'kc-od' }, row(sort(kind === 'boss' ? G.BOSS : G.NORMAL)))]);
  }
  async function post(path, body) { const r = await api('/api/kart/' + path, body || {}); Kart.setMe(r.me); if (r.news) news = r.news; return r; }
  // 키 합성
  function craft(k0) {
    if (busy) return; let k = k0 || (kind === 'boss' && G.open() ? 'kb' : 'kn'), n = 1, now = null;
    const body = h('div'); const d = () => {
      const b = bank(), mx = G.maxCraft(k, b), c = G.cost(k, n = clamp(n, 1, Math.max(1, mx)), b), ok = mx > 0 && (k !== 'kb' || G.open());
      fill(body, h('div', { class: 'kc-ct' }, ['kn', 'kb'].map((x) => h('button', { type: 'button', class: k === x ? 'on' : '', onclick: () => { k = x; n = 1; d(); } }, h('img', { src: `/kart/shot/${x}.webp`, alt: '' }), G.nameOf({ t: x })))),
        h('div', { class: 'kc-mk' + (now ? ' go' : '') }, h('div', { class: 'in' }, c.kn > 0 && h('span', null, h('img', { src: '/kart/shot/kn.webp', alt: '일반 키' }), h('b', null, `${b.kn}/${c.kn}`)), h('span', { class: b.bat < c.bat ? 'no' : '' }, h('img', { src: '/kart/shot/bat.webp', alt: '건전지' }), h('b', null, `${N(b.bat)}/${N(c.bat)}`))), h('i', null, '➜'), h('div', { class: 'out' }, h('img', { src: `/kart/shot/${k}.webp`, alt: '' }), h('b', null, 'x' + n))),
        h('div', { class: 'kc-nm' }, [['처음', 1], ['−1', n - 1]].map(([l, v]) => h('button', { type: 'button', onclick: () => { n = Math.max(1, v); d(); } }, l)), h('b', null, n), [['+1', n + 1], ['+10', n + 10], ['최대', mx]].map(([l, v]) => h('button', { type: 'button', onclick: () => { n = clamp(v, 1, Math.max(1, mx)); d(); } }, l))),
        h('p', null, k === 'kn' ? '건전지 40개로 일반 키 하나를 만들어요.' : '일반 키 2개와 건전지 20개로 대장 키 하나를 만들어요. 일반 키가 모자라면 건전지로 채워요.'),
        h('button', { type: 'button', class: 'kc-ok', disabled: !ok || !!now, onclick: async () => { now = 1; d(); snd('charge'); try { const r = post('craft', { kind: k, n }); await new Promise((q) => setTimeout(q, 750)); await r; snd('win'); toast(`${G.nameOf({ t: k })} ${n}개를 만들었어요!`); } catch (ex) { toast(ex.message); } now = null; n = 1; if (R) { draw(); d(); } } }, ok ? '합성하기' : k === 'kb' && !G.open() ? '기간이 끝났어요' : '건전지가 모자라요'), !ok && h('button', { type: 'button', class: 'kc-ln', onclick: earn }, '🔋 건전지 모으러 가기'));
    }; d(); pop('키 합성', body);
  }
  // 건전지 모으기: 출석·미션·바꾸기·얻는 곳
  function earn() {
    if (busy) return; const body = h('div', { class: 'kc-er' });
    const act = async (p) => { try { const r = await post(p); toast(`🔋 건전지 ${r.got}개를 받았어요!`); snd('win'); } catch (ex) { toast(ex.message); } if (R) { draw(); d(); } };
    const d = () => {
      const b = bank(), row = (L, V) => L.map((m, i) => { const v = V[i] || { v: 0 }; return h('li', { class: v.got ? 'got' : v.v >= m.n ? 'can' : '' }, h('span', null, m.name), h('u', null, h('s', { style: `width:${v.v / m.n * 100}%` })), h('em', null, `${v.v}/${m.n}`), h('b', null, v.got ? '받음' : `🔋${m.bat}`)); });
      const can = b.all === 1 || b.day.some((x, i) => !x.got && x.v >= G.DAILY[i].n) || b.week.some((x, i) => !x.got && x.v >= G.WEEKLY[i].n);
      fill(body, h('h4', null, '📅 출석'), h('div', { class: 'kc-at' }, G.ATTEND.map((x, i) => { const cur = b.att.n % 7, done = b.att.can ? i < cur : i < (cur || 7); return h('div', { class: done ? 'got' : b.att.can && i === cur ? 'can' : '' }, h('i', null, `${i + 1}일`), h('b', null, '🔋' + x)); })), h('button', { type: 'button', class: 'kc-ok', disabled: !b.att.can, onclick: () => act('attend') }, b.att.can ? '출석하고 받기' : '오늘은 받았어요'),
        h('h4', null, '✅ 일일 미션', h('small', null, '밤 12시에 새로 시작해요')), h('ul', null, row(G.DAILY, b.day), h('li', { class: b.all === 2 ? 'got' : b.all === 1 ? 'can' : '' }, h('span', null, '일일 미션 모두 받기'), h('u', null, h('s', { style: `width:${b.day.filter((x) => x.got).length / 6 * 100}%` })), h('em', null, `${b.day.filter((x) => x.got).length}/6`), h('b', null, b.all === 2 ? '받음' : `🔋${G.ALL}`))),
        h('h4', null, '🗓️ 주간 미션', h('small', null, '월요일에 새로 시작해요')), h('ul', null, row(G.WEEKLY, b.week)), h('button', { type: 'button', class: 'kc-ok', disabled: !can, onclick: () => act('mission') }, can ? '끝낸 미션 모두 받기' : '끝낸 미션이 없어요'),
        h('h4', null, '🪙 코인과 바꾸기'), h('button', { type: 'button', class: 'kc-ok alt', disabled: b.ex < 1, onclick: () => act('exchange') }, b.ex < 1 ? '오늘은 다 바꿨어요' : `🪙 ${G.EX.coin} → 🔋 ${G.EX.bat} (오늘 ${b.ex}번 남음)`),
        h('h4', null, '🔋 건전지 얻는 곳'), h('ul', { class: 'wh' }, G.WHERE.map(([i, a, t]) => h('li', null, h('span', null, `${i} ${a}`), h('b', null, t)))));
    }; d(); pop('건전지 모으기', body, 'big');
  }

  // ---------- 소리 ----------
  function snd(t) {
    if (Kart.sfxOff()) return; try {
      au = au || new (window.AudioContext || window.webkitAudioContext)(); const n = au.currentTime, tone = (f0, f1, at, len, type, v) => { const o = au.createOscillator(), g = au.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, n + at); o.frequency.exponentialRampToValueAtTime(f1, n + at + len); g.gain.setValueAtTime(0, n + at); g.gain.linearRampToValueAtTime(v || 0.08, n + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, n + at + len); o.connect(g).connect(au.destination); o.start(n + at); o.stop(n + at + len + 0.02); };
      if (t === 'charge') { tone(90, 520, 0, 1.5, 'sawtooth', 0.045); tone(180, 1500, 0.1, 1.4, 'sine', 0.05); }
      else if (t === 'tick') tone(1250, 900, 0, 0.06, 'square', 0.025); else if (t === 'land') { tone(700, 1400, 0, 0.22, 'triangle', 0.09); tone(220, 90, 0, 0.3, 'sine', 0.12); }
      else if (t === 'roar') { tone(70, 160, 0, 0.35, 'sawtooth', 0.14); tone(160, 48, 0.3, 1.1, 'sawtooth', 0.14); tone(95, 40, 0.25, 1.2, 'square', 0.05); }
      else if (t === 'big') [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, f * 1.003, i * 0.09, 1.1, 'triangle', 0.085); tone(f / 2, f / 2, i * 0.09, 0.9, 'sine', 0.05); });
      else if (t === 'win') [784, 1047].forEach((f, i) => tone(f, f, i * 0.08, 0.4, 'triangle', 0.07));
    } catch { /* 소리는 없어도 괜찮아요 */ }
  }

  // ---------- 3D 주인공 카트 ----------
  const HOME = { az: 0, el: 0.05, d: 13, y: 1.22, hh: 3.55, off: 1 }, WIN = { az: 0.62, el: 0.2, d: 12, y: 0.95, hh: 4.6, off: 0 };
  async function three() {
    let THREE; try { THREE = await Kart.lib(); } catch { return; } if (!R || T3) return; const KS = Kart.KS(); let gl;
    try { gl = new THREE.WebGLRenderer({ canvas: R.cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return; } gl.debug.checkShaderErrors = false;
    const low = DPerf.weak(); gl.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.75)); gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.12;
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16, 1, 0.1, 120), hemi = new THREE.HemisphereLight(0xdfe6ff, 0x4a3f9a, 1.1), key2 = new THREE.DirectionalLight(0xfff0dc, 2.6), rim = new THREE.DirectionalLight(0x8f9dff, 2.4), up = new THREE.PointLight(0xffe2a0, 0, 14, 1.4);
    key2.position.set(3, 7, 8); rim.position.set(-5, 4, -6); up.position.set(0, -0.2, 2.6); sc.add(hemi, key2, rim, up);
    { const e = new THREE.Scene(); e.background = new THREE.Color(0x3a3a78); for (const [x, y, z, w, c, t] of [[-14, 14, 16, 13, 5, 0xffffff], [16, 10, 12, 9, 4, 0xffffff], [0, 20, -8, 12, 3, 0xbfc8ff], [-16, 3, -6, 8, 4, 0x9a6bff], [16, 2, -6, 8, 4, 0x4ac8ff], [0, -10, 10, 14, 0.7, 0x6a6aff]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ color: new THREE.Color(t).multiplyScalar(c), side: 2 })); p.position.set(x, y, z); p.lookAt(0, 0, 0); e.add(p); } const pm = new THREE.PMREMGenerator(gl); sc.environment = pm.fromScene(e, 0.03).texture; pm.dispose(); }
    // 바닥: 육각 무늬 빛판과 고리
    const fc = document.createElement('canvas'); fc.width = fc.height = 1024; { const x = fc.getContext('2d'), s = 34; x.strokeStyle = 'rgba(120,190,255,.55)'; x.lineWidth = 2; for (let r = 0; r < 24; r++) for (let q = 0; q < 20; q++) { const cx = (q + (r % 2) / 2) * s * 1.732, cy = r * s * 1.5; x.beginPath(); for (let i = 0; i < 7; i++) { const a = Math.PI / 6 + i * Math.PI / 3; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s * 0.94, cy + Math.sin(a) * s * 0.94); } x.stroke(); } x.globalCompositeOperation = 'destination-in'; const g = x.createRadialGradient(512, 512, 60, 512, 512, 512); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024); }
    const add2 = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, floor = new THREE.Mesh(new THREE.CircleGeometry(6.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), color: 0x6a8cff, opacity: 0.6, ...add2 })); floor.position.y = -0.02; sc.add(floor);
    const pads = [[2.55, 2.7, 0x7fe3ff, 0.9], [2.85, 2.89, 0xb58bff, 0.8], [3.3, 3.42, 0x4a7dff, 0.5]].map(([a, b, c, o]) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 80).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, opacity: o, ...add2, side: 2 })); m.position.y = 0.01; sc.add(m); return m; });
    // 아래에서 올라오는 빛기둥
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 1.9, 5.2, 48, 1, true).translate(0, 2.6, 0), new THREE.ShaderMaterial({ ...add2, side: 2, uniforms: { k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(0xffd27a) } }, vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;vec4 m=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-m.xyz;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float k,t;uniform vec3 c;varying vec2 u;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v))),s=.55+.45*sin(u.x*87.9646+sin(u.x*37.6991)*5.+t*3.);gl_FragColor=vec4(c*k*pow(1.-u.y,1.7)*s*smoothstep(0.,.6,f)*.75,1.);}' })); beam.renderOrder = 4; sc.add(beam);
    const spark = (() => { const n = low ? 60 : 170, p = []; for (let i = 0; i < n; i++) p.push(Math.random(), Math.random(), Math.random()); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...add2, uniforms: beam.material.uniforms, vertexShader: 'uniform float t,k;varying float a;void main(){float q=fract(position.z+t*(.25+position.x*.35)*(1.+k));float r=1.2+position.y*2.6,h=position.x*6.283+t*.4;a=(1.-q)*smoothstep(0.,.12,q)*(.25+k);vec4 m=modelViewMatrix*vec4(cos(h)*r,q*4.6,sin(h)*r,1.);gl_PointSize=(30.+position.y*50.)/-m.z*2.;gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(c,vec3(.6,.8,1.),.3)*a*smoothstep(.5,.0,d),1.);}' })); m.frustumCulled = false; sc.add(m); return m; })(); void spark;
    T3 = { THREE, KS, gl, scene: sc, cam, floor, pads, beam, up, low, c: { ...HOME }, to: HOME, sp: 6, rev: 0, pow: 0, powTo: 0, boost: false, spin: 0, t: 0, last: performance.now(), rot: 0, wind: 0 };
    hero(); fit(); const pace = DPerf.auto(gl, () => fit());
    const loop = () => { if (!T3) return; T3.raf = requestAnimationFrame(loop); const n = performance.now(), real = (n - T3.last) / 1000; T3.last = n; if (document.hidden) return; pace(real); frame(Math.min(0.05, real)); }; loop();
  }
  // 가운데에 세울 카트. 일반 센터는 전설 카트들이 돌아가며 나와요
  let hk = 0;
  function hero(id) {
    if (!T3) return; const t = T3, want = id || (kind === 'boss' ? G.SEASON.kart : G.pool('L')[hk % G.pool('L').length].id); if (t.id === want) return; t.id = want; t.idAt = t.t;
    if (t.k) { if (t.k.wing) t.k.wing.free(); t.scene.remove(t.k.g); } const k = Kart.kartMesh('#7A86FF', { kart: want }, false, { stage: true }); for (const o of k.body.children) if (o.geometry && o.geometry.type === 'RingGeometry') o.visible = false; k.sh.visible = false;
    t.k = k; t.scene.add(k.g); t.pop = 0; if (k.wing) { const off = k.wing.warm(t.scene); t.gl.compile(t.scene, t.cam); off(); }
  }
  function fit() {
    if (!R || !T3) return; const w = R.el.clientWidth, hh = R.el.clientHeight; T3.gl.setSize(w, hh, false); const a = R.el.getBoundingClientRect(), b = R.ring.getBoundingClientRect(), g = R.geo, s = b.height / (g.h + 80), cx = b.left - a.left + (g.c[0] + 40) / (g.w + 80) * b.width, cy = b.top - a.top + (g.c[1] + (g === TALL ? 40 : 90)) * s; T3.view = { w, h: hh, cx, cy, rh: (g === TALL ? 700 : g.h) * s };
  }
  function frame(dt) {
    const t = T3, c = t.c, v = t.view, k = t.k; if (!v || !v.w || !k) return; t.t += dt; const q = 1 - Math.exp(-dt * t.sp); for (const n in c) c[n] = lerp(c[n], t.to[n], q); t.pow = lerp(t.pow, t.powTo, 1 - Math.exp(-dt * 5)); t.rev = lerp(t.rev, t.revTo || 0, 1 - Math.exp(-dt * 4));
    if (kind === 'normal' && !busy && !R.win && t.t - t.idAt > 5) { hk++; hero(); } // 전설 카트 차례로
    const vh = lerp(c.hh * v.h / Math.min(v.h, v.w * 0.8), c.hh * v.h / v.rh, c.off), az = c.az + t.rot; t.cam.fov = 2 * Math.atan(vh / 2 / c.d) * 57.2958; t.cam.aspect = v.w / v.h; t.cam.position.set(Math.sin(az) * Math.cos(c.el) * c.d, c.y + Math.sin(c.el) * c.d, Math.cos(az) * Math.cos(c.el) * c.d);
    if (t.rev > 0.05) { t.cam.position.x += (Math.random() - 0.5) * 0.03 * t.rev; t.cam.position.y += (Math.random() - 0.5) * 0.03 * t.rev; } t.cam.lookAt(0, c.y, 0); t.cam.setViewOffset(v.w, v.h, (v.w / 2 - v.cx) * c.off, (v.h / 2 - v.cy) * c.off, v.w, v.h);
    t.pop = Math.min(1, (t.pop || 0) + dt * 2.6); const s = 1 + (1 - t.pop) ** 2 * -0.35; k.g.scale.setScalar(s); k.g.rotation.y = kind === 'normal' && !R.win && !busy ? Math.sin(t.t * 0.6) * 0.5 + 0.35 : Math.sin(t.t * 0.7) * 0.05 * (1 - t.rev);
    k.body.position.y = Math.sin(t.t * 2.1) * 0.012 + (t.rev > 0.05 ? Math.random() * 0.03 * t.rev : 0); k.body.rotation.x = -0.02 * t.rev; for (const w of k.wheels) w.children[0].rotation.x += dt * (t.rev * 26 + (t.boost ? 30 : 0));
    k.flame.visible = t.boost || t.rev > 0.4; k.flame.scale.set(1, 1, 0.7 + Math.random() * 0.6); k.flameM.color.set(k.flameC === 'rainbow' ? new t.THREE.Color().setHSL(t.t % 1, 0.9, 0.6) : k.flameC); if (k.wing) { k.wing.tick(t.boost, dt); if (k.wing.on) k.flame.visible = false; }
    t.beam.material.uniforms.k.value = t.pow; t.beam.material.uniforms.t.value += dt; t.up.intensity = t.pow * 46; t.floor.material.opacity = 0.5 + t.pow * 0.5; t.floor.rotation.y += dt * 0.05; t.pads.forEach((p, i) => { p.scale.setScalar(1 + Math.sin(t.t * 1.6 + i) * 0.012 + t.pow * 0.03 * i); }); t.gl.render(t.scene, t.cam);
  }
  const cam = (to, sp) => { if (T3) { T3.to = to; T3.sp = sp || 4; } }, set = (o) => { if (T3) Object.assign(T3, o); };

  // ---------- 뽑기 ----------
  async function pullIt(n) {
    if (busy) return; const b = bank(), k = kind === 'boss' ? 'kb' : 'kn'; if (b[k] < n) { toast(`${G.nameOf({ t: k })}가 모자라요. 건전지로 만들어 보세요!`); return craft(k); }
    busy = true; skipNow = skipAll; shut(); let res; R.ui.classList.add('lock');
    try { res = await post('draw', { kind, n }); } catch (ex) { busy = false; R && R.ui.classList.remove('lock'); toast(ex.message); return; } if (!R) return;
    const rare = (o) => o.t === 'kart' && !o.dup && o.r !== 'R', best = [...res.list, ...res.miles].filter(rare);
    if (!skipNow) await motion(res.list, best); if (!R) return;
    lines(0); R.sl.forEach((e) => e.classList.remove('hit', 'on', 'dim')); R.el.classList.remove('kc-hot', 'kc-zoom'); fill(R.fx); set({ powTo: 0, revTo: 0, boost: false }); skipNow = false;
    for (const o of best) { await kartWin(o); if (!R) return; } // 새 카트는 한 대씩 크게 보여 줘요
    await result(res, n); if (!R) return; busy = false; R.ui.classList.remove('lock'); hero(); cam(HOME, 6); draw();
  }
  const lines = (v, tail = 0.34) => { for (const p of R.arc || []) { const a = clamp(v - tail, 0, 1), b = clamp(v, 0, 1); p.style.strokeDasharray = `0 ${a} ${Math.max(0, b - a)} 2`; p.style.opacity = b > a ? 1 : 0; } };
  const anim = (ms, fn) => new Promise((r) => { const t0 = performance.now(), f = () => { if (!R || skipNow) { fn(1); return r(); } const p = clamp((performance.now() - t0) / ms, 0, 1); fn(p); if (p < 1) requestAnimationFrame(f); else r(); }; f(); });
  // 카트가 힘을 모으고 → 노란 빛 두 줄기가 고리를 타고 올라가 만나고 → 칸이 켜져요
  async function motion(list, best) {
    snd('charge'); R.el.classList.add('kc-zoom'); set({ powTo: 1, revTo: 1 }); cam({ ...HOME, hh: 3.2 }, 2.4); R.sl.forEach((e) => e.classList.add('dim')); await wait(420);
    const order = R.sl.map((_, i) => i), c = R.geo.c, ph = R.geo.S.map(([x, y]) => { const a = Math.abs(Math.atan2(x - c[0], y - c[1])) / Math.PI; return a; }); // 아래 0 → 위 1
    for (const [ms, tail] of [[820, 0.36], [560, 0.46], [430, 0.6]]) { await anim(ms, (p) => { const v = ez(p) * (1 + tail); lines(v, tail); order.forEach((i) => R.sl[i].classList.toggle('on', v > ph[i] && v - tail < ph[i])); }); if (skipNow || !R) return; }
    R.sl.forEach((e) => e.classList.remove('on')); lines(0);
    const to = list.map(slotOf); if (kind === 'normal') list.forEach((o, i) => { if (o.t === 'kart') { const im = R.sl[to[i]].querySelector('img'); if (im) im.src = pic(o); } });
    if (list.length === 1) { // 한 칸씩 돌다가 천천히 멈춰요
      const n = R.sl.length, end = to[0], len = n + ((end - 0 + n) % n) + 1; for (let i = 0; i < len; i++) { if (skipNow || !R) return; const j = i % n; R.sl.forEach((e, q) => e.classList.toggle('on', q === j)); if (i % 2 === 0 || len - i < 9) snd('tick'); const l = len - i; await wait(l > 12 ? 26 : 26 + (12 - l) ** 2 * 2.4); }
      R.sl.forEach((e) => e.classList.remove('on')); if (!R) return; R.sl[end].classList.add('hit'); snd('land'); await wait(650);
    } else for (const j of to) { if (skipNow || !R) return; const e = R.sl[j]; e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); snd('land'); await wait(150); }
    await wait(250); if (!best.length || skipNow || !R) return;
    const L = best.some((o) => o.r === 'L' || o.r === 'B'); // 큰 상품: 화면이 붉은 금빛으로 물들고 금빛 문장이 터져요
    R.el.classList.add('kc-hot'); set({ boost: true, powTo: 1.6 }); snd('roar'); await wait(L ? 900 : 500); if (!R || skipNow) return; snd('big');
    fill(R.fx, h('div', { class: 'kc-cg' + (L ? '' : ' e') }, h('span', { class: 'ray' }), h('span', { class: 'ray b' }), h('img', { src: '/kart/shot/crest.webp', alt: '' }), h('b', null, 'CONGRATULATIONS'), Array.from({ length: T3 && T3.low ? 14 : 30 }, (_, i) => h('u', { style: `--a:${i * 137.5 % 360}deg;--d:${30 + i * 53 % 34}vmin;--t:${(i * 37 % 40) / 100}s` })))); await wait(L ? 2300 : 1700);
  }
  const untilTap = (mk) => new Promise((r) => { fill(R.over, mk((v) => { fill(R.over); r(v); })); const b = R.over.querySelector('.kc-yes'); if (b) b.focus({ preventScroll: true }); });
  // 새 카트를 얻었을 때: 빛나는 발판 위의 카트
  async function kartWin(o) {
    const k = KM.kartOf(o.id), r = G.RAR[o.r]; R.win = true; R.el.classList.add('kc-win'); R.el.style.setProperty('--rc', r.c); set({ t: T3 ? T3.t : 0, rot: 0 }); hero(o.id); cam(WIN, 3.2); set({ powTo: 0.35 }); if (T3) T3.beam.material.uniforms.c.value.set(r.c); if (T3 && T3.k.wing) { set({ boost: true }); setTimeout(() => set({ boost: false }), 3600); } snd('big');
    const eq = await untilTap((done) => h('div', { class: 'kc-kw' }, h('div', { class: 'tt' }, h('small', null, o.at ? `${o.at}번 달성 보상!` : '획득했습니다'), h('b', null, 'Congratulations')), h('div', { class: 'nm' }, h('h3', null, k.name), Kart.kartTags(k), h('p', null, k.desc), KM.abilText(k.id).length > 0 && h('div', { class: 'kt-ab' }, h('strong', null, '아이템전 특별 능력'), KM.abilText(k.id).map((x) => h('span', null, x)))),
      h('div', { class: 'bt' }, h('button', { type: 'button', class: 'kc-b2 kc-yes', onclick: () => done(false) }, '확인'), h('button', { type: 'button', class: 'kc-b2 y', onclick: () => done(true) }, '바로 장착'))));
    if (eq) try { Kart.setMe(await api('/api/kart/equip', { kart: k.id })); toast(`'${k.name}' 장착!`); } catch (ex) { toast(ex.message); }
    if (!R) return; R.win = false; R.el.classList.remove('kc-win'); set({ powTo: 0, boost: false }); if (T3) T3.beam.material.uniforms.c.value.set(0xffd27a);
  }
  // 받은 것 모아 보기: 파란 띠
  function result(res, n) {
    const card = (o, i) => h('div', { class: 'kc-cd' + (CAR(o) ? ' car' : '') + (o.r ? ' r' + o.r : ''), style: `--c:${rc(o)};--i:${i}` }, picOf(o), h('b', null, G.nameOf(o)), h('i', null, o.dup ? `→ 🔋${o.dup}` : CAR(o) || o.t === 'deco' ? '영구' : 'x' + N(o.n)), o.isNew && h('u', null, 'NEW')); snd('win');
    return untilTap((done) => h('div', { class: 'kc-rs' }, h('div', { class: 'tt' }, h('small', null, '획득했습니다'), h('b', null, 'Congratulations')), h('div', { class: 'band' + (n === 1 ? ' one' : '') }, res.list.map(card)), res.miles.length > 0 && h('div', { class: 'ml' }, h('strong', null, '누적 보상'), res.miles.map((m) => h('span', null, `${m.at}번: ${G.nameOf(m)} ${m.dup ? `→ 🔋${m.dup}` : m.n ? 'x' + m.n : ''}`))),
      h('div', { class: 'bt' }, h('button', { type: 'button', class: 'kc-b2 kc-yes', onclick: () => done() }, '확인'), h('button', { type: 'button', class: 'kc-b2 y', onclick: () => { done(); setTimeout(() => R && pullIt(n), 60); } }, `${n}회 더 뽑기`))));
  }
  // 영상 보기: 적룡이 부스터를 켜고 날개를 펴는 모습
  async function show() {
    if (busy || !T3) return; busy = true; skipNow = false; R.el.classList.add('kc-show'); R.win = true; fill(R.over, h('div', { class: 'kc-cap' }, h('b', null, '적룡'), h('i', null, '화면을 누르면 끝나요')));
    const go = (o, sp, p) => { cam({ ...WIN, ...o }, sp); set(p || {}); }; go({ az: 0.95, el: 0.1, hh: 3.4, y: 0.9 }, 9, { revTo: 0.7, powTo: 0.3 }); await wait(1500); snd('charge'); go({ az: -0.5, el: 0.06, hh: 2.6, y: 0.9 }, 2.2, { revTo: 1, powTo: 0.8 }); await wait(1500);
    snd('roar'); go({ az: 0.35, el: 0.16, hh: 6.6, y: 1.7 }, 5, { boost: true, revTo: 0.3, powTo: 1 }); await wait(2300); go({ az: 2.75, el: 0.24, hh: 6.4, y: 1.5 }, 1.8); await wait(2300); set({ boost: false }); await wait(60); set({ boost: true }); snd('roar'); go({ az: 0, el: 0.08, hh: 6.4, y: 1.8 }, 2.6); await wait(2300);
    if (!R) return; fill(R.over); R.win = false; R.el.classList.remove('kc-show'); set({ boost: false, powTo: 0, revTo: 0 }); cam(HOME, 5); busy = false; skipNow = false; draw();
  }
  return { open, close, isOpen: () => !!R, debug: () => ({ R, T3 }) };
})();
