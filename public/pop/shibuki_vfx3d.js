// 보랏빛 죽순과 유부초밥 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

const BAM = [[0.13, 0.03, 0.34], [0.36, 0.14, 0.74]]; // 보랏빛 대나무
const LEAF = [0.12, 0.42, 0.06], LEAF2 = [0.3, 0.1, 0.62];
const lathe = (T, p, s) => new T.LatheGeometry(p.map((v) => new T.Vector2(...v)), s);
// ── 유부초밥 모델: 튀긴 유부 주머니 + 위로 봉긋한 밥. iA = 위치, 크기 / iB = 회전속도, 위상, 베어 문 정도, 시작
const INARI_V = `varying vec3 vN,vV,vO;varying float vRice;
vec3 shp(vec3 n){float e=.62;vec3 p=vec3(sign(n.x)*pw(abs(n.x),e)*.66,sign(n.y)*pw(abs(n.y),.78)*.5,sign(n.z)*pw(abs(n.z),e));float t=smoothstep(.12,.34,p.y);float ri=t*(1.-smoothstep(.62,.95,length(p.xz/vec2(.66,1.))));p.y+=ri*.12-t*.04;p.xz*=1.+.06*smoothstep(.05,.25,p.y)*(1.-smoothstep(.3,.45,p.y))-.05*t;return p;}`;
const INARI_F = `varying vec3 vN,vV,vO;uniform float uBite;void main(){vec3 o=vO;float b1=length(o-vec3(.0,.25,1.15))-.62*step(.5,uBite),b2=length(o-vec3(.35,.2,.25))-.72*step(1.5,uBite),b3=length(o-vec3(-.2,.1,-.55))-1.1*step(2.5,uBite);float bt=min(b1,min(b2,b3));if(bt<0.)discard;
 vec3 n=normalize(vN);float top=smoothstep(.24,.33,o.y)*(1.-smoothstep(.70,.80,length(o.xz/vec2(.66,1.))));float w=texture2D(tN,o.xz*.55+o.y*.4).r,g=texture2D(tN,vec2(atan(o.x,o.z)*.6,o.y*.7)).a;
 vec2 rc=o.xz*vec2(9.,6.)+w*1.2;rc.x+=floor(rc.y)*.5;vec2 cf=fract(rc)-.5;float gr=1.-smoothstep(.12,.5,length(cf*vec2(1.,.75)));vec3 rice=vec3(.76,.74,.67)*(.62+.42*gr);vec3 tofu=mix(vec3(.30,.095,.012),vec3(.70,.28,.05),smoothstep(.2,.8,w*.6+g*.5));tofu*=.8+.35*smoothstep(-.5,.3,o.y);
 float inside=smoothstep(.09,.02,bt)*step(.5,uBite);vec3 b=mix(mix(tofu,rice,top),rice,inside);n=normalize(n+vec3(dFdx(gr),dFdy(gr),0.)*top*-.5+vec3(dFdx(g),dFdy(g),0.)*(1.-top)*-2.);vec3 c=shade(n,vV,b,mix(26.,60.,top),mix(.4,.12,top));float f=pw(1.-max(dot(n,normalize(vV)),0.),3.);c+=c1*f*.55;gl_FragColor=vec4(tm(c),1.);}`;
