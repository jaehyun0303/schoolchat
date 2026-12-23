// 붉은 염력 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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
// 부채꼴 검기: 안쪽으로 결이 흐르고 끝이 타들어 간다. 바깥 끝 = r
function arcBlade(K, { r, w, h, span, a, lag = 0, tilt = 0.4, order = 7, dir = 1 }) {
  return K.add(grid(K.THREE, K.n(44, 24), K.n(7, 5), 2), K.mat(`varying float vU,vW,vF;void main(){float u=position.x,v=position.y*1.12-.12,s=position.z*2.-1.;vU=u;vW=v;float a=(u-.5)*${span.toFixed(4)}*${dir.toFixed(1)},tp=pw(sin(3.14159*pw(u,.8)),.75);float R=${(r * 0.975).toFixed(4)}-(v<0.?v*${(r * 0.21).toFixed(4)}:v*${w.toFixed(4)}*tp);float y=${h.toFixed(3)}+s*${(w * 0.13).toFixed(4)}*tp*sin(3.14159*max(v,0.))+(u-.5)*${tilt.toFixed(3)};vec4 m=modelViewMatrix*vec4(-sin(a)*R,y,cos(a)*R,1.);vF=s;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vW,vF;void main(){float hd=ez(uP*2.)*1.1-${lag.toFixed(3)},d=hd-vU;if(d<0.)discard;float v=max(vW,0.);float n1=texture2D(tN,vec2(vU*1.1-uT*1.6,v*.9+vF*.1)).a,n2=texture2D(tN,vec2(vU*1.5-uT*.9,v*.4+.3)).r,n3=texture2D(tN,vec2(vU*.7-uT*2.6,v*1.9+n2*.12)).g;float st=smoothstep(.4,.82,n1*.6+n3*.5);
 float fd=smoothstep(.38,1.,uP),er=mix(-.35,1.25,fd)+d*.25,al=smoothstep(er,er+.18,n2*.62+(1.-v)*.42+n1*.12),rim=smoothstep(er+.26,er+.06,n2*.62+(1.-v)*.42+n1*.12)*al*step(.01,fd);float ends=smoothstep(0.,.06,vU)*smoothstep(1.,.94,vU);
 if(vW<0.){float g=exp(vW*26.);put(c1*1.2+c2*g,g*.75*al*ends,.4);return;}float e=exp(-v*24.),b=pw(1.-v,1.3),wi=smoothstep(1.,.45,v+(n1-.5)*.9);float hdg=exp(-pw(d*16.,2.));
 put(c0*(1.+b)+c1*(st*b*1.25+rim*1.2)+c2*(e*1.4+st*st*exp(-v*7.)*.8+rim*.4+hdg),(b*wi*.95+e+st*b*.4+hdg*.6)*al*ends,.82);}`, { a }), null, order);
}

