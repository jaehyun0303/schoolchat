'use strict';
/* 디톡 프론트엔드 — 빌드 없이 동작하는 단일 파일 SPA */

// ---------- 유틸 ----------
const $ = (sel, el = document) => el.querySelector(sel);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
}
function fill(el, ...kids) { el.replaceChildren(); add(el, kids); }
function svg(markup, size = 22, stroke = 'currentColor', sw = 1.8) {
  const t = document.createElement('template');
  t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markup}</svg>`;
  return t.content.firstChild;
}
const IC = {
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  friends: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.8.7 3 2.4 3 5.2"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  clip: '<path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6C3.9 9.3 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
  reply: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/>'
};

const PALETTE = [['#E0E7FF', '#3730A3'], ['#DBF3E6', '#14633C'], ['#FDE7D9', '#8A3A12'], ['#E4E1FB', '#4B3AA8'],
  ['#D9EEF8', '#14597A'], ['#F8E1EA', '#8E2A52'], ['#EDEFF4', '#4A5062']];
const colorOf = (id) => PALETTE[Math.abs(id) % PALETTE.length];
const firstChar = (s) => [...(s || '?')][0];

function avatar(kind, id, label, size, online) {
  const [bg, fg] = colorOf(id);
  const pic = kind === 'dm' && S.users.get(id)?.avatar;
  const el = h('span', { class: 'av', style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px` },
    pic ? h('img', { class: 'av-c av-img', src: pic, alt: '' })
      : h('span', { class: 'av-c' + (kind === 'room' ? ' sq' : ''), style: `background:${bg};color:${fg}` }, kind === 'room' ? '#' : firstChar(label)));
  if (online !== undefined) el.append(h('span', { class: 'dot ' + (online ? 'on' : 'off'), role: 'img', 'aria-label': online ? '온라인' : '오프라인' }));
  return el;
}

function fmtTime(at) {
  return new Date(at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
}
function dayKey(at) { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; }
function dayLabel(at) {
  const d = new Date(at), now = new Date();
  const diff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (diff === 0) return '오늘';
  if (diff === 1) return '어제';
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}
function listTime(at) {
  const d = dayLabel(at);
  if (d === '오늘') return fmtTime(at);
  if (d === '어제') return '어제';
  const x = new Date(at);
  return `${x.getMonth() + 1}/${x.getDate()}`;
}
function ago(at) {
  if (!at) return '접속 기록 없음';
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return '방금 전';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  const days = Math.floor(s / 86400);
  return days === 1 ? '어제' : `${days}일 전`;
}

async function api(path, body, method) {
  const res = await fetch(path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin'
  });
  let data = {};
  try { data = await res.json(); } catch { /* 빈 응답 */ }
  if (!res.ok) {
    const err = new Error(data.error || '문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
    err.status = res.status;
    throw err;
  }
  return data;
}

let toastTimer;
function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2800);
}

// ---------- 상태 ----------
const S = {
  me: null,
  users: new Map(),
  convs: new Map(),
  msgs: new Map(),     // convId -> 메시지 배열
  more: new Map(),
  editing: null,     // convId -> 더 불러올 메시지가 있는지
  active: null,
  nav: 'chats',        // chats | friends | settings
  tab: 'all',
  q: '',
  find: '',
  drafts: new Map(),
  reply: null,         // 답장할 메시지 { convId, id }
  blocked: new Set(),  // 내가 차단한 사용자 id
  ws: null,
  wsTimer: null,
  retry: 0
};
const root = $('#root');

// ---------- 인증 화면 ----------
function brandPanel(kind) {
  const logo = h('div', { class: 'logo' }, h('div', { class: 'logo-mark' }, svg(IC.chat, 24, '#fff', 2)), h('span', { class: 'logo-name' }, '디톡'));
  if (kind === 'login') {
    const row = (n, i, on, text) => h('div', { class: 'fstat-row' },
      h('span', { class: 'av', style: 'width:36px;height:36px;font-size:15px;--ring:#222638' },
        h('span', { class: 'av-c', style: `background:${colorOf(i)[0]};color:${colorOf(i)[1]}` }, n),
        h('span', { class: 'dot ' + (on ? 'on' : 'off'), style: 'width:12px;height:12px;right:-2px;bottom:-2px' })),
      h('span', { class: 'nm' }, n === '민' ? '민준' : n === '서' ? '서연' : '도윤'),
      h('span', { class: 'st', style: `color:${on ? '#6EE7A8' : '#B4BACB'}` }, text));
    return h('section', { class: 'brand' }, logo,
      h('h1', null, '친구랑 바로 이어지는', h('br'), '우리 반 채팅'),
      h('p', null, '디벗으로 로그인하고 채팅방을 만들고, 친구와 1:1로 대화해 보세요. 친구가 지금 접속 중인지도 바로 보여요.'),
      h('div', { class: 'brand-foot' }, h('div', { class: 'fstat' },
        h('div', { class: 'fstat-h' }, '친구 상태'),
        row('민', 1, true, '온라인'), row('서', 2, true, '온라인'), row('도', 6, false, '2시간 전 접속'))));
  }
  const feat = (icon, title, desc) => h('div', { class: 'feat-i' },
    h('div', { class: 'ic' }, icon), h('div', null, h('b', null, title), h('span', { class: 'd' }, desc)));
  return h('section', { class: 'brand' }, logo,
    h('h1', null, '1분이면 끝나는', h('br'), '가입 신청'),
    h('p', null, '닉네임과 비밀번호만 정하면 돼요. 운영자가 허락하면 친구를 찾아 대화를 시작할 수 있어요.'),
    h('div', { class: 'brand-foot' }, h('div', { class: 'feat' },
      feat(svg(IC.friends, 20, '#C7CCFF'), '채팅방 만들기', '반, 동아리, 팀별로 방을 만들어요'),
      feat(svg(IC.chat, 20, '#C7CCFF'), '1:1 개인 채팅', '친구와 조용히 따로 이야기해요'),
      feat(h('span', { style: 'width:14px;height:14px;border-radius:50%;background:#12B76A;box-shadow:0 0 0 3px #2F3560' }), '온라인 · 오프라인 표시', '친구가 접속 중인지 한눈에 봐요'))));
}

function pwField(id, placeholder, autocomplete) {
  const input = h('input', { id, class: 'inp', type: 'password', placeholder, autocomplete, required: true, maxlength: 100 });
  let shown = false;
  const btn = h('button', { type: 'button', class: 'pw-eye', 'aria-label': '비밀번호 보기' }, svg(IC.eye, 20, '#5B6172'));
  btn.addEventListener('click', () => {
    shown = !shown;
    input.type = shown ? 'text' : 'password';
    btn.setAttribute('aria-label', shown ? '비밀번호 숨기기' : '비밀번호 보기');
    btn.replaceChildren(svg(shown ? IC.eyeOff : IC.eye, 20, '#5B6172'));
  });
  return { input, node: h('div', { class: 'pw-wrap' }, input, btn) };
}

function showLogin() {
  const err = h('div', { class: 'err', role: 'alert' });
  const id = h('input', { id: 'id', class: 'inp', type: 'text', placeholder: '아이디를 입력하세요', autocomplete: 'username', required: true, autocapitalize: 'none', maxlength: 20 });
  const pw = pwField('pw', '비밀번호를 입력하세요', 'current-password');
  const remember = h('input', { type: 'checkbox', checked: true });
  const submit = h('button', { class: 'btn-primary', type: 'submit' }, '로그인');
  const form = h('form', { class: 'form', novalidate: true },
    h('h2', null, '다시 만나서 반가워요'), h('p', { class: 'sub' }, '디톡 계정으로 로그인하세요.'), err,
    h('label', { class: 'l', for: 'id' }, '아이디'), id,
    h('label', { class: 'l', for: 'pw' }, '비밀번호'), pw.node,
    h('div', { class: 'row-between' }, h('label', { class: 'chk' }, remember, '로그인 상태 유지')),
    submit,
    h('div', { class: 'divider' }, h('i'), h('span', null, '처음이신가요?'), h('i')),
    h('button', { type: 'button', class: 'btn-line', onclick: showSignup }, '회원가입'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.classList.remove('on');
    if (!id.value.trim() || !pw.input.value) { err.textContent = '아이디와 비밀번호를 입력해 주세요.'; err.classList.add('on'); return; }
    submit.disabled = true;
    try {
      const r = await api('/api/login', { username: id.value.trim(), password: pw.input.value, remember: remember.checked });
      if (r.wait) return showWait();
      await boot();
    } catch (ex) { err.textContent = ex.message; err.classList.add('on'); submit.disabled = false; }
  });
  root.replaceChildren(h('main', { class: 'auth' }, brandPanel('login'), h('section', { class: 'form-side' }, form)));
  id.focus();
}

function showSignup() {
  const err = h('div', { class: 'err', role: 'alert' });
  const nick = h('input', { id: 'nick', class: 'inp', type: 'text', placeholder: '예: 하늘이', maxlength: 12, autocomplete: 'nickname', required: true });
  const uid = h('input', { id: 'uid', class: 'inp', type: 'text', placeholder: '영문, 숫자 4자 이상', autocomplete: 'username', autocapitalize: 'none', maxlength: 20, required: true });
  const hint = h('div', { class: 'hint', 'aria-live': 'polite' });
  const pw1 = pwField('pw1', '8자 이상', 'new-password');
  const bars = [h('i'), h('i'), h('i')];
  const lvl = h('span');
  const pw2 = h('input', { id: 'pw2', class: 'inp', type: 'password', placeholder: '비밀번호를 한 번 더 입력', autocomplete: 'new-password', maxlength: 100, required: true });
  const terms = h('input', { type: 'checkbox' });
  const submit = h('button', { class: 'btn-primary', type: 'submit' }, '가입 신청하기');
  let idOk = false, checkedFor = '';

  async function checkId() {
    const v = uid.value.trim().toLowerCase();
    if (!v) { hint.className = 'hint'; hint.replaceChildren(); return false; }
    try {
      const r = await api('/api/username-check?u=' + encodeURIComponent(v));
      idOk = r.ok; checkedFor = v;
      hint.className = 'hint ' + (r.ok ? 'ok' : 'no');
      hint.replaceChildren(...(r.ok ? [svg(IC.check, 16, '#067647', 2.4), '사용할 수 있는 아이디예요'] : [r.reason]));
      return r.ok;
    } catch (ex) { hint.className = 'hint no'; hint.textContent = ex.message; return false; }
  }
  uid.addEventListener('input', () => { idOk = false; hint.className = 'hint'; hint.replaceChildren(); });
  uid.addEventListener('blur', () => { if (uid.value.trim()) checkId(); });
  pw1.input.addEventListener('input', () => {
    const p = pw1.input.value;
    let score = 0;
    if (p.length >= 8) score++;
    if (/[a-z]/i.test(p) && /\d/.test(p)) score++;
    if (p.length >= 12 || /[^a-z0-9]/i.test(p)) score++;
    if (!p) score = 0;
    bars.forEach((b, i) => b.classList.toggle('on', i < score));
    lvl.textContent = !p ? '' : ['약함', '약함', '보통', '강함'][score];
  });

  const form = h('form', { class: 'form signup', novalidate: true },
    h('button', { type: 'button', class: 'back', onclick: showLogin }, svg(IC.back, 18, '#5B6172', 2), '로그인으로'),
    h('h2', { style: 'margin-top:4px' }, '회원가입'),
    h('p', { class: 'sub', style: 'margin:8px 0 20px' }, '친구들이 알아볼 수 있는 닉네임을 정해 주세요. 운영자가 허락하면 바로 쓸 수 있어요.'), err,
    h('label', { class: 'l', for: 'nick', style: 'margin-bottom:6px' }, '닉네임'), nick,
    h('label', { class: 'l', for: 'uid', style: 'margin-bottom:6px' }, '아이디'),
    h('div', { class: 'inline' }, uid, h('button', { type: 'button', class: 'btn-ghost', style: 'height:50px', onclick: checkId }, '중복 확인')), hint,
    h('label', { class: 'l', for: 'pw1', style: 'margin-bottom:6px' }, '비밀번호'), pw1.node,
    h('div', { class: 'meter', style: 'margin-top:8px' }, ...bars, lvl),
    h('label', { class: 'l', for: 'pw2', style: 'margin-bottom:6px' }, '비밀번호 확인'), pw2,
    h('label', { class: 'chk', style: 'margin-bottom:0' }, terms, h('span', null, h('a', { href: '/terms.html', target: '_blank', style: 'text-decoration:underline' }, '이용약관·운영정책'), '과 ', h('a', { href: '/privacy.html', target: '_blank', style: 'text-decoration:underline' }, '개인정보처리방침'), '에 동의해요')),
    h('div', { class: 'hint', style: 'margin:0 0 6px 30px;min-height:0;font-size:12px' }, '만 14세 미만은 보호자(법정대리인) 동의가 필요할 수 있어요.'),
    submit);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.classList.remove('on');
    const fail = (m) => { err.textContent = m; err.classList.add('on'); };
    const name = nick.value.trim();
    if (!name) return fail('닉네임을 입력해 주세요.');
    const u = uid.value.trim().toLowerCase();
    if (!(idOk && checkedFor === u) && !(await checkId())) return fail('사용할 수 있는 아이디를 입력해 주세요.');
    if (pw1.input.value.length < 8) return fail('비밀번호는 8자 이상이어야 해요.');
    if (pw1.input.value !== pw2.value) return fail('비밀번호 확인이 일치하지 않아요.');
    if (!terms.checked) return fail('이용약관과 개인정보 처리에 동의해 주세요.');
    submit.disabled = true;
    try {
      const r = await api('/api/signup', { nickname: name, username: u, password: pw1.input.value });
      if (r.wait) return showWait();
      await boot();
    } catch (ex) { fail(ex.message); submit.disabled = false; }
  });
  root.replaceChildren(h('main', { class: 'auth signup' }, brandPanel('signup'), h('section', { class: 'form-side' }, form)));
  nick.focus();
}

