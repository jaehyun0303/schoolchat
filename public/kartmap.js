'use strict';
// "디톡 레이서" 트랙과 규칙 — 서버(순위·바퀴·속도 검사)와 브라우저(그리기·주행)가 같이 써요.
// 단위는 미터. y는 위쪽, 카트는 yaw 각도로 (sin yaw, cos yaw) 방향을 봐요.
(function (root) {
  const STEP = 2; // 중심선 점 사이 거리(m)

  // 트랙: 닫힌 곡선의 조절점 [x, z, 높이]
  const TRACKS = [
    {
      id: 'yard', name: '운동장 한 바퀴', icon: '🌳', laps: 3, w: 18,
      theme: { sky: '#8FD3FF', fog: '#CBEBFF', ground: '#6CC36A', ground2: '#5DB25B', road: '#5A5F6E', wall: '#F2F3F7', wall2: '#E5484D', night: false, deco: 'tree' },
      pts: [[0, 0, 0], [0, 120, 0], [20, 170, 0], [70, 192, 0], [120, 172, 0], [142, 122, 0], [118, 82, 0], [150, 40, 0], [152, -30, 0], [122, -72, 0], [62, -84, 0], [12, -54, 0]]
    },
    {
      id: 'hall', name: '밤의 학교 순환도로', icon: '🌙', laps: 3, w: 16,
      theme: { sky: '#141A3A', fog: '#1C2450', ground: '#2B3A4A', ground2: '#263443', road: '#3B3F4E', wall: '#3B82F6', wall2: '#F5C518', night: true, deco: 'lamp' },
      pts: [[0, 0, 0], [0, 100, 0], [14, 142, 0], [56, 152, 0], [82, 122, 0], [72, 82, 0], [96, 50, 0], [142, 60, 0], [172, 102, 0], [214, 94, 0], [226, 40, 0], [204, -22, 0], [150, -54, 0], [92, -42, 0], [52, -74, 0], [10, -62, 0]]
    },
    {
      id: 'cloud', name: '구름 고가도로', icon: '☁️', laps: 2, w: 18,
      theme: { sky: '#FFC9DE', fog: '#FFE3EE', ground: '#FFFFFF', ground2: '#F4F1FF', road: '#6B6F86', wall: '#FFFFFF', wall2: '#8B5CF6', night: false, deco: 'cloud' },
      // 8자 모양: 가운데에서 위(고가)와 아래로 엇갈려 지나가요
      scale: 1, pts: Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * Math.PI * 2; return [230 * Math.sin(t), 300 * Math.sin(t) * Math.cos(t), 7 + 7 * Math.cos(t)]; })
    }
  ];

  // 닫힌 Catmull-Rom 곡선을 2m 간격 점으로 바꿔요
  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
  }
  function build(def) {
    const sc = def.scale || 1.3, P = def.pts.map((p) => [p[0] * sc, p[1] * sc, p[2]]), n = P.length, dense = [];
    for (let i = 0; i < n; i++) {
      const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n];
      for (let s = 0; s < 60; s++) dense.push(catmull(a, b, c, d, s / 60));
    }
    // 길이 따라 고르게 다시 뽑기
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const total = cum[cum.length - 1], N = Math.round(total / STEP), S = [];
    let j = 0;
    for (let i = 0; i < N; i++) {
      const want = (i / N) * total;
      while (cum[j + 1] < want) j++;
      const a = dense[j], b = dense[(j + 1) % dense.length], f = (want - cum[j]) / (cum[j + 1] - cum[j] || 1);
      S.push({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, y: a[2] + (b[2] - a[2]) * f });
    }
    for (let i = 0; i < N; i++) {
      const a = S[(i - 1 + N) % N], b = S[(i + 1) % N], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      S[i].tx = (b.x - a.x) / l; S[i].tz = (b.z - a.z) / l;
      S[i].rx = -S[i].tz; S[i].rz = S[i].tx; // 오른쪽 방향 (위에서 봤을 때 진행 방향의 오른쪽)
      S[i].yaw = Math.atan2(S[i].tx, S[i].tz);
      S[i].slope = (b.y - a.y) / l;
    }
    const half = def.w / 2;
    // 아이템 상자: 트랙 몇 군데에 가로로 한 줄씩
    const boxes = [];
    for (const f of [0.16, 0.46, 0.74]) {
      const i = Math.floor(f * N), s = S[i];
      for (const o of [-0.6, -0.2, 0.2, 0.6]) boxes.push({ id: boxes.length, i, x: s.x + s.rx * o * half, z: s.z + s.rz * o * half, y: s.y });
    }
    return { def, S, N, len: N * STEP, half, boxes };
  }

  const wrap = (d, N) => ((d % N) + N + N / 2) % N - N / 2;

  // (x, z)에서 가장 가까운 중심선 점 — hint 근처만 찾아서 헤어핀에서 옆 길로 튀지 않아요
  function nearest(T, x, z, hint, win) {
    const N = T.N;
    if (hint != null && hint >= 0) hint = ((Math.round(hint) % N) + N) % N;
    let best = -1, bd = Infinity;
    if (hint == null || hint < 0) { for (let i = 0; i < N; i++) { const s = T.S[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = i; } } }
    else {
      const w = win || 40;
      for (let k = -w; k <= w; k++) { const i = (hint + k + N) % N, s = T.S[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = i; } }
    }
    const s = T.S[best];
    const lat = (x - s.x) * s.rx + (z - s.z) * s.rz; // 오른쪽이 +
    return { i: best, d: Math.sqrt(bd), lat, s };
  }
  // 중심선 위 위치를 i(실수)와 옆 거리로 보간
  function at(T, fi, lat) {
    const N = T.N, i0 = ((Math.floor(fi) % N) + N) % N, i1 = (i0 + 1) % N, f = fi - Math.floor(fi);
    const a = T.S[i0], b = T.S[i1];
    const x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y = a.y + (b.y - a.y) * f;
    return { x: x + a.rx * (lat || 0), z: z + a.rz * (lat || 0), y, yaw: a.yaw, s: a };
  }
  // 출발 자리: 출발선 뒤로 두 줄
  function grid(T, k) {
    const back = 8 + Math.floor(k / 2) * 7, lat = (k % 2 ? 1 : -1) * T.half * 0.38;
    const fi = T.N - back / STEP;
    return Object.assign(at(T, fi, lat), { dist: -back / STEP });
  }

  // 주행 감각 (서버는 속도 검사에만 써요)
  const PHYS = {
    max: 31, reverse: 9, boost: 41, inst: 36.5, accel: 15, brake: 28, drag: 0.5,
    turn: 2.15, driftTurn: 1.3, grip: 11, driftGrip: 2.1, releaseGrip: 3.2, counterGrip: 7.5,
    gaugeRate: 0.016, boostTime: 1.35, instTime: 0.55, startTime: 1.1, instWindow: 0.42,
    kartR: 1.15, hop: 0.0
  };
  const KMH = 6.4; // 화면에 보이는 속도 = m/s × 6.4
  const ITEMS = {
    boost: { name: '부스터', icon: '🚀' }, banana: { name: '바나나', icon: '🍌' }, water: { name: '물풍선', icon: '💧' },
    missile: { name: '추적 미사일', icon: '🎯' }, shield: { name: '방어막', icon: '🛡️' }, ink: { name: '먹물', icon: '🦑' },
    zap: { name: '번개', icon: '⚡' }
  };
  // 순위가 낮을수록(r→1) 좋은 아이템이 잘 나와요
  function rollItem(r, rnd) {
    const w = {
      boost: 18 + 22 * r, banana: 26 - 16 * r, water: 18, missile: 4 + 18 * r, shield: 14 - 4 * r, ink: 6 + 6 * r, zap: r > 0.6 ? 6 * r : 0
    };
    if (r === 0) w.missile = 0;
    let t = 0; for (const k in w) t += w[k];
    let x = (rnd || Math.random)() * t;
    for (const k in w) { x -= w[k]; if (x <= 0) return k; }
    return 'boost';
  }
  const COLORS = [
    { name: '빨강', c: '#E5484D' }, { name: '파랑', c: '#3B82F6' }, { name: '초록', c: '#22A559' }, { name: '노랑', c: '#F5C518' },
    { name: '주황', c: '#F97316' }, { name: '분홍', c: '#F472B6' }, { name: '보라', c: '#8B5CF6' }, { name: '하늘', c: '#22D3EE' }
  ];
  const cache = {};
  const track = (k) => cache[k] || (cache[k] = build(TRACKS[k] || TRACKS[0]));

  const api = { STEP, TRACKS, PHYS, KMH, ITEMS, COLORS, track, nearest, at, grid, wrap, rollItem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KartMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
