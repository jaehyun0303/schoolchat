'use strict';
// ☁️ 디톡 하늘섬 — 세계 저장, 같이 놀기, 생물 움직임. 블록이 바뀌는 순서는 서버가 정해요(복사 버그 방지)
const crypto = require('node:crypto');
const M = require('./public/skymap.js'), WILD = require('./public/skywild.js');
const { W, HT, B, I, idx, inside } = M;
const KINDS = ['wild', 'sky']; // wild = 야생(넓은 땅), sky = 처음 버전의 하늘섬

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
const MAX_WORLDS = 5, MAX_IN = 8, MAX_ACTIVE = 12, DAY = 600, TICK = 200, MAX_EDITS = 150000;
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
  whale: { hp: 160, v: 7, dmg: 6, fly: 1, drop: [] }, // 밤고래 (별바다)
  // 야생의 생물
  pig: { hp: 10, v: 1, drop: [[116, 2]] }, // 꿀꿀
  rabb: { hp: 4, v: 2, drop: [[116, 1]] }, // 깡총
  bat: { hp: 4, v: 2, fly: 1, drop: [] }, // 박쥐
  wolf: { hp: 24, v: 2.4, tame: [149], name: '늑돌이' }, // 뼛조각을 주면 친구가 돼요. 같이 싸워요
  spid: { hp: 15, v: 3.5, dmg: 3, drop: [[177, 2]] }, // 등불거미
  slime: { hp: 12, v: 2, dmg: 2, drop: [[178, 2]] }, // 말캉이: 둘로 나뉘어요
  witch: { hp: 24, v: 2, dmg: 4, shoot: 4, drop: [[150, 1], [101, 1]] }, // 물약할매
  blink: { hp: 34, v: 3.6, dmg: 5, calm: 1, drop: [[174, 1]] }, // 깜빡이: 건드리지 않으면 순해요
  lant: { hp: 16, v: 1.4, dmg: 5, fly: 1, shoot: 1, big: 1, drop: [[112, 1], [101, 2]] }, // 풍등이 (울림골)
  ember: { hp: 22, v: 2.4, dmg: 4, fly: 1, shoot: 5, drop: [[101, 4], [110, 1]] }, // 불도깨비 (울림골)
  golem: { hp: 100, v: 1.6, name: '돌쇠', drop: [] }, // 마을을 지켜요
  hydra: { hp: 300, v: 5, dmg: 5, fly: 1, drop: [] }, // 히드라: 머리 셋
  cow: { hp: 10, v: 1, drop: [[116, 2]] }, // 음매 (순해요)
  hen: { hp: 5, v: 1.3, drop: [[116, 1], [109, 1]] }, // 꼬꼬 (순해요)
  npc: { hp: 40, v: 1, name: '마을 사람', drop: [] },
  zomb: { hp: 18, v: 2.5, dmg: 3, burn: 1, drop: [[110, 1]] }, // 터벅이 (밤, 동굴)
  bone: { hp: 14, v: 2.4, dmg: 3, burn: 1, shoot: 1, drop: [[149, 2]] }, // 달그락: 멀리서 뼛조각을 던져요
  puff: { hp: 12, v: 2.7, dmg: 8, pop: 1, drop: [[101, 2]] }, // 펑펑이: 다가와서 부풀다가 펑!
  guard: { hp: 60, v: 2.7, dmg: 6, drop: [[104, 1], [118, 1]] }, // 신전지기
  ward: { hp: 130, v: 3.6, dmg: 9, deaf: 1, drop: [[104, 6], [112, 2]] }, // 울림지기: 앞을 못 보고 소리로만 찾아요 (고대 도시)
  fin: { hp: 18, v: 2.6, dmg: 4, fly: 1, swim: 1, shoot: 4, drop: [[114, 2], [104, 1]] }, // 가시어 (바닷속 신전)
  squid: { hp: 8, v: 1.2, fly: 1, swim: 1, drop: [[110, 1]] }, // 먹물둥이
  dokk: { hp: 18, v: 2.6, dmg: 4, calm: 1, stay: 1, drop: [[103, 1]] }, // 도깨비: 초록쇠를 주면 물건을 바꿔 줘요 (불꽃골)
  dragon: { hp: 320, v: 13, dmg: 6, fly: 1, drop: [] }, // 어둠용 (별끝)
  crys: { hp: 4, v: 0, fly: 1, drop: [] } // 기둥 위의 수정: 용을 회복시켜요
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
  const pos = (p) => (Array.isArray(p) && p.length >= 3 ? [num(p[0], 0, W, 80), num(p[1], -60, 200, 32), num(p[2], 0, W, 80)] : null);
  d = d && typeof d === 'object' ? d : {};
  return { p: pos(d.p), r: [num(d.r && d.r[0], -1e4, 1e4), num(d.r && d.r[1], -2, 2)], inv: slots(d.inv, 36), hp: num(d.hp, 0, 20, 20), en: num(d.en, 0, 20, 20), spawn: pos(d.spawn), q: Math.floor(num(d.q, 0, 50)), xp: Math.floor(num(d.xp, 0, 1e6)) };
}

// 처음 버전(160×160)에서 저장한 칸 번호를 지금 번호로 바꿔요
function upgrade(st) {
  const k2 = (k) => { const [d, i] = k.split(':'); return d + ':' + M.up(+i); }, obj = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k2(k), v]));
  const e = {}; for (const d in st.e) e[d] = st.e[d].map((x, j) => (j % 2 ? x : M.up(x)));
  const f = { ...(st.f || {}) }; if (f.lit) f.lit = k2(f.lit);
  return { ...st, v: 2, e, c: (st.c || []).map(([k, v]) => [k2(k), v]), k: obj(st.k), n: obj(st.n), f };
}

