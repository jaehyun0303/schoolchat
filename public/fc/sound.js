// 디톡 일레븐: 소리 (파일 없이 만들어요) — 관중, 휘슬, 공 차는 소리, 골대, 함성
export function sound(vol = 1) {
  let A; try { A = new (window.AudioContext || window.webkitAudioContext)(); } catch { return { play() {}, crowd() {}, stop() {}, mute() {} }; }
  const out = A.createGain(); out.gain.value = vol * 0.7; const cmp = A.createDynamicsCompressor(); out.connect(cmp).connect(A.destination);
  const N = A.createBuffer(1, A.sampleRate * 4, A.sampleRate), d = N.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.96 + (Math.random() * 2 - 1) * 0.04 * 6; d[i] = l; }
  const loop = (f, q, g) => { const s = A.createBufferSource(); s.buffer = N; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4; const b = A.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const v = A.createGain(); v.gain.value = g; s.connect(b).connect(v).connect(out); s.start(0, Math.random() * 3); return v; };
  const c1 = loop(420, 0.6, 0.18), c2 = loop(900, 0.8, 0.07), c3 = loop(1700, 1.2, 0.0); let lv = 0.15;
  const env = (g, a, h, r, p) => { const t = A.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.setValueAtTime(p, t + a + h); g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + r); return t + a + h + r; };
  const tone = (f, a, h, r, p, type = 'sine', f2) => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.value = f; const e = env(g, a, h, r, p); if (f2) o.frequency.exponentialRampToValueAtTime(f2, e); o.connect(g).connect(out); o.start(); o.stop(e + 0.02); return o; };
  const nz = (f, q, a, h, r, p, type = 'bandpass') => { const s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = N; b.type = type; b.frequency.value = f; b.Q.value = q; const e = env(g, a, h, r, p); s.connect(b).connect(g).connect(out); s.start(0, Math.random() * 3); s.stop(e + 0.02); };
  const wh = (len) => { for (const f of [2750, 2910]) { const o = tone(f, 0.01, len, 0.06, 0.07, 'square'); const v = A.createOscillator(), vg = A.createGain(); v.frequency.value = 38; vg.gain.value = 130; v.connect(vg).connect(o.frequency); v.start(); v.stop(A.currentTime + len + 0.2); } };
  const P = {
    kick: (p = 0.5) => { tone(150 + p * 60, 0.002, 0.01, 0.1, 0.35 + p * 0.45, 'sine', 55); nz(1500 + p * 900, 0.8, 0.001, 0.005, 0.05, 0.25 + p * 0.5); }, trap: () => tone(120, 0.002, 0.005, 0.06, 0.14, 'sine', 70), bounce: (p = 0.3) => tone(110, 0.002, 0.005, 0.08, 0.1 + p * 0.03, 'sine', 60),
    post: () => { for (const f of [520, 1090, 1730]) tone(f, 0.002, 0.02, 0.7, 0.16, 'triangle'); }, net: () => nz(2600, 0.6, 0.01, 0.08, 0.35, 0.5), save: () => { nz(700, 0.8, 0.002, 0.02, 0.1, 0.8); tone(90, 0.002, 0.01, 0.12, 0.4, 'sine', 50); }, slide: () => nz(1100, 0.5, 0.03, 0.2, 0.35, 0.45), hit: () => tone(95, 0.002, 0.02, 0.12, 0.5, 'sine', 45),
    whistle: () => wh(0.28), whistle2: () => { wh(0.22); setTimeout(() => wh(0.6), 330); }, whistle3: () => { wh(0.25); setTimeout(() => wh(0.25), 380); setTimeout(() => wh(0.95), 760); }, roar: () => { nz(620, 0.5, 0.12, 2.6, 2.8, 1.7); nz(1300, 0.6, 0.2, 2.2, 2.4, 0.9); }, ooh: () => { nz(480, 0.9, 0.12, 0.35, 0.9, 1.1); nz(820, 1, 0.1, 0.3, 0.8, 0.5); }, boo: () => nz(260, 1.4, 0.2, 0.9, 1, 1.0),
    ui: () => tone(660, 0.004, 0.02, 0.08, 0.12, 'triangle', 880), tick: () => tone(1200, 0.002, 0.005, 0.03, 0.08, 'square')
  };
  return { play: (n, p) => { if (A.state === 'suspended') A.resume(); if (P[n]) P[n](p); }, crowd: (x) => { lv += (x - lv) * 0.05; c1.gain.value = 0.12 + lv * 0.32; c2.gain.value = 0.04 + lv * 0.2; c3.gain.value = Math.max(0, lv - 0.5) * 0.12; }, mute: (m) => { out.gain.value = m ? 0 : vol * 0.7; }, stop: () => { A.close().catch(() => {}); } };
}
