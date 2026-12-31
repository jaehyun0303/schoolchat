// 디톡 광장 — 도시 지도. 길, 블록, 건물 자리, 땅 높이, 부딪히는 상자를 여기서 정해요. 그림(three.js)은 하나도 없어서 node에서도 시험할 수 있어요
// x 동쪽(바다), z 남쪽, y 위. 단위 m
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hs = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hs(i, j), hs(i + 1, j), u), lerp(hs(i, j + 1), hs(i + 1, j + 1), u), v); };
const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 5, y * 2.1) * 0.27 + vn(x * 4.3, y * 4.3 + 9) * 0.15 + vn(x * 9, y * 9) * 0.08;

export const SEA = -1.6, WALK = 0.15, LIMIT = 2100;
// ----- 길: 남북으로 네 줄, 동서로 아홉 줄 -----
export const NS = [{ x: -16, w: 9, n: '노을대로' }, { x: -146, w: 6.5, n: '시계길' }, { x: -276, w: 6.5, n: '은행나무길' }, { x: -406, w: 6.5, n: '언덕길' }];
export const EW = [-480, -360, -240, -120, 0, 120, 240, 360, 480].map((z, i) => ({ z, w: 6, n: ['등대길', '파도길', '관람차길', '구름길', '공항길', '별빛길', '모래길', '항구길', '갈매기길'][i] }));
export const CITY = { x0: -414, x1: -5, z0: -488, z1: 488 };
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
const SPECIAL = { '1,1': 'police', '1,6': 'hospital', '0,2': 'gear', '0,5': 'garage', '1,2': 'park', '1,5': 'park', '2,1': 'stadium' };
const NAMES = { police: '노을 경찰서', hospital: '디톡 병원', gear: '장비 가게', garage: '번개 정비소' };
for (let i = 0; i < 3; i++) for (let j = 0; j < 8; j++) {
  const e = NS[i], w = NS[i + 1], n = EW[j], s = EW[j + 1], b = { i, j, x0: w.x + w.w, x1: e.x - e.w, z0: n.z + n.w, z1: s.z - s.w }; if (i === 0 && (j === 3 || j === 4)) { if (j === 3) { b.z1 = EW[5].z - 6; b.plaza = 1; BLOCKS.push(b); } continue; }
  BLOCKS.push(b); const sp = SPECIAL[i + ',' + j]; b.sp = sp; if (sp === 'park' || sp === 'stadium') continue;
  const X0 = b.x0 + 5, X1 = b.x1 - 5, mid = (X0 + X1) / 2, dep = 44, r = rng(i * 91 + j * 17 + 5);
  for (const side of [1, -1]) { // 1 = 동쪽 줄(길을 보고 서요), -1 = 서쪽 줄
    let z = b.z0 + 5; const end = b.z1 - 5, front = side > 0 ? X1 : X0; let k = 0;
    while (z < end - 13) {
      let len = 17 + r() * 19; if (end - z - len < 15) len = end - z; len = Math.min(len, 44); const z1 = z + len, d = dep * (0.72 + r() * 0.28), x0 = side > 0 ? front - d : front, x1 = side > 0 ? front : front + d, c = clamp(1 - Math.abs((z + z1) / 2) / 420, 0, 1);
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

// ----- 땅 높이: 8m 칸마다 미리 계산해요. 화면의 땅과 똑같은 삼각형으로 읽어서 발이 뜨거나 묻히지 않아요 -----
export const G = { x0: -1320, z0: -1880, c: 8, nx: 290, nz: 364 };
// 북쪽 산맥을 가르는 계곡: 전투기로 지나는 길이에요
export const valley = (z) => -640 + Math.sin(z * 0.0062 + 0.6) * 170 + Math.sin(z * 0.0147) * 46;
// 산길: 도시 북쪽에서 전망대까지
const P0 = [[-406, -486, 0], [-406, -540, 1], [-430, -600, 8], [-500, -640, 16], [-560, -700, 25], [-520, -770, 34], [-430, -780, 42], [-350, -740, 50], [-270, -720, 57], [-210, -760, 63], [-200, -820, 68], [-240, -860, 71]];
export const HILL = []; for (let i = 0; i < P0.length - 1; i++) { const a = P0[Math.max(0, i - 1)], b = P0[i], c = P0[i + 1], d = P0[Math.min(P0.length - 1, i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4); for (let k = 0; k < n; k++) { const t = k / n, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); HILL.push([f(0), f(1), f(2)]); } } HILL.push(P0[P0.length - 1].slice());
SPOT.view = { x: -240, z: -866, y: 71 };
export const ISLES = [{ x: 620, z: -200, r: 150, h: 34, n: '초승달 섬' }, { x: 500, z: 470, r: 96, h: 16, n: '등대 섬' }];
function raw(x, z) {
  const inC = x > -470 && z > -545 && z < 545, inA = x > -930 && x <= -530 && z > -460 && z < 460, cor = x > -560 && x < -430 && Math.abs(z) < 60;
  // 바닷가: 도시 앞은 모래밭, 항구 앞은 깊은 물
  const har = ss(385, 400, z) * (1 - ss(545, 575, z)), wob = (fbm(z * 0.012 + 3, 4) - 0.5) * 34 * ss(500, 640, Math.abs(z)), bx = x - 4 - wob;
  let beach = bx < 0 ? 0.12 : bx < 62 ? lerp(0.12, SEA, Math.pow(bx / 62, 1.25)) : SEA - Math.min(26, (bx - 62) * 0.075); beach = lerp(beach, x < 26 ? 0.1 : SEA - Math.min(26, 4 + (x - 26) * 0.09), har);
  const dl = Math.min(x + 1190 + (fbm(z * 0.004, 8) - 0.5) * 160, z + 1760 + (fbm(x * 0.004, 2) - 0.5) * 150, 880 - z + (fbm(x * 0.005, 6) - 0.5) * 150);
  // 산
  const q = Math.max(0, Math.max(-470 - x > 0 && x > -530 && !cor ? Math.min(-470 - x, x + 530) : 0, Math.max(z > 545 ? z - 545 : z < -545 ? -545 - z : 0, x < -930 ? -930 - x : 0, Math.abs(z) > 460 && x < -470 ? Math.abs(z) - 460 : 0))), m = inC || inA ? 0 : q;
  let h = 0.0 + ss(0, 190, m) * (18 + 92 * fbm(x * 0.0052 + 1.7, z * 0.0052)) + ss(0, 60, m) * (fbm(x * 0.03, z * 0.03) - 0.4) * 5; h *= ss(30, 230, dl) * ss(30, -120, x - 4 - wob); if (dl < 60) h = lerp(SEA - 14, h, ss(-60, 60, dl));
  if (z < -560 && x < 60) { // 뾰족한 산등성이가 겹겹이. 계곡 바닥은 평평하게 남겨요
    const w1 = (fbm(x * 0.004 + 9, z * 0.004) - 0.5) * 220, w2 = (fbm(x * 0.004, z * 0.004 + 7) - 0.5) * 220; let rg = 0, a = 0.55, f = 0.0031, pr = 1; for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(vn((x + w1) * f + i * 13, (z + w2) * f + i * 7) * 2 - 1); rg += n * n * a * pr; pr = clamp(n * 1.5, 0, 1); a *= 0.5; f *= 2.1; }
    const vd = Math.abs(x - valley(z)) + (fbm(x * 0.012, z * 0.012) - 0.5) * 60, vk = ss(46, 330, vd); h += (rg * 330 + 10) * ss(-840, -1130, z) * vk * ss(20, -260, x) * ss(20, 200, dl); if (z < -900) h = lerp(lerp(h, 5 + fbm(x * 0.01, z * 0.01) * 5, ss(-900, -1010, z) * (1 - vk)), h, vk); }
  if (dl < 60) beach = lerp(SEA - 14, beach, ss(-60, 60, dl));
  let y = x > 4 + wob ? beach : h; if (x <= 4 + wob && x > -100 && dl > 60) y = lerp(h, Math.max(0.12, h), 1);
  for (const o of ISLES) { const d = Math.hypot(x - o.x, z - o.z) / o.r, a = Math.atan2(z - o.z, x - o.x), e = d * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5)); if (e < 1.5) y = Math.max(y, e < 1 ? 0.6 + (o.h - 0.6) * ss(0.86, 0.1, e) * (0.65 + 0.5 * fbm(x * 0.03, z * 0.03)) - 2.6 * ss(0.8, 1, e) : lerp(-2, -24, ss(1, 1.5, e))); }
  return y;
}
export const H = new Float32Array(G.nx * G.nz);
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const x = G.x0 + i * G.c, z = G.z0 + j * G.c; let y = raw(x, z);
  H[j * G.nx + i] = y; }
