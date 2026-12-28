'use strict';
// 🔒 디톡 잠금: 비밀번호 4자리로 화면을 잠가서, 내 기기를 잠깐 본 사람이 대화를 못 보게 해요.
// 비밀번호는 이 기기에만 알아볼 수 없게 바꿔서 저장하고, 서버로 보내지 않아요.
const DLock = (() => {
  let box = null, left = 0, typed = '', tries = 0, until = 0, tm = 0;
  const key = () => 'lock:' + (S.me ? S.me.id : ''), get = () => { try { return JSON.parse(localStorage.getItem(key())) || null; } catch { return null; } }, put = (v) => { try { if (v) localStorage.setItem(key(), JSON.stringify(v)); else localStorage.removeItem(key()); } catch { toast('이 브라우저에서는 저장할 수 없어요.'); } };
  const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), hash = async (pin, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 200000, salt: new TextEncoder().encode(salt) }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']), 256));
  // 풀어 둔 시각을 적어 둬요. 닫았던 탭을 방문기록에서 다시 열어도, 정한 시간이 지났으면 잠겨 있어요
  const on = () => !!box, seen = () => { try { sessionStorage.setItem('lock-ok', String(Date.now())); } catch { /* 무시 */ } };
  let last = Date.now(), esc = 0;
  function pad(title, sub, enter, foot) {
    const dots = h('div', { class: 'lk-dots', 'aria-hidden': 'true' }), say = h('p', { class: 'lk-say', role: 'status' }, sub), el2 = h('div', { class: 'lk', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }); let v = '', busy = false;
    const show = () => fill(dots, [0, 1, 2, 3].map((i) => h('i', { class: i < v.length ? 'on' : '' }))); const push = async (k) => { if (busy) return; if (k === '←') { v = v.slice(0, -1); return show(); } if (v.length >= 4) return; v += k; show(); if (v.length < 4) return; busy = true; const pin = v; await new Promise((r) => setTimeout(r, 90)); const msg = await enter(pin); busy = false; v = ''; show(); if (msg) { say.textContent = msg; el2.classList.remove('no'); void el2.offsetWidth; el2.classList.add('no'); } };
    el2.addEventListener('keydown', (e) => { e.stopPropagation(); if (/^[0-9]$/.test(e.key)) push(e.key); else if (e.key === 'Backspace') push('←'); }); show();
    fill(el2, h('div', { class: 'lk-in' }, h('div', { class: 'lk-ic' }, '🔒'), h('h2', null, title), say, dots, h('div', { class: 'lk-pad' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '←'].map((k) => (k ? h('button', { type: 'button', 'aria-label': k === '←' ? '지우기' : k, onclick: () => push(k) }, k) : h('span')))), foot)); return { el: el2, say };
  }
  function hide(v) { document.documentElement.classList.toggle('locked', v); }
  function lock() {
    const c = get(); if (!c || box || !S.me) return; hide(true); try { sessionStorage.removeItem('lock-ok'); } catch { /* 무시 */ } document.querySelectorAll('.inapp').forEach((x) => x.remove());
    const p = pad('디톡이 잠겨 있어요', '비밀번호 4자리를 눌러 주세요', async (pin) => { if (Date.now() < until) return `${Math.ceil((until - Date.now()) / 1000)}초 뒤에 다시 해 주세요`; if (await hash(pin, c.salt) === c.hash) { tries = 0; open(); return ''; } tries++; if (tries >= 5) { tries = 0; until = Date.now() + 30000; return '5번 틀렸어요. 30초 뒤에 다시 해 주세요'; } return `비밀번호가 달라요 (${tries}/5)`; }, h('button', { type: 'button', class: 'lk-lost', onclick: async () => { if (!confirm('로그아웃한 다음, 디톡 비밀번호로 다시 들어오면 잠금이 풀려요. 로그아웃할까요?')) return; await logout(); } }, '비밀번호를 잊었어요'));
    box = p.el; document.body.append(box); box.focus(); updateTitle(); reportFocus();
  }
  function open() { if (box) box.remove(); box = null; last = Date.now(); hide(false); seen(); updateTitle(); reportFocus(); if (S.active) markRead(S.active); }
  // 화면을 떠났다가 정한 시간보다 늦게 돌아오면 잠가요. '바로'는 떠나는 순간 가려서, 앱 목록 화면에도 대화가 안 보여요
  function vis() { const c = get(); if (!c || !S.me) return; if (document.hidden) { left = Date.now(); if (!c.after) lock(); } else if (left && Date.now() - left >= c.after * 60000) lock(); }
  document.addEventListener('visibilitychange', vis);
  // 뒤로 가기로 되살아난 화면도 다시 확인해요
  window.addEventListener('pageshow', (e) => { if (e.persisted && S.me) boot(); });
  const quick = () => (get() ? lock() : panel());
  // 나가기 키: 잠근 다음 디톡을 닫아요. 브라우저가 탭을 못 닫게 하면 빈 화면으로 나가요. 다시 들어오면 비밀번호부터 물어봐요
  const KEYS = [['Backquote', '` (1 왼쪽)'], ['F2', 'F2'], ['F9', 'F9'], ['', '안 써요']], bye = (c) => c.exit ?? 'Backquote';
  function leave() { lock(); window.close(); location.href = 'about:blank'; }
  window.addEventListener('keydown', (e) => { if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !S.me) return; const c = get(); if (!c || !bye(c) || e.code !== bye(c)) return; e.preventDefault(); e.stopImmediatePropagation(); leave(); }, true);
  // Esc를 빠르게 두 번 누르면 어디서든 바로 잠겨요
  window.addEventListener('keydown', (e) => { last = Date.now(); if (e.key !== 'Escape' || e.repeat || box || !S.me || !get()) return; if (last - esc < 500) { esc = 0; e.preventDefault(); e.stopImmediatePropagation(); lock(); } else esc = last; }, true);
  for (const t of ['pointerdown', 'pointermove', 'wheel']) window.addEventListener(t, () => { last = Date.now(); }, { capture: true, passive: true });
  // 켜 둔 채 자리를 비우면 잠가요. 쓰고 있는 동안에는 풀어 둔 시각을 새로 적어요
  setInterval(() => { const c = get(); if (!c || !S.me || box) return; const idle = c.idle ?? 5; if (idle && Date.now() - last > idle * 60000) return lock(); if (!document.hidden) seen(); }, 5000);
  function boot() { const c = get(); if (!c) return; let ok = false; try { ok = c.after > 0 && Date.now() - Number(sessionStorage.getItem('lock-ok') || 0) < c.after * 60000; } catch { /* 무시 */ } if (!ok) lock(); }
  function ask(title, sub, enter) { const p = pad(title, sub, enter, h('button', { type: 'button', class: 'lk-lost', onclick: () => p.el.remove() }, '그만두기')); document.body.append(p.el); p.el.focus(); return p; }
  function make() { let first = ''; const p = ask('새 비밀번호', '4자리를 정해 주세요', async (pin) => { if (!first) { first = pin; return '한 번 더 눌러 주세요'; } if (first !== pin) { first = ''; return '서로 달라요. 처음부터 다시 정해 주세요'; } const salt = hex(crypto.getRandomValues(new Uint8Array(16))), o = get() || {}; put({ salt, hash: await hash(pin, salt), after: o.after ?? 0, idle: o.idle ?? 5, exit: bye(o) }); seen(); p.el.remove(); toast('🔒 화면 잠금을 켰어요!'); renderSide(); panel(); return ''; }); }
  function sure(fn) { const c = get(), p = ask('비밀번호 확인', '지금 비밀번호를 눌러 주세요', async (pin) => { if (Date.now() < until) return `${Math.ceil((until - Date.now()) / 1000)}초 뒤에 다시 해 주세요`; if (await hash(pin, c.salt) !== c.hash) { if (++tries >= 5) { tries = 0; until = Date.now() + 30000; } return '비밀번호가 달라요'; } tries = 0; p.el.remove(); fn(); return ''; }); }
  const quiet = () => { try { return localStorage.getItem('push-hide') === '1'; } catch { return false; } };
  async function setQuiet(v) { try { const s = await currentSub(); if (s) await api('/api/push/hide', { endpoint: s.endpoint, hide: v }); try { localStorage.setItem('push-hide', v ? '1' : '0'); } catch { /* 무시 */ } toast(v ? '이제 알림에 보낸 사람과 내용이 안 나와요' : '알림에 내용이 다시 나와요'); } catch (e) { toast(e.message); } panel(); }
  function panel() { openSheet('🔒 화면 잠금', () => { const c = get(); return [h('p', { class: 'lk-p' }, '방문기록이나 즐겨찾기로 디톡을 열어도 비밀번호 화면이 먼저 나와서, 대화가 안 보여요.'), c ? [h('button', { type: 'button', class: 'btn-install', onclick: () => { closeSheet(); lock(); } }, '지금 잠그기'), h('div', { class: 'lab' }, '언제 잠글까요?'), h('div', { class: 'lk-seg' }, [[0, '나가면 바로'], [1, '1분 뒤'], [5, '5분 뒤']].map(([v, t]) => h('button', { type: 'button', class: c.after === v ? 'on' : '', 'aria-pressed': String(c.after === v), onclick: () => { put({ ...c, after: v }); panel(); } }, t))), h('div', { class: 'lab' }, '가만히 두면 잠글까요?'), h('div', { class: 'lk-seg' }, [[1, '1분 뒤'], [5, '5분 뒤'], [0, '안 잠가요']].map(([v, t]) => h('button', { type: 'button', class: (c.idle ?? 5) === v ? 'on' : '', 'aria-pressed': String((c.idle ?? 5) === v), onclick: () => { put({ ...c, idle: v }); panel(); } }, t))), h('p', { class: 'lk-p' }, '바로 잠그려면 대화 위쪽 🔒을 누르거나, 키보드에서 Esc를 빠르게 두 번 눌러요.'), h('div', { class: 'lab' }, '디톡을 바로 닫는 키 (키보드가 있을 때)'), h('div', { class: 'lk-seg' }, KEYS.map(([v, t]) => h('button', { type: 'button', class: bye(c) === v ? 'on' : '', 'aria-pressed': String(bye(c) === v), onclick: () => { put({ ...c, exit: v }); panel(); } }, t))), h('p', { class: 'lk-p' }, '누르면 잠기면서 디톡이 닫히고 빈 화면이 돼요. 하던 게임도 끝나요. 방문기록은 그대로 남지만, 다시 열면 비밀번호부터 물어봐요.'), h('button', { type: 'button', class: 'btn-line btn-notes', onclick: () => sure(make) }, '비밀번호 바꾸기'), h('button', { type: 'button', class: 'btn-line btn-notes', onclick: () => sure(() => { put(null); toast('잠금을 껐어요'); renderSide(); panel(); }) }, '잠금 끄기')] : h('button', { type: 'button', class: 'btn-install', onclick: make }, '비밀번호 정하고 켜기'),
    h('label', { class: 'lk-chk' }, h('input', { type: 'checkbox', checked: quiet(), onchange: (e) => setQuiet(e.target.checked) }), h('span', null, h('b', null, '알림 내용 숨기기'), h('i', null, '알림에 "새 메시지가 왔어요"만 나오고, 누가 뭐라고 했는지는 안 보여요'))), h('p', { class: 'lk-p' }, '무섭거나 이상한 메시지를 받았을 때는 숨기지 말고, 믿을 수 있는 어른에게 꼭 보여 주세요.')]; }); }
  const clear = () => { put(null); if (box) box.remove(); box = null; hide(false); };
  return { on, quick, lock, boot, panel, quiet, clear, has: () => !!get() };
})();
