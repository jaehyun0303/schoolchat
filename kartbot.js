'use strict';
// 디톡 레이서 AI 레이서 — 랭크전에 사람이 모자라면 자리를 채워요.
// 서버가 트랙 가운데 선을 따라 몰아요. 빠르기는 RP로 정해서, 랭크가 오를수록 빠른 AI가 나와요.
const K = require('./public/kartmap.js');

const NAMES = ['번개', '토토', '슝슝이', '바나나킹', '드리프토', '구름이', '로켓단추', '부릉이', '페퍼', '달고나', '콩콩이', '스핀', '모찌', '터보', '까치', '호떡', '제로백', '레몬', '두부', '질주냥'];
const FILL = 6, TEAM = 3; // 개인전은 6명, 팀전은 3 대 3까지 채워요
const wrap = K.wrap, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = Math.random;

// RP → 평균 빠르기(m/s). 실제 운전 물리로 재 본 값에 맞췄어요 (벽에 자주 박으면 27, 꾸준히 잘 달리면 34, 부스터까지 잘 쓰면 36)
const speedOf = (rp) => clamp(22.8 + rp * 0.0082, 26, 37.5);
const skillOf = (rp) => clamp((rp - 700) / 1000, 0, 1);

// 이번 판에 넣을 AI들. avg: 사람들 RP 평균. teams: 팀전이면 [레드 인원, 블루 인원]
function make(n, avg, teams) {
  const need = teams ? Math.max(TEAM, ...teams) : 0, list = teams ? [...Array(need - teams[0]).fill(0), ...Array(need - teams[1]).fill(1)] : Array(Math.max(0, FILL - n)).fill(null);
  const names = NAMES.slice().sort(() => rnd() - 0.5), karts = K.KARTS.filter((k) => k.g !== 'boss').map((k) => k.id); // 대장 카트는 뽑은 사람만 타요
  return list.map((team, i) => {
    const spread = list.length > 1 ? (i / (list.length - 1) - 0.5) * 260 : 0, rp = Math.round(clamp(avg + spread + (rnd() - 0.5) * 40, 300, 1950));
    return { uid: -1 - i, team, rp, name: '🤖 ' + names[i % names.length], look: { kart: karts[Math.floor(rnd() * karts.length)] } };
  });
}

// 트랙마다 자리별 빠르기 (굽은 길은 느리게, 하이퍼루프는 빠르게). 한 바퀴 평균이 1이 되게 맞춰요
function shape(T) {
  if (T.botShape) return T.botShape;
  const N = T.N, W = (i) => ((i % N) + N) % N, a = [];
  for (let i = 0; i < N; i++) { let m = 0; for (let k = -2; k <= 8; k++) { const d = T.S[W(i + k + 4)].yaw - T.S[W(i + k - 4)].yaw; m = Math.max(m, Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))); } a.push(T.loop && W(i - T.loop.i) <= T.loop.n ? 1.3 : 1.06 - Math.min(0.24, m * 0.22)); }
  const avg = N / a.reduce((s, v) => s + 1 / v, 0);
  T.botBend = a.map((v) => v / avg < 0.93);
  T.botLat = T.boxes.map((b) => K.nearest(T, b.x, b.z, b.i, 6).lat);
  return (T.botShape = a.map((v) => v / avg));
}

function init(p, b, T, s) {
  shape(T);
  p.bot = { rp: b.rp, name: b.name, v: speedOf(b.rp) * (0.985 + rnd() * 0.03), sk: skillOf(b.rp), fi: T.N + s.dist, lat: K.nearest(T, s.x, s.z).lat, lane: 0, laneAt: 0, useAt: 0, boost: 0, nextB: 6000 + rnd() * 6000, air: 0, seen: new Map(), wait: 120 + rnd() * 500 * (1 - skillOf(b.rp)) };
}

