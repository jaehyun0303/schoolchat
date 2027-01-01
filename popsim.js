'use strict';
// 💥 디톡 팡팡 — 한 판의 계산(움직임, 공격, 모드 규칙)과 로봇 친구들. 1초에 20번 계산해요
const P = require('./public/popmap.js');
const { MODES, BY, statOf } = P;
const DT = 0.05, R = 0.42;
const dist = (a, b) => (a.big || b.big ? Math.max(0.05, Math.hypot(a.x - b.x, a.y - b.y) - (a.big || 0) - (b.big || 0)) : Math.hypot(a.x - b.x, a.y - b.y)); // 덩치가 크면 몸 끝까지의 거리
// 레이드 상대: 보스 하나와, 나중에 불려 나오는 꼬마 셋. 레벨은 우리 팀 평균
const crew = (ps, boss) => { const lv = Math.max(1, Math.round(ps.reduce((a, p) => a + p.lv, 0) / ps.length)), kit = { g: -1, s: -1, r: [], h: 0 }; return (boss ? [boss] : ['storm', 'stormling', 'stormling', 'stormling']).map((f) => ({ uid: 0, nick: BY[f].name, f, lv, team: 1, kit })); };
const f2 = (v) => Math.round(v * 100) / 100;

const NOMOON = { slow: 0, lag: 0 };
class Match {
  // people: [{ uid(로봇은 0), nick, f, lv, team }]
  constructor(mode, seed, people, rnd = Math.random, o = {}) { // o.lv 레이드 난이도, o.cut 시작 애니메이션 길이(초)
    this.seed = seed; this.mode = mode; this.M = MODES[mode]; this.rnd = rnd; this.t = 0; this.wait = 3.5; this.over = null; this.ids = 1; this.ev = []; this.shots = new Map(); this.gates = []; this.zones = []; this.moons = []; this.turs = new Map(); this.items = new Map(); this.fields = new Map(); this.later = []; this.groves = []; this.mills = []; this.ponds = []; this.seas = []; this.flours = []; this.icew = []; this.shrines = []; this.roots_ = []; this.gums = []; this.traps = []; this.stuck = [];
    const g = P.gen(mode, seed); this.W = g.W; this.H = g.H; this.g = g.g.map((l) => [...l]); this.map0 = g.g; this.spawns = g.spawns;
    this.boxes = new Map(); this.g.forEach((l, y) => l.forEach((c, x) => { if (c === 'x') this.boxes.set(y * this.W + x, 5000); }));
    if (this.M.raid) { this.lvN = P.RAID.LV[o.lv] ? o.lv : P.RAID.DEF; this.lv = P.RAID.LV[this.lvN]; } this.time = this.lv ? this.lv.time : this.M.time; this.lanes = []; this.haven = this.sweep = null; this.cut = o.cut ? { t: 0, len: o.cut, wait: 8, ready: new Set(), skip: new Set() } : null;
    const cnt = {}; if (this.M.raid) people = [...people, ...crew(people, this.lv.boss)]; this.marks = []; this.blades = []; this.fall = 0;
    this.u = people.map((p, id) => {
      const d = BY[p.f], kit = p.kit || P.kitOf({ lv: p.lv }), s = statOf(d, p.lv, kit), k = (cnt[p.team] = (cnt[p.team] || 0) + 1) - 1, sp = this.spawns[p.team];
      const u = { id, uid: p.uid, nick: p.nick, f: p.f, sk: p.sk, d, lv: p.lv, s, kit, gadT: 0, hyp: 0, berry: 0, bt: 5, sh: (kit.r.includes('shd') ? 900 : 0) + (d.guard ? Math.round(d.guard * s.dmg) : 0), team: p.team, bot: !p.uid, slot: k, mode: 0, x: sp[0] + (this.M.team > 1 ? (k - (this.M.team - 1) / 2) * 1.6 : 0), y: sp[1], dx: 0, dy: 0, ang: p.team ? Math.PI / 2 : -Math.PI / 2, max: s.hp, hp: s.hp, ammo: d.mag || s.st.mag || 3, nock: 0, sup: 0, cool: 0, last: -9, seen: -9, dead: false, back: 0, cubes: 0, gems: 0, star: 2, swim: d.swim, kills: 0, deaths: 0, dealt: 0, fx: {}, burn: null, hist: [], combo: 0, acts: 0, seq: 0, ai: { n: id, err: 0.22 } };
      if (d.boss) { u.big = d.big; u.x = sp[0]; s.hp = u.max = u.hp = Math.round(s.hp * (1 + (p.lv - 1) * 0.1) * this.lv.hp); } if (this.M.raid && u.team) { s.dmg *= this.lv.dmg; u.regen = Infinity; if (!d.boss) u.dead = true; }
      return u;
    });
    this.score = [0, 0]; this.gemT = 3; this.hold = null; this.gas = null; this.rank = []; const c = [(this.W) / 2, this.H / 2]; this.c = c;
    if (mode === 'safe') this.safes = [0, 1].map((t) => ({ team: t, x: c[0], y: t ? 5.5 : this.H - 5.5, hp: 26000, max: 26000 }));
    if (mode === 'ball') this.ball = { x: c[0], y: c[1], vx: 0, vy: 0, own: -1, lock: 0, by: -1, wait: 0 };
    if (this.M.ko) this.rd = { n: 1, t0: 0, end: 0 }; // 녹아웃: 몇 번째 라운드인지
    if (this.M.surv) this.gas = { r: this.W * 0.75, x: c[0], y: c[1] };
  }
  cell(x, y) { const l = this.g[Math.floor(y)]; return l ? l[Math.floor(x)] : undefined; }
  wall(x, y) { const c = this.cell(x, y); return c === '#' || c === 'B' || c === 'M' || c === 'x' || c === '^' || c === undefined; }
  los(a, b) { const d = dist(a, b), n = Math.ceil(d / 0.3); for (let i = 1; i < n; i++) if (this.wall(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false; return true; }
  smash(x, y, r) { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (this.g[j] && ['#', '"'].includes(this.g[j][i]) && Math.hypot(i + 0.5 - x, j + 0.5 - y) < r + 0.3) { this.g[j][i] = '.'; this.ev.push(['w', i, j]); this.fields.clear(); } }
  // 몸이 지나갈 길의 벽, 풀숲, 죽순 벽을 모두 부숴요. 비스듬히 달려도 모서리에 걸려 밀리지 않아요
  plow(u, dx, dy, s) { for (let q = 0; q < s + 0.2; q += 0.2) for (const a of [-0.38, 0, 0.38]) for (const b of [-0.38, 0, 0.38]) { const i = Math.floor(u.x + dx * q + a), j = Math.floor(u.y + dy * q + b), c = this.g[j] && this.g[j][i]; if (c !== '#' && c !== '"' && c !== '^') continue; this.g[j][i] = '.'; this.ev.push(c === '^' ? ['W', i, j, '.'] : ['w', i, j]); this.fields.clear(); } }
  hitBox(x, y, dmg, u) { const i = Math.floor(y) * this.W + Math.floor(x); if (!this.boxes.has(i)) return; const h = this.boxes.get(i) - dmg; if (h > 0) { this.boxes.set(i, h); this.ev.push(['b', i, Math.round(h / 50)]); return; } this.boxes.delete(i); this.g[Math.floor(y)][Math.floor(x)] = '.'; this.fields.clear(); this.ev.push(['w', Math.floor(x), Math.floor(y)]); this.drop('c', Math.floor(x) + 0.5, Math.floor(y) + 0.5); }
  wet(u) { return !!u.swim && !u.tide && this.cell(u.x, u.y) === '~'; } // 물 위에 있는지
  unstick(u) { for (let r = 0.2; r < 6; r += 0.2) for (let k = 0; k < 16; k++) { const x = u.x + Math.cos(k * 0.3927) * r, y = u.y + Math.sin(k * 0.3927) * r; if (P.free(this.g, x, y, u.swim)) { u.x = x; u.y = y; return; } } }
  drop(k, x, y, own) { const id = this.ids++; for (let q = 0; q < 12; q++) { const a = this.rnd() * 6.28, r = q ? 0.5 + this.rnd() * (1.3 + q * 0.2) : 0.2, nx = x + Math.cos(a) * r, ny = y + Math.sin(a) * r; if (P.free(this.g, nx, ny)) { x = nx; y = ny; break; } } this.items.set(id, { id, k, x, y, t: this.t, own }); this.ev.push(own == null ? ['i', id, k, f2(x), f2(y)] : ['i', id, k, f2(x), f2(y), own]); }

  // ----- 보이는지: 풀숲에 숨으면 가까이 가거나 공격할 때만 보여요 -----
  sees(team, o) { if (o.team === team) return true; if (o.dead) return false; if (o.big) return true; const near = this.u.some((v) => v.team === team && !v.dead && dist(v, o) < 2.1); if (near) return true; if (o.fx.rev > this.t && o.revT === team) return true; if (o.fx.hide > this.t) return false; if (this.inPond(o)) return this.t - o.seen < 0.5; if (this.cell(o.x, o.y) !== '"') return true; return this.t - o.seen < 1; }

  // ----- 피해 · 회복 -----
  hurt(u, n, by, o = {}) {
    if (u.arms && by && by.team !== u.team) this.parry(u);
    if (u.dead || this.over || u.fx.safe > this.t || this.boxed(u) || (this.rd && this.rd.end)) return; if (by && by.team !== u.team && this.warded(u)) return; if (u.hex && by && by.team !== u.team) return this.grab(u, n, by);
    if (n >= 200 && this.nerve(u, by)) return; if (u.fx.shield > this.t) n *= 1 - u.fx.shieldN;
    if (u.orbN > 0 && by && by.team !== u.team && n >= u.s.st.orbs.min) { n *= 1 - u.s.st.orbs.cut; u.orbN--; this.ev.push(['Mo', u.id, u.orbN, 1]); } // 가디언 소서러: 도는 룬이 깨지면서 막아 줘요. 화상처럼 작은 피해에는 안 깨져요
    if (by && by.fx && by.fx.fear > this.t) n *= 0.7; // 겁먹은 상대가 주는 피해
    if (this.turs.size && by && by.team !== u.team) n = this.lean(u, n); if (u.fx.hyp > this.t) n *= 0.85; if (u.s.st.low && u.hp < u.max * 0.4) n *= 1 - u.s.st.low;
    const mk = by && !o.sup && u.fx.mark > this.t && u.markBy === by.id; if (mk) n *= 1 + by.s.st.mark;
    if (by && by.kit.r.includes('eye')) { u.fx.rev = this.t + 2.5; u.revT = by.team; }
    n = Math.round(n); u.shT = this.t; if (u.sh > 0) { const q = Math.min(u.sh, n); u.sh -= q; u.hp += q; } u.hp -= n; u.last = this.t; u.seen = this.t; this.ev.push(o.el ? ['h', u.id, n, by ? by.id : -1, o.el === 2 ? 4 : 3] : o.gr || mk ? ['h', u.id, n, by ? by.id : -1, o.gr ? 1 : 2] : ['h', u.id, n, by ? by.id : -1]);
    if (by && by !== u) { by.dealt += n; if (!o.sup) by.sup = Math.min(1, by.sup + n / by.d.need * by.s.sup); if (!o.sup && by.kit.h && !(by.fx.hyp > this.t)) by.hyp = Math.min(1, by.hyp + n / by.d.need / 2.2); if (by.s.leech && !o.sup) this.heal(by, n * by.s.leech); by.last = this.t; this.anger(by, n / 6000); const gm = by.s.st.gum; if (gm && by.team !== u.team) by.gum = Math.min(1, (by.gum || 0) + n / (gm.need * by.s.dmg)); }
    this.anger(u, n / 7000); if (u.d.meter) u.met = Math.min(1, (u.met || 0) + n / (u.d.meter * u.s.dmg)); // 블랙 재규어: 받은 피해가 갑옷에 쌓여요
    if (u.hp <= 0) this.kill(u, by && by.master ? by.master : by);
  }
  anger(u, n) { if (!u.d || !u.s.st.rage || u.dead) return; u.rage = Math.min(1, (u.rage || 0) + n / u.s.dmg); u.rgT = this.t; } // 감마거인: 때리거나 맞으면 분노가 차요
  mad(u) { return !!u.s.st.rage && u.rage >= u.s.st.rage.brk; }
  warded(u) { if (!(u.fx.ward > this.t)) return false; if (this.t - (u.wbT ?? -1) > 0.12) { u.wbT = this.t; this.ev.push(['zw', u.id]); } return true; } // 닥터둠: 악령들이 공격을 막아요
  parry(u) { if (this.t - (u.wbT ?? -1) > 0.12) { u.wbT = this.t; this.ev.push(['zw', u.id]); } } // 밀가루 팔이 막았어요
  boxed(u) { return u.fx.steam > this.t; } // 만두 찜기에 갇힘: 다치지도 회복하지도 않아요
  // 캡틴 실드: 보호막 얻기(gmax까지만 쌓여요), 방패로 땅 찍기, 방패 표식
  guard(u, n) { if (u.dead) return; const mx = u.d.gmax * u.s.dmg + (u.kit.r.includes('shd') ? 900 : 0), v = Math.round(Math.max(u.sh, Math.min(mx, u.sh + n * u.s.dmg))); if (v <= u.sh) return; this.ev.push(['gu', u.id, v - u.sh]); u.sh = v; }
  vent(u, a) { // 쌓인 데미지 미터를 한꺼번에 터뜨려요. 넓이와 피해와 회복은 미터에 비례하고, 쓰면 0으로 돌아가요
    const g = u.met || 0, r = a.r + (a.far - a.r) * g; this.ev.push(['jv', u.id, f2(u.x), f2(u.y), f2(r), f2(g)]);
    this.later.push({ at: this.t + a.wait - 1e-6, f: () => { if (u.dead) return; const m = Math.max(g, u.met || 0); u.met = 0; this.boom(u, { ...a, r, dmg: a.dmg + (a.full - a.dmg) * m }, u.x, u.y, true); if (m) this.heal(u, a.heal * u.s.dmg * m); } });
  }
  crash(u, d) { const a = d.a.slam; this.ev.push(['cs', u.id, f2(u.x), f2(u.y), f2(a.r)]); this.boom(u, a, u.x, u.y, true); this.guard(u, a.shield); }
  brand(u, a) { const l = this.foes(u.team).filter((o) => !o.tur && dist(o, u) < a.r + 0.3 && this.sees(u.team, o) && this.bare(o)); if (!l.length) return false; u.fx.hide = 0; u.seen = this.t; for (const o of l) { o.fx.brand = this.t + a.s; o.brandBy = u.id; o.brandN = a.heal * u.s.dmg; } this.ev.push(['sm', u.id, a.s, ...l.map((o) => o.id)]); return true; }
  heal(u, n, k) { if (u.dead || u.hp >= u.max || this.boxed(u)) return; n = Math.round(Math.min(n, u.max - u.hp)); if (n < 1) return; u.hp += n; this.ev.push(k ? ['H', u.id, n, k] : ['H', u.id, n]); }
  kill(u, by) {
    if (u.grip) this.ungrip(u); u.pup = null; this.ungum(u);
    if (u.axe && this.shots.delete(u.axe)) this.ev.push(['x', u.axe]); u.axe = 0; u.dead = true; u.hp = 0; if (u.berry || u.mode) { u.berry = u.mode = 0; this.remax(u); } u.deaths++; u.fx = {}; u.burn = u.shock = u.moon = null; u.combo = 0; u.dash = null; u.spin = null; u.q = u.hose = u.tide = u.arms = u.dust = u.bless = u.nova = u.sap = u.pound = u.mir = u.nv = u.hkM = u.rmk = null; u.ice = u.rage = u.met = u.hold = u.orbN = u.gum = u.tug = u.hkF = 0; u.hkT = -9; if (u.hex) { u.hex = null; this.ev.push(['hr', u.id]); } if (by) { by.kills++; if (by.s.st.kill) this.heal(by, by.s.st.kill); if (by.s.st.ksh && by !== u) this.guard(by, by.s.st.ksh); }
    this.ev.push(['k', u.id, by ? by.id : -1, f2(u.x), f2(u.y)]);
    if (u.s.st.bomb && by && by.d && by !== u && by.team !== u.team && !by.dead) { const at = this.t + u.s.st.bombT; by.fx.bomb = at; this.later.push({ at, f: () => { if (by.dead || by.fx.bomb !== at) return; by.fx.bomb = 0; this.ev.push(['vb', by.id, f2(by.x), f2(by.y)]); this.hurt(by, u.s.st.bomb * u.s.dmg, u, { sup: true }); } }); } // 레제: 쓰러뜨린 적에게 폭탄 표식
    if (this.ball && this.ball.own === u.id) { this.ball.own = -1; this.ball.vx = this.ball.vy = 0; }
    if (this.mode === 'gem') { for (let k = 0; k < u.gems; k++) this.drop('g', u.x, u.y); u.gems = 0; }
    if (this.mode === 'star' && by) { this.score[by.team] += u.star; by.star = Math.min(7, by.star + 1); u.star = 2; }
    if (this.M.surv) {
      for (let k = 0; k < Math.max(1, Math.ceil(u.cubes / 2)); k++) this.drop('c', u.x, u.y); u.cubes = 0; this.remax(u);
      const mates = this.u.filter((v) => v.team === u.team);
      if (mates.length > 1 && mates.some((v) => !v.dead)) { u.back = this.t + 15; return; }
      const left = new Set(this.u.filter((v) => !v.dead).map((v) => v.team)); for (const v of mates) v.back = 0; this.rank.push(u.team); this.ev.push(['r', u.team, left.size + 1]);
      if (left.size <= 1) { for (const t of left) this.rank.push(t); this.finish(); }
    } else if (this.M.ko) u.back = 0; else if (this.M.raid) { if (u.big) { if (!this.lv.boss) return this.finish(0); this.fall = this.t + 3.2; this.blades = []; for (const v of this.u) if (!v.team) v.fx.safe = this.t + 9; return; } /* 심연의 암흑은 무너져 터진 다음에 끝나요 */ if (u.team) return; u.back = this.t + 5; if (this.u.every((v) => v.team || v.dead)) this.finish(1); } else u.back = this.t + 3;
  }
  finish(win) { if (this.over) return; this.over = this.M.surv ? { rank: [...this.rank].reverse() } : { win }; this.ev.push(['e', win ?? -1]); }

  // ----- 공격 -----
  fire(u, vx, vy, sup, auto) {
    if (u.dead || this.wait > 0 || this.over || u.fx.stun > this.t || u.dash || u.q || u.spin || u.tide || u.ice || u.nova || u.air || u.rz || (u.pound && !sup) || u.hold > this.t) return false;
    if ((u.pup && !u.px) || u.fx.jam > this.t) return false; if (u.grip && !sup && !(this.ball && this.ball.own === u.id)) return this.hurlGrip(u, vx, vy, auto);
    const mo = !sup && this.atkOf(u) !== u.d.atk, a = sup ? (u.fx.hyp > this.t ? P.hyperSup(u.d.sup) : u.d.sup) : this.atkOf(u); let len = Math.hypot(vx, vy);
    if (sup ? u.sup < 1 || u.hex : u.ammo < (a.k === 'hose' ? this.sip(u, a) : 1) || u.cool > this.t || (!sup && a.axe && this.thrown(u))) return false; if (u.fx.root > this.t && (a.k === 'dash' || a.k === 'jump' || a.k === 'slash')) return false; // 묶이면 대쉬·점프도 못 해요
    u.tap = auto || len < 0.05 || !!u.bot; if (auto || len < 0.05) { const T = this.aim(u, a, sup); if (T) { vx = T[0] - u.x; vy = T[1] - u.y; len = Math.hypot(vx, vy); } else { vx = Math.cos(u.ang); vy = Math.sin(u.ang); len = 1; if (a.k === 'lob' || a.k === 'jump' || a.k === 'pond' || a.k === 'pit' || a.k === 'royal' || a.k === 'mist') { vx *= a.range * 0.7; vy *= a.range * 0.7; len = a.range * 0.7; } } }
    if (len < 0.01) { vx = 1; vy = 0; len = 1; }
    const b = this.ball;
    if (b && b.own === u.id) { b.own = -1; b.by = u.id; b.lock = this.t + 0.35; const [p, fr] = sup ? P.KICK.s : P.KICK.n; b.f = fr; b.vx = vx / len * p; b.vy = vy / len * p; b.x = u.x; b.y = u.y; if (sup) u.sup = 0; else { u.cool = this.t + 0.4; } u.ang = Math.atan2(vy, vx); this.ev.push(['s', u.id, 'kick', f2(u.ang), sup ? 1 : 0]); return true; }
    if (a.k === 'hose') { const q = u.hose; u.ang = Math.atan2(vy, vx); u.hose = { a, ang: u.ang, at: Math.max(q ? q.at : 0, this.t), until: this.t + (u.bot ? 0.6 : 0.3), n: q && q.until >= this.t && !q.end ? q.n : 0 }; return true; } // 꾹 누르는 동안 계속 이어져요
    if (sup) u.sup = 0; else { const inf = u.fx.inf > this.t; if (!inf) u.ammo -= 1; u.cool = this.t + (inf ? u.fx.infC : 0.3); if (a.link || a.k === 'fist' || a.k === 'palm') u.combo = u.combo % P.LINK.every + 1; }
    u.ang = Math.atan2(vy, vx); u.seen = u.last = this.t; if (u.fx.hide > this.t && !(sup && a.k === 'hide')) u.fx.hide = 0;
    this.ev.push(['s', u.id, sup ? 'sup' : mo ? 'mo' : 'atk', f2(u.ang), ...(a.k === 'fist' || a.k === 'palm' ? [u.combo] : a.arrows && !sup ? [this.arrowOf(u, a).mk] : [])]); const fox = !sup && u.d.hyp && u.fx.hyp > this.t; if (fox) this.later.push({ at: this.t + u.d.hyp.late - 1e-6, f: () => { if (!u.dead) this[a.k](u, a, vx, vy, len, mo); } }); else this[a.k](u, a, vx, vy, len, sup || (mo && a !== u.d.wat && !a.own) || (mo && this.inPond(u))); if (fox && !(u.fx.root > this.t)) { u.dash = { a: u.d.hyp.step, x: vx / len, y: vy / len, left: u.d.hyp.step.range, hit: new Set() }; this.ev.push(['d', u.id, f2(u.ang), 0]); } if (sup) { if (u.s.st.supHeal) this.heal(u, u.s.st.supHeal); if (u.s.st.supAmmo) u.ammo = this.mag(u); } return true;
  }
  // ----- 바다요정 쿠키: 이어지는 물줄기, 파도 변신, 얼음 -----
  sip(u, a) { return a.cost * (u.s.st.hose || 1); } // 물결 하나에 드는 물 (가득 = 3)
  stepHose(u) {
    const h = u.hose, t = this.t; if (t < h.at - 1e-6) return; if (t > h.until || (h.end && h.n)) { u.hose = null; return; }
    if (u.fx.stun > t || u.dash || (this.ball && this.ball.own === u.id)) return; const c = this.sip(u, h.a); if (u.ammo < c) { u.hose = null; return; }
    u.ammo -= c; h.n++; h.at = Math.max(h.at, t - 0.05) + h.a.gap; u.ang = h.ang; u.seen = u.last = u.hoseT = t; u.fx.hide = 0; this.ev.push(['s', u.id, 'atk', f2(h.ang)]);
    this.bullet(u, h.a, u.x + Math.cos(h.ang) * 0.45, u.y + Math.sin(h.ang) * 0.45, h.ang); // 물결은 나간 방향 그대로 가요. 화면의 휘어진 물줄기도 같은 점들을 이은 거라 판정이 똑같이 휘어요
  }
  tide(u, a) { const T = a.t + (u.s.st.tideT || 0), sea = { u, a, pts: [], at: this.t + 0.1 }; this.seas.push(sea); u.tide = { a, sea, until: this.t + T, pt: 0, hd: u.ang, w: 0, v: a.sp }; u.hose = u.steer = u.burn = u.shock = null; u.kx = u.ky = 0; u.fx.root = 0; u.fx.safe = Math.max(u.fx.safe || 0, u.tide.until); /* 파도인 동안은 무적이에요 */ this.ev.push(['td', u.id, T, f2(a.r)]); }
  stepTide(u) { // 가리킨 곳으로 밀려가요. 물 위도 지나가요
    const q = u.tide, a = q.a, t = this.t; if (t >= q.until) { u.tide = null; if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); this.ev.push(['te', u.id, f2(u.x), f2(u.y), f2(a.end.r)]); this.boom(u, a.end, u.x, u.y, true); return; }
    if (t >= q.pt) { q.pt = t + 0.15; q.sea.pts.push([u.x, u.y, t + a.stay]); }
    const s = u.steer && t - u.steer[2] < 0.5 ? u.steer : u.dx || u.dy ? [u.dx * 9, u.dy * 9] : [Math.cos(q.hd) * 9, Math.sin(q.hd) * 9], l = Math.hypot(s[0], s[1]), to = l > 0.3 ? Math.atan2(s[1], s[0]) : q.hd, df = Math.atan2(Math.sin(to - q.hd), Math.cos(to - q.hd));
    // 배처럼 둥글게 돌아요. 많이 꺾을수록 느려져서 제자리를 맴돌지 않아요
    q.w += (Math.max(-6, Math.min(6, df * 7)) - q.w) * 0.45; q.hd += q.w * DT; const v = u.fx.stun > t ? 0 : a.sp * Math.min(1, l / 1.4) * (0.45 + 0.55 * Math.max(0, Math.cos(df))) * (u.fx.slow > t ? 1 - u.fx.slowN * 0.5 : 1); q.v += (v - q.v) * 0.3;
    u.ang = q.hd; u.seen = u.last = t; P.move(this.g, u, Math.cos(q.hd) * q.v * DT, Math.sin(q.hd) * q.v * DT);
  }
  stepSeas() { // 파도에 부딪히거나 남은 바닷물 위에 있으면 아파요
    const t = this.t; this.seas = this.seas.filter((q) => {
      q.pts = q.pts.filter((p) => p[2] > t); const u = q.u, on = u.tide && u.tide.sea === q; if (!on && !q.pts.length) return false; if (t < q.at) return true; q.at += 0.4;
      const a = q.a, wet = (x, y, ex) => (on && Math.hypot(x - u.x, y - u.y) < a.r + ex ? a.dmg : q.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < a.r * 0.8 + ex) ? a.trail : 0) * this.powOf(u);
      for (const o of this.foes(u.team)) { const n = wet(o.x, o.y, 0.3); if (n) this.strike(o, n, u, { slow: 0.2 }, true, 0, 0); }
      for (const i of [...this.boxes.keys()]) { const x = i % this.W + 0.5, y = Math.floor(i / this.W) + 0.5, n = wet(x, y, 0.4); if (n) this.hitBox(x, y, n, u); }
      if (this.safes) { const z = this.safes[1 - u.team], n = wet(z.x, z.y, 1.2); if (n) this.hitSafe(z, n, u); } return true;
    });
  }
  freeze(u, a) { // 끌어들이며 얼어붙었다가 깨져요
    const at = u.ice = this.t + a.s; u.hose = u.q = u.burn = u.shock = null; u.kx = u.ky = 0; u.fx.root = u.fx.stun = 0; u.fx.safe = Math.max(u.fx.safe || 0, at); this.zones.push({ x: u.x, y: u.y, r: a.r, u, sup: true, until: at, at: this.t + 0.5, dps: a.dps, slow: a.slow, pull: a.pull }); this.ev.push(['fz', u.id, f2(u.x), f2(u.y), a.r, a.s]);
    this.later.push({ at: at - 1e-6, f: () => { if (u.dead || u.ice !== at) return; u.ice = 0; this.ev.push(['fb', u.id, f2(u.x), f2(u.y), a.r2]); this.boom(u, { dmg: a.dmg, r: a.r2, knock: a.knock }, u.x, u.y, true); } });
  }
  icewall(u, a, vx, vy) { const x = u.x + vx * a.at, y = u.y + vy * a.at, an = Math.atan2(vy, vx); u.ang = an; u.seen = this.t; u.fx.hide = 0; this.icew.push({ u, a, x, y, nx: vx, ny: vy, h: a.w / 2, until: this.t + a.s, side: new Map(), cd: new Map() }); this.ev.push(['iw', u.id, f2(x), f2(y), f2(an), a.w, a.s]); }
  stepIce() {
    const t = this.t; this.icew = this.icew.filter((w) => w.until > t);
    for (const w of this.icew) for (const o of this.u) {
      if (o.team === w.u.team || o.dead || o.air || o.fx.safe > t || this.boxed(o)) { w.side.delete(o); continue; } const rx = o.x - w.x, ry = o.y - w.y, d = rx * w.nx + ry * w.ny, l = Math.abs(ry * w.nx - rx * w.ny), was = w.side.get(o), sd = was || Math.sign(d) || 1;
      if (l > w.h + 0.3 || (Math.abs(d) > 0.6 && !(was && was !== Math.sign(d) && Math.abs(d) < 1.6))) { w.side.set(o, Math.sign(d) || 1); continue; }
      w.side.set(o, sd); if (t >= (w.cd.get(o) || 0)) { w.cd.set(o, t + 0.8); if (o.dash && !o.big) o.dash = null; this.strike(o, this.dmgOf(w.u, { dmg: w.a.dmg }), w.u, { slow: w.a.slow, knock: w.a.knock }, true, w.nx * sd, w.ny * sd); this.ev.push(['ih', f2(o.x), f2(o.y)]); }
      if (!o.big && !o.dead) { const k = 0.62 - d * sd; if (k > 0) P.move(this.g, o, w.nx * sd * k, w.ny * sd * k); }
    }
  }
  iced(s, team) { return this.icew.some((w) => { if (w.u.team === team) return false; const x = s.x - w.x, y = s.y - w.y; return Math.abs(x * w.nx + y * w.ny) < 0.16 && Math.abs(y * w.nx - x * w.ny) < w.h; }); }

