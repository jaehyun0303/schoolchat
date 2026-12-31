'use strict';
// 🔧 서버 바꾸기(점검): 새 서버가 켜지면 바로 손님을 받지 않고, 지금 서버에 물어봐요.
// 지금 서버는 모두에게 남은 시간을 알리고, 하던 판이 끝나면(길어도 PLAY초) 자리를 넘겨줘요. 둘은 DB의 한 줄로 이야기해요.
// Railway에서 Healthcheck Path가 /healthz로 되어 있어야 새 서버가 준비될 때까지 지금 서버가 살아 있어요.
// 설정이 없어서 지금 서버가 먼저 꺼지면, 소식이 끊긴 걸 보고 새 서버가 기다리지 않고 바로 열어요.
const crypto = require('node:crypto');
const PLAY = 200, IDLE = 45, LAST = 20, MAX = 240; // 초: 게임 중일 때, 게임이 없을 때, 판이 끝난 뒤, 새 서버가 가장 오래 기다리는 시간
const START = { pop: ['q', 'go'], fc: ['go'], tac: ['go'] }, GAMES = new Set(['pop', 'fc', 'tac', 'rr', 'game']);
module.exports = function createHandover({ get, run, broadcast, online, unit = 1000 }) {
  const boot = crypto.randomUUID(), wait = (s) => new Promise((r) => setTimeout(r, s * unit)); let played = 0, plan = null, off = null;
  const init = () => run('CREATE TABLE IF NOT EXISTS handover (id INTEGER PRIMARY KEY, boot TEXT NOT NULL, go INTEGER NOT NULL, beat INTEGER NOT NULL)');
  const row = () => get('SELECT boot, go, beat FROM handover WHERE id = 1');
  // 새 서버: 열어도 될 때까지 기다려요
  async function ask() {
    await init(); await run('INSERT INTO handover (id, boot, go, beat) VALUES (1, ?, 0, 0) ON CONFLICT(id) DO UPDATE SET boot = excluded.boot, go = 0, beat = 0', [boot]);
    const t0 = Date.now(), past = () => (Date.now() - t0) / unit; let beat = 0, seen = Date.now();
    while (past() < MAX) {
      await wait(1.5); const r = await row().catch(() => null); if (!r) continue; if (r.boot !== boot) return 'newer';
      const b = Number(r.beat), g = Number(r.go); if (b !== beat) { beat = b; seen = Date.now(); }
      if (g && Date.now() >= g) return 'ok'; if (!beat && past() > 8) return 'alone'; if (beat && Date.now() - seen > 9 * unit) return 'gone';
    }
    return 'late';
  }
  // 지금 서버: 새 서버가 물어보는지 보고 있다가 알려요
  const busy = () => Date.now() - played < 15 * unit;
  async function look() {
    const r = await row(); if (!r || r.boot === boot || r.boot === off) return;
    const now = Date.now();
    if (!plan || plan.boot !== r.boot) { const n = online(); plan = { boot: r.boot, go: now + (n ? (busy() ? PLAY : IDLE) : 0) * unit, last: !busy() }; if (n) tell(); }
    else if (!plan.last && !busy() && plan.go - now > LAST * unit) { plan.last = true; plan.go = now + LAST * unit; tell(); }
    if (now - plan.go > 90 * unit) { off = plan.boot; plan = null; broadcast({ type: 'maint', ms: -1 }); return; } // 새 서버가 못 열었어요. 하던 대로 계속해요
    await run('UPDATE handover SET go = ?, beat = ? WHERE id = 1 AND boot = ?', [plan.go, now, plan.boot]);
  }
  const msg = () => ({ type: 'maint', ms: Math.max(0, plan.go - Date.now()), total: plan.last ? 1 : 0 }), tell = () => broadcast(msg());
  function watch() { let on = false; const t = setInterval(() => { if (on) return; on = true; look().catch(() => {}).finally(() => { on = false; }); }, 3 * unit); if (t.unref) t.unref(); return t; }
  // 게임 소식이 오가면 '하는 중'. 점검을 알린 뒤에는 새 판을 못 열어요 → 못 열면 까닭을 돌려줘요
  function note(m) { if (!m || !GAMES.has(m.type)) return ''; if (plan && plan.go - Date.now() < PLAY * unit && START[m.type] && START[m.type].includes(m.a)) return '곧 서버 점검이에요. 새 판은 점검이 끝나면 시작해 주세요.'; if (m.a !== 'hi') played = Date.now(); return ''; }
  return { ask, look, watch, note, init, boot, now: () => (plan ? msg() : null), bye: () => { broadcast({ type: 'maint', ms: 0 }); return run('UPDATE handover SET go = ?, beat = ? WHERE id = 1 AND boot <> ?', [Date.now(), Date.now(), boot]).catch(() => {}); } }; // 꺼질 때는 새 서버에게 바로 열라고 남겨요
};
