/* 디톡 레이서 로비의 3D 장면 — 하늘·디톡 서킷·관중석·도시와, 카트 옆에 서 있는 도깨비 레이서.
   모두 코드로 만든 디톡 것이에요 (카트만 kart.glb). create()가 돌려주는 것으로 kart-lobby.js가 움직여요. */
import { mergeGeometries } from '/vendor/three/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from '/vendor/three/jsm/geometries/RoundedBoxGeometry.js';

const rnd = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const lerp = (a, b, t) => a + (b - a) * t;

export function create(THREE, canvas, { low }) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.debug.checkShaderErrors = false;
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.0; gl.outputColorSpace = THREE.SRGBColorSpace;
  gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 1 : 1.75));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1.6, 0.1, 1200), R = rnd(77), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  scene.fog = new THREE.Fog(0xbfe3ff, 60, 460);
  const trash = [], keep = (o) => { trash.push(o); return o; };
  const tex = (w, hh, draw, rep, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d'), w, hh); const t = keep(new THREE.CanvasTexture(c)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };

  // ----- 하늘 -----
  const sunD = V3(-0.45, 0.72, 0.55).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sunD } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 s;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 c=mix(vec3(.62,.86,1.),vec3(.16,.5,.95),pow(h,.55));c=mix(vec3(.93,.96,1.),c,smoothstep(-.02,.2,n.y));c+=vec3(1.,.85,.55)*pow(max(dot(n,s),0.),24.)*.35;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` }));
  scene.add(sky);
  const cloudT = [0, 1, 2].map((k) => tex(512, 256, (c, w, hh) => {
    const r = rnd(9 + k * 31), blobs = [];
    for (let i = 0; i < 26; i++) { const u = r(), x = w * (0.14 + u * 0.72), top = Math.sin(u * Math.PI); blobs.push([x, hh * (0.72 - r() * 0.42 * top), hh * (0.09 + r() * 0.15 * (0.4 + top))]); }
    blobs.sort((a, b) => a[1] - b[1]);
    for (const [x, y, q] of blobs) { const g = c.createRadialGradient(x - q * 0.25, y - q * 0.45, q * 0.1, x, y, q); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.62, 'rgba(248,251,255,.96)'); g.addColorStop(0.86, 'rgba(206,224,248,.55)'); g.addColorStop(1, 'rgba(190,212,245,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
  }));
  const clouds = [];
  for (const [x, y, z, s, k] of [[-210, 92, -430, 190, 0], [70, 120, -470, 230, 1], [250, 80, -420, 170, 2], [-60, 66, -500, 150, 2], [150, 58, -520, 130, 0], [-330, 60, -420, 150, 1]]) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudT[k], transparent: true, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.set(s, s / 2, 1); scene.add(m); clouds.push(m); }

  // ----- 빛 -----
  scene.add(new THREE.HemisphereLight(0xeaf5ff, 0xa9a59a, 0.95));
  const sun = new THREE.DirectionalLight(0xfff1d8, 2.9); sun.position.copy(sunD).multiplyScalar(40); sun.castShadow = true; sun.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 5, far: 80 }); scene.add(sun, sun.target);
  { // 반사에 쓰는 환경: 하늘 + 땅 + 밝은 판 두 장
    const e = new THREE.Scene(), pm = new THREE.PMREMGenerator(gl); e.add(sky.clone());
    const g = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: 0x59606c })); g.rotation.x = -Math.PI / 2; g.position.y = -2; e.add(g);
    for (const [x, y, z, w] of [[-14, 16, 16, 12], [18, 10, 10, 8]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5), side: THREE.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); e.add(p); }
    const rt = pm.fromScene(e, 0.02, 0.1, 1000); scene.environment = rt.texture; scene.environmentIntensity = 0.62; keep(rt); pm.dispose();
  }

  // ----- 안 움직이는 것은 재질별로 하나로 합쳐요 -----
  const bins = new Map(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const put = (g, mat, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); g.applyMatrix4(M4.compose(V3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), V3(sx, sy, sz))); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(g); };
  const flush = () => { for (const [mat, gs] of bins) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.receiveShadow = !!mat.userData.rs; scene.add(m); for (const g of gs) g.dispose(); } bins.clear(); };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });
  const rbox = (w, hh, d, r = 0.2) => new RoundedBoxGeometry(w, hh, d, 3, Math.min(r, w / 2.01, hh / 2.01, d / 2.01));

  // ----- 길 -----
  const mid = (d) => (d < 18 ? 0 : -0.0030 * (d - 18) ** 2), W = 8.6; // d: 카메라에서 멀어지는 거리
  const strip = (a, b, ya, yb, mat, vs, d0 = -14, d1 = 210) => {
    const p = [], uv = [], ix = [], n = 130;
    for (let i = 0; i <= n; i++) { const d = lerp(d0, d1, (i / n) ** 1.5), x = mid(d), t = (mid(d + 0.5) - mid(d - 0.5)), l = Math.hypot(1, t), nx = 1 / l, nz = t / l; for (const [o, y, u] of [[a, ya, 0], [b, yb, 1]]) { p.push(x + nx * o, y, -d + nz * o); uv.push(u, d / vs); } if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
  };
  const grain = (c, w, hh, n, f) => { for (let i = 0; i < n; i++) { c.fillStyle = f(); const q = 1 + R() * 2; c.fillRect(R() * w, R() * hh, q, q); } };
  const roadT = tex(1024, 1024, (c, w, hh) => {
    c.fillStyle = '#565a66'; c.fillRect(0, 0, w, hh); grain(c, w, hh, 26000, () => (R() < 0.5 ? `rgba(255,255,255,${R() * 0.09})` : `rgba(0,0,0,${R() * 0.16})`));
    for (const x of [0.3, 0.42, 0.6, 0.71]) { const g = c.createLinearGradient(w * x - 34, 0, w * x + 34, 0); g.addColorStop(0, 'rgba(20,22,30,0)'); g.addColorStop(0.5, 'rgba(20,22,30,.2)'); g.addColorStop(1, 'rgba(20,22,30,0)'); c.fillStyle = g; c.fillRect(w * x - 34, 0, 68, hh); }
    c.fillStyle = '#f4f6fb'; c.fillRect(22, 0, 16, hh); c.fillRect(w - 38, 0, 16, hh);
  }, true);
  strip(-W, W, 0, 0, std(0xffffff, { map: roadT, roughness: 0.88 }), 17);
  const curbT = tex(64, 256, (c, w, hh) => { c.fillStyle = '#f7f8fb'; c.fillRect(0, 0, w, hh); c.fillStyle = '#e8433f'; c.fillRect(0, 0, w, hh / 2); grain(c, w, hh, 700, () => `rgba(40,40,60,${R() * 0.1})`); }, true), curbM = std(0xffffff, { map: curbT, roughness: 0.5, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { strip(s < 0 ? -W - 1.1 : W, s < 0 ? -W : W + 1.1, s < 0 ? 0.2 : 0.02, s < 0 ? 0.02 : 0.2, curbM, 3.2); strip(s < 0 ? -W - 1.1 : W + 1.1, s < 0 ? -W - 1.1 : W + 1.1, s < 0 ? 0 : 0.2, s < 0 ? 0.2 : 0, curbM, 3.2); }
  const grassT = tex(512, 512, (c, w, hh) => { c.fillStyle = '#5fbf45'; c.fillRect(0, 0, w, hh); for (let i = 0; i < 9000; i++) { const x = R() * w, y = R() * hh; c.strokeStyle = ['rgba(150,225,90,.5)', 'rgba(38,130,52,.45)', 'rgba(90,190,70,.6)'][i % 3]; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 5, y - 5 - R() * 8); c.stroke(); } }, true);
  const grassM = std(0xffffff, { map: grassT, roughness: 1, side: THREE.DoubleSide }); // 옆 잔디밭
  strip(-W - 120, -W - 1.05, 0.06, 0.06, grassM, 6).material.map.repeat.set(20, 1);
  strip(W + 1.05, W + 120, 0.06, 0.06, grassM, 6);
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1000), new THREE.MeshLambertMaterial({ color: 0x78c860 })); g.rotation.x = -Math.PI / 2; g.position.set(0, -0.4, -480); scene.add(g); }
  { // 출발선과 자리 표시
    const t = tex(512, 64, (c) => { for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#22252f' : '#f6f7fb'; c.fillRect(x * 16, y * 16, 16, 16); } }), l = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 1.2, 1.9), std(0xffffff, { map: t, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 })); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.012, -7.5); l.receiveShadow = true; scene.add(l);
    const gm = new THREE.MeshStandardMaterial({ color: 0xf4f6fb, roughness: 0.8, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
    for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * 3.6, z = -2.6 + Math.floor(i / 2) * 4.2; for (const [w, d, ox, oz] of [[3, 0.14, 0, 0], [0.14, 1.3, -1.43, 0.65], [0.14, 1.3, 1.43, 0.65]]) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); put(g, gm, x + ox, 0.014, z + oz); } }
    gm.userData.rs = true;
  }
  // 낮은 담 (왼쪽 파랑, 오른쪽 하양) — 디톡 말풍선 무늬
  const bubble = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r, r * 0.82, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - r * 0.75, y + r * 0.2); c.lineTo(x - r * 0.95, y + r * 1.15); c.lineTo(x - r * 0.05, y + r * 0.75); c.fill(); };
  const wallT = (bg, fg) => tex(1024, 128, (c, w, hh) => { c.fillStyle = bg; c.fillRect(0, 0, w, hh); c.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(i * 128, hh); c.lineTo(i * 128 + 60, 0); c.lineTo(i * 128 + 100, 0); c.lineTo(i * 128 + 40, hh); c.fill(); } bubble(c, 90, 58, 32, fg); c.fillStyle = fg; c.font = '900 italic 74px Pretendard, sans-serif'; c.textBaseline = 'middle'; c.fillText('DTALK RACER', 150, 68); bubble(c, 790, 58, 32, fg); c.fillText('GO!', 846, 68); }, true);
  const wL = std(0xffffff, { map: wallT('#3f6df2', '#ffffff'), roughness: 0.4, side: THREE.DoubleSide }), wR = std(0xffffff, { map: wallT('#f5f6ff', '#6b5bea'), roughness: 0.4, side: THREE.DoubleSide }), cap = std(0xffffff, { roughness: 0.35 });
  const wall = (off, mat, s) => { const p = [], uv = [], ix = [], n = 90; for (let i = 0; i <= n; i++) { const d = lerp(4, 150, (i / n) ** 1.3), x = mid(d) + off; for (const [y, v] of [[0, 0], [1.25, 1]]) { p.push(x, y, -d); uv.push((s * d) / 11, v); } if (i < n) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } if (i % 2 === 0 && i < n) { const d2 = lerp(4, 150, ((i + 2) / n) ** 1.3), x2 = mid(d2) + off; put(rbox(0.42, 0.22, Math.hypot(d2 - d, x2 - x) + 0.1, 0.1), cap, (x + x2) / 2, 1.3, -(d + d2) / 2, Math.atan2(x2 - x, -(d2 - d))); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, mat)); };
  wall(-W - 4.2, wL, 1); wall(W + 3.6, wR, -1);

  // ----- 왼쪽: 디톡 스쿨 피트와 말풍선 시계탑 -----
  const cream = std(0xfff3dc), orange = std(0xffa53d, { roughness: 0.45 }), violet = std(0x7a68f2, { roughness: 0.4 }), white = std(0xffffff, { roughness: 0.4 }), dark = std(0x2b3050, { roughness: 0.4 }), glass = std(0x7fd3ff, { roughness: 0.08, metalness: 0.35, emissive: 0x2a7fb8, emissiveIntensity: 0.25 }), teal = std(0x35d0c0, { roughness: 0.4 }), pink = std(0xff8fc4, { roughness: 0.45 }), yellow = std(0xffd23f, { roughness: 0.4 });
  const sign = (w, hh, draw, x, y, z, ry, glow = 0.35) => { const t = tex(1024, Math.round((1024 * hh) / w), draw), m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), std(0xffffff, { map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.4 })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  {
    const X = -21.5, Z = -34, a = 0.5, at = (x, y, z) => [X + Math.cos(a) * x + Math.sin(a) * z, y, Z - Math.sin(a) * x + Math.cos(a) * z], P = (g, m, x, y, z, ry = 0) => put(g, m, ...at(x, y, z), a + ry);
    P(rbox(15, 5, 8, 0.5), cream, 0, 2.5, 0); P(rbox(15.8, 0.8, 9, 0.35), orange, 0, 5.2, 0); P(rbox(11.5, 3.4, 6, 0.5), cream, -1, 7.2, -0.6); P(rbox(12.2, 0.7, 6.8, 0.3), violet, -1, 9.1, -0.6);
    for (let i = 0; i < 3; i++) { P(rbox(3.7, 3.3, 0.5, 0.3), white, -4.6 + i * 4.5, 1.9, 4); P(rbox(3.1, 2.9, 0.5, 0.2), dark, -4.6 + i * 4.5, 1.75, 4.1); for (let k = 0; k < 3; k++) P(rbox(2.8, 0.08, 0.1, 0.03), k === 1 ? yellow : teal, -4.6 + i * 4.5, 0.9 + k * 0.8, 4.38); }
    for (let i = 0; i < 5; i++) { P(rbox(1.7, 1.7, 0.4, 0.3), white, -5.4 + i * 2.2, 7.2, 2.4); P(rbox(1.35, 1.35, 0.4, 0.2), glass, -5.4 + i * 2.2, 7.2, 2.5); }
    const q = at(0, 4.35, 4.62); sign(9, 1.15, (c, w, hh) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#5b4be0'); g.addColorStop(1, '#3f8bf5'); c.fillStyle = g; c.fillRect(0, 0, w, hh); bubble(c, 100, hh * 0.42, 38, '#fff'); c.fillStyle = '#fff'; c.font = '900 88px Pretendard, sans-serif'; c.textBaseline = 'middle'; c.fillText('디톡 스쿨 피트', 190, hh / 2 + 6); }, q[0], q[1], q[2], a);
    // 말풍선 시계탑
    const tx = -21, tz = -66; put(new THREE.CylinderGeometry(1.25, 1.7, 11, 24), white, tx, 5.5, tz); for (const y of [2.6, 5.2, 7.8]) put(new THREE.TorusGeometry(1.52 - y * 0.03, 0.16, 8, 28), y === 5.2 ? yellow : violet, tx, y, tz, 0, 1, 1, 1, Math.PI / 2);
    put(new THREE.SphereGeometry(3, 32, 24), violet, tx, 13.2, tz, 0, 1.08, 0.88, 0.62); put(new THREE.ConeGeometry(0.95, 2.4, 20), violet, tx - 1.7, 10.7, tz, 0, 1, 1, 0.7, 0, 2.7);
    const f = sign(4.2, 4.2, (c, w) => { c.fillStyle = '#7a68f2'; c.fillRect(0, 0, w, w); c.beginPath(); c.arc(512, 512, 470, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 36; c.strokeStyle = '#ffd23f'; c.stroke(); c.fillStyle = '#2b3050'; for (let i = 0; i < 12; i++) { const r = (i / 12) * Math.PI * 2; c.save(); c.translate(512 + Math.sin(r) * 385, 512 - Math.cos(r) * 385); c.rotate(r); c.fillRect(-12, -34, 24, 68); c.restore(); } const D = new Date(), H = (r, l, w2, col) => { c.save(); c.translate(512, 512); c.rotate(r); c.fillStyle = col; c.beginPath(); c.roundRect(-w2 / 2, -l, w2, l + 40, w2 / 2); c.fill(); c.restore(); }; H(((D.getHours() % 12) + D.getMinutes() / 60) / 12 * Math.PI * 2, 220, 40, '#2b3050'); H(D.getMinutes() / 60 * Math.PI * 2, 330, 28, '#f0424b'); c.beginPath(); c.arc(512, 512, 30, 0, 7); c.fillStyle = '#2b3050'; c.fill(); }, tx, 13.2, tz + 1.95, 0, 0.3); f.geometry.dispose(); f.geometry = new THREE.CircleGeometry(1.95, 40);
  }
  // ----- 오른쪽: 관중석 -----
  {
    const seat = [0x6b8cff, 0x9b7bff, 0xffffff, 0xff8fc4].map((c) => std(c, { roughness: 0.5 })), X = 15.5, Z0 = -5, L = 46, conc = std(0xe9ecf7, { roughness: 0.8 }), people = [];
    for (let r = 0; r < 9; r++) { put(new THREE.BoxGeometry(1.5, 0.9 + r * 0.85, L), conc, X + r * 1.5, (0.9 + r * 0.85) / 2 + 0.5, Z0 - L / 2); for (let s = 0; s < 4; s++) put(rbox(0.75, 0.34, L / 4 - 1.1, 0.12), seat[(s + (r > 5 ? 1 : 0)) % 4], X + r * 1.5 + 0.1, 1.55 + r * 0.85, Z0 - (s + 0.5) * (L / 4)); for (let k = 0; k < 40; k++) if (R() < 0.62) people.push([X + r * 1.5 + 0.05, 2.02 + r * 0.85, Z0 - 0.8 - k * 1.13 - R() * 0.35]); }
    put(rbox(0.5, 1.5, L + 1, 0.2), violet, X - 0.9, 1.1, Z0 - L / 2);
    for (let i = 0; i < 6; i++) { const z = Z0 - 1 - i * 8.8; put(new THREE.CylinderGeometry(0.22, 0.3, 16, 12), white, X + 13.4, 8, z); put(rbox(15, 0.3, 0.45, 0.12), white, X + 6.4, 14.9, z, 0, 1, 1, 1, 0, 0.13); }
    for (let i = 0; i < 5; i++) put(rbox(15.5, 0.28, 8.9, 0.12), i % 2 ? pink : violet, X + 6.2, 15.2, Z0 - 5.4 - i * 8.8, 0, 1, 1, 1, 0, 0.13);
    for (let i = 0; i < 6; i++) { const z = Z0 - 1 - i * 8.8; put(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), white, X - 1, 16, z); }
    const cols = [0xff6b6b, 0xffd23f, 0x4dabff, 0x5fd38a, 0xb58bff, 0xffffff, 0xff9b4d].map((c) => new THREE.Color(c)), hd = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 10, 8), std(0xffffff, { roughness: 0.7 }), people.length), bd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.26, 0.3, 3, 8), std(0xffffff, { roughness: 0.8 }), people.length), sk = [0xffdcb8, 0xf5c79a, 0xd99c6b].map((c) => new THREE.Color(c)), hair = [0x33261f, 0x5a3a26, 0x22222c, 0x8a5a30].map((c) => new THREE.Color(c)); void hair;
    people.forEach((p, i) => { hd.setMatrixAt(i, M4.makeTranslation(p[0], p[1] + 0.55, p[2])); hd.setColorAt(i, i % 5 === 0 ? cols[(i * 3) % 7] : sk[i % 3]); bd.setMatrixAt(i, M4.makeTranslation(p[0], p[1], p[2])); bd.setColorAt(i, cols[(i * 5 + (i >> 2)) % 7]); });
    scene.add(hd, bd); scene.userData.crowd = [hd, bd];
  }
  // ----- 출발 아치 -----
  {
    const z = -52, x = mid(52); for (const s of [-1, 1]) { put(rbox(1.5, 8.4, 1.5, 0.4), white, x + s * (W + 1.9), 4.2, z); put(rbox(1.7, 1, 1.7, 0.3), violet, x + s * (W + 1.9), 1, z); put(rbox(1.7, 0.6, 1.7, 0.25), yellow, x + s * (W + 1.9), 6.4, z); }
    put(rbox(W * 2 + 7, 2.6, 1.5, 0.5), violet, x, 8.9, z); put(rbox(W * 2 + 7.4, 0.4, 1.8, 0.2), yellow, x, 7.6, z);
    sign(W * 2 + 3, 2, (c, w, hh) => { c.fillStyle = '#7a68f2'; c.fillRect(0, 0, w, hh); for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#22252f' : '#fff'; c.fillRect(k ? w - 20 - i * 24 - 24 : 20 + i * 24, 6 + j * 25, 24, 25); } c.fillStyle = '#fff'; c.font = `900 italic ${hh * 0.72}px Pretendard, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DTALK CIRCUIT', w / 2, hh / 2 + 4); }, x, 8.95, z + 0.78, 0, 0.45);
  }
  // ----- 먼 도시 -----
  {
    const win = [['#dfe9ff', '#8fc4ff'], ['#ffe9f4', '#ffb3d6'], ['#eee6ff', '#b9a4ff'], ['#e2fbf4', '#8fe3d0']].map(([a, b]) => std(0xffffff, { map: tex(128, 256, (c, w, hh) => { c.fillStyle = a; c.fillRect(0, 0, w, hh); for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) { c.fillStyle = R() < 0.16 ? '#fff6c8' : b; c.beginPath(); c.roundRect(x * 21 + 4, y * 16 + 4, 14, 9, 3); c.fill(); } }, true), roughness: 0.5 }));
    const tops = [violet, pink, teal, yellow, white];
    for (let i = 0; i < 46; i++) {
      const x = -190 + (i / 45) * 400 + (R() - 0.5) * 10, z = -170 - R() * 130, hh = 16 + R() * 44 * (0.5 + 0.5 * Math.sin(i * 1.7)), w = 9 + R() * 9, m = win[i % 4], top = tops[(i * 3) % 5];
      if (i % 3 === 0) { put(new THREE.CylinderGeometry(w * 0.5, w * 0.56, hh, 20), m, x, hh / 2, z); put(new THREE.SphereGeometry(w * 0.52, 20, 12, 0, 7, 0, Math.PI / 2), top, x, hh, z); put(new THREE.TorusGeometry(w * 0.62, 0.7, 8, 28), top, x, hh * 0.72, z, 0, 1, 1, 1, Math.PI / 2); }
      else if (i % 3 === 1) { put(rbox(w, hh, w, 1.2), m, x, hh / 2, z, R()); put(rbox(w * 0.6, 4, w * 0.6, 0.8), top, x, hh + 1.6, z); put(new THREE.CylinderGeometry(0.25, 0.25, 9, 6), white, x, hh + 7, z); }
      else { put(rbox(w, hh * 0.65, w, 1.5), m, x, hh * 0.32, z); put(rbox(w * 0.72, hh * 0.4, w * 0.72, 1.2), m, x, hh * 0.8, z); put(new THREE.ConeGeometry(w * 0.42, 6, 20), top, x, hh + 3, z); }
    }
    // 언덕
    const hill = new THREE.MeshLambertMaterial({ color: 0x86d06f }); for (let i = 0; i < 9; i++) put(new THREE.SphereGeometry(1, 24, 12), hill, -210 + i * 52, -8, -150 - R() * 40, 0, 40 + R() * 22, 16 + R() * 9, 26);
  }
  // 관람차
  const wheel = new THREE.Group(); {
    const g = []; const T = (geo, x, y, z, rx, rz) => { geo = geo.toNonIndexed(); geo.applyMatrix4(M4.compose(V3(x, y, z), Q.setFromEuler(E.set(rx || 0, 0, rz || 0)), V3(1, 1, 1))); return geo; };
    for (const z of [-1.4, 1.4]) { g.push(T(new THREE.TorusGeometry(15, 0.35, 8, 60), 0, 0, z)); for (let i = 0; i < 8; i++) g.push(T(new THREE.CylinderGeometry(0.16, 0.16, 30, 6), 0, 0, z, 0, (i / 8) * Math.PI)); }
    wheel.add(new THREE.Mesh(mergeGeometries(g), white)); wheel.position.set(-62, 19, -118); wheel.userData.cab = [];
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(rbox(2.6, 2.6, 2.6, 0.9), [violet, pink, yellow, teal][i % 4]), a = (i / 12) * Math.PI * 2; m.position.set(Math.cos(a) * 15, Math.sin(a) * 15, 0); wheel.add(m); wheel.userData.cab.push(m); }
    for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.4, 0.6, 21, 8), white, -62 + s * 4.5, 9.5, -118, 0, 1, 1, 1, 0, s * 0.42); scene.add(wheel);
  }
  // 나무: 동글동글한 잎 뭉치
  {
    const leaf = [0x4fb84a, 0x6fcf52, 0x3da35a].map((c) => std(c, { roughness: 0.9 })), trunk = std(0x9a6a45, { roughness: 0.9 }), puff = new THREE.SphereGeometry(1, 20, 14), P = puff.attributes.position; for (let i = 0; i < P.count; i++) { const v = V3().fromBufferAttribute(P, i), n = 1 + 0.09 * Math.sin(v.x * 7 + 1) * Math.sin(v.y * 8) * Math.sin(v.z * 7 + 2) + 0.05 * Math.sin(v.x * 15 + v.y * 13); P.setXYZ(i, v.x * n, v.y * n, v.z * n); } puff.computeVertexNormals();
    const tree = (x, z, s) => { put(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 10), trunk, x, 1.2 * s, z, 0, s); for (const [a, b, c, r, k] of [[0, 3.1, 0, 1.45, 0], [0.95, 2.6, 0.3, 1, 1], [-0.95, 2.7, 0.2, 1.05, 2], [0.15, 4.1, -0.1, 1.05, 1]]) put(puff, leaf[k], x + a * s, b * s, z + c * s, x, r * s); };
    for (const [x, z, s] of [[-26, -50, 1.5], [-20.5, -54, 1.3], [-33, -16, 1.8], [-32, -36, 1.9], [-31, -46, 1.7], [13.4, -58, 1.3], [11, -72, 1.3], [-31, -56, 2.4], [3, -84, 1.8], [-52, -34, 2.6], [-42, -70, 2.6], [22, -62, 2.2]]) tree(x, z, s);
    for (let i = 0; i < 30; i++) { const d = 60 + R() * 90; tree(mid(d) + (i % 2 ? 1 : -1) * (17 + R() * 34), -d, 1.1 + R() * 0.9); }
    const bush = (x, z, s) => { for (let k = 0; k < 3; k++) put(puff, leaf[(k + 1) % 3], x + (k - 1) * 0.75 * s, 0.35 * s, z + (k % 2) * 0.3, k, (0.6 + 0.15 * (k % 2)) * s, 0.55 * s); };
    for (let i = 0; i < 15; i++) bush(-W - 5.4 - R() * 1.2, -4.5 - i * 2.3, 0.9 + R() * 0.5);
    // 꽃
    const n = low ? 120 : 300, fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 5), std(0xffffff, { roughness: 0.7 }), n), c = [0xffffff, 0xffd23f, 0xff8fc4, 0xb58bff].map((q) => new THREE.Color(q)); for (let i = 0; i < n; i++) { const s = R() < 0.75 ? -1 : 1; fl.setMatrixAt(i, M4.makeTranslation(s * (W + 1.4 + R() * (s < 0 ? 2.5 : 1.9)), 0.13 + R() * 0.12, 3 - R() * 34)); fl.setColorAt(i, c[i % 4]); } scene.add(fl);
    // 가까운 잔디
    const bl = new THREE.BufferGeometry(); bl.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, 0.02, 0.32, 0.05], 3)); bl.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); const m = low ? 1500 : 5200, gr = new THREE.InstancedMesh(bl, std(0xffffff, { roughness: 0.9, side: THREE.DoubleSide }), m), gc = [0x55b63f, 0x79d150, 0x3f9f46].map((q) => new THREE.Color(q)); for (let i = 0; i < m; i++) { const s = i % 2 ? 1 : -1; gr.setMatrixAt(i, M4.compose(V3(s * (W + 1.15 + R() * 3), 0.05, 4 - R() ** 1.3 * 30), Q.setFromEuler(E.set((R() - 0.5) * 0.5, R() * 6, 0)), V3(1, 0.6 + R() * 0.8, 1))); gr.setColorAt(i, gc[i % 3]); } scene.add(gr);
  }
  flush();
  // 열기구
  const balloons = [];
  for (const [x, y, z, s, a, b] of [[34, 44, -150, 6, '#ff6b8b', '#fff3dc'], [-24, 52, -190, 7, '#6b5bea', '#ffd23f'], [78, 62, -230, 8, '#35d0c0', '#ffffff']]) {
    const g = new THREE.Group(), t = tex(256, 64, (c, w, hh) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * 32, 0, 32, hh); } }), pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(new THREE.Vector2(Math.max(0.001, u < 0.35 ? lerp(0.22, 0.93, Math.sin((u / 0.35) * Math.PI / 2)) : Math.cos(((u - 0.35) / 0.65) * Math.PI / 2) ** 0.8 * 0.95 + 0.001), -1.1 + u * 2.2)); }
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), std(0xffffff, { map: t, roughness: 0.6, side: THREE.DoubleSide }))); const k = new THREE.Mesh(rbox(0.36, 0.3, 0.36, 0.08), std(0xb07a45)); k.position.y = -1.65; g.add(k); g.position.set(x, y, z); g.scale.setScalar(s); g.userData.y = y; scene.add(g); balloons.push(g);
  }

  // =========================================================
  //  도깨비 레이서 (디톡 레이서의 운전자)
  // =========================================================
  const logoT = tex(256, 256, (c) => { bubble(c, 128, 116, 92, '#ffffff'); c.fillStyle = '#5b4be0'; c.font = '900 italic 120px Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('D', 126, 122); });
  function racer(color, suit) {
    const g = new THREE.Group(), col = new THREE.Color(color), sc = new THREE.Color(suit || color);
    const phys = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25, ...o });
    const skin = phys(col, {}), face = phys(0xffe6c9, { roughness: 0.55, clearcoat: 0.15, emissive: 0xffd9b0, emissiveIntensity: 0.14 }), sm = std(0xf6f7fc, { roughness: 0.62 }), sc1 = std(sc, { roughness: 0.55 }), blk = std(0x262a3a, { roughness: 0.5 }), horn = phys(0xffc93c, { roughness: 0.28, clearcoat: 1 }), hair = std(0x2a2338, { roughness: 0.6 });
    const add = (p, geo, mat, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
    const sph = new THREE.SphereGeometry(1, 40, 28), lathe = (a) => new THREE.LatheGeometry(new THREE.SplineCurve(a.map((q) => new THREE.Vector2(q[0], q[1]))).getPoints(28), 36);
    const hips = new THREE.Group(); g.add(hips);
    // 다리와 신발
    for (const s of [-1, 1]) {
      add(hips, lathe([[0.001, 0.12], [0.15, 0.13], [0.165, 0.3], [0.18, 0.5], [0.17, 0.62], [0.001, 0.66]]), sm, s * 0.19, 0, 0); add(hips, new THREE.TorusGeometry(0.155, 0.035, 10, 28), sc1, s * 0.19, 0.24, 0).rotation.x = Math.PI / 2;
      add(hips, rbox(0.045, 0.32, 0.12, 0.02), sc1, s * 0.365, 0.44, 0);
      const f = new THREE.Group(); f.position.set(s * 0.2, 0, 0.05); f.rotation.y = s * 0.22; hips.add(f); add(f, sph, sc1, 0, 0.115, 0.07, 0.175, 0.125, 0.26); add(f, new THREE.CylinderGeometry(1, 1.04, 1, 40), white, 0, 0.035, 0.07, 0.178, 0.07, 0.272); add(f, sph, white, 0, 0.1, 0.235, 0.135, 0.085, 0.105); add(f, new THREE.CylinderGeometry(0.15, 0.17, 0.14, 24), sc1, 0, 0.2, -0.05);
    }
    // 몸통: 레이싱 슈트
    const torso = new THREE.Group(); torso.position.y = 0.5; hips.add(torso);
    add(torso, lathe([[0.001, 0], [0.3, 0.02], [0.36, 0.12], [0.355, 0.3], [0.31, 0.5], [0.22, 0.62], [0.001, 0.65]]), sm).scale.z = 0.86;
    add(torso, lathe([[0.342, 0.06], [0.368, 0.1], [0.368, 0.17], [0.345, 0.2]]), blk).scale.z = 0.87; add(torso, rbox(0.13, 0.11, 0.05, 0.02), horn, 0, 0.13, 0.315);
    for (const s of [-1, 1]) { const st = add(torso, new THREE.TorusGeometry(0.335, 0.045, 10, 30, 2.1), sc1, s * 0.13, 0.28, 0.0, 1, 1, 0.9); st.rotation.set(0, Math.PI / 2, 0); st.rotation.z = -0.55; st.scale.set(0.84, 0.94, 1.2); }
    const lg = new THREE.Mesh(new THREE.CircleGeometry(0.105, 28), new THREE.MeshStandardMaterial({ map: logoT, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -4 })); lg.position.set(0, 0.36, 0.305); lg.rotation.x = -0.12; torso.add(lg);
    { const b = add(torso, sph, sc1, 0, 0.36, 0.2, 0.135, 0.125, 0.1); b.castShadow = false; }
    add(torso, lathe([[0.17, 0.56], [0.235, 0.585], [0.245, 0.65], [0.2, 0.69]]), sc1);
    // 팔
    const arm = (s) => { const a = new THREE.Group(); a.position.set(s * 0.3, 0.5, 0); torso.add(a); add(a, sph, sc1, s * 0.02, 0, 0, 0.135); const u = add(a, new THREE.CapsuleGeometry(0.095, 0.17, 6, 18), sm, s * 0.06, -0.14, 0); u.rotation.z = s * 0.3; const e = new THREE.Group(); e.position.set(s * 0.115, -0.27, 0); a.add(e); add(e, new THREE.CapsuleGeometry(0.088, 0.14, 6, 18), sm, 0, -0.1, 0); add(e, new THREE.CylinderGeometry(0.11, 0.1, 0.09, 24), sc1, 0, -0.21, 0); add(e, sph, blk, 0, -0.31, 0.01, 0.115, 0.12, 0.115); add(e, new THREE.CapsuleGeometry(0.038, 0.06, 4, 12), blk, -s * 0.09, -0.28, 0.06).rotation.z = s * 0.7; return { a, e, s }; };
    const aL = arm(-1), aR = arm(1);
    // 머리
    const head = new THREE.Group(); head.position.y = 1.13; hips.add(head); const HB = new THREE.Group(); HB.position.y = 0.5; head.add(HB);
    add(HB, sph, skin, 0, 0, 0, 0.66, 0.585, 0.6);
    // 얼굴: 앞면을 살짝 감싸는 밝은 판
    { const f = new THREE.SphereGeometry(1, 44, 30, Math.PI / 2 - 0.92, 1.84, 0.98, 1.36), p = f.attributes.position; void p; const m = add(HB, f, face, 0, -0.005, 0.006, 0.672, 0.596, 0.612); m.castShadow = false; }
    const at = (yaw, pit, r = 1) => V3(Math.sin(yaw) * Math.cos(pit) * 0.672 * r, Math.sin(pit) * 0.596 * r, Math.cos(yaw) * Math.cos(pit) * 0.612 * r), stick = (m, yaw, pit, r) => { m.position.copy(at(yaw, pit, r)); m.quaternion.setFromRotationMatrix(M4.lookAt(V3(Math.sin(yaw) * Math.cos(pit), Math.sin(pit) * 0.9, Math.cos(yaw) * Math.cos(pit)), V3(0, 0, 0), V3(0, 1, 0))); m.castShadow = false; return m; };
    const eyeW = phys(0xffffff, { roughness: 0.15, clearcoat: 1 }), iris = phys(0x3a2352, { roughness: 0.08, clearcoat: 1 }), hi = new THREE.MeshBasicMaterial({ color: 0xffffff }), cheek = new THREE.MeshStandardMaterial({ color: 0xff8f9e, roughness: 0.8, transparent: true, opacity: 0.75 }), eyes = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); HB.add(e); stick(e, s * 0.36, 0.0, 0.985); eyes.push(e);
      add(e, sph, eyeW, 0, 0, 0, 0.118, 0.155, 0.035); add(e, sph, iris, -s * 0.012, -0.008, 0.02, 0.082, 0.118, 0.028); add(e, sph, hi, 0.03, 0.045, 0.045, 0.03, 0.036, 0.012); add(e, sph, hi, -0.03, -0.055, 0.043, 0.014, 0.016, 0.008); e.children.forEach((c) => { c.castShadow = false; });
      stick(add(HB, sph, cheek, 0, 0, 0, 0.085, 0.052, 0.014), s * 0.68, -0.25, 1);
      const b = stick(add(HB, new THREE.CapsuleGeometry(0.024, 0.13, 4, 12), hair), s * 0.36, 0.34, 1.01); b.rotateZ(Math.PI / 2 + s * 0.24);
      // 뿔과 귀
      const hh = new THREE.Group(); hh.position.set(s * 0.33, 0.46, 0.06); hh.rotation.z = -s * 0.42; HB.add(hh); { const n = 30, geo = new THREE.LatheGeometry(Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return new THREE.Vector2(0.125 * (1 - u) ** 0.8 * (1 + 0.035 * Math.sin(u * 30)) + 0.002, u * 0.36); }), 24), q = geo.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setX(i, q.getX(i) - s * y * y * 0.7); } geo.computeVertexNormals(); add(hh, geo, horn).receiveShadow = false; }
      add(HB, sph, skin, s * 0.67, -0.02, 0, 0.1, 0.14, 0.1); add(HB, sph, face, s * 0.7, -0.02, 0.035, 0.065, 0.095, 0.075);
    }
    { const c = new THREE.QuadraticBezierCurve3(at(-0.17, -0.27, 1.005), at(0, -0.43, 1.03), at(0.17, -0.27, 1.005)); add(HB, new THREE.TubeGeometry(c, 20, 0.0125, 8), hair).castShadow = false; const t = stick(add(HB, new THREE.ConeGeometry(0.028, 0.06, 12), white), 0.12, -0.325, 1.01); t.rotateZ(Math.PI); t.scale.z = 0.5; }
    // 고글 (이마 위)
    { const gg = new THREE.Group(); HB.add(gg); const band = add(gg, new THREE.TorusGeometry(1, 0.045, 10, 60), blk, 0, 0.315, 0); band.rotation.x = Math.PI / 2 - 0.12; band.scale.set(0.568, 0.516, 0.75);
      for (const s of [-1, 1]) { const l = new THREE.Group(); gg.add(l); stick(l, s * 0.235, 0.66, 1.02); add(l, new THREE.TorusGeometry(0.118, 0.026, 12, 32), blk, 0, 0, 0.02); add(l, sph, phys(sc.clone().lerp(new THREE.Color(0x9fe6ff), 0.55), { roughness: 0.06, metalness: 0.5, clearcoat: 1 }), 0, 0, 0.018, 0.115, 0.115, 0.05); } }
    // 앞머리 한 가닥
    for (const [x, r, l] of [[0, 0.1, 0.2], [0.09, -0.35, 0.15], [-0.08, 0.5, 0.14]]) { const m = add(HB, new THREE.ConeGeometry(0.05, l, 12), hair, x, 0.6 + l * 0.25, 0); m.rotation.z = r; }
    // 같이 움직이는 조각은 재질별로 합쳐서 그리는 횟수를 줄여요
    const move = new Set([hips, torso, head, HB, aL.a, aL.e, aR.a, aR.e, ...eyes]);
    for (const p of move) {
      const by = new Map(), walk = (o, m) => { for (const c of o.children.slice()) { if (move.has(c)) continue; c.updateMatrix(); const w = m.clone().multiply(c.matrix); if (c.isMesh) { const k = c.material.uuid + (c.castShadow ? 1 : 0) + (c.receiveShadow ? 1 : 0); if (!by.has(k)) by.set(k, { c, gs: [] }); const q = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); by.get(k).gs.push(q.applyMatrix4(w)); } walk(c, w); } };
      walk(p, new THREE.Matrix4()); for (const c of p.children.slice()) if (!move.has(c)) p.remove(c);
      for (const { c, gs } of by.values()) { const m = new THREE.Mesh(mergeGeometries(gs), c.material); m.castShadow = c.castShadow; m.receiveShadow = c.receiveShadow; p.add(m); for (const q of gs) q.dispose(); }
    }
    g.userData = { hips, torso, head, HB, aL, aR, eyes, ph: R() * 6, blink: 2 + R() * 3, wave: 0 };
    return g;
  }
  function pose(g, t, dt, me) {
    const u = g.userData, k = t * 1.9 + u.ph, br = Math.sin(k); u.torso.scale.y = 1 + br * 0.012; u.head.position.y = 1.13 + br * 0.011; u.HB.rotation.set(Math.sin(k * 0.5) * 0.03, Math.sin(t * 0.55 + u.ph) * (me ? 0.12 : 0.25), Math.sin(t * 0.8 + u.ph) * 0.035); u.hips.rotation.z = Math.sin(k * 0.5) * 0.012;
    u.blink -= dt; if (u.blink < 0) u.blink = 2.2 + Math.random() * 3.4; const b = u.blink < 0.13 ? Math.max(0.08, Math.abs(u.blink - 0.065) / 0.065) : 1; for (const e of u.eyes) e.scale.y = b;
    const cy = (t + u.ph * 2) % 9; const w = cy < 2.4 ? Math.sin(Math.min(1, cy / 0.35, (2.4 - cy) / 0.35) * Math.PI / 2) : 0; // 가끔 손을 흔들어요
    u.aR.a.rotation.set(0.05, 0, 0.12 + br * 0.02); u.aR.e.rotation.set(-0.35, 0, -0.25);
    u.aL.a.rotation.set(-0.15 * w, 0, -0.12 - br * 0.02 - w * 2.15); u.aL.e.rotation.set(-0.35 * (1 - w), 0, 0.25 - w * (0.75 + Math.sin(t * 11) * 0.42));
  }

  // ----- 무대에 세우기 -----
  const stage = new THREE.Group(); scene.add(stage);
  let cast = [], kart = null, kr = 0.72, view = 'home';
  const clear = (o) => o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach((q) => q.dispose()); } });
  function setRacers(list) { // [{ color, suit, me }]
    const key = JSON.stringify(list); if (stage.userData.key === key) return; stage.userData.key = key;
    for (const c of cast) { stage.remove(c.g); clear(c.g); } let o = 0;
    cast = list.map((q) => { const g = racer(q.color, q.suit), i = q.me ? -1 : o++; stage.add(g); const c = { g, me: q.me, i }; place(c); return c; });
  }
  // 나는 앞 가운데, 친구들은 뒤에 두 줄로 서요
  function place(c) { const wide = cam.aspect > 1; if (c.me) c.g.position.set(wide ? -0.75 : -0.62, 0, wide ? 0.6 : 0.2); else { const i = c.i, s = i % 2 ? 1 : -1, r = Math.floor(i / 2); c.g.position.set(wide ? s * (2.05 + r * 1.3) - 0.35 : s * (0.75 + (r % 2) * 1.15), 0, wide ? -2.2 - r * 0.35 : -2 - Math.floor(r / 2) * 1.8 - (r % 2) * 0.3); } c.g.rotation.y = c.me ? 0.1 : -c.g.position.x * 0.05; }
  function setKart(g) { if (kart) stage.remove(kart); kart = g; if (!g) return; g.traverse((m) => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } }); stage.add(g); layout(); }
  function layout() { const wide = cam.aspect > 1; for (const c of cast) place(c); if (kart) { kart.position.set(wide ? 1.62 : 0.85, 0, wide ? 0.35 : -0.55); kart.rotation.y = kr; } }
  function resize() {
    const r = canvas.parentNode.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; layout();
  }
  let mx = 0, my = 0, sx = 0, sy = 0, t = 0;
  const look = (x, y) => { mx = x; my = y; };
  function frame(dt) {
    t += dt; sx = lerp(sx, mx, 1 - Math.exp(-dt * 3)); sy = lerp(sy, my, 1 - Math.exp(-dt * 3));
    const wide = cam.aspect > 1, room = view === 'room', T = wide ? { p: [0.25 + sx * 0.5 + Math.sin(t * 0.22) * 0.12, 1.5 + sy * -0.2, room ? 9 : 7.7], l: [0.25, room ? 0.88 : 1.18, -1], f: 31 } : { p: [sx * 0.3 + Math.sin(t * 0.22) * 0.08, 1.75, room ? 10.5 : 9.4], l: [0, room ? 0.7 : 0.72, -1], f: 38 };
    cam.fov = T.f; cam.position.lerp(V3(...T.p), t < 0.1 ? 1 : 1 - Math.exp(-dt * 4)); cam.lookAt(...T.l); cam.updateProjectionMatrix();
    for (const c of cast) pose(c.g, t, dt, c.me);
    wheel.rotation.z = t * 0.07; for (const m of wheel.userData.cab) m.rotation.z = -wheel.rotation.z;
    balloons.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(t * 0.3 + i * 2) * 2.2; b.rotation.y = t * 0.06; }); clouds.forEach((c, i) => { c.position.x += dt * (0.7 + i * 0.12); if (c.position.x > 420) c.position.x = -420; });
    const cr = scene.userData.crowd, up = Math.abs(Math.sin(t * 2.6)) * 0.09; cr[0].position.y = up; cr[1].position.y = up;
    gl.render(scene, cam);
  }
  const spin = (d) => { kr += d; if (kart) kart.rotation.y = kr; };
  function dispose() { scene.traverse((o) => { if (o.isMesh || o.isSprite) { o.geometry && o.geometry.dispose(); [].concat(o.material).forEach((m) => m.dispose()); } }); trash.forEach((x) => x.dispose()); gl.dispose(); gl.forceContextLoss(); }
  return { gl, scene, cam, setRacers, setKart, resize, frame, look, spin, dispose, stage, setView: (v) => { view = v; } };
}
