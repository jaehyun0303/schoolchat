'use strict';
// 링크·유튜브 플레이어, 스티커, 공감(이모지 반응) — app.js의 h, svg, S, el, wsSend, toast 등을 같이 써요.

// ================= 링크 =================
const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
function trimUrl(u) {
  // 문장 끝 마침표나 닫는 괄호는 주소에서 빼요
  for (;;) {
    const last = u[u.length - 1];
    if (/[.,!?;:'"’”]/.test(last)) { u = u.slice(0, -1); continue; }
    if (last === ')' && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) { u = u.slice(0, -1); continue; }
    return u;
  }
}
function findUrls(text) {
  const out = [];
  for (const m of text.matchAll(URL_RE)) { const u = trimUrl(m[0]); if (u.length > 10) out.push({ at: m.index, url: u }); }
  return out;
}
function ytOf(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = /^\/(shorts|embed|live|v)\/([\w-]+)/.exec(u.pathname); if (m) id = m[2]; }
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  return { id, start: m ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0, shorts: u.pathname.startsWith('/shorts/') };
}
function appendHl(node, text, q) {
  if (!q) { node.append(text); return; }
  const lower = text.toLowerCase();
  let i = 0;
  for (;;) {
    const j = lower.indexOf(q, i);
    if (j < 0) break;
    node.append(text.slice(i, j), h('mark', null, text.slice(j, j + q.length)));
    i = j + q.length;
  }
  node.append(text.slice(i));
}
// 메시지 글자 안의 주소를 눌러서 열 수 있게 (유튜브는 디톡 안에서 재생)
function richText(node, text, q) {
  let i = 0;
  for (const { at, url } of findUrls(text)) {
    appendHl(node, text.slice(i, at), q);
    const a = h('a', { class: 'lnk', href: url, target: '_blank', rel: 'noopener noreferrer' });
    appendHl(a, url, q);
    a.addEventListener('click', (e) => openLink(e, url));
    node.append(a);
    i = at + url.length;
  }
  appendHl(node, text.slice(i), q);
}
function openLink(e, url) {
  const yt = ytOf(url);
  if (yt) { e.preventDefault(); e.stopPropagation(); openYouTube(yt, LP.get(url)?.title || ''); }
}

const LP = new Map();      // url -> 미리보기 데이터
const LPwait = new Map();  // url -> Promise
function fetchPreview(url) {
  if (LP.has(url)) return Promise.resolve(LP.get(url));
  if (!LPwait.has(url)) {
    LPwait.set(url, fetch('/api/link-preview?url=' + encodeURIComponent(url), { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((d) => { LPwait.delete(url); if (d) LP.set(url, d); return d; }));
  }
  return LPwait.get(url);
}
const PLAY = '<path d="M8 5.5v13l11-6.5z" fill="#fff" stroke="none"/>';
// 인스타그램 게시물·릴스 주소 → { kind, id }
function igOf(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!/^(www\.|m\.)?instagram\.com$/.test(u.hostname)) return null;
  const m = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{5,40})/.exec(u.pathname);
  if (!m) return null;
  return { kind: m[1] === 'reels' ? 'reel' : m[1], id: m[2] };
}
function linkCard(m) {
  if (!m.text || m.deleted) return null;
  const first = findUrls(m.text)[0];
  if (!first) return null;
  const url = first.url;
  const yt = ytOf(url);
  const keepBottom = () => { const b = el.msgs; if (b.scrollHeight - b.scrollTop - b.clientHeight < 260) b.scrollTop = b.scrollHeight; };
  const ig = !yt && igOf(url);
  if (ig) {
    const t0 = LP.get(url)?.title;
    const title = h('b', null, (t0 && !/^instagram$/i.test(t0.trim()) && t0) || (ig.kind === 'reel' ? 'Instagram 릴스' : 'Instagram 게시물'));
    const card = h('button', { type: 'button', class: 'igc', 'aria-label': '인스타그램 게시물 보기', onclick: () => openInstagram(ig, url) },
      h('span', { class: 'igc-logo' }, svg(IG_ICON, 22, '#fff', 2)),
      h('span', { class: 'ytc-m' }, title, h('i', null, 'Instagram · 눌러서 디톡에서 보기')));
    if (!LP.has(url)) fetchPreview(url).then((d) => { if (d && d.title && !/^instagram$/i.test(d.title.trim())) title.textContent = d.title; });
    return card;
  }
  if (yt) {
    const title = h('b', null, LP.get(url)?.title || 'YouTube 영상');
    const by = h('i', null, LP.get(url)?.author ? LP.get(url).author + ' · YouTube' : 'YouTube · 눌러서 디톡에서 보기');
    const img = h('img', { src: `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg`, alt: '', loading: 'lazy' });
    img.addEventListener('load', keepBottom);
    const card = h('button', { type: 'button', class: 'ytc', 'aria-label': '유튜브 영상 재생', onclick: () => openYouTube(yt, LP.get(url)?.title || '') },
      h('span', { class: 'ytc-th' }, img, h('span', { class: 'ytc-play' }, svg(PLAY, 26, '#fff', 0))),
      h('span', { class: 'ytc-m' }, title, by));
    if (!LP.has(url)) fetchPreview(url).then((d) => {
      if (!d) return;
      if (d.title) title.textContent = d.title;
      if (d.author) by.textContent = d.author + ' · YouTube';
    });
    return card;
  }
  const box = h('div', { class: 'lkc-w' });
  const draw = (d) => {
    if (!d || (!d.title && !d.desc)) return;
    fill(box, h('a', { class: 'lkc', href: url, target: '_blank', rel: 'noopener noreferrer' },
      h('span', { class: 'lkc-site' }, svg('<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>', 14, 'currentColor', 2), d.site || ''),
      d.title && h('b', null, d.title), d.desc && h('span', { class: 'lkc-d' }, d.desc)));
    keepBottom();
  };
  if (LP.has(url)) draw(LP.get(url)); else fetchPreview(url).then(draw);
  return box;
}

// ----- 디톡 안 유튜브 플레이어 (크게 보기 ↔ 작게 띄워 놓고 채팅) -----
const YT = { box: null, frame: null };
function openYouTube(yt, title) {
  openPlayer({
    src: `https://www.youtube-nocookie.com/embed/${yt.id}?autoplay=1&playsinline=1&rel=0&modestbranding=1` + (yt.start ? '&start=' + yt.start : ''),
    title: title || 'YouTube', ext: `https://www.youtube.com/watch?v=${yt.id}` + (yt.start ? '&t=' + yt.start + 's' : ''), site: '유튜브', tall: yt.shorts
  });
}
const IG_ICON = '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6" fill="currentColor"/>';
// 인스타그램 공개 게시물은 인스타가 허락한 '퍼가기(embed)' 화면으로 디톡 안에서 볼 수 있어요
function openInstagram(ig, url) {
  openPlayer({ src: `https://www.instagram.com/${ig.kind}/${ig.id}/embed/captioned/`, title: ig.kind === 'reel' ? 'Instagram 릴스' : 'Instagram 게시물',
    ext: url || `https://www.instagram.com/${ig.kind}/${ig.id}/`, site: '인스타그램', tall: true, ig: true });
}
function openPlayer({ src, title, ext, site, tall, ig }) {
  closeYouTube();
  if (window.DtalkYouTube) DtalkYouTube.close(); // 소리가 두 개 나지 않게
  YT.frame = h('iframe', { src, title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '',
    referrerpolicy: 'strict-origin-when-cross-origin' });
  const watchUrl = ext;
  const miniBtn = h('button', { type: 'button', class: 'yt-b', 'aria-label': '작게 보기', title: '작게 띄워 놓고 채팅하기', onclick: () => setYtMini(!YT.box.classList.contains('mini')) },
    svg('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"/>', 18, 'currentColor', 2));
  YT.mini = miniBtn;
  const head = h('div', { class: 'yt-h' },
    ig ? h('span', { class: 'yt-logo ig' }, svg(IG_ICON, 13, '#fff', 2.2)) : h('span', { class: 'yt-logo' }, svg(PLAY, 12, '#fff', 0)),
    h('b', { class: 'yt-t' }, title),
    miniBtn,
    h('a', { class: 'yt-b', href: watchUrl, target: '_blank', rel: 'noopener noreferrer', 'aria-label': site + '에서 열기', title: site + '에서 열기',
      onclick: () => setTimeout(closeYouTube, 100) },
      svg('<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 18, 'currentColor', 2)),
    h('button', { type: 'button', class: 'yt-b', 'aria-label': '닫기', title: '닫기', onclick: closeYouTube }, svg(IC.close, 18, 'currentColor', 2.2)));
  const panel = h('div', { class: 'yt-p' + (tall ? ' tall' : '') + (ig ? ' igp' : ''), role: 'dialog', 'aria-label': site + ' 보기' }, head, h('div', { class: 'yt-v' }, YT.frame));
  YT.box = h('div', { class: 'yt', onmousedown: (e) => { if (e.target === YT.box) setYtMini(true); } }, panel);
  YT.box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !YT.box.classList.contains('mini')) setYtMini(true); });
  document.body.append(YT.box);
  miniBtn.focus();
}
function setYtMini(on) {
  if (!YT.box) return;
  YT.box.classList.toggle('mini', on);
  YT.mini.setAttribute('aria-label', on ? '크게 보기' : '작게 보기');
  YT.mini.title = on ? '크게 보기' : '작게 띄워 놓고 채팅하기';
}
function closeYouTube() { if (YT.box) { YT.box.remove(); YT.box = null; YT.frame = null; } }

