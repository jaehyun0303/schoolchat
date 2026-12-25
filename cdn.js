'use strict';
// 📦 큰 파일(3D 모델·그림)을 Vercel에서 받게 해요. Render 무료 데이터(한 달 5GB)를 아끼려고요.
// - Vercel은 tools/cdn-build.js로 '내용표식.확장자' 이름의 파일만 올려요. 내용이 바뀌면 이름도 바뀌어서 옛날 파일이 섞이지 않아요.
// - 로그인 확인은 디톡 서버가 하고, 그다음 Vercel 주소로 보내 줘요(302).
// - ASSET_BASE가 비어 있거나, Vercel에 그 파일이 없거나, Vercel이 고장 나면 디톡 서버가 직접 보내요.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const DIRS = ['pop', 'fc', 'kart'], KIND = /\.(glb|png|jpe?g|webp|svg|bin|mp3)$/, MIN = 4096;

// 주소 → Vercel 파일 이름
function scan(pub) {
  const out = new Map();
  const walk = (dir) => {
    for (const e of fs.readdirSync(path.join(pub, dir), { withFileTypes: true })) {
      const rel = dir + '/' + e.name;
      if (e.isDirectory()) { walk(rel); continue; }
      if (!KIND.test(e.name)) continue;
      const file = path.join(pub, rel); if (fs.statSync(file).size < MIN) continue;
      out.set('/' + rel, { file, name: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 24) + path.extname(e.name) });
    }
  };
  for (const d of DIRS) if (fs.existsSync(path.join(pub, d))) walk(d);
  return out;
}

const OK_FOR = 30 * 60000, NO_FOR = 60000; // 있다고 확인한 파일은 30분, 없던 파일은 1분 뒤에 다시 확인해요
function cdn({ base, pub, fetch: get = fetch }) {
  let origin = ''; try { const u = new URL(base); if (u.protocol === 'https:' || u.hostname === '127.0.0.1') origin = u.origin; } catch { /* 안 써요 */ }
  if (!origin) return { origin: '', use: (req, res, next) => next() };
  const files = scan(pub), seen = new Map();
  const check = (name) => {
    const s = seen.get(name) || { ok: false }; seen.set(name, s); s.at = Date.now();
    get(`${origin}/${name}`, { method: 'HEAD', signal: AbortSignal.timeout(5000) }).then((r) => { s.ok = r.ok && !/text\/html/i.test(r.headers.get('content-type') || ''); }, () => { s.ok = false; }); // 없는 주소에도 안내 글(html)로 답할 때가 있어서 종류까지 봐요
    return s;
  };
  return {
    origin,
    use(req, res, next) {
      const f = (req.method === 'GET' || req.method === 'HEAD') && files.get(req.path); if (!f) return next();
      let s = seen.get(f.name); if (!s || Date.now() - s.at > (s.ok ? OK_FOR : NO_FOR)) s = check(f.name);
      if (!s.ok) return next();
      res.set('Cache-Control', 'private, no-store').redirect(302, `${origin}/${f.name}`);
    }
  };
}
module.exports = { scan, cdn };
