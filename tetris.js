'use strict';
// 🧱 공학아카데미 테트리스 아케이드의 온라인 대전 서버.
// 게임 화면과 음악은 Vercel에 있고, 여기서는 방과 대전 신호만 전해요. 디톡 계정과는 이어져 있지 않아요(로그인 없이 손님으로 놀아요).
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');
const BadName = require('./badname');
const { WS } = require('./squeeze');

const HOSTS = (process.env.TETRIS_HOSTS || 'tetris-arcade-w55w.vercel.app').split(',').map((s) => s.trim()).filter(Boolean);
const MAX = 60, PER_IP = 40, RATE = 60; // 모두 몇 명, 같은 곳(학교 와이파이)에서 몇 명, 1초에 몇 마디
const MODES = ['1v1', '2v2'], KEY = 'tetris_scores';

module.exports = function createTetris({ get, run }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024, perMessageDeflate: WS });
  const clients = new Set(), rooms = new Map(), ips = new Map();
  let nextId = 1, scores = [], loaded = null, timer = null;

  const load = () => loaded || (loaded = get('SELECT value FROM kv WHERE key = ?', [KEY])
    .then((r) => { if (r) scores = JSON.parse(r.value).concat(scores).sort((a, b) => b.score - a.score).slice(0, 100); })
    .catch(() => { loaded = null; }));
  const save = async () => { // 아직 못 읽은 순위표를 덮어쓰지 않게, 읽은 다음에만 저장해요
    clearTimeout(timer); timer = null;
    await load(); if (!loaded) return later();
    await run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [KEY, JSON.stringify(scores)]).catch(later);
  };
  const later = () => { if (!timer) { timer = setTimeout(save, 5000); timer.unref(); } };

  const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
  const top = () => scores.slice(0, 20);
  const clean = (s, d) => { const t = (typeof s === 'string' ? s.replace(/[<>]/g, '').trim().slice(0, 16) : '') || d; return BadName.check(t) ? d : t; };
  const info = (r) => ({ id: r.id, name: r.name, mode: r.mode, state: r.state, members: r.members.map((m) => ({ name: m.name, ready: m.ready })) });
  const list = () => [...rooms.values()].filter((r) => r.state === 'waiting' && r.members.length < 2 && !r.quick).map((r) => ({ id: r.id, name: r.name, mode: r.mode, host: r.members[0].name }));
  const all = () => { const l = list(); for (const c of clients) send(c, { t: 'rooms', list: l }); };
  const push = (r) => r.members.forEach((m, i) => send(m, { t: 'room', room: info(r), me: i }));
  const opp = (c) => c.room && c.room.members.find((m) => m !== c);

  function start(r) {
    if (r.state !== 'waiting' || r.members.length < 2 || !r.members.every((m) => m.ready)) return;
    r.state = 'playing';
    const seed = crypto.randomBytes(4).readUInt32BE(0), names = r.members.map((m) => m.name);
    r.members.forEach((m, i) => send(m, { t: 'start', seed, you: i, names, mode: r.mode }));
    push(r);
  }
  function join(c, r, auto) { r.members.push(c); c.room = r; c.ready = auto; push(r); start(r); all(); }
  function open(c, mode, name, quick) { const r = { id: nextId++, name, mode, state: 'waiting', members: [], quick }; rooms.set(r.id, r); join(c, r, quick); }
  function leave(c) {
    const r = c.room; if (!r) return;
    c.room = null; c.ready = false; r.members = r.members.filter((m) => m !== c);
    if (!r.members.length) rooms.delete(r.id);
    else {
      if (r.state === 'playing') { r.state = 'waiting'; r.members[0].ready = false; send(r.members[0], { t: 'over', won: true, reason: 'opp_left' }); }
      push(r);
    }
    send(c, { t: 'room', room: null }); all();
  }

  function handle(c, m) {
    const r = c.room, playing = r && r.state === 'playing';
    switch (m.t) {
      case 'hello': c.name = clean(m.name, '손님'); break;
      case 'create': if (!r && MODES.includes(m.mode)) open(c, m.mode, clean(m.name, c.name + '의 방'), false); break;
      case 'join': {
        if (r) return;
        const to = rooms.get(Number(m.id));
        if (!to || to.state !== 'waiting' || to.members.length >= 2) return send(c, { t: 'err', msg: '참가할 수 없는 방이에요.' });
        join(c, to, false); break;
      }
      case 'quick': {
        if (r || !MODES.includes(m.mode)) return;
        const to = [...rooms.values()].find((x) => x.mode === m.mode && x.state === 'waiting' && x.members.length === 1);
        if (to) { to.members[0].ready = true; join(c, to, true); } else open(c, m.mode, '빠른 매칭', true);
        break;
      }
      case 'leave': leave(c); break;
      case 'ready': if (r && !playing) { c.ready = !!m.v; push(r); start(r); if (r.state === 'playing') all(); } break;
      case 'state': if (playing && m.s && typeof m.s === 'object') send(opp(c), { t: 'state', s: m.s }); break;
      case 'attack': if (playing) send(opp(c), { t: 'attack', n: Math.max(1, Math.min(12, m.n | 0)) }); break;
      case 'dead':
        if (!playing) return;
        r.state = 'waiting';
        r.members.forEach((x) => { x.ready = false; send(x, { t: 'over', won: x !== c, reason: 'ko' }); });
        push(r); all(); break;
      case 'list': send(c, { t: 'rooms', list: list() }); break;
      case 'score': {
        const score = m.score | 0, lines = m.lines | 0, now = Date.now();
        if (score <= 0 || score > 5e6 || lines < 0 || lines > 5000 || now - c.scored < 3000) return;
        c.scored = now;
        const e = { name: clean(m.name, '손님'), score, lines, date: now };
        scores.push(e); scores.sort((a, b) => b.score - a.score); scores = scores.slice(0, 100);
        const rank = scores.indexOf(e);
        send(c, { t: 'scores', list: top(), rank });
        if (rank >= 0) later();
        if (rank >= 0 && rank < 20) for (const o of clients) if (o !== c) send(o, { t: 'scores', list: top(), rank: -1 });
        break;
      }
    }
  }

  wss.on('connection', async (ws, ip) => {
    const c = { ws, name: '손님', room: null, ready: false, scored: 0, n: 0, at: 0 };
    ws.alive = true; clients.add(c); ips.set(ip, (ips.get(ip) || 0) + 1);
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => { leave(c); clients.delete(c); const n = ips.get(ip) - 1; if (n > 0) ips.set(ip, n); else ips.delete(ip); });
    ws.on('message', (d) => {
      const s = Math.floor(Date.now() / 1000); if (s !== c.at) { c.at = s; c.n = 0; }
      if (++c.n > RATE) return c.n > RATE * 5 ? ws.terminate() : undefined;
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m && typeof m === 'object') handle(c, m);
    });
    send(c, { t: 'rooms', list: list() });
    await load(); send(c, { t: 'scores', list: top(), rank: -1 });
  });
  setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 30000).unref();

  return {
    upgrade(req, socket, head) {
      let host = ''; try { host = new URL(req.headers.origin).host; } catch { /* 출처가 없으면 거절해요 */ }
      const ip = String(req.headers['x-forwarded-for'] || socket.remoteAddress).split(',')[0].trim();
      const no = !HOSTS.includes(host) ? '403 Forbidden' : clients.size >= MAX || (ips.get(ip) || 0) >= PER_IP ? '503 Service Unavailable' : '';
      if (no) { socket.write(`HTTP/1.1 ${no}\r\n\r\n`); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, ip));
    },
    flush: () => (timer ? save() : Promise.resolve())
  };
};