// 가입 허락을 기다리는 화면. 허락이 떨어지면 저절로 디톡이 열려요
let waitT = 0;
async function showWait() {
  clearTimeout(waitT);
  const msg = h('p', { class: 'sub', role: 'status', style: 'margin:10px 0 22px;line-height:1.6' }, '운영자가 가입을 허락하면 이 화면이 저절로 디톡으로 바뀌어요. 창을 닫았다가 나중에 다시 와도 돼요.');
  const box = h('div', { class: 'form' }, h('div', { style: 'font-size:52px;line-height:1', 'aria-hidden': 'true' }, '⏳'), h('h2', { style: 'margin-top:14px' }, '허락을 기다리는 중이에요'), msg,
    h('button', { type: 'button', class: 'btn-primary', onclick: () => look(true) }, '지금 확인하기'),
    h('button', { type: 'button', class: 'btn-line', style: 'margin-top:10px', onclick: async () => { if (!confirm('가입 신청을 취소할까요? 적은 정보는 지워져요.')) return; clearTimeout(waitT); try { await api('/api/signup/cancel', {}); showLogin(); } catch (ex) { toast(ex.message); look(); } } }, '신청 취소하기'));
  root.replaceChildren(h('main', { class: 'auth' }, brandPanel('login'), h('section', { class: 'form-side' }, box)));
  async function look(tap) {
    clearTimeout(waitT); if (!box.isConnected) return; let r = null;
    try { r = await api('/api/signup/status'); } catch { /* 잠깐 끊겨도 다시 물어봐요 */ }
    if (!box.isConnected) return;
    if (r && r.state === 'ok') return boot();
    if (r && r.state !== 'wait') { showLogin(); return toast('가입이 허락되지 않았어요. 운영자에게 물어봐 주세요.'); }
    if (tap) toast(r ? '아직 기다리는 중이에요.' : '연결이 잠깐 끊겼어요.');
    waitT = setTimeout(look, document.hidden ? 60000 : 10000);
  }
  look();
}

// ---------- 데이터 헬퍼 ----------
const user = (id) => S.users.get(id) || { id, username: '', nickname: '알 수 없음', online: false, lastSeen: 0 };
const uidTag = (u) => u.username ? h('span', { class: 'uid' }, '@' + u.username) : null;
const peerOf = (c) => user(c.members.find((m) => m !== S.me.id) ?? S.me.id);
const convName = (c) => (c.kind === 'dm' ? peerOf(c).nickname : c.name);
const activeConv = () => S.convs.get(S.active);
const sortedConvs = () => [...S.convs.values()].sort((a, b) => (b.last?.at || b.createdAt) - (a.last?.at || a.createdAt));
const previewOf = (m) => (m.deleted ? '삭제된 메시지입니다' : m.image ? '사진을 보냈어요' : m.file ? '파일: ' + m.file.name : m.sticker ? '스티커를 보냈어요' : m.text.replace(/\s+/g, ' '));
const totalUnread = () => [...S.convs.values()].reduce((n, c) => n + c.unread, 0);
const isOpenRoom = (c) => c.kind === 'room' && c.visibility === 'public';
const isOwner = (c) => isOpenRoom(c) && c.ownerId === S.me.id;
const muteLeft = (c, uid) => { const t = c.mutes?.[uid]; return t && t > Date.now() ? t - Date.now() : 0; };
const minsLeft = (ms) => Math.max(1, Math.ceil(ms / 60000));
const voteNeed = (c) => Math.floor((c.members.length - 1) / 2) + 1;
const EMOJIS = ['😀', '😂', '🤣', '😊', '😍', '🥰', '😎', '🤔', '😅', '😭', '😡', '🥺', '😴', '🤯', '😱', '🙄', '😇', '🤫', '🫡', '🥳',
  '👍', '👎', '👏', '🙏', '💪', '🤝', '👋', '✌️', '🔥', '✨', '🎉', '💯', '❤️', '💔', '⭐', '✅', '❌', '❓', '‼️', '💤',
  '🍕', '🍔', '🍜', '🍰', '☕', '📚', '✏️', '🏫', '⚽', '🏀', '🎮', '🎵', '📸', '🌈', '☀️', '🌧️'];
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s){1,16}$/u;

function updateTitle() {
  const n = totalUnread();
  document.title = (n && !DLock.on() ? `(${n}) ` : '') + '디톡';
}

// ---------- 앱 화면 ----------
let el = {}; // 자주 쓰는 DOM 참조

function buildApp() {
  const railBtn = (key, label, icon) => {
    const b = h('button', { class: 'rail-b', 'aria-label': label, title: label, onclick: () => { S.nav = key; S.q = ''; el.search.value = ''; renderAll(); } }, svg(icon, 22));
    b.dataset.nav = key;
    return b;
  };
  el.railBadge = h('span', { class: 'badge', hidden: true });
  const chatBtn = railBtn('chats', '채팅', IC.chat);
  chatBtn.append(el.railBadge);
  el.rail = h('nav', { class: 'rail', 'aria-label': '메인 메뉴' },
    h('div', { class: 'logo-mark' }, svg(IC.chat, 24, '#fff', 2)),
    chatBtn, railBtn('friends', '친구', IC.friends), railBtn('settings', '설정', IC.settings),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 광장 가기', title: '디톡 광장 (차·배·전투기 오픈월드)', onclick: openPlaza }, h('span', { style: 'font-size:22px' }, '🌇')),
    h('button', { class: 'rail-b rail-racer', 'aria-label': '디톡 레이서 로비로 가기', title: '디톡 레이서 로비로 가기', onclick: openRacerLobby }, h('span', { style: 'font-size:22px' }, '🏎️')),
    h('button', { class: 'rail-b rail-rr', 'aria-label': '디톡 레이서 R 열기', title: '디톡 레이서 R (리얼 드리프트)', onclick: () => RR.open() }, h('span', { class: 'rr-railic' }, 'R')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '밤의 학교 로비로 가기', title: '밤의 학교 (임포스터 찾기)', onclick: openSpyLobby }, h('span', { style: 'font-size:22px' }, '🕵️')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 하늘섬 열기', title: '디톡 하늘섬 (캐고 쌓고 모험)', onclick: () => Sky.open() }, h('span', { style: 'font-size:22px' }, '🏝️')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 팡팡 열기', title: '디톡 팡팡 (3대3 난투)', onclick: () => Pop.open() }, h('span', { style: 'font-size:22px' }, '💥')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 일레븐 열기', title: '디톡 일레븐 (11대11 축구)', onclick: () => FC.open() }, h('span', { style: 'font-size:22px' }, '⚽')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 야구 열기', title: '디톡 야구 (3이닝 야구)', onclick: () => BB.open() }, h('span', { style: 'font-size:22px' }, '⚾')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 전략전 열기', title: '디톡 전략전 (자동 전투)', onclick: () => Tactic.open() }, h('span', { style: 'font-size:22px' }, '♟️')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '테트리스 열기', title: '테트리스 (새 창)', onclick: openTetris }, h('span', { style: 'font-size:22px' }, '🧱')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 FPS 테스트 모드 열기', title: '디톡 FPS 테스트 모드 (16인 생존, 5대5)', onclick: openFps }, h('span', { style: 'font-size:22px' }, '🔫')),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '주식 시장 보기', title: '주식 시장 보기', onclick: () => Stock.open() }, h('span', { style: 'font-size:22px' }, '📈')),
    h('button', { class: 'rail-b rail-apps', 'aria-label': '다른 앱 열기 (카톡·인스타·유튜브)', title: '카톡·인스타·유튜브 열기', onclick: openApps },
      svg('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>', 22)),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '리로스쿨 바로가기', title: '리로스쿨 바로가기 (Alt+R)', onclick: Riro.go }, h('span', { class: 'riro-ic' }, '리로')),
    h('div', { style: 'flex:1' }),
    h('button', { class: 'rail-b rail-sky', 'aria-label': '디톡 잠그기', title: '디톡 잠그기', onclick: DLock.quick }, h('span', { style: 'font-size:20px' }, '🔒')),
    (el.meAv = h('span')));

  el.sideTitle = h('h1');
  el.newBtn = h('button', { class: 'btn-new', onclick: openModal }, svg(IC.plus, 18, '#fff', 2.2), '새 채팅방');
  el.search = h('input', { id: 'q', type: 'text', placeholder: '채팅방, 친구 검색', autocomplete: 'off' });
  el.search.addEventListener('input', () => { S.q = el.search.value.trim().toLowerCase(); renderSide(); });
  el.tabs = h('div', { class: 'tabs' });
  el.banner = h('div', { class: 'online-banner' });
  // 게임은 작은 칸으로 모아서 채팅방 목록이 가려지지 않게 해요. 접으면 한 줄만 남아요
  const fold = () => { try { return localStorage.getItem('games-fold') === '1'; } catch { return false; } };
  const G8 = [['🏎️', '레이서', 'kart', openRacerLobby, '디톡 레이서 로비로 가기'], ['💥', '팡팡', 'pop', () => Pop.open(), '디톡 팡팡: 3대3 난투'], ['🕵️', '밤의 학교', 'spy', openSpyLobby, '밤의 학교: 임포스터 찾기'], ['🏝️', '하늘섬', 'sky', () => Sky.open(), '디톡 하늘섬: 캐고 쌓고 모험'], ['🏁', '레이서 R', 'rr', () => RR.open(), '디톡 레이서 R: 고개 타임어택'], ['⚽', '일레븐', 'fc', () => FC.open(), '디톡 일레븐: 11대11 축구'], ['⚾', '야구', 'bb', () => BB.open(), '디톡 야구: 로봇과 3이닝'], ['🏂', '스노우', 'snow', () => Snow.open(), '디톡 스노우 레이서: 눈밭을 달리고 날아요'], ['♟️', '전략전', 'tac', () => Tactic.open(), '디톡 전략전: 자동 전투'], ['🧱', '테트리스', 'tet', openTetris, '테트리스 (새 창)'], ['🔫', 'FPS 테스트', 'fps', openFps, '디톡 FPS 테스트 모드: 16인 생존과 5대5 폭탄전'], ['📈', '주식', 'stk', () => Stock.open(), '주식 시장 보기']];
  const grid = h('div', { class: 'gm-grid', id: 'gm-grid' }, G8.map(([ic, name, k, go, tip]) => h('button', { type: 'button', class: 'gm-b gm-' + k, title: tip, 'aria-label': tip, onclick: () => go() }, h('span', null, ic), h('b', null, name))));
  const foldBtn = h('button', { type: 'button', class: 'gm-h', 'aria-controls': 'gm-grid', onclick: () => { try { localStorage.setItem('games-fold', fold() ? '0' : '1'); } catch { grid.hidden = !grid.hidden; return; } drawFold(); } });
  const drawFold = () => { const f = fold(); grid.hidden = f; foldBtn.setAttribute('aria-expanded', String(!f)); fill(foldBtn, h('span', null, '🎮 게임·주식'), h('i', null, f ? '펼치기 ▾' : '접기 ▴')); };
  const plaza = h('button', { type: 'button', class: 'gm-plaza', 'aria-label': '디톡 광장 들어가기', onclick: openPlaza }, h('b', null, '디톡 광장'), h('i', null, '차·배·전투기를 타고 게임 문으로'), h('span', null, '들어가기'));
  drawFold(); el.games = h('div', { class: 'gm' }, plaza, foldBtn, grid);
  // 전략전 홍보 배너: 한 번 열거나 닫으면 다시 안 나와요
  const seenTac = () => { try { return localStorage.getItem('promo-tac') === '2'; } catch { return false; } }, endTac = () => { try { localStorage.setItem('promo-tac', '2'); } catch { /* 이번에만 닫아요 */ } const b = el.games.querySelector('.gm-ad'); if (b) b.remove(); };
  if (!seenTac()) el.games.prepend(h('div', { class: 'gm-ad' }, h('button', { type: 'button', class: 'go', onclick: () => { endTac(); Tactic.open(); } }, h('b', null, '전략전이 새로워졌어요'), h('i', null, '회전초밥, 증강, 도구 합치기'), h('span', null, '해 보기')), h('button', { type: 'button', class: 'x', 'aria-label': '배너 닫기', onclick: endTac }, '✕')));
  el.list = h('div', { class: 'list' });
  el.side = h('aside', { class: 'side' },
    h('div', { class: 'side-h' }, el.sideTitle, el.newBtn),
    h('div', { class: 'search' }, svg(IC.search, 18, '#5B6172', 2), h('label', { class: 'sr', for: 'q' }, '채팅방, 친구 검색'), el.search),
    el.tabs, el.banner, el.games, el.list);

  el.chatH = h('header', { class: 'chat-h' });
  el.findBar = h('div', { class: 'find' });
  el.gameBar = h('div', { class: 'game-bar', hidden: true });
  el.findInp = h('input', { class: 'inp', type: 'search', placeholder: '이 대화에서 메시지 검색', 'aria-label': '메시지 검색' });
  el.findInp.addEventListener('input', () => { S.find = el.findInp.value.trim().toLowerCase(); renderMessages(false); });
  el.findBar.append(el.findInp);
  el.msgs = h('div', { class: 'msgs', 'aria-live': 'polite' });
  el.input = h('textarea', { id: 'msg', rows: 1, placeholder: '메시지를 입력하세요', maxlength: 1000 });
  el.sendBtn = h('button', { class: 'send', type: 'submit', 'aria-label': '보내기', disabled: true }, svg(IC.send, 20, '#fff', 2));
  el.input.addEventListener('input', () => {
    el.input.style.height = 'auto';
    el.input.style.height = Math.min(el.input.scrollHeight, 120) + 'px';
    el.sendBtn.disabled = !el.input.value.trim() || el.input.disabled;
    if (S.active) S.drafts.set(S.active, el.input.value);
    updateMention();
  });
  el.input.addEventListener('click', updateMention);
  el.input.addEventListener('blur', () => setTimeout(closeMention, 150));
  el.input.addEventListener('keydown', (e) => {
    if (mentionKey(e)) return;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); }
    if (e.key === 'Escape' && S.reply) { S.reply = null; renderReplyBar(); }
  });
  el.replyBar = h('div', { class: 'reply-bar', hidden: true });
  el.mentPop = h('div', { class: 'ment-p', role: 'listbox', 'aria-label': '언급할 친구', hidden: true });
  el.mentPop.addEventListener('pointerdown', (e) => e.preventDefault()); // 누르는 동안 입력창 포커스가 안 빠지게
  el.emoPop = h('div', { class: 'emo-p', role: 'dialog', 'aria-label': '이모지', hidden: true },
    EMOJIS.map((e) => h('button', { type: 'button', 'aria-label': e, onclick: () => insertEmoji(e) }, e)));
  el.emoPop.addEventListener('click', (e) => e.stopPropagation());
  el.emoBtn = h('button', { type: 'button', class: 'attach', 'aria-label': '이모지', title: '이모지', 'aria-haspopup': 'true', onclick: (e) => {
    e.stopPropagation(); el.emoPop.hidden = !el.emoPop.hidden; el.stkPop.hidden = true;
  } }, svg(IC.smile, 22, '#4A5062'));
  el.stkPop = h('div', { class: 'stk-p', role: 'dialog', 'aria-label': '스티커', hidden: true });
  el.stkPop.addEventListener('click', (e) => e.stopPropagation());
  el.stkBtn = h('button', { type: 'button', class: 'attach', 'aria-label': '스티커', title: '스티커', 'aria-haspopup': 'true', onclick: toggleStickerPop },
    svg('<path d="M20 12.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6.5z"/><path d="M20 12.5h-5.5a2 2 0 0 0-2 2V20"/><path d="M8.5 9.5h.01M13.5 9.5h.01"/>', 22, '#4A5062'));
  el.composer = h('form', { class: 'composer', onsubmit: (e) => { e.preventDefault(); sendMessage(); } },
    el.replyBar, el.emoPop, el.stkPop, el.mentPop,
    h('div', { class: 'comp-box' },
      (el.attachBtn = h('button', { type: 'button', class: 'attach', 'aria-label': '사진·파일 보내기', title: '사진·파일 보내기', onclick: () => el.file.click() }, svg(IC.clip, 22, '#4A5062'))),
      (el.file = h('input', { type: 'file', hidden: true, onchange: () => { sendAttachment(el.file.files[0]); el.file.value = ''; } })),
      el.emoBtn, el.stkBtn, h('label', { class: 'sr', for: 'msg' }, '메시지 입력'), el.input, el.sendBtn));
  el.conn = h('div', { class: 'conn', hidden: true, role: 'status' }, '연결이 끊겼어요. 다시 연결하는 중…');
  el.chat = h('main', { class: 'chat' });
  el.people = h('aside', { class: 'people', 'aria-label': '참여자' });

  el.app = h('div', { class: 'app' }, el.rail, el.side, el.chat, el.people, el.conn);
  root.replaceChildren(el.app);
}

