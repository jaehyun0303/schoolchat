'use strict';
/* 💥 디톡 팡팡 — 학용품과 간식 친구들의 3대3 난투. 규칙은 popmap.js(PopMap), 계산은 서버(popsim.js)가 해요.
   화면은 서버 소식을 부드럽게 이어 그리고, 내 움직임만 먼저 보여 줘요. app.js의 h, fill, api, toast, S를 같이 써요. */
const Pop = (() => {
  const P = window.PopMap, { F, BY, RAR, MODES } = P;
  let THREE = null, root = null, me = null, G = null, room = null, wait = null, tab = 'home', mode = 'gem', busy = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, isTouch = () => matchMedia('(pointer: coarse)').matches;
  let CFG = { low: null, mute: false }; try { CFG = { ...CFG, ...JSON.parse(localStorage.getItem('pop-cfg') || '{}') }; } catch { /* 기본값 */ }
  if (CFG.low == null) CFG.low = isTouch(); if (MODES[CFG.mode]) mode = CFG.mode;
  const saveCfg = () => { CFG.mode = mode; try { localStorage.setItem('pop-cfg', JSON.stringify(CFG)); } catch { /* */ } };
  const tx = (o) => wsSend({ type: 'pop', ...o }), post = async (p, b) => { const r = await api('/api/pop/' + p, b); if (r.me) me = r.me; return r; };
  const EMO = ['😆', '👍', '😭', '😡', '❤️', '🙏'];

  // =========================================================  팡이 모습 (도형으로 만들어요)
  let geo = null; const mats = new Map();
  function shapes() {
    if (geo) return geo;
    const rr = (w, hh, d, r) => { const s = new THREE.Shape(), a = w / 2 - r, b = hh / 2 - r; s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2); const g = new THREE.ExtrudeGeometry(s, { depth: d - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -(d - 0.16) / 2); return g; };
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 + 1.5708, q = i % 2 ? 0.5 : 1; st[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    const star = new THREE.ExtrudeGeometry(st, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }); star.translate(0, 0, -0.15);
    geo = { s: new THREE.SphereGeometry(1, 18, 14), c: new THREE.CylinderGeometry(1, 1, 1, 18), h: new THREE.CylinderGeometry(1, 1, 1, 6), k: new THREE.ConeGeometry(1, 1, 18), v: new THREE.CylinderGeometry(1, 0.72, 1, 18), t: new THREE.TorusGeometry(1, 0.32, 10, 22), u: new THREE.TorusGeometry(1, 0.42, 10, 18, Math.PI), b: rr(0.84, 0.84, 1, 0.16), w: star };
    return geo;
  }
  const mat = (c, glow) => { const k = c + '|' + (glow || 0); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: glow ? c : 0, emissiveIntensity: glow || 0 })); return mats.get(k); };
  // [모양, 색, x, y, z, 크기x, y, z, 기울기x, y, z]
  const LOOK = {
    pencil: [['h', 0xffc93c, 0, 0.75, 0, 0.36, 0.8, 0.36], ['k', 0xffe3b8, 0, 1.38, 0, 0.36, 0.5, 0.36], ['k', 0x3b3a4a, 0, 1.58, 0, 0.13, 0.2, 0.13], ['c', 0xc9d2dc, 0, 0.36, 0, 0.38, 0.12, 0.38], ['c', 0xff8fa3, 0, 0.26, 0, 0.36, 0.16, 0.36]],
    popcorn: [['v', 0xf5505a, 0, 0.62, 0, 0.5, 0.85, 0.5], ...[0, 1, 2, 3].map((i) => ['b', 0xffffff, Math.sin(i * 1.571 + 0.78) * 0.4, 0.62, Math.cos(i * 1.571 + 0.78) * 0.4, 0.16, 0.86, 0.1, 0, i * 1.571 + 0.78, 0]), ...[[0, 1.25, 0, 0.3], [0.28, 1.12, 0.14, 0.24], [-0.28, 1.14, 0.1, 0.25], [0.12, 1.14, -0.28, 0.25], [-0.16, 1.16, -0.24, 0.23], [0.05, 1.12, 0.32, 0.2]].map(([x, y, z, r]) => ['s', x ? 0xfff3c9 : 0xffe48f, x, y, z, r, r, r])],
    eraser: [['b', 0xfdf7f2, 0, 0.85, 0, 1, 1.25, 0.72], ['b', 0x4b8df0, 0, 0.5, 0, 1.08, 0.75, 0.8], ['b', 0xffffff, 0, 0.5, 0, 1.1, 0.16, 0.82]],
    glue: [['c', 0xf9fbff, 0, 0.6, 0, 0.42, 0.85, 0.42], ['c', 0x57c96f, 0, 0.52, 0, 0.435, 0.4, 0.435], ['k', 0xff9a3c, 0, 1.28, 0, 0.3, 0.55, 0.3], ['s', 0xfff6d5, 0, 1.56, 0, 0.09, 0.11, 0.09]],
    ruler: [['b', 0xb8e986, 0, 0.98, 0, 0.62, 1.6, 0.4], ...[0, 1, 2, 3, 4, 5].map((i) => ['b', 0x3d6b2e, 0.18 - (i % 2) * 0.03, 0.4 + i * 0.23, 0.2, 0.22 + (i % 2) * -0.08, 0.05, 0.08])],
    snip: [['t', 0xff5470, -0.24, 1.32, 0, 0.21, 0.21, 0.21], ['t', 0xff5470, 0.24, 1.32, 0, 0.21, 0.21, 0.21], ['s', 0xff7c90, 0, 0.72, 0, 0.42, 0.46, 0.38], ['s', 0xc9d2dc, 0, 1.08, 0, 0.1, 0.1, 0.16], ['b', 0xdfe6ee, 0.46, 0.75, 0.22, 0.14, 0.12, 0.8, -0.2, 0.2, 0]],
    bung: [['s', 0xc77b3b, 0, 0.78, 0.05, 0.42, 0.52, 0.58], ['s', 0xe09a55, 0, 0.66, 0.25, 0.34, 0.36, 0.42], ['k', 0xb0672c, 0, 0.92, -0.68, 0.38, 0.45, 0.12, 1.57, 0, 0], ['k', 0xb0672c, 0, 1.36, -0.05, 0.1, 0.35, 0.3], ['s', 0x5a2f22, 0, 0.5, 0.6, 0.1, 0.06, 0.06]],
    splash: [['s', 0x35c3d9, 0, 0.7, 0, 0.42, 0.5, 0.4], ['s', 0x9beefa, 0, 1.28, -0.08, 0.3, 0.26, 0.3], ['c', 0xff9a3c, 0, 1.06, 0, 0.18, 0.14, 0.18], ['c', 0xff9a3c, 0.4, 0.68, 0.4, 0.11, 0.6, 0.11, 1.57, 0, 0], ['c', 0x35c3d9, 0.4, 0.68, 0.68, 0.16, 0.14, 0.16, 1.57, 0, 0]],
    tteok: [['v', 0x3b3a4a, 0, 0.5, 0, 0.56, 0.62, 0.56], ['c', 0xf0432e, 0, 0.83, 0, 0.52, 0.1, 0.52], ...[[-0.2, 1.02, 0.05, 0.5], [0.18, 1.04, -0.12, -0.4], [0.02, 1.12, 0.12, 1.3]].map(([x, y, z, r]) => ['c', 0xff8a66, x, y, z, 0.12, 0.6, 0.12, 0.6, 0, r]), ['s', 0xfff6e4, 0.26, 1.0, 0.24, 0.16, 0.13, 0.16], ['s', 0xffc531, 0.26, 1.08, 0.26, 0.08, 0.08, 0.08]],
    horn: [['s', 0x9067e8, 0, 0.66, 0, 0.44, 0.5, 0.42], ['c', 0xffc531, 0, 1.24, 0.1, 0.1, 0.5, 0.1, 1.2, 0, 0], ['k', 0xffc531, 0, 1.36, 0.5, 0.42, 0.45, 0.42, -1.85, 0, 0], ['s', 0xffe48f, 0, 1.2, -0.18, 0.18, 0.18, 0.18]],
    stapler: [['b', 0x5b7bd6, 0, 0.58, 0, 0.72, 0.8, 0.68], ['b', 0x3d5bb4, 0, 1.04, 0.12, 0.6, 0.2, 1.0], ['b', 0x7f9df0, 0, 1.34, 0.08, 0.64, 0.24, 1.1, -0.28, 0, 0], ['b', 0xdfe6ee, 0, 1.15, 0.5, 0.36, 0.06, 0.2]],
    magnet: [['s', 0xd93a4a, 0, 0.62, 0, 0.48, 0.5, 0.44], ['u', 0xf0505f, 0, 1.2, 0, 0.38, -0.38, 0.38], ['c', 0xeef2f7, -0.38, 1.36, 0, 0.17, 0.26, 0.17], ['c', 0xeef2f7, 0.38, 1.36, 0, 0.17, 0.26, 0.17]],
    cotton: [['k', 0xfff1d6, 0, 0.55, 0, 0.36, 0.8, 0.36, 3.1416, 0, 0], ...[[0, 1.15, 0, 0.42, 0xffb8dc], [0.32, 1.02, 0.05, 0.3, 0xffcbe6], [-0.32, 1.04, 0, 0.3, 0xffa3d1], [0.1, 1.45, -0.05, 0.28, 0xffd6ec], [-0.15, 1.3, -0.25, 0.3, 0xffb8dc]].map(([x, y, z, r, c]) => ['s', c, x, y, z, r, r, r])],
    compa: [['s', 0x35b5a0, 0, 1.0, 0, 0.38, 0.36, 0.36], ['c', 0xdfe6ee, 0, 1.46, 0, 0.1, 0.24, 0.1], ['s', 0xffc531, 0, 1.6, 0, 0.13, 0.13, 0.13], ['k', 0xc3ccd6, -0.24, 0.42, 0, 0.13, 0.85, 0.13, 3.1416, 0, -0.25], ['k', 0xffc531, 0.24, 0.42, 0, 0.13, 0.85, 0.13, 3.1416, 0, 0.25]],
    ink: [['s', 0x35355e, 0, 0.62, 0, 0.5, 0.5, 0.48], ['c', 0x5b5b92, 0, 1.12, 0, 0.24, 0.2, 0.24], ['c', 0x8f8fd0, 0, 1.24, 0, 0.3, 0.1, 0.3], ['s', 0xf3f0ff, 0.14, 1.62, -0.1, 0.1, 0.42, 0.2, 0, 0, -0.4], ['b', 0xf3f0ff, 0, 0.42, 0.43, 0.42, 0.24, 0.1]],
    bulb: [['s', 0xffe35c, 0, 1.06, 0, 0.46, 0.5, 0.46, 0, 0, 0, 0.55], ['c', 0xaeb8c4, 0, 0.52, 0, 0.3, 0.34, 0.3], ['t', 0x8b96a5, 0, 0.46, 0, 0.27, 0.27, 0.1, 1.57, 0, 0], ['t', 0x8b96a5, 0, 0.6, 0, 0.27, 0.27, 0.1, 1.57, 0, 0]],
    shadow: [['k', 0x40356b, 0, 0.72, 0, 0.5, 1.2, 0.46], ['s', 0x40356b, 0, 1.05, 0, 0.38, 0.38, 0.36], ['s', 0x1d1836, 0, 1.03, 0.12, 0.3, 0.27, 0.28], ['k', 0x40356b, 0, 1.5, -0.16, 0.2, 0.45, 0.2, -0.5, 0, 0], ['t', 0xff5470, 0, 0.78, 0, 0.32, 0.32, 0.3, 1.57, 0, 0]],
    comet: [['w', 0xffd23f, 0, 1.22, 0, 0.48, 0.48, 0.7, 0, 0, 0, 0.3], ['s', 0x4f63d8, 0, 0.56, 0, 0.36, 0.4, 0.34], ['s', 0x8ea0ff, 0, 0.9, -0.36, 0.2, 0.2, 0.2], ['s', 0xb9c5ff, 0, 1.05, -0.6, 0.14, 0.14, 0.14], ['s', 0xdfe5ff, 0, 1.22, -0.78, 0.09, 0.09, 0.09]],
    tick: [['c', 0xe85d75, 0, 0.92, 0, 0.55, 0.4, 0.55, 1.57, 0, 0], ['c', 0xfffaf0, 0, 0.92, 0.19, 0.45, 0.06, 0.45, 1.57, 0, 0], ['s', 0xffc531, -0.34, 1.46, 0, 0.18, 0.16, 0.18], ['s', 0xffc531, 0.34, 1.46, 0, 0.18, 0.16, 0.18], ['b', 0x3b3a4a, 0.08, 1.16, 0.25, 0.06, 0.3, 0.05, 0, 0, -0.5]],
    book: [['b', 0x2f9e6d, -0.27, 0.82, 0, 0.62, 1.05, 0.2, 0, 0.45, 0], ['b', 0x2f9e6d, 0.27, 0.82, 0, 0.62, 1.05, 0.2, 0, -0.45, 0], ['b', 0xfffaf0, -0.23, 0.84, 0.1, 0.52, 0.92, 0.16, 0, 0.45, 0], ['b', 0xfffaf0, 0.23, 0.84, 0.1, 0.52, 0.92, 0.16, 0, -0.45, 0], ['k', 0xffffff, 0, 1.55, 0, 0.32, 0.4, 0.18], ['c', 0xff9a3c, 0, 1.38, 0, 0.36, 0.05, 0.22]]
  };
  LOOK.bang = [['c', 0xfff0cf, 0, 1.08, 0, 0.5, 0.36, 0.5, 1.57, 0, 0], ...[0, 1, 2, 3, 4, 5, 6].map((i) => ['s', i % 2 ? 0xffe3ab : 0xfff8e6, Math.cos(i * 0.898) * 0.42, 1.08 + Math.sin(i * 0.898) * 0.42, 0, 0.19, 0.19, 0.2]), ['b', 0xff6a3c, 0, 1.34, 0.02, 1.0, 0.14, 0.46], ['b', 0xff6a3c, 0.5, 1.28, -0.24, 0.12, 0.42, 0.06, 0, 0, 0.5], ['b', 0xffffff, 0, 0.5, 0, 0.66, 0.46, 0.46], ['b', 0x3b3a4a, 0, 0.44, 0, 0.7, 0.1, 0.5]];
  LOOK.bangX = [['s', 0x3a2f45, 0, 0.92, 0, 0.6, 0.6, 0.56], ['t', 0xffa52e, 0, 0.92, 0, 0.46, 0.46, 0.3, 1.57, 0, 0, 0.8], ['c', 0x8b96a5, 0, 1.52, 0, 0.2, 0.16, 0.2], ...[0, 1, 2, 3, 4].map((i) => ['k', i % 2 ? 0xffd23f : 0xff6a3c, Math.sin(i * 1.257) * 0.2, 1.74, Math.cos(i * 1.257) * 0.2, 0.13, 0.5, 0.13, Math.cos(i * 1.257) * 0.4, 0, -Math.sin(i * 1.257) * 0.4, 0.9]), ['k', 0xffe48f, 0, 1.86, 0, 0.16, 0.6, 0.16, 0, 0, 0, 1], ['s', 0xfff0cf, -0.5, 1.28, 0, 0.18, 0.18, 0.18], ['s', 0xfff0cf, 0.5, 1.28, 0, 0.18, 0.18, 0.18]];
  const EYE = { bang: [1.06, 0.27], bangX: [1.12, 0.5], pencil: [0.86, 0.33], popcorn: [0.68, 0.47], eraser: [1.12, 0.36], glue: [0.9, 0.4], ruler: [1.35, 0.2], snip: [0.82, 0.35], bung: [0.92, 0.54], splash: [0.84, 0.36], tteok: [0.52, 0.5], horn: [0.8, 0.39], stapler: [0.68, 0.35], magnet: [0.74, 0.41], cotton: [1.08, 0.4], compa: [1.04, 0.34], ink: [0.76, 0.45], bulb: [1.05, 0.43], shadow: [1.05, 0.37], comet: [1.2, 0.27], tick: [0.96, 0.24], book: [0.92, 0.27] };
  function build(id) {
    const g = new THREE.Group(), G2 = shapes(), inner = new THREE.Group(); g.add(inner);
    const put = (q, to = inner) => { const m = new THREE.Mesh(G2[q[0]], mat(q[1], q[11])); m.position.set(q[2], q[3], q[4]); m.scale.set(q[5], q[6], q[7]); if (q[8] || q[9] || q[10]) m.rotation.set(q[8] || 0, q[9] || 0, q[10] || 0); m.castShadow = true; to.add(m); return m; };
    LOOK[id].forEach((q) => put(q)); const [y, z] = EYE[id], dk = id === 'shadow';
    for (const s of [-1, 1]) { put(['s', dk ? 0xffe35c : 0xffffff, s * 0.14, y, z, 0.105, 0.135, 0.06, 0, 0, 0, dk ? 0.9 : 0.25]); if (!dk) put(['s', 0x2b2142, s * 0.13, y, z + 0.045, 0.055, 0.08, 0.035]); }
    if (!dk) put(['s', 0x8c3048, 0, y - 0.19, z + 0.01, 0.055, 0.035, 0.03]);
    const c = LOOK[id][0][1], feet = [-1, 1].map((s) => put(['s', id === 'compa' ? 0x35b5a0 : c, s * 0.2, 0.1, 0.04, 0.15, 0.11, 0.2], g)), hands = [-1, 1].map((s) => put(['s', 0xfff1e0, s * 0.56, 0.62, 0.16, 0.12, 0.12, 0.12], g));
    g.userData = { inner, feet, hands }; return g;
  }
  const PIC = new Map();
  async function pics() { // 메뉴에 쓰는 그림을 한 번에 그려요
    if (PIC.size) return; if (!THREE) THREE = await import('/vendor/three/build/three.module.js'); if (PIC.size) return;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(300, 300, false);
    const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, 0.1, 20); c.position.set(0.9, 1.5, 3.9); c.lookAt(0, 0.86, 0); lights(s);
    for (const f of F) { const m = build(f.id); m.rotation.y = 0.12; s.add(m); r.render(s, c); PIC.set(f.id, r.domElement.toDataURL()); s.remove(m); }
    r.dispose(); r.forceContextLoss();
  }
  function lights(s, sh) { s.add(new THREE.HemisphereLight(0xffffff, 0xb9a6d8, 2.1)); const d = new THREE.DirectionalLight(0xfff2dc, 2.2); d.position.set(-5, 12, 6); s.add(d); if (sh) { d.castShadow = true; d.shadow.mapSize.set(1024, 1024); Object.assign(d.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 }); d.shadow.bias = -0.002; s.add(d.target); } return d; }
  const pic = (id, cls) => h('img', { src: PIC.get(id) || '', alt: BY[id].name, class: cls || '', draggable: 'false' });

  // =========================================================  메뉴
  async function open() {
    if (root) return; root = h('div', { class: 'pop' }); document.body.append(root); const r0 = root; fill(root, h('div', { class: 'pop-load' }, h('b', null, '디톡 팡팡'), h('i', null, '팡이들을 부르는 중…')));
    try { const [m] = await Promise.all([api('/api/pop/me'), pics()]); me = m; } catch (ex) { toast(ex.message || '불러오지 못했어요.'); if (root === r0) close(); return; }
    if (root !== r0) return; root.addEventListener('contextmenu', (e) => e.preventDefault()); tab = 'home'; draw(); tx({ a: 'hi' });
  }
  function close() { if (!root) return; if (wait) tx({ a: 'cancel' }); if (room) tx({ a: 'out' }); if (G) { tx({ a: 'quit' }); stop(); } wait = room = null; root.remove(); root = null; }
  const go = (t) => { tab = t; draw(); };
  const cur = (ic, n, t) => h('span', { class: 'pop-cur', title: t }, ic, h('b', null, n.toLocaleString()));
  const boxes = () => me.box.s + me.box.b + me.box.m, roadN = () => P.ROAD.filter((r, i) => r.at <= Math.max(me.best, me.tr) && !me.road.includes(i)).length, upN = () => F.filter((f) => canUp(f.id)).length;
  const canUp = (id) => { const o = me.f[id], u = o && P.UP[o.lv - 1]; return !!u && o.pp >= u.pp && me.coins >= u.coin; };
  function draw() {
    if (!root || G) return; const sc = root.querySelector('.pop-body')?.scrollTop || 0, was = root.dataset.tab;
    const nav = [['home', '🏠', '시작', 0], ['pals', '🧸', '팡이', upN()], ['box', '🎁', '상자', boxes()], ['road', '🏆', '트로피 길', roadN()], ['rank', '📊', '순위', 0]];
    fill(root, h('div', { class: 'pop-menu' },
      h('header', { class: 'pop-top' }, h('b', { class: 'pop-logo' }, '디톡 팡팡'), h('div', { class: 'pop-curs' }, cur('🏆', me.tr, '트로피'), cur('🪙', me.coins, '코인')), h('button', { type: 'button', class: 'pop-x', 'aria-label': '닫기', onclick: close }, '✕')),
      h('div', { class: 'pop-body' }, { home, pals, box: boxTab, road, rank }[tab]()),
      h('nav', { class: 'pop-nav' }, nav.map(([k, i, t, n]) => h('button', { type: 'button', class: k === tab ? 'on' : '', onclick: () => go(k) }, h('span', null, i), t, n > 0 && h('em', null, n))))));
    root.dataset.tab = tab; if (was === tab) root.querySelector('.pop-body').scrollTop = sc;
  }
  function home() {
    const f = BY[me.sel], o = me.f[me.sel], M = MODES[room ? room.mode : mode], host = room && room.host === S.me.id, canMode = !wait && (!room || host);
    const setMode = (k) => { if (!canMode) return; if (room) tx({ a: 'set', mode: k }); else { mode = k; saveCfg(); draw(); } };
    return h('div', { class: 'pop-home' },
      h('section', { class: 'pop-hero', style: `--rc:${RAR[f.rar].col}` }, h('button', { type: 'button', class: 'pop-big', title: '다른 팡이 고르기', onclick: () => go('pals') }, pic(f.id)), h('b', null, f.name), h('i', null, `${f.role} · ${o.lv}레벨 · 🏆 ${o.tr}`), h('button', { type: 'button', class: 'pop-sub', onclick: () => go('pals') }, '팡이 바꾸기'),
        h('div', { class: 'pop-tok' }, h('span', null, `팡 상자까지 ${me.tok}/${P.BOX.s.tok}`), h('u', null, h('i', { style: `width:${me.tok / P.BOX.s.tok * 100}%` })), h('span', null, `큰 상자까지 ⭐ ${me.stars}/${P.BOX.b.star} (모드마다 하루 첫 승리에 ⭐ 하나)`), me.today >= P.DAYTOK && h('span', null, '오늘은 토큰을 다 모았어요. 내일 또 만나요!'))),
      h('section', { class: 'pop-play' },
        h('div', { class: 'pop-modes' }, Object.values(MODES).map((m) => h('button', { type: 'button', class: m === M ? 'on' : '', disabled: !canMode && m !== M, onclick: () => setMode(m.id) }, h('span', null, m.ic), h('b', null, m.name), me.stars1.includes(m.id) && h('em', { title: '오늘 첫 승리에 별 토큰' }, '⭐')))),
        h('p', { class: 'pop-how' }, M.how),
        wait ? h('div', { class: 'pop-wait' }, h('b', null, `함께할 친구를 찾는 중… ${wait.n}/${wait.max}`), h('i', null, `${Math.max(0, Math.ceil((wait.until - Date.now()) / 1000))}초 뒤에 시작해요. 빈자리는 로봇이 채워요`), h('button', { type: 'button', class: 'pop-sub', onclick: () => { tx({ a: 'cancel' }); wait = null; draw(); } }, '그만 찾기'))
          : room ? h('div', { class: 'pop-room' }, h('p', null, '방 코드 ', h('button', { type: 'button', class: 'pop-code', title: '복사', onclick: () => { navigator.clipboard?.writeText(room.code).catch(() => {}); toast('방 코드: ' + room.code); } }, room.code), room.ps.length > 1 ? '' : ' 친구에게 알려 주세요'),
            h('div', { class: 'pop-ps' }, room.ps.map((p) => h('span', null, pic(p.f), h('b', null, (p.uid === room.host ? '👑 ' : '') + p.nick), h('i', null, `${BY[p.f].name} ${p.lv}레벨`)))),
            h('label', { class: 'pop-opt' }, h('input', { type: 'checkbox', checked: room.vs, disabled: !host, onchange: (e) => tx({ a: 'set', vs: e.target.checked }) }), '친구끼리 서로 대결 (트로피와 토큰은 안 바뀌어요)'),
            host ? h('button', { type: 'button', class: 'pop-start', onclick: () => tx({ a: 'go' }) }, '시작!') : h('p', { class: 'pop-how' }, '방장이 시작하기를 기다려요'), h('button', { type: 'button', class: 'pop-sub', onclick: () => tx({ a: 'out' }) }, '방 나가기'))
            : [h('button', { type: 'button', class: 'pop-start', onclick: () => { if (!tx({ a: 'q', mode, f: me.sel })) toast('연결이 끊겼어요. 잠시 후 다시 해 주세요.'); } }, '바로 시작'), friends()],
        h('div', { class: 'pop-opts' }, opt('low', '저사양 모드'), opt('mute', '소리 끄기'))));
  }
  function friends() { const c = h('input', { type: 'text', maxlength: 5, placeholder: '방 코드', 'aria-label': '방 코드' }); return h('div', { class: 'pop-fr' }, h('button', { type: 'button', class: 'pop-sub', onclick: () => tx({ a: 'mk', mode, f: me.sel }) }, '👫 친구 방 만들기'), h('span', null, c, h('button', { type: 'button', class: 'pop-sub', onclick: () => tx({ a: 'jn', code: c.value, f: me.sel }) }, '들어가기'))); }
  const opt = (k, t) => h('label', { class: 'pop-opt' }, h('input', { type: 'checkbox', checked: !!CFG[k], onchange: (e) => { CFG[k] = e.target.checked; saveCfg(); } }), t);
  function pals() {
    return h('div', null, h('p', { class: 'pop-how' }, `모은 팡이 ${Object.keys(me.f).length}/${F.length}`), RAR.map((r, i) => h('section', { class: 'pop-rar', style: `--rc:${r.col}` }, h('h3', null, r.name), h('div', { class: 'pop-cards' }, F.filter((f) => f.rar === i).map((f) => { const o = me.f[f.id]; return h('button', { type: 'button', class: 'pop-card' + (o ? '' : ' no') + (me.sel === f.id ? ' on' : ''), onclick: () => detail(f.id) }, pic(f.id), h('b', null, f.name), h('i', null, o ? `${o.lv}레벨 · 🏆${o.tr}` : '아직 없어요'), canUp(f.id) && h('em', null, '▲')); })))));
  }
  function atkText(a) { const d = a.dmg ? `피해 ${a.dmg}${a.n > 1 ? `×${a.n}` : ''}${a.burst > 1 ? `×${a.burst}` : ''}` : ''; return [d, a.dps && `초당 ${a.dps}`, a.heal && `회복 ${a.heal}`, a.healr && `1초마다 회복 ${a.healr}`, a.range && `거리 ${a.range}`, a.boom && '돌아와요', a.pierce && '뚫고 가요', a.bounce && '벽에 튕겨요', a.chain && '옆으로 번져요', a.home && '적을 따라가요', (a.slow || a.area?.slow) && '느려져요', a.burn && '매워요', a.stun && '멈춰요', a.knock && '밀어내요', a.brk && '벽을 부숴요', a.shield && '피해를 덜 받아요', a.spd > 1 && '빨라져요', a.k === 'hide' && '안 보여요', a.k === 'morph' && `둘레가 터지고 ${a.t}초 동안 변신해요. 변신 공격: 폭탄 피해 ${a.atk.dmg} · 거리 ${a.atk.range} · 넓게 터져요`].filter(Boolean).join(' · '); }
  function pop(...k) { const m = h('div', { class: 'pop-modal', onclick: (e) => { if (e.target === m) m.remove(); } }, h('div', { class: 'pop-win', role: 'dialog' }, h('button', { type: 'button', class: 'pop-x', 'aria-label': '닫기', onclick: () => m.remove() }, '✕'), ...k)); root.append(m); return m; }
  function detail(id) {
    const f = BY[id], o = me.f[id], lv = o ? o.lv : 1, s = P.statOf(f, lv), u = o && P.UP[lv - 1], bar = (t, v, mx) => h('span', { class: 'pop-stat' }, h('i', null, t), h('u', null, h('b', { style: `width:${v / mx * 100}%` })));
    const m = pop(h('div', { class: 'pop-det', style: `--rc:${RAR[f.rar].col}` }, h('div', { class: 'pop-dl' }, pic(id, o ? '' : 'no'), h('b', null, f.name), h('em', null, RAR[f.rar].name + ' · ' + f.role), h('p', null, f.say)),
      h('div', { class: 'pop-dr' }, bar('체력', s.hp, 10500), bar('빠르기', s.spd - 2, 2.2), h('p', null, h('b', null, `공격 — 다시 채우는 데 ${s.rel.toFixed(1)}초`), h('br'), atkText(f.atk)), h('p', null, h('b', null, `필살기 — ${f.sup.name}`), h('br'), atkText(f.sup)), h('p', { class: lv >= P.STARLV ? 'on' : '' }, h('b', null, `별능력 (${P.STARLV}레벨부터)`), h('br'), f.star.t),
        o ? [h('p', null, `${lv}레벨${u ? ` · 파워 포인트 ${o.pp}/${u.pp}` : ' (최고!)'}`), u && h('button', { type: 'button', class: 'pop-sub', disabled: !canUp(id), onclick: async () => { if (busy) return; busy = true; try { await post('up', { f: id }); sfx('good'); m.remove(); draw(); detail(id); } catch (ex) { toast(ex.message); } busy = false; } }, `레벨 올리기 🪙 ${u.coin}`), h('button', { type: 'button', class: 'pop-start', onclick: async () => { try { await post('sel', { f: id }); if (room) tx({ a: 'pick', f: id }); m.remove(); go('home'); } catch (ex) { toast(ex.message); } } }, '이 팡이로 하기')] : h('p', null, f.rar ? `상자에서 나와요. 지금 확률: 뽑기 한 번에 ${(P.oddsOf(me, id) * 100).toFixed(3)}%` : '트로피 길에서 받아요.'))));
  }
  function boxTab() {
    const B = [['s', '📦'], ['b', '🎁'], ['m', '👑']];
    return h('div', null, h('div', { class: 'pop-boxes' }, B.map(([k, ic]) => h('button', { type: 'button', disabled: !me.box[k], class: 'pop-bx ' + k, onclick: () => openBox(k) }, h('span', null, ic), h('b', null, P.BOX[k].name), h('i', null, `뽑기 ${P.BOX[k].rolls}번`), h('em', null, me.box[k] ? `열기 (${me.box[k]}개)` : '없어요')))),
      h('section', { class: 'pop-note' }, h('h3', null, '상자는 이렇게 얻어요'), h('p', null, `경기를 하면 토큰을 받아요. ${P.BOX.s.tok}개를 모으면 팡 상자 하나! 모드마다 하루 첫 승리에는 별 토큰을 주고, ${P.BOX.b.star}개면 큰 상자예요. 왕 상자는 트로피 길에 있어요. 돈으로는 살 수 없어요.`),
        h('h3', null, '확률 (뽑기 한 번)'), h('div', { class: 'pop-odds' }, P.ODDS.map((o, i) => o > 0 && h('span', { style: `--rc:${RAR[i].col}` }, RAR[i].name, h('b', null, (o * 100).toFixed(1) + '%')))), h('p', null, `새 팡이가 나올 확률이에요. ${me.f.bang ? '' : `전설 중에서도 레제가 제일 드물어요(지금 ${(P.oddsOf(me, 'bang') * 100).toFixed(3)}%). `}그 등급을 다 모으면 더 나오지 않아요. ${P.PITY}번 연속으로 안 나오면 다음 뽑기에서 꼭 나와요 (지금 ${me.dry}번째). 코인과 파워 포인트는 언제나 나와요.`)));
  }
  async function openBox(k) {
    if (busy || !me.box[k]) return; busy = true; let r; try { r = await post('box', { k }); } catch (ex) { toast(ex.message); busy = false; return; } busy = false; if (!root) return;
    const got = r.got.sort((a, b) => (a.k === 'f') - (b.k === 'f')), all = []; let i = -1; for (const g of got) { const s = all.find((q) => q.k === g.k && q.f === g.f && g.k !== 'f'); if (s) s.n += g.n; else all.push({ ...g }); }
    const m = h('button', { type: 'button', class: 'pop-open ' + k }); root.append(m); m.focus();
    const next = () => {
      i++; if (i > all.length) { m.remove(); draw(); return; }
      if (i === all.length) { fill(m, h('b', { class: 'pop-ot' }, '이만큼 나왔어요!'), h('div', { class: 'pop-got' }, all.map((g) => h('span', null, g.k === 'c' ? h('span', { class: 'c' }, '🪙') : pic(g.f), h('b', null, g.k === 'f' ? '새 팡이!' : '+' + g.n)))), h('i', null, '눌러서 닫기')); return; }
      const g = all[i], f = g.f && BY[g.f]; sfx(g.k === 'f' ? 'win' : 'good');
      fill(m, g.k === 'f' ? h('div', { class: 'pop-new', style: `--rc:${RAR[f.rar].col}` }, h('em', null, RAR[f.rar].name), pic(f.id), h('b', null, f.name), h('i', null, f.say)) : h('div', { class: 'pop-it' }, g.k === 'c' ? h('span', { class: 'c' }, '🪙') : pic(g.f), h('b', null, g.k === 'c' ? `코인 +${g.n}` : `${f.name} 파워 포인트 +${g.n}`)), h('i', { class: 'pop-left' }, `남은 것 ${all.length - i - 1} · 눌러서 다음`));
    };
    fill(m, h('div', { class: 'pop-shake' }, { s: '📦', b: '🎁', m: '👑' }[k]), h('b', { class: 'pop-ot' }, '눌러서 열기!')); m.onclick = next;
  }
  function road() {
    const t = Math.max(me.best, me.tr), N = { c: '🪙', s: '📦', b: '🎁', m: '👑' };
    return h('div', { class: 'pop-road' }, h('p', { class: 'pop-how' }, `모든 팡이의 트로피를 더한 만큼 나아가요. 지금까지 최고 🏆 ${t}`), P.ROAD.map((r, i) => { const got = me.road.includes(i), ok = t >= r.at; return h('button', { type: 'button', disabled: got || !ok, class: got ? 'got' : ok ? 'ok' : '', onclick: async () => { if (busy) return; busy = true; try { await post('road', { i }); sfx('good'); if (r.k === 'f') toast(`${BY[r.v].name}이(가) 친구가 됐어요!`); draw(); } catch (ex) { toast(ex.message); } busy = false; } }, h('em', null, '🏆 ' + r.at), r.k === 'f' ? pic(r.v) : h('span', null, N[r.k]), h('b', null, r.k === 'f' ? BY[r.v].name : r.k === 'c' ? `코인 ${r.v}` : `${P.BOX[r.k].name}${r.v > 1 ? ' ×' + r.v : ''}`), h('i', null, got ? '받았어요' : ok ? '받기!' : `${r.at - t}개 더`)); }));
  }
  function rank() { const box = h('div', { class: 'pop-rank' }, h('p', { class: 'pop-how' }, '불러오는 중…')); api('/api/pop/rank').then((r) => fill(box, r.list.length ? r.list.map((x, i) => h('p', { class: x.id === S.me.id ? 'me' : '' }, h('b', null, ['🥇', '🥈', '🥉'][i] || i + 1), h('span', null, x.nick), h('em', null, '🏆 ' + x.tr))) : h('p', { class: 'pop-how' }, '아직 아무도 없어요. 첫 트로피의 주인공이 되어 보세요!'))).catch((ex) => fill(box, h('p', { class: 'pop-how' }, ex.message))); return box; }

  // =========================================================  서버 소식
  function on(d) {
    if (!root) return;
    if (d.a === 't') { if (G && G.ready) snap(d); return; }
    if (d.a === 'start') return start(d);
    if (d.a === 'q') { const w = !!wait; wait = { ...d, until: Date.now() + d.left * 1000 }; if (!w) { const t = setInterval(() => { if (!wait || !root) return clearInterval(t); if (tab === 'home') draw(); }, 1000); } if (tab === 'home') draw(); return; }
    if (d.a === 'room') { room = d; wait = null; if (!G && (tab === 'home')) draw(); return; }
    if (d.a === 'idle') { room = null; if (G && !G.done) { stop(); draw(); } else if (!G && tab === 'home') draw(); return; }
    if (d.a === 'no') return toast(d.t);
    if (d.a === 'emo' && G) { const o = G.u.get(d.id); if (o) { fill(o.emo, EMO[d.k]); o.emoT = performance.now() + 2200; } return; }
    if (d.a === 'end') { if (d.me) me = d.me; if (!G) return draw(); G.done = d; const g = G; setTimeout(() => { if (G === g) result(d); }, d.rank > 1 ? 900 : 1600); }
  }

  // =========================================================  경기장
  const THEME = [['#9ddf9f', '#92d695', '#f0a35e', '#4fb565'], ['#a9e07f', '#9ed674', '#e8e3f5', '#57b04c'], ['#f3d9a4', '#edd097', '#a57bd6', '#7fbf5a'], ['#8f8ad6', '#8781cf', '#ffcf5e', '#5fc7b5'], ['#a8dbe8', '#9dd2e0', '#e88a8a', '#5cb87c']];
  const Tx = (x) => (G.flip ? G.W - x : x), Ty = (y) => (G.flip ? G.H - y : y), Ta = (a) => (G.flip ? a + Math.PI : a);
  function start(d) {
    wait = null; stop(); root.querySelectorAll('.pop-modal,.pop-open').forEach((m) => m.remove()); const M = MODES[d.mode], wrap = h('div', { class: 'pop-game' }); fill(root, wrap);
    const g = G = { wrap, M, W: d.W, H: d.H, g: d.g.map((l) => [...l]), you: d.you, team: d.team, flip: !M.surv && d.team === 1, u: new Map(), shots: new Map(), lobs: [], areas: [], fx: [], items: new Map(), turs: new Map(), bars: new Map(), off: [], keys: {}, mv: [0, 0], n: 0, hist: new Map(), mp: null, ammo: 3, sup: 0, v: 3, t: 0, ready: false, aim: null, last: performance.now() };
    try { scene(d); } catch (ex) { console.error(ex); stop(); tx({ a: 'quit' }); draw(); return toast('이 기기에서는 3D 화면을 쓸 수 없어요.'); }
    hud(d); input(); audio(); if (d.ps.some((p) => p.f === 'bang')) loadVfx(); g.ready = true; g.sock = S.ws;
    const loop = () => { if (G !== g) return; g.raf = requestAnimationFrame(loop); frame(); }; g.raf = requestAnimationFrame(loop);
  }
  const listen = (e, ev, f, o) => { e.addEventListener(ev, f, o); G.off.push(() => e.removeEventListener(ev, f, o)); };
  function stop() { if (!G) return; const g = G; G = null; cancelAnimationFrame(g.raf); clearInterval(g.sender); g.off.forEach((f) => f()); if (g.gl) { g.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !Object.values(geo).includes(o.geometry)) o.geometry.dispose(); }); g.own.forEach((x) => x.dispose()); for (const x of Object.values(geo)) x.dispose(); mats.forEach((x) => x.dispose()); g.gl.dispose(); g.gl.forceContextLoss(); } g.wrap.remove(); }
  function scene(d) {
    const { W, H } = G, T = THEME[G.M.th], sh = !CFG.low, r = G.gl = new THREE.WebGLRenderer({ antialias: !CFG.low, powerPreference: 'high-performance' }); r.setPixelRatio(Math.min(devicePixelRatio || 1, CFG.low ? 1.25 : 2)); r.shadowMap.enabled = sh; G.wrap.append(r.domElement); r.domElement.className = 'pop-cv'; G.own = [];
    const s = G.scene = new THREE.Scene(); s.background = new THREE.Color(T[1]).multiplyScalar(0.62); G.cam = new THREE.PerspectiveCamera(38, 1, 0.5, 90); G.sun = lights(s, sh); const G2 = shapes();
    // 바닥 그림
    const cv = document.createElement('canvas'), px = W > 30 ? 24 : 32; cv.width = W * px; cv.height = H * px; const c = cv.getContext('2d'); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { c.fillStyle = T[(x + y) % 2]; c.fillRect(x * px, y * px, px, px); }
    const rnd = P.mulberry(7); c.globalAlpha = 0.18; for (let k = 0; k < W * H / 5; k++) { c.fillStyle = k % 2 ? '#ffffff' : '#2b4a3a'; c.beginPath(); c.arc(rnd() * cv.width, rnd() * cv.height, 1 + rnd() * 3, 0, 7); c.fill(); } c.globalAlpha = 1;
    const ring = (x, y, q, col) => { c.strokeStyle = col; c.lineWidth = px * 0.14; c.beginPath(); c.arc(x * px, y * px, q * px, 0, 7); c.stroke(); }; if (d.mode === 'zone') { c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(W / 2 * px, H / 2 * px, 3 * px, 0, 7); c.fill(); ring(W / 2, H / 2, 3, '#fff'); } if (d.mode === 'gem') ring(W / 2, H / 2, 1.1, '#c98bff'); if (d.mode === 'ball') { ring(W / 2, H / 2, 2.4, 'rgba(255,255,255,.7)'); for (const [y, t] of [[0, 1], [H - 1.2, 0]]) { c.fillStyle = t === G.team ? 'rgba(70,140,255,.6)' : 'rgba(255,80,100,.6)'; c.fillRect((W / 2 - 3.5) * px, y * px, 7 * px, 1.2 * px); } }
    const gt = new THREE.CanvasTexture(cv); gt.colorSpace = THREE.SRGBColorSpace; gt.anisotropy = 4; const gm = new THREE.MeshLambertMaterial({ map: gt }); G.own.push(gt, gm); const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), gm); floor.rotation.x = -Math.PI / 2; if (G.flip) floor.rotation.z = Math.PI; floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = sh; s.add(floor);
    // 벽 · 풀숲 · 물
    const cell = {}; G.g.forEach((l, y) => l.forEach((ch, x) => { (cell[ch] = cell[ch] || []).push([x, y]); })); const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Z = new THREE.Vector3(), E = new THREE.Euler();
    const inst = (list, ge, m, per, put, cast = sh) => { if (!list || !list.length) return null; const im = new THREE.InstancedMesh(ge, m, list.length * per); im.castShadow = cast; im.receiveShadow = sh; im.frustumCulled = false; const map = new Map(); list.forEach(([x, y], i) => { const ks = []; for (let k = 0; k < per; k++) { put(x, y, k, V, Z, E); M4.compose(V, Q.setFromEuler(E), Z); im.setMatrixAt(i * per + k, M4); ks.push(i * per + k); } map.set(y * W + x, ks); }); s.add(im); im.userData.map = map; return im; };
    const wc = new THREE.Color(T[2]), R = (x, y, k) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5; return v - Math.floor(v); };
    G.walls = inst(cell['#'], G2.b, mat(0xffffff), 1, (x, y, k, v, z, e) => { v.set(Tx(x + 0.5), 0.52, Ty(y + 0.5)); z.set(1, 1.06, 0.99); e.set(0, 0, 0); }); if (G.walls) for (let k = 0; k < cell['#'].length; k++) { const [x, y] = cell['#'][k]; G.walls.setColorAt(k, wc.clone().offsetHSL(0, 0, (R(x, y, 1) - 0.5) * 0.1)); }
    inst(cell.B, G2.b, mat(0x6d6391), 1, (x, y, k, v, z, e) => { v.set(Tx(x + 0.5), 0.6, Ty(y + 0.5)); z.set(1, 1.2, 0.99); e.set(0, 0, 0); });
    G.bush = inst(cell['"'], G2.k, mat(T[3]), 5, (x, y, k, v, z, e) => { const a = k * 1.257 + R(x, y, 9), q = k ? 0.3 : 0; v.set(Tx(x + 0.5 + Math.cos(a) * q), 0.42, Ty(y + 0.5 + Math.sin(a) * q)); z.set(0.24, 0.8 + R(x, y, k) * 0.25, 0.24); e.set((R(x, y, k + 4) - 0.5) * 0.5, 0, (R(x, y, k + 6) - 0.5) * 0.5); }, false);
    const wm = new THREE.MeshLambertMaterial({ color: 0x4fb9ea, emissive: 0x1d6fa8, emissiveIntensity: 0.35 }), pg = new THREE.BoxGeometry(1, 0.04, 1); G.own.push(wm, pg); inst(cell['~'], pg, wm, 1, (x, y, k, v, z, e) => { v.set(Tx(x + 0.5), 0.015, Ty(y + 0.5)); z.set(1, 1, 1); e.set(0, 0, 0); }, false);
    G.crates = new Map(); for (const [x, y] of cell.x || []) { const m = new THREE.Group(), a = new THREE.Mesh(G2.b, mat(0xc98bff)), b = new THREE.Mesh(G2.b, mat(0xffe48f)); a.scale.set(0.86, 0.8, 0.86); a.position.y = 0.42; b.scale.set(0.9, 0.16, 0.9); b.position.y = 0.45; a.castShadow = true; m.add(a, b); m.position.set(Tx(x + 0.5), 0, Ty(y + 0.5)); s.add(m); G.crates.set(y * W + x, m); }
    if (d.mode === 'safe') G.safes = [0, 1].map((t) => { const m = new THREE.Group(), a = new THREE.Mesh(G2.b, mat(t === G.team ? 0x4b8df0 : 0xf0505f)), b = new THREE.Mesh(G2.c, mat(0xffd76a)), k = new THREE.Mesh(G2.c, mat(0x6d5a2a)); a.scale.set(1.9, 1.7, 1.6); a.position.y = 0.9; b.scale.set(0.5, 0.2, 0.5); b.rotation.x = Math.PI / 2; b.position.set(0, 0.95, 0.82); k.scale.set(0.14, 0.3, 0.14); k.rotation.x = Math.PI / 2; k.position.set(0, 0.95, 0.88); a.castShadow = true; m.add(a, b, k); const y = t ? 5.5 : H - 5.5; m.position.set(Tx(W / 2), 0, Ty(y)); s.add(m); return m; });
    if (d.mode === 'ball') { G.ball = new THREE.Mesh(G2.s, mat(0xffffff, 0.25)); G.ball.scale.setScalar(0.34); G.ball.castShadow = true; G.ball.position.set(W / 2, 0.34, H / 2); for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(G2.s, mat(0xff8a3c)), a = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][k]; p.position.set(...a).multiplyScalar(0.8); p.scale.setScalar(0.34); G.ball.add(p); } s.add(G.ball); }
    if (d.mode === 'gem') { const m = new THREE.Mesh(G2.t, mat(0x8a5fd6)); m.rotation.x = Math.PI / 2; m.scale.set(0.8, 0.8, 0.4); m.position.set(W / 2, 0.08, H / 2); s.add(m); }
    if (G.M.surv) { G.gasM = new THREE.MeshBasicMaterial({ color: 0x9a3fd0, transparent: true, opacity: 0.42, depthWrite: false }); G.own.push(G.gasM); G.gas = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), G.gasM); m.rotation.x = -Math.PI / 2; m.position.y = 1.3; m.visible = false; s.add(m); return m; }); }
    // 여럿이 쓰는 모양
    const fm = (c, o) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide }); G.own.push(m); return m; }; G.fm = fm; G.disc = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2); G.ringG = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2); G.own.push(G.disc, G.ringG); G.flat = {};
    G.aimM = fm(0xffffff, 0.35); G.aimS = fm(0xffd23f, 0.45); G.aimG = new THREE.Group(); G.aimG.position.y = 0.06; s.add(G.aimG); G.aims = { line: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), G.aimM), circ: new THREE.Mesh(G.disc, G.aimM), cone: new THREE.Mesh(new THREE.BufferGeometry(), G.aimM) }; for (const m of Object.values(G.aims)) { m.visible = false; G.aimG.add(m); }
    const N = 160; G.dots = new THREE.InstancedMesh(G2.s, new THREE.MeshLambertMaterial({ emissive: 0xffffff, emissiveIntensity: 0.15 }), N); G.own.push(G.dots.material); G.dots.frustumCulled = false; G.dotA = Array.from({ length: N }, () => ({ l: 0 })); G.dotN = 0; M4.makeScale(0, 0, 0); for (let k = 0; k < N; k++) { G.dots.setMatrixAt(k, M4); G.dots.setColorAt(k, wc); } s.add(G.dots);
    for (const [id, k, x, y] of d.items) item(id, k, x, y);
    const size = () => { const b = G.wrap.getBoundingClientRect(); r.setSize(b.width, b.height, false); G.vw = b.width; G.vh = b.height; G.cam.aspect = b.width / Math.max(1, b.height); G.cam.updateProjectionMatrix(); }; listen(window, 'resize', size); size();
  }
  function flatM(c, o) { const k = c + '|' + o; return (G.flat[k] = G.flat[k] || G.fm(c, o)); }
  function item(id, k, x, y) { const m = new THREE.Mesh(k === 'g' ? geo.h : geo.b, mat(k === 'g' ? 0xb45cff : 0x5cffb0, 0.45)); m.scale.set(...(k === 'g' ? [0.26, 0.42, 0.26] : [0.4, 0.4, 0.4])); m.position.set(Tx(x), 0.45, Ty(y)); m.castShadow = true; G.scene.add(m); G.items.set(id, m); }
  function dot(x, y, z, c, n, sp, r, life) { for (let k = 0; k < (CFG.low ? Math.ceil(n / 2) : n); k++) { const i = G.dotN++ % G.dotA.length, a = Math.random() * 6.28, v = Math.random() * sp; G.dotA[i] = { x, y, z, vx: Math.cos(a) * v, vy: 1 + Math.random() * sp, vz: Math.sin(a) * v, r: r * (0.6 + Math.random() * 0.7), l: life, m: life }; G.dots.setColorAt(i, new THREE.Color(c)); } G.dots.instanceColor.needsUpdate = true; }
  function flash(ge, m, x, z, r, life, grow) { const o = new THREE.Mesh(ge, m); o.position.set(x, 0.08, z); o.scale.setScalar(grow ? 0.1 : r); G.scene.add(o); G.fx.push({ o, r, l: life, m: life, grow }); return o; }

  // ----- 그림 이펙트 (칸 수·시간·anchor는 /pop/reze_vfx.json 그대로) -----
  // rad: 그림 속 폭발 반지름(px) → 게임의 피해 범위에 맞춰요. floor: 그림 속 바닥 높이(px) → 터진 자리에 맞춰요
  const VFX = { reze_ult: { rad: 197, floor: 330 }, reze_boom: { rad: 100, floor: 166 } };
  async function loadVfx() {
    const g = G; g.vfx = {}; g.spr = [];
    try {
      const J = await (await fetch('/pop/reze_vfx.json')).json(), L = new THREE.TextureLoader();
      await Promise.all(Object.keys(VFX).map(async (k) => {
        const t = await L.loadAsync('/pop/' + J[k].file); if (G !== g) return t.dispose();
        t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; g.gl.initTexture(t); // 처음 터질 때 멈칫하지 않게 미리 올려요
        const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }); g.own.push(t, m); g.vfx[k] = { ...J[k], ...VFX[k], m };
      }));
    } catch (ex) { console.warn('이펙트 그림을 못 불러왔어요:', ex.message); } // 없으면 기본 이펙트로 나와요
  }
  function sprite(k, x, z, r) {
    const v = G.vfx && G.vfx[k]; if (!v) return false; const s = r / v.rad, c = v.cell, [ax, ay] = v.anchor, ge = new THREE.PlaneGeometry(1, 1);
    ge.attributes.position.array.set([-ax, ay, 0, c - ax, ay, 0, -ax, ay - c, 0, c - ax, ay - c, 0]); const o = new THREE.Mesh(ge, v.m); o.scale.setScalar(s); o.renderOrder = 5; o.frustumCulled = false; G.scene.add(o); G.spr.push({ o, v, x, z, up: (v.floor - ay) * s, t0: performance.now(), d: v.duration * 1000, f: -1 }); return true;
  }
  function stepSprites(now) {
    if (!G.spr || !G.spr.length) return; const up = V3().set(0, 1, 0).applyQuaternion(G.cam.quaternion);
    G.spr = G.spr.filter((s) => {
      const { o, v } = s, f = Math.max(0, Math.floor((now - s.t0) / s.d * v.frames)); if (f >= v.frames) { G.scene.remove(o); o.geometry.dispose(); return false; }
      if (f !== s.f) { s.f = f; const a = f % v.cols / v.cols, b = 1 - Math.floor(f / v.cols) / v.rows, w = 1 / v.cols, q = 1 / v.rows, uv = o.geometry.attributes.uv; uv.array.set([a, b, a + w, b, a, b - q, a + w, b - q]); uv.needsUpdate = true; }
      o.quaternion.copy(G.cam.quaternion); o.position.set(s.x + up.x * s.up, up.y * s.up, s.z + up.z * s.up); return true;
    });
  }

  // ----- 화면 글자 -----
  function hud(d) {
    const H = G.ui = {}, M = G.M; H.over = h('div', { class: 'pop-ov' }); H.a = h('b'); H.b = h('b'); H.time = h('i'); H.msg = h('div', { class: 'pop-msg' }); H.feed = h('div', { class: 'pop-feed' }); H.sup = h('i'); H.nums = h('div', { class: 'pop-ov' });
    G.wrap.append(H.over, H.nums, h('div', { class: 'pop-score' }, H.a, h('span', null, M.ic), H.time, H.b), H.msg, H.feed, h('button', { type: 'button', class: 'pop-x pop-quit', 'aria-label': '나가기', onclick: () => { if (G.done || confirm('경기에서 나갈까요? 트로피를 잃을 수 있어요.')) { tx({ a: 'quit' }); stop(); draw(); } } }, '✕'), h('div', { class: 'pop-emos' }, EMO.map((e, k) => h('button', { type: 'button', 'aria-label': '이모티콘 ' + e, onclick: () => tx({ a: 'emo', k }) }, e))));
    for (const p of d.ps) { const mine = p.team === G.team, bar = h('u'), num = h('i'), ex = h('em'), am = p.id === G.you ? h('div', { class: 'am' }, h('s'), h('s'), h('s')) : null, emo = h('span', { class: 'emo' }), el2 = h('div', { class: 'pop-tag ' + (p.id === G.you ? 'you' : mine ? 'ally' : 'foe') }, emo, h('b', null, p.nick), h('div', { class: 'hp' }, bar, num), am, ex); H.over.append(el2);
      const m = build(p.f), c = p.id === G.you ? 0x6dff8a : mine ? 0x4b9bff : 0xff4d63, ring = new THREE.Mesh(G.ringG, flatM(c, 0.85)); ring.scale.setScalar(0.62); ring.position.y = 0.05; m.add(ring); const aur = new THREE.Mesh(G.disc, flatM(0xffd23f, 0.4)); aur.scale.setScalar(0.75); aur.position.y = 0.04; aur.visible = false; m.add(aur); m.scale.setScalar(1.18); const alt = LOOK[p.f + 'X'] ? build(p.f + 'X') : null; if (alt) { alt.visible = false; m.add(alt); } m.visible = false; G.scene.add(m); G.u.set(p.id, { ...p, m, alt, el: el2, bar, num, ex, am, emo, aur, on: false, x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0, ph: 0, atk: 0, hit: 0 }); }
    const me2 = G.u.get(G.you), f = BY[me2.f]; G.f = f; G.st = P.statOf(f, me2.lv); for (const t of d.turs) EV.t(['t', ...t]);
    if (!isTouch()) G.wrap.append(h('div', { class: 'pop-supb' }, h('div', { class: 'ring' }, H.sup), h('b', null, '필살기'), h('i', null, 'Space'))); say(`${M.ic} ${M.name}`, 3200);
  }
  function say(t, ms = 1800) { if (!G) return; const e = h('p', null, t); fill(G.ui.msg, e); clearTimeout(G.sayT); G.sayT = setTimeout(() => e.remove(), ms); }
  const V3 = () => (G.v3 = G.v3 || new THREE.Vector3());
  function screen(x, y, z) { const v = V3().set(x, y, z).project(G.cam); return [(v.x + 1) / 2 * G.vw, (1 - v.y) / 2 * G.vh]; }
  function num(id, n, heal) { const o = G.u.get(id); if (!o || !o.on) return; const [x, y] = screen(o.m.position.x + (Math.random() - 0.5) * 0.6, 1.6, o.m.position.z), e = h('span', { class: 'pop-n' + (heal ? ' heal' : id === G.you ? ' me' : ''), style: `left:${x}px;top:${y}px` }, (heal ? '+' : '') + n); G.ui.nums.append(e); setTimeout(() => e.remove(), 700); if (G.ui.nums.children.length > 24) G.ui.nums.firstChild.remove(); }

  // ----- 서버 소식 한 묶음 -----
  function snap(d) {
    G.t = d.t; if (d.w > 0) { const k = Math.ceil(d.w); if (k !== G.cnt && k <= 3) { G.cnt = k; say(String(k), 900); sfx('tick'); } } else if (G.cnt) { G.cnt = 0; say('팡팡!', 900); sfx('good'); }
    const seen = new Set();
    for (const [id, x, y, hp, mx, a, fl, ex, su] of d.u) { const o = G.u.get(id); seen.add(id); o.tx = x; o.ty = y; o.ta = a; if (!o.on) { o.on = true; o.x = x; o.y = y; o.a = a; } if (o.hp !== hp || o.mx !== mx) { o.hp = hp; o.mx = mx; o.bar.style.width = hp / mx * 100 + '%'; o.num.textContent = hp; } o.fl = fl; o.su = su; const T = ex ? { gem: '🔮', star: '⭐' }[G.M.id] || (G.M.surv ? '💪' : '') : ''; const tt = T ? T + ex : ''; if (o.exT !== tt) { o.exT = tt; o.ex.textContent = tt; } }
    for (const o of G.u.values()) if (!seen.has(o.id)) o.on = false;
    const [n, am, su, bk, v, fo] = d.me, my = G.u.get(G.you); G.ammo = am; if (G.sup < 1 && su >= 1) { say('⚡ 필살기 준비!', 1200); sfx('good'); } G.sup = su; G.v = v; G.dead = !my.on; G.force = !!fo;
    if (my.on) { if (!G.mp || G.wasDead) { G.mp = { x: my.tx, y: my.ty }; G.hist.clear(); } else { const p = G.hist.get(n); if (p && !fo) { const ex = my.tx - p.x, ey = my.ty - p.y, q = Math.hypot(ex, ey), k = q > 1.5 ? 1 : q > 0.1 ? 0.16 : 0; if (k) { const add = (o) => { o.x += ex * k; o.y += ey * k; }; if (k === 1) { G.mp.x = my.tx; G.mp.y = my.ty; G.hist.clear(); } else { const t = { x: G.mp.x + ex * k, y: G.mp.y + ey * k }; if (P.free(G.g, t.x, t.y)) { G.mp = t; G.hist.forEach(add); } } } } for (const k of G.hist.keys()) if (k < n - 2) G.hist.delete(k); } }
    G.wasDead = !my.on; if (bk > 0) say(`${Math.ceil(bk)}초 뒤에 다시 나와요`, 600);
    if (d.hold && d.hold[1] !== G.holdN) { G.holdN = d.hold[1]; say(`${d.hold[0] === G.team ? '💙 우리 팀' : '❤️ 상대 팀'} 승리까지 ${d.hold[1]}`, 1100); }
    if (d.ball) { G.bt = d.ball; }
    const H = G.ui, sc = (e, v2) => { if (e.textContent !== v2) e.textContent = v2; }; if (G.M.surv) { sc(H.a, `남은 ${G.M.team > 1 ? '팀' : '사람'} ${d.s[0]}`); sc(H.b, ''); const R = d.s[1], W = G.W, c = W / 2, w = c - R, L = [[-10, -10, 20 + W, 10 + w], [-10, c + R, 20 + W, 10 + w], [-10, w, 10 + w, 2 * R], [c + R, w, 10 + w, 2 * R]]; L.forEach(([x, y, a, b], i) => { const m = G.gas[i]; m.visible = R < c - 0.01; m.position.set(x + a / 2, 1.3, y + b / 2); m.scale.set(a, Math.max(0.01, b), 1); }); } else { const f = G.M.id === 'safe' ? (v2) => Math.ceil(v2 / 260) + '%' : String; sc(H.a, f(d.s[G.team])); sc(H.b, f(d.s[1 - G.team])); }
    const left = Math.max(0, Math.ceil(G.M.time - d.t)); sc(H.time, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`); for (const [id, hp] of d.tu || []) { const o = G.turs.get(id); if (o) o.bar.style.width = hp / o.max * 100 + '%'; }
    for (const e of d.ev) (EV[e[0]] || (() => {}))(e);
  }
  const col = (id) => LOOK[G.u.get(id).f][0][1], foe = (id) => G.u.get(id).team !== G.team;
  const EV = {
    p: ([, id, u, sup, x, y, vx, vy, life]) => { const f = BY[G.u.get(u).f], a = sup ? f.sup : f.atk, r = Math.max(0.15, a.r || 0.2), c = foe(u) ? 0xff5a6e : col(u), m = new THREE.Mesh(f.id === 'book' ? geo.k : f.id === 'comet' ? geo.w : geo.s, mat(c, 0.55)); m.scale.set(r, r, r * (f.id === 'book' ? 2.4 : 1.7)); if (f.id === 'book') m.scale.set(r, r * 2.2, r * 0.6); const s = G.flip ? -1 : 1; m.position.set(Tx(x), 0.65, Ty(y)); G.scene.add(m); G.shots.set(id, { m, vx: vx * s, vz: vy * s, l: life + 1.2, spin: a.boom, k: f.id }); },
    m: ([, id, x, y, vx, vy]) => { const o = G.shots.get(id); if (!o) return; const s = G.flip ? -1 : 1; o.m.position.x = lerp(o.m.position.x, Tx(x), 0.6); o.m.position.z = lerp(o.m.position.z, Ty(y), 0.6); o.vx = vx * s; o.vz = vy * s; o.l = 2; },
    x: ([, id, x, y]) => { const o = G.shots.get(id); if (!o) return; G.scene.remove(o.m); G.shots.delete(id); if (x != null) dot(Tx(x), 0.6, Ty(y), o.m.material.color, 4, 2, 0.09, 0.3); },
    l: ([, u, sup, x, y, x2, y2, t, r]) => { const c = foe(u) ? 0xff5a6e : col(u), m = new THREE.Mesh(geo.s, mat(c, 0.35)); m.scale.setScalar(0.28); m.castShadow = true; const g = new THREE.Mesh(G.ringG, flatM(foe(u) ? 0xff3d55 : 0xffffff, 0.75)); g.scale.setScalar(r); g.position.set(Tx(x2), 0.07, Ty(y2)); G.scene.add(m, g); G.lobs.push({ m, g, a: [Tx(x), Ty(y)], b: [Tx(x2), Ty(y2)], t: 0, T: t, r, c, k: BY[G.u.get(u).f].id === 'bang' ? 'reze_boom' : '' }); },
    a: ([, u, x, y, r, t]) => { const m = new THREE.Mesh(G.disc, flatM(foe(u) ? 0xff5a6e : col(u), 0.4)); m.scale.setScalar(r); m.position.set(Tx(x), 0.05, Ty(y)); G.scene.add(m); G.areas.push({ m, l: t }); },
    s: ([, u, k, a]) => { const o = G.u.get(u); if (!o) return; o.atk = 1; if (a != null) o.ta = o.a = a; const near = o.on && G.mp && Math.hypot(o.x - G.mp.x, o.y - G.mp.y) < 12; if (near) sfx(k === 'sup' ? 'sup' : 'shot'); const f = BY[o.f], q = k === 'sup' ? f.sup : k === 'mo' ? f.sup.atk : f.atk; if (k !== 'kick' && q.k === 'arc' && o.on) { const e = flash(cone(q.ang), flatM(foe(u) ? 0xff5a6e : 0xffffff, 0.5), o.m.position.x, o.m.position.z, q.range * (k === 'sup' ? 1 : 1), 0.2); e.rotation.y = Math.PI / 2 - Ta(a); e.userData.own = 1; } },
    h: ([, id, n, by]) => { const o = G.u.get(id); o.hit = 1; num(id, n); if (o.on) dot(o.m.position.x, 0.8, o.m.position.z, 0xffffff, 3, 2.5, 0.08, 0.25); if (id === G.you) { sfx('hurt'); G.shake = 0.25; } else if (by === G.you) sfx('hit'); }, H: ([, id, n]) => num(id, n, 1),
    k: ([, id, by, x, y]) => { const o = G.u.get(id), b = by >= 0 && G.u.get(by); dot(Tx(x), 0.8, Ty(y), col(id), 18, 5, 0.17, 0.7); const e = h('p', null, b ? [h('b', { class: b.team === G.team ? 'us' : 'them' }, b.nick), ' 💥 '] : '☁️ ', h('b', { class: o.team === G.team ? 'us' : 'them' }, o.nick)); G.ui.feed.append(e); while (G.ui.feed.children.length > 4) G.ui.feed.firstChild.remove(); setTimeout(() => e.remove(), 4000); if (by === G.you) { say('💥 팡!', 900); sfx('good'); } if (id === G.you) sfx('lose'); },
    B: ([, x, y, r]) => { const X = Tx(x), Z = Ty(y); flash(G.ringG, flatM(0xffe48f, 0.9), X, Z, r, 0.7, 1); if (!sprite('reze_ult', X, Z, r)) { flash(G.disc, flatM(0xff8a3c, 0.55), X, Z, r, 0.55, 1); dot(X, 0.8, Z, 0xff8a3c, 26, 8, 0.24, 0.8); dot(X, 0.8, Z, 0xfff0cf, 18, 6, 0.2, 0.9); } sfx('boom'); if (G.mp && Math.hypot(x - G.mp.x, y - G.mp.y) < 8) G.shake = 0.5; },
    n: ([, id, x, y]) => { const o = G.u.get(id); o.x = o.tx = x; o.y = o.ty = y; flash(G.ringG, flatM(0xffffff, 0.7), Tx(x), Ty(y), 1.6, 0.5, 1); if (id === G.you) { G.mp = { x, y }; G.hist.clear(); } },
    j: ([, id, x, y, t]) => { const o = G.u.get(id); o.jump = { a: [o.x, o.y], b: [x, y], t: 0, T: Math.max(0.12, t) }; },
    o: ([, id, r]) => { const o = G.u.get(id); if (o.on) flash(G.ringG, flatM(foe(id) ? 0xff5a6e : 0x7dffb0, 0.7), o.m.position.x, o.m.position.z, r, 0.5, 1); }, O: ([, id, t, r]) => { const o = G.u.get(id); o.spinT = t; o.spinR = r; },
    w: ([, x, y]) => { const i = y * G.W + x, c = G.g[y][x]; G.g[y][x] = '.'; const Z = new THREE.Matrix4().makeScale(0, 0, 0); for (const im of [G.walls, G.bush]) { const k = im && im.userData.map.get(i); if (k) { k.forEach((q) => im.setMatrixAt(q, Z)); im.instanceMatrix.needsUpdate = true; if (im === G.bush) im.userData.map.delete(i); } } const b = G.crates.get(i); if (b) { G.scene.remove(b); G.crates.delete(i); } dot(Tx(x + 0.5), 0.5, Ty(y + 0.5), c === '"' ? 0x6fcf7a : c === 'x' ? 0xc98bff : 0xe0c9a8, 6, 3, 0.15, 0.5); },
    b: ([, i, p]) => { const b = G.crates.get(i); if (b) { b.userData.hit = 1; b.scale.setScalar(0.75 + p / 100 * 0.25); } },
    i: ([, id, k, x, y]) => item(id, k, x, y), g: ([, id, u]) => { const m = G.items.get(id); if (!m) return; G.scene.remove(m); G.items.delete(id); dot(m.position.x, 0.6, m.position.z, m.material.color, 5, 2, 0.1, 0.3); if (u === G.you) sfx('get'); },
    t: ([, id, u, x, y, mx]) => { const f = BY[G.u.get(u).f], c = foe(u) ? 0xff5a6e : 0x4b9bff, m = new THREE.Group(), add = (g2, co, y2, a, b, c2) => { const q = new THREE.Mesh(g2, mat(co)); q.position.y = y2; q.scale.set(a, b, c2); q.castShadow = true; m.add(q); }; add(geo.v, c, 0.25, 0.42, 0.45, 0.42); if (f.id === 'cotton') { add(geo.s, 0xffb8dc, 0.8, 0.42, 0.36, 0.42); add(geo.s, 0xffd6ec, 1.1, 0.24, 0.22, 0.24); } else { add(geo.b, 0x5b7bd6, 0.65, 0.5, 0.35, 0.8); add(geo.b, 0x7f9df0, 0.95, 0.5, 0.2, 0.85); } m.position.set(Tx(x), 0, Ty(y)); G.scene.add(m); const bar = h('u'), el2 = h('div', { class: 'pop-tag ' + (foe(u) ? 'foe' : 'ally') }, h('div', { class: 'hp' }, bar)); bar.style.width = '100%'; G.ui.over.append(el2); G.turs.set(id, { m, el: el2, bar, max: mx }); },
    T: ([, id, hp]) => { const o = G.turs.get(id); if (!o) return; if (hp > 0) { o.bar.style.width = hp / o.max * 100 + '%'; return; } dot(o.m.position.x, 0.6, o.m.position.z, 0xc9d2dc, 8, 3, 0.13, 0.4); G.scene.remove(o.m); o.el.remove(); G.turs.delete(id); },
    z: ([, x, y, x2, y2]) => { for (let k = 0; k <= 8; k++) dot(Tx(lerp(x, x2, k / 8)), 0.8, Ty(lerp(y, y2, k / 8)), 0xffe35c, 1, 0.5, 0.1, 0.25); }, S: ([, t]) => { G.safes[t].userData.hit = 1; },
    G: ([, t]) => { say(t === G.team ? '⚽ 골!!' : '상대가 골을 넣었어요', 2200); sfx(t === G.team ? 'win' : 'lose'); dot(G.bt ? Tx(G.bt[0]) : G.W / 2, 1, G.bt ? Ty(G.bt[1]) : 0, 0xffd23f, 30, 7, 0.16, 1); }, e: () => { say('경기 끝!', 1500); }
  };
  const cones = new Map(); function cone(ang) { if (!cones.has(ang)) { const n = 24, p = [0, 0, 0], ix = []; for (let k = 0; k <= n; k++) { const a = (k / n - 0.5) * ang * Math.PI / 180; p.push(Math.sin(a), 0, Math.cos(a)); if (k) ix.push(0, k, k + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); cones.set(ang, g); } return cones.get(ang); }

  // ----- 조작 -----
  function input() {
    const cv = G.gl.domElement, K = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
    listen(window, 'keydown', (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; wake(); if (K[e.code]) { G.keys[K[e.code]] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); shoot(true); } if (e.code === 'KeyQ') fire(0, 0, false, true); }); listen(window, 'keyup', (e) => { if (K[e.code]) G.keys[K[e.code]] = false; }); listen(window, 'blur', () => { G.keys = {}; G.down = false; });
    const g = G; g.sender = setInterval(() => { if (G !== g || g.done) return; const [x, y] = g.mv, s = g.flip ? -1 : 1; g.n++; if (g.mp) { g.hist.set(g.n, { x: g.mp.x, y: g.mp.y }); if (g.hist.size > 60) g.hist.delete(g.hist.keys().next().value); } tx({ a: 'in', x: +(x * s).toFixed(2), y: +(y * s).toFixed(2), n: g.n }); if (S.ws !== g.sock && S.ws && S.ws.readyState === 1) { g.sock = S.ws; tx({ a: 'hi' }); } }, 50);
    if (!isTouch()) { G.ms = [0, 0]; const pt = (e) => { const b = cv.getBoundingClientRect(); G.ms = [(e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2]; }; listen(cv, 'mousemove', pt); listen(cv, 'mousedown', (e) => { wake(); pt(e); if (e.button === 2) shoot(true); else { G.down = true; shoot(false); } }); listen(window, 'mouseup', () => { G.down = false; }); return; }
    // 화면 스틱: 왼쪽은 어디든 눌러 걷기, 오른쪽은 끌어서 겨누고 놓으면 쏴요. 톡 누르면 자동 조준
    const base = h('div', { class: 'pop-st mv' }, h('i')); G.wrap.append(base); let id = null, ox = 0, oy = 0;
    listen(cv, 'pointerdown', (e) => { wake(); if (id != null || e.clientX > innerWidth * 0.55) return; id = e.pointerId; ox = e.clientX; oy = e.clientY; base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.style.bottom = 'auto'; base.classList.add('on'); });
    listen(window, 'pointermove', (e) => { if (e.pointerId !== id) return; let x = (e.clientX - ox) / 46, y = (e.clientY - oy) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } G.mv = l < 0.18 ? [0, 0] : [x / Math.max(0.01, Math.hypot(x, y)), y / Math.max(0.01, Math.hypot(x, y))]; base.firstChild.style.transform = `translate(${x * 36}px,${y * 36}px)`; });
    const up = (e) => { if (e.pointerId !== id) return; id = null; G.mv = [0, 0]; base.firstChild.style.transform = ''; base.classList.remove('on'); base.removeAttribute('style'); }; listen(window, 'pointerup', up); listen(window, 'pointercancel', up);
    const stick = (cls, sup, lab) => { const k = h('i', null, lab), b = h('div', { class: 'pop-st ' + cls }, sup ? h('div', { class: 'ring' }) : null, k); let pid = null, cx = 0, cy = 0, x = 0, y = 0; b.addEventListener('pointerdown', (e) => { e.preventDefault(); wake(); pid = e.pointerId; b.setPointerCapture(pid); const r = b.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; x = y = 0; }); b.addEventListener('pointermove', (e) => { if (e.pointerId !== pid) return; x = (e.clientX - cx) / 52; y = (e.clientY - cy) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } k.style.transform = `translate(${x * 40}px,${y * 40}px)`; G.aim = l > 0.28 ? { x, y, sup } : null; }); const end = (ok) => (e) => { if (e.pointerId !== pid) return; pid = null; k.style.transform = ''; const a = G.aim; G.aim = null; if (!ok || !G) return; if (Math.hypot(x, y) > 0.28 && a) { const R = range(sup); fire(x * R, y * R, sup, false); } else fire(0, 0, sup, true); }; b.addEventListener('pointerup', end(true)); b.addEventListener('pointercancel', end(false)); return b; };
    const sb = stick('sp', true, '필살'); G.ui.sup = sb.firstChild; G.ui.supB = sb; G.wrap.append(stick('at', false, '공격'), sb);
  }
  const morphed = () => !!(G.u.get(G.you).fl & 512), atkOf = () => (morphed() ? G.f.sup.atk : G.f.atk);
  const range = (sup) => { const a = sup ? G.f.sup : atkOf(); return (a.range || a.r || 4) * (sup ? 1 : G.st.rng); };
  function cursor() { const r = (G.ray = G.ray || new THREE.Raycaster()); r.setFromCamera({ x: G.ms[0], y: G.ms[1] }, G.cam); const o = r.ray.origin, d = r.ray.direction, t = (0.5 - o.y) / d.y, m = G.u.get(G.you).m.position; return [o.x + d.x * t - m.x, o.z + d.z * t - m.z]; }
  function shoot(sup) { if (isTouch() || !G.ms) return fire(0, 0, sup, true); const [x, y] = cursor(); fire(x, y, sup, false); }
  function fire(x, y, sup, q) { if (!G || G.done || G.dead) return; if (sup && G.sup < 1) return; const s = G.flip ? -1 : 1; tx({ a: 'f', x: +(x * s).toFixed(2), y: +(y * s).toFixed(2), s: sup ? 1 : 0, q: q ? 1 : 0 }); }

  // ----- 소리 -----
  let au = null; function audio() { if (CFG.mute || au) return; try { au = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* 소리 없이 */ } } function wake() { if (au && au.state === 'suspended') au.resume(); }
  function sfx(k) { if (CFG.mute) return; audio(); if (!au || au.state !== 'running') return; const N = { shot: [[620, 0.05, 260]], sup: [[260, 0.12, 700], [700, 0.14, 300]], hit: [[880, 0.04, 660]], hurt: [[200, 0.09, 110]], good: [[523, 0.07], [784, 0.12]], get: [[988, 0.05], [1319, 0.08]], tick: [[440, 0.08]], win: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]], lose: [[330, 0.14], [247, 0.22]], boom: [[150, 0.18, 50]] }[k]; let t = au.currentTime; for (const [f, d, to] of N) { const o = au.createOscillator(), g = au.createGain(); o.type = k === 'boom' || k === 'hurt' ? 'square' : 'triangle'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.05); o.connect(g); g.connect(au.destination); o.start(t); o.stop(t + d + 0.07); t += d; } }

  // ----- 매 프레임 -----
  function frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - G.last) / 1000); G.last = now; const s = G.flip ? -1 : 1, my = G.u.get(G.you);
    if (!isTouch()) { const k = G.keys, x = (k.r ? 1 : 0) - (k.l ? 1 : 0), y = (k.d ? 1 : 0) - (k.u ? 1 : 0), l = Math.hypot(x, y) || 1; G.mv = [x / l, y / l]; if (G.down && now - (G.dT || 0) > 180 && G.ammo >= 1) { G.dT = now; shoot(false); } }
    if (G.mp && my.on) { if (G.force) { G.mp.x = lerp(G.mp.x, my.tx, 1 - Math.exp(-dt * 16)); G.mp.y = lerp(G.mp.y, my.ty, 1 - Math.exp(-dt * 16)); } else if (!G.cnt && G.t > 0 && !G.done) P.move(G.g, G.mp, G.mv[0] * s * G.v * dt, G.mv[1] * s * G.v * dt); }
    for (const o of G.u.values()) {
      const ox = o.x, oy = o.y, me2 = o === my; if (me2 && G.mp) { o.x = G.mp.x; o.y = G.mp.y; } else { const k = 1 - Math.exp(-dt * 13); if (Math.hypot(o.tx - o.x, o.ty - o.y) > 4) { o.x = o.tx; o.y = o.ty; } o.x = lerp(o.x, o.tx, k); o.y = lerp(o.y, o.ty, k); }
      let y = 0; if (o.jump) { const j = o.jump; j.t += dt; const q = Math.min(1, j.t / j.T); o.x = lerp(j.a[0], j.b[0], q); o.y = lerp(j.a[1], j.b[1], q); y = Math.sin(q * Math.PI) * (j.T > 0.3 ? 2.6 : 0.6); if (q >= 1) { o.jump = null; if (me2) { G.mp = { x: j.b[0], y: j.b[1] }; G.hist.clear(); } if (j.T > 0.3) sfx('boom'); } }
      o.m.visible = o.on; o.el.style.display = o.on ? '' : 'none'; if (!o.on) continue;
      let ta = o.ta; if (me2 && now - (o.atkAt || 0) > 350 && Math.hypot(...G.mv) > 0.1) ta = Math.atan2(G.mv[1] * s, G.mv[0] * s); if (o.atk === 1) { o.atkAt = now; } o.a += Math.atan2(Math.sin(ta - o.a), Math.cos(ta - o.a)) * (1 - Math.exp(-dt * 16));
      const v = Math.hypot(o.x - ox, o.y - oy) / Math.max(dt, 0.001); o.ph += Math.min(v, 5) * dt * 3.4; o.atk = Math.max(0, o.atk - dt * 5); o.hit = Math.max(0, o.hit - dt * 6); const mo = !!(o.alt && o.fl & 512), D = (mo ? o.alt : o.m).userData; if (o.alt && o.mo !== mo) { o.mo = mo; o.alt.visible = mo; const b = o.m.userData; for (const q of [b.inner, ...b.feet, ...b.hands]) q.visible = !mo; if (o === my) { G.moEnd = mo ? G.t + 10 : 0; G.moN = 0; } } if (mo && o === my) { const n = Math.ceil(G.moEnd - G.t); if (n !== G.moN && n > 0) { G.moN = n; say(`💣 변신 ${n}초`, 1050); } } const w = Math.min(1, v / 2);
      o.m.position.set(Tx(o.x), y, Ty(o.y)); if (o.spinT > 0) { o.spinT -= dt; o.a += dt * 18; if (Math.random() < 0.5) dot(o.m.position.x + Math.cos(o.a) * 1.8, 0.5, o.m.position.z + Math.sin(o.a) * 1.8, 0xe8fbff, 1, 0.5, 0.1, 0.25); } o.m.rotation.y = Math.PI / 2 - Ta(o.a);
      D.inner.position.y = Math.abs(Math.sin(o.ph)) * 0.09 * w; D.inner.rotation.set(-o.atk * 0.25 + w * 0.1, 0, Math.sin(o.ph) * 0.07 * w); const q = 1 + o.hit * 0.14; D.inner.scale.set(q, 2 - q + Math.sin(now / 420 + o.id) * 0.015, q); D.feet.forEach((f, i) => { f.position.z = 0.04 + Math.sin(o.ph + i * Math.PI) * 0.2 * w; f.position.y = 0.1 + Math.max(0, Math.cos(o.ph + i * Math.PI)) * 0.1 * w; }); D.hands.forEach((f, i) => { f.position.z = 0.16 + (i ? o.atk * 0.45 : 0) - Math.sin(o.ph + i * Math.PI) * 0.16 * w; });
      o.aur.visible = !!o.su || !!(o.fl & 4); const hid = (o.fl & 1) || ((o.fl & 128) && o.team === G.team); if (o.hid !== !!hid) { o.hid = !!hid; o.el.classList.toggle('hid', !!hid); } if (o.fl & 32 && Math.random() < 0.2) dot(o.m.position.x, 1, o.m.position.z, 0xff6a3c, 1, 1, 0.1, 0.4); if (o.fl & 8 && Math.random() < 0.2) dot(o.m.position.x, 1.7, o.m.position.z, 0xffe35c, 1, 1, 0.09, 0.4); if (o.fl & 2) o.m.visible = now % 200 < 140;
      const [x2, y2] = screen(o.m.position.x, 2.3 + y, o.m.position.z); o.el.style.transform = `translate(${x2.toFixed(1)}px,${y2.toFixed(1)}px) translate(-50%,-100%)`; if (o.emoT && now > o.emoT) { o.emoT = 0; fill(o.emo); } if (o.am) [...o.am.children].forEach((e, i) => { const f = clamp(G.ammo - i, 0, 1); e.style.setProperty('--f', f * 100 + '%'); e.classList.toggle('ok', f >= 1); });
    }
    // 카메라
    const F2 = my.on ? my.m.position : G.camT || my.m.position, port = G.vh > G.vw, dist = port ? 23 : 17.5, wx = port ? 4.2 : 7.5, cx = G.W > 30 ? clamp(F2.x, wx, G.W - wx) : port ? clamp(F2.x, 5, G.W - 5) : lerp(F2.x, G.W / 2, 0.35), cz = clamp(F2.z, 4, G.H - 3); if (!G.camT || Math.hypot(G.camT.x - cx, G.camT.z - cz) > 9) G.camT = new THREE.Vector3(cx, 0, cz); const kc = 1 - Math.exp(-dt * 9); G.camT.x = lerp(G.camT.x, cx, kc); G.camT.z = lerp(G.camT.z, cz, kc); G.shake = Math.max(0, (G.shake || 0) - dt); const q = G.shake * 0.5; G.cam.position.set(G.camT.x + (Math.random() - 0.5) * q, dist * 0.78, G.camT.z + dist * 0.62 - 0.9); G.cam.lookAt(G.camT.x, 0, G.camT.z - 0.9); if (G.sun.castShadow) { G.sun.position.set(G.camT.x - 5, 14, G.camT.z + 6); G.sun.target.position.copy(G.camT); } G.cam.updateMatrixWorld();
    // 풀숲: 내 둘레는 낮춰서 보여 줘요
    if (G.bush && my.on) { const bx = Math.floor(my.x), by = Math.floor(my.y), k = by * G.W + bx; if (k !== G.bk) { G.bk = k; const inn = G.g[by] && G.g[by][bx] === '"', m = new THREE.Matrix4(), p = new THREE.Vector3(), r = new THREE.Quaternion(), sc = new THREE.Vector3(); for (const [i, ks] of G.bush.userData.map) { const near = inn && Math.hypot(i % G.W - bx, Math.floor(i / G.W) - by) < 2.3, was = G.bush.userData.lowS || (G.bush.userData.lowS = new Set()); if (near === was.has(i)) continue; near ? was.add(i) : was.delete(i); for (const j of ks) { G.bush.getMatrixAt(j, m); m.decompose(p, r, sc); const f = near ? 0.35 : 1 / 0.35; sc.y *= f; p.y *= f; G.bush.setMatrixAt(j, m.compose(p, r, sc)); } } G.bush.instanceMatrix.needsUpdate = true; } }
    for (const [id, o] of G.shots) { o.l -= dt; if (o.l < 0) { G.scene.remove(o.m); G.shots.delete(id); continue; } o.m.position.x += o.vx * dt; o.m.position.z += o.vz * dt; if (o.spin) o.m.rotation.y += dt * 20; else if (o.k === 'book') o.m.rotation.set(Math.PI / 2, 0, -Math.atan2(o.vx, o.vz), 'XYZ'); else o.m.rotation.y = Math.atan2(o.vx, o.vz); }
    G.lobs = G.lobs.filter((o) => { o.t += dt; const q = o.t / o.T; if (q >= 1) { G.scene.remove(o.m, o.g); if (!o.k || !sprite(o.k, o.b[0], o.b[1], o.r)) { dot(o.b[0], 0.4, o.b[1], o.c, 12, 4.5, 0.16, 0.45); flash(G.disc, flatM(o.c, 0.45), o.b[0], o.b[1], o.r, 0.25); } if (G.mp && Math.hypot(o.b[0] - my.m.position.x, o.b[1] - my.m.position.z) < 9) sfx('boom'); return false; } o.m.position.set(lerp(o.a[0], o.b[0], q), 0.7 + Math.sin(q * Math.PI) * 3.4, lerp(o.a[1], o.b[1], q)); o.m.rotation.x += dt * 9; return true; });
    G.areas = G.areas.filter((o) => { o.l -= dt; if (o.l <= 0) { G.scene.remove(o.m); return false; } return true; }); G.fx = G.fx.filter((o) => { o.l -= dt; if (o.l <= 0) { G.scene.remove(o.o); return false; } if (o.grow) o.o.scale.setScalar(o.r * (1 - (o.l / o.m) ** 2)); return true; });
    for (const m of G.items.values()) { m.rotation.y += dt * 2.4; m.position.y = 0.5 + Math.sin(now / 300 + m.position.x) * 0.08; } for (const m of [...G.crates.values(), ...(G.safes || [])]) if (m.userData.hit > 0) { m.userData.hit -= dt * 5; m.rotation.z = Math.sin(now / 25) * 0.06 * Math.max(0, m.userData.hit); }
    if (G.ball && G.bt) { const p = G.ball.position, x = Tx(G.bt[0]), z = Ty(G.bt[1]), k = 1 - Math.exp(-dt * 15), far = Math.hypot(p.x - x, p.z - z) > 6; const px = p.x, pz = p.z; p.x = far ? x : lerp(p.x, x, k); p.z = far ? z : lerp(p.z, z, k); G.ball.rotation.x += (p.z - pz) * 3; G.ball.rotation.z -= (p.x - px) * 3; }
    { const m = new THREE.Matrix4(); G.dotA.forEach((o, i) => { if (o.l <= -1) return; o.l -= dt; if (o.l <= 0) { o.l = -1; m.makeScale(0, 0, 0); } else { o.vy -= 9 * dt; o.x += o.vx * dt; o.y = Math.max(0.05, o.y + o.vy * dt); o.z += o.vz * dt; const r = o.r * Math.min(1, o.l / o.m * 1.6); m.makeScale(r, r, r).setPosition(o.x, o.y, o.z); } G.dots.setMatrixAt(i, m); }); G.dots.instanceMatrix.needsUpdate = true; }
    for (const o of G.turs.values()) { const [x, y] = screen(o.m.position.x, 1.5, o.m.position.z); o.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; }
    stepSprites(now); aimView(my); G.ui.sup.style.setProperty('--p', G.sup * 360 + 'deg'); (G.ui.supB || G.ui.sup.parentElement).classList.toggle('ok', G.sup >= 1); G.gl.render(G.scene, G.cam);
  }
  function aimView(my) { // 겨누는 곳 미리 보기
    const A = G.aims; for (const m of Object.values(A)) m.visible = false; if (!my.on || G.done) return; let x, y, sup = false; if (G.aim) { const R = range(G.aim.sup); x = G.aim.x * R; y = G.aim.y * R; sup = G.aim.sup; } else if (G.ms && !isTouch()) { [x, y] = cursor(); } else return;
    const a = sup ? G.f.sup : atkOf(), R = range(sup), l = Math.hypot(x, y) || 1, mt = sup ? G.aimS : G.aimM; G.aimG.position.set(my.m.position.x, 0.06, my.m.position.z); const an = Math.atan2(x, y), show = (m) => { m.visible = true; m.material = mt; return m; }; mt.opacity = G.aim ? 0.42 : 0.2;
    if (a.k === 'lob' || a.k === 'jump') { const q = Math.min(l, R), m = show(A.circ); m.scale.setScalar(a.n > 1 ? (a.wide || 2.1) + a.r * 0.6 : a.r); m.position.set(x / l * q, 0, y / l * q); } else if (a.k === 'arc' || (a.k === 'shot' && a.n > 1 && a.spread > 12)) { const m = show(A.cone); m.geometry = cone(a.ang || Math.min(360, a.spread + 8)); m.scale.setScalar(R); m.rotation.y = an; } else if (a.k === 'shot' || a.k === 'dash') { const m = show(A.line); m.scale.set(Math.max(0.35, (a.r || 0.2) * 2), 1, R); m.rotation.y = an; } else { const m = show(A.circ); m.scale.setScalar(a.r || 1); m.position.set(0, 0, 0); }
  }

  // ----- 결과 -----
  function result(d) {
    const M = MODES[d.mode], win = d.res > 0, T = M.surv ? `${d.rank}등!` : d.res > 0 ? '이겼어요!' : d.res ? '졌어요' : '비겼어요', ps = [...G.u.values()]; sfx(win ? 'win' : 'lose');
    const row = (p) => { const s = d.st.find((q) => q.id === p.id); return h('p', { class: p.id === G.you ? 'me' : '' }, pic(p.f), h('b', null, (p.id === d.best ? '🌟 ' : '') + p.nick), h('i', null, `팡 ${s.k} · 쓰러짐 ${s.d} · 피해 ${s.n.toLocaleString()}`)); }, us = ps.filter((p) => p.team === d.team), them = ps.filter((p) => p.team !== d.team).sort((a, b) => d.st[b.id].k - d.st[a.id].k).slice(0, M.surv ? 3 : 3);
    const back = (again) => { stop(); tab = 'home'; draw(); if (again && !room) tx({ a: 'q', mode, f: me.sel }); };
    G.wrap.append(h('div', { class: 'pop-res ' + (win ? 'win' : 'lose') }, h('div', { class: 'pop-win' }, h('h2', null, T), h('p', { class: 'pop-how' }, `${M.ic} ${M.name}`),
      d.vs ? h('p', { class: 'pop-how' }, '친선 경기라 트로피는 그대로예요') : h('div', { class: 'pop-rew' }, h('span', null, '🏆 ', h('b', null, (d.tr > 0 ? '+' : '') + d.tr)), h('span', null, '🎟️ 토큰 ', h('b', null, '+' + d.tok)), h('span', null, '🪙 ', h('b', null, '+' + d.coins)), d.star > 0 && h('span', null, '⭐ 첫 승리 별 토큰!'), d.box > 0 && h('span', null, `📦 팡 상자 ${d.box}개!`), d.big > 0 && h('span', null, `🎁 큰 상자 ${d.big}개!`)),
      d.idle && h('p', { class: 'pop-how' }, '거의 움직이지 않아서 보상이 없어요. 다음엔 같이 싸워 봐요!'),
      h('div', { class: 'pop-rows' }, us.map(row), h('hr'), them.map(row)), h('div', { class: 'pop-rb' }, h('button', { type: 'button', class: 'pop-sub', onclick: () => back(false) }, room ? '방으로' : '처음으로'), !room && h('button', { type: 'button', class: 'pop-start', onclick: () => back(true) }, '한 판 더')))));
  }
  return { open, close, on, debug: () => ({ G, me, room, wait }) };
})();
