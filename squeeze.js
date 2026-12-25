'use strict';
// 🗜️ 보내는 데이터를 압축해요 (Render 무료 데이터가 한 달 5GB라서요)
// - 화면 코드(js·css·html): 한 번만 압축해서 기억해 뒀다가 계속 써요
// - API 답(json): 1KB가 넘으면 그때그때 압축해요
// - 실시간 신호(WebSocket): 바로 앞에 보낸 내용을 기억해서 바뀐 부분만 작게 보내요
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), { promisify } = require('node:util');
const br = promisify(zlib.brotliCompress), gz = promisify(zlib.gzip), C = zlib.constants;
const TEXT = /\.(js|css|html|json|svg|webmanifest)$/, TYPE = { '.webmanifest': 'application/manifest+json' };
const pick = (req) => { const e = req.acceptsEncodings('br', 'gzip', 'identity'); return e === 'br' || e === 'gzip' ? e : ''; };

// 압축본 기억하기: 표식(tag)이 바뀌면 새로 만들어요
const packed = new Map();
function pack(key, tag, enc, body) {
  const k = enc + ':' + key, c = packed.get(k);
  if (c && c.tag === tag) return c.data;
  const data = enc === 'br' ? br(body, { params: { [C.BROTLI_PARAM_QUALITY]: 6, [C.BROTLI_PARAM_SIZE_HINT]: body.length } }) : gz(body, { level: 7 });
  packed.set(k, { tag, data }); data.catch(() => packed.delete(k));
  return data;
}
async function send(req, res, key, tag, body) { // tag는 따옴표까지 든 표식
  res.vary('Accept-Encoding');
  const enc = pick(req); if (!enc) return res.set('ETag', tag).send(body);
  res.set('ETag', tag.replace(/"$/, `-${enc}"`));
  if (req.fresh) return res.status(304).end();
  const data = await pack(key, tag, enc, body);
  res.set('Content-Encoding', enc).send(data);
}

const files = (pub, tagOf) => async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let p; try { p = decodeURIComponent(req.path); } catch { return next(); }
  if (p === '/') p = '/index.html';
  if (!TEXT.test(p) || /\\|\0|\/\.|\/\//.test(p)) return next();
  const file = path.join(pub, p);
  try {
    const stat = fs.statSync(file); if (!stat.isFile() || stat.size < 1024) return next();
    const ext = path.extname(p);
    if (!res.get('Cache-Control')) res.set('Cache-Control', 'public, max-age=0');
    res.type(TYPE[ext] || ext);
    await send(req, res, p, tagOf(file, stat), fs.readFileSync(file));
  } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return next(); next(e); }
};

const api = (req, res, next) => {
  const json = res.json;
  res.json = function (o) {
    const s = JSON.stringify(o);
    if (!s || s.length < 1024 || req.method === 'HEAD' || res.get('Content-Encoding') || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return json.call(this, o);
    res.vary('Accept-Encoding');
    gz(s, { level: 4 }).then((b) => { if (!res.headersSent) res.set('Content-Encoding', 'gzip').type('json').send(b); }).catch(next);
    return res;
  };
  next();
};

// 사람마다 앞 내용을 8KB까지 기억해요. 짧은 신호(64글자 미만)는 그대로 보내요
const WS = { threshold: 64, concurrencyLimit: 4, serverMaxWindowBits: 13, clientNoContextTakeover: true, zlibDeflateOptions: { level: 3, memLevel: 7 } };
module.exports = { files, api, send, WS };