// 여러 명이 한꺼번에 들어오고 나가면 목록을 매번 새로 그리느라 버벅여서, 0.4초씩 모아 한 번만 그려요
let presT = 0;
const presenceSoon = () => { if (!presT) presT = setTimeout(() => { presT = 0; if (!S.me) return; renderSide(); renderChatHeader(); renderPeople(); FC.seen(); }, 400); };
function renderAll() {
  renderRail(); renderSide(); renderChat(); renderPeople(); updateTitle();
}

function renderRail() {
  el.rail.querySelectorAll('.rail-b').forEach((b) => b.classList.toggle('act', b.dataset.nav === S.nav));
  const n = totalUnread();
  el.railBadge.hidden = !n;
  el.railBadge.textContent = n > 99 ? '99+' : n;
  el.meAv.replaceWith((el.meAv = (() => {
    const a = avatar('dm', S.me.id, S.me.nickname, 44, true);
    a.style.setProperty('--ring', '#171A26');
    a.title = S.me.nickname + ' (온라인)';
    return a;
  })()));
}

function convRow(c) {
  const isDm = c.kind === 'dm';
  const peer = isDm ? peerOf(c) : null;
  const last = c.last;
  let preview = '아직 대화가 없어요';
  if (last) preview = last.sys ? last.text : S.blocked.has(last.userId) && !isDm ? '차단한 사용자의 메시지'
    : (last.userId === S.me.id ? '나: ' : isDm ? '' : user(last.userId).nickname + ': ') + previewOf(last);
  const row = h('button', { class: 'row' + (c.id === S.active ? ' act' : ''), onclick: () => openConv(c.id), 'aria-current': c.id === S.active ? 'true' : null },
    avatar(isDm ? 'dm' : 'room', isDm ? peer.id : c.id, convName(c), 44, isDm ? peer.online : undefined),
    h('span', { class: 'mid' },
      h('span', { class: 'l1' }, h('span', { class: 'nm' }, convName(c)), h('span', { class: 'tm' }, last ? listTime(last.at) : '')),
      h('span', { class: 'l2' }, h('span', { class: 'ls' }, preview),
        c.mention > 0 && c.unread > 0 && h('span', { class: 'ment-badge', title: '나를 언급한 메시지가 있어요' }, '@'),
        c.unread > 0 && h('span', { class: 'unread' }, c.unread > 99 ? '99+' : c.unread))));
  return row;
}

function renderSide() {
  const q = S.q;
  const onlineCount = [...S.users.values()].filter((u) => u.online && u.id !== S.me.id).length;
  el.banner.hidden = S.nav === 'settings';
  el.games.hidden = S.nav !== 'chats';
  el.banner.replaceChildren(h('i'), `지금 온라인인 친구 ${onlineCount}명`);

  if (S.nav === 'settings') {
    el.sideTitle.textContent = '설정';
    el.newBtn.hidden = true; el.tabs.hidden = true; el.search.parentElement.hidden = true;
    el.list.replaceChildren(h('div', { class: 'settings' },
      h('div', { class: 'me-card' }, avatar('dm', S.me.id, S.me.nickname, 52, true), h('div', null, h('b', null, S.me.nickname), h('span', null, '@' + S.me.username))),
      profilePhotoButtons(),
      h('button', { class: 'btn-out', onclick: logout }, '로그아웃'),
      pushSection(),
      h('button', { class: 'btn-line btn-notes', onclick: DLock.panel }, DLock.has() ? '🔒 화면 잠금 (켜짐)' : '🔒 화면 잠금'),
      h('button', { class: 'btn-line btn-notes', onclick: Riro.panel }, '🏫 리로스쿨 바로가기 설정'),
      h('button', { class: 'btn-line btn-notes', onclick: () => showPatchNotes(true) }, '📢 업데이트 소식'),
      h('button', { class: 'btn-line btn-notes', onclick: (e) => { DPerf.set(!DPerf.on()); e.target.textContent = DPerf.on() ? '🐢 렉 확인 창 끄기' : '🐢 렉 확인 창 켜기'; } }, DPerf.on() ? '🐢 렉 확인 창 끄기' : '🐢 렉 확인 창 켜기'),
      h('button', { class: 'btn-line btn-notes', onclick: openNotices }, S.me.admin ? '📣 전체 공지 쓰기·보기' : '📣 전체 공지 보기'),
      h('button', { class: 'btn-line btn-notes', onclick: openDol }, '⚔️ DOL 캐릭터 아이디어 보내기'),
      S.me.admin && h('button', { class: 'btn-line btn-notes', onclick: openSignups }, '🙋 가입 신청 보기' + (S.me.signups ? ` (${S.me.signups})` : '')),
      S.me.admin && h('button', { class: 'btn-line btn-notes', onclick: openNickList }, '🛡️ 바뀐 닉네임 보기'),
      installEvt && h('button', { class: 'btn-install', onclick: async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; renderSide(); } }, '앱으로 설치하기'),
      !installEvt && !matchMedia('(display-mode: standalone)').matches && h('p', { class: 'install-hint' }, '앱으로 쓰려면 브라우저 메뉴(⋮)에서 "앱 설치" 또는 "홈 화면에 추가"를 눌러요.'),
      blockedSection(),
      h('div', { class: 'legal-links' }, h('a', { href: '/terms.html', target: '_blank' }, '이용약관·운영정책'), h('a', { href: '/privacy.html', target: '_blank' }, '개인정보처리방침')),
      h('button', { class: 'btn-del', onclick: deleteAccount }, '회원 탈퇴')));
    return;
  }
  el.search.parentElement.hidden = false;

  if (S.nav === 'friends') {
    el.sideTitle.textContent = '친구';
    el.newBtn.hidden = true; el.tabs.hidden = true;
    const others = [...S.users.values()].filter((u) => u.id !== S.me.id && (u.nickname.toLowerCase().includes(q) || (u.username || '').includes(q)));
    const on = others.filter((u) => u.online), off = others.filter((u) => !u.online);
    const row = (u) => h('button', { class: 'row', onclick: () => openProfile(u.id) },
      avatar('dm', u.id, u.nickname, 44, u.online),
      h('span', { class: 'mid' }, h('span', { class: 'l1' }, h('span', { class: 'nm' }, u.nickname, uidTag(u)), S.blocked.has(u.id) && h('span', { class: 'tag tag-block' }, '차단')),
        h('span', { class: 'l2' }, h('span', { class: 'ls', style: u.online ? 'color:#067647;font-weight:500' : '' }, u.online ? '온라인' : u.lastSeen ? '마지막 접속 ' + ago(u.lastSeen) : '접속 기록 없음'))));
    fill(el.list,
      !others.length && h('div', { class: 'empty' }, q ? '검색 결과가 없어요.' : '아직 다른 친구가 가입하지 않았어요. 친구에게 디톡을 알려 주세요!'),
      on.length > 0 && h('div', { class: 'sec', style: 'color:#067647' }, `온라인 · ${on.length}`), on.map(row),
      off.length > 0 && h('div', { class: 'sec' }, `오프라인 · ${off.length}`), off.map(row));
    return;
  }

  el.sideTitle.textContent = '채팅';
  el.newBtn.hidden = false; el.tabs.hidden = false;
  fill(el.tabs, [['all', '전체'], ['room', '채팅방'], ['dm', '개인']].map(([k, label]) =>
    h('button', { class: 'tab' + (S.tab === k ? ' act' : ''), 'aria-pressed': String(S.tab === k), onclick: () => { S.tab = k; renderSide(); } }, label)));

  const all = sortedConvs().filter((c) => convName(c).toLowerCase().includes(q));
  const rooms = S.tab !== 'dm' ? all.filter((c) => c.kind === 'room') : [];
  const dms = S.tab !== 'room' ? all.filter((c) => c.kind === 'dm') : [];
  const joinInp = h('input', { class: 'inp', placeholder: '초대 코드 입력', maxlength: 6, 'aria-label': '초대 코드' });
  const joinForm = h('form', { class: 'join', onsubmit: async (e) => {
    e.preventDefault();
    if (!joinInp.value.trim()) return;
    try { const r = await api('/api/rooms/join', { code: joinInp.value }); await refreshState(); openConv(r.id); toast('채팅방에 입장했어요!'); }
    catch (ex) { toast(ex.message); }
  } }, joinInp, h('button', { type: 'submit' }, '입장'));
  fill(el.list,
    S.tab !== 'dm' && h('div', { class: 'sec' }, '채팅방'), rooms.map(convRow),
    S.tab !== 'dm' && !rooms.length && !q && h('div', { class: 'empty', style: 'padding:12px 20px' }, '참여 중인 채팅방이 없어요.', h('br'), "'새 채팅방'으로 만들어 보세요."),
    S.tab !== 'dm' && joinForm,
    S.tab !== 'dm' && h('button', { class: 'btn-browse', onclick: openBrowse }, '🔍 오픈채팅 둘러보기'),
    S.tab !== 'room' && h('div', { class: 'sec', style: 'padding-top:14px' }, '개인 채팅'), dms.map(convRow),
    S.tab !== 'room' && !dms.length && !q && h('div', { class: 'empty', style: 'padding:12px 20px' }, "'친구' 탭에서 친구를 눌러 1:1 대화를 시작해 보세요."));
}

function headerSub(c) {
  if (c.kind === 'dm') {
    const p = peerOf(c);
    return { text: p.online ? '온라인' : (p.lastSeen ? '오프라인 · 마지막 접속 ' + ago(p.lastSeen) : '오프라인'), on: p.online };
  }
  const on = c.members.filter((id) => user(id).online).length;
  return { text: `${isOpenRoom(c) ? '오픈채팅' : '일반 채팅방'} · 멤버 ${c.members.length}명 · 온라인 ${on}명`, on: false };
}

function renderChat() {
  const c = activeConv();
  el.app.classList.toggle('show-chat', !!c);
  if (!c) {
    el.chat.replaceChildren(h('div', { class: 'noconv' }, h('div', { class: 'logo-mark' }, svg(IC.chat, 32, '#fff', 2)), '대화를 선택하거나 새 채팅방을 만들어 보세요.'));
    return;
  }
  if (el.chat.firstChild !== el.chatH || el.chat.childElementCount !== 5) {
    el.chat.replaceChildren(el.chatH, el.gameBar, el.findBar, el.msgs, el.composer);
  }
  renderGameBar();
  renderChatHeader();
  renderMessages(true);
}

function renderChatHeader() {
  const c = activeConv();
  if (!c) return;
  const sub = headerSub(c);
  const isDm = c.kind === 'dm';
  const peer = isDm ? peerOf(c) : null;
  fill(el.chatH,
    h('button', { class: 'icon-b back-m', 'aria-label': '목록으로', onclick: () => { S.active = null; renderAll(); } }, svg(IC.back, 20, '#3A3F52', 2)),
    avatar(isDm ? 'dm' : 'room', isDm ? peer.id : c.id, convName(c), 44, isDm ? peer.online : undefined),
    h('div', { class: 'mid' }, h('h2', null, convName(c), isDm && uidTag(peer)), h('div', { class: 'sub' + (sub.on ? ' on' : '') }, sub.text)),
    h('button', { class: 'icon-b', 'aria-label': '메시지 검색', 'aria-expanded': String(el.findBar.classList.contains('on')), onclick: () => {
      const on = el.findBar.classList.toggle('on');
      if (on) el.findInp.focus(); else { el.findInp.value = ''; S.find = ''; renderMessages(false); }
      renderChatHeader();
    } }, svg(IC.search, 20, '#3A3F52', 2)),
    h('button', { class: 'icon-b lk-now', 'aria-label': '바로 잠그기', title: '바로 잠그기 (Esc 두 번)', onclick: DLock.quick }, '🔒'),
    isOpenRoom(c) && h('button', { class: 'icon-b g-btn', 'aria-label': '미니게임', title: '미니게임', onclick: () => openGameLobby(c.id) }, '🎮'),
    h('button', { class: 'icon-b', 'aria-label': isDm ? '친구 정보' : '채팅방 정보·관리', title: isDm ? '친구 정보' : '채팅방 정보·관리',
      onclick: () => (isDm ? openProfile(peer.id) : openRoomInfo(c.id)) }, svg(IC.info, 20, '#3A3F52', 2)));
  renderComposer();
}

