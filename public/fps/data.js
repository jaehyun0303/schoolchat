// 총, 부착물, 몸 부위 숫자. 느낌을 바꾸려면 여기만 고치면 돼요.
// rec: 한 발에 튀는 각도(도). v 위로, h 옆으로. pat: 몇 번째 발에 어느 쪽으로 쏠리는지(-1 왼쪽, 1 오른쪽)
export const GUNS = {
  ar: { name: 'AR-5 매', cal: '5.56mm', dmg: 41, gap: 0.086, vel: 880, mag: 30, ext: 40, res: 150, modes: ['연발', '단발'], reload: 2.1, head: 2.35,
    rec: { v: 0.85, h: 0.34, back: 0.04 }, pat: [0, 0.2, -0.3, 0.5, 0.8, 0.9, 0.5, -0.2, -0.8, -1, -0.9, -0.4, 0.3, 0.9, 1, 0.6], hip: 2.6, fit: ['scope', 'muzzle', 'grip', 'mag'], base: { scope: 'dot', muzzle: 'none', grip: 'none', mag: 'none' } },
  ak: { name: 'AK-7 늑대', cal: '7.62mm', dmg: 47, gap: 0.1, vel: 715, mag: 30, ext: 40, res: 120, modes: ['연발', '단발'], reload: 2.6, head: 2.35,
    rec: { v: 1.18, h: 0.5, back: 0.055 }, pat: [0, 0.3, 0.6, 0.9, 1, 0.7, 0.1, -0.5, -0.9, -1, -1, -0.6, 0, 0.7, 1, 1], hip: 3.2, fit: ['scope', 'muzzle', 'mag'], base: { scope: 'iron', muzzle: 'none', grip: 'none', mag: 'none' } },
  sr: { name: 'SR-24 서리', cal: '7.62mm', dmg: 79, gap: 1.75, vel: 790, mag: 5, ext: 10, res: 25, modes: ['한 발씩'], reload: 3.1, head: 2.6, bolt: 1,
    rec: { v: 4.2, h: 0.7, back: 0.11 }, pat: [0.4, -0.4], hip: 5, fit: ['scope', 'muzzle', 'mag'], base: { scope: 'x4', muzzle: 'none', grip: 'none', mag: 'none' } },
  pi: { name: 'P-9 참새', cal: '9mm', dmg: 35, gap: 0.13, vel: 390, mag: 15, ext: 20, res: 60, modes: ['단발'], reload: 1.7, head: 2.1, small: 1,
    rec: { v: 1.4, h: 0.55, back: 0.04 }, pat: [0.2, -0.5, 0.6, -0.2], hip: 2.8, fit: ['scope', 'muzzle', 'mag'], base: { scope: 'iron', muzzle: 'none', grip: 'none', mag: 'none' } },
  sm: { name: 'SM-9 벌새', cal: '9mm', dmg: 32, gap: 0.066, vel: 400, mag: 30, ext: 40, res: 150, modes: ['연발', '단발'], reload: 1.8, head: 2.1,
    rec: { v: 0.56, h: 0.36, back: 0.028 }, pat: [0, -0.3, 0.4, 0.6, -0.2, -0.7, -0.6, 0.2, 0.7, 0.5, -0.1, -0.5], hip: 1.9, fit: ['scope', 'muzzle', 'grip', 'mag'], base: { scope: 'dot', muzzle: 'none', grip: 'none', mag: 'none' } },
};
export const ORDER = ['ar', 'ak', 'sr', 'pi', 'sm'];
export const PARTS = {
  scope: { name: '조준경', list: { iron: ['기본 조준기', 1.25], dot: ['레드 도트', 1.35], x2: ['2배율', 2], x4: ['4배율', 4], x8: ['8배율', 8] } },
  muzzle: { name: '총구', list: { none: ['없음'], comp: ['보정기', '반동 -20%'], flash: ['소염기', '불꽃 없음, 반동 -8%'], quiet: ['소음기', '소리가 작아요'] } },
  grip: { name: '손잡이', list: { none: ['없음'], vert: ['수직 손잡이', '위로 튐 -18%'], half: ['하프 그립', '옆으로 튐 -25%'] } },
  mag: { name: '탄창', list: { none: ['기본'], ext: ['대용량', '총알이 늘어요'], quick: ['퀵드로우', '장전 -30%'] } },
};
export const ZOOM = (s) => PARTS.scope.list[s][1];
export function recoilOf(g, fit, st) {
  let v = 1, h = 1; if (fit.muzzle === 'comp') { v *= 0.8; h *= 0.8; } if (fit.muzzle === 'flash') { v *= 0.92; h *= 0.92; }
  if (fit.grip === 'vert') v *= 0.82; if (fit.grip === 'half') { h *= 0.75; v *= 0.93; }
  const s = [1, 0.78, 0.5][st]; return [g.rec.v * v * s, g.rec.h * h * s];
}
export const magOf = (g, fit) => (fit.mag === 'ext' ? g.ext : g.mag);
// 몸 부위: 피해 배수. 방탄복은 몸통, 헬멧은 머리를 막아요
export const ZONE = { head: 1, chest: 1.1, belly: 1, arm: 0.6, leg: 0.55 };
export const ARMOR = [1, 0.7, 0.6, 0.45];
export function damage(g, zone, dist, helm, vest) {
  let d = g.dmg * (zone === 'head' ? g.head : ZONE[zone]) * Math.max(0.55, 1 - Math.max(0, dist - 60) / 700);
  if (zone === 'head') d *= ARMOR[helm]; if (zone === 'chest' || zone === 'belly') d *= ARMOR[vest]; return d;
}
