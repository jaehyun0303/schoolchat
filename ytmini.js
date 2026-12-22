'use strict';
// ▶ 유튜브 미니 — 서버 쪽. 화면(public/youtube.js)이 묻는 것을 유튜브 공식 API(Data API v3)에 대신 물어봐요.
// - 키는 환경 변수 YOUTUBE_API_KEY에만 둬요(깃허브·브라우저에 절대 안 나가요). 키가 없으면 메뉴에 버튼이 안 보여요.
// - 하루 사용량이 정해져 있어서(기본값: 검색은 모두 합쳐 100번, 나머지는 10,000) 답을 기억해 두고, 새 검색은 사람마다 횟수를 정해 둬요.
const KEY = () => process.env.YOUTUBE_API_KEY || '';
const BASE = process.env.YOUTUBE_API_BASE || 'https://www.googleapis.com/youtube/v3'; // 테스트에서만 바꿔요
const MIN = 60000;
const VID = /^[\w-]{11}$/, CID = /^UC[\w-]{22}$/, PID = /^[\w-]{10,64}$/, PAGE = /^[\w=-]{1,600}$/;
const SEARCH_PER_DAY = 10, ASK_PER_MIN = 90;

class YtError extends Error { constructor(msg, code) { super(msg); this.code = code; } }
const num = (x) => (x == null ? null : Number(x));
const secOf = (iso) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
const plain = (s) => String(s || '').replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ENT[k]); // 검색 결과 제목은 &amp; 같은 글자로 와요
const pic = (t) => { const p = t && (t.medium || t.high || t.default); return (p && p.url) || null; };

const video = (v) => ({
  id: v.id, title: plain(v.snippet.title), channelId: v.snippet.channelId, channelTitle: plain(v.snippet.channelTitle), at: v.snippet.publishedAt,
  dur: secOf(v.contentDetails && v.contentDetails.duration), views: num(v.statistics?.viewCount), likes: num(v.statistics?.likeCount), comments: num(v.statistics?.commentCount),
  live: ['live', 'upcoming'].includes(v.snippet.liveBroadcastContent) ? v.snippet.liveBroadcastContent : null, cat: v.snippet.categoryId || null
});
const channel = (c) => ({
  id: c.id, title: plain(c.snippet.title), handle: c.snippet.customUrl || '', thumb: pic(c.snippet.thumbnails), desc: c.snippet.description || '',
  subs: c.statistics?.hiddenSubscriberCount ? null : num(c.statistics?.subscriberCount), videos: num(c.statistics?.videoCount), views: num(c.statistics?.viewCount),
  banner: c.brandingSettings?.image?.bannerExternalUrl ? c.brandingSettings.image.bannerExternalUrl + '=w1707' : null
});
const list = (p) => ({ id: p.id, title: plain(p.snippet.title), channelId: p.snippet.channelId, channelTitle: plain(p.snippet.channelTitle), thumb: pic(p.snippet.thumbnails), count: num(p.contentDetails?.itemCount) });
const comment = (c) => { const s = c.snippet; return { author: s.authorDisplayName || '', thumb: s.authorProfileImageUrl || null, text: s.textOriginal || s.textDisplay || '', likes: s.likeCount || 0, at: s.publishedAt, edited: s.updatedAt !== s.publishedAt }; };
// 학생들이 쓰는 곳이라 나이 제한 영상은 빼고, 밖에서 재생이 막힌 영상도 빼요
const okVideo = (v) => v.snippet && v.contentDetails?.contentRating?.ytRating !== 'ytAgeRestricted' && v.status?.embeddable !== false && v.status?.privacyStatus !== 'private';

