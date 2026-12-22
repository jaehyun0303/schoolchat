'use strict';
// 테스트용 가짜 유튜브 API (진짜 유튜브에는 아무것도 묻지 않아요)
const http = require('node:http');
const CH = 'UC' + 'a'.repeat(22), vid = (n) => 'video' + String(n).padStart(6, '0');
const V = (id) => ({ id, snippet: { title: '재미있는 과학 실험 &amp; 놀이 ' + Number(id.slice(5)), channelId: CH, channelTitle: '실험실', publishedAt: '2026-12-20T00:00:00Z', liveBroadcastContent: 'none', categoryId: '28', description: '0:10 시작', tags: ['과학'] }, contentDetails: { duration: 'PT1H2M3S', contentRating: id === vid(3) ? { ytRating: 'ytAgeRestricted' } : {} }, statistics: { viewCount: '12345', likeCount: '10', commentCount: '2' }, status: { embeddable: id !== vid(4), privacyStatus: 'public' } });
const C = { id: CH, snippet: { title: '실험실', customUrl: '@lab', thumbnails: { medium: { url: 'https://yt3.ggpht.com/x' } }, description: '채널' }, statistics: { subscriberCount: '1000', videoCount: '9', viewCount: '99' }, brandingSettings: { image: {} } };
const S = { snippet: { authorDisplayName: '@a', textOriginal: '좋아요', likeCount: 1, publishedAt: 'a', updatedAt: 'a' } };
module.exports = (port, calls = []) => http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), op = u.pathname.slice(1), q = u.searchParams; calls.push([op, Object.fromEntries(q)]);
  const ids = (q.get('id') || '').split(','), out = (d, c = 200) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); }, err = (c, reason) => out({ error: { errors: [{ reason }] } }, c);
  const seq = Array.from({ length: 12 }, (_, i) => vid(i + 1));
  if (q.get('q') === '한도') return err(403, 'quotaExceeded');
  if (op === 'videos') return out({ items: (q.get('chart') ? seq : ids.filter((x) => x.startsWith('video'))).map(V) });
  if (op === 'search') return out({ items: seq.map((videoId) => ({ id: q.get('type') === 'video' ? { videoId } : { channelId: CH } })), nextPageToken: 'P2' });
  if (op === 'channels') return out({ items: [C] });
  if (op === 'playlistItems') return out({ items: seq.slice(0, 5).map((videoId) => ({ contentDetails: { videoId } })) });
  if (op === 'playlists') return out({ items: [{ id: 'PLaaaaaaaaaaaa', snippet: { title: '모음', channelId: CH, channelTitle: '실험실', thumbnails: {} }, contentDetails: { itemCount: 5 } }] });
  if (op === 'commentThreads') return q.get('videoId') === vid(2) ? err(403, 'commentsDisabled') : out({ items: [{ snippet: { topLevelComment: S, totalReplyCount: 1 }, replies: { comments: [S] } }] });
  err(404, 'notFound');
}).listen(port);
Object.assign(module.exports, { CH, vid });
if (require.main === module) module.exports(Number(process.argv[2]));
