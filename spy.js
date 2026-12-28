'use strict';
// 🕵️ "밤의 학교" — 크루원과 임포스터의 마피아(사회적 추리) 게임. 서버가 역할·위치·거리·쿨타임을 모두 검사해요.
// 역할은 본인(과 같은 편 임포스터)에게만 보내고, 위치도 시야 근처의 사람만 보내요.
const M = require('./public/spymap.js');

const SPEED = 4.7, GHOST_SPEED = 6;
const T = {
  intro: 5500, result: 5000, eject: 6500, sabCd: 30000, boiler: 45000
}; // 토론·투표·쿨타임은 방 설정(spymap.js의 OPTS)에서 정해요
const SEC = process.env.SPY_FAST ? 100 : 1000;
if (process.env.SPY_FAST) for (const k of Object.keys(T)) T[k] = Math.round(T[k] / 10); // 자동 테스트용
const VISION = { crew: 5.5, imp: 7.5, dark: 1.9 };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : NaN);

module.exports = function createSpy(d, hooks) {
  // d: { sendTo, nickOf, mutedLeft, sysMessage }, hooks: { finish(g, text), say(g, text) }

  // 색: 대기실에서 고른 색을 그대로 써요. 겹치거나 없으면 남는 색으로
  function pickColors(g) {
    const c = g.colors || (g.colors = {}), used = new Set();
    for (const u of Object.keys(c)) if (!g.players.includes(Number(u)) || used.has(c[u])) delete c[u]; else used.add(c[u]);
    const left = shuffle(M.COLORS.map((x) => x.id).filter((id) => !used.has(id)));
    for (const u of g.players) if (!c[u]) c[u] = left.pop();
    return c;
  }
  function start(g) {
    const now = Date.now();
    const n = g.players.length;
    const o = g.opt = M.cleanOpt(g.opt);
    const impN = M.impCount(n, o);
    const imps = shuffle(g.players.slice()).slice(0, impN);
    const colors = pickColors(g);
    const P = {};
    g.players.forEach((uid, i) => {
      const [x, y] = M.seat(i, n);
      const picks = shuffle(M.STATIONS.map((_, k) => k)).slice(0, o.tasks);
      P[uid] = {
        uid, color: colors[uid], role: imps.includes(uid) ? 'imp' : 'crew', alive: true, left: false,
        x, y, mvAt: now, tasks: picks.map((st) => ({ st, done: false, begun: 0 })), btn: o.meetings, vent: -1,
        killEnd: now + T.intro + Math.min(12, o.killCd) * SEC
      };
    });
    g.st = {
      phase: 'intro', sub: null, phaseEnd: now + T.intro, P, imps, bodies: [], known: new Set(), sab: null,
      sabCdEnd: now + T.intro + T.sabCd, btnAt: now + T.intro + o.btnCd * SEC, bar: 0, meeting: null, eject: null, chat: [], winner: null, why: ''
    };
    g.st.loop = setInterval(() => { try { tick(g); } catch (e) { console.error('밤의 학교 오류:', e); } }, 100);
    pushState(g);
  }
  const stop = (g) => { if (g.st && g.st.loop) { clearInterval(g.st.loop); g.st.loop = null; } };

  const live = (g) => Object.values(g.st.P).filter((p) => !p.left);
  function taskBar(g) {
    let total = 0, done = 0;
    for (const p of live(g)) if (p.role === 'crew') for (const t of p.tasks) { total++; if (t.done) done++; }
    return { total, done };
  }
  const vision = (g, p) => (p.role === 'imp' ? VISION.imp * g.opt.impV : (g.st.sab && g.st.sab.kind === 'lights' ? VISION.dark : VISION.crew) * g.opt.crewV);
  // 임무 막대: 항상 보이기 · 회의 때만 새로 고치기 · 안 보이기
  const barOf = (g, end) => { const b = taskBar(g), now = b.total ? b.done / b.total : 0; return end || g.opt.bar === 0 ? now : g.opt.bar === 1 ? g.st.bar : null; };

  // ----- 개인별 상태 -----
  function personal(g, uid) {
    const st = g.st, me = st.P[uid], now = Date.now();
    const end = st.phase === 'end';
    const seeAll = end || !me.alive;
    const mt = st.meeting, shut = !g.opt.reveal && !end; // 역할을 안 알려 주는 방
    return {
      opt: g.opt, impN: st.imps.length, phase: st.phase, sub: st.sub, endIn: Math.max(0, st.phaseEnd - now),
      me: {
        role: me.role, alive: me.alive, color: me.color, btn: me.btn, vent: me.vent, x: me.x, y: me.y,
        tasks: me.tasks.map((t) => ({ st: t.st, done: t.done })),
        killIn: me.role === 'imp' ? Math.max(0, me.killEnd - now) : 0
      },
      players: g.players.map((id) => {
        const p = st.P[id];
        return { id, color: p.color, left: p.left, alive: seeAll || id === uid ? p.alive : !st.known.has(id) && !p.left,
          imp: (end || me.role === 'imp') && p.role === 'imp' };
      }),
      taskBar: barOf(g, end),
      sab: st.sab ? { kind: st.sab.kind, endIn: st.sab.end ? Math.max(0, st.sab.end - now) : 0, a: !!(st.sab.hold && st.sab.hold.boilA), b: !!(st.sab.hold && st.sab.hold.boilB) } : null,
      sabIn: me.role === 'imp' ? Math.max(0, st.sabCdEnd - now) : 0,
      btnIn: Math.max(0, st.btnAt - now),
      meeting: mt && {
        caller: mt.caller, body: mt.body, bodyColor: mt.body ? st.P[mt.body].color : null,
        voted: Object.keys(mt.votes).map(Number), myVote: mt.votes[uid] ?? null,
        tally: st.sub === 'result' || st.phase === 'eject' ? (g.opt.anon ? mt.anon : mt.votes) : null
      },
      eject: (st.phase === 'eject' || end) && st.eject ? (shut ? { uid: st.eject.uid, tie: st.eject.tie, skip: st.eject.skip } : st.eject) : null,
      winner: st.winner, why: st.why,
      chat: st.chat.filter((c) => !c.dead || !me.alive || end)
    };
  }
  function pushState(g, only) {
    for (const uid of only ? [only] : g.players) {
      if (g.st.P[uid].left) continue;
      d.sendTo(uid, { type: 'game_spy', id: g.id, s: personal(g, uid) });
    }
  }
  const correct = (g, p) => d.sendTo(p.uid, { type: 'game_spypos', id: g.id, x: p.x, y: p.y, vent: p.vent });

  // ----- 0.1초마다: 시간 진행 + 위치 보내기 -----
  function tick(g) {
    const st = g.st, now = Date.now();
    if (st.phase === 'end') return stop(g);
    if (st.phase === 'intro' && now >= st.phaseEnd) { st.phase = 'play'; pushState(g); }
    else if (st.phase === 'meeting' && now >= st.phaseEnd) {
      if (st.sub === 'discuss') { st.sub = 'vote'; st.phaseEnd = now + g.opt.vote * SEC; pushState(g); }
      else if (st.sub === 'vote') tally(g);
      else if (st.sub === 'result') doEject(g);
    } else if (st.phase === 'eject' && now >= st.phaseEnd) {
      if (!checkWin(g)) resume(g);
    }
    if (st.phase === 'play' && st.sab) {
      const sb = st.sab;
      if (sb.kind === 'boiler') {
        for (const k of ['boilA', 'boilB']) {
          const p = sb.hold[k] && st.P[sb.hold[k]];
          if (p && (!p.alive || p.left || dist(p, M.PANELS[k]) > M.RANGE.use + 0.3)) sb.hold[k] = null;
        }
        if (now >= sb.end) return endGame(g, 'imp', '보일러가 터졌어요! 시간 안에 밸브를 잠그지 못했어요.');
      }
    }
    if (st.phase !== 'play' && st.phase !== 'intro') return;
    // 위치: 살아 있는 사람에게는 시야 근처만, 유령에게는 전부
    for (const vid of g.players) {
      const v = st.P[vid];
      if (v.left) continue;
      const far = v.alive ? vision(g, v) + 2.5 : 1e9;
      const ps = [];
      for (const id of g.players) {
        if (id === vid) continue;
        const p = st.P[id];
        if (p.left || p.vent >= 0) continue;
        if (!p.alive && v.alive) continue;
        if (dist(p, v) > far) continue;
        ps.push([id, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, p.alive ? 1 : 0]);
      }
      const bs = st.bodies.filter((b) => dist(b, v) <= far).map((b) => [b.uid, b.x, b.y]);
      d.sendTo(vid, { type: 'game_spytick', id: g.id, ps, bs });
    }
  }

  // ----- 회의 -----
  function meeting(g, caller, body) {
    const st = g.st, now = Date.now();
    st.phase = 'meeting'; st.sub = 'discuss'; st.phaseEnd = now + g.opt.discuss * SEC; { const b = taskBar(g); st.bar = b.total ? b.done / b.total : 0; }
    st.meeting = { caller, body, votes: {} };
    for (const p of Object.values(st.P)) if (!p.alive) st.known.add(p.uid);
    st.bodies = [];
    if (st.sab && st.sab.kind === 'boiler') { st.sab = null; st.sabCdEnd = now + T.sabCd; }
    for (const p of Object.values(st.P)) p.vent = -1;
    pushState(g);
  }
  function tally(g) {
    const st = g.st;
    st.sub = 'result'; st.phaseEnd = Date.now() + T.result;
    if (g.opt.anon) st.meeting.anon = Object.fromEntries(shuffle(Object.values(st.meeting.votes).slice()).map((v, i) => ['x' + i, v])); // 누가 찍었는지는 아예 안 보내요
    const cnt = {};
    for (const t of Object.values(st.meeting.votes)) cnt[t] = (cnt[t] || 0) + 1;
    let top = null, best = 0, tie = false;
    for (const [k, n] of Object.entries(cnt)) {
      if (n > best) { best = n; top = k; tie = false; } else if (n === best) tie = true;
    }
    const target = !tie && top && top !== 'skip' ? Number(top) : null;
    st.eject = { uid: target, tie: tie && best > 0, skip: !target && !tie };
    pushState(g);
  }
  function doEject(g) {
    const st = g.st;
    st.phase = 'eject'; st.sub = null; st.phaseEnd = Date.now() + T.eject;
    const e = st.eject;
    if (e.uid && st.P[e.uid] && !st.P[e.uid].left) {
      const p = st.P[e.uid];
      p.alive = false; st.known.add(p.uid);
      e.wasImp = p.role === 'imp';
    }
    e.impsLeft = live(g).filter((p) => p.role === 'imp' && p.alive).length;
    pushState(g);
  }
  function resume(g) {
    const st = g.st, now = Date.now();
    st.phase = 'play'; st.meeting = null; st.eject = null;
    st.btnAt = now + g.opt.btnCd * SEC;
    const alive = g.players.filter((id) => st.P[id].alive);
    g.players.forEach((id) => {
      const p = st.P[id];
      if (p.role === 'imp') p.killEnd = now + g.opt.killCd * SEC;
      if (p.alive) { const [x, y] = M.seat(alive.indexOf(id), alive.length); p.x = x; p.y = y; }
      p.mvAt = now;
      for (const t of p.tasks) t.begun = 0;
    });
    pushState(g);
  }

  // ----- 승패 -----
  function checkWin(g) {
    const st = g.st;
    if (st.phase === 'end') return true;
    const L = live(g);
    const imps = L.filter((p) => p.role === 'imp' && p.alive).length;
    const crew = L.filter((p) => p.role === 'crew' && p.alive).length;
    const tb = taskBar(g);
    if (imps === 0) { endGame(g, 'crew', '임포스터를 모두 찾아냈어요!'); return true; }
    if (tb.total && tb.done >= tb.total) { endGame(g, 'crew', '모든 임무를 끝냈어요!'); return true; }
    if (imps >= crew) { endGame(g, 'imp', '임포스터 수가 크루원만큼 남았어요.'); return true; }
    return false;
  }
  async function endGame(g, winner, why) {
    const st = g.st;
    if (st.phase === 'end') return;
    st.phase = 'end'; st.sub = null; st.winner = winner; st.why = why; st.sab = null;
    stop(g);
    pushState(g);
    const names = [];
    for (const id of st.imps) names.push(await d.nickOf(id));
    await hooks.finish(g, `🕵️ 밤의 학교: ${winner === 'crew' ? '크루원' : '임포스터'} 승리! ${why} (임포스터: ${names.join(', ')})`);
  }

  // ----- 행동 -----
  async function action(g, uid, m) {
    const st = g.st;
    if (!st) return;
    const p = st.P[uid];
    if (!p || p.left) return;
    const now = Date.now();
    const a = m.action;
    const err = (text) => d.sendTo(uid, { type: 'game_error', text });
    if (a === 'sync') return pushState(g, uid);
    if (a === 'chat') return chat(g, p, m);
    if (st.phase === 'meeting') {
      if (a !== 'vote' || st.sub !== 'vote' || !p.alive || st.meeting.votes[uid] !== undefined) return;
      const t = m.target === 'skip' ? 'skip' : Number(m.target);
      if (t !== 'skip' && !(st.P[t] && st.P[t].alive && !st.P[t].left)) return;
      st.meeting.votes[uid] = t;
      if (live(g).filter((x) => x.alive).every((x) => st.meeting.votes[x.uid] !== undefined)) tally(g);
      else pushState(g);
      return;
    }
    if (st.phase !== 'play') return;

    if (a === 'mv') {
      if (p.vent >= 0) return;
      const x = num(m.x), y = num(m.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const dt = Math.min(1500, Math.max(60, now - p.mvAt));
      const maxD = ((p.alive ? SPEED : GHOST_SPEED) * g.opt.speed * dt) / 1000 * 1.4 + 0.35;
      const ok = Math.hypot(x - p.x, y - p.y) <= maxD &&
        (p.alive ? M.free(x, y) && M.sees(p.x, p.y, x, y) : x >= 0 && y >= 0 && x <= M.W && y <= M.H);
      p.mvAt = now;
      if (!ok) return correct(g, p);
      p.x = x; p.y = y;
      return;
    }
    if (a === 'task_begin' || a === 'task_done') {
      if (p.role !== 'crew') return;
      const t = p.tasks.find((x) => x.st === Number(m.st));
      if (!t || t.done) return;
      const S = M.STATIONS[t.st];
      if (dist(p, S) > M.RANGE.use + 0.4) return err('임무 장소에서 너무 멀어요.');
      if (a === 'task_begin') { t.begun = now; return; }
      if (!t.begun || now - t.begun < M.taskMinMs(S)) return err('임무를 끝까지 해 주세요.');
      t.done = true;
      if (!checkWin(g)) pushState(g);
      return;
    }
    if (a === 'kill') {
      if (p.role !== 'imp' || !p.alive || p.vent >= 0) return;
      if (now < p.killEnd) return err('아직 처치할 수 없어요.');
      const t = st.P[Number(m.target)];
      if (!t || !t.alive || t.left || t.role === 'imp' || t.vent >= 0) return;
      if (dist(p, t) > M.KILLR[g.opt.killR] + 0.3 || !M.sees(p.x, p.y, t.x, t.y)) return err('너무 멀어요.');
      t.alive = false;
      st.bodies.push({ uid: t.uid, x: t.x, y: t.y });
      p.x = t.x; p.y = t.y; p.killEnd = now + g.opt.killCd * SEC;
      for (const k of ['boilA', 'boilB']) if (st.sab && st.sab.hold && st.sab.hold[k] === t.uid) st.sab.hold[k] = null;
      correct(g, p);
      if (!checkWin(g)) pushState(g);
      return;
    }
    if (a === 'report') {
      if (!p.alive || p.vent >= 0) return;
      const b = st.bodies.find((x) => x.uid === Number(m.body));
      if (!b || dist(p, b) > M.RANGE.report + 0.3 || !M.sees(p.x, p.y, b.x, b.y)) return err('신고할 수 없어요.');
      return meeting(g, uid, b.uid);
    }
    if (a === 'button') {
      if (!p.alive || p.vent >= 0) return;
      if (dist(p, M.BUTTON) > M.RANGE.use + 1.2) return err('급식실 비상벨 가까이 가야 해요.');
      if (p.btn <= 0) return err(g.opt.meetings ? `비상 회의는 한 사람당 ${g.opt.meetings}번만 열 수 있어요.` : '이 방은 비상벨을 쓸 수 없어요.');
      if (now < st.btnAt) return err('비상벨은 잠시 뒤에 누를 수 있어요.');
      if (st.sab && st.sab.kind === 'boiler') return err('보일러가 터지기 직전이라 회의를 열 수 없어요!');
      p.btn--;
      return meeting(g, uid, null);
    }
    if (a === 'vent' || a === 'vent_go' || a === 'vent_exit') {
      if (p.role !== 'imp' || !p.alive) return;
      if (a === 'vent') {
        const v = M.VENTS[Number(m.v)];
        if (p.vent >= 0 || !v || dist(p, v) > M.RANGE.vent + 0.4) return;
        p.vent = Number(m.v); p.x = v.x; p.y = v.y;
      } else if (a === 'vent_go') {
        if (p.vent < 0 || !M.VENTS[p.vent].links.includes(Number(m.v))) return;
        p.vent = Number(m.v); p.x = M.VENTS[p.vent].x; p.y = M.VENTS[p.vent].y;
      } else {
        if (p.vent < 0) return;
        p.vent = -1;
      }
      p.mvAt = now;
      correct(g, p);
      return pushState(g, uid);
    }
    if (a === 'sab') {
      if (p.role !== 'imp') return;
      if (st.sab) return err('이미 사보타주가 진행 중이에요.');
      if (now < st.sabCdEnd) return err('사보타주는 잠시 뒤에 할 수 있어요.');
      if (m.kind === 'lights') st.sab = { kind: 'lights' };
      else if (m.kind === 'boiler') st.sab = { kind: 'boiler', end: now + T.boiler, hold: { boilA: null, boilB: null } };
      else return;
      return pushState(g);
    }
    if (a === 'fix' || a === 'fix_hold') {
      if (!p.alive || !st.sab) return;
      const key = String(m.panel);
      const pn = M.PANELS[key];
      if (!pn || dist(p, pn) > M.RANGE.use + 0.4) return;
      if (a === 'fix' && key === 'lights' && st.sab.kind === 'lights') { st.sab = null; st.sabCdEnd = now + T.sabCd; return pushState(g); }
      if (a === 'fix_hold' && st.sab.kind === 'boiler' && (key === 'boilA' || key === 'boilB')) {
        if (m.on) st.sab.hold[key] = uid; else if (st.sab.hold[key] === uid) st.sab.hold[key] = null;
        if (st.sab.hold.boilA && st.sab.hold.boilB) { st.sab = null; st.sabCdEnd = now + T.sabCd; }
        return pushState(g);
      }
    }
  }

  // 회의 중에는 살아 있는 사람끼리, 유령은 언제든 유령끼리만 대화해요
  async function chat(g, p, m) {
    const st = g.st;
    const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text) return;
    if (p.alive && !(st.phase === 'meeting' || st.phase === 'end')) return d.sendTo(p.uid, { type: 'game_error', text: '살아 있는 동안에는 회의 때만 말할 수 있어요.' });
    if (await d.mutedLeft(g.convId, p.uid)) return d.sendTo(p.uid, { type: 'game_error', text: '침묵의 심판 중이라 말할 수 없어요.' });
    const c = { uid: p.uid, text, dead: !p.alive && st.phase !== 'end', at: Date.now() };
    st.chat.push(c);
    if (st.chat.length > 150) st.chat.shift();
    for (const id of g.players) {
      const v = st.P[id];
      if (v.left || (c.dead && v.alive && st.phase !== 'end')) continue;
      d.sendTo(id, { type: 'game_spychat', id: g.id, c });
    }
  }

  // 게임 도중 나간 사람: 시체 없이 빠지고, 남은 임무는 전체에서 빼요
  function leave(g, uid) {
    const st = g.st;
    const p = st && st.P[uid];
    if (!p || p.left) return;
    p.left = true; p.alive = false; p.vent = -1;
    if (st.meeting) delete st.meeting.votes[uid];
    if (st.phase === 'end') return;
    if (!checkWin(g)) pushState(g);
  }

  return { start, action, leave, stop, pickColors, VISION, T };
};