function inari(K, inst, body, { bite, detail } = {}) {
  const uBite = bite || { value: 0 };
  return K.add(new K.THREE.IcosahedronGeometry(1, detail ?? (K.low ? 4 : 7)), K.mat(INARI_V + `attribute vec4 iA,iB;void main(){vec3 n=normalize(position),p=shp(n);vec3 t1=normalize(cross(n,abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),t2=cross(n,t1);vec3 N=normalize(cross(shp(normalize(n+t1*.04))-p,shp(normalize(n+t2*.04))-p));if(dot(N,n)<0.)N=-N;vO=p;${body}}`, INARI_F, { solid: true, u: { uBite } }), inst, 4);
}
const FLY = (y) => `mat3 R=rotAx(vec3(1.,0.,0.),-.5+sin(uT*iB.x)*.22)*rotAx(vec3(0.,1.,0.),uT*iB.x+iB.y);vN=normalMatrix*(R*N);vec4 m=modelViewMatrix*vec4(R*p*iA.w+iA.xyz+vec3(0.,${y},0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;`;
// 날아가는 것 뒤에 남는 빛 꼬리 (+Z로 날 때)
function trail(K, r, y, len, n = 3) {
  const A = []; for (let i = 0; i < n; i++) A.push(i / n, i / n, 0, i % 2);
  ribbon(K, A, K.n(18, 10), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*9.-u*5.;float R=${(r * 0.75).toFixed(4)}*(1.-u*.6);return vec3(cos(a)*R,${y.toFixed(3)}+sin(a)*R,-u*${len.toFixed(3)});}`, `${(r * 0.42).toFixed(4)}*(1.-u)`, { frag: `float n=texture2D(tN,vec2(q.x*.8+uT*1.8,vI)).a;float c=exp(-y*y*28.),g=exp(-y*y*5.)*(1.-y);float e=pw(1.-q.x,1.3)*(.4+n);put(a1*1.15+a2*c*c*.55,(c+g*.55)*e,.4);` });
}
const flyBills = (K, r, y, len, extra = []) => { const X = [...extra], R = K.rnd; for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, -r * 0.4], d: [Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, -len * (0.8 + 0.5 * R())], s: r * 0.09, t: R(), l: 0.22 + 0.16 * R(), b: i % 2 }); } return X; };
const plusGeo = (T) => { const s = new T.Shape(), a = 0.33; [[a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a], [-a, 1]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }); g.translate(0, 0, -0.18); return g; };
function pluses(K, r, H, n, t0, span) {
  const A = [], B = []; for (let i = 0; i < n; i++) { A.push((i / n) * 6.283 + K.rnd(), r * (0.4 + 0.42 * K.rnd()), 0.1 + 0.07 * K.rnd(), t0 + (i / n) * span * 0.4); B.push(K.rnd(), 0, 0, 0); }
  K.add(plusGeo(K.THREE), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;varying float vQ;void main(){float q=clamp((uT-iA.w)/${(span * 0.62).toFixed(3)},0.,1.);vQ=q;float a=iA.x+q*1.3,s=iA.z*smoothstep(0.,.2,q)*(1.-smoothstep(.75,1.,q));mat3 R=rotAx(vec3(0.,1.,0.),uT*3.+iB.x*6.);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(R*position*s+vec3(cos(a)*iA.y,.25+ez(q)*${(H - 0.4).toFixed(3)},sin(a)*iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV;varying float vQ;void main(){if(vQ<=0.||vQ>=1.)discard;gl_FragColor=vec4(tm(shade(vN,vV,vec3(.10,.62,.05),40.,.5)+c1*.28),1.);}`, { solid: true, a: C.lime }), { iA: A, iB: B }, 4);
}
const SPIRAL = (r, H, turns) => `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*${turns.toFixed(1)}-uT*7.;float R=${(r * 0.94).toFixed(3)}*(1.-.28*u);return vec3(cos(a)*R,.05+u*${(H * 0.95).toFixed(3)}*ez(uP*1.7),sin(a)*R);}`;
// 딸기: 씨 무늬가 있는 광택 열매. iA = 위치, 크기
const berryGeo = (T, s) => lathe(T, [[0.001, -1], [0.3, -0.82], [0.62, -0.38], [0.8, 0.12], [0.76, 0.46], [0.5, 0.68], [0.001, 0.7]], s);
const BERRY_F = `varying vec3 vN,vV,vO;void main(){vec3 o=vO;vec2 s=vec2(atan(o.x,o.z)*2.2282,o.y*4.6);s.x+=.5*mod(floor(s.y),2.);vec2 f=fract(s)-.5;float d=length(f*vec2(1.,1.4)),sd=1.-smoothstep(.1,.15,d),pit=1.-smoothstep(.1,.32,d);vec3 b=mix(vec3(.62,.012,.03),vec3(.95,.10,.06),smoothstep(-1.,.4,o.y)*.5);b=mix(b,vec3(.95,.62,.2),sd)*(1.-pit*.35*(1.-sd));b=mix(b,vec3(.9,.55,.4),smoothstep(.5,.72,o.y)*.6);vec3 c=shade(vN,vV,b,55.,.85);gl_FragColor=vec4(tm(c+c1*pw(1.-abs(dot(normalize(vN),normalize(vV))),3.)*.3),1.);}`;
const CROWN_F = `varying vec3 vN,vV;void main(){gl_FragColor=vec4(tm(shade(vN,vV,vec3(.08,.42,.05),24.,.35)),1.);}`;
const leafLow = (T) => { const g = new T.OctahedronGeometry(1, 0); g.scale(0.34, 0.06, 1); return g; };
// ── 여우 영혼 모델: 코끝이 z=0, 꼬리 끝이 z=-2.42. path(s)를 따라 휘어져 달린다
function foxGeo(T, low) {
  const Z = [[0, 0.025, -0.02], [-0.12, 0.07, -0.01], [-0.27, 0.1, 0.02], [-0.36, 0.2, 0.07], [-0.5, 0.23, 0.08], [-0.66, 0.16, 0.02], [-0.86, 0.2, 0], [-1.15, 0.2, 0], [-1.38, 0.16, 0.02], [-1.5, 0.06, 0.05], [-1.68, 0.12, 0.09], [-1.92, 0.21, 0.14], [-2.14, 0.19, 0.17], [-2.32, 0.09, 0.18], [-2.42, 0.004, 0.18]], N = low ? 7 : 11, p = [], ix = [];
  Z.forEach(([z, q, y]) => { for (let i = 0; i < N; i++) { const a = (i / N) * 6.28318; p.push(Math.cos(a) * q, y + Math.sin(a) * q * 0.92, z); } });
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * N + i, b = j * N + ((i + 1) % N); ix.push(a, a + N, b, b, a + N, b + N); }
  const cone = (c, t, w, d) => { const b = p.length / 3; p.push(...t); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28318; p.push(c[0] + Math.cos(a) * w, c[1], c[2] + Math.sin(a) * d); } for (let i = 0; i < 5; i++) ix.push(b, b + 1 + i, b + 1 + ((i + 1) % 5)); };
  for (const e of [-1, 1]) { cone([e * 0.13, 0.2, -0.45], [e * 0.2, 0.55, -0.52], 0.1, 0.06); cone([e * 0.12, -0.1, -0.8], [e * 0.13, -0.3, -0.28], 0.07, 0.1); cone([e * 0.12, -0.08, -1.25], [e * 0.14, -0.32, -1.85], 0.08, 0.12); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function fox(K, sc, path, alpha) {
  return K.add(foxGeo(K.THREE, K.low), K.mat(path + `varying vec3 vN,vV,vO;void main(){vO=position;float s=position.z*${sc.toFixed(3)};vec3 c=PT(s),t=normalize(PT(s+.03)-PT(s-.03)+vec3(0.,0.,1e-5)),x=normalize(cross(vec3(0.,1.,0.),t)),y=cross(t,x);float wv=sin(position.z*4.+uT*22.)*.06*smoothstep(-.6,-2.,position.z);vec3 p=c+x*(position.x+wv)*${sc.toFixed(3)}+y*position.y*${sc.toFixed(3)};vN=normalMatrix*(x*normal.x+y*normal.y+t*normal.z);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN);float f=abs(dot(n,normalize(vV))),rim=pw(1.-f,1.8);float w=texture2D(tN,vec2(atan(vO.x,vO.y)*.32,vO.z*.5+uT*1.6)).a;float tip=smoothstep(-2.02,-2.2,vO.z)+smoothstep(.0,-.1,vO.y)*smoothstep(-.7,-.2,vO.z)*.7;float eye=smoothstep(.075,.03,length((vec3(abs(vO.x),vO.y,vO.z)-vec3(.12,.17,-.35))*vec3(1.,1.4,.8)));vec3 c=c0*1.8+c1*(rim*1.3+w*.45)+c2*pw(rim,3.)*.6;c=mix(c,vec3(1.5,1.2,1.7),clamp(tip,0.,1.)*.75);c=mix(c,d1*1.4+d2,eye);put(c,(.62+rim*.4+w*.15+tip*.2+eye)*(${alpha}),.8);}`), null, 6);
}
// ── 여우 꼬리와 귀 (캐릭터에 붙음, 앞 = +Z)
function tails(K, n, grow, sc = 1) {
  const A = []; for (let i = 0; i < n; i++) { const u = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; A.push(u * 1.2, 0.95 - Math.abs(u) * 0.5, i * 1.7, 1.3 - Math.abs(u) * 0.12); }
  K.add(grid(K.THREE, K.n(15, 9), K.n(9, 6)), K.mat(`attribute vec4 iA;varying float vU,vA;varying vec3 vN,vV;float gw(){return ${grow};}
vec3 CP(float u){float L=1.3*iA.w*gw()*${sc.toFixed(2)},yw=iA.x*(.62+.62*u)+sin(uT*2.6+iA.z-u*2.2)*.24*u,e=-.15+u*1.35*iA.y+sin(uT*2.1+iA.z*1.3-u*2.)*.13*u;return vec3(-sin(yw)*cos(e)*L*u,.72+sin(e)*L*u*.8,-.26-cos(yw)*cos(e)*L*u);}
void main(){float u=position.x,a=position.y*6.28318;vU=u;vA=position.y;float q=(.04+.155*pw(sin(3.14159*pw(u,1.3)),.8))*sqrt(max(1.-pw(u,6.),0.))*(.4+.6*gw())*${sc.toFixed(2)};q*=1.+.1*sin(a*5.+u*3.)*u;vec3 c=CP(u),t=normalize(CP(u+.03)-CP(u-.03)+vec3(0.,1e-5,-1e-4)),x=normalize(cross(vec3(0.,1.,0.01),t)),y=cross(t,x),n=x*cos(a)+y*sin(a);vN=normalMatrix*n;vec4 m=modelViewMatrix*vec4(c+n*q,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vA;varying vec3 vN,vV;uniform vec3 uF0,uF1;void main(){float w=texture2D(tN,vec2(vA*5.,vU*.8)).a,k=texture2D(tN,vec2(vA*2.,vU*.5-uT*.5)).r;float tp=smoothstep(.78,.86,vU+(w-.5)*.16);vec3 b=mix(uF0,uF1,vU*.7+w*.4);b=mix(b,vec3(.92,.84,.95),tp)*(.72+.5*w);vec3 c=shade(vN,vV,b,16.,.12);float f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.2);c+=c1*(f*.7+smoothstep(.55,.85,k)*.25*(1.-tp))+d1*f*tp*.25;gl_FragColor=vec4(tm(c),1.);}`,
    { solid: true, u: { uF0: { value: new K.THREE.Vector3(...K.base([0.2, 0.05, 0.46])) }, uF1: { value: new K.THREE.Vector3(...K.base([0.5, 0.2, 0.88])) } } }), { iA: A }, 4);
}
function ears(K, y, grow) {
  const g = new K.THREE.ConeGeometry(1, 1, 7, 2); g.translate(0, 0.5, 0);
  K.add(g, K.mat(`attribute vec4 iA;varying vec3 vN,vV,vO;void main(){vO=position;float tw=sin(uT*3.+iA.x*2.)*.03+pw(max(sin(uT*1.3+iA.x),0.),24.)*.25;mat3 R=rotAx(vec3(0.,0.,1.),-iA.x*(.3+tw))*rotAx(vec3(1.,0.,0.),-.08);vec3 p=R*(position*vec3(.17,.42,.11)*(${grow}))+vec3(iA.x*.24,${y.toFixed(3)},-.02);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;uniform vec3 uF1;void main(){float inn=step(.15,vO.z)*smoothstep(.75,.55,abs(vO.x)/max(1.-vO.y,.05))*smoothstep(.85,.7,vO.y);vec3 b=mix(uF1,vec3(.95,.45,.6),inn);b=mix(b,vec3(.92,.84,.95),smoothstep(.74,.84,vO.y));vec3 c=shade(vN,vV,b,16.,.12)+c1*pw(1.-abs(dot(normalize(vN),normalize(vV))),2.5)*.5;gl_FragColor=vec4(tm(c),1.);}`,
    { solid: true, u: { uF1: { value: new K.THREE.Vector3(...K.base([0.38, 0.13, 0.74])) } } }), { iA: [-1, 0, 0, 0, 1, 0, 0, 0] }, 4);
}
const zone = (def, hy) => (THREE, opt) => {
    const K = kit(THREE, opt, def, C.violet, hy ? C.gold : C.lime), { len, w, life: L } = K.o, A = [], B = [], X = [], R = K.rnd, m = 0.27;
    const push = (x, z, h, d) => { A.push(x, z, h, d); B.push(0.02 + ((z + len / 2) / len) * (hy ? 0.05 : 0.32) + R() * (hy ? 0.03 : 0.05), R(), (R() - 0.5) * 0.24, (R() - 0.5) * 0.24); };
    const nz = hy ? K.n(11, 7) : K.n(9, 6), nx = hy ? K.n(5, 3) : K.n(3, 2);
    for (let i = 0; i < nz; i++) for (const s of [-1, 1]) push(s * (w / 2 - m), -len / 2 + m + (i / (nz - 1)) * (len - 2 * m), 1.35 + R() * 0.75 + (hy ? 0.35 : 0), hy ? 0.25 : 0.2);
    for (let i = 0; i < nx; i++) for (const s of [-1, 1]) push(-w / 2 + ((i + 1) / (nx + 1)) * w, s * (len / 2 - m), 1.3 + R() * 0.65 + (hy ? 0.35 : 0), hy ? 0.25 : 0.2);
    const ni = hy ? K.n(12, 6) : K.n(8, 4); for (let i = 0; i < ni; i++) push((R() - 0.5) * (w - 1.3), -len / 2 + 0.8 + ((i + 0.5) / ni) * (len - 1.6), 0.6 + R() * 0.55, 0.17);
    K.add(lathe(THREE, [[1, 0], [0.86, 0.29], [1, 0.31], [0.78, 0.59], [0.9, 0.61], [0.44, 0.86], [0.001, 1]], hy ? 5 : 6), K.mat(`attribute vec4 iA,iB;varying float vY,vS,vG;varying vec3 vN,vV,vO;void main(){float t=uT-iB.x,g=t<=0.?0.:1.-exp(-t*${hy ? '30.' : '12.'})*cos(t*${hy ? '34.' : '16.'});g*=1.-smoothstep(uL-.45+iB.y*.12,uL-.08,uT);vG=exp(-max(t,0.)*5.);vY=position.y;vS=iB.y;vO=position;vec3 p=vec3(position.x*iA.w,position.y*iA.z*g,position.z*iA.w);float sw=sin(uT*2.+iB.y*9.)*.05;p.x+=(iB.z+sw)*p.y*.8;p.z+=iB.w*p.y*.8;p+=vec3(iA.x,-.01,iA.y);vN=normalMatrix*vec3(normal.x,normal.y*.3,normal.z);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vY,vS,vG;varying vec3 vN,vV,vO;uniform vec3 b0,b1;void main(){float a=atan(vO.x,vO.z);float f=texture2D(tN,vec2(a*.9+vS,vY*.35)).a,n=texture2D(tN,vec2(a*.3+vS*3.,vY*.8-uT*.12)).r;float j=min(abs(vY-.3),abs(vY-.6));vec3 b=mix(b0,b1,smoothstep(.1,.95,vY)*.7+f*.35);b*=.45+.55*smoothstep(0.,.05,j);b=mix(b,vec3(.62,.45,.85),smoothstep(.82,1.,vY)*.7);vec3 c=shade(vN,vV,b,34.,.45);c*=mix(.45,1.,smoothstep(0.,.35,vY));float v=exp(-abs(n-.5)*34.);c+=c1*(v*.5*(1.-vY)+(1.-smoothstep(0.,.22,vY))*.55+vG*.9)+c2*vG*.35*vY;gl_FragColor=vec4(tm(c),1.);}`,
      { solid: true, u: { b0: { value: new THREE.Vector3(...K.base(BAM[0])) }, b1: { value: new THREE.Vector3(...K.base(BAM[1])) } } }), { iA: A, iB: B }, 4);
    floor(K, w / 2, len / 2, `vec2 S=vec2(${(w / 2).toFixed(3)},${(len / 2).toFixed(3)}),p=q*S,d=S-abs(p);float e=min(d.x,d.y),io=smoothstep(0.,${hy ? '.06' : '.3'},uT)*(1.-smoothstep(uL-.4,uL,uT)),fr=smoothstep(0.,.06,uT*${hy ? '14.' : '3.2'}-(q.y+1.)*.5);float n=texture2D(tN,p*.11+uT*.03).r,m=texture2D(tN,p*.2+n*.25-uT*.05).a;float v=exp(-abs(m-.5)*30.),v2=exp(-abs(n-.52)*40.);float ln=exp(-pw(abs(e-.04)*34.,2.)),gw=exp(-e*3.6);float pu=.75+.25*sin(uT*7.);col=c0*.25*(.6+n)+c1*(v*.75+v2*.35+gw*.5)*pu+c2*(ln*1.1+v*v*.3);al=(.62+v*.25+ln)*io*fr;oc=.88;`, { square: true });
    for (let i = 0; i < K.n(16, 8); i++) X.push({ k: 'smoke', p: [(R() - 0.5) * (w - 1.1), 0.18, (R() - 0.5) * (len - 1.1)], d: [(R() - 0.5) * 0.3, 0.3, (R() - 0.5) * 0.3], s: [0.4, 0.62], t: R() * 2.5, l: 1.7 + R() });
    for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'spark', p: [(R() - 0.5) * (w - 0.3), 0.05, (R() - 0.5) * (len - 0.3)], d: [0, 1.2 + R(), 0], s: 0.028, t: R() * 2, l: 0.9 + 0.8 * R(), b: i % 4 === 0 });
    if (hy) for (let i = 0; i < K.n(26, 12); i++) { const e = i % 2 ? 1 : -1, sd = i % 4 < 2; X.push({ k: 'flame', p: sd ? [e * (w / 2 - 0.3), 0.25, (R() - 0.5) * (len - 0.6)] : [(R() - 0.5) * (w - 0.6), 0.25, e * (len / 2 - 0.3)], d: [0, 0.9 + 0.5 * R(), 0], s: [0.3, 0.16], t: R(), l: 0.6 + 0.4 * R(), b: i % 3 === 0 }); }
    const mm = bills(K, X, { loop: 1, g: 0, push: 0.1, smoke: [0.16, 0.07, 0.3] }); // 반복되는 안개와 빛 가루
    mm.material.fragmentShader = mm.material.fragmentShader.replace('io=smoothstep(0.,.07,k)', 'io=smoothstep(0.,.07,k)*smoothstep(.1,.6,uT)*(1.-smoothstep(uL-.6,uL-.1,uT))');
    const F = []; for (let i = 0; i < K.n(14, 7); i++) { F.push((R() - 0.5) * (w - 0.5), (R() - 0.5) * (len - 0.5), R(), 0.35 + R() * 0.4); }
    K.add(hy ? leafLow(THREE) : leafGeo(THREE), K.mat(`attribute vec4 iA;varying vec3 vN,vV;varying float vH;void main(){float k=fract(iA.z+uT*iA.w);vH=fract(iA.z*9.);float s=.15*sin(3.14159*k)*smoothstep(.2,.6,uT)*(1.-smoothstep(uL-.5,uL-.1,uT));mat3 R=rotAx(normalize(vec3(vH-.5,1.,.4)),uT*3.+vH*20.);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(R*position*s+vec3(iA.x+sin(uT*2.+vH*9.)*.15,.15+k*1.8,iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV;varying float vH;void main(){gl_FragColor=vec4(tm(shade(vN,vV,vH>.5?vec3(.12,.42,.06):vec3(.3,.1,.62),20.,.4)+c1*.12),1.);}`, { solid: true }), { iA: F }, 4);
    return K.end(false);
  };
