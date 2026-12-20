'use strict';
/* 🏁 디톡 레이서 R (DTalk Racer Reality) — 코스·차·기록 검사를 서버와 브라우저가 똑같이 써요.
   코스는 씨앗(seed) 숫자로 만들어서, 누가 열어도 똑같은 산길 고개가 나와요. */
(function (root) {
  const STEP = 2; // 중심선 점 사이 거리(m)
  const HALF = 5; // 도로 반폭(m) — 2차선 10m
  const MAX_SPEED = 80; // 기록 검사에 쓰는 최고 속도(m/s, 288km/h)

  // 같은 씨앗이면 늘 같은 순서로 나오는 난수
  function rng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const COURSES = [
    { id: 'p12', name: '연습 고개', sub: '12굽이 · 짧게 몸풀기', corners: 12, seed: 1207, sky: 'day' },
    { id: 'c99', name: '99굽이 챌린지', sub: '99굽이 산길 고개 · 랭킹 도전', corners: 99, seed: 9999, sky: 'dusk' }
  ];

  // 차: 실제 차 이름·모양은 쓰지 않고 디톡 레이서 R만의 차로 만들었어요
  //  power 엔진 출력(W), top 최고 속도(m/s), grip 앞 타이어, rear 뒤 타이어(작으면 잘 흘러요), drive 구동 방식
  const CARS = [
    { id: 'swan', name: '스완 S2', desc: '가볍고 앞이 잘 들어가는 후륜 쿠페. 드리프트 연습에 딱 좋아요.', drive: 'RWD', mass: 1050, power: 118000, top: 60, grip: 1.04, rear: 0.97, steer: 1.05, color: 0xE8E9EE, spoiler: false, wb: 2.45 },
    { id: 'volt', name: '볼트 GT', desc: '사륜구동 터보 세단. 잘 안 미끄러지고 코너를 빠져나갈 때 힘이 좋아요.', drive: 'AWD', mass: 1380, power: 165000, top: 65, grip: 1.1, rear: 1.06, steer: 0.94, color: 0x2D5BD6, spoiler: true, wb: 2.62 },
    { id: 'atlas', name: '아틀라스 R', desc: '힘센 후륜 머신. 최고 속도가 제일 빠르지만 뒤가 쉽게 흘러서 다루기 어려워요.', drive: 'RWD', mass: 1260, power: 205000, top: 71, grip: 1.07, rear: 0.96, steer: 0.97, color: 0xD63A2D, spoiler: true, wb: 2.55 }
  ];
  const PAINTS = [0xE8E9EE, 0x1E1F24, 0xD63A2D, 0x2D5BD6, 0xF2C230, 0x2FA36B, 0xF07A1F, 0x9B5DE5];
  const carOf = (id) => CARS.find((c) => c.id === id) || CARS[0];
  const courseOf = (id) => COURSES.find((c) => c.id === id) || null;

  // ----- 코스 만들기 -----
  // 진행 방향(heading)을 북쪽 기준 ±75° 안에서만 바꿔서, 길이 계속 앞으로 나아가고 자기 자신과 겹치지 않아요.
  // 굽이마다: 직선 → 커브(반지름이 작을수록 급한 굽이, 헤어핀은 120° 넘게 꺾여요)
  const LIM = 1.3;
  function build(c) {
    const r = rng(c.seed);
    const X = [], Y = [], Z = [], H = [], K = [], CI = [];
    let x = 0, y = 0, z = 0, h = 0, s = 0;
    const corners = [];
    const push = (k, ci) => { X.push(x); Y.push(y); Z.push(z); H.push(h); K.push(k); CI.push(ci); };
    const climb = () => 0.045 + 0.03 * Math.sin(s / 230) + 0.02 * Math.sin(s / 71 + 1.3); // 오르막 4~9%
    const straight = (len, ci) => { const n = Math.round(len / STEP); for (let i = 0; i < n; i++) { x += Math.sin(h) * STEP; z += Math.cos(h) * STEP; s += STEP; y += climb() * STEP; push(0, ci); } };
    push(0, -1);
    straight(70, -1);
    for (let k = 0; k < c.corners; k++) {
      // 다음 방향: 지금 방향과 35° 이상 다르게, 범위 안에서
      let nh = 0;
      for (let t = 0; t < 30; t++) { nh = (r() * 2 - 1) * LIM; if (Math.abs(nh - h) > 0.62) break; }
      const ang = nh - h, dir = Math.sign(ang), mag = Math.abs(ang);
      const hair = mag > 1.9, tight = r();
      const radius = hair ? 13 + r() * 9 : mag > 1.2 ? 20 + tight * 26 : 30 + tight * 60;
      straight(28 + r() * (hair ? 60 : 95), k - 0.5);
      const i0 = X.length;
      const n = Math.max(3, Math.round((mag * radius) / STEP)), dh = ang / n, kk = dh / STEP;
      for (let i = 0; i < n; i++) {
        h += dh / 2; x += Math.sin(h) * STEP; z += Math.cos(h) * STEP; h += dh / 2; s += STEP;
        y += climb() * STEP * (hair ? 0.6 : 1); push(kk, k);
      }
      corners.push({ k, i0, i1: X.length - 1, dir, ang: mag, radius, sev: sevOf(radius, mag) });
    }
    straight(110, c.corners);
    const N = X.length;
    return { id: c.id, def: c, N, X, Y, Z, H, K, CI, corners, half: HALF, len: (N - 1) * STEP, finishI: N - 30, startI: 6 };
  }
  // 페이스노트 숫자: 1(아주 급함) ~ 6(완만), 0 = 헤어핀
  function sevOf(radius, mag) {
    if (mag > 1.9 || radius < 18) return 0;
    return radius < 26 ? 1 : radius < 34 ? 2 : radius < 44 ? 3 : radius < 58 ? 4 : radius < 75 ? 5 : 6;
  }
  const cache = {};
  const track = (id) => { const c = courseOf(id); return c ? cache[id] || (cache[id] = build(c)) : null; };

  // 가장 가까운 중심선 점. lat: 왼쪽 +, 오른쪽 - (진행 방향 기준)
  function nearest(T, x, z, hint, range) {
    let best = -1, bd = Infinity;
    const lo = hint == null ? 0 : Math.max(0, hint - (range || 40)), hi = hint == null ? T.N - 1 : Math.min(T.N - 1, hint + (range || 40));
    for (let i = lo; i <= hi; i++) { const dx = x - T.X[i], dz = z - T.Z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
    const h = T.H[best], lat = (x - T.X[best]) * Math.cos(h) - (z - T.Z[best]) * Math.sin(h);
    return { i: best, lat, d: Math.sqrt(bd) };
  }

  // ----- 기록 검사 (서버) -----
  // ghost: 0.1초마다 [x×10, z×10, 방향×100]. 시간·속도·도로 밖·지름길·결승선을 확인해요
  const GHOST_DT = 100;
  function checkRun(courseId, ms, ghost) {
    const T = track(courseId);
    if (!T) return '없는 코스예요.';
    if (!Array.isArray(ghost) || ghost.length < 30 || ghost.length > 30000) return '기록이 이상해요.';
    if (!Number.isFinite(ms) || ms < (T.len / MAX_SPEED) * 1000) return '기록이 너무 빨라요.';
    if (Math.abs(ghost.length * GHOST_DT - ms) > 1500) return '시간이 맞지 않아요.';
    let idx = T.startI, px = null, pz = null, maxI = idx;
    for (const g of ghost) {
      if (!Array.isArray(g) || g.length !== 3 || !g.every(Number.isFinite)) return '기록이 이상해요.';
      const x = g[0] / 10, z = g[1] / 10;
      if (px !== null && Math.hypot(x - px, z - pz) > MAX_SPEED * (GHOST_DT / 1000) * 1.25 + 0.6) return '너무 빨리 움직였어요.';
      const n = nearest(T, x, z, idx, 45);
      if (Math.abs(n.lat) > HALF + 1.5) return '도로 밖으로 나갔어요.';
      if (n.i - maxI > 40) return '지름길이 감지됐어요.';
      idx = n.i; maxI = Math.max(maxI, idx); px = x; pz = z;
    }
    if (maxI < T.finishI) return '결승선을 지나지 않았어요.';
    return null;
  }
  const fmt = (ms) => { if (ms == null) return '-'; const t = Math.max(0, ms) / 1000, m = Math.floor(t / 60); return `${m}:${(t % 60).toFixed(3).padStart(6, '0')}`; };

  const api = { STEP, HALF, MAX_SPEED, GHOST_DT, COURSES, CARS, PAINTS, carOf, courseOf, track, nearest, checkRun, fmt, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RRMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
