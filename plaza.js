'use strict';
// 🌇 디톡 광장 — 같이 있는 사람들의 위치, 채팅, 맞은 것, 저장을 맡아요. 교통과 경찰은 각자 화면에서 돌아가요.
const { hardWord } = require('./badname');
const SCHEMA = `CREATE TABLE IF NOT EXISTS plaza_save (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}', at INTEGER NOT NULL);`;
const MAX = 24, TICK = 110, HP = 100, BACK = 4200, SHIELD = 3000, CARS = 40, CAR_OLD = 240e3, EARN = 30000, CAP = 9999999;
// 무기: 한 발의 가장 큰 피해, 가장 짧은 간격(ms), 닿는 거리
const ARMS = { fist: [16, 330, 5], pi: [30, 115, 160], sm: [22, 55, 170], ar: [30, 72, 330], ak: [34, 85, 330], sr: [90, 900, 700], jet: [16, 45, 900], ms: [85, 350, 1500], car: [60, 700, 14], boom: [70, 350, 900] };
const KINDS = ['swan', 'volt', 'atlas', 'sedan', 'suv', 'bear', 'van', 'taxi', 'police', 'boat', 'jet', 'heli'], GUNS = ['pi', 'sm', 'ar', 'ak', 'sr'], LOOK = [6, 6, 8, 5, 10, 3, 6, 4, 4];
const fin = (v, m = 4000) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-m, Math.min(m, v)) : 0), r2 = (v) => Math.round(v * 100) / 100;
const lookOf = (a) => LOOK.map((n, i) => { const v = Array.isArray(a) ? a[i] | 0 : 0; return v >= 0 && v < n ? v : 0; });
const safe = (x, z) => x > -140.5 && x < -24 && Math.abs(z) < 115; // map.js의 safe와 같아야 해요
// 저장은 정해진 모양만 받아요
function tidy(d, old = null, now = Date.now()) {
  d = d && typeof d === 'object' ? d : {}; const o = { m: Math.max(0, Math.min(CAP, Math.floor(fin(d.m, CAP)))), g: [...new Set((Array.isArray(d.g) ? d.g : []).filter((k) => GUNS.includes(k)))], look: lookOf(d.look), sh: [...new Set((Array.isArray(d.sh) ? d.sh : []).filter((n) => Number.isInteger(n) && n >= 0 && n < 24))].sort((a, b) => a - b), best: {}, car: null, n: Math.max(0, Math.min(1e6, d.n | 0)) };
  for (const k of ['car', 'boat', 'jet', 'jump', 'taxi', 'hwy', 'isle', 'mud']) { const v = fin(d.best && d.best[k], 1e6); if (v > 0) o.best[k] = r2(v); } if (d.car && KINDS.slice(0, 8).includes(d.car[0])) o.car = [d.car[0], Math.max(0, Math.min(9, d.car[1] | 0))];
  if (old) { const mins = Math.max(0.5, Math.min(30, (now - (old.at || now)) / 60e3)); o.m = Math.min(o.m, old.d.m + Math.round(EARN * mins)); o.sh = [...new Set([...old.d.sh, ...o.sh])].sort((a, b) => a - b); }
  return o;
}
module.exports = function createPlaza({ client, get, run, sendTo, nickOf, isBlocked, now = Date.now }) {
  const P = new Map(), cars = new Map(); let timer = null, seq = 0;
  const each = (f, but) => { for (const [id, p] of P) if (id !== but) f(id, p); }, cast = (m, but) => each((id) => sendTo(id, { type: 'plaza', ...m }), but), S = (id, m) => sendTo(id, { type: 'plaza', ...m });
  const pub = (id, p) => ({ id, n: p.nick, look: p.look, s: p.s, hp: p.hp, ko: p.ko ? 1 : 0, pe: p.peace ? 1 : 0 });
  async function init() { await client.executeMultiple(SCHEMA); }
  function tick() {
    const t = now(), L = []; for (const [id, p] of P) { if (t - p.seen > 40e3) { leave(id); continue; } if (p.fresh) { L.push([id, ...p.s]); p.fresh = false; } if (p.ko && t > p.ko) { p.ko = 0; p.hp = HP; p.ar = 0; p.sh = t + SHIELD; cast({ a: 're', id }); } if (!p.ko && p.hp < HP && t - p.hurt > 6000) { p.hp = Math.min(HP, p.hp + 1.2); if (Math.floor(p.hp) % 5 === 0 || p.hp === HP) S(id, { a: 'hp', hp: Math.round(p.hp), ar: p.ar }); } }
    if (L.length && P.size > 1) for (const id of P.keys()) { const M = L.filter((q) => q[0] !== id); if (M.length) S(id, { a: 's', t, l: M }); }
    for (const [k, c] of cars) if (!c.by && t - c.t > CAR_OLD) { cars.delete(k); cast({ a: 'cx', k }); }
    if (!P.size && timer) { clearInterval(timer); timer = null; }
  }
  async function join(uid, m) {
    const row = await get('SELECT data, at FROM plaza_save WHERE user_id = ?', [uid]); let d; try { d = tidy(row ? JSON.parse(row.data) : { m: 500 }); } catch { d = tidy({ m: 500 }); }
    if (!P.has(uid) && P.size >= MAX) return S(uid, { a: 'full' }); if (Array.isArray(m.look)) d.look = lookOf(m.look); const nick = await nickOf(uid);
    const p = { nick, look: d.look, s: [-80.5, 0.15, 24, 0, 0, 0, '', 0, '', []], hp: HP, ar: 0, ko: 0, sh: now() + SHIELD, hurt: 0, seen: now(), peace: !!m.peace, said: [], last: {}, save: { d, at: now() }, dirty: false, fresh: true, car: null, isNew: !row, st: 0 }; const was = P.get(uid); if (was) { drop1(uid, was); if (was.dirty) { p.save = was.save; p.dirty = true; } } P.set(uid, p);
    S(uid, { a: 'hi', id: uid, nick, d: p.save.d, first: p.isNew, t: now(), l: [...P].filter(([id]) => id !== uid).map(([id, q]) => pub(id, q)), c: [...cars].map(([k, c]) => [k, c.d, c.by]) }); cast({ a: 'in', p: pub(uid, p) }, uid); if (!timer) { timer = setInterval(tick, TICK); if (timer.unref) timer.unref(); }
  }
  const drop1 = (uid, p) => { if (p.car && cars.has(p.car)) { const c = cars.get(p.car); c.by = 0; c.t = now(); cast({ a: 'cl', k: p.car, d: c.d }, uid); } p.car = null; };
  async function flush(uid, p) { if (!p.dirty) return; p.dirty = false; await run('INSERT INTO plaza_save (user_id, data, at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, at = excluded.at', [uid, JSON.stringify(p.save.d), now()]); }
  async function leave(uid) { const p = P.get(uid); if (!p) return; P.delete(uid); drop1(uid, p); cast({ a: 'out', id: uid }); await flush(uid, p).catch(() => {}); }
  function hurt(to, by, w, dmg) {
    const v = P.get(to), a = P.get(by), t = now(); if (!v || v.ko || t < v.sh) return; const q = dmg * (v.s[6] ? 0.45 : 1); let left = q; if (v.ar > 0) { const k = Math.min(v.ar, q * 0.6); v.ar = Math.round((v.ar - k) * 10) / 10; left -= k; } v.hp = Math.round((v.hp - left) * 10) / 10; v.hurt = t; S(to, { a: 'hp', hp: Math.max(0, Math.round(v.hp)), ar: Math.round(v.ar), by, w, x: a ? a.s[0] : 0, z: a ? a.s[2] : 0 }); if (v.hp > 0) return;
    v.hp = 0; v.ko = t + BACK; if (v.car) drop1(to, v); cast({ a: 'ko', id: to, by, w });
  }
  async function ws(uid, m) {
    if (m.a === 'in') return join(uid, m); const p = P.get(uid); if (!p) return m.a === 's' ? S(uid, { a: 'gone' }) : undefined; const t = now(); p.seen = t;
    if (m.a === 's' && Array.isArray(m.s)) { // [x,y,z,방향,위아래,움직임 비트,탈것 종류,칠,총,덧붙임(기울기·경찰차)]
      const s = m.s, k = KINDS.includes(s[6]) ? s[6] : ''; p.s = [r2(fin(s[0])), r2(fin(s[1])), r2(fin(s[2])), r2(fin(s[3], 100)), r2(fin(s[4], 9)), s[5] & 1023, k, Math.max(0, Math.min(9, s[7] | 0)), GUNS.includes(s[8]) ? s[8] : '', Array.isArray(s[9]) ? s[9].slice(0, 26).map((v) => r2(fin(v))) : []]; p.fresh = true; if (p.car && cars.has(p.car)) { const c = cars.get(p.car); c.d = [k || c.d[0], p.s[7], p.s[0], p.s[1], p.s[2], p.s[3]]; c.t = t; } return; }
    if (m.a === 'say') { const text = String(m.t || '').replace(/\s+/g, ' ').trim().slice(0, 80); if (!text) return; p.said = p.said.filter((q) => t - q < 8000); if (p.said.length >= 5) return S(uid, { a: 'no', t: '조금 천천히 말해 주세요' }); if (hardWord(text)) return S(uid, { a: 'no', t: '그 말은 광장에서 쓸 수 없어요' }); p.said.push(t); for (const id of [...P.keys()]) if (id === uid || !(await isBlocked(id, uid))) S(id, { a: 'say', id: uid, n: p.nick, t: text }); return; }
    if (m.a === 'fx') { if (t - (p.last.fx || 0) < 38) return; p.last.fx = t; const L = Array.isArray(m.v) ? m.v.slice(0, 8).map((v) => r2(fin(v))) : []; return cast({ a: 'fx', id: uid, k: String(m.k || '').slice(0, 6), v: L }, uid); }
    if (m.a === 'hit') { const w = ARMS[m.w], v = P.get(Number(m.to)); if (!w || !v || p.ko || p.peace || v.peace || Number(m.to) === uid) return; if (t - (p.last[m.w] || 0) < w[1] * 0.8) return; p.last[m.w] = t; if (safe(p.s[0], p.s[2]) || safe(v.s[0], v.s[2])) return; if (Math.hypot(p.s[0] - v.s[0], p.s[1] - v.s[1], p.s[2] - v.s[2]) > w[2] + 45) return; return hurt(Number(m.to), uid, m.w, Math.max(1, Math.min(w[0], fin(m.d, 200)))); }
    if (m.a === 'self') { if (p.ko) return; return hurt(uid, 0, String(m.w || '').slice(0, 5), Math.max(0, Math.min(200, fin(m.d, 200)))); } // 경찰·추락·사고: 자기 화면에서 일어난 일
    if (m.a === 'peace') { p.peace = !!m.on; return cast({ a: 'pe', id: uid, on: p.peace ? 1 : 0 }); }
    if (m.a === 'look') { p.look = lookOf(m.look); p.save.d.look = p.look; p.dirty = true; return cast({ a: 'look', id: uid, look: p.look }, uid); }
    if (m.a === 'arm') { p.ar = 100; return S(uid, { a: 'hp', hp: Math.round(p.hp), ar: p.ar }); }
    if (m.a === 'take') { drop1(uid, p); let k = String(m.k || '').slice(0, 14); if (!/^[a-z]\d{1,6}$/.test(k)) return; if (k[0] === 'n') k = 'n' + (++seq); if (cars.has(k) && cars.get(k).by) return S(uid, { a: 'busy', k }); if (cars.size >= CARS) { let old = null; for (const [q, c] of cars) if (!c.by && (!old || c.t < cars.get(old).t)) old = q; if (old) { cars.delete(old); cast({ a: 'cx', k: old }); } } const d = Array.isArray(m.d) && KINDS.includes(m.d[0]) ? [m.d[0], Math.max(0, Math.min(9, m.d[1] | 0)), ...[2, 3, 4, 5].map((i) => r2(fin(m.d[i])))] : null; if (!d) return; cars.set(k, { d, by: uid, t }); p.car = k; S(uid, { a: 'mine', k }); return cast({ a: 'ct', k, by: uid, d }, uid); }
    if (m.a === 'drop') { if (m.x && p.car) { const k = p.car; p.car = null; cars.delete(k); return cast({ a: 'cx', k }); } return drop1(uid, p); }
    if (m.a === 'save') { p.save = { d: tidy(m.d, p.save, t), at: t }; p.look = p.save.d.look; p.dirty = true; if (t - (p.last.db || 0) > 45e3 || m.now) { p.last.db = t; await flush(uid, p); } return; }
    if (m.a === 'out') return leave(uid);
  }
  return { init, ws, leave, drop: leave, removeUser: async (tx, id) => { P.delete(id); await tx.execute({ sql: 'DELETE FROM plaza_save WHERE user_id = ?', args: [id] }); }, saveAll: () => Promise.all([...P].map(([id, p]) => flush(id, p).catch(() => {}))), tick, _: { P, cars, tidy } };
};
