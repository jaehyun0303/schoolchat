// 디톡 레이서 · 레이서 R의 만화 모드 — 두 게임이 같이 써요
// ① 두 단계 그림자 ② 까만 외곽선 ③ 보라색 그늘 ④ 덩어리 나뭇잎 ⑤ 줄인 색 ⑥ 붓으로 칠한 하늘 ⑦ 그늘 점무늬 ⑧ 뭉게뭉게 먼지 ⑨ 속도선
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// 장소마다 쓰는 색 몇 가지. sky = 하늘 위·가운데·아래, cloud = 구름 밝은 곳·중간·그늘, shade = 그늘에 섞는 색, sun = 햇빛 색
export const PAL = {
  day: { sky: ['#4a6ee6', '#8fa8f5', '#ffd9b0'], cloud: ['#fff6e2', '#ffc7b8', '#b18be0'], shade: '#7a52c8', sun: '#fff2cf', fog: '#d9c4ee', road: '#c7aebf', line: '#ffd23f', grass: ['#7cc043', '#b9d94a'], leaf: ['#4fae4a', '#8cc63f', '#f0b429'], hill: ['#8d7fd6', '#b7a0e6'], rock: '#b79ab8', dirt: '#e0b48a', peak: '#ffe6d8' },
  dusk: { sky: ['#6a4bc4', '#e0709f', '#ffb45e'], cloud: ['#ffe2a8', '#ff9a86', '#8a4fb4'], shade: '#6e3aa8', sun: '#ffdfa0', fog: '#f0a08a', road: '#d79a84', line: '#ffe066', grass: ['#a8a03a', '#dba63c'], leaf: ['#e8512f', '#ff9a2e', '#ffc93c'], hill: ['#7a4fae', '#c0689c'], rock: '#a8708c', dirt: '#d98e5a', peak: '#ffc7a0' },
  night: { sky: ['#17184f', '#3a2f8c', '#8a55b8'], cloud: ['#8f86dc', '#5d4fb0', '#2c2570'], shade: '#4a3aa8', sun: '#cfd6ff', fog: '#4a3a92', road: '#6f68a8', line: '#ffe066', grass: ['#2f7a66', '#4a9a78'], leaf: ['#1f7a6a', '#2f9a80', '#5ab88e'], hill: ['#2f2a7a', '#4d409c'], rock: '#6a64a8', dirt: '#5d5590', peak: '#b8b8ff', dark: 1 },
  snow: { sky: ['#5d7be8', '#a9b4f7', '#ffd6c2'], cloud: ['#ffffff', '#ffd9d6', '#b0a0e8'], shade: '#7f7be6', sun: '#fff0dc', fog: '#dccdf2', road: '#eceefc', line: '#ffb02e', grass: ['#e6eaff', '#ffffff'], leaf: ['#3f9a8a', '#57b59a', '#2f8078'], hill: ['#8f92e0', '#c0b4ee'], rock: '#8d86b8', dirt: '#dfe2fa', peak: '#ffffff' },
  coast: { sky: ['#1f7be0', '#5fc0f2', '#ffe8b8'], cloud: ['#ffffff', '#ffe0c4', '#9fb4f0'], shade: '#5a5fd0', sun: '#fff6d6', fog: '#bfe3f2', road: '#d9c2b0', line: '#ffffff', grass: ['#6cc24a', '#b5db4e'], leaf: ['#2fae5a', '#6cc83f', '#b4d93a'], hill: ['#5f8fe0', '#8fb8f0'], rock: '#c9a08c', dirt: '#f2d08a', peak: '#e6f4ff', sea: ['#1c6fd6', '#2fb4d8', '#e9fbff'] },
  city: { sky: ['#1b1248', '#5a2a86', '#ff7a7a'], cloud: ['#c05fa8', '#7a3a98', '#35206a'], shade: '#4f2fa6', sun: '#ffd9f0', fog: '#7a3f96', road: '#665c9e', line: '#ffffff', grass: ['#5d559a', '#6f66ac'], leaf: ['#2fb08a', '#46c79a', '#7fe0a8'], hill: ['#3a2470', '#5d358c'], rock: '#6f66ac', dirt: '#574f92', peak: '#ffffff', dark: 1 },
  canyon: { sky: ['#7a4fc4', '#e07ab4', '#ffc59a'], cloud: ['#fff0dc', '#ffb8a8', '#b06ac4'], shade: '#74309c', sun: '#ffe6b8', fog: '#e59ac0', road: '#f4a860', line: '#fff2c4', grass: ['#f08a3e', '#ffb45a'], leaf: ['#7fc241', '#b4d63c', '#e0c038'], hill: ['#a8408c', '#d8688c'], rock: '#e0603a', dirt: '#f7b060', peak: '#ff9a6a' },
  spring: { sky: ['#6a8cf2', '#c3b4fa', '#ffd9e6'], cloud: ['#ffffff', '#ffd0de', '#c0a0ea'], shade: '#8a55c4', sun: '#fff2e0', fog: '#f2cfe6', road: '#d6b6cc', line: '#ffffff', grass: ['#86c74a', '#c4de58'], leaf: ['#ff9fc4', '#ffc0d8', '#ff84b0'], hill: ['#a08ce0', '#d4a8e0'], rock: '#b8a0b4', dirt: '#f0b8c4', peak: '#ffe6f0' },
  river: { sky: ['#5a7be6', '#c9a4e8', '#ffcf94'], cloud: ['#fff0cf', '#ffbfa4', '#a884d8'], shade: '#6a4fc0', sun: '#ffeec2', fog: '#f0c8b4', road: '#c7aebf', line: '#ffffff', grass: ['#8cbf45', '#d0cf52'], leaf: ['#ff9fc0', '#ff8a3a', '#ffc23c', '#e8543a', '#9ccc44'], hill: ['#8d7fd0', '#c79ad0'], rock: '#a99ab8', dirt: '#e0b88a', peak: '#ffe8d8', sea: ['#1f8f9e', '#36b8b4', '#f4fffb'] }
};
const NOISE = `float tH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float tN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tH(i),tH(i+vec2(1,0)),f.x),mix(tH(i+vec2(0,1)),tH(i+vec2(1,1)),f.x),f.y);}`;
// 색 수 줄이기: 밝기를 몇 칸으로 끊고 조금 더 진하게
const HEAD = `uniform float tId,tI,tPx;uniform vec3 tS,tW;
vec3 tFlat(vec3 c){c=pow(max(c,0.),vec3(.4545));float v=max(c.r,max(c.g,c.b)),q=max(.1,floor(v*7.+.5)/7.),g=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(g),c,1.18),0.)*q/max(v,.002);return pow(min(c,1.),vec3(2.2));}
float tDot(float r){vec2 p=gl_FragCoord.xy/tPx;p=fract(mat2(.7071,-.7071,.7071,.7071)*p)-.5;return 1.-smoothstep(r-.09,r+.09,length(p));}`;
// 빛을 받는 곳과 그늘, 딱 두 단계. 그늘은 보라색이고 작은 점이 찍혀요
const CEL = `{vec3 tB=tFlat(diffuseColor.rgb);float tK=dot(reflectedLight.directDiffuse,vec3(.3,.59,.11))*3.14159/max(dot(material.diffuseColor,vec3(.3,.59,.11)),1e-4)*tI,tA=max(fwidth(tK),.02),tL=smoothstep(.27-tA,.27+tA,tK);
vec3 tG=mix(tB*tS*1.25,tS*(.23+.62*dot(tB,vec3(.3,.45,.25))),.62);tG*=1.-.4*tDot(mix(.36,.24,clamp(tK*4.,0.,1.)));
outgoingLight=mix(tG,tB*tW,tL)+tFlat(totalEmissiveRadiance)*.75;
#ifdef TGLOSS
{vec3 tR=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);float tU=smoothstep(.02,.05,tR.y)*(1.-smoothstep(.30,.33,tR.y));outgoingLight=mix(outgoingLight,outgoingLight*1.25+vec3(.10,.09,.15),tU*mix(.35,1.,tL)*.8);float tQ=dot(tR,tSun);outgoingLight=mix(outgoingLight,vec3(1.,.97,.9),smoothstep(.945,.955,tQ)*mix(.0,1.,tL));}
#endif
}`;

