// 디톡 광장 — 도시 지도. 길, 블록, 건물 자리, 땅 높이, 부딪히는 상자를 여기서 정해요. 그림(three.js)은 하나도 없어서 node에서도 시험할 수 있어요
// x 동쪽(바다), z 남쪽, y 위. 단위 m
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hs = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hs(i, j), hs(i + 1, j), u), lerp(hs(i, j + 1), hs(i + 1, j + 1), u), v); };
export const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 5, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3 + 9) * 0.15 + vn(x * 9, y * 9) * 0.08;

export const SEA = -1.6, WALK = 0.15, LIMIT = 2100;
// 돌아다닐 수 있는 네모. 넘어가면 가장자리에서 멈춰요
export const WORLD = { x0: -3380, x1: 2240, z0: -1960, z1: 2760 }, edge = (o, m = 0) => { const x = clamp(o.x, WORLD.x0 - m, WORLD.x1 + m), z = clamp(o.z, WORLD.z0 - m, WORLD.z1 + m), out = x !== o.x || z !== o.z; o.x = x; o.z = z; return out; }, outside = (o) => o.x < WORLD.x0 || o.x > WORLD.x1 || o.z < WORLD.z0 || o.z > WORLD.z1;
// ----- 길: 남북으로 네 줄, 동서로 열네 줄 -----
export const NS = [{ x: -16, w: 9, n: '노을대로' }, { x: -146, w: 6.5, n: '시계길' }, { x: -276, w: 6.5, n: '은행나무길' }, { x: -406, w: 6.5, n: '언덕길' }];
export const EW = [-480, -360, -240, -120, 0, 120, 240, 360, 480, 600, 720, 840, 960, 1080].map((z, i) => ({ z, w: 6, n: ['등대길', '파도길', '관람차길', '구름길', '공항길', '별빛길', '모래길', '항구길', '갈매기길', '등나무길', '솔바람길', '무지개길', '종소리길', '달맞이길'][i] }));
export const CITY = { x0: -414, x1: -5, z0: -488, z1: 1088 };
export const PLAZA = { x0: -139.5, x1: -25, z0: -114, z1: 114, cx: -82, cz: 0 };
export const AIR = { x0: -900, x1: -560, z0: -430, z1: 430, rx: -770, rw: 22, rz: 400 };
export const roadAt = (x, z) => { // 0 아님, 1 남북, 2 동서, 3 교차로
  if (x > -560 && x < -412 && Math.abs(z) < 6) return 2; if (x < CITY.x0 || x > CITY.x1 || z < CITY.z0 || z > CITY.z1) return 0;
  let a = 0, b = 0; for (const r of NS) if (Math.abs(x - r.x) < r.w) a = 1; for (const r of EW) if (Math.abs(z - r.z) < r.w) b = 2; if (b && !a && z > -7 && z < 7 && x > -140 && x < -24) b = 0; return a + b;
};
// ----- 블록과 건물 -----
export const HOTELS = ['노을호텔', '물결 여관', '분홍 파라솔', '산호 호텔', '별모래 호텔', '저녁달 호텔', '하얀 돛', '바다 엽서', '조개 호텔', '느린 파도', '일곱 등대', '구름 의자', '해변 극장', '레몬 하우스', '달맞이 호텔', '은빛 갈매기'];
export const SHOPS = ['별사탕 카페', '달빛 분식', '만화 창고', '고래 서점', '번개 오락실', '초록 약국', '우주 문구', '솜사탕 옷집', '뭉게 빵집', '심야 라면', '도토리 마트', '필름 사진관', '종이배 꽃집', '파랑 레코드', '토끼 세탁소', '한입 도넛'];
export const BLOCKS = [], BUILD = [], TREES = [], LAMPS = [], PALMS = [], PARKED = [], SPOT = {};
const PASTEL = [0xf6d9c4, 0xf3b9a5, 0xbfe0d6, 0xf7e7b8, 0xc8d8ee, 0xf2c3cf, 0xffffff, 0xe9e1d2], STONE = [0xb9aea0, 0xa59a90, 0xc9bfb0, 0x8f8a88, 0xa38a78, 0x8c6a5a, 0xb7b2a8], GLASS = [0x7ea3b8, 0x6b8fa8, 0x8ab0b0, 0x9a93b5, 0xa9a08a];
const R0 = rng(20270101);
// 특별한 건물: 블록 번호 → 무엇을 세울지
const SPECIAL = { '1,1': 'police', '1,6': 'hospital', '0,2': 'gear', '0,5': 'garage', '1,2': 'park', '1,5': 'park', '1,9': 'park', '2,11': 'park', '2,1': 'stadium' };
const NAMES = { police: '노을 경찰서', hospital: '디톡 병원', gear: '장비 가게', garage: '번개 정비소' };
for (let i = 0; i < 3; i++) for (let j = 0; j < EW.length - 1; j++) {
  const e = NS[i], w = NS[i + 1], n = EW[j], s = EW[j + 1], b = { i, j, x0: w.x + w.w, x1: e.x - e.w, z0: n.z + n.w, z1: s.z - s.w }; if (i === 0 && (j === 3 || j === 4)) { if (j === 3) { b.z1 = EW[5].z - 6; b.plaza = 1; BLOCKS.push(b); } continue; }
  BLOCKS.push(b); const sp = SPECIAL[i + ',' + j]; b.sp = sp; if (sp === 'park' || sp === 'stadium') continue;
  const X0 = b.x0 + 5, X1 = b.x1 - 5, mid = (X0 + X1) / 2, dep = 44, r = rng(i * 91 + j * 17 + 5);
  for (const side of [1, -1]) { // 1 = 동쪽 줄(길을 보고 서요), -1 = 서쪽 줄
    let z = b.z0 + 5; const end = b.z1 - 5, front = side > 0 ? X1 : X0; let k = 0;
    while (z < end - 13) {
      let len = 17 + r() * 19; if (end - z - len < 15) len = end - z; len = Math.min(len, 44); const z1 = z + len, d = dep * (0.72 + r() * 0.28), x0 = side > 0 ? front - d : front, x1 = side > 0 ? front : front + d, zm = (z + z1) / 2, c = clamp(Math.max(1 - Math.abs(zm) / 420, 1 - Math.abs(zm - 790) / 300), 0, 1);
      const o = { x0, x1, z0: z, z1, side, seed: Math.floor(r() * 997), row: i * 2 + (side > 0 ? 0 : 1) };
      if (o.row === 0) Object.assign(o, { st: 0, h: 13 + Math.floor(r() * 6) * 3.6, col: PASTEL[Math.floor(r() * 8)], name: HOTELS[(j * 3 + k) % 16], neon: Math.floor(r() * 6) });
      else if (i === 0) Object.assign(o, { st: 1, h: 11 + r() * 18, col: STONE[Math.floor(r() * 7)], name: SHOPS[(j * 3 + k) % 16], neon: Math.floor(r() * 6) });
      else if (i === 1) Object.assign(o, r() < 0.45 ? { st: 3, h: 24 + r() * 34 + c * 20, col: STONE[Math.floor(r() * 7)] } : { st: 1, h: 14 + r() * 24, col: r() < 0.5 ? STONE[Math.floor(r() * 7)] : PASTEL[Math.floor(r() * 8)], name: SHOPS[(j * 5 + k + 7) % 16], neon: Math.floor(r() * 6) });
      else Object.assign(o, r() < 0.35 + c * 0.45 ? { st: 2, h: 46 + r() * 40 + c * 70, col: GLASS[Math.floor(r() * 5)] } : { st: 3, h: 26 + r() * 30 + c * 26, col: STONE[Math.floor(r() * 7)] });
      if (sp && side === (i === 0 ? 1 : 1) && k === 0) { Object.assign(o, { kind: sp, name: NAMES[sp], st: sp === 'garage' || sp === 'gear' ? 1 : 3, h: { police: 17, hospital: 30, gear: 9, garage: 8 }[sp], col: { police: 0xc3ccd8, hospital: 0xf0f2f2, gear: 0xb98a5a, garage: 0xd0664a }[sp], neon: { police: 1, hospital: 5, gear: 2, garage: 0 }[sp] }); SPOT[sp] = { x: side > 0 ? x1 + 3 : x0 - 3, z: (z + z1) / 2, h: side > 0 ? Math.PI / 2 : -Math.PI / 2 }; }
      if (o.name && !o.kind) o.neon = (HOTELS.indexOf(o.name) + 1 || SHOPS.indexOf(o.name) + 3) % 6;
      o.x = (o.x0 + o.x1) / 2; o.z = (o.z0 + o.z1) / 2; BUILD.push(o); z = z1 + (r() < 0.6 ? 0.02 : 3 + r() * 3); k++;
    }
  }
  b.alley = [mid - 4, mid + 4];
}
// 가장 높은 디톡 타워
{ const o = BUILD.filter((q) => q.row === 4 && Math.abs(q.z) < 120).sort((a, b) => Math.abs(a.z - 60) - Math.abs(b.z - 60))[0]; Object.assign(o, { st: 2, h: 168, col: 0x7aa6c8, kind: 'tower', name: '디톡 타워' }); SPOT.tower = { x: o.x, z: o.z, y: o.h }; }