// ================= 공감 =================
const QUICK_RX = ['❤️', '👍', '😂', '😮', '😢', '🔥'];
function react(m, emoji) {
  if (!wsSend({ type: 'react', convId: m.convId, id: m.id, emoji })) toast('연결이 끊겨서 공감할 수 없어요.');
}
function reactRow(m) {
  if (!m.reactions || m.deleted) return null;
  const chips = Object.entries(m.reactions).map(([e, ids]) => {
    const mine = ids.includes(S.me.id);
    const names = ids.map((u) => (u === S.me.id ? '나' : user(u).nickname)).join(', ');
    return h('button', { type: 'button', class: 'rx-c' + (mine ? ' mine' : ''), title: names, 'aria-pressed': String(mine),
      'aria-label': `${e} ${ids.length}명 (${names})`, onclick: () => react(m, e) }, h('span', { class: 'rx-e' }, e), String(ids.length));
  });
  return h('div', { class: 'rx' }, chips);
}
function reactPicker(m) {
  openSheet('공감 고르기', () => h('div', { class: 'rx-grid' },
    EMOJIS.map((e) => h('button', { type: 'button', 'aria-label': e, onclick: () => { closeSheet(); react(m, e); } }, e))), 'sheet-sm');
}
// 메시지 메뉴 맨 위의 빠른 공감 줄
function quickReactBar(m) {
  return h('div', { class: 'mm-rx', role: 'group', 'aria-label': '공감' },
    QUICK_RX.map((e) => h('button', { type: 'button', class: (m.reactions?.[e] || []).includes(S.me.id) ? 'on' : '', 'aria-label': e + ' 공감', onclick: () => react(m, e) }, e)),
    h('button', { type: 'button', class: 'more', 'aria-label': '다른 이모지로 공감', onclick: () => reactPicker(m) }, '＋'));
}

