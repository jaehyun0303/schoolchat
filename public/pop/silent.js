// 사일런트 솔트 쿠키 모델 준비: 투구·갑옷·검·연기 그림은 silent.glb에 있고, 뼈대·팔·연기·눈빛·동작은 여기서 만들어요
// 앞 = +z, 왼쪽 = +x. 처음 자세에서 뼈가 돌아가 있지 않아서 동작은 각도(라디안)만 적으면 돼요. 다리는 없고 연기 위에 떠 있어요
const BONES = { // 이름: [부모, x, y, z]. 순서는 silent.glb의 뼈 번호와 같아야 해요
  Hip: [null, 0, 0.42, 0], Spine01: ['Hip', 0, 0.48, 0], Spine02: ['Spine01', 0, 0.57, 0], Head: ['Spine02', 0, 0.68, 0.005],
  R_Upperarm: ['Spine02', -0.185, 0.61, 0.01], R_Forearm: ['R_Upperarm', -0.255, 0.495, 0.01], R_Hand: ['R_Forearm', -0.285, 0.39, 0.02],
  L_Upperarm: ['Spine02', 0.185, 0.61, 0.01], L_Forearm: ['L_Upperarm', 0.255, 0.495, 0.01], L_Hand: ['L_Forearm', 0.285, 0.39, 0.02],
  Cape1: ['Spine02', 0, 0.66, -0.03], Cape2: ['Cape1', 0, 0.51, -0.14], Cape3: ['Cape2', 0, 0.37, -0.235], Cape4: ['Cape3', 0, 0.24, -0.32],
  Hair1: ['Head', 0, 1.06, -0.08], Hair2: ['Hair1', -0.09, 1.075, -0.19], Hair3: ['Hair2', -0.18, 1.09, -0.3], Hair4: ['Hair3', -0.27, 1.1, -0.41],
  Skirt: ['Hip', 0, 0.5, 0],
};
const NAMES = Object.keys(BONES), at = (n) => BONES[n].slice(1), mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, bump = (x, w) => Math.exp(-(x / w) * (x / w)), hex = (c) => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255].map((v) => v ** 2.2), blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const STEEL = hex(0x1c1e2b), DEEP = hex(0x0c0d14), EDGE = hex(0x8b91a8), CLOTH = hex(0x17182a), INNER = hex(0x4b3f78), SALT = hex(0xb3abdc), HAIR = hex(0xc9cbdc), BLADE = hex(0x9ca3b8), GLOW = hex(0x5b2ee0);
const SHINE = { steel: 1, trim: 1.5, cloth: 0.12, hair: 0.45, salt: 1.7, blade: 2, dark: 0 };

