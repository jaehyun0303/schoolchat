// 감마 거인 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 감마 거인: 땅을 뒤집는 근접 탱커. 감마 초록, 깨진 돌, 흙먼지 세 가지만 쓴다
const GM = [[0, 0.13, 0.07], [0.07, 1.25, 0.6], [0.7, 2.5, 1.5]], HOT = [[0, 0.15, 0.02], [0.01, 0.85, 0.12], [0.3, 2.1, 0.45]], RED = [[0.3, 0.01, 0.01], [1.9, 0.1, 0.05], [2.8, 0.75, 0.4]]; // 평소 에메랄드, 화나면 진한 초록, 끝까지 차면 빨강
const STONE = [0.21, 0.185, 0.165], STONE2 = [0.13, 0.115, 0.11], DUST = [0.52, 0.45, 0.36];
const KG = (T, o, d) => kit(T, o, d, GM, HOT);
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: Math.max(0, Math.round(n)) }, (_, i) => f(i));
const mixP = (p) => p > 1.2 ? RED : GM.map((c, i) => c.map((v, j) => v + (HOT[i][j] - v) * p));
const vv = (K, c) => ({ value: new K.THREE.Vector3(...c) });
const put = (z, x, ...ms) => { for (const m of ms) if (m) { m.position.z += z; m.position.x += x; } };

