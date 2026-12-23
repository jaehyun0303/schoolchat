// 스칼렛 위치 3D 이펙트. 쓰는 방법은 다른 *_vfx3d.js와 같아요: EFFECTS.이름(THREE, { r, life, enemy, low })
// 원점 = 바닥, 1 = 한 칸. orb(염력 구체) · hit(맞음) · hex(공격을 멈추는 막) · release(되돌리기) · lift(들어올리기) · slam(내려찍기)
const HEAD = `uniform float uT,uK;uniform vec3 cA,cB,cD;varying vec2 q;varying vec3 vN,vV,vP;
float hh(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0,1);return mix(mix(mix(hh(i),hh(i+e.yxx),f.x),mix(hh(i+e.xyx),hh(i+e.yyx),f.x),f.y),mix(mix(hh(i+e.xxy),hh(i+e.yxy),f.x),mix(hh(i+e.xyy),hh(i+e.yyy),f.x),f.y),f.z);}
`;
const VERT = HEAD + 'void main(){q=uv;vP=position;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}';
const RIM = 'float d0=abs(dot(normalize(vN),normalize(vV)));';
function base(THREE, o) {
  const C = (a, b) => new THREE.Color(o.enemy ? b : a), c = { a: C(0xff1f4b, 0xff2a12), b: C(0xffb3c8, 0xffc27a), d: C(0x5c0424, 0x4a0606) }, object = new THREE.Group(), geos = [], mats = [], u = { uT: { value: 0 }, uK: { value: 1 }, cA: { value: c.a }, cB: { value: c.b }, cD: { value: c.d } };
  return { c, object, u,
    mat(fs, side, add) { const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, side: side || THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: VERT, fragmentShader: HEAD + fs }); mats.push(m); return m; },
    mesh(g, m, order, to) { const x = new THREE.Mesh(g, m); geos.push(g); x.frustumCulled = false; x.renderOrder = order || 5; (to || object).add(x); return x; },
    // 튀는 염력 조각. f(i, h, t)가 [x, y, z, 크기]를 돌려줘요
    bits(n, size, f) { const g = new THREE.OctahedronGeometry(size), m = new THREE.MeshBasicMaterial({ color: c.b, transparent: true, toneMapped: false }), x = new THREE.InstancedMesh(g, m, n), d = new THREE.Object3D(); geos.push(g); mats.push(m, x); x.frustumCulled = false; x.renderOrder = 7; object.add(x); const H = (i, k) => { const v = Math.sin((i + 1) * k) * 43758.5; return v - Math.floor(v); }; return (t, k = 1) => { m.opacity = k; for (let i = 0; i < n; i++) { const [a, b, e, s] = f((z) => H(i, 12.9 + z * 7.31), t, i); d.position.set(a, b, e); d.rotation.set(t * 5 + i, t * 7, 0); d.scale.setScalar(Math.max(0.001, s)); d.updateMatrix(); x.setMatrixAt(i, d.matrix); } x.instanceMatrix.needsUpdate = true; }; },
    dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); object.removeFromParent(); } };
}
const clamp = (v) => Math.min(1, Math.max(0, v)), out = (v) => 1 - (1 - clamp(v)) ** 3;
// 넘실거리는 염력: 불꽃처럼 일렁이고 가장자리가 밝아요
const WISP = RIM + 'float n=ns(vP*S+vec3(0.,-uT*3.,uT*1.4)),w=smoothstep(.35,.75,n);vec3 c=mix(cD,cA,w)+cB*pow(w,4.)*.9;';
const FLOOR = 'void main(){vec2 p=q*2.-1.;float d=length(p),a=atan(p.y,p.x);if(d>1.)discard;float l=smoothstep(.93,.96,d)*smoothstep(1.,.98,d)+smoothstep(.7,.715,d)*smoothstep(.74,.725,d)*.7,st=0.;for(int i=0;i<3;i++){float k=a+uT*.7+float(i)*2.0944;vec2 v=vec2(cos(k),sin(k));st=max(st,smoothstep(.018,.004,abs(dot(p,v)-.36))*step(d,.72));}float g=smoothstep(.2,1.,d)*.28;gl_FragColor=vec4(mix(cA,cB,max(l,st)*.6),(max(l,st)*.95+g)*uK);}';
const flat = (THREE, B, r, fs, y, ord) => { const x = B.mesh(new THREE.PlaneGeometry(r * 2, r * 2), B.mat(fs), ord || 2); x.rotation.x = -Math.PI / 2; x.position.y = y || 0.06; return x; };
export const EFFECTS = {
  scarlet_orb: (THREE, o = {}) => {
    const B = base(THREE, o), r = o.r || 0.4, g = new THREE.Group(), n = o.low ? 14 : 24, S = (3 / r).toFixed(2); g.position.y = 0.85; B.object.add(g);
    B.mesh(new THREE.SphereGeometry(r * 0.62, n, n), B.mat('void main(){' + WISP.replace('S', S) + 'gl_FragColor=vec4(c*1.25+cB*pow(d0,6.)*.55,uK);}', THREE.FrontSide), 6, g);
    B.mesh(new THREE.SphereGeometry(r * 1.35, n, n), B.mat('void main(){' + RIM + 'gl_FragColor=vec4(cA*1.2,pow(d0,2.6)*.55*uK);}', THREE.FrontSide, true), 5, g);
    const rings = [0, 1].map((i) => B.mesh(new THREE.TorusGeometry(r * (0.95 + i * 0.22), r * 0.05, 6, n * 2), B.mat('void main(){float s=pow(.5+.5*cos((q.x*2.-uT*2.)*6.2832),3.);gl_FragColor=vec4(mix(cA,cB,s),(.25+.75*s)*uK);}'), 6, g));
    const tr = B.bits(o.low ? 5 : 10, r * 0.2, (h, t, i) => { const p = (h(1) + t * 2.4) % 1, a = h(2) * 6.28 + t * 6; return [Math.cos(a) * r * 0.7 * (1 - p), 0.85 + Math.sin(a) * r * 0.7 * (1 - p), -p * r * 4.2, 1 - p]; });
    return { object: B.object, update(t) { B.u.uT.value = t; B.u.uK.value = clamp(t / 0.06); g.scale.setScalar(1 + Math.sin(t * 22) * 0.06); rings[0].rotation.set(t * 7, t * 4, 0); rings[1].rotation.set(-t * 5, t * 6, 1); tr(t); return (B.object.visible = true); }, dispose: B.dispose };
  },
  scarlet_hit: (THREE, o = {}) => {
    const B = base(THREE, o), L = 0.42, a = B.mesh(new THREE.SphereGeometry(0.7, 16, 12), B.mat('void main(){' + WISP.replace('S', '3.') + 'gl_FragColor=vec4(c*1.3,(w*.8+pow(1.-d0,2.)*.6)*uK);}', THREE.FrontSide), 6); a.position.y = 0.85;
    const f = B.bits(o.low ? 7 : 14, 0.09, (h, t) => { const p = out(t / L), q = h(1) * 6.28, e = h(2) * 2 - 0.7, R = (0.4 + h(3) * 1.1) * p; return [Math.cos(q) * R, 0.85 + e * R, Math.sin(q) * R, 1.3 * (1 - p * 0.8)]; });
    return { object: B.object, update(t) { const k = 1 - clamp(t / L); B.u.uT.value = t * 2; B.u.uK.value = k; a.scale.setScalar(0.35 + out(t / L) * 0.95); f(t, k); return (B.object.visible = t < L); }, dispose: B.dispose };
  },
  // 공격을 멈춰 세우는 붉은 막. 안의 사람이 보이게 가운데는 비쳐요
  scarlet_hex: (THREE, o = {}) => {
    const B = base(THREE, o), r = o.r || 1.7, L = o.life || 5, n = o.low ? 24 : 40, dome = B.mesh(new THREE.SphereGeometry(r, n, n >> 1), B.mat('void main(){' + RIM + 'float n=ns(vP*2.2+vec3(uT*.8,-uT*1.6,0.)),w=smoothstep(.52,.6,n)*smoothstep(.7,.6,n),f=pow(1.-d0,2.4);gl_FragColor=vec4(mix(cA,cB,w*.7+f*.25),(f*.85+w*.42+.05)*uK*smoothstep(-.1,.3,vP.y));}', THREE.FrontSide), 6); dome.position.y = 0.2;
    flat(THREE, B, r, FLOOR);
    const rs = [0, 1, 2].map((i) => { const x = B.mesh(new THREE.TorusGeometry(r * (0.55 + i * 0.16), 0.03, 6, n * 2), B.mat('void main(){float s=pow(.5+.5*cos((q.x*3.-uT*1.2)*6.2832),2.);gl_FragColor=vec4(mix(cA,cB,s),s*.9*uK);}'), 7); x.position.y = 0.95; return x; });
    const f = B.bits(o.low ? 8 : 18, 0.075, (h, t) => { const a = h(1) * 6.28 + t * (1 + h(2)), p = (h(3) + t * 0.35) % 1; return [Math.cos(a) * r * 0.9, p * 2.3, Math.sin(a) * r * 0.9, Math.sin(p * 3.14) * 1.2]; });
    return { object: B.object, update(t) { const k = clamp(t / 0.25), w = t > L - 1 ? 0.65 + 0.35 * Math.sin(t * 26) : 1; B.u.uT.value = t; B.u.uK.value = k * w; dome.scale.setScalar(0.4 + 0.6 * out(t / 0.3)); rs.forEach((x, i) => x.rotation.set(1.57 + Math.sin(t * 1.7 + i * 2) * 0.7, Math.cos(t * 1.4 + i * 2) * 0.7, t * (i % 2 ? -2 : 2))); f(t, k); return (B.object.visible = true); }, dispose: B.dispose };
  },
  scarlet_release: (THREE, o = {}) => {
    const B = base(THREE, o), r = (o.r || 1.7) * 2.2, L = 0.6, s = B.mesh(new THREE.SphereGeometry(1, 28, 16), B.mat('void main(){' + RIM + 'float n=ns(vP*5.+uT*3.);gl_FragColor=vec4(mix(cA,cB,n*.6),pow(1.-d0,2.)*(.5+n*.6)*uK);}', THREE.FrontSide), 6); s.position.y = 0.5; const g = flat(THREE, B, 1, FLOOR);
    const f = B.bits(o.low ? 12 : 26, 0.12, (h, t) => { const p = out(t / L), a = h(1) * 6.28; return [Math.cos(a) * r * p * (0.5 + h(2) * 0.5), 0.6 + h(3) * 1.4 * p, Math.sin(a) * r * p * (0.5 + h(2) * 0.5), 1.3 - p]; });
    return { object: B.object, update(t) { const p = out(t / L), k = 1 - clamp(t / L) ** 2; B.u.uT.value = t * 4; B.u.uK.value = k; s.scale.setScalar(0.5 + r * 0.8 * p); g.scale.setScalar(0.4 + r * p); f(t, k); return (B.object.visible = t < L); }, dispose: B.dispose };
  },
  // 들려 있는 사람을 감싸는 염력. 사람 위치를 따라 올라가요
  scarlet_lift: (THREE, o = {}) => {
    const B = base(THREE, o), L = o.life || 0.9, a = B.mesh(new THREE.SphereGeometry(0.85, 20, 14), B.mat('void main(){' + WISP.replace('S', '2.6') + 'gl_FragColor=vec4(c*1.3,(pow(1.-d0,1.7)*.85+w*.22)*uK);}', THREE.FrontSide), 6); a.position.y = 0.9; a.scale.y = 1.2;
    const rs = [0, 1].map((i) => { const x = B.mesh(new THREE.TorusGeometry(0.85, 0.045, 6, 40), B.mat('void main(){float s=pow(.5+.5*cos((q.x*2.-uT*2.)*6.2832),2.);gl_FragColor=vec4(mix(cA,cB,s),(.3+s*.7)*uK);}'), 7); x.position.y = 0.5 + i * 0.8; return x; });
    return { object: B.object, update(t) { B.u.uT.value = t; B.u.uK.value = clamp(t / 0.12); rs.forEach((x, i) => x.rotation.set(1.57 + Math.sin(t * 6 + i * 3) * 0.3, Math.cos(t * 5 + i) * 0.3, t * 9)); return (B.object.visible = t < L); }, dispose: B.dispose };
  },
  scarlet_slam: (THREE, o = {}) => {
    const B = base(THREE, o), r = o.r || 1.5, L = 0.7, g = flat(THREE, B, r, 'void main(){vec2 p=q*2.-1.;float d=length(p),a=atan(p.y,p.x);if(d>1.)discard;float n=ns(vec3(a*3.,d*2.,1.)),c=smoothstep(.1,.02,abs(fract(a*1.75+n*.5)-.5)*d)*smoothstep(1.,.3,d),e=clamp(uT*2.6,0.,1.),l=smoothstep(.12,.02,abs(d-e));gl_FragColor=vec4(mix(cA,cB,max(c*.5,l)),(max(c,l)+.3*smoothstep(1.,0.,d))*uK);}', 0.07, 3);
    const beam = B.mesh(new THREE.CylinderGeometry(0.5, 0.75, 3.4, 20, 1, true), B.mat('void main(){float n=ns(vec3(q.x*12.,q.y*4.+uT*14.,0.));gl_FragColor=vec4(mix(cA,cB,n),smoothstep(1.,.1,q.y)*(.35+n*.6)*uK*uK);}', 0, true), 6); beam.position.y = 1.7;
    const f = B.bits(o.low ? 9 : 20, 0.13, (h, t) => { const p = clamp(t / L), a = h(1) * 6.28, R = r * (0.3 + h(2) * 0.9) * out(p); return [Math.cos(a) * R, Math.max(0.05, 0.2 + h(3) * 6 * p - 7 * p * p), Math.sin(a) * R, 1.3 * (1 - p)]; });
    return { object: B.object, update(t) { const k = 1 - clamp(t / L); B.u.uT.value = t / L; B.u.uK.value = k; g.scale.setScalar(1); beam.scale.set(1 - k * 0.3, 1, 1 - k * 0.3); f(t, k); return (B.object.visible = t < L); }, dispose: B.dispose };
  },
};
