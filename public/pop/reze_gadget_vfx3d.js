// 레제 가젯 3D 이펙트. 쓰는 방법은 다른 *_vfx3d.js와 같아요: EFFECTS.이름(THREE, { r, life, enemy, low })
// 원점 = 바닥, 1 = 한 칸. reze_ring(날아가는 고리) · reze_bind(묶인 사람을 감는 고리) · reze_typhoon(태풍)
const pal = (THREE, e) => ({ a: new THREE.Color(e ? 0xff2f4d : 0x9b4dff), b: new THREE.Color(e ? 0xffb08a : 0xffb057), d: new THREE.Color(e ? 0x5a0a1c : 0x2a1060) });
const HEAD = 'uniform float uT,uK;uniform vec3 cA,cB,cD;varying vec2 q;varying vec3 vN,vV;';
const VERT = HEAD + 'void main(){q=uv;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}';
function base(THREE, o) {
  const c = pal(THREE, o.enemy), object = new THREE.Group(), geos = [], mats = [], u = { uT: { value: 0 }, uK: { value: 1 }, cA: { value: c.a }, cB: { value: c.b }, cD: { value: c.d } };
  return { c, object, u,
    mat(fs, vs, side) { const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: side || THREE.DoubleSide, vertexShader: vs || VERT, fragmentShader: HEAD + fs }); mats.push(m); return m; },
    mesh(g, m, order) { const x = new THREE.Mesh(g, m); geos.push(g); x.frustumCulled = false; x.renderOrder = order || 5; object.add(x); return x; },
    own(m) { mats.push(m); return m; },
    dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); object.removeFromParent(); } };
}
// 빛나는 쇠고리 무늬: 가운데는 밝고 불빛이 고리를 따라 돌아요
const RING = 'void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6),s=pow(.5+.5*cos((q.x*2.-uT*1.6)*6.2832),5.);vec3 c=mix(cA,cB,s)+f*.45*cB+.12;gl_FragColor=vec4(c,(.92+.08*s)*uK);}';
const HALO = 'void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),2.5);gl_FragColor=vec4(cA*1.2+cB*.25,f*.38*uK);}';
export const EFFECTS = {
  reze_ring: (THREE, o = {}) => {
    const B = base(THREE, o), r = o.r || 0.5, g = new THREE.Group(), n = o.low ? 24 : 40; B.object.add(g); g.position.y = 0.8;
    const put = (R, t, m, ord) => { const x = B.mesh(new THREE.TorusGeometry(R, t, 8, n), m, ord); g.add(x); return x; }, solid = B.mat(RING), halo = B.mat(HALO);
    put(r, r * 0.13, solid, 6); put(r, r * 0.3, halo, 5); const in2 = put(r * 0.62, r * 0.07, solid, 6);
    return { object: B.object, update(t) { B.u.uT.value = t; B.u.uK.value = Math.min(1, t / 0.08); g.rotation.set(Math.PI / 2 + Math.sin(t * 9) * 0.22, Math.cos(t * 9) * 0.22, 0); in2.rotation.set(t * 11, t * 6, 0); return (B.object.visible = true); }, dispose: B.dispose };
  },
  reze_bind: (THREE, o = {}) => {
    const B = base(THREE, o), solid = B.mat(RING), halo = B.mat(HALO), n = o.low ? 24 : 40, L = [[0.45, 0.62], [0.85, 0.68], [1.25, 0.58]].map(([y, R], i) => { const g = new THREE.Group(); g.position.y = y; for (const [t, m] of [[0.055, solid], [0.13, halo]]) g.add(B.mesh(new THREE.TorusGeometry(R, t, 8, n), m, 6)); B.object.add(g); return { g, i }; });
    return { object: B.object, update(t) { const k = Math.min(1, t / 0.2), e = 1 - (1 - k) ** 3; B.u.uT.value = t; B.u.uK.value = k; for (const { g, i } of L) { g.rotation.set(Math.PI / 2 + Math.sin(t * 3 + i * 2) * 0.16, Math.cos(t * 2.6 + i * 2) * 0.16, t * (i % 2 ? -3 : 3)); g.scale.setScalar(2.1 - 1.1 * e + Math.sin(t * 12 + i) * 0.02); } return (B.object.visible = true); }, dispose: B.dispose };
  },
  // 폭탄 표식: 머리 위에서 폭탄이 점점 빠르게 깜빡여요. life = 터질 때까지(초)
  reze_mark: (THREE, o = {}) => {
    const B = base(THREE, o), L = o.life || 3, g = new THREE.Group(), n = o.low ? 14 : 24; B.object.add(g);
    const put = (geo, m, ord, y) => { const x = B.mesh(geo, m, ord); x.position.y = y || 0; g.add(x); return x; };
    put(new THREE.SphereGeometry(0.26, n, n >> 1), B.mat('void main(){vec3 N=normalize(vN);float f=pow(1.-max(dot(N,normalize(vV)),0.),2.),s=pow(max(dot(N,normalize(vec3(-.4,.7,.6))),0.),22.);gl_FragColor=vec4(mix(cD*.7,cB*1.3,uK*.75)+cA*f*1.1+s*.8,1.);}', 0, THREE.FrontSide), 7);
    put(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 10), B.own(new THREE.MeshBasicMaterial({ color: B.c.a, toneMapped: false })), 7, 0.28); const sp = put(new THREE.OctahedronGeometry(0.09), B.own(new THREE.MeshBasicMaterial({ color: 0xffe9a8, toneMapped: false })), 8, 0.44), halo = put(new THREE.TorusGeometry(0.42, 0.045, 8, n * 2), B.mat(RING.replace('*uK', '')), 6);
    return { object: B.object, update(t) { const k = Math.min(1, t / L), w = 0.5 + 0.5 * Math.sin(t * t * 5 + t * 6); B.u.uT.value = t; B.u.uK.value = w * (0.35 + 0.65 * k); g.position.y = 2.75 + Math.sin(t * 5) * 0.05; g.scale.setScalar(Math.min(1, t / 0.15) * (1 + w * 0.14 * (0.5 + k))); halo.rotation.set(Math.PI / 2 + 0.25, 0, t * 4); halo.scale.setScalar(1.5 - 0.5 * k); sp.rotation.set(t * 13, t * 9, 0); sp.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(t * 31))); return (B.object.visible = true); }, dispose: B.dispose };
  },
  reze_typhoon: (THREE, o = {}) => {
    const B = base(THREE, o), r = o.r || 2.4, L = o.life || 5, H = 3.4, low = !!o.low;
    // 바닥 소용돌이: 바깥 선이 진짜 피해 범위예요
    const fl = B.mesh(new THREE.PlaneGeometry(r * 2, r * 2), B.mat('void main(){vec2 p=q*2.-1.;float d=length(p),a=atan(p.y,p.x);if(d>1.)discard;float s=pow(.5+.5*sin(a*3.+log(d+.06)*7.+uT*9.),3.),l=smoothstep(.93,.965,d)*smoothstep(1.,.98,d);vec3 c=mix(cD,cA,s)+cB*l*.9;gl_FragColor=vec4(c,(l*.95+.2+s*.45*smoothstep(1.,.4,d))*uK);}'), 2);
    fl.rotation.x = -Math.PI / 2; fl.position.y = 0.06;
    const vs = (R, sp) => HEAD + `void main(){q=uv;float h=uv.y,a=uv.x*6.28318,k=${R.toFixed(3)}*(.24+.76*pow(h,1.25))*(1.+.05*sin(a*3.+uT*${sp}+h*8.));vec3 p=vec3(cos(a)*k+sin(uT*2.3+h*3.4)*.22*h,h*${H.toFixed(2)}*mix(.35,1.,uK),sin(a)*k+cos(uT*2.+h*3.)*.22*h);vN=normalMatrix*normalize(vec3(cos(a),-.35,sin(a)));vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`;
    // 바람 줄기: 비스듬한 띠가 빠르게 돌아요. 안에 있는 사람이 보이게 줄기 사이는 비워 둬요
    const wind = (sp, tw, n) => `float hh(float x){return fract(sin(x*127.1)*43758.5);}void main(){float h=q.y,a=q.x*${n}.+h*${tw}+uT*${sp};float b=h*9.+q.x*3.,i=floor(b),f=fract(b),g=hh(mod(i,9.)+3.);float w=pow(.5+.5*sin((a+g)*6.28318),4.)*smoothstep(0.,.3,f)*smoothstep(1.,.6,f),s=pow(.5+.5*sin((a*2.-h*3.)*6.28318),9.);float e=smoothstep(0.,.08,h)*smoothstep(1.,.72,h),rim=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.);vec3 c=mix(cA,vec3(1.),w*.35)+cB*s*.8;gl_FragColor=vec4(c,(w*.5+s*.4+rim*.28+.05)*e*uK);}`;
    const cyl = () => new THREE.CylinderGeometry(1, 1, 1, low ? 28 : 48, low ? 10 : 20, true);
    B.mesh(cyl(), B.mat(wind('2.1', '1.6', 2), vs(r * 0.9, '7.')), 5); if (!low) B.mesh(cyl(), B.mat(wind('3.3', '2.4', 3), vs(r * 0.55, '11.')), 4);
    // 빨려 올라가는 조각들
    const N = low ? 12 : 30, geo = new THREE.TetrahedronGeometry(0.11), m2 = B.own(new THREE.MeshBasicMaterial({ color: B.c.b, transparent: true, toneMapped: false })), bits = new THREE.InstancedMesh(geo, m2, N), d = new THREE.Object3D(); bits.frustumCulled = false; bits.renderOrder = 6; B.object.add(bits);
    const S = Array.from({ length: N }, (_, i) => { const h = (k) => { const v = Math.sin((i + 1) * k) * 43758.5; return v - Math.floor(v); }; return [h(12.9), h(78.2), h(37.7), h(4.1)]; });
    return { object: B.object, update(t) {
      const k = Math.min(1, t / 0.35) * Math.min(1, Math.max(0, L - t) / 0.45); B.u.uT.value = t; B.u.uK.value = k; m2.opacity = k;
      S.forEach(([p, a, w, z], i) => { const h = (p + t * (0.28 + w * 0.25)) % 1, R = r * (0.95 - 0.55 * Math.sin(h * Math.PI)), q = a * 6.283 - t * (4.5 + z * 3); d.position.set(Math.cos(q) * R, 0.15 + h * H * 0.9, Math.sin(q) * R); d.rotation.set(t * 6 + i, t * 5, 0); d.scale.setScalar((0.6 + z) * Math.sin(h * Math.PI)); d.updateMatrix(); bits.setMatrixAt(i, d.matrix); }); bits.instanceMatrix.needsUpdate = true;
      return (B.object.visible = t < L); }, dispose() { geo.dispose(); bits.dispose(); B.dispose(); } };
  },
};