// ================= 스티커 =================
const STK = { builtin: [], mine: [], loaded: false, tab: 'builtin', manage: false };
async function loadStickers(force) {
  if (STK.loaded && !force) return;
  try { const d = await api('/api/stickers'); STK.builtin = d.builtin; STK.mine = d.mine; STK.loaded = true; } catch (e) { toast(e.message); }
}
const isBuiltin = (id) => /^b\d\d$/.test(id);
const inMine = (id) => STK.mine.some((s) => s.id === id);

function stickerGrid(onPick, opts = {}) {
  const tabs = h('div', { class: 'stk-tabs', role: 'tablist' },
    [['builtin', '기본'], ['mine', '내 스티커']].map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(STK.tab === k),
      class: STK.tab === k ? 'act' : '', onclick: () => { STK.tab = k; STK.manage = false; opts.redraw(); } }, label)),
    STK.tab === 'mine' && STK.mine.length > 0 && h('button', { type: 'button', class: 'stk-man' + (STK.manage ? ' act' : ''), onclick: () => { STK.manage = !STK.manage; opts.redraw(); } }, STK.manage ? '완료' : '정리'));
  const list = STK.tab === 'builtin' ? STK.builtin : STK.mine;
  const tiles = list.map((s) => h('div', { class: 'stk-t' },
    h('button', { type: 'button', class: 'stk-pick', 'aria-label': '스티커 고르기', onclick: () => (STK.manage ? null : onPick(s)) }, h('img', { src: s.url, alt: '스티커', loading: 'lazy', draggable: 'false' })),
    STK.manage && h('button', { type: 'button', class: 'stk-x', 'aria-label': '보관함에서 빼기', onclick: async () => {
      try { await api(`/api/stickers/${s.id}/remove`, {}); STK.mine = STK.mine.filter((x) => x.id !== s.id); opts.redraw(); } catch (e) { toast(e.message); }
    } }, '×')));
  const make = STK.tab === 'mine' && !STK.manage && h('button', { type: 'button', class: 'stk-t stk-new', onclick: () => openStickerMaker(opts.afterMake) },
    svg(IC.plus, 26, '#4F46E5', 2.4), h('span', null, '만들기'));
  const empty = STK.tab === 'mine' && !STK.mine.length && h('p', { class: 'stk-empty' }, '사진을 오리거나 글자로 나만의 스티커를 만들어 보세요. 친구가 보낸 스티커도 메뉴에서 저장할 수 있어요.');
  return [tabs, h('div', { class: 'stk-g' }, make, tiles), empty];
}

// 입력창 옆 스티커 버튼 → 바로 보내기
function toggleStickerPop(e) {
  e && e.stopPropagation();
  const pop = el.stkPop;
  if (!pop.hidden) { pop.hidden = true; return; }
  el.emoPop.hidden = true;
  pop.hidden = false;
  const draw = () => fill(pop, stickerGrid(sendSticker, { redraw: draw, afterMake: () => { STK.tab = 'mine'; setTimeout(() => { pop.hidden = false; draw(); }); } }));
  fill(pop, h('div', { class: 'stk-empty' }, '불러오는 중…'));
  loadStickers().then(draw);
}
function sendSticker(s) {
  if (!S.active) return;
  const replyTo = S.reply && S.reply.convId === S.active ? S.reply.id : undefined;
  if (!wsSend({ type: 'send', convId: S.active, sticker: s.id, replyTo })) return toast('연결이 끊겨서 보낼 수 없어요.');
  clearReply();
  el.stkPop.hidden = true;
}
document.addEventListener('click', () => { if (el.stkPop) el.stkPop.hidden = true; });

async function saveSticker(id) {
  try { await api(`/api/stickers/${id}/save`, {}); await loadStickers(true); toast('내 스티커에 저장했어요.'); } catch (e) { toast(e.message); }
}

