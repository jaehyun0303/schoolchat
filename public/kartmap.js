'use strict';
// "디톡 레이서" 트랙과 규칙 — 서버(순위·바퀴·속도 검사)와 브라우저(그리기·주행)가 같이 써요.
// 단위는 미터. y는 위쪽, 카트는 yaw 각도로 (sin yaw, cos yaw) 방향을 봐요.
(function (root) {
  const STEP = 2; // 중심선 점 사이 거리(m)

  // 직각 모서리를 반지름 r의 둥근 모서리로 (도시 트랙)
  function rounded(c, r) {
    const out = [], n = c.length;
    for (let i = 0; i < n; i++) {
      const p = c[(i - 1 + n) % n], q = c[i], nx = c[(i + 1) % n];
      const a = [p[0] - q[0], p[1] - q[1]], b = [nx[0] - q[0], nx[1] - q[1]];
      const la = Math.hypot(...a), lb = Math.hypot(...b);
      const s = [q[0] + (a[0] / la) * r, q[1] + (a[1] / la) * r], e = [q[0] + (b[0] / lb) * r, q[1] + (b[1] / lb) * r];
      for (let k = 0; k <= 4; k++) { const t = k / 4, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * q[0] + t * t * e[0], u * u * s[1] + 2 * u * t * q[1] + t * t * e[1], 0]); }
      // 다음 모서리까지 곧은 길도 비슷한 간격으로 점을 찍어야 곡선이 튀지 않아요
      const n2 = c[(i + 2) % n], b2 = [nx[0] - n2[0], nx[1] - n2[1]], l2 = Math.hypot(...b2);
      const s2 = [nx[0] - (b[0] / lb) * r, nx[1] - (b[1] / lb) * r], seg = Math.hypot(s2[0] - e[0], s2[1] - e[1]), m = Math.floor(seg / 14);
      for (let k = 1; k < m; k++) out.push([e[0] + ((s2[0] - e[0]) * k) / m, e[1] + ((s2[1] - e[1]) * k) / m, 0]);
      void l2;
    }
    return out;
  }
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
    },
    {
      id: 'beach', name: '해변 드라이브', icon: '🏖️', laps: 3, w: 18, bank: true,
      theme: { sky: '#7FD6FF', fog: '#CFF0FF', ground: '#F3DFA2', ground2: '#EAD08C', road: '#6A6E7C', wall: '#FFFFFF', wall2: '#FF8A5B', night: false, deco: 'palm' },
      pts: [[0, 0, 0], [0, 90, 1], [-20, 140, 2], [10, 182, 3], [60, 186, 2], [92, 150, 1], [132, 160, 0], [172, 192, 1], [212, 170, 2], [216, 120, 2], [186, 80, 1], [202, 30, 0], [190, -30, 1], [140, -62, 2], [80, -50, 1], [40, -72, 0], [6, -50, 0]]
    },
    {
      id: 'snow', name: '눈꽃 마을 고개', icon: '❄️', laps: 3, w: 16, bank: true,
      theme: { sky: '#CFE3F5', fog: '#E8F1FA', ground: '#F4F8FC', ground2: '#E6EEF6', road: '#5C6577', wall: '#5AC8FA', wall2: '#FFFFFF', night: false, deco: 'pine' },
      pts: [[0, 0, 0], [0, 80, 3], [30, 112, 6], [72, 100, 9], [84, 60, 11], [124, 44, 13], [162, 70, 15], [166, 120, 16], [132, 152, 14], [150, 192, 12], [202, 192, 10], [232, 150, 8], [226, 90, 6], [232, 30, 4], [200, -20, 2], [140, -42, 1], [80, -30, 0], [30, -42, 0]]
    },
    {
      id: 'desert', name: '사막 협곡', icon: '🌵', laps: 3, w: 18, bank: true,
      theme: { sky: '#FFD9A0', fog: '#FFE6C2', ground: '#E0A15E', ground2: '#D4944F', road: '#6E5E55', wall: '#FFFFFF', wall2: '#C8553D', night: false, deco: 'cactus' },
      pts: [[0, 0, 0], [0, 120, 4], [40, 200, 8], [110, 222, 4], [160, 182, 0], [152, 122, 0], [202, 90, 4], [262, 122, 8], [302, 80, 6], [292, 10, 2], [242, -30, 0], [172, -20, 3], [122, -62, 5], [52, -62, 2]]
    },
    {
      id: 'city', name: '네온 시티', icon: '🌃', laps: 3, w: 16,
      theme: { sky: '#0B0F2A', fog: '#141A44', ground: '#1A1F3A', ground2: '#161B33', road: '#2E3242', wall: '#FF4FD8', wall2: '#33E1FF', night: true, deco: 'neon' },
      scale: 1, start: 0.1, pts: rounded([[0, -60], [0, 150], [90, 150], [90, 70], [180, 70], [180, 200], [280, 200], [280, -60]], 30)
    },
    {
      id: 'forest', name: '숲속 롤러코스터', icon: '🌲', laps: 2, w: 16,
      theme: { sky: '#BDE8C4', fog: '#D7F0DA', ground: '#3F8F4E', ground2: '#378246', road: '#5B5F6B', wall: '#8A5A3C', wall2: '#F5C518', night: false, deco: 'tree' },
      pts: [[0, 0, 0], [0, 100, 8], [-30, 170, 16], [20, 230, 22], [90, 222, 14], [110, 160, 6], [170, 150, 2], [220, 190, 8], [280, 170, 14], [290, 100, 10], [250, 50, 4], [280, -10, 0], [230, -70, 4], [150, -80, 10], [90, -40, 6], [40, -70, 2]]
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
    if (def.start) { const k = Math.round(def.start * N); S.push(...S.splice(0, k)); } // 출발선을 곧은 길로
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
    const T = { def, S, N, len: N * STEP, half, boxes, tubeR: half + 3 };
    return Object.assign(T, gimmicks(T));
  }

  // ----- 맵 장치: 가속 패드 · 점프 패드 · 하이퍼루프 -----
  // 트랙 모양을 보고 알맞은 자리를 자동으로 골라요. 계산이 늘 같아서 서버와 모든 사람 화면에서 자리가 똑같아요.
  function gimmicks(T) {
    const { S, N, half, boxes, tubeR } = T, W = (i) => ((i % N) + N) % N;
    const bend = (i) => { const d = S[W(i + 5)].yaw - S[W(i - 5)].yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) / (10 * STEP); }; // 1m에 휘는 각도
    const B = S.map((_, i) => bend(i)), sumB = (i, n) => { let m = 0; for (let k = 0; k < n; k++) m = Math.max(m, B[W(i + k)]); return m; };
    const rows = [...new Set(boxes.map((b) => b.i))], gap = (i, n, j) => { const d = W(j - i); return d <= n ? 0 : Math.min(d - n, N - d); }; // 구간 [i, i+n]과 j 사이
    const clear = (i, n, m) => i >= 14 && i + n <= N - 30 && rows.every((q) => gap(i, n, q) >= m);
    // 하이퍼루프: 가장 덜 휘고, 다른 길과 겹치지 않는 곳 (약 120m)
    const LN = 60; let loop = null, best = 1e9;
    for (let i = 40; i + LN <= N - 30; i += 3) {
      if (!clear(i, LN, 8)) continue;
      const b = sumB(i, LN); if (b > 1 / 26 || b >= best - 1e-6) continue;
      let ok = true;
      for (let k = 0; k <= LN && ok; k += 6) { const a = S[W(i + k)]; for (let j = 0; j < N; j += 4) if (gap(i, LN, j) > 14 && Math.hypot(S[j].x - a.x, S[j].z - a.z) < tubeR * 2 + 4) { ok = false; break; } }
      if (ok) { best = b; loop = { i, n: LN }; }
    }
    const pads = [], far = (i, n, m) => (!loop || (gap(i, n, loop.i) >= m && gap(i, n, loop.i + loop.n) >= m && !(i >= loop.i && i <= loop.i + loop.n))) && pads.every((q) => gap(i, n, q.i) >= 26);
    const pick = (n, run, m) => { let at = -1, b0 = 1e9; for (let i = 14; i < N - 30 - run; i += 2) { if (!clear(i, run, 5) || !far(i, run, m)) continue; const b = sumB(i, run); if (b < b0 - 1e-6) { b0 = b; at = i; } } return at; };
    for (let k = 0; k < 2; k++) { const i = pick(3, 24, 6); if (i >= 0) pads.push({ t: 'jump', i, n: 3, lat: 0, w: half * 0.9 }); } // 착지할 곧은 길이 있는 곳
    for (let k = 0; k < 4; k++) { const i = pick(3, 8, 8); if (i >= 0) pads.push({ t: 'boost', i, n: 3, lat: (k % 2 ? 1 : -1) * half * 0.45, w: 4 }); }
    pads.sort((a, b) => a.i - b.i); pads.forEach((q, k) => { q.id = k; });
    return { pads, loop };
  }
  // 하이퍼루프 안 바닥은 둥글어요. 옆으로 갈수록 h만큼 올라가고 roll만큼 기울어요 (입구와 출구에서는 서서히)
  function tube(T, fi, lat) {
    const L = T.loop; if (!L) return null;
    const d = (((fi - L.i) % T.N) + T.N) % T.N; if (d > L.n) return null;
    let e = Math.min(1, d / 8, (L.n - d) / 8); e = e * e * (3 - 2 * e);
    const R = T.tubeR, q = Math.max(-0.95, Math.min(0.95, lat / R));
    return { e, h: (R - R * Math.sqrt(1 - q * q)) * e, roll: -Math.asin(q) * e, d };
  }
  // 이 자리에 있는 패드
  const padAt = (T, i, lat) => T.pads.find((q) => { const d = (((i - q.i) % T.N) + T.N) % T.N; return d < q.n && Math.abs(lat - q.lat) < q.w / 2 + 0.6; }) || null;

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
  // 숫자는 '디톡 레이서 게임 디자인 참고서' 기준이에요. (m/s, 초)
  const PHYS = {
    max: 31, reverse: 9, brake: 28, drag: 0.5,
    accel: 12.6,           // 0 → 최고 속도까지 약 3초
    boost: 31 * 1.35,      // 부스터: 최고 속도 +35%
    inst: 31 * 1.15,       // 순간 부스터: +15%
    start: 31 * 1.3,       // 출발 부스터: +30%
    turn: 1.75,            // 그냥 꺾을 때 도는 힘 (급커브는 드리프트가 필요해요)
    snap: 0.13,            // 드리프트를 시작하면 바로 빠지는 각도(rad) — 크면 '확 꺾이는' 느낌
    maxSlip: 0.6,          // 드리프트 최대 각도 (약 34도)
    slipRate: 1.5, counterRate: 4.0, releaseRate: 1.4,
    driftTurn: 1.9,        // 미끄러지면서 길이 휘는 힘
    driftDrag: 0.08,       // 드리프트 중 1초마다 최고 속도의 8%씩 느려져요
    gaugeRate: 0.35,       // 1초 미끄러질 때 (지금 속도/최고 속도) × 35% 차요
    comboGauge: 1.5,       // 숏 드리프트 뒤 0.5초 안에 풀 드리프트 → 게이지가 1.5배 빨리 차요
    comboGap: 0.5, shortDrift: 0.35,
    boostTime: 2.5,        // 부스터 2.5초 (연달아 쓰면 시간이 더해져요)
    boostStack: 5,         // 부스터 시간이 쌓일 수 있는 최대치
    instTime: 0.6, instWindow: 0.5, instComboAdd: 0.1, instComboMax: 0.8,
    startTime: 1.5,        // 출발 부스터 최대 1.5초 (타이밍이 어긋날수록 짧아요)
    wallLoss: 0.4,         // 벽에 부딪히면 지금 속도의 40%를 잃어요 (정면일수록 더)
    catchItem: 0.1, catchSpeed: 0.05, catchGap: 160, // 1등과 멀수록 최고 속도가 조금 올라가요
    draftNeed: 1.1, draftTime: 1.0,
    padTime: 1.0,          // 가속 패드: 1초 동안 +30%
    jumpV: 10, gravity: 23, landTime: 0.45, // 점프 패드: 약 0.9초 날고, 내리면 살짝 빨라져요
    loop: 31 * 1.45,       // 하이퍼루프 안에서의 속도 (+45%)
    kartR: 1.15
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

  // ----- 카트 -----
  // 카트마다 성격이 달라요. 한쪽이 좋으면 다른 쪽이 아쉬워요(장단점). 차이는 몇 % 정도라 실력이 더 중요해요.
  //  spd 최고 속도·부스터 속도, acc 가속, turn 핸들, gauge 게이지 차는 속도,
  //  boost 부스터 지속 시간, weight 몸싸움(무거울수록 부딪혀도 덜 밀리고 상대를 더 밀어내요),
  //  drift 드리프트 성격(1보다 크면 날카롭게 확 꺾이고 금방 펴져요, 작으면 묵직하게 천천히 돌고 길게 미끄러져요)
  // price: { coin } 레이스로 버는 코인, { gem } 젬(유료 재화). need: 살 수 있는 최소 RP(티어)
  const KARTS = [
    { id: 'basic', cls: 'speed', name: '디톡 기본 카트', desc: '처음 받는 카트. 모든 게 보통이라 연습하기 좋아요.', price: null, tint: null, flame: 0x66ccff,
      spd: 1, acc: 1, turn: 1, gauge: 1, weight: 1, drift: 1 },
    { id: 'bolt', cls: 'speed', name: '번개 스쿠터', desc: '가볍고 출발이 빨라요. 대신 몸싸움에 약해서 잘 튕겨 나가요.', price: { coin: 1500 }, tint: 0xFFD23F, flame: 0xFFE066,
      spd: 1.01, acc: 1.06, turn: 1.02, gauge: 1, weight: 0.78, drift: 1.12 },
    { id: 'drift', cls: 'speed', name: '드리프트 킹', desc: '드리프트가 아주 날카롭게 꺾이고 게이지가 빨리 차요. 최고 속도는 보통.', price: { coin: 3000 }, tint: 0x3DDC97, flame: 0x7CFFB2,
      spd: 1, acc: 1.01, turn: 1.05, gauge: 1.07, weight: 0.9, drift: 1.28 },
    { id: 'comet', cls: 'speed', name: '혜성', desc: '직선에서 제일 빨라요. 드리프트는 묵직해서 일찍 꺾어야 해요.', price: { coin: 6000 }, tint: 0x5B8CFF, flame: 0x9DB8FF,
      spd: 1.04, acc: 1.01, turn: 0.97, gauge: 1.01, weight: 1.05, drift: 0.86 },
    { id: 'thunder', cls: 'hybrid', abil: { fast: 0.2 }, name: '썬더 R', desc: '몸싸움 최강 탱크. 부딪히면 상대를 밀어내요. 가속과 드리프트는 둔해요. 골드부터.', price: { coin: 12000 }, need: 1300, tint: 0xFF7A1A, flame: 0xFFB26B,
      spd: 1.03, acc: 0.98, turn: 0.99, gauge: 1.03, weight: 1.4, drift: 0.8 },
    { id: 'legend', cls: 'hybrid', abil: { more: 0.1 }, name: '레전드', desc: '빈틈없는 올라운더. 코인으로 살 수 있는 카트 중 제일 좋아요. 다이아부터.', price: { coin: 25000 }, need: 1750, tint: 0xE8E8F0, flame: 0xFFFFFF,
      spd: 1.04, acc: 1.04, turn: 1.03, gauge: 1.04, boost: 1.03, weight: 1.12, drift: 1.05 },
    { id: 'nova', cls: 'speed', name: '노바 ✨', desc: '무지개 불꽃. 날렵한 드리프트와 빠른 게이지, 대신 가벼워서 몸싸움은 약해요.', price: { gem: 300 }, tint: 0xFF5FD2, flame: 'rainbow',
      spd: 1.03, acc: 1.04, turn: 1.04, gauge: 1.06, boost: 1.04, weight: 0.85, drift: 1.2 },
    { id: 'phantom', cls: 'speed', name: '팬텀 👑', desc: '최고의 카트. 속도·가속·게이지·부스터가 모두 제일 높고 몸싸움도 강해요. 드리프트는 살짝 날카로워요.', price: { gem: 600 }, tint: 0x7B3FFF, flame: 0xB57BFF, glow: true,
      spd: 1.06, acc: 1.06, turn: 1.05, gauge: 1.08, boost: 1.08, weight: 1.25, drift: 1.08 },
    // ----- 뽑기로 얻는 카트 (rar: R 희귀·E 영웅·L 전설·B 대장, g: 'n' 일반 뽑기·'boss' 대장 센터). 모양은 kart-shapes.js -----
    { id: 'dragon', cls: 'speed', rar: 'B', g: 'boss', name: '적룡', desc: '붉은 용의 심장을 얹은 대장 카트. 부스터를 쓰면 불꽃 날개가 활짝 펴져요.', price: null, tint: 0xD3121F, flame: 0xFF7A1E,
      spd: 1.07, acc: 1.06, turn: 1.05, gauge: 1.1, boost: 1.1, weight: 1.3, drift: 1.1 },
    { id: 'swallow', cls: 'speed', rar: 'R', g: 'n', name: '제비 스프린터', desc: '가볍고 날렵한 뾰족코 카트. 급커브에서 확 꺾여요.', price: null, tint: 0x1FB6A8, flame: 0x7CF5E6,
      spd: 1.03, acc: 1.04, turn: 1.03, gauge: 1.03, boost: 1.02, weight: 0.82, drift: 1.18 },
    { id: 'breeze', cls: 'speed', rar: 'R', g: 'n', name: '하늬바람', desc: '바람을 가르는 유선형. 쭉 뻗은 길을 좋아해요.', price: null, tint: 0x58C4F6, flame: 0xBDEBFF,
      spd: 1.04, acc: 1.02, turn: 1.01, gauge: 1.03, boost: 1.02, weight: 0.95, drift: 1 },
    { id: 'cheetah', cls: 'speed', rar: 'R', g: 'n', name: '치타 러너', desc: '출발이 정말 빨라요. 부딪힌 뒤에도 금방 다시 달려요.', price: null, tint: 0xF2A93B, flame: 0xFFD27A,
      spd: 1.03, acc: 1.07, turn: 1.02, gauge: 1.02, boost: 1, weight: 0.9, drift: 1.1 },
    { id: 'arrow', cls: 'speed', rar: 'E', g: 'n', name: '은빛 화살', desc: '길고 낮은 은색 몸체. 게이지가 빨리 차요.', price: null, tint: 0xC9D3E2, flame: 0x8FD0FF,
      spd: 1.05, acc: 1.03, turn: 1.02, gauge: 1.05, boost: 1.04, weight: 0.95, drift: 1.08 },
    { id: 'shark', cls: 'speed', rar: 'E', g: 'n', name: '청새리', desc: '등지느러미로 길을 가르는 묵직한 스피드 카트.', price: null, tint: 0x1D4FA8, flame: 0x4AD8FF,
      spd: 1.05, acc: 1.03, turn: 1.02, gauge: 1.04, boost: 1.05, weight: 1.2, drift: 0.92 },
    { id: 'meteor', cls: 'speed', rar: 'L', g: 'n', name: '유성우', desc: '별똥별 꼬리를 단 카트. 드리프트와 게이지가 모두 뛰어나요.', price: null, tint: 0x5B2BE0, flame: 0xC79BFF,
      spd: 1.06, acc: 1.05, turn: 1.04, gauge: 1.07, boost: 1.07, weight: 1, drift: 1.15 },
    { id: 'eclipse', cls: 'speed', rar: 'L', g: 'n', name: '일식', desc: '검은 몸에 불타는 고리. 부스터가 가장 길어요.', price: null, tint: 0x17181F, flame: 0xFF9A2E,
      spd: 1.06, acc: 1.04, turn: 1.04, gauge: 1.08, boost: 1.09, weight: 1.2, drift: 1 },
    { id: 'bee', cls: 'item', rar: 'R', g: 'n', name: '꿀벌 배달부', desc: '붕붕! 아이템을 하나 더 물어 오는 부지런한 꿀벌.', price: null, tint: 0xFFC81E, flame: 0xFFE98A,
      spd: 1.01, acc: 1.03, turn: 1.02, gauge: 1, boost: 1, weight: 0.85, drift: 1.1, abil: { start: ['banana'], more: 0.15 } },
    { id: 'turtle', cls: 'item', rar: 'R', g: 'n', name: '거북 대장', desc: '단단한 등딱지로 공격을 튕겨 내요.', price: null, tint: 0x3E9E4F, flame: 0x9DFFA8,
      spd: 1.0, acc: 1, turn: 1, gauge: 1, boost: 1, weight: 1.35, drift: 0.9, abil: { start: ['shield'], def: { all: 0.15 } } },
    { id: 'octo', cls: 'item', rar: 'R', g: 'n', name: '먹물 문어', desc: '바나나 대신 먹물을 뿜어요. 먹물은 나한테 안 통해요.', price: null, tint: 0xD9468F, flame: 0xFF9AD0,
      spd: 1.01, acc: 1.01, turn: 1.03, gauge: 1, boost: 1, weight: 1, drift: 1.05, abil: { conv: [['banana', 'ink', 0.5]], def: { ink: 1 } } },
    { id: 'snow', cls: 'item', rar: 'R', g: 'n', name: '눈사람 썰매', desc: '맞아도 툭툭 털고 금방 일어나요.', price: null, tint: 0xEAF4FF, flame: 0xA8E4FF,
      spd: 1.01, acc: 1.02, turn: 1, gauge: 1, boost: 1, weight: 1.1, drift: 0.85, abil: { fast: 0.4 } },
    { id: 'pirate', cls: 'item', rar: 'E', g: 'n', name: '해적 선장', desc: '아이템을 세 개까지 실어요. 출발할 때 미사일도 하나!', price: null, tint: 0x7A4326, flame: 0xFFB35A,
      spd: 1.02, acc: 1.02, turn: 1.01, gauge: 1.01, boost: 1, weight: 1.2, drift: 0.95, abil: { slots: 3, start: ['missile'] } },
    { id: 'pumpkin', cls: 'item', rar: 'E', g: 'n', name: '호박 마차', desc: '열 번 중 세 번은 아이템이 두 개씩 나와요.', price: null, tint: 0xF07A1C, flame: 0xB6FF5A,
      spd: 1.02, acc: 1.02, turn: 1.02, gauge: 1.01, boost: 1, weight: 1.05, drift: 1, abil: { more: 0.3, start: ['water'] } },
    { id: 'alchemy', cls: 'item', rar: 'E', g: 'n', name: '연금술사', desc: '바나나를 미사일로, 먹물을 번개로 바꿔요.', price: null, tint: 0x2F9E8F, flame: 0x7CFFD0,
      spd: 1.02, acc: 1.02, turn: 1.02, gauge: 1.01, boost: 1, weight: 0.95, drift: 1.08, abil: { conv: [['banana', 'missile', 0.5], ['ink', 'zap', 0.3]] } },
    { id: 'thief', cls: 'item', rar: 'L', g: 'n', name: '괴도 실크햇', desc: '아이템을 먹을 때 앞사람 것을 슬쩍! 미사일도 잘 피해요.', price: null, tint: 0x2A2440, flame: 0xE7C35A,
      spd: 1.03, acc: 1.03, turn: 1.03, gauge: 1.02, boost: 1, weight: 0.95, drift: 1.15, abil: { slots: 3, steal: 0.35, def: { flip: 0.3 } } },
    { id: 'storm', cls: 'item', rar: 'L', g: 'n', name: '먹구름 대장', desc: '바나나가 번개로 변하기도 해요. 번개는 나한테 안 통해요.', price: null, tint: 0x4A5878, flame: 0xFFF27A,
      spd: 1.03, acc: 1.02, turn: 1.02, gauge: 1.02, boost: 1, weight: 1.15, drift: 1, abil: { slots: 3, conv: [['banana', 'zap', 0.3]], def: { zap: 1 } } },
    { id: 'crab', cls: 'hybrid', rar: 'R', g: 'n', name: '붉은 집게', desc: '바나나를 밟아도 안 미끄러져요.', price: null, tint: 0xE8452C, flame: 0xFFA07A,
      spd: 1.02, acc: 1.03, turn: 1.03, gauge: 1.02, boost: 1.01, weight: 1.15, drift: 1.05, abil: { def: { spin: 1 } } },
    { id: 'mint', cls: 'hybrid', rar: 'R', g: 'n', name: '박하 로켓', desc: '아이템 부스터가 더 오래 가요.', price: null, tint: 0x7BE8C4, flame: 0xD8FFF2,
      spd: 1.03, acc: 1.03, turn: 1.01, gauge: 1.02, boost: 1.02, weight: 0.9, drift: 1.05, abil: { long: 1.2 } },
    { id: 'owl', cls: 'hybrid', rar: 'R', g: 'n', name: '밤부엉이', desc: '물풍선 절반은 휙 피해요.', price: null, tint: 0x6A4FA0, flame: 0xCDB5FF,
      spd: 1.02, acc: 1.03, turn: 1.03, gauge: 1.03, boost: 1.01, weight: 0.95, drift: 1.12, abil: { def: { trap: 0.5 } } },
    { id: 'wolf', cls: 'hybrid', rar: 'E', g: 'n', name: '은빛 늑대', desc: '미사일 절반을 뿌리쳐요. 달리기도 빨라요.', price: null, tint: 0x8FA3BF, flame: 0x9BE1FF,
      spd: 1.04, acc: 1.04, turn: 1.03, gauge: 1.04, boost: 1.03, weight: 1.05, drift: 1.1, abil: { def: { flip: 0.5 } } },
    { id: 'mecha', cls: 'hybrid', rar: 'E', g: 'n', name: '철갑 로봇', desc: '방어막을 켠 채 출발하고, 맞아도 빨리 일어나요.', price: null, tint: 0x3F7BE0, flame: 0x7FE9FF,
      spd: 1.03, acc: 1.03, turn: 1.02, gauge: 1.03, boost: 1.03, weight: 1.4, drift: 0.88, abil: { start: ['shield'], fast: 0.25 } },
    { id: 'stag', cls: 'hybrid', rar: 'E', g: 'n', name: '달빛 사슴', desc: '아이템 부스터가 길고, 가끔 아이템을 하나 더 얻어요.', price: null, tint: 0x2FA7A0, flame: 0xC9FFF6,
      spd: 1.04, acc: 1.03, turn: 1.04, gauge: 1.04, boost: 1.03, weight: 0.98, drift: 1.15, abil: { long: 1.25, more: 0.1 } },
    { id: 'tiger', cls: 'hybrid', rar: 'L', g: 'n', name: '백호', desc: '아이템 세 칸! 나를 맞힌 상대에게 되갚아 줘요.', price: null, tint: 0xF3F5FA, flame: 0x6FC8FF,
      spd: 1.05, acc: 1.05, turn: 1.04, gauge: 1.05, boost: 1.05, weight: 1.2, drift: 1.1, abil: { slots: 3, back: 0.3 } },
    { id: 'raven', cls: 'hybrid', rar: 'L', g: 'n', name: '폭풍 까마귀', desc: '모든 공격을 가끔 피하고, 앞사람 아이템을 낚아채요.', price: null, tint: 0x23263A, flame: 0x8B7BFF,
      spd: 1.05, acc: 1.04, turn: 1.05, gauge: 1.05, boost: 1.04, weight: 0.95, drift: 1.18, abil: { steal: 0.2, def: { all: 0.15 } } }
  ];
  // ----- 카트 종류와 아이템전 능력 -----
  // abil: slots 아이템 칸, start 들고 출발하는 아이템, conv [바뀔 것, 바뀐 것, 확률], def 막을 확률(맞는 종류별·all), fast 빨리 일어나기,
  //       more 아이템을 하나 더 얻을 확률, steal 앞사람 아이템을 가져올 확률, back 나를 맞힌 상대를 되갚을 확률, long 아이템 부스터 길이
  const CLS = { speed: { name: '스피드', icon: '⚡', c: '#39b6ff', desc: '스피드전에 강해요' }, item: { name: '아이템', icon: '🎁', c: '#ffb02e', desc: '아이템전 특별 능력' }, hybrid: { name: '하이브리드', icon: '🔷', c: '#b478ff', desc: '능력도 있고 빠르기도 해요' } };
  const EFF = { spin: '바나나', trap: '물풍선', flip: '미사일', zap: '번개', ink: '먹물' };
  const abilOf = (id) => kartOf(id).abil || {};
  const defOf = (id, eff) => { const d = abilOf(id).def; return d ? Math.max(d[eff] || 0, d.all || 0) : 0; };
  const slotsOf = (id) => abilOf(id).slots || 2;
  const conv = (id, it, rnd) => { for (const [a, b, p] of abilOf(id).conv || []) if (a === it && (rnd || Math.random)() < p) return b; return it; };
  function abilText(id) {
    const a = abilOf(id), o = [], P = (v) => `${Math.round(v * 100)}%`, I = (k) => `${ITEMS[k].icon} ${ITEMS[k].name}`;
    if (a.slots) o.push(`아이템 칸 ${a.slots}개`);
    if (a.start) o.push(`${a.start.map(I).join(', ')} 들고 출발`);
    for (const [x, y, p] of a.conv || []) o.push(`${I(x)} → ${I(y)} ${P(p)}`);
    if (a.more) o.push(`아이템 하나 더 ${P(a.more)}`);
    if (a.steal) o.push(`앞사람 아이템 가져오기 ${P(a.steal)}`);
    for (const k in a.def || {}) o.push(k === 'all' ? `모든 공격 막기 ${P(a.def[k])}` : a.def[k] >= 1 ? `${EFF[k]} 안 통함` : `${EFF[k]} 막기 ${P(a.def[k])}`);
    if (a.back) o.push(`맞으면 되갚기 ${P(a.back)}`);
    if (a.fast) o.push(`${P(a.fast)} 빨리 일어나기`);
    if (a.long) o.push(`아이템 부스터 ${P(a.long - 1)} 길게`);
    return o;
  }
  // 화면에 보여 줄 말
  const driftWord = (v) => (v >= 1.25 ? '아주 날카로움' : v >= 1.15 ? '날카로움' : v >= 1.06 ? '약간 날카로움' : v > 0.95 ? '보통' : v > 0.89 ? '약간 묵직함' : v > 0.83 ? '묵직함' : '아주 묵직함');
  const weightWord = (v) => (v >= 1.3 ? '아주 강함' : v >= 1.1 ? '강함' : v > 0.92 ? '보통' : v > 0.82 ? '약함' : '아주 약함');
  const kartOf = (id) => KARTS.find((k) => k.id === id) || KARTS[0];
  const physCache = {};
  function physFor(id) {
    const k = kartOf(id);
    if (physCache[k.id]) return physCache[k.id];
    return (physCache[k.id] = Object.assign({}, PHYS, {
      max: PHYS.max * k.spd, boost: PHYS.boost * k.spd, inst: PHYS.inst * k.spd, start: PHYS.start * k.spd, loop: PHYS.loop * k.spd, accel: PHYS.accel * k.acc,
      turn: PHYS.turn * k.turn, driftTurn: PHYS.driftTurn * k.turn, gaugeRate: PHYS.gaugeRate * k.gauge,
      // 날카로운 카트: 확 꺾이고(snap·slipRate↑) 금방 펴져요(release·counter↑). 묵직한 카트: 천천히 돌고 오래 미끄러져요
      snap: PHYS.snap * k.drift, slipRate: PHYS.slipRate * k.drift, counterRate: PHYS.counterRate * k.drift,
      releaseRate: PHYS.releaseRate * k.drift, maxSlip: PHYS.maxSlip * (0.82 + 0.18 * k.drift),
      driftDrag: PHYS.driftDrag * (1.25 - 0.25 * k.drift), boostTime: PHYS.boostTime * (k.boost || 1), weight: k.weight
    }));
  }
  // ----- 카트 꾸미기 (모양만 바뀌어요) -----
  // slot: paint 몸체 색, wheel 휠 커버, sticker 스티커, flame 부스터 불꽃 색
  const DECOS = [
    { id: 'p_red', slot: 'paint', name: '불꽃 빨강', v: 0xE5484D, price: { coin: 400 } },
    { id: 'p_orange', slot: 'paint', name: '귤 주황', v: 0xF97316, price: { coin: 400 } },
    { id: 'p_lemon', slot: 'paint', name: '레몬 노랑', v: 0xF5D63D, price: { coin: 400 } },
    { id: 'p_mint', slot: 'paint', name: '민트', v: 0x3DDCB4, price: { coin: 400 } },
    { id: 'p_sky', slot: 'paint', name: '하늘', v: 0x5AB8FF, price: { coin: 400 } },
    { id: 'p_navy', slot: 'paint', name: '밤하늘 남색', v: 0x2A3A8C, price: { coin: 600 } },
    { id: 'p_pink', slot: 'paint', name: '벚꽃 분홍', v: 0xFF8FC8, price: { coin: 600 } },
    { id: 'p_black', slot: 'paint', name: '매트 블랙', v: 0x24262E, price: { coin: 800 } },
    { id: 'p_white', slot: 'paint', name: '눈꽃 화이트', v: 0xF2F4F8, price: { coin: 800 } },
    { id: 'p_gold', slot: 'paint', name: '반짝 황금', v: 0xF5C518, glow: true, price: { gem: 80 } },
    { id: 'w_chrome', slot: 'wheel', name: '크롬 휠', v: 0xDDE3EE, price: { coin: 500 } },
    { id: 'w_red', slot: 'wheel', name: '레드 휠', v: 0xE5484D, price: { coin: 500 } },
    { id: 'w_pink', slot: 'wheel', name: '핑크 휠', v: 0xFF8FC8, price: { coin: 500 } },
    { id: 'w_gold', slot: 'wheel', name: '골드 휠', v: 0xF5C518, price: { coin: 1200 } },
    { id: 'w_neon', slot: 'wheel', name: '네온 휠', v: 0x22D3EE, glow: true, price: { gem: 50 } },
    { id: 's_star', slot: 'sticker', name: '별', v: '⭐', price: { coin: 300 } },
    { id: 's_fire', slot: 'sticker', name: '불꽃', v: '🔥', price: { coin: 300 } },
    { id: 's_bolt', slot: 'sticker', name: '번개', v: '⚡', price: { coin: 300 } },
    { id: 's_heart', slot: 'sticker', name: '하트', v: '💖', price: { coin: 300 } },
    { id: 's_clover', slot: 'sticker', name: '네잎클로버', v: '🍀', price: { coin: 300 } },
    { id: 's_music', slot: 'sticker', name: '음표', v: '🎵', price: { coin: 300 } },
    { id: 's_tiger', slot: 'sticker', name: '호랑이', v: '🐯', price: { coin: 500 } },
    { id: 's_crown', slot: 'sticker', name: '왕관', v: '👑', price: { gem: 40 } },
    { id: 'f_red', slot: 'flame', name: '빨간 불꽃', v: 0xFF4D4D, price: { coin: 600 } },
    { id: 'f_green', slot: 'flame', name: '초록 불꽃', v: 0x4DFF88, price: { coin: 600 } },
    { id: 'f_purple', slot: 'flame', name: '보라 불꽃', v: 0xB57BFF, price: { coin: 600 } },
    { id: 'f_gold', slot: 'flame', name: '황금 불꽃', v: 0xFFD34D, price: { coin: 1000 } },
    { id: 'f_rainbow', slot: 'flame', name: '무지개 불꽃', v: 'rainbow', price: { gem: 120 } },
    // 적룡 센터에서만 나와요
    { id: 'p_dragon', slot: 'paint', name: '용비늘 진홍', v: 0xB30F1E, glow: true, price: null, g: 'boss' },
    { id: 'w_dragon', slot: 'wheel', name: '용염 휠', v: 0xFF6A1F, glow: true, price: null, g: 'boss' },
    { id: 's_dragon', slot: 'sticker', name: '용 문장', v: '🐉', price: null, g: 'boss' },
    { id: 'f_dragon', slot: 'flame', name: '용의 숨결', v: 0xFF4A12, price: null, g: 'boss' }
  ];
  // ----- 펫(땅에서 따라와요)과 플라잉펫(카트 위에 떠서 따라와요) -----
  // 효과는 아주 작아요. 랭킹전에서는 성능 효과(block·start·inst·boost)가 꺼지고, 코인 보너스(coin)만 남아요.
  //  block: 아이템전에서 공격을 막을 확률, coin: 레이스 코인 보너스, start/inst/boost: 출발·순간·부스터 시간 +초
  const PETS = [
    { id: 'puppy', slot: 'pet', name: '강아지 콩이', icon: '🐶', desc: '아이템전에서 공격을 10% 확률로 막아 줘요.', eff: { block: 0.1 }, price: { coin: 2000 }, c: 0xE8B57A },
    { id: 'cat', slot: 'pet', name: '고양이 나비', icon: '🐱', desc: '아이템전에서 공격을 12% 확률로 막아 줘요.', eff: { block: 0.12 }, price: { coin: 4000 }, c: 0x9A9FB0 },
    { id: 'hamster', slot: 'pet', name: '햄스터 도토리', icon: '🐹', desc: '레이스 코인 보상이 15% 늘어요.', eff: { coin: 0.15 }, price: { coin: 3000 }, c: 0xF2C48D },
    { id: 'dino', slot: 'pet', name: '아기 공룡 뿌뿌', icon: '🦖', desc: '최고의 펫. 공격을 15% 확률로 막고, 코인도 10% 더 받아요.', eff: { block: 0.15, coin: 0.1 }, price: { gem: 200 }, c: 0x5FCF6A },
    { id: 'star', slot: 'fly', name: '꼬마 별', icon: '⭐', desc: '출발 부스터가 0.1초 길어져요.', eff: { start: 0.1 }, price: { coin: 2500 }, c: 0xFFD34D },
    { id: 'plane', slot: 'fly', name: '종이비행기', icon: '✈️', desc: '순간 부스터가 0.05초 길어져요.', eff: { inst: 0.05 }, price: { coin: 3500 }, c: 0xF4F6FB },
    { id: 'cloud', slot: 'fly', name: '아기 구름', icon: '☁️', desc: '부스터가 0.1초 길어져요.', eff: { boost: 0.1 }, price: { coin: 5000 }, c: 0xFFFFFF },
    { id: 'owl', slot: 'fly', name: '황금 부엉이', icon: '🦉', desc: '최고의 플라잉펫. 부스터 0.15초 + 출발 부스터 0.1초 길어지고, 코인도 20% 더 받아요.', eff: { boost: 0.15, start: 0.1, coin: 0.2 }, price: { gem: 250 }, c: 0xF5C518 },
    { id: 'dragonet', slot: 'pet', name: '아기 적룡', icon: '🐲', desc: '공격을 15% 확률로 막고, 코인도 15% 더 받아요.', eff: { block: 0.15, coin: 0.15 }, price: null, g: 'boss', c: 0xD8232E },
    { id: 'orb', slot: 'fly', name: '불꽃 여의주', icon: '🔮', desc: '부스터 0.15초 + 순간 부스터 0.05초 길어지고, 코인도 15% 더 받아요.', eff: { boost: 0.15, inst: 0.05, coin: 0.15 }, price: null, g: 'boss', c: 0xFF6A2A }
  ];
  const SLOTS = ['paint', 'wheel', 'sticker', 'flame', 'pet', 'fly'];
  const shopItem = (id) => DECOS.find((d) => d.id === id) || PETS.find((d) => d.id === id) || null;
  // 서버·화면에서 같이 쓰는 '겉모습' — 모르는 값은 버려요
  function lookOf(raw) {
    if (typeof raw === 'string') raw = { kart: raw };
    raw = raw || {};
    const out = { kart: kartOf(raw.kart).id };
    for (const sl of SLOTS) { const it = shopItem(raw[sl]); if (it && it.slot === sl) out[sl] = it.id; }
    return out;
  }
  // 펫·플라잉펫 효과 합계 (ranked면 성능 효과는 빼요)
  function petEff(look, ranked) {
    const e = { block: 0, coin: 0, start: 0, inst: 0, boost: 0 };
    for (const sl of ['pet', 'fly']) { const it = look && shopItem(look[sl]); if (it) for (const k in it.eff) e[k] += it.eff[k]; }
    if (ranked) { e.block = 0; e.start = 0; e.inst = 0; e.boost = 0; }
    return e;
  }


  const TIERS = [
    { id: 'bronze', name: '브론즈', icon: '🥉', rp: 0, c: '#B8743A' }, { id: 'silver', name: '실버', icon: '🥈', rp: 1100, c: '#7C8CA3' },
    { id: 'gold', name: '골드', icon: '🥇', rp: 1300, c: '#D99A06' }, { id: 'platinum', name: '플래티넘', icon: '💠', rp: 1500, c: '#0FA595' }, { id: 'diamond', name: '다이아', icon: '💎', rp: 1750, c: '#3B82F6' },
    { id: 'omega', name: '오메가', icon: '🔱', rp: 2000, c: '#E0356F' }, { id: 'master', name: '마스터', icon: '👑', rp: 2300, c: '#9333EA' }
  ];
  const PLACE = 5, PLACE_MAX = 1499, PLACE_ZERO = 1099, PLACE_WIN = [0, 0, 0, 1200, 1320, 1400]; // 배치전 판 수, 배치전으로 갈 수 있는 가장 높은 점수(골드), 한 번도 못 이긴 사람의 가장 높은 점수(브론즈), 배치전에서 이긴 판 수마다 적어도 받는 점수(4승부터 골드)
  const tierOf = (rp) => { let t = TIERS[0]; for (const x of TIERS) if (rp >= x.rp) t = x; return t; };
  // 다음 랭크까지: { t 지금, n 다음(없으면 null), p 0~1, left 남은 RP }
  const tierBar = (rp) => { const t = tierOf(rp), n = TIERS[TIERS.indexOf(t) + 1] || null, a = t.rp || 700; return { t, n, p: n ? Math.max(0.02, Math.min(1, (rp - a) / (n.rp - a))) : 1, left: n ? n.rp - rp : 0 }; };

  // ----- 팀전 -----
  const TEAMS = [{ name: '레드 팀', icon: '🔴', c: '#F0424B' }, { name: '블루 팀', icon: '🔵', c: '#2F7BFF' }];
  const PTS = [10, 8, 6, 5, 4, 3, 2, 1];
  const teamPts = (rank, fin) => (fin ? PTS[rank - 1] || 0 : 0); // 끝까지 달린 사람만 점수를 받아요
  // rows: [{ team, rank, fin }]. 두 팀 인원이 다르면 적은 쪽 인원수만큼, 점수가 높은 사람부터 더해요. 같으면 1등(제일 앞선 사람)이 있는 팀이 이겨요
  function teamScore(rows) {
    const t = [[], []];
    for (const r of rows) t[r.team ? 1 : 0].push(teamPts(r.rank, r.fin));
    const n = Math.min(t[0].length, t[1].length), score = t.map((a) => a.sort((x, y) => y - x).slice(0, n).reduce((x, y) => x + y, 0));
    const top = rows.slice().sort((a, b) => a.rank - b.rank)[0];
    return { score, win: score[0] === score[1] ? (top && top.team ? 1 : 0) : score[1] > score[0] ? 1 : 0 };
  }
  // ----- 레이서 레벨: 달린 판과 이긴 판으로 올라요 -----
  function levelOf(races, wins) {
    let xp = (races || 0) * 10 + (wins || 0) * 15, lv = 1, need = 30;
    while (xp >= need && lv < 99) { xp -= need; lv++; need = 30 + (lv - 1) * 12; }
    return { lv, xp, need, p: Math.min(1, xp / need) };
  }

  // 1등이 들어온 뒤 기다려 주는 시간: 1등 기록의 30% (20초~40초)
  const retireMs = (first) => Math.round(Math.max(20000, Math.min(40000, first * 0.3)));
  // 동그란 버튼들을 화면 안에 넣고 서로 안 겹치게 벌려요. L: [{x, y, r}] (제자리에서 바꿔요)
  function spread(L, W, H) {
    const box = (o) => { o.x = Math.max(o.r + 6, Math.min(W - o.r - 6, o.x)); o.y = Math.max(o.r + 6, Math.min(H - o.r - 6, o.y)); };
    L.forEach(box);
    for (let k = 0; k < 80; k++) {
      let hit = false;
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], need = a.r + b.r + 6; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= need - 0.5) continue;
        if (d < 1) { dx = 1; dy = 0; d = 1; }
        const m = (need - d) / 2; a.x -= dx / d * m; a.y -= dy / d * m; b.x += dx / d * m; b.y += dy / d * m; box(a); box(b); hit = true;
      }
      if (!hit) break;
    }
    return L;
  }

  const api = { retireMs, spread, TEAMS, teamPts, teamScore, levelOf, STEP, TRACKS, PHYS, KMH, ITEMS, COLORS, KARTS, TIERS, PLACE, PLACE_MAX, PLACE_ZERO, PLACE_WIN, tierBar, DECOS, PETS, SLOTS, shopItem, lookOf, petEff, kartOf, physFor, CLS, abilOf, defOf, slotsOf, conv, abilText, tierOf, driftWord, weightWord, track, nearest, at, tube, padAt, grid, wrap, rollItem };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KartMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
