// 바다와 얼음 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 바다: 깊은 남색 → 청록 → 흰 거품 / 얼음: 옅은 하늘색
const A = [[0.004, 0.06, 0.2], [0.03, 0.55, 1.15], [0.75, 1.9, 2.3]], I = [[0.03, 0.12, 0.3], [0.25, 0.85, 1.5], [1.5, 2.2, 2.6]];
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), MIST = [1.15, 1.45, 1.6];
const RED = (K) => (K.o.enemy ? 'c=vec3(dot(c,vec3(.34))*1.25,dot(c,vec3(.2))*.42,dot(c,vec3(.2))*.42);' : '');
const RC = (K) => (K.o.enemy ? 'col=vec3(dot(col,vec3(.4))*1.2,dot(col,vec3(.2))*.5,dot(col,vec3(.2))*.5);' : '');
const FOG = (K, c) => (K.o.enemy ? [1.6, 0.85, 0.8] : c);
// 물: 여러 방향의 잔물결 + 하늘 반사 + 깊이에 따른 색 흡수 + 레이스 거품. th = 얇은 정도, fo = 거품 정도. 결과의 a = 불투명도
const SEA = (K) => `vec4 sea(vec2 p,vec3 N,vec3 V,float th,float fo){N=normalize(N);V=normalize(V);if(dot(N,V)<0.)N=-N;vec2 wp=(texture2D(tN,p*.09+uT*.012).rg-.5)*1.1,w=p+wp;vec2 g=vec2(0.);float px=length(fwidth(p));float h=0.,fq=1.5,am=.36,an=.6;for(int i=0;i<${K.low ? 4 : 7};i++){vec2 d=vec2(cos(an),sin(an));float ph=dot(w,d)*fq+uT*sqrt(fq)*1.5+float(i)*1.9;float e=exp(sin(ph)-1.),fa=exp(-pw(fq*px*1.1,2.));h+=am*e*fa;g+=d*am*fq*e*cos(ph)*fa;w-=d*e*cos(ph)*am*.12;an+=2.39996;fq*=1.5;am*=.66;}
 vec3 No=N;N=normalize(N+(viewMatrix*vec4(-g.x*.42,0.,-g.y*.42,0.)).xyz);vec3 U=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),L=normalize((viewMatrix*vec4(.4,.8,.35,0.)).xyz);float nv=max(dot(N,V),0.),fr=.03+.97*pw(1.-nv,5.);vec3 Rf=reflect(-V,N);float up=clamp(dot(Rf,U),0.,1.);vec3 sky=mix(vec3(.80,.92,1.),vec3(.12,.30,.62),pw(up,.55))+vec3(.5,.55,.5)*pw(max(dot(Rf,L),0.),8.);
 float dp=mix(2.6,.22,th)*(1.05-h*.55),df=max(dot(N,L),0.);vec3 ab=exp(-vec3(2.3,.78,.52)*dp);vec3 c=vec3(.40,.72,.70)*ab*(.40+.75*df)+vec3(.003,.034,.075)*(.55+.7*df);c+=vec3(.015,.24,.23)*th*(.25+.75*pw(1.-max(dot(No,L),0.),1.5));c*=.82+h*.55;
 vec2 q=p*.52+wp*.8;float a1=texture2D(tN,q+uT*vec2(.022,.016)).a,a2=texture2D(tN,q*1.06-uT*vec2(.019,-.021)+.37).a,cs=exp(-abs(a1-a2)*24.);c+=vec3(.22,.50,.48)*cs*(.06+th*.40);c=mix(c,sky,clamp(fr*1.15+.05,0.,.9));c+=vec3(1.7,1.65,1.5)*(pw(max(dot(Rf,L),0.),260.)*1.1+pw(max(dot(Rf,L),0.),40.)*.14);
 float b1=texture2D(tN,p*.42+wp*.8).r,b2=texture2D(tN,p*.45+wp*.8+.5).b,b3=texture2D(tN,p*.95-wp).b,b4=texture2D(tN,p*.99-wp+.3).r,aa=clamp(px*2.2,0.,.6);float lc=max(exp(-abs(b1-b2)*(11.-6.5*fo)*(1.-aa*.4)),exp(-abs(b3-b4)*(10.-6.*fo))*(.8-aa)),bb=b3*.55+b1*.45;float fm=clamp(smoothstep(.98-fo*.9,1.28-fo*.75,lc*.85+bb*.3)*smoothstep(0.,.2,fo)+smoothstep(.62,1.02,fo+(bb-.5)*.7),0.,1.);c=mix(c,vec3(.86,.94,.97)*(.50+.45*df+.34*bb),fm*.95);${RED(K)}return vec4(c,clamp(max(1.-exp(-dp*1.55)+fr*.5,fm),0.,1.));}`;
