// 밀가루 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 밀가루: 따뜻한 흰색 + 옅은 금색 / 회복: 연둣빛 금색
const A = [[0.3, 0.23, 0.2], [1.15, 0.98, 0.86], [2.1, 1.95, 1.8]], G = [[0.34, 0.17, 0.03], [1.7, 1.0, 0.32], [2.6, 2.1, 1.15]], H = [[0.04, 0.22, 0.08], [0.42, 1.35, 0.45], [1.7, 2.4, 1.2]];
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const PUFF = (K) => (K.o.enemy ? [2.2, 1.1, 1.05] : [2.35, 2.2, 2.1]), TN = (K) => (K.o.enemy ? '*vec3(1.05,.50,.47)' : '');
const powder = (K, X, o = {}) => bills(K, X, { smoke: PUFF(K), a: A, b: G, g: 1.2, ...o });
const thin = (m, v) => { m.material.fragmentShader = m.material.fragmentShader.replace('?.62*', `?${v}*`); return m; };
// 조준을 뺀 정도 k(0 가까이 ~ 1 멀리) → 사거리 r, 부채꼴 절반 각도 h(라디안)
const FAN = (k) => ({ r: 3.2 + 3.3 * k, h: 0.76 - 0.53 * k });
const FLOWER = `float flw(vec2 p,float n){float r=length(p),a=atan(p.x,p.y);float R=.55+.42*pw(abs(cos(a*n*.5)),.7);return R-r;}`;
const withFn = (m, fn) => { m.material.fragmentShader = m.material.fragmentShader.replace('varying vec2 q;void main()', fn + 'varying vec2 q;void main()'); return m; };
// ── 팔 모델: y = 길이(0~1.1), x = 옆, z = 손바닥 쪽
export function armGeo(T, low) {
  const p = [], ix = [], tube = (rings, N) => { const b = p.length / 3; for (const [x, y, z, rx, rz] of rings) for (let i = 0; i < N; i++) { const a = (i / N) * 6.28318; p.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); } for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = b + j * N + i, e = b + j * N + ((i + 1) % N); ix.push(a, a + N, e, e, a + N, e + N); } };
  tube([[0, 0, 0, 0.13, 0.12], [0, 0.18, 0, 0.12, 0.108], [0, 0.4, 0, 0.094, 0.084], [0, 0.58, 0, 0.06, 0.054], [0, 0.66, 0, 0.084, 0.05], [0, 0.78, 0, 0.116, 0.048], [0, 0.86, 0, 0.108, 0.04], [0, 0.885, 0, 0.05, 0.018]], low ? 6 : 7);
  const S = 3; for (const [x, l] of [[-0.085, 0.19], [-0.03, 0.24], [0.028, 0.235], [0.082, 0.2]]) tube([[x, 0.835, 0, 0.03, 0.03], [x * 1.22, 0.85 + l * 0.55, 0.012, 0.026, 0.026], [x * 1.4, 0.85 + l, 0.02, 0.009, 0.009]], S);
  tube([[0.085, 0.68, 0.005, 0.034, 0.034], [0.17, 0.79, 0.03, 0.03, 0.03], [0.2, 0.9, 0.045, 0.01, 0.01]], S);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