// 빗방울 4만 개를 굴려서 산을 깎아요: 흙을 파서 아래에 쌓으면 진짜 산처럼 골이 생겨요
{ const r = rng(8), N = G.nx, at = (x, z) => { const i = x | 0, j = z | 0, f = x - i, g = z - j, k = j * N + i, a = H[k], b = H[k + 1], c = H[k + N], d = H[k + N + 1]; return [a * (1 - f) * (1 - g) + b * f * (1 - g) + c * (1 - f) * g + d * f * g, (b - a) * (1 - g) + (d - c) * g, (c - a) * (1 - f) + (d - b) * f]; }, put = (x, z, v) => { const i = x | 0, j = z | 0, f = x - i, g = z - j, k = j * N + i; H[k] += v * (1 - f) * (1 - g); H[k + 1] += v * f * (1 - g); H[k + N] += v * (1 - f) * g; H[k + N + 1] += v * f * g; };
  for (let n = 0; n < 42000; n++) { let x = 3 + r() * (N - 6), z = 3 + r() * 160, dx = 0, dz = 0, sp = 1, wa = 1, sed = 0; if (at(x, z)[0] < 14) continue; for (let s = 0; s < 46; s++) { const [h, gx, gz] = at(x, z); if (h < 7) break; dx = dx * 0.3 - gx * 0.7; dz = dz * 0.3 - gz * 0.7; const l = Math.hypot(dx, dz); if (l < 1e-4) break; dx /= l; dz /= l; const ox = x, oz = z; x += dx; z += dz; if (x < 2 || z < 2 || x > N - 3 || z > 165) break; const dh = at(x, z)[0] - h, cap = Math.max(-dh, 0.05) * sp * wa * 1.3; if (sed > cap || dh > 0) { const q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.25; sed -= q; put(ox, oz, q); } else { const q = Math.min((cap - sed) * 0.28, -dh * 0.8); sed += q; put(ox, oz, -q); } sp = Math.sqrt(Math.max(0.01, sp * sp - dh * 0.12)); sp = Math.min(sp, 4); wa *= 0.972; } } }
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) { const x = G.x0 + i * G.c, z = G.z0 + j * G.c; let y = H[j * G.nx + i];
  if (z < -470 && z > -930 && x < -120 && x > -650) { let bd = 1e9, by = 0; for (const p of HILL) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; by = p[2]; } } const v = Math.hypot(x - SPOT.view.x, z - SPOT.view.z); y = lerp(by - 0.1, y, ss(11, 46, bd)); y = lerp(SPOT.view.y - 0.1, y, ss(26, 60, v)); }
  if (x > CITY.x0 - 26 && x < 4 && z > -520 && z < 520) y = Math.min(y, -0.25); // 도시 바닥 아래로 숨겨요
  if (x > AIR.x0 && x < AIR.x1 + 6 && Math.abs(z) < AIR.z1) y = -0.25; H[j * G.nx + i] = y; }
