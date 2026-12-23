// 별하 3D 이펙트 (three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요: EFFECTS.이름(THREE, { r, life, enemy, low })
// 1 = 바닥 한 칸, 앞 = +Z. 텍스처 없이 셰이더로만 그려요
const NO = `float hs(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return ns(p)*.55+ns(p*2.1+3.)*.3+ns(p*4.3+7.)*.15;}`;
const VS = 'varying vec3 vN,vV,vO;varying vec2 vU;void main(){vO=position;vU=uv;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}';
const GOLD = [0xb85a00, 0xffb52e, 0xfff6d2], MINT = [0x066a66, 0x35e0c2, 0xe4fff6];
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, H = 0.78;
function kit(THREE, o) { // 만든 것들을 한꺼번에 치워요
  const object = new THREE.Group(), trash = [], C = (h) => ({ value: new THREE.Color(h) }), uT = { value: 0 }, uK = { value: 1 }, cE = C(o.enemy ? 0xff4d63 : 0x9fdcff);
  const shade = (col, frag, add = true, ex = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { uT, uK, cE, c0: C(col[0]), c1: C(col[1]), c2: C(col[2]) }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: VS, fragmentShader: `uniform float uT,uK;uniform vec3 c0,c1,c2,cE;varying vec3 vN,vV,vO;varying vec2 vU;${NO}\nvoid main(){${frag}}`, ...ex }); trash.push(m); return m; };
  const mesh = (g, m, ord = 4, to = object) => { trash.push(g); const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = ord; to.add(x); return x; };
  return { object, uT, uK, shade, mesh, dispose() { for (const x of trash) x.dispose(); object.removeFromParent(); } };
}
const FR = 'float f=max(dot(normalize(vN),normalize(vV)),0.);';
// 꼭짓점이 n개인 별
function star(THREE, n, a, b, d) { const s = new THREE.Shape(); for (let i = 0; i <= n * 2; i++) { const r = i % 2 ? b : a, q = i / n * Math.PI; s[i ? 'lineTo' : 'moveTo'](Math.sin(q) * r, Math.cos(q) * r); } return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2); }
const GLOW = FR + 'gl_FragColor=vec4(c1,pow(f,2.2)*.7*uK);', flat = (THREE, r) => new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2);
const gem = (K, col) => K.shade(col, 'float f=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(mix(c1,c2,.35+.6*f),uK);', false);
// 반짝이는 작은 별들 n개. at(i, 시간)이 [x, y, z, 크기]를 돌려줘요
function dust(K, THREE, col, n, at) { const g = star(THREE, 4, 0.13, 0.035, 0.02), m = gem(K, col), L = Array.from({ length: n }, () => K.mesh(g, m, 7)); return (t) => L.forEach((q, i) => { const [x, y, z, s] = at(i, t); q.position.set(x, y, z); q.scale.setScalar(Math.max(1e-3, s)); q.rotation.set(-0.7, 0, t * 3 + i); }); }
export const EFFECTS = {
  // 별빛 한 줄기: 네모뿔 별이 가는 빛 꼬리를 끌어요
  star_shot: (THREE, o = {}) => {
    const K = kit(THREE, o), g = new THREE.Group(); K.object.add(g); g.position.y = H; const s = K.mesh(star(THREE, 4, 0.36, 0.09, 0.08).rotateX(-0.9), gem(K, GOLD), 6, g); K.mesh(new THREE.SphereGeometry(0.3, 14, 10), K.shade(GOLD, GLOW, true, { side: THREE.FrontSide }), 5, g);
    const tr = K.mesh(new THREE.ConeGeometry(0.1, 2.8, 8, 4, true).rotateX(-Math.PI / 2).translate(0, 0, -1.4), K.shade(GOLD, 'float q=clamp(-vO.z/2.8,0.,1.);gl_FragColor=vec4(mix(c2,c1,q),(1.-q)*.95*uK);'), 5, g);
    const fl = K.mesh(new THREE.PlaneGeometry(0.5, 3).rotateX(-Math.PI / 2).translate(0, -H + 0.05, -1.2), K.shade(GOLD, 'float w=1.-abs(vU.x-.5)*2.;gl_FragColor=vec4(mix(c1,cE,.4),w*w*vU.y*.5*uK);'), 2, g); void fl;
    return { object: K.object, update(t) { K.uT.value = t; tr.scale.z = clamp(t / 0.12); s.rotation.y = t * 9; return (K.object.visible = true); }, dispose: K.dispose };
  },
  star_hit: (THREE, o = {}) => {
    const K = kit(THREE, o), L = 0.45, n = o.low ? 6 : 10, s = K.mesh(star(THREE, 8, 0.8, 0.26, 0.04).rotateX(-0.9), gem(K, GOLD), 6); s.position.y = H;
    const d = dust(K, THREE, GOLD, n, (i, t) => { const a = i / n * 6.283, k = ease(t / L); return [Math.cos(a) * k * 1.3, H + 0.3 * k, Math.sin(a) * k * 1.3, 1.6 * (1 - t / L)]; });
    return { object: K.object, update(t) { K.uT.value = t; K.uK.value = 1 - clamp(t / L) ** 2; s.scale.setScalar(0.3 + ease(t / 0.2) * (1 - t / L * 0.7)); d(Math.max(0, t)); return (K.object.visible = t >= 0 && t < L); }, dispose: K.dispose };
  },
  // 필살기 준비: 별들이 망원경 앞으로 모여요. life = 나갈 때까지
  star_charge: (THREE, o = {}) => {
    const K = kit(THREE, o), T = o.life || 0.5, n = o.low ? 10 : 18, c = new THREE.Vector3(0, H + 0.2, 0.95), s = K.mesh(star(THREE, 6, 0.8, 0.4, 0.16).rotateX(-0.7), gem(K, MINT), 6); s.position.copy(c);
    const d = dust(K, THREE, GOLD, n, (i, t) => { const k = clamp(t / T * 1.5 - i / n * 0.5), q = (1 - k) ** 2 * 2.3, a = i * 2.4; return [c.x + Math.cos(a) * q, c.y + ((i % 5) / 4) * q * 0.8, c.z + Math.sin(a) * q, k > 0 && k < 1 ? 1.5 : 0]; });
    const f = K.mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), K.shade(MINT, 'gl_FragColor=vec4(mix(c1,cE,.4),.9*uK);', false), 3); f.position.set(0, 0.06, 0.95);
    return { object: K.object, update(t) { K.uT.value = t; const k = clamp(t / T); d(Math.max(0, t)); s.scale.setScalar(k * k * 1.1 + 0.001); s.rotation.y = t * 7; f.scale.setScalar(2.3 - 1.4 * k); return (K.object.visible = t < T + 0.08); }, dispose: K.dispose };
  },
  // 초신성: 뾰족한 별이 빙글빙글 돌며 날아가요. r = 판정 반지름, s = 불꽃이 튀는 거리(스타파워)
  star_nova: (THREE, o = {}) => {
    const K = kit(THREE, o), r = o.r || 1, g = new THREE.Group(); K.object.add(g); g.position.y = 0.4 + r * 0.7;
    const a = K.mesh(star(THREE, 8, r, r * 0.55, r * 0.3).rotateX(-1.05), gem(K, GOLD), 6, g), b = K.mesh(star(THREE, 8, r * 0.7, r * 0.42, r * 0.62).rotateX(-1.05), gem(K, MINT), 7, g); K.mesh(new THREE.SphereGeometry(r * 1.35, 20, 14), K.shade(GOLD, GLOW, true, { side: THREE.FrontSide }), 5, g);
    const tr = K.mesh(new THREE.ConeGeometry(r * 0.8, r * 4.4, o.low ? 12 : 20, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -r * 2.2), K.shade(MINT, `float q=clamp(-vO.z/${(r * 4.4).toFixed(2)},0.,1.);float n=fb(vec3(vO.xy*3.,vO.z*2.+uT*12.));gl_FragColor=vec4(mix(c2,c1,q),(1.-q)*smoothstep(.25,.6,n+.3*(1.-q))*.8*uK);`), 4, g);
    const ed = K.mesh(new THREE.RingGeometry(r * 0.92, r, 48).rotateX(-Math.PI / 2), K.shade(GOLD, 'gl_FragColor=vec4(cE,.85*uK);', false), 3); ed.position.y = 0.07; const n = o.low ? 6 : 12, R = o.s || r + 0.3;
    const d = dust(K, THREE, GOLD, n, (i, t) => { const k = (t * 1.6 + i / n) % 1, q = i * 2.4; return [Math.cos(q) * R * k, 0.6 + k * 0.7, Math.sin(q) * R * k - k * 0.8, (o.s ? 2.6 : 1.8) * (1 - k)]; });
    if (o.s) { const m = K.mesh(new THREE.RingGeometry(R * 0.965, R, 56).rotateX(-Math.PI / 2), K.shade(GOLD, 'gl_FragColor=vec4(c1,step(.5,fract(vU.x*0.+atan(vO.x,vO.z)*3.82+uT*2.))*.8*uK);', false), 3); m.position.y = 0.06; }
    return { object: K.object, update(t) { K.uT.value = t; g.scale.setScalar(0.6 + 0.4 * ease(t / 0.15)); tr.scale.z = clamp(t / 0.25); a.rotation.y = t * 6; b.rotation.y = -t * 8; d(Math.max(0, t)); return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 꼬마 달: 분화구가 있는 노란 달과 끌어당기는 물결. r = 닿는 거리
  star_moon: (THREE, o = {}) => {
    const K = kit(THREE, o), r = o.r || 1.6, g = new THREE.Group(); K.object.add(g); g.position.y = H + 0.15;
    const m = K.mesh(new THREE.SphereGeometry(0.42, 22, 16), K.shade(GOLD, 'vec3 n=normalize(vO);float l=max(dot(normalize(vN),normalize(vec3(-.4,.8,.5))),0.);float h=smoothstep(.56,.62,ns(n*3.4+2.));vec3 c=mix(vec3(1.,.93,.7),vec3(.86,.72,.44),h);gl_FragColor=vec4(c*(.55+.55*l),uK);', false, { depthWrite: true, side: THREE.FrontSide }), 6, g); K.mesh(new THREE.SphereGeometry(0.66, 16, 12), K.shade(GOLD, GLOW, true, { side: THREE.FrontSide }), 5, g);
    const w = K.mesh(flat(THREE, r), K.shade(MINT, `float d=length(vO.xz)/${r.toFixed(2)};float s=smoothstep(.55,.95,.5+.5*sin(d*16.+uT*9.));gl_FragColor=vec4(mix(c1,cE,smoothstep(.92,.96,d)),(s*.45*(1.-d*.5)+smoothstep(.92,.96,d)*.8+.1)*uK);`, false), 2); w.position.y = 0.05; const n = o.low ? 5 : 9;
    const d = dust(K, THREE, MINT, n, (i, t) => { const k = 1 - (t * 1.3 + i / n) % 1, a = i * 2.4; return [Math.cos(a) * r * k, 0.25 + (1 - k) * 0.6, Math.sin(a) * r * k, 1.5 * Math.min(1, k * 3)]; });
    return { object: K.object, update(t) { K.uT.value = t; const s = ease(t / 0.25) + 0.001; g.scale.setScalar(s); w.scale.setScalar(s); m.rotation.y = t * 1.5; d(Math.max(0, t)); return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 별빛 장막: 몸 둘레에 드리운 오로라 커튼. hit()을 부르면 환해져요
  star_veil: (THREE, o = {}) => {
    const K = kit(THREE, o), r = o.r || 1.3; K.uH = { value: -9 }; const m = K.shade(MINT, 'float a=vU.x*6.2832;float w=sin(a*5.+uT*2.)+sin(a*8.-uT*1.4);float p=.5+.25*w;float h=exp(-(uT-uH)*5.)*step(0.,uT-uH);gl_FragColor=vec4(mix(c1,c2,p*.5+h*.5),(1.-vU.y)*(.18+p*.42+h*.6)*uK);'); m.uniforms.uH = K.uH; m.fragmentShader = 'uniform float uH;\n' + m.fragmentShader;
    const c = K.mesh(new THREE.CylinderGeometry(r * 1.08, r, 2, o.low ? 28 : 48, 1, true).translate(0, 1, 0), m, 5), n = o.low ? 6 : 12, d = dust(K, THREE, GOLD, n, (i, t) => { const k = (t * 0.7 + i / n) % 1, a = i * 2.4 + t * 0.8; return [Math.cos(a) * r, 2 - k * 1.9, Math.sin(a) * r, 1.3 * Math.sin(k * 3.14)]; });
    const f = K.mesh(new THREE.RingGeometry(r * 0.93, r, 56).rotateX(-Math.PI / 2), K.shade(GOLD, 'gl_FragColor=vec4(mix(c1,cE,.4),.8*uK);', false), 3); f.position.y = 0.06;
    return { object: K.object, hit() { K.uH.value = K.uT.value; }, update(t) { if (t <= 0) K.uH.value = -9; K.uT.value = Math.max(0, t); K.uK.value = clamp(t / 0.2); c.scale.y = ease(t / 0.3) + 0.001; d(Math.max(0, t)); return (K.object.visible = t >= 0); }, dispose: K.dispose };
  },
  // 보호막이 생길 때: 별이 한 바퀴 돌아요
  star_shield: (THREE, o = {}) => {
    const K = kit(THREE, o), L = 0.8, n = 8, d = dust(K, THREE, GOLD, n, (i, t) => { const a = i / n * 6.283 + t * 6; return [Math.cos(a) * 0.95, 0.3 + t * 1.6, Math.sin(a) * 0.95, 2 * Math.sin(clamp(t / L) * 3.14)]; });
    return { object: K.object, update(t) { K.uT.value = t; d(Math.max(0, t)); return (K.object.visible = t >= 0 && t < L); }, dispose: K.dispose };
  },
  // 초신성이 지나간 바닥에 남는 별길. len = 맵 끝까지, speed = 초당 몇 칸
  star_trail: (THREE, o = {}) => {
    const K = kit(THREE, o), len = o.len || 20, v = o.speed || 13, T = len / v, L = T + 0.9, m = K.shade(MINT, `float z=vU.y*${len.toFixed(2)},b=uT*${v.toFixed(2)}-z,w=1.-abs(vU.x-.5)*2.;float g=step(0.,b)*exp(-b*.13);float s=smoothstep(.62,.8,ns(vec3(vU.x*8.,z*2.,uT)));gl_FragColor=vec4(mix(c1,c2,s),g*smoothstep(0.,.5,w)*(.3+s*.6)*uK);`);
    const q = K.mesh(new THREE.PlaneGeometry(2, len).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.05, len / 2), m, 2); void q;
    return { object: K.object, update(t) { K.uT.value = t; K.uK.value = 1 - clamp((t - T) / 0.9); return (K.object.visible = t >= 0 && t < L); }, dispose: K.dispose };
  },
  // 벽이 부서진 자리
  star_break: (THREE, o = {}) => {
    const K = kit(THREE, o), L = 0.5, n = o.low ? 4 : 7, d = dust(K, THREE, MINT, n, (i, t) => { const a = i / n * 6.283, k = ease(t / L); return [Math.cos(a) * k * 0.9, 0.3 + Math.sin(k * 3.14) * 0.9, Math.sin(a) * k * 0.9, 2 * (1 - t / L)]; });
    return { object: K.object, update(t) { K.uT.value = t; d(Math.max(0, t)); return (K.object.visible = t >= 0 && t < L); }, dispose: K.dispose };
  },
  // 남아 있는 보호막: 별 여섯 개가 둘레를 지켜요. setAmount(남은 비율), hit()
  star_guard: (THREE, o = {}) => {
    const K = kit(THREE, o), n = 6; let k = 1, h = -9, now = 0; const d = dust(K, THREE, GOLD, n, (i, t) => { const a = i / n * 6.283 + t * 1.6, b = Math.exp(-(t - h) * 6); return [Math.cos(a) * (0.85 + b * 0.25), 0.75 + Math.sin(t * 2 + i) * 0.08, Math.sin(a) * (0.85 + b * 0.25), i < Math.ceil(k * n) ? 1.5 + b : 0]; });
    return { object: K.object, setAmount(v) { k = clamp(v); }, hit() { h = now; }, update(t) { if (t <= 0) { h = -9; k = 1; } now = Math.max(0, t); K.uT.value = now; d(now); return (K.object.visible = t >= 0); }, dispose: K.dispose };
  },
};
