'use strict';
// 🧱 공학아카데미 테트리스 아케이드의 온라인 대전 서버.
// 게임 화면과 음악은 Vercel에 있고, 여기서는 방과 대전 신호만 전해요. 디톡 계정과는 이어져 있지 않아요(로그인 없이 손님으로 놀아요).
const { WebSocketServer } = require('ws');
const BadName = require('./badname');
const createCore = require('./tetris-core');
const { WS } = require('./squeeze');

const HOSTS = (process.env.TETRIS_HOSTS || 'tetris-arcade-w55w.vercel.app').split(',').map((s) => s.trim()).filter(Boolean);
const MAX = 60, PER_IP = 40, RATE = 60; // 모두 몇 명, 같은 곳(학교 와이파이)에서 몇 명, 1초에 몇 마디
const KEY = 'tetris_scores';

module.exports = function createTetris({ get, run }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024, perMessageDeflate: WS });
  const ips = new Map(), scores = [];
  let loaded = null, timer = null;
  const later = () => { if (!timer) { timer = setTimeout(save, 5000); timer.unref(); } };
  const core = createCore({ nameOk: (n) => !BadName.check(n), scores, onScore: later });

  const load = () => loaded || (loaded = get('SELECT value FROM kv WHERE key = ?', [KEY])
    .then((r) => { if (r) { scores.push(...JSON.parse(r.value)); scores.sort((a, b) => b.score - a.score).splice(100); } })
    .catch(() => { loaded = null; }));
  async function save() { // 아직 못 읽은 순위표를 덮어쓰지 않게, 읽은 다음에만 저장해요
    clearTimeout(timer); timer = null;
    await load(); if (!loaded) return later();
    await run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [KEY, JSON.stringify(scores)]).catch(later);
  }

  wss.on('connection', async (ws, ip) => {
    const c = core.add((o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); });
    let at = 0, n = 0;
    ws.alive = true; ips.set(ip, (ips.get(ip) || 0) + 1);
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => { core.drop(c); const k = ips.get(ip) - 1; if (k > 0) ips.set(ip, k); else ips.delete(ip); });
    ws.on('message', (d) => {
      const s = Math.floor(Date.now() / 1000); if (s !== at) { at = s; n = 0; }
      if (++n > RATE) return n > RATE * 5 ? ws.terminate() : undefined;
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m && typeof m === 'object') core.handle(c, m);
    });
    c.send({ t: 'rooms', list: core.list() });
    await load(); c.send({ t: 'scores', list: core.top(), rank: -1 });
  });
  setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 30000).unref();

  return {
    upgrade(req, socket, head) {
      let host = ''; try { host = new URL(req.headers.origin).host; } catch { /* 출처가 없으면 거절해요 */ }
      const ip = String(req.headers['x-forwarded-for'] || socket.remoteAddress).split(',')[0].trim();
      const no = !HOSTS.includes(host) ? '403 Forbidden' : core.clients.size >= MAX || (ips.get(ip) || 0) >= PER_IP ? '503 Service Unavailable' : '';
      if (no) { socket.write(`HTTP/1.1 ${no}\r\n\r\n`); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, ip));
    },
    flush: () => (timer ? save() : Promise.resolve())
  };
};