module.exports = function createSkyIsle({ client, get, run, all, sendTo, nickOf }) {
  const live = new Map(); // 열려 있는 세계
  const where = new Map(); // uid → 세계 id
  const opening = new Map();
  async function init() { await client.executeMultiple(SCHEMA); try { await client.execute("ALTER TABLE sky_worlds ADD COLUMN kind TEXT NOT NULL DEFAULT 'sky'"); } catch { /* 이미 있음 */ } }

  // ---------- 세계 열기 / 저장 ----------
  function dimOf(w, d) {
    if (w.dims[d]) return w.dims[d];
    const sp = WILD.space(w.kind, w.seed, d), D = { data: sp, edits: sp.edits, spawn: sp.spawn, loot: sp.loot, mobs: new Map(), crops: new Map(), circ: new Set(), timer: new Map(), slow: new Map(), flip: new Map(), pw: new Set(), shots: [], sid: 1, wake: true };
    const saved = w.saved[d] || [];
    for (let i = 0; i + 1 < saved.length; i += 2) { sp.remember(saved[i], saved[i + 1]); if (C.isC(saved[i + 1])) D.circ.add(saved[i]); if (B[saved[i + 1]] && B[saved[i + 1]].crop) D.crops.set(saved[i], w.t + 30 + Math.random() * 40); }
    w.dims[d] = D;
    for (const p of w.pets.filter((q) => q.dim === d)) { add(w, D, p.k, p.x, p.y, p.z); const m = D.mobs.get(w.mid - 1); m.pet = p.uid; m.sit = !!p.sit; if (!p.uid) m.bred = 1; }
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
      if (st.e && !st.v) st = upgrade(st);
      const w = { id, kind: KINDS.includes(row.kind) ? row.kind : 'sky', owner: row.owner_id, name: row.name, seed: row.seed, mode: row.mode, code: row.code, saved: st.e || {}, dims: {}, chests: new Map(st.c || []), t: num(st.t, 0, 1e12, DAY * 0.08), flags: st.f || {}, pets: (Array.isArray(st.p) ? st.p : []).filter((q) => q && MOBS[q.k] && (MOBS[q.k].tame || !q.uid)), cmds: st.k && typeof st.k === 'object' ? st.k : {}, tones: st.n && typeof st.n === 'object' ? st.n : {}, cmdLast: {}, players: new Map(), dirty: false, mid: 1, n: 0 };
      dimOf(w, 0);
      live.set(id, w);
      return w;
    })().finally(() => opening.delete(id));
    opening.set(id, job);
    return job;
  }
  function petList(w) {
    const out = [...w.pets];
    for (const d in w.dims) for (const m of w.dims[d].mobs.values()) if (m.pet || (m.bred && out.length < 60)) out.push({ k: m.k, uid: m.pet || 0, sit: m.sit ? 1 : 0, dim: +d, x: +m.x.toFixed(1), y: +m.y.toFixed(1), z: +m.z.toFixed(1) });
    return out;
  }
  async function save(w) {
    if (!w.dirty || w.gone) return;
    w.dirty = false;
    const e = { ...w.saved };
    for (const d in w.dims) { const a = []; for (const [i, b] of w.dims[d].edits) a.push(i, b); e[d] = a; }
    const st = JSON.stringify({ v: 2, e, c: [...w.chests], t: Math.round(w.t), f: w.flags, p: petList(w), k: w.cmds, n: w.tones });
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
    S(p.uid, { a, w: w.id, own: p.uid === w.owner ? 1 : 0, name: w.name, code: w.code, seed: w.seed, kind: w.kind, mode: w.mode, dim: p.dim, e: flat(D), t: w.t, f: w.flags, d: p.d, spawn: D.spawn, day: DAY,
      ps: [...w.players.values()].filter((q) => q.uid !== p.uid && q.dim === p.dim).map(info), ms: mobList(D) });
  }

  // ---------- 블록 바꾸기 ----------
  function put(w, dim, i, b, quiet) {
    const D = dimOf(w, dim), old = D.data.get(i);
    if (old === b) return;
    D.data.set(i, b); w.dirty = true;
    if (B[b] && B[b].crop) D.crops.set(i, w.t + (b === 38 || b === 99 ? 60 : 45) + Math.random() * 60); else D.crops.delete(i);
    if (old === 67) delete w.cmds[dim + ':' + i];
    if (old === 66) delete w.tones[dim + ':' + i];
    if (old === 15) w.chests.delete(dim + ':' + i);
    if (D.circ.size || C.isC(b)) C.reg(D, i, b);
    if (!quiet) cast(w, dim, { a: 'set', i, b });
  }
  const water = (D, i) => D.data.get(i) === 4;
  function flow(w, dim, i) { // 빈칸이 되면 옆·위의 물이 들어와서 아래로 흘러요
    const D = dimOf(w, dim), WW = W * W, x = i % W, z = Math.floor(i / W) % W;
    if (!(water(D, i + WW) || (x > 0 && water(D, i - 1)) || (x < W - 1 && water(D, i + 1)) || (z > 0 && water(D, i - W)) || (z < W - 1 && water(D, i + W)))) return;
    for (let k = i, n = 0; k >= 0 && n < HT && D.data.get(k) === 0; k -= WW, n++) put(w, dim, k, 4);
  }
  const give = (uid, items) => { if (items.length) S(uid, { a: 'give', items }); };
  function fresh(w, dim, i) { // 처음 여는 보물 상자는 물건을 여기저기 흩어 놓아요
    const D = dimOf(w, dim), kind = D.loot.get(i), out = Array(27).fill(null); if (!kind || D.edits.has(i)) return out;
    WILD.lootOf(kind, w.seed, i).forEach((s, k) => { let q = (k * 7 + (i % 11)) % 27; while (out[q]) q = (q + 1) % 27; out[q] = slot(s); }); return out;
  }
  function chestOf(w, dim, i) {
    const k = dim + ':' + i;
    if (!w.chests.has(k)) w.chests.set(k, fresh(w, dim, i));
    return w.chests.get(k);
  }
  const near = (p, x, y, z, r) => Math.hypot(p.p[0] - x - 0.5, p.p[1] + 1.4 - y - 0.5, p.p[2] - z - 0.5) <= r;

  function setBlock(w, p, m) {
    const x = m.x | 0, y = m.y | 0, z = m.z | 0, b = m.b | 0, i = idx(x, y, z), D = dimOf(w, p.dim), cr = w.mode === 'creative';
    if (!inside(x, y, z)) return void (b && !cr && give(p.uid, [[b, 1]]));
    const cur = D.data.get(i), deny = () => { S(p.uid, { a: 'set', i, b: cur }); if (b && !cr) give(p.uid, [[m.item && I[m.item] && I[m.item].plant === b ? m.item | 0 : b, 1]]); };
    const now = Date.now();
    if (now - p.setT > 1000) { p.setT = now; p.setN = 0; }
    if (++p.setN > 30 || !near(p, x, y, z, 8) || D.edits.size >= MAX_EDITS) return deny();
    if (b === 0) {
      if (!cur || cur === 4 || cur === 81 || !B[cur] || (B[cur].hard === Infinity && !(cr && w.kind === 'wild'))) return deny();
      if (cur === 67 && p.uid !== w.owner) { S(p.uid, { a: 'say', t: '명령 블록은 세계 주인만 부술 수 있어요' }); return deny(); }
      const box = B[cur].use === 'chest' ? chestOf(w, p.dim, i) : [], arm = C.armOf(i, cur);
      put(w, p.dim, i, 0); if (arm >= 0 && D.data.get(arm) === 78) put(w, p.dim, arm, 0);
      const out = cr ? [] : M.dropOf(cur, m.h | 0, Math.random, m.u | 0);
      if (B[cur].use === 'chest') for (const s of box) if (s) out.push(s);
      if (cur === 18 && w.flags.lit === p.dim + ':' + i) { delete w.flags.lit; cast(w, null, { a: 'flags', f: w.flags }); }
      const up = i + W * W; // 위에 있던 풀·꽃도 같이 떨어져요
      if (y < HT - 1 && B[D.data.get(up)] && B[D.data.get(up)].shape === 'cross') { if (!cr) out.push(...M.dropOf(D.data.get(up), 0, Math.random)); put(w, p.dim, up, 0); }
      give(p.uid, out);
      flow(w, p.dim, i);
      return;
    }
    if (b === 67 && p.uid !== w.owner) { S(p.uid, { a: 'say', t: '명령 블록은 세계 주인만 놓을 수 있어요' }); return deny(); }
    const d = B[b], seed = m.item && I[m.item] && I[m.item].plant === b, below = y > 0 ? D.data.get(i - W * W) : 0;
    if (!d || !(d.place || seed || (cr && M.pickable(b))) || (cur && cur !== 4 && cur !== 81 && B[cur].shape !== 'cross')) return deny();
    if (d.shape === 'cross' && !([1, 2, 33].includes(below) || (b === 32 && B[below] && B[below].opaque))) return deny();
    if (d.solid) for (const q of w.players.values()) if (q.uid !== p.uid && q.dim === p.dim && Math.abs(q.p[0] - x - 0.5) < 0.78 && Math.abs(q.p[2] - z - 0.5) < 0.78 && q.p[1] < y + 1 && q.p[1] + 1.7 > y) return deny();
    const lx = -Math.sin(p.r[0]), lz = -Math.cos(p.r[0]); // 밀대는 보는 쪽으로 밀어요 (아래를 보고 놓으면 위로)
    put(w, p.dim, i, b === 68 ? 68 + (p.r[1] < -0.9 ? 4 : Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 0 : 1) : lz > 0 ? 2 : 3) : b);
    if (b === 18 && p.dim === 0 && !w.flags.lit) { w.flags.lit = p.dim + ':' + i; w.dirty = true; cast(w, null, { a: 'flags', f: w.flags, party: p.nick }); }
  }

  // ---------- 생물 ----------
  const mobList = (D) => [...D.mobs.values()].map((m) => [m.id, m.k, +m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.r.toFixed(2), m.hp, m.pet || 0, m.k === 'npc' ? 10 + m.job : m.k === 'hydra' ? Math.max(1, Math.ceil(m.hp / m.max * 3)) : m.small ? 3 : m.love > 0 ? 4 : m.sit || m.fuse > 0 ? 1 : 0]);
  const solidAt = (D, x, y, z) => { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); if (!inside(x, y, z)) return false; const b = D.data.at(x, y, z); return !!b && B[b].solid; };
  const isNight = (w) => { const t = (w.t % DAY) / DAY; return t > 0.62 && t < 0.96; };
  const add = (w, D, k, x, y, z) => { const id = w.mid++; D.mobs.set(id, { id, k, x, y, z, r: Math.random() * 6, hp: MOBS[k].hp, vy: 0, turn: 0, cd: 0 }); };
  function spawnMobs(w, dim, D, ps) {
    if (w.kind === 'wild' && dim === 2) { // 별끝: 어둠용과 수정 6개
      if (D.boss || (w.flags.dragon && !D.again)) return; D.boss = true; D.again = false;
      for (const [id, m] of D.mobs) if (m.k === 'crys') D.mobs.delete(id);
      add(w, D, 'dragon', 80, 52, 50); const m = D.mobs.get(w.mid - 1); m.max = m.hp = MOBS.dragon.hp + 140 * (ps.length - 1); m.st = 'orbit'; m.tm = 5; m.cd = 4;
      for (const q of WILD.PIL) add(w, D, 'crys', q.x + 0.5, 32.6 + q.h, q.z + 0.5);
      cast(w, 2, { a: 'say', t: '🐉 어둠용이 깨어났어요! 기둥 위의 수정부터 깨요' }); return;
    }
    if (w.kind === 'wild' && dim === 0) { nestMobs(w, dim, D, ps); townFolk(w, D, ps); }
    if (w.kind === 'wild' && dim === 1) nestMobs(w, dim, D, ps);
    if (dim === 2) { if (![...D.mobs.values()].some((m) => m.k === 'whale') && !w.flags.whale) add(w, D, 'whale', 80, 48, 50); return; }
    const cnt = (f) => [...D.mobs.values()].filter(f).length;
    const hostile = w.mode === 'survival', p = ps[Math.floor(Math.random() * ps.length)];
    const a = Math.random() * 6.28, r = 12 + Math.random() * 16, x = Math.floor(p.p[0] + Math.sin(a) * r), z = Math.floor(p.p[2] + Math.cos(a) * r);
    if (x < 2 || z < 2 || x >= W - 2 || z >= W - 2) return;
    const free = (y) => solidAt(D, x, y - 1, z) && !D.data.get(idx(x, y, z)) && !D.data.get(idx(x, y + 1, z));
    const lit = (y) => { for (let q = -4; q <= 4; q++) for (let c = -4; c <= 4; c++) for (let e = -3; e <= 3; e++) if (inside(x + q, y + e, z + c) && (B[D.data.get(idx(x + q, y + e, z + c))] || {}).light >= 12) return true; return false; };
    if (dim === 0 && w.kind === 'wild') {
      let top = HT - 3; while (top > 0 && !solidAt(D, x, top, z)) top--;
      if (D.data.at(x, top + 1, z) === 4 && cnt((m) => m.k === 'squid') < 4) { const d = Math.min(8, WILD.SEA - top); if (d > 3) add(w, D, 'squid', x + 0.5, top + 1.5 + Math.random() * (d - 2), z + 0.5); return; }
      const g = D.data.at(x, top, z), roll = (l) => l[Math.floor(Math.random() * l.length)];
      if ((g === 1 || g === 33) && free(top + 1) && cnt((m) => !MOBS[m.k].dmg && !m.pet && m.k !== 'npc') < 8 + ps.length * 3) add(w, D, roll(g === 33 ? ['mong', 'mong', 'rabb', 'rabb', 'wolf', 'fox', 'cow'] : ['cow', 'cow', 'pig', 'pig', 'hen', 'hen', 'mong', 'mong', 'rabb', 'tong', 'wolf', 'fox', 'sol', 'deer', 'deer']), x + 0.5, top + 1, z + 0.5);
      if (!hostile || cnt((m) => MOBS[m.k].dmg) >= 6 + ps.length * 4) return;
      if (w.flags.lit) { const li = +w.flags.lit.split(':')[1]; if (Math.hypot((li & 4095) - x, (li >> 12 & 4095) - z) < 28) return; }
      if (isNight(w) && top >= WILD.SEA && g !== 4 && ![6, 84, 85].includes(g) && free(top + 1) && !lit(top + 1) && !WILD.sites(w.seed, x, z, x, z).some((o) => o.kind === 'town' && Math.hypot(o.x - x, o.z - z) < 24)) return add(w, D, roll(['zomb', 'zomb', 'zomb', 'zomb', 'bone', 'bone', 'bone', 'spid', 'spid', 'puff', 'puff', 'geu', 'slime', 'witch', 'blink']), x + 0.5, top + 1, z + 0.5);
      const y = Math.floor(p.p[1] + (Math.random() - 0.5) * 14);
      if (y > 2 && y < top - 6 && free(y) && !lit(y)) add(w, D, roll(['gasi', 'zomb', 'bone', 'spid', 'puff', 'slime', 'bat', 'bat']), x + 0.5, y, z + 0.5);
      return;
    }
    if (dim === 0) {
      let top = HT - 3; while (top > 0 && !solidAt(D, x, top, z)) top--;
      if (top <= 0) return;
      const g = D.data.get(idx(x, top, z));
      if ((g === 1 || g === 33) && free(top + 1) && cnt((m) => !MOBS[m.k].dmg && !m.pet) < 7 + ps.length * 2) add(w, D, ['mong', 'mong', 'mong', 'tong', 'tong', 'fox', 'sol', 'deer'][Math.floor(Math.random() * 8)], x + 0.5, top + 1, z + 0.5);
      if (!hostile || cnt((m) => MOBS[m.k].dmg) >= 5 + ps.length * 3) return;
      if (w.flags.lit) { const li = +w.flags.lit.split(':')[1]; if (Math.hypot(li % W - x, Math.floor(li / W) % W - z) < 28) return; }
      if (isNight(w) && free(top + 1) && !lit(top + 1)) return add(w, D, 'geu', x + 0.5, top + 2, z + 0.5);
      const y = Math.floor(p.p[1] + (Math.random() - 0.5) * 12);
      if (y > 2 && y < top - 4 && free(y) && !lit(y)) add(w, D, 'gasi', x + 0.5, y, z + 0.5);
    } else if (w.kind === 'wild' && dim === 1) {
      if (cnt(() => true) > 7 + ps.length * 4) return; let y = Math.floor(p.p[1] + (Math.random() - 0.5) * 24); for (let q = 0; q < 12 && y > 3 && !free(y); q++) y--; if (y > 4 && free(y) && (Math.random() < 0.65 || !hostile)) return void add(w, D, hostile ? ['dokk', 'dokk', 'zomb', 'slime', 'puff', 'geu'][Math.floor(Math.random() * 6)] : 'dokk', x + 0.5, y, z + 0.5);
      if (hostile && y > 8 && y < HT - 8 && [0, 1, 2, 3].every((q) => !D.data.at(x, y + q + 2, z))) add(w, D, ['lant', 'ember', 'bang', 'bang'][Math.floor(Math.random() * 4)], x + 0.5, y + 2, z + 0.5);
    } else if (hostile && cnt(() => true) < 5 + ps.length * 3) {
      const y = Math.floor(p.p[1] + (Math.random() - 0.5) * 16);
      if (y > 3 && y < HT - 5 && !D.data.get(idx(x, y, z)) && !D.data.get(idx(x, y + 1, z))) add(w, D, 'bang', x + 0.5, y, z + 0.5);
    }
  }
  // 둥지: 가까이 가면 생물이 계속 나와요. 둥지를 부수면 멈춰요
  function nestMobs(w, dim, D, ps) {
    if (w.mode !== 'survival') return;
    for (const i of D.data.nests) {
      const x = i & 4095, y = i >> 24, z = i >> 12 & 4095; if (!ps.some((p) => Math.hypot(p.p[0] - x, p.p[1] - y, p.p[2] - z) < 15)) continue;
      if (D.data.get(i) !== 95) { D.data.nests.delete(i); continue; }
      const site = dim === 1 ? 'fort' : (WILD.sites(w.seed, x, z, x, z).find((o) => ['temple', 'reef', 'city'].includes(o.kind)) || {}).kind, holy = site === 'temple', wet = site === 'reef' ? 4 : 0; if (Math.random() < 0.5 || [...D.mobs.values()].filter((m) => m.nest === i).length >= (site === 'city' ? 1 : holy ? 2 : 4)) continue;
      for (let t = 0; t < 8; t++) { const a = x + Math.floor(Math.random() * 7) - 3, c = z + Math.floor(Math.random() * 7) - 3; if (D.data.at(a, y, c) !== wet || D.data.at(a, y + 1, c) !== wet) continue; add(w, D, site === 'city' ? 'ward' : site === 'fort' ? (Math.random() < 0.6 ? 'ember' : 'bone') : wet ? 'fin' : holy ? 'guard' : ['zomb', 'bone', 'spid', 'gasi'][Math.floor(Math.random() * 4)], a + 0.5, y, c + 0.5); D.mobs.get(w.mid - 1).nest = i; break; }
    }
  }
  function townFolk(w, D, ps) {
    for (const p of ps) for (const o of WILD.sites(w.seed, p.p[0] - 34, p.p[2] - 34, p.p[0] + 34, p.p[2] + 34)) {
      if (o.kind !== 'town') continue; const k = o.x + ',' + o.z, have = new Set([...D.mobs.values()].filter((m) => m.town === k).map((m) => m.job));
      if (!have.has('g')) { add(w, D, 'golem', o.x + 4.5, o.y + 1, o.z + 0.5); Object.assign(D.mobs.get(w.mid - 1), { town: k, job: 'g', home: [o.x, o.z] }); }
      for (let j = 0; j < 4; j++) if (!have.has(j)) { const a = j * 1.57 + 0.8, x = o.x + Math.round(Math.sin(a) * 3), z = o.z + Math.round(Math.cos(a) * 3); add(w, D, 'npc', x + 0.5, o.y + 1, z + 0.5); Object.assign(D.mobs.get(w.mid - 1), { town: k, job: j, home: [o.x, o.z] }); }
    }
  }
  // 날아가는 것들: 뼛조각과 어둠용의 숨결
  function shoot(D, m, q, speed, dmg, k) { const dx = q.p[0] - m.x, dy = q.p[1] + 0.9 - m.y - 1, dz = q.p[2] - m.z, d = Math.hypot(dx, dy, dz) || 1; if (D.shots.length < 40) D.shots.push({ id: D.sid++, x: m.x, y: m.y + 1, z: m.z, vx: dx / d * speed, vy: dy / d * speed + (k === 4 ? d * 0.19 : k ? 0 : d * 0.12), vz: dz / d * speed, g: k === 4 ? 5 : k ? 0 : 3.4, life: 4, dmg, k }); }
  function hop(w, dim, D, m, p, R) { for (let t = 0; t < 12; t++) { const x = Math.floor(p[0] + (Math.random() - 0.5) * 2 * R), z = Math.floor(p[2] + (Math.random() - 0.5) * 2 * R); for (let y = Math.floor(p[1]) + 4; y > p[1] - 6; y--) if (solidAt(D, x, y - 1, z) && !D.data.at(x, y, z) && !D.data.at(x, y + 1, z) && !D.data.at(x, y + 2, z)) { cast(w, dim, { a: 'blink', p: [m.x, m.y, m.z], q: [x + 0.5, y, z + 0.5] }); m.x = x + 0.5; m.y = y; m.z = z + 0.5; return; } } }
  function stepShots(w, dim, D, ps, dt) {
    if (!D.shots.length) return; const hurtBy = (p, n, s) => { if (w.mode === 'survival') S(p.uid, { a: 'hurt', n, from: [s.x, s.z] }); };
    D.shots = D.shots.filter((s) => {
      for (let t = 0; t < 4; t++) {
        s.vy -= s.g * dt / 4; s.x += s.vx * dt / 4; s.y += s.vy * dt / 4; s.z += s.vz * dt / 4; s.life -= dt / 4;
        const p = ps.find((q) => Math.hypot(q.p[0] - s.x, q.p[2] - s.z) < 0.75 && s.y > q.p[1] - 0.2 && s.y < q.p[1] + 1.9), wall = solidAt(D, s.x, s.y, s.z);
        if (!p && !wall && s.life > 0) continue;
        if (s.k === 1) { cast(w, dim, { a: 'boom', p: [s.x, s.y, s.z], r: 2.6, k: 1 }); for (const q of ps) { const d = Math.hypot(q.p[0] - s.x, q.p[1] + 0.8 - s.y, q.p[2] - s.z); if (d < 3) hurtBy(q, Math.round(s.dmg * (1 - d / 5)), s); } } else if (p) { hurtBy(p, s.dmg, s); if (s.k === 5 && w.mode === 'survival') S(p.uid, { a: 'burn' }); }
        return false;
      }
      return true;
    });
  }
  // 히드라: 머리마다 다른 숨결을 쏴요. 체력이 1/3 줄 때마다 머리가 하나 지쳐 숙이고, 마지막 머리는 화가 나서 돌진해요
  function stepHydra(w, dim, D, m, ps, dt) {
    const q = ps.filter((p) => p.d.hp > 0).sort((a, b) => Math.hypot(a.p[0] - m.x, a.p[2] - m.z) - Math.hypot(b.p[0] - m.x, b.p[2] - m.z))[0]; if (!q) return; const heads = Math.ceil(m.hp / m.max * 3), dx = q.p[0] - m.x, dz = q.p[2] - m.z, d = Math.hypot(dx, dz) || 1;
    if (d > 70) { D.mobs.delete(m.id); D.hyd = false; return cast(w, dim, { a: 'say', t: '히드라가 어디론가 날아가 버렸어요' }); }
    m.r = Math.atan2(dx, dz); m.tm = (m.tm ?? 6) - dt; const rush = heads === 1 && m.tm < 1.6, v = (rush ? 13 : d > 13 ? 6 : d < 8 ? -4 : 0) * dt; m.x += dx / d * v; m.z += dz / d * v; if (m.tm < 0) m.tm = 5;
    m.y += Math.max(-4 * dt, Math.min(4 * dt, q.p[1] + (rush ? 0.4 : 3 + Math.sin(w.t) * 0.8) - m.y));
    if (m.cd <= 0) { m.cd = [0, 1.1, 1.5, 1.9][heads]; m.hn = ((m.hn || 0) + 1) % heads; const sx = [-1, 0, 1][m.hn] * 1.5; shoot(D, { x: m.x + Math.cos(m.r) * sx + Math.sin(m.r) * 2.6, y: m.y + 3.2, z: m.z - Math.sin(m.r) * sx + Math.cos(m.r) * 2.6 }, q, 14, m.hn === 1 ? 5 : 4, [5, 1, 4][m.hn]); }
    m.bite = (m.bite || 0) - dt; if (m.bite <= 0) for (const p of ps) if (Math.hypot(p.p[0] - m.x, (p.p[1] - m.y) * 0.8, p.p[2] - m.z) < 2.8) { m.bite = 1.2; if (w.mode === 'survival') S(p.uid, { a: 'hurt', n: 5, from: [m.x, m.z] }); }
  }
  // 어둠용: 빙빙 돌며 숨결을 쏘고 → 내리꽂고 → 가운데에 앉아 쉬어요. 앉았을 때가 기회예요
  function stepDragon(w, D, m, ps, dt) {
    const alive = ps.filter((p) => p.d.hp > 0), q = alive[Math.floor(w.t / 7) % (alive.length || 1)], cry = [...D.mobs.values()].filter((o) => o.k === 'crys').length;
    m.max = m.max || m.hp; if (cry && m.hp < m.max) m.hp = Math.min(m.max, m.hp + cry * 0.9 * dt); m.ang = (m.ang || 0) + dt * 0.42; m.tm -= dt;
    let to, v = 13; const rage = m.hp < m.max * 0.4;
    if (m.st === 'dive') {
      to = m.to; v = rage ? 25 : 21; if (Math.hypot(to[0] - m.x, to[1] - m.y, to[2] - m.z) < 2.5 || m.tm < 0) { if (m.leg === 0) { m.leg = 1; m.to = [m.x + m.dir[0] * 26, 50, m.z + m.dir[1] * 26]; m.tm = 3; } else { m.st = 'orbit'; m.tm = 5; m.n = (m.n || 0) + 1; } }
      if (m.cd <= 0) for (const p of ps) if (Math.hypot(p.p[0] - m.x, (p.p[1] + 0.8 - m.y - 0.8) * 1.2, p.p[2] - m.z) < 3.2) { m.cd = 1.2; if (w.mode === 'survival') S(p.uid, { a: 'hurt', n: 6, from: [m.x, m.z] }); }
    } else if (m.st === 'perch') {
      to = [80, 32.2, 80]; if (m.tm < 0) { cast(w, 2, { a: 'boom', p: [80, 32, 80], r: 9, k: 2 }); for (const p of ps) if (Math.hypot(p.p[0] - 80, p.p[2] - 80) < 9 && w.mode === 'survival') S(p.uid, { a: 'hurt', n: 3, from: [80, 80] }); m.st = 'orbit'; m.tm = 5; m.n = 0; }
    } else {
      to = [80 + Math.sin(m.ang) * 31, 49 + Math.sin(m.ang * 2.3) * 4, 80 + Math.cos(m.ang) * 31];
      if (q && m.cd <= 0) { m.cd = rage ? 1.5 : 2.4; shoot(D, m, q, 15, 6, 1); }
      if (m.tm < 0 && q) { if ((m.n || 0) >= 2) { m.st = 'perch'; m.tm = rage ? 9 : 11; cast(w, 2, { a: 'say', t: '🐉 용이 가운데로 내려와 쉬어요. 지금 공격해요!' }); } else { const dx = q.p[0] - m.x, dz = q.p[2] - m.z, d = Math.hypot(dx, dz) || 1; m.st = 'dive'; m.leg = 0; m.tm = 5; m.dir = [dx / d, dz / d]; m.to = [q.p[0], q.p[1] + 0.6, q.p[2]]; cast(w, 2, { a: 'roar' }); } }
    }
    const dx = to[0] - m.x, dy = to[1] - m.y, dz = to[2] - m.z, d = Math.hypot(dx, dy, dz) || 1, s = Math.min(d, v * dt); m.x += dx / d * s; m.y += dy / d * s; m.z += dz / d * s;
    if (Math.hypot(dx, dz) > 1) m.r = Math.atan2(dx, dz); else if (m.st === 'perch' && q) m.r = Math.atan2(q.p[0] - m.x, q.p[2] - m.z);
  }
  function stepMobs(w, dim, D, ps, dt) {
    const night = isNight(w);
    for (const m of D.mobs.values()) {
      const T = MOBS[m.k]; let q = null, qd = 1e9;
      for (const p of ps) { const d = Math.hypot(p.p[0] - m.x, p.p[1] - m.y, p.p[2] - m.z); if (d < qd) { qd = d; q = p; } }
      m.cd -= dt;
      if (m.k === 'whale') { stepWhale(w, D, m, ps, dt); continue; }
      if (m.k === 'hydra') { stepHydra(w, dim, D, m, ps, dt); continue; } if (m.k === 'dragon') { stepDragon(w, D, m, ps, dt); continue; } if (m.k === 'crys') continue;
      const own = m.pet && w.players.get(m.pet), mine = own && own.dim === dim ? own : null;
      if (m.pet) {
        if (mine && mine.ride === m.id) { m.x = mine.p[0]; m.y = mine.p[1]; m.z = mine.p[2]; m.r = mine.r[0] + Math.PI; continue; }
        if (mine && !m.sit && (m.y < -8 || Math.hypot(mine.p[0] - m.x, mine.p[1] - m.y, mine.p[2] - m.z) > 22)) { [m.x, m.y, m.z] = mine.p; m.vy = 0; }
        if (m.y < -8 || m.sit || !mine) { if (m.y < -8) m.y = 40; if (solidAt(D, m.x, m.y - 0.1, m.z) || m.y < 0) continue; }
      }
      if (m.bred && !m.pet && qd > 50) continue; // 키우는 동물은 멀리 가도 그 자리에 있어요
      if (!m.pet && (qd > (m.home || m.k === 'hydra' ? 90 : 60) || m.y < -8)) { D.mobs.delete(m.id); continue; }
      if (m.home && Math.hypot(m.x - m.home[0], m.z - m.home[1]) > 11) { m.r = Math.atan2(m.home[0] - m.x, m.home[1] - m.z); m.turn = 2; m.still = false; }
      if ((m.k === 'geu' || (T.burn && (w.kind !== 'wild' || m.y > WILD.heightAt(w.seed, Math.floor(m.x), Math.floor(m.z)) - 2))) && !night) { m.hp -= 2 * dt; if (m.hp <= 0) { D.mobs.delete(m.id); continue; } }
      if (T.deaf) { m.hear = (m.hear || 0) - dt; const s = ps.filter((p) => (p.sp || 0) > 2.4 && Math.hypot(p.p[0] - m.x, p.p[1] - m.y, p.p[2] - m.z) < 14)[0]; if (s) { if (m.hear < 0) cast(w, dim, { a: 'roar' }); m.hear = 5; m.who = s.uid; } const t = m.hear > 0 && ps.find((p) => p.uid === m.who); if (t) { q = t; qd = Math.hypot(t.p[0] - m.x, t.p[1] - m.y, t.p[2] - m.z); } }
      const guard = T.dmg && [...D.mobs.values()].find((s) => s.pet && s.k === 'sol' && Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z) < 9);
      const chase = T.dmg && !guard && (!T.calm || m.angry > 0) && (!T.deaf || m.hear > 0) && w.mode === 'survival' && qd < 15 && q.d.hp > 0;
      let go = 0;
      if (m.love > 0) { m.love -= dt; const o = [...D.mobs.values()].find((e) => e !== m && e.k === m.k && e.love > 0 && Math.hypot(e.x - m.x, e.z - m.z) < 5); if (o) { m.love = o.love = 0; m.bred = o.bred = w.t + 120; add(w, D, m.k, (m.x + o.x) / 2, m.y + 0.2, (m.z + o.z) / 2); const b = D.mobs.get(w.mid - 1); b.small = 1; b.bred = b.grow = w.t + 180; w.dirty = true; cast(w, dim, { a: 'baby', p: [b.x, b.y, b.z] }); } }
      if (m.grow && w.t > m.grow) m.small = m.grow = 0; if (m.angry > 0) m.angry -= dt;
      if (m.k === 'golem') { const foe = [...D.mobs.values()].find((e) => MOBS[e.k].dmg && !MOBS[e.k].calm && Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z) < 12); if (foe) { m.r = Math.atan2(foe.x - m.x, foe.z - m.z); m.turn = 1; m.still = Math.hypot(foe.x - m.x, foe.z - m.z) < 1.4; if (Math.hypot(foe.x - m.x, foe.z - m.z) < 2.4 && m.cd <= 0) { m.cd = 1.4; foe.hp -= 9; foe.kb = 0.4; cast(w, dim, { a: 'mhit', id: foe.id }); if (foe.hp <= 0) D.mobs.delete(foe.id); } } }
      if (T.calm && !T.stay && m.angry > 0 && qd > 6 && Math.random() < dt * 0.35) hop(w, dim, D, m, q.p, 5);
      if (T.pop) { // 펑펑이: 가까이 오면 부풀다가 터져요. 블록은 안 부서져요
        m.fuse = chase && qd < 2.8 ? (m.fuse || 0) + dt : Math.max(0, (m.fuse || 0) - dt * 2);
        if (m.fuse > 1.3) { cast(w, dim, { a: 'boom', p: [m.x, m.y + 0.5, m.z], r: 3.6, k: 0 }); for (const p of ps) { const d = Math.hypot(p.p[0] - m.x, p.p[1] - m.y, p.p[2] - m.z); if (d < 4) S(p.uid, { a: 'hurt', n: Math.ceil(T.dmg * (1 - d / 6)), from: [m.x, m.z] }); } D.mobs.delete(m.id); continue; }
      }
      if (T.shoot && chase && qd > 3 && qd < 15 && m.cd <= 0) { m.cd = T.big ? 3.4 : T.shoot === 4 ? 2.8 : 2.2; if (T.shoot === 5) for (const e of [-0.25, 0, 0.25]) shoot(D, m, { p: [q.p[0] + e * (q.p[2] - m.z), q.p[1], q.p[2] - e * (q.p[0] - m.x)] }, 12, T.dmg, 5); else shoot(D, T.big ? { x: m.x, y: m.y + 1.2, z: m.z } : m, q, T.big ? 11 : 13, T.dmg, T.big ? 1 : T.shoot === 4 ? 4 : 0); }
      if (mine && !m.sit) { // 주인을 따라가고, 여우는 가까운 적에게 달려들어요
        const foe = m.k === 'fox' || m.k === 'wolf' ? [...D.mobs.values()].find((e) => MOBS[e.k].dmg && !['whale', 'dragon', 'hydra'].includes(e.k) && !MOBS[e.k].calm && Math.hypot(e.x - mine.p[0], e.y - mine.p[1], e.z - mine.p[2]) < 10) : null;
        const to = foe ? [foe.x, foe.y, foe.z] : mine.p, d = Math.hypot(to[0] - m.x, to[2] - m.z);
        if (d > (foe ? 0.8 : 2.6)) { m.r = Math.atan2(to[0] - m.x, to[2] - m.z); go = foe ? 5.5 : Math.min(6.5, 2.4 + d * 0.5); }
        if (foe && d < 1.8 && Math.abs(foe.y - m.y) < 2.5 && m.cd <= 0) { m.cd = 0.8; foe.hp -= 4; foe.kb = 0.2; cast(w, dim, { a: 'mhit', id: foe.id }); if (foe.hp <= 0) { D.mobs.delete(foe.id); give(mine.uid, MOBS[foe.k].drop); } }
      }
      if (guard) m.r = Math.atan2(m.x - guard.x, m.z - guard.z);
      else if (m.pet) { /* 위에서 정했어요 */ } else if (chase) m.r = Math.atan2(q.p[0] - m.x, q.p[2] - m.z);
      else if ((m.turn -= dt) < 0) { m.turn = 1 + Math.random() * 4; m.r += (Math.random() - 0.5) * 3; m.still = !m.scare && Math.random() < 0.45; m.scare = 0; }
      const v = m.kb > 0 ? -5 : m.fuse > 0 ? 0 : T.shoot && chase ? (qd < 5 ? -2 : qd < 10 ? 0 : T.v) : m.pet ? go : guard ? T.v : m.still && !chase ? 0 : T.v * (m.scare ? 2.6 : 1) * (chase || !T.dmg ? 1 : 0.4); m.kb = Math.max(0, (m.kb || 0) - dt);
      const nx = m.x + Math.sin(m.r) * v * dt, nz = m.z + Math.cos(m.r) * v * dt;
      if (T.swim) { const wet = (a, b, c) => D.data.at(Math.floor(a), Math.floor(b), Math.floor(c)) === 4; if (wet(nx, m.y + 0.3, nz)) { m.x = nx; m.z = nz; } else m.r += 1.7; const ty = chase ? q.p[1] + 0.5 : m.y + Math.sin(w.t * 0.7 + m.id) * 0.8, dy = Math.max(-2, Math.min(2, ty - m.y)) * dt; if (wet(m.x, m.y + dy + (dy > 0 ? 0.8 : 0), m.z)) m.y += dy; if (!wet(m.x, m.y + 0.2, m.z)) m.y -= 3 * dt; } else if (T.fly) {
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
      if (chase && !T.pop && !T.shoot && qd < 1.5 && m.cd <= 0) { m.cd = 1.1; S(q.uid, { a: 'hurt', n: T.dmg, from: [m.x, m.z] }); }
    }
  }
  // 밤고래: 높이 떠다니다가 별등 3개가 모두 켜지면 내려와요. 25초 뒤 별등이 꺼지고 다시 올라가요
  function stepWhale(w, D, m, ps, dt) {
    const lit = M.LAMPS.every((i) => D.data.get(i) === 45);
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
    if (o.k === 'golem') return S(p.uid, { a: 'say', t: '돌쇠는 마을을 지켜 주는 친구예요!' }); if (o.k === 'npc') return S(p.uid, { a: 'say', t: '마을 사람이에요! 오른쪽 클릭(놓기)으로 이야기해요' });
    const bow = (m.h | 0) === 145, shot = m.far && ((m.h | 0) === 143 || bow), reach = Math.hypot(o.x - p.p[0], o.y - p.p[1], o.z - p.p[2]);
    if (shot ? now - p.hitT < 550 || reach > (bow ? 62 : 27) : reach > (['whale', 'dragon', 'hydra'].includes(o.k) ? 9 : 6)) return;
    p.hitT = now; const T0 = MOBS[o.k];
    const t = I[m.h | 0]; // 검이 제일 세요
    o.hp -= shot ? (bow ? 9 : 5) : M.runeLv(m.u | 0, 4) * 2 + (t && t.kind != null ? (t.kind === 3 ? 4 + t.tier * 2 : 2 + t.tier) : 1.5);
    if (T0.calm) { o.angry = 20; if (!T0.stay && (shot || Math.random() < 0.4)) hop(w, p.dim, D, o, [o.x, o.y, o.z], 7); }
    if (!['whale', 'dragon', 'crys', 'hydra'].includes(o.k)) { o.r = Math.atan2(p.p[0] - o.x, p.p[2] - o.z); o.kb = 0.25; if (!MOBS[o.k].dmg) { o.scare = 1; o.turn = 3; o.still = false; } }
    cast(w, p.dim, { a: 'mhit', id: o.id });
    if (o.hp > 0) return;
    D.mobs.delete(o.id);
    S(p.uid, { a: 'xp', n: { dragon: 400, hydra: 160, whale: 100 }[o.k] || (T0.dmg ? 5 + Math.round(T0.hp / 10) : 2) });
    if (o.k === 'slime' && !o.small) for (const q of [-0.6, 0.6]) { add(w, D, 'slime', o.x + q, o.y + 0.2, o.z); Object.assign(D.mobs.get(w.mid - 1), { small: 1, hp: 5 }); }
    if (o.k === 'hydra') { D.hyd = false; for (const q of w.players.values()) if (q.dim === p.dim && Math.hypot(q.p[0] - o.x, q.p[2] - o.z) < 60) give(q.uid, [[175, 1], [104, 8], [112, 4]]); cast(w, p.dim, { a: 'boom', p: [o.x, o.y + 2, o.z], r: 9, k: 4 }); w.flags.hydra = (w.flags.hydra || 0) + 1; w.dirty = true; return cast(w, null, { a: 'flags', f: w.flags, hydra: 1 }); }
    if (o.k === 'crys') { cast(w, p.dim, { a: 'boom', p: [o.x, o.y, o.z], r: 3, k: 3 }); const n = [...D.mobs.values()].filter((q) => q.k === 'crys').length; return cast(w, p.dim, { a: 'say', t: n ? `💎 수정이 깨졌어요! ${n}개 남았어요` : '💎 수정이 모두 깨졌어요. 이제 용이 회복하지 못해요!' }); }
    if (o.k === 'dragon') {
      const firstWin = !w.flags.dragon; w.flags.dragon = (w.flags.dragon || 0) + 1; D.boss = false; w.dirty = true; D.shots = [];
      for (const [id, q] of D.mobs) if (q.k === 'crys') D.mobs.delete(id);
      for (const q of w.players.values()) if (q.dim === 2) give(q.uid, firstWin ? [[147, 1], [156, 8], [98, 1], [104, 16]] : [[156, 6], [104, 8]]);
      for (const i of WILD.EXIT) put(w, 2, i, 93); cast(w, 2, { a: 'boom', p: [o.x, o.y, o.z], r: 12, k: 4 }); return cast(w, null, { a: 'flags', f: w.flags, slain: 1 });
    }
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
        stepMobs(w, dim, D, ps, dt); stepShots(w, dim, D, ps, dt); C.step(w, dim, D, ps);
        if (D.bombs && D.bombs.length) { const go = D.bombs.filter((q) => w.t >= q[1]); D.bombs = D.bombs.filter((q) => w.t < q[1]); for (const [i] of go) { put(w, dim, i, 0); blast(w, dim, i & 4095, i >> 24, i >> 12 & 4095, 3); } }
        const pl = ps.map((p) => [p.uid, ...p.p, p.r[0], p.r[1], p.held]);
        const ms = mobList(D), boss = (D.boss || D.hyd) && [...D.mobs.values()].find((m) => m.k === 'dragon' || m.k === 'hydra'), more = {}; if (D.shots.length || D.shotN) more.sh = D.shots.map((q) => [q.id, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), q.k]); D.shotN = D.shots.length; if (boss) more.bs = [Math.ceil(boss.hp), boss.max, boss.k];
        for (const p of ps) S(p.uid, { a: 'tick', t: w.t, ps: pl, ms, ...more });
        if (w.n % 10 === 0) for (const [i, at] of D.crops) if (w.t >= at) grow(w, dim, D, i);
      });
      // 모두 이불에 누우면 아침이 와요
      const up = [...w.players.values()].filter((p) => p.dim === 0);
      if (up.length && isNight(w) && up.every((p) => p.sleep)) { w.t = (Math.floor(w.t / DAY) + 1) * DAY + DAY * 0.04; w.dirty = true; for (const p of up) p.sleep = false; cast(w, 0, { a: 'wake', t: w.t }); }
      if (w.n % 100 === 0) for (const d in w.dims) { const ps = by[d], near2 = (cx, cz) => ps.some((p) => Math.abs((p.p[0] >> 4) - cx) < 7 && Math.abs((p.p[2] >> 4) - cz) < 7); w.dims[d].data.trim(near2); }
      if (w.n % 150 === 0) { w.dirty = true; save(w); for (const p of w.players.values()) saveP(w, p); }
    }
  }
  function grow(w, dim, D, i) {
    const b = D.data.get(i); D.crops.delete(i);
    if (b === 38 || b === 99) { const x = i % W, y = Math.floor(i / W / W), z = Math.floor(i / W) % W; for (const [k, v] of WILD.growTree(D.data, x, y, z, w.seed)) put(w, dim, k, v); } else if (B[b] && B[b].crop) put(w, dim, i, B[b].crop);
  }
  const C = createCircuit({ go: (w, p, to, at) => goDim(w, p, to, at), put, dimOf, cast, S, give, add, DAY, MAX_EDITS });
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
    if (o && o.k === 'dokk' && (m.item | 0) === 103 && !(o.angry > 0)) { const L = [[101, 6], [110, 3], [119, 8], [174, 1], [174, 1], [112, 1], [118, 1], [40, 4], [154, 1], [9, 8], [104, 1]], [i, n] = L[Math.floor(Math.random() * L.length)]; give(p.uid, [[i, n]]); return S(p.uid, { a: 'say', t: `👺 도깨비: 좋은 쇠로다! ${I[i].name}을(를) 주마` }); }
    if (T && BREED[o.k] && (m.item | 0) === BREED[o.k] && !o.small) { if (o.love > 0 || (o.bred || 0) > w.t || D.mobs.size > 70) { back(); return S(p.uid, { a: 'say', t: '지금은 배가 불러요. 조금 있다가 줘요' }); } o.love = 25; return cast(w, p.dim, { a: 'baby', p: [o.x, o.y + 0.6, o.z] }); }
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
  const BREED = { cow: 106, pig: 106, mong: 106, hen: 105, rabb: 31, tong: 108 };
  // 특별한 물건 쓰기: 양동이, 뼛조각(뼛가루). 실패하면 그대로 돌려줘요
  function toolUse(w, p, m) {
    const id = m.id | 0, x = m.x | 0, y = m.y | 0, z = m.z | 0, i = idx(x, y, z), D = dimOf(w, p.dim), cr = w.mode === 'creative', back = () => { if (!cr) give(p.uid, [[id, 1]]); }; if (!inside(x, y, z) || !near(p, x, y, z, 8)) return back();
    const b = D.data.get(i), now = Date.now(); if (now - (p.toolT || 0) < 150) return back(); p.toolT = now;
    if (id === 170) { if (b !== 4 && b !== 81) return back(); put(w, p.dim, i, 0); if (!cr) give(p.uid, [[b === 4 ? 171 : 172, 1]]); return; }
    if (id === 171 || id === 172) {
      if ((b && B[b].shape !== 'cross') || D.edits.size >= MAX_EDITS) return back(); const v = id === 171 ? 4 : 81; put(w, p.dim, i, v); if (!cr) give(p.uid, [[170, 1]]);
      for (const j of [i - W * W, i + 1, i - 1, i + W, i - W]) { const q = D.data.get(j); if (q === (v === 4 ? 81 : 4)) { put(w, p.dim, v === 4 ? j : i, 94); cast(w, p.dim, { a: 'hiss', p: [x, y, z] }); } } // 물과 녹은빛이 만나면 밤유리
      if (v === 4) for (let k = i - W * W, n = 0; k > 0 && n < 40 && !D.data.get(k); k -= W * W, n++) put(w, p.dim, k, 4); return;
    }
    if (id === 149) { if (B[b] && B[b].crop) { cast(w, p.dim, { a: 'baby', p: [x + 0.5, y, z + 0.5] }); if (Math.random() < 0.7) grow(w, p.dim, D, i); return; } if (b === 1 || b === 33) { cast(w, p.dim, { a: 'baby', p: [x + 0.5, y + 1, z + 0.5] }); for (let t = 0; t < 10; t++) { const a = x + Math.floor(Math.random() * 7) - 3, c = z + Math.floor(Math.random() * 7) - 3; if (inside(a, y + 1, c) && [1, 33].includes(D.data.at(a, y, c)) && !D.data.at(a, y + 1, c)) put(w, p.dim, idx(a, y + 1, c), Math.random() < 0.7 ? 87 : Math.random() < 0.5 ? 89 : 31); } return; } }
    back();
  }
  function blast(w, dim, x, y, z, R) { // 펑펑 상자: 둘레 블록을 날려요. 보관함과 특별한 블록은 안 부서져요
    const D = dimOf(w, dim), l = []; cast(w, dim, { a: 'boom', p: [x + 0.5, y + 0.5, z + 0.5], r: R + 1.5, k: 0 });
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) { if (Math.hypot(a, b, c) > R + 0.2 || !inside(x + a, y + b, z + c)) continue; const i = idx(x + a, y + b, z + c), v = D.data.get(i); if (!v || v === 4 || v === 81 || B[v].hard >= 4 || (B[v].use && v !== 161) || D.edits.size >= MAX_EDITS) continue; put(w, dim, i, 0, true); l.push(i, 0); if (v === 161) (D.bombs ||= []).push([i, w.t + 0.3]); }
    for (let q = 0; q < l.length; q += 1000) cast(w, dim, { a: 'sets', l: l.slice(q, q + 1000) });
    for (const p of w.players.values()) if (p.dim === dim) { const d = Math.hypot(p.p[0] - x, p.p[1] - y, p.p[2] - z); if (d < R + 3 && w.mode === 'survival') S(p.uid, { a: 'hurt', n: Math.ceil(12 * (1 - d / (R + 4))), from: [x, z] }); }
    for (const m of D.mobs.values()) if (!m.pet && !m.home && !['dragon', 'hydra', 'whale', 'crys'].includes(m.k) && Math.hypot(m.x - x, m.y - y, m.z - z) < R + 2) D.mobs.delete(m.id);
  }
  function fish(w, p) {
    const now = Date.now(), D = dimOf(w, p.dim); if (now - (p.fishT || 0) < 2500) return; p.fishT = now;
    const [x, y, z] = p.p.map(Math.floor); let ok = false;
    for (let a = -7; a <= 7 && !ok; a++) for (let b = -6; b <= 2 && !ok; b++) for (let c = -7; c <= 7; c++) if (inside(x + a, y + b, z + c) && D.data.get(idx(x + a, y + b, z + c)) === 4) { ok = true; break; }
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
      if (Array.isArray(m.p)) { const now = Date.now(), e = Math.max(0.08, (now - (p.mvT || 0)) / 1000); p.sp = e < 1 ? Math.hypot(num(m.p[0], 0, W) - p.p[0], num(m.p[2], 0, W) - p.p[2]) / e : 0; p.mvT = now; } if (Array.isArray(m.p)) p.p = [num(m.p[0], 0, W, 80), num(m.p[1], -80, 200, 32), num(m.p[2], 0, W, 80)];
      if (Array.isArray(m.r)) p.r = [num(m.r[0], -1e4, 1e4), num(m.r[1], -2, 2)];
      p.held = I[m.h | 0] ? m.h | 0 : 0;
    } else if (m.a === 'set') setBlock(w, p, m);
    else if (m.a === 'hit') hit(w, p, m);
    else if (m.a === 'mob') mobUse(w, p, m);
    else if (m.a === 'off') p.ride = 0;
    else if (m.a === 'fish') fish(w, p);
    else if (m.a === 'tool') toolUse(w, p, m);
    else if (m.a === 'say!') { // 주인이 메뉴에서 바로 쓰는 명령
      if (uid !== w.owner) return S(uid, { a: 'say', t: '명령은 세계 주인만 쓸 수 있어요' });
      S(uid, { a: 'cmdr', t: C.command(w, { dim: p.dim, at: p.p.map(Math.floor), self: p }, String(m.t || '').slice(0, 200)) });
    } else if (m.a === 'cmd') {
      const i = m.i | 0, D = dimOf(w, p.dim); if (uid !== w.owner || D.data.get(i) !== 67) return;
      w.cmds[p.dim + ':' + i] = String(m.t || '').replace(/[\r\n]+/g, ' ').slice(0, 200); w.dirty = true; S(uid, { a: 'say', t: '⌨️ 명령을 저장했어요. 신호가 오면 실행돼요' });
    }
    else if (m.a === 'save') { if (m.dim === p.dim) p.d = cleanData(m.d); }
    else if (m.a === 'leave') await leave(uid);
    else if (m.a === 'sleep') { p.sleep = !!m.on && isNight(w) && p.dim === 0; if (p.sleep) { const all = [...w.players.values()].filter((q) => q.dim === 0); cast(w, 0, { a: 'say', t: `🛏️ ${p.nick} 자는 중 (${all.filter((q) => q.sleep).length}/${all.length})` }); } }
    else if (m.a === 'gate') { const D = dimOf(w, p.dim), [x, y, z] = p.p.map(Math.floor); let ok = false; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (D.data.at(x + a, y + b, z + c) === 93) ok = true; if (ok && w.kind === 'wild') { if (p.dim === 0) goDim(w, p, 2, null); else goDim(w, p, 0, p.d.spawn || dimOf(w, 0).spawn); } }
    else if (m.a === 'void') { const D = dimOf(w, 0); if (p.dim) goDim(w, p, 0, p.d.spawn || D.spawn); }
    else if (['use', 'cput', 'ctake'].includes(m.a)) {
      const x = m.x | 0, y = m.y | 0, z = m.z | 0, D = dimOf(w, p.dim), i = idx(x, y, z);
      if (!inside(x, y, z) || !near(p, x, y, z, 8)) return;
      const b = D.data.get(i);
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
      } else if (b === 161) { if (!(D.bombs || []).some((q) => q[0] === i)) { (D.bombs ||= []).push([i, w.t + 2.6]); cast(w, p.dim, { a: 'fuse', p: [x, y, z] }); }
      } else if (b === 165) {
        if (w.kind !== 'wild' || p.dim === 2) return S(uid, { a: 'say', t: '여기서는 히드라가 대답하지 않아요' }); if (D.hyd) return S(uid, { a: 'say', t: '히드라가 이미 와 있어요!' });
        put(w, p.dim, i, 0); D.hyd = true; add(w, D, 'hydra', x + 0.5, y + 9, z + 0.5); const h = D.mobs.get(w.mid - 1); h.max = h.hp = MOBS.hydra.hp + 120 * (w.players.size - 1); h.cd = 3; cast(w, p.dim, { a: 'say', t: '🐍 머리 셋 달린 히드라가 깨어났어요!' }); cast(w, p.dim, { a: 'roar' });
      } else if (b === 91) { // 별문 틀에 별눈 박기
        const has = (m.item | 0) === 118; if (!has) return S(uid, { a: 'say', t: p.dim === 2 ? '별눈을 올리면 어둠용을 다시 부를 수 있어요' : '별눈을 들고 눌러서 박아요' });
        const back = () => { if (w.mode !== 'creative') give(uid, [[118, 1]]); };
        if (p.dim === 2) { if (D.boss) return back(); D.again = true; w.dirty = true; for (const q of WILD.EXIT) put(w, 2, q, 0); return; }
        put(w, p.dim, i, 92); const t = WILD.plan(w.seed).temples.find((q) => Math.hypot(q.x - x, q.z - z) < 30); if (!t) return;
        const L = WILD.frames(t).map((q) => D.data.at(...q)), n = L.filter((q) => q === 92).length; if (n < 8) return cast(w, 0, { a: 'say', t: `🧿 별눈 ${n}/8` });
        for (const q of WILD.door(t)) put(w, 0, idx(...q), 93); cast(w, 0, { a: 'say', t: '🌀 별문이 열렸어요! 뛰어들면 별끝으로 가요' }); cast(w, 0, { a: 'roar' });
      } else if (b === 44) {
        if (w.flags.whale) return S(uid, { a: 'say', t: '밤고래는 이미 별이 되었어요 ✨' });
        put(w, p.dim, i, 45);
      } else if (b === 46 || b === 47) {
        const to = b === 46 ? (p.dim === 1 ? 0 : 1) : p.dim === 2 ? 0 : 2;
        if (w.kind === 'wild' && to === 2) return S(uid, { a: 'say', t: '✨ 야생에서는 별문 신전을 찾아야 별끝에 갈 수 있어요' });
        goDim(w, p, to, to === 0 ? p.ret : null);
      }
    }
  }

  // ---------- 주소 ----------
  function routes(app, auth, wrap, bad) {
    app.get('/api/sky/worlds', auth, wrap(async (req, res) => {
      const rows = await all(`SELECT w.id, w.owner_id, w.name, w.mode, w.kind, w.code, u.nickname, p.seen_at,
        (SELECT COUNT(*) FROM sky_players q WHERE q.world_id = w.id) AS members
        FROM sky_players p JOIN sky_worlds w ON w.id = p.world_id JOIN users u ON u.id = w.owner_id WHERE p.user_id = ? ORDER BY p.seen_at DESC`, [req.user.id]);
      res.json({ list: rows.map((r) => ({ id: r.id, name: r.name, mode: r.mode, kind: r.kind, code: r.code, mine: r.owner_id === req.user.id, owner: r.nickname, members: r.members, on: live.has(r.id) ? live.get(r.id).players.size : 0 })) });
    }));
    app.post('/api/sky/worlds', auth, wrap(async (req, res) => {
      const name = String(req.body.name || '').trim(), mode = String(req.body.mode || ''), kind = req.body.kind === 'sky' ? 'sky' : 'wild';
      if (!name || [...name].length > 16) return bad(res, '세계 이름은 1~16자로 써 주세요.');
      if (!MODES.includes(mode)) return bad(res, '없는 방식이에요.');
      if ((await get('SELECT COUNT(*) AS n FROM sky_worlds WHERE owner_id = ?', [req.user.id])).n >= MAX_WORLDS) return bad(res, `세계는 한 사람이 ${MAX_WORLDS}개까지 만들 수 있어요.`);
      const seed = crypto.randomInt(1, 2 ** 31 - 1);
      const id = (await run('INSERT INTO sky_worlds (owner_id, name, seed, mode, kind, code, state, created_at) VALUES (?,?,?,?,?,?,?,?)', [req.user.id, name, seed, mode, kind, mkCode(), '{"v":2}', Date.now()])).id;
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