function highlight(node, text, q) {
  if (!q) { node.textContent = text; return; }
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

// 읽음 표시: 이 메시지를 아직 안 읽은 사람 수 (보낸 사람 제외)
function unreadBy(c, m) {
  const reads = c.reads || {};
  return c.members.filter((u) => u !== m.userId && (reads[u] || 0) < m.id);
}
let readMark = () => null;

function renderMessages(scrollEnd) {
  const c = activeConv();
  if (!c) return;
  const myLast = [...(S.msgs.get(c.id) || [])].reverse().find((x) => x.userId === S.me.id && !x.deleted);
  readMark = (m) => {
    if (m.deleted) return null;
    const left = unreadBy(c, m);
    if (left.length) {
      const names = left.map((u) => user(u).nickname).join(', ');
      return h('span', { class: 'rc', title: '안 읽음: ' + names, 'aria-label': `${left.length}명 안 읽음 (${names})` }, String(left.length));
    }
    if (c.kind === 'dm' && myLast && m.id === myLast.id) return h('span', { class: 'rd' }, '읽음');
    return null;
  };
  const list = S.msgs.get(c.id);
  const box = el.msgs;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const prevTop = box.scrollTop;
  const stick = scrollEnd || nearBottom;
  const nodes = [];
  if (!list) { box.replaceChildren(h('div', { class: 'day' }, '불러오는 중…')); return; }
  if (S.more.get(c.id)) nodes.push(h('button', { class: 'day', style: 'border:0;cursor:pointer', onclick: loadOlder }, '이전 메시지 더 보기'));
  if (!list.length) nodes.push(h('div', { class: 'day' }, c.kind === 'dm' ? `${convName(c)}님에게 첫 메시지를 보내 보세요` : '첫 메시지를 보내 보세요'));
  let lastDay = '';
  for (const m of list) {
    if (S.find && !m.text.toLowerCase().includes(S.find)) continue;
    const dk = dayKey(m.at);
    if (dk !== lastDay) { nodes.push(h('div', { class: 'day' }, dayLabel(m.at))); lastDay = dk; }
    if (m.sys) { nodes.push(h('div', { class: 'sysmsg', 'data-mid': m.id }, m.text)); continue; }
    const hiddenByBlock = m.userId !== S.me.id && S.blocked.has(m.userId) && !m.deleted;
    const me = m.userId === S.me.id;
    const u = user(m.userId);
    let body;
    if (m.deleted) body = h('div', { class: 'b gone' }, '삭제된 메시지입니다');
    else if (hiddenByBlock) body = h('div', { class: 'b gone' }, '차단한 사용자의 메시지예요');
    else if (S.editing === m.id) body = editBox(m);
    else if (m.image) {
      const img = h('img', { src: m.image, alt: '보낸 사진', loading: 'lazy' });
      img.addEventListener('load', () => { if (stick) box.scrollTop = box.scrollHeight; });
      body = h('a', { class: 'b img', href: m.image, target: '_blank', rel: 'noopener', 'aria-label': '사진 크게 보기' }, img);
    } else if (m.file) {
      body = h('a', { class: 'b filecard', href: m.file.url, download: m.file.name, 'aria-label': m.file.name + ' 다운로드' },
        h('span', { class: 'fic' }, svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 22, 'currentColor', 1.8)),
        h('span', { class: 'fmeta' }, h('b', null, m.file.name), h('i', null, fmtSize(m.file.size) + ' · 눌러서 받기')));
    } else if (m.sticker) body = stickerMsg(m);
    else { body = h('div', { class: 'b' + (EMOJI_ONLY.test(m.text) && /\p{Extended_Pictographic}/u.test(m.text) ? ' emo' : '') }); mentionText(body, m); }
    const canAct = !m.deleted && !hiddenByBlock && S.editing !== m.id;
    const menu = canAct && msgMenu(m, me);
    if (canAct) {
      body.addEventListener('dblclick', (e) => { if (!e.target.closest('a,button')) { e.preventDefault(); react(m, '❤️'); } });
      body = withStuck(body, m);
    }
    nodes.push(h('div', { class: 'm' + (me ? ' me' : ''), 'data-mid': m.id },
      !me && h('button', { class: 'av-btn', type: 'button', 'aria-label': u.nickname + ' 프로필', onclick: () => openProfile(u.id) }, avatar('dm', u.id, u.nickname, 34)),
      h('div', { class: 'col' },
        !me && c.kind === 'room' && h('span', { class: 'who' }, u.nickname, uidTag(u), isOpenRoom(c) && c.ownerId === u.id && h('span', { class: 'crown', title: '방장' }, '👑')),
        m.replyTo && !m.deleted && quoteOf(m, list),
        h('div', { class: 'bw' }, menu, body),
        canAct && linkCard(m),
        !hiddenByBlock && reactRow(m),
        h('span', { class: 't' }, me && readMark(m), fmtTime(m.at), m.editedAt && !m.deleted && ' · 수정됨', !me && readMark(m)))));
  }
  box.replaceChildren(...nodes);
  if (scrollEnd || nearBottom) box.scrollTop = box.scrollHeight;
  else box.scrollTop = prevTop; // 위치 유지
}

function msgMenu(m, mine) {
  const wrap = h('div', { class: 'mm' });
  const btn = h('button', { class: 'mm-b', type: 'button', 'aria-label': '메시지 메뉴', 'aria-haspopup': 'true' }, svg('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', 18, '#4A5062', 2.4));
  const c = S.convs.get(m.convId);
  const muted = c && muteLeft(c, S.me.id);
  const pop = h('div', { class: 'mm-p', role: 'menu', hidden: true },
    quickReactBar(m),
    h('button', { role: 'menuitem', type: 'button', onclick: () => startReply(m) }, '답장'),
    !muted && h('button', { role: 'menuitem', type: 'button', onclick: () => openStickOn(m) }, '스티커 붙이기'),
    m.sticker && !isBuiltin(m.sticker.id) && h('button', { role: 'menuitem', type: 'button', onclick: async () => {
      await loadStickers();
      if (inMine(m.sticker.id)) toast('이미 내 스티커에 있어요.'); else saveSticker(m.sticker.id);
    } }, '스티커 저장'),
    !m.image && !m.file && m.text && h('button', { role: 'menuitem', type: 'button', onclick: () => {
      navigator.clipboard?.writeText(m.text).then(() => toast('복사했어요.'), () => toast('복사하지 못했어요.'));
    } }, '복사'),
    mine && !m.image && !m.file && !m.sticker && h('button', { role: 'menuitem', type: 'button', onclick: () => { S.editing = m.id; renderMessages(false); const t = $('.edit-in'); t && (t.focus(), t.setSelectionRange(t.value.length, t.value.length)); } }, '수정'),
    mine && h('button', { role: 'menuitem', type: 'button', class: 'danger', onclick: () => {
      if (confirm('이 메시지를 전송 취소할까요? 모두에게서 삭제돼요.')) wsSend({ type: 'delete', convId: m.convId, id: m.id });
    } }, '전송 취소'));
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = pop.hidden;
    document.querySelectorAll('.mm-p').forEach((x) => { x.hidden = true; });
    pop.hidden = !open;
    if (open) { // 화면 아래쪽이면 메뉴를 위로 열어서 잘리지 않게
      pop.classList.remove('up');
      if (pop.getBoundingClientRect().bottom > el.msgs.getBoundingClientRect().bottom - 4) pop.classList.add('up');
    }
  });
  wrap.append(btn, pop);
  return wrap;
}
document.addEventListener('click', () => document.querySelectorAll('.mm-p').forEach((x) => { x.hidden = true; }));

function editBox(m) {
  const ta = h('textarea', { class: 'edit-in', rows: 2, maxlength: 1000, 'aria-label': '메시지 수정' });
  ta.value = m.text;
  const save = () => {
    const t = ta.value.trim();
    if (!t) return toast('내용을 입력해 주세요.');
    S.editing = null;
    if (t !== m.text) wsSend({ type: 'edit', convId: m.convId, id: m.id, text: t });
    else renderMessages(false);
  };
  const cancel = () => { S.editing = null; renderMessages(false); };
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
    if (e.key === 'Escape') cancel();
  });
  return h('div', { class: 'b edit' }, ta,
    h('div', { class: 'edit-a' }, h('button', { type: 'button', onclick: cancel }, '취소'), h('button', { type: 'button', class: 'ok', onclick: save }, '저장')));
}