// ----- 마을: 큰길 하나 양쪽으로 가게가 늘어서요. 지도 곳곳에 있어요 -----
export const SHOPSPOT = [{ k: 'gear', ...SPOT.gear }, { k: 'garage', ...SPOT.garage }];
export const TOWNS = [
  { n: '모래별 마을', x: -2600, z0: 300, z1: 780, st: [1, 1, 1], col: [0xd9a878, 0xc98a62, 0xe6c79a, 0xb9694c, 0xefdcb8], hi: 7, names: ['선인장 식당', '모래별 극장', '붉은 언덕 잡화', '사막 우체국', '별 보는 여관', '낙타 카페', '회오리 주유소', '달 그림자 상점'], seed: 11 },
  { n: '밀밭 마을', x: -1250, z0: 1690, z1: 1990, st: [1, 1, 1], col: [0xe9dcc4, 0xb5563e, 0xdfe5e0, 0xc9a26a, 0x8fa9a0], hi: 7, names: ['밀밭 빵집', '풍차 농기구', '사과나무 식당', '들꽃 상점', '반딧불 여관', '우유 가게'], seed: 23 },
  { n: '산호 마을', x: 1190, z0: -70, z1: 310, st: [0, 1, 0], col: PASTEL, hi: 12, names: ['산호 여관', '무지개 아이스크림', '거북이 다이빙', '섬 우체국', '파인애플 식당', '돌고래 호텔', '노을 잡화점', '조개 카페'], seed: 37 }
];
for (const t of TOWNS) { const r = rng(t.seed); t.w = 6; t.x0 = t.x - 52; t.x1 = t.x + 52; for (const side of [1, -1]) { let z = t.z0 + 6, k = 0; while (z < t.z1 - 18) { const len = Math.min(13 + r() * 11, t.z1 - 6 - z), d = 17 + r() * 12, f = t.x - side * (t.w + 5), x0 = side > 0 ? f - d : f, x1 = side > 0 ? f : f + d, mid = z + len / 2; if (t.n === '산호 마을' && Math.abs(mid - 120) < 13 + len / 2) { z += 6; continue; } if (t.n === '모래별 마을' && side < 0 && Math.abs(mid - 530) < 13 + len / 2) { z += 6; continue; }
  const st = t.st[Math.floor(r() * 3)], o = { x0, x1, z0: z, z1: z + len, side, seed: Math.floor(r() * 997), row: 9, st, h: st === 0 ? 10.8 + Math.floor(r() * 3) * 3.6 : t.hi * (0.75 + r() * 0.8), col: t.col[Math.floor(r() * t.col.length)], name: t.names[(k * 2 + (side > 0 ? 0 : 1)) % t.names.length], neon: Math.floor(r() * 6) }; if (k === 1) { const kd = side > 0 ? 'gear' : 'garage'; Object.assign(o, { kind: kd, name: NAMES[kd], st: 1, h: kd === 'gear' ? 9 : 8, col: kd === 'gear' ? 0xb98a5a : 0xd0664a }); SHOPSPOT.push({ k: kd, x: side > 0 ? x1 + 3 : x0 - 3, z: mid, h: side > 0 ? Math.PI / 2 : -Math.PI / 2 }); } o.x = (x0 + x1) / 2; o.z = mid; BUILD.push(o); z += len + 2 + r() * 9; k++; } } }
const inTown = (x, z) => { for (const t of TOWNS) if (x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1) return t; return null; };
// 사막 비행장
export const AIR2 = { x0: -2330, x1: -2150, z0: -390, z1: 430, rx: -2280, rw: 16, rz0: -360, rz1: 400 }, inAir = (x, z) => (x > AIR.x0 && x < AIR.x1 && Math.abs(z) < AIR.z1) || (x > AIR2.x0 && x < AIR2.x1 && z > AIR2.z0 && z < AIR2.z1);
const PADS = [...TOWNS, AIR2];
export const RIVER = (z) => -1480 + Math.sin((z - 1000) * 0.005) * 120, LAKE = { x: -1480, z: 1000, r: 270 };
export const desert = (x, z) => ss(-1880, -2260, x + (fbm(x * 0.0016 + 2, z * 0.0016) - 0.5) * 1100) * ss(-700, -480, z);

// ----- 땅 높이: 8m 칸마다 미리 계산해요. 화면의 땅과 똑같은 삼각형으로 읽어서 발이 뜨거나 묻히지 않아요 -----
export const G = { x0: -1320, z0: -1880, c: 8, nx: 291, nz: 391 }, G2 = { x0: -3400, z0: -1976, c: 16, nx: 356, nz: 299 }; // G2는 먼 땅: 16m 칸
// 북쪽 산맥을 가르는 계곡: 전투기로 지나는 길이에요
export const valley = (z) => -640 + Math.sin(z * 0.0062 + 0.6) * 170 + Math.sin(z * 0.0147) * 46;
// 산길: 도시 북쪽에서 전망대까지
const P0 = [[-406, -486, 0], [-406, -540, 1], [-430, -600, 8], [-500, -640, 16], [-560, -700, 25], [-520, -770, 34], [-430, -780, 42], [-350, -740, 50], [-270, -720, 57], [-210, -760, 63], [-200, -820, 68], [-240, -860, 71]];
export const HILL = []; for (let i = 0; i < P0.length - 1; i++) { const a = P0[Math.max(0, i - 1)], b = P0[i], c = P0[i + 1], d = P0[Math.min(P0.length - 1, i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4); for (let k = 0; k < n; k++) { const t = k / n, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); HILL.push([f(0), f(1), f(2)]); } } HILL.push(P0[P0.length - 1].slice());
SPOT.view = { x: -240, z: -866, y: 71 };
export const ISLES = [{ x: 620, z: -200, r: 150, h: 34, n: '초승달 섬' }, { x: 500, z: 470, r: 96, h: 16, n: '등대 섬' }, { x: 1560, z: 160, r: 540, h: 74, n: '무지개 섬' }];
function raw(x, z) {
  const inC = x > -470 && z > -545 && z < CITY.z1 + 57, inA = x > -930 && x <= -530 && z > -460 && z < 460, cor = x > -560 && x < -430 && Math.abs(z) < 60;
  // 바닷가: 도시 앞은 모래밭, 항구 앞은 깊은 물
  const har = ss(385, 400, z) * (1 - ss(545, 575, z)), wob = (fbm(z * 0.012 + 3, 4) - 0.5) * 34 * ss(0, 140, z > 0 ? z - CITY.z1 : -500 - z) + (fbm(z * 0.0022, 20) - 0.36) * 620 * ss(1180, 1600, z), bx = x - 4 - wob;
  let beach = bx < 0 ? 0.12 : bx < 62 ? lerp(0.12, SEA, Math.pow(bx / 62, 1.25)) : SEA - Math.min(26, (bx - 62) * 0.075); beach = lerp(beach, x < 26 ? 0.1 : SEA - Math.min(26, 4 + (x - 26) * 0.09), har);
  const dl = Math.min(x + 3030 + (fbm(z * 0.0021, 8) - 0.5) * 860 + (fbm(z * 0.011, 3) - 0.5) * 90, z + 1760 + (fbm(x * 0.004, 2) - 0.5) * 150, 2480 - z + (fbm(x * 0.0023, 6) - 0.5) * 760 + (fbm(x * 0.012, 3) - 0.5) * 80);
  // 산
  const q = Math.max(0, Math.max(-470 - x > 0 && x > -530 && !cor ? Math.min(-470 - x, x + 530) : 0, Math.max(z > CITY.z1 + 57 && x > -470 ? z - CITY.z1 - 57 : z < -545 ? -545 - z : 0, x < -930 ? -930 - x : 0, Math.abs(z) > 460 && x < -470 ? Math.abs(z) - 460 : 0))), m = inC || inA ? 0 : q;
  const des = x < -1700 ? desert(x, z) : 0, pl = Math.max(ss(-980, -1230, x) * ss(-560, -380, z), ss(540, 760, z) * ss(-440, -560, x), ss(CITY.z1 + 57, CITY.z1 + 160, z)); // pl: 완만한 들판
  let h = 0.0 + ss(0, 190, m) * lerp(1, 0.2, pl) * (18 + 92 * fbm(x * 0.0052 + 1.7, z * 0.0052)) + ss(0, 60, m) * (fbm(x * 0.03, z * 0.03) - 0.4) * 5; h *= ss(30, 230, dl) * ss(30, -120, x - 4 - wob); if (dl < 60) h = lerp(SEA - 14, h, ss(-60, 60, dl));
  if (des > 0) { const n = fbm(x * 0.0019 + 40, z * 0.0019), big = ss(0.53, 0.565, n) * 44 + ss(0.61, 0.64, n) * 40 + ss(0.7, 0.72, n) * 30; h += des * (big + 4 + 3.2 * (1 - Math.abs(Math.sin(x * 0.011 + z * 0.006 + n * 9)))) * ss(40, 260, dl); }
  if (z < -560 && x < 60) { // 뾰족한 산등성이가 겹겹이. 계곡 바닥은 평평하게 남겨요
    const w1 = (fbm(x * 0.004 + 9, z * 0.004) - 0.5) * 220, w2 = (fbm(x * 0.004, z * 0.004 + 7) - 0.5) * 220; let rg = 0, a = 0.55, f = 0.0031, pr = 1; for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(vn((x + w1) * f + i * 13, (z + w2) * f + i * 7) * 2 - 1); rg += n * n * a * pr; pr = clamp(n * 1.5, 0, 1); a *= 0.5; f *= 2.1; }
    const vd = Math.abs(x - valley(z)) + (fbm(x * 0.012, z * 0.012) - 0.5) * 60, vk = ss(46, 330, vd); h += (rg * 330 + 10) * ss(-840, -1130, z) * vk * ss(20, -260, x) * ss(20, 200, dl); if (z < -900) h = lerp(lerp(h, 5 + fbm(x * 0.01, z * 0.01) * 5, ss(-900, -1010, z) * (1 - vk)), h, vk); }
  if (dl < 60) beach = lerp(SEA - 14, beach, ss(-60, 60, dl));
  let y = x > 4 + wob ? beach : h; if (x <= 4 + wob && x > -100 && dl > 60) y = lerp(h, Math.max(0.12, h), 1);
  if (z > 640 && x < -1000 && x > -2000) { const a = Math.atan2(z - LAKE.z, x - LAKE.x), e = Math.hypot(x - LAKE.x, z - LAKE.z) / LAKE.r * (1 + 0.12 * Math.sin(a * 3) + 0.07 * Math.sin(a * 5 + 1)); if (e < 1.4) y = e < 1 ? SEA - 10 * Math.pow(1 - e, 0.6) : lerp(SEA, y, ss(1, 1.4, e)); if (z > 1150) { const d = Math.abs(x - RIVER(z)); if (d < 100) y = Math.min(y, d < 24 ? SEA - 5 * (1 - (d / 24) ** 2) : lerp(SEA, y, ss(24, 100, d))); } }
  for (const o of ISLES) { const d = Math.hypot(x - o.x, z - o.z) / o.r, a = Math.atan2(z - o.z, x - o.x), e = d * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5)); if (e < 1.5) y = Math.max(y, e < 1 ? 0.6 + (o.h - 0.6) * ss(0.86, 0.1, e) * (0.65 + 0.5 * fbm(x * 0.03, z * 0.03)) - 2.6 * ss(0.8, 1, e) : lerp(-2, -24, ss(1, 1.5, e))); }
  return y;
}
export const H = new Float32Array(G.nx * G.nz), H2 = new Float32Array(G2.nx * G2.nz);
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) H[j * G.nx + i] = raw(G.x0 + i * G.c, G.z0 + j * G.c);
const IN = { i0: (G.x0 - G2.x0) / 16, j0: (G.z0 - G2.z0) / 16, i1: (G.x0 - G2.x0) / 16 + (G.nx - 1) / 2, j1: (G.z0 - G2.z0) / 16 + (G.nz - 1) / 2 }; export const inner = (i, j) => i >= IN.i0 && i < IN.i1 && j >= IN.j0 && j < IN.j1; // G2에서 자세한 땅이 덮는 칸
for (let j = 0; j < G2.nz; j++) for (let i = 0; i < G2.nx; i++) if (!(i > IN.i0 + 9 && i < IN.i1 - 9 && j > IN.j0 + 9 && j < IN.j1 - 9)) H2[j * G2.nx + i] = raw(G2.x0 + i * 16, G2.z0 + j * 16);
// 빗방울 4만 개를 굴려서 산을 깎아요: 흙을 파서 아래에 쌓으면 진짜 산처럼 골이 생겨요
{ const r = rng(8), N = G.nx, at = (x, z) => { const i = x | 0, j = z | 0, f = x - i, g = z - j, k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1]; return [a * (1 - f) * (1 - g) + b * f * (1 - g) + c * (1 - f) * g + d * f * g, (b - a) * (1 - g) + (d - c) * g, (c - a) * (1 - f) + (d - b) * f]; }, put = (x, z, v) => { const i = x | 0, j = z | 0, f = x - i, g = z - j, k = j * N + i; H[k] += v * (1 - f) * (1 - g); H[k + 1] += v * f * (1 - g); H[k + N] += v * (1 - f) * g; H[k + N + 1] += v * f * g; };
  for (let n = 0; n < 42000; n++) { let x = 3 + r() * (N - 6), z = 3 + r() * 160, dx = 0, dz = 0, sp = 1, wa = 1, sed = 0; if (at(x, z)[0] < 14) continue; for (let s = 0; s < 46; s++) { const [h, gx, gz] = at(x, z); if (h < 7) break; dx = dx * 0.3 - gx * 0.7; dz = dz * 0.3 - gz * 0.7; const l = Math.hypot(dx, dz); if (l < 1e-4) break; dx /= l; dz /= l; const ox = x, oz = z; x += dx; z += dz; if (x < 2 || z < 2 || x > N - 3 || z > 165) break; const dh = at(x, z)[0] - h, cap = Math.max(-dh, 0.05) * sp * wa * 1.3; if (sed > cap || dh > 0) { const q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.25; sed -= q; put(ox, oz, q); } else { const q = Math.min((cap - sed) * 0.28, -dh * 0.8); sed += q; put(ox, oz, -q); } sp = Math.sqrt(Math.max(0.01, sp * sp - dh * 0.12)); sp = Math.min(sp, 4); wa *= 0.972; } } }
