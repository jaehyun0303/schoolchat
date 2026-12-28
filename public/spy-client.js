'use strict';
/* 🕵️ 밤의 학교 — 화면. games.js(G, gsend, nick, closeStage …)와 app.js(h, fill, S, user, toast …)를 같이 써요.
   맵·거리 규칙은 spymap.js(SpyMap)를 서버와 똑같이 써요. */
const Spy = (() => {
  const MP = window.SpyMap;
  const COL = Object.fromEntries(MP.COLORS.map((c) => [c.id, c]));
  const SPEED = 4.7, GHOST_SPEED = 6; // spy.js와 같아야 해요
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
  let MAPCV = null, TS0 = 64; // TS0: 미리 그려 두는 칸 크기(px)
  const FLOOR = { lib: 'wood', gym: 'wood', music: 'wood', cafe: 'tile', sci: 'tile', nurse: 'tile', bcast: 'carpet', office: 'carpet', elec: 'plate', boil: 'plate' };
  const rnd = (x, y, k = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  function mapCanvas() {
    if (MAPCV) return MAPCV;
    if ((navigator.deviceMemory || 8) < 4) TS0 = 44;
    const cv = document.createElement('canvas'), T = TS0;
    cv.width = MP.W * T; cv.height = MP.H * T;
    const c = cv.getContext('2d'), at = (x, y) => (x < 0 || y < 0 || x >= MP.W || y >= MP.H ? 0 : MP.grid[y * MP.W + x]);
    const box = (x, y, w, hh, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x * T, y * T, w * T, hh * T, r * T); c.fill(); };
    const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x * T, y * T, r * T, 0, 7); c.fill(); };
    const glow = (x, y, r, col, a) => { const g = c.createRadialGradient(x * T, y * T, 0, x * T, y * T, r * T); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect((x - r) * T, (y - r) * T, r * 2 * T, r * 2 * T); };
    c.fillStyle = '#0E1020'; c.fillRect(0, 0, cv.width, cv.height);
    // 바닥
    for (let y = 0; y < MP.H; y++) for (let x = 0; x < MP.W; x++) {
      if (!at(x, y)) continue;
      const rm = MP.roomAt(x + 0.5, y + 0.5), kind = rm ? FLOOR[rm.id] : 'hall', X = x * T, Y = y * T;
      if (kind === 'wood') {
        for (let i = 0; i < 4; i++) { c.fillStyle = (x * 3 + i + (y >> 1)) % 2 ? rm.floor : rm.floor2; c.fillRect(X, Y + i * T / 4, T, T / 4); c.fillStyle = `rgba(255,255,255,${rnd(x, y, i) * 0.05})`; c.fillRect(X, Y + i * T / 4, T, T / 4); c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(X, Y + (i + 1) * T / 4 - 1, T, 1); if ((x + i * 2) % 4 === 0) c.fillRect(X, Y + i * T / 4, 1.5, T / 4); }
      } else if (kind === 'carpet') {
        c.fillStyle = rm.floor2; c.fillRect(X, Y, T, T); c.fillStyle = 'rgba(255,255,255,.05)'; c.beginPath(); c.moveTo(X + T / 2, Y + 3); c.lineTo(X + T - 3, Y + T / 2); c.lineTo(X + T / 2, Y + T - 3); c.lineTo(X + 3, Y + T / 2); c.closePath(); c.fill();
      } else if (kind === 'plate') {
        c.fillStyle = (x + y) % 2 ? rm.floor : rm.floor2; c.fillRect(X, Y, T, T); c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2; c.strokeRect(X + 1, Y + 1, T - 2, T - 2); for (const [a, b] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) dot(x + a, y + b, 0.035, 'rgba(255,255,255,.18)');
      } else {
        const a = rm ? ((x + y) % 2 ? rm.floor : rm.floor2) : ((x + y) % 2 ? '#737A93' : '#697089');
        c.fillStyle = a; c.fillRect(X, Y, T, T); c.fillStyle = `rgba(255,255,255,${0.02 + rnd(x, y) * 0.05})`; c.fillRect(X, Y, T, T); c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(X, Y, T, 2); c.fillRect(X, Y, 2, T); c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(X, Y + T - 2, T, 2); c.fillRect(X + T - 2, Y, 2, T);
      }
    }
    // 바닥 무늬: 복도 안내선, 체육관 코트, 깔개
    c.fillStyle = 'rgba(253,224,71,.28)'; for (let x = 4.3; x < 60.6; x += 1) c.fillRect(x * T, 28.46 * T, T * 0.55, T * 0.08);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = T * 0.07; c.strokeRect(3 * T, 32 * T, 15 * T, 5 * T); c.beginPath(); c.moveTo(10.5 * T, 32 * T); c.lineTo(10.5 * T, 37 * T); c.stroke(); c.beginPath(); c.arc(10.5 * T, 34.5 * T, 1.1 * T, 0, 7); c.stroke(); for (const [x, a] of [[3, -1.57], [18, 1.57]]) { c.beginPath(); c.arc(x * T, 34.5 * T, 1.7 * T, a, a + 3.14); c.stroke(); }
    const rug = (x, y, w, hh, a, b) => { box(x, y, w, hh, 0.3, a); c.strokeStyle = b; c.lineWidth = T * 0.07; c.beginPath(); c.roundRect((x + 0.18) * T, (y + 0.18) * T, (w - 0.36) * T, (hh - 0.36) * T, T * 0.2); c.stroke(); };
    rug(28.4, 34, 4, 2.6, 'rgba(120,50,110,.75)', 'rgba(245,197,120,.8)'); rug(4, 19.2, 5, 2.4, 'rgba(50,40,110,.7)', 'rgba(167,139,250,.8)'); rug(45, 35, 10, 2, 'rgba(38,54,92,.8)', 'rgba(147,197,253,.6)');
    // 벽
    const FACE = { lib: ['#7A5A41', '#6A4C36'], cafe: ['#8FA3B8', '#7F93A9'], sci: ['#5F9C97', '#528B87'], nurse: ['#A9CBDD', '#97BBCF'], bcast: ['#6F5FA0', '#61528F'], elec: ['#747A58', '#666C4C'], boil: ['#94604D', '#835241'], gym: ['#C08A52', '#AC7945'], music: ['#8F6B95', '#7E5C84'], office: ['#6C82A8', '#5E7399'] };
    for (let y = 0; y < MP.H; y++) for (let x = 0; x < MP.W; x++) {
      if (at(x, y)) continue;
      const X = x * T, Y = y * T, face = at(x, y + 1), near = face || at(x, y - 1) || at(x - 1, y) || at(x + 1, y) || at(x - 1, y + 1) || at(x + 1, y + 1) || at(x - 1, y - 1) || at(x + 1, y - 1);
      if (!near) continue;
      c.fillStyle = '#262A45'; c.fillRect(X, Y, T, T);
      if (face) {
        const rm = MP.roomAt(x + 0.5, y + 1.5), [a, b] = rm ? FACE[rm.id] : ['#5B6284', '#4F5676'];
        const g = c.createLinearGradient(0, Y + T * 0.2, 0, Y + T); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(X, Y + T * 0.2, T, T * 0.8);
        c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(X, Y + T * 0.2, T, T * 0.05); c.fillStyle = 'rgba(20,20,40,.45)'; c.fillRect(X, Y + T * 0.88, T, T * 0.12);
        if (!rm && !at(x, y - 1) && x % 2 === 0) { // 복도 사물함
          for (let i = 0; i < 2; i++) { box(x + 0.06 + i * 0.47, y + 0.3, 0.42, 0.6, 0.04, i ? '#4B8FB0' : '#467FA0'); c.fillStyle = 'rgba(0,0,0,.35)'; for (let q = 0; q < 3; q++) c.fillRect((x + 0.15 + i * 0.47) * T, (y + 0.38 + q * 0.06) * T, 0.22 * T, 0.02 * T); dot(x + 0.4 + i * 0.47, y + 0.64, 0.025, '#E2E8F0'); }
        }
      }
    }
    // 벽에 붙은 것들: 창문·칠판·시계·포스터
    const win = (x, y, w = 1.6) => { box(x, y + 0.24, w, 0.58, 0.05, '#E7ECF7'); const g = c.createLinearGradient(0, (y + 0.28) * T, 0, (y + 0.8) * T); g.addColorStop(0, '#24407E'); g.addColorStop(1, '#5C86C9'); c.fillStyle = g; c.fillRect((x + 0.07) * T, (y + 0.3) * T, (w - 0.14) * T, 0.46 * T); dot(x + w * 0.72, y + 0.43, 0.08, '#FFF6D0'); c.fillStyle = '#E7ECF7'; c.fillRect((x + w / 2 - 0.03) * T, (y + 0.28) * T, 0.06 * T, 0.5 * T);
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(120,160,255,.13)'; c.beginPath(); c.moveTo(x * T, (y + 1) * T); c.lineTo((x + w) * T, (y + 1) * T); c.lineTo((x + w + 0.9) * T, (y + 3.4) * T); c.lineTo((x + 0.9) * T, (y + 3.4) * T); c.closePath(); c.fill(); c.restore(); };
    const board = (x, y, w, txt, col = '#2F5D4B') => { box(x, y + 0.24, w, 0.6, 0.04, '#C79A62'); box(x + 0.06, y + 0.3, w - 0.12, 0.46, 0.02, col); c.fillStyle = 'rgba(255,255,255,.75)'; c.font = `700 ${T * 0.26}px "Nanum Pen Script",Pretendard,"Noto Sans KR",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, (x + w / 2) * T, (y + 0.54) * T); };
    const clock = (x, y) => { dot(x, y + 0.52, 0.24, '#1B1D2A'); dot(x, y + 0.52, 0.2, '#fff'); c.strokeStyle = '#1B1D2A'; c.lineWidth = T * 0.035; c.beginPath(); c.moveTo(x * T, (y + 0.38) * T); c.lineTo(x * T, (y + 0.52) * T); c.lineTo((x + 0.09) * T, (y + 0.56) * T); c.stroke(); };
    const poster = (x, y, col, ic) => { box(x, y + 0.26, 0.5, 0.58, 0.03, col); c.font = `${T * 0.3}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ic, (x + 0.25) * T, (y + 0.56) * T); };
    win(3, 1); win(6.4, 1); win(9.8, 1); win(25.4, 1); win(28.2, 1); board(31, 1, 3, '오늘의 급식: 카레'); win(35.4, 1); clock(38.6, 1); win(49, 1); board(51.6, 1, 4, 'H₂O + 별가루 = ?', '#28493F'); win(56.4, 1);
    board(2.6, 15, 2.2, 'ON AIR', '#7F1D1D'); poster(9.6, 15, '#FDE68A', '🎵'); win(50, 15); poster(56.8, 15, '#FECACA', '❤️'); win(57.8, 15); poster(18, 17, '#FDE047', '⚠️'); poster(21, 17, '#E2E8F0', '⚡'); poster(37.4, 17, '#FDBA74', '🔥'); clock(44.6, 17);
    win(3, 30); win(5.4, 30); board(13, 30, 3, '체육대회 D-7', '#1E3A5F'); win(23, 30); poster(25.4, 30, '#DDD6FE', '🎻'); win(31.4, 30); win(41.4, 30); board(44, 30, 4, '시험 문제 보관 중', '#3F3F46'); clock(53.4, 30); win(55, 30); win(57.6, 30);
    // 벽 테두리와 그늘
    for (let y = 0; y < MP.H; y++) for (let x = 0; x < MP.W; x++) {
      if (!at(x, y)) continue; const X = x * T, Y = y * T;
      const sh = (gx, gy, w, hh, x0, y0, x1, y1) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(8,10,28,.5)'); g.addColorStop(1, 'rgba(8,10,28,0)'); c.fillStyle = g; c.fillRect(gx, gy, w, hh); };
      if (!at(x, y - 1)) sh(X, Y, T, T * 0.6, 0, Y, 0, Y + T * 0.6); if (!at(x - 1, y)) sh(X, Y, T * 0.35, T, X, 0, X + T * 0.35, 0); if (!at(x + 1, y)) sh(X + T * 0.65, Y, T * 0.35, T, X + T, 0, X + T * 0.65, 0);
      c.fillStyle = '#8E97C4'; if (!at(x - 1, y)) c.fillRect(X - T * 0.07, Y, T * 0.07, T); if (!at(x + 1, y)) c.fillRect(X + T, Y, T * 0.07, T); if (!at(x, y + 1)) c.fillRect(X, Y + T, T, T * 0.07);
      if (!at(x, y - 1)) { c.fillRect(X, Y - T * 0.84, T, T * 0.05); }
    }
    // 가구: 그림자 + 옆면이 있는 윗면
    for (const f of MP.FURN) {
      const [x0, y0, x1, y1] = f.r, w = x1 - x0, hh = y1 - y0; box(x0 + 0.08, y0 + 0.16, w, hh, 0.14, 'rgba(5,7,20,.42)');
      if (f.k === 'shelf') { box(x0, y0, w, hh, 0.06, '#4E2F1C'); box(x0 + 0.05, y0 + 0.05, w - 0.1, hh - 0.1, 0.04, '#7A4E2E'); const bk = ['#E5484D', '#3B82F6', '#F5C518', '#22A559', '#8B5CF6', '#F97316', '#F1F2F6']; for (let i = 0; i < hh * 5 - 1; i++) for (const s of [0, 1]) { box(x0 + 0.12 + s * 0.4, y0 + 0.12 + i * 0.2, 0.34 - rnd(x0, i, s) * 0.1, 0.16, 0.02, bk[Math.floor(rnd(x0 + s, i, 3) * 7)]); } }
      else if (f.k === 'table') { box(x0, y0 + 0.14, w, hh, 0.16, '#8A6238'); box(x0, y0, w, hh, 0.16, '#D9B07C'); box(x0 + 0.08, y0 + 0.06, w - 0.16, 0.08, 0.04, 'rgba(255,255,255,.35)'); for (let i = 0; i < w; i++) for (const s of [0.18, 1.12]) { box(x0 + i + 0.16, y0 + s, 0.68, 0.62, 0.08, '#C5CEDD'); box(x0 + i + 0.22, y0 + s + 0.06, 0.24, 0.24, 0.04, '#fff'); box(x0 + i + 0.52, y0 + s + 0.06, 0.24, 0.24, 0.04, ['#F59E0B', '#EF4444', '#22C55E'][(i + (s > 1 ? 1 : 0)) % 3]); box(x0 + i + 0.22, y0 + s + 0.36, 0.54, 0.18, 0.04, '#FDE68A'); } }
      else if (f.k === 'bench') { box(x0, y0 + 0.12, w, hh, 0.1, '#1B262E'); box(x0, y0, w, hh, 0.1, '#3C5058'); const L = ['94,234,212', '244,114,182', '250,204,21', '96,165,250']; for (let i = 0; i < w; i++) { const q = L[i % 4], x = x0 + i + 0.5, y = y0 + 0.5; glow(x, y, 0.6, q, 0.5); c.fillStyle = `rgb(${q})`; c.beginPath(); c.moveTo((x - 0.07) * T, (y - 0.3) * T); c.lineTo((x + 0.07) * T, (y - 0.3) * T); c.lineTo((x + 0.07) * T, (y - 0.08) * T); c.lineTo((x + 0.24) * T, (y + 0.26) * T); c.lineTo((x - 0.24) * T, (y + 0.26) * T); c.lineTo((x - 0.07) * T, (y - 0.08) * T); c.closePath(); c.fill(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = T * 0.035; c.stroke(); } }
      else if (f.k === 'bed') { box(x0, y0, w, hh, 0.14, '#9FB4C7'); box(x0 + 0.08, y0 + 0.08, w - 0.16, hh - 0.16, 0.12, '#F4F8FC'); box(x0 + 0.3, y0 + 0.2, w - 0.6, 0.6, 0.16, '#fff'); c.strokeStyle = '#C9D8E6'; c.lineWidth = 2; c.stroke(); box(x0 + 0.08, y0 + 1.1, w - 0.16, hh - 1.2, 0.12, '#6FA8DC'); box(x0 + 0.08, y0 + 1.1, w - 0.16, 0.24, 0.08, '#A9CDEE'); }
      else if (f.k === 'desk') { box(x0, y0 + 0.12, w, hh, 0.08, '#5E4024'); box(x0, y0, w, hh, 0.08, '#A97C4F'); for (let i = 0; i < w; i += 2) { glow(x0 + i + 0.6, y0 + 0.4, 1.1, '94,234,212', 0.35); box(x0 + i + 0.2, y0 + 0.1, 0.85, 0.56, 0.05, '#1F2433'); box(x0 + i + 0.26, y0 + 0.16, 0.73, 0.44, 0.03, '#5EEAD4'); box(x0 + i + 0.32, y0 + 0.24, 0.4, 0.05, 0.01, '#0F766E'); box(x0 + i + 0.32, y0 + 0.36, 0.55, 0.05, 0.01, '#0F766E'); if (i + 1 < w) box(x0 + i + 1.25, y0 + 0.3, 0.45, 0.36, 0.03, '#F8FAFC'); } }
      else if (f.k === 'boiler') { glow(x0 + w / 2, y0 + hh * 0.7, 3.4, '255,130,50', 0.5); box(x0, y0, w, hh, 0.6, '#7C3F24'); box(x0 + 0.08, y0 + 0.05, w - 0.16, hh - 0.3, 0.55, '#C26B41'); box(x0 + 0.3, y0 + 0.2, w - 0.6, 0.4, 0.2, 'rgba(255,220,190,.4)'); for (let i = 0; i < 6; i++) { dot(x0 + 0.45 + i * (w - 0.9) / 5, y0 + 0.95, 0.06, '#7C3F24'); } dot(x0 + w / 2, y0 + hh * 0.66, 0.62, '#2B2E47'); dot(x0 + w / 2, y0 + hh * 0.66, 0.48, '#F97316'); dot(x0 + w / 2, y0 + hh * 0.7, 0.3, '#FDE047'); c.fillStyle = '#2B2E47'; for (let i = -1; i < 2; i++) c.fillRect((x0 + w / 2 + i * 0.26 - 0.03) * T, (y0 + hh * 0.66 - 0.5) * T, 0.06 * T, T); }
      else if (f.k === 'piano') { box(x0, y0 + 0.1, w, hh, 0.12, '#07080F'); box(x0, y0, w, hh, 0.12, '#1C1E2C'); box(x0 + 0.08, y0 + 0.05, w - 0.16, 0.1, 0.05, 'rgba(255,255,255,.25)'); box(x0 + 0.1, y0 + 0.5, w - 0.2, 0.42, 0.03, '#F8F8FB'); c.fillStyle = '#15161F'; for (let i = 1; i < 21; i++) { c.fillRect((x0 + 0.1 + i * (w - 0.2) / 21) * T, (y0 + 0.5) * T, 1.5, 0.42 * T); if (i % 7 !== 3 && i % 7 !== 0) c.fillRect((x0 + 0.1 + i * (w - 0.2) / 21 - 0.035) * T, (y0 + 0.5) * T, 0.07 * T, 0.24 * T); } }
    }
    // 임무 기계
    for (const s of MP.STATIONS) {
      glow(s.x, s.y, 0.95, '125,211,252', 0.28); box(s.x - 0.4, s.y - 0.24, 0.84, 0.7, 0.12, 'rgba(5,7,20,.45)'); box(s.x - 0.42, s.y - 0.32, 0.84, 0.72, 0.12, '#1E2340'); box(s.x - 0.42, s.y - 0.38, 0.84, 0.68, 0.12, '#55609A'); box(s.x - 0.34, s.y - 0.3, 0.68, 0.52, 0.08, '#141830');
      c.font = `${T * 0.4}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.icon, s.x * T, (s.y - 0.03) * T);
    }
    // 환기구
    for (const v of MP.VENTS) { box(v.x - 0.44, v.y - 0.32, 0.88, 0.66, 0.08, '#8A90AC'); box(v.x - 0.38, v.y - 0.26, 0.76, 0.54, 0.05, '#14151F'); c.fillStyle = '#6B7190'; for (let i = -2; i <= 2; i++) c.fillRect((v.x + i * 0.14 - 0.03) * T, (v.y - 0.26) * T, 0.06 * T, 0.54 * T); for (const [a, b] of [[-0.4, -0.28], [0.4, -0.28], [-0.4, 0.3], [0.4, 0.3]]) dot(v.x + a, v.y + b, 0.025, '#2A2C38'); }
    // 비상벨
    { const { x, y } = MP.BUTTON; glow(x, y, 1.7, '255,90,95', 0.35); dot(x, y + 0.1, 0.8, 'rgba(5,7,20,.45)'); dot(x, y, 0.78, '#6E4A2E'); dot(x, y - 0.05, 0.74, '#B98755'); dot(x, y + 0.04, 0.46, '#3A3E58'); dot(x, y + 0.03, 0.38, '#8F1D22'); dot(x, y - 0.05, 0.37, '#EF4B50'); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse((x - 0.1) * T, (y - 0.18) * T, 0.14 * T, 0.08 * T, -0.4, 0, 7); c.fill(); }
    // 고치는 곳
    for (const [k, p] of Object.entries(MP.PANELS)) {
      if (k === 'lights') { box(p.x - 0.36, p.y - 0.4, 0.72, 0.8, 0.08, '#8A7420'); box(p.x - 0.33, p.y - 0.4, 0.66, 0.72, 0.07, '#F2CF4A'); c.fillStyle = '#1B1D2A'; c.font = `bold ${T * 0.44}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⚡', p.x * T, (p.y - 0.03) * T); }
      else { c.fillStyle = '#7B8CA6'; c.fillRect((p.x - 0.1) * T, (p.y - 0.5) * T, 0.2 * T, T); dot(p.x, p.y, 0.38, '#7F1D1D'); dot(p.x, p.y - 0.03, 0.35, '#EF4444'); c.strokeStyle = '#7F1D1D'; c.lineWidth = T * 0.07; for (let i = 0; i < 3; i++) { const a = i * 1.047; c.beginPath(); c.moveTo((p.x - Math.cos(a) * 0.3) * T, (p.y - 0.03 - Math.sin(a) * 0.3) * T); c.lineTo((p.x + Math.cos(a) * 0.3) * T, (p.y - 0.03 + Math.sin(a) * 0.3) * T); c.stroke(); } dot(p.x, p.y - 0.03, 0.1, '#FCA5A5'); }
    }
    // 방 불빛과 방 이름
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const rm of MP.ROOMS) { const [x0, y0, x1, y1] = rm.r; glow((x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) * 0.55, rm.id === 'boil' ? '255,140,70' : rm.id === 'sci' ? '90,220,200' : rm.id === 'bcast' ? '160,120,255' : '255,214,150', 0.15); }
    for (let x = 8; x < 60; x += 8) glow(x, 28, 3, '170,190,255', 0.14);
    c.restore();
    c.font = `800 ${T * 0.5}px Pretendard,"Noto Sans KR",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const rm of MP.ROOMS) { const [x0, y0, x1, y1] = rm.r, X = ((x0 + x1) / 2) * T, Y = (rm.id === 'cafe' ? y0 + 1.1 : rm.id === 'boil' ? y1 - 0.8 : rm.id === 'sci' ? 10.5 : rm.id === 'office' ? 36 : (y0 + y1) / 2 + (rm.id === 'music' || rm.id === 'bcast' ? 0.6 : 0)) * T; c.lineWidth = T * 0.12; c.strokeStyle = 'rgba(12,14,34,.55)'; c.lineJoin = 'round'; c.strokeText(rm.name, X, Y); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText(rm.name, X, Y); }
    return (MAPCV = cv);
  }

  // ---------- 길 안내: 목적지까지 몇 칸인지 미리 재 두고, 가까워지는 쪽으로 따라가요 ----------
  const FIELD = new Map();
  function field(p) {
    const k = p.x + ',' + p.y; let f = FIELD.get(k); if (f) return f;
    f = new Int16Array(MP.W * MP.H).fill(-1); const q = [Math.floor(p.y) * MP.W + Math.floor(p.x)]; f[q[0]] = 0;
    for (let i = 0; i < q.length; i++) for (const d of [1, -1, MP.W, -MP.W]) { const n = q[i] + d; if (MP.grid[n] === 1 && f[n] < 0) { f[n] = f[q[i]] + 1; q.push(n); } }
    FIELD.set(k, f); return f;
  }
  const stepsTo = (p) => { const v = field(p)[Math.floor(V.me.y) * MP.W + Math.floor(V.me.x)]; return v < 0 || v === undefined ? 999 : v; };
  function pathTo(p, max) {
    const f = field(p), out = []; let x = Math.floor(V.me.x), y = Math.floor(V.me.y);
    for (let i = 0; i < max && f[y * MP.W + x] > 0; i++) { let b = f[y * MP.W + x], nx = x, ny = y; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { if (a && c && (MP.cell(x + a, y) !== 1 || MP.cell(x, y + c) !== 1)) continue; const v = f[(y + c) * MP.W + x + a]; if (v >= 0 && v < b) { b = v; nx = x + a; ny = y + c; } } if (nx === x && ny === y) break; x = nx; y = ny; out.push([x + 0.5, y + 0.5]); }
    return out;
  }
  // 지금 가야 할 곳들. 첫 번째가 길 안내를 해 줄 곳이에요
  function goals() {
    const s = V.st; if (s.phase !== 'play') return [];
    const fix = s.sab && s.me.alive ? (s.sab.kind === 'lights' ? ['lights'] : ['boilA', 'boilB']).map((k) => ({ x: MP.PANELS[k].x, y: MP.PANELS[k].y, icon: '🔧', red: true, name: MP.PANELS[k].name })) : [];
    if (s.me.role === 'imp') return s.me.alive ? fix : [];
    const T = s.me.tasks.filter((t) => !t.done).map((t) => ({ ...MP.STATIONS[t.st], st: t.st, d: stepsTo(MP.STATIONS[t.st]) })).sort((a, b) => (b.st === V.pin) - (a.st === V.pin) || a.d - b.d);
    return [...fix.sort((a, b) => stepsTo(a) - stepsTo(b)), ...T];
  }

  // ---------- 소리 ----------
  let AC = null, MUTE = false; try { MUTE = localStorage.getItem('spy-mute') === '1'; } catch { /* 저장 못 하면 켜 둬요 */ }
  function tone(f, t0, len, vol, type = 'sine', to = f) { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + len + 0.02); }
  function sfx(k) {
    if (MUTE) return; try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch { return; }
    if (k === 'step') tone(150 + Math.random() * 40, 0, 0.05, 0.03, 'triangle', 80);
    else if (k === 'ok') [660, 880, 1320].forEach((f, i) => tone(f, i * 0.07, 0.18, 0.09, 'triangle'));
    else if (k === 'kill') { tone(420, 0, 0.35, 0.14, 'sawtooth', 60); tone(90, 0.05, 0.5, 0.2, 'sine', 40); }
    else if (k === 'body') [392, 311, 233].forEach((f, i) => tone(f, i * 0.16, 0.34, 0.13, 'square'));
    else if (k === 'bell') for (let i = 0; i < 6; i++) tone(i % 2 ? 980 : 1240, i * 0.09, 0.14, 0.09, 'square');
    else if (k === 'alarm') tone(520, 0, 0.42, 0.05, 'sawtooth', 340);
    else if (k === 'vote') tone(520, 0, 0.09, 0.07, 'square', 700);
    else if (k === 'tick') tone(900, 0, 0.05, 0.05);
    else if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.4, 0.1, 'triangle'));
    else if (k === 'lose') [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.17, 0.42, 0.1, 'triangle'));
    else if (k === 'intro') { tone(110, 0, 1.3, 0.16, 'sawtooth', 55); tone(220, 0.1, 1.2, 0.07, 'sine', 233); }
  }

  // ---------- 시야 ----------
  function visPoly(cx, cy, R) {
    const pts = [], N = 220;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      let d = 0;
      while (d < R) { d += 0.12; if (MP.cell(cx + dx * d, cy + dy * d) === 0) { let lo = d - 0.12, hi = d; for (let q = 0; q < 6; q++) { const m = (lo + hi) / 2; if (MP.cell(cx + dx * m, cy + dy * m) === 0) hi = m; else lo = m; } d = Math.min(R, hi + (dy < -0.05 ? Math.min(1.2, 0.85 / -dy) : 0.1)); break; } }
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
    return st.me.role === 'imp' ? VIS.imp * st.opt.impV : (st.sab && st.sab.kind === 'lights' ? VIS.dark : VIS.crew) * st.opt.crewV;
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
      map: h('div', { class: 'spy-mapo', hidden: true }), gchat: h('div', { class: 'spy-gchat', hidden: true }), vent: h('div', { class: 'spy-vent', hidden: true }),
      mini: h('button', { type: 'button', class: 'spy-minib', 'aria-label': '지도 열기', onclick: () => toggleMap() }, h('canvas', { width: 256, height: 160 }), h('b')), splash: h('div', { class: 'spy-splash', hidden: true }), hint: h('div', { class: 'spy-hint', hidden: true })
    };
    wrap.append(el2.tasks, el2.mini, el2.hint, el2.alert, el2.vent, el2.btns, el2.left, el2.gchat, el2.map, el2.modal, el2.over, el2.splash);
    fill(body, wrap);
    V = { g, cv, wrap, el: el2, st: keep ? keep.st : null, chat: keep ? keep.chat : [], me: { x: 0, y: 0, face: 1, walk: false }, others: new Map(), bodies: [], dust: [], pin: null,
      keys: new Set(), joy: null, raf: 0, last: performance.now(), sendT: 0, sentX: null, phaseKey: '', t: 0, task: null, ovKey: '' };
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      V.TS = Math.max(22 * dpr, Math.min(60 * dpr, Math.floor(Math.min(cv.width, cv.height) / 13)));
    };
    V.resize = resize;
    resize();
    addEventListener('resize', resize);
    // 글쇠는 자리(code)로 읽어요. 한글 입력 상태에서도 똑같이 움직여요
    const MOVE = { ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
    V.kd = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) { if (!(e.target.type === 'range' && MOVE[e.code])) return; }
      if (MOVE[e.code]) { if (e.target && e.target.type === 'range') return; V.keys.add(MOVE[e.code]); e.preventDefault(); return; }
      if (e.code === 'Escape') { if (V.task) closeTask(); else if (!V.el.map.hidden) toggleMap(); return; }
      if (e.repeat || !V.st || V.st.phase !== 'play') return;
      if (e.code === 'KeyM') return toggleMap();
      if (V.task) return;
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); doUse(); }
      else if (e.code === 'KeyR') doReport();
      else if (e.code === 'KeyQ') doKill();
      else if (e.code === 'KeyV') doVent();
    };
    V.ku = (e) => { if (MOVE[e.code]) V.keys.delete(MOVE[e.code]); };
    V.off = () => { if (V) { V.keys.clear(); V.joy = null; holdOff(); } }; // 다른 창으로 가면 멈춰요
    addEventListener('keydown', V.kd); addEventListener('keyup', V.ku); addEventListener('blur', V.off);
    // 조이스틱은 먼저 댄 손가락만 따라가요. 다른 손가락으로 단추를 눌러도 안 풀려요
    cv.addEventListener('pointerdown', (e) => { if (V.joy) return; try { cv.setPointerCapture(e.pointerId); } catch { /* 이미 뗐어요 */ } V.joy = { id: e.pointerId, x0: e.offsetX, y0: e.offsetY, x: e.offsetX, y: e.offsetY }; cv.focus(); });
    cv.addEventListener('pointermove', (e) => { const j = V.joy; if (!j || j.id !== e.pointerId) return; j.x = e.offsetX; j.y = e.offsetY; const dx = j.x - j.x0, dy = j.y - j.y0, l = Math.hypot(dx, dy); if (l > 60) { j.x0 = j.x - dx / l * 60; j.y0 = j.y - dy / l * 60; } });
    const up = (e) => { if (V && V.joy && V.joy.id === e.pointerId) V.joy = null; };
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
    removeEventListener('keydown', V.kd); removeEventListener('keyup', V.ku); removeEventListener('blur', V.off); removeEventListener('resize', V.resize);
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
      V.sel = null; if (prev || s.phase === 'intro') cue(s, prev);
      if (s.phase !== 'play') { closeTask(); V.el.map.hidden = true; V.others.clear(); V.bodies = []; }
    }
    if (prev && prev.me.alive && !s.me.alive && s.phase === 'play') { sfx('kill'); splash('die', mascotEl(s.me.color, 110, { dead: true }), '당했어요!', '유령이 되어도 임무는 할 수 있어요'); }
    if (prev && !prev.sab && s.sab) sfx('alarm');
    if (prev && s.meeting && prev.meeting && s.meeting.voted.length > prev.meeting.voted.length) sfx('vote');
    if (V.task && V.task.fix && !s.sab) closeTask();
    renderTasks(); renderAlert(); renderButtons(); renderVent(); renderOverlay(); renderChats();
    if (!V.el.map.hidden) drawMap();
    const v = V.el.modal.querySelector('.spy-valve'); if (v && s.sab) v.textContent = valveText(s);
  }
  const valveText = (s) => `왼쪽 ${s.sab.a ? '✅' : '⬜'} · 오른쪽 ${s.sab.b ? '✅' : '⬜'}`;
  // 장면이 바뀔 때 나오는 큰 글씨와 소리
  function splash(cls, pic, title, sub) {
    const e = V.el.splash; clearTimeout(V.spT); e.hidden = false; e.className = 'spy-splash ' + cls; fill(e, h('div', null, pic, h('h2', null, title), sub && h('p', null, sub)));
    V.spT = setTimeout(() => { if (V && V.el.splash === e) e.hidden = true; }, 1700);
  }
  function cue(s, prev) {
    if (s.phase === 'intro') sfx('intro');
    else if (s.phase === 'meeting' && s.sub === 'discuss') { const m = s.meeting; sfx(m.body ? 'body' : 'bell'); splash(m.body ? 'body' : 'bell', mascotEl(m.body ? m.bodyColor : (pInfo(m.caller) || {}).color, 120, m.body ? { dead: true } : {}), m.body ? '쓰러진 친구 발견!' : '비상 회의!', `${m.caller === S.me.id ? '내가' : user(m.caller).nickname + ' 님이'} 회의를 열었어요`); }
    else if (s.phase === 'end') sfx((s.winner === 'imp') === (s.me.role === 'imp') ? 'win' : 'lose');
    if (s.phase === 'play' && prev && prev.phase === 'intro') showHint();
  }
  function showHint() {
    let n = 0; try { n = +localStorage.getItem('spy-hint') || 0; localStorage.setItem('spy-hint', n + 1); } catch { /* 그냥 보여 줘요 */ } if (n >= 3) return;
    const e = V.el.hint; e.hidden = false; e.textContent = matchMedia('(pointer: coarse)').matches ? '화면을 누른 채 끌면 움직여요 · 노란 점선을 따라가면 임무가 나와요' : 'WASD·방향키로 움직여요 · E 사용 · M 지도 · 노란 점선을 따라가면 임무가 나와요';
    setTimeout(() => { e.hidden = true; }, 9000);
  }

  // ---------- 움직이기 ----------
  function canMove() { const s = V.st; return s.phase === 'play' && !V.task && s.me.vent < 0; }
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
        const sp = (s.me.alive ? SPEED : GHOST_SPEED) * s.opt.speed * dt;
        if (s.me.alive) {
          const ox = me.x, oy = me.y; [me.x, me.y] = MP.move(ox, oy, mx * sp, my * sp);
          // 문틀이나 책상 모서리에 살짝 걸리면 옆으로 비켜 줘요
          if (Math.hypot(me.x - ox, me.y - oy) < sp * 0.2) { const k = sp * 0.8; for (const q of [1, -1]) { if (Math.abs(mx) >= Math.abs(my) ? MP.free(ox + Math.sign(mx) * 0.12, oy + q * 0.5) && MP.free(ox, oy + q * k) : MP.free(ox + q * 0.5, oy + Math.sign(my) * 0.12) && MP.free(ox + q * k, oy)) { if (Math.abs(mx) >= Math.abs(my)) me.y = oy + q * k; else me.x = ox + q * k; break; } } }
        }
        else { me.x = Math.max(0.5, Math.min(MP.W - 0.5, me.x + mx * sp)); me.y = Math.max(0.5, Math.min(MP.H - 0.5, me.y + my * sp)); }
        if (mx) me.face = mx > 0 ? 1 : -1;
        me.walk = true; V.stepT = (V.stepT || 0) - dt; if (V.stepT <= 0 && s.me.alive) { V.stepT = 0.27; sfx('step'); V.dust.push([me.x, me.y + 0.36, 0]); }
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
    const mc = mapCanvas(), q = TS0 / TS, x0 = Math.max(0, camX), y0 = Math.max(0, camY), x1 = Math.min(MP.W * TS, camX + W), y1 = Math.min(MP.H * TS, camY + H);
    ctx.imageSmoothingQuality = 'high'; if (x1 > x0 && y1 > y0) ctx.drawImage(mc, x0 * q, y0 * q, (x1 - x0) * q, (y1 - y0) * q, x0 - camX, y0 - camY, x1 - x0, y1 - y0);
    const sx = (x) => x * TS - camX, sy = (y) => y * TS - camY;
    const alive = st.me.alive;
    const R = visionR();
    const poly = alive ? visPoly(me.x, me.y, R) : null;
    const visible = (x, y) => !alive || (Math.hypot(x - me.x, y - me.y) <= R + 0.2 && MP.sees(me.x, me.y, x, y));
    for (const d of V.dust) { d[2] += 0.035; ctx.fillStyle = `rgba(220,225,255,${0.3 * (1 - d[2])})`; ctx.beginPath(); ctx.arc(sx(d[0]), sy(d[1]), TS * (0.06 + d[2] * 0.12), 0, 7); ctx.fill(); } V.dust = V.dust.filter((d) => d[2] < 1);
    // 길 안내 점선
    const G2 = goals(), g0 = G2[0];
    if (g0 && !near(me, g0, 1.3)) { const pts = pathTo(g0, 14); pts.forEach(([x, y], i) => { const a = 0.75 * (1 - i / 15) * (0.6 + 0.4 * Math.sin(V.t * 6 - i * 0.9)); ctx.fillStyle = g0.red ? `rgba(255,110,110,${a})` : `rgba(253,224,71,${a})`; ctx.beginPath(); ctx.arc(sx(x), sy(y), TS * 0.09, 0, 7); ctx.fill(); }); }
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
      f.fillStyle = st.sab && st.sab.kind === 'lights' && st.me.role !== 'imp' ? 'rgba(5,6,18,.95)' : 'rgba(9,11,34,.74)'; f.fillRect(0, 0, W, H); // 학교 모양은 희미하게 보이고, 사람은 시야 안에서만 보여요
      f.globalCompositeOperation = 'destination-out';
      const gr = f.createRadialGradient(sx(me.x), sy(me.y), R * TS * 0.55, sx(me.x), sy(me.y), R * TS);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      f.fillStyle = gr;
      f.beginPath(); poly.forEach(([x, y], i) => (i ? f.lineTo(sx(x), sy(y)) : f.moveTo(sx(x), sy(y)))); f.closePath(); f.fill();
      ctx.drawImage(V.fog, 0, 0);
    }
    // 화면 밖 목적지 화살표
    const seenRoom = new Set();
    (st.sab && alive ? G2.filter((o) => o.red) : G2.slice(0, 3)).forEach((o, i) => { // 너무 많으면 정신없어서 가까운 세 곳만
      const X = sx(o.x), Y = sy(o.y), m = TS * 0.9, bob = Math.sin(V.t * 5) * TS * 0.06;
      if (X > m && X < W - m && Y > m && Y < H - m) { ctx.fillStyle = o.red ? '#FF6B6B' : '#FDE047'; ctx.strokeStyle = '#1B1D2A'; ctx.lineWidth = TS * 0.05; const y = Y - TS * 0.62 + bob; ctx.beginPath(); ctx.moveTo(X, y); ctx.lineTo(X - TS * 0.17, y - TS * 0.24); ctx.lineTo(X + TS * 0.17, y - TS * 0.24); ctx.closePath(); ctx.stroke(); ctx.fill(); return; }
      if (o.room && seenRoom.has(o.room)) return; seenRoom.add(o.room); // 같은 방은 화살표 하나로
      const a = Math.atan2(Y - H / 2, X - W / 2), rr = Math.min(W, H) * (i ? 0.36 : 0.4), px = W / 2 + Math.cos(a) * rr, py = H / 2 + Math.sin(a) * rr, r = TS * (i ? 0.3 : 0.42);
      ctx.globalAlpha = i && !o.red ? 0.6 : 1; ctx.fillStyle = o.red ? '#DC2626' : '#FDE047'; ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * r * 1.55, py + Math.sin(a) * r * 1.55); ctx.lineTo(px + Math.cos(a + 0.75) * r, py + Math.sin(a + 0.75) * r); ctx.lineTo(px + Math.cos(a - 0.75) * r, py + Math.sin(a - 0.75) * r); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.fillStyle = '#171A33'; ctx.beginPath(); ctx.arc(px, py, r * 0.82, 0, 7); ctx.fill(); ctx.font = `${r * 0.95}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(o.icon, px, py + r * 0.05); ctx.globalAlpha = 1;
    });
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
          if (dd <= MP.KILLR[s.opt.killR] && dd < bd && MP.sees(me.x, me.y, o.x, o.y)) { bd = dd; best = id; }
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
      if (s.me.btn <= 0) return toast(s.opt.meetings ? '비상 회의를 다 썼어요.' : '이 방은 비상벨을 쓸 수 없어요.');
      if (Date.now() < s.btnAt) return toast(`비상벨은 ${Math.ceil((s.btnAt - Date.now()) / 1000)}초 뒤에 누를 수 있어요.`);
      V.task = { bell: true, at: { x: V.me.x, y: V.me.y } };
      taskShell('🚨 비상 회의를 열까요?', `이번 판에 ${s.me.btn}번 더 열 수 있어요.`, h('div', { class: 'g-row' }, h('button', { type: 'button', class: 'btn-sm danger', onclick: () => { closeTask(); gsend(V.g, { action: 'button' }); } }, '🚨 회의 열기'), h('button', { type: 'button', class: 'btn-sm ghost', onclick: closeTask }, '취소')));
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
    const key = [s.taskBar, imp, s.me.alive, mates.map((p) => p.id), s.me.tasks.map((t) => +t.done), V.pin, V.fold].join(); if (V.tkKey === key) return; V.tkKey = key;
    fill(V.el.tasks,
      h('button', { type: 'button', class: 'spy-bar', 'aria-label': '임무 목록 접기', onclick: () => { V.fold = !V.fold; renderTasks(); } }, h('b', null, s.taskBar == null ? '내 임무' : '전체 임무'), s.taskBar != null && h('span', null, h('i', { style: `width:${Math.round(s.taskBar * 100)}%` })), h('em', null, s.taskBar == null ? `${s.me.tasks.filter((t) => t.done).length}/${s.me.tasks.length}` : `${Math.round(s.taskBar * 100)}%`), V.fold ? '▾' : '▴'),
      !V.fold && h('div', { class: 'spy-tl' },
        imp ? h('p', { class: 'imp' }, '🔪 임포스터', mates.length ? ` · 동료: ${mates.map((p) => user(p.id).nickname).join(', ')}` : '') : !s.me.alive && h('p', { class: 'ghost' }, '👻 유령이 되었어요 · 임무는 계속 할 수 있어요'),
        imp && h('p', { class: 'fake' }, '가짜 임무 (하는 척만 하세요)'),
        s.me.tasks.map((t) => {
          const st = MP.STATIONS[t.st];
          return h('button', { type: 'button', class: 'spy-t' + (t.done ? ' done' : '') + (V.pin === t.st && !t.done ? ' pin' : ''), disabled: imp || t.done, title: '누르면 이 임무로 길을 안내해요', onclick: () => { V.pin = V.pin === t.st ? null : t.st; renderTasks(); } }, h('i', null, t.done ? '✅' : st.icon), h('span', null, h('b', null, MP.roomById(st.room).name), ' ' + st.name));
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
    V.el.btns.hidden = !show; V.el.left.hidden = !show; V.el.mini.hidden = !show; V.el.tasks.hidden = !show;
    if (!show) return;
    const key = [imp, s.me.alive, MUTE].join(); if (V.btKey === key) return; V.btKey = key; // 누르는 도중에 단추가 새로 바뀌지 않게
    fill(V.el.btns,
      imp && s.me.alive && actBtn('kill', '🔪', '처치 (Q)', doKill, 'kill'),
      imp && s.me.alive && actBtn('vent', '🕳️', '환기구 (V)', doVent),
      imp && actBtn('sab', '💥', '사보타주', () => toggleMap(true), 'sab'),
      s.me.alive && actBtn('report', '📢', '신고 (R)', doReport, 'rep'),
      actBtn('use', '✋', '사용 (E)', doUse, 'use'));
    fill(V.el.left,
      h('button', { type: 'button', class: 'spy-small', 'aria-label': MUTE ? '소리 켜기' : '소리 끄기', onclick: () => { MUTE = !MUTE; try { localStorage.setItem('spy-mute', MUTE ? '1' : '0'); } catch { /* 이번만 */ } renderButtons(); } }, MUTE ? '🔇' : '🔊'),
      !s.me.alive && h('button', { type: 'button', class: 'spy-small', onclick: () => { V.el.gchat.hidden = !V.el.gchat.hidden; renderChats(); } }, '💬 유령 채팅'));
  }
  function hudTick() {
    const s = V.st;
    if (s.phase === 'play') {
      if (V.t - (V.miniT || 0) > 0.12) { V.miniT = V.t; paintMap(V.el.mini.firstChild, true); V.el.mini.lastChild.textContent = MP.roomName(V.me.x, V.me.y); if (!V.el.map.hidden) { const m = V.el.map.querySelector('canvas'); if (m) paintMap(m); const w = Math.max(0, Math.ceil((s.sabAt - Date.now()) / 1000)); for (const b of V.el.map.querySelectorAll('[data-sab]')) { b.disabled = !!s.sab || w > 0; b.textContent = b.dataset.sab + (w && !s.sab ? ` (${w}초)` : ''); } } }
      if (s.sab && s.sab.kind === 'boiler') { const q = Math.ceil((s.sab.endAt - Date.now()) / 1000); if (q !== V.alarmQ) { V.alarmQ = q; if (q % 2 === 0) sfx('alarm'); } }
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
    if (tm) { const q = Math.ceil(Math.max(0, s.endAt - Date.now()) / 1000), t = q + '초'; if (tm.textContent !== t) { tm.textContent = t; tm.parentNode.classList.toggle('hot', s.sub === 'vote' && q <= 10); if (s.sub === 'vote' && q <= 5 && q > 0) sfx('tick'); } }
  }
  function renderVent() {
    const s = V.st, el2 = V.el.vent;
    el2.hidden = !(s && s.me.vent >= 0 && s.phase === 'play');
    if (el2.hidden) { V.vtKey = ''; return; }
    if (V.vtKey === s.me.vent) return; V.vtKey = s.me.vent;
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
    const imp = V.st.me.role === 'imp', sab = (kind, t) => h('button', { type: 'button', class: 'btn-sm danger', disabled: true, 'data-sab': t, onclick: () => { gsend(V.g, { action: 'sab', kind }); toggleMap(); } }, t);
    if (V.el.map.querySelector('canvas')) return; V.miniT = 0;
    fill(V.el.map, h('div', { class: 'spy-mapb' },
      h('div', { class: 'spy-maph' }, h('b', null, imp ? '🗺️ 지도 · 사보타주' : '🗺️ 지도'), h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => toggleMap() }, '닫기 (M)')),
      h('canvas', { class: 'spy-mini', width: 1280, height: 800 }),
      imp && h('div', { class: 'g-row' }, sab('lights', '💡 정전 일으키기'), sab('boiler', '♨️ 보일러 과열')),
      h('p', { class: 'seg-hint' }, imp ? '지도를 켠 채로도 움직일 수 있어요.' : '노란 점이 내 임무, 빨간 점이 고칠 곳이에요. 지도를 켠 채로도 움직일 수 있어요.')));
  }
  let MINI = null; // 지도에 쓰는 작은 그림 (한 번만 줄여요)
  function paintMap(cv, small) {
    const s = V.st, k = cv.width / MP.W, c = cv.getContext('2d'), u = small ? 1.5 : 1;
    if (!MINI) { MINI = document.createElement('canvas'); MINI.width = 1280; MINI.height = 800; const m = MINI.getContext('2d'); m.fillStyle = '#0E1020'; m.fillRect(0, 0, 1280, 800); const q = 20; for (const r of MP.HALLS) { m.fillStyle = '#5A6288'; m.fillRect(r[0] * q, r[1] * q, (r[2] - r[0]) * q, (r[3] - r[1]) * q); } for (const rm of MP.ROOMS) { const r = rm.r; m.fillStyle = rm.floor; m.strokeStyle = '#A5AEDD'; m.lineWidth = 5; m.beginPath(); m.roundRect(r[0] * q, r[1] * q, (r[2] - r[0]) * q, (r[3] - r[1]) * q, 10); m.fill(); m.stroke(); } for (const r of MP.HALLS) { m.fillStyle = '#5A6288'; m.fillRect(r[0] * q + 3, r[1] * q - 3, (r[2] - r[0]) * q - 6, (r[3] - r[1]) * q + 6); } for (const rm of MP.ROOMS) { const r = rm.r; m.fillStyle = rm.floor; m.fillRect(r[0] * q + 3, r[1] * q + 3, (r[2] - r[0]) * q - 6, (r[3] - r[1]) * q - 6); } m.fillStyle = 'rgba(0,0,0,.3)'; for (const f of MP.FURN) m.fillRect(f.r[0] * q, f.r[1] * q, (f.r[2] - f.r[0]) * q, (f.r[3] - f.r[1]) * q); }
    c.drawImage(MINI, 0, 0, cv.width, cv.height);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!small) { c.font = '800 26px Pretendard,"Noto Sans KR",sans-serif'; for (const rm of MP.ROOMS) { const [x0, y0, x1, y1] = rm.r; c.lineWidth = 6; c.strokeStyle = 'rgba(10,11,30,.7)'; c.strokeText(rm.name, ((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k); c.fillStyle = '#fff'; c.fillText(rm.name, ((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k); } const v = s.me.role === 'imp' ? MP.VENTS : []; c.strokeStyle = 'rgba(255,107,107,.55)'; c.lineWidth = 3; c.setLineDash([8, 8]); v.forEach((a, i) => a.links.forEach((j) => { if (j > i) { c.beginPath(); c.moveTo(a.x * k, a.y * k); c.lineTo(v[j].x * k, v[j].y * k); c.stroke(); } })); c.setLineDash([]); for (const a of v) { c.fillStyle = '#FCA5A5'; c.fillRect(a.x * k - 8, a.y * k - 6, 16, 12); } }
    const G2 = goals(); if (G2[0]) { c.strokeStyle = G2[0].red ? 'rgba(255,107,107,.9)' : 'rgba(253,224,71,.8)'; c.lineWidth = k * 0.35 * u; c.lineJoin = 'round'; c.beginPath(); c.moveTo(V.me.x * k, V.me.y * k); for (const [x, y] of pathTo(G2[0], 120)) c.lineTo(x * k, y * k); c.stroke(); }
    G2.forEach((o, i) => { const r = k * (i ? 0.75 : 1) * u * (1 + Math.sin(V.t * 6) * 0.1); c.fillStyle = o.red ? '#EF4444' : '#FDE047'; c.strokeStyle = '#171A33'; c.lineWidth = k * 0.2; c.beginPath(); c.arc(o.x * k, o.y * k, r, 0, 7); c.fill(); c.stroke(); });
    c.fillStyle = COL[s.me.color].c; c.strokeStyle = '#fff'; c.lineWidth = k * 0.3 * u; c.beginPath(); c.arc(V.me.x * k, V.me.y * k, k * 0.95 * u, 0, 7); c.fill(); c.stroke();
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
    if (box) box.append(h('div', { class: 'spy-ok' }, '✅ 완료!')); sfx('ok');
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
      btn.addEventListener('pointerdown', (e) => { on(e); try { btn.setPointerCapture(e.pointerId); } catch { /* 이미 뗐어요 */ } }); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('contextmenu', (e) => e.preventDefault()); // 손가락이 살짝 벗어나도 안 풀려요
      taskShell(`♨️ ${MP.PANELS[key].name}`, '다른 친구가 반대쪽 밸브를 누르는 동안 같이 누르고 있어야 해요.',
        h('div', { class: 'spy-hold' }, btn, h('p', { class: 'spy-tks spy-valve' }, valveText(s))));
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
        : `우리 중에 임포스터가 ${s.impN}명 숨어 있어요. 임무를 끝내거나 회의에서 임포스터를 찾아내세요!`),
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
        result && h('div', { class: 'spy-dots' }, votersFor(p.id).map((v) => { const d = h('span'); d.style.cssText = 'background:' + ((COL[pInfo(v)?.color] || {}).c || '#9AA3C7'); return d; })),
        isSel && h('div', { class: 'spy-yn' },
          h('button', { type: 'button', class: 'yes', onclick: (e) => { e.stopPropagation(); V.sel = null; gsend(V.g, { action: 'vote', target: p.id }); } }, '✔ 투표'),
          h('button', { type: 'button', class: 'no', onclick: (e) => { e.stopPropagation(); V.sel = null; renderOverlay(); } }, '✕')));
    };
    const head = m.body
      ? `📢 ${m.caller === S.me.id ? '내가' : user(m.caller).nickname + ' 님이'} 쓰러진 ${(COL[m.bodyColor] || {}).name || ''} 친구(${user(m.body).nickname})를 발견했어요!`
      : `🚨 ${m.caller === S.me.id ? '내가' : user(m.caller).nickname + ' 님이'} 비상 회의를 열었어요!`;
    if (!ov.querySelector('.spy-meet')) { V.ovKey = ''; fill(ov, h('div', { class: 'spy-meet' }, h('div', { class: 'spy-mh' }), h('p', { class: 'spy-mhint' }), h('div', { class: 'spy-vgrid' }), h('div', { class: 'spy-skip' }), chatPanel('spy-mchat', true))); }
    if (V.ovKey !== key) { // 채팅 칸은 건드리지 않아요 (쓰던 글이 끊기지 않게)
      V.ovKey = key; const put = (sel, ...c) => fill(ov.querySelector(sel), ...c);
      put('.spy-mh', h('b', null, head),
          h('span', { class: 'spy-ph' }, voting ? '투표 마감 ' : result ? '결과 ' : '토론 시간 ', h('em', { class: 'spy-timer' }, '')));
      put('.spy-mhint', result ? (s.opt.anon ? '투표 결과예요. 익명 투표라 누가 찍었는지는 안 보여요.' : '투표 결과예요.') : voting ? (meAlive ? (m.myVote != null ? '투표했어요. 다른 친구들을 기다리는 중…' : '임포스터 같은 친구를 누르고 ✔ 투표! 모르겠으면 건너뛰기') : '유령은 투표할 수 없어요.') : '누가 수상한지 이야기해 보세요. 곧 투표가 시작돼요.');
      put('.spy-vgrid', s.players.map(card));
      put('.spy-skip',
          voting && meAlive && m.myVote == null && h('button', { type: 'button', class: 'btn-sm ghost', onclick: () => gsend(V.g, { action: 'vote', target: 'skip' }) }, '⏭️ 건너뛰기'),
          m.myVote === 'skip' && h('span', null, '건너뛰기에 투표했어요'),
          result && h('div', { class: 'spy-skipr' }, '건너뛰기: ', h('div', { class: 'spy-dots' }, votersFor('skip').map((v) => { const d = h('span'); d.style.cssText = 'background:' + ((COL[pInfo(v)?.color] || {}).c || '#9AA3C7'); return d; }))));
    }
    renderChats();
  }
  function ejectView(ov, s) {
    const e = s.eject || {};
    bgArt(ov, 'eject.png');
    let text;
    if (e.uid && e.wasImp == null) text = `${e.uid === S.me.id ? '나' : user(e.uid).nickname}(${colorName(e.uid)})${e.uid === S.me.id ? '는' : ' 님은'} 학교 밖으로 쫓겨났어요.`;
    else if (e.uid) text = `${e.uid === S.me.id ? '나' : user(e.uid).nickname}(${colorName(e.uid)})${e.uid === S.me.id ? '는' : ' 님은'} 임포스터${e.wasImp ? '였어요.' : '가 아니었어요.'}`;
    else text = e.tie ? '동점이라 아무도 쫓겨나지 않았어요.' : '투표를 건너뛰었어요. 아무도 쫓겨나지 않았어요.';
    const key = 'eject:' + (e.uid || 0);
    if (V.ovKey === key) return;
    V.ovKey = key;
    const pi = e.uid && pInfo(e.uid);
    fill(ov, h('div', { class: 'spy-ej' },
      h('div', { class: 'spy-stars' }),
      pi && h('div', { class: 'spy-fly' }, mascotEl(pi.color, 90)),
      h('h2', { class: 'spy-type' }, text),
      e.uid && h('p', null, e.wasImp == null ? '이 방은 역할을 알려 주지 않아요. 누구였을까요?' : `임포스터가 ${e.impsLeft}명 남았어요.`)));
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
        h('button', { class: 'btn-sm', onclick: () => gsend(V.g, { action: 'again' }) }, '다시 하기'),
        h('button', { class: 'btn-sm ghost', onclick: () => closeStage(true) }, SpyLobby.isOpen() ? '로비로' : '채팅으로'))));
  }

  // ---------- 채팅 (회의 / 유령) ----------
  function chatPanel(cls, quick) {
    const list = h('div', { class: 'spy-cl' });
    const inp = h('input', { class: 'inp', maxlength: 120, placeholder: '메시지 입력', 'aria-label': '게임 채팅' });
    const send = () => { const t = inp.value.trim(); if (!t) return; gsend(V.g, { action: 'chat', text: t }); inp.value = ''; };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } e.stopPropagation(); });
    const say = (t) => h('button', { type: 'button', onclick: () => gsend(V.g, { action: 'chat', text: t }) }, t), was = MP.roomName(V.me.x, V.me.y);
    return h('div', { class: 'spy-chat ' + cls }, list, quick && V.st.me.alive && h('div', { class: 'spy-qk' }, say('어디 있었어?'), say(`나 ${was}에 있었어`), say('못 봤어'), say('수상해…'), say('이번엔 건너뛰자')), h('div', { class: 'spy-ci' }, inp, h('button', { type: 'button', class: 'btn-sm', onclick: send }, '보내기')));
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

  return { COL, SPEED, debug: () => V, view, stop, on, alive: () => !!(V && V.st && V.st.phase !== 'end' && V.g.status === 'playing'), drawMascot, mascotEl };
})();
