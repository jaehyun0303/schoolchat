'use strict';
// 💥 디톡 팡팡 — 저장(팡이·상자·트로피), 짝 찾기, 방, 경기 진행
const crypto = require('node:crypto'), path = require('node:path');
const P = require('./public/popmap.js'), E = require('./public/popevent.js'), K = require('./public/popskin.js');
const { Match, DT } = require('./popsim');
const SCHEMA = `
CREATE TABLE IF NOT EXISTS pop_players (
  user_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  trophies INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pop_players_tr ON pop_players(trophies DESC);
CREATE TABLE IF NOT EXISTS pop_gifts (user_id INTEGER NOT NULL, f TEXT NOT NULL, PRIMARY KEY (user_id, f));
CREATE TABLE IF NOT EXISTS pop_lends (user_id INTEGER NOT NULL, f TEXT NOT NULL, PRIMARY KEY (user_id, f));`;
const GIFTS = [['서울한우', 'shibuki']]; // 아이디어를 준 사람에게 팡이만 선물해요 (닉네임, 팡이). 처음 한 번 찾아서 계정에 묶어 둬요
const rnd = () => crypto.randomInt(0, 2 ** 40) / 2 ** 40;
const BOTS = ['몽당연필', '젤리곰', '초코우유', '달고나', '새콤이', '콩떡', '바나나킥', '말랑이', '쫀드기', '호두과자', '알사탕', '메추리알', '깍두기', '뽀송이', '왕눈이', '꿀호떡', '소다팝', '감자칩', '망고', '찰떡이'];
const MAXM = 14, WAIT = 7000, day = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const mkCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...crypto.randomBytes(5)].map((x) => A[x % A.length]).join(''); };

// 트로피가 비슷한 사람끼리 묶어요. 처음엔 가까운 사람만 찾고, 기다릴수록 조금씩 더 넓게 찾아요
const gap = (x, now) => 50 + x.tr * 0.15 + (now - x.t) / 1000 * 25;
// 겨눈 곳: 20칸보다 길면 방향은 그대로 두고 길이만 줄여요 (가로세로를 따로 자르면 방향이 틀어져요)
const vec = (x, y) => { [x, y] = [x, y].map((v) => { v = Number(v); return Number.isFinite(v) ? Math.max(-1e6, Math.min(1e6, v)) : 0; }); const k = Math.min(1, 20 / (Math.hypot(x, y) || 1)); return [x * k, y * k]; };
const near = (q, x, now, max) => [x, ...q.filter((y) => y !== x && Math.abs(y.tr - x.tr) <= Math.max(gap(x, now), gap(y, now))).sort((a, b) => Math.abs(a.tr - x.tr) - Math.abs(b.tr - x.tr))].slice(0, max);
// 로봇도 트로피에 맞춰요: 레벨, 나오는 팡이 등급
const botRar = (tr) => (tr < 30 ? 1 : tr < 100 ? 3 : tr < 250 ? 4 : 5);
const botLv = (lv, tr) => Math.max(1, Math.min(9, Math.round((lv + Math.min(9, 1 + tr / 75)) / 2) + Math.floor(Math.random() * 3) - 1));

