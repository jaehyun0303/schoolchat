// 바닷물과 얼음 3D 이펙트 (three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요: EFFECTS.이름(THREE, { r, w, life, enemy, low })
// 1 = 바닥 한 칸, 앞 = +Z. 텍스처 없이 셰이더로만 그려요
const NO = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n2(p)*.55+n2(p*2.03+7.)*.3+n2(p*4.1+3.)*.15;}
float caus(vec2 p,float t){vec2 q=p+vec2(fb(p*.7+t*.35),fb(p*.7-t*.3+9.))*1.7;return pow(1.-abs(fb(q*1.25)*2.-1.),6.);}
vec3 sea(vec2 p,float t){float b=fb(p*.8+vec2(0.,t*.5));vec3 c=mix(vec3(.01,.12,.44),vec3(.04,.46,.88),smoothstep(.25,.75,b));return c+vec3(.4,.8,1.)*caus(p,t)*.55;}`;
const VS = 'varying vec3 vN,vV,vO;varying vec2 vU;void main(){vO=position;vU=uv;vec4 q=vec4(position,1.);vec3 n=normal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\nn=mat3(instanceMatrix)*n;\n#endif\nvN=normalMatrix*n;vec4 m=modelViewMatrix*q;vV=-m.xyz;gl_Position=projectionMatrix*m;}';
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3, F = (v) => v.toFixed(3);
const FR = 'float fr=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);';
function kit(THREE, o) { // 만든 것들을 한꺼번에 치워요
  const object = new THREE.Group(), trash = [], u = { uT: { value: 0 }, uK: { value: 1 }, uG: { value: 0 }, cE: { value: new THREE.Color(o.enemy ? 0xff5a70 : 0xe8fbff) } }; // cE: 상대 것이면 가장자리가 빨개요
  const shade = (frag, ex = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, vertexShader: VS, fragmentShader: `uniform float uT,uK,uG;uniform vec3 cE;varying vec3 vN,vV,vO;varying vec2 vU;${NO}\nvoid main(){${frag}\n#include <colorspace_fragment>\n}`, ...ex }); trash.push(m); return m; };
  const mesh = (g, m, ord = 4, n = 0) => { trash.push(g); const x = n ? new THREE.InstancedMesh(g, m, n) : new THREE.Mesh(g, m); if (n) trash.push(x); x.frustumCulled = false; x.renderOrder = ord; object.add(x); return x; };
  return { object, u, shade, mesh, dispose() { for (const x of trash) x.dispose(); object.removeFromParent(); } };
}
const DROP = `${FR}float d=max(dot(normalize(vN),normalize(vec3(-.35,.8,.5))),0.);vec3 c=mix(vec3(.12,.55,.95),vec3(.55,.88,1.),d*.7+fr*.5);c=mix(c,vec3(1.),smoothstep(.86,.95,d));gl_FragColor=vec4(c,.92*uK);`;
const ICE = `${FR}vec3 n=normalize(vN);float d=max(dot(n,normalize(vec3(-.4,.8,.5))),0.);float v=fb(vO.xy*3.+vO.z*2.);vec3 c=mix(vec3(.2,.58,.92),vec3(.86,.97,1.),d*.75+v*.3);c+=vec3(.6,.9,1.)*fr*.6;c=mix(c,cE,smoothstep(.7,1.,fr)*.6);gl_FragColor=vec4(c,(.78+fr*.22)*uK);`;
// 튀는 물방울이나 얼음 조각. at(i) → [x, y, z, vx, vy, vz, 크기]
function spray(K, THREE, geo, mat, n, at, ord = 5) {
  const x = K.mesh(geo, mat, ord, n), L = Array.from({ length: n }, (_, i) => at(i)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return (t, g = 11, spin = 0) => { L.forEach((a, i) => { const y = a[1] + a[4] * t - g * t * t / 2; p.set(a[0] + a[3] * t, Math.max(0.02, y), a[2] + a[5] * t); q.setFromEuler(e.set(i + t * spin, i * 2 + t * spin * 0.7, i)); s.setScalar(t < 0 || (y < 0 && t > 0.1) ? 1e-4 : a[6]); x.setMatrixAt(i, M.compose(p, q, s)); }); x.instanceMatrix.needsUpdate = true; };
}
const rnd = (i, k = 1) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// 앞으로 말리는 물마루: 폭 w, 높이 h. 앞 = +Z
function crest(THREE, w, h, n = 26, m = 12) {
  const g = new THREE.PlaneGeometry(1, 1, n, m), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = uv.getX(i) * 2 - 1, v = uv.getY(i), a = v * 3.5, k = Math.sqrt(Math.max(0, 1 - x * x * 0.92)), H = h * (0.35 + 0.65 * k); p.setXYZ(i, x * w / 2, H * (v < 0.6 ? Math.sin(v / 0.6 * 1.57) : 1 - (1 - Math.cos((v - 0.6) / 0.4 * 1.9)) * 0.3), (Math.cos(a) * -0.55 + (v > 0.5 ? (v - 0.5) * 0.7 : 0)) * h * (0.5 + 0.5 * k) - x * x * w * 0.24); }
  g.computeVertexNormals(); return g;
}
const CREST = `${FR}float v=vU.y,e=1.-abs(vU.x*2.-1.);vec3 c=sea(vec2(vU.x*4.,v*2.4-uT*1.7),uT);float st=fb(vec2(vU.x*22.,v*3.-uT*2.6));c=mix(c,vec3(.36,.82,1.),smoothstep(.5,.75,st)*.6);float fo=smoothstep(.52,.7,fb(vec2(vU.x*13.,v*6.-uT*3.4))+smoothstep(.55,1.,v)*.42-.06);c=mix(c,vec3(.95,.99,1.),fo);c+=vec3(.4,.8,1.)*fr*.35;c=mix(c,cE,smoothstep(.86,.98,v)*.55);float a=smoothstep(0.,.14,e)*(.86+fo*.14);`;