export function land(x, z) { const u = (x - G.x0) / G.c, v = (z - G.z0) / G.c, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1) return -26; const f = u - i, g = v - j, k = j * G.nx + i, a = H[k], b = H[k + 1], c = H[k + G.nx], d = H[k + G.nx + 1]; return f + g < 1 ? a + (b - a) * f + (c - a) * g : d + (c - d) * (1 - f) + (b - d) * (1 - g); }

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
ramp(-19, -13, -330, -317, 0, 2.6, 3, 'jump'); ramp(-19, -13, 300, 313, 0, 2.6, 2, 'jump'); ramp(182, 195, -243.5, -236.5, PIER.y, PIER.y + 3.2, 0, 'jump'); ramp(-149, -143, 176, 189, 0, 2.8, 2, 'jump'); ramp(-353, -340, 117, 123, 0, 2.6, 1, 'jump'); ramp(-279, -273, -430, -417, 0, 2.6, 3, 'jump'); ramp(-640, -626, 150, 157, 0, 3.4, 0, 'jump');
export const rampY = (r, x, z) => { const t = r.dir === 0 ? (x - r.x0) / (r.x1 - r.x0) : r.dir === 1 ? (r.x1 - x) / (r.x1 - r.x0) : r.dir === 2 ? (z - r.z0) / (r.z1 - r.z0) : (r.z1 - z) / (r.z1 - r.z0); return r.y0 + (r.y1 - r.y0) * clamp(t, 0, 1); };
// 서 있을 수 있는 가장 높은 바닥 (y보다 0.55m 넘게 높은 곳은 벽이에요)
export function ground(x, z, y = 1e9, step = 0.55) {
  let g = land(x, z); if (x > CITY.x0 - 6 && x < 4.2 && z > CITY.z0 - 4 && z < CITY.z1 + 4) g = Math.max(g, roadAt(x, z) ? 0 : WALK); else if (x > -560 && x < CITY.x0 && Math.abs(z) < 6) g = 0; else if (x > AIR.x0 && x < AIR.x1 && Math.abs(z) < AIR.z1) g = 0;
  for (const b of near(x, z)) if (b.y1 > g && b.y1 <= y + step && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) g = b.y1;
  for (const r of RAMPS) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) { const q = rampY(r, x, z); if (q > g && q <= y + step + 0.35) g = q; } return g;
}
// 원(반지름 r, 높이 y~y+h)을 벽 밖으로 밀어내요. 부딪힌 벽의 방향을 돌려줘요
export function push(p, r, h = 1.7, step = 0.55) {
  let hit = null; for (let pass = 0; pass < 2; pass++) for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) for (const b of near(p.x + ox, p.z + oz)) { if (b.y1 <= p.y + step || b.y0 >= p.y + h) continue;
    const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= r) continue; if (d > 1e-5) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; hit = [dx / d, dz / d, r - d, b]; } else { const q = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = q.indexOf(Math.min(...q)); if (m === 0) p.x = b.x0 - r; else if (m === 1) p.x = b.x1 + r; else if (m === 2) p.z = b.z0 - r; else p.z = b.z1 + r; hit = [[-1, 1, 0, 0][m], [0, 0, -1, 1][m], 0.1, b]; } } return hit;
}
// 총알이 처음 닿는 곳. 건물 상자와 땅만 봐요. 돌려주는 값: 거리, 면의 방향
export function ray(o, d, max) {
  let best = max, n = null, bx = null; const seen = new Set(), stepLen = CELL * 0.45; for (let t = 0; t <= Math.min(max, best + CELL); t += stepLen) for (const b of near(o.x + d.x * t, o.z + d.z * t)) { if (seen.has(b)) continue; seen.add(b); let a = 0, e = best, ax = -1; for (let k = 0; k < 3; k++) { const O = [o.x, o.y, o.z][k], D = [d.x, d.y, d.z][k], lo = [b.x0, b.y0, b.z0][k], hi = [b.x1, b.y1, b.z1][k]; if (Math.abs(D) < 1e-7) { if (O < lo || O > hi) { a = 1; e = 0; break; } continue; } let p = (lo - O) / D, q = (hi - O) / D; if (p > q) [p, q] = [q, p]; if (p > a) { a = p; ax = k; } e = Math.min(e, q); if (a > e) break; } if (a <= e && ax >= 0 && a < best) { best = a; bx = b; n = [0, 0, 0]; n[ax] = -Math.sign([d.x, d.y, d.z][ax]); } }
  if (d.y < 0.25) { const st = 3; for (let t = 0; t < best; t += st) { const y = o.y + d.y * t, x = o.x + d.x * t, z = o.z + d.z * t, g = Math.max(SEA, land(x, z), x > CITY.x0 && x < 4 && Math.abs(z) < 490 ? 0 : -99); if (y < g) { let a = Math.max(0, t - st), b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2, yy = o.y + d.y * m, xx = o.x + d.x * m, zz = o.z + d.z * m; if (yy < Math.max(SEA, land(xx, zz), xx > CITY.x0 && xx < 4 && Math.abs(zz) < 490 ? 0 : -99)) b = m; else a = m; } if (b < best) { best = b; n = [0, 1, 0]; bx = null; } break; } } }
  return { t: best, n, b: bx };
}