// ----- 조각 모으기: 모든 조각을 한 덩어리(그리기 한 번)로 합쳐요 -----
function sculptor(THREE) {
  const P = [], N = [], C = [], I = [], W = [], X = [], idx = [], M4 = THREE.Matrix4, V = THREE.Vector3;
  // geo를 옮겨 붙여요. col: 색 또는 (x,y,z)=>색, bone: 뼈 이름 또는 (x,y,z)=>[뼈, 뼈, 섞는 정도], shine: 광택, glow: 스스로 빛나는 정도
  function add(geo, col, bone, { m, shine = SHINE.steel, glow = 0 } = {}) {
    if (m) geo.applyMatrix4(m); const p = geo.attributes.position, n = geo.attributes.normal, o = P.length / 3;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), c = typeof col === 'function' ? col(x, y, z, i) : col, b = typeof bone === 'function' ? bone(x, y, z) : [bone, bone, 0];
      P.push(x, y, z); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(...c); I.push(NAMES.indexOf(b[0]), NAMES.indexOf(b[1]), 0, 0); W.push(1 - b[2], b[2], 0, 0); X.push(typeof shine === 'function' ? shine(x, y, z) : shine, typeof glow === 'function' ? glow(x, y, z) : glow);
    }
    const q = geo.index; if (q) for (let i = 0; i < q.count; i++) idx.push(q.getX(i) + o); else for (let i = 0; i < p.count; i++) idx.push(i + o); geo.dispose();
  }
  // u, v 격자로 만든 면. closed면 u의 양 끝 법선을 이어서 이음매가 안 보여요
  // 겉면은 저절로 바깥을 봐요: 닫힌 모양은 제 가운데에서, 열린 판은 몸의 축에서 바깥 (inside면 반대)
  function surf(nu, nv, fn, closed, inside) {
    const g = new THREE.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...fn(i / nu, j / nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    { const n = g.attributes.normal, c = new V(), k = p.length / 3; let q = 0; if (closed) for (let i = 0; i < k; i++) c.add(new V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); c.divideScalar(k); for (let i = 0; i < k; i++) q += n.getX(i) * (p[i * 3] - c.x) + (closed ? n.getY(i) * (p[i * 3 + 1] - c.y) : 0) + n.getZ(i) * (p[i * 3 + 2] - c.z); if (q < 0 !== !!inside) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); } }
    if (closed) { const n = g.attributes.normal, v = new V(), w = new V(); for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } } return g;
  }
  // 옆모습([반지름, 높이])을 돌려 만든 갑옷 조각. sz = 앞뒤 납작함, f(각도, 높이비율) = 덧붙이는 두께 (각도 0 = 앞)
  function turn(prof, seg, { sx = 1, sz = 1, f = null, from = 0, to = 1 } = {}) {
    const K = prof.length - 1, at2 = (v) => { const q = v * K, i = Math.min(K - 1, Math.floor(q)), t = q - i, a = prof[Math.max(0, i - 1)], b = prof[i], c = prof[i + 1], d = prof[Math.min(K, i + 2)], cr = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return [Math.max(0.0005, cr(0)), cr(1)]; };
    return surf(seg, K * 3, (u, v) => { const a = mix(from, to, u) * Math.PI * 2, [r, y] = at2(v), e = f ? f(Math.atan2(Math.sin(a), Math.cos(a)), v) : 0; return [Math.sin(a) * (r + e) * sx, y, Math.cos(a) * (r + e) * sz]; }, to - from === 1);
  }
  // 납작한 판(옆모습 곡선)을 두께 있게. 모서리를 깎아서 빛이 걸려요
  function slab(pts, depth, bevel = 0.006) { const s = new THREE.Shape(pts.map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return g; }
  // 끝이 가늘어지는 납작한 가닥 (머리카락, 천 끈)
  function lock(pts, w, h, n = 16, m = 7, tw = 0) {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => new V(...q))), o = new V(), t = new V(), s = new V(), k = new V();
    return surf(m, n, (u, v) => { c.getPointAt(Math.min(1, v), o); c.getTangentAt(Math.min(1, v), t); s.set(1, 0, 0).applyAxisAngle(t, tw * v); s.addScaledVector(t, -s.dot(t)).normalize(); k.crossVectors(t, s); const a = u * Math.PI * 2, q = (v < 0.12 ? 0.55 + 0.45 * v / 0.12 : 1) * (1 - ss(0.45, 1, v) * 0.97); return [0, 1, 2].map((i) => o.getComponent(i) + s.getComponent(i) * Math.cos(a) * w * q + k.getComponent(i) * Math.sin(a) * h * q); }, true);
  }
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new M4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(sx, sy, sz));
  function build() { const g = new THREE.BufferGeometry(); for (const [n, l, k] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aShine', X, 2], ['skinWeight', W, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, k)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setIndex(idx); return g; }
  return { add, surf, turn, slab, lock, place, build };
}

// 팔: 어두운 쇠 팔목 갑옷과 손. 받은 갑옷에 없던 부분이라 같은 빛깔로 빚어요
function sculpt(THREE) {
  const S = sculptor(THREE), { add, surf, turn, slab, lock, place } = S;
  // ----- 팔: 어깨 갑옷, 팔, 팔꿈치, 큰 팔목 갑옷, 손 -----
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'R' : 'L', U = `${k}_Upperarm`, F = `${k}_Forearm`, Hn = `${k}_Hand`, big = s > 0 ? 1.16 : 1; const [ux, uy] = at(U), [fx, fy] = at(F), [hx, hy, hz] = at(Hn);
    const limb = (a, b, r0, r1, bone, col, f) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), g = turn([[r0 * 0.6, 0], [r0, L * 0.1], [mix(r0, r1, 0.5), L * 0.5], [r1, L * 0.9], [r1 * 0.6, L]], 18, { f }); add(g, col, bone, { m: new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1)) }); };
    limb([fx, fy - 0.01, 0], [ux * 0.86, uy + 0.05, 0], 0.037, 0.05, U, DEEP); add(new THREE.SphereGeometry(0.043, 16, 10), STEEL, F, { m: place(fx, fy, 0) }); add(new THREE.ConeGeometry(0.02, 0.055, 10), EDGE, F, { m: place(fx + s * 0.01, fy + 0.006, -0.045, -1.75), shine: 1.5 });
    limb([hx, hy + 0.012, hz], [fx, fy, 0], 0.043, 0.062, F, (x, y) => blend(blend(STEEL, DEEP, 0.2), EDGE, clamp(ss(fy - 0.026, fy - 0.012, y) * 0.9 + ss(hy + 0.032, hy + 0.02, y) * 0.8))); add(slab([[-0.017, -0.045], [0.017, -0.045], [0.023, 0.03], [0, 0.072], [-0.023, 0.03]], 0.008, 0.005), blend(STEEL, EDGE, 0.45), F, { m: place(mix(hx, fx, 0.55) + s * 0.054, mix(hy, fy, 0.55), 0, 0, s * Math.PI / 2, s * 0.17), shine: 1.5 });
    add(new THREE.SphereGeometry(0.036, 14, 10), DEEP, Hn, { m: place(hx, hy - 0.022, hz + 0.004, 0, 0, 0, 0.92, 1.02, 1.08) }); for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.0095, 0.022, 3, 8), blend(STEEL, EDGE, 0.25), Hn, { m: place(hx + s * 0.021 - s * 0.003, hy - 0.022 + (i - 1.5) * 0.0145, hz + 0.022, 1.57, 0, s * 0.35), shine: 1.2 }); add(new THREE.CapsuleGeometry(0.011, 0.02, 3, 8), STEEL, Hn, { m: place(hx - s * 0.018, hy - 0.012, hz + 0.03, 1.2, 0, s * -0.5) });
  }
  return S.build();
}

