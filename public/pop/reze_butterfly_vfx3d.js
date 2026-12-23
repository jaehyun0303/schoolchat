// 레제 나비 스킨 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 보라 나비: 밤하늘 보라 + 분홍 + 금테
const A = [[0.05, 0.008, 0.24], [0.6, 0.12, 1.75], [2.0, 0.85, 2.55]], G = [[0.32, 0.1, 0.02], [1.85, 0.85, 0.24], [2.7, 1.95, 0.95]];
const f3 = (v) => Number(v).toFixed(3), many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), DUSK = [0.62, 0.3, 1.1];
// 나비 날개 무늬. p.x = 몸에서 바깥(0~), p.y = 앞. 결과 a = 불투명도
const WING = `vec4 wing(vec2 p,float tw){p.x=abs(p.x);float r=length(p)+1e-4,a=atan(p.y,p.x);
 float ca=cos(clamp((a-.66)*1.42,-1.57,1.57)),Rf=1.10*pw(ca,.80)*(1.+.05*sin(a*3.))*step(.004,ca);
 float cb=cos(clamp((a+.70)*1.38,-1.57,1.57)),Rh=(.72*pw(cb,.5)*(1.+.045*cos(a*17.))+.30*exp(-pw(abs(a+1.12)*8.5,2.)))*step(.004,cb);
 float fw=step(r,Rf),R=mix(Rh,Rf,step(Rh,Rf)),d=R-r;if(fw<.5&&r<Rh){R=Rh;d=Rh-r;}else if(fw>.5){R=Rf;d=Rf-r;}
 float px=min(length(fwidth(p))*.8,.12)+1e-4,sm=1.-smoothstep(.02,.075,px),t=clamp(r/max(R,.001),0.,1.);
 vec3 c=mix(c2*.42,c1*.60,smoothstep(.10,.48,t));c=mix(c,c0*1.9+c1*.12,smoothstep(.46,.90,t));
 float n=texture2D(tN,p*.45+tw*.13).r;c*=.72+.6*n;
 float pe=.60+.15*cos(a*10.5+fw*1.2),li=exp(-abs(t-pe)/(.022+px))*.8+exp(-abs(t-pe*.62)/(.018+px))*.55;float ve=exp(-abs(sin(a*5.25+fw*.6))*t/(.05+px*1.5))*.5*smoothstep(.1,.35,t);c+=c2*(li+ve)*.36*sm;
 vec2 g=p*8.5,id=floor(g),f=fract(g)-.5;float h=hh(id.x*3.1+id.y*17.7+fw*5.),h2=hh(id.x*7.7+id.y*3.3);vec2 o=f-(vec2(h2,hh(h*9.))-.5)*.5;float st=step(.70,h)*(exp(-dot(o,o)*70.)+.6*exp(-abs(o.x)*26.-abs(o.y)*5.)+.6*exp(-abs(o.y)*26.-abs(o.x)*5.));c+=vec3(1.5,1.35,1.5)*st*(.55+.45*sin(uT*4.+h2*30.))*smoothstep(.25,.5,t)*sm;
 float w=max(.052,px*1.5),ri=1.-smoothstep(w,w+px*1.5+.012,d);c=mix(c,d1*.62+d2*.12*(.6+.6*n),ri);
 float in_=smoothstep(0.,px*1.6,d),gl=exp(min(d,0.)*9.)*(.10+.20*sm)*smoothstep(-.42,-.1,d);c=mix(c1*1.1,c,in_);return vec4(c,max(in_,gl));}`;
