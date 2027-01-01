'use strict';
// "디톡 레이서" 서버 — 바퀴 수·순위·아이템·충돌 판정은 서버가 해요.
// 운전(물리)은 각자 브라우저에서 하고, 서버는 속도와 벽을 넘는 이동을 막아요.
const K = require('./public/kartmap.js');
const Bot = require('./kartbot');

const FAST = process.env.SPY_FAST === '1' || process.env.KART_FAST === '1';
const T = {
  intro: FAST ? 600 : 4200, // 트랙을 한 바퀴 비추고 3·2·1
  retire: (first) => (FAST ? 2500 : K.retireMs(first)), // 1등이 들어온 뒤 남은 시간
  limit: 8 * 60000,
  boxBack: 5000, // 아이템 상자는 5초 뒤 다시 생겨요
  banana: 40000, puddle: 9000,
  shield: 4000, ink: 3500, shrink: 3000,
  // 멈추는 시간 (참고서 기준): 바나나(함정) 1초, 추적 미사일 1.5초, 물풍선(범위 함정) 2초 — 연타로 빨리 탈출, 번개(전체 공격) 1.5초
  spin: 1000, flip: 1500, trap: 2000, zap: 1500
};
// 테스트용: KART_ITEM=banana,missile 이면 그 순서대로 아이템이 나와요
// 테스트용: KART_PETBLOCK=1 이면 펫이 공격을 항상 막아요
const PET_ALWAYS = process.env.KART_PETBLOCK === '1';
const FORCE = (process.env.KART_ITEM || '').split(',').filter(Boolean);
let forceI = 0;
const fmt = (ms) => { const s = ms / 1000; return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
const num = (v, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; };

module.exports = function createKart(d, hooks) {
  const sendP = (g, o) => d.sendMany(g.players, o);

  function start(g) {
    const opt = g.opt || {};
    const trackK = Number(opt.track) === -1 ? Math.floor(Math.random() * K.TRACKS.length) : Math.max(0, Math.min(K.TRACKS.length - 1, Number(opt.track) || 0));
    const Tr = K.track(trackK), now = Date.now();
    const tm = opt.team && g.teams ? g.teams : null; // 팀전: 사람 → 0(레드) | 1(블루)
    // 랭크전은 모자란 자리를 AI가 채워요 (번호는 -1, -2 …). g.players에는 사람만 있어요
    const bots = opt.ranked ? Bot.make(g.players.length, g.avg || 1000, tm ? [0, 1].map((k) => g.players.filter((u) => (tm[u] ? 1 : 0) === k).length) : null) : [], ids = [...g.players, ...bots.map((b) => b.uid)];
    const order = ids.slice().sort(() => Math.random() - 0.5);
    const P = {};
    ids.forEach((uid, k) => {
      const bot = bots.find((b) => b.uid === uid);
      const slot = order.indexOf(uid), s = K.grid(Tr, slot);
      const look = K.lookOf(bot ? bot.look : (g.karts || {})[uid]);
      P[uid] = { k, team: tm ? (bot ? bot.team : tm[uid] ? 1 : 0) : null, kart: look.kart, look, x: s.x, y: s.y, z: s.z, yaw: s.yaw, spd: 0, f: 0, idx: K.nearest(Tr, s.x, s.z).i, dist: s.dist, lastAt: now, items: opt.mode === 'speed' ? [] : (K.abilOf(look.kart).start || []).slice(), shield: 0, stun: null, fin: 0, left: false };
      if (bot) Bot.init(P[uid], bot, Tr, s);
    });
    g.st = {
      phase: 'count', trackK, mode: opt.mode === 'speed' ? 'speed' : 'item', team: !!tm, teams: null, ranked: !!opt.ranked, boat: !!opt.boat && !opt.ranked, all: ids, stepAt: 0, rewards: null, laps: FAST ? 1 : Tr.def.laps,
      goAt: now + T.intro, endAt: 0, P, boxes: Tr.boxes.map(() => 0), hz: new Map(), hzSeq: 1, timers: [], results: null
    };
    g.st.tick = setInterval(() => tick(g), 66);
    for (const uid of g.players) d.sendTo(uid, full(g, uid));
  }
  function stop(g) {
    if (!g.st || g.type !== 'kart') return;
    clearInterval(g.st.tick);
    for (const t of g.st.timers) clearTimeout(t);
    g.st.timers = [];
  }
  const later = (g, ms, fn) => g.st.timers.push(setTimeout(() => { if (g.st && g.st.phase !== 'end') fn(); }, ms));

  function ranks(g) {
    const st = g.st;
    const list = st.all.map((uid) => ({ uid, p: st.P[uid] }));
    list.sort((a, b) => (a.p.fin && b.p.fin ? a.p.fin - b.p.fin : a.p.fin ? -1 : b.p.fin ? 1 : a.p.left !== b.p.left ? (a.p.left ? 1 : -1) : b.p.dist - a.p.dist));
    list.forEach((x, i) => { x.p.rank = i + 1; });
    return list;
  }
  function full(g, uid) {
    const st = g.st, now = Date.now();
    ranks(g);
    return {
      type: 'game_kart', id: g.id, phase: st.phase, track: st.trackK, mode: st.mode, team: st.team, teams: st.teams, ranked: st.ranked, boat: st.boat, rewards: st.rewards, laps: st.laps,
      goIn: st.goAt - now, endIn: st.endAt ? st.endAt - now : 0, me: uid,
      players: st.all.map((u) => { const p = st.P[u]; return { uid: u, bot: p.bot ? { name: p.bot.name, rp: p.bot.rp } : undefined, k: p.k, team: p.team, kart: p.kart, look: p.look, x: p.x, y: p.y, z: p.z, yaw: p.yaw, dist: p.dist, rank: p.rank, fin: p.fin, left: p.left }; }),
      items: st.P[uid] ? st.P[uid].items : [], boxes: st.boxes.map((t) => Math.max(0, t - now)),
      hz: [...st.hz.values()].map(hzView), results: st.results
    };
  }
  const hzView = (h) => ({ id: h.id, t: h.t, x: h.x, y: h.y, z: h.z, tm: h.tm == null ? undefined : h.tm });
  const mate = (st, a, b) => st.team && a !== b && st.P[a] && st.P[b] && st.P[a].team === st.P[b].team; // 같은 팀끼리는 아이템에 안 맞아요

  function tick(g) {
    const st = g.st, now = Date.now();
    if (!st) return;
    if (st.phase === 'count' && now >= st.goAt) { st.phase = 'race'; sendP(g, { type: 'game_kartfx', id: g.id, k: 'go' }); }
    for (const [id, h] of st.hz) if (h.until <= now) { st.hz.delete(id); sendP(g, { type: 'game_kartfx', id: g.id, k: 'hzdel', h: id }); }
    if (st.phase === 'race') { // AI 운전
      const dt = Math.min(0.3, (now - (st.stepAt || st.goAt)) / 1000), Tr = K.track(st.trackK); st.stepAt = now;
      const H = { box: (u, k) => { st.boxes[k] = now + T.boxBack; sendP(g, { type: 'game_kartfx', id: g.id, k: 'box', b: k, uid: u, ms: T.boxBack }); gain(g, u); }, use: (u) => useItem(g, u), hz: (u, h) => trip(g, u, h), goal: (u) => goal(g, u), boost: (u) => { st.P[u].bot.boost = now + K.PHYS.boostTime * 1000; sendP(g, { type: 'game_kartfx', id: g.id, k: 'boost', uid: u }); } };
      if (dt > 0) for (const u of st.all) if (st.P[u].bot) Bot.step(st, u, Tr, now, dt, H);
    }
    const list = ranks(g);
    const rows = list.map(({ uid, p }) => [uid, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(3), +p.spd.toFixed(1),
      p.f | (p.shield > now ? 4 : 0) | (p.stun && p.stun.until > now ? 8 : 0) | (p.fin ? 16 : 0) | (p.left ? 32 : 0), Math.round(p.dist), p.rank]);
    sendP(g, { type: 'game_karttick', id: g.id, s: now - st.goAt, P: rows, endIn: st.endAt ? st.endAt - now : 0 });
    if (st.phase === 'race') {
      const active = list.filter((x) => !x.p.left && !x.p.bot); // 사람이 다 끝나면 AI는 안 기다려요
      if (!active.length || active.every((x) => x.p.fin) || (st.endAt && now >= st.endAt) || now - st.goAt > T.limit) end(g);
    }
  }

  async function end(g) {
    const st = g.st;
    if (!st || st.phase === 'end') return;
    st.phase = 'end';
    stop(g);
    const now = Date.now(), Tr = K.track(st.trackK), wait = g.players.some((u) => st.P[u].fin) && now - st.goAt < T.limit;
    if (wait && !(st.endAt && now >= st.endAt)) for (const u of st.all) { const p = st.P[u]; if (p.bot && !p.fin) p.fin = Bot.left(st, p, Tr, now); }
    const list = ranks(g);
    st.results = list.map(({ uid, p }) => ({ uid, rank: p.rank, time: p.fin || null, left: p.left, ...(p.bot ? { bot: p.bot.rp } : {}), ...(st.team ? { team: p.team, pts: K.teamPts(p.rank, !!p.fin) } : {}) }));
    if (st.team) { st.teams = K.teamScore(st.results.map((r) => ({ team: r.team, rank: r.rank, fin: !!r.time }))); for (const r of st.results) r.win = r.team === st.teams.win; }
    try { st.rewards = await hooks.reward(st.results.map((r) => ({ ...r })), st.ranked, st.mode); } catch (e) { console.error('카트 보상 오류:', e.message); st.rewards = null; }
    sendP(g, { type: 'game_kartend', id: g.id, results: st.results, rewards: st.rewards, ranked: st.ranked, teams: st.teams });
    const parts = [], name = async (u) => (st.P[u].bot ? st.P[u].bot.name : d.nickOf(u));
    for (const r of st.results) parts.push(r.time ? `${r.rank}등 ${await name(r.uid)} (${fmt(r.time)})` : `${await name(r.uid)} ${r.left ? '나감' : '리타이어'}`);
    const tr = K.TRACKS[st.trackK];
    await hooks.finish(g, `🏎️ 디톡 레이서 · ${tr.icon} ${tr.name} (${st.ranked ? '랭크전 · ' : ''}${st.mode === 'item' ? '아이템전' : '스피드전'}${st.team ? ' · 팀전' : ''}${st.boat ? ' · 보트' : ''}): ${st.team ? `${K.TEAMS[st.teams.win].icon} ${K.TEAMS[st.teams.win].name} 승리! ${st.teams.score[0]} 대 ${st.teams.score[1]} — ` : ''}${parts.join(' / ')}`);
  }

  // ----- 아이템 효과 -----
  const abFx = (g, uid, t, o) => sendP(g, { type: 'game_kartfx', id: g.id, k: 'abil', uid, t, ...o });
  function hit(g, uid, eff, by, back) {
    const st = g.st, p = st.P[uid], now = Date.now();
    if (!p || p.fin || p.left) return;
    if (p.shield > now) { p.shield = 0; sendP(g, { type: 'game_kartfx', id: g.id, k: 'block', uid }); return; }
    // 펫이 확률로 공격을 막아 줘요 (아이템전, 랭크전 제외)
    const blk = st.mode === 'item' ? K.petEff(p.look, st.ranked).block : 0;
    if (blk > 0 && (PET_ALWAYS || Math.random() < blk)) { sendP(g, { type: 'game_kartfx', id: g.id, k: 'petblock', uid, pet: p.look.pet }); return; }
    // 카트 능력: 막기
    const df = st.mode === 'item' ? K.defOf(p.kart, eff) : 0;
    if (df > 0 && Math.random() < df) { abFx(g, uid, 'def', { eff }); return; }
    const ab = K.abilOf(p.kart), ms = Math.round((T[eff] || 1200) * (1 - (eff === 'ink' ? 0 : ab.fast || 0)));
    if (p.bot && eff === 'ink') p.ink = now + ms;
    if (eff === 'ink' || eff === 'shrink') { sendP(g, { type: 'game_kartfx', id: g.id, k: 'hit', uid, eff, ms, by }); return; }
    p.stun = { eff, until: now + ms };
    sendP(g, { type: 'game_kartfx', id: g.id, k: 'hit', uid, eff, ms, by });
    if (ab.back && by && by !== uid && !back && Math.random() < ab.back) { abFx(g, uid, 'back', { to: by }); later(g, 450, () => hit(g, by, 'spin', uid, true)); } // 되갚기는 한 번만 오가요
  }
  function addHz(g, t, pos, life, by) {
    const st = g.st, h = { id: st.hzSeq++, t, x: pos.x, y: pos.y, z: pos.z, until: Date.now() + life, tm: st.team && st.P[by] ? st.P[by].team : null };
    st.hz.set(h.id, h);
    sendP(g, { type: 'game_kartfx', id: g.id, k: 'hz', hz: hzView(h) });
    return h;
  }
  function useItem(g, uid) {
    const st = g.st, p = st.P[uid], Tr = K.track(st.trackK);
    const it = p.items.shift();
    if (!it) return;
    d.sendTo(uid, { type: 'game_kartitems', id: g.id, items: p.items });
    const fx = (o) => sendP(g, Object.assign({ type: 'game_kartfx', id: g.id, uid }, o));
    const lat = K.nearest(Tr, p.x, p.z, p.idx).lat;
    const list = ranks(g);
    if (it === 'boost') { if (p.bot) p.bot.boost = Date.now() + K.PHYS.boostTime * 1000 * (K.abilOf(p.kart).long || 1); return fx({ k: 'boost' }); }
    if (it === 'banana') return addHz(g, 'banana', K.at(Tr, p.idx - 3, Math.max(-Tr.half + 1.5, Math.min(Tr.half - 1.5, lat))), T.banana, uid);
    if (it === 'shield') { p.shield = Date.now() + T.shield; return fx({ k: 'shield', ms: T.shield }); }
    if (it === 'water') {
      const pos = K.at(Tr, p.idx + 15, Math.max(-Tr.half + 2, Math.min(Tr.half - 2, lat)));
      fx({ k: 'throw', x: pos.x, y: pos.y, z: pos.z, ms: 600 });
      later(g, 600, () => {
        for (const o of st.all) { const q = st.P[o]; if (o !== uid && !mate(st, uid, o) && Math.hypot(q.x - pos.x, q.z - pos.z) < 5.5 && Math.abs(q.y - pos.y) < 4) hit(g, o, 'trap', uid); }
        addHz(g, 'water', pos, T.puddle, uid);
      });
      return;
    }
    if (it === 'missile') {
      const ahead = list.filter((x) => x.p.rank < p.rank && !x.p.fin && !x.p.left && !mate(st, uid, x.uid));
      const tgt = ahead[ahead.length - 1];
      if (!tgt) return fx({ k: 'missile', to: 0, ms: 900 });
      const gap = Math.max(0, tgt.p.dist - p.dist) * K.STEP;
      const ms = Math.round(Math.max(900, Math.min(3200, 600 + gap * 14)));
      fx({ k: 'missile', to: tgt.uid, ms });
      d.sendTo(tgt.uid, { type: 'game_kartfx', id: g.id, k: 'lock', uid: tgt.uid, ms });
      later(g, ms, () => hit(g, tgt.uid, 'flip', uid));
      return;
    }
    if (it === 'ink' || it === 'zap') {
      fx({ k: it });
      for (const x of list) if (x.uid !== uid && !mate(st, uid, x.uid) && (it === 'zap' || x.p.rank < p.rank)) hit(g, x.uid, it === 'ink' ? 'ink' : 'zap', uid);
    }
  }

  // 상자에서 나올 아이템 (뒤에 있을수록 좋은 게 나와요)
  function roll(g, p) {
    const n = g.st.all.filter((u) => !g.st.P[u].left).length; ranks(g);
    return FORCE.length ? FORCE[forceI++ % FORCE.length] : K.rollItem(n > 1 ? (p.rank - 1) / (n - 1) : 0.5);
  }
  // 상자를 먹었어요: 카트 능력(바꾸기·하나 더·가져오기)까지 여기서
  function gain(g, uid) {
    const st = g.st, p = st.P[uid], ab = K.abilOf(p.kart), max = K.slotsOf(p.kart); if (p.items.length >= max) return;
    const one = () => { const a = roll(g, p), b = K.conv(p.kart, a); if (a !== b) abFx(g, uid, 'conv', { it: b }); p.items.push(b); };
    one();
    if (ab.more && p.items.length < max && Math.random() < ab.more) { one(); abFx(g, uid, 'more'); }
    if (ab.steal && p.items.length < max && Math.random() < ab.steal) {
      const v = ranks(g).filter((x) => x.p.rank < p.rank && x.p.items.length && !x.p.fin && !x.p.left && !mate(st, uid, x.uid)).pop();
      if (v) { const it = v.p.items.pop(); p.items.push(it); d.sendTo(v.uid, { type: 'game_kartitems', id: g.id, items: v.p.items }); abFx(g, uid, 'steal', { to: v.uid, it }); }
    }
  }
  function goal(g, uid) {
    const st = g.st, p = st.P[uid], now = Date.now();
    p.fin = now - st.goAt; if (!st.endAt) st.endAt = now + T.retire(p.fin);
    ranks(g); sendP(g, { type: 'game_kartfx', id: g.id, k: 'finish', uid, rank: p.rank, time: p.fin });
  }
  function trip(g, uid, h) { // 바나나·물웅덩이를 밟았어요
    g.st.hz.delete(h.id); sendP(g, { type: 'game_kartfx', id: g.id, k: 'hzdel', h: h.id }); return hit(g, uid, h.t === 'banana' ? 'spin' : 'trap', 0);
  }

  // ----- 받은 동작 -----
  async function action(g, uid, m) {
    const st = g.st;
    if (!st) return;
    const p = st.P[uid];
    if (!p) return;
    const a = m.action, now = Date.now();
    if (a === 'sync') return d.sendTo(uid, full(g, uid));
    if (st.phase !== 'race' || p.left) return;
    const Tr = K.track(st.trackK);

    if (a === 'mv') {
      if (p.fin && now - p.lastAt < 200) return;
      const x = num(m.x, -5000, 5000), z = num(m.z, -5000, 5000), y = num(m.y, -100, 200), yaw = num(m.yaw, -1e4, 1e4);
      if (x === null || z === null || y === null || yaw === null) return;
      const moved = Math.hypot(x - p.x, z - p.z);
      const near = K.nearest(Tr, x, z, p.idx, 40);
      const back = K.wrap(near.i - p.idx, Tr.N);
      // 와이파이가 잠깐 막혔다가 소식이 한꺼번에 와도 되돌리지 않게, 못 쓴 거리는 1.5초어치까지 모아 둬요 (평균 빠르기는 그대로 지켜요)
      const vm = K.physFor(p.kart).boost * 1.3; p.bud = Math.min(vm * 1.5, (p.bud == null ? vm * 0.5 : p.bud) + (now - p.lastAt) / 1000 * vm);
      const ok = m.rs ? near.d < 4 && back <= 6 && back >= -50 : moved <= p.bud + 2.5 && Math.abs(near.lat) <= Tr.half + 1.6;
      if (!ok) { d.sendTo(uid, { type: 'game_kartpos', id: g.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw }); p.lastAt = now; return; }
      p.bud = Math.max(0, p.bud - moved); p.x = x; p.z = z; p.y = y; p.yaw = yaw; p.lastAt = now;
      p.spd = num(m.spd, -50, 80) || 0;
      p.f = (Number(m.f) | 0) & 67; // 1 드리프트, 2 빨라지는 중, 64 진짜 부스터(적룡 이펙트)
      if (p.fin) return;
      p.dist += back; p.idx = near.i; p.lat = near.lat;
      if (p.dist >= st.laps * Tr.N) goal(g, uid);
      return;
    }
    if (p.fin) return;
    if (a === 'box') {
      if (st.mode !== 'item') return;
      const b = Number(m.b), box = Tr.boxes[b];
      if (!box || st.boxes[b] > now || Math.hypot(box.x - p.x, box.z - p.z) > 6.5 || Math.abs(box.y - p.y) > 4) return;
      st.boxes[b] = now + T.boxBack;
      sendP(g, { type: 'game_kartfx', id: g.id, k: 'box', b, uid, ms: T.boxBack });
      if (p.items.length >= K.slotsOf(p.kart)) return;
      gain(g, uid);
      return d.sendTo(uid, { type: 'game_kartitems', id: g.id, items: p.items, got: true });
    }
    if (a === 'use') {
      if (st.mode !== 'item' || (p.stun && p.stun.until > now && p.stun.eff !== 'ink')) return;
      return useItem(g, uid);
    }
    if (a === 'drop') { // Alt: 맨 앞 아이템 버리기
      if (st.mode !== 'item' || !p.items.length) return;
      p.items.shift();
      return d.sendTo(uid, { type: 'game_kartitems', id: g.id, items: p.items });
    }
    if (a === 'esc') { // 물풍선 연타 탈출
      if (p.stun && p.stun.eff === 'trap' && p.stun.until > now) p.stun.until = Math.max(now + 50, p.stun.until - 140);
      return;
    }
    if (a === 'hz') {
      const h = st.hz.get(Number(m.h));
      if (!h || Math.hypot(h.x - p.x, h.z - p.z) > 6 || Math.abs(h.y - p.y) > 4 || (st.team && h.tm === p.team)) return;
      return trip(g, uid, h);
    }
  }

  function leave(g, uid) {
    const st = g.st;
    if (!st || !st.P[uid]) return;
    st.P[uid].left = true;
    if (st.phase !== 'end') tick(g);
  }
  return { start, action, leave, stop, end, T };
};
