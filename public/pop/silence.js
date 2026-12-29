/* 🌑 다음 배너 예고 — 잿빛 밤의 무덤 길을 말을 탄 그림자가 걸어가요.
   D-13부터 날마다 그림자는 왼쪽에서 오른쪽으로 가고, 하얀 달은 점점 검게 물들어요.
   getP() → { go, dark }: go는 그림자 자리(0 왼쪽 ~ 1 오른쪽 끝, D-1), dark는 달(0 하양 ~ 1 검정, D-Day). 화면을 나가면 스스로 멈춰요. */
const IMG = {}, load = (n) => IMG[n] || (IMG[n] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete IMG[n]; no(new Error(n)); }; i.src = `/pop/silence_${n}.webp`; }));
const N = 24, COL = 6, FOOT = 350 / 362, STEP = 101.5 / 362, CYC = 2.5; // 24장, 발이 닿는 높이, 한 바퀴에 걷는 거리(키의 몇 배), 한 바퀴 시간(초)
export async function silence(cv, getP, { low = false, calm = false } = {}) {
  const [sky, ground, moon, dark, rider] = await Promise.all(['sky', 'ground', 'moon', 'eclipse', 'rider'].map(load)), g = cv.getContext('2d');
  const cw = rider.width / COL, ch = rider.height / (N / COL); let W = 0, H = 0, D = 1, last = -1;
  const rnd = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
  // 안개 한 덩이를 미리 그려 두고 늘려 써요
  const fog = document.createElement('canvas'); fog.width = 256; fog.height = 64; { const f = fog.getContext('2d'); for (let i = 0; i < 26; i++) { const x = 40 + rnd(i) * 176, y = 22 + rnd(i + 50) * 20, r = 14 + rnd(i + 90) * 20, q = f.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(190,198,205,.16)'); q.addColorStop(1, 'rgba(190,198,205,0)'); f.fillStyle = q; f.fillRect(0, 0, 256, 64); } f.globalCompositeOperation = 'destination-in'; const m = f.createLinearGradient(0, 0, 0, 64); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(.5, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); f.fillStyle = m; f.fillRect(0, 0, 256, 64); }
  const mist = (t, y, h, v, a, n) => { g.globalAlpha = a; const w = H * 1.7; for (let i = 0; i < n; i++) { const span = W + w; g.drawImage(fog, ((t * v * H + rnd(i + y * 9) * span + i * span / n) % span + span) % span - w, H * (y + rnd(i + 7) * .05), w, H * h); } g.globalAlpha = 1; };
  function draw(t) {
    const o = getP(), in1 = (v) => Math.min(1, Math.max(0, v)), go = in1(o.go), p = in1(o.dark), day = 1 - p; g.setTransform(D, 0, 0, D, 0, 0);
    const s = Math.max(W / sky.width, H / sky.height); g.globalAlpha = 1; g.drawImage(sky, (W - sky.width * s) / 2, 0, sky.width * s, sky.height * s);
    // 달: 하얀 달 위에 검은 달이 날마다 조금씩 진해져요
    const r = Math.min(H * .3, W * .27), mx = W / 2, my = H * .35, br = 1 + (calm ? 0 : Math.sin(t * .9) * .03), glow = (R, c) => { const q = g.createRadialGradient(mx, my, r * .9, mx, my, R); q.addColorStop(0, c); q.addColorStop(1, 'rgba(225,232,240,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    glow(r * 2.9 * br, `rgba(225,232,240,${.1 + .34 * day})`); glow(r * 1.35 * br, `rgba(240,245,250,${.5 + .2 * p})`);
    g.drawImage(moon, mx - r, my - r, r * 2, r * 2); g.globalAlpha = p; g.drawImage(dark, mx - r, my - r, r * 2, r * 2); g.globalAlpha = 1;
    mist(t, .4, .3, .018, .3 + .45 * day, 4);
    // 땅: 걷는 만큼만 뒤로 흘러가서 발이 미끄러지지 않아요
    const gh = Math.max(H * .5, 120), gs = gh / ground.height, gw = ground.width * gs, gy = H - gh, rh = Math.min(H * .25, W * .3), walk = t / CYC * STEP * rh;
    for (let x = -(walk % gw); x < W; x += gw) g.drawImage(ground, x, gy, gw + .6, gh);
    { const q = g.createLinearGradient(0, gy, 0, H); q.addColorStop(0, `rgba(200,210,220,${.05 + .13 * day})`); q.addColorStop(.6, 'rgba(120,130,140,.04)'); q.addColorStop(1, 'rgba(4,5,8,.72)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = q; g.fillRect(0, gy + gh * .17, W, gh); g.globalCompositeOperation = 'source-over'; }
    // 말 탄 그림자
    const rw = rh * cw / ch, pad = W * .015, x = pad + (W - rw - pad * 2) * go, y = gy + gh * .215 - rh * FOOT, f = Math.floor(t / CYC * N) % N;
    { const sx = x + rw * .6, sy = gy + gh * .215; g.save(); g.translate(sx, sy); g.scale(1, .12); const q = g.createRadialGradient(0, 0, 0, 0, 0, rw * .42); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-rw, -rw, rw * 2, rw * 2); g.restore(); }
    g.drawImage(rider, f % COL * cw, (f / COL | 0) * ch, cw, ch, x, y, rw, rh);
    mist(t, .62, .26, -.05, .6, low ? 2 : 4); mist(t, .74, .3, -.085, .5, low ? 2 : 3);
    // 흩날리는 하얀 가루
    const n = low ? 26 : 70; g.fillStyle = '#eef3f8'; for (let i = 0; i < n; i++) { const v = .03 + rnd(i) * .07, px = W - ((t * v * H * 1.6 + rnd(i + 200) * W) % (W + 8)), py = ((rnd(i + 400) * H + t * v * H * .35) % H) + Math.sin(t * .8 + i) * 5, z = .6 + rnd(i + 600) * 1.5; g.globalAlpha = (.18 + .4 * rnd(i + 800)) * (.65 + .35 * Math.sin(t * 1.3 + i * 2)); g.beginPath(); g.arc(px, py, z, 0, 7); g.fill(); }
    // 달이 검어질수록 밤도 깊어져요
    g.globalAlpha = 1; const q = g.createRadialGradient(mx, H * .45, H * .3, mx, H * .5, Math.max(W, H) * .72); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${.35 + .4 * p})`); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  const fit = () => { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(low ? 1.25 : 2, devicePixelRatio || 1); if (w === W && h === H && d === D) return false; W = w; H = h; D = d; cv.width = Math.max(1, Math.round(w * d)); cv.height = Math.max(1, Math.round(h * d)); return true; };
  const loop = (ms) => { if (!cv.isConnected) return; requestAnimationFrame(loop); const ch = cv.clientWidth && fit(); if (!W || (calm && !ch && last >= 0) || (!ch && ms - last < (low ? 48 : 30))) return; last = ms; draw(calm ? 0 : ms / 1000); };
  requestAnimationFrame(loop);
}
