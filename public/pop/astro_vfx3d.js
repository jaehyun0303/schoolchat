// 우주 마법사 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

// 우주 마법사: 남색 밤하늘, 금빛 별, 청록색 혜성
const NV = [[0.004, 0.014, 0.1], [0.05, 0.22, 0.95], [0.65, 1.2, 2.3]], GD = [[0.34, 0.09, 0], [2.1, 0.82, 0.1], [2.8, 2.0, 0.8]], TL = [[0, 0.1, 0.13], [0.07, 1.15, 1.15], [0.9, 2.4, 2.3]], IV = [[0.16, 0.1, 0.04], [1.6, 1.2, 0.62], [2.6, 2.3, 1.8]];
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
const HEX = `float hexE(vec3 o){vec2 u=vec2(atan(o.z,o.x)*2.5465,asin(clamp(o.y,-1.,1.))*3.);vec2 s=vec2(1.,1.732),a=mod(u,s)-s*.5,b=mod(u-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return max(dot(g,s*.5),g.x);}`;


const S4 = `float s4(vec2 q){float r=length(q),e=max(1.-r,0.);return exp(-r*r*60.)*1.6+exp(-abs(q.y)*34.-abs(q.x)*3.2)*e+exp(-abs(q.x)*34.-abs(q.y)*3.2)*e+exp(-r*r*9.)*.28*e;}`;
const smooth = `float ss(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}`;

