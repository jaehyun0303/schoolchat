// 디톡 롤토체스 스킬 이펙트 16종 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
// 3D 판: const fx = EFFECTS[NAMES['자석이']](THREE, { from:{x,z}, to:{x,z}, star:1 }); scene.add(fx.object);
//        매 프레임 if (!fx.update(t, dt)) fx.dispose();   (t = 시작하고 지난 초)
// 2D 판: const v = createVfxLayer(THREE, 판요소, { cell: 한칸픽셀 }); v.play('자석이', { from:{x,y}, to:{x,y} }, hit => { 피해 적용 });
// 여러 명에게 쓰는 스킬(솜사, 반짝이, 물총이, 나팔이)은 to 대신 targets:[위치, 위치, ...]
// fx.hits = [{ t, kind, i }] : 피해·기절·회복·보호막·끌어당김·장판이 적용될 시각(초). star: 1~3성, low: 저사양
// 1 = 한 칸, 바닥은 y=0, z가 커질수록 화면 아래쪽

// [디톡에 붙이며 더한 것] 모양은 그대로예요. 셰이더 글에 박히던 숫자(거리·크기)를 uniform으로 넘겨서,
// 거리가 달라도 셰이더를 다시 컴파일하지 않아요 (num, bake). 안 그러면 기술을 쓸 때마다 화면이 멈칫해요.
const num = (v) => `«${Number(v)}»`;
function bake(THREE, m) {
  if (m.userData.baked) return; m.userData.baked = 1; const L = [], f = (s) => s.replace(/«([^»]+)»/g, (_, v) => { L.push(Number(v)); const i = L.length - 1; return `uK[${i >> 2}].${'xyzw'[i & 3]}`; });
  const v = f(m.vertexShader), g = f(m.fragmentShader); if (!L.length) return; const n = Math.ceil(L.length / 4), d = `uniform vec4 uK[${n}];`; while (L.length < n * 4) L.push(0);
  m.vertexShader = d + v; m.fragmentShader = d + g; m.uniforms.uK = { value: Array.from({ length: n }, (_, i) => new THREE.Vector4(...L.slice(i * 4, i * 4 + 4))) };
}

// ───────── 공통 도구 (외부 파일, 조명, 후처리 없음. 무늬는 코드로 만든 노이즈 한 장) ─────────
let _tex = null, _ref = 0;
function noiseTex(THREE) {
  _ref++;
  if (_tex) return _tex;
  let s = 7; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const N = 128, d = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    const a = new Float32Array(N * N); let amp = 1, f = [3, 6, 4, 7][c];
    for (let o = 0; o < 3 && f <= N; o++, f *= 2, amp *= 0.55) {
      const g = Array.from({ length: f * f }, R);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = u | 0, j = v | 0; let p = u - i, q = v - j; p = p * p * (3 - 2 * p); q = q * q * (3 - 2 * q);
        const i1 = (i + 1) % f, j1 = (j + 1) % f;
        a[y * N + x] += amp * ((g[j * f + i] * (1 - p) + g[j * f + i1] * p) * (1 - q) + (g[j1 * f + i] * (1 - p) + g[j1 * f + i1] * p) * q);
      }
    }
    let mn = 9, mx = -9; for (const v of a) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = (255 * (a[i] - mn)) / (mx - mn);
  }
  _tex = new THREE.DataTexture(d, N, N);
  _tex.wrapS = _tex.wrapT = THREE.RepeatWrapping; _tex.magFilter = _tex.minFilter = THREE.LinearFilter; _tex.needsUpdate = true;
  return _tex;
}
const freeTex = () => { if (--_ref <= 0 && _tex) { _tex.dispose(); _tex = null; _ref = 0; } };

const GL = `uniform sampler2D tN;uniform float uT,uL,uR,uP;uniform vec3 c0,c1,c2,d0,d1,d2;
float pw(float a,float b){return pow(max(a,1e-5),b);}float ez(float x){x=clamp(x,0.,1.);return 1.-pw(1.-x,3.);}float hh(float x){return fract(sin(x*127.1)*43758.5);}float gs(float x){return exp(-x*x);}
mat3 rotAx(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.x*a.z-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.x*a.z+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
`;
const FR = `vec3 ac(vec3 c){return c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);}
vec3 tm(vec3 c){c=max(c,0.)*.72;float m=max(c.r,max(c.g,c.b))+1e-4;c=mix(ac(c),c/m*ac(vec3(m)),.62);return pow(clamp(c,0.,1.),vec3(.4545));}
void put(vec3 c,float a,float o){a=clamp(a,0.,1.);gl_FragColor=vec4(tm(c)*a,a*o);}
vec3 shade(vec3 n,vec3 v,vec3 b,float gl,float sp){n=normalize(n);v=normalize(v);if(dot(n,v)<0.)n=-n;vec3 L=normalize((viewMatrix*vec4(.4,.8,.35,0.)).xyz),U=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;float d=max(dot(n,L)*.8+.2,0.),h=dot(n,U)*.5+.5,f=pw(1.-max(dot(n,v),0.),3.);
 float s=pw(max(dot(normalize(L+v),n),0.),gl);return b*(vec3(.30,.27,.36)*(1.-h)+vec3(.55,.62,.75)*h+vec3(1.25,1.12,.95)*d)+vec3(1.,.96,.9)*s*sp+b*f*.8+vec3(.10)*f;}
`;
const rng = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// 색 묶음 [짙은 색, 중간 색, 뜨거운 색] (선형 HDR)
const C = {
  violet: [[0.1, 0.015, 0.36], [0.78, 0.2, 1.95], [1.75, 0.95, 2.6]], ember: [[0.42, 0.045, 0], [2.3, 0.52, 0.06], [2.8, 1.5, 0.45]],
  lime: [[0.02, 0.17, 0.02], [0.36, 1.35, 0.16], [1.25, 2.4, 0.55]], cyan: [[0.01, 0.07, 0.38], [0.08, 0.72, 1.95], [0.8, 1.9, 2.7]],
  gold: [[0.4, 0.12, 0], [2.2, 0.92, 0.12], [2.8, 1.95, 0.65]], teal: [[0, 0.14, 0.15], [0.08, 1.3, 1.1], [0.85, 2.4, 2.1]], rose: [[0.36, 0.01, 0.06], [2.1, 0.22, 0.42], [2.7, 1.0, 1.1]],
};
const tint = (c, e) => { if (!e) return c; const l = Math.max(...c); return [l * 1.15, l * l * 0.075, l * l * 0.05].map((v, i) => c[i] * 0.12 + v * 0.88); };

function kit(THREE, opt, def, A, B = A) {
  const o = { ...def, ...Object.fromEntries(Object.entries(opt || {}).filter(([, v]) => v !== undefined)) };
  const group = new THREE.Group(), tex = noiseTex(THREE), v3 = (c) => ({ value: new THREE.Vector3(...tint(c, o.enemy)) });
  const sh = { tN: { value: tex }, uT: { value: 0 }, uL: { value: o.life || 1 }, uP: { value: 0 }, uR: { value: o.r || 1 } };
  const geos = [], mats = [], meshes = []; let dead = false;
  const K = {
    THREE, o, group, rnd: rng(def.seed || 7), low: !!o.low, base: (c) => tint(c, o.enemy),
    n: (a, b) => (o.low ? b ?? Math.ceil(a * 0.5) : a),
    mat(vs, fs, { u = {}, a = A, b = B, solid, side = THREE.DoubleSide } = {}) {
      const m = new THREE.ShaderMaterial({
        uniforms: { ...sh, c0: v3(a[0]), c1: v3(a[1]), c2: v3(a[2]), d0: v3(b[0]), d1: v3(b[1]), d2: v3(b[2]), ...u }, vertexShader: GL + vs, fragmentShader: GL + FR + fs, side, toneMapped: false,
        ...(solid ? {} : { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }),
      });
      mats.push(m); return m;
    },
    add(geo, mat, inst, order = 0) {
      geos.push(geo); let m;
      if (inst) {
        const cnt = Object.values(inst)[0].length / 4, I = new THREE.Matrix4();
        for (const k in inst) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(inst[k]), 4));
        m = new THREE.InstancedMesh(geo, mat, cnt); for (let i = 0; i < cnt; i++) m.setMatrixAt(i, I);
      } else m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false; m.renderOrder = order; meshes.push(m); group.add(m); return m;
    },
    end(loop, api = {}) {
      return {
        object: group,
        update(t) { sh.uT.value = t; sh.uP.value = loop ? 0 : Math.min(1, Math.max(0, t / o.life)); const ok = loop || t < o.life; group.visible = ok; return ok; },
        dispose() { if (dead) return; dead = true; for (const m of meshes) if (m.isInstancedMesh) m.dispose(); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); freeTex(); group.clear(); group.removeFromParent(); },
        ...api,
      };
    },
  };
  return K;
}
function grid(THREE, nx, ny, sheets = 1) {
  const p = [], ix = [];
  for (let s = 0; s < sheets; s++) { const b = p.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) p.push(i / nx, j / ny, s); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g;
}
/* 불, 연기, 빛, 번쩍임, 불똥을 한 번의 그리기로. 항목: { k 종류, p 위치, d 이동, s 크기[처음,끝], t 시작, l 길이, b 두 번째 색 }
   종류: fire 불→연기, smoke 연기, glow 은은한 빛, star 번쩍임, spark 불똥, flame 연기 없는 불 */