const { KEY: FKEY } = require('./popfaith.js');
module.exports = function createPop({ client, get, run, all, sendTo, nickOf, isAdmin = async () => false, isOnline = () => false, speed = 1, evStart = Number(process.env.POP_EVENT_START) || E.START }) {
  const evNow = () => E.at(Date.now(), evStart); // 이벤트 기간이 아니면 null
  const gifts = new Map(), lends = new Map(); // uid → [팡이]. gifts = 관리자 팡이와 선물, lends = 빌려준 보통 팡이
  async function init() {
    await client.executeMultiple(SCHEMA); await clan.init();
    for (const [nick, f] of GIFTS) { if (await get('SELECT 1 AS y FROM pop_gifts WHERE f = ?', [f])) continue; const l = await all('SELECT id FROM users WHERE TRIM(nickname) = ?', [nick]); if (l.length === 1) await run('INSERT OR IGNORE INTO pop_gifts (user_id, f) VALUES (?,?)', [l[0].id, f]); console.log(`팡이 선물(${f}): ${l.length === 1 ? '줬어요' : `계정이 ${l.length}개라 안 줬어요`}`); }
    for (const [t, M] of [['pop_gifts', gifts], ['pop_lends', lends]]) { M.clear(); for (const r of await all(`SELECT user_id, f FROM ${t}`)) M.set(r.user_id, [...(M.get(r.user_id) || []), r.f]); }
    for (const [a, b] of Object.entries({ cotton: 'comet', compa: 'curls', ruler: 'riza' })) if (lends.size) { for (const [id, l] of lends) if (l.includes(a)) { await run('INSERT OR IGNORE INTO pop_lends (user_id, f) VALUES (?,?)', [id, b]); await run('DELETE FROM pop_lends WHERE user_id = ? AND f = ?', [id, a]); lends.set(id, [...new Set(l.map((x) => (x === a ? b : x)))]); } } // 빌려준 것도 새 팡이로
    // 예전에는 닥터둠을 거두면 그 트로피가 사라졌어요. 닥터둠으로 이긴 기록이 있으면 가장 높았던 트로피만큼 되돌려요 (한 번만)
    for (const r of await all("SELECT user_id, data FROM pop_players WHERE data LIKE '%\"doom\"%'")) {
      let p; try { p = JSON.parse(r.data); } catch { continue; } const e = p.ev || {}, lost = (p.best || 0) - total(p); if (!p.f || p.f.doom || (p.kept && p.kept.doom) || lost <= 0 || (gifts.get(r.user_id) || []).includes('doom') || ![e, e.d, e.w].some((o) => o && o.s && Array.isArray(o.s.sf) && o.s.sf.includes('doom'))) continue;
      p.kept = { ...p.kept, doom: { lv: P.MAXLV, pp: 0, tr: lost } }; await save(r.user_id, p); console.log(`닥터둠 트로피를 되돌렸어요: ${lost}`);
    }
  }
  const S = (uid, o) => sendTo(uid, { type: 'pop', ...o });

  // ---------- 저장 (한 사람의 저장은 차례대로) ----------
  const jobs = new Map();
  function lock(uid, fn) { const j = (jobs.get(uid) || Promise.resolve()).catch(() => {}).then(fn); jobs.set(uid, j); j.catch(() => {}).finally(() => { if (jobs.get(uid) === j) jobs.delete(uid); }); return j; }
  const clan = require('./popclan')({ client, get, run, all, S, lock, isOnline });
  const fresh = () => ({ coins: 50, tok: 0, stars: 0, f: { pencil: { lv: 1, pp: 0, tr: 0 } }, box: { s: 1, b: 0, m: 0 }, road: [], best: 0, dry: 0, day: '', dayTok: 0, starDay: {}, plays: 0, wins: 0, sel: 'pencil' });
  async function load(uid) { const r = await get('SELECT data FROM pop_players WHERE user_id = ?', [uid]); let d = null; try { d = r && JSON.parse(r.data); } catch { /* 새로 */ } const p = P.swap({ ...fresh(), ...d }); const G = gifts.get(uid) || [], N = lends.get(uid) || [], put = (f, x) => { p.f = { ...p.f, [f]: { ...((p.kept && p.kept[f]) || { lv: P.BY[f].adm ? P.MAXLV : 1, pp: 0, tr: 0 }), ...x } }; if (p.kept) delete p.kept[f]; };
    const back = (f) => { const { lend, ...x } = p.f[f]; void lend; p.kept = { ...p.kept, [f]: x }; delete p.f[f]; if (p.sel === f) p.sel = 'pencil'; }; // 거둔 팡이: 레벨과 트로피는 보관해 둬요
    for (const f of G) if (P.BY[f] && !p.f[f]) put(f); for (const f of N) if (P.BY[f] && !p.f[f]) put(f, { lend: 1 });
    p.adm = await isAdmin(uid) || undefined; if (p.adm) { for (const f of [...P.F, ...P.ADM]) if (!P.own(p, f.id)) P.grant(p, f.id); for (const f of P.ADM) p.f[f.id].lv = P.MAXLV; } else for (const f of Object.keys(p.f)) if (P.BY[f] && (P.BY[f].adm ? !G.includes(f) : p.f[f].lend && !N.includes(f))) back(f); E.sync(p, evNow()); K.st(p); return p; }
  const total = (p) => [...Object.values(p.f), ...Object.values(p.kept || {})].reduce((a, x) => a + x.tr, 0); // 거둔 팡이의 트로피도 세요
  const save = (uid, p) => { p.best = Math.max(p.best, total(p)); return run('INSERT INTO pop_players (user_id, data, trophies) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, trophies = excluded.trophies', [uid, JSON.stringify({ ...p, adm: undefined }), total(p)]); };
  const show = (p) => ({ ...p, evt: evNow(), tr: total(p), today: p.day === day() ? p.dayTok : 0, stars1: Object.keys(P.MODES).filter((m) => p.starDay[m] !== day()) });

  // ---------- 방과 짝 찾기 ----------
  const live = new Map(), watch = new Map(); // uid → 경기 (watch = 친선 전투를 보고 있는 사람)
  const matches = new Set(), queues = new Map(), rooms = new Map(), inRoom = new Map(), invT = new Map();
  const mineF = (p, f) => (Object.hasOwn(p.f, f) ? f : Object.hasOwn(p.f, p.sel) ? p.sel : 'pencil');
  async function person(uid, f) { const p = await lock(uid, () => load(uid)); f = mineF(p, String(f)); return { uid, nick: await nickOf(uid), f, lv: p.f[f].lv, tr: p.f[f].tr, kit: P.kitOf(p.f[f], p.adm), sk: K.worn(p, f) }; }
  function unqueue(uid) { for (const [m, q] of queues) { const k = q.findIndex((x) => x.uid === uid); if (k >= 0) { q.splice(k, 1); if (!q.length) queues.delete(m); else tell(m, q); } } }
  const tell = (m, q) => { const now = Date.now(), max = P.MODES[qMode(m)].n; for (const x of q) { const n = near(q, x, now, max).length; if (n !== x.n) { x.n = n; S(x.uid, { a: 'q', mode: qMode(m), n, max, left: Math.max(0, Math.ceil((x.at - now) / 1000)) }); } } };
  // 줄 이름: 보통은 모드 이름, 레이드는 난이도마다 따로 'raid:2'
  const qKey = (m, lv) => (P.MODES[m].raid ? m + ':' + lvOf(lv) : m), qMode = (k) => k.split(':')[0], lvOf = (v) => (P.RAID.LV[v] && Number.isInteger(v) ? v : P.RAID.DEF);
  function pair() { // 오래 기다린 사람부터
    const now = Date.now(); for (const [key, q] of queues) { const mode = qMode(key), max = P.MODES[mode].n;
      for (const x of [...q]) { if (!q.includes(x)) continue; const ps = near(q, x, now, max); if (ps.length < max && now < x.at) continue; if (matches.size >= MAXM) { x.at = now + 3000; x.n = 0; continue; } for (const y of ps) q.splice(q.indexOf(y), 1); begin(mode, ps, { mix: 1, lv: Number(key.split(':')[1]) }); }
      if (!q.length) queues.delete(key); else tell(key, q); }
  }
  function outRoom(uid) {
    const r = rooms.get(inRoom.get(uid)); inRoom.delete(uid); if (!r) return; const me = r.ps.find((x) => x.uid === uid); r.ps = r.ps.filter((x) => x.uid !== uid);
    if (!r.ps.length) rooms.delete(r.code); else { if (r.host === uid) r.host = r.ps[0].uid; showRoom(r); if (me) tellRoom(r, { t: `${me.nick}님이 나갔어요` }); }
  }
  const showRoom = (r) => { for (const x of r.ps) S(x.uid, { a: 'room', code: r.code, mode: r.mode, vs: r.vs, lv: r.lv, map: r.map | 0, bots: r.bots, host: r.host, ps: r.ps.map(({ uid, nick, f, lv, s, sk }) => ({ uid, nick, f, lv, s, sk })) }); };
  // 파티 채팅: 파티가 있는 동안만 서버가 기억하고(최근 40줄) 어디에도 저장하지 않아요
  const tellRoom = (r, m) => { r.chat = [...(r.chat || []), m].slice(-40); for (const x of r.ps) S(x.uid, { a: 'say', m }); };
  const sayT = new Map(); // 도배 막기: 5초에 6번까지
  function say(uid, t) {
    const r = rooms.get(inRoom.get(uid)), me = r && r.ps.find((x) => x.uid === uid); if (!me) return; t = String(t ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, 120); if (!t) return;
    const now = Date.now(), l = (sayT.get(uid) || []).filter((x) => now - x < 5000); if (l.length >= 6) return S(uid, { a: 'no', t: '조금만 천천히 말해 주세요.' }); if (sayT.size > 2000) sayT.clear(); l.push(now); sayT.set(uid, l); tellRoom(r, { u: uid, n: me.nick, t });
  }
  // 친선 전투: 자리 s는 0부터(팀 = s ÷ 팀 인원), -1은 관전. 빈자리는 양 팀에 번갈아 채워요
  const SEATS = 6; // 관전 자리
  const BOTLV = [null, { lv: 2, err: 0.42 }, { lv: 5, err: 0.22 }, { lv: 9, err: 0.08 }];
  const emptySeat = (r) => { const M = P.MODES[r.mode]; for (let j = 0; j < M.team; j++) for (let t = 0; t < M.teams; t++) if (!r.ps.some((x) => x.s === t * M.team + j)) return t * M.team + j; return -1; };
  function fit(r) { if (!r.vs) return; const n = P.MODES[r.mode].n, got = new Set(), lost = []; for (const x of r.ps) { if (x.s === -1) continue; if (Number.isInteger(x.s) && x.s < n && !got.has(x.s)) got.add(x.s); else { x.s = -1; lost.push(x); } } for (const x of lost) x.s = emptySeat(r); }
  const calm = (r) => { if (r.vs && P.MODES[r.mode].raid) r.mode = 'gem'; }; // 레이드는 편을 나눠 싸우지 않아요
  const cap = (r) => (r.vs ? P.MODES[r.mode].n + SEATS : P.MODES[r.mode].team === 1 ? 10 : P.MODES[r.mode].team);

  function begin(mode, humans, o = {}) {
    const Md = P.MODES[mode], n = Md.n, slots = Array.from({ length: n }, (_, k) => ({ team: Math.floor(k / Md.team), p: null })), hs = [...humans].sort((a, b) => (o.mix ? b.tr - a.tr : 0));
    if (o.vs) for (const h of hs) slots[h.s].p = h; else if (o.mix) { const order = [...slots].sort((a, b) => slots.indexOf(a) % Md.team - slots.indexOf(b) % Md.team || (a.team - b.team) * (slots.indexOf(a) % Md.team % 2 ? -1 : 1)); hs.forEach((h, k) => { order[k].p = h; }); } else hs.forEach((h, k) => { slots[k].p = h; });
    const avg = hs.reduce((a, h) => a + h.lv, 0) / hs.length, tr = hs.reduce((a, h) => a + h.tr, 0) / hs.length, B = o.vs ? BOTLV[o.bots] : null, pool = P.F.filter((f) => o.vs || f.rar <= botRar(tr)), names = [...BOTS].sort(() => Math.random() - 0.5);
    const people = slots.filter((q) => q.p || !o.vs || B).map(({ team, p }) => (p ? { ...p, team } : { uid: 0, nick: names.pop() || '로봇', f: pool[Math.floor(Math.random() * pool.length)].id, lv: B ? B.lv : botLv(avg, tr), team })).map((p) => (p.uid ? p : { ...p, kit: P.botKit(p.lv, Math.random) }));
    const m = new Match(mode, o.map || 1 + Math.floor(Math.random() * P.mapN(mode)), people, undefined, Md.raid ? { lv: o.lv, cut: P.RAID.LV[lvOf(o.lv)].boss ? 0 : P.RAID.cut } : {}); m.vs = !!o.vs; m.watch = new Map(); m.room = o.room || null; m.tr = tr;
    for (const u of m.u) u.ai.err = B ? B.err : Math.max(0.07, 0.34 - tr * 0.0007) + (u.team === 0 && hs.length < n ? 0.02 : 0); // 트로피가 높을수록 로봇이 잘 쏴요
    matches.add(m); for (const u of m.u) if (u.uid) { live.set(u.uid, m); S(u.uid, { a: 'start', ...m.intro(u), vs: m.vs }); }
    for (const uid of o.watch || []) { m.watch.set(uid, m.u.find((u) => u.uid) || m.u[0]); watch.set(uid, m); spec(uid, m); }
    return m;
  }
  // ---------- 관전 ----------
  const spec = (uid, m) => { const u = m.watch.get(uid); S(uid, { a: 'start', ...m.intro(u), ...(m.M.surv ? {} : { team: 0 }), vs: true, spec: 1 }); };
  function look(m, uid, d) { const l = m.u.filter((u) => !u.dead || u.back), i = l.indexOf(m.watch.get(uid)); if (l.length) m.watch.set(uid, l[((i < 0 ? 0 : i + d) + l.length) % l.length]); }
  function unwatch(uid) { const m = watch.get(uid); if (!m) return; watch.delete(uid); m.watch.delete(uid); }
  function tick() {
    if (queues.size && ++beat % 5 === 0) pair();
    for (const m of matches) {
      try { m.step(); } catch (e) { console.error('팡팡 오류:', e); m.over = { win: -1, rank: [...new Set(m.u.map((u) => u.team))], broken: 1 }; }
      try { for (const u of m.u) if (u.uid && !u.gone && !u.done) S(u.uid, { a: 't', ...m.view(u) });
      for (const uid of m.watch.keys()) { const f = m.watch.get(uid); if (f.dead && !f.back && !m.over) look(m, uid, 0); const u = m.watch.get(uid); S(uid, { a: 't', ...m.view(u, true), you: u.id }); } } catch (e) { console.error('팡팡 화면 오류:', e); m.over = m.over || { win: -1, rank: [...new Set(m.u.map((u) => u.team))], broken: 1 }; } // 한 판이 잘못돼도 다른 판은 멈추지 않아요
      if (m.M.surv && !m.over && m.rank.length) for (const u of m.u) if (u.uid && !u.done && m.rank.includes(u.team)) settle(m, u).catch((e) => console.error('팡팡 저장 오류:', e.message)); // 탈락하면 바로 결과
      if (m.over) { matches.delete(m); end(m).catch((e) => console.error('팡팡 저장 오류:', e.message)); }
    }
  }
  let beat = 0, last = performance.now(), acc = 0; // 서버 시계가 고쳐져도 안 멈추는 시계를 써요. 늦어져도 실제 시간에 맞춰 따라가요
  const timer = setInterval(() => { const n = performance.now(), all = acc + (n - last) / 1000 * speed; acc = Math.min(0.25 * speed, all); last = n; const lost = (all - acc) / DT; if (lost > 0.01) for (const m of matches) for (const u of m.u) if (u.inq) u.bank = Math.min(14, (u.bank ?? 6) + lost); // 서버가 잠깐 멈췄던 만큼은 밀린 걸음을 따라잡게 해 줘요
    while (acc >= DT) { acc -= DT; tick(); } }, 25); timer.unref();

  // ---------- 결과 ----------
  async function end(m) {
    const Md = m.M, best = Md.surv ? null : m.u.filter((u) => (Md.raid ? !u.team : m.over.win < 0 || u.team === m.over.win)).sort((a, b) => b.dealt + b.kills * 1500 - a.dealt - a.kills * 1500)[0];
    await Promise.all(m.u.filter((u) => u.uid && !u.done).map((u) => settle(m, u, best)));
    if (m.watch.size) { const w = Md.surv ? m.over.rank[0] : m.over.win, st = m.u.map((v) => ({ id: v.id, k: v.kills, d: v.deaths, n: Math.round(v.dealt) })); for (const uid of [...m.watch.keys()]) { unwatch(uid); S(uid, { a: 'end', spec: 1, vs: true, mode: m.mode, res: 1, win: w, names: Md.surv ? m.u.filter((u) => u.team === w).map((u) => u.nick) : null, team: Md.surv ? w : 0, best: best ? best.id : -1, st }); } }
    const room = m.room && rooms.get(m.room); if (room) { room.on = false; showRoom(room); }
  }
  // 저장이 느리거나 안 돼도 화면은 바로 '경기 끝'을 알고, 결과는 꼭 받아요. 안 그러면 끝난 경기장에서 혼자 걸어 다니게 돼요
  const fin = new Map(); // uid → 방금 끝난 경기 { c: 화면 번호, r: 결과(저장 중이면 null), t }
  const again3 = async (fn) => { for (let k = 0; ; k++) try { return await fn(); } catch (e) { if (k >= 2) throw e; await new Promise((r) => setTimeout(r, 500 * (k + 1))); } };
  const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('저장이 너무 오래 걸려요')), ms); })]).finally(() => clearTimeout(t)); };
  async function settle(m, u, best) {
      const Md = m.M; u.done = true; u.bot = true; if (live.get(u.uid) === m) live.delete(u.uid);
      const teams = new Set(m.u.map((v) => v.team)).size, rank = Md.surv ? teams - m.rank.indexOf(u.team) : 0, res = Md.surv ? (rank <= teams / 2 ? 1 : -1) : m.over.win < 0 ? 0 : m.over.win === u.team ? 1 : -1;
      const r = { a: 'end', mode: m.mode, res, rank, teams, score: Md.surv ? null : m.safes ? m.safes.map((z) => z.hp) : m.score.map((v) => Math.floor(v)), team: u.team, best: best ? best.id : -1, f: u.f, st: m.u.map((v) => ({ id: v.id, k: v.kills, d: v.deaths, n: Math.round(v.dealt) })), tr: 0, tok: 0, coins: 0, star: 0, vs: m.vs, room: m.room, ...(m.lv ? { lv: m.lvN, crash: m.over.crash } : {}) };
      const F = { c: u.cid || 0, r: null, t: Date.now() }; if (fin.size > 500) for (const [k, v] of fin) if (Date.now() - v.t > 60000) fin.delete(k); if (!u.gone || u.lost) fin.set(u.uid, F); if (!u.gone) S(u.uid, { a: 'over' });
      if (!m.vs && !(m.over && m.over.broken)) await within(9000, lock(u.uid, async () => {
        const p = await again3(() => load(u.uid)), o = p.f[u.f]; if (!o) return; const before = o.tr;
        if (!Md.raid) o.tr = Math.max(0, o.tr + (u.gone ? -Math.max(2, Math.abs(P.teamTr(-1, o.tr))) : u.acts < 15 ? Math.min(0, Md.surv ? P.survTr(rank, Md.teams, o.tr) : P.teamTr(res, o.tr)) : Md.surv ? P.survTr(rank, Md.teams, o.tr) : P.teamTr(res, o.tr))); r.tr = o.tr - before;
        if (!u.gone && u.acts >= 15) { // 가만히 있으면 보상이 없어요
          if (p.day !== day()) { p.day = day(); p.dayTok = 0; }
          const want = Md.surv ? P.survTok(rank, Md.teams) : res > 0 ? P.TOK.win : res ? P.TOK.lose : P.TOK.draw; r.tok = Math.min(want, Math.max(0, P.DAYTOK - p.dayTok)); p.dayTok += r.tok; p.tok += r.tok; r.coins = res > 0 ? 6 : 3; p.coins += r.coins;
          if (res > 0) { p.wins++; if (!Md.raid && p.starDay[m.mode] !== day()) { p.starDay[m.mode] = day(); p.stars++; r.star = 1; } }
          while (p.tok >= P.BOX.s.tok) { p.tok -= P.BOX.s.tok; p.box.s++; r.box = (r.box || 0) + 1; } while (p.stars >= P.BOX.b.star) { p.stars -= P.BOX.b.star; p.box.b++; r.big = (r.big || 0) + 1; }
          r.ev = E.count(p, evNow(), { mode: m.mode, win: res > 0 && (!Md.surv || rank <= Md.teams / 2), kills: u.kills, deaths: u.deaths, dealt: u.dealt, sup: u.nS || 0, gad: u.nG || 0, best: best === u, rank, f: u.f, party: m.u.some((v) => v !== u && v.uid && v.team === u.team) && !!m.room, score: Md.surv || m.safes ? null : [m.score[u.team], m.score[1 - u.team]].map(Math.floor), safe: m.safes ? m.safes[u.team].hp / m.safes[u.team].max : 0, boss: m.lv && m.lv.boss ? `${E.FAITH.BOSS}을` : '' });
          if (m.lv && m.lv.boss && res > 0) { const T = evNow(); E.faithWin(p, T); r.faith = T && E.faithQ(E.dday(T)) && !E.faithOf(p).a[E.dday(T)] ? 1 : 0; } // 심연의 암흑을 깨면 오늘의 질문이 열려요
        }
        else r.idle = 1;
        p.plays++; await again3(() => save(u.uid, p)); r.me = show(p);
      })).catch((e) => { console.error('팡팡 저장 오류:', e.message); Object.assign(r, { fail: 1, tr: 0, tok: 0, coins: 0, star: 0, box: 0, big: 0, ev: undefined }); });
      F.r = r; if (!u.gone) S(u.uid, r); else if (u.lost) outRoom(u.uid);
  }

  // ---------- 실시간 ----------
  async function ws(uid, m) {
    const M = live.get(uid), u = M && M.u.find((x) => x.uid === uid);
    if (m.a === 'in') { if (!u || M.over || u.gone) return; M.push(u, Array.isArray(m.l) ? m.l.slice(-12) : [[m.x, m.y]], m.n | 0, m.c | 0); return; }
    // f: 쏘기. e는 물줄기에서 손을 뗌, w는 파도가 갈 곳
    if (m.a === 'f') { if (!u || M.over || u.gone) return; const [vx, vy] = vec(m.x, m.y); if (m.e) { if (u.hose) u.hose.end = 1; return; } if (m.w) { if (u.tide) u.steer = [vx, vy, M.t]; return; } if (M.act(() => M.fire(u, vx, vy, !!m.s, !!m.q))) { u.acts += 2; if (m.s) u.nS = (u.nS || 0) + 1; } return; }
    if (m.a === 'g' || m.a === 'h') { if (!u || M.over || u.gone) return; const [vx, vy] = vec(m.x, m.y); if (M.act(() => (m.a === 'h' ? M.hyper(u) : M.gadget(u, vx, vy)))) { u.acts += 2; if (m.a === 'g') u.nG = (u.nG || 0) + 1; } return; }
    if (m.a === 'cr' || m.a === 'skip') { if (u && M.cut && !u.gone) (m.a === 'cr' ? M.cut.ready : M.cut.skip).add(uid); return; } // 레이드 시작 애니메이션: 볼 준비가 됐어요 / 건너뛸래요
    if (m.a === 'say') return say(uid, m.t); // 경기 중에도 관전 중에도 돼요
    if (watch.has(uid)) { const w = watch.get(uid); if (m.a === 'hi') spec(uid, w); else if (m.a === 'sp') look(w, uid, m.d < 0 ? -1 : 1); else if (m.a === 'quit') unwatch(uid); else if (m.a === 'out') { unwatch(uid); outRoom(uid); S(uid, { a: 'idle' }); } return; }
    if (m.a === 'hi') { if (u && !M.over) { u.gone = u.lost = false; u.bot = false; if ((m.c | 0) === (u.cid || 0)) { u.inq = null; u.seq = 0; u.cid = undefined; } S(uid, { a: 'start', ...M.intro(u), vs: M.vs, to: m.c | 0 || -1 }); } else { const F = fin.get(uid); if (F && m.c && F.c === (m.c | 0) && Date.now() - F.t < 60000) { S(uid, F.r || { a: 'over' }); return; } /* 끊긴 사이에 경기가 끝났으면 결과를 다시 보내요 */ if (rooms.has(inRoom.get(uid))) showRoom(rooms.get(inRoom.get(uid))); if (!rooms.has(inRoom.get(uid)) || m.c) S(uid, { a: rooms.has(inRoom.get(uid)) ? 'left' : 'idle' }); } { const r = rooms.get(inRoom.get(uid)); if (r && r.chat) S(uid, { a: 'say', l: r.chat }); } return; }
    if (m.a === 'quit') { if (u) quit(uid); return; }
    if (m.a === 'cancel') return unqueue(uid);
    if (m.a === 'emo') { if (u && Date.now() - (u.emoT || 0) > 1500) { u.emoT = Date.now(); const k = Math.max(0, Math.min(5, m.k | 0)); for (const o of M.u) if (o.uid && !o.gone && (o.team === u.team || M.sees(o.team, u))) S(o.uid, { a: 'emo', id: u.id, k }); } return; }
    if (M && !M.over) return;
    if (m.a === 'q') { const mode = String(m.mode); if (!Object.hasOwn(P.MODES, mode)) return; unqueue(uid); outRoom(uid); const x = await person(uid, m.f); if (live.has(uid)) return; unqueue(uid); const key = qKey(mode, m.lv); if (!queues.has(key)) queues.set(key, []); const q = queues.get(key); q.push({ ...x, t: Date.now(), at: Date.now() + WAIT }); return tell(key, q); }
    if (m.a === 'mk') { unqueue(uid); outRoom(uid); const x = await person(uid, m.f); let code; do code = mkCode(); while (rooms.has(code)); const r = { code, mode: Object.hasOwn(P.MODES, String(m.mode)) ? String(m.mode) : 'gem', vs: !!m.vs, lv: lvOf(m.lv), map: 0, bots: 2, host: uid, ps: [x] }; calm(r); fit(r); rooms.set(code, r); inRoom.set(uid, code); return showRoom(r); }
    if (m.a === 'inv') { // 파티 초대: 지금 디톡에 있는 사람에게 바로 알려요
      const to = Number(m.uid); if (!Number.isInteger(to) || to === uid) return; if (!isOnline(to)) return S(uid, { a: 'no', t: '지금 디톡에 없는 친구예요.' });
      if (live.has(to) || watch.has(to)) return S(uid, { a: 'no', t: '지금 경기 중인 친구예요.' });
      const k = uid + '>' + to; if (Date.now() - (invT.get(k) || 0) < 8000) return S(uid, { a: 'no', t: '방금 초대했어요. 조금만 기다려 주세요.' }); if (invT.size > 5000) invT.clear(); invT.set(k, Date.now());
      if (await get('SELECT 1 AS x FROM blocks WHERE (user_id = ? AND target_id = ?) OR (user_id = ? AND target_id = ?)', [to, uid, uid, to])) return S(uid, { a: 'no', t: '지금은 이 친구를 초대할 수 없어요.' });
      if (!rooms.has(inRoom.get(uid))) await ws(uid, { a: 'mk', mode: m.mode, f: m.f, vs: m.vs, lv: m.lv }); const r = rooms.get(inRoom.get(uid)); if (!r) return; if (r.ps.length >= cap(r)) return S(uid, { a: 'no', t: '파티가 꽉 찼어요.' }); if (r.ps.some((x) => x.uid === to)) return;
      S(to, { a: 'inv', uid, nick: await nickOf(uid), code: r.code, mode: r.mode, vs: r.vs }); return S(uid, { a: 'ok', t: '초대를 보냈어요!' });
    }
    if (m.a === 'jn') { const r = rooms.get(String(m.code || '').trim().toUpperCase()); if (!r) return S(uid, { a: 'no', t: '방을 찾을 수 없어요. 코드를 확인해 주세요.' }); const x = await person(uid, m.f); if (!rooms.has(r.code)) return; if (!r.ps.some((y) => y.uid === uid) && r.ps.length >= cap(r)) return S(uid, { a: 'no', t: '방이 꽉 찼어요.' }); unqueue(uid); if (inRoom.get(uid) !== r.code) outRoom(uid); { const o = r.ps.find((y) => y.uid === uid); if (o) x.s = o.s; } const nw = !r.ps.some((y) => y.uid === uid); r.ps = r.ps.filter((y) => y.uid !== uid); r.ps.push(x); fit(r); inRoom.set(uid, r.code); showRoom(r); if (nw) { tellRoom(r, { t: `${x.nick}님이 들어왔어요` }); S(uid, { a: 'say', l: r.chat }); } return; }
    const r = rooms.get(inRoom.get(uid)); if (!r) return;
    if (m.a === 'out') { outRoom(uid); return S(uid, { a: 'idle' }); }
    if (m.a === 'pick') { const x = await person(uid, m.f), k = r.ps.findIndex((y) => y.uid === uid); if (k >= 0) { x.s = r.ps[k].s; r.ps[k] = x; } return showRoom(r); }
    if (m.a === 'seat') { // 친선 전투 자리 옮기기: 나는 빈자리로, 방장은 누구든 (자리가 차 있으면 서로 바꿔요)
      const who = m.uid == null ? uid : Number(m.uid), x = r.ps.find((y) => y.uid === who), s = Number(m.s); if (!r.vs || !x || (who !== uid && r.host !== uid) || !Number.isInteger(s) || s < -1 || s >= P.MODES[r.mode].n) return;
      const y = s >= 0 && r.ps.find((q) => q.s === s && q !== x); if (y && r.host !== uid) return; if (s === -1 && x.s !== -1 && r.ps.filter((q) => q.s === -1).length >= SEATS) return S(uid, { a: 'no', t: '관전 자리가 꽉 찼어요.' }); if (y) y.s = x.s; x.s = s; return showRoom(r);
    }
    if (r.host !== uid) return;
    if (m.a === 'kick') { const k = Number(m.uid); if (k === uid || !r.ps.some((x) => x.uid === k)) return; if (live.has(k) || watch.has(k)) return S(uid, { a: 'no', t: '아직 경기 중인 친구예요.' }); outRoom(k); S(k, { a: 'idle' }); S(k, { a: 'no', t: '방장이 방에서 내보냈어요.' }); return; }
    if (m.a === 'set') { const o = { mode: r.mode, vs: r.vs, map: r.map }; if (Number.isInteger(m.map) && m.map >= 0 && m.map <= P.mapN(P.MODES[m.mode] ? m.mode : r.mode)) r.map = m.map; if (Number.isInteger(m.bots) && m.bots >= 0 && m.bots < BOTLV.length) r.bots = m.bots; if (m.lv != null) r.lv = lvOf(m.lv); if (Object.hasOwn(P.MODES, String(m.mode))) r.mode = String(m.mode); if (r.map > P.mapN(r.mode)) r.map = 0; if (m.vs != null) r.vs = !!m.vs; calm(r); if (r.ps.length > cap(r)) { Object.assign(r, o); S(uid, { a: 'no', t: r.vs ? '이 모드로 하기엔 사람이 너무 많아요.' : '사람이 너무 많아요. 친선 전투로 하면 더 많이 놀 수 있어요.' }); } else fit(r); return showRoom(r); }
    if (m.a === 'go') { if (matches.size >= MAXM) return S(uid, { a: 'no', t: '지금 경기가 너무 많아요. 잠시 후 다시 해 주세요.' }); if (r.ps.some((x) => live.has(x.uid) || watch.has(x.uid))) return S(uid, { a: 'no', t: '아직 경기 중인 친구가 있어요.' }); 
      if (r.vs) { const pl = r.ps.filter((x) => x.s >= 0), T = P.MODES[r.mode].team; if (!pl.length) return S(uid, { a: 'no', t: '싸울 사람이 한 명은 있어야 해요.' }); if (!r.bots && new Set(pl.map((x) => Math.floor(x.s / T))).size < 2) return S(uid, { a: 'no', t: '상대 팀에도 한 명은 있어야 해요. 로봇을 켜도 돼요.' }); }
      const hs = []; for (const x of [...r.ps]) if (!r.vs || x.s >= 0) hs.push(await person(x.uid, x.f)); if (r.vs) for (const h of hs) h.s = (r.ps.find((x) => x.uid === h.uid) || {}).s; const still = hs.filter((x) => r.ps.some((y) => y.uid === x.uid) && !live.has(x.uid) && (!r.vs || (x.s >= 0 && x.s < P.MODES[r.mode].n))); if (!still.length || !rooms.has(r.code)) return; r.on = true; begin(r.mode, still, { vs: r.vs, lv: r.lv, room: r.code, map: r.vs ? r.map : 0, bots: r.bots, watch: r.vs ? r.ps.filter((x) => x.s === -1).map((x) => x.uid) : [] }); }
  }
  function quit(uid) { unwatch(uid); const M = live.get(uid), u = M && M.u.find((x) => x.uid === uid); if (!u || u.done) return; u.gone = true; u.bot = true; live.delete(uid); S(uid, { a: 'left' }); } // 같은 계정의 다른 화면도 같이 나가요
  // 연결이 끊기면 로봇이 대신하고, 다시 들어오면 이어서 해요
  function drop(uid) { unqueue(uid); unwatch(uid); const M = live.get(uid), u = M && M.u.find((x) => x.uid === uid); if (u) { u.gone = u.lost = true; u.bot = true; } else outRoom(uid); }

  // ---------- 주소 ----------
  function routes(app, auth, wrap, bad) {
    app.get('/api/pop/me', auth, wrap(async (req, res) => { const [c, p] = await Promise.all([clan.of(req.user.id), lock(req.user.id, () => load(req.user.id))]); res.json({ ...show(p), clan: c ? { id: c.id, name: c.name, ic: c.ic } : null }); }));
    clan.routes(app, auth, wrap, bad);
    // D-1부터 열리는 장면. 그 전에는 없는 주소처럼 답해요
    const NEXT = { 'last.js': 'text/javascript', 'tree.webp': 'image/webp', 'face.webp': 'image/webp' };
    app.get('/api/pop/next/:file', auth, (req, res) => { const f = req.params.file, T = evNow(); if (!Object.hasOwn(NEXT, f) || !T || E.dday(T) > 1) return res.status(404).json({ error: '없는 주소예요.' }); res.set('Cache-Control', 'private, max-age=3600'); res.type(NEXT[f]); res.sendFile(path.join(__dirname, 'next', f), { cacheControl: false }, (e) => { if (e && !res.headersSent) res.status(404).end(); }); });
    app.get('/api/pop/rank', auth, wrap(async (req, res) => { const rows = await all('SELECT p.user_id, p.trophies, u.nickname FROM pop_players p JOIN users u ON u.id = p.user_id WHERE p.trophies > 0 ORDER BY p.trophies DESC, p.user_id LIMIT 50'); res.json({ list: rows.map((r) => ({ id: r.user_id, nick: r.nickname, tr: r.trophies })) }); }));
    const act = (path, fn) => app.post('/api/pop/' + path, auth, wrap(async (req, res) => { const r = await lock(req.user.id, async () => { const p = await load(req.user.id), o = await fn(p, req.body || {}); if (typeof o === 'string') return o; await save(req.user.id, p); return { ...o, me: show(p) }; }); return typeof r === 'string' ? bad(res, r) : res.json(r); }));
    act('box', (p, b) => { const k = String(b.k); if (!Object.hasOwn(P.BOX, k) || !(p.box[k] > 0)) return '열 수 있는 상자가 없어요.'; p.box[k]--; return { got: P.roll(p, k, rnd) }; });
    act('up', (p, b) => { const f = String(b.f), o = Object.hasOwn(p.f, f) ? p.f[f] : null; if (!o) return '아직 없는 팡이예요.'; const u = P.UP[o.lv - 1]; if (!u) return '이미 최고 레벨이에요.'; if (o.pp < u.pp) return '파워 포인트가 부족해요. 상자에서 나와요.'; if (p.coins < u.coin) return '코인이 부족해요.'; o.pp -= u.pp; p.coins -= u.coin; o.lv++; return {}; });
    act('road', (p, b) => { const i = Number(b.i), r = P.ROAD[i]; if (!Number.isInteger(i) || !r) return '없는 보상이에요.'; if (p.road.includes(i)) return '이미 받았어요.'; if (Math.max(p.best, total(p)) < r.at) return '트로피를 더 모아야 해요.'; p.road.push(i); if (r.k === 'c') p.coins += r.v; else if (r.k === 'f') { if (P.own(p, r.v)) p.coins += 100; else P.grant(p, r.v); } else p.box[r.k] += r.v; return { got: r }; });
    act('part', (p, b) => { // 가젯·스타파워·기어·하이퍼차지: 없으면 코인으로 사고, 있으면 끼워요
      const f = String(b.f), o = Object.hasOwn(p.f, f) ? p.f[f] : null, k = String(b.k), i = Number(b.i); if (!o) return '아직 없는 팡이예요.'; if (!Object.hasOwn(P.PART, k) || !Number.isInteger(i) || i < 0 || i >= P.PART[k].n || (k === 'g' && !P.BY[f].gad[i]) || (k === 's' && !P.BY[f].stars[i])) return '없는 부품이에요.';
      const T = P.PART[k]; if (!p.adm && o.lv < T.lv) return `${T.name}은(는) ${T.lv}레벨부터 쓸 수 있어요.`; let buy = false;
      if (!P.owns(o, k, i, p.adm)) { if (p.coins < T.coin) return '코인이 부족해요.'; p.coins -= T.coin; o.own = o.own || {}; o.own[k] = [...(o.own[k] || []), i]; buy = true; }
      o.use = o.use || {}; if (k === 'r') { const L = o.use.r || []; o.use.r = L.includes(i) && !buy ? L.filter((x) => x !== i) : [...L, i].slice(-P.slots(p.adm ? 9 : o.lv)); } else if (k !== 'h') o.use[k] = i; return { buy };
    });
    // ---------- 관리자 팡이 빌려주기 (관리자만) ----------
    app.get('/api/pop/gifts', auth, wrap(async (req, res) => { if (!(await isAdmin(req.user.id))) return bad(res, '관리자만 할 수 있어요.'); const f = String(req.query.f); if (!Object.hasOwn(P.BY, f)) return bad(res, '없는 팡이예요.'); const ids = [...(P.BY[f].adm ? gifts : lends)].filter(([, l]) => l.includes(f)).map(([id]) => id), own = [], kept = {}, est = {}, now = {}; // est = 가장 높았던 트로피와 지금의 차이 (거두면서 사라졌을 수 있는 만큼)
      for (const r of await all('SELECT user_id, data FROM pop_players')) { let d; try { d = JSON.parse(r.data); } catch { continue; } if (!P.BY[f].adm && d.f && P.own(d, f)) own.push(r.user_id); if (d.kept && d.kept[f] && d.kept[f].tr) kept[r.user_id] = d.kept[f].tr;
        if (P.BY[f].adm && d.f && !(await isAdmin(r.user_id))) { const n = (d.best || 0) - total(d); if (n > 0) est[r.user_id] = n; if (d.f[f]) now[r.user_id] = d.f[f].tr; } } res.json({ ids: ids.filter((i) => !own.includes(i)), own, kept, est, now }); }));
    app.post('/api/pop/restore', auth, wrap(async (req, res) => { // 거두면서 사라진 트로피를 관리자가 직접 맞춰 줘요. tr = 그 팡이의 트로피 (더하기가 아니라 정하기)
      if (!(await isAdmin(req.user.id))) return bad(res, '관리자만 할 수 있어요.'); const b = req.body || {}, uid = Number(b.uid), f = P.ADM.find((x) => x.id === b.f), tr = b.tr; if (!f || !Number.isInteger(uid)) return bad(res, '없는 팡이예요.'); if (!Number.isInteger(tr) || tr < 0 || tr > 3000) return bad(res, '트로피는 0부터 3000까지 숫자로 적어 주세요.');
      if (await isAdmin(uid)) return bad(res, '관리자는 바꿀 수 없어요.'); if (!(await get('SELECT 1 AS y FROM pop_players WHERE user_id = ?', [uid]))) return bad(res, '아직 팡팡을 안 해 본 친구예요.');
      const sum = await lock(uid, async () => { const p = await load(uid); if (p.f[f.id]) p.f[f.id].tr = tr; else p.kept = { ...p.kept, [f.id]: { lv: P.MAXLV, pp: 0, ...(p.kept && p.kept[f.id]), tr } }; await save(uid, p); return total(p); });
      S(uid, { a: 'mine', t: `🏆 "${f.name}"의 트로피가 ${tr}이(가) 됐어요!` }); res.json({ tr, total: sum });
    }));
    app.post('/api/pop/gift', auth, wrap(async (req, res) => {
      if (!(await isAdmin(req.user.id))) return bad(res, '관리자만 할 수 있어요.'); const b = req.body || {}, uid = Number(b.uid), f = [...P.ADM, ...P.F].find((x) => x.id === b.f), on = b.on === true; if (!f || !Number.isInteger(uid)) return bad(res, '없는 팡이예요.');
      if (!(await get('SELECT 1 AS y FROM users WHERE id = ?', [uid]))) return bad(res, '없는 친구예요.'); if (await isAdmin(uid)) return bad(res, '관리자는 이미 다 가지고 있어요.');
      const did = await lock(uid, async () => {
        const M = f.adm ? gifts : lends, T = f.adm ? 'pop_gifts' : 'pop_lends', l = M.get(uid) || []; if (!f.adm && P.own(await load(uid), f.id)) return on ? '이미 가지고 있는 팡이예요.' : '직접 얻은 팡이라서 거둘 수 없어요.'; if (l.includes(f.id) === on) return false;
        if (on) { await run(`INSERT OR IGNORE INTO ${T} (user_id, f) VALUES (?,?)`, [uid, f.id]); M.set(uid, [...l, f.id]); return true; }
        await run(`DELETE FROM ${T} WHERE user_id = ? AND f = ?`, [uid, f.id]); M.set(uid, l.filter((x) => x !== f.id)); if (await get('SELECT 1 AS y FROM pop_players WHERE user_id = ?', [uid])) await save(uid, await load(uid)); return true;
      });
      if (typeof did === 'string') return bad(res, did);
      if (did && !on) { // 방이나 짝 찾기에서 고르고 있었으면 바로 바꿔요. 하던 경기는 끝까지 해요
        for (const q of queues.values()) for (const x of q) if (x.uid === uid) Object.assign(x, await person(uid, x.f)); const r = rooms.get(inRoom.get(uid)), x = r && r.ps.find((y) => y.uid === uid); if (x) { Object.assign(x, await person(uid, x.f)); showRoom(r); }
      }
      if (did) S(uid, { a: 'mine', t: on ? `🎁 "${f.name}"을(를) 쓸 수 있게 됐어요!` : `"${f.name}"은(는) 이제 쓸 수 없어요.` }); res.json({ on });
    }));
    // ---------- 이벤트 뽑기 ----------
    act('ev/pull', (p, b) => { if (!evNow()) return '이벤트가 끝났어요.'; const n = Number(b.n); if (n !== 1 && n !== 10) return '1번이나 10번만 뽑을 수 있어요.'; if (p.ev.b < E.COST * n) return '여우폭탄 구슬이 부족해요. 퀘스트를 깨면 받을 수 있어요.'; return { got: E.pull(p, n, rnd) }; });
    act('ev/pick', (p, b) => { if (!evNow()) return '이벤트가 끝났어요.'; const f = String(b.f); if (!E.PICKS.includes(f)) return '레제와 시부키 중에서 골라 주세요.'; if (!E.canPick(p.ev)) return `${E.GOAL}번을 뽑으면 고를 수 있어요.`; p.ev.k++; return { got: [E.give(p, f)] }; });
    act('next/claim', (p, b) => { const T = evNow(); if (!T) return '이벤트가 끝났어요.'; const r = E.claim(p, T, String(b.pick || '')); return typeof r === 'string' ? r : { claim: r }; });
    act('faith/answer', (p, b) => { const T = evNow(); if (!T) return '이벤트가 끝났어요.'; const r = E.faithAnswer(p, T, b.i, b.d, FKEY); return typeof r === 'string' ? r : { ans: r }; });
    // ---------- 스킨: 코인으로 뽑고 갈아입어요 ----------
    act('skin/pull', (p, b) => { if (!evNow()) return '스킨 뽑기가 끝났어요.'; const n = Number(b.n), ban = String(b.ban || 'sea'); if (!Object.hasOwn(K.BAN, ban)) return '없는 배너예요.'; if (n !== 1 && n !== 10) return '1번이나 10번만 뽑을 수 있어요.'; if (!K.left(p, ban).length) return '이 배너의 스킨을 모두 모았어요!'; if (p.coins < K.COST * n) return '코인이 부족해요.'; return { got: K.pull(p, n, rnd, ban) }; });
    act('skin/wear', (p, b) => (K.wear(p, String(b.f), b.id ? String(b.id) : '') ? {} : '입을 수 없는 스킨이에요.'));
    act('skin/seen', (p, d) => { const b = K.BAN[Object.hasOwn(K.BAN, d.ban) ? d.ban : 'sea']; K.st(p)[b.film] = 1; return {}; });
    act('ev/seen', (p) => { if (p.ev) p.ev.seen = 1; return {}; });
    act('sel', (p, b) => { const f = String(b.f); if (!Object.hasOwn(p.f, f)) return '아직 없는 팡이예요.'; p.sel = f; return {}; });
  }
  async function removeUser(t, uid) { quit(uid); unqueue(uid); outRoom(uid); await clan.removeUser(t, uid); await t.execute({ sql: 'DELETE FROM pop_players WHERE user_id = ?', args: [uid] }); for (const x of ['pop_gifts', 'pop_lends']) await t.execute({ sql: `DELETE FROM ${x} WHERE user_id = ?`, args: [uid] }); gifts.delete(uid); lends.delete(uid); }
  return { init, routes, ws, drop, removeUser, load };
};
module.exports.near = near;
module.exports.vec = vec;
