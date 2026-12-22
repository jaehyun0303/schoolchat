'use strict';
/* 디톡 유튜브 미니 앱 — 화면 쪽 (youtube.js)
   app.js 다음 줄에서 불러와요. 왼쪽 메뉴에 ▶ 버튼이 생기고, 누르면 디톡 안에서 유튜브를 볼 수 있어요.
   - 재생은 유튜브 공식 플레이어(youtube-nocookie.com 퍼가기)로 해요.
   - 영상 정보는 우리 서버의 /api/yt/... 를 거쳐 유튜브 공식 API에서 가져와요(키는 서버에만 있어요).
   - 구독·좋아요·나중에 볼 영상·시청 기록·내 재생목록은 이 기기(브라우저)에 디톡 계정별로 저장돼요.
   - app.js의 S, wsSend, convName, toast가 있으면 '채팅방에 공유'에 써요(없어도 나머지는 돌아가요). */
(() => {
  if (window.DtalkYouTube) return;
  const DEMO = !!window.YTM_DEMO;
  const SOLO = !!window.YTM_STANDALONE; // 디톡 없이 혼자 돌아가는 사이트일 때
  const EMBED = 'https://www.youtube-nocookie.com';

  // ================= 작은 도우미 =================
  function E(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const ICO = {
    yt: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.3v5.4l4.6-2.7z" fill="currentColor"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    next: '<path d="M6 5.5v13l9-6.5zM18 5v14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 10v9h12v-9"/>',
    shorts: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><path d="M11 9.5v5l4-2.5z" fill="currentColor"/>',
    subs: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M6 4h12M10.5 11v5.5l4.5-2.75z"/>',
    lib: '<path d="M4 5h4v15H4zM10 5h4v15h-4z"/><path d="M16.5 5.5l3.6-.9 3 14.5-3.6.9z" transform="translate(-2 0)"/>',
    pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"/>',
    big: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    like: '<path d="M7 11v9H4v-9zM7 11l4-7c1.7 0 2.5 1.2 2 3l-.8 3H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    save: '<path d="M4 6h12M4 11h12M4 16h7M18 13v8M14 17h8"/>',
    share: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
    loop: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    out: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'
  };
  function I(name, size = 20) {
    const t = document.createElement('template');
    t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name]}</svg>`;
    return t.content.firstChild;
  }
  let toastTimer = 0;
  function say(msg) {
    if (typeof toast === 'function') { try { return toast(msg); } catch { /* 아래 것 사용 */ } }
    document.querySelectorAll('.ytm-toast').forEach((t) => t.remove());
    const t = E('div', { class: 'ytm-toast', role: 'status' }, msg);
    document.body.append(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 2600);
  }
  const short1 = (x) => (x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toString());
  function kNum(n) {
    if (n == null || !isFinite(n)) return '';
    if (n >= 1e8) return short1(n / 1e8) + '억';
    if (n >= 1e4) return short1(n / 1e4) + '만';
    if (n >= 1e3) return short1(n / 1e3) + '천';
    return String(n);
  }
  const views = (n) => (n == null ? '' : '조회수 ' + kNum(n) + '회');
  function ago(iso) {
    const t = new Date(iso).getTime();
    if (!t) return '';
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return '방금 전';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    if (s < 86400 * 30) return Math.floor(s / 86400 / 7) + '주 전';
    if (s < 86400 * 365) return Math.floor(s / 86400 / 30) + '개월 전';
    return Math.floor(s / 86400 / 365) + '년 전';
  }
  function fmtDur(sec) {
    sec = Math.floor(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  const toSec = (t) => t.split(':').reduce((a, b) => a * 60 + +b, 0);
  const thumb = (id, tall) => `https://i.ytimg.com/vi/${id}/${tall ? 'hqdefault' : 'mqdefault'}.jpg`;
  const watchUrl = (id, t) => `https://www.youtube.com/watch?v=${id}` + (t ? '&t=' + Math.floor(t) + 's' : '');
  function ytIdOf(raw) {
    let u;
    try { u = new URL(raw); } catch { return null; }
    const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else { const m = /^\/(shorts|embed|live)\/([\w-]+)/.exec(u.pathname); if (m) id = m[2]; }
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }
  function avatarEl(url, name, size = 40) {
    const letter = E('span', { class: 'ytm-av', style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px` }, (name || '?').trim().charAt(0) || '?');
    if (!url) return letter;
    const im = E('img', { class: 'ytm-av', src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', style: `width:${size}px;height:${size}px` });
    im.addEventListener('error', () => im.replaceWith(letter));
    return im;
  }
  const isShort = (v) => !!v.short || (v.dur > 0 && v.dur <= 60);

  // ================= 이 기기에 저장 (디톡 계정별) =================
  const ST = {
    uid: null, d: null,
    who() { try { return (typeof S !== 'undefined' && S && S.me && S.me.id) || 'guest'; } catch { return 'guest'; } },
    get() {
      const u = this.who();
      if (!this.d || this.uid !== u) {
        this.uid = u;
        try { this.d = JSON.parse(localStorage.getItem('dtalk-yt:' + u)) || {}; } catch { this.d = {}; }
        const d = this.d;
        for (const k of ['history', 'later', 'liked', 'subs', 'lists', 'searches']) if (!Array.isArray(d[k])) d[k] = [];
        d.opt = Object.assign({ autoplay: true }, d.opt);
      }
      return this.d;
    },
    save() { try { localStorage.setItem('dtalk-yt:' + this.uid, JSON.stringify(this.d)); } catch { /* 저장 공간이 없으면 무시 */ } }
  };
  const slim = (v) => ({ id: v.id, title: v.title, channelId: v.channelId, channelTitle: v.channelTitle, dur: v.dur || 0, at: v.at || null, views: v.views ?? null, live: v.live || null, short: isShort(v) || undefined });
  const has = (k, id) => ST.get()[k].some((x) => x.id === id);
  function toggle(k, v) {
    const d = ST.get();
    const i = d[k].findIndex((x) => x.id === v.id);
    if (i >= 0) d[k].splice(i, 1); else d[k].unshift(k === 'subs' ? v : slim(v));
    ST.save();
    return i < 0;
  }
  function addHistory(v) {
    const d = ST.get();
    const old = d.history.find((x) => x.id === v.id);
    d.history = d.history.filter((x) => x.id !== v.id);
    d.history.unshift({ ...slim(v), seen: Date.now(), pos: old ? old.pos : 0 });
    d.history.length = Math.min(d.history.length, 200);
    ST.save();
  }
  function setPos(id, pos, dur) {
    const h = ST.get().history.find((x) => x.id === id);
    if (!h) return;
    h.pos = Math.floor(pos);
    if (dur) h.dur = Math.floor(dur);
    ST.save();
  }
  function resumeAt(id) {
    const h = ST.get().history.find((x) => x.id === id);
    return h && h.pos > 10 && h.dur && h.pos < h.dur - 15 ? h.pos : 0;
  }
  function progressOf(id) {
    const h = ST.get().history.find((x) => x.id === id);
    return h && h.pos && h.dur ? Math.min(1, h.pos / h.dur) : 0;
  }

  // ================= 내 취향 모으기 (추천용, 이 기기에만 저장) =================
  // 검색한 낱말, 검색 결과, 본 영상, 좋아요·구독한 채널을 점수로 모아 두었다가 홈의 '추천'에 써요.
  const DAY = 86400000;
  const fade = (score, at) => score * Math.pow(0.5, (Date.now() - at) / (14 * DAY)); // 2주마다 절반으로
  function taste() {
    const d = ST.get();
    if (!d.taste || typeof d.taste !== 'object') d.taste = {};
    const t = d.taste;
    t.ch = t.ch || {}; t.cat = t.cat || {}; t.seeds = Array.isArray(t.seeds) ? t.seeds : []; t.terms = Array.isArray(t.terms) ? t.terms : [];
    return t;
  }
  function bump(map, key, n, extra) {
    if (!key) return;
    const o = map[key] || { s: 0, at: Date.now() };
    o.s = fade(o.s, o.at) + n;
    o.at = Date.now();
    if (extra) Object.assign(o, extra);
    map[key] = o;
  }
  function trimMap(map, max) {
    const keys = Object.keys(map);
    if (keys.length <= max) return;
    keys.sort((a, b) => fade(map[a].s, map[a].at) - fade(map[b].s, map[b].at)).slice(0, keys.length - max).forEach((k) => delete map[k]);
  }
  function learnVideo(v, n) {
    if (!v || !v.id) return;
    const t = taste();
    if (v.channelId) bump(t.ch, v.channelId, n, { title: v.channelTitle || '' });
    if (v.cat) bump(t.cat, v.cat, n * 0.6);
    trimMap(t.ch, 60); trimMap(t.cat, 20);
    ST.save();
  }
  function learnSearch(q, items) {
    const t = taste();
    t.terms = [{ q, at: Date.now() }, ...t.terms.filter((x) => x.q !== q)].slice(0, 20);
    items.slice(0, 10).forEach((v, i) => {
      if (i < 5 && v.channelId) bump(t.ch, v.channelId, 1.5 - i * 0.25, { title: v.channelTitle || '' });
      if (i < 3 && v.cat) bump(t.cat, v.cat, 0.6);
    });
    const fresh = items.slice(0, 12).map((v) => ({ ...slim(v), cat: v.cat || null, term: q, got: Date.now() }));
    t.seeds = [...fresh, ...t.seeds.filter((x) => !fresh.some((y) => y.id === x.id))].slice(0, 120);
    trimMap(t.ch, 60); trimMap(t.cat, 20);
    ST.save();
  }
  const hasTaste = () => { const t = taste(); return t.terms.length > 0 || Object.keys(t.ch).length > 0; };
  // 후보를 모아 점수를 매기고, 한 채널이 너무 많이 나오지 않게 섞어요.
  async function recommend(round) {
    const t = taste(), d = ST.get();
    const chs = Object.entries(t.ch).map(([id, o]) => [id, fade(o.s, o.at), o.title]).sort((a, b) => b[1] - a[1]);
    for (const c of d.subs) if (!chs.some((x) => x[0] === c.id)) chs.push([c.id, 2, c.title]);
    const cats = Object.entries(t.cat).map(([id, o]) => [id, fade(o.s, o.at)]).sort((a, b) => b[1] - a[1]);
    const topCh = chs.slice(0, 12).map((x) => x[0]).filter((x) => /^UC[\w-]{22}$/.test(x) || DEMO);
    const [feed, pop] = await Promise.all([
      topCh.length ? call('feed', { ids: topCh.join(',') }).catch(() => ({ items: [] })) : { items: [] },
      cats[0] ? call('popular', { cat: cats[0][0] }).catch(() => ({ items: [] })) : { items: [] }]);
    const chScore = new Map(chs.map((x) => [x[0], x[1]]));
    const catScore = new Map(cats.map((x) => [x[0], x[1]]));
    const termAt = new Map(t.terms.map((x) => [x.q, x.at]));
    const seen = new Set(d.history.map((h) => h.id)); // 이미 본 영상은 빼요
    if (P.cur) seen.add(P.cur.id);
    const pool = new Map();
    const add = (v, why, base) => {
      if (!v || !v.id || seen.has(v.id)) return;
      const ageDays = v.at ? (Date.now() - new Date(v.at).getTime()) / DAY : 365;
      const score = base + (chScore.get(v.channelId) || 0) * 0.8 + (catScore.get(v.cat) || 0) * 0.5 + Math.max(0, 2 - ageDays / 15) + Math.random() * (1.5 + (round || 0));
      const old = pool.get(v.id);
      if (!old || old.score < score) pool.set(v.id, { v, why, score });
    };
    for (const v of feed.items) add(v, `자주 본 '${v.channelTitle}' 채널의 새 영상`, 1);
    for (const v of t.seeds) add(v, `'${v.term}' 검색 기반`, 1.5 * Math.pow(0.5, (Date.now() - (termAt.get(v.term) || v.got || 0)) / (7 * DAY)));
    for (const v of pop.items) add(v, `즐겨 보는 분야(${(CATS.find((c) => c[0] === v.cat) || ['', '인기'])[1]})의 인기 영상`, 0.5);
    const sorted = [...pool.values()].sort((a, b) => b.score - a.score);
    const perCh = new Map(), out = [];
    for (const x of sorted) {
      const n = perCh.get(x.v.channelId) || 0;
      if (n >= 3) continue;
      perCh.set(x.v.channelId, n + 1);
      out.push(x);
      if (out.length >= 24) break;
    }
    return out;
  }

  // ================= 서버에 묻기 =================
  // 같은 질문은 다시 묻지 않게 기억해 둬요 (하루 사용량 아끼기)
  // 비싼 것(검색 등)은 이 기기에 저장해서, 사이트를 껐다 켜도 다시 쓰게 해요.
  const CACHE = new Map();
  const KEEP = { search: 24 * 60, popular: 120, feed: 60, channelVideos: 60, channel: 360, channelPlaylists: 360, playlist: 60 }; // 분
  const LS = 'ytm-cache:v1';
  let disk = null;
  function diskGet(url) {
    try { if (!disk) disk = JSON.parse(localStorage.getItem(LS)) || {}; } catch { disk = {}; }
    const e = disk[url];
    return e && e.until > Date.now() ? e.data : null;
  }
  function diskPut(url, data, until) {
    try {
      if (!disk) disk = JSON.parse(localStorage.getItem(LS)) || {};
      disk[url] = { until, data };
      const keys = Object.keys(disk).filter((k) => disk[k].until > Date.now());
      const keep = {};
      for (const k of keys.sort((a, b) => disk[b].until - disk[a].until).slice(0, 60)) keep[k] = disk[k];
      disk = keep;
      localStorage.setItem(LS, JSON.stringify(disk));
    } catch { disk = {}; try { localStorage.removeItem(LS); } catch { /* 무시 */ } }
  }
  const pending = new Map();
  async function call(op, params = {}) {
    if (DEMO) return demoCall(op, params);
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
    const url = '/api/yt/' + op + '?' + qs;
    const hit = CACHE.get(url);
    if (hit && hit.until > Date.now()) return hit.data;
    const mins = KEEP[op] || 30;
    if (KEEP[op]) { const d = diskGet(url); if (d) { CACHE.set(url, { until: Date.now() + mins * 60000, data: d }); return d; } }
    if (pending.has(url)) return pending.get(url); // 같은 걸 동시에 두 번 묻지 않기
    const job = (async () => {
      let r;
      try { r = await fetch(url, { credentials: 'same-origin' }); } catch { throw new Error('인터넷 연결을 확인해 주세요.'); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || '유튜브 정보를 불러오지 못했어요.');
      if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value);
      const until = Date.now() + mins * 60000;
      CACHE.set(url, { until, data: d });
      if (KEEP[op]) diskPut(url, d, until);
      return d;
    })();
    pending.set(url, job);
    try { return await job; } finally { pending.delete(url); }
  }

  // ================= 틀 만들기 =================
  const R = {};
  const V = { stack: [], cur: null };
  const TABS = [['home', '홈', 'home'], ['shorts', '쇼츠', 'shorts'], ['subs', '구독', 'subs'], ['library', '보관함', 'lib']];
  const TAB_OF = { home: 'home', shorts: 'shorts', subs: 'subs', library: 'library', mine: 'library' };

  function build() {
    R.q = E('input', { class: 'ytm-q', type: 'search', placeholder: '유튜브 검색', 'aria-label': '유튜브 검색', enterkeyhint: 'search', maxlength: 100, list: 'ytm-hist', autocomplete: 'off' });
    R.hist = E('datalist', { id: 'ytm-hist' });
    R.q.addEventListener('focus', () => R.hist.replaceChildren(...ST.get().searches.map((s) => E('option', { value: s }))));
    R.back = E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '뒤로', title: '뒤로', onclick: back }, I('back', 22));
    const head = E('header', { class: 'ytm-h' },
      R.back,
      E('button', { type: 'button', class: 'ytm-brand', onclick: () => go('home', {}, false, true), 'aria-label': '유튜브 홈' },
        E('span', { class: 'ytm-logo' }, I('play', 12)), E('b', null, '유튜브')),
      E('form', { class: 'ytm-sf', role: 'search', onsubmit: (e) => { e.preventDefault(); const q = R.q.value.trim(); if (q) { R.q.blur(); runSearch(q); } } },
        R.q, R.hist, E('button', { type: 'submit', class: 'ytm-sb', 'aria-label': '검색' }, I('search', 20))),
      SOLO ? null : E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '채팅 보면서 보기', title: '작게 띄우고 채팅 보기', onclick: hide }, I('pip', 20)),
      SOLO ? null : E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '유튜브 닫기', title: '닫기 (영상도 멈춰요)', onclick: closeAll }, I('x', 22)));
    R.nav = E('nav', { class: 'ytm-nav', 'aria-label': '유튜브 메뉴' },
      TABS.map(([v, label, ic]) => {
        const b = E('button', { type: 'button', onclick: () => go(v, {}, false, true) }, I(ic, 22), E('span', null, label));
        b.dataset.v = v;
        return b;
      }));
    R.view = E('div', { class: 'ytm-view' });
    // 플레이어는 한 번 만들어 두고 계속 같은 자리에 둬요 (화면을 바꿔도 영상이 끊기지 않게)
    R.frameBox = E('div', { class: 'ytm-fb' });
    R.err = E('div', { class: 'ytm-err', hidden: true });
    R.mTitle = E('button', { type: 'button', class: 'ytm-mt', onclick: expand, title: '크게 보기' });
    R.mPlay = E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '재생/일시정지', onclick: () => cmd(P.state === 1 ? 'pauseVideo' : 'playVideo') }, I('pause', 18));
    R.mbar = E('div', { class: 'ytm-mbar' }, R.mTitle,
      R.mPlay,
      E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '다음 영상', onclick: () => next(true) }, I('next', 18)),
      E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '크게 보기', onclick: expand }, I('big', 18)),
      E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '영상 닫기', onclick: stop }, I('x', 18)));
    R.pw = E('div', { class: 'ytm-pw', hidden: true }, R.frameBox, R.err, R.mbar);
    R.main = E('main', { class: 'ytm-main' }, R.view, R.pw);
    R.shell = E('div', { class: 'ytm-shell' }, head, E('div', { class: 'ytm-body' }, R.nav, R.main));
    R.root = E('div', { class: 'ytm', role: 'dialog', 'aria-label': '유튜브', hidden: true }, R.shell);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !R.root.classList.contains('open')) return;
      if (R.sheet) closeSheet();
      else if (SOLO) return;
      else if (P.cur) hide();
      else closeAll();
    });
    window.addEventListener('resize', placePlayer);
    R.ro = new ResizeObserver(placePlayer);
    document.body.append(R.root);
  }

  function open() {
    if (!R.root) build();
    R.root.hidden = false;
    R.root.classList.add('open');
    R.root.classList.remove('bg');
    if (!V.cur) go('home', {}, false);
    else placePlayer();
    document.querySelectorAll('#root .ytm-rail').forEach((b) => b.classList.add('ytm-on'));
  }
  // 작게 띄워 놓고 채팅 화면으로 돌아가기
  function hide() {
    if (SOLO) return;
    if (!P.cur) return closeAll();
    closeSheet();
    R.root.classList.remove('open');
    R.root.classList.add('bg');
    placePlayer();
    document.querySelectorAll('#root .ytm-rail').forEach((b) => b.classList.remove('ytm-on'));
  }
  function closeAll() {
    if (!R.root) return;
    if (SOLO) { stop(); return; }
    stop();
    closeSheet();
    R.root.hidden = true;
    R.root.classList.remove('open', 'bg');
    document.querySelectorAll('#root .ytm-rail').forEach((b) => b.classList.remove('ytm-on'));
  }
  function expand() {
    open();
    if (P.cur && !(V.cur && V.cur.view === 'watch' && V.cur.args.id === P.cur.id)) go('watch', { id: P.cur.id });
  }

  // ================= 화면 이동 =================
  let ticket = 0;
  function go(view, args = {}, push = true, reset = false) {
    if (reset) V.stack = [];
    else if (push && V.cur) { V.cur.scroll = R.main.scrollTop; V.stack.push(V.cur); if (V.stack.length > 40) V.stack.shift(); }
    V.cur = { view, args, scroll: 0 };
    render();
  }
  function back() {
    const p = V.stack.pop();
    if (p) { V.cur = p; render(); }
  }
  async function render() {
    const t = ++ticket;
    const { view, args } = V.cur;
    closeSheet();
    R.back.hidden = !V.stack.length;
    R.nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === TAB_OF[view]));
    const box = E('div', { class: 'ytm-pg-' + view });
    R.view.replaceChildren(...[DEMO ? E('p', { class: 'ytm-demo' }, '미리보기용 예시 화면이에요. 실제 디톡에서는 진짜 유튜브 정보(검색 결과, 인기 영상, 조회수, 댓글 등)가 나와요.') : null, box].filter(Boolean));
    R.main.scrollTop = 0;
    placePlayer();
    const alive = () => t === ticket;
    try {
      await VIEWS[view](box, args, alive);
    } catch (e) {
      if (alive()) box.replaceChildren(errBox(e.message, render));
    }
    if (!alive()) return;
    placePlayer();
    if (V.cur.scroll) R.main.scrollTop = V.cur.scroll;
  }
  const loading = () => E('div', { class: 'ytm-load' }, E('i'), '불러오는 중…');
  const empty = (text, ...more) => E('div', { class: 'ytm-empty' }, E('p', null, text), more);
  const errBox = (text, retry) => E('div', { class: 'ytm-empty' }, E('p', null, text || '문제가 생겼어요.'),
    retry && E('button', { type: 'button', class: 'ytm-btn', onclick: retry }, '다시 시도'));
  function runSearch(q, extra = {}) {
    const d = ST.get();
    d.searches = [q, ...d.searches.filter((s) => s !== q)].slice(0, 15);
    ST.save();
    R.q.value = q;
    go('search', { q, type: 'video', order: 'relevance', dur: '', ...extra });
  }

  // ================= 카드 =================
  function card(v, opt = {}) {
    const tall = !!opt.tall;
    const p = progressOf(v.id);
    return E('button', { type: 'button', class: 'ytm-card' + (opt.row ? ' ytm-r' : '') + (tall ? ' tall' : '') + (P.cur && P.cur.id === v.id ? ' now' : ''),
      onclick: () => play(v, opt.queue ? { queue: opt.queue, index: opt.queue.indexOf(v), qname: opt.qname } : {}) },
      E('span', { class: 'ytm-th' },
        E('img', { src: thumb(v.id, tall), alt: '', loading: 'lazy' }),
        v.live === 'live' ? E('em', { class: 'red' }, '실시간') : v.live === 'upcoming' ? E('em', null, '예정') : v.dur ? E('em', null, fmtDur(v.dur)) : null,
        p > 0.02 ? E('span', { class: 'ytm-pbar', style: `width:${Math.round(p * 100)}%` }) : null,
        opt.num ? E('span', { class: 'ytm-num' }, opt.num) : null),
      E('span', { class: 'ytm-ci' },
        E('b', null, v.title),
        !opt.noChannel && E('i', null, v.channelTitle),
        E('i', null, [views(v.views), ago(v.at)].filter(Boolean).join(' · ')),
        opt.why ? E('i', { class: 'ytm-why' }, opt.why) : null));
  }
  function channelCard(c) {
    return E('button', { type: 'button', class: 'ytm-chc', onclick: () => go('channel', { id: c.id }) },
      avatarEl(c.thumb, c.title, 88),
      E('span', { class: 'ytm-ci' }, E('b', null, c.title),
        E('i', null, [c.handle, c.subs != null ? '구독자 ' + kNum(c.subs) + '명' : '', c.videos != null ? '동영상 ' + kNum(c.videos) + '개' : ''].filter(Boolean).join(' · ')),
        c.desc ? E('i', { class: 'ytm-2l' }, c.desc) : null),
      subBtn(c));
  }
  function plCard(pl) {
    return E('button', { type: 'button', class: 'ytm-card ytm-r', onclick: () => go('playlist', { id: pl.id }) },
      E('span', { class: 'ytm-th pl' }, pl.thumb ? E('img', { src: pl.thumb, alt: '', loading: 'lazy' }) : null,
        E('em', null, I('list', 14), pl.count != null ? ' ' + pl.count + '개' : ' 재생목록')),
      E('span', { class: 'ytm-ci' }, E('b', null, pl.title), E('i', null, pl.channelTitle), E('i', null, '재생목록 전체 보기')));
  }
  function subBtn(c) {
    const b = E('button', { type: 'button', class: 'ytm-btn ytm-subb' });
    const paint = () => { const on = has('subs', c.id); b.classList.toggle('on', on); b.classList.toggle('pri', !on); b.textContent = on ? '구독중' : '구독'; };
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = toggle('subs', { id: c.id, title: c.title, thumb: c.thumb || null });
      if (on) { bump(taste().ch, c.id, 5, { title: c.title }); ST.save(); }
      paint();
      say(on ? `'${c.title}' 채널을 구독했어요. 구독 탭에서 새 영상을 모아 볼 수 있어요.` : '구독을 취소했어요.');
    });
    paint();
    return b;
  }
  // "더 보기"가 있는 목록
  async function paged(box, loader, opt = {}) {
    const grid = E('div', { class: 'ytm-grid' + (opt.rows ? ' rows' : '') + (opt.tall ? ' tall' : '') + (opt.g3 ? ' g3' : '') });
    const more = E('button', { type: 'button', class: 'ytm-more', hidden: true }, '더 보기');
    const items = [];
    let nextTok = null;
    const make = opt.make || ((v) => card(v, { ...opt, queue: opt.queue ? items : null }));
    const load = async (page) => {
      more.disabled = true;
      more.textContent = '불러오는 중…';
      try {
        const d = await loader(page);
        const fresh = d.items.filter((x) => !items.some((y) => y.id === x.id));
        if (opt.tall) fresh.forEach((v) => { v.short = true; });
        items.push(...fresh);
        grid.append(...fresh.map((v) => make(v, items)));
        nextTok = d.next;
      } finally {
        more.disabled = false;
        more.textContent = '더 보기';
        more.hidden = !nextTok;
      }
    };
    more.addEventListener('click', () => load(nextTok).then(placePlayer).catch((e) => say(e.message)));
    const spin = loading();
    box.append(spin);
    await load(null);
    spin.remove();
    box.append(items.length ? grid : empty(opt.empty || '영상이 없어요.'), more);
    return items;
  }
  const sec = (title, ...kids) => E('section', { class: 'ytm-sec' }, title ? E('h2', null, title) : null, kids);

  // ================= 화면들 =================
  const CATS = [['', '전체'], ['10', '음악'], ['20', '게임'], ['17', '스포츠'], ['24', '엔터테인먼트'], ['23', '코미디'], ['28', '과학기술'],
    ['26', '노하우/스타일'], ['1', '영화/애니메이션'], ['22', '인물/블로그'], ['2', '자동차'], ['15', '동물'], ['25', '뉴스/정치']];
  const VIEWS = {
    async home(box, args, alive) {
      const d = ST.get();
      const cont = d.history.filter((h) => h.pos > 10 && h.dur && h.pos < h.dur - 15).slice(0, 8);
      if (cont.length) box.append(sec('이어서 보기', E('div', { class: 'ytm-strip' }, cont.map((v) => card(v)))));
      const mine = hasTaste();
      const cat = args.cat != null ? args.cat : (mine ? 'me' : '');
      const chips = mine ? [['me', '✨ 추천'], ...CATS] : CATS;
      box.append(E('div', { class: 'ytm-chips', role: 'tablist' }, chips.map(([id, name]) =>
        E('button', { type: 'button', class: 'ytm-chip' + (id === cat ? ' on' : ''), role: 'tab', 'aria-selected': id === cat ? 'true' : 'false',
          onclick: () => { V.cur.args = { cat: id }; render(); } }, name))));
      const area = E('div');
      if (cat === 'me') {
        let round = args.round || 0;
        const again = E('button', { type: 'button', class: 'ytm-btn', onclick: () => { V.cur.args = { cat: 'me', round: round + 1 }; render(); } }, I('loop', 16), '다른 추천 보기');
        box.append(E('div', { class: 'ytm-sech' }, E('h2', null, '나를 위한 추천'), again),
          E('p', { class: 'ytm-note' }, '검색한 낱말과 본 영상, 좋아요·구독한 채널을 바탕으로 골랐어요. 이 기록은 이 기기에만 저장돼요.'), area);
        const spin = loading();
        area.append(spin);
        const list = await recommend(round);
        if (!alive()) return;
        spin.remove();
        const vids = list.map((x) => x.v);
        area.append(list.length ? E('div', { class: 'ytm-grid' }, list.map((x) => card(x.v, { queue: vids, qname: '나를 위한 추천', why: x.why })))
          : empty('아직 추천할 영상이 부족해요. 몇 가지 검색하고 영상을 보면 여기에 맞춤 영상이 쌓여요.'));
        return;
      }
      box.append(E('h2', { class: 'ytm-h2' }, cat ? CATS.find((c) => c[0] === cat)[1] + ' 인기 영상' : '지금 인기 있는 영상'), area);
      await paged(area, (page) => call('popular', { cat, page }), { queue: true, qname: '인기 영상' });
    },
    async shorts(box) {
      box.append(E('h2', { class: 'ytm-h2' }, '쇼츠'), E('p', { class: 'ytm-note' }, '세로로 짧은 영상이에요. 하나를 누르면 다음 쇼츠가 이어서 재생돼요.'));
      const q = V.cur.args.q || '#shorts';
      await paged(box, (page) => call('search', { q, type: 'video', dur: 'short', order: 'relevance', page }), { tall: true, queue: true, qname: '쇼츠' });
    },
    async subs(box) {
      const subs = ST.get().subs;
      box.append(E('h2', { class: 'ytm-h2' }, '구독'));
      if (!subs.length) {
        box.append(empty('아직 구독한 채널이 없어요. 영상 아래 채널 이름 옆의 [구독] 버튼을 눌러 보세요.',
          E('p', { class: 'ytm-note' }, '여기 구독은 디톡 안에서만 쓰는 구독이에요. 내 유튜브 계정의 구독 목록과는 따로예요.')));
        return;
      }
      box.append(E('div', { class: 'ytm-subrow' }, subs.map((c) =>
        E('button', { type: 'button', class: 'ytm-subc', onclick: () => go('channel', { id: c.id }) }, avatarEl(c.thumb, c.title, 56), E('span', null, c.title)))));
      box.append(E('h2', { class: 'ytm-h2' }, '구독 채널의 새 영상'));
      await paged(box, () => call('feed', { ids: subs.slice(0, 20).map((c) => c.id).join(',') }), { queue: true, qname: '구독 새 영상', empty: '구독한 채널에 새 영상이 없어요.' });
    },
    async library(box) {
      const d = ST.get();
      const block = (title, kind, list, ic) => sec(null,
        E('div', { class: 'ytm-sech' }, E('h2', null, I(ic, 20), title, E('small', null, list.length + '개')),
          list.length ? E('button', { type: 'button', class: 'ytm-btn', onclick: () => go('mine', { kind }) }, '모두 보기') : null),
        list.length ? E('div', { class: 'ytm-strip' }, list.slice(0, 10).map((v) => card(v, { queue: list, qname: title }))) : E('p', { class: 'ytm-note' }, '아직 없어요.'));
      box.append(
        block('시청 기록', 'history', d.history, 'hist'),
        block('나중에 볼 동영상', 'later', d.later, 'clock'),
        block('좋아요 표시한 동영상', 'liked', d.liked, 'like'));
      const lists = E('div', { class: 'ytm-lists' },
        d.lists.map((l) => E('button', { type: 'button', class: 'ytm-li', onclick: () => go('mine', { kind: 'list', id: l.id }) },
          E('span', { class: 'ytm-th pl' }, l.items[0] ? E('img', { src: thumb(l.items[0].id), alt: '' }) : null, E('em', null, I('list', 14), ' ' + l.items.length + '개')),
          E('b', null, l.name))),
        E('button', { type: 'button', class: 'ytm-li add', onclick: () => newListSheet() }, E('span', { class: 'ytm-th pl' }, I('plus', 28)), E('b', null, '새 재생목록')));
      box.append(sec(null, E('div', { class: 'ytm-sech' }, E('h2', null, I('list', 20), '내 재생목록')), lists),
        sec(null, E('div', { class: 'ytm-sech' }, E('h2', null, I('search', 20), '추천에 쓰는 기록'),
          hasTaste() ? E('button', { type: 'button', class: 'ytm-btn', onclick: () => { if (window.confirm('추천에 쓰는 검색·시청 취향 기록을 지울까요? (시청 기록과 보관함은 그대로예요)')) { d.taste = {}; d.searches = []; ST.save(); say('추천 기록을 지웠어요.'); render(); } } }, I('trash', 16), '추천 기록 지우기') : null),
          E('p', { class: 'ytm-note' }, hasTaste() ? '최근 검색어: ' + taste().terms.slice(0, 8).map((x) => x.q).join(', ') : '아직 없어요. 검색하고 영상을 보면 쌓여요.')),
        SOLO ? sec(null, E('div', { class: 'ytm-sech' }, E('h2', null, I('clock', 20), '오늘 유튜브 사용량'),
          E('a', { class: 'ytm-btn', href: 'https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas', target: '_blank', rel: 'noopener noreferrer' }, I('out', 16), '사용량 보기')),
          E('p', { class: 'ytm-note' }, '사이트 주인의 구글 계정으로 로그인해야 보여요. "Queries per day" 줄이 오늘 쓴 양이에요(하루 10,000, 검색 1번에 약 100).')) : null,
        E('p', { class: 'ytm-note' }, '보관함은 이 기기에 디톡 계정별로 저장돼요. 다른 기기나 내 유튜브 계정과는 연결되지 않아요.'));
    },
    async mine(box, args) {
      const d = ST.get();
      let title, list, del;
      if (args.kind === 'list') {
        const l = d.lists.find((x) => x.id === args.id);
        if (!l) { box.append(empty('재생목록이 지워졌어요.')); return; }
        title = l.name; list = l.items;
        del = E('button', { type: 'button', class: 'ytm-btn', onclick: () => { if (window.confirm(`'${l.name}' 재생목록을 지울까요?`)) { d.lists = d.lists.filter((x) => x !== l); ST.save(); back(); } } }, I('trash', 16), '재생목록 지우기');
      } else {
        title = { history: '시청 기록', later: '나중에 볼 동영상', liked: '좋아요 표시한 동영상' }[args.kind];
        list = d[args.kind];
        del = list.length ? E('button', { type: 'button', class: 'ytm-btn', onclick: () => { if (window.confirm(`${title}을(를) 모두 지울까요?`)) { d[args.kind] = []; ST.save(); render(); } } }, I('trash', 16), '모두 지우기') : null;
      }
      box.append(E('div', { class: 'ytm-plh' },
        E('div', null, E('h2', { class: 'ytm-h2' }, title), E('p', { class: 'ytm-note' }, list.length + '개 동영상')),
        E('div', { class: 'ytm-acts' },
          list.length ? E('button', { type: 'button', class: 'ytm-btn pri', onclick: () => play(list[0], { queue: list, index: 0, qname: title }) }, I('play', 16), '모두 재생') : null,
          list.length > 1 ? E('button', { type: 'button', class: 'ytm-btn', onclick: () => { const s = shuffle(list); play(s[0], { queue: s, index: 0, qname: title }); } }, I('shuffle', 16), '섞어서 재생') : null,
          del)));
      if (!list.length) { box.append(empty('아직 동영상이 없어요.')); return; }
      box.append(E('div', { class: 'ytm-grid rows' }, list.map((v, i) => {
        const row = E('div', { class: 'ytm-rowx' }, card(v, { row: true, queue: list, qname: title, num: i + 1 }),
          E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '목록에서 빼기', title: '목록에서 빼기', onclick: () => {
            list.splice(list.indexOf(v), 1); ST.save(); row.remove();
          } }, I('x', 18)));
        return row;
      })));
    },
    async search(box, args) {
      const types = [['video', '동영상'], ['shorts', '쇼츠'], ['channel', '채널'], ['playlist', '재생목록']];
      const curType = args.type === 'video' && args.dur === 'short' ? 'shorts' : args.type;
      const set = (o) => { V.cur.args = { ...args, ...o }; render(); };
      const sel = E('select', { class: 'ytm-sel', 'aria-label': '정렬', onchange: (e) => set({ order: e.target.value }) },
        [['relevance', '관련성 순'], ['date', '최신 순'], ['viewCount', '조회수 순'], ['rating', '평점 순']].map(([v, n]) => E('option', { value: v, selected: v === args.order }, n)));
      const lens = curType === 'video' ? E('select', { class: 'ytm-sel', 'aria-label': '길이', onchange: (e) => set({ dur: e.target.value }) },
        [['', '모든 길이'], ['short', '4분 미만'], ['medium', '4~20분'], ['long', '20분 이상']].map(([v, n]) => E('option', { value: v, selected: v === args.dur }, n))) : null;
      box.append(E('div', { class: 'ytm-filters' },
        E('div', { class: 'ytm-chips' }, types.map(([v, n]) => E('button', { type: 'button', class: 'ytm-chip' + (v === curType ? ' on' : ''),
          onclick: () => set(v === 'shorts' ? { type: 'video', dur: 'short' } : { type: v, dur: '' }) }, n))),
        E('div', { class: 'ytm-fsel' }, sel, lens)));
      const params = (page) => ({ q: args.q, type: args.type, order: args.order, dur: args.dur, page });
      const top = E('div', { class: 'ytm-topch' });
      box.append(top);
      const learnt = (p) => call('search', params(p)).then((d) => {
        if (!p && args.type === 'video') { learnSearch(args.q, d.items); if (curType !== 'shorts') findChannel(args.q, d.items, top); }
        return d;
      });
      if (args.type === 'channel') await paged(box, (p) => call('search', params(p)), { rows: true, make: channelCard, empty: '찾는 채널이 없어요.' });
      else if (args.type === 'playlist') await paged(box, (p) => call('search', params(p)), { rows: true, make: plCard, empty: '찾는 재생목록이 없어요.' });
      else if (curType === 'shorts') await paged(box, learnt, { tall: true, queue: true, qname: '검색한 쇼츠', empty: '찾는 쇼츠가 없어요.' });
      else await paged(box, learnt, { g3: true, queue: true, qname: `'${args.q}' 검색 결과`, empty: '검색 결과가 없어요. 다른 낱말로 찾아 보세요.' });
    },
    async watch(box, args, alive) {
      const base = (P.cur && P.cur.id === args.id) ? P.cur : null;
      if (!base) { const v = { id: args.id, title: '' }; play(v, { silent: true }); }
      const tall = isShort(P.cur);
      const ph = E('div', { class: 'ytm-ph' + (tall ? ' tall' : '') });
      const left = E('div', { class: 'ytm-wl' }, ph);
      const right = E('aside', { class: 'ytm-wr' });
      box.append(E('div', { class: 'ytm-watch' }, left, right));
      R.ro.disconnect();
      R.ro.observe(ph);
      placePlayer();
      const info = E('div', { class: 'ytm-info' }, loading());
      left.append(info);
      drawQueue(right);
      let d;
      try { d = await call('video', { id: args.id }); } catch (e) { if (alive()) info.replaceChildren(errBox(e.message)); return; }
      if (!alive()) return;
      const v = Object.assign(d.video, { short: P.cur && P.cur.id === d.video.id ? P.cur.short : undefined });
      if (P.cur && P.cur.id === v.id) { Object.assign(P.cur, v); R.mTitle.textContent = v.title; ST.get().history[0] && ST.get().history[0].id === v.id && Object.assign(ST.get().history[0], slim(v)); ST.save(); }
      const ch = d.channel || { id: v.channelId, title: v.channelTitle };
      if (!P.learnt || P.learnt !== v.id) { P.learnt = v.id; learnVideo(v, 3); }
      // 제목·버튼
      const likeB = actBtn('like', '좋아요', () => { const on = toggle('liked', v); if (on) learnVideo(v, 4); likeB.classList.toggle('on', on); say(on ? '좋아요 표시한 동영상에 담았어요.' : '좋아요를 취소했어요.'); }, has('liked', v.id));
      if (v.likes != null) likeB.append(E('span', { class: 'ytm-cnt' }, kNum(v.likes)));
      const laterB = actBtn('clock', '나중에 볼 동영상', () => { const on = toggle('later', v); if (on) learnVideo(v, 2); laterB.classList.toggle('on', on); say(on ? '나중에 볼 동영상에 담았어요.' : '나중에 볼 동영상에서 뺐어요.'); }, has('later', v.id));
      const loopB = actBtn('loop', '반복', () => { P.loop = !P.loop; loopB.classList.toggle('on', P.loop); say(P.loop ? '이 영상을 계속 반복해요.' : '반복을 껐어요.'); }, P.loop);
      info.replaceChildren(
        E('h1', { class: 'ytm-title' }, v.title),
        E('div', { class: 'ytm-chrow' },
          E('button', { type: 'button', class: 'ytm-chl', onclick: () => go('channel', { id: ch.id }) }, avatarEl(ch.thumb, ch.title, 44),
            E('span', null, E('b', null, ch.title), E('i', null, ch.subs != null ? '구독자 ' + kNum(ch.subs) + '명' : ''))),
          subBtn(ch)),
        E('div', { class: 'ytm-acts' }, likeB, laterB,
          actBtn('save', '재생목록에 저장', () => saveSheet(v)),
          actBtn('share', SOLO ? '공유' : '채팅방에 공유', () => shareSheet(v)),
          loopB,
          E('a', { class: 'ytm-btn', href: watchUrl(v.id, P.time), target: '_blank', rel: 'noopener noreferrer', onclick: () => cmd('pauseVideo') }, I('out', 16), '유튜브에서 열기')),
        descBox(v),
        commentsBox(v));
      // 오른쪽: 다음 영상 후보
      const upnext = [];
      const more = E('div', { class: 'ytm-grid rows ytm-side' }, loading());
      right.append(E('div', { class: 'ytm-auto' },
        E('b', null, '다음 영상'),
        E('label', { class: 'ytm-sw' }, '자동 재생',
          E('input', { type: 'checkbox', checked: ST.get().opt.autoplay, onchange: (e) => { ST.get().opt.autoplay = e.target.checked; ST.save(); } }), E('i'))), more);
      const [a, b] = await Promise.all([
        call('channelVideos', { id: v.channelId }).catch(() => ({ items: [] })),
        call('popular', { cat: v.cat || '' }).catch(() => ({ items: [] }))]);
      if (!alive()) return;
      for (const x of [...a.items.slice(0, 8), ...b.items]) if (x.id !== v.id && !upnext.some((y) => y.id === x.id)) upnext.push(x);
      P.upnext = upnext;
      more.replaceChildren(...upnext.slice(0, 20).map((x) => card(x, { row: true })));
      if (!upnext.length) more.replaceChildren(E('p', { class: 'ytm-note' }, '추천할 영상을 찾지 못했어요.'));
      placePlayer();
    },
    async channel(box, args, alive) {
      box.append(loading());
      const c = await call('channel', { id: args.id });
      if (!alive()) return;
      const tab = args.tab || 'videos';
      const area = E('div');
      box.replaceChildren(
        c.banner ? E('div', { class: 'ytm-banner' }, (() => { const im = E('img', { src: c.banner, alt: '', referrerpolicy: 'no-referrer' }); im.addEventListener('error', () => im.parentNode.remove()); return im; })()) : '',
        E('div', { class: 'ytm-chead' }, avatarEl(c.thumb, c.title, 96),
          E('div', null, E('h1', { class: 'ytm-title' }, c.title),
            E('p', { class: 'ytm-note' }, [c.handle, c.subs != null ? '구독자 ' + kNum(c.subs) + '명' : '', c.videos != null ? '동영상 ' + kNum(c.videos) + '개' : ''].filter(Boolean).join(' · ')),
            subBtn(c))),
        E('div', { class: 'ytm-tabs' }, [['videos', '동영상'], ['playlists', '재생목록'], ['about', '정보']].map(([k, n]) =>
          E('button', { type: 'button', class: k === tab ? 'on' : '', onclick: () => { V.cur.args = { ...args, tab: k }; render(); } }, n))),
        area);
      if (tab === 'videos') await paged(area, (page) => call('channelVideos', { id: c.id, page }), { queue: true, qname: c.title + ' 최신 영상', noChannel: true });
      else if (tab === 'playlists') await paged(area, (page) => call('channelPlaylists', { id: c.id, page }), { rows: true, make: plCard, empty: '공개된 재생목록이 없어요.' });
      else area.append(E('div', { class: 'ytm-about' }, E('p', null, c.desc || '채널 설명이 없어요.'),
        E('p', { class: 'ytm-note' }, c.views != null ? '총 조회수 ' + kNum(c.views) + '회' : ''),
        E('a', { class: 'ytm-btn', href: 'https://www.youtube.com/channel/' + c.id, target: '_blank', rel: 'noopener noreferrer' }, I('out', 16), '유튜브에서 채널 열기')));
    },
    async playlist(box, args, alive) {
      box.append(loading());
      const d = await call('playlist', { id: args.id });
      if (!alive()) return;
      const items = d.items;
      const info = d.info || { title: '재생목록', channelTitle: '' };
      box.replaceChildren(E('div', { class: 'ytm-plh' },
        E('div', null, E('h2', { class: 'ytm-h2' }, info.title), E('p', { class: 'ytm-note' }, [info.channelTitle, (info.count ?? items.length) + '개 동영상'].filter(Boolean).join(' · '))),
        E('div', { class: 'ytm-acts' },
          items.length ? E('button', { type: 'button', class: 'ytm-btn pri', onclick: () => play(items[0], { queue: items, index: 0, qname: info.title }) }, I('play', 16), '모두 재생') : null,
          items.length > 1 ? E('button', { type: 'button', class: 'ytm-btn', onclick: () => { const s = shuffle(items); play(s[0], { queue: s, index: 0, qname: info.title }); } }, I('shuffle', 16), '섞어서 재생') : null)));
      const grid = E('div', { class: 'ytm-grid rows' }, items.map((v, i) => card(v, { row: true, queue: items, qname: info.title, num: i + 1 })));
      box.append(items.length ? grid : empty('볼 수 있는 영상이 없어요.'));
      let tok = d.next;
      if (tok) {
        const more = E('button', { type: 'button', class: 'ytm-more' }, '더 보기');
        more.addEventListener('click', async () => {
          more.disabled = true;
          try {
            const n = await call('playlist', { id: args.id, page: tok });
            const start = items.length;
            items.push(...n.items);
            grid.append(...n.items.map((v, i) => card(v, { row: true, queue: items, qname: info.title, num: start + i + 1 })));
            tok = n.next;
            more.hidden = !tok;
          } catch (e) { say(e.message); }
          more.disabled = false;
        });
        box.append(more);
      }
    }
  };
  // 검색어가 채널 이름과 같거나 거의 같으면, 그 채널을 검색 결과 맨 위에 보여 줘요 (사용량 1)
  const norm = (x) => String(x || '').toLowerCase().replace(/^@/, '').replace(/[\s\-_.·,'"!?()[\]{}|/\\:;~]+/g, '').replace(/(official|공식|channel|채널|tv)$/g, '');
  function findChannel(q, items, slot) {
    const nq = norm(q);
    if (nq.length < 2) return;
    const counts = new Map();
    for (const v of items.slice(0, 20)) counts.set(v.channelId, (counts.get(v.channelId) || 0) + 1);
    let best = null, bestScore = 0;
    for (const v of items.slice(0, 20)) {
      const nc = norm(v.channelTitle);
      if (!nc) continue;
      let sc = 0;
      if (nc === nq) sc = 10;
      else if (nc.length >= 2 && (nc.includes(nq) || nq.includes(nc))) sc = 5 + Math.min(nq.length, nc.length) / Math.max(nq.length, nc.length) * 3;
      if (sc) sc += counts.get(v.channelId) || 0;
      if (sc > bestScore) { bestScore = sc; best = v.channelId; }
    }
    if (!best || bestScore < 6) return;
    call('channel', { id: best }).then((c) => {
      if (!slot.isConnected) return;
      slot.replaceChildren(channelCard(c), E('div', { class: 'ytm-line' }));
      placePlayer();
    }).catch(() => {});
  }
  function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
  function actBtn(ic, label, fn, on) {
    return E('button', { type: 'button', class: 'ytm-btn' + (on ? ' on' : ''), onclick: fn }, I(ic, 16), label);
  }

  // 설명: 시간(1:23)을 누르면 그 장면으로, 주소는 링크로
  function richText(node, text) {
    const re = /(https?:\/\/[^\s<>"']+)|(\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b)/g;
    let i = 0;
    for (const m of text.matchAll(re)) {
      node.append(text.slice(i, m.index));
      if (m[1]) {
        const url = m[1];
        const a = E('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, url);
        const id = ytIdOf(url);
        if (id) a.addEventListener('click', (e) => { e.preventDefault(); play({ id, title: '' }); });
        node.append(a);
      } else {
        const s = toSec(m[2]);
        node.append(E('button', { type: 'button', class: 'ytm-ts', onclick: () => seek(s) }, m[2]));
      }
      i = m.index + m[0].length;
    }
    node.append(text.slice(i));
  }
  function descBox(v) {
    const body = E('div', { class: 'ytm-dtext' });
    richText(body, v.desc || '설명이 없어요.');
    const box = E('div', { class: 'ytm-desc' + ((v.desc || '').length > 220 || (v.desc || '').split('\n').length > 4 ? ' fold' : '') },
      E('b', null, [views(v.views), v.at ? new Date(v.at).toLocaleDateString('ko-KR') : '', v.live === 'live' ? '실시간 방송 중' : ''].filter(Boolean).join(' · ')),
      body,
      v.tags && v.tags.length ? E('div', { class: 'ytm-tags' }, v.tags.slice(0, 8).map((t) => E('button', { type: 'button', onclick: () => runSearch(t) }, '#' + t))) : null);
    if (box.classList.contains('fold')) {
      const t = E('button', { type: 'button', class: 'ytm-fold' }, '더보기');
      t.addEventListener('click', () => { const f = box.classList.toggle('fold'); t.textContent = f ? '더보기' : '간략히'; placePlayer(); });
      box.append(t);
    }
    return box;
  }
  function commentsBox(v) {
    const wrap = E('section', { class: 'ytm-cms' });
    let order = 'relevance';
    const draw = async () => {
      const list = E('div', { class: 'ytm-cml' });
      wrap.replaceChildren(
        E('div', { class: 'ytm-sech' }, E('h2', null, '댓글', v.comments != null ? E('small', null, kNum(v.comments) + '개') : null),
          E('select', { class: 'ytm-sel', 'aria-label': '댓글 정렬', onchange: (e) => { order = e.target.value; draw(); } },
            E('option', { value: 'relevance', selected: order === 'relevance' }, '인기 댓글순'), E('option', { value: 'time', selected: order === 'time' }, '최신순'))),
        E('p', { class: 'ytm-note' }, '댓글은 읽기만 할 수 있어요. 댓글을 달려면 [유튜브에서 열기]를 눌러 주세요.'),
        list);
      await paged(list, (page) => call('comments', { id: v.id, order, page }).then((d) => {
        if (d.disabled) return { items: [{ id: 'off', off: true }], next: null };
        d.items.forEach((c, i) => { c.id = (page || '') + ':' + i; });
        return d;
      }), { rows: true, make: (c) => c.off ? E('p', { class: 'ytm-note' }, '이 영상은 댓글이 꺼져 있어요.') : commentEl(c), empty: '아직 댓글이 없어요.' });
    };
    // 댓글은 화면 아래로 내려왔을 때 불러와요 (사용량 아끼기)
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); draw().catch((e) => wrap.replaceChildren(errBox(e.message))); } }, { rootMargin: '300px' });
    wrap.append(E('div', { class: 'ytm-note' }, '댓글'));
    setTimeout(() => io.observe(wrap), 0);
    return wrap;
  }
  function commentEl(c, reply) {
    const body = E('p', { class: 'ytm-ctext' });
    richText(body, c.text);
    const el = E('div', { class: 'ytm-cm' + (reply ? ' reply' : '') }, avatarEl(c.thumb, c.author, reply ? 28 : 38),
      E('div', null,
        E('div', { class: 'ytm-cmeta' }, E('b', null, c.author), E('i', null, ago(c.at) + (c.edited ? ' (수정됨)' : ''))),
        body,
        E('div', { class: 'ytm-cmeta' }, c.likes ? E('i', null, '👍 ' + kNum(c.likes)) : null),
        c.replies && c.replies.length ? (() => {
          const box = E('div', { class: 'ytm-reps', hidden: true }, c.replies.map((r) => commentEl(r, true)),
            c.replyCount > c.replies.length ? E('p', { class: 'ytm-note' }, `답글 ${c.replyCount - c.replies.length}개는 유튜브에서 볼 수 있어요.`) : null);
          const t = E('button', { type: 'button', class: 'ytm-fold' }, `답글 ${c.replyCount}개`);
          t.addEventListener('click', () => { box.hidden = !box.hidden; placePlayer(); });
          return [t, box];
        })() : null));
    return el;
  }

  // ================= 아래쪽 창 (시트) =================
  function sheet(title, ...body) {
    closeSheet();
    const ov = E('div', { class: 'ytm-ov', onmousedown: (e) => { if (e.target === ov) closeSheet(); } },
      E('div', { class: 'ytm-sheet', role: 'dialog', 'aria-label': title },
        E('div', { class: 'ytm-shh' }, E('b', null, title), E('button', { type: 'button', class: 'ytm-ib', 'aria-label': '닫기', onclick: closeSheet }, I('x', 20))),
        E('div', { class: 'ytm-shb' }, body)));
    R.shell.append(ov);
    R.sheet = ov;
    const f = ov.querySelector('input, .ytm-shb button');
    if (f) f.focus();
  }
  function closeSheet() { if (R.sheet) { R.sheet.remove(); R.sheet = null; } }
  function newListSheet(then) {
    const inp = E('input', { class: 'ytm-inp', type: 'text', maxlength: 40, placeholder: '재생목록 이름', 'aria-label': '재생목록 이름' });
    const make = (e) => {
      e.preventDefault();
      const name = inp.value.trim();
      if (!name) return inp.focus();
      const l = { id: 'l' + Date.now().toString(36), name, items: [] };
      ST.get().lists.unshift(l);
      ST.save();
      closeSheet();
      if (then) then(l); else render();
    };
    sheet('새 재생목록', E('form', { class: 'ytm-row', onsubmit: make }, inp, E('button', { type: 'submit', class: 'ytm-btn pri' }, '만들기')));
  }
  function saveSheet(v) {
    const d = ST.get();
    const rows = d.lists.map((l) => {
      const on = l.items.some((x) => x.id === v.id);
      return E('label', { class: 'ytm-chk' }, E('input', { type: 'checkbox', checked: on, onchange: (e) => {
        if (e.target.checked) l.items.push(slim(v)); else l.items = l.items.filter((x) => x.id !== v.id);
        ST.save();
        say(e.target.checked ? `'${l.name}'에 담았어요.` : `'${l.name}'에서 뺐어요.`);
      } }), l.name, E('small', null, l.items.length + '개'));
    });
    sheet('재생목록에 저장',
      rows.length ? rows : E('p', { class: 'ytm-note' }, '아직 만든 재생목록이 없어요.'),
      E('button', { type: 'button', class: 'ytm-btn', onclick: () => newListSheet((l) => { l.items.push(slim(v)); ST.save(); say(`'${l.name}'을 만들고 담았어요.`); }) }, I('plus', 16), '새 재생목록 만들기'));
  }
  function chatTargets() {
    try {
      if (typeof S === 'undefined' || !S || !S.convs || typeof wsSend !== 'function') return [];
      const when = (c) => (c.last && new Date(c.last.at).getTime()) || 0;
      return [...S.convs.values()].sort((a, b) => when(b) - when(a)).map((c) => ({ id: c.id, name: typeof convName === 'function' ? convName(c) : '채팅방 ' + c.id }));
    } catch { return []; }
  }
  function shareSheet(v) {
    const withTime = E('input', { type: 'checkbox' });
    const link = () => (withTime.checked && P.cur && P.cur.id === v.id && P.time > 3 ? `https://youtu.be/${v.id}?t=${Math.floor(P.time)}` : `https://youtu.be/${v.id}`);
    const rooms = chatTargets();
    sheet(SOLO ? '공유' : '채팅방에 공유',
      E('label', { class: 'ytm-chk' }, withTime, '지금 보고 있는 장면부터 보이게', P.time > 3 ? E('small', null, fmtDur(P.time)) : null),
      E('button', { type: 'button', class: 'ytm-btn', onclick: async () => {
        try { await navigator.clipboard.writeText(link()); say('링크를 복사했어요.'); } catch { say(link()); }
      } }, I('copy', 16), '링크 복사'),
      rooms.length ? E('p', { class: 'ytm-note' }, '보낼 채팅방을 고르세요. 채팅방에서 영상 카드로 보여요.') : SOLO ? E('p', { class: 'ytm-note' }, '복사한 링크를 카톡이나 문자에 붙여 넣어 보내세요.') : E('p', { class: 'ytm-note' }, '보낼 수 있는 채팅방이 없어요.'),
      E('div', { class: 'ytm-rooms' }, rooms.map((r) => E('button', { type: 'button', class: 'ytm-room', onclick: (e) => {
        const ok = wsSend({ type: 'send', convId: r.id, text: `${v.title}\n${link()}`.trim() });
        if (ok === false) return say('연결이 끊겨서 보낼 수 없어요.');
        e.currentTarget.disabled = true;
        e.currentTarget.append(E('i', null, '보냄 ✓'));
        say(`'${r.name}'에 보냈어요.`);
      } }, E('b', null, r.name)))));
  }

  // ================= 플레이어 =================
  const P = { cur: null, frame: null, state: -1, time: 0, dur: 0, queue: [], qi: -1, qname: '', upnext: [], loop: false, heard: false, lastSave: 0 };
  function post(o) { try { if (P.frame && P.frame.contentWindow) P.frame.contentWindow.postMessage(JSON.stringify(o), EMBED); } catch { /* 무시 */ } }
  const cmd = (func, ...args) => post({ event: 'command', func, args });
  function play(v, opt = {}) {
    if (!R.root) build();
    if (!v || !/^[\w-]{11}$/.test(v.id)) return;
    if (opt.queue) { P.queue = opt.queue; P.qi = opt.index != null && opt.index >= 0 ? opt.index : opt.queue.findIndex((x) => x.id === v.id); P.qname = opt.qname || ''; }
    else if (!opt.keepQueue) { P.queue = []; P.qi = -1; P.qname = ''; }
    const same = P.cur && P.cur.id === v.id && P.frame;
    if (typeof closeYouTube === 'function') closeYouTube(); // 채팅방에서 보던 영상은 닫아요
    P.cur = { ...v };
    if (!same) loadFrame(P.cur, opt.start != null ? opt.start : resumeAt(v.id));
    addHistory(P.cur);
    R.mTitle.textContent = v.title || '재생 중';
    R.pw.classList.toggle('tall', isShort(P.cur));
    if (opt.silent) { placePlayer(); return; }
    if (R.root.classList.contains('bg') && opt.stay) { placePlayer(); return; }
    if (R.root.hidden) open();
    go('watch', { id: v.id }, !(V.cur && V.cur.view === 'watch'));
  }
  function loadFrame(v, start) {
    P.state = -1; P.time = start || 0; P.dur = v.dur || 0; P.heard = false;
    R.err.hidden = true;
    // 이미 켜진 플레이어가 있으면 그 안에서 영상만 바꿔요.
    // (휴대폰, 특히 아이폰은 새 플레이어를 만들면 다음 영상이 저절로 재생되지 않아서예요)
    if (P.frame && P.ready && document.contains(P.frame)) {
      P.state = -2;
      P.frame.title = v.title || 'YouTube 영상';
      cmd('loadVideoById', { videoId: v.id, startSeconds: start > 5 ? Math.floor(start) : 0 });
      return;
    }
    P.ready = false;
    const p = new URLSearchParams({ enablejsapi: 1, autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin, hl: 'ko', cc_lang_pref: 'ko', widget_referrer: location.origin });
    if (start > 5) p.set('start', Math.floor(start));
    P.frame = E('iframe', { src: `${EMBED}/embed/${v.id}?${p}`, title: v.title || 'YouTube 영상',
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
    P.frame.addEventListener('load', listen);
    R.frameBox.replaceChildren(P.frame);
    R.pw.hidden = false;
  }
  // 플레이어에게 "상태를 알려 줘" 하고 부탁해요 (재생 끝남·현재 시간 등을 알기 위해)
  function listen() {
    let n = 0;
    clearInterval(P.lt);
    const ping = () => { post({ event: 'listening', id: 1, channel: 'widget' }); if (++n > 20 || P.heard) clearInterval(P.lt); };
    ping();
    P.lt = setInterval(ping, 400);
  }
  window.addEventListener('message', (e) => {
    if (!P.frame || e.source !== P.frame.contentWindow || e.origin !== EMBED) return;
    let d;
    try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (!d || typeof d !== 'object') return;
    P.heard = true;
    if (d.event === 'onReady' || d.event === 'initialDelivery') P.ready = true;
    if (d.event === 'onStateChange') onState(d.info);
    else if (d.event === 'onError') onError(d.info);
    else if ((d.event === 'infoDelivery' || d.event === 'initialDelivery') && d.info) {
      if (typeof d.info.currentTime === 'number') P.time = d.info.currentTime;
      if (typeof d.info.duration === 'number' && d.info.duration > 0) P.dur = d.info.duration;
      if (typeof d.info.playerState === 'number') onState(d.info.playerState);
      if (d.info.videoData && P.cur && !P.cur.title && d.info.videoData.title) { P.cur.title = d.info.videoData.title; P.cur.channelTitle = d.info.videoData.author || ''; R.mTitle.textContent = P.cur.title; }
      if (P.cur && Date.now() - P.lastSave > 5000 && P.time > 0) { P.lastSave = Date.now(); setPos(P.cur.id, P.time, P.dur); }
    }
  });
  function onState(s) {
    if (s === P.state) return;
    P.state = s;
    R.mPlay.replaceChildren(I(s === 1 ? 'pause' : 'play', 18));
    if (s === 2 && P.cur) setPos(P.cur.id, P.time, P.dur);
    if (s === 0 && P.cur) {
      setPos(P.cur.id, 0, P.dur);
      if (P.loop) { cmd('seekTo', 0, true); cmd('playVideo'); }
      else if (ST.get().opt.autoplay || P.queue.length) next(false);
    }
  }
  function onError(code) {
    const blocked = code === 101 || code === 150 || code === 153;
    const v = P.cur;
    R.err.replaceChildren(
      E('b', null, DEMO && location.protocol === 'file:' ? '미리보기 파일에서는 유튜브 규칙 때문에 재생이 막힐 수 있어요. 디톡 사이트에 적용하면 정상적으로 재생돼요.' : blocked ? '이 영상은 영상 주인이 유튜브 밖에서 재생하지 못하게 막아 두었어요.' : code === 100 ? '영상이 지워졌거나 비공개로 바뀌었어요.' : '영상을 재생하지 못했어요.'),
      v ? E('a', { class: 'ytm-btn pri', href: watchUrl(v.id), target: '_blank', rel: 'noopener noreferrer' }, I('out', 16), '유튜브에서 보기') : null,
      E('button', { type: 'button', class: 'ytm-btn', onclick: () => next(true) }, I('next', 16), '다음 영상'));
    R.err.hidden = false;
  }
  function next(manual) {
    let v = null;
    if (P.queue.length && P.qi + 1 < P.queue.length) { P.qi += 1; v = P.queue[P.qi]; }
    else if (!P.queue.length || manual) {
      const seen = new Set(ST.get().history.slice(0, 30).map((h) => h.id));
      v = P.upnext.find((x) => !seen.has(x.id)) || P.upnext[0];
    }
    if (!v) { if (manual) say('다음 영상이 없어요.'); return; }
    const onWatch = R.root.classList.contains('open') && V.cur && V.cur.view === 'watch';
    play(v, { keepQueue: true, silent: !onWatch, stay: true });
  }
  function seek(s) {
    if (!P.cur) return;
    cmd('seekTo', s, true);
    cmd('playVideo');
    R.main.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function stop() {
    if (P.cur && P.time) setPos(P.cur.id, P.time, P.dur);
    clearInterval(P.lt);
    P.cur = null; P.frame = null; P.ready = false; P.queue = []; P.qi = -1; P.upnext = []; P.state = -1;
    if (R.frameBox) R.frameBox.replaceChildren();
    if (R.pw) { R.pw.hidden = true; R.pw.classList.remove('mini', 'tall'); }
    if (R.root && R.root.classList.contains('bg') && !SOLO) { R.root.classList.remove('bg'); closeAll(); }
  }
  // 영상 화면이면 제자리(큰 화면)에, 다른 화면이면 오른쪽 아래 작은 창으로
  function placePlayer() {
    if (!R.pw || !P.cur) return;
    const ph = R.root.classList.contains('open') && V.cur && V.cur.view === 'watch' ? R.view.querySelector('.ytm-ph') : null;
    R.pw.classList.toggle('mini', !ph);
    if (ph) {
      const a = ph.getBoundingClientRect(), b = R.main.getBoundingClientRect();
      R.pw.style.cssText = `top:${a.top - b.top + R.main.scrollTop}px;left:${a.left - b.left + R.main.scrollLeft}px;width:${a.width}px;height:${a.height}px`;
    } else R.pw.style.cssText = '';
  }
  function drawQueue(right) {
    if (!P.queue.length || P.queue.length < 2) return;
    const box = E('div', { class: 'ytm-queue' },
      E('div', { class: 'ytm-qh' }, E('b', null, P.qname || '재생 대기열'), E('i', null, `${P.qi + 1} / ${P.queue.length}`)),
      E('div', { class: 'ytm-ql' }, P.queue.map((v, i) => {
        const b = card(v, { row: true, queue: P.queue, qname: P.qname, num: i === P.qi ? '▶' : i + 1 });
        if (i === P.qi) b.classList.add('now');
        return b;
      })));
    right.append(box);
    const now = box.querySelector('.now');
    if (now) setTimeout(() => { now.parentNode.scrollTop = now.offsetTop - now.parentNode.offsetTop - 8; }, 0);
  }

  // ================= 디톡 왼쪽 메뉴에 버튼 달기 =================
  function hookRail() {
    const rail = document.querySelector('#root .rail');
    if (!rail) { if (R.root && !R.root.hidden && !DEMO) closeAll(); return; }
    if (rail.querySelector('.ytm-rail') || !S.yt) return;
    const btn = E('button', { type: 'button', class: 'rail-b ytm-rail', 'aria-label': '유튜브', title: '유튜브', onclick: () => (R.root && R.root.classList.contains('open') ? hide() : open()) }, I('yt', 23));
    btn.dataset.nav = 'youtube';
    const set = rail.querySelector('.rail-b[data-nav="settings"]');
    if (set) set.after(btn); else rail.append(btn);
  }
  const rootEl = document.getElementById('root');
  if (rootEl) new MutationObserver(hookRail).observe(rootEl, { childList: true, subtree: false });
  hookRail();
  if (SOLO) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open(); }

  // 다른 코드에서 쓸 수 있게: DtalkYouTube.open(), DtalkYouTube.play('영상ID')
  window.DtalkYouTube = {
    open,
    rail: hookRail,
    close: closeAll,
    play: (id, title) => { const v = { id: ytIdOf(id) || id, title: title || '' }; play(v); },
    search: (q) => { open(); runSearch(q); }
  };

  // ================= 미리보기용 예시 데이터 (YTM_DEMO일 때만) =================
  function demoCall(op, q) {
    const D = window.YTM_DEMO_DATA || { videos: [], channels: [] };
    const page = (list) => ({ items: list.map((v) => ({ ...v })), next: null });
    const wait = (x) => new Promise((r) => setTimeout(() => r(x), 250));
    const byCh = (id) => D.videos.filter((v) => v.channelId === id);
    switch (op) {
      case 'popular': return wait(page(q.cat ? D.videos.filter((v) => v.cat === q.cat) : D.videos));
      case 'search':
        if (q.type === 'channel') return wait(page(D.channels));
        if (q.type === 'playlist') return wait(page(D.playlists || []));
        return wait(page(q.dur === 'short' ? D.videos.filter((v) => v.dur <= 60) : D.videos));
      case 'video': { const v = D.videos.find((x) => x.id === q.id) || { id: q.id, title: '유튜브 영상', channelId: D.channels[0].id, channelTitle: D.channels[0].title, desc: '' };
        return wait({ video: { ...v }, channel: D.channels.find((c) => c.id === v.channelId) || null }); }
      case 'channel': return wait(D.channels.find((c) => c.id === q.id) || D.channels[0]);
      case 'channelVideos': return wait(page(byCh(q.id)));
      case 'channelPlaylists': return wait(page((D.playlists || []).filter((p) => p.channelId === q.id)));
      case 'playlist': { const p = (D.playlists || []).find((x) => x.id === q.id) || (D.playlists || [])[0]; return wait({ info: p, items: D.videos.filter((v) => p && p.ids.includes(v.id)), next: null }); }
      case 'comments': return wait({ items: D.comments || [], next: null });
      case 'feed': { const ids = String(q.ids).split(','); return wait(page(D.videos.filter((v) => ids.includes(v.channelId)))); }
      default: return Promise.reject(new Error('없는 요청이에요.'));
    }
  }
})();
