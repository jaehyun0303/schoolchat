'use strict';
// 💬 디톡 팡팡 파티 채팅: 같은 파티(친선 전투 방 포함) 친구끼리만 보여요. 로비에서도 경기 중에도 쓸 수 있어요. 파티가 끝나면 사라져요 (서버: popgame.js의 say)
const PopChat = (() => {
  const QUICK = ['ㄱㄱ!', '잠깐만', '팡이 바꿀게', '같이 가자', '잘했어!', '한 판 더?'];
  let room = null, box = null, list = null, inp = null, pops = null, fab = null, open = false, game = false, news = 0, L = [], last = 0;
  const ok = (m) => !m.u || !S.blocked.has(m.u), mine = (m) => m.u === S.me.id;
  const line = (m, small) => (!m.u ? h('p', { class: 'sys' }, m.t) : h('p', { class: mine(m) ? 'me' : '' }, (small || !mine(m)) && h('b', null, m.n), h('span', null, m.t)));
  const btns = new Set(), badge = () => { for (const b of [...btns, fab]) { if (!b) continue; if (b !== fab && !b.isConnected && b.seen) { btns.delete(b); continue; } b.querySelector('em').textContent = news > 9 ? '9+' : news || ''; b.classList.toggle('new', news > 0); } };
  const btn = (cls = 'pop-sub') => { const b = h('button', { type: 'button', class: cls + ' pch-btn', 'aria-label': '파티 채팅', onclick: () => show(!open) }, '💬 채팅', h('em')); btns.add(b); requestAnimationFrame(() => { b.seen = true; badge(); }); return b; };
  function make() {
    if (box) return; list = h('div', { class: 'pch-l', role: 'log', 'aria-live': 'polite' }); inp = h('input', { type: 'text', maxlength: 120, placeholder: '파티에게 말하기', 'aria-label': '파티에게 말하기', autocomplete: 'off', enterkeyhint: 'send', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (inp.value.trim()) say(inp.value); else if (game) show(false); } if (e.key === 'Escape') show(false); } });
    box = h('section', { class: 'pch', hidden: true, 'aria-label': '파티 채팅' }, h('header', null, h('b', null, '💬 파티 채팅'), h('i'), h('button', { type: 'button', 'aria-label': '채팅 닫기', onclick: () => show(false) }, '✕')), list, h('div', { class: 'pch-q' }, QUICK.map((t) => h('button', { type: 'button', onclick: () => say(t) }, t))), h('form', { class: 'pch-in', onsubmit: (e) => { e.preventDefault(); say(inp.value); } }, inp, h('button', { type: 'submit' }, '보내기')));
    pops = h('div', { class: 'pch-pops', 'aria-hidden': 'true' }); fab = h('button', { type: 'button', class: 'pch-fab', hidden: true, 'aria-label': '파티 채팅', onclick: () => show(!open) }, '💬', h('em')); document.body.append(box, pops, fab); window.addEventListener('keydown', key);
  }
  function key(e) { if (e.key !== 'Enter' || e.isComposing || open || !room || /INPUT|TEXTAREA|BUTTON|SELECT/.test(e.target.tagName) || document.querySelector('.pop-modal')) return; e.preventDefault(); show(true); inp.focus(); }
  function say(t) { t = String(t).trim(); if (!t || !room) return; if (Date.now() - last < 350) return; last = Date.now(); if (!wsSend({ type: 'pop', a: 'say', t })) return toast('연결이 끊겼어요. 잠시 후 다시 해 주세요.'); inp.value = ''; if (game && !matchMedia('(pointer: coarse)').matches) inp.blur(); }
  function show(v) { if (!box) return; open = v && !!room; box.hidden = !open; if (open) { news = 0; badge(); pops.replaceChildren(); list.scrollTop = 1e9; if (!matchMedia('(pointer: coarse)').matches) inp.focus(); } else inp.blur(); }
  function paint() { if (!list) return; list.replaceChildren(...(L.length ? L.filter(ok).map((m) => line(m)) : [h('p', { class: 'sys' }, '아직 조용해요. 먼저 인사해 볼까요?')])); list.scrollTop = 1e9; }
  // 방 소식이 올 때마다 불러요. 방이 없으면(null) 깨끗이 치워요
  function set(r, inGame) {
    if (inGame !== undefined) game = inGame; if (!r) { room = null; L = []; news = 0; open = false; window.removeEventListener('keydown', key); for (const e of [box, pops, fab]) if (e) e.remove(); box = list = inp = pops = fab = null; btns.clear(); return; }
    make(); const nw = !room || room.code !== r.code; room = r; if (nw) { L = []; news = 0; paint(); } box.querySelector('header i').textContent = r.ps.length + '명'; box.classList.toggle('game', game); pops.classList.toggle('game', game); fab.classList.toggle('game', game); fab.hidden = !game; badge();
  }
  function on(d) {
    if (d.l) { L = d.l; if (box) paint(); return; } if (!room || !d.m || !ok(d.m)) return; const m = d.m, near = list.scrollHeight - list.scrollTop - list.clientHeight < 60; L.push(m); if (L.length > 60) L.shift(); if (L.length === 1) paint(); else { list.append(line(m)); if (near || mine(m)) list.scrollTop = 1e9; }
    if (open) return; if (m.u && !mine(m)) { news++; badge(); } if (!m.u && game) return; const p = line(m, true); pops.append(p); while (pops.children.length > 3) pops.firstChild.remove(); setTimeout(() => { p.classList.add('off'); setTimeout(() => p.remove(), 350); }, 5000);
  }
  return { set, on, btn, show, debug: () => ({ L, news, open, game }) };
})();