// ----- 도시 밖 큰길: 부드러운 곡선. 높이는 땅을 따라가고, 물 위에서는 다리가 돼요. [x, z, (높이)] -----
const DS = 6, sea = (x, z) => raw(x, z);
export const ROUTES = [
  { n: '무지개 대교', w: 6.6, fix: 1, p: [[-7, 120, 0.04], [-4, 120, 0.2], [12, 120, 0.8], [60, 120, 5], [150, 120, 14], [330, 120, 21], [540, 120, 24], [750, 120, 21], [900, 120, 12], [990, 120, 4], [1060, 120, 0.4], [1100, 120, 0.02], [1186, 120, 0.02]] },
  { n: '무지개 일주로', w: 6, loop: 1, p: [[1190, -60, 0.02], [1190, 30, 0.02], [1190, 120, 0.02], [1190, 210, 0.02], [1190, 300, 0.02], [1270, 440], [1440, 530], [1660, 510], [1830, 390], [1900, 200], [1860, -10], [1700, -180], [1500, -215], [1320, -170]] },
  { n: '해안 고속도로', w: 7.4, p: [[-16, 1086, 0.02], [-16, 1170, 0.1], [-90, 1300], [-250, 1420], [-480, 1490], [-740, 1490], [-960, 1470], [-1120, 1490], [-1220, 1575], [-1250, 1700, 0.02], [-1250, 1800, 0.02], [-1250, 1890, 0.02], [-1250, 1985, 0.02], [-1330, 2085, 3], [-1480, 2110, 6.5], [-1590, 2110, 7], [-1700, 2110, 6.5], [-1880, 2040], [-2140, 1850], [-2360, 1580], [-2520, 1280], [-2596, 980], [-2600, 780, 0.02], [-2600, 620, 0.02], [-2600, 460, 0.02], [-2600, 300, 0.02], [-2590, 120], [-2520, -140], [-2440, -380], [-2250, -545], [-1960, -560], [-1640, -500], [-1320, -500], [-1080, -540], [-860, -545], [-660, -560], [-500, -556], [-424, -548, 1.9], [-406, -522, 0.8]] },
  { n: '들판길', w: 6, p: [[-414, 480, 0.02], [-490, 488], [-660, 520], [-900, 575], [-1180, 640], [-1480, 670], [-1800, 640], [-2100, 575], [-2380, 540], [-2540, 530, 0.02], [-2596, 530, 0.02]] },
  // 숲길: 아래는 진흙과 물웅덩이, 올라가면 눈길. 산에서 가장 완만한 곳을 찾아서 냈어요
  { n: '바람숲 오프로드', w: 4.3, mud: 1, p: [[-880, -554], [-912, -588], [-916, -645], [-938, -692], [-975, -745], [-984, -800], [-1012, -856], [-1056, -898], [-1100, -938], [-1142, -966], [-1174, -1012], [-1186, -1065], [-1190, -1125], [-1184, -1180], [-1166, -1224]] },
  // 벚꽃 언덕 마을: 시계길 끝에서 건널목을 건너 역까지 올라가요. own: 길 그림은 village.js가, walk: 양옆 보도
  { n: '벚꽃 언덕 마을', w: 4.2, fix: 1, own: 1, walk: 2.6, p: [[-146, -486, 0.02], [-146, -500, 0.05], [-146, -520, 0.5], [-146, -548, 2.1], [-146, -574, 3.9], [-146, -583, 4.36], [-146, -590, 4.4], [-146, -597, 4.42], [-145.5, -610, 4.9], [-143, -624, 6.1], [-134, -640, 7.8], [-118, -651, 9.2], [-96, -655, 10.1], [-74, -653.5, 10.5], [-56, -648, 10.6]] }
];
export const VIL = ROUTES[5], inVil = (x, z, m = 0) => x > -232 - m && x < -34 + m && z > -694 - m && z < -508 + m;
// ----- 바닷가 열차: 언덕 위 벚꽃마을역 → 건널목 → 바다 위 파도역 → 광장 앞 해변역. 1m마다 점을 찍어 둬요 -----
export const RAIL = []; { const C = [[-50, -672], [-262, -672, 41], [-262, -590, 41], [235, -590, 120], [235, 40, 120], [44, 40]], P = []; let [x, z] = C[0]; const line = (a, b) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let i = 0; i < n; i++) P.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]); };
  for (let i = 1; i < C.length; i++) { const [cx, cz, r] = C[i]; if (!r) { line([x, z], C[i]); P.push([cx, cz]); break; } const l = Math.hypot(cx - x, cz - z), a = [(cx - x) / l, (cz - z) / l], n = C[i + 1], m = Math.hypot(n[0] - cx, n[1] - cz), b = [(n[0] - cx) / m, (n[1] - cz) / m], s = [cx - a[0] * r, cz - a[1] * r], o = [s[0] + b[0] * r, s[1] + b[1] * r], N = Math.round(r * Math.PI / 2); if (l > r + 0.5) line([x, z], s); for (let k = 0; k < N; k++) { const t = k / N * Math.PI / 2; P.push([o[0] - b[0] * r * Math.cos(t) + a[0] * r * Math.sin(t), o[1] - b[1] * r * Math.cos(t) + a[1] * r * Math.sin(t)]); } x = cx + b[0] * r; z = cz + b[1] * r; }
  const Q = []; let acc = 0; P.forEach((p, i) => { if (!i) return Q.push(p); const a = P[i - 1], d = Math.hypot(p[0] - a[0], p[1] - a[1]); while (acc + d >= 1) { const t = (1 - acc) / d, q = [lerp(a[0], p[0], t), lerp(a[1], p[1], t)]; Q.push(q); a[0] = q[0]; a[1] = q[1]; const e = Math.hypot(p[0] - a[0], p[1] - a[1]); acc = 0; if (e < 1) { acc = e; return; } } acc += d; });
  Q.forEach((p, i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; RAIL.push([p[0], p[1], 0, (b[0] - a[0]) / l, (b[1] - a[1]) / l]); }); }
