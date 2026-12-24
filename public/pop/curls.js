// 컬스 모델 준비: 먹빛 머리카락, 붓자국 재킷, 여우 가면, 호박색 눈, 그리고 무술 동작
// 모양은 curls.glb (직접 빚은 오리지널 모델), 색과 무늬는 모두 여기서 셰이더와 캔버스로 만들어요
const T = { value: 0 }, tick = () => { T.value = (performance.now() / 1000) % 900; }, R = (n) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
const NOISE = `float bh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bf(vec3 p){return bn(p)*.52+bn(p*2.1+3.)*.29+bn(p*4.3+7.)*.19;}`;
function mat(THREE, name, base, body, o = {}) {
  const m = new THREE.MeshLambertMaterial({ color: base, side: o.side ?? THREE.FrontSide, map: o.map || null }); m.onBeforeRender = tick; m.customProgramCacheKey = () => 'curls' + name;
  m.onBeforeCompile = (s) => {
    s.uniforms.uB = T; Object.assign(s.uniforms, o.u || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bP;varying vec2 bU;uniform float uB;').replace('#include <begin_vertex>', `#include <begin_vertex>\nbP=position;bU=${o.uv ? 'uv' : 'vec2(0.)'};${o.move || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 bP;varying vec2 bU;uniform float uB;${o.decl || ''}${NOISE}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 col=diffuseColor.rgb,em=vec3(0.);float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.4);${body}diffuseColor.rgb=col;totalEmissiveRadiance+=em;}`);
  };
  if (o.uv) m.defines = { USE_UV: '' }; return m;
}
// 머리: 먹물처럼 검고, 결을 따라 윤이 흐르고, 끝은 붓에 붉은 먹을 찍은 듯 물들어요
const HAIR = `float tp=bU.x;vec3 N=normalize(vNormal),V=normalize(vViewPosition);float st=bn(vec3(bP.x*70.,bP.y*9.,bP.z*70.)),w=bf(bP*6.);
col=mix(vec3(.010,.009,.016),vec3(.045,.040,.062),st*.7+w*.3);float hl=pow(max(dot(N,normalize(V+vec3(-.2,.9,.25))),0.),14.);em+=vec3(.42,.44,.60)*hl*(.12+.30*st)+vec3(.35,.36,.55)*fr*.16;
float tail=smoothstep(-.20,-.30,bP.z)*smoothstep(.66,.50,bP.y+(st-.5)*.10),end=tail+smoothstep(.90,1.,tp)*.35*step(-.16,bP.z);col=mix(col,vec3(.52,.012,.030),clamp(end,0.,1.));em+=vec3(.60,.02,.04)*tail*(.16+.10*st);
float wt=smoothstep(.016,.004,abs(bP.x-.034-.052*smoothstep(.85,.67,bP.y)))*smoothstep(.10,.14,bP.z)*smoothstep(.62,.70,bP.y);col=mix(col,vec3(.86,.85,.88),wt*.95);em+=vec3(.2)*wt;`;
// 붓으로 쓱쓱 그은 무늬 (빨강 = 붉은 먹, 초록 = 흰 먹)
function strokes(THREE) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
  const brush = (pts, w, col, seed) => { for (let k = 0; k < 46; k++) { const o = (k / 45 - 0.5) * w, dry = R(seed + k) ** 1.4, a = 0.10 + 0.34 * (1 - dry); x.strokeStyle = col.replace('A', a); x.lineWidth = w / 20 * (0.5 + R(seed + k * 3)); for (const dx of [0, W, -W]) { x.beginPath(); const n = 40, stop = 0.62 + 0.42 * R(seed + k * 7); for (let i = 0; i <= n * Math.min(1, stop); i++) { const q = i / n, j = Math.min(pts.length - 2, Math.floor(q * (pts.length - 1))), f = q * (pts.length - 1) - j, P = (m) => { const p0 = pts[Math.max(0, j - 1)][m], p1 = pts[j][m], p2 = pts[j + 1][m], p3 = pts[Math.min(pts.length - 1, j + 2)][m]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }; const ta = Math.sin(Math.min(1, q * 5) * 1.57) * (1 - q * 0.5); x[i ? 'lineTo' : 'moveTo'](P(0) + dx + o * 0.35 * ta, P(1) + o * ta); } x.stroke(); } } };
  const red = 'rgba(255,0,0,A)', wh = 'rgba(0,255,0,A)';
  brush([[330, 330], [430, 190], [560, 150], [680, 230], [650, 360], [540, 390], [470, 320]], 74, red, 3); brush([[40, 470], [180, 420], [330, 455], [480, 430], [640, 470], [820, 425], [980, 465]], 46, red, 90);
  brush([[60, 330], [130, 240], [200, 300]], 22, wh, 40); brush([[830, 300], [900, 220], [975, 290]], 22, wh, 60);
  for (let i = 0; i < 60; i++) { x.fillStyle = i % 4 ? 'rgba(255,0,0,.8)' : 'rgba(0,255,0,.6)'; x.beginPath(); x.arc(R(i) * W, H * (0.35 + 0.6 * R(i + 50)), 1 + R(i + 9) ** 4 * 9, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// 여우 가면 그림: 흰 바탕, 붉은 귀와 볼 선, 감은 눈
function maskArt(THREE) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#f7f1e6'; x.fillRect(0, 0, N, N); x.lineCap = 'round';
  const X = (u) => (u / 0.24 + 0.5) * N, Y = (v) => (1 - (v / 0.27 + 0.44)) * N;
  for (const s of [-1, 1]) {
    x.fillStyle = '#c21f35'; x.beginPath(); x.moveTo(X(s * 0.040), Y(0.070)); x.lineTo(X(s * 0.062), Y(0.122)); x.lineTo(X(s * 0.074), Y(0.066)); x.fill();
    x.strokeStyle = '#1a1420'; x.lineWidth = 11; x.beginPath(); x.moveTo(X(s * 0.016), Y(-0.004)); x.quadraticCurveTo(X(s * 0.036), Y(-0.010), X(s * 0.058), Y(0.022)); x.stroke();
    x.strokeStyle = '#c21f35'; x.lineWidth = 8; for (const k of [0, 1]) { x.beginPath(); x.moveTo(X(s * 0.040), Y(-0.036 - k * 0.016)); x.quadraticCurveTo(X(s * 0.056), Y(-0.034 - k * 0.014), X(s * 0.070), Y(-0.020 - k * 0.010)); x.stroke(); }
  }
  x.fillStyle = '#c21f35'; x.beginPath(); x.ellipse(X(0), Y(0.044), 11, 24, 0, 0, 7); x.fill(); x.fillStyle = '#1a1420'; x.beginPath(); x.ellipse(X(0), Y(-0.043), 13, 10, 0, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; return t;
}
// ----- 얼굴: 표정마다 한 장. glow = 빛나는 부분만 -----
const FN = 1024;
function face(mode, glow) {
  const c = document.createElement('canvas'); c.width = c.height = FN; const x = c.getContext('2d'), P = (u, v) => [(u + 0.2) / 0.4 * FN, (0.9 - v) / 0.4 * FN], K = FN / 0.4;
  x.fillStyle = glow ? '#000' : '#f8d3b4'; x.fillRect(0, 0, FN, FN); x.lineCap = x.lineJoin = 'round';
  if (!glow) for (const s of [-1, 1]) { const [X, Y] = P(s * 0.094, 0.604), g = x.createRadialGradient(X, Y, 0, X, Y, 0.030 * K); g.addColorStop(0, 'rgba(235,105,90,.24)'); g.addColorStop(1, 'rgba(235,105,90,0)'); x.fillStyle = g; x.fillRect(X - 200, Y - 200, 400, 400); }
  const open = { base: 0.74, smirk: 0.66, awe: 1.0, hurt: 0.5, shut: 0 }[mode];
  for (const s of [-1, 1]) {
    const [X, Y] = P(s * 0.070, 0.646), W = 0.0385 * K, H0 = 0.0350 * K, H = H0 * open; x.save(); x.translate(X, Y); x.scale(s, 1); // +x = 얼굴 바깥쪽. 눈꼬리가 올라간 날카로운 눈
    const top = () => { x.moveTo(-W * 1.0, H * 0.50); x.bezierCurveTo(-W * 0.70, -H * 0.50, -W * 0.10, -H * 1.00, W * 0.46, -H * 1.02); x.bezierCurveTo(W * 0.80, -H * 1.02, W * 1.02, -H * 0.86, W * 1.12, -H * 0.62); };
    if (open) {
      x.save(); x.beginPath(); top(); x.bezierCurveTo(W * 1.02, H * 0.30, W * 0.66, H * 0.88, W * 0.10, H * 0.98); x.bezierCurveTo(-W * 0.44, H * 1.04, -W * 0.82, H * 0.86, -W * 1.0, H * 0.50); x.closePath();
      if (!glow) { const g = x.createLinearGradient(0, -H, 0, H); g.addColorStop(0, '#c3b3b8'); g.addColorStop(0.4, '#fbf6f2'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fill(); } x.clip();
      const r = H0 * 0.80, cy = -H * 0.10; x.save(); x.translate(W * 0.02, cy); x.beginPath(); x.arc(0, 0, r, 0, 7); x.clip(); let g = x.createLinearGradient(0, -r, 0, r); g.addColorStop(0, glow ? '#1c0700' : '#5a1c08'); g.addColorStop(0.5, glow ? '#5a2600' : '#d9780f'); g.addColorStop(1, glow ? '#8a5410' : '#ffd865'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2);
      if (!glow) { x.globalCompositeOperation = 'overlay'; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283; x.strokeStyle = `rgba(255,240,190,${0.15 + 0.4 * R(i)})`; x.lineWidth = 2.4; x.beginPath(); x.moveTo(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36); x.lineTo(Math.cos(a) * r * (0.6 + 0.3 * R(i + 9)), Math.sin(a) * r * (0.6 + 0.3 * R(i + 9))); x.stroke(); } x.globalCompositeOperation = 'source-over'; }
      x.fillStyle = glow ? '#000' : '#1c0a0c'; x.beginPath(); x.ellipse(0, 0, r * 0.30, r * 0.40, 0, 0, 7); x.fill(); x.strokeStyle = glow ? '#000' : '#33100a'; x.lineWidth = r * 0.16; x.beginPath(); x.arc(0, 0, r * 0.94, 0, 7); x.stroke(); x.restore();
      if (!glow) { g = x.createLinearGradient(0, -H * 1.05, 0, -H * 0.1); g.addColorStop(0, 'rgba(30,8,14,.70)'); g.addColorStop(1, 'rgba(30,8,14,0)'); x.fillStyle = g; x.fillRect(-W * 2, -H * 1.3, W * 4, H * 1.3); }
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-s * r * 0.32, -r * 0.30, r * 0.16, r * 0.17, 0, 0, 7); x.fill(); x.beginPath(); x.arc(s * r * 0.36, r * 0.38, r * 0.08, 0, 7); x.fill(); x.restore();
    }
    if (!glow) {
      if (open) { x.fillStyle = '#160d14'; x.beginPath(); x.moveTo(-W * 1.06, H * 0.58); x.bezierCurveTo(-W * 0.80, -H * 0.62, -W * 0.14, -H * 1.30, W * 0.48, -H * 1.32); x.bezierCurveTo(W * 0.92, -H * 1.32, W * 1.16, -H * 1.22, W * 1.46, -H * 1.30); x.bezierCurveTo(W * 1.34, -H * 0.94, W * 1.24, -H * 0.66, W * 1.12, -H * 0.42); x.bezierCurveTo(W * 1.02, -H * 0.76, W * 0.80, -H * 0.88, W * 0.44, -H * 0.88); x.bezierCurveTo(-W * 0.10, -H * 0.88, -W * 0.72, -H * 0.36, -W * 1.06, H * 0.58); x.fill();
        x.strokeStyle = 'rgba(110,48,44,.8)'; x.lineWidth = K * 0.0014; x.beginPath(); x.moveTo(-W * 0.30, H * 1.06); x.quadraticCurveTo(W * 0.44, H * 1.10, W * 0.96, H * 0.24); x.stroke();
        x.strokeStyle = '#b3202f'; x.lineWidth = K * 0.0030; x.beginPath(); x.moveTo(W * 0.98, H * 0.30); x.quadraticCurveTo(W * 1.24, -H * 0.08, W * 1.42, -H * 0.62); x.stroke(); } // 눈꼬리의 붉은 화장
      else { x.strokeStyle = '#160d14'; x.lineWidth = K * 0.0046; x.beginPath(); x.moveTo(-W * 0.92, W * 0.06); x.quadraticCurveTo(W * 0.1, W * 0.50, W * 1.16, -W * 0.22); x.stroke(); }
      const up = { base: 0, smirk: s > 0 ? 0.009 : -0.002, awe: 0.010, hurt: -0.001, shut: 0 }[mode] * K, B = -0.0390 * K - up, i0 = { hurt: -0.004, awe: 0.003 }[mode] * K || 0; x.fillStyle = '#17111a'; x.beginPath(); x.moveTo(-W * 0.92, B - i0 + K * 0.006); x.bezierCurveTo(-W * 0.40, B - K * 0.0085, W * 0.46, B - K * 0.0215, W * 1.30, B - K * 0.0185); x.bezierCurveTo(W * 0.60, B - K * 0.0130, W * 0.02, B - K * 0.0010, -W * 0.70, B - i0 + K * 0.0140); x.quadraticCurveTo(-W * 1.0, B - i0 + K * 0.0130, -W * 0.92, B - i0 + K * 0.006); x.fill();
    } x.restore();
  }
  if (!glow) { x.strokeStyle = '#7a3230'; x.lineWidth = K * 0.0026;
    if (mode === 'smirk') { x.beginPath(); x.moveTo(...P(-0.030, 0.576)); x.bezierCurveTo(...P(-0.008, 0.566), ...P(0.020, 0.566), ...P(0.042, 0.589)); x.bezierCurveTo(...P(0.032, 0.553), ...P(0.002, 0.547), ...P(-0.030, 0.576)); x.fillStyle = '#fffdfa'; x.fill(); x.stroke(); x.beginPath(); x.moveTo(...P(0.022, 0.573)); x.lineTo(...P(0.026, 0.562)); x.lineTo(...P(0.031, 0.578)); x.fill(); x.stroke(); }
    else if (mode === 'awe') { x.fillStyle = '#75242f'; x.beginPath(); x.ellipse(...P(0, 0.568), K * 0.013, K * 0.011, 0, 0, 7); x.fill(); } else if (mode === 'hurt') { x.beginPath(); x.moveTo(...P(-0.022, 0.570)); x.quadraticCurveTo(...P(0, 0.585), ...P(0.022, 0.570)); x.lineTo(...P(0.017, 0.561)); x.quadraticCurveTo(...P(0, 0.572), ...P(-0.017, 0.561)); x.closePath(); x.fillStyle = '#fff6f0'; x.fill(); x.stroke(); }
    else { x.beginPath(); x.moveTo(...P(-0.026, 0.571)); x.bezierCurveTo(...P(-0.008, 0.568), ...P(0.014, 0.567), ...P(0.032, 0.578)); x.stroke(); }
    const [X, Y] = P(0.001, 0.622); x.strokeStyle = 'rgba(196,108,84,.8)'; x.lineWidth = K * 0.0015; x.beginPath(); x.moveTo(X - 7, Y); x.quadraticCurveTo(X, Y + 7, X + 8, Y); x.stroke();
    { const [a, b] = P(0.110, 0.622), [p, q] = P(0.128, 0.592); x.strokeStyle = '#efe6dc'; x.lineWidth = K * 0.0075; x.beginPath(); x.moveTo(a, b); x.lineTo(p, q); x.stroke(); } // 볼에 붙인 반창고
  }
  return c;
}
// ----- 무술 동작: 뼈마다 가리킬 쪽(팔·다리)과 돌릴 각(몸통) -----
// 뼈대는 처음 자세에서 모두 안 돌아가 있어요. +z 앞, +x 왼쪽
const J = { ra: ['RightArm', [-0.5, -0.86, 0.04]], rf: ['RightForeArm', [-0.49, -0.85, 0.18]], la: ['LeftArm', [0.5, -0.86, 0.04]], lf: ['LeftForeArm', [0.49, -0.85, 0.18]], rl: ['RightUpLeg', [0, -1, 0]], rs: ['RightLeg', [0, -1, 0]], ll: ['LeftUpLeg', [0, -1, 0]], ls: ['LeftLeg', [0, -1, 0]] };
const guard = { la: [0.55, -0.75, 0.35], lf: [-0.25, 0.75, 0.75], ra: [-0.6, -0.75, -0.1], rf: [0.1, 0.35, 0.95] }, stand = { rl: [-0.3, -1, -0.45], rs: [-0.1, -1, -0.45], ll: [0.25, -0.85, 0.6], ls: [0.05, -1, -0.05] };
export const MOVES = {
  1: { d: 0.34, k: [[0, { ...guard, ...stand, s: [0.05, -0.75, 0], rf: [0.05, 0.1, 1] }], [0.22, { ...guard, ...stand, s: [0.05, -0.85, 0], ra: [-0.5, -0.4, -0.8], rf: [0, 0.1, 1] }], [0.45, { ...guard, ...stand, s: [0.14, 0.85, 0], ra: [0.12, 0.02, 1], rf: [0.05, 0.02, 1], la: [0.7, -0.5, -0.6], lf: [0.2, 0.2, 0.9], hy: -0.025 }], [0.75, { ...guard, ...stand, s: [0.12, 0.7, 0], ra: [0.1, 0, 1], rf: [0.05, 0, 1], la: [0.7, -0.5, -0.6], lf: [0.2, 0.2, 0.9], hy: -0.025 }], [1, { ...guard, ...stand }]] },
  2: { d: 0.46, k: [[0, { ...guard, ...stand, h: 0 }], [0.18, { ...guard, h: 0.9, s: [0.05, 0.3, 0.15], rl: [-0.8, -0.25, 0.35], rs: [0.1, -0.7, -0.6], ll: [0.1, -1, 0], ls: [0, -1, 0], hy: 0.02 }], [0.36, { ...guard, h: 2.6, s: [-0.1, 0, 0.42], rl: [-1, 0.12, 0.15], rs: [-1, 0.16, 0.1], ll: [0.15, -1, 0], ls: [0.1, -1, 0], la: [0.95, 0.1, 0.1], lf: [0.8, 0.5, 0.2], hy: 0.06 }], [0.72, { ...guard, h: 5.4, s: [-0.05, 0, 0.36], rl: [-1, 0.05, 0.1], rs: [-1, -0.05, 0], ll: [0.15, -1, 0], ls: [0.1, -1, 0], la: [0.95, 0, 0.1], lf: [0.8, 0.4, 0.2], hy: 0.04 }], [1, { ...guard, ...stand, h: 6.2832 }]] },
  3: { d: 0.44, k: [[0, { ...guard, ...stand }], [0.2, { ...stand, s: [-0.22, -0.7, 0], ra: [-0.55, 0.95, -0.4], rf: [-0.2, 1, -0.3], la: [0.5, -0.1, 0.9], lf: [0.1, 0.1, 1], hy: 0.03 }], [0.42, { ...stand, s: [0.38, 0.75, 0], ra: [0.45, -0.25, 1], rf: [0.65, -0.3, 0.8], la: [0.8, -0.4, -0.7], lf: [0.7, -0.4, -0.7], hy: -0.05 }], [0.8, { ...stand, s: [0.34, 0.8, 0], ra: [0.6, -0.5, 0.75], rf: [0.8, -0.4, 0.5], la: [0.8, -0.4, -0.7], lf: [0.7, -0.4, -0.7], hy: -0.05 }], [1, { ...guard, ...stand }]] },
  ult: { d: 1.25, f: 'smirk', k: [[0, { ...stand, ra: [-0.4, 0.6, 0.6], rf: [-0.1, 1, 0.2] }], [0.2, { ...stand, s: [-0.2, -0.2, 0], hd: [-0.25, 0, 0], ra: [-0.25, 1, -0.1], rf: [0.05, 1, 0], la: [0.8, -0.5, 0.1], lf: [0.6, -0.5, 0.5], hy: 0.05 }], [0.34, { s: [0.85, 0.25, 0], hd: [-0.55, 0, 0], ra: [-0.1, -0.85, 0.7], rf: [0, -1, 0.35], la: [0.9, 0.1, -0.5], lf: [0.7, 0.5, -0.4], rl: [-0.45, -0.35, 0.3], rs: [-0.2, -0.55, -0.9], ll: [0.35, -0.3, 0.95], ls: [0.1, -1, -0.2], hy: -0.13 }], [0.82, { s: [0.82, 0.25, 0], hd: [-0.55, 0, 0], ra: [-0.1, -0.85, 0.7], rf: [0, -1, 0.35], la: [0.9, 0.1, -0.5], lf: [0.7, 0.5, -0.4], rl: [-0.45, -0.35, 0.3], rs: [-0.2, -0.55, -0.9], ll: [0.35, -0.3, 0.95], ls: [0.1, -1, -0.2], hy: -0.13 }], [1, { ...guard, ...stand }]] },
  bow: { d: 0.5, k: [[0, { ...stand, s: [0, -1.1, 0], la: [0.1, 0.05, 1], lf: [0, 0.05, 1], ra: [-0.75, 0.05, -0.7], rf: [0.5, 0.05, 0.9] }], [0.16, { ...stand, s: [-0.05, -1.15, 0], la: [0.1, 0.1, 1], lf: [0, 0.1, 1], ra: [-0.8, 0.1, -0.8], rf: [-0.7, 0.2, -0.8] }], [0.7, { ...stand, s: [-0.05, -1.1, 0], la: [0.1, 0.1, 1], lf: [0, 0.1, 1], ra: [-0.8, 0.1, -0.7], rf: [-0.7, 0.2, -0.7] }], [1, { ...guard, ...stand }]] },
  sip: { d: 0.95, f: 'shut', cup: 1, k: [[0, { ra: [-0.4, -0.7, 0.5], rf: [0.1, 0.3, 1] }], [0.25, { ra: [-0.55, -0.15, 0.85], rf: [0.42, 0.84, 0.42], hd: [-0.08, 0, 0], la: [0.65, -0.75, -0.1], lf: [-0.3, -0.5, 0.6] }], [0.6, { s: [-0.16, 0, 0], ra: [-0.55, 0.1, 0.85], rf: [0.45, 0.88, 0.32], hd: [-0.42, 0, 0], la: [0.65, -0.75, -0.1], lf: [-0.3, -0.5, 0.6] }], [0.74, { s: [-0.12, 0, 0], ra: [-0.55, 0.1, 0.85], rf: [0.45, 0.88, 0.32], hd: [-0.36, 0, 0], la: [0.65, -0.75, -0.1], lf: [-0.3, -0.5, 0.6] }], [0.88, { s: [0.22, 0, 0], hd: [0.05, 0, 0], ra: [-0.9, -0.45, 0.2], rf: [-0.4, 0.85, 0.4], la: [0.9, -0.45, 0.2], lf: [0.4, 0.85, 0.4], hy: -0.03 }], [1, { ...guard }]] },
};
// m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
export function strike(THREE, D, m, t) {
  const M = MOVES[m], q = t / M.d; if (q >= 1) { if (D.cup) D.cup.visible = false; return false; } let i = 0; while (i < M.k.length - 2 && q > M.k[i + 1][0]) i++; const [a, A] = M.k[i], [b, B] = M.k[i + 1]; let f = Math.min(1, (q - a) / (b - a)); f = f * f * (3 - 2 * f);
  if (!D.undo) { const l = Object.values(D.bones).map((b) => [b, b.quaternion.clone()]), h = D.bones.Hips.position, y = h.y; D.undo = () => { for (const [b, v] of l) b.quaternion.copy(v); h.y = y; }; } // 다음 장면 전에 되돌려요
  const w = Math.min(1, q / 0.1, (1 - q) / 0.18), Q = THREE.Quaternion, V = THREE.Vector3, bones = D.bones, mix = (k, z) => { const u = A[k] || B[k], v = B[k] || A[k]; return u ? u.map((n, j) => n + (v[j] - n) * f) : z; }, E = new THREE.Euler(), put = (n, r, ww = w) => bones[n].quaternion.slerp(new Q().setFromEuler(E.set(r[0], r[1], r[2], 'YXZ')), ww);
  if (A.h != null || B.h != null) { const h0 = A.h ?? B.h, h1 = B.h ?? A.h; put('Hips', [0, h0 + (h1 - h0) * f, 0], 1); } const hy = (A.hy || 0) + ((B.hy || 0) - (A.hy || 0)) * f; bones.Hips.position.y += hy * w;
  const s = mix('s', [0, 0, 0]); put('Spine', [s[0] * 0.45, s[1] * 0.4, s[2] * 0.5]); put('Spine1', [s[0] * 0.55, s[1] * 0.6, s[2] * 0.5]); const hd = mix('hd', [0, 0, 0]); put('Head', [hd[0] - s[0] * 0.4, hd[1] - s[1] * 0.75, hd[2] - s[2] * 0.6]);
  // 팔다리: 몸 전체를 기준으로 가리킬 쪽을 정해요. 다리는 골반을 따라 돌아요
  const hip = bones.Hips.quaternion.clone(), chest = hip.clone().multiply(bones.Spine.quaternion).multiply(bones.Spine1.quaternion); let par = null;
  for (const k of ['ra', 'rf', 'la', 'lf', 'rl', 'rs', 'll', 'ls']) { const leg = k[1] === 'l' || k[1] === 's', up = k[1] === 'a' || k[1] === 'l'; if (up) par = leg ? hip.clone() : chest.clone(); const d = mix(k), bo = bones[J[k][0]]; if (d) { const v = new V(...d).normalize(); if (leg) v.applyQuaternion(hip); const rest = new V(...J[k][1]).normalize(), to = v.applyQuaternion(par.clone().invert()); bo.quaternion.slerp(new Q().setFromUnitVectors(rest, to), w); } par.multiply(bo.quaternion); }
  if (D.cup) D.cup.visible = !!M.cup && q < 0.8; return true;
}
export function prep(THREE, g) {
  const S = g.scene, tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }, two = THREE.DoubleSide, faces = {}, eye = { value: 0.30 };
  const faceM = (mode) => faces[mode] || (faces[mode] = mat(THREE, 'face', 0xffffff, 'vec4 gl=texture2D(uGlow,bU);em+=gl.rgb*uEye*1.6+col*vec3(.24,.16,.15);', { map: tex(face(mode)), uv: 1, decl: 'uniform sampler2D uGlow;uniform float uEye;', u: { uGlow: { value: tex(face(mode, true)) }, uEye: eye } }));
  const M = {
    face: faceM('base'), skin: mat(THREE, 'skin', 0xf8d7bb, 'em+=col*vec3(.24,.16,.15);'), hair: mat(THREE, 'hair', 0xffffff, HAIR, { uv: 1, move: 'float hk=smoothstep(-.22,-.40,position.z);transformed+=normal*hk*sin(uB*1.8+position.y*14.)*.003;' }),
    jacket: mat(THREE, 'jacket', 0xffffff, 'vec4 t=texture2D(uTex,vec2(bU.x,1.-bU.y));float n=bf(bP*vec3(60.,22.,60.));col=mix(vec3(.022,.021,.032),vec3(.060,.056,.078),n);col=mix(col,vec3(.56,.020,.040),clamp(t.r*1.05,0.,1.));col=mix(col,vec3(.80,.78,.76),clamp(t.g,0.,1.)*.9);em+=vec3(.34,.30,.46)*fr*.30+vec3(.5,.01,.02)*t.r*.12;', { uv: 1, side: two, u: { uTex: { value: strokes(THREE) } }, decl: 'uniform sampler2D uTex;' }),
    lining: mat(THREE, 'lining', 0xffffff, 'float n=bf(bP*vec3(20.,9.,20.));col=mix(vec3(.30,.012,.030),vec3(.60,.030,.050),n);em+=col*.22;', { side: two }), trim: mat(THREE, 'trim', 0xffffff, 'col=mix(vec3(.62,.36,.13),vec3(1.,.80,.44),.5+.5*normalize(vNormal).y);em+=vec3(.9,.6,.25)*(fr*.35+.06);'),
    tunic: mat(THREE, 'tunic', 0xffffff, 'col=vec3(.74,.70,.64)*(.90+.10*sin(bP.y*190.+bP.x*30.));'), band: mat(THREE, 'band', 0xffffff, 'float l=fract(bU.y*6.5+bU.x*1.);col=mix(vec3(.88,.84,.77),vec3(.58,.52,.47),smoothstep(.80,1.,l)*.9+smoothstep(.12,0.,l)*.35);col*=.93+.07*bn(bP*320.);em+=col*.08;', { uv: 1, side: two }),
    pants: mat(THREE, 'pants', 0xffffff, 'col=mix(vec3(.030,.028,.042),vec3(.070,.064,.088),bf(bP*vec3(34.,8.,34.)));em+=vec3(.30,.28,.42)*fr*.22;'), boot: mat(THREE, 'boot', 0x17141d, 'em+=vec3(.3,.28,.4)*fr*.25;'), sole: mat(THREE, 'sole', 0xe9e0d2, ''),
    red: mat(THREE, 'red', 0xffffff, 'float n=bn(bP*vec3(90.,24.,90.));col=mix(vec3(.46,.010,.028),vec3(.80,.045,.060),n*.7+.2);em+=col*.14+vec3(1.,.25,.2)*fr*.18;', { side: two }), mask: mat(THREE, 'mask', 0xffffff, 'em+=col*.14+vec3(1.)*fr*.10;', { map: maskArt(THREE), uv: 1, side: two }), bell: mat(THREE, 'bell', 0xffffff, 'col=mix(vec3(.62,.34,.08),vec3(1.,.82,.40),.5+.5*normalize(vNormal).y);em+=vec3(1.,.7,.3)*fr*.5;'),
  };
  S.updateMatrixWorld(true); const B = {}; S.traverse((o) => { if (o.isBone) B[o.name] = o; }); S.traverse((o) => { if (!o.isMesh) return; const n = o.material.name; o.material = M[n] || M.skin; o.name = 'by_' + n; o.castShadow = true; o.frustumCulled = false; });
  const N = 24, e = new THREE.Euler(), q = new THREE.Quaternion(), s = Math.sin, clip = (name, len, rot, mov = {}) => {
    const ts = Array.from({ length: N + 1 }, (_, i) => i / N * len), tr = []; for (const [b, f] of Object.entries(rot)) { const v = []; for (let i = 0; i <= N; i++) q.setFromEuler(e.set(...f(i / N * Math.PI * 2))).toArray(v, i * 4); tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', ts, v)); }
    for (const [b, f] of Object.entries(mov)) { const v = []; for (let i = 0; i <= N; i++) { const d = f(i / N * Math.PI * 2), p = B[b].position; v.push(p.x + d[0], p.y + d[1], p.z + d[2]); } tr.push(new THREE.VectorKeyframeTrack(b + '.position', ts, v)); } return new THREE.AnimationClip(name, len, tr); };
  // 서 있기: 주먹을 가볍게 쥐고 숨을 고르는 자세. 달리기: 몸을 낮추고 팔을 뒤로 흘려요
  const idle = clip('idle', 3.2, { Hips: (t) => [0, -0.12, s(t) * 0.01], Spine: (t) => [0.04 + s(t) * 0.014, 0.05, 0], Spine1: (t) => [s(t - 0.4) * 0.026, 0.06 + s(t) * 0.02, 0], Head: (t) => [-0.02 + s(t - 0.8) * 0.02, 0.02 + s(t) * 0.04, 0.03 + s(t - 0.5) * 0.015], Tail: (t) => [s(t - 1) * 0.05, 0, s(t - 0.7) * 0.06], Tail2: (t) => [s(t - 1.7) * 0.08, 0, s(t - 1.4) * 0.10], HairL: (t) => [s(t - 1) * 0.04, 0, s(t - 1.3) * 0.04], HairR: (t) => [s(t - 1.4) * 0.04, 0, -s(t - 0.9) * 0.04], RightArm: (t) => [-0.10 + s(t - 0.4) * 0.04, 0, -0.06 - s(t) * 0.03], LeftArm: (t) => [-0.34 + s(t - 0.4) * 0.04, 0, 0.08 + s(t) * 0.03], RightForeArm: (t) => [-0.62 + s(t - 0.8) * 0.05, 0, 0.10], LeftForeArm: (t) => [-1.05 + s(t - 0.8) * 0.05, 0, -0.30], RightUpLeg: () => [0.10, 0, -0.10], LeftUpLeg: () => [-0.16, 0, 0.10], RightLeg: () => [0.10, 0, 0], LeftLeg: () => [0.14, 0, 0], CoatB: (t) => [0.05 + s(t - 1) * 0.05, 0, 0], CoatL: (t) => [s(t - 1.2) * 0.05, 0, 0.03 + s(t - 0.8) * 0.04], CoatR: (t) => [s(t - 1.5) * 0.04, 0, -0.03 - s(t - 1.1) * 0.03] }, { Hips: (t) => [0, s(t) * 0.005 - 0.006, 0] });
  const leg = (o) => (t) => [-s(t + o) * 0.74, 0, 0], knee = (o) => (t) => [Math.max(0, Math.cos(t + o)) * 1.05 + 0.10, 0, 0];
  const run = clip('run', 0.54, { Hips: (t) => [0.20, s(t) * 0.12, 0], Spine: (t) => [0.14, -s(t) * 0.08, 0], Spine1: (t) => [0.08, -s(t) * 0.12, 0], Head: (t) => [-0.32 + s(t * 2) * 0.02, s(t) * 0.05, 0], Tail: (t) => [0.42 + s(t * 2 - 1) * 0.08, 0, s(t) * 0.08], Tail2: (t) => [0.36 + s(t * 2 - 1.8) * 0.14, 0, s(t - 0.8) * 0.16], HairL: (t) => [0.25 + s(t * 2 - 0.6) * 0.07, 0, 0.05], HairR: (t) => [0.25 + s(t * 2 - 1.2) * 0.07, 0, -0.05], RightUpLeg: leg(0), LeftUpLeg: leg(Math.PI), RightLeg: knee(0), LeftLeg: knee(Math.PI), RightFoot: (t) => [s(t) * 0.25, 0, 0], LeftFoot: (t) => [-s(t) * 0.25, 0, 0], RightArm: (t) => [0.15 + s(t) * 0.75, 0, -0.06], LeftArm: (t) => [0.15 - s(t) * 0.75, 0, 0.06], RightForeArm: (t) => [-1.05 + s(t) * 0.2, 0, 0.1], LeftForeArm: (t) => [-1.05 - s(t) * 0.2, 0, -0.1], CoatB: (t) => [0.55 + s(t * 2 - 1) * 0.14, 0, s(t) * 0.05], CoatL: (t) => [0.42 + s(t) * 0.18, 0, 0.12], CoatR: (t) => [0.34 - s(t) * 0.14, 0, -0.12] }, { Hips: (t) => [0, Math.abs(s(t)) * 0.024 - 0.012, 0] });
  // 붉은 한 모금에서만 보이는 잔 (오른손)
  const cup = new THREE.Group(), pts = [[0.001, 0], [0.012, 0], [0.011, 0.010], [0.030, 0.018], [0.042, 0.036], [0.039, 0.036], [0.028, 0.022], [0.001, 0.018]].map(([a, b]) => new THREE.Vector2(a, b)), c0 = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), new THREE.MeshLambertMaterial({ color: 0x1b1620, emissive: 0x2a1016, side: two })), c1 = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), new THREE.MeshBasicMaterial({ color: 0xb01028 })); c1.rotation.x = -Math.PI / 2; c1.position.y = 0.032; cup.add(c0, c1); cup.name = 'by_cup'; cup.visible = false; cup.position.set(0.028, -0.030, 0.030); cup.rotation.set(2.4, 0, 0.7); B.RightHand.add(cup);
  const names = Object.fromEntries(Object.keys(B).map((n) => [n, n])); return { scene: S, idle, run, names, face: faceM, eye, strike };
}