// 붉은 염력: 진홍 + 장밋빛 빨강
const A = [[0.13, 0.001, 0.006], [1.55, 0.008, 0.028], [2.7, 0.24, 0.15]], B = [[0.12, 0.001, 0.02], [1.45, 0.01, 0.11], [2.7, 0.26, 0.3]];
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// 비단처럼 흐르는 염력 띠. env = 진하기 (GLSL, q.x = 띠를 따라 0~1)
function silk(K, inst, seg, path, width, env = 'sin(3.14159*q.x)', { u, order = 12 } = {}) {
  const rb = ribbon(K, inst, seg, path, width, { u, order, frag: `float n=texture2D(tN,vec2(q.x*.55-uT*.9+vI*3.,q.y*.2+vI)).a,m=texture2D(tN,vec2(q.x*.8-uT*1.4,q.y*.28+vI*1.7)).g;float s=exp(-pw(abs(n-.5)*15.,1.3))+.6*exp(-pw(abs(m-.5)*19.,1.3));float e=pw(1.-y*y,1.4)*(${env});put(c0*.8+a1*(.22+s*.95)+a2*s*s*.28,(.24+s*.75)*e,.5);` });
  if (u) rb.material.fragmentShader = Object.keys(u).map((k) => `uniform float ${k};`).join('') + rb.material.fragmentShader;
  return rb;
}
// 하얀 번쩍임을 줄인 입자
const bl = (K, X, o) => bills(K, X.map((e) => (e.k === 'star' ? { ...e, s: e.s.map((v) => v * 0.62) } : e)), o);
// 염력 막: 표면을 타고 흐르는 실타래. place = vec3 w(위치) 계산 GLSL, al = 진하기
function veil(K, place, al, { inst, det, order = 7, glow = 1, geo } = {}) {
  return K.add(geo || new K.THREE.IcosahedronGeometry(1, det ?? (K.low ? 4 : 6)), K.mat(`${inst ? 'attribute vec4 iA;' : ''}varying vec3 vO,vN,vV;void main(){vO=position;vec3 w;${place}vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(w,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vO,vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),la=asin(clamp(vO.y,-1.,1.)),lo=atan(vO.z,vO.x);float w=texture2D(tN,vO.xy*.4+uT*.06).r*.35;float n=texture2D(tN,vec2(lo*.4775+la*.7+uT*.16,la*.45-uT*.1+w)).a,m=texture2D(tN,vec2(lo*.955-la*.8-uT*.22,la*.6+uT*.13+w)).g;float s=exp(-pw(abs(n-.5)*22.,1.2))+.7*exp(-pw(abs(m-.5)*26.,1.2)),r=pw(f,2.6);put(c0*.7+c1*(r*1.1+s*.75)*${f3(glow)}+d1*s*f*.4+c2*(pw(f,6.)*.6+s*s*.16),(r*.75+s*(.22+f*.4)+.05)*(${al}),.55);}`), inst, order);
}
const RUNE = `float rn=exp(-pw(abs(r-.965)*58.,2.))+exp(-abs(r-.965)*18.)*.35*step(r,.985);`;
export const EFFECTS = {
  // ═════ 평타 ═════
  // 염력 구체 (+Z로 날아감)
  crimson_orb: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.36, y: 0.9, seed: 3 }, A, B), { r, y } = K.o, X = [], R = K.rnd;
    plasma(K, r * 0.62, { y, sp: 2.6 });
    silk(K, many(K.n(7, 4), (i) => [R(), i / 7, i < 3 ? 1 : 0, i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*8.;if(A.z>.5){float s=u*5.4;vec3 c=vec3(cos(s),sin(s),0.)*${f3(r)};c=rotAx(normalize(vec3(sin(A.y*20.),.7,cos(A.y*20.))),uT*6.+A.x*6.)*c;return c+vec3(0.,${f3(y)},0.);}a-=u*5.;float Q=${f3(r * 0.85)}*(1.-u*.35);return vec3(cos(a)*Q,${f3(y)}+sin(a)*Q,.1-u*${f3(r * 5.6)});}`, `(iA.z>.5?${f3(r * 0.3)}*sin(3.14159*u):${f3(r * 0.62)}*(1.-u*.7))`, 'smoothstep(0.,.12,q.x)*pw(1.-q.x,.8)');
    X.push({ k: 'glow', p: [0, y, 0], s: r * 2, t: 5e5, l: 1e6 });
    for (let i = 0; i < K.n(16, 7); i++) { const a = R() * 6.283; X.push({ k: i % 4 ? 'spark' : 'flame', p: [Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, 0], d: [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, -r * (2.5 + 3 * R())], s: i % 4 ? r * 0.075 : [r * 0.7, r * 0.3], t: R(), l: 0.26 + 0.2 * R(), b: i % 2 }); }
    bl(K, X, { loop: 1, g: 0, push: -0.35 });
    floor(K, r * 2, r * 2, `float f=1.-r;al=f*f*.75;col=c0+c1*.5*f;oc=.4;`);
    return K.end(true);
  },
  crimson_hit: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.95, y: 1, life: 0.4, seed: 7 }, A, B), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.8, h: 0.16, w: 0.55, y, seg: 36 });
    silk(K, many(K.n(9, 5), (i) => [R(), i / 9, R() - 0.35, i % 2]).flat(), K.n(14, 9), `vec3 P(float u,vec4 A,float st){float h=ez(uP*2.2),k=h*(1.-u*.75),a=A.y*6.28318+k*2.2;return vec3(cos(a)*k*${f3(r * 0.9)},${f3(y)}+A.z*k*1.1,sin(a)*k*${f3(r * 0.9)});}`, `.2*sin(3.14159*u)`, 'sin(3.14159*q.x)*(1.-smoothstep(.4,1.,uP))*1.3');
    X.push({ k: 'star', p: [0, y, 0], s: [r * 0.35, r * 0.8], l: L * 0.45 }, { k: 'glow', p: [0, y, 0], s: [r * 0.6, r], l: L * 0.8 });
    for (let i = 0; i < K.n(9, 5); i++) X.push({ k: 'fire', p: [0, y, 0], d: pol(R() * 6.283, r * 0.55, 0.35 * (R() - 0.3)), s: [0.14, 0.34], t: 0.02 * R(), l: L * (0.6 + 0.3 * R()), b: i % 2 });
    for (let i = 0; i < K.n(28, 13); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 0.9 * (R() - 0.35)), s: 0.026, t: 0.02 * R(), l: L * (0.5 + 0.45 * R()), b: i % 2 });
    bl(K, X, { g: 2.5, push: 1.4, smoke: [0.16, 0.03, 0.05] });
    return K.end(false);
  },
  // 도트 피해를 받는 동안 적에게 붙인다 (반복). 피해가 들어갈 때마다 pulse()
  crimson_dot: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.62, len: 1.9, seed: 11 }, A, B), { r, len: H } = K.o, X = [], R = K.rnd, uK = { value: -9 };
    silk(K, many(K.n(5, 3), (i) => [R(), i / 5, i % 2 ? 1 : -1, i % 2]).flat(), K.n(26, 15), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+A.z*(uT*3.6+u*4.4),Q=${f3(r * 0.92)}*(1.-.22*sin(3.14159*u))*(1.-.16*exp(-max(uT-uK,0.)*7.));return vec3(cos(a)*Q,.12+u*${f3(H)}+sin(uT*2.+A.x*7.)*.08,sin(a)*Q);}`, `.13*sin(3.14159*u)`, 'sin(3.14159*q.x)*(.75+1.1*exp(-max(uT-uK,0.)*6.))', { u: { uK } });
    floor(K, r * 1.3, r * 1.3, `float n=texture2D(tN,vec2(a*.4775+uT*.2,r*.5-uT*.35)).a,s=exp(-pw(abs(n-.5)*15.,1.3));col=c0+c1*(s+.3)+c2*s*s*.2;al=(s*.75+.25)*smoothstep(1.,.6,r)*smoothstep(.1,.5,r);oc=.5;`);
    for (let i = 0; i < K.n(14, 7); i++) { const a = R() * 6.283; X.push({ k: i % 3 ? 'spark' : 'flame', p: pol(a, r * 0.6, 0.3 + R()), d: pol(a + 0.9, r * 0.1, 0.8 + 0.5 * R()), s: i % 3 ? 0.024 : [0.2, 0.08], t: R(), l: 0.5 + 0.4 * R(), b: i % 2 }); }
    bl(K, X, { loop: 1, g: 0, push: 0.3 });
    let now = 0; const e = K.end(true), up = e.update; e.update = (t, d) => up((now = t), d); e.pulse = () => { uK.value = now; }; return e;
  },
  // 염력을 쓰는 동안 양손에 붙인다 (반복). 손 위치 = opt.x, y, z
  crimson_hands: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.3, x: 0.55, y: 1.05, z: 0.4, seed: 13 }, A, B), { r, x, y, z } = K.o, X = [], R = K.rnd;
    veil(K, `float s=${f3(r * 0.62)}*(1.+.1*sin(uT*9.+iA.x*2.));w=position*s+vec3(iA.x*${f3(x)},${f3(y)},${f3(z)});`, '1.2', { inst: { iA: [1, 0, 0, 0, -1, 0, 0, 0] }, det: 3, glow: 1.2 });
    silk(K, many(K.n(8, 4), (i) => [R(), i / 4, i % 2 ? 1 : -1, i % 4 > 1 ? 1 : 0]).flat(), K.n(18, 11), `vec3 P(float u,vec4 A,float st){float s=u*5.6;vec3 c=vec3(cos(s),sin(s)*.75,sin(s*2.+uT*3.)*.25)*${f3(r)}*(.85+.3*A.x);c=rotAx(normalize(vec3(sin(A.y*15.),.8,cos(A.y*11.))),A.z*uT*5.+A.x*9.)*c;return c+vec3(A.z*${f3(x)},${f3(y)},${f3(z)});}`, `${f3(r * 0.32)}*sin(3.14159*u)`);
    for (const s of [1, -1]) { X.push({ k: 'glow', p: [s * x, y, z], s: r * 1.6, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(9, 4); i++) X.push({ k: i % 3 ? 'spark' : 'flame', p: [s * x + (R() - 0.5) * r, y + (R() - 0.5) * r, z], d: [(R() - 0.5) * 0.3, 0.35 + 0.3 * R(), (R() - 0.5) * 0.3], s: i % 3 ? 0.02 : [r * 0.6, r * 0.25], t: R(), l: 0.4 + 0.3 * R(), b: i % 2 }); }
    bl(K, X, { loop: 1, g: 0, push: 0.1 });
    return K.end(true);
  },
  // ═════ 궁극기 ═════
  // 5초 동안 켜지는 정지 영역. 시전자에게 붙인다. 끝나는 순간 crimson_ult_release
  crimson_ult_field: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3, life: 5, seed: 17 }, A, B), { r, life: L } = K.o, X = [], R = K.rnd, G = `(ez(uT*2.6)*(1.-smoothstep(uL-.12,uL,uT)))`, HOT = `smoothstep(uL-1.,uL-.1,uT)`;
    floor(K, r, r, `float g=${G},h=${HOT};float n=texture2D(tN,vec2(a*.4775+r*.55+uT*.14,r*.5-uT*(.12+h*.5))).a,m=texture2D(tN,vec2(a*.955-r*.7-uT*.2,r*.7+uT*.1)).g;float s=exp(-pw(abs(n-.5)*26.,1.2))+.7*exp(-pw(abs(m-.5)*32.,1.2));${RUNE}float left=1.-uT/uL,ar=a/6.28318+.5;float tk=exp(-pw(abs(r-.89)*44.,2.))*smoothstep(left+.004,left-.004,ar);float w=exp(-pw(abs((r-ez(uT*1.6)*1.05)*20.),2.))*(1.-smoothstep(.2,.7,uT));col=vec3(.03,.001,.006)+c0*.5+c1*(s*(.4+r*.4)+rn+tk*1.1+w)*(1.+h*.6)+c2*(s*s*.12+rn*rn*.3+tk*.25+w*.3);al=max(clamp(rn+tk+w,0.,1.),(.42+s*.4)*(.5+r*.5))*smoothstep(1.,.985,r)*g;oc=.75;`);
    const g = new THREE.SphereGeometry(1, K.n(36, 22), K.n(14, 9), 0, 6.28319, 0, 1.5708);
    veil(K, `float g=${G};w=position*vec3(1.,.86,1.)*${f3(r * 0.985)}*g+vec3(0.,.03,0.);`, `.62*(1.+${HOT}*.7)*(1.-smoothstep(uL-.12,uL,uT))`, { geo: g });
    silk(K, many(K.n(7, 4), (i) => [R(), i / 7, i % 2 ? 1 : -1, i % 2]).flat(), K.n(34, 20), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+A.z*uT*(.9+A.x*.8+${HOT}*2.)+u*2.7*A.z,Q=${f3(r)}*(.42+.5*A.x)*${G};return vec3(cos(a)*Q,.35+A.x*1.1+sin(a*2.+uT*1.5+A.y*9.)*.28,sin(a)*Q);}`, `.24*sin(3.14159*u)*${G}`);
    for (let i = 0; i < K.n(40, 18); i++) X.push({ k: i % 6 ? 'spark' : 'flame', p: pol(R() * 6.283, r * 0.9 * Math.sqrt(R()), 0.05), d: [0, 0.7 + 0.8 * R(), 0], s: i % 6 ? 0.026 : [0.26, 0.1], t: 0.3 + R() * (L - 1.6), l: 0.8 + 0.5 * R(), b: i % 2 });
    X.push({ k: 'star', p: [0, 1.1, 0], s: [0.5, 1.4], l: 0.4 }, { k: 'glow', p: [0, 1, 0], s: [1, 2.2], l: 0.7 });
    bl(K, X, { g: 0, push: 0.4 });
    return K.end(false);
  },
  // 붙잡은 공격들을 감싸는 염력. 최대 n개를 그리기 3번으로 처리한다. scene 원점에 하나만 두고 계속 쓴다
  //   i = add(위치, 크기): 멈춘 순간 / set(i, 위치): 움직일 때 / launch(i): 반사 시작 / remove(i): 맞거나 사라질 때
  crimson_ult_catch: (THREE, opt) => {
    const K = kit(THREE, opt, { n: opt && opt.low ? 14 : 24, seed: 19 }, A, B), n = Math.min(32, K.o.n), Z = () => many(n, () => new THREE.Vector4(0, 0, 0, 0)), P = Z(), D = Z(), T = many(n, () => new THREE.Vector4(-1, 1e9, 1e9, 0)), R = K.rnd; let now = 0;
    const u = { uQ: { value: P }, uD: { value: D }, uS: { value: T } }, H = `uniform vec4 uQ[${n}],uD[${n}],uS[${n}];attribute vec4 iA;vec4 Qv,Dv,Sv;float on_,sz,la;void get(){int i=int(iA.x+.5);Qv=uQ[i];Dv=uD[i];Sv=uS[i];float t=uT-Sv.x;on_=step(0.,Sv.x)*step(uT,Sv.y+.16);sz=Qv.w*(1.+.9*exp(-t*11.))*(1.+.07*sin(uT*8.+iA.x*3.))*(1.+max(uT-Sv.y,0.)*5.);la=smoothstep(0.,.08,uT-Sv.z);}\n`, FA = `(1.-smoothstep(0.,.16,uT-Sv.y))`, OFF = `if(on_<.5){gl_Position=vec4(2.,2.,2.,1.);return;}`;
    const ids = (m, f) => { const a = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) a.push(i, ...f(i, j)); return { iA: a }; };
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(H + `varying vec2 q;varying float vF,vL,vI;void main(){get();${OFF}q=position.xy*1.25;vF=${FA};vL=la;vI=iA.x*.37;vec4 m=modelViewMatrix*vec4(Qv.xyz,1.);m.xy+=q*sz*1.25;m.z+=sz*.4;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying float vF,vL,vI;void main(){float r=length(q),a=atan(q.y,q.x);if(r>1.25)discard;float n=texture2D(tN,vec2(a*.4775+r*.5-uT*.5+vI,r*.5+uT*.2)).a,m=texture2D(tN,vec2(a*.955-r*.6+uT*.6,r*.7+vI)).g;float s=exp(-pw(abs(n-.5)*22.,1.2))+.7*exp(-pw(abs(m-.5)*28.,1.2));float rg=exp(-pw(abs((r-.8+(n-.5)*.12)*9.),2.)),ha=exp(-max(r-.8,0.)*7.)*step(.8,r),in_=smoothstep(.95,.3,r);put(c0*.5+c1*(rg*1.2+s*(in_*.55+rg)+ha*.5+vL*in_*.6)+c2*(rg*s*.35+vL*in_*in_*.4),(rg*.85+s*in_*.4+in_*.16+ha*.4+vL*in_*.4)*vF*smoothstep(1.25,1.05,r),.5);}`, { u }), ids(1, () => [0, 0, 0]), 11);
    K.add(grid(THREE, K.n(14, 9), 1), K.mat(H + `varying vec2 q;varying float vF,vI;vec3 PP(float u){float s=u*5.2+uT*(5.+iA.z*3.);vec3 c=vec3(cos(s),sin(s),0.)*sz*1.12;c=rotAx(normalize(vec3(sin(iA.y*9.+iA.x),.6,cos(iA.y*7.+iA.x*2.))),uT*2.+iA.z*6.)*c;vec3 tl=vec3(cos(iA.y*6.28+u*7.-uT*18.),sin(iA.y*6.28+u*7.-uT*18.),0.)*sz*.55*(1.-u)-Dv.xyz*u*sz*6.;return Qv.xyz+mix(c,tl,la);}
void main(){get();${OFF}float u=position.x;q=vec2(u,position.y*2.-1.);vF=${FA};vI=iA.z;vec4 p=modelViewMatrix*vec4(PP(u),1.),n=modelViewMatrix*vec4(PP(u+.02),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*sz*.26*mix(sin(3.14159*u),1.-u,la);gl_Position=projectionMatrix*p;}`,
      `varying vec2 q;varying float vF,vI;void main(){float y=abs(q.y),n=texture2D(tN,vec2(q.x*.6-uT*1.1+vI*3.,q.y*.2+vI)).a,s=exp(-pw(abs(n-.5)*13.,1.3))+exp(-y*y*22.)*.7;put(c0*.6+mix(c1,d1,step(.5,vI))*(.25+s)+c2*s*s*.2,(.2+s*.7)*(1.-y*y)*vF,.45);}`, { u }), ids(2, (i, j) => [j / 2, R(), 0]), 12);
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(H + `varying vec2 q;varying float vF;void main(){get();${OFF}q=position.xy;float t=fract(uT*1.3+iA.z);vF=(1.-t)*${FA};float a=iA.y*6.28318+uT*1.5;vec3 c=Qv.xyz+vec3(cos(a),(iA.w-.5)*1.4,sin(a))*sz*mix(1.7,.7,t)*(1.-la)-Dv.xyz*la*t*sz*7.+la*vec3(cos(a),sin(a),0.)*sz*.5;vec4 m=modelViewMatrix*vec4(c,1.);m.xy+=q*.055;m.z+=.05;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying float vF;void main(){float r=length(q);put(c1*1.2+c2*exp(-r*r*14.),(exp(-r*r*9.)+exp(-r*r*3.)*.3)*(1.-smoothstep(.7,1.,r))*vF,.4);}`, { u }), ids(K.n(4, 2), () => [R(), R(), R()]), 13);
    const e = K.end(true), up = e.update; e.update = (t, d) => up((now = t), d);
    e.add = (p, s = 0.4) => { const i = T.findIndex((v) => v.x < 0 || now > v.y + 0.16); if (i < 0) return -1; P[i].set(p.x, p.y, p.z, s); D[i].set(0, 0, 1, 0); T[i].set(now, 1e9, 1e9, 0); return i; };
    e.set = (i, p) => { if (!T[i]) return; const q = P[i], x = p.x - q.x, y = p.y - q.y, z = p.z - q.z, l = Math.hypot(x, y, z); if (l > 1e-4) D[i].set(x / l, y / l, z / l, 0); q.x = p.x; q.y = p.y; q.z = p.z; };
    e.launch = (i) => { if (T[i]) T[i].z = now; }; e.remove = (i) => { if (T[i]) T[i].y = now; }; e.count = n; return e;
  },
  // 5초가 끝나고 전부 되돌려 보내는 순간
  crimson_ult_release: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3.4, life: 0.75, seed: 23 }, A, B), { r, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float k=ez(uP*2.2),f=1.-smoothstep(.4,1.,uP),x=r/max(k,.02);float n=texture2D(tN,vec2(a*.955,r*.35-uT*1.2)).a,s=exp(-pw(abs(n-.5)*24.,1.2));float e=exp(-pw(abs((x-.95)*24.),2.))+exp(-abs(x-.95)*7.)*.25;col=c0*.7+c1*(e*1.1+s*.8)+c2*(e*e*.4+s*s*.15);al=(e+(.22+s*.6)*x*x)*step(x,1.)*f;oc=.55;`);
    ring(K, r, { life: L * 0.7, h: 0.9, w: r * 0.45 }); ring(K, r * 0.9, { t0: L * 0.14, life: L * 0.75, h: 0.5, w: r * 0.3, y: 0.7, a: B });
    silk(K, many(K.n(12, 7), (i) => [R(), i / 12, R(), i % 2]).flat(), K.n(18, 11), `vec3 P(float u,vec4 A,float st){float h=ez(uP*1.9),k=h*(1.-u*.6),a=A.y*6.28318+k*1.1;return vec3(cos(a)*k*${f3(r * 0.94)},.5+A.z*1.2+k*.4,sin(a)*k*${f3(r * 0.94)});}`, `.34*sin(3.14159*u)`, 'sin(3.14159*q.x)*(1.-smoothstep(.45,1.,uP))*1.3');
    X.push({ k: 'star', p: [0, 1.1, 0], s: [0.8, 2], l: L * 0.45 }, { k: 'glow', p: [0, 1, 0], s: [1.2, 2.6], l: L * 0.8 });
    for (let i = 0; i < K.n(16, 8); i++) { const a = R() * 6.283; X.push({ k: 'fire', p: [0, 0.7, 0], d: pol(a, r * (0.5 + 0.25 * R()), 0.4 * R()), s: [0.3, 0.6], t: 0.03 * R(), l: L * (0.55 + 0.3 * R()), b: i % 2 }); }
    for (let i = 0; i < K.n(60, 28); i++) X.push({ k: 'spark', p: [0, 0.9, 0], d: pol(R() * 6.283, r * (0.5 + 0.42 * R()), 1.2 * R() - 0.3), s: 0.036, t: 0.03 * R(), l: L * (0.5 + 0.4 * R()), b: i % 2 });
    bl(K, X, { g: 1.2, push: 0.8, smoke: [0.16, 0.03, 0.05] });
    return K.end(false);
  },
  // ═════ 가젯 ═════
  // 주위 적을 밀쳐낸다
  crimson_g1_push: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2.6, life: 0.5, seed: 29 }, A, B), { r, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float k=ez(uP*2.3),f=1.-smoothstep(.45,1.,uP),x=r/max(k,.02);float n=texture2D(tN,vec2(a*.4775+r*.6,r*.6-uT*1.4)).a,s=exp(-pw(abs(n-.5)*24.,1.2));${RUNE}float e=exp(-pw(abs((x-.94)*22.),2.))+exp(-abs(x-.94)*7.)*.25;col=c0+c1*(e*1.2+s*.8+rn*.8)+c2*(e*.3+s*s*.15);al=max((e+(.2+s*.55)*x*x)*step(x,1.),rn*.7)*f;oc=.55;`);
    const g = new THREE.SphereGeometry(1, K.n(36, 22), K.n(12, 8), 0, 6.28319, 0, 1.5708);
    veil(K, `w=position*vec3(1.,.7,1.)*${f3(r * 0.97)}*ez(uP*2.1)+vec3(0.,.03,0.);`, '1.25*(1.-smoothstep(.25,.85,uP))', { geo: g, glow: 1.2 });
    ring(K, r, { life: L * 0.85, h: 0.5, w: r * 0.4, a: B });
    debris(K, rockGeo(THREE), fling(K, K.n(16, 8), r * 0.95, { v: 3.6, s: 0.1, life: L, min: 0.6, hot: 0.4 }), { y: 0.15, g: 15, base: [0.16, 0.13, 0.14], start: 0.15 });
    X.push({ k: 'star', p: [0, 1, 0], s: [0.5, 1.2], l: L * 0.5 });
    for (let i = 0; i < K.n(18, 9); i++) { const a = R() * 6.283; X.push({ k: i % 2 ? 'smoke' : 'fire', p: pol(a, 0.3, 0.25), d: pol(a, r * 0.72, 0.15), s: [0.22, 0.46], t: 0.02 * R(), l: L * (0.6 + 0.35 * R()), b: i % 4 === 0 }); }
    for (let i = 0; i < K.n(40, 18); i++) X.push({ k: 'spark', p: [0, 0.8, 0], d: pol(R() * 6.283, r * (0.55 + 0.38 * R()), 0.6 * R() - 0.3), s: 0.03, l: L * (0.55 + 0.4 * R()), b: i % 2 });
    bl(K, X, { g: 1, smoke: [0.3, 0.2, 0.22] });
    return K.end(false);
  },
  // 적 한 명을 들어 올렸다가 내려찍는다. 적 발밑에 놓고, 적의 높이는 매 프레임 height(t)로. 내려찍는 순간 = 0.95초
  crimson_g1_lift: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.5, len: 2.3, life: 1.6, seed: 31 }, A, B), { r, len: H, life: L } = K.o, X = [], R = K.rnd, T1 = 0.95, HT = `float hy(){return uT<.38?ez(uT/.38)*${f3(H)}:uT<.82?${f3(H)}+sin((uT-.38)*16.)*.06:max(${f3(H)}*(1.-pw((uT-.82)/${f3(T1 - 0.82)},2.)),0.);}`, HOLD = `smoothstep(0.,.08,uT)*(1.-smoothstep(${f3(T1 - 0.02)},${f3(T1 + 0.08)},uT))`;
    floor(K, r, r, `float hb=${HOLD},q1=clamp((uT-${f3(T1)})/${f3(L - T1)},0.,1.),im=step(${f3(T1)},uT);float n=texture2D(tN,q*.55+.2).r,m=texture2D(tN,q*.95).a,sw=texture2D(tN,vec2(a*.4775+r*.7+uT*.5,r*.5-uT*.5)).a;float s=exp(-pw(abs(sw-.5)*24.,1.2));float cr=(1.-smoothstep(.0,.05,abs(m-.5+(n-.5)*.4)))*smoothstep(1.,.3,r+(n-.5)*.4),bd=1.-smoothstep(.4,.95,r+(n-.5)*.5);float ri=exp(-pw(abs((r-.62)*14.),2.));vec3 k1=c0+c1*(s*.9+ri)+c2*s*s*.2,k2=vec3(.03,.008,.012)+c1*cr*1.5*pw(1.-q1,1.4)+c2*cr*pw(1.-q1,4.)*.8;col=mix(k1,k2,im);al=mix((ri*.8+(.25+s*.6)*smoothstep(.72,.4,r))*hb,bd*.85*(1.-smoothstep(.5,1.,q1)),im);oc=mix(.5,.9,im);`);
    veil(K, HT.replace('float hy(){return', 'float h_=').replace(/;}$/, ';') + `float gr=1.+.8*exp(-uT*12.);float st=smoothstep(.82,${f3(T1)},uT);w=position*vec3(.72*(1.-st*.15),1.22*(1.+st*.35),.72*(1.-st*.15))*gr+vec3(0.,h_+1.,0.);`, HOLD + '*1.15', { glow: 1.15 });
    silk(K, many(K.n(7, 4), (i) => [R(), i / 7, i % 2 ? 1 : -1, i % 2]).flat(), K.n(24, 14), HT + `vec3 P(float u,vec4 A,float st){float h=hy()+1.9,a=A.y*6.28318+A.z*(uT*7.+u*4.5),Q=mix(.75,.62,u)+.12*sin(u*9.+uT*4.);return vec3(cos(a)*Q,.05+u*h,sin(a)*Q);}`, `.17*sin(3.14159*u)*(${HOLD})`);
    ring(K, r, { t0: T1, life: 0.42, h: 0.5, w: r * 0.55 });
    debris(K, rockGeo(THREE), fling(K, K.n(15, 8), r * 0.95, { v: 6, s: 0.12, t0: T1, life: 0.6, min: 0.35, hot: 0.6 }), { y: 0.1, g: 19, base: [0.16, 0.13, 0.14] });
    for (let i = 0; i < K.n(20, 9); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, 0.7 * R(), 0.05), d: pol(a, 0.1, H * (0.7 + 0.4 * R())), s: 0.028, t: 0.4 * R(), l: 0.5, b: i % 2 }); }
    X.push(...boom(K, r, 0.62, { n: 13, core: 7, sparks: 40, t0: T1, b: 0.4, y: 0.12, hi: 0.8 }).map((e) => (e.k === 'star' ? { ...e, s: e.s.map((v) => v * 0.7) } : e)));
    bl(K, X, { g: 2.5, smoke: [0.24, 0.17, 0.19] });
    const e = K.end(false); e.height = (t) => (t < 0.38 ? (1 - Math.pow(1 - t / 0.38, 3)) * H : t < 0.82 ? H + Math.sin((t - 0.38) * 16) * 0.06 : t < T1 ? H * (1 - Math.pow((t - 0.82) / (T1 - 0.82), 2)) : 0); e.slam = T1; return e;
  },
  // ═════ 스타파워: 10초마다 보호막 ═════
  crimson_shield_on: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.05, y: 0.98, life: 0.6, seed: 37 }, A, B), { r, y, life: L } = K.o, X = [], R = K.rnd;
    silk(K, many(K.n(8, 5), (i) => [R(), i / 8, i % 2 ? 1 : -1, i % 2]).flat(), K.n(22, 13), `vec3 P(float u,vec4 A,float st){float k=ez(uP*1.5),a=A.y*6.28318+A.z*(k*5.+u*2.6),l=(A.x-.5)*2.2,Q=${f3(r)}*mix(2.1,1.,k)*cos(l*.7);return vec3(cos(a)*Q,${f3(y)}+sin(l*.7)*${f3(r)}*mix(1.5,1.,k),sin(a)*Q);}`, `.2*sin(3.14159*u)`, 'sin(3.14159*q.x)*smoothstep(0.,.15,uP)*(1.-smoothstep(.6,1.,uP))*1.2');
    veil(K, `w=position*${f3(r)}*(1.+.35*pw(1.-uP,3.))+vec3(0.,${f3(y)},0.);`, 'smoothstep(.15,.5,uP)*(1.+1.2*exp(-pw(abs((uP-.55)*7.),2.)))');
    ring(K, r * 1.3, { t0: L * 0.35, life: L * 0.6, h: 0.12, w: 0.4, seg: 36, a: B });
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1], t: L * 0.38, l: L * 0.4 });
    for (let i = 0; i < K.n(26, 12); i++) { const a = R() * 6.283, h = (R() - 0.5) * 1.8, d = r * 1.6; X.push({ k: 'spark', p: [Math.cos(a) * d, y + h, Math.sin(a) * d], d: [-Math.cos(a) * d * 0.55, -h * 0.5, -Math.sin(a) * d * 0.55], s: 0.028, t: L * 0.2 * R(), l: L * 0.55, b: i % 2 }); }
    bl(K, X, { g: 0, push: 0.9 });
    return K.end(false);
  },
  // 보호막이 남아 있는 동안 (반복). 맞을 때 hit(), 남은 비율은 setAmount(0~1)
  crimson_shield: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.05, y: 0.98, seed: 41 }, A, B), { r, y } = K.o, X = [], R = K.rnd, uK = { value: -9 }, uM = { value: 1 }; let now = 0;
    const v = veil(K, `float k=exp(-max(uT-uK,0.)*8.);w=position*${f3(r)}*(1.+.05*k+.012*sin(uT*4.))+vec3(0.,${f3(y)},0.);`, '(.35+.5*uM)*(1.+1.6*exp(-max(uT-uK,0.)*7.))');
    v.material.uniforms.uK = uK; v.material.uniforms.uM = uM; v.material.vertexShader = 'uniform float uK;' + v.material.vertexShader; v.material.fragmentShader = 'uniform float uK,uM;' + v.material.fragmentShader;
    silk(K, many(K.n(4, 2), (i) => [R(), i / 4, i % 2 ? 1 : -1, i % 2]).flat(), K.n(28, 16), `vec3 P(float u,vec4 A,float st){float s=u*5.4+A.z*uT*2.2;vec3 c=vec3(cos(s),0.,sin(s))*${f3(r * 1.02)};c=rotAx(normalize(vec3(sin(A.y*12.),.15,cos(A.y*12.))),.55+A.y*.6)*c;return c+vec3(0.,${f3(y)},0.);}`, `.09*sin(3.14159*u)`);
    floor(K, r * 1.05, r * 1.05, `float n=texture2D(tN,vec2(a*.4775+uT*.15,r*.5-uT*.2)).a;${RUNE}col=c0+c1*(.4+n)+c2*rn*.3;al=rn*.7+pw(r,3.)*step(r,.97)*.3*n;oc=.45;`);
    for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, r * 0.98, 0.1), d: pol(a + 1.3, -r * 0.35, 1.5 + 0.4 * R()), s: 0.022, t: R() * 2, l: 0.8 + 0.6 * R(), b: i % 2 }); }
    bl(K, X, { loop: 1, g: 0, push: 0 });
    const e = K.end(true), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = () => { uK.value = now; }; e.setAmount = (m) => { uM.value = Math.max(0, Math.min(1, m)); }; return e;
  },
  crimson_shield_break: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.5, y: 0.98, life: 0.5, seed: 43 }, A, B), { r, y, life: L } = K.o, X = [], R = K.rnd, q = 0.95;
    const g = new THREE.TetrahedronGeometry(1, 0); g.scale(1, 0.25, 1);
    K.add(g, K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;varying float vQ;void main(){float e=1.-pw(1.-uP,2.4);vQ=uP;vec3 c=iA.xyz*mix(${f3(q)},${f3(r * 0.97)},e);c.y=c.y*.75+${f3(y)}-uP*uP*.9;c.y=max(c.y,.06);mat3 M=rotAx(normalize(iB.xyz+.01),iB.w*6.28+uT*9.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*position*iA.w*(1.-smoothstep(.6,1.,uP)),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV;varying float vQ;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),1.6);gl_FragColor=vec4(tm(shade(n,vV,vec3(.35,.01,.03),70.,1.6)+c1*(.35+f)+c2*f*.35*(1.-vQ)),1.);}`, { solid: true }), (() => { const a = [], b = []; for (let i = 0; i < K.n(34, 18); i++) { const t = R() * 6.283, z = R() * 1.7 - 0.7, s = Math.sqrt(Math.max(0, 1 - z * z)); a.push(Math.cos(t) * s, z, Math.sin(t) * s, 0.08 + 0.1 * R()); b.push(R() - 0.5, R() - 0.5, R() - 0.5, R()); } return { iA: a, iB: b }; })(), 5);
    ring(K, r, { life: L * 0.8, h: 0.15, w: 0.5, y: 0.6, seg: 40 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.1], l: L * 0.4 });
    for (let i = 0; i < K.n(10, 5); i++) X.push({ k: 'fire', p: [0, y, 0], d: pol(R() * 6.283, r * 0.6, 0.5 * (R() - 0.4)), s: [0.3, 0.42], l: L * (0.5 + 0.3 * R()), b: i % 2 });
    for (let i = 0; i < K.n(34, 16); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.5 + 0.45 * R()), 1.2 * (R() - 0.4)), s: 0.028, l: L * (0.5 + 0.45 * R()), b: i % 2 });
    bl(K, X, { g: 2, push: 0.8, smoke: [0.16, 0.03, 0.05] });
    return K.end(false);
  },
};