export const RL = RAIL.length - 1, railAt = (s) => { const i = clamp(Math.floor(s), 0, RL - 1), t = clamp(s - i, 0, 1), a = RAIL[i], b = RAIL[i + 1]; return [0, 1, 2, 3, 4].map((k) => lerp(a[k], b[k], t)); };
const sOf = (x, z) => { let b = 0, bd = 1e9; RAIL.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; b = i; } }); return b; };
export const XS = sOf(-146, -590); // 건널목 자리
{ const a = 62, b = XS - 24, c = RL - 250, d = RL - 70; RAIL.forEach((p, s) => { p[2] = s < b ? lerp(20, 4.4, clamp((s - a) / (b - a), 0, 1)) : lerp(4.4, 3, ss(c, d, s)); }); for (let it = 0; it < 2; it++) { const Y = RAIL.map((p) => p[2]); RAIL.forEach((p, i) => { let q = 0, n = 0; for (let k = -12; k <= 12; k++) { q += Y[clamp(i + k, 0, RL)]; n++; } p[2] = q / n; }); } }
// 역: s 가운데, side 타는 곳이 있는 쪽(0은 가운데), 문이 열려 있는 시간
export const STN = [{ n: '벚꽃마을역', s: 38, side: -1, wait: 22 }, { n: '파도역', s: sOf(235, -380), side: 0, wait: 12 }, { n: '해변역', s: RL - 24, side: -1, wait: 22 }];
// 두 줄 철길의 벌어진 정도. 끝 역에서는 한 줄로 모여요
export const railGap = (s) => 2.1 * ss(62, 104, s) * ss(RL - 50, RL - 92, s) + 1.45 * ss(70, 34, Math.abs(s - STN[1].s));
// 열차 시간표: 네 편이 똑같은 간격으로 오가요. 시각만 알면 어디 있는지 정해져서 모두에게 같은 자리에 보여요
const VM = 25, AC = 1.25, legT = (l) => l / VM + VM / AC, LEG = [STN[1].s - STN[0].s, STN[2].s - STN[1].s], PLAN = []; { let t = 0; const st = (i, dir) => { PLAN.push({ t0: t, t1: t += STN[i].wait, st: i, dir }); }, go = (i, j) => { const l = Math.abs(STN[j].s - STN[i].s); PLAN.push({ t0: t, t1: t += legT(l), a: STN[i].s, l, to: j, dir: Math.sign(j - i) }); }; st(0, 1); go(0, 1); st(1, 1); go(1, 2); st(2, -1); go(2, 1); st(1, -1); go(1, 0); } void LEG;
export const CYC = PLAN[PLAN.length - 1].t1, TRAINS = 4;
export function trainAt(k, t) { const u = (((t + k * CYC / TRAINS) % CYC) + CYC) % CYC, p = PLAN.find((q) => u < q.t1) || PLAN[0], e = u - p.t0, D = p.t1 - p.t0; if (p.st != null) return { s: STN[p.st].s, v: 0, dir: p.dir, st: p.st, left: D - e, open: clamp(Math.min(e - 0.4, D - e - 1.6) / 0.9, 0, 1), leg: 0 }; const Ta = VM / AC, f = e < Ta ? 0.5 * AC * e * e : e > D - Ta ? p.l - 0.5 * AC * (D - e) ** 2 : 0.5 * VM * Ta + VM * (e - Ta); return { s: p.a + p.dir * f, v: p.dir * (e < Ta ? AC * e : e > D - Ta ? AC * (D - e) : VM), dir: p.dir, st: -1, to: p.to, left: D - e, open: 0 }; }
// 다음 열차까지 남은 초. dir 0이면 어느 쪽이든
export function nextTrain(i, t, dir = 0) { let b = 1e9; for (let k = 0; k < TRAINS; k++) { const u = (((t + k * CYC / TRAINS) % CYC) + CYC) % CYC; for (const p of PLAN) if (p.st === i && (!dir || p.dir === dir)) { if (u >= p.t0 && u < p.t1 - 2.5) return 0; b = Math.min(b, (p.t0 - u + CYC) % CYC); } } return b; }
export const crossing = (t) => { for (let k = 0; k < TRAINS; k++) { const q = trainAt(k, t), d = (XS - q.s) * q.dir; if (q.st < 0 && d > -24 && d < 8.5 * Math.max(8, Math.abs(q.v))) return true; } return false; };
const RG = new Map(); RAIL.forEach((p, i) => { for (const k of new Set([[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([a, b]) => Math.floor((p[0] + a) / 24) * 4096 + Math.floor((p[1] + b) / 24)))) { if (!RG.has(k)) RG.set(k, []); RG.get(k).push(i); } });
// 철길까지의 거리와 그 자리. 너무 멀면 null
export const railNear = (x, z) => { const L = RG.get(Math.floor(x / 24) * 4096 + Math.floor(z / 24)); if (!L) return null; let b = -1, bd = 1e9; for (const i of L) { const p = RAIL[i], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b < 0 || bd > 196 ? null : [b, Math.sqrt(bd), RAIL[b][2]]; };
export const TRAIL = ROUTES[4], PUD = [], SNOW = (x, y) => ss(108, 150, y) * ss(-820, -960, x); // 물웅덩이 [x, y, z, 방향x, 방향z, 길의 칸]. SNOW: 숲길 둘레의 눈 쌓인 정도
export const RS = [], RC = new Map(), RK = (x, z) => Math.floor(x / 64) * 4096 + Math.floor(z / 64); // 길 위의 점들
for (const r of ROUTES) { const P = r.p, n = P.length, m = r.loop ? n : n - 1, q = (i) => (r.loop ? P[(i + n) % n] : P[clamp(i, 0, n - 1)]), L = []; for (let i = 0; i < m; i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), N = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])); for (let k = 0; k < N; k++) { const t = k / N, f = (u) => 0.5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * t * t + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * t * t * t); L.push([f(0), f(1), r.fix ? f(2) : 0]); } } L.push(r.loop ? L[0].slice() : P[n - 1].slice());
  const NS2 = L.map((p, i) => { const e = L[Math.min(L.length - 1, i + 1)], d = L[Math.max(0, i - 1)]; return Math.abs(e[1] - d[1]) > Math.abs(e[0] - d[0]); }); if (!r.fix) L.forEach((p, i) => { if (!NS2[i]) return; for (const t of TOWNS) { const o = Math.max(t.z0 - p[1], p[1] - t.z1, 0); p[0] = lerp(p[0], t.x, (1 - ss(4, 70, o)) * (1 - ss(11, 36, Math.abs(p[0] - t.x)))); } }); // 마을 안에서는 곧게
  const S = [L[0]]; let acc = 0; for (let i = 1; i < L.length; i++) { acc += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); if (acc >= DS) { S.push(L[i]); acc -= DS; } } if (!r.loop) S.push(L[L.length - 1]); r.s = S; r.len = S.length;
  if (!r.fix) { let Y = S.map((p) => { if (r.mud) { const u = (p[0] - G.x0) / 8, v = (p[1] - G.z0) / 8, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * G.nx + i; return lerp(lerp(H[k], H[k + 1], f), lerp(H[k + G.nx], H[k + G.nx + 1], f), g); } const h = sea(p[0], p[1]); return h < SEA + 0.6 ? 5 : clamp(h, 0.3, 46); }); const W = r.mud ? 3 : 11; if (r.mud) { const a = S[0], e = ROUTES[2].s.reduce((b, p) => (Math.hypot(p[0] - a[0], p[1] - a[1]) < Math.hypot(b[0] - a[0], b[1] - a[1]) ? p : b)); P[0][2] = e[2]; } for (let it = 0; it < 3; it++) Y = Y.map((_, i) => { let a = 0, c = 0; for (let k = -W; k <= W; k++) { const j = r.loop ? (i + k + S.length) % S.length : clamp(i + k, 0, S.length - 1); a += Y[j]; c++; } return a / c; }); const pin = P.filter((p) => p[2] != null).map((p) => { let b = 0, bd = 1e9; S.forEach((c, i) => { const d = Math.hypot(c[0] - p[0], c[1] - p[1]); if (d < bd) { bd = d; b = i; } }); return [b, p[2]]; }).sort((a, b) => a[0] - b[0]); if (r.loop) pin.push([S.length, pin[0][1]]);
    const N = S.length, C = pin.map(([i, y]) => y - Y[i % S.length]); S.forEach((p, i) => { let a = -1; for (let k = 0; k < pin.length; k++) if (pin[k][0] <= i) a = k; const b = a + 1, da = a >= 0 ? i - pin[a][0] : 1e9, db = b < pin.length ? pin[b][0] - i : 1e9, near = da + db; let o; if (near < 40) o = lerp(C[a], C[b], da / (near || 1)) + (0); else o = (a >= 0 ? C[a] * (1 - ss(0, 34, da)) : 0) + (b < pin.length ? C[b] * (1 - ss(0, 34, db)) : 0); p[2] = Math.max(0.02, Y[i] + o); if (near < 40 && pin[a][1] === 0.02 && pin[b][1] === 0.02) p[2] = 0.02; }); const lim = (a, b) => { const m = b[2] + (r.mud ? 0.25 : 0.075) * Math.hypot(a[0] - b[0], a[1] - b[1]); if (a[2] > m) a[2] = m; }; for (let k = 0; k < (r.loop ? 2 : 1); k++) { for (let i = 1; i < N; i++) lim(S[i], S[i - 1]); if (r.loop) lim(S[0], S[N - 1]); for (let i = N - 2; i >= 0; i--) lim(S[i], S[i + 1]); if (r.loop) lim(S[N - 1], S[0]); } }
  if (r.mud) for (let i = 8; i < S.length - 8; i++) { if (Math.abs(S[i + 4][2] - S[i - 4][2]) > 11.4) continue; const y = S[i][2], W = [1, 1, 0.62, 0.34, 0.14]; for (let k = -4; k <= 4; k++) S[i + k][2] = lerp(S[i + k][2], y, W[Math.abs(k)]); PUD.push(i); i += 8 + PUD.length % 3 * 2; } // 웅덩이 자리는 평평하게
  if (r.loop) S.push(S[0].slice()); r.len = S.length; S.forEach((p, i) => { const a = S[i ? i - 1 : r.loop ? S.length - 2 : 0], b = S[i < S.length - 1 ? i + 1 : r.loop ? 1 : i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; p[3] = (b[0] - a[0]) / l; p[4] = (b[1] - a[1]) / l; const e = { r, i, x: p[0], z: p[1], y: p[2] }; RS.push(e); const k = RK(p[0], p[1]); if (!RC.has(k)) RC.set(k, []); RC.get(k).push(e); }); }
