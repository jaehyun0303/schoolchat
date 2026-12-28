'use strict';
// 📈 주식 시장: 한국 주식은 금융위원회 공공데이터(전날 마감 시세, 하루 한 번 바뀜)를 받아서 보여 줘요. 열쇠는 환경 변수 DATA_GO_KEY에만 있어요.
// 미국 주식·환율은 화면에서 TradingView 위젯이 바로 보여 줘서 서버를 거치지 않아요.
module.exports = function createStock({ get }) {
  const BASE = process.env.KRX_BASE || 'https://apis.data.go.kr/1160100', FRESH = 30 * 60000, PX = 'GetStockSecuritiesInfoService_V3/getStockPriceInfo_V3', IX = 'GetMarketIndexInfoService_V3/getStockMarketIndex_V3', IDX = ['코스피', '코스닥', '코스피 200'];
  const key = () => { const k = (process.env.DATA_GO_KEY || '').trim(); try { return k.includes('%') ? decodeURIComponent(k) : k; } catch { return k; } }, num = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; }, day = (ago) => new Date(Date.now() + 9 * 3600000 - ago * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  async function ask(path, q) {
    let err; for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(`${BASE}/${path}?${new URLSearchParams({ serviceKey: key(), resultType: 'json', ...q })}`, { signal: AbortSignal.timeout(25000) }), t = await r.text(); let j; try { j = JSON.parse(t); } catch { throw new Error('답을 읽지 못했어요 ' + r.status); }
        const H = j.response && j.response.header, B = j.response && j.response.body; if (!B || !H || !/^0+$/.test(String(H.resultCode))) { const e = new Error((H && H.resultMsg) || (j.OpenAPI_ServiceResponse && j.OpenAPI_ServiceResponse.cmmMsgHeader && j.OpenAPI_ServiceResponse.cmmMsgHeader.errMsg) || 'HTTP ' + r.status); e.stop = r.status === 401 || r.status === 403; throw e; }
        const it = B.items && B.items.item; return { l: Array.isArray(it) ? it : it ? [it] : [], total: num(B.totalCount) };
      } catch (e) { err = e; if (e.stop) break; await new Promise((ok) => setTimeout(ok, 400 * (i + 1))); }
    } throw err;
  }
  let now = null, at = 0, busy = null, bad = 0; const hist = new Map(), wait = new Map();
  const bar = (x) => [String(x.basDt), num(x.mkp), num(x.hipr), num(x.lopr), num(x.clpr), num(x.trqu)], sort = (l) => l.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  async function load() {
    const idx = await Promise.all(IDX.map(async (n) => { const l = (await ask(IX, { idxNm: n, beginBasDt: day(400), numOfRows: '400' })).l.sort((a, b) => (String(a.basDt) < String(b.basDt) ? -1 : 1)), e = l.at(-1); return e && { n, p: num(e.clpr), vs: num(e.vs), r: num(e.fltRt), val: num(e.trPrc), bars: l.map(bar), d: String(e.basDt) }; }));
    if (!idx[0]) throw new Error('지수가 비어 있어요'); let d = idx[0].d; if (now && now.d === d) { now.idx = idx.filter(Boolean); return; }
    // 지수가 종목보다 먼저 올라오는 날이 있어서, 비어 있으면 하루 전 거래일을 봐요
    let l = [], k = idx[0].bars.length - 1; for (let t = 0; t < 3 && k >= 0 && !l.length; t++, k--) { d = idx[0].bars[k][0]; for (let p = 1; p < 10; p++) { const r = await ask(PX, { basDt: d, numOfRows: '3000', pageNo: String(p) }); l.push(...r.l); if (!r.l.length || l.length >= r.total) break; } } if (!l.length) throw new Error('종목이 비어 있어요');
    now = { d, idx: idx.filter(Boolean), l: l.map((x) => [String(x.srtnCd).replace(/^A/, ''), String(x.itmsNm), String(x.mrktCtg), num(x.clpr), num(x.vs), num(x.fltRt), num(x.trqu), num(x.trPrc), num(x.mrktTotAmt)]) }; hist.clear();
  }
  async function market() { if (Date.now() - at > FRESH && Date.now() - bad > 60000) { busy = busy || load().then(() => { at = Date.now(); }, (e) => { bad = Date.now(); console.error('주식 시세를 못 받았어요:', String(e.message).slice(0, 120)); }).finally(() => { busy = null; }); if (!now) await busy; } return now; }
  async function history(c) { if (hist.has(c)) return hist.get(c); if (!wait.has(c)) wait.set(c, ask(PX, { srtnCd: c, beginBasDt: day(400), numOfRows: '400' }).then((r) => { const v = sort(r.l.map(bar)); hist.set(c, v); if (hist.size > 300) hist.delete(hist.keys().next().value); return v; }).finally(() => wait.delete(c))); return wait.get(c); }
  function routes(app, auth, wrap, bad2) {
    app.get('/api/stk', auth, wrap(async (req, res) => { if (!key()) return res.json({ off: 1 }); const m = await market(); if (!m) return bad2(res, '지금은 한국 주식 시세를 못 받아 왔어요. 조금 뒤에 다시 해 주세요.', 503); res.json(m); }));
    app.get('/api/stk/:code', auth, wrap(async (req, res) => { const c = String(req.params.code); if (!key() || !/^[0-9A-Z]{6,7}$/.test(c)) return bad2(res, '없는 종목이에요.', 404); const m = await market(); if (!m || !m.l.some((x) => x[0] === c)) return bad2(res, '없는 종목이에요.', 404); try { res.json({ bars: await history(c) }); } catch { bad2(res, '차트를 못 받아 왔어요. 조금 뒤에 다시 해 주세요.', 503); } }));
  }
  // 예전 주식 놀이터 기록이 남아 있으면 탈퇴할 때 같이 지워요
  async function removeUser(t, uid) { for (const [n, c] of [['stk_log', 'uid'], ['stk_users', 'user_id']]) if (await get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [n])) await t.execute({ sql: `DELETE FROM ${n} WHERE ${c} = ?`, args: [uid] }); }
  return { routes, removeUser };
};