// 사진은 2MB 제한이라, 큰 사진(GIF 제외)은 브라우저에서 먼저 줄여서 보내요.
async function shrinkImage(file) {
  if (file.type === 'image/gif' || file.size < 300 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
async function sendAttachment(file) {
  if (!file) return;
  if (file.type.startsWith('image/')) return sendImage(file);
  if (!S.active) return;
  if (file.size > 3 * 1024 * 1024) return toast('파일은 3MB 이하만 보낼 수 있어요.');
  const id = S.active;
  el.attachBtn.disabled = true;
  try {
    const res = await fetch(`/api/convs/${id}/files?name=${encodeURIComponent(file.name)}${replyQuery()}`, { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream' }, credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '파일을 보내지 못했어요.');
    clearReply();
  } catch (ex) { toast(ex.message); }
  el.attachBtn.disabled = false;
}
async function sendImage(file) {
  if (!file || !S.active) return;
  if (!file.type.startsWith('image/')) return toast('이미지 파일만 보낼 수 있어요.');
  const id = S.active;
  el.attachBtn.disabled = true;
  try {
    const body = await shrinkImage(file);
    if (body.size > 2 * 1024 * 1024) throw new Error('이미지는 2MB 이하만 보낼 수 있어요.');
    const res = await fetch(`/api/convs/${id}/images?x=1${replyQuery()}`, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' }, credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || '사진을 보내지 못했어요.');
    clearReply();
  } catch (ex) { toast(ex.message); }
  el.attachBtn.disabled = false;
}

function renderPeople() {
  const c = activeConv();
  el.people.hidden = !c;
  if (!c) return;
  const mem = c.members.map(user).sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko'));
  const on = mem.filter((u) => u.online), off = mem.filter((u) => !u.online);
  const person = (u, offline) => {
    const inner = [avatar('dm', u.id, u.nickname, 36, u.online), h('span', { class: 'nm' }, u.nickname, uidTag(u)), memberTags(c, u.id),
      h('span', { class: 'tg' }, u.id === S.me.id ? '나' : offline ? (u.lastSeen ? ago(u.lastSeen) + ' 접속' : '기록 없음') : '')];
    return u.id === S.me.id
      ? h('div', { class: 'person' + (offline ? ' offl' : '') }, ...inner)
      : h('button', { class: 'person' + (offline ? ' offl' : ''), title: `${u.nickname} 프로필`, onclick: () => openProfile(u.id) }, ...inner);
  };
  fill(el.people,
    h('h2', null, '참여자 ', h('span', null, `${mem.length}명`)),
    h('div', { class: 'pg on' }, `온라인 · ${on.length}`), on.map((u) => person(u, false)),
    h('div', { class: 'pg off' }, `오프라인 · ${off.length}`), off.map((u) => person(u, true)),
    c.code && h('div', { class: 'codebox' }, '초대 코드', h('b', null, c.code)),
    c.code && h('button', { type: 'button', class: 'btn-kakao sm', onclick: () => shareInvite(c) }, h('span', { class: 'kk-txt' }, 'TALK'), '카톡으로 초대'),
    c.kind === 'room' && h('button', { class: 'btn-manage', onclick: () => openRoomInfo(c.id) }, isOwner(c) ? '👑 채팅방 관리 · 침묵의 심판' : '채팅방 정보 · 나가기'));
}

// ---------- 동작 ----------
async function openConv(id) {
  S.active = id;
  S.find = ''; el.findInp.value = ''; el.findBar.classList.remove('on');
  if (S.nav !== 'chats') S.nav = 'chats';
  const c = S.convs.get(id);
  if (!c) return;
  renderAll();
  el.input.value = S.drafts.get(id) || '';
  el.input.dispatchEvent(new Event('input'));
  S.editing = null;
  if (S.reply && S.reply.convId !== id) clearReply();
  if (isOpenRoom(c)) requestGames(id);
  if (!S.msgs.has(id)) await loadMessages(id);
  if (S.active === id) { markRead(id); if (matchMedia('(min-width:821px)').matches) el.input.focus(); }
}

async function loadMessages(id) {
  try {
    const { messages } = await api(`/api/convs/${id}/messages`);
    S.msgs.set(id, messages);
    S.more.set(id, messages.length >= 50);
  } catch (ex) { toast(ex.message); S.msgs.set(id, []); }
  if (S.active === id) renderMessages(true);
}

async function loadOlder() {
  const id = S.active, list = S.msgs.get(id);
  if (!list?.length) return;
  try {
    const { messages } = await api(`/api/convs/${id}/messages?before=${list[0].id}`);
    S.msgs.set(id, messages.concat(list));
    S.more.set(id, messages.length >= 50);
    const prevH = el.msgs.scrollHeight;
    renderMessages(false);
    el.msgs.scrollTop = el.msgs.scrollHeight - prevH;
  } catch (ex) { toast(ex.message); }
}

function markRead(id) {
  const c = S.convs.get(id);
  if (!c || DLock.on()) return;
  document.querySelectorAll('.inapp').forEach((x) => x.remove());
  if (c.unread > 0 || c.mention) { c.unread = 0; c.mention = 0; renderSide(); renderRail(); updateTitle(); }
  wsSend({ type: 'read', convId: id });
}

async function openDm(userId) {
  try { const r = await api('/api/dm', { userId }); await refreshState(); S.q = ''; el.search.value = ''; openConv(r.id); }
  catch (ex) { toast(ex.message); }
}

// ---------- 멘션 (@닉네임) ----------
// 단체방에서 '@'를 치면 방 사람 목록이 떠요. 고르면 '@닉네임 '이 들어가고, 그 사람에게 따로 알림이 가요.
const MENTION_Q = /(^|\s)@([^\s@]{0,12})$/;
function updateMention() {
  const c = S.convs.get(S.active), inp = el.input;
  const pos = inp.selectionStart;
  const mm = c && c.kind === 'room' && pos === inp.selectionEnd && inp.value.slice(0, pos).match(MENTION_Q);
  if (!mm) return closeMention();
  const q = mm[2].toLowerCase();
  const list = c.members.filter((id) => id !== S.me.id && S.users.has(id)).map(user)
    .filter((u) => !q || u.nickname.toLowerCase().includes(q))
    .sort((a, b) => (a.nickname.toLowerCase().startsWith(q) ? 0 : 1) - (b.nickname.toLowerCase().startsWith(q) ? 0 : 1) || a.nickname.localeCompare(b.nickname, 'ko'))
    .slice(0, 6);
  if (!list.length) return closeMention();
  const keep = S.ment && S.ment.list[S.ment.i];
  S.ment = { list, i: Math.max(0, keep ? list.findIndex((u) => u.id === keep.id) : 0), start: pos - mm[2].length - 1 };
  drawMention();
}
function drawMention() {
  fill(el.mentPop, S.ment.list.map((u, i) => h('button', { type: 'button', role: 'option', class: 'ment-o' + (i === S.ment.i ? ' on' : ''), 'aria-selected': i === S.ment.i ? 'true' : 'false',
    onclick: () => pickMention(u) }, avatar('dm', u.id, u.nickname, 28), h('span', { class: 'nm' }, u.nickname), u.username && h('span', { class: 'uid' }, '@' + u.username))));
  el.mentPop.hidden = false;
}
function closeMention() { S.ment = null; if (el.mentPop) el.mentPop.hidden = true; }
function pickMention(u) {
  if (!S.ment) return;
  const inp = el.input, v = inp.value, end = inp.selectionStart, ins = '@' + u.nickname + ' ';
  inp.value = v.slice(0, S.ment.start) + ins + v.slice(end);
  const at = S.ment.start + ins.length;
  closeMention();
  inp.focus(); inp.setSelectionRange(at, at);
  inp.dispatchEvent(new Event('input'));
}
function mentionKey(e) {
  if (!S.ment || el.mentPop.hidden || e.isComposing) return false;
  const n = S.ment.list.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { S.ment.i = (S.ment.i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; drawMention(); }
  else if (e.key === 'Enter' || e.key === 'Tab') pickMention(S.ment.list[S.ment.i]);
  else if (e.key === 'Escape') closeMention();
  else return false;
  e.preventDefault();
  return true;
}
// 메시지 속 '@닉네임'을 강조해요. 나를 부른 거면 더 눈에 띄게.
function mentionText(node, m) {
  const toks = (m.mentions || []).filter((id) => S.users.has(id)).map((id) => ({ id, t: '@' + user(id).nickname })).sort((a, b) => b.t.length - a.t.length);
  if (toks.some((k) => k.id === S.me.id)) node.classList.add('ment-me');
  let rest = m.text;
  while (rest) {
    let best = null;
    for (const k of toks) { const i = rest.indexOf(k.t); if (i >= 0 && (!best || i < best.i)) best = { i, k }; }
    if (!best) { richText(node, rest, S.find); break; }
    if (best.i) richText(node, rest.slice(0, best.i), S.find);
    node.append(h('span', { class: 'mention' + (best.k.id === S.me.id ? ' me' : '') }, best.k.t));
    rest = rest.slice(best.i + best.k.t.length);
  }
}
// 디톡을 보고 있는 동안 다른 방에 온 메시지는 화면 위에 잠깐 띄워요 (휴대폰 알림은 안 와요)
function inAppNotice(c, m) {
  if (document.hidden || DLock.on() || m.sys || S.blocked.has(m.userId)) return;
  const mentioned = (m.mentions || []).includes(S.me.id);
  if (typeof G !== 'undefined' && G.stage && !mentioned) return; // 게임 중에는 나를 부른 것만
  document.querySelectorAll('.inapp').forEach((x) => x.remove());
  const who = user(m.userId).nickname;
  const text = (mentioned ? '나를 언급했어요 · ' : '') + (c.kind === 'dm' ? '' : who + ': ') + previewOf(m);
  const b = h('button', { type: 'button', class: 'inapp' + (mentioned ? ' ment' : ''), role: 'status', onclick: () => {
    b.remove();
    if (typeof G !== 'undefined' && G.stage) return;
    openConv(c.id);
  } }, avatar(c.kind === 'dm' ? 'dm' : 'room', c.kind === 'dm' ? m.userId : c.id, convName(c), 36),
  h('span', { class: 'ia-t' }, h('b', {}, convName(c)), h('span', {}, text)));
  document.body.append(b);
  setTimeout(() => b.remove(), 4000);
}
// 지금 디톡 화면을 보고 있는지 서버에 알려요. 안 보고 있을 때만 휴대폰 알림이 와요.
function reportFocus() { wsSend({ type: 'focus', on: document.visibilityState === 'visible' && document.hasFocus() && !DLock.on() }); }
document.addEventListener('visibilitychange', reportFocus);
for (const ev of ['focus', 'blur', 'pageshow', 'pagehide']) window.addEventListener(ev, () => setTimeout(reportFocus, 0));

// ---------- 패치노트 ----------
// 아직 안 본 업데이트가 있으면 들어올 때 한 번 보여 줘요. all=true면 설정에서 전체 보기.
function showPatchNotes(all) {
  if (typeof PATCH_NOTES === 'undefined' || !PATCH_NOTES.length) return;
  const key = 'patch-seen', latest = PATCH_NOTES[0].v;
  let seen = '';
  try { seen = localStorage.getItem(key) || ''; } catch { /* 무시 */ }
  // 처음 보는 사람에게는 지난 기록 말고 가장 최근 업데이트 하나만 보여 줘요
  const fresh = seen ? PATCH_NOTES.filter((n) => n.v > seen) : [PATCH_NOTES[0]];
  const list = all ? PATCH_NOTES : fresh;
  if (!list.length) { if (!all && dolNew()) openDol(); return; }
  try { localStorage.setItem(key, latest); } catch { /* 무시 */ }
  const dol = !all && dolNew();
  openSheet(all ? '📢 업데이트 소식' : '📢 새 업데이트가 있어요!', () => [
    h('div', { class: 'pn' }, list.map((n, i) => h('section', { class: 'pn-i' + (!all || i === 0 ? ' new' : '') },
      h('div', { class: 'pn-h' }, h('b', null, n.title), h('span', null, n.date.replace(/-/g, '.'))),
      n.play === 'fps' && (!all || i === 0) && h('button', { type: 'button', class: 'pn-play', onclick: openFps }, h('b', null, '테스트 모드 하기'), h('i', null, '디톡 FPS · 16인 생존과 5대5')),
      n.play === 'plaza' && (!all || i === 0) && h('button', { type: 'button', class: 'pn-play', onclick: openPlaza }, h('b', null, '디톡 광장 들어가기'), h('i', null, '차·배·전투기를 타고 친구를 만나요')),
      h('ul', null, n.items.map((t) => h('li', null, t)))))),
    dol && dolForm(),
    h('button', { class: dol ? 'btn-line' : 'btn-install', onclick: closeSheet }, dol ? '닫기' : '확인')
  ], 'sheet-sm');
}

// ---------- 전체 공지 ----------
// 화면 맨 위에 띠로 떠요. 게임하는 중에도 가리지 않고, 키보드도 뺏지 않아요. '확인'을 누르면 다시 안 나와요
let noticeBar = null;
const closeNotice = () => { if (noticeBar) { noticeBar.remove(); noticeBar = null; } };
const noticeAt = (at) => new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function showNotice(n) {
  if (!n || (noticeBar && noticeBar.nid === n.id)) return;
  try { if (Number(localStorage.getItem('notice-seen')) >= n.id) return; } catch { /* 무시 */ }
  closeNotice();
  noticeBar = h('div', { class: 'notice', role: 'alert' }, h('span', { class: 'notice-i', 'aria-hidden': 'true' }, '📣'),
    h('div', { class: 'notice-b' }, h('b', null, '전체 공지'), h('p', null, n.text)),
    h('button', { type: 'button', onclick: () => { try { localStorage.setItem('notice-seen', n.id); } catch { /* 무시 */ } closeNotice(); } }, '확인'));
  noticeBar.nid = n.id; (document.fullscreenElement || document.body).append(noticeBar);
}
document.addEventListener('fullscreenchange', () => { if (noticeBar) (document.fullscreenElement || document.body).append(noticeBar); });
let noticeBox = null; // 쓰던 공지가 지워지지 않게 하나를 계속 써요
function noticeForm() {
  if (noticeBox) return noticeBox;
  const text = h('textarea', { class: 'inp', maxlength: 500, rows: 4, placeholder: '모두에게 알릴 내용을 적어 주세요', 'aria-label': '공지 내용' }), msg = h('p', { class: 'dol-msg', role: 'status' }), send = h('button', { class: 'btn-install' }, '모두에게 보내기');
  return noticeBox = h('form', { class: 'dol', onsubmit: async (e) => {
    e.preventDefault(); if (!text.value.trim() || !confirm('모든 사람에게 이 공지를 보낼까요?\n\n' + text.value.trim())) return;
    send.disabled = true; msg.className = 'dol-msg'; msg.textContent = '';
    try { await api('/api/admin/notice', { text: text.value }); text.value = ''; send.disabled = false; msg.textContent = '공지를 보냈어요!'; openNotices(); }
    catch (ex) { msg.className = 'dol-msg no'; msg.textContent = ex.message; send.disabled = false; }
  } }, h('b', null, '📣 새 공지 쓰기'), h('p', null, '접속한 사람에게는 바로 뜨고, 나머지 사람에게는 휴대폰 알림이 가요.'), text, msg, send);
}
async function openNotices() {
  let r; try { r = await api('/api/notices'); } catch (ex) { return toast(ex.message); }
  const del = async (n) => { if (!confirm('이 공지를 지울까요? 모두의 화면에서 사라져요.')) return; try { await api('/api/admin/notice/delete', { id: n.id }); openNotices(); } catch (ex) { toast(ex.message); } };
  openSheet('📣 전체 공지', () => [S.me.admin && noticeForm(), r.list.length ? h('div', { class: 'pn' }, r.list.map((n) => h('section', { class: 'pn-i' },
    h('div', { class: 'pn-h' }, h('span', null, noticeAt(n.at))), h('p', { class: 'dol-t' }, n.text), S.me.admin && h('button', { class: 'btn-line', onclick: () => del(n) }, '지우기')))) : h('p', null, '아직 공지가 없어요.')], 'sheet-sm');
}

// ---------- 디톡 오브 레전드(DOL) 캐릭터 아이디어 ----------
const DOL_KINDS = ['탱커', '전사', '암살자', '마법사', '원거리 딜러', '서포터', '기타'];
// 처음 한 번만 패치노트와 같이 보여 줘요. 다음부터는 설정에서 열어요
function dolNew() { try { if (localStorage.getItem('dol-seen')) return false; localStorage.setItem('dol-seen', '1'); } catch { /* 무시 */ } return true; }
let dolBox = null; // 화면이 다시 그려져도 쓰던 글이 지워지지 않게 하나를 계속 써요
function dolForm() {
  if (dolBox) return dolBox;
  const name = h('input', { class: 'inp', maxlength: 20, placeholder: '캐릭터 이름', 'aria-label': '캐릭터 이름' });
  const kind = h('select', { class: 'inp', 'aria-label': '역할' }, DOL_KINDS.map((k) => h('option', { value: k }, k)));
  const text = h('textarea', { class: 'inp', maxlength: 500, rows: 4, placeholder: '생김새, 성격, 쓰고 싶은 스킬을 자유롭게 적어 주세요', 'aria-label': '캐릭터 설명' });
  const msg = h('p', { class: 'dol-msg', role: 'status' }), send = h('button', { class: 'btn-install' }, '아이디어 보내기');
  return dolBox = h('form', { class: 'dol', onsubmit: async (e) => {
    e.preventDefault(); send.disabled = true; msg.className = 'dol-msg';
    try { await api('/api/dol/ideas', { name: name.value, kind: kind.value, text: text.value }); name.value = text.value = ''; msg.textContent = '고마워요! 아이디어를 잘 받았어요. 또 보내도 돼요 💌'; }
    catch (ex) { msg.className = 'dol-msg no'; msg.textContent = ex.message; }
    send.disabled = false;
  } }, h('b', null, '⚔️ 디톡 오브 레전드(DOL) 준비 중!'), h('p', null, '새 게임에 나올 캐릭터 아이디어를 보내 주세요. 다른 게임이나 만화 캐릭터 말고, 직접 지어낸 캐릭터면 더 좋아요.'), name, kind, text, msg, send);
}
const openDol = () => openSheet('⚔️ DOL 캐릭터 아이디어', () => [dolForm(), S.me.admin && h('button', { class: 'btn-line', onclick: openDolList }, '받은 아이디어 보기')], 'sheet-sm');
async function openDolList() {
  let r; try { r = await api('/api/dol/ideas'); } catch (ex) { return toast(ex.message); }
  openSheet(`받은 아이디어 ${r.list.length}개`, () => (r.list.length ? h('div', { class: 'pn' }, r.list.map((x) => h('section', { class: 'pn-i' },
    h('div', { class: 'pn-h' }, h('b', null, `${x.name} · ${x.kind}`), h('span', null, x.nick)), h('p', { class: 'dol-t' }, x.text)))) : h('p', null, '아직 받은 아이디어가 없어요.')), 'sheet-sm');
}

// ---------- 닉네임 새로 정하기 ----------
// 쓸 수 없는 이름이라 임시 이름으로 바뀐 사람은, 새 이름을 정해야 디톡을 쓸 수 있어요
let nickGate = null;
function showNickGate() {
  if (nickGate) return;
  const inp = h('input', { class: 'inp', maxlength: 12, placeholder: '새 닉네임 (1~12자)', 'aria-label': '새 닉네임' }), err = h('p', { class: 'dol-msg no', role: 'alert' }), ok = h('button', { class: 'btn-install' }, '이 이름으로 할게요');
  nickGate = h('div', { class: 'overlay nick-gate' }, h('form', { class: 'modal sheet sheet-sm', role: 'dialog', 'aria-modal': 'true', 'aria-label': '닉네임 새로 정하기', onsubmit: async (e) => {
    e.preventDefault(); ok.disabled = true; err.textContent = '';
    try { await api('/api/me/nickname', { nickname: inp.value }); closeNickGate(); toast('새 닉네임으로 바꿨어요.'); } catch (ex) { err.textContent = ex.message; ok.disabled = false; }
  } }, h('div', { class: 'modal-h' }, h('h2', null, '닉네임을 새로 정해 주세요')), h('div', { class: 'sheet-b dol' }, h('p', null, '전에 쓰던 닉네임은 다른 사람이 불편할 수 있어서 쓸 수 없어요. 욕설이나 친구를 놀리는 말은 빼고 지어 주세요.'), inp, err, ok)));
  document.body.append(nickGate); inp.focus();
}
function closeNickGate() { if (nickGate) { nickGate.remove(); nickGate = null; } if (S.me) S.me.nickMust = false; }
// 관리자: 닉네임 바꾸기
async function adminNick(uid, name) {
  const v = prompt(`'${name}' 님의 새 닉네임을 적어 주세요.\n비워 두면 임시 이름이 되고, 들어올 때 본인이 새로 정해야 해요.`, ''); if (v === null) return;
  try { await api('/api/admin/nickname', { id: uid, nickname: v }); toast('닉네임을 바꿨어요.'); } catch (ex) { toast(ex.message); }
}
// 관리자: 가입 신청 허락·거절
async function openSignups() {
  let r; try { r = await api('/api/admin/signups'); } catch (ex) { return toast(ex.message); }
  const act = async (x, ok, e) => { if (!ok && !confirm(`'${x.nick}' 님의 가입을 거절할까요? 계정이 만들어지지 않아요.`)) return; e.target.closest('.pn-i').querySelectorAll('button').forEach((b) => { b.disabled = true; }); try { await api('/api/admin/signup', { id: x.id, ok }); toast(ok ? `${x.nick} 님을 허락했어요.` : '가입을 거절했어요.'); } catch (ex) { toast(ex.message); } openSignups(); };
  openSheet(`🙋 가입 신청 ${r.list.length}개`, () => (r.list.length ? h('div', { class: 'pn' }, r.list.map((x) => h('section', { class: 'pn-i' },
    h('div', { class: 'pn-h' }, h('b', null, x.nick), h('span', null, noticeAt(x.at))), h('p', { class: 'dol-t' }, '아이디: ' + x.username),
    h('div', { style: 'display:flex;gap:8px;margin-top:10px' }, h('button', { class: 'btn-install', style: 'flex:1;margin:0', onclick: (e) => act(x, true, e) }, '허락'), h('button', { class: 'btn-line', style: 'flex:1;margin:0', onclick: (e) => act(x, false, e) }, '거절'))))) : h('p', null, '기다리는 신청이 없어요.')), 'sheet-sm');
}
async function openNickList() {
  let r; try { r = await api('/api/admin/nicknames'); } catch (ex) { return toast(ex.message); }
  openSheet('🛡️ 바뀐 닉네임', () => (r.list.length ? h('div', { class: 'pn' }, r.list.map((x) => h('section', { class: 'pn-i' },
    h('div', { class: 'pn-h' }, h('b', null, `${x.old} → ${x.now}`), h('span', null, x.must ? '새로 정하는 중' : '정했어요')), h('button', { class: 'btn-line', onclick: () => adminNick(x.id, x.now) }, '다시 바꾸기')))) : h('p', null, '바꾼 닉네임이 없어요.')), 'sheet-sm');
}

function wsSend(obj) {
  if (S.ws && S.ws.readyState === 1) { S.ws.send(JSON.stringify(obj)); return true; }
  return false;
}

function sendMessage() {
  const text = el.input.value.trim();
  if (!text || !S.active) return;
  const replyTo = S.reply && S.reply.convId === S.active ? S.reply.id : undefined;
  const c = S.convs.get(S.active);
  const mentions = c && c.kind === 'room' && text.includes('@') ? c.members.filter((id) => id !== S.me.id && text.includes('@' + user(id).nickname)) : undefined;
  closeMention();
  if (!wsSend({ type: 'send', convId: S.active, text, replyTo, mentions })) { toast('연결이 끊겨서 보낼 수 없어요. 잠시 후 다시 시도해 주세요.'); return; }
  clearReply();
  el.emoPop.hidden = true;
  el.input.value = '';
  S.drafts.delete(S.active);
  el.input.dispatchEvent(new Event('input'));
}

async function logout() {
  Sky.close();
  Pop.close();
  FC.close(); BB.close(); Snow.close();
  Tactic.close();
  Stock.close();
  DLock.clear();
  KartLobby.reset();
  SpyLobby.reset();
  await dropPushOnLogout();
  try { await api('/api/logout', {}); } catch { /* 무시 */ }
  S.ws && (S.ws.onclose = null, S.ws.close());
  clearTimeout(S.wsTimer);
  Object.assign(S, { me: null, active: null, nav: 'chats', ws: null });
  S.users.clear(); S.convs.clear(); S.msgs.clear(); S.more.clear(); S.drafts.clear(); S.blocked.clear(); S.reply = null;
  closeStage(true); G.list.clear();
  document.title = '디톡';
  showLogin();
}

async function deleteAccount() {
  if (!confirm('정말 탈퇴할까요?\n내 계정, 내가 보낸 메시지와 사진, 1:1 대화가 모두 삭제되고 되돌릴 수 없어요.')) return;
  const password = prompt('확인을 위해 비밀번호를 입력해 주세요.');
  if (!password) return;
  try { await api('/api/me/delete', { password }); } catch (ex) { return toast(ex.message); }
  try { localStorage.removeItem('push:' + S.me.id); } catch { /* 무시 */ }
  dropPushOnLogout();
  S.ws && (S.ws.onclose = null, S.ws.close());
  clearTimeout(S.wsTimer);
  Object.assign(S, { me: null, active: null, nav: 'chats', ws: null });
  S.users.clear(); S.convs.clear(); S.msgs.clear(); S.more.clear(); S.drafts.clear();
  showLogin();
  toast('탈퇴가 완료됐어요.');
}

async function refreshState() {
  const st = await api('/api/state');
  S.me = st.me;
  S.users = new Map(st.users.map((u) => [u.id, u]));
  S.convs = new Map(st.convs.map((c) => [c.id, c]));
  S.blocked = new Set(st.blocked || []);
  S.yt = !!st.yt; // 서버에 유튜브 키가 있을 때만 유튜브 버튼이 보여요
  if (window.DtalkYouTube) DtalkYouTube.rail();
  if (S.active && !S.convs.has(S.active)) S.active = null;
  if (el.app) { renderAll(); showNotice(st.notice); }
}

// ---------- 새 채팅방 모달 ----------
function openModal() {
  const picked = new Set();
  let vis = 'private';
  const prevFocus = document.activeElement;
  const name = h('input', { id: 'rn', class: 'inp', type: 'text', placeholder: '예: 점심 같이 먹는 모임', maxlength: 30 });
  const cnt = h('em');
  const seg = h('div', { class: 'seg seg-wrap' });
  const chips = h('div', { class: 'chips' });
  const ok = h('button', { type: 'submit', class: 'ok' }, '채팅방 만들기');
  const err = h('div', { class: 'err', role: 'alert', style: 'margin:14px 0 0' });
  const close = () => { overlay.remove(); prevFocus && prevFocus.focus && prevFocus.focus(); };
  const drawSeg = () => seg.replaceChildren(
    h('button', { type: 'button', class: vis === 'private' ? 'act' : '', 'aria-pressed': String(vis === 'private'), onclick: () => { vis = 'private'; drawSeg(); } }, '일반 채팅방'),
    h('button', { type: 'button', class: vis === 'public' ? 'act' : '', 'aria-pressed': String(vis === 'public'), onclick: () => { vis = 'public'; drawSeg(); } }, '👑 오픈채팅방'),
    h('p', { class: 'seg-hint' }, vis === 'private'
      ? '초대한 친구끼리 쓰는 방이에요. 방장이 없고, 나쁘게 행동하는 친구는 투표로 과반수가 찬성하면 내보내요.'
      : '누구나 둘러보고 들어올 수 있어요. 내가 방장이 되어 침묵의 심판, 내보내기 같은 관리를 할 수 있어요.'));
  const friends = [...S.users.values()].filter((u) => u.id !== S.me.id).sort((a, b) => b.online - a.online || a.nickname.localeCompare(b.nickname, 'ko'));
  const drawChips = () => {
    cnt.textContent = `${picked.size}명 선택`;
    chips.replaceChildren(...friends.map((u) => h('button', { type: 'button', class: 'chip' + (picked.has(u.id) ? ' act' : ''), 'aria-pressed': String(picked.has(u.id)),
      onclick: () => { picked.has(u.id) ? picked.delete(u.id) : picked.add(u.id); drawChips(); } },
      avatar('dm', u.id, u.nickname, 28, u.online), u.nickname, uidTag(u))));
    if (!friends.length) chips.replaceChildren(h('div', { class: 'empty', style: 'padding:8px 0;text-align:left' }, '아직 초대할 친구가 없어요. 공개 방을 만들고 초대 코드를 공유해 보세요.'));
  };
  drawSeg(); drawChips();
  const form = h('form', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '새 채팅방 만들기', novalidate: true },
    h('div', { class: 'modal-h' }, h('h2', null, '새 채팅방 만들기'), h('button', { type: 'button', class: 'icon-b', 'aria-label': '닫기', onclick: close }, svg(IC.close, 18, '#3A3F52', 2.2))),
    h('label', { class: 'lab', for: 'rn' }, '채팅방 이름'), name,
    h('div', { class: 'lab' }, '공개 설정'), seg,
    h('div', { class: 'lab' }, '친구 초대 ', cnt), chips, err,
    h('div', { class: 'modal-f' }, h('button', { type: 'button', class: 'cancel', onclick: close }, '취소'), ok));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.classList.remove('on');
    if (!name.value.trim()) { err.textContent = '채팅방 이름을 입력해 주세요.'; err.classList.add('on'); name.focus(); return; }
    ok.disabled = true;
    try {
      const r = await api('/api/rooms', { name: name.value.trim(), visibility: vis, invite: [...picked] });
      await refreshState();
      close();
      openConv(r.id);
    } catch (ex) { err.textContent = ex.message; err.classList.add('on'); ok.disabled = false; }
  });
  const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === overlay) close(); } }, form);
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { // 포커스 가두기
      const f = [...form.querySelectorAll('button,input')].filter((x) => !x.disabled);
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  el.app.append(overlay);
  name.focus();
}