PUD.forEach((i, k) => { const p = TRAIL.s[i]; PUD[k] = [p[0], p[2], p[1], p[3], p[4], i]; });
export const roadsNear = (x, z, R) => { const o = []; for (let i = Math.floor((x - R) / 64); i <= Math.floor((x + R) / 64); i++) for (let j = Math.floor((z - R) / 64); j <= Math.floor((z + R) / 64); j++) { const L = RC.get(i * 4096 + j); if (L) for (const e of L) if (Math.hypot(e.x - x, e.z - z) < R) o.push(e); } return o; };
const SG = new Map(); for (const r of ROUTES) for (let i = 0; i < r.len - 1; i++) { const a = r.s[i], b = r.s[i + 1], m = r.w + Math.max(2, r.walk || 0); for (let u = Math.floor((Math.min(a[0], b[0]) - m) / 24); u <= Math.floor((Math.max(a[0], b[0]) + m) / 24); u++) for (let v = Math.floor((Math.min(a[1], b[1]) - m) / 24); v <= Math.floor((Math.max(a[1], b[1]) + m) / 24); v++) { const k = u * 4096 + v; if (!SG.has(k)) SG.set(k, []); SG.get(k).push([r, i, a, b]); } }
// 길 위라면 그 높이, 아니면 -99. ON에 어느 길의 어디인지 남겨요
export const ON = { r: null, i: 0, d: 0, y: 0 }; export function onRoad(x, z, m = 1.4) { const L = SG.get(Math.floor(x / 24) * 4096 + Math.floor(z / 24)); if (!L) return -99; let bd = 1e9; for (const [r, i, a, b] of L) { const dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / q, 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd && d < r.w + (r.walk && i > 1 ? r.walk : m)) { bd = d; ON.r = r; ON.i = i; ON.d = d; ON.y = lerp(a[2], b[2], t) + (r.walk ? (d > r.w && i > 1 && Math.abs(z + 590) > 5 ? 0.13 : 0) : -0.45 * clamp((d - r.w - 0.3) / 1.1, 0, 1)); } } return bd < 1e9 ? ON.y : -99; }
// 길 s(칸 단위) 위치
export const along = (r, s) => { const i = clamp(Math.floor(s), 0, r.len - 2), t = s - i, a = r.s[i], b = r.s[i + 1]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t), lerp(a[4], b[4], t)]; };
// 땅 다듬기: 길·마을·비행장 자리를 평평하게
function carve(A, g, i0) { const D = new Float32Array(A.length).fill(1e9), Y = new Float32Array(A.length), R = 74; for (const r of ROUTES) for (const p of r.s) for (let j = Math.max(0, Math.ceil((p[1] - R - g.z0) / g.c)); j <= Math.min(g.nz - 1, (p[1] + R - g.z0) / g.c); j++) for (let i = Math.max(0, Math.ceil((p[0] - R - g.x0) / g.c)); i <= Math.min(g.nx - 1, (p[0] + R - g.x0) / g.c); i++) { const d = Math.hypot(p[0] - g.x0 - i * g.c, p[1] - g.z0 - j * g.c) - r.w, k = j * g.nx + i; if (d < D[k]) { D[k] = d; Y[k] = p[2]; } }
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) { const k = j * g.nx + i, x = g.x0 + i * g.c, z = g.z0 + j * g.c; let y = A[k]; if (D[k] < R && Y[k] - y < 9) y = lerp(Y[k] - 0.5, y, ss(g.c * 1.3, g.c * 1.3 + 44, D[k])); for (const p of PADS) { const d = Math.hypot(Math.max(p.x0 - x, x - p.x1, 0), Math.max(p.z0 - z, z - p.z1, 0)); if (d < 90) y = lerp(-0.4, y, ss(g.c * 1.2, 90, d)); } A[k] = y; } }
// 벚꽃 언덕: 산비탈을 층층이 다듬어요
{ const K = [[-500, 0], [-520, 0.3], [-548, 1.9], [-574, 3.7], [-604, 4.3], [-622, 5.6], [-640, 7.4], [-656, 9.8], [-682, 11.2], [-700, 15], [-740, 34]], f = (z) => { for (let i = 1; i < K.length; i++) if (z > K[i][0]) return lerp(K[i - 1][1], K[i][1], (z - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return 34; };
  for (let j = 0; j < G.nz; j++) { const z = G.z0 + j * G.c; if (z < -760 || z > -490) continue; for (let i = 0; i < G.nx; i++) { const x = G.x0 + i * G.c, o = Math.hypot(Math.max(-300 - x, x + 46, 0), Math.max(-696 - z, z + 515, 0)); if (o > 62 || x > 2) continue; const side = ss(20, 62, Math.abs(x + 146)) * ss(-520, -560, z) * ss(-646, -628, z), y = f(z) + side * (x < -146 ? 5.5 : 4) + ss(-70, -50, x) * ss(-656, -668, z) * 9 + (fbm(x * 0.05, z * 0.05) - 0.5) * 1.6; H[j * G.nx + i] = lerp(y, H[j * G.nx + i], ss(0, 62, o)); } } }
carve(H, G); carve(H2, G2);
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const x = G.x0 + i * G.c, z = G.z0 + j * G.c; let y = H[j * G.nx + i];
  if (z < -470 && z > -930 && x < -120 && x > -650) { let bd = 1e9, by = 0; for (const p of HILL) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; by = p[2]; } } const v = Math.hypot(x - SPOT.view.x, z - SPOT.view.z); y = lerp(by - 0.1, y, ss(11, 46, bd)); y = lerp(SPOT.view.y - 0.1, y, ss(26, 60, v)); }
  if (x > CITY.x0 - 26 && x < 4 && z > -520 && z < CITY.z1 + 32) y = Math.min(y, -0.25); // 도시 바닥 아래로 숨겨요
  if (x > AIR.x0 && x < AIR.x1 + 6 && Math.abs(z) < AIR.z1) y = -0.25; if (x < -840 && z < -560) for (const p of TRAIL.s) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < 12) y = Math.min(y, p[2] - 0.3 + 1.2 * ss(7, 12, d)); } H[j * G.nx + i] = y; }
// 철길 자리: 땅에 닿는 곳은 평평하게, 산을 지나는 곳은 깎아요
{ const D = new Map(); RAIL.forEach((p) => { if (p[0] > 30) return; for (let j = Math.floor((p[1] - 26 - G.z0) / 8); j <= (p[1] + 26 - G.z0) / 8; j++) for (let i = Math.floor((p[0] - 26 - G.x0) / 8); i <= (p[0] + 26 - G.x0) / 8; i++) { const k = j * G.nx + i, d = Math.hypot(G.x0 + i * 8 - p[0], G.z0 + j * 8 - p[1]); if (!D.has(k) || D.get(k)[0] > d) D.set(k, [d, p[2]]); } });
  for (const [k, [d, y]] of D) { const g = y - 0.55, h = H[k], x = G.x0 + (k % G.nx) * 8; if (x > -5 && h < 1.5) continue; if (h > g) H[k] = lerp(g, h, ss(8.5, 24, d)); else if (g - h < 1.7) H[k] = lerp(g, h, ss(9, 18, d)); } }
const tri = (A, g, x, z) => { const u = (x - g.x0) / g.c, v = (z - g.z0) / g.c, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return -26; const f = u - i, q = v - j, k = j * g.nx + i, a = A[k], b = A[k + 1], c = A[k + g.nx], d = A[k + g.nx + 1]; return f + q < 1 ? a + (b - a) * f + (c - a) * q : d + (c - d) * (1 - f) + (b - d) * (1 - q); };
// 자세한 땅과 먼 땅이 만나는 테두리를 꼭 맞춰요. 틈이 안 보여요
{ const B = 14, L = (i, j) => H2[((G.z0 - G2.z0) / 16 + j / 2) * G2.nx + (G.x0 - G2.x0) / 16 + i / 2]; for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const q = Math.min(i, j, G.nx - 1 - i, G.nz - 1 - j); if (q > B) { i = G.nx - 2 - B; continue; } const k = j * G.nx + i; if (q) H[k] = lerp(tri(H2, G2, G.x0 + i * 8, G.z0 + j * 8), H[k], q / B); else H[k] = i % 2 ? (L(i - 1, j) + L(i + 1, j)) / 2 : j % 2 ? (L(i, j - 1) + L(i, j + 1)) / 2 : L(i, j); } }
export function land(x, z) { return x >= G.x0 && z >= G.z0 && x < G.x0 + (G.nx - 1) * 8 && z < G.z0 + (G.nz - 1) * 8 ? tri(H, G, x, z) : tri(H2, G2, x, z); }

// ----- 딛고 설 수 있는 상자와 부딪히는 상자 -----
export const BOX = []; const CELL = 24, GRID = new Map(), key = (i, j) => i * 4096 + j;
export function addBox(b) { BOX.push(b); for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) { const k = key(i, j); if (!GRID.has(k)) GRID.set(k, []); GRID.get(k).push(b); } return b; }
const NONE = []; export const near = (x, z) => GRID.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;
for (const b of BUILD) addBox({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: 0, y1: b.h, b });
// 관람차 부두(북쪽), 항구 선착장(남쪽)
export const PIER = { x0: 2, x1: 196, z0: -253, z1: -227, y: 1.7 }, QUAY = { x0: -5, x1: 34, z0: 396, z1: 548, y: 0.35 }, DOCK = [418, 448, 478, 508].map((z) => ({ x0: 34, x1: 118, z0: z - 2.2, z1: z + 2.2, y: 0.35 }));
export const RAMPS = []; // 비스듬한 판: 점프대와 부두 입구. dir 0:+x 1:-x 2:+z 3:-z 로 갈수록 높아져요
const ramp = (x0, x1, z0, z1, y0, y1, dir, kind) => { const r = { x0, x1, z0, z1, y0, y1, dir, kind }; RAMPS.push(r); return r; };
ramp(-5, 9, PIER.z0 + 5, PIER.z1 - 5, 0.1, PIER.y, 0, 'pier'); PIER.x0 = 9; addBox({ ...PIER, y0: PIER.y - 0.8, y1: PIER.y, slab: 1 }); addBox({ ...QUAY, y0: -8, y1: QUAY.y, slab: 1 }); for (const d of DOCK) addBox({ ...d, y0: d.y - 0.5, y1: d.y, slab: 1 });
// 점프대: 해변 위, 부두 끝, 공항, 도시 안
ramp(-19, -13, -330, -317, 0, 2.6, 3, 'jump'); ramp(-19, -13, 300, 313, 0, 2.6, 2, 'jump'); ramp(182, 195, -243.5, -236.5, PIER.y, PIER.y + 3.2, 0, 'jump'); ramp(-149, -143, 176, 189, 0, 2.8, 2, 'jump'); ramp(-353, -340, 117, 123, 0, 2.6, 1, 'jump'); ramp(-279, -273, -430, -417, 0, 2.6, 3, 'jump'); ramp(-640, -626, 150, 157, 0, 3.4, 0, 'jump'); ramp(-19, -13, 660, 673, 0, 2.6, 2, 'jump'); ramp(-409, -403, 800, 813, 0, 2.8, 2, 'jump'); ramp(-2200, -2190, 300, 316, 0, 3.6, 3, 'jump');
// 다리: 난간과 기둥은 부딪혀요
// 역과 기둥, 계단
export const PLAT = [], PIERS = []; { const A = STN[0], a = RAIL[A.s], ya = a[2] + 1.08, W = -1.62; void W;
  PLAT.push({ k: 0, x0: a[0] - 22, x1: a[0] + 22, z0: a[1] + 1.62, z1: a[1] + 6.6, y: ya }); const e = RAIL[STN[1].s]; PLAT.push({ k: 1, x0: e[0] - 1.9, x1: e[0] + 1.9, z0: e[1] - 21, z1: e[1] + 21, y: e[2] + 1.08 }); const c = RAIL[STN[2].s]; PLAT.push({ k: 2, x0: c[0] - 22, x1: c[0] + 20, z0: c[1] + 1.62, z1: c[1] + 6.4, y: c[2] + 1.08 });
  for (const p of PLAT) addBox({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, y0: p.y - 1.5, y1: p.y, slab: 1 });
  const p0 = PLAT[0], p2 = PLAT[2]; ramp(p0.x0 + 10, p0.x0 + 31, p0.z1, p0.z1 + 2.6, 10.45, p0.y, 1, 'step'); addBox({ x0: p0.x0 + 6.5, x1: p0.x0 + 10, z0: p0.z1, z1: p0.z1 + 2.6, y0: p0.y - 0.4, y1: p0.y, slab: 1 });
  ramp(p2.x0 - 11, p2.x0, p2.z0 + 0.6, p2.z1, 0.16, p2.y, 0, 'step');
  for (let s = 6; s < RL - 2; s += 1) { const q = RAIL[s], g = Math.max(land(q[0], q[1]), -12), h = q[2] - g, gap = q[0] > 20 || s > XS ? 11 : 17; if (h < 2.4 || s % gap !== 5 || (Math.abs(q[0] + 146) < 9 && Math.abs(q[1] + 590) < 9) || (q[0] > -6 && q[0] < 8)) continue; if (onRoad(q[0], q[1], 2) > -90) continue; PIERS.push([q[0], q[1], g - 2, q[2], Math.atan2(q[3], q[4]), s]); const c = Math.abs(q[3]) > 0.7; addBox({ x0: q[0] - (c ? 0.8 : 3.3), x1: q[0] + (c ? 0.8 : 3.3), z0: q[1] - (c ? 3.3 : 0.8), z1: q[1] + (c ? 3.3 : 0.8), y0: -30, y1: q[2] - 1.2 }); } }
