// ⚽ 디톡 일레븐: 선수팩 여는 연출. 팩 등장 → 눌러서 뜯기 → (좋은 선수면) 조명·국기·포지션·구단·선수 등장 → 카드를 한 장씩 뒤집기
// 나오는 선수는 서버가 이미 정했어요. 여기는 보여 주기만 해요
const R = (a, b) => a + Math.random() * (b - a), ease = (v) => 1 - (1 - v) ** 3, sprites = new Map();
function sprite(col) { let c = sprites.get(col); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.18, col); g.addColorStop(0.5, col + '55'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); sprites.set(col, c); return c; }

// ---------- 불꽃·빛줄기·꽃가루를 그리는 판 ----------
export function sparks(cv, low, onDead) {
  const x = cv.getContext('2d'), L = [], rings = [], K = low ? 0.4 : 1, MAX = low ? 260 : 900; let W = 0, H = 0, last = performance.now(), raf = 0, dead = false, acc = 0;
  const S = { charge: 0, cx: 0.5, cy: 0.5, col: '#9fc2ff', lamps: 0, lampA: 1, lampCol: '#dfeaff', flame: 0, flameCol: ['#ff7a1a', '#ffd23f'], drift: 0, flash: 0, flashCol: '#ffffff', works: 0 };
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; const d = Math.min(devicePixelRatio || 1, low ? 1 : 1.5); cv.width = Math.max(1, W * d); cv.height = Math.max(1, H * d); x.setTransform(d, 0, 0, d, 0, 0); }, ro = new ResizeObserver(size); ro.observe(cv); size();
  const add = (o) => { if (L.length < MAX) { o.m = o.l; L.push(o); } };
  const burst = (px, py, cols, n = 60, v = 620, o = {}) => { for (let i = 0; i < n * K; i++) { const a = Math.random() * 6.283, s = v * (0.25 + Math.random() ** 2); add({ k: i % 3 ? 's' : 'g', x: px, y: py, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: o.g ?? 260, d: 1.7, l: R(0.6, 1.5), z: R(5, 15), c: cols[i % cols.length] }); } };
  const ring = (px, py, c, r = 520, w = 26) => rings.push({ x: px, y: py, c, r, w, t: 0 });
  const confetti = (cols, n = 130) => { for (let i = 0; i < n * K; i++) { const l = i % 2; add({ k: 'c', x: l ? -10 : W + 10, y: H * R(0.55, 0.9), vx: (l ? 1 : -1) * R(180, W * 0.9 + 200), vy: -R(420, 980), g: 720, d: 1.1, l: R(2.6, 4.2), z: R(6, 12), a: R(0, 6), va: R(-9, 9), c: cols[i % cols.length] }); } };
  function tick(dt) {
    acc += dt; const cx = W * S.cx, cy = H * S.cy, M = Math.max(W, H);
    if (S.charge) for (let i = 0; i < 7 * S.charge * K * dt * 60 * 0.35; i++) { const a = Math.random() * 6.283, r = R(0.3, 0.62) * M, s = r / 0.55; add({ k: 's', x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vx: -Math.cos(a) * s, vy: -Math.sin(a) * s, g: 0, d: 0, l: 0.5, z: R(4, 9), c: S.col }); }
    if (S.flame) for (const fx of W < 640 ? [0.08, 0.92] : [0.07, 0.2, 0.8, 0.93]) for (let i = 0; i < 3 * S.flame * K * dt * 60; i++) add({ k: 'g', x: W * fx + R(-9, 9), y: H + 6, vx: R(-34, 34), vy: -R(0.55, 1.25) * H, g: 160, d: 1.3, l: R(0.45, 0.95), z: R(22, 58), c: S.flameCol[i % S.flameCol.length] });
    if (S.drift) for (let i = 0; i < S.drift * K * dt * 60 * 0.25; i++) add({ k: 'g', x: R(0, W), y: H + 8, vx: R(-14, 14), vy: -R(40, 150), g: 0, d: 0, l: R(2, 4.5), z: R(3, 9), c: S.col });
    if (S.works && acc > 0.42) { acc = 0; const c = [S.col, '#ffffff', '#ffd23f']; burst(R(0.12, 0.88) * W, R(0.1, 0.4) * H, c, 46, 400, { g: 180 }); }
    x.clearRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
    if (S.lamps > 0) { const n = W < 640 ? 3 : 6, t = performance.now() / 1000; for (let i = 0; i < n; i++) { const on = Math.min(1, Math.max(0, S.lamps * n - i)); if (!on) continue; const o = i % 2 ? n - 1 - (i >> 1) : i >> 1, lx = W * (0.04 + 0.92 * o / (n - 1)), an = (0.5 - o / (n - 1)) * 1.05 + Math.sin(t * 0.55 + i * 1.9) * 0.16; x.save(); x.translate(lx, -14); x.rotate(-an); const g = x.createLinearGradient(0, 0, 0, H * 1.15); g.addColorStop(0, S.lampCol); g.addColorStop(1, S.lampCol + '00'); x.globalAlpha = 0.17 * on * S.lampA; x.fillStyle = g; const e = Math.min(H * 0.24, W * 0.3); x.beginPath(); x.moveTo(-9, 0); x.lineTo(9, 0); x.lineTo(e, H * 1.2); x.lineTo(-e, H * 1.2); x.fill(); x.globalAlpha = 0.13 * on * S.lampA; x.beginPath(); x.moveTo(-4, 0); x.lineTo(4, 0); x.lineTo(e * 0.4, H * 1.2); x.lineTo(-e * 0.4, H * 1.2); x.fill(); x.restore(); x.globalAlpha = on; x.drawImage(sprite(S.lampCol), lx - 46, -52, 92, 92); } }
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.l -= dt; if (p.l <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; } const q = 1 - p.d * dt; p.vx *= q; p.vy = p.vy * q + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.min(1, p.l / p.m * 1.6);
      if (p.k === 'g') { x.globalAlpha = f * 0.8; const z = p.z * (0.5 + p.l / p.m * 0.6); x.drawImage(sprite(p.c), p.x - z, p.y - z, z * 2, z * 2); } else if (p.k === 's') { x.globalAlpha = f; x.strokeStyle = p.c; x.lineWidth = p.z * 0.22; x.lineCap = 'round'; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); x.stroke(); } }
    for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.t += dt / 0.75; if (q.t >= 1) { rings.splice(i, 1); continue; } x.globalAlpha = 1 - q.t; x.strokeStyle = q.c; x.lineWidth = q.w * (1 - q.t) + 1; x.beginPath(); x.arc(q.x, q.y, 20 + ease(q.t) * q.r, 0, 7); x.stroke(); }
    x.globalCompositeOperation = 'source-over'; for (const p of L) if (p.k === 'c') { p.a += p.va * dt; x.globalAlpha = Math.min(1, p.l * 1.5); x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.scale(1, Math.cos(p.a * 1.7)); x.fillRect(-p.z / 2, -p.z / 3, p.z, p.z * 0.66); x.restore(); }
    if (S.flash > 0) { x.globalAlpha = Math.min(1, S.flash) * 0.85; x.fillStyle = S.flashCol; x.fillRect(0, 0, W, H); S.flash -= dt * 1.9; } x.globalAlpha = 1;
  }
  const stop = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); if (onDead) onDead(); };
  const loop = (n) => { if (dead) return; if (!cv.isConnected) return stop(); raf = requestAnimationFrame(loop); const dt = (n - last) / 1000; if (low && dt < 1 / 34) return; last = n; tick(Math.min(Math.max(dt, 0), 0.05)); }; raf = requestAnimationFrame(loop);
  return { S, burst, ring, confetti, stop, size: () => [W, H], count: () => L.length };
}

