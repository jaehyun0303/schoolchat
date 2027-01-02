// 설치 가능한 앱(PWA)용 서비스 워커. 채팅/로그인 데이터(API)는 절대 저장하지 않고,
// 화면 파일만 "인터넷 우선, 안 되면 저장본" 방식으로 써서 새 버전이 항상 바로 반영돼요.
const CACHE = 'dtalk-shell-v138';
const SHELL = ['/', '/style.css', '/app.js', '/touch.js', '/perf.js', '/youtube.js', '/youtube.css', '/chess.js', '/chess-ai.js', '/games.js', '/bbsim.js', '/bb-client.js', '/snowsim.js', '/snow-client.js', '/toon.js', '/tactic-sim.js', '/tactic-maps.js', '/tactic-client.js', '/stock-client.js', '/lock.js', '/maint.js', '/play.css', '/extras.js', '/patchnotes.js', '/popnotes.js', '/spymap.js', '/spy-client.js', '/spy-lobby.js', '/kartmap.js', '/kart-gacha.js', '/kart-client.js', '/kart-lobby.js', '/kart-center.js', '/kart-center.css', '/kart-shapes.js', '/kart/dragon_boost_vfx3d.js', '/plaza/kit.js', '/kart/scene.js', '/rrmap.js', '/rrphys.js', '/racer-r.js', '/rr/world.js', '/rr/place.js', '/rr/car.js', '/rr/fx.js', '/rr/river.js', '/kart-boat.js', '/skymap.js', '/skywild.js', '/sky-mobs.js', '/sky-client.js', '/popmap.js', '/popevent.js', '/popskin.js', '/popworld.js', '/pop-chat.js', '/pop-client.js', '/fcsim.js', '/fcplayers.js', '/fcdata.js', '/fc-client.js', '/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((r) => r || caches.match('/'))));
});

// ----- 푸시 알림 -----
// 디톡을 보고 있는 사람에게는 서버가 처음부터 알림을 보내지 않아요.
// 그래서 여기서는 받은 알림을 항상 띄워요. (아이폰은 알림을 받고도 안 띄우면 알림 권한을 끊어 버려요)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* 무시 */ }
  e.waitUntil(self.registration.showNotification(d.title || '디톡', {
    body: d.body || '새 메시지가 왔어요', icon: '/icon-192.png', badge: '/icon-192.png',
    tag: d.notice ? 'notice-' + d.notice : (d.mention ? 'mention-' : 'conv-') + d.convId, renotify: true, data: { convId: d.convId },
    vibrate: [120, 60, 120]
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const convId = e.notification.data && e.notification.data.convId;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); w.postMessage({ type: 'open-conv', convId }); return; }
    }
    await self.clients.openWindow(convId ? '/?conv=' + convId : '/');
  })());
});