async function ask(path, params) {
  const qs = new URLSearchParams({ hl: 'ko', key: KEY() });
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') qs.set(k, v);
  let r, d;
  try { r = await fetch(`${BASE}/${path}?${qs}`, { signal: AbortSignal.timeout(10000) }); d = await r.json(); } catch { throw new YtError('유튜브에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.', 502); }
  if (r.ok) return d;
  const why = d?.error?.errors?.[0]?.reason || d?.error?.status || '';
  if (/quota|rateLimit/i.test(why)) throw new YtError('오늘 쓸 수 있는 유튜브 사용량을 다 썼어요. 내일 다시 열려요. (채팅방의 유튜브 링크는 그대로 볼 수 있어요)', 429);
  if (r.status === 404) throw new YtError('찾을 수 없어요. 지워졌거나 비공개일 수 있어요.', 404);
  if (why === 'commentsDisabled') return { off: true, items: [] };
  console.error('유튜브 API 오류', path, r.status, why); // 주소에는 키가 있어서 남기지 않아요
  throw new YtError('유튜브 정보를 불러오지 못했어요.', 502);
}
const VPART = 'snippet,contentDetails,statistics,status';
async function videosOf(ids) { // 순서를 지켜서 자세한 정보로 바꿔요
  ids = [...new Set(ids.filter((x) => VID.test(x || '')))].slice(0, 50);
  if (!ids.length) return [];
  const by = new Map(((await ask('videos', { part: VPART, id: ids.join(',') })).items || []).filter(okVideo).map((v) => [v.id, video(v)]));
  return ids.map((x) => by.get(x)).filter(Boolean);
}
async function inList(playlistId, pageToken, n = 24) {
  const d = await ask('playlistItems', { part: 'snippet,contentDetails', playlistId, maxResults: n, pageToken });
  return { items: await videosOf((d.items || []).map((i) => i.contentDetails?.videoId || i.snippet?.resourceId?.videoId)), next: d.nextPageToken || null };
}
const uploads = (id) => 'UU' + id.slice(2); // 채널의 '올린 동영상' 목록
const need = (ok) => { if (!ok) throw new YtError('요청이 올바르지 않아요.', 400); };
const pick = (v, allowed, d) => (allowed.includes(v) ? v : d);

// 이름: [기억해 둘 시간(분), 값 고르기, 물어보기]
const OPS = {
  popular: [120, (q) => ({ cat: /^\d{1,2}$/.test(q.cat) ? q.cat : '', page: q.page }), async (p) => {
    const d = await ask('videos', { part: VPART, chart: 'mostPopular', regionCode: 'KR', maxResults: 24, videoCategoryId: p.cat, pageToken: p.page }).catch((e) => { if (e.code === 404 || e.code === 502) return { items: [] }; throw e; }); // 인기 순위가 없는 분야도 있어요
    return { items: (d.items || []).filter(okVideo).map(video), next: d.nextPageToken || null };
  }],
  search: [24 * 60, (q) => ({ q: q.q.trim().slice(0, 100), type: pick(q.type, ['video', 'channel', 'playlist'], 'video'), order: pick(q.order, ['relevance', 'date', 'viewCount', 'rating'], 'relevance'), dur: pick(q.dur, ['short', 'medium', 'long'], ''), page: q.page }), async (p) => {
    need(p.q);
    const vid = p.type === 'video';
    const d = await ask('search', { part: 'snippet', q: p.q, type: p.type, order: p.order, videoDuration: vid ? p.dur : '', videoEmbeddable: vid ? 'true' : '', safeSearch: 'strict', regionCode: 'KR', relevanceLanguage: 'ko', maxResults: 24, pageToken: p.page });
    const ids = (d.items || []).map((i) => i.id[p.type + 'Id']).filter(Boolean), next = d.nextPageToken || null;
    if (vid) return { items: await videosOf(ids), next };
    if (!ids.length) return { items: [], next: null };
    const more = await ask(p.type + 's', { part: vid ? VPART : p.type === 'channel' ? 'snippet,statistics' : 'snippet,contentDetails', id: ids.join(','), maxResults: 50 });
    const by = new Map((more.items || []).map((x) => [x.id, p.type === 'channel' ? channel(x) : list(x)]));
    return { items: ids.map((x) => by.get(x)).filter(Boolean), next };
  }],
  video: [30, (q) => ({ id: q.id }), async (p) => {
    need(VID.test(p.id));
    const v = ((await ask('videos', { part: VPART, id: p.id })).items || [])[0];
    if (!v || !v.snippet) throw new YtError('영상을 찾을 수 없어요. 지워졌거나 비공개일 수 있어요.', 404);
    if (v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') throw new YtError('나이 제한이 있는 영상이라 디톡에서는 볼 수 없어요.', 403);
    const c = ((await ask('channels', { part: 'snippet,statistics', id: v.snippet.channelId })).items || [])[0];
    return { video: { ...video(v), desc: v.snippet.description || '', tags: v.snippet.tags || [] }, channel: c ? channel(c) : null };
  }],
  channel: [360, (q) => ({ id: q.id }), async (p) => {
    need(CID.test(p.id));
    const c = ((await ask('channels', { part: 'snippet,statistics,brandingSettings', id: p.id })).items || [])[0];
    if (!c) throw new YtError('채널을 찾을 수 없어요.', 404);
    return channel(c);
  }],
  channelVideos: [60, (q) => ({ id: q.id, page: q.page }), async (p) => { need(CID.test(p.id)); return inList(uploads(p.id), p.page).catch((e) => { if (e.code === 404) return { items: [], next: null }; throw e; }); }],
  channelPlaylists: [360, (q) => ({ id: q.id, page: q.page }), async (p) => {
    need(CID.test(p.id));
    const d = await ask('playlists', { part: 'snippet,contentDetails', channelId: p.id, maxResults: 24, pageToken: p.page });
    return { items: (d.items || []).map(list), next: d.nextPageToken || null };
  }],
  playlist: [60, (q) => ({ id: q.id, page: q.page }), async (p) => {
    need(PID.test(p.id));
    const [i, v] = await Promise.all([p.page ? null : ask('playlists', { part: 'snippet,contentDetails', id: p.id }), inList(p.id, p.page, 50)]);
    return { info: i && i.items && i.items[0] ? list(i.items[0]) : null, ...v };
  }],
  comments: [30, (q) => ({ id: q.id, order: pick(q.order, ['relevance', 'time'], 'relevance'), page: q.page }), async (p) => {
    need(VID.test(p.id));
    const d = await ask('commentThreads', { part: 'snippet,replies', videoId: p.id, order: p.order, maxResults: 20, textFormat: 'plainText', pageToken: p.page });
    if (d.off) return { disabled: true, items: [], next: null };
    return { items: (d.items || []).map((t) => ({ ...comment(t.snippet.topLevelComment), replyCount: t.snippet.totalReplyCount || 0, replies: (t.replies?.comments || []).slice().reverse().map(comment) })), next: d.nextPageToken || null };
  }],
  // 여러 채널의 새 영상을 모아요. 한 채널씩 따로 기억해서 친구들과 같이 아껴 써요
  feed: [0, (q) => ({ ids: [...new Set(q.ids.split(','))].filter((x) => CID.test(x)).sort().slice(0, 20).join(',') }), async (p) => {
    if (!p.ids) return { items: [], next: null };
    const all = await Promise.allSettled(p.ids.split(',').map((id) => cached('channelVideos', { id })));
    if (all.every((a) => a.status === 'rejected')) throw all[0].reason;
    return { items: all.flatMap((a) => (a.status === 'fulfilled' ? a.value.items.slice(0, 8) : [])).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 60), next: null };
  }]
};

