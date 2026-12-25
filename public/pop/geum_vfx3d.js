// 그믐 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 그믐: 달의 검객. 검정과 회색, 은빛 달, 하이퍼차지 때만 산호빛 붉은 달
const JD = [[0.012, 0.013, 0.016], [0.25, 0.265, 0.3], [1.55, 1.62, 1.75]], IK = [[0.002, 0.002, 0.003], [0.035, 0.037, 0.044], [0.4, 0.42, 0.48]], CR = [[0.26, 0.008, 0.01], [2.1, 0.19, 0.1], [2.8, 1.15, 0.85]], VI = [[0.05, 0.015, 0.2], [0.22, 0.07, 0.95], [0.8, 0.55, 1.9]], RV = [[0.13, 0.002, 0.008], [1.15, 0.03, 0.05], [2.0, 0.42, 0.3]]; // VI = 눈빛과 같은 보라, RV = 짙은 핏빛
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
// 달 표면: 직접 찍은 분화구 + 얼룩. o = 구 위의 점
const CRATER = (() => { const R = rng(97), P = many(13, () => { const y = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s, 0.1 + 0.26 * R() * R() + 0.04]; }); for (const p of [[-0.35, 0.3, -0.88, 0.3], [0.42, -0.1, -0.9, 0.2], [0.05, 0.62, -0.78, 0.15], [-0.15, -0.35, -0.92, 0.17], [0.3, 0.42, -0.85, 0.11]]) P.push(p); return `float crt(vec3 o){float h=0.,d;${P.map((p) => `d=distance(o,vec3(${p.slice(0, 3).map(f3)}))/${f3(p[3])};h+=exp(-pw(abs(d-1.)*5.,2.))*.55-(1.-smoothstep(.55,1.,d))*.42;`).join('')}return h;}`; })();
// 하늘의 달. D = 원판 좌표(p)와 시간으로 빛나는 정도(lit)를 정하는 GLSL
function moon(K, R, C, D, { order = 9, extra = '', pal } = {}) {
  return K.add(new K.THREE.SphereGeometry(1, K.n(40, 26), K.n(26, 16)), K.mat(`${smooth}varying vec3 vO,vN;varying vec2 vP;void main(){float gS=1.;vec3 c;{${C}}vO=rotAx(vec3(0.,1.,0.),uT*.12)*position;vN=normalize(normalMatrix*position);vP=vN.xy;vec4 m=modelViewMatrix*vec4(c+position*${f3(R)}*gS,1.);gl_Position=gS<.003?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
    `${smooth}${CRATER}varying vec3 vO,vN;varying vec2 vP;void main(){vec3 o=normalize(vO),n=normalize(vN);vec2 p=n.xy;float f=max(n.z,0.),lit=1.,al=1.;float h=crt(o),hx=crt(normalize(o+vec3(.035,.05,0.)));float ma=texture2D(tN,o.xy*.38+o.z*.3).r*.6+texture2D(tN,o.zy*.8+.3).a*.4,gr=texture2D(tN,o.xy*2.1+o.z).g;float sd=clamp(.72+(h-hx)*1.9,.2,1.6);vec3 sf=(c1*.42+c2*.34)*(.42+.75*smoothstep(.3,.68,ma)+.18*gr)*sd*(.5+.5*pw(f,.45));vec3 dk=vec3(.002,.002,.003)+c0*.35*ma;vec3 ex=vec3(0.);${D}put(mix(dk,sf,lit)+ex+c1*pw(1.-f,3.)*.45*lit,al,1.);}`, { side: K.THREE.FrontSide, a: pal }), null, order);
}
// 우주 틈새 무늬: 보는 방향에 따라 안쪽이 깊어 보인다
const VOID = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}vec3 vstar(vec2 g,float s){vec2 p=g*s,i=floor(p),f=fract(p)-.5;float a=h2(i),b=h2(i+7.3);f-=vec2(a-.5,b-.5)*.7;return mix(c2,vec3(2.3,2.3,2.5),a)*(exp(-dot(f,f)*260.)+.12*exp(-dot(f,f)*40.))*step(.45,b)*(.6+.4*sin(uT*6.+a*30.));}
vec3 voidc(vec2 q){float n=texture2D(tN,q*.35+uT*.03).r,m=texture2D(tN,q*.8-uT*.05+n*.4).a,w=texture2D(tN,q*.55+vec2(-uT*.08,uT*.05)+m*.3).g;return c0*.35*n+c1*pw(smoothstep(.4,.9,n*.5+m*.6),2.)*.55+vec3(.16,.17,.20)*pw(smoothstep(.35,.9,w),2.)*1.1+vstar(q,3.2)*1.2+vstar(q+3.7,6.5)*.8;}`;

// 달의 의식: 땅의 마법진 + 달빛 기둥 + 때가 되면 터지는 충격파와 불꽃 장막. 검은 달(보라)과 붉은 달(빨강)이 같이 써요. T = 터지는 때
function rite(K, { r, T, L, y, z, size, a, red = 0 }) {
  const R = K.rnd, Z = [], t = f3(T), TO = `smoothstep(${f3(T - 0.06)},${f3(T + 0.05)},uT)`, IO = `smoothstep(.0,.25,uT)*(1.-smoothstep(${f3(L - 0.5)},${f3(L - 0.05)},uT))`, sm = red ? [0.09, 0.02, 0.025] : [0.045, 0.035, 0.075];
  // 밤하늘 바닥: 성운과 별. 붉은 달은 가운데 균열이 보이게 옅게
  floor(K, r * 0.97, r * 0.97, `float to=${TO},n=texture2D(tN,q*.33+uT*.012).r,m=texture2D(tN,q*.62-uT*.02+n*.25).a;vec2 g=q*13.,id=floor(g),f=fract(g)-.5;float h=hh(id.x*3.1+id.y*17.7),h2=hh(id.x*7.3-id.y*5.1);float st=step(.70,h)*smoothstep(.13,.0,length(f-(vec2(h2,fract(h*31.))-.5)*.6))*(.35+.65*sin(uT*5.+h*50.)*sin(uT*5.+h*50.));float cl=smoothstep(.42,.75,n*.55+m*.5);col=c0*(.10+cl*.75)+c1*cl*cl*.30*(.6+to)+c2*st*1.3;al=(${red ? '.50' : '.66'}+cl*.12+st)*smoothstep(1.,.93,r)*${IO}*smoothstep(0.,.5,uT-r*.3);oc=1.;`, { y: 0.03, order: 1.5, a });
  // 마법진: 달이 물드는 만큼 한 바퀴 그려지고 다 물들면 타올라요. 바깥 고리에는 달의 여덟 모양
  floor(K, r * 0.93, r * 0.93, `float k=clamp((uT-.05)/${f3(T - 0.1)},0.,1.),to=${TO},io=${IO},dr=smoothstep(0.,.05,k*1.06-(a/6.28318+.5)),hd=exp(-pw(abs(k*1.06-(a/6.28318+.5))*110.,2.))*step(k,.995)*step(r,.98)*step(.4,r);float ra=a+uT*.22,rb=a-uT*.45,ln=0.,gl=0.,d;
#define LN(D,W,G) d=abs(D);ln+=exp(-pw(d*W,2.));gl+=exp(-d*G)
LN(r-.975,150.,34.);LN(r-.955,260.,60.);LN(r-.745,190.,40.);LN(r-.40,190.,36.);LN(r-.375,300.,70.);
float c8=ra*1.27324,i8=floor(c8),x8=(fract(c8)-.5)*.785398;vec2 m=vec2(sin(x8)*r,cos(x8)*r-.85);float dm=length(m)-.066,ph=mod(i8,8.)/8.*2.-1.;float disc=smoothstep(.006,-.004,dm),lit=disc*smoothstep(-.004,.008,length(m-vec2(ph*.15,0.))-.066*(1.+abs(ph)*.25));ln+=lit*.95+exp(-pw(abs(dm)*210.,2.))*.8;gl+=exp(-abs(dm)*45.)*.7;
float tk=abs(fract(ra*11.4592)-.5);ln+=smoothstep(.10,.03,tk)*smoothstep(.018,.008,abs(r-.772))*.8*step(.02,dm);
for(int i=0;i<2;i++){float o=rb+float(i)*1.0472,s3=mod(o,2.0944)-1.0472,D=r*cos(s3)-.3725;d=abs(D);ln+=exp(-pw(d*170.,2.))*step(r,.745);gl+=exp(-d*40.)*step(r,.745)*.8;}
vec2 v=vec2(cos(rb),sin(rb))*r;float cr=max(length(v)-.27,.235-length(v-vec2(.095,0.)));ln+=smoothstep(.006,-.004,cr)*.75;gl+=exp(-max(cr,0.)*32.)*.7;
float sp=abs(fract(rb*1.90986)-.5)*2.;ln+=smoothstep(.10,.0,sp*r*1.4)*smoothstep(.40,.46,r)*smoothstep(.62,.50,r)*.7;
float fl=exp(-max(uT-${t},0.)*3.5)*to,pu=.85+.15*sin(uT*6.-r*9.);ln=min(ln,1.);gl=min(gl,1.6);col=c1*(ln*(1.1+to*.7+fl)+gl*(.45+to*.5+fl*.8))*pu+c2*(ln*(.30+to*.15+fl*.9)+hd*.7);al=clamp(ln+gl*.42,0.,1.)*dr*io+hd*.7*io;oc=.8;`, { y: 0.04, order: 2, a });
  // 달에서 내려오는 빛기둥 (저사양에서는 빼요)
  if (!K.low) K.add(grid(K.THREE, K.n(40, 24), 1), K.mat(`varying vec2 q;varying float vF;void main(){q=position.xy;float a=q.x*6.28318,v=q.y,w=mix(${f3(size * 0.75)},${f3(r * 0.5)},v);vec3 p=vec3(cos(a)*w,mix(${f3(y)},.05,v),sin(a)*w+${f3(z)}*(1.-v));vec4 m=modelViewMatrix*vec4(p,1.);vec3 n=normalize(mat3(modelViewMatrix)*vec3(cos(a),.25,sin(a)));vF=abs(dot(n,normalize(-m.xyz)));gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vF;void main(){float to=${TO},fl=exp(-max(uT-${t},0.)*3.)*to;float n=texture2D(tN,vec2(q.x*3.,uT*.08)).a,m=texture2D(tN,vec2(q.x*6.,.4-uT*.11)).g;float s=pw(n*.7+m*.5,3.);float i=(.10+s*.55)*pw(vF,1.6)*smoothstep(0.,.15,q.y)*pw(1.-q.y,.6)*${IO};put(c1*(.7+fl)+c2*(s*.5+fl*.5),i*(.55+fl*1.3),.12);}`, { a }), null, 6);
  // 테두리를 따라 도는 초승달 빛줄기
  ribbon(K, many(3, (i) => [i * 2.0944, 0, 0, 0]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.x-uT*2.6+u*1.25;return vec3(cos(a)*${f3(r * 0.95)},.22+.28*sin(u*3.1416),sin(a)*${f3(r * 0.95)});}`, `.20*pw(sin(3.1416*position.x),.8)*${IO}`, { order: 8, rate: 0, a, b: a, frag: `float c=exp(-y*y*26.),g=exp(-y*y*4.)*(1.-y),e=smoothstep(1.,.75,q.x)*smoothstep(0.,.5,q.x);put(c1*1.2+c2*c*1.2,(c+g*.55)*e,.3);` });
  // 터지는 순간: 불꽃 장막이 둘레를 감싸요
  K.add(grid(K.THREE, K.n(64, 36), K.n(5, 3)), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,k=max(uT-${t},0.),g=ez(k*4.);float n=texture2D(tN,vec2(q.x*3.,uT*.3)).a;float R=${f3(r)}*mix(.35,.97,g)*(1.+q.y*.05);vec3 p=vec3(cos(a)*R,.03+q.y*(.7+n*1.5)*${red ? '1.15' : '1.'},sin(a)*R);gl_Position=uT<${t}?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(p,1.);}`, `varying vec2 q;void main(){float k=uT-${t},n=texture2D(tN,vec2(q.x*9.,q.y*.5-uT*.9)).a,m=texture2D(tN,vec2(q.x*18.,q.y*.8-uT*1.5)).g;float d=n*.62+m*.5,h=smoothstep(q.y*.85+.12,q.y*.85+.42,d)*(1.-smoothstep(.75,1.,q.y));float f=(1.-smoothstep(${f3(Math.max(0.3, L - T - 0.7))},${f3(L - T - 0.05)},k))*(.6+.7*exp(-k*4.));put(c0*.8+c1*h*(.8+.5*(1.-q.y))+c2*pw(h*(1.-q.y),3.)*.7,h*f*.8,.45);}`, { a }), null, 7);
  ring(K, r, { t0: T - 0.02, life: 0.55, h: 1.0, w: 1.9, order: 6, from: 0.08, a }); if (!K.low) ring(K, r * 0.85, { t0: T + 0.14, life: 0.6, h: 0.5, w: 1.1, order: 6, from: 0.1, a });
  // 솟는 빛창
  const N = K.n(18, 9); ribbon(K, many(N, (i) => [(i / N) * 6.2832 + R() * 0.16, r * (i % 2 ? 0.9 : 0.52), 1.6 + R() * 2.2, R() * 0.14]).flat(), K.n(8, 5), `vec3 P(float u,vec4 A,float st){float q=clamp((uT-${t}-A.w)/.75,0.,1.);return vec3(cos(A.x)*A.y,.04+u*A.z*ez(min(1.,q*2.4)),sin(A.x)*A.y);}`, `.34*(1.-position.x*.9)*step(${t}+iA.w,uT)*(1.-smoothstep(.1,.75,uT-${t}-iA.w))`, { order: 9, rate: 0, a, b: a, frag: `float g=exp(-y*y*5.)*(1.-y),c=exp(-y*y*70.);put(c1*1.3+c2*c*1.2,(g*.7+c*.8)*(1.-q.x*.8),.15);` });
  Z.push({ k: 'star', p: [0, 0.5, 0], s: [0.8, 2.6], t: T - 0.02, l: 0.28 }, { k: 'glow', p: [0, 0.4, 0], s: [r * 0.5, r * 0.95], t: T - 0.02, l: 0.5 });
  for (let i = 0, n = K.n(18, 9); i < n; i++) { const g = (i / n) * 6.283 + R() * 0.3, s = r * (0.13 + 0.06 * R()); Z.push({ k: 'smoke', p: pol(g, r * 0.12, 0.3), d: pol(g, r * (0.55 + 0.28 * R()), 0.25 + 0.4 * R()), s: [s * 0.5, s], t: T + 0.03 * R(), l: 0.55 + 0.35 * R() }); }
  for (let i = 0, n = K.n(56, 22); i < n; i++) Z.push({ k: 'spark', p: [0, 0.4, 0], d: pol(R() * 6.283, r * (0.45 + 0.5 * R()), 0.6 + 1.8 * R()), s: 0.05, t: T + 0.03 * R(), l: 0.5 + 0.45 * R() });
  for (let i = 0, n = K.n(30, 14); i < n; i++) { const l = 0.7 + 0.5 * R(); Z.push({ k: 'glow', p: pol(R() * 6.283, r * (0.75 + 0.2 * R()), 0.1), d: [0, 1.2 + 1.2 * R(), 0], s: [0.13, 0.03], t: 0.1 + R() * Math.max(0.1, L - 0.4 - l), l }); }
  bills(K, Z, { g: 3, push: 0.4, smoke: sm, order: 11, a, b: a });
}
export const EFFECTS = {
  // ═════ 평타: 틈새 베기 (+Z 부채꼴). dir: 1 / -1 로 번갈아 ═════
  rift_slash: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 2.6, y: 0.95, span: 2.4, dir: 1, life: 0.42, seed: 3 }, JD, IK), { r, y, span, dir, life: L } = K.o, X = [], R = K.rnd;
    arcBlade(K, { r, w: r * 0.4, h: y, span, tilt: 0.7 * dir, dir }); arcBlade(K, { r: r * 0.9, w: r * 0.46, h: y - 0.12, span: span * 0.95, tilt: 0.6 * dir, lag: 0.1, dir, a: IK, order: 6 });
    for (let i = 0; i < K.n(40, 18); i++) { const u = R(), a = (u - 0.5) * span * dir, d = r * (0.72 + 0.14 * R()), s = -Math.sin(a), c = Math.cos(a); X.push({ k: i % 6 ? 'spark' : 'glow', p: [s * d, y + 0.3 * (R() - 0.5), c * d], d: [s * r * 0.12 - c * dir * 0.45, 0.35 * R(), c * r * 0.12 - s * -dir * 0.45], s: i % 6 ? 0.026 : [0.1, 0.03], t: L * 0.45 * u, l: L * (0.3 + 0.24 * R()) }); }
    bills(K, X, { g: 1, push: 0.2 }); return K.end(false);
  },
  // 베인 자리에 벌어지는 차원의 균열. len = 길이, tilt = 기울기, 자리에 남는다
  rift: (THREE, opt) => {
    const K = KT(THREE, opt, { len: 2.8, w: 0.36, y: 1, tilt: 0.28, life: 1.15, seed: 5 }, JD, IK), { len, w, y, tilt, life: L } = K.o, X = [], R = K.rnd, H = len / 2;
    const OP = `${smooth}float op(float u){float k=uP;float a=ss((k-abs(u-.5)*.16)/.13);return a*(1.+.16*exp(-k*9.)*sin(k*70.))*(1.-pw(ss((k-.66)/.34),1.5));}float jg(float u,float s){float x=u*9.+s*3.7,i=floor(x),f=fract(x);return mix(hh(i+s*11.),hh(i+1.+s*11.),f);}`;
    // 틈 세 겹: 바깥 빛, 깨진 테두리, 안쪽 우주
    K.add(grid(THREE, K.n(54, 30), 2, 2), K.mat(`${OP}varying float vU,vV,vS;varying vec2 vQ;void main(){float u=position.x,v=position.y*2.-1.,s=position.z;vU=u;vV=v;vS=s;float e=pw(sin(3.14159*u),.75),W=${f3(w)}*e*(.45+.75*jg(u,v>0.?1.:2.))*op(u)+(s<.5?.30*e*op(u):0.);vec3 a=vec3((u-.5)*${f3(len)},(u-.5)*${f3(tilt * len)}+${f3(y)}+(jg(u,5.)-.5)*.14*e,0.);vec4 m=modelViewMatrix*vec4(a,1.),b=modelViewMatrix*vec4(a+vec3(.05,${f3(tilt * 0.05)},0.),1.);vec2 d=normalize(b.xy-m.xy+1e-5);m.xy+=vec2(-d.y,d.x)*v*W;vQ=m.xy/-m.z*7.+a.xy*.35;gl_Position=projectionMatrix*m;}`,
      `${OP}${VOID}varying float vU,vV,vS;varying vec2 vQ;void main(){float y=abs(vV),k=op(vU);if(k<.01)discard;if(vS<.5){float n=texture2D(tN,vec2(vU*2.,vV*.2+uT*.4)).a;float g=pw(1.-y,1.8);put(c1*(.6+n*.6)+c2*pw(g,4.)*.5,g*(.35+n*.8)*k,.3);return;}float e=smoothstep(.70,1.,y),n=texture2D(tN,vec2(vU*5.,vV*.6)).a;vec3 o=voidc(vQ)*(1.-e*.5)+c1*smoothstep(.45,1.,y)*.7+c2*pw(e,1.5)*(.9+n);put(o,1.,1.);}`), null, 8);
    // 공간이 유리처럼 금이 가고(0~0.16), 조각나서 쏟아진다
    { const S = K.n(17, 11), J = K.n(4, 3), rr = [0.0, 0.2, 0.46, 0.75, 1.05], pt = many(J + 1, (j) => many(S, (i) => { const a = ((i + (j ? (R() - 0.5) * 0.55 : 0)) / S) * 6.28318, d = j ? rr[j] * (0.86 + 0.3 * R()) : 0.04; return [Math.cos(a) * d * H * 1.0, Math.sin(a) * d * 1.0]; })), P = [], Cn = [], Ed = [], Dg = [];
      const tri = (a, b, c, dg) => { const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3], h = R(); [a, b, c].forEach((v, i) => { P.push(v[0], v[1], 0); Cn.push(m[0], m[1], h, Math.hypot(m[0] / H, m[1])); Ed.push(+(i === 0), +(i === 1), +(i === 2)); Dg.push(dg); }); };
      for (let j = 0; j < J; j++) for (let i = 0; i < S; i++) { const n = (i + 1) % S, a = pt[j][i], b = pt[j][n], c = pt[j + 1][i], d = pt[j + 1][n]; if (R() < 0.5) { tri(a, b, d, 1); tri(a, d, c, 2); } else { tri(a, b, c, 0); tri(b, d, c, 1); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('gC', new THREE.Float32BufferAttribute(Cn, 4)); g.setAttribute('gE', new THREE.Float32BufferAttribute(Ed, 3)); g.setAttribute('gD', new THREE.Float32BufferAttribute(Dg, 1));
      K.add(g, K.mat(`attribute vec4 gC;attribute vec3 gE;attribute float gD;varying vec3 vE,vN,vV;varying float vH,vG,vQ,vD;void main(){float h=gC.z,d=gC.w,t0=.15+.07*h+.05*d,k=clamp((uP-t0)/(.62+.16*h),0.,1.);vH=h;vG=smoothstep(d*.9-.12,d*.9+.02,uP*9.);vQ=k;float s=(1.-smoothstep(.72,1.,k))*(1.-.10*step(.001,k));vec3 ax=normalize(vec3(h-.5,fract(h*7.3)-.5,fract(h*13.7)-.5)+.01);mat3 M=rotAx(ax,k*(3.+h*8.)),F=mat3(1.,0.,0.,0.,.64,.77,0.,.77,-.64);
 vec3 l=vec3(position.xy-gC.xy,0.);l.z+=0.;vec3 c=F*vec3(gC.xy,0.);c+=F*vec3(normalize(gC.xy+.001)*(.25+.55*fract(h*5.1)),.35+1.2*fract(h*9.7))*(1.-pw(1.-k,2.2));c.y+=${f3(y)}-k*k*(2.0+h);c.y=max(c.y,.05);vec3 w=c+M*(F*l)*s;w.y+=${f3(tilt * 0.6)}*gC.x*(1.-k);vN=normalMatrix*(M*F[2]);vec4 m=modelViewMatrix*vec4(w,1.);vV=-m.xyz;vE=gE;vD=gD;gl_Position=projectionMatrix*m;}`,
        `varying vec3 vE,vN,vV;varying float vH,vG,vQ,vD;void main(){vec3 n=normalize(vN),v=normalize(vV);float bk=step(.001,vQ);vec3 E=vE+(1.-bk)*vec3(step(vD,.5),step(.5,vD)*step(vD,1.5),step(1.5,vD));float e=min(E.x,min(E.y,E.z)),w=max(fwidth(e),.001);float va=texture2D(tN,vE.xy*.35+vH*4.).a;float ln=(1.-smoothstep(w*.3,w*1.5,e))*smoothstep(.25,.75,va),bv=1.-smoothstep(0.,.16,e);float f=pw(1.-abs(dot(n,v)),2.);vec3 r=reflect(-v,n);float gl=pw(max(dot(r,normalize(vec3(.35,.8,.45+(vH-.5)*.5))),0.),24.),sk=smoothstep(.42,.5,fract(vE.x*1.3+vE.y*.7+vH*3.))*smoothstep(.66,.58,fract(vE.x*1.3+vE.y*.7+vH*3.));float fr=step(.001,vQ);float a=vG*(1.-smoothstep(.8,1.,vQ));float fc=pw(fract(vH*17.3),2.5);put(vec3(.01,.01,.012)+c1*(.25+vH*.5+f+bv*.5)+c2*(ln*.55+gl*1.4+sk*(.10+fc*.5)+fc*.14),(.10+.30*fc+f*.35+gl*.8+sk*(.08+fc*.35)+bv*.20+ln*.6)*a,.85);}`), null, 10); }
    // 틈에서 번져 나가는 실금
    ribbon(K, many(K.n(13, 7), (i) => { const u = 0.1 + 0.8 * ((i + R() * 0.7) / 13); return [R(), (u - 0.5) * len, (i % 2 ? 1 : -1) * (0.35 + 0.5 * R()), 0]; }).flat(), K.n(8, 5), `vec3 P(float u,vec4 A,float st){float g=min(uP*8.,1.);vec3 p=vec3(A.y,A.y*${f3(tilt)}+${f3(y)},0.)+vec3((A.x-.5)*.7,A.z,(hh(A.x)-.5)*.6)*u*g+jit(u,A.x,1.,5.)*.16*u;p.y=max(p.y,.05);return p;}`, `.03*(1.-position.x)*(1.-smoothstep(.45,.8,uP))`, { rate: 0, order: 9, frag: `float c=exp(-y*y*20.),g=exp(-y*y*4.)*(1.-y);put(a1*1.1+a2*c,c+g*.4,.5);` });
    // 깨져 나온 공간 조각
    const ls = many(K.n(14, 8), () => { const a = R() * 6.283, z = 0.04 + 0.05 * R(); return [Math.cos(a), Math.sin(a) * 0.6, H * (0.35 + 0.55 * R()), 1.4 + 2.2 * R(), z, 0.02, L * (0.55 + 0.4 * R()), 0.5 * R()]; });
    debris(K, new THREE.TetrahedronGeometry(1, 0), ls, { base: [0.03, 0.032, 0.038], b2: [0.3, 0.32, 0.36], y, g: 6, spin: 5, gloss: 70, spec: 1.8, start: H * 0.3 });
    floor(K, H, H * 0.55, `float n=texture2D(tN,q*.6).a;float k=smoothstep(0.,.12,uP)*(1.-smoothstep(.6,1.,uP));float cr=smoothstep(.06,.0,abs(n-.5))*smoothstep(1.,.3,r);col=c0*.4+c1*(cr+exp(-r*r*5.)*.35);al=(cr*.8+exp(-r*r*4.)*.35)*k;oc=.7;`);
    for (let i = 0; i < K.n(30, 14); i++) { const u = R() - 0.5; X.push({ k: i % 3 ? 'glow' : 'spark', p: [u * len, u * tilt * len + y, 0], d: [0.3 * (R() - 0.5), 0.6 * (R() - 0.2), 0.5 * (R() - 0.5)], s: i % 3 ? [0.07, 0.02] : 0.024, t: L * 0.55 * R(), l: L * (0.25 + 0.18 * R()) }); }
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.3], l: L * 0.2 }); bills(K, X, { g: 0, push: 0.3 }); return K.end(false);
  },
  cut_hit: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.9, y: 1, life: 0.38, seed: 7 }, JD, IK), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ribbon(K, [0.2, 0.6, 1, 0, 0.7, -0.5, 0.7, 0], K.n(10, 6), `vec3 P(float u,vec4 A,float st){float v=(u-.5)*2.*A.z*min(1.,uP*6.);return vec3(cos(A.y)*v*${f3(r)},${f3(y)}+sin(A.y)*v*${f3(r)},0.);}`, `.10*sin(3.1416*position.x)*(1.-smoothstep(.2,.9,uP))`, { rate: 0, frag: `float c=exp(-y*y*14.),g=exp(-y*y*4.)*(1.-y);put(a1+a2*c*1.3,c+g*.5,.6);` });
    ring(K, r, { life: L * 0.8, h: 0.12, w: 0.35, seg: 40 }); X.push({ k: 'star', p: [0, y, 0], s: [0.4, 0.95], l: L * 0.5 });
    for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), R() - 0.3), s: 0.026, l: L * (0.45 + 0.45 * R()) });
    bills(K, X, { push: 0.8 }); return K.end(false);
  },
  // ═════ 궁극기: 달이 먹색으로 물든다. dark초에 완전히 검어진다 ═════
  dark_moon: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 5, y: 5, z: 2.4, size: 1.8, dark: 1.5, life: 3, seed: 11 }, JD, IK), { r, y, z, size, dark: T, life: L } = K.o, X = [], R = K.rnd;
    const C = `gS=ss(uT/.4)*(1.-ss((uT-${f3(L - 0.35)})/.35));c=vec3(0.,${f3(y)}+.6*(1.-ss(uT/.6)),${f3(z)});`, SH = `float k=ss((uT-.35)/${f3(T - 0.35)});vec2 sc=vec2(2.25,.7)*(1.-k);`, TO = `smoothstep(${f3(T - 0.08)},${f3(T + 0.06)},uT)`;
    // 달무리: 가려질수록 테두리만 타오른다
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${smooth}varying vec2 q;void main(){float gS;vec3 c;${C}q=position.xy*2.3;vec4 m=modelViewMatrix*vec4(c,1.);m.xy+=q*${f3(size)}*gS;gl_Position=projectionMatrix*m;}`, `${smooth}varying vec2 q;void main(){float r=length(q);if(r>2.3||r<.9)discard;${SH}float to=${TO},a=atan(q.y,q.x),l=log(r);float n=texture2D(tN,vec2(a*.4775+uT*.05,l*.9-uT*.16)).a,m=texture2D(tN,vec2(a*1.432-uT*.07,l*.5-uT*.25)).g;float d=(r-1.)/1.3;float g=exp(-d*5.)*(1.-d),ray=(1.-smoothstep(.05,.35+n*.7,d))*pw(m*.6+n*.55,2.);float li=mix(1.-k*.75,1.,to);put(c0*.4+c1*(g*.6+ray*to*1.2)+c2*(exp(-pw(d*22.,2.))*(.3+to*1.5)+pw(ray,3.)*to*.5),(g*.55*li+ray*to*.9+exp(-pw(d*20.,2.))*(.3+to))*smoothstep(-.03,.0,d),.3);}`), null, 8);
    moon(K, size, C, `${SH}float e=length(p-sc);lit=smoothstep(1.0,1.10,e);float to=${TO};float wb=exp(-pw(abs(e-1.05)*13.,2.));ex=c1*wb*.55*(1.-to)*step(.02,k)+c2*pw(1.-f,7.)*to*.9;`);
    // 땅에 드리우는 빛과 그림자
    floor(K, r, r, `float k=smoothstep(.25,1.,(uT-.35)/${f3(T - 0.35)}),to=${TO},io=smoothstep(0.,.35,uT)*(1.-smoothstep(${f3(L - 0.4)},${f3(L)},uT));float n=texture2D(tN,q*.5+uT*.02).r,m=texture2D(tN,q*1.1-uT*.03).a;float e=exp(-pw(abs(r-.975)*80.,2.)),in2=exp(-pw(abs(r-.93)*130.,2.))*.6;float sw=fract(-log(r+.05)*1.1-uT*.35);float rp=exp(-pw(abs(sw-.5)*13.,2.))*to*.35*(1.-r);float sh=smoothstep(1.02-k*1.1,1.2-k*1.1,r+(n-.5)*.22);col=mix(c1*.32*(.5+m*.6),vec3(.002,.002,.003),sh)+c1*(e+in2+rp)*(.6+to*.6)+c2*e*.3;al=(mix(.20*(1.-r),.62*(1.-.35*r)*(.75+n*.4),sh)*step(r,.98)+e+in2*.8+rp)*io;oc=.95;${K.foe ? 'col=mix(col,vec3(2.,.1,.08),e);' : ''}`);
    // 달에서 풀려 내려오는 먹빛 결
    ribbon(K, many(K.n(16, 9), (i) => [R(), i * 0.3927, R(), i % 3 === 0 ? 0 : 1]).flat(), K.n(18, 11), `vec3 P(float u,vec4 A,float st){float k=fract(uT*.32+A.x),x=clamp(k*1.5-.35+u*.35,0.,1.),a=A.y+x*2.2;float d=${f3(size * 0.9)}+(${f3(r * 0.86)}-${f3(size * 0.9)})*x*x;return vec3(cos(a)*d,${f3(y)}*(1.-x)*(1.-x*.3)+.12,sin(a)*d+${f3(z)}*(1.-x));}`, `(iA.w>.5?.13:.035)*smoothstep(.5,1.,uT)*(1.-smoothstep(${f3(L - 0.6)},${f3(L - 0.3)},uT))`, { order: 7, frag: `float n=texture2D(tN,vec2(q.x*1.2+vI*5.,q.y*.3+uT*.3)).a,g=pw(1.-y,1.2);if(vB>.5){float s=smoothstep(.25,.75,n)*g*sin(3.1416*q.x);put(vec3(.002,.002,.003)+c1*pw(1.-abs(y-.55),6.)*.25,s*.8,1.);}else put(c1+c2*exp(-y*y*30.)*.7,exp(-y*y*6.)*g*sin(3.1416*q.x),.4);` });
    for (let i = 0; i < K.n(40, 18); i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.9, l = 0.8 + 0.7 * R(); X.push({ k: 'glow', p: pol(a, d, 0.1), d: [0, 1 + 1.4 * R(), 0], s: [0.06, 0.02], t: 0.3 + R() * (L - 0.6 - l), l }); }
    X.push({ k: 'star', p: [0, y, z - size], s: [1, 2.6], t: T - 0.04, l: 0.35 }); bills(K, X, { g: 0, push: 0.3 });
    rite(K, { r, T, L, y, z, size, a: VI }); return K.end(false, { darkTime: T });
  },
  // 표식: 머리 위 작은 달. 남은 시간만큼 차오른 빛이 줄어든다. 캐릭터 그룹에 붙인다
  moon_mark: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.62, y: 2.55, size: 0.3, life: 5, seed: 13 }, opt?.red ? CR : JD, IK), { r, y, size, life: L } = K.o, IO = `(ss(uT/.22)*(1.+.5*exp(-uT*7.)*sin(uT*28.))*(1.-ss((uT-${f3(L - 0.2)})/.2)))`;
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${smooth}varying vec2 q;void main(){q=position.xy*1.9;vec4 m=modelViewMatrix*vec4(0.,${f3(y)}+.05*sin(uT*2.6),0.,1.);m.xy+=q*${f3(size)}*${IO};m.z+=.3;gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.x,q.y),lf=1.-uT/uL;if(r>1.9)discard;float n=texture2D(tN,q*.33+.2).r,m=texture2D(tN,q*.7).a;float d=1.-smoothstep(.96,1.,r),cs=smoothstep(.0,.07,length(q-vec2(.42,.16))-.86);vec3 mo=mix(vec3(.002,.002,.003),(c1*.5+c2*.5)*(.55+.6*smoothstep(.3,.7,n)+.2*m),cs);float e=exp(-pw(abs(r-1.)*22.,2.));float tr=step(abs(r-1.28),.05),on=step(a/6.28318+.5,lf);float pu=.75+.25*sin(uT*6.);float ry=exp(-abs(q.x)*22.)*smoothstep(1.85,1.35,abs(q.y))*step(1.36,abs(q.y));vec3 o=mo*d+c1*e*1.2+c2*e*.5+(c1*1.1+c2*.5)*tr*on+c1*.12*tr;put(o+(1.-d)*c1*exp(-(r-1.)*4.)*.5+c2*ry*pu,max(max(d,e),max(tr*(.35+.65*on),max((1.-d)*exp(-(r-1.)*4.5)*.4*pu,ry*pu))),mix(.5,1.,max(d,tr)));}`), null, 20);
    floor(K, r, r, `float io=smoothstep(0.,.2,uT)*(1.-smoothstep(uL-.2,uL,uT));float cs=smoothstep(.80,.82,length(q))*step(r,.96)*smoothstep(-.02,.05,length(q-vec2(sin(uT*1.6),cos(uT*1.6))*.22)-.82);col=c1*(cs+.15)+c2*cs*.35;al=(cs*.95+(1.-smoothstep(.3,1.,r))*.3)*io;oc=.6;`);
    return K.end(false);
  },
  /* 표식이 있는 상대를 벤 순간. 상대는 죽지 않는다: 몸이 어긋났다가 다시 붙는다.
     아래 splitBody를 같은 시각에 같이 쓴다. red: true면 하이퍼차지 색, angle = 베는 각도 */
  // 다시 붙는 순간: 고리가 조여 들고 반짝
  sever_join: (THREE, opt) => {
    const red = opt?.red, K = KT(THREE, opt, { r: 1.5, y: 1, angle: 0.5, life: 0.55, seed: 19 }, red ? CR : JD, IK), { r, y, angle: G, life: L } = K.o, X = [], R = K.rnd;
    K.add(grid(THREE, K.n(56, 34), 1), K.mat(`varying vec2 q;void main(){q=position.xy;float a=q.x*6.28318,k=clamp(uP/.6,0.,1.),R=mix(${f3(r * 0.95)},.46,k*k);vec3 p=vec3(cos(a)*R,sin(a)*R*${f3(Math.tan(G))}*0.+cos(a)*R*${f3(Math.tan(G) * 0.8)}+${f3(y)}+(q.y-.5)*.12,sin(a)*R);p.y=max(p.y,.05);gl_Position=k<=0.||k>=1.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(p,1.);}`, `varying vec2 q;void main(){float k=clamp(uP/.6,0.,1.),y=abs(q.y-.5)*2.,n=texture2D(tN,vec2(q.x*4.-uT,.4)).a;put(c1*1.2+c2*exp(-y*y*9.),(1.-y*y)*k*(.4+n),.4);}`), null, 13);
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1.2], t: L * 0.55, l: L * 0.45 });
    for (let i = 0; i < K.n(18, 9); i++) X.push({ k: 'glow', p: pol(R() * 6.283, 0.4, 0.4 + 1.2 * R()), d: [0, 0.5, 0], s: [0.1, 0.03], t: L * (0.5 + 0.1 * R()), l: L * 0.38 });
    bills(K, X, { g: 2, push: 0.9 }); return K.end(false);
  },
  sever: (THREE, opt) => {
    const red = opt?.red, K = KT(THREE, opt, { r: 1.5, y: 1, angle: 0.5, life: 1.05, seed: 17 }, red ? CR : JD, IK), { r, y, angle: G, life: L } = K.o, X = [], R = K.rnd, cx = Math.cos(G), sx = Math.sin(G);
    // 화면을 가르는 칼금: 먹색 두꺼운 획 위에 하얀 선
    K.add(grid(THREE, K.n(40, 24), 2, 2), K.mat(`varying vec2 q;varying float vS;void main(){float u=position.x;q=vec2(u,position.y*2.-1.);vS=position.z;float g=ez(uP*9.),e=pw(sin(3.14159*u),.6);float x=(u-.5)*2.*${f3(r * 1.0)}*(vS<.5?1.:1.0)*g;vec4 m=modelViewMatrix*vec4(${f3(cx)}*x,${f3(y)}+${f3(sx)}*x,0.,1.),b=modelViewMatrix*vec4(${f3(cx)}*(x+.05),${f3(y)}+${f3(sx)}*(x+.05),0.,1.);vec2 d=normalize(b.xy-m.xy);float w=vS<.5?.30*(.6+.6*texture2D(tN,vec2(u*1.7,.3)).a)*(1.-smoothstep(.16,.55,uP)):.085*(1.-smoothstep(.12,.7,uP));m.xy+=vec2(-d.y,d.x)*q.y*w*e;m.z+=.6;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vS;void main(){float y=abs(q.y),n=texture2D(tN,vec2(q.x*2.4,q.y*.4+vS)).a;if(vS<.5){float b=1.-smoothstep(.55+n*.4,.7+n*.4,y);put(vec3(.002,.002,.003)+c1*smoothstep(.45,.9,y)*.7,b*.92,1.);return;}put(c1*.6+c2*1.5,1.-smoothstep(.6,1.,y),.9);}`), null, 15);
    floor(K, r, r, `float s=q.x*${f3(cx)}*0.+q.y*.0;float n=texture2D(tN,q*.7).a,k=smoothstep(0.,.06,uP)*(1.-smoothstep(.6,1.,uP));float w=.035+.05*n;float ln=smoothstep(w,w*.3,abs(q.y+(n-.5)*.08))*smoothstep(1.,.75,abs(q.x));float hf=exp(-pw(abs(r-ez(uP*2.4)*.95)*14.,2.))*(1.-smoothstep(.2,.55,uP));col=vec3(.002,.002,.003)+c1*(ln*1.2+hf)+c2*ln*.7;al=(1.-smoothstep(.2,.9,r))*.6*k+ln*k+hf*.9;oc=.9;`);
    X.push({ k: 'star', p: [0, y, 0], s: [0.7, 1.7], t: 0, l: L * 0.24 });
    for (let i = 0; i < K.n(50, 22); i++) { const v = (R() - 0.5) * 1.6 * r * 0.6, sg = R() < 0.5 ? 1 : -1, q = 0.25 + 0.5 * R(); X.push({ k: 'spark', p: [cx * v, y + sx * v, 0], d: [cx * v * 0.5 - sx * sg * q, sx * v * 0.5 + cx * sg * q, 0.6 * (R() - 0.5)], s: 0.03, t: L * 0.04, l: L * (0.25 + 0.3 * R()) }); }
    bills(K, X, { g: 2, push: 0.9 }); return K.end(false);
  },
  // ═════ 가젯 1: 고요의 말뚝. 검을 꽂으면 소리가 멈춘 공간이 생긴다 ═════
  hush_field: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 2.7, life: 2, plant: 0.22, seed: 19 }, JD, IK), { r, life: L, plant: T } = K.o, X = [], R = K.rnd, IO = `(ez((uT-${f3(T)})*3.4)*step(${f3(T)},uT)*(1.-ss((uT-${f3(L - 0.3)})/.3)))`;
    // 검: 가느다란 외날과 고리 모양 코등이
    const bl = [], ix = [], sec = [[-0.62, 0.0, 0.0], [-0.42, 0.075, 0.022], [0.75, 0.085, 0.028], [0.78, 0.045, 0.04], [1.18, 0.04, 0.036], [1.22, 0.07, 0.06], [1.3, 0.0, 0.0]];
    for (const [yy, w, d] of sec) bl.push(-w, yy, 0, 0, yy, d, w, yy, 0, 0, yy, -d); for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < 4; i++) { const a = j * 4 + i, b = j * 4 + (i + 1) % 4; ix.push(a, b, a + 4, b, b + 4, a + 4); }
    const N = 14, b0 = bl.length / 3; for (let i = 0; i <= N; i++) { const a = (i / N) * 5.2 + 0.55; for (const q of [0.17, 0.235]) bl.push(Math.sin(a) * q, 0.78 + Math.cos(a) * q, 0.0); } for (let i = 0; i < N; i++) { const a = b0 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bl, 3)); g.setIndex(ix); { const f = g.toNonIndexed(); g.dispose(); g = f; } g.computeVertexNormals();
    K.add(g, K.mat(`${smooth}varying vec3 vN,vV,vO;void main(){vO=position;float k=clamp(uT/${f3(T)},0.,1.),u=max(uT-${f3(T)},0.);vec3 p=rotAx(vec3(0.,0.,1.),.10+.09*exp(-u*9.)*sin(u*55.)*step(.001,u))*rotAx(vec3(0.,1.,0.),.35)*(position*1.35);p.y+=.42+(1.-k*k)*2.6;p.z+=.7;p*=vec3(1.);float s=1.-ss((uT-${f3(L - 0.25)})/.22);vN=normalMatrix*normal;vec4 m=modelViewMatrix*vec4(mix(vec3(0.,.4,.7),p,s),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){float n=texture2D(tN,vO.xy*1.3).a,b=step(vO.y,.76)*step(abs(vO.x),.09);vec3 c=shade(vN,vV,mix(vec3(.018,.019,.023),vec3(.30,.32,.36),b)*(.7+n*.5),60.,1.7);float rn=b*smoothstep(.02,.0,abs(vO.x+(n-.5)*.03))*smoothstep(-.6,-.3,vO.y);gl_FragColor=vec4(tm(c+(c1+c2*.5)*rn*(.6+.4*sin(uT*5.-vO.y*6.))+c1*(1.-b)*step(.12,abs(vO.x))*.35),1.);}`, { solid: true }), null, 6);
    // 바닥: 번지던 소리 물결이 그대로 얼어붙는다
    floor(K, r, r, `${''}float io=smoothstep(${f3(T)},${f3(T + 0.08)},uT)*(1.-smoothstep(${f3(L - 0.3)},${f3(L)},uT)),R=ez((uT-${f3(T)})*3.4);if(r>R)discard;vec2 c=q-vec2(0.,${f3(0.7 / r)});float d=length(c),n=texture2D(tN,q*.55).r,m=texture2D(tN,q*1.2).a;float fz=1.-exp(-max(uT-${f3(T)},0.)*4.5);float wv=sin((d+(n-.5)*.05)*46.-fz*9.),w1=smoothstep(.72,1.,wv)*(.25+.75*m)*smoothstep(1.,.2,d);float e=exp(-pw(abs(r-.975)*60.,2.)),nt=step(.42,abs(fract(a*6.3662)-.5))*step(.88,r)*step(r,.95);col=vec3(.002,.002,.003)+c1*(w1*.55+nt*.7+exp(-d*d*50.)*.8)+(c1+c2*.35)*e;al=(.70*(1.-.35*r)+w1*.4+nt*.6+e)*io;oc=.95;${K.foe ? 'col=mix(col,vec3(2.,.1,.08),e);' : ''}`);
    // 얇은 막
    K.add(new THREE.SphereGeometry(1, K.n(40, 26), K.n(10, 7), 0, Math.PI * 2, 0, Math.PI / 2), K.mat(`${smooth}varying vec3 vN,vV,vO;void main(){vO=position;vN=normalMatrix*(position/vec3(1.,.62,1.));vec4 m=modelViewMatrix*vec4(position*vec3(1.,.62,1.)*${f3(r * 0.985)}*max(${IO},.001)+vec3(0.,.03,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `${smooth}varying vec3 vN,vV,vO;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(atan(vO.x,vO.z)*.4775,vO.y*1.3)).a;float ln=smoothstep(.93,1.,sin(vO.y*34.))*.22*(1.-vO.y);put(c0+c1*(pw(f,3.)*1.1+ln)+c2*pw(f,9.)*.8,(pw(f,2.6)*.6+ln+exp(-vO.y*14.)*.22*n)*${IO},.35);}`, { side: THREE.FrontSide }), null, 14);
    ring(K, r, { t0: T, life: 0.45, h: 0.25, w: 0.5 });
    // 허공에 멈춰 선 먼지: 튀어 오르다가 그대로 정지
    K.add(new THREE.OctahedronGeometry(1, 0), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;void main(){float t=max(uT-${f3(T)},0.),k=1.-exp(-t*7.),en=ss((uT-${f3(L - 0.3)})/.3);vec3 c=vec3(cos(iA.x)*iA.y*(.35+.65*k),iA.z*k*(1.-en*en),sin(iA.x)*iA.y*(.35+.65*k));mat3 M=rotAx(normalize(vec3(iA.w-.5,1.,.3)),iA.x*3.+k*4.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*position*vec3(.7,1.5,.7)*(.025+.035*iA.w)*step(.001,t)*(1.-en),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;void main(){gl_FragColor=vec4(tm(shade(vN,vV,vec3(.22,.23,.26),60.,1.6)+c1*.25),1.);}`, { solid: true }), { iA: many(K.n(48, 22), () => [R() * 6.283, r * (0.2 + 0.66 * R()), 0.2 + 1.1 * R(), R()]).flat() }, 5);
    return K.end(false, { plantTime: T });
  },
  // 멈춘 상대: 몸 둘레의 소리 고리가 얼어 있다. life = 기절 시간
  hush_stun: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.75, y: 1, life: 1.2, seed: 23 }, JD, IK), { r, y, life: L } = K.o, IO = `(ss(uP*8.)*(1.-ss((uP-.86)/.14)))`;
    K.add(grid(THREE, K.n(72, 42), 1, 3), K.mat(`${smooth}varying vec3 q;void main(){q=position;float s=q.z,a=q.x*6.28318,am=.10*(1.-.88*ss(uP*4.)),h=sin(a*(9.+s*2.)+s*2.)*(am+.035)+(s-1.)*.42,R=${f3(r)}*(.78+.2*sin(1.57*(1.-abs(s-1.)*.6)))*mix(1.5,1.,ss(uP*8.));vec4 m=modelViewMatrix*vec4(cos(a)*R,${f3(y)}+h+(q.y-.5)*.055,sin(a)*R,1.);gl_Position=projectionMatrix*m;}`, `${smooth}varying vec3 q;void main(){float y=abs(q.y-.5)*2.,c=1.-smoothstep(.5,1.,y),gl=exp(-pw(abs(fract(q.x-uT*.25+q.z*.33)-.5)*9.,2.));put(c1*(.75+gl)+c2*c*(.25+gl*.8),c*(.55+gl*.45)*${IO},.55);}`), null, 9);
    floor(K, r, r, `float k=smoothstep(0.,.1,uP)*(1.-smoothstep(.86,1.,uP)),lf=1.-uP;float e=exp(-pw(abs(r-.95)*30.,2.)),g=step(.78,r)*step(r,.88)*step(a/6.28318+.5,lf);col=vec3(.002,.002,.003)+c1*(e+g)+c2*g*.4;al=((1.-smoothstep(.5,.95,r))*.65+e*.8+g)*k;oc=.9;`);
    return K.end(false);
  },
  // ═════ 가젯 2: 묵우. 하늘에서 먹빛 기운이 쏟아진다 ═════
  ink_fall: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 2.5, h: 6, life: 1.9, warn: 0.35, seed: 29 }, JD, IK), { r, h: HH, life: L, warn: T } = K.o, X = [], R = K.rnd, EN = f3(L - 0.45);
    // 쏟아지는 굵은 줄기: 위는 가늘고 아래로 갈수록 두껍다
    const st = many(K.n(20, 11), (i) => { const d = Math.sqrt((i + 0.5) / 20) * r * 0.84, a = i * 2.39996; return [a, d, R(), 0.10 + 0.13 * R()]; }).flat();
    K.add(grid(THREE, K.n(7, 5), K.n(8, 6)), K.mat(`attribute vec4 iA;varying vec2 q;varying float vI,vE;varying vec3 vN,vV;void main(){float t0=${f3(T)}+iA.z*.30,hd=clamp((uT-t0)/.17,0.,1.),tl=clamp((uT-${EN}+.12-iA.z*.12)/.3,0.,1.);q=position.xy;vI=iA.z;float yb=mix(${f3(HH)},.03,hd*hd),yt=mix(${f3(HH)},.03,tl*tl),y=mix(yb,yt,position.y);vE=step(.001,hd)*(1.-step(.999,tl));float a=position.x*6.28318;float n=texture2D(tN,vec2(position.x*1.+iA.z*3.,y*.16+uT*1.5)).a;float R=iA.w*(.65+.8*n)*(1.+1.3*exp(-y*3.2)*hd)*smoothstep(0.,.10,1.-position.y+.02);vec3 d=vec3(cos(a),0.,sin(a));vec3 p=vec3(cos(iA.x)*iA.y,y,sin(iA.x)*iA.y)+d*R+vec3(.12*sin(y*1.3+uT*5.+iA.z*9.),0.,0.)*smoothstep(0.,2.,y);vN=normalMatrix*d;vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=vE<.5?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      `varying vec2 q;varying float vI,vE;varying vec3 vN,vV;void main(){float f=abs(dot(normalize(vN),normalize(vV))),n=texture2D(tN,vec2(q.x*2.+vI*3.,q.y*1.1+uT*2.1)).a,m=texture2D(tN,vec2(q.x*4.+vI,q.y*2.2+uT*3.3)).g;float st=smoothstep(.55,.85,n*.6+m*.5),rim=pw(1.-f,1.8);float vn=smoothstep(.035,.0,abs(n-.5))*smoothstep(.4,.8,m);put(vec3(.002,.002,.003)+d1*(.03*n+pw(st,3.)*.10)+c1*(pw(rim,2.5)*.55+vn*.35)+c2*pw(st,7.)*.25,smoothstep(.0,.3,f)*.96,1.);}`), { iA: st }, 9);
    floor(K, r, r, `float w=smoothstep(0.,.12,uT)*(1.-smoothstep(${f3(T + 0.1)},${f3(T + 0.3)},uT)),k=smoothstep(${f3(T + 0.1)},${f3(T + 0.45)},uT)*(1.-smoothstep(${f3(L - 0.35)},${f3(L)},uT));float n=texture2D(tN,q*.5+vec2(uT*.05,0.)).r,m=texture2D(tN,q*1.1-uT*.09+n*.3).a;float bl=1.-smoothstep(.80,.93,r+(n-.5)*.22);float rp=0.;for(int i=0;i<5;i++){float j=float(i);vec2 c=vec2(cos(j*2.4),sin(j*2.4))*sqrt((j+.5)/5.)*.68;float ph=fract(uT*1.7+j*.37);rp+=exp(-pw(abs(length(q-c)-ph*.30)*48.,2.))*(1.-ph);}float hl=smoothstep(.66,.86,m)*.5;float e=exp(-pw(abs(r-.975)*60.,2.)),wr=exp(-pw(abs(r-clamp(uT/${f3(T)},0.,1.)*.97)*30.,2.));col=vec3(.002,.002,.003)+d1*n*.5+c1*(hl+rp*.9)+c2*pw(hl*2.,4.)*.25+(c1+c2*.3)*e+c1*wr*w;al=max(bl*k*.94,max(w*(.35*step(r,.98)+wr*.8),e*max(w,k)));oc=.97;${K.foe ? 'col=mix(col,vec3(2.,.1,.08),e);' : ''}`);
    ring(K, r, { t0: T + 0.17, life: 0.55, h: 0.55, w: 0.6 });
    // 하늘의 먹구름 소용돌이
    K.add(new THREE.CircleGeometry(1, 36), K.mat(`varying vec2 q;void main(){q=position.xy;float s=ez(uT*3.)*(1.-smoothstep(${EN},${f3(L)},uT)*.6);gl_Position=projectionMatrix*modelViewMatrix*vec4(q.x*${f3(r * 0.95)}*s,${f3(HH)}+.25*sin(length(q)*6.),q.y*${f3(r * 0.95)}*s,1.);}`, `varying vec2 q;void main(){float r=length(q),a=atan(q.y,q.x),l=log(r+.06);float n=texture2D(tN,vec2(a*.4775+l*.7-uT*.35,l*.5+uT*.3)).a,m=texture2D(tN,vec2(a*.955+l*1.2-uT*.6,l*.8+uT*.5)).g;float s=smoothstep(.35,.8,n*.6+m*.5),k=smoothstep(0.,.25,uT)*(1.-smoothstep(${EN},${f3(L)},uT));put(vec3(.002,.002,.003)+d1*s*.6+c1*pw(s,3.)*.5*(1.-r),(1.-smoothstep(.45,1.,r+(n-.5)*.4))*k*.62,1.);}`), null, 8);
    for (let i = 0; i < K.n(16, 8); i++) { const a = R() * 6.283, d = r * 0.75 * Math.sqrt(R()); X.push({ k: 'smoke', p: pol(a, d, 0.15), d: pol(a, r * 0.12, 0.5 * R()), s: [0.15, 0.42], t: T + 0.17 + R() * (L - T - 1), l: 0.7 + 0.15 * R() }); }
    for (let i = 0; i < K.n(56, 24); i++) { const a = R() * 6.283, d = r * 0.8 * Math.sqrt(R()), b = R() * 6.283; X.push({ k: 'spark', p: pol(a, d, 0.1), d: [Math.cos(b) * 0.35, 0.5 + 0.9 * R(), Math.sin(b) * 0.35], s: 0.028, t: T + 0.17 + R() * (L - T - 0.8), l: 0.35 + 0.2 * R(), b: i % 3 ? 0 : 1 }); }
    bills(K, X, { g: 6, push: 0.4, smoke: [0.012, 0.012, 0.015] }); return K.end(false);
  },
  // 느려진 상태: 발에 들러붙은 먹. 캐릭터 그룹에 붙인다
  ink_slow: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.8, life: 3, seed: 31 }, JD, IK), { r, life: L } = K.o, X = [], R = K.rnd, IO = `(smoothstep(0.,.25,uT)*(1.-smoothstep(uL-.3,uL,uT)))`;
    floor(K, r, r, `float n=texture2D(tN,q*.5+uT*.04).r,m=texture2D(tN,q*1.-uT*.06).a,ar=step(a/6.28318+.5,1.-uT/uL);float b=1.-smoothstep(.6,.76,r+(n-.5)*.35),g=step(.88,r)*step(r,.95);col=vec3(.002,.002,.003)+d1*n*.6+c1*(smoothstep(.62,.85,m)*.5+g*ar);al=max(b*.92,g*(ar*.9+.15))*${IO};oc=.95;`);
    // 발목을 붙드는 먹 줄기
    ribbon(K, many(K.n(9, 6), (i) => [R(), i * 0.698, 0.45 + 0.5 * R(), 1]).flat(), K.n(10, 6), `vec3 P(float u,vec4 A,float st){float a=A.y+u*1.1+.25*sin(uT*2.2+A.x*9.);float d=mix(${f3(r * 0.72)},.38,smoothstep(0.,.8,u));return vec3(cos(a)*d,.03+u*A.z*(.85+.15*sin(uT*3.+A.x*20.)),sin(a)*d);}`, `.13*(1.-.8*position.x)*${IO}`, { order: 7, frag: `float n=texture2D(tN,vec2(q.x*.9-uT*.4,vI)).a;put(vec3(.002,.002,.003)+d1*.35*n+c1*smoothstep(.5,.95,y)*.45,(1.-smoothstep(.85,1.,y))*.95,1.);` });
    for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: pol(a, 0.4, 0.5 + 0.7 * R()), d: [0, -0.4, 0], s: 0.024, t: R(), l: 0.4 + 0.2 * R() }); }
    const fl = bills(K, X, { loop: 1, g: 2, push: 0.2 }), e = K.end(false), up = e.update; e.update = (t, d) => { fl.visible = t < L - 0.3; return up(t, d); }; return e;
  },
  // ═════ 하이퍼차지 궁극기: 붉은 달이 떠서 반으로 갈라진다. cut초에 갈라진다 ═════
  // 붉은 달의 사슬: 땅에서 네 가닥이 튀어나와 몸을 감아요. 끝나면 끊어져 흩어져요
  moon_chain: (THREE, opt) => {
    const K = KT(THREE, opt, { life: 1.15, seed: 43 }, CR, IK), { life: L } = K.o, X = [], R = K.rnd, M = [], n = K.n(11, 8), w = K.n(15, 11);
    for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) M.push(0, c * 1.5708 + 0.6, (i + 0.5) / n, i % 2);
    for (let h = 0; h < 2; h++) for (let i = 0; i < w; i++) M.push(1 + h, (i / w) * 6.2832, i / w, i % 2);
    K.add(new THREE.TorusGeometry(1, 0.34, K.n(8, 6), K.n(14, 10)), K.mat(`${smooth}attribute vec4 iA;varying vec3 vN,vV;varying float vH;void main(){float k=ss(uT/.16),off=ss((uT-${f3(L - 0.2)})/.2),sh=exp(-uT*7.)*sin(uT*60.)*.05;vec3 p,d;float show=1.;
if(iA.x<.5){vec3 A=vec3(cos(iA.y)*1.35,.02,sin(iA.y)*1.35),B=vec3(cos(iA.y+.5)*.40,.85,sin(iA.y+.5)*.40);p=mix(A,B,iA.z);p.y-=sin(iA.z*3.1416)*.10*(1.-k*.6);d=normalize(B-A);show=smoothstep(iA.z-.1,iA.z,k*1.1);}
else{float s=iA.x<1.5?1.:-1.,a=iA.y+s*(1.-k)*3.;p=vec3(cos(a)*.50,.80+(iA.x-1.5)*.34+s*sin(a)*.20,sin(a)*.50);d=normalize(vec3(-sin(a),s*cos(a)*.40,cos(a)));show=smoothstep(iA.z*.7,iA.z*.7+.2,k);}
p.y+=sh;p+=vec3(p.x,.35,p.z)*off*.7;vec3 u=normalize(cross(d,vec3(.13,1.,.07))),v=cross(d,u);if(iA.w>.5){vec3 t=u;u=v;v=-t;}
float S=show*(1.-off);vec3 q=position;vec3 l=(d*q.x*.135+u*q.y*.090+v*q.z*.10)*S;vec3 nn=normalize(d*normal.x*.6+u*normal.y+v*normal.z);vN=normalMatrix*nn;vH=exp(-uT*4.)+.35*pw(.5+.5*sin(uT*9.-iA.z*9.),4.)+off;vec4 m=modelViewMatrix*vec4(p+l,1.);vV=-m.xyz;gl_Position=S<.01?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      `varying vec3 vN,vV;varying float vH;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));put(shade(vN,vV,vec3(.085,.075,.095),24.,1.3)+c1*(vH*.55+pw(f,2.5)*.55)+c2*vH*vH*.35,1.,1.);}`, { side: THREE.FrontSide }), { iA: M }, 9);
    floor(K, 1.5, 1.5, `float k=ss(uT/.2)*(1.-ss((uT-${f3(L - 0.2)})/.2)),e=exp(-pw(abs(r-.90)*34.,2.)),g=exp(-abs(r-.90)*9.),h=0.;for(int i=0;i<4;i++){float A=float(i)*1.5708+.6;h+=exp(-dot(q-vec2(cos(A),sin(A))*.9,q-vec2(cos(A),sin(A))*.9)*70.);}col=c1*(e+g*.35+h)+c2*(h*.7+e*.2);al=((1.-smoothstep(.3,.95,r))*.35+e+g*.4+h)*k;oc=.6;`.replace(/ss\(/g, 'ez('), { y: 0.05 });
    for (let c = 0; c < 4; c++) { const A = c * 1.5708 + 0.6; X.push({ k: 'star', p: pol(A, 1.35, 0.1), s: [0.25, 0.6], t: 0, l: 0.22 }); for (let i = 0; i < K.n(5, 3); i++) X.push({ k: 'spark', p: pol(A, 1.35, 0.05), d: pol(A + (R() - 0.5) * 2, 0.35 + 0.4 * R(), 0.7 + 0.6 * R()), s: 0.03, t: 0, l: 0.35 + 0.2 * R() }); }
    for (let i = 0; i < K.n(16, 8); i++) X.push({ k: 'spark', p: [0, 0.8, 0], d: pol(R() * 6.283, 0.7 + 0.5 * R(), 0.3 + 0.7 * R()), s: 0.035, t: L - 0.22, l: 0.21 });
    bills(K, X, { g: 3, push: 0.3, order: 12 }); return K.end(false);
  },
  red_moon: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 6, y: 5, z: 2.4, size: 2, cut: 1.1, life: 2.6, seed: 37 }, CR, IK), { r, y, z, size, cut: T, life: L } = K.o, X = [], R = K.rnd, G = 0.5;
    const C = `gS=ss(uT/.45);c=vec3(0.,${f3(y)}+.8*(1.-ss(uT/.7)),${f3(z)});`, u = `max(uT-${f3(T)},0.)`;
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${smooth}varying vec2 q;void main(){float gS;vec3 c;${C}q=position.xy*2.2;vec4 m=modelViewMatrix*vec4(c,1.);m.xy+=q*${f3(size)}*gS;m.z-=${f3(size * 0.5)};gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float r=length(q);if(r>2.2)discard;float a=atan(q.y,q.x),l=log(r+.1),n=texture2D(tN,vec2(a*.4775+uT*.06,l*.8-uT*.2)).a,m=texture2D(tN,vec2(a*1.432-uT*.1,l*.5-uT*.32)).g;float d=max(r-.95,0.)/1.25,k=${u};float g=exp(-d*4.)*(1.-d),ray=(1.-smoothstep(.1,.4+n*.6,d))*pw(m*.6+n*.55,2.);float f=smoothstep(0.,.4,uT)*(1.-smoothstep(.1,.9,k));put(c0*.6+c1*(g*.55+ray*.6)+c2*pw(ray,4.)*.2,(g*.55+ray*.6)*f,.35);}`), null, 7);
    // 달 반쪽 둘: 겉은 붉은 표면, 갈라진 안쪽은 달궈진 빛
    K.add(new THREE.SphereGeometry(1, K.n(34, 24), K.n(20, 13)), K.mat(`${smooth}attribute vec4 iA;varying vec3 vO,vN,vQ;varying float vS;void main(){float gS;vec3 c;${C}float k=${u},g=ez(k*2.6)*.22+k*k*.55,s=iA.x;vS=s;vO=rotAx(vec3(0.,1.,0.),${f3(T * 0.12)}+.0*uT)*position;vQ=position;vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),Z=cross(X,Y);vec3 N=normalize(X*${f3(-Math.sin(G))}+Y*${f3(Math.cos(G))}),A=normalize(X*${f3(Math.cos(G))}+Y*${f3(Math.sin(G))});mat3 M=rotAx(A,-s*min(k*.9,.75));vec3 w=X*position.x+Y*position.y+Z*position.z;vec3 p=c+(M*w)*${f3(size)}*gS+(N*g+A*g*.35)*s*${f3(size)}-vec3(0.,k*k*1.1,0.);vN=normalize(mat3(viewMatrix)*(M*w));gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(p,1.));}`,
      `${CRATER}varying vec3 vO,vN,vQ;varying float vS;void main(){float s=dot(vQ.xy,vec2(${f3(-Math.sin(G))},${f3(Math.cos(G))})),k=${u};float n=texture2D(tN,vQ.xy*.5).a;s+=(n-.5)*.05;if(s*vS<0.)discard;vec3 o=normalize(vO);float f=abs(vN.z),ma=texture2D(tN,o.xy*.38+o.z*.3).r*.6+texture2D(tN,o.zy*.8+.3).a*.4,m=texture2D(tN,o.xy*1.3+o.z).g;float er=smoothstep(.45,1.35,k)*1.25,dn=n*.55+m*.5;float al=smoothstep(er-.02,er+.05,dn+.05),bu=smoothstep(er+.22,er+.04,dn+.05)*step(.01,er);
 if(!gl_FrontFacing){float r=length(vQ.xy-vec2(${f3(-Math.sin(G))},${f3(Math.cos(G))})*s);put(mix(vec3(.55,.02,.012),c1*1.15,smoothstep(.95,.35,r+(m-.5)*.5))+c2*pw(smoothstep(.6,.0,r+(n-.5)*.3),2.)*.45,al,1.);return;}
 float h=crt(o),hx=crt(normalize(o+vec3(.035,.05,0.)));vec3 sf=(c1*.42+c2*.06)*(.30+.85*smoothstep(.3,.68,ma)+.15*m)*clamp(.72+(h-hx)*1.9,.2,1.6)*(.45+.55*pw(f,.5));float ck=smoothstep(.05,.0,abs(m-.5))*smoothstep(.5,.0,abs(s))*smoothstep(0.,.15,k);float ed=exp(-abs(s)*26.)*smoothstep(0.,.03,k);float pre=exp(-abs(s)*50.)*smoothstep(${f3(T - 0.14)},${f3(T)},uT);put(sf+c1*(ck*.9+bu)+c2*(ed*1.2+pre*1.3+bu*bu*.4)+c1*pw(1.-f,3.)*.7,al,1.);}`), { iA: [1, 0, 0, 0, -1, 0, 0, 0] }, 9);
    // 하늘을 가르는 한 획
    K.add(grid(THREE, K.n(36, 22), 2), K.mat(`varying vec2 q;void main(){float u=position.x;q=vec2(u,position.y*2.-1.);float k=(uT-${f3(T - 0.07)}),g=ez(k*11.);vec4 m=modelViewMatrix*vec4(0.,${f3(y)},${f3(z)},1.);float x=(u*g-.5)*2.*${f3(size * 2.1)};m.xy+=vec2(${f3(Math.cos(G))},${f3(Math.sin(G))})*x+vec2(${f3(-Math.sin(G))},${f3(Math.cos(G))})*q.y*.20*pw(sin(3.14159*u),.7)*(1.-smoothstep(.08,.55,k));m.z+=${f3(size * 1.1)};gl_Position=k<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, `varying vec2 q;void main(){float y=abs(q.y),c=1.-smoothstep(.15,.45,y);put(c1*1.2+c2*c*1.5,max(c,pw(1.-y,2.)*.8),.6);}`), null, 16);
    floor(K, r, r, `float k=${u},io=smoothstep(0.,.35,uT)*(1.-smoothstep(${f3(L - 0.4)},${f3(L)},uT));float n=texture2D(tN,q*.5+uT*.02).r,m=texture2D(tN,q*1.1).a;float e=exp(-pw(abs(r-.98)*90.,2.));float s=dot(q,vec2(${f3(-Math.sin(G))},${f3(Math.cos(G))}))+(n-.5)*.05,al_=abs(dot(q,vec2(${f3(Math.cos(G))},${f3(Math.sin(G))})));float op=.05*ez(k*5.)*smoothstep(1.,.6,al_)*step(.001,k)*step(al_,ez(k*6.))*(1.-smoothstep(.7,1.4,k));float ck=1.-smoothstep(op*.8,op+.004,abs(s)),gw=exp(-abs(s)*16.)*step(.0001,op)*(1.-smoothstep(.2,1.2,k));float wv=exp(-pw(abs(abs(s)-k*1.3)*16.,2.))*step(.001,k)*(1.-smoothstep(.2,.8,k));col=c0*.30*(.6+m*.6)+c1*(e+gw*.8+wv*.7)+c2*e*.25+(c1*.8+c2*.35)*ck*step(.0001,op);al=(.42*(1.-.4*r)*(.7+n*.5)*step(r,.985)+e+gw*.6+wv*.7+ck*step(.0001,op))*io;oc=.9;`);
    const sg = [1, -1], nx = -Math.sin(G), ny = Math.cos(G);
    for (let i = 0; i < K.n(54, 24); i++) { const v = (R() - 0.5) * 2 * size * 0.9, q = sg[i % 2] * (0.6 + 1.3 * R()); X.push({ k: i % 4 ? 'spark' : 'glow', p: [Math.cos(G) * -v, y + Math.sin(G) * v, z - size * 0.6], d: [-nx * q, ny * q, -0.8 * R()], s: i % 4 ? 0.045 : [0.16, 0.05], t: T, l: 0.5 + 0.6 * R() }); }
    for (let i = 0; i < K.n(26, 12); i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.88, l = 0.8 + 0.5 * R(); X.push({ k: 'glow', p: pol(a, d, 0.1), d: [0, 1.2 + R(), 0], s: [0.07, 0.02], t: 0.2 + R() * (L - 0.5 - l), l }); }
    X.push({ k: 'star', p: [0, y, z - size], s: [1.6, 3.6], t: T - 0.03, l: 0.32 }); bills(K, X, { g: 4, push: 0.3, order: 15 }); rite(K, { r, T, L, y, z, size, a: RV, red: 1 }); return K.end(false, { cutTime: T });
  },
  // 탄창이 반으로 잘리는 표시. slots = 탄창 칸 수, from = 지금 탄 수
  ammo_cut: (THREE, opt) => {
    const K = KT(THREE, opt, { y: 2.35, w: 0.78, slots: 3, from: 3, red: true, life: 1, seed: 41 }, CR, IK), { y, w, slots: S, from: F, life: L } = K.o, X = [], R = K.rnd;
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,${f3(y)},0.,1.);m.xy+=q*vec2(${f3(w)},.24)+vec2(sin(uT*90.)*.03*exp(-uT*9.),0.);m.z+=.4;gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float io=smoothstep(0.,.05,uP)*(1.-smoothstep(.85,1.,uP)),S=${f3(S)};float x=(q.x*.5+.5)*S,f=fract(x);float bx=step(.05,f)*step(f,.95)*step(abs(q.y),.42),in_=step(.09,f)*step(f,.91)*step(abs(q.y),.30);float full=${f3(F)},hf=full*.5,cut=smoothstep(.16,.42,uP);float on=step(x,hf),lost=step(x,full)*(1.-on);vec3 o=vec3(.01,.01,.012);float fl=exp(-uP*14.);o=mix(o,vec3(1.5,.16,.05)+c2*fl,in_*on);float dp=q.y+.30-(1.-cut)*.6;o=mix(o,c2*(.8*(1.-cut)),in_*lost*step(dp,0.));float ln=exp(-pw(abs(x-hf-q.y*.10)*20./S*3.,2.))*(1.-smoothstep(.25,.6,uP));put(o*bx+c1*ln+c2*ln*1.2,max(bx,ln*step(abs(q.y),.95))*io,.95);}`), null, 21);
    const hx = (F / 2 / S - 0.5) * 2 * w; X.push({ k: 'star', p: [hx, y, 0], s: [0.3, 0.75], l: L * 0.28 }); for (let i = 0; i < K.n(20, 10); i++) X.push({ k: 'spark', p: [hx + R() * w * 0.5, y, 0], d: [0.3 * R(), 0.4 * (R() - 0.2), 0.3 * (R() - 0.5)], s: 0.022, t: L * 0.12, l: L * (0.3 + 0.3 * R()) });
    bills(K, X, { g: 5, push: 0.6, order: 22 }); return K.end(false);
  },
};
/* 상대 모델이 진짜로 갈라졌다 붙는 연출. 모델 파일은 건드리지 않고, 끝나면 원래대로 돌아온다 (뼈대가 있는 모델도 가능)
   const cut = splitBody(THREE, 상대모델, { red }); 매 프레임 if (!cut.update(t)) cut.dispose();
   y = 잘리는 높이, angle = 각도(sever와 같게), gap = 벌어지는 거리, stay = 다시 붙지 않아요(이야기 애니메이션) */
export function splitBody(THREE, model, { life = 1.05, y = 1, angle = 0.5, gap = 0.3, red = false, stay = false, hold = 0 } = {}) {
  const u = { sC: { value: new THREE.Vector3() }, sN: { value: new THREE.Vector3() }, sD: { value: new THREE.Vector3() }, sG: { value: 0 }, sE: { value: 1 }, sK: { value: red ? new THREE.Vector3(1, 0.26, 0.16) : new THREE.Vector3(0.72, 0.74, 0.8) } };
  const src = [], made = [], mats = []; let dead = false; model.updateWorldMatrix(true, true); model.traverse((m) => { if (m.isMesh && m.visible && !m.isInstancedMesh) src.push(m); });
  for (const m of src) for (const sg of [1, -1]) {
    const cp = (o) => { const c = o.clone(), was = o.onBeforeCompile, key = o.customProgramCacheKey(); c.side = THREE.DoubleSide; c.onBeforeRender = o.onBeforeRender; c.onBeforeCompile = (s, r) => { was.call(o, s, r);
      Object.assign(s.uniforms, u, { sS: { value: sg } });
      s.vertexShader = 'uniform vec3 sC,sN,sD;uniform float sG,sS;varying float vCut;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{vec3 cw=(viewMatrix*vec4(sC,1.)).xyz;vCut=dot(mvPosition.xyz-cw,mat3(viewMatrix)*sN);mvPosition.xyz+=mat3(viewMatrix)*(sN*.55+sD)*sG*sS;gl_Position=projectionMatrix*mvPosition;}');
      s.fragmentShader = 'uniform float sS,sE;uniform vec3 sK;varying float vCut;\n' + s.fragmentShader.replace(/}\s*$/, 'if(vCut*sS<0.)discard;float ce=exp(-abs(vCut)*24.)*sE;gl_FragColor.rgb=mix(gl_FragColor.rgb,sK,clamp(ce*1.3,0.,1.))+vec3(.5)*ce*ce;if(!gl_FrontFacing)gl_FragColor.rgb=mix(sK,vec3(1.),.35);}');
    }; c.customProgramCacheKey = () => 'split' + sg + key; mats.push(c); return c; };
    const mt = Array.isArray(m.material) ? m.material.map(cp) : cp(m.material), c = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, mt) : new THREE.Mesh(m.geometry, mt);
    if (m.isSkinnedMesh) { c.bindMode = m.bindMode; c.bind(m.skeleton, m.bindMatrix); } if (m.morphTargetInfluences) { c.morphTargetInfluences = m.morphTargetInfluences; c.morphTargetDictionary = m.morphTargetDictionary; }
    c.matrixAutoUpdate = false; c.matrix.copy(m.matrix); c.frustumCulled = false; c.castShadow = m.castShadow; m.parent.add(c); made.push([c, m]);
  }
  const show = (v) => src.forEach((m) => { m.visible = v; }), P = new THREE.Vector3(), sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const free = () => { made.forEach(([c]) => c.removeFromParent()); mats.forEach((m) => m.dispose()); };
  return {
    parts: made.map((q) => q[0]), free, // 미리 준비만 하고 버릴 때 (원래 모델은 건드리지 않아요)
    update(t) {
      const on = hold > life && t > life * 0.55 && t < hold - life * 0.45, k = stay ? Math.min(0.5, t / 1.2) : hold > life ? (on ? 0.55 : t < life ? t / life : 1 - (hold - t) / life) : t / life; if (dead || k >= 1) return false; show(false);
      model.getWorldPosition(P); u.sC.value.set(P.x, P.y + y, P.z); const c = Math.cos(angle), s = Math.sin(angle); u.sN.value.set(-s, c, 0); u.sD.value.set(c, s, 0);
      u.sG.value = gap * (1 - Math.pow(1 - Math.min(1, Math.max(0, (k - 0.08) / 0.3)), 3)) * (1 - Math.pow(sm((k - 0.58) / 0.22), 2)) * (on ? 1 + 0.12 * Math.sin((t - life * 0.55) * 3) : 1); u.sE.value = on ? 0.8 + 0.2 * Math.cos((t - life * 0.55) * 4) : k < 0.8 ? 1 : 1 - sm((k - 0.8) / 0.2); // hold = 갈라진 채로 있는 시간
      for (const [q, m] of made) q.matrix.copy(m.matrix); return true;
    },
    dispose() { if (dead) return; dead = true; show(true); free(); },
  };
}