// 쇠, 천, 소금이 서로 다르게 반짝이는 재질. 조명 하나로도 갑옷 느낌이 나게 하늘빛 반사와 테두리 빛을 더해요
function skin(THREE) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.customProgramCacheKey = () => 'silent1';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aShine;varying vec2 vSh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSh=aShine;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSh;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 n=normalize(vNormal),v=normalize(vViewPosition);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),2.6),h=r.y*.5+.5,hz=exp(-pow((r.y-.18)*5.,2.)),sp=pow(max(dot(r,normalize(vec3(-.35,.8,.5))),0.),26.),sh=vSh.x;
vec3 env=mix(vec3(.030,.030,.055),vec3(.30,.34,.50),smoothstep(.35,1.,h))+vec3(.34,.36,.50)*hz*.55;totalEmissiveRadiance+=(env*(.10+diffuseColor.rgb*1.5)+vec3(.95,.97,1.)*sp*(.16+diffuseColor.rgb*.9))*sh+vec3(.40,.38,.72)*f*(.16+.34*min(sh,1.))+diffuseColor.rgb*(.16+vSh.y*1.4);}`);
  }; return m;
}

// ----- 재질: 받은 갑옷, 연기 망토와 깃털, 피어오르는 연기, 눈빛 -----
const VS = '#include <common>\n#include <skinning_pars_vertex>\n', SKV = '\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const NZ = 'float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}float fb2(vec2 p){return n2(p)*.55+n2(p*2.03+7.1)*.29+n2(p*4.1+3.7)*.16;}';
// 받은 그림을 그대로 쓰고, 하늘빛 테두리와 쇠의 반짝임만 더해요
function plate(THREE, map) {
  map.anisotropy = 4; const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'salt2';
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 n=normalize(vNormal),v=normalize(vViewPosition);if(dot(n,v)<0.)n=-n;vec3 r=reflect(-v,n);float f=pow(1.-max(dot(n,v),0.),2.4),l=max(diffuseColor.g,diffuseColor.b),hz=exp(-pow((r.y-.22)*4.5,2.)),sp=pow(max(dot(r,normalize(vec3(-.35,.8,.5))),0.),22.);
diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1.))*1.15;totalEmissiveRadiance+=diffuseColor.rgb*(.30+.5*smoothstep(.2,.6,l))+vec3(.46,.54,.86)*f*.62+vec3(.42,.46,.64)*hz*(.035+l*.5)+vec3(.85,.9,1.)*sp*(.05+l*.8);}`); }; return m;
}
// 연기 두 장: 그림의 윤곽선(알파 = 윤곽까지의 거리)을 흐르는 무늬로 일그러뜨려서 끝자락이 계속 피어올라요. k.x = 뿌리 0 → 끝 1, k.y = 0·1 망토, 2 깃털
function fume(THREE, map) {
  map.anisotropy = 4; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  return new THREE.ShaderMaterial({ uniforms: { map: { value: map }, T: { value: 0 }, uE: { value: 0 }, uL: { value: 1 } }, side: THREE.DoubleSide, transparent: true, vertexShader: `attribute vec2 uv1;varying vec2 vU,vK;varying float vF;uniform float T;\n${VS}void main(){vU=uv;vK=uv1;${SKV}
float a=uv1.x,q=step(1.5,uv1.y);vec3 w=vec3(sin(T*2.1+a*7.+uv.x*9.),sin(T*2.6-a*6.+uv.x*13.),sin(T*1.7+a*8.+uv.y*11.));transformed+=w*a*a*mix(vec3(.012,.012,.022),vec3(.02,.034,.02),q);vec4 mv=modelViewMatrix*vec4(transformed,1.);vF=transformed.y;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform sampler2D map;uniform float T,uE,uL;varying vec2 vU,vK;varying float vF;${NZ}void main(){float a=vK.x,q=step(1.5,vK.y),L=vK.y-q*2.;vec2 d=mix(vec2(.03,.95),vec2(-.85,-.55),q),p=vU*mix(8.,9.,q)-d*T*mix(.5,.7,q)+L*3.7*(1.-q);
float n=fb2(p),m=fb2(p*1.7+vec2(5.,-T*.35)+n*1.6);vec2 u=vU+(vec2(n,m)-.5)*(.012+.055*a);vec2 lo=mix(vec2(.003,.003),vec2(.003,.503),q),hi=mix(vec2(.809,.497),vec2(.497,.966),q);u=clamp(u,lo,hi);vec4 t=texture2D(map,u);
float s=t.a+(m-.5)*(.04+.40*a*a)-(1.-q)*(L<.5?0.:.05),e=max(fwidth(s),.012),o=smoothstep(.5-e*1.5,.5+e*1.5,s);if(o<.5)discard;o=1.;
vec3 c=pow(t.rgb,vec3(.92))*1.35;float w=smoothstep(.36,.72,n)*(.35+a),rim=smoothstep(.74,.5,s)*a*a;c+=vec3(.085,.09,.155)*w*(.3+a);c*=1.-.45*smoothstep(.45,.75,m)*(1.-a*.4);c+=vec3(.20,.23,.42)*rim+vec3(.30,.22,.75)*uE*rim*.8;c*=(1.-q)*(L<.5?0.:1.)>.5?.55:1.;
gl_FragColor=vec4(c*uL,o*mix(1.,.80,smoothstep(.45,1.,a)));${OUT}` });
}
// 피어오르는 연기 알갱이: 뼈에 붙어 태어나서 위와 뒤로 흩어져요. aS = [씨앗, 크기, 종류, 빠르기]. 종류 0 깃털, 1 망토 끝, 2 발밑
const PUFF = 64;
function puffs(THREE) {
  const g = new THREE.BufferGeometry(), P = [], C = [], A = [], I = [], W = [], X = [], n = (b) => NAMES.indexOf(b); let sd = 11; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < PUFF; i++) {
    let p, b, k; if (i < 20) { const t = R(), h = Math.min(3, Math.floor(t * 4)); k = 0; b = i < 6 ? 'Head' : `Hair${h + 1}`; const q = i < 6 ? [0, 1.03, -0.06] : at(b); p = [q[0] + (R() - 0.5) * 0.16, q[1] + (R() - 0.35) * 0.16, q[2] + (R() - 0.5) * 0.12]; }
    else if (i < 40) { const x = (R() - 0.5) * 1.05, h = R(); k = 1; b = h < 0.2 ? 'Cape3' : 'Cape4'; const q = at(b), e = R() * 0.1; p = [x * (h < 0.2 ? 0.8 : 1), q[1] - 0.02 - e, q[2] + x * x * 0.45 - 0.01 - e * 0.65]; }
    else { const a = (i / 24) * 6.283 * 2.7, r = 0.03 + R() * 0.12; k = 2; b = 'Hip'; p = [Math.sin(a) * r, 0.3 - R() * 0.14, Math.cos(a) * r * 0.8]; }
    const z = [0.115, 0.12, 0.165][k] * (0.75 + R() * 0.6), s = [i / PUFF * 7.3 % 1, z, k, 0.75 + R() * 0.5]; for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(...p); C.push(...c); A.push(...s); I.push(n(b), 0, 0, 0); W.push(1, 0, 0, 0); } X.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 2)); g.setAttribute('aS', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(X);
  return [g, new THREE.ShaderMaterial({ uniforms: { T: { value: 0 }, uV: { value: new THREE.Vector3() }, uE: { value: 0 }, uL: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: `attribute vec2 aC;attribute vec4 aS;varying vec2 vC;varying vec4 vA;uniform float T;uniform vec3 uV;\n${VS}void main(){${SKV}
float k=aS.z,g=T*aS.w*(k<.5?.62:k<1.5?.55:.5)+aS.x*9.,q=fract(g),id=floor(g)+aS.x*57.;vec4 w=modelMatrix*vec4(transformed,1.);float S=length(modelMatrix[1].xyz);
vec3 r=vec3(sin(id*12.9+aS.x*40.),0.,cos(id*7.3+aS.x*31.));vec3 hem=normalize(mat3(modelMatrix)*(mat3(boneMatX)*vec3(0.,-.84,-.55)));vec3 dr=k<.5?vec3(0.,.34*q,0.)+r*.10*q:k<1.5?hem*.17*q+vec3(0.,.10*q*q,0.)+r*.05*q:vec3(0.,-.30*q+.12*q*q,0.)+r*(.05+.16*q);w.xyz+=(dr+vec3(sin(q*5.+id),0.,cos(q*4.+id*2.))*.025*q)*S-uV*q*(k<.5?.10:k<1.5?.055:.05);w.y=max(w.y,modelMatrix[3].y+.02*S);
float sz=aS.y*S*(.55+1.0*q)*smoothstep(0.,.12,q),a=id*2.4+q*(mod(floor(id),2.)<.5?1.3:-1.3);vec4 m=viewMatrix*w;m.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*aC*sz;vC=aC;vA=vec4(q,k,id,smoothstep(0.,.25,q));gl_Position=projectionMatrix*m;}`,
    fragmentShader: `varying vec2 vC;varying vec4 vA;uniform float uE,uL;${NZ}void main(){float q=vA.x,d=length(vC);if(d>1.)discard;float n=fb2(vC*2.7+vA.z*3.1+vec2(0.,-q*1.2)),s=(1.-d)*1.2+(n-.5)*1.25-q*.5-.08,a=smoothstep(.0,.42,s);if(a<.01)discard;float r=smoothstep(.6,.1,s);
vec3 c=mix(vec3(.010,.010,.020),mix(vec3(.075,.08,.148),vec3(.040,.042,.082),step(1.5,vA.y)),clamp(q*1.1+n*.9-.4,0.,1.));c+=vec3(.075,.085,.16)*r*(.35+q)+vec3(.20,.12,.6)*uE*r*.22;gl_FragColor=vec4(c*uL,a*vA.w*(vA.y>1.5?.86:.78)*(1.-smoothstep(.55,1.,q)));${OUT}` })];
}
// 눈빛: 투구 앞면에 겹쳐 그려서 눈구멍 모양 그대로 빛나요. 화가 날수록(uE) 하얗게 타올라요
function eyes(THREE, src) {
  const p = src.attributes.position, J = src.attributes.skinIndex, x = src.index, H = NAMES.indexOf('Head'), ix = [], g = new THREE.BufferGeometry(), P = [], hl = [];
  for (let i = 0; i < x.count; i += 3) { const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)]; if (t.every((v) => J.getX(v) === H && p.getZ(v) > 0.02)) for (const v of t) { ix.push(P.length / 3); P.push(p.getX(v), p.getY(v), p.getZ(v)); hl.push(0); } }
  const o = P.length / 3; for (const [a, b] of [[-0.34, 0.56], [0.34, 0.56], [0.34, 1.1], [-0.34, 1.1]]) { P.push(a, b, 0.235); hl.push(1); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
  const n = P.length / 3, I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { I[i * 4] = H; W[i * 4] = 1; } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(hl, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(ix);
  return [g, new THREE.ShaderMaterial({ uniforms: { uE: { value: 0 }, T: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: `attribute float aH;varying vec3 vP;varying float vH;\n${VS}void main(){vP=position;vH=aH;${SKV}gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);}`,
    fragmentShader: `varying vec3 vP;varying float vH;uniform float uE,T;
float eye(vec2 p){vec2 v[7];v[0]=vec2(.103,.196);v[1]=vec2(.0362,.1233);v[2]=vec2(.0335,.0095);v[3]=vec2(.0421,.0095);v[4]=vec2(.0495,.096);v[5]=vec2(.0895,.14);v[6]=vec2(.0878,.168);float d=1e3,s=1.;vec2 b=v[6];for(int i=0;i<7;i++){vec2 a=v[i],e=b-a,w=p-a,q=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(q,q));bvec3 c=bvec3(p.y>=a.y,p.y<b.y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;b=a;}return s*sqrt(d);}
void main(){vec2 p=vec2(abs(vP.x/1.25-.0028),(vP.y-.6925)/1.25);float d=eye(p),f=.92+.08*sin(T*17.)*sin(T*7.3),k=uE*f;vec3 vio=vec3(.36,.22,1.);
float in_=smoothstep(.0018,-.0022,d),g1=exp(-max(d,0.)*240.),g2=exp(-max(d,0.)*60.);vec3 c;if(vH>.5){vec2 e=abs(vP.xy-vec2(.0035,.83))/vec2(.34,.27);c=vio*exp(-max(d,0.)*20.)*.05*k*k*smoothstep(1.,.35,max(e.x,e.y));}else c=in_*mix(vio*.55,vec3(1.35,1.3,1.6),smoothstep(.1,.75,k))*(.10+1.25*k)+vio*(g1*.8+g2*.07)*k;
gl_FragColor=vec4(c,1.);${OUT}` })];
}

// ----- 동작 -----
// 각도 [x, y, z]. 팔다리는 x가 -면 앞으로, 오른팔은 z가 -면 바깥으로(왼팔은 +). h = 몸 높이
const GUARD = { Spine01: [0.10, -0.12, 0], Spine02: [0.08, -0.18, 0], Head: [-0.12, 0.28, 0], R_Upperarm: [0.32, 0, -0.42], R_Forearm: [-0.55, 0, 0.1], R_Hand: [0.38, 0.15, 0.1], L_Upperarm: [-0.15, 0, 0.32], L_Forearm: [-0.75, 0, -0.35], L_Hand: [0, 0, 0], R_Thigh: [0.24, 0, -0.12], R_Calf: [0.30, 0, 0.05], R_Foot: [-0.38, 0, 0.05], L_Thigh: [-0.36, 0, 0.14], L_Calf: [0.42, 0, -0.08], L_Foot: [-0.08, 0, -0.05], h: -0.022 };
const LUNGE = { R_Thigh: [0.75, 0, -0.12], R_Calf: [0.32, 0, 0], R_Foot: [-0.2, 0, 0], L_Thigh: [-1.05, 0, 0.1], L_Calf: [1.05, 0, 0], L_Foot: [-0.05, 0, 0], h: -0.085 };
const FLY = { Cape1: [0.12, 0, 0], Cape2: [0.16, 0, 0], Cape3: [0.14, 0, 0], Cape4: [0.12, 0, 0], Hair1: [0.55, 0, 0], Hair2: [0.3, 0, 0], Hair3: [0.2, 0, 0], Hair4: [0.15, 0, 0] };
export const MOVES = {
  1: { d: 0.40, k: [[0, { ...GUARD, Spine01: [0.1, -0.5, 0], Spine02: [0.05, -0.6, 0], Head: [-0.1, 0.9, 0], R_Upperarm: [0.2, 0, -1.35], R_Forearm: [-0.4, 0, 0], R_Hand: [1.2, 0, 0] }], [0.18, { ...LUNGE, ...FLY, Spine01: [0.25, -0.55, 0], Spine02: [0.2, -0.65, 0], Head: [-0.35, 1.0, 0], R_Upperarm: [-0.1, -0.5, -1.45], R_Forearm: [-0.35, 0, 0], R_Hand: [1.3, 0, 0], L_Upperarm: [-0.9, 0, 0.3], L_Forearm: [-0.6, 0, 0] }], [0.48, { ...LUNGE, ...FLY, Spine01: [0.35, 0.45, 0], Spine02: [0.25, 0.55, 0], Head: [-0.45, -0.8, 0], R_Upperarm: [-1.45, 0.55, 0.15], R_Forearm: [-0.12, 0, 0], R_Hand: [1.45, 0, -0.5], L_Upperarm: [0.75, 0, 0.75], L_Forearm: [-0.3, 0, 0] }], [0.78, { ...LUNGE, ...FLY, Spine01: [0.32, 0.5, 0], Spine02: [0.22, 0.6, 0], Head: [-0.4, -0.9, 0], R_Upperarm: [-1.25, 0.7, 0.35], R_Forearm: [-0.25, 0, 0], R_Hand: [1.45, 0, -0.7], L_Upperarm: [0.8, 0, 0.8], L_Forearm: [-0.3, 0, 0] }], [1, GUARD]] },
  2: { d: 0.40, k: [[0, { ...GUARD, Spine02: [0.1, 0.6, 0], Head: [-0.1, -0.5, 0], R_Upperarm: [-1.2, 0.8, 0.4], R_Forearm: [-0.6, 0, 0], R_Hand: [1.3, 0, -0.8] }], [0.18, { ...LUNGE, ...FLY, Spine01: [0.25, 0.5, 0], Spine02: [0.2, 0.65, 0], Head: [-0.35, -0.95, 0], R_Upperarm: [-1.35, 0.85, 0.45], R_Forearm: [-0.7, 0, 0], R_Hand: [1.3, 0, -0.9], L_Upperarm: [0.5, 0, 0.6], L_Forearm: [-0.4, 0, 0] }], [0.5, { ...LUNGE, ...FLY, Spine01: [0.3, -0.5, 0], Spine02: [0.2, -0.6, 0], Head: [-0.4, 0.95, 0], R_Upperarm: [-1.1, -0.5, -0.95], R_Forearm: [-0.08, 0, 0], R_Hand: [1.4, 0, 0.4], L_Upperarm: [0.5, 0, 0.9], L_Forearm: [-0.5, 0, 0] }], [0.8, { ...LUNGE, ...FLY, Spine01: [0.28, -0.6, 0], Spine02: [0.18, -0.7, 0], Head: [-0.4, 1.1, 0], R_Upperarm: [-0.7, -0.6, -1.25], R_Forearm: [-0.1, 0, 0], R_Hand: [1.3, 0, 0.5], L_Upperarm: [0.4, 0, 0.9], L_Forearm: [-0.5, 0, 0] }], [1, GUARD]] },
  ult: { d: 1.15, k: [[0, GUARD], [0.2, { ...GUARD, Spine01: [-0.1, 0, 0], Spine02: [-0.15, 0, 0], Head: [-0.35, 0, 0], R_Upperarm: [-2.75, 0, -0.18], R_Forearm: [-0.15, 0, 0], R_Hand: [1.35, 0, 0], L_Upperarm: [0.35, 0, 0.75], L_Forearm: [-0.35, 0, 0], h: 0.012, ...FLY }], [0.74, { ...GUARD, Spine01: [-0.12, 0, 0], Spine02: [-0.18, 0, 0], Head: [-0.4, 0, 0], R_Upperarm: [-2.85, 0, -0.14], R_Forearm: [-0.08, 0, 0], R_Hand: [1.4, 0, 0], L_Upperarm: [0.4, 0, 0.8], L_Forearm: [-0.35, 0, 0], h: 0.012, Cape1: [0.75, 0, 0], Cape2: [0.4, 0, 0], Hair1: [0.7, 0, 0], Hair2: [0.35, 0, 0] }], [1, GUARD]] },
  plant: { d: 0.85, k: [[0, GUARD], [0.13, { ...GUARD, Spine02: [-0.2, 0, 0], Head: [0.1, 0, 0], R_Upperarm: [-2.3, 0.3, 0.05], R_Forearm: [-0.7, 0, 0.2], R_Hand: [3.0, 0, 0], L_Upperarm: [-2.2, -0.35, 0], L_Forearm: [-0.9, 0, -0.25], h: 0.02, ...FLY }], [0.26, { ...LUNGE, Spine01: [0.45, 0, 0], Spine02: [0.35, 0, 0], Head: [-0.2, 0, 0], R_Upperarm: [-1.15, 0.35, 0.15], R_Forearm: [-0.35, 0, 0.15], R_Hand: [2.55, 0, 0], L_Upperarm: [-1.15, -0.45, -0.1], L_Forearm: [-0.4, 0, -0.2], Cape1: [0.9, 0, 0], Cape2: [0.4, 0, 0], Hair1: [0.5, 0, 0], h: -0.1 }], [0.78, { ...LUNGE, Spine01: [0.42, 0, 0], Spine02: [0.32, 0, 0], Head: [-0.05, 0, 0], R_Upperarm: [-1.15, 0.35, 0.15], R_Forearm: [-0.35, 0, 0.15], R_Hand: [2.55, 0, 0], L_Upperarm: [-1.15, -0.45, -0.1], L_Forearm: [-0.4, 0, -0.2], h: -0.1 }], [1, GUARD]] },
  call: { d: 0.8, k: [[0, GUARD], [0.28, { ...GUARD, Spine02: [-0.15, 0.25, 0], Head: [-0.3, 0, 0], L_Upperarm: [-2.7, 0, 0.3], L_Forearm: [-0.25, 0, 0], L_Hand: [-0.4, 0, 0], ...FLY, h: 0.01 }], [0.46, { ...GUARD, Spine01: [0.22, 0.2, 0], Spine02: [0.2, 0.25, 0], Head: [-0.2, -0.3, 0], L_Upperarm: [-1.35, 0, 0.1], L_Forearm: [-0.15, 0, 0], L_Hand: [0.4, 0, 0], h: -0.04 }], [0.76, { ...GUARD, Spine01: [0.2, 0.2, 0], Spine02: [0.18, 0.25, 0], Head: [-0.2, -0.3, 0], L_Upperarm: [-1.3, 0, 0.1], L_Forearm: [-0.15, 0, 0], L_Hand: [0.4, 0, 0], h: -0.04 }], [1, GUARD]] },
};
export function strike(THREE, D, m, t) { // m = 동작 이름, t = 시작한 뒤 흐른 시간. 끝나면 false
  const M = MOVES[m], q = t / M.d; if (q >= 1) return false; let i = 0; while (i < M.k.length - 2 && q > M.k[i + 1][0]) i++; const [a, A] = M.k[i], [b, B] = M.k[i + 1], f = ss(0, 1, (q - a) / (b - a)), w = Math.min(1, q / 0.09, (1 - q) / 0.2), hip = D.bones.Hip;
  if (!D.undo) { const l = NAMES.map((n) => [D.bones[n], D.bones[n].quaternion.clone()]), y = hip.position.y; D.undo = () => { for (const [o, v] of l) o.quaternion.copy(v); hip.position.y = y; }; } // 다음 장면 전에 되돌려요
  const e = new THREE.Euler(), Q = (r) => new THREE.Quaternion().setFromEuler(e.set(...(r || [0, 0, 0]), 'YXZ')); for (const n of NAMES) if (A[n] || B[n]) { const c = n.startsWith('Hair') ? 0.3 : 1, z = (r) => Q(r && r.map((v) => v * c)); D.bones[n].quaternion.slerp(z(A[n]).slerp(z(B[n]), f), w); }
  hip.position.y = mix(hip.position.y, BONES.Hip[2] + mix(A.h || 0, B.h || 0, f), w); return true;
}
function clip(THREE, name, d, n, pose) { // pose(0~1) → 뼈마다 각도
  const T = [], q = {}, H = [], e = new THREE.Euler(), k = new THREE.Quaternion(); for (let i = 0; i <= n; i++) { const p = pose((i / n) * Math.PI * 2); T.push((i / n) * d); H.push(0, BONES.Hip[2] + (p.h || 0), 0); for (const b of NAMES) k.setFromEuler(e.set(...(p[b] || [0, 0, 0]).map((v) => (b.startsWith('Hair') ? v * 0.3 : v)), 'YXZ')).toArray(q[b] || (q[b] = []), i * 4); }
  return new THREE.AnimationClip(name, d, [new THREE.VectorKeyframeTrack('Hip.position', T, H), ...NAMES.map((b) => new THREE.QuaternionKeyframeTrack(b + '.quaternion', T, q[b]))]);
}
const idle = (a) => { const s = Math.sin(a), c = Math.sin(a - 0.7), g = {}; for (const n in GUARD) g[n] = Array.isArray(GUARD[n]) ? [...GUARD[n]] : GUARD[n]; g.h += s * 0.005; g.Spine02[0] += s * 0.02; g.Head[0] -= s * 0.015; g.R_Upperarm[2] -= s * 0.03; g.R_Hand[0] += c * 0.03; g.L_Upperarm[2] += s * 0.03; return { ...g, Cape1: [0.06 + c * 0.03, 0, 0], Cape2: [0.02 + Math.sin(a - 1.2) * 0.05, 0, c * 0.02], Cape3: [Math.sin(a - 1.8) * 0.06, 0, c * 0.03], Cape4: [Math.sin(a - 2.4) * 0.09, 0, c * 0.03], Hair1: [0.02 + c * 0.02, 0, c * 0.02], Hair2: [Math.sin(a - 1.2) * 0.04, 0, c * 0.03], Hair3: [Math.sin(a - 1.8) * 0.06, 0, c * 0.05], Hair4: [Math.sin(a - 2.4) * 0.08, 0, c * 0.06] }; };
// 달리기: 몸을 낮게 숙이고 두 팔은 뒤로. 검은 뒤로 끌려요
const run = (a) => { const s = Math.sin(a), c = Math.cos(a), up = (v) => Math.max(0, v), leg = (q) => [[-0.15 - Math.sin(q) * 0.85, 0, 0], [0.25 + up(Math.cos(q)) * 1.25, 0, 0], [-0.1 + Math.sin(q) * 0.3, 0, 0]], R = leg(a), L = leg(a + Math.PI), w = Math.sin(a * 2);
  return { h: -0.035 + Math.abs(c) * 0.028, Hip: [0.12, s * 0.12, 0], Spine01: [0.26, -s * 0.12, 0], Spine02: [0.2, -s * 0.12, 0], Head: [-0.5, s * 0.1, 0], R_Upperarm: [0.95 + w * 0.05, 0, -0.42], R_Forearm: [-0.2, 0, 0], R_Hand: [2.0, 0, 0.15], L_Upperarm: [0.85 - w * 0.05, 0, 0.45], L_Forearm: [-0.3, 0, 0], R_Thigh: R[0], R_Calf: R[1], R_Foot: R[2], L_Thigh: L[0], L_Calf: L[1], L_Foot: L[2], Skirt: [-0.05 + w * 0.04, 0, 0],
    Cape1: [-0.3 + w * 0.05, 0, 0], Cape2: [-0.02 + Math.sin(a * 2 - 0.9) * 0.08, 0, s * 0.04], Cape3: [0.08 + Math.sin(a * 2 - 1.7) * 0.12, 0, s * 0.05], Cape4: [0.1 + Math.sin(a * 2 - 2.5) * 0.18, 0, 0], Hair1: [0.75 + w * 0.05, 0, 0], Hair2: [0.2 + Math.sin(a * 2 - 0.9) * 0.12, 0, s * 0.08], Hair3: [0.08 + Math.sin(a * 2 - 1.7) * 0.18, 0, s * 0.1], Hair4: [Math.sin(a * 2 - 2.5) * 0.25, 0, s * 0.1] }; };
export function prep(THREE, g) {
  const S = new THREE.Group(), B = {}, bones = NAMES.map((n) => { const b = B[n] = new THREE.Bone(), [p, x, y, z] = BONES[n], o = p ? at(p) : [0, 0, 0]; b.name = n; b.position.set(x - o[0], y - o[1], z - o[2]); (p ? B[p] : S).add(b); return b; }); S.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(bones), src = {}; g.scene.traverse((o) => { if (o.isMesh) src[o.name] = o; }); const add = (n, geo, mat, sh, ord = 0) => { const m = new THREE.SkinnedMesh(geo, mat); m.name = 'salt_' + n; m.castShadow = sh; m.frustumCulled = false; m.renderOrder = ord; S.add(m); m.bind(sk, new THREE.Matrix4()); };
  add('armor', src.armor.geometry, plate(THREE, src.armor.material.map), true); add('arms', sculpt(THREE), skin(THREE), true); add('fume', src.smoke.geometry, fume(THREE, src.smoke.material.map), false, 1); add('eyes', ...eyes(THREE, src.armor.geometry), false, 2); add('puffs', ...puffs(THREE), false, 3);
  return { scene: S, idle: clip(THREE, 'idle', 2.6, 20, idle), run: clip(THREE, 'run', 0.9, 18, run), strike, wake };
}
// 캐릭터 하나마다: 연기 시간, 움직인 만큼 뒤로 끌리는 연기, 눈빛. D.mad(0~1)를 넣으면 화난 눈이 되고, 기술을 쓸 때는 저절로 켜져요
export function wake(THREE, D) {
  const p = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3(); let t0 = 0, T = Math.random() * 40; D.rage = 0;
  const step = () => { const t = D.clock ? D.clock() : performance.now() / 1000; if (t === t0) return; const dt = Math.min(0.1, Math.max(0, t - t0)), old = !t0; t0 = t; T = D.clock ? t + 20 : T + dt; D.o.getWorldPosition(q); if (!old && dt > 0.001) { v.lerp(p.subVectors(q, p).divideScalar(dt).clampLength(0, 6), 1 - Math.exp(-dt * 9)); } p.copy(q); const w = Math.max(D.mad || 0, D.mv ? 1 : 0, 0.06); D.rage += (w - D.rage) * (1 - Math.exp(-dt * (w > D.rage ? 16 : 2.6))); };
  D.o.traverse((m) => { if (!m.isMesh || !m.material.uniforms || !m.name.startsWith('salt_')) return; m.onBeforeRender = () => { step(); const u = m.material.uniforms; u.T.value = T; u.uE.value = D.glow ?? D.rage; if (u.uV) u.uV.value.copy(v); if (u.uL) u.uL.value = D.lum ?? 1; m.material.uniformsNeedUpdate = true; }; });
}
