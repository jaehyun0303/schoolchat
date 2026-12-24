// 별하 모델 준비: 우주가 흐르는 머리카락, 별자리 로브, 은하 눈, 행성 고리, 그리고 동작
// 모양은 byeolha.glb (직접 빚은 오리지널 모델), 색과 무늬는 모두 여기서 셰이더와 캔버스로 만들어요
const T = { value: 0 }, tick = () => { T.value = (performance.now() / 1000) % 900; }, R = (n) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };
export const TIME = T;
const NOISE = `float bh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bf(vec3 p){return bn(p)*.52+bn(p*2.1+3.)*.29+bn(p*4.3+7.)*.19;}
float bs(vec3 p,float d,float t){vec3 i=floor(p),f=fract(p)-.5;float r=bh(i+3.7);vec3 o=(vec3(bh(i+1.3),bh(i+5.1),bh(i+9.2))-.5)*.5;float q=length(f-o);return step(d,r)*smoothstep(.2,.0,q)*(.55+.45*sin(t*(1.5+r*4.)+r*60.));}`;
// Lambert에 무늬를 얹어요. body는 bP(처음 자세의 자리), vUv2, fr(테두리)로 col(색)과 em(빛)을 정해요
function mat(THREE, name, base, body, o = {}) {
  const m = new THREE.MeshLambertMaterial({ color: base, side: o.side ?? THREE.FrontSide, map: o.map || null, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true });
  m.onBeforeRender = tick; m.customProgramCacheKey = () => 'byeolha' + name;
  m.onBeforeCompile = (s) => {
    s.uniforms.uB = T; Object.assign(s.uniforms, o.u || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 bP;varying vec2 bU;uniform float uB;${o.uv ? '' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nbP=position;bU=${o.uv ? 'uv' : 'vec2(0.)'};${o.move || ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 bP;varying vec2 bU;uniform float uB;${o.decl || ''}${NOISE}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 col=diffuseColor.rgb,em=vec3(0.);float fr=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.4);${body}diffuseColor.rgb=col;totalEmissiveRadiance+=em;}`);
  };
  if (o.uv) m.defines = { USE_UV: '' }; return m;
}
const HAIR = `float tp=bU.x,mid=smoothstep(.12,.62,tp);vec3 q=vec3(bP.x*4.2,bP.y*3.+uB*.045,bP.z*4.2);float a=bf(q+bf(q*1.3+uB*.03)*1.2),b=bf(q*1.6+vec3(4.,-uB*.04,2.));
col=mix(vec3(.007,.012,.070),vec3(.014,.020,.115),a);col=mix(col,vec3(.110,.022,.270),smoothstep(.34,.62,a)*(.35+.65*mid));col=mix(col,vec3(.270,.040,.420),smoothstep(.50,.74,b)*(.25+.75*mid)*.8);
float ln=abs(bf(q*vec3(1.1,.8,1.1)+vec3(7.,1.,3.))*2.-1.),bolt=exp(-ln*26.),halo=exp(-ln*9.)*smoothstep(.42,.62,a)*(.25+.75*mid);col=mix(col,vec3(.06,.18,.62),halo*.5);em+=vec3(.45,.75,1.)*bolt*smoothstep(.42,.60,a)*(.3+.7*mid)*.75+vec3(.55,.25,.95)*halo*.08;
float cy=smoothstep(.66,.97,tp);col=mix(col,vec3(.02,.42,.72),cy*.9);col=mix(col,vec3(.12,.95,1.),smoothstep(.80,1.,tp)*.85);em+=vec3(.05,.62,.85)*cy*cy*.75;
vec3 g=bP*38.;g.y+=uB*.12;float s=bs(g,.72,uB)*1.2+bs(g*2.1+5.,.66,uB*1.3)*.9;em+=vec3(.92,.95,1.)*s*(1.-cy*.6)*1.5;
vec3 N=normalize(vNormal),Vv=normalize(vViewPosition);float hl=pow(max(dot(N,normalize(Vv+vec3(-.25,.85,.25))),0.),26.);em+=vec3(.26,.32,.85)*hl*.20+vec3(.16,.26,.95)*fr*.36+col*.26;`;
const CLOTH = (c, tex) => `float n=bf(bP*9.+vec3(0.,uB*.03,0.));vec3 d0=${c};col=mix(d0,d0*vec3(1.9,1.5,1.7),smoothstep(.35,.75,n));col=mix(col,vec3(.20,.10,.42),smoothstep(.56,.8,n)*.55);${tex ? `vec4 t=texture2D(uTex,${tex});float tw=.75+.25*sin(uB*1.7+bP.x*40.+bP.y*23.);col=mix(col,vec3(1.,.80,.42),t.r*.92);em+=vec3(1.,.72,.32)*t.r*.42*tw+vec3(.75,.88,1.)*t.g*1.25*(.6+.4*sin(uB*2.3+bP.x*60.+bP.y*41.));` : ''}em+=vec3(.16,.26,.75)*fr*.55+col*.10;`;
// 별자리 그림: 빨강 = 금빛 선과 별, 초록 = 작은 별
const CONS = [[[0, 0], [0.9, 0.35], [1.7, 0.1], [2.5, 0.75], [2.2, 1.7], [3.4, 1.9], [3.6, 0.95], [2.5, 0.75]], [[0, 0.4], [0.8, 0], [1.6, 0.5], [2.3, 0], [3.1, 0.5]], [[0, 0], [0.5, 0.9], [0.3, 1.8], [1.3, 1.5], [0.5, 0.9]], [[0, 1.2], [0.8, 0.7], [1.7, 0.9], [2.1, 0], [1.7, 0.9], [2.4, 1.7]], [[0.8, 0], [0, 0.8], [0.8, 1.7], [1.6, 0.8], [0.8, 0], [0.8, 1.7]]];
function stars(THREE, w, h, k, seed, moons) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
  const star = (X, Y, r, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * 0.27 : r; x[i ? 'lineTo' : 'moveTo'](X + Math.sin(a) * d, Y - Math.cos(a) * d); } x.fill(); };
  for (let i = 0; i < w * h / 1500; i++) { x.fillStyle = `rgba(0,255,0,${0.25 + R(i + seed) * 0.75})`; x.beginPath(); x.arc(R(i * 1.3 + seed) * w, R(i * 2.1 + seed + 5) * h, 0.8 + R(i + 9) ** 4 * 2.6, 0, 7); x.fill(); }
  const cols = Math.round(w / (k * 5)), rows = Math.max(1, Math.round(h / (k * 3)));
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const id = q * 3 + r * 7 + seed, p = CONS[Math.floor(R(id) * CONS.length)], X = (q + 0.18 + R(id + 1) * 0.3 + (r % 2) * 0.3) * w / cols, Y = (r + 0.2 + R(id + 2) * 0.22) * h / rows, a = (R(id + 3) - 0.5) * 0.9, P = p.map(([u, v]) => [X + (u * Math.cos(a) - v * Math.sin(a)) * k, Y + (u * Math.sin(a) + v * Math.cos(a)) * k]);
    for (const dx of [0, -w]) { x.strokeStyle = 'rgba(255,0,0,.72)'; x.lineWidth = k * 0.055; x.beginPath(); P.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u + dx, v)); x.stroke(); P.forEach(([u, v], i) => star(u + dx, v, k * (0.2 + 0.15 * R(id + i * 5)), '#f00')); } }
  if (moons) for (let i = 0; i < moons; i++) { const X = (i + 0.5) * w / moons, Y = h * 0.86; star(X, Y, k * 0.62, '#f00'); for (const d of [0.32, 0.68]) { x.fillStyle = '#f00'; x.beginPath(); x.arc(X + d * w / moons, Y, k * 0.09, 0, 7); x.fill(); } star(X + w / moons / 2, Y, k * 0.3, '#f00'); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// ----- 얼굴: 표정마다 한 장씩 그려요. k = 색 그림, e = 빛나는 부분만 -----
const FN = 1024;
function face(mode, glow) {
  const c = document.createElement('canvas'); c.width = c.height = FN; const x = c.getContext('2d'), P = (u, v) => [(u + 0.2) / 0.4 * FN, (0.9 - v) / 0.4 * FN], K = FN / 0.4;
  x.fillStyle = glow ? '#000' : '#ffdcc2'; x.fillRect(0, 0, FN, FN); x.lineCap = x.lineJoin = 'round';
  if (!glow) for (const s of [-1, 1]) { const [X, Y] = P(s * 0.092, 0.606), g = x.createRadialGradient(X, Y, 0, X, Y, 0.032 * K); g.addColorStop(0, 'rgba(255,120,110,.26)'); g.addColorStop(1, 'rgba(255,120,110,0)'); x.fillStyle = g; x.fillRect(X - 200, Y - 200, 400, 400); }
  const open = { base: 0.94, smirk: 0.80, awe: 1.12, hurt: 0.66, shut: 0 }[mode], EY = 0.648;
  for (const s of [-1, 1]) {
    const [X, Y] = P(s * 0.071, EY), W = 0.0385 * K, H0 = 0.0365 * K, H = H0 * open; x.save(); x.translate(X, Y); x.scale(s, 1); // +x = 얼굴 바깥쪽
    const top = () => { x.moveTo(-W * 1.0, H * 0.34); x.bezierCurveTo(-W * 0.86, -H * 0.62, -W * 0.18, -H * 1.12, W * 0.38, -H * 0.98); x.bezierCurveTo(W * 0.74, -H * 0.88, W * 0.96, -H * 0.52, W * 1.04, -H * 0.10); };
    if (open) {
      x.save(); x.beginPath(); top(); x.bezierCurveTo(W * 0.98, H * 0.52, W * 0.62, H * 0.96, W * 0.08, H * 1.0); x.bezierCurveTo(-W * 0.44, H * 1.0, -W * 0.84, H * 0.78, -W * 1.0, H * 0.34); x.closePath();
      if (!glow) { const g = x.createLinearGradient(0, -H, 0, H); g.addColorStop(0, '#b9b4dc'); g.addColorStop(0.38, '#f6f3ff'); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fill(); } x.clip();
      // 은하 눈: 짙은 남색 테두리, 보라와 파랑, 가운데서 휘도는 은하
      const r = H0 * 0.86, cx = -W * 0.02, cy = -H * 0.02; x.save(); x.translate(cx, cy); x.beginPath(); x.arc(0, 0, r, 0, 7); x.clip(); let g = x.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#150c46'); g.addColorStop(0.45, '#3a2590'); g.addColorStop(0.78, '#3f6fdc'); g.addColorStop(1, '#7fd2ff'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2);
      x.globalCompositeOperation = 'lighter'; for (let a = 0; a < 2; a++) for (let i = 0; i < 90; i++) { const q = i / 90, an = a * Math.PI + q * 5.4 - 0.6, d = r * (0.08 + q * 0.62), X1 = s * Math.cos(an) * d, Y1 = Math.sin(an) * d * 0.88, w = r * (0.17 - q * 0.07); g = x.createRadialGradient(X1, Y1, 0, X1, Y1, w); g.addColorStop(0, ['rgba(255,190,205,.24)', 'rgba(190,175,255,.22)'][a]); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X1 - w, Y1 - w, w * 2, w * 2); }
      g = x.createRadialGradient(0, 0, 0, 0, 0, r * 0.30); g.addColorStop(0, 'rgba(255,248,226,1)'); g.addColorStop(0.4, 'rgba(255,205,170,.7)'); g.addColorStop(1, 'rgba(255,130,200,0)'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2);
      for (let i = 0; i < 34; i++) { const a = R(i + 2) * 6.28, d = Math.sqrt(R(i + 60)) * r * 0.92; x.fillStyle = `rgba(255,255,255,${0.35 + R(i) * 0.6})`; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + R(i + 30) ** 3 * 2.6, 0, 7); x.fill(); } x.globalCompositeOperation = 'source-over';
      x.strokeStyle = glow ? '#20146a' : '#120a38'; x.lineWidth = r * 0.17; x.beginPath(); x.arc(0, 0, r * 0.94, 0, 7); x.stroke(); x.restore();
      if (!glow) { g = x.createLinearGradient(0, -H * 1.05, 0, -H * 0.25); g.addColorStop(0, 'rgba(14,8,46,.72)'); g.addColorStop(1, 'rgba(14,8,46,0)'); x.fillStyle = g; x.fillRect(-W * 2, -H * 1.3, W * 4, H * 1.2); }
      x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-s * r * 0.34, -r * 0.42, r * 0.17, r * 0.20, 0, 0, 7); x.fill(); x.beginPath(); x.arc(s * r * 0.42, r * 0.44, r * 0.085, 0, 7); x.fill(); x.restore();
    }
    if (!glow) {
      if (open) { x.fillStyle = '#170f30'; x.beginPath(); x.moveTo(-W * 1.05, H * 0.40); x.bezierCurveTo(-W * 0.94, -H * 0.72, -W * 0.20, -H * 1.34, W * 0.42, -H * 1.20); x.bezierCurveTo(W * 0.82, -H * 1.10, W * 1.08, -H * 0.74, W * 1.34, -H * 0.50); x.bezierCurveTo(W * 1.22, -H * 0.34, W * 1.14, -H * 0.16, W * 1.07, H * 0.06); x.bezierCurveTo(W * 0.96, -H * 0.40, W * 0.72, -H * 0.78, W * 0.36, -H * 0.88); x.bezierCurveTo(-W * 0.20, -H * 1.0, -W * 0.78, -H * 0.52, -W * 1.05, H * 0.40); x.fill();
        x.strokeStyle = 'rgba(96,52,62,.8)'; x.lineWidth = K * 0.0013; x.beginPath(); x.moveTo(-W * 0.36, H * 1.02); x.quadraticCurveTo(W * 0.40, H * 1.16, W * 0.92, H * 0.44); x.stroke(); x.strokeStyle = 'rgba(176,106,92,.75)'; x.lineWidth = K * 0.0014; x.beginPath(); x.moveTo(-W * 0.78, -H * 0.86); x.quadraticCurveTo(-W * 0.06, -H * 1.62, W * 0.98, -H * 1.08); x.stroke(); }
      else { x.strokeStyle = '#170f30'; x.lineWidth = K * 0.0046; x.beginPath(); x.moveTo(-W * 0.92, 0); x.quadraticCurveTo(W * 0.1, W * 0.55, W * 1.12, -W * 0.08); x.stroke(); }
      // 굵고 곧은 눈썹: 안쪽이 낮아요
      const up = { base: 0, smirk: s > 0 ? 0.010 : -0.002, awe: 0.011, hurt: -0.002, shut: 0.001 }[mode] * K, inn = { base: 0, smirk: -0.003, awe: 0.004, hurt: -0.005, shut: 0 }[mode] * K, B = -0.0465 * K - up; x.fillStyle = '#1b1440'; x.beginPath(); x.moveTo(-W * 0.90, B - inn - K * 0.0005); x.bezierCurveTo(-W * 0.40, B - K * 0.0135, W * 0.40, B - K * 0.0205, W * 1.22, B - K * 0.0065); x.bezierCurveTo(W * 0.60, B - K * 0.0095, W * 0.02, B - K * 0.0030, -W * 0.72, B - inn + K * 0.0100); x.quadraticCurveTo(-W * 1.0, B - inn + K * 0.0085, -W * 0.90, B - inn - K * 0.0005); x.fill();
      for (const [u, v, d] of [[0.55, 1.50, 3.2], [0.98, 1.30, 2.3], [0.16, 1.62, 2]]) { x.fillStyle = 'rgba(255,255,255,.92)'; x.beginPath(); x.arc(W * u, H0 * v, d, 0, 7); x.fill(); } // 볼의 작은 별빛
    } x.restore();
  }
  if (!glow) { x.strokeStyle = '#7d3a3c'; x.lineWidth = K * 0.0026;
    if (mode === 'smirk') { x.beginPath(); x.moveTo(...P(-0.026, 0.574)); x.bezierCurveTo(...P(-0.006, 0.566), ...P(0.020, 0.568), ...P(0.040, 0.590)); x.bezierCurveTo(...P(0.030, 0.559), ...P(0.004, 0.551), ...P(-0.026, 0.574)); x.fillStyle = '#fffdfa'; x.fill(); x.stroke(); }
    else if (mode === 'awe') { x.fillStyle = '#7c2b3d'; x.beginPath(); x.ellipse(...P(0, 0.570), K * 0.010, K * 0.011, 0, 0, 7); x.fill(); } else if (mode === 'hurt') { x.beginPath(); x.moveTo(...P(-0.022, 0.570)); x.quadraticCurveTo(...P(0, 0.585), ...P(0.022, 0.570)); x.lineTo(...P(0.017, 0.563)); x.quadraticCurveTo(...P(0, 0.573), ...P(-0.017, 0.563)); x.closePath(); x.fillStyle = '#fff6f0'; x.fill(); x.stroke(); }
    else { x.beginPath(); x.moveTo(...P(-0.033, 0.576)); x.bezierCurveTo(...P(-0.014, 0.569), ...P(0.014, 0.568), ...P(0.034, 0.579)); x.stroke(); x.strokeStyle = 'rgba(190,100,90,.45)'; x.lineWidth = K * 0.0016; x.beginPath(); x.moveTo(...P(-0.009, 0.560)); x.quadraticCurveTo(...P(0, 0.557), ...P(0.009, 0.560)); x.stroke(); }
    const [X, Y] = P(0.001, 0.624); x.strokeStyle = 'rgba(206,120,96,.75)'; x.lineWidth = K * 0.0014; x.beginPath(); x.moveTo(X - 7, Y); x.quadraticCurveTo(X, Y + 7, X + 8, Y); x.stroke(); }
  return c;
}
export function prep(THREE, g) {
  const S = g.scene, tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }, robe = { uTex: { value: stars(THREE, 1024, 512, 34, 3, 12) } }, small = { uTex: { value: stars(THREE, 1024, 256, 30, 41, 0) } }, D2 = 'uniform sampler2D uTex;', two = THREE.DoubleSide;
  const NAVY = 'vec3(.018,.026,.115)', faces = {}, eye = { value: 0.30 };
  const faceM = (mode) => faces[mode] || (faces[mode] = mat(THREE, 'face', 0xffffff, 'vec4 gl=texture2D(uGlow,bU);em+=gl.rgb*uEye+col*vec3(.24,.17,.17);col*=vec3(1.,.985,.97);', { map: tex(face(mode)), uv: 1, decl: 'uniform sampler2D uGlow;uniform float uEye;', u: { uGlow: { value: tex(face(mode, true)) }, uEye: eye } }));
  const M = {
    face: faceM('base'), skin: mat(THREE, 'skin', 0xffe0c9, 'em+=col*vec3(.24,.17,.17);'), tunic: mat(THREE, 'tunic', 0xf3ecdf, 'col*=.93+.07*sin(bP.y*160.);'), pants: mat(THREE, 'pants', 0x1a1c44, ''), boot: mat(THREE, 'boot', 0x2a2258, 'em+=vec3(.2,.3,.9)*fr*.35;'),
    hair: mat(THREE, 'hair', 0xffffff, HAIR, { uv: 1, move: 'float hk=smoothstep(.59,.38,position.y);transformed+=normal*hk*sin(uB*1.8+position.x*12.+position.y*14.)*.003;' }),
    robe: mat(THREE, 'robe', 0xffffff, CLOTH(NAVY, 'vec2(bU.x*2.,1.-bU.y)'), { uv: 1, side: two, u: robe, decl: D2 }), robe2: mat(THREE, 'robe2', 0xffffff, CLOTH(NAVY), { side: two }), cape: mat(THREE, 'cape', 0xffffff, CLOTH('vec3(.045,.030,.20)', 'vec2(bU.x*1.,1.-bU.y)'), { uv: 1, side: two, u: small, decl: D2 }), sleeve: mat(THREE, 'sleeve', 0xffffff, CLOTH(NAVY, 'vec2(bU.x*.5,1.-bU.y)'), { uv: 1, side: two, u: small, decl: D2 }),
    lining: mat(THREE, 'lining', 0xffffff, 'float n=bf(bP*8.+vec3(uB*.05));col=mix(vec3(.05,.20,.42),vec3(.30,.10,.52),smoothstep(.35,.7,n));em+=col*.45+vec3(1.,.95,.8)*bs(bP*60.,.86,uB);', { side: two }),
    gold: mat(THREE, 'gold', 0xffc95c, 'col=mix(vec3(.80,.42,.09),vec3(1.,.80,.36),.5+.5*normalize(vNormal).y);em+=vec3(1.,.72,.3)*(fr*.55+.10);'), star: mat(THREE, 'star', 0xfff0b8, 'em+=vec3(1.,.80,.36)*(.42+.2*sin(uB*2.4));', { side: two }),
    ring: mat(THREE, 'ring', 0xffffff, 'float v=bU.y,a=bU.x*6.28318;float bd=bn(vec3(v*22.,1.,2.))*.6+bn(vec3(v*55.,4.,1.))*.4,gp=smoothstep(.02,.05,abs(v-.62));float d=bn(vec3(cos(a+uB*.25)*9.,sin(a+uB*.25)*9.,v*14.));col=mix(vec3(.20,.42,.85),vec3(1.,.74,.38),smoothstep(.3,.7,bd));em+=col*(.35+.35*d)+vec3(1.)*bs(vec3(cos(a+uB*.3)*30.,sin(a+uB*.3)*30.,v*9.),.86,uB)*1.2;diffuseColor.a=(.30+.60*bd)*gp;', { uv: 1, side: two, transparent: true, depthWrite: false }),
    planet: mat(THREE, 'planet', 0xffffff, 'float n=bf(vec3(bU.y*9.+bf(vec3(bU*6.,uB*.05))*1.3,bU.x*2.,3.));col=mix(vec3(.05,.42,.55),vec3(.98,.72,.42),smoothstep(.35,.68,n));em+=col*.22+vec3(.4,.8,1.)*fr*.7;', { uv: 1 })
  };
  S.updateMatrixWorld(true); const B = {}; S.traverse((o) => { if (o.isBone) B[o.name] = o; });
  let hair = null; S.traverse((o) => { if (!o.isMesh) return; const n = o.material.name; o.material = M[n] || M.skin; o.name = 'by_' + n; o.castShadow = n !== 'ring'; o.frustumCulled = false; if (n === 'hair') hair = o; if (n === 'ring') o.renderOrder = 2; });
  // 머리카락을 감싸는 별빛 기운: 바깥으로 조금 부풀린 겉껍질 두 겹
  const aura = new THREE.ShaderMaterial({ uniforms: { uB: T }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.BackSide, toneMapped: false, vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN,vV,bP;varying float tp;uniform float uB;void main(){bP=position;tp=uv.x;vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position+normal*(.003+.007*smoothstep(.60,.95,uv.x)+.003*sin(uB*2.+position.y*26.));
#include <skinning_vertex>
vN=normalMatrix*objectNormal;vec4 m=modelViewMatrix*vec4(transformed,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, fragmentShader: `varying vec3 vN,vV,bP;varying float tp;uniform float uB;${NOISE}void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=bf(bP*vec3(9.,6.,9.)+vec3(0.,uB*.35,0.));vec3 c=mix(vec3(.16,.30,1.),vec3(.75,.25,.95),smoothstep(.35,.65,n));float k=smoothstep(.62,.95,tp);gl_FragColor=vec4((mix(c*.25*n,vec3(.05,.72,1.)*(.75+.3*n),k))*pow(f,1.3)*(.25+.75*k),1.);}` });
  aura.onBeforeRender = tick; if (hair) { const a = new THREE.SkinnedMesh(hair.geometry, aura); a.name = 'by_aura'; a.bind(hair.skeleton, hair.bindMatrix); a.frustumCulled = false; a.renderOrder = 1; hair.parent.add(a);
    // 머리에서 피어올라 뒤로 흐르는 별가루 (머리뼈에 붙여요)
    const n = 90, pg = new THREE.BufferGeometry(), a4 = new Float32Array(n * 4), hp = hair.geometry.attributes.position, ps = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let j = Math.floor(R(i + 3) * hp.count); for (let k = 0; k < 9 && hp.getY(j) < 0.54; k++) j = Math.floor(R(i * 3 + k * 7) * hp.count); ps.set([hp.getX(j), hp.getY(j), hp.getZ(j)], i * 3); a4.set([R(i), R(i + 100), R(i + 200), R(i + 300)], i * 4); }
    pg.setAttribute('position', new THREE.BufferAttribute(ps, 3)); pg.setAttribute('iA', new THREE.BufferAttribute(a4, 4)); const pm = new THREE.ShaderMaterial({ uniforms: { uB: T, uH: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, toneMapped: false, vertexShader: 'attribute vec4 iA;uniform float uB,uH;varying float a,c;void main(){float t=fract(uB*(.22+iA.x*.22)+iA.y);vec3 p=position+vec3((iA.z-.5)*.10,t*(.05+iA.w*.12),-t*(.10+iA.x*.16))+vec3(sin(t*7.+iA.y*9.),cos(t*6.+iA.x*9.),0.)*.014;a=sin(t*3.1416)*(.55+.45*sin(uB*9.+iA.x*50.));c=iA.w;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=uH*length(modelMatrix[0].xyz)*projectionMatrix[1][1]*(.010+iA.z*iA.z*.022)/-m.z;}', fragmentShader: 'varying float a,c;void main(){vec2 q=abs(gl_PointCoord-.5)*2.;float r=length(q);if(r>1.)discard;float s=exp(-r*r*14.)*1.3+exp(-q.y*16.)*pow(1.-q.x,2.)*.8+exp(-q.x*16.)*pow(1.-q.y,2.)*.8;gl_FragColor=vec4(mix(vec3(.55,.85,1.),vec3(1.,.82,.45),step(.55,c))*s*a,1.);}' });
    const sz = new THREE.Vector2(); const pt = new THREE.Points(pg, pm); pt.name = 'by_dust'; pt.frustumCulled = false; pt.renderOrder = 3; pt.onBeforeRender = (r) => { tick(); pm.uniforms.uH.value = r.getDrawingBufferSize(sz).y * 0.5; }; const hb = B.Head, inv = new THREE.Vector3(); hb.getWorldPosition(inv); S.worldToLocal(inv); pt.position.copy(inv).negate(); hb.add(pt); }
  // ----- 동작: 뼈마다 돌리는 각도 (x 숙이기, y 돌기, z 기울기) -----
  const N = 24, e = new THREE.Euler(), q = new THREE.Quaternion(), s = Math.sin, tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.22), tqi = tq.clone().invert(), clip = (name, len, rot, mov = {}) => {
    const ts = Array.from({ length: N + 1 }, (_, i) => i / N * len), tr = []; for (const [b, f] of Object.entries(rot)) { const v = []; for (let i = 0; i <= N; i++) q.setFromEuler(e.set(...f(i / N * Math.PI * 2))).toArray(v, i * 4); if (b === 'Ring') for (let i = 0; i <= N; i++) q.fromArray(v, i * 4).premultiply(tq).multiply(tqi).toArray(v, i * 4); tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', ts, v)); }
    for (const [b, f] of Object.entries(mov)) { const v = []; for (let i = 0; i <= N; i++) { const d = f(i / N * Math.PI * 2), p = B[b].position; v.push(p.x + d[0], p.y + d[1], p.z + d[2]); } tr.push(new THREE.VectorKeyframeTrack(b + '.position', ts, v)); } return new THREE.AnimationClip(name, len, tr); };
  const spin = (k) => (t) => [0, 0, t * k];
  const idle = clip('idle', 4, { Hips: (t) => [0, 0, s(t) * 0.01], Spine: (t) => [0.01 + s(t) * 0.012, 0, 0], Spine1: (t) => [s(t - 0.4) * 0.022, s(t) * 0.02, 0], Head: (t) => [0.01 + s(t - 0.8) * 0.025, s(t) * 0.05, s(t - 0.5) * 0.02], HairB: (t) => [0.05 + s(t - 1.2) * 0.05, 0, s(t - 0.7) * 0.04], HairL: (t) => [s(t - 1) * 0.04, 0, 0.03 + s(t - 1.3) * 0.05], HairR: (t) => [s(t - 1.4) * 0.04, 0, -0.03 - s(t - 0.9) * 0.05], RightArm: (t) => [s(t - 0.4) * 0.03, 0, -0.03 - s(t) * 0.03], LeftArm: (t) => [s(t - 0.4) * 0.03, 0, 0.03 + s(t) * 0.03], RightForeArm: (t) => [-0.28 + s(t - 0.8) * 0.03, 0, 0], LeftForeArm: (t) => [-0.28 + s(t - 0.8) * 0.03, 0, 0], CoatB: (t) => [0.05 + s(t - 1) * 0.04, 0, 0], CoatL: (t) => [s(t - 1.2) * 0.03, 0, 0.03 + s(t - 0.8) * 0.03], CoatR: (t) => [s(t - 1.5) * 0.03, 0, -0.03 - s(t - 1.1) * 0.03], Ring: spin(1) }, { Hips: (t) => [0, s(t) * 0.004 - 0.002, 0] });
  const leg = (o) => (t) => [-s(t + o) * 0.62, 0, 0], knee = (o) => (t) => [Math.max(0, Math.cos(t + o)) * 0.95 + 0.08, 0, 0];
  const run = clip('run', 0.62, { Hips: (t) => [0.12, s(t) * 0.10, 0], Spine: (t) => [0.08, -s(t) * 0.06, 0], Spine1: (t) => [0.05, -s(t) * 0.10, 0], Head: (t) => [-0.16 + s(t * 2) * 0.02, s(t) * 0.05, 0], HairB: (t) => [0.50 + s(t * 2 - 1) * 0.08, 0, s(t) * 0.06], HairL: (t) => [0.35 + s(t * 2 - 0.6) * 0.07, 0, 0.10], HairR: (t) => [0.35 + s(t * 2 - 1.2) * 0.07, 0, -0.10], RightUpLeg: leg(0), LeftUpLeg: leg(Math.PI), RightLeg: knee(0), LeftLeg: knee(Math.PI), RightFoot: (t) => [s(t) * 0.25, 0, 0], LeftFoot: (t) => [-s(t) * 0.25, 0, 0], RightArm: (t) => [0.25 + s(t) * 0.55, 0, -0.10], LeftArm: (t) => [0.25 - s(t) * 0.55, 0, 0.10], RightForeArm: (t) => [-0.75 + s(t) * 0.15, 0, 0], LeftForeArm: (t) => [-0.75 - s(t) * 0.15, 0, 0], CoatB: (t) => [0.62 + s(t * 2 - 1) * 0.12, 0, s(t) * 0.05], CoatL: (t) => [0.34 + s(t) * 0.14, 0, 0.16], CoatR: (t) => [0.34 - s(t) * 0.14, 0, -0.16], Ring: spin(1) }, { Hips: (t) => [0, Math.abs(s(t)) * 0.022, 0] });
  const names = Object.fromEntries(['RightArm', 'RightForeArm', 'RightHand', 'Spine1', 'Head'].map((n) => [n, n])); return { scene: S, idle, run, names, face: faceM, eye };
}