// 부드럽게 말리는 파도 단면. prof(v, curl): x = 앞뒤, y = 높이 0~1. curl 0이면 완만한 너울
const PROF = `const vec2 PF[11]=vec2[11](vec2(-2.7,0.),vec2(-1.75,.13),vec2(-.95,.43),vec2(-.32,.80),vec2(.18,.99),vec2(.60,.97),vec2(.80,.77),vec2(.62,.52),vec2(.50,.26),vec2(.72,.06),vec2(1.15,0.));vec2 prof(float v,float cu){float s=clamp(v,0.,1.)*10.;int i=int(min(floor(s),9.));float f=s-float(i);vec2 a=PF[i>0?i-1:0],b=PF[i],c=PF[i+1],d=PF[i<9?i+2:10];vec2 r=.5*((2.*b)+(-a+c)*f+(2.*a-5.*b+4.*c-d)*f*f+(-a+3.*b-3.*c+d)*f*f*f);float z=mix(-2.7,1.6,v);return mix(vec2(z,exp(-z*z*1.1)*(1.-pw(abs(z)/2.75,6.))),r,cu);}`;
const LIP = `(exp(-pw(abs(v-.47)*6.2,2.))*1.05)`;
// 출렁이는 물 표면. S(u,v)가 모양을 정하고 gF(거품) gT(얇음) gE(가장자리, 0이면 사라짐)를 채운다
function water(K, geo, decl, S, { inst, u, pre = '', order = 3, uv = 'p.xz' } = {}) {
  const m = K.add(geo, K.mat(`${inst ? 'attribute vec4 iA;' : ''}${PROF}${decl}float gF,gT,gE;varying vec3 vN,vV;varying vec2 vP2;varying float vF,vT,vE;vec3 S(float u,float v){${S}}void main(){${pre}float su=position.x>.985?-1.:1.,sv=position.y>.98?-1.:1.;vec3 a=S(position.x+.012*su,position.y),b=S(position.x,position.y+.012*sv),p=S(position.x,position.y);vF=gF;vT=gT;vE=gE;vec3 n=cross(b-p,a-p)*su*sv;n=length(n)>1e-8?normalize(n):vec3(0.,1.,0.);vN=normalMatrix*n;vP2=${uv};vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    SEA(K) + `varying vec3 vN,vV;varying vec2 vP2;varying float vF,vT,vE;void main(){float n=texture2D(tN,vP2*.55+uT*.02).r*.7+texture2D(tN,vP2*1.1).r*.3,e=vE-n*.32;if(e<=0.)discard;float ed=smoothstep(0.,.22,e),ri=exp(-pw(abs(e-.13)*11.,2.));vec4 w=sea(vP2,vN,vV,max(vT,(1.-smoothstep(0.,.5,e))*.9),max(vF,ri*.62));put(w.rgb,w.a*ed,1.);}`, { u }), inst, order);
  m.material.depthWrite = true; return m;
}
// 물방울과 물보라 입자
const spray = (K, X, o = {}) => bills(K, X, { smoke: FOG(K, MIST), a: A, b: I, g: 5, ...o });
// 얼음 결정. 항목 [x, y, z, 높이, 굵기, 기울기x, 기울기z, 자라는 때]. grow = 크기 GLSL (t = 자란 시간)
function ice(K, list, grow, { u, pre = '' } = {}) {
  const a = [], b = []; for (const [x, y, z, h, w, lx, lz, t] of list) { a.push(x, y, z, h); b.push(w, lx, lz, t); }
  const g = new K.THREE.LatheGeometry([[1, 0], [0.92, 0.62], [0.5, 0.9], [0.001, 1]].map((v) => new K.THREE.Vector2(...v)), 5).toNonIndexed();
  return K.add(g, K.mat(`${u ? Object.keys(u).map((k) => `uniform float ${k};`).join('') : ''}attribute vec4 iA,iB;varying vec3 vP,vO;varying float vG;void main(){float t=uT-iB.w,g=${grow};vG=exp(-max(t,0.)*4.);vO=position+iA.xyz*.7;float ro=iA.x*9.+iA.z*5.;vec3 q=rotAx(vec3(0.,1.,0.),ro)*position;vec3 p=vec3(q.x*iB.x*min(g*1.4,1.),q.y*iA.w*g,q.z*iB.x*min(g*1.4,1.));p.xz+=iB.yz*p.y;p+=iA.xyz;${pre}vec4 m=modelViewMatrix*vec4(p,1.);vP=m.xyz;gl_Position=projectionMatrix*m;}`,
    ICEF(K), { solid: true, a: I, u }), { iA: a, iB: b }, 4);
}
const ICEF = (K) => `varying vec3 vP,vO;varying float vG;void main(){vec3 n=normalize(cross(dFdx(vP),dFdy(vP))),v=normalize(-vP);if(dot(n,v)<0.)n=-n;float w=texture2D(tN,vO.xy*.6+vO.z*.4).a,k=texture2D(tN,vO.zy*.5+vO.x*.3).r;vec3 L=normalize((viewMatrix*vec4(.4,.8,.35,0.)).xyz);float d=max(dot(n,L),0.),f=pw(1.-max(dot(n,v),0.),2.2),s=pw(max(dot(normalize(L+v),n),0.),50.);vec3 c=mix(vec3(.03,.22,.48),vec3(.20,.62,.86),d*.7+w*.35);c+=vec3(.35,.75,1.)*(f*.8+exp(-abs(w-.5)*46.)*.35+exp(-abs(k-.5)*46.)*.2)+vec3(1.2)*s+vec3(.25,.6,.9)*vG*.8;c=mix(c,vec3(.78,.93,1.),smoothstep(.45,.9,(normalize((vec4(n,0.)*viewMatrix).xyz)).y)*.45);${RED(K)}gl_FragColor=vec4(tm(c),1.);}`;
// 날아가는 얼음 조각
const iceBits = (K, list, o) => { const m = debris(K, new K.THREE.OctahedronGeometry(1, 0).scale(0.55, 1.2, 0.4), list, { base: [0.3, 0.68, 0.9], gloss: 60, spec: 1.4, a: I, ...o }); return m; };
export const EFFECTS = {
  // ═════ 평타: 누르는 동안 이어지는 물줄기 (앰버 방식) ═════
  //   기본: 원점에서 +Z로 계속 나간다
  //   opt.manual = true: scene 원점에 하나만 둔다. 누르는 동안 매 프레임 aim(위치, 방향), 손을 떼면 stop(). 방향을 돌리면 물줄기가 휜다
  sea_attack: (THREE, opt) => {
    const K = kit(THREE, opt, { len: 5.6, w: 2.1, speed: 8, gap: 0.07, seed: 3 }, A, I), { len, w, speed, gap, manual } = K.o, n = Math.min(24, Math.ceil(len / speed / gap) + 4), R = K.rnd, M = n - 1;
    const P = many(n, () => new THREE.Vector4(0, 0, -99, 0)), E = many(n, () => new THREE.Vector4(0, 1, 1, 0)), uO = { value: 0 }, u = { uS: { value: P }, uE: { value: E }, uO }; let now = 0, on = false, id = 0, last = -99, want = true;
    // 점들을 부드러운 곡선으로 잇는다. gK = 나간 거리 비율, gI = 물결 번호
    const D = `uniform vec4 uS[${n}],uE[${n}];uniform float uO;float gK,gI,gB;vec2 pt(int i){vec4 a=uS[i];float s_=(uT-a.z)*${f3(speed)};return a.xy+uE[i].xy*(uE[i].w>0.?min(s_,uE[i].w):s_);}vec2 cv(float s,out vec2 tg){int i=int(clamp(floor(s),0.,${f3(M - 1)}));float f=s-float(i);int h=i>0&&uE[i].z<.5?i-1:i,j=i+1,k=j<${M}&&uE[j<${M}?j+1:j].z<.5?j+1:j;if(uE[j].z>.5){f=1.;h=j;i=j;}vec2 a=pt(h),b=pt(i),c=pt(j),d=pt(k);gB=uE[j].z>.5?0.:1.;float c0_=uE[i].z>.5?f:(i>0&&uE[i-1].z>.5?1.+f:(i>1&&uE[i-2].z>.5?2.+f:3.)),c1_=uO>.5?3.:${f3(M)}-s;if(j<${M}&&uE[j<${M}?j+1:j].z>.5)c1_=1.-f;float cp=min(min(c0_,c1_)/3.,1.);gB*=sqrt(max(1.-(1.-cp)*(1.-cp),0.));float ta=mix(uS[i].z,uS[j].z,f);gK=(uT-ta)*${f3(speed / len)};gI=mix(uS[i].w,uS[j].w,f);tg=.5*((c-a)+(2.*a-5.*b+4.*c-d)*2.*f+(-a+3.*b-3.*c+d)*3.*f*f);return .5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(-a+3.*b-3.*c+d)*f*f*f);}`;
    const WD = (k) => `mix(.55,${f3(w / 2 * 1.04)},smoothstep(0.,.75,${k}))`;
    water(K, grid(THREE, K.n(64, 36), K.n(14, 8)), D, `vec2 tg,c=cv(u*${f3(M)},tg);float l=length(tg);vec2 d=l>1e-4?tg/l:vec2(0.,1.);float x=v*2.-1.,k=clamp(gK,0.,1.2),end=1.-smoothstep(.8,1.,k),W=${WD('k')}*(.35+.65*gB);float ds=gI*${f3(gap * speed)},ph=ds*${f3(6.28318 / 1.15)}-x*x*1.9+sin(ds*1.7+x*2.)*.7+sin(x*3.-ds*.9)*.5;float cr=pw(.5+.5*sin(ph),2.2),c2_=.5+.5*sin(ds*2.9+x*3.4),bo=1.-pw(abs(x),2.);float H=(.16+.34*smoothstep(0.,.25,k)*(.55+.45*end))*bo;gF=.26+cr*.62*bo+smoothstep(.6,1.,k)*.45+pw(abs(x),4.)*.3;gT=.42+cr*.3+pw(abs(x),2.)*.3;gE=(1.-pw(abs(x),5.))*end*gB*1.15*smoothstep(0.,.06,k+.03);vec2 q=c+vec2(d.y,-d.x)*x*W*(1.+.07*sin(ds*2.3+x*1.5));return vec3(q.x,.04+H*(.45+.42*cr+.16*c2_)*gB,q.y);`, { u, uv: `vec2((position.y*2.-1.)*${f3(w / 2)},gI*${f3(gap * speed)})` });
    const m = K.n(110, 50); K.add(new THREE.PlaneGeometry(2, 2), K.mat(`attribute vec4 iA;` + D + `varying vec2 q;varying float vA,vM;void main(){q=position.xy;vec2 tg,c=cv(iA.x*${f3(M)},tg);vec2 d=normalize(tg+vec2(0.,1e-4));float t=fract(uT*1.7+iA.w*7.),x=iA.y*2.-1.;vM=step(.82,iA.z);if(gB<.6||gK>.96||gK<0.){gl_Position=vec4(2.,2.,2.,1.);return;}vA=(1.-t)*smoothstep(0.,.15,t);float W=${WD('gK')};vec2 o=c+vec2(d.y,-d.x)*x*W*(1.+t*.12);vec3 p=vec3(o.x,.32+t*(1.-t)*(1.2+iA.w*1.4),o.y);float s=vM>.5?.13+.16*t:.018+.026*iA.w;vec4 v=modelViewMatrix*vec4(p,1.);v.xy+=q*s;gl_Position=projectionMatrix*v;}`,
      `varying vec2 q;varying float vA,vM;void main(){float r=length(q);if(r>1.)discard;float n=texture2D(tN,q*.3+vA).r;float hi=smoothstep(.55,.05,length(q-vec2(-.25,.3)));vec3 c=vM>.5?vec3(.75,.92,1.):mix(vec3(.12,.55,.75),vec3(1.4,1.6,1.7),hi+pw(r,3.)*.35);${RED(K)}put(c,vM>.5?smoothstep(1.,0.,r+(n-.5)*.6)*vA*.35:(1.-smoothstep(.8,1.,r))*min(1.,vA*4.)*.9,1.);}`, { u }), { iA: many(m, () => [R(), R(), R(), R()]).flat() }, 10);
    const e = K.end(true), up = e.update, Q = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
    const push = (br) => { for (let i = 0; i < M; i++) { P[i].copy(P[i + 1]); E[i].copy(E[i + 1]); } E[M].z = br; };
    // 디톡에서 더한 것: reach = 벽까지 거리(없으면 끝까지). 물이 벽을 뚫고 보이지 않게 거기서 멈춘다
    e.aim = (p, d, reach = 0) => { const l = Math.hypot(d.x, d.z) || 1; if (!on) { on = true; push(1); P[M].set(p.x, p.z, now, ++id); E[M].set(d.x / l, d.z / l, 1, reach); push(0); P[M].w = id; } if (now - P[M - 1].z >= gap) push(0); const a = P[M - 1]; P[M].set(p.x, p.z, now, a.w + (now - a.z) / gap); E[M].x = d.x / l; E[M].y = d.z / l; E[M].w = reach; last = now; };
    e.fire = e.aim; e.stop = () => { on = false; want = false; }; e.start = () => { want = true; };
    e.update = (t, dt) => { now = t; if (!manual && want) e.aim(Q, Z); uO.value = on ? 1 : 0; up(t, dt); const live = on || t < last + len / speed + 0.05; e.object.visible = live; return manual || live; };
    return e;
  },
  sea_hit: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.9, y: 0.9, life: 0.4, seed: 7 }, A, I), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.85, h: 0.12, w: 0.5, y: 0.05, seg: 36 });
    for (let i = 0; i < K.n(10, 5); i++) X.push({ k: 'smoke', p: [0, y, 0], d: pol(R() * 6.283, r * 0.5, 0.4 * (R() - 0.2)), s: [0.16, 0.36], l: L * (0.6 + 0.35 * R()) });
    for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 0.3 + 0.7 * R()), s: 0.034, t: 0.02 * R(), l: L * (0.6 + 0.4 * R()), b: i % 2 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.25, 0.5], l: L * 0.35 }); spray(K, X, { g: 7, push: 1.3 });
    return K.end(false);
  },
  // ═════ 궁극기: 파도가 되어 달린다 ═════
  // 파도 몸체 (반복). 캐릭터를 숨기고 그 자리에, 가는 방향 = +Z
  //   매 프레임 follow(x, z, dt): 그 자리로 옮기고, 방향은 부드럽게 돌며 꼬리가 늦게 따라 휜다
  sea_ult_form: (THREE, opt) => {
    const K = kit(THREE, opt, { w: 4.6, y: 2, seed: 11 }, A, I), { w, y: H0 } = K.o, X = [], R = K.rnd, uB = { value: 0 }, BD = `uniform float uB;vec3 bend(vec3 p){float t=max(-p.z,0.);float a=uB*t*.42;p.x+=uB*t*t*.34;p.z+=abs(a)*t*.18;return p;}`;
    const GW = `(1.-exp(-uT*4.5)*(1.+4.5*uT))`;
    water(K, grid(THREE, K.n(38, 24), K.n(34, 20)), BD, `float x=u*2.-1.,g=${GW},e=pw(max(cos(x*1.5708),0.),.75),br=.5+.5*sin(uT*1.7);float H=${f3(H0)}*g*e*(1.+.05*sin(uT*1.7)+.05*sin(x*3.+uT*1.3));vec2 q=prof(v,smoothstep(.12,.75,e)*(.86+.14*br)*g);float bk=clamp(-q.x/2.7,0.,1.);gT=.22+smoothstep(.2,.5,v)*(.25+.5*q.y);gF=${LIP}*(.45+.55*e)+smoothstep(.84,1.,v)*.75+.20+.16*(1.-bk);gE=(1.-pw(x*x+bk*bk*.92,2.6))*1.3*(1.-smoothstep(.96,1.,v)*.5);return bend(vec3(x*${f3(w / 2)}*(1.-.06*q.y)*(1.-bk*.12),.03+q.y*H,(q.x<0.?q.x*(.5+.5*e)*.95:q.x*(.6+.4*e))-x*x*.55+sin(x*2.4+uT*1.2)*.07));`, { u: { uB }, uv: 'vec2(p.x,p.z*.85+p.y*.75+uT*.8)' });
    floor(K, w * 0.6, 2.7, `float n=texture2D(tN,q*.7+vec2(0.,uT*.22)).a,m=texture2D(tN,q*.72+vec2(.4,uT*.26)).a;float e=1.-smoothstep(.45,1.,r+(n-.5)*.45),lc=exp(-abs(n-m)*15.);col=mix(vec3(.02,.30,.46),vec3(.75,.92,.98),lc*.85);${RC(K)}al=e*(.38+lc*.5);oc=1.;`);
    for (let i = 0; i < K.n(30, 14); i++) { const x = (R() - 0.5) * w * 0.7, e = Math.cos((x / (w / 2)) * 1.57); X.push({ k: i % 4 ? 'spark' : 'smoke', p: [x, H0 * 0.95 * e, 0.45 - x * x * 0.18], d: [(R() - 0.5) * 0.35, 0.12 + 0.3 * R(), -0.5 - 0.9 * R()], s: i % 4 ? 0.028 : [0.16, 0.42], t: R() * 2, l: 0.6 + 0.5 * R(), b: i % 2 }); }
    for (let i = 0; i < K.n(16, 8); i++) { const x = (R() - 0.5) * w * 0.8; X.push({ k: 'smoke', p: [x, 0.14, 1 - x * x * 0.18], d: [(R() - 0.5) * 0.3, 0.22, 0.3 * R()], s: [0.16, 0.4], t: R() * 2, l: 0.7 + 0.3 * R() }); }
    const b = spray(K, X, { loop: 1, g: 1, push: 0.2 }); b.material.fragmentShader = b.material.fragmentShader.replace('?.62*', '?.36*');
    const e = K.end(true); let yaw = null, vy = 0, lx = 0, lz = 0, bd = 0;
    e.reset = () => { yaw = null; vy = bd = 0; }; // 디톡에서 더한 것: 다시 쓸 때 지난 방향을 잊는다
    e.follow = (x, z, dt) => { const o = e.object, d = Math.min(0.05, dt || 0.016); if (yaw === null) { o.position.set(x, 0, z); lx = x; lz = z; yaw = o.rotation.y; } const mx = x - lx, mz = z - lz; if (Math.hypot(mx, mz) > 1e-3) { const T = Math.atan2(mx, mz); let k = T - yaw; k = Math.atan2(Math.sin(k), Math.cos(k)); vy += (k * 46 - vy * 13.5) * d; } else vy *= Math.exp(-6 * d); yaw += vy * d; bd += (Math.max(-1, Math.min(1, vy * 0.22)) - bd) * (1 - Math.exp(-5 * d)); uB.value = -bd; o.position.set(x, 0, z); o.rotation.y = yaw; lx = x; lz = z; };
    return e;
  },
  // 지나간 자리에 남는 바다. scene 원점에 하나. 움직일 때마다 add(x, z), 피해 판정은 inside(x, z)
  sea_ult_trail: (THREE, opt) => {
    const K = kit(THREE, opt, { w: 3.6, keep: 3, seed: 13 }, A, I), { w, keep } = K.o, n = 40, M = n - 1, P = many(n, () => new THREE.Vector4(0, 0, -99, 0)), uN = { value: 0 }; let c = 0, now = 0;
    water(K, grid(THREE, K.n(96, 56), K.n(12, 7)), `uniform vec4 uP_[${n}];uniform float uN;vec4 pk(int i){return uP_[i<0?0:(i>${M}?${M}:i)];}vec4 cr(float s){int i=int(clamp(floor(s),0.,${f3(M - 1)}));float f=s-float(i);vec4 a=pk(i-1),b=pk(i),c=pk(i+1),d=pk(i+2);return ((a+4.*b+c)+(3.*c-3.*a)*f+(3.*a-6.*b+3.*c)*f*f+(-a+3.*b-3.*c+d)*f*f*f)/6.;}`,
      `float s=uN+clamp(u,0.,1.)*(${f3(M)}-uN);vec4 a=cr(s);vec2 d=cr(min(s+1.3,${f3(M)})).xy-cr(max(s-1.3,uN)).xy;float l=length(d);d=l>1e-4?d/l:vec2(0.,1.);float ag=uT-a.z,x=v*2.-1.,dry=smoothstep(${f3(keep * 0.55)},${f3(keep)},ag);float cap=min((s-uN)/3.5,(${f3(M)}-s)/1.6+.2),W=${f3(w / 2)}*(.62+.38*smoothstep(0.,.45,ag))*(1.-dry*.35)*sqrt(max(1.-pw(1.-min(cap,1.),2.),0.));vec2 p=a.xy+vec2(d.y,-d.x)*x*W;gE=(1.-pw(abs(x),4.))*(1.-dry)*1.3*smoothstep(0.,.25,cap);gF=pw(abs(x),4.)*.3+exp(-ag*1.6)*.5+dry*.2+.24;gT=.52+pw(abs(x),2.)*.38+dry*.2;float bo=1.-x*x;return vec3(p.x,.05+(.07*sin(p.x*1.5+uT*1.7)+.06*sin(p.y*1.8-uT*1.5)+.05*sin((p.x+p.y)*2.6+uT*2.1)+.15)*bo*(1.-dry)+exp(-ag*2.6)*.4*bo*bo,p.y);`, { u: { uP_: { value: P }, uN } });
    const e = K.end(true), up = e.update;
    e.update = (t, dt) => { now = t; uN.value = Math.max(0, n - c); up(t, dt); e.object.visible = c > 1 && t - P[M].z < keep; return true; };
    // 새 점은 맨 끝에 넣는다. 앞쪽은 오래된 점
    e.add = (x, z) => { const q = P[M]; if (c === 0 || now - q.z > keep) { for (const o of P) o.set(x, z, now, 0); c = 2; return; } const b = P[M - 1]; if (Math.hypot(x - b.x, z - b.y) >= w * 0.1) { for (let i = 0; i < M; i++) P[i].copy(P[i + 1]); c = Math.min(n, c + 1); } q.set(x, z, now, 0); };
    e.inside = (x, z) => { for (let i = Math.max(0, n - c); i < n; i++) if (now - P[i].z < keep * 0.85 && Math.hypot(x - P[i].x, z - P[i].y) < w * 0.45) return true; return false; };
    e.clear = () => { c = 0; }; return e;
  },
  // 바다에서 솟아 나오며 사방으로 파도를 쏜다
  sea_ult_burst: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 4.2, life: 1.3, seed: 17 }, A, I), { r, life: L } = K.o, X = [], R = K.rnd, k = `(1.-pw(1.-clamp(uP*1.15,0.,1.),2.2))`;
    water(K, grid(THREE, K.n(56, 34), K.n(16, 10)), '', `float a=u*6.28318,k=${k},Q=${f3(r - 1)}*(.12+.88*k),en=1.-smoothstep(.45,.95,uP),H=1.45*sin(3.14159*pw(clamp(uP*1.1+.05,0.,1.),.7))*(1.+.09*sin(a*3.+uT*1.6)+.06*sin(a*5.-uT*2.2));vec2 q=prof(v,smoothstep(.05,.3,uP)*(1.-smoothstep(.5,.85,uP)));gF=${LIP}*.8+smoothstep(.45,.9,uP)*.3+smoothstep(.86,1.,v)*.5+.22;gT=.3+smoothstep(.15,.5,v)*(.2+.45*q.y);gE=en*smoothstep(0.,.16,v)*1.3;float z=max(Q+q.x*(.45+.4*k),.02);return vec3(cos(a)*z,.03+q.y*H,sin(a)*z);`);
    // 가운데 물기둥
    water(K, grid(THREE, K.n(26, 16), K.n(18, 11)), '', `float a=u*6.28318,t=clamp(uP*1.6,0.,1.),H=3.1*sin(3.14159*pw(t,.6));float Q=(.5+.75*pw(1.-v,2.5)+v*v*1.05*t+.05*sin(a*3.+uT*4.+v*4.)+.03*sin(a*5.-uT*5.))*(1.-smoothstep(.7,1.,t)*.6);gF=.3+smoothstep(.45,1.,v)*.6+smoothstep(.5,1.,t)*.3;gT=.4+v*.4;gE=(1.-smoothstep(.72,1.,v)*.85)*(1.-smoothstep(.65,1.,t))*1.3;return vec3(cos(a+v*1.1)*Q,.02+v*(2.-v)*H,sin(a+v*1.1)*Q);`, { uv: 'vec2(position.x*3.,p.y*.7-uT*1.9)' });
    floor(K, r, r, `float x=r/max(${k},.02);float n=texture2D(tN,q*1.5+uT*.1).a,m=texture2D(tN,q*2.6-uT*.08).g;float fo=smoothstep(.52,.78,m*.55+n*.5);col=mix(vec3(.015,.24,.48),vec3(.7,.88,.95),fo);${RC(K)}al=(1.-smoothstep(.9,1.,x))*(1.-smoothstep(.45,1.,uP+(n-.5)*.3))*(.62+fo*.38);oc=1.;`);
    X.push({ k: 'star', p: [0, 1.2, 0], s: [0.6, 1.4], l: L * 0.3 });
    for (let i = 0; i < K.n(30, 14); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, 0.5, 0.5), d: pol(a, (r - 0.8) * (0.4 + 0.55 * R()), 0.9 * R()), s: [0.3, 0.75], t: L * 0.08 * R(), l: L * (0.55 + 0.35 * R()) }); }
    for (let i = 0; i < K.n(80, 36); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, 0.4, 0.8 + 1.4 * R()), d: pol(a, (r - 0.6) * (0.25 + 0.7 * R()), 1 + 2.4 * R()), s: 0.036, t: L * 0.1 * R(), l: L * (0.55 + 0.35 * R()), b: i % 2 }); }
    spray(K, X, { g: 5 });
    return K.end(false);
  },
  // ═════ 가젯 1: 끌어당기고 얼어붙었다가 깨진다 ═════
  sea_g1_pull: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3.4, life: 0.95, seed: 19 }, A, I), { r, life: L } = K.o, X = [], R = K.rnd, k = `(1.-smoothstep(0.,.95,uP))`;
    water(K, grid(THREE, K.n(56, 34), K.n(16, 10)), '', `float a=u*6.28318,k=${k},Q=.75+${f3(r - 2.55)}*k,H=(.3+1.05*(1.-k))*smoothstep(0.,.2,uP)*(1.+.09*sin(a*3.+uT*2.)+.06*sin(a*5.-uT*2.6));vec2 q=prof(v,smoothstep(.1,.45,uP));gF=${LIP}*.8+smoothstep(.75,1.,uP)*.3+smoothstep(.86,1.,v)*.5+.22;gT=.3+smoothstep(.15,.5,v)*(.2+.45*q.y);gE=(1.-smoothstep(.8,1.,uP))*smoothstep(0.,.16,v)*1.3;float z=max(Q-q.x*.62,.03);a+=(1.-k)*1.3;return vec3(cos(a)*z,.03+q.y*H,sin(a)*z);`);
    floor(K, r, r, `float t=uT*2.6,s=log(r+.06)*1.4;float n=texture2D(tN,vec2(a*.4775+s+t*.35,r*.5+t*.4)).a,m=texture2D(tN,vec2(a*.955+s*1.5+t*.5,r*.8+t*.6)).g;float fo=smoothstep(.5,.75,n*.6+m*.5);col=mix(vec3(.008,.13,.34),vec3(.6,.85,.95),fo);${RC(K)}al=(1.-smoothstep(.88,.99,r+(n-.5)*.12))*smoothstep(0.,.12,uP)*(1.-smoothstep(.8,1.,uP))*(.72+fo*.28);oc=1.;`);
    ribbon(K, many(K.n(8, 5), (i) => [R(), i / 8, R(), i % 2]).flat(), K.n(20, 12), `vec3 P(float u,vec4 A,float st){float h=clamp(uP*1.5-u*.35,0.,1.),Q=${f3(r * 0.95)}*(1.-pw(h,1.6))+.5,a=A.y*6.28318+h*h*3.4;return vec3(cos(a)*Q,.25+h*(.5+A.z*1.1),sin(a)*Q);}`, `.13*(1.-u)*(1.-smoothstep(.8,1.,uP))`, { frag: `float n=texture2D(tN,vec2(q.x*.9+uT,vI)).a,c=exp(-y*y*16.);put(a1*.7+vec3(.7,1.1,1.25)*c,(c*.8+(1.-y)*.3)*(1.-q.x)*(.5+n),.85);` });
    for (let i = 0; i < K.n(44, 20); i++) { const a = R() * 6.283, d = r * (0.6 + 0.35 * R()); X.push({ k: i % 4 ? 'spark' : 'smoke', p: pol(a, d, 0.2), d: pol(a + Math.PI - 0.5, d * 0.75, 0.4 + 0.5 * R()), s: i % 4 ? 0.042 : [0.24, 0.5], t: L * 0.4 * R(), l: L * (0.35 + 0.22 * R()), b: i % 2 }); }
    spray(K, X, { g: 1 });
    return K.end(false);
  },
  // 얼어붙은 동안 캐릭터를 감싼다 (반복, 무적). 곧 깨질 때 crack(0~1)
  sea_g1_ice: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.95, len: 2.5, seed: 23 }, I, A), { r, len: H } = K.o, S = [], X = [], R = K.rnd, uC = { value: 0 }, n = K.n(26, 15);
    for (let i = 0; i < n; i++) { const a = i * 2.39996, q = i / n, d = r * (0.72 - 0.45 * q); S.push([Math.cos(a) * d * 0.75, 0, Math.sin(a) * d * 0.75, H * (0.4 + 0.6 * q) * (0.85 + 0.25 * R()), 0.24 + 0.1 * R(), Math.cos(a) * (0.3 - 0.26 * q), Math.sin(a) * (0.3 - 0.26 * q), 0.12 * (1 - q) + R() * 0.05]); }
    const m = ice(K, S, 't<=0.?0.:1.-exp(-t*16.)*cos(t*18.)', { u: { uC }, pre: 'p.xz+=sin(uT*70.+iA.x*30.)*.02*uC;' });
    m.material.fragmentShader = 'uniform float uC;' + m.material.fragmentShader.replace('gl_FragColor=vec4(tm(c),1.)', 'float ck=1.-smoothstep(.0,.05,abs(texture2D(tN,vO.xy*.9+vO.z).g-.5));c+=vec3(.7,1.2,1.5)*ck*uC*1.4;gl_FragColor=vec4(tm(c),1.)');
    floor(K, r * 1.7, r * 1.7, `float g=1.-exp(-uT*8.);float n=texture2D(tN,q*.8).a,sp=abs(sin(a*6.));float ed=r/g+pw(sp,3.)*.22+(n-.5)*.35;float fr=exp(-abs(n-.5)*26.);col=vec3(.3,.62,.85)+vec3(.5,.7,.8)*fr;${RC(K)}al=(1.-smoothstep(.7,.98,ed))*(.55+fr*.4);oc=1.;`);
    for (let i = 0; i < K.n(14, 7); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: pol(a, r * 0.8, 0.15), d: pol(a, 0.35, 0.12), s: [0.25, 0.5], t: R() * 2, l: 1.1 + 0.6 * R() }); }
    for (let i = 0; i < K.n(16, 8); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.9, 0.3 + R() * H * 0.8), d: [0, 0.25, 0], s: 0.022, t: R() * 2, l: 0.7 + 0.5 * R() });
    const b = bills(K, X, { loop: 1, g: 0, push: 0.5, smoke: FOG(K, [1.2, 1.5, 1.65]) }); b.material.fragmentShader = b.material.fragmentShader.replace('?.62*', '?.3*');
    const e = K.end(true); e.crack = (v) => { uC.value = v; }; return e;
  },
  // 얼음이 깨지며 사방으로 튄다
  sea_g1_break: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3, life: 0.75, seed: 29 }, I, A), { r, life: L } = K.o, X = [], R = K.rnd;
    iceBits(K, fling(K, K.n(46, 24), r * 0.96, { v: 7.5, s: 0.2, life: L, min: 0.25, hot: 0.4 }), { y: 0.9, g: 17, spin: 9 });
    ring(K, r, { life: L * 0.75, h: 0.7, w: r * 0.45 }); ring(K, r * 0.85, { t0: L * 0.1, life: L * 0.7, h: 0.3, w: r * 0.25, y: 0.6, a: A });
    floor(K, r, r, `float k=ez(uP*2.6),x=r/max(k,.02);float n=texture2D(tN,q*1.1).a,sp=pw(abs(sin(a*7.+sin(a*3.))),4.);float fr=exp(-abs(n-.5)*30.);col=vec3(.25,.6,.88)+vec3(.55,.75,.85)*fr;${RC(K)}al=(1.-smoothstep(.75,1.,x+sp*.14+(n-.5)*.18))*(1.-smoothstep(.5,1.,uP))*(.42+fr*.5);oc=1.;`);
    X.push({ k: 'star', p: [0, 1.1, 0], s: [0.6, 1.5], l: L * 0.35 });
    for (let i = 0; i < K.n(20, 10); i++) { const a = R() * 6.283; X.push({ k: 'smoke', p: [0, 0.6, 0], d: pol(a, r * (0.45 + 0.35 * R()), 0.3 * R()), s: [0.3, 0.65], t: 0.03 * R(), l: L * (0.55 + 0.35 * R()) }); }
    for (let i = 0; i < K.n(56, 26); i++) X.push({ k: 'spark', p: [0, 1, 0], d: pol(R() * 6.283, r * (0.4 + 0.52 * R()), 1.3 * (R() - 0.3)), s: 0.034, l: L * (0.45 + 0.45 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 2.5, push: 0.8, smoke: FOG(K, [1.2, 1.5, 1.65]) });
    return K.end(false);
  },
  // ═════ 가젯 2: 칼을 휘둘러 얼음 벽 ═════
  sea_g2_slash: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2.2, life: 0.32, seed: 31 }, I, A), { r, life: L } = K.o, X = [], R = K.rnd;
    arcBlade(K, { r, w: r * 0.42, h: 0.95, span: 2.3, a: I, tilt: 0.5 });
    for (let i = 0; i < K.n(34, 16); i++) { const u = (i + 0.5) / K.n(34, 16), a = -(u - 0.5) * 2.2; X.push({ k: i % 4 ? 'spark' : 'smoke', p: [Math.sin(a) * r * 0.75, 0.9, Math.cos(a) * r * 0.75], d: [Math.sin(a) * r * 0.2, 0.25 * R(), Math.cos(a) * r * 0.2], s: i % 4 ? 0.028 : [0.16, 0.34], t: L * 0.45 * u, l: L * 0.54, b: i % 2 }); }
    bills(K, X, { g: 2, smoke: FOG(K, [1.2, 1.5, 1.65]) });
    return K.end(false);
  },
  // 벽: 중심이 원점, 폭 w는 X 방향. life 동안 서 있다가 녹아내린다. 부딪히면 hit(x)
  sea_g2_wall: (THREE, opt) => {
    const K = kit(THREE, opt, { w: 4.2, len: 0.9, y: 1.9, life: 5, seed: 37 }, I, A), { w, len, y: H, life: L } = K.o, S = [], X = [], R = K.rnd, uK = { value: -9 }, uX = { value: 0 }; let now = 0;
    const n = K.n(26, 16); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1, row = i % 2 ? 1 : -1, x = u * (w / 2 - 0.22); S.push([x, 0, row * len * 0.16 + (R() - 0.5) * 0.1, H * (1 - 0.32 * u * u) * (0.72 + 0.36 * R()), 0.21 + 0.08 * R(), u * 0.1 + (R() - 0.5) * 0.12, row * 0.12, Math.abs(u) * 0.16 + R() * 0.03]); }
    for (let i = 0; i < K.n(16, 8); i++) { const u = R() * 2 - 1, s = i % 2 ? 1 : -1; S.push([u * (w / 2 - 0.25), 0, s * len * 0.3, 0.35 + 0.45 * R(), 0.12 + 0.06 * R(), u * 0.2, s * 0.45, 0.12 + Math.abs(u) * 0.16]); }
    ice(K, S, `(t<=0.?0.:1.-exp(-t*17.)*cos(t*19.))*(1.-smoothstep(uL-.4+fract(iA.x*3.7)*.12,uL-.03,uT))`, { u: { uK, uX }, pre: 'float hk=exp(-max(uT-uK,0.)*7.)*exp(-pw(abs(iA.x-uX)*1.3,2.));vG+=hk*1.4;p.xz+=sin(uT*60.+iA.x*9.)*.05*hk;' });
    floor(K, w * 0.56, len * 1.15, `float g=ez(uT*4.);float n=texture2D(tN,q*vec2(1.4,.5)).a;float fr=exp(-abs(n-.5)*26.);float d=max(abs(q.x)/g,0.);float e=length(vec2(pw(d,3.),q.y))+(n-.5)*.5;col=vec3(.28,.62,.86)+vec3(.5,.7,.8)*fr;${RC(K)}al=(1.-smoothstep(.65,1.,e))*(.55+fr*.4)*(1.-smoothstep(uL-.5,uL,uT));oc=1.;`, { square: true });
    for (let i = 0; i < K.n(20, 10); i++) X.push({ k: 'smoke', p: [(R() - 0.5) * w * 0.85, 0.15, (R() - 0.5) * len], d: [(R() - 0.5) * 0.3, 0.12, (R() - 0.5) * 0.7], s: [0.25, 0.5], t: i < 8 ? 0.05 * R() : R() * (L - 1.8), l: 1.1 + 0.5 * R() });
    for (let i = 0; i < K.n(36, 16); i++) { const f = i < 20; X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.9, f ? 0.3 : R() * H, (R() - 0.5) * len * 0.7], d: [(R() - 0.5) * 0.6, f ? 1.2 * R() + 0.5 : 0.2, (R() - 0.5) * 0.8], s: 0.028, t: f ? 0.12 * R() : R() * (L - 1.2), l: 0.5 + 0.4 * R() }); }
    const b = bills(K, X, { g: 0.6, smoke: FOG(K, [1.2, 1.5, 1.65]) }); b.material.fragmentShader = b.material.fragmentShader.replace('?.62*', '?.34*');
    const e = K.end(false), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = (x = 0) => { uK.value = now; uX.value = x; }; return e;
  },
  // 벽이 부서질 때, 또는 적이 벽에 부딪힐 때 (작게: r 0.7)
  sea_g2_wall_break: (THREE, opt) => {
    const K = kit(THREE, opt, { w: 4.2, r: 1.1, life: 0.6, seed: 41 }, I, A), { w, r, life: L } = K.o, X = [], R = K.rnd, n = K.n(40, 22);
    const m = iceBits(K, many(n, (i) => [0, i % 2 ? 1 : -1, r * (0.3 + 0.6 * R()), 2.5 + 4 * R(), 0.12 + 0.14 * R(), 0.03 * R(), L * (0.75 + 0.22 * R()), 0.3 * R()]), { y: 0.7, g: 17, spin: 9 });
    m.material.vertexShader = m.material.vertexShader.replace('c.y=max(', `c.x+=(fract(iC.w*7.31+iC.x)*2.-1.)*${f3(w * 0.46)}*(1.+q*.12);c.y=max(`);
    for (let i = 0; i < K.n(22, 11); i++) X.push({ k: 'smoke', p: [(R() - 0.5) * w * 0.9, 0.4 + R(), 0], d: [0, 0.2, (R() - 0.5) * r], s: [0.24, 0.5], t: 0.02 * R(), l: L * (0.55 + 0.4 * R()) });
    for (let i = 0; i < K.n(40, 18); i++) X.push({ k: 'spark', p: [(R() - 0.5) * w * 0.95, 0.3 + 1.3 * R(), 0], d: [(R() - 0.5) * 0.7, 0.6 * R(), (R() - 0.5) * r * 1.6], s: 0.03, l: L * (0.45 + 0.45 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 2.5, smoke: FOG(K, [1.2, 1.5, 1.65]) });
    return K.end(false);
  },
  // 느려진 적의 발밑 (반복)
  sea_slow: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.75, seed: 43 }, I, A), { r } = K.o, S = [], X = [], R = K.rnd;
    for (let i = 0; i < K.n(11, 7); i++) { const a = (i / K.n(11, 7)) * 6.283 + R() * 0.3; S.push([Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55, 0.3 + 0.35 * R(), 0.1 + 0.05 * R(), Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.1 * R()]); }
    ice(K, S, 't<=0.?0.:1.-exp(-t*14.)*cos(t*16.)');
    floor(K, r, r, `float n=texture2D(tN,q*.6).a,sp=pw(abs(sin(a*3.)),6.),b=pw(abs(sin(a*3.+1.57)),10.);float fr=exp(-abs(n-.5)*26.);float sn=exp(-pw(abs(sin(a*3.))*r*9.,2.))*step(r,.92);col=vec3(.25,.6,.86)+vec3(.6,.8,.85)*(sn+fr*.5);${RC(K)}al=(1.-smoothstep(.75,1.,r+(n-.5)*.3))*(.45+fr*.3)+sn*.5;oc=1.;`);
    for (let i = 0; i < K.n(12, 6); i++) X.push({ k: i % 2 ? 'spark' : 'smoke', p: pol(R() * 6.283, r * 0.6, i % 2 ? 0.2 + 1.3 * R() : 0.12), d: [0, i % 2 ? -0.15 : 0.12, 0], s: i % 2 ? 0.024 : [0.2, 0.36], t: R(), l: 0.8 + 0.5 * R() });
    const b = bills(K, X, { loop: 1, g: 0, push: 0.5, smoke: FOG(K, [1.2, 1.5, 1.65]) }); b.material.fragmentShader = b.material.fragmentShader.replace('?.62*', '?.32*');
    return K.end(true);
  },
  // ═════ 스타파워 2: 맵에 뜨는 진주 ═════
  sea_pearl: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.26, seed: 47 }, A, I), { r } = K.o, X = [], R = K.rnd, y = 0.62;
    K.add(new THREE.SphereGeometry(1, K.n(24, 16), K.n(16, 10)), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;float s=1.-exp(-uT*9.)*cos(uT*13.);vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(position*${f3(r)}*s+vec3(0.,${f3(y)}+sin(uT*2.4)*.05,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN),v=normalize(vV);float f=1.-max(dot(n,v),0.),w=texture2D(tN,vO.xy*.4+uT*.04).r;vec3 ir=.5+.5*cos(6.28318*(f*.9+w*.5+vec3(0.,.33,.67)));vec3 b=mix(vec3(.86,.88,.9),ir,.22+f*.3);vec3 c=shade(n,v,b*.85,90.,1.3)+vec3(.3,.6,.75)*pw(f,2.5)*.6;${RED(K).replace('1.25', '1.6')}gl_FragColor=vec4(tm(c),1.);}`, { solid: true }), null, 4);
    // 조개껍데기 두 짝
    K.add(grid(THREE, K.n(22, 14), K.n(9, 6)), K.mat(`attribute vec4 iA;varying vec3 vN,vV;varying vec2 q;void main(){float a=(position.x-.5)*2.7,v=position.y;q=vec2(position.x,v);float s=1.-exp(-uT*9.)*cos(uT*11.),fl=1.+.07*cos(position.x*56.5)*v;vec3 p=vec3(sin(a)*v*fl,-.42*sin(v*3.0)*.55,cos(a)*v*fl-.35);float op=iA.x>.5?.0:-1.15-.05*sin(uT*2.);vec3 pv=vec3(0.,0.,-.35);p=rotAx(vec3(1.,0.,0.),op)*((iA.x>.5?p:p*vec3(1.,-1.,1.))-pv)+pv;vec3 nn=normalize(vec3(sin(a)*.5-.3*sin(position.x*56.5)*cos(a),1.,cos(a)*.4+.3*sin(position.x*56.5)*sin(a)));vN=normalMatrix*(rotAx(vec3(1.,0.,0.),op)*nn);vec4 m=modelViewMatrix*vec4(p*${f3(r * 2.3)}*s+vec3(0.,.3,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV;varying vec2 q;void main(){float rb=.5+.5*cos(q.x*56.5);vec3 b=mix(vec3(.28,.5,.78),vec3(.80,.72,.86),q.y*.7+rb*.3);b*=.7+.3*rb;b=mix(b,vec3(.95),smoothstep(.9,1.,q.y)*.6);vec3 c=shade(vN,vV,b,40.,.6);${RED(K)}gl_FragColor=vec4(tm(c),1.);}`, { solid: true }), { iA: [1, 0, 0, 0, 0, 0, 0, 0] }, 3);
    floor(K, r * 4, r * 4, `float w=0.;for(int i=0;i<2;i++){float k=fract(uT*.45+float(i)*.5);w+=exp(-pw(abs(r-k)*20.,2.))*(1.-k);}col=c1*(.6+w)+c2*w*.3;al=w*.8+pw(1.-r,2.)*.45;oc=.5;`);
    X.push({ k: 'glow', p: [0, y, 0], s: r * 3, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(12, 6); i++) X.push({ k: i % 3 ? 'spark' : 'star', p: pol(R() * 6.283, r * (i % 3 ? 2 : 1.2), i % 3 ? 0.1 : y + (R() - 0.3) * 0.4), d: [0, i % 3 ? 1.1 : 0.05, 0], s: i % 3 ? 0.024 : [0.06, 0.2], t: R() * 2, l: i % 3 ? 1 : 0.5 + 0.5 * R(), b: i % 2 });
    bills(K, X, { loop: 1, g: 0, push: -0.2 });
    return K.end(true);
  },
  // 진주를 먹어 물결 막대가 다시 찬다
  sea_pearl_pick: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.95, len: 2.2, life: 0.65, seed: 53 }, A, I), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.7, h: 0.22, w: 0.5, seg: 40 });
    ribbon(K, many(K.n(5, 3), (i) => [R(), i / 5, 0, i % 2]).flat(), K.n(28, 16), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+u*5.5-uT*8.,Q=${f3(r * 0.85)}*(1.-.35*u);return vec3(cos(a)*Q,.05+u*${f3(H)}*ez(uP*1.8),sin(a)*Q);}`, `.16*sin(3.14159*u)`, { frag: `float t=smoothstep(.35,1.,uP),n=texture2D(tN,vec2(q.x-uT*1.2,vI)).a;float c=exp(-y*y*16.);put(a1*.7+vec3(.6,1.1,1.3)*c,(c*.85+(1.-y)*.35)*smoothstep(t-.02,t+.2,q.x)*(.5+n),.75);` });
    X.push({ k: 'star', p: [0, 1, 0], s: [0.3, 0.9], l: L * 0.45 }, { k: 'glow', p: [0, 1, 0], s: [0.6, 1.2], l: L });
    for (let i = 0; i < K.n(36, 16); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.6 * R(), 0.2), d: pol(R() * 6.283, r * 0.25, H * (0.5 + 0.45 * R())), s: 0.032, t: L * 0.3 * R(), l: L * (0.45 + 0.22 * R()), b: i % 2 });
    spray(K, X, { g: 1.5, push: 0.8 });
    return K.end(false);
  },
};
