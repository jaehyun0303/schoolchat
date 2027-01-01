'use strict';
// 🏂 디톡 스노우 레이서 — 코스와 물리, 기술 점수, 로봇 (화면 없이도 돌아가서 시험할 수 있어요)
// 좌표: z는 내려가는 쪽, x는 옆(내려다볼 때 오른쪽이 -x), y는 높이. 길이는 미터, 시간은 초
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, PI = Math.PI;
  const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const DT = 1 / 60, G = 14, GHOST_DT = 0.2, MISS = 2000; // MISS: 기문을 놓치면 더해지는 시간(ms)
  // slope: 기본 기울기, wave: 완만해졌다 가팔라지는 정도, bend: [폭, 길이, 위상], kick: [z, x(가운데에서), 폭, 길이, 높이]
  const COURSES = [
    { id: 'dusk', name: '노을 능선', sub: '넓고 시원한 첫 코스', lv: 1, L: 1500, W: 17, seed: 11, slope: 0.27, wave: [[0.05, 410, 0.4], [0.03, 173, 2]], bend: [[26, 620, 0.3], [9, 270, 1.2]], roll: 0.5, gap: 52, off: 7, kick: [[330, 0, 9, 11, 2.3], [640, 5, 8, 11, 2.5], [930, -4, 9, 11, 2.6], [1230, 0, 12, 14, 3.5]] },
    { id: 'dawn', name: '아침 숲길', sub: '좁고 구불구불한 숲', lv: 2, L: 1700, W: 12.5, seed: 29, slope: 0.285, wave: [[0.06, 350, 1.1], [0.035, 140, 0.2]], bend: [[40, 520, 0], [14, 210, 0.7]], roll: 0.9, gap: 46, off: 6, kick: [[260, 2, 7, 9, 1.9], [560, -3, 7, 10, 2.2], [860, 3, 7, 10, 2.3], [1130, -2, 8, 11, 2.6], [1440, 0, 9, 12, 2.9]] },
    { id: 'night', name: '오로라 밤', sub: '가파른 밤 코스와 큰 점프대', lv: 3, L: 1900, W: 15, seed: 47, slope: 0.315, wave: [[0.06, 460, 0], [0.04, 190, 1.4]], bend: [[36, 560, 1], [12, 240, 2.2]], roll: 0.7, gap: 50, off: 7.5, kick: [[300, 0, 9, 11, 2.5], [600, 5, 8, 11, 2.7], [620, -5, 8, 11, 2.7], [960, 0, 10, 13, 3.3], [1290, -4, 8, 11, 2.8], [1630, 0, 13, 16, 4.2]] }
  ];
  const cache = new Map(), courseOf = (id) => COURSES.find((c) => c.id === id);
  function track(id) {
    if (cache.has(id)) return cache.get(id); const C = courseOf(id); if (!C) return null; const T = { C, L: C.L, W: C.W, id }, R = rng(C.seed), N = C.L + 400, Y = new Float64Array(N + 2), OFF = 120; // 출발선 뒤 120m부터 도착선 뒤 280m까지
    const sl = (z) => { let v = C.slope; for (const [a, p, q] of C.wave) v += a * Math.sin(z / p * 2 * PI + q); v *= 0.3 + 0.7 * ss(-16, 24, z); return v * (1 - 0.9 * ss(C.L + 10, C.L + 110, z)); };
    Y[0] = 0; for (let i = 1; i < N + 2; i++) Y[i] = Y[i - 1] - sl(i - OFF - 0.5); const y0 = Y[OFF]; for (let i = 0; i < N + 2; i++) Y[i] -= y0;
    T.base = (z) => { const u = clamp(z + OFF, 0, N), i = Math.floor(u), f = u - i; return Y[i] + (Y[i + 1] - Y[i]) * f; };
    const ease = (z) => ss(0, 90, z); T.cx = (z) => { let v = 0; for (const [a, p, q] of C.bend) v += a * (Math.sin(z / p * 2 * PI + q) - Math.sin(q)); return v * ease(z); };
    T.dir = (z) => Math.atan2(T.cx(z + 2) - T.cx(z - 2), 4); // 길이 향하는 쪽
    T.ramps = C.kick.map(([z, x, w, len, h]) => ({ z, x: T.cx(z) + x, w, len, h }));
    const rampY = (x, z) => { let v = 0; for (const r of T.ramps) { if (z < r.z - r.len || z > r.z) continue; const t = (z - r.z + r.len) / r.len, d = Math.abs(x - r.x) - r.w / 2; if (d > 1) continue; v = Math.max(v, r.h * Math.pow(t, 1.9) * (1 - ss(0, 1, d))); } return v; }; T.rampY = rampY;
    const wob = (x, z) => Math.sin(x * 0.11 + z * 0.07) * Math.sin(z * 0.041 - x * 0.05 + 1.3);
    // 눈밭 높이. 가운데는 잘 다져졌고, 가장자리로 가면 눈둑이 있고 숲 쪽으로 올라가요
    T.ground = (x, z) => { const d = Math.abs(x - T.cx(z)) - C.W, o = ss(-2, 6, d); return T.base(z) + wob(x, z) * C.roll * (0.35 + 0.9 * o) * ease(z) + (d > 0 ? 0.75 * ss(0, 2.2, d) * (1 - 0.35 * ss(2.2, 6, d)) + 0.055 * Math.pow(Math.max(0, d - 2), 1.45) : 0) + o * 0.22 * Math.sin(x * 0.9 + z * 0.35) * Math.sin(z * 0.62 - x * 0.3); };
    T.H = (x, z) => T.ground(x, z) + rampY(x, z);
    // 기문: 좌우로 번갈아. 점프대 바로 앞과 내려앉는 곳은 비워요
    T.gates = []; let side = R() < 0.5 ? 1 : -1, z = 90; while (z < C.L - 45) { const k = T.ramps.find((r) => z > r.z - r.len - 26 && z < r.z + 66); if (k) { z = k.z + 66; continue; } const o = side * (C.off * (0.65 + 0.35 * R())); T.gates.push({ i: T.gates.length, x: T.cx(z) + o, z, w: 7, side, c: side > 0 ? 0 : 1 }); side = -side; z += C.gap * (0.88 + 0.24 * R()); }
    // 나무: 길 밖에만. 가까운 줄은 드문드문, 안쪽은 빽빽하게
    T.trees = []; const occ = new Map(), cell = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4); const den = C.id === 'dawn' ? 1.35 : 1;
    for (let i = 0; i < C.L * 1.25 * den; i++) { const z = -70 + R() * (C.L + 260), s = R() < 0.5 ? 1 : -1, d = 4.5 + Math.pow(R(), 1.5) * 52, x = T.cx(z) + s * (C.W + d), cl = Math.sin(z * 0.045 + s * 2) + Math.sin(z * 0.019 + 1); if (cl < -1.1 && d < 24) continue; if (liftAt(s, d)) continue; const k = cell(x, z); if (occ.has(k)) continue; occ.set(k, 1); const big = 0.75 + R() * 0.65; T.trees.push({ x, z, s: big, r: 0.45 * big, k: Math.floor(R() * 4), a: R() * 6.28 }); }
    T.trees.sort((a, b) => a.z - b.z); T.bins = new Map(); for (const t of T.trees) { const k = Math.floor(t.z / 10); if (!T.bins.has(k)) T.bins.set(k, []); T.bins.get(k).push(t); }
    cache.set(id, T); return T;
  }
  // (리프트가 지나가는 자리는 나무를 비워요. 리프트는 항상 내려가면서 왼쪽)
  const LIFT = 11, liftAt = (s, d) => s > 0 && d > LIFT - 5 && d < LIFT + 5;

  // ---------- 보더 한 명 ----------
  const rider = (o = {}) => ({ x: 0, y: 0, z: 0, yaw: 0, va: 0, v: 0, vx: 0, vy: 0, vz: 0, edge: 0, air: 0, at: 0, spin: 0, sv: 0, flip: 0, fv: 0, grab: 0, gt: 0, sw: 0, charge: 0, down: 0, tuck: 0, brake: 0, boost: 0, gauge: 0.25, gi: 0, miss: 0, hit: 0, combo: 0, best: 0, pts: 0, fin: 0, k: 1, land: 0, off: 0, safe: 0, easy: true, ev: [], ...o });
  const put = (T, r, x, z = -4) => { r.x = x; r.z = z; r.y = T.H(x, z); r.yaw = r.va = 0; return r; };
  const near = (a, m) => Math.round(a / m) * m; // 가장 가까운 m의 배수
  const NAME = (o) => { const L = []; if (o.flip) L.push((Math.abs(o.flip) > 1 ? '더블 ' : '') + (o.flip > 0 ? '백플립' : '프런트플립')); if (o.spin) L.push(o.spin + ' 스핀'); if (o.grab) L.push('그랩'); return L.join(' + ') || (o.air > 1.1 ? '빅 에어' : ''); };
  function score(o) { return Math.round((o.spin / 180 * 120 + Math.abs(o.flip) * 340 + Math.min(2, o.grab) * 160 + Math.max(0, o.air - 0.5) * 90) * (o.clean ? 1.25 : 1) * (o.spin && o.flip ? 1.2 : 1) / 10) * 10; }
  // inp: { st: -1(왼쪽)~1(오른쪽), up, dn, jump, boost, grab }
  function step(T, r, inp, dt = DT) {
    const C = T.C, ev = r.ev; r.safe = Math.max(0, r.safe - dt); r.land = Math.max(0, r.land - dt); let { st = 0, up = 0, dn = 0, jump = 0, boost = 0, grab = 0 } = inp; if (r.fin) { st = clamp((T.dir(r.z) - r.yaw) * -2, -1, 1); up = jump = boost = grab = 0; dn = r.v > 1 ? 1 : 0; }
    const hx = (x, z) => T.H(x, z); const pz = r.z;
    if (r.down > 0) { // 넘어져서 미끄러지는 중
      r.down -= dt; r.v *= Math.exp(-dt * 2.1); r.x += Math.sin(r.va) * r.v * dt; r.z += Math.cos(r.va) * r.v * dt; const g = hx(r.x, r.z); if (r.y > g + 0.05) { r.vy -= G * dt; r.y = Math.max(g, r.y + r.vy * dt); } else { r.y = g; r.vy = 0; } r.air = 0; r.edge *= 0.9; r.tuck = r.brake = 0;
      if (r.down <= 0) { r.down = 0; r.yaw = r.va = T.dir(r.z); r.v = Math.max(r.v, 7); r.spin = r.flip = r.sv = r.fv = r.at = 0; r.safe = 1.2; const d = r.x - T.cx(r.z); if (Math.abs(d) > C.W) r.x = T.cx(r.z) + Math.sign(d) * (C.W - 1.5); r.y = hx(r.x, r.z); ev.push({ k: 'up' }); }
    } else if (!r.air) {
      const d = Math.abs(r.x - T.cx(r.z)) - C.W; r.off = d > 0.6 ? 1 : 0; r.tuck = lerp(r.tuck, up && Math.abs(st) < 0.5 ? 1 : 0, 1 - Math.exp(-dt * 7)); r.brake = lerp(r.brake, dn ? 1 : 0, 1 - Math.exp(-dt * 8)); r.edge = lerp(r.edge, st, 1 - Math.exp(-dt * 7.5));
      const turn = lerp(2.5, 1.35, clamp(r.v / 30, 0, 1)) * (1 - 0.35 * r.tuck); r.yaw -= r.edge * turn * dt; const dir = T.dir(r.z); if (Math.abs(st) < 0.15) r.yaw += (dir - r.yaw) * (1 - Math.exp(-dt * (r.easy ? 1.1 : 0.5))); r.yaw = clamp(r.yaw, dir - 1.25, dir + 1.25); r.va += (r.yaw - r.va) * (1 - Math.exp(-dt * 7));
      const sx = Math.sin(r.va), sz = Math.cos(r.va), g0 = hx(r.x, r.z), sl = (g0 - hx(r.x + sx * 0.8, r.z + sz * 0.8)) / 0.8; // 가는 쪽 기울기
      const on = boost && r.gauge > 0; if (on) { r.gauge = Math.max(0, r.gauge - dt / 2.6); } r.boost = lerp(r.boost, on ? 1 : 0, 1 - Math.exp(-dt * 8));
      const drag = lerp(0.0062, 0.0046, r.tuck) / r.k * lerp(1, 0.72, r.boost); r.v += (G * clamp(sl, -0.5, 0.6) * 0.94 + (r.v < 13 ? (13 - r.v) * 0.3 : 0) + r.boost * 6 - drag * r.v * r.v - 0.25 - Math.abs(r.edge) * r.v * 0.045 - r.brake * (5 + r.v * 0.42) - r.off * r.v * 0.2) * dt; r.v = clamp(r.v, r.fin ? 0 : 1.5, 42);
      if (jump) r.charge = Math.min(1, r.charge + dt * 2.6);
      r.vx = sx * r.v; r.vz = sz * r.v; r.x += r.vx * dt; r.z += r.vz * dt; const g1 = hx(r.x, r.z), vy = (g1 - r.y) / dt, pop = !jump && r.charge > 0 ? 3 + r.charge * 3.2 : 0;
      const up0 = clamp(r.vy, -30, 14), fall = r.y + up0 * dt - 0.5 * G * dt * dt; // 땅이 먼저 꺼지면 뜬 거예요
      if (pop || (fall > g1 + 0.02 && up0 - vy > 2.2)) { const lip = rampNear(T, r, pz); r.air = 1; r.at = 0; r.vy = (pop ? Math.max(up0, clamp(vy, -30, 14)) : up0) + pop; r.y = Math.max(r.y + r.vy * dt, g1); r.spin = r.flip = r.sv = r.fv = r.gt = 0; r.big = lip ? 1 : 0; r.charge = 0; r.edge *= 0.5; ev.push({ k: 'jump', big: lip, pop }); }
      else { r.vy = vy; r.y = g1; }
    } else { // 공중
      r.at += dt; r.vy -= G * dt; r.x += r.vx * dt; r.z += r.vz * dt; r.y += r.vy * dt; r.tuck *= 0.95; r.brake *= 0.9; r.boost *= 0.97; r.edge *= 0.96; const act = r.at > 0.08, SP = 6.9, FL = 6.3;
      const wantS = act && Math.abs(st) > 0.3 ? -st * SP : null, wantF = act && (up || dn) ? (dn ? FL : -FL) : null;
      // 손을 떼면 바로 설 수 있는 각도로 저절로 맞춰져요 (쉬움은 더 세게)
      const settle = (a, v, m) => { const g = near(a + v * 0.16, m); return lerp(v, clamp((g - a) * 9, -7, 7), 1 - Math.exp(-dt * (r.easy ? 13 : 7))); };
      r.sv = wantS === null ? settle(r.spin, r.sv, PI) : lerp(r.sv, wantS, 1 - Math.exp(-dt * 11)); r.fv = wantF === null ? settle(r.flip, r.fv, 2 * PI) : lerp(r.fv, wantF, 1 - Math.exp(-dt * 10)); r.spin += r.sv * dt; r.flip += r.fv * dt; r.grab = lerp(r.grab, grab && act ? 1 : 0, 1 - Math.exp(-dt * 12)); if (grab && r.at > 0.2) r.gt += dt;
      const g = hx(r.x, r.z); if (r.y <= g) { r.y = g; const es = Math.abs(r.spin - near(r.spin, PI)), ef = Math.abs(r.flip - near(r.flip, 2 * PI)), tol = r.easy ? 1.15 : 0.8, hard = r.at; r.air = 0; r.grab = 0;
        if (es > tol || ef > tol) crash(r, 'land'); else { const o = { spin: Math.abs(Math.round(r.spin / PI)) * 180, flip: Math.round(r.flip / (2 * PI)), grab: r.gt > 0.25 ? r.gt : 0, air: r.at, clean: es < 0.3 && ef < 0.3 }; if (Math.round(r.spin / PI) % 2) r.sw ^= 1; r.yaw = r.va = clamp(Math.atan2(r.vx, r.vz), -1.3, 1.3); r.v = Math.hypot(r.vx, r.vz); const sl = (g - hx(r.x + r.vx * 0.05, r.z + r.vz * 0.05)) / (r.v * 0.05 + 1e-6); r.v = clamp(r.v + Math.max(0, -r.vy - 2) * clamp(sl, 0, 0.5) * 0.16 - (o.clean ? 0 : 2), 4, 42);
          const n = score(o), name = NAME(o); if (name && hard > 0.55 && n >= 30) { r.pts += n; r.gauge = Math.min(1, r.gauge + n / 1100); r.best = Math.max(r.best, n); ev.push({ k: 'trick', name, n, clean: o.clean, o }); } r.land = Math.min(0.5, 0.18 + hard * 0.2); ev.push({ k: 'land', p: clamp(hard / 1.8, 0.1, 1) }); r.vy = -sl * r.v; }
        r.spin = r.flip = r.sv = r.fv = 0; r.y = g; }
    }
    // 나무와 코스 밖
    if (!r.down && !r.fin) { const k = Math.floor(r.z / 10); for (const b of [k - 1, k, k + 1]) for (const t of T.bins.get(b) || []) { const dx = r.x - t.x, dz = r.z - t.z, q = t.r + 0.35; if (dx * dx + dz * dz < q * q && r.y < T.ground(t.x, t.z) + 9 * t.s) { if (r.safe) { r.x += Math.sign(dx || 1) * 0.3; continue; } crash(r, 'tree'); r.va = T.dir(r.z); r.v = 2; r.x = t.x + Math.sign(T.cx(r.z) - t.x) * (q + 0.3); } } }
    { const c = T.cx(r.z), lim = C.W + 30, d = r.x - c; if (Math.abs(d) > lim) { r.x = c + Math.sign(d) * lim; r.yaw = r.va = T.dir(r.z) - Math.sign(d) * 0.4; } }
    // 기문과 도착
    while (r.gi < T.gates.length && T.gates[r.gi].z <= r.z) { const g = T.gates[r.gi++], f = clamp((g.z - pz) / (r.z - pz || 1), 0, 1), x = r.x - r.vx * dt * (1 - f), d = Math.abs(x - g.x), ok = d < g.w / 2; if (ok) { r.hit++; r.combo++; const n = 50 + Math.min(10, r.combo) * 10 + (d < 1 ? 30 : 0); r.pts += n; r.gauge = Math.min(1, r.gauge + 0.07); ev.push({ k: 'gate', g: g.i, n, combo: r.combo, mid: d < 1 }); } else { r.miss++; r.combo = 0; ev.push({ k: 'miss', g: g.i }); } if (Math.abs(d - g.w / 2) < 0.45 && !r.air) { r.v *= 0.93; ev.push({ k: 'pole', g: g.i, s: Math.sign(x - g.x) }); } }
    if (!r.fin && r.z >= T.L) { r.fin = 1; r.over = clamp((T.L - pz) / (r.z - pz || 1), 0, 1); ev.push({ k: 'fin' }); }
  }
  function rampNear(T, r, pz) { return T.ramps.some((q) => pz > q.z - q.len * 0.5 && pz < q.z + 1.5 && Math.abs(r.x - q.x) < q.w / 2 + 1); }
  function crash(r, why) { if (r.safe) return; r.down = 1.25; r.air = 0; r.combo = 0; r.charge = 0; r.boost = 0; r.fall = (r.fall || 0) + 1; r.v *= 0.6; r.ev.push({ k: 'crash', why }); }

  // ---------- 로봇 ----------
  const LV = [{ name: '쉬움', k: 0.62, err: 1.9, trick: 0.25, boost: 0.25 }, { name: '보통', k: 0.88, err: 1, trick: 0.55, boost: 0.5 }, { name: '어려움', k: 1.14, err: 0.35, trick: 0.85, boost: 0.9 }];
  function bot(T, r, b, t) { // b: { lv, R, off }
    const L = LV[b.lv], o = { st: 0, up: 0, dn: 0, jump: 0, boost: 0, grab: 0 }; if (r.air) { const q = r.big ? b.plan : null; if (q && r.at < q.t) { o.st = q.st; o.up = q.up; o.dn = q.dn; } if (q && q.grab && r.at > 0.35 && r.at < q.land - 0.25) o.grab = 1; return o; }
    const g = T.gates[r.gi], k = T.ramps.filter((q) => q.z - q.len > r.z - 2 && q.z - q.len - r.z < 60).sort((a, c) => Math.abs(a.x - r.x) - Math.abs(c.x - r.x))[0]; let tx, tz;
    if (k && (!g || k.z < g.z)) { tx = k.x + b.off * k.w * 0.28; tz = Math.max(r.z + 9, k.z - k.len); if (b.rk !== k) { b.rk = k; b.plan = b.R() < L.trick ? pick(b.R, [{ t: 0.95, st: b.R() < 0.5 ? 1 : -1, up: 0, dn: 0, grab: 1, land: 1.5 }, { t: 0.5, st: 1, up: 0, dn: 0, grab: 1, land: 1.4 }, { t: 0.98, st: 0, up: 0, dn: 1, grab: 0, land: 1.5 }]) : { t: 0, st: 0, up: 0, dn: 0, grab: 1, land: 1.4 }; } }
    else if (g) { if (b.gi !== r.gi) { b.gi = r.gi; b.e = (b.R() - 0.5) * 2 * L.err + b.off * 1.8; } tx = g.x + b.e; tz = Math.max(g.z, r.z + 7); } else { tx = T.cx(r.z + 20) + b.off * 5; tz = r.z + 20; }
    for (const q of b.near || []) { const dz = q.z - r.z; if (q !== r && dz > 0 && dz < 9 && Math.abs(q.x - r.x) < 1.6) tx += (r.x >= q.x ? 1 : -1) * 2.2; }
    const want = Math.atan2(tx - r.x, tz - r.z), e = want - r.yaw; o.st = clamp(-e * 3.6, -1, 1); if (Math.abs(o.st) < 0.12) o.st = 0; o.up = Math.abs(e) < 0.12 ? 1 : 0; if (Math.abs(e) > 0.5 && r.v > 19) o.dn = 1; const d = Math.abs(r.x - T.cx(r.z)) - T.C.W; if (d > 0.5) o.st = clamp((r.x - T.cx(r.z)) * 0.4, -1, 1); if (r.gauge > 0.4 + (1 - L.boost) * 0.6) b.bo = 1; if (r.gauge < 0.05 || Math.abs(e) > 0.5) b.bo = 0; o.boost = b.bo ? 1 : 0; return o;
  }
  const pick = (R, l) => l[Math.floor(R() * l.length)];
  // 서로 겹치지 않게 살짝 밀어요
  function push(L) { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(a.y - b.y) > 1.4 || Math.abs(dz) > 1.5 || Math.abs(dx) > 0.9) continue; const s = (0.9 - Math.abs(dx)) * 0.12 * (dx >= 0 ? 1 : -1); a.x -= s; b.x += s; } }

  const fmt = (ms) => { const c = Math.floor(ms / 10), s = Math.floor(c / 100); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
  // 올라온 기록이 말이 되는지: 고스트가 출발선부터 도착선까지 너무 빠르지 않게, 길 위로 이어져야 해요. ms는 벌점 전 시간
  function check(id, ms, miss, g) {
    const T = track(id); if (!T) return '없는 코스예요'; if (!Number.isInteger(ms) || ms < T.L / 40 * 1000 || ms > 600000) return '시간이 이상해요'; if (!Number.isInteger(miss) || miss < 0 || miss > T.gates.length) return '기문 수가 이상해요';
    if (!Array.isArray(g) || Math.abs(g.length - ms / 1000 / GHOST_DT) > 6 || !g.every((p) => Array.isArray(p) && p.length === 4 && p.every((v) => Number.isInteger(v) && Math.abs(v) < 1e5))) return '주행 기록이 이상해요'; if (g[0][1] > 120 || g[g.length - 1][1] < (T.L - 12) * 10) return '처음부터 끝까지 달린 기록이 아니에요';
    let gi = 0, bad = 0; for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i], d = Math.hypot(Math.min(Math.abs(b[0] - a[0]), 1), b[1] - a[1]) / 10; if (d > 43.5 * GHOST_DT || Math.abs(b[0] - a[0]) > 400 || b[1] < a[1] - 30) /* 숲에서 넘어지면 길로 옮겨 주니까 옆으로는 넉넉히 */ return '너무 빨라요'; if (Math.abs(b[0] / 10 - T.cx(b[1] / 10)) > T.W + 32) return '길을 벗어났어요'; while (gi < T.gates.length && T.gates[gi].z * 10 <= b[1]) { const q = T.gates[gi++], f = (q.z * 10 - a[1]) / (b[1] - a[1] || 1); if (Math.abs(lerp(a[0], b[0], f) / 10 - q.x) > q.w / 2 + 0.6) bad++; } } return bad > miss ? '놓친 기문이 있어요' : null;
  }
  const API = { COURSES, LV, DT, G, GHOST_DT, MISS, LIFT, rng, track, courseOf, rider, put, step, bot, push, score, NAME, fmt, check, clamp, lerp, ss };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SnowSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