// ----- 심고 세우는 것들 -----
for (let z = -484; z <= 484; z += 13) { if (EW.some((e) => Math.abs(e.z - z) < 9)) continue; const r = R0; if (Math.abs(z + 240) > 16 && !(z > 390)) PALMS.push([1.5, z + r(), 6.8 + r() * 2.6, r() * 6.3]); if (Math.abs(z) > 126) PALMS.push([-28.2, z + 5 + r(), 6.4 + r() * 2.4, r() * 6.3]); }
for (let i = 0; i < 64; i++) { const z = -470 + R0() * 850; if (Math.abs(z + 240) < 24) continue; PALMS.push([10 + R0() * 26, z, 6 + R0() * 4, R0() * 6.3]); }
for (const r of NS) for (let z = -466; z < 480; z += 29) if (!EW.some((e) => Math.abs(e.z - z) < 11)) { if (r.x < -100 || Math.abs(z) > 0) LAMPS.push([r.x + r.w + 1.1, z, -1, 0]); if (!(r.x === -16 && Math.abs(z) < 118)) LAMPS.push([r.x - r.w - 1.1, z + 14, 1, 0]); }
for (const e of EW) for (let x = -390; x < -30; x += 32) if (!NS.some((r) => Math.abs(r.x - x) < 12) && !(e.z === 0 && x > -145)) LAMPS.push([x, e.z + e.w + 1.1, 0, -1]);
for (const r of NS.slice(1)) for (let z = -470; z < 478; z += 17) { if (EW.some((e) => Math.abs(e.z - z) < 12)) continue; for (const s of [1, -1]) if (!(r.x === -146 && s > 0 && Math.abs(z) < 116)) TREES.push([r.x + s * (r.w + 2.1), z + s * 3, 5.4 + R0() * 2.4, R0() * 6.3, 0]); }
for (const b of BLOCKS) if (b.sp === 'park') for (let i = 0; i < 46; i++) { const x = b.x0 + 9 + R0() * (b.x1 - b.x0 - 18), z = b.z0 + 9 + R0() * (b.z1 - b.z0 - 18); if (Math.hypot(x - (b.x0 + b.x1) / 2, z - (b.z0 + b.z1) / 2) > 17) TREES.push([x, z, 6 + R0() * 4, R0() * 6.3, 0]); }
for (let i = 0; i < 1500; i++) { const x = -1180 + R0() * 1240, z = -1000 + R0() * 1880, y = land(x, z); if (y < 3 || (x > -440 && Math.abs(z) < 545) || HILL.some((p) => Math.hypot(p[0] - x, p[1] - z) < 9) || Math.hypot(x - SPOT.view.x, z - SPOT.view.z) < 24) continue; TREES.push([x, z, 6 + R0() * 6, R0() * 6.3, 1]); }
export const PINES = []; for (let i = 0; i < 9000 && PINES.length < 3400; i++) { const x = -1220 + R0() * 1260, z = -1780 + R0() * 1010, y = land(x, z), sl = Math.hypot(land(x + 6, z) - y, land(x, z + 6) - y) / 6; if (y < 2.4 || y > 190 || sl > 0.95 || (z > -930 && R0() < 0.5) || vn(x * 0.013, z * 0.013) < 0.36 || HILL.some((p) => Math.hypot(p[0] - x, p[1] - z) < 10) || Math.hypot(x - SPOT.view.x, z - SPOT.view.z) < 60) continue; PINES.push([x, z, 9 + R0() * 9, R0() * 6.3]); }
for (const o of ISLES) for (let i = 0; i < 70; i++) { const a = R0() * 6.3, d = Math.sqrt(R0()) * o.r * 0.72, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, y = land(x, z); if (y > 0.8 && y < 12) PALMS.push([x, z, 6 + R0() * 4, R0() * 6.3]); }
for (const p of PALMS) if (land(p[0], p[1]) > SEA) addBox({ x0: p[0] - 0.17, x1: p[0] + 0.17, z0: p[1] - 0.17, z1: p[1] + 0.17, y0: -2, y1: land(p[0], p[1]) + 5, thin: 1 });
for (const t of TREES) addBox({ x0: t[0] - 0.2, x1: t[0] + 0.2, z0: t[1] - 0.2, z1: t[1] + 0.2, y0: land(t[0], t[1]) - 1, y1: Math.max(0, land(t[0], t[1])) + 3, thin: 1 });
for (const l of LAMPS) addBox({ x0: l[0] - 0.12, x1: l[0] + 0.12, z0: l[1] - 0.12, z1: l[1] + 0.12, y0: 0, y1: 7, thin: 1, lamp: 1 });
// 세워 둔 차: 길가. [x, z, 방향, 종류]
{ const r = rng(77), K = ['sedan', 'swan', 'suv', 'volt', 'sedan', 'suv', 'atlas', 'van']; for (const n of NS.slice(1)) for (const s of [1, -1]) for (let z = -455; z < 460; z += 7.2) { if (EW.some((e) => Math.abs(e.z - z) < 16) || r() < 0.62 || RAMPS.some((q) => Math.abs((q.x0 + q.x1) / 2 - n.x) < 9 && z > q.z0 - 40 && z < q.z1 + 60)) continue; PARKED.push([n.x + s * 5.1, z, s > 0 ? Math.PI : 0, K[Math.floor(r() * 8)], Math.floor(r() * 10)]); }
  // 노을대로 앞줄에는 멋진 차가 서 있어요
  for (let z = -440; z < 440; z += 46) if (!EW.some((e) => Math.abs(e.z - z) < 16) && Math.abs(z) > 30) PARKED.push([-23.4, z, 0, ['swan', 'atlas', 'volt'][Math.floor(r() * 3)], Math.floor(r() * 10)]); }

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
export const BOATS = [[60, 414, 1.57, 'boat'], [60, 422.5, 1.57, 'boat'], [86, 443.6, 1.57, 'boat'], [60, 452.5, 1.57, 'boat'], [86, 473.5, 1.57, 'boat'], [150, -262, 1.57, 'boat'], [590, -30, 0, 'boat'], [70, 120, 0, 'boat'], [72, -90, 0, 'boat']];
export const JETS = [[-650, -70, -1.57, 'jet'], [-650, -40, -1.57, 'jet'], [-650, 40, -1.57, 'jet'], [-650, 70, -1.57, 'jet']], HELIS = [[-650, 0, -1.57, 'heli'], [SPOT.hospital.x - 16, SPOT.hospital.z, 0, 'heli'], [SPOT.view.x + 14, SPOT.view.z, 0, 'heli']];
export const HANGAR = [-170, 170].map((z) => ({ x0: -616, x1: -572, z0: z - 34, z1: z + 34, h: 15 })); for (const h of HANGAR) { addBox({ x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z0 + 1, y0: 0, y1: 13 }); addBox({ x0: h.x0, x1: h.x1, z0: h.z1 - 1, z1: h.z1, y0: 0, y1: 13 }); addBox({ x0: h.x1 - 1, x1: h.x1, z0: h.z0, z1: h.z1, y0: 0, y1: 13 }); }
addBox({ x0: -600, x1: -590, z0: -16, z1: -8, y0: 0, y1: 26, atc: 1 });
SPOT.start = { x: PLAZA.cx + 1.5, z: 24, h: Math.PI }; SPOT.jail = { x: SPOT.police.x + 2, z: SPOT.police.z, h: Math.PI / 2 }; SPOT.dealer = { x: SPOT.garage.x + 6.5, z: SPOT.garage.z + 14, h: Math.PI };
// 숨은 조개 24개
export const SHELLS = [[-82, 1.2, 0], [188, PIER.y + 0.6, -230], [116, 0.95, 508], [620, 0, -200], [500, 0, 470], [-240, 0, -872], [-770, 0.6, -395], [-594, 26.6, -12], [30, 0, -400], [44, 0, 250], [-406, 0.7, 484], [-211, 0.7, -180], [-211, 0.7, 180], [-341, 0.7, -60], [-341, 0.7, 300], [-81, 0.7, 300], [-81, 0.7, -300], [-610, 0.6, 330], [-500, 0, -640], [-430, 0, -780], [700, 0, -160], [-150, 0, 700], [150, 0.4, -270], [-900, 0, 60]].map(([x, y, z], i) => { let Y = y || 0; const g = ground(x, z, 40, 200); if (!y) Y = g + 0.8; else if (i !== 0 && g + 0.5 > Y) Y = g + 0.7; if (Y < SEA + 0.5) Y = SEA + 0.6; return [x, Y, z]; });
SHELLS[0][1] = 5.2;
export const placeName = (x, z) => { if (x > PLAZA.x0 && x < PLAZA.x1 && Math.abs(z) < 114) return '디톡 광장'; if (x < -540 && Math.abs(z) < 450) return '노을 공항'; for (const o of ISLES) if (Math.hypot(x - o.x, z - o.z) < o.r) return o.n; if (z < -900 && x < 40) return Math.abs(x - valley(z)) < 90 ? '바람 계곡' : '구름 산맥'; if (z < -540 && x < 0) return '노을산'; if (x > 9 && x < 200 && z > -255 && z < -225) return '관람차 부두'; if (z > 390 && x > -8 && x < 130) return '갈매기 항구'; if (x > 4 && land(x, z) > SEA) return '노을 해변'; if (land(x, z) <= SEA) return '앞바다'; let b = 1e9, n = '도시'; for (const r of NS) { const d = Math.abs(x - r.x); if (d < b) { b = d; n = r.n; } } for (const e of EW) { const d = Math.abs(z - e.z); if (d < b) { b = d; n = e.n; } } return n; };
export const safe = (x, z) => x > PLAZA.x0 - 1 && x < PLAZA.x1 + 1 && Math.abs(z) < 115; // 광장 안에서는 아무도 안 다쳐요
