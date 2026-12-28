'use strict';
/* 🌍 디톡 하늘섬 야생 — 끝없이 걸을 수 있는 땅을 덩어리(16×16)로 그때그때 만들어요. 서버와 화면이 같이 써요.
   같은 seed면 어디서 만들어도 똑같아요. 그래서 바뀐 블록만 저장하고, 멀어진 덩어리는 버려도 돼요. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./skymap.js')); else make(root.SkyMap); })(this, (M) => {
  const { W, HT, W0, H0, idx, up, hash, noise, tree } = M, CS = 16, MID = 2048, SEA = 30, AREA = CS * CS;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const sm = (t) => t * t * (3 - 2 * t);
  const n2 = (s, x, z) => { const X = Math.floor(x), Z = Math.floor(z), u = sm(x - X), w = sm(z - Z); return mix(mix(hash(s, X, 7, Z), hash(s, X + 1, 7, Z), u), mix(hash(s, X, 7, Z + 1), hash(s, X + 1, 7, Z + 1), u), w); };

  // ===== 덩어리 창고: 읽으면 만들고, 바꾸면 기억해요 =====
  class Space {
    constructor(gen) { this.gen = gen; this.ch = new Map(); this.by = new Map(); this.edits = new Map(); this.loot = new Map(); this.nests = new Set(); this.lk = -1; this.lc = null; }
    chunk(cx, cz) {
      const k = cx + cz * 256; if (k === this.lk) return this.lc;
      let c = this.ch.get(k);
      if (!c) { c = new Uint8Array(AREA * HT); if (cx >= 0 && cz >= 0 && cx < 256 && cz < 256) { this.gen(c, cx, cz, this); const l = this.by.get(k); if (l) for (const i of l) c[(i & 15) | ((i >> 12) & 15) << 4 | (i >> 24) << 8] = this.edits.get(i); } this.ch.set(k, c); }
      this.lk = k; this.lc = c; return c;
    }
    has(cx, cz) { return this.ch.has(cx + cz * 256); }
    at(x, y, z) { return y < 0 || y >= HT ? 0 : this.chunk(x >> 4, z >> 4)[(x & 15) | (z & 15) << 4 | y << 8]; }
    get(i) { return this.chunk((i & 4095) >> 4, (i >> 12 & 4095) >> 4)[(i & 15) | (i >> 12 & 15) << 4 | (i >> 24) << 8]; }
    remember(i, b) { if (!this.edits.has(i)) { const k = ((i & 4095) >> 4) + ((i >> 12 & 4095) >> 4) * 256, l = this.by.get(k); if (l) l.push(i); else this.by.set(k, [i]); } this.edits.set(i, b); }
    set(i, b) { this.chunk((i & 4095) >> 4, (i >> 12 & 4095) >> 4)[(i & 15) | (i >> 12 & 15) << 4 | (i >> 24) << 8] = b; this.remember(i, b); }
    // 아무도 없는 곳의 덩어리는 버려요 (다시 가면 똑같이 만들어져요)
    trim(keep) { for (const k of this.ch.keys()) if (!keep(k % 256, Math.floor(k / 256))) this.ch.delete(k); this.lk = -1; this.lc = null; }
  }

  // ===== 땅의 높이와 지역 =====
  // 0 초원 1 참나무숲 2 벚꽃숲 3 사막 4 눈밭 5 산 6 바다 7 바닷가
  const BIOME = ['초원', '참나무숲', '벚꽃숲', '노을사막', '눈밭', '산', '바다', '바닷가'];
  const MAPC = [[126, 214, 178], [84, 170, 104], [247, 164, 176], [250, 222, 150], [232, 240, 252], [160, 154, 200], [84, 170, 222], [246, 226, 172]];
  const c2 = [0, 0]; // [높이, 지역] — 새 배열을 만들지 않으려고 돌려써요
  function col(s, x, z) {
    const cont = n2(s + 101, x / 460, z / 460) * 0.62 + n2(s + 102, x / 170, z / 170) * 0.38 + 0.14 * Math.max(0, 1 - Math.hypot(x - MID, z - MID) / 420);
    const land = step(0.4, 0.47, cont), m = step(0.56, 0.74, n2(s + 105, x / 330, z / 330)) * land;
    let y = mix(27 - clamp((0.44 - cont) * 70, 0, 15), 33 + (cont - 0.45) * 16, land);
    y += ((n2(s + 103, x / 62, z / 62) - 0.5) * 11 + (n2(s + 104, x / 21, z / 21) - 0.5) * 4) * land;
    if (m > 0) { const r = 1 - Math.abs(2 * n2(s + 106, x / 92, z / 92) - 1); y += m * (6 + r * r * 34 + (n2(s + 110, x / 26, z / 26) - 0.5) * 12); }
    if (land > 0.5 && m < 0.4) { const rv = Math.abs(n2(s + 107, x / 230, z / 230) - 0.5), k = step(0.05, 0.014, rv) * (1 - m / 0.4); y = mix(y, Math.min(y, 26.5), k); }
    y = Math.round(clamp(y, 8, 80));
    const t = n2(s + 108, x / 400, z / 400) + (n2(s + 111, x / 40, z / 40) - 0.5) * 0.06, w = n2(s + 109, x / 270, z / 270) + (n2(s + 112, x / 36, z / 36) - 0.5) * 0.08;
    c2[0] = y; c2[1] = y < SEA ? 6 : y <= SEA + 1 ? 7 : y > 52 ? 5 : t > 0.64 ? 3 : t < 0.34 ? 4 : w > 0.62 ? 2 : w > 0.44 ? 1 : 0;
    return c2;
  }
  const heightAt = (s, x, z) => col(s, x, z)[0], biomeAt = (s, x, z) => col(s, x, z)[1];

  // ===== 찾아갈 곳들. 칸을 크게 나눠서 칸마다 하나씩 정해요 =====
  const memo = new Map();
  function plan(s) { // 이 세계의 별문 신전 3곳과 시작하는 곳
    if (memo.has(s)) return memo.get(s);
    if (memo.size > 24) memo.clear();
    const P = { towns: new Map(), isles: new Map(), dens: new Map(), temples: [], spawn: null }; memo.set(s, P);
    const a0 = hash(s, 1, 2, 3) * 6.283;
    for (let k = 0; k < 3; k++) for (let t = 0; t < 40; t++) {
      const a = a0 + k * 2.094 + t * 0.11, d = 460 + hash(s, k, 5, t) * 200, x = Math.round(MID + Math.sin(a) * d), z = Math.round(MID + Math.cos(a) * d), [y, b] = col(s, x, z);
      if (t < 39 && (y < SEA + 3 || b === 5)) continue;
      P.temples.push({ x, z, y, floor: 12 }); break;
    }
    let near = null; // 가운데에서 제일 가까운 마을 옆에서 시작해요
    for (let cx = 4; cx <= 8; cx++) for (let cz = 4; cz <= 8; cz++) { const v = townOf(s, cx, cz); if (v && v.kind === 'town') { const d = Math.hypot(v.x - MID, v.z - MID); if (!near || d < near.d) near = { ...v, d }; } }
    const o = near || { x: MID, z: MID };
    for (let r = near ? 46 : 0; r < 600 && !P.spawn; r += 6) for (let k = 0; k < 16; k++) { const a = k * 0.3927 + hash(s, 9, 9, 9) * 6, x = Math.round(o.x + Math.sin(a) * r), z = Math.round(o.z + Math.cos(a) * r), [y, b] = col(s, x, z); if (y > SEA + 1 && y < 50 && b !== 5 && !gap(s, x, z)) { P.spawn = [x + 0.5, y + 1, z + 0.5]; break; } }
    P.spawn ||= [MID + 0.5, heightAt(s, MID, MID) + 1, MID + 0.5];
    return P;
  }
  const flatAt = (s, x, z, r, tol) => { const y = heightAt(s, x, z); if (y < SEA + 3 || y > 50) return false; for (let k = 0; k < 8; k++) { const h = heightAt(s, Math.round(x + Math.sin(k * 0.785) * r), Math.round(z + Math.cos(k * 0.785) * r)); if (Math.abs(h - y) > tol || h <= SEA) return false; } return true; };
  const TC = 340;
  function townOf(s, cx, cz) {
    const P = plan(s), k = cx + ',' + cz; if (P.towns.has(k)) return P.towns.get(k);
    let out = null;
    for (let t = 0; t < 14 && !out; t++) { // 평평한 자리를 찾아요
      const x = Math.round(cx * TC + 50 + hash(s, cx, 20 + t, cz) * (TC - 100)), z = Math.round(cz * TC + 50 + hash(s, cx, 50 + t, cz) * (TC - 100));
      if (P.temples.some((q) => Math.hypot(q.x - x, q.z - z) < 60) || !flatAt(s, x, z, 17, 4)) continue;
      const [y, b] = col(s, x, z), r = hash(s, cx, 80, cz);
      out = { x, z, y, b, r: 25, kind: b === 3 && r < 0.6 ? 'pyramid' : r < 0.72 ? 'town' : 'tower' };
    }
    P.towns.set(k, out); return out;
  }
  const IC = 300;
  function isleOf(s, cx, cz) { // 하늘에 떠 있는 섬. 구름 계단을 타고 올라가요
    const P = plan(s), k = cx + ',' + cz; if (P.isles.has(k)) return P.isles.get(k);
    let out = null;
    if (hash(s, cx, 120, cz) < 0.62) { const x = Math.round(cx * IC + 40 + hash(s, cx, 121, cz) * (IC - 80)), z = Math.round(cz * IC + 40 + hash(s, cx, 122, cz) * (IC - 80)), y = heightAt(s, x, z); if (y < 48) out = { x, z, y, top: 80, r: 9 + Math.floor(hash(s, cx, 123, cz) * 4), kind: 'isle' }; }
    P.isles.set(k, out); return out;
  }
  const DC = 84;
  function denOf(s, cx, cz) { // 땅속 둥지
    const P = plan(s), k = cx + cz * 100; if (P.dens.has(k)) return P.dens.get(k);
    if (P.dens.size > 4000) P.dens.clear();
    let out = null;
    if (hash(s, cx, 140, cz) < 0.6) { const x = Math.round(cx * DC + 8 + hash(s, cx, 141, cz) * (DC - 16)), z = Math.round(cz * DC + 8 + hash(s, cx, 142, cz) * (DC - 16)), h = heightAt(s, x, z); if (h > SEA + 2) out = { x, z, y: 9 + Math.floor(hash(s, cx, 143, cz) * Math.min(16, h - 24)), r: 5, kind: 'den' }; }
    P.dens.set(k, out); return out;
  }
  const OC = 250, YC = 620;
  function reefOf(s, cx, cz) { // 바닷속: 큰 신전 아니면 가라앉은 옛집
    const P = plan(s), k = 'r' + cx + ',' + cz; if (P.isles.has(k)) return P.isles.get(k); let out = null;
    for (let t = 0; t < 18 && !out; t++) { const x = Math.round(cx * OC + 30 + hash(s, cx, 160 + t, cz) * (OC - 60)), z = Math.round(cz * OC + 30 + hash(s, cx, 190 + t, cz) * (OC - 60)), y = heightAt(s, x, z); if (y > 23) continue; const deep = y <= 20 && [0, 1, 2, 3].every((q) => heightAt(s, x + [14, -14, 0, 0][q], z + [0, 0, 14, -14][q]) < 25); out = { x, z, y, kind: deep ? 'reef' : 'ruin' }; }
    P.isles.set(k, out); return out;
  }
  function cityOf(s, cx, cz) { // 땅속 깊이 잠든 고대 도시
    const P = plan(s), k = 'c' + cx + ',' + cz; if (P.isles.has(k)) return P.isles.get(k); let out = null;
    for (let t = 0; t < 14 && !out; t++) { const x = Math.round(cx * YC + 60 + hash(s, cx, 220 + t, cz) * (YC - 120)), z = Math.round(cz * YC + 60 + hash(s, cx, 250 + t, cz) * (YC - 120)); if (P.temples.some((q) => Math.hypot(q.x - x, q.z - z) < 70)) continue; if ([[0, 0], [24, 16], [-24, 16], [24, -16], [-24, -16]].every(([a, c]) => heightAt(s, x + a, z + c) > SEA + 2)) out = { x, z, y: 5, kind: 'city' }; }
    P.isles.set(k, out); return out;
  }
  // 이 네모와 겹치는 곳들
  function sites(s, x0, z0, x1, z1) {
    const out = [], scan = (C, f, r) => { for (let cx = Math.floor((x0 - r) / C); cx <= Math.floor((x1 + r) / C); cx++) for (let cz = Math.floor((z0 - r) / C); cz <= Math.floor((z1 + r) / C); cz++) { const q = f(s, cx, cz); if (q && q.x + r >= x0 && q.x - r <= x1 && q.z + r >= z0 && q.z - r <= z1) out.push(q); } };
    scan(TC, townOf, 27); scan(IC, isleOf, 18); scan(DC, denOf, 5); scan(OC, reefOf, 14); scan(YC, cityOf, 28);
    for (const t of plan(s).temples) if (t.x + 20 >= x0 && t.x - 20 <= x1 && t.z + 20 >= z0 && t.z - 20 <= z1) out.push({ ...t, kind: 'temple' });
    return out;
  }
  const gap = (s, x, z) => n2(s + 130, x / 44, z / 44) > 0.7; // 여기는 동굴이 땅 위까지 뚫려 있어요

  // ===== 건물 짓기 =====
  const build = {
    town(s, o, p, loot) {
      const { x, z, b } = o, wall = b === 3 ? 80 : 7, post = b === 3 ? 80 : 83, roof = b === 4 ? 85 : 96, H = (a, c) => heightAt(s, a, c), n = 6 + Math.floor(hash(s, x, 1, z) * 2);
      const ground = (a, c, y, v) => { p(a, y, c, v); for (let k = 1; k < 6; k++) p(a, y - k, c, 2, true); };
      for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) if (Math.hypot(a, c) < 4.6) { ground(x + a, z + c, o.y, 97); for (let k = 1; k < 6; k++) p(x + a, o.y + k, z + c, 0); }
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { p(x + a, o.y, z + c, a || c ? 21 : 4); p(x + a, o.y - 1, z + c, a || c ? 21 : 4); p(x + a, o.y - 2, z + c, 21); p(x + a, o.y + 1, z + c, a || c ? 21 : 0); }
      for (const [a, c] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) { p(x + a, o.y + 2, z + c, post); p(x + a, o.y + 3, z + c, post); }
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) p(x + a, o.y + 4, z + c, roof);
      for (let k = 0; k < n; k++) {
        const an = k / n * 6.283 + hash(s, x, 3, z), d = 13 + (k % 2) * 4, hx = Math.round(x + Math.sin(an) * d), hz = Math.round(z + Math.cos(an) * d), y = H(hx, hz); if (y <= SEA) continue;
        for (let t = 4; t < d - 2; t++) { const a = Math.round(x + Math.sin(an) * t), c = Math.round(z + Math.cos(an) * t), g = H(a, c); if (g > SEA) for (const e of [0, 1]) { p(a + e, g, c, 97); p(a + e, g + 1, c, 0); p(a + e, g + 2, c, 0); } }
        if (k % 3 === 2) { // 밭
          for (let a = -3; a <= 3; a++) for (let c = -2; c <= 2; c++) { const e = Math.abs(a) === 3 || Math.abs(c) === 2; ground(hx + a, hz + c, y, e ? post : c === 0 && a === 0 ? 4 : 2); for (let q = 1; q < 6; q++) p(hx + a, y + q, hz + c, 0); if (!e && (a || c)) p(hx + a, y + 1, hz + c, 28 + Math.floor(hash(s, hx + a, 4, hz + c) * 3)); }
          p(hx + 3, y + 1, hz + 2, 16); continue;
        }
        const dir = Math.abs(Math.sin(an)) > Math.abs(Math.cos(an)) ? [-Math.sign(Math.sin(an)), 0] : [0, -Math.sign(Math.cos(an))];
        for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) {
          const e = Math.max(Math.abs(a), Math.abs(c)), corner = Math.abs(a) === 3 && Math.abs(c) === 3; ground(hx + a, hz + c, y, 7);
          for (let q = 1; q <= 8; q++) {
            let v = 0;
            if (q <= 3 && e === 3) v = corner ? post : q === 2 && (a === 0 || c === 0) ? 9 : wall;
            if (q >= 4 && q <= 7) { const r = 7 - q; v = Math.abs(dir[0] ? a : c) === r || (Math.abs(dir[0] ? a : c) < r && Math.abs(dir[0] ? c : a) === 3) ? (Math.abs(dir[0] ? a : c) === r ? roof : wall) : 0; }
            p(hx + a, y + q, hz + c, v);
          }
        }
        p(hx + dir[0] * 3, y + 1, hz + dir[1] * 3, 36); p(hx + dir[0] * 3, y + 2, hz + dir[1] * 3, 36); for (let q = 1; q < 3; q++) p(hx + dir[0] * 4, y + q, hz + dir[1] * 4, 0);
        const bx = -dir[0] * 2, bz = -dir[1] * 2, sx = dir[1] ? 2 : 0, sz = dir[0] ? 2 : 0;
        p(hx + bx + sx, y + 1, hz + bz + sz, 17); p(hx + bx - sx, y + 1, hz + bz - sz, [15, 13, 14, 15][k % 4]); if (k % 4 === 0 || k % 4 === 3) loot(hx + bx - sx, y + 1, hz + bz - sz, 'town'); p(hx + bx, y + 1, hz + bz, 16);
      }
    },
    tower(s, o, p, loot, nest) {
      const { x, z, y } = o, n = 13;
      for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) {
        const d = Math.hypot(a, c); if (d > 4.4) continue;
        for (let k = 0; k < 6; k++) p(x + a, y - k, z + c, 35, k > 0);
        for (let q = 1; q <= n + 3; q++) { const edge = d > 3.3; let v = 0; if (edge && q <= n) v = hash(s, x + a, q, z + c) < (q > n - 4 ? 0.35 : 0.06) ? 0 : hash(s, a, q, c) < 0.3 ? 35 : 21; if (!edge && q === n - 1) v = 7; p(x + a, y + q, z + c, v); }
      }
      for (let q = 1; q < n; q++) { const a = q * 0.62, sx = x + Math.round(Math.sin(a) * 2.4), sz = z + Math.round(Math.cos(a) * 2.4); p(sx, y + q, sz, 7); for (let k = 1; k < 4; k++) p(sx, y + q + k, sz, 0); }
      for (let q = 1; q < 3; q++) for (const c of [3, 4]) p(x, y + q, z + c, 0);
      p(x, y + 1, z, 95); nest(x, y + 1, z); p(x + 1, y + n, z, 15); loot(x + 1, y + n, z, 'tower'); p(x - 1, y + n, z, 16);
    },
    pyramid(s, o, p, loot, nest) {
      const { x, z, y } = o, R = 16;
      for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) { const e = Math.max(Math.abs(a), Math.abs(c)); for (let q = -5; q <= R; q++) { if (q > R - e) { if (q > 0 && q < R - e + 4) p(x + a, y + q, z + c, 0); continue; } p(x + a, y + q, z + c, e === R - q && (a + c + q) % 5 === 0 ? 26 : 80, q < 0); } }
      for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let q = 1; q <= 5; q++) p(x + a, y + q, z + c, Math.abs(a) === 3 && Math.abs(c) === 3 ? 35 : 0);
      for (let c = 4; c <= R + 1; c++) for (const a of [-1, 0, 1]) for (let q = 1; q <= 3; q++) p(x + a, y + q, z + c, 0);
      for (const [a, c] of [[3, 2], [-3, 2]]) p(x + a, y + 1, z + c, 16);
      p(x, y + 1, z - 1, 95); nest(x, y + 1, z - 1); for (const a of [-2, 2]) { p(x + a, y + 1, z - 4, 15); loot(x + a, y + 1, z - 4, 'pyramid'); }
    },
    ruin(s, o, p, loot, nest) { // 가라앉은 옛집
      const { x, z } = o; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { const e = Math.max(Math.abs(a), Math.abs(c)), y = o.y; p(x + a, y, z + c, hash(s, x + a, 2, z + c) < 0.5 ? 35 : 21); for (let q = 1; q < 6 && y + q < SEA; q++) p(x + a, y + q, z + c, e === 4 && q <= 1 + (hash(s, x + a, 3, z + c) * 4 | 0) && !(a === 0 && c > 0) ? (q % 2 ? 21 : 35) : 4); }
      p(x - 2, o.y + 1, z - 2, 15); loot(x - 2, o.y + 1, z - 2, 'ruin2'); p(x + 2, o.y + 1, z - 2, 40);
    },
    reef(s, o, p, loot, nest) { // 바닷속 신전: 세 층짜리 계단 모양. 안에도 물이 차 있어요
      const { x, z, y } = o, R = 13; for (let a = -R; a <= R; a++) for (let c = -R; c <= R; c++) { const e = Math.max(Math.abs(a), Math.abs(c)); for (let k = 0; k < 4; k++) p(x + a, y - k, z + c, 90, k > 0); const top = Math.min(e > 11 ? 0 : e > 7 ? 5 : e > 3 ? 9 : 12, SEA - 2 - y);
        for (let q = 1; y + q < SEA; q++) { let v = 4; const wall = e === 11 || e === 7 || e === 3; if (q <= top) { v = q === top || (wall && (e !== 3 || q > 5)) ? ((a + c + q) % 7 === 0 ? 40 : (a * 3 + c * 5 + q) % 4 ? 26 : 90) : 4; if (wall && q < 4 && q !== top && (Math.abs(a) < 2 || Math.abs(c) < 2)) v = 4; } p(x + a, y + q, z + c, v); } }
      for (const [a, c] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) { p(x + a, y + 1, z + c, 95); nest(x + a, y + 1, z + c); p(x + a, y + 2, z + c, 40); } p(x, y + 1, z, 167); p(x + 1, y + 1, z, 15); loot(x + 1, y + 1, z, 'reef'); p(x - 1, y + 1, z, 15); loot(x - 1, y + 1, z, 'reef');
    },
    city(s, o, p, loot, nest) { // 고대 도시: 긴 굴 가운데에 큰 문, 양쪽으로 무너진 집들
      const { x, z, y: f } = o, RX = 24, RZ = 15;
      for (let a = -RX; a <= RX; a++) for (let c = -RZ; c <= RZ; c++) { const d = Math.hypot(a / RX, c / RZ) + (n2(s + 71, (x + a) / 5, (z + c) / 5) - 0.5) * 0.12; if (d >= 1) continue; const top = f + 3 + Math.round(Math.sqrt(1 - d * d) * 12); for (let q = f + 1; q <= top; q++) p(x + a, q, z + c, 0); const g = hash(s, x + a, 5, z + c); p(x + a, f, z + c, Math.abs(c) < 3 ? (g < 0.4 ? 35 : 90) : g < 0.16 ? 42 : 88); p(x + a, f - 1, z + c, 88); if (g > 0.985 && d < 0.8) p(x + a, top + 1, z + c, 40); }
      for (let a = -5; a <= 5; a++) for (let q = 1; q <= 10; q++) { const e = Math.abs(a); if (e >= 4 || q >= 9) for (const c of [-1, 0, 1]) p(x + a, f + q, z + c, e === 4 && q < 9 ? 40 : 90); } for (const c of [-1, 0, 1]) for (let a = -5; a <= 5; a++) p(x + a, f, z + c, 90);
      for (const [a, c, k] of [[-15, -8, 0], [-15, 8, 1], [15, -8, 2], [15, 8, 3], [-8, -9, 4], [8, 9, 5]]) {
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let q = 1; q <= 5; q++) { const e = Math.max(Math.abs(i), Math.abs(j)), door = Math.abs(i) < 2 && j === (c > 0 ? -3 : 3) && q < 4; p(x + a + i, f + q, z + c + j, door ? 0 : (e === 3 && q < 5) || (q === 5 && e < 4) ? (hash(s, x + a + i, q, z + c + j) < 0.22 ? 0 : (i + j + q) % 3 ? 90 : 35) : 0); }
        p(x + a, f + 1, z + c, 15); loot(x + a, f + 1, z + c, 'city'); p(x + a + 2, f + 1, z + c, k % 2 ? 162 : 40); p(x + a - 2, f + 1, z + c, 162);
      }
      for (let a = -18; a <= 18; a += 6) for (const c of [-4, 4]) { p(x + a, f + 1, z + c, 90); p(x + a, f + 2, z + c, 40); } p(x, f + 1, z + 5, 95); nest(x, f + 1, z + 5);
    },
    den(s, o, p, loot, nest) {
      const { x, y, z } = o;
      for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let q = -1; q <= 4; q++) { const w = Math.abs(a) === 4 || Math.abs(c) === 4 || q === -1 || q === 4; p(x + a, y + q, z + c, !w ? 0 : (a === 0 || c === 0) && q >= 0 && q < 2 ? 0 : hash(s, x + a, y + q, z + c) < 0.35 ? 35 : 21); }
      p(x, y, z, 95); nest(x, y, z); p(x + 3, y, z + 2, 15); loot(x + 3, y, z + 2, 'den'); if (hash(s, x, y, z) < 0.5) { p(x - 3, y, z - 2, 15); loot(x - 3, y, z - 2, 'den'); }
    },
    isle(s, o, p, loot) {
      const { x, z, top, r } = o;
      for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) {
        const d = Math.hypot(a, c) / r + (n2(s + 61, (x + a) / 5, (z + c) / 5) - 0.5) * 0.3; if (d >= 1) continue; const deep = Math.round((1 - d) * r * 0.9 + 1);
        for (let k = 0; k <= deep; k++) p(x + a, top - k, z + c, k === 0 ? 1 : k < 3 ? 2 : hash(s, x + a, k, z + c) > 0.965 ? 12 : 3);
        if (hash(s, x + a, 200, z + c) > 0.9 && d < 0.8) p(x + a, top + 1, z + c, 31);
      }
      tree(() => 0, (a, b, c, v) => p(a, b, c, v), x + 3, top + 1, z - 3, s, false, HT); p(x - 2, top + 1, z + 1, 15); loot(x - 2, top + 1, z + 1, 'isle'); p(x - 1, top + 1, z + 1, 16);
      const n = top - o.y; for (let q = 1; q <= n; q++) { const a = q * 0.32, R = r + 3 - (q > n - 4 ? (q - n + 4) * 1.1 : 0); for (const w of [0, 1]) p(x + Math.round(Math.sin(a) * (R + w)), o.y + q, z + Math.round(Math.cos(a) * (R + w)), 20); }
    },
    temple(s, o, p, loot, nest) {
      const { x, z, y, floor: f } = o;
      for (let k = 0; k < 10; k++) { const a = Math.round(Math.sin(k * 0.628) * 11), c = Math.round(Math.cos(k * 0.628) * 11), g = heightAt(s, x + a, z + c), n = 3 + Math.floor(hash(s, k, x, z) * 6); for (let q = -3; q <= n; q++) p(x + a, g + q, z + c, 90); p(x + a, g + n + 1, z + c, k % 2 ? 45 : 16); }
      // 네모난 계단: 땅 위에서 신전 바닥까지 빙글빙글 내려가요
      for (let q = f; q <= y + 4; q++) for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) { const e = Math.max(Math.abs(a), Math.abs(c)); p(x + a, q, z + c, e === 3 ? (q > y ? 0 : 90) : e === 0 && q <= y ? 90 : 0); }
      const ring = []; for (let a = -2; a < 2; a++) ring.push([a, -2]); for (let c = -2; c < 2; c++) ring.push([2, c]); for (let a = 2; a > -2; a--) ring.push([a, 2]); for (let c = 2; c > -2; c--) ring.push([-2, c]);
      for (let q = y, k = 0; q >= f; q--, k++) { const [a, c] = ring[k % 16]; p(x + a, q, z + c, 90); if (k % 6 === 3 && q > f + 4) p(x + a, q + 3, z + c, 16); }
      // 별문 방
      const cz = z + 11;
      for (let a = -7; a <= 7; a++) for (let c = -7; c <= 7; c++) for (let q = f - 1; q <= f + 7; q++) { const e = Math.max(Math.abs(a), Math.abs(c)); p(x + a, q, cz + c, e === 7 || q === f - 1 || q === f + 7 ? 90 : 0); }
      for (let c = 3; c <= 4; c++) for (let a = -1; a <= 1; a++) for (let q = f; q < f + 3; q++) p(x + a, q, z + c, 0); for (let a = -1; a <= 1; a++) p(x + a, f - 1, z + 3, 90);
      for (const [a, c] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) { for (let q = f; q < f + 6; q++) p(x + a, q, cz + c, 90); p(x + a, f + 6, cz + c, 45); }
      for (let a = -2; a <= 3; a++) for (let c = -2; c <= 3; c++) p(x + a, f, cz + c, 90); frames(o).forEach(([a, b, c], k) => p(a, b, c, hash(s, x, k, z) < 0.25 ? 92 : 91)); for (const [a, b, c] of door(o)) { p(a, b, c, 0); p(a, b - 1, c, 81); }
      p(x - 5, f, cz, 95); nest(x - 5, f, cz); p(x + 5, f, cz, 15); loot(x + 5, f, cz, 'temple');
    }
  };
  // 별문: 2×2 구멍을 둘러싼 틀 8개. 모두 별눈을 박으면 열려요
  const frames = (t) => { const o = []; for (const k of [0, 1]) o.push([t.x + k, t.floor + 1, t.z + 10], [t.x + k, t.floor + 1, t.z + 13], [t.x - 1, t.floor + 1, t.z + 11 + k], [t.x + 2, t.floor + 1, t.z + 11 + k]); return o; };
  const door = (t) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, c]) => [t.x + a, t.floor + 1, t.z + 11 + c]);

  // ===== 덩어리 하나 만들기 =====
  const lat = [new Float32Array(25 * 26), new Float32Array(25 * 26), new Float32Array(25 * 26)];
  function wildGen(s) {
    return (D, cx, cz, sp) => {
      const x0 = cx * CS, z0 = cz * CS, hs = new Uint8Array(AREA), bs = new Uint8Array(AREA); let max = SEA;
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) { const c = col(s, x0 + x, z0 + z); hs[x + z * CS] = c[0]; bs[x + z * CS] = c[1]; if (c[0] > max) max = c[0]; }
      // 동굴은 4칸마다 재고 사이를 이어요
      const ny = Math.ceil(max / 4) + 2;
      for (let y = 0; y < ny; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { const k = x + z * 5 + y * 25, X = x0 + x * 4, Y = y * 4, Z = z0 + z * 4; lat[0][k] = noise(s + 121, X / 24, Y / 15, Z / 24); lat[1][k] = noise(s + 122, X / 24, Y / 15, Z / 24); lat[2][k] = noise(s + 123, X / 30, Y / 13, Z / 30); }
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const h = hs[x + z * CS], b = bs[x + z * CS], X = x0 + x, Z = z0 + z, base = x | z << 4, li = (x >> 2) + (z >> 2) * 5, u = (x & 3) / 4, w = (z & 3) / 4;
        const skin = b === 3 || b === 7 ? 8 : b === 4 ? 33 : b === 5 ? (h > 62 ? 33 : h < 57 ? 1 : 3) : b === 6 ? (h > 22 ? 8 : 2) : 1, under = b === 3 || b === 7 ? 8 : b === 5 && h >= 57 ? 3 : 2, low = b === 3 ? 80 : 3;
        const open = h > SEA + 2 && gap(s, X, Z), lid = h <= SEA + 1 ? h - 7 : open ? h : h - 4;
        for (let y = 0; y <= h; y++) {
          let v = y === h ? skin : y > h - 4 ? under : y > h - 9 ? low : y < 15 + (hash(s, X, 3, Z) * 3 | 0) ? 88 : 3;
          if (y === 0 || (y === 1 && hash(s, X, 1, Z) < 0.5)) v = 79;
          else if (y <= lid) {
            const k = li + (y >> 2) * 25, t = (y & 3) / 4, f = (L) => mix(mix(mix(L[k], L[k + 1], u), mix(L[k + 5], L[k + 6], u), w), mix(mix(L[k + 25], L[k + 26], u), mix(L[k + 30], L[k + 31], u), w), t);
            const a = f(lat[0]) - 0.5, c = f(lat[1]) - 0.5; if (a * a + c * c < 0.0036 || f(lat[2]) > 0.755) v = y < 7 ? 81 : 0;
          }
          D[base | y << 8] = v;
        }
        for (let y = h + 1; y <= SEA; y++) D[base | y << 8] = b === 6 && y === SEA && n2(s + 108, X / 400, Z / 400) < 0.33 ? 86 : 4;
      }
      // 광석 덩이: [블록, 몇 개, 제일 낮은 곳, 제일 높은 곳, 크기]
      const r = M.mulberry(Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ s);
      for (const [o, n, lo, hi, size] of [[10, 11, 6, 72, 9], [11, 8, 4, 44, 6], [12, 2, 2, 15, 4]]) for (let k = 0; k < n; k++) { let x = r() * CS | 0, y = lo + r() * (hi - lo) | 0, z = r() * CS | 0; for (let q = 0; q < size; q++) { const i = x | z << 4 | y << 8; if (D[i] === 3 || D[i] === 88) D[i] = o; const d = r() * 6 | 0; if (d === 0) x = Math.min(15, x + 1); else if (d === 1) x = Math.max(0, x - 1); else if (d === 2) z = Math.min(15, z + 1); else if (d === 3) z = Math.max(0, z - 1); else y = clamp(y + (d === 4 ? 1 : -1), 1, HT - 1); } }
      const put = (x, y, z, v, only) => { x -= x0; z -= z0; if (x < 0 || z < 0 || x > 15 || z > 15 || y < 0 || y >= HT) return; const i = x | z << 4 | y << 8; if (only && D[i] && D[i] !== 4 && B[D[i]].shape !== 'cross') return; D[i] = v; }, B = M.B;
      const near = sites(s, x0 - 5, z0 - 5, x0 + 20, z0 + 20), busy = (x, z) => near.some((o) => o.kind !== 'den' && Math.max(Math.abs(o.x - x), Math.abs(o.z - z)) < { town: 24, tower: 7, pyramid: 19, isle: 3, temple: 14, reef: 0, ruin: 0, city: 0 }[o.kind]);
      // 풀과 꽃, 동굴 버섯
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const h = hs[x + z * CS], b = bs[x + z * CS], i = x | z << 4 | h << 8, q = hash(s + 140, x0 + x, 0, z0 + z);
        if ((D[i] === 1 || D[i] === 33) && h > SEA && !busy(x0 + x, z0 + z)) D[i + AREA] = q > 0.9994 && b < 3 ? 163 : q < (b === 0 ? 0.2 : b === 1 ? 0.13 : 0.06) ? 87 : q > (b === 2 ? 0.93 : 0.975) ? (q > 0.99 ? 31 : 89) : 0;
        for (let y = 3; y < h - 8; y++) if ((D[x | z << 4 | y << 8] === 3 || D[x | z << 4 | y << 8] === 88) && !D[x | z << 4 | (y + 1) << 8] && hash(s + 141, x0 + x, y, z0 + z) < 0.025) D[x | z << 4 | (y + 1) << 8] = 32;
      }
      // 나무: 5칸 네모마다 하나씩, 옆 덩어리에서 넘어오는 가지까지 그려요
      const at = (x, y, z) => { x -= x0; z -= z0; return x < 0 || z < 0 || x > 15 || z > 15 || y >= HT ? 0 : D[x | z << 4 | y << 8]; };
      for (let gx = Math.floor((x0 - 5) / 5); gx <= Math.floor((x0 + 20) / 5); gx++) for (let gz = Math.floor((z0 - 5) / 5); gz <= Math.floor((z0 + 20) / 5); gz++) {
        const q = hash(s + 150, gx, 0, gz), x = gx * 5 + (hash(s + 151, gx, 0, gz) * 4 | 0), z = gz * 5 + (hash(s + 152, gx, 0, gz) * 4 | 0); if (q > 0.72) continue;
        const [h, b] = col(s, x, z); if (h <= SEA + 1 || q > [0.05, 0.72, 0.4, 0.13, 0.26, h < 57 ? 0.1 : 0, 0, 0][b] || busy(x, z) || (h > SEA + 2 && gap(s, x, z)) || (x - plan(s).spawn[0]) ** 2 + (z - plan(s).spawn[2]) ** 2 < 20) continue;
        grow(b === 2 ? 6 : b === 3 ? 82 : b === 4 || b === 5 ? 85 : 84, x, h + 1, z, s, put, at);
      }
      const loot = (x, y, z, k) => { if (x >> 4 === cx && z >> 4 === cz) sp.loot.set(idx(x, y, z), k); }, nest = (x, y, z) => { if (x >> 4 === cx && z >> 4 === cz) sp.nests.add(idx(x, y, z)); };
      for (const o of near) build[o.kind](s, o, put, loot, nest);
    };
  }
  // ===== 불꽃골: 울림종으로 가는 땅속 세계. 위아래가 바위로 막혀 있고 녹은빛 바다가 흘러요 =====
  const FIRE = 26, FC2 = 210, la2 = [new Float32Array(25 * 26), new Float32Array(25 * 26)];
  function fortOf(s, cx, cz) { return hash(s, cx, 300, cz) < 0.62 ? { x: Math.round(cx * FC2 + 50 + hash(s, cx, 301, cz) * (FC2 - 100)), z: Math.round(cz * FC2 + 50 + hash(s, cx, 302, cz) * (FC2 - 100)), y: 46, kind: 'fort' } : null; }
  function forts(s, x0, z0, x1, z1) { const o = []; for (let a = Math.floor((x0 - 32) / FC2); a <= Math.floor((x1 + 32) / FC2); a++) for (let b = Math.floor((z0 - 32) / FC2); b <= Math.floor((z1 + 32) / FC2); b++) { const q = fortOf(s, a, b); if (q && q.x + 32 >= x0 && q.x - 32 <= x1 && q.z + 32 >= z0 && q.z - 32 <= z1) o.push(q); } return o; }
  function fireGen(s) {
    return (D, cx, cz, sp) => {
      const x0 = cx * CS, z0 = cz * CS;
      for (let y = 0; y < 26; y++) for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { const k = x + z * 5 + y * 25, X = x0 + x * 4, Z = z0 + z * 4, Y = y * 4; la2[0][k] = noise(s + 311, X / 40, Y / 22, Z / 40) * 0.7 + noise(s + 312, X / 15, Y / 10, Z / 15) * 0.3 + Math.max(0, (14 - Y) / 30) + Math.max(0, (Y - 74) / 34); }
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
        const X = x0 + x, Z = z0 + z, li = (x >> 2) + (z >> 2) * 5, u = (x & 3) / 4, w = (z & 3) / 4, moss = n2(s + 313, X / 70, Z / 70) > 0.56;
        for (let y = 0; y < HT; y++) {
          const L = la2[0], k = li + (y >> 2) * 25, t = (y & 3) / 4, d = mix(mix(mix(L[k], L[k + 1], u), mix(L[k + 5], L[k + 6], u), w), mix(mix(L[k + 25], L[k + 26], u), mix(L[k + 30], L[k + 31], u), w), t);
          D[x | z << 4 | y << 8] = y === 0 || y === HT - 1 ? 79 : d > 0.52 || y < 4 || y > HT - 6 ? 168 : y <= FIRE ? 81 : 0;
        }
        for (let y = FIRE; y < HT - 8; y++) { const i = x | z << 4 | y << 8; if (D[i] !== 168) continue; const up = D[i + AREA], dn = D[i - AREA], h = hash(s + 314, X, y, Z); if (!up) { D[i] = y <= FIRE + 1 ? 8 : moss ? 42 : 168; if (moss && h > 0.93) D[i + AREA] = 32; } else if (!dn && h > 0.972) { D[i] = 40; D[i - AREA] = 40; } }
      }
      const q = M.mulberry(Math.imul(cx, 83492791) ^ Math.imul(cz, 19349663) ^ s ^ 0x5f5); for (const [o, n, size] of [[41, 7, 4], [10, 14, 7]]) for (let k = 0; k < n; k++) { let x = q() * CS | 0, y = 4 + q() * 84 | 0, z = q() * CS | 0; for (let e = 0; e < size; e++) { const i = x | z << 4 | y << 8; if (D[i] === 168) D[i] = o; x = clamp(x + (q() * 3 | 0) - 1, 0, 15); z = clamp(z + (q() * 3 | 0) - 1, 0, 15); y = clamp(y + (q() * 3 | 0) - 1, 2, HT - 3); } }
      const p = (x, y, z, v) => { x -= x0; z -= z0; if (x >= 0 && z >= 0 && x < 16 && z < 16 && y > 0 && y < HT - 1) D[x | z << 4 | y << 8] = v; }, mine = (x, z) => x >> 4 === cx && z >> 4 === cz;
      for (const o of forts(s, x0, z0, x0 + 15, z0 + 15)) { // 불꽃 요새: 십자 다리와 가운데 탑
        for (let t = -30; t <= 30; t++) for (let c = -2; c <= 2; c++) for (const [a, b] of [[t, c], [c, t]]) { p(o.x + a, o.y, o.z + b, 169); for (let k = 1; k < 6; k++) p(o.x + a, o.y + k, o.z + b, Math.abs(c) === 2 && k === 1 ? 169 : 0); if (Math.abs(t) % 10 === 5) { for (let k = 1; k < 44; k++) p(o.x + a, o.y - k, o.z + b, 169); } }
        for (let a = -7; a <= 7; a++) for (let c = -7; c <= 7; c++) for (let k = 0; k < 10; k++) { const e = Math.max(Math.abs(a), Math.abs(c)), gate = (Math.abs(a) < 2 || Math.abs(c) < 2) && k > 0 && k < 5; p(o.x + a, o.y + k, o.z + c, k === 0 || k === 9 ? 169 : e === 7 && !gate ? (k === 6 && (a + c) % 3 === 0 ? 40 : 169) : 0); }
        const n = [o.x + 3, o.y + 1, o.z + 3], l = [[-5, -5], [5, -5]]; p(...n, 95); if (mine(n[0], n[2])) sp.nests.add(idx(...n)); for (const [a, c] of l) { p(o.x + a, o.y + 1, o.z + c, 15); if (mine(o.x + a, o.z + c)) sp.loot.set(idx(o.x + a, o.y + 1, o.z + c), 'fort'); }
        for (const [a, c] of [[28, 0], [-28, 0]]) { p(o.x + a, o.y + 1, o.z + c + 1, 95); if (mine(o.x + a, o.z + c + 1)) sp.nests.add(idx(o.x + a, o.y + 1, o.z + c + 1)); }
      }
      for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) { p(MID + a, 40, MID + c, 169); for (let k = 1; k < 6; k++) p(MID + a, 40 + k, MID + c, 0); } p(MID + 3, 41, MID, 46); p(MID - 3, 41, MID - 3, 16); p(MID - 3, 41, MID + 3, 16); // 도착하는 곳
    };
  }
  // 나무 하나 (k: 잎 블록으로 종류를 골라요)
  function grow(k, x, y, z, s, put, at) {
    const h = hash(s + 160, x, y, z), leaf = (a, b, c, v) => put(a, b, c, v, true);
    if (k === 82) { for (let q = 0; q < 2 + (h * 3 | 0); q++) put(x, y + q, z, 82); return; }
    if (k === 6) return tree(at, put, x, y, z, s, false, HT);
    if (k === 85) { const n = 7 + (h * 5 | 0); for (let q = 0; q < n; q++) put(x, y + q, z, 83); for (let q = 2; q <= n + 1; q++) { const r = q > n - 1 ? 0.8 : ((n - q) % 3) * 0.55 + (n - q) * 0.16 + 0.9; for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) if (Math.hypot(a, c) <= Math.min(r, 3.2)) leaf(x + a, y + q, z + c, 85); } return; }
    const big = h > 0.86, n = big ? 8 + (h * 100 % 3 | 0) : 4 + (h * 10 % 3 | 0), R = big ? 3.9 : 2.7;
    for (let q = 0; q < n; q++) put(x, y + q, z, 83);
    for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let q = -2; q <= 3; q++) { const d = Math.hypot(a, c, q * 1.35) + hash(s, x + a, y + q, z + c) * 0.7; if (d < R) leaf(x + a, y + n - 1 + q, z + c, 84); }
  }
  function growTree(sp, x, y, z, seed) { // 묘목이 자라요. 바뀐 칸 [번호, 블록]을 돌려줘요
    const ch = new Map(), at = (a, b, c) => ch.get(idx(a, b, c)) ?? sp.at(a, b, c), put = (a, b, c, v, only) => { if (!M.inside(a, b, c)) return; const o = at(a, b, c); if (o && M.B[o].shape !== 'cross' && (only || ![6, 34, 84, 85].includes(o))) return; ch.set(idx(a, b, c), v); };
    const g = sp.at(x, y - 1, z), k = sp.at(x, y, z); ch.set(idx(x, y, z), 0);
    if (k === 99) grow(g === 33 ? 85 : 84, x, y, z, seed, put, at); else tree(at, (a, b, c, v) => put(a, b, c, v), x, y, z, seed, g === 33, HT);
    return [...ch];
  }

  // ===== 별끝: 어둠용이 사는 하늘 끝의 섬 =====
  const PIL = [0, 1, 2, 3, 4, 5].map((k) => ({ x: 80 + Math.round(Math.sin(k * 1.047) * 27), z: 80 + Math.round(Math.cos(k * 1.047) * 27), h: 14 + (k * 7) % 12 }));
  const EXIT = [[79, 79], [80, 79], [79, 80], [80, 80]].map(([x, z]) => idx(x, 32, z)), ALTAR = idx(80, 34, 82);
  function genEnd(s) {
    const D = new Uint8Array(W0 * W0 * H0), i0 = M.idx0;
    for (let z = 20; z < 141; z++) for (let x = 20; x < 141; x++) { const d = Math.hypot(x - 80, z - 80) + (noise(s + 31, x / 8, 0, z / 8) - 0.5) * 9; if (d > 48) continue; const top = 30 + (d > 14 ? Math.round((noise(s + 32, x / 12, 0, z / 12) - 0.5) * 4 * step(14, 22, d)) : 0); for (let y = Math.max(2, 30 - Math.floor((48 - d) * 0.55) - 1); y <= top; y++) D[i0(x, y, z)] = 43; }
    for (const p of PIL) for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) if (Math.hypot(a, c) < 2.6) for (let y = 28; y <= 31 + p.h; y++) D[i0(p.x + a, y, p.z + c)] = 94;
    for (let a = -4; a <= 3; a++) for (let c = -4; c <= 3; c++) { const d = Math.hypot(a + 0.5, c + 0.5); if (d < 4.4) { D[i0(80 + a, 31, 80 + c)] = 90; if (d > 3.2) D[i0(80 + a, 32, 80 + c)] = 90; } }
    for (const y of [32, 33]) D[i0(80, y, 82)] = 90; D[i0(80, 34, 82)] = 91;
    for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) D[i0(80 + a, 31, 118 + c)] = 94, D[i0(80 + a, 32, 118 + c)] = D[i0(80 + a, 33, 118 + c)] = 0;
    return { data: D, loot: [], spawn: [80.5, 32, 118.5] };
  }
  // 날씨: 씨앗과 시간만으로 정해져서 모두에게 똑같아요. 0 맑음 … 1 세찬 비
  const rainAt = (s, t) => step(0.6, 0.72, n2(s + 201, t / 150, 0.5));
  // 경험치 → 레벨. 한 레벨 올리는 데 필요한 양이 조금씩 늘어요
  const need = (l) => 10 + l * 5; const level = (xp) => { let l = 0; while (xp >= need(l)) { xp -= need(l); l++; } return [l, xp / need(l), xp]; };
  const spend = (xp, n) => { const [l, , rest] = level(xp); let v = 0; for (let k = 0; k < Math.max(0, l - n); k++) v += need(k); return v + Math.min(rest, need(Math.max(0, l - n)) - 1); };
  // 세계 하나 열기. kind: 'wild'(야생) 또는 'sky'(처음 버전의 섬)
  function space(kind, seed, dim) {
    seed |= 0;
    if (kind === 'wild' && dim === 0) { const sp = new Space(wildGen(seed)); sp.spawn = plan(seed).spawn; return sp; }
    if (kind === 'wild' && dim === 1) { const sp = new Space(fireGen(seed)); sp.spawn = [MID + 0.5, 41, MID + 0.5]; return sp; }
    const g = kind === 'wild' && dim === 2 ? genEnd(seed) : M.generate(seed, dim), A = g.data;
    const sp = new Space((D, cx, cz) => { if (cx > 9 || cz > 9) return; for (let y = 0; y < H0; y++) for (let z = 0; z < CS; z++) { const o = cx * CS + (cz * CS + z) * W0 + y * W0 * W0; D.set(A.subarray(o, o + CS), z << 4 | y << 8); } });
    sp.spawn = g.spawn; for (const i of g.loot) sp.loot.set(up(i), 'ruin'); return sp;
  }
  // 제일 가까운 지역이나 유적 찾기 (명령어와 자유 모드에서 써요)
  function findBiome(s, b, x, z) { for (let r = 0; r < 1900; r += 32) for (let k = 0, n = Math.max(1, Math.round(r / 12)); k < n; k++) { const a = k / n * 6.283, X = Math.round(x + Math.sin(a) * r), Z = Math.round(z + Math.cos(a) * r); if (X < 20 || Z < 20 || X > W - 20 || Z > W - 20) continue; const q = col(s, X, Z); if (q[1] === b && (b === 6 ? q[0] < 22 : true)) return { x: X, z: Z, y: q[0] }; } return null; }
  function findSite(s, kind, x, z) { if (kind === 'fort') { return forts(s, x - 500, z - 500, x + 500, z + 500).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0] || null; } for (let R = 300; R < 2200; R += 400) { const l = sites(s, Math.max(0, x - R), Math.max(0, z - R), Math.min(W, x + R), Math.min(W, z + R)).filter((o) => o.kind === kind && o.x > 20 && o.z > 20 && o.x < W - 20 && o.z < W - 20); if (l.length) return l.sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0]; } return null; }
  const PLACES = { 마을: 'town', 망루: 'tower', 피라미드: 'pyramid', 별문신전: 'temple', 하늘위섬: 'isle', 바닷속신전: 'reef', 바닷속옛집: 'ruin', 고대도시: 'city', 땅속둥지: 'den', 불꽃요새: 'fort' };
  // 도착해서 설 자리: 집 안이나 물속이 아니라 안전한 곳
  const landing = (o) => ({ town: [o.x + 6.5, o.y + 1, o.z + 0.5], tower: [o.x + 0.5, o.y + 1, o.z + 7.5], pyramid: [o.x + 0.5, o.y + 1, o.z + 19.5], temple: [o.x + 0.5, o.y + 1, o.z + 6.5], isle: [o.x + 0.5, (o.top || 80) + 1, o.z + 0.5], reef: [o.x + 0.5, SEA + 1, o.z + 0.5], ruin: [o.x + 0.5, SEA + 1, o.z + 0.5], city: [o.x + 0.5, 6, o.z + 10.5], den: [o.x + 1.5, o.y, o.z + 1.5], fort: [o.x + 0.5, o.y + 1, o.z + 0.5] })[o.kind];
  const blank = () => new Space(() => {});

  // ===== 보물 =====
  const LOOT = {
    town: [[107, 2, 5, 1], [146, 1, 4, 0.7], [105, 2, 6, 0.6], [101, 2, 5, 0.6], [102, 1, 4, 0.5], [109, 1, 4, 0.5], [99, 1, 2, 0.4], [119, 4, 10, 0.3]],
    tower: [[119, 8, 20, 1], [145, 1, 1, 0.4], [103, 2, 5, 0.8], [104, 1, 2, 0.45], [117, 1, 3, 0.6], [141, 1, 1, 0.12]],
    pyramid: [[104, 2, 4, 0.9], [103, 3, 7, 0.9], [110, 2, 5, 0.6], [140, 1, 1, 0.3], [107, 2, 4, 0.6], [132, 1, 1, 0.2]],
    den: [[103, 1, 4, 0.8], [101, 3, 8, 0.8], [104, 1, 2, 0.35], [107, 1, 3, 0.6], [149, 2, 6, 0.6], [118, 1, 1, 0.12]],
    isle: [[104, 2, 5, 1], [140, 1, 1, 0.55], [150, 1, 2, 0.4], [152, 1, 2, 0.4], [106, 3, 8, 0.6], [112, 1, 2, 0.25]],
    ruin2: [[101, 3, 8, 0.8], [102, 2, 5, 0.7], [106, 2, 6, 0.6], [104, 1, 1, 0.3], [144, 1, 1, 0.25]],
    reef: [[104, 3, 7, 1], [112, 1, 3, 0.5], [142, 1, 1, 0.2], [174, 1, 3, 0.5], [153, 1, 2, 0.5], [173, 1, 1, 0.4]],
    city: [[104, 2, 5, 0.9], [118, 1, 2, 0.5], [112, 1, 4, 0.7], [139, 1, 1, 0.08], [142, 1, 1, 0.12], [150, 1, 2, 0.5], [154, 1, 2, 0.4], [174, 1, 2, 0.4]],
    fort: [[103, 3, 8, 0.9], [104, 1, 4, 0.7], [112, 1, 3, 0.7], [110, 2, 6, 0.6], [172, 1, 1, 0.3], [154, 1, 2, 0.4]],
    temple: [[118, 1, 2, 1], [104, 2, 5, 0.9], [117, 2, 5, 0.8], [151, 1, 2, 0.6], [154, 1, 2, 0.5], [142, 1, 1, 0.15]]
  };
  function lootOf(kind, seed, i) { if (!LOOT[kind]) return M.lootOf(seed, i); const r = M.mulberry(seed ^ i ^ 0x3c1), o = []; for (const [id, a, b, p] of LOOT[kind]) if (r() < p) o.push([id, a + Math.floor(r() * (b - a + 1))]); return o; }
  // 마을 사람이 바꿔 주는 것: [주는 것, 개수, 받는 것, 개수]
  const JOBS = [
    ['농부', [[106, 8, 104, 1], [116, 4, 107, 3], [104, 1, 107, 5], [146, 6, 102, 2]]], ['대장장이', [[101, 12, 103, 2], [104, 2, 103, 5], [104, 4, 131, 1], [104, 6, 141, 1]]],
    ['사서', [[112, 1, 104, 3], [104, 3, 118, 1], [110, 6, 104, 2], [104, 2, 153, 1]]], ['사냥꾼', [[149, 6, 119, 16], [177, 6, 104, 1], [109, 8, 104, 1], [104, 3, 145, 1], [104, 1, 119, 12]]]
  ];
  const QUESTS = [
    ['나무를 캐요 (나무를 보고 꾹 눌러요)', (g) => g.has(83) || g.has(5) || g.has(7)], ['가방(E)에서 산호판자를 만들어요', (g) => g.has(7) || g.has(13)], ['공방 탁자를 만들어요', (g) => g.has(13)],
    ['공방 탁자를 놓고, 그 옆에서 나무 곡괭이를 만들어요', (g) => g.has(120)], ['달돌을 캐서 달돌 검을 만들어요. 밤에는 무서운 생물이 나와요!', (g) => g.has(127) || g.has(131) || g.has(135)],
    ['달돌 8개로 가마를 만들어요', (g) => g.has(14)], ['불씨로 등불을 만들어 밤을 준비해요', (g) => g.has(16)], ['음매나 꼬꼬에게서 말랑살을 얻어 가마에 구워요', (g) => g.has(117)],
    ['솜털로 포근 이불을 만들어요. 누우면 밤이 지나가요', (g) => g.has(17)], ['지도(M)를 보고 마을을 찾아가요', (g) => g.near === 'town'], ['초록쇠를 캐서 가마에 녹여요', (g) => g.has(103)],
    ['초록쇠 곡괭이로 깊은 곳의 별조각을 캐요 (높이 15 아래)', (g) => g.has(104)], ['울림종을 만들어 놓고 눌러서 불꽃골로 가요', (g) => g.dim === 1], ['불꽃골에서 울림수정을 캐요. 녹은빛 바다를 조심해요!', (g) => g.has(112)],
    ['그늘가루와 울림수정으로 별눈을 만들어요', (g) => g.has(118)], ['별눈을 들고 던져서 별문 신전을 찾아가요', (g) => g.near === 'temple'], ['신전 깊은 곳의 별문 틀에 별눈을 모두 박고 뛰어들어요', (g) => g.dim === 2],
    ['기둥 위의 수정을 깨고, 어둠용을 물리쳐요!', (g) => g.flags.dragon]
  ];
  return (M.wild = { findBiome, findSite, PLACES, landing, forts, rainAt, level, spend, n2, Space, space, blank, col, heightAt, biomeAt, plan, sites, townOf, frames, door, growTree, lootOf, BIOME, MAPC, JOBS, QUESTS, PIL, EXIT, ALTAR, SEA, MID, CS });
});
