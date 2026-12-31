// 디톡 레이서 보트 모드 — 길을 물길로 바꾸고, 카트를 보트로 꾸미고, 물살과 물보라를 만들어요
import { spray, splash } from '/rr/river.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const LIFE = 2.4;
// 물결: 화면과 배가 출렁이는 계산이 같은 식이에요. [가로, 세로, 빠르기, 높이]
const WAV = [[0.23, 0.31, 1.5, 0.05], [-0.34, 0.27, 2.1, 0.04], [0.6, -0.5, 2.9, 0.02]];

export function make(THREE, V, { theme, low, toon, night }) {
  const scene = V.scene, C = (h) => new THREE.Color(h), t0 = performance.now(), tm = { value: 0 };
  // 물 무늬 (이어 붙여도 티 안 나는 물결 그림): 빨강 = 굵은 무늬, 초록 = 반짝이는 물비늘
  const N = 256, d = new Uint8Array(N * N * 4), cell = (n, seed) => { let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, p = Array.from({ length: n * n }, (_, i) => [((i % n) + 0.15 + r() * 0.7) / n, (Math.floor(i / n) + 0.15 + r() * 0.7) / n]); return (x, y) => { let a = 9, b = 9; const cx = Math.floor(x * n), cy = Math.floor(y * n); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const q = p[((cy + j + n) % n) * n + ((cx + i + n) % n)]; let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const l = Math.hypot(dx, dy) * n; if (l < a) { b = a; a = l; } else if (l < b) b = l; } return [a, b - a]; }; };
  const big = cell(5, 77), mid = cell(9, 4321); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = big(x / N, y / N), b = mid(x / N, y / N), i = (y * N + x) * 4; d[i] = clamp(a[0] * 200, 0, 255); d[i + 1] = 255 * clamp(1 - b[1] * 5, 0, 1); d[i + 2] = clamp(b[0] * 200, 0, 255); d[i + 3] = 255; }
  const nz = new THREE.DataTexture(d, N, N); nz.wrapS = nz.wrapT = THREE.RepeatWrapping; nz.magFilter = THREE.LinearFilter; nz.minFilter = THREE.LinearMipmapLinearFilter; nz.generateMipmaps = true; nz.anisotropy = low ? 1 : 4; nz.needsUpdate = true;
  const pal = toon ? [toon.sea ? toon.sea[0] : '#2a9fc4', toon.sea ? toon.sea[1] : '#4cc6dc', '#f6ffff'] : night ? ['#0d4d86', '#1f86c4', '#bfeaff'] : ['#1387c4', '#35c3e6', '#ffffff'], fog = { near: 120, far: night ? 380 : 560 }, end = toon ? 'gl_FragColor=vec4(k,.03);' : 'gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n';
  const U = { nz: { value: nz }, tm, a: { value: C(pal[0]) }, b: { value: C(pal[1]) }, f: { value: C(pal[2]) }, fg: { value: C(toon ? toon.fog : theme.fog) }, fr: { value: new THREE.Vector2(fog.near, fog.far) } };
  // 물길: 가장자리에는 하얀 거품, 물비늘은 물 흐르는 쪽으로 움직여요
  const mat = new THREE.ShaderMaterial({ side: 2, uniforms: U, vertexShader: 'varying vec3 w;varying vec2 u;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;varying vec2 u;uniform sampler2D nz;uniform float tm;uniform vec3 a,b,f,fg;uniform vec2 fr;void main(){vec2 p=w.xz;float D=length(cameraPosition-w);vec2 wb=vec2(sin(p.y*.35+tm*1.1),cos(p.x*.31+tm*.9))*.02;
vec4 n=texture2D(nz,p*.030+wb+tm*vec2(.010,.014)),m=texture2D(nz,p*.052-wb*1.6-tm*vec2(.013,.006));float g=n.r*.6+m.b*.4;${toon ? 'vec3 k=mix(a,b,step(.40,g)*.55+step(.62,g)*.45);float l=step(.72,n.g*.6+m.g*.5)*smoothstep(130.,40.,D);k=mix(k,f,l*.85);' : 'vec3 k=mix(a,b,smoothstep(.12,.85,g));k+=b*.35*smoothstep(.25,.95,m.g)*smoothstep(170.,20.,D);float l=smoothstep(.62,.95,n.g*.62+m.g*.5);k=mix(k,f,l*.75*smoothstep(150.,30.,D));'}
float e=min(u.x,1.-u.x),s=e+.012*sin(tm*1.7+u.y*7.)+(m.b-.45)*.035;k=mix(k,f,${toon ? 'step(s,.035)' : 'smoothstep(.055,.02,s)*.9'});k=mix(k,k*.8,${toon ? '0.' : 'smoothstep(.16,.03,e)*.5'});
vec3 V3=normalize(cameraPosition-w);k=mix(k,mix(b,f,.35),${toon ? '0.' : 'pow(1.-max(V3.y,0.),5.)*.5'});k=mix(k,fg,smoothstep(fr.x,fr.y,D));${end}}` });
  const wm = new THREE.ShaderMaterial({ side: 2, transparent: !toon, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, uniforms: U, vertexShader: 'attribute vec4 d;varying vec4 v;varying vec3 w;void main(){v=d;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec4 v;varying vec3 w;uniform sampler2D nz;uniform float tm;uniform vec3 f,b;void main(){float l=abs(v.x),t=v.y,s=v.z,on=max(0.,1.-t/${LIFE.toFixed(1)}),cw=1.0+t*.55;float c=(1.-smoothstep(cw*.5,cw*1.15,l))*pow(on,1.3),ap=1.25+t*(1.+3.*s),aw=.30+t*.34,q=(l-ap)/aw,r=exp(-q*q)*pow(on,1.2)*.85;float h=texture2D(nz,w.xz*.11).b*.5+texture2D(nz,w.xz*.23+.4).b*.5,x=(c+r)*smoothstep(.08,.5,s)*step(v.y,${LIFE.toFixed(1)}-.01);${toon ? 'if(x<.30+h*.55)discard;gl_FragColor=vec4(f,.03);' : 'float o=smoothstep(.18+h*.62,.34+h*.62,x);if(o<.01)discard;gl_FragColor=vec4(f,o*.92);\n#include <colorspace_fragment>\n'}}` });
  const ROW = low ? 20 : 34, trails = new Map();
  function trail(key, x, y, z, yaw, spd, t, air) {
    let q = trails.get(key); if (!q) { const g = new THREE.BufferGeometry(), I = []; for (let i = 0; i < ROW - 1; i++) for (const c of [0, 1]) { const a = i * 3 + c; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROW * 9), 3)); g.setAttribute('d', new THREE.BufferAttribute(new Float32Array(ROW * 12), 4)); g.setIndex(I); const m = new THREE.Mesh(g, wm); m.frustumCulled = false; m.renderOrder = 1; m.userData.noCast = 1; scene.add(m); trails.set(key, q = { g, m, p: [] }); }
    const L = q.p, a = L[0]; if (a && Math.hypot(x - a.x, z - a.z) > 16) L.length = 0; const r = { x, y, z, h: yaw, s: air ? 0 : clamp(spd / 28, 0, 1.2), t }; if (!L[1] || t - L[1].t > LIFE / (ROW - 3)) L.unshift(r); else L[0] = r; while (L.length > ROW || (L.length && t - L[L.length - 1].t > LIFE)) L.pop();
    q.m.visible = L.length > 1; const P = q.g.attributes.position.array, D = q.g.attributes.d.array; for (let i = 0; i < ROW; i++) { const o = L[Math.min(i, L.length - 1)], age = t - o.t, W = 1.6 + age * (1 + 3 * o.s) + (0.3 + age * 0.34) * 2, cx = Math.cos(o.h), cz = -Math.sin(o.h); for (let c = 0; c < 3; c++) { const l = (1 - c) * W, k = i * 3 + c; P[k * 3] = o.x + cx * l; P[k * 3 + 1] = o.y + 0.07; P[k * 3 + 2] = o.z + cz * l; D[k * 4] = l; D[k * 4 + 1] = i >= L.length ? LIFE : age; D[k * 4 + 2] = o.s; } } q.g.attributes.position.needsUpdate = q.g.attributes.d.needsUpdate = true;
  }
  const sp = spray(THREE, scene, low, toon), noFx = { kick() {} };
  const wave = (x, z) => WAV.reduce((y, [a, b, s, h], k) => y + h * Math.sin(x * a + z * b + tm.value * s + k), 0);
  return { mat, spray: sp,
    // 물에 띄운 레일: 빨강·하양 부표를 줄에 꿰어 놓은 것처럼 길 양옆에 둬요
    floats(T, half) {
      const every = low ? 2 : 1, n = Math.floor(T.N / every) * 2, g = new THREE.CapsuleGeometry(0.34, 0.75, low ? 2 : 4, low ? 7 : 12).rotateX(Math.PI / 2), m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), cs = [C(theme.wall2), C(0xffffff)]; let k = 0;
      for (let i = 0; i + every <= T.N; i += every) { const s = T.S[i]; for (const sd of [-1, 1]) { const o = sd * (half + 0.45); q.setFromEuler(e.set(-Math.atan(s.slope || 0), s.yaw, 0)); M.compose(new THREE.Vector3(s.x + s.rx * o, s.y + 0.16, s.z + s.rz * o), q, new THREE.Vector3(1, 1, 1)); m.setMatrixAt(k, M); m.setColorAt(k++, cs[Math.floor(i / every / 2) % 2]); } } m.count = k; m.frustumCulled = false; scene.add(m);
    },
    // 카트를 보트로: 바퀴를 가리는 고무 튜브, 배 밑, 꽁무니 모터. 카트 색과 꾸민 것은 그대로 보여요
    dress(km, color) {
      const L = (c) => new THREE.MeshLambertMaterial({ color: c, side: 2 }), tube = L(color), dark = L(0x23262f), white = L(0xf6f3ea), h = new THREE.Group(), add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); h.add(o); return o; };
      const pts = []; for (const [x, z, y] of [[-1.28, -1.75, 0.34], [-1.34, -0.6, 0.34], [-1.3, 0.6, 0.35], [-1.05, 1.55, 0.42], [-0.55, 2.2, 0.54], [0, 2.42, 0.6], [0.55, 2.2, 0.54], [1.05, 1.55, 0.42], [1.3, 0.6, 0.35], [1.34, -0.6, 0.34], [1.28, -1.75, 0.34]]) pts.push(new THREE.Vector3(x, y, z));
      const cv = new THREE.CatmullRomCurve3(pts), seg = low ? 26 : 48, rad = low ? 8 : 14; add(new THREE.TubeGeometry(cv, seg, 0.4, rad), tube); for (const p of [pts[0], pts[pts.length - 1]]) add(new THREE.SphereGeometry(0.4, rad, 8).scale(1, 1, 0.75), dark, p.x, p.y, p.z);
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x * 1.285, p.y + 0.03, p.z > 0 ? p.z * (1 + 0.155 * clamp(p.z / 2.4, 0, 1)) : p.z))), seg, 0.075, 6), white); // 둘레 하얀 줄
      const s = new THREE.Shape(); cv.getPoints(24).forEach((p, i) => (i ? s.lineTo(p.x, -p.z) : s.moveTo(p.x, -p.z))); s.closePath(); add(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), dark, 0, 0.3, 0);
      for (const x of [-0.62, 0.62]) { add(new THREE.CapsuleGeometry(0.2, 0.3, 4, 10), dark, x, 0.72, -2.02); add(new THREE.CylinderGeometry(0.21, 0.21, 0.1, 12), tube, x, 0.8, -2.02); add(new THREE.BoxGeometry(0.12, 0.8, 0.24), white, x, 0.1, -2.05); }
      for (const w of km.wheels) w.visible = false; km.body.add(h); km.boat = { bob: 0, p: 0, r: 0 }; km.sh.visible = false; return km;
    },
    // 물결을 타고 오르내리기
    bob(km, x, z, yaw, o) { const b = km.boat, dt = o.dt || 0.016, sn = Math.sin(yaw), cs = Math.cos(yaw), at = (a, c) => wave(x + sn * c + cs * a, z + cs * c - sn * a), f = clamp((o.spd || 0) / 30, 0, 1.2), k = 1 - Math.exp(-dt * 9), fr = at(0, 1.7), bk = at(0, -1.7), l = at(1.1, 0), r = at(-1.1, 0), t = tm.value; b.bob = lerp(b.bob, o.h > 0.1 ? 0 : (fr + bk) / 2 - 0.05 + 0.1 * f + Math.sin(t * 9 + x * 0.1) * 0.025 * f, k); b.p = lerp(b.p, -(fr - bk) / 3.4 * 1.5 - 0.055 * f + Math.sin(t * 6.1) * 0.012 * f, k); b.r = lerp(b.r, (l - r) / 2.2 * 1.4, k); return b; },
    wake(key, x, y, z, yaw, spd, air) { trail(key, x, y, z, yaw, spd, tm.value, air); },
    splash(b, dt, on) { splash(noFx, sp, V.puffs, { wd: 0.35, ...b }, dt, on * (low ? 0.35 : 0.8)); },
    burst(x, y, z, n) { for (let i = 0; i < n * (low ? 0.4 : 1); i++) { const a = Math.random() * 6.3, r = 2 + Math.random() * 5; sp.put(x, y + 0.2, z, Math.cos(a) * r, 3 + Math.random() * 5, Math.sin(a) * r, 0.7, 0.04); } }, // 점프하고 물에 떨어질 때
    tick(dt) { tm.value = (performance.now() - t0) / 1000; const c = V.renderer.domElement; sp.tick(dt, c.width, c.height); } };
}