// 새까만 구 + 얇은 빛 테두리 / 기울어 도는 원반 (작은 블랙홀)
function hole(K, r, y, io) {
  K.add(new K.THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,${f3(y)},0.,1.);m.xy+=q*${f3(r * 2)}*${io};gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float r=length(q)*2.;if(r>2.)discard;float a=atan(q.y,q.x),n=texture2D(tN,vec2(a*.4775+uT*.5,r*.4)).a;float b=1.-smoothstep(.96,1.,r),e=exp(-pw(abs(r-1.05)*17.,2.)),g=exp(-max(r-1.,0.)*4.2)*(1.-smoothstep(1.6,2.,r));put(vec3(.002,.002,.006)*b+(1.-b)*(c1*(.5+n)*g*1.2)+c2*e*(.8+.5*n),max(b,g*(.35+n*.5)+e),mix(.5,1.,b));}`), null, 8);
}
function disc(K, r0, r1, y, io) {
  K.add(grid(K.THREE, K.n(60, 34), 4), K.mat(`varying float vA,vR;void main(){vA=position.x;vR=position.y;float a=vA*6.28318,R=mix(${f3(r0 * 1.12)},${f3(r1)},vR);vec3 p=vec3(cos(a)*R,sin(a*3.+uT*4.)*.03*vR,sin(a)*R)*${io};float t=.32,z=.22;p.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*p.yz;p.xy=mat2(cos(z),sin(z),-sin(z),cos(z))*p.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vec3(0.,${f3(y)},0.),1.);}`, `varying float vA,vR;void main(){float n=texture2D(tN,vec2(vA*2.+vR*1.1+uT*.9,vR*.9)).a,m=texture2D(tN,vec2(vA*4.+vR*1.9+uT*1.6,vR*2.4)).g;float s=smoothstep(.36,.85,n*.6+m*.5),f=pw(1.-vR,1.1)*smoothstep(0.,.08,vR);float dp=.75+.45*sin(vA*6.28318+.6);put(mix(c1,d1,smoothstep(.55,1.,vR)*.8)*(.5+s)*dp+c2*pw(1.-vR,4.)*(.4+s)*dp,f*(.4+s*1.1),.6);}`), null, 9);
}

export const EFFECTS = {
  // ═════ 평타: 혜성 (긴 사거리) ═════
  comet_muzzle: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.6, y: 1, life: 0.3, seed: 3 }, TL, GD), { r, y, life: L } = K.o, X = [], R = K.rnd;
    const rg = ring(K, r, { life: L, h: 0.02, w: 0.2, y: 0, seg: 36 }); rg.rotation.x = Math.PI / 2; rg.position.set(0, y, 0.5);
    X.push({ k: 'star', p: [0, y, 0.5], s: [0.35, 0.85], l: L * 0.7 }, { k: 'glow', p: [0, y, 0.5], s: [0.25, 0.5], l: L * 0.8 });
    for (let i = 0; i < K.n(30, 14); i++) { const a = R() * 6.283, c = 0.4 * R(); X.push({ k: 'spark', p: [0, y, 0.45], d: [Math.cos(a) * c, Math.sin(a) * c, 0.3 + 1.1 * R()], s: 0.024, l: L * (0.5 + 0.45 * R()), b: i % 2 }); }
    bills(K, X, { g: 0, push: 0.2 });
    return K.end(false);
  },
  // 얼음 핵 + 곧은 청록 꼬리 + 휘어지는 금빛 먼지 꼬리 (+Z로 날아간다)
  comet_shot: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.19, len: 3.6, y: 1, seed: 5 }, TL, GD), { r, len, y } = K.o, X = [], R = K.rnd;
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,${f3(y)},0.,1.);m.xy+=q*${f3(r * 4.4)};gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float r=length(q);if(r>1.)discard;float n=texture2D(tN,vec2(atan(q.y,q.x)*.4775,log(r+.05)*.4-uT*1.2)).a;float g=pw(1.-r,2.4);put(c1*(.6+g)+c2*pw(g,3.)*1.3,g*(.55+n*.8),.35);}`), null, 6);
    // 꼬리: iA = 굽은 정도, 굵기, 길이, 색
    const tail = []; for (const [b, w, l, c] of [[0, 1.5, 1, 0], [0.25, 0.55, 0.92, 0], [-0.3, 0.5, 0.84, 0], [0.85, 1.7, 0.74, 1], [1.25, 0.8, 0.62, 1], [-0.7, 0.9, 0.55, 1]]) tail.push(b, w, l, c);
    ribbon(K, tail, K.n(24, 14), `vec3 P(float u,vec4 A,float st){float z=u*${f3(len)}*A.z;return vec3(A.x*u*u*.62+sin(u*9.-uT*13.+A.x*7.)*.05*u,${f3(y)}+A.x*u*u*.16+cos(u*7.-uT*11.+A.x*3.)*.04*u,.04-z);}`, `iA.y*${f3(r)}*(.95-.35*position.x)*smoothstep(-.05,.1,position.x)`, { order: 7, frag: `float n=texture2D(tN,vec2(q.x*1.1+uT*2.3,q.y*.22+vI)).a,m=texture2D(tN,vec2(q.x*2.7+uT*4.1,q.y*.5+vI*2.)).g;float fi=smoothstep(.3,.8,n*.6+m*.55),e=pw(1.-y,1.3),d=pw(1.-q.x,1.35);float h=e*d*(.3+fi*1.1);put(a1*(.7+fi*.6)+a2*pw(h,2.5)*1.1,h*1.05,.4);` });
    K.add(new THREE.IcosahedronGeometry(1, 1), K.mat(`varying vec3 vN,vV,vO;void main(){vO=position;mat3 M=rotAx(normalize(vec3(.6,.2,1.)),uT*9.);vec3 p=position*(1.+.35*(fract(sin(dot(position,vec3(12.9,78.2,37.7)))*437.5)-.5));vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(M*p*${f3(r)}+vec3(0.,${f3(y)},0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV,vO;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),2.);float k=texture2D(tN,vO.xy*.7+vO.z).a;gl_FragColor=vec4(tm(shade(n,vV,vec3(.35,.75,.85),40.,1.3)+c1*(.35+f)+c2*(f*.5+smoothstep(.62,.8,k)*.7)),1.);}`, { solid: true }), null, 8);
    for (let i = 0; i < K.n(34, 14); i++) { const a = R() * 6.283, g = i % 2; X.push({ k: i % 5 ? 'glow' : 'star', p: [Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, -0.1], d: [Math.cos(a) * r * 1.6 + g * 0.3, Math.sin(a) * r * 1.4, -len * (0.3 + 0.6 * R())], s: i % 5 ? [0.07, 0.03] : [0.16, 0.06], t: R(), l: 0.22 + 0.24 * R(), b: g }); }
    bills(K, X, { loop: 1, g: 0, push: 0 }); foeRing(K, 0.45);
    return K.end(true);
  },
  comet_hit: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.2, y: 1, life: 0.55, seed: 7 }, TL, GD), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ring(K, r, { life: L * 0.75, h: 0.3, w: 0.5, y: 0.05 });
    debris(K, new THREE.TetrahedronGeometry(1, 0), fling(K, K.n(26, 13), r, { v: 4.2, s: 0.13, life: L, hot: 0.7 }), { base: [0.16, 0.5, 0.6], b2: [0.45, 0.8, 0.85], y: y * 0.8, g: 15, gloss: 70, spec: 1.4 });
    // 별 모양으로 갈라지는 섬광
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(0.,${f3(y)},0.,1.);m.xy+=q*${f3(r)}*(.45+.55*ez(uP*3.));m.z+=.5;gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x),n=texture2D(tN,vec2(a*1.432,.2+uP*.2)).a,m=texture2D(tN,vec2(a*.4775,r*.6-uP*1.4)).g;float R=.28+.72*pw(n,1.6)*1.3,k=uP*1.25;float b=(1.-smoothstep(R*.55,R,r))*smoothstep(k-.25,k+.12,r+.22+m*.25)*(1.-smoothstep(.55,1.,uP));put(mix(d1,c1,smoothstep(.15,.6,r))*(.6+m)+c2*pw(1.-r,3.)*(1.-uP)*1.5,b,.5);}`), null, 12);
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1.15], l: L * 0.45 });
    for (let i = 0; i < K.n(8, 5); i++) X.push({ k: 'smoke', p: [0, y * 0.7, 0], d: pol(R() * 6.283, r * 0.6, 0.35 * R()), s: [0.12, 0.34], t: L * 0.08, l: L * (0.7 + 0.2 * R()) });
    for (let i = 0; i < K.n(44, 20); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.45 + 0.5 * R()), 1.1 * (R() - 0.3)), s: 0.028, l: L * (0.4 + 0.5 * R()), b: i % 2 });
    bills(K, X, { g: 3, push: 1.1, smoke: [0.12, 0.3, 0.36] });
    return K.end(false);
  },
  // ═════ 궁극기: 별이 커지며 힘을 모은 뒤 길게 쏜다 ═════
  // 별이 자라는 부분. fire(기본 0.95초)에 nova_beam을 같은 자리, 같은 방향으로 꺼낸다. 쏘는 동안 별은 힘이 빠지며 줄어든다
  nova_charge: (THREE, opt) => {
    const F0 = opt?.fire ?? 0.95, K = KT(THREE, { ...opt, life: F0 + (opt?.hold ?? 1.05) }, { r: 1.7, y: 1.45, z: 1.15, star: 0.88, fire: 0.95, len: 10, seed: 11 }, GD, TL);
    const { r, y, z, star, fire: F, life: L, len } = K.o, X = [], R = K.rnd;
    const SZ = `${smooth}float sz(float t){float k=clamp(t/${f3(F)},0.,1.),g=.1+.9*ss(pw(k,1.25));g*=1.+.07*k*sin(t*(22.+k*26.));g*=1.-.3*smoothstep(${f3(F - 0.1)},${f3(F - 0.02)},t)+.42*smoothstep(${f3(F - 0.02)},${f3(F + 0.05)},t);return g*(1.-.45*ss((t-${f3(F + 0.1)})/${f3((L - F) * 0.6)}))*(1.-ss((t-${f3(L - 0.28)})/.26));}`, CP = `vec3(0.,${f3(y)},${f3(z)})`;
    // 별 표면: 들끓는 무늬와 가장자리 불꽃
    K.add(new THREE.IcosahedronGeometry(1, K.low ? 4 : 7), K.mat(`${SZ}varying vec3 vN,vV,vO;void main(){vO=rotAx(normalize(vec3(.2,1.,.1)),uT*1.4)*position;float n=texture2D(tN,vO.xy*.5+vO.z*.4+uT*.2).a;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(${CP}+position*sz(uT)*${f3(star)}*(1.+(n-.5)*.12),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV,vO;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.);vec3 w3=pow(abs(vO),vec3(4.));w3/=w3.x+w3.y+w3.z;float t=uT*.5;
 float w=texture2D(tN,vO.xy*.3+t*.2).r*w3.z+texture2D(tN,vO.zy*.3+t*.2).r*w3.x+texture2D(tN,vO.xz*.3+t*.2).r*w3.y;
 float n=texture2D(tN,vO.xy*.8+w*.5+vec2(t,-t)*.5).a*w3.z+texture2D(tN,vO.zy*.8+w*.5-vec2(t,t)*.5).a*w3.x+texture2D(tN,vO.xz*.8+w*.5+t*.4).a*w3.y;
 float g=texture2D(tN,vO.xy*1.9-t+n*.3).g*w3.z+texture2D(tN,vO.zy*1.9+t+n*.3).g*w3.x+texture2D(tN,vO.xz*1.9-t+n*.3).g*w3.y;
 float h=n*.65+g*.5,ve=exp(-abs(n-.5)*22.);vec3 o=mix(vec3(.75,.1,.005),c1*1.25,smoothstep(.3,.62,h));o=mix(o,c2*1.05,smoothstep(.58,.9,h));o+=c2*ve*.45;o=o*(.62+.6*pw(f,.7))+c1*pw(1.-f,2.5)*1.1;put(o,1.,1.);}`, { side: THREE.FrontSide }), null, 9);
    // 코로나: 바깥으로 일렁이는 빛살
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${SZ}varying vec2 q;varying float vS;void main(){q=position.xy;vS=sz(uT);vec4 m=modelViewMatrix*vec4(${CP},1.);m.xy+=q*${f3(star * 2.7)}*vS;gl_Position=projectionMatrix*m;}`, `varying vec2 q;varying float vS;void main(){float r=length(q);if(r>1.)discard;float a=atan(q.y,q.x);float n=texture2D(tN,vec2(a*.955+uT*.1,r*.5-uT*.7)).a,m=texture2D(tN,vec2(a*2.387-uT*.13,r*.35-uT*.9)).g;float d=max(r-.33,0.)/.67,fl=(1.-smoothstep(.12,.45+n*.75,d))*(.35+m*1.1);float g=exp(-d*3.4)*(1.-d);put(c0*.3+c1*(.45+fl*.8)+c2*pw(fl*(1.-d),4.)*.7+d1*pw(1.-abs(d-.55)*2.,3.)*m*.35,g*(.35+fl*.95),.38);}`), null, 8);
    // 별로 빨려 드는 힘의 줄기
    ribbon(K, many(K.n(34, 18), (i) => [R(), i * 2.39996, R(), i % 5 < 2 ? 1 : 0]).flat(), K.n(12, 8), `vec3 P(float u,vec4 A,float st){float k=fract(A.x+uT*(1.1+A.z*.5+uT*.5)),x=clamp(k*1.35-.3+u*.3,0.,1.),e=pw(1.-x,1.25);float a=A.y+x*(2.4+A.z),d=${f3(r)}*(.75+.25*A.z)*e+.12;return ${CP}+vec3(cos(a)*d,(A.z*1.7-.72)*d*.72,sin(a)*d);}`, `(.02+.03*iA.z)*smoothstep(0.,.15,uT)*(1.-smoothstep(${f3(F - 0.18)},${f3(F - 0.04)},uT))`, { order: 11, frag: `float c=exp(-y*y*34.),g=exp(-y*y*4.5)*(1.-y);put(a1*1.1+a2*c,(c+g*.5)*sin(3.1416*q.x),.4);` });
    // 바닥 천구의: 눈금이 돌면서 채워지고, 쏠 방향이 앞으로 뻗는다
    floor(K, len, len, `vec2 p=q*${f3(len / r)};float R=length(p),A=atan(p.x,p.y),k=smoothstep(0.,.18,uT)*(1.-smoothstep(${f3(F + 0.25)},${f3(F + 0.6)},uT)),pr=clamp(uT/${f3(F)},0.,1.);if(R>1.02&&(abs(q.x)*${f3(len)}>.75||q.y<0.))discard;
 float tk=step(.32,abs(fract(A*7.6394+uT*.9)-.5))*step(.86,R)*step(R,.93),t2=step(.40,abs(fract(A*1.9099-uT*.5)-.5))*step(.66,R)*step(R,.80);float ln=exp(-pw(abs(R-.97)*80.,2.))+exp(-pw(abs(R-.83)*110.,2.))*.7+exp(-pw(abs(R-.62)*110.,2.))*.6;float ar=smoothstep(pr,pr-.01,A/6.28318+.5)*step(.83,R)*step(R,.97);
 float zz=q.y,xw=abs(q.x)*${f3(len)},on=step(1.02,R)*step(0.,q.y),pa=on*smoothstep(pr*1.15,pr*1.15-.12,zz)*(1.-smoothstep(${f3(F - 0.05)},${f3(F + 0.05)},uT));float ch=smoothstep(.16,.04,abs(fract(zz*${f3(len * 0.8)}-xw*.55-uT*3.)-.5))*(1.-smoothstep(.3,.42,xw)),sd=exp(-pw(abs(xw-.6)*26.,2.));
 float s=1.-smoothstep(1.,1.02,R);col=c0*.12*s+c1*(ln+tk+t2*.8+ar*.5)*s+c2*ln*.3*s+c1*pa*(ch*.5+sd*.8);al=(s*.34*(1.-R*.4)+(ln+tk+t2+ar*.35)*s)*k+pa*(ch*.34+sd*.6)*k;oc=.75;${K.foe ? 'col=mix(col,vec3(1.8,.05,.04),.85*step(.02,ln+tk+t2+ch+sd));' : ''}`);
    X.push({ k: 'star', p: [0, y, z], s: [1.2, 2.9], t: F - 0.04, l: 0.24 });
    for (let i = 0; i < K.n(46, 20); i++) { const a = R() * 6.283, d = r * (0.6 + 0.4 * R()), h = (R() - 0.35) * 1.3, l = 0.28 + 0.2 * R(); X.push({ k: 'glow', p: [Math.cos(a) * d, Math.max(0.1, y + h), z + Math.sin(a) * d], d: [-Math.cos(a) * d * 0.9, -h * 0.9, -Math.sin(a) * d * 0.9], s: [0.03, 0.1], t: R() * (F - l), l, b: i % 3 === 0 }); }
    bills(K, X, { g: 0, push: 0.9 });
    return K.end(false, { fireTime: F });
  },
  // 별에서 뻗는 긴 광선. len = 시전자부터 끝까지, w = 폭(판정과 같게)
  nova_beam: (THREE, opt) => {
    const K = KT(THREE, opt, { len: 10, w: 1.3, y: 1.45, z: 1.15, life: 1.05, seed: 13 }, GD, TL), { len, w, y, z, life: L } = K.o, X = [], R = K.rnd, B = len - z, H = w / 2;
    const HD = `${smooth}float hd(){return ez(uT/.16);}float th(){float a=ss(uT/.09)*(1.+.35*exp(-uT*9.));return a*(1.-ss((uT-${f3(L * 0.62)})/${f3(L * 0.38)}))*(1.+.05*sin(uT*47.)+.03*sin(uT*83.));}`;
    // 속심과 겉 플라즈마 두 겹의 통. 흐르는 무늬가 앞으로 몰아친다
    K.add(grid(THREE, K.n(24, 16), K.n(17, 12), 2), K.mat(`${HD}varying vec3 vN,vV;varying float vU,vA,vF,vZ;void main(){float a=position.x*6.28318,s=position.z,u=position.y;vA=position.x;vF=s;float U=u*hd();vU=u;vZ=U*${f3(B)};float n=texture2D(tN,vec2(vA*2.,vZ*.13-uT*2.2)).a,n2=texture2D(tN,vec2(vA*3.,vZ*.3-uT*3.4)).g;float pr=mix(.42,1.,smoothstep(0.,.10,u))*pw(max(1.-pw(max((u-.72)/.28,0.),2.2),0.),.8);float R=${f3(H)}*pr*(s<.5?.40+.10*n2:.62+.30*n+.12*n2)*th();
 vec3 d=vec3(cos(a),sin(a),0.),p=vec3(d.xy*R+vec2(0.,${f3(y)}),${f3(z)}+vZ);vN=normalMatrix*normalize(d+vec3(0.,0.,max(u-.8,0.)*2.));vec4 m=modelViewMatrix*vec4(p,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vN,vV;varying float vU,vA,vF,vZ;void main(){float f=abs(dot(normalize(vN),normalize(vV))),e=smoothstep(${f3(L * 0.6)},${f3(L)},uT);float n=texture2D(tN,vec2(vA*2.+vZ*.05,vZ*.16-uT*2.9)).a,m=texture2D(tN,vec2(vA*4.-vZ*.08,vZ*.4-uT*4.6)).g,l=texture2D(tN,vec2(vA*3.,vZ*.05-uT*1.7)).r;
 if(vF<.5){float c=smoothstep(.1,.85,f);put(c1*1.1+c2*(c*1.05+m*.2),smoothstep(.0,.5,f)*(1.-e*.7),.9);return;}
 float w=texture2D(tN,vec2(vA*3.-vZ*.03+n*.12,vZ*.05-uT*2.7)).a,g=texture2D(tN,vec2(vA*5.+vZ*.05,vZ*.09-uT*4.4)).r;float st=smoothstep(.42,.8,w*.6+m*.25+g*.25),hot=smoothstep(.6,.95,w*.55+g*.55),rim=pw(1.-f,2.);
 float er=smoothstep(e*1.1-.15,e*1.1+.15,n*.6+m*.5+.02);float al=smoothstep(.05,.62,f)*(.22+st*.85)*er;
 vec3 o=mix(vec3(.75,.09,.0),c1*1.1,st*.9)+c2*hot*.55+d1*rim*l*.8;put(o,al,.72);}`), null, 9);
    // 광선을 감고 도는 빛줄기
    ribbon(K, many(K.n(6, 4), (i) => [R(), i, i % 2 ? 1 : -1, i % 3 === 1 ? 0 : 1]).flat(), K.n(44, 26), `${HD}vec3 P(float u,vec4 A,float st){float Z=u*hd()*${f3(B)},a=A.y*1.0472+Z*A.z*1.15-uT*A.z*15.,R=${f3(H)}*(.86+.12*sin(Z*2.3+A.x*9.-uT*8.))*smoothstep(0.,.07,u)*(.35+.65*th());return vec3(cos(a)*R,${f3(y)}+sin(a)*R,${f3(z)}+Z);}`, `.085*th()*(.55+.45*sin(position.x*14.+iA.x*9.))`, { order: 11, frag: `float c=exp(-y*y*36.),g=exp(-y*y*4.5)*(1.-y),k=.35+.65*smoothstep(.35,.7,texture2D(tN,vec2(q.x*1.4-uT*2.6,vI)).a);put(a1*1.15+a2*c,(c+g*.55)*k*smoothstep(0.,.05,q.x)*smoothstep(1.,.93,q.x),.4);` });
    ribbon(K, [0.3, 0, 0, 0], K.n(20, 12), `${HD}vec3 P(float u,vec4 A,float st){return vec3(0.,${f3(y)},${f3(z - 0.3)}+u*hd()*${f3(B + 0.5)});}`, `${f3(H * 1.75)}*th()`, { order: 8, frag: `float n=texture2D(tN,vec2(q.x*2.2-uT*3.,q.y*.3)).a,m=texture2D(tN,vec2(q.x*4.5-uT*5.,q.y*.7+.4)).g;float g=pw(1.-y,2.)*(.45+n*.7+smoothstep(.55,.85,m)*.4)*smoothstep(0.,.05,q.x)*smoothstep(1.,.86,q.x);put(c0*.8+c1*(.5+g*.7),g*.95,.3);` });
    // 앞으로 밀려 나가는 충격 고리
    K.add(new THREE.RingGeometry(0.6, 1, K.n(36, 20)), K.mat(`${HD}attribute vec4 iA;varying float vR,vK;void main(){float k=fract(uT*1.9+iA.x);vK=k;vR=length(position.xy);float Z=k*hd()*${f3(B)};vec4 m=modelViewMatrix*vec4(position.xy*${f3(H)}*(.75+.85*k)*max(th(),.01)+vec2(0.,${f3(y)}),${f3(z)}+Z,1.);gl_Position=projectionMatrix*m;}`, `varying float vR,vK;void main(){float e=smoothstep(.6,.97,vR);put(d1*.8+d2*pw(e,4.)*.35,pw(e,3.)*.6*smoothstep(0.,.08,vK)*pw(1.-vK,1.3)*(1.-smoothstep(.6,.95,uP)),.35);}`), { iA: many(3, (i) => [i / 3, 0, 0, 0]).flat() }, 10);
    // 바닥에 비친 빛과 그을린 길
    { const m = floor(K, H * 1.0, len / 2, `float Z=(q.y*.5+.5)*${f3(len)},hh_=ez(uT/.16)*${f3(len)};float n=texture2D(tN,vec2(q.x*.5,Z*.16-uT*1.6)).a,m=texture2D(tN,vec2(q.x*.4,Z*.22)).r;float x=abs(q.x),on=smoothstep(hh_,hh_-.5,Z)*smoothstep(${f3(z * 0.7)},${f3(z + 0.6)},Z),f=1.-smoothstep(.62,1.,uP);float lt=exp(-x*x*3.6)*(1.-x);float sc=(1.-smoothstep(.3,.92,x+(m-.5)*.5))*smoothstep(.1,.4,uP)*(1.-smoothstep(.8,1.,uP));col=mix(vec3(.02,.014,.02)+c1*smoothstep(.62,.78,m)*.7,c1*(.6+n*.9)+c2*lt*n*.4,clamp(lt*f*1.6,0.,1.));al=on*max(lt*(.5+n*.7)*f,sc*.6);oc=mix(.8,.4,f);${K.foe ? 'float fe=exp(-pw(abs(x-.95)*24.,2.))*on*f;col=mix(col,vec3(2.,.12,.1),fe);al=max(al,fe*.9);' : ''}`, { square: true }); m.position.z = len / 2; }
    // 입구 불길, 끝의 폭발, 튀는 불똥
    for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283, t = 0.12 + R() * L * 0.5; X.push({ k: 'flame', p: [0, y, len - 0.45], d: [Math.cos(a) * H * 0.9, Math.sin(a) * H * 0.7, -0.5 * R()], s: [0.2, 0.42], t, l: 0.28 + 0.1 * R(), b: i % 4 === 0 }); }
    for (let i = 0; i < 4; i++) X.push({ k: 'star', p: [0, y, len - 0.4], s: [0.5, 0.95], t: 0.13 + i * L * 0.15, l: L * 0.2 });
    for (let i = 0; i < K.n(90, 34); i++) { const a = R() * 6.283, Z = z + R() * (B - 1.6); X.push({ k: i % 4 ? 'spark' : 'glow', p: [Math.cos(a) * H * 0.5, y + Math.sin(a) * H * 0.5, Z], d: [Math.cos(a) * H * 0.5, Math.sin(a) * H * 0.5, 0.6 + R()], s: i % 4 ? 0.026 : [0.1, 0.04], t: 0.06 + 0.12 * (Z / len) + R() * L * 0.55, l: 0.22 + 0.16 * R(), b: i % 3 === 0 }); }
    bills(K, X, { g: 1.5, push: 0.6 });
    return K.end(false);
  },
  // 광선에 맞는 순간 (0.15초마다 한 번씩)
  nova_hit: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.85, y: 1, life: 0.4, seed: 23 }, GD, TL), { r, y, life: L } = K.o, X = [], R = K.rnd;
    bolts(K, K.n(7, 4), 0.1, r * 0.95, at(y), 0.07, { a: TL, b: GD, env: '(1.-smoothstep(.4,.9,uP))' }); ring(K, r, { life: L * 0.8, h: 0.12, w: 0.35, seg: 40 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1], l: L * 0.55 }); for (let i = 0; i < K.n(6, 4); i++) X.push({ k: 'flame', p: [0, y, 0], d: pol(R() * 6.283, r * 0.45, 0.5 * R()), s: [0.12, 0.32], l: L * (0.6 + 0.3 * R()) });
    for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.4 + 0.5 * R()), R() - 0.2), s: 0.026, l: L * (0.45 + 0.45 * R()), b: i % 3 === 0 });
    bills(K, X, { push: 0.9 });
    return K.end(false);
  },
  // 광선이 지형을 부술 때 (블록 하나당 하나). color = 블록 색
  nova_break: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.5, life: 0.8, seed: 19 }, GD, TL), { r, life: L } = K.o, base = K.o.color || [0.36, 0.2, 0.09];
    ring(K, r, { life: L * 0.6, h: 0.3, w: 0.5 }); floor(K, r, r, SCORCH);
    debris(K, rockGeo(THREE), fling(K, K.n(26, 13), r, { v: 6, s: 0.2, life: L, hot: 0.9 }), { base, b2: base.map((v) => v * 0.55), y: 0.6, g: 16 });
    bills(K, boom(K, r * 0.92, L, { n: 9, core: 5, sparks: 26, y: 0.4, b: 0.15 }), { smoke: [0.24, 0.19, 0.15] });
    return K.end(false);
  },
  // ═════ 가젯 1: 던지는 작은 블랙홀 ═════
  gravity_orb: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.24, y: 1, seed: 29 }, GD, TL), { r, y } = K.o, X = [], R = K.rnd;
    hole(K, r, y, '1.'); disc(K, r, r * 2.6, y, '1.');
    ribbon(K, many(3, (i) => [R(), i, 0, i === 1 ? 1 : 0]).flat(), K.n(18, 11), `vec3 P(float u,vec4 A,float st){float a=A.y*2.094+u*7.-uT*16.,q=${f3(r * 1.5)}*(1.-u);return vec3(cos(a)*q,${f3(y)}+sin(a)*q,-u*1.7);}`, `.07*(1.-position.x)`, { order: 5 });
    for (let i = 0; i < K.n(18, 8); i++) X.push({ k: 'glow', p: [(R() - 0.5) * r * 3, y + (R() - 0.5) * r * 3, -0.1], d: [0, 0, -0.9 - 0.5 * R()], s: [0.07, 0.02], t: R(), l: 0.25 + 0.2 * R(), b: i % 2 }); bills(K, X, { loop: 1, g: 0, push: 0 }); foeRing(K, 0.5);
    return K.end(true);
  },
  // 떨어진 자리에서 r 안의 상대를 끌어당긴다
  gravity_well: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 2.6, y: 0.95, core: 0.36, life: 2.4, seed: 31 }, GD, TL), { r, y, core, life: L } = K.o, X = [], R = K.rnd, IO = `(ez(uT*3.2)*(1.+.25*exp(-uT*5.)*sin(uT*24.))*(1.-pw(smoothstep(uL-.28,uL-.04,uT),2.)))`;
    hole(K, core, y, IO); disc(K, core, core * 3.1, y, IO);
    floor(K, r, r, `float io=smoothstep(0.,.25,uT)*(1.-smoothstep(uL-.25,uL,uT)),lg=log(r+.03);float n=texture2D(tN,vec2(a*.4775+lg*.95+uT*.5,lg*.4+uT*.75)).a,m=texture2D(tN,vec2(a*.955+lg*1.5+uT*.8,lg*.7+uT*1.2)).g;float s=smoothstep(.48,.85,n*.65+m*.48);float gr=smoothstep(.42,.5,abs(fract(-lg*2.6-uT*1.3)-.5))*.5;float e=exp(-pw(abs(r-.965)*50.,2.));col=vec3(.003,.006,.03)+d1*(s*.55+gr*.35)*smoothstep(1.,.5,r)+c1*s*s*exp(-r*3.2)*1.3+c1*e*.9;al=((1.-smoothstep(.4,1.,r))*.86+s*.5*(1.-r)+e*.85)*io;oc=.9;${K.foe ? 'col=mix(col,vec3(2.,.12,.1),e);' : ''}`);
    ribbon(K, many(K.n(20, 11), (i) => [R(), i * 2.39996, R(), i % 3 ? 1 : 0]).flat(), K.n(14, 9), `vec3 P(float u,vec4 A,float st){float k=fract(A.x+uT*(.55+.3*A.z)),x=clamp(k*1.3-.25+u*.25,0.,1.),e=pw(1.-x,1.4),a=A.y+x*x*5.5,d=${f3(r * 0.95)}*e+.2;return vec3(cos(a)*d,mix(.12+A.z*.5,${f3(y)},x*x),sin(a)*d);}`, `(.025+.03*iA.z)*smoothstep(.1,.35,uT)*(1.-smoothstep(uL-.4,uL-.2,uT))`, { order: 11, frag: `float c=exp(-y*y*34.),g=exp(-y*y*4.5)*(1.-y);put(a1*1.05+a2*c*.9,(c+g*.5)*sin(3.1416*q.x),.4);` });
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.3], l: 0.3 }, { k: 'star', p: [0, y, 0], s: [0.6, 1.6], t: L - 0.2, l: 0.2 });
    for (let i = 0; i < K.n(44, 20); i++) { const a = R() * 6.283, d = r * (0.45 + 0.45 * R()), l = 0.45 + 0.35 * R(); X.push({ k: 'glow', p: pol(a, d, 0.1 + 0.6 * R()), d: [-Math.cos(a - 0.5) * d * 0.85, y * 0.6, -Math.sin(a - 0.5) * d * 0.85], s: [0.075, 0.03], t: R() * (L - l - 0.2), l, b: i % 2 }); }
    bills(K, X, { g: 0, push: 0.6 });
    return K.end(false);
  },
  // ═════ 가젯 2: 행성 고리 방패 ═════
  // 고리가 돌며 공격을 튕겨낸다. 막을 때 fx.hit(x, z) = 시전자 기준 위치
  ring_guard: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.6, y: 0.85, life: 3, seed: 37 }, GD, TL), { r, y, life: L } = K.o, X = [], R = K.rnd, Hs = many(4, () => new THREE.Vector2(0, -9)), u = { uH: { value: Hs } }, IO = `(ez(uT*3.)*(1.-smoothstep(uL-.25,uL,uT)))`; let hi = 0, now = 0;
    const TL_ = `vec3 tilt(vec3 p,float s){float t=s>.5?-.2:.24;p.yz=mat2(cos(t),sin(t),-sin(t),cos(t))*p.yz;p.y+=${f3(y)};return p;}`;
    // 토성 고리처럼 가는 틈이 있는 넓은 띠 두 장
    K.add(grid(THREE, K.n(64, 40), 2, 2), K.mat(`${TL_}varying float vA,vR,vS;void main(){vA=position.x;vR=position.y;vS=position.z;float a=vA*6.28318,R=${f3(r)}*(vS>.5?mix(.56,.70,vR):mix(.74,1.,vR))*(.4+.6*${IO});gl_Position=projectionMatrix*modelViewMatrix*vec4(tilt(vec3(cos(a)*R,0.,sin(a)*R),vS),1.);}`,
      `uniform vec2 uH[4];varying float vA,vR,vS;void main(){float sg=vS>.5?-1.:1.,sp=uT*(vS>.5?.42:.3)*sg;float gp=texture2D(tN,vec2(.37+vS*.3,vR*.62)).a,g2=texture2D(tN,vec2(.81,vR*1.9+vS*.2)).g;float n=texture2D(tN,vec2(vA*3.-sp*3.,vR*.5)).a,m=texture2D(tN,vec2(vA*12.-sp*12.,vR*1.4)).g;float b=smoothstep(.22,.5,gp*.7+g2*.45)*(.55+n*.7);float ed=exp(-vR*vR*300.)+exp(-pw((1.-vR)*18.,2.));float lt=.6+.55*sin((vA-uT*.35*sg)*6.28318);float gl=0.;for(int i=0;i<4;i++){float t=uT-uH[i].y;if(t<0.||t>.7)continue;float d=abs(fract(vA-uH[i].x+.5)-.5);gl+=exp(-pw(abs(d-t*.55)*16.,2.))*(1.-t/.7)+exp(-d*d*260.)*exp(-t*8.);}
 vec3 bc=mix(vec3(.75,.42,.14),vec3(.18,.62,.66),smoothstep(.4,.7,g2)*.8+vS*.2);b*=smoothstep(.1,.42,abs(fract(vR*(vS>.5?3.:5.)+gp*.8)-.5)*1.6+.08);put(bc*b*(.3+lt*.7)+c1*ed*.55+c2*(pw(m,6.)*.8+gl*1.1)+c1*gl,(b*.85+ed*.6+gl)*${IO},.85);}`, { u }), null, 7);
    // 고리 속을 도는 얼음과 바위
    const ro = many(K.n(40, 18), () => { const s = R() < 0.35 ? 1 : 0; return [R() * 6.283, s ? 0.57 + 0.12 * R() : 0.75 + 0.24 * R(), 0.028 + 0.05 * R() * R(), s]; }).flat();
    K.add(rockGeo(THREE), K.mat(`${TL_}attribute vec4 iA;varying vec3 vN,vV;varying float vH;void main(){float s=iA.w,a=iA.x+uT*(s>.5?2.6:-1.9),R=iA.y*${f3(r)}*(.4+.6*${IO});vH=fract(iA.x*5.3);mat3 M=rotAx(normalize(vec3(vH-.5,.6,.3)),uT*4.+iA.x);vec3 c=tilt(vec3(cos(a)*R,(vH-.5)*.1,sin(a)*R),s);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*position*iA.z*${IO},1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;varying float vH;void main(){gl_FragColor=vec4(tm(shade(vN,vV,mix(vec3(.5,.3,.12),vec3(.3,.7,.75),step(.5,vH)),50.,1.)+c1*.08),1.);}`, { solid: true }), { iA: ro }, 6);
    floor(K, r * 1.08, r * 1.08, `float io=${IO},lf=1.-uT/uL,ar=a/6.28318+.5;float e=exp(-pw(abs(r-.9)*44.,2.)),tk=step(.93,r)*step(r,.985)*step(ar,lf)*step(.12,fract(ar*36.));float n=texture2D(tN,vec2(a*.955+uT*.15,r*.4)).a;col=c0*.2+c1*(e+tk)+c2*tk*.3;al=(e*.75+tk*.9+smoothstep(.35,.9,r)*step(r,.9)*.22*(.5+n))*io;oc=.6;${K.foe ? 'col=mix(col,vec3(2.,.12,.1),max(e,tk));' : ''}`);
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.4], l: 0.3 }); for (let i = 0; i < K.n(34, 15); i++) { const a = R() * 6.283, d = r * (0.7 + 0.28 * R()); X.push({ k: i % 4 ? 'glow' : 'star', p: pol(a, d, y + 0.1 * (R() - 0.5)), d: pol(a + 1.57, 0.4, 0.25), s: i % 4 ? [0.06, 0.02] : [0.05, 0.2], t: R() * (L - 0.6), l: 0.35 + 0.2 * R(), b: i % 2 }); }
    bills(K, X, { g: 0, push: 0.1 });
    const e = K.end(false), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = (x, z) => { Hs[hi].set(Math.atan2(z, x) / 6.28318, now); hi = (hi + 1) % 4; }; return e;
  },
  // 튕겨낸 자리. +Z가 튕겨 나가는 방향
  ring_deflect: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.8, y: 0.9, life: 0.35, seed: 41 }, GD, TL), { r, y, life: L } = K.o, X = [], R = K.rnd;
    const rg = ring(K, r * 0.8, { life: L, h: 0.02, w: 0.22, y: 0, seg: 32 }); rg.rotation.x = Math.PI / 2; rg.position.set(0, y, 0.05);
    X.push({ k: 'star', p: [0, y, 0.05], s: [0.35, 0.85], l: L * 0.7 }); for (let i = 0; i < K.n(32, 15); i++) { const a = R() * 6.283, c = r * 0.6 * R(); X.push({ k: 'spark', p: [0, y, 0], d: [Math.cos(a) * c, Math.sin(a) * c * 0.8, r * (0.3 + 0.6 * R())], s: 0.026, l: L * (0.5 + 0.45 * R()), b: i % 3 === 0 }); }
    bills(K, X, { g: 2, push: 0.5 });
    return K.end(false);
  },
  // ═════ 하이퍼차지 궁극기: 천문대 ═════
  observatory_cast: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.3, y: 2.35, life: 0.6, seed: 59 }, GD, TL), { r, y, life: L } = K.o, X = [], R = K.rnd, IO = `(ez(uP*2.4)*(1.-smoothstep(.82,1.,uP)))`;
    // 머리 위에서 도는 혼천의 고리 세 개
    K.add(grid(THREE, K.n(56, 34), 1, 3), K.mat(`varying vec3 q;void main(){q=position;float s=position.z,a=position.x*6.28318,R=.42+.11*s,w=(position.y-.5)*.075;vec3 p=vec3(cos(a)*R,w,sin(a)*R);p=rotAx(normalize(vec3(s-1.,.35,1.-s*.7)),uT*(5.+s*2.)+s*1.1)*p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p*${IO}+vec3(0.,${f3(y)},0.),1.);}`, `varying vec3 q;void main(){float e=smoothstep(.3,.5,abs(q.y-.5)),t=step(.36,abs(fract(q.x*36.)-.5));put(mix(c1,d1,step(1.5,q.z))*(.55+e*.7+t*.5)+c2*(e*.35+t*.4),.95,.8);}`), null, 9);
    floor(K, r, r, `float k=${IO},pr=uP*1.3;float tk=step(.3,abs(fract(a*5.7296+uT*.8)-.5))*step(.84,r)*step(r,.92);float ln=exp(-pw(abs(r-.96)*60.,2.))+exp(-pw(abs(r-.8)*70.,2.))*.6,ry=pw(max(cos(a*4.),0.),60.)*step(r,.8)*smoothstep(0.,.3,r);col=c0*.12+c1*(ln+tk+ry*.8)+c2*ln*.3;al=((1.-smoothstep(.5,1.,r))*.5+ln+tk+ry*.7)*k*step(r,pr);`);
    ribbon(K, many(K.n(14, 8), (i) => [R(), i * 0.4488, R(), i % 3 === 0 ? 1 : 0]).flat(), K.n(10, 6), `vec3 P(float u,vec4 A,float st){float k=fract(A.x+uT*2.),x=clamp(k*1.3-.25+u*.25,0.,1.),a=A.y+x*3.,d=${f3(r * 0.9)}*(1.-x*.88);return vec3(cos(a)*d,.05+x*${f3(y)},sin(a)*d);}`, `.035*${IO}`, { frag: `float c=exp(-y*y*34.),g=exp(-y*y*4.5)*(1.-y);put(a1*1.1+a2*c,(c+g*.5)*sin(3.1416*q.x),.4);` });
    X.push({ k: 'star', p: [0, y, 0], s: [0.5, 1.7], t: L * 0.66, l: L * 0.34 }, { k: 'glow', p: [0, y, 0], s: [0.25, 0.65], l: L }); for (let i = 0; i < K.n(20, 10); i++) X.push({ k: 'glow', p: pol(R() * 6.283, r * R(), 0.1), d: [0, 1.2 + R(), 0], s: [0.07, 0.03], t: L * 0.4 * R(), l: L * 0.55, b: i % 2 });
    bills(K, X, { push: 0.6 });
    return K.end(false);
  },
  /* 천문대 본체. 펼쳐지면(open) 바닥에 별자리가 하나씩 이어지고, link초에 다 이어지면 안에 있는 상대가 기절한다. 만든 자리에 고정
     fx.radius(t), fx.contains(x, z, t), fx.linkTime */
  observatory: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 4.5, life: 4, open: 0.4, link: 1.4, h: 0.62, seed: 61 }, GD, TL), { r, life: L, open: O, link: T, h: HH } = K.o, X = [], R = K.rnd, u = { n0: { value: new THREE.Vector3(...NV[0]) }, n1: { value: new THREE.Vector3(...NV[1]) } };
    const RAD = `uniform vec3 n0,n1;float rad(){return ${f3(r)}*ez(uT/${f3(O)});}float cls(){return smoothstep(${f3(L - 0.5)},${f3(L)},uT);}float lk(){return exp(-max(uT-${f3(T)},0.)*2.6)*step(${f3(T)},uT);}`;
    const fl = floor(K, 1, 1, ''); Object.assign(fl.material.uniforms, u);
    fl.material.vertexShader = GL + RAD + `varying vec3 vW,vC,vP,vX;void main(){vP=position;vec4 w=modelMatrix*vec4(position.x*rad(),.03,position.z*rad(),1.);vW=w.xyz;vC=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vX=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);gl_Position=projectionMatrix*viewMatrix*w;}`;
    // 바닥 = 깊은 밤하늘(은하수, 여러 겹의 별) + 금빛 천체 눈금판
    fl.material.fragmentShader = GL + FR + RAD + `varying vec3 vW,vC,vP,vX;float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
vec3 stars(vec2 g,float s,float o){vec2 p=g*s+o,i=floor(p),f=fract(p)-.5;float a=h2(i),b=h2(i+7.3),e=h2(i+3.1);f-=vec2(a-.5,b-.5)*.7;float d=dot(f,f),z=step(.5,e)*(e-.42)*1.8*(.6+.4*sin(uT*(1.5+a*3.)+b*40.));return mix(vec3(.7,1.3,2.3),mix(vec3(2.3,1.6,.7),vec3(.6,2.,1.9),step(.55,b)),step(.45,a))*(exp(-d*420.)+.14*exp(-d*60.))*z;}
void main(){float l=length(vP.xz),a=atan(vP.x,vP.z),R=l*rad();vec3 C=vC-cameraPosition;float D=length(C);vec3 c=C/D,X=normalize(vX-c*dot(vX,c)),Y=cross(X,c),d=vW-cameraPosition;vec2 q=vec2(dot(d,X),dot(d,Y))/dot(d,c)*D/${f3(r)};vec2 sh=(vC.xz-cameraPosition.xz)*.01;float ro=uT*.05;q=mat2(cos(ro),sin(ro),-sin(ro),cos(ro))*q;
 float n1=texture2D(tN,q*.3+sh).r,n2=texture2D(tN,q*.75+sh*2.+n1*.3).a,n3=texture2D(tN,q*1.7+sh*2.+n2*.15).g;float by=dot(q,normalize(vec2(.45,1.)))+(n1-.5)*.55,mw=exp(-by*by*9.);float du=smoothstep(.42,.75,n2*.6+n3*.45);
 vec3 o=mix(n0*.55,n0*1.6+vec3(0.,.012,.03),n1)+n1*.0;o+=mw*(vec3(.05,.24,.42)*(.4+n2)+vec3(.55,.34,.16)*pw(n2,2.)*exp(-by*by*28.)*1.2)*(.35+du*.9)+vec3(.0,.18,.2)*smoothstep(.6,1.,n2)*.5;
 o+=stars(q+sh*3.,9.,4.7)*1.8+stars(q+sh*2.,17.,0.)*1.5*(1.+mw)${K.low ? '' : '+stars(q+sh,34.,9.1)*1.1*(.5+mw*1.6)'};
 float g=0.,ln=exp(-pw(abs(l-.985)*120.,2.))+exp(-pw(abs(l-.905)*150.,2.))*.8+exp(-pw(abs(l-.60)*170.,2.))*.35+exp(-pw(abs(l-.30)*170.,2.))*.35;float A=a/6.28318;
 float t1=step(.36,abs(fract(A*72.+uT*.5)-.5))*step(.925,l)*step(l,.965),t2=step(.47,abs(fract(A*12.+uT*.5/6.)-.5))*step(.905,l)*step(l,.985),t3=step(.40,abs(fract(A*48.-uT*.35)-.5))*step(.575,l)*step(l,.6)*.6;float sp=exp(-pw(abs(sin(A*18.8496-uT*.08))*l*60.,2.))*.13*step(.3,l)*step(l,.905);
 float pr=smoothstep(0.,1.,(uT-${f3(O)})/${f3(T - O)}),pg=step(A+.5,pr)*step(.925,l)*step(l,.965);g=ln+t1*.8+t2+t3+sp+pg*.35;vec3 gc=${K.foe ? 'mix(c1,vec3(2.,.08,.05),step(.9,l))' : 'c1'};o+=gc*g*(.62+lk()*.9)+c2*ln*.22${K.foe ? '*step(l,.9)' : ''};
 float wv=exp(-pw(abs(l-(uT-${f3(T)})*2.4)*9.,2.))*step(${f3(T)},uT);o+=(c1*.8+c2*.5)*wv+c1*lk()*.12*(1.-l);
 float k=cls()*1.4,e=n2*.45+(1.-l)*.6,al=1.-smoothstep(e-.05,e+.12,k-.15);{float w=smoothstep(e-.12,e,k-.15)*step(.01,k);o+=c1*w*w*.9;}put(o,al,1.);}`;
    // 별자리 (직접 지은 모양): 별 11개와 잇는 순서
    const P = [[-0.70, 0.18], [-0.46, 0.52], [-0.12, 0.40], [0.16, 0.66], [0.50, 0.50], [0.68, 0.10], [0.36, -0.12], [0.52, -0.50], [0.08, -0.62], [-0.22, -0.30], [-0.58, -0.42]], E = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 0], [9, 2], [6, 2]], ord = P.map((_, i) => i / P.length), eA = [], eB = [], nA = [];
    E.forEach(([i, j], k) => { eA.push(P[i][0], P[i][1], P[j][0], P[j][1]); eB.push(k / E.length, 1 / E.length * 1.25, R(), k); }); P.forEach((p, i) => nA.push(p[0], p[1], ord[i], i % 4 === 0 ? 1 : 0.62 + 0.25 * R()));
    K.add(grid(THREE, K.n(14, 8), 1), K.mat(`${RAD}attribute vec4 iA,iB;varying vec2 q;varying float vG,vI;void main(){q=vec2(position.x,position.y*2.-1.);vI=iB.z;float p=(uT-${f3(O)})/${f3(T - O)};vG=clamp((p-iB.x*.92)/iB.y/.92,0.,1.);vec2 g=mix(iA.xy,iA.zw,position.x*vG)*rad();float h=.10+.10*sin(3.1416*position.x);vec4 m=modelViewMatrix*vec4(g.x,h,g.y,1.),n=modelViewMatrix*vec4(g.x+(iA.z-iA.x),h,g.y+(iA.w-iA.y),1.);vec2 d=normalize(n.xy/-n.z-m.xy/-m.z+1e-5);m.xy+=vec2(-d.y,d.x)*q.y*.13;gl_Position=vG<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
      `${RAD}varying vec2 q;varying float vG,vI;void main(){float y=abs(q.y),c=exp(-y*y*60.),g=exp(-y*y*5.)*(1.-y),f=fract(q.x*2.-uT*1.1+vI),pu=exp(-pw(abs(f-.5)*7.,2.)),hd=exp(-(1.-q.x)*12.)*step(vG,.999);float k=lk(),b=.55+.45*step(${f3(T)},uT);put(c1*(1.+k)+c2*(c*(.5+pu*.6+k)+hd*1.5),((c+g*.35)*(b+pu*.3)+hd*g*1.4+g*k*.8)*(1.-cls()),.45);}`, { u }), { iA: eA, iB: eB }, 5);
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${RAD}attribute vec4 iA;varying vec2 q;varying float vB;void main(){q=position.xy;float p=(uT-${f3(O * 0.8)}-iA.z*.92*${f3(T - O)})/.2,s=clamp(p,0.,1.);vB=s;s=s*(1.+1.1*exp(-max(p,0.)*1.3))*iA.w*(1.+lk()*.9)*(.92+.08*sin(uT*5.+iA.x*20.))*(1.-cls());vec4 m=modelViewMatrix*vec4(iA.x*rad(),.14,iA.y*rad(),1.);m.xy+=q*s*.62;m.z+=.05;gl_Position=s<.01?vec4(2.,2.,2.,1.):projectionMatrix*m;}`, S4 + `varying vec2 q;varying float vB;void main(){float i=s4(q);put(c1*.9+c2*pw(min(i,1.6),1.5),i*1.1,.4);}`, { u }), { iA: nA }, 6);
    // 천문대 지붕: 바닥에서 솟아 꼭대기로 모이는 금빛 살과 둘레 고리
    const N = K.n(14, 9), rb = many(N, (i) => [R(), (i / N) * 6.28318, 0, i % 2]).flat(); for (const h of [0.34, 0.72]) for (let i = 0; i < 3; i++) rb.push(R(), (i / 3) * 6.28318, h, i % 2 ? 1 : 0);
    ribbon(K, rb, K.n(26, 15), `${smooth}${RAD.replace('uniform vec3 n0,n1;', '')}vec3 P(float u,vec4 A,float st){float g=ss((uT-.08)/${f3(O + 0.35)})*(1.-ss((uT-${f3(L - 0.5)})/.4)),e,a;if(A.z<.01){e=u*1.36*g;a=A.y+uT*.12;}else{e=A.z*1.36;a=A.y-uT*.18+u*2.0944*ss((g-A.z*.8)/.2);}return vec3(cos(a)*cos(e),sin(e)*${f3(HH)}+.01,sin(a)*cos(e))*rad()*.985;}`, `(iA.z<.01?.034:.026)`, { order: 13, a: GD, b: TL, frag: `float c=exp(-y*y*22.),g=exp(-y*y*4.)*(1.-y),k=fract(uT*.55+vI),hl=exp(-pw(abs(q.x-k*1.4+.2)*9.,2.));put(a1*(.75+hl)+a2*c*(.18+hl*.9),(c*.62+g*.18+hl*g)*(1.-q.x*.35),.55);` });
    for (let i = 0; i < K.n(56, 24); i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r * 0.85, l = 0.8 + R(); X.push({ k: i % 5 ? 'glow' : 'star', p: pol(a, d, 0.1 + 0.4 * R()), d: [0, 0.5 + 0.7 * R(), 0], s: i % 5 ? [0.06, 0.03] : [0.06, 0.22], t: O + R() * (L - O - l), l, b: i % 2 }); }
    for (let i = 0; i < K.n(12, 6); i++) { const a = R() * 6.283, d = r * 0.5 * R(); X.push({ k: 'spark', p: pol(a, d, r * HH * 0.8), d: [1.5, -1.6, 1.1], s: 0.035, t: O + 0.3 + R() * (L - O - 1.2), l: 0.45 + 0.2 * R(), b: i % 2 }); }
    for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'glow', p: pol(R() * 6.283, r * (0.2 + 0.7 * R()), 0.1), d: [0, 1.3 + R(), 0], s: [0.09, 0.03], t: L - 0.5 + 0.15 * R(), l: 0.34, b: i % 3 === 0 });
    bills(K, X, { g: 0, push: 0.2, order: 14 });
    const radius = (t) => (t <= 0 || t >= L ? 0 : r * (1 - Math.pow(1 - Math.min(1, t / O), 3))), e = K.end(false, { radius, linkTime: T, contains(x, z, t) { const o = e.object.position; return Math.hypot(x - o.x, z - o.z) <= radius(t); } }); return e;
  },
  // 별자리에 묶인 상대. life = 기절 시간
  star_bind: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 0.8, y: 0.95, life: 1.5, seed: 67 }, GD, TL), { r, y, life: L } = K.o, X = [], R = K.rnd, IO = `(ez(uP*7.)*(1.-smoothstep(.88,1.,uP)))`, V = [], A = [], Bn = [], n = 7;
    for (let i = 0; i < n; i++) V.push([(i / n) * 6.28318, i % 2 ? 0.42 : -0.42 + 0.25 * R()]);
    const at3 = `vec3 nd(float a,float h){float t=a+uT*1.1;return vec3(cos(t)*${f3(r * 0.86)}*(1.+.7*pw(1.-min(uP*7.,1.),2.)),${f3(y)}+h*1.25,sin(t)*${f3(r * 0.86)}*(1.+.7*pw(1.-min(uP*7.,1.),2.)));}`;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; A.push(V[i][0], V[i][1], V[j][0] + (j ? 0 : 6.28318), V[j][1]); Bn.push(V[i][0], V[i][1], i % 3 === 0 ? 1 : 0.7, R()); }
    K.add(grid(THREE, K.n(8, 5), 1), K.mat(`${at3}attribute vec4 iA;varying vec2 q;void main(){q=vec2(position.x,position.y*2.-1.);float u=position.x;vec4 m=modelViewMatrix*vec4(nd(mix(iA.x,iA.z,u),mix(iA.y,iA.w,u)),1.),k=modelViewMatrix*vec4(nd(mix(iA.x,iA.z,u+.05),mix(iA.y,iA.w,u+.05)),1.);vec2 d=normalize(k.xy-m.xy+1e-5);m.xy+=vec2(-d.y,d.x)*q.y*.075;gl_Position=projectionMatrix*m;}`, `varying vec2 q;void main(){float y=abs(q.y),c=exp(-y*y*40.),g=exp(-y*y*5.)*(1.-y),pu=exp(-pw(abs(fract(q.x-uT*1.6)-.5)*6.,2.));put(c1+c2*c*(.4+pu),(c+g*.45)*(.65+pu*.5)*${IO},.45);}`), { iA: A }, 9);
    K.add(new THREE.PlaneGeometry(2, 2), K.mat(`${at3}attribute vec4 iA;varying vec2 q;void main(){q=position.xy;vec4 m=modelViewMatrix*vec4(nd(iA.x,iA.y),1.);m.xy+=q*.3*iA.z*(.85+.15*sin(uT*9.+iA.w*20.))*${IO};m.z+=.05;gl_Position=projectionMatrix*m;}`, S4 + `varying vec2 q;void main(){float i=s4(q);put(c1*.9+c2*pw(min(i,1.6),1.5),i*1.15*${IO},.4);}`), { iA: Bn }, 10);
    floor(K, r, r, `float k=${IO},lf=1.-uP,ar=a/6.28318+.5;float e=exp(-pw(abs(r-.93)*36.,2.)),tk=step(.76,r)*step(r,.86)*step(ar,lf)*step(.2,fract(ar*24.));col=vec3(.004,.01,.05)+c1*(e+tk)+c2*tk*.3;al=((1.-smoothstep(.6,.95,r))*.62+e*.9+tk*.9)*k;`);
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1.1], l: 0.3 }); for (let i = 0; i < K.n(24, 11); i++) X.push({ k: 'glow', p: pol(R() * 6.283, r * (0.3 + 0.55 * R()), 0.1 + 0.9 * R()), d: [0, 0.7 + 0.6 * R(), 0], s: [0.06, 0.025], t: L * 0.72 * R(), l: L * 0.26, b: i % 2 });
    bills(K, X, { push: 0.5, g: 0 });
    return K.end(false);
  },
  // ═════ 보호막 500 (모든 브롤러에 써도 된다) ═════
  shield_on: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1, y: 0.98, life: 0.6, seed: 43 }, IV, TL), { r, y, life: L } = K.o, X = [], R = K.rnd;
    K.add(new THREE.IcosahedronGeometry(1, K.low ? 5 : 8), K.mat(`varying vec3 vO,vN,vV;void main(){vO=position;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(position*${f3(r)}*(1.+.3*pw(1.-uP,3.))+vec3(0.,${f3(y)},0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, HEX + `varying vec3 vO,vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),h=hexE(vO),e=smoothstep(.42,.49,h);float k=vO.y*.5+.5,s=uP*1.5-k*.75,b=exp(-pw(abs(s-.25)*7.,2.)),on=smoothstep(0.,.2,s);put(c0*.5+c1*(e*.8+b*1.2+pw(f,2.5))+c2*(e*b*1.2+b*.3),((e*.5+pw(f,2.5)*.6)*on+b*.7)*(1.-smoothstep(.75,1.,uP)*.4),.4);}`), null, 8);
    ring(K, r * 1.3, { t0: L * 0.1, life: L * 0.7, h: 0.15, w: 0.4, seg: 40 });
    X.push({ k: 'star', p: [0, y, 0], s: [0.4, 1], t: L * 0.1, l: L * 0.45 }); for (let i = 0; i < K.n(26, 12); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r, 0.1), d: [0, 1.4 + 0.7 * R(), 0], s: 0.022, t: L * 0.35 * R(), l: L * 0.6, b: i % 2 });
    bills(K, X, { g: 0, push: 0.8 });
    return K.end(false);
  },
  // 보호막이 남아 있는 동안 (반복). 맞으면 hit(), 남은 비율 setAmount(0~1)
  shield: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1, y: 0.98, seed: 47 }, IV, TL), { r, y } = K.o, u = { uK: { value: -9 }, uM: { value: 1 } }; let now = 0;
    K.add(new THREE.IcosahedronGeometry(1, K.low ? 5 : 8), K.mat(`varying vec3 vO,vN,vV;void main(){vO=position;vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(position*${f3(r)}+vec3(0.,${f3(y)},0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, HEX + `uniform float uK,uM;varying vec3 vO,vN,vV;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV))),h=hexE(vO),e=smoothstep(.43,.49,h),hk=exp(-max(uT-uK,0.)*7.);float n=texture2D(tN,vO.xy*.4+vO.z*.3+uT*.08).r;float sw=exp(-pw((fract(uT*.35)*2.6-1.3-vO.y)*4.,2.));float sh=smoothstep(uM-.08,uM+.08,n*.8+.1);put(c0*.4+c1*(pw(f,2.8)*1.2+e*(.25+sw*.9+hk))+c2*(e*(sw*.25+hk*.8)+pw(f,7.)*.5),(pw(f,2.8)*.7+e*(.10+sw*.35+hk*.6)*(1.-sh*.8)+hk*.16),.4);}`, { u }), null, 8);
    floor(K, r * 1.05, r * 1.05, `float e=exp(-pw(abs(r-.93)*28.,2.));col=c1+c2*e*.3;al=e*.6+pw(r,4.)*step(r,.93)*.14;oc=.4;${K.foe ? 'col=mix(col,vec3(2.,.12,.1),e);' : ''}`);
    const e = K.end(true), up = e.update; e.update = (t, d) => up((now = t), d); e.hit = () => { u.uK.value = now; }; e.setAmount = (m) => { u.uM.value = Math.max(0, Math.min(1, m)); }; return e;
  },
  shield_break: (THREE, opt) => {
    const K = KT(THREE, opt, { r: 1.5, y: 0.98, life: 0.5, seed: 53 }, IV, TL), { r, y, life: L } = K.o, X = [], R = K.rnd, a = [], b = [];
    for (let i = 0; i < K.n(36, 18); i++) { const t = R() * 6.283, z = R() * 1.7 - 0.7, s = Math.sqrt(Math.max(0, 1 - z * z)); a.push(Math.cos(t) * s, z, Math.sin(t) * s, 0.09 + 0.09 * R()); b.push(R() - 0.5, R() - 0.5, R() - 0.5, R()); }
    K.add(new THREE.CylinderGeometry(1, 1, 0.16, 6, 1), K.mat(`attribute vec4 iA,iB;varying vec3 vN,vV;void main(){float e=1.-pw(1.-uP,2.4);vec3 c=iA.xyz*mix(.95,${f3(r * 0.97)},e);c.y=max(c.y*.75+${f3(y)}-uP*uP*.9,.06);mat3 M=rotAx(normalize(iB.xyz+.01),iB.w*6.28+uT*9.);vN=normalMatrix*(M*normal);vec4 m=modelViewMatrix*vec4(c+M*position*iA.w*(1.-smoothstep(.6,1.,uP)),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`, `varying vec3 vN,vV;void main(){vec3 n=normalize(vN);float f=pw(1.-abs(dot(n,normalize(vV))),1.6);gl_FragColor=vec4(tm(shade(n,vV,vec3(.5,.38,.16),70.,1.4)+c1*(.3+f*.8)),1.);}`, { solid: true }), { iA: a, iB: b }, 5);
    ring(K, r, { life: L * 0.8, h: 0.12, w: 0.45, y: 0.6, seg: 40 }); X.push({ k: 'star', p: [0, y, 0], s: [0.45, 1], l: L * 0.4 });
    for (let i = 0; i < K.n(30, 14); i++) X.push({ k: 'spark', p: [0, y, 0], d: pol(R() * 6.283, r * (0.5 + 0.45 * R()), 1.2 * (R() - 0.4)), s: 0.024, l: L * (0.5 + 0.45 * R()), b: i % 2 });
    bills(K, X, { g: 2, push: 0.8 });
    return K.end(false);
  },
};
// ═════ 체력바 (모든 브롤러 공용). const bar = hpBar(THREE, { width: 1.9, enemy: false }); 머리 위에 bar.object를 붙이고, 값이 바뀔 때만 bar.set(체력, 최대체력, 보호막) ═════
export function hpBar(THREE, { width = 1.9, enemy = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = 384; cv.height = 104; const x = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, toneMapped: false }), sp = new THREE.Sprite(mat); sp.scale.set(width, (width * 104) / 384, 1); sp.renderOrder = 1000; let last = '';
  const rr = (a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, Math.max(0, w), h, r); }, txt = (s, a, b, px, col, al) => { x.font = `900 ${px}px system-ui,sans-serif`; x.textAlign = al; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = px * 0.24; x.strokeStyle = '#10131c'; x.strokeText(s, a, b); x.fillStyle = col; x.fillText(s, a, b); };
  const set = (hp, max, shield = 0) => {
    hp = Math.max(0, Math.round(hp)); shield = Math.max(0, Math.round(shield)); const k = hp + '/' + max + '/' + shield; if (k === last) return; last = k; x.clearRect(0, 0, 384, 104);
    const L = 8, W = 368, T = 56, H = 40, all = Math.max(max, hp + shield), a = (W - 8) * (hp / all), b = (W - 8) * (shield / all);
    x.fillStyle = '#10131c'; rr(L, T, W, H, 12); x.fill(); x.save(); rr(L + 4, T + 4, W - 8, H - 8, 8); x.clip(); x.fillStyle = '#39404f'; x.fillRect(L + 4, T + 4, W - 8, H - 8);
    x.fillStyle = enemy ? '#f0483e' : '#43d65a'; x.fillRect(L + 4, T + 4, a, H - 8); x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(L + 4, T + 4, a, 11);
    if (shield) { const g = x.createLinearGradient(0, T, 0, T + H); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#8cc8ff'); x.fillStyle = g; x.fillRect(L + 4 + a, T + 4, b, H - 8); x.fillStyle = '#10131c'; x.fillRect(L + 3 + a, T + 4, 3, H - 8); } x.restore();
    // 체력은 왼쪽, 보호막은 방패 그림과 함께 오른쪽
    txt(String(hp), shield ? 118 : 192, 30, 46, '#ffffff', 'center');
    if (shield) { x.save(); x.translate(232, 30); x.beginPath(); x.moveTo(0, -20); x.lineTo(17, -13); x.lineTo(15, 5); x.quadraticCurveTo(10, 16, 0, 21); x.quadraticCurveTo(-10, 16, -15, 5); x.lineTo(-17, -13); x.closePath(); x.lineWidth = 9; x.lineJoin = 'round'; x.strokeStyle = '#10131c'; x.stroke(); x.fillStyle = '#9fd4ff'; x.fill(); x.fillStyle = '#e9f6ff'; x.beginPath(); x.moveTo(0, -20); x.lineTo(-17, -13); x.lineTo(-15, 5); x.quadraticCurveTo(-10, 16, 0, 21); x.closePath(); x.fill(); x.restore(); txt(String(shield), 258, 30, 42, '#bfe3ff', 'left'); }
    tex.needsUpdate = true;
  };
  return { object: sp, set, dispose() { tex.dispose(); mat.dispose(); sp.removeFromParent(); } };
}