export const PILLARS = [], TOWERS = [330, 750], deckAt = (p) => p[2] - land(p[0], p[1]) > 2.2; for (const r of ROUTES) for (let i = 0; i < r.len - 1; i++) { const a = r.s[i], b = r.s[i + 1]; if (r.mud || !deckAt(a) && !deckAt(b)) continue; for (const s of [1, -1]) { const o = s * (r.w + 0.25), ax = a[0] - a[4] * o, az = a[1] + a[3] * o, bx = b[0] - b[4] * o, bz = b[1] + b[3] * o; addBox({ x0: Math.min(ax, bx) - 0.14, x1: Math.max(ax, bx) + 0.14, z0: Math.min(az, bz) - 0.14, z1: Math.max(az, bz) + 0.14, y0: Math.min(a[2], b[2]) - 0.6, y1: Math.max(a[2], b[2]) + 1.05, thin: 1 }); } if (i % 8 === 4 && a[2] - land(a[0], a[1]) > 3.4 && !(r.fix && (a[0] > 240 && a[0] < 840))) { PILLARS.push([a[0], a[1], land(a[0], a[1]) - 2, a[2] - 1.7, Math.atan2(a[3], a[4]), r.w]); addBox({ x0: a[0] - 1.5, x1: a[0] + 1.5, z0: a[1] - 4, z1: a[1] + 4, y0: -30, y1: a[2] - 1.9 }); } }
for (const x of TOWERS) for (const s of [1, -1]) addBox({ x0: x - 2.2, x1: x + 2.2, z0: 120 + s * 9.4 - 1.6, z1: 120 + s * 9.4 + 1.6, y0: -30, y1: 96 });
export const rampY = (r, x, z) => { const t = r.dir === 0 ? (x - r.x0) / (r.x1 - r.x0) : r.dir === 1 ? (r.x1 - x) / (r.x1 - r.x0) : r.dir === 2 ? (z - r.z0) / (r.z1 - r.z0) : (r.z1 - z) / (r.z1 - r.z0); return r.y0 + (r.y1 - r.y0) * clamp(t, 0, 1); };
// 서 있을 수 있는 가장 높은 바닥 (y보다 0.55m 넘게 높은 곳은 벽이에요)
export function ground(x, z, y = 1e9, step = 0.55) {
  let g = land(x, z); if (x > CITY.x0 - 6 && x < 4.2 && z > CITY.z0 - 4 && z < CITY.z1 + 4) g = Math.max(g, roadAt(x, z) ? 0 : WALK); else if (x > -560 && x < CITY.x0 && Math.abs(z) < 6) g = 0; else if (inAir(x, z)) g = 0; else if (inTown(x, z)) g = WALK;
  { const q = onRoad(x, z); if (q > -90) { if (q <= y + step + 0.35 && (q > g || (q < 0.1 && g === WALK && ON.d < ON.r.w))) g = q; } }
  for (const b of near(x, z)) if (b.y1 > g && b.y1 <= y + step && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) g = b.y1;
  { const q = railNear(x, z); if (q && q[1] < 4.5 && q[2] > g && q[2] <= y + step + 0.35) g = q[2]; }
  for (const r of RAMPS) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) { const q = rampY(r, x, z); if (q > g && q <= y + step + 0.35) g = q; } return g;
}
// 원(반지름 r, 높이 y~y+h)을 벽 밖으로 밀어내요. 부딪힌 벽의 방향을 돌려줘요
export function push(p, r, h = 1.7, step = 0.55) {
  let hit = null; for (let pass = 0; pass < 2; pass++) for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const b of near(p.x + ox, p.z + oz)) { if (b.y1 <= p.y + step || b.y0 >= p.y + h) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue; if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; hit = [dx / d, dz / d, r - d, b]; } else { const q = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = q.indexOf(Math.min(...q)); if (m === 0) p.x = b.x0 - r; else if (m === 1) p.x = b.x1 + r; else if (m === 2) p.z = b.z0 - r; else p.z = b.z1 + r; hit = [[-1, 1, 0, 0][m], [0, 0, -1, 1][m], 0.1, b]; } } return hit;
}
// 철길과 벚꽃 마을 자리에는 다른 나무를 안 심어요
export const keepOff = (x, z, m = 0) => inVil(x, z, m) || (() => { const q = railNear(x, z); return !!q && q[1] < 7 + m; })();
// 총알이 처음 닿는 곳. 건물 상자와 땅만 봐요. 돌려주는 값: 거리, 면의 방향
export function ray(o, d, max) {
  let best = max, n = null, bx = null; const seen = new Set(), stepLen = CELL * 0.45; for (let t = 0; t <= Math.min(max, best + CELL); t += stepLen) for (const b of near(o.x + d.x * t, o.z + d.z * t)) { if (seen.has(b)) continue; seen.add(b); let a = 0, e = best, ax = -1; for (let k = 0; k < 3; k++) { const O = [o.x, o.y, o.z][k], D = [d.x, d.y, d.z][k], lo = [b.x0, b.y0, b.z0][k], hi = [b.x1, b.y1, b.z1][k]; if (Math.abs(D) < 1e-7) { if (O < lo || O > hi) { a = 1; e = 0; break; } continue; } let p = (lo - O) / D, q = (hi - O) / D; if (p > q) [p, q] = [q, p]; if (p > a) { a = p; ax = k; } e = Math.min(e, q); if (a > e) break; } if (a <= e && ax >= 0 && a < best) { best = a; bx = b; n = [0, 0, 0]; n[ax] = -Math.sign([d.x, d.y, d.z][ax]); } }
  if (d.y < 0.25) { const st = 3; for (let t = 0; t < best; t += st) { const y = o.y + d.y * t, x = o.x + d.x * t, z = o.z + d.z * t, g = Math.max(SEA, land(x, z), x > CITY.x0 && x < 4 && z > -490 && z < CITY.z1 + 2 ? 0 : -99); if (y < g) { let a = Math.max(0, t - st), b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2, yy = o.y + d.y * m, xx = o.x + d.x * m, zz = o.z + d.z * m; if (yy < Math.max(SEA, land(xx, zz), xx > CITY.x0 && xx < 4 && zz > -490 && zz < CITY.z1 + 2 ? 0 : -99)) b = m; else a = m; } if (b < best) { best = b; n = [0, 1, 0]; bx = null; } break; } } }
  return { t: best, n, b: bx };
}

