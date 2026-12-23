// ═════ 체력바 (모든 브롤러 공용). const bar = hpBar(THREE, { width: 1.9, enemy: false }); 머리 위에 bar.object를 붙이고, 값이 바뀔 때만 bar.set(체력, 최대체력, 보호막) ═════
export function hpBar(THREE, { width = 1.9, enemy = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 104; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }), sp = new THREE.Sprite(mat); sp.scale.set(width, (width * 104) / 384, 1); sp.renderOrder = 1000; let last = '';
  const rr = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, Math.max(0, w), h, r); else x.rect(a, b, Math.max(0, w), h); }, txt = (s, a, b, px, col, al) => { x.font = `900 ${px}px system-ui,sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = px * 0.24; x.strokeStyle = '#10131c'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };
  const set = (hp, max, shield = 0) => {
    hp = Math.max(0, Math.round(hp)); shield = Math.max(0, Math.round(shield)); const k = hp + '/' + max + '/' + shield; if (k === last) return; last = k; x.clearRect(0, 0, 384, 104);
    const L = 8, W = 368, T = 56, H = 40, all = Math.max(max, hp + shield), a = (W - 8) * (hp / all), b = (W - 8) * (shield / all);
    x.fillStyle = '#10131c'; rr(L, T, W, H, 12); x.fill(); x.save(); rr(L + 4, T + 4, W - 8, H - 8, 8); x.clip(); x.fillStyle = '#39404f'; x.fillRect(L + 4, T + 4, W - 8, H - 8);
    x.fillStyle = enemy ? '#f0483e' : '#43d65a'; x.fillRect(L + 4, T + 4, a, H - 8); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(L + 4, T + 4, a, 11);
    if (shield) { const g = x.createLinearGradient(0, T, 0, T + H); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8cc8ff'); x.fillStyle = g; x.fillRect(L + 4 + a, T + 4, b, H - 8); x.fillStyle = '#10131c'; x.fillRect(L + 3 + a, T + 4, 3, H - 8); } x.restore();
    // 체력은 왼쪽, 보호막은 방패 그림과 함께 오른쪽
    txt(String(hp), shield ? 118 : 192, 30, 46, '#ffffff', 'center');
    if (shield) { x.save(); x.translate(232, 30); x.beginPath(); x.moveTo(0, -20); x.lineTo(17, -13); x.lineTo(15, 5); x.quadraticCurveTo(10, 16, 0, 21); x.quadraticCurveTo(-10, 16, -15, 5); x.lineTo(-17, -13); x.closePath(); x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = '#10131c'; x.stroke(); x.fillStyle = '#9fd4ff'; x.fill(); x.fillStyle = '#e9f6ff'; x.beginPath(); x.moveTo(0, -20); x.lineTo(-17, -13); x.lineTo(-15, 5); x.quadraticCurveTo(-10, 16, 0, 21); x.closePath(); x.fill(); x.restore(); txt(String(shield), 258, 30, 42, '#bfe3ff', 'left'); }
    tex.needsUpdate = true;
  };
  return { object: sp, set, dispose() { tex.dispose(); mat.dispose(); sp.removeFromParent(); } };
}
