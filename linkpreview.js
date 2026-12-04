'use strict';
// 링크 미리보기: 서버가 대신 페이지를 열어 제목/설명만 가져와요.
// 내부망(공유기, 학교 서버, 클라우드 메타데이터 등) 주소로는 절대 접속하지 않도록 연결하는 순간의 IP를 검사해요.
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');

function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') ||
    v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff') || v.startsWith('64:ff9b');
}
// 연결할 때마다 DNS 결과를 검사 (DNS rebinding 방지)
function guardedLookup(hostname, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return cb(Object.assign(new Error('blocked address'), { code: 'EBLOCKED' }));
    if (opts && opts.all) return cb(null, addrs);
    cb(null, addrs[0].address, addrs[0].family);
  });
}

function checkUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
  if (u.port && !['80', '443'].includes(u.port)) return null;
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, '')) && privateIp(u.hostname.replace(/^\[|\]$/g, ''))) return null;
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(u.hostname)) return null;
  return u;
}

function fetchText(raw, { accept = 'text/html', maxBytes = 400 * 1024, redirects = 3 } = {}) {
  return new Promise((resolve, reject) => {
    const u = checkUrl(raw);
    if (!u) return reject(new Error('bad url'));
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.get(u, {
      lookup: guardedLookup, timeout: 5000,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DtalkLinkPreview/1.0)', Accept: accept, 'Accept-Language': 'ko,en;q=0.8' }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if (redirects <= 0) return reject(new Error('too many redirects'));
        return resolve(fetchText(new URL(res.headers.location, u).href, { accept, maxBytes, redirects: redirects - 1 }));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('status ' + res.statusCode)); }
      const type = String(res.headers['content-type'] || '');
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        chunks.push(c);
        if (size > maxBytes) res.destroy();
      });
      const done = () => resolve({ url: u.href, type, buf: Buffer.concat(chunks).subarray(0, maxBytes) });
      res.on('end', done);
      res.on('close', done);
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return ENT[e.toLowerCase()] ?? m;
});
const clean = (s, n) => unent(String(s || '')).replace(/\s+/g, ' ').trim().slice(0, n);

function decode(buf, type) {
  let cs = (/charset=([\w-]+)/i.exec(type) || [])[1];
  if (!cs) cs = (/<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString('latin1')) || [])[1];
  try { return new TextDecoder(cs || 'utf-8').decode(buf); } catch { return buf.toString('utf8'); }
}
function meta(html, names) {
  for (const n of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, 'i');
    const m = re1.exec(html) || re2.exec(html);
    if (m && m[1].trim()) return m[1];
  }
  return '';
}

// 유튜브 주소에서 영상 ID와 시작 시간을 뽑아요
function youtubeId(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = /^\/(shorts|embed|live|v)\/([\w-]+)/.exec(u.pathname); if (m) id = m[2]; }
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  const start = m ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0;
  return { id, start };
}

const cache = new Map();
async function preview(raw) {
  const hit = cache.get(raw);
  if (hit && hit.until > Date.now()) return hit.data;
  let data;
  const yt = youtubeId(raw);
  if (yt) {
    data = { url: raw, kind: 'youtube', id: yt.id, start: yt.start, title: '', site: 'YouTube' };
    try {
      const r = await fetchText(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + yt.id)}`, { accept: 'application/json', maxBytes: 64 * 1024 });
      const j = JSON.parse(r.buf.toString('utf8'));
      data.title = clean(j.title, 150); data.author = clean(j.author_name, 60);
    } catch { /* 제목 없이 보여줘요 */ }
  } else {
    const u = checkUrl(raw);
    if (!u) throw new Error('bad url');
    const r = await fetchText(u.href);
    if (!/html/i.test(r.type)) data = { url: raw, kind: 'link', title: '', desc: '', site: u.hostname };
    else {
      const html = decode(r.buf, r.type);
      data = {
        url: raw, kind: 'link',
        title: clean(meta(html, ['og:title', 'twitter:title']) || (/<title[^>]*>([^<]*)<\/title>/i.exec(html) || [])[1], 150),
        desc: clean(meta(html, ['og:description', 'twitter:description', 'description']), 200),
        site: clean(meta(html, ['og:site_name']), 60) || u.hostname.replace(/^www\./, '')
      };
    }
  }
  cache.set(raw, { data, until: Date.now() + 6 * 3600000 });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return data;
}

module.exports = { preview, youtubeId, checkUrl, privateIp, fetchText };