  aim(u, a, sup) { // 자동 조준: 제일 가까운 상대 (없으면 금고·상자)
    if (a.k === 'fist') a = this.nextFist(u, a); const rg = (a.range || a.r || 6) * (sup ? 1 : u.s.rng) + 1.5;
    let best = P.nearest(u, [...this.u, ...this.turs.values()].filter((o) => o.team !== u.team && !o.dead && !(o.d && (!this.sees(u.team, o) || this.boxed(o)))), rg, P.straight(a) && !(u.fx.ghost > this.t) ? this.g : null), bd = best ? dist(u, best) : 1e9; // 벽에 안 가린 상대 먼저
    if (best) { const sp = a.sp || (a.t ? bd / a.t : 0), t = a.t && a.k !== 'spin' ? a.t : sp ? bd / sp : 0; return [best.x + (best.mx || 0) * t * 0.7, best.y + (best.my || 0) * t * 0.7]; }
    if (a.k === 'mist') { const o = this.hurtMate(u, rg); if (o) return [o.x, o.y]; }
    if (a.emp) { const o = this.scrapNear(u, a.range - 1); if (o) return [o.x, o.y]; } // 상대가 없으면 가까운 벽
    if (this.safes) { const s = this.safes[1 - u.team]; if (dist(u, s) < rg + 1) return [s.x, s.y]; }
    for (const i of this.boxes.keys()) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }, d = dist(u, o); if (d < bd && d < rg) { bd = d; best = o; } }
    return best && [best.x, best.y];
  }
  // ----- 컬스: 주먹 → 돌려차기 → 참격, 신사와 참격 폭풍, 붉은 한 모금 -----
  nextFist(u, a) { return u.combo === 2 ? a.cut : a.hits[u.combo % 3]; }
  fist(u, a, vx, vy, len) { if (u.combo < 3) return this.arc(u, a.hits[u.combo - 1], vx, vy, len, false); this.bullet(u, { ...a.cut, r: a.cut.r * (u.s.st.cut || 1) }, u.x + vx / len * 0.45, u.y + vy / len * 0.45, u.ang, false); }
  shrine(u, a) { this.shrines.push({ u, a, x: u.x, y: u.y, n: 0, at: this.t + a.wait - 1e-6 }); this.ev.push(['si', u.id, f2(u.x), f2(u.y), f2(a.r)]); } // 쓴 자리에 고정돼요. 컬스는 자유롭게 움직여요
  stepShrine() { // 참격이 0.3초마다 범위 안을 모두 베고, 벽은 가운데부터 차례로 무너져요. 마지막에 크게 한 번
    this.shrines = this.shrines.filter((q) => {
      if (this.t < q.at) return true; const { u, a, x, y } = q, last = q.n >= a.hits; q.at += a.gap; q.n++; this.smash(x, y, a.r * Math.min(1, 0.4 + q.n * 0.12)); this.boom(u, { dmg: last ? a.end.dmg : a.dmg, r: a.r, fear: u.s.st.fear }, x, y, true); return !last;
    });
  }
  sipBlood(u, a) { u.seen = this.t; this.ev.push(['bl', u.id, a.wait, a.s]); this.later.push({ at: this.t + a.wait - 1e-6, f: () => { if (u.dead) return; u.fx.pow = u.fx.spd = this.t + a.s; u.fx.powN = a.m; u.fx.spdN = a.spd; } }); }
  // ----- 사일런트 솔트 쿠키: 베고 지나가기, 검은 달과 표식, 붉은 달, 침묵의 공간, 검은 기운 -----
  slash(u, a, vx, vy, len) { u.dash = { sup: false, a, x: vx / len, y: vy / len, left: a.range * u.s.rng, hit: new Set() }; }
  lit(o) { return !!o.moon && o.moon.until > this.t; } // 달 표식이 있나
  moonOf(o) { return (this.lit(o) && o.moon.weak) || NOMOON; }
  bare(o) { return !o.tur && !o.dead && !o.arms && !o.tide && !o.ice && !o.hex && !o.air && !(o.fx.safe > this.t) && !(o.fx.ward > this.t) && !this.boxed(o); } // 막는 것이 하나도 없나
  sever(o, m) { o.moon = null; this.ev.push(['sv', o.id, 0]); this.hurt(o, m.n, m.by, { sup: true }); } // 표식을 지우고 두 동강! 죽는 게 아니라 추가 피해예요
  moon(u, a) { // 검은 달은 나를 따라다녀요. 하이퍼차지 중이면 쓴 자리에 붉은 달이 뜨고 사슬로 묶어요
    const hy = u.fx.hyp > this.t, q = hy ? u.d.sup.red : u.d.sup, k = u.s.dmg * (1 + u.cubes * 0.1); u.seen = this.t; this.ev.push([hy ? 'rm' : 'mo', u.id, f2(u.x), f2(u.y)]);
    this.moons.push({ u, hy, q, k, x: u.x, y: u.y, bind: hy ? this.t + q.chain - 1e-6 : Infinity, at: this.t + (hy ? q.cut : q.dark) - 1e-6 });
  }
  stepMoon() {
    this.moons = this.moons.filter((m) => {
      const { u, hy, q, k } = m, L = () => this.foes(u.team).filter((o) => dist(o, m) < q.r + 0.3); if (!hy && !u.dead) { m.x = u.x; m.y = u.y; u.seen = this.t; } // 달이 떠 있는 동안은 숨을 수 없어요
      if (this.t >= m.bind) { m.bind = Infinity; const ids = []; for (const o of L()) if (this.bare(o) && !o.big) { o.fx.root = Math.max(o.fx.root || 0, m.at + q.hold); o.dash = null; o.kx = o.ky = 0; ids.push(o.id); } if (ids.length) this.ev.push(['mc', u.id, f2(q.cut - q.chain + q.hold), ...ids]); }
      if (this.t < m.at) return true;
      if (hy) { for (const o of L()) { const cut = this.bare(o), had = o.ammo; if (cut) { o.ammo *= q.ammo; this.ev.push(['sv', o.id, 1, f2(had)]); } this.strike(o, q.dmg * k, u, {}, true, 0, 0); } return false; }
      const S = u.s.st; if (S.rift) { this.ev.push(['mr', u.id, f2(m.x), f2(m.y)]); this.boom(u, { dmg: S.rift.dmg, r: q.r }, m.x, m.y, true); }
      const ids = []; for (const o of L()) if (this.bare(o)) { o.moon = { by: u, until: this.t + q.mark.t, n: q.mark.dmg * k, auto: q.mark.auto, weak: S.moon && (o.big ? { slow: 0.2, lag: 0 } : S.moon) }; ids.push(o.id); } if (ids.length) this.ev.push(['mk', q.mark.t, ...ids]); return false;
    });
  }
  hush(u, a) { // 검을 꽂는 순간 안에 있으면 멈춰요. 그다음은 남은 공간이 조금씩 아파요
    const x = u.x, y = u.y, rd = this.rd; u.seen = this.t; u.fx.hide = 0; this.ev.push(['hf', u.id, f2(x), f2(y)]);
    this.later.push({ at: this.t + a.plant - 1e-6, f: () => {
      if (this.rd !== rd) return; const ids = []; for (const o of this.foes(u.team)) if (dist(o, { x, y }) < a.r + 0.2 && this.bare(o) && !o.big) { o.fx.stun = this.t + a.stun; o.q = o.dash = o.spin = o.hose = null; ids.push(o.id); } if (ids.length) this.ev.push(['hu', a.stun, ...ids]);
      this.zones.push({ x, y, r: a.r, u, sup: true, until: this.t + a.s - a.plant, at: this.t + 0.5, dps: a.dps });
    } });
  }
  inkfall(u, a, x, y) {
    const rd = this.rd; this.ev.push(['if', u.id, f2(x), f2(y)]);
    for (let k = 0; k < a.n; k++) this.later.push({ at: this.t + a.at + k * a.gap - 1e-6, f: () => { if (this.rd !== rd) return; this.boom(u, a, x, y, true); const L = this.u.filter((o) => o.team !== u.team && !o.dead && o.fx.lag === this.t + a.ink.t).map((o) => o.id); if (L.length) this.ev.push(['is', a.ink.t, ...L]); } });
  }
  // ----- 플라즈마 프로기: 연못과 감전 -----
  pond(u, a, vx, vy, len) { const L = Math.min(len, a.range), x = Math.max(1, Math.min(this.W - 1, u.x + vx / len * L)), y = Math.max(1, Math.min(this.H - 1, u.y + vy / len * L)); this.ponds = this.ponds.filter((q) => q.u !== u); this.ponds.push({ u, x, y, r: a.r, until: this.t + a.t }); u.seen = -9; this.ev.push(['P', u.id, f2(x), f2(y), f2(a.r), a.t]); }
  inPond(u) { return this.ponds.some((q) => q.u === u && dist(q, u) < q.r); } // 내 연못 안
  blind(u) { return u.fx.blind > this.t || this.ponds.some((q) => q.u.team !== u.team && dist(q, u) < q.r); } // 상대 연못 안: 멀리 못 봐요
  link(u, first, sup) { // 맞은 적에서 시작해서 가까운 적끼리 줄줄이 이어요
    const on = [], L = P.LINK, rest = this.u.filter((o) => o.team !== u.team && !o.dead && o !== first); let last = first; if (!first.tur && !first.dead) on.push(first);
    while (on.length < L.max) { const q = rest.map((o) => [dist(o, last), o]).filter((v) => v[0] < L.reach).sort((p, r) => p[0] - r[0])[0]; if (!q) break; rest.splice(rest.indexOf(q[1]), 1); this.ev.push(['z', f2(last.x), f2(last.y), f2(q[1].x), f2(q[1].y), 1, last.tur ? -1 : last.id, q[1].id]); on.push(q[1]); last = q[1]; }
    for (const o of on) o.shock = { n: L.dmg * this.powOf(u) * (u.s.st.shock || 1), left: L.ticks, at: this.t + L.gap, by: u, sup };
    this.ev.push(['E', on.map((o) => o.id)]);
  }
  atkOf(u) { if (u.d.modes) return u.d.modes[u.mode].atk; if (u.d.sup.k === 'pond' && this.inPond(u)) return u.d.sup.atk; if (u.d.wat && this.wet(u)) return u.d.wat; if (u.fx.claws > this.t) return u.d.gad[1].atk; return u.fx.morph > this.t ? u.stA || u.d.sup.atk : u.d.atk; }
  morph(u, a) { const S = u.s.st; if (S.supR) a = { ...a, r: f2(a.r * S.supR), t: a.t + S.supT }; this.ev.push(['B', f2(u.x), f2(u.y), a.r, u.id]); u.fx.morph = this.t + a.t; u.ammo = 3; this.boom(u, a, u.x, u.y, true); } // 크게 터지고 변신. 변신 중에는 필살기가 안 차요
  powOf(u) { const t = this.t; return u.s.dmg * (1 + u.cubes * 0.1) * (u.fx.hyp > t ? 1.2 : 1) * (u.fx.pow > t ? u.fx.powN : 1) * (u.s.st.rage ? 1 + (u.rage || 0) * u.s.st.rage.dmg : 1) * (u.kit.r.includes('pow') && u.hp < u.max / 2 ? 1.15 : 1); }
  dmgOf(u, a) { return ((a.dmg || 0) + (u.berry && a === u.d.atk ? u.berry * u.s.st.berry.dmg : 0)) * this.powOf(u); }
  remax(u) { u.max = Math.round(u.s.hp * (u.d.modes ? u.d.modes[u.mode].hp / u.d.hp : 1) * (1 + u.cubes * 0.1)) + (u.berry ? u.berry * u.s.st.berry.hp : 0) + (u.fox ? u.d.hyp.hp : 0); u.hp = Math.min(u.hp, u.max); }

  // ----- 스칼렛 위치: 염력으로 멈췄다가 되돌리기, 들어올려 내려찍기 -----
  hex(u, a) { u.hex = { a, r: a.r, until: this.t + a.t, held: [] }; u.burn = u.shock = null; this.hexed = true; }
  grab(u, n, by, s) { // 나에게 오는 공격을 붙잡아 둬요. 너무 많으면 있던 것에 힘을 더해요
    const L = u.hex.held; if (n <= 0) return; if (L.length >= 24) { L[u.hex.k = ((u.hex.k || 0) + 1) % 24].n += n; return; }
    const an = Math.atan2((s || by).y - u.y, (s || by).x - u.x) + (s ? 0 : (this.rnd() - 0.5) * 1.6), r = s ? Math.min(u.hex.r, dist(s, u)) : 1.1 + this.rnd() * 0.5, h = { n, by, x: Math.cos(an) * r, y: Math.sin(an) * r }; L.push(h); this.ev.push(['hh', u.id, by.id, f2(h.x), f2(h.y)]);
  }
  unhex(u) {
    const { held, a } = u.hex; u.hex = null; this.hexed = this.u.some((o) => o.hex); this.ev.push(['hr', u.id]);
    for (const h of held) { const T = h.by.dead ? this.foes(u.team).filter((o) => !o.tur).sort((p, q) => dist(p, u) - dist(q, u))[0] : h.by; if (!T) continue; const x = u.x + h.x, y = u.y + h.y, s = this.bullet(u, a.back, x, y, Math.atan2(T.y - y, T.x - x), true); s.dmg = h.n * a.dmg; s.tgt = T; }
  }
  lift(u, a) { // 가까이에 적이 없으면 쓰이지 않아요
    const L = this.foes(u.team).filter((o) => dist(o, u) < a.r + 0.3); if (!L.length) return false; this.ev.push(['lo', u.id, a.r]);
    for (const o of L) this.strike(o, this.dmgOf(u, a), u, { knock: a.knock }, true, o.x - u.x, o.y - u.y);
    const up = L.filter((o) => !o.dead && !this.boxed2(o) && !o.hex && !o.big && (o.tur || (!(o.fx.safe > this.t) && !(o.fx.ward > this.t)))), n = a.slam * this.powOf(u); for (const o of up) if (!o.tur) { o.fx.stun = this.t + a.wait + a.s; o.dash = o.q = o.spin = null; }
    this.later.push({ at: this.t + a.wait, f: () => { const ids = up.filter((o) => !o.dead && !o.tur).map((o) => o.id); if (ids.length) this.ev.push(['lf', a.s, ids]); } });
    this.later.push({ at: this.t + a.wait + a.s, f: () => { for (const o of up) if (o.tur ? this.turs.has(o.id) : !o.dead) { this.ev.push(['sl', f2(o.x), f2(o.y), u.id, o.tur ? -1 : o.id]); this.strike(o, n, u, {}, true, 0, 0); } } }); return true;
  }

  // ----- 미스틱플라워 쿠키: 밀가루 안개, 밀가루 팔, 만두 찜기 -----
  hurtMate(u, rg) { let b = null, w = 0.92; for (const o of this.u) if (o !== u && o.team === u.team && !o.dead && !this.boxed(o) && dist(o, u) < rg && o.hp / o.max < w) { w = o.hp / o.max; b = o; } return b; }
  inMist(q, o, ex = 0) { const x = o.x - q.x, y = o.y - q.y, d = Math.hypot(x, y); if (d > q.L + ex) return false; if (d > 0.6) { const w = Math.atan2(y, x) - q.an; if (Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) > q.half + ex / d) return false; } return true; } // 안개라서 벽 너머까지 퍼져요
  dusty(o, u, t, n) { const q = o.dust, k = q && q.until > this.t; if (k && q.until > this.t + t && q.by === u) return; o.dust = { by: u, n, until: this.t + t, at: k ? q.at : this.t + 0.5 }; }
  blessed(o, u, t, n) { const q = o.bless, k = q && q.until > this.t; if (k && q.until > this.t + t && q.by === u) return; o.bless = { by: u, n, until: this.t + t, at: k ? q.at : this.t + 0.5 }; }
  cleanse(o) { const F = o.fx; F.stun = F.slow = F.root = F.blind = F.bomb = F.mark = F.lag = 0; o.burn = o.shock = o.dust = o.moon = null; o.kx = o.ky = 0; this.ev.push(['cz', o.id]); }
  mist(u, a, vx, vy, len) {
    const [L, half, k] = P.mist(a, len), p = this.powOf(u), f = { u, a, x: u.x, y: u.y, an: Math.atan2(vy, vx), L, half, dps: a.dps * p, heal: a.heal * p }; this.ev.push(['mi', u.id, f2(f.x), f2(f.y), f2(f.an), k, a.t]);
    this.later.push({ at: this.t + 0.15 - 1e-6, f: () => {
      f.until = this.t + a.t; f.at = this.t + 0.25; this.flours.push(f); const n = this.dmgOf(u, a);
      for (const o of this.foes(u.team)) if (this.inMist(f, o, 0.3)) { this.strike(o, n, u, {}, false, 0, 0); if (!o.tur && !o.dead && !o.hex) this.dusty(o, u, a.hold, f.dps); }
      for (const o of this.u) if (o !== u && o.team === u.team && !o.dead && this.inMist(f, o, 0.3)) { if (u.s.st.cleanse && !this.boxed(o)) this.cleanse(o); this.blessed(o, u, a.hold + 1, f.heal); }
      this.dustBox(f, n);
    } });
  }
  dustBox(f, n) { for (const i of [...this.boxes.keys()]) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }, d = dist(o, f), k = Math.max(0, d - 0.75) / (d || 1); if (d < f.L + 0.6 && this.inMist(f, { x: f.x + (o.x - f.x) * k, y: f.y + (o.y - f.y) * k }, 0.5)) this.hitBox(o.x, o.y, n, f.u); } if (this.safes) { const z = this.safes[1 - f.u.team]; if (this.inMist(f, z, 1.2)) this.hitSafe(z, n, f.u); } }
  stepFlour() { // 남은 밀가루: 겹쳐 있어도 한 번만 아프고 한 번만 회복돼요
    const t = this.t; this.flours = this.flours.filter((f) => f.until > t); const did = new Set();
    for (const f of this.flours) {
      if (t < f.at) continue; f.at += 0.25; const u = f.u; f.n = (f.n || 0) + 1;
      for (const o of this.u) { if (o === u || o.dead || o.air || dist(o, f) > f.L + 0.3 || !this.inMist(f, o, 0.2)) continue; if (o.team === u.team) this.blessed(o, u, 0.7, f.heal); else if (!(o.fx.safe > t) && !o.hex && !this.warded(o)) this.dusty(o, u, 0.7, f.dps); }
      if (f.n % 2 === 0) for (const o of this.turs.values()) if (o.team !== u.team && !did.has(o) && this.inMist(f, o, 0.3)) { did.add(o); this.strike(o, f.dps / 2, u, {}, false, 0, 0); }
      if (f.n % 2 === 0 && !did.has(u)) { did.add(u); if (this.boxes.size || this.safes) this.dustBox(f, f.dps / 2); }
    }
  }
  arms(u, a) { const T = a.t + (u.s.st.armsT || 0); u.arms = { a, until: this.t + T, at: this.t + 0.35 }; u.burn = u.shock = u.dust = null; u.fx.safe = Math.max(u.fx.safe || 0, u.arms.until); this.ev.push(['ar', u.id, T, f2(a.r)]); } // 팔이 지켜 주는 동안은 무적이에요. 걷고 공격할 수도 있어요
  stepArms(u) {
    const q = u.arms, a = q.a, t = this.t; if (t >= q.until) { u.arms = null; return; } if (t < q.at) return; q.at += a.gap; const n = this.dmgOf(u, a);
    for (const o of this.foes(u.team)) if (dist(o, u) < a.r + 0.3 && !this.boxed2(o)) this.strike(o, n, u, {}, true, 0, 0);
    for (const i of [...this.boxes.keys()]) { const x = i % this.W + 0.5, y = Math.floor(i / this.W) + 0.5; if (Math.hypot(x - u.x, y - u.y) < a.r + 0.4) this.hitBox(x, y, n, u); }
    if (this.safes) { const z = this.safes[1 - u.team]; if (dist(z, u) < a.r + 1.2) this.hitSafe(z, n, u); } u.seen = t; // 피해는 화면의 팔과 따로, 일정한 간격으로 들어가요
  }
  boxed2(o) { return !o.tur && this.boxed(o); }
  steam(u, a, x, y) {
    this.ev.push(['sg', u.id, f2(u.x), f2(u.y), f2(x), f2(y), a.wait, a.r]);
    this.later.push({ at: this.t + a.wait - 1e-6, f: () => {
      const o = this.foes(u.team).filter((v) => !v.tur && !v.big && !v.air && !v.hex && !v.tide && !v.ice && !(v.fx.safe > this.t) && !(v.fx.ward > this.t) && !this.boxed(v) && dist(v, { x, y }) < a.r + R).sort((p, q) => dist(p, { x, y }) - dist(q, { x, y }))[0]; if (!o) return; // 한 번에 한 명
      o.fx.steam = o.fx.stun = this.t + a.s; o.dash = o.q = o.spin = o.hose = o.burn = o.shock = o.dust = o.bless = null; o.kx = o.ky = 0; if (this.ball && this.ball.own === o.id) this.ball.own = -1; if (!P.free(this.g, o.x, o.y, o.swim)) this.unstick(o); this.ev.push(['zs', o.id, a.s, u.id]);
    } });
  }
  haze(u, a) { u.seen = this.t; u.fx.hide = 0; this.ev.push(['hz', u.id, f2(u.x), f2(u.y), a.r, a.s]); this.boom(u, { dmg: a.dmg, r: a.r, knock: a.knock }, u.x, u.y, true); this.zones.push({ x: u.x, y: u.y, r: a.r, u, sup: true, until: this.t + a.s, at: this.t + 0.5, dps: a.dps, slow: a.slow, blind: 1 }); }

  // ----- 닥터둠: 솟구치는 땅, 인커전, 마녀 -----
  erupt(u, a) { const x = u.x, y = u.y; this.ev.push(['du', u.id, f2(x), f2(y), a.r, a.t]); this.later.push({ at: this.t + a.t - 1e-6, f: () => this.boom(u, a, x, y, false) }); }
  incursion(u, a) { // 지구가 내려와 부딪히면 맵의 지형이 모두 부서져요 (축구 골대 옆 벽, 금고, 힘 상자는 남아요)
    const x = u.x, y = u.y; this.ev.push(['in', u.id, f2(x), f2(y), f2(a.r), a.t]);
    this.later.push({ at: this.t + a.t, f: () => { this.g.forEach((l, j) => l.forEach((c, i) => { if (c === '^') this.ev.push(['W', i, j, '.']); if ('#M"~^'.includes(c)) l[i] = '.'; })); this.razed = this.t; this.fields.clear(); this.ev.push(['ib', u.id, f2(x), f2(y), f2(a.r)]); this.boom(u, a, x, y, true); } });
  }
  witch(u) {
    const w = u.s.st.witch, L = [...this.turs.values()].filter((o) => o.walk && o.u === u); if (L.length >= w.max) return; const an = this.rnd() * 6.28, hp = w.hp * u.s.dmg, o = { tur: true, walk: true, id: this.ids++, u, a: { k: 'shot', dmg: w.dmg, rate: w.rate, range: w.range, mk: 4 }, team: u.team, x: u.x + Math.cos(an) * 1.2, y: u.y + Math.sin(an) * 1.2, n: 0, hp, max: Math.round(hp), at: this.t + 1 };
    if (!P.free(this.g, o.x, o.y)) { o.x = u.x; o.y = u.y; } this.turs.set(o.id, o); this.ev.push(['t', o.id, u.id, f2(o.x), f2(o.y), o.max]);
  }
  stepWitch(o) { // 가까운 상대에게 다가가고, 없으면 주인을 따라다녀요
    if (o.u.dead && !o.u.back) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0]); return false; }
    if (o.n++ % 4 === 0) { const T = this.foes(o.team).filter((v) => dist(v, o) < 9 && (v.tur || this.sees(o.team, v))).sort((p, q) => dist(p, o) - dist(q, o))[0], near = T && dist(T, o) < o.a.range * 0.75 && this.los(o, T); const v = near ? [0, 0] : T ? this.walkTo(o, T.x, T.y) : o.u.dead ? [0, 0] : this.walkTo(o, o.u.x, o.u.y, 1.7 + o.id % 3 * 0.4); this.steer(o, v); }
    const v = (o.a.spd || o.u.s.st.witch.spd) * DT; P.move(this.g, o, o.dx * v, o.dy * v); return true;
  }

  // ----- 사이보그맨: 수트 갈아입기, 벗은 수트가 하는 일, 내려베기, 내려찍기 -----
  swap(u, a) { // 다른 수트 가운데 하나를 무작위로 입어요. 남은 체력의 비율은 그대로예요
    const M = u.d.modes, from = u.mode, rate = u.hp / u.max; let to = Math.floor(this.rnd() * (M.length - 1)); if (to >= from) to++;
    u.q = null; u.mode = to; this.remax(u); u.hp = Math.max(1, Math.round(u.max * rate)); u.ammo = this.mag(u); u.cool = this.t + 0.4; u.seen = this.t; u.fx.hide = 0;
    let x = u.x - Math.cos(u.ang) * 0.95, y = u.y - Math.sin(u.ang) * 0.95; if (!P.free(this.g, x, y) || !this.los(u, { x, y })) { x = u.x; y = u.y; } // 벗은 수트는 한 발 뒤에 남아요
    this.ev.push(['cy', u.id, from, to, f2(x), f2(y), f2(u.ang)]); this.shed(u, M[from].out, a.dmg, x, y);
  }
  shed(u, a, m, x, y) { // 벗어 둔 수트. m = 세기(배)
    const rd = this.rd, on = (at, f) => this.later.push({ at: this.t + at - 1e-6, f: () => { if (this.rd === rd) f(); } }), q = { ...a, dmg: a.dmg * m };
    if (a.k === 'ram') return this.suit(u, a, 'h', u.ang, m); if (a.k !== 'rain') return on(a.wait, () => { this.ev.push(['cx', u.id, a.k === 'blast' ? 0 : 1, f2(x), f2(y), a.r]); this.boom(u, q, x, y, true); });
    const L = this.foes(u.team).filter((o) => dist(o, u) < a.far + 1 && (o.tur || this.sees(u.team, o))), l = []; // 셋에 하나는 가까운 상대 쪽으로, 나머지는 둘레에 골고루. 떨어질 자리는 처음에 다 정해요
    for (let k = 0; k < a.n; k++) { const o = k % 3 === 0 && L.length ? L[(k / 3) % L.length] : null, w = k * 2.4 + this.rnd(), r = o ? this.rnd() * 0.8 : a.far * Math.sqrt((k + 0.6) / a.n), X = f2((o ? o.x : x) + Math.cos(w) * r), Y = f2((o ? o.y : y) + Math.sin(w) * r), t = f2(a.wait + k * a.gap); l.push(t, X, Y); on(t, () => this.boom(u, q, X, Y, true)); }
    this.ev.push(['cr', u.id, f2(x), f2(y), a.r, ...l]);
  }
  suit(u, a, kind, an, m = 1) { // 혼자 움직이는 수트: d 꼬마 수트(레이저), h 벗어 둔 해머 수트(달려들어 쳐요). 한 종류에 하나씩만
    for (const o of [...this.turs.values()]) if (o.u === u && o.kind === kind) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0, 1]); }
    const hp = Math.round(a.hp * u.s.dmg), o = { tur: true, walk: true, kind, id: this.ids++, u, m, a: kind === 'd' ? { ...a, k: 'shot', sp: 60, pierce: 1, mk: 22 } : a, team: u.team, x: u.x + Math.cos(an) * 0.9, y: u.y + Math.sin(an) * 0.9, n: 0, hp, max: hp, at: this.t + 0.5, until: this.t + a.s };
    if (!P.free(this.g, o.x, o.y)) { o.x = u.x; o.y = u.y; } this.turs.set(o.id, o); this.ev.push(['t', o.id, u.id, f2(o.x), f2(o.y), hp, kind]);
  }
  cleave(u, a, vx, vy, len, sup) { // 겨눈 쪽으로 곧게 한 줄. 벽 뒤에는 안 닿아요
    const c = vx / len, s = vy / len, L = a.range * u.s.rng, h = a.w / 2, on = (o, ex) => { const x = o.x - u.x, y = o.y - u.y, f = x * c + y * s; return f > -0.4 && f < L + ex && Math.abs(y * c - x * s) < h + ex; }; this.swing(u, a, on, u, sup);
  }
  // ----- 가디언 소서러: 마법진 창, 천지의 문, 차원문, 되돌림 마법진, 남겨진 룬, 수호 룬 -----
  palm(u, a, vx, vy, len, sup) {
    const third = u.combo === P.LINK.every, st = u.s.st, x0 = u.x, y0 = u.y, c = vx / len, s = vy / len;
    this.cleave(u, { ...a, dmg: third ? a.third : a.dmg, w: a.w * (third ? a.wide : 1), after: (got) => {
      if (st.orbs && got && !u.dead && (u.orbN || 0) < st.orbs.max) { u.orbN = (u.orbN || 0) + 1; this.ev.push(['Mo', u.id, u.orbN]); }
      if (st.rune) { let L = 0.3; const R1 = a.range * u.s.rng; while (L < R1 && !this.wall(x0 + c * (L + 0.2), y0 + s * (L + 0.2))) L += 0.1; const x = x0 + c * L, y = y0 + s * L; this.ev.push(['Mr', u.id, f2(x), f2(y)]); this.later.push({ at: this.t + st.rune.wait - 1e-6, f: () => this.boom(u, st.rune, x, y, true) }); } // 벽에 막히면 벽 앞에 남아요
    } }, vx, vy, len, sup);
  }
  pit(u, a, vx, vy, len) { // 겨눈 자리의 땅이 열려서 끌어당기다가 터져요
    const L = Math.min(len, a.range), x = Math.max(1, Math.min(this.W - 1, u.x + vx / len * L)), y = Math.max(1, Math.min(this.H - 1, u.y + vy / len * L)); this.ev.push(['Mu', u.id, f2(x), f2(y), f2(a.r)]);
    this.later.push({ at: this.t + a.wait - 1e-6, f: () => this.zones.push({ x, y, r: a.r, u, sup: true, until: this.t + a.until - a.wait, at: Infinity, dps: 0, pull: a.pull }) }, { at: this.t + a.until - 1e-6, f: () => this.boom(u, a, x, y, true) });
  }
  gate(u, a, vx, vy, far) { // 문 두 개. 서 있을 수 있는 자리에만 열려요
    const spot = (d, lo) => { for (let L = d; L > lo; L -= 0.1) { const x = u.x + vx * L, y = u.y + vy * L; if (P.free(this.g, x, y)) return { x, y, L }; } return null; }, p = spot(a.near, 0) || { x: u.x, y: u.y, L: 0 }, q = spot(Math.max(far, a.near + 1.6), p.L + 1.4) || (P.free(this.g, u.x + vx * a.range, u.y + vy * a.range) ? { x: u.x + vx * a.range, y: u.y + vy * a.range } : null); if (!q) return false;
    this.gates = this.gates.filter((g) => g.u !== u); this.gates.push({ u, a, p: [p, q], at: this.t + a.wait, until: this.t + a.s, in: new Set() }); this.ev.push(['Mg', u.id, f2(p.x), f2(p.y), f2(q.x), f2(q.y), f2(Math.atan2(vy, vx)), a.s]); return true;
  }
  stepGates() {
    const t = this.t; this.gates = this.gates.filter((g) => g.until > t); for (const g of this.gates) if (t >= g.at) for (const o of this.u) {
      if (o.team !== g.u.team) continue; const k = o.dead ? -1 : g.p.findIndex((p) => dist(p, o) < g.a.r); if (k < 0) { g.in.delete(o); continue; } // 나온 문에서 한 번 벗어나야 다시 들어갈 수 있어요
      if (g.in.has(o) || o.dash || o.tide || o.ice || o.air || o.nova || o.hold > t || o.fx.root > t || o.fx.stun > t) continue; const w = g.p[1 - k]; if (!P.free(this.g, w.x, w.y)) continue;
      const x = o.x, y = o.y; o.x = w.x; o.y = w.y; o.kx = o.ky = 0; g.in.add(o); this.ev.push(['Mb', o.id, f2(x), f2(y), f2(w.x), f2(w.y)]);
    }
  }
  swallow(o, s) { // 되돌림 마법진이 총알 하나를 삼켜요. 터지는 총알은 터질 피해까지 같이 세요
    const m = o.mir; m.n++; m.got += s.dmg + (s.a.blast ? this.dmgOf(s.u, s.a.blast) : 0); this.shots.delete(s.id); this.ev.push(['x', s.id], ['Ma', o.id, f2(s.x), f2(s.y)]);
  }
  mirrored(o, s, u) { return o.mir && !o.dead && o.team !== u.team && dist(o, s) < o.mir.a.r && (s.x - o.x) * Math.cos(o.ang) + (s.y - o.y) * Math.sin(o.ang) > -0.1; } // 바라보는 쪽 절반만 막아요
  counter(u) { // 삼킨 만큼 룬 탄환으로 되돌려 쏴요. 가까운 적을 겨누고, 없으면 바라보는 쪽으로
    const m = u.mir, a = m.a, n = Math.min(a.max, m.n); u.mir = null; this.ev.push(['Me', u.id, n]); if (!n) return; const d = m.got * a.back / n;
    for (let k = 0; k < n; k++) this.later.push({ at: this.t + k * a.gap - 1e-6, f: () => { if (u.dead) return; const T = this.aim(u, a.shot, true), an = T ? Math.atan2(T[1] - u.y, T[0] - u.x) : u.ang; u.ang = an; u.seen = this.t; this.bullet(u, a.shot, u.x + Math.cos(an) * 0.5, u.y + Math.sin(an) * 0.5, an, true).dmg = d; } });
  }
  hammer(u, a, vx, vy, len, sup) { const c = vx / len, s = vy / len, at = a.at * u.s.rng; this.swing(u, a, (o, ex) => Math.hypot(o.x - u.x - c * at, o.y - u.y - s * at) < a.r + ex, u, sup); }
  swing(u, a, on, from, sup) {
    const n = this.dmgOf(u, a), md = u.mode; u.cool = Math.max(u.cool, this.t + a.wait + (a.rest || 0.15));
    this.later.push({ at: this.t + a.wait - 1e-6, f: () => {
      if (u.dead || u.mode !== md || u.fx.stun > this.t) return;
      let got = 0; for (const o of this.foes(u.team)) if (on(o, 0.35) && this.los(from, o)) { got++; this.strike(o, n, u, a, sup, o.x - u.x, o.y - u.y); } if (a.after) a.after(got);
      for (const i of [...this.boxes.keys()]) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }; if (on(o, 0.5)) this.hitBox(o.x, o.y, n, u); }
      if (this.safes) { const z = this.safes[1 - u.team]; if (on(z, 1.2)) this.hitSafe(z, n, u); }
    } });
  }

  // ----- 매그네스: 전자기파로 붙잡아 띄우고 던지기, 고철 덩어리, 분쇄 자기장, 무기 조종 -----
  // u.grip = 지금 띄워 둔 것 { k: wall 벽돌 · steel 철제 벽(던지고 나면 제자리로 돌아와요) · shot 쇠 총알 · foe 상대, until 놓치는 때 }
  scrapNear(u, r) { let b = null, bd = r; for (let j = Math.floor(u.y - r); j <= u.y + r; j++) for (let i = Math.floor(u.x - r); i <= u.x + r; i++) { const c = this.g[j] && this.g[j][i]; if (c !== '#' && c !== 'M') continue; const o = { x: i + 0.5, y: j + 0.5 }, d = dist(o, u) - (c === 'M' ? 1 : 0); if (d < bd && this.los(u, { x: o.x + (u.x - o.x) * 0.9 / Math.max(1, dist(o, u)), y: o.y + (u.y - o.y) * 0.9 / Math.max(1, dist(o, u)) })) { bd = d; b = o; } } return b; }
  hold_(u, q, ...ev) { u.grip = { ...q, t0: this.t }; this.ev.push(['gG', u.id, q.k, ...ev]); }
  gripWall(u, a, x, y) { // 벽 한 칸을 뽑아 띄워요
    const i = Math.floor(x), j = Math.floor(y), c = this.g[j][i]; if (u.dead || u.grip) return; this.g[j][i] = '.'; this.fields.clear(); this.ev.push(c === 'M' ? ['W', i, j, '.'] : ['w', i, j]); this.hold_(u, { k: c === 'M' ? 'steel' : 'wall', i, j, until: this.t + a.grab.hold }, i + 0.5, j + 0.5);
  }
  lobAt(v) { const l = v.lob, k = Math.min(1, Math.max(0, (this.t - l.t0) / (v.at - l.t0 || 1))); return { x: l.x0 + (l.x - l.x0) * k, y: l.y0 + (l.y - l.y0) * k }; } // 던진 것이 지금 날고 있는 자리
  gripShots(u, s) { // 날아오는 쇠 총알, 전기, 폭탄. 둘레에 있는 것까지 한꺼번에 붙잡아요
    const fe = (q) => q.a.fe && q.u.team !== u.team, near = [...this.shots.values()].filter((q) => fe(q) && dist(q, s) < 1), B = this.later.filter((v) => v.lob && v.lob.a && v.lob.a.fe && v.lob.u.team !== u.team && v.at > this.t).map((v) => ({ v, a: v.lob.a, ...this.lobAt(v) })), bomb = B.filter((q) => dist(q, s) < 1.1), one = near[0] || bomb[0]; if (!one) return false; let n = 0; const L = [...this.shots.values()].filter((q) => fe(q) && dist(q, s) < 1.8), M = B.filter((q) => dist(q, s) < 1.8);
    for (const q of M) { const l = q.v.lob; n += this.dmgOf(l.u, l.a); this.ev.push(['gl', l.u.id, f2(l.x), f2(l.y)]); } if (M.length) { const S = new Set(M.map((q) => q.v)); this.later = this.later.filter((v) => !S.has(v)); }
    for (const q of L) { n += q.dmg + (q.a.blast ? this.dmgOf(q.u, q.a.blast) : 0); this.shots.delete(q.id); this.ev.push(['x', q.id]); } this.hold_(u, { k: 'shot', raw: n, until: this.t + s.a.grab.hold }, f2(one.x), f2(one.y), L.length + M.length, one.a.mk === 21 ? 1 : one.a.fe > 1 ? one.a.fe : 0); return true;
  }
  gripFoe(u, a, o) {
    const T = a.grab.lift, til = this.t + T; o.fx.stun = Math.max(o.fx.stun || 0, til); o.q = o.dash = o.spin = o.hose = o.pound = null; o.kx = o.ky = 0; if (this.ball && this.ball.own === o.id) this.ball.own = -1; this.hold_(u, { k: 'foe', o, til, until: til - 0.05 }, o.id, T);
  }
  ungrip(u) { // 놓쳤거나 쓰러졌을 때
    const q = u.grip; if (!q) return; u.grip = null; this.ev.push(['gD', u.id]); if (q.k === 'steel') this.regrow(q); if (q.k === 'foe' && !q.o.dead) { if (q.o.fx.stun === q.til) q.o.fx.stun = this.t; q.o.ironT = this.t + 1.5; }
  }
  regrow(q) { // 철제 벽은 안 부서져요. 자리가 비면 제자리로 돌아와요
    if (this.razed > q.t0) return; const x = q.i + 0.5, y = q.j + 0.5, by = (o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < 0.95;
    if (this.g[q.j][q.i] === '^' || this.u.some((o) => !o.dead && by(o)) || [...this.items.values(), ...this.turs.values(), ...(this.ball ? [this.ball] : [])].some(by)) { this.later.push({ at: this.t + 0.4, f: () => this.regrow(q) }); return; } this.g[q.j][q.i] = 'M'; this.fields.clear(); this.ev.push(['W', q.i, q.j, 'M']);
  }
  hurlGrip(u, vx, vy, auto) { // 띄워 둔 것을 던져요. 총알은 안 써요
    if (u.cool > this.t) return false; const q = u.grip, a = u.d.atk.grab, t = this.t; let len = Math.hypot(vx, vy);
    if (auto || len < 0.05) { const T = this.aim(u, { k: 'lob', range: a.range, t: a.fly }, false); if (T) { vx = T[0] - u.x; vy = T[1] - u.y; len = Math.hypot(vx, vy); if (q.k === 'foe' && Math.hypot(T[0] - q.o.x, T[1] - q.o.y) < 1.2) { const o = this.foes(u.team).filter((v) => v !== q.o && dist(v, u) < a.range).sort((m, n) => dist(m, u) - dist(n, u))[0]; if (o) { vx = o.x - u.x; vy = o.y - u.y; } len = a.range; const l = Math.hypot(vx, vy) || 1; if (!o) { vx = vx / l * len; vy = vy / l * len; } else len = l; } } else { vx = Math.cos(u.ang); vy = Math.sin(u.ang); len = 1; vx *= a.range * 0.7; vy *= a.range * 0.7; len *= a.range * 0.7; } }
    len = len || 1; const L = Math.min(len, a.range), dx = vx / len, dy = vy / len, rd = this.rd; let x = Math.max(1, Math.min(this.W - 1, u.x + dx * L)), y = Math.max(1, Math.min(this.H - 1, u.y + dy * L)); u.grip = null; u.cool = t + 0.4; u.ang = Math.atan2(dy, dx); u.seen = u.last = t; u.fx.hide = 0; this.ev.push(['s', u.id, 'hurl', f2(u.ang)]);
    if (q.k === 'foe') {
      const o = q.o; if (o.dead) { this.ev.push(['gD', u.id]); return true; } let k = 0; const x1 = x, y1 = y; for (; k < 1; k += 0.05) { x = x1 + (o.x - x1) * k; y = y1 + (o.y - y1) * k; if (P.free(this.g, x, y, o.swim)) break; } if (k >= 1) { x = o.x; y = o.y; }
      o.fx.stun = o.fx.safe = t + a.fly; o.air = true; o.ironT = t + a.fly + 1.5; this.ev.push(['gT', u.id, 'foe', f2(x), f2(y), a.fly, a.r, o.id], ['j', o.id, f2(x), f2(y), a.fly]);
      this.later.push({ at: t + a.fly - 1e-6, f: () => { o.air = false; if (o.dead || this.rd !== rd) return; o.x = x; o.y = y; o.fx.safe = 0; if (!P.free(this.g, x, y, o.swim)) this.unstick(o); this.ev.push(['gB', u.id, f2(x), f2(y), a.r, 'foe']); this.strike(o, a.body * this.powOf(u), u, {}, false, 0, 0); for (const v of this.foes(u.team)) if (v !== o && dist(v, o) < a.r + 0.3) this.strike(v, a.near * this.powOf(u), u, { knock: 0.7 }, false, v.x - x, v.y - y); if (this.safes) { const z = this.safes[1 - u.team]; if (dist(z, { x, y }) < a.r + 1.2) this.hitSafe(z, a.near * this.powOf(u), u); } } });
      return true;
    }
    const dmg = q.k === 'steel' ? a.steel : q.k === 'wall' ? a.slab : Math.max(a.low, q.raw * a.back / this.powOf(u)); this.ev.push(['gT', u.id, q.k, f2(x), f2(y), a.fly, a.r]);
    if (q.k === 'steel') this.later.push({ at: t + a.fly + 1, f: () => this.regrow(q) }); this.later.push({ at: t + a.fly - 1e-6, lob: { u, x, y, x0: u.x, y0: u.y, t0: t }, f: () => { if (this.rd !== rd) return; this.ev.push(['gB', u.id, f2(x), f2(y), a.r, q.k]); this.boom(u, { dmg, r: a.r, knock: 0.8, brk: q.k === 'steel' ? 1 : 0 }, x, y, false); } }); return true;
  }
  crush(u, o, c) { // 세 번 짓눌러요(피해도 세 번으로 나눠서). 다 우그러진 다음 c.s초까지 공격을 못 해요. 그동안은 다시 우그러지지 않아요
    const t = this.t, rd = this.rd, key = t + c.wait + c.s; o.fx.crum = o.fx.jam = key; o.q = o.spin = o.hose = o.pound = o.dash = null; this.ev.push(['gK', o.id, u.id, c.wait, c.s]);
    for (const [at, part] of c.hits) this.later.push({ at: t + at - 1e-6, f: () => { if (this.rd === rd && !o.dead && o.fx.crum === key) this.strike(o, c.dmg * part * this.powOf(u), u, {}, false, 0, 0); } });
  }
  scrap(u, a, vx, vy) { // 고철을 모아서 커다랗게 뭉친 다음 쏴요
    const an = Math.atan2(vy, vx), rd = this.rd; u.cool = this.t + a.wait + 0.2; this.ev.push(['gS', u.id, f2(an), a.wait, f2(a.r)]);
    this.later.push({ at: this.t + a.wait - 1e-6, f: () => { if (u.dead || this.rd !== rd) return; u.ang = an; u.seen = this.t; this.bullet(u, a, u.x + Math.cos(an) * 0.7, u.y + Math.sin(an) * 0.7, an, true); } });
  }
  shatter(o) { // 보호막이라면 무엇이든 바로 깨져요
    const F = o.fx, t = this.t, on = o.sh > 0 || F.shield > t || F.ward > t || F.veil > t || o.orbN > 0 || o.mir || o.hex; if (!on) return; o.sh = o.orbN = 0; o.sap = o.mir = null; F.shield = F.ward = F.veil = 0; if (o.hex) { o.hex = null; this.hexed = this.u.some((v) => v.hex); this.ev.push(['hr', o.id]); } this.ev.push(['gX', o.id]);
  }
  roll(s) { // 굴러가는 고철 덩어리: 벽과 풀숲을 부수고 상자도 때려요
    this.smash(s.x, s.y, s.r * 0.75); for (const i of [...this.boxes.keys()]) { const x = i % this.W + 0.5, y = Math.floor(i / this.W) + 0.5; if (!s.hit.has('b' + i) && Math.hypot(x - s.x, y - s.y) < s.r + 0.3) { s.hit.add('b' + i); this.hitBox(x, y, s.dmg, s.u); } }
  }
  grind(q) { // 분쇄 자기장: 범위 안에 있거나 들어오는 상대 공격을 그 자리에 멈추고, q.shred초부터 하나씩 갈아서 없애요
    const t = this.t, { u, a } = q; if (t < q.t0 + a.s && !u.dead) {
      for (const s of [...this.shots.values()]) if (s.u.team !== u.team && dist(s, u) < a.r) { this.shots.delete(s.id); q.L.push([s.id, t]); this.ev.push(['gF', u.id, s.id, f2(s.x), f2(s.y)]); }
      if (this.later.some((v) => v.lob)) this.later = this.later.filter((v) => { // 던진 것은 지금 날고 있는 자리로 따져요
        const l = v.lob; if (!l || l.u.team === u.team || v.at <= t) return true; const at = this.lobAt(v); if (dist(at, u) > a.r) return true;
        const id = this.ids++; q.L.push([id, t]); this.ev.push(['gF', u.id, id, f2(at.x), f2(at.y), l.u.id, f2(l.x), f2(l.y)]); return false;
      });
    }
    if (t >= q.t0 + a.shred - 1e-6) for (let n = Math.ceil(q.L.length / 6); n > 0 && q.L.length && t - q.L[0][1] > 0.09; n--) this.ev.push(['gz', u.id, q.L.shift()[0]]);
    return t < q.t0 + a.s || q.L.length > 0;
  }
  puppet(u, a) { // 쇠 무기를 든 상대를 조종해요. 조종하는 동안 그 상대는 우리 편처럼 자기 편을 공격해요
    const L = this.foes(u.team).filter((o) => !o.tur && !o.big && !o.pup && this.bare(o) && o.d.metal && o.d.metal.arm && dist(o, u) < a.r + 0.3); if (!L.length) return false; const T = u.team;
    const rd = this.rd; this.later.push({ at: this.t + a.wait - 1e-6, f: () => { if (this.rd !== rd) return; const M = L.filter((o) => !o.dead && !o.pup && o.team !== T); if (!M.length) return;
      for (const o of M) { // px: 그 상대와 똑같지만 편만 우리 편인 겉모습. 공격은 모두 이걸로 해요
        const px = new Proxy(o, { get: (t, k) => (k === 'team' ? T : k === 'px' ? true : k === 'master' ? u : t[k]) }); o.pup = { px, until: this.t + a.s }; o.q = o.dash = o.spin = o.hose = o.pound = o.nova = null; o.fx.hide = 0; o.ammo = Math.max(o.ammo, Math.min(2, this.mag(o)));
      }
      this.ev.push(['gP', u.id, a.s, ...M.map((o) => o.id)]); } }); this.ev.push(['gU', u.id, a.r]); return true;
  }
  stepPuppet(o) { // 가장 가까운 자기 편에게 걸어가서 공격해요
    const p = o.pup, t = this.t; if (t >= p.until || o.dead) { o.pup = null; o.dx = o.dy = 0; return o; } if (o.inq && o.inq.length) { o.seq = o.inq[o.inq.length - 1].n; o.inq.length = 0; } o.seen = t; o.dx = o.dy = 0;
    const T = this.u.filter((v) => v !== o && v.team === o.team && !v.dead && !this.boxed(v)).sort((a, b) => dist(a, o) - dist(b, o))[0]; if (!T || o.fx.stun > t) return p.px;
    const a0 = this.atkOf(o), a = a0.k === 'fist' ? this.nextFist(o, a0) : a0, d = dist(T, o), rg = a.range * o.s.rng, see = this.los(o, T); if (d > rg * 0.7 || !see) this.steer(o, this.walkTo(o, T.x, T.y)); if (see && d < rg && o.ammo >= 1) this.fire(p.px, T.x - o.x, T.y - o.y, false); return p.px;
  }

  // ----- 천년나무 쿠키: 벽에 튕기는 뿌리, 천 겹의 맥, 다섯 힘의 숨결, 천년의 고목 -----
  roots(u, a, vx, vy) { // 뿌리마다 따로 뻗고 따로 튕겨요. 화면에도 같은 길을 보내요 (길 계산은 popmap.js의 rootLines)
    const S = u.s.st, L = P.rootLines((x, y) => this.wall(x, y), u.x, u.y, Math.atan2(vy, vx), a, a.n + (S.roots || 0), a.range * u.s.rng);
    for (const q of L) { q.hit = new Set(); q.box = q.bump.filter((b) => this.cell(b[1], b[2]) === 'x'); }
    this.roots_.push({ u, a, L, t0: this.t, n: this.dmgOf(u, a), heal: a.heal * u.s.dmg, hit: S.rslow ? { slow: S.rslow } : {}, d: 0 }); this.ev.push(['nr', u.id, L.map((q) => q.P.map(([x, y]) => [f2(x), f2(y)]))]);
  }
  onRoot(q, o, a, b, r) { // 뿌리의 a~b 구간에서 r칸 안에 있나
    for (let i = 1; i < q.P.length; i++) { const s0 = Math.max(a, q.at[i - 1]), s1 = Math.min(b, q.at[i]), l = q.at[i] - q.at[i - 1]; if (s1 < s0 || !l) continue; const [x, y] = q.P[i - 1], ux = (q.P[i][0] - x) / l, uy = (q.P[i][1] - y) / l, k = Math.max(s0 - q.at[i - 1], Math.min(s1 - q.at[i - 1], (o.x - x) * ux + (o.y - y) * uy)); if (Math.hypot(x + ux * k - o.x, y + uy * k - o.y) < r) return [ux, uy]; } return null;
  }
  stepRoots() {
    const t = this.t, tick = t >= (this.rootT || 0), best = new Map(); if (tick) this.rootT = t + 0.5; this.roots_ = this.roots_.filter((q) => t < q.t0 + q.a.life - 0.4);
    for (const R of this.roots_) {
      const a = R.a, u = R.u, w = t - R.t0, d = a.sp * (w + 0.075 * Math.sin(w * 8)), w2 = a.w / 2; // 그림이 자라는 식과 같아요
      for (const q of R.L) {
        if (R.d < q.T) {
          for (const o of this.foes(u.team)) { if (q.hit.has(o)) continue; const v = this.onRoot(q, o, Math.max(0, R.d - 0.5), Math.min(d, q.T), w2 + (o.rad || 0.4)); if (v) { q.hit.add(o); this.strike(o, R.n, u, R.hit, false, v[0], v[1]); this.ev.push(['nk', u.id, f2(o.x), f2(o.y)]); } }
          for (const b of q.box) if (b[0] <= d && b[0] >= 0) { this.hitBox(b[1], b[2], R.n, u); b[0] = -1; }
          if (this.safes) { const z = this.safes[1 - u.team]; if (!q.hit.has('z') && this.onRoot(q, z, 0, Math.min(d, q.T), 1.4)) { q.hit.add('z'); this.hitSafe(z, R.n, u); } }
        }
        if (tick) for (const o of this.u) if (o.team === u.team && !o.dead && o.hp < o.max && (best.get(o) || 0) < R.heal && this.onRoot(q, o, 0, Math.min(d, q.T), w2 + a.near)) best.set(o, R.heal);
      }
      R.d = Math.max(R.d, d);
    }
    if (best.size) { for (const [o, n] of best) this.heal(o, n / 2); this.ev.push(['na', ...[...best.keys()].map((o) => o.id)]); } // 뿌리가 겹쳐 있어도 한 번만 회복돼요
  }
  vein(u, a) { // 천 겹의 맥: 쓴 자리에서 에너지파가 잇달아 퍼져요
    const x = u.x, y = u.y, rd = this.rd, n = a.waves + (u.fx.hyp > this.t ? 1 : 0), S = u.s.st.sap; this.ev.push(['vw', u.id, f2(x), f2(y), f2(a.r), n]);
    for (let k = 0; k < n; k++) this.later.push({ at: this.t + a.wait + k * a.gap - 1e-6, f: () => { if (this.rd === rd) this.boom(u, a, x, y, true); } });
    if (S) { const ids = []; for (const o of this.u) if (o.team === u.team && !o.dead && !this.boxed(o) && dist(o, u) < a.r + 0.3) { const b = o.sap ? o.sap.base : o.sh; o.sap = { base: Math.min(b, o.sh), until: this.t + S.s }; o.sh = o.sap.base + Math.round(S.n * u.s.dmg); ids.push(o.id); } this.ev.push(['np', S.s, ...ids]); }
  }
  stepSap(u) { const q = u.sap; if (u.sh <= 0) { u.sap = null; this.ev.push(['nx', u.id]); } else if (this.t >= q.until) { u.sap = null; u.sh = Math.min(u.sh, q.base); } }
  breath(u, a, vx, vy) { // 다섯 힘이 차례로 맞아요: 꿈, 바다, 불, 바람, 얼음. 몸을 따라 움직이지만 방향은 그대로예요
    const an = Math.atan2(vy, vx), c = Math.cos(an), s = Math.sin(an), h = a.w / 2, on = (o, ex) => { const x = o.x - u.x, y = o.y - u.y, f = x * c + y * s; return f > -0.3 && f < a.range + ex && Math.abs(y * c - x * s) < h + ex; };
    u.ang = an; u.q = null; u.cool = this.t + a.fire + a.n * a.gap; u.seen = this.t + 0.2; u.fx.hide = 0; this.ev.push(['nb', u.id, f2(an)]);
    for (let k = 0; k < a.n; k++) this.later.push({ at: this.t + a.fire + 0.05 + k * a.gap - 1e-6, f: () => {
      if (u.dead) return; u.ang = an; u.seen = this.t; const n = this.dmgOf(u, a), l = [];
      for (const o of this.foes(u.team)) if (on(o, 0.35)) { l.push(f2(o.x), f2(o.y)); this.strike(o, n, u, k === a.n - 1 ? { slow: a.slow } : {}, true, 0, 0); }
      for (const i of [...this.boxes.keys()]) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }; if (on(o, 0.4)) this.hitBox(o.x, o.y, n, u); }
      if (this.safes) { const z = this.safes[1 - u.team]; if (on(z, 1.2)) { l.push(f2(z.x), f2(z.y)); this.hitSafe(z, n, u); } } if (l.length) this.ev.push(['ni', u.id, k, ...l]);
    } });
  }
  tree(u, a, vx, vy, far) {
    for (const o of [...this.turs.values()]) if (o.u === u) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0]); } let L = far; while (L > 0 && !P.free(this.g, u.x + vx * L, u.y + vy * L)) L -= 0.1; const m = Math.round(a.hp * u.s.dmg), x = u.x + vx * Math.max(0, L), y = u.y + vy * Math.max(0, L), o = { tur: true, id: this.ids++, u, a, team: u.team, x, y, rad: 0.6, hp: m, max: m, at: this.t + 0.5, until: this.t + a.s };
    u.seen = this.t; this.turs.set(o.id, o); this.ev.push(['t', o.id, u.id, f2(x), f2(y), m]);
  }
  lean(u, n) { for (const o of this.turs.values()) if (o.a.k === 'tree' && o.team === u.team && dist(o, u) < o.a.range && o.hp > 0) { const q = Math.min(o.hp, n * o.a.take); o.hp -= q; this.ev.push(['T', o.id, Math.round(o.hp)]); if (o.hp <= 0) this.turs.delete(o.id); return n - q; } return n; } // 고목이 둘레의 우리 편 대신 맞아 줘요

  // ----- 가젯 · 하이퍼차지 -----
  gadget(u, vx = 0, vy = 0) {
    if (u.pup) return false; const t = this.t; if (u.dead || this.wait > 0 || this.over || u.kit.g < 0 || u.gadT > t || u.fx.stun > t || u.dash || u.spin || u.air || u.tide || u.ice || u.nova || u.rz || u.hold > t) return false;
    const a = u.d.gad[u.kit.g], k = u.s.dmg, to = Math.min(P.CAST, Math.hypot(vx, vy)); let len = Math.hypot(vx, vy); if (u.fx.root > t && (a.k === 'gdash' || a.k === 'bdash' || a.k === 'seize' || a.k === 'sling' || a.k === 'shift' || a.k === 'vault')) return false;
    if (a.aim && len < 0.05) { const T = this.aim(u, { range: a.range, sp: a.sp }, true); if (T) { vx = T[0] - u.x; vy = T[1] - u.y; len = Math.hypot(vx, vy); } } const far = len < 0.05 ? (a.range || 0) * 0.6 : Math.min(len, a.range || 0); // 조준하지 않으면 가까운 상대에게
    if (len < 0.05) { vx = Math.cos(u.ang); vy = Math.sin(u.ang); len = 1; } vx /= len; vy /= len;
    if (a.k === 'heal') { if (u.hp >= u.max || u.ammo < (a.ammo || 0)) return false; u.ammo -= a.ammo || 0; this.heal(u, a.n * k); } else if (a.k === 'reload') { if (u.ammo >= this.mag(u)) return false; u.ammo = this.mag(u); } else if (a.k === 'shield') { u.fx.shield = t + a.s; u.fx.shieldN = a.n; } else if (a.k === 'speed') { u.fx.spd = t + a.s; u.fx.spdN = a.spd; } else if (a.k === 'power') { u.fx.pow = t + a.s; u.fx.powN = a.m; } else if (a.k === 'hide') { u.fx.hide = t + a.s; u.seen = -9; } else if (a.k === 'zone') { const d = to < 0.05 ? 0 : to, x = Math.max(1, Math.min(this.W - 1, u.x + vx * d)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * d)); this.zones.push({ x, y, r: a.r, u, sup: true, until: t + a.s, at: t + 0.5, dps: a.dps, slow: a.slow }); this.ev.push(['a', u.id, f2(x), f2(y), a.r, a.s]); } else if (a.k === 'claws') { u.fx.claws = u.fx.spd = t + a.s; u.fx.spdN = a.spd; } else if (a.k === 'ghost') u.fx.ghost = t + a.s; else if (a.k === 'ring' && a.ammo) { if (u.ammo < a.ammo) return false; u.ammo -= a.ammo; u.q = null; this.later.push({ at: t + a.wait, f: () => { if (u.dead) return; this.ev.push(['o', u.id, a.r]); this.boom(u, a, u.x, u.y, true); } }); } else if (a.k === 'ring') { this.ev.push(['o', u.id, a.r]); this.boom(u, a, u.x, u.y, true); } else if (a.k === 'pull') this.pull(u, { r: a.r, dmg: 200 });
    else if (a.k === 'shift') { if (!this.shift(u, a, vx, vy)) return false; } else if (a.k === 'stance') this.stance(u, a); else if (a.k === 'vault') this.vault(u, a, vx, vy); else if (a.k === 'trap') this.trap(u, a, vx, vy);
    else if (a.k === 'gdash') { let L = a.range; while (L > 0.3 && !P.free(this.g, u.x + vx * L, u.y + vy * L, u.swim)) L -= 0.1; if (L <= 0.3) return false; u.q = null; u.ang = Math.atan2(vy, vx); u.dash = { a, x: vx, y: vy, left: L, hit: new Set(), ghost: [u.x + vx * L, u.y + vy * L] }; } // 내릴 자리가 있으면 벽도 지나가요
    else if (a.k === 'bind') { u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.bullet(u, a, u.x + vx * 0.45, u.y + vy * 0.45, u.ang, true); }
    else if (a.k === 'typhoon') { const x = Math.max(1, Math.min(this.W - 1, u.x + vx * far)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * far)); u.ang = Math.atan2(vy, vx); this.zones.push({ x, y, r: a.r, u, sup: true, until: t + a.s, at: t + 0.5, dps: a.dps, slow: a.slow, pull: a.pull }); this.ev.push(['ty', u.id, f2(x), f2(y), a.r, a.s]); }
    else if (a.k === 'arrow') { u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; const an = u.ang; this.later.push({ at: t + a.wait - 1e-6, f: () => { if (!u.dead) this.bullet(u, a, u.x + vx * 0.45, u.y + vy * 0.45, an, true); } }); } // 활을 당겼다가 놓을 때 나가요
    else if (a.k === 'blood') this.sipBlood(u, a);
    else if (a.k === 'hush') this.hush(u, a);
    else if (a.k === 'breath') this.breath(u, a, vx, vy);
    else if (a.k === 'tree') { u.ang = Math.atan2(vy, vx); this.tree(u, a, vx, vy, to < 0.05 || u.bot ? 1.5 : to); }
    else if (a.k === 'inkfall') { const x = Math.max(1, Math.min(this.W - 1, u.x + vx * far)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * far)); u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.inkfall(u, a, x, y); }
    else if (a.k === 'spirits') { const an = Math.atan2(vy, vx); u.ang = an; u.seen = t; u.fx.hide = 0; for (let q = 0; q < a.n; q++) { const w = an + (q - (a.n - 1) / 2) * 0.5; this.bullet(u, a, u.x + Math.cos(w) * 0.5, u.y + Math.sin(w) * 0.5, w, true); } }
    else if (a.k === 'gravity') { const x = Math.max(1, Math.min(this.W - 1, u.x + vx * far)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * far)); u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.ev.push(['go', u.id, f2(u.x), f2(u.y), f2(x), f2(y)]); this.later.push({ at: t + a.fly - 1e-6, f: () => this.zones.push({ x, y, r: a.r, u, sup: true, until: this.t + a.s, at: this.t + 0.5, dps: a.dps, pull: a.pull }) }); }
    else if (a.k === 'orbit') { u.fx.ward = u.fx.veil = t + a.s; u.fx.orb = a; u.burn = u.shock = u.dust = null; }
    else if (a.k === 'ward') { u.fx.ward = t + a.s; u.burn = u.shock = null; }
    else if (a.k === 'freeze') this.freeze(u, a); else if (a.k === 'haze') this.haze(u, a); else if (a.k === 'steam') { u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.steam(u, a, u.x + vx * far, u.y + vy * far); } else if (a.k === 'icewall') this.icewall(u, a, vx, vy);
    else if (a.k === 'lift') { if (!this.lift(u, a)) return false; }
    else if (a.k === 'sling') { if (!this.sling(u, vx, vy, Math.min(len, a.range), a.range)) return false; } else if (a.k === 'flurry') this.flurry(u, a, vx, vy);
    else if (a.k === 'bdash') { u.q = null; u.ang = Math.atan2(vy, vx); u.dash = { a, x: vx, y: vy, left: a.range, hit: new Set() }; }
    else if (a.k === 'seize') { u.q = u.pound = null; u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; u.dash = { a, x: vx, y: vy, left: a.range, hit: new Set() }; this.ev.push(['ch', u.id, f2(u.x), f2(u.y), f2(u.ang), this.rush(u, a, vx, vy)]); }
    else if (a.k === 'toss') { u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.bullet(u, a, u.x + vx * 0.45, u.y + vy * 0.45, u.ang, true); }
    else if (a.k === 'snare') this.snare(u, a, vx, vy, far); else if (a.k === 'bombs') u.fx.bombs = t + a.s;
    else if (a.k === 'brand') { if (!this.brand(u, a)) return false; }
    else if (a.k === 'hurl') this.hurl(u, a, vx, vy, far);
    else if (a.k === 'fan') { u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.ev.push(['tb', u.id, f2(u.ang)]); this.arc(u, a, vx, vy, 1, true); }
    else if (a.k === 'cloud') { const x = Math.max(1, Math.min(this.W - 1, u.x + vx * far)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * far)); u.ang = Math.atan2(vy, vx); u.seen = t; u.fx.hide = 0; this.zones.push({ x, y, r: a.r, u, sup: true, until: t + a.s + 0.01, at: t + 0.5, dps: a.dps, slow: a.slow }); this.ev.push(['tc', u.id, f2(x), f2(y), a.r, a.s]); }
    else if (a.k === 'gate') { u.ang = Math.atan2(vy, vx); if (!this.gate(u, a, vx, vy, far)) return false; u.seen = t; }
    else if (a.k === 'mirror') { u.mir = { a, until: t + a.s, got: 0, n: 0 }; u.seen = t; this.ev.push(['Ms', u.id, a.s]); }
    else if (a.k === 'grind') { u.seen = t; this.ev.push(['gR', u.id, a.r, a.s]); const q = { u, a, t0: t, L: [] }; this.mills.push(q); this.grind(q); } else if (a.k === 'puppet') { if (!this.puppet(u, a)) return false; u.seen = t; }
    else if (a.k === 'swap') this.swap(u, a); else if (a.k === 'drone') { u.seen = t; this.suit(u, a, 'd', u.ang + 2); }
    let w = null; if (a.k === 'gdash') for (let q = 0.2; q < u.dash.left && !w; q += 0.2) if (P.solid((this.g[Math.floor(u.y + vy * q)] || [])[Math.floor(u.x + vx * q)])) w = [f2(u.x + vx * q), f2(u.y + vy * q)]; // 처음 뚫는 벽
    u.gadT = t + P.GADCD; this.ev.push(['D', u.id, ...(w || [])]); return true;
  }
  hyper(u) { if (u.pup || u.dead || this.boxed(u) || this.wait > 0 || this.over || !u.kit.h || u.hyp < 1) return false; u.hyp = 0; u.fx.hyp = this.t + P.HYPT; if (u.d.hyp) { u.fox = true; this.remax(u); u.hp += u.d.hyp.hp; } this.ev.push(['Y', u.id]); return true; }

  // ----- 죽순: 네모난 자리에서 계속 돋아나요. 돋은 자리는 벽이 돼요 -----
  grove(u, a, vx, vy) { if (u.berry) a = { ...a, t: Math.round((a.t + u.berry * u.s.st.berry.t) * 10) / 10 }; const an = Math.atan2(vy, vx), q = { u, a, an, x: u.x, y: u.y, n: 0, at: this.t + (a.fast ? 0.15 : 0.2), gat: this.t + (a.fast ? 0.05 : 0.2), until: this.t + a.t, cells: [] }; this.groves.push(q); this.ev.push(['v', u.id, f2(u.x), f2(u.y), f2(an), a.range, a.w, a.t, ...(a.fast ? [1] : [])]); }
  inGrove(q, x, y, ex = 0) { const dx = x - q.x, dy = y - q.y, f = dx * Math.cos(q.an) + dy * Math.sin(q.an), s = -dx * Math.sin(q.an) + dy * Math.cos(q.an); return f > 0.3 - ex && f < q.a.range + ex && Math.abs(s) < q.a.w / 2 + ex; }
  stepGroves() {
    for (const q of this.groves) {
      if (this.t >= q.until) { for (const [x, y, c] of q.cells) if (this.g[y][x] === '^') { this.g[y][x] = c; this.ev.push(['W', x, y, c]); } this.fields.clear(); q.end = true; continue; }
      if (this.t >= q.at) { q.at += q.a.fast ? 0.3 : 0.5; const n = this.dmgOf(q.u, q.a);
      for (const o of this.foes(q.u.team)) if (this.inGrove(q, o.x, o.y, 0.3)) this.strike(o, n, q.u, { gr: 1, slow: q.u.s.st.gslow }, true, 0, 0);
      for (const i of [...this.boxes.keys()]) { const x = i % this.W + 0.5, y = Math.floor(i / this.W) + 0.5; if (this.inGrove(q, x, y, 0.3)) this.hitBox(x, y, n, q.u); }
      if (this.safes) { const z = this.safes[1 - q.u.team]; if (this.inGrove(q, z.x, z.y, 1)) this.hitSafe(z, n, q.u); } }
      if (this.t < q.gat) continue; q.gat += q.a.fast ? 0.05 : 0.5;
      const can = [], R2 = Math.ceil(q.a.range + 2), near = (x, y) => this.u.some((o) => !o.dead && Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < 1.15) || [...this.items.values(), ...(this.ball ? [this.ball] : [])].some((o) => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < 0.9); // 사람이 끼지 않게 비켜서 돋아요
      for (let y = Math.max(0, Math.floor(q.y) - R2); y < Math.min(this.H, q.y + R2); y++) for (let x = Math.max(0, Math.floor(q.x) - R2); x < Math.min(this.W, q.x + R2); x++) if (['.', '"'].includes(this.g[y][x]) && this.inGrove(q, x + 0.5, y + 0.5) && !near(x + 0.5, y + 0.5)) can.push([x, y]);
      for (let k = 0; k < (q.a.fast ? 8 : 2) && can.length && q.cells.length < q.a.range * q.a.w * 0.45; k++) { const [x, y] = can.splice(Math.floor(this.rnd() * can.length), 1)[0]; q.cells.push([x, y, this.g[y][x]]); this.g[y][x] = '^'; this.ev.push(['W', x, y, '^']); this.fields.clear(); }
    }
    this.groves = this.groves.filter((q) => !q.end);
  }
  // ----- 보라매: 화살이 차례로 바뀌어요 -----
  mag(u) { return u.d.mag || u.s.st.mag || 3; }
  // ----- 스톰브링어: 돌아오는 도끼, 둘레 번개와 폭풍, 번개 부채, 먹구름 -----
  thrown(u) { return !!u.axe && this.shots.has(u.axe); } // 도끼가 아직 날아다니는지
  storm(u, a) { const rd = this.rd; u.fx.morph = this.t + a.t; u.stA = a.atk; u.ammo = this.mag(u); this.ev.push(['tn', u.id, a.t, a.r, a.waves, a.wait, a.gap]); for (let k = 0; k < a.waves; k++) this.later.push({ at: this.t + a.wait + k * a.gap - 1e-6, f: () => { if (!u.dead && this.rd === rd) this.boom(u, a, u.x, u.y, true); } }); }
  zap(u, o, sup) { const z = u.s.st.zap; if (!z || !this.bare(o)) return; o.shock = { n: z.dmg * this.powOf(u) / z.n, left: z.n, at: this.t + P.LINK.gap, by: u, sup }; o.fx.slow = this.t + z.n * P.LINK.gap; o.fx.slowN = o.big ? Math.min(0.2, z.slow) : z.slow; }
  arrowOf(u, a) { const l = u.s.st.arrow ? [...a.arrows, u.s.st.arrow] : a.arrows, n = u.nock % l.length, q = u.fx.bombs > this.t ? a.arrows[2] : l[n]; return { ...a, ...q, arrows: null, last: n === l.length - 1 }; }
  quiver(u, a) { u.fx.inf = this.t + a.t; u.fx.infC = a.cool; u.ammo = this.mag(u); this.ev.push(['qv', u.id, a.t]); }
  snare(u, a, vx, vy, far) { u.ang = Math.atan2(vy, vx); u.seen = this.t; u.fx.hide = 0; this.bullet(u, { ...a, range: Math.max(1.2, far) }, u.x + vx * 0.45, u.y + vy * 0.45, u.ang, true); }
  // 화살이 멈춘 자리: 폭탄은 터지고, 자기장 화살은 꽂혀서 끌어당겨요
  stick(s) { const u = s.u, f = s.a.field, x = s.x - s.vx * 0.02, y = s.y - s.vy * 0.02; this.zones.push({ x, y, r: f.r, u, sup: true, until: this.t + f.s, at: this.t + 0.5, dps: f.dps, pull: f.pull }); this.ev.push(['mf', u.id, f2(x), f2(y), f.r, f.s, f2(Math.atan2(s.vy, s.vx))]); }
  shot(u, a, vx, vy, len, sup) {
    if (a.arrows) { const q = this.arrowOf(u, a), an = Math.atan2(vy, vx); u.nock++; const s = this.bullet(u, q, u.x + vx / len * 0.45, u.y + vy / len * 0.45, an, false); if (u.fx.inf > this.t) s.sup = true; /* 끝없는 화살통으로 쏜 화살은 필살기를 안 채워요 */ return; }
    const an = Math.atan2(vy, vx);
    u.q = { a, sup, n: a.burst || 1, at: this.t, ang: an }; this.burst(u);
  }
  burst(u) {
    const q = u.q, a = q.a; if (!q || this.t + 1e-6 < q.at) return;
    const n = a.n || 1, sp = (a.spread || 0) * Math.PI / 180;
    for (let k = 0; k < n; k++) { const an = q.ang + (n > 1 ? (k / (n - 1) - 0.5) * sp : (this.rnd() - 0.5) * sp); this.bullet(u, a, u.x + Math.cos(an) * 0.45, u.y + Math.sin(an) * 0.45, an, q.sup); }
    if (--q.n <= 0) u.q = null; else q.at = this.t + a.gap; u.seen = this.t;
  }
  bullet(u, a, x, y, an, sup, tur) {
    const range = a.range * (sup || tur ? 1 : u.s.rng), s = { id: this.ids++, u, a, sup, x, y, vx: Math.cos(an) * a.sp, vy: Math.sin(an) * a.sp, left: range, range, r: a.r || 0.2, dmg: tur ? a.dmg * u.s.dmg : this.dmgOf(u, a), third: !!a.link && u.combo === P.LINK.every, ghost: !sup && !tur && u.fx.ghost > this.t, hit: new Set(u.master ? [this.u[u.id]] : []), bn: a.bounce || 0, back: false, tick: 0 }; if (a.axe) { u.axe = s.id; const q = u.s.st.axe; s.v0 = a.sp; s.sp = a.sp * (q ? q.sp : 1); s.acc = q; s.dm0 = s.dmg; s.vx = Math.cos(an) * s.sp; s.vy = Math.sin(an) * s.sp; }
    this.shots.set(s.id, s); this.ev.push(['p', s.id, u.id, sup ? 1 : 0, f2(x), f2(y), f2(s.vx), f2(s.vy), f2(range / a.sp), s.r, ...(a.mk ? [a.mk] : a.root ? [2] : s.third || s.ghost ? [1] : [])]); return s;
  }
  aloft(o) { return !!o.air && !!o.rz && o.rz.k === 'vault'; } // 봉으로 떠 있는 동안에는 아무 공격도 안 맞아요
  foes(team) { return [...this.u.filter((o) => o.team !== team && !o.dead), ...[...this.turs.values()].filter((o) => o.team !== team)]; }
  strike(o, n, u, a, sup, fx, fy) { // 맞은 상대에게 피해와 효과
    if (this.aloft(o)) return;
    if (u.master && !o.tur && o.id === u.id) return; // 조종당하는 상대는 자기를 때리지 않아요
    if (!o.tur && o.arms) return this.parry(o); if (this.nerve(o, u)) return; if (!o.tur && (this.warded(o) || o.tide || o.ice || this.boxed(o))) return; // 파도나 얼음일 때는 피해도 효과도 없어요
    if (o.tur) { o.hp -= n; this.ev.push(['T', o.id, Math.max(0, Math.round(o.hp))]); if (o.hp <= 0) this.turs.delete(o.id); if (!sup) u.sup = Math.min(1, u.sup + n / u.d.need / 2 * u.s.sup); return; }
    const mk = !sup && this.lit(o) && o.moon.by === u ? o.moon : null, br = o.fx.brand > this.t && o.brandBy === u.id && !(o.fx.safe > this.t); this.hurt(o, n, u, { sup, gr: a.gr }); if (br) this.heal(u, o.brandN); if (mk && !o.dead && !o.hex && !(o.fx.safe > this.t)) this.sever(o, mk); if (o.dead || o.hex) return; if (a.curse && !(o.fx.safe > this.t)) { o.burn = { t: this.t + a.curse.t - 0.1, n: a.curse.dps * u.s.dmg, at: this.t + 0.5, by: u, sup }; o.fx.blind = this.t + a.curse.t; } if (o.big) { if (a.slow) { o.fx.slow = this.t + 1.5; o.fx.slowN = Math.min(0.2, a.slow); } if (a.burn) o.burn = { t: this.t + 2, n: a.burn * u.s.dmg / 2, at: this.t + 0.5, by: u }; if (a.hot) o.burn = { t: this.t + a.hot.t - 0.1, n: a.hot.dmg * u.s.dmg / a.hot.t, at: this.t + 0.5, by: u, sup }; return; } // 보스는 안 밀리고 안 멈춰요
    if (sup && u.s.st.mark) { o.fx.mark = this.t + 6; o.markBy = u.id; }
    if (a.fear && !(o.fx.safe > this.t)) { o.fx.fear = o.fx.slow = this.t + a.fear.t; o.fx.slowN = a.fear.slow; this.ev.push(['fr', o.id, a.fear.t]); } // 겁먹음: 느려지고 주는 피해가 줄어요
    if (a.ink && !(o.fx.safe > this.t)) { o.fx.slow = o.fx.lag = this.t + a.ink.t; o.fx.slowN = a.ink.slow; o.fx.lagN = a.ink.lag; } // 검은 기운: 느려지고 공격도 천천히 다시 차요
    if (a.emp && u.s.st.lag && !(o.fx.safe > this.t)) { o.fx.slow = this.t + u.s.st.lag.t; o.fx.slowN = u.s.st.lag.slow; this.ev.push(['gL', o.id, u.s.st.lag.t]); } if (a.slow) { o.fx.slow = this.t + (a.slowT || 1.5); o.fx.slowN = a.slow; if (a.mk === 13) this.ev.push(['bm', o.id]); } if (a.burn) o.burn = { t: this.t + 2, n: a.burn * u.s.dmg / 2, at: this.t + 0.5, by: u }; if (a.hot && !(o.fx.safe > this.t)) o.burn = { t: this.t + a.hot.t - 0.1, n: a.hot.dmg * u.s.dmg / a.hot.t, at: this.t + 0.5, by: u, sup }; if (a.stun) { o.fx.stun = this.t + a.stun; o.q = null; } if (a.root && !(o.fx.safe > this.t)) { o.fx.root = this.t + a.root; o.dash = null; o.kx = o.ky = 0; }
    if (a.knock) { const d = Math.hypot(fx, fy) || 1; o.kx = fx / d * a.knock * 6; o.ky = fy / d * a.knock * 6; if (this.ball && this.ball.own === o.id) this.ball.own = -1; }
  }
  stepShots() {
    if (this.mills.length) this.mills = this.mills.filter((q) => this.grind(q));
    const orbs = this.u.filter((o) => o.fx.veil > this.t && !o.dead), mirs = this.u.filter((o) => o.mir && !o.dead);
    for (const s of this.shots.values()) {
      const a = s.a, u = s.u; let end = false;
      if (s.acc) { const q = s.acc, v = Math.min(q.max, s.sp + q.acc * DT); s.vx *= v / s.sp; s.vy *= v / s.sp; s.sp = v; s.dmg = s.dm0 * (1 + q.dmg * Math.min(1, Math.max(0, (v / (s.v0 * q.sp) - 1) / (q.max / (s.v0 * q.sp) - 1)))); if (!s.back && ++s.tick % 2 === 0) this.ev.push(['m', s.id, f2(s.x), f2(s.y), f2(s.vx), f2(s.vy)]); }
      const sp = s.sp || a.sp; if (s.back) { const d = dist(s, u); if (d < Math.max(0.6, sp * DT * 0.7) || u.dead) { this.shots.delete(s.id); this.ev.push(['x', s.id]); continue; } s.vx = (u.x - s.x) / d * sp * 1.15; s.vy = (u.y - s.y) / d * sp * 1.15; if (++s.tick % 3 === 0) this.ev.push(['m', s.id, f2(s.x), f2(s.y), f2(s.vx), f2(s.vy)]); }
      if (a.home) { let b = s.tgt && !s.tgt.dead ? s.tgt : null, bd = a.home; if (!b) for (const o of this.foes(u.team)) { const d = dist(s, o); if (d < bd && (o.tur || this.sees(u.team, o))) { bd = d; b = o; } } if (b) { const w = Math.atan2(b.y - s.y, b.x - s.x), c = Math.atan2(s.vy, s.vx), df = Math.atan2(Math.sin(w - c), Math.cos(w - c)), n = c + Math.max(-0.16, Math.min(0.16, df)); s.vx = Math.cos(n) * a.sp; s.vy = Math.sin(n) * a.sp; if (++s.tick % 2 === 0) this.ev.push(['m', s.id, f2(s.x), f2(s.y), f2(s.vx), f2(s.vy)]); } }
      const N = Math.ceil(sp * DT / 0.25);
      for (let k = 0; k < N && !end; k++) {
        const px = s.x, py = s.y; s.x += s.vx * DT / N; s.y += s.vy * DT / N; if (!s.back) s.left -= sp * DT / N;
        if (a.k === 'scrap') this.roll(s); if (a.emp && !u.grip && !u.dead && this.gripShots(u, s)) { end = true; break; }
        if (orbs.length && !a.shatter) { const o = orbs.find((v) => v.team !== u.team && !v.dead && v.fx.orb && dist(v, s) < v.fx.orb.r); if (o) { this.deflect(o, s); break; } } // 행성 고리: 쏜 쪽으로 튕겨 보내요
        if (mirs.length && !a.shatter) { const o = mirs.find((v) => v.mir && !v.dead && this.mirrored(v, s, u)); if (o) { this.swallow(o, s); break; } }
        if (this.hexed && !a.shatter) { const h = this.u.find((o) => o.hex && o.team !== u.team && dist(o, s) < o.hex.r); if (h) { this.grab(h, s.dmg, u, s); this.shots.delete(s.id); this.ev.push(['x', s.id]); break; } }
        if (this.icew.length && !a.shatter && !s.back && this.iced(s, u.team)) { end = true; break; }
        if (!s.back && !a.thru && this.wall(s.x, s.y)) {
          if (this.cell(s.x, s.y) === 'x') { if (!s.hit.has('b' + Math.floor(s.x) + ',' + Math.floor(s.y))) { s.hit.add('b' + Math.floor(s.x) + ',' + Math.floor(s.y)); if (s.grp) { if (a.pierce) this.popCard(s); } else this.hitBox(s.x, s.y, s.dmg, u); } if (a.boom) { s.back = true; s.hit.clear(); break; } if (!a.pierce) { end = true; break; } continue; }
          if (a.emp && 'M#'.includes(this.cell(s.x, s.y) || '-')) { this.gripWall(u, a, s.x, s.y); end = true; break; }
          if (s.ghost && this.cell(s.x, s.y) !== undefined) { if (!s.inw) { s.inw = true; this.ev.push(['q', f2(s.x), f2(s.y), f2(Math.atan2(s.vy, s.vx))]); } continue; }
          if (a.brk && this.cell(s.x, s.y) === '#') { this.ev.push(['K', u.id, f2(s.x), f2(s.y)]); this.smash(s.x, s.y, 0.7); if (!a.pierce) s.left -= 1; continue; }
          if (s.bn > 0) { s.bn--; if (this.wall(s.x, py)) s.vx *= -1; else s.vy *= -1; if (this.wall(px, s.y) && this.wall(s.x, py)) s.vy *= -1; s.x = px; s.y = py; this.ev.push(['m', s.id, f2(s.x), f2(s.y), f2(s.vx), f2(s.vy)]); continue; }
          if (a.boom) { if (a.k === 'toss' || a.axe) { this.ev.push(['wb', s.id, f2(px), f2(py), f2(Math.atan2(s.vy, s.vx))]); s.x = px; s.y = py; } s.back = true; s.hit.clear(); break; } if (s.grp && a.stick) s.at = [px, py]; end = true; break;
        }
        if (s.inw) { s.inw = false; this.ev.push(['q', f2(s.x), f2(s.y), f2(Math.atan2(s.vy, s.vx))]); }
        if (this.safes) { const z = this.safes[1 - u.team]; if (Math.hypot(s.x - z.x, s.y - z.y) < 1.4 && !s.hit.has('z')) { s.hit.add('z'); if (!s.grp) this.hitSafe(z, s.dmg, u); else if (a.pierce) this.popCard(s); if (!a.pierce) { end = true; break; } } }
        for (const o of this.foes(u.team)) if (!s.hit.has(o) && dist(s, o) < s.r + (o.rad || R) && !this.aloft(o)) {
          s.hit.add(o); if (s.grp) { if (!a.pierce) { end = true; break; } this.popCard(s); continue; } if (a.shatter && !o.tur) this.shatter(o); if (a.emp && !o.tur && !o.big && o.d.metal && o.d.metal.body && this.bare(o) && !u.dead) { const c = u.s.st.crush; if (c && !(o.fx.crum > this.t)) { this.crush(u, o, c); end = true; break; } if (!c && !u.grip && !(o.ironT > this.t)) { this.gripFoe(u, a, o); end = true; break; } }
          if (a.last && u.s.st.last && u.ammo < this.mag(u) && !u.dead && this.bare(o)) { u.ammo = Math.min(this.mag(u), u.ammo + 1); this.ev.push(['ra', u.id, o.id]); } if (s.dmg || !a.blast) this.strike(o, s.dmg * (a.far ? 1 - a.far + a.far * 1.35 * Math.min(1, (s.range - s.left) / s.range) : 1), u, a, s.sup, s.vx, s.vy);
          if (s.third) this.link(u, o, s.sup); if (a.axe) this.zap(u, o, s.sup);
          if (a.chain) { const c = this.foes(u.team).filter((q) => q !== o && dist(q, o) < a.chain).sort((p, q) => dist(p, o) - dist(q, o))[0]; if (c) { this.ev.push(['z', f2(o.x), f2(o.y), f2(c.x), f2(c.y)]); this.strike(c, s.dmg * 0.55, u, {}, s.sup, 0, 0); } }
          if (!a.pierce) { end = true; break; }
        }
        if (a.heal && !end) for (const o of this.u) if (o.team === u.team && o !== u && !o.dead && !s.hit.has(o) && dist(s, o) < s.r + R) { s.hit.add(o); if (o.hp < o.max) { this.heal(o, a.heal * u.s.dmg); u.sup = Math.min(1, u.sup + a.heal / u.d.need * u.s.sup); if (!a.pierce) { end = true; break; } } }
        if (s.left <= 0 && !s.back) { if (a.boom) { s.back = true; s.hit.clear(); } else end = true; break; }
      }
      if (end && a.split && s.left <= 0) { const p = a.split, an = Math.atan2(s.vy, s.vx); for (let k = 0; k < p.n; k++) this.bullet(u, p, s.x - s.vx * 0.02, s.y - s.vy * 0.02, an + (k / (p.n - 1) - 0.5) * p.spread * Math.PI / 180, s.sup); } // 끝까지 가면 퍼져요
      if (end && s.grp && !(s.at && this.stickCard(s))) this.popCard(s); if (end && a.blast) { const x = s.x - s.vx * 0.01, y = s.y - s.vy * 0.01; this.ev.push(['fa', u.id, f2(x), f2(y), a.blast.r]); this.boom(u, a.blast, x, y, s.sup); } if (end && a.field) this.stick(s); // 불화살: 닿은 자리에서 터져요
      if (end) { this.shots.delete(s.id); this.ev.push(['x', s.id, f2(s.x), f2(s.y)]); }
    }
  }
  edge(u, an) { let d = 0; while (d < 99 && this.cell(u.x + Math.cos(an) * d, u.y + Math.sin(an) * d) !== undefined) d += 0.25; return d; } // 맵 끝까지 거리
  // ----- 별하: 초신성 빛줄기, 별자리 천문대, 행성 고리 -----
  nova(u, a, vx, vy) {
    const t = this.t, an = Math.atan2(vy, vx); if (u.fx.hyp > t) return this.sky(u, u.d.sup.sky);
    u.nova = { a, an, x: u.x, y: u.y, at: t + a.wind - 1e-6, n: 0, end: t + a.wind + a.n * a.gap, L: this.edge(u, an), sp: new Map() }; u.q = u.hose = null; this.ev.push(['nv', u.id, f2(u.x), f2(u.y), Math.round(an * 1e4) / 1e4, f2(u.nova.L)]);
  }
  stepNova(u) { // 모으고 쏘는 동안은 제자리에서 못 움직여요. 0.15초마다 줄 위의 적, 벽, 상자, 금고를 때려요
    const q = u.nova, a = q.a, t = this.t; if (this.boxed(u) || t >= q.end) { u.nova = null; return; }
    u.ang = q.an; u.seen = u.last = t; u.kx = u.ky = 0; if (t < q.at || q.n >= a.n) return; q.at += a.gap; q.n++;
    const c = Math.cos(q.an), s = Math.sin(q.an), h = a.w / 2, n = this.dmgOf(u, a), k = u.s.st.spark, off = (o) => { const x = o.x - q.x, y = o.y - q.y, f = x * c + y * s; return f < 0 ? 99 : Math.abs(y * c - x * s); }, hits = [];
    for (let d = 0.5; d < q.L; d += 0.25) this.smash(q.x + c * d, q.y + s * d, h - 0.2);
    for (const o of this.foes(u.team)) { const d = off(o); if (d < h + R) { hits.push(f2(o.x), f2(o.y)); this.strike(o, n, u, {}, true, 0, 0); } else if (k && d < h + R + k.r) { const e = q.sp.get(o) || { n: 0, at: 0 }; if (e.n >= k.max || t < e.at) continue; e.n++; e.at = t + k.gap - 1e-6; q.sp.set(o, e); const f = (o.x - q.x) * c + (o.y - q.y) * s; this.ev.push(['sk', f2(q.x + c * f), f2(q.y + s * f), f2(o.x), f2(o.y)]); this.strike(o, k.dmg * this.powOf(u), u, {}, true, 0, 0); } }
    for (const i of [...this.boxes.keys()]) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }; if (off(o) < h + 0.4) this.hitBox(o.x, o.y, n, u); }
    if (this.safes) { const z = this.safes[1 - u.team]; if (off(z) < h + 1.2) { hits.push(f2(z.x), f2(z.y)); this.hitSafe(z, n, u); } } if (hits.length) this.ev.push(['nh', u.id, ...hits]);
  }
  sky(u, a) { // 하이퍼차지: 만든 자리에 고정돼요. 별자리가 다 이어질 때 안에 있는 상대만 멈춰요
    const x = u.x, y = u.y, n = a.dmg * u.s.dmg * (1 + u.cubes * 0.1); this.ev.push(['ob', u.id, f2(x), f2(y)]);
    this.later.push({ at: this.t + a.wait + a.link - 1e-6, f: () => { const L = []; for (const o of this.foes(u.team)) if (dist(o, { x, y }) <= a.r) { this.strike(o, n, u, { stun: a.stun }, true, 0, 0); if (!o.tur && !o.dead && Math.abs(o.fx.stun - this.t - a.stun) < 1e-6) L.push(o.id); } if (L.length) this.ev.push(['bd', ...L]); } });
  }
  deflect(o, s) {
    const d = Math.atan2(-s.vy, -s.vx), sp = Math.max(10, Math.hypot(s.vx, s.vy)), x = s.x, y = s.y; this.shots.delete(s.id); this.ev.push(['x', s.id], ['df', o.id, f2(x), f2(y), f2(d)]);
    this.bullet(o, { k: 'shot', dmg: 0, sp, range: 9, r: Math.min(0.4, s.r), mk: 6 }, x, y, d, true).dmg = s.dmg * o.fx.orb.back;
  }
  hitSafe(z, n, u) { z.hp = Math.max(0, z.hp - Math.round(n)); u.sup = Math.min(1, u.sup + n / u.d.need / 2 * u.s.sup); this.ev.push(['S', z.team, z.hp]); if (z.hp <= 0) this.finish(u.team); }
  lob(u, a, vx, vy, len, sup) {
    const mx = a.range * (sup ? 1 : u.s.rng), L = Math.min(len, mx), dx = vx / len, dy = vy / len;
    for (let k = 0; k < (a.n || 1); k++) {
      let x = u.x + dx * L, y = u.y + dy * L, t = a.t;
      if (a.line) { const q = Math.max(2, L) * (0.55 + k * 0.28); x = u.x + dx * q; y = u.y + dy * q; t += k * 0.16; } else if (a.n > 1 && k) { const w = a.wide || 2.1, an = k * 2.4, r = w * Math.sqrt(k / a.n); x += Math.cos(an) * r; y += Math.sin(an) * r; t += k * 0.09; }
      this.ev.push(['l', u.id, sup ? 1 : 0, f2(u.x), f2(u.y), f2(x), f2(y), f2(t), a.r]); this.later.push({ at: this.t + t, lob: { u, x, y, x0: u.x, y0: u.y, t0: this.t, a }, f: () => this.boom(u, a, x, y, sup) });
    }
  }
  boom(u, a, x, y, sup) {
    const n = this.dmgOf(u, a); if (a.brk) this.smash(x, y, a.r);
    for (const o of this.foes(u.team)) if (dist(o, { x, y }) < a.r + 0.3) { this.strike(o, n, u, a, sup, o.x - x, o.y - y); if (a.bolt) this.zap(u, o, sup); }
    for (const i of [...this.boxes.keys()]) if (Math.hypot(i % this.W + 0.5 - x, Math.floor(i / this.W) + 0.5 - y) < a.r + 0.4) this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, n, u);
    if (this.safes) { const z = this.safes[1 - u.team]; if (Math.hypot(z.x - x, z.y - y) < a.r + 1.2) this.hitSafe(z, n, u); }
    if (a.area) { const z = { x, y, r: a.r, u, sup, until: this.t + a.area.t, at: this.t + 0.5, ...a.area }; this.zones.push(z); this.ev.push(['a', u.id, f2(x), f2(y), a.r, a.area.t]); }
  }
  arc(u, a, vx, vy, len, sup) {
    const rg = a.range * (sup ? 1 : u.s.rng), n = this.dmgOf(u, a), an = Math.atan2(vy, vx), half = a.ang * Math.PI / 360, wide = (x, y, ex) => { const d = Math.hypot(x - u.x, y - u.y); if (d > rg + ex) return false; const q = Math.atan2(y - u.y, x - u.x) - an; return d < 0.7 || Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) < half + 0.15; };
    const thru = u.d.id === 'horn';
    this.later.push({ at: this.t + (a.wait ? a.wait - 1e-6 : 0.08), f: () => {
      if (u.dead) return;
      for (const o of this.foes(u.team)) if (wide(o.x, o.y, 0.4) && (thru || this.los(u, o))) this.strike(o, n, u, a, sup, o.x - u.x, o.y - u.y);
      for (const i of [...this.boxes.keys()]) if (wide(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, 0.6)) this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, n, u);
      if (this.safes) { const z = this.safes[1 - u.team]; if (wide(z.x, z.y, 1.2)) this.hitSafe(z, n, u); }
    } });
  }
  dash(u, a, vx, vy, len, sup = true) { const third = !!a.link && u.combo === P.LINK.every; if (a.link) this.ev.push(['d', u.id, f2(Math.atan2(vy, vx)), third ? 1 : 0]); const c = a.slam && u.s.st.charge; if (c) a = { ...a, sp: a.sp * c.sp, slam: { ...a.slam, shield: a.slam.shield * c.shield / u.d.sup.slam.shield } }; u.dash = { third, sup, a, x: vx / len, y: vy / len, left: a.range, hit: new Set() }; }
  // ----- 감마거인: 세 번 내려찍기, 붙잡아 찍기, 벽 던지기, 포효 -----
  slam(u, a, vx, vy) { u.pound = { a, k: 0, at: this.t, an: Math.atan2(vy, vx) }; u.cool = this.t + a.burst * a.gap; this.stepPound(u); }
  stepPound(u) { // 걸으면서 때릴 수 있어요. 분노하면 벽도 부수지만 겨눈 곳에서 조금씩 빗나가요
    const p = u.pound, a = p.a, t = this.t; if (u.fx.stun > t || (this.ball && this.ball.own === u.id)) { u.pound = null; return; } if (t < p.at - 1e-6) return;
    const S = u.s.st.rage, mad = this.mad(u), w = p.an + (S ? (this.rnd() - 0.5) * 2 * S.miss * (u.rage || 0) ** 1.4 : 0), x = Math.cos(w), y = Math.sin(w), rg = a.range * u.s.rng, last = p.k === a.burst - 1;
    u.ang = w; u.seen = u.last = t; this.ev.push(['kb', u.id, p.k, f2(w), f2(rg), mad ? (u.rage > 0.995 ? 2 : 1) : 0]); this.arc(u, last ? { ...a, knock: 0.8 } : a, x, y, 1, false);
    if (mad) this.later.push({ at: t + a.wait - 1e-6, f: () => { if (!u.dead) this.smash(u.x + x * rg * 0.6, u.y + y * rg * 0.6, 0.8); } });
    if (last) u.pound = null; else { p.k++; p.at += a.gap; }
  }
  rush(u, a, vx, vy) { // 돌진이 어디쯤에서 멈출지 (땅이 갈라지는 이펙트 길이)
    let L = 0.5; for (; L < a.range; L += 0.25) { const x = u.x + vx * L, y = u.y + vy * L; if (!P.free(this.g, x, y) || this.foes(u.team).some((o) => dist(o, { x, y }) < a.r + 0.3)) break; } return Math.max(2, Math.min(a.range, Math.round(L)));
  }
  seize(u, o, d) { // 들어올렸다가 찍어 눌러요. 들고 있는 동안은 둘 다 못 움직여요
    const a = d.a, T = a.s, til = u.hold = this.t + T; o.fx.stun = Math.max(o.fx.stun || 0, til); o.q = o.dash = o.spin = o.hose = o.pound = null; o.kx = o.ky = u.kx = u.ky = 0; if (this.ball && this.ball.own === o.id) this.ball.own = -1;
    this.ev.push(['sz', u.id, o.id, T]);
    this.later.push({ at: til - 1e-6, f: () => { if (u.dead || u.hold !== til) return; u.hold = 0; if (o.dead || u.fx.stun > this.t) return; this.ev.push(['sd', o.id, f2(o.x), f2(o.y), u.id]); this.strike(o, this.dmgOf(u, a), u, { stun: 0.3 }, true, d.x, d.y); if (this.mad(u)) this.smash(o.x, o.y, 1.4); } });
  }
  hurl(u, a, vx, vy, far) { // 둘레의 벽을 뽑아서 던져요. 벽이 없으면 땅에서 바위 하나를 뜯어내요
    const L = []; u.pound = null; u.ang = Math.atan2(vy, vx); u.seen = this.t; u.fx.hide = 0;
    for (let j = Math.floor(u.y - a.near); j <= u.y + a.near; j++) for (let i = Math.floor(u.x - a.near); i <= u.x + a.near; i++) { const c = { x: i + 0.5, y: j + 0.5 }; if (this.g[j] && this.g[j][i] === '#' && dist(u, c) <= a.near) L.push(c); }
    L.sort((p, q) => dist(p, u) - dist(q, u)).splice(a.n); for (const c of L) { this.g[Math.floor(c.y)][Math.floor(c.x)] = '.'; this.ev.push(['w', Math.floor(c.x), Math.floor(c.y)]); this.fields.clear(); }
    if (!L.length) L.push({ x: u.x + vx * 0.6, y: u.y + vy * 0.6 }); const n = L.length, hit = { ...a, brk: this.mad(u) ? 1 : 0 };
    L.forEach((c, k) => { const s = (k - (n - 1) / 2) * 1.1, x = Math.max(1, Math.min(this.W - 1, u.x + vx * far - vy * s)), y = Math.max(1, Math.min(this.H - 1, u.y + vy * far + vx * s)), up = f2(a.up + k * 0.12); this.ev.push(['rk', u.id, f2(c.x), f2(c.y), f2(x), f2(y), up, a.fly, a.r]); this.later.push({ at: this.t + up + a.fly - 1e-6, f: () => this.boom(u, hit, x, y, true) }); });
  }
  roar(u, a) { this.ev.push(['ro', u.id, f2(u.x), f2(u.y), f2(a.r)]); this.boom(u, a, u.x, u.y, true); }
  jump(u, a, vx, vy, len) {
    u.pound = null;
    let L = Math.min(len, a.range), x = u.x, y = u.y; for (; L > 0.3; L -= 0.3) { x = u.x + vx / len * L; y = u.y + vy / len * L; if (P.free(this.g, x, y)) break; } if (L <= 0.3) { x = u.x; y = u.y; }
    u.fx.safe = u.fx.stun = this.t + a.t; u.air = true; this.ev.push(['j', u.id, f2(x), f2(y), a.t]); this.later.push({ at: this.t + a.t, f: () => { u.air = false; if (u.dead) return; u.x = x; u.y = y; if (a.roar) { this.ev.push(['tl', u.id, f2(x), f2(y), f2(a.r)]); this.later.push({ at: this.t + a.roar.wait - 1e-6, f: () => { if (!u.dead) this.roar(u, a.roar); } }); } this.boom(u, a, x, y, true); } });
  }
  // ----- 리자: 늘어나는 팔로 끌어오기, 온몸으로 조이기, 고무줄 점프, 난타. 시간표는 P.RIZA(이펙트와 같은 식) -----
  // gums: 지금 늘어나 있는 팔들. u.rz = 몸 전체를 쓰는 동작(coil, sling, flurry)이라 그동안 다른 공격을 못 해요
  feel(u, vx, vy, L, r, ok) { // 앞으로 뻗은 팔에 처음 닿는 것: 적·포탑, 금고, 상자. 벽에 막히면 거기까지
    let far = L, box = null; for (let s = 0.3; s <= L; s += 0.1) { const x = u.x + vx * s, y = u.y + vy * s; if (!this.wall(x, y)) continue; far = s; if (this.cell(x, y) === 'x') box = [x, y]; break; }
    let o = null, d = 99; for (const v of this.foes(u.team)) { const f = (v.x - u.x) * vx + (v.y - u.y) * vy, w = Math.abs((v.x - u.x) * vy - (v.y - u.y) * vx), q = dist(u, v); if (f <= 0 || q > L + 0.35 || q >= d || w > r + (v.big ? 1 : 0.35) || !this.los(u, v) || (ok && !ok(v))) continue; o = v; d = q; }
    if (!o && this.safes) { const z = this.safes[1 - u.team], f = (z.x - u.x) * vx + (z.y - u.y) * vy, w = Math.abs((z.x - u.x) * vy - (z.y - u.y) * vx); if (f > 0 && w < 1.4 && f - 1.2 < far + 0.4) return { safe: z, d: Math.max(0.6, f - 1), an: Math.atan2(vy, vx), far }; }
    return o ? { o, d, an: Math.atan2(o.y - u.y, o.x - u.x), far } : { box, d: box ? far : null, an: Math.atan2(vy, vx), far };
  }
  reach(u, a, vx, vy, len) {
    vx /= len; vy /= len; const S = u.s.st.slide, G = u.s.st.gum, max = a.range * u.s.rng;
    if (G && u.gum >= 1 && !(u.fx.root > this.t) && (u.bot ? u.hook : !u.tap) && this.sling(u, vx, vy, Math.min(len, G.range), G.range)) { u.gum = 0; return; }
    const L = !S ? max : u.tap && len === 1 ? a.range : Math.max(S.min, Math.min(S.max, u.tap ? len + 0.2 : len)), m = S ? S.near + (S.far - S.near) * (L - S.min) / (S.max - S.min) : 1; // 짧게 뻗을수록 아파요
    u.arm = -(u.arm || -1); u.cool = this.t + (u.fx.inf > this.t ? u.fx.infC : 0.4); this.grab1(u, a, this.feel(u, vx, vy, L, a.r), L, u.arm, this.dmgOf(u, a) * m, false);
  }
  grab1(u, a, h, L, side, n, sup) { // 팔 하나: 닿을 때 피해, 그다음 끌어와요
    const o = h.o, hit = h.d != null, far = Math.max(0.8, Math.min(L, h.far)); let pull = 0; if (o && !o.tur && !o.big && a.pull && this.bare(o)) pull = this.tow(u, o, Math.max(0, Math.min(h.d * a.pull, h.d - a.stop)), true);
    const T = P.RIZA.grab(far, hit ? h.d : null, pull), q = { k: 'reach', u, a, o, t0: this.t, T, n, sup, pull, done: 0, box: h.box, safe: h.safe }; u.ang = h.an; this.gums.push(q);
    this.ev.push(['Rg', u.id, f2(h.an), side, f2(L), f2(far), hit ? f2(h.d) : 0, f2(pull), o && !o.tur ? o.id : -1, sup ? 1 : 0]);
  }
  tow(u, o, n, dry) { // o를 u 쪽으로 n칸. 벽은 통과 못 해요. dry면 얼마나 끌려올지만 재요
    const p = dry ? { x: o.x, y: o.y, swim: o.swim } : o; let go = 0; while (n > 1e-4) { const s = Math.min(0.15, n), d = dist(u, p); if (d <= 1.28) break; const x = p.x, y = p.y; P.move(this.g, p, (u.x - x) / d * s, (u.y - y) / d * s); const k = d - dist(u, p); if (k < s * 0.3) break; go += k; n -= s; } return go;
  }
  coil(u, a, vx, vy, len) {
    vx /= len; vy /= len; const h = this.feel(u, vx, vy, a.range, a.r), o = h.o;
    if (!o || o.tur || o.big || !this.bare(o) || o.rz) { const n = this.dmgOf(u, a) * (o || h.safe ? 2 : 1); this.grab1(u, { r: a.r }, h, a.range, 1, n, true); this.grab1(u, { r: a.r }, h, a.range, -1, n, true); u.cool = this.t + 0.5; return; } // 못 감는 것은 두 팔로 때려요
    const T = P.RIZA.ult, ex = Math.max(0, h.d - T.exit), c = Math.cos(h.an), s = Math.sin(h.an), q = { k: 'coil', u, a, o, t0: this.t, n: 0, x0: u.x, y0: u.y, ex: u.x + c * ex, ey: u.y + s * ex }; u.ang = h.an; u.rz = q; u.hold = this.t + T.show; u.kx = u.ky = 0; this.gums.push(q);
    this.ev.push(['Ru', u.id, o.id, f2(u.x), f2(u.y), f2(h.an), f2(h.d), f2(q.ex), f2(q.ey)]);
  }
  sling(u, vx, vy, len, range) { // 겨눈 벽의 앞으로 날아가요. 벽이 없으면 false
    const D = P.RIZA.wall(this.g, u.x, u.y, vx, vy, len, range); if (D == null) return false; const E = D - P.RIZA.back, to = { x: u.x + vx * E, y: u.y + vy * E, swim: u.swim }; if (!P.free(this.g, to.x, to.y, u.swim)) this.unstick(to); if (!P.free(this.g, to.x, to.y, u.swim)) return false;
    const T = P.RIZA.sling(D), q = { k: 'sling', u, t0: this.t, T, D, vx, vy, E, x0: u.x, y0: u.y, ox: to.x - u.x - vx * E, oy: to.y - u.y - vy * E }; u.rz = q; u.q = u.hose = u.pound = null; u.kx = u.ky = 0; u.hold = this.t + T.land; u.ang = Math.atan2(vy, vx); u.seen = this.t; u.fx.hide = 0; if (this.ball && this.ball.own === u.id) this.ball.own = -1; this.gums.push(q);
    this.ev.push(['Rw', u.id, f2(u.x), f2(u.y), f2(u.ang), f2(D), f2(to.x), f2(to.y)]); return true;
  }
  // ----- 레미: 터지는 카드, 카드 표식, 에이스, 로열 플러시, 봉 도약, 조커 함정. 시각은 P.REMY(이펙트와 같아요) -----
  // grp: 한 번에 던진 카드들이 같이 쓰는 것 { hit 적마다 몇 장 맞았는지, mk 표식을 이미 남긴 적 }
  cards(u, a, vx, vy) {
    const S = u.s.st.ace, an = Math.atan2(vy, vx), n = u.acN = (u.acN || 0) + 1, big = !!S && n % S.every === 0, grp = { hit: new Map(), mk: new Set() }, rad = Math.PI / 180;
    const go = (b, w) => { const s = this.bullet(u, b, u.x + Math.cos(w) * 0.45, u.y + Math.sin(w) * 0.45, w, false); s.grp = grp; };
    this.ev.push(['Yt', u.id, f2(an), big ? 1 : 0]); if (big) go({ ...a, ...S, n: 1, max: 1, pierce: 1, mk: 32 }, an); else for (let k = 0; k < a.n; k++) go({ ...a, mk: k % 2 ? 31 : 30 }, an + (k - (a.n - 1) / 2) * a.ang * rad);
    if (S) { const on = (n + 1) % S.every === 0; if (on || big) this.ev.push(['Ya', u.id, on ? 1 : 0]); }
  }
  popCard(s) { // 카드가 터져요. 같은 공격의 폭발은 한 상대에게 max장까지만
    const { u, a, grp } = s, x = s.x - s.vx * 0.004, y = s.y - s.vy * 0.004, C = u.s.st.chain, ok = (o) => { const n = grp.hit.get(o) || 0; if (n >= a.max) return false; grp.hit.set(o, n + 1); return true; }; this.ev.push(['Yb', u.id, f2(x), f2(y), a.pop, a.pierce ? 1 : 0]);
    for (const o of this.foes(u.team)) if (dist(o, { x, y }) < a.pop + 0.3 && ok(o)) { const h = o.hp + (o.sh || 0); this.strike(o, s.dmg, u, {}, s.sup, o.x - x, o.y - y); if (C && !o.tur && !o.dead && !grp.mk.has(o) && o.hp + (o.sh || 0) < h) { grp.mk.add(o); this.cardMark(u, o, C); } }
    for (const i of [...this.boxes.keys()]) { const bx = i % this.W + 0.5, by = Math.floor(i / this.W) + 0.5; if (Math.hypot(bx - x, by - y) < a.pop + 0.4 && ok(i)) this.hitBox(bx, by, s.dmg, u); }
    if (this.safes) { const z = this.safes[1 - u.team]; if (Math.hypot(z.x - x, z.y - y) < a.pop + 1.2 && ok(z)) this.hitSafe(z, s.dmg, u); }
  }
  stickCard(s) { // 벽에 맞은 카드는 붙어 있어요. 바로 옆에 적이 있으면 그 자리에서 터져요
    const { u, a } = s, [px, py] = s.at, side = this.wall(s.x, py), up = this.wall(px, s.y), onX = side && (!up || Math.abs(s.vx) > Math.abs(s.vy)) || (!side && !up && Math.abs(s.vx) > Math.abs(s.vy)), wx = Math.floor(s.x) + 0.5, wy = Math.floor(s.y) + 0.5; s.at = null;
    if (onX) { s.nx = -Math.sign(s.vx); s.ny = 0; s.cell = [s.x, side ? py : s.y]; s.x = wx + s.nx * 0.52; s.y = py; } else { s.nx = 0; s.ny = -Math.sign(s.vy); s.cell = [up ? px : s.x, s.y]; s.y = wy + s.ny * 0.52; s.x = px; }
    if (this.foes(u.team).some((o) => dist(o, s) < a.pop + 0.3)) return false; s.until = this.t + a.stick.t - 1e-6; this.stuck.push(s);
    const mine = this.stuck.filter((q) => q.u === u); if (mine.length > a.stick.max) { this.stuck.splice(this.stuck.indexOf(mine[0]), 1); this.popCard(mine[0]); } return true;
  }
  stepStuck() { // 시간이 다 되거나, 적이 그 벽에 부딪히거나, 벽이 부서지면 터져요
    const t = this.t, go = []; this.stuck = this.stuck.filter((s) => { if (t < s.until && this.wall(...s.cell) && !this.foes(s.u.team).some((o) => !o.air && !(o.fx && o.fx.safe > t) && dist(o, s) < s.a.stick.near + (o.big ? 0.7 : 0))) return true; go.push(s); return false; }); for (const s of go) this.popCard(s);
  }
  cardMark(u, o, C) { // 셋이 모이면 터져요
    const t = this.t, q = o.rmk && o.rmk.by === u && o.rmk.until > t ? o.rmk : (o.rmk = { by: u, n: 0 }); q.n++; q.until = t + C.t; this.ev.push(['Ym', o.id, u.id, q.n]); if (q.n < C.n) return;
    o.rmk = null; const live = o.deaths; this.later.push({ at: t + P.REMY.mark - 1e-6, f: () => { if (o.dead || o.deaths !== live) return; this.ev.push(['Yc', o.id, u.id]); this.later.push({ at: this.t + P.REMY.chain - 1e-6, f: () => { if (!o.dead && o.deaths === live) this.strike(o, C.dmg * this.powOf(u), u, {}, false, 0, 0); } }); } });
  }
  royal(u, a, vx, vy, len) { // 던진 다음에는 쓰러져도 그대로 떨어져요
    const L = Math.min(len, a.range), x = Math.max(1, Math.min(this.W - 1, u.x + vx / len * L)), y = Math.max(1, Math.min(this.H - 1, u.y + vy / len * L)), R = P.REMY, t = this.t + R.cast, q = a.slam; this.ev.push(['Yu', u.id, f2(u.x), f2(u.y), f2(x), f2(y), f2(a.r)]);
    this.later.push({ at: t + R.slam - 1e-6, f: () => this.boom(u, { dmg: q.dmg, r: a.r, slow: q.slow, slowT: q.slowT }, x, y, true) }, { at: t + R.boom - 1e-6, f: () => this.boom(u, a, x, y, true) });
  }
  standAt(u, x, y) { // (x, y)에 설 수 있으면 그 자리, 아니면 가장 가까운 빈자리
    if (P.free(this.g, x, y, u.swim)) return [x, y]; let b = null, bd = 1e9; for (let j = Math.floor(y) - 5; j <= y + 5; j++) for (let i = Math.floor(x) - 5; i <= x + 5; i++) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - y); if (d < bd && i >= 0 && j >= 0 && i < this.W && j < this.H && P.free(this.g, i + 0.5, j + 0.5, u.swim)) { bd = d; b = [i + 0.5, j + 0.5]; } } return b || [u.x, u.y];
  }
  vault(u, a, vx, vy) {
    const [x, y] = this.standAt(u, u.x + vx * a.range, u.y + vy * a.range), q = { k: 'vault', u, a, t0: this.t, x0: u.x, y0: u.y, x, y, vx, vy, til: this.t + P.REMY.land }; u.q = null; u.kx = u.ky = 0; u.ang = Math.atan2(vy, vx); u.seen = this.t; u.fx.hide = 0; u.rz = q; u.air = true; u.hold = q.til; u.fx.safe = Math.max(u.fx.safe || 0, q.til); /* 누르는 순간 떠올라요 */ this.gums.push(q); if (this.ball && this.ball.own === u.id) this.ball.own = -1;
    this.ev.push(['Yv', u.id, f2(u.x), f2(u.y), f2(u.ang), f2(x), f2(y)]);
  }
  trap(u, a, vx, vy) { const [x, y] = this.standAt(u, u.x + vx * a.range, u.y + vy * a.range); u.ang = Math.atan2(vy, vx); u.seen = this.t; u.fx.hide = 0; this.traps = this.traps.filter((q) => q.u !== u); this.traps.push({ id: this.ids++, u, a, x, y, on: this.t + a.wait, until: this.t + a.s }); }
  stepTraps() {
    const t = this.t; this.traps = this.traps.filter((q) => { if (t >= q.until) return false; if (t < q.on - 1e-6 || !this.foes(q.u.team).some((o) => !o.tur && !o.air && !(o.fx.safe > t) && dist(o, q) < q.a.step + (o.big ? 1 : 0.3))) return true; this.ev.push(['Yb', q.u.id, f2(q.x), f2(q.y), q.a.r, 2]); this.boom(q.u, q.a, q.x, q.y, true); return false; });
  }
  // ----- 하쿠: 3연타, 난타, 순보, 반격, 투기 감지, 끝없는 단련 -----
  lane(u, an, L, w, n, a, sup, seen) { // 앞으로 곧게 L칸 × w칸. 벽 뒤에는 안 닿아요. seen에 있는 적은 건너뛰고, 맞힌 적을 돌려줘요
    const c = Math.cos(an), s = Math.sin(an), on = (o, ex) => { const x = o.x - u.x, y = o.y - u.y, f = x * c + y * s; return f > -0.4 && f < L + ex && Math.abs(y * c - x * s) < w / 2 + ex; }; return this.lands(u, on, n, a, sup, c, s, seen);
  }
  lands(u, on, n, a, sup, c, s, seen) {
    const got = []; n *= this.powOf(u); for (const o of this.foes(u.team)) if (!(seen && seen.has(o)) && on(o, o.big ? 1 : 0.35) && this.los(u, o)) { if (seen) seen.add(o); const h = o.hp + (o.sh || 0); this.strike(o, n, u, a, sup, c, s); if (!o.tur && (o.dead || o.hp + (o.sh || 0) < h)) got.push(o); if (u.dead) return got; }
    for (const i of [...this.boxes.keys()]) { const o = { x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }; if (!(seen && seen.has(i)) && on(o, 0.4)) { if (seen) seen.add(i); this.hitBox(o.x, o.y, n, u); } }
    if (this.safes) { const z = this.safes[1 - u.team]; if (!(seen && seen.has(z)) && on(z, 1.2)) { if (seen) seen.add(z); this.hitSafe(z, n, u); } } return got;
  }
  trio(u, a, vx, vy) {
    const t = this.t, T = P.HAKU, an = Math.atan2(vy, vx), rg = a.range * u.s.rng, fast = u.hkF > t, k = u.hkS = fast ? 2 : t - (u.hkT ?? -9) <= a.keep + 1e-6 ? (u.hkS + 1) % 3 : 0; u.hkT = t; if (fast) u.hkF = 0; if (!k || !u.hkM) u.hkM = new Map(); const M = u.hkM, id = u.hkA = (u.hkA || 0) + 1;
    u.cool = t + a.cool[k]; this.ev.push(['Ka', u.id, k, f2(an)]);
    const note = (l) => { if (k === 2 && l.length && !u.dead) { const m = a.wrap.max * u.s.dmg, v = Math.max(u.sh, Math.min(m, u.sh + a.wrap.n * u.s.dmg * l.length)); if (v > u.sh) { u.sh = Math.round(v); this.ev.push(['Kv', u.id]); } } for (const o of l) { this.frost(u, o, a.frost); const b = (M.get(o) || 0) | 1 << k; M.set(o, b); if (b === 7) { M.delete(o); if (u.s.st.train) this.train(u, u.s.st.train.trio, [o]); } } };
    const later = (at, f) => this.later.push({ at: t + at - 1e-6, f: () => { if (u.dead || u.hkX >= id) return; if (u.fx.stun > this.t) { this.unhak(u); return; } note(f()); } });
    if (k < 2) for (const [at] of k ? T.two : T.one) later(at, () => this.lane(u, an, rg, a.w, k ? a.two : a.dmg, {}, false));
    else { const seen = new Set(), c = Math.cos(an), s = Math.sin(an); let go = a.step; for (const o of this.foes(u.team)) { const x = o.x - u.x, y = o.y - u.y, f = x * c + y * s; if (f > -0.5 && Math.abs(y * c - x * s) < 0.9) go = Math.min(go, Math.max(0, f - 1)); } if (go > 0.05 && !(u.fx.root > t)) { u.kx = c * go * 3.7; u.ky = s * go * 3.7; } later(T.kick, () => this.lands(u, (o, ex) => { const x = o.x - u.x, y = o.y - u.y, d = Math.hypot(x, y); return d < 0.7 || (d < a.kr + ex && x * c + y * s > -0.1); }, a.kick, {}, false, c, s, seen)); later(T.wave, () => this.lane(u, an, rg, a.ww, a.kick, {}, false, seen)); later(T.gale, () => { this.gust(u, an, a.gale, a.gale.range * u.s.rng, a.gale.sp, {}, false, 'Kw'); return []; }); } // 발차기와 권압 중 한 번만 맞아요
  }
  gust(u, an, a, L, sp, hit, sup, ev) { // 그 자리에서 곧게 나아가는 바람이나 얼음. 벽에서 멈추고, 지나가며 한 번씩만 맞혀요
    const c = Math.cos(an), s = Math.sin(an), at = { x: u.x, y: u.y }, seen = new Set(), t0 = this.t, n = a.dmg * this.powOf(u); let D = 0; while (D < L - 1e-6 && !this.wall(at.x + c * (D + 0.1), at.y + s * (D + 0.1))) D += 0.1; if (D < 0.3) return; this.ev.push([ev, u.id, f2(at.x), f2(at.y), f2(an), f2(D)]);
    const on = (o, ex, d) => { const x = o.x - at.x, y = o.y - at.y, f = x * c + y * s; return f > -0.3 && f < d + ex && Math.abs(y * c - x * s) < a.w / 2 + ex; };
    const go = (d) => { for (const o of this.foes(u.team)) if (!seen.has(o) && on(o, o.big ? 1 : 0.35, d) && this.los(at, o)) { seen.add(o); this.strike(o, n, u, hit, sup, c, s); }
      for (const i of [...this.boxes.keys()]) if (!seen.has(i) && on({ x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }, 0.4, d)) { seen.add(i); this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, n, u); }
      if (this.safes) { const z = this.safes[1 - u.team]; if (!seen.has(z) && on(z, 1.2, d)) { seen.add(z); this.hitSafe(z, n, u); } } };
    for (let d = 0.5; ; d += 0.5) { const e = Math.min(d, D); this.later.push({ at: t0 + e / sp - 1e-6, f: () => go(e) }); if (e >= D) break; }
  }
  frost(u, o, a) { // 평타를 맞을 때마다 서리가 쌓이고, 다 쌓이면 터져요
    if (o.tur || o.dead) return; const q = o.rime && o.rime.by === u && o.rime.until > this.t ? o.rime : (o.rime = { by: u, n: 0 }); q.n++; q.until = this.t + a.t;
    if (q.n < a.n) { this.ev.push(['Ki', o.id, q.n, u.id]); return; } o.rime = null; this.ev.push(['Kb', o.id, f2(o.x), f2(o.y), u.id]); const { dmg, r, slow, slowT } = a; this.boom(u, { dmg, r, slow, slowT }, o.x, o.y, false);
  }
  unhak(u) { u.hkX = u.hkA || 0; this.ev.push(['Kx', u.id]); } // 기절하면 휘두르던 것도 멈춰요
  train(u, n, l) { this.ev.push(['Ko', u.id, ...l.slice(0, 5).flatMap((o) => [f2(o.x), f2(o.y)])]); this.later.push({ at: this.t + P.HAKU.heal - 1e-6, f: () => this.heal(u, n * u.s.dmg) }); }
  barrage(u, a, vx, vy) { // 천천히 걸으면서 한 방향을 마구 때려요
    const T = P.HAKU, an = Math.atan2(vy, vx), q = { k: 'barrage', u, a, t0: this.t, an, n: 0, L: T.hits(a.cnt), got: new Set() }; u.rz = q; u.hold = this.t + T.free; u.kx = u.ky = 0; if (a.cut) { u.fx.shield = this.t + T.free; u.fx.shieldN = a.cut; } this.gums.push(q); if (a.snow) { q.z = { x: u.x, y: u.y, r: a.snow.r, u, sup: true, until: this.t + T.last, at: Infinity, dps: 0, slow: a.snow.slow, pull: a.snow.pull, near: 1.3 }; this.zones.push(q.z); } this.ev.push(['Ku', u.id, f2(an), f2(a.range), f2(a.w), a.snow ? f2(a.snow.r) : 0]);
  }
  shift(u, a, vx, vy) { // 벽 앞에서 멈추는 순간 이동
    let L = 0; while (L < a.range - 1e-6 && P.free(this.g, u.x + vx * (L + 0.1), u.y + vy * (L + 0.1), u.swim)) L += 0.1; if (L < 0.4) return false; const T = P.HAKU.dash, q = { k: 'shift', u, a, t0: this.t, x0: u.x, y0: u.y, vx, vy, L: Math.min(L, a.range) };
    u.q = null; u.kx = u.ky = 0; u.ang = Math.atan2(vy, vx); u.rz = q; u.hold = this.t + T[1]; this.gums.push(q); this.ev.push(['Kd', u.id, f2(u.x), f2(u.y), f2(u.ang), f2(q.L)]); return true;
  }
  stance(u, a) { u.hold = this.t + a.s; u.nv = { a, until: u.hold }; u.seen = this.t; u.fx.hide = 0; this.ev.push(['Kg', u.id]); }
  nerve(o, by) { // 자세를 잡은 하쿠가 공격을 받으면 막고 되받아쳐요
    const q = o.nv; if (!q || o.dead) return false; if (q.until <= this.t) { o.nv = null; return false; } if (!by || by.team === o.team || o.fx.safe > this.t || this.warded(o)) return false;
    o.nv = null; o.hold = 0; o.seen = o.last = this.t; this.ev.push(['Kc', o.id, f2(Math.atan2(by.y - o.y, by.x - o.x))]); this.later.push({ at: this.t + P.HAKU.counter - 1e-6, f: () => { if (!o.dead) this.boom(o, q.a, o.x, o.y, true); } }); return true;
  }
  stepHaku(u) { // 투기 감지: 체력이 적은 적을 찾아요
    const S = u.s.st.sense, t = this.t; let best = null, bd = S.r; if (!u.dead) for (const o of this.foes(u.team)) { if (o.tur || o.big || o.hp > o.max * S.hp || this.boxed(o) || o.fx.hide > t) continue; const d = dist(o, u); if (d > S.r) continue; o.fx.rev = Math.max(o.revT === u.team ? o.fx.rev || 0 : 0, t + 0.12); o.revT = u.team; if (d < bd) { bd = d; best = o; } }
    if (best !== (u.prey || null) || (best && t >= u.preyT)) { u.prey = best; u.preyT = t + 1; this.ev.push(['Ks', u.id, best ? best.id : -1]); }
  }
  flurry(u, a, vx, vy) { const q = { k: 'flurry', u, a, t0: this.t, an: Math.atan2(vy, vx), n: 0, L: P.RIZA.flurry(a.n) }; u.rz = q; u.ang = q.an; u.fx.hide = 0; this.gums.push(q); this.ev.push(['Rf', u.id, f2(q.an)]); }
  ungum(u) { // 쓰러지거나 라운드가 끝나면 팔을 모두 거둬요
    for (const q of [...this.gums]) if (q.u === u || q.o === u) this.loose(q); u.tug = 0;
  }
  loose(q) {
    const i = this.gums.indexOf(q), { u, o, k } = q; if (i < 0) return; this.gums.splice(i, 1); if (k === 'reach') { if (o && !o.tur && o.tug === q.til) o.tug = 0; this.ev.push(['Rx', u.id, 0]); return; }
    if (k === 'barrage' || k === 'shift') { u.rz = null; u.hold = 0; if (q.a.cut) u.fx.shield = 0; if (q.z) q.z.until = 0; if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); this.ev.push(['Kx', u.id]); return; }
    if (u.rz === q) { u.rz = null; if (k !== 'flurry') u.hold = 0; if (k === 'vault') { u.air = false; if (u.fx.safe === q.til) u.fx.safe = 0; } if (k === 'sling' && q.fly) { u.air = false; if (u.fx.safe === q.til) u.fx.safe = 0; } if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); } if (k === 'coil' && o.fx.stun === q.til) o.fx.stun = this.t; this.ev.push(['Rx', u.id, 1]);
  }
  stepGums() {
    const t = this.t + 1e-6;
    for (const q of [...this.gums]) {
      if (!this.gums.includes(q)) continue; const { u, a, o, T } = q, e = t - q.t0;
      if (q.k === 'reach') {
        if (o && o.dead && !q.done) { this.loose(q); continue; }
        if (!q.done && e >= T.hit) { q.done = 1; if (q.safe) this.hitSafe(q.safe, q.n, u); else if (q.box) this.hitBox(q.box[0], q.box[1], q.n, u); else if (o) { if (!(o.air || o.tide)) { this.strike(o, q.n, u, {}, q.sup, 0, 0); this.ev.push(['Rh', u.id, o.tur ? -1 : o.id, f2(o.x), f2(o.y), f2(Math.min(1, Math.max(0, q.n / this.dmgOf(u, u.d.atk) - 0.7) / 0.6))]); } else q.pull = 0; } }
        if (q.done && q.pull > 0 && o && !o.dead && this.bare(o) && !o.dash && !u.dead && e >= T.pull) { // 끌어오기
          if (!q.til) { q.til = o.tug = q.t0 + T.release; o.kx = o.ky = 0; if (this.ball && this.ball.own === o.id) this.ball.own = -1; } const x = Math.min(1, (e - T.pull) / (T.release - T.pull)), g = q.pull * x * x * (3 - 2 * x), d = g - (q.g || 0); q.g = g; if (d > 0) this.tow(u, o, d);
        }
        if (e >= T.release) this.gums.splice(this.gums.indexOf(q), 1); continue;
      }
      if (q.k === 'vault' && !u.dead) { // 봉 도약: 떠 있는 동안에는 기절해도 끝까지 날아가고, 기절한 채로 내리면 내려찍지 못해요
        const R = P.REMY, k = Math.min(1, Math.max(0, (e - R.jump) / (R.land - R.jump))); u.seen = this.t; u.air = true; u.kx = u.ky = 0; u.x = q.x0 + (q.x - q.x0) * k; u.y = q.y0 + (q.y - q.y0) * k; if (k < 1) continue;
        u.air = false; u.rz = null; u.hold = 0; this.gums.splice(this.gums.indexOf(q), 1); [u.x, u.y] = this.standAt(u, q.x, q.y); this.ev.push(['Yl', u.id, f2(u.x), f2(u.y)]); if (!(u.fx.stun > this.t)) this.boom(u, a, u.x + q.vx * R.ahead, u.y + q.vy * R.ahead, true); continue;
      }
      if (u.dead || u.fx.stun > this.t || u.pup || (q.k !== 'sling' && u.air)) { this.loose(q); continue; } u.seen = this.t;
      if (q.k === 'sling') {
        const [z, h] = P.RIZA.slingAt(T, q.D, e); if (e >= T.launch && !q.fly) { q.fly = 1; q.til = u.fx.safe = Math.max(u.fx.safe || 0, q.t0 + T.land); u.air = true; } void h;
        const k = q.fly ? Math.min(1, (e - T.launch) / (T.land - T.launch)) : 0; if (e >= T.launch) { u.x = q.x0 + q.vx * z + q.ox * k; u.y = q.y0 + q.vy * z + q.oy * k; }
        if (e >= T.land) { u.x = q.x0 + q.vx * q.E + q.ox; u.y = q.y0 + q.vy * q.E + q.oy; u.air = false; u.rz = null; u.hold = 0; if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); this.gums.splice(this.gums.indexOf(q), 1); this.ev.push(['Rl', u.id, f2(u.x), f2(u.y)]); }
      } else if (q.k === 'barrage') {
        u.ang = q.an; u.kx = u.ky = 0; if (q.z) { q.z.x = u.x; q.z.y = u.y; } while (q.n < q.L.length && e >= q.L[q.n]) { q.n++; for (const o2 of this.lane(u, q.an, a.range, a.w, a.dmg, {}, true)) q.got.add(o2); if (!this.gums.includes(q)) break; } if (!this.gums.includes(q)) continue;
        if (!q.end && e >= P.HAKU.last) { q.end = 1; for (const o2 of this.lane(u, q.an, a.range, a.w, a.last, { knock: a.knock }, true)) q.got.add(o2); if (!this.gums.includes(q)) continue; if (u.s.st.train && q.got.size) this.train(u, u.s.st.train.each * q.got.size, [...q.got]); }
        if (a.ice && !q.ice && e >= P.HAKU.ice[0]) { q.ice = 1; this.gust(u, q.an, a.ice, a.ice.range, P.HAKU.ice[1], { stun: a.ice.stun }, true, 'Kr'); }
        if (e >= P.HAKU.free) { u.rz = null; u.hold = 0; this.gums.splice(this.gums.indexOf(q), 1); }
      } else if (q.k === 'shift') {
        const [t0, t1] = P.HAKU.dash, k = Math.max(0, Math.min(1, (e - t0) / (t1 - t0))), z = q.L * P.HAKU.at(k); u.x = q.x0 + q.vx * z; u.y = q.y0 + q.vy * z; u.kx = u.ky = 0; if (k >= 1) { u.rz = null; u.hold = 0; u.hkF = this.t + a.s; if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); this.gums.splice(this.gums.indexOf(q), 1); }
      } else if (q.k === 'flurry') {
        let n = 0, k = 0; while (q.n < q.L.length && e >= q.L[q.n]) { if (q.n >= q.L.length - 2) { n += a.last; k = 1; } else n += a.dmg; q.n++; } u.ang = q.an; const c = Math.cos(q.an), s = Math.sin(q.an);
        if (n) { n *= this.powOf(u); const inb = (o, ex) => { const x = o.x - u.x, y = o.y - u.y, f = x * c + y * s; return f > -0.1 && f < a.range + ex && Math.abs(x * s - y * c) < a.w / 2 + ex; };
          for (const o of this.foes(u.team)) if (inb(o, o.big ? 1 : 0.35) && this.los(u, o)) this.strike(o, n, u, k ? { knock: a.knock } : {}, true, c, s); for (const i of [...this.boxes.keys()]) if (inb({ x: i % this.W + 0.5, y: Math.floor(i / this.W) + 0.5 }, 0.3)) this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, n, u); if (this.safes && inb(this.safes[1 - u.team], 1.2)) this.hitSafe(this.safes[1 - u.team], n, u); }
        if (q.n >= q.L.length && u.rz === q) { u.rz = null; this.gums.splice(this.gums.indexOf(q), 1); }
      } else { // coil: 잡고(catch) 감고(hide~wrap) 네 번 조이고 풀어요
        const R = P.RIZA.ult; if (!q.on && (o.dead || !this.bare(o))) { this.loose(q); continue; }
        if (!q.on && e >= R.catch) { if (dist(u, o) > a.range + 1.5) { this.loose(q); continue; } q.on = 1; q.ox = o.x; q.oy = o.y; q.til = o.fx.stun = q.t0 + R.release; o.q = o.dash = o.spin = o.hose = o.pound = null; o.kx = o.ky = 0; if (o.rz) this.loose(o.rz); if (this.ball && this.ball.own === o.id) this.ball.own = -1; }
        if (q.on && !q.off) { if (o.dead || !this.bare(o) || (o.fx.stun || 0) < q.til - 1e-6) { this.loose(q); continue; } o.x = q.ox; o.y = q.oy; o.kx = o.ky = 0; while (q.n < 4 && e >= R.hits[q.n]) { q.n++; this.strike(o, this.dmgOf(u, a), u, {}, true, 0, 0); if (!this.gums.includes(q)) break; } if (!this.gums.includes(q)) continue; if (e >= R.release) q.off = 1; }
        const k = Math.max(0, Math.min(1, (e - R.hide) / (R.wrap - R.hide))), m = k * k * (3 - 2 * k); u.x = q.x0 + (q.ex - q.x0) * m; u.y = q.y0 + (q.ey - q.y0) * m; u.kx = u.ky = 0;
        if (e >= R.show) { u.rz = null; u.hold = 0; if (!P.free(this.g, u.x, u.y, u.swim)) this.unstick(u); this.gums.splice(this.gums.indexOf(q), 1); }
      }
    }
  }
  slingSpot(u, foe, away, range) { // 로봇이 날아갈 벽 고르기: 적 옆(쫓을 때)이나 적에게서 가장 먼 곳(도망칠 때)
    let b = null, bv = away ? dist(u, foe) + 2 : 2.6; for (let k = 0; k < 24; k++) { const w = k * 0.2618, c = Math.cos(w), s = Math.sin(w); for (let L = 3; L <= range; L += 1) { const D = P.RIZA.wall(this.g, u.x, u.y, c, s, L, range); if (D == null) continue; const e = D - P.RIZA.back, v = Math.hypot(u.x + c * e - foe.x, u.y + s * e - foe.y); if (P.free(this.g, u.x + c * e, u.y + s * e, u.swim) && (away ? v > bv : v < bv)) { bv = v; b = [c * L, s * L]; } } } return b;
  }
  aura(u, a) {
    this.ev.push(['o', u.id, a.r]);
    if (a.dmg) for (const o of this.foes(u.team)) if (dist(o, u) < a.r) this.strike(o, this.dmgOf(u, a), u, a, true, 0, 0);
    if (a.t) for (const o of this.u) if (o.team === u.team && !o.dead && dist(o, u) < a.r) { this.heal(o, (a.heal || 0) * u.s.dmg); o.fx.spd = this.t + a.t; o.fx.spdN = a.spd || 1; if (a.shield) { o.fx.shield = this.t + a.t; o.fx.shieldN = a.shield; } }
  }
  pull(u, a) { this.ev.push(['o', u.id, a.r]); for (const o of this.foes(u.team)) { const d = dist(o, u); if (d < a.r) { this.strike(o, this.dmgOf(u, a), u, {}, true, 0, 0); if (!o.tur && !o.dead && !o.hex && !o.big && !this.boxed(o)) { const p = Math.max(0, d - 1.1) * 6; o.kx = (u.x - o.x) / d * p; o.ky = (u.y - o.y) / d * p; } } } }
  hide(u, a) { u.fx.hide = u.fx.spd = this.t + a.t; u.fx.spdN = a.spd; this.heal(u, a.heal * u.s.dmg); u.seen = -9; }
  spin_(u, a) { u.spin = { a, until: this.t + a.t, at: this.t }; u.fx.spd = this.t + a.t; u.fx.spdN = a.spd; this.ev.push(['O', u.id, a.t, a.r]); }
  turret(u, a, vx, vy, len) { for (const o of [...this.turs.values()]) if (o.u === u) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0]); } let L = u.tap === false ? Math.min(len, P.CAST) : 1; while (L > 0 && !P.free(this.g, u.x + vx / len * L, u.y + vy / len * L)) L -= 0.1; L = Math.max(0, L); const x = u.x + vx / len * L, y = u.y + vy / len * L; const o = { tur: true, id: this.ids++, u, a, team: u.team, x, y, hp: a.hp * u.s.dmg, max: Math.round(a.hp * u.s.dmg), at: this.t + 0.5 }; this.turs.set(o.id, o); this.ev.push(['t', o.id, u.id, f2(x), f2(y), o.max]); }
  rewind(u, a) { const h = u.hist[0] || u, x = u.x, y = u.y; this.boom(u, a, x, y, true); if (P.free(this.g, h.x, h.y)) { u.x = h.x; u.y = h.y; } this.heal(u, a.heal * u.s.dmg + Math.max(0, h.hp - u.hp) * 0.5); this.ev.push(['j', u.id, f2(u.x), f2(u.y), 0.12]); this.ev.push(['o', u.id, a.r]); this.boom(u, a, u.x, u.y, true); }

  // 사람의 공격은 계산과 계산 사이에 와요. 그때 생긴 소식을 모아 뒀다가 다음 계산과 함께 보내요
  act(f) { const e = this.ev; this.ev = this.pre || (this.pre = []); try { return f(); } finally { this.ev = e; } }

  // ----- 레이드 시작 애니메이션: 모두 불러올 때까지(최대 8초) 기다렸다가 같이 봐요. 다 보거나, 지금 있는 사람이 모두 건너뛰면 시작해요 -----
  film() {
    const c = this.cut, L = this.u.filter((u) => u.uid && !u.gone); if (L.every((u) => c.skip.has(u.uid))) { this.cut = null; return; }
    if (c.wait > 0 && !L.every((u) => c.ready.has(u.uid) || c.skip.has(u.uid))) { c.wait -= DT; return; } c.wait = 0; c.t += DT; if (c.t >= c.len) this.cut = null;
  }

  // ----- 한 번 계산 -----
  step() {
    this.ev = this.pre || []; this.pre = null; if (this.cut) return this.film(); if (this.wait > 0) { this.wait -= DT; return; } this.t += DT; if (this.over) return;
    if (this.fall) { if (this.t >= this.fall) return this.finish(0); } else if (this.t > this.time) this.timeUp();
    for (const u of this.u) if (u.bot && !u.dead) u.big ? (this.lv.boss ? this.abyss(u) : this.king(u)) : this.think(u);
    for (const u of this.u) { if (u.grip && (this.t >= u.grip.until || u.fx.stun > this.t || (u.grip.k === 'foe' && u.grip.o.dead))) this.ungrip(u); this.stepUnit(u.pup ? this.stepPuppet(u) : u); } if (this.sweep) this.stepSweep(); if (this.blades.length) this.stepBlades();
    this.stepShots();
    const due = this.later.filter((q) => q.at <= this.t); if (due.length) { this.later = this.later.filter((q) => q.at > this.t); for (const q of due) q.f(); }
    for (const z of this.zones) { const tk = this.t >= z.at; for (const o of this.foes(z.u.team)) if (dist(o, z) < z.r + 0.2 && !this.boxed2(o) && !(o.fx && o.fx.veil > this.t)) { if (z.blind && !o.tur && !o.hex && !(o.fx.safe > this.t) && !(o.fx.ward > this.t)) o.fx.blind = this.t + 0.6; if (o.hex) { if (tk) this.grab(o, z.dps * z.u.s.dmg / 2, z.u); continue; } if (z.slow && !o.tur) { o.fx.slow = this.t + 0.3; o.fx.slowN = o.big ? Math.min(0.2, z.slow) : z.slow; } if (z.pull && !o.tur && !o.big && !o.dash && !o.air && !(o.fx.safe > this.t)) { const d = dist(o, z); if (d > (z.near || 0.4)) P.move(this.g, o, (z.x - o.x) / d * z.pull * DT, (z.y - o.y) / d * z.pull * DT); } if (tk) this.strike(o, z.dps * z.u.s.dmg / 2, z.u, {}, z.sup, 0, 0); } if (tk) z.at += 0.5; }
    this.zones = this.zones.filter((z) => z.until > this.t);
    for (const o of this.turs.values()) { if (o.until && this.t >= o.until) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0, 1]); continue; } if (o.walk) { if (!this.stepWitch(o)) continue; } else if (!o.until) o.hp -= o.max * DT / 22; if (o.hp <= 0) { this.turs.delete(o.id); this.ev.push(['T', o.id, 0]); continue; } if (this.t < o.at) continue; o.at = this.t + o.a.rate; if (o.a.healr) { for (const v of this.u) if (v.team === o.team && dist(v, o) < o.a.range) this.heal(v, o.a.healr * o.u.s.dmg); } else { const b = this.foes(o.team).filter((v) => dist(v, o) < o.a.range && (v.tur || this.sees(o.team, v)) && this.los(o, v)).sort((p, q) => dist(p, o) - dist(q, o))[0]; if (b && o.a.k === 'ram') { this.ev.push(['cw', o.id, f2(b.x), f2(b.y)]); this.strike(b, o.a.dmg * o.u.s.dmg * o.m, o.u, { knock: 0.25 }, true, b.x - o.x, b.y - o.y); } else if (b) this.bullet(o.u, { ...o.a, sp: o.a.sp || 11, r: 0.2, range: o.a.range + 1 }, o.x, o.y, Math.atan2(b.y - o.y, b.x - o.x), true, true); } }
    if (this.ponds.length) this.ponds = this.ponds.filter((q) => q.until > this.t);
    if (this.groves.length) this.stepGroves(); if (this.seas.length) this.stepSeas(); if (this.icew.length) this.stepIce(); if (this.flours.length) this.stepFlour(); if (this.shrines.length) this.stepShrine(); if (this.moons.length) this.stepMoon(); if (this.roots_.length) this.stepRoots(); if (this.gums.length) this.stepGums(); if (this.traps.length) this.stepTraps(); if (this.stuck.length) this.stepStuck();
    if (this.gates.length) this.stepGates(); this.stepMode();
  }
  // 사람의 걷기: 화면이 0.05초마다 하나씩 보낸 입력을 순서대로 써요. 렉으로 한꺼번에 도착하면 밀린 만큼 이어서 걸어요.
  // bank는 실제로 지난 시간만큼만 쌓여서 입력을 많이 보내도 더 빨리 걸을 수 없어요
  take(u) {
    const q = u.inq; u.bank = Math.min(14, (u.bank ?? 6) + 1.02); const n = Math.min(Math.floor(u.bank), q.length > 3 ? Math.min(4, q.length - 1) : Math.min(1, q.length)), l = q.splice(0, n); u.bank -= n;
    const over = q.length - Math.floor(u.bank) - 3; if (over > 0) q.splice(0, over); // 너무 오래된 입력은 버려요
    if (l.length) { const e = l[l.length - 1]; u.dx = e.x; u.dy = e.y; u.seq = e.n; u.idle = 0; } else if (++u.idle > 8) u.dx = u.dy = 0; return l;
  }
  // l = [[x, y], …], n = 마지막 입력의 번호, c = 보낸 화면의 번호
  // 같은 계정을 두 기기(탭)에서 켜 두면 가만히 있는 화면의 '멈춤' 입력이 섞여서 투명벽처럼 막혀요. 그래서 지금 조종하는 화면 하나의 입력만 받아요
  push(u, l, n, c = 0) {
    const go = l.some((v) => v && Math.hypot(Number(v[0]) || 0, Number(v[1]) || 0) > 0.05), now = this.t;
    if (u.cid === undefined) { u.cid = c; u.cidT = -9; } else if (c !== u.cid) { if (!go || now - (u.cidT ?? -9) < 1) return; u.cid = c; u.seq = 0; if (u.inq) u.inq.length = 0; } if (go) u.cidT = now;
    if (!u.inq) { u.inq = []; u.idle = 0; u.lq = [0, 0]; } const still = this.wait > 0 || u.dead;
    l.forEach((v, i) => { const x = Number(v && v[0]) || 0, y = Number(v && v[1]) || 0, r = Math.max(1, Math.hypot(x, y)), e = { x: x / r || 0, y: y / r || 0, n: n - l.length + 1 + i }; if (Math.abs(e.x - u.lq[0]) + Math.abs(e.y - u.lq[1]) > 0.2) u.acts++; u.lq = [e.x, e.y]; if (still) { u.dx = e.x; u.dy = e.y; u.seq = e.n; } else u.inq.push(e); });
    if (still) u.inq.length = 0; else if (u.inq.length > 30) u.inq.splice(0, u.inq.length - 30);
  }
  stepUnit(u) {
    const t = this.t; if (u.fox && !(u.fx.hyp > t)) { u.fox = false; this.remax(u); }
    const ins = u.inq && !u.bot && !u.pup ? this.take(u) : null; if (u.dead) { if (u.back && t >= u.back) { u.back = 0; u.dead = false; u.hp = u.max; if (u.d.guard) u.sh = Math.max(u.sh, Math.round(u.d.guard * u.s.dmg)); u.ammo = this.mag(u); u.nock = 0; u.kx = u.ky = 0; let sp = this.spawns[u.team]; if (this.M.surv) { const m = this.u.find((v) => v.team === u.team && !v.dead); if (m) sp = [m.x, m.y]; } u.x = sp[0]; u.y = sp[1]; if (!this.M.surv) { const x = u.x + (u.slot - 1) * 1.5; if (P.free(this.g, x, u.y)) u.x = x; } u.fx = { safe: t + 2 }; u.hist = []; this.ev.push(['n', u.id, f2(u.x), f2(u.y)]); } return; }
    if (u.s.st.sense) this.stepHaku(u); if (u.nv && (u.fx.stun > t || t >= u.nv.until)) { if (t < u.nv.until) { u.hold = 0; this.ev.push(['Kx', u.id]); } u.nv = null; } if (u.q) this.burst(u); if (u.hose && this.wet(u)) u.hose = null; if (u.hose) this.stepHose(u); if (u.arms) this.stepArms(u); if (u.nova) this.stepNova(u); if (u.pound) this.stepPound(u);
    const rg = u.s.st.rage; if (rg && u.rage && t - u.rgT > 2.5) u.rage = Math.max(0, u.rage - rg.cool * DT); const qk = u.s.st.quick;
    const stun = u.fx.stun > t, ox = u.x, oy = u.y; let v = (u.fx.root > t || u.ice || u.nova || (u.hold > t && !(u.rz && u.rz.k === 'barrage')) || u.tug > t ? 0 : u.s.spd) * (u.rz && u.rz.k === 'flurry' ? 0.5 : u.rz && u.rz.k === 'barrage' ? (t - u.rz.t0 < P.HAKU.last ? u.rz.a.walk : 0) : 1) * (qk && u.hp < u.max * qk[0] ? qk[1] : 1) * (u.fx.slow > t ? 1 - u.fx.slowN : 1) * (1 - this.moonOf(u).slow) * (u.fx.spd > t ? u.fx.spdN : 1) * (u.fx.hyp > t ? (u.d.hyp ? u.d.hyp.spd : 1.2) : 1) * (u.kit.r.includes('spd') && this.cell(u.x, u.y) === '"' ? 1.2 : 1); if (this.ball && this.ball.own === u.id) v *= 0.88; if (u.prey && u.prey.dead) u.prey = null; if (u.prey && u.s.st.sense) { const x = u.prey.x - u.x, y = u.prey.y - u.y, l = Math.hypot(x, y) * Math.hypot(u.dx, u.dy); if (l > 1e-6 && (x * u.dx + y * u.dy) / l > 0.5) v *= u.s.st.sense.spd; } u.v = v;
    if (u.tide) this.stepTide(u); else if (u.dash) { const d = u.dash, s = d.a.free || d.a.claw || d.a.k === 'slash' ? Math.min(d.left, d.a.sp * DT) : d.a.sp * DT; const bx = u.x, by = u.y; if (d.ghost) { if (d.left <= s) [u.x, u.y] = d.ghost; else { u.x += d.x * s; u.y += d.y * s; } } else { if (d.a.brk) this.smash(u.x + d.x * 0.9, u.y + d.y * 0.9, 0.6); if (d.a.slam) this.plow(u, d.x, d.y, s); P.move(this.g, u, d.x * s, d.y * s); } d.left -= s; if (!d.a.free) for (const o of this.foes(u.team)) if (!d.hit.has(o) && dist(o, u) < d.a.r + 0.3) { d.hit.add(o); if (d.a.k === 'seize') { if (!o.big && this.bare(o)) this.seize(u, o, d); else this.strike(o, this.dmgOf(u, d.a), u, {}, true, d.x, d.y); d.left = 0; break; } if (d.a.k === 'slash') this.ev.push(['rc', u.id, f2(o.x), f2(o.y), f2(Math.atan2(d.y, d.x))]); this.strike(o, this.dmgOf(u, d.a), u, d.a, d.sup ?? true, d.x, d.y); if (d.third) { d.third = false; this.link(u, o, d.sup ?? true); } } if (d.a.box) for (const i of [...this.boxes.keys()]) if (!d.hit.has(i) && Math.hypot(i % this.W + 0.5 - u.x, Math.floor(i / this.W) + 0.5 - u.y) < d.a.r + 0.4) { d.hit.add(i); this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, this.dmgOf(u, d.a), u); } if (this.safes && !d.a.free) { const z = this.safes[1 - u.team]; if (!d.hit.has('z') && dist(z, u) < 2.3) { d.hit.add('z'); this.hitSafe(z, this.dmgOf(u, d.a), u); } } if (d.left <= 1e-6 || (!d.ghost && Math.hypot(u.x - bx, u.y - by) < s * 0.2)) { if (d.ghost && !P.free(this.g, u.x, u.y)) this.unstick(u); u.dash = null; if (d.a.slam) this.crash(u, d); } } else if (!stun) for (const e of ins || [{ x: u.dx, y: u.dy, n: Math.round(t * 20) }]) { const [x, y] = rg && u.rage ? P.sway(e.x, e.y, e.n, Math.round(u.rage * 100) / 100, rg.sway) : [e.x, e.y]; P.move(this.g, u, x * v * DT, y * v * DT); }
    if ((u.dash && u.dash.ghost) || u.tide || u.ice) u.kx = u.ky = 0;
    if (u.kx || u.ky) { P.move(this.g, u, u.kx * DT, u.ky * DT); u.kx *= 0.82; u.ky *= 0.82; if (Math.hypot(u.kx, u.ky) < 0.3) u.kx = u.ky = 0; }
    u.mx = (u.x - ox) / DT; u.my = (u.y - oy) / DT; if (!u.q && Math.hypot(u.dx, u.dy) > 0.1 && t - u.seen > 0.35) u.ang = Math.atan2(u.dy, u.dx);
    if (u.d.atk.axe && this.thrown(u)) u.axeT = t; if (u.ammo < this.mag(u) && !(t - u.hoseT < 0.4) && !(u.d.atk.axe && !(u.fx.morph > t) && this.thrown(u))) { const A = this.atkOf(u), q = A.axe ? A.back : A.rel; u.ammo = Math.min(this.mag(u), u.ammo + DT * (u.fx.lag > t ? 1 - u.fx.lagN : 1) * (1 - this.moonOf(u).lag) / (q ? q * u.s.rel / u.d.rel : u.s.rel)); } // 변신하면 다시 채우는 시간이 달라요
    if (u.moon && t >= u.moon.until - 1e-6) { const m = u.moon; u.moon = null; if (this.bare(u)) { this.sever(u, { ...m, n: m.n * m.auto }); if (u.dead) return; } } // 안 때려도 저절로 터져요. 피해는 절반
    if (u.burn) { if (t >= u.burn.at) { const b = u.burn; b.at += 0.5; if (t > b.t) u.burn = null; this.hurt(u, b.n / 2, b.by, { sup: b.sup }); if (u.dead) return; } }
    if (u.dust) { const b = u.dust; if (t >= b.at) { b.at += 0.5; if (t > b.until + 0.05) u.dust = null; else { this.hurt(u, b.n / 2, b.by, { el: 2 }); if (u.dead) return; } } }
    if (u.bless) { const b = u.bless; if (t >= b.at) { b.at += 0.5; if (t > b.until + 0.05) u.bless = null; else { const q = u.hp; this.heal(u, b.n / 2, 1); if (u.hp > q && !b.by.dead) b.by.sup = Math.min(1, b.by.sup + (u.hp - q) / b.by.d.need * b.by.s.sup); } } }
    if (u.shock && t >= u.shock.at) { const k = u.shock; k.at += P.LINK.gap; if (--k.left <= 0) u.shock = null; this.hurt(u, k.n, k.by, { sup: k.sup, el: 1 }); if (u.dead) return; }
    if (u.spin) { const s = u.spin; if (t >= s.at) { s.at += 0.25; for (const o of this.foes(u.team)) if (dist(o, u) < s.a.r + 0.3) this.strike(o, s.a.dps / 4 * u.s.dmg, u, {}, true, 0, 0); for (const i of [...this.boxes.keys()]) if (Math.hypot(i % this.W + 0.5 - u.x, Math.floor(i / this.W) + 0.5 - u.y) < s.a.r + 0.5) this.hitBox(i % this.W + 0.5, Math.floor(i / this.W) + 0.5, s.a.dps / 4 * u.s.dmg, u); if (this.safes && dist(this.safes[1 - u.team], u) < s.a.r + 1.2) this.hitSafe(this.safes[1 - u.team], s.a.dps / 4 * u.s.dmg, u); } if (t > s.until) u.spin = null; }
    if (t - u.last > 3 && u.hp < u.max && t >= (u.regen || 0)) { u.regen = t + 1; this.heal(u, u.max * (u.kit.r.includes('heal') ? 0.195 : 0.13)); }
    if (u.mir && t >= u.mir.until - 1e-6) this.counter(u); if (u.hex && t >= u.hex.until) this.unhex(u); if (u.sap) this.stepSap(u);
    if (u.s.st.wsh && t >= (u.wAt ||= u.s.st.w0 || u.s.st.wT)) { u.wAt = t + u.s.st.wT; const g = u.s.st.wsh * u.s.dmg, mx = u.s.st.fill ? g : g + (u.kit.r.includes('shd') ? 900 : 0); if (u.sh < mx) { u.sh = u.s.st.fill ? g : Math.min(mx, u.sh + g); this.ev.push(['ws', u.id]); } }
    if (u.s.st.witch && t >= (u.wiAt ||= 3)) { u.wiAt = t + u.s.st.witch.every; this.witch(u); }
    if (u.sh < 900 && u.kit.r.includes('shd') && t - (u.shT || 0) > 10) u.sh = 900;
    if (u.s.st.berry && t >= u.bt) { u.bt = t + 7; if (u.berry + [...this.items.values()].filter((i) => i.own === u.id).length < 5) for (let k = 0; k < 20; k++) { const an = this.rnd() * 6.28, r = 2.5 + this.rnd() * 4, x = u.x + Math.cos(an) * r, y = u.y + Math.sin(an) * r; if (P.free(this.g, x, y)) { this.drop('b', x, y, u.id); break; } } }
    if (u.s.st.pearl && t >= (u.peT ||= 5)) { const p = u.s.st.pearl; u.peT = t + p.every; if ([...this.items.values()].filter((i) => i.k === 'p' && i.own === u.id).length < p.max) for (let k = 0; k < 20; k++) { const an = this.rnd() * 6.28, r = 2.5 + this.rnd() * 4, x = u.x + Math.cos(an) * r, y = u.y + Math.sin(an) * r; if (P.free(this.g, x, y)) { this.drop('p', x, y, u.id); break; } } }
    if (this.gas && Math.max(Math.abs(u.x - this.gas.x), Math.abs(u.y - this.gas.y)) > this.gas.r && t >= (u.gasT || 0)) { u.gasT = t + 1; this.hurt(u, 700 + (this.rd ? t - this.rd.t0 : t) * 4, null); if (u.dead) return; }
    if (this.items.size) for (const i of this.items.values()) if (t - i.t > 0.4 && (i.own == null || i.own === u.id) && !(i.k === 'p' && u.ammo >= this.mag(u) - 0.1) && dist(i, u) < 0.85) { this.items.delete(i.id); this.ev.push(['g', i.id, u.id]); if (i.k === 'g') u.gems++; else if (i.k === 'p') u.ammo = this.mag(u); else { const m = u.max; if (i.k === 'b') u.berry++; else u.cubes++; this.remax(u); u.hp += u.max - m; } }
    if (Math.round(t * 20) % 5 === 0) { u.hist.push({ x: u.x, y: u.y, hp: u.hp }); if (u.hist.length > 12) u.hist.shift(); }
  }
  stepMode() {
    if (this.over) return; const m = this.mode, [cx, cy] = this.c;
    if (m === 'gem') {
      this.gemT -= DT; if (this.gemT <= 0) { this.gemT += 7; if ([...this.items.values()].filter((i) => i.k === 'g').length < 14) this.drop('g', cx, cy); } // 바닥이 꽉 차 있던 동안은 밀리지 않고 그냥 건너뛰어요. 안 그러면 하나 주울 때마다 밀린 젬이 쏟아져요
      const s = [0, 0]; for (const u of this.u) s[u.team] += u.gems; this.score = s; const l = s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1;
      if (l >= 0 && s[l] >= 10) { if (!this.hold || this.hold.team !== l) this.hold = { team: l, until: this.t + 15 }; if (this.t >= this.hold.until) this.finish(l); } else this.hold = null;
    } else if (m === 'zone') { const on = [0, 1].map((t) => this.u.some((u) => u.team === t && !u.dead && Math.hypot(u.x - cx, u.y - cy) < 3)); if (on[0] !== on[1]) { const t = on[0] ? 0 : 1; this.score[t] += DT; if (this.score[t] >= 60) this.finish(t); } } else if (m === 'ball') this.stepBall(); else if (m === 'ko') this.stepKo(); else if (this.gas) { if (this.t > 25) { this.gas.r = Math.max(1.5, this.gas.r - DT * 0.23 * (this.t > 140 ? 1.6 : 1)); if (this.gas.r > this.W / 2 + 1) this.gas.r = this.W / 2 + 1; } }
  }
  again() { for (const u of this.u) { const s = this.spawns[u.team]; if (u.grip) this.ungrip(u); this.ungum(u); u.pup = null; u.air = false; u.dead = false; u.back = 0; if (u.mode) { u.mode = 0; this.remax(u); } u.hp = u.max; if (u.d.guard) u.sh = Math.max(u.sh, Math.round(u.d.guard * u.s.dmg)); u.x = s[0] + (u.slot - 1) * 1.6; u.y = s[1]; u.fx = {}; u.ammo = this.mag(u); u.nock = 0; u.moon = u.dash = u.q = u.spin = u.hose = u.tide = u.arms = u.dust = u.bless = u.nova = u.sap = u.pound = u.mir = u.nv = u.hkM = u.rmk = null; u.ice = u.rage = u.met = u.hold = u.orbN = u.gum = u.tug = u.hkF = 0; u.hkT = -9; u.kx = u.ky = 0; this.ev.push(['n', u.id, f2(u.x), f2(u.y)]); } }
  stepKo() { // 한 팀이 모두 쓰러지면 라운드 끝. 45초가 지나면 안개가 좁혀 와요
    const R = this.rd, t = this.t, on = [0, 1].map((q) => this.u.filter((u) => u.team === q && !u.dead)), el = t - R.t0;
    if (R.end) {
      if (t < R.end) return; const top = Math.max(...this.score); if (top >= 2 || R.n >= 5) return this.finish(this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1);
      for (const id of this.shots.keys()) this.ev.push(['x', id]); this.shots.clear(); for (const id of this.turs.keys()) this.ev.push(['T', id, 0]); this.turs.clear(); for (const u of this.u) { if (u.hex) { u.hex = null; this.ev.push(['hr', u.id]); } u.burn = u.shock = null; if (u.berry) { u.berry = 0; this.remax(u); } u.gasT = 0; }
      this.gates = []; this.zones = []; this.ponds = []; this.seas = []; this.icew = []; this.flours = []; this.shrines = []; this.moons = []; this.roots_ = []; this.gums = []; this.traps = []; this.stuck = []; this.gas = null; this.again(); for (const u of this.u) if (!P.free(this.g, u.x, u.y)) this.unstick(u); this.rd = { n: R.n + 1, t0: t, end: 0 }; this.wait = 3; this.ev.push(['rs', R.n + 1]); return;
    }
    if (el > 45) { const [x, y] = this.c; this.gas = this.gas || { r: this.H / 2 + 1, x, y }; this.gas.r = Math.max(1.2, this.gas.r - DT * 0.62); }
    if (on[0].length && on[1].length && el < 90) return;
    let w = on[0].length === on[1].length ? -1 : on[0].length > on[1].length ? 0 : 1; if (w < 0 && on[0].length) { const [a, b] = [0, 1].map((q) => on[q].reduce((n, u) => n + u.hp / u.max, 0)); w = Math.abs(a - b) < 0.01 ? -1 : a > b ? 0 : 1; }
    if (w >= 0) this.score[w]++; R.end = t + 2.6; this.ev.push(['rw', w, R.n]);
  }
  stepBall() {
    const b = this.ball, [cx, cy] = this.c;
    if (b.wait) { if (this.t < b.wait) return; b.wait = 0; Object.assign(b, { x: cx, y: cy, vx: 0, vy: 0, own: -1 }); this.g = this.g; this.again(); }
    if (b.own >= 0) { const u = this.u[b.own]; if (u.dead || u.tide || u.fx.stun > this.t) b.own = -1; else { b.x = u.x + Math.cos(u.ang) * 0.55; b.y = u.y + Math.sin(u.ang) * 0.55; } } else {
      for (let k = 0; k < 4; k++) { const nx = b.x + b.vx * DT / 4, ny = b.y + b.vy * DT / 4, goal = Math.abs(nx - cx) < 3.4; const bad = (x, y) => { if (y < 0 || y >= this.H) return !goal; const c = this.cell(x, y); return c === '#' || c === 'B' || c === 'M' || c === '^' || c === undefined; }, r = P.BALLR * 0.8; if (!k && bad(b.x, b.y) && b.by >= 0 && dist(this.u[b.by], b) < 1.2) { b.x = this.u[b.by].x; b.y = this.u[b.by].y; break; } /* 벽에 낀 공은 꺼내요 */ if (bad(nx + Math.sign(b.vx) * r, b.y)) b.vx *= -0.7; else b.x = nx; if (bad(b.x, ny + Math.sign(b.vy) * r)) b.vy *= -0.7; else b.y = ny; }
      b.vx *= b.f || 0.9; b.vy *= b.f || 0.9; if (Math.hypot(b.vx, b.vy) < 0.4) b.vx = b.vy = 0;
      for (const u of this.u) if (!u.dead && !u.air && !u.tide && !(u.id === b.by && this.t < b.lock) && dist(u, b) < 0.9) { b.own = u.id; b.by = u.id; break; }
    }
    if ((b.y < 0.6 || b.y > this.H - 0.6) && Math.abs(b.x - cx) < 3.6) { const t = b.y < 1 ? 0 : 1; this.score[t]++; this.ev.push(['G', t]); b.own = -1; b.vx = b.vy = 0; if (this.score[t] >= 2) this.finish(t); else b.wait = this.t + 2.5; }
  }
  timeUp() {
    if (this.M.raid) { this.finish(1); this.over.crash = 1; this.ev.push(['zc']); return; } // 두 지구가 부딪혀요
    if (this.M.surv) { const left = [...new Set(this.u.filter((u) => !u.dead).map((u) => u.team))].sort((a, b) => this.teamHp(a) - this.teamHp(b)); this.rank.push(...left); return this.finish(); }
    if (this.mode === 'safe') { const [a, b] = this.safes; return this.finish(a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1); }
    const [a, b] = this.score; this.finish(Math.abs(a - b) < 0.01 ? -1 : a > b ? 0 : 1);
  }
  teamHp(t) { return this.u.filter((u) => u.team === t && !u.dead).reduce((a, u) => a + u.hp, 0); }

  // ----- 보스: 닥터둠 -----
  mark(u, x, y, r, t, dmg, knock, rock) { // 빨간 동그라미로 먼저 알려 주고, 잠시 뒤에 떨어져요. rock: 하늘에서 지구 조각이 떨어지는 모습
    this.marks.push({ x, y, r, at: this.t + t }); this.ev.push(rock ? ['kr', f2(x), f2(y), r, t] : ['tg', f2(x), f2(y), r, t]);
    this.later.push({ at: this.t + t, f: () => { if (u.dead) return; this.ev.push(rock ? ['kx', f2(x), f2(y), r] : ['zt', f2(x), f2(y), r]); this.boom(u, { dmg, r, knock }, x, y, true); } });
  }
  king(u) {
    const A = u.ai, t = this.t, D = P.BY.storm, V = this.lv, L = this.u.filter((o) => !o.team && !o.dead); if (this.marks.length) this.marks = this.marks.filter((q) => q.at > t);
    if (A.gone) { u.dx = u.dy = 0; return; } if (!L.length) { u.dx = u.dy = 0; return; }
    const near = [...L].sort((p, q) => dist(p, u) - dist(q, u))[0]; if (!A.T || A.T.dead || t > A.Tt) { A.T = this.rnd() < 0.6 ? near : L[Math.floor(this.rnd() * L.length)]; A.Tt = t + 4; }
    const T = A.T, hp = u.hp / u.max, mad = hp < 0.5; if (mad && !A.mad) { A.mad = true; this.ev.push(['rg', u.id]); A.at = t + 1; A.inc = t + 1; }
    if (A.inc && t >= A.inc) { A.inc = t + 24; A.stop = t + D.inc.t; A.at = t + D.inc.t + 0.8; this.marks.push({ x: u.x, y: u.y, r: D.inc.r, at: t + D.inc.t }); this.ev.push(['kc', u.id, 'raise', D.inc.t]); return this.incursion(u, D.inc); } // 화가 나면 지구를 떨어뜨려요. 24초마다 다시
    if (hp < [0.72, 0.36][A.call || 0]) { A.call = (A.call || 0) + 1; this.ev.push(['cl']); this.u.filter((o) => o.team && !o.big && o.dead).forEach((o, k) => { const an = k * 2.094 + this.rnd(); o.x = u.x + Math.cos(an) * 1.8; o.y = u.y + Math.sin(an) * 1.8; if (!P.free(this.g, o.x, o.y)) this.unstick(o); o.dead = false; o.hp = o.max; o.ammo = 1; o.kx = o.ky = 0; o.hist = []; o.fx = { safe: t + 1 }; this.ev.push(['n', o.id, f2(o.x), f2(o.y)]); }); }
    if (t < (A.stop || 0)) u.dx = u.dy = 0; else { if (++A.n % 3 === 0) this.steer(u, this.walkTo(u, T.x, T.y, 2.2)); if (u.dx || u.dy) this.smash(u.x + u.dx * 0.8, u.y + u.dy * 0.8, 0.9); } // 벽은 부수고 지나가요
    if (t < (A.at ||= 2.5)) return; const K = V.k, gap = (mad ? 1.6 : 2.2) * V.gap; let k = K[A.k = ((A.k ?? -1) + 1) % K.length]; if (k === 'slam' && dist(near, u) > 3.4) k = 'fan';
    A.at = t + gap; this.spell(u, k, T, L, mad, gap);
  }
  spell(u, k, T, L, mad, gap) { // 공격 하나. A.stop = 서 있는 시간, A.at = 다음 공격
    const A = u.ai, t = this.t, D = P.BY.storm, B = D.atk, ok = () => !u.dead, face = (o) => (u.ang = Math.atan2(o.y - u.y, o.x - u.x)), cast = (n, s) => this.ev.push(['kc', u.id, n, f2(s)]), after = (s, f) => this.later.push({ at: t + s, f: () => { if (ok()) f(); } });
    const fan = (n, sp) => { const an = face(T); u.seen = t; this.ev.push(['s', u.id, 'atk', f2(an)]); for (let k = 0; k < n; k++) { const q = an + (k / (n - (sp > 6 ? 0 : 1)) - 0.5) * sp; this.bullet(u, B, u.x + Math.cos(q) * 0.9, u.y + Math.sin(q) * 0.9, q, true); } };
    const bolt = () => { for (const o of L) if (!o.dead) this.mark(u, o.x + (o.mx || 0) * 0.45, o.y + (o.my || 0) * 0.45, D.erupt.r, D.erupt.t, D.erupt.dmg); };
    if (k === 'fan') return fan(mad ? 7 : 5, mad ? 1.2 : 0.9);
    if (k === 'ring') { A.stop = t + 0.5; return fan(mad ? 18 : 14, 6.2832); }
    if (k === 'slam') { A.stop = t + 1.3; cast('slam', D.slam.t); return this.mark(u, u.x, u.y, D.slam.r, D.slam.t, D.slam.dmg, D.slam.knock); }
    if (k === 'spirit') { const an = face(T); A.stop = t + 0.4; this.ev.push(['s', u.id, 'atk', f2(an)]); for (let q = 0; q < D.spirit.n; q++) { const w = an + (q - 1) * 0.6; this.bullet(u, D.spirit, u.x + Math.cos(w), u.y + Math.sin(w), w, true); } return; }
    if (k === 'bolt') { A.stop = t + 0.6; cast('raise', 0.6); bolt(); if (mad) after(0.6, bolt); return; }
    if (k === 'lance') { // 바닥에 긴 줄이 그려지고, 그 줄을 따라 빛의 창이 지나가요
      const a = D.lance, n = mad ? 2 : 1; A.stop = t + a.t + (n - 1) * a.gap; A.at = A.stop + gap * 0.7; const go = () => { const l = L.filter((o) => !o.dead); if (!l.length) return; face(l[0]); cast('point', a.t); for (const o of l) { const an = Math.atan2(o.y - u.y, o.x - u.x); this.lance(u, a, an); } }; go(); for (let q = 1; q < n; q++) after(q * a.gap, go); return;
    }
    if (k === 'rain') { // 지구 조각이 비처럼 쏟아져요. 셋 중 둘은 사람 발밑, 하나는 둘레
      const a = D.rain; A.stop = t + 1; A.at = t + a.n * a.gap + gap; cast('raise', a.n * a.gap); const one = (q) => { const l = this.u.filter((o) => !o.team && !o.dead); if (!l.length) return; const o = l[q % l.length], w = this.rnd() * 6.28, d = q % 3 === 2 ? 2.5 + this.rnd() * 2.5 : this.rnd() * 0.8; this.mark(u, o.x + (o.mx || 0) * 0.4 + Math.cos(w) * d, o.y + (o.my || 0) * 0.4 + Math.sin(w) * d, a.r, a.t, a.dmg, 0, 1); }; one(0); for (let q = 1; q < a.n; q++) after(q * a.gap, () => one(q)); return;
    }
    if (k === 'beam') { // 광선 여러 줄이 천천히 돌아요. 도는 쪽으로 따라 걸으면 안 맞아요
      const a = D.beam, d = this.rnd() < 0.5 ? 1 : -1, a0 = face(T) + d * 0.35 + Math.PI / a.n; this.sweep = { u, a, a0, d, t0: t + a.tele, end: t + a.tele + a.t, hit: new Map() }; A.stop = t + a.tele + a.t; A.at = A.stop + gap * 0.6; cast('beam', a.tele + a.t); this.ev.push(['zb', u.id, f2(u.x), f2(u.y), f2(a0), d]); return;
    }
    if (k === 'safe') { // 보호막 두 곳만 빼고 모두 터져요
      const a = D.safe, S = []; const mid = L.reduce((q, o) => [q[0] + o.x / L.length, q[1] + o.y / L.length], [0, 0]), w0 = Math.atan2(mid[1] - u.y, mid[0] - u.x);
      for (let q = 0; q < a.n; q++) { let p = null; for (let i = 0; i < 24 && !p; i++) { const w = w0 + q * Math.PI * 0.75 + (this.rnd() - 0.5) * (0.8 + i * 0.25), r = 3.6 + this.rnd() * 2.6, x = u.x + Math.cos(w) * r, y = u.y + Math.sin(w) * r; if (x > 1 && y > 1 && x < this.W - 1 && y < this.H - 1 && P.free(this.g, x, y)) p = { x, y, r: a.r }; } S.push(p || { x: Math.max(1, Math.min(this.W - 1, u.x + (q ? -3 : 3))), y: u.y, r: a.r }); }
      this.haven = { x: u.x, y: u.y, R: a.R, S, at: t + a.t }; A.stop = t + a.t + 0.3; A.at = A.stop + gap; cast('burst', a.t); this.ev.push(['ks', u.id, f2(u.x), f2(u.y), a.R, a.t, ...S.map((q) => [f2(q.x), f2(q.y), q.r])]);
      after(a.t, () => { this.ev.push(['kS', f2(u.x), f2(u.y), a.R]); const n = this.dmgOf(u, a); for (const o of this.foes(u.team)) if (dist(o, u) < a.R && !S.some((q) => Math.hypot(o.x - q.x, o.y - q.y) < q.r + 0.2)) this.strike(o, n, u, {}, true, o.x - u.x, o.y - u.y); }); return;
    }
    if (k === 'warp') { // 사라졌다가 사람 옆에 나타나 내려찍어요
      const a = D.warp, o = L[Math.floor(this.rnd() * L.length)], x0 = u.x, y0 = u.y, w = this.rnd() * 6.28; let x = o.x + Math.cos(w) * 0.9, y = o.y + Math.sin(w) * 0.9; x = Math.max(1.5, Math.min(this.W - 1.5, x)); y = Math.max(1.5, Math.min(this.H - 1.5, y));
      A.gone = true; u.fx.safe = t + a.t; A.stop = t + a.t + a.hit + 0.2; A.at = A.stop + gap * 0.55; this.ev.push(['kw', u.id, f2(x0), f2(y0), f2(x), f2(y), a.t]);
      this.later.push({ at: t + a.t, f: () => { A.gone = false; if (!ok()) return; this.smash(x, y, 1.4); u.x = x; u.y = y; u.hist = []; cast('slam', a.hit); this.mark(u, x, y, a.r, a.hit, a.dmg, a.knock); } }); return;
    }
    if (k === 'spiral') { const a = D.spiral, a0 = this.rnd() * 6.28, d = this.rnd() < 0.5 ? 1 : -1; A.stop = t + a.n * a.gap + 0.2; A.at = A.stop + gap; cast('beam', a.n * a.gap); for (let q = 0; q < a.n; q++) after(0.25 + q * a.gap, () => { for (let i = 0; i < a.arms; i++) { const an = a0 + d * q * a.turn + i * 6.2832 / a.arms; this.bullet(u, B, u.x + Math.cos(an) * 1.1, u.y + Math.sin(an) * 1.1, an, true); } }); }
  }
  lance(u, a, an) { // 창 한 줄
    const c = Math.cos(an), s = Math.sin(an), x = u.x, y = u.y, q = { x, y, c, s, len: a.len, w: a.w, at: this.t + a.t }; (this.lanes = this.lanes.filter((l) => l.at > this.t)).push(q); this.ev.push(['kl', f2(x), f2(y), f2(an), a.len, a.w, a.t]);
    this.later.push({ at: this.t + a.t, f: () => { if (u.dead) return; const n = this.dmgOf(u, a); for (const o of this.foes(u.team)) if (this.inLane(q, o, 0.3)) this.strike(o, n, u, {}, true, 0, 0); } });
  }
  inLane(q, o, ex) { const dx = o.x - q.x, dy = o.y - q.y, f = dx * q.c + dy * q.s; return f > -0.2 && f < q.len && Math.abs(dy * q.c - dx * q.s) < q.w / 2 + ex; }
  stepSweep() {
    const S = this.sweep, { u, a } = S, t = this.t; if (u.dead || t > S.end) { this.sweep = null; return; } if (t < S.t0) return; const an = S.a0 + S.d * a.spin * (t - S.t0);
    for (const o of this.foes(u.team)) { if (t - (S.hit.get(o.id) ?? -9) < a.gap) continue; for (let k = 0; k < a.n; k++) { const q = an + k * 6.2832 / a.n; if (this.inLane({ x: u.x, y: u.y, c: Math.cos(q), s: Math.sin(q), len: a.len, w: a.w }, o, 0.28)) { S.hit.set(o.id, t); this.strike(o, this.dmgOf(u, a), u, {}, true, 0, 0); break; } } }
  }
  // ----- 보스: 심연의 암흑. 달의 칼날(P.MOON)을 하나씩 써요 -----
  abyss(u) {
    const A = u.ai, t = this.t, L = this.u.filter((o) => !o.team && !o.dead), hp = u.hp / u.max, F = u.d.ph; if (!L.length) { u.dx = u.dy = 0; return; }
    const near = [...L].sort((p, q) => dist(p, u) - dist(q, u))[0]; if (!A.T || A.T.dead || t > A.Tt) { A.T = this.rnd() < 0.5 ? near : L[Math.floor(this.rnd() * L.length)]; A.Tt = t + 5; }
    let n = 0; while (n + 1 < F.length && hp < F[n + 1].hp) n++; if (n > (A.ph || 0) && t >= (A.stop || 0)) { A.ph = n; A.k = -1; A.at = t + 1.4; A.stop = t + 1.2; this.ev.push(['aP', u.id, n]); }
    if (t < (A.stop || 0)) u.dx = u.dy = 0; else { if (++A.n % 3 === 0) this.steer(u, dist(A.T, u) > 2.2 ? [A.T.x - u.x, A.T.y - u.y] : [0, 0]); this.devour(u, 1.7); } // 벽을 삼키며 곧장 다가와요
    if (t < (A.at ||= 2.2)) return; const K = F[A.ph || 0]; let k = K.k[A.k = ((A.k ?? -1) + 1) % K.k.length], T = A.T, far = dist(T, u);
    if (k === 'halo_guard' && dist(near, u) > 4) k = 'crescent'; if (k === 'moon_tide' && dist(near, u) > 6.5) k = 'moon_rain'; if (k === 'crescent' && far > 9) k = 'twin_chain';
    A.at = t + this.blade(u, k, k === 'halo_guard' ? near : T) + K.gap * this.lv.gap;
  }
  devour(u, r) { for (let j = Math.floor(u.y - r); j <= u.y + r; j++) for (let i = Math.floor(u.x - r); i <= u.x + r; i++) { const c = this.g[j] && this.g[j][i]; if (!c || c === '.' || c === '~' || Math.hypot(i + 0.5 - u.x, j + 0.5 - u.y) > r) continue; this.boxes.delete(j * this.W + i); this.g[j][i] = '.'; this.ev.push(['w', i, j]); this.fields.clear(); } }
  blade(u, k, T) { // 스킬 하나를 시작하고, 끝날 때까지 걸리는 시간을 돌려줘요
    const m = P.MOON[k], a = Math.atan2(T.y - u.y, T.x - u.x), q = { k, a, x: u.x, y: u.y, at: this.t + m.w, n: 0, hit: new Set() }; if (m.back) { q.x = T.x - Math.cos(a) * m.back * m.s; q.y = T.y - Math.sin(a) * m.back * m.s; }
    u.ang = a; u.seen = this.t; u.ai.stop = q.at + m.d; if (m.guard) { u.fx.shield = q.at + m.d; u.fx.shieldN = m.guard; }
    q.h = m.h.map((h, i) => ({ h, at: q.at + h.t, i })).sort((p, r) => p.at - r.at); q.end = Math.max(q.at + m.d, q.h[q.h.length - 1].at); q.u = u; this.blades.push(q); this.ev.push(['ab', k, f2(q.x), f2(q.y), f2(a)]); return m.w + m.d;
  }
  stepBlades() {
    const t = this.t; for (const q of this.blades) {
      const m = P.MOON[q.k], u = q.u; if (m.pull && t > q.at - 0.4 && t < q.end) for (const o of this.foes(u.team)) { const d = Math.hypot(o.x - q.x, o.y - q.y); if (o.tur || o.dash || o.air || o.fx.safe > t || d > m.pull[0] || d < 1) continue; P.move(this.g, o, (q.x - o.x) / d * m.pull[1] * DT, (q.y - o.y) / d * m.pull[1] * DT); }
      while (q.n < q.h.length && q.h[q.n].at <= t) { const { h, i } = q.h[q.n++], n = h.dmg * u.s.dmg; for (const o of [...this.foes(u.team)]) { const id = (h.g || i) + ':' + (o.tur ? 't' : '') + o.id; if (q.hit.has(id) || !P.moonIn(q, m.s, h, o.x, o.y, 0.22)) continue; q.hit.add(id); this.strike(o, n, u, h.knock ? { knock: h.knock } : {}, true, o.x - q.x, o.y - q.y); } }
    }
    this.blades = this.blades.filter((q) => q.end > t || q.n < q.h.length);
  }
  hot(x, y, ahead = 1.35, ex = 0.45) { const t = this.t; for (const q of this.blades) for (let i = q.n; i < q.h.length; i++) if (q.h[i].at < t + ahead + (q.k === 'eclipse' ? 2 : 0) && P.moonIn(q, P.MOON[q.k].s, q.h[i].h, x, y, ex)) return true; return false; }
  shun(u) { // 로봇: 맞을 자리에 있으면 가장 가까운 안전한 곳으로
    if (!this.hot(u.x, u.y)) return null; const n = u.id * 0.7; for (const d of [1, 2, 3, 4.5, 6]) for (let k = 0; k < 12; k++) { const w = n + k * 0.5236, x = u.x + Math.cos(w) * d, y = u.y + Math.sin(w) * d; if (x > 1 && y > 1 && x < this.W - 1 && y < this.H - 1 && P.free(this.g, x, y) && !this.hot(x, y)) return this.walkTo(u, x, y, 0.2); } return [u.x - this.blades[0].x, u.y - this.blades[0].y];
  }
  // 레이드 로봇이 피하는 법: 갈 방향을 돌려줘요
  dodge(u) {
    if (this.blades.length) return this.shun(u); const t = this.t, H = this.haven, S = this.sweep, b = this.u.find((v) => v.big);
    if (H && H.at > t && Math.hypot(u.x - H.x, u.y - H.y) < H.R + 0.5) { const q = [...H.S].sort((p, r) => dist(p, u) - dist(r, u))[0]; return dist(q, u) < q.r * 0.6 ? [0, 0] : this.walkTo(u, q.x, q.y, 0.4); }
    const D = this.marks.find((q) => q.at > t && Math.hypot(q.x - u.x, q.y - u.y) < q.r + 0.5); if (D) return [u.x - D.x || 0.1, u.y - D.y];
    const l = this.lanes.find((q) => q.at > t && this.inLane(q, u, 0.5)); if (l) { const k = (u.y - l.y) * l.c - (u.x - l.x) * l.s < 0 ? -1 : 1; return [-l.s * k, l.c * k]; }
    if (S && dist(u, b) < S.a.len) { const st = 6.2832 / S.a.n, an = S.a0 + S.d * S.a.spin * Math.max(0, t - S.t0), m = Math.atan2(u.y - b.y, u.x - b.x), gap = ((((m - an) * S.d) % st) + st) % st, r = Math.hypot(u.x - b.x, u.y - b.y); if (gap < st * 0.55) return [-Math.sin(m) * S.d - (r > 3.5 ? Math.cos(m) * 0.5 : 0), Math.cos(m) * S.d - (r > 3.5 ? Math.sin(m) * 0.5 : 0)]; }
    return null;
  }

  // ----- 로봇 -----
  field(gx, gy, swim) { // 목표까지 남은 칸 수
    gx = Math.max(0, Math.min(this.W - 1, Math.floor(gx))); gy = Math.max(0, Math.min(this.H - 1, Math.floor(gy))); const k = gy * this.W + gx, key = swim ? -1 - k : k; let f = this.fields.get(key); if (f) return f;
    if (this.fields.size > 300) this.fields.clear(); const W = this.W, H = this.H, q = new Int32Array(W * H); f = new Int16Array(W * H).fill(-1); f[k] = 0; q[0] = k; let m = 1;
    for (let i = 0; i < m; i++) { const c = q[i], x = c % W, y = (c - x) / W; for (let s = 0; s < 4; s++) { const a = x + (s === 0 ? 1 : s === 1 ? -1 : 0), b = y + (s === 2 ? 1 : s === 3 ? -1 : 0), n = b * W + a; if (a >= 0 && b >= 0 && a < W && b < H && f[n] < 0 && (!P.solid(this.g[b][a]) || (swim && this.g[b][a] === '~'))) { f[n] = f[c] + 1; q[m++] = n; } } }
    this.fields.set(key, f); return f;
  }
  walkTo(u, x, y, stop = 0.4) {
    if (Math.hypot(u.x - x, u.y - y) < stop) return [0, 0];
    const no = (c) => P.solid(c) && !(u.swim && c === '~'), f = this.field(x, y, u.swim), cx = Math.floor(u.x), cy = Math.floor(u.y); let b = null, bv = f[cy * this.W + cx]; if (bv < 0) bv = 9999; if (bv <= 1) return [x - u.x, y - u.y];
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = cx + a, ny = cy + c; if (nx < 0 || ny < 0 || nx >= this.W || ny >= this.H) continue; const v = f[ny * this.W + nx]; if (v < 0) continue; if (a && c && (no(this.g[cy][nx]) || no(this.g[ny][cx]))) continue; const w = v + (a && c ? -0.2 : 0); if (w < bv) { bv = w; b = [nx + 0.5 - u.x, ny + 0.5 - u.y]; } }
    return b || [x - u.x, y - u.y];
  }
  // 브롤볼: 공 몰기, 패스, 슛, 빈자리로 뛰기, 수비. 걸어갈 곳을 돌려주고, 공을 찼으면 null
  soccer(u, foe, fd) {
    const b = this.ball, A = u.ai, t = this.t, H = this.H, cx = this.c[0], dir = u.team ? 1 : -1, gy = u.team ? H : 0, R = P.KICK.n[2], mates = this.u.filter((o) => o !== u && o.team === u.team && !o.dead && !o.tide), foes = this.u.filter((o) => o.team !== u.team && !o.dead && !this.boxed(o) && this.sees(u.team, o)); A.run = A.press = false;
    const open = (p, q, w = 1.15) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return !foes.some((o) => { const f = ((o.x - p.x) * dx + (o.y - p.y) * dy) / l; return f > 0.3 && f < l + 0.4 && Math.abs((o.x - p.x) * dy - (o.y - p.y) * dx) / l < w; }); }; // 이 길을 막는 상대가 없는지
    const room = (q) => foes.reduce((m, o) => Math.min(m, dist(o, q)), 9), ahead = (o) => (o.y - u.y) * dir; // 둘레가 얼마나 비었는지, 나보다 얼마나 앞에 있는지
    if (b.own === u.id) {
      if (A.ballT == null || !A.had) { A.ballT = t + 0.35 + this.rnd() * 0.35; A.had = true; } const d = Math.abs(gy - u.y), sup = u.sup >= 1, spots = [0, -1.4, 1.4, -2.5, 2.5].map((k) => ({ x: cx + k, y: gy - dir * 0.6 })), hit = (r) => spots.find((q) => dist(q, u) < r && this.los(u, q) && open(u, q, 0.95));
      if (t > A.ballT) {
        let q = hit(R - 0.3); if (q || (sup && d < 14 && (q = hit(15)))) { const far = dist(q, u) > R - 0.3; this.fire(u, q.x - u.x + (this.rnd() - 0.5) * A.err * 3, gy + dir - u.y, far); A.had = false; return null; } // 슛!
        // 패스: 앞에 있거나 둘레가 빈 우리 편에게. 내가 막혔을수록 빨리 넘겨요. 사람 친구에게 조금 더 잘 줘요
        const hot = room(u) < 3.2, me = -d * 0.16 + Math.min(room(u), 6) * 0.5; let best = null, bv = hot ? 0.1 : 1.1;
        for (const o of mates) { const T = dist(o, u) / 11, q = { x: o.x + (o.mx || 0) * T, y: o.y + (o.my || 0) * T, o }, l = dist(q, u); if (l < 2.2 || l > R - 0.2 || !this.los(u, q) || !open(u, q)) continue; const v = -Math.abs(gy - q.y) * 0.16 + Math.min(room(q), 6) * 0.5 - me + (o.uid ? 0.5 : 0) + (ahead(o) > 1 ? 0.6 : ahead(o) < -3 ? -0.8 : 0) - (A.from === o.id && t < A.fromT ? 1.2 : 0); if (v > bv) { bv = v; best = q; } }
        if (best) { this.fire(u, best.x - u.x, best.y - u.y, false); b.to = best.o.id; b.toT = t + 1.3; A.had = false; if (best.o.ai) { best.o.ai.from = u.id; best.o.ai.fromT = t + 2.5; } return null; }
        if (hot && fd < 1.8 && this.rnd() < 0.12) { this.fire(u, (cx - u.x) * 0.5 + (this.rnd() - 0.5) * 5, dir * 5, false); A.had = false; return null; } // 뺏기기 직전이면 앞으로 걷어내요
      }
      const near = foes.filter((o) => (o.y - u.y) * dir > -1 && dist(o, u) < 5).sort((p, q) => dist(p, u) - dist(q, u))[0]; // 앞을 막는 상대는 옆으로 돌아가요
      if (near && d > 5) { const sd = Math.abs(near.x - u.x) > 0.4 ? Math.sign(u.x - near.x) : (u.x < cx ? 1 : -1), x = Math.max(2, Math.min(this.W - 2, u.x + sd * 3)), y = u.y + dir * 2.2; if (P.free(this.g, x, y, u.swim)) return [x, y]; }
      return [cx, gy - dir * 2];
    }
    A.had = false; const o = b.own >= 0 ? this.u[b.own] : null;
    if (o && o.team === u.team) { // 우리 편 공: 하나는 앞에서 받을 자리로, 하나는 뒤를 지켜요
      A.run = true; const L = mates.filter((m) => m !== o && !m.uid).concat(u).sort((p, q) => p.id - q.id), front = L[0] === u;
      if (!A.sp || t > A.spT) { let bv = -99; for (let k = 0; k < 14; k++) { const q = { x: 2 + this.rnd() * (this.W - 4), y: o.y + dir * (front ? 2.5 + this.rnd() * 3.5 : -1.5 + this.rnd() * 3) }; if (q.y < 1.5 || q.y > H - 1.5 || !P.free(this.g, q.x, q.y, u.swim)) continue; const l = dist(q, o); if (l < 2.5 || l > R) continue; const v = Math.min(room(q), 5) + (this.los(o, q) ? 2 : 0) + (open(o, q) ? 2 : 0) - dist(q, u) * 0.25 - (mates.some((m) => m !== o && dist(m, q) < 3) ? 2 : 0); if (v > bv) { bv = v; A.sp = [q.x, q.y]; } } A.spT = t + 0.7 + this.rnd() * 0.5; }
      return A.sp || [cx, o.y + dir * 3];
    }
    const L = this.u.filter((m) => m.team === u.team && !m.dead && !m.uid).sort((p, q) => dist(p, b) - dist(q, b)), k = L.indexOf(u);
    if (!o) { // 주인 없는 공: 받기로 한 사람과 가장 가까운 로봇이 뛰어가요
      if (b.to === u.id && t < b.toT) return [b.x + b.vx * 0.15, b.y + b.vy * 0.15]; const mine = b.to != null && t < b.toT && this.u[b.to].team === u.team; if (!mine && k === 0) return [b.x + b.vx * 0.12, b.y + b.vy * 0.12];
      return k <= 1 ? [Math.max(2, Math.min(this.W - 2, b.x + (b.x < cx ? 4 : -4))), b.y + dir * (mine ? 3 : -1)] : [cx + (b.x - cx) * 0.4, (b.y + (H - gy)) / 2];
    }
    if (k === 0) { A.press = dist(u, o) > this.atkOf(u).range * 0.8; return [o.x, o.y]; } // 상대 공: 가장 가까운 로봇이 붙고
    if (k === L.length - 1) return [cx + (o.x - cx) * 0.5, H - gy + dir * Math.max(2.5, Math.abs(o.y - (H - gy)) * 0.45)]; // 마지막 로봇은 골문 앞을 막아요
    return [o.x + (o.x < cx ? 2 : -2), o.y - dir * 2];
  }
  think(u) {
    if (u.pup) return; const A = u.ai; if (++A.n % 3) return; const t = this.t, dim = this.blind(u), foes = this.u.filter((o) => o.team !== u.team && !o.dead && !this.boxed(o) && this.sees(u.team, o) && !(dim && dist(o, u) > P.BLIND)).sort((a, b) => dist(a, u) - dist(b, u)), foe = foes[0], fd = foe ? dist(foe, u) : 99;
    if (u.tide) { if (foe) u.steer = [foe.x - u.x, foe.y - u.y, t]; return; }
    const a0 = this.atkOf(u), a = a0.k === 'fist' ? this.nextFist(u, a0) : a0, rg = a.range * u.s.rng, low = u.hp < u.max * 0.32, [cx, cy] = this.c; let go = [cx, cy], stop = 0.5;
    const spread = (r) => { if (!A.off || t > A.offT) { const q = this.rnd() * 6.28; A.off = [Math.cos(q) * r, Math.sin(q) * r]; A.offT = t + 2 + this.rnd() * 3; } return A.off; };
    const item = [...this.items.values()].filter((i) => i.own == null || (i.own === u.id && (i.k !== 'p' || u.ammo < 2))).sort((p, q) => dist(p, u) - dist(q, u))[0], base = this.spawns[u.team];
    if (this.mode === 'gem') { const o = spread(3); go = item && dist(item, u) < 9 ? [item.x, item.y] : [cx + o[0], cy + o[1]]; const H = this.hold, top = (q) => this.u.filter((v) => v.team === q && !v.dead && v.gems).sort((p, r) => r.gems - p.gems)[0]; if (H && H.team === u.team && u === top(u.team)) go = [base[0] + o[0] * 1.2, (base[1] * 2 + cy) / 3 + o[1] * 0.8]; /* 이기는 중: 젬이 가장 많은 로봇만 뒤로 빠져서 계속 움직여요 */ else if (H && H.team !== u.team && top(H.team) && !low) { const e = top(H.team); go = [e.x + o[0] * 0.4, e.y + o[1] * 0.4]; } /* 지는 중: 젬을 많이 든 상대를 쫓아가요 */ else if (u.gems >= 5) go = [cx + o[0], cy + (base[1] - cy) * 0.3 + o[1]]; } else if (this.mode === 'zone') { const o = spread(1.8); go = [cx + o[0], cy + o[1]]; } else if (this.rd) { const o = spread(4), g = this.gas, mate = this.u.find((v) => v !== u && v.team === u.team && !v.dead && dist(v, u) > 7); go = g && Math.max(Math.abs(u.x - cx), Math.abs(u.y - cy)) > g.r - 3 ? [cx, cy] : foe && !low ? [foe.x, foe.y] : mate && !foe ? [mate.x, mate.y] : [cx + o[0], cy + o[1] + (u.team ? -3 : 3)]; } else if (this.mode === 'star') { const o = spread(4); go = foe && !low ? [foe.x, foe.y] : [cx + o[0], cy + o[1] + (u.team ? -4 : 4)]; } else if (this.mode === 'safe') { const m = this.safes[u.team], e = this.safes[1 - u.team], def = u.slot === 0 && this.u.some((o) => o.team !== u.team && !o.dead && dist(o, m) < 11); if (def) { const o = spread(2.5); go = [m.x + o[0], m.y + (u.team ? 3 : -3) + o[1] * 0.5]; } else { go = [e.x, e.y + (u.team ? -2.5 : 2.5)]; stop = Math.max(0.6, Math.min(rg * 0.8, rg - 1.7)); } if (!def && dist(u, e) < rg + 1 && (fd > rg || this.rnd() < 0.5) && u.ammo >= 1 && this.rnd() < 0.6) { this.fire(u, e.x - u.x, e.y - u.y, u.sup >= 1 && ['shot', 'lob', 'dash', 'royal'].includes(u.d.sup.k)); return this.steer(u, [0, 0]); } } else if (this.mode === 'ball') {
      const q = this.soccer(u, foe, fd); if (!q) return; go = q; stop = 0.1;
    } else if (this.gas) {
      const g = this.gas, danger = Math.max(Math.abs(u.x - cx), Math.abs(u.y - cy)) > g.r - 3; let bx = null, bd = 10; if (!foe || fd > 6) for (const i of this.boxes.keys()) { const x = i % this.W + 0.5, y = Math.floor(i / this.W) + 0.5, d = Math.hypot(x - u.x, y - u.y); if (d < bd && Math.max(Math.abs(x - cx), Math.abs(y - cy)) < g.r - 2) { bd = d; bx = [x, y]; } }
      const o = spread(Math.min(9, g.r * 0.6)), mate = this.u.find((v) => v !== u && v.team === u.team && !v.dead); go = danger ? [cx + o[0] * 0.5, cy + o[1] * 0.5] : item && dist(item, u) < 8 ? [item.x, item.y] : bx || (foe && !low && fd < 7 ? [foe.x, foe.y] : mate && u.slot ? [mate.x, mate.y] : [cx + o[0], cy + o[1]]);
      if (!danger && bx && go === bx) { const see = this.los(u, { x: u.x + (bx[0] - u.x) * 0.8, y: u.y + (bx[1] - u.y) * 0.8 }); stop = see ? Math.max(0.9, rg * 0.7) : 0.9; if (bd < rg && u.ammo >= 1.2 && see) { this.fire(u, bx[0] - u.x, bx[1] - u.y, false); return this.steer(u, [0, 0]); } }
      if (danger) stop = 0.5;
    }
    if (this.M.raid) { const o = this.u.find((v) => v.big), q = u.team ? this.u.filter((v) => !v.team && !v.dead).sort((p, r) => dist(p, u) - dist(r, u))[0] : o; if (q) { go = [q.x, q.y]; stop = rg * 0.7; } const D = !u.team && this.dodge(u); if (D && this.rnd() > A.err) return this.steer(u, D); }
    let v = this.walkTo(u, go[0], go[1], stop); const carry = this.ball && this.ball.own === u.id;
    if (foe && !carry) {
      const see = a.k === 'lob' || a.k === 'mist' || u.d.id === 'horn' || u.fx.ghost > t || this.los(u, foe), want = rg * (rg < 4.2 ? 0.55 : 0.78);
      if (low && fd < 7) { v = [u.x - foe.x, u.y - foe.y]; const l = Math.hypot(...v) || 1; if (!P.free(this.g, u.x + v[0] / l * 0.7, u.y + v[1] / l * 0.7, u.swim)) v = this.walkTo(u, base[0], base[1]); } else if (fd < (this.safes && u.slot ? rg * 0.6 : rg + 2) && !(this.ball && (this.ball.own < 0 || (A.run && fd > rg * 0.75) || A.press)) && !(this.gas && Math.max(Math.abs(u.x - cx), Math.abs(u.y - cy)) > this.gas.r - 1)) { if (!A.sT || t > A.sT) { A.sT = t + 0.5 + this.rnd(); A.side = this.rnd() < 0.5 ? 1 : -1; } const dx = (foe.x - u.x) / fd, dy = (foe.y - u.y) / fd, k = !see || fd > want + 0.5 ? 1 : fd < want - 0.8 ? -0.9 : 0; if (k === 1) { const w = this.walkTo(u, foe.x, foe.y), l = Math.hypot(...w) || 1; v = [w[0] / l - dy * A.side * 0.5, w[1] / l + dx * A.side * 0.5]; } else v = [dx * k - dy * A.side, dy * k + dx * A.side]; }
      if (u.grip) { const g = u.d.atk.grab, o = u.grip.k === 'foe' ? foes.find((q) => q !== u.grip.o && dist(q, u) < g.range) : foe; if (t > u.grip.t0 + 0.35 && (o ? dist(o, u) < g.range : u.grip.k === 'foe')) { const e = o || { x: u.x * 2 - foe.x, y: u.y * 2 - foe.y }; this.fire(u, e.x + (e.mx || 0) * g.fly * 0.7 - u.x, e.y + (e.my || 0) * g.fly * 0.7 - u.y, false); } }
      else if (a.emp && u.ammo >= 1 && u.cool <= t && t > (A.fT || 0) && fd < rg && this.rnd() < 0.3) { const o = this.scrapNear(u, 4); if (o && this.fire(u, o.x - u.x, o.y - u.y, false)) A.fT = t + 0.5; } // 가까운 벽을 뽑아서 던져요
      if (u.hyp >= 1 && fd < rg + 1) this.hyper(u);
      if (u.d.atk.k === 'reach' && !carry && !u.rz && this.rnd() < 0.15) { const G = u.s.st.gum, g = u.d.gad[u.kit.g], go2 = low ? fd < 4 : fd > rg + 0.5 && fd < 9; if (go2 && ((G && u.gum >= 1 && u.ammo >= 1) || (g && g.k === 'sling' && u.gadT <= t))) { const p = this.slingSpot(u, foe, low, 8); if (p) { if (g && g.k === 'sling' && u.gadT <= t) this.gadget(u, p[0], p[1]); else { u.hook = 1; this.fire(u, p[0], p[1], false); u.hook = 0; } } } }
      if (u.d.gad[u.kit.g] && u.d.gad[u.kit.g].k !== 'sling' && u.gadT <= t && this.rnd() < 0.12) { const q = u.d.gad[u.kit.g]; if (q.k === 'heal' ? u.hp < u.max * 0.6 : q.k === 'reload' ? u.ammo < 0.6 && fd < rg + 1 : q.k === 'hide' || q.k === 'shield' || q.k === 'ward' || q.k === 'orbit' ? u.hp < u.max * 0.6 && fd < 7 : q.k === 'ring' || q.k === 'zone' || q.k === 'pull' || q.k === 'lift' || q.k === 'freeze' || q.k === 'haze' || q.k === 'hush' || q.k === 'tree' || q.k === 'brand' ? fd < q.r * 0.8 : q.k === 'puppet' ? fd < q.r : q.k === 'stance' ? fd < 3.2 || (fd < 9 && [...this.shots.values()].some((v) => v.u.team !== u.team && dist(v, u) < 3)) : q.k === 'vault' ? (low ? fd < 4 : fd > 3 && fd < 5.6) : q.k === 'trap' ? fd < 5 : q.k === 'shift' ? (low ? fd < 4 : see && fd > 1.8 && fd < 6.5 && u.ammo >= 1) : q.k === 'mirror' || q.k === 'grind' ? fd < 9 && [...this.shots.values()].some((v) => v.u.team !== u.team && dist(v, u) < 4.5) : q.k === 'gate' ? (low ? fd < 4 : fd > 2.6 && fd < q.range + 2.5 && u.ammo >= 1.5) : q.k === 'swap' ? fd < u.d.modes[u.mode].use * 0.85 : q.aim ? fd < q.range && ((q.k !== 'bind' && q.k !== 'seize') || see) : fd < rg + 2) { const k = low && (!q.aim || q.k === 'shift' || q.k === 'vault') ? -1 : 1; this.gadget(u, (foe.x - u.x) * k, (foe.y - u.y) * k); }; }
      const S = u.d.sup, sr = S.range || S.r || 5, aid = S.k === 'aura' && !S.dmg;
      const lead = (q) => { const T = q.k === 'lob' ? q.t : q.k === 'royal' ? 1 : q.sp ? fd / q.sp : 0, e = (this.rnd() - 0.5) * 2 * A.err, x = foe.x + (foe.mx || 0) * T * 0.75 - u.x, y = foe.y + (foe.my || 0) * T * 0.75 - u.y; return [x * Math.cos(e) - y * Math.sin(e), x * Math.sin(e) + y * Math.cos(e)]; };
      if (u.sup >= 1 && this.rnd() < 0.25 && (aid ? u.hp < u.max * 0.7 : S.k === 'rewind' ? u.hp < u.max * 0.4 : S.k === 'swap' ? fd < u.d.modes[u.mode].use * 0.85 : S.k === 'quiver' ? see && fd < rg : S.k === 'storm' ? fd < S.atk.range * 0.8 : S.k === 'barrage' ? see && fd < sr * 0.7 && u.hp > u.max * 0.45 : S.k === 'vent' ? fd < sr * 0.85 && (u.met > 0.5 || low) : fd < (S.sky && u.fx.hyp > t ? S.sky.r * 0.8 : S.sky ? 14 : sr * 0.85) && ((S.k !== 'shot' && S.k !== 'coil' && S.k !== 'barrage') || see || S.brk))) this.fire(u, ...lead(S), true); else if (!u.grip && see && fd < rg + 0.3 && u.ammo >= 1 && t > (A.fT || 0)) { if (this.fire(u, ...lead(a), false)) A.fT = t + 0.45 + this.rnd() * (a.k === 'trio' ? 0.25 : u.ammo > 1.5 ? 0.5 : 1.2); }
    }
    if (a.k === 'mist' && !carry && u.ammo >= 1.5 && t > (A.fT || 0)) { const o = this.hurtMate(u, rg); if (o && !(o.bless && o.bless.until > t + 0.5) && (o.hp < o.max * 0.6 || !foe || fd > rg)) { if (this.fire(u, o.x - u.x, o.y - u.y, false)) A.fT = t + 0.5; } } // 다친 우리 편에게 뿌려요
    // 어떤 이유로든 한곳에 4초 넘게 멍하니 있으면 잠깐 다른 곳으로 걸어가요
    if (!A.p || Math.hypot(u.x - A.p[0], u.y - A.p[1]) > 0.8 || t - u.seen < 1 || u.fx.stun > t || u.fx.root > t) A.p = [u.x, u.y, t]; if (t - A.p[2] > 4 && !(A.go && A.go[2] > t)) { for (let k = 0; k < 12; k++) { const q = this.rnd() * 6.28, r = 2 + this.rnd() * 3, x = u.x + Math.cos(q) * r, y = u.y + Math.sin(q) * r; if (P.free(this.g, x, y, u.swim) && !(this.gas && Math.max(Math.abs(x - cx), Math.abs(y - cy)) > this.gas.r - 1)) { A.go = [x, y, t + 1.8]; break; } } A.p[2] = t - 1; }
    if (A.go && A.go[2] > t && !carry && !(foe && fd < rg + 2)) v = this.walkTo(u, A.go[0], A.go[1], 0.3);
    this.steer(u, v);
  }
  steer(u, v) { const l = Math.hypot(v[0], v[1]); u.dx = l > 0.15 ? v[0] / l : 0; u.dy = l > 0.15 ? v[1] / l : 0; }

  // ----- 화면으로 보낼 것 (숨은 상대는 빼요) -----
  view(me, all) { // all = 관전하는 사람은 모두 볼 수 있어요
    const t = this.t, U = [], dim = !all && !me.dead && this.blind(me);
    for (const u of this.u) { if (u.dead || (u.big && u.ai.gone) || (!all && !this.sees(me.team, u)) || (dim && u.team !== me.team && dist(u, me) > P.BLIND)) continue; U.push([u.id, f2(u.x), f2(u.y), Math.max(0, Math.round(u.hp)), u.max, f2(u.ang), (u.fx.hide > t ? 1 : 0) | (u.fx.safe > t && !u.ice && !u.tide && !u.arms ? 2 : 0) | (u.arms ? -2147483648 : 0) | (u.fx.shield > t ? 4 : 0) | (u.fx.stun > t && !u.air ? 8 : 0) | (u.fx.slow > t ? 16 : 0) | (u.burn ? 32 : 0) | (u.spin ? 64 : 0) | (this.cell(u.x, u.y) === '"' ? 128 : 0) | (u.fx.spd > t ? 256 : 0) | (u.fx.morph > t ? 512 : 0) | (u.fx.hyp > t ? 1024 : 0) | (u.fx.mark > t ? 2048 : 0) | (u.fx.pow > t ? 4096 : 0) | (u.d.id === 'pencil' ? (u.fx.inf > t ? 1 : 0) | (u.fx.bombs > t ? 2 : 0) : u.d.meter ? (u.fx.claws > t ? 1 : 0) : u.d.modes ? u.mode : u.orbN || u.berry) << 13 | (this.ponds.length && this.inPond(u) ? 65536 : 0) | (this.blind(u) ? 131072 : 0) | (u.fx.blind > t ? 67108864 : 0) | (u.fx.ward > t ? 134217728 : 0) | (u.tide ? 268435456 : 0) | (u.ice ? 536870912 : 0) | (u.swim && this.wet(u) ? 1073741824 : 0) | (u.shock ? 262144 : 0) | (u.combo === P.LINK.every - 1 ? 524288 : 0) | (u.fx.ghost > t ? 1048576 : 0) | (u.fx.root > t ? 2097152 : 0) | (u.fx.bomb > t ? 4194304 : 0) | (u.hex ? 8388608 : 0) | (u.s.st.wsh && u.sh > 0 ? Math.min(3, Math.ceil(u.sh / (u.s.st.wsh * u.s.dmg) * 3)) << 24 : 0), this.mode === 'gem' ? u.gems : this.mode === 'star' ? u.star : u.cubes, u.sup >= 1 ? 1 : 0, ...(u.d.meter ? [Math.round(u.sh), f2(u.met || 0)] : u.s.st.rage ? [Math.round(u.sh), Math.round((u.rage || 0) * 100) / 100] : u.s.st.gum ? [Math.round(u.sh), Math.floor((u.gum || 0) * 100) / 100] : u.sh > 0 ? [Math.round(u.sh)] : [])]); }
    const o = { c: me.cid || 0, t: f2(t), w: this.wait > 0 ? f2(this.wait) : 0, u: U, ev: this.ev, me: [me.seq, f2(me.ammo), f2(me.sup), me.back ? f2(me.back - t) : 0, f2(me.v ?? me.s.spd), me.pup || me.dash || me.tide || me.ice || me.nova || me.kx || me.ky || me.air || me.tug > t || (me.rz && me.rz.k !== 'flurry') || me.fx.stun > t ? 1 : 0, f2(Math.max(0, me.gadT - t)), f2(me.fx.hyp > t ? (me.fx.hyp - t) / P.HYPT : me.hyp), me.berry, Math.round(me.sh), me.nock] };
    o.s = this.M.surv ? [new Set(this.u.filter((u) => !u.dead || u.back).map((u) => u.team)).size, f2(this.gas.r)] : this.safes ? this.safes.map((z) => z.hp) : this.score.map((v) => Math.floor(v)); if (this.rd) { o.rd = this.rd.n; o.left = Math.max(0, Math.ceil(90 - (t - this.rd.t0))); if (this.gas) o.gas = f2(this.gas.r); } if (this.hold) o.hold = [this.hold.team, Math.ceil(this.hold.until - t)]; if (this.ball) o.ball = [f2(this.ball.x), f2(this.ball.y), this.ball.own]; if (this.cut) { const L = this.u.filter((u) => u.uid && !u.gone), c = this.cut; o.cu = [f2(c.t), L.filter((u) => c.skip.has(u.uid)).length, L.length, c.skip.has(me.uid) ? 1 : 0, c.wait > 0 ? 1 : 0]; } if (this.traps.length) { const L = this.traps.filter((q) => all || q.u.team === me.team || (!me.dead && dist(q, me) < q.a.see)); if (L.length) o.tp = L.map((q) => [q.id, q.u.id, f2(q.x), f2(q.y), t >= q.on ? 1 : 0]); } if (this.stuck.length) o.wc = this.stuck.map((q) => [q.id, q.u.id, f2(q.x), f2(q.y), q.nx, q.ny, f2(Math.max(0, q.until - t)), q.a.pierce ? 1 : 0]); if (this.turs.size) o.tu = [...this.turs.values()].map((q) => (q.walk ? [q.id, Math.round(q.hp), f2(q.x), f2(q.y)] : [q.id, Math.round(q.hp)]));
    return o;
  }
  intro(me) { return { mode: this.mode, ...(this.lv ? { lv: this.lvN, time: this.time, cut: this.cut ? 1 : 0 } : {}), map: this.seed, W: this.W, H: this.H, g: this.g.map((l) => l.join('')), team: me.team, you: me.id, ponds: this.ponds.map((q) => [q.u.id, f2(q.x), f2(q.y), f2(q.r), f2(q.until - this.t)]), items: [...this.items.values()].map((i) => [i.id, i.k, f2(i.x), f2(i.y), i.own]), turs: [...this.turs.values()].map((q) => [q.id, q.u.id, f2(q.x), f2(q.y), q.max, ...(q.kind ? [q.kind] : [])]), ps: this.u.map((u) => ({ id: u.id, nick: u.nick, f: u.f, sk: u.sk, lv: u.lv, kit: u.kit, team: u.team, bot: !u.uid })) }; }
}
Match.prototype.spin = Match.prototype.spin_;
module.exports = { Match, DT };