// 돌과 벽은 상대 색이어도 제 색을 지킨다
function deb(K, ...a) { const b = K.base; K.base = (c) => c; const m = debris(K, ...a); K.base = b; return m; }
// 모난 돌멩이
function rock(T) { const g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.34 * Math.sin(x * 5 + y * 9 + z * 3); p.setXYZ(i, x * k * 1.15, y * k * 0.72, z * k * 0.95); } g.computeVertexNormals(); return g; }
// ── 뒤집혀 솟는 돌판. 항목: [x, z, 크기, 돌림, 기우는 쪽 각도, 기울기, 솟는 높이, 시작, 두께] ──
function slabGeo(T) {
  const g = new T.CylinderGeometry(1, 0.72, 1, 5, 1).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.2 * Math.sin(a * 2 + 1) + 0.12 * Math.sin(a * 3 + 4 * (y > 0)); p.setXYZ(i, x * k, y + 0.1 * Math.sin(a * 2 + 2), z * k); }
  return g;
}
function slabs(K, list, { life, base = STONE, heat = 1, a, order = 4, z = 0, x = 0 } = {}) {
  const A = [], B = [], D = [];
  for (const q of list) { A.push(q[0], q[1], q[2], q[3]); B.push(q[4], q[5], q[6], q[7]); D.push(q[8] ?? 0.5, K.rnd(), K.rnd(), 0); }
  const m = K.mat(`attribute vec4 iA,iB,iC;uniform float uLf;varying vec3 vV,vO;varying float vT,vR,vS;void main(){float t=uT-iB.w,q=clamp(t/max(uLf-iB.w,.01),0.,1.);vT=t;vR=iC.y;vS=q;if(t<0.||q>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
 float e=clamp(t/.14,0.,1.)-1.,pop=1.+2.5*e*e*e+1.5*e*e,sk=smoothstep(.7,1.,q),s=iA.z;vec3 p=position*vec3(s*(.85+.4*iC.z),s*iC.x,s);vO=position+iC.y*7.;float c=cos(iA.w),n=sin(iA.w);p.xz=mat2(c,n,-n,c)*p.xz;
 p=rotAx(vec3(cos(iB.x),0.,sin(iB.x)),iB.y*pop*(1.-sk*.35))*p;p+=vec3(iA.x,(iB.z+s*.1)*pop-s*iC.x*.35-sk*(iB.z+s*1.5),iA.y);p.y+=.02*sin(uT*70.+iC.y*40.)*(1.-clamp(t/.3,0.,1.));
 vec4 mv=modelViewMatrix*vec4(p,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
  `uniform vec3 uB;uniform float uHt;varying vec3 vV,vO;varying float vT,vR,vS;void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));float w=texture2D(tN,vO.xz*.42+vO.y*.2).a,g=texture2D(tN,vO.xz*.9+vO.y*.5).r,h=fract(vO.y-vR*7.+.5);float hy=clamp(vO.y-vR*7.+.5,0.,1.);
 vec3 b=uB*(.62+.75*w)*(.8+.4*vR)*mix(.62,1.15,smoothstep(.55,.95,hy));vec3 c=shade(n,vV,b,14.,.10);float ht=uHt*pw(1.-clamp(vT/.75,0.,1.),1.5);float ck=smoothstep(.055,.0,abs(g-.5))*(.4+.6*w);
 c+=(c1*(pw(1.-hy,2.)*.9+ck*1.5)+c2*ck*ck*.5)*ht;gl_FragColor=vec4(tm(c),1.);}`,
  { solid: true, a, u: { uLf: { value: life }, uB: vv(K, base), uHt: { value: heat } } });
  const M = K.add(slabGeo(K.THREE), m, { iA: A, iB: B, iC: D }, order); put(z, x, M); return M;
}
// 한 점에서 바깥으로 밀려 솟는 두 겹의 돌판 고리
function crownSlabs(K, r, { n = 9, n2 = 13, t0 = 0, s = 0.26, wave = 0.07, tilt = 0.95 } = {}) {
  const R = K.rnd, L = [];
  for (const [m, d, k, w] of [[n, 0.42, 0.85, 0], [n2, 0.76, 1.12, wave]]) for (let i = 0; i < m; i++) {
    const a = ((i + 0.5 * k) / m) * 6.283 + (R() - 0.5) * 0.3, z = r * s * k * (0.72 + 0.5 * R()), q = Math.min(r * d * (0.92 + 0.16 * R()), r * 0.98 - z * 0.55);
    L.push([Math.cos(a) * q, Math.sin(a) * q, z, R() * 6.28, a - Math.PI / 2, -tilt * (0.6 + 0.55 * R()), z * (0.18 + 0.35 * R()), t0 + w + R() * 0.03, 0.42 + 0.2 * R()]);
  }
  return L;
}
// ── 갈라진 바닥. 바퀴살처럼 뻗는 금 사이로 감마 빛이 샌다 ──
function cracks(K, r, { t0 = 0, life, a, dark = 0.8, glow = 1, spokes = 9, z = 0, x = 0, y = 0.022 } = {}) {
  const sd = K.rnd();
  const m = floor(K, r, r, `if(uT<${f3(t0)})discard;float u=clamp((uT-${f3(t0)})/${f3(life)},0.,1.),gw=ez(u*9.);float n=texture2D(tN,q*.55+${f3(sd)}).r,m=texture2D(tN,q*1.3+${f3(sd)}).a,cr=0.,co=0.;
 for(int i=0;i<${spokes};i++){float I=float(i),b=I*${f3(6.2832 / spokes)}+(hh(I+${f3(sd * 9)})-.5)*.5;float wb=(texture2D(tN,vec2(r*.8+I*.37,I*.21+${f3(sd)})).a-.5)*.75;float d=abs(mod(a-b-wb+3.14159,6.28318)-3.14159)*r,ln=.72+.28*hh(I*3.+1.);float w=.052*(1.-r/ln);cr=max(cr,smoothstep(w,w*.35,d)*step(r,ln*gw));co=max(co,smoothstep(w*3.4,0.,d)*step(r,ln*gw));}
 float br=smoothstep(.045,.0,abs(m-.5))*smoothstep(.95,.3,r)*step(r,gw)*.75;cr=max(cr,br*step(.45,n));float ht=pw(1.-u,1.5)*${f3(glow)},fd=1.-smoothstep(.62,1.,u);float pit=(1.-smoothstep(.12,.9,r+(n-.5)*.35));
 col=vec3(.03,.026,.028)*(1.+n)+c1*(co*.7+cr*1.25)*ht+c2*cr*ht*ht*1.1;al=max(pit*${f3(dark)}*.72*step(r,gw),max(cr*.96,co*.55*ht))*fd;oc=.92;`, { a, y });
  put(z, x, m); return m;
}
// ── 땅에서 터져 솟는 힘의 왕관 (안이 빈 3D 벽, 끝이 뾰족하게 찢긴다) ──
function burst(K, r, h, { t0 = 0, life, a, z = 0, x = 0, flare = 0.52, teeth = 9, order = 8, amt = 1, y = 0 } = {}) {
  const M = K.add(grid(K.THREE, K.n(72, 40), K.n(12, 8), 2), K.mat(`varying vec2 q;varying float vQ,vS,vT;varying vec3 vN,vV;void main(){float a=position.x*6.28318,v=position.y,s=position.z,k=clamp((uT-${f3(t0)})/${f3(life)},0.,1.);vQ=k;vS=s;q=vec2(position.x,v);
 float te=pw(abs(sin(a*${f3(teeth / 2)}+s*1.3)),1.6),n=texture2D(tN,vec2(position.x*3.,.2+s*.4)).a;float H=${f3(h)}*(.32+.5*te+.55*n)*sin(min(1.,k*2.6+.12)*1.5708)*(1.-pw(k,3.)*.45)*(1.-s*.28);vT=te;
 float R=${f3(r)}*(.32+.42*ez(k*1.4))*(1.-s*.24)+v*v*${f3(r * flare)}*(.35+.65*ez(k));float tw=v*.35*(s*2.-1.);vec3 d=vec3(cos(a+tw),0.,sin(a+tw));vec3 p=d*R;p.y=${f3(y)}+v*H-v*v*v*H*.22*k;vN=normalMatrix*normalize(d+vec3(0.,-.55*v,0.));vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying vec2 q;varying float vQ,vS,vT;varying vec3 vN,vV;void main(){if(vQ<=0.||vQ>=1.)discard;float f=abs(dot(normalize(vN),normalize(vV))),v=q.y;float n=texture2D(tN,vec2(q.x*5.+v*.3,v*.5-uT*1.5)).a,m=texture2D(tN,vec2(q.x*13.,v*.32-uT*2.2+vS*.3)).g,o=texture2D(tN,vec2(q.x*26.+v*.6,v*.5-uT*1.8)).a;float s=smoothstep(.44,.78,n*.42+m*.38+o*.26);float er=mix(-.1,1.15,smoothstep(.12,.95,vQ))+v*.18,ed=n*.32+m*.22+o*.2+(1.-v)*.42+vT*.1,al=smoothstep(er,er+.16,ed),rm=smoothstep(er+.2,er+.05,ed)*al;
 float b=pw(1.-v,1.6);put(c0*(1.+b)+c1*(s*.95+b*.45+rm*.9)+c2*(pw(s,3.)*b*.9+rm*.35+pw(1.-f,4.)*.25),(.22*b+s*.8+pw(1.-f,2.)*.16+rm*.5)*al*(1.-pw(v,2.5))*(1.-.45*vQ)*${f3(amt)},.72);}`, { a }), null, order);
  put(z, x, M); return M;
}
// ── 팔이 휘두르고 지나간 굵은 궤적 (속이 찬 3D 띠). 머리 위 뒤쪽 → 앞 바닥 ──
function armTrail(K, { side = 0, reach, top = 2.7, w = 0.4, t = 0.16, hold = 0.2, a, x0 = 0.75 }) {
  return K.add(grid(K.THREE, K.n(40, 26), K.n(14, 9), 2), K.mat(`varying float vU,vA,vS,vK;varying vec3 vN,vV;vec3 P(float u){float g=mix(2.55,-.06,u);float l=mix(.95,${f3(reach)},smoothstep(.25,1.,u));return vec3(${f3(side * x0)}*(1.-u*u*.92),.28+max(sin(g),-.02)*${f3(top - 0.28)},cos(g)*l);}
 void main(){float k=clamp(uT/${f3(t)},0.,1.),hd=k*k*(3.-2.*k)*.35+pw(k,2.2)*.65;float u=position.x*hd;vU=position.x;vS=position.z;vA=position.y;vK=clamp((uT-${f3(t)})/${f3(hold)},0.,1.);vec3 p=P(u),d=normalize(P(u+.01)-p),x=normalize(cross(d,vec3(1.,0.,0.))),y=vec3(1.,0.,0.);float g=vA*6.28318;float R=${f3(w)}*pw(position.x,.62)*(position.z<.5?1.:.6)*(1.-vK*.35);R*=sqrt(max(1.-pw(max((position.x-.84)/.16,0.),2.),0.));vec3 o=x*cos(g)*.72+y*sin(g)*1.15;vN=normalMatrix*normalize(o);vec4 m=modelViewMatrix*vec4(p+o*R,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying float vU,vA,vS,vK;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float n=texture2D(tN,vec2(vU*.7-uT*2.2,vA*2.+vS*.3)).a,m=texture2D(tN,vec2(vU*.45-uT*3.4,vA*5.)).g;float s=smoothstep(.45,.82,n*.6+m*.5);float er=mix(1.-vU,1.3,vK)*.9-.12,al=smoothstep(er,er+.22,n*.5+vU*.55),hd=smoothstep(.72,1.,vU)*(1.-vK);
 put(c0*1.1+c1*(s*1.+hd*.6+pw(1.-f,2.5)*.5)+c2*(hd*s*1.+pw(1.-f,5.)*.5+s*s*vU*.35),(.22+s*.7+hd*.4+pw(1.-f,2.)*.4)*al*smoothstep(0.,.12,vU),.74);}`, { a }), null, 9);
}
// 먼지 기둥과 퍼지는 먼지
function dust(K, r, { t0 = 0, life, n = 14, up = 0.5, s = 0.3 } = {}) {
  const R = K.rnd; return many(K.n(n), (i) => { const a = (i / K.n(n)) * 6.283 + R() * 0.5, z = r * s * (0.7 + 0.6 * R()), d = Math.max(r * 0.95 - z * 0.75, 0.05) * (0.7 + 0.3 * R()); return { k: 'smoke', p: pol(a, d * 0.35, z * 0.4), d: pol(a, d * 0.65, r * up * (0.2 + 0.8 * R())), s: [z * 0.45, z], t: t0 + R() * 0.05, l: life * (0.65 + 0.35 * R()) }; });
}
const sparks = (K, r, n, { t0 = 0, life, y = 0.3, up = 0.9, s = 0.03 } = {}) => many(K.n(n), () => { const a = K.rnd() * 6.283; return { k: 'spark', p: [0, y, 0], d: pol(a, r * (0.35 + 0.6 * K.rnd()), r * up * (0.2 + 0.8 * K.rnd())), s: s * (0.6 + 0.8 * K.rnd()), t: t0 + K.rnd() * 0.04, l: life * (0.45 + 0.5 * K.rnd()), b: K.rnd() < 0.3 }; });
// ── 내려찍기 한 벌. 바깥 끝 = r. p = 분노(0~1) ──
function impact(K, r, { t0 = 0, life, z = 0, x = 0, h = 1.1, p = 0, big = 0, a = GM } = {}) {
  const L = life - t0, q = 1 + p * 0.5;
  cracks(K, r, { t0, life: L, a, z, x, glow: 1 + p * 0.4, spokes: big ? 12 : 8 + Math.round(p * 3) });
  slabs(K, crownSlabs(K, r, { n: K.n(big ? 10 : 6 + p * 2, 5), n2: K.n(big ? 17 : 9 + p * 4, 7), t0, s: big ? 0.2 : 0.25, tilt: 0.9 + p * 0.25 }), { life, z, x, a, heat: 1 + p * 0.6 });
  put(z, x, ring(K, r, { t0, life: L * 0.6, h: 0.35 * q, w: r * 0.42, a, seg: 56 }));
  burst(K, r * 0.78, h * q, { t0, life: L * 0.62, a, z, x, teeth: big ? 13 : 9 });
  const list = fling(K, K.n(big ? 34 : 14 + p * 10), r, { v: 6 + p * 2 + big * 2, s: big ? 0.13 : 0.1, t0, life: L * 0.95, hot: 0.9 }), d = deb(K, rock(K.THREE), list, { base: STONE, b2: STONE2, y: 0.15, g: 15, a }); put(z, x, d);
  const B = [...dust(K, r, { t0, life: L, n: big ? 24 : 12 }), ...sparks(K, r, big ? 50 : 22 + p * 18, { t0, life: L * 0.7, up: big ? 0.75 : 0.9 }), { k: 'glow', p: [0, 0.3, 0], s: [r * 0.5, r * 1.0], t: t0, l: L * 0.4 }, { k: 'star', p: [0, 0.35, 0], s: [r * 0.5, r * 0.95], t: t0, l: L * 0.24 }];
  put(z, x, bills(K, B, { g: 7, push: 0.4, smoke: DUST, a, b: HOT }));
}
// ── 집어 던지는 벽 덩어리. C = 자리(vec3), 전역 rA(축) rT(돌림각) rS(크기)를 정하는 GLSL ──
function chunk(K, C, { size = [1, 1, 1], wall = [0.42, 0.27, 0.15], a, order = 5, glow = 1 } = {}) {
  const g = new K.THREE.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], n = (k) => Math.sin(v[0] * 9.1 * k + v[1] * 7.3 + v[2] * 5.7 * k) * Math.cos(v[2] * 8.3 + v[1] * 4.1 * k + v[0] * 3); const lo = v[1] < -0.45 ? 1 : 0.32; p.setXYZ(i, v[0] * (1 + 0.1 * n(1) * lo), v[1] + (lo === 1 ? -0.16 * Math.abs(n(2)) : 0.025 * n(1.4)), v[2] * (1 + 0.1 * n(1.7) * lo)); }
  return K.add(g, K.mat(`varying vec3 vV,vO;vec3 rA;float rT,rS;vec3 CC(float t){${C}}void main(){rA=vec3(1.,0.,0.);rT=0.;rS=1.;vec3 c=CC(uT);vO=position;vec3 p=rotAx(normalize(rA),rT)*(position*vec3(${size.map(f3).join(',')}))*rS;vec4 m=modelViewMatrix*vec4(c+p,1.);vV=-m.xyz;gl_Position=rS<.01?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
  `uniform vec3 uW;varying vec3 vV,vO;void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));vec2 q=abs(vO.x)>.47?vO.zy:abs(vO.y)>.47?vO.xz:vO.xy;float w=texture2D(tN,q*.7+vO.z*.3).a,g=texture2D(tN,q*.85+vO.yz*.4+.3).a;vec2 b=vec2(q.x*2.+step(.5,fract(q.y*2.))*.5,q.y*4.);vec2 e=abs(fract(b)-.5);float mt=smoothstep(.43,.49,max(e.x*1.0,e.y*.97));float lo=smoothstep(-.32,-.5,vO.y);vec3 k=mix(uW*(.7+.6*w)*(1.-mt*.55),vec3(.16,.13,.11)*(.6+.8*w),lo);
 float ck=smoothstep(.034,.0,abs(g-.5))*(.35+.65*smoothstep(.2,-.5,vO.y));vec3 c=shade(n,vV,k,16.,.12)+(c1*ck*1.5+c2*ck*ck*.7+c1*lo*.25)*${f3(glow)};gl_FragColor=vec4(tm(c),1.);}`, { solid: true, a, u: { uW: vv(K, wall) } }), null, order);
}
// ── 포효: 겹겹이 퍼지는 둥근 소리 껍질 ──
function shell(K, r, { t0, life, y = 1.4, a, amt = 1, ribs = 9, order = 8 }) {
  return K.add(grid(K.THREE, K.n(64, 36), K.n(20, 12)), K.mat(`varying float vA,vB,vQ;varying vec3 vN,vV;void main(){float a=position.x*6.28318,k=clamp((uT-${f3(t0)})/${f3(life)},0.,1.),b=position.y*1.5708;vA=position.x;vB=position.y;vQ=k;float R=${f3(r)}*(.1+.9*ez(k*.9)/ez(.9));float w=sin(b*${f3(ribs * 2)}-uT*38.)*.035*(1.-k)+(texture2D(tN,vec2(vA*4.,k)).a-.5)*.05;vec3 d=vec3(cos(a)*cos(b),sin(b)*.62,sin(a)*cos(b));vN=normalMatrix*d;vec3 p=d*R*(1.+w);p.y+=${f3(y)}*(1.-ez(k*1.6));vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
  `varying float vA,vB,vQ;varying vec3 vN,vV;void main(){if(vQ<=0.||vQ>=1.)discard;float f=abs(dot(normalize(vN),normalize(vV))),rm=pw(1.-f,2.2);float n=texture2D(tN,vec2(vA*8.,vB*.35-uT*1.4)).a,m=texture2D(tN,vec2(vA*3.,vB*.8-uT*.8)).g;float bd=pw(.5+.5*sin(vB*${f3(ribs * 6.2832 / 2)}-uT*30.),5.),s=smoothstep(.5,.85,n*.65+m*.45);float lo=pw(1.-vB,2.);float fd=pw(1.-vQ,1.1);put(c0*.7+c1*(rm*.8+bd*.55+s*.5)+c2*(pw(rm,3.)*.5+bd*s*.6+lo*lo*.35),(rm*.75+bd*.34*(.4+rm)+s*.3*lo+lo*lo*.75)*fd*(1.-smoothstep(.8,1.,vB))*${f3(amt)},.45);}`, { a }), null, order);
}

export const EFFECTS = {
  // ═════ 평타: 팔로 내려찍기. hit: 1 오른팔, 2 왼팔, 3 두 팔. r = 사거리 (스타파워 1이면 3.6). rage 0~1 ═════
  gamma_smash: (THREE, opt) => {
    const K = KG(THREE, opt, { hit: 1, r: 3, rage: 0, life: 1.05, seed: 11 + (opt?.hit || 1) }), { hit, r, rage, life } = K.o, p = Math.min(1, rage), T = 0.17, a = mixP(rage * 0.8), fin = hit >= 3, ir = r * (fin ? 0.46 : 0.36), z = r - ir;
    const w = (fin ? 0.46 : 0.42) * (1 + p * 0.3);
    if (fin) { armTrail(K, { side: 0.8, reach: z, w, t: T, a }); armTrail(K, { side: -0.8, reach: z, w, t: T, a }); } else armTrail(K, { side: hit === 2 ? -1 : 1, reach: z, w, t: T, a });
    impact(K, ir, { t0: T, life, z, h: fin ? 1.5 : 1.15, p: Math.min(1, p + (fin ? 0.35 : 0)), a });
    return K.end(false, { hitTime: T, center: z, radius: ir });
  },
  // 맞은 상대
  gamma_smash_hit: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 0.95, y: 0.9, rage: 0, life: 0.45, seed: 17 }), { r, y, rage: p, life: L } = K.o, a = mixP(p), R = K.rnd;
    burst(K, r * 0.7, 1.0, { life: L * 0.8, a, y: y - 0.55, teeth: 7, flare: 0.9 });
    ring(K, r, { life: L * 0.75, h: 0.2, w: 0.4, seg: 36, a, y });
    deb(K, rock(THREE), fling(K, K.n(10, 6), r, { v: 4, s: 0.07, life: L }), { base: STONE, y, g: 13, a });
    bills(K, [{ k: 'star', p: [0, y, 0], s: [0.5, 1.25], l: L * 0.5 }, { k: 'glow', p: [0, y, 0], s: [0.6, 1], l: L * 0.6 }, ...sparks(K, r, 30, { life: L, y, up: 0.8 }), ...many(K.n(5), () => ({ k: 'smoke', p: [0, y - 0.2, 0], d: pol(R() * 6.28, r * 0.4, 0.3), s: [0.15, 0.38], l: L * 0.9 }))], { g: 6, push: 0.8, smoke: DUST, a, b: HOT });
    return K.end(false);
  },
  // ═════ 궁극기 1: 뛰어오르기. 발밑이 움푹 꺼지고 먼지가 말려 올라간다 ═════
  gamma_leap_start: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 1.9, life: 1.0, seed: 23 }), { r, life: L } = K.o, R = K.rnd;
    cracks(K, r, { life: L, spokes: 10 }); slabs(K, crownSlabs(K, r, { n: K.n(6, 5), n2: K.n(10, 7), s: 0.21, tilt: -0.8 }), { life: L });
    ring(K, r, { life: L * 0.45, h: 0.3, w: 0.8 });
    // 위로 빨려 올라가는 공기 기둥
    K.add(grid(THREE, K.n(40, 26), K.n(16, 10), 2), K.mat(`varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float v=position.y,s=position.z,k=ez(uP*2.2),a=position.x*6.28318+v*2.2*(s<.5?1.:-1.)+uT*6.;q=vec2(position.x,v);vS=s;float R=(.95-.72*pw(v,.55))*(1.-s*.35)*(1.+uP*.5);vec3 d=vec3(cos(a),0.,sin(a));vN=normalMatrix*d;vec4 m=modelViewMatrix*vec4(d*R+vec3(0.,v*4.6*k,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(q.x*3.,q.y*.4-uT*2.)).a,m=texture2D(tN,vec2(q.x*7.,q.y*.25-uT*3.)).g;float s=smoothstep(.48,.85,n*.6+m*.5),e=smoothstep(.15,.75,uP);float al=smoothstep(e-.1,e+.15,n*.45+q.y*.4+.12)*(1.-smoothstep(.75,1.,uP));put(mix(vec3(.34,.29,.22),c0,.4)+c1*s*.9+c2*pw(s,3.)*.55,(s*.7+pw(1.-f,2.)*.25)*(1.-pw(q.y,3.))*al,.6);}`), null, 8);
    deb(K, rock(THREE), fling(K, K.n(22), r, { v: 9, s: 0.1, life: L }), { base: STONE, b2: STONE2, g: 17, y: 0.1 });
    bills(K, [...dust(K, r, { life: L, n: 16, up: 0.35 }), ...sparks(K, r, 26, { life: 0.6, up: 1.4 }), { k: 'star', p: [0, 0.3, 0], s: [0.8, 1.8], l: 0.25 }], { g: 6, smoke: DUST, b: HOT, push: 0.4 });
    return K.end(false);
  },
  // 떨어질 자리: 그림자가 커지고 돌 부스러기가 떨기 시작한다. life = 체공 시간
  gamma_leap_mark: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 3, life: 0.9, seed: 29 }), { r, life: L } = K.o, R = K.rnd;
    floor(K, r, r, `float k=uP,n=texture2D(tN,vec2(a*.95,r*.3-uT*.4)).a;float ln=exp(-pw(abs(r-.965)*46.,2.)),in_=exp(-pw(abs(r-(1.-k)*.95-.02)*22.,2.));float sh=(1.-smoothstep(.0,.25+.5*k,r))*k;float tk=smoothstep(.36,.44,abs(fract(a*12./6.28318+uT*.12)-.5))*smoothstep(.84,.87,r)*smoothstep(.94,.91,r);col=mix(c1*(ln+in_*.9+tk)+c2*(ln*.35+in_*in_*.5),vec3(.01,.02,.01),clamp(sh*1.2,0.,.95));al=max(max(ln,max(in_*.8,tk*.9)),max(sh*.8,(.1+.12*n)*step(r,.96)))*smoothstep(0.,.1,k);oc=.8;`);
    deb(K, rock(THREE), many(K.n(26), () => { const g = R() * 6.283, d = r * Math.sqrt(R()) * 0.92; return [Math.cos(g), Math.sin(g), d, 1.0 + 1.6 * R(), 0.03 + 0.05 * R(), L * (0.3 + 0.35 * R()), L * 0.45, 0.4]; }), { base: STONE, y: 0.02, g: 9, start: 0.96 });
    return K.end(false);
  },
  // 떨어지는 동안 몸에 붙이는 꼬리 (위로 길게 끌린다, 반복)
  gamma_leap_fall: (THREE, opt) => {
    const K = KG(THREE, opt, { len: 3.6, life: 1, seed: 31 }), { len } = K.o, R = K.rnd;
    K.add(grid(THREE, K.n(44, 28), K.n(18, 11), 2), K.mat(`varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float v=position.y,s=position.z,a=position.x*6.28318;q=vec2(position.x,v);vS=s;float R=(.18+1.0*sin(min(v*4.2,1.5708))-.82*smoothstep(.2,1.,v))*(1.-s*.3)*(1.+.08*sin(a*3.+v*9.-uT*24.));vec3 d=vec3(cos(a),0.,sin(a));vN=normalMatrix*normalize(d+vec3(0.,-1.2*(1.-smoothstep(0.,.3,v)),0.));vec4 m=modelViewMatrix*vec4(d*R+vec3(0.,-.25+v*${f3(len)},0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),v=q.y,n=texture2D(tN,vec2(q.x*4.,v*.4-uT*2.6)).a,m=texture2D(tN,vec2(q.x*8.,v*.3-uT*3.7)).g;float s=smoothstep(.45,.82,n*.6+m*.5),b=exp(-v*5.);float al=smoothstep(v*1.05-.25,v*1.05+.15,n*.7+.12);put(c0+c1*(s*.9+b*.7+pw(1.-f,2.)*.4)+c2*(b*s*1.1+pw(1.-f,5.)*b),(s*.65+b*.4+pw(1.-f,2.)*.3)*al,.62);}`), null, 8);
    bills(K, many(K.n(22), () => { const g = R() * 6.283, d = 0.9 * R(), l = 0.3 + 0.25 * R(); return { k: 'spark', p: pol(g, d, 0.1 + R() * 0.6), d: [0, len * (0.4 + 0.5 * R()), 0], s: 0.03, t: R() * l, l, b: R() < 0.3 }; }), { loop: 1, g: 0, b: HOT });
    return K.end(true);
  },
  // ═════ 궁극기 2: 쿵! 바깥 끝 = r ═════
  gamma_leap_land: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 3, rage: 0, life: 1.9, seed: 37 }), { r, rage: p, life } = K.o, a = mixP(p), R = K.rnd;
    impact(K, r, { life, h: 2.5, p: Math.max(p, 0.3), big: 1, a });
    burst(K, r * 0.42, 4.2, { life: 0.75, a: mixP(Math.min(1, p + 0.4)), flare: 0.35, teeth: 7, order: 9 });
    ring(K, r, { t0: 0.06, life: 0.7, h: 0.95, w: 1.7, a: HOT, order: 7 }); ring(K, r, { t0: 0.24, life: 0.7, h: 0.5, w: 1.1, a, order: 7 });
    // 가운데서 밀려난 큰 바위 이빨
    slabs(K, many(K.n(9, 7), (i) => { const g = (i / K.n(9, 7)) * 6.283 + 0.3 * R(), d = r * 0.6; return [Math.cos(g) * d, Math.sin(g) * d, r * 0.13 * (0.8 + 0.5 * R()), R() * 6, g - Math.PI / 2, -0.55 - 0.3 * R(), r * 0.2 * (0.7 + 0.6 * R()), 0.05 + R() * 0.04, 2.6]; }), { life, base: STONE2, a, heat: 1.4 });
    return K.end(false);
  },
  // ═════ 궁극기 3: 포효. y = 입 높이, 바깥 끝 = r ═════
  gamma_roar: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 4, y: 1.7, rage: 0, life: 1.35, seed: 41 }), { r, y, rage: p, life } = K.o, a = mixP(0.25 + p * 0.6), R = K.rnd;
    for (let i = 0; i < 4; i++) { shell(K, r * (1 - i * 0.03), { t0: i * 0.17, life: 0.72, y, a: i % 2 ? GM : a, amt: 1 - i * 0.12, ribs: 8 + i, order: 8 + i }); ring(K, r, { t0: i * 0.17, life: 0.7, h: 0.26, w: 0.7, a, order: 3 + i * 0.1 }); }
    // 앞으로 내지르는 소리 고리
    for (let i = 0; i < 3; i++) { const g = ring(K, 1.15 + i * 0.35, { t0: 0.04 + i * 0.13, life: 0.5, h: 0, w: 0.34, y: 0, a: HOT, seg: 40 }); g.rotation.x = Math.PI / 2; g.position.set(0, y, 0.6 + i * 0.55); }
    cracks(K, r * 0.55, { life, glow: 0.8, dark: 0.35, spokes: 8 });
    // 소리에 떨려 떠오르는 돌
    deb(K, rock(THREE), many(K.n(44), () => { const g = R() * 6.283, d = r * (0.2 + 0.72 * Math.sqrt(R())); return [Math.cos(g), Math.sin(g), d, 2.4 + 2.6 * R(), 0.04 + 0.08 * R(), (d / r) * 0.35 + R() * 0.3, 0.75, R()]; }), { base: STONE, b2: STONE2, y: 0.02, g: 8, start: 0.9, a });
    bills(K, [...dust(K, r, { life: 1.15, n: 24, up: 0.12, s: 0.18 }), ...sparks(K, r * 0.95, 34, { life: 0.9, y, up: 0.25 }), { k: 'star', p: [0, y, 0.35], s: [0.7, 1.7], l: 0.4 }], { g: 2, smoke: DUST, a, b: HOT, push: 0.4 });
    return K.end(false);
  },
  // ═════ 가젯 1: 돌진. 몸에 붙이는 뱃머리 충격파 (반복, 앞 = +Z) ═════
  gamma_charge_body: (THREE, opt) => {
    const K = KG(THREE, opt, { rage: 0, life: 1, seed: 43 }), a = mixP(K.o.rage), R = K.rnd;
    K.add(grid(THREE, K.n(48, 30), K.n(20, 12), 3), K.mat(`varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float v=position.y,s=position.z,a=position.x*6.28318;q=vec2(position.x,v);vS=s;float R=(.12+1.12*pw(v,.5))*(1.-s*.2)*(1.+.06*sin(a*4.+v*10.-uT*28.));vec3 d=vec3(cos(a),sin(a)*.95,0.);vN=normalMatrix*normalize(d*(.4+v)+vec3(0.,0.,1.3*(1.-v)));vec3 p=d*R+vec3(0.,1.02,1.15-s*.16-v*(2.5+s*.5));p.y=max(p.y,.04);vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),v=q.y,n=texture2D(tN,vec2(q.x*4.+v*.5,v*.5-uT*2.4)).a,m=texture2D(tN,vec2(q.x*8.+v*.8,v*.35-uT*3.6)).g;float s=smoothstep(.45,.82,n*.6+m*.5),b=exp(-v*4.);float al=smoothstep(v*1.1-.2,v*1.1+.12,n*.75+.1);put(c0+c1*(s*.85+b*.4+pw(1.-f,2.5)*.6)+c2*(b*s*1.1+pw(1.-f,5.)*.5),(s*.55+b*.18+pw(1.-f,2.)*.4)*al*(1.-vS*.2),.55);}`, { a }), null, 8);
    bills(K, [...many(K.n(16), () => { const l = 0.45 + 0.2 * R(); return { k: 'smoke', p: [(R() - 0.5) * 1.1, 0.15, -0.3], d: [(R() - 0.5) * 1.2, 0.35 * R(), -1.6 - R()], s: [0.16, 0.5], t: R() * l, l }; }), ...many(K.n(20), () => { const l = 0.25 + 0.2 * R(), g = R() * 6.283; return { k: 'spark', p: [Math.cos(g) * 0.7, 1 + Math.sin(g) * 0.7, 0.4], d: [Math.cos(g) * 0.5, Math.sin(g) * 0.4, -2 - R()], s: 0.028, t: R() * l, l, b: R() < 0.3 }; })], { loop: 1, g: 1, smoke: DUST, a, b: HOT });
    return K.end(true);
  },
  // 돌진이 갈아엎은 땅 (바닥에 고정, 출발점에 놓고 진행 방향으로 돌린다). time = 끝까지 가는 시간
  gamma_charge_path: (THREE, opt) => {
    const K = KG(THREE, opt, { len: 6, time: 0.45, life: 1.7, seed: 47 }), { len, time, life } = K.o, R = K.rnd, n = K.n(len * 4.4, Math.ceil(len * 2.6));
    slabs(K, many(n * 2, (i) => { const s = i % 2 ? 1 : -1, u = (i >> 1) / n, z = 0.13 + 0.16 * R(); return [s * (0.42 + 0.2 * R()), 0.3 + u * (len - 0.4), z, R() * 6, s > 0 ? -Math.PI / 2 : Math.PI / 2, -0.75 - 0.5 * R(), z * 0.3, u * time + 0.03, 0.5]; }), { life });
    floor(K, 0.62, len / 2, `float z=(1.-q.y)*.5;z=1.-z;float hd=uT/${f3(time)};if(z>hd)discard;float ag=clamp((uT-z*${f3(time)})/.7,0.,1.);vec2 w=vec2(q.x*.5,z*${f3(len * 0.5)});float n=texture2D(tN,w).r,m=texture2D(tN,w*1.7).a;float ed=1.-smoothstep(.5,.95,abs(q.x)+(n-.5)*.5);float gr=smoothstep(.25,.02,abs(abs(q.x)-.42)+(m-.5)*.2),cr=smoothstep(.06,.0,abs(m-.5));float ht=pw(1.-ag,1.6);col=vec3(.035,.03,.03)+c1*(gr*.8+cr)*ht+c2*gr*ht*ht*.7;al=ed*(.72+gr*.25)*(1.-smoothstep(.65,1.,uP))*smoothstep(0.,.04,z);oc=.9;`, { square: true }).position.z = len / 2;
    const pd = deb(K, rock(THREE), many(K.n(len * 5), () => { const u = R(), s = R() < 0.5 ? -1 : 1; return [s, 0.25 * R(), 0.6 + 0.6 * R(), 3 + 3 * R(), 0.04 + 0.07 * R(), u * time, 0.65, R(), u]; }).map((q) => q.slice(0, 8)), { base: STONE, b2: STONE2, y: 0.1, g: 14, start: 0.3 });
    // 파편은 지나간 자리마다 따로 솟게 자리를 옮긴다
    pd.material.vertexShader = pd.material.vertexShader.replace('c.y=max', `c.z+=iB.y*${f3(len / time)};c.y=max`);
    bills(K, many(K.n(len * 4), (i) => { const u = i / K.n(len * 4), s = R() < 0.5 ? -1 : 1; return { k: 'smoke', p: [s * 0.3, 0.2, u * len], d: [s * 0.45, 0.4 * R(), 0], s: [0.15, 0.42], t: u * time, l: 0.75 + 0.3 * R() }; }), { smoke: DUST });
    return K.end(false);
  },
  // 붙잡기: 다섯 갈래 힘이 손아귀처럼 오므라든다. life = 잡고 있는 시간
  gamma_grab: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 0.85, y: 0.95, life: 0.45, seed: 53 }), { r, y, life: L } = K.o, R = K.rnd, A = many(5, (i) => [i, 0, 0, 0]).flat();
    K.add(grid(THREE, K.n(22, 14), K.n(10, 7)), K.mat(`attribute vec4 iA;varying float vU,vA;varying vec3 vN,vV;vec3 P(float u){float th=iA.x<.5,k=0.;return vec3(0.);}void main(){}`.replace(/vec3 P[\s\S]*$/, `vec3 P(float u){bool th=iA.x<.5;float c=ez(uP*3.2);float y=th?.05:(iA.x-2.5)*.46;float sd=th?-1.:1.;float g=mix(.15,2.75,u)*mix(.45,1.,c);float R=${f3(r)}*(1.5-.62*c)*(1.-abs(y)*.18)*(1.-.12*u);return vec3(sd*sin(g)*R,${f3(y)}+y*(1.2-.35*c),-cos(g)*R);}
 void main(){float u=position.x;vU=u;vA=position.y;vec3 p=P(u),d=normalize(P(u+.01)-p),x=normalize(cross(d,vec3(0.,1.,0.))),v=cross(x,d);float a=vA*6.28318;float kn=1.+.22*exp(-pw((u-.36)*11.,2.))+.18*exp(-pw((u-.68)*11.,2.));float R=.098*kn*(1.-pw(max(u-.82,0.)/.18,2.)*.8)*(.4+.6*smoothstep(0.,.1,u));vec3 o=x*cos(a)+v*sin(a);vN=normalMatrix*o;vec4 m=modelViewMatrix*vec4(p+o*R,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`),
      `varying float vU,vA;varying vec3 vN,vV;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.),n=texture2D(tN,vec2(vU*1.2-uT*.8,vA*2.)).a,m=texture2D(tN,vec2(vU*2.4,vA*3.+uT*.6)).r;float ck=smoothstep(.07,.0,abs(m-.5)),rm=pw(1.-f,2.);float al=smoothstep(0.,.12,uP)*(1.-smoothstep(.85,1.,uP))*smoothstep(0.,.18,vU);put(c0*(1.5+n)+c1*(rm*.95+ck*.7+n*.25)+c2*(pw(rm,2.5)*.7+ck*.35),(.72+rm*.4)*al,.95);}`, { side: THREE.FrontSide }), { iA: A }, 8);
    for (let i = 0; i < 2; i++) { const g = ring(K, r * 1.05, { t0: L * (0.28 + i * 0.12), life: L * 0.45, h: 0.12, w: 0.3, y: y - 0.25 + i * 0.5, seg: 36 }); g.renderOrder = 7; }
    bills(K, [{ k: 'star', p: [0, y, 0], s: [0.5, 1.2], t: L * 0.28, l: L * 0.4 }, ...sparks(K, r, 18, { t0: L * 0.28, life: L * 0.7, y, up: 0.7 })], { b: HOT, g: 4 });
    return K.end(false);
  },
  // 찍어 누르기. 바깥 끝 = r
  gamma_pin_slam: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 1.8, rage: 0, life: 1.4, seed: 59 }), { r, rage: p, life } = K.o, a = mixP(Math.min(1, 0.2 + p));
    impact(K, r, { life, h: 2.1, p: Math.min(1, 0.45 + p * 0.55), a }); burst(K, r * 0.4, 2.9, { life: 0.5, a: HOT, flare: 0.3, teeth: 6, order: 9 });
    slabs(K, many(6, (i) => { const g = (i / 6) * 6.283 + 0.2; return [Math.cos(g) * r * 0.62, Math.sin(g) * r * 0.62, r * 0.13, i * 2.1, g - Math.PI / 2, 0.55, r * 0.22, 0.04, 2.4]; }), { life, base: STONE2, a, heat: 1.3 });
    return K.end(false);
  },
  // ═════ 가젯 2: 벽 뽑기 → 머리 위로. size = 벽 크기, wall = 벽 색. fx.riseTime 뒤에 던진다 ═════
  gamma_wall_rip: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 1.25, size: [1, 1, 1], wall: [0.42, 0.27, 0.15], from: [0, 0], lift: 2.55, life: 0.5, seed: 61 }), { r, size, wall, from, lift, life: L } = K.o, h = size[1] / 2, [x, z] = from;
    chunk(K, `float k=clamp(t/${f3(L * 0.92)},0.,1.),e=k<.3?pw(k/.3,2.)*.16:.16+.84*(1.-pw(1.-(k-.3)/.7,3.));rT=.12*sin(t*46.)*(1.-k)+e*.28;rA=vec3(.6,.2,1.);float j=.05*(1.-k)*step(k,.3);return vec3(mix(${f3(x)},0.,smoothstep(.3,1.,k))+j*sin(t*90.),${f3(h)}+e*${f3(lift - h)},mix(${f3(z)},0.,smoothstep(.3,1.,k)));`, { size, wall });
    cracks(K, r, { life: L * 2.4, z, x, spokes: 8 }); slabs(K, crownSlabs(K, r, { n: 0, n2: K.n(9, 7), s: 0.2, t0: L * 0.06, tilt: 0.8 }), { life: L * 1.0, z, x });
    put(z, x, ring(K, r, { t0: L * 0.22, life: L * 0.75, h: 0.25, w: 0.5, seg: 40 }), deb(K, rock(THREE), fling(K, K.n(18), r, { v: 6, s: 0.08, t0: L * 0.2, life: L * 0.8 }), { base: wall, b2: STONE2, g: 15, y: 0.2 }), bills(K, [...dust(K, r, { life: L * 0.95, n: 12 }), ...sparks(K, r, 16, { t0: L * 0.2, life: L * 0.7 })], { smoke: DUST, b: HOT }));
    return K.end(false, { riseTime: L });
  },
  // 날아가는 벽. 시작 = 원점(머리 위), +Z로 len만큼. fx.at(t) = [y, z]
  gamma_wall_throw: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 7, y0: 2.55, h: 1.1, size: [1, 1, 1], wall: [0.42, 0.27, 0.15], life: 0.62, seed: 67 }), { len, y0, h, size, wall, life: L } = K.o, R = K.rnd, e = size[1] * 0.45;
    const Y = `(mix(${f3(y0)},${f3(e)},k)+${f3(h * 4)}*k*(1.-k))`, at = (t) => { const k = Math.min(1, Math.max(0, t / L)); return [y0 + (e - y0) * k + h * 4 * k * (1 - k), len * k]; };
    chunk(K, `float k=clamp(t/${f3(L)},0.,1.);rA=vec3(1.,.15,.25);rT=.28+k*8.6;return vec3(0.,${Y},k*uR);`, { size, wall, glow: 1.4 });
    // 뒤로 끌리는 바람과 감마 빛
    K.add(grid(THREE, K.n(40, 24), K.n(16, 10), 2), K.mat(`varying float vU,vA,vS;varying vec3 vN,vV;vec3 P(float k){return vec3(0.,${Y},k*uR);}void main(){float hd=uP,u=position.x;vU=u;vA=position.y;vS=position.z;float k=max(hd-(1.-u)*.42,0.);vec3 p=P(k),d=normalize(P(k+.01)-p),x=vec3(1.,0.,0.),y=cross(d,x);float a=vA*6.28318+(1.-u)*3.*(vS<.5?1.:-1.);float R=${f3(size[0] * 0.78)}*(vS<.5?1.:.7)*pw(u,.7)*sqrt(max(1.-pw(max((u-.86)/.14,0.),2.),0.))*(1.+.1*sin(a*3.+u*8.-uT*30.));vec3 o=x*cos(a)+y*sin(a);vN=normalMatrix*o;vec4 m=modelViewMatrix*vec4(p+o*R,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vU,vA,vS;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(vU*.9-uT*1.6,vA*2.+vS*.3)).a,m=texture2D(tN,vec2(vU*.6-uT*2.6,vA*5.)).g;float s=smoothstep(.48,.84,n*.6+m*.5),al=smoothstep(.95-vU,1.2-vU,n*.6+.35);put(c0+c1*(s*.9+pw(1.-f,2.5)*.5)+c2*pw(s,3.)*vU*.7,(s*.55+pw(1.-f,2.)*.28)*al,.5);}`), null, 8);
    bills(K, [...many(K.n(18), (i) => { const k = (i + R()) / K.n(18), [y, z] = at(k * L); return { k: 'smoke', p: [(R() - 0.5) * 0.5, y, z], d: [(R() - 0.5) * 0.4, -0.3, 0.2], s: [0.16, 0.42], t: k * L * 0.96, l: Math.max(0.1, L * (1 - k * 0.7)) }; }), ...many(K.n(26), () => { const k = R() * 0.9, [y, z] = at(k * L); return { k: 'spark', p: [(R() - 0.5) * 0.7, y, z], d: [(R() - 0.5) * 0.9, 0.3 - R() * 0.6, 0.5], s: 0.03, t: k * L, l: L * 0.4, b: R() < 0.3 }; })], { smoke: DUST, b: HOT, g: 5 });
    return K.end(false, { at });
  },
  // 벽이 부딪혀 산산조각. 바깥 끝 = r
  gamma_wall_crash: (THREE, opt) => {
    const K = KG(THREE, opt, { r: 1.8, wall: [0.42, 0.27, 0.15], life: 1.35, seed: 71 }), { r, wall, life } = K.o, R = K.rnd, box = new THREE.BoxGeometry(1.7, 0.85, 0.95);
    deb(K, box, fling(K, K.n(40, 20), r, { v: 7.5, s: 0.15, life: life * 0.95, min: 0.25, hot: 0.8 }), { base: wall, b2: wall.map((v) => v * 0.62), y: 0.6, g: 14, spin: 9 });
    deb(K, rock(THREE), fling(K, K.n(24, 12), r, { v: 9, s: 0.07, life: life * 0.8 }), { base: STONE, b2: STONE2, y: 0.6, g: 16 });
    cracks(K, r, { life, spokes: 9 }); slabs(K, crownSlabs(K, r, { n: 5, n2: K.n(9, 7), s: 0.19 }), { life });
    burst(K, r * 0.75, 1.7, { life: 0.6, teeth: 9 }); ring(K, r, { life: 0.6, h: 0.4, w: 0.8 });
    bills(K, [...dust(K, r, { life: life * 0.95, n: 20, up: 0.7, s: 0.34 }), ...sparks(K, r, 34, { life: 0.8, y: 0.6 }), { k: 'star', p: [0, 0.7, 0], s: [0.9, 1.9], l: 0.28 }, { k: 'glow', p: [0, 0.6, 0], s: [0.9, 1.8], l: 0.5 }], { smoke: DUST, b: HOT, g: 7, push: 0.4 });
    return K.end(false);
  },
  // ═════ 스타파워 1: 피가 적을 때 빨라짐 (몸에 붙임, 반복, 앞 = +Z) ═════
  gamma_low_hp_rush: (THREE, opt) => {
    const K = KG(THREE, opt, { life: 1, seed: 73 }), R = K.rnd;
    ribbon(K, many(K.n(20, 11), (i) => [R(), i, R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(16, 10), `vec3 P(float u,vec4 A,float st){float t=fract(uT*(1.5+A.x*.8)+A.z),a=A.y*2.4,z=1.0-3.4*(t+u*.0)-u*1.5;return vec3(cos(a)*(.62+.12*A.x)+sin(z*2.+A.y)*.06,.95+sin(a)*.72,z);}`, `.13*sin(3.1416*u)*sin(3.1416*fract(uT*(1.5+iA.x*.8)+iA.z))`, { b: HOT, frag: `float c=exp(-y*y*40.),g=exp(-y*y*4.)*(1.-y);put(a1*1.1+a2*c*.7,(c*.9+g*.5)*pw(1.-q.x,.7),.45);` });
    floor(K, 0.85, 0.85, `float p=pw(.5+.5*sin(uT*9.),2.);float n=texture2D(tN,vec2(a*.95+uT*.5,r*.5-uT)).a;float e=exp(-pw(abs(r-.86)*16.,2.));col=c1*(e*(.7+.6*p)+n*.35)+c2*e*p*.5;al=(e*.9+(1.-r)*.22*n)*step(r,.98);oc=.55;`);
    bills(K, many(K.n(12), () => { const l = 0.4 + 0.2 * R(); return { k: 'smoke', p: [(R() - 0.5) * 0.7, 0.1, -0.2], d: [(R() - 0.5) * 0.5, 0.25, -1 - R() * 0.7], s: [0.1, 0.32], t: R() * l, l }; }), { loop: 1, smoke: DUST });
    return K.end(true);
  },
  // ═════ 스타파워 2: 분노. fx.setLevel(0~1). 발밑 고리 = 분노 게이지 ═════
  gamma_rage_aura: (THREE, opt) => {
    const K = KG(THREE, opt, { level: 0.5, r: 0.95, life: 1, seed: 79 }), { r } = K.o, R = K.rnd, lv = { value: K.o.level }, U = { uV: lv }; let full = false;
    const fm = floor(K, r * 1.08, r * 1.08, `float x=fract(.5-a/6.28318);float on=smoothstep(uV+.006,uV-.006,x),e=smoothstep(.80,.82,r)*smoothstep(.96,.94,r),ed=exp(-pw((x-uV)*60.,2.))*e;float n=texture2D(tN,vec2(x*6.-uT*.6,r)).a,m=texture2D(tN,q*.9).a;float ck=smoothstep(.07*uV,.0,abs(m-.5))*step(r,.78)*uV;vec3 h=mix(c1,d1,uV);col=vec3(.02,.03,.02)*e+h*(e*on*(.8+.5*n)+ck*(.8+.4*sin(uT*9.)))+d2*(ed*.9+e*on*pw(uV,4.)*.45);al=max(e*(.5+.5*on),ck*.8);oc=.85;`);
    fm.material.uniforms.uV = lv; fm.material.fragmentShader = fm.material.fragmentShader.replace('varying vec2 q;void main', 'uniform float uV;varying vec2 q;void main'); HOT.forEach((c, i) => fm.material.uniforms['d' + i].value.set(...K.base(c)));
    // 몸을 감싸 치솟는 기운: 뾰족한 불길 벽
    K.add(grid(THREE, K.n(64, 36), K.n(14, 9), 2), K.mat(`uniform float uV;varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float a=position.x*6.28318,v=position.y,s=position.z;q=vec2(position.x,v);vS=s;float n=texture2D(tN,vec2(position.x*2.,uT*.9+s*.4)).a,m=texture2D(tN,vec2(position.x*5.,uT*1.5)).g;float H=(.6+2.2*uV)*(.35+.9*pw(n,1.5)+.35*m)*(1.-s*.25);float R=(.62+.16*uV)*(1.-s*.14)*(1.+.22*sin(v*3.1416)-.42*v)+.05*sin(a*3.+uT*8.+v*6.);vec3 d=vec3(cos(a),0.,sin(a));vN=normalMatrix*d;vec4 k=modelViewMatrix*vec4(d*R+vec3(0.,.04+v*H,0.),1.);vV=-k.xyz;gl_Position=projectionMatrix*k;}`,
      `uniform float uV;varying vec2 q;varying float vS;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),v=q.y;float n=texture2D(tN,vec2(q.x*4.,v*.5-uT*1.3)).a,m=texture2D(tN,vec2(q.x*8.,v*.4-uT*2.)).g;float s=smoothstep(.45,.82,n*.6+m*.5);float al=smoothstep(v*.95-.2,v*.95+.12,n*.55+m*.35+.06)*(1.-pw(v,3.));vec3 h1=mix(c1,d1,uV*.8),h2=mix(c2,d2,uV);put(c0+h1*(s*.75+pw(1.-f,2.)*.6)+h2*(pw(s,3.)*.4*uV+pw(1.-f,5.)*.4),(s*.75+pw(1.-f,2.)*.5)*al*(.3+.7*uV),.5);}`, { b: HOT, u: U }), null, 7);
    // 분노가 60%를 넘으면 돌이 떠오르고 전기가 튄다
    const g = rock(THREE), n = K.n(11, 7), A = many(n, (i) => [(i / n) * 6.283, 0.85 + 0.35 * R(), 0.05 + 0.07 * R(), R()]).flat();
    K.add(g, K.mat(`attribute vec4 iA;uniform float uV;varying vec3 vN,vV;varying float vR;void main(){vR=iA.w;float on=smoothstep(.45,.75,uV),a=iA.x+uT*(.7+iA.w*.8);mat3 R=rotAx(normalize(vec3(iA.w,.5,1.-iA.w)),uT*(1.+iA.w*3.));vec3 c=vec3(cos(a)*iA.y,(.25+iA.w*1.3)*on+.08*sin(uT*3.+iA.w*9.),sin(a)*iA.y);vN=normalMatrix*(R*normal);vec4 m=modelViewMatrix*vec4(c+R*position*iA.z*on,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `uniform vec3 uB;varying vec3 vN,vV;varying float vR;void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));gl_FragColor=vec4(tm(shade(n,vV,uB*(.7+.6*vR),14.,.1)+c1*pw(max(-n.y,0.),2.)*.8),1.);}`, { solid: true, u: { ...U, uB: vv(K, STONE) } }), { iA: A }, 4);
    ribbon(K, many(K.n(7, 4), (i) => [R(), i, 0, i % 2]).flat(), 10, `vec3 P(float u,vec4 A,float st){float a=hh(st*1.7+A.y*3.1)*6.28318,y0=.2+1.5*hh(st*2.3+A.y);vec3 d=vec3(cos(a+u*1.3),0.,sin(a+u*1.3))*(.72+.14*sin(u*3.14));return d+vec3(0.,y0+(hh(st+A.y*7.)-.5)*1.2*u,0.)+jit(u,A.x,st,7.)*.26;}`, `.05*(1.-.6*u)*smoothstep(.55,.9,uV)*step(.35,hh(st*3.3+iA.y*1.9))`, { b: HOT, rate: 16, u: U });
    bills(K, many(K.n(16), () => { const l = 0.6 + 0.4 * R(), a = R() * 6.283; return { k: 'spark', p: pol(a, 0.7, 0.1 + R() * 0.5), d: pol(a, 0.2, 1.2 + R()), s: 0.025, t: R() * l, l, b: R() < 0.4 }; }), { loop: 1, g: -0.5, b: HOT });
    return K.end(true, { setLevel(v) { lv.value = Math.min(1, Math.max(0, v)); const f = v > 0.99; if (f === full) return; full = f; K.group.traverse((o) => { const u = o.material && o.material.uniforms; if (!u) return; for (const [k, C] of [['c', f ? RED : GM], ['d', f ? RED : HOT]]) C.forEach((c, i) => { if (u[k + i]) u[k + i].value.set(...K.base(c)); }); }); } });
  },
  // 분노가 가득 찬 순간
  gamma_rage_full: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2, life: 0.95, seed: 83 }, RED, RED), { r, life: L } = K.o, R = K.rnd;
    burst(K, r * 0.62, 3.1, { life: L * 0.8, a: RED, flare: 0.4, teeth: 8 }); burst(K, r * 0.85, 1.4, { t0: 0.06, life: L * 0.7, teeth: 11, order: 7 });
    ring(K, r, { life: L * 0.6, h: 0.4, w: 0.9, a: RED }); ring(K, r, { t0: 0.14, life: L * 0.6, h: 0.25, w: 0.7 }); cracks(K, r, { life: L, dark: 0.45, spokes: 10, a: RED });
    deb(K, rock(THREE), many(K.n(26), () => { const g = R() * 6.283; return [Math.cos(g), Math.sin(g), r * (0.35 + 0.55 * R()), 4 + 3 * R(), 0.05 + 0.08 * R(), R() * 0.1, L * 0.85, R()]; }), { base: STONE, g: 11, y: 0.05, start: 0.7 });
    bills(K, [{ k: 'star', p: [0, 1, 0], s: [1, 2.2], l: 0.32 }, { k: 'glow', p: [0, 0.9, 0], s: [1, 1.9], l: 0.6 }, ...sparks(K, r, 44, { life: L * 0.9, y: 0.8, up: 1.1 }), ...dust(K, r, { life: L, n: 12, up: 0.2, s: 0.22 })], { smoke: DUST, b: RED, g: 4 });
    return K.end(false);
  },
};