// 날갯짓하는 나비 떼. path 안에서 위치를 돌려주고 gS(크기 0~1)를 정한다. A = 난수 4개
function flies(K, n, path, size, { list, flap = 1, order = 9, lift = 0.3, face } = {}) {
  const p = [], ix = []; for (const s of [-1, 1]) for (let q = 0; q < 2; q++) { const b = p.length / 3; for (const z of [-1.05, 0, 1.15]) for (const x of [q * 0.55, q * 0.55 + 0.55]) p.push(s * x, 0, z); for (let j = 0; j < 2; j++) { const a = b + j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  return K.add(g, K.mat(`attribute vec4 iA;varying vec2 q;varying float vS,vL;float gS;vec3 PT(vec4 A,float t){${path}}void main(){q=vec2(position.x,position.z);vS=iA.w;gS=1.;vec3 c=PT(iA,uT);float s=${f3(size)}*gS*(.72+.56*iA.w);if(gS<=.002){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 d=${face || 'PT(iA,uT+.04)-c'};d.y=d.y*.4+length(d)*${f3(lift)};d=length(d)>1e-5?normalize(d):normalize(vec3(sin(iA.x*6.28),.3,cos(iA.x*6.28)));vec3 X=normalize(cross(vec3(0.,1.,0.001),d)),Y=cross(d,X);float ph=uT*${f3(flap)}*(15.+iA.w*8.)+iA.x*40.,fl=sin(ph)*.78+.34,ax=abs(position.x);float cu=fl+ax*.22*cos(ph);
 vL=.72+.28*cos(fl*1.2);vec3 w=c+(X*sign(position.x)*ax*cos(cu)+Y*ax*sin(cu)+d*position.z)*s+vec3(0.,-sin(ph)*.10*s,0.);w.y=max(w.y,.04);gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);}`,
    WING + `varying vec2 q;varying float vS,vL;void main(){vec4 w=wing(q,vS*7.);float bd=1.-smoothstep(.028,.05,length(vec2(q.x,max(abs(q.y-.02)-.24,0.)*.8)));vec3 c=mix(w.rgb*vL*1.12,c0*1.2+d1*.25,bd);put(c,max(w.a,bd),.88);}`), { iA: list || many(n * 4, () => K.rnd()) }, order);
}
// 바닥 이펙트에 나비 무늬 함수를 끼운다
function wfloor(K, sx, sz, body, o) { const m = floor(K, sx, sz, body, o); m.material.fragmentShader = m.material.fragmentShader.replace('varying vec2 q;void main()', WING + 'varying vec2 q;void main()'); return m; }
const dust = (K, X, o = {}) => bills(K, X.map((e) => (e.k === 'star' ? { ...e, s: e.s.map((v) => v * 0.7) } : e)), { smoke: K.o.enemy ? [1.1, 0.35, 0.4] : DUSK, a: A, b: G, g: 1.2, ...o });
const OPEN = 'ez(clamp(uP*3.2,0.,1.))';

// 나비 폭발. 불덩이 → 충격파 → 나비가 사방으로 날아오른다
const blast = (def, big) => (THREE, opt) => {
  const K = kit(THREE, opt, def, A, G), { r, life: L } = K.o, X = [], R = K.rnd;
  wfloor(K, r, r, `float o=${OPEN},f=1.-smoothstep(.55,1.,uP);vec2 p=vec2(q.x/max(o,.02),q.y/mix(.6,1.,o))*1.10+vec2(0.,.05);vec4 w=wing(p,0.);float n=texture2D(tN,vec2(a*.4775,r*.5-uT)).a,ln=exp(-pw(abs(r-.972)*60.,2.))+exp(-abs(r-.96)*20.)*.35*step(r,.985),x=r/max(ez(uP*2.4),.02),wv=exp(-pw(abs(x-.93)*14.,2.))*(1.-smoothstep(.2,.6,uP));vec3 bg=c0*(.7+n*.8)+c1*pw(n,3.)*.8;float ba=(1.-smoothstep(.9,1.,r))*.5;col=mix(bg,w.rgb*1.1,w.a);al=max(ba,w.a*.95);col=mix(col,c1*1.2+c2*.4,clamp(ln+wv,0.,1.));al=max(al,ln+wv)*f*smoothstep(0.,.06,uP);oc=.88;`);
  ring(K, r, { t0: L * 0.03, life: L * 0.6, h: r * 0.17, w: r * 0.42 });
  const n = K.n(big ? 62 : 26, big ? 30 : 13);
  flies(K, n, `float k=clamp((t-A.x*${f3(L * 0.10)})/${f3(L * 0.9)},0.,1.),e=1.-pw(1.-k,2.1),a=A.y*6.28318+k*(A.w-.5)*2.6,Q=${f3(r * 0.92)}*(.22+.78*sqrt(A.z))*e;gS=smoothstep(0.,.10,k)*(1.-smoothstep(.72,1.,k));return vec3(cos(a)*Q,.25+${f3(r * (big ? 0.3 : 0.42))}*(.4+A.w)*sin(e*2.2)+sin(t*9.+A.x*30.)*.06,sin(a)*Q);`, big ? 0.4 : 0.3, { order: 12 });
  X.push(...boom(K, r * 0.82, L * 0.8, big ? { n: 20, core: 12, sparks: 56, b: 0.12, hi: 0.8 } : { n: 12, core: 7, sparks: 34, b: 0.12 }));
  for (let i = 0; i < K.n(big ? 30 : 14); i++) { const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.85; X.push({ k: i % 4 ? 'spark' : 'star', p: pol(a, d, 0.2 + r * 0.25 * R()), d: [0, -0.15, 0], s: i % 4 ? 0.02 : [0.05, 0.24], t: L * (0.3 + 0.3 * R()), l: L * 0.36, b: i % 2 }); }
  dust(K, X, { g: r * 0.7 });
  return K.end(false);
};

export const EFFECTS = {
  // ═════ 평타 ═════
  reze_slash: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2.8, life: 0.4, seed: 5 }, A, G), { r, life: L } = K.o, X = [], R = K.rnd;
    wfloor(K, r, r, `if(abs(a)>1.0472)discard;float h=ez(uP*2.2),u=.5-a/2.0944,k=smoothstep(h+.02,h-.06,u)*(1.-smoothstep(.45,1.,uP));vec4 w=wing(vec2(q.x*1.15,q.y*1.05-.02),0.);float ln=exp(-pw(abs(r-.982)*70.,2.))+exp(-(1.0472-abs(a))*r*26.);col=mix(c0+c1*.25,w.rgb,w.a*.8);col=mix(col,c1*1.1+c2*.35,clamp(ln,0.,1.));al=k*max(ln,.22*r+w.a*.38);oc=.7;`);
    arcBlade(K, { r, w: r * 0.42, h: 0.95, span: 2.0944, a: A, tilt: 0.45 });
    const n = K.n(20, 10); flies(K, n, `float u=A.y,t0=${f3(L * 0.42)}*(1.-sqrt(max(1.-u,0.))),k=clamp((t-t0)/${f3(L * 0.62)},0.,1.),a=-(u-.5)*2.;float Q=${f3(r)}*(.52+.30*A.z)+k*${f3(r * 0.14)};gS=smoothstep(0.,.18,k)*(1.-smoothstep(.7,1.,k));a-=k*.22;return vec3(sin(a)*Q,.75+A.w*.5+k*(.3+A.x*.7)+sin(t*14.+A.x*30.)*.05,cos(a)*Q);`, 0.3, { order: 12, list: many(n, (i) => [R(), (i + 0.5) / n, R(), R()]).flat() });
    for (let i = 0; i < K.n(40, 18); i++) { const u = (i + 0.5) / K.n(40, 18), a = -(u - 0.5) * 2; X.push({ k: i % 7 ? 'spark' : 'star', p: [Math.sin(a) * r * 0.76, 0.9, Math.cos(a) * r * 0.76], d: [Math.sin(a) * r * 0.15 - Math.cos(a) * 0.3, 0.5 * R() - 0.1, Math.cos(a) * r * 0.15], s: i % 7 ? 0.024 : [0.08, 0.28], t: L * 0.42 * u * u, l: L * 0.55, b: i % 2 }); }
    dust(K, X, { g: 1 });
    return K.end(false);
  },
  reze_hit: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.8, y: 1, life: 0.4, seed: 9 }, A, G), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.75, h: 0.12, w: 0.45, y, seg: 36 });
    flies(K, K.n(9, 5), `float k=t/uL,e=1.-pw(1.-k,2.2),a=A.y*6.28318+k*1.2;gS=smoothstep(0.,.15,k)*(1.-smoothstep(.68,1.,k));float Q=${f3(r * 0.85)}*(.4+.6*A.z)*e;return vec3(cos(a)*Q,${f3(y)}+(A.w-.25)*.9*e,sin(a)*Q);`, 0.27, { order: 14 });
    X.push({ k: 'star', p: [0, y, 0], s: [r * 0.5, r * 1.1], l: L * 0.45 }, { k: 'glow', p: [0, y, 0], s: [r * 0.6, r], l: L * 0.8 });
    for (let i = 0; i < K.n(7, 4); i++) X.push({ k: 'fire', p: [0, y, 0], d: pol(R() * 6.283, r * 0.5, 0.3 * (R() - 0.3)), s: [0.13, 0.32], l: L * (0.55 + 0.3 * R()) });
    for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), 0.8 * (R() - 0.3)), s: 0.024, l: L * (0.5 + 0.45 * R()), b: i % 2 });
    dust(K, X, { g: 3, push: 1.4 });
    return K.end(false);
  },
  // ═════ 궁극기와 폭탄 ═════
  reze_ult: blast({ r: 4.4, life: 1, seed: 11 }, true),
  reze_boom: blast({ r: 1.9, life: 0.7, seed: 23 }, false),
  // 나비 폭탄 (반복). 원점 = 폭탄 중심, 가는 방향 = +Z. 포물선은 게임에서 움직인다
  reze_bomb: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.24, seed: 13 }, A, G), { r } = K.o, X = [], R = K.rnd;
    const TL = `mat3 Q=rotAx(vec3(1.,0.,0.),sin(uT*7.)*.18-.15)*rotAx(vec3(0.,0.,1.),sin(uT*5.)*.15);`;
    K.add(new THREE.SphereGeometry(1, K.n(24, 16), K.n(18, 12)), K.mat(`varying vec3 vN,vV,vO;void main(){${TL}vO=position;vN=normalMatrix*(Q*normal);vec4 m=modelViewMatrix*vec4(Q*position*${f3(r)},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){vec3 o=vO,s=abs(o);float n=texture2D(tN,o.xy*.4+o.z*.3).r;vec3 b=mix(vec3(.16,.03,.55),vec3(.62,.16,.95),n*.9+o.y*.25);
 float e1=min(min(abs(s.x-s.y),abs(s.y-s.z)),abs(s.x-s.z));float ld=min(abs(o.x*.8+o.y*.35),min(abs(o.y*.9-o.z*.3),abs(o.z*.85-o.x*.4)));float gd=1.-smoothstep(.07,.10,ld);
 vec2 sp=vec2(atan(o.x,o.y),asin(clamp(o.z,-1.,1.)))*4.;vec2 id=floor(sp),f=fract(sp)-.5;float h=hh(id.x*3.7+id.y*11.3);b+=vec3(1.3,1.1,1.4)*step(.62,h)*exp(-dot(f,f)*50.)*(1.-gd);
 vec2 tq=o.xz;float up=step(0.,o.y);float sr=length(tq),sa=atan(tq.y,tq.x);float star=.44/(1.+2.6*pw(abs(sin(sa*2.)),.75));float sd=(star-sr)*up;gd=max(gd*(1.-smoothstep(-.09,-.05,sd)),smoothstep(-.09,-.06,sd)*(1.-smoothstep(-.01,.01,sd)));vec3 c=shade(vN,vV,mix(b,vec3(.92,.58,.24),gd),50.,mix(1.2,1.5,gd));c+=(c2*1.1)*smoothstep(-.01,.02,sd)*(.8+.3*sin(uT*14.))+c1*pw(1.-abs(dot(normalize(vN),normalize(vV))),2.5)*.8;gl_FragColor=vec4(tm(c),1.);}`, { solid: true }), null, 5);
    // 더듬이
    ribbon(K, [-1, 0, 0, 1, 1, 0, 0, 1], 9, `vec3 P(float u,vec4 A,float st){${TL}vec3 p=vec3(A.x*(.12+u*u*.62),.18+u*.42,.92+u*.75-u*u*.25)*${f3(r)};return Q*p;}`, `${f3(r * 0.075)}+${f3(r * 0.15)}*smoothstep(.86,.97,position.x)`, { order: 8, frag: `float tp=smoothstep(.84,.9,q.x);put(mix(d1*.7,c2*.9,tp),1.-smoothstep(.75,1.,y),1.);` });
    flies(K, 1, `gS=1.;return vec3(0.,${f3(r * 0.35)},-${f3(r * 0.1)});`, r * 2.5, { list: [0.1, 0, 0, 0.5], flap: 1.5, order: 7, face: 'vec3(0.,0.,1.)', lift: 0.05 });
    flies(K, K.n(5, 2), `float k=fract(t*1.9+A.x);gS=smoothstep(0.,.2,k)*(1.-smoothstep(.55,1.,k));return vec3((A.y-.5)*.7*k+sin(t*8.+A.z*20.)*.08,(A.w-.3)*.6*k,-.2-k*1.5);`, 0.14, { order: 9, face: 'vec3(0.,.1,1.)' });
    X.push({ k: 'glow', p: [0, 0, 0], s: r * 2.4, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(24, 11); i++) X.push({ k: i % 5 ? 'spark' : 'star', p: [(R() - 0.5) * r, (R() - 0.5) * r, -r], d: [(R() - 0.5) * 0.35, -0.3 * R(), -1.2 * (0.5 + 0.6 * R())], s: i % 5 ? 0.02 : [0.03, 0.13], t: R(), l: 0.3 + 0.25 * R(), b: i % 2 });
    const m = dust(K, X, { loop: 1, g: 0, push: -0.3 }); m.material.vertexShader = m.material.vertexShader.replace('p.y=max(p.y,.05);', '');
    return K.end(true);
  },
  // ═════ 변신 ═════
  // 나비 떼가 몸을 고치처럼 감쌌다가, 날개가 활짝 펼쳐지며 흩어진다
  reze_on: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.3, len: 2.2, life: 0.5, seed: 17 }, A, G), { r, len: H, life: L } = K.o, X = [], R = K.rnd;
    wfloor(K, r, r, `float o=ez(uP*2.6),f=1.-smoothstep(.65,1.,uP);vec4 w=wing(vec2(q.x/max(o,.02),q.y)*1.12,0.);float ln=exp(-pw(abs(r-.96)*36.,2.));col=mix(c0+c1*.2,w.rgb,w.a);col=mix(col,c1*1.2+c2*.3,ln);al=max(max(w.a*.9,ln),.3*(1.-smoothstep(.85,1.,r)))*f;oc=.8;`);
    flies(K, 1, `float k=smoothstep(.34,.60,uP);gS=k*(1.-smoothstep(.80,1.,uP))*(1.+.12*sin(uP*9.));return vec3(0.,1.25,-.32);`, 1.5, { list: [0.23, 0, 0, 0.5], flap: 0.35, order: 8, face: 'vec3(0.,1.,.25)', lift: 0.6 });
    flies(K, K.n(38, 20), `float k=clamp(uP*1.08-A.x*.08,0.,1.),in_=smoothstep(0.,.42,k),ot=smoothstep(.46,1.,k),a=A.y*6.28318+in_*5.5+ot*.9,Q=mix(${f3(r * 1.25)},.52+.12*A.z,in_)+ot*${f3(r * 0.95)}*(.4+.6*A.z);gS=smoothstep(0.,.12,k)*(1.-smoothstep(.80,1.,k));return vec3(cos(a)*Q,.15+A.w*${f3(H)}+ot*.5*(A.z-.2),sin(a)*Q);`, 0.25, { order: 12 });
    ring(K, r, { t0: L * 0.42, life: L * 0.55, h: 0.28, w: 0.6, seg: 40 });
    X.push({ k: 'glow', p: [0, 1.1, 0], s: [0.7, 1.7], l: L }, { k: 'star', p: [0, 1.3, 0], s: [0.4, 1.2], t: L * 0.38, l: L * 0.42, b: 1 });
    for (let i = 0; i < K.n(44, 20); i++) { const a = R() * 6.283; X.push({ k: i % 6 ? 'spark' : 'star', p: pol(a, 0.3, 0.3 + R() * 1.6), d: pol(a, r * 0.8 * R(), 0.8 * R()), s: i % 6 ? 0.026 : [0.06, 0.26], t: L * (0.36 + 0.1 * R()), l: L * (0.35 + 0.18 * R()), b: i % 2 }); }
    dust(K, X, { g: 1 });
    return K.end(false);
  },
  // 변신 중 몸 둘레 (반복)
  reze_aura: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.85, len: 2, seed: 3 }, A, G), { r, len: H } = K.o, X = [], R = K.rnd;
    wfloor(K, r * 1.15, r * 1.15, `float br=1.+.06*sin(uT*3.),fl=.82+.18*sin(uT*3.);vec4 w=wing(vec2(q.x/fl,q.y)*1.3*br,0.);float n=texture2D(tN,vec2(a*.4775+uT*.12,r*.5-uT*.4)).a,ln=exp(-pw(abs(r-.95)*32.,2.));col=mix(c0*.8+c1*n*.5,w.rgb,w.a);col=mix(col,c1*1.1+c2*.25,ln*.8);al=max(max(w.a*.8,ln*.8),(1.-smoothstep(.8,.97,r))*(.2+n*.3));oc=.75;`);
    ribbon(K, many(K.n(4, 2), (i) => [R(), i / 4, i % 2 ? 1 : -1, i % 2]).flat(), K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+A.z*(uT*2.6-u*2.6),h=.25+.5*A.x;return vec3(cos(a)*${f3(r)},h+u*.9+sin(uT*2.+A.x*9.)*.1,sin(a)*${f3(r)});}`, `.075*sin(3.14159*u)`, { frag: `float n=texture2D(tN,vec2(q.x*.9-uT*.8,vI)).a;float c=exp(-y*y*26.),g=exp(-y*y*5.)*(1.-y);put(a1*1.1+a2*c*c*.45,(c+g*.5)*(.3+n)*sin(3.14159*q.x),.5);` });
    flies(K, K.n(15, 8), `float s=A.x>.5?1.:-1.,a=A.y*6.28318+s*t*(1.5+A.z*1.3),Q=${f3(r)}*(.88+.32*A.w)+sin(t*2.+A.y*20.)*.08;gS=smoothstep(0.,.3,t);return vec3(cos(a)*Q,.35+fract(A.z*3.7)*${f3(H - 0.3)}+sin(t*2.7+A.x*30.)*.18,sin(a)*Q);`, 0.2, { order: 12 });
    for (let i = 0; i < K.n(26, 12); i++) { const a = R() * 6.283; X.push({ k: i % 6 ? 'spark' : 'star', p: pol(a, r * (0.5 + 0.5 * R()), 0.1 + R()), d: pol(a + 1, 0.15, 0.6 + 0.5 * R()), s: i % 6 ? 0.02 : [0.03, 0.14], t: R() * 2, l: 0.7 + 0.6 * R(), b: i % 2 }); }
    dust(K, X, { loop: 1, g: 0, push: 0.2 });
    return K.end(true);
  },
  // ═════ 가젯 1 ═════
  // 날아가는 나비 고리 (반복). 원점 = 고리 중심
  reze_ring: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.5, seed: 19 }, A, G), { r } = K.o, X = [], R = K.rnd;
    K.add(new THREE.TorusGeometry(1, 0.085, K.n(8, 6), K.n(48, 28)).rotateX(Math.PI / 2), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;mat3 M=rotAx(vec3(1.,0.,0.),-.35+sin(uT*6.)*.12)*rotAx(vec3(0.,1.,0.),uT*9.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(M*position*${f3(r * 0.8)},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){float a=atan(vO.z,vO.x),tw=.5+.5*sin(a*10.+vO.y*30.),f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.);vec3 b=mix(vec3(.30,.06,.85),vec3(.95,.60,.24),smoothstep(.45,.6,tw));gl_FragColor=vec4(tm(shade(vN,vV,b,50.,1.3)+c1*(f*.8+.25)+c2*pw(tw,8.)*.15),1.);}`, { solid: true }), null, 5);
    flies(K, K.n(6, 4), `float a=A.y*6.28318+t*9.;gS=1.;vec3 p=vec3(cos(a),0.,sin(a))*${f3(r * 0.86)};return rotAx(vec3(1.,0.,0.),-.35+sin(t*6.)*.12)*p;`, 0.19, { order: 10, list: many(K.n(6, 4), (i) => [R(), i / K.n(6, 4), R(), R()]).flat() });
    X.push({ k: 'glow', p: [0, 0, 0], s: r * 1.7, t: 5e5, l: 1e6 }); for (let i = 0; i < K.n(24, 11); i++) { const a = R() * 6.283; X.push({ k: i % 5 ? 'spark' : 'star', p: [Math.cos(a) * r * 0.75, 0, Math.sin(a) * r * 0.75], d: [Math.cos(a) * 0.15, 0.1 * (R() - 0.5), Math.sin(a) * 0.15 - 0.9 * R()], s: i % 5 ? 0.02 : [0.04, 0.15], t: R(), l: 0.25 + 0.25 * R(), b: i % 2 }); }
    const m = dust(K, X, { loop: 1, g: 0, push: -0.3 }); m.material.vertexShader = m.material.vertexShader.replace('p.y=max(p.y,.05);', '');
    return K.end(true);
  },
  // 묶임: 고리 셋이 조이고, 나비가 매듭처럼 앉는다
  reze_bind: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.72, len: 2, life: 1.5, seed: 29 }, A, G), { r, len: H, life: L } = K.o, X = [], R = K.rnd, IN = `(1.-exp(-uT*13.)*cos(uT*15.))`, OUT = `smoothstep(uL-.22,uL,uT)`;
    K.add(new THREE.TorusGeometry(1, 0.06, K.n(6, 5), K.n(40, 24)).rotateX(Math.PI / 2), K.mat(`attribute vec4 iA;varying vec3 vN,vV,vO;varying float vF;void main(){vO=position;vF=1.-${OUT};float g=${IN},st=1.+.03*sin(uT*30.+iA.x*4.);mat3 M=rotAx(normalize(vec3(cos(iA.z),0.,sin(iA.z))),iA.w*.3)*rotAx(vec3(0.,1.,0.),uT*iA.w*2.4);vN=normalMatrix*(M*normal);vec3 p=vec3(position.x,position.y*mix(1.,.2,${OUT}),position.z)*${f3(r * 0.92)}*mix(1.9,1.,g)*st*(1.+${OUT}*.5);vec4 m=modelViewMatrix*vec4(M*p+vec3(0.,iA.y,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;varying float vF;void main(){float a=atan(vO.z,vO.x),tw=.5+.5*sin(a*12.+vO.y*34.),f=pw(1.-abs(dot(normalize(vN),normalize(vV))),2.);if(vF<texture2D(tN,vec2(a*.5,.3)).a)discard;vec3 b=mix(vec3(.30,.06,.85),vec3(.95,.60,.24),smoothstep(.45,.6,tw));gl_FragColor=vec4(tm(shade(vN,vV,b,50.,1.3)+c1*(f*.8+.25)),1.);}`, { solid: true }), { iA: [0, 0.55, 0.4, 1, 1, 1, 2.4, -1, 2, 1.45, 4.2, 1] }, 5);
    // 앉은 나비 세 마리 + 둘레를 도는 나비
    flies(K, K.n(12, 7), `float n_=A.x*20.;if(A.x<.13){float i=floor(A.x*25.+.1);float a=1.2+i*2.2+t*.25,y=.55+i*.45;gS=${IN}*(1.-${OUT})*1.35;return vec3(cos(a)*${f3(r)},y+.05,sin(a)*${f3(r)});}float a=A.y*6.28318+t*(2.+A.z*2.)*(A.w>.5?1.:-1.),k=exp(-t*5.);gS=smoothstep(0.,.1,t)*(1.-${OUT})*.8;return vec3(cos(a)*(${f3(r * 1.12)}+k*.9),.3+A.z*${f3(H - 0.4)}+sin(t*3.+A.y*20.)*.1+${OUT}*.5,sin(a)*(${f3(r * 1.12)}+k*.9));`, 0.24, { order: 12, flap: 0.6, list: many(K.n(12, 7), (i) => [i < 3 ? 0.001 + i * 0.04 : 0.2 + 0.8 * R(), R(), R(), R()]).flat() });
    floor(K, r * 1.25, r * 1.25, `float n=texture2D(tN,vec2(a*.4775+uT*.3,r*.5-uT*.4)).a,ln=exp(-pw(abs(r-.92)*26.,2.));col=c0+c1*(.3+n)+c2*ln*.3;al=(ln*.9+(1.-smoothstep(.6,.95,r))*.3*(.5+n))*smoothstep(0.,.08,uT)*(1.-${OUT});oc=.6;`);
    X.push({ k: 'star', p: [0, 1, 0], s: [0.4, 1.1], t: 0.06, l: 0.3, b: 1 }); for (let i = 0; i < K.n(34, 16); i++) { const f = i < 14, a = R() * 6.283; X.push({ k: i % 6 ? 'spark' : 'star', p: pol(a, r, 0.3 + 1.4 * R()), d: pol(a, f ? 0.45 : 0.1, 0.3 * R()), s: i % 6 ? 0.022 : [0.04, 0.17], t: f ? 0.08 * R() : R() * (L - 0.6), l: 0.35 + 0.2 * R(), b: i % 2 }); }
    dust(K, X, { g: 0.4, push: 0.5 });
    return K.end(false);
  },
  // ═════ 가젯 2: 나비 태풍 ═════
  reze_typhoon: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 2.4, len: 3.6, life: 5, seed: 37 }, A, G), { r, len: H, life: L } = K.o, X = [], R = K.rnd, GW = `(ez(uT*1.9)*(1.-smoothstep(uL-.5,uL,uT)))`;
    wfloor(K, r, r, `float g=${GW},s=log(r+.07)*1.5;float n=texture2D(tN,vec2(a*.4775-s*.8+uT*.9,r*.5-uT*.25)).a,m=texture2D(tN,vec2(a*.955-s*1.2+uT*1.3,r*.7)).g,ar=smoothstep(.45,.8,n*.6+m*.5);float ln=exp(-pw(abs(r-.965)*44.,2.))+exp(-abs(r-.96)*16.)*.3*step(r,.98);col=c0*.8+c1*(ar*1.1+ln)+c2*(pw(ar,4.)*.3+ln*.2)+d1*pw(m,5.)*1.2;al=max(ln,(.32+ar*.5)*(1.-smoothstep(.9,.98,r)))*g;oc=.75;`);
    const RD = (v) => `(.32+${f3(r * 0.58)}*pw(${v},1.35)+.16*exp(-${v}*9.))`;
    K.add(grid(THREE, K.n(30, 18), K.n(13, 9), 2), K.mat(`varying float vU,vH,vL;varying vec3 vN,vV;void main(){float g=${GW},v=position.y,l=position.z,a=position.x*6.28318,q=${RD('v')}*mix(1.,.66,l)*g*(1.+.06*sin(a*3.+uT*7.+v*6.));vU=position.x;vH=v;vL=l;vec2 sw=vec2(sin(uT*1.9+v*2.6),cos(uT*1.6+v*2.2))*.2*v;vN=normalMatrix*vec3(cos(a),-.35,sin(a));vec4 m=modelViewMatrix*vec4(cos(a)*q+sw.x,.03+v*${f3(H)}*g,sin(a)*q+sw.y,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying float vU,vH,vL;varying vec3 vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),t=uT*(1.6+vL*.8);float n=texture2D(tN,vec2(vU*3.+vH*1.1+t*.8,vH*.8-t*.3)).a,m=texture2D(tN,vec2(vU*5.+vH*1.9+t*1.3,vH*1.1-t*.45)).g;float s=smoothstep(.46,.82,n*.6+m*.5),hl=exp(-pw(abs(n-.56)*18.,2.));float al=(s*.72+hl*.36+pw(f,2.)*.4)*smoothstep(0.,.06,vH)*(1.-smoothstep(.70,1.,vH+(m-.5)*.3))*${GW};put(c0*.9+c1*(s*.9+f*.4)+c2*(hl*.35+pw(s,4.)*.35)+d1*pw(m,6.)*1.4,al,.6);}`), null, 6);
    flies(K, K.n(64, 32), `float v=fract(A.x+t*(.20+.10*A.z)),g=${GW.replace(/uT/g, 't')},q=${RD('v')}*(1.02+.32*A.w)*g+.05,a=A.y*6.28318-t*(6.2-3.*v)-v*3.;gS=smoothstep(0.,.08,v)*(1.-smoothstep(.86,1.,v))*g;vec2 sw=vec2(sin(t*1.9+v*2.6),cos(t*1.6+v*2.2))*.2*v;return vec3(cos(a)*q+sw.x,.15+v*${f3(H)}*g+sin(t*6.+A.y*30.)*.06,sin(a)*q+sw.y);`, 0.3, { order: 12 });
    for (let i = 0; i < K.n(20, 10); i++) X.push({ k: 'smoke', p: pol(R() * 6.283, r * 0.55 * Math.sqrt(R()), 0.15), d: pol(R() * 6.283, 0.5, 0.35), s: [0.35, 0.7], t: 0.2 + R() * (L - 1.7), l: 0.9 + 0.3 * R() });
    for (let i = 0; i < K.n(60, 28); i++) { const a = R() * 6.283, d = r * 0.85 * Math.sqrt(R()); X.push({ k: i % 7 ? 'spark' : 'star', p: pol(a, d, 0.1 + R()), d: pol(a + 1.8, d * 0.6, 1 + 1.4 * R()), s: i % 7 ? 0.026 : [0.05, 0.22], t: 0.2 + R() * (L - 1.4), l: 0.6 + 0.4 * R(), b: i % 2 }); }
    const m = dust(K, X, { g: 0 }); m.material.fragmentShader = m.material.fragmentShader.replace('?.62*', '?.38*');
    return K.end(false);
  },
  // ═════ 스타파워 1 ═════
  // 머리 위에 앉은 나비 표식. 고리가 줄어들며 남은 시간을 보여준다
  reze_mark: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.55, y: 2.55, life: 3, seed: 43 }, A, G), { r, y, life: L } = K.o, X = [], R = K.rnd, IO = `(1.-exp(-uT*9.)*cos(uT*12.))`, HOT = `smoothstep(uL-.8,uL,uT)`;
    floor(K, r, r, `float lf=1.-uT/uL,ar=a/6.28318+.5,n=texture2D(tN,vec2(a*.4775+uT*.3,r*.4)).a;float r1=exp(-pw(abs(r-.90)*22.,2.)),r2=exp(-pw(abs(r-.68)*34.,2.))*step(.5,fract(ar*16.+uT*.4));float on=smoothstep(lf+.01,lf-.01,ar);col=mix(c0*2.,d1*1.1+d2*.3,on)*r1+c1*r2*1.2+c2*r1*${HOT}*.5;al=(r1*(.4+on*.6)+r2*.8+exp(-r*r*5.)*.25*(.5+n))*smoothstep(0.,.1,uT);col+=c1*.25;oc=.6;`).position.y = y - 0.12;
    flies(K, 1, `gS=${IO}*(1.+.18*${HOT}*sin(t*26.));return vec3(0.,${f3(y)}+.12+sin(t*2.6)*.05,0.);`, r * 0.98, { list: [0.2, 0, 0, 0.5], flap: 0.42, order: 13, face: 'vec3(0.,.55,1.)', lift: 0.1 });
    flies(K, K.n(4, 2), `float a=A.y*6.28318-t*2.8,q=${f3(r * 0.95)};gS=smoothstep(0.,.25,t);return vec3(cos(a)*q,${f3(y)}+.08+sin(t*4.+A.x*20.)*.12,sin(a)*q);`, 0.13, { order: 14, list: many(K.n(4, 2), (i) => [R(), i / K.n(4, 2), R(), R()]).flat() });
    X.push({ k: 'glow', p: [0, y, 0], s: [r * 1.2, r * 1.6], t: -L * 0.5, l: L * 1.7 }); for (let i = 0; i < K.n(24, 11); i++) X.push({ k: i % 5 ? 'spark' : 'star', p: [(R() - 0.5) * r * 1.4, y + 0.1, (R() - 0.5) * r * 1.4], d: [0, -0.7 * R() - 0.15, 0], s: i % 5 ? 0.018 : [0.03, 0.13], t: R() * (L - 0.8), l: 0.5 + 0.3 * R(), b: i % 2 });
    dust(K, X, { g: 0, push: -0.2 });
    return K.end(false);
  },
  reze_mark_boom: (THREE, opt) => blast({ r: 1.1, life: 0.7, seed: 47 }, false)(THREE, opt),
};