// ----- 심고 세우는 것들 -----
for (let z = -484; z <= 1084; z += 13) { if (EW.some((e) => Math.abs(e.z - z) < 9)) continue; const r = R0; if (Math.abs(z + 240) > 16 && !(z > 390 && z < 560)) PALMS.push([1.5, z + r(), 6.8 + r() * 2.6, r() * 6.3]); if (Math.abs(z) > 126) PALMS.push([-28.2, z + 5 + r(), 6.4 + r() * 2.4, r() * 6.3]); }
for (let i = 0; i < 64; i++) { const z = -470 + R0() * 850; if (Math.abs(z + 240) < 24 || Math.abs(z - 120) < 13) continue; PALMS.push([10 + R0() * 26, z, 6 + R0() * 4, R0() * 6.3]); }
for (let i = 0; i < 46; i++) { const z = 590 + R0() * 620; PALMS.push([10 + R0() * 26, z, 6 + R0() * 4, R0() * 6.3]); }
for (const r of NS) for (let z = -466; z < CITY.z1 - 8; z += 29) if (!EW.some((e) => Math.abs(e.z - z) < 11)) { if (r.x < -100 || Math.abs(z) > 0) LAMPS.push([r.x + r.w + 1.1, z, -1, 0]); if (!(r.x === -16 && Math.abs(z) < 118)) LAMPS.push([r.x - r.w - 1.1, z + 14, 1, 0]); }
for (const e of EW) for (let x = -390; x < -30; x += 32) if (!NS.some((r) => Math.abs(r.x - x) < 12) && !(e.z === 0 && x > -145)) LAMPS.push([x, e.z + e.w + 1.1, 0, -1]);
for (const r of NS.slice(1)) for (let z = -470; z < CITY.z1 - 10; z += 17) { if (EW.some((e) => Math.abs(e.z - z) < 12)) continue; for (const s of [1, -1]) if (!(r.x === -146 && s > 0 && Math.abs(z) < 116)) TREES.push([r.x + s * (r.w + 2.1), z + s * 3, 5.4 + R0() * 2.4, R0() * 6.3, 0]); }
for (const b of BLOCKS) if (b.sp === 'park') for (let i = 0; i < 46; i++) { const x = b.x0 + 9 + R0() * (b.x1 - b.x0 - 18), z = b.z0 + 9 + R0() * (b.z1 - b.z0 - 18); if (Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) > 17) TREES.push([x, z, 6 + R0() * 4, R0() * 6.3, 0]); }
const rClear = (x, z, m) => inAir(x, z) || !!inTown(x, z) || roadsNear(x, z, m + 9).length > 0;
for (let i = 0; i < 1500; i++) { const x = -1180 + R0() * 1240, z = -1000 + R0() * 1880, y = land(x, z); if (y < 3 || (x > -440 && z > -545 && z < CITY.z1 + 40) || rClear(x, z, 7) || HILL.some((p) => Math.hypot(p[0] - x, p[1] - z) < 9) || Math.hypot(x - SPOT.view.x, z - SPOT.view.z) < 24) continue; TREES.push([x, z, 6 + R0() * 6, R0() * 6.3, 1]); }
// 새 땅의 숲(들판은 비워 두고 군데군데 모여 자라요), 사막의 선인장과 바위
for (let i = 0; i < 7000 && TREES.length < 4700; i++) { const x = -3120 + R0() * 3140, z = -420 + R0() * 2950; if (x > -1180 && z < 880) continue; const y = land(x, z); if (y < 1.2 || y > 90 || desert(x, z) > 0.15 || vn(x * 0.0065 + 3, z * 0.0065) < 0.56 || (x > -440 && z < CITY.z1 + 40) || rClear(x, z, 6)) continue; TREES.push([x, z, 6 + R0() * 6, R0() * 6.3, 1]); }
for (let i = 0; i < 900; i++) { const a = R0() * 6.3, d = 200 + R0() * 270, x = 1560 + Math.cos(a) * d * R0() ** 0.3, z = 160 + Math.sin(a) * d, y = land(x, z); if (y < 3 || rClear(x, z, 5)) continue; TREES.push([x, z, 6 + R0() * 5, R0() * 6.3, 1]); }
for (const t of TOWNS) for (let z = t.z0 + 12; z < t.z1; z += 26) for (const s of [1, -1]) { const x = t.x + s * (t.w + 1.8); if (t.n === '모래별 마을') continue; (t.n === '산호 마을' ? PALMS : TREES).push([x, z + s * 5, 5.6 + R0() * 2, R0() * 6.3, 0]); }
export const CACT = [], ROCK = [], TURB = []; for (let i = 0; i < 2600 && CACT.length < 620; i++) { const x = -3100 + R0() * 1100, z = -600 + R0() * 3000, y = land(x, z), sl = Math.hypot(land(x + 5, z) - y, land(x, z + 5) - y) / 5; if (y < 1.5 || y > 60 || sl > 0.45 || desert(x, z) < 0.5 || rClear(x, z, 4)) continue; CACT.push([x, z, 2.6 + R0() * 3.6, R0() * 6.3]); }
for (let i = 0; i < 3000 && ROCK.length < 560; i++) { const x = -3120 + R0() * 3000, z = -600 + R0() * 3000, y = land(x, z), de = desert(x, z); if (y < 0.6 || R0() > 0.15 + de || (x > -1200 && z < 900) || rClear(x, z, 5)) continue; ROCK.push([x, z, 0.5 + R0() ** 3 * 4.6, R0() * 6.3, de]); }
for (const [x, z] of [[-960, 1880], [-860, 1990], [-760, 1860], [-660, 1980], [-560, 1860], [-460, 1960], [-900, 2140], [-700, 2160], [-500, 2130], [-1700, 330], [-1580, 250], [-1460, 340], [-1700, 120], [-1580, 60]]) TURB.push([x, z, land(x, z)]);
export const PINES = []; for (let i = 0; i < 9000 && PINES.length < 3400; i++) { const x = -1220 + R0() * 1260, z = -1780 + R0() * 1010, y = land(x, z), sl = Math.hypot(land(x + 6, z) - y, land(x, z + 6) - y) / 6; if (y < 2.4 || y > 190 || sl > 0.95 || (z > -930 && R0() < 0.5) || vn(x * 0.013, z * 0.013) < 0.36 || (x < -830 && roadsNear(x, z, 62).length) || HILL.some((p) => Math.hypot(p[0] - x, p[1] - z) < 10) || Math.hypot(x - SPOT.view.x, z - SPOT.view.z) < 60) continue; PINES.push([x, z, 9 + R0() * 9, R0() * 6.3]); }
{ const r = rng(915); for (let i = 0, n = 0; i < 1500 && n < 190; i++) { const x = -330 + r() * 330, z = -860 + r() * 172, y = land(x, z), q = railNear(x, z), sl = Math.hypot(land(x + 5, z) - y, land(x, z + 5) - y) / 5; if (y < 3 || sl > 1.9 || (q && q[1] < 11) || roadsNear(x, z, 12).length || vn(x * 0.03, z * 0.03) < 0.4) continue; PINES.push([x, z, 8 + r() * 8, r() * 6.3]); n++; } } // 마을 뒷산 삼나무

for (const o of ISLES) for (let i = 0; i < (o.r > 300 ? 260 : 70); i++) { const a = R0() * 6.3, d = Math.sqrt(R0()) * o.r * (o.r > 300 ? 0.95 : 0.72), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, y = land(x, z); if (y > 0.8 && y < 12 && !(o.r > 300 && rClear(x, z, 3))) PALMS.push([x, z, 6 + R0() * 4, R0() * 6.3]); }
for (let k = 0; k < ROUTES[0].len; k += 6) { const p = ROUTES[0].s[k], s = k % 12 ? 1 : -1; if (p[0] > 20 && p[0] < 1080) LAMPS.push([p[0], p[1] + s * (ROUTES[0].w + 0.1), 0, -s, p[2]]); }
for (const t of TOWNS) for (let z = t.z0 + 20; z < t.z1; z += 34) for (const s of [1, -1]) LAMPS.push([t.x + s * (t.w + 1.1), z + s * 8, -s, 0]);
// 숲길 둘레: 빽빽한 나무, 바위. 길에서 가까운 것만 부딪혀요
export const WOODS = [], LOGS = []; { const r = rng(91); for (let i = 0; i < 5200 && WOODS.length < 1150; i++) { const q = TRAIL.s[Math.floor(r() * (TRAIL.len - 2)) + 1], s = r() < 0.5 ? 1 : -1, o = s * (TRAIL.w + 3 + r() ** 1.5 * 52), x = q[0] - q[4] * o + (r() - 0.5) * 8, z = q[1] + q[3] * o + (r() - 0.5) * 8, y = land(x, z), sl = Math.hypot(land(x + 4, z) - y, land(x, z + 4) - y) / 4; if (y < 3 || sl > 1 || roadsNear(x, z, 7.4).length || (z > -566 && roadsNear(x, z, 14).length) || WOODS.some((t) => Math.hypot(t[0] - x, t[1] - z) < 2.6)) continue; WOODS.push([x, z, 9 + r() * 11, r() * 6.3, r()]); }
  for (let i = 0; i < 260; i++) { const q = TRAIL.s[Math.floor(r() * (TRAIL.len - 2)) + 1], s = r() < 0.5 ? 1 : -1, o = s * (TRAIL.w + 2.2 + r() ** 2 * 26), x = q[0] - q[4] * o, z = q[1] + q[3] * o; if (roadsNear(x, z, 6.9).length || (z > -566 && roadsNear(x, z, 12).length)) continue; if (i % 9 === 0) LOGS.push([x, z, r() * 6.3, 3 + r() * 4]); else ROCK.push([x, z, 0.3 + r() ** 2.4 * 1.9, r() * 6.3, 0]); }
  for (const t of WOODS) if (roadsNear(t[0], t[1], 22).length) addBox({ x0: t[0] - 0.22, x1: t[0] + 0.22, z0: t[1] - 0.22, z1: t[1] + 0.22, y0: land(t[0], t[1]) - 1, y1: land(t[0], t[1]) + 5, thin: 1 }); }
{ const cut = (L, m = 0) => { let n = 0; for (const t of L) if (!keepOff(t[0], t[1], m)) L[n++] = t; L.length = n; }; cut(TREES, 2); cut(PINES, 3); cut(PALMS); cut(ROCK, 2); }
for (const c of CACT) addBox({ x0: c[0] - 0.25, x1: c[0] + 0.25, z0: c[1] - 0.25, z1: c[1] + 0.25, y0: land(c[0], c[1]) - 1, y1: land(c[0], c[1]) + c[2] * 0.9, thin: 1 }); for (const c of ROCK) if (c[2] > 1.3) addBox({ x0: c[0] - c[2] * 0.72, x1: c[0] + c[2] * 0.72, z0: c[1] - c[2] * 0.72, z1: c[1] + c[2] * 0.72, y0: land(c[0], c[1]) - 2, y1: land(c[0], c[1]) + c[2] * 0.75 }); for (const c of TURB) addBox({ x0: c[0] - 1.6, x1: c[0] + 1.6, z0: c[1] - 1.6, z1: c[1] + 1.6, y0: c[2] - 3, y1: c[2] + 62 });
for (const p of PALMS) if (land(p[0], p[1]) > SEA) addBox({ x0: p[0] - 0.17, x1: p[0] + 0.17, z0: p[1] - 0.17, z1: p[1] + 0.17, y0: -2, y1: land(p[0], p[1]) + 5, thin: 1 });
for (const t of TREES) addBox({ x0: t[0] - 0.2, x1: t[0] + 0.2, z0: t[1] - 0.2, z1: t[1] + 0.2, y0: land(t[0], t[1]) - 1, y1: Math.max(0, land(t[0], t[1])) + 3, thin: 1 });
for (const l of LAMPS) addBox({ x0: l[0] - 0.12, x1: l[0] + 0.12, z0: l[1] - 0.12, z1: l[1] + 0.12, y0: l[4] || 0, y1: (l[4] || 0) + 7, thin: 1, lamp: 1 });
// 세워 둔 차: 길가. [x, z, 방향, 종류]
{ const r = rng(77), K = ['sedan', 'swan', 'suv', 'volt', 'sedan', 'suv', 'atlas', 'van']; for (const n of NS.slice(1)) for (const s of [1, -1]) for (let z = -455; z < CITY.z1 - 28; z += 7.2) { if (EW.some((e) => Math.abs(e.z - z) < 16) || r() < 0.62 || RAMPS.some((q) => Math.abs((q.x0 + q.x1) / 2 - n.x) < 9 && z > q.z0 - 40 && z < q.z1 + 60)) continue; PARKED.push([n.x + s * 5.1, z, s > 0 ? Math.PI : 0, K[Math.floor(r() * 8)], Math.floor(r() * 10)]); }
  // 노을대로 앞줄에는 멋진 차가 서 있어요
  for (let z = -440; z < CITY.z1 - 40; z += 46) if (!EW.some((e) => Math.abs(e.z - z) < 16) && Math.abs(z) > 30) PARKED.push([-23.4, z, 0, ['swan', 'atlas', 'volt'][Math.floor(r() * 3)], Math.floor(r() * 10)]); }