// ---------- 입력창 상태 (침묵의 심판 / 차단) ----------
function renderComposer() {
  const c = activeConv();
  if (!c || !el.input) return;
  const left = muteLeft(c, S.me.id);
  const blockedPeer = c.kind === 'dm' && S.blocked.has(peerOf(c).id);
  const lock = left ? `⚖️ 침묵의 심판 중이에요 · ${minsLeft(left)}분 뒤에 말할 수 있어요`
    : blockedPeer ? '차단한 친구예요. 친구 정보(ⓘ)에서 차단을 풀 수 있어요.' : '';
  el.input.disabled = !!lock;
  el.emoBtn.disabled = !!lock;
  el.attachBtn.disabled = !!lock;
  el.stkBtn.disabled = !!lock;
  if (lock) el.stkPop.hidden = true;
  el.input.placeholder = lock || '메시지를 입력하세요';
  el.composer.classList.toggle('locked', !!lock);
  el.sendBtn.disabled = !!lock || !el.input.value.trim();
  clearTimeout(S.muteTimer);
  if (left) S.muteTimer = setTimeout(() => { renderComposer(); renderPeople(); }, Math.min(left + 300, 30000));
  renderReplyBar();
}

// ---------- 답장 ----------
const replyQuery = () => (S.reply && S.reply.convId === S.active ? '&replyTo=' + S.reply.id : '');
function startReply(m) {
  S.reply = { convId: m.convId, id: m.id };
  renderReplyBar();
  el.input.focus();
}
function clearReply() { S.reply = null; renderReplyBar(); }
const quotePreview = (o) => (o.deleted ? '삭제된 메시지' : o.image ? '📷 사진' : o.file ? '📎 ' + o.file : o.sticker ? '🏷️ 스티커' : o.text.replace(/\s+/g, ' '));
function findMsg(convId, id) { return (S.msgs.get(convId) || []).find((x) => x.id === id); }
function renderReplyBar() {
  if (!el.replyBar) return;
  const r = S.reply && S.reply.convId === S.active ? findMsg(S.reply.convId, S.reply.id) : null;
  el.replyBar.hidden = !r;
  if (!r) return fill(el.replyBar);
  fill(el.replyBar, svg(IC.reply, 18, '#4F46E5', 2),
    h('div', { class: 'rb-t' }, h('b', null, (r.userId === S.me.id ? '나' : user(r.userId).nickname) + '에게 답장'),
      h('span', null, quotePreview({ ...r, image: !!r.image, file: r.file?.name }))),
    h('button', { type: 'button', class: 'rb-x', 'aria-label': '답장 취소', onclick: clearReply }, svg(IC.close, 16, '#4A5062', 2.2)));
}
function quoteOf(m, list) {
  const live = list.find((x) => x.id === m.replyTo);
  const o = live ? { userId: live.userId, deleted: live.deleted, text: live.text, image: !!live.image, file: live.file?.name, sticker: !!live.sticker } : m.reply;
  if (!o) return null;
  const blocked = o.userId !== S.me.id && S.blocked.has(o.userId);
  return h('button', { type: 'button', class: 'quote', onclick: () => jumpTo(m.replyTo) },
    h('b', null, '↪ ' + (o.userId === S.me.id ? '나' : user(o.userId).nickname)),
    h('span', null, blocked ? '차단한 사용자의 메시지' : quotePreview(o)));
}
function jumpTo(id) {
  const t = el.msgs.querySelector(`[data-mid="${id}"]`);
  if (!t) return toast('예전 메시지예요. 위로 올려서 "이전 메시지 더 보기"를 눌러 주세요.');
  t.scrollIntoView({ block: 'center', behavior: 'smooth' });
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
}

// ---------- 이모지 ----------
function insertEmoji(e) {
  const t = el.input;
  if (t.disabled) return;
  const a = t.selectionStart ?? t.value.length, b = t.selectionEnd ?? t.value.length;
  t.value = t.value.slice(0, a) + e + t.value.slice(b);
  t.focus();
  t.setSelectionRange(a + e.length, a + e.length);
  t.dispatchEvent(new Event('input'));
}

// ---------- 멤버 표시 ----------
function memberTags(c, uid) {
  if (c.kind !== 'room') return null;
  const left = muteLeft(c, uid);
  const v = (c.votes || {})[uid];
  return [
    isOpenRoom(c) && c.ownerId === uid && h('span', { class: 'tag tag-owner' }, '👑 방장'),
    left > 0 && h('span', { class: 'tag tag-mute', title: '침묵의 심판 중' }, `🤐 ${minsLeft(left)}분`),
    v && v.length > 0 && h('span', { class: 'tag tag-vote', title: '내보내기 투표 찬성 수' }, `🗳️ ${v.length}/${voteNeed(c)}`),
    S.blocked.has(uid) && h('span', { class: 'tag tag-block' }, '차단')
  ];
}

