'use strict';
// 서버를 임시 DB로 띄워 핵심 기능(가입/로그인/방/DM/실시간/온라인 표시)을 점검하는 스모크 테스트
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const https = require('node:https');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const PORT = 3900 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-'));
// 푸시 서비스 흉내(https). 서버가 알림을 실제로 보내는지 확인하려고 자체 서명 인증서를 써요.
const certDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dtalk-cert-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(certDir, 'k.pem'), '-out', path.join(certDir, 'c.pem'),
  '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
const PUSH_PORT = PORT + 100;
const pushHits = [];
const pushSrv = https.createServer({ key: fs.readFileSync(path.join(certDir, 'k.pem')), cert: fs.readFileSync(path.join(certDir, 'c.pem')) }, (req, res) => {
  pushHits.push({ url: req.url, auth: req.headers.authorization, urgency: req.headers.urgency }); req.resume(); res.statusCode = 201; res.end();
}).listen(PUSH_PORT);
const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
  env: { ...process.env, PORT, DB_PATH: path.join(tmp, 't.db'), PUSH_TEST_HOST: 'localhost:' + PUSH_PORT, NODE_EXTRA_CA_CERTS: path.join(certDir, 'c.pem') }, stdio: ['ignore', 'pipe', 'inherit']
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(cookie, p, body) {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: cookie || '' }, body: body && JSON.stringify(body) });
  return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], json: await r.json() };
}
function connect(cookie) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, { headers: { cookie } });
    ws.events = [];
    ws.on('message', (d) => ws.events.push(JSON.parse(d)));
    ws.on('open', () => res(ws)); ws.on('error', rej);
  });
}

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(base + '/'); break; } catch { await sleep(100); } }
  const a = await call('', '/api/signup', { nickname: '하늘', username: 'haneul', password: 'password123' });
  const b = await call('', '/api/signup', { nickname: '민준', username: 'minjun', password: 'password123' });
  assert.equal(a.status, 200); assert.equal(b.status, 200);
  assert.equal((await call('', '/api/signup', { nickname: 'x', username: 'haneul', password: 'password123' })).status, 409, '중복 아이디');
  assert.equal((await call('', '/api/signup', { nickname: 'x', username: 'abc', password: 'password123' })).status, 400, '짧은 아이디');
  assert.equal((await call('', '/api/login', { username: 'haneul', password: 'wrong-pass' })).status, 401, '틀린 비밀번호');
  assert.equal((await call('', '/api/state')).status, 401, '비로그인 차단');
  const login = await call('', '/api/login', { username: 'haneul', password: 'password123', remember: true });
  assert.equal(login.status, 200);

  const wsA = await connect(a.cookie);
  const wsB = await connect(b.cookie);
  await sleep(150);
  let st = await call(a.cookie, '/api/state');
  const minjun = st.json.users.find((u) => u.nickname === '민준');
  assert.equal(minjun.online, true, '접속 중이면 온라인');

  const dm = await call(a.cookie, '/api/dm', { userId: minjun.id });
  const dm2 = await call(a.cookie, '/api/dm', { userId: minjun.id });
  assert.equal(dm.json.id, dm2.json.id, 'DM은 한 쌍당 하나');

  wsA.send(JSON.stringify({ type: 'send', convId: dm.json.id, text: '안녕!' }));
  await sleep(150);
  assert.ok(wsB.events.some((e) => e.type === 'message' && e.message.text === '안녕!'), '상대에게 실시간 전달');
  st = await call(b.cookie, '/api/state');
  assert.equal(st.json.convs.find((c) => c.id === dm.json.id).unread, 1, '안 읽은 메시지 수');
  wsB.send(JSON.stringify({ type: 'read', convId: dm.json.id }));
  await sleep(100);
  st = await call(b.cookie, '/api/state');
  assert.equal(st.json.convs.find((c) => c.id === dm.json.id).unread, 0, '읽음 처리');

  const room = await call(a.cookie, '/api/rooms', { name: '1학년 3반', visibility: 'public', invite: [minjun.id] });
  const roomInfo = (await call(a.cookie, '/api/state')).json.convs.find((c) => c.id === room.json.id);
  assert.equal(roomInfo.members.length, 2); assert.match(roomInfo.code, /^[A-Z0-9]{6}$/);
  const c3 = await call('', '/api/signup', { nickname: '서연', username: 'seoyeon', password: 'password123' });
  assert.equal((await call(c3.cookie, '/api/convs/' + room.json.id + '/messages')).status, 403, '비멤버는 읽기 불가');
  assert.equal((await call(c3.cookie, '/api/rooms/join', { code: roomInfo.code })).status, 200, '초대 코드 입장');
  const priv = await call(a.cookie, '/api/rooms', { name: '비밀', visibility: 'private', invite: [] });
  assert.equal((await call(a.cookie, '/api/state')).json.convs.find((c) => c.id === priv.json.id).code, null, '비공개 방은 코드 없음');

  wsA.send(JSON.stringify({ type: 'send', convId: room.json.id, text: '단체방 첫 메시지' }));
  await sleep(150);
  const hist = await call(b.cookie, '/api/convs/' + room.json.id + '/messages');
  assert.ok(hist.json.messages.find((m) => m.sys && m.text.includes('서연')), '입장 알림');
  hist.json.messages = hist.json.messages.filter((m) => !m.sys);
  assert.equal(hist.json.messages.length, 1);

  // --- 읽음 표시 ---
  const firstId = hist.json.messages[0].id;
  const aState = (await call(a.cookie, '/api/state')).json;
  let rinfo = aState.convs.find((c) => c.id === room.json.id);
  assert.equal(rinfo.reads[minjun.id], 0, '민준은 아직 안 읽음');
  assert.equal(rinfo.reads[aState.me.id], firstId, '보낸 사람은 읽음 처리');
  wsB.send(JSON.stringify({ type: 'read', convId: room.json.id }));
  await sleep(150);
  assert.ok(wsA.events.some((e) => e.type === 'read' && e.convId === room.json.id && e.userId === minjun.id && e.lastRead === firstId), '읽음 실시간 전달');
  rinfo = (await call(a.cookie, '/api/state')).json.convs.find((c) => c.id === room.json.id);
  assert.equal(rinfo.reads[minjun.id], firstId, '읽은 위치 저장');
  const before = wsA.events.length;
  wsB.send(JSON.stringify({ type: 'read', convId: room.json.id }));
  await sleep(150);
  assert.equal(wsA.events.slice(before).filter((e) => e.type === 'read').length, 0, '변화 없으면 다시 알리지 않음');
  const late = await call('', '/api/signup', { nickname: '늦게', username: 'latejoin', password: 'password123' });
  await call(late.cookie, '/api/rooms/join', { code: roomInfo.code });
  rinfo = (await call(late.cookie, '/api/state')).json.convs.find((c) => c.id === room.json.id);
  assert.ok(rinfo.reads[rinfo.members[rinfo.members.length - 1]] >= firstId, '나중에 들어온 사람은 이전 메시지를 읽은 것으로');
  assert.equal(rinfo.unread, 0, '나중에 들어오면 안 읽은 메시지 0');


  // --- 수정 / 전송 취소 / 이미지 ---
  const rid = room.json.id;
  const first = hist.json.messages[0];
  wsB.close();
  const wsB2 = await connect(b.cookie);
  wsB2.send(JSON.stringify({ type: 'edit', convId: rid, id: first.id, text: '남의 글 수정' }));
  wsB2.send(JSON.stringify({ type: 'delete', convId: rid, id: first.id }));
  await sleep(150);
  assert.equal((await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.find((m) => m.id === first.id).text, '단체방 첫 메시지', '남의 메시지는 수정/삭제 불가');
  wsA.send(JSON.stringify({ type: 'edit', convId: rid, id: first.id, text: '수정된 메시지' }));
  await sleep(150);
  assert.ok(wsB2.events.some((e) => e.type === 'message_update' && e.message.text === '수정된 메시지' && e.message.editedAt), '수정 실시간 전달');

  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const up = await fetch(base + `/api/convs/${rid}/images`, { method: 'POST', headers: { cookie: a.cookie }, body: png });
  assert.equal(up.status, 200, '이미지 업로드');
  const bad = await fetch(base + `/api/convs/${rid}/images`, { method: 'POST', headers: { cookie: a.cookie }, body: Buffer.from('<svg onload=alert(1)>') });
  assert.equal(bad.status, 400, '이미지가 아니면 거부');
  const msgs = (await call(b.cookie, '/api/convs/' + rid + '/messages')).json.messages;
  const im = msgs.find((m) => m.image);
  assert.ok(im, '이미지 메시지 존재');
  assert.equal((await fetch(base + im.image, { headers: { cookie: b.cookie } })).status, 200, '멤버는 이미지 열람');
  assert.equal((await fetch(base + im.image, { headers: { cookie: '' } })).status, 401, '비로그인은 이미지 열람 불가');
  const outsider = await call('', '/api/signup', { nickname: '외부', username: 'outsider', password: 'password123' });
  assert.equal((await fetch(base + im.image, { headers: { cookie: outsider.cookie } })).status, 403, '비멤버는 이미지 열람 불가');
  wsA.send(JSON.stringify({ type: 'delete', convId: rid, id: im.id }));
  await sleep(150);
  assert.equal((await fetch(base + im.image, { headers: { cookie: b.cookie } })).status, 404, '전송 취소하면 이미지 접근 불가');
  const after = (await call(b.cookie, '/api/convs/' + rid + '/messages')).json.messages.find((m) => m.id === im.id);
  assert.equal(after.deleted, true); assert.equal(after.image, null);

  // --- 파일 전송 ---
  const up2 = (cookie, name, body) => fetch(base + `/api/convs/${rid}/files?name=${encodeURIComponent(name)}`, { method: 'POST', headers: { cookie }, body });
  assert.equal((await up2(a.cookie, '악성.exe', Buffer.from('MZ'))).status, 400, '실행 파일 거부');
  assert.equal((await up2(a.cookie, 'x.html', Buffer.from('<script>'))).status, 400, 'html 거부');
  assert.equal((await up2(a.cookie, 'pdf', Buffer.from('x'))).status, 400, '확장자 없는 파일 거부');
  assert.equal((await up2(a.cookie, '큰파일.zip', Buffer.alloc(3 * 1024 * 1024 + 10))).status, 413, '3MB 초과 거부');
  assert.equal((await up2(a.cookie, '과제 보고서.pdf', Buffer.from('%PDF-1.4 test'))).status, 200, '파일 업로드');
  const fmsg = (await call(b.cookie, '/api/convs/' + rid + '/messages')).json.messages.find((m) => m.file);
  assert.equal(fmsg.file.name, '과제 보고서.pdf');
  const dl = await fetch(base + fmsg.file.url, { headers: { cookie: b.cookie } });
  assert.equal(dl.status, 200, '멤버는 다운로드');
  assert.match(dl.headers.get('content-disposition'), /^attachment/, '항상 다운로드로');
  assert.equal(await dl.text(), '%PDF-1.4 test');
  assert.equal((await fetch(base + fmsg.file.url, { headers: { cookie: outsider.cookie } })).status, 403, '비멤버 다운로드 불가');
  assert.ok(wsB2.events.some((e) => e.type === 'message' && e.message.file), '파일 메시지 실시간 전달');

  // --- 푸시 알림 ---
  assert.ok((await call(b.cookie, '/api/push/key')).json.key.length > 40, 'VAPID 공개키');
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const sub = { endpoint: `https://localhost:${PUSH_PORT}/push/abc`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } };
  assert.equal((await call(b.cookie, '/api/push/subscribe', { subscription: { endpoint: 'https://127.0.0.1/evil', keys: sub.keys } })).status, 400, '허용되지 않은 알림 주소 거부');
  assert.equal((await call(b.cookie, '/api/push/subscribe', { subscription: sub })).status, 200, '알림 구독');
  wsA.send(JSON.stringify({ type: 'send', convId: rid, text: '알림 테스트' }));
  await sleep(600);
  assert.equal(pushHits.length, 1, '받는 사람에게만 푸시 1건');
  assert.match(pushHits[0].auth, /^vapid /, 'VAPID 서명 포함');
  assert.equal(pushHits[0].urgency, 'high', '잠자는 휴대폰도 바로 깨우는 높은 우선순위');
  // 디톡 화면을 보고 있으면 휴대폰 알림은 안 보내요
  wsB2.send(JSON.stringify({ type: 'focus', on: true }));
  await sleep(100);
  wsA.send(JSON.stringify({ type: 'send', convId: rid, text: '보고 있을 때' }));
  await sleep(500);
  assert.equal(pushHits.length, 1, '화면을 보고 있으면 푸시 없음');
  wsB2.send(JSON.stringify({ type: 'focus', on: false }));
  await sleep(100);
  // 멘션: 방 사람이고 글에 '@닉네임'이 있을 때만 인정
  const evAt = wsB2.events.length;
  wsA.send(JSON.stringify({ type: 'send', convId: rid, text: '@민준 이거 봐', mentions: [minjun.id, 999999, 'x'] }));
  wsA.send(JSON.stringify({ type: 'send', convId: rid, text: '그냥 글', mentions: [minjun.id] }));
  await sleep(600);
  const got = wsB2.events.slice(evAt).filter((e) => e.type === 'message').map((e) => e.message);
  assert.deepEqual(got.find((m) => m.text === '@민준 이거 봐').mentions, [minjun.id], '멘션 저장');
  assert.deepEqual(got.find((m) => m.text === '그냥 글').mentions, [], '글에 없는 멘션은 무시');
  assert.equal(pushHits.length, 3, '멘션 메시지도 푸시');
  const bConv = (await call(b.cookie, '/api/state')).json.convs.find((c) => c.id === rid);
  assert.equal(bConv.mention, 1, '안 읽은 멘션 수');
  await call(b.cookie, '/api/push/unsubscribe', { endpoint: sub.endpoint });
  wsA.send(JSON.stringify({ type: 'send', convId: rid, text: '구독 해제 후' }));
  await sleep(400);
  assert.equal(pushHits.length, 3, '구독 해제 후에는 푸시 없음');

  // --- 답장 ---
  const hist2 = (await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages;
  const target = hist2.find((m) => m.text === '알림 테스트');
  wsB2.send(JSON.stringify({ type: 'send', convId: rid, text: '그거 나도!', replyTo: target.id }));
  wsB2.send(JSON.stringify({ type: 'send', convId: rid, text: '다른 방 답장', replyTo: 999999 }));
  await sleep(200);
  let h3 = (await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages;
  const rep = h3.find((m) => m.text === '그거 나도!');
  assert.equal(rep.replyTo, target.id, '답장 대상 저장');
  assert.equal(rep.reply.text, '알림 테스트', '답장에 원문 미리보기');
  assert.equal(h3.find((m) => m.text === '다른 방 답장').replyTo, null, '없는 메시지에는 답장 안 붙음');

  // --- 침묵의 심판 (오픈채팅 방장) ---
  const ids = (await call(a.cookie, '/api/state')).json;
  const meA = ids.me.id;
  const seo = ids.users.find((u) => u.nickname === '서연').id;
  assert.equal((await call(b.cookie, `/api/convs/${rid}/judge`, { userIds: [seo], minutes: 5 })).status, 403, '방장만 침묵의 심판');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/judge`, { userIds: [minjun.id], minutes: 7 })).status, 400, '정해진 시간만');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/judge`, { userIds: [minjun.id, seo], minutes: 5 })).status, 200, '침묵의 심판');
  await sleep(150);
  let rc = (await call(b.cookie, '/api/state')).json.convs.find((c) => c.id === rid);
  assert.ok(rc.mutes[minjun.id] > Date.now() && rc.mutes[seo], '침묵 상태 표시');
  assert.ok(wsB2.events.some((e) => e.type === 'message' && e.message.sys && e.message.text.includes('침묵의 심판')), '심판 알림 메시지');
  const n0 = (await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.length;
  wsB2.send(JSON.stringify({ type: 'send', convId: rid, text: '나 말할래' }));
  await sleep(150);
  assert.equal((await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.length, n0, '침묵 중엔 보낼 수 없음');
  assert.ok(wsB2.events.some((e) => e.type === 'error' && e.text.includes('침묵')), '침묵 안내');
  assert.equal((await fetch(base + `/api/convs/${rid}/images`, { method: 'POST', headers: { cookie: b.cookie }, body: png })).status, 403, '침묵 중엔 사진도 불가');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/judge`, { userIds: [minjun.id], minutes: 0 })).status, 200, '침묵 풀기');
  wsB2.send(JSON.stringify({ type: 'send', convId: rid, text: '풀렸다' }));
  await sleep(150);
  assert.ok((await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.some((m) => m.text === '풀렸다'), '풀린 뒤엔 보낼 수 있음');
  const sysm = (await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.find((m) => m.sys);
  wsA.send(JSON.stringify({ type: 'delete', convId: rid, id: sysm.id }));
  await sleep(100);
  assert.equal((await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages.find((m) => m.id === sysm.id).deleted, false, '알림 메시지는 삭제 불가');

  // --- 오픈채팅: 내보내기 / 방장 넘기기 / 둘러보기 ---
  const lateId = ids.users.find((u) => u.nickname === '늦게').id;
  assert.equal((await call(b.cookie, `/api/convs/${rid}/kick`, { userId: lateId })).status, 403, '방장만 내보내기');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/kick`, { userId: lateId })).status, 200, '방장이 내보내기');
  assert.equal((await call(late.cookie, '/api/convs/' + rid + '/messages')).status, 403, '내보내진 사람은 못 읽음');
  assert.equal((await call(late.cookie, '/api/rooms/join', { code: roomInfo.code })).status, 403, '내보내진 사람은 다시 못 들어옴');
  const open = (await call(outsider.cookie, '/api/rooms/open')).json.rooms;
  assert.ok(open.some((r) => r.id === rid && !r.joined) && !open.some((r) => r.id === priv.json.id), '오픈채팅 목록에는 공개 방만');
  assert.equal((await call(outsider.cookie, '/api/rooms/join', { id: priv.json.id })).status, 404, '일반 방은 id로 못 들어감');
  assert.equal((await call(outsider.cookie, '/api/rooms/join', { id: rid })).status, 200, '둘러보기에서 입장');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/owner`, { userId: minjun.id })).status, 200, '방장 넘기기');
  assert.equal((await call(a.cookie, `/api/convs/${rid}/judge`, { userIds: [seo], minutes: 1 })).status, 403, '넘긴 뒤엔 권한 없음');
  assert.equal((await call(b.cookie, `/api/convs/${rid}/rename`, { name: '새 이름' })).status, 200, '새 방장은 이름 변경');
  assert.equal((await call(b.cookie, `/api/convs/${rid}/leave`, {})).status, 200, '방장 나가기');
  rc = (await call(a.cookie, '/api/state')).json.convs.find((c) => c.id === rid);
  assert.equal(rc.name, '새 이름');
  assert.ok(!rc.members.includes(minjun.id) && rc.ownerId === meA, '방장이 나가면 가장 오래된 멤버가 방장');
  await call(outsider.cookie, '/api/rooms/join', { id: rid }).catch(() => {});
  await call(b.cookie, '/api/rooms/join', { code: roomInfo.code });

  // --- 일반 채팅방: 내보내기 투표 ---
  const g = (await call(a.cookie, '/api/rooms', { name: '모둠', visibility: 'private', invite: [minjun.id, seo] })).json.id;
  const outId = ids.users.find((u) => u.nickname === '외부').id;
  assert.equal((await call(b.cookie, `/api/convs/${g}/invite`, { userIds: [outId] })).status, 200, '일반 방은 누구나 초대');
  assert.equal((await call(a.cookie, `/api/convs/${g}/kick`, { userId: outId })).status, 400, '일반 방엔 방장 내보내기 없음');
  assert.equal((await call(a.cookie, `/api/convs/${g}/vote-kick`, { userId: outId })).status, 200, '투표 시작');
  assert.equal((await call(a.cookie, `/api/convs/${g}/vote-kick`, { userId: outId })).status, 200, '중복 투표는 무시');
  let gc = (await call(b.cookie, '/api/state')).json.convs.find((c) => c.id === g);
  assert.deepEqual(gc.votes[outId], [meA], '투표 현황');
  assert.equal(gc.members.length, 4);
  assert.equal((await call(a.cookie, `/api/convs/${g}/vote-kick`, { userId: outId, cancel: true })).status, 200, '투표 취소');
  gc = (await call(b.cookie, '/api/state')).json.convs.find((c) => c.id === g);
  assert.equal(gc.votes[outId], undefined, '취소하면 투표 사라짐');
  await call(a.cookie, `/api/convs/${g}/vote-kick`, { userId: outId });
  await call(b.cookie, `/api/convs/${g}/vote-kick`, { userId: outId });
  gc = (await call(b.cookie, '/api/state')).json.convs.find((c) => c.id === g);
  assert.ok(!gc.members.includes(outId), '과반 찬성이면 내보내기');
  assert.equal((await call(a.cookie, `/api/convs/${g}/invite`, { userIds: [outId] })).status, 400, '투표로 내보내진 사람은 재초대 불가');

  // --- 차단 ---
  const dmBC = (await call(b.cookie, '/api/dm', { userId: seo })).json.id;
  assert.deepEqual((await call(c3.cookie, '/api/blocks', { userId: minjun.id })).json.blocked, [minjun.id], '차단');
  const nb = (await call(c3.cookie, '/api/convs/' + dmBC + '/messages')).json.messages.length;
  wsB2.send(JSON.stringify({ type: 'send', convId: dmBC, text: '차단됐니?' }));
  await sleep(150);
  assert.equal((await call(c3.cookie, '/api/convs/' + dmBC + '/messages')).json.messages.length, nb, '차단한 사람의 1:1 메시지 막힘');
  assert.equal((await call(c3.cookie, '/api/dm', { userId: minjun.id })).status, 403, '차단한 사람과는 새 대화 불가');
  assert.deepEqual((await call(c3.cookie, '/api/state')).json.blocked, [minjun.id]);
  assert.deepEqual((await call(c3.cookie, '/api/blocks', { userId: minjun.id, block: false })).json.blocked, [], '차단 해제');

  // --- 미니게임 ---
  const wsC = await connect(c3.cookie);
  await sleep(100);
  const gsend = (ws, o) => ws.send(JSON.stringify({ type: 'game', convId: rid, ...o }));
  const lastGame = (ws, type) => [...ws.events].reverse().find((e) => e.type === 'game' && (!type || e.game.type === type))?.game;
  gsend(wsA, { action: 'create', kind: 'omok' });
  await sleep(200);
  let og = lastGame(wsC, 'omok');
  assert.equal(og.status, 'lobby', '오목 열기');
  gsend(wsC, { action: 'join', id: og.id });
  await sleep(150);
  og = lastGame(wsA, 'omok');
  assert.equal(og.status, 'playing', '두 명이면 바로 시작');
  const black = og.players[0] === meA ? wsA : wsC, white = black === wsA ? wsC : wsA;
  gsend(white, { action: 'move', id: og.id, i: 0 });
  await sleep(100);
  assert.ok(white.events.some((e) => e.type === 'game_error'), '상대 차례엔 못 둠');
  for (let k = 0; k < 5; k++) {
    gsend(black, { action: 'move', id: og.id, i: 7 * 15 + 3 + k });
    await sleep(60);
    if (k < 4) { gsend(white, { action: 'move', id: og.id, i: 2 * 15 + k }); await sleep(60); }
  }
  await sleep(150);
  og = lastGame(wsA, 'omok');
  assert.equal(og.status, 'done', '오목 다섯 줄이면 끝'); assert.match(og.result, /승리/);
  assert.equal(og.win.length, 5);
  const chatAfter = (await call(a.cookie, '/api/convs/' + rid + '/messages')).json.messages;
  assert.ok(chatAfter.some((m) => m.sys && m.text.includes('오목:')), '결과가 채팅에 알림');

  gsend(wsA, { action: 'create', kind: 'chess' });
  await sleep(150);
  let cg = lastGame(wsC, 'chess');
  gsend(wsC, { action: 'join', id: cg.id });
  await sleep(150);
  cg = lastGame(wsA, 'chess');
  const W = cg.white === meA ? wsA : wsC, Bk = W === wsA ? wsC : wsA;
  const sq = (n) => (8 - +n[1]) * 8 + 'abcdefgh'.indexOf(n[0]);
  gsend(W, { action: 'move', id: cg.id, from: sq('e2'), to: sq('e5') });
  await sleep(80);
  assert.ok(W.events.some((e) => e.type === 'game_error' && e.text.includes('둘 수 없는')), '규칙에 어긋난 수 거부');
  for (const [ws, f, t2] of [[W, 'f2', 'f3'], [Bk, 'e7', 'e5'], [W, 'g2', 'g4'], [Bk, 'd8', 'h4']]) { gsend(ws, { action: 'move', id: cg.id, from: sq(f), to: sq(t2) }); await sleep(80); }
  await sleep(100);
  cg = lastGame(wsA, 'chess');
  assert.equal(cg.status, 'done', '체크메이트'); assert.match(cg.result, /체크메이트/);

  gsend(wsC, { action: 'create', kind: 'word' });
  await sleep(120);
  assert.ok(wsC.events.some((e) => e.type === 'game_error' && e.text.includes('침묵')), '침묵 중엔 끝말잇기 불가');
  await call(a.cookie, `/api/convs/${rid}/judge`, { userIds: [seo], minutes: 0 });
  gsend(wsC, { action: 'create', kind: 'word' });
  await sleep(150);
  let wg = lastGame(wsA, 'word');
  gsend(wsA, { action: 'join', id: wg.id });
  gsend(wsB2, { action: 'join', id: wg.id });
  await sleep(150);
  gsend(wsA, { action: 'start', id: wg.id });
  await sleep(100);
  assert.equal(lastGame(wsA, 'word').status, 'lobby', '방을 연 사람만 시작');
  gsend(wsC, { action: 'start', id: wg.id });
  await sleep(150);
  wg = lastGame(wsA, 'word');
  assert.equal(wg.status, 'playing');
  const wsBy = { [meA]: wsA, [seo]: wsC, [minjun.id]: wsB2 };
  const lastW = wg.words[0].w;
  const t1 = wsBy[wg.turn];
  // 사전에서 이어지는 단어를 찾아요: 첫 단어 → 'ㄹ/ㄴ'으로 끝나는 말 → 두음법칙으로 바꿔 시작하는 말
  const Words = require('../wordlist'), DU = { 리: '이', 력: '역', 류: '유', 례: '예', 량: '양', 론: '논', 락: '낙', 루: '누', 로: '노', 률: '율', 란: '난', 림: '임', 료: '요', 련: '연', 령: '영', 렬: '열', 녀: '여', 립: '입', 려: '여', 라: '나' };
  const dict = Words.load().trim().split('\n'), W1 = dict.find((w) => w[0] === lastW[lastW.length - 1] && w !== lastW && DU[w[w.length - 1]] && Words.has(w)), W2 = dict.find((w) => w[0] === DU[W1[W1.length - 1]] && Words.has(w));
  gsend(t1, { action: 'move', id: wg.id, word: '가나다라' + (lastW.endsWith('가') ? '마' : '') });
  await sleep(80);
  assert.ok(t1.events.some((e) => e.type === 'game_error' && e.text.includes('시작해야')), '앞 단어 끝 글자로 시작해야');
  gsend(t1, { action: 'move', id: wg.id, word: lastW[lastW.length - 1] + '뿡빵' });
  await sleep(80);
  assert.ok(t1.events.some((e) => e.type === 'game_error' && e.text.includes('사전에 없는')), '사전에 없는 말 거부');
  gsend(t1, { action: 'move', id: wg.id, word: W1 });
  await sleep(120);
  wg = lastGame(wsA, 'word');
  assert.equal(wg.words.length, 2, '단어 이어짐');
  gsend(wsBy[wg.turn], { action: 'move', id: wg.id, word: wg.words[1].w });
  await sleep(80);
  assert.ok(wsBy[wg.turn].events.some((e) => e.type === 'game_error' && e.text.includes('이미')), '이미 나온 단어 거부');
  gsend(wsBy[wg.turn], { action: 'move', id: wg.id, word: W2 });
  await sleep(120);
  wg = lastGame(wsA, 'word');
  assert.equal(wg.words.length, 3, '두음법칙(리→이) 허용');
  gsend(wsBy[wg.turn], { action: 'resign', id: wg.id });
  await sleep(120);
  wg = lastGame(wsA, 'word');
  assert.equal(wg.alive.length, 2, '기권하면 탈락');
  gsend(wsBy[wg.turn], { action: 'resign', id: wg.id });
  await sleep(150);
  wg = lastGame(wsA, 'word');
  assert.equal(wg.status, 'done'); assert.match(wg.result, /우승/);

  gsend(wsA, { action: 'create', kind: 'survivor' });
  await sleep(150);
  let sg = lastGame(wsC, 'survivor');
  gsend(wsC, { action: 'join', id: sg.id });
  await sleep(100);
  gsend(wsA, { action: 'start', id: sg.id });
  await sleep(150);
  sg = lastGame(wsC, 'survivor');
  assert.equal(sg.status, 'playing'); assert.ok(sg.startAt > Date.now());
  await sleep(sg.startAt - Date.now() + 50);
  gsend(wsA, { action: 'tick', id: sg.id, x: 10, y: 20, hp: 80, lvl: 3, kills: 12 });
  await sleep(120);
  assert.ok(wsC.events.some((e) => e.type === 'game_tick' && e.uid === meA && e.kills === 12), '다른 플레이어 위치 전달');
  gsend(wsA, { action: 'tick', id: sg.id, x: 10, y: 20, hp: 0, lvl: 3, kills: 15, dead: true });
  await sleep(120);
  gsend(wsC, { action: 'tick', id: sg.id, x: 0, y: 0, hp: 0, lvl: 1, kills: 3, dead: true });
  await sleep(200);
  sg = lastGame(wsC, 'survivor');
  assert.equal(sg.status, 'done', '모두 쓰러지면 끝'); assert.match(sg.result, /1등/);

  const pv = (await call(a.cookie, '/api/rooms', { name: '일반방', visibility: 'private', invite: [seo] })).json.id;
  wsA.send(JSON.stringify({ type: 'game', convId: pv, action: 'create', kind: 'omok' }));
  await sleep(120);
  assert.ok(wsA.events.some((e) => e.type === 'game_error' && e.text.includes('오픈채팅방')), '일반 채팅방에선 게임 불가');
  wsC.close();

  // --- 프로필 사진 ---
  assert.equal((await fetch(base + '/api/me/avatar', { method: 'POST', headers: { cookie: a.cookie }, body: Buffer.from('<svg/>') })).status, 400, '사진 아니면 거부');
  const av = await (await fetch(base + '/api/me/avatar', { method: 'POST', headers: { cookie: a.cookie }, body: png })).json();
  assert.match(av.user.avatar, /^\/api\/avatars\//, '프로필 사진 등록');
  await sleep(120); // 실시간 신호는 압축해서 보내느라 답보다 조금 늦게 올 수 있어요
  assert.ok(wsB2.events.some((e) => e.type === 'user' && e.user.avatar === av.user.avatar), '프로필 사진 실시간 반영');
  assert.equal((await fetch(base + av.user.avatar, { headers: { cookie: c3.cookie } })).status, 200, '다른 사람도 프로필 사진 보기');
  assert.equal((await fetch(base + av.user.avatar)).status, 401, '비로그인은 불가');
  await call(a.cookie, '/api/me/avatar/remove', {});
  assert.equal((await fetch(base + av.user.avatar, { headers: { cookie: c3.cookie } })).status, 404, '사진 삭제');
  await fetch(base + '/api/me/avatar', { method: 'POST', headers: { cookie: a.cookie }, body: png });

  // --- 링크 미리보기 (내부망 차단) ---
  const links = require('../linkpreview');
  assert.deepEqual(links.youtubeId('https://youtu.be/dQw4w9WgXcQ?t=1m5s'), { id: 'dQw4w9WgXcQ', start: 65 }, 'youtu.be 주소');
  assert.equal(links.youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x').id, 'dQw4w9WgXcQ', 'watch 주소');
  assert.equal(links.youtubeId('https://m.youtube.com/shorts/dQw4w9WgXcQ').id, 'dQw4w9WgXcQ', '쇼츠 주소');
  assert.equal(links.youtubeId('https://evil.com/watch?v=dQw4w9WgXcQ'), null, '유튜브가 아닌 주소');
  for (const u of ['http://127.0.0.1/', 'http://localhost:3000/', 'http://[::1]/', 'http://169.254.169.254/latest', 'file:///etc/passwd', 'http://10.0.0.1/', 'http://a:b@example.com/'])
    assert.equal(links.checkUrl(u), null, '막아야 하는 주소: ' + u);
  assert.ok(links.privateIp('::ffff:192.168.0.1') && links.privateIp('172.20.1.1') && !links.privateIp('8.8.8.8'), '내부 IP 판별');
  await assert.rejects(links.fetchText('http://localtest.me:80/'), '이름이 내부 IP로 풀리는 주소도 차단');
  let lp = await call(b.cookie, '/api/link-preview?url=' + encodeURIComponent('http://127.0.0.1:' + PORT + '/'));
  assert.equal(lp.status, 400, '서버 자신의 주소는 미리보기 거부');
  lp = await call(b.cookie, '/api/link-preview?url=' + encodeURIComponent('https://youtu.be/dQw4w9WgXcQ'));
  assert.equal(lp.json.kind, 'youtube'); assert.equal(lp.json.id, 'dQw4w9WgXcQ', '유튜브 미리보기');
  assert.equal((await call('', '/api/link-preview?url=https://example.com')).status, 401, '비로그인 차단');

  // --- 스티커 · 공감 ---
  const sr = (await call(a.cookie, '/api/rooms', { name: '스티커방', visibility: 'private', invite: [minjun.id] })).json.id;
  let stk = await call(b.cookie, '/api/stickers');
  assert.equal(stk.json.builtin.length, 12, '기본 스티커 12개');
  assert.equal((await fetch(base + '/stickers/b01.svg')).status, 200, '기본 스티커 파일');
  assert.equal((await fetch(base + '/api/stickers', { method: 'POST', headers: { cookie: a.cookie }, body: Buffer.from('<svg onload=alert(1)>') })).status, 400, '그림 아니면 거부');
  const mk = await (await fetch(base + '/api/stickers', { method: 'POST', headers: { cookie: a.cookie }, body: png })).json();
  assert.match(mk.sticker.id, /^[a-f0-9]{24}$/, '스티커 만들기');
  assert.equal((await fetch(base + mk.sticker.url, { headers: { cookie: b.cookie } })).status, 200, '다른 사람도 스티커 보기');
  wsA.send(JSON.stringify({ type: 'send', convId: sr, sticker: mk.sticker.id }));
  wsA.send(JSON.stringify({ type: 'send', convId: sr, sticker: 'ffffffffffffffffffffffff' }));
  wsA.send(JSON.stringify({ type: 'send', convId: sr, text: '공감해 줘 https://example.com' }));
  await sleep(200);
  let sm = (await call(b.cookie, '/api/convs/' + sr + '/messages')).json.messages.filter((m) => !m.sys);
  assert.equal(sm.length, 2, '없는 스티커는 안 보내짐');
  assert.equal(sm[0].sticker.id, mk.sticker.id, '스티커 메시지');
  const tm = sm[1];
  assert.equal((await call(b.cookie, `/api/stickers/${mk.sticker.id}/save`, {})).status, 200, '받은 스티커 저장');
  assert.ok((await call(b.cookie, '/api/stickers')).json.mine.some((x) => x.id === mk.sticker.id && !x.own), '내 스티커 보관함');
  wsB2.send(JSON.stringify({ type: 'react', convId: sr, id: tm.id, emoji: '❤️' }));
  wsB2.send(JSON.stringify({ type: 'react', convId: sr, id: tm.id, emoji: '<b>' }));
  wsA.send(JSON.stringify({ type: 'react', convId: sr, id: tm.id, emoji: '❤️' }));
  wsA.send(JSON.stringify({ type: 'react', convId: sr, id: tm.id, emoji: '👍🏽' }));
  await sleep(200);
  let rxu = wsB2.events.filter((e) => e.type === 'message_update' && e.message.id === tm.id).pop();
  assert.deepEqual(rxu.message.reactions, { '❤️': [minjun.id, meA], '👍🏽': [meA] }, '공감 실시간 전달 (이모지 아닌 건 무시)');
  wsA.send(JSON.stringify({ type: 'react', convId: sr, id: tm.id, emoji: '👍🏽' }));
  wsB2.send(JSON.stringify({ type: 'stick', convId: sr, id: tm.id, sticker: 'b03', x: 150, y: 20, rot: 99 }));
  wsB2.send(JSON.stringify({ type: 'stick', convId: sr, id: tm.id, sticker: mk.sticker.id, x: 10, y: 90, rot: -5 }));
  wsB2.send(JSON.stringify({ type: 'stick', convId: sr, id: tm.id, sticker: 'b04', x: 50, y: 50, rot: 0 }));
  await sleep(250);
  rxu = wsA.events.filter((e) => e.type === 'message_update' && e.message.id === tm.id).pop();
  assert.deepEqual(rxu.message.reactions, { '❤️': [minjun.id, meA] }, '같은 공감 다시 누르면 취소');
  assert.equal(rxu.message.stuck.length, 2, '한 사람은 한 메시지에 2개까지');
  assert.deepEqual([rxu.message.stuck[0].x, rxu.message.stuck[0].rot, rxu.message.stuck[0].url], [100, 30, '/stickers/b03.svg'], '위치·기울기 범위 제한');
  assert.ok(wsB2.events.some((e) => e.type === 'error' && e.text.includes('2개')), '초과 안내');
  wsA.send(JSON.stringify({ type: 'unstick', convId: sr, id: tm.id, sid: rxu.message.stuck[0].id }));
  await sleep(150);
  rxu = wsB2.events.filter((e) => e.type === 'message_update' && e.message.id === tm.id).pop();
  assert.equal(rxu.message.stuck.length, 1, '메시지 주인은 붙은 스티커를 뗄 수 있음');
  wsA.send(JSON.stringify({ type: 'delete', convId: sr, id: tm.id }));
  await sleep(150);
  sm = (await call(b.cookie, '/api/convs/' + sr + '/messages')).json.messages.find((m) => m.id === tm.id);
  assert.ok(sm.deleted && !sm.reactions && !sm.stuck, '전송 취소하면 공감·스티커도 지워짐');

  // --- 회원 탈퇴 ---
  assert.equal((await call(outsider.cookie, '/api/me/delete', { password: 'wrong-password' })).status, 401, '탈퇴 시 비밀번호 확인');
  assert.equal((await call(a.cookie, '/api/me/delete', { password: 'password123' })).status, 200, '탈퇴 성공');
  assert.equal((await call(a.cookie, '/api/state')).status, 401, '탈퇴 후 세션 무효');
  st = await call(b.cookie, '/api/state');
  assert.ok(!st.json.users.some((u) => u.nickname === '하늘'), '탈퇴한 사용자는 목록에서 사라짐');
  assert.ok(!st.json.convs.some((c) => c.id === dm.json.id), '탈퇴한 사용자와의 1:1 대화 삭제');
  assert.ok((await call(b.cookie, '/api/convs/' + rid + '/messages')).json.messages.every((m) => m.userId !== meA), '탈퇴한 사용자의 메시지 삭제');
  assert.equal((await fetch(base + '/api/avatars/' + av.user.avatar.split('/').pop(), { headers: { cookie: b.cookie } })).status, 404);
  assert.equal((await fetch(base + mk.sticker.url, { headers: { cookie: b.cookie } })).status, 404, '탈퇴하면 만든 스티커도 삭제');
  assert.ok(!(await call(b.cookie, '/api/stickers')).json.mine.length, '저장해 둔 남의 스티커도 정리');
  assert.equal((await call('', '/api/login', { username: 'haneul', password: 'password123' })).status, 401, '탈퇴 후 로그인 불가');
  assert.equal((await (await fetch(base + '/api/config')).json()).operator, '', '설정 API');
  // 바뀌지 않은 파일은 서버를 새로 올려도 다시 받지 않게: 표식(ETag)은 저장 시각이 아니라 내용으로 만들어요
  const tag = (await fetch(base + '/style.css')).headers.get('etag');
  assert.equal(tag.replace(/-(gzip|br)"$/, '"'), '"' + crypto.createHash('sha1').update(fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'))).digest('base64url') + '"', '내용으로 만든 파일 표식');
  assert.equal((await fetch(base + '/style.css', { headers: { 'If-None-Match': tag, 'Cache-Control': 'max-age=0' } })).status, 304, '그대로면 다시 안 받음');
  for (const pg of ['/terms.html', '/privacy.html']) assert.equal((await fetch(base + pg)).status, 200, pg);

  wsB2.close();
  await sleep(200);
  st = await call(c3.cookie, '/api/state');
  assert.equal(st.json.users.find((u) => u.id === minjun.id).online, false, '접속 종료 후 오프라인');
  console.log('모든 스모크 테스트 통과');
})().then(() => { srv.kill(); pushSrv.close(); process.exit(0); }, (e) => { console.error(e); srv.kill(); process.exit(1); });