const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// o: { w 바탕, h, art(), got, best, tier(c), col(c), card(c,o), flag, pos, club, name, low, snd, walk(cv,on)→멈추기, alive(), foot() }
export async function openPack(o) {
  const { w, h, snd } = o, D = (c, ...k) => h('div', { class: c }, ...k), cv = h('canvas', { class: 'fx-cv' }), wk = h('canvas', { class: 'fx-walk' }), mid = D('mid'), say = (n, p) => snd && snd.play(n, p), quiet = calm();
  let skip = false, go = null; const wake = () => { if (go) { const f = go; go = null; f(); } }, nap = (ms) => (skip ? Promise.resolve() : new Promise((r) => { const q = setTimeout(() => { go = null; r(); }, ms); go = () => { clearTimeout(q); r(); }; })), ok = () => o.alive() && !skip;
  const sk = h('button', { type: 'button', class: 'sk', onclick: () => { skip = true; wake(); } }, '건너뛰기'), veil = D('veil'); w.replaceChildren(D('ray'), veil, wk, cv, mid, sk);
  const F = sparks(cv, o.low, () => { if (snd) setTimeout(() => snd.stop(), 300); }), S = F.S, tb = o.tier(o.best), col = o.col(o.best), big = tb >= 3, C = () => { const [W, H] = F.size(); return [W / 2, H / 2]; }, flash = (v, c = '#ffffff') => { S.flashCol = c; S.flash = quiet ? Math.min(0.25, v) : v; }, shake = (n) => { if (quiet) return; w.classList.remove('sh1', 'sh2'); void w.offsetWidth; w.classList.add('sh' + n); };
  w.style.setProperty('--t', '#9fc2ff'); S.col = '#9fc2ff'; S.drift = 1;

  // 1. 팩이 쿵 하고 내려와요
  const top = D('hf a', o.art()), bot = D('hf b', o.art()), pk = h('button', { type: 'button', class: 'fx-pk', 'aria-label': '팩 열기' }, D('glow'), top, bot, D('seam')), tip = h('p', { class: 'tip' }, '팩을 눌러서 열어요'); mid.replaceChildren(D('pkw', pk, tip)); say('whoosh'); await nap(430);
  if (ok()) { say('boom', 0.6); shake(1); const [a, b] = C(); F.ring(a, b, '#9fc2ff', 420); F.burst(a, b + 120, ['#9fc2ff', '#ffffff'], 40, 420); }
  // 누를 때까지 기다려요. 오래 안 누르면 저절로 열려요
  if (!skip) { await new Promise((r) => { const q = setTimeout(done, 9000); function done() { clearTimeout(q); go = null; r(); } go = done; pk.onclick = done; const poll = setInterval(() => { if (!o.alive()) done(); if (!go) clearInterval(poll); }, 400); }); }
  if (!o.alive()) return F.stop(); if (!skip) { pk.onclick = null; pk.classList.add('ch'); tip.remove(); w.classList.add('dark'); }

  // 2. 빛이 모이면서 색이 바뀌어요. 색이 많이 바뀔수록 좋은 선수예요
  const steps = [['#9fc2ff', 1]]; if (tb >= 2) steps.push(['#ffd23f', 2]); if (tb >= 3) steps.push([col, 3.2]);
  for (let i = 0; i < steps.length && ok(); i++) { const [c, n] = steps[i]; S.col = c; S.charge = n; w.style.setProperty('--t', c); pk.dataset.n = i + 1; say('charge', i); if (i) { const [a, b] = C(); F.ring(a, b, c, 360, 16); F.burst(a, b, [c, '#ffffff'], 34, 480, { g: 0 }); flash(0.28, c); } await nap(i === steps.length - 1 ? 1000 : 780); }
  S.charge = 0; w.style.setProperty('--t', col); S.col = col;
  // 3. 찢어지면서 터져요
  if (ok()) { pk.classList.add('rip'); say('rip'); say('boom', 1); shake(2); const [a, b] = C(); flash(big ? 1 : 0.7, big ? '#ffffff' : col); F.ring(a, b, col, 900, 44); F.ring(a, b, '#ffffff', 560, 20); F.burst(a, b, [col, '#ffffff', '#ffd23f'], big ? 190 : 100, big ? 1050 : 760); w.classList.add('burst'); await nap(620); }
  if (!o.alive()) return F.stop(); mid.replaceChildren();

  // 4. 에픽부터는 선수가 직접 걸어 나와요
  let halt = null; if (big && ok()) {
    w.classList.remove('burst'); w.classList.add('show'); const ready = o.walk(wk, () => { if (!ok()) return; say('boom', 1); say('fanfare'); shake(2); flash(0.55); S.flame = 1.6; const [a, b] = C(); F.ring(a, b, col, 1000, 40); F.confetti([col, '#ffffff', '#ffd23f']); setTimeout(() => { S.flame = 0.7; S.works = 1; }, 900); w.classList.add('hit'); mid.replaceChildren(D('who', D('aura'), o.card(o.best, { cls: 'xl' })), D('nm', h('i', null, o.tierName), h('b', null, o.name))); });
    S.lampCol = '#dfeaff'; for (let i = 1; i <= 6 && ok(); i++) { S.lamps = i / 6; if (i % 2) say('lamp'); await nap(150); }
    const cue = async (cls, el, i) => { if (!ok()) return; S.lampCol = i === 2 ? col : '#dfeaff'; mid.replaceChildren(D('cue ' + cls, D('bar'), el)); say('whoosh'); say('boom', 0.35 + i * 0.15); shake(1); const [a, b] = C(); F.burst(a, b, [col, '#ffffff'], 40 + i * 20, 700, { g: 60 }); F.ring(a, b, col, 620, 18); await nap(1080); };
    if (ok()) { const f = D('bgf'); f.append(o.flag()); veil.replaceChildren(f); } await cue('fg', D('wave', o.flag()), 0); await cue('ps', h('b', null, ...[...o.pos].map((c, i) => h('span', { style: `animation-delay:${i * 0.07}s` }, c))), 1); await cue('cb', h('b', null, o.club), 2);
    if (ok()) { mid.replaceChildren(); veil.replaceChildren(); S.lamps = 0; S.drift = 0; say('heart'); await nap(760); } // 잠깐 깜깜해졌다가
    const st = await ready; halt = st && st.stop; if (ok() && st) { S.lamps = 1; S.lampCol = col; S.lampA = 0.65; S.drift = 1.4; S.flameCol = ['#ff7a1a', '#ffd23f', col]; S.flame = 0.35; wk.classList.add('on'); say('roar'); st.go(); await nap(6900); } else if (ok()) { mid.replaceChildren(D('who mid', D('aura'), o.card(o.best, { cls: 'xl' }))); F.confetti([col, '#ffffff', '#ffd23f']); say('fanfare'); await nap(2200); }
  }
  if (halt) halt(); if (!o.alive()) return F.stop();

  // 5. 카드를 한 장씩 뒤집어요. 제일 좋은 카드가 마지막이에요
  S.flame = S.works = 0; S.lamps = big ? 1 : 0; S.lampA = 0.4; S.drift = 1; const jump = skip; skip = false; w.className = 'fx-rev all'; const L = [...o.got].sort((a, b) => o.rate(a) - o.rate(b)), nw = L.filter((c) => c.nw).length, foot = h('div', { class: 'row' }), ti = h('h2', null, '카드를 눌러서 뒤집어요'); let left = L.length;
  const cells = L.map((c, i) => { const f = o.card(c, { tag: c.nw ? 'NEW' : '', f: () => o.detail(c) }), q = D(`fl t-${o.key(c)}${o.tier(c) >= 3 ? ' hot' : ''}`, D('ra'), D('in', h('button', { type: 'button', class: 'bk', 'aria-label': '카드 뒤집기', onclick: () => flip(q) }, h('em', null, '11'), D('sh')), f)); f.tabIndex = -1; q.style.setProperty('--c', o.col(c)); q.style.animationDelay = i * 0.07 + 's'; q.c = c; q.f = f; return q; });
  function flip(q, fast) { if (q.on) return; q.on = true; left--; q.classList.remove('wait'); q.classList.add('on'); q.f.tabIndex = 0; const t = o.tier(q.c); if (!fast) { say('flip', t); const b = q.getBoundingClientRect(), z = cv.getBoundingClientRect(), a = b.left - z.left + b.width / 2, e = b.top - z.top + b.height / 2; F.burst(a, e, [o.col(q.c), '#ffffff'], [10, 16, 34, 90, 150][t] || 10, 300 + t * 130); if (t >= 2) F.ring(a, e, o.col(q.c), 90 + t * 70, 12); if (t >= 3) { shake(1); say('boom', 0.7); F.confetti([o.col(q.c), '#ffffff', '#ffd23f'], 70); } } if (!left) end(); }
  function end() { ti.textContent = nw ? `새 선수 ${nw}명!` : '선수 도착!'; sk.remove(); foot.replaceChildren(...o.foot()); foot.classList.add('on'); }
  sk.onclick = () => { skip = true; wake(); }; sk.textContent = '모두 뒤집기'; w.replaceChildren(D('ray'), cv, D('ct', ti, D('gr', ...cells), foot), sk); if (jump || quiet) { for (const q of cells) flip(q, true); if (jump) return; }
  await nap(650 + L.length * 70); for (const q of cells) { if (!o.alive()) return F.stop(); if (q.on) continue; if (o.tier(q.c) >= 3 && ok()) { q.classList.add('wait'); say('heart'); await nap(850); } if (!o.alive()) return F.stop(); flip(q, skip); await nap(330); }
}
