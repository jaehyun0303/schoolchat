'use strict';
// "밤의 학교" 맵 — 서버(이동·거리 검사)와 브라우저(그리기)가 같이 써요.
// 좌표 단위는 칸(타일). x는 오른쪽, y는 아래쪽으로 커져요.
(function (root) {
  const W = 64, H = 40;
  // [x0, y0, x1, y1) 바닥
  const ROOMS = [
    { id: 'lib', name: '도서관', r: [2, 2, 15, 12], floor: '#6B5440', floor2: '#5E4937' },
    { id: 'cafe', name: '급식실', r: [22, 2, 41, 14], floor: '#8A8F9C', floor2: '#7D8290' },
    { id: 'sci', name: '과학실', r: [48, 2, 62, 12], floor: '#4F7A78', floor2: '#466E6C' },
    { id: 'nurse', name: '보건실', r: [48, 16, 61, 24], floor: '#9DB7C9', floor2: '#8FAABD' },
    { id: 'bcast', name: '방송실', r: [2, 16, 12, 23], floor: '#5A4E78', floor2: '#50456C' },
    { id: 'elec', name: '전기실', r: [15, 18, 25, 25], floor: '#5C5F4A', floor2: '#525541' },
    { id: 'boil', name: '보일러실', r: [36, 18, 46, 25], floor: '#7A4E3E', floor2: '#6E4536' },
    { id: 'gym', name: '체육관', r: [2, 31, 19, 38], floor: '#B07B45', floor2: '#A2703D' },
    { id: 'music', name: '음악실', r: [22, 31, 35, 38], floor: '#7A5A7E', floor2: '#6E5072' },
    { id: 'office', name: '교무실', r: [40, 31, 62, 38], floor: '#5B6B86', floor2: '#52617A' }
  ];
  const HALLS = [
    [15, 6, 22, 9], [41, 6, 48, 9], [6, 12, 9, 16], [5, 23, 8, 27], [4, 27, 61, 30], [30, 14, 33, 27],
    [25, 20, 30, 23], [33, 20, 36, 23], [53, 12, 56, 16], [53, 24, 56, 27],
    [9, 30, 12, 31], [27, 30, 30, 31], [49, 30, 52, 31]
  ];
  // 지나갈 수 없는 가구 (시야는 가리지 않아요)
  const FURN = [
    { r: [5, 4, 6, 9], k: 'shelf' }, { r: [8, 4, 9, 9], k: 'shelf' }, { r: [11, 4, 12, 9], k: 'shelf' },
    { r: [25, 5, 29, 7], k: 'table' }, { r: [34, 5, 38, 7], k: 'table' }, { r: [25, 10, 29, 12], k: 'table' }, { r: [34, 10, 38, 12], k: 'table' },
    { r: [51, 5, 58, 6], k: 'bench' }, { r: [51, 8, 58, 9], k: 'bench' },
    { r: [58, 17, 60, 20], k: 'bed' },
    { r: [4, 17, 9, 18], k: 'desk' },
    { r: [39, 20, 43, 23], k: 'boiler' },
    { r: [24, 32, 27, 33], k: 'piano' },
    { r: [43, 33, 47, 34], k: 'desk' }, { r: [50, 33, 54, 34], k: 'desk' }
  ];
  // 임무 장소. kind: wires(전선) hold(기다리기) sequence(순서) slider(맞추기) click(정리) swipe(카드)
  const STATIONS = [
    { room: 'lib', x: 13.5, y: 10.5, kind: 'click', name: '책 정리하기', icon: '📚' },
    { room: 'lib', x: 3.5, y: 10.5, kind: 'hold', sec: 6, name: '자료 내려받기', icon: '💾' },
    { room: 'cafe', x: 39.5, y: 12.5, kind: 'hold', sec: 3, name: '음식물 쓰레기 버리기', icon: '🗑️' },
    { room: 'cafe', x: 23.5, y: 2.5, kind: 'wires', name: '자판기 전선 고치기', icon: '🔌' },
    { room: 'sci', x: 60.5, y: 2.5, kind: 'sequence', name: '실험 순서 맞추기', icon: '🧪' },
    { room: 'sci', x: 49.5, y: 10.5, kind: 'slider', name: '약품 온도 맞추기', icon: '🌡️' },
    { room: 'nurse', x: 50.5, y: 17.5, kind: 'hold', sec: 7, name: '체온 재기', icon: '🩺' },
    { room: 'bcast', x: 6.5, y: 18.5, kind: 'slider', name: '방송 볼륨 맞추기', icon: '🎙️' },
    { room: 'bcast', x: 10.5, y: 21.5, kind: 'wires', name: '마이크 선 연결하기', icon: '🔌' },
    { room: 'elec', x: 16.5, y: 18.5, kind: 'wires', name: '배전반 전선 연결하기', icon: '⚡' },
    { room: 'boil', x: 41.5, y: 18.5, kind: 'slider', name: '보일러 압력 맞추기', icon: '♨️' },
    { room: 'gym', x: 3.5, y: 36.5, kind: 'click', name: '농구공 정리하기', icon: '🏀' },
    { room: 'music', x: 25.5, y: 33.5, kind: 'slider', name: '피아노 조율하기', icon: '🎹' },
    { room: 'music', x: 33.5, y: 36.5, kind: 'sequence', name: '악보 순서 맞추기', icon: '🎼' },
    { room: 'office', x: 60.5, y: 31.5, kind: 'swipe', name: '학생증 찍기', icon: '🪪' },
    { room: 'office', x: 41.5, y: 36.5, kind: 'hold', sec: 6, name: '성적 자료 올리기', icon: '📤' }
  ];
  const MIN_MS = { wires: 1500, sequence: 1500, slider: 900, click: 1500, swipe: 700 };
  const taskMinMs = (s) => (s.kind === 'hold' ? s.sec * 1000 - 400 : MIN_MS[s.kind]);
  // 환기구 (임포스터만): links = 이어진 환기구 번호
  const VENTS = [
    { x: 13.5, y: 3.5, links: [1, 2] }, { x: 3.5, y: 21.5, links: [0, 2] }, { x: 16.5, y: 23.5, links: [0, 1] },
    { x: 40.5, y: 2.5, links: [4, 5] }, { x: 37.5, y: 24.5, links: [3, 5] }, { x: 31.5, y: 28.5, links: [3, 4, 9] },
    { x: 60.5, y: 10.5, links: [7, 8] }, { x: 59.5, y: 22.5, links: [6, 8] }, { x: 60.5, y: 36.5, links: [6, 7] },
    { x: 17.5, y: 36.5, links: [5] }
  ];
  const BUTTON = { x: 31.5, y: 8.5 };     // 급식실 비상벨
  const PANELS = {
    lights: { x: 23.5, y: 18.5, room: 'elec', name: '두꺼비집' },
    boilA: { x: 36.5, y: 21.5, room: 'boil', name: '보일러 왼쪽 밸브' },
    boilB: { x: 45.5, y: 21.5, room: 'boil', name: '보일러 오른쪽 밸브' }
  };
  const RANGE = { use: 1.5, kill: 1.6, report: 2.2, vent: 1.2 };

  // 0 벽, 1 바닥, 2 가구
  const grid = new Uint8Array(W * H);
  const roomIdx = new Int8Array(W * H).fill(-1);
  const carve = ([x0, y0, x1, y1], v, ri) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { grid[y * W + x] = v; if (ri !== undefined) roomIdx[y * W + x] = ri; }
  };
  HALLS.forEach((r) => carve(r, 1));
  ROOMS.forEach((rm, i) => carve(rm.r, 1, i));
  FURN.forEach((f) => carve(f.r, 2));

  const cell = (x, y) => {
    const tx = Math.floor(x), ty = Math.floor(y);
    return tx < 0 || ty < 0 || tx >= W || ty >= H ? 0 : grid[ty * W + tx];
  };
  const R = 0.32; // 캐릭터 반지름
  const free = (x, y) => cell(x - R, y - R) === 1 && cell(x + R, y - R) === 1 && cell(x - R, y + R) === 1 && cell(x + R, y + R) === 1;
  // 벽에 부딪히면 미끄러지듯 이동
  function move(x, y, dx, dy) {
    let nx = x + dx, ny = y;
    if (!free(nx, ny)) nx = x;
    ny = y + dy;
    if (!free(nx, ny)) ny = y;
    return [nx, ny];
  }
  // 두 점 사이에 벽(가구 말고)이 있는지
  function sees(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.2);
    for (let i = 1; i < n; i++) if (cell(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n) === 0) return false;
    return true;
  }
  const roomAt = (x, y) => {
    const i = roomIdx[Math.floor(y) * W + Math.floor(x)];
    return i >= 0 ? ROOMS[i] : null;
  };
  const roomName = (x, y) => (roomAt(x, y) || { name: '복도' }).name;
  const roomById = (id) => ROOMS.find((r) => r.id === id);
  // 회의 뒤에 모이는 자리 (비상벨 둘레)
  function seat(i, n) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    return [BUTTON.x + Math.cos(a) * 2.2, BUTTON.y + Math.sin(a) * 1.6];
  }
  const COLORS = [
    { id: 'red', name: '빨강', c: '#E5484D', d: '#A2262B' }, { id: 'blue', name: '파랑', c: '#3B82F6', d: '#1E4FB0' },
    { id: 'green', name: '초록', c: '#22A559', d: '#146B39' }, { id: 'yellow', name: '노랑', c: '#F5C518', d: '#B08A06' },
    { id: 'orange', name: '주황', c: '#F97316', d: '#B04E0C' }, { id: 'pink', name: '분홍', c: '#F472B6', d: '#B23E7E' },
    { id: 'purple', name: '보라', c: '#8B5CF6', d: '#5B30BE' }, { id: 'cyan', name: '하늘', c: '#22D3EE', d: '#0E8FA6' },
    { id: 'white', name: '하양', c: '#F1F2F6', d: '#A9ADBA' }, { id: 'brown', name: '갈색', c: '#9A6B45', d: '#64432A' }
  ];
  // ---------- 방 설정 (방장이 대기실에서 바꿔요). 기본값은 원래 규칙 그대로예요 ----------
  // t: n 숫자, b 켜기·끄기, s 고르기 · u: 단위
  const OPTS = [
    { k: 'imps', g: '역할', n: '임포스터 수', t: 'n', min: 0, max: 3, step: 1, d: 0, u: '명', zero: '자동' },
    { k: 'reveal', g: '역할', n: '쫓아낼 때 역할 공개', t: 'b', d: true },
    { k: 'speed', g: '움직임과 시야', n: '걷는 속도', t: 'n', min: 0.75, max: 1.5, step: 0.25, d: 1, u: '배' },
    { k: 'crewV', g: '움직임과 시야', n: '크루원 시야', t: 'n', min: 0.5, max: 2, step: 0.25, d: 1, u: '배' },
    { k: 'impV', g: '움직임과 시야', n: '임포스터 시야', t: 'n', min: 0.5, max: 2, step: 0.25, d: 1, u: '배' },
    { k: 'killCd', g: '처치', n: '처치 쿨타임', t: 'n', min: 10, max: 60, step: 2, d: 22, u: '초' },
    { k: 'killR', g: '처치', n: '처치 거리', t: 's', d: 1, v: ['짧게', '보통', '길게'] },
    { k: 'tasks', g: '임무', n: '한 사람당 임무 수', t: 'n', min: 1, max: 10, step: 1, d: 5, u: '개' },
    { k: 'bar', g: '임무', n: '전체 임무 막대', t: 's', d: 0, v: ['항상', '회의 때만', '안 보여요'] },
    { k: 'meetings', g: '회의', n: '비상벨 횟수', t: 'n', min: 0, max: 5, step: 1, d: 1, u: '번', zero: '못 눌러요' },
    { k: 'btnCd', g: '회의', n: '비상벨 쿨타임', t: 'n', min: 0, max: 60, step: 5, d: 15, u: '초', zero: '없음' },
    { k: 'discuss', g: '회의', n: '토론 시간', t: 'n', min: 0, max: 60, step: 5, d: 15, u: '초', zero: '바로 투표' },
    { k: 'vote', g: '회의', n: '투표 시간', t: 'n', min: 15, max: 180, step: 15, d: 60, u: '초' },
    { k: 'anon', g: '회의', n: '익명 투표', t: 'b', d: false }
  ];
  // 믿을 수 없는 값도 안전하게: 모르는 건 버리고, 범위와 간격에 맞춰요
  function cleanOpt(o, base) {
    const r = {}; o = o && typeof o === 'object' ? o : {}; base = base || {};
    for (const q of OPTS) {
      let v = Object.prototype.hasOwnProperty.call(o, q.k) ? o[q.k] : base[q.k]; const was = base[q.k] ?? q.d;
      if (q.t === 'b') v = typeof v === 'boolean' ? v : was;
      else { v = typeof v === 'number' && Number.isFinite(v) ? v : was; const lo = q.t === 's' ? 0 : q.min, hi = q.t === 's' ? q.v.length - 1 : q.max, st = q.step || 1; v = Math.min(hi, lo + Math.round((Math.max(lo, Math.min(hi, v)) - lo) / st) * st); v = Math.round(v * 100) / 100; }
      r[q.k] = v;
    }
    return r;
  }
  const optText = (q, v) => (q.t === 'b' ? (v ? '켜기' : '끄기') : q.t === 's' ? q.v[v] : q.zero && !v ? q.zero : v + q.u);
  const KILLR = [1.1, 1.6, 2.3];
  const maxImps = (n) => (n >= 9 ? 3 : n >= 7 ? 2 : 1); // 이보다 많으면 시작하자마자 끝나 버려요
  const impCount = (n, o) => Math.min(maxImps(n), (o && o.imps) || (n >= 7 ? 2 : 1));

  // ---------- 대기실 (게임 전에 걸어 다니는 작은 교실) ----------
  const LOB = { W: 18, H: 11, FURN: [{ r: [7, 1.2, 11, 2.3], k: 'teacher' }, ...[[3, 4.4], [7.9, 4.4], [12.8, 4.4], [3, 7.2], [7.9, 7.2], [12.8, 7.2]].map(([x, y]) => ({ r: [x, y, x + 2.2, y + 0.95], k: 'desk' }))], PC: { x: 9, y: 2.75 }, LOCK: { x: 1.3, y: 1.5 } };
  LOB.free = (x, y) => x > 0.5 && y > 0.75 && x < LOB.W - 0.5 && y < LOB.H - 0.55 && !LOB.FURN.some(({ r }) => x > r[0] - 0.3 && x < r[2] + 0.3 && y > r[1] - 0.25 && y < r[3] + 0.2);
  LOB.move = (x, y, dx, dy) => { let nx = x + dx, ny = y; if (!LOB.free(nx, ny)) nx = x; ny = y + dy; if (!LOB.free(nx, ny)) ny = y; return [nx, ny]; };
  LOB.spawn = (i) => [4 + (i % 5) * 2.4, i < 5 ? 9.3 : 6.4];
  const api = { OPTS, cleanOpt, optText, KILLR, maxImps, impCount, LOB, W, H, ROOMS, HALLS, FURN, STATIONS, VENTS, BUTTON, PANELS, RANGE, COLORS, R, grid, cell, free, move, sees, roomAt, roomName, roomById, seat, taskMinMs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SpyMap = api;
})(typeof window !== 'undefined' ? window : globalThis);
