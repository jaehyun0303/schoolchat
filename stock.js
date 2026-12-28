'use strict';
// 📈 디톡 주식 놀이터 — 가짜 돈으로 하는 모의 주식. 회사도 뉴스도 모두 지어낸 거예요.
// 가격은 4초에 한 번 움직여요. 보는 사람이 없으면 멈춰 있다가, 누가 열면 그동안 지난 만큼 한꺼번에 계산해요(서버를 아끼려고요).
const crypto = require('node:crypto');
const TICK = 4000, BAR = 15, KEEP = 240, CASH = 1000000, MAXBACK = 21600; // 봉 하나 = 1분, 4시간 치 보관, 최대 하루 치를 따라잡아요
// v: 출렁임, base: 원래 값(너무 멀어지면 조금씩 돌아와요)
const CO = [
  ['tteok', '떡볶이나라', '🌶️', '분식', 12000, 1], ['gum', '말랑젤리', '🍬', '간식', 4300, 1.5], ['milk', '초코우유공방', '🥛', '간식', 8700, 0.7], ['pencil', '몽당연필', '✏️', '문구', 2500, 0.8], ['robot', '깡통로봇', '🤖', '기술', 48000, 1.6],
  ['rocket', '달토끼로켓', '🚀', '우주', 31000, 2.4], ['cat', '냥냥엔터', '🐱', '연예', 22000, 1.8], ['bus', '붕붕버스', '🚌', '교통', 15500, 0.6], ['cloud', '뭉게구름', '☁️', '기술', 67000, 1.2], ['bean', '마법콩나무', '🌱', '농장', 900, 3]
].map(([id, name, ic, kind, base, v]) => ({ id, name, ic, kind, base, v })), BY = Object.fromEntries(CO.map((c) => [c.id, c]));
// [좋은 소식, 나쁜 소식]
const NEWS = {
  tteok: [['치즈떡볶이가 전국 급식 메뉴로 뽑혔어요', '새 매장 앞에 줄이 끝없이 늘어섰어요'], ['고추장이 똑 떨어져서 장사를 쉬었어요', '떡이 너무 질기다는 후기가 쏟아졌어요']],
  gum: [['안 녹는 젤리를 개발했어요', '말랑젤리 춤이 유행하고 있어요'], ['젤리가 창고에서 몽땅 녹아 버렸어요', '이에 너무 달라붙는다는 말이 나왔어요']],
  milk: [['초코 두 배 우유가 다 팔렸어요', '소들이 기분이 좋아 우유가 늘었어요'], ['초코 가루 값이 크게 올랐어요', '우유 상자가 길에 쏟아졌어요']],
  pencil: [['시험 기간이라 연필이 불티나게 팔려요', '절대 안 부러지는 심을 만들었어요'], ['태블릿 때문에 연필이 덜 팔려요', '지우개가 안 지워진다고 해요']],
  robot: [['숙제 응원 로봇을 공개했어요', '로봇이 청소 대회에서 우승했어요'], ['로봇이 발표 중에 춤만 췄어요', '배터리가 10분 만에 닳는다고 해요']],
  rocket: [['로켓이 달 근처까지 다녀왔어요', '우주 여행 예약이 꽉 찼어요'], ['발사가 비 때문에 미뤄졌어요', '로켓이 옆 동네 논에 내려앉았어요']],
  cat: [['새 고양이 아이돌이 1위를 했어요', '냥냥 콘서트 표가 1분 만에 다 팔렸어요'], ['주연 고양이가 낮잠 자느라 공연이 취소됐어요', '새 노래가 조금 졸리다는 평이에요']],
  bus: [['버스에 간식 자판기를 달았어요', '새 노선이 생겨서 손님이 늘었어요'], ['버스가 모두 한꺼번에 고장 났어요', '눈이 와서 버스가 쉬었어요']],
  cloud: [['구름 저장소가 두 배로 커졌어요', '큰 회사와 손을 잡았어요'], ['서버실에 비가 샜어요', '사진이 잠깐 거꾸로 보였어요']],
  bean: [['콩나무가 하루 만에 10층 높이로 자랐어요', '황금콩이 하나 발견됐어요!'], ['거인이 콩나무를 흔들고 갔어요', '콩이 싹을 안 틔우고 있어요']]
};
const ALLN = [['방학이 다가와서 시장이 들떠 있어요', 1], ['용돈날이라 사는 사람이 많아졌어요', 1], ['월요일이라 모두 기운이 없어요', -1], ['시험 기간이라 시장이 조용해졌어요', -1]];
const rnd = () => crypto.randomInt(0, 2 ** 40) / 2 ** 40, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.2831853 * rnd()), pickOf = (a) => a[Math.floor(rnd() * a.length)];
const round = (p) => Math.max(10, p >= 100000 ? Math.round(p / 100) * 100 : p >= 10000 ? Math.round(p / 50) * 50 : p >= 1000 ? Math.round(p / 5) * 5 : Math.round(p));