function stickerMsg(m) {
  const img = h('img', { src: m.sticker.url, alt: '스티커', loading: 'lazy', draggable: 'false' });
  img.addEventListener('load', () => { const b = el.msgs; if (b.scrollHeight - b.scrollTop - b.clientHeight < 240) b.scrollTop = b.scrollHeight; });
  return h('div', { class: 'b stk-msg' }, img);
}

// 메시지 말풍선 위에 붙은 스티커들
function withStuck(body, m) {
  if (!m.stuck || !m.stuck.length) return body;
  const wrap = h('div', { class: 'bx' }, body);
  const authorId = m.userId;
  for (const s of m.stuck) {
    const can = s.userId === S.me.id || authorId === S.me.id;
    const who = s.userId === S.me.id ? '나' : user(s.userId).nickname;
    const img = h('img', { src: s.url, alt: '', draggable: 'false' });
    const node = h(can ? 'button' : 'span', { class: 'stuck', title: who + '님이 붙인 스티커' + (can ? ' · 눌러서 떼기' : ''),
      'aria-label': who + '님이 붙인 스티커' + (can ? ', 떼기' : ''), style: `left:${s.x}%;top:${s.y}%;--r:${s.rot}deg` }, img);
    if (can) {
      node.type = 'button';
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm('이 스티커를 뗄까요?')) wsSend({ type: 'unstick', convId: m.convId, id: m.id, sid: s.id });
      });
    }
    wrap.append(node);
  }
  return wrap;
}

// 메시지에 스티커 붙이기: 고른 뒤 끌어서 위치를 정하고 돌려서 붙여요
function openStickOn(m, preset) {
  const real = el.msgs.querySelector(`[data-mid="${m.id}"] .bw .b`);
  const w = real ? Math.ceil(real.getBoundingClientRect().width) + 2 : 240;
  let pick = preset || null;
  const pos = { x: 85, y: 15, rot: -8 };
  openSheet('스티커 붙이기', () => {
    if (!pick) return stickerGrid((s) => { pick = s; refreshSheet(true); }, { redraw: () => refreshSheet(true), afterMake: (s) => openStickOn(m, s) });
    const mine = m.userId === S.me.id;
    let bub;
    if (m.sticker) bub = h('div', { class: 'b stk-msg' }, h('img', { src: m.sticker.url, alt: '' }));
    else if (m.image) bub = h('div', { class: 'b img' }, h('img', { src: m.image, alt: '' }));
    else if (m.file) bub = h('div', { class: 'b' }, '📎 ' + m.file.name);
    else bub = h('div', { class: 'b' }, m.text);
    bub.style.cssText = `width:${w}px;max-width:100%`;
    const others = (m.stuck || []).map((s) => h('span', { class: 'stuck', style: `left:${s.x}%;top:${s.y}%;--r:${s.rot}deg` }, h('img', { src: s.url, alt: '' })));
    const ghost = h('span', { class: 'stuck ghost', style: `left:${pos.x}%;top:${pos.y}%;--r:${pos.rot}deg` }, h('img', { src: pick.url, alt: '붙일 스티커', draggable: 'false' }));
    const area = h('div', { class: 'bx' }, bub, others, ghost);
    const place = (e) => {
      const r = bub.getBoundingClientRect();
      pos.x = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      pos.y = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      ghost.style.left = pos.x + '%'; ghost.style.top = pos.y + '%';
    };
    let drag = false;
    area.addEventListener('pointerdown', (e) => { drag = true; area.setPointerCapture(e.pointerId); place(e); e.preventDefault(); });
    area.addEventListener('pointermove', (e) => { if (drag) place(e); });
    area.addEventListener('pointerup', () => { drag = false; });
    const rot = h('input', { type: 'range', min: -30, max: 30, value: pos.rot, 'aria-label': '스티커 기울기' });
    rot.addEventListener('input', () => { pos.rot = +rot.value; ghost.style.setProperty('--r', pos.rot + 'deg'); });
    return [
      h('p', { class: 'stk-hint' }, '스티커를 끌어서 붙일 곳을 정하세요.'),
      h('div', { class: 'stk-stage m' + (mine ? ' me' : '') }, area),
      h('label', { class: 'stk-rot' }, '기울기', rot),
      h('div', { class: 'stk-act' },
        h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => { pick = null; refreshSheet(true); } }, '다른 스티커'),
        h('button', { type: 'button', class: 'btn-sm', onclick: () => {
          if (wsSend({ type: 'stick', convId: m.convId, id: m.id, sticker: pick.id, x: Math.round(pos.x * 10) / 10, y: Math.round(pos.y * 10) / 10, rot: pos.rot })) closeSheet();
          else toast('연결이 끊겨서 붙일 수 없어요.');
        } }, '붙이기'))
    ];
  }, 'sheet-stk');
  if (S.sheet) S.sheet.static = true;
  loadStickers().then(() => refreshSheet(true));
}

