// 에너지 권총 3D 이펙트 (three.js 0.170). 이 파일 하나만 있으면 됩니다.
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

const bullet = (def, big) => (THREE, opt) => {
  const K = kit(THREE, opt, def, def.pass ? C.teal : C.gold, def.pass ? C.violet : C.teal), { r, y } = K.o, T = r * (big ? 6 : 5), X = [], R = K.rnd, A = [];
  // 앞이 둥글고 뒤로 찢어지는 에너지 껍질. 앞 끝 = 중심 + r
  K.add(grid(THREE, K.n(24, 14), K.n(16, 10)), K.mat(`varying float vU,vA;varying vec3 vN,vV;void main(){float u=position.x,a=position.y*6.28318;vU=u;vA=position.y;float s=u<.22?sqrt(max(1.-pw(1.-u/.22,2.),0.)):pw(1.-(u-.22)/.78,.75);float R=${(r * 0.96).toFixed(4)}*s;float z=u<.22?${r.toFixed(4)}*(1.-u/.22):-(u-.22)/.78*${T.toFixed(4)};vN=normalMatrix*normalize(vec3(cos(a),sin(a),u<.22?1.-u/.22:-.1));vec4 m=modelViewMatrix*vec4(cos(a)*R,${y.toFixed(3)}+sin(a)*R,z,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vA;varying vec3 vN,vV;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.);float n=texture2D(tN,vec2(vA*2.,vU*.7+uT*2.2)).a,m=texture2D(tN,vec2(vA*3.,vU*.4+uT*3.4)).g;float s=smoothstep(.35,.8,n*.6+m*.5),h=1.-vU;float al=smoothstep(vU*1.05-.15,vU*1.05+.15,n*.6+m*.5+.18);put(c0*1.6+c1*(.04+s*.42+f*.16)*h+c2*(pw(h,2.)*pw(f,4.)*1.5+pw(s,4.)*h*.25),al*(.4+h*.75),.7);}`), null, 6);
  for (let i = 0; i < (big ? 4 : 2); i++) A.push(i / 4, i / (big ? 4 : 2), 0, 1);
  ribbon(K, A, K.n(20, 12), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+uT*16.-u*7.;float R=${(r * (big ? 1.05 : 0.9)).toFixed(4)}*(1.-u*.7);return vec3(cos(a)*R,${y.toFixed(3)}+sin(a)*R,${(r * 0.3).toFixed(4)}-u*${T.toFixed(4)});}`, `${(r * 0.3).toFixed(4)}*(1.-u)`, { frag: `float c=exp(-y*y*30.),g=exp(-y*y*5.)*(1.-y);put(a1*1.15+a2*c*c*.55,(c+g*.5)*pw(1.-q.x,1.2),.4);` });
  X.push({ k: 'glow', p: [0, y, 0], s: r * (big ? 3 : 2.6), t: 5e5, l: 1e6 });
  for (let i = 0; i < K.n(big ? 16 : 9, 5); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, -r * 0.3], d: [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, -T * (0.6 + 0.5 * R())], s: r * 0.1, t: R(), l: 0.16 + 0.16 * R(), b: i % 3 === 0 }); }
  bills(K, X, { loop: 1, g: 0, push: -0.3 });
  floor(K, r * 2.2, r * 3, `float f=1.-r;al=f*f*.7;col=c1*.6*f+c0;oc=.3;`);
  return K.end(true);
};
// 연발 한 묶음. 총알, 총구 불꽃, 사라질 때 번쩍임까지 그리기 4번으로 끝난다.
//   기본: 원점에서 +Z로 n발이 gap초 간격으로 자동 발사
//   opt.manual = true: 발사 순간마다 fire(위치 Vector3, 방향 Vector3)를 직접 부른다 (움직이며 쏠 때). 다 쏘기 전에 멈추면 finish()
//   stop(i): i번째 총알이 맞았을 때. position(i, out): i번째 총알의 지금 위치, 없으면 null
const burst = (def, big) => (THREE, opt) => {
  const pass = opt && opt.pass, K = kit(THREE, opt, def, pass ? C.teal : C.gold, pass ? C.violet : C.teal), { r, y, gap, speed, range, side, manual } = K.o, n = Math.min(16, K.o.n), T = r * (big ? 7.5 : 6.5), R = K.rnd;
  const S = Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 1e9)), E = Array.from({ length: n }, () => new THREE.Vector4(0, 1, 1e9, 0)); let shot = 0, now = 0, done = false;
  const u = { uS: { value: S }, uE: { value: E } }, idx = (m, f = () => [0, 0, 0]) => { const a = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) a.push(i, ...f(i, j)); return { iA: a }; };
  const V = `uniform vec4 uS[${n}],uE[${n}];attribute vec4 iA;float ag,lf;vec3 O,F,X;void get(){int i=int(iA.x+.5);vec4 s=uS[i],e=uE[i];ag=uT-s.w;lf=e.z-s.w;O=s.xyz;F=vec3(e.x,0.,e.y);X=vec3(e.y,0.,-e.x);}const float SP=${speed.toFixed(3)};\n`, OFF = `gl_Position=vec4(2.,2.,2.,1.);return;`;
  // 총알 몸통
  K.add(grid(THREE, K.n(big ? 7 : 9, 6), K.n(big ? 8 : 10, 7)), K.mat(V + `varying float vU,vA,vI;varying vec3 vN,vV;void main(){get();if(ag<0.||ag>lf){${OFF}}float u=position.x*position.x*.35+position.x*.65,a=position.y*6.28318;vU=u;vA=position.y;vI=iA.x*.37;float s=u<.2?sqrt(max(1.-pw(1.-u/.2,2.),0.)):pw(1.-(u-.2)/.8,.8),L=min(${T.toFixed(4)},ag*SP+${r.toFixed(3)});float Q=${(r * 0.98).toFixed(4)}*s,z=u<.2?${r.toFixed(4)}*(1.-u/.2):-(u-.2)/.8*L;vec3 c=O+F*(ag*SP+z)+X*cos(a)*Q+vec3(0.,sin(a)*Q,0.);vN=normalMatrix*normalize(X*cos(a)+vec3(0.,sin(a),0.)+F*(u<.2?1.-u/.2:-.1));vec4 m=modelViewMatrix*vec4(c,1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
    `varying float vU,vA,vI;varying vec3 vN,vV;void main(){float f=max(dot(normalize(vN),normalize(vV)),0.);float n=texture2D(tN,vec2(vA*2.+vI,vU*.7+uT*2.4)).a,m=texture2D(tN,vec2(vA*3.,vU*.4+uT*3.6+vI)).g;float s=smoothstep(.35,.8,n*.6+m*.5),h=1.-vU;float al=smoothstep(vU*1.05-.15,vU*1.05+.15,n*.6+m*.5+.2);put(c0*1.5+c1*(.05+s*.42+f*.18)*h+c2*(pw(h,2.)*pw(f,3.)*1.7+pw(s,4.)*h*.3),al*(.4+h*.8),.7);}`, { u }), idx(1), 6);
  // 총구 불꽃: 쏠 때마다 앞으로 뻗었다 사라진다
  const ML = big ? 1.15 : 0.8, MT = big ? 0.12 : 0.1;
  K.add(grid(THREE, K.n(big ? 4 : 5, 4), K.n(big ? 6 : 8, 6)), K.mat(V + `varying float vU,vA,vQ;void main(){get();float q=ag/${MT.toFixed(3)};if(q<0.||q>1.){${OFF}}float u=position.x,a=position.y*6.28318;vU=u;vA=position.y+hh(iA.x);vQ=q;float Q=${(ML * 0.25).toFixed(4)}*sin(3.14159*pw(u,.6))*(.8+.2*sin(a*4.+iA.x*2.))*(1.-.3*q);gl_Position=projectionMatrix*modelViewMatrix*vec4(O+F*u*${ML.toFixed(3)}*ez(q*3.5)+X*cos(a)*Q+vec3(0.,sin(a)*Q,0.),1.);}`,
    `varying float vU,vA,vQ;void main(){float n=texture2D(tN,vec2(vA*3.,vU*.5-uT*5.)).a,h=1.-vU*.75;float al=smoothstep(vQ*1.1-.1,vQ*1.1+.25,n+.25*h);put(c0+c1*(.5+n)*h+c2*pw(h,2.5)*1.1,al*(.4+h*.55),.6);}`, { u }), idx(1), 7);
  // 총알을 감는 빛줄기
  const w = big ? 2 : 1;
  K.add(grid(THREE, K.n(big ? 7 : 9, 6), 1), K.mat(V + `varying vec2 q;vec3 P(float u){float a=iA.y*6.28318+iA.x*2.+ag*22.-u*7.,Q=${(r * 1.02).toFixed(4)}*(1.-u*.6);float L=min(${(T * 1.15).toFixed(4)},ag*SP);return O+F*(ag*SP+${(r * 0.3).toFixed(4)}-u*L)+X*cos(a)*Q+vec3(0.,sin(a)*Q,0.);}
void main(){get();if(ag<0.||ag>lf){${OFF}}float u=position.x;q=vec2(u,position.y*2.-1.);vec4 p=modelViewMatrix*vec4(P(u),1.),n=modelViewMatrix*vec4(P(u+.02),1.);vec3 d=normalize(n.xyz-p.xyz+1e-5),s=normalize(cross(d,normalize(p.xyz))+1e-5);p.xyz+=s*q.y*${(r * 0.32).toFixed(4)}*(1.-u);gl_Position=projectionMatrix*p;}`,
    `varying vec2 q;void main(){float y=abs(q.y),c=exp(-y*y*30.),g=exp(-y*y*5.)*(1.-y);put(d1*1.15+d2*c*c*.55,(c+g*.5)*pw(1.-q.x,1.2),.4);}`, { u }), idx(w, (i, j) => [j / w, 0, 0]), 8);
  // 빛무리(0), 총구 번쩍임(1), 꼬리 불똥(2), 사라질 때 번쩍임(3)
  const kinds = [0, 1, 3, ...Array(K.n(big ? 6 : 7, 2)).fill(2)];
  K.add(new THREE.PlaneGeometry(2, 2), K.mat(V + `varying vec2 q;varying float vK,vM,vS;void main(){get();q=position.xy;vM=iA.y;vS=iA.z;vec3 c;float s;if(vM<.5){if(ag<0.||ag>lf){${OFF}}vK=.0;c=O+F*ag*SP;s=${(r * 3).toFixed(4)};}
 else if(vM<1.5){vK=ag/.1;c=O+F*.12;s=${(ML * 0.52).toFixed(4)};}
 else if(vM<2.5){float t=fract(ag*5.+vS);vK=t;float b=ag-t*.2;if(b<0.||b>lf){${OFF}}float a=vS*40.,k=${(r * 0.8).toFixed(4)}*(.5+t);c=O+F*b*SP+X*cos(a)*k+vec3(0.,sin(a)*k,0.);s=${(r * 0.12).toFixed(4)};}
 else{vK=(ag-lf)/.13;c=O+F*lf*SP;s=${(r * (big ? 3.6 : 3)).toFixed(4)}*(.5+.5*vK);}
 if(vK<0.||vK>1.){${OFF}}vec4 p=modelViewMatrix*vec4(c,1.);if(vM>1.5&&vM<2.5){vec2 d=(modelViewMatrix*vec4(F,0.)).xy;d/=length(d)+1e-4;p.xy+=(d*q.x*5.+vec2(-d.y,d.x)*q.y)*s;}else{p.xy+=q*s;p.z+=vM<.5?-.1:.25;}gl_Position=projectionMatrix*p;}`,
    `varying vec2 q;varying float vK,vM,vS;void main(){float r=length(q);if(vM<.5){float f=1.-smoothstep(0.,1.,r);put(c1*(.6+f)+c2*f*f*.4,f*f*.45,.12);}else if(vM>1.5&&vM<2.5){float y=abs(q.y),x=abs(q.x);float c=exp(-y*y*26.)*(1.-x*x);vec3 a=vS>.6?d1:c1;put(a*1.2+c2*c*.6,(c+exp(-y*y*5.)*(1.-y)*(1.-x)*.4)*(1.-vK),.35);}
 else{float e=max(1.-r,0.),ry=texture2D(tN,vec2(atan(q.y,q.x)*.4775,vS)).a;float st=exp(-abs(q.y)*34.)*pw(1.-abs(q.x),2.)+exp(-abs(q.x)*42.)*pw(1.-abs(q.y),2.),c=exp(-r*r*24.),i=c*1.5+st+pw(ry,3.)*e*e*1.5+exp(-r*r*6.)*e*.6;put(c1*1.3+c2*(c*1.3+st),i*pw(1.-vK,1.4),.25);}}`, { u }), idx(kinds.length, (i, j) => [kinds[j], R(), 0]), 10);
  const launch = (p, d, t) => { if (shot >= n) return -1; const l = Math.hypot(d.x, d.z) || 1; S[shot].set(p.x, p.y, p.z, t); E[shot].set(d.x / l, d.z / l, t + range / speed, 0); return shot++; };
  const e = K.end(true), base = e.update, Z = new THREE.Vector3(0, 0, 1), P = new THREE.Vector3();
  e.update = (t, dt) => { now = t; if (!manual) while (shot < n && t >= shot * gap) launch(P.set(shot % 2 ? -side : side, y, 0), Z, shot * gap); base(t, dt); let live = shot < n && !done; for (let i = 0; i < shot; i++) if (t < E[i].z + 0.13) live = true; e.object.visible = live; return live; };
  e.fire = (p, d) => launch(p, d, now); e.finish = () => { done = true; };
  e.stop = (i) => { if (i < shot && now < E[i].z) E[i].z = Math.max(now, S[i].w); };
  e.position = (i, out) => { if (i >= shot || now < S[i].w || now >= E[i].z) return null; const a = (now - S[i].w) * speed; return out.set(S[i].x + E[i].x * a, S[i].y, S[i].z + E[i].y * a); };
  e.count = n; return e;
};
const hitFx = (def, big) => (THREE, opt) => {
  const K = kit(THREE, opt, def, C.gold, C.teal), { r, y, life: L } = K.o, X = boom(K, r, L, big ? { n: 11, core: 6, sparks: 44, y: 0, b: 0.3 } : { n: 7, core: 3, sparks: 24, y: 0, hi: 0.8, b: 0.3 }).map((e) => ({ ...e, p: [e.p[0], e.p[1] + y, e.p[2]] }));
  ring(K, r, { life: L, h: big ? 0.25 : 0.12, w: r * 0.55, y, a: C.teal, seg: 36 });
  if (big) { ring(K, r * 0.8, { t0: L * 0.15, life: L * 0.8, h: 0.15, w: 0.4, y: y + 0.15, seg: 36 }); debris(K, rockGeo(THREE), fling(K, K.n(12), r * 0.95, { v: 5, s: 0.06, life: L }), { y, g: 20 }); }
  bills(K, X, { push: 1.6, g: 5, smoke: [0.2, 0.17, 0.16] });
  return K.end(false);
};
const muzzle = (def) => (THREE, opt) => {
    const K = kit(THREE, opt, def, C.gold, C.teal), { len, y, life: L } = K.o, X = [], R = K.rnd;
    K.add(grid(THREE, K.n(18, 12), K.n(16, 10)), K.mat(`varying float vU,vA;void main(){float u=position.x,a=position.y*6.28318;vU=u;vA=position.y;float s=sin(3.14159*pw(u,.6))*(.8+.2*sin(a*5.));float R=${(len * 0.24).toFixed(4)}*s*(1.-.3*uP);gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(a)*R,${y.toFixed(3)}+sin(a)*R,u*${len.toFixed(3)}*ez(uP*3.5),1.);}`,
      `varying float vU,vA;void main(){float n=texture2D(tN,vec2(vA*3.,vU*.5-uT*5.)).a;float h=1.-vU*.75;float al=smoothstep(uP*1.1-.1,uP*1.1+.25,n+.25*h);put(c0+c1*(.6+n)*h+c2*pw(h,2.5)*1.3,al*(.45+h*.6),.6);}`), null, 6);
    ring(K, len * 0.42, { life: L, h: 0.02, w: len * 0.2, y: 0, a: C.teal, seg: 32 }).rotation.x = Math.PI / 2;
    K.group.children[1].position.set(0, y, len * 0.14);
    X.push({ k: 'star', p: [0, y, len * 0.15], s: [len * 0.4, len * 0.62], l: L * 0.75 }, { k: 'glow', p: [0, y, len * 0.25], s: [len * 0.5, len * 0.7], l: L });
    for (let i = 0; i < K.n(18); i++) { const a = R() * 6.283, c = 0.35 * R(); X.push({ k: 'spark', p: [0, y, 0.05], d: [Math.cos(a) * c * len, Math.sin(a) * c * len, len * (0.45 + 0.45 * R())], s: 0.02, l: L * (0.55 + 0.4 * R()), b: i % 3 === 0 }); }
    for (let i = 0; i < K.n(5, 3); i++) X.push({ k: 'smoke', p: [0, y + 0.04, len * 0.35], d: [(R() - 0.5) * 0.25, 0.2, len * 0.35 * R()], s: [0.05, 0.13], t: L * 0.35, l: L * 0.64 });
    bills(K, X, { g: 1, push: 0.3, smoke: [0.4, 0.36, 0.33] });
    return K.end(false);
  };