module.exports = function createStock({ client, get, run, all, sendTo, nickOf = () => '', tick = Number(process.env.STOCK_TICK) || TICK }) {
  const S = (uid, o) => sendTo(uid, { type: 'stk', ...o }), watch = new Set(); let M = null, timer = null, saved = 0, writing = Promise.resolve();
  const fresh = () => ({ t: Date.now(), n: 0, s: Object.fromEntries(CO.map((c) => [c.id, { p: c.base, pull: 0, heat: 0, bars: [] }])), news: [], id: 0 });
  // ---------- 가격이 움직이는 규칙 ----------
  function step(m, at) {
    m.n++; for (const c of CO) { const s = m.s[c.id], gap = Math.log(s.p / c.base), k = s.pull * 0.05; s.pull *= 0.95; s.heat *= 0.96; const d = gauss() * 0.0036 * c.v * (1 + s.heat) + k - gap * 0.0012; s.p = Math.min(c.base * 12, Math.max(c.base * 0.08, s.p * Math.exp(Math.max(-0.12, Math.min(0.12, d))))); const q = round(s.p), i = Math.floor(m.n / BAR), b = s.bars.at(-1); if (!b || b[0] !== i) { s.bars.push([i, b ? b[4] : q, Math.max(q, b ? b[4] : q), Math.min(q, b ? b[4] : q), q]); if (s.bars.length > KEEP) s.bars.shift(); } else { b[2] = Math.max(b[2], q); b[3] = Math.min(b[3], q); b[4] = q; } }
    if (rnd() < 0.028) { const every = rnd() < 0.12, c = every ? null : pickOf(CO); let good, text; if (every) { const x = pickOf(ALLN); text = x[0]; good = x[1] > 0; for (const o of CO) { m.s[o.id].pull += (good ? 1 : -1) * (0.02 + rnd() * 0.03); m.s[o.id].heat += 0.4; } } else { good = rnd() < 0.5; text = pickOf(NEWS[c.id][good ? 0 : 1]); const lie = rnd() < 0.18; m.s[c.id].pull += (good ? 1 : -1) * (lie ? -0.4 : 1) * (0.035 + rnd() * 0.075) * Math.sqrt(c.v); m.s[c.id].heat += 1.2; }
      const n = { i: ++m.id, at, c: c ? c.id : null, good, text }; m.news.unshift(n); m.news.length = Math.min(m.news.length, 30); return n; }
    return null;
  }
  function catchUp() { const now = Date.now(); let k = Math.floor((now - M.t) / tick), out = []; if (k <= 0) return out; if (k > MAXBACK) { M.t = now - MAXBACK * tick; k = MAXBACK; } for (let i = 0; i < k; i++) { M.t += tick; const n = step(M, M.t); if (n) out.push(n); } return out; }
  const price = (id) => round(M.s[id].p), prices = () => CO.map((c) => price(c.id));
  const save = () => { saved = Date.now(); const d = JSON.stringify(M); writing = writing.then(() => run('INSERT INTO stk_state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data', [d])).catch((e) => console.error('주식 저장:', e.message)); return writing; };
  async function init() {
    await client.executeMultiple('CREATE TABLE IF NOT EXISTS stk_state (id INTEGER PRIMARY KEY, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS stk_users (user_id INTEGER PRIMARY KEY, cash INTEGER NOT NULL, own TEXT NOT NULL DEFAULT \'{}\', best INTEGER NOT NULL DEFAULT 0, resets INTEGER NOT NULL DEFAULT 0, trades INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL DEFAULT \'\'); CREATE TABLE IF NOT EXISTS stk_log (id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, co TEXT NOT NULL, side TEXT NOT NULL, n INTEGER NOT NULL, p INTEGER NOT NULL, gain INTEGER, at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS stk_log_uid ON stk_log(uid, id DESC);');
    const r = await get('SELECT data FROM stk_state WHERE id = 1'); try { M = r && JSON.parse(r.data); } catch { M = null; } if (!M || !M.s || CO.some((c) => !M.s[c.id])) { M = fresh(); M.t = Date.now() - KEEP * BAR * tick; catchUp(); await save(); }
  }
  function beat() { const news = catchUp(); if (Date.now() - saved > 120e3) save(); const o = { a: 'tick', n: M.n, p: prices(), news }; for (const id of watch) S(id, o); }
  function on() { if (!timer && watch.size) { timer = setInterval(beat, tick); if (timer.unref) timer.unref(); } }
  function off(uid) { watch.delete(uid); if (!watch.size && timer) { clearInterval(timer); timer = null; save(); } }
  function ws(uid, m) { if (m.a === 'on') { catchUp(); watch.add(uid); on(); S(uid, { a: 'tick', n: M.n, p: prices(), news: [] }); } else if (m.a === 'off') off(uid); }

  // ---------- 지갑 ----------
  const jobs = new Map(); function lock(uid, fn) { const j = (jobs.get(uid) || Promise.resolve()).catch(() => {}).then(fn); jobs.set(uid, j); j.catch(() => {}).finally(() => { if (jobs.get(uid) === j) jobs.delete(uid); }); return j; }
  const day = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const worth = (w) => w.cash + Object.entries(w.own).reduce((a, [id, o]) => a + (BY[id] ? price(id) * o.n : 0), 0);
  async function load(uid) { const r = await get('SELECT * FROM stk_users WHERE user_id = ?', [uid]); if (r) return { cash: r.cash, own: JSON.parse(r.own), best: r.best, resets: r.resets, trades: r.trades, day: r.day }; return { cash: CASH, own: {}, best: CASH, resets: 0, trades: 0, day: '' }; }
  const put = (uid, w) => { w.best = Math.max(w.best, worth(w)); return run('INSERT INTO stk_users (user_id, cash, own, best, resets, trades, day) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET cash = excluded.cash, own = excluded.own, best = excluded.best, resets = excluded.resets, trades = excluded.trades, day = excluded.day', [uid, w.cash, JSON.stringify(w.own), w.best, w.resets, w.trades, w.day]); };
  const show = (w) => ({ cash: w.cash, own: w.own, best: w.best, resets: w.resets, trades: w.trades, gift: w.day !== day() });
  function routes(app, auth, wrap, bad) {
    app.get('/api/stk', auth, wrap(async (req, res) => { catchUp(); const w = await load(req.user.id); res.json({ me: show(w), start: CASH, tick, bar: BAR, n: M.n, co: CO.map((c) => ({ id: c.id, name: c.name, ic: c.ic, kind: c.kind, v: c.v, base: c.base, p: price(c.id), bars: M.s[c.id].bars })), news: M.news }); }));
    app.get('/api/stk/rank', auth, wrap(async (req, res) => { catchUp(); const l = (await all('SELECT s.user_id AS id, s.cash, s.own, s.resets, u.nickname AS nick FROM stk_users s JOIN users u ON u.id = s.user_id')).map((r) => ({ id: r.id, nick: r.nick, resets: r.resets, sum: worth({ cash: r.cash, own: JSON.parse(r.own) }) })).sort((a, b) => b.sum - a.sum || a.id - b.id); res.json({ l: l.slice(0, 50), my: l.findIndex((x) => x.id === req.user.id) + 1 }); }));
    // 거래 내역: 모두의 거래(시장에서 누가 무엇을 사고팔았는지) 또는 내 거래만
    app.get('/api/stk/log', auth, wrap(async (req, res) => { const me = req.query.me ? req.user.id : null; res.json({ l: await all(`SELECT l.id, l.uid, l.co, l.side, l.n, l.p, l.gain, l.at, u.nickname AS nick FROM stk_log l JOIN users u ON u.id = l.uid ${me ? 'WHERE l.uid = ?' : ''} ORDER BY l.id DESC LIMIT 100`, me ? [me] : []).then((l) => l.map((x) => (x.uid === req.user.id ? x : { ...x, gain: null }))) }); }));
    const deal = async (uid, id, o) => { const at = Date.now(); await run('INSERT INTO stk_log (uid, co, side, n, p, gain, at) VALUES (?,?,?,?,?,?,?)', [uid, id, o.side, o.n, o.p, o.gain ?? null, at]); if (rnd() < 0.02) run('DELETE FROM stk_log WHERE id < (SELECT MAX(id) FROM stk_log) - 5000').catch(() => {}); const d = { uid, nick: await nickOf(uid), co: id, side: o.side, n: o.n, p: o.p, at }; for (const w of watch) S(w, { a: 'deal', d }); };
    const act = (path, fn) => app.post('/api/stk/' + path, auth, wrap(async (req, res) => { const uid = req.user.id, r = await lock(uid, async () => { catchUp(); const w = await load(uid), o = fn(w, req.body || {}); if (typeof o === 'string') return o; await put(uid, w); if (o.side) await deal(uid, String(req.body.id), o); return { ...o, me: show(w) }; }); return typeof r === 'string' ? bad(res, r) : res.json(r); }));
    act('trade', (w, b) => {
      const c = Object.hasOwn(BY, String(b.id)) && BY[b.id], n = Number(b.n); if (!c) return '없는 회사예요.'; if (!Number.isSafeInteger(n) || n < 1 || n > 1e9) return '몇 주인지 다시 골라 주세요.'; const p = price(c.id), o = w.own[c.id] || { n: 0, paid: 0 };
      if (b.side === 'buy') { if (p * n > w.cash) return '돈이 부족해요. 그사이 가격이 올랐을 수 있어요.'; w.cash -= p * n; o.n += n; o.paid += p * n; w.own[c.id] = o; w.trades++; return { p, n, side: 'buy' }; }
      if (b.side === 'sell') { if (n > o.n) return '가진 주식보다 많이 팔 수 없어요.'; const cost = Math.round(o.paid * n / o.n), gain = p * n - cost; w.cash += p * n; o.n -= n; o.paid -= cost; if (o.n) w.own[c.id] = o; else delete w.own[c.id]; w.trades++; return { p, n, side: 'sell', gain }; } return '다시 골라 주세요.'; });
    act('gift', (w) => { if (w.day === day()) return '오늘 용돈은 이미 받았어요.'; w.day = day(); w.cash += 50000; return { got: 50000 }; });
    act('reset', (w) => { if (worth(w) >= CASH / 2) return '재산이 50만원보다 적을 때만 다시 시작할 수 있어요.'; w.cash = CASH; w.own = {}; w.resets++; return {}; });
  }
  async function removeUser(t, uid) { off(uid); await t.execute({ sql: 'DELETE FROM stk_log WHERE uid = ?', args: [uid] }); await t.execute({ sql: 'DELETE FROM stk_users WHERE user_id = ?', args: [uid] }); }
  return { init, routes, ws, drop: off, removeUser, _: { step, fresh, CO, price, get M() { return M; }, set M(v) { M = v; } } };
};
