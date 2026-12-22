'use strict';
// ☁️ 디톡 하늘섬 — 세계 저장, 같이 놀기, 생물 움직임. 블록이 바뀌는 순서는 서버가 정해요(복사 버그 방지)
const crypto = require('node:crypto');
const M = require('./public/skymap.js');
const { W, HT, B, I, idx, inside } = M;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sky_worlds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  seed INTEGER NOT NULL,
  mode TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sky_players (
  world_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (world_id, user_id)
);
CREATE INDEX IF NOT EXISTS sky_players_user ON sky_players(user_id);`;
const MODES = ['survival', 'peaceful', 'creative'];
const MAX_WORLDS = 3, MAX_IN = 8, MAX_ACTIVE = 12, DAY = 600, TICK = 200, MAX_EDITS = 150000;
// 생물: hp, 속도, 공격력, 날기, 크기, 떨어뜨리는 것
const MOBS = {
  mong: { hp: 6, v: 1.1, drop: [[109, 2]] }, // 몽실이 (순해요)
  tong: { hp: 8, v: 0.8, drop: [[108, 2]] }, // 통통이 (순해요)
  // 길들일 수 있는 친구들: 좋아하는 먹이를 주면 돼요
  fox: { hp: 20, v: 2.4, tame: [108], name: '폴짝여우' }, // 적을 같이 물리쳐요
  sol: { hp: 20, v: 2.2, tame: [114, 115], name: '솔솔이' }, // 곁에 있으면 적이 도망가요
  deer: { hp: 20, v: 2.6, tame: [106], name: '바람사슴' }, // 타고 달려요
  geu: { hp: 10, v: 2.9, dmg: 3, fly: 1, drop: [[110, 1]] }, // 그늘이 (밤)
  gasi: { hp: 14, v: 3.4, dmg: 4, drop: [[110, 1], [101, 1]] }, // 가시둥이 (동굴)
  bang: { hp: 16, v: 3.6, dmg: 4, fly: 1, drop: [[110, 2]] }, // 종나방 (울림골)
  whale: { hp: 160, v: 7, dmg: 6, fly: 1, drop: [] } // 밤고래 (별바다)
};
const createCircuit = require('./skycircuit');
const num = (v, a, b, d = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const mkCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return [...crypto.randomBytes(6)].map((x) => A[x % A.length]).join(''); };

// 가방 칸 하나를 안전하게: [아이템, 개수, 남은 내구도]
function slot(s) {
  if (!Array.isArray(s)) return null;
  const it = I[s[0]]; if (!it) return null;
  const n = Math.floor(num(s[1], 0, it.max)); if (!n) return null;
  const u = s[3] | 0, ru = u % 10 >= 1 && u % 10 <= 3 && M.runesFor(it.id).includes(Math.floor(u / 10)) ? [u] : [];
  return it.dur || ru.length ? [it.id, 1, it.dur ? Math.floor(num(s[2], 1, it.dur, it.dur)) : 0, ...ru] : [it.id, n];
}
const slots = (a, n) => Array.from({ length: n }, (_, i) => slot(Array.isArray(a) ? a[i] : null));
function cleanData(d) {
  const pos = (p) => (Array.isArray(p) && p.length >= 3 ? [num(p[0], -50, W + 50, 80), num(p[1], -60, 200, 32), num(p[2], -50, W + 50, 80)] : null);
  d = d && typeof d === 'object' ? d : {};
  return { p: pos(d.p), r: [num(d.r && d.r[0], -1e4, 1e4), num(d.r && d.r[1], -2, 2)], inv: slots(d.inv, 36), hp: num(d.hp, 0, 20, 20), en: num(d.en, 0, 20, 20), spawn: pos(d.spawn), q: Math.floor(num(d.q, 0, 50)) };
}

module.exports = function createSkyIsle({ client, get, run, all, sendTo, nickOf }) {
  const live = new Map(); // 열려 있는 세계
  const where = new Map(); // uid → 세계 id
  const opening = new Map();
  async function init() { await client.executeMultiple(SCHEMA); }

  // ---------- 세계 열기 / 저장 ----------
  function dimOf(w, d) {
    if (w.dims[d]) return w.dims[d];
    const g = M.generate(w.seed, d), ed = new Map(), D = { data: g.data, edits: ed, spawn: g.spawn, loot: new Set(g.loot), mobs: new Map(), crops: new Map(), circ: new Set(), timer: new Map(), slow: new Map(), flip: new Map(), pw: new Set(), wake: true };
    const saved = w.saved[d] || [];
    for (let i = 0; i + 1 < saved.length; i += 2) { D.data[saved[i]] = saved[i + 1]; ed.set(saved[i], saved[i + 1]); if (C.isC(saved[i + 1])) D.circ.add(saved[i]); if (B[saved[i + 1]] && B[saved[i + 1]].crop) D.crops.set(saved[i], w.t + 30 + Math.random() * 40); }
    w.dims[d] = D;
    for (const p of w.pets.filter((q) => q.dim === d)) { add(w, D, p.k, p.x, p.y, p.z); const m = D.mobs.get(w.mid - 1); m.pet = p.uid; m.sit = !!p.sit; }
    w.pets = w.pets.filter((q) => q.dim !== d);
    return D;
  }
  async function load(id) {
    if (live.has(id)) return live.get(id);
    if (opening.has(id)) return opening.get(id);
    const job = (async () => {
      const row = await get('SELECT * FROM sky_worlds WHERE id = ?', [id]);
      if (!row) return null;
      let st = {}; try { st = JSON.parse(row.state); } catch { /* 새 세계 */ }
      const w = { id, owner: row.owner_id, name: row.name, seed: row.seed, mode: row.mode, code: row.code, saved: st.e || {}, dims: {}, chests: new Map(st.c || []), t: num(st.t, 0, 1e12, DAY * 0.08), flags: st.f || {}, pets: (Array.isArray(st.p) ? st.p : []).filter((q) => q && MOBS[q.k] && MOBS[q.k].tame), cmds: st.k && typeof st.k === 'object' ? st.k : {}, tones: st.n && typeof st.n === 'object' ? st.n : {}, cmdLast: {}, players: new Map(), dirty: false, mid: 1, n: 0 };
      dimOf(w, 0);
      live.set(id, w);
      return w;
    })().finally(() => opening.delete(id));
    opening.set(id, job);
    return job;
  }
  function petList(w) {
    const out = [...w.pets];
    for (const d in w.dims) for (const m of w.dims[d].mobs.values()) if (m.pet) out.push({ k: m.k, uid: m.pet, sit: m.sit ? 1 : 0, dim: +d, x: +m.x.toFixed(1), y: +m.y.toFixed(1), z: +m.z.toFixed(1) });
    return out;
  }
  async function save(w) {
    if (!w.dirty || w.gone) return;
    w.dirty = false;
    const e = { ...w.saved };
    for (const d in w.dims) { const a = []; for (const [i, b] of w.dims[d].edits) a.push(i, b); e[d] = a; }
    const st = JSON.stringify({ e, c: [...w.chests], t: Math.round(w.t), f: w.flags, p: petList(w), k: w.cmds, n: w.tones });
    try { await run('UPDATE sky_worlds SET state = ? WHERE id = ?', [st, w.id]); } catch (x) { w.dirty = true; console.error('하늘섬 저장 오류:', x.message); }
  }
  const saveP = (w, p) => (w.gone ? null : run('UPDATE sky_players SET data = ?, seen_at = ? WHERE world_id = ? AND user_id = ?', [JSON.stringify({ ...p.d, dim: p.dim, ret: p.ret }), Date.now(), w.id, p.uid]).catch(() => {}));
  async function saveAll() { for (const w of live.values()) { await save(w); for (const p of w.players.values()) await saveP(w, p); } }

  // ---------- 알림 ----------
  const S = (uid, o) => sendTo(uid, { type: 'sky', ...o });
  const cast = (w, dim, o, not) => { for (const p of w.players.values()) if (p.uid !== not && (dim == null || p.dim === dim)) S(p.uid, o); };
  const info = (p) => ({ id: p.uid, nick: p.nick, p: p.p, r: p.r, h: p.held });
  function flat(D) { const a = []; for (const [i, b] of D.edits) a.push(i, b); return a; }
  function sendDim(w, p, a) {
    const D = dimOf(w, p.dim);
    S(p.uid, { a, w: w.id, own: p.uid === w.owner ? 1 : 0, name: w.name, code: w.code, seed: w.seed, mode: w.mode, dim: p.dim, e: flat(D), t: w.t, f: w.flags, d: p.d, spawn: D.spawn, day: DAY,
      ps: [...w.players.values()].filter((q) => q.uid !== p.uid && q.dim === p.dim).map(info), ms: mobList(D) });
  }

  // ---------- 블록 바꾸기 ----------
  function put(w, dim, i, b, quiet) {
    const D = dimOf(w, dim), old = D.data[i];
    if (old === b) return;
    D.data[i] = b; D.edits.set(i, b); w.dirty = true;
    if (B[b] && B[b].crop) D.crops.set(i, w.t + (b === 38 ? 60 : 45) + Math.random() * 60); else D.crops.delete(i);
    if (old === 67) delete w.cmds[dim + ':' + i];
    if (old === 66) delete w.tones[dim + ':' + i];
    if (old === 15) w.chests.delete(dim + ':' + i);
    if (D.circ.size || C.isC(b)) C.reg(D, i, b);
    if (!quiet) cast(w, dim, { a: 'set', i, b });
  }
  const water = (D, i) => D.data[i] === 4;
  function flow(w, dim, i) { // 빈칸이 되면 옆·위의 물이 들어와서 아래로 흘러요
    const D = dimOf(w, dim), WW = W * W, x = i % W, z = Math.floor(i / W) % W;
    if (!(water(D, i + WW) || (x > 0 && water(D, i - 1)) || (x < W - 1 && water(D, i + 1)) || (z > 0 && water(D, i - W)) || (z < W - 1 && water(D, i + W)))) return;
    for (let k = i, n = 0; k >= 0 && n < HT && D.data[k] === 0; k -= WW, n++) put(w, dim, k, 4);
  }
  const give = (uid, items) => { if (items.length) S(uid, { a: 'give', items }); };
  function chestOf(w, dim, i) {
    const k = dim + ':' + i;
    if (!w.chests.has(k)) w.chests.set(k, slots(dim === 0 && dimOf(w, 0).loot.has(i) && !dimOf(w, 0).edits.has(i) ? M.lootOf(w.seed, i).map((s) => slot(s)) : [], 27));
    return w.chests.get(k);
  }
  const near = (p, x, y, z, r) => Math.hypot(p.p[0] - x - 0.5, p.p[1] + 1.4 - y - 0.5, p.p[2] - z - 0.5) <= r;

  function setBlock(w, p, m) {
    const x = m.x | 0, y = m.y | 0, z = m.z | 0, b = m.b | 0, i = idx(x, y, z), D = dimOf(w, p.dim), cr = w.mode === 'creative';
    if (!inside(x, y, z)) return void (b && !cr && give(p.uid, [[b, 1]]));
    const cur = D.data[i], deny = () => { S(p.uid, { a: 'set', i, b: cur }); if (b && !cr) give(p.uid, [[m.item && I[m.item] && I[m.item].plant === b ? m.item | 0 : b, 1]]); };
    const now = Date.now();
    if (now - p.setT > 1000) { p.setT = now; p.setN = 0; }
    if (++p.setN > 30 || !near(p, x, y, z, 8) || D.edits.size >= MAX_EDITS) return deny();
    if (b === 0) {
      if (!cur || cur === 4 || !B[cur] || B[cur].hard === Infinity) return deny();
      if (cur === 67 && p.uid !== w.owner) { S(p.uid, { a: 'say', t: '명령 블록은 세계 주인만 부술 수 있어요' }); return deny(); }
      const box = B[cur].use === 'chest' ? chestOf(w, p.dim, i) : [], arm = C.armOf(i, cur);
      put(w, p.dim, i, 0); if (arm >= 0 && D.data[arm] === 78) put(w, p.dim, arm, 0);
      const out = cr ? [] : M.dropOf(cur, m.h | 0, Math.random, m.u | 0);
      if (B[cur].use === 'chest') for (const s of box) if (s) out.push(s);
      if (cur === 18 && w.flags.lit === p.dim + ':' + i) { delete w.flags.lit; cast(w, null, { a: 'flags', f: w.flags }); }
      const up = i + W * W; // 위에 있던 풀·꽃도 같이 떨어져요
      if (y < HT - 1 && B[D.data[up]] && B[D.data[up]].shape === 'cross') { if (!cr) out.push(...M.dropOf(D.data[up], 0, Math.random)); put(w, p.dim, up, 0); }
      give(p.uid, out);
      flow(w, p.dim, i);
      return;
    }
    if (b === 67 && p.uid !== w.owner) { S(p.uid, { a: 'say', t: '명령 블록은 세계 주인만 놓을 수 있어요' }); return deny(); }
    const d = B[b], seed = m.item && I[m.item] && I[m.item].plant === b, below = y > 0 ? D.data[i - W * W] : 0;
    if (!d || !(d.place || seed) || (cur && cur !== 4 && B[cur].shape !== 'cross')) return deny();
    if (d.shape === 'cross' && !([1, 2, 33].includes(below) || (b === 32 && B[below] && B[below].opaque))) return deny();
    if (d.solid) for (const q of w.players.values()) if (q.uid !== p.uid && q.dim === p.dim && Math.abs(q.p[0] - x - 0.5) < 0.78 && Math.abs(q.p[2] - z - 0.5) < 0.78 && q.p[1] < y + 1 && q.p[1] + 1.7 > y) return deny();
    const lx = -Math.sin(p.r[0]), lz = -Math.cos(p.r[0]); // 밀대는 보는 쪽으로 밀어요 (아래를 보고 놓으면 위로)
    put(w, p.dim, i, b === 68 ? 68 + (p.r[1] < -0.9 ? 4 : Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 0 : 1) : lz > 0 ? 2 : 3) : b);
    if (b === 18 && p.dim === 0 && !w.flags.lit) { w.flags.lit = p.dim + ':' + i; w.dirty = true; cast(w, null, { a: 'flags', f: w.flags, party: p.nick }); }
  }

  // ---------- 생물 ----------
  const mobList = (D) => [...D.mobs.values()].map((m) => [m.id, m.k, +m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.r.toFixed(2), m.hp, m.pet || 0, m.sit ? 1 : 0]);
  const solidAt = (D, x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); if (!inside(x, y, z)) return false; const b = D.data[idx(x, y, z)]; return !!b && B[b].solid; };
  const isNight = (w) => { const t = (w.t % DAY) / DAY; return t > 0.62 && t < 0.96; };
  const add = (w, D, k, x, y, z) => { const id = w.mid++; D.mobs.set(id, { id, k, x, y, z, r: Math.random() * 6, hp: MOBS[k].hp, vy: 0, turn: 0, cd: 0 }); };
  function spawnMobs(w, dim, D, ps) {
    if (dim === 2) { if (![...D.mobs.values()].some((m) => m.k === 'whale') && !w.flags.whale) add(w, D, 'whale', 80, 48, 50); return; }
    const cnt = (f) => [...D.mobs.values()].filter(f).length;
    const hostile = w.mode === 'survival', p = ps[Math.floor(Math.random() * ps.length)];
    const a = Math.random() * 6.28, r = 12 + Math.random() * 16, x = Math.floor(p.p[0] + Math.sin(a) * r), z = Math.floor(p.p[2] + Math.cos(a) * r);
    if (x < 2 || z < 2 || x >= W - 2 || z >= W - 2) return;
    const free = (y) => solidAt(D, x, y - 1, z) && !D.data[idx(x, y, z)] && !D.data[idx(x, y + 1, z)];
    const lit = (y) => { for (let q = -4; q <= 4; q++) for (let c = -4; c <= 4; c++) for (let e = -3; e <= 3; e++) if (inside(x + q, y + e, z + c) && (B[D.data[idx(x + q, y + e, z + c)]] || {}).light >= 12) return true; return false; };
    if (dim === 0) {
      let top = HT - 3; while (top > 0 && !solidAt(D, x, top, z)) top--;
      if (top <= 0) return;
      const g = D.data[idx(x, top, z)];
      if ((g === 1 || g === 33) && free(top + 1) && cnt((m) => !MOBS[m.k].dmg && !m.pet) < 7 + ps.length * 2) add(w, D, ['mong', 'mong', 'mong', 'tong', 'tong', 'fox', 'sol', 'deer'][Math.floor(Math.random() * 8)], x + 0.5, top + 1, z + 0.5);
      if (!hostile || cnt((m) => MOBS[m.k].dmg) >= 5 + ps.length * 3) return;
      if (w.flags.lit) { const li = +w.flags.lit.split(':')[1]; if (Math.hypot(li % W - x, Math.floor(li / W) % W - z) < 28) return; }
      if (isNight(w) && free(top + 1) && !lit(top + 1)) return add(w, D, 'geu', x + 0.5, top + 2, z + 0.5);
      const y = Math.floor(p.p[1] + (Math.random() - 0.5) * 12);
      if (y > 2 && y < top - 4 && free(y) && !lit(y)) add(w, D, 'gasi', x + 0.5, y, z + 0.5);
    } else if (hostile && cnt(() => true) < 5 + ps.length * 3) {
      const y = Math.floor(p.p[1] + (Math.random() - 0.5) * 16);
      if (y > 3 && y < HT - 5 && !D.data[idx(x, y, z)] && !D.data[idx(x, y + 1, z)]) add(w, D, 'bang', x + 0.5, y, z + 0.5);
    }
  }
  function stepMobs(w, dim, D, ps, dt) {
    const night = isNight(w);
    for (const m of D.mobs.values()) {
      const T = MOBS[m.k]; let q = null, qd = 1e9;
      for (const p of ps) { const d = Math.hypot(p.p[0] - m.x, p.p[1] - m.y, p.p[2] - m.z); if (d < qd) { qd = d; q = p; } }
      m.cd -= dt;
      if (m.k === 'whale') { stepWhale(w, D, m, ps, dt); continue; }
      const own = m.pet && w.players.get(m.pet), mine = own && own.dim === dim ? own : null;
      if (m.pet) {
        if (mine && mine.ride === m.id) { m.x = mine.p[0]; m.y = mine.p[1]; m.z = mine.p[2]; m.r = mine.r[0] + Math.PI; continue; }
        if (mine && !m.sit && (m.y < -8 || Math.hypot(mine.p[0] - m.x, mine.p[1] - m.y, mine.p[2] - m.z) > 22)) { [m.x, m.y, m.z] = mine.p; m.vy = 0; }
        if (m.y < -8 || m.sit || !mine) { if (m.y < -8) m.y = 40; if (solidAt(D, m.x, m.y - 0.1, m.z) || m.y < 0) continue; }
      }
      if (!m.pet && (qd > 60 || m.y < -8)) { D.mobs.delete(m.id); continue; }
      if (m.k === 'geu' && !night) { m.hp -= 2 * dt; if (m.hp <= 0) { D.mobs.delete(m.id); continue; } }
      const guard = T.dmg && [...D.mobs.values()].find((s) => s.pet && s.k === 'sol' && Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z) < 9);
      const chase = T.dmg && !guard && w.mode === 'survival' && qd < 15 && q.d.hp > 0;
      let go = 0;
      if (mine && !m.sit) { // 주인을 따라가고, 여우는 가까운 적에게 달려들어요
        const foe = m.k === 'fox' ? [...D.mobs.values()].find((e) => MOBS[e.k].dmg && e.k !== 'whale' && Math.hypot(e.x - mine.p[0], e.y - mine.p[1], e.z - mine.p[2]) < 10) : null;
        const to = foe ? [foe.x, foe.y, foe.z] : mine.p, d = Math.hypot(to[0] - m.x, to[2] - m.z);
        if (d > (foe ? 0.8 : 2.6)) { m.r = Math.atan2(to[0] - m.x, to[2] - m.z); go = foe ? 5.5 : Math.min(6.5, 2.4 + d * 0.5); }
        if (foe && d < 1.8 && Math.abs(foe.y - m.y) < 2.5 && m.cd <= 0) { m.cd = 0.8; foe.hp -= 4; foe.kb = 0.2; cast(w, dim, { a: 'mhit', id: foe.id }); if (foe.hp <= 0) { D.mobs.delete(foe.id); give(mine.uid, MOBS[foe.k].drop); } }
      }
      if (guard) m.r = Math.atan2(m.x - guard.x, m.z - guard.z);
      else if (m.pet) { /* 위에서 정했어요 */ } else if (chase) m.r = Math.atan2(q.p[0] - m.x, q.p[2] - m.z);
      else if ((m.turn -= dt) < 0) { m.turn = 1 + Math.random() * 4; m.r += (Math.random() - 0.5) * 3; m.still = !m.scare && Math.random() < 0.45; m.scare = 0; }
      const v = m.kb > 0 ? -5 : m.pet ? go : guard ? T.v : m.still && !chase ? 0 : T.v * (m.scare ? 2.6 : 1) * (chase || !T.dmg ? 1 : 0.4); m.kb = Math.max(0, (m.kb || 0) - dt);
      const nx = m.x + Math.sin(m.r) * v * dt, nz = m.z + Math.cos(m.r) * v * dt;
      if (T.fly) {
        if (!solidAt(D, nx, m.y + 0.4, nz)) { m.x = nx; m.z = nz; } else if (!chase) m.r += 1.6; else if (!solidAt(D, m.x, m.y + 1.5, m.z)) m.y += 2 * dt;
        const ty = chase ? q.p[1] + 0.6 : m.y + Math.sin(w.t + m.id) * 0.4, dy = Math.max(-2.5, Math.min(2.5, ty - m.y)) * dt;
        if (!solidAt(D, m.x, m.y + dy + (dy > 0 ? 0.9 : 0), m.z)) m.y += dy;
      } else {
        const up = solidAt(D, nx, m.y + 0.2, nz), ground = solidAt(D, m.x, m.y - 0.1, m.z);
        if (up && !solidAt(D, nx, m.y + 1.2, nz) && ground) { m.x = nx; m.z = nz; m.y = Math.floor(m.y + 0.2) + 1; }
        else if (up || (ground && ![1, 2, 3].some((k) => solidAt(D, nx, m.y - k, nz)))) { if (!m.pet) m.r += 2; } // 벽이나 섬 끝에서는 돌아서요
        else { m.x = nx; m.z = nz; }
        if (!solidAt(D, m.x, m.y - 0.1, m.z)) { m.vy = Math.max(-14, m.vy - 22 * dt); let d = m.vy * dt; while (d < 0) { const s = Math.max(d, -0.5); if (solidAt(D, m.x, m.y + s, m.z)) { m.y = Math.floor(m.y + s) + 1; m.vy = 0; break; } m.y += s; d -= s; } } else m.vy = 0;
      }
      if (chase && qd < 1.5 && m.cd <= 0) { m.cd = 1.1; S(q.uid, { a: 'hurt', n: T.dmg, from: [m.x, m.z] }); }
    }
  }
  // 밤고래: 높이 떠다니다가 별등 3개가 모두 켜지면 내려와요. 25초 뒤 별등이 꺼지고 다시 올라가요
  function stepWhale(w, D, m, ps, dt) {
    const lit = M.LAMPS.every((i) => D.data[i] === 45);
    if (lit && !m.low) { m.low = 25; cast(w, 2, { a: 'say', t: '🐋 밤고래가 내려와요! 지금 공격해요!' }); }
    if (m.low) { m.low -= dt; if (m.low <= 0) { m.low = 0; for (const i of M.LAMPS) put(w, 2, i, 44); cast(w, 2, { a: 'say', t: '별등이 꺼졌어요. 다시 켜야 고래가 내려와요' }); } }
    m.ang = (m.ang || 0) + dt * (m.low ? 0.5 : 0.28);
    let tx = 80 + Math.sin(m.ang) * 24, tz = 80 + Math.cos(m.ang) * 24, ty = 47;
    if (m.low) { const p = ps[Math.floor(w.t / 5) % ps.length]; if (p) { tx = p.p[0]; tz = p.p[2]; ty = p.p[1] + 1.2; } else ty = 33; if (m.cd > 0) ty += 6; }
    const dx = tx - m.x, dy = ty - m.y, dz = tz - m.z, d = Math.hypot(dx, dy, dz) || 1, s = Math.min(d, 7 * dt);
    m.x += dx / d * s; m.y += dy / d * s; m.z += dz / d * s; if (Math.hypot(dx, dz) > 0.5) m.r = Math.atan2(dx, dz);
    if (m.low && m.cd <= 0) for (const p of ps) if (Math.hypot(p.p[0] - m.x, (p.p[1] - m.y) * 1.3, p.p[2] - m.z) < 3) { m.cd = 3; if (w.mode === 'survival') S(p.uid, { a: 'hurt', n: 6, from: [m.x, m.z] }); }
  }
  function hit(w, p, m) {
    const D = dimOf(w, p.dim), o = D.mobs.get(m.id | 0), now = Date.now();
    if (!o || now - p.hitT < 250) return;
    if (o.pet) return S(p.uid, { a: 'say', t: `${MOBS[o.k].name}은(는) 우리 친구예요!` });
    const shot = m.far && (m.h | 0) === 143;
    if (shot ? now - p.hitT < 550 || Math.hypot(o.x - p.p[0], o.y - p.p[1], o.z - p.p[2]) > 27 : Math.hypot(o.x - p.p[0], o.y - p.p[1], o.z - p.p[2]) > (o.k === 'whale' ? 9 : 6)) return;
    p.hitT = now;
    const t = I[m.h | 0]; // 검이 제일 세요
    o.hp -= shot ? 5 : M.runeLv(m.u | 0, 4) * 2 + (t && t.kind != null ? (t.kind === 3 ? 4 + t.tier * 2 : 2 + t.tier) : 1.5);
    if (o.k !== 'whale') { o.r = Math.atan2(p.p[0] - o.x, p.p[2] - o.z); o.kb = 0.25; if (!MOBS[o.k].dmg) { o.scare = 1; o.turn = 3; o.still = false; } }
    cast(w, p.dim, { a: 'mhit', id: o.id });
    if (o.hp > 0) return;
    D.mobs.delete(o.id);
    if (o.k === 'whale') { w.flags.whale = 1; w.dirty = true; for (const q of w.players.values()) if (q.dim === 2) give(q.uid, [[113, 1], [104, 8], [142, 1]]); cast(w, null, { a: 'flags', f: w.flags, won: 1 }); for (const i of M.LAMPS) put(w, 2, i, 44); } else if (w.mode !== 'creative') give(p.uid, MOBS[o.k].drop);
  }

  function tick() {
    for (const w of live.values()) {
      if (!w.players.size) continue;
      const dt = TICK / 1000, now = Date.now(); w.t += dt; w.n++;
      for (const p of w.players.values()) if (now - p.seen > 90000) { S(p.uid, { a: 'kick', t: '오래 움직이지 않아서 세계에서 나왔어요.' }); leave(p.uid); }
      const by = [[], [], []]; for (const p of w.players.values()) by[p.dim].push(p);
      by.forEach((ps, dim) => {
        if (!ps.length) return;
        const D = dimOf(w, dim);
        if (w.n % 8 === 0) spawnMobs(w, dim, D, ps);
        stepMobs(w, dim, D, ps, dt); C.step(w, dim, D, ps);
        const pl = ps.map((p) => [p.uid, ...p.p, p.r[0], p.r[1], p.held]);
        const ms = mobList(D);
        for (const p of ps) S(p.uid, { a: 'tick', t: w.t, ps: pl, ms });
        if (w.n % 10 === 0) for (const [i, at] of D.crops) if (w.t >= at) grow(w, dim, D, i);
      });
      // 모두 이불에 누우면 아침이 와요
      const up = [...w.players.values()].filter((p) => p.dim === 0);
      if (up.length && isNight(w) && up.every((p) => p.sleep)) { w.t = (Math.floor(w.t / DAY) + 1) * DAY + DAY * 0.04; w.dirty = true; for (const p of up) p.sleep = false; cast(w, 0, { a: 'wake', t: w.t }); }
      if (w.n % 150 === 0) { w.dirty = true; save(w); for (const p of w.players.values()) saveP(w, p); }
    }
  }
  function grow(w, dim, D, i) {
    const b = D.data[i]; D.crops.delete(i);
    if (b === 38) { const x = i % W, y = Math.floor(i / W / W), z = Math.floor(i / W) % W; for (const [k, v] of M.growTree(D.data, x, y, z, w.seed)) { D.edits.set(k, v); cast(w, dim, { a: 'set', i: k, b: v }); } w.dirty = true; } else if (B[b] && B[b].crop) put(w, dim, i, B[b].crop);
  }
  const C = createCircuit({ put, dimOf, cast, S, give, add, DAY, MAX_EDITS });
  const timer = setInterval(tick, TICK); timer.unref();

  // ---------- 들어오기 / 나가기 ----------
  async function enter(uid, id) {
    const row = await get('SELECT data FROM sky_players WHERE world_id = ? AND user_id = ?', [id, uid]);
    if (!row) return S(uid, { a: 'kick', t: '들어갈 수 없는 세계예요.' });
    if (where.has(uid)) await leave(uid);
    if (!live.has(id) && live.size >= MAX_ACTIVE) return S(uid, { a: 'kick', t: '지금 열린 세계가 너무 많아요. 잠시 후 다시 해 주세요.' });
    const w = await load(id); if (!w) return S(uid, { a: 'kick', t: '없어진 세계예요.' });
    if (w.players.size >= MAX_IN) return S(uid, { a: 'kick', t: `한 세계에는 ${MAX_IN}명까지 들어갈 수 있어요.` });
    let raw = {}; try { raw = JSON.parse(row.data); } catch { /* 처음 */ }
    const d = cleanData(raw), dim = [1, 2].includes(raw.dim) ? raw.dim : 0;
    const p = { uid, nick: await nickOf(uid), d, dim, ret: Array.isArray(raw.ret) ? raw.ret : null, p: d.p || dimOf(w, dim).spawn, r: d.r, held: 0, seen: Date.now(), setT: 0, setN: 0, hitT: 0 };
    w.players.set(uid, p); where.set(uid, id);
    sendDim(w, p, 'init');
    cast(w, p.dim, { a: 'join', p: info(p) }, uid);
  }
  async function leave(uid) {
    const w = live.get(where.get(uid)); where.delete(uid);
    if (!w) return;
    const p = w.players.get(uid); w.players.delete(uid);
    if (!p) return;
    cast(w, null, { a: 'left', id: uid });
    await saveP(w, p);
    if (!w.players.size) { w.dirty = true; await save(w); if (!w.players.size && ![...where.values()].includes(w.id)) live.delete(w.id); }
  }
  // 먹이 주기 · 앉히기 · 타기
  function mobUse(w, p, m) {
    const D = dimOf(w, p.dim), o = D.mobs.get(m.id | 0), T = o && MOBS[o.k], back = () => { if (m.item && I[m.item] && w.mode !== 'creative') give(p.uid, [[m.item | 0, 1]]); };
    if (!T || !T.tame || Math.hypot(o.x - p.p[0], o.y - p.p[1], o.z - p.p[2]) > 6) return back();
    const say = (t) => S(p.uid, { a: 'say', t });
    if (!o.pet) {
      if (!T.tame.includes(m.item | 0)) { back(); return say(`${T.name}은(는) ${T.tame.map((i) => I[i].name).join('·')}을(를) 좋아해요`); }
      if (petList(w).filter((q) => q.uid === p.uid).length >= 6) { back(); return say('친구는 6마리까지 데리고 다닐 수 있어요'); }
      o.still = true; o.turn = 3;
      if (Math.random() < 0.6) return say(`${T.name}이(가) 맛있게 먹어요. 조금 더 줘 볼까요?`);
      o.pet = p.uid; o.sit = false; w.dirty = true; S(p.uid, { a: 'tamed', id: o.id }); return say(`💛 ${T.name}과(와) 친구가 됐어요!`);
    }
    back();
    if (o.pet !== p.uid) return say('다른 사람의 친구예요');
    if (o.k === 'deer' && !m.sit) { p.ride = o.id; o.sit = false; return S(p.uid, { a: 'ride', id: o.id }); }
    o.sit = !o.sit; w.dirty = true; say(o.sit ? `${T.name}: 여기서 기다릴게요` : `${T.name}: 따라갈게요!`);
  }
  function fish(w, p) {
    const now = Date.now(), D = dimOf(w, p.dim); if (now - (p.fishT || 0) < 2500) return; p.fishT = now;
    const [x, y, z] = p.p.map(Math.floor); let ok = false;
    for (let a = -7; a <= 7 && !ok; a++) for (let b = -6; b <= 2 && !ok; b++) for (let c = -7; c <= 7; c++) if (inside(x + a, y + b, z + c) && D.data[idx(x + a, y + b, z + c)] === 4) { ok = true; break; }
    if (!ok) return;
    const r = Math.random(); give(p.uid, [[r < 0.75 ? 114 : r < 0.84 ? 105 : r < 0.92 ? 109 : r < 0.97 ? 101 : 104, 1]]);
  }
  function goDim(w, p, to, at) {
    const from = dimOf(w, p.dim), buddies = [...from.mobs.values()].filter((o) => o.pet === p.uid && !o.sit && Math.hypot(o.x - p.p[0], o.y - p.p[1], o.z - p.p[2]) < 24); p.ride = 0;
    cast(w, p.dim, { a: 'left', id: p.uid }, p.uid);
    if (p.dim === 0) p.ret = [...p.p];
    p.dim = to; p.p = at || dimOf(w, to).spawn; p.d.p = p.p; p.sleep = false;
    const D = dimOf(w, to); for (const o of buddies) { from.mobs.delete(o.id); [o.x, o.y, o.z] = p.p; o.vy = 0; D.mobs.set(o.id, o); }
    sendDim(w, p, 'init'); cast(w, to, { a: 'join', p: info(p) }, p.uid); saveP(w, p);
  }

  async function ws(uid, m) {
    if (m.a === 'enter') return enter(uid, m.w | 0);
    const w = live.get(where.get(uid)), p = w && w.players.get(uid);
    if (!p) return;
    p.seen = Date.now();
    if (m.a === 'mv') {
      if (m.dim !== p.dim) return; // 세계를 옮기는 중에 늦게 온 위치는 무시해요
      if (Array.isArray(m.p)) p.p = [num(m.p[0], -60, W + 60, 80), num(m.p[1], -80, 200, 32), num(m.p[2], -60, W + 60, 80)];
      if (Array.isArray(m.r)) p.r = [num(m.r[0], -1e4, 1e4), num(m.r[1], -2, 2)];
      p.held = I[m.h | 0] ? m.h | 0 : 0;
    } else if (m.a === 'set') setBlock(w, p, m);
    else if (m.a === 'hit') hit(w, p, m);
    else if (m.a === 'mob') mobUse(w, p, m);
    else if (m.a === 'off') p.ride = 0;
    else if (m.a === 'fish') fish(w, p);
    else if (m.a === 'say!') { // 주인이 메뉴에서 바로 쓰는 명령
      if (uid !== w.owner) return S(uid, { a: 'say', t: '명령은 세계 주인만 쓸 수 있어요' });
      S(uid, { a: 'cmdr', t: C.command(w, { dim: p.dim, at: p.p.map(Math.floor), self: p }, String(m.t || '').slice(0, 200)) });
    } else if (m.a === 'cmd') {
      const i = m.i | 0, D = dimOf(w, p.dim); if (uid !== w.owner || D.data[i] !== 67) return;
      w.cmds[p.dim + ':' + i] = String(m.t || '').replace(/[\r\n]+/g, ' ').slice(0, 200); w.dirty = true; S(uid, { a: 'say', t: '⌨️ 명령을 저장했어요. 신호가 오면 실행돼요' });
    }
    else if (m.a === 'save') { if (m.dim === p.dim) p.d = cleanData(m.d); }
    else if (m.a === 'leave') await leave(uid);
    else if (m.a === 'sleep') { p.sleep = !!m.on && isNight(w) && p.dim === 0; if (p.sleep) { const all = [...w.players.values()].filter((q) => q.dim === 0); cast(w, 0, { a: 'say', t: `🛏️ ${p.nick} 자는 중 (${all.filter((q) => q.sleep).length}/${all.length})` }); } }
    else if (m.a === 'void') { const D = dimOf(w, 0); if (p.dim) goDim(w, p, 0, p.d.spawn || D.spawn); }
    else if (['use', 'cput', 'ctake'].includes(m.a)) {
      const x = m.x | 0, y = m.y | 0, z = m.z | 0, D = dimOf(w, p.dim), i = idx(x, y, z);
      if (!inside(x, y, z) || !near(p, x, y, z, 8)) return;
      const b = D.data[i];
      if (B[b] && B[b].use === 'chest') {
        const c = chestOf(w, p.dim, i);
        if (m.a === 'cput') {
          const s = slot(m.s); if (!s) return;
          let left = s[1];
          if (!I[s[0]].dur) for (const q of c) if (q && q[0] === s[0]) { const n = Math.min(left, I[s[0]].max - q[1]); q[1] += n; left -= n; }
          for (let k = 0; k < 27 && left; k++) if (!c[k]) { c[k] = [...s]; c[k][1] = left; left = 0; }
          if (left) { s[1] = left; give(uid, [s]); }
        } else if (m.a === 'ctake') { const k = m.k | 0; if (!c[k]) return; const s = c[k]; c[k] = null; give(uid, [s]); }
        w.dirty = true;
        for (const q of w.players.values()) if (q.dim === p.dim && (q.uid === uid || q.look === i)) S(q.uid, { a: 'chest', i, c });
        p.look = i;
      } else if (m.a !== 'use') { if (m.a === 'cput') { const s = slot(m.s); if (s) give(uid, [s]); } } else if (b === 36 || b === 37) {
        put(w, p.dim, i, b === 36 ? 37 : 36);
      } else if (b === 52 || b === 53) put(w, p.dim, i, b === 52 ? 53 : 52);
      else if (b === 54) { D.timer.set(i, w.t + 1); put(w, p.dim, i, 55); }
      else if (b === 66) { const k = p.dim + ':' + i; w.tones[k] = ((w.tones[k] ?? -1) + 1) % 15; w.dirty = true; cast(w, p.dim, { a: 'note', i, n: w.tones[k] }); }
      else if (b === 67) {
        if (uid !== w.owner) return S(uid, { a: 'say', t: '명령 블록은 세계 주인만 열 수 있어요' });
        S(uid, { a: 'cmd', i, t: w.cmds[p.dim + ':' + i] || '', last: w.cmdLast[p.dim + ':' + i] || '' });
      } else if (b === 44) {
        if (w.flags.whale) return S(uid, { a: 'say', t: '밤고래는 이미 별이 되었어요 ✨' });
        put(w, p.dim, i, 45);
      } else if (b === 46 || b === 47) {
        const to = b === 46 ? (p.dim === 1 ? 0 : 1) : p.dim === 2 ? 0 : 2;
        goDim(w, p, to, to === 0 ? p.ret : null);
      }
    }
  }

  // ---------- 주소 ----------
  function routes(app, auth, wrap, bad) {
    app.get('/api/sky/worlds', auth, wrap(async (req, res) => {
      const rows = await all(`SELECT w.id, w.owner_id, w.name, w.mode, w.code, u.nickname, p.seen_at,
        (SELECT COUNT(*) FROM sky_players q WHERE q.world_id = w.id) AS members
        FROM sky_players p JOIN sky_worlds w ON w.id = p.world_id JOIN users u ON u.id = w.owner_id WHERE p.user_id = ? ORDER BY p.seen_at DESC`, [req.user.id]);
      res.json({ list: rows.map((r) => ({ id: r.id, name: r.name, mode: r.mode, code: r.code, mine: r.owner_id === req.user.id, owner: r.nickname, members: r.members, on: live.has(r.id) ? live.get(r.id).players.size : 0 })) });
    }));
    app.post('/api/sky/worlds', auth, wrap(async (req, res) => {
      const name = String(req.body.name || '').trim(), mode = String(req.body.mode || '');
      if (!name || [...name].length > 16) return bad(res, '세계 이름은 1~16자로 써 주세요.');
      if (!MODES.includes(mode)) return bad(res, '없는 방식이에요.');
      if ((await get('SELECT COUNT(*) AS n FROM sky_worlds WHERE owner_id = ?', [req.user.id])).n >= MAX_WORLDS) return bad(res, `세계는 한 사람이 ${MAX_WORLDS}개까지 만들 수 있어요.`);
      const seed = crypto.randomInt(1, 2 ** 31 - 1);
      const id = (await run('INSERT INTO sky_worlds (owner_id, name, seed, mode, code, created_at) VALUES (?,?,?,?,?,?)', [req.user.id, name, seed, mode, mkCode(), Date.now()])).id;
      await run('INSERT INTO sky_players (world_id, user_id, seen_at) VALUES (?,?,?)', [id, req.user.id, Date.now()]);
      res.json({ id: Number(id) });
    }));
    app.post('/api/sky/join', auth, wrap(async (req, res) => {
      const w = await get('SELECT id FROM sky_worlds WHERE code = ?', [String(req.body.code || '').trim().toUpperCase()]);
      if (!w) return bad(res, '초대 코드를 다시 확인해 주세요.', 404);
      await run('INSERT OR IGNORE INTO sky_players (world_id, user_id, seen_at) VALUES (?,?,?)', [w.id, req.user.id, Date.now()]);
      res.json({ id: w.id });
    }));
    // 주인이면 세계를 지우고, 손님이면 목록에서만 빼요
    app.post('/api/sky/remove', auth, wrap(async (req, res) => {
      const id = Number(req.body.id) | 0, w = await get('SELECT owner_id FROM sky_worlds WHERE id = ?', [id]);
      if (!w) return bad(res, '없는 세계예요.', 404);
      if (where.get(req.user.id) === id) await leave(req.user.id);
      if (w.owner_id !== req.user.id) { await run('DELETE FROM sky_players WHERE world_id = ? AND user_id = ?', [id, req.user.id]); return res.json({ ok: true }); }
      close(id);
      await run('DELETE FROM sky_players WHERE world_id = ?', [id]); await run('DELETE FROM sky_worlds WHERE id = ?', [id]);
      res.json({ ok: true });
    }));
  }
  function close(id) {
    const w = live.get(id); if (!w) return;
    w.gone = true; live.delete(id);
    for (const p of w.players.values()) { where.delete(p.uid); S(p.uid, { a: 'kick', t: '주인이 이 세계를 지웠어요.' }); }
  }
  // 탈퇴 (트랜잭션 안에서 불러요. 들어가 있던 세계는 그 전에 leave로 정리해요)
  async function removeUser(t, uid) {
    for (const r of (await t.execute({ sql: 'SELECT id FROM sky_worlds WHERE owner_id = ?', args: [uid] })).rows) { close(Number(r.id)); await t.execute({ sql: 'DELETE FROM sky_players WHERE world_id = ?', args: [r.id] }); }
    await t.execute({ sql: 'DELETE FROM sky_worlds WHERE owner_id = ?', args: [uid] });
    await t.execute({ sql: 'DELETE FROM sky_players WHERE user_id = ?', args: [uid] });
  }
  return { init, routes, ws, leave, removeUser, saveAll };
};