export function make(THREE, kind, { low = false, shared, aa = !low } = {}) {
  const P = PAL[kind] || PAL.day, C = (h) => new THREE.Color(h), own = [];
  const U = { tI: { value: 1 }, tPx: { value: 6 }, tS: { value: C(P.shade) }, tW: { value: C(P.sun).multiplyScalar(P.dark ? 0.92 : 1.04) }, tSun: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() } };
  let ids = 0; const nextId = () => ({ value: ((++ids * 0.618034) % 1) * 0.84 + 0.06 }), done = new WeakSet(), twin = new Map();
  // 비치는 것(연기·빛)은 외곽선용 번호(알파)를 건드리지 않게 해요
  const keepA = (m) => { if (m.blending === THREE.NormalBlending) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; } else if (m.blending === THREE.AdditiveBlending) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneFactor; } else if (m.blending !== THREE.CustomBlending) return; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; };
  function mat(m) {
    if (!m || done.has(m)) return m;
    if (shared && shared.has(m)) { if (!twin.has(m)) { const c = m.clone(); own.push(c); twin.set(m, c); mat(c); } return twin.get(m); } // 다른 화면도 같이 쓰는 재질은 베껴서 바꿔요
    done.add(m); if (m.transparent) { keepA(m); if (m.isMeshBasicMaterial && m.color.r + m.color.g + m.color.b < 0.12) m.color.set(0x2a0d52); }
    const lit = m.isMeshLambertMaterial || m.isMeshStandardMaterial, basic = m.isMeshBasicMaterial; if (!lit && !basic) return m; if (basic && m.transparent) return m;
    const key = m.customProgramCacheKey(), old = m.onBeforeCompile, id = nextId(), gloss = m.isMeshStandardMaterial && (m.clearcoat > 0 || m.roughness < 0.45), solid = !m.transparent;
    if (m.isMeshStandardMaterial) { m.metalness = 0; m.roughness = 1; m.envMapIntensity = 0; if (m.clearcoat) m.clearcoat = 0; m.normalMap = null; }
    m.onBeforeCompile = (s, gl) => { if (old) old.call(m, s, gl); Object.assign(s.uniforms, U, { tId: id });
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + (gloss ? '#define TGLOSS\nuniform vec3 tSun;\n' : '') + HEAD);
      if (lit) f = f.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>').replace(/#include <opaque_fragment>/, CEL + '\n#include <opaque_fragment>').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\ndiffuseColor.rgb=max(diffuseColor.rgb,vec3(.004));');
      else f = f.replace('#include <opaque_fragment>', 'outgoingLight=tFlat(outgoingLight);\n#include <opaque_fragment>');
      if (solid) f = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=tId;');
      s.fragmentShader = f; };
    m.customProgramCacheKey = () => 'toon' + (lit ? 1 : 0) + (gloss ? 1 : 0) + (solid ? 1 : 0) + key; m.needsUpdate = true; return m;
  }
  const obj = (o) => { o.traverse((q) => { if (q.userData.noToon || !q.material) return; if (q.isSprite) return keepA(q.material); q.material = Array.isArray(q.material) ? q.material.map(mat) : mat(q.material); }); return o; };
  // 장면에 나중에 더하는 것도 저절로 만화로 바뀌어요
  const cast = (o) => o.traverse((q) => { if (q.isMesh && !q.isInstancedMesh && !q.userData.noToon && q.material && q.material.isMeshLambertMaterial | q.material.isMeshStandardMaterial && !q.material.transparent) { q.castShadow = !q.userData.noCast; q.receiveShadow = true; } });
  const watch = (scene, sh) => { const add = scene.add; scene.add = function (...o) { for (const q of o) if (q && q.traverse) { obj(q); if (sh) cast(q); } return add.apply(this, o); }; obj(scene); if (sh) cast(scene); };

  // ----- 붓으로 칠한 하늘 -----
  function sky(gl, R = 1800) {
    const rt = new THREE.WebGLRenderTarget(low ? 1536 : 3072, low ? 768 : 1536, { type: THREE.HalfFloatType, generateMipmaps: false }), v = (h) => ({ value: C(h) }); rt.texture.wrapS = THREE.RepeatWrapping; own.push(rt);
    const m = new THREE.ShaderMaterial({ depthTest: false, uniforms: { a: v(P.sky[0]), b: v(P.sky[1]), c: v(P.sky[2]), k0: v(P.cloud[0]), k1: v(P.cloud[1]), k2: v(P.cloud[2]), st: { value: P.dark ? 1 : 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform vec3 a,b,c,k0,k1,k2;uniform float st;
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n(p)*.55+n(p*2.1+3.)*.28+n(p*4.3+7.)*.17;}
float bl(vec3 p){float s=0.,w=.5;for(int i=0;i<4;i++){float q=1.-abs(n(p)*2.-1.);s+=w*q*q;p=p*2.05+5.3;w*=.5;}return s;}
void main(){float t=(u.x-.5)*6.28318,e=(u.y-.5)*3.14159;vec3 r=vec3(sin(t)*cos(e),sin(e),cos(t)*cos(e));float y=r.y;
// 넓은 붓질: 옆으로 길게 끌린 결을 따라 색이 칸칸이 바뀌어요
float s1=fb(vec3(r.x*3.,y*26.+fb(r*2.)*5.,r.z*3.)),s2=fb(vec3(r.x*9.+4.,y*70.,r.z*9.));float g=clamp(y*1.25+(s1-.5)*.30+(s2-.5)*.10,0.,1.);g=floor(g*8.+.5)/8.;
vec3 k=mix(c,b,smoothstep(.0,.34,g));k=mix(k,a,smoothstep(.28,.85,g));k*=1.+(step(.55,s2)-.5)*.045;
// 뭉게구름: 아래는 평평하고 위는 몽글몽글, 색은 세 가지
for(int i=0;i<2;i++){float o=float(i),f=1.+o*.7;vec3 p=vec3(r.x*2.6*f+o*9.,y*(5.4-o*1.4)*f,r.z*2.6*f);float base=.07+o*.13+.05*n(vec3(r.x*2.,o*4.,r.z*2.));float m=n(vec3(r.x*1.7+o*3.,o*7.,r.z*1.7)),top=base+(.05+.30*smoothstep(.40,.80,m))*(1.-o*.35);
float cv=smoothstep(.36,.62,m)*.55+bl(p)*.72-max(0.,y-base)/max(.02,top-base)*.62;float in1=step(.42,cv)*step(base+(s2-.5)*.012,y);
float up=bl(p+vec3(.0,.30,.0))-bl(p-vec3(.0,.10,.0)),lt=(y-base)/max(.03,top-base)*.75-up*.9+(s2-.5)*.18;vec3 q=lt>.42?k0:lt>.12?k1:k2;k=mix(k,q,in1*(.96-o*.25));}
if(st>0.){vec3 z=floor(r*150.);float w=h(z);vec3 l=fract(r*150.)-.5;k=mix(k,vec3(1.,.95,.8),step(.9965,w)*step(length(l),.34)*step(.12,y));}
if(y<0.)k=mix(c,c*.6,smoothstep(0.,-.4,y));gl_FragColor=vec4(k,1.);}` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); s.add(q); own.push(m, q.geometry); const paint = (g) => { const tm = g.toneMapping; g.toneMapping = THREE.NoToneMapping; g.setRenderTarget(rt); g.render(s, new THREE.Camera()); g.setRenderTarget(null); g.toneMapping = tm; }; paint(gl);
    const W = 48, dome = new THREE.Mesh(new THREE.SphereGeometry(R, W, 24), new THREE.MeshBasicMaterial({ map: rt.texture, side: THREE.BackSide, fog: false, depthWrite: false })), uv = dome.geometry.attributes.uv, pp = dome.geometry.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.25 + (i % (W + 1)) / W, Math.asin(clamp(pp.getY(i) / R, -1, 1)) / Math.PI + 0.5);
    // 하늘은 이미 색을 골라 칠했으니 번호만 매겨요
    dome.material.onBeforeCompile = (z) => { z.fragmentShader = z.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.a=.98;'); }; dome.material.customProgramCacheKey = () => 'toonsky'; done.add(dome.material); dome.renderOrder = -10; dome.frustumCulled = false; dome.userData.noToon = 1;
    return { dome, rt, paint };
  }

  // ----- 땅: 두 가지 색으로 넓게 칠해요. 협곡은 절벽에 굵은 줄무늬 -----
  function ground(m, { cliff = 0 } = {}) {
    const old = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, gl) => { if (old) old.call(m, s, gl); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 tP;').replace('#include <project_vertex>', '#include <project_vertex>\ntP=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 tP;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
{float q=tN(tP.xz*vec2(.045,.07))*.62+tN(tP.zx*.21+9.)*.26+tN(tP.xz*.9)*.12;diffuseColor.rgb*=q>.56?1.22:q>.40?1.:.80;`
      + (cliff ? 'float up=abs(normalize(cross(dFdx(tP),dFdy(tP))).y),st=1.-smoothstep(.62,.72,up);float b=tP.y*.34+tN(tP.xz*.05)*3.+tN(vec2((tP.x+tP.z)*.4,tP.y*.06))*.5,k=fract(b),h=tH(vec2(floor(b),3.));vec3 sc=mix(vec3(.58,.10,.05),vec3(.96,.34,.10),step(.35,h));sc=mix(sc,vec3(1.,.52,.20),step(.78,k));diffuseColor.rgb=mix(diffuseColor.rgb,sc,st);' : '') + '}'); };
    m.customProgramCacheKey = () => 'tg' + cliff + key; return m;
  }
  // 길: 납작한 색 위에 붓 자국 몇 개와 굵은 차선
  function road(rng, { half, W, len, snow } = {}) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'), w = 512, h = 1024, X = (l) => ((W - l) / (2 * W)) * w; x.fillStyle = P.road; x.fillRect(0, 0, w, h);
    const wrap = (f) => { for (const o of [0, -h, h]) { x.save(); x.translate(0, o); f(); x.restore(); } }, stroke = (px, py, l, ww, col) => wrap(() => { x.fillStyle = col; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + ww, py + l * 0.3, px + ww * 0.5, py + l); x.quadraticCurveTo(px - ww * 0.7, py + l * 0.6, px, py); x.fill(); });
    for (let i = 0; i < 46; i++) stroke(rng() * w, rng() * h, 90 + rng() * 260, 6 + rng() * 22, rng() < 0.5 ? 'rgba(255,240,214,.20)' : 'rgba(96,40,130,.13)');
    if (snow) for (const l of [2.9, 1.4, -1.4, -2.9]) { x.strokeStyle = 'rgba(140,130,214,.55)'; x.lineWidth = 15; x.beginPath(); for (let y = -20; y <= h + 20; y += 20) x.lineTo(X(l) + Math.sin(y / h * 12.566 + l) * 6, y); x.stroke(); }
    else { const px = w / (2 * W), ln = (l, a, b, ww, col) => { x.fillStyle = col; x.fillRect(X(l) - ww * px / 2, a / len * h, ww * px, (b - a) / len * h); }; for (const s of [1, -1]) ln(s * (half - 0.72), 0, len, 0.22, '#fffaf0'); for (let k = 0; k < len / 10; k++) ln(0, k * 10 + 1, k * 10 + 6, 0.3, P.line); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; own.push(t); return t;
  }
  // 바다: 칸칸이 나뉜 파란색에 하얀 물결 선
  function sea(y) {
    const [a, b, f] = P.sea || PAL.coast.sea, tm = { value: 0 }, m = new THREE.ShaderMaterial({ uniforms: { tm, a: { value: C(a) }, b: { value: C(b) }, f: { value: C(f) }, g: { value: C(P.fog) } }, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: `varying vec3 w;uniform float tm;uniform vec3 a,b,f,g;${NOISE}void main(){float D=length(cameraPosition-w);vec2 p=w.xz*.05;float n=tN(p+tm*.12)*.6+tN(p.yx*2.3-tm*.17)*.4,q=tN(vec2(p.x*1.6,p.y*5.)+vec2(tm*.2,tN(p*3.)*1.4));vec3 k=mix(a,b,n>.58?1.:n>.42?.5:0.);float l=smoothstep(.035,.02,abs(q-.62))*smoothstep(420.,60.,D);k=mix(k,f,l);k=mix(k,g,smoothstep(300.,1500.,D)*.8);gl_FragColor=vec4(k,.03);}` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), m); o.position.y = y; o.frustumCulled = false; o.userData.tm = tm; return o;
  }

  // ----- 덩어리 나뭇잎: 둥근 덩이를 뭉쳐요 [x, y, z, 크기] -----
  function lumps(list, { seg = low ? 1 : 2, flat = 0.86, bump = 0.09 } = {}) {
    const Q = [], NO = [], CO = [], I = []; let lo = 1e9, hi = -1e9; for (const b of list) { lo = Math.min(lo, b[1] - b[3]); hi = Math.max(hi, b[1] + b[3]); }
    const base = new THREE.IcosahedronGeometry(1, seg), bp = base.attributes.position; list.forEach(([x, y, z, r], k) => { const o = Q.length / 3; for (let i = 0; i < bp.count; i++) { const a = bp.getX(i), b = bp.getY(i), c = bp.getZ(i), n = 1 + bump * Math.sin(a * 5.3 + k * 2.1) * Math.sin(b * 4.7 + k) * Math.sin(c * 5.9 + k * 3.7) * 2; Q.push(x + a * r * n, y + b * r * flat * n, z + c * r * n); const l = Math.hypot(a, b / flat, c); NO.push(a / l, b / flat / l, c / l); const s = 0.78 + 0.3 * clamp((y + b * r - lo) / (hi - lo), 0, 1); CO.push(s, s, s); I.push(o + i); } }); base.dispose();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); return g;
  }
  // 전나무: 끝이 물결치는 고깔을 층층이
  function pine(h0 = 1.3, h1 = 7.4, r0 = 2.1, n = 4) {
    const Q = [], NO = [], CO = [], I = [], S = low ? 9 : 14; for (let k = 0; k < n; k++) { const t = k / n, y0 = lerp(h0, h1 - 2, t), y1 = Math.min(h1, y0 + (h1 - h0) * 0.46), r = r0 * (1 - t * 0.68), o = Q.length / 3; for (let i = 0; i <= S; i++) { const a = i / S * Math.PI * 2 + k * 0.7, w = r * (1 + 0.13 * Math.cos(i * Math.PI)), dy = -0.16 * Math.cos(i * Math.PI) * r; for (const [f, y] of [[0, y1], [0.5, lerp(y1, y0, 0.42)], [1, y0 + dy], [0.12, y0 + 0.45]]) { Q.push(Math.cos(a) * w * f, y, Math.sin(a) * w * f); const up = f === 0.12 ? -0.9 : 0.55; NO.push(Math.cos(a) * 0.8, up, Math.sin(a) * 0.8); const s = f === 0.12 ? 0.6 : 0.8 + 0.25 * t + (1 - f) * 0.12; CO.push(s, s, s); } if (i < S) for (let q = 0; q < 3; q++) { const u = o + i * 4 + q, v = u + 4; I.push(u, v, u + 1, v, v + 1, u + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); return g;
  }
  // 야자수 잎: 넓적한 잎이 휘어져 늘어져요
  function palm(n = 8, len = 3.4) {
    const Q = [], NO = [], CO = [], I = []; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + (k % 2) * 0.2, x = Math.cos(a), z = Math.sin(a), L = len * (k % 2 ? 0.85 : 1), o = Q.length / 3; for (let i = 0; i <= 5; i++) { const t = i / 5, w = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.62 + 0.02, r = L * (t - t * t * 0.22), y = 0.9 * t - 2.5 * t * t; for (const s of [-1, 0, 1]) { Q.push(x * r - z * w * s, y - Math.abs(s) * w * 0.5, z * r + x * w * s); NO.push(x * 0.35 - z * s * 0.5, 0.85, z * 0.35 + x * s * 0.5); CO.push(1, 1, 1); } if (i < 5) for (const q of [0, 1]) { const u = o + i * 3 + q; I.push(u, u + 1, u + 3, u + 1, u + 4, u + 3, u, u + 3, u + 1, u + 1, u + 3, u + 4); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NO, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(I); return g;
  }
  // 잎 그림판(카드) 목록을 받으면 같은 자리에 덩이로 바꿔 줘요
  function cards(list) {
    const pal = list.length > 24 ? 10 : list.length > 6 ? 8 : 0; if (!pal) { const y = list.reduce((a, q) => Math.max(a, q.c[1] + q.v[1] * q.h), 0), w = list[0].w; return list[0].kind ? lumps([[0, y * 0.42, 0, w * 0.86], [w * 0.55, y * 0.32, w * 0.3, w * 0.56], [-w * 0.5, y * 0.3, -w * 0.35, w * 0.6]], { seg: 1 }) : pine(0.2, y, w * 0.95, 3); }
    const st = Math.max(1, Math.floor(list.length / pal)), o = []; for (let i = Math.floor(st / 2); i < list.length; i += st) { const q = list[i]; o.push([q.c[0] + q.v[0] * q.h / 2, q.c[1] + q.v[1] * q.h / 2, q.c[2] + q.v[2] * q.h / 2, Math.max(q.w * 1.75, 0.7)]); } return lumps(o, { seg: low ? 1 : list.length > 24 ? 3 : 2 });
  }

  // ----- 뭉게뭉게 먼지 -----
  function puffs(scene, n = low ? 30 : 70) {
    const g = lumps([[0, 0, 0, 0.62], [0.42, 0.1, 0.12, 0.42], [-0.4, 0.05, 0.16, 0.44], [0.05, 0.38, -0.12, 0.42], [-0.05, 0.02, 0.44, 0.38], [0.12, 0, -0.46, 0.38]], { seg: 2, flat: 1, bump: 0 }); g.deleteAttribute('color');
    const m = new THREE.InstancedMesh(g, mat(new THREE.MeshLambertMaterial({ color: P.dark ? 0xcdc4ff : kind === 'snow' || kind === 'river' ? 0xffffff : 0xfff0b8 })), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), L = Array(n).fill(null); m.frustumCulled = false; M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) m.setMatrixAt(i, M); scene.add(m); let k = 0, due = 0;
    return { mesh: m,
      put(p, vel, size = 1) { L[k++ % n] = { p: [...p], v: [vel[0] * 0.16 + (Math.random() - 0.5) * 1.5, 0.5 + Math.random() * 0.9, vel[1] * 0.16 + (Math.random() - 0.5) * 1.5], t: 0, life: 0.42 + Math.random() * 0.4, s: size * (0.4 + Math.random() * 0.4), r: Math.random() * 6 }; },
      // 자주 불러도 알맞은 만큼만 나와요
      try(p, vel, size, dt) { due += dt * 60; if (due < 1) return; due = 0; this.put(p, vel, size); },
      tick(dt) { let any = 0; for (let i = 0; i < n; i++) { const o = L[i]; if (!o) continue; any = 1; o.t += dt; const f = o.t / o.life; if (f >= 1) { L[i] = null; M.makeScale(0, 0, 0); m.setMatrixAt(i, M); continue; } for (let a = 0; a < 3; a++) o.p[a] += o.v[a] * dt; o.v[0] *= 1 - dt * 1.4; o.v[2] *= 1 - dt * 1.4; const z = o.s * (f < 0.35 ? Math.sqrt(f / 0.35) : 1 - ((f - 0.35) / 0.65) ** 2); m.setMatrixAt(i, M.compose(v.set(...o.p), q.setFromEuler(e.set(o.r, o.r * 2 + f, 0)), s.setScalar(z))); } if (any) m.instanceMatrix.needsUpdate = true; } };
  }

  // ----- 마지막에 입히는 것: 까만 외곽선과 속도선 -----
  function post() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: aa ? 4 : 0, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    const u = { t: { value: rt.texture }, z: { value: rt.depthTexture }, r: { value: new THREE.Vector2() }, tan2: { value: new THREE.Vector2(1, 1) }, nf: { value: new THREE.Vector2(0.1, 1000) }, w: { value: 1.4 }, sp: { value: 0 }, c: { value: new THREE.Vector2(0.5, 0.5) }, time: { value: 0 }, hit: { value: 0 }, ink: { value: C(P.dark ? '#0a0524' : '#170a2c') }, fg: { value: C(P.fog) } };
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D t,z;uniform vec2 r,tan2,nf,c;uniform float w,sp,time,hit;uniform vec3 ink,fg;
float h(float x){return fract(sin(x*127.1)*43758.5453);}
float I(vec2 o){return 1./nf.x-texture2D(z,u+o*r).x*(1./nf.x-1./nf.y);}
float cr(float a,float b,float p,float x,float g,float y,float s){float A=(p-a)/s,B=(b-p)/s;vec3 n=vec3(A,g,p-A*x-g*y),m=vec3(B,g,p-B*x-g*y);return 1.-dot(normalize(n),normalize(m));}
void main(){vec4 K=texture2D(t,u);float p=I(vec2(0.)),l=I(vec2(-w,0.)),R=I(vec2(w,0.)),d=I(vec2(0.,-w)),T=I(vec2(0.,w));vec2 q=(u*2.-1.)*tan2,s=2.*tan2*r*w;
float mx=max(p,max(max(l,R),max(d,T))),far=1./max(mx,1e-5);
float e=smoothstep(.012,.03,max(abs(l+R-2.*p),abs(d+T-2.*p))/max(p,1e-5)*min(1.,14./far+.25));
float gx=(R-l)/(2.*s.x),gy=(T-d)/(2.*s.y);float cs=max(cr(l,R,p,q.x,gy,q.y,s.x),cr(d,T,p,q.y,gx,q.x,s.y));e=max(e,smoothstep(.12,.3,cs)*smoothstep(60.,22.,far));
float i=K.a;vec4 n=abs(vec4(texture2D(t,u+vec2(-w,0.)*r).a,texture2D(t,u+vec2(w,0.)*r).a,texture2D(t,u+vec2(0.,-w)*r).a,texture2D(t,u+vec2(0.,w)*r).a)-i);e=max(e,smoothstep(.012,.05,max(max(n.x,n.y),max(n.z,n.w))));
float fd=smoothstep(45.,360.,far);vec3 k=mix(K.rgb,mix(ink,fg*.42,fd*.7),e*mix(1.,.5,fd));
// 속도선: 가운데로 모이는 뾰족한 줄. 초당 14번만 바뀌어서 그린 그림처럼 툭툭 움직여요
if(sp>.01){vec2 v=(u-c)*vec2(tan2.x/tan2.y,1.);float a=atan(v.y,v.x)/6.28318*96.,f=floor(a),b=floor(time*14.),h1=h(f+b*17.3),h2=h(f*1.7+b*5.1),x=length(v),st=mix(.70,.47,sp)+h2*.34;float o=clamp((x-st)*1.05,0.,.34),L=smoothstep(o,o-.10,abs(fract(a)-.5))*step(1.-sp*.5,h1)*step(st,x);k=mix(k,h2>.72?ink:vec3(1.,.98,.92),L*.92);}
k=mix(k,vec3(.95,.12,.14),hit*.28*step(.5,h(floor(atan(u.y-.5,u.x-.5)*14.)))*smoothstep(.42,.75,length(u-.5)));
gl_FragColor=vec4(k,1.);
#include <colorspace_fragment>
}` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), cam = new THREE.Camera(), v = new THREE.Vector2(); q.frustumCulled = false; sc.add(q);
    return { u, render(gl, scene, camera) { gl.getDrawingBufferSize(v); if (rt.width !== v.x || rt.height !== v.y) rt.setSize(v.x, v.y); const dpr = v.y / Math.max(1, gl.domElement.clientHeight || v.y); u.r.value.set(1 / v.x, 1 / v.y); u.w.value = clamp(v.y / 1080, 0.55, 1.6) * (low ? 1.35 : 1.5); U.tPx.value = clamp(5.2 * dpr, 4.2, 11); const tn = Math.tan(camera.fov * Math.PI / 360); u.tan2.value.set(tn * camera.aspect, tn); u.nf.value.set(camera.near, camera.far); u.time.value = (performance.now() / 1000) % 1000;
      gl.setRenderTarget(rt); gl.render(scene, camera); gl.setRenderTarget(null); gl.render(sc, cam); }, dispose() { rt.depthTexture.dispose(); rt.dispose(); m.dispose(); q.geometry.dispose(); } };
  }
  return { P, U, C, mat, obj, watch, sky, ground, road, sea, lumps, pine, palm, cards, puffs, post, low, kind,
    light(dir, sunColor, power) { U.tSun.value.copy(dir).normalize(); const c = C(sunColor); U.tI.value = 1 / Math.max(0.05, (c.r * 0.3 + c.g * 0.59 + c.b * 0.11) * power); },
    dispose() { for (const o of own) o.dispose(); } };
}