export const EFFECTS = {
  // 평타: 날아가는 물결 한 마디. 이어서 쏘면 앞뒤가 겹쳐서 한 줄기로 보여요
  sea_shot: (THREE, o = {}) => {
    const r = o.r || 0.55, K = kit(THREE, o), w = r * 2.5, L = 2.3, g = new THREE.PlaneGeometry(w, L, 8, 12).rotateX(-Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), z = p.getZ(i) / (L / 2); p.setY(i, (1 - x * x) * 0.32 + Math.sin(z * 5) * 0.06 * (1 - x * x)); } g.computeVertexNormals();
    const b = K.mesh(g, K.shade(`${FR}float x=abs(vU.x*2.-1.),z=1.-vU.y;vec2 q=vec2(vU.x*2.2,vO.z*1.1-uT*6.);vec3 c=sea(q,uT);float st=fb(vec2(vU.x*9.,vO.z*1.3-uT*8.));c=mix(c,vec3(.4,.86,1.),smoothstep(.5,.72,st)*.7);float ed=.74+fb(vec2(vO.z*2.4-uT*7.,3.))*.36;float rim=smoothstep(ed-.3,ed-.05,x);c=mix(c,mix(vec3(.96),cE,.6),rim*.85+smoothstep(.74,.84,st)*.5);float a=(1.-smoothstep(ed-.04,ed+.04,x))*smoothstep(0.,.3,z)*(1.-smoothstep(.72,1.,z));gl_FragColor=vec4(c,a*.9*uK);`), 4); b.position.y = 0.42;
    const cr = K.mesh(crest(THREE, w * 1.12, 0.62, 14, 8), K.shade(CREST + 'gl_FragColor=vec4(c,a*uK);'), 5); cr.position.set(0, 0.22, L * 0.24);
    const d = spray(K, THREE, new THREE.IcosahedronGeometry(0.07, 1), K.shade(DROP), o.low ? 5 : 9, (i) => [(rnd(i) - 0.5) * w, 0.6, L * 0.2, (rnd(i, 2) - 0.5) * 2.2, 1.4 + rnd(i, 3) * 1.6, -1 - rnd(i, 4) * 3, 0.6 + rnd(i, 5) * 0.9], 5);
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = clamp(t / 0.06); K.object.children[1].scale.setScalar(0.75 + 0.25 * ease(t / 0.15)); d(t % 0.45, 9); return (K.object.visible = true); }, dispose: K.dispose };
  },
  sea_hit: (THREE, o = {}) => {
    const K = kit(THREE, o), ring = K.mesh(new THREE.RingGeometry(0.72, 1, 32).rotateX(-Math.PI / 2), K.shade('float q=(length(vO.xz)-.72)/.28;gl_FragColor=vec4(mix(vec3(.2,.7,1.),vec3(.95,1.,1.),q),smoothstep(0.,.7,q)*uK*.9);'), 4); ring.position.y = 0.12;
    const d = spray(K, THREE, new THREE.IcosahedronGeometry(0.1, 1), K.shade(DROP), o.low ? 6 : 11, (i) => { const a = i * 2.4; return [0, 0.8, 0, Math.cos(a) * (1.4 + rnd(i) * 1.8), 1.5 + rnd(i, 2) * 2.4, Math.sin(a) * (1.4 + rnd(i) * 1.8), 0.6 + rnd(i, 3) * 0.8]; });
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = 1 - clamp((t - 0.12) / 0.33); ring.scale.setScalar(0.25 + ease(t / 0.35) * 0.75); d(t); return (K.object.visible = t < 0.45); }, dispose: K.dispose };
  },
  // 필살기: 물 그 자체가 된 커다란 파도. 붙어 다니며 가는 쪽을 봐요
  sea_tide: (THREE, o = {}) => {
    const r = o.r || 1.7, K = kit(THREE, o), w = r * 2.7, m = K.shade(CREST + 'gl_FragColor=vec4(c,a*.96*uK);'), g = crest(THREE, w, r * 1.45, o.low ? 22 : 36, o.low ? 10 : 16), A = K.mesh(g, m, 6), B = K.mesh(crest(THREE, w * 0.86, r * 1.05, 22, 10), m, 5), C = K.mesh(crest(THREE, w * 0.66, r * 0.7, 18, 8), m, 4); A.position.z = r * 0.35; B.position.z = -r * 0.35; C.position.z = -r * 0.95;
    const fl = K.mesh(new THREE.CircleGeometry(r * 1.15, 40).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${F(r * 1.15)};vec3 c=sea(vO.xz*.9-vec2(0.,uT*1.4),uT);float fo=smoothstep(.55,.7,fb(vO.xz*2.2-vec2(0.,uT*3.))+smoothstep(.6,1.,d)*.35);c=mix(c,mix(vec3(.96),cE,.45),fo);gl_FragColor=vec4(c,(1.-smoothstep(.82,1.,d+fb(vO.xz*3.+uT)*.14))*.85*uK);`), 2); fl.position.y = 0.07;
    const d = spray(K, THREE, new THREE.IcosahedronGeometry(0.13, 1), K.shade(DROP), o.low ? 14 : 28, (i) => [(rnd(i) - 0.5) * w * 0.9, r * (0.7 + rnd(i, 2) * 0.6), r * 0.4, (rnd(i, 3) - 0.5) * 3, 1.2 + rnd(i, 4) * 2.6, 0.6 + rnd(i, 5) * 2.4, 0.5 + rnd(i, 6)], 7), d2 = spray(K, THREE, new THREE.IcosahedronGeometry(0.11, 1), K.shade(DROP), o.low ? 8 : 16, (i) => [(rnd(i, 7) - 0.5) * w, 0.4, -r * 0.4, (rnd(i, 8) - 0.5) * 4, 2 + rnd(i, 9) * 2, -1 - rnd(i, 10) * 2, 0.6 + rnd(i, 11)], 7);
    return { object: K.object, update(t) { K.u.uT.value = t; const s = ease(t / 0.3); K.u.uK.value = clamp(t / 0.12); A.scale.set(s, s * (1 + Math.sin(t * 5) * 0.05), 1); B.scale.set(s, s * (1 + Math.sin(t * 5 + 2) * 0.08), 1); C.scale.set(s, s * (1 + Math.sin(t * 5 + 4) * 0.1), 1); fl.scale.setScalar(s); d(t % 0.6, 9); d2((t + 0.3) % 0.55, 10); return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 파도가 지나간 자리에 남는 바닷물
  sea_pool: (THREE, o = {}) => {
    const r = o.r || 1.36, L = o.life || 2, K = kit(THREE, o), fl = K.mesh(new THREE.CircleGeometry(r * 1.08, 32).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${F(r * 1.08)};float n=fb(vO.xz*1.7+uG);vec3 c=sea(vO.xz*.8+uG,uT);float ed=d+n*.3;float fo=smoothstep(.86,.98,ed)*.8+smoothstep(.72,.8,fb(vO.xz*2.6+uG+uT*.5))*.6;c=mix(c,mix(vec3(.95),cE,.5),clamp(fo,0.,1.));gl_FragColor=vec4(c,(1.-smoothstep(1.,1.1,ed))*.72*uK);`), 1); fl.position.y = 0.045;
    return { object: K.object, update(t) { if (t < 0.03) { K.u.uG.value = Math.random() * 40; fl.position.y = 0.04 + Math.random() * 0.02; } K.u.uT.value = t; K.u.uK.value = clamp(t / 0.12) * (1 - clamp((t - L + 0.4) / 0.4)); fl.scale.setScalar(0.6 + 0.4 * ease(t / 0.25)); return (K.object.visible = t < L); }, dispose: K.dispose };
  },
  // 필살기 끝: 파도에서 나오며 사방으로 물결을 날려요. r = 피해 범위
  sea_burst: (THREE, o = {}) => {
    const r = o.r || 4.2, K = kit(THREE, o), L = 0.95, low = !!o.low, prof = [[0, 0], [0.07, 0.5], [0.13, 0.85], [0.17, 1], [0.215, 0.92], [0.225, 0.74], [0.19, 0.5], [0.2, 0.2], [0.22, 0]].map(([x, y]) => new THREE.Vector2(0.78 + x, y));
    const wave = () => K.mesh(new THREE.LatheGeometry(prof, low ? 36 : 64), K.shade(`${FR}float an=atan(vO.x,vO.z);vec2 q=vec2(an*4.,vO.y*1.6-uT*2.);vec3 c=sea(q,uT);float st=fb(vec2(sin(an)*9.+cos(an)*7.,vO.y*3.-uT*4.));c=mix(c,vec3(.4,.86,1.),smoothstep(.5,.72,st)*.6);c=mix(c,vec3(.96,1.,1.),smoothstep(.5,.72,st*.7+vO.y*.45));c=mix(c,cE,smoothstep(.93,1.,vO.y)*.55);gl_FragColor=vec4(c+fr*.2,.94*uK);`), 6), A = wave(), B = wave();
    const fl = K.mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${F(r)};vec3 c=sea(vO.xz*.7,uT);float fo=smoothstep(.6,.75,fb(vO.xz*1.8-normalize(vO.xz+.001)*uT*4.));c=mix(c,vec3(.95),fo);c=mix(c,cE,smoothstep(.95,.98,d));gl_FragColor=vec4(c,step(d,uG)*.7*uK);`), 1); fl.position.y = 0.06;
    const col = K.mesh(new THREE.CylinderGeometry(0.35, 1, 1, 24, 6, true).translate(0, 0.5, 0), K.shade(`${FR}vec2 q=vec2(vU.x*8.,vU.y*2.-uT*5.);vec3 c=sea(q,uT);c=mix(c,vec3(.96),smoothstep(.5,.68,fb(vec2(vU.x*18.,vU.y*3.-uT*8.))));gl_FragColor=vec4(c,smoothstep(0.,.25,1.-vU.y)*.9*uK);`), 6);
    const d = spray(K, THREE, new THREE.IcosahedronGeometry(0.16, 1), K.shade(DROP), low ? 22 : 48, (i) => { const a = i * 2.4, v = r * (0.7 + rnd(i) * 1.5); return [0, 0.6, 0, Math.cos(a) * v, 3 + rnd(i, 2) * 4.5, Math.sin(a) * v, 0.6 + rnd(i, 3)]; }, 7);
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = 1 - clamp((t - 0.45) / 0.5); const a = ease(t / 0.5), b = ease((t - 0.12) / 0.55); K.u.uG.value = a; A.scale.set(a * r + 0.01, 1.5 * (1 - clamp((t - 0.25) / 0.6) * 0.8), a * r + 0.01); B.visible = t > 0.12; B.scale.set(b * r * 0.72 + 0.01, 1.1 * (1 - clamp((t - 0.35) / 0.55) * 0.8), b * r * 0.72 + 0.01); const c = ease(t / 0.15) * (1 - clamp((t - 0.25) / 0.35)); col.scale.set(0.9, 3.4 * c + 0.01, 0.9); d(t); return (K.object.visible = t < L); }, dispose: K.dispose };
  },
  // 1가젯: 둘레의 파도가 안으로 휘감기고, 몸은 얼음 속에 있어요
  sea_freeze: (THREE, o = {}) => {
    const r = o.r || 4.6, L = o.life || 1.2, K = kit(THREE, o), low = !!o.low;
    const fl = K.mesh(new THREE.CircleGeometry(r, 56).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${F(r)},an=atan(vO.z,vO.x);float s=an+4.5*(1.-d)*(1.-d)+uT*3.;vec2 q=vec2(cos(s),sin(s))*(d*3.+uT*2.2);vec3 c=sea(q,uT);float ar=smoothstep(.25,.85,sin(s*3.+d*16.+uT*9.)*.5+.5);float fo=smoothstep(.5,.72,fb(q*2.4)*.7+ar*.36);c=mix(c,vec3(.95,1.,1.),fo);c=mix(c,vec3(.75,.94,1.),smoothstep(.38,.1,d)*.8);float rim=smoothstep(.94,.97,d);c=mix(c,cE,rim);gl_FragColor=vec4(c,max(rim,.5+fo*.4)*uK);`), 1); fl.position.y = 0.06;
    const n = 7, cr = Array.from({ length: n }, () => null), g = crest(THREE, r * 0.72, 1.05, 16, 9), m = K.shade(CREST + 'gl_FragColor=vec4(c,a*.92*uK);'); cr.forEach((_, i) => { cr[i] = K.mesh(g, m, 5); });
    const ice = K.mesh(new THREE.ConeGeometry(0.3, 1.5, 5).translate(0, 0.62, 0), K.shade(ICE), 6, 9), core = K.mesh(new THREE.IcosahedronGeometry(1, 1), K.shade(`${FR}float v=fb(vO.xy*2.4+vO.z);vec3 c=mix(vec3(.35,.72,.98),vec3(.92,.99,1.),fr+smoothstep(.55,.62,v)*.5);c=mix(c,cE,smoothstep(.6,1.,fr)*.4);gl_FragColor=vec4(c,(.3+fr*.6+smoothstep(.56,.62,v)*.2)*uK);`), 7); core.position.y = 0.95;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(); void low;
    return { object: K.object, update(t) {
      K.u.uT.value = t; K.u.uK.value = clamp(t / 0.1) * (1 - clamp((t - L) / 0.12)); cr.forEach((x, i) => { const k = ((t / L * 1.6 + i * 0.37) % 1), a = i / n * 6.283 + t * 2.4, d = r * (0.95 - k * 0.7); x.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); x.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); const z = Math.sin(k * Math.PI); x.scale.set((1 - k * 0.6) * z + 0.01, z + 0.01, z + 0.01); });
      const up = ease((t - 0.05) / 0.16); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, h = 0.65 + rnd(i, 3) * 0.6; M.compose(p.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62), q.setFromEuler(e.set(Math.sin(a) * 0.42, i, -Math.cos(a) * 0.42)), s.set(up + 1e-4, up * h + 1e-4, up + 1e-4)); ice.setMatrixAt(i, M); } ice.instanceMatrix.needsUpdate = true; const j = t > L - 0.3 ? Math.sin(t * 90) * 0.03 : 0; core.scale.set(0.8 * up + 1e-3, 1.16 * up + 1e-3, 0.8 * up + 1e-3); core.position.x = j; return (K.object.visible = t < L + 0.12);
    }, dispose: K.dispose };
  },
  // 얼음이 깨지며 둘레를 밀쳐내요
  sea_shatter: (THREE, o = {}) => {
    const r = o.r || 3.2, K = kit(THREE, o), L = 0.75, ring = K.mesh(new THREE.RingGeometry(0.62, 1, 64).rotateX(-Math.PI / 2), K.shade('float q=(length(vO.xz)-.62)/.38;float n=fb(vO.xz*9.);vec3 c=mix(vec3(.3,.75,1.),vec3(.95,1.,1.),q);c=mix(c,cE,smoothstep(.9,.96,q));gl_FragColor=vec4(c,smoothstep(0.,.8,q+n*.3-.15)*uK);'), 3); ring.position.y = 0.1;
    const fr = K.mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${F(r)};float n=abs(fb(vO.xz*2.3)*2.-1.);float cr=1.-smoothstep(0.,.09,n);vec3 c=mix(vec3(.45,.8,1.),vec3(.97,1.,1.),cr);gl_FragColor=vec4(c,step(d,uG)*(.28+cr*.65)*uK);`), 1); fr.position.y = 0.05;
    const d = spray(K, THREE, new THREE.TetrahedronGeometry(0.26), K.shade(ICE), o.low ? 20 : 42, (i) => { const a = i * 2.4, v = r * (0.8 + rnd(i) * 1.7); return [Math.cos(a) * 0.4, 0.3 + rnd(i, 4) * 1.4, Math.sin(a) * 0.4, Math.cos(a) * v, 1.5 + rnd(i, 2) * 4, Math.sin(a) * v, 0.5 + rnd(i, 3)]; }, 6);
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = 1 - clamp((t - 0.35) / 0.4); const a = ease(t / 0.32); K.u.uG.value = a; ring.scale.setScalar(a * r + 0.01); d(t, 12, 9); return (K.object.visible = t < L); }, dispose: K.dispose };
  },
  // 2가젯: 얼음 벽. 벽은 X 방향으로 길고, 바라보는 쪽이 +Z
  sea_wall: (THREE, o = {}) => {
    const w = o.w || 5, L = o.life || 5, K = kit(THREE, o), n = Math.round(w * 4.4), x = K.mesh(new THREE.ConeGeometry(0.36, 1.7, 5).translate(0, 0.75, 0), K.shade(ICE, { depthWrite: true }), 3, n), fl = K.mesh(new THREE.PlaneGeometry(w + 1.1, 1.9).rotateX(-Math.PI / 2), K.shade(`float d=length(vec2(max(abs(vO.x)-${F(w / 2 - 0.4)},0.)/.95,vO.z/.95));float n=fb(vO.xz*2.6);vec3 c=mix(vec3(.55,.85,1.),vec3(.97,1.,1.),n);c=mix(c,cE,smoothstep(.72,.86,d+n*.2)*.5);gl_FragColor=vec4(c,(1.-smoothstep(.75,1.,d+n*.3))*.75*uK);`), 1); fl.position.y = 0.05;
    const bits = spray(K, THREE, new THREE.TetrahedronGeometry(0.2), K.shade(ICE), o.low ? 14 : 28, (i) => [(rnd(i) - 0.5) * w, 0.3 + rnd(i, 2) * 0.9, 0, (rnd(i, 3) - 0.5) * 3, 1 + rnd(i, 4) * 3.4, (rnd(i, 5) - 0.5) * 4, 0.5 + rnd(i, 6)], 5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    return { object: K.object, update(t) {
      K.u.uT.value = t; K.u.uK.value = 1 - clamp((t - L - 0.25) / 0.3); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5, up = t > L ? 0 : ease((t - Math.abs(u) * 0.22) / 0.14), h = (0.75 + rnd(i) * 0.5) * (1 - Math.abs(u) * 0.35); M.compose(p.set(u * w, 0, (rnd(i, 2) - 0.5) * 0.34), q.setFromEuler(e.set((rnd(i, 3) - 0.5) * 0.5, i * 1.7, (rnd(i, 4) - 0.5) * 0.5)), s.set(up + 1e-4, up * h + 1e-4, up + 1e-4)); x.setMatrixAt(i, M); } x.instanceMatrix.needsUpdate = true; bits(t - L, 11, 8); return (K.object.visible = t < L + 0.55);
    }, dispose: K.dispose };
  }
};
