// 플라즈마 개구리 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
// 사용: const fx = EFFECTS.이름(THREE, { r, len, w, life, enemy, low }); scene.add(fx.object);
//       매 프레임 if (!fx.update(t, dt)) fx.dispose();   (t = 시작하고 지난 초)
// 색 보정이 셰이더 안에 들어 있어 게임의 톤매핑 영향을 받지 않습니다. 1 = 바닥 한 칸, 앞 = +Z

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
float pw(float a,float b){return pow(max(a,1e-5),b);}float ez(float x){x=clamp(x,0.,1.);return 1.-pw(1.-x,3.);}float hh(float x){return fract(sin(x*127.1)*43758.5);}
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
  const m = K.mat(`varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*${sx.toFixed(4)},${y.toFixed(3)},position.z*${sz.toFixed(4)},1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.x,q.y);vec3 col=c1;float al=0.,oc=1.;${body}put(col,al,oc);}`, { a });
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
void main(){float u=position.x,st=floor(uT*${rate.toFixed(1)}+iA.x*7.);q=vec2(u,position.y*2.-1.);vI=iA.x;vB=iA.w;vec4 p=modelViewMatrix*vec4(P(u,iA,st),1.),n=modelViewMatrix*vec4(P(u+.012,iA,st),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*(${width});gl_Position=projectionMatrix*p;}`,
  `varying vec2 q;varying float vI,vB;void main(){vec3 a1=mix(c1,d1,step(.5,vB)),a2=mix(c2,d2,step(.5,vB));float y=abs(q.y);${frag || `float c=exp(-y*y*70.),g=exp(-y*y*6.)*(1.-y);float e=smoothstep(0.,.05,q.x)*smoothstep(1.,.95,q.x)*(.72+.28*sin(uT*60.+vI*40.));put(a1*1.15+a2*c*c*.9,(c+g*.6)*e,.45);`}}`, { u, a, b });
  return K.add(grid(K.THREE, seg, 1), m, { iA: inst }, order);
}
// 플라즈마 구: 흐르는 빛줄기 + 테두리 빛
const orbGeo = (K) => new K.THREE.IcosahedronGeometry(1, K.low ? 4 : 6);
function plasma(K, r, { y = 0.9, sp = 1, a, dens = 1 } = {}) {
  return K.add(orbGeo(K), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;vec3 p=position*${r.toFixed(4)}+vec3(0.,${y.toFixed(3)},0.);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN);float f=max(dot(n,normalize(vV)),0.),t=uT*${sp.toFixed(2)};vec3 o=vO+n*.0;float w=texture2D(tN,o.xy*.45+t*.13).r;float a=texture2D(tN,o.xy*.62+vec2(t*.21,-t*.17)+w*.35).a,b=texture2D(tN,o.zy*.62-vec2(t*.19,t*.23)+w*.3).a;float fa=exp(-abs(a-.5)*26.)+exp(-abs(b-.5)*26.);float rim=pw(1.-f,2.2),core=pw(f,5.);
 put(c0*1.1+c1*(rim*1.1+w*.4+fa*.6)+c2*(fa*.45+core*.8+pw(rim,3.)*.3),(.72+rim*.3+fa*.4)*${dens.toFixed(2)},.85);}`, { a, side: K.THREE.FrontSide }), null, 6);
}

