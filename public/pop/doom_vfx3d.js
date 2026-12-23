// 닥터둠 3D 이펙트 (three.js 0.170). 쓰는 방법은 다른 *_vfx3d.js와 같아요: EFFECTS.이름(THREE, { r, life, enemy, low })
// 1 = 바닥 한 칸, 앞 = +Z. 텍스처 없이 셰이더로만 그려요
const NO = `float hs(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return ns(p)*.55+ns(p*2.1+3.)*.3+ns(p*4.3+7.)*.15;}`;
const VS = 'varying vec3 vN,vV,vO;varying vec2 vU;void main(){vO=position;vU=uv;vec4 q=vec4(position,1.);vec3 n=normal;\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvN=normalMatrix*n;vec4 m=modelViewMatrix*q;vV=-m.xyz;gl_Position=projectionMatrix*m;}';
const HOT = [0x0c7a34, 0x35ff7a, 0xe2ffe0];
function kit(THREE, o) { // 만든 것들을 한꺼번에 치워요
  const object = new THREE.Group(), trash = [], u = { uT: { value: 0 }, uK: { value: 1 }, c0: { value: new THREE.Color(HOT[0]) }, c1: { value: new THREE.Color(HOT[1]) }, c2: { value: new THREE.Color(HOT[2]) }, cE: { value: new THREE.Color(o.enemy ? 0xff4d63 : 0x8dffb8) } };
  const shade = (frag, add = true, ex = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: VS, fragmentShader: `uniform float uT,uK;uniform vec3 c0,c1,c2,cE;varying vec3 vN,vV,vO;varying vec2 vU;${NO}\nvoid main(){${frag}}`, ...ex }); trash.push(m); return m; };
  const mesh = (g, m, ord = 4, n = 0) => { trash.push(g); const x = n ? new THREE.InstancedMesh(g, m, n) : new THREE.Mesh(g, m); if (n) trash.push(x); x.frustumCulled = false; x.renderOrder = ord; object.add(x); return x; };
  return { object, u, shade, mesh, dispose() { for (const x of trash) x.dispose(); object.removeFromParent(); } };
}
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3;
// 악령: 해골 같은 얼굴에 연기 꼬리. 앞 = +Z
function wraith(K, THREE, low) {
  const g = new THREE.Group(), head = K.mesh(new THREE.SphereGeometry(0.3, low ? 12 : 20, low ? 10 : 14), K.shade('vec3 n=normalize(vO);float e=min(length((n.xy-vec2(.38,.12))*vec2(1.,.8)),length((n.xy-vec2(-.38,.12))*vec2(1.,.8)));float h=step(0.,n.z);float eye=h*(1.-smoothstep(.2,.27,e)),mo=h*(1.-smoothstep(.12,.18,length((n.xy+vec2(0.,.42))*vec2(1.,.6))));float f=1.-max(dot(normalize(vN),normalize(vV)),0.);vec3 c=mix(c1,c2,.35+.4*fb(vO*9.+uT*2.))+f*c1*.5;c=mix(c,vec3(.01,.08,.03),max(eye,mo));gl_FragColor=vec4(c,.94*uK);', false), 6);
  const tail = K.mesh(new THREE.ConeGeometry(0.27, 1.1, low ? 10 : 16, 4, true).rotateX(-Math.PI / 2).translate(0, 0, -0.58), K.shade('float q=clamp(-vO.z/1.1,0.,1.);float n=fb(vec3(vO.xy*6.,vO.z*4.+uT*7.));float a=(1.-q)*smoothstep(.2,.65,n+.35*(1.-q));gl_FragColor=vec4(mix(c2,c1,q)*1.1,a*.8*uK);'), 5);
  g.add(head, tail); K.object.add(g); return g;
}
export const EFFECTS = {
  // 땅에서 솟구치는 초록 에너지. life = 솟구치기까지 걸리는 시간(먼저 금이 가요)
  doom_erupt: (THREE, o = {}) => {
    const r = o.r || 3.8, W = o.life || 0.3, K = kit(THREE, o), low = !!o.low, n = low ? 16 : 30, L = W + 0.75;
    const fl = K.mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${r.toFixed(3)};float n=fb(vec3(vO.xz*1.6,2.));float cr=1.-smoothstep(.0,.07,abs(n-.5));float op=smoothstep(d-.1,d+.05,uT/${W.toFixed(3)});float rim=smoothstep(.93,.97,d);vec3 c=mix(c0*.55,c1,smoothstep(.1,.8,cr));c=mix(c,cE,rim);gl_FragColor=vec4(c,max(max(cr,.5),rim)*op*uK);`, false), 1); fl.position.y = 0.05;
    const pg = new THREE.CylinderGeometry(0.2, 0.44, 1, low ? 7 : 10, 4, true).translate(0, 0.5, 0), ps = K.mesh(pg, K.shade('float y=vO.y;float n=fb(vec3(vO.x*7.,y*3.-uT*9.,vO.z*7.));float a=smoothstep(.0,.35,1.-y)*smoothstep(.2,.5,n+.6*(1.-y)-.1);float f=max(dot(normalize(vN),normalize(vV)),0.);gl_FragColor=vec4(mix(mix(c0,c1,smoothstep(.3,.6,n)),c2,f*f*(1.-y)*.75),a*.95*uK);', false), 5, n);
    const rk = K.mesh(new THREE.TetrahedronGeometry(0.17), new THREE.MeshLambertMaterial({ color: 0x3f5a46, emissive: 0x1a8a44, emissiveIntensity: 0.7 }), 3, n); const at = Array.from({ length: n }, (_, i) => { const d = Math.sqrt((i + 0.6) / n) * r * 0.94, a = i * 2.39996; return [Math.cos(a) * d, Math.sin(a) * d, d / r * 0.13, 1.5 + (i * 7 % 5) * 0.28]; }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    return { object: K.object, update(t) {
      K.u.uT.value = t; K.u.uK.value = 1 - clamp((t - L + 0.3) / 0.3);
      at.forEach(([x, z, w, h], i) => { const k = t - W - w, up = k < 0 ? 0 : ease(k / 0.12), dn = clamp((k - 0.28) / 0.35); M.compose(p.set(x, 0, z), q.identity(), s.set(up * (1 - dn * 0.7) + 1e-4, h * up * (1 - dn * 0.4) + 1e-4, up * (1 - dn * 0.7) + 1e-4)); ps.setMatrixAt(i, M); const y = k < 0 ? -9 : 0.2 + k * 5.4 - k * k * 9.5; M.compose(p.set(x * (1 + Math.max(0, k) * 0.12), y, z * (1 + Math.max(0, k) * 0.12)), q.setFromEuler(e.set(k * 9 + i, k * 7, 0)), s.setScalar(y > 0 ? 1 : 1e-4)); rk.setMatrixAt(i, M); });
      ps.instanceMatrix.needsUpdate = rk.instanceMatrix.needsUpdate = true; return (K.object.visible = t < L); }, dispose() { rk.material.dispose(); K.dispose(); } };
  },
  // 날아가는 악령 하나
  doom_spirit: (THREE, o = {}) => {
    const K = kit(THREE, o), g = wraith(K, THREE, o.low); g.position.y = 0.85; g.scale.setScalar((o.r || 0.34) * 3.1);
    return { object: K.object, update(t) { K.u.uT.value = t; g.position.y = 0.85 + Math.sin(t * 11) * 0.09; g.rotation.z = Math.sin(t * 8) * 0.3; return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 악령 방패: 넷이 둘레를 돌아요
  doom_ward: (THREE, o = {}) => {
    const K = kit(THREE, o), L = [0, 1, 2, 3].map(() => wraith(K, THREE, o.low)), dome = K.mesh(new THREE.SphereGeometry(1.15, 28, 18), K.shade('float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);float n=fb(vO*2.6+vec3(0.,-uT*1.6,uT));gl_FragColor=vec4(mix(c1,cE,f*.35),(f*.85+smoothstep(.5,.7,n)*.3)*uK);', false), 5); dome.position.y = 0.95;
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = clamp(t / 0.2); const s = ease(t / 0.3); L.forEach((g, i) => { const a = t * 5 + i * Math.PI / 2; g.position.set(Math.sin(a) * 1.2 * s, 0.95 + Math.sin(t * 4 + i * 2) * 0.3, Math.cos(a) * 1.2 * s); g.rotation.y = a + Math.PI / 2; g.scale.setScalar(0.85 * s + 0.001); }); return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 악령에게 홀린 사람 머리 둘레
  doom_curse: (THREE, o = {}) => {
    const K = kit(THREE, o), L = [0, 1, 2].map(() => wraith(K, THREE, true)), sm = K.mesh(new THREE.SphereGeometry(0.62, 16, 12), K.shade('float n=fb(vO*3.2+vec3(uT*.8,-uT*1.4,0.));float f=max(dot(normalize(vN),normalize(vV)),0.);gl_FragColor=vec4(mix(vec3(.02,.09,.05),c0,n),smoothstep(.4,.75,n)*f*.8*uK);', false), 5); sm.position.y = 1.35;
    return { object: K.object, update(t) { K.u.uT.value = t; K.u.uK.value = clamp(t / 0.25); L.forEach((g, i) => { const a = -t * 4 + i * 2.094; g.position.set(Math.sin(a) * 0.62, 1.45 + Math.sin(t * 5 + i) * 0.14, Math.cos(a) * 0.62); g.rotation.y = a - Math.PI / 2; g.scale.setScalar(0.5); }); return (K.object.visible = true); }, dispose: K.dispose };
  },
  // 인커전: 하늘에서 지구가 내려와 부딪혀요. life = 부딪히기까지, r = 피해 범위
  doom_incursion: (THREE, o = {}) => {
    const r = o.r || 8, T = o.life || 1.7, K = kit(THREE, o), low = !!o.low, R = 4.2, L = T + 1.3, E = new THREE.Group();
    const land = 'vec3 n=normalize(vO);float h=fb(n*2.3+vec3(4.2,1.7,.6));float ld=smoothstep(.5,.53,h);vec3 c=mix(mix(vec3(.02,.12,.42),vec3(.06,.36,.72),smoothstep(.3,.5,h)),mix(vec3(.1,.42,.14),vec3(.56,.47,.24),smoothstep(.55,.7,h)),ld);c=mix(c,vec3(.93,.97,1.),smoothstep(.8,.9,abs(n.y)));float cl=smoothstep(.52,.68,fb(n*3.6+vec3(uT*.12,8.,2.)));c=mix(c,vec3(1.),cl*.85);float d=max(dot(normalize(vN),normalize(vec3(-.35,.75,.55))),0.);float f=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),2.);float cr=1.-smoothstep(0.,.05,abs(fb(n*4.+9.)-.5));c=c*(.32+.85*d)+vec3(.35,.7,1.)*f*.8+c1*cr*uH*1.6;gl_FragColor=vec4(c,uK);';
    const mat = K.shade('gl_FragColor=vec4(1.);', false, { side: THREE.FrontSide, depthWrite: true, fragmentShader: `uniform float uT,uK,uH;uniform vec3 c0,c1,c2,cE;varying vec3 vN,vV,vO;varying vec2 vU;${NO}\nvoid main(){${land}}` }); K.u.uH = { value: 0 }; mat.uniforms = { ...K.u, uK: { value: 1 } };
    const ball = K.mesh(new THREE.SphereGeometry(R, low ? 28 : 48, low ? 20 : 32), mat, 8), halo = K.mesh(new THREE.SphereGeometry(R * 1.14, 32, 22), K.shade('float f=pow(max(dot(normalize(vN),normalize(vV)),0.),1.4);gl_FragColor=vec4(mix(vec3(.3,.7,1.),c1,.45),f*.55*uK);', true, { side: THREE.BackSide }), 7); E.add(ball, halo); K.object.add(E);
    const warn = K.mesh(new THREE.CircleGeometry(r, 64).rotateX(-Math.PI / 2), K.shade(`float d=length(vO.xz)/${r.toFixed(3)};float k=clamp(uT/${T.toFixed(3)},0.,1.);float rim=smoothstep(.95,.98,d);float in_=1.-smoothstep(k-.02,k,d);float n=fb(vec3(vO.xz*.8,uT));float cr=1.-smoothstep(0.,.05,abs(n-.5));vec3 c=mix(mix(c0*.6,c1,cr*k),cE,max(rim,in_*.25));gl_FragColor=vec4(c,max(rim,.18+in_*.3+cr*k*.6)*step(d,1.)*(uT<${T.toFixed(3)}?1.:0.));`, false), 1); warn.position.y = 0.06;
    const ring = K.mesh(new THREE.RingGeometry(0.7, 1, 64).rotateX(-Math.PI / 2), K.shade('float q=(length(vO.xz)-.7)/.3;gl_FragColor=vec4(mix(c1,c2,q),smoothstep(0.,.8,q)*(1.-smoothstep(.9,1.,q))*uK);', false), 5); ring.position.y = 0.25;
    const dome = K.mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), K.shade('float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);gl_FragColor=vec4(mix(c1,c2,f),(f*.8+.12)*uK);', false), 6);
    const n = low ? 24 : 50, rk = K.mesh(new THREE.DodecahedronGeometry(0.34), new THREE.MeshLambertMaterial({ color: 0x6b7f8f, emissive: 0x1f8a4c, emissiveIntensity: 0.4 }), 3, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    return { object: K.object, update(t) {
      const k = clamp(t / T), z = k * k, h = t - T; K.u.uT.value = t; K.u.uH.value = z; mat.uniforms.uK.value = 1 - clamp((h - 0.02) / 0.16);
      E.visible = h < 0.2; E.position.set(0, 13 * (1 - z) + 0.6, -23 * (1 - z)); E.rotation.set(t * 0.5, t * 1.1, 0.4); E.scale.setScalar(h > 0 ? 1 + h * 2 : 0.85 + 0.15 * k); K.u.uK.value = h < 0 ? 1 : 1 - clamp(h / 1.1);
      ring.visible = dome.visible = rk.visible = h > 0; if (h > 0) { ring.scale.setScalar(0.5 + ease(h / 0.7) * r * 1.15); const d = 0.5 + ease(h / 0.45) * r * 0.85; dome.scale.set(d, d * 0.55, d); for (let i = 0; i < n; i++) { const a = i * 2.4, v = 3 + (i * 13 % 7) * 1.1, y = 0.3 + h * (6 + i % 4 * 1.6) - h * h * 9; M.compose(p.set(Math.cos(a) * (1.5 + v * h), Math.max(-1, y), Math.sin(a) * (1.5 + v * h)), q.setFromEuler(e.set(h * 7 + i, h * 5, i)), s.setScalar(0.5 + i % 3 * 0.35)); rk.setMatrixAt(i, M); } rk.instanceMatrix.needsUpdate = true; }
      return (K.object.visible = t < L); }, dispose() { rk.material.dispose(); K.dispose(); } };
  },
};