const memo = new Map(), busy = new Map();
function cached(op, raw, onNew) {
  const q = {};
  for (const k of ['q', 'type', 'order', 'dur', 'cat', 'id', 'ids', 'page']) q[k] = typeof raw[k] === 'string' ? raw[k] : '';
  if (q.page && !PAGE.test(q.page)) throw new YtError('요청이 올바르지 않아요.', 400);
  const [mins, read, run] = OPS[op], p = read(q), key = op + JSON.stringify(p), hit = memo.get(key);
  if (hit && hit.until > Date.now()) return hit.data;
  if (busy.has(key)) return busy.get(key);
  if (onNew) onNew(p);
  const job = run(p).then((data) => {
    if (mins) { memo.set(key, { until: Date.now() + mins * MIN, data }); if (memo.size > 600) memo.delete(memo.keys().next().value); }
    return data;
  }).finally(() => busy.delete(key));
  busy.set(key, job);
  return job;
}

module.exports = function createYtMini({ app, auth, bad }) {
  const asks = new Map(), finds = new Map();
  setInterval(() => asks.clear(), MIN).unref();
  setInterval(() => finds.clear(), 24 * 60 * MIN).unref();
  const add = (m, id) => { const n = (m.get(id) || 0) + 1; m.set(id, n); return n; };
  app.get('/api/yt/:op', auth, async (req, res) => {
    const op = req.params.op;
    if (!Object.hasOwn(OPS, op)) return bad(res, '없는 요청이에요.', 404);
    if (!KEY()) return bad(res, '유튜브를 아직 준비하고 있어요.', 503);
    if (add(asks, req.user.id) > ASK_PER_MIN) return bad(res, '너무 빨라요. 잠시 후 다시 시도해 주세요.', 429);
    try {
      res.json(await cached(op, req.query, op !== 'search' ? null : (p) => {
        if (p.q && add(finds, req.user.id) > SEARCH_PER_DAY) throw new YtError(`새 검색은 하루에 ${SEARCH_PER_DAY}번까지 할 수 있어요. 친구들과 나눠 쓰는 사용량이라서요!`, 429);
      }));
    } catch (e) {
      if (!(e instanceof YtError)) console.error('유튜브 미니', e);
      bad(res, e instanceof YtError ? e.message : '유튜브 정보를 불러오지 못했어요.', e.code >= 400 && e.code < 600 ? e.code : 500);
    }
  });
  return { on: () => !!KEY() };
};