const ARM = `vec2 arc(float k,float s){return abs(k)<1e-3?vec2(k*s*s*.5,s):vec2((1.-cos(k*s))/k,sin(k*s)/k);}
void armP(vec3 b,vec3 d,float L,float k,float cu,vec3 P,vec3 N,out vec3 w,out vec3 n){float s1=min(P.y,.84),s2=max(P.y-.84,0.);vec2 a=arc(k,s1);float th=k*s1;vec2 e=arc(k+cu,s2);a+=vec2(e.x*cos(th)+e.y*sin(th),e.y*cos(th)-e.x*sin(th));th+=(k+cu)*s2;vec3 U=vec3(0.,1.,0.),X=cross(U,d),F=d*cos(th)-U*sin(th),Y=U*cos(th)+d*sin(th);w=b+(d*a.x+U*a.y+X*P.x+F*P.z)*L;n=X*N.x+Y*N.y+F*N.z;}`;
// 반투명한 밀가루 살결. vK = 0이면 흩어짐
const FLESH = (K) => `varying vec3 vN,vV,vO;varying float vK,vS;void main(){float w=texture2D(tN,vec2(atan(vO.x,vO.z)*.32+vS*3.,vO.y*1.3-uT*.35)).r,g=texture2D(tN,vO.xy*2.4+vS*5.).a;float er=w*.65+g*.35,cut=(1.-vK)*1.1+smoothstep(.22,0.,vO.y)*.55;if(er<cut-.08)discard;vec3 n=normalize(vN),v=normalize(vV);float f=1.-max(dot(n,v),0.),ri=pw(f,2.2);vec3 c=shade(n,v,vec3(1.05,.98,.95)*(.66+.50*g),14.,.12)+c2*ri*.42+d1*pw(w,4.)*.5+d1*smoothstep(.16,0.,er-cut)*.6;c=c${TN(K)};put(c,.64+ri*.34+smoothstep(.5,.85,w)*.16,.97);}`;
function arms(K, geo, vs, inst, order = 6) { const m = K.add(geo, K.mat(ARM + `attribute vec4 iA;varying vec3 vN,vV,vO;varying float vK,vS;void main(){vO=position;vK=1.;vS=iA.w;vec3 w,n;${vs}vN=normalMatrix*n;vec4 m=modelViewMatrix*vec4(w,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, FLESH(K), { side: K.THREE.FrontSide, a: A, b: G }), inst, order); m.material.depthWrite = true; return m; }
// 회복 십자
const plus = (T) => { const s = new T.Shape(), a = 0.33; [[a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a], [-a, 1]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); const g = new T.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }); g.translate(0, 0, -0.18); return g; };
// 떠다니는 꽃잎 / 십자. path가 위치, gS가 크기
function drift(K, geo, n, path, size, col, a) {
  return K.add(geo, K.mat(`attribute vec4 iA;varying vec3 vN,vV;varying float vS;float gS;vec3 PT(vec4 A,float t){${path}}void main(){gS=1.;vec3 c=PT(iA,uT);vS=iA.w;mat3 R=rotAx(normalize(vec3(iA.x-.5,1.,iA.y-.5)*${size.up ? 'vec3(.12,1.,.12)' : 'vec3(1.)'}),uT*(1.5+iA.w*2.)+iA.z*6.28);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(c+R*position*${f3(size.s)}*gS*(.75+.5*iA.w),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying vec3 vN,vV;varying float vS;void main(){gl_FragColor=vec4(tm(shade(vN,vV,${col},30.,.5)+c1*.28),1.);}`, { solid: true, a }), { iA: many(n * 4, () => K.rnd()) }, 5);
}
const petal = (T) => { const g = new T.OctahedronGeometry(1, 1); g.scale(0.55, 0.07, 1); return g; };

export const EFFECTS = {
  // ═════ 평타 ═════
  // 조준 표시 (반복). set(k): 0 = 가깝고 넓게, 1 = 멀고 좁게
  flour_aim: (THREE, opt) => {
    const K = kit(THREE, opt, { k: 0.5, seed: 3 }, A, G), M = FAN(1).r, u = { value: K.o.k };
    const m = floor(K, M, M, `float R=(3.2+3.3*uK)/${f3(M)},h=.76-.53*uK,x=r/R;if(x>1.||abs(a)>h)discard;float w=(h-abs(a))*r*${f3(M)},e=min(w,(1.-x)*R*${f3(M)});float n=texture2D(tN,vec2(a*1.4,r*1.2-uT*.35)).r;float ln=1.-smoothstep(.04,.075,e);float cv=exp(-pw(abs(fract(x*3.-uT*.8)-.5)*8.,2.));col=c1*(.7+n*.4)+c2*ln*.25;al=max(ln*.95,.16+n*.16+cv*.12);oc=.8;`);
    m.material.uniforms.uK = u; m.material.fragmentShader = 'uniform float uK;' + m.material.fragmentShader;
    const e = K.end(true); e.set = (k) => { u.value = Math.max(0, Math.min(1, k)); }; e.fan = FAN; return e;
  },
  // 밀가루 안개를 뿌린다. opt.k = 조준을 뺀 정도
  flour_attack: (THREE, opt) => {
    const k = opt && opt.k !== undefined ? opt.k : 0.5, K = kit(THREE, opt, { ...FAN(k), y: 0.85, life: 0.75, seed: 5 }, A, G), { r, h, y, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float x=r,hd=ez(uP*1.9);float n=texture2D(tN,q*${f3(r * 0.22)}).r,m=texture2D(tN,vec2(a*1.6,r*1.3-uT*1.2)).a;float sd=smoothstep(${f3(h)},${f3(h * 0.72)},abs(a)+(n-.5)*.12);col=vec3(1.4,1.3,1.22)*(.7+.5*m)${TN(K)};al=sd*smoothstep(hd+.03,hd-.12,x)*smoothstep(1.,.9,x)*(1.-smoothstep(.6,1.,uP))*(.25+m*.5);oc=1.;`);
    const n = K.n(64, 30);
    for (let i = 0; i < n; i++) { const q = 0.25 + 0.75 * Math.sqrt((i + 0.5) / n), a = (R() * 2 - 1) * h, s = Math.min(r * 0.17, 0.24 + r * q * Math.tan(h) * 0.42) * (0.85 + 0.3 * R()), d = Math.max(0.4, r * q - s * 0.9), b = a * Math.max(0.2, 1 - (s * 0.75) / (d * h + 0.01)); X.push({ k: 'smoke', p: [0, y, 0.25], d: [Math.sin(b) * d, 0.25 * (R() - 0.35) - 0.25 * q, Math.cos(b) * d], s: [0.12, s], t: L * 0.10 * R(), l: L * (0.62 + 0.28 * R()) }); }
    for (let i = 0; i < K.n(80, 34); i++) { const a = (R() * 2 - 1) * h * 0.95, d = r * (0.35 + 0.6 * R()); X.push({ k: 'spark', p: [0, y, 0.25], d: [Math.sin(a) * d, 0.5 * R(), Math.cos(a) * d], s: 0.018, t: L * 0.1 * R(), l: L * (0.5 + 0.35 * R()), b: i % 4 === 0 }); }
    X.push({ k: 'star', p: [0, y, 0.35], s: [0.25, 0.5], l: L * 0.25, b: 1 });
    powder(K, X, { g: 2 });
    drift(K, petal(THREE), K.n(9, 5), `float k=clamp(t/uL,0.,1.),e=1.-pw(1.-k,2.);float a=(A.y*2.-1.)*${f3(h * 0.85)},d=e*${f3(r * 0.85)}*(.45+.55*A.x);gS=smoothstep(0.,.15,k)*(1.-smoothstep(.7,1.,k));return vec3(sin(a)*d,${f3(y)}+.35*sin(k*3.)-k*.3+A.w*.3,.2+cos(a)*d);`, { s: 0.11 }, 'mix(vec3(.95,.88,.80),vec3(.95,.70,.32),step(.6,vS))', G);
    return K.end(false);
  },
  // 바닥에 남는 밀가루. attack과 같은 k. life 동안 남는다
  flour_ground: (THREE, opt) => {
    const k = opt && opt.k !== undefined ? opt.k : 0.5, K = kit(THREE, opt, { ...FAN(k), life: 6, seed: 7 }, A, G), { r, h, life: L } = K.o, X = [], R = K.rnd, FD = `smoothstep(0.,.35,uT)*(1.-smoothstep(uL-1.2,uL,uT))`;
    withFn(floor(K, r, r, `vec2 p=q*${f3(r)};float e=.05,n=HT(p),nx=HT(p+vec2(e,0.))-n,nz=HT(p+vec2(0.,e))-n;float sd=min(smoothstep(0.,.45,(${f3(h)}-abs(a))*r*${f3(r)}+(n-.5)*.7),smoothstep(0.,.4,(1.-r)*${f3(r)}+(n-.5)*.6))*smoothstep(.02,.12,r);float li=clamp(.80-nx*5.5+nz*4.5,.42,1.25);float sp=step(.86,hh(dot(floor(p*17.),vec2(1.,57.))));float dr=texture2D(tN,p*.16+vec2(uT*.05,-uT*.03)).r;col=mix(vec3(.62,.54,.64),vec3(1.65,1.55,1.45),li*.9)*(.60+.45*li)+vec3(.25,.2,.12)*sp*.5+vec3(.2)*smoothstep(.55,.8,dr);col=col${TN(K)};al=smoothstep(.25,.62,sd*1.05+(n-.5)*.5)*(.80+.15*n)*${FD};oc=1.;`), `float HT(vec2 p){return texture2D(tN,p*.19).r*.62+texture2D(tN,p*.47+.3).b*.28+texture2D(tN,p*1.1).a*.10;}`);
    const at = () => { const q = r * (0.2 + 0.72 * Math.sqrt(R())), a = (R() * 2 - 1) * h * 0.8; return [Math.sin(a) * q, Math.cos(a) * q]; };
    for (let i = 0; i < K.n(20, 9); i++) { const [x, z] = at(); X.push({ k: 'smoke', p: [x, 0.16, z], d: [(R() - 0.5) * 0.5, 0.22, (R() - 0.5) * 0.5], s: [0.3, 0.6], t: R() * (L - 2.6), l: 1.7 + 0.8 * R() }); }
    for (let i = 0; i < K.n(34, 15); i++) { const [x, z] = at(); X.push({ k: 'spark', p: [x, 0.08, z], d: [(R() - 0.5) * 0.4, 0.5 + 0.5 * R(), (R() - 0.5) * 0.4], s: 0.016, t: R() * (L - 1.8), l: 0.9 + 0.6 * R(), b: i % 3 === 0 }); }
    thin(powder(K, X, { g: 0, push: 0.2 }), '.26');
    return K.end(false);
  },
  // 도트 피해 (적 몸, 반복). 피해가 들어갈 때 pulse(). opt.slow = true면 발밑이 무거워진다
  flour_dot: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.68, len: 1.9, slow: false, seed: 11 }, A, G), { r, len: Hh, slow } = K.o, X = [], R = K.rnd, uK = { value: -9 }; let now = 0;
    const m = floor(K, r * (slow ? 1.55 : 1.25), r * (slow ? 1.55 : 1.25), `float n=texture2D(tN,vec2(a*.4775+uT*${slow ? '.35' : '.15'}+r*.5,r*.6)).r;col=vec3(1.25,1.15,1.12)*(.6+.6*n)${TN(K)};al=(1.-smoothstep(.55,1.,r+(n-.5)*.5))*${slow ? '.85' : '.5'}*(.6+.5*n);oc=1.;`);
    for (let i = 0; i < K.n(20, 10); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, r * 0.75, 0.2 + R() * Hh * 0.75), d: pol(a + 1.1, 0.2, 0.3), s: [0.16, 0.36], t: R() * 2, l: 0.8 + 0.5 * R() }); }
    if (slow) for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, r * 1.1, 0.12), d: pol(a + 1.4, 0.5, 0.05), s: [0.24, 0.42], t: R() * 2, l: 1 + 0.4 * R() }); }
    for (let i = 0; i < K.n(20, 9); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.9, 0.4 + 1.5 * R()), d: [0, -0.5, 0], s: 0.017, t: R(), l: 0.5 + 0.4 * R(), b: i % 3 === 0 });
    const b = thin(powder(K, X, { loop: 1, g: 0, push: 0.4 }), '(.40+.5*exp(-max(uT-uK,0.)*5.))'); b.material.uniforms.uK = uK; b.material.fragmentShader = 'uniform float uK;' + b.material.fragmentShader;
    const e = K.end(true), up = e.update; e.update = (t, d) => up((now = t), d); e.pulse = () => { uK.value = now; }; return e;
  },
  // 지속 회복 (아군 몸, 반복)
  flour_heal: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, len: 2, seed: 13 }, H, G), { r, len: Hh } = K.o, X = [], R = K.rnd;
    withFn(floor(K, r * 1.15, r * 1.15, `float s=uT*.35;vec2 p=mat2(cos(s),sin(s),-sin(s),cos(s))*q;float f=flw(p*1.02,6.),f2=flw(p*1.75,6.),n=texture2D(tN,vec2(a*.4775+uT*.1,r*.5-uT*.4)).r;float l1=exp(-pw(abs(f)*30.,2.)),l2=exp(-pw(abs(f2)*18.,2.));float wv=exp(-pw(abs(r-fract(uT*.7))*12.,2.))*(1.-fract(uT*.7));col=c1*(.5+n*.5)+c2*(l1+l2)*.3+d1*wv*.6;al=max(l1*.9,l2*.7)+smoothstep(0.,.1,f)*.24+wv*.5*step(r,.98);oc=.55;`), FLOWER);
    ribbon(K, many(K.n(4, 2), (i) => [i / 4, i / 4, 0, i % 2]).flat(), K.n(28, 15), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*4.2-uT*2.6;float R=${f3(r * 0.95)}*(1.-.2*u);return vec3(cos(a)*R,.05+u*${f3(Hh)},sin(a)*R);}`, `.10*sin(3.14159*u)`, { frag: `float n=texture2D(tN,vec2(q.x*.8-uT*.7,vI)).r;float c=exp(-y*y*26.),g=exp(-y*y*5.)*(1.-y);put(a1*1.1+a2*c*c*.45,(c+g*.5)*(.3+n)*sin(3.14159*q.x),.45);` });
    drift(K, plus(THREE), K.n(6, 4), `float k=fract(A.x+t*.55);gS=smoothstep(0.,.2,k)*(1.-smoothstep(.7,1.,k));float a=A.y*6.28318+k*.9;return vec3(cos(a)*${f3(r * 0.75)},.25+k*${f3(Hh - 0.2)},sin(a)*${f3(r * 0.75)});`, { s: 0.12, up: 1 }, 'vec3(.22,.72,.16)', H);
    drift(K, petal(THREE), K.n(9, 5), `float k=fract(A.x+t*.38);gS=smoothstep(0.,.2,k)*(1.-smoothstep(.75,1.,k));float a=A.y*6.28318+k*2.6;return vec3(cos(a)*${f3(r)}*(.8+.3*A.z),${f3(Hh)}*(1.05-k),sin(a)*${f3(r)}*(.8+.3*A.z));`, { s: 0.1 }, 'vec3(.95,.90,.78)', G);
    for (let i = 0; i < K.n(24, 11); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.85 * R(), 0.1), d: [0, Hh * (0.6 + 0.4 * R()), 0], s: 0.022, t: R() * 2, l: 0.8 + 0.6 * R(), b: i % 2 });
    X.push({ k: 'glow', p: [0, 0.9, 0], s: 0.95, t: 5e5, l: 1e6 }); bills(K, X, { loop: 1, g: 0, push: -0.3 });
    return K.end(true);
  },
  // ═════ 스타파워 2: 디버프 제거 순간 ═════
  flour_cleanse: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.15, len: 2, life: 0.75, seed: 17 }, G, H), { r, len: Hh, life: L } = K.o, X = [], R = K.rnd;
    withFn(floor(K, r, r, `float o=ez(uP*2.8),f=1.-smoothstep(.5,1.,uP);float w=flw(q/max(o,.02),8.),w2=flw(q/max(o,.02)*1.7,8.),n=texture2D(tN,q*.6).r;float l1=exp(-pw(abs(w)*24.,2.)),l2=exp(-pw(abs(w2)*15.,2.));col=c1*(.5+.5*n)+c2*(l1+l2)*.4;al=(max(l1,l2*.8)+smoothstep(0.,.12,w)*.4)*f;oc=.6;`), FLOWER);
    ring(K, r, { life: L * 0.7, h: 0.3, w: 0.5, seg: 40 });
    // 떨어져 나가는 어두운 디버프 조각
    debris(K, new THREE.OctahedronGeometry(1, 0).scale(0.5, 1, 0.35), fling(K, K.n(14, 8), r * 0.95, { v: 4, s: 0.1, life: L * 0.7, hot: 0.2 }), { y: 1.1, g: 8, base: [0.1, 0.06, 0.13], spin: 12 });
    drift(K, petal(THREE), K.n(16, 9), `float k=clamp(t/uL,0.,1.),e=1.-pw(1.-k,2.4);gS=smoothstep(0.,.1,k)*(1.-smoothstep(.65,1.,k));float a=A.y*6.28318+e*1.5;return vec3(cos(a)*${f3(r * 0.9)}*e*(.5+.5*A.x),.4+A.z*1.4+e*.7,sin(a)*${f3(r * 0.9)}*e*(.5+.5*A.x));`, { s: 0.14 }, 'mix(vec3(.96,.92,.84),vec3(.95,.72,.34),step(.5,vS))', G);
    X.push({ k: 'star', p: [0, 1.1, 0], s: [0.35, 0.95], l: L * 0.45 }, { k: 'glow', p: [0, 1, 0], s: [0.6, 1.3], l: L });
    for (let i = 0; i < K.n(34, 15); i++) X.push({ k: 'spark', p: [0, 0.6, 0], d: pol(R() * 6.283, r * 0.85 * R(), Hh * (0.3 + 0.6 * R())), s: 0.026, t: 0.05 * R(), l: L * (0.5 + 0.4 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 0.8, push: 0.7 });
    return K.end(false);
  },
  // ═════ 궁극기 ═════
  // 땅에서 솟아 내려치는 거대한 밀가루 팔들. scene 원점에 두고 매 프레임 follow(시전자 x, z)를 부르면 범위가 따라다닌다
  // onHit = (x, z) => {}: 팔이 바닥을 때리는 순간마다 그 위치로 불린다
  flour_ult: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 6.4, life: 5, seed: 19 }, A, G), { r, life: L } = K.o, X = [], R = K.rnd, n = K.n(14, 8), T = 1.25, HP = 0.47, fr = (v) => v - Math.floor(v), O = many(n, () => new THREE.Vector2(0, 0)), uO = { value: O }, AI = [];
    // i번째 팔의 c번째 내려치기 자리. 셰이더와 같은 식
    const spot = (i, c) => { const a = i * 2.39996 + c * 1.9, d = r * (0.27 + 0.56 * Math.sqrt(fr(i * 0.61803 + c * 0.41421))), LL = r * (0.80 + 0.18 * fr(i * 0.37 + c * 0.73)); return { x: Math.cos(a) * d, z: Math.sin(a) * d, a: a + (i % 2 ? 1.35 : -1.35), L: LL }; };
    const fl = floor(K, r, r, `float g=ez(uT*2.4),io=g*(1.-smoothstep(uL-.6,uL,uT));float n=texture2D(tN,q*.9+vec2(uT*.02,0.)).r,m=texture2D(tN,vec2(a*.4775+r*.8+uT*.10,r*.7-uT*.12)).a;float ln=exp(-pw(abs(r-.965)*50.,2.))+exp(-abs(r-.96)*16.)*.3*step(r,.98);float sw=smoothstep(.42,.75,n*.6+m*.45);col=(mix(vec3(.42,.36,.42),vec3(1.45,1.36,1.28),sw)+vec3(.1)*m)${TN(K)};col=mix(col,c1*1.2+d1*.3,clamp(ln,0.,1.));al=max(ln,(.34+sw*.42)*(1.-smoothstep(.88,.98,r)))*io*step(r/max(g,.02),1.);oc=.95;`);
    const am = arms(K, armGeo(THREE, K.low), `float i=iA.x,tt=uT/${f3(T)}-i/${f3(n)},c=floor(tt),ph=tt-c,st=(c+i/${f3(n)})*${f3(T)};float a=i*2.39996+c*1.9,d=${f3(r)}*(.27+.56*sqrt(fract(i*.61803+c*.41421))),L=${f3(r)}*(.80+.18*fract(i*.37+c*.73));if(c<0.||st+${f3(T * 0.9)}>uL+.05){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e_=a+(mod(i,2.)>.5?1.35:-1.35);vec3 D=vec3(cos(e_),0.,sin(e_)),b=vec3(cos(a),0.,sin(a))*d-D*L*.70;float g=ez(ph/.26),k=mix(.35,-.62,smoothstep(.08,.34,ph)),s=clamp((ph-.35)/.12,0.,1.);k=mix(k,2.52,s*s*s*(4.-3.*s));k+=.07*sin(max(ph-.47,0.)*60.)*exp(-max(ph-.47,0.)*18.)*step(.47,ph);float cu=mix(1.4,-.9,smoothstep(.1,.33,ph));cu=mix(cu,.5,smoothstep(.44,.58,ph));vK=smoothstep(0.,.14,ph)*(1.-smoothstep(.70,.98,ph));b.xz+=uO[int(i+.5)];b.y=-.35-(1.-g)*L*.75;armP(b,D,L*(.8+.2*g),k+sin(uT*3.+i*2.)*.04,cu,position*vec3(1.28,1.,1.28),normal,w,n);w.y=max(w.y,-.1);`, { iA: many(n, (i) => [i, 0, 0, R()]).flat() });
    for (let i = 0; i < n; i++) for (let c = 0; c < 8; c++) { const s0 = (c + i / n) * T; if (s0 + T * 0.9 > L + 0.05) break; const s = spot(i, c), t = s0 + HP * T, bx = s.x - Math.cos(s.a) * s.L * 0.7, bz = s.z - Math.sin(s.a) * s.L * 0.7, m = L > 5.5 ? 2 : K.n(3, 2); for (let j = 0; j < m; j++) { const a = (j / m) * 6.283 + R(); X.push({ k: 'smoke', p: [s.x, 0.2, s.z], d: pol(a, 0.9, 0.3 * R()), s: [0.35, 0.85], t: t + 0.01 * j, l: 0.5 + 0.12 * R() }); } X.push({ k: 'star', p: [s.x, 0.3, s.z], s: [0.35, 0.75], t, l: 0.16, b: 1 }); for (let j = 0; j < (L > 5.5 ? 0 : 1); j++) X.push({ k: 'spark', p: [s.x, 0.2, s.z], d: pol(R() * 6.283, 0.9, 0.5 + 0.5 * R()), s: 0.028, t, l: 0.4, b: j % 2 }); if (Math.hypot(bx, bz) > 0.9) X.push({ k: 'smoke', p: [bx, 0.15, bz], d: [0, 0.3, 0], s: [0.3, 0.6], t: s0, l: 0.55 }); while (AI.length < X.length) AI.push(i); }
    const pw_ = powder(K, X, { g: 2, push: 0.5 }); pw_.geometry.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(AI), 1));
    // 바닥을 때릴 때마다 퍼지는 고리
    const Q = []; for (let i = 0; i < n; i++) for (let c = 0; c < 8; c++) { const s0 = (c + i / n) * T; if (s0 + T * 0.9 > L + 0.05) break; const s = spot(i, c); Q.push(s.x, s.z, s0 + HP * T, i); }
    const pl = new THREE.PlaneGeometry(2, 2); pl.rotateX(-Math.PI / 2); const rg = K.add(pl, K.mat(`attribute vec4 iA;varying vec2 q;varying float vK;void main(){q=position.xz;vK=(uT-iA.z)/.42;if(vK<0.||vK>1.){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=projectionMatrix*modelViewMatrix*vec4(iA.x+q.x*1.5+uO[int(iA.w+.5)].x,.05,iA.y+q.y*1.5+uO[int(iA.w+.5)].y,1.);}`, `varying vec2 q;varying float vK;void main(){float r=length(q),R=.2+.78*ez(vK);float e=exp(-pw(abs(r-R)*13.,2.))+smoothstep(R,R-.5,r)*step(r,R)*.25;put(c1*1.1+d1*.6+c2*e*.3,e*(1.-vK)*step(r,1.),.6);}`), { iA: Q }, 3);
    for (const m of [am, pw_, rg]) { m.material.uniforms.uO = uO; m.material.vertexShader = `uniform vec2 uO[${n}];` + m.material.vertexShader; }
    pw_.material.vertexShader = 'attribute float iD;' + pw_.material.vertexShader.replace('p.y=max(p.y,.05);', 'p.y=max(p.y,.05);p.xz+=uO[int(iD+.5)];');
    // 새로 솟는 팔만 지금 위치(움직이는 방향으로 조금 앞)를 기준으로 삼는다. 이미 솟은 팔은 그 자리에 남는다
    const e = K.end(false), up = e.update, cy = many(n, () => -1), done = new Set(); let cx = 0, cz = 0, vx = 0, vz = 0, px = null, pz = 0, last = 0;
    e.follow = (x, z) => { cx = x; cz = z; if (px === null) { px = x; pz = z; } };
    e.onHit = null; e.strikes = Q;
    e.update = (t, dt) => { const d = Math.max(1e-3, t - last); if (px !== null && t > last) { const k = 1 - Math.exp(-8 * d); vx += ((cx - px) / d - vx) * k; vz += ((cz - pz) / d - vz) * k; px = cx; pz = cz; } last = t; fl.position.set(cx, 0, cz); for (let i = 0; i < n; i++) { const c = Math.floor(t / T - i / n); if (c !== cy[i]) { cy[i] = c; O[i].set(cx + vx * HP * T, cz + vz * HP * T); } } if (e.onHit) for (let j = 0; j < Q.length; j += 4) if (!done.has(j) && t >= Q[j + 2]) { done.add(j); e.onHit(Q[j] + O[Q[j + 3]].x, Q[j + 1] + O[Q[j + 3]].y); } return up(t, dt); };
    return e;
  },
  // 팔들이 연꽃처럼 시전자를 감싸 지킨다 (무적). ult와 같은 life. 공격을 막으면 hit()
  flour_guard: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.35, life: 5, seed: 23 }, A, G), { r, life: L } = K.o, X = [], R = K.rnd, n = K.n(12, 7), uK = { value: -9 }; let now = 0;
    withFn(floor(K, r * 1.35, r * 1.35, `float g=ez(uT*3.)*(1.-smoothstep(uL-.4,uL,uT)),s=uT*.2;vec2 p=mat2(cos(s),sin(s),-sin(s),cos(s))*q/max(g,.02);float w=flw(p*1.02,8.),w2=flw(p*1.6,8.),n=texture2D(tN,q*.5+uT*.03).r;float l1=exp(-pw(abs(w)*26.,2.)),l2=exp(-pw(abs(w2)*17.,2.));col=vec3(.85,.78,.75)*(.5+.6*n)${TN(K)}+d1*(l1+l2)*.9;al=(max(l1,l2*.8)+smoothstep(0.,.1,w)*.42)*g;oc=.85;`), FLOWER);
    const m = arms(K, armGeo(THREE, K.low), `float i=iA.x,rw=mod(i,2.),a=i*${f3(6.28318 / n)}+sin(uT*.8+i)*.05,g=ez(clamp((uT-iA.y)*2.2,0.,1.)),hk=exp(-max(uT-uK,0.)*6.);vec3 D=vec3(-cos(a),0.,-sin(a));float L=(rw>.5?2.75:2.2)*(.6+.4*g);float k=(rw>.5?.92:1.05)+sin(uT*1.6+i*1.3)*.07+hk*.18;float cu=(rw>.5?.7:-1.5)+sin(uT*2.1+i)*.15;vK=smoothstep(0.,.5,g)*(1.-smoothstep(uL-.45,uL-.02,uT));vec3 b=-D*${f3(r)}*(rw>.5?.78:1.08);b.y=-.12-(1.-g)*1.6;if(rw<.5){k=-k*.62;}armP(b,D,L,k,cu,position,normal,w,n);`, { iA: many(n, (i) => [i, 0.02 * i, 0, R()]).flat() });
    m.material.uniforms.uK = uK; m.material.vertexShader = 'uniform float uK;' + m.material.vertexShader; m.material.fragmentShader = 'uniform float uK;' + m.material.fragmentShader.replace('put(c,', 'c+=(d1+c2*.4)*exp(-max(uT-uK,0.)*6.)*.9;put(c,');
    for (let i = 0; i < K.n(22, 11); i++) { const a = R() * 6.283, f = i < 8; X.push({ k: 'smoke', p: pol(a, r * 0.8, 0.15), d: pol(a + 0.5, f ? 0.6 : 0.25, 0.25), s: [0.28, 0.55], t: f ? 0.05 * R() : R() * (L - 1.4), l: 0.9 + 0.4 * R() }); }
    for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.9, 0.1), d: [0, 1.6 + 0.8 * R(), 0], s: 0.022, t: R() * (L - 1.2), l: 0.8 + 0.4 * R(), b: i % 2 });
    thin(powder(K, X, { g: 0, push: 0 }), '.45');
    const e = K.end(false), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = () => { uK.value = now; }; return e;
  },
  // ═════ 가젯 1: 허무의 찜기 ═════
  // 적을 만두 찜기에 가둔다. life 끝에 뚜껑이 튀어 오른다
  flour_steamer: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.98, len: 2.05, life: 3, seed: 29 }, A, G), { r, len: Hh, life: L } = K.o, X = [], R = K.rnd, SH = `float bp=exp(-max(uT-.34,0.)*9.)*sin(max(uT-.34,0.)*42.)*.06*step(.34,uT)+sin(uT*31.)*.012*step(.9,fract(uT*.8))*2.;`;
    // 몸통. 2단 대나무 통이 아래에서 솟는다
    const body = [[0.9, 0], [1.0, 0], [1.0, 0.44], [1.05, 0.45], [1.05, 0.5], [0.97, 0.51], [0.97, 0.94], [1.03, 0.95], [1.03, 1.0], [0.9, 1.0], [0.9, 0.9]], W = (h) => `varying vec3 vN,vV,vO;void main(){vec3 o=vO;float a=atan(o.x,o.z),y=o.y;float n=texture2D(tN,vec2(a*1.9,y*.7)).a,n2=texture2D(tN,vec2(a*.4775,y*3.)).r;${h}vec3 c=shade(vN,vV,b*(.62+.55*n),22.,.35);c+=c1*.05+d1*pw(1.-abs(dot(normalize(vN),normalize(vV))),3.)*.25;c=c${TN(K)};if(uT>uL-.16&&texture2D(tN,o.xy*.6+o.z).r<(uT-uL+.16)*7.)discard;gl_FragColor=vec4(tm(c),1.);}`;
    K.add(new THREE.LatheGeometry(body.map(([x, y]) => new THREE.Vector2(x, y)), K.n(30, 18)), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;${SH}float g=ez(uT*5.);vec3 p=position*vec3(${f3(r)},${f3(Hh * 0.86)}*g,${f3(r)});p.x+=bp*p.y;vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      W(`float bd=max(smoothstep(.025,.0,abs(y-.475)-.03),smoothstep(.025,0.,abs(y-.975)-.03));bd=max(bd,smoothstep(.03,.0,y-.03));float st=abs(fract(a*7.0028)-.5);vec3 b=mix(vec3(.62,.36,.14),vec3(.80,.55,.26),n2);b*=.62+.38*smoothstep(.02,.10,st);float ti=smoothstep(.055,.03,abs(fract(a*.9549+.25)-.5)*1.0472)*(1.-bd);b=mix(b,vec3(.85,.62,.32)*(.6+.4*step(.5,fract(y*18.))),ti);b=mix(b,vec3(.44,.21,.07),bd);`), { solid: true }), null, 4);
    // 뚜껑: 엮은 대나무 지붕. 떨어져 덮이고 끝에 튀어 오른다
    K.add(new THREE.LatheGeometry([[1.09, -0.02], [1.09, 0.1], [0.98, 0.12], [0.8, 0.2], [0.5, 0.28], [0.17, 0.32], [0.17, 0.38], [0.12, 0.42], [0.001, 0.42]].map(([x, y]) => new THREE.Vector2(x, y)), K.n(30, 18)), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;${SH}float t=clamp((uT-.12)/.22,0.,1.),dn=1.-t*t,e=max(uT-uL+.34,0.),y=${f3(Hh * 0.86)}+dn*3.2+e*7.-e*e*9.+abs(bp)*1.4;mat3 M=rotAx(vec3(.3,0.,1.),e*5.+dn*.35);vec3 p=M*(position*${f3(r)});p.y+=y;p.x+=bp*2.+e*1.4;p*=step(.12,uT);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      W(`float rr=length(o.xz);vec2 g=o.xz*8.5,id=floor(g),f=fract(g)-.5;float od=mod(id.x+id.y,2.);float bl=od>.5?abs(f.x):abs(f.y);vec3 b=mix(vec3(.66,.42,.18),vec3(.88,.66,.36),n2)*(.55+.55*smoothstep(.5,.2,bl));float bd=max(smoothstep(.95,.98,rr),smoothstep(.20,.17,rr));bd=max(bd,smoothstep(.03,.0,abs(o.x)-.055)*step(.2,rr));bd=max(bd,smoothstep(.03,.0,abs(o.z)-.055)*step(.2,rr));b=mix(b,vec3(.44,.21,.07),bd);`), { solid: true }), null, 4);
    withFn(floor(K, r * 1.6, r * 1.6, `float g=ez(uT*4.)*(1.-smoothstep(uL-.3,uL,uT));float w=flw(q*1.02,10.),n=texture2D(tN,q*.7).r,l1=exp(-pw(abs(w)*24.,2.));col=vec3(.88,.81,.77)*(.55+.55*n)${TN(K)}+d1*l1*.8;al=(l1+smoothstep(0.,.12,w)*.6)*g;oc=.95;`), FLOWER);
    for (let i = 0; i < K.n(34, 16); i++) { const a = R() * 6.283, f = i % 3; X.push({ k: 'smoke', p: f ? pol(a, r * 0.95, Hh * 0.88) : pol(a, r * 0.4, Hh * 1.15), d: f ? pol(a, 0.45, 0.45 + 0.3 * R()) : [0, 0.9, 0], s: [0.12, 0.42], t: 0.36 + R() * (L - 1.5), l: 0.8 + 0.3 * R() }); }
    for (let i = 0; i < K.n(12, 6); i++) { const a = (i / 12) * 6.283; X.push({ k: 'smoke', p: pol(a, r, 0.12), d: pol(a, 0.65, 0.12), s: [0.22, 0.5], t: i % 2 ? 0 : 0.33, l: 0.5 }); X.push({ k: 'smoke', p: pol(a, 0.3, Hh * 0.8), d: pol(a, 0.8, 0.6), s: [0.3, 0.75], t: L - 0.34, l: 0.33 }); }
    for (let i = 0; i < K.n(24, 11); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r, Hh * 0.85), d: pol(R() * 6.283, 0.6, 0.3 + 0.6 * R()), s: 0.024, t: i < 12 ? 0.34 : L - 0.34, l: 0.33, b: i % 2 });
    thin(powder(K, X, { g: 1, push: 0.3 }), '.5');
    return K.end(false);
  },
  // ═════ 가젯 2: 허무의 안개 ═════
  flour_fog: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 5.2, life: 4.5, seed: 31 }, A, G), { r, life: L } = K.o, X = [], R = K.rnd, GR = `ez(uT*1.7)`, FD = `(1.-smoothstep(uL-1.2,uL,uT))`;
    ring(K, r, { life: 0.75, h: 0.9, w: r * 0.36, a: G });
    // 층층이 흐르는 안개
    const g = new THREE.CircleGeometry(1, K.n(44, 28)); g.rotateX(-Math.PI / 2);
    K.add(g, K.mat(`attribute vec4 iA;varying vec2 q;varying float vI,vR;void main(){q=position.xz;vI=iA.x;vR=${GR};float y=.06+iA.x*.44+sin(q.x*4.+uT*.9+iA.x*2.)*.05*iA.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*${f3(r)}*vR*(1.-iA.x*.03),y,q.y*${f3(r)}*vR*(1.-iA.x*.03),1.);}`,
      `varying vec2 q;varying float vI,vR;void main(){float r=length(q),s=.25-.12*vI,cs=cos(uT*s*.25*(vI-1.5)),sn=sin(uT*s*.25*(vI-1.5));vec2 p=mat2(cs,sn,-sn,cs)*q*${f3(r * 0.13)}*(1.+vI*.22)+vI*.37;float w=texture2D(tN,p*.5+uT*.012).r;float n=texture2D(tN,p+w*.35+vec2(uT*.018,-uT*.012)).r*.65+texture2D(tN,p*2.1-w*.4).b*.35,n2=texture2D(tN,p+w*.35+vec2(.03,.035)).r*.65+texture2D(tN,p*2.1-w*.4+vec2(.05,.06)).b*.35;float li=clamp(.75+(n-n2)*3.4,.35,1.3);float d=smoothstep(.30+vI*.06,.72+vI*.04,n);float ed=1.-smoothstep(.72,1.,r+(n-.5)*.35);float ln=vI<.5?exp(-pw(abs(r-.975)*55.,2.)):0.;vec3 c=mix(vec3(.62,.55,.66),vec3(1.5,1.42,1.36),li*.85)*(.55+.45*li)${TN(K)};c=mix(c,c1*1.1+d1*.3,ln);put(c,max((vI<.5?.42+d*.45:d*.62)*ed,ln*.9)*${FD},1.);}`), { iA: many(K.n(4, 3), (i) => [i, 0, 0, 0]).flat() }, 6);
    for (let i = 0; i < K.n(34, 16); i++) { const a = (i / K.n(34, 16)) * 6.283 + R() * 0.2; X.push({ k: 'smoke', p: pol(a, 0.4, 0.5), d: pol(a, (r - 1) * (0.55 + 0.45 * R()), 0.25 * R()), s: [0.35, 0.95], t: 0.03 * R(), l: 0.9 + 0.4 * R() }); }
    for (let i = 0; i < K.n(38, 17); i++) { const a = R() * 6.283, d = (r - 0.9) * Math.sqrt(R()); X.push({ k: 'smoke', p: pol(a, d, 0.5 + 0.7 * R()), d: pol(a + 1.6, 0.8, 0.2), s: [0.65, 1.05], t: 0.45 + R() * (L - 2.7), l: 1.6 + 0.6 * R() }); }
    for (let i = 0; i < K.n(60, 26); i++) { const a = R() * 6.283, d = r * 0.9 * Math.sqrt(R()); X.push({ k: 'spark', p: pol(a, d, 0.2 + 1.2 * R()), d: pol(a + 1.4, 0.7, 0.3 * (R() - 0.5)), s: 0.018, t: 0.3 + R() * (L - 1.9), l: 1 + 0.5 * R(), b: i % 3 === 0 }); }
    thin(powder(K, X, { g: 0, push: 0.3 }), '.58');
    return K.end(false);
  },
  // 안개에 걸린 플레이어의 화면을 뿌옇게 (반복, 화면 전체). scene 아무 데나 넣고 set(0~1)
  flour_blind: (THREE, opt) => {
    const K = kit(THREE, opt, { k: 1, seed: 37 }, A, G), u = { value: K.o.k };
    const m = K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
      `uniform float uK;varying vec2 q;void main(){float r=length(q*vec2(.9,.95));vec2 p=q*.24;float w=texture2D(tN,p*.7+uT*.02).r,n=texture2D(tN,p+w*.4+vec2(uT*.03,uT*.012)).r,n2=texture2D(tN,p*1.9-w*.3-vec2(uT*.025,0.)).b,d=n*.6+n2*.4;float a=smoothstep(.15,1.15,r+(d-.5)*.9)*.95+smoothstep(.45,.75,d)*.32+.14;vec3 c=mix(vec3(.78,.71,.78),vec3(1.5,1.42,1.35),clamp(d*1.2+.1,0.,1.))*.95;put(c,clamp(a*uK,0.,.96),1.);}`, { u: { uK: u } }), null, 999);
    m.material.depthTest = false; const e = K.end(true); e.set = (k) => { u.value = Math.max(0, Math.min(1, k)); }; return e;
  },
};