// ---------- 프로필 사진 ----------
function profilePhotoButtons() {
  const me = user(S.me.id);
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) uploadAvatar(f); } });
  return h('div', { class: 'pf-btns' }, fileIn,
    h('button', { class: 'btn-sm', onclick: () => fileIn.click() }, me.avatar ? '프로필 사진 바꾸기' : '프로필 사진 올리기'),
    me.avatar && h('button', { class: 'btn-sm ghost', onclick: async () => {
      try { const r = await api('/api/me/avatar/remove', {}); S.users.set(r.user.id, r.user); renderAll(); toast('기본 프로필로 바꿨어요.'); } catch (ex) { toast(ex.message); }
    } }, '사진 지우기'));
}
// 가운데를 정사각형으로 잘라 256px로 줄여서 올려요
async function uploadAvatar(file) {
  if (!file.type.startsWith('image/')) return toast('사진 파일만 올릴 수 있어요.');
  try {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
    const res = await fetch('/api/me/avatar', { method: 'POST', body: blob, headers: { 'Content-Type': 'application/octet-stream' }, credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '사진을 올리지 못했어요.');
    S.users.set(data.user.id, data.user);
    renderAll();
    toast('프로필 사진을 바꿨어요!');
  } catch (ex) { toast(ex.message || '사진을 올리지 못했어요.'); }
}

// ---------- 차단 ----------
async function setBlock(uid, block) {
  const u = user(uid);
  if (block && !confirm(`${u.nickname}님을 차단할까요?\n차단하면 1:1 메시지를 주고받을 수 없고, 단체방에서 이 친구의 메시지가 가려져요. 상대에게는 알리지 않아요.`)) return;
  try {
    const r = await api('/api/blocks', { userId: uid, block });
    S.blocked = new Set(r.blocked);
    toast(block ? '차단했어요.' : '차단을 풀었어요.');
    renderSide(); renderChatHeader(); renderMessages(false); renderPeople(); refreshSheet();
  } catch (ex) { toast(ex.message); }
}
function blockedSection() {
  const list = [...S.blocked].map(user);
  if (!list.length) return null;
  return h('div', { class: 'blocked-box' }, h('div', { class: 'sec', style: 'padding-left:0' }, `차단한 친구 · ${list.length}`),
    list.map((u) => h('div', { class: 'bl-row' }, avatar('dm', u.id, u.nickname, 32), h('span', { class: 'nm' }, u.nickname, uidTag(u)),
      h('button', { class: 'btn-sm ghost', onclick: () => setBlock(u.id, false) }, '해제'))));
}

// ---------- 시트(모달) 공통 ----------
function closeSheet() {
  if (!S.sheet) return;
  const { overlay, prevFocus } = S.sheet;
  S.sheet = null;
  overlay.remove();
  prevFocus && prevFocus.focus && prevFocus.focus();
}
// 입력 중(이름 바꾸기, 검색)에는 실시간 갱신으로 글자가 지워지지 않게 건너뛰어요
function refreshSheet(force) {
  if (!S.sheet) return;
  const a = document.activeElement;
  if (!force && (S.sheet.static || (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && S.sheet.overlay.contains(a)))) return;
  S.sheet.redraw();
}
function openSheet(title, draw, cls = '') {
  const prevFocus = S.sheet ? S.sheet.prevFocus : document.activeElement;
  if (S.sheet) { S.sheet.overlay.remove(); S.sheet = null; }
  const body = h('div', { class: 'sheet-b' });
  const head = h('h2');
  const box = h('div', { class: 'modal sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'modal-h' }, head, h('button', { type: 'button', class: 'icon-b', 'aria-label': '닫기', onclick: closeSheet }, svg(IC.close, 18, '#3A3F52', 2.2))), body);
  const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === overlay) closeSheet(); } }, box);
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  const redraw = () => {
    const keep = body.scrollTop;
    const r = draw();
    if (r === null) return closeSheet();
    head.textContent = typeof title === 'function' ? title() : title;
    fill(body, r);
    body.scrollTop = keep;
  };
  S.sheet = { overlay, prevFocus, redraw };
  redraw();
  if (!S.sheet) return;
  el.app.append(overlay);
  box.querySelector('.icon-b').focus();
}

// ---------- 친구 프로필 ----------
function openProfile(uid) {
  if (uid === S.me.id) { S.nav = 'settings'; renderAll(); return; }
  openSheet('프로필', () => {
    const u = S.users.get(uid);
    if (!u) return null;
    const blocked = S.blocked.has(uid);
    return h('div', { class: 'profile' },
      avatar('dm', u.id, u.nickname, 96, u.online),
      h('b', { class: 'pf-name' }, u.nickname), h('span', { class: 'pf-id' }, u.username && '@' + u.username),
      h('span', { class: 'pf-st' + (u.online ? ' on' : '') }, u.online ? '온라인' : u.lastSeen ? '마지막 접속 ' + ago(u.lastSeen) : '접속 기록 없음'),
      h('div', { class: 'pf-act' },
        !blocked && h('button', { class: 'btn-install', onclick: () => { closeSheet(); openDm(uid); } }, '1:1 대화하기'),
        h('button', { class: blocked ? 'btn-install' : 'btn-line danger-line', onclick: () => setBlock(uid, !blocked) }, blocked ? '차단 풀기' : '차단하기'),
        S.me.admin && h('button', { class: 'btn-line', onclick: () => adminNick(uid, u.nickname) }, '닉네임 바꾸기')));
  }, 'sheet-sm');
}

// ---------- 채팅방 정보 · 관리 ----------
async function roomAction(path, body, okMsg) {
  try { await api(path, body); if (okMsg) toast(okMsg); return true; } catch (ex) { toast(ex.message); return false; }
}
function openRoomInfo(convId) {
  let renaming = false;
  openSheet(() => (isOpenRoom(S.convs.get(convId) || {}) ? '오픈채팅방 정보' : '채팅방 정보'), () => {
    const c = S.convs.get(convId);
    if (!c) return null;
    const owner = isOwner(c), open = isOpenRoom(c);
    const canRename = !open || owner;
    const nameRow = renaming
      ? h('form', { class: 'rename', onsubmit: async (e) => {
        e.preventDefault();
        const v = e.target.querySelector('input').value.trim();
        if (await roomAction(`/api/convs/${c.id}/rename`, { name: v }, '이름을 바꿨어요.')) { renaming = false; refreshSheet(); }
      } }, h('input', { class: 'inp', value: c.name, maxlength: 30, 'aria-label': '새 채팅방 이름' }), h('button', { class: 'btn-sm' }, '저장'),
      h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => { renaming = false; refreshSheet(); } }, '취소'))
      : h('div', { class: 'ri-name' }, avatar('room', c.id, c.name, 52), h('div', null, h('b', null, c.name),
        h('span', null, open ? `오픈채팅 · 방장 ${user(c.ownerId).nickname}` : '일반 채팅방 · 방장 없음, 투표로 관리')),
      canRename && h('button', { class: 'btn-sm ghost', onclick: () => { renaming = true; refreshSheet(); setTimeout(() => $('.rename input')?.focus(), 0); } }, '이름 바꾸기'));
    const mem = c.members.map(user).sort((a, b) => (b.id === c.ownerId && open) - (a.id === c.ownerId && open) || a.nickname.localeCompare(b.nickname, 'ko'));
    const need = voteNeed(c);
    const row = (u) => {
      const me = u.id === S.me.id;
      const votes = (c.votes || {})[u.id] || [];
      const iVoted = votes.includes(S.me.id);
      return h('div', { class: 'mem-row' },
        h('button', { class: 'av-btn', type: 'button', onclick: () => !me && openProfile(u.id), 'aria-label': u.nickname + ' 프로필' }, avatar('dm', u.id, u.nickname, 40, u.online)),
        h('div', { class: 'mem-t' }, h('span', { class: 'nm' }, u.nickname, me && ' (나)', uidTag(u)), h('span', { class: 'mem-tags' }, memberTags(c, u.id))),
        h('div', { class: 'mem-a' },
          owner && !me && h('button', { class: 'btn-sm ghost', onclick: async () => {
            if (confirm(`${u.nickname}님에게 방장을 넘길까요? 넘기면 나는 일반 멤버가 돼요.`)) await roomAction(`/api/convs/${c.id}/owner`, { userId: u.id }, '방장을 넘겼어요.');
          } }, '방장 넘기기'),
          owner && !me && h('button', { class: 'btn-sm danger', onclick: async () => {
            if (confirm(`${u.nickname}님을 내보낼까요? 이 방에 다시 들어올 수 없어요.`)) await roomAction(`/api/convs/${c.id}/kick`, { userId: u.id }, '내보냈어요.');
          } }, '내보내기'),
          !open && !me && h('button', { class: 'btn-sm ' + (iVoted ? 'ghost' : 'danger'), title: `과반수(${need}명)가 찬성하면 내보내져요`, onclick: async () => {
            if (iVoted) return roomAction(`/api/convs/${c.id}/vote-kick`, { userId: u.id, cancel: true }, '투표를 취소했어요.');
            if (confirm(`${u.nickname}님 내보내기에 찬성할까요?\n${c.members.length - 1}명 중 ${need}명이 찬성하면 내보내져요. 투표는 24시간 동안 유효해요.`)) {
              await roomAction(`/api/convs/${c.id}/vote-kick`, { userId: u.id });
            }
          } }, iVoted ? `찬성 취소 (${votes.length}/${need})` : votes.length ? `내보내기 찬성 (${votes.length}/${need})` : '내보내기 투표')));
    };
    return [
      nameRow,
      c.code && h('div', { class: 'codebox', style: 'margin:16px 0 0' }, '초대 코드 · 친구에게 알려 주면 들어올 수 있어요', h('b', null, c.code)),
      c.code && h('button', { type: 'button', class: 'btn-kakao', onclick: () => shareInvite(c) }, h('span', { class: 'kk-txt' }, 'TALK'), '카톡으로 초대 링크 보내기'),
      owner && h('button', { class: 'btn-judge', onclick: () => openJudge(c.id) }, h('span', { class: 'jg-ic' }, '⚖️'),
        h('span', null, h('b', null, '침묵의 심판'), h('i', null, '떠드는 친구를 골라 잠시 조용히 시켜요'))),
      (!open || owner) && h('button', { class: 'btn-line', style: 'height:46px;margin-top:12px;font-size:15px', onclick: () => openInvite(c.id) }, '+ 친구 초대하기'),
      h('div', { class: 'lab' }, `멤버 ${c.members.length}명`),
      !open && h('p', { class: 'seg-hint', style: 'margin:0 0 8px' }, `나쁘게 행동하는 친구는 '내보내기 투표'로 ${c.members.length - 1}명 중 ${need}명(과반수)이 찬성하면 내보내져요.`),
      h('div', { class: 'mem-list' }, mem.map(row)),
      h('button', { class: 'btn-out', style: 'margin-top:20px', onclick: () => leaveRoom(c.id) }, '채팅방 나가기')
    ];
  });
}
async function leaveRoom(convId) {
  const c = S.convs.get(convId);
  if (!c) return;
  const msg = isOwner(c) && c.members.length > 1 ? '방장이 나가면 가장 오래된 멤버가 새 방장이 돼요. 나갈까요?' : `'${c.name}' 채팅방에서 나갈까요?`;
  if (!confirm(msg)) return;
  S.leaving = convId;
  if (await roomAction(`/api/convs/${convId}/leave`, {}, '채팅방에서 나왔어요.')) {
    S.convs.delete(convId); S.msgs.delete(convId);
    if (S.active === convId) S.active = null;
    closeSheet(); renderAll();
  }
}

// ---------- 침묵의 심판 ----------
function openJudge(convId) {
  const picked = new Set();
  let minutes = 5;
  openSheet('⚖️ 침묵의 심판', () => {
    const c = S.convs.get(convId);
    if (!c || !isOwner(c)) return null;
    const others = c.members.filter((id) => id !== S.me.id).map(user).sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko'));
    const muted = others.filter((u) => muteLeft(c, u.id));
    for (const id of [...picked]) if (!c.members.includes(id)) picked.delete(id);
    return [
      h('p', { class: 'jg-lead' }, '떠드는 친구를 골라 정해진 시간 동안 메시지를 못 보내게 해요. 심판이 내려지면 방 모두에게 알림이 가요.'),
      h('div', { class: 'lab' }, '누구를 조용히 시킬까요? ', h('em', null, `${picked.size}명`)),
      others.length ? h('div', { class: 'chips' }, others.map((u) => h('button', { type: 'button', class: 'chip' + (picked.has(u.id) ? ' act' : ''), 'aria-pressed': String(picked.has(u.id)),
        onclick: () => { picked.has(u.id) ? picked.delete(u.id) : picked.add(u.id); refreshSheet(); } },
      avatar('dm', u.id, u.nickname, 28, u.online), u.nickname, muteLeft(c, u.id) > 0 && h('span', { class: 'uid' }, `🤐 ${minsLeft(muteLeft(c, u.id))}분`))))
        : h('div', { class: 'empty', style: 'padding:8px 0;text-align:left' }, '아직 다른 멤버가 없어요.'),
      h('div', { class: 'lab' }, '얼마 동안?'),
      h('div', { class: 'seg seg-wrap' }, [1, 5, 10, 30, 60].map((m) => h('button', { type: 'button', class: minutes === m ? 'act' : '', 'aria-pressed': String(minutes === m),
        onclick: () => { minutes = m; refreshSheet(); } }, m === 60 ? '1시간' : m + '분'))),
      h('button', { class: 'btn-judge-go', disabled: !picked.size, onclick: async () => {
        if (await roomAction(`/api/convs/${convId}/judge`, { userIds: [...picked], minutes }, '⚖️ 심판이 내려졌어요!')) { picked.clear(); refreshSheet(); }
      } }, picked.size ? `⚖️ ${picked.size}명에게 심판 내리기` : '친구를 골라 주세요'),
      muted.length > 0 && h('div', { class: 'lab' }, `지금 조용한 친구 · ${muted.length}명`),
      muted.map((u) => h('div', { class: 'mem-row' }, avatar('dm', u.id, u.nickname, 36), h('div', { class: 'mem-t' }, h('span', { class: 'nm' }, u.nickname),
        h('span', { class: 'mem-tags' }, h('span', { class: 'tag tag-mute' }, `🤐 ${minsLeft(muteLeft(c, u.id))}분 남음`))),
      h('button', { class: 'btn-sm ghost', onclick: () => roomAction(`/api/convs/${convId}/judge`, { userIds: [u.id], minutes: 0 }, '침묵을 풀어줬어요.') }, '풀어주기'))),
      h('button', { class: 'btn-sm ghost', style: 'margin-top:18px', onclick: () => openRoomInfo(convId) }, '← 채팅방 정보로')
    ];
  }, 'sheet-judge');
}

// ---------- 친구 초대 ----------
function openInvite(convId) {
  const picked = new Set();
  openSheet('친구 초대하기', () => {
    const c = S.convs.get(convId);
    if (!c) return null;
    const cands = [...S.users.values()].filter((u) => u.id !== S.me.id && !c.members.includes(u.id))
      .sort((a, b) => b.online - a.online || a.nickname.localeCompare(b.nickname, 'ko'));
    return [
      cands.length ? h('div', { class: 'chips' }, cands.map((u) => h('button', { type: 'button', class: 'chip' + (picked.has(u.id) ? ' act' : ''), 'aria-pressed': String(picked.has(u.id)),
        onclick: () => { picked.has(u.id) ? picked.delete(u.id) : picked.add(u.id); refreshSheet(); } }, avatar('dm', u.id, u.nickname, 28, u.online), u.nickname, uidTag(u))))
        : h('div', { class: 'empty', style: 'padding:8px 0;text-align:left' }, '초대할 수 있는 친구가 없어요.'),
      h('div', { class: 'modal-f' }, h('button', { type: 'button', class: 'cancel', onclick: () => openRoomInfo(convId) }, '뒤로'),
        h('button', { type: 'button', class: 'ok', disabled: !picked.size, onclick: async () => {
          if (await roomAction(`/api/convs/${convId}/invite`, { userIds: [...picked] }, '초대했어요!')) openRoomInfo(convId);
        } }, picked.size ? `${picked.size}명 초대하기` : '친구를 골라 주세요'))
    ];
  });
}

