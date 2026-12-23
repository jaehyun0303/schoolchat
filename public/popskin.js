'use strict';
/* 🏖️ 디톡 팡팡 스킨 — 서버와 화면이 같이 쓰는 규칙: 스킨 목록과 코인 뽑기
   코인은 게임으로만 얻어요. 스킨은 모습과 이펙트만 바뀌고 능력치는 똑같아요. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./popmap.js')); else root.PopSkin = make(root.PopMap); })(this, (P) => {
  // 배너: 스킨마다 나오는 배너가 달라요. dry는 '꼭 나오기까지' 센 수를 넣는 칸이라 배너끼리 안 섞여요. film은 처음 들어갈 때 나오는 컷씬을 봤는지 적는 칸
  const BAN = { sea: { name: '여름 바다', sub: '레제와 시부키의 새 스킨', dry: 'dry', film: 'seen' }, galaxy: { name: '별빛 나비', sub: '은하의 별빛 나비 레제', dry: 'dryG', film: 'seenG' } }, COST = 50, PITY = 40; // PITY번 안에는 새 스킨이 꼭 나와요
  const LIST = [
    { id: 'bang_swim', f: 'bang', ban: 'sea', name: '파인애플 서퍼 레제', fx: '폭발이 물보라로 바뀌고 과일이 튀어요' },
    { id: 'shibuki_swim', f: 'shibuki', ban: 'sea', name: '세일러 바다 시부키', fx: '공격이 파도와 비눗방울로 바뀌어요' },
    { id: 'bang_galaxy', f: 'bang', ban: 'galaxy', name: '은하의 별빛 나비 레제', fx: '폭발이 별빛으로 물들고 나비가 흩날려요. 등에 단 날개도 펄럭여요', glb: 'reze_galaxy.glb', size: 1.9, bomb: { x: -0.012, y: 0.835, s: 0.72 } } // glb: 모델이 통째로 다른 스킨
  ], BY = Object.fromEntries(LIST.map((x) => [x.id, x]));
  // 뽑기 한 번에 나올 확률(%). 더하면 꼭 100
  const RATE = { skin: 3, b: 7, s: 30, pp: 60 }, PP = 15, COIN = 15;
  const st = (p) => { const o = p.sk; if (!o || !Array.isArray(o.own) || !o.wear) p.sk = { n: 0, dry: 0, own: [], wear: {} }; return p.sk; };
  const has = (p, id) => !!BY[id] && (!!p.adm || st(p).own.includes(id));
  const left = (p, ban) => LIST.filter((x) => x.ban === ban && !st(p).own.includes(x.id));
  const worn = (p, f) => { const id = st(p).wear[f]; return id && has(p, id) && BY[id].f === f ? id : undefined; };
  function wear(p, f, id) { if (!Object.hasOwn(p.f, f) || (id && (!has(p, id) || BY[id].f !== f))) return false; if (id) st(p).wear[f] = id; else delete st(p).wear[f]; return true; }
  function pull(p, n, rnd, ban) { // 스킨을 다 모으면 거기서 멈추고, 뽑은 만큼만 코인을 써요
    const o = st(p), out = [], dry = BAN[ban].dry;
    for (let i = 0; i < n && left(p, ban).length && p.coins >= COST; i++) {
      p.coins -= COST; o.n++; const l = left(p, ban), v = rnd() * 100;
      if (v < RATE.skin || (o[dry] || 0) + 1 >= PITY) { const x = l[Math.min(l.length - 1, Math.floor(rnd() * l.length))]; o.own.push(x.id); o[dry] = 0; if (Object.hasOwn(p.f, x.f)) o.wear[x.f] = x.id; out.push({ k: 'skin', id: x.id }); continue; }
      o[dry] = (o[dry] || 0) + 1; if (v < RATE.skin + RATE.b) { p.box.b++; out.push({ k: 'b' }); } else if (v < RATE.skin + RATE.b + RATE.s) { p.box.s++; out.push({ k: 's' }); }
      else { const m = P.F.filter((x) => p.f[x.id] && P.ppLeft(p.f[x.id]) - p.f[x.id].pp > 0); if (!m.length) { p.coins += COIN; out.push({ k: 'c', n: COIN }); } else { const f = m[Math.floor(rnd() * m.length)].id, c = Math.min(PP, P.ppLeft(p.f[f]) - p.f[f].pp); p.f[f].pp += c; out.push({ k: 'pp', f, n: c }); } }
    }
    return out;
  }
  return { BAN, COST, PITY, LIST, BY, RATE, PP, COIN, st, has, left, worn, wear, pull };
});