const KIND = { fire: 0, smoke: 1, glow: 2, star: 3, spark: 4, flame: 5 };
function bills(K, list, { loop = 0, push = 0.6, g = 3, a, b, smoke = [0.17, 0.15, 0.2], order = 10, up = 0 } = {}) {
  const A = [], B = [], D = [];
  for (const e of list) { const s = Array.isArray(e.s) ? e.s : [e.s, e.s]; A.push(...e.p, s[0]); B.push(...(e.d || [0, 0, 0]), e.t || 0); D.push(e.l, s[1], K.rnd(), KIND[e.k] + (e.b ? 10 : 0)); }
  const m = K.mat(`attribute vec4 iA,iB,iC;uniform float uLoop,uPush,uG;varying vec2 q;varying float vK,vS,vA,vM;void main(){vA=step(9.5,iC.w);vM=iC.w-10.*vA;vS=iC.z;float t=uLoop>.5?mod(uT+iB.w,iC.x):uT-iB.w,k=t/iC.x;vK=k;q=position.xy;if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e=1.-pw(1.-k,2.6),s=mix(iA.w,iC.y,e);bool sp=vM>3.5&&vM<4.5;vec3 p=iA.xyz+iB.xyz*e;if(sp)p.y-=uG*t*t;p.y=max(p.y,.05);vec4 c=modelViewMatrix*vec4(p,1.);
 if(sp){vec3 v=iB.xyz*2.6*pw(1.-k,1.6)/iC.x;v.y-=2.*uG*t;vec2 d=(modelViewMatrix*vec4(v,0.)).xy;float l=length(d)+1e-4;d/=l;c.xy+=d*q.x*s*(1.4+min(l*.32,7.))+vec2(-d.y,d.x)*q.y*s*(1.-k*.5);c.z+=.1;}
 else{float a=vM>1.5&&vM<3.5?vS*.7:vS*6.28+k*(vS-.5)*1.6;vec2 f=vM>4.5?vec2(.72,1.25):vec2(1.);if(vM>4.5)a=(vS-.5)*.5;f*=q*s;c.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*f;c.z+=s*uPush;}gl_Position=projectionMatrix*c;}`,
  `uniform vec3 uSm;varying vec2 q;varying float vK,vS,vA,vM;void main(){vec3 a0=mix(c0,d0,vA),a1=mix(c1,d1,vA),a2=mix(c2,d2,vA);float r=length(q),k=vK,io=smoothstep(0.,.07,k);
 if(vM<1.5||vM>4.5){if(r>1.)discard;vec2 o=vec2(vS*3.1,vS*7.7);float n=texture2D(tN,q*.24+o+vec2(0.,-uT*.25)).r,m=texture2D(tN,q*.5+o.yx+vec2(0.,-uT*.5)).a;float d=smoothstep(1.,.12,r+(n-.5)*.95+(m-.5)*.42);float er=vM>4.5?k*.9:smoothstep(.35,1.,k);float body=d*smoothstep(er*1.05-.05,er*1.05+.3,n*.62+m*.5);
  float h=vM<.5?d*(1.3-k*2.1)+(m-.5)*.5:vM>4.5?d*(1.15-k*.75):0.;h=clamp(h,0.,1.25);float n2=texture2D(tN,(q+vec2(-.16,.2))*.24+o+vec2(0.,-uT*.25)).r;float li=clamp(.62+(n-n2)*3.2+q.y*.25,.15,1.5);vec3 sm=uSm*li+a1*.05*(1.-k);
  vec3 f=a0*h*1.3+a1*h*h*1.05+a2*pw(h,4.)*.85;float w=smoothstep(.06,.5,h);float al=body*io*(vM>.5&&vM<1.5?.62*(1.-k*.55):1.)*(1.-smoothstep(.86,1.,k));put(mix(sm,f,w),al*(vM>4.5?w:1.),mix(1.,.62,w));}
 else if(vM<2.5){float f=(1.-smoothstep(.0,1.,r));put(a1*(.6+f)+a2*f*f*.5,f*f*io*(1.-k)*.8,.12);}
 else if(vM<3.5){float f=pw(1.-k,1.5),an=atan(q.y,q.x),ry=texture2D(tN,vec2(an*.4775,vS)).a,e=max(1.-r,0.);float st=exp(-abs(q.y)*38.)*pw(1.-abs(q.x),2.)+exp(-abs(q.x)*48.)*pw(1.-abs(q.y)*1.3,2.);float c=exp(-r*r*26.),g=exp(-r*r*6.)*e,y=pw(ry,3.5)*e*e*1.6;float i=c*1.6+st+g*.7+y;put(a1*(.8+g)+a2*(c*1.5+st),i*f,.25);}
 else{float x=abs(q.x),y=abs(q.y);float c=exp(-y*y*26.)*(1.-x*x),g=exp(-y*y*5.)*(1.-y)*(1.-x);float f=(1.-pw(k,2.))*(.75+.25*sin(uT*50.+vS*60.));put(a1*1.1+a2*c*1.2,(c+g*.4)*f,.35);}}`,
  { a, b, u: { uLoop: { value: loop }, uPush: { value: push }, uG: { value: g }, uSm: { value: new K.THREE.Vector3(...smoke) } } });
  return K.add(new K.THREE.PlaneGeometry(2, 2), m, { iA: A, iB: B, iC: D }, order);
}
const pol = (a, d, y = 0) => [Math.cos(a) * d, y, Math.sin(a) * d];
// 폭발 한 벌: 번쩍임 → 불덩이 → 연기, 불똥. 옆으로는 r 안에 머문다
function boom(K, r, L, { n = 16, core = 8, sparks = 34, y = 0.25, b = 0.3, t0 = 0, hi = 1 } = {}) {
  const X = [], R = K.rnd;
  X.push({ k: 'glow', p: [0, r * 0.25, 0], s: [r * 0.7, r * 1.05], t: t0, l: L * 0.6 });
  n = K.n(n); core = K.n(core); sparks = K.n(sparks);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R() * 0.4, s = r * (0.2 + 0.1 * R()), d = (r * 0.98 - s * 0.9) * (0.78 + 0.22 * R()); X.push({ k: 'fire', p: pol(a, r * 0.12, y * r), d: pol(a, d - r * 0.12, r * 0.12 * R()), s: [s * 0.5, s], t: t0 + L * (0.04 + 0.05 * R()), l: L * (0.62 + 0.3 * R()), b: R() < b }); }
  for (let i = 0; i < core; i++) { const a = i * 2.4, s = r * (0.3 + 0.12 * R()); X.push({ k: 'fire', p: pol(a, r * 0.1, y * r), d: pol(a, r * 0.3 * R(), r * (0.18 + 0.42 * R()) * hi), s: [s * 0.45, s], t: t0 + L * 0.03 * R(), l: L * (0.68 + 0.26 * R()), b: R() < b * 0.7 }); }
  X.push({ k: 'star', p: [0, r * 0.25, 0], s: [r * 0.6, r * 1.1], t: t0, l: L * 0.36 });
  for (let i = 0; i < sparks; i++) { const a = R() * 6.283, d = r * (0.45 + 0.5 * R()); X.push({ k: 'spark', p: [0, y * r, 0], d: pol(a, d, r * (0.25 + 0.75 * R()) * hi), s: r * (0.012 + 0.01 * R()), t: t0 + L * 0.05 * R(), l: L * (0.5 + 0.45 * R()), b: R() < b }); }
  return X;
}
// 물결치며 퍼지는 충격파. 바깥 끝은 r
function ring(K, r, { t0 = 0, life, h = 0.4, w = 1, y = 0.04, a, order = 3, seg = 56, from = 0.15 } = {}) {
  const m = K.mat(`uniform float q0,ql,uH,uW,uY,uRR,uF;varying float vK,vA,vQ;void main(){float q=clamp((uT-q0)/ql,0.,1.);vQ=q;vA=position.x;vK=position.y;float a=vA*6.28318,k=vK*3.,R=uRR*mix(uF,1.,ez(q));float w=min(uW*(.5+.5*q),R);float n=texture2D(tN,vec2(vA*3.,.3+q*.4)).a;float hh_=k<.5?0.:k<1.5?uH*(1.-q)*(.4+1.1*n):k<2.5?uH*.25*(1.-q)*n:0.;float r=R-w*(k<.5?0.:k<1.5?.1:k<2.5?.45:1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*r,uY+hh_,sin(a)*r,1.);}`,
  `varying float vK,vA,vQ;void main(){if(vQ<=0.||vQ>=1.)discard;float n=texture2D(tN,vec2(vA*4.,vK*.6-vQ*.5)).a,m=texture2D(tN,vec2(vA*9.,vK*.35-vQ)).g;float v=vK;float e=exp(-pw(abs(v-.05-(n-.5)*.08)*17.,1.4)),t=(1.-smoothstep(.05,1.,v))*pw(m*.6+n*.55,2.2);float f=pw(1.-vQ,1.15);put(c0*.6+c1*(.5+t)+c2*(e*1.2+t*t*.6),(e+t*.8)*f,.4);}`,
  { a, u: { q0: { value: t0 }, ql: { value: life }, uH: { value: h }, uW: { value: w }, uY: { value: y }, uRR: { value: r }, uF: { value: from } } });
  return K.add(grid(K.THREE, K.n(seg, 32), 3), m, null, order);
}
// 바닥 무늬. body는 q(-1..1), r, a로 col(색), al(진하기), oc(가림)를 정한다
function floor(K, sx, sz, body, { a, y = 0.025, square, order = 1 } = {}) {
  const T = K.THREE, g = square ? new T.PlaneGeometry(2, 2) : new T.CircleGeometry(1, 48); g.rotateX(-Math.PI / 2);
  const m = K.mat(`varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*${num(sx)},${num(y)},position.z*${num(sz)},1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.x,q.y);vec3 col=c1;float al=0.,oc=1.;${body}put(col,al,oc);}`, { a });
  return K.add(g, m, null, order);
}
const LINE = `float ln=exp(-pw(abs(r-.982)*70.,2.))+exp(-abs(r-.96)*22.)*.35*step(r,.985);`;
const SCORCH = `vec2 sq=q*1.4;float n=texture2D(tN,sq*.5+.2).r,m=texture2D(tN,sq*.8).a;float in_=smoothstep(0.,.1,uP),f=1.-smoothstep(.55,1.,uP);float s=(1.-smoothstep(.35,.95,r+(n-.5)*.5))*in_*f;float cr=1.-smoothstep(.0,.07,abs(m-.5+(n-.5)*.4));float ht=pw(1.-uP,2.2);${LINE}col=vec3(.035,.025,.045)+(c1*cr*1.2+c0)*ht*(1.-r*.7);al=max(s*.8,0.);float l=ln*in_*(1.-smoothstep(.4,.95,uP));col=mix(col,c1*1.1+c2*.35,clamp(l,0.,1.));al=max(al,l);oc=.85;`;
// 빛이 비친 듯한 파편. 항목: [x방향,z방향,거리,솟는 속도,크기,시작,길이,뜨거움]
function debris(K, geo, list, { base = [0.12, 0.1, 0.13], y = 0.3, g = 12, spin = 8, gloss = 20, spec = 0.3, a, b2, order = 4, start = 0 } = {}) {
  const A = [], B = [], D = []; for (const [x, z, d, v, s, t, l, h] of list) { A.push(x, z, d, v); B.push(s, t, l, h); D.push(K.rnd() * 2 - 1, K.rnd() * 2 - 1, K.rnd() * 2 - 1, K.rnd()); }
  const m = K.mat(`attribute vec4 iA,iB,iC;uniform float uY,uG,uS,u0;varying vec3 vN,vV,vO;varying float vH,vQ;void main(){float t=max(uT-iB.y,0.),q=clamp(t/iB.z,0.,1.);vQ=q;vH=iB.w;vO=position*.6+iC.xyz;mat3 R=rotAx(normalize(iC.xyz+.001),iC.w*6.28+t*uS*(.5+iC.w));float s=iB.x*min(1.,q*14.)*(1.-smoothstep(.78,1.,q));vec3 c=vec3(iA.x,0.,iA.y)*mix(u0,iA.z,1.-pw(1.-q,2.2));c.y=max(uY+iA.w*t-uG*t*t*.5,iB.x*.4);vN=normalMatrix*(R*normal);vec4 mv=modelViewMatrix*vec4(c+R*position*s,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
  `uniform vec3 uB,uB2;uniform float uGl,uSp;varying vec3 vN,vV,vO;varying float vH,vQ;void main(){if(vQ<=0.||vQ>=1.)discard;float n=texture2D(tN,vO.xy*.8+vO.z*.5).a;vec3 b=mix(uB,uB2,step(.5,fract(vH*7.3)))*(.7+.6*n);vec3 c=shade(vN,vV,b,uGl,uSp);float h=vH*pw(1.-vQ,1.6)*smoothstep(.35,.75,n);gl_FragColor=vec4(tm(c+c1*h*1.6+c2*h*h*.4),1.);}`,
  { solid: true, a, u: { uB: { value: new K.THREE.Vector3(...K.base(base)) }, uB2: { value: new K.THREE.Vector3(...K.base(b2 || base)) }, uY: { value: y }, uG: { value: g }, uS: { value: spin }, u0: { value: start }, uGl: { value: gloss }, uSp: { value: spec } } });
  return K.add(geo, m, { iA: A, iB: B, iC: D }, order);
}
const fling = (K, n, r, { v = 5, s = 0.12, t0 = 0, life, min = 0.4, hot = 1 } = {}) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + K.rnd() * 0.6, z = s * (0.5 + 0.9 * K.rnd()); return [Math.cos(a), Math.sin(a), Math.max(0, r - z) * (min + (1 - min) * K.rnd()), v * (0.45 + 0.55 * K.rnd()), z, t0 + K.rnd() * 0.03, life * (0.75 + 0.25 * K.rnd()), hot * K.rnd()]; });
const rockGeo = (T) => new T.DodecahedronGeometry(1, 0);
const leafGeo = (T) => { const g = new T.OctahedronGeometry(1, 1); g.scale(0.3, 0.05, 1); return g; };
// 카메라를 바라보는 빛 띠 (번개, 꼬리). path는 vec3 P(float u, vec4 A, float st)를 정의하는 GLSL
const JIT = `vec3 jit(float u,float id,float st,float n){float x=u*n,i=floor(x),f=fract(x);vec3 a=vec3(hh(i+st*3.1+id*17.),hh(i*1.7+st*5.3+id*11.),hh(i*2.3+st*7.7+id*5.))-.5,b=vec3(hh(i+1.+st*3.1+id*17.),hh((i+1.)*1.7+st*5.3+id*11.),hh((i+1.)*2.3+st*7.7+id*5.))-.5;return mix(a,b,f);}`;
function ribbon(K, inst, seg, path, width, { u, a, b, frag, order = 12, rate = 18 } = {}) {
  const m = K.mat(`attribute vec4 iA;varying vec2 q;varying float vI,vB;${u ? Object.entries(u).map(([k, v]) => `uniform ${v.value.isVector3 ? 'vec3' : 'float'} ${k};`).join('') : ''}${JIT}${path}
void main(){vec4 A=iA;float u=position.x,st=floor(uT*${num(rate)}+iA.x*7.);q=vec2(u,position.y*2.-1.);vI=iA.x;vB=iA.w;vec4 p=modelViewMatrix*vec4(P(u,iA,st),1.),n=modelViewMatrix*vec4(P(u+.012,iA,st),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*(${width});gl_Position=projectionMatrix*p;}`,
  `varying vec2 q;varying float vI,vB;void main(){vec3 a1=mix(c1,d1,step(.5,vB)),a2=mix(c2,d2,step(.5,vB));float y=abs(q.y);${frag || `float c=exp(-y*y*70.),g=exp(-y*y*6.)*(1.-y);float e=smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x)*(.72+.28*sin(uT*60.+vI*40.));put(a1*1.15+a2*c*c*.9,(c+g*.6)*e,.45);`}}`, { u, a, b });
  return K.add(grid(K.THREE, seg, 1), m, { iA: inst }, order);
}
// 플라즈마 구: 흐르는 빛줄기 + 테두리 빛
const orbGeo = (K) => new K.THREE.IcosahedronGeometry(1, K.low ? 4 : 6);
function plasma(K, r, { y = 0.9, sp = 1, a, dens = 1 } = {}) {
  return K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec3 p=position*${num(r)}+vec3(0.,${num(y)},0.);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN);float f=max(dot(n,normalize(vV)),0.),t=uT*${num(sp)};vec3 o=vO+n*.0;float w=texture2D(tN,o.xy*.45+t*.13).r;float a=texture2D(tN,o.xy*.62+vec2(t*.21,-t*.17)+w*.35).a,b=texture2D(tN,o.zy*.62-vec2(t*.19,t*.23)+w*.3).a;float fa=exp(-abs(a-.5)*26.)+exp(-abs(b-.5)*26.);float rim=pw(1.-f,2.2),core=pw(f,5.);
 put(c0*1.1+c1*(rim*1.1+w*.4+fa*.6)+c2*(fa*.45+core*.8+pw(rim,3.)*.3),(.72+rim*.3+fa*.4)*${num(dens)},.85);}`, { a, side: K.THREE.FrontSide }), null, 6);
}
// 부채꼴 검기: 안쪽으로 결이 흐르고 끝이 타들어 간다. 바깥 끝 = r
function arcBlade(K, { r, w, h, span, a, lag = 0, tilt = 0.4, order = 7, dir = 1 }) {
  return K.add(grid(K.THREE, K.n(44, 24), K.n(7, 5), 2), K.mat(`varying float vU,vW,vF;void main(){float u=position.x,v=position.y*1.12-.12,s=position.z*2.-1.;vU=u;vW=v;float a=(u-.5)*${num(span)}*${num(dir)},tp=pw(sin(3.14159*pw(u,.8)),.75);float R=${num((r * 0.975))}-(v<0.?v*${num((r * 0.21))}:v*${num(w)}*tp);float y=${num(h)}+s*${num((w * 0.13))}*tp*sin(3.14159*max(v,0.))+(u-.5)*${num(tilt)};vec4 m=modelViewMatrix*vec4(-sin(a)*R,y,cos(a)*R,1.);vF=s;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vW,vF;void main(){float hd=ez(uP*2.)*1.1-${num(lag)},d=hd-vU;if(d<0.)discard;float v=max(vW,0.);float n1=texture2D(tN,vec2(vU*1.1-uT*1.6,v*.9+vF*.1)).a,n2=texture2D(tN,vec2(vU*1.5-uT*.9,v*.4+.3)).r,n3=texture2D(tN,vec2(vU*.7-uT*2.6,v*1.9+n2*.12)).g;float st=smoothstep(.4,.82,n1*.6+n3*.5);
 float fd=smoothstep(.38,1.,uP),er=mix(-.35,1.25,fd)+d*.25,al=smoothstep(er,er+.18,n2*.62+(1.-v)*.42+n1*.12),rim=smoothstep(er+.26,er+.06,n2*.62+(1.-v)*.42+n1*.12)*al*step(.01,fd);float ends=smoothstep(0.,.06,vU)*smoothstep(1.,.94,vU);
 if(vW<0.){float g=exp(vW*26.);put(c1*1.2+c2*g,g*.75*al*ends,.4);return;}float e=exp(-v*24.),b=pw(1.-v,1.3),wi=smoothstep(1.,.45,v+(n1-.5)*.9);float hdg=exp(-pw(d*16.,2.));
 put(c0*(1.+b)+c1*(st*b*1.25+rim*1.2)+c2*(e*1.4+st*st*exp(-v*7.)*.8+rim*.4+hdg),(b*wi*.95+e+st*b*.4+hdg*.6)*al*ends,.82);}`, { a }), null, order);
}