// ---------- 오픈채팅 둘러보기 ----------
async function openBrowse() {
  let rooms = null;
  const load = async () => { try { rooms = (await api('/api/rooms/open')).rooms; } catch (ex) { toast(ex.message); rooms = []; } refreshSheet(true); };
  // 한글 입력이 끊기지 않도록 검색창은 그대로 두고 목록만 다시 그려요
  const inp = h('input', { class: 'inp', type: 'search', placeholder: '채팅방 이름으로 찾기', 'aria-label': '오픈채팅 검색' });
  const box = h('div', { class: 'open-list' });
  inp.addEventListener('input', () => drawList());
  const drawList = () => {
    if (!rooms) return fill(box, h('div', { class: 'empty' }, '불러오는 중…'));
    const q = inp.value.trim().toLowerCase();
    const list = rooms.filter((r) => r.name.toLowerCase().includes(q));
    fill(box, !list.length && h('div', { class: 'empty' }, rooms.length ? '검색 결과가 없어요.' : '아직 오픈채팅방이 없어요. 새 채팅방에서 "오픈채팅방"을 만들어 보세요!'),
        list.map((r) => h('div', { class: 'open-row' }, avatar('room', r.id, r.name, 44),
          h('div', { class: 'mem-t' }, h('b', null, r.name), h('span', { class: 'uid', style: 'margin:0' }, `👑 ${r.owner || '방장 없음'} · 멤버 ${r.members}명 · ${listTime(r.last)}`)),
          r.joined ? h('button', { class: 'btn-sm ghost', onclick: () => { closeSheet(); openConv(r.id); } }, '열기')
            : r.banned ? h('span', { class: 'tag tag-block' }, '입장 불가')
              : h('button', { class: 'btn-sm', onclick: async () => {
                try { const x = await api('/api/rooms/join', { id: r.id }); await refreshState(); closeSheet(); openConv(x.id); toast('채팅방에 들어왔어요!'); } catch (ex) { toast(ex.message); }
              } }, '들어가기'))));
  };
  openSheet('🔍 오픈채팅 둘러보기', () => { drawList(); return [inp, box]; });
  load();
}

// ---------- 실시간 연결 ----------
function connectWs() {
  clearTimeout(S.wsTimer);
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  S.ws = ws;
  ws.onopen = async () => {
    reportFocus();
    const reconnected = S.retry > 0; Maint.back();
    S.retry = 0;
    el.conn.hidden = true;
    if (reconnected) { // 끊긴 동안 놓친 내용 다시 동기화
      try {
        await refreshState();
        S.msgs.clear();
        if (S.active) { await loadMessages(S.active); markRead(S.active); if (isOpenRoom(activeConv())) requestGames(S.active); }
      } catch (ex) { if (ex.status === 401) logout(); }
    }
  };
  ws.onmessage = (ev) => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    if (d.type === 'sky') return Sky.on(d);
    if (d.type === 'pop') return Pop.on(d);
    if (d.type === 'fc') return FC.on(d);
    if (d.type === 'tac') return Tactic.on(d);
    if (d.type === 'rr') return RR.on(d);
    if (d.type === 'signup') { S.me.signups = d.n; if (d.nick) toast(`🙋 ${d.nick} 님이 가입 허락을 기다려요. 설정에서 볼 수 있어요.`); if (S.nav === 'settings') renderSide(); return; }
    if (d.type === 'maint') return Maint.on(d);
    if (d.type === 'notice') return showNotice(d.notice);
    if (d.type === 'notice_removed') { if (noticeBar && noticeBar.nid === d.id) closeNotice(); return; }
    if (d.type === 'presence') {
      const u = S.users.get(d.userId);
      if (u) { u.online = d.online; u.lastSeen = d.lastSeen; }
      presenceSoon();
    } else if (d.type === 'nick') {
      S.me.nickname = d.nickname; S.me.nickMust = d.must; if (d.must) showNickGate(); else closeNickGate(); renderSide();
    } else if (d.type === 'user') {
      S.users.set(d.user.id, d.user);
      renderRail(); renderSide(); renderChatHeader(); renderPeople(); renderMessages(false); refreshSheet();
    } else if (d.type === 'conv') {
      const old = S.convs.get(d.conv.id);
      S.convs.set(d.conv.id, old ? { ...d.conv, unread: old.unread, mention: old.mention } : d.conv);
      renderSide(); renderPeople(); renderChatHeader(); refreshSheet();
    } else if (d.type === 'conv_removed') {
      const c = S.convs.get(d.convId);
      S.convs.delete(d.convId); S.msgs.delete(d.convId);
      if (c && S.leaving !== d.convId) toast(`'${c.name}' 채팅방에서 내보내졌어요.`);
      if (S.active === d.convId) { S.active = null; closeSheet(); }
      if (G.stage && G.list.get(G.stage.id)?.convId === d.convId) closeStage(true);
      renderAll();
    } else if (d.type === 'blocked') {
      S.blocked = new Set(d.blocked);
      renderSide(); renderChatHeader(); renderMessages(false); renderPeople(); refreshSheet();
    } else if (d.type.startsWith('game')) {
      onGameEvent(d);
    } else if (d.type === 'error') {
      toast(d.text);
    } else if (d.type === 'read') {
      const c = S.convs.get(d.convId);
      if (c) {
        c.reads = c.reads || {};
        c.reads[d.userId] = Math.max(c.reads[d.userId] || 0, d.lastRead);
        if (S.active === d.convId) renderMessages(false);
      }
    } else if (d.type === 'message') onMessage(d.message);
    else if (d.type === 'message_update') onUpdate(d.message);
    else if (d.type === 'user_removed') { // 탈퇴한 사용자가 있으면 목록을 새로 받아와요
      S.msgs.clear();
      refreshState().then(() => { if (S.active) loadMessages(S.active); }).catch(() => {});
    }
  };
  ws.onclose = () => {
    if (!S.me) return;
    const maint = Maint.lost(); el.conn.hidden = maint;
    S.retry++;
    S.wsTimer = setTimeout(connectWs, maint ? 1500 : Math.min(1000 * 2 ** Math.min(S.retry, 4), 15000));
  };
}

// 연결된 척하지만 아무 소식도 안 오는 연결은 버리고 새로 이어요
S.rewire = () => { const w = S.ws; if (!S.me || !w) return; w.onclose = w.onmessage = null; try { w.close(); } catch { /* 이미 닫힘 */ } S.retry = Math.max(1, S.retry || 0); connectWs(); };

function onMessage(m) {
  const c = S.convs.get(m.convId);
  if (!c) { refreshState().then(() => S.convs.has(m.convId) && onMessage(m)); return; }
  const list = S.msgs.get(m.convId);
  if (list && !list.some((x) => x.id === m.id)) list.push(m);
  c.last = m;
  const viewing = (S.active === m.convId || KartLobby.watching(m.convId) || SpyLobby.watching(m.convId)) && !document.hidden;
  if (m.userId !== S.me.id && !viewing) {
    c.unread++;
    if ((m.mentions || []).includes(S.me.id)) c.mention = (c.mention || 0) + 1;
    inAppNotice(c, m);
  }
  if (viewing && m.userId !== S.me.id) wsSend({ type: 'read', convId: m.convId });
  renderSide(); renderRail(); updateTitle();
  if (S.active === m.convId) renderMessages(m.userId === S.me.id);
}

function onUpdate(m) {
  const list = S.msgs.get(m.convId);
  const i = list ? list.findIndex((x) => x.id === m.id) : -1;
  if (i >= 0) list[i] = m;
  const c = S.convs.get(m.convId);
  if (c && c.last && c.last.id === m.id) c.last = m;
  if (S.editing === m.id && m.deleted) S.editing = null;
  renderSide();
  if (S.active === m.convId) renderMessages(false);
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && !DLock.on() && S.active) markRead(S.active); });
// '몇 분 전' 표시가 낡지 않도록 1분마다 갱신
setInterval(() => { if (S.me && el.app) { renderChatHeader(); renderPeople(); refreshSheet(); if (S.nav === 'friends') renderSide(); } }, 30000);
document.addEventListener('click', () => { if (el.emoPop) el.emoPop.hidden = true; });

// ---------- 푸시 알림 ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64ToU8 = (b) => { const p = '='.repeat((4 - b.length % 4) % 4); const r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
async function refreshPush() {
  if (!pushSupported()) S.push = 'unsupported';
  else if (Notification.permission === 'denied') S.push = 'denied';
  else S.push = (await currentSub()) && Notification.permission === 'granted' ? 'on' : 'off';
  if (S.me && el.app && S.nav === 'settings') renderSide();
}
function pushSection() {
  const st = S.push || 'off';
  if (st === 'unsupported') return h('p', { class: 'install-hint' }, '이 브라우저는 알림을 지원하지 않아요. (아이폰/아이패드는 앱을 홈 화면에 설치해야 알림이 와요.)');
  if (st === 'denied') return h('p', { class: 'install-hint' }, '알림이 차단돼 있어요. 브라우저 주소창 왼쪽 자물쇠 → 사이트 설정에서 알림을 허용해 주세요.');
  return h('button', { class: st === 'on' ? 'btn-line' : 'btn-install', style: 'height:48px;margin-top:10px;font-size:15px', onclick: st === 'on' ? disablePush : enablePush },
    st === 'on' ? '알림 끄기' : '알림 켜기');
}
async function enablePush() {
  try {
    if ((await Notification.requestPermission()) !== 'granted') { toast('알림이 허용되지 않았어요.'); return refreshPush(); }
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
    await api('/api/push/subscribe', { subscription: sub.toJSON(), hide: DLock.quiet() });
    try { localStorage.setItem('push:' + S.me.id, '1'); } catch { /* 무시 */ }
    toast('알림을 켰어요!');
  } catch (ex) { toast('알림을 켜지 못했어요: ' + ex.message); }
  refreshPush();
}
async function disablePush() {
  try {
    const sub = await currentSub();
    if (sub) { await api('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
    try { localStorage.removeItem('push:' + S.me.id); } catch { /* 무시 */ }
  } catch { /* 무시 */ }
  refreshPush();
}
// 같은 기기를 여러 명이 쓰므로, 로그아웃하면 이 기기의 알림 연결을 끊어요
async function dropPushOnLogout() {
  try { const sub = await currentSub(); if (sub) { await api('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch { /* 무시 */ }
}
// 로그인할 때, 이 사용자가 전에 알림을 켠 적이 있으면 조용히 다시 연결해요
async function restorePush() {
  try {
    if (!pushSupported() || Notification.permission !== 'granted' || localStorage.getItem('push:' + S.me.id) !== '1') return;
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key) });
    await api('/api/push/subscribe', { subscription: sub.toJSON(), hide: DLock.quiet() });
  } catch { /* 무시 */ }
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'open-conv' && S.me && S.convs.has(Number(e.data.convId))) openConv(Number(e.data.convId));
  });
}

// ---------- 앱 설치 (PWA) ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (S.me && el.app) renderSide(); });
window.addEventListener('appinstalled', () => { installEvt = null; if (S.me && el.app) renderSide(); toast('앱이 설치됐어요!'); });
function openPlaza() { location.href = '/plaza/index.html'; } // 디톡 광장도 화면을 통째로 써요
// 광장의 게임 문(/?play=이름)으로 나오면 그 게임을 바로 열어요
function playFrom(k) {
  const f = { kart: openRacerLobby, spy: openSpyLobby, rr: () => RR.open(), pop: () => Pop.open(), sky: () => Sky.open(), fc: () => FC.open(), bb: () => BB.open(), snow: () => Snow.open(), tac: () => Tactic.open(), stock: () => Stock.open(), chess: playChess }[k];
  if (!f) return; let n = 0; const go = () => { if ((!S.ws || S.ws.readyState !== 1) && n++ < 40) return setTimeout(go, 100); f(); }; go(); // 서버와 이어진 다음에 열어요
}
function playChess() {
  const L = sortedConvs().filter((c) => isOpenRoom(c) && !/로비$/.test(c.name)).slice(0, 12); if (!L.length) return toast('채팅방에 들어가면 체스를 둘 수 있어요');
  openSheet('♟️ 체스', () => [h('p', { class: 'seg-hint', style: 'margin:0 0 12px' }, '어느 채팅방에서 둘까요? 혼자면 AI와 둘 수 있어요.'), L.map((c) => h('button', { class: 'g-card', onclick: () => { closeSheet(); openConv(c.id); wsSend({ type: 'game', convId: c.id, action: 'create', kind: 'chess' }); } }, h('span', { class: 'mem-t' }, h('b', null, convName(c)))))]);
}
function openFps() { location.href = '/fps/index.html'; } // FPS 테스트 모드는 화면을 통째로 쓰는 따로 있는 페이지예요
function openTetris() { window.open('https://tetris-arcade-w55w.vercel.app/', '_blank', 'noopener'); } // 테트리스는 따로 있는 사이트라 새 창으로 열어요
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

// ---------- 시작 ----------
async function boot() {
  // 초대 링크(/?join=코드)로 들어오면 로그인한 뒤에 그 방으로 들어가요
  const jc = new URLSearchParams(location.search).get('join');
  if (jc) { try { sessionStorage.setItem('join', jc); } catch { /* 무시 */ } history.replaceState(null, '', '/'); }
  const play = new URLSearchParams(location.search).get('play');
  try {
    await api('/api/state'); // 로그인 여부 확인
  } catch (ex) {
    try { const r = await api('/api/signup/status'); if (r.state === 'wait') return showWait(); if (r.state === 'ok') return boot(); if (r.state === 'no') { showLogin(); return toast('가입이 허락되지 않았어요. 운영자에게 물어봐 주세요.'); } } catch { /* 무시 */ }
    return showLogin();
  }
  buildApp();
  await refreshState();
  DLock.boot();
  S.retry = 0;
  renderAll();
  connectWs();
  restorePush();
  refreshPush();
  Stock.resume();
  if (S.me.nickMust) showNickGate();
  if (play) { history.replaceState(null, '', '/'); playFrom(play); } else showPatchNotes(false);
  const wanted = Number(new URLSearchParams(location.search).get('conv'));
  if (wanted && S.convs.has(wanted)) { history.replaceState(null, '', '/'); openConv(wanted); }
  let join = null;
  try { join = sessionStorage.getItem('join'); sessionStorage.removeItem('join'); } catch { /* 무시 */ }
  if (join && /^[A-Za-z0-9]{4,8}$/.test(join)) {
    try { const r = await api('/api/rooms/join', { code: join }); await refreshState(); openConv(r.id); toast('초대받은 채팅방에 들어왔어요!'); }
    catch (ex) { toast(ex.message); }
  }
}

boot();
