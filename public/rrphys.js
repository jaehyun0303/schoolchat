'use strict';
/* 🏁 디톡 레이서 R — 차가 움직이는 규칙. 화면(racer-r.js)과 테스트가 똑같이 써요.
   타이어가 미끄러지는 각도(슬립 앵글)로 힘을 계산하고, 1/120초씩 잘게 나눠 계산해요.
   좌표: 앞 = +z, 왼쪽 = +x. h(방향)가 커지면 왼쪽으로 돌아요. 숫자는 TUNE에 모아 뒀어요 */
(function (root) {
  const G = 9.81, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TUNE = {
    mu: 1.03, // 바닥 마찰 (차마다 grip·rear를 곱해요)
    peakF: 0.115, peakR: 0.125, shape: 1.5, // 타이어가 가장 잘 버티는 미끄럼 각도(라디안)와, 그 뒤로 힘이 줄어드는 모양
    steerIn: 5.2, steerFast: 3.0, steerBack: 7.5, steerFlip: 9.5, // 핸들이 돌아가는 빠르기(1초에): 느릴 때, 빠를 때, 놓을 때, 반대로 꺾을 때
    trust: 0.93, tcSlide: 0.98, tcTurn: 0.5, // 코너에서 가속할 때 뒷바퀴에 남겨 두는 힘 (보조 켬). 이미 미끄러지는 중이면 풀어 줘서 드리프트를 이어 가요
    follow: 0.98, followOff: 0.8, // 미끄러질 때 앞바퀴가 저절로 가는 쪽을 보는 정도 (카운터 보조 켬 / 끔)
    calm: 2.6, calmOff: 2.1, // 차가 휙휙 도는 걸 눌러 주는 정도 (켬 / 끔)
    spinAt: 0.62, // 이 각도(약 35도)를 넘으면 한 바퀴 돌지 않게 붙잡아요
    hbGrip: 0.6, hbDrag: 0.42, // 사이드브레이크: 뒤 타이어 옆 힘, 끌리는 힘
    shift: 0.13, power: 1.1, slope: 0.6, // 기어 바꾸는 시간(초), 출력 보정, 오르막이 당기는 정도
    wallRub: 0.35, wallBounce: 0.18
  };
  const GEARS = [0, 0.21, 0.35, 0.5, 0.66, 0.83, 1.04]; // 단마다 최고 속도 비율
  const IDLE = 950, RED = 7800;

  function make(car) {
    const m = car.mass, L = car.wb, a = L * 0.48, b = L * 0.52;
    // 보조를 켜면 앞바퀴를 '뒤 타이어가 버티는 만큼'만 써서, 핸들을 끝까지 꺾어도 뒤가 저절로 흐르지 않아요
    const hold = Math.min(0.97, (car.rear / car.grip) * TUNE.trust), safe = Math.tan(Math.asin(hold) / TUNE.shape) / Math.tan(Math.PI / 2 / TUNE.shape);
    return { safe, m, L, a, b, hcg: 0.48, Iz: m * a * b * 1.05, Nf0: (m * G * b) / L, Nr0: (m * G * a) / L, cd: car.power / car.top ** 3, car, tops: GEARS.map((g) => g * car.top) };
  }
  const fresh = (x, z, h) => ({ x, z, h, vx: 0, vy: 0, w: 0, delta: 0, ax: 0, sv: 0, gear: 1, rpm: IDLE, cut: 0, slipF: 0, slipR: 0, beta: 0, spin: 0, roll: 0, rollV: 0, pit: 0, pitV: 0, hv: 0, hvV: 0 });

  // 자판·버튼은 눌렀다/뗐다뿐이라, 핸들을 사람이 돌리는 빠르기로 바꿔 줘요. 빠를수록 천천히 돌아가서 차가 안 흔들려요
  function steer(c, want, dt, analog) {
    const T = TUNE, v = Math.abs(c.vx);
    if (analog) { c.sv = lerp(c.sv, want, 1 - Math.exp(-dt * 16)); return c.sv; }
    const back = want === 0, flip = want * c.sv < 0;
    const r = flip ? T.steerFlip : back ? T.steerBack : lerp(T.steerIn, T.steerFast, ss(12, 55, v));
    c.sv += clamp(want - c.sv, -r * dt, r * dt); return c.sv;
  }
  // 옆 힘: 조금 미끄러질 때 가장 세고, 많이 미끄러지면 서서히 줄어요 (그래서 드리프트를 이어 갈 수 있어요)
  const side = (alpha, peak, Fmax) => -Fmax * Math.sin(TUNE.shape * Math.atan(alpha * Math.tan(Math.PI / 2 / TUNE.shape) / peak));
  const torque = (r) => clamp(0.52 + 1.02 * r - 0.62 * r * r * r * r, 0.3, 1) * clamp(r / 0.62, 0.2, 1); // 회전수에 따른 출력(0~1)

  function engine(P, c, inp, dt) { // 기어·회전수. 돌려주는 값 = 바퀴를 미는 힘
    const v = Math.max(0, c.vx), top = P.tops; c.cut = Math.max(0, c.cut - dt);
    const r = v / top[c.gear];
    if (c.cut <= 0) {
      if (c.gear < 6 && r > 0.965) { c.gear++; c.cut = TUNE.shift; c.shifted = 1; }
      else if (c.gear > 1 && v / top[c.gear - 1] < (inp.thr ? 0.8 : 0.66)) { c.gear--; c.cut = TUNE.shift * 0.6; c.shifted = -1; }
    }
    const rr = clamp(v / top[c.gear], 0, 1.05), want = c.vx < -0.5 ? 1500 + Math.abs(c.vx) * 320 : Math.max(IDLE + inp.thr * 1900 * (1 - ss(0, 0.3, rr)), rr * RED) + c.spin * 1500 - (c.cut > 0 && inp.thr ? 500 : 0);
    c.rpm = lerp(c.rpm, clamp(want, IDLE, RED + 150), 1 - Math.exp(-dt * 18));
    if (!(inp.thr > 0) || c.cut > 0) return 0;
    const vm = top[1] * 0.42; return (inp.thr * P.car.power * TUNE.power * torque(Math.max(rr, 0.42))) / Math.max(v, vm);
  }

  // inp: thr 0~1, brk 0~1, steer -1~1, hb 사이드, assist 보조, rev 후진 가능. env: grade 오르막(라디안), rough 노면(0~1), bump 노면 높이 변화
  function step(P, c, inp, dt, env) {
    const T = TUNE, car = P.car, vx = c.vx, vy = c.vy, w = c.w, spd = Math.abs(vx), dirS = Math.sign(vx) || 0, on = inp.assist;
    const muF = T.mu * car.grip * (env && env.mu || 1), muR0 = T.mu * car.rear * (env && env.mu || 1);
    const den = Math.max(spd, 2.5), bf = Math.atan2(vy + P.a * w, den), ar = Math.atan2(vy - P.b * w, den), beta = Math.atan2(vy, Math.max(spd, 1));
    const slide = ss(0.1, 0.22, Math.abs(ar)) * (vx > 4 ? 1 : 0);
    // 핸들 = '앞 타이어를 얼마나 미끄러뜨릴지'. 앞바퀴는 차가 가는 쪽을 저절로 따라가고(진짜 차의 복원력), 거기서 더 꺾는 만큼만 내가 정해요.
    // 그래서 어떤 속도에서든 끝까지 꺾으면 딱 가장 잘 도는 각도가 되고, 드리프트 중에는 저절로 카운터가 들어가요
    const slip = T.peakF * (on && !inp.hb ? lerp(P.safe, 1, slide) : 1) * (0.9 + 0.1 * car.steer), k = on ? T.follow : lerp(T.followOff, T.follow, slide * 0.5);
    const want = clamp(lerp(inp.steer * 0.58, inp.steer * slip + bf * k, vx > 0 ? ss(3, 9, vx) : 0), -0.8, 0.8);
    c.delta = lerp(c.delta, want, 1 - Math.exp(-dt * 22)); const d = c.delta;
    // 하중 이동: 가속하면 뒤가, 브레이크를 밟으면 앞이 눌려서 더 잘 버텨요
    const tr = clamp((P.m * c.ax * P.hcg) / P.L, -P.Nf0 * 0.55, P.Nr0 * 0.55), Nf = P.Nf0 - tr, Nr = P.Nr0 + tr;
    let thr = inp.thr; if (on && !inp.hb) thr *= 1 - 0.55 * ss(T.spinAt * 0.75, T.spinAt * 1.25, Math.abs(beta));
    let drive = engine(P, c, { ...inp, thr }, dt);
    if (inp.rev && inp.brk > 0 && vx < 1 && !(inp.thr > 0)) drive = vx > -9 ? -inp.brk * P.m * 3 : 0;
    const brake = inp.brk > 0 && vx > 0.5 ? inp.brk * P.m * G * 1.12 : 0, coast = inp.thr > 0 ? 0 : 0.03 + 0.05 * clamp(c.rpm / RED, 0, 1); // 엔진 브레이크
    const f4 = car.drive === 'AWD' ? 0.4 : 0; let Fxf = drive * f4 - brake * 0.62, Fxr = drive * (1 - f4) - brake * 0.38, muR = muR0;
    if (inp.hb && spd > 0.5) { muR *= T.hbGrip; Fxr = Math.min(Fxr, 0) - T.hbDrag * Nr * dirS; }
    const lim = on && !inp.hb ? lerp(lerp(0.86, T.tcTurn, Math.abs(inp.steer)), T.tcSlide, slide * Math.abs(inp.steer)) : on ? 1 : 0.92, raw = Math.abs(Fxr) / Math.max(1, muR * Nr); // 보조: 바퀴가 헛돌거나 잠기지 않게
    c.spin = lerp(c.spin, drive > 0 ? clamp((raw - 0.92) * 2, 0, 1) : 0, 1 - Math.exp(-dt * 10));
    Fxf = clamp(Fxf, -muF * Nf * 0.94, muF * Nf * lim); Fxr = clamp(Fxr, -muR0 * Nr * (on && !inp.hb ? lerp(0.9, 0.4, Math.abs(inp.steer)) : 0.94), muR * Nr * lim); // 보조: 코너에서 브레이크를 밟아도 뒤가 안 돌아가게
    const left = (mu, N, F, min) => Math.sqrt(Math.max((mu * N * min) ** 2, (mu * N) ** 2 - F * F)); // 앞뒤로 쓰고 남은 힘만 옆으로 써요
    const Fyf = side(bf - d * (vx >= 0 ? 1 : -1), T.peakF, left(muF, Nf, Fxf, 0.35)), Fyr = side(ar, T.peakR, left(muR, Nr, Fxr, inp.hb ? 0.75 : 0.42));
    const cs = Math.cos(d), sn = Math.sin(d), roll = (0.012 + coast) * P.m * G, drag = P.cd * vx * spd + roll * (spd > 0.3 ? dirS : vx / 0.3) + P.m * G * Math.sin(env && env.grade || 0) * T.slope * (spd > 1 || drive > 0 ? 1 : 0);
    const gx = (Fxr + Fxf * cs - Fyf * sn - drag) / P.m, gy = (Fyr + Fyf * cs + Fxf * sn) / P.m;
    let M = P.a * (Fyf * cs + Fxf * sn) - P.b * Fyr;
    if (spd > 5) { // 갑자기 휙 도는 걸 눌러 줘요. 너무 많이 돌면 붙잡아요
      const bd = clamp(gy / den - w, -3, 3); M += P.Iz * (on ? T.calm : T.calmOff) * (1 + spd / 45) * bd * (inp.hb ? 0.3 : 1);
      if (on) { const over = Math.abs(beta) - T.spinAt; if (over > 0) M += P.Iz * Math.sign(beta) * clamp(over * 26, 0, 9) ; }
    }
    c.vx += (gx + vy * w) * dt; c.vy += (gy - vx * w) * dt; c.w += (M / P.Iz) * dt;
    const low = clamp(1 - spd / 4, 0, 1); // 아주 느릴 때는 바퀴 방향대로 굴러가요
    if (low > 0) { c.vy *= 1 - low * Math.min(1, dt * 10); c.w = lerp(c.w, (c.vx * Math.tan(d)) / P.L, low * Math.min(1, dt * 12)); }
    if (!(inp.thr > 0) && Math.abs(c.vx) < 0.25 && !(inp.brk > 0)) c.vx *= 0.9;
    c.ax = lerp(c.ax, gx, 1 - Math.exp(-dt * 14)); c.ay = gy; c.slipR = ar; c.slipF = bf - d; c.beta = beta;
    // 서스펜션: 차체가 용수철처럼 기울고 출렁여요 (보이는 것만, 달리는 힘에는 영향이 없어요)
    c.rollV += ((clamp(gy / G, -1.3, 1.3) * 0.062 - c.roll) * 105 - c.rollV * 9.5) * dt; c.roll += c.rollV * dt;
    c.pitV += ((clamp(-gx / G, -1.2, 1.2) * -0.036 - c.pit) * 120 - c.pitV * 10) * dt; c.pit += c.pitV * dt;
    c.hvV += ((env && env.bump || 0) * 60 - c.hv * 190 - c.hvV * 13) * dt; c.hv = clamp(c.hv + c.hvV * dt, -0.07, 0.07);
    c.h += c.w * dt; const fx = Math.sin(c.h), fz = Math.cos(c.h); c.x += (fx * c.vx + fz * c.vy) * dt; c.z += (fz * c.vx - fx * c.vy) * dt;
  }
  // 가드레일. 부딪힌 세기(m/s)를 돌려줘요. 비스듬히 스치면 조금만 느려지고 벽을 따라 미끄러져요
  function wall(M, T, c, idx, dt) {
    const n = M.nearest(T, c.x, c.z, idx, 12), lim = T.half - (T.boat ? 1.35 : 0.6); if (Math.abs(n.lat) <= lim) return 0;
    const s = Math.sign(n.lat), h = T.H[n.i], lx = Math.cos(h) * s, lz = -Math.sin(h) * s, over = Math.abs(n.lat) - lim; c.x -= lx * over; c.z -= lz * over;
    const fx = Math.sin(c.h), fz = Math.cos(c.h); let vx = fx * c.vx + fz * c.vy, vz = fz * c.vx - fx * c.vy; const into = vx * lx + vz * lz; if (into <= 0) return 0;
    vx -= lx * into * (1 + TUNE.wallBounce); vz -= lz * into * (1 + TUNE.wallBounce);
    const sp = Math.hypot(vx, vz), rub = Math.min(sp, TUNE.wallRub * into + 2.5 * dt), q = sp > 0.01 ? 1 - rub / sp : 0; vx *= q; vz *= q;
    const off = Math.atan2(Math.sin(c.h - h), Math.cos(c.h - h)); if (into > 0.6) { c.w = c.w * 0.5 - clamp(off, -0.8, 0.8) * Math.min(3, into * 0.35); } // 코가 길 쪽으로 돌아와요
    c.vx = vx * fx + vz * fz; c.vy = vx * fz - vz * fx; c.wallS = s; return into;
  }
  // ----- 🚤 보트: 바퀴 대신 물을 밀고, 옆으로 미끄러지며 돌아요. c의 칸은 차와 똑같이 써요 -----
  const BOAT = { swan: { top: 34, acc: 7.2, turn: 1.16, grip: 2.7 }, volt: { top: 36, acc: 7.0, turn: 1.05, grip: 3.3 }, atlas: { top: 38.5, acc: 7.6, turn: 1.02, grip: 2.35 } };
  const boatOf = (car) => BOAT[car.id] || BOAT.swan;
  // 이 속도에서 끝까지 꺾었을 때 도는 빠르기(라디안/초)
  const boatW = (B, v) => B.turn * (0.3 + 0.7 * ss(0, 9, v)) * (1 - 0.48 * ss(14, 40, v));
  const boatV = (car, r) => { const B = boatOf(car); let v = 10; while (v < B.top && v / (boatW(B, v) * 0.86) < r) v += 0.5; return v; }; // 반지름 r인 굽이를 돌 수 있는 속도
  function boatStep(P, c, inp, dt, env) {
    const B = boatOf(P.car), top = B.top * (env && env.pace || 1), v = Math.abs(c.vx), hb = inp.hb && v > 4, thr = inp.thr || 0;
    let gx = thr * B.acc - Math.sign(c.vx) * (B.acc * (v / top) ** 2 * (thr ? 1 : 0.75) + (thr ? 0 : 0.5) + (hb ? 1.6 : 0)) * Math.min(1, v / 0.6);
    if (inp.brk > 0) gx -= c.vx > 0.4 ? inp.brk * 7.5 : inp.rev && c.vx > -6 ? inp.brk * 3 : 0;
    if (inp.brk > 0 && !inp.rev && c.vx < 0.4) c.vx *= 1 - Math.min(1, dt * 6);
    const grip = B.grip * (inp.assist ? 1 : 0.8) * (hb ? 0.42 : 1), gy = -c.vy * grip;
    const want = inp.steer * boatW(B, v) * (hb ? 1.5 : 1) * (c.vx < -0.3 ? -1 : 1) * (thr || v > 3 ? 1 : 0.4);
    c.w = lerp(c.w, want, 1 - Math.exp(-dt * (hb ? 4.6 : 3.4)));
    const cen = c.vy * c.w; c.vx += (gx + cen * (cen < 0 ? 0.42 : 1)) * dt; c.vy += (gy - c.vx * c.w) * dt; // 옆으로 밀릴 때 속도를 조금만 잃어요
    c.delta = lerp(c.delta, inp.steer * 0.45, 1 - Math.exp(-dt * 14)); c.beta = Math.atan2(c.vy, Math.max(v, 1)); c.slipR = Math.atan2(c.vy, Math.max(v, 3)); c.slipF = 0; c.spin = 0; c.cut = 0; c.gear = 1;
    c.rpm = lerp(c.rpm, IDLE + (thr ? 0.42 + 0.54 * Math.min(1.05, v / B.top) : 0.22 * v / B.top) * (RED - IDLE), 1 - Math.exp(-dt * 7));
    c.ax = lerp(c.ax, gx, 1 - Math.exp(-dt * 8)); c.ay = gy;
    // 뱃머리 들림(속도를 낼 때 가장 커요)과 안쪽으로 기우는 몸
    const up = -(0.075 * ss(3, 13, v) * (1 - 0.62 * ss(17, 36, v)) + clamp(c.ax, -7, 7) * 0.0052);
    c.rollV += ((clamp(-c.vx * c.w * 0.0125, -0.3, 0.3) - c.roll) * 46 - c.rollV * 8.5) * dt; c.roll += c.rollV * dt; c.pitV += ((up - c.pit) * 42 - c.pitV * 7) * dt; c.pit += c.pitV * dt;
    c.h += c.w * dt; const fx = Math.sin(c.h), fz = Math.cos(c.h); c.x += (fx * c.vx + fz * c.vy) * dt; c.z += (fz * c.vx - fx * c.vy) * dt;
  }
  // 로봇 보트가 누르는 버튼: 가운데 선에서 lat만큼 옆을 따라가요
  function boatBot(M, T, c, i, lat, B) {
    const v = Math.max(4, Math.hypot(c.vx, c.vy)), j = Math.min(T.N - 1, i + Math.round((8 + v * 1.0) / M.STEP)), h = T.H[j], dx = T.X[j] + Math.cos(h) * lat - c.x, dz = T.Z[j] - Math.sin(h) * lat - c.z;
    const go = c.h + Math.atan2(c.vy, Math.max(c.vx, 1)), a = Math.atan2(dx, dz) - go, err = Math.atan2(Math.sin(a), Math.cos(a)), w = 2 * v * Math.sin(err) / Math.hypot(dx, dz);
    let sharp = 0; for (let k = i; k < Math.min(T.N, i + 26); k++) sharp = Math.max(sharp, Math.abs(T.K[k])); const vt = sharp > 1e-3 ? boatV({ id: B }, 1 / sharp) * 0.97 : 99;
    return { steer: clamp((w + (w - c.w) * 0.5) / boatW(BOAT[B] || BOAT.swan, v), -1, 1), thr: v < vt ? 1 : 0, brk: v > vt + 3 ? 0.6 : 0, assist: true };
  }
  const api = { TUNE, GEARS, IDLE, RED, make, fresh, steer, step, wall, BOAT, boatOf, boatV, boatStep, boatBot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.RRPhys = api;
})(typeof window !== 'undefined' ? window : globalThis);