export const EFFECTS = {
  // ───── 평타 ─────
  // 날아가는 유부초밥 (+Z). 중심 높이 opt.y, 반지름 r
  shibuki_inari: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.32, y: 0.9, seed: 4 }, C.violet, C.gold), { r, y } = K.o;
    inari(K, { iA: [0, 0, 0, r], iB: [11, 0, 0, 0] }, FLY(y.toFixed(3)));
    trail(K, r, y, r * 4.6, K.low ? 2 : 3);
    bills(K, flyBills(K, r, y, r * 5, [{ k: 'glow', p: [0, y, 0], s: r * 2, t: 5e5, l: 1e6 }]), { loop: 1, g: 0, push: -0.3 });
    floor(K, r * 1.5, r * 1.5, `al=pw(1.-r,1.4)*.55;col=c0*.5+c1*.2;oc=.8;`);
    return K.end(true);
  },
  // 최대 사거리에서 갈라지는 순간. 조각은 opt.n개 (기본 5)
  shibuki_split: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.1, y: 0.9, n: 5, life: 0.35, seed: 6 }, C.gold, C.violet), { r, y, n, life: L } = K.o, X = [], R = K.rnd, A = [], B = [];
    for (let i = 0; i < n; i++) { A.push((i / n) * 6.283 + Math.PI / 2, r * 0.8, 0, 0.17); B.push(16 + 6 * R(), R() * 6, 0, 0); }
    inari(K, { iA: A, iB: B }, `float e=1.-pw(1.-uP,2.);mat3 R=rotAx(normalize(vec3(cos(iA.x+1.57),.3,sin(iA.x+1.57))),uT*iB.x+iB.y);vN=normalMatrix*(R*N);float s=iA.w*mix(1.7,1.,e)*(1.-smoothstep(.88,1.,uP));vec4 m=modelViewMatrix*vec4(R*p*s+vec3(cos(iA.x)*iA.y*e,${y.toFixed(3)}+sin(e*3.14159)*.35,sin(iA.x)*iA.y*e),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;`, { detail: 3 });
    ring(K, r, { life: L * 0.85, h: 0.1, w: 0.6, y, a: C.violet, seg: 40 });
    const g = new THREE.IcosahedronGeometry(1, 0); g.scale(0.5, 0.5, 1); // 밥알
    debris(K, g, fling(K, K.n(26), r * 0.95, { v: 4.5, s: 0.045, life: L, hot: 0 }), { y, g: 16, base: [0.8, 0.78, 0.72], gloss: 40, spec: 0.4 });
    X.push({ k: 'star', p: [0, y, 0], s: [r * 0.5, r], l: L * 0.5 }, { k: 'glow', p: [0, y, 0], s: [r * 0.6, r], l: L * 0.7, b: 1 });
    for (let i = 0; i < K.n(9); i++) X.push({ k: 'fire', p: [0, y, 0], d: pol(R() * 6.283, r * 0.55 * R(), 0.3 * R()), s: [0.14, 0.34], t: 0.01, l: L * (0.6 + 0.35 * R()), b: i % 2 });
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) X.push({ k: 'spark', p: [0, y, 0], d: pol((i / n) * 6.283 + 1.571 + (R() - 0.5) * 0.3, r * (0.55 + 0.35 * R()), 0.25), s: 0.03, t: 0.015 * j, l: L * 0.75, b: 1 });
    bills(K, X, { g: 2, push: 0.3, smoke: [0.24, 0.2, 0.26] });
    return K.end(false);
  },
  // 갈라진 작은 조각 투사체 (+Z)
  shibuki_piece: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.18, y: 0.9, seed: 8 }, C.violet, C.gold), { r, y } = K.o;
    inari(K, { iA: [0, 0, 0, r], iB: [16, 1, 0, 0] }, FLY(y.toFixed(3)), { detail: K.low ? 3 : 5 });
    trail(K, r, y, r * 4.4, 2);
    bills(K, flyBills(K, r, y, r * 5, [{ k: 'glow', p: [0, y, 0], s: r * 2, t: 5e5, l: 1e6 }]).slice(0, 8), { loop: 1, g: 0, push: -0.3 });
    return K.end(true);
  },
  shibuki_hit: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, life: 0.22, seed: 13 }, C.violet, C.lime), { r, life: L } = K.o;
    ring(K, r, { life: L, h: 0.12, w: 0.45, y: 1, a: C.lime, seg: 36 });
    debris(K, leafGeo(THREE), fling(K, K.n(10), r * 0.95, { v: 4, s: 0.15, life: L, hot: 0 }), { y: 1, g: 14, base: LEAF, b2: LEAF2, spin: 14 });
    bills(K, boom(K, r, L, { n: 8, core: 4, sparks: 26, y: 0, hi: 0.8 }).map((e) => ({ ...e, p: [e.p[0], e.p[1] + 1, e.p[2]] })), { push: 1.6, g: 5, smoke: [0.2, 0.12, 0.28] });
    return K.end(false);
  },
  // ───── 필살기 ─────
  shibuki_ult_zone: zone({ len: 7.8, w: 3.6, life: 4, seed: 31 }, false),
  shibuki_bamboo_break: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.5, life: 0.4, seed: 17 }, C.violet, C.lime), { r, life: L } = K.o, X = [], R = K.rnd;
    debris(K, new THREE.CylinderGeometry(0.75, 0.85, 1.6, 8, 1), fling(K, K.n(11), r * 0.92, { v: 6.4, s: 0.14, life: L, min: 0.25, hot: 0.8 }), { y: 0.5, g: 21, spin: 12, base: BAM[0], b2: BAM[1], gloss: 34, spec: 0.4 });
    debris(K, leafGeo(THREE), fling(K, K.n(9), r * 0.92, { v: 7, s: 0.17, life: L, hot: 0 }), { y: 0.8, g: 17, spin: 13, base: LEAF, b2: LEAF2 });
    ring(K, r, { life: L * 0.8, h: 0.16, w: 0.3, seg: 32 });
    X.push({ k: 'star', p: [0, 0.6, 0], s: [0.3, 0.7], l: L * 0.45 });
    for (let i = 0; i < K.n(12); i++) X.push({ k: i % 3 ? 'smoke' : 'fire', p: [0, 0.2 + 0.6 * R(), 0], d: pol(R() * 6.283, r * 0.55 * R(), 0.45 * R()), s: [0.16, 0.34], l: L * (0.6 + 0.4 * R()) });
    for (let i = 0; i < K.n(20); i++) X.push({ k: 'spark', p: [0, 0.4, 0], d: pol(R() * 6.283, r * 0.85, 0.4 + 0.9 * R()), s: 0.022, l: L * (0.5 + 0.4 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 4, smoke: [0.3, 0.2, 0.4] });
    return K.end(false);
  },
  // ───── 패시브 ─────
  shibuki_heal: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, len: 2, life: 0.6, seed: 19 }, C.lime, C.gold), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float k=ez(uP*2.4),f=1.-smoothstep(.5,1.,uP),n=texture2D(tN,vec2(a*.4775+uT*.2,r*.5-uT)).a;float e=exp(-pw(abs(r-k*.96)*16.,2.));col=c0+c1*(.5+n)+c2*e;al=(e+pw(r/max(k,.01),3.)*step(r,k)*.45*n)*f;oc=.5;`);
    ribbon(K, [0, 0, 0, 0, 0.4, 0.5, 0, 0, 0.7, 0.25, 0, 1], K.n(34, 18), SPIRAL(r, H, 7), `.12*sin(3.14159*u)`, { frag: `float t=smoothstep(.35,1.,uP),k=ez(uP*1.8);float c=exp(-y*y*34.),g=exp(-y*y*5.)*(1.-y);float e=smoothstep(t-.02,t+.18,q.x)*smoothstep(k+.02,k-.1,q.x);put(a1*1.15+a2*c*c*.55,(c+g*.55)*e,.4);` });
    pluses(K, r, H, K.n(8, 5), 0, L);
    for (let i = 0; i < K.n(24, 12); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, r * 0.8 * R(), 0.1), d: [0, H * (0.55 + 0.4 * R()), 0], s: 0.025, t: L * 0.4 * R(), l: L * 0.58, b: i % 3 === 0 }); }
    X.push({ k: 'glow', p: [0, 0.9, 0], s: [0.6, 1.1], l: L }); bills(K, X, { g: 0, push: 0.8 });
    return K.end(false);
  },
  // ───── 가젯 1: 유부초밥 먹고 회복. 머리 위에서 세 입 만에 사라진다 ─────
  shibuki_eat: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, len: 2, life: 1, seed: 29 }, C.gold, C.lime), { r, len: H, life: L } = K.o, X = [], R = K.rnd, y = H + 0.55, bite = { value: 0 }, T = [0.24, 0.38, 0.52];
    inari(K, { iA: [0, 0, 0, 0.62], iB: [0, 0, 0, 0] }, `float g=1.-exp(-uT*14.)*cos(uT*18.);float b=0.;b+=exp(-pw((uP-.24)*40.,2.))+exp(-pw((uP-.38)*40.,2.))+exp(-pw((uP-.52)*40.,2.));mat3 R=rotAx(vec3(0.,1.,0.),.7+uT*.8)*rotAx(vec3(1.,0.,0.),-.12);vN=normalMatrix*(R*N);vec4 m=modelViewMatrix*vec4(R*p*iA.w*g*(1.-b*.14)+vec3(0.,${y.toFixed(3)}+sin(uT*5.)*.05,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;`, { bite, detail: K.low ? 5 : 8 });
    floor(K, r, r, `float k=ez((uP-.52)*4.),f=(1.-smoothstep(.75,1.,uP))*step(.52,uP),n=texture2D(tN,vec2(a*.4775,r*.5-uT)).a;float e=exp(-pw(abs(r-k*.96)*14.,2.));col=d0+d1*(.5+n)+d2*e;al=(e+pw(r/max(k,.01),3.)*step(r,k)*.5*n)*f;oc=.5;`);
    ribbon(K, [0, 0, 0, 1, 0.4, 0.5, 0, 1], K.n(30, 16), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*7.-uT*7.;float R=${(r * 0.94).toFixed(3)}*(1.-.28*u);return vec3(cos(a)*R,.05+u*${(H * 0.95).toFixed(3)},sin(a)*R);}`, `.12*sin(3.14159*u)*step(.5,uP)`, { frag: `float p=(uP-.52)/.48,t=smoothstep(.4,1.,p),k=ez(p*1.8);float c=exp(-y*y*34.),g=exp(-y*y*5.)*(1.-y);float e=smoothstep(t-.02,t+.18,q.x)*smoothstep(k+.02,k-.1,q.x);put(a1*1.15+a2*c*c*.55,(c+g*.55)*e,.4);` });
    pluses(K, r, H, K.n(7, 5), L * 0.52, L * 0.48);
    T.forEach((p, j) => { for (let i = 0; i < K.n(9); i++) X.push({ k: 'spark', p: [0.1, y, 0.1], d: pol(R() * 6.283, 0.5 * R() + 0.15, 0.25 * R()), s: 0.035, t: L * p, l: 0.34 }); X.push({ k: 'star', p: [0.1, y, 0.2], s: [0.1, 0.35], t: L * p, l: 0.08 }); });
    X.push({ k: 'star', p: [0, 1.1, 0], s: [0.5, 1.3], t: L * 0.52, l: L * 0.3, b: 1 }, { k: 'glow', p: [0, 1, 0], s: [0.8, 1.3], t: L * 0.52, l: L * 0.46, b: 1 });
    for (let i = 0; i < K.n(24, 12); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.8 * R(), 0.1), d: [0, H * (0.55 + 0.4 * R()), 0], s: 0.025, t: L * (0.52 + 0.12 * R()), l: L * 0.34, b: 1 });
    bills(K, X, { g: 1.4, push: 0.9 });
    const e = K.end(false), up = e.update; e.update = (t, dt) => { const p = t / L; bite.value = p > T[2] ? 3 : p > T[1] ? 2 : p > T[0] ? 1 : 0; return up(t, dt); };
    return e;
  },
  // ───── 가젯 2: 벽을 통과하는 짧은 대쉬. 원점에서 +Z로 len ─────
  shibuki_dash: (THREE, opt) => {
    const K = kit(THREE, opt, { len: 2.6, w: 0.9, life: 0.32, seed: 37 }, C.violet, C.lime), { len, w, life: L } = K.o, X = [], R = K.rnd, H = w / 2, HD = `float hd(){return ez(uP*1.8);}float tl(){return smoothstep(.28,1.,uP);}`;
    floor(K, H, len / 2, `float z=(q.y+1.)*.5,h=ez(uP*1.8),t=smoothstep(.28,1.,uP);float n=texture2D(tN,vec2(q.x*.3,z*.8-uT*2.)).a;float e=exp(-(1.-abs(q.x))*14.)+exp(-(1.-z)*len_*9.);col=c0+c1*(.4+n)+c2*e*.6;al=smoothstep(h+.02,h-.04,z)*smoothstep(t-.02,t+.1,z)*(1.-smoothstep(.75,1.,uP))*(e*.9+.42*n+.12);oc=.6;`.replace('len_', len.toFixed(2)), { square: true }).position.z = len / 2;
    K.add(grid(THREE, K.n(26, 16), K.n(18, 12)), K.mat(HD + `varying float vU,vA;varying vec3 vN,vV;void main(){float u=position.x,a=position.y*6.28318;vU=u;vA=position.y;float r=${H.toFixed(3)}*(.3+.68*u)*sqrt(max(1.-pw(u,8.),0.));vN=normalMatrix*vec3(cos(a),sin(a),-.3);vec4 m=modelViewMatrix*vec4(cos(a)*r,.85+sin(a)*r*1.5,mix(tl(),hd(),u)*${len.toFixed(3)},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vU,vA;varying vec3 vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(vA*2.+vU*.5,vU*.6-uT*3.)).a,m=texture2D(tN,vec2(vA*3.-vU,vU*.35-uT*4.5)).g;float s=smoothstep(.42,.85,n*.6+m*.5);float o=pw(vU,1.3)*(1.-smoothstep(.7,1.,uP));put(c0+c1*(s*.9+f*.5)+c2*(pw(s,3.)*.5+pw(vU,18.)*.5),(s*.8+pw(f,2.)*.6+pw(vU,10.)*.6)*o,.55);}`), null, 7);
    ribbon(K, [0, 0, 0, 1, 0.3, 0.33, 0, 0, 0.6, 0.66, 0, 1, 0.9, 0.5, 0, 0], K.n(24, 14), HD + `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*6.-uT*15.;return vec3(cos(a)*${(H * 0.92).toFixed(3)},.85+sin(a)*${(H * 1.4).toFixed(3)},mix(tl(),hd(),u)*${(len * 0.99).toFixed(3)});}`, `.075*sin(3.14159*u)*(1.-smoothstep(.75,1.,uP))`);
    debris(K, leafGeo(THREE), Array.from({ length: K.n(12, 6) }, (_, i) => [R() < 0.5 ? 1 : -1, 0.3, H * (0.4 + 0.5 * R()), 1.5 + 2 * R(), 0.15, L * 0.35 * R(), L * 0.62, 0]), { y: 0.7, g: 8, base: LEAF, b2: LEAF2, spin: 16 }).position.z = len * 0.45;
    X.push({ k: 'star', p: [0, 0.9, len * 0.86], s: [0.25, 0.42], t: L * 0.4, l: L * 0.5 });
    for (let i = 0; i < K.n(22); i++) { const z = len * R() * 0.8; X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.8, 0.4 + R() * 0.9, z], d: [0, 0.1, Math.min(0.5, len - z) * 0.9], s: 0.025, t: (z / len) * L * 0.4, l: L * 0.5, b: i % 2 }); }
    for (let i = 0; i < K.n(8); i++) { const z = len * (i / 8) * 0.9 + 0.2; X.push({ k: 'smoke', p: [0, 0.3, z], d: [(R() - 0.5) * 0.3, 0.2, 0], s: [0.15, 0.34], t: (z / len) * L * 0.4, l: L * 0.55 }); }
    bills(K, X, { g: 0.5, smoke: [0.26, 0.16, 0.4] });
    return K.end(false);
  },
  // 벽을 뚫는 순간 벽면에 붙인다. 원점 = 바닥, 벽면이 Z 방향을 본다
  shibuki_wallpass: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.85, life: 0.4, seed: 41 }, C.violet, C.lime), { r, life: L } = K.o, X = [], R = K.rnd, y = 0.95;
    const g = new THREE.CircleGeometry(1, 40);
    K.add(g, K.mat(`varying vec2 q;void main(){q=position.xy;float s=uR*ez(uP*3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x*s,${y.toFixed(2)}+position.y*s*1.05,.03,1.);}`,
      `varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x)*.15915;float n=texture2D(tN,vec2(a*3.+r*.7-uT*1.2,r*.8-uT*.9)).a,m=texture2D(tN,vec2(a*5.+r-uT*2.,r*1.4)).g;float s=smoothstep(.42,.85,n*.6+m*.5),o=1.-smoothstep(.45,1.,uP);float hole=smoothstep(uP*1.5-.7,uP*1.5-.4,r);float e=exp(-pw(abs(r-.93)*18.,2.));put(c0*.5+c1*s*(.4+r)+c2*(e+pw(s,3.)*.5*r),((.8+s*.2)*hole+e)*o*(1.-smoothstep(.97,1.,r)),.9);}`), null, 5);
    for (let i = 0; i < K.n(26); i++) { const a = R() * 6.283, c = [Math.cos(a), Math.sin(a)]; X.push({ k: 'spark', p: [c[0] * r * 0.55, y + c[1] * r * 0.55, 0.05], d: [c[0] * r * 0.4, c[1] * r * 0.35, 0.7 * R()], s: 0.028, t: 0.05 * R(), l: L * 0.7, b: i % 2 }); }
    X.push({ k: 'star', p: [0, y, 0.1], s: [0.4, 0.9], l: L * 0.45 }); bills(K, X, { g: 1.5 });
    debris(K, leafGeo(THREE), fling(K, K.n(9), r * 0.9, { v: 3.5, s: 0.15, life: L, hot: 0 }), { y, g: 10, base: LEAF, b2: LEAF2, spin: 14 });
    return K.end(false);
  },
  // ───── 스타파워 1: 필살기에 맞은 적 표식 (머리 위) ─────
  shibuki_mark: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.55, y: 2.55, seed: 43 }, C.violet, C.lime), { r, y } = K.o, A = [], X = [], R = K.rnd;
    for (let i = 0; i < 5; i++) A.push((i / 5) * 6.283, r * 0.62, i, 0);
    K.add(leafGeo(THREE), K.mat(`attribute vec4 iA;varying vec3 vN,vV;void main(){float a=iA.x+uT*1.6;mat3 R=rotAx(vec3(0.,1.,0.),-a+1.5708)*rotAx(vec3(1.,0.,0.),-.35+sin(uT*3.)*.12);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(R*(position*vec3(1.25,1.6,1.)*.24)+vec3(cos(a)*iA.y,${y.toFixed(2)}+sin(uT*2.5)*.05,sin(a)*iA.y),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV;void main(){gl_FragColor=vec4(tm(shade(vN,vV,vec3(.3,.08,.65),40.,.6)+c1*(.35+.2*sin(uT*6.))),1.);}`, { solid: true }), { iA: A }, 4);
    plasma(K, r * 0.24, { y, sp: 3 });
    const f = floor(K, r, r, `float t=uT*.5;float an=a*.15915;float n=texture2D(tN,vec2(an*4.+t,r*.5)).a;float R1=exp(-pw(abs(r-.93)*30.,2.)),R2=exp(-pw(abs(r-.72)*40.,2.));float tk=step(.55,fract(an*20.+t))*step(.76,r)*step(r,.88);col=c1*1.2+c2*(R1+tk)*.6;al=R1+R2*.7+tk*.8+exp(-r*3.)*.4;al*=.85;oc=.4;`); f.position.y = y - 0.05;
    X.push({ k: 'glow', p: [0, y, 0], s: r * 1.3, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(10, 5); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.8, y), d: [0, 0.5, 0], s: 0.022, t: R(), l: 0.6 + 0.4 * R(), b: i % 3 === 0 });
    bills(K, X, { loop: 1, g: 0, push: -0.2 });
    return K.end(true);
  },
  // 표식이 터지며 추가 피해
  shibuki_mark_hit: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1, life: 0.35, seed: 47 }, C.violet, C.lime), { r, life: L } = K.o;
    ring(K, r, { life: L, h: 0.25, w: 0.6, y: 1, seg: 40 }); ring(K, r * 0.8, { t0: L * 0.12, life: L * 0.8, h: 0.15, w: 0.4, y: 1.1, a: C.lime, seg: 36 });
    debris(K, leafGeo(THREE), fling(K, K.n(14), r * 0.95, { v: 5, s: 0.2, life: L, hot: 0 }), { y: 1.1, g: 13, base: LEAF2, b2: LEAF, spin: 13 });
    bills(K, boom(K, r, L, { n: 11, core: 6, sparks: 40, y: 0, b: 0.15 }).map((e) => ({ ...e, p: [e.p[0], e.p[1] + 1.1, e.p[2]] })), { push: 1.6, g: 3, smoke: [0.2, 0.1, 0.32] });
    return K.end(false);
  },
  // ───── 스타파워 2: 바닥에 떨어진 딸기 / 줍기 / 모은 개수 표시 ─────
  shibuki_strawberry: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.38, seed: 53 }, C.rose, C.gold), { r } = K.o, X = [], R = K.rnd, A = [], P = `mat3 R=rotAx(vec3(0.,1.,0.),uT*1.6)*rotAx(vec3(0.,0.,1.),.22);vec3 O=vec3(0.,.72+sin(uT*2.6)*.08,0.);`;
    K.add(berryGeo(THREE, K.n(22, 14)), K.mat(`varying vec3 vN,vV,vO;void main(){${P}vO=position;vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(R*position*${r.toFixed(3)}+O,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, BERRY_F, { solid: true }), null, 4);
    for (let i = 0; i < 7; i++) A.push((i / 6) * 6.283, i === 6 ? 1 : 0, 0, 0);
    K.add(leafGeo(THREE), K.mat(`attribute vec4 iA;varying vec3 vN,vV;void main(){${P}mat3 L=iA.y>.5?rotAx(vec3(1.,0.,0.),-1.4):rotAx(vec3(0.,1.,0.),iA.x)*rotAx(vec3(1.,0.,0.),.25);vec3 p=L*(position*vec3(1.,2.5,1.)*(iA.y>.5?vec3(.3,1.,.42):vec3(.62,1.,.42))+vec3(0.,0.,iA.y>.5?.3:.36))+vec3(0.,.7,0.);vN=normalMatrix*(R*L*normal);vec4 m=modelViewMatrix*vec4(R*p*${r.toFixed(3)}+O,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, CROWN_F, { solid: true }), { iA: A }, 4);
    floor(K, r * 1.7, r * 1.7, `float n=texture2D(tN,vec2(a*.4775+uT*.1,r*.4-uT*.3)).a;float e=exp(-pw(abs(r-.88)*16.,2.));col=c1*(.5+n)+c2*e*.5;al=e*.8+(1.-r)*.5*(.5+n);oc=.5;`);
    X.push({ k: 'glow', p: [0, 0.72, 0], s: r * 2.2, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(12, 6); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 1.2, 0.05), d: [0, 0.9 + 0.5 * R(), 0], s: 0.022, t: R() * 2, l: 0.9 + 0.5 * R(), b: i % 2 });
    bills(K, X, { loop: 1, g: 0, push: -0.3 });
    return K.end(true);
  },
  shibuki_pickup: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, len: 2, life: 0.45, seed: 59 }, C.rose, C.gold), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.85, h: 0.2, w: 0.45, seg: 40 });
    ribbon(K, [0, 0, 0, 0, 0.4, 0.5, 0, 1, 0.7, 0.25, 0, 0], K.n(30, 16), SPIRAL(r * 0.9, H, 8), `.12*sin(3.14159*u)`, { frag: `float t=smoothstep(.3,1.,uP),k=ez(uP*2.);float c=exp(-y*y*34.),g=exp(-y*y*5.)*(1.-y);float e=smoothstep(t-.02,t+.18,q.x)*smoothstep(k+.02,k-.1,q.x);put(a1*1.15+a2*c*c*.55,(c+g*.55)*e,.4);` });
    X.push({ k: 'star', p: [0, 0.8, 0], s: [0.4, 1], l: L * 0.5 }, { k: 'glow', p: [0, 0.9, 0], s: [0.6, 1.2], l: L });
    for (let i = 0; i < K.n(34, 16); i++) X.push({ k: 'spark', p: [0, 0.6, 0], d: pol(R() * 6.283, r * 0.85 * R(), 0.3 + 1.1 * R()), s: 0.03, t: 0.05 * R(), l: L * (0.55 + 0.4 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 1.5, push: 1 });
    return K.end(false);
  },
  // 모은 딸기가 허리 둘레를 돈다. 개수 = opt.n (1~5)
  shibuki_power: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, y: 1.1, n: 5, seed: 61 }, C.rose, C.gold), { r, y } = K.o, n = Math.max(1, Math.min(5, K.o.n)), A = [], X = [], R = K.rnd;
    for (let i = 0; i < n; i++) A.push((i / n) * 6.283, 0, 0, 0);
    K.add(berryGeo(THREE, K.n(14, 9)), K.mat(`attribute vec4 iA;varying vec3 vN,vV,vO;void main(){float a=iA.x+uT*2.2;mat3 R=rotAx(vec3(0.,1.,0.),uT*3.+iA.x);vO=position;vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(R*position*.15+vec3(cos(a)*${(r * 0.85).toFixed(3)},${y.toFixed(2)}+sin(uT*3.+iA.x*2.)*.08,sin(a)*${(r * 0.85).toFixed(3)}),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, BERRY_F, { solid: true }), { iA: A }, 4);
    ribbon(K, Array.from({ length: n }, (_, i) => [i / n, (i / n) * 6.283, 0, i % 2]).flat(), K.n(16, 10), `vec3 P(float u,vec4 A,float st){float a=A.y+uT*2.2-u*.95;return vec3(cos(a)*${(r * 0.85).toFixed(3)},${y.toFixed(2)}+sin(uT*3.+A.y*2.)*.08,sin(a)*${(r * 0.85).toFixed(3)});}`, `.1*(1.-u)`, { frag: `float c=exp(-y*y*30.),g=exp(-y*y*5.)*(1.-y);put(a1*1.15+a2*c*c*.55,(c+g*.5)*pw(1.-q.x,1.4),.4);` });
    floor(K, r, r, `float n=texture2D(tN,vec2(a*.4775+uT*.15,r*.5-uT*.4)).a;${LINE}col=c1*(.4+n)+c2*ln*.5;al=ln*.8+pw(r,3.)*step(r,.98)*.45*n;oc=.5;`);
    for (let i = 0; i < K.n(4 + n * 3, 4 + n); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.8, 0.1), d: [0, 1.2 + 0.6 * R(), 0], s: 0.022, t: R() * 2, l: 0.8 + 0.5 * R(), b: i % 2 });
    bills(K, X, { loop: 1, g: 0, push: 0 });
    return K.end(true);
  },
  // ═════ 하이퍼차지: 여우폼 ═════
  // 변신하는 순간. 여우 영혼이 몸을 휘감고 올라간다. 끝나면 shibuki_hyper_form을 붙인다
  shibuki_hyper_on: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.8, len: 2.6, life: 0.9, seed: 101 }, C.violet, C.gold), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float k=ez(uP*2.6),f=1.-smoothstep(.6,1.,uP),t=uT*1.4;float n=texture2D(tN,vec2(a*.4775+t*.3,r*.5-uT)).a,x=r/max(k,.02);float an=a*.15915;float ln=exp(-pw(abs(x-.95)*42.,2.))+exp(-pw(abs(x-.74)*52.,2.))*.8;float tk=step(.5,fract(an*24.+t*.5))*step(.79,x)*step(x,.9);vec2 p=q/max(k,.02);float th=t*.4;p=mat2(cos(th),sin(th),-sin(th),cos(th))*p;float pd=length(p*vec2(1.,1.25)-vec2(0.,-.14))-.2;for(int i=0;i<4;i++){float g=(float(i)-1.5)*.52;pd=min(pd,length(p-vec2(sin(g),cos(g))*.42)-.095);}float pw_=smoothstep(.02,-.01,pd);col=c0+c1*(.6+n*.6)+c2*(ln*.7+tk*.3)+d1*pw_*.8+d2*pw_*.3;al=(ln+tk*.7+pw_*.95+pw(x,3.)*.35*n)*step(x,1.)*f;oc=.55;`);
    fox(K, 0.78, `vec3 PT(float s){float d=ez(uP*1.25)*7.6+s-.4,k=clamp(d/7.2,-.25,1.2),a=d*1.35,Q=${(r * 0.55).toFixed(3)}*(1.-.25*clamp(k,0.,1.));return vec3(sin(a)*Q,.35+k*${(H * 0.82).toFixed(3)},cos(a)*Q);}`, `smoothstep(0.,.12,uP)*(1.-smoothstep(.7,.98,uP))`);
    ring(K, r, { t0: L * 0.12, life: L * 0.6, h: 0.5, w: 0.9, a: C.violet });
    X.push({ k: 'glow', p: [0, 1, 0], s: [0.8, 1.6], l: L }, { k: 'star', p: [0, 1.1, 0], s: [0.6, 1.7], t: L * 0.12, l: L * 0.34, b: 1 }, { k: 'star', p: [0, H * 0.85, 0], s: [0.4, 1], t: L * 0.6, l: L * 0.3 });
    for (let i = 0; i < K.n(16); i++) { const a = (i / K.n(16)) * 6.283, sz = 0.42 + 0.14 * R(); X.push({ k: i % 3 ? 'fire' : 'smoke', p: pol(a, 0.3, 0.3), d: pol(a + 0.5, (r - sz) * 0.72, 0.25 + 0.5 * R()), s: [sz * 0.45, sz], t: L * (0.08 + 0.08 * R()), l: L * (0.5 + 0.3 * R()), b: i % 4 === 0 }); }
    for (let i = 0; i < K.n(16); i++) { const a = R() * 6.283; X.push({ k: 'flame', p: pol(a, r * 0.5, 0.2), d: pol(a + 1, -r * 0.1, H * (0.5 + 0.3 * R())), s: [0.3, 0.14], t: L * 0.45 * R(), l: L * 0.5, b: i % 2 }); }
    for (let i = 0; i < K.n(44, 20); i++) X.push({ k: 'spark', p: [0, 0.7, 0], d: pol(R() * 6.283, r * 0.85 * R(), 0.4 + 1.6 * R()), s: 0.028, t: L * (0.1 + 0.1 * R()), l: L * (0.45 + 0.35 * R()), b: i % 2 });
    bills(K, X, { g: 0.8, push: 0.5, smoke: [0.36, 0.24, 0.5] });
    return K.end(false);
  },
  // 여우폼인 동안 캐릭터에 붙인다: 꼬리, 귀, 도깨비불. 꼬리 수 opt.tails, 귀 끄기 opt.ears = false, 귀 높이 opt.y
  shibuki_hyper_form: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.85, y: 1.9, tails: 5, ears: true, seed: 103 }, C.violet, C.gold), { r, y } = K.o, X = [], R = K.rnd, G = `(1.-exp(-uT*9.)*cos(uT*13.))`;
    tails(K, K.low ? Math.min(3, K.o.tails) : K.o.tails, G);
    if (K.o.ears) ears(K, y, G);
    floor(K, r, r, `float n=texture2D(tN,vec2(a*.4775+uT*.2,r*.5-uT*.6)).a,m=texture2D(tN,vec2(a*.955-uT*.1,r*.7-uT)).g;${LINE}col=c0+c1*(.5+n)+c2*ln*.4+d1*pw(m,4.)*.8;al=ln*.75+pw(r,2.5)*step(r,.98)*(.25+n*.6);oc=.55;`);
    // 몸 둘레를 도는 도깨비불
    for (let i = 0; i < 3; i++) for (let j = 0; j < K.n(6, 3); j++) { const u = j / 6; X.push({ k: 'flame', p: [i, u, 7], d: [0, 0, 0], s: [0.2, 0.1], t: R(), l: 0.42 + 0.12 * R(), b: i === 1 }); }
    for (let i = 0; i < K.n(20, 9); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.85, 0.1), d: [0, 1.4 + 0.8 * R(), 0], s: 0.024, t: R() * 2, l: 0.6 + 0.5 * R(), b: i % 2 });
    const m = bills(K, X, { loop: 1, g: 0, push: 0 });
    m.material.vertexShader = m.material.vertexShader.replace('p.y=max(p.y,.05);', `if(iA.z>5.){float wa=uT*2.4+iA.x*2.0944-k*.75;p=vec3(cos(wa)*${(r * 0.98).toFixed(3)},.95+sin(uT*2.+iA.x*2.)*.25+k*.32,sin(wa)*${(r * 0.98).toFixed(3)});}p.y=max(p.y,.05);`);
    return K.end(true);
  },
  // 여우폼으로 달리는 동안. 몸 뒤(-Z)로 흐르는 잔상. 멈추면 숨긴다 (object.visible = false)
  shibuki_hyper_run: (THREE, opt) => {
    const K = kit(THREE, opt, { len: 2.4, w: 1, seed: 107 }, C.violet, C.gold), { len, w } = K.o, X = [], R = K.rnd, A = [], n = K.n(9, 5);
    for (let i = 0; i < n; i++) A.push(R(), i / n, 0.35 + 1.35 * R(), i % 3 === 0 ? 1 : 0);
    ribbon(K, A, K.n(14, 8), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318;return vec3(cos(a)*${(w * 0.42).toFixed(3)}*(1.-u*.35),A.z+sin(u*5.-uT*14.+A.x*9.)*.05,-.15-u*${(len * 0.95).toFixed(3)}*(.55+.45*A.x));}`, `.085*(1.-u)`, { frag: `float k=fract(uT*3.2+vI),e=smoothstep(k-.6,k,q.x)*smoothstep(k+.25,k,q.x)+.35;float c=exp(-y*y*30.),g=exp(-y*y*5.)*(1.-y);put(a1*1.15+a2*c*c*.55,(c+g*.5)*pw(1.-q.x,1.1)*e,.4);` });
    floor(K, w / 2, len / 2, `float z=(1.-q.y)*.5,n=texture2D(tN,vec2(q.x*.35,z*.7-uT*2.6)).a;float e=exp(-pw(abs(abs(q.x)-.8*(1.-z*.4))*9.,2.));col=c0+c1*(.5+n)+c2*pw(n,3.)*.3;al=pw(1.-z,1.4)*(e*.6+smoothstep(1.,.2,abs(q.x))*pw(n,1.6)*.8);oc=.5;`, { square: true }).position.z = -len / 2;
    for (let i = 0; i < K.n(20, 9); i++) { const e = i % 2 ? 1 : -1; X.push({ k: 'flame', p: [e * 0.2, 0.15 + (i % 4 > 1 ? 0.7 * R() : 0), -0.1], d: [e * 0.12 * R(), 0.25, -len * (0.45 + 0.4 * R())], s: [0.27, 0.09], t: R(), l: 0.32 + 0.2 * R(), b: i % 5 === 0 }); }
    for (let i = 0; i < K.n(18, 8); i++) X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.8, 0.2 + 1.4 * R(), -0.1], d: [0, 0.1, -len * (0.6 + 0.3 * R())], s: 0.026, t: R(), l: 0.22 + 0.16 * R(), b: i % 2 });
    bills(K, X, { loop: 1, g: 0, push: -0.2 });
    return K.end(true);
  },
  // 여우폼 평타에 더해지는 대쉬. 피해는 유부초밥(shibuki_inari)이 준다. 원점에서 +Z로 len, 캐릭터는 0.16초 동안 1.6칸 움직인다
  // 시작하고 0.1초에 캐릭터 앞에서 유부초밥을 던지면 맞는다. opt.step = 0, 1을 번갈아 넣으면 여우가 좌우로 번갈아 휜다
  shibuki_hyper_attack: (THREE, opt) => {
    const K = kit(THREE, opt, { len: 2.4, w: 1.2, step: 0, life: 0.34, seed: 109 }, C.violet, C.gold), { len, w, life: L } = K.o, st = K.o.step % 2, X = [], R = K.rnd, H = w / 2;
    fox(K, 0.95, `vec3 PT(float s){float z=ez(uP*2.1)*${len.toFixed(3)}+s;return vec3(sin(z*2.6)*.2*${st === 1 ? '-1.' : '1.'},.85+sin(clamp(z/${len.toFixed(3)},0.,1.)*3.14159)*.32,max(z,.1+s*.12));}`, `smoothstep(0.,.08,uP)*(1.-smoothstep(.55,.95,uP))`);
    floor(K, H * 0.85, len / 2, `float z=(q.y+1.)*.5,h=ez(uP*1.9),t=smoothstep(.3,1.,uP);float n=texture2D(tN,vec2(q.x*.3,z*.8-uT*2.4)).a;float e=exp(-pw(abs(abs(q.x)-.8*z)*8.,2.));col=c0+c1*(.5+n)+c2*e*.3;al=smoothstep(h+.02,h-.04,z)*smoothstep(t-.02,t+.12,z)*(1.-smoothstep(.75,1.,uP))*smoothstep(1.,.6,abs(q.x)-z*.2)*(e*.6+.55*n);oc=.55;`, { square: true }).position.z = len / 2;
    X.push({ k: 'star', p: [0, 0.9, len * 0.86], s: [0.3, 0.75], t: 0.09, l: L * 0.5, b: 1 });
    for (let i = 0; i < K.n(12); i++) { const z = len * 0.8 * (i / 12); X.push({ k: 'flame', p: [(R() - 0.5) * 0.4, 0.3 + 0.4 * R(), z], d: [(R() - 0.5) * 0.4, 0.4, 0.15], s: [0.3, 0.12], t: (z / len) * L * 0.38, l: L * 0.55, b: i % 3 === 0 }); }
    for (let i = 0; i < K.n(26); i++) { const z = len * 0.8 * R(); X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.4, 0.4 + 0.8 * R(), z], d: [(R() - 0.5) * w * 0.4, 0.25 * R(), (len - z) * 0.7], s: 0.028, t: (z / len) * L * 0.4, l: L * 0.55, b: i % 2 }); }
    bills(K, X, { g: 1 });
    return K.end(false);
  },
  // 여우폼 필살기: 더 넓고 0.15초 안에 전부 솟는 죽순
  shibuki_hyper_zone: zone({ len: 9.4, w: 5.2, life: 4, seed: 33 }, true),
  // 여우폼이 풀릴 때
  shibuki_hyper_off: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1, len: 2, life: 0.5, seed: 113 }, C.violet, C.gold), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.8, h: 0.15, w: 0.5, seg: 40 });
    for (let i = 0; i < K.n(16); i++) { const a = R() * 6.283, sz = 0.34 + 0.12 * R(); X.push({ k: i % 4 ? 'smoke' : 'fire', p: [0, 0.3 + 1.2 * R(), 0], d: pol(a, (r - sz) * (0.5 + 0.5 * R()), 0.4 * R()), s: [sz * 0.5, sz], t: 0.03 * R(), l: L * (0.6 + 0.35 * R()) }); }
    for (let i = 0; i < K.n(24); i++) X.push({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * 0.85 * R(), H * 0.4 * R()), s: 0.024, l: L * (0.5 + 0.4 * R()), b: i % 2 });
    bills(K, X, { g: 1, push: 1, smoke: [0.5, 0.38, 0.62] });
    debris(K, leafGeo(THREE), fling(K, K.n(9), r * 0.9, { v: 4, s: 0.16, life: L, hot: 0 }), { y: 1, g: 10, base: LEAF2, b2: LEAF, spin: 12 });
    return K.end(false);
  },
};