{ const r = rng(5), K = ['suv', 'van', 'sedan', 'swan', 'atlas', 'volt']; for (const t of TOWNS) for (const s of [1, -1]) for (let z = t.z0 + 20; z < t.z1 - 16; z += 13) { if (r() < 0.55 || RAMPS.some((q) => Math.abs((q.x0 + q.x1) / 2 - t.x) < 9 && z > q.z0 - 40 && z < q.z1 + 40) || Math.abs(z - (t.x > 0 ? 120 : 530)) < 14) continue; PARKED.push([t.x + s * 4.7, z, s > 0 ? Math.PI : 0, K[Math.floor(r() * 6)], Math.floor(r() * 10)]); }
  for (let i = 0; i < 5; i++) PARKED.push([-2200 + i * 5, 210, 0, K[i], i + 1]); }
// 숲길 앞에 세워 둔 오프로드 차. 도시 정비소 옆에도 한 대
for (const [s, o, p] of [[2.2, 7.4, 4], [3.3, 7.6, 5], [2.4, -7.6, 8]]) { const q = along(TRAIL, s); PARKED.push([q[0] - q[4] * o, q[1] + q[3] * o, Math.atan2(q[3], q[4]), 'bear', p]); }

// ----- 게임으로 가는 문: 광장을 둘러싸고 서요 -----
export const GAMES = [
  { id: 'kart', n: '레이서', s: '아이템 카트 대결', c: 0xff5a3c, d: 0xffc23c }, { id: 'rr', n: '레이서 R', s: '리얼 드리프트', c: 0xff2f6d, d: 0x6a7cff }, { id: 'pop', n: '팡팡', s: '3대3 난투', c: 0xffc02e, d: 0xff5a8a }, { id: 'spy', n: '밤의 학교', s: '임포스터 찾기', c: 0x7a5cff, d: 0x2fd0ff }, { id: 'sky', n: '하늘섬', s: '캐고 쌓고 모험', c: 0x4fc3ff, d: 0x9dff9a }, { id: 'fc', n: '일레븐', s: '11대11 축구', c: 0x35d06a, d: 0xe8ff7a },
  { id: 'bb', n: '야구', s: '3이닝 야구', c: 0x3a86ff, d: 0xff6b4a }, { id: 'tac', n: '전략전', s: '자동 전투', c: 0xb05cff, d: 0xffd76a }, { id: 'tetris', n: '테트리스', s: '1 vs 1 · 배틀로얄', c: 0x2ee6d0, d: 0xff5ae0 }, { id: 'fps', n: 'FPS', s: '생존 · 5대5', c: 0x9aa56a, d: 0xffa64a }, { id: 'chess', n: '체스', s: 'AI와 한 판', c: 0xf0e6d0, d: 0x8a6cff }, { id: 'stock', n: '주식 시장', s: '차트 구경', c: 0xff4d4d, d: 0x4d7dff }
];
GAMES.forEach((g, i) => { const k = i % 6, w = i < 6 ? -1 : 1, zs = [-84, -56, -28, 28, 56, 84]; g.x = PLAZA.cx + w * (Math.abs(zs[k]) > 70 ? 33 : Math.abs(zs[k]) > 40 ? 43 : 48); g.z = zs[k]; g.h = Math.atan2(PLAZA.cx - g.x, (PLAZA.cz - g.z) * 0.35); for (const s of [1, -1]) { const x = g.x + Math.cos(g.h) * 3.1 * s, z = g.z - Math.sin(g.h) * 3.1 * s; addBox({ x0: x - 0.55, x1: x + 0.55, z0: z - 0.55, z1: z + 0.55, y0: 0, y1: 6 }); } });
addBox({ x0: PLAZA.cx - 7, x1: PLAZA.cx + 7, z0: -7, z1: 7, y0: 0, y1: 1, fountain: 1 }); addBox({ x0: PLAZA.cx - 15, x1: PLAZA.cx + 15, z0: -110, z1: -107, y0: 0, y1: 17, screen: 1 });
for (const z of [-68, 0, 68]) for (const s of [1, -1]) for (const dx of [z ? 14 : 26]) { const x = PLAZA.cx + s * dx; addBox({ x0: x - 3.4, x1: x + 3.4, z0: z - 1.8, z1: z + 1.8, y0: 0, y1: 0.7, bed: 1 }); }
for (const z of [-98, -42, -14, 14, 42, 98]) for (const s of [1, -1]) TREES.push([PLAZA.cx + s * 24, z, 6.5, z + s, 0]);

// ----- 탈것이 놓인 곳 -----
export const BOATS = [[60, 414, 1.57, 'boat'], [60, 422.5, 1.57, 'boat'], [86, 443.6, 1.57, 'boat'], [60, 452.5, 1.57, 'boat'], [86, 473.5, 1.57, 'boat'], [150, -262, 1.57, 'boat'], [590, -30, 0, 'boat'], [70, 120, 0, 'boat'], [72, -90, 0, 'boat'], [LAKE.x + 60, LAKE.z + 40, 0, 'boat'], [LAKE.x - 90, LAKE.z - 60, 1, 'boat'], [940, 60, 0, 'boat'], [70, 700, 0, 'boat']];
export const JETS = [[-650, -70, -1.57, 'jet'], [-650, -40, -1.57, 'jet'], [-650, 40, -1.57, 'jet'], [-650, 70, -1.57, 'jet'], [-2190, 20, -1.57, 'jet'], [-2190, 50, -1.57, 'jet'], [-2190, -10, -1.57, 'jet']], HELIS = [[-650, 0, -1.57, 'heli'], [SPOT.hospital.x - 16, SPOT.hospital.z, 0, 'heli'], [SPOT.view.x + 14, SPOT.view.z, 0, 'heli'], [-2190, 110, -1.57, 'heli'], [1238, 330, 0, 'heli'], [-1200, 2010, 0, 'heli']];
export const HANGAR = [-170, 170].map((z) => ({ x0: -616, x1: -572, z0: z - 34, z1: z + 34, h: 15 })); for (const h of HANGAR) { addBox({ x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z0 + 1, y0: 0, y1: 13 }); addBox({ x0: h.x0, x1: h.x1, z0: h.z1 - 1, z1: h.z1, y0: 0, y1: 13 }); addBox({ x0: h.x1 - 1, x1: h.x1, z0: h.z0, z1: h.z1, y0: 0, y1: 13 }); }
addBox({ x0: -600, x1: -590, z0: -16, z1: -8, y0: 0, y1: 26, atc: 1 });
SPOT.start = { x: PLAZA.cx + 1.5, z: 24, h: Math.PI }; SPOT.jail = { x: SPOT.police.x + 2, z: SPOT.police.z, h: Math.PI / 2 }; SPOT.dealer = { x: SPOT.garage.x + 6.5, z: SPOT.garage.z + 14, h: Math.PI };
// 숨은 조개 24개
export const SHELLS = [[-82, 1.2, 0], [188, PIER.y + 0.6, -230], [116, 0.95, 508], [620, 0, -200], [500, 0, 470], [-240, 0, -872], [-770, 0.6, -395], [-594, 26.6, -12], [30, 0, -400], [44, 0, 250], [-406, 0.7, 484], [-211, 0.7, -180], [-211, 0.7, 180], [-341, 0.7, -60], [-341, 0.7, 300], [-81, 0.7, 300], [-81, 0.7, -300], [-610, 0.6, 330], [-500, 0, -640], [-430, 0, -780], [700, 0, -160], [1560, 0, 160], [150, 0.4, -270], [-2760, 0, 560]].map(([x, y, z], i) => { let Y = y || 0; const g = ground(x, z, 40, 200); if (!y) Y = g + 0.8; else if (i !== 0 && g + 0.5 > Y) Y = g + 0.7; if (Y < SEA + 0.5) Y = SEA + 0.6; return [x, Y, z]; });
SHELLS[0][1] = 5.2;
export const placeName = (x, z) => { if (x > PLAZA.x0 && x < PLAZA.x1 && Math.abs(z) < 114) return '디톡 광장'; if (x < -540 && x > -920 && Math.abs(z) < 450) return '노을 공항'; const tw = inTown(x, z); if (tw) return tw.n; if (inAir(x, z)) return '사막 비행장'; if (onRoad(x, z) > -90) return ON.r.n; if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r * 1.1) return '거울 호수'; for (const o of ISLES) if (Math.hypot(x - o.x, z - o.z) < o.r) return o.n; if (z < -900 && x < 40) return Math.abs(x - valley(z)) < 90 ? '바람 계곡' : '구름 산맥'; { const q = railNear(x, z); for (const o of STN) { const p = RAIL[Math.round(o.s)]; if (Math.hypot(p[0] - x, p[1] - z) < 30) return o.n; } if (q && q[1] < 5 && x > 4) return '바닷가 철길'; } if (inVil(x, z, 20)) return '벚꽃 언덕 마을'; if (z < -540 && x < 0) return '노을산'; if (x < -900 && land(x, z) > SEA) return desert(x, z) > 0.5 ? '붉은 사막' : '바람 들판'; if (x < CITY.x0 - 8 || z > CITY.z1 + 8) { if (x < 4 && land(x, z) > SEA) return z > CITY.z1 ? '남쪽 언덕' : '노을 언덕'; } if (x > 9 && x < 200 && z > -255 && z < -225) return '관람차 부두'; if (z > 390 && x > -8 && x < 130) return '갈매기 항구'; if (x > 4 && land(x, z) > SEA) return '노을 해변'; if (land(x, z) <= SEA) return '앞바다'; let b = 1e9, n = '도시'; for (const r of NS) { const d = Math.abs(x - r.x); if (d < b) { b = d; n = r.n; } } for (const e of EW) { const d = Math.abs(z - e.z); if (d < b) { b = d; n = e.n; } } return n; };
export const safe = (x, z) => x > PLAZA.x0 - 1 && x < PLAZA.x1 + 1 && Math.abs(z) < 115; // 광장 안에서는 아무도 안 다쳐요
