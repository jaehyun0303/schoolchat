/* 신념의 체스말 — 말 그림과, 답한 말의 색이 바뀌는 장면. 그림은 faith_c(청자), faith_b(검정), faith_g(초록): 가로 5 × 세로 2, 한 칸 260×320 */
const W = 260, H = 320, still = matchMedia('(prefers-reduced-motion: reduce)'), sheets = {};
const sheet = (c) => (sheets[c] = sheets[c] || new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete sheets[c]; no(new Error('그림을 못 받았어요')); }; i.src = `/pop/faith_${c}.webp`; }));
async function art(i, c) { const s = await sheet(c), cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(s, i % 5 * W, (i / 5 | 0) * H, W, H, 0, 0, W, H); return cv; }
export function piece(cv, i, c) { cv.width = W; cv.height = H; art(i, c).then((a) => cv.getContext('2d').drawImage(a, 0, 0)); return cv; }
// 색이 바뀌는 장면. 초록은 물이 차오르며 물들고 물방울이 튀어요. 검정은 재가 되어 가라앉듯 물들어요. 끝나면 풀리는 약속을 돌려줘요
export async function turn(cv, i, c) {
  const from = await art(i, 'c'), to = await art(i, c), P = 90, w = cv.width = W + P * 2, h = cv.height = H + P, g = cv.getContext('2d'), off = document.createElement('canvas'), wet = c === 'g', T = still.matches ? 0.01 : 2.2;
  off.width = w; off.height = h; const o = off.getContext('2d');
  const D = Array.from({ length: wet ? 110 : 60 }, (_, k) => ({ a: -Math.PI * (0.12 + 0.76 * Math.random()), v: 150 + Math.random() * 270, r: 2 + Math.random() * 6, low: wet && k % 2, x: (Math.random() - 0.5) * (wet && k % 2 ? 170 : 90), t: wet ? (k % 2 ? 0.02 + Math.random() * 0.75 : 0.95 + Math.random() * 0.35) : k / 60 * 1.3 }));
  await new Promise((done) => { let t0 = 0; const step = (now) => {
    if (!cv.isConnected) return done(); t0 = t0 || now; const t = Math.min(T, (now - t0) / 1000), k = Math.min(1, t / 1.25 / (T < 1 ? 0.001 : 1)), e = k * k * (3 - 2 * k), y = h - 12 - e * (H + 14); g.clearRect(0, 0, w, h);
    if (wet) { const q = t - 0.05; const pool = Math.min(1, q * 2.5) * Math.min(1, (T - t) * 2 + 0.35); if (q > 0) { const L = g.createRadialGradient(w / 2, 0, 10, w / 2, 0, 170); L.addColorStop(0, `rgba(170,255,245,${0.75 * pool})`); L.addColorStop(0.7, `rgba(40,170,180,${0.5 * pool})`); L.addColorStop(1, 'rgba(20,110,140,0)'); g.save(); g.translate(0, h - 24); g.scale(1, 0.14); g.fillStyle = L; g.beginPath(); g.arc(w / 2, 0, 170, 0, 7); g.fill(); g.restore(); }
      for (let r = 0; r < 6; r++) { const z = q * 0.85 - r * 0.2; if (z <= 0 || z > 1) continue; g.strokeStyle = `rgba(190,255,250,${(1 - z) * 0.95})`; g.lineWidth = 6 * (1 - z) + 1.5; g.beginPath(); g.ellipse(w / 2, h - 22, 40 + z * 130, 9 + z * 24 - (z > 0.6 ? (z - 0.6) * 12 : 0), 0, 0, 7); g.stroke(); } }
    // 말은 따로 그려서 올려요. 그래야 뒤에 고인 물이 지워지지 않아요
    o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w, h); o.drawImage(from, P, P); o.save(); o.beginPath(); o.moveTo(0, h); for (let x = 0; x <= w; x += 8) o.lineTo(x, y + (wet ? Math.sin(x * 0.07 + t * 11) * 7 * (1 - k) + Math.sin(x * 0.031 - t * 7) * 5 : Math.sin(x * 0.9) * 5 + Math.sin(x * 0.37 + 2) * 7)); o.lineTo(w, h); o.closePath(); o.clip(); o.clearRect(0, 0, w, h); o.drawImage(to, P, P);
    if (wet && k < 1) { o.globalCompositeOperation = 'source-atop'; o.fillStyle = 'rgba(110,235,255,.42)'; o.fillRect(0, 0, w, h); } o.restore(); g.drawImage(off, 0, 0);
    for (const d of D) { const s = t - d.t; if (s <= 0 || s > 1.1) continue; const f = 1 - s / 1.1; if (wet) { const x = w / 2 + d.x + Math.cos(d.a) * d.v * s, q = (d.low ? h - 26 : P + 70) + Math.sin(d.a) * d.v * s + 420 * s * s; g.fillStyle = `rgba(150,245,250,${f})`; g.beginPath(); g.ellipse(x, q, d.r * 0.75, d.r * 1.25, 0, 0, 7); g.fill(); g.fillStyle = `rgba(255,255,255,${f * 0.9})`; g.beginPath(); g.arc(x - d.r * 0.2, q - d.r * 0.4, d.r * 0.3, 0, 7); g.fill(); } else { g.fillStyle = `rgba(${d.r > 5 ? '190,184,215' : '28,26,38'},${f * 0.85})`; const x = w / 2 + d.x + Math.sin(s * 3 + d.v) * 26 * s, q = h - 12 - d.t / 1.3 * H - s * 70; g.fillRect(x, q, d.r, d.r); } }
    if (t < T) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
}