export const EFFECTS = {
  // ───── 연발: 게임에서는 이 둘을 쓰면 된다 ─────
  quill_burst: burst({ r: 0.18, y: 0.9, n: 6, gap: 0.09, speed: 14, range: 8, side: 0.16, seed: 71 }, false),
  quill_ult_burst: burst({ r: 0.28, y: 0.9, n: 12, gap: 0.07, speed: 16, range: 9, side: 0.24, seed: 73 }, true),
  // ───── 한 발씩 따로 쓸 때 ─────
  quill_bullet: bullet({ r: 0.18, y: 0.9, seed: 4 }, false),
  quill_ult_bullet: bullet({ r: 0.28, y: 0.9, seed: 14 }, true),
  quill_muzzle: muzzle({ len: 0.8, y: 0.9, life: 0.14, seed: 2 }),
  quill_g1_nova: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 3, life: 0.5, seed: 27 }, C.gold, C.teal), { r, life: L } = K.o;
    floor(K, r, r, SCORCH);
    K.add(new THREE.SphereGeometry(1, K.n(32, 20), K.n(11, 8), 0, 6.28319, 0, 1.5708), K.mat(`varying vec3 vO,vN,vV;void main(){vO=position;float g=ez(uP*1.7);vN=normalMatrix*position;vec4 m=modelViewMatrix*vec4(position*vec3(uR*.98,uR*.55,uR*.98)*g+vec3(0.,.03,0.),1.);vV=-m.xyz;gl_Position=projectionMatrix*m;}`,
      `varying vec3 vO,vN,vV;vec2 hx(vec2 p){vec2 s=vec2(1.,1.732),a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;g=abs(g);return vec2(max(dot(g,normalize(s)),g.x),0.);}void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float e=smoothstep(.41,.5,hx(vO.xz*7.*(1.+vO.y*.2)).x);float n=texture2D(tN,vO.xz*.8+uT*.4).a;float o=(1.-smoothstep(.3,.85,uP))*smoothstep(uP*1.5-.5,uP*1.5-.2,n);put(d0+d1*(.5+n*.6)+d2*(e*n+pw(f,4.)),(e*(.25+n*.7)+pw(f,2.2)*.75+.06)*o,.35);}`), null, 5);
    ring(K, r, { t0: L * 0.02, life: L * 0.9, h: 0.55, w: r * 0.5 });
    debris(K, new THREE.LatheGeometry([[0.001, -1], [0.4, -1], [0.4, 0.35], [0.3, 0.55], [0.3, 1], [0.001, 1]].map((v) => new THREE.Vector2(...v)), 9), fling(K, K.n(18, 9), r * 0.94, { v: 6.5, s: 0.13, t0: 0.02, life: L * 0.95, hot: 0.5 }), { y: 0.7, g: 26, spin: 14, base: [0.62, 0.36, 0.08], gloss: 50, spec: 1.1 });
    bills(K, boom(K, r, L, { n: 18, core: 9, sparks: 60, b: 0.35, hi: 0.7 }), { g: 3.5, smoke: [0.2, 0.17, 0.15] });
    return K.end(false);
  },
  quill_ult_muzzle: muzzle({ len: 1.2, y: 0.9, life: 0.14, seed: 12 }),
  quill_hit: hitFx({ r: 0.7, y: 0.9, life: 0.22, seed: 77 }, false),
  quill_ult_hit: hitFx({ r: 1.1, y: 0.9, life: 0.3, seed: 79 }, true),
  // 궁극기로 벽이 부서질 때. 벽 한 칸, 원점 = 바닥
  quill_wallbreak: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1.1, life: 0.6, seed: 83 }, C.gold, C.teal), { r, life: L } = K.o, X = [], R = K.rnd, base = (K.o.color || [0.36, 0.19, 0.08]);
    const g = new THREE.BoxGeometry(1.5, 1, 1.2, 1, 1, 1);
    debris(K, g, fling(K, K.n(26), r * 0.95, { v: 6.5, s: 0.15, life: L, min: 0.2, hot: 0.7 }), { y: 0.55, g: 22, spin: 10, base, b2: base.map((v) => v * 1.6), gloss: 12, spec: 0.12 });
    ring(K, r, { life: L * 0.6, h: 0.2, w: 0.5, seg: 40 });
    X.push({ k: 'star', p: [0, 0.8, 0], s: [0.5, 1.1], l: L * 0.35 });
    for (let i = 0; i < K.n(16); i++) { const a = R() * 6.283, sz = 0.3 + 0.12 * R(); X.push({ k: i % 4 ? 'smoke' : 'fire', p: [0, 0.25 + 0.6 * R(), 0], d: pol(a, (r - sz) * R(), 0.4 * R()), s: [sz * 0.5, sz], t: 0.02, l: L * (0.65 + 0.33 * R()) }); }
    for (let i = 0; i < K.n(26); i++) X.push({ k: 'spark', p: [0, 0.6, 0], d: pol(R() * 6.283, r * 0.9 * R(), 0.3 + 0.8 * R()), s: 0.026, l: L * (0.4 + 0.4 * R()), b: i % 3 === 0 });
    bills(K, X, { g: 3, smoke: [0.42, 0.33, 0.25] });
    return K.end(false);
  },
  // ───── 가젯 1: 탄창 3칸이 총으로 빨려 들어간다. 끝나면 quill_g1_nova ─────
  quill_g1_absorb: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 1, y: 0.9, life: 0.35, seed: 87 }, C.gold, C.teal), { r, y, life: L } = K.o, X = [], R = K.rnd;
    ribbon(K, [0, 0, 0, 0, 0.4, 0.3333, 0, 1, 0.8, 0.6667, 0, 0], K.n(26, 14), `vec3 P(float u,vec4 A,float st){float k=clamp(uP*1.35-u*.35,0.,1.),a=A.y*6.28318+k*k*8.,Q=${(r * 0.92).toFixed(3)}*(1.-k*k);return vec3(cos(a)*Q,${y.toFixed(3)}+(1.-k)*.35*sin(a*.5+A.x*5.),sin(a)*Q);}`, `.13*(1.-u)`, { frag: `float c=exp(-y*y*26.),g=exp(-y*y*5.)*(1.-y);put(a1*1.15+a2*c*c*.7,(c+g*.55)*pw(1.-q.x,.8)*smoothstep(1.,.85,uP),.45);` });
    plasma(K, 0.2, { y, sp: 5 });
    floor(K, r, r, `float k=1.-uP;float n=texture2D(tN,vec2(a*.4775+uT,r*.5+uT*2.)).a;float e=exp(-pw(abs(r-k*.96)*14.,2.));col=c1*(.5+n)+c2*e*.6;al=(e+smoothstep(k,1.,r)*0.+pw(r,2.)*step(r,k)*.35*n)*smoothstep(0.,.1,uP);oc=.5;`);
    X.push({ k: 'glow', p: [0, y, 0], s: [0.9, 0.5], l: L }, { k: 'star', p: [0, y, 0], s: [0.3, 0.8], t: L * 0.72, l: L * 0.28 });
    for (let i = 0; i < K.n(22); i++) { const a = R() * 6.283, d = r * (0.6 + 0.35 * R()), h = (R() - 0.3) * 0.7; X.push({ k: 'spark', p: [Math.cos(a) * d, y + h, Math.sin(a) * d], d: [-Math.cos(a) * d * 0.95, -h, -Math.sin(a) * d * 0.95], s: 0.028, t: L * 0.4 * R(), l: L * 0.55, b: i % 3 === 0 }); }
    bills(K, X, { g: 0, push: 0.6 });
    return K.end(false);
  },
  // ───── 가젯 2: 다음 공격이 벽을 통과. 켜진 동안 몸에 붙인다 ─────
  quill_g2_aura: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.75, y: 0.9, seed: 91 }, C.teal, C.violet), { r, y } = K.o, X = [], R = K.rnd;
    ribbon(K, [0, 0, 1, 0, 0.3, 0.5, 1, 0, 0.6, 0.25, -1, 1, 0.9, 0.75, -1, 1], K.n(26, 14), `vec3 P(float u,vec4 A,float st){float a=A.y*6.28318+A.z*(uT*4.-u*2.4);return vec3(cos(a)*${(r * 0.9).toFixed(3)},${y.toFixed(2)}+A.z*.28*sin(a+uT)+sin(uT*2.+A.x*6.)*.06,sin(a)*${(r * 0.9).toFixed(3)});}`, `.1*(1.-u)`, { frag: `float c=exp(-y*y*30.),g=exp(-y*y*5.)*(1.-y);put(a1*1.15+a2*c*c*.55,(c+g*.5)*pw(1.-q.x,1.2),.4);` });
    floor(K, r, r, `float n=texture2D(tN,vec2(a*.4775+uT*.15,r*.5+uT*.4)).a;${LINE}float w=exp(-pw(abs(fract(r*2.-uT*.9)-.5)*7.,2.))*r;col=c1*(.5+n)+c2*ln*.4;al=ln*.8+w*.4*step(r,.96)+pw(r,3.)*.25*n;oc=.45;`);
    for (let i = 0; i < K.n(18, 8); i++) X.push({ k: 'spark', p: pol(R() * 6.283, r * 0.8, 0.1), d: [0, 1.2 + 0.7 * R(), 0], s: 0.022, t: R() * 2, l: 0.7 + 0.5 * R(), b: i % 3 === 0 });
    bills(K, X, { loop: 1, g: 0, push: 0 });
    return K.end(true);
  },
  quill_g2_bullet: bullet({ r: 0.18, y: 0.9, seed: 15, pass: true }, false),
  // 총알이 벽을 지나는 순간 벽면에. 원점 = 총알이 지난 점, 벽면이 Z 방향을 본다
  quill_g2_pass: (THREE, opt) => {
    const K = kit(THREE, opt, { r: 0.65, life: 0.35, seed: 95 }, C.teal, C.violet), { r, life: L } = K.o, X = [], R = K.rnd;
    K.add(new THREE.CircleGeometry(1, 36), K.mat(`varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy*uR,.03,1.);}`,
      `varying vec2 q;void main(){float r=length(q),n=texture2D(tN,q*.6+uT*.5).a,k=ez(uP*1.5);float w=0.;for(int i=0;i<3;i++){float R=k-float(i)*.24;if(R>0.)w+=exp(-pw(abs(r-R*.95+(n-.5)*.05)*20.,2.))*(1.-float(i)*.25);}float hole=1.-smoothstep(.0,.35*(1.-uP)+.01,r+(n-.5)*.15);float o=1.-smoothstep(.45,1.,uP);put(c0+c1*(w+n*.4)+d1*hole*.8+c2*w*w*.4,(w+hole*.9+(1.-smoothstep(k*.5,k,r))*.3*n)*o*(1.-smoothstep(.96,1.,r)),.5);}`), null, 5);
    X.push({ k: 'star', p: [0, 0, 0.1], s: [0.25, 0.6], l: L * 0.5 });
    for (let i = 0; i < K.n(18); i++) { const a = R() * 6.283; X.push({ k: 'spark', p: [0, 0, 0.05], d: [Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75, 0.5 * R()], s: 0.024, l: L * (0.5 + 0.4 * R()), b: i % 3 === 0 }); }
    const m = bills(K, X, { g: 0 }); m.material.vertexShader = m.material.vertexShader.replace('p.y=max(p.y,.05);', '');
    return K.end(false);
  },
};
