// 나이테 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 나이테: 시간을 나이테에 새기는 숲지기. 이끼 초록과 호박빛 수액
const LF = [[0.008, 0.05, 0.008], [0.26, 1.0, 0.13], [1.35, 2.35, 0.7]], SP = [[0.22, 0.075, 0], [1.75, 0.82, 0.1], [2.6, 1.95, 0.8]];
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
// 색이 곧 기술의 뜻이라 상대 색(enemy)이어도 색을 바꾸지 않고, 발밑에 붉은 고리만 더한다
const KT = (T, opt, def, a, b) => { const K = kit(T, { ...(opt || {}), enemy: false }, def, a, b); K.foe = !!(opt && opt.enemy); return K; };
const at = (y) => `gS=1.;return vec3(0.,${f3(y)},0.);`;
// 빛나는 구. C = 중심 위치를 돌려주는 GLSL (i = 번호, gS = 크기). iA = 번호, 색(0 = a, 1 = b)
function ball(K, r, C, { list = [[0, 0]], a, b, order = 9, det } = {}) {
  return K.add(new K.THREE.IcosahedronGeometry(1, det ?? (K.low ? 3 : 5)), K.mat(`attribute vec4 iA;varying vec3 vN,vV,vO;varying float vC;float gS;vec3 CC(float i,float t){${C}}void main(){gS=1.;vec3 c=CC(iA.x,uT);vO=position;vC=iA.y;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(c+position*${f3(r)}*gS*(1.+.03*sin(uT*31.+iA.x*2.)),1.);vV=-m.xyz;gl_Position=gS<.002?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
    `varying vec3 vN,vV,vO;varying float vC;void main(){vec3 a0=mix(c0,d0,vC),a1=mix(c1,d1,vC),a2=mix(c2,d2,vC);float f=max(dot(normalize(vN),normalize(vV)),0.),t=uT*1.6;float w=texture2D(tN,vO.xy*.4+t*.11).r,n=texture2D(tN,vO.xy*.55+vec2(t*.23,-t*.17)+w*.45).a,m=texture2D(tN,vO.zy*.55-vec2(t*.2,t*.26)+w*.4).a;float s=exp(-abs(n-.5)*20.)+exp(-abs(m-.5)*20.);float co=pw(f,9.);put(a0*1.6+a1*(.16+s*.62+pw(1.-f,2.)*.75)+a2*(co*1.3+s*s*.22+pw(1.-f,5.)*.6),1.,.97);}`, { a, b, side: K.THREE.FrontSide }), { iA: list.map((v) => [v[0], v[1], 0, 0]).flat() }, order);
}
// 구 둘레의 기운. flow > 0 밖으로 뿜음, < 0 안으로 빨아들임. tw = 휘감는 정도
function halo(K, size, C, { list = [[0, 0, 1]], a, b, tw = 1.2, core = 0.34, order = 8, amt = 1, push = 0 } = {}) {
  return K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA;varying vec2 q;varying float vC,vF;float gS;vec3 CC(float i,float t){${C}}void main(){gS=1.;q=position.xy;vC=iA.y;vF=iA.z;vec4 m=modelViewMatrix*vec4(CC(iA.x,uT),1.);m.xy+=q*${f3(size)}*gS;m.z+=${f3(push)};gl_Position=gS<.002?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
    `varying vec2 q;varying float vC,vF;void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x);vec3 a0=mix(c0,d0,vC),a1=mix(c1,d1,vC),a2=mix(c2,d2,vC);float l=log(r+.06);float n=texture2D(tN,vec2(a*.4775+l*${f3(tw)}*sign(vF)+uT*.5,l*.55-uT*.62*vF)).a,m=texture2D(tN,vec2(a*.955+l*${f3(tw * 1.5)}*sign(vF)+uT*.8,l*.8-uT*.95*vF)).g;float s=smoothstep(.46,.84,n*.6+m*.5),fa=pw(1.-r,1.5),c=exp(-pw(r/${f3(core)},2.)*1.6);put(a0*.8+a1*(c+s*1.2)+a2*(c*c*.7+pw(s,4.)*.35),(c*.85+s*fa*1.15+fa*fa*.35)*${f3(amt)},.42);}`, { a, b }), { iA: list.map((v) => [v[0], v[1], v[2] ?? 1, 0]).flat() }, order);
}
// 번개. 중심 둘레 r0에서 r1까지 튄다
function bolts(K, n, r0, r1, C, w, { seg, a, b, env = '1.', rate = 20, flat = 0 } = {}) {
  return ribbon(K, many(n, (i) => [K.rnd(), i, 0, i % 4 === 0 ? 1 : 0]).flat(), seg || K.n(11, 7), `float gS;vec3 CC(float i,float t){${C}}vec3 P(float u,vec4 A,float st){gS=1.;vec3 c=CC(0.,uT);float a=hh(st*1.7+A.y*3.1)*6.28318,e=(hh(st*2.3+A.y*5.7)*2.-1.)*${flat ? '.25' : '.95'};vec3 d=normalize(vec3(cos(a),e,sin(a))),x=normalize(cross(d,vec3(.1,1.,.2)));float q=mix(${f3(r0)},${f3(r1)}*(.65+.35*hh(st+A.y)),u);vec3 p=c+(d*q+x*sin(u*2.6)*${f3((r1 - r0) * 0.22)}+(jit(u,A.x,st,7.)+jit(u,A.x+2.,st,15.)*.4)*${f3((r1 - r0) * 0.42)}*u)*gS;p.y=max(p.y,.06);return p;}`, `${f3(w)}*(1.-.65*u)*(${env})*step(.28,hh(st*3.3+iA.y*1.9))`, { a, b, rate, frag: `float c=exp(-y*y*55.),g=exp(-y*y*5.)*(1.-y);put(a1*1.1+a2*c*1.05,(c+g*.5)*pw(1.-q.x,.45)*smoothstep(0.,.05,q.x),.4);` });
}
const foeRing = (K, r) => { if (K.foe) floor(K, r, r, `float e=exp(-pw(abs(r-.9)*24.,2.));col=vec3(2.,.12,.1);al=e*.85+(1.-smoothstep(.0,.9,r))*.14;oc=.6;`); };

const smooth = `float ss(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}`;
/* 뿌리 경로 계산. 뿌리마다 따로 벽에 튕긴다 (서버 판정에도 같은 함수를 쓰면 그림과 맞는다)
   dir = 쏘는 각도(0 = +Z), count = 뿌리 수, gap = 시작 간격, spread = 벌어지는 각도, len = 총 길이, boxes = 벽 [{ x, z, w, d }] (x, z는 가운데) */
export function rootPaths({ x = 0, z = 0, dir = 0, count = 4, gap = 1.15, spread = 0.5, len = 8, w = 0.85, boxes = [], maxBounce = 3 } = {}) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const k = count > 1 ? i / (count - 1) - 0.5 : 0, a = dir + k * spread, o = k * gap * (count - 1); let px = x + Math.cos(dir) * o, pz = z - Math.sin(dir) * o, dx = Math.sin(a), dz = Math.cos(a), left = len; const P = [[px, pz]];
    for (let b = 0; b <= maxBounce && left > 0.01; b++) {
      let best = left, nx = 0, nz = 0;
      for (const q of boxes) {
        const hx = q.w / 2 + w * 0.42, hz = q.d / 2 + w * 0.42, tx1 = dx ? (q.x - hx - px) / dx : -1e9 * Math.sign(px - (q.x - hx) || 1), tx2 = dx ? (q.x + hx - px) / dx : 1e9 * Math.sign(q.x + hx - px || 1), tz1 = dz ? (q.z - hz - pz) / dz : -1e9 * Math.sign(pz - (q.z - hz) || 1), tz2 = dz ? (q.z + hz - pz) / dz : 1e9 * Math.sign(q.z + hz - pz || 1);
        const ax = Math.min(tx1, tx2), az = Math.min(tz1, tz2), t0 = Math.max(ax, az), t1 = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
        if (t0 > 1e-4 && t0 < t1 && t0 < best) { best = t0; nx = ax > az ? 1 : 0; nz = 1 - nx; }
      }
      px += dx * best; pz += dz * best; left -= best; P.push([px, pz]); if (!nx && !nz) break; if (nx) dx = -dx; else dz = -dz;
    }
    out.push(P);
  }
  return out;
}
// 경로를 고르게 나눈다: [x, z, 옆방향x, 옆방향z, 지나온 길이]
function sample(P, n) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const T = L[L.length - 1] || 1, S = many(n + 1, (i) => (i / n) * T); for (let i = 1; i < P.length - 1; i++) { let b = 1; for (let j = 1; j < n; j++) if (Math.abs(S[j] - L[i]) < Math.abs(S[b] - L[i])) b = j; S[b] = L[i]; } S.sort((a, b) => a - b);
  const dirAt = (s) => { let i = 1; while (i < P.length - 1 && s > L[i]) i++; const l = L[i] - L[i - 1] || 1; return [(P[i][0] - P[i - 1][0]) / l, (P[i][1] - P[i - 1][1]) / l, i]; };
  return { T, L, pts: S.map((s) => { const [ux, uz, i] = dirAt(s), a = dirAt(Math.max(0, s - 0.02)), b = dirAt(s + 0.02), k = s - L[i - 1], mx = a[0] + b[0], mz = a[1] + b[1], l = Math.hypot(mx, mz) || 1; return [P[i - 1][0] + ux * k, P[i - 1][1] + uz * k, mz / l, -mx / l, s]; }) };
}
// 초록 나비. 항목: [x, y, z, 크기, 위상, 시작, 떠도는 반지름, 색 0 초록 1 호박]
function flies(K, list, { life, order = 12 } = {}) {
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute([0, 0, -1, 1, 0, -1, 1, 0, 1, 0, 0, 1, 0, 0, -1, -1, 0, -1, -1, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]); const A = [], B = []; for (const e of list) { A.push(...e.slice(0, 4)); B.push(...e.slice(4, 8)); }
  return K.add(g, K.mat(`${smooth}attribute vec4 iA,iB;varying vec2 q;varying float vC,vF;vec3 pt(float t){float p=iB.x;return iA.xyz+vec3(cos(t*1.1+p)+.4*sin(t*2.3+p*3.),.45*sin(t*1.7+p*2.)+.18*sin(t*4.1+p),sin(t*.9+p*1.7)+.4*cos(t*2.7+p))*iB.z;}void main(){float t=uT-iB.y,s=ss(t/.35)*(1.-ss((uT-${f3(life - 0.4)})/.4));q=position.xz;vC=iB.w;vec3 c=pt(uT),d=pt(uT+.05)-c;c.y+=(1.-s)*.2;float h=atan(d.x,d.z),fl=.25+.95*abs(sin(uT*11.+iB.x*7.));vF=fl;vec3 p=vec3(position.x*cos(fl),abs(position.x)*sin(fl),position.z*.85);p=rotAx(vec3(1.,0.,0.),-.5)*p;p=rotAx(vec3(0.,1.,0.),h)*p;gl_Position=s<.01?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(c+p*iA.w*s,1.);}`,
    `varying vec2 q;varying float vC,vF;void main(){vec2 p=vec2(abs(q.x),q.y);float u=length((p-vec2(.48,.36))*mat2(.86,.5,-.5,.86)/vec2(.56,.40)),l=length((p-vec2(.36,-.42))/vec2(.36,.44));float d=min(u,l*1.02);float b=smoothstep(.09,.05,p.x)*step(abs(p.y),.55);float a=max(1.-smoothstep(.92,1.,d),b);if(a<.02)discard;vec3 m=mix(c1,d1,vC),h=mix(c2,d2,vC);float ve=smoothstep(.10,.0,abs(fract(atan(p.y-.0,p.x)*3.2)-.5)-.40)*.0+pw(1.-abs(fract(atan(p.y,p.x+.05)*2.6)-.5)*2.,8.);float e=smoothstep(.70,.98,d);vec3 c=m*(.75+.5*(1.-d))+h*pw(max(1.-d,0.),1.6)*.9-m*ve*.45;c=mix(c,c0*.6,e*.85)+h*smoothstep(.09,.0,length(p-vec2(.66,.50)))*.8;c=mix(c,c0*.4,b);put(c,a,.92);}`), { iA: A, iB: B }, order);
}
// 접힌 잎 한 장 (삼각형 4개)
const leafCard = (T) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0.27, 0.09, 0.42, 0, 0, 1, -0.27, 0.09, 0.42, 0, 0, 0.45], 3)); g.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]); g.computeVertexNormals(); return g; };
const BARK = `vec3 bark(vec3 n,vec3 v,vec2 u,float mo,out float gl){float a=texture2D(tN,u*vec2(.55,.10)).a,b=texture2D(tN,u*vec2(1.1,.20)+.3).g,c=texture2D(tN,u*vec2(.4,.28)+.7).r;float rg=abs(a-.5)*2.;vec3 k=mix(vec3(.022,.013,.007),vec3(.15,.092,.048),smoothstep(.04,.45,rg)*(.6+b*.6));float m=smoothstep(.52,.72,c*.65+b*.35+mo);k=mix(k,vec3(.07,.20,.03)*(.6+b*.9),m);gl=smoothstep(.055,.01,abs(a-.5))*(1.-m*.7);return shade(n,v,k,18.,.22);}`;

export const EFFECTS = {
  /* ═════ 평타: 뿌리 뻗기. paths = rootPaths(...) 결과 (뿌리 여러 개를 한 번에 그린다). w = 뿌리 굵기
     땅을 밀고 나오며 speed로 조금씩 자라고, 지나간 자리는 점점 굵어진다. life초 뒤 땅으로 스며든다
     fx.reach(t) = 지금까지 뻗은 길이, fx.timeAt(s) = 길이 s에 닿는 시각, fx.near(x, z, t, 거리) = 회복 범위 안인지 */
  roots: (THREE, opt) => {
    const K = KT(THREE, opt, { w: 0.85, speed: 6.2, life: 4.8, heal: 1.1, seed: 3 }, LF, SP), { w, speed: V, life: L, heal: HR } = K.o, paths = K.o.paths || rootPaths({ w }), n0 = paths.length, big = n0 > 4, X = [], R = K.rnd, S = paths.map((p) => sample(p, K.n(big ? 14 : 19, 11))), LM = Math.max(...S.map((e) => e.T));
    // 숨 쉬듯 밀고 나아간다 (그림과 판정이 같은 식)
    const reach = (t) => Math.min(LM, Math.max(0, V * (t + 0.075 * Math.sin(t * 8)))), timeAt = (s) => { let a = 0, b = L; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (V * (m + 0.075 * Math.sin(m * 8)) < s) a = m; else b = m; } return b; };
    const GV = `${smooth}float hd(){return ${f3(V)}*(uT+.075*sin(uT*8.));}float wi(){return ss((uT-${f3(L - 0.9)})/.9);}`;
    const P = [], D = [], Tn = [], A = [], ix = [];
    // 가운데 선 pts: [x, y, z, 굵기, 자라는 순서 s] → 관
    const tube = (pts, m, id) => { const b0 = P.length / 3; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), sd = new THREE.Vector3(0, 1, 0).cross(t).normalize(), up = t.clone().cross(sd); for (let j = 0; j <= m; j++) { const q = (j / m) * 6.28318, d = sd.clone().multiplyScalar(Math.cos(q)).addScaledVector(up, Math.sin(q)); P.push(p[0], p[1], p[2]); D.push(d.x, d.y, d.z); Tn.push(t.x, t.y, t.z); A.push(p[4], p[3], j / m, id); } }); for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < m; j++) { const a = b0 + i * (m + 1) + j, b = a + 1, c = a + m + 1; ix.push(a, c, b, b, c, c + 1); } };
    const ctr = S.map((e, id) => e.pts.map(([x, z, sx, sz, s]) => { const k = s / e.T, r = w * 0.44 * (1 - 0.62 * Math.pow(k, 1.3)) * (0.9 + 0.16 * Math.sin(s * 2.7 + id * 3)), q = (Math.sin(s * 1.5 + id * 4) * 0.2 + Math.sin(s * 3.1 + id) * 0.07) * w * Math.min(1, s) * Math.min(1, (e.T - s) * 1.5 + 0.1); return [x + sx * q, r * 0.35 + 0.2 * w * Math.pow(Math.abs(Math.sin(s * 0.95 + id * 1.9)), 1.6), z + sz * q, r, s, sx, sz]; }));
    ctr.forEach((c, id) => {
      tube(c, K.n(big ? 7 : 8, 6), id);
      // 몸통을 타고 감기는 덩굴
      const e = S[id]; tube(c.filter((_, i) => i % (K.low ? 2 : 1) === 0).map((p) => { const a = p[4] * 1.55 + id * 2.2, q = p[3] * 1.06; return [p[0] + p[5] * Math.cos(a) * q, Math.max(0.02, p[1] + Math.sin(a) * q), p[2] + p[6] * Math.cos(a) * q, w * 0.085 * (1 - 0.5 * p[4] / e.T), p[4] + 0.9]; }), 3, id + 20);
      // 옆으로 갈라져 땅에 박히는 잔뿌리
      const m = K.n(big ? 3 : 5, 2); for (let i = 0; i < m; i++) { const p = c[1 + Math.floor(((i + 0.3 + 0.5 * R()) / m) * (c.length - 3))], q = i % 2 ? 1 : -1, fx = -p[6], fz = p[5], l = w * (0.75 + 0.45 * R()), cv = 0.25 + 0.5 * R(); tube(many(4, (j) => { const t = j / 3; return [p[0] + (p[5] * q * t * l + fx * -1 * (t * t * cv) * l), p[1] * (1 - t) + 0.10 * w * Math.sin(3.14 * t) - 0.05 * t, p[2] + (p[6] * q * t * l + fz * -1 * (t * t * cv) * l), p[3] * 0.42 * (1 - t * 0.85), p[4] + 0.5 + t * 1.3]; }), 3, id + 40); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('gD', new THREE.Float32BufferAttribute(D, 3)); g.setAttribute('gT', new THREE.Float32BufferAttribute(Tn, 3)); g.setAttribute('gA', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(ix);
    K.add(g, K.mat(`${GV}attribute vec3 gD,gT;attribute vec4 gA;varying vec3 vN,vV,vTg,vBt;varying vec4 vU;varying float vY;void main(){float s=gA.x,q=gA.z*6.28318,d=hd()-s,gr=d<=0.?0.:pw(ss(d/2.6),.75)*(.82+.18*ss((d-2.)/5.)),kd=gA.w;float w=wi();
 float lob=kd<19.?1.+.17*sin(q*3.+s*2.1+kd*2.)+.10*sin(q*5.-s*3.3+kd):1.;float n=texture2D(tN,vec2(gA.z*2.,s*.33+kd*.21)).a;float br=1.+.035*sin(s*2.2-uT*4.5);float R=gA.y*lob*(.80+.42*n)*gr*br*(1.-w*.75);vec3 c=position;c.y-=(1.-ss(d/1.6))*.32+w*w*.55;if(kd<39.){float b0=ss(s/.9);R*=.35+.65*b0;c.y-=(1.-b0)*.42;}
 vec3 p=c+gD*R;p.y=max(p.y,-.05);vN=normalMatrix*gD;vTg=normalMatrix*gT;vBt=cross(vN,vTg);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;vU=vec4(gA.z,s,d,kd);vY=gD.y;gl_Position=d<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      `${GV}varying vec3 vN,vV,vTg,vBt;varying vec4 vU;varying float vY;float bk(vec2 u){float a=texture2D(tN,u*vec2(2.,.16)).a,b=texture2D(tN,u*vec2(4.,.42)+.31).g,c=texture2D(tN,u*vec2(1.,.07)+.6).r;return 1.-pw(1.-abs(a-.5)*2.1,2.2)*.72+b*.30+c*.25-.35;}
void main(){float s=vU.y,d=vU.z,kd=vU.w;if(d<0.)discard;vec2 u=vec2(vU.x,s+kd*3.7);float e=.012,h=bk(u),hx=bk(u+vec2(e,0.)),hy=bk(u+vec2(0.,e*5.));vec3 n=normalize(normalize(vN)-(normalize(vBt)*(hx-h)*7.+normalize(vTg)*(hy-h)*3.)*.42);
 float vine=step(19.,kd)*step(kd,39.);float m1=texture2D(tN,u*vec2(1.,.22)+.17).r,m2=texture2D(tN,u*vec2(5.,1.1)).a;float cv=smoothstep(.05,.62,h);
 vec3 k=mix(vec3(.018,.010,.006),mix(vec3(.13,.058,.022),vec3(.37,.205,.092),smoothstep(.4,1.0,h)),cv);k*=.82+.5*m2;float mo=smoothstep(.80,.96,m1+vY*.12+(m2-.5)*.28)*(1.-vine);k=mix(k,mix(vec3(.030,.105,.012),vec3(.15,.30,.035),m2)*(.55+.6*h),mo*.9);k=mix(k,mix(vec3(.05,.17,.02),vec3(.17,.36,.05),m2),vine);
 float ao=mix(.38,1.,smoothstep(-.75,.35,vY))*(.45+.55*cv);vec3 o=shade(n,vV,k,26.,.16+.12*vine)*ao;
 float sp=smoothstep(.16,.02,h)*(1.-mo)*smoothstep(.35,.6,texture2D(tN,u*vec2(1.,.11)+.8).g),pu=pw(.5+.5*sin(s*1.35-uT*4.6),4.),tip=exp(-d*1.15);
 o+=((d1*(.35+pu*1.1)+d2*pu*.35)*sp+(c1*.55+d1*.6+c2*.5*tip)*tip*(.35+.65*sp+.4*h)+c1*pw(1.-abs(dot(n,normalize(vV))),3.)*.07*(.4+pu))*(1.-wi());gl_FragColor=vec4(tm(o),1.);}`, { solid: true }), null, 3);
    // 갈라진 땅과 흐르는 생명력: 뿌리마다 따로 보이는 길
    const fp = [], fa = [], fi = []; S.forEach((e, id) => { const b0 = fp.length / 3; for (const [x, z, sx, sz, s] of e.pts) for (const q of [-1, 1]) { fp.push(x + sx * q * w, 0.028, z + sz * q * w); fa.push(q, s, e.T, id); } for (let i = 0; i < e.pts.length - 1; i++) { const a = b0 + i * 2; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('gA', new THREE.Float32BufferAttribute(fa, 4)); fg.setIndex(fi);
    K.add(fg, K.mat(`attribute vec4 gA;varying vec4 vA;varying vec2 vQ;void main(){vA=gA;vQ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, `${GV}varying vec4 vA;varying vec2 vQ;void main(){float x=abs(vA.x),s=vA.y,d=hd()-s+.5;if(d<0.)discard;float n=texture2D(tN,vQ*.35).a,m=texture2D(tN,vQ*.8).a,f=texture2D(tN,vec2(vA.x*.4+vA.w*.3,s*.18-uT*.22)).g;float on=ss(d/1.1)*(1.-wi()),en=smoothstep(0.,.5,vA.z-s+.1)*smoothstep(0.,.35,s);float so=1.-smoothstep(.30,.62,x+(n-.5)*.45),ck=smoothstep(.075,.0,abs(m-.5))*(1.-smoothstep(.45,.95,x)),e=exp(-pw(abs(x-.86)*20.,2.))*(.4+.6*n),b=pw(max(1.-x,0.),1.2),pu=pw(.5+.5*sin(s*1.35-uT*4.6),4.),fl=smoothstep(.5,.85,f)*b,tip=exp(-max(d-.2,0.)*1.1);vec3 ec=${K.foe ? 'vec3(1.9,.1,.07)' : 'c1'};
 float gw=b*(.08+pu*.22)+fl*.28+tip*b*.6;put(vec3(.020,.012,.006)*so+c1*gw+mix(c1,d1,.5)*ck*(.3+pu*.5)+ec*e*.75+c2*(tip*b*b*.5+ck*pu*.4),(max(so*.82,gw*.75)+ck*.26+e*.7)*on*en,mix(.45,1.,so));}`), null, 1);
    // 돋아나는 잎과 작은 꽃 (꽃 = 잎 다섯 장)
    const lv = [], lb = [], put2 = (p, q, y, yaw, sz, pit, rn, s) => { lv.push(p[0] + p[5] * q, y, p[2] + p[6] * q, s); lb.push(yaw, sz, pit, rn); };
    ctr.forEach((c) => { const n = K.n(Math.round((big ? 40 : 44) / n0), 5); for (let i = 0; i < n; i++) { const p = c[1 + Math.floor(R() * (c.length - 2))], q = R() < 0.5 ? -1 : 1, u = 0.3 + 0.75 * R(); put2(p, q * p[3] * Math.cos(u), p[1] + p[3] * Math.sin(u) * 0.95, Math.atan2(p[5] * q, p[6] * q) + (R() - 0.5) * 1.7, 0.2 + 0.17 * R(), -(0.15 + 0.8 * R()), R() * 0.98, p[4] + 0.8); }
      for (let i = 0; i < (big ? 1 : K.n(2, 1)); i++) { const p = c[Math.min(c.length - 2, 2 + Math.floor(((i + 0.2 + 0.6 * R()) / 2) * (c.length - 3)))], a0 = R() * 6; for (let j = 0; j < 5; j++) put2(p, 0, p[1] + p[3] * 1.06, a0 + j * 1.2566, 0.23, -0.55, 1 + 0.2 * R(), p[4] + 2.2); } });
    K.add(leafCard(THREE), K.mat(`${GV}attribute vec4 iA,iB;varying vec3 vN,vV;varying float vR,vZ,vX;void main(){float t=(hd()-iA.w)/${f3(V)}-.03,fl=step(1.,iB.w),s=ss(t/.4)*(1.+.22*exp(-max(t,0.)*5.)*sin(t*20.))*(1.-ss(wi()*1.6));vR=iB.w;vZ=position.z;vX=position.x;float pt=iB.z-fl*(1.-ss((t-.1)/.6))*.9+.10*sin(uT*2.6+iB.w*30.)*(1.-fl);mat3 M=rotAx(vec3(0.,1.,0.),iB.x)*rotAx(vec3(1.,0.,0.),pt);vec3 nn=normalize(vec3(-sign(position.x)*.5,1.,0.));vN=normalMatrix*(M*nn);vec3 q=position*vec3(1.+fl*.5,1.,1.);vec4 m=modelViewMatrix*vec4(iA.xyz+M*q*iB.y*s-vec3(0.,wi()*wi()*.5,0.),1.);vV=-m.xyz;gl_Position=t<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vR,vZ,vX;void main(){float vn=smoothstep(.030,.0,abs(vX))*.6+smoothstep(.07,.0,abs(fract(vZ*4.5-abs(vX)*3.)-.5)-.38)*.0;vec3 b=mix(vec3(.030,.13,.014),vec3(.17,.38,.045),fract(vR)*.8+vZ*.3);vec3 o;if(vR>=1.){o=shade(vN,vV,mix(vec3(.55,.24,.05),vec3(.72,.58,.34),smoothstep(.1,.7,vZ)),20.,.2)+d1*exp(-vZ*6.)*1.1+d2*.10;}else o=shade(vN,vV,b,30.,.5)*(1.+vn*.7)+c1*.07;gl_FragColor=vec4(tm(o),1.);}`, { solid: true }), { iA: lv, iB: lb }, 4);
    const at2 = (id, k) => { const c = ctr[id]; return c[Math.min(c.length - 1, Math.max(1, Math.round(k * (c.length - 1))))]; };
    // 땅을 뚫을 때 튀는 흙덩이
    { const li = [], pos = []; S.forEach((_, id) => { for (let i = 0; i < K.n(Math.round(30 / n0), 5); i++) { const p = at2(id, (i + 0.6) / Math.round(30 / n0)); pos.push([p, R() < 0.5 ? -1 : 1]); } });
      const iA = [], iB = []; pos.forEach(([p, q]) => { iA.push(p[0] + p[5] * q * 0.2 * w, p[2] + p[6] * q * 0.2 * w, timeAt(p[4]), 0.05 + 0.07 * R()); iB.push(p[5] * q * (0.5 + 0.8 * R()) + (R() - 0.5) * 0.6, 2 + 1.8 * R(), p[6] * q * (0.5 + 0.8 * R()) + (R() - 0.5) * 0.6, R()); });
      K.add(new THREE.TetrahedronGeometry(1, 0), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;varying float vR;void main(){float t=uT-iA.z,k=t/1.1;vR=iB.w;vec3 c=vec3(iA.x,.08,iA.y)+iB.xyz*vec3(min(t,.55),t,min(t,.55))-vec3(0.,5.6*t*t,0.);c.y=max(c.y,iA.w*.5);float g=min(t,.55);mat3 M=rotAx(normalize(vec3(iB.w-.5,.6,iB.x)+.01),g*(6.+iB.w*9.)+iB.w*9.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*position*iA.w*(1.-smoothstep(.6,1.,k)),1.);vV=-m.xyz;gl_Position=t<=0.||k>=1.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vR;void main(){gl_FragColor=vec4(tm(shade(vN,vV,mix(vec3(.07,.042,.022),vec3(.17,.11,.06),vR),12.,.08)),1.);}`, { solid: true }), { iA, iB }, 4); }
    flies(K, many(K.n(12, 7), (i) => { const p = at2(i % n0, 0.15 + 0.8 * R()); return [p[0], 0.95 + 0.4 * R(), p[2], 0.17 + 0.08 * R(), R() * 20, timeAt(p[4]) + 0.3 + 0.5 * R(), 0.35 + 0.25 * R(), i % 5 === 0 ? 1 : 0]; }), { life: L });
    S.forEach((_, id) => { for (let i = 0; i < K.n(Math.round(56 / n0), 7); i++) { const p = at2(id, R()), l = 0.8 + 0.7 * R(), q = (R() - 0.5) * w * 1.5, t = timeAt(p[4]); X.push({ k: i % 6 ? 'glow' : 'star', p: [p[0] + p[5] * q, 0.15, p[2] + p[6] * q], d: [0.25 * (R() - 0.5), 0.7 + 1 * R(), 0.25 * (R() - 0.5)], s: i % 6 ? [0.09, 0.03] : [0.07, 0.27], t: t + R() * Math.max(0.1, L - 0.6 - l - t), l, b: i % 3 === 0 }); }
      const m = K.n(Math.round(40 / n0), 5); for (let i = 0; i < m; i++) { const p = at2(id, (i + 1) / (m + 1)), q = i % 2 ? 1 : -1, t = timeAt(p[4]); X.push({ k: 'smoke', p: [p[0], 0.1, p[2]], d: [p[5] * 0.5 * q, 0.18, p[6] * 0.5 * q], s: [0.12, 0.34], t, l: 0.65 }); if (i % 2) X.push({ k: 'glow', p: [p[0], 0.25, p[2]], s: [0.35, 0.6], t: Math.max(0, t - 0.06), l: 0.35, b: i % 4 === 1 }); } });
    bills(K, X, { g: 0, push: 0.25, smoke: [0.105, 0.078, 0.05] });
    return K.end(false, { reach, timeAt, near(x, z, t, d = HR) { if (t <= 0 || t >= L - 0.4) return false; const p = K.group.worldToLocal(new THREE.Vector3(x, 0, z)), H = reach(t); return S.some((e) => e.pts.some((q) => q[4] <= H && Math.hypot(q[0] - p.x, q[1] - p.z) <= d)); } });
  },
  // 시전: 시전자 발밑의 땅이 들썩이며 갈라진다 (뿌리가 나오기 시작할 때)
  root_rise: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.9, life: 0.9, seed: 5 }, LF, SP), { r, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float k=smoothstep(0.,.08,uP)*(1.-smoothstep(.55,1.,uP));float n=texture2D(tN,q*.5).r,m=texture2D(tN,q*.62).a;float R_=ez(uP*2.2);float ck=smoothstep(.06,.0,abs(m-.5+(n-.5)*.3))*smoothstep(1.,.25,r)*step(r,R_);float w_=(r+(n-.5)*.13)*8.;float rg=smoothstep(.15,.02,abs(fract(w_-uP*1.6)-.5))*smoothstep(1.,.5,r)*step(r,R_);float hf=exp(-pw(abs(r-R_*.95)*16.,2.))*(1.-smoothstep(.2,.6,uP));col=vec3(.02,.012,.006)+c1*(rg*.5+hf)+d1*ck*1.4+d2*ck*.4*(1.-uP);al=(1.-smoothstep(.35,.95,r+(n-.5)*.35))*.7*k+(rg*.6+ck)*k+hf*.8;oc=.9;`);
    debris(K, rockGeo(THREE), fling(K, K.n(18, 9), r, { v: 4.6, s: 0.12, life: L * 0.9, hot: 0 }), { base: [0.12, 0.075, 0.04], b2: [0.2, 0.14, 0.08], y: 0.1, g: 13, start: 0.4 });
    debris(K, leafCard(THREE), fling(K, K.n(30, 14), r, { v: 4.2, s: 0.21, life: L, hot: 0 }), { base: [0.045, 0.17, 0.018], b2: [0.2, 0.36, 0.05], y: 0.3, g: 7, spin: 10, spec: 0.4, start: 0.3 });
    for (let i = 0; i < K.n(12, 7); i++) { const a = (i / 12) * 6.283; X.push({ k: 'smoke', p: pol(a, 0.5, 0.1), d: pol(a, r * 0.55, 0.25), s: [0.16, 0.42], l: L * (0.6 + 0.3 * R()) }); } for (let i = 0; i < K.n(34, 15); i++) X.push({ k: i % 3 ? 'glow' : 'spark', p: pol(R() * 6.283, 0.6 * R(), 0.15), d: pol(R() * 6.283, r * 0.5 * R(), 0.7 + 1.5 * R()), s: i % 3 ? [0.1, 0.03] : 0.028, t: 0.1 * R(), l: L * (0.5 + 0.4 * R()), b: i % 2 });
    bills(K, X, { g: 2, push: 0.4, smoke: [0.12, 0.09, 0.055] }); return K.end(false);
  },
  // 뿌리 끝에서 피는 신성한 꽃. 뿌리가 끝까지 뻗은 순간 그 끝에 꺼낸다 (life = 뿌리가 사라질 때까지)
  root_bloom: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1, size: 0.62, life: 2.4, seed: 8 }, SP, LF), { r, size, life: L } = K.o, X = [], R = K.rnd, IO = `(ss(uT/.25)*(1.-ss((uT-${f3(L - 0.45)})/.45)))`;
    const N = K.n(21, 13);
    K.add(leafCard(THREE), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;varying float vZ,vX,vR;void main(){float op=ss((uT-.12-iA.y*.12)/.65);op*=1.+.10*exp(-uT*2.)*sin(uT*16.);vZ=position.z;vX=position.x;vR=iA.y;float pt=mix(1.45,.10+(1.-iA.y)*1.02,op)+.03*sin(uT*2.+iA.x);mat3 M=rotAx(vec3(0.,1.,0.),iA.x+uT*.12)*rotAx(vec3(1.,0.,0.),-pt);vN=normalMatrix*(M*normalize(vec3(-sign(position.x)*.6,1.,-.15)));vec3 q=position*vec3(1.75,1.5,1.);q.y+=q.z*q.z*.22;vec4 m=modelViewMatrix*vec4(vec3(0.,.30,0.)+M*q*${f3(size)}*(.62+.42*iA.y)*${IO},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vZ,vX,vR;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),2.),e=exp(-vZ*4.5);vec3 b=mix(vec3(.50,.17,.02),vec3(.66,.52,.26),smoothstep(.10,.62,vZ));b=mix(b,vec3(.16,.42,.06),smoothstep(.62,1.,vZ)*.75);b*=.55+.45*vR;vec3 o=shade(vN,vV,b,18.,.18)*(.75+.25*vR)+c1*e*.75+c2*(e*e*.35+f*.05);float ln=smoothstep(.02,.0,abs(vX))*.25;gl_FragColor=vec4(tm(o*(1.-ln)),1.);}`, { solid: true }), { iA: many(N, (i) => [i * 2.39996, (i + 0.5) / N, 0, 0]).flat() }, 5);
    floor(K, r, r, `float io=smoothstep(.1,.5,uT)*(1.-smoothstep(${f3(L - 0.45)},${f3(L)},uT));float n=texture2D(tN,q*.5).r;float w=(r+(n-.5)*.12)*5.;float rg=smoothstep(.15,.02,abs(fract(w-uT*.6)-.5))*smoothstep(1.,.3,r);col=d1*(rg*.8+.25)+c1*exp(-r*r*6.)*.5;al=(rg*.5+(1.-smoothstep(.1,1.,r))*.4)*io;oc=.4;`);
    X.push({ k: 'star', p: [0, 0.6, 0], s: [0.4, 1.1], t: 0.12, l: 0.3 }); for (let i = 0; i < K.n(34, 15); i++) { const l = 0.7 + 0.6 * R(); X.push({ k: i % 5 ? 'glow' : 'star', p: pol(R() * 6.283, 0.25 * R(), 0.45), d: pol(R() * 6.283, r * 0.6 * R(), 0.6 + R()), s: i % 5 ? [0.075, 0.025] : [0.05, 0.22], t: 0.25 + R() * Math.max(0.1, L - 0.6 - l), l, b: i % 3 === 0 }); } X.push({ k: 'glow', p: [0, 0.45, 0], s: [0.2, 0.45], t: 0.1, l: L * 0.5 });
    bills(K, X, { g: 0, push: 0.5 }); return K.end(false);
  },
  root_hit: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.95, y: 0.7, life: 0.5, seed: 7 }, LF, SP), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.7, h: 0.2, w: 0.4, seg: 40 });
    debris(K, leafCard(THREE), fling(K, K.n(22, 11), r, { v: 3.6, s: 0.17, life: L, hot: 0.25 }), { base: [0.07, 0.26, 0.03], b2: [0.26, 0.42, 0.06], y, g: 8, spin: 12, gloss: 24, spec: 0.4 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 0.95], l: L * 0.45 }); for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), R() - 0.2), s: 0.026, l: L * (0.4 + 0.45 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 3, push: 0.8 }); return K.end(false);
  },
  // 벽에 튕긴 자리
  root_bounce: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.65, y: 0.25, life: 0.42, seed: 9 }, SP, LF), { r, y, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float n=texture2D(tN,vec2(a*.4775,.3)).a;float R=ez(uP*1.8);float e=exp(-pw(abs(r-R*.92)*16.,2.))*(1.-uP),g=exp(-pw(abs(r-R*.6)*22.,2.))*(1.-uP)*.7;col=c1*(e+g)+c2*e*.4;al=(e+g)*(.6+n*.6);oc=.4;`);
    debris(K, new THREE.TetrahedronGeometry(1, 0), fling(K, K.n(12, 6), r, { v: 3.6, s: 0.08, life: L, hot: 0 }), { base: [0.2, 0.13, 0.07], y, g: 13 }); X.push({ k: 'star', p: [0, y, 0], s: [0.3, 0.75], l: L * 0.5 });
    for (let i = 0; i < K.n(18, 9); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 0.7 * R()), s: 0.024, l: L * (0.4 + 0.45 * R()), b: i % 2 }); bills(K, X, { g: 4, push: 0.5 }); return K.end(false);
  },
  // 회복 중인 아군. 캐릭터 그룹에 붙인다
  heal_aura: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.75, life: 1.2, seed: 11 }, LF, SP), { r, life: L } = K.o, X = [], R = K.rnd, IO = `(ss(uT/.2)*(1.-ss((uT-${f3(L - 0.3)})/.3)))`;
    floor(K, r, r, `float io=smoothstep(0.,.2,uT)*(1.-smoothstep(uL-.3,uL,uT));float n=texture2D(tN,vec2(a*.4775,r*.5)).a;float rg=pw(.5+.5*sin((r+(n-.5)*.10)*30.-uT*7.),7.)*smoothstep(1.,.5,r);col=c0+c1*(rg+.25)+c2*rg*.3;al=(rg*.8+(1.-smoothstep(.2,1.,r))*.35)*io;oc=.4;`);
    ribbon(K, many(K.n(5, 3), (i) => [R(), i * 1.2566, 0.8 + 0.4 * R(), i % 2]).flat(), K.n(16, 10), `${smooth}vec3 P(float u,vec4 A,float st){float k=fract(uT*.75*A.z+A.x),h=clamp(k*1.4-.3+u*.3,0.,1.),a=A.y+h*5.;return vec3(cos(a)*${f3(r * 0.72)},.05+h*2.1,sin(a)*${f3(r * 0.72)});}`, `.055*${IO}`, { frag: `float c=exp(-y*y*30.),g=exp(-y*y*4.5)*(1.-y);put(a1*1.05+a2*c*.8,(c+g*.5)*sin(3.1416*q.x),.4);` });
    flies(K, many(K.n(3, 2), (i) => [0, 1.6, 0, 0.12, i * 7, 0, 0.45, i % 2]), { life: L });
    for (let i = 0; i < K.n(22, 10); i++) { const l = 0.4 + 0.3 * R(); X.push({ k: i % 5 ? 'glow' : 'star', p: pol(R() * 6.283, r * 0.6 * R() + 0.2, 0.2 + 0.8 * R()), d: [0, 0.6 + 0.6 * R(), 0], s: i % 5 ? [0.08, 0.03] : [0.05, 0.2], t: R() * (L - l), l, b: i % 3 === 0 }); } bills(K, X, { g: 0, push: 0.5 }); return K.end(false);
  },
  // ═════ 궁극기: 천 겹의 맥. 땅의 맥이 빛나고 거대한 에너지파가 퍼진다 ═════
  vein_cast: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.8, y: 1.3, life: 0.65, seed: 13 }, SP, LF), { r, y, life: L } = K.o, X = [], R = K.rnd;
    floor(K, r, r, `float n=texture2D(tN,vec2(a*.4775,r*.25)).a,k=smoothstep(0.,.15,uP)*(1.-smoothstep(.82,1.,uP));float q_=(r+(n-.5)*.14)*7.;float rg=smoothstep(.16,.03,abs(fract(q_-uT*2.2)-.5))*step(r,uP*2.2);col=vec3(.03,.02,.008)+c1*rg+c2*rg*.3;al=((1.-smoothstep(.55,1.,r))*.55+rg*.9*(1.-r*.6))*k;`);
    // 꽃봉오리처럼 모였다 피는 빛의 잎
    K.add(leafCard(THREE), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;varying float vZ,vR;void main(){float op=ss((uP-.45)/.35),s=ss(uP*4.)*(1.-ss((uP-.86)/.14));vZ=position.z;vR=iA.z;float pt=mix(1.35,.15+iA.y*.5,op);mat3 M=rotAx(vec3(0.,1.,0.),iA.x+uT*1.4)*rotAx(vec3(1.,0.,0.),-pt);vN=normalMatrix*(M*normalize(vec3(-sign(position.x)*.5,1.,0.)));vec4 m=modelViewMatrix*vec4(vec3(0.,${f3(y + 0.95)},0.)+M*(position*vec3(1.3,1.,1.)*(.62+.25*iA.y)*s),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vZ,vR;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),2.);put(d0*2.+mix(d1,c1,vZ)*(.35+.5*vZ)+c2*(f*.5+pw(vZ,3.)*.5),.92,.95);}`), { iA: many(K.n(18, 11), (i) => [i * 2.39996, i / 18, R(), 0]).flat() }, 11);
    ribbon(K, many(K.n(16, 9), (i) => [R(), i * 0.3927, R(), i % 3 ? 1 : 0]).flat(), K.n(12, 7), `vec3 P(float u,vec4 A,float st){float k=fract(A.x+uT*1.9),x=clamp(k*1.35-.3+u*.3,0.,1.),a=A.y+x*2.6,d=${f3(r * 0.95)}*pw(1.-x,1.2)+.08;return vec3(cos(a)*d,.06+${f3(y + 0.95)}*x*x,sin(a)*d);}`, `.05*(1.-smoothstep(.6,.8,uP))`, { frag: `float c=exp(-y*y*30.),g=exp(-y*y*4.5)*(1.-y);put(a1*1.1+a2*c*.8,(c+g*.5)*sin(3.1416*q.x),.4);` });
    X.push({ k: 'star', p: [0, y + 1, 0], s: [0.6, 1.9], t: L * 0.68, l: L * 0.32 }); for (let i = 0; i < K.n(24, 11); i++) X.push({ k: 'glow', p: pol(R() * 6.283, r * R(), 0.1), d: [0, 1.4 * R() + 0.4, 0], s: [0.08, 0.03], t: L * 0.4 * R(), l: L * 0.5, b: i % 2 }); bills(K, X, { g: 0, push: 0.6 }); return K.end(false);
  },
  world_vein: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 6, life: 3.4, waves: 3, seed: 17 }, LF, SP), { r, life: L, waves: W } = K.o, X = [], R = K.rnd, GAP = 0.5, GO = 0.75, OUT = `(1.-ss((uT-${f3(L - 0.6)})/.6))`;
    // 갈라지며 뻗는 땅의 맥
    const P = [], A = [], ix = [], push = (pts, s0, w0) => { const b = P.length / 3; pts.forEach(([x, z, sx, sz], i) => { const k = i / (pts.length - 1), wd = w0 * (1 - 0.8 * k); for (const q of [-1, 1]) { P.push(x + sx * q * wd, 0.045, z + sz * q * wd); A.push(q, s0 + i * 0.42, k, w0); } }); for (let i = 0; i < pts.length - 1; i++) { const a = b + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
    const grow = (x, z, a, n, s0, w0, dep) => { const pts = []; let h = a; for (let i = 0; i <= n; i++) { pts.push([x, z, Math.cos(h), -Math.sin(h)]); if (dep < 2 && i > 1 && i < n - 1 && R() < (dep ? 0.18 : 0.42)) grow(x, z, h + (R() < 0.5 ? -1 : 1) * (0.5 + 0.45 * R()), Math.max(2, Math.round((n - i) * (0.55 + 0.35 * R()))), s0 + i * 0.42, w0 * (1 - 0.8 * (i / n)) * 0.75, dep + 1); h += (R() - 0.5) * 0.62 + Math.sin(a - h) * 0.4; const nx = x + Math.sin(h) * 0.42, nz = z + Math.cos(h) * 0.42; if (Math.hypot(nx, nz) > r * 0.97) { if (pts.length > 1) push(pts, s0, w0); return; } x = nx; z = nz; } push(pts, s0, w0); };
    const N = K.n(11, 8); for (let i = 0; i < N; i++) { const a = ((i + R() * 0.4) / N) * 6.28318; grow(Math.sin(a) * 0.35, Math.cos(a) * 0.35, a, Math.floor(r / 0.42), 0.35, 0.17, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('gA', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(ix);
    K.add(g, K.mat(`attribute vec4 gA;varying vec4 vA;varying vec2 vQ;void main(){vA=gA;vQ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, `${smooth}varying vec4 vA;varying vec2 vQ;void main(){float y=abs(vA.x),s=vA.y,d=ez(uT/${f3(GO)})*${f3(r * 1.25)}-s;if(d<0.)discard;float n=texture2D(tN,vQ*.35).a;float c=exp(-y*y*16.),g=pw(1.-y,1.5);float pu=pw(.5+.5*sin(s*2.1-uT*7.),5.),hd=exp(-d*1.4);put(mix(d1,c1,smoothstep(.1,.9,vA.z+(n-.5)*.4))*(.8+pu)+mix(d2,c2,.5)*(c*(.55+pu*.7)+hd*1.3),(c+g*.55)*(.75+.25*n+hd*.5)*${OUT},.55);}`), null, 3);
    // 바닥: 물결치는 나이테
    floor(K, r, r, `float io=smoothstep(0.,.3,uT)*(1.-smoothstep(${f3(L - 0.6)},${f3(L)},uT)),R=ez(uT/${f3(GO)});float n=texture2D(tN,q*.55).r,m=texture2D(tN,q*1.3).a;float w=r+(n-.5)*.13+(m-.5)*.02;float t=w*15.,rg=smoothstep(.20,.02,abs(fract(t)-.5))*(.35+.65*hh(floor(t)));float e=exp(-pw(abs(r-.985)*90.,2.))+exp(-pw(abs(r-.955)*140.,2.))*.5,fr=exp(-pw(abs(r-R)*(r>R?60.:9.),2.))*(1.-smoothstep(.2,.75,uT))*(.2+.55*m);float br=.5+.5*sin(w*9.-uT*4.);col=vec3(.006,.022,.006)*(1.+n)+d1*rg*.20*(.4+br)+c1*(e*.9+fr*.8+exp(-r*r*14.)*.35)+c2*(e*.2+fr*.35);al=(.66*(1.-.35*r)+rg*.15+e+fr*.8)*io*step(r,R+.02);oc=.95;${K.foe ? 'col=mix(col,vec3(2.,.1,.07),clamp(e,0.,1.));' : ''}`);
    // 밖으로 몰아치는 에너지파: 꼭대기가 말려 넘어가는 벽
    K.add(grid(THREE, K.n(58, 34), 3, W), K.mat(`${smooth}varying float vA,vH,vK,vW;void main(){float s=position.z,t=(uT-.25-s*${f3(GAP)})/1.15,a=position.x*6.28318,h=position.y;vA=position.x;vH=h;vK=t;vW=s;float R=mix(.5,${f3(r * 0.97)},1.-pw(1.-clamp(t,0.,1.),1.7));float n=texture2D(tN,vec2(vA*4.+s*.3,.2+t*.4)).a,hh_=(.55+1.05*n)*sin(3.1416*clamp(t*.92+.08,0.,1.))*${f3(Math.min(1.5, r * 0.25))};float cu=h*h*hh_*.75;R-=(1.-h)*hh_*.35;R=min(R+cu*.6,${f3(r)});gl_Position=t<=0.||t>=1.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(cos(a)*R,.04+hh_*sin(h*2.0),sin(a)*R,1.);}`, `varying float vA,vH,vK,vW;void main(){float n=texture2D(tN,vec2(vA*7.+vW*.4,vH*.5-uT*.9)).a,m=texture2D(tN,vec2(vA*15.,vH*.8-uT*1.6)).g;float st=smoothstep(.4,.85,n*.62+m*.5),cr=smoothstep(.72,1.,vH),f=smoothstep(0.,.12,vK)*pw(1.-vK,.8);put(c0*1.2+mix(c1,d1,smoothstep(.3,1.,vH)*.7)*(.35+st*1.0)+mix(c2,d2,.5)*(cr*.75+pw(st,4.)*.4),(pw(1.-vH,1.5)*.30+st*.55+cr*.8)*f,.4);}`), null, 9);
    // 하늘에서 쏟아지는 빛줄기
    const col = many(K.n(14, 8), (i) => { const d = r * Math.sqrt((i + 0.6) / 14) * 0.88, a = i * 2.39996 + 0.5; return [Math.cos(a) * d, Math.sin(a) * d, 0.15 + ((i * 5 % 14) / 14) * 1.7 + 0.12 * R(), 0.22 + 0.16 * R()]; }).flat();
    K.add(grid(THREE, K.n(7, 6), 2), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;varying float vY,vK,vA;void main(){float t=(uT-iA.z)/.75,a=position.x*6.28318;vK=t;vY=position.y;vA=position.x+iA.w*9.;float R=iA.w*(1.+1.5*exp(-position.y*7.)*min(t*4.,1.))*(1.-ss((t-.35)/.65)*.9);float y0=mix(6.,0.,min(1.,t*7.));vec3 d=vec3(cos(a),0.,sin(a));vN=normalMatrix*d;vec4 m=modelViewMatrix*vec4(vec3(iA.x,mix(y0,6.5,position.y*position.y),iA.y)+d*R,1.);vV=-m.xyz;gl_Position=t<=0.||t>=1.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vY,vK,vA;void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(vA*2.,vY*1.4+uT*2.4)).a;float c=pw(f,2.5);put(mix(d1,c1,.4)*(.5+n*.8)+mix(c2,d2,.5)*c*.9,(smoothstep(.0,.7,f)*.5+c*.8)*(.6+n*.5)*(1.-pw(vY,1.3))*pw(1.-vK,.6),.35);}`), { iA: col }, 10);
    flies(K, many(K.n(22, 10), (i) => { const a = i * 2.39996, d = r * Math.sqrt((i + 1) / 23) * 0.85; return [Math.cos(a) * d, 0.9 + 0.7 * R(), Math.sin(a) * d, 0.15 + 0.09 * R(), R() * 20, 0.4 + 0.8 * R(), 0.4 + 0.3 * R(), i % 4 === 0 ? 1 : 0]; }), { life: L });
    for (let i = 0; i < K.n(70, 32); i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.92, l = 0.9 + 0.8 * R(); X.push({ k: i % 8 ? 'glow' : 'star', p: pol(a, d, 0.1), d: [0, 0.8 + 1.5 * R(), 0], s: i % 8 ? [0.09, 0.03] : [0.08, 0.3], t: 0.3 + R() * (L - 0.7 - l), l, b: i % 3 === 0 }); }
    X.push({ k: 'star', p: [0, 0.8, 0], s: [1, 2.6], t: 0.02, l: 0.4 }); bills(K, X, { g: 0, push: 0.3 }); return K.end(false);
  },
  // ═════ 가젯 1: 다섯 갈래 숨결 (꿈, 바다, 불, 바람, 얼음). fire초에 발사 ═════
  breath_beam: (THREE, opt) => {
    const K = KT(THREE, opt, { len: 8.5, w: 1.2, y: 1.15, z: 0.75, fire: 0.42, life: 1.55, seed: 23 }, LF, SP), { len, w, y, z, fire: F, life: L } = K.o, X = [], R = K.rnd, H = w / 2, B = len - z;
    const EL = `vec3 ec(float i){return i<.5?vec3(1.1,.16,1.5):i<1.5?vec3(.02,.22,1.3):i<2.5?vec3(2.1,.40,.03):i<3.5?vec3(.16,1.15,.55):vec3(.45,1.0,1.55);}`, HD = `${smooth}float hd(){return ez((uT-${f3(F)})/.17);}float th(){float t=uT-${f3(F)};return ss(t/.10)*(1.+.3*exp(-max(t,0.)*8.))*(1.-ss((uT-${f3(L - 0.38)})/.38));}`;
    // 겉을 감싸 도는 다섯 줄기 + 가운데 초록 심
    K.add(grid(THREE, K.n(6, 5), K.n(24, 15), 6), K.mat(`${HD}varying vec3 vN,vV;varying float vA,vU,vI,vZ;void main(){float a=position.x*6.28318,u=position.y,i=position.z,U=u*hd(),Z=U*${f3(B)};vA=position.x;vU=u;vI=i;vZ=Z;float op=smoothstep(0.,.12,u),tp=pw(max(1.-pw(max((u-.8)/.2,0.),2.),0.),.8);vec3 d=vec3(cos(a),sin(a),0.);float n=texture2D(tN,vec2(vA+i*.17,Z*.22-uT*2.4)).a;vec3 c=vec3(0.,${f3(y)},${f3(z)}+Z);float R;if(i>4.5){R=${f3(H)}*(.20+.10*n)*tp;}else{float k=i*1.25664+Z*.95-uT*7.;float am=i<.5?.08*sin(Z*3.-uT*9.):i<1.5?.14*sin(Z*2.-uT*7.):0.;c+=vec3(cos(k),sin(k),0.)*${f3(H * 0.58)}*(1.+am)*op*(.25+.75*tp);float br=i<1.5&&i>.5?.10*sin(Z*4.-uT*14.):i>1.5&&i<2.5?.30*(n-.4):i>3.5?.16*step(.5,fract(Z*1.6-uT*2.)):0.;R=${f3(H * 0.31)}*(1.+br+.35*(n-.5))*(i>2.5&&i<3.5?.72:1.)*mix(.5,1.,op)*tp;}R*=th();vN=normalMatrix*d;vec4 m=modelViewMatrix*vec4(c+d*R,1.);vV=-m.xyz;gl_Position=uT<${f3(F)}?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      `${EL}varying vec3 vN,vV;varying float vA,vU,vI,vZ;void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(vA*2.+vI*.21,vZ*.16-uT*3.)).a,m=texture2D(tN,vec2(vA*3.+vI*.4,vZ*.42-uT*4.6)).g;if(vI>4.5){put(c1*1.2+c2*(pw(f,1.3)*1.1+m*.2),smoothstep(0.,.5,f),.85);return;}vec3 e=ec(vI);float s=smoothstep(.4,.82,n*.6+m*.5),al=.85,ex=0.;vec3 w2=vec3(2.4,2.35,2.3);
 if(vI<.5){float sp=step(.80,hh(floor(vZ*6.-uT*8.)+floor(vA*6.)*7.))*pw(f,3.);ex=sp*.8+pw(s,4.)*.12;}else if(vI<1.5){float cr=smoothstep(.75,1.,sin(vZ*5.-uT*15.+m*3.));ex=cr*.35;}else if(vI<2.5){e=mix(vec3(.9,.07,0.),vec3(2.6,1.3,.22),s);ex=pw(s,5.)*.2;al=.6+s*.4;}else if(vI<3.5){float st=smoothstep(.55,.8,n);ex=st*.12;al=.3+st*.7;}else{float fc=hh(floor(vZ*2.6-uT*4.+vA*4.)+floor(vZ*2.1-uT*3.-vA*6.)*3.);e*=.25+fc*.85;ex=step(.86,fc)*.5+pw(1.-f,4.)*.35;s=.8;}
 put(e*(.22+s*.85)*(.55+.6*f)+w2*ex*.6+e*pw(1.-f,3.)*.45,al*smoothstep(0.,.3,f+.12),.95);}`), null, 9);
    // 발사 전에 피어나는 큰 꽃
    K.add(leafCard(THREE), K.mat(`${EL}${smooth}attribute vec4 iA;varying vec3 vN,vV,vC;varying float vZ;void main(){float op=ss(uT/${f3(F * 0.95)}),s=ss(uT/.14)*(1.-ss((uT-${f3(L - 0.3)})/.3)),k=.06*sin(uT*40.)*step(${f3(F)},uT)*step(uT,${f3(L - 0.35)});vZ=position.z;vC=ec(iA.z);float tl=mix(1.42,.22+iA.y*.62,op)-k;mat3 M=rotAx(vec3(0.,0.,1.),iA.x+uT*.7)*rotAx(vec3(1.,0.,0.),0.);vec3 dr=vec3(0.,cos(tl),sin(tl)),up=vec3(0.,-sin(tl),cos(tl));vec3 p=vec3(position.x*1.25,0.,0.)+dr*position.z+up*position.y*1.6;vec3 n=normalize(vec3(-sign(position.x)*.5,0.,0.)+up);p=rotAx(vec3(0.,0.,1.),iA.x+uT*.7)*p;vN=normalMatrix*(rotAx(vec3(0.,0.,1.),iA.x+uT*.7)*n);vec4 m=modelViewMatrix*vec4(vec3(0.,${f3(y)},${f3(z - 0.12)})+p*(.95-.35*iA.y)*s,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vC;varying float vZ;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),2.),l=abs(dot(n,normalize(vec3(.3,.8,.5))));put(mix(c0*2.,c1*.55,l)*(.6+.5*(1.-vZ))+vC*pw(vZ,1.6)*(.35+l*.6)+c2*(f*.25+exp(-vZ*7.)*.8),1.,1.);}`), { iA: many(K.n(20, 12), (i) => [i * 2.39996, i / 20, i % 5, 0]).flat() }, 8);
    // 다섯 힘의 조각: 별가루, 물방울, 불티, 바람, 얼음 결정
    K.add(new THREE.OctahedronGeometry(1, 0), K.mat(`${EL}${HD}attribute vec4 iA;varying vec3 vN,vV,vC;varying float vE;void main(){float t=(uT-${f3(F + 0.03)}-iA.y*.75),l=.45,k=t/l,i=iA.x;vC=ec(i);vE=step(1.5,i)*step(i,2.5)+step(i,.5);float a=iA.w*6.283+k*2.5,Z=iA.z*${f3(B * 0.86)}+k*1.2,R=${f3(H)}*(.55+.85*k);vec3 c=vec3(cos(a)*R,${f3(y)}+sin(a)*R+(i>1.5&&i<2.5?k*.5:i>.5&&i<1.5?-k*k*.8:0.),${f3(z)}+Z);vec3 sc=i>3.5?vec3(.5,1.7,.5):i>2.5?vec3(.25,.25,2.4):vec3(.8);mat3 M=rotAx(normalize(vec3(iA.w-.5,.7,iA.y-.4)),k*7.+iA.w*9.);if(i>2.5&&i<3.5)M=mat3(1.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*(position*sc)*.075*(.6+iA.w)*sin(3.1416*clamp(k,0.,1.)),1.);vV=-m.xyz;gl_Position=k<=0.||k>=1.||Z>hd()*${f3(B)}?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, `varying vec3 vN,vV,vC;varying float vE;void main(){gl_FragColor=vec4(tm(shade(vN,vV,vC*.32,60.,1.4)*(1.-vE*.6)+vC*(.35+vE*.9)),1.);}`, { solid: true }), { iA: many(K.n(70, 32), (i) => [i % 5, R(), R(), R()]).flat() }, 6);
    { const m = floor(K, H, len / 2, `float Z=(q.y*.5+.5)*${f3(len)},t=uT-${f3(F)},H_=ez(t/.17)*${f3(len)};float n=texture2D(tN,vec2(q.x*.5,Z*.16-uT*1.5)).a;float x=abs(q.x),on=smoothstep(H_,H_-.5,Z)*smoothstep(.3,1.1,Z)*step(0.,t),f=1.-smoothstep(${f3(L - 0.4)},${f3(L)},uT);float id=mod(floor(Z*.55-uT*3.+x*.6),5.);vec3 e=id<.5?vec3(1.15,.32,1.7):id<1.5?vec3(.05,.42,1.6):id<2.5?vec3(2.2,.48,.05):id<3.5?vec3(.42,1.55,.95):vec3(.75,1.45,2.1);float lt=exp(-x*x*3.4)*(1.-x),ed=exp(-pw(abs(x-.94)*26.,2.));float pre=step(t,0.)*ss_(uT/${f3(F)})*ed*step(.5,fract(Z*1.6-uT*3.))*.7;col=mix(c1*.8,e,.45)*(lt*(.5+n)+ed*.5)+c1*pre;al=(lt*(.4+n*.6)+ed*.5)*on*f+pre;oc=.4;${K.foe ? 'col=mix(col,vec3(2.,.1,.07),clamp(ed,0.,1.));' : ''}`.replace('ss_(uT/', 'clamp(1.-abs(1.-uT/').replace(`${f3(F)})*ed`, `${f3(F)}),0.,1.)*ed`), { square: true }); m.position.z = len / 2; }
    X.push({ k: 'star', p: [0, y, z + 0.1], s: [0.7, 1.8], t: F - 0.03, l: 0.28 });
    for (let i = 0; i < K.n(26, 12); i++) { const a = R() * 6.283, d = 0.9 + 0.4 * R(); X.push({ k: 'glow', p: [Math.cos(a) * d, y + Math.sin(a) * d * 0.8, z + 0.5 * R()], d: [-Math.cos(a) * d * 0.9, -Math.sin(a) * d * 0.75, 0], s: [0.03, 0.09], t: R() * F * 0.5, l: F * 0.5, b: i % 3 === 0 }); }
    for (let i = 0; i < 5; i++) X.push({ k: 'star', p: [0, y, len - 0.3], s: [0.5, 1.05], t: F + 0.14 + i * 0.15, l: 0.2, b: i % 2 }); for (let i = 0; i < K.n(34, 15); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [0, y, len - 0.4], d: [Math.cos(a) * H * 1.3, Math.sin(a) * H, -0.5 * R()], s: 0.032, t: F + 0.14 + R() * 0.65, l: 0.24 + 0.14 * R(), b: i % 2 }); }
    bills(K, X, { g: 1.5, push: 0.5 }); return K.end(false, { fireTime: F });
  },
  // 레이저 피격. kind 0 꿈 1 바다 2 불 3 바람 4 얼음 (맞을 때마다 바꿔 준다)
  breath_hit: (THREE, opt) => {
    const PL = [[[0.12, 0.02, 0.2], [1.15, 0.32, 1.7], [2.2, 1.5, 2.6]], [[0, 0.05, 0.2], [0.06, 0.5, 1.7], [0.9, 1.8, 2.6]], [[0.4, 0.04, 0], [2.2, 0.5, 0.05], [2.8, 1.6, 0.5]], [[0.02, 0.14, 0.08], [0.42, 1.5, 0.95], [1.6, 2.5, 2.1]], [[0.05, 0.12, 0.2], [0.7, 1.35, 2.0], [2.0, 2.4, 2.7]]][opt?.kind || 0];
    const K = KT(THREE, opt, { r: 0.85, y: 1, life: 0.4, seed: 27 }, PL, LF), { r, y, life: L } = K.o, X = [], R = K.rnd; ring(K, r, { life: L * 0.8, h: 0.14, w: 0.35, seg: 40 });
    debris(K, new THREE.OctahedronGeometry(1, 0), fling(K, K.n(12, 6), r, { v: 3.4, s: 0.07, life: L, hot: 1 }), { base: PL[1].map((v) => v * 0.3), y, g: 9, gloss: 60, spec: 1.3 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1], l: L * 0.55 }); for (let i = 0; i < K.n(28, 13); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), R() - 0.2), s: 0.028, l: L * (0.45 + 0.45 * R()), b: i % 5 === 0 }); bills(K, X, { push: 0.8 }); return K.end(false);
  },
  /* ═════ 가젯 2: 고목. 대신 맞아 주고 둘레(r)의 아군을 회복시킨다 ═════
     fx.setHp(0~1): 줄어들수록 금이 가고 잎이 시든다. fx.hit(t): 맞은 순간 흔들림. 0이 되면 지우고 tree_break를 꺼낸다 */
  old_tree: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 2.8, life: 9, seed: 31 }, LF, SP), { r, life: L } = K.o, X = [], R = K.rnd, u = { uH: { value: 1 }, uK: { value: -9 } }, U = `uniform float uH,uK;${smooth}float sh(){float t=uT-uK;return t<0.||t>.5?0.:exp(-t*8.)*sin(t*48.);}float gw(){return ss(uT/.7)*(1.+.12*exp(-uT*4.)*sin(uT*17.));}float ou(){return ss((uT-${f3(L - 0.4)})/.4);}vec3 bend(vec3 p){float g=gw();p.y*=g*(1.-ou());p.xz*=mix(.45,1.,g);p.x+=sh()*.10*p.y+sin(uT*1.1)*.012*p.y*p.y;return p;}`;
    const P = [], N = [], Q = [], ix = [], tube = (pts, m, sd) => { const b0 = P.length / 3; pts.forEach(([x, yy, z, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), U1 = new THREE.Vector3(0.31, 0.12, 0.94).cross(T).normalize(), V1 = T.clone().cross(U1); for (let j = 0; j < m; j++) { const t = (j / m) * 6.28318, d = U1.clone().multiplyScalar(Math.cos(t)).addScaledVector(V1, Math.sin(t)); P.push(x + d.x * w, yy + d.y * w, z + d.z * w); N.push(d.x, d.y, d.z); Q.push((j / m) * 2 + sd, i * 0.32 + sd); } }); for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < m; j++) { const a = b0 + i * m + j, b = b0 + i * m + ((j + 1) % m); ix.push(a, a + m, b, b, a + m, b + m); } };
    // 세 줄기가 꼬인 몸통, 가지, 땅 위로 뻗은 뿌리
    for (let k = 0; k < 3; k++) tube(many(9, (i) => { const h = i / 8, a = k * 2.094 + h * 2.6, d = 0.23 * (1 - h * 0.45) + 0.1 * Math.pow(1 - h, 4); return [Math.cos(a) * d, h * 1.75, Math.sin(a) * d, 0.24 * (1 - h * 0.42) + 0.1 * Math.pow(1 - h, 5)]; }), 6, k * 0.3);
    const tips = []; for (let k = 0; k < 6; k++) { const a = k * 1.047 + 0.3, e = 0.75 + 0.25 * R(), h = 0.55 + 0.35 * (k % 2); tube(many(4, (i) => { const t = i / 3; return [Math.cos(a) * (0.1 + e * t), 1.35 + h * Math.pow(t, 0.8) * 0.9, Math.sin(a) * (0.1 + e * t), 0.13 * (1 - t * 0.65)]; }), 4, k * 0.21); tips.push([Math.cos(a) * (e + 0.08), 1.45 + h * 0.9, Math.sin(a) * (e + 0.08)]); }
    for (let k = 0; k < 7; k++) { const a = k * 0.8976 + 0.2, e = 0.75 + 0.35 * R(), c = (R() - 0.5) * 0.9; tube(many(4, (i) => { const t = i / 3; return [Math.cos(a + c * t) * (0.18 + e * t), 0.22 * Math.pow(1 - t, 1.6) - 0.03 * t, Math.sin(a + c * t) * (0.18 + e * t), 0.15 * (1 - t * 0.8)]; }), 4, k * 0.17); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('gN', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('gQ', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(ix);
    K.add(g, K.mat(`${U}attribute vec3 gN;attribute vec2 gQ;varying vec3 vN,vV,vO;varying vec2 vU;void main(){vO=position;vU=gQ;float n=texture2D(tN,gQ*vec2(.5,.7)).a;vN=normalMatrix*gN;vec4 m=modelViewMatrix*vec4(bend(position+gN*(n-.5)*.07),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `${U}${BARK}varying vec3 vN,vV,vO;varying vec2 vU;void main(){float gl;vec3 c=bark(vN,vV,vU*vec2(1.6,4.2),(vO.y<.35?.08:-.04)-.1*(1.-uH),gl);float p=.6+.4*sin(uT*2.4-vO.y*3.);float d=1.-uH,ck=texture2D(tN,vU*vec2(.7,1.1)+.4).g,cr=smoothstep(.09*d,.0,abs(ck-.5))*step(.02,d);vec3 o=c*(1.-cr*.7)+(d1*(.55*p)+d2*.22*p)*gl*(.35+.65*uH)+vec3(2.2,.75,.1)*cr*(.35+.5*d);float t=uT-uK;o+=vec3(1.,.8,.5)*exp(-max(t,0.)*16.)*step(0.,t)*.16;gl_FragColor=vec4(tm(o),1.);}`, { u, solid: true }), null, 3);
    // 뭉게뭉게 잎 덩이 + 튀어나온 잎
    const bl = [[0, 2.5, 0, 0.72]]; tips.forEach((t, i) => bl.push([t[0], t[1] + 0.14, t[2], 0.46 + 0.1 * (i % 2)]));
    K.add(new THREE.IcosahedronGeometry(1, 1), K.mat(`${U}attribute vec4 iA;varying vec3 vN,vV,vO;varying float vY,vC;void main(){vO=position+iA.xyz;float n=texture2D(tN,vO.xy*.55+vO.z*.4).a,n2=texture2D(tN,vO.zy*.9+vO.x*.5).g;vC=n*.6+n2*.4;vY=position.y;float s=ss((uT-.35-iA.w*.25)/.45)*(.55+.45*uH);vec3 p=iA.xyz+position*vec3(1.,.78,1.)*iA.w*s*(.46+.5*vC)*(1.+.02*sin(uT*2.+iA.x*5.));vN=normalMatrix*normalize(position+vec3(0.,.25,0.)+(vec3(n,n2,n)-.5)*1.1);vec4 m=modelViewMatrix*vec4(bend(p),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `${U}varying vec3 vN,vV,vO;varying float vY,vC;void main(){vec3 w3=pow(abs(normalize(vN)),vec3(3.));w3/=w3.x+w3.y+w3.z;float n=texture2D(tN,vO.xy*1.1).a*.5+texture2D(tN,vO.zy*1.1).a*.5,m=texture2D(tN,vO.xy*2.).g*.5+texture2D(tN,vO.zy*2.+.4).g*.5;vec3 b=mix(vec3(.008,.035,.006),vec3(.05,.16,.016),smoothstep(-.6,.9,vY+(vC-.5)*1.4+(n-.5)*.7));b=mix(b,vec3(.42,.24,.05),(1.-uH)*smoothstep(.4,.7,m)*.6);vec3 o=shade(vN,vV,b*(.65+m*.7),12.,.10)+c1*smoothstep(.62,.8,n*.6+m*.4)*.12*uH;gl_FragColor=vec4(tm(o),1.);}`, { u, solid: true }), { iA: bl.flat() }, 4);
    const la = [], lb = []; for (let i = 0; i < K.n(330, 130); i++) { const c = bl[i % bl.length], a = R() * 6.283, y = R() * 1.7 - 0.7, s = Math.sqrt(Math.max(0, 1 - y * y)), q = c[3] * (0.84 + 0.2 * R()); la.push(c[0] + Math.cos(a) * s * q, c[1] + y * q * 0.78, c[2] + Math.sin(a) * s * q, 0.27 + 0.13 * R()); lb.push(Math.atan2(Math.cos(a), Math.sin(a)) + (R() - 0.5), -y * 1.1 + (R() - 0.5) * 0.8, R(), R()); }
    K.add(leafCard(THREE), K.mat(`${U}attribute vec4 iA,iB;varying vec3 vN,vV;varying float vR;void main(){vR=iB.z;float s=ss((uT-.55-iB.w*.3)/.3)*step(iB.w*.9,uH+.12);mat3 M=rotAx(vec3(0.,1.,0.),iB.x)*rotAx(vec3(1.,0.,0.),iB.y+.14*sin(uT*2.4+iB.w*20.)+sh()*.6);vN=normalMatrix*(M*normalize(vec3(-sign(position.x)*.45,1.,0.)));vec4 m=modelViewMatrix*vec4(bend(iA.xyz)+M*position*iA.w*s*(1.-ou()),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `${U}varying vec3 vN,vV;varying float vR;void main(){vec3 b=mix(vec3(.035,.15,.012),vec3(.20,.40,.04),vR);b=mix(b,vec3(.5,.27,.04),step(uH*.9,vR));gl_FragColor=vec4(tm(shade(vN,vV,b,24.,.3)+c1*.06),1.);}`, { u, solid: true }), { iA: la, iB: lb }, 5);
    const fm = floor(K, r, r, `float io=smoothstep(.2,.7,uT)*(1.-smoothstep(${f3(L - 0.4)},${f3(L)},uT)),R=ez((uT-.2)/.6);float n=texture2D(tN,q*.6).r,m=texture2D(tN,q*1.2).a;float w=r+(n-.5)*.12;float t=w*9.,rg=smoothstep(.17,.03,abs(fract(t)-.5))*(.3+.7*hh(floor(t)+3.));float wv=exp(-pw(abs(fract(w-uT*.45)-.5)*9.,2.))*smoothstep(1.,.3,r);float e=exp(-pw(abs(r-.965)*55.,2.))*(.55+.45*n),lf=step(.90,r)*step(r,.94)*step(.35,fract(a*6.3662+uT*.15));col=c0*1.4+c1*(rg*.3+wv*.5+e+lf*.5)+c2*(wv*rg*.5+e*.15);al=((1.-smoothstep(.1,1.,r))*.34+rg*.16+wv*.30+e*.9+lf*.6)*io*step(r,R);oc=.55;${K.foe ? 'col=mix(col,vec3(2.,.1,.07),clamp(e+lf,0.,1.));' : ''}`); fm.position.y = 0;
    flies(K, many(K.n(9, 5), (i) => { const a = i * 2.39996; return [Math.cos(a) * 1.25, 1.3 + 1.1 * R(), Math.sin(a) * 1.25, 0.15 + 0.06 * R(), R() * 20, 0.6 + 0.4 * R(), 0.45, i % 4 === 0 ? 1 : 0]; }), { life: L });
    for (let i = 0; i < K.n(46, 20); i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.9, l = 1.1 + 0.9 * R(), f = i % 3 === 0; X.push(f ? { k: 'glow', p: pol(a, 0.9 * R(), 1.9), d: [0.4 * (R() - 0.5), -1.5, 0.4 * (R() - 0.5)], s: [0.055, 0.03], t: R() * 2, l, b: 1 } : { k: 'glow', p: pol(a, d, 0.08), d: [0, 0.7 + 0.8 * R(), 0], s: [0.075, 0.025], t: R() * 2, l }); }
    const bm = bills(K, X, { loop: 1, g: 0, push: 0.2 }), e = K.end(false), up = e.update; let now = 0; e.update = (t, d) => { now = t; bm.visible = t > 0.5 && t < L - 0.4; return up(t, d); }; e.setHp = (v) => { u.uH.value = Math.min(1, Math.max(0, v)); }; e.hit = () => { u.uK.value = now; }; return e;
  },
  tree_break: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.9, life: 1.1, seed: 37 }, SP, LF), { r, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.5, h: 0.45, w: 0.6 });
    debris(K, new THREE.CylinderGeometry(0.34, 0.45, 2.2, 5), fling(K, K.n(24, 12), r * 0.92, { v: 5.5, s: 0.15, life: L, hot: 0.4 }), { base: [0.17, 0.1, 0.05], b2: [0.36, 0.24, 0.12], y: 1, g: 14, spin: 9 });
    debris(K, leafCard(THREE), fling(K, K.n(60, 28), r, { v: 4.6, s: 0.25, life: L, min: 0.2, hot: 0 }), { base: [0.07, 0.24, 0.03], b2: [0.32, 0.42, 0.06], y: 1.9, g: 7.5, spin: 11, gloss: 20, spec: 0.3 });
    floor(K, r, r, `float f=1.-smoothstep(.5,1.,uP),k=smoothstep(0.,.08,uP);float n=texture2D(tN,q*.6).r;float t=(r+(n-.5)*.14)*7.,rg=smoothstep(.16,.03,abs(fract(t)-.5))*(1.-r);col=vec3(.03,.02,.01)+c1*rg*pw(1.-uP,1.5)*1.3+c2*exp(-r*r*8.)*pw(1.-uP,4.);al=((1.-smoothstep(.4,.95,r+(n-.5)*.3))*.65+rg*.4)*f*k;`);
    X.push({ k: 'star', p: [0, 1.2, 0], s: [0.7, 1.8], l: L * 0.25 }); for (let i = 0; i < K.n(12, 7); i++) X.push({ k: 'smoke', p: pol(R() * 6.283, 0.2, 0.4 + R()), d: pol(R() * 6.283, r * 0.55, 0.3 * R()), s: [0.25, 0.6], l: L * (0.6 + 0.3 * R()) });
    for (let i = 0; i < K.n(44, 20); i++) X.push({ k: i % 3 ? 'spark' : 'glow', p: [0, 1.1, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 1.4 * R() - 0.3), s: i % 3 ? 0.03 : [0.1, 0.03], l: L * (0.4 + 0.5 * R()), b: i % 2 }); bills(K, X, { g: 3, push: 0.7, smoke: [0.16, 0.13, 0.08] }); return K.end(false);
  },
  // ═════ 스타파워 2: 고목의 수액 방어막. 캐릭터 그룹에 붙인다 (life초) ═════
  sap_shield: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.98, y: 0.98, life: 4, seed: 41 }, SP, LF), { r, y, life: L } = K.o, X = [], R = K.rnd, IO = `(ss(uT/.35)*(1.-ss((uT-${f3(L - 0.25)})/.25)))`, u = { uK: { value: -9 }, uA: { value: 0 } }; let now = 0;
    // 나이테 결이 흐르는 호박빛 막
    K.add(new THREE.IcosahedronGeometry(1, K.low ? 4 : 7), K.mat(`${smooth}varying vec3 vN,vV,vO;void main(){vO=position;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(vec3(0.,${f3(y)},0.)+position*vec3(1.,1.08,1.)*${f3(r)}*(.7+.3*ez(uT*3.)),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `uniform float uK,uA;${smooth}varying vec3 vN,vV,vO;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));vec3 o=normalize(vO);float n=texture2D(tN,o.xy*.35+o.z*.3).r,m=texture2D(tN,o.zy*.5+uT*.03).a;float w=acos(clamp(dot(o,normalize(vec3(.5,.45,-.75))),-1.,1.))+(n-.5)*.35;float rg=smoothstep(.16,.02,abs(fract(w*5.-uT*.18)-.5))*(.4+.6*m);float gr=ss(uT/.45*1.4-(o.y*.5+.5)),fr=exp(-pw(abs(uT/.45*1.4-(o.y*.5+.5)-.2)*6.,2.))*step(uT,.7);float t=uT-uK,h=t<0.?0.:exp(-t*5.)*exp(-pw(abs(acos(clamp(dot(o,vec3(cos(uA),.1,sin(uA))),-1.,1.))-t*3.)*5.,2.));put(c0*.8+c1*(pw(f,2.2)*.9+rg*.55+fr)+c2*(pw(f,6.)*.7+h*1.2+fr*.4)+d1*rg*m*.25,(pw(f,2.)*.7+rg*.32+.05+h*.7+fr*.5)*gr*${IO},.35);}`, { side: THREE.FrontSide, u }), null, 14);
    // 둘레를 도는 잎
    K.add(leafCard(THREE), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;varying float vR;void main(){vR=iA.w;float a=iA.x+uT*(iA.y>.5?1.5:-1.2),t=iA.y>.5?.32:-.38;vec3 c=vec3(cos(a),0.,sin(a))*${f3(r * 1.02)};c.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*c.yz;c.y+=${f3(y)};mat3 M=rotAx(vec3(0.,1.,0.),-a+(iA.y>.5?3.14:0.))*rotAx(vec3(0.,0.,1.),.7+.3*sin(uT*3.+iA.x*4.));vN=normalMatrix*(M*normalize(vec3(-sign(position.x)*.45,1.,0.)));vec4 m=modelViewMatrix*vec4(c+M*position*iA.z*${IO},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vR;void main(){gl_FragColor=vec4(tm(shade(vN,vV,mix(vec3(.07,.24,.025),vec3(.3,.5,.06),vR),24.,.4)+d1*.12),1.);}`, { solid: true }), { iA: many(K.n(22, 12), (i) => [(i / 11) * 6.283 + 0.2 * R(), i % 2, 0.13 + 0.07 * R(), R()]).flat() }, 5);
    floor(K, r, r, `float io=smoothstep(0.,.3,uT)*(1.-smoothstep(uL-.25,uL,uT)),lf=step(a/6.28318+.5,1.-uT/uL);float e=step(.86,r)*step(r,.93);col=c1*(e*(.15+lf)+.2)+c2*e*lf*.25;al=(e*(.2+lf*.8)+(1.-smoothstep(.3,1.,r))*.3)*io;oc=.5;`);
    for (let i = 0; i < K.n(16, 8); i++) { const a = R() * 6.283; X.push({ k: 'glow', p: pol(a, r * 0.95, 0.4 + 1.1 * R()), d: [0, 0.5, 0], s: [0.06, 0.02], t: R(), l: 0.5 + 0.4 * R(), b: i % 2 }); } const bm = bills(K, X, { loop: 1, g: 0, push: 0.2 }), e = K.end(false), up = e.update; e.update = (t, d) => { now = t; bm.visible = t > 0.3 && t < L - 0.3; return up(t, d); }; e.hit = (x = 0, z = 1) => { u.uK.value = now; u.uA.value = Math.atan2(z, x); }; return e;
  },
  sap_break: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.4, y: 1, life: 0.55, seed: 43 }, SP, LF), { r, y, life: L } = K.o, X = [], R = K.rnd; ring(K, r, { life: L * 0.7, h: 0.25, w: 0.45, seg: 44 });
    debris(K, new THREE.TetrahedronGeometry(1, 0), fling(K, K.n(28, 14), r, { v: 3.8, s: 0.13, life: L, hot: 0.8 }), { base: [0.5, 0.25, 0.04], b2: [0.7, 0.42, 0.1], y, g: 10, gloss: 60, spec: 1.6, start: r * 0.45 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.3], l: L * 0.4 }); for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.5 + 0.45 * R()), R() - 0.2), s: 0.028, l: L * (0.45 + 0.45 * R()), b: i % 3 === 0 }); bills(K, X, { g: 3, push: 0.7 }); return K.end(false);
  },
};