// ───────── 디톡 도구 ─────────
const f3 = num, many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const P2 = (p, d) => { p = p || d; return Array.isArray(p) ? { x: p[0], z: p[1] } : { x: p.x, z: p.z !== undefined ? p.z : p.y }; };
// 스킬 준비: 위치, 방향, 별 등급을 계산한다
function make(THREE, opt, def, A, B) {
  const K = kit(THREE, opt, { life: 1.2, seed: 7, star: 1, ...def }, A, B), o = K.o;
  K.F = P2(o.from, [0, 0]); const tg = o.targets && o.targets.length ? o.targets : [o.to || [K.F.x, K.F.z + 3]];
  K.TG = tg.map((p) => P2(p)); K.T = o.to ? P2(o.to) : K.TG[0];
  const to = (b) => { const dx = b.x - K.F.x, dz = b.z - K.F.z; return { D: Math.max(0.6, Math.hypot(dx, dz)), g: Math.hypot(dx, dz) < 1e-3 ? 0 : Math.atan2(dx, dz) }; };
  K.to = to; Object.assign(K, to(K.T)); K.S = [1, 1, 1.14, 1.32][Math.max(1, Math.min(3, o.star | 0))]; K.W = [];
  return K;
}
// 한 장면: fn 안에서 만든 것들을 (x,z) 위치, g 방향으로 놓고 t0초부터 L초 동안만 그린다. 안쪽 시간은 0부터 시작
function stage(K, { x = 0, z = 0, y = 0, g = 0, t0 = 0, L = 1 }, fn) {
  const n = K.group.children.length; fn(L);
  for (const m of K.group.children.slice(n)) { if (m.userData.w) continue; m.userData.w = 1; m.position.set(x, y, z); m.rotation.y = g; const u = m.material.uniforms, T = { value: 0 }, P = { value: 0 }; u.uT = T; u.uP = P; u.uL = { value: L }; K.W.push({ m, T, P, t0, L }); }
}
function fin(K, hits, loop) {
  const e = K.end(!!loop), up = e.update; e.hits = hits || []; e.life = loop ? Infinity : K.o.life;
  e.update = (t, d) => { const ok = up(t, d); for (const w of K.W) { const l = t - w.t0; w.m.visible = loop || (l >= 0 && l < w.L); w.T.value = l; w.P.value = loop ? 0 : Math.min(1, Math.max(0, l / w.L)); } return ok; };
  for (const w of K.W) bake(K.THREE, w.m.material);
  e.update(0); return e;
}
const lin = (h) => [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 2.2));
// 여러 모양을 색과 함께 하나로 합친다 (그리기 한 번)
function parts(THREE, list) {
  const p = [], n = [], c = []; for (const [g0, col] of list) { const g = g0.index ? g0.toNonIndexed() : g0, q = lin(col), a = g.attributes; for (let i = 0; i < a.position.count; i++) { p.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); n.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); c.push(...q); } if (g !== g0) g.dispose(); g0.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('gC', new THREE.Float32BufferAttribute(c, 3)); return g;
}
function rod(T, a, b, r0, r1 = r0, seg = 8) { const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r1, r0, d.length(), seg); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }
function rbox(T, w, h, d, b = 0.08) { const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3 }); g.translate(0, 0, -(d - 2 * b) / 2); return g; }
function starGeo(T, n = 5, i = 0.48, d = 0.3) { const s = new T.Shape(); for (let k = 0; k < n * 2; k++) { const a = (k / n) * Math.PI, r = k % 2 ? i : 1; s[k ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return g; }
const plusGeo = (T) => { const s = new T.Shape(), a = 0.34; [[a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a], [-a, 1]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1 }); g.translate(0, 0, -0.18); return g; };
// 장난감 같은 입체 물건. body 안에서 c(위치) R(회전) s(크기) P(꼭짓점)를 정한다. A,B = 개별 값, t = 시간, k = 0~1
function toy(K, geo, inst, body, { gl = 40, sp = 0.6, glow = 0.12, order = 5, fs = '' } = {}) {
  const n = inst ? inst.iA.length / 4 : 1; inst = { iA: inst ? inst.iA : [0, 0, 0, 0.5], iB: inst && inst.iB ? inst.iB : new Array(n * 4).fill(0) };
  return K.add(geo, K.mat(`attribute vec4 iA,iB;attribute vec3 gC;varying vec3 vN,vV,vC,vO;varying vec4 vA;void main(){mat3 R=mat3(1.);vec3 c=vec3(0.),P=position,N=normal;float s=1.;vec4 A=iA,B=iB;float t=uT,k=clamp(uT/uL,0.,1.);vO=position;vC=gC;vA=iA;${body}vN=normalMatrix*(R*N);vec4 m=modelViewMatrix*vec4(c+R*(P*max(s,0.)),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vC,vO;varying vec4 vA;void main(){vec3 b=vC;float gw=${f3(glow)};${fs}gl_FragColor=vec4(tm(shade(vN,vV,b,${f3(gl)},${f3(sp)})+b*gw),1.);}`, { solid: true }), inst, order);
}
// 날아가는 길: +Z로 D만큼, tf초, 포물선 높이 h
const FLY = (D, tf, h, y0 = 0.8, y1 = 0.7) => `vec3 fly(float x){return vec3(0.,mix(${f3(y0)},${f3(y1)},x)+${f3(h * 4)}*x*(1.-x),x*${f3(D)});}`;
function tail(K, D, tf, h, { y0 = 0.8, y1 = 0.7, len = 0.45, w = 0.1, n = 1, wob = 0, a, b, frag } = {}) {
  return ribbon(K, many(n, (i) => [i, i / n, K.rnd(), i % 2]).flat(), K.n(26, 14), `${FLY(D, tf, h, y0, y1)}vec3 P(float u,vec4 A,float st){float x=clamp(uT/${f3(tf)}-u*${f3(len)},0.,1.);vec3 p=fly(x);float g=A.y*6.283+u*7.-uT*9.;return p+vec3(cos(g),sin(g),0.)*${f3(wob)}*u;}`, `${f3(w)}*(1.-u*.85)*step(uT,${f3(tf * (1 + len))})`, { a, b, frag: frag || `float c=exp(-y*y*30.),g=exp(-y*y*4.)*(1.-y);float e=pw(1.-q.x,1.2)*smoothstep(0.,.03,q.x+.02);put(a1*1.1+a2*c*c*.8,(c+g*.6)*e,.45);` });
}
const FNF = (m, fn) => { m.material.fragmentShader = m.material.fragmentShader.replace('varying vec2 q;void main()', fn + 'varying vec2 q;void main()'); return m; };
function drift(K, geo, n, path, sc, col, a, up) {
  return K.add(geo, K.mat(`attribute vec4 iA;varying vec3 vN,vV;varying float vS;float gS;vec3 PT(vec4 A,float t){${path}}void main(){gS=1.;vec3 c=PT(iA,uT);vS=iA.w;mat3 R=rotAx(normalize(vec3(iA.x-.5,${up ? '6.' : '1.'},iA.y-.5)),uT*(1.5+iA.w*2.)+iA.z*6.28);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(c+R*position*${f3(sc)}*gS*(.75+.5*iA.w),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV;varying float vS;void main(){gl_FragColor=vec4(tm(shade(vN,vV,${col},30.,.5)+c1*.3),1.);}`, { solid: true, a }), { iA: many(n * 4, () => K.rnd()) }, 5);
}
// 물감/풀 웅덩이: 윤이 나는 액체. grow = 퍼지는 시간, end = 마르는 시간
function puddle(K, r, L, { col, hi, edge = [0, 0, 0], al = 0.95, grow = 0.22, end = 0.7, flow = 0.05, sp = 60, spow = 1 } = {}) {
  const V = (c) => `vec3(${c.map(f3).join(',')})`;
  r *= 1.12; return FNF(floor(K, r, r, `float e=.02,g=1.-pw(1.-clamp(uT/${f3(grow)},0.,1.),3.),d=smoothstep(uL-${f3(end)},uL,uT);float h=BL(q,g,d),hx=BL(q+vec2(e,0.),g,d)-h,hz=BL(q+vec2(0.,e),g,d)-h;if(h<.02)discard;float w=texture2D(tN,q*.45+vec2(uT*${f3(flow)},-uT*${f3(flow * 0.7)})).r,w2=texture2D(tN,q*.45+vec2(uT*${f3(flow)}+.03,-uT*${f3(flow * 0.7)})).r,w3=texture2D(tN,q*.45+vec2(uT*${f3(flow)},-uT*${f3(flow * 0.7)}+.03)).r;vec3 n=normalize(vec3(-hx*9.-(w2-w)*1.6,1.,-hz*9.-(w3-w)*1.6));float s=pw(max(dot(n,normalize(vec3(-.32,.8,-.42))),0.),${f3(sp)}),s2=pw(max(dot(n,normalize(vec3(.45,.8,.1))),0.),${f3(sp * 0.5)});float li=.55+.6*max(dot(n,normalize(vec3(.3,.8,-.5))),0.);col=${V(col)}*li*(.8+.4*w)+${V(hi)}*(s*1.1+s2*.35)*${f3(spow)}+${V(edge)}*(1.-smoothstep(.0,.55,h));al=smoothstep(.02,.16,h)*${f3(al)};oc=1.;`, { y: 0.03, order: 1 }),
    `float BL(vec2 p,float g,float d){float r=length(p),a=atan(p.y,p.x);vec2 c=vec2(cos(a),sin(a));float e=.80+.34*(texture2D(tN,c*.17+.17).a-.5)+.10*(texture2D(tN,c*.36+.5).g-.5);float h=smoothstep(0.,.26,(e-r)*1.0-(1.-g)*.62-d*.6);for(int i=0;i<7;i++){float f=float(i),x=f*.9+hh(f+3.)*.5,R=.88+.06*hh(f+9.);vec2 o=vec2(cos(x),sin(x))*R*g;h=max(h,smoothstep(0.,.07,(.035+.05*hh(f+1.))*g*(1.-d)-length(p-o)));}return h;}`);
}
function bubble(K, r, { y = 0.75, a, b, dens = 0.5, puff = 0 } = {}) {
  return K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;varying float vI;void main(){vO=position;float g=ez(uT*5.);vec3 n=normalize(position);float w=texture2D(tN,n.xy*.5+n.z*.3+uT*.04).r;vec3 p=position*${f3(r)}*(.4+.6*g+${f3(puff)}*(w-.5))+vec3(0.,${f3(y)},0.);vI=w;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;varying float vI;void main(){vec3 n=normalize(vN),v=normalize(vV);float f=1.-max(dot(n,v),0.),ri=pw(f,2.6);float w=texture2D(tN,vO.xy*.5+vec2(uT*.08,-uT*.05)).a;float s=pw(max(dot(n,normalize(vec3(-.45,.65,.6))),0.),40.),o=1.-smoothstep(.72,1.,uP);vec3 c=mix(c1,d1,smoothstep(.3,.7,w+vO.y*.2));put(c*(.5+ri*1.1)+c2*(s*1.2+pw(f,6.)*.7),(ri*.95+${f3(dens * 0.3)}+w*${f3(dens * 0.25)}+s)*o,.7);}`, { a, b, side: K.THREE.FrontSide }), null, 7);
}
// 회복: 초록 십자 + 떠오르는 빛 + 바닥 물결
function heal(K, x, z, t0, L = 0.9, a = GREEN) {
  stage(K, { x, z, t0, L }, () => {
    drift(K, plusGeo(K.THREE), K.n(6, 4), `float k=clamp(t/uL*1.35-A.x*.35,0.,1.);gS=smoothstep(0.,.18,k)*(1.-smoothstep(.72,1.,k));float g=A.y*6.283+A.x*3.+k*1.2;return vec3(cos(g)*.52,.2+k*1.7,sin(g)*.52);`, 0.15, 'vec3(.18,.80,.22)', a, 1);
    ring(K, 0.85, { life: L * 0.7, h: 0.12, w: 0.4, seg: 36, a });
    bills(K, [{ k: 'glow', p: [0, 0.7, 0], s: [0.5, 1], l: L * 0.8 }, ...many(K.n(14, 7), () => ({ k: 'spark', p: pol(K.rnd() * 6.283, 0.5 * K.rnd(), 0.1), d: [0, 1.4 * (0.5 + 0.5 * K.rnd()), 0], s: 0.024, t: L * 0.3 * K.rnd(), l: L * 0.6 }))], { g: 0, a, push: 0.4 });
  });
}
// 맞는 순간: 별 번쩍 + 불똥 + 고리
function pop(K, x, z, t0, { r = 0.8, L = 0.42, a, b, y = 0.75, n = 12, up = 0.35, glow = 1, rg = 1 } = {}) {
  stage(K, { x, z, t0, L }, () => {
    const X = [{ k: 'star', p: [0, y, 0], s: [r * 0.6, r * 1.25], l: L * 0.55 }]; if (glow) X.push({ k: 'glow', p: [0, y, 0], s: [r * 0.4, r], l: L * 0.8 });
    for (let i = 0; i < K.n(n); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(K.rnd() * 6.283, r * (0.6 + 0.6 * K.rnd()), r * up * (K.rnd() * 2 - 0.5)), s: r * 0.03, l: L * (0.55 + 0.4 * K.rnd()), b: i % 3 === 0 });
    bills(K, X, { a, b, g: 3 }); if (rg) ring(K, r, { life: L * 0.85, h: 0.12, w: 0.35, seg: 32, a });
  });
}
// 3성이면 시전자 발밑에 금색 별빛이 한 번 더 터진다
function starUp(K, L = 0.8) {
  if (K.o.star < 3) return; const a = C.gold;
  stage(K, { x: K.F.x, z: K.F.z, L }, () => { FNF(floor(K, 1.15, 1.15, `float g=ez(uP*3.),f=1.-smoothstep(.45,1.,uP);vec2 p=q/max(g,.05);float s=ST(p,uT*1.2),l=gs(abs(s)*26.);col=c1*(.6+l)+c2*l*.6;al=(l+smoothstep(0.,.1,s)*.35)*f;oc=.4;`, { a }), `float ST(vec2 p,float w){float a=atan(p.x,p.y)+w,r=length(p);a=mod(a,1.25664)-.62832;return .92*.5/cos(abs(a)-.62832+1.0)*.95-r;}`); bills(K, many(K.n(18, 8), () => ({ k: 'spark', p: pol(K.rnd() * 6.283, 0.8, 0.1), d: [0, 1.6 * K.rnd() + 0.4, 0], s: 0.03, t: 0.2 * K.rnd(), l: 0.5 })), { a, g: 0 }); });
}

// 색 [짙은, 중간, 뜨거운]
const GREEN = [[0.03, 0.22, 0.05], [0.3, 1.4, 0.32], [1.3, 2.4, 1.0]];
const SHADOW = [[0.03, 0.008, 0.08], [0.42, 0.1, 1.15], [1.35, 0.75, 2.4]], MRED = [[0.36, 0.02, 0.03], [2.0, 0.24, 0.2], [2.7, 1.3, 1.0]], MBLU = [[0.02, 0.06, 0.4], [0.16, 0.6, 2.1], [0.9, 1.7, 2.7]];
const CPINK = [[0.5, 0.16, 0.3], [1.7, 0.72, 1.15], [2.4, 1.7, 2.1]], CSKY = [[0.14, 0.3, 0.5], [0.62, 1.25, 1.85], [1.6, 2.2, 2.5]];
const TEAL = C.teal, YEL = [[0.42, 0.2, 0.01], [2.1, 1.2, 0.14], [2.7, 2.2, 0.9]], GRAPH = [[0.05, 0.05, 0.07], [0.5, 0.52, 0.62], [1.6, 1.6, 1.8]], BUTTER = [[0.45, 0.22, 0.03], [2.0, 1.25, 0.3], [2.6, 2.3, 1.4]];
const WATER = [[0.01, 0.12, 0.38], [0.1, 0.85, 1.9], [1.0, 2.1, 2.7]], STEEL = [[0.1, 0.13, 0.2], [0.85, 1.05, 1.4], [2.2, 2.4, 2.7]], ORANGE = [[0.4, 0.06, 0], [2.2, 0.62, 0.08], [2.8, 1.7, 0.5]], HOT = [[0.36, 0.01, 0.1], [2.1, 0.3, 0.75], [2.7, 1.2, 1.7]], ACR = [[0.01, 0.16, 0.24], [0.16, 1.3, 1.45], [1.2, 2.4, 2.4]];

export const EFFECTS = {
  // ═════ 1순위 ═════
  // 살금이: 그림자 웅덩이로 가라앉음 → 발자국만 달려감 → 적 등 뒤에서 솟아 세 갈래로 벰
  salgeum: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.75, seed: 3 }, SHADOW, HOT), { F, T, D, g, S } = K, R = K.rnd, hx = T.x + Math.sin(g) * 0.95, hz = T.z + Math.cos(g) * 0.95, tb = 0.62, th = 0.86; starUp(K);
    const pool = (r, L) => floor(K, r, r, `float o=ez(uP*4.)*(1.-pw(uP,5.)),n=texture2D(tN,vec2(a*.4775+uT*.5+r*.9,r*.8-uT*.6)).r,m=texture2D(tN,vec2(a*.955-uT*.4,r*1.4)).a;float e=o*(.86+.16*(n-.5));float in_=smoothstep(e,e-.10,r);float rim=gs(abs(r-e*.93)*16.);col=vec3(.006,.002,.018)+c0*pw(m,2.)*1.4+c1*rim*(.5+n)+c2*rim*rim*pw(m,3.);al=max(in_*.96,rim*.9*o);oc=1.;`);
    const smoke = (n, r, up, L) => bills(K, many(K.n(n), () => { const a = R() * 6.283; return { k: 'smoke', p: pol(a, r * R(), 0.1), d: pol(a + 0.9, 0.25, up * (0.5 + 0.6 * R())), s: [0.22, 0.5], t: L * 0.3 * R(), l: L * 0.62 }; }).concat(many(K.n(16, 8), () => ({ k: 'spark', p: pol(R() * 6.283, r, 0.1), d: [0, up * 1.2 * R(), 0], s: 0.026, t: L * 0.3 * R(), l: L * 0.5 }))), { smoke: [0.09, 0.03, 0.17], g: 0, order: 9 });
    // 가라앉음
    stage(K, { x: F.x, z: F.z, L: 0.62 }, (L) => { pool(1.0 * S, L); smoke(16, 0.6, 1.3, L);
      ribbon(K, many(5, (i) => [i, i / 5, R(), i % 3 ? 0 : 1]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+u*3.-uT*7.,r=.75*(1.-uP*.9)*(1.-u*.25);return vec3(cos(a)*r,(1.-uP)*(.2+u*1.5),sin(a)*r);}`, `.13*sin(3.14*u)*(1.-uP)`, { frag: `float c=exp(-y*y*8.),e=gs(abs(y-.62)*9.);put(vec3(.01,.003,.03)+a1*e,(c+e)*sin(3.14*q.x),1.);` }); });
    // 발자국 + 바닥을 기는 그림자
    stage(K, { x: (F.x + hx) / 2, z: (F.z + hz) / 2, g, t0: 0.2, L: 0.75 }, () => { const l = Math.hypot(hx - F.x, hz - F.z) / 2;
      floor(K, 0.42 * S, l, `float hd=ez(uT/.36)*2.2-1.1,d=hd-q.y;if(d<0.||abs(q.y)>1.)discard;float n=texture2D(tN,vec2(q.x*.3,q.y*${f3(l * 0.4)}-uT*.8)).r;float w=.55*exp(-d*1.1)*(1.-uP)+.12;float b=smoothstep(w,w-.25,abs(q.x)+(n-.5)*.6);float hh_=exp(-d*7.);col=vec3(.01,.003,.03)+c1*gs((abs(q.x)-w*.8)*9.)*(.35+hh_);al=b*(1.-smoothstep(.4,1.,uP))*.92;oc=1.;`, { square: 1 });
      const n = Math.max(3, Math.min(12, Math.round(l * 2 / 0.42))), geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
      K.add(geo, K.mat(`attribute vec4 iA;varying vec2 q;varying float vA;void main(){q=position.xz;float t=uT-iA.w*.36;vA=smoothstep(0.,.04,t)*(1.-smoothstep(.18,.42,t));vec2 p=position.xz*.17*(1.+.5*(1.-smoothstep(0.,.08,t)));gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+p.x,.05,iA.y+p.y,1.);}`, `varying vec2 q;varying float vA;void main(){vec2 p=vec2(q.x,q.y);float d=length((p-vec2(0.,-.28))*vec2(1.,1.25))-.42;for(int i=0;i<4;i++){float x=(float(i)-1.5)*.38;d=min(d,length((p-vec2(x,.42-.42*x*x))*vec2(1.2,1.))-.19);}float a=smoothstep(.04,-.04,d),g=exp(-max(d,0.)*9.);put(c1*1.1+c2*a*.5,(a+g*.35)*vA,.5);}`), { iA: many(n, (i) => { const u = (i + 0.7) / n; return [(i % 2 ? 1 : -1) * 0.17, -l + u * l * 2, 0, u]; }).flat() }, 4); });
    // 등 뒤에서 솟음 + 눈빛
    stage(K, { x: hx, z: hz, g: g + Math.PI, t0: tb - 0.06, L: 0.85 }, (L) => { pool(1.15 * S, L); smoke(18, 0.65, 2.1, L); });
    stage(K, { x: hx, z: hz, g: g + Math.PI, t0: tb, L: 0.26 }, () => bills(K, [-1, 1].map((s) => ({ k: 'star', p: [s * 0.16, 1.15, 0.2], s: [0.34, 0.1], l: 0.26, b: 1 })), { g: 0, push: 1.5 }));
    // 베기 세 갈래 (검은 심 + 보라 테)
    [[0.55, 0, 1], [0.75, 0.045, -1], [0.95, 0.09, 1]].forEach(([h, d, dir], i) => stage(K, { x: hx, z: hz, g: g + Math.PI, t0: th - 0.06 + d, L: 0.52 }, () => { const m = arcBlade(K, { r: 1.95 * S, w: 0.62, h, span: 2.5, tilt: dir * (i === 1 ? 1.0 : 0.65), dir, order: 11 + i, a: i === 1 ? HOT : SHADOW }); m.material.fragmentShader = m.material.fragmentShader.replace('put(c0*(1.+b)', 'float ink=smoothstep(.10,.28,v)*smoothstep(.95,.45,v);put(mix(c0*(1.+b),vec3(.004,.001,.012),ink*.8)').replace('hdg*.6)*al*ends,.82)', 'hdg*.6+ink*.5)*al*ends,.95)'); }));
    // 표적에 남는 발톱 자국
    stage(K, { x: T.x, z: T.z, g: g + Math.PI, t0: th + 0.05, L: 0.6 }, () => ribbon(K, [-1, 0, 1].flatMap((i) => [i, 0, i, i ? 0 : 1]), 14, `vec3 P(float u,vec4 A,float st){float x=u-.5;return vec3(x*1.35+A.x*.26,.85-x*1.15+A.x*.12,-.5+cos(x*2.4)*.3);}`, `.13*sin(3.14*u)*(1.-uP)*smoothstep(0.,.10,uT-u*.07)`, { order: 15, frag: `float c=1.-smoothstep(.25,.5,y),e=gs(abs(y-.5)*7.);put(mix(a1*1.2+a2*e,vec3(.005,.0,.012),c*.85),max(c,e),.95);` }));
    pop(K, T.x, T.z, th, { r: 1.05 * S, a: SHADOW, b: HOT, n: 22, L: 0.55 });
    stage(K, { x: T.x, z: T.z, t0: th, L: 0.75 }, (L) => debris(K, new THREE.OctahedronGeometry(1, 0).scale(0.35, 1.1, 0.25), fling(K, K.n(16, 8), 1.25 * S, { v: 4.5, s: 0.12, life: L * 0.85, hot: 0.7 }), { base: [0.03, 0.012, 0.07], y: 0.7, g: 10, spin: 13, spec: 0.7 }));
    return fin(K, [{ t: th, kind: 'damage' }, { t: tb, kind: 'blink', x: hx, z: hz }]);
  },

  // ═════ 2순위 ═════
  // 자석이: 커다란 말굽자석이 튀어나와 자기장으로 끌어오고, 철컥 붙는 순간 기절
  jaseok: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.45, seed: 5 }, MRED, MBLU), { F, T, D, g, S } = K, R = K.rnd, tp = 0.28, th = 0.78, E = Math.min(D, 1.15); starUp(K);
    const mg = [[new THREE.TorusGeometry(0.42, 0.17, 10, 22, Math.PI), 0xe5313c]]; for (const s of [-1, 1]) mg.push([rod(THREE, [s * 0.42, 0, 0], [s * 0.42, -0.36, 0], 0.17, 0.17, 12), s < 0 ? 0xe5313c : 0x2f6bff], [rod(THREE, [s * 0.42, -0.36, 0], [s * 0.42, -0.66, 0], 0.175, 0.175, 12), 0xeef3fa]);
    const geo = parts(THREE, mg); geo.rotateX(-Math.PI / 2);
    stage(K, { x: F.x, z: F.z, g, L: 1.35 }, () => toy(K, geo, null, `float in_=clamp(t/.2,0.,1.);float b=1.+2.2*pw(1.-in_,2.)*sin(in_*6.);s=${f3(1.05 * S)}*smoothstep(0.,1.,in_)*b*(1.-smoothstep(1.12,1.32,t));float pull=smoothstep(.2,.3,t)*(1.-smoothstep(.7,.8,t)),cl=exp(-max(t-${f3(th)},0.)*9.)*step(${f3(th)},t);c=vec3(sin(t*70.)*.025*pull,1.0+sin(t*5.)*.04,.35-cl*.35);R=rotAx(vec3(0.,0.,1.),sin(t*60.)*.03*pull)*rotAx(vec3(1.,0.,0.),-cl*.4);`, { gl: 60, sp: 0.9, fs: 'b=mix(b,b*1.15,step(.5,b.r));' }));
    // 자기력선: 붉은 줄과 푸른 줄이 양쪽 극에서 뻗어 표적을 감는다
    stage(K, { x: F.x, z: F.z, g, t0: 0.16, L: 0.66 }, () => {
      ribbon(K, many(K.n(10, 6), (i) => [i, (i % 5) / 4, i % 2 ? 1 : -1, i % 2]).flat(), K.n(30, 16), `vec3 P(float u,vec4 A,float st){float s=A.z,w=.3+A.y*1.15,x=u;float l=mix(1.05,${f3(D)}*mix(1.,${f3(E / D)},smoothstep(.12,.6,uT)),x);return vec3(s*(.42*(1.-x)+w*sin(3.14159*x)*.75),1.+(A.y-.4)*sin(3.14159*x)*.9,l);}`, `.075*smoothstep(0.,.08,uT)*(1.-smoothstep(.54,.66,uT))`, { frag: `float d=fract(q.x*3.+uT*5.+vI*.37),p=smoothstep(.0,.55,d)*smoothstep(1.,.75,d);float c=exp(-y*y*30.),g=exp(-y*y*4.)*(1.-y);put(a1*1.15+a2*c*p,(c+g*.5)*(.22+p),.45);` });
      for (const s of [0, 1]) stage(K, { x: F.x + Math.sin(g) * D, z: F.z + Math.cos(g) * D, t0: tp - 0.1 + s * 0.2, L: 0.4 }, () => floor(K, 1.35 * S, 1.35 * S, `float e=1.-uP*.85,w=gs(abs(r-e)*11.);float n=texture2D(tN,vec2(a*.955,uT)).a;col=mix(c1,d1,step(0.,q.x))+c2*w*.4;al=w*(.5+n)*smoothstep(0.,.2,uP)*(1.-smoothstep(.8,1.,uP))*1.2;oc=.4;`)); });
    // 끌려오는 쇳조각
    stage(K, { x: F.x, z: F.z, g, t0: 0.2, L: 0.62 }, () => toy(K, parts(THREE, [[new THREE.OctahedronGeometry(1, 0).scale(0.4, 0.4, 1.2), 0x9fb0c8]]), { iA: many(K.n(26, 12) * 4, () => R()) }, `float x=clamp((t-A.w*.18)/.42,0.,1.),e=x*x;float a=A.x*6.283;c=mix(vec3(cos(a)*1.1,.3+A.y*1.5,${f3(D)}+sin(a)*.9),vec3((A.z>.5?.42:-.42),1.,1.),e);s=.07*(.6+A.y)*step(.001,x)*(1.-smoothstep(.92,1.,x));R=rotAx(normalize(A.xyz-.5),t*14.*(1.-e));`, { gl: 70, sp: 1.2 }));
    // 철컥
    const X = F.x + Math.sin(g) * E, Z = F.z + Math.cos(g) * E; pop(K, X, Z, th, { r: 1.25 * S, a: YEL, b: MBLU, n: 26, L: 0.5, y: 0.95 });
    stage(K, { x: X, z: Z, t0: th, L: 0.36 }, () => ribbon(K, many(K.n(9, 5), (i) => [i, i / 9, R(), i % 2]).flat(), 12, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+.2,r=.25+u*1.0;return vec3(cos(a)*r,.95+(A.z-.4)*u,sin(a)*r)+jit(u,A.x,st,6.)*.32*u;}`, `.07*(1.-uP)`, { rate: 26 }));
    return fin(K, [{ t: tp, kind: 'pull', until: th, x: X, z: Z }, { t: th, kind: 'stun' }]);
  },

  // 솜사: 솜뭉치가 포물선으로 날아가 폭신하게 터지며 회복 + 솜 보호막
  somsa: (THREE, opt) => {
    const K = make(THREE, opt, { life: 2.0, seed: 9 }, CPINK, CSKY), { F, TG, S } = K, R = K.rnd, tf = 0.5, hits = []; starUp(K);
    stage(K, { x: F.x, z: F.z, L: 0.7 }, (L) => bills(K, many(K.n(18), () => { const a = R() * 6.283; return { k: 'smoke', p: pol(a, 0.2, 0.7), d: pol(a, 0.7, 0.5 * R()), s: [0.25, 0.5], l: L * (0.6 + 0.3 * R()), t: 0.06 * R() }; }), { smoke: [2.3, 1.45, 1.85], g: 0 }));
    const fluff = parts(THREE, many(7, (i) => { const a = i * 2.4, y = i ? (i % 3 - 1) * 0.42 : 0; return [new THREE.IcosahedronGeometry(i ? 0.52 : 0.72, 2).translate(i ? Math.cos(a) * 0.5 : 0, y, i ? Math.sin(a) * 0.5 : 0), i % 2 ? 0xffc4de : i ? 0xc9e6ff : 0xffffff]; }));
    TG.slice(0, 4).forEach((q, i) => { const { D, g } = K.to(q), t0 = 0.1 + i * 0.07, te = t0 + tf, self = D <= 0.6; hits.push({ t: te, kind: 'heal', i });
      stage(K, { x: F.x, z: F.z, g, t0, L: tf * 1.55 }, () => { toy(K, i ? fluff.clone() : fluff, null, `${''}float x=clamp(t/${f3(tf)},0.,1.);c=vec3(0.,.8+${f3(1.5 * 4)}*x*(1.-x),x*${f3(self ? 0 : D)});s=.27*step(t,${f3(tf)})*(1.+.18*sin(t*24.));R=rotAx(vec3(1.,.4,0.),t*8.);`, { gl: 8, sp: 0.05, glow: 0.35 });
        bills(K, many(K.n(14, 7), (j) => { const x = (j + 0.5) / 14; return { k: 'smoke', p: [(R() - 0.5) * 0.12, 0.8 + 6 * x * (1 - x), x * D], d: [(R() - 0.5) * 0.3, -0.15, 0], s: [0.1, 0.24], t: x * tf, l: 0.32 }; }), { smoke: i % 2 ? [1.5, 1.95, 2.4] : [2.4, 1.5, 1.95], g: 0 }); });
      stage(K, { x: q.x, z: q.z, t0: te, L: 0.7 }, (L) => bills(K, many(K.n(20), () => { const a = R() * 6.283; return { k: 'smoke', p: pol(a, 0.25, 0.5 + 0.5 * R()), d: pol(a, 0.75 * S, 0.35 * (R() - 0.3)), s: [0.2, 0.42], l: L * (0.55 + 0.4 * R()) }; }).concat([{ k: 'star', p: [0, 0.8, 0], s: [0.5, 1], l: 0.25 }]), { smoke: [2.35, 1.75, 2.1], g: 0 }));
      stage(K, { x: q.x, z: q.z, t0: te, L: 1.15 }, () => { bubble(K, 0.72 * S, { a: CPINK, b: CSKY, dens: 1.1, puff: 0.16 });
        toy(K, fluff.clone(), { iA: many(K.n(8, 5), (j, n = K.n(8, 5)) => [j / n, R(), j % 2, R()]).flat() }, `float a=A.x*6.283+t*1.3,o=1.-smoothstep(.78,1.,k);c=vec3(cos(a)*.74,.2+.16*sin(t*4.+A.y*6.)+A.z*.12,sin(a)*.74);s=.17*(.8+.4*A.w)*smoothstep(0.,.2,t)*(1.+.5*exp(-t*9.))*o;R=rotAx(normalize(A.yxw),A.w*6.+t*2.);`, { gl: 8, sp: 0.05, glow: 0.3 }); });
      heal(K, q.x, q.z, te + 0.05, 0.95); });
    return fin(K, hits.concat(hits.map((h) => ({ ...h, kind: 'shield' }))));
  },

  // 콤파: 바늘을 콕 찍고 한 바퀴 크게 돌며 원을 그린다. 선이 이어지는 순간 원 전체가 번쩍
  kompa: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.6, r: 2.3, seed: 11 }, TEAL, YEL), { F, g, S } = K, r = K.o.r * (K.o.star > 1 ? 1 + (S - 1) * 0.5 : 1), t0 = 0.22, tr = 0.56, R = K.rnd; starUp(K);
    const H = 1.9, L1 = [0, H, r * 0.44], geo = parts(THREE, [[rod(THREE, [0, 0.22, 0], L1, 0.055, 0.085), 0xd7e1ee], [rod(THREE, [0, 0, 0], [0, 0.24, 0.03], 0.012, 0.05), 0x8494ab], [rod(THREE, [0, 0.42, r * 0.92], L1, 0.055, 0.085), 0x17b8a6], [rod(THREE, [0, 0.16, r * 0.975], [0, 0.62, r * 0.87], 0.1, 0.1, 6), 0xffb81f], [rod(THREE, [0, 0.0, r], [0, 0.17, r * 0.973], 0.012, 0.1, 6), 0x2b2f3a], [new THREE.SphereGeometry(0.17, 14, 10).translate(...L1), 0xffb81f], [rod(THREE, L1, [0, H + 0.38, r * 0.44], 0.06, 0.05), 0xd7e1ee]]);
    const ANG = `float x=clamp((t-${f3(t0)})/${f3(tr)},0.,1.),an=(x<.5?2.*x*x:1.-2.*(1.-x)*(1.-x))*6.28318;`;
    stage(K, { x: F.x, z: F.z, g, L: 1.25 }, () => toy(K, geo, null, `${ANG}float d=clamp(t/.16,0.,1.);s=1.;P*=vec3(1.)*smoothstep(.95,1.15,-t+2.05)*smoothstep(0.,.10,t);c=vec3(0.,(1.-d*d)*1.6+smoothstep(.98,1.2,t)*1.2,0.);R=rotAx(vec3(0.,1.,0.),an);`, { gl: 70, sp: 1 }));
    stage(K, { x: F.x, z: F.z, g, L: 1.55 }, () => {
      floor(K, r * 1.06, r * 1.06, `float t=uT;${ANG}float b=mod(atan(q.x,q.y)+6.28318,6.28318),R=r*1.06;float on=step(b,an)*step(${f3(t0)},t),d=an-b,dn=smoothstep(${f3(t0 + tr)},${f3(t0 + tr + 0.04)},t),fl=dn*exp(-(t-${f3(t0 + tr)})*5.),f=1.-smoothstep(1.15,1.5,t);float n=texture2D(tN,q*2.).a;float ln=gs(abs(R-1.)*38.)*(.75+.4*n);float tk=step(.90,R)*step(R,.985)*gs(abs(fract(b*36./6.28318)-.5)*9.)*.8;float tr_=exp(-d*2.2)*smoothstep(.25,1.,R)*step(R,1.)*(1.-dn);float cn=0.;for(int i=0;i<6;i++){float h=float(i)*1.0472;cn=max(cn,gs(abs(length(q*1.06-vec2(sin(h),cos(h)))-1.)*60.));}cn*=step(R,1.)*dn;col=c1*(.8+tr_)+c2*(ln*.5+tr_*tr_*.8+fl*.4);al=(max(ln,tk)*on+tr_*on*.75+cn*.75*(.4+fl)+step(R,1.)*(.10*on+.45*fl))*f;oc=.5;`, { a: TEAL });
      bills(K, [{ k: 'star', p: [0, 0.12, 0], s: [0.2, 0.7], t: 0.14, l: 0.25, b: 1 }, ...many(K.n(60, 26), (i) => { const x = (i + R()) / 60, u = x < 0.5 ? Math.sqrt(x / 2) : 1 - Math.sqrt((1 - x) / 2), a = x * 6.283; return { k: 'spark', p: [Math.sin(a) * r, 0.12, Math.cos(a) * r], d: [Math.sin(a) * 0.35 + Math.cos(a) * 0.5, 0.35 + 0.5 * R(), Math.cos(a) * 0.35 - Math.sin(a) * 0.5], s: 0.028, t: t0 + u * tr, l: 0.3 + 0.2 * R(), b: i % 3 === 0 }; })], { g: 2.5 }); });
    // 연필 다리를 따라오는 칼날 바람
    stage(K, { x: F.x, z: F.z, g, t0, L: tr + 0.3 }, () => K.add(grid(THREE, K.n(56, 30), 5), K.mat(`varying vec2 q;void main(){float x=clamp(uT/${f3(tr)},0.,1.),an=(x<.5?2.*x*x:1.-2.*(1.-x)*(1.-x))*6.28318;q=position.xy;float a=an-q.x*min(an,2.3)*(1.-smoothstep(${f3(tr)},${f3(tr + 0.28)},uT));float R=${f3(r)}*(1.-q.y*.42*pw(1.-q.x,.7));gl_Position=projectionMatrix*modelViewMatrix*vec4(sin(a)*R,.42+.35*(1.-q.x)*q.y,cos(a)*R,1.);}`, `varying vec2 q;void main(){float n=texture2D(tN,vec2(q.x*.8+uT*1.6,q.y*1.4)).a,s=smoothstep(.4,.8,n);float e=exp(-q.y*16.),f=pw(1.-q.x,1.3);put(c0+c1*(1.-q.y)*(.5+s*.9)+c2*(e+s*e),(e+(1.-q.y)*(.25+s*.6))*f,.6);}`), null, 8));
    stage(K, { x: F.x, z: F.z, t0: t0 + tr, L: 0.5 }, () => ring(K, r * 1.12, { life: 0.45, h: 0.5, w: 0.7, from: 0.85, a: TEAL }));
    return fin(K, [{ t: t0, kind: 'damage', until: t0 + tr, sweep: true, r }]);
  },

  // 먹물이: 반들거리는 먹물 방울이 날아가 왕관처럼 튀고, 장판으로 남는다
  meokmul: (THREE, opt) => {
    const K = make(THREE, opt, { life: 3.6, r: 1.75, seed: 13 }, [[0.01, 0.01, 0.04], [0.12, 0.16, 0.62], [0.9, 1.1, 2.2]]), { F, T, D, g, S } = K, r = K.o.r * S, R = K.rnd, tf = 0.42, INK = [0.012, 0.012, 0.03]; starUp(K);
    const ball = () => parts(THREE, [[new THREE.IcosahedronGeometry(1, 3), 0x11121f]]);
    stage(K, { x: F.x, z: F.z, g, L: tf }, () => { toy(K, ball(), { iA: many(K.n(9, 6), (i) => [i, R(), R(), R()]).flat() }, `float x=clamp(t/${f3(tf)}-A.x*.035,0.,1.);c=vec3(0.,.8+${f3(1.35 * 4)}*x*(1.-x),x*${f3(D)});c+=(A.yzw-.5)*.22*step(.5,A.x);s=(A.x<.5?.30:.15*(1.-A.x*.07))*step(.001,x);P*=1.+.16*sin(t*30.+position.yzx*3.);`, { gl: 90, sp: 1.6, glow: 0 }); });
    stage(K, { x: T.x, z: T.z, t0: tf, L: K.o.life - tf }, (L) => puddle(K, r, L, { col: INK, hi: [0.95, 1.05, 1.5], edge: [0.02, 0.03, 0.16], grow: 0.2, flow: 0.06, sp: 40 }));
    stage(K, { x: T.x, z: T.z, t0: tf, L: 0.62 }, (L) => { // 왕관 물보라
      K.add(grid(THREE, K.n(72, 40), 7), K.mat(`varying vec3 vN,vV;varying vec2 q;vec3 W(vec2 u){float a=u.x*6.28318,k=uP;float sp=pw(.5+.5*sin(u.x*6.28318*11.+sin(u.x*19.)*1.5),2.);float H=(.35+1.0*sp)*sin(3.14159*pw(k,.62))*${f3(r * 0.62)};float R=${f3(r)}*(.18+.50*ez(k*1.3))*(1.+u.y*.32);return vec3(cos(a)*R,u.y*H,sin(a)*R);}void main(){q=position.xy;vec3 p=W(q),dx=W(q+vec2(.004,0.))-p,dy=W(q+vec2(0.,.02))-p;vN=normalMatrix*normalize(cross(dx,dy)+1e-6);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;varying vec2 q;void main(){float sp=pw(.5+.5*sin(q.x*6.28318*11.+sin(q.x*19.)*1.5),2.);if(q.y>.35+.65*sp||q.y<uP*uP*.9)discard;gl_FragColor=vec4(tm(shade(vN,vV,vec3(.014,.014,.035),70.,1.5)+c1*.05),1.);}`, { solid: true }), null, 6);
      debris(K, new THREE.IcosahedronGeometry(1, 2), fling(K, K.n(30, 14), r * 1.05, { v: 6.5, s: 0.13, life: L, hot: 0 }), { base: INK, y: 0.2, g: 17, spin: 2, gloss: 80, spec: 1.6 }); });
    stage(K, { x: T.x, z: T.z, t0: tf + 0.5, L: K.o.life - tf - 0.9 }, (L) => toy(K, ball(), { iA: many(K.n(12, 6) * 4, () => R()) }, `float u=fract(t*.8+A.x),a=A.y*6.283;float q0=${f3(r * 0.62)}*sqrt(A.z);c=vec3(cos(a)*q0,.02,sin(a)*q0);s=.13*(.5+A.w)*sin(3.14*min(u*1.25,1.))*step(u,.8)*(1.-smoothstep(uL-.3,uL,t));`, { gl: 90, sp: 1.6, glow: 0 }));
    pop(K, T.x, T.z, tf, { r: 0.9, a: [[0.02, 0.02, 0.1], [0.25, 0.3, 1.1], [1.2, 1.4, 2.4]], n: 8, L: 0.3 });
    return fin(K, [{ t: tf, kind: 'stun' }, { t: tf, kind: 'zone', until: K.o.life - 0.5, r }]);
  },

  // 반짝이: 별 모양 빛이 적에서 적으로 톡톡 튀며 이어지는 무지갯빛 전기
  banjjak: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.35, seed: 17 }, YEL, C.cyan), { F, S } = K, R = K.rnd, TG = K.TG.slice(0, 5), dt = 0.12, PAL = [YEL, HOT, C.cyan, C.violet, GREEN], hits = []; starUp(K);
    const sg = starGeo(THREE, 5, 0.5, 0.3); let a = F, geo = parts(THREE, [[sg, 0xffffff]]);
    stage(K, { x: F.x, z: F.z, L: 0.4 }, () => bills(K, [{ k: 'star', p: [0, 0.95, 0], s: [0.4, 1.3 * S], l: 0.35 }, { k: 'glow', p: [0, 0.9, 0], s: [0.4, 0.9], l: 0.4 }]));
    TG.forEach((b, i) => { const D = Math.hypot(b.x - a.x, b.z - a.z) || 0.01, g = Math.atan2(b.x - a.x, b.z - a.z), t0 = 0.12 + i * dt, th = t0 + 0.07, c1 = PAL[i % 5], c2 = PAL[(i + 2) % 5]; hits.push({ t: th, kind: 'damage', i });
      stage(K, { x: a.x, z: a.z, g, t0, L: 0.55 }, () => { ribbon(K, [0, 0, 1, 0, 1, 0.6, 0.55, 1, 2, -0.6, 0.55, 1, ...(K.low ? [] : [3, 0.9, 0.4, 0, 4, -0.9, 0.4, 0])], K.n(34, 20), `vec3 P(float u,vec4 A,float st){float e=sin(3.14159*u);vec3 p=vec3(A.y*e*.26,.85+.35*e,u*${f3(D)});return p+(jit(u,A.x,st,${f3(4 + D * 2.2)})*.85+jit(u,A.x+7.,st,${f3(9 + D * 4)})*.4)*vec3(.62,.5,.2)*smoothstep(0.,.08,u)*smoothstep(1.,.92,u);}`, `${f3(0.21 * S)}*A.z*(1.-pw(uP,1.6))*step(u,uT/.07)`, { a: c1, b: c2, rate: 22 });
        bills(K, many(K.n(16, 7), () => { const u = R(); return { k: 'star', p: [(R() - 0.5) * 0.7, 0.6 + R() * 0.9, u * D], d: [0, -0.25, 0], s: [0.26 * (0.4 + R()), 0.04], t: 0.06 * u + 0.25 * R(), l: 0.28, b: R() < 0.5 }; }), { a: c1, b: c2, g: 0 }); });
      pop(K, b.x, b.z, th, { r: 0.8 * S, a: c1, b: c2, L: 0.5, n: 14 });
      stage(K, { x: b.x, z: b.z, t0: th, L: 0.8 }, () => toy(K, i ? geo.clone() : geo, { iA: many(K.n(7, 4) * 4, () => R()) }, `float a=(A.x+floor(A.w*7.))*6.283,e=1.-pw(1.-k,2.5);c=vec3(cos(a)*e*.95,.75+1.7*k*(.6+A.y)-3.0*k*k*(.5+A.y*.5),sin(a)*e*.95);s=.125*(.6+A.z)*(1.-smoothstep(.65,1.,k));R=rotAx(normalize(A.xyz-.3),t*9.);`, { gl: 60, sp: 1.2, glow: 0.5, fs: `b=.55+.5*cos(6.283*(vA.x+uT*.8+vec3(0.,.33,.67)));b=b*b;` }));
      a = b; });
    return fin(K, hits);
  },

  // ═════ 3순위 ═════
  // 연필이: 뾰족한 연필심 4발. 나무 부스러기가 튀고 흑연 가루가 터진다
  yeonpil: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.15, shots: 4, gap: 0.12, seed: 19 }, GRAPH, YEL), { F, T, D, g, S } = K, R = K.rnd, tf = Math.min(0.22, 0.06 + D * 0.03), n = K.o.shots, hits = []; starUp(K);
    const geo = parts(THREE, [[rod(THREE, [0, 0, -0.42], [0, 0, 0.12], 0.075, 0.075, 6), 0x343844], [rod(THREE, [0, 0, 0.12], [0, 0, 0.42], 0.075, 0.006, 6), 0x5a6274], [rod(THREE, [0, 0, -0.62], [0, 0, -0.42], 0.1, 0.1, 6), 0xffc02e]]);
    const LAT = many(n, (i) => ((i % 2 ? 1 : -1) * 0.14) * (i < 2 ? 1 : 0.55));
    stage(K, { x: F.x, z: F.z, g, L: n * K.o.gap + tf + 0.3 }, () => {
      toy(K, geo, { iA: many(n, (i) => [i * K.o.gap + 0.05, LAT[i], (i % 3) * 0.08, 0]).flat() }, `float x=(t-A.x)/${f3(tf)};c=vec3(A.y,.8+A.z,.4+x*${f3(D - 0.4)});s=${f3(1.3 * S)}*step(0.,x)*step(x,1.);R=rotAx(vec3(0.,0.,1.),t*30.);`, { gl: 80, sp: 1.3 });
      ribbon(K, many(n, (i) => [i, i * K.o.gap + 0.05, LAT[i], i % 2]).flat(), 12, `vec3 P(float u,vec4 A,float st){float x=clamp((uT-A.y)/${f3(tf)}-u*.75,0.,1.);return vec3(A.z,.8+mod(A.x,3.)*.08,.4+x*${f3(D - 0.4)});}`, `.18*(1.-u*.8)*step(0.,uT-A.y)`, { b: YEL, frag: `float c=exp(-y*y*22.),g=exp(-y*y*4.)*(1.-y);put(a1+a2*c*c*.6,(c+g*.5)*pw(1.-q.x,1.4),.6);` });
      bills(K, many(n, (i) => ({ k: 'star', p: [LAT[i], 0.82, 0.45], s: [0.2, 0.5], t: i * K.o.gap + 0.03, l: 0.12, b: 1 })), { b: YEL }); });
    stage(K, { x: F.x, z: F.z, L: 1 }, () => debris(K, new THREE.TorusGeometry(0.9, 0.3, 4, 8, 4).scale(1, 1, 0.35), many(K.n(14, 7), (i) => { const a = Math.PI / 2 - g + Math.PI + (R() - 0.5) * 2.4; return [Math.cos(a), Math.sin(a), 0.5 + 0.6 * R(), 3 + 2 * R(), 0.075, (i % n) * K.o.gap + 0.04, 0.55, 0]; }), { base: lin(0xf0b05a), b2: lin(0xffc928), y: 0.85, g: 12, spin: 10 }));
    many(n, (i) => { const t = 0.05 + i * K.o.gap + tf; hits.push({ t, kind: 'damage', i }); pop(K, T.x + Math.cos(g) * LAT[i], T.z - Math.sin(g) * LAT[i], t, { r: 0.62 * S, a: YEL, b: GRAPH, L: 0.32, n: 8, rg: 0 });
      stage(K, { x: T.x, z: T.z, t0: t, L: 0.42 }, () => bills(K, many(K.n(6, 3), () => { const a = R() * 6.283; return { k: 'smoke', p: [0, 0.75, 0], d: pol(a, 0.5, 0.3 * R()), s: [0.1, 0.3], l: 0.36 + 0.06 * R() }; }), { smoke: [0.11, 0.115, 0.15], g: 0 })); });
    return fin(K, hits);
  },

  // 팝콘: 옥수수알이 톡톡 튀다가 사방으로 팡팡 부푼다
  popcorn: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.35, r: 1.95, seed: 23 }, BUTTER, ORANGE), { F, S } = K, r = K.o.r * S, R = K.rnd, n = K.n(30, 16), th = 0.32; starUp(K);
    const pc = parts(THREE, [...many(6, (i) => { const a = i * 1.05 * 2, y = (i % 3 - 1) * 0.36; return [new THREE.IcosahedronGeometry(0.44 + 0.09 * (i % 2), 1).translate(Math.cos(a) * 0.48, y, Math.sin(a) * 0.48), i % 3 ? 0xfff4d6 : 0xffe08a]; }), [new THREE.IcosahedronGeometry(0.28, 1).translate(0, -0.55, 0), 0xc77a1d]]);
    const kn = parts(THREE, [[new THREE.IcosahedronGeometry(1, 1).scale(0.7, 1, 0.55), 0xffb01f]]), I = many(n, (i) => { const a = i * 2.39996, d = r * Math.sqrt((i + 0.6) / n) * 0.95; return [Math.cos(a) * d, Math.sin(a) * d, th + 0.2 * (d / r) * (0.6 + 0.8 * R()), R()]; });
    stage(K, { x: F.x, z: F.z, L: 0.42 }, () => { floor(K, 0.95, 0.95, `float n=texture2D(tN,q*.8+uT).a;col=c1*(.6+n)+c2*pw(n,3.);al=(1.-smoothstep(.3,1.,r+(n-.5)*.3))*smoothstep(0.,.3,uP)*(1.-smoothstep(.75,1.,uP))*.8;oc=.4;`); toy(K, kn, { iA: many(K.n(14, 8) * 4, () => R()) }, `float a=A.x*6.283;float h=abs(sin(t*(16.+A.y*8.)+A.z*6.))*(.15+t*1.6);c=vec3(cos(a)*.55*A.w,.12+h,sin(a)*.55*A.w);s=.095*smoothstep(0.,.06,t)*step(t,.36);R=rotAx(normalize(A.xyz-.4),t*18.);`, { gl: 50, sp: 0.9 }); });
    stage(K, { x: F.x, z: F.z, t0: 0, L: 1.3 }, () => {
      toy(K, pc, { iA: I.flat(), iB: many(n * 4, () => R()) }, `float l=t-A.z,x=clamp(l/.42,0.,1.),e=1.-pw(1.-x,2.);float d2=length(A.xy);c=vec3(A.x*e,.45+(2.2+B.x*2.2)*l-7.5*l*l,A.y*e);float b=max(c.y,.16);if(c.y<.16){float w=l;b=.16+abs(sin(w*9.))*.16*exp(-w*3.);}c.y=b;s=.235*(.75+.5*B.y)*step(0.,l)*(.35+.65*smoothstep(0.,.07,l))*(1.+.6*exp(-l*16.)*step(0.,l))*(1.-smoothstep(1.02,1.28,t));R=rotAx(normalize(B.xyz-.45),(1.-pw(1.-x,2.))*9.+B.w*6.);`, { gl: 14, sp: 0.18, glow: 0.22 });
      const X = [{ k: 'glow', p: [0, 0.6, 0], s: [0.8, r], t: th, l: 0.4 }, { k: 'star', p: [0, 0.7, 0], s: [1, 2.0], t: th, l: 0.26 }];
      I.forEach(([x, z, t], i) => { if (i % 2 === 0) X.push({ k: 'star', p: [x * 0.55, 0.9, z * 0.55], s: [0.2, 0.62], t: t + 0.06, l: 0.2, b: i % 4 === 0 }); });
      for (let i = 0; i < K.n(22, 10); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, 0.3, 0.3), d: pol(a, r * 0.72, 0.3 * R()), s: [0.22, 0.5], t: th + 0.05 * R(), l: 0.55 }); X.push({ k: 'spark', p: [0, 0.6, 0], d: pol(a, r * (0.5 + 0.5 * R()), 0.9 * R()), s: 0.03, t: th, l: 0.5 }); }
      bills(K, X, { smoke: [1.9, 1.5, 0.85], g: 3 }); });
    stage(K, { x: F.x, z: F.z, t0: th, L: 0.5 }, () => ring(K, r, { life: 0.45, h: 0.3, w: 0.8 }));
    return fin(K, [{ t: th + 0.06, kind: 'damage', r }]);
  },

  // 지우: 거대한 지우개가 쿵! 쓱싹 문지른 자국과 지우개 가루가 남는다. 자신은 보호막
  jiu: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.6, seed: 29 }, HOT, STEEL), { F, T, g, S } = K, R = K.rnd, th = 0.36, r = 1.35 * S; starUp(K);
    const geo = parts(THREE, [[rbox(THREE, 0.92, 0.62, 0.92, 0.09).translate(0, 0, 0.42), 0xffffff], [rbox(THREE, 0.96, 0.66, 1.0, 0.04).translate(0, 0, -0.42), 0x2f6fe4], [new THREE.BoxGeometry(0.975, 0.675, 0.16).translate(0, 0, -0.08), 0xffffff], [new THREE.BoxGeometry(0.975, 0.675, 0.12).translate(0, 0, -0.72), 0xff4f8b]]);
    stage(K, { x: T.x, z: T.z, g, L: 1.12 }, () => toy(K, geo, null, `float f=clamp(t/${f3(th)},0.,1.),q=max(t-${f3(th)},0.);float rub=smoothstep(.10,.16,q)*(1.-smoothstep(.42,.5,q)),out_=smoothstep(.52,.72,q);float sq=exp(-q*16.)*step(${f3(th)},t);s=${f3(1.35 * S)}*smoothstep(0.,.3,f)*(1.-out_);P*=vec3(1.+sq*.28,1.-sq*.45,1.+sq*.28);c=vec3(sin(q*42.)*.42*rub,.42+(1.-f*f*f)*3.0+out_*1.2,0.);R=rotAx(vec3(1.,0.,0.),.38+(1.-f)*(-1.1))*rotAx(vec3(0.,0.,1.),sin(q*42.+1.)*.14*rub);`, { gl: 24, sp: 0.35, glow: 0.18 }));
    stage(K, { x: T.x, z: T.z, L: th }, () => floor(K, 0.95 * S, 0.95 * S, `float e=.35+.6*uP;al=smoothstep(e,e-.35,r)*uP*.6;col=vec3(0.01,0.01,0.03);oc=1.;`));
    stage(K, { x: T.x, z: T.z, g, t0: th, L: 1.15 }, (L) => { // 문지른 자국
      floor(K, r, 0.62 * S, `float n=texture2D(tN,vec2(q.x*.35,q.y*2.2)).a,m=texture2D(tN,q*.6).r;float h=smoothstep(0.,.06,uT-.08);float e=1.-smoothstep(.72,1.,abs(q.x)+(m-.5)*.4),v=1.-smoothstep(.7,1.,abs(q.y)+(n-.5)*.5);col=vec3(1.5,1.35,1.42)*(.7+.5*n);al=e*v*h*(.35+.5*smoothstep(.3,.7,n))*(1.-smoothstep(.55,1.,uP));oc=.9;`, { square: 1 });
      ring(K, r * 1.15, { life: 0.42, h: 0.4, w: 0.7, a: HOT });
      const cr = new THREE.CapsuleGeometry(0.42, 1.5, 3, 7); debris(K, cr, fling(K, K.n(24, 12), r * 1.15, { v: 5.5, s: 0.085, life: L * 0.9, hot: 0 }), { base: [0.82, 0.72, 0.78], b2: [0.34, 0.33, 0.4], y: 0.2, g: 16, spin: 9, gloss: 8, spec: 0.05 }); });
    stage(K, { x: T.x, z: T.z, t0: th, L: 0.6 }, (L) => bills(K, [{ k: 'star', p: [0, 0.4, 0], s: [0.9, 1.9 * S], l: 0.24 }, ...many(K.n(18, 9), (i) => { const a = (i / 18) * 6.283; return { k: 'smoke', p: pol(a, 0.5, 0.15), d: pol(a, r * 0.75, 0.12), s: [0.22, 0.45], l: L * (0.6 + 0.35 * R()) }; }), ...many(K.n(14, 7), () => ({ k: 'spark', p: [0, 0.3, 0], d: pol(R() * 6.283, r, 0.6 * R()), s: 0.03, l: 0.4 }))], { smoke: [1.7, 1.5, 1.62], g: 3 }));
    stage(K, { x: F.x, z: F.z, t0: th, L: 1.15 }, () => { bubble(K, 0.88, { a: STEEL, b: HOT, dens: 0.55 }); ring(K, 0.95, { life: 0.5, h: 0.15, w: 0.4, a: STEEL, seg: 36 }); });
    return fin(K, [{ t: th, kind: 'damage' }, { t: th, kind: 'stun' }, { t: th, kind: 'shield', self: true }]);
  },

  // 풀이: 쭉 짜낸 풀이 철퍽. 끈적한 실이 늘어지는 장판
  puli: (THREE, opt) => {
    const K = make(THREE, opt, { life: 3.6, r: 1.7, seed: 31 }, [[0.4, 0.36, 0.2], [1.5, 1.4, 0.95], [2.3, 2.3, 2.0]]), { F, T, D, g, S } = K, r = K.o.r * S, R = K.rnd, tf = 0.4; starUp(K);
    const fsG = `b=vec3(.95,.93,.78);gw=.35;`, bl = () => parts(THREE, [[new THREE.IcosahedronGeometry(1, 3), 0xfdf9e4]]);
    stage(K, { x: F.x, z: F.z, g, L: tf + 0.16 }, () => toy(K, bl(), { iA: many(K.n(16, 9), (i) => [i, R(), R(), R()]).flat() }, `float x=clamp(t/${f3(tf)}-A.x*.022,0.,1.);c=vec3(sin(A.x*1.7+t*12.)*.07,.8+${f3(1.0 * 4)}*x*(1.-x),x*${f3(D)});s=(.24-.006*A.x)*step(.001,x)*step(x,.999);P.z*=1.5;`, { gl: 60, sp: 1.1, fs: fsG }));
    stage(K, { x: T.x, z: T.z, t0: tf, L: K.o.life - tf }, (L) => puddle(K, r, L, { col: [1.02, 0.98, 0.72], hi: [1.5, 1.5, 1.4], edge: [0.35, 0.3, 0.06], al: 0.9, grow: 0.34, flow: 0.03, sp: 46, end: 0.8 }));
    stage(K, { x: T.x, z: T.z, t0: tf, L: 0.7 }, (L) => { debris(K, new THREE.IcosahedronGeometry(1, 2), fling(K, K.n(18, 9), r * 0.95, { v: 4.6, s: 0.13, life: L, hot: 0 }), { base: [0.95, 0.92, 0.74], y: 0.2, g: 14, spin: 1, gloss: 50, spec: 1 }); ring(K, r, { life: 0.4, h: 0.25, w: 0.6 }); });
    // 늘어지는 실
    stage(K, { x: T.x, z: T.z, t0: tf + 0.12, L: K.o.life - tf - 0.6 }, () => { K.add(grid(THREE, K.n(22, 12), 1), K.mat(`attribute vec4 iA;varying vec2 q;varying float vS;vec3 P(float u){float a=iA.x*6.283+iA.y,b=.5+.5*sin(uT*(3.+iA.z*2.)+iA.w*6.);vec3 lo=vec3(cos(a),0.,sin(a))*${f3(r * 0.62)}*(.7+.4*iA.z),hi=vec3(cos(a)*.32,.34+.42*iA.w+b*.16,sin(a)*.32);vec3 p=mix(lo+vec3(0.,.05,0.),hi,u);p.y-=sin(3.14159*u)*(.16+.12*b);return p;}void main(){q=vec2(position.x,position.y*2.-1.);vS=iA.w;float u=q.x,o=smoothstep(0.,.2,uT)*(1.-smoothstep(uL-.3,uL,uT));vec4 p=modelViewMatrix*vec4(P(u),1.),n=modelViewMatrix*vec4(P(u+.02),1.);vec2 d=normalize(n.xy-p.xy+1e-5);p.xy+=vec2(-d.y,d.x)*q.y*(.028+.11*pw(abs(u-.5)*2.,3.))*o;gl_Position=projectionMatrix*p;}`, `varying vec2 q;varying float vS;void main(){float y=q.y;float n=sqrt(max(1.-y*y,0.));float s=gs((y+.35)*5.);gl_FragColor=vec4(tm(vec3(.98,.94,.70)*(.55+.55*n)+s*.6),1.);}`, { solid: true }), { iA: many(K.n(10, 6), (i) => [i / 10, R() * 0.4, R(), R()]).flat() }, 6);
      toy(K, bl(), { iA: many(K.n(8, 4) * 4, () => R()) }, `float u=fract(t*.55+A.x),a=A.y*6.283;float q0=${f3(r * 0.58)}*sqrt(A.z);c=vec3(cos(a)*q0,.02,sin(a)*q0);s=.16*(.5+A.w)*sin(3.14*min(u*1.2,1.))*step(u,.83)*(1.-smoothstep(uL-.3,uL,t));`, { gl: 60, sp: 1.1, fs: fsG }); });
    return fin(K, [{ t: tf, kind: 'zone', until: K.o.life - 0.5, r }]);
  },

  // 자로: 길게 뻗는 투명 자. 눈금이 차례로 켜지고 일직선으로 갈라진다
  jaro: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.15, len: 0, w: 0.8, seed: 37 }, ACR, YEL), { F, g, S } = K, len = K.o.len || Math.max(K.D + 0.8, 3.4), R = K.rnd, th = 0.3, W = K.o.w * S; starUp(K);
    stage(K, { x: F.x, z: F.z, g, L: 0.95 }, () => { const bx = new THREE.BoxGeometry(W, 0.1, 1).translate(0, 0, 0.5);
      const m = K.add(bx, K.mat(`varying vec3 vN,vV,vO;void main(){float f=clamp(uT/${f3(th)},0.,1.),q=max(uT-${f3(th)},0.);vec3 p=position;vO=p;p.z=p.z*${f3(len)}*(.25+.75*ez(f*1.6))+.35;float a=-(1.-f*f)*1.25-exp(-q*14.)*sin(q*50.)*.10*step(.001,q);vec3 n=normal;float s=1.-smoothstep(.42,.6,q);p.x*=s;p.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.yz;n.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*n.yz;p.y+=.16;vN=normalMatrix*n;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
        `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN),v=normalize(vV);if(dot(n,v)<0.)n=-n;float x=vO.x/${f3(W)}+.5,z=vO.z*${f3(len)},cm=z*2.;float q=uT-${f3(th)},on=step(vO.z,q/.16);float mj=step(abs(fract(cm+.5)-.5),.045),mi=step(abs(fract(cm*5.+.5)-.5),.11);float tk=max(mj*step(x,.42),mi*step(x,.2));float ed=1.-smoothstep(.0,.045,min(x,1.-x));float f=pw(1.-max(dot(n,v),0.),3.),sh=gs((x-.62+.25*vO.z)*7.);vec3 c=c1*.55+vec3(.35,.5,.52)*sh+c2*(ed*.45+f*.4)+(c2+d1)*tk*on*.55;c=mix(c,vec3(.01,.05,.08),tk*(1.-on)*.9);put(c,.42+ed*.45+tk*.55+sh*.15,.95);}`), null, 8); });
    stage(K, { x: F.x + Math.sin(g) * (len / 2 + 0.35), z: F.z + Math.cos(g) * (len / 2 + 0.35), g, t0: th, L: 0.75 }, () => { // 갈라지는 바닥
      floor(K, W * 0.95, len / 2 + 0.15, `float h=ez(uT/.16)*2.2-1.1;if(q.y>h)discard;float n=texture2D(tN,vec2(q.x*.4,q.y*${f3(len * 0.16)})).r,m=texture2D(tN,vec2(q.x*.2,q.y*${f3(len * 0.4)})).a;float x=q.x+(m-.5)*.22,f=1.-smoothstep(.25,1.,uP),en=1.-smoothstep(.9,1.,abs(q.y));float c=gs(x*13.),g=exp(-abs(x)*4.);float cr=1.-smoothstep(0.,.05*(1.-uP*.5),abs(x)-.012);col=mix(c1*(g+.3*n)+c2*c,vec3(.01,.02,.03),cr*.8);al=(max(c,cr)+g*.6*pw(f,2.))*f*en;oc=mix(.4,1.,cr);`, { square: 1 });
      bills(K, many(K.n(44, 20), (i) => { const u = R() * 2 - 1, s = R() < 0.5 ? -1 : 1; return { k: i % 5 === 0 ? 'smoke' : 'spark', p: [s * W * 0.3, 0.12, u * len / 2], d: [s * (0.4 + 0.6 * R()), 0.4 + 0.6 * R(), 0.2], s: i % 5 === 0 ? [0.15, 0.36] : 0.032, t: (u + 1) * 0.07, l: 0.4, b: i % 2 }; }), { g: 3, smoke: [0.6, 0.85, 0.9] }); });
    stage(K, { x: F.x, z: F.z, g, t0: th, L: 0.28 }, () => ribbon(K, [0, 0, 0, 0], 16, `vec3 P(float u,vec4 A,float st){return vec3(0.,.3,.35+u*${f3(len + 0.5)}*min(1.,uT/.08));}`, `${f3(W * 0.75)}*(1.-uP)`));
    pop(K, F.x + Math.sin(g) * (len + 0.35), F.z + Math.cos(g) * (len + 0.35), th + 0.08, { r: 0.75, a: ACR, b: YEL, y: 0.3, L: 0.36 });
    return fin(K, [{ t: th + 0.04, kind: 'damage', line: true, len, w: W }]);
  },

  // 싹둑이: 커다란 가위가 X자로 두 번 싹둑. 색종이 조각이 흩날린다
  ssakduk: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.3, seed: 41 }, HOT, YEL), { T, g, S } = K, R = K.rnd, t1 = 0.24, t2 = 0.5; starUp(K);
    const bs = new THREE.Shape(); bs.moveTo(-0.02, -0.12); bs.lineTo(0.17, -0.05); bs.lineTo(0.15, 0.55); bs.lineTo(0.0, 1.35); bs.lineTo(-0.03, 0.6); bs.closePath();
    const bl = new THREE.ExtrudeGeometry(bs, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).rotateX(Math.PI / 2), geo = parts(THREE, [[bl, 0xdfe8f3], [rod(THREE, [0.03, 0, 0], [-0.2, 0, -0.42], 0.075, 0.075), 0xff5470], [new THREE.TorusGeometry(0.24, 0.075, 8, 20).rotateX(Math.PI / 2).translate(-0.3, 0, -0.66), 0xff5470], [new THREE.CylinderGeometry(0.075, 0.075, 0.16, 12), 0xffc93c]]);
    [[t1, 0.72, 1], [t2, -0.72, -1]].forEach(([th, yaw, d], i) => { const G = g + yaw, bk = 1.05;
      stage(K, { x: T.x - Math.sin(G) * bk, z: T.z - Math.cos(G) * bk, g: G, t0: th - 0.2, L: 0.46 }, () => toy(K, i ? geo.clone() : geo, { iA: [1, 0, 0, 0, -1, 0, 0, 0] }, `float o=smoothstep(0.,.13,t)*(1.-smoothstep(.15,.2,t));float a=(.06+.62*o)*A.x;P.x*=A.x;N.x*=A.x;s=${f3(1.12 * S)}*smoothstep(0.,.07,t)*(1.-smoothstep(.36,.46,t));c=vec3(0.,.85+A.x*.045,-.35+smoothstep(.12,.2,t)*.45);R=rotAx(vec3(1.,0.,0.),.12)*rotAx(vec3(0.,1.,0.),a);`, { gl: 70, sp: 1.2, glow: 0.15, order: 6 }));
      stage(K, { x: T.x, z: T.z, g: G, t0: th, L: 0.5 }, () => { ribbon(K, [0, 0, 0, i, 1, 0, 0, i], 20, `vec3 P(float u,vec4 A,float st){float x=(u-.5)*${f3(3.5 * S)};return vec3(0.,.9+x*.10+cos(u*3.14-1.57)*.25,x*min(1.,uT/.05+.2));}`, `${f3(0.34 * S)}*sin(3.14159*pw(u,.9))*(A.x<.5?1.-pw(uP,.7):(1.-uP)*.45)`, { a: HOT, b: YEL, order: 13, frag: `if(vI<.5){float c=1.-smoothstep(.0,.95,y);float e=exp(-y*y*14.);put(a1*(.7+c)+a2*e*1.1,(c*.7+e)*(1.-uP),.6);}else put(vec3(2.6),(1.-smoothstep(.5,.8,y))*(1.-uP),.9);` }); });
      pop(K, T.x, T.z, th, { r: 0.85 * S, a: i ? YEL : HOT, b: STEEL, n: 14, L: 0.38, y: 0.85, rg: i }); });
    const pp = new THREE.PlaneGeometry(1.5, 1); stage(K, { x: T.x, z: T.z, t0: t1, L: 1.0 }, () => toy(K, parts(THREE, [[pp, 0xffffff]]), { iA: many(K.n(34, 16) * 4, () => R()), iB: many(K.n(34, 16) * 4, () => R()) }, `float l=t-step(.5,B.w)*${f3(t2 - t1)},x=clamp(l/.72,0.,1.),e=1.-pw(1.-x,3.),a=A.x*6.283;c=vec3(cos(a)*e*(.5+A.y)*1.05+sin(l*7.+A.z*6.)*.1,.9+(1.1+A.w)*e-x*x*1.75,sin(a)*e*(.5+A.y)*1.05);c.y=max(c.y,.05);s=.1*(.7+B.x)*step(0.,l)*(1.-smoothstep(.8,1.,x));R=rotAx(normalize(B.xyz-.45),l*(8.+A.w*6.)+A.z*6.);`, { gl: 10, sp: 0.1, glow: 0.35, fs: `float h=fract(vA.x*7.7);b=h<.25?vec3(1.,.16,.3):h<.5?vec3(1.,.68,.06):h<.75?vec3(.08,.62,.95):vec3(.95,.95,.92);` }));
    return fin(K, [{ t: t1, kind: 'damage', i: 0 }, { t: t2, kind: 'damage', i: 1 }]);
  },

  // 붕붕이: 그림자가 커지다가 내리꽂히며 폭발
  bungbung: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.55, r: 1.8, seed: 43 }, ORANGE, YEL), { T, S } = K, r = K.o.r * S, R = K.rnd, th = 0.42; starUp(K);
    stage(K, { x: T.x, z: T.z, L: th + 0.03 }, () => { floor(K, r, r, `float e=1.-uP*.45;float w=gs(abs(r-e*.96)*24.),d=step(.35,fract(a*12./6.28318+uT*1.2));float sh=smoothstep(.62*uP,.62*uP-.3,r);col=mix(c1+c2*.3,vec3(.01,.005,.02),step(r,.7)*sh);al=max(w*d*smoothstep(0.,.2,uP),sh*uP*.8);oc=.9;`);
      ribbon(K, [0, 0, 0, 0, 1, 0.16, 1, 1, 2, -0.16, 1, 1], 14, `vec3 P(float u,vec4 A,float st){float x=clamp((uT-.14)/${f3(th - 0.14)},0.,1.);float y=mix(7.,.3,x*x);return vec3(A.y*(1.-u*.4),y+u*2.6*(1.-A.z*.3),0.);}`, `(A.x<.5?.42*smoothstep(-.03,.16,u):.09)*(1.-u*.85)*step(.14,uT)`, { frag: `float c=exp(-y*y*10.),g=(1.-y);put(a1*1.1+a2*c*.8,(c+g*.5)*pw(1.-q.x,1.2),.5);` }); });
    stage(K, { x: T.x, z: T.z, t0: th, L: 1.1 }, (L) => { bills(K, boom(K, r * 1.02, L, { n: 15, core: 9, sparks: 36, b: 0.3, hi: 1.1 }), { a: ORANGE, b: YEL, smoke: [0.34, 0.27, 0.32] }); floor(K, r, r, SCORCH);
      debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r * 1.05, { v: 7, s: 0.13, life: L * 0.75 }), { base: [0.22, 0.16, 0.2] }); });
    stage(K, { x: T.x, z: T.z, t0: th, L: 0.5 }, () => ring(K, r * 1.12, { life: 0.45, h: 0.55, w: 0.9, a: YEL }));
    return fin(K, [{ t: th, kind: 'damage', r }]);
  },

  // 물총이: 출렁이는 물줄기 3가닥. 닿은 아군은 물방울과 함께 회복
  mulchong: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.7, seed: 47 }, WATER, GREEN), { F, S } = K, R = K.rnd, TG = K.TG.slice(0, 3), hits = [], dur = 0.62; starUp(K);
    const drop = parts(THREE, [[new THREE.IcosahedronGeometry(1, 2), 0x7fdcff]]);
    TG.forEach((q, i) => { const { D, g } = K.to(q), t0 = 0.05 + i * 0.05, tf = 0.26, te = t0 + tf, h = 0.55 + D * 0.1; hits.push({ t: te, kind: 'heal', i });
      stage(K, { x: F.x, z: F.z, g, t0, L: tf + dur }, () => {
        K.add(grid(THREE, K.n(44, 24), 9), K.mat(`varying vec3 vN,vV;varying vec2 q;varying float vK;vec3 C(float u){return vec3(sin(u*9.-uT*22.)*.05*u,.85+${f3(h * 4)}*u*(1.-u)-.15*u,.3+u*${f3(D - 0.3)});}void main(){q=position.xy;float u=q.x,a=q.y*6.28318;float hd=uT/${f3(tf)},tl=(uT-${f3(dur)})/${f3(tf)};vK=min(hd-u,u-tl);float r=${f3(0.115 * S)}*(1.+.34*sin(u*${f3(D * 5)}-uT*34.)+.16*sin(u*${f3(D * 11)}-uT*47.+a*2.))*smoothstep(0.,.07,vK);vec3 n=vec3(cos(a),sin(a),0.);vec3 p=C(u)+n*r;vN=normalMatrix*n;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
          `varying vec3 vN,vV;varying vec2 q;varying float vK;void main(){if(vK<0.)discard;vec3 n=normalize(vN),v=normalize(vV);if(dot(n,v)<0.)n=-n;float f=pw(1.-max(dot(n,v),0.),2.),w=texture2D(tN,vec2(q.x*2.-uT*3.,q.y)).a,s=pw(max(dot(n,normalize(vec3(-.3,.75,.6))),0.),30.);put(c0+c1*(.45+.5*w+f*.5)+c2*(s*1.1+smoothstep(.68,.8,w)*.55),.86+f*.14,.97);}`), null, 7);
        toy(K, i ? drop.clone() : drop, { iA: many(K.n(16, 8) * 4, () => R()) }, `float x=fract(t/${f3(tf * 1.6)}+A.x),l=t-x*${f3(tf)};c=vec3((A.y-.5)*.45*x,.85+${f3(h * 4)}*x*(1.-x)-.3*x-.25*A.z,.3+x*${f3(D - 0.3)});s=.05*(.5+A.w)*step(0.,l)*step(t,${f3(dur)}+x*${f3(tf)});`, { gl: 80, sp: 1.6, glow: 0.4 }); });
      stage(K, { x: q.x, z: q.z, t0: te, L: 0.95 }, () => { debris(K, new THREE.IcosahedronGeometry(1, 1), many(K.n(22, 11), () => { const a = R() * 6.283; return [Math.cos(a), Math.sin(a), 0.5 + 0.6 * R(), 2.6 + 2 * R(), 0.075 * (0.6 + R()), 0.55 * R(), 0.42, 0]; }), { base: [0.16, 0.62, 0.95], y: 0.9, g: 13, spin: 1, gloss: 80, spec: 1.6 });
        floor(K, 1.0 * S, 1.0 * S, `float w=0.;for(int i=0;i<3;i++){float p=uP*1.5-float(i)*.22;w+=gs(abs(r-p)*17.)*step(0.,p)*(1.-smoothstep(.5,1.,p));}float n=texture2D(tN,q*.6+uT*.2).a;col=c1*(.5+n)+c2*w*.45;al=w*.95+(1.-smoothstep(.2,.75,r))*.35*(1.-uP);oc=.65;`); });
      heal(K, q.x, q.z, te + 0.12, 0.95); });
    return fin(K, hits);
  },

  // 나팔이: 빰빠밤! 소리 물결이 퍼지고 음표가 튄다. 아군은 빨라지는 화살 표시
  napal: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.75, r: 3.1, seed: 53 }, YEL, HOT), { F, S } = K, r = K.o.r * (1 + (S - 1) * 0.4), R = K.rnd, B = [0.12, 0.34, 0.56]; starUp(K);
    B.forEach((t0, i) => { stage(K, { x: F.x, z: F.z, t0, L: 0.78 }, () => { // 물결치는 소리 고리
      ring(K, r * (i === 2 ? 1 : 0.8), { life: 0.75, h: 0.3, w: 0.7, a: i === 1 ? HOT : YEL });
      K.add(grid(THREE, K.n(80, 44), 1), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,R=${f3(r * (i === 2 ? 0.95 : 0.76))}*ez(uP);R+=sin(a*12.+uT*14.)*.10*(1.-uP);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*R,.85+(q.y-.5)*.55*(1.-uP)+sin(a*12.+uT*14.)*.07,sin(a)*R,1.);}`, `varying vec2 q;void main(){float y=abs(q.y*2.-1.);float c=exp(-y*y*9.),g=1.-y;put(c1*(.8+g)+c2*c*.7,(c*.75+g*.25)*pw(1.-uP,1.3),.4);}`, { a: i === 1 ? HOT : YEL }), null, 9); });
      stage(K, { x: F.x, z: F.z, t0, L: 0.25 }, () => bills(K, [{ k: 'star', p: [0, 1.0, 0], s: [0.5, 1.5 * S], l: 0.22, b: i === 1 }, { k: 'glow', p: [0, 1.0, 0], s: [0.4, 1.1], l: 0.25 }])); });
    const note = parts(THREE, [[new THREE.SphereGeometry(0.34, 14, 10).scale(1.25, 0.9, 0.8).rotateZ(0.35).translate(-0.3, -0.6, 0), 0xffffff], [rod(THREE, [0.08, -0.5, 0], [0.08, 0.7, 0], 0.075, 0.075), 0xffffff], [rod(THREE, [0.08, 0.7, 0], [0.5, 0.28, 0], 0.14, 0.03), 0xffffff]]);
    stage(K, { x: F.x, z: F.z, t0: 0.12, L: 1.45 }, () => toy(K, note, { iA: many(K.n(14, 8), (i) => [i / 14 + 0.05 * R(), R(), B[i % 3] - 0.12, R()]).flat() }, `float l=t-A.z,x=clamp(l/.95,0.,1.),e=1.-pw(1.-x,2.2),a=A.x*6.283+x*.5;c=vec3(cos(a)*e*${f3(r * 0.72)},1.+e*(.5+A.y*.7)+sin(l*9.+A.w*6.)*.12,sin(a)*e*${f3(r * 0.72)});s=.27*smoothstep(0.,.12,x)*(1.-smoothstep(.75,1.,x));R=rotAx(vec3(0.,0.,1.),sin(l*8.+A.w*6.)*.35);`, { gl: 40, sp: 0.8, glow: 0.45, fs: `b=vA.y<.4?vec3(1.,.62,.04):vA.y<.7?vec3(1.,.13,.38):vec3(.08,.62,1.);` }));
    const al = K.o.targets && K.o.targets.length ? K.TG : [F]; al.forEach((q) => stage(K, { x: q.x, z: q.z, t0: 0.45, L: 1.2 }, () => haste(K)));
    return fin(K, [{ t: 0.45, kind: 'haste', r }]);
  },

  // 호치: 철심이 다다다다! 박힌 철심이 꽂힌 채 남았다 사라진다
  hochi: (THREE, opt) => {
    const K = make(THREE, opt, { life: 1.4, shots: 9, gap: 0.065, seed: 59 }, STEEL, ORANGE), { F, T, D, g, S } = K, R = K.rnd, n = K.o.shots, tf = Math.min(0.16, 0.05 + D * 0.02), hits = []; starUp(K);
    const st = parts(THREE, [[new THREE.BoxGeometry(0.42, 0.07, 0.07), 0xe6eef8], [new THREE.BoxGeometry(0.07, 0.07, 0.3).translate(-0.175, 0, 0.15), 0xc3d0e0], [new THREE.BoxGeometry(0.07, 0.07, 0.3).translate(0.175, 0, 0.15), 0xc3d0e0]]);
    const I = many(n, (i) => [i * K.o.gap + 0.04, (R() - 0.5) * 0.5, 0.45 + R() * 0.75, R()]);
    stage(K, { x: F.x, z: F.z, g, L: K.o.life - 0.05 }, () => {
      toy(K, st, { iA: I.flat() }, `float l=t-A.x,x=min(l/${f3(tf)},1.);float d=step(1.,x),q=max(l-${f3(tf)},0.);c=vec3(A.y*x,mix(.85,A.z,x),.45+x*${f3(D - 0.45 - 0.42)});c.x+=sin(q*90.)*.03*exp(-q*14.);s=${f3(1.0 * S)}*step(0.,l)*(1.-smoothstep(1.05,1.3,t));R=rotAx(vec3(0.,0.,1.),(A.w-.5)*(1.6*x)+t*0.);`, { gl: 90, sp: 1.8, glow: 0.3 });
      ribbon(K, I.map((q, i) => [i, q[0], q[1], q[2]]).flat(), 10, `vec3 P(float u,vec4 A,float st){float x=clamp((uT-A.y)/${f3(tf)}-u*.9,0.,1.);return vec3(A.z*x,mix(.85,A.w,x),.45+x*${f3(D - 0.87)});}`, `.10*(1.-u*.7)*step(0.,uT-A.y)`, { b: STEEL, frag: `float c=exp(-y*y*24.),g=exp(-y*y*4.)*(1.-y);put(c1+c2*c*c*.9,(c+g*.4)*pw(1.-q.x,1.2),.5);` });
      bills(K, I.flatMap(([t, x, y], i) => [{ k: 'star', p: [0, 0.85, 0.5], s: [0.18, 0.48], t, l: 0.09, b: 1 }, { k: 'star', p: [x, y, D - 0.4], s: [0.25, 0.6 * S], t: t + tf, l: 0.13, b: i % 2 }, ...many(K.n(4, 2), () => ({ k: 'spark', p: [x, y, D - 0.4], d: [(R() - 0.5) * 1.1, 0.6 * R(), -0.7 * R()], s: 0.026, t: t + tf, l: 0.28, b: 1 }))]), { b: ORANGE, g: 5 }); });
    I.forEach(([t], i) => hits.push({ t: t + tf, kind: 'damage', i }));
    stage(K, { x: T.x, z: T.z, t0: 0.04 + (n - 1) * K.o.gap + tf, L: 0.4 }, () => ring(K, 0.95 * S, { life: 0.35, h: 0.2, w: 0.4, seg: 32 }));
    return fin(K, hits);
  },

  // ═════ 상태 표시 (반복, 끝낼 때 dispose) ═════
  st_stun: (THREE, opt) => { const K = make(THREE, opt, { y: 1.75, seed: 61 }, YEL); const F = K.F, geo = parts(THREE, [[starGeo(THREE), 0xffcf2e]]);
    stage(K, { x: F.x, z: F.z, y: K.o.y, L: 1 }, () => { toy(K, geo, { iA: many(4, (i) => [i / 4, 0, 0, 0]).flat() }, `float a=A.x*6.283+t*4.2;c=vec3(cos(a)*.46,sin(t*5.+A.x*12.)*.05,sin(a)*.46);s=.145;R=rotAx(vec3(0.,1.,0.),t*5.+A.x*9.);`, { glow: 0.5, sp: 1 }); ribbon(K, [0, 0, 0, 0, 1, 0.5, 0, 0], 20, `vec3 P(float u,vec4 A,float st){float a=A.y*6.283+uT*4.2-u*2.4;return vec3(cos(a)*.46,0.,sin(a)*.46);}`, `.055*(1.-u)`, { frag: `put(a1+a2*exp(-y*y*20.)*.5,(1.-y)*(1.-q.x)*.8,.4);` }); }); return fin(K, [], true); },
  st_shield: (THREE, opt) => { const K = make(THREE, opt, { r: 0.9, seed: 67 }, STEEL, C.cyan); stage(K, { x: K.F.x, z: K.F.z, L: 1 }, () => { bubble(K, K.o.r, { dens: 0.6 }); floor(K, K.o.r, K.o.r, `float w=gs(abs(r-.93)*22.),n=texture2D(tN,vec2(a*.955+uT*.2,.4)).a;col=c1*(.5+n)+c2*w*.3;al=w*(.45+n*.6);oc=.4;`); }); return fin(K, [], true); },
  st_haste: (THREE, opt) => { const K = make(THREE, opt, { seed: 71 }, YEL, HOT); stage(K, { x: K.F.x, z: K.F.z, L: 1 }, () => haste(K, true)); return fin(K, [], true); },
  st_sticky: (THREE, opt) => { const K = make(THREE, opt, { seed: 73, ink: false }, YEL), ink = K.o.ink, geo = parts(THREE, [[new THREE.IcosahedronGeometry(1, 2), ink ? 0x15162a : 0xfff6cf]]), F = K.F; stage(K, { x: F.x, z: F.z, L: 1 }, () => toy(K, geo, { iA: many(9, (i) => [i / 9, K.rnd(), K.rnd(), K.rnd()]).flat() }, `float a=A.x*6.283,u=fract(t*.7+A.y);c=vec3(cos(a)*.42,.55*(1.-u)*(.5+A.z)+.04,sin(a)*.42);s=.11*(.6+A.w*.7)*sin(3.14*min(u*1.4,1.))*step(u,.72);P.y*=1.5;`, { gl: 70, sp: 1.3, glow: ink ? 0 : 0.35 })); return fin(K, [], true); },
};
// 빨라짐: 위로 솟는 화살 무늬
function haste(K, loop) {
  const e = loop ? '1.' : '(smoothstep(0.,.12,uP)*(1.-smoothstep(.75,1.,uP)))';
  K.add(grid(K.THREE, K.n(40, 24), 1), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318;gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*.62,.06+q.y*1.35,sin(a)*.62,1.);}`, `varying vec2 q;void main(){float x=abs(fract(q.x*6.)-.5)*2.,y=fract(q.y*2.2+x*.32-uT*2.1);float c=smoothstep(.0,.06,y)*smoothstep(.36,.26,y)*smoothstep(.92,.75,x);float g=c+exp(-y*7.)*.18;put(c1*1.1+c2*c*.45,g*sin(3.14159*q.y)*${e},.55);}`), null, 8);
  floor(K, 0.8, 0.8, `float w=gs(abs(r-fract(uT*1.4)*.95)*13.)*(1.-fract(uT*1.4));col=c1+c2*w*.4;al=(w+gs(abs(r-.92)*24.)*.7)*${e};oc=.4;`);
}

// 표에 있는 이름으로도 부를 수 있다
export const NAMES = { 살금이: 'salgeum', 자석이: 'jaseok', 솜사: 'somsa', 콤파: 'kompa', 먹물이: 'meokmul', 반짝이: 'banjjak', 연필이: 'yeonpil', 팝콘: 'popcorn', 지우: 'jiu', 풀이: 'puli', 자로: 'jaro', 싹둑이: 'ssakduk', 붕붕이: 'bungbung', 물총이: 'mulchong', 나팔이: 'napal', 호치: 'hochi' };

// 2D 게임판(캔버스, DOM) 위에 투명하게 겹치는 이펙트 층. 좌표는 화면 픽셀 그대로 넣는다
// const v = createVfxLayer(THREE, 게임판요소, { cell: 한칸픽셀 }); v.play('자석이', { from:{x,y}, to:{x,y} }, 맞을때함수)
export function createVfxLayer(THREE, el, { cell = 80, tilt = 52, low = false } = {}) {
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:50'; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.append(cv);
  const R = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: !low, premultipliedAlpha: true }); R.setClearColor(0, 0); R.setPixelRatio(Math.min(devicePixelRatio, low ? 1 : 1.5));
  const S = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), si = Math.sin((tilt * Math.PI) / 180), co = Math.cos((tilt * Math.PI) / 180), live = new Set(); let raf = 0, last = 0;
  const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; R.setSize(w, h, false); cam.left = -w / 2 / cell; cam.right = -cam.left; cam.top = h / 2 / cell; cam.bottom = -cam.top; const cx = w / 2 / cell, cz = h / 2 / cell / si; cam.position.set(cx, si * 60, cz + co * 60); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(el); size();
  const w = (p) => ({ x: p.x / cell, z: p.y / cell / si });
  const loop = (n) => { const dt = Math.min(0.05, (n - last) / 1000 || 0); last = n; for (const f of live) { f.t += dt; for (const h of f.fx.hits) if (!h.done && f.t >= h.t) { h.done = 1; f.on && f.on(h); } if (!f.fx.update(f.t, dt)) { f.fx.dispose(); live.delete(f); } } R.render(S, cam); raf = live.size ? requestAnimationFrame(loop) : 0; };
  return {
    play(name, o = {}, on) { const q = { low, ...o }; if (o.from) q.from = w(o.from); if (o.to) q.to = w(o.to); if (o.targets) q.targets = o.targets.map(w); const fx = EFFECTS[NAMES[name] || name](THREE, q), f = { fx, t: 0, on }; S.add(fx.object); live.add(f); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } return { stop() { fx.dispose(); live.delete(f); }, move(p) { const a = w(p), b = q.from || { x: 0, z: 0 }; fx.object.position.set(a.x - b.x, 0, a.z - b.z); } }; },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); for (const f of live) f.fx.dispose(); live.clear(); R.dispose(); cv.remove(); },
  };
}
