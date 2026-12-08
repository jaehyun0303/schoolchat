'use strict';
/* 🕵️ 밤의 학교 — 화면. games.js(G, gsend, nick, closeStage …)와 app.js(h, fill, S, user, toast …)를 같이 써요.
   맵·거리 규칙은 spymap.js(SpyMap)를 서버와 똑같이 써요. */
const Spy = (() => {
  const MP = window.SpyMap;
  const COL = Object.fromEntries(MP.COLORS.map((c) => [c.id, c]));
  const TS0 = 32;            // 미리 그려 두는 맵의 칸 크기(px)
  const SPEED = 4.2, GHOST_SPEED = 5.4;
  const VIS = { crew: 5.5, imp: 7.5, dark: 1.9 };
  let V = null;              // 지금 화면에 띄운 판

  // ---------- 그림 (선택) : public/spy/ 에 넣으면 자동으로 써요 ----------
  const ART = {};
  function art(name, cb) {
    if (ART[name] !== undefined) { if (ART[name] && cb) cb(ART[name]); return ART[name]; }
    ART[name] = null;
    const im = new Image();
    im.onload = () => { ART[name] = im; if (cb) cb(im); };
    im.onerror = () => { ART[name] = false; };
    im.src = '/spy/' + name;
    return null;
  }
  const bgArt = (node, name) => art(name, (im) => { node.style.backgroundImage = `url("${im.src}")`; node.classList.add('has-art'); });
  ['intro-crew.png', 'intro-imp.png', 'eject.png', 'meeting.png', 'win-crew.png', 'win-imp.png'].forEach((n) => art(n));

  // ---------- 캐릭터 (디톡 마스코트) ----------
  function ell(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
  function drawMascot(ctx, x, y, s, colorId, o = {}) {
    const col = COL[colorId] || COL.white;
    const r = s * 0.42;
    const t = o.t || 0;
    const bob = o.walk ? Math.abs(Math.sin(t * 12)) * -0.06 * s : 0;
    const face = o.face || 1;
    ctx.save();
    ctx.translate(x, y + bob);
    const lw = Math.max(1.5, s * 0.055);
    ctx.lineWidth = lw; ctx.strokeStyle = '#1B1D2A'; ctx.lineJoin = 'round';
    if (o.dead) {
      // 쓰러진 모습: 옆으로 누워 눈이 X
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ell(ctx, 0, r * 0.45, r * 1.25, r * 0.3);
      ctx.rotate(Math.PI / 2 * face * 0.9);
      ctx.scale(1, 0.95);
    } else if (!o.ghost) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ell(ctx, 0, r * 0.98, r * 0.85, r * 0.24); }
    if (o.ghost) ctx.globalAlpha = o.alpha ?? 0.5;
    if (!o.ghost && !o.dead) {
      const f = o.walk ? Math.sin(t * 12) * 0.13 * s : 0;
      ctx.fillStyle = col.d;
      ell(ctx, -r * 0.42, r * 0.86 + Math.max(0, f) * 0.4, r * 0.3, r * 0.2); ctx.stroke();
      ell(ctx, r * 0.42, r * 0.86 + Math.max(0, -f) * 0.4, r * 0.3, r * 0.2); ctx.stroke();
    }
    // 뿔
    ctx.fillStyle = col.c;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.52, -r * 0.62);
      ctx.quadraticCurveTo(sx * r * 0.78, -r * 1.32, sx * r * 0.2, -r * 0.88);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // 몸
    ctx.beginPath();
    if (o.ghost) {
      ctx.moveTo(-r, 0); ctx.arc(0, 0, r, Math.PI, 0);
      ctx.lineTo(r, r * 0.7);
      for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(r - (i + 0.5) * r / 2, r * (i % 2 ? 0.7 : 1.05), r - (i + 1) * r / 2, r * 0.7);
      ctx.closePath();
    } else ctx.ellipse(0, 0, r, r * 0.96, 0, 0, Math.PI * 2);
    ctx.fillStyle = col.c; ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ell(ctx, -r * 0.35, -r * 0.45, r * 0.22, r * 0.14);
    // 볼
    ctx.fillStyle = 'rgba(255,120,150,.45)';
    ell(ctx, -r * 0.55 + face * r * 0.12, r * 0.2, r * 0.14, r * 0.09); ell(ctx, r * 0.55 + face * r * 0.12, r * 0.2, r * 0.14, r * 0.09);
    // 눈
    const ex = face * r * 0.14;
    if (o.dead) {
      ctx.strokeStyle = '#1B1D2A'; ctx.lineWidth = lw * 1.1;
      for (const sx of [-1, 1]) {
        const cx = sx * r * 0.3 + ex, cy = -r * 0.12, k = r * 0.13;
        ctx.beginPath(); ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k); ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k); ctx.stroke();
      }
    } else {
      for (const sx of [-1, 1]) {
        ctx.fillStyle = '#fff'; ell(ctx, sx * r * 0.3 + ex, -r * 0.12, r * 0.19, r * 0.22);
        ctx.fillStyle = '#1B1D2A'; ell(ctx, sx * r * 0.3 + ex + face * r * 0.06, -r * 0.08, r * 0.1, r * 0.12);
      }
      ctx.strokeStyle = '#1B1D2A'; ctx.lineWidth = lw * 0.8;
      ctx.beginPath(); ctx.arc(ex, r * 0.22, r * 0.14, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    }
    if (o.ghost) { // 머리 위 링
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#FDE68A'; ctx.lineWidth = lw * 1.2;
      ctx.beginPath(); ctx.ellipse(0, -r * 1.3, r * 0.45, r * 0.13, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  function mascotEl(colorId, size, o) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cv = h('canvas', { class: 'spy-mc', width: Math.round(size * dpr), height: Math.round(size * dpr) });
    cv.style.cssText = `width:${size}px;height:${size}px`;
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    drawMascot(c, size / 2, size * 0.56, size * 0.95, colorId, o || {});
    return cv;
  }

  // ---------- 맵 미리 그리기 ----------
  let MAPCV = null;
  function mapCanvas() {
    if (MAPCV) return MAPCV;
    const cv = document.createElement('canvas');
    cv.width = MP.W * TS0; cv.height = MP.H * TS0;
    const c = cv.getContext('2d');
    const T = TS0;
    const roomOf = (x, y) => MP.roomAt(x + 0.5, y + 0.5);
    c.fillStyle = '#12131F'; c.fillRect(0, 0, cv.width, cv.height);
    for (let y = 0; y < MP.H; y++) for (let x = 0; x < MP.W; x++) {
      const v = MP.grid[y * MP.W + x];
      if (v === 0) {
        // 아래가 바닥이면 벽 앞면을 그려서 입체감
        const below = y + 1 < MP.H && MP.grid[(y + 1) * MP.W + x] !== 0;
        c.fillStyle = below ? '#3B3F5E' : '#1C1E2E';
        c.fillRect(x * T, y * T, T, T);
        if (below) { c.fillStyle = '#4A4F73'; c.fillRect(x * T, y * T, T, T * 0.22); c.fillStyle = '#2B2E47'; c.fillRect(x * T, y * T + T * 0.86, T, T * 0.14); }
        continue;
      }
      const rm = roomOf(x, y);
      c.fillStyle = rm ? ((x + y) % 2 ? rm.floor : rm.floor2) : ((x + y) % 2 ? '#6D7182' : '#646879');
      c.fillRect(x * T, y * T, T, T);
      c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(x * T, y * T + T - 1, T, 1); c.fillRect(x * T + T - 1, y * T, 1, T);
    }
    // 복도 가운데 줄
    c.fillStyle = 'rgba(255,255,255,.08)';
    c.fillRect(4 * T, 28.45 * T, 57 * T, T * 0.1);
    // 가구
    for (const f of MP.FURN) {
      const [x0, y0, x1, y1] = f.r, X = x0 * T, Y = y0 * T, w = (x1 - x0) * T, hh = (y1 - y0) * T;
      c.save();
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(X + 3, Y + 5, w, hh);
      if (f.k === 'shelf') {
        c.fillStyle = '#6B4226'; c.fillRect(X, Y, w, hh);
        const books = ['#E5484D', '#3B82F6', '#F5C518', '#22A559', '#8B5CF6', '#F97316'];
        for (let i = 0; i < (y1 - y0) * 3; i++) { c.fillStyle = books[(i * 7 + x0) % books.length]; c.fillRect(X + 4, Y + 3 + i * (T / 3), w - 8, T / 3 - 3); }
      } else if (f.k === 'table') {
        c.fillStyle = '#C9A375'; c.fillRect(X, Y, w, hh); c.fillStyle = '#B48C5E'; c.fillRect(X, Y + hh - 5, w, 5);
        c.fillStyle = '#E8EAF0'; for (let i = 0; i < x1 - x0; i++) c.fillRect(X + i * T + 7, Y + 8, T - 14, hh / 2 - 10);
      } else if (f.k === 'bench') {
        c.fillStyle = '#2F3B45'; c.fillRect(X, Y, w, hh); c.fillStyle = '#8FD3C8';
        for (let i = 0; i < x1 - x0; i += 2) { c.beginPath(); c.arc(X + i * T + T / 2, Y + hh / 2, T * 0.22, 0, 7); c.fill(); }
      } else if (f.k === 'bed') {
        c.fillStyle = '#E8EEF5'; c.fillRect(X, Y, w, hh); c.fillStyle = '#fff'; c.fillRect(X + 4, Y + 4, w - 8, T * 0.6); c.fillStyle = '#7CB4E0'; c.fillRect(X, Y + hh * 0.45, w, hh * 0.55);
      } else if (f.k === 'desk') {
        c.fillStyle = '#9A7148'; c.fillRect(X, Y, w, hh);
        c.fillStyle = '#1F2433'; for (let i = 0; i < x1 - x0; i += 2) c.fillRect(X + i * T + 6, Y + 3, T - 8, hh * 0.55);
        c.fillStyle = '#5EEAD4'; for (let i = 0; i < x1 - x0; i += 2) c.fillRect(X + i * T + 8, Y + 5, T - 12, hh * 0.35);
      } else if (f.k === 'boiler') {
        c.fillStyle = '#B4643C'; c.beginPath(); c.roundRect(X, Y, w, hh, T * 0.6); c.fill();
        c.fillStyle = '#D9895A'; c.beginPath(); c.roundRect(X + 6, Y + 6, w - 12, hh * 0.4, T * 0.4); c.fill();
        c.fillStyle = '#2B2E47'; c.beginPath(); c.arc(X + w / 2, Y + hh * 0.68, T * 0.45, 0, 7); c.fill();
        c.fillStyle = '#F97316'; c.beginPath(); c.arc(X + w / 2, Y + hh * 0.68, T * 0.25, 0, 7); c.fill();
      } else if (f.k === 'piano') {
        c.fillStyle = '#15161F'; c.fillRect(X, Y, w, hh); c.fillStyle = '#F4F4F6'; c.fillRect(X + 3, Y + hh * 0.55, w - 6, hh * 0.4);
        c.fillStyle = '#15161F'; for (let i = 1; i < 14; i++) if (i % 7 !== 3 && i % 7 !== 0) c.fillRect(X + 3 + i * (w - 6) / 14 - 2, Y + hh * 0.55, 4, hh * 0.22);
      }
      c.restore();
    }
    // 임무 기계
    for (const s of MP.STATIONS) {
      const X = s.x * T, Y = s.y * T;
      c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.roundRect(X - T * 0.34, Y - T * 0.26, T * 0.72, T * 0.66, 6); c.fill();
      c.fillStyle = '#2E3350'; c.beginPath(); c.roundRect(X - T * 0.38, Y - T * 0.34, T * 0.76, T * 0.66, 6); c.fill();
      c.fillStyle = '#5D6694'; c.fillRect(X - T * 0.3, Y - T * 0.26, T * 0.6, T * 0.08);
      c.font = `${T * 0.4}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s.icon, X, Y + T * 0.03);
    }
    // 환기구
    for (const v of MP.VENTS) {
      const X = v.x * T, Y = v.y * T;
      c.fillStyle = '#2A2C38'; c.beginPath(); c.roundRect(X - T * 0.4, Y - T * 0.3, T * 0.8, T * 0.6, 4); c.fill();
      c.strokeStyle = '#7C8199'; c.lineWidth = 2;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(X + i * T * 0.13, Y - T * 0.22); c.lineTo(X + i * T * 0.13, Y + T * 0.22); c.stroke(); }
    }
    // 비상벨 (급식실 가운데 작은 탁자)
    { const X = MP.BUTTON.x * T, Y = MP.BUTTON.y * T;
      c.fillStyle = '#8C6A4A'; c.beginPath(); c.arc(X, Y, T * 0.75, 0, 7); c.fill();
      c.fillStyle = '#5C4330'; c.beginPath(); c.arc(X, Y + 3, T * 0.42, 0, 7); c.fill();
      c.fillStyle = '#E5484D'; c.beginPath(); c.arc(X, Y, T * 0.38, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(X - T * 0.1, Y - T * 0.12, T * 0.12, 0, 7); c.fill(); }
    // 고치는 곳
    for (const [k, p] of Object.entries(MP.PANELS)) {
      const X = p.x * T, Y = p.y * T;
      c.fillStyle = k === 'lights' ? '#E2C044' : '#7B8CA6'; c.beginPath(); c.roundRect(X - T * 0.33, Y - T * 0.38, T * 0.66, T * 0.72, 5); c.fill();
      c.fillStyle = '#1B1D2A'; c.font = `bold ${T * 0.42}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(k === 'lights' ? '⚡' : '◉', X, Y);
    }
    // 방 이름
    c.font = `800 ${T * 0.55}px Pretendard,"Noto Sans KR",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const rm of MP.ROOMS) {
      const [x0, y0, x1] = rm.r;
      const X = ((x0 + x1) / 2) * T, Y = (y0 + 0.75) * T;
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillText(rm.name, X + 2, Y + 2);
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(rm.name, X, Y);
    }
    return (MAPCV = cv);
  }

  // ---------- 시야 ----------
  function visPoly(cx, cy, R) {
    const pts = [], N = 220;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      let d = 0;
      while (d < R) { d += 0.12; if (MP.cell(cx + dx * d, cy + dy * d) === 0) { d = Math.min(R, d + 0.45); break; } }
      d = Math.min(d, R);
      pts.push([cx + dx * d, cy + dy * d]);
    }
    return pts;
  }
  const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;

  // ---------- 상태 ----------
  const meP = () => V && V.st && V.st.players.find((p) => p.id === S.me.id);
  const pInfo = (id) => V && V.st && V.st.players.find((p) => p.id === id);
  const colorName = (id) => (COL[pInfo(id)?.color] || {}).name || '';
  const visionR = () => {
    const st = V.st;
    if (!st.me.alive) return 99;
    return st.me.role === 'imp' ? VIS.imp : st.sab && st.sab.kind === 'lights' ? VIS.dark : VIS.crew;
  };

  function view(g, body, first) {
    const mine = g.players.includes(S.me.id);
    if (!mine) {
      stop();
      fill(body, h('div', { class: 'spy-spec' }, h('div', { class: 'lobby-ic' }, '🕵️'),
        h('h3', null, g.status === 'done' ? '게임이 끝났어요' : '밤의 학교 진행 중'),
        h('p', null, g.status === 'done' ? g.result : '역할이 비밀이라 참가한 사람만 화면을 볼 수 있어요. 다음 판에 같이 해요!')));
      if (g.status === 'done') resultBanner(g, body);
      return;
    }
    if (first || !V || V.g.id !== g.id) build(g, body);
    V.g = g;
  }

  function build(g, body) {
    const keep = V && V.g.id === g.id ? { st: V.st, chat: V.chat } : null;
    stop();
    const cv = h('canvas', { class: 'spy-cv', tabindex: 0, 'aria-label': '밤의 학교 게임 화면' });
    const wrap = h('div', { class: 'spy-wrap' }, cv);
    const el2 = {
      tasks: h('div', { class: 'spy-tasks' }), alert: h('div', { class: 'spy-alert', hidden: true }),
      btns: h('div', { class: 'spy-btns' }), left: h('div', { class: 'spy-lb' }),
      over: h('div', { class: 'spy-over', hidden: true }), modal: h('div', { class: 'spy-modal', hidden: true }),
      map: h('div', { class: 'spy-mapo', hidden: true }), gchat: h('div', { class: 'spy-gchat', hidden: true }), vent: h('div', { class: 'spy-vent', hidden: true })
    };
    wrap.append(el2.tasks, el2.alert, el2.vent, el2.btns, el2.left, el2.gchat, el2.map, el2.modal, el2.over);
    fill(body, wrap);
    V = { g, cv, wrap, el: el2, st: keep ? keep.st : null, chat: keep ? keep.chat : [], me: { x: 0, y: 0, face: 1, walk: false }, others: new Map(), bodies: [],
      keys: new Set(), joy: null, raf: 0, last: performance.now(), sendT: 0, sentX: null, phaseKey: '', t: 0, task: null, ovKey: '' };
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      V.TS = Math.max(22 * dpr, Math.min(60 * dpr, Math.floor(Math.min(cv.width, cv.height) / 13)));
    };
    V.resize = resize;
    resize();
    addEventListener('resize', resize);
    V.kd = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { V.keys.add(k); e.preventDefault(); return; }
      if (V.task || !V.st || V.st.phase !== 'play') return;
      if (k === 'e' || k === ' ') { e.preventDefault(); doUse(); }
      else if (k === 'r') doReport();
      else if (k === 'q') doKill();
      else if (k === 'v') doVent();
      else if (k === 'm') toggleMap();
    };
    V.ku = (e) => V.keys.delete(e.key.toLowerCase());
    addEventListener('keydown', V.kd); addEventListener('keyup', V.ku);
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); V.joy = { x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY }; cv.focus(); });
    cv.addEventListener('pointermove', (e) => { if (V.joy) { V.joy.x = e.offsetX; V.joy.y = e.offsetY; } });
    const up = () => { V.joy = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.focus();
    mapCanvas();
    if (V.st) applyState(V.st, true);
    gsend(g, { action: 'sync' });
    const loop = (now) => {
      if (!V || V.cv !== cv) return;
      const dt = Math.min(0.05, (now - V.last) / 1000);
      V.last = now; V.t += dt;
      if (V.st) { update(dt); draw(); hudTick(); }
      V.raf = requestAnimationFrame(loop);
    };
    V.raf = requestAnimationFrame(loop);
  }

  function stop() {
    if (!V) return;
    cancelAnimationFrame(V.raf);
    removeEventListener('keydown', V.kd); removeEventListener('keyup', V.ku); removeEventListener('resize', V.resize);
    holdOff();
    V = null;
  }

  // ---------- 서버 이벤트 ----------
  function on(d) {
    if (!V || V.g.id !== d.id) return;
    if (d.type === 'game_spy') applyState(d.s);
    else if (d.type === 'game_spytick') {
      const seen = new Set();
      for (const [id, x, y, alive] of d.ps) {
        seen.add(id);
        const o = V.others.get(id);
        if (!o) V.others.set(id, { x, y, tx: x, ty: y, face: 1, alive, walkT: 0 });
        else { if (Math.abs(x - o.tx) > 0.01) o.face = x > o.tx ? 1 : -1; o.walk = Math.hypot(x - o.tx, y - o.ty) > 0.02; o.tx = x; o.ty = y; o.alive = alive; }
      }
      for (const id of [...V.others.keys()]) if (!seen.has(id)) V.others.delete(id);
      V.bodies = d.bs.map(([uid, x, y]) => ({ uid, x, y }));
    } else if (d.type === 'game_spypos') {
      V.me.x = d.x; V.me.y = d.y; V.sentX = null;
      if (V.st) V.st.me.vent = d.vent;
      renderVent();
    } else if (d.type === 'game_spychat') {
      V.chat.push(d.c);
      if (V.chat.length > 150) V.chat.shift();
      renderChats();
    }
  }

  function applyState(s, silent) {
    const prev = V.st;
    const now = Date.now();
    s.endAt = now + s.endIn;
    s.me.killAt = now + s.me.killIn;
    s.sabAt = now + s.sabIn;
    s.btnAt = now + s.btnIn;
    if (s.sab) s.sab.endAt = now + s.sab.endIn;
    V.st = s;
    V.chat = s.chat.slice();
    const key = s.phase + ':' + (s.sub || '');
    const changed = key !== V.phaseKey;
    // 처음, 단계가 바뀔 때(회의 뒤 자리 정리), 환기구 안에서는 서버가 정한 자리로
    if (!prev || changed || s.me.vent >= 0) { V.me.x = s.me.x; V.me.y = s.me.y; V.sentX = null; }
    if (changed) {
      V.phaseKey = key;
      if (s.phase !== 'play') { closeTask(); V.el.map.hidden = true; V.others.clear(); V.bodies = []; }
    }
    if (prev && prev.me.alive && !s.me.alive && s.phase === 'play') toast('💀 임포스터에게 당했어요… 유령이 되어도 임무는 할 수 있어요.');
    if (V.task && V.task.fix && !s.sab) closeTask();
    renderTasks(); renderAlert(); renderButtons(); renderVent(); renderOverlay(); renderChats();
    if (!V.el.map.hidden) drawMap();
  }

  // ---------- 움직이기 ----------
  function canMove() { const s = V.st; return s.phase === 'play' && !V.task && s.me.vent < 0 && V.el.map.hidden; }
  function update(dt) {
    const s = V.st, me = V.me;
    me.walk = false;
    if (canMove()) {
      let mx = 0, my = 0;
      const k = V.keys;
      if (k.has('arrowleft') || k.has('a')) mx--; if (k.has('arrowright') || k.has('d')) mx++;
      if (k.has('arrowup') || k.has('w')) my--; if (k.has('arrowdown') || k.has('s')) my++;
      if (V.joy) { const dx = V.joy.x - V.joy.x0, dy = V.joy.y - V.joy.y0, l = Math.hypot(dx, dy); if (l > 8) { mx = dx / Math.max(l, 45); my = dy / Math.max(l, 45); } }
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      if (mx || my) {
        const sp = (s.me.alive ? SPEED : GHOST_SPEED) * dt;
        if (s.me.alive) [me.x, me.y] = MP.move(me.x, me.y, mx * sp, my * sp);
        else { me.x = Math.max(0.5, Math.min(MP.W - 0.5, me.x + mx * sp)); me.y = Math.max(0.5, Math.min(MP.H - 0.5, me.y + my * sp)); }
        if (mx) me.face = mx > 0 ? 1 : -1;
        me.walk = true;
      }
      V.sendT -= dt;
      if (V.sendT <= 0 && (!V.sentX || Math.hypot(V.sentX[0] - me.x, V.sentX[1] - me.y) > 0.01)) {
        V.sendT = 0.08;
        V.sentX = [me.x, me.y];
        gsend(V.g, { action: 'mv', x: Math.round(me.x * 1000) / 1000, y: Math.round(me.y * 1000) / 1000 });
      }
    }
    const f = Math.min(1, dt * 12);
    for (const o of V.others.values()) { o.x += (o.tx - o.x) * f; o.y += (o.ty - o.y) * f; }
    // 임무 창을 연 채로 멀어지면 닫기
    if (V.task && V.task.at && !near(me, V.task.at, MP.RANGE.use + 0.6)) closeTask();
  }

  // ---------- 그리기 ----------
  function draw() {
    const { cv, me, st } = V;
    const ctx = cv.getContext('2d');
    const TS = V.TS, W = cv.width, H = cv.height;
    const camX = me.x * TS - W / 2, camY = me.y * TS - H / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0B0C16'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mapCanvas(), -camX, -camY, MP.W * TS, MP.H * TS);
    const sx = (x) => x * TS - camX, sy = (y) => y * TS - camY;
    const alive = st.me.alive;
    const R = visionR();
    const poly = alive ? visPoly(me.x, me.y, R) : null;
    const visible = (x, y) => !alive || (Math.hypot(x - me.x, y - me.y) <= R + 0.2 && MP.sees(me.x, me.y, x, y));
    // 내 임무 표시 (노란 테두리)
    if (st.me.role === 'crew' && (st.phase === 'play')) {
      const pulse = 0.55 + Math.sin(V.t * 5) * 0.35;
      ctx.strokeStyle = `rgba(253,224,71,${pulse})`; ctx.lineWidth = Math.max(2, TS * 0.08);
      for (const t of st.me.tasks) if (!t.done) {
        const s = MP.STATIONS[t.st];
        ctx.beginPath(); ctx.roundRect(sx(s.x) - TS * 0.48, sy(s.y) - TS * 0.44, TS * 0.96, TS * 0.86, 8); ctx.stroke();
      }
    }
    if (st.sab && st.phase === 'play') {
      ctx.strokeStyle = `rgba(239,68,68,${0.5 + Math.sin(V.t * 8) * 0.4})`; ctx.lineWidth = Math.max(2, TS * 0.09);
      for (const k of st.sab.kind === 'lights' ? ['lights'] : ['boilA', 'boilB']) {
        const p = MP.PANELS[k];
        ctx.beginPath(); ctx.roundRect(sx(p.x) - TS * 0.45, sy(p.y) - TS * 0.5, TS * 0.9, TS * 0.96, 8); ctx.stroke();
      }
    }
    // 쓰러진 친구
    for (const b of V.bodies) {
      if (!visible(b.x, b.y)) continue;
      const pi = pInfo(b.uid);
      drawMascot(ctx, sx(b.x), sy(b.y), TS, pi?.color, { dead: true, face: b.uid % 2 ? 1 : -1 });
    }
    // 다른 사람 (아래쪽에 있는 사람을 나중에 그려서 겹침이 자연스럽게)
    const list = [...V.others.entries()].map(([id, o]) => ({ id, ...o }));
    if (st.me.vent < 0) list.push({ id: S.me.id, x: me.x, y: me.y, face: me.face, walk: me.walk, alive: alive ? 1 : 0, self: true });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) {
      if (!o.self && o.alive && !visible(o.x, o.y)) continue;
      const pi = pInfo(o.id);
      if (!pi) continue;
      drawMascot(ctx, sx(o.x), sy(o.y), TS, pi.color, { face: o.face, walk: o.walk, t: V.t + o.id, ghost: !o.alive, alpha: o.self ? 0.65 : 0.45 });
      const name = o.self ? '나' : user(o.id).nickname;
      ctx.font = `800 ${Math.max(11, TS * 0.3)}px Pretendard,"Noto Sans KR",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.lineWidth = Math.max(3, TS * 0.09); ctx.strokeStyle = 'rgba(10,11,20,.85)'; ctx.lineJoin = 'round';
      const ny = sy(o.y) - TS * 0.62;
      ctx.strokeText(name, sx(o.x), ny);
      ctx.fillStyle = pi.imp ? '#FF5A5F' : o.alive ? '#fff' : '#C7CCFF';
      ctx.fillText(name, sx(o.x), ny);
    }
    // 어둠 (시야 밖)
    if (alive) {
      if (!V.fog || V.fog.width !== W || V.fog.height !== H) { V.fog = document.createElement('canvas'); V.fog.width = W; V.fog.height = H; }
      const f = V.fog.getContext('2d');
      f.globalCompositeOperation = 'source-over';
      f.clearRect(0, 0, W, H);
      f.fillStyle = 'rgba(6,7,16,.93)'; f.fillRect(0, 0, W, H);
      f.globalCompositeOperation = 'destination-out';
      const gr = f.createRadialGradient(sx(me.x), sy(me.y), R * TS * 0.55, sx(me.x), sy(me.y), R * TS);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      f.fillStyle = gr;
      f.beginPath(); poly.forEach(([x, y], i) => (i ? f.lineTo(sx(x), sy(y)) : f.moveTo(sx(x), sy(y)))); f.closePath(); f.fill();
      ctx.drawImage(V.fog, 0, 0);
    }
    if (st.me.vent >= 0) { // 환기구 속
      ctx.fillStyle = 'rgba(6,7,16,.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FF5A5F'; ctx.font = `800 ${TS * 0.4}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('환기구 속에 숨어 있어요', W / 2, H / 2 - TS);
    }
    if (V.joy) {
      const k = cv.width / cv.clientWidth;
      ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.arc(V.joy.x0 * k, V.joy.y0 * k, 45 * k, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(V.joy.x * k, V.joy.y * k, 16 * k, 0, 7); ctx.fill();
    }
  }

  // ---------- 가까이 있는 것 ----------
  function nearby() {
    const s = V.st, me = V.me, out = {};
    if (s.phase !== 'play') return out;
    const alive = s.me.alive;
    if (s.me.role === 'crew') {
      const t = s.me.tasks.find((t) => !t.done && near(me, MP.STATIONS[t.st], MP.RANGE.use));
      if (t) out.task = t;
    }
    if (alive && s.me.vent < 0) {
      if (near(me, MP.BUTTON, MP.RANGE.use + 1)) out.button = true;
      if (s.sab) for (const k of s.sab.kind === 'lights' ? ['lights'] : ['boilA', 'boilB']) if (near(me, MP.PANELS[k], MP.RANGE.use)) out.panel = k;
      out.body = V.bodies.find((b) => near(me, b, MP.RANGE.report) && MP.sees(me.x, me.y, b.x, b.y));
      if (s.me.role === 'imp') {
        let best = null, bd = 1e9;
        for (const [id, o] of V.others) {
          const pi = pInfo(id);
          if (!o.alive || !pi || pi.imp) continue;
          const dd = Math.hypot(o.x - me.x, o.y - me.y);
          if (dd <= MP.RANGE.kill && dd < bd && MP.sees(me.x, me.y, o.x, o.y)) { bd = dd; best = id; }
        }
        out.kill = best;
        out.vent = MP.VENTS.findIndex((v) => near(me, v, MP.RANGE.vent));
        if (out.vent < 0) delete out.vent;
      }
    }
    return out;
  }

  // ---------- 행동 ----------
  function doUse() {
    const n = nearby();
    if (n.panel) return openFix(n.panel);
    if (n.task) return openTask(n.task);
    if (n.button) {
      const s = V.st;
      if (s.me.btn <= 0) return toast('비상 회의는 한 번만 열 수 있어요.');
      if (Date.now() < s.btnAt) return toast(`비상벨은 ${Math.ceil((s.btnAt - Date.now()) / 1000)}초 뒤에 누를 수 있어요.`);
      if (confirm('🚨 비상 회의를 열까요? (한 판에 한 번만 열 수 있어요)')) gsend(V.g, { action: 'button' });
    }
  }
  function doReport() { const n = nearby(); if (n.body) gsend(V.g, { action: 'report', body: n.body.uid }); }
  function doKill() {
    const n = nearby();
    if (n.kill == null) return;
    if (Date.now() < V.st.me.killAt) return;
    gsend(V.g, { action: 'kill', target: n.kill });
  }
  function doVent() {
    const s = V.st;
    if (s.me.vent >= 0) return gsend(V.g, { action: 'vent_exit' });
    const n = nearby();
    if (n.vent !== undefined) gsend(V.g, { action: 'vent', v: n.vent });
  }

  // ---------- 화면 위 표시(HUD) ----------
  function renderTasks() {
    const s = V.st;
    const imp = s.me.role === 'imp';
    const mates = imp ? s.players.filter((p) => p.imp && p.id !== S.me.id) : [];
    fill(V.el.tasks,
      h('div', { class: 'spy-bar' }, h('b', null, '전체 임무'), h('span', null, h('i', { style: `width:${Math.round(s.taskBar * 100)}%` }))),
      h('div', { class: 'spy-tl' },
        imp ? h('p', { class: 'imp' }, '🔪 임포스터', mates.length ? ` · 동료: ${mates.map((p) => user(p.id).nickname).join(', ')}` : '') : !s.me.alive && h('p', { class: 'ghost' }, '👻 유령이 되었어요 · 임무는 계속 할 수 있어요'),
        imp && h('p', { class: 'fake' }, '가짜 임무 (하는 척만 하세요)'),
        s.me.tasks.map((t) => {
          const st = MP.STATIONS[t.st];
          return h('div', { class: 'spy-t' + (t.done ? ' done' : '') }, `${MP.roomById(st.room).name}: ${st.name}`);
        })));
  }
  function renderAlert() {
    const s = V.st, a = V.el.alert;
    a.hidden = !(s.sab && s.phase === 'play');
    V.wrap.classList.toggle('alarm', !!(s.sab && s.sab.kind === 'boiler' && s.phase === 'play'));
    if (a.hidden) return;
    if (s.sab.kind === 'lights') fill(a, '💡 정전! 전기실 두꺼비집(⚡)을 고쳐야 다시 잘 보여요');
    else fill(a, '♨️ 보일러 과열! ', h('b', { class: 'spy-cd' }, ''), ' 안에 보일러실 밸브 두 개를 동시에 잠가요 ',
      h('span', { class: 'spy-ab' }, `왼쪽 ${s.sab.a ? '✅' : '⬜'} 오른쪽 ${s.sab.b ? '✅' : '⬜'}`));
  }
  function actBtn(key, label, sub, onclick, cls = '') {
    return h('button', { type: 'button', class: 'spy-act ' + cls, 'data-k': key, onclick: (e) => { e.stopPropagation(); onclick(); } },
      h('b', null, label), h('i', null, sub), h('em', { class: 'spy-num' }));
  }
  function renderButtons() {
    const s = V.st;
    const imp = s.me.role === 'imp';
    const show = s.phase === 'play';
    V.el.btns.hidden = !show; V.el.left.hidden = !show;
    if (!show) return;
    fill(V.el.btns,
      imp && s.me.alive && actBtn('kill', '🔪', '처치 (Q)', doKill, 'kill'),
      imp && s.me.alive && actBtn('vent', '🕳️', '환기구 (V)', doVent),
      imp && actBtn('sab', '💥', '사보타주', () => toggleMap(true), 'sab'),
      s.me.alive && actBtn('report', '📢', '신고 (R)', doReport, 'rep'),
      actBtn('use', '✋', '사용 (E)', doUse, 'use'));
    fill(V.el.left,
      h('button', { type: 'button', class: 'spy-small', onclick: () => toggleMap() }, '🗺️ 지도'),
      !s.me.alive && h('button', { type: 'button', class: 'spy-small', onclick: () => { V.el.gchat.hidden = !V.el.gchat.hidden; renderChats(); } }, '💬 유령 채팅'));
  }
  function hudTick() {
    const s = V.st;
    if (s.phase === 'play') {
      const n = nearby();
      const set = (k, on, num) => {
        const b = V.el.btns.querySelector(`[data-k="${k}"]`);
        if (!b) return;
        b.classList.toggle('on', !!on);
        b.querySelector('.spy-num').textContent = num || '';
      };
      const kc = Math.max(0, Math.ceil((s.me.killAt - Date.now()) / 1000));
      set('kill', n.kill != null && !kc, kc ? String(kc) : '');
      set('vent', n.vent !== undefined || s.me.vent >= 0);
      const sc = Math.max(0, Math.ceil((s.sabAt - Date.now()) / 1000));
      set('sab', !s.sab && !sc, s.sab ? '' : sc ? String(sc) : '');
      set('report', !!n.body);
      set('use', !!(n.task || n.button || n.panel));
      const u = V.el.btns.querySelector('[data-k="use"] i');
      if (u) u.textContent = n.panel ? '고치기 (E)' : n.task ? '임무 (E)' : n.button ? '비상벨 (E)' : '사용 (E)';
      const cd = V.el.alert.querySelector('.spy-cd');
      if (cd && s.sab) cd.textContent = Math.ceil(Math.max(0, s.sab.endAt - Date.now()) / 1000) + '초';
    }
    const tm = V.wrap.querySelector('.spy-timer');
    if (tm) tm.textContent = Math.ceil(Math.max(0, s.endAt - Date.now()) / 1000) + '초';
  }
  function renderVent() {
    const s = V.st, el2 = V.el.vent;
    el2.hidden = !(s && s.me.vent >= 0 && s.phase === 'play');
    if (el2.hidden) return;
    const v = MP.VENTS[s.me.vent];
    fill(el2, h('b', null, `🕳️ ${MP.roomName(v.x, v.y)} 환기구`),
      v.links.map((i) => h('button', { type: 'button', class: 'btn-sm', onclick: () => gsend(V.g, { action: 'vent_go', v: i }) }, '➜ ' + MP.roomName(MP.VENTS[i].x, MP.VENTS[i].y))),
      h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => gsend(V.g, { action: 'vent_exit' }) }, '나가기 (V)'));
  }

  // ---------- 지도 ----------
  function toggleMap(force) {
    const m = V.el.map;
    m.hidden = force === true ? false : !m.hidden;
    if (!m.hidden) drawMap();
  }
  function drawMap() {
    const s = V.st, imp = s.me.role === 'imp';
    const k = 6, cv = h('canvas', { class: 'spy-mini', width: MP.W * k, height: MP.H * k });
    const c = cv.getContext('2d');
    c.drawImage(mapCanvas(), 0, 0, MP.W * k, MP.H * k);
    c.fillStyle = 'rgba(10,11,22,.35)'; c.fillRect(0, 0, cv.width, cv.height);
    c.font = '800 11px Pretendard,"Noto Sans KR",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const rm of MP.ROOMS) { const [x0, y0, x1, y1] = rm.r; c.fillStyle = '#fff'; c.fillText(rm.name, ((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k); }
    if (s.me.role === 'crew') for (const t of s.me.tasks) if (!t.done) {
      const st = MP.STATIONS[t.st]; c.fillStyle = '#FDE047'; c.font = '900 16px sans-serif'; c.fillText('!', st.x * k, st.y * k);
    }
    if (s.sab) for (const key of s.sab.kind === 'lights' ? ['lights'] : ['boilA', 'boilB']) {
      const p = MP.PANELS[key]; c.fillStyle = '#EF4444'; c.beginPath(); c.arc(p.x * k, p.y * k, 7, 0, 7); c.fill();
    }
    const mc = COL[s.me.color];
    c.fillStyle = mc.c; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(V.me.x * k, V.me.y * k, 6, 0, 7); c.fill(); c.stroke();
    const sc = Math.max(0, Math.ceil((s.sabAt - Date.now()) / 1000));
    fill(V.el.map, h('div', { class: 'spy-mapb' },
      h('div', { class: 'spy-maph' }, h('b', null, imp ? '🗺️ 지도 · 사보타주' : '🗺️ 지도'), h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => toggleMap() }, '닫기 (M)')),
      cv,
      imp && h('div', { class: 'g-row' },
        h('button', { type: 'button', class: 'btn-sm danger', disabled: !!s.sab || sc > 0, onclick: () => { gsend(V.g, { action: 'sab', kind: 'lights' }); toggleMap(); } }, `💡 정전 일으키기${sc ? ` (${sc}초)` : ''}`),
        h('button', { type: 'button', class: 'btn-sm danger', disabled: !!s.sab || sc > 0, onclick: () => { gsend(V.g, { action: 'sab', kind: 'boiler' }); toggleMap(); } }, `♨️ 보일러 과열${sc ? ` (${sc}초)` : ''}`)),
      !imp && h('p', { class: 'seg-hint' }, '노란 ! 표시가 내 임무, 빨간 점이 고쳐야 할 곳이에요.')));
  }

  // ---------- 임무 미니게임 ----------
  function closeTask() {
    holdOff();
    if (V && V.task) { clearInterval(V.task.timer); V.task = null; V.el.modal.hidden = true; fill(V.el.modal); }
  }
  function taskShell(title, sub, content) {
    fill(V.el.modal, h('div', { class: 'spy-tk' },
      h('div', { class: 'spy-tkh' }, h('b', null, title), h('button', { type: 'button', class: 'icon-b', 'aria-label': '닫기', onclick: closeTask }, '✕')),
      sub && h('p', { class: 'spy-tks' }, sub), content));
    V.el.modal.hidden = false;
  }
  function finishTask() {
    const t = V.task;
    if (!t || t.finished) return;
    t.finished = true;
    if (t.st != null) gsend(V.g, { action: 'task_done', st: t.st });
    const box = V.el.modal.querySelector('.spy-tk');
    if (box) box.append(h('div', { class: 'spy-ok' }, '✅ 완료!'));
    setTimeout(() => { if (V && V.task === t) closeTask(); }, 650);
  }
  function openTask(t) {
    const S0 = MP.STATIONS[t.st];
    V.task = { st: t.st, at: S0 };
    gsend(V.g, { action: 'task_begin', st: t.st });
    const kinds = { wires: tWires, hold: tHold, sequence: tSeq, slider: tSlider, click: tClick, swipe: tSwipe };
    kinds[S0.kind](S0);
  }
  function tWires(S0) {
    const C = ['#E5484D', '#3B82F6', '#F5C518', '#EC4899'];
    const L = shuffleA([0, 1, 2, 3]), Rr = shuffleA([0, 1, 2, 3]);
    let pick = null; const done = new Set();
    const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.setAttribute('viewBox', '0 0 300 220'); svgEl.setAttribute('class', 'spy-wsvg');
    const box = h('div', { class: 'spy-wires' });
    const draw = () => {
      svgEl.replaceChildren();
      for (const c of done) {
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        ln.setAttribute('x1', 40); ln.setAttribute('y1', 30 + L.indexOf(c) * 52); ln.setAttribute('x2', 260); ln.setAttribute('y2', 30 + Rr.indexOf(c) * 52);
        ln.setAttribute('stroke', C[c]); ln.setAttribute('stroke-width', 12); ln.setAttribute('stroke-linecap', 'round');
        svgEl.append(ln);
      }
      fill(box, svgEl,
        h('div', { class: 'spy-wl' }, L.map((c) => { const b = h('button', { type: 'button', class: 'spy-wd' + (pick === c ? ' sel' : '') + (done.has(c) ? ' ok' : ''), 'aria-label': '왼쪽 전선', onclick: () => { if (!done.has(c)) { pick = c; draw(); } } }); b.style.cssText = 'background:' + C[c]; return b; })),
        h('div', { class: 'spy-wr' }, Rr.map((c) => { const b = h('button', { type: 'button', class: 'spy-wd' + (done.has(c) ? ' ok' : ''), 'aria-label': '오른쪽 전선', onclick: () => {
          if (pick == null) return;
          if (pick === c) { done.add(c); pick = null; draw(); if (done.size === 4) finishTask(); } else { pick = null; box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); draw(); }
        } }); b.style.cssText = 'background:' + C[c]; return b; })));
    };
    taskShell(S0.icon + ' ' + S0.name, '왼쪽 전선을 누르고, 같은 색 오른쪽 전선을 눌러 이어요.', box);
    draw();
  }
  function tHold(S0) {
    const bar = h('i'); let started = false;
    const go = h('button', { type: 'button', class: 'btn-install', onclick: () => {
      if (started) return; started = true; go.disabled = true; go.textContent = '진행 중… 자리를 떠나지 마세요';
      const t0 = Date.now();
      V.task.timer = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / (S0.sec * 1000));
        bar.style.width = (p * 100) + '%';
        if (p >= 1) { clearInterval(V.task.timer); finishTask(); }
      }, 50);
    } }, '시작하기');
    taskShell(S0.icon + ' ' + S0.name, `${S0.sec}초 동안 기다려요.`, h('div', { class: 'spy-hold' }, h('div', { class: 'spy-prog' }, bar), go));
  }
  function tSeq(S0) {
    const order = shuffleA([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    let next = 1;
    const grid = h('div', { class: 'spy-seq' });
    const draw = () => fill(grid, order.map((n) => h('button', { type: 'button', class: n < next ? 'ok' : '', onclick: () => {
      if (n === next) { next++; draw(); if (next > 10) finishTask(); } else if (n >= next) { next = 1; grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake'); draw(); }
    } }, String(n))));
    draw();
    taskShell(S0.icon + ' ' + S0.name, '1부터 10까지 순서대로 눌러요. 틀리면 처음부터!', grid);
  }
  function tSlider(S0) {
    const target = 15 + Math.floor(Math.random() * 70);
    const inp = h('input', { type: 'range', min: 0, max: 100, value: target > 50 ? 5 : 95, 'aria-label': '맞추기' });
    const mark = h('span', { class: 'spy-mark' }); mark.style.cssText = `left:${target}%`;
    const msg = h('p', { class: 'spy-tks' }, '초록 표시에 맞춰서 손을 떼요.');
    const check = () => {
      const d = Math.abs(+inp.value - target);
      if (d <= 3) finishTask(); else msg.textContent = +inp.value < target ? '조금 더 오른쪽!' : '조금 더 왼쪽!';
    };
    inp.addEventListener('change', check);
    taskShell(S0.icon + ' ' + S0.name, null, h('div', { class: 'spy-slider' }, h('div', { class: 'spy-track' }, mark, inp), msg));
  }
  function tClick(S0) {
    const area = h('div', { class: 'spy-click' }, h('div', { class: 'spy-basket' }, S0.icon === '📚' ? '📖 책꽂이' : '🧺 바구니'));
    let left = 6;
    for (let i = 0; i < 6; i++) {
      const b = h('button', { type: 'button', class: 'spy-item', 'aria-label': '정리하기', onclick: () => { b.classList.add('gone'); b.disabled = true; if (--left === 0) finishTask(); } }, S0.icon);
      b.style.cssText = `left:${8 + Math.random() * 76}%;top:${6 + Math.random() * 52}%;--r:${Math.round(Math.random() * 60 - 30)}deg`;
      area.append(b);
    }
    taskShell(S0.icon + ' ' + S0.name, '흩어진 걸 모두 눌러서 정리해요.', area);
  }
  function tSwipe(S0) {
    const card = h('div', { class: 'spy-card' }, '🪪 학생증');
    const track = h('div', { class: 'spy-swipe' }, h('span', { class: 'spy-reader' }, '찍는 곳'), card);
    const msg = h('p', { class: 'spy-tks' }, '학생증을 끝까지 끌어요. 너무 빠르거나 느리면 안 돼요!');
    let t0 = 0, drag = false;
    card.addEventListener('pointerdown', (e) => { drag = true; t0 = performance.now(); card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = track.getBoundingClientRect();
      const x = Math.max(0, Math.min(r.width - card.offsetWidth, e.clientX - r.left - card.offsetWidth / 2));
      card.style.transform = `translateX(${x}px)`;
      if (x >= r.width - card.offsetWidth - 2) {
        drag = false;
        const dt = performance.now() - t0;
        if (dt < 450) msg.textContent = '너무 빨라요! 다시 천천히.'; else if (dt > 1500) msg.textContent = '너무 느려요! 다시 조금 빠르게.'; else return finishTask();
        card.style.transform = '';
      }
    });
    card.addEventListener('pointerup', () => { if (drag) { drag = false; card.style.transform = ''; msg.textContent = '끝까지 끌어야 해요.'; } });
    taskShell(S0.icon + ' ' + S0.name, null, h('div', null, track, msg));
  }
  // 사보타주 고치기
  function holdOff() {
    if (V && V.holding) { gsend(V.g, { action: 'fix_hold', panel: V.holding, on: false }); V.holding = null; }
  }
  function openFix(key) {
    const s = V.st;
    V.task = { fix: true, at: MP.PANELS[key] };
    if (key === 'lights') {
      const sw = [0, 1, 2, 3, 4].map(() => Math.random() < 0.5);
      if (sw.every(Boolean)) sw[2] = false;
      const box = h('div', { class: 'spy-sw' });
      const draw = () => fill(box, sw.map((on, i) => h('button', { type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => {
        sw[i] = !sw[i]; draw();
        if (sw.every(Boolean)) { gsend(V.g, { action: 'fix', panel: 'lights' }); finishTask(); }
      } }, h('span'))));
      draw();
      taskShell('⚡ 두꺼비집 고치기', '스위치를 모두 위(초록)로 올려요.', box);
    } else {
      const btn = h('button', { type: 'button', class: 'spy-palm' }, '✋', h('b', null, '꾹 누르고 있기'));
      const on = (e) => { e.preventDefault(); if (V.holding) return; V.holding = key; btn.classList.add('on'); gsend(V.g, { action: 'fix_hold', panel: key, on: true }); };
      const off = () => { btn.classList.remove('on'); holdOff(); };
      btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointerleave', off); btn.addEventListener('pointercancel', off);
      taskShell(`♨️ ${MP.PANELS[key].name}`, '다른 친구가 반대쪽 밸브를 누르는 동안 같이 누르고 있어야 해요.',
        h('div', { class: 'spy-hold' }, btn, h('p', { class: 'spy-tks' }, `왼쪽 ${s.sab.a ? '✅' : '⬜'} · 오른쪽 ${s.sab.b ? '✅' : '⬜'}`)));
    }
  }
  function shuffleA(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- 화면 덮개: 시작 / 회의 / 추방 / 끝 ----------
  function renderOverlay() {
    const s = V.st, ov = V.el.over;
    const show = s.phase !== 'play';
    ov.hidden = !show;
    ov.className = 'spy-over' + (show ? ' ph-' + s.phase : '');
    ov.style.backgroundImage = '';
    if (!show) { V.ovKey = ''; return; }
    if (s.phase === 'intro') return introView(ov, s);
    if (s.phase === 'meeting') return meetingView(ov, s);
    if (s.phase === 'eject') return ejectView(ov, s);
    if (s.phase === 'end') return endView(ov, s);
  }
  function introView(ov, s) {
    const imp = s.me.role === 'imp';
    const who = imp ? s.players.filter((p) => p.imp) : s.players;
    bgArt(ov, imp ? 'intro-imp.png' : 'intro-crew.png');
    fill(ov, h('div', { class: 'spy-intro ' + (imp ? 'imp' : 'crew') },
      h('p', { class: 'spy-kick' }, '당신은'),
      h('h2', null, imp ? '임포스터' : '크루원'),
      h('p', null, imp ? '들키지 말고 크루원을 몰래 처치하세요. 환기구로 숨고, 사보타주로 방해할 수 있어요.'
        : `우리 중에 임포스터가 ${s.players.length >= 7 ? 2 : 1}명 숨어 있어요. 임무를 끝내거나 회의에서 임포스터를 찾아내세요!`),
      h('div', { class: 'spy-line' }, who.map((p) => h('div', { class: 'spy-pl' }, mascotEl(p.color, 72), h('b', null, p.id === S.me.id ? '나' : user(p.id).nickname))))));
  }
  function meetingView(ov, s) {
    const m = s.meeting;
    bgArt(ov, 'meeting.png');
    const meAlive = s.me.alive;
    const voting = s.sub === 'vote';
    const result = s.sub === 'result';
    const tally = m.tally || {};
    const votersFor = (t) => Object.entries(tally).filter(([, v]) => String(v) === String(t)).map(([k]) => Number(k));
    const sel = V.sel;
    const key = 'meet:' + s.sub + ':' + (m.myVote ?? '') + ':' + m.voted.join(',') + ':' + s.players.map((p) => p.alive).join('') + ':' + sel;
    const card = (p) => {
      const dead = !p.alive || p.left;
      const can = voting && meAlive && m.myVote == null && !dead;
      const isSel = sel === p.id && can;
      return h('div', { class: 'spy-vc' + (dead ? ' dead' : '') + (isSel ? ' sel' : '') + (m.myVote === p.id ? ' mine' : ''), onclick: () => { if (can) { V.sel = isSel ? null : p.id; renderOverlay(); } } },
        mascotEl(p.color, 44, { dead: false }),
        h('div', { class: 'spy-vn' }, h('b', { class: p.imp ? 'imp' : '' }, p.id === S.me.id ? '나' : user(p.id).nickname),
          h('i', null, p.left ? '나갔어요' : dead ? '💀 죽었어요' : m.voted.includes(p.id) && !result ? '✔ 투표함' : (COL[p.color] || {}).name || '')),
        m.caller === p.id && h('span', { class: 'spy-meg', title: '회의를 연 사람' }, '📣'),
        result && h('div', { class: 'spy-dots' }, votersFor(p.id).map((v) => { const d = h('span'); d.style.cssText = 'background:' + (COL[pInfo(v)?.color] || {}).c; return d; })),
        isSel && h('div', { class: 'spy-yn' },
          h('button', { type: 'button', class: 'yes', onclick: (e) => { e.stopPropagation(); V.sel = null; gsend(V.g, { action: 'vote', target: p.id }); } }, '✔ 투표'),
          h('button', { type: 'button', class: 'no', onclick: (e) => { e.stopPropagation(); V.sel = null; renderOverlay(); } }, '✕')));
    };
    const head = m.body
      ? `📢 ${m.caller === S.me.id ? '내가' : user(m.caller).nickname + ' 님이'} 쓰러진 ${(COL[m.bodyColor] || {}).name || ''} 친구(${user(m.body).nickname})를 발견했어요!`
      : `🚨 ${m.caller === S.me.id ? '내가' : user(m.caller).nickname + ' 님이'} 비상 회의를 열었어요!`;
    if (V.ovKey !== key || !ov.querySelector('.spy-meet')) {
      V.ovKey = key;
      const chatBox = ov.querySelector('.spy-mchat');
      fill(ov, h('div', { class: 'spy-meet' },
        h('div', { class: 'spy-mh' }, h('b', null, head),
          h('span', { class: 'spy-ph' }, voting ? '투표 마감 ' : result ? '결과 ' : '토론 시간 ', h('em', { class: 'spy-timer' }, ''))),
        h('p', { class: 'spy-mhint' }, result ? '투표 결과예요.' : voting ? (meAlive ? (m.myVote != null ? '투표했어요. 다른 친구들을 기다리는 중…' : '임포스터 같은 친구를 누르고 ✔ 투표! 모르겠으면 건너뛰기') : '유령은 투표할 수 없어요.') : '누가 수상한지 이야기해 보세요. 곧 투표가 시작돼요.'),
        h('div', { class: 'spy-vgrid' }, s.players.map(card)),
        h('div', { class: 'spy-skip' },
          voting && meAlive && m.myVote == null && h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => gsend(V.g, { action: 'vote', target: 'skip' }) }, '⏭️ 건너뛰기'),
          m.myVote === 'skip' && h('span', null, '건너뛰기에 투표했어요'),
          result && h('div', { class: 'spy-skipr' }, '건너뛰기: ', h('div', { class: 'spy-dots' }, votersFor('skip').map((v) => { const d = h('span'); d.style.cssText = 'background:' + (COL[pInfo(v)?.color] || {}).c; return d; })))),
        chatBox || chatPanel('spy-mchat')));
    }
    renderChats();
  }
  function ejectView(ov, s) {
    const e = s.eject || {};
    bgArt(ov, 'eject.png');
    let text;
    if (e.uid) text = `${e.uid === S.me.id ? '나' : user(e.uid).nickname}(${colorName(e.uid)})${e.uid === S.me.id ? '는' : ' 님은'} 임포스터${e.wasImp ? '였어요.' : '가 아니었어요.'}`;
    else text = e.tie ? '동점이라 아무도 쫓겨나지 않았어요.' : '투표를 건너뛰었어요. 아무도 쫓겨나지 않았어요.';
    const key = 'eject:' + (e.uid || 0);
    if (V.ovKey === key) return;
    V.ovKey = key;
    const pi = e.uid && pInfo(e.uid);
    fill(ov, h('div', { class: 'spy-ej' },
      h('div', { class: 'spy-stars' }),
      pi && h('div', { class: 'spy-fly' }, mascotEl(pi.color, 90)),
      h('h2', { class: 'spy-type' }, text),
      e.uid && h('p', null, `임포스터가 ${e.impsLeft}명 남았어요.`)));
  }
  function endView(ov, s) {
    const win = (s.winner === 'imp') === (s.me.role === 'imp');
    bgArt(ov, s.winner === 'imp' ? 'win-imp.png' : 'win-crew.png');
    const key = 'end';
    if (V.ovKey === key) return;
    V.ovKey = key;
    const side = s.players.filter((p) => (s.winner === 'imp') === p.imp);
    fill(ov, h('div', { class: 'spy-end ' + (s.winner === 'imp' ? 'imp' : 'crew') },
      h('h2', null, win ? '승리!' : '패배…'),
      h('p', { class: 'spy-kick' }, `${s.winner === 'imp' ? '임포스터' : '크루원'} 승리 · ${s.why}`),
      h('div', { class: 'spy-line' }, side.map((p) => h('div', { class: 'spy-pl' }, mascotEl(p.color, 72, { ghost: !p.alive }), h('b', null, p.id === S.me.id ? '나' : user(p.id).nickname)))),
      h('p', null, '임포스터: ' + s.players.filter((p) => p.imp).map((p) => user(p.id).nickname + `(${(COL[p.color] || {}).name})`).join(', ')),
      h('div', { class: 'g-row' },
        h('button', { class: 'btn-sm', onclick: () => { const g = V.g; closeStage(true); wsSend({ type: 'game', convId: g.convId, action: 'create', kind: 'spy' }); } }, '한 판 더 열기'),
        h('button', { class: 'btn-sm ghost', onclick: () => closeStage(true) }, '채팅으로'))));
  }

  // ---------- 채팅 (회의 / 유령) ----------
  function chatPanel(cls) {
    const list = h('div', { class: 'spy-cl' });
    const inp = h('input', { class: 'inp', maxlength: 120, placeholder: '메시지 입력', 'aria-label': '게임 채팅' });
    const send = () => { const t = inp.value.trim(); if (!t) return; gsend(V.g, { action: 'chat', text: t }); inp.value = ''; };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } e.stopPropagation(); });
    return h('div', { class: 'spy-chat ' + cls }, list, h('div', { class: 'spy-ci' }, inp, h('button', { type: 'button', class: 'btn-sm', onclick: send }, '보내기')));
  }
  function renderChats() {
    if (!V) return;
    if (!V.el.gchat.hidden && !V.el.gchat.firstChild) V.el.gchat.append(h('b', { class: 'spy-gh' }, '👻 유령끼리만 보여요'), chatPanel('spy-g'));
    for (const list of V.wrap.querySelectorAll('.spy-cl')) {
      const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 30;
      fill(list, V.chat.map((c) => {
        const pi = pInfo(c.uid);
        const dot = h('span', { class: 'spy-cd0' }); dot.style.cssText = 'background:' + (COL[pi?.color] || {}).c;
        return h('div', { class: 'spy-cm' + (c.dead ? ' dead' : '') }, dot, h('b', null, (c.dead ? '👻 ' : '') + (c.uid === S.me.id ? '나' : user(c.uid).nickname)), h('span', null, c.text));
      }), !V.chat.length && h('p', { class: 'spy-tks' }, '아직 아무도 말하지 않았어요.'));
      if (atEnd) list.scrollTop = list.scrollHeight;
    }
  }

  return { debug: () => V, view, stop, on, alive: () => !!(V && V.st && V.st.phase !== 'end' && V.g.status === 'playing'), drawMascot, mascotEl };
})();
