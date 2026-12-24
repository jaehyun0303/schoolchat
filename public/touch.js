'use strict';
// 지금 손가락(펜)으로 하고 있는지, 마우스로 하고 있는지 알려 줘요.
// 디벗처럼 키보드가 달린 터치 노트북은 브라우저가 "터치 기기가 아님"으로 보기 때문에, 마지막에 무엇으로 눌렀는지를 봐요.
// 바뀌면 window에 'dt-touch' 이벤트를 보내서, 게임 중에도 조이스틱이 바로 나왔다 들어가요.
const DTouch = (() => {
  const coarse = matchMedia('(pointer: coarse)');
  let finger = false;
  addEventListener('pointerdown', (e) => {
    const f = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (f === finger) return;
    finger = f; dispatchEvent(new Event('dt-touch'));
  }, true);
  return { on: () => coarse.matches || finger, can: () => coarse.matches || navigator.maxTouchPoints > 0 };
})();
