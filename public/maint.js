'use strict';
// 🔧 서버 점검 안내. 점검 전에는 남은 시간을, 점검하는 동안에는 곧 다시 이어진다고 알려요. 게임 화면 위에도 보여요
const Maint = (() => {
  let box = null, at = 0, tm = 0, small = 0, down = false;
  const show = (t, cls = '') => { if (!box) { box = h('div', { role: 'status' }); (document.fullscreenElement || document.body).append(box); } else if (!box.isConnected) (document.fullscreenElement || document.body).append(box); box.className = 'maint ' + cls; if (box.textContent !== t) box.textContent = t; };
  const hide = () => { clearInterval(tm); if (box) box.remove(); box = null; at = 0; down = false; };
  const clock = (s) => (s >= 60 ? `${s / 60 | 0}분 ${String(s % 60).padStart(2, '0')}초` : `${s}초`);
  function tick() { const s = Math.ceil((at - Date.now()) / 1000); if (down || s <= 0) return show('🔧 서버 점검 중이에요. 끝나면 저절로 다시 이어져요', 'now'); if (Date.now() < small || s <= 10) show(`🔧 ${clock(s)} 뒤에 서버 점검을 해요. 하던 판만 마무리해 주세요`); else show(`🔧 점검까지 ${clock(s)}`, 'mini'); }
  function on(d) { if (d.ms < 0) return hide(); at = Date.now() + d.ms; small = Date.now() + 9000; clearInterval(tm); tm = setInterval(tick, 500); tick(); }
  // 알린 뒤에 끊기면 점검 중으로, 다시 이어지면 끝났다고 알려요
  function lost() { if (!at) return false; down = true; tick(); return true; }
  function back() { if (!at || !down) return; clearInterval(tm); at = 0; down = false; show('✅ 점검이 끝났어요! 이제 다시 놀아도 돼요', 'ok'); setTimeout(() => { if (!at) hide(); }, 5000); }
  return { on, lost, back };
})();