// ----- 스티커 만들기 -----
const SZ = 320;
function openStickerMaker(after) {
  const st = { mode: 'photo', img: null, shape: 'circle', outline: true, text: '', color: '#4F46E5', zoom: 1, px: 0, py: 0, path: null, drawing: false,
    tstyle: 'pop', busy: false };
  const cv = h('canvas', { width: SZ, height: SZ, class: 'mk-cv', 'aria-label': '스티커 미리보기' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  file.addEventListener('change', () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) return toast('사진 파일만 쓸 수 있어요.');
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => { st.img = im; st.zoom = 1; st.px = st.py = 0; st.path = null; refreshSheet(true); };
    im.onerror = () => toast('사진을 열 수 없어요.');
    im.src = url;
  });

  // 사진을 칸(정사각형) 안에 놓는 위치
  const fitRect = (inner, cover) => {
    const im = st.img, s = (cover ? Math.max : Math.min)(inner / im.width, inner / im.height) * st.zoom;
    const w = im.width * s, hh = im.height * s;
    return { x: (SZ - w) / 2 + st.px, y: (SZ - hh) / 2 + st.py, w, h: hh };
  };
  const shapePath = (ctx, pad) => {
    const a = pad, b = SZ - pad;
    ctx.beginPath();
    if (st.shape === 'circle') ctx.arc(SZ / 2, SZ / 2, (b - a) / 2, 0, Math.PI * 2);
    else if (st.shape === 'round') ctx.roundRect(a, a, b - a, b - a, 48);
    else ctx.rect(0, 0, SZ, SZ);
  };
  function layer(final) {
    // 1) 오려낸 사진 한 장
    const L = document.createElement('canvas'); L.width = L.height = SZ;
    const c = L.getContext('2d');
    const pad = st.outline ? 16 : 4;
    if (st.mode === 'photo' && st.img) {
      if (st.shape === 'cut') {
        const r = fitRect(SZ - 2 * pad, false);
        if (st.path && st.path.length > 2 && !st.drawing) {
          // 오린 모양만 남기고, 그 부분이 칸에 꽉 차게 키워요
          const T = document.createElement('canvas'); T.width = T.height = SZ;
          const t = T.getContext('2d');
          t.beginPath(); st.path.forEach(([x, y], i) => (i ? t.lineTo(x, y) : t.moveTo(x, y))); t.closePath(); t.clip();
          t.drawImage(st.img, r.x, r.y, r.w, r.h);
          const xs = st.path.map((p) => p[0]), ys = st.path.map((p) => p[1]);
          const bx = Math.max(0, Math.min(...xs)), by = Math.max(0, Math.min(...ys));
          const bw = Math.min(SZ, Math.max(...xs)) - bx, bh = Math.min(SZ, Math.max(...ys)) - by;
          if (bw > 4 && bh > 4) {
            const s = Math.min((SZ - 2 * pad) / bw, (SZ - 2 * pad) / bh);
            c.drawImage(T, bx, by, bw, bh, (SZ - bw * s) / 2, (SZ - bh * s) / 2, bw * s, bh * s);
          }
        } else if (!final) c.drawImage(st.img, r.x, r.y, r.w, r.h);
      } else {
        const r = fitRect(SZ - 2 * pad, st.shape !== 'orig');
        c.save();
        if (st.shape !== 'orig') { shapePath(c, pad); c.clip(); }
        c.drawImage(st.img, r.x, r.y, r.w, r.h);
        c.restore();
      }
    }
    // 2) 글자
    const txt = st.text.trim();
    if (txt) {
      const big = st.mode === 'text';
      let size = big ? 120 : 52;
      c.font = `900 ${size}px 'Pretendard','Apple SD Gothic Neo','Noto Sans KR',sans-serif`;
      const lines = big ? txt.split('\n').slice(0, 3) : [txt.split('\n')[0]];
      const maxW = SZ - (big ? 56 : 36);
      while (size > 18 && Math.max(...lines.map((l) => c.measureText(l).width)) > maxW) { size -= 4; c.font = `900 ${size}px 'Pretendard','Apple SD Gothic Neo','Noto Sans KR',sans-serif`; }
      if (big) size = Math.min(size, Math.floor((SZ - (st.tstyle === 'bubble' ? 150 : 80)) / lines.length / 1.15));
      c.font = `900 ${size}px 'Pretendard','Apple SD Gothic Neo','Noto Sans KR',sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      const lh = size * 1.15;
      const y0 = big ? SZ / 2 - ((lines.length - 1) * lh) / 2 : SZ - pad - size * 0.7;
      if (big && st.tstyle === 'bubble') {
        const w = Math.min(SZ - 2 * pad - 6, Math.max(...lines.map((l) => c.measureText(l).width)) + 56), hh = lines.length * lh + 40;
        const cy = SZ / 2 - 16;
        c.fillStyle = st.color; c.strokeStyle = '#1F2937'; c.lineWidth = 6;
        c.beginPath(); c.roundRect((SZ - w) / 2, cy - hh / 2, w, hh, 32); c.moveTo(SZ / 2 - 20, cy + hh / 2 - 2);
        c.lineTo(SZ / 2 - 34, cy + hh / 2 + 30); c.lineTo(SZ / 2 + 8, cy + hh / 2 - 2); c.fill(); c.stroke();
        c.fillStyle = '#fff';
        lines.forEach((l, i) => c.fillText(l, SZ / 2, cy - ((lines.length - 1) * lh) / 2 + i * lh));
      } else {
        lines.forEach((l, i) => {
          const y = y0 + i * lh;
          c.strokeStyle = '#1F2937'; c.lineWidth = Math.max(4, size / 9) + 4; c.strokeText(l, SZ / 2, y);
          c.fillStyle = st.color; c.fillText(l, SZ / 2, y);
        });
      }
    }
    if (!st.outline) return L;
    // 3) 하얀 테두리: 모양을 여러 방향으로 살짝 밀어서 하얗게 칠해요
    const W = document.createElement('canvas'); W.width = W.height = SZ;
    const w = W.getContext('2d');
    w.drawImage(L, 0, 0); w.globalCompositeOperation = 'source-in'; w.fillStyle = '#fff'; w.fillRect(0, 0, SZ, SZ);
    const O = document.createElement('canvas'); O.width = O.height = SZ;
    const o = O.getContext('2d');
    o.shadowColor = 'rgba(20,22,31,.25)'; o.shadowBlur = 6; o.shadowOffsetY = 2;
    for (let a = 0; a < 24; a++) o.drawImage(W, Math.cos((a / 24) * Math.PI * 2) * 9, Math.sin((a / 24) * Math.PI * 2) * 9);
    o.shadowColor = 'transparent';
    o.drawImage(L, 0, 0);
    return O;
  }
  const paint = () => {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, SZ, SZ);
    c.drawImage(layer(false), 0, 0);
    if (st.mode === 'photo' && st.shape === 'cut' && st.img && st.path && (st.drawing || st.path.length <= 2)) {
      c.strokeStyle = '#fff'; c.lineWidth = 5; c.setLineDash([]); c.beginPath(); st.path.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
      c.strokeStyle = '#4F46E5'; c.lineWidth = 2.5; c.setLineDash([8, 6]); c.stroke(); c.setLineDash([]);
    }
  };
  // 끌어서 사진 옮기기 / 오려내기는 손가락으로 따라 그리기
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * SZ, ((e.clientY - r.top) / r.height) * SZ]; };
  let last = null;
  cv.addEventListener('pointerdown', (e) => {
    if (st.mode !== 'photo' || !st.img) return;
    cv.setPointerCapture(e.pointerId); e.preventDefault();
    last = pt(e);
    if (st.shape === 'cut') {
      if (st.path && st.path.length > 2 && !st.drawing) return;
      st.path = [last]; st.drawing = true;
    }
    paint();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = pt(e);
    if (st.shape === 'cut') { if (st.drawing) { const q = st.path[st.path.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 3) st.path.push(p); } }
    else { st.px += p[0] - last[0]; st.py += p[1] - last[1]; }
    last = p; paint();
  });
  const up = () => {
    if (!last) return;
    last = null;
    if (st.shape === 'cut' && st.drawing) { st.drawing = false; if (st.path.length < 8) st.path = null; refreshSheet(true); }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);

  const COLORS = ['#4F46E5', '#EC4899', '#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#14161F'];
  async function save() {
    if (st.busy) return;
    if (st.mode === 'photo' && !st.img) return toast('먼저 사진을 골라 주세요.');
    if (st.mode === 'photo' && st.shape === 'cut' && !(st.path && st.path.length > 2)) return toast('사진에서 남길 부분을 손가락(마우스)으로 따라 그려 주세요.');
    if (st.mode === 'text' && !st.text.trim()) return toast('스티커에 넣을 글자를 써 주세요.');
    st.busy = true;
    const btn = document.querySelector('.sheet-stk .stk-act .btn-sm');
    if (btn) { btn.disabled = true; btn.textContent = '만드는 중…'; }
    await new Promise((r) => setTimeout(r, 30));
    const out = layer(true);
    const blobOf = (type, q) => new Promise((r) => out.toBlob(r, type, q));
    let blob = await blobOf('image/png');
    if (blob.size > 290 * 1024) blob = await blobOf('image/webp', 0.9);
    if (!blob || blob.size > 290 * 1024 || blob.type !== 'image/png' && blob.type !== 'image/webp') blob = await blobOf('image/webp', 0.75);
    try {
      const r = await fetch('/api/stickers', { method: 'POST', body: blob, credentials: 'same-origin', headers: { 'Content-Type': blob.type } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || '스티커를 만들지 못했어요.');
      STK.mine.unshift(d.sticker);
      STK.tab = 'mine';
      toast('스티커를 만들었어요!');
      if (after) { closeSheet(); after(d.sticker); } else closeSheet();
    } catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = '스티커 만들기'; } }
    st.busy = false;
  }

  openSheet('스티커 만들기', () => {
    const seg = (key, items) => h('div', { class: 'seg', role: 'group' }, items.map(([v, label]) => h('button', { type: 'button', class: st[key] === v ? 'act' : '', 'aria-pressed': String(st[key] === v),
      onclick: () => { st[key] = v; if (key === 'shape') { st.path = null; st.px = st.py = 0; st.zoom = 1; } refreshSheet(true); } }, label)));
    const textIn = h(st.mode === 'text' ? 'textarea' : 'input', { class: 'inp', maxlength: st.mode === 'text' ? 30 : 16, rows: 2,
      placeholder: st.mode === 'text' ? '스티커 글자 (예: 오늘도 화이팅)' : '사진 아래 글자 (선택)', 'aria-label': '스티커 글자' });
    textIn.value = st.text;
    textIn.addEventListener('input', () => { st.text = textIn.value; paint(); });
    const zoom = h('input', { type: 'range', min: 1, max: 3, step: 0.05, value: st.zoom, 'aria-label': '확대' });
    zoom.addEventListener('input', () => { st.zoom = +zoom.value; paint(); });
    const tool = [];
    if (st.mode === 'photo') {
      tool.push(h('div', { class: 'mk-row' }, h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => file.click() }, st.img ? '📷 다른 사진' : '📷 사진 고르기')));
      if (st.img) {
        tool.push(seg('shape', [['circle', '⚪ 동그라미'], ['round', '▢ 둥근 네모'], ['cut', '✂️ 오려내기'], ['orig', '원본']]));
        if (st.shape === 'cut') tool.push(h('p', { class: 'stk-hint' }, st.path ? '잘 오려졌나요? 다시 하려면 아래 버튼을 눌러요.' : '남기고 싶은 부분의 테두리를 따라 한 번에 그려 주세요.'),
          st.path && h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => { st.path = null; refreshSheet(true); } }, '다시 오리기'));
        else tool.push(h('label', { class: 'stk-rot' }, '확대', zoom), h('p', { class: 'stk-hint' }, '사진을 끌어서 위치를 맞춰요.'));
      }
    } else {
      tool.push(seg('tstyle', [['pop', '팝 글씨'], ['bubble', '말풍선']]));
    }
    tool.push(textIn,
      h('div', { class: 'mk-col', role: 'group', 'aria-label': '글자 색' }, COLORS.map((col) => {
        const b = h('button', { type: 'button', class: 'sw' + (st.color === col ? ' act' : ''), 'aria-label': '색 ' + col, onclick: () => { st.color = col; refreshSheet(true); } });
        b.style.cssText = 'background:' + col;
        return b;
      })),
      h('label', { class: 'mk-chk' }, h('input', { type: 'checkbox', checked: st.outline, onchange: (e) => { st.outline = e.target.checked; paint(); } }), '하얀 테두리'));
    requestAnimationFrame(paint);
    return [
      h('div', { class: 'seg mk-mode', role: 'tablist' },
        [['photo', '📷 사진 스티커'], ['text', '🔤 글자 스티커']].map(([v, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(st.mode === v), class: st.mode === v ? 'act' : '',
          onclick: () => { st.mode = v; st.text = ''; refreshSheet(true); } }, label))),
      h('div', { class: 'mk-wrap' + (st.mode === 'photo' && st.img && st.shape === 'cut' && !st.path ? ' cut' : '') }, cv),
      file, tool,
      h('div', { class: 'stk-act' }, h('button', { type: 'button', class: 'btn-sm', onclick: save }, '스티커 만들기'))
    ];
  }, 'sheet-stk');
  if (S.sheet) S.sheet.static = true;
}

// ================= 다른 앱 바로가기 (카카오톡 · 인스타그램 · 유튜브) =================
// 카톡·인스타·유튜브 사이트는 보안 때문에 다른 사이트 안에 통째로 띄울 수 없어요(그쪽에서 막아 둠).
// 그래서 앱(또는 새 탭)으로 열고, 유튜브 영상과 인스타 게시물은 링크를 붙여 넣으면 디톡 안에서 바로 봐요.
const isAndroid = () => /Android/i.test(navigator.userAgent);
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function openKakao() {
  const url = isAndroid() ? 'intent://launch#Intent;scheme=kakaotalk;package=com.kakao.talk;end' : 'kakaotalk://launch';
  const t = setTimeout(() => { if (!document.hidden) toast('카카오톡이 안 열리면 앱이 설치돼 있는지 확인해 주세요. (카카오톡은 웹 버전이 없어요)'); }, 1600);
  document.addEventListener('visibilitychange', () => clearTimeout(t), { once: true });
  location.href = url;
}
function openApps() {
  openSheet('다른 앱 열기', () => {
    const inp = h('input', { class: 'inp', type: 'url', placeholder: '유튜브·인스타그램 링크 붙여넣기', 'aria-label': '유튜브 또는 인스타그램 링크' });
    const go = () => {
      const v = inp.value.trim(), yt = ytOf(v), ig = igOf(v);
      if (yt) { closeSheet(); openYouTube(yt, ''); } else if (ig) { closeSheet(); openInstagram(ig, v); }
      else toast('유튜브 영상이나 인스타그램 게시물·릴스 링크를 넣어 주세요.');
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    const tile = (cls, name, sub, icon, onclick, href) => h(href ? 'a' : 'button', href ? { class: 'app-t ' + cls, href, target: '_blank', rel: 'noopener noreferrer' } : { type: 'button', class: 'app-t ' + cls, onclick },
      h('span', { class: 'app-ic' }, icon), h('b', null, name), h('i', null, sub));
    return [
      h('div', { class: 'app-grid' },
        tile('app-kk', '카카오톡', '앱 열기', h('span', { class: 'kk-txt' }, 'TALK'), openKakao),
        tile('app-ig', '인스타그램', isAndroid() || isIOS() ? '앱 열기' : '새 탭에서 열기', svg(IG_ICON, 26, '#fff', 2), null, 'https://www.instagram.com/'),
        tile('app-yt', '유튜브', isAndroid() || isIOS() ? '앱 열기' : '새 탭에서 열기', svg(PLAY, 24, '#fff', 0), null, 'https://www.youtube.com/')),
      h('div', { class: 'app-in' }, h('b', null, '디톡 안에서 보기'),
        h('span', null, '유튜브 영상·쇼츠, 인스타 게시물·릴스 링크를 붙여 넣으면 디톡을 떠나지 않고 볼 수 있어요. 채팅방에 보낸 링크도 누르면 바로 열려요.'),
        h('div', { class: 'app-row' }, inp, h('button', { type: 'button', class: 'btn-install', onclick: go }, '열기'))),
      h('p', { class: 'app-note' }, '카카오톡과 인스타그램은 보안 정책 때문에 다른 사이트 안에 통째로 띄울 수 없어서 앱으로 열려요.')
    ];
  }, 'sheet-sm');
}
// 채팅방 초대 링크를 카카오톡 등으로 보내기 (휴대폰 공유 창 → 카카오톡 선택)
async function shareInvite(c) {
  const url = location.origin + '/?join=' + c.code;
  const text = `디톡 '${c.name}' 채팅방에 들어와! 초대 코드: ${c.code}`;
  if (navigator.share) {
    try { await navigator.share({ title: '디톡 초대', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text + '\n' + url); toast('초대 링크를 복사했어요. 카톡에 붙여 넣어 보내세요!'); }
  catch { toast('초대 링크: ' + url); }
}

// ================= 🏫 리로스쿨 바로가기 (버튼, 단축키 Alt+R) =================
// 우리 학교 주소를 한 번 넣어 두면 다음부터는 바로 그 화면이 열려요. 주소는 이 기기에만 저장해요
const Riro = (() => {
  const HOME = 'https://riroschool.kr/', get = () => { try { return localStorage.getItem('riro-url') || ''; } catch { return ''; } }, put = (v) => { try { if (v) localStorage.setItem('riro-url', v); else localStorage.removeItem('riro-url'); } catch { toast('이 브라우저에서는 저장할 수 없어요.'); } };
  const fix = (v) => { v = v.trim(); if (/^[a-z0-9-]+$/i.test(v)) v += '.riroschool.kr'; try { const u = new URL(/^https?:/i.test(v) ? v : 'https://' + v); return /(^|\.)riroschool\.kr$/i.test(u.hostname) ? 'https://' + u.host + u.pathname + u.search : ''; } catch { return ''; } }; // 리로스쿨 주소만 받아요
  const open = () => window.open(get() || HOME, '_blank', 'noopener'), go = () => (get() ? open() : panel());
  function panel() {
    openSheet('🏫 리로스쿨 바로가기', () => {
      const inp = h('input', { class: 'inp', type: 'text', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: '예: 학교이름.riroschool.kr', 'aria-label': '우리 학교 리로스쿨 주소', value: get().replace(/^https:\/\//, '') });
      const save = () => { const u = fix(inp.value); if (!u) return toast('riroschool.kr로 끝나는 주소를 넣어 주세요.'); put(u); closeSheet(); toast('저장했어요! 이제 버튼이나 Alt+R로 바로 열려요.'); open(); };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
      return [h('p', { class: 'lk-p' }, '우리 학교 리로스쿨 화면의 주소를 복사해서 한 번만 넣어 두면, 다음부터는 바로 그 화면이 열려요.'), h('div', { class: 'app-row' }, inp, h('button', { type: 'button', class: 'btn-install', onclick: save }, '저장하고 열기')),
        h('button', { type: 'button', class: 'btn-line btn-notes', onclick: () => { closeSheet(); window.open(HOME, '_blank', 'noopener'); } }, '주소를 몰라요. 리로스쿨 첫 화면 열기'), get() && h('button', { type: 'button', class: 'btn-line btn-notes', onclick: () => { put(''); closeSheet(); toast('저장한 주소를 지웠어요.'); } }, '저장한 주소 지우기'),
        h('p', { class: 'app-note' }, '단축키는 Alt+R이에요. 리로스쿨은 새 탭에 열려서 디톡은 그대로 남아 있어요.')];
    }, 'sheet-sm');
  }
  window.addEventListener('keydown', (e) => { if (e.code !== 'KeyR' || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || !S.me || DLock.on()) return; e.preventDefault(); e.stopImmediatePropagation(); go(); }, true);
  return { go, panel };
})();