// 한 걸음. H: 게임 쪽 함수 { box, use, hz, goal }
function step(st, uid, T, now, dt, H) {
  const p = st.P[uid], b = p.bot, S = shape(T), N = T.N, i0 = ((Math.floor(b.fi) % N) + N) % N, run = now - st.goAt;
  const stun = p.stun && p.stun.until > now, boost = b.boost > now;
  // 사람과 너무 벌어지면 살짝만 맞춰요 (최대 4%)
  let lead = -1e9; for (const u of st.all) { const q = st.P[u]; if (!q.bot && !q.left && !q.fin) lead = Math.max(lead, q.dist); }
  const band = lead > -1e9 ? 1 + clamp((lead - p.dist) * K.STEP / 120, -1, 1) * 0.04 : 1;
  let want = p.fin ? 14 : Math.min(46, b.v * S[i0] * band * (st.mode === 'speed' ? 0.955 : 1.01) * (boost ? 1.28 : 1) * (p.ink > now ? 0.85 : 1));
  if (stun) { p.spd *= Math.exp(-(p.stun.eff === 'trap' ? 9 : 2.6) * dt); if (p.stun.eff === 'trap' && rnd() < dt * 4 * b.sk) p.stun.until -= 140; }
  else if (run > b.wait) p.spd += clamp(want - p.spd, -16 * dt, (boost ? 40 : 15) * dt);
  // 부스터: 스피드전은 게이지가 찰 때마다
  if (!p.fin && st.mode === 'speed' && run > b.nextB && !stun && !T.botBend[i0]) { b.nextB = run + 15000 - 6000 * b.sk + rnd() * 3000; H.boost(uid); }
  // 옆 자리 고르기: 상자 → 앞의 함정 피하기 → 앞차 피하기
  if (now > b.laneAt) { b.laneAt = now + 1800 + rnd() * 2600; b.lane = (rnd() - 0.5) * T.half * 1.1; }
  if (st.mode === 'item' && !p.fin) {
    if (p.items.length < K.slotsOf(p.kart)) { let bd = 1e9; T.boxes.forEach((x, k) => { const f = wrap(x.i - b.fi, N); if (f > 0 && f < 26 && st.boxes[k] < now + 400) { const c = Math.abs(T.botLat[k] - b.lat); if (c < bd) { bd = c; b.lane = T.botLat[k]; } } }); }
    for (const h of st.hz.values()) {
      if (st.team && h.tm === p.team) continue;
      if (h.i == null) { const n = K.nearest(T, h.x, h.z); h.i = n.i; h.lat = n.lat; }
      const f = wrap(h.i - b.fi, N); if (f < -1 || f > 14) continue;
      if (!b.seen.has(h.id)) b.seen.set(h.id, rnd() < 0.45 + 0.45 * b.sk); // 피할지 못 볼지는 한 번만 정해요
      const r = h.t === 'banana' ? 1.9 : 3.2; if (b.seen.get(h.id) && f > 0 && Math.abs(h.lat - b.lane) < r + 0.8) b.lane = h.lat + (b.lat >= h.lat ? 1 : -1) * (r + 1.2);
      if (!b.air && Math.abs(f) * K.STEP < 2.5 && Math.hypot(h.x - p.x, h.z - p.z) < r && !stun) { H.hz(uid, h); break; }
    }
  }
  for (const u of st.all) { const q = st.P[u]; if (u === uid || q.left) continue; const f = (q.dist - p.dist) % N, ql = q.bot ? q.bot.lat : (q.lat || 0); if (f > 0 && f < 5 && Math.abs(ql - b.lat) < 2.4) b.lane = ql + (b.lat >= ql ? 1 : -1) * 2.8; }
  const lim = T.half - 1.6; b.lane = clamp(b.lane, -lim, lim);
  const dl = stun ? 0 : clamp(b.lane - b.lat, -5.5 * dt, 5.5 * dt) * clamp(p.spd / 12, 0, 1); b.lat += dl;
  // 앞으로
  const mv = p.spd * dt / K.STEP; b.fi += mv; p.dist += mv; const i = ((Math.floor(b.fi) % N) + N) % N, pos = K.at(T, b.fi, b.lat), tu = K.tube(T, b.fi % N, b.lat);
  let up = tu ? tu.h : 0; const pad = K.padAt(T, i, b.lat);
  if (pad && pad.t === 'jump' && !b.air && !stun) b.air = now; if (b.air) { const t = (now - b.air) / 1000, y = K.PHYS.jumpV * t - K.PHYS.gravity * t * t / 2; if (t > 0.1 && y <= 0) b.air = 0; else up += Math.max(0, y); }
  const bend = T.botBend[i] && p.spd > 15 && !b.air, c = K.at(T, b.fi + 5, 0), turn = Math.atan2(Math.sin(c.yaw - pos.yaw), Math.cos(c.yaw - pos.yaw));
  p.x = pos.x; p.y = pos.y + up; p.z = pos.z; p.yaw = pos.yaw + (dt > 0 ? -dl / Math.max(0.3, p.spd * dt) * 0.6 : 0) + (bend ? clamp(turn * 1.1, -0.45, 0.45) : 0); p.idx = i; p.lat = b.lat; p.f = (bend ? 1 : 0) | (boost || (tu && p.spd > 20) ? 2 : 0) | (boost ? 64 : 0);
  if (p.fin) return;
  if (p.dist >= st.laps * N) return H.goal(uid);
  if (st.mode !== 'item' || stun) return;
  if (p.items.length < K.slotsOf(p.kart)) T.boxes.forEach((x, k) => { if (st.boxes[k] <= now && Math.abs(wrap(x.i - b.fi, N)) <= Math.max(1.5, mv) && Math.abs(T.botLat[k] - b.lat) < 2.2 && p.items.length < K.slotsOf(p.kart)) { H.box(uid, k); b.useAt = Math.max(b.useAt, now + 900 + rnd() * (4200 - 2200 * b.sk)); } });
  if (p.items.length && now > b.useAt) { if (p.items[0] === 'missile' && p.rank === 1) { p.items.shift(); return; } b.useAt = now + 1500 + rnd() * 2500; H.use(uid); }
}
// 사람들이 다 끝났을 때 아직 달리는 AI가 들어왔을 시간을 어림해요
const left = (st, p, T, now) => Math.round(now - st.goAt + Math.max(0, st.laps * T.N - p.dist) * K.STEP / p.bot.v * 1000);
module.exports = { make, init, step, left, FILL, TEAM };