export const EFFECTS = {
  froggy_orb: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.36, y: 0.9, seed: 5 }, C.cyan, C.violet), { r, y } = K.o, X = [], A = [], R = K.rnd;
    plasma(K, r * 0.78, { y, sp: 3 });
    for (let i = 0; i < K.n(7, 4); i++) A.push(R(), (i / 7) * 6.283, R() * 3.14, i % 4 === 0 ? 1 : 0);
    ribbon(K, A, K.n(14, 9), `vec3 P(float u,vec4 A,float st){float s=(u-.5)*2.5;vec3 c=vec3(sin(s),cos(s),0.)*${(r * 0.9).toFixed(4)};c=rotAx(normalize(vec3(sin(A.y),cos(A.z),cos(A.y))+.01),st*1.3+A.x*6.)*c;return c+jit(u,A.x,st,6.)*${(r * 0.25).toFixed(4)}+vec3(0.,${y.toFixed(3)},0.);}`, (r * 0.3).toFixed(4));
    X.push({ k: 'glow', p: [0, y, 0], s: r * 2.1, t: 5e5, l: 1e6 });
    for (let i = 0; i < K.n(10, 5); i++) X.push({ k: 'flame', p: [(R() - 0.5) * r * 0.6, y + (R() - 0.5) * r * 0.6, -r * 0.3], d: [0, 0, -r * (2 + R())], s: [r * 0.62, r * 0.2], t: R(), l: 0.26 + 0.12 * R() });
    for (let i = 0; i < K.n(14, 7); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, 0], d: [Math.cos(a) * r, Math.sin(a) * r, -r * 3 * R()], s: r * 0.07, t: R(), l: 0.2 + 0.2 * R(), b: i % 4 === 0 }); }
    bills(K, X, { loop: 1, g: 0, push: -0.35 });
    floor(K, r * 1.9, r * 1.9, `float f=1.-r;al=f*f*.75;col=c0+c1*.6*f;oc=.35;`);
    return K.end(true);
  },
  // 두 점을 잇는 번개. setEnds(a, b): 부모 좌표계의 Vector3
  froggy_link: (THREE, opt) => {
    const K = kit(THREE, opt, { life: 1, w: 0.35, seed: 8 }, C.cyan, C.violet), { w } = K.o, uA = { value: new THREE.Vector3(-1.5, 1, 0) }, uB = { value: new THREE.Vector3(1.5, 1, 0) }, A = [], R = K.rnd, FD = `(1.-smoothstep(.8,1.,uP))*min(1.,uP*16.)`;
    for (let i = 0; i < K.n(6, 3); i++) A.push(R(), i, i ? (i < 3 ? 0.62 : 0.4) : 1, i % 3 === 2 ? 1 : 0);
    ribbon(K, A, K.n(34, 20), `vec3 P(float u,vec4 A,float st){vec3 p=mix(uA,uB,u);float e=smoothstep(0.,.1,u)*smoothstep(1.,.9,u);p.y+=sin(u*3.14159)*.22;return p+(jit(u,A.x,st,8.)*.9+jit(u,A.x+3.,st,21.)*.35)*e*${(w * 2).toFixed(3)}*(A.z<.9?1.25:.8);}`, `iA.z*${(w * 0.62).toFixed(4)}*${FD}`, { u: { uA, uB } });
    // 양 끝 감전: 플라즈마 구슬 + 사방으로 튀는 가지 번개
    K.add(new THREE.IcosahedronGeometry(1, 3), K.mat(`uniform vec3 uA,uB;attribute vec4 iA;varying vec3 vN,vV,vO;void main(){vO=position;float s=.24*(1.+.18*sin(uT*34.+iA.x*2.))*${FD};vec4 m=modelViewMatrix*vec4(mix(uA,uB,iA.x)+position*s,1.);vN=normalMatrix*normal;vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.),a=texture2D(tN,vO.xy*.6+uT*.6).a;float s=exp(-abs(a-.5)*22.),r=pw(1.-f,2.);put(c0+c1*(r+.4)+c2*(s+pw(f,4.)),.55+r*.3+s*.4,.6);}`, { u: { uA, uB }, side: THREE.FrontSide }), { iA: [0, 0, 0, 0, 1, 0, 0, 0] }, 11);
    const S = []; for (let e = 0; e < 2; e++) for (let i = 0; i < K.n(6, 3); i++) S.push(R(), e, i * 2.4, i % 3 === 0 ? 1 : 0);
    ribbon(K, S, K.n(9, 6), `vec3 P(float u,vec4 A,float st){float a=A.z+st*2.1,y=hh(st+A.x*31.)*1.7-.7;vec3 d=normalize(vec3(cos(a),y,sin(a)));return mix(uA,uB,A.y)+d*(.14+u*.62)+jit(u,A.x,st,5.)*.24*u;}`, `.13*(1.-u*.6)*${FD}`, { u: { uA, uB }, frag: `float c=exp(-y*y*60.),g=exp(-y*y*6.)*(1.-y);put(a1*1.15+a2*c*c*.8,(c+g*.5)*pw(1.-q.x,.7),.4);` });
    return K.end(false, { setEnds(a, b) { uA.value.copy(a); uB.value.copy(b); } });
  },
  froggy_pond: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3.2, life: 6, seed: 21 }, C.teal, C.cyan), { r, life: L } = K.o, R = K.rnd, IN = `float gk(){return ez(uT*2.2)*(1.-smoothstep(uL-.45,uL,uT));}`;
    const W = K.n(44, 28), Q = K.n(9, 6), p = [], ix = [];
    for (let j = 0; j <= Q; j++) for (let i = 0; i <= W; i++) p.push(i / W, j / Q, 0);
    for (let j = 0; j < Q; j++) for (let i = 0; i < W; i++) { const a = j * (W + 1) + i; if (j) ix.push(a, a + W + 1, a + 1); ix.push(a + 1, a + W + 1, a + W + 2); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); wg.setIndex(ix);
    // 물: 깊이 색, 물결 법선, 햇빛 반짝임, 일렁이는 빛무늬
    K.add(wg, K.mat(IN + `varying vec2 q;varying vec3 vV;void main(){float a=position.x*6.28318,k=position.y;q=vec2(cos(a),sin(a))*k;float h=(sin(k*11.-uT*3.)*.035+sin(q.x*6.+uT*1.7)*.03)*(1.-k*k)+smoothstep(.88,.95,k)*(1.-smoothstep(.95,1.,k))*.13;vec4 m=modelViewMatrix*vec4(q.x*uR*gk(),.05+h*gk(),q.y*uR*gk(),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying vec3 vV;float H(vec2 p){return texture2D(tN,p*.42+vec2(uT*.035,uT*.02)).r*.6+texture2D(tN,p*.9-vec2(uT*.05,-uT*.04)).a*.4+sin(length(p)*13.-uT*3.6)*.03;}
 void main(){float r=length(q);vec2 e=vec2(.02,0.);float h=H(q),hx=H(q+e.xy)-h,hz=H(q+e.yx)-h;vec3 n=normalize(vec3(-hx*3.5,1.,-hz*3.5));vec3 N=(viewMatrix*vec4(n,0.)).xyz,v=normalize(vV),L=normalize((viewMatrix*vec4(.4,.8,.35,0.)).xyz);float f=pw(1.-max(dot(N,v),0.),2.5),s=pw(max(dot(normalize(L+v),N),0.),200.);
 float ca=texture2D(tN,q*.75+vec2(h*.35,uT*.045)).a,cb=texture2D(tN,q*.75-vec2(uT*.04,h*.3)).a;float cs=exp(-abs(ca-cb)*13.);float dp=smoothstep(1.,.15,r);vec3 c=mix(vec3(.03,.36,.33),vec3(.004,.055,.10),dp)*(.75+h*.6);c+=vec3(.12,.75,.62)*cs*.28*(1.-dp*.45);c+=vec3(.55,.8,.95)*f*.5+vec3(.8,.85,.8)*s;${K.o.enemy ? 'c=vec3(dot(c,vec3(.5))*1.25,c.g*.28,c.b*.32);' : ''}float ed=exp(-pw(abs(r-.965)*36.,2.)),fo=smoothstep(.78,.97,r)*smoothstep(.35,.75,texture2D(tN,q*1.7+uT*.03).a);c+=c1*(ed*.9+exp(-(1.-r)*9.)*.3)+c2*ed*.6+vec3(.7,.95,.9)*fo*.2;put(c,.95*(1.-smoothstep(.99,1.,r)*.4),1.);}`), null, 2);
    // 연잎
    const A = [], B = []; for (let i = 0; i < K.n(7, 4); i++) { const a = i * 2.4 + 0.4, d = r * (0.3 + 0.45 * R()); A.push(Math.cos(a) * d, Math.sin(a) * d, r * (0.1 + 0.07 * R()), R()); B.push(0.1 + i * 0.05, 0, 0, 0); }
    K.add(new THREE.LatheGeometry([[0.001, 0.04], [0.5, 0], [0.92, 0.03], [1, 0.1]].map((v) => new THREE.Vector2(...v)), K.low ? 12 : 18, 0.3, 5.7), K.mat(IN + `attribute vec4 iA,iB;varying vec3 vN,vV,vO;void main(){float t=max(uT-iB.x,0.),g=(1.-exp(-t*9.)*cos(t*12.))*step(.001,t)*(1.-smoothstep(uL-.5,uL-.1,uT));vO=position;mat3 R=rotAx(vec3(0.,1.,0.),iA.w*6.28+sin(uT*.6+iA.w*9.)*.2);vec2 w=vec2(sin(uT*1.7+iA.x*2.),cos(uT*1.4+iA.y*2.))*.05;vN=normalMatrix*(R*normalize(vec3(-position.x*.15+w.x,1.,-position.z*.15+w.y)));vec4 m=modelViewMatrix*vec4(R*position*iA.z*g+vec3(iA.x,.12+sin(length(iA.xy)*3.4-uT*3.)*.035,iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){float r=length(vO.xz),a=atan(vO.x,vO.z);float n=texture2D(tN,vO.xz*.7).a;float ve=(1.-smoothstep(.0,.09,abs(fract(a*1.6)-.5)*r))*(1.-r*.6);vec3 b=mix(vec3(.05,.30,.05),vec3(.16,.52,.10),r*.7+n*.4);b=mix(b,vec3(.38,.68,.24),ve*.7);b=mix(b,vec3(.42,.30,.14),smoothstep(.93,1.,r)*.7);gl_FragColor=vec4(tm(shade(vN,vV,b,30.,.5)),1.);}`, { solid: true }), { iA: A, iB: B }, 4);
    // 부들
    const E = [], F = []; for (let i = 0; i < K.n(12, 6); i++) { const a = Math.floor(i / 4) * 2.1 + (i % 4) * 0.13 + 0.8, d = r * (0.9 - 0.05 * (i % 3)); E.push(Math.cos(a) * d, Math.sin(a) * d, 0.95 + R() * 0.65, R()); F.push(0.15 + i * 0.03, 0, 0, 0); }
    K.add(new THREE.LatheGeometry([[0.13, 0], [0.09, 0.55], [0.33, 0.6], [0.35, 0.86], [0.07, 0.9], [0.001, 1]].map((v) => new THREE.Vector2(...v)), 7), K.mat(`attribute vec4 iA,iB;varying float vY;varying vec3 vN,vV;void main(){float t=max(uT-iB.x,0.),g=(1.-exp(-t*8.)*cos(t*11.))*(1.-smoothstep(uL-.5,uL-.1,uT));vY=position.y;vN=normalMatrix*normal;vec3 p=vec3(position.x*.24,position.y*iA.z*g,position.z*.24);p.x+=sin(uT*1.6+iA.w*7.)*.12*position.y*position.y;vec4 m=modelViewMatrix*vec4(p+vec3(iA.x,.04,iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vY;varying vec3 vN,vV;void main(){vec3 b=vY>.57&&vY<.89?vec3(.30,.13,.05):vec3(.16,.42,.10)*(.5+vY);gl_FragColor=vec4(tm(shade(vN,vV,b,18.,.2)),1.);}`, { solid: true }), { iA: E, iB: F }, 4);
    // 안개, 거품 빛, 물 위를 튀는 번개
    const Z = []; for (let i = 0; i < K.n(5, 3); i++) Z.push(R(), R(), i, i % 2);
    ribbon(K, Z, K.n(16, 10), IN + `vec3 P(float u,vec4 A,float st){float s=floor(st/4.)+A.z*13.,a=hh(s)*6.283,b=a+.8+hh(s+3.);vec3 p=mix(vec3(cos(a),0.,sin(a)),vec3(cos(b),0.,sin(b))*.6,u)*uR*(.35+.45*hh(s+7.));p.y=.15+sin(u*3.14159)*.4;return p+jit(u,A.x,st,6.)*.34;}`, `.14*gk()*step(.4,hh(floor(st/4.)+iA.z*5.))`, { a: C.cyan, b: C.cyan });
    const X = []; for (let i = 0; i < K.n(16, 8); i++) { const a = R() * 6.283, d = r * 0.72 * Math.sqrt(R()); X.push({ k: 'smoke', p: pol(a, d, 0.35), d: [0.3 * (R() - 0.5), 0.35, 0.3 * (R() - 0.5)], s: [r * 0.17, r * 0.25], t: R() * 3, l: 2.2 + R() }); }
    for (let i = 0; i < K.n(26, 12); i++) X.push({ k: i % 3 ? 'spark' : 'glow', p: pol(R() * 6.283, r * 0.9 * Math.sqrt(R()), 0.1), d: [0, 0.9 + 0.7 * R(), 0], s: i % 3 ? 0.024 : 0.13, t: R() * 3, l: 1.3 + R(), b: i % 2 });
    const bm = bills(K, X, { loop: 1, g: 0, push: 0.1, smoke: [0.42, 0.62, 0.64] }); bm.material.fragmentShader = bm.material.fragmentShader.replace('.62*(1.-k*.55)', '.2*(1.-k*.55)*smoothstep(.2,.8,uT)*(1.-smoothstep(uL-.6,uL-.1,uT))');
    return K.end(false);
  },
  froggy_dash: (THREE, opt) => {
    const K = kit(THREE, opt, { len: 3.4, w: 1.1, life: 0.28, seed: 6 }, C.cyan, C.violet), { len, w, life: L } = K.o, H = w / 2, R = K.rnd, X = [], A = [], HD = `float hd(){return ez(uP*1.7);}float tl(){return smoothstep(.3,1.,uP);}`;
    floor(K, H, len / 2, `float z=(q.y+1.)*.5,h=ez(uP*1.7),t=smoothstep(.3,1.,uP);float n=texture2D(tN,vec2(q.x*.3,z-uT*3.)).a;float e=exp(-(1.-abs(q.x))*14.)+exp(-(1.-z)*${(len * 8).toFixed(1)});col=c0+c1*(.4+n)+c2*e*.6;al=smoothstep(h+.02,h-.04,z)*smoothstep(t-.02,t+.1,z)*(1.-smoothstep(.75,1.,uP))*(e*.9+.45*n+.12);oc=.55;`, { square: true }).position.z = len / 2;
    K.add(grid(THREE, K.n(30, 18), K.n(20, 12)), K.mat(HD + `varying float vU,vA;varying vec3 vN,vV;void main(){float u=position.x,a=position.y*6.28318;vU=u;vA=position.y;float r=${H.toFixed(3)}*(.28+.7*u)*sqrt(max(1.-pw(u,9.),0.));r*=.92+.08*sin(a*4.+u*9.-uT*40.);vN=normalMatrix*vec3(cos(a),sin(a),-.3);vec4 m=modelViewMatrix*vec4(cos(a)*r,.8+sin(a)*r*1.1,mix(tl(),hd(),u)*${len.toFixed(3)},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vU,vA;varying vec3 vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(vA*2.+vU*.6,vU*.7-uT*3.4)).a,m=texture2D(tN,vec2(vA*3.-vU,vU*.4-uT*5.)).g;float s=smoothstep(.4,.82,n*.6+m*.5),h=pw(vU,9.);float o=pw(vU,1.1)*(1.-smoothstep(.72,1.,uP));put(c0+c1*(s*.9+f*.55)+c2*(pw(s,2.5)*.45+h*.5),(s*.85+pw(f,2.)*.7+h)*o,.6);}`), null, 7);
    for (let i = 0; i < K.n(7, 4); i++) A.push(R(), i / 7, 0, i % 3 === 0 ? 1 : 0);
    ribbon(K, A, K.n(24, 14), HD + `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*5.-uT*14.;float r=${(H * 0.9).toFixed(3)};return vec3(cos(a)*r,.8+sin(a)*r*1.1,mix(tl(),hd(),u)*${(len * 0.97).toFixed(3)})+jit(u,A.x,st,10.)*vec3(.1,.28,.05);}`, `.11*(1.-smoothstep(.8,1.,uP))`);
    X.push({ k: 'star', p: [0, 0.85, len * 0.87], s: [0.3, 0.45], t: L * 0.35, l: L * 0.6 }, { k: 'glow', p: [0, 0.8, len * 0.8], s: [0.5, 0.6], t: L * 0.2, l: L * 0.7 });
    for (let i = 0; i < K.n(30); i++) { const z = len * 0.85 * R(); X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.7, 0.4 + 0.8 * R(), z], d: [(R() - 0.5) * w * 0.25, 0.3 * R(), (len - z) * 0.7], s: 0.028, t: (z / len) * L * 0.4, l: L * 0.55, b: i % 4 === 0 }); }
    for (let i = 0; i < K.n(10); i++) { const z = 0.3 + len * 0.8 * (i / 10); X.push({ k: 'flame', p: [0, 0.6, z], d: [(R() - 0.5) * 0.4, 0.3, 0], s: [0.34, 0.12], t: (z / len) * L * 0.4, l: L * 0.5, b: i % 4 === 0 }); }
    bills(K, X, { g: 1 });
    return K.end(false);
  },
};
